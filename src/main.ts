import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { AudioEngine, type AudioLevels } from './audio/audio';
import { PlayerController, type InputState, type PlayerSnapshot } from './player/controller';
import { createWorld, type TimeOfDay, type World } from './world/world';
import { loadHeroModels } from './world/models';
import { HERO_VIEWS, START, EYE_HEIGHT, areaInfoAt, floorHeightAt, type ZoneId } from './world/layout';
import { estimateTextureMemoryMB } from './world/textures';
import {
  MAP_DESTINATIONS,
  drawGardenMap,
  drawMinimap,
  findNearestWalkablePoint,
  mapClientPointToWorld,
  mapWorldToClientPoint,
  nearestMapDestination,
  type MapDestination,
  type MapSelection,
} from './ui/map';
import { AUTO_TOUR_WAYPOINTS, nearestWaypointIndex, normalizeAngle, yawToPoint } from './player/autotour';
import {
  DEFAULT_START_ID,
  RANDOM_START_ID,
  START_LOCATIONS,
  getStartLocation,
  isStartSelection,
  pickStartLocation,
  type StartLocation,
  type StartSelection,
} from './player/start-locations';
import { CAROLS, CORE_CAROL_IDS, carolDurationSeconds, formatDurationJa, getCarolById } from './audio/carols';

type Quality = 'high' | 'medium' | 'low';

interface Settings {
  fov: number;
  sensitivity: number;
  master: number;
  bgm: number;
  ambient: number;
  sfx: number;
  quality: Quality;
  timeOfDay: TimeOfDay;
  muted: boolean;
}

const DEFAULT_SETTINGS: Settings = {
  fov: 70,
  sensitivity: 1.0,
  // 音は既定でオン。ただし最初の音量が大きくならないよう、全体・BGM・環境音とも控えめにする
  master: 0.35,
  bgm: 0.35,
  ambient: 0.2,
  sfx: 0.4,
  quality: 'high',
  timeOfDay: 'night',
  muted: false,
};

const SETTINGS_KEY = 'ebisu-walk-settings-v3';
const LEGACY_SETTINGS_KEYS = ['ebisu-walk-settings-v2', 'ebisu-walk-settings-v1'];

function parseSettings(parsed: Partial<Settings>): Settings {
  return {
    ...DEFAULT_SETTINGS,
    ...parsed,
    fov: clampNumber(parsed.fov, 55, 95, DEFAULT_SETTINGS.fov),
    sensitivity: clampNumber(parsed.sensitivity, 0.3, 2.0, DEFAULT_SETTINGS.sensitivity),
    master: clampNumber(parsed.master, 0, 1, DEFAULT_SETTINGS.master),
    bgm: clampNumber(parsed.bgm, 0, 1, DEFAULT_SETTINGS.bgm),
    ambient: clampNumber(parsed.ambient, 0, 1, DEFAULT_SETTINGS.ambient),
    sfx: clampNumber(parsed.sfx, 0, 1, DEFAULT_SETTINGS.sfx),
    quality: parsed.quality === 'medium' || parsed.quality === 'low' ? parsed.quality : 'high',
    timeOfDay: parsed.timeOfDay === 'dusk' ? 'dusk' : 'night',
    muted: Boolean(parsed.muted),
  };
}

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return parseSettings(JSON.parse(raw) as Partial<Settings>);
    // 旧 v1 / v2 設定がある場合は、FOV・感度・画質・時間帯だけを引き継ぎ、
    // 音量とミュートは新しい控えめな既定値（音 ON）へリセットする
    for (const key of LEGACY_SETTINGS_KEYS) {
      const legacyRaw = localStorage.getItem(key);
      if (!legacyRaw) continue;
      const old = JSON.parse(legacyRaw) as Partial<Settings>;
      const migrated: Settings = {
        ...DEFAULT_SETTINGS,
        fov: clampNumber(old.fov, 55, 95, DEFAULT_SETTINGS.fov),
        sensitivity: clampNumber(old.sensitivity, 0.3, 2.0, DEFAULT_SETTINGS.sensitivity),
        quality: old.quality === 'medium' || old.quality === 'low' ? old.quality : 'high',
        timeOfDay: old.timeOfDay === 'dusk' ? 'dusk' : 'night',
        master: DEFAULT_SETTINGS.master,
        bgm: DEFAULT_SETTINGS.bgm,
        ambient: DEFAULT_SETTINGS.ambient,
        sfx: DEFAULT_SETTINGS.sfx,
        muted: DEFAULT_SETTINGS.muted,
      };
      try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(migrated));
      } catch {
        /* noop */
      }
      return migrated;
    }
    return { ...DEFAULT_SETTINGS };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function clampNumber(v: unknown, min: number, max: number, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* ストレージ不可の環境では保存しない */
  }
}

function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Element not found: #${id}`);
  return el as T;
}

function show(el: HTMLElement): void {
  el.classList.remove('hidden');
}
function hide(el: HTMLElement): void {
  el.classList.add('hidden');
}

