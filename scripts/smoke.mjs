#!/usr/bin/env node
/**
 * スモーク検証（Playwright + ローカル静的サーバー）
 * - 実入力（クリック / キー入力 / マウス）で開始・移動・視点・動く歩道を確認
 * - コンソールエラー 0 / ページエラー 0 / 失敗リクエスト 0 / 外部リクエスト 0
 * - 音の出力・ミュート・再開、ヒーロービューのスクリーンショットとピクセル統計
 * 注意: 実行時に外部 URL は一切読まない（ローカルサーバーのみ）。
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
  '.ico': 'image/x-icon',
  '.wasm': 'application/wasm',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      try {
        const url = new URL(req.url, 'http://127.0.0.1');
        let rel = decodeURIComponent(url.pathname);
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
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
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

const results = { checks: [], errors: [], failed: [] };
function check(name, cond, detail = '') {
  results.checks.push({ name, ok: !!cond, detail });
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!cond) results.failed.push(name);
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function waitFrames(page, n = 3) {
  await page.evaluate(
    (count) =>
      new Promise((resolve) => {
        let c = 0;
        const step = () => {
          c++;
          if (c >= count) resolve();
          else requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      }),
    n,
  );
}

async function main() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    console.error('dist/index.html が見つかりません。先に npm run build を実行してください。');
    process.exit(1);
  }
  const { server, port } = await startServer();
  const baseUrl = `http://127.0.0.1:${port}`;
  const executablePath = findChromiumExecutable();
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const badResponses = [];
  const requests = [];

  const browser = await chromium.launch({
    headless: true,
    executablePath,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--enable-webgl',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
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
    const isData = u.startsWith('data:');
    const isLocal = u.startsWith(baseUrl);
    if (!isData && !isLocal) {
      badResponses.push(`EXTERNAL ${u}`);
    }
  });

  try {
    await page.goto(`${baseUrl}/`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__ew && document.getElementById('loading')?.classList.contains('done'), null, { timeout: 60000 });
    await sleep(600);

    const caps = await page.evaluate(() => window.__ew.getCapabilities());
    check('WebGL2 が利用可能', caps.webgl2 === true, caps.webglRenderer);
    const titleVisible = await page.locator('#title-screen').isVisible();
    check('タイトル画面が表示される', titleVisible);

    // タイトル画面のスクリーンショット
    await page.screenshot({ path: path.join(shotsDir, 'title.png') });

    // 実クリックで開始（音声チャイムは開始直後に鳴るため、直後からレベルを採取する）
    const rect = await page.evaluate(() => window.__ew.getStartButtonRect());
    await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
    let voiceMax = 0;
    for (let i = 0; i < 12; i++) {
      const lv = await page.evaluate(() => window.__ew.getAudioLevels());
      voiceMax = Math.max(voiceMax, lv.voiceRms);
      await sleep(70);
    }
    await page.waitForFunction(() => window.__ew.getSnapshot().screen === 'playing', null, { timeout: 15000 });
    await sleep(250);
    await waitFrames(page, 4);
    let snap = await page.evaluate(() => window.__ew.getSnapshot());
    check('開始後 screen=playing で Zone A にいる', snap.screen === 'playing' && snap.zone === 'A', `${snap.zone} (${snap.x.toFixed(2)}, ${snap.z.toFixed(2)})`);
    const hudVisible = await page.locator('#hud').isVisible();
    check('HUD が表示される', hudVisible);

    // 音声バス（チャイム＋テロップ）とアナウンスのフォールバック
    const captionText = await page.evaluate(() => document.getElementById('voice-caption').textContent || '');
    const captionVisible = await page.locator('#voice-caption').isVisible().catch(() => false);
    check('音声バス（チャイム）に信号がある', voiceMax > 0.0005, `voiceRms max=${voiceMax.toFixed(5)}`);
    check('アナウンスのテロップが表示される', captionText.length > 5 && captionVisible, captionText.slice(0, 30));

    // ヘッドレスの SwiftShader はフレームレートが低いため、検証では時間スケールを 3 倍にして
    // 実入力（キーイベント）のまま移動量を確認する。時間スケールはユーザー向け UI には出さない検証用補助。
    await page.evaluate(() => window.__ew.setTimeScale(3));

    // 実キー入力で前進（足音の効果音バスも確認する）
    const beforeMove = snap;
    let maxSfx = 0;
    await page.keyboard.down('KeyW');
    for (let i = 0; i < 26; i++) {
      const lv = await page.evaluate(() => window.__ew.getAudioLevels());
      maxSfx = Math.max(maxSfx, lv.sfxRms);
      await sleep(65);
    }
    await page.keyboard.up('KeyW');
    await waitFrames(page, 3);
    snap = await page.evaluate(() => window.__ew.getSnapshot());
    const moved = Math.hypot(snap.x - beforeMove.x, snap.z - beforeMove.z);
    check('W キーで前進する', moved > 0.25, `移動 ${moved.toFixed(2)}m`);
    check('足音の効果音バスに信号がある', maxSfx > 0.0005, `sfxRms max=${maxSfx.toFixed(5)}`);

    // 矢印キーでも動ける
    const beforeArrow = snap;
    await page.keyboard.down('ArrowUp');
    await sleep(700);
    await page.keyboard.up('ArrowUp');
    await waitFrames(page, 2);
    snap = await page.evaluate(() => window.__ew.getSnapshot());
    check('矢印キーでも前進できる', Math.hypot(snap.x - beforeArrow.x, snap.z - beforeArrow.z) > 0.12);

    // 視点（キーボード Q/E）とマウス dragging
    const yawBeforeKey = snap.yaw;
    await page.keyboard.down('KeyE');
    await sleep(350);
    await page.keyboard.up('KeyE');
    snap = await page.evaluate(() => window.__ew.getSnapshot());
    check('E キーで右を向ける（視点操作）', Math.abs(snap.yaw - yawBeforeKey) > 0.15, `Δyaw=${(snap.yaw - yawBeforeKey).toFixed(2)}`);
    const yawBeforeMouse = snap.yaw;
    const pitchBeforeMouse = snap.pitch;
    // Pointer Lock されている場合はマウス移動、されていない場合はドラッグで視点を動かす
    const locked = await page.evaluate(() => window.__ew.getSnapshot().pointerLocked);
    if (locked) {
      await page.mouse.move(700, 380);
      await page.mouse.move(820, 400, { steps: 6 });
    } else {
      await page.mouse.move(640, 360);
      await page.mouse.down();
      await page.mouse.move(760, 380, { steps: 6 });
      await page.mouse.up();
    }
    await sleep(150);
    snap = await page.evaluate(() => window.__ew.getSnapshot());
    const mouseYawDelta = Math.abs(snap.yaw - yawBeforeMouse);
    const mousePitchDelta = Math.abs(snap.pitch - pitchBeforeMouse);
    check('マウス操作で視点が変わる', mouseYawDelta > 0.02 || mousePitchDelta > 0.02, `Δyaw=${mouseYawDelta.toFixed(3)} Δpitch=${mousePitchDelta.toFixed(3)} locked=${locked}`);

    // 視点の上下限（R を長押ししてもクランプ）
    await page.keyboard.down('KeyR');
    await sleep(1600);
    await page.keyboard.up('KeyR');
    snap = await page.evaluate(() => window.__ew.getSnapshot());
    check('視点の上下限が効く（pitch <= 75°）', snap.pitch <= (75.01 * Math.PI) / 180, `pitch=${((snap.pitch * 180) / Math.PI).toFixed(1)}°`);
    await page.keyboard.down('KeyF');
    await sleep(2600);
    await page.keyboard.up('KeyF');
    snap = await page.evaluate(() => window.__ew.getSnapshot());
    check('視点の下限が効く（pitch >= -70°）', snap.pitch >= (-70.01 * Math.PI) / 180, `pitch=${((snap.pitch * 180) / Math.PI).toFixed(1)}°`);

    // 音のテスト（非ゼロ出力・ミュート・再開）
    await sleep(1200);
    let levels = await page.evaluate(() => window.__ew.getAudioLevels());
    check('音が鳴っている（masterRms > 0）', levels.state === 'running' && levels.masterRms > 0.0005, `state=${levels.state} rms=${levels.masterRms.toFixed(5)} bgm=${levels.bgmRms.toFixed(5)} amb=${levels.ambientRms.toFixed(5)}`);
    check('環境音と BGM のバスに信号がある', levels.ambientRms > 0.0002 && levels.bgmRms > 0.0001, `amb=${levels.ambientRms.toFixed(5)} bgm=${levels.bgmRms.toFixed(5)}`);
    await page.keyboard.press('KeyM');
    await sleep(350);
    levels = await page.evaluate(() => window.__ew.getAudioLevels());
    check('ミュートで無音になる', levels.muted === true && levels.masterRms === 0, `rms=${levels.masterRms.toFixed(5)}`);
    await page.keyboard.press('KeyM');
    await sleep(500);
    levels = await page.evaluate(() => window.__ew.getAudioLevels());
    check('ミュート解除で再び鳴る', levels.muted === false && levels.masterRms > 0.0005, `rms=${levels.masterRms.toFixed(5)}`);

    // 一時停止（Esc）→ 無音 → 再開で再鳴動
    await page.keyboard.press('Escape');
    await sleep(400);
    let st = await page.evaluate(() => ({ snap: window.__ew.getSnapshot(), lv: window.__ew.getAudioLevels() }));
    if (st.snap.screen === 'playing' && st.snap.photoMode) {
      // Esc で写真モード解除になる場合があるため、その場合は再度呼ぶ
      await page.evaluate(() => window.__ew.setPhotoMode(false));
      await page.keyboard.press('Escape');
      await sleep(300);
    }
    const pauseVisible = await page.locator('#pause-screen').isVisible();
    check('Esc で一時停止メニューが開く', pauseVisible || (await page.evaluate(() => window.__ew.getSnapshot().screen)) === 'paused');
    if (pauseVisible) {
      levels = await page.evaluate(() => window.__ew.getAudioLevels());
      check('一時停止中は masterRms が 0', levels.masterRms === 0, `rms=${levels.masterRms.toFixed(5)}`);
      const rr = await page.locator('#btn-resume').boundingBox();
      if (rr) await page.mouse.click(rr.x + rr.width / 2, rr.y + rr.height / 2);
      await sleep(600);
      st = await page.evaluate(() => ({ snap: window.__ew.getSnapshot(), lv: window.__ew.getAudioLevels() }));
      check('再開すると playing に戻り再び鳴る', st.snap.screen === 'playing' && st.lv.masterRms > 0.0005, `rms=${st.lv.masterRms.toFixed(5)}`);
    }

    // 場所ごとの環境音レイヤーの切り替わり（Zone B: アトレ）
    await page.evaluate(() => window.__ew.teleport(60, 62, 146, 0));
    await sleep(1500);
    let lvB = await page.evaluate(() => window.__ew.getAudioLevels());
    check('アトレに入ると環境音レイヤーが切り替わる', lvB.zone === 'B' && lvB.layerGains.atre > 0.55 && lvB.layerGains.station < 0.4, `atre=${lvB.layerGains.atre} station=${lvB.layerGains.station}`);

    // タブ非表示（Visibility）で AudioContext を一時停止し、復帰で再開する
    const visSupported = await page.evaluate(() => {
      try {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
        document.dispatchEvent(new Event('visibilitychange'));
        return true;
      } catch {
        return false;
      }
    });
    if (visSupported) {
      await sleep(300);
      const suspended = await page.evaluate(() => window.__ew.getAudioLevels());
      check('タブ非表示で音が一時停止する（suspended）', suspended.state === 'suspended', `state=${suspended.state}`);
      await page.evaluate(() => {
        Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
        document.dispatchEvent(new Event('visibilitychange'));
      });
      await sleep(450);
      const resumedTab = await page.evaluate(() => window.__ew.getAudioLevels());
      check('タブ復帰で音が再開する（running）', resumedTab.state === 'running' && resumedTab.masterRms > 0.0005, `state=${resumedTab.state} rms=${resumedTab.masterRms.toFixed(5)}`);
    }

    // 動く歩道のテスト（自動移動・歩行帯で停止・復路）
    const sw = await page.evaluate(() => {
      // スカイウォーク第 1 区間の途中（中心線 (147.9, 226.0)、接線 (0.4012, 0.9160)、右法線 (-0.9160, 0.4012)）
      // OSM 線形 (115.8,152.7)→(186.0,312.8) に沿った s=80m の地点
      const cx = 147.9;
      const cz = 226.0;
      const nx = -0.916;
      const nz = 0.4012;
      return {
        forward: { x: cx + nx * 1.8, z: cz + nz * 1.8 },
        walk: { x: cx + nx * 0.0, z: cz + nz * 0.0 },
        backward: { x: cx - nx * 1.8, z: cz - nz * 1.8 },
      };
    });
    const yaw = (Math.atan2(0.4012, -0.916) * 180) / Math.PI;
    await page.evaluate(({ x, z, yaw }) => window.__ew.teleport(x, z, yaw, 0), { ...sw.forward, yaw });
    await sleep(400);
    let s0 = await page.evaluate(() => window.__ew.getSnapshot());
    await sleep(1000);
    await waitFrames(page, 2);
    let s1 = await page.evaluate(() => window.__ew.getSnapshot());
    let dForward = Math.hypot(s1.x - s0.x, s1.z - s0.z);
    check('動く歩道（進行方向レーン）に乗ると自動で進む', s0.onBelt && s0.beltLane === 'forward' && dForward > 0.2, `移動 ${dForward.toFixed(2)}m lane=${s0.beltLane}`);

    await page.evaluate(({ x, z, yaw }) => window.__ew.teleport(x, z, yaw, 0), { ...sw.walk, yaw });
    await sleep(200);
    s0 = await page.evaluate(() => window.__ew.getSnapshot());
    await sleep(600);
    s1 = await page.evaluate(() => window.__ew.getSnapshot());
    let dWalk = Math.hypot(s1.x - s0.x, s1.z - s0.z);
    check('歩行帯では自動移動しない（降りると止まる）', s0.onBelt === false && dWalk < 0.08, `移動 ${dWalk.toFixed(3)}m onBelt=${s0.onBelt}`);

    await page.evaluate(({ x, z, yaw }) => window.__ew.teleport(x, z, yaw, 0), { ...sw.backward, yaw });
    await sleep(400);
    s0 = await page.evaluate(() => window.__ew.getSnapshot());
    await sleep(1000);
    await waitFrames(page, 2);
    s1 = await page.evaluate(() => window.__ew.getSnapshot());
    const dBack = Math.hypot(s1.x - s0.x, s1.z - s0.z);
    check('復路レーンは駅方向へ自動で進む', s0.onBelt && s0.beltLane === 'backward' && dBack > 0.2, `移動 ${dBack.toFixed(2)}m lane=${s0.beltLane}`);

    // 折れ曲がりランディング（ベルト停止区間）では自動移動しない
    {
      const landX = 195.0, landZ = 309.0;
      await page.evaluate(([x, z]) => window.__ew.teleport(x, z, 88, 0), [landX, landZ]);
      await sleep(300);
      s0 = await page.evaluate(() => window.__ew.getSnapshot());
      await sleep(500);
      s1 = await page.evaluate(() => window.__ew.getSnapshot());
      const dLand = Math.hypot(s1.x - s0.x, s1.z - s0.z);
      check('折れ曲がりランディングでは動く歩道が止まる', s0.onBelt === false && dLand < 0.08 && s0.area?.zone === 'D', `移動 ${dLand.toFixed(3)}m zone=${s0.area?.zone}`);
    }
    // エスカレーターの自動搬送
    await page.evaluate(() => window.__ew.teleport(18, 14.1, 129, 0));
    await sleep(300);
    s0 = await page.evaluate(() => window.__ew.getSnapshot());
    await sleep(1000);
    await waitFrames(page, 2);
    s1 = await page.evaluate(() => window.__ew.getSnapshot());
    check('エスカレーターで自動で上へ運ばれる', s1.floorY > s0.floorY + 0.08 && s0.conveyor === 'escalatorA', `y ${s0.floorY.toFixed(2)} → ${s1.floorY.toFixed(2)}`);

    // 写真モード（P キー）とヒーロービュー移動（実キー 9）
    await page.evaluate(() => window.__ew.teleport(500, 650, 140, 0));
    await sleep(250);
    await page.keyboard.press('KeyP');
    await sleep(200);
    const photoOn = await page.evaluate(() => window.__ew.getSnapshot().photoMode);
    const areaHidden = !(await page.locator('#area-label').isVisible());
    await page.keyboard.press('Digit9');
    await sleep(350);
    const afterHeroKey = await page.evaluate(() => {
      const s = window.__ew.getSnapshot();
      return { x: s.x, z: s.z, photo: s.photoMode, fov: s.fov };
    });
    check('P キーで写真モードに入り HUD が隠れる', photoOn === true && areaHidden);
    check('写真モード中に 9 キーでヒーロービュー（センター広場）へ移動する', Math.abs(afterHeroKey.x - 393.0) < 0.5 && Math.abs(afterHeroKey.z - 515.5) < 0.5, `(${afterHeroKey.x.toFixed(1)}, ${afterHeroKey.z.toFixed(1)})`);
    await page.keyboard.press('KeyP');
    await sleep(180);
    const photoOff = await page.evaluate(() => window.__ew.getSnapshot().photoMode);
    check('P キーで写真モードを抜けられる', photoOff === false);

    // 写真モード + ヒーロービューのスクリーンショットとピクセル検証
    await page.evaluate(() => window.__ew.setTimeScale(1));
    await page.evaluate(() => window.__ew.setPhotoMode(true));
    await sleep(150);
    const hudHiddenInPhoto = !(await page.locator('#area-label').isVisible());
    check('写真モードで HUD が隠れる', hudHiddenInPhoto);
    const heroStats = [];
    const heroCount = await page.evaluate(() => window.__ew.getHeroViews().length);
    const heroToShoot = Math.min(heroCount, 11);
    for (let i = 0; i < heroToShoot; i++) {
      await page.evaluate((idx) => window.__ew.jumpHero(idx), i);
      // SwiftShader では 1 フレームの描画に時間がかかることがあるため、
      // 固定待ちではなく描画フレームの完了を待ってからピクセル統計を取る
      await waitFrames(page, 3);
      await sleep(120);
      await waitFrames(page, 1);
      const stats = await page.evaluate(() => window.__ew.getFrameStats());
      heroStats.push({ i: i + 1, ...stats });
      const okPixels = stats && stats.mean > 8 && stats.std > 4 && stats.nan === 0 && stats.nonDarkRatio > 0.02;
      check(`ヒーロービュー ${i + 1} の描画が暗すぎない・白飛びしない`, okPixels, stats ? `mean=${stats.mean} std=${stats.std} min=${stats.min} max=${stats.max}` : 'no stats');
      await page.screenshot({ path: path.join(shotsDir, `hero_${String(i + 1).padStart(2, '0')}.png`) });
    }
    // 夜の館内・大屋根の明るさ検証（再構築 R1 の基準）:
    // アトレ 3F（2）・スカイウォーク入口（4）・同中ほど（5）・センター広場 B1（9）は夜でも平均輝度 70 以上
    const heroMean = (i) => heroStats.find((h) => h.i === i)?.mean ?? 0;
    check(
      '夜の屋内・大屋根のヒーロービューが十分に明るい（2,4,5,9 が平均 70 以上）',
      heroMean(2) >= 70 && heroMean(4) >= 80 && heroMean(5) >= 90 && heroMean(9) >= 85,
      `atre=${heroMean(2).toFixed(1)} skyEnter=${heroMean(4).toFixed(1)} skyMid=${heroMean(5).toFixed(1)} center=${heroMean(9).toFixed(1)}`,
    );
    check(
      'どのヒーロービューも白飛びしすぎない（平均 210 以下・平均 25 以上）',
      heroStats.every((h) => h.mean <= 210 && h.mean >= 25),
      heroStats.map((h) => `${h.i}:${h.mean.toFixed(0)}`).join(' '),
    );
    check(
      'スカイウォークは再構築前（平均 28 前後）より大幅に明るい',
      heroMean(4) >= 90 && heroMean(5) >= 120,
      `entrance=${heroMean(4).toFixed(1)} mid=${heroMean(5).toFixed(1)}`,
    );
    await page.evaluate(() => window.__ew.setPhotoMode(false));
    await page.evaluate(() => window.__ew.setQuality('high'));

    // 夕方プリセットの見た目と復帰
    await page.evaluate(() => window.__ew.setTimeOfDay('dusk'));
    await sleep(250);
    const duskStats = await page.evaluate(() => window.__ew.getFrameStats());
    const duskSnap = await page.evaluate(() => window.__ew.getSnapshot());
    check('夕方プリセットに切り替えられる', duskSnap.timeOfDay === 'dusk' && !!duskStats && duskStats.mean > 15 && duskStats.nan === 0, duskStats ? `mean=${duskStats.mean}` : 'no stats');
    await page.screenshot({ path: path.join(shotsDir, 'dusk.png') });
    await page.evaluate(() => window.__ew.setTimeOfDay('night'));
    await sleep(250);

    // 一時停止 → 設定モーダル（実入力でスライダー・セレクトを操作）
    await page.keyboard.press('Escape');
    await sleep(350);
    let pauseVisibleNow = await page.locator('#pause-screen').isVisible();
    if (!pauseVisibleNow) {
      await page.evaluate(() => window.__ew.setPhotoMode(false));
      await page.keyboard.press('Escape');
      await sleep(300);
      pauseVisibleNow = await page.locator('#pause-screen').isVisible();
    }
    if (pauseVisibleNow) {
      await page.locator('#btn-pause-settings').click();
      await sleep(200);
      await page.locator('#set-fov').focus();
      const fovBefore = await page.locator('#set-fov').inputValue();
      for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowRight');
      const fovAfter = await page.locator('#set-fov').inputValue();
      const fovLabel = await page.locator('#val-fov').textContent();
      await page.locator('#set-quality').selectOption('low');
      await page.locator('#set-time').selectOption('dusk');
      await sleep(300);
      const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('ebisu-walk-settings-v1') || '{}'));
      check('設定モーダルで FOV スライダーが動く（実キー入力）', Number(fovAfter) === Number(fovBefore) + 10 && fovLabel === `${fovAfter}°`, `${fovBefore} → ${fovAfter} (${fovLabel})`);
      check('設定が localStorage に保存される', persisted.fov === Number(fovAfter) && persisted.quality === 'low' && persisted.timeOfDay === 'dusk');
      await page.locator('#settings-modal .close-modal').click();
      await sleep(150);
      const resumeBox = await page.locator('#btn-resume').boundingBox();
      if (resumeBox) await page.mouse.click(resumeBox.x + resumeBox.width / 2, resumeBox.y + resumeBox.height / 2);
      await sleep(500);
      const afterSettings = await page.evaluate(() => ({ snap: window.__ew.getSnapshot(), stats: window.__ew.getStats() }));
      check('設定変更（FOV・時間帯・画質）が反映される', Math.abs(afterSettings.snap.fov - Number(fovAfter)) < 0.01 && afterSettings.snap.timeOfDay === 'dusk' && afterSettings.snap.quality === 'low', `fov=${afterSettings.snap.fov} time=${afterSettings.snap.timeOfDay} quality=${afterSettings.snap.quality} calls=${afterSettings.stats.calls}`);
      // 設定を既定へ戻す
      await page.evaluate(() => {
        window.__ew.setTimeOfDay('night');
        window.__ew.setQuality('high');
      });
      await sleep(200);
    }

    // 終了 → 最初から歩く → タイトルへ戻る の流れ
    await page.keyboard.press('Escape');
    await sleep(350);
    let pauseVisibleEnd = await page.locator('#pause-screen').isVisible();
    if (pauseVisibleEnd) {
      await page.locator('#btn-end').click();
      await sleep(350);
      const endUi = await page.locator('#end-screen').isVisible();
      const endState = await page.evaluate(() => ({ snap: window.__ew.getSnapshot(), lv: window.__ew.getAudioLevels() }));
      check('散策を終了すると終了画面になり音が止まる', endUi && endState.snap.screen === 'ended' && endState.lv.masterRms === 0, `screen=${endState.snap.screen} rms=${endState.lv.masterRms}`);
      await page.locator('#btn-restart').click();
      await page.waitForFunction(() => window.__ew.getSnapshot().screen === 'playing', null, { timeout: 15000 });
      await sleep(500);
      const restarted = await page.evaluate(() => ({ snap: window.__ew.getSnapshot(), lv: window.__ew.getAudioLevels() }));
      check('「最初から歩く」でスタート地点に戻り音が再開する', Math.abs(restarted.snap.x - 0) < 0.6 && Math.abs(restarted.snap.z - 1.2) < 1.2 && restarted.snap.zone === 'A' && restarted.lv.masterRms > 0.0005, `pos=(${restarted.snap.x.toFixed(1)}, ${restarted.snap.z.toFixed(1)}) rms=${restarted.lv.masterRms.toFixed(4)}`);
      await page.keyboard.press('Escape');
      await sleep(350);
      if (await page.locator('#pause-screen').isVisible()) {
        await page.locator('#btn-to-title').click();
        await sleep(400);
        const titleBack = await page.locator('#title-screen').isVisible();
        const titleState = await page.evaluate(() => ({ screen: window.__ew.getSnapshot().screen, lv: window.__ew.getAudioLevels() }));
        check('タイトルへ戻れて音が止まる', titleBack && titleState.screen === 'title' && titleState.lv.masterRms === 0);
      }
    }

    const stats = await page.evaluate(() => window.__ew.getStats());
    console.log('STATS', JSON.stringify(stats));

    // ネットワーク・エラー検証
    const external = requests.filter((u) => !u.startsWith(baseUrl) && !u.startsWith('data:'));
    check('外部リクエストが 0 件', external.length === 0, external.slice(0, 3).join(', '));
    check('コンソールエラーが 0 件', consoleErrors.length === 0, consoleErrors.slice(0, 3).join(' | '));
    check('ページエラーが 0 件', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | '));
    check('失敗リクエストが 0 件', failedRequests.length === 0, failedRequests.slice(0, 3).join(' | '));
    check('HTTP 4xx/5xx が 0 件', badResponses.length === 0, badResponses.slice(0, 3).join(' | '));

    // 予算チェック（M1 時点の参考値。M2 以降で最終確認）
    check('三角形が 300,000 以下', stats.triangles <= 300000, `triangles=${stats.triangles}`);
    check('ドローコールが 300 以下（高画質）', stats.calls <= 300, `calls=${stats.calls}`);

    fs.writeFileSync(
      path.join(artifactsDir, 'smoke-report.json'),
      JSON.stringify({ checks: results.checks, heroStats, stats, consoleErrors, pageErrors, failedRequests, badResponses, external, requestCount: requests.length }, null, 2),
    );
  } catch (err) {
    console.error('SMOKE ERROR', err);
    results.checks.push({ name: 'smoke exception', ok: false, detail: String(err) });
    try {
      await page.screenshot({ path: path.join(shotsDir, 'error.png') });
    } catch {
      /* noop */
    }
  } finally {
    await browser.close();
    server.close();
  }

  const failed = results.checks.filter((c) => !c.ok);
  console.log(`\n=== SMOKE SUMMARY: ${results.checks.length - failed.length}/${results.checks.length} passed ===`);
  if (failed.length > 0) {
    console.error('FAILED:', failed.map((f) => f.name).join(' / '));
    process.exit(1);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
