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
import { HERO_VIEWS, START, EYE_HEIGHT, type ZoneId } from './world/layout';
import { estimateTextureMemoryMB } from './world/textures';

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
  master: 0.8,
  bgm: 0.45,
  ambient: 0.75,
  sfx: 0.7,
  quality: 'high',
  timeOfDay: 'night',
  muted: false,
};

const SETTINGS_KEY = 'ebisu-walk-settings-v1';

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<Settings>;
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
  renderer.toneMappingExposure = 1.27;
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
      },
      vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D baseTexture; uniform sampler2D bloomTexture; uniform float bloomIntensity; varying vec2 vUv; void main() { vec4 base = texture2D(baseTexture, vUv); vec4 bloom = texture2D(bloomTexture, vUv); gl_FragColor = vec4(base.rgb + bloom.rgb * bloomIntensity, base.a); }`,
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
  }

  function clearInput(): void {
    keys.clear();
    syncInput();
    input.mouseDX = 0;
    input.mouseDY = 0;
  }

  function requestPointerLock(): void {
    if (screen !== 'playing') return;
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
    } else if (wasLocked && screen === 'playing') {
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
    if (screen !== 'playing') return;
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

  window.addEventListener('keydown', (e) => {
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
    photoMode = on;
    document.body.classList.toggle('photo-mode', on);
    if (on) {
      show(photoHint);
      hide(toastEl);
    } else {
      hide(photoHint);
    }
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
    applyAudioSettings();
    saveSettings(settings);
    updateSettingsUi();
    showToast(settings.muted ? 'ミュートしました（M で解除）' : 'ミュートを解除しました');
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

  async function startGame(fresh = false): Promise<void> {
    if (fresh) {
      controller.reset(START.x, START.z, START.yaw, START.pitch);
      audio.restart();
    }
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
    audio.setPaused(false);
    await audio.startGame();
    audio.setZone(controller.snapshot().zone);
    requestPointerLock();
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
  }

  async function resumeGame(): Promise<void> {
    if (screen !== 'paused') return;
    hide(pauseScreen);
    screen = 'playing';
    audio.setPaused(false);
    await audio.resumeIfNeeded();
    requestPointerLock();
  }

  function goToTitle(): void {
    screen = 'title';
    clearInput();
    audio.stopGame();
    if (photoMode) setPhotoMode(false);
    hide(pauseScreen);
    hide(endScreen);
    hide(hud);
    show(titleScreen);
    controller.reset(START.x, START.z, START.yaw, START.pitch);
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
    clearInput();
    audio.stopGame();
    if (photoMode) setPhotoMode(false);
    hide(pauseScreen);
    hide(hud);
    show(endScreen);
    if (document.pointerLockElement === canvas) {
      try {
        document.exitPointerLock();
      } catch {
        /* noop */
      }
    }
  }

  $<HTMLButtonElement>('btn-start').addEventListener('click', () => {
    void startGame(true);
  });
  $<HTMLButtonElement>('btn-help').addEventListener('click', () => openModal(helpModal));
  $<HTMLButtonElement>('btn-settings').addEventListener('click', () => openModal(settingsModal));
  $<HTMLButtonElement>('btn-credits').addEventListener('click', () => openModal(creditsModal));
  $<HTMLButtonElement>('btn-resume').addEventListener('click', () => void resumeGame());
  $<HTMLButtonElement>('btn-pause-help').addEventListener('click', () => openModal(helpModal));
  $<HTMLButtonElement>('btn-pause-settings').addEventListener('click', () => openModal(settingsModal));
  $<HTMLButtonElement>('btn-pause-credits').addEventListener('click', () => openModal(creditsModal));
  $<HTMLButtonElement>('btn-to-title').addEventListener('click', () => goToTitle());
  $<HTMLButtonElement>('btn-end').addEventListener('click', () => endGame());
  $<HTMLButtonElement>('btn-restart').addEventListener('click', () => void startGame(true));
  $<HTMLButtonElement>('btn-end-title').addEventListener('click', () => goToTitle());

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
    applyAudioSettings();
    saveSettings(settings);
    updateSettingsUi();
  });

  // ---------- タブ切替・可視状態 ----------
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      void audio.suspend();
    } else if (audio.isStarted) {
      void audio.resume();
    }
  });

  // ---------- 初期化 ----------
  updateSettingsUi();
  applyRendererSize();
  applyQuality();
  applyFov();
  window.addEventListener('resize', () => applyRendererSize());

  // 描写支援（検証・写真撮影用の読み取り/補助 API）
  interface DebugApi {
    getSnapshot(): PlayerSnapshot & { screen: string; photoMode: boolean; pointerLocked: boolean; fov: number; timeOfDay: TimeOfDay; quality: Quality };
    getHeroViews(): typeof HERO_VIEWS;
    jumpHero(index: number): void;
    teleport(x: number, z: number, yawDeg?: number, pitchDeg?: number): void;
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
      return { ...snap, screen, photoMode, pointerLocked, fov: camera.fov, timeOfDay: settings.timeOfDay, quality: settings.quality };
    },
    getHeroViews: () => HERO_VIEWS,
    jumpHero: (index) => jumpToHero(index),
    teleport: (x, z, yawDeg, pitchDeg = 0) => {
      controller.setPose(x, z, yawDeg ?? (controller.yaw * 180) / Math.PI, pitchDeg);
    },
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

  let lastAreaName = '';
  let lastZone: ZoneId | null = null;
  let frames = 0;

  function updateHud(snap: PlayerSnapshot): void {
    const label = snap.area.sub ? `${snap.area.name} — ${snap.area.sub}` : snap.area.name;
    if (label !== lastAreaName) {
      lastAreaName = label;
      areaLabel.textContent = label;
    }
    if (snap.zone !== lastZone) {
      lastZone = snap.zone;
      audio.setZone(snap.zone);
    }
  }

  function tick(now: number): void {
    const rawDt = Math.min(0.06, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += rawDt;
    const dt = rawDt;

    world.update(dt, elapsed);
    audio.update(dt);

    if (screen === 'playing') {
      controller.update(dt * playerTimeScale, input, { sensitivity: settings.sensitivity, fov: settings.fov });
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
