#!/usr/bin/env node
/**
 * モバイルスモーク検証（Playwright + ローカル静的サーバー）
 * - タッチ端末エミュレーション（390×844 / isMobile / hasTouch）で操作を検証
 * - 左スティックでの移動、画面ドラッグでの見回し、一時停止、写真モード、ミュート
 * - ミニマップと全体マップの表示、現在地表示
 * - 音声は既定でオフ（ミュート）、タップでオンにすると BGM（定番キャロル）が鳴る
 * - コンソールエラー 0 / ページエラー 0 / 失敗・外部リクエスト 0
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const __filename = fileURLToPath(import.meta.url);
const root = path.resolve(path.dirname(__filename), '..');
const distDir = path.join(root, 'dist');
const artifactsDir = path.join(root, 'artifacts');
const shotsDir = path.join(artifactsDir, 'shots');
fs.mkdirSync(shotsDir, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.glb': 'model/gltf-binary',
  '.wasm': 'application/wasm',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      try {
        let rel = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
        if (rel === '/') rel = '/index.html';
        const file = path.join(distDir, rel);
        if (!file.startsWith(distDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
          res.writeHead(404, { 'content-type': 'text/plain' });
          res.end('not found');
          return;
        }
        res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
      } catch {
        res.writeHead(500);
        res.end('error');
      }
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port }));
  });
}

function findChromiumExecutable() {
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE && fs.existsSync(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE)) {
    return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  }
  const base = path.join(process.env.HOME ?? '', '.cache', 'ms-playwright');
  if (!fs.existsSync(base)) return undefined;
  const dirs = fs.readdirSync(base).filter((d) => d.startsWith('chromium-'));
  const candidates = [];
  for (const d of dirs) {
    for (const sub of ['chrome-linux-arm64/chrome', 'chrome-linux/chrome', 'chrome-linux/headless_shell']) {
      const p = path.join(base, d, sub);
      if (fs.existsSync(p)) candidates.push(p);
    }
  }
  return candidates[0];
}

const results = { checks: [], errors: [], failedRequests: [], externalRequests: [] };
function check(name, cond, detail = '') {
  results.checks.push({ name, ok: !!cond, detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!cond) console.log(`      （失敗: ${name}）`);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    console.error('dist/index.html が見つかりません。先に npm run build を実行してください。');
    process.exit(1);
  }
  const { server, port } = await startServer();
  const baseUrl = `http://127.0.0.1:${port}/`;
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const badResponses = [];
  const externalRequests = [];
  const requests = [];

  const browser = await chromium.launch({
    headless: true,
    executablePath: findChromiumExecutable(),
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--enable-webgl',
    ],
  });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('requestfailed', (req) => failedRequests.push(`${req.method()} ${req.url()} — ${req.failure()?.errorText ?? ''}`));
  page.on('response', (res) => {
    if (res.status() >= 400) badResponses.push(`${res.status()} ${res.url()}`);
  });
  page.on('request', (req) => {
    const u = req.url();
    requests.push(u);
    if (!u.startsWith(baseUrl) && !u.startsWith('data:') && !u.startsWith('blob:')) externalRequests.push(u);
  });

  let failed = 0;
  const fail = (name, detail = '') => {
    failed++;
    check(name, false, detail);
  };

  try {
    await page.goto(baseUrl, { waitUntil: 'load', timeout: 60000 });
    await page.waitForSelector('#loading', { state: 'hidden', timeout: 120000 });
    await sleep(400);
    const touch = await page.evaluate(() => {
      const s = window.__ew.getSnapshot();
      return { touchMode: s.touchMode, screen: s.screen };
    });
    check('モバイルエミュレーションでタッチモードが有効', touch.touchMode === true, `touchMode=${touch.touchMode}`);
    check('タイトル画面が表示される', (await page.locator('#title-screen').isVisible()) && touch.screen === 'title');
    const hint = await page.locator('#title-hint').textContent();
    check('タイトル画面にタッチ操作の案内が出る', (hint ?? '').includes('スティック') && (hint ?? '').includes('ドラッグ'), `hint=${(hint ?? '').slice(0, 30)}…`);
    await page.screenshot({ path: path.join(shotsDir, 'mobile_title.png') });

    const tapSelector = async (selector) => {
      const loc = page.locator(selector);
      await loc.scrollIntoViewIfNeeded();
      const b = await loc.boundingBox();
      if (!b) throw new Error(`no bounding box: ${selector}`);
      await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
    };
    const tapId = async (id) => tapSelector(`#${id}`);

    // R8.50: モバイルのタイトルでも開始場所を選べる
    const mobileStartUi = await page.evaluate(() => {
      const select = document.getElementById('start-location');
      const randomBtn = document.getElementById('btn-random-start');
      return {
        options: select instanceof HTMLSelectElement ? select.options.length : 0,
        value: select instanceof HTMLSelectElement ? select.value : null,
        selectVisible: select ? select.getBoundingClientRect().height > 0 : false,
        randomVisible: randomBtn ? randomBtn.getBoundingClientRect().height > 0 : false,
      };
    });
    check(
      'R8.50: モバイルのタイトルにも開始場所の選択（15地点＋おまかせ）がある',
      mobileStartUi.options === 16 && mobileStartUi.value === 'slope-bottom' && mobileStartUi.selectVisible && mobileStartUi.randomVisible,
      `options=${mobileStartUi.options} value=${mobileStartUi.value} select=${mobileStartUi.selectVisible} random=${mobileStartUi.randomVisible}`,
    );
    await page.locator('#start-location').selectOption('clock-plaza');
    await sleep(150);
    const mobileStartHint = await page.locator('#start-hint').textContent();
    await tapId('btn-random-start');
    await sleep(150);
    const mobileRandomUi = await page.evaluate(() => {
      const select = document.getElementById('start-location');
      return {
        value: select instanceof HTMLSelectElement ? select.value : null,
        hint: document.getElementById('start-hint')?.textContent ?? '',
      };
    });
    check(
      'R8.50: モバイルで開始場所を選ぶ・おまかせに切り替えると案内が更新される',
      (mobileStartHint ?? '').includes('時計広場') && mobileRandomUi.value === 'random' && mobileRandomUi.hint.includes('おまかせ'),
      `hint=${(mobileStartHint ?? '').slice(0, 24)} value=${mobileRandomUi.value}`,
    );
    await page.locator('#start-location').selectOption('slope-bottom');
    await sleep(120);

    // 音楽モード（BGM プレイリスト）をタッチ操作で開く・曲を選ぶ・閉じる
    await tapId('btn-music-open');
    await sleep(700);
    const musicOpenState = await page.evaluate(() => window.__ew.getSnapshot().musicOpen);
    const musicVisible = await page.locator('#music-screen').isVisible();
    check('タイトルの「音楽を聴く」でBGMプレイリストが開く', musicOpenState === true && musicVisible, `musicOpen=${musicOpenState} visible=${musicVisible}`);
    const musicDefault = await page.evaluate(() => ({
      tracks: document.querySelectorAll('#music-list .music-track').length,
      core: document.getElementById('music-tab-core')?.getAttribute('aria-selected'),
    }));
    check('モバイルでも音楽モードは既定で「定番4曲」を表示する', musicDefault.tracks === 4 && musicDefault.core === 'true', `tracks=${musicDefault.tracks} core=${musicDefault.core}`);
    await tapId('music-tab-all');
    await sleep(400);
    const musicAll = await page.evaluate(() => ({ tracks: document.querySelectorAll('#music-list .music-track').length }));
    check('「すべての曲（10曲）」タブに切り替えられる', musicAll.tracks === 10, `tracks=${musicAll.tracks}`);
    await tapSelector('#music-list button[data-track-id="o-holy-night"]');
    await sleep(600);
    const musicSel = await page.evaluate(() => {
      const l = window.__ew.getAudioLevels();
      return { mode: l.bgmPlaybackMode, title: l.bgmTitle, now: document.getElementById('music-now-title')?.textContent ?? '' };
    });
    check('プレイリストで曲を選ぶと即座に切り替わる', musicSel.mode === 'playlist' && musicSel.title === 'オー・ホーリー・ナイト' && musicSel.now.includes('オー・ホーリー・ナイト'), `mode=${musicSel.mode} title=${musicSel.title}`);
    await tapId('btn-music-close');
    await sleep(500);
    const musicClosed = await page.evaluate(() => ({ open: window.__ew.getSnapshot().musicOpen, screen: window.__ew.getSnapshot().screen, rms: window.__ew.getAudioLevels().masterRms }));
    check('音楽モードを閉じるとタイトルへ戻り音が止まる', musicClosed.open === false && musicClosed.screen === 'title' && musicClosed.rms === 0 && (await page.locator('#title-screen').isVisible()), `open=${musicClosed.open} screen=${musicClosed.screen} rms=${musicClosed.rms}`);

    const swipe = async (x1, y1, x2, y2, holdMs = 600) => {
      const cdp = await context.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x1, y: y1 }] });
      await sleep(60);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x2, y: y2 }] });
      await sleep(holdMs);
      const mid = await page.evaluate(() => {
        const s = window.__ew.getSnapshot();
        return { x: s.x, z: s.z, yaw: s.yaw, pitch: s.pitch, speed: s.speed, moving: s.moving };
      });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(300);
      const after = await page.evaluate(() => {
        const s = window.__ew.getSnapshot();
        return { x: s.x, z: s.z, yaw: s.yaw, pitch: s.pitch, speed: s.speed };
      });
      return { mid, after };
    };

    await tapId('btn-start');
    await page.waitForFunction(() => window.__ew.getSnapshot().screen === 'playing', null, { timeout: 30000 });
    await sleep(1600);
    const hudVisible = await page.locator('#hud').isVisible();
    const joyVisible = await page.locator('#joystick').isVisible();
    const miniVisible = await page.locator('#btn-minimap').isVisible();
    check('開始後に HUD・左スティック・ミニマップが表示される', hudVisible && joyVisible && miniVisible, `hud=${hudVisible} joystick=${joyVisible} minimap=${miniVisible}`);

    const audio = await page.evaluate(() => window.__ew.getAudioLevels());
    check('タップ開始で AudioContext が running になる（iOS アンロック経路）', audio.started === true && audio.state === 'running', `state=${audio.state} started=${audio.started}`);
    const titleSound = await page.evaluate(() => document.getElementById('btn-title-sound')?.textContent);
    check('音声は既定でオン（控えめな音量）', audio.muted === false && audio.masterRms > 0.0005 && titleSound === '♪ 音: ON', `muted=${audio.muted} rms=${audio.masterRms.toFixed(5)} titleButton=${titleSound}`);
    check(
      '開始後に BGM（場所ごとの定番キャロル）と環境音が鳴っている',
      audio.bgmRms > 0.0001 && audio.ambientRms > 0.0002 && audio.bgmPlaylistLength === 4 && audio.bgmTitle.length > 0,
      `bgm=${audio.bgmRms.toFixed(5)} amb=${audio.ambientRms.toFixed(5)} tune=${audio.bgmTitle}`,
    );
    const bgmLabel = await page.evaluate(() => {
      const el = document.getElementById('bgm-label');
      return el ? { visible: !el.classList.contains('hidden'), text: el.textContent ?? '' } : null;
    });
    check('HUD に再生中の曲名が表示される', bgmLabel?.visible === true && bgmLabel.text.includes(audio.bgmTitle), `label=${bgmLabel?.text}`);

    check('ミニマップに地図が描画されている', await page.evaluate(() => {
      const c = document.getElementById('minimap-canvas');
      if (!c || c.width < 10) return false;
      const ctx = c.getContext('2d');
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let colored = 0;
      for (let i = 0; i < d.length; i += 4 * 97) if (d[i] + d[i + 1] + d[i + 2] > 80) colored++;
      return colored > 20;
    }));
    await page.screenshot({ path: path.join(shotsDir, 'mobile_playing.png') });

    // 左スティックで前進
    const beforeMove = await page.evaluate(() => {
      const s = window.__ew.getSnapshot();
      return { x: s.x, z: s.z, yaw: s.yaw };
    });
    const jbox = await page.locator('#joystick').boundingBox();
    if (!jbox) {
      fail('左スティックの位置を取得できる');
    } else {
      const jcx = jbox.x + jbox.width / 2;
      const jcy = jbox.y + jbox.height / 2;
      const { mid } = await swipe(jcx, jcy, jcx, jcy - 42, 750);
      const moved = Math.hypot(mid.x - beforeMove.x, mid.z - beforeMove.z);
      check('左スティックで前進できる', moved > 0.08 && mid.speed > 0.5, `移動=${moved.toFixed(2)}m speed=${mid.speed.toFixed(2)}`);
      check('スティック操作では向き（yaw）が変わらない', Math.abs(mid.yaw - beforeMove.yaw) < 1e-6, `Δyaw=${(mid.yaw - beforeMove.yaw).toFixed(4)}`);
    }

    // 画面ドラッグで見回す（右ドラッグで yaw が変わる）
    const beforeLook = await page.evaluate(() => {
      const s = window.__ew.getSnapshot();
      return { yaw: s.yaw, pitch: s.pitch };
    });
    const { mid: lookMid } = await swipe(270, 430, 350, 430, 200);
    const dyaw = lookMid.yaw - beforeLook.yaw;
    check('画面ドラッグで見回せる（yaw が変わる）', Math.abs(dyaw) > 0.08, `Δyaw=${dyaw.toFixed(3)}`);

    // ミニマップをタップして全体マップを開く
    await tapId('btn-minimap');
    await sleep(500);
    const mapOpenState = await page.evaluate(() => window.__ew.getSnapshot());
    const mapVisible = await page.locator('#map-modal').isVisible();
    const mapCurrent = (await page.locator('#map-current').textContent()) ?? '';
    const mapColored = await page.evaluate(() => {
      const c = document.getElementById('map-canvas');
      if (!c || c.width < 10) return 0;
      const ctx = c.getContext('2d');
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let colored = 0;
      for (let i = 0; i < d.length; i += 4 * 197) if (d[i] + d[i + 1] + d[i + 2] > 80) colored++;
      return colored;
    });
    check('ミニマップのタップで全体マップが開く', mapOpenState.mapOpen === true && mapVisible, `mapOpen=${mapOpenState.mapOpen} visible=${mapVisible}`);
    check('全体マップに現在地のエリア名が出る', mapCurrent.includes('現在地') && mapCurrent.includes('Zone'), `current=${mapCurrent}`);
    check('全体マップに地図が描画されている', mapColored > 50, `colored=${mapColored}`);
    await sleep(200);
    await page.screenshot({ path: path.join(shotsDir, 'mobile_map.png') });
    await tapId('btn-map-close');
    await sleep(400);
    const afterMap = await page.evaluate(() => {
      const s = window.__ew.getSnapshot();
      return { screen: s.screen, mapOpen: s.mapOpen, audioState: s.audioState };
    });
    check('地図を閉じると散策に戻る', afterMap.screen === 'playing' && afterMap.mapOpen === false && afterMap.audioState === 'running', `screen=${afterMap.screen} audio=${afterMap.audioState}`);

    // R8.24: モバイルの地図から移動（チップをタップ →「ここへ移動」）
    await sleep(250);
    await tapId('btn-minimap');
    await sleep(500);
    await tapSelector('.map-chip[data-destination-id="center-plaza"]');
    await sleep(250);
    const mobileMapSel = await page.evaluate(() => ({
      text: document.getElementById('map-selection')?.textContent ?? '',
      disabled: document.getElementById('btn-map-travel')?.disabled === true,
      pressed: document.querySelector('.map-chip[data-destination-id="center-plaza"]')?.getAttribute('aria-pressed'),
    }));
    check(
      'モバイルでも地図の行き先チップをタップして選択できる',
      mobileMapSel.text.includes('移動先: センタープラザ入口') && mobileMapSel.disabled === false && mobileMapSel.pressed === 'true',
      `selection=${mobileMapSel.text} pressed=${mobileMapSel.pressed}`,
    );
    await page.screenshot({ path: path.join(shotsDir, 'mobile_map_travel.png') });
    await tapId('btn-map-travel');
    await page.waitForFunction(() => window.__ew.getSnapshot().mapOpen === false, null, { timeout: 8000 });
    await sleep(450);
    const mobileTravel = await page.evaluate(() => ({ snap: window.__ew.getSnapshot(), lv: window.__ew.getAudioLevels() }));
    check(
      'モバイルでも「ここへ移動」でセンタープラザ入口へ移動し、散策に戻る',
      mobileTravel.snap.screen === 'playing' &&
        Math.abs(mobileTravel.snap.x - 350.0) < 0.3 &&
        Math.abs(mobileTravel.snap.z - 468.5) < 0.3 &&
        mobileTravel.snap.zone === 'B' &&
        mobileTravel.lv.zone === 'B',
      `pos=(${mobileTravel.snap.x.toFixed(1)}, ${mobileTravel.snap.z.toFixed(1)}) zone=${mobileTravel.snap.zone} screen=${mobileTravel.snap.screen}`,
    );

    // 一時停止ボタンと再開
    await tapId('btn-hud-pause');
    await sleep(300);
    const paused = await page.evaluate(() => window.__ew.getSnapshot().screen);
    check('右上の停止ボタンで一時停止できる', paused === 'paused' && (await page.locator('#pause-screen').isVisible()), `screen=${paused}`);
    await tapId('btn-resume');
    await sleep(350);
    const resumed = await page.evaluate(() => window.__ew.getSnapshot().screen);
    check('「散策を続ける」で再開できる', resumed === 'playing', `screen=${resumed}`);

    // 写真モードと終了ボタン（タッチ端末では終了ボタンを出す）
    await tapId('btn-hud-photo');
    await sleep(300);
    const photoOn = await page.evaluate(() => window.__ew.getSnapshot().photoMode);
    const photoExitVisible = await page.locator('#btn-photo-exit').isVisible();
    const minimapHidden = !(await page.locator('#btn-minimap').isVisible());
    check('写真ボタンで写真モードに入り、終了ボタンが出る', photoOn === true && photoExitVisible && minimapHidden, `photo=${photoOn} exit=${photoExitVisible} minimapHidden=${minimapHidden}`);
    await page.screenshot({ path: path.join(shotsDir, 'mobile_photo.png') });
    await tapId('btn-photo-exit');
    await sleep(300);
    const photoOff = await page.evaluate(() => window.__ew.getSnapshot().photoMode);
    check('「写真を終了」で写真モードを抜けられる', photoOff === false);

    // ミュートボタン
    await tapId('btn-hud-mute');
    await sleep(250);
    const muted = await page.evaluate(() => ({ muted: window.__ew.getAudioLevels().muted, rms: window.__ew.getAudioLevels().masterRms, label: document.getElementById('btn-hud-mute')?.textContent }));
    check('右上の音ボタンでミュートできる', muted.muted === true && muted.rms === 0 && muted.label === '音 OFF', `muted=${muted.muted} rms=${muted.rms} label=${muted.label}`);
    await tapId('btn-hud-mute');
    await sleep(250);
    const unmuted = await page.evaluate(() => window.__ew.getAudioLevels().muted);
    check('もう一度押すとミュートを解除できる', unmuted === false);

    // 横向きレイアウトでも主要 UI が画面内に収まる
    await page.setViewportSize({ width: 844, height: 390 });
    await sleep(450);
    const layout = await page.evaluate(() => {
      const box = (id) => {
        const el = document.getElementById(id);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      };
      return { w: window.innerWidth, h: window.innerHeight, joystick: box('joystick'), minimap: box('btn-minimap'), buttons: box('btn-hud-pause') };
    });
    const inView = (b) => b && b.x >= 0 && b.y >= 0 && b.x + b.w <= layout.w + 0.5 && b.y + b.h <= layout.h + 0.5;
    check('横向き（844×390）でもジョイスティック・ミニマップ・ボタンが画面内にある', inView(layout.joystick) && inView(layout.minimap) && inView(layout.buttons), `viewport=${layout.w}×${layout.h}`);
    await page.screenshot({ path: path.join(shotsDir, 'mobile_landscape.png') });
    await page.setViewportSize({ width: 390, height: 844 });
  } catch (err) {
    console.error('モバイルスモーク実行中に例外:', err);
    failed++;
    results.errors.push(String(err));
  }

  check('コンソールエラーが 0 件', consoleErrors.length === 0, `errors=${consoleErrors.length}${consoleErrors[0] ? ` (${consoleErrors[0].slice(0, 120)})` : ''}`);
  check('ページエラーが 0 件', pageErrors.length === 0, `pageErrors=${pageErrors.length}`);
  check('失敗リクエストが 0 件', failedRequests.length === 0, `failed=${failedRequests.length}`);
  check('HTTP 4xx/5xx が 0 件', badResponses.length === 0, `bad=${badResponses.length}`);
  check('外部リクエストが 0 件', externalRequests.length === 0, `external=${externalRequests.length}`);

  results.consoleErrors = consoleErrors;
  results.pageErrors = pageErrors;
  results.failedRequests = failedRequests;
  results.badResponses = badResponses;
  results.externalRequests = externalRequests;
  results.totalRequests = requests.length;
  results.failed = failed;
  fs.writeFileSync(path.join(artifactsDir, 'mobile-smoke-report.json'), JSON.stringify(results, null, 2));

  await browser.close();
  server.close();
  const passed = results.checks.filter((c) => c.ok).length;
  console.log(`\n=== MOBILE SMOKE SUMMARY: ${passed}/${results.checks.length} passed ===`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