async function boot(): Promise<void> {
  const canvas = $<HTMLCanvasElement>('scene');
  const loading = $<HTMLDivElement>('loading');
  const titleScreen = $<HTMLElement>('title-screen');
  const pauseScreen = $<HTMLElement>('pause-screen');
  const endScreen = $<HTMLElement>('end-screen');
  const hud = $<HTMLElement>('hud');
  const areaLabel = $<HTMLDivElement>('area-label');
  const toastEl = $<HTMLDivElement>('toast');
  const photoHint = $<HTMLDivElement>('photo-hint');
  const helpModal = $<HTMLElement>('help-modal');
  const settingsModal = $<HTMLElement>('settings-modal');
  const creditsModal = $<HTMLElement>('credits-modal');
  const mapModal = $<HTMLElement>('map-modal');
  const mapCanvas = $<HTMLCanvasElement>('map-canvas');
  const mapCurrent = $<HTMLParagraphElement>('map-current');
  const mapDestinationList = $<HTMLDivElement>('map-destination-list');
  const mapSelectionEl = $<HTMLParagraphElement>('map-selection');
  const btnMapTravel = $<HTMLButtonElement>('btn-map-travel');
  const minimapCanvas = $<HTMLCanvasElement>('minimap-canvas');
  const btnMinimap = $<HTMLButtonElement>('btn-minimap');
  const btnHudMap = $<HTMLButtonElement>('btn-hud-map');
  const btnHudPause = $<HTMLButtonElement>('btn-hud-pause');
  const btnHudPhoto = $<HTMLButtonElement>('btn-hud-photo');
  const btnHudMute = $<HTMLButtonElement>('btn-hud-mute');
  const btnTitleSound = $<HTMLButtonElement>('btn-title-sound');
  const startLocationSelect = $<HTMLSelectElement>('start-location');
  const btnRandomStart = $<HTMLButtonElement>('btn-random-start');
  const startHint = $<HTMLParagraphElement>('start-hint');
  const btnAutoStart = $<HTMLButtonElement>('btn-auto-start');
  const btnPauseAuto = $<HTMLButtonElement>('btn-pause-auto');
  const btnPauseSound = $<HTMLButtonElement>('btn-pause-sound');
  const btnPauseMusic = $<HTMLButtonElement>('btn-pause-music');
  const btnMusicOpen = $<HTMLButtonElement>('btn-music-open');
  const musicScreen = $<HTMLElement>('music-screen');
  const musicNowTitle = $<HTMLParagraphElement>('music-now-title');
  const musicNowMeta = $<HTMLParagraphElement>('music-now-meta');
  const musicListEl = $<HTMLOListElement>('music-list');
  const musicTabCore = $<HTMLButtonElement>('music-tab-core');
  const musicTabAll = $<HTMLButtonElement>('music-tab-all');
  const btnMusicClose = $<HTMLButtonElement>('btn-music-close');
  const btnMusicPrev = $<HTMLButtonElement>('btn-music-prev');
  const btnMusicToggle = $<HTMLButtonElement>('btn-music-toggle');
  const btnMusicNext = $<HTMLButtonElement>('btn-music-next');
  const btnMusicAuto = $<HTMLButtonElement>('btn-music-auto');
  const btnMusicMode = $<HTMLButtonElement>('btn-music-mode');
  const btnMusicMute = $<HTMLButtonElement>('btn-music-mute');
  const musicLoop = $<HTMLInputElement>('music-loop');
  const bgmLabel = $<HTMLDivElement>('bgm-label');
  const bgmMini = $<HTMLDivElement>('bgm-mini');
  const btnBgmPrev = $<HTMLButtonElement>('btn-bgm-prev');
  const btnBgmToggle = $<HTMLButtonElement>('btn-bgm-toggle');
  const btnBgmNext = $<HTMLButtonElement>('btn-bgm-next');
  const btnBgmList = $<HTMLButtonElement>('btn-bgm-list');
  const autoBadge = $<HTMLDivElement>('auto-badge');
  const btnPauseMap = $<HTMLButtonElement>('btn-pause-map');
  const btnMapClose = $<HTMLButtonElement>('btn-map-close');
  const btnAudioUnlock = $<HTMLButtonElement>('btn-audio-unlock');
  const btnPhotoExit = $<HTMLButtonElement>('btn-photo-exit');
  const titleHint = $<HTMLParagraphElement>('title-hint');
  const joystick = $<HTMLDivElement>('joystick');
  const joystickKnob = $<HTMLDivElement>('joystick-knob');

  let settings = loadSettings();
  let screen: 'title' | 'playing' | 'paused' | 'ended' = 'title';
  let photoMode = false;
  let pointerLocked = false;
  let hasLockedOnce = false;
  let dragging = false;
  let lastDragX = 0;
  let lastDragY = 0;
  let toastTimer: number | null = null;
  let playerTimeScale = 1;
  let renderEnabled = true;
  let debugCam: { x: number; y: number; z: number; yaw: number; pitch: number; fov?: number } | null = null;
  let elapsed = 0;
  let lastTime = performance.now();
  let mapOpen = false;
  let mapReturnScreen: 'playing' | 'paused' | null = null;
  let mapSelected: MapSelection | null = null;
  let mapSelectedDestinationId: string | null = null;
  let mapSelectedPitch = 0;
  let mapSelectionSnapped = false;
  let mapSelectionError = '';
  let touchMode = false;
  const touchMove = { x: 0, y: 0 };
  let joystickTouchId: number | null = null;
  let lookTouchId: number | null = null;
  let lastLookX = 0;
  let lastLookY = 0;
  let lastTouchAt = -1e9;
  let minimapTimer = 0;
  let audioUiTimer = 0;
  let lastAreaName = '';
  let lastZone: ZoneId | null = null;
  let lastAudioArea = '';
  let autoMode = false;
  let autoIndex = 0;
  let startSelection: StartSelection = DEFAULT_START_ID;
  let lastStartId: string | null = null;
  let musicOpen = false;
  let musicContext: 'title' | 'overlay' | null = null;
  let musicTab: 'core' | 'all' = 'core';
  let lastMusicTrackId = CAROLS[0].id;
  const TOUCH_LOOK_SCALE = 1.9;

  // ---------- レンダラー・シーン ----------
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  // 夜の街と館内が暗くつぶれないよう、露出をやや明るめに設定する
  renderer.toneMappingExposure = 1.18;
  renderer.setClearColor('#050912', 1);
  // ポストプロセス（ブルーム）で複数パスを描くため、描画統計はフレームごとに手動リセットする
  renderer.info.autoReset = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(settings.fov, window.innerWidth / window.innerHeight, 0.08, 2400);
  camera.rotation.order = 'YXZ';

  const models = await loadHeroModels();
  const world: World = createWorld(scene, models);
  const controller = new PlayerController(world.collision, START.x, START.z, START.yaw);
  controller.reset(START.x, START.z, START.yaw, START.pitch);
  world.setTimeOfDay(settings.timeOfDay);

  // ---------- R8: 夜の粉雪（カメラのまわりを舞う軽いパーティクル。全画質で有効） ----------
  const SNOW_COUNT = 1400;
  const SNOW_BOX_X = 40;
  const SNOW_BOX_Y = 22;
  const SNOW_BOX_Z = 40;
  const snowPos = new Float32Array(SNOW_COUNT * 3);
  const snowSeed = new Float32Array(SNOW_COUNT * 3);
  let snowSeedState = 0x51f15e;
  const snowRand = (): number => {
    snowSeedState = (snowSeedState * 1664525 + 1013904223) >>> 0;
    return snowSeedState / 4294967296;
  };
  for (let i = 0; i < SNOW_COUNT; i++) {
    snowPos[i * 3] = (snowRand() - 0.5) * SNOW_BOX_X;
    snowPos[i * 3 + 1] = camera.position.y - 5 + snowRand() * SNOW_BOX_Y;
    snowPos[i * 3 + 2] = (snowRand() - 0.5) * SNOW_BOX_Z;
    snowSeed[i * 3] = snowRand() * Math.PI * 2; // 位相
    snowSeed[i * 3 + 1] = 0.42 + snowRand() * 0.55; // 落下速度
    snowSeed[i * 3 + 2] = 0.35 + snowRand() * 0.75; // 揺れ幅
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowCanvas = document.createElement('canvas');
  snowCanvas.width = 64;
  snowCanvas.height = 64;
  const sctx = snowCanvas.getContext('2d');
  if (sctx) {
    const grad = sctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(240,247,255,0.85)');
    grad.addColorStop(1, 'rgba(230,242,255,0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 64, 64);
  }
  const snowTex = new THREE.CanvasTexture(snowCanvas);
  snowTex.colorSpace = THREE.SRGBColorSpace;
  const snowMat = new THREE.PointsMaterial({
    map: snowTex,
    size: 0.062,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.66,
    depthWrite: false,
    color: '#edf4ff',
    fog: true,
  });
  const snowfall = new THREE.Points(snowGeo, snowMat);
  snowfall.name = 'snowfall';
  snowfall.frustumCulled = false;
  snowfall.renderOrder = 3;
  scene.add(snowfall);
  const updateSnow = (dt: number, elapsedSec: number, camX: number, camY: number, camZ: number): void => {
    const posAttr = snowGeo.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < SNOW_COUNT; i++) {
      const j = i * 3;
      const phase = snowSeed[j];
      const fall = snowSeed[j + 1];
      const drift = snowSeed[j + 2];
      let x = arr[j] + (Math.sin(elapsedSec * 0.55 + phase) * 0.42 + 0.08) * drift * dt;
      let y = arr[j + 1] - (fall + Math.sin(elapsedSec * 0.9 + phase) * 0.06) * dt;
      let z = arr[j + 2] + Math.cos(elapsedSec * 0.47 + phase * 1.3) * 0.34 * drift * dt;
      // カメラを中心にした箱の中へ折り返す
      let dx = x - camX;
      dx = ((((dx + SNOW_BOX_X / 2) % SNOW_BOX_X) + SNOW_BOX_X) % SNOW_BOX_X) - SNOW_BOX_X / 2;
      let dz = z - camZ;
      dz = ((((dz + SNOW_BOX_Z / 2) % SNOW_BOX_Z) + SNOW_BOX_Z) % SNOW_BOX_Z) - SNOW_BOX_Z / 2;
      let dy = y - (camY - 6);
      dy = ((dy % SNOW_BOX_Y) + SNOW_BOX_Y) % SNOW_BOX_Y;
      x = camX + dx;
      z = camZ + dz;
      y = camY - 6 + dy;
      arr[j] = x;
      arr[j + 1] = y;
      arr[j + 2] = z;
    }
    posAttr.needsUpdate = true;
  };

  const audio = new AudioEngine();
  audio.setSettings({
    master: settings.master,
    bgm: settings.bgm,
    ambient: settings.ambient,
    sfx: settings.sfx,
    muted: settings.muted,
  });

  // ---------- 選択的ブルーム（高・中画質のみ。発光体・窓・電飾のレイヤーだけをにじませる） ----------
  const BLOOM_LAYER = 1;
  const bloomComposer = new EffectComposer(renderer);
  bloomComposer.renderToScreen = false;
  const bloomRenderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.38, 0.32, 1.0);
  bloomComposer.addPass(bloomRenderPass);
  bloomComposer.addPass(bloomPass);

  const finalComposer = new EffectComposer(renderer);
  const finalRenderPass = new RenderPass(scene, camera);
  const mixPass = new ShaderPass(
    new THREE.ShaderMaterial({
      uniforms: {
        baseTexture: { value: null },
        bloomTexture: { value: bloomComposer.renderTarget2.texture },
        bloomIntensity: { value: 1.0 },
        uTime: { value: 0.0 },
        uGrain: { value: 0.016 },
        uVignette: { value: 0.085 },
        uGrade: { value: 1.0 },
      },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform sampler2D baseTexture;
        uniform sampler2D bloomTexture;
        uniform float bloomIntensity;
        uniform float uTime;
        uniform float uGrain;
        uniform float uVignette;
        uniform float uGrade;
        varying vec2 vUv;
        float grainHash(vec2 p) {
          return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453123);
        }
        void main() {
          vec4 base = texture2D(baseTexture, vUv);
          vec4 bloom = texture2D(bloomTexture, vUv);
          vec3 c = base.rgb + bloom.rgb * bloomIntensity;
          // R8.8: 写真らしい寒暖の分離（暗部はわずかに青、明部は暖色）と軽いコントラスト
          float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
          float warm = smoothstep(0.04, 0.85, lum);
          vec3 grade = mix(vec3(0.95, 0.98, 1.04), vec3(1.04, 1.0, 0.95), warm);
          c *= mix(vec3(1.0), grade, uGrade);
          c = max(vec3(0.0), (c - 0.01) * (1.0 + 0.045 * uGrade) + 0.01);
          float satLum = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(satLum), c, 1.0 + 0.03 * uGrade);
          // 弱いビネット
          vec2 vp = vUv * 2.0 - 1.0;
          c *= 1.0 - dot(vp, vp) * uVignette;
          // フィルムグレイン（暗部にやや強く出す）
          float g = grainHash(gl_FragCoord.xy + vec2(uTime * 41.0, uTime * 23.0)) - 0.5;
          float grainWeight = 0.55 + 0.45 * (1.0 - smoothstep(0.0, 1.0, lum));
          c += vec3(g * uGrain * grainWeight);
          gl_FragColor = vec4(max(vec3(0.0), c), base.a);
        }
      `,
    }),
    'baseTexture',
  );
  mixPass.needsSwap = true;
  const outputPass = new OutputPass();
  finalComposer.addPass(finalRenderPass);
  finalComposer.addPass(mixPass);
  finalComposer.addPass(outputPass);

  const bloomBlack = new THREE.Color('#000000');
  const markBloomObjects = (): void => {
    scene.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Sprite)) return;
      if (obj.name === 'sky-dome' || obj.name === 'stars' || obj.name === 'moon' || obj.name === 'moonHalo') return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      let bloom = false;
      for (const raw of mats) {
        const m = raw as THREE.Material & {
          isMeshBasicMaterial?: boolean;
          isPointsMaterial?: boolean;
          isSpriteMaterial?: boolean;
          emissive?: THREE.Color;
          emissiveIntensity?: number;
        };
        if (!m) continue;
        if (m.userData?.bloom === true) bloom = true;
        if (m.isPointsMaterial) bloom = true;
        if (m.emissive && (m.emissiveIntensity ?? 0) >= 1.5 && m.emissive.r + m.emissive.g + m.emissive.b > 0.25) bloom = true;
      }
      if (bloom) obj.layers.enable(BLOOM_LAYER);
      else obj.layers.disable(BLOOM_LAYER);
    });
  };
  markBloomObjects();
  // R6: ブルーム抽出パスでは非発光の不透明メッシュを黒く描いて深度を書き込み、
  // 壁の向こうにある発光体のブルームが壁を透けて見えるのを防ぐ（透明なガラスは遮蔽に使わない）
  const bloomOccluderMat = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false });
  const bloomOccluders: { mesh: THREE.Mesh; material: THREE.Material | THREE.Material[] }[] = [];
  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.name === 'sky-dome' || obj.name === 'moon' || obj.name === 'moonHalo') return;
    if (obj.layers.isEnabled(BLOOM_LAYER)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    if (mats.some((m) => (m as THREE.Material & { transparent?: boolean }).transparent === true)) return;
    bloomOccluders.push({ mesh: obj, material: obj.material });
  });
  let bloomEnabled = settings.quality !== 'low';

  function applyRendererSize(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setPixelRatio(effectivePixelRatio());
    renderer.setSize(w, h, false);
    bloomComposer.setPixelRatio(effectivePixelRatio());
    bloomComposer.setSize(w, h);
    finalComposer.setPixelRatio(effectivePixelRatio());
    finalComposer.setSize(w, h);
    bloomPass.setSize(w, h);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
  }

  function effectivePixelRatio(): number {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (settings.quality === 'high') return Math.min(dpr, 1.5);
    if (settings.quality === 'medium') return Math.min(dpr, 1.0);
    return Math.min(dpr, 0.7);
  }

  function applyQuality(): void {
    applyRendererSize();
    // 高・中画質では選択的ブルームを有効にする（低画質は軽量な直接描画）
    bloomEnabled = settings.quality !== 'low';
    bloomPass.strength = settings.quality === 'high' ? 0.44 : 0.3;
    bloomPass.radius = settings.quality === 'high' ? 0.4 : 0.34;
    mixPass.uniforms.bloomIntensity.value = settings.quality === 'high' ? 0.64 : 0.52;
    // 低画質では遠景のビル群などを省いて描画負荷を下げる
    const hideInLow = settings.quality === 'low';
    scene.traverse((obj) => {
      if (!obj.name) return;
      if (
        obj.name === 'skyline-a' ||
        obj.name === 'skyline-b' ||
        obj.name === 'skyline-c' ||
        obj.name === 'city-building' ||
        obj.name === 'jr-train' ||
        obj.name === 'people-bodies' ||
        obj.name === 'people-heads' ||
        obj.name.startsWith('background-') ||
        obj.name.startsWith('garden-people-')
      ) {
        obj.visible = !hideInLow;
      }
      // マテリアル単位の低画質非表示（背景のビル群・補助サイン・一部の店先・雪など）
      if (obj instanceof THREE.Mesh) {
        const mat = Array.isArray(obj.material) ? obj.material[0] : (obj.material as THREE.Material);
        if (mat && mat.userData && mat.userData.lowHide === true) obj.visible = !hideInLow;
      }
    });
    world.setTimeOfDay(settings.timeOfDay);
    saveSettings(settings);
  }

  function applyFov(): void {
    camera.fov = settings.fov;
    camera.updateProjectionMatrix();
  }

  function applyAudioSettings(): void {
    audio.setSettings({
      master: settings.master,
      bgm: settings.bgm,
      ambient: settings.ambient,
      sfx: settings.sfx,
      muted: settings.muted,
    });
    const muteBox = $<HTMLInputElement>('set-mute');
    muteBox.checked = settings.muted;
  }

  // ---------- タッチ端末の判定と UI 文言 ----------
  function detectTouchMode(): boolean {
    try {
      const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
      const noHover = typeof window.matchMedia === 'function' && window.matchMedia('(hover: none)').matches;
      const hasTouch = (navigator.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in window;
      return coarse || (hasTouch && noHover) || (hasTouch && 'ontouchstart' in window && navigator.maxTouchPoints > 0);
    } catch {
      return false;
    }
  }

  function updatePhotoUi(): void {
    btnHudPhoto.textContent = photoMode ? '写真終了' : '写真';
    btnHudPhoto.setAttribute('aria-pressed', String(photoMode));
    photoHint.textContent = touchMode ? '写真モード — 写真を終了で戻る' : '写真モード — P / Esc で戻る';
    btnPhotoExit.classList.toggle('hidden', !(photoMode && touchMode));
  }

  function applyTouchMode(): void {
    document.body.classList.toggle('touch-mode', touchMode);
    titleHint.textContent = touchMode
      ? 'タップで開始します。開始場所は上で選べます。左スティックで歩き、画面ドラッグで見回します。右上のボタンで地図・写真・音・停止。音は右上の音ボタンで ON／OFF。'
      : 'クリックで開始します。開始場所は上で選べます（「🎲 おまかせ」も便利です）。マウスで見回し、WASD / 矢印キーで歩きます。Esc で一時停止。音は「♪ 音: ON」/ M で切り替え。';
    lastAreaName = '';
    updateHudButtons();
    updatePhotoUi();
  }

  function enableTouchMode(): void {
    if (touchMode) return;
    touchMode = true;
    applyTouchMode();
  }

  touchMode = detectTouchMode();
  applyTouchMode();

  // ---------- 入力 ----------
  const keys = new Set<string>();
  const input: InputState = {
    forward: false,
    back: false,
    left: false,
    right: false,
    turnLeft: false,
    turnRight: false,
    lookUp: false,
    lookDown: false,
    sprint: false,
    standStill: false,
    mouseDX: 0,
    mouseDY: 0,
    moveX: 0,
    moveY: 0,
  };

  function syncInput(): void {
    input.forward = keys.has('KeyW') || keys.has('ArrowUp');
    input.back = keys.has('KeyS') || keys.has('ArrowDown');
    input.left = keys.has('KeyA') || keys.has('ArrowLeft');
    input.right = keys.has('KeyD') || keys.has('ArrowRight');
    input.sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
    input.standStill = keys.has('Space');
    input.turnLeft = keys.has('KeyQ');
    input.turnRight = keys.has('KeyE');
    input.lookUp = keys.has('KeyR');
    input.lookDown = keys.has('KeyF');
    input.moveX = touchMove.x;
    input.moveY = touchMove.y;
  }

  function clearInput(): void {
    keys.clear();
    resetJoystick();
    syncInput();
    input.mouseDX = 0;
    input.mouseDY = 0;
    lookTouchId = null;
    dragging = false;
  }

  function requestPointerLock(): void {
    if (screen !== 'playing' || autoMode) return;
    if (document.pointerLockElement === canvas) return;
    try {
      const maybePromise = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {
          /* Pointer Lock 不可の環境ではドラッグ視点にフォールバック */
        });
      }
    } catch {
      /* noop */
    }
  }

  document.addEventListener('pointerlockchange', () => {
    const locked = document.pointerLockElement === canvas;
    const wasLocked = pointerLocked;
    pointerLocked = locked;
    if (locked) {
      hasLockedOnce = true;
    } else if (wasLocked && screen === 'playing' && !autoMode) {
      if (photoMode) {
        setPhotoMode(false);
      } else {
        pauseGame();
      }
    }
  });
  document.addEventListener('pointerlockerror', () => {
    /* ロック不可でも操作は継続できる */
  });

  window.addEventListener('mousemove', (e) => {
    if (screen !== 'playing' || autoMode) return;
    if (pointerLocked) {
      input.mouseDX += e.movementX || 0;
      input.mouseDY += e.movementY || 0;
    } else if (dragging) {
      const dx = e.clientX - lastDragX;
      const dy = e.clientY - lastDragY;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      input.mouseDX += dx;
      input.mouseDY += dy;
    }
  });
  canvas.addEventListener('mousedown', (e) => {
    if (screen !== 'playing') return;
    // タッチの直後にブラウザが合成する mousedown は無視する
    if (performance.now() - lastTouchAt < 800) return;
    // オート散策中はマウスをキャプチャせず、クリックも無視する（カーソルを奪わない）
    if (autoMode) return;
    if (!pointerLocked) {
      if (!hasLockedOnce) {
        requestPointerLock();
      }
      dragging = true;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
    }
  });
  window.addEventListener('mouseup', () => {
    dragging = false;
  });

  // ---------- タッチ操作（左スティック・画面ドラッグ・音声アンロック） ----------
  function resetJoystick(): void {
    joystickTouchId = null;
    touchMove.x = 0;
    touchMove.y = 0;
    joystick.classList.remove('active');
    joystickKnob.style.transform = 'translate(-50%, -50%)';
    syncInput();
  }

  function updateJoystickFromTouch(t: Touch): void {
    const rect = joystick.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = t.clientX - cx;
    let dy = t.clientY - cy;
    const maxR = Math.max(1, rect.width * 0.34);
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    touchMove.x = dx / maxR;
    touchMove.y = -dy / maxR;
    joystickKnob.style.transform = `translate(-50%, -50%) translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
    syncInput();
  }

  function findTouch(list: TouchList, id: number): Touch | null {
    for (let i = 0; i < list.length; i++) {
      if (list[i].identifier === id) return list[i];
    }
    return null;
  }

  // 左スティック（Touch Events。iOS Safari の座標が確実に取れる）
  joystick.addEventListener(
    'touchstart',
    (e) => {
      if (screen !== 'playing') return;
      if (autoMode) setAutoMode(false, '手動操作でオート散策を解除しました');
      lastTouchAt = performance.now();
      enableTouchMode();
      if (joystickTouchId !== null) return;
      const t = e.changedTouches[0];
      if (!t) return;
      joystickTouchId = t.identifier;
      joystick.classList.add('active');
      updateJoystickFromTouch(t);
      e.preventDefault();
      e.stopPropagation();
    },
    { passive: false },
  );
  joystick.addEventListener(
    'touchmove',
    (e) => {
      if (joystickTouchId === null) return;
      const t = findTouch(e.changedTouches, joystickTouchId);
      if (t) updateJoystickFromTouch(t);
      e.preventDefault();
    },
    { passive: false },
  );
  const endJoystickTouch = (e: TouchEvent): void => {
    if (joystickTouchId === null) return;
    if (findTouch(e.changedTouches, joystickTouchId)) resetJoystick();
    e.preventDefault();
  };
  joystick.addEventListener('touchend', endJoystickTouch, { passive: false });
  joystick.addEventListener('touchcancel', endJoystickTouch, { passive: false });
  joystick.addEventListener('contextmenu', (e) => e.preventDefault());

  // 画面ドラッグで見回す（見回し用の指とスティックの指を別々に追跡する）
  canvas.addEventListener(
    'touchstart',
    (e) => {
      if (screen !== 'playing') return;
      if (autoMode) setAutoMode(false, '手動操作でオート散策を解除しました');
      lastTouchAt = performance.now();
      enableTouchMode();
      if (lookTouchId === null) {
        const t = e.changedTouches[0];
        if (t) {
          lookTouchId = t.identifier;
          lastLookX = t.clientX;
          lastLookY = t.clientY;
        }
      }
      e.preventDefault();
    },
    { passive: false },
  );
  canvas.addEventListener(
    'touchmove',
    (e) => {
      if (screen === 'playing' && lookTouchId !== null) {
        const t = findTouch(e.changedTouches, lookTouchId);
        if (t) {
          const dx = t.clientX - lastLookX;
          const dy = t.clientY - lastLookY;
          lastLookX = t.clientX;
          lastLookY = t.clientY;
          input.mouseDX += dx * TOUCH_LOOK_SCALE;
          input.mouseDY += dy * TOUCH_LOOK_SCALE;
        }
      }
      e.preventDefault();
    },
    { passive: false },
  );
  const endTouchLook = (e: TouchEvent): void => {
    if (lookTouchId === null) return;
    if (findTouch(e.changedTouches, lookTouchId)) lookTouchId = null;
    e.preventDefault();
  };
  canvas.addEventListener('touchend', endTouchLook, { passive: false });
  canvas.addEventListener('touchcancel', endTouchLook, { passive: false });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  // 最初のユーザー操作で iOS 向けの音声アンロックを同期的に実行する
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (e.pointerType === 'touch') {
        lastTouchAt = performance.now();
        enableTouchMode();
      }
      audio.unlock();
    },
    { capture: true, passive: true },
  );
  window.addEventListener(
    'touchstart',
    () => {
      enableTouchMode();
      audio.unlock();
    },
    { capture: true, passive: true },
  );

  window.addEventListener('keydown', (e) => {
    if (musicOpen) {
      if (e.code === 'Escape') {
        closeMusicScreen();
        e.preventDefault();
        return;
      }
      if (e.code === 'KeyM') {
        toggleMute();
        updateMusicUi();
        e.preventDefault();
        return;
      }
      return;
    }
    if (e.code === 'Escape' || e.code === 'Tab') {
      if (!mapModal.classList.contains('hidden')) {
        if (e.code === 'Escape' || e.code === 'Tab') {
          closeMap();
          e.preventDefault();
        }
        return;
      }
      if (e.code === 'Tab' && screen === 'playing' && helpModal.classList.contains('hidden') && settingsModal.classList.contains('hidden') && creditsModal.classList.contains('hidden')) {
        e.preventDefault();
        openMap();
        return;
      }
    }
    if (e.code === 'Escape') {
      if (!helpModal.classList.contains('hidden')) {
        hideModal(helpModal);
        e.preventDefault();
        return;
      }
      if (!settingsModal.classList.contains('hidden')) {
        hideModal(settingsModal);
        e.preventDefault();
        return;
      }
      if (!creditsModal.classList.contains('hidden')) {
        hideModal(creditsModal);
        e.preventDefault();
        return;
      }
      if (screen === 'playing') {
        if (photoMode) {
          setPhotoMode(false);
          e.preventDefault();
        } else {
          pauseGame();
          e.preventDefault();
        }
      } else if (screen === 'paused') {
        resumeGame();
        e.preventDefault();
      }
      return;
    }
    if (screen !== 'playing') return;
    if (e.code === 'KeyO' && !photoMode) {
      setAutoMode(!autoMode, autoMode ? 'オート散策を終了しました' : 'オート散策を開始しました — 手動操作か O で解除');
      e.preventDefault();
      return;
    }
    const manualMoveKeys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'];
    if (autoMode && manualMoveKeys.includes(e.code)) {
      setAutoMode(false, '手動操作でオート散策を解除しました');
    }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
    syncInput();
    if (e.repeat) return;
    if (e.code === 'KeyP') {
      setPhotoMode(!photoMode);
    } else if (e.code === 'KeyM') {
      toggleMute();
    } else if (photoMode) {
      const idx = heroIndexFromKey(e.code);
      if (idx !== null) jumpToHero(idx);
    }
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    syncInput();
  });
  window.addEventListener('blur', () => {
    clearInput();
    dragging = false;
  });

  // ---------- モーダル・画面遷移 ----------
  function openModal(modal: HTMLElement): void {
    show(modal);
  }
  function hideModal(modal: HTMLElement): void {
    hide(modal);
  }
  document.querySelectorAll<HTMLButtonElement>('.close-modal').forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-close');
      if (target) {
        const el = document.getElementById(target);
        if (el) hide(el);
      }
    });
  });

  function setPhotoMode(on: boolean): void {
    if (on && autoMode) setAutoMode(false);
    photoMode = on;
    document.body.classList.toggle('photo-mode', on);
    if (on) {
      show(photoHint);
      hide(toastEl);
    } else {
      hide(photoHint);
    }
    updatePhotoUi();
    updateBgmLabel();
    updateAutoUi();
  }

  function showToast(text: string, ms = 2600): void {
    if (photoMode) return;
    toastEl.textContent = text;
    show(toastEl);
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      hide(toastEl);
      toastTimer = null;
    }, ms);
  }

  function toggleMute(): void {
    settings.muted = !settings.muted;
    if (!settings.muted) audio.unlock();
    applyAudioSettings();
    saveSettings(settings);
    updateSettingsUi();
    updateHudButtons();
    updateAudioUi();
    showToast(settings.muted ? '🔇 ミュートしました（音ボタン / M で解除）' : '♪ 音を出しました（M で消音）');
  }

  function updateAutoUi(): void {
    const active = autoMode && screen === 'playing' && !photoMode;
    if (autoBadge.classList.contains('hidden') === active) {
      autoBadge.classList.toggle('hidden', !active);
    }
    btnPauseAuto.textContent = autoMode ? 'オート散策を止める' : 'オート散策ではじめる';
  }

  function updateHudButtons(): void {
    btnHudMute.textContent = settings.muted ? '音 OFF' : '音 ON';
    btnHudMute.setAttribute('aria-pressed', String(settings.muted));
    btnTitleSound.textContent = settings.muted ? '🔇 音: OFF' : '♪ 音: ON';
    btnTitleSound.setAttribute('aria-pressed', String(settings.muted));
    btnTitleSound.setAttribute('aria-label', settings.muted ? '音を出す' : '音を消す');
    btnPauseSound.textContent = settings.muted ? '音を出す' : '音を消す';
    btnMusicMute.textContent = settings.muted ? '🔇 音を OFF' : '♪ 音を ON';
    btnHudPause.textContent = touchMode ? '停止' : '一時停止';
    btnHudPause.setAttribute('aria-label', touchMode ? '一時停止' : '一時停止（Esc）');
    updatePhotoUi();
    updateAutoUi();
  }

  let lastBgmLabelText = '';
  let lastBgmLabelMuted = false;
  function updateBgmLabel(): void {
    const visible = screen === 'playing' && !photoMode && audio.isStarted;
    if (!visible) {
      if (!bgmLabel.classList.contains('hidden')) bgmLabel.classList.add('hidden');
      return;
    }
    let text = '';
    if (audio.isAudible) {
      text = `♪ ${audio.currentBgmTitle}`;
    } else if (audio.isMuted) {
      text = touchMode ? '🔇 ミュート中 — 右上の音ボタンで音を出す' : '🔇 ミュート中 — M で音を出す';
    }
    if (!text) {
      if (!bgmLabel.classList.contains('hidden')) bgmLabel.classList.add('hidden');
      return;
    }
    if (text !== lastBgmLabelText) {
      lastBgmLabelText = text;
      bgmLabel.textContent = text;
    }
    if (lastBgmLabelMuted !== !audio.isAudible) {
      lastBgmLabelMuted = !audio.isAudible;
      bgmLabel.classList.toggle('muted', lastBgmLabelMuted);
    }
    if (bgmLabel.classList.contains('hidden')) bgmLabel.classList.remove('hidden');
  }

  function updateMiniPlayerUi(): void {
    const showMini = screen === 'playing' && !photoMode && audio.isPlaylistMode && !pointerLocked;
    if (bgmMini.classList.contains('hidden') === showMini) {
      bgmMini.classList.toggle('hidden', !showMini);
    }
    if (!showMini) return;
    btnBgmToggle.textContent = audio.isPausedState ? '▶' : '⏸';
    btnBgmToggle.setAttribute('aria-label', audio.isPausedState ? '再生' : '一時停止');
    lastMusicTrackId = audio.currentCarol.id;
  }

  function updateAudioUi(): void {
    const showPrompt = audio.needsGesture && (screen === 'playing' || screen === 'paused');
    btnAudioUnlock.classList.toggle('hidden', !showPrompt);
    updateBgmLabel();
    updateAutoUi();
    updateMiniPlayerUi();
    if (musicOpen) updateMusicUi();
  }

  function setAutoMode(on: boolean, message?: string): void {
    if (autoMode === on) return;
    autoMode = on;
    if (on) {
      autoIndex = nearestWaypointIndex(controller.x, controller.z);
      // オート散策中はマウスをキャプチャしない（PC でカーソルを奪わない）
      if (document.pointerLockElement === canvas) {
        try {
          document.exitPointerLock();
        } catch {
          /* noop */
        }
      }
    } else {
      input.forward = false;
      input.back = false;
      input.left = false;
      input.right = false;
      input.turnLeft = false;
      input.turnRight = false;
      input.lookUp = false;
      input.lookDown = false;
      input.sprint = false;
      input.standStill = false;
      input.moveX = 0;
      input.moveY = 0;
      input.mouseDX = 0;
      input.mouseDY = 0;
    }
    updateHudButtons();
    updateAutoUi();
    updateMiniPlayerUi();
    if (message) showToast(message, 3000);
  }

  // ---------- 音楽モード（BGM プレイリスト） ----------
  /** タブに対応するプレイリスト曲順コレクション */
  function playlistIdsForTab(tab: 'core' | 'all'): readonly string[] {
    return tab === 'all' ? CAROLS.map((c) => c.id) : CORE_CAROL_IDS;
  }

  /** 曲一覧を現在のタブに合わせて作り直す */
  function buildMusicList(): void {
    musicListEl.replaceChildren();
    const ids = playlistIdsForTab(musicTab);
    ids.forEach((id, index) => {
      const carol = getCarolById(id);
      if (!carol) return;
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'music-track';
      btn.dataset.trackId = carol.id;
      btn.setAttribute('aria-current', 'false');
      const num = document.createElement('span');
      num.className = 'track-num';
      num.textContent = String(index + 1).padStart(2, '0');
      const titles = document.createElement('span');
      titles.className = 'track-titles';
      const title = document.createElement('span');
      title.className = 'track-title';
      title.textContent = carol.title;
      const en = document.createElement('span');
      en.className = 'track-en';
      en.textContent = `${carol.titleEn} — ${carol.credit}`;
      titles.append(title, en);
      const meta = document.createElement('span');
      meta.className = 'track-meta';
      meta.textContent = formatDurationJa(carolDurationSeconds(carol));
      btn.append(num, titles, meta);
      btn.addEventListener('click', () => {
        audio.unlock();
        audio.playTrack(carol.id);
        lastMusicTrackId = carol.id;
        updateMusicUi();
        updateAudioUi();
      });
      li.append(btn);
      musicListEl.append(li);
    });
  }

  /**
   * 音楽モードのタブを切り替える。既定は「定番4曲」。
   * プレイリスト再生中に現在の曲が切り替え先に含まれない場合は、切り替え先の先頭曲へ移る。
   */
  function setMusicTab(tab: 'core' | 'all', switchTrackIfNeeded = true): void {
    musicTab = tab;
    const ids = playlistIdsForTab(tab);
    audio.setPlaylistCollection(ids);
    musicTabCore.classList.toggle('active', tab === 'core');
    musicTabCore.setAttribute('aria-selected', tab === 'core' ? 'true' : 'false');
    musicTabAll.classList.toggle('active', tab === 'all');
    musicTabAll.setAttribute('aria-selected', tab === 'all' ? 'true' : 'false');
    if (switchTrackIfNeeded && audio.isPlaylistMode && !ids.includes(audio.currentCarol.id)) {
      const first = ids[0];
      if (first) {
        audio.playTrack(first);
        lastMusicTrackId = first;
      }
    }
    buildMusicList();
    updateMusicUi();
  }

  function updateMusicUi(): void {
    if (!musicOpen) return;
    const carol = audio.currentCarol;
    const duration = formatDurationJa(carolDurationSeconds(carol));
    musicNowTitle.textContent = `♪ ${carol.title}`;
    musicNowMeta.textContent = `${carol.titleEn} — ${carol.credit}（${duration}・全${carol.passes ?? 1}パス）`;
    btnMusicToggle.textContent = audio.isPausedState ? '▶ 再生' : '⏸ 一時停止';
    musicLoop.checked = audio.loopSingle;
    btnMusicMode.classList.toggle('hidden', musicContext === 'title');
    btnMusicMode.textContent = audio.isPlaylistMode ? '場所に合わせる' : 'プレイリスト再生';
    btnMusicMute.textContent = settings.muted ? '🔇 音を OFF' : '♪ 音を ON';
    btnMusicClose.textContent = musicContext === 'title' ? 'タイトルへ戻る' : '散策に戻る';
    if (audio.isPlaylistMode) lastMusicTrackId = carol.id;
    musicListEl.querySelectorAll<HTMLButtonElement>('.music-track').forEach((btn) => {
      btn.setAttribute('aria-current', btn.dataset.trackId === carol.id ? 'true' : 'false');
    });
  }

  async function startMusicListening(trackId: string): Promise<void> {
    audio.restart();
    audio.setSettings({
      master: settings.master,
      bgm: settings.bgm,
      ambient: settings.ambient,
      sfx: settings.sfx,
      muted: settings.muted,
    });
    audio.setPlaylistCollection(playlistIdsForTab(musicTab));
    audio.setPlaybackMode('playlist', trackId);
    audio.setPaused(false);
    await audio.startGame();
    updateAudioUi();
    updateMusicUi();
  }

  async function openMusicScreen(context: 'title' | 'overlay'): Promise<void> {
    if (musicOpen) return;
    audio.unlock();
    musicOpen = true;
    musicContext = context;
    if (context === 'title') {
      // タイトルからは常に「定番4曲」を既定表示にする（前回の選択が定番外なら先頭曲へ）
      const coreIds = playlistIdsForTab('core');
      const trackId = coreIds.includes(lastMusicTrackId) ? lastMusicTrackId : coreIds[0];
      lastMusicTrackId = trackId;
      hide(titleScreen);
      hide(pauseScreen);
      hide(endScreen);
      show(musicScreen);
      setMusicTab('core', false);
      await startMusicListening(trackId);
      updateAudioUi();
      updateMusicUi();
    } else {
      // オーバーレイでは現在のプレイリストコレクションに合わせたタブを表示する
      const activeIds = audio.playlistTrackIds;
      const tab: 'core' | 'all' = activeIds.length >= CAROLS.length ? 'all' : 'core';
      if (screen === 'paused') {
        hide(pauseScreen);
        audio.setPaused(false);
      }
      show(musicScreen);
      setMusicTab(tab, false);
      updateMusicUi();
      updateAudioUi();
    }
  }

  function closeMusicScreen(): void {
    if (!musicOpen) return;
    musicOpen = false;
    hide(musicScreen);
    if (musicContext === 'title') {
      audio.stopGame();
      audio.setPlaybackMode('area');
      audio.restart();
      show(titleScreen);
      musicContext = null;
      updateAudioUi();
    } else {
      musicContext = null;
      if (screen === 'paused') {
        audio.setPaused(true);
        show(pauseScreen);
      }
      updateAudioUi();
    }
  }

  // ---------- マップ ----------
  const mapDestinationButtons = new Map<string, HTMLButtonElement>();

  function buildMapDestinationChips(): void {
    mapDestinationList.replaceChildren();
    mapDestinationButtons.clear();
    MAP_DESTINATIONS.forEach((dest, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'map-chip';
      btn.dataset.destinationId = dest.id;
      btn.setAttribute('aria-pressed', 'false');
      const num = document.createElement('span');
      num.className = 'chip-num';
      num.textContent = String(index + 1);
      const name = document.createElement('span');
      name.textContent = dest.name;
      btn.append(num, name);
      btn.addEventListener('click', () => selectMapDestination(dest));
      mapDestinationButtons.set(dest.id, btn);
      mapDestinationList.append(btn);
    });
  }

  function syncMapSelectionUi(): void {
    mapDestinationButtons.forEach((btn, id) => {
      btn.setAttribute('aria-pressed', String(id === mapSelectedDestinationId));
    });
    btnMapTravel.disabled = mapSelected === null;
    if (mapSelectionError) {
      mapSelectionEl.textContent = mapSelectionError;
      mapSelectionEl.className = 'map-selection unavailable';
      return;
    }
    if (!mapSelected) {
      mapSelectionEl.textContent = '地図上の場所か、スポットを選んでください。';
      mapSelectionEl.className = 'map-selection';
      return;
    }
    const note = mapSelectionSnapped ? ' ／ 近くの歩ける場所へ合わせました' : '';
    mapSelectionEl.textContent = `移動先: ${mapSelected.label}（${mapSelected.x.toFixed(1)}, ${mapSelected.z.toFixed(1)}）${note}`;
    mapSelectionEl.className = 'map-selection ready';
  }

  function resetMapSelection(): void {
    mapSelected = null;
    mapSelectedDestinationId = null;
    mapSelectedPitch = 0;
    mapSelectionSnapped = false;
    mapSelectionError = '';
    syncMapSelectionUi();
  }

  function selectMapDestination(dest: MapDestination): void {
    mapSelected = { x: dest.x, z: dest.z, yaw: dest.yaw, label: dest.name };
    mapSelectedDestinationId = dest.id;
    mapSelectedPitch = dest.pitch;
    mapSelectionSnapped = false;
    mapSelectionError = '';
    syncMapSelectionUi();
    updateMapOverlay();
  }

  function selectMapPoint(clientX: number, clientY: number): void {
    const dest = nearestMapDestination(mapCanvas, clientX, clientY);
    if (dest) {
      selectMapDestination(dest);
      return;
    }
    const raw = mapClientPointToWorld(mapCanvas, clientX, clientY);
    const snapped = findNearestWalkablePoint(raw.x, raw.z, world.collision, 22);
    if (!snapped) {
      mapSelected = null;
      mapSelectedDestinationId = null;
      mapSelectedPitch = 0;
      mapSelectionSnapped = false;
      mapSelectionError = 'その場所には移動できません。歩ける場所を選んでください。';
      syncMapSelectionUi();
      updateMapOverlay();
      return;
    }
    const snap = controller.snapshot();
    const area = areaInfoAt(snapped.x, snapped.z, floorHeightAt(snapped.x, snapped.z));
    mapSelected = {
      x: snapped.x,
      z: snapped.z,
      yaw: Math.round((snap.yaw * 180) / Math.PI),
      label: area.name,
    };
    mapSelectedDestinationId = null;
    mapSelectedPitch = 0;
    mapSelectionSnapped = Math.hypot(raw.x - snapped.x, raw.z - snapped.z) > 0.05;
    mapSelectionError = '';
    syncMapSelectionUi();
    updateMapOverlay();
  }

  function updateMapOverlay(): void {
    const snap = controller.snapshot();
    const areaText = snap.area.sub ? `${snap.area.name} — ${snap.area.sub}` : snap.area.name;
    mapCurrent.textContent = `現在地: ${areaText}（Zone ${snap.zone}）`;
    drawGardenMap(mapCanvas, { x: snap.x, z: snap.z, yaw: snap.yaw, zone: snap.zone }, { selected: mapSelected });
  }

  function openMap(): void {
    if (mapOpen) return;
    if (screen !== 'playing' && screen !== 'paused') return;
    mapReturnScreen = screen;
    mapOpen = true;
    if (screen === 'playing') {
      screen = 'paused';
      clearInput();
      audio.setPaused(true);
      if (document.pointerLockElement === canvas) {
        try {
          document.exitPointerLock();
        } catch {
          /* noop */
        }
      }
      if (photoMode) setPhotoMode(false);
      updateAudioUi();
    }
    resetMapSelection();
    show(mapModal);
    // モーダルを表示してレイアウトが確定してから描画する
    window.requestAnimationFrame(() => {
      if (mapOpen) updateMapOverlay();
    });
  }

  function closeMap(): void {
    if (!mapOpen) return;
    mapOpen = false;
    hide(mapModal);
    const ret = mapReturnScreen;
    mapReturnScreen = null;
    resetMapSelection();
    if (ret === 'playing') {
      screen = 'playing';
      audio.setPaused(false);
      void audio.resumeIfNeeded();
      requestPointerLock();
      minimapTimer = 1;
      updateAudioUi();
    }
  }

  function travelToMapSelection(): void {
    if (!mapSelected) return;
    const sel = mapSelected;
    const pitch = mapSelectedPitch;
    controller.setPose(sel.x, sel.z, sel.yaw, pitch);
    if (autoMode) autoIndex = nearestWaypointIndex(sel.x, sel.z);
    const pose = controller.snapshot();
    camera.fov = settings.fov;
    camera.updateProjectionMatrix();
    camera.position.set(pose.x, pose.eyeY, pose.z);
    camera.rotation.set(pose.pitch, -pose.yaw, 0, 'YXZ');
    lastAreaName = '';
    lastZone = null;
    lastAudioArea = '';
    updateHud(pose);
    audio.setZone(pose.zone, pose.area.name);
    minimapTimer = 1;
    closeMap();
    showToast(`「${sel.label}」へ移動しました`, 2800);
  }

  function heroIndexFromKey(code: string): number | null {
    if (code.startsWith('Digit')) {
      const n = Number(code.slice(5));
      if (n >= 1 && n <= 9) return n - 1;
      if (n === 0) return 9;
    }
    if (code === 'Minus') return 10;
    return null;
  }

  function jumpToHero(index: number): void {
    const v = HERO_VIEWS[index];
    if (!v) return;
    controller.setPose(v.x, v.z, v.yaw, v.pitch);
    camera.fov = v.fov;
    camera.updateProjectionMatrix();
    // 移動速度・頭揺れをリセット
    showToast(`ビュー ${v.id}: ${v.name}`, 2400);
  }

  function buildStartLocationOptions(): void {
    startLocationSelect.replaceChildren();
    for (const location of START_LOCATIONS) {
      const option = document.createElement('option');
      option.value = location.id;
      option.textContent = location.label;
      startLocationSelect.appendChild(option);
    }
    const randomOption = document.createElement('option');
    randomOption.value = RANDOM_START_ID;
    randomOption.textContent = 'おまかせ（毎回ランダム）';
    startLocationSelect.appendChild(randomOption);
    startLocationSelect.value = startSelection;
    syncStartLocationUi();
  }

  function syncStartLocationUi(): void {
    startLocationSelect.value = startSelection;
    if (startSelection === RANDOM_START_ID) {
      startHint.textContent = 'おまかせ: 散策をはじめるたびに候補からランダムに選びます（直前と同じ場所は避けます）。';
      return;
    }
    const location = getStartLocation(startSelection);
    startHint.textContent = `「${location.label}」から散策をはじめます。`;
  }

  function resolveStartLocation(): StartLocation {
    const location = pickStartLocation(startSelection, lastStartId);
    lastStartId = location.id;
    return location;
  }

  async function startGame(fresh = false, options: { playlistTrackId?: string; playlistIds?: readonly string[] } = {}): Promise<void> {
    audio.unlock();
    let freshStart: StartLocation | null = null;
    if (fresh) {
      freshStart = resolveStartLocation();
      controller.reset(freshStart.x, freshStart.z, freshStart.yaw, freshStart.pitch);
      audio.restart();
    }
    if (autoMode) autoIndex = nearestWaypointIndex(controller.x, controller.z);
    musicOpen = false;
    musicContext = null;
    hide(musicScreen);
    mapOpen = false;
    mapReturnScreen = null;
    hide(mapModal);
    hide(titleScreen);
    hide(pauseScreen);
    hide(endScreen);
    show(hud);
    if (photoMode) setPhotoMode(false);
    screen = 'playing';
    applyFov();
    world.setTimeOfDay(settings.timeOfDay);
    audio.setSettings({
      master: settings.master,
      bgm: settings.bgm,
      ambient: settings.ambient,
      sfx: settings.sfx,
      muted: settings.muted,
    });
    if (options.playlistTrackId) {
      lastMusicTrackId = options.playlistTrackId;
      audio.setPlaylistCollection(options.playlistIds ?? CORE_CAROL_IDS);
      audio.setPlaybackMode('playlist', options.playlistTrackId);
    } else {
      audio.setPlaybackMode('area');
    }
    audio.setPaused(false);
    const startSnap = controller.snapshot();
    audio.setZone(startSnap.zone, startSnap.area.name);
    await audio.startGame();
    updateHudButtons();
    updateAudioUi();
    minimapTimer = 1;
    if (!autoMode) requestPointerLock();
    const randomStart = fresh && startSelection === RANDOM_START_ID && freshStart ? freshStart : null;
    if (randomStart) {
      const suffix = autoMode ? ' — オート散策中（手動操作か O で解除）' : '';
      showToast(`おまかせ: 「${randomStart.label}」からスタート${suffix}`, 3800);
    } else if (touchMode) {
      showToast(settings.muted ? '左スティックで歩く・画面ドラッグで見回す／音は右上の音ボタンで音を出す' : '左スティックで歩く・画面ドラッグで見回す', 3600);
    } else if (settings.muted) {
      showToast('🔇 音: OFF（M キー / 設定で音を出す）', 3600);
    } else if (autoMode) {
      showToast('オート散策中 — 手動操作か O で解除', 3600);
    } else {
      showToast('♪ 音: ON（M キーで消音）', 2800);
    }
    updateBgmLabel();
    updateAutoUi();
  }

  function pauseGame(): void {
    if (screen !== 'playing') return;
    screen = 'paused';
    clearInput();
    audio.setPaused(true);
    show(pauseScreen);
    if (document.pointerLockElement === canvas) {
      try {
        document.exitPointerLock();
      } catch {
        /* noop */
      }
    }
    if (photoMode) setPhotoMode(false);
    updateAudioUi();
  }

  async function resumeGame(): Promise<void> {
    if (screen !== 'paused') return;
    audio.unlock();
    hide(pauseScreen);
    screen = 'playing';
    audio.setPaused(false);
    await audio.resumeIfNeeded();
    updateAudioUi();
    minimapTimer = 1;
    if (!autoMode) requestPointerLock();
  }

  function goToTitle(): void {
    screen = 'title';
    if (autoMode) setAutoMode(false);
    musicOpen = false;
    musicContext = null;
    hide(musicScreen);
    clearInput();
    audio.stopGame();
    audio.setPlaybackMode('area');
    if (photoMode) setPhotoMode(false);
    mapOpen = false;
    mapReturnScreen = null;
    hide(mapModal);
    hide(pauseScreen);
    hide(endScreen);
    hide(hud);
    show(titleScreen);
    controller.reset(START.x, START.z, START.yaw, START.pitch);
    updateAudioUi();
    if (document.pointerLockElement === canvas) {
      try {
        document.exitPointerLock();
      } catch {
        /* noop */
      }
    }
  }

  function endGame(): void {
    screen = 'ended';
    if (autoMode) setAutoMode(false);
    musicOpen = false;
    musicContext = null;
    hide(musicScreen);
    clearInput();
    audio.stopGame();
    audio.setPlaybackMode('area');
    if (photoMode) setPhotoMode(false);
    mapOpen = false;
    mapReturnScreen = null;
    hide(mapModal);
    hide(pauseScreen);
    hide(hud);
    show(endScreen);
    updateAudioUi();
    if (document.pointerLockElement === canvas) {
      try {
        document.exitPointerLock();
      } catch {
        /* noop */
      }
    }
  }

  startLocationSelect.addEventListener('change', () => {
    const value = startLocationSelect.value;
    startSelection = isStartSelection(value) ? value : DEFAULT_START_ID;
    syncStartLocationUi();
  });
  btnRandomStart.addEventListener('click', () => {
    startSelection = RANDOM_START_ID;
    syncStartLocationUi();
  });
  $<HTMLButtonElement>('btn-start').addEventListener('click', () => {
    audio.unlock();
    void startGame(true);
  });
  btnAutoStart.addEventListener('click', () => {
    audio.unlock();
    autoMode = true;
    void startGame(true);
  });
  btnMusicOpen.addEventListener('click', () => {
    void openMusicScreen('title');
  });
  btnPauseMusic.addEventListener('click', () => {
    if (screen === 'paused') void openMusicScreen('overlay');
  });
  btnMusicClose.addEventListener('click', () => closeMusicScreen());
  musicTabCore.addEventListener('click', () => setMusicTab('core'));
  musicTabAll.addEventListener('click', () => setMusicTab('all'));
  btnMusicPrev.addEventListener('click', () => {
    audio.prevTrack();
    updateMusicUi();
    updateAudioUi();
  });
  btnMusicNext.addEventListener('click', () => {
    audio.nextTrack();
    updateMusicUi();
    updateAudioUi();
  });
  btnMusicToggle.addEventListener('click', () => {
    audio.setPaused(!audio.isPausedState);
    updateMusicUi();
    updateAudioUi();
  });
  musicLoop.addEventListener('change', () => {
    audio.setPlaylistLoop(musicLoop.checked);
    updateMusicUi();
  });
  btnMusicMode.addEventListener('click', () => {
    if (audio.isPlaylistMode) audio.setPlaybackMode('area');
    else audio.setPlaybackMode('playlist', audio.currentCarol.id);
    updateMusicUi();
    updateAudioUi();
  });
  btnMusicMute.addEventListener('click', () => {
    toggleMute();
    updateMusicUi();
  });
  btnMusicAuto.addEventListener('click', () => {
    const trackId = audio.currentCarol.id;
    const ids = playlistIdsForTab(musicTab);
    lastMusicTrackId = trackId;
    hide(musicScreen);
    musicOpen = false;
    musicContext = null;
    if (screen === 'title') {
      autoMode = true;
      void startGame(true, { playlistTrackId: trackId, playlistIds: ids });
    } else if (screen === 'paused') {
      audio.setPlaylistCollection(ids);
      audio.setPlaybackMode('playlist', trackId);
      autoMode = true;
      autoIndex = nearestWaypointIndex(controller.x, controller.z);
      updateHudButtons();
      void resumeGame().then(() => {
        if (autoMode) showToast('オート散策で再生中 — 手動操作か O で解除', 3000);
      });
    } else if (screen === 'playing') {
      audio.setPlaylistCollection(ids);
      audio.setPlaybackMode('playlist', trackId);
      setAutoMode(true, 'オート散策で再生中 — 手動操作か O で解除');
    }
  });
  btnBgmPrev.addEventListener('click', () => {
    audio.prevTrack();
    updateAudioUi();
  });
  btnBgmNext.addEventListener('click', () => {
    audio.nextTrack();
    updateAudioUi();
  });
  btnBgmToggle.addEventListener('click', () => {
    audio.setPaused(!audio.isPausedState);
    updateAudioUi();
  });
  btnBgmList.addEventListener('click', () => {
    if (screen === 'playing' || screen === 'paused') void openMusicScreen('overlay');
  });
  btnPauseAuto.addEventListener('click', () => {
    if (screen !== 'paused') return;
    if (autoMode) {
      setAutoMode(false, 'オート散策を終了しました');
      void resumeGame();
    } else {
      autoMode = true;
      autoIndex = nearestWaypointIndex(controller.x, controller.z);
      updateHudButtons();
      void resumeGame().then(() => {
        if (autoMode) showToast('オート散策を開始しました — 手動操作か O で解除', 3000);
      });
    }
  });
  btnPauseSound.addEventListener('click', () => toggleMute());
  $<HTMLButtonElement>('btn-help').addEventListener('click', () => openModal(helpModal));
  $<HTMLButtonElement>('btn-settings').addEventListener('click', () => openModal(settingsModal));
  $<HTMLButtonElement>('btn-credits').addEventListener('click', () => openModal(creditsModal));
  $<HTMLButtonElement>('btn-resume').addEventListener('click', () => void resumeGame());
  $<HTMLButtonElement>('btn-pause-map').addEventListener('click', () => openMap());
  $<HTMLButtonElement>('btn-pause-help').addEventListener('click', () => openModal(helpModal));
  $<HTMLButtonElement>('btn-pause-settings').addEventListener('click', () => openModal(settingsModal));
  $<HTMLButtonElement>('btn-pause-credits').addEventListener('click', () => openModal(creditsModal));
  $<HTMLButtonElement>('btn-to-title').addEventListener('click', () => goToTitle());
  $<HTMLButtonElement>('btn-end').addEventListener('click', () => endGame());
  $<HTMLButtonElement>('btn-restart').addEventListener('click', () => void startGame(true));
  $<HTMLButtonElement>('btn-end-title').addEventListener('click', () => goToTitle());
  btnTitleSound.addEventListener('click', () => toggleMute());
  // HUD のボタン（タッチ・マウス共用）
  btnMinimap.addEventListener('click', () => openMap());
  btnHudMap.addEventListener('click', () => openMap());
  btnHudPause.addEventListener('click', () => {
    if (screen === 'playing') pauseGame();
  });
  btnHudPhoto.addEventListener('click', () => {
    if (screen !== 'playing') return;
    setPhotoMode(!photoMode);
  });
  btnPhotoExit.addEventListener('click', () => {
    if (photoMode) setPhotoMode(false);
  });
  btnHudMute.addEventListener('click', () => {
    if (screen === 'title' || screen === 'ended') return;
    toggleMute();
  });
  btnMapClose.addEventListener('click', () => closeMap());
  btnMapTravel.addEventListener('click', () => travelToMapSelection());
  mapCanvas.addEventListener('click', (e) => {
    if (!mapOpen) return;
    selectMapPoint(e.clientX, e.clientY);
  });
  btnAudioUnlock.addEventListener('click', () => {
    void audio.unlockAndResume().then(() => updateAudioUi());
  });

  // ---------- 設定 UI ----------
  const setFov = $<HTMLInputElement>('set-fov');
  const setSensitivity = $<HTMLInputElement>('set-sensitivity');
  const setMaster = $<HTMLInputElement>('set-master');
  const setBgm = $<HTMLInputElement>('set-bgm');
  const setAmbient = $<HTMLInputElement>('set-ambient');
  const setSfx = $<HTMLInputElement>('set-sfx');
  const setQuality = $<HTMLSelectElement>('set-quality');
  const setTime = $<HTMLSelectElement>('set-time');
  const setMute = $<HTMLInputElement>('set-mute');

  function updateSettingsUi(): void {
    setFov.value = String(settings.fov);
    setSensitivity.value = String(settings.sensitivity);
    setMaster.value = String(Math.round(settings.master * 100));
    setBgm.value = String(Math.round(settings.bgm * 100));
    setAmbient.value = String(Math.round(settings.ambient * 100));
    setSfx.value = String(Math.round(settings.sfx * 100));
    setQuality.value = settings.quality;
    setTime.value = settings.timeOfDay;
    setMute.checked = settings.muted;
    $<HTMLSpanElement>('val-fov').textContent = `${settings.fov}°`;
    $<HTMLSpanElement>('val-sensitivity').textContent = settings.sensitivity.toFixed(1);
    $<HTMLSpanElement>('val-master').textContent = `${Math.round(settings.master * 100)}%`;
    $<HTMLSpanElement>('val-bgm').textContent = `${Math.round(settings.bgm * 100)}%`;
    $<HTMLSpanElement>('val-ambient').textContent = `${Math.round(settings.ambient * 100)}%`;
    $<HTMLSpanElement>('val-sfx').textContent = `${Math.round(settings.sfx * 100)}%`;
  }

  setFov.addEventListener('input', () => {
    settings.fov = clampNumber(Number(setFov.value), 55, 95, 70);
    updateSettingsUi();
    saveSettings(settings);
    if (screen !== 'playing') applyFov();
    else if (!photoMode) applyFov();
  });
  setSensitivity.addEventListener('input', () => {
    settings.sensitivity = clampNumber(Number(setSensitivity.value), 0.3, 2.0, 1.0);
    updateSettingsUi();
    saveSettings(settings);
  });
  const volumeInput = (input: HTMLInputElement, key: 'master' | 'bgm' | 'ambient' | 'sfx'): void => {
    input.addEventListener('input', () => {
      settings[key] = clampNumber(Number(input.value) / 100, 0, 1, DEFAULT_SETTINGS[key]);
      updateSettingsUi();
      saveSettings(settings);
      applyAudioSettings();
    });
  };
  volumeInput(setMaster, 'master');
  volumeInput(setBgm, 'bgm');
  volumeInput(setAmbient, 'ambient');
  volumeInput(setSfx, 'sfx');
  setQuality.addEventListener('change', () => {
    settings.quality = setQuality.value === 'medium' || setQuality.value === 'low' ? setQuality.value : 'high';
    applyQuality();
    updateSettingsUi();
  });
  setTime.addEventListener('change', () => {
    settings.timeOfDay = setTime.value === 'dusk' ? 'dusk' : 'night';
    world.setTimeOfDay(settings.timeOfDay);
    saveSettings(settings);
    updateSettingsUi();
  });
  setMute.addEventListener('change', () => {
    settings.muted = setMute.checked;
    if (!settings.muted) audio.unlock();
    applyAudioSettings();
    saveSettings(settings);
    updateSettingsUi();
    updateHudButtons();
    updateAudioUi();
  });

  // ---------- タブ切替・可視状態 ----------
  const resumeAudioFromBackground = (): void => {
    if (!audio.isStarted) return;
    if (screen === 'playing' || screen === 'paused') {
      void audio.resume().then(() => updateAudioUi());
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      void audio.suspend();
    } else {
      resumeAudioFromBackground();
    }
  });
  window.addEventListener('focus', resumeAudioFromBackground);
  window.addEventListener('pageshow', resumeAudioFromBackground);

  // ---------- 初期化 ----------
  buildMusicList();
  buildStartLocationOptions();
  buildMapDestinationChips();
  resetMapSelection();
  updateSettingsUi();
  updateHudButtons();
  updateAudioUi();
  applyRendererSize();
  applyQuality();
  applyFov();
  window.addEventListener('resize', () => applyRendererSize());

  // 描写支援（検証・写真撮影用の読み取り/補助 API）
  interface DebugApi {
    getSnapshot(): PlayerSnapshot & {
      screen: string;
      photoMode: boolean;
      pointerLocked: boolean;
      fov: number;
      timeOfDay: TimeOfDay;
      quality: Quality;
      touchMode: boolean;
      mapOpen: boolean;
      autoMode: boolean;
      musicOpen: boolean;
      audioState: string;
    };
    getStartLocations(): StartLocation[];
    getStartSelection(): StartSelection;
    getLastStartId(): string | null;
    getHeroViews(): typeof HERO_VIEWS;
    jumpHero(index: number): void;
    teleport(x: number, z: number, yawDeg?: number, pitchDeg?: number): void;
    getMapDestinations(): MapDestination[];
    getMapCanvasPoint(x: number, z: number): { x: number; y: number } | null;
    setDebugCamera(cam: { x: number; y: number; z: number; yaw: number; pitch: number; fov?: number } | null): void;
    probeCollision(x: number, z: number): { res: { x: number; z: number; hit: boolean }; near: string[] };
    dumpMeshes(): { name: string; mat: string; map: string | null; visible: boolean; instanced: boolean; color: string | null; vertexColors: boolean }[];
    setTimeScale(scale: number): void;
    setTurnScale(scale: number): void;
    setRenderEnabled(on: boolean): void;
    setPhotoMode(on: boolean): void;
    setTimeOfDay(mode: TimeOfDay): void;
    setQuality(q: Quality): void;
    toggleMute(): void;
    getAudioLevels(): AudioLevels;
    getStats(): {
      calls: number;
      triangles: number;
      geometries: number;
      textures: number;
      programs: number;
      textureMemoryMB: number;
      pointLights: number;
      goldPoints: number;
      sparklePoints: number;
      redPoints: number;
      sceneObjects: number;
    };
    getCapabilities(): { webgl2: boolean; webglRenderer: string };
    getStartButtonRect(): { x: number; y: number; width: number; height: number };
    getFrameStats(): { mean: number; std: number; min: number; max: number; nonDarkRatio: number; nan: number; width: number; height: number } | null;
  }

  const debugApi: DebugApi = {
    getSnapshot() {
      const snap = controller.snapshot();
      return {
        ...snap,
        screen,
        photoMode,
        pointerLocked,
        fov: camera.fov,
        timeOfDay: settings.timeOfDay,
        quality: settings.quality,
        touchMode,
        mapOpen,
        autoMode,
        musicOpen,
        audioState: audio.state,
      };
    },
    getStartLocations: () => START_LOCATIONS.map((location) => ({ ...location })),
    getStartSelection: () => startSelection,
    getLastStartId: () => lastStartId,
    getHeroViews: () => HERO_VIEWS,
    jumpHero: (index) => jumpToHero(index),
    teleport: (x, z, yawDeg, pitchDeg = 0) => {
      controller.setPose(x, z, yawDeg ?? (controller.yaw * 180) / Math.PI, pitchDeg);
    },
    getMapDestinations: () => MAP_DESTINATIONS.map((d) => ({ ...d })),
    getMapCanvasPoint: (x, z) => mapWorldToClientPoint(mapCanvas, x, z),
    setDebugCamera: (cam) => {
      debugCam = cam;
    },
    dumpMeshes: () => {
      const out: { name: string; mat: string; map: string | null; visible: boolean; instanced: boolean; color: string | null; vertexColors: boolean }[] = [];
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        const mat = Array.isArray(o.material) ? o.material[0] : (o.material as THREE.Material & { map?: THREE.Texture; color?: THREE.Color });
        let vis = true;
        let cur: THREE.Object3D | null = o;
        while (cur) {
          if (!cur.visible) { vis = false; break; }
          cur = cur.parent;
        }
        out.push({ name: o.name || '(noname)', mat: mat?.type ?? '?', map: mat && 'map' in mat && mat.map ? mat.map.uuid.slice(0, 6) : null, visible: vis, instanced: o instanceof THREE.InstancedMesh, color: mat && 'color' in mat && mat.color ? `#${mat.color.getHexString()}` : null, vertexColors: !!mat && mat.vertexColors === true });
      });
      return out;
    },
    probeCollision: (x, z) => {
      const res = world.collision.resolve(x, z);
      const near: string[] = [];
      for (const b of world.collision.boxes) {
        if (x > b.minX - 1 && x < b.maxX + 1 && z > b.minZ - 1 && z < b.maxZ + 1) near.push(`box:${b.tag}[${b.minX.toFixed(1)},${b.maxX.toFixed(1)}]x[${b.minZ.toFixed(1)},${b.maxZ.toFixed(1)}]`);
      }
      for (const w of world.collision.walls) {
        const dx = w.x2 - w.x1;
        const dz = w.z2 - w.z1;
        const l2 = dx * dx + dz * dz || 1e-9;
        let t = ((x - w.x1) * dx + (z - w.z1) * dz) / l2;
        t = Math.max(0, Math.min(1, t));
        const d = Math.hypot(x - (w.x1 + dx * t), z - (w.z1 + dz * t));
        if (d < 2.5) near.push(`wall:${w.tag}@${d.toFixed(1)}[${w.x1.toFixed(1)},${w.z1.toFixed(1)}->${w.x2.toFixed(1)},${w.z2.toFixed(1)}]`);
      }
      return { res, near };
    },
    setTimeScale: (scale) => {
      playerTimeScale = Math.max(0.25, Math.min(12, scale));
    },
    setTurnScale: (scale) => {
      controller.turnSpeedScale = Math.max(0.05, Math.min(1, scale));
    },
    setRenderEnabled: (on) => {
      renderEnabled = on;
    },
    setPhotoMode: (on) => setPhotoMode(on),
    setTimeOfDay: (mode) => {
      settings.timeOfDay = mode;
      world.setTimeOfDay(mode);
      updateSettingsUi();
    },
    setQuality: (q) => {
      settings.quality = q;
      applyQuality();
      updateSettingsUi();
    },
    toggleMute,
    getAudioLevels: () => audio.getLevels(),
    getStats() {
      let count = 0;
      scene.traverse((o) => {
        if (o.visible) count++;
      });
      return {
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        programs: renderer.info.programs?.length ?? 0,
        textureMemoryMB: estimateTextureMemoryMB(),
        pointLights: world.getPointLightCount(),
        goldPoints: world.stats.goldPoints,
        sparklePoints: world.stats.sparklePoints,
        redPoints: world.stats.redPoints,
        sceneObjects: count,
      };
    },
    getCapabilities() {
      let rendererName = 'unknown';
      try {
        const gl = renderer.getContext();
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        rendererName = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
      } catch {
        /* noop */
      }
      return {
        webgl2: renderer.capabilities.isWebGL2 !== false,
        webglRenderer: rendererName,
      };
    },
    getStartButtonRect() {
      const r = $<HTMLButtonElement>('btn-start').getBoundingClientRect();
      return { x: r.x, y: r.y, width: r.width, height: r.height };
    },
    getFrameStats() {
      const src = renderer.domElement;
      const w = 160;
      const h = 90;
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const ctx2 = c.getContext('2d');
      if (!ctx2) return null;
      try {
        ctx2.drawImage(src, 0, 0, w, h);
        const img = ctx2.getImageData(0, 0, w, h).data;
        let sum = 0;
        let sum2 = 0;
        let min = 255;
        let max = 0;
        let nonDark = 0;
        let nan = 0;
        const n = w * h;
        for (let i = 0; i < n; i++) {
          const r = img[i * 4];
          const g = img[i * 4 + 1];
          const b = img[i * 4 + 2];
          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          if (!Number.isFinite(lum)) nan++;
          sum += lum;
          sum2 += lum * lum;
          if (lum < min) min = lum;
          if (lum > max) max = lum;
          if (lum > 28) nonDark++;
        }
        const mean = sum / n;
        const std = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
        return { mean: Number(mean.toFixed(2)), std: Number(std.toFixed(2)), min: Number(min.toFixed(1)), max: Number(max.toFixed(1)), nonDarkRatio: Number((nonDark / n).toFixed(3)), nan, width: src.width, height: src.height };
      } catch {
        return null;
      }
    },
  };
  (window as unknown as { __ew: DebugApi }).__ew = debugApi;

  // 足音を音エンジンへ
  controller.onFootstep = (snap) => audio.footstep(snap);

  // 初期のアトラクトカメラ
  const attract = HERO_VIEWS[1];
  camera.position.set(attract.x, attract.y, attract.z);
  camera.rotation.set((attract.pitch * Math.PI) / 180, (-attract.yaw * Math.PI) / 180, 0, 'YXZ');

  let frames = 0;

  function updateHud(snap: PlayerSnapshot): void {
    const label = touchMode ? snap.area.name : snap.area.sub ? `${snap.area.name} — ${snap.area.sub}` : snap.area.name;
    if (label !== lastAreaName) {
      lastAreaName = label;
      areaLabel.textContent = label;
    }
    if (snap.zone !== lastZone || snap.area.name !== lastAudioArea) {
      lastZone = snap.zone;
      lastAudioArea = snap.area.name;
      audio.setZone(snap.zone, snap.area.name);
    }
  }

  function tick(now: number): void {
    const rawDt = Math.min(0.06, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += rawDt;
    const dt = rawDt;

    world.update(dt, elapsed);
    audio.update(dt);
    audioUiTimer += rawDt;
    if (audioUiTimer >= 0.4) {
      audioUiTimer = 0;
      updateAudioUi();
    }

    if (screen === 'playing') {
      const scaledDt = dt * playerTimeScale;
      if (autoMode) {
        let wp = AUTO_TOUR_WAYPOINTS[autoIndex];
        let dx = wp.x - controller.x;
        let dz = wp.z - controller.z;
        if (Math.hypot(dx, dz) < 1.0) {
          autoIndex = (autoIndex + 1) % AUTO_TOUR_WAYPOINTS.length;
          wp = AUTO_TOUR_WAYPOINTS[autoIndex];
          dx = wp.x - controller.x;
          dz = wp.z - controller.z;
        }
        const targetYaw = yawToPoint(controller.x, controller.z, wp.x, wp.z);
        const diff = normalizeAngle(targetYaw - controller.yaw);
        const maxTurn = 1.25 * scaledDt;
        controller.yaw = normalizeAngle(controller.yaw + Math.max(-maxTurn, Math.min(maxTurn, diff)));
        controller.pitch += (0 - controller.pitch) * Math.min(1, scaledDt * 1.2);
        input.forward = false;
        input.back = false;
        input.left = false;
        input.right = false;
        input.turnLeft = false;
        input.turnRight = false;
        input.lookUp = false;
        input.lookDown = false;
        input.sprint = false;
        input.standStill = false;
        input.mouseDX = 0;
        input.mouseDY = 0;
        input.moveX = 0;
        input.moveY = Math.abs(diff) < 1.0 ? 0.82 : 0;
      }
      controller.update(scaledDt, input, { sensitivity: settings.sensitivity, fov: settings.fov });
      input.mouseDX = 0;
      input.mouseDY = 0;
      const snap = controller.snapshot();
      // カメラ反映
      if (!photoMode) {
        camera.fov = settings.fov;
        camera.updateProjectionMatrix();
      }
      camera.position.set(snap.x, snap.eyeY, snap.z);
      camera.rotation.set(snap.pitch, -snap.yaw, 0, 'YXZ');
      if (debugCam) {
        camera.position.set(debugCam.x, debugCam.y, debugCam.z);
        camera.rotation.set((debugCam.pitch * Math.PI) / 180, (-debugCam.yaw * Math.PI) / 180, 0, 'YXZ');
        camera.fov = debugCam.fov ?? camera.fov;
        camera.updateProjectionMatrix();
      }
      updateHud(snap);
      if (!photoMode) {
        minimapTimer += rawDt;
        if (minimapTimer >= 0.1) {
          minimapTimer = 0;
          drawMinimap(minimapCanvas, { x: snap.x, z: snap.z, yaw: snap.yaw, zone: snap.zone });
        }
      }
    } else if (screen === 'paused') {
      // 一時停止中はカメラを保持
    } else {
      // タイトル・終了画面: アトラクトカメラ（写真の構図をゆっくり揺らす）
      camera.fov = settings.fov;
      camera.updateProjectionMatrix();
      const drift = Math.sin(elapsed * 0.07) * 5.5;
      camera.position.set(attract.x, attract.y, attract.z);
      camera.rotation.set(
        (attract.pitch * Math.PI) / 180,
        (-(attract.yaw + drift) * Math.PI) / 180,
        0,
        'YXZ',
      );
    }

    if (renderEnabled) {
      // 屋内（B1・ロビー）では粉雪を降らせない（屋外のときだけ表示）
      const curZone = controller.snapshot().zone;
      snowfall.visible = curZone !== 'E' && curZone !== 'G';
      if (snowfall.visible) updateSnow(rawDt, elapsed, camera.position.x, camera.position.y, camera.position.z);
      renderer.info.reset();
      if (bloomEnabled) {
        mixPass.uniforms.uTime.value = elapsed;
        // 1) 発光レイヤーだけを黒背景で描いてブルームを抽出
        const savedBg = scene.background;
        const savedFog = scene.fog;
        scene.background = bloomBlack;
        scene.fog = null;
        camera.layers.set(BLOOM_LAYER);
        for (const oc of bloomOccluders) {
          oc.mesh.material = bloomOccluderMat;
          oc.mesh.layers.enable(BLOOM_LAYER);
        }
        bloomComposer.render();
        for (const oc of bloomOccluders) {
          oc.mesh.material = oc.material;
          oc.mesh.layers.disable(BLOOM_LAYER);
        }
        // 2) 通常のシーンを描き、ブルームを加算合成してトーンマップする
        camera.layers.set(0);
        scene.background = savedBg;
        scene.fog = savedFog;
        finalComposer.render();
      } else {
        camera.layers.set(0);
        renderer.render(scene, camera);
      }
    }
    frames++;
    if (frames === 2) {
      loading.classList.add('done');
      window.setTimeout(() => hide(loading), 900);
    }
    requestAnimationFrame(tick);
  }

  // 最初のレンダリング
  requestAnimationFrame((t) => {
    lastTime = t;
    requestAnimationFrame(tick);
  });
}

boot().catch((err) => {
  console.error('起動に失敗しました', err);
  const text = document.getElementById('loading-text');
  if (text) {
    text.textContent = '読み込みに失敗しました。ページを再読み込みしてください。';
  }
});
