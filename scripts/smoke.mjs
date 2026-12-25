#!/usr/bin/env node
/**
 * スモーク検証（Playwright + ローカル静的サーバー）
 * - 実入力（クリック / キー入力 / マウス）で開始・移動・視点・坂道とロビーを確認
 * - コンソールエラー 0 / ページエラー 0 / 失敗リクエスト 0 / 外部リクエスト 0
 * - 音の出力・ミュート・再開（既定は音 OFF・パブリックドメインの定番キャロル BGM）、ヒーロービューのスクリーンショットとピクセル統計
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
    const startUi = await page.evaluate(() => {
      const select = document.getElementById('start-location');
      return {
        isSelect: select instanceof HTMLSelectElement,
        options: select instanceof HTMLSelectElement ? select.options.length : 0,
        value: select instanceof HTMLSelectElement ? select.value : null,
        randomButton: document.getElementById('btn-random-start')?.textContent?.includes('おまかせ') === true,
        hint: document.getElementById('start-hint')?.textContent ?? '',
      };
    });
    check(
      'R8.50: タイトルに開始場所の選択（15地点＋おまかせ）とランダムボタンがあり、既定は坂道の下',
      startUi.isSelect && startUi.options === 16 && startUi.value === 'slope-bottom' && startUi.randomButton && startUi.hint.includes('坂道の下'),
      `options=${startUi.options} value=${startUi.value} randomBtn=${startUi.randomButton} hint=${startUi.hint.slice(0, 24)}`,
    );

    // タイトル画面のスクリーンショット
    await page.screenshot({ path: path.join(shotsDir, 'title.png') });

    // 実クリックで開始（アナウンスは廃止。BGM と環境音が鳴り始める）
    const rect = await page.evaluate(() => window.__ew.getStartButtonRect());
    await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.waitForFunction(() => window.__ew.getSnapshot().screen === 'playing', null, { timeout: 15000 });
    await sleep(350);
    await waitFrames(page, 4);
    let snap = await page.evaluate(() => window.__ew.getSnapshot());
    check('開始後 screen=playing で坂道の下側（Zone D）にいる（R7 の新スタート）', snap.screen === 'playing' && snap.zone === 'D' && Math.abs(snap.x - 388.5) < 1.5 && Math.abs(snap.z - 511.8) < 1.5, `${snap.zone} (${snap.x.toFixed(2)}, ${snap.z.toFixed(2)})`);
    const hudVisible = await page.locator('#hud').isVisible();
    check('HUD が表示される', hudVisible);
    // アナウンス用の音声キャプションや音声要素は存在しない
    const hasCaption = await page.evaluate(() => document.getElementById('voice-caption') !== null);
    check('アナウンス（音声・テロップ）は表示されない', hasCaption === false);

    // 音は既定でオン（控えめな音量）。足音もそのまま確認できる
    const initialAudio = await page.evaluate(() => window.__ew.getAudioLevels());
    check(
      '音は既定でオンで、AudioContext は running',
      initialAudio.started === true && initialAudio.muted === false && initialAudio.state === 'running',
      `muted=${initialAudio.muted} state=${initialAudio.state}`,
    );

    // ヘッドレスの SwiftShader はフレームレートが低いため、検証では時間スケールを 3 倍にして
    // 実入力（キーイベント）のまま移動量を確認する。時間スケールはユーザー向け UI には出さない検証用補助。
    await page.evaluate(() => window.__ew.setTimeScale(3));

    // 実キー入力で前進（足音の効果音バスも確認する）
    const beforeMove = snap;
    let maxSfx = 0;
    await page.keyboard.down('KeyW');
    // R6: ブルーム遮蔽パスでヘッドレス描画がやや重くなったため、足音（歩行 1.05m ごと）が
    // 確実に鳴るまで最大 60 回サンプリングする（固定回数だと 0.87m で終わり足音が出ないことがあった）
    for (let i = 0; i < 60; i++) {
      const lv = await page.evaluate(() => window.__ew.getAudioLevels());
      maxSfx = Math.max(maxSfx, lv.sfxRms);
      if (maxSfx > 0.0005) break;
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
    // 固定時間待ちではなく、実際に視線が回るまで待つ（低フレームレート対策）
    await page
      .waitForFunction((y) => Math.abs(window.__ew.getSnapshot().yaw - y) > 0.15, yawBeforeKey, { timeout: 3000 })
      .catch(() => {});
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

    // 音のテスト（既定 ON の状態で BGM・環境音を確認 → ミュート → 再び音 ON）
    await sleep(1200);
    let levels = await page.evaluate(() => window.__ew.getAudioLevels());
    check(
      '環境音と BGM（場所ごとの定番キャロル）のバスに信号がある',
      levels.muted === false &&
        levels.masterRms > 0.0005 &&
        levels.ambientRms > 0.0002 &&
        levels.bgmRms > 0.0001 &&
        levels.bgmPlaylistLength === 4 &&
        levels.bgmTitle.length > 0,
      `rms=${levels.masterRms.toFixed(5)} amb=${levels.ambientRms.toFixed(5)} bgm=${levels.bgmRms.toFixed(5)} tune=${levels.bgmTitle}`,
    );
    await page.keyboard.press('KeyM');
    await sleep(350);
    levels = await page.evaluate(() => window.__ew.getAudioLevels());
    check('ミュートで無音になる', levels.muted === true && levels.masterRms === 0, `rms=${levels.masterRms.toFixed(5)}`);
    await page.keyboard.press('KeyM');
    await sleep(700);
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

    // 場所ごとの環境音レイヤーの切り替わり（Zone E: センター広場 B1）
    await page.evaluate(() => window.__ew.teleport(405.5, 528.8, 140, 0));
    await page
      .waitForFunction(
        () => {
          const lv = window.__ew.getAudioLevels();
          return lv.zone === 'E' && lv.layerGains.indoor > 0.55 && lv.layerGains.outdoor < 0.25;
        },
        null,
        { timeout: 6000 },
      )
      .catch(() => {});
    let lvE = await page.evaluate(() => window.__ew.getAudioLevels());
    check('センター広場 B1 に入ると屋内の環境音レイヤーが切り替わる', lvE.zone === 'E' && lvE.layerGains.indoor > 0.55 && lvE.layerGains.outdoor < 0.25, `indoor=${lvE.layerGains.indoor} outdoor=${lvE.layerGains.outdoor} crowd=${lvE.layerGains.crowd}`);

    // サッポロ広場（Zone C）は大型噴水の撤去（R8.13）に合わせ、屋外＋広場の環境音へ切り替える
    await page.evaluate(() => window.__ew.teleport(519, 449, 160, 0));
    // 固定待ち時間ではなく、レイヤーのクロスフェードが基準を満たすまで待つ（低フレームレート対策）
    await page
      .waitForFunction(
        () => {
          const lv = window.__ew.getAudioLevels();
          return lv.zone === 'C' && lv.layerGains.outdoor > 0.65 && lv.layerGains.fountain < 0.1 && lv.layerGains.indoor < 0.2;
        },
        null,
        { timeout: 6000 },
      )
      .catch(() => {});
    const lvC = await page.evaluate(() => window.__ew.getAudioLevels());
    check(
      'サッポロ広場では屋外と広場の環境音レイヤーに切り替わる（噴水音はオフ）',
      lvC.zone === 'C' && lvC.layerGains.outdoor > 0.65 && lvC.layerGains.fountain < 0.1 && lvC.layerGains.indoor < 0.2,
      `outdoor=${lvC.layerGains.outdoor} crowd=${lvC.layerGains.crowd} fountain=${lvC.layerGains.fountain} indoor=${lvC.layerGains.indoor}`,
    );
    check('エリアで BGM の編成が変わる（センター広場 B1 = gallery / サッポロ広場 = promenade）', lvE.bgmStyle === 'gallery' && lvC.bgmStyle === 'promenade', `center=${lvE.bgmStyle} sapporo=${lvC.bgmStyle}`);

    // センター広場 B1 の屋外を見るため、以降のテストは屋外へ戻す
    await page.evaluate(() => window.__ew.teleport(340, 500, 300, 0));
    await sleep(300);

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

    // ガーデンプレイスの高低差とゾーン（坂道 → センター広場 B1 → スロープ → ロビー）
    {
      // 坂道の途中: 地上と B1 の中間の高さになる
      await page.evaluate(() => window.__ew.teleport(377.0, 501.0, 135, 0));
      await sleep(250);
      const sSlope = await page.evaluate(() => window.__ew.getSnapshot());
      check('坂道のプロムナードで床が下がる（Zone D）', sSlope.zone === 'D' && sSlope.floorY < 14.4 && sSlope.floorY > 11.2, `floor=${sSlope.floorY.toFixed(2)} zone=${sSlope.zone}`);

      // センター広場 B1: 床高 10.4m・Zone E
      await page.evaluate(() => window.__ew.teleport(405.5, 528.8, 140, 0));
      await sleep(250);
      const sB1 = await page.evaluate(() => window.__ew.getSnapshot());
      check('センター広場 B1 は床が 10.4m で Zone E', sB1.zone === 'E' && Math.abs(sB1.floorY - 10.4) < 0.15, `floor=${sB1.floorY.toFixed(2)} zone=${sB1.zone}`);

      // スロープ: シャトー広場へ向かって床が上がる途中
      await page.evaluate(() => window.__ew.teleport((421.4 + 450) / 2, (544.4 + 573) / 2, 140, 0));
      await sleep(250);
      const sRamp = await page.evaluate(() => window.__ew.getSnapshot());
      check('センター広場のスロープで床が中間の高さになる', sRamp.floorY > 11.4 && sRamp.floorY < 14.2, `floor=${sRamp.floorY.toFixed(2)} zone=${sRamp.zone}`);

      // タワー1階ロビー: Zone G・地上高
      await page.evaluate(() => window.__ew.teleport(362, 535, 135, 0));
      await sleep(250);
      const sLobby = await page.evaluate(() => window.__ew.getSnapshot());
      check('タワー1階ロビーは地上高で Zone G', sLobby.zone === 'G' && Math.abs(sLobby.floorY - 15.2) < 0.15, `floor=${sLobby.floorY.toFixed(2)} zone=${sLobby.zone}`);
    }

    // R8.15: 北入口（くすのき通りからの横断歩道の終点）→ ツリー北西の動線が障害物で塞がれていないか
    {
      const corridor = await page.evaluate(() => {
        const a = [277.5, 465.0];
        const b = [344.5, 473.3];
        const dx = b[0] - a[0];
        const dz = b[1] - a[1];
        const len = Math.hypot(dx, dz);
        const ux = dx / len;
        const uz = dz / len;
        const nx = -uz;
        const nz = ux;
        const blocked = [];
        let samples = 0;
        for (let d = 0; d <= len; d += 0.35) {
          const px = a[0] + ux * d;
          const pz = a[1] + uz * d;
          for (const off of [-1.4, 0, 1.4]) {
            const qx = px + nx * off;
            const qz = pz + nz * off;
            const r = window.__ew.probeCollision(qx, qz);
            samples++;
            if (r.res.hit && blocked.length < 3) blocked.push(`${r.near[0] ?? 'wall'}@(${qx.toFixed(1)},${qz.toFixed(1)})`);
          }
        }
        return { samples, blocked };
      });
      check(
        '北入口からツリー北西までの通り道に当たり判定の障害物がない（中心と左右±1.4m）',
        corridor.blocked.length === 0 && corridor.samples > 500,
        `samples=${corridor.samples} blocked=${corridor.blocked.length}${corridor.blocked.length ? ` (${corridor.blocked.join(', ')})` : ''}`,
      );
      const oldHutCenters = await page.evaluate(() =>
        [[315.5, 479.0], [323.0, 477.0], [311.5, 471.5], [337.0, 469.5], [331.0, 474.0]].map(([x, z]) => ({
          x,
          z,
          hit: window.__ew.probeCollision(x, z).res.hit,
        })),
      );
      check(
        '北入口〜ツリーの中央にあった旧マルシェ小屋5棟の位置は通行可能になっている',
        oldHutCenters.every((p) => !p.hit),
        oldHutCenters.map((p) => `${p.x},${p.z}:${p.hit ? 'blocked' : 'clear'}`).join(' '),
      );
    }

    // R8.16: シャトー前の白いマルシェ列・石の欄干・トピアリーを通る動線（traverse と同じ区間）
    {
      const chateauPath = await page.evaluate(() => {
        const segs = [
          [[506.0, 576.0], [482.0, 584.0]],
          [[482.0, 584.0], [495.0, 598.0]],
          [[495.0, 598.0], [486.0, 612.0]],
        ];
        const blocked = [];
        let samples = 0;
        for (const [[x1, z1], [x2, z2]] of segs) {
          const len = Math.hypot(x2 - x1, z2 - z1);
          const ux = (x2 - x1) / len;
          const uz = (z2 - z1) / len;
          const nx = -uz;
          const nz = ux;
          for (let d = 0; d <= len; d += 0.35) {
            for (const off of [-1.0, 0, 1.0]) {
              const qx = x1 + ux * d + nx * off;
              const qz = z1 + uz * d + nz * off;
              const r = window.__ew.probeCollision(qx, qz);
              samples++;
              if (r.res.hit && blocked.length < 3) blocked.push(`${r.near[0] ?? 'wall'}@(${qx.toFixed(1)},${qz.toFixed(1)})`);
            }
          }
        }
        return { samples, blocked };
      });
      check(
        'シャトー前のマルシェ列・欄干・トピアリーを通る動線に当たり判定の障害物がない（中心と左右±1.0m）',
        chateauPath.blocked.length === 0 && chateauPath.samples > 400,
        `samples=${chateauPath.samples} blocked=${chateauPath.blocked.length}${chateauPath.blocked.length ? ` (${chateauPath.blocked.join(', ')})` : ''}`,
      );
    }

    // 写真モード（P キー）とヒーロービュー移動（実キー 5 = センター広場 B1）
    await page.evaluate(() => window.__ew.teleport(500, 650, 140, 0));
    await sleep(250);
    await page.keyboard.press('KeyP');
    await sleep(200);
    const photoOn = await page.evaluate(() => window.__ew.getSnapshot().photoMode);
    const areaHidden = !(await page.locator('#area-label').isVisible());
    await page.keyboard.press('Digit5');
    await sleep(350);
    const afterHeroKey = await page.evaluate(() => {
      const s = window.__ew.getSnapshot();
      return { x: s.x, z: s.z, photo: s.photoMode, fov: s.fov };
    });
    check('P キーで写真モードに入り HUD が隠れる', photoOn === true && areaHidden);
    check('写真モード中に 5 キーでヒーロービュー（センター広場）へ移動する', Math.abs(afterHeroKey.x - 393.0) < 0.5 && Math.abs(afterHeroKey.z - 515.5) < 0.5, `(${afterHeroKey.x.toFixed(1)}, ${afterHeroKey.z.toFixed(1)})`);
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
    // 夜の館内・大屋根の明るさ検証（R3 ガーデンプレイス基準）:
    // 5: センター広場 B1（シャンデリアと大屋根）・6: センター広場 B1（店先アーケード）・11: タワー1階ロビー
    const heroMean = (i) => heroStats.find((h) => h.i === i)?.mean ?? 0;
    check(
      '夜の屋内・大屋根のヒーロービューが十分に明るい（5,6,11 が基準以上）',
      heroMean(5) >= 85 && heroMean(6) >= 70 && heroMean(11) >= 55,
      `center=${heroMean(5).toFixed(1)} arcade=${heroMean(6).toFixed(1)} lobby=${heroMean(11).toFixed(1)}`,
    );
    check(
      'どのヒーロービューも白飛びしすぎない（平均 210 以下・平均 25 以上）',
      heroStats.every((h) => h.mean <= 210 && h.mean >= 25),
      heroStats.map((h) => `${h.i}:${h.mean.toFixed(0)}`).join(' '),
    );
    check(
      '屋外の夜景も暗すぎず・明るすぎない（1〜4,7〜10 が平均 25〜210）',
      [1, 2, 3, 4, 7, 8, 9, 10].every((i) => heroMean(i) >= 25 && heroMean(i) <= 210),
      [1, 2, 3, 4, 7, 8, 9, 10].map((i) => `${i}:${heroMean(i).toFixed(0)}`).join(' '),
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
      const persisted = await page.evaluate(() => JSON.parse(localStorage.getItem('ebisu-walk-settings-v3') || '{}'));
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

    // R8.24: 地図から移動（スポットチップ・地図クリックのスナップ・ピン・一時停止中）
    {
      await page.evaluate(() => window.__ew.setPhotoMode(false));
      await page.keyboard.press('Tab');
      await page.waitForFunction(() => window.__ew.getSnapshot().mapOpen === true, null, { timeout: 5000 });
      await sleep(300);
      const mapInit = await page.evaluate(() => ({
        visible: !document.getElementById('map-modal')?.classList.contains('hidden'),
        chips: document.querySelectorAll('#map-destination-list .map-chip').length,
        travelDisabled: document.getElementById('btn-map-travel')?.disabled === true,
        selection: document.getElementById('map-selection')?.textContent ?? '',
      }));
      check(
        'R8.24: マップに15件の行き先チップと、未選択時は無効な「ここへ移動」が表示される',
        mapInit.visible && mapInit.chips === 15 && mapInit.travelDisabled && mapInit.selection.includes('選んでください'),
        `chips=${mapInit.chips} travelDisabled=${mapInit.travelDisabled}`,
      );

      await page.locator('.map-chip[data-destination-id="clock-plaza"]').click();
      await sleep(180);
      const chipSel = await page.evaluate(() => ({
        text: document.getElementById('map-selection')?.textContent ?? '',
        travelDisabled: document.getElementById('btn-map-travel')?.disabled === true,
        pressed: document.querySelector('.map-chip[data-destination-id="clock-plaza"]')?.getAttribute('aria-pressed'),
      }));
      check(
        'R8.24: スポットチップを選ぶと移動先が表示され「ここへ移動」が有効になる',
        chipSel.text.includes('移動先: 時計広場（ツリー）') && chipSel.travelDisabled === false && chipSel.pressed === 'true',
        `selection=${chipSel.text} pressed=${chipSel.pressed}`,
      );
      await page.screenshot({ path: path.join(shotsDir, 'map-travel.png') });
      await page.locator('#btn-map-travel').click();
      await page.waitForFunction(() => window.__ew.getSnapshot().mapOpen === false && window.__ew.getSnapshot().screen === 'playing', null, { timeout: 8000 });
      await sleep(350);
      const traveled = await page.evaluate(() => ({ snap: window.__ew.getSnapshot(), lv: window.__ew.getAudioLevels() }));
      check(
        'R8.24: 「ここへ移動」で時計広場へ移動し、散策に戻る（座標・床高・向き・音のゾーン）',
        Math.abs(traveled.snap.x - 342.0) < 0.25 &&
          Math.abs(traveled.snap.z - 484.0) < 0.25 &&
          traveled.snap.zone === 'B' &&
          Math.abs(traveled.snap.floorY - 15.2) < 0.15 &&
          Math.abs((traveled.snap.yaw * 180) / Math.PI - 41) < 1.5 &&
          traveled.lv.zone === 'B',
        `pos=(${traveled.snap.x.toFixed(1)}, ${traveled.snap.z.toFixed(1)}) zone=${traveled.snap.zone} floor=${traveled.snap.floorY.toFixed(2)} yaw=${((traveled.snap.yaw * 180) / Math.PI).toFixed(0)} audioZone=${traveled.lv.zone}`,
      );

      await page.keyboard.press('Tab');
      await page.waitForFunction(() => window.__ew.getSnapshot().mapOpen === true, null, { timeout: 5000 });
      await sleep(300);
      const chateauPt = await page.evaluate(() => window.__ew.getMapCanvasPoint(470, 598));
      await page.mouse.click(chateauPt.x, chateauPt.y);
      await sleep(200);
      const snapText = (await page.locator('#map-selection').textContent()) ?? '';
      check(
        'R8.24: 地図上で建物（シャトー）の内側をクリックすると近くの歩ける場所へスナップする',
        snapText.includes('移動先:') && snapText.includes('近くの歩ける場所へ合わせました') && !snapText.includes('移動できません'),
        `selection=${snapText}`,
      );
      await page.locator('#btn-map-travel').click();
      await page.waitForFunction(() => window.__ew.getSnapshot().mapOpen === false && window.__ew.getSnapshot().screen === 'playing', null, { timeout: 8000 });
      await sleep(250);
      const snapTravel = await page.evaluate(() => {
        const s = window.__ew.getSnapshot();
        return { x: s.x, z: s.z, zone: s.zone, screen: s.screen, hit: window.__ew.probeCollision(s.x, s.z).res.hit };
      });
      check(
        'R8.24: スナップした地点へ移動すると建物に埋まらず、歩行可能な地面に着地する',
        snapTravel.screen === 'playing' && snapTravel.hit === false && Math.hypot(snapTravel.x - 470, snapTravel.z - 598) > 1.0,
        `pos=(${snapTravel.x.toFixed(1)}, ${snapTravel.z.toFixed(1)}) hit=${snapTravel.hit} distFromClick=${Math.hypot(snapTravel.x - 470, snapTravel.z - 598).toFixed(1)}m`,
      );

      await page.keyboard.press('Tab');
      await page.waitForFunction(() => window.__ew.getSnapshot().mapOpen === true, null, { timeout: 5000 });
      await sleep(300);
      const beforePin = await page.evaluate(() => window.__ew.getSnapshot());
      const pinPt = await page.evaluate(() => window.__ew.getMapCanvasPoint(495, 574.5));
      await page.mouse.click(pinPt.x, pinPt.y);
      await sleep(180);
      const pinText = (await page.locator('#map-selection').textContent()) ?? '';
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => window.__ew.getSnapshot().mapOpen === false, null, { timeout: 5000 });
      await sleep(200);
      const afterEsc = await page.evaluate(() => window.__ew.getSnapshot());
      check(
        'R8.24: 地図のピンをクリックするとスポットが選ばれ、Esc で移動せずに閉じられる',
        pinText.includes('移動先: シャトー広場') && pinText.includes('495.0, 574.5') && Math.abs(afterEsc.x - beforePin.x) < 0.05 && Math.abs(afterEsc.z - beforePin.z) < 0.05,
        `selection=${pinText} moved=${Math.hypot(afterEsc.x - beforePin.x, afterEsc.z - beforePin.z).toFixed(2)}m`,
      );

      // 一時停止メニューからマップを開いて移動し、再開後も一時停止のままにする
      await page.keyboard.press('Escape');
      await sleep(350);
      if (!(await page.locator('#pause-screen').isVisible())) {
        await page.evaluate(() => window.__ew.setPhotoMode(false));
        await page.keyboard.press('Escape');
        await sleep(300);
      }
      await page.locator('#btn-pause-map').click();
      await page.waitForFunction(() => window.__ew.getSnapshot().mapOpen === true, null, { timeout: 5000 });
      await sleep(300);
      await page.locator('.map-chip[data-destination-id="tower-lobby"]').click();
      await sleep(150);
      await page.locator('#btn-map-travel').click();
      await page.waitForFunction(() => window.__ew.getSnapshot().mapOpen === false, null, { timeout: 8000 });
      await sleep(250);
      const pausedTravel = await page.evaluate(() => ({
        snap: window.__ew.getSnapshot(),
        pauseVisible: !document.getElementById('pause-screen')?.classList.contains('hidden'),
      }));
      await page.locator('#btn-resume').click();
      await page.waitForFunction(() => window.__ew.getSnapshot().screen === 'playing', null, { timeout: 8000 });
      await sleep(300);
      const resumedLobby = await page.evaluate(() => ({ snap: window.__ew.getSnapshot(), lv: window.__ew.getAudioLevels() }));
      check(
        'R8.24: 一時停止中のマップから移動すると一時停止を保ち、再開するとタワー1階ロビーにいる',
        pausedTravel.snap.screen === 'paused' &&
          pausedTravel.pauseVisible &&
          Math.abs(pausedTravel.snap.x - 362.0) < 0.25 &&
          Math.abs(pausedTravel.snap.z - 535.0) < 0.25 &&
          resumedLobby.snap.screen === 'playing' &&
          resumedLobby.snap.zone === 'G' &&
          resumedLobby.lv.zone === 'G',
        `pausedScreen=${pausedTravel.snap.screen} pos=(${pausedTravel.snap.x.toFixed(1)}, ${pausedTravel.snap.z.toFixed(1)}) zone=${resumedLobby.snap.zone}`,
      );
    }

    // R8.25: B1中庭の大木プランター・ベンチと南東端のピンク石テラス・スカイライト・球状街灯
    {
      const r825 = await page.evaluate(() => {
        const p = (x, z) => window.__ew.probeCollision(x, z);
        const tree = p(402.46, 514.16);
        const bench = p(404.58, 516.14);
        // R8.39: 南東端の階段は歩けるようになったため、NE 階段の手すり壁（court-se-terrace）の縁で判定する
        const terrace = p(427.92, 533.95);
        const globe = p(417.24, 547.4);
        const rampStart = p(421.4, 544.4);
        const rampMid = p(435.7, 558.7);
        return {
          treeHit: tree.res.hit,
          treeTag: tree.near.some((n) => n.includes('court-courtyard-planter')),
          benchHit: bench.res.hit,
          benchTag: bench.near.some((n) => n.includes('court-courtyard-bench')),
          terraceHit: terrace.res.hit,
          terraceTag: terrace.near.some((n) => n.includes('court-se-terrace')),
          globeHit: globe.res.hit,
          globeTag: globe.near.some((n) => n.includes('court-se-globe-post')),
          rampClear: !rampStart.res.hit && !rampMid.res.hit,
        };
      });
      check(
        'R8.25: B1中庭に大木プランターとベンチの当たり判定があり、南東端にテラス・球状街灯の柱の当たり判定がある',
        r825.treeHit && r825.treeTag && r825.benchHit && r825.benchTag && r825.terraceHit && r825.terraceTag && r825.globeHit && r825.globeTag,
        `planter=${r825.treeHit}/${r825.treeTag} bench=${r825.benchHit}/${r825.benchTag} terrace=${r825.terraceHit}/${r825.terraceTag} globe=${r825.globeHit}/${r825.globeTag}`,
      );
      check(
        'R8.25: 南東端のスロープ開口・スロープ中央の動線は塞がれていない',
        r825.rampClear,
        `openingClear=${r825.rampClear}`,
      );
      const r826 = await page.evaluate(() => {
        const points = [[354.7, 596.94], [402.7, 649.04], [388.15, 650.62]];
        const hits = points.map(([x, z]) => {
          const p = window.__ew.probeCollision(x, z);
          return { hit: p.res.hit, tag: p.near.some((n) => n.includes('tower-outer-colonnade-column')) };
        });
        return { hits, lobbyClear: !window.__ew.probeCollision(362, 535).res.hit };
      });
      check(
        'R8.26: タワー基壇の南西・南東・南側ファサードに屋外コロネード柱の当たり判定があり、ロビー内は通行可能',
        r826.hits.every((h) => h.hit && h.tag) && r826.lobbyClear,
        `hits=${r826.hits.map((h) => `${h.hit}/${h.tag}`).join(',')} lobbyClear=${r826.lobbyClear}`,
      );
    }

    // R8.29: クイックウィン外観改修（時計広場の曲線帯・北側街路樹・矩形水盤・Blue Noteパティオ・シャトー植栽・美術館ファサード・地下通路・外周生け垣）
    {
      const r829 = await page.evaluate(() => {
        const p = (x, z) => window.__ew.probeCollision(x, z);
        const basin = p(482.14, 438.4);
        const stair = p(522.5, 534.5);
        const planterA = p(466.5, 566.5);
        const planterB = p(500.8, 592.5);
        const planterC = p(448.5, 591.0);
        const routePts = [[482, 584], [495, 598], [486, 612], [529, 540], [523, 556], [529, 470], [499, 411], [531, 432], [325, 484], [342, 484]];
        const blockedRoute = routePts.filter(([x, z]) => p(x, z).res.hit);
        return {
          basin: basin.res.hit && basin.near.some((n) => n.includes('sapporo-basin')),
          stair: stair.res.hit && stair.near.some((n) => n.includes('terrace2-underground-stair')),
          planters: [planterA, planterB, planterC].every((r) => r.res.hit && r.near.some((n) => n.includes('chateau-round-planter'))),
          routeClear: blockedRoute.length === 0,
        };
      });
      check(
        'R8.29: 矩形の水盤・地下通路入口・シャトーの丸プランターに当たり判定があり、既存の順路を塞いでいない',
        r829.basin && r829.stair && r829.planters && r829.routeClear,
        `basin=${r829.basin} stair=${r829.stair} planters=${r829.planters} routeClear=${r829.routeClear}`,
      );
    }

    // R8.31: サッポロ本社の円筒ガラス階段塔（当たり判定）と段状テラス・屋上設備
    {
      const r831 = await page.evaluate(() => {
        const p = (x, z) => window.__ew.probeCollision(x, z);
        const towerFront = p(475.59, 427.72); // 塔の外周より外側（北東）
        const towerInside = p(475.24, 428.07); // 塔の外周より内側（北東）
        const routePts = [[499, 411], [524, 416], [531, 432], [530, 448], [529, 470], [465, 414], [430, 420]];
        const blockedRoute = routePts.filter(([x, z]) => p(x, z).res.hit);
        return {
          towerFront: towerFront.res.hit && towerFront.near.some((n) => n.includes('sapporo-glass-stair-tower')),
          towerInside: towerInside.res.hit,
          routeClear: blockedRoute.length === 0,
          blockedRoute,
        };
      });
      check(
        'R8.31: 円筒ガラス階段塔に当たり判定があり、既存の順路を塞いでいない',
        r831.towerFront && r831.towerInside && r831.routeClear,
        `front=${r831.towerFront} inside=${r831.towerInside} routeClear=${r831.routeClear} blocked=${JSON.stringify(r831.blockedRoute)}`,
      );
    }

    // R8.35: ガーデンホールのガラスロビー・花崗岩の門柱（当たり判定）と既存の順路
    {
      const r835 = await page.evaluate(() => {
        const p = (x, z) => window.__ew.probeCollision(x, z);
        const lobbyWall = p(422.39, 632.71);
        const pier = p(426.24, 626.98);
        const routePts = [[421.4, 544.4], [435.7, 558.7], [450.0, 573.0], [432.0, 638.0], [420.0, 641.0], [420.0, 650.0], [398.0, 658.0], [455.0, 635.0]];
        const blockedRoute = routePts.filter(([x, z]) => p(x, z).res.hit);
        return {
          lobbyWall: lobbyWall.res.hit && lobbyWall.near.some((n) => n.includes('garden-hall-glass-lobby')),
          pier: pier.res.hit && pier.near.some((n) => n.includes('garden-hall-granite-pier')),
          routeClear: blockedRoute.length === 0,
          blockedRoute,
        };
      });
      check(
        'R8.35: ガーデンホールのガラスロビーと花崗岩の門柱に当たり判定があり、既存の順路を塞いでいない',
        r835.lobbyWall && r835.pier && r835.routeClear,
        `lobbyWall=${r835.lobbyWall} pier=${r835.pier} routeClear=${r835.routeClear} blocked=${JSON.stringify(r835.blockedRoute)}`,
      );
    }

    // R8.37: シャトー広場のカフェテラス（机・植栽枡の当たり判定）と既存の順路
    {
      const r837 = await page.evaluate(() => {
        const p = (x, z) => window.__ew.probeCollision(x, z);
        const table = p(507.7, 566.0);
        const planter = p(518.05, 570.2);
        const routePts = [[523, 556], [516, 567], [506, 576], [482, 584], [495, 598], [486, 612], [455, 635], [450, 573], [462, 575], [529, 470], [531, 432], [530, 448], [421.4, 544.4], [435.7, 558.7]];
        const blockedRoute = routePts.filter(([x, z]) => p(x, z).res.hit);
        return {
          table: table.res.hit && table.near.some((n) => n.includes('cafe-terrace-table')),
          planter: planter.res.hit && planter.near.some((n) => n.includes('cafe-terrace-planter')),
          routeClear: blockedRoute.length === 0,
          blockedRoute,
        };
      });
      check(
        'R8.37: カフェテラスの机と植栽枡に当たり判定があり、シャトー広場の既存の順路を塞いでいない',
        r837.table && r837.planter && r837.routeClear,
        `table=${r837.table} planter=${r837.planter} routeClear=${r837.routeClear} blocked=${JSON.stringify(r837.blockedRoute)}`,
      );
    }

    // R8.38: ロビー入口ガラス扉・内側ロッジア・南西アーケードの通り抜け・東コーナー入口・搬入口・G-02円形植栽枡
    {
      const r838 = await page.evaluate(() => {
        const p = (x, z) => window.__ew.probeCollision(x, z);
        const has = (r, tag) => r.res.hit && r.near.some((n) => n.includes(tag));
        // ロビー北西の間口 A=(350.5,532) -> B=(360,522)
        const A = { x: 350.5, z: 532.0 };
        const B = { x: 360.0, z: 522.0 };
        const L = Math.hypot(B.x - A.x, B.z - A.z);
        const tx = (B.x - A.x) / L;
        const tz = (B.z - A.z) / L;
        const mp = (s) => [A.x + tx * s, A.z + tz * s];
        const bay = L / 4;
        const glassClosed = p(...mp(0.5 * bay));
        const openBay1 = p(...mp(1.5 * bay));
        const openBay2 = p(...mp(3.5 * bay));
        let lobbyRouteBlocked = 0;
        for (const [a, b] of [[[352, 526], [362, 535]], [[362, 535], [356, 514]]]) {
          for (let t = 0; t <= 1; t += 0.05) {
            const x = a[0] + (b[0] - a[0]) * t;
            const z = a[1] + (b[1] - a[1]) * t;
            if (p(x, z).res.hit) lobbyRouteBlocked++;
          }
        }
        const directory = p(358.0, 542.4);
        const innerCol = p(356.89, 532.82);
        // 南西アーケード: 内壁 北西(338.5,573.4) -> 南東(388.57,622.79)
        const swA = { x: 338.5, z: 573.4 };
        const swB = { x: 388.57, z: 622.79 };
        const sdx = swB.x - swA.x;
        const sdz = swB.z - swA.z;
        const sLen = Math.hypot(sdx, sdz);
        const stx = sdx / sLen;
        const stz = sdz / sLen;
        const sox = -stz;
        const soz = stx;
        const swp = (s, out) => [swA.x + stx * s + sox * out, swA.z + stz * s + soz * out];
        const swHits = [];
        for (let s = 2; s <= 68; s += 2) {
          const [x, z] = swp(s, 2.25);
          if (p(x, z).res.hit) swHits.push(s);
        }
        const swApproach = p(...swp(1, 5.6));
        const swExit = p(...swp(66, 5.0));
        const swInnerWall = p(...swp(35, 0));
        const swOldColumn = p(354.7, 596.94);
        const swBench = p(...swp(47, 0.55));
        // 北東面: (367.8,514.2) -> (432.6,578.3)
        const neA = { x: 367.8, z: 514.2 };
        const neB = { x: 432.6, z: 578.3 };
        const ndx = neB.x - neA.x;
        const ndz = neB.z - neA.z;
        const nLen = Math.hypot(ndx, ndz);
        const ntx = ndx / nLen;
        const ntz = ndz / nLen;
        const nox = ntz;
        const noz = -ntx;
        const nep = (s, out) => [neA.x + ntx * s + nox * out, neA.z + ntz * s + noz * out];
        const eastArcCol = p(...nep(62.6, 4.65));
        const eastCornerCol = p(...nep(88.7, 1.15));
        const eastDoor = p(...nep(76.5, 0.05));
        const eastApproach = p(...nep(76.5, 2.0));
        // 南東面: (443.1,609.7) -> (394.5,656.0)
        const seA = { x: 443.1, z: 609.7 };
        const seB = { x: 394.5, z: 656.0 };
        const edx = seB.x - seA.x;
        const edz = seB.z - seA.z;
        const eLen = Math.hypot(edx, edz);
        const etx = edx / eLen;
        const etz = edz / eLen;
        const eox = etz;
        const eoz = -etx;
        const sep = (s, out) => [seA.x + etx * s + eox * out, seA.z + etz * s + eoz * out];
        const loadCol1 = p(...sep(50.5 - 2.9, 2.05));
        const loadCol2 = p(...sep(50.5 + 2.9, 2.05));
        const loadShutter = p(...sep(50.5, 0.1));
        // G-02 円形植栽枡とベンチ（植栽枡は円周の壁なので縁で判定。南側はR8.42で(396.0,672.0)へ移設）
        const planterA = p(324.6 + 2.1, 590.6);
        const planterB = p(396.0 + 1.75, 672.0);
        const planterBench = p(329.2, 592.4);
        const routePts = [
          [352, 526], [362, 535], [356, 514], [333, 596], [342, 594], [350, 594.5],
          [398, 658], [420, 641], [420, 650], [392, 663], [421.4, 544.4], [435.7, 558.7], [450, 573], [462, 575],
          [330, 588], [390, 664],
        ];
        const blockedRoute = routePts.filter(([x, z]) => p(x, z).res.hit);
        return {
          glassClosed: has(glassClosed, 'tower-lobby-glass-front'),
          openBays: !openBay1.res.hit && !openBay2.res.hit,
          lobbyRouteBlocked,
          directory: has(directory, 'lobby-directory'),
          innerCol: has(innerCol, 'lobby-inner-column'),
          swClear: swHits.length === 0 && !swApproach.res.hit && !swExit.res.hit,
          swHits,
          swInnerWall: has(swInnerWall, 'tower-podium'),
          swOldColumn: has(swOldColumn, 'tower-outer-colonnade-column'),
          swBench: has(swBench, 'tower-arcade-bench'),
          eastArcCol: has(eastArcCol, 'tower-east-arcade-column'),
          eastCornerCol: has(eastCornerCol, 'tower-east-entry-column'),
          eastDoor: has(eastDoor, 'tower-podium'),
          eastApproachClear: !eastApproach.res.hit,
          loadCols: has(loadCol1, 'tower-loading-column') && has(loadCol2, 'tower-loading-column'),
          loadShutter: has(loadShutter, 'tower-podium'),
          planterA: has(planterA, 'tower-approach-planter'),
          planterB: has(planterB, 'tower-approach-planter'),
          planterBench: has(planterBench, 'tower-approach-bench'),
          routeClear: blockedRoute.length === 0,
          blockedRoute,
        };
      });
      check(
        'R8.38: ロビー入口に暗色枠のガラス扉と2つの開放開口があり、ロビー動線・案内板・内側柱列が成立する',
        r838.glassClosed && r838.openBays && r838.lobbyRouteBlocked === 0 && r838.directory && r838.innerCol,
        `glass=${r838.glassClosed} open=${r838.openBays} routeBlocked=${r838.lobbyRouteBlocked} directory=${r838.directory} innerCol=${r838.innerCol}`,
      );
      check(
        'R8.38: 南西アーケードが西〜南で通り抜け可能（中央線クリア）で、既存柱・内壁・ベンチに当たり判定がある',
        r838.swClear && r838.swInnerWall && r838.swOldColumn && r838.swBench,
        `clear=${r838.swClear} hits=${JSON.stringify(r838.swHits)} innerWall=${r838.swInnerWall} oldCol=${r838.swOldColumn} bench=${r838.swBench}`,
      );
      check(
        'R8.38: 東コーナーのタワー入口・柱廊と南東の搬入口に当たり判定があり、入口前と既存順路を塞いでいない',
        r838.eastArcCol && r838.eastCornerCol && r838.eastDoor && r838.eastApproachClear && r838.loadCols && r838.loadShutter && r838.routeClear,
        `eastArcCol=${r838.eastArcCol} cornerCol=${r838.eastCornerCol} door=${r838.eastDoor} approach=${r838.eastApproachClear} loadCols=${r838.loadCols} shutter=${r838.loadShutter} routeClear=${r838.routeClear} blocked=${JSON.stringify(r838.blockedRoute)}`,
      );
      check(
        'R8.38: G-02の円形レンガ植栽枡2基とベンチに当たり判定があり、既存の順路を塞いでいない',
        r838.planterA && r838.planterB && r838.planterBench && r838.routeClear,
        `planterA=${r838.planterA} planterB=${r838.planterB} bench=${r838.planterBench} routeClear=${r838.routeClear}`,
      );
    }

    // R8.39: センター広場南東端の両サイド階段・踊り場・多層アーケード・スカイライト（E-03/E-05）
    {
      const r839 = await page.evaluate(() => {
        const p = (x, z) => window.__ew.probeCollision(x, z);
        const has = (r, tag) => r.res.hit && r.near.some((n) => n.includes(tag));
        const CX = 405.5;
        const CZ = 528.8;
        const AX = 0.7076568445549292;
        const AZ = 0.7065562895867256;
        const NX = -AZ;
        const NZ = AX;
        const pp = (s, l) => p(CX + AX * s + NX * l, CZ + AZ * s + NZ * l);
        const neWall = pp(19.5, -12.2);
        const swWall = pp(20.5, 6.2);
        const neCol = pp(21.93, -11.7);
        const swCol = pp(21.93, 6.7);
        const nePost = pp(19.49, -12.03);
        const neGlobe = pp(21.87, -11.25);
        const restSteps = pp(15.1, -14.9);
        const blocked = [];
        for (let t = 0; t <= 1; t += 0.04) {
          const x = 409 + (421.4 - 409) * t;
          const z = 548 + (544.4 - 548) * t;
          if (p(x, z).res.hit) blocked.push([+x.toFixed(2), +z.toFixed(2)]);
        }
        return {
          neWall: has(neWall, 'court-se-terrace'),
          swWall: has(swWall, 'court-se-terrace-sw'),
          neCol: has(neCol, 'court-se-arcade-column'),
          swCol: has(swCol, 'court-se-arcade-column'),
          nePost: has(nePost, 'court-se-skylight-post'),
          neGlobe: has(neGlobe, 'court-se-globe-small'),
          restSteps: has(restSteps, 'court-rest-steps'),
          routeClear: blocked.length === 0,
          blocked,
        };
      });
      // 階段と踊り場の高さ（floorHeightAt）を実測してから、元のロビー位置へ戻す
      await page.evaluate(() => window.__ew.teleport(426.33, 536.95, 0, 0)); // NE 階段の中腹
      await sleep(120);
      const neFloor = (await page.evaluate(() => window.__ew.getSnapshot())).floorY;
      await page.evaluate(() => window.__ew.teleport(427.25, 537.87, 0, 0)); // NE 階段の踊り場
      await sleep(120);
      const neLanding = (await page.evaluate(() => window.__ew.getSnapshot())).floorY;
      await page.evaluate(() => window.__ew.teleport(413.93, 550.08, 0, 0)); // SW 階段の中腹
      await sleep(120);
      const swFloor = (await page.evaluate(() => window.__ew.getSnapshot())).floorY;
      await page.evaluate(() => window.__ew.teleport(362, 535, 135, 0));
      await sleep(120);
      check(
        'R8.39: 南東端の両サイド階段（NE・SW）に手すり壁・柱・球灯の当たり判定があり、既存スロープを塞がず実際に上れる',
        r839.neWall && r839.swWall && r839.neCol && r839.swCol && r839.nePost && r839.neGlobe && r839.restSteps && r839.routeClear && neFloor > 11.0 && neLanding > 11.6 && swFloor > 10.8,
        `neWall=${r839.neWall} swWall=${r839.swWall} col=${r839.neCol}/${r839.swCol} post=${r839.nePost} globe=${r839.neGlobe} rest=${r839.restSteps} routeClear=${r839.routeClear} neFloor=${neFloor.toFixed(2)} neLanding=${neLanding.toFixed(2)} swFloor=${swFloor.toFixed(2)} blocked=${JSON.stringify(r839.blocked)}`,
      );
    }

    // R8.40: テラス弐番館の北側エントランス（F-12）とガーデンホールの駐車・搬入アンダークロフト（F-07）
    {
      const r840 = await page.evaluate(() => {
        const p = (x, z) => window.__ew.probeCollision(x, z);
        const has = (r, tag) => r.res.hit && r.near.some((n) => n.includes(tag));
        // F-12（テラス弐番館 北面 z=509.6・x 468.8〜490.2）
        const colL = p(474.7, 508.98);
        const colR = p(484.3, 508.98);
        const planterL = p(473.0, 506.95);
        const planterR = p(485.1, 507.05);
        const lamp = p(468.3, 505.4);
        const corridor = p(478, 504);
        const door = p(479.5, 508.9);
        // F-07（ガーデンホール正面の東端 d=0.9〜12.9・深さ5.3m）
        const pa = { x: 437.0, z: 615.5 };
        const pb = { x: 403.0, z: 648.0 };
        const l = Math.hypot(pb.x - pa.x, pb.z - pa.z);
        const tx = (pb.x - pa.x) / l;
        const tz = (pb.z - pa.z) / l;
        const nl = Math.hypot(0.72, 0.69);
        const nx = 0.72 / nl;
        const nz = 0.69 / nl;
        const at = (d, out) => p(pa.x + tx * d + nx * out, pa.z + tz * d + nz * out);
        const colF1 = at(1.9, 4.8);
        const colF2 = at(6.9, 4.8);
        const colF3 = at(11.9, 4.8);
        const colB = at(10.0, 0.98);
        const van = at(8.7, 2.8);
        const cone = at(2.5, 4.2);
        const wall = at(6.9, 0.5);
        const bayInside = at(4.6, 3.6);
        const routePts = [[432, 638], [420, 641], [420, 650], [398, 658], [455, 635], [450, 573], [462, 575]];
        const blockedRoute = routePts.filter(([x, z]) => p(x, z).res.hit);
        return {
          colL: has(colL, 'terrace2-north-column'),
          colR: has(colR, 'terrace2-north-column'),
          planterL: has(planterL, 'terrace2-north-planter'),
          planterR: has(planterR, 'terrace2-north-planter'),
          lamp: has(lamp, 'terrace2-north-lamp'),
          corridorFree: !corridor.res.hit,
          doorClear: !door.res.hit,
          colF: has(colF1, 'garden-hall-parking-column') && has(colF2, 'garden-hall-parking-column') && has(colF3, 'garden-hall-parking-column'),
          colB: has(colB, 'garden-hall-parking-column'),
          van: has(van, 'garden-hall-van'),
          cone: has(cone, 'garden-hall-cone'),
          wall: has(wall, 'garden-hall-parking-wall'),
          bayInsideFree: !bayInside.res.hit,
          routeClear: blockedRoute.length === 0,
          blockedRoute,
        };
      });
      check(
        'R8.40: テラス弐番館の北側エントランスに角柱・レンガ花壇・球灯の当たり判定があり、前の通路と扉前を塞いでいない',
        r840.colL && r840.colR && r840.planterL && r840.planterR && r840.lamp && r840.corridorFree && r840.doorClear,
        `cols=${r840.colL}/${r840.colR} planters=${r840.planterL}/${r840.planterR} lamp=${r840.lamp} corridorFree=${r840.corridorFree} doorClear=${r840.doorClear}`,
      );
      check(
        'R8.40: ガーデンホールの駐車・搬入アンダークロフトに角柱・壁・バン・コーンの当たり判定があり、中の空きと既存順路を塞いでいない',
        r840.colF && r840.colB && r840.van && r840.cone && r840.wall && r840.bayInsideFree && r840.routeClear,
        `colF=${r840.colF} colB=${r840.colB} van=${r840.van} cone=${r840.cone} wall=${r840.wall} insideFree=${r840.bayInsideFree} routeClear=${r840.routeClear} blocked=${JSON.stringify(r840.blockedRoute)}`,
      );
    }

    // R8.42: BRICK END 南西の赤レンガのアーチ門・路地・段状植栽台・屋外階段（F-10）と写真美術館の控えめな入口・前庭（F-09）
    {
      const r842 = await page.evaluate(() => {
        const p = (x, z) => window.__ew.probeCollision(x, z);
        const has = (r, tag) => r.res.hit && r.near.some((n) => n.includes(tag));
        // BRICK END 南西面 (335.0,607.0)→(349.5,619.0)
        const fa = { x: 335.0, z: 607.0 };
        const fb = { x: 349.5, z: 619.0 };
        const l = Math.hypot(fb.x - fa.x, fb.z - fa.z);
        const tx = (fb.x - fa.x) / l;
        const tz = (fb.z - fa.z) / l;
        const nx = -tz;
        const nz = tx;
        const ba = (d, out) => p(fa.x + tx * d + nx * out, fa.z + tz * d + nz * out);
        const pierL = ba(7.55, 0.36);
        const pierR = ba(11.25, 0.36);
        const planterWall = ba(3.86, 2.36);
        const stairsWall = ba(14.75, 2.36);
        const gate = ba(9.4, 1.0);
        const brickRoute = [[333, 596], [342, 590], [332, 582], [332, 612], [343, 630]];
        const brickBlocked = brickRoute.filter(([x, z]) => p(x, z).res.hit);
        // 写真美術館のヴェスティビュール前（(386,656)・法線(0.91,-0.41)）と前庭・順路
        const vest = p(387.7, 655.2);
        const approach = p(390.0, 654.2);
        const oldPlanterSpot = p(390.0, 656.5);
        const forecourt = p(389.5, 656.5);
        const museumRoute = [[398, 658], [392, 663], [382, 676], [420, 650]];
        const museumBlocked = museumRoute.filter(([x, z]) => p(x, z).res.hit);
        return {
          pierL: has(pierL, 'brick-end-alley-pier'),
          pierR: has(pierR, 'brick-end-alley-pier'),
          planterWall: has(planterWall, 'brick-end-stepped-planter'),
          stairsWall: has(stairsWall, 'brick-end-outside-steps'),
          gateClear: !gate.res.hit,
          brickRouteClear: brickBlocked.length === 0,
          brickBlocked,
          vest: has(vest, 'museum-vestibule'),
          approachClear: !approach.res.hit && !oldPlanterSpot.res.hit && !forecourt.res.hit,
          museumRouteClear: museumBlocked.length === 0,
          museumBlocked,
        };
      });
      check(
        'R8.42: BRICK END 南西のアーチ門の柱・段状植栽台・屋外階段に当たり判定があり、路地入口と既存順路を塞いでいない',
        r842.pierL && r842.pierR && r842.planterWall && r842.stairsWall && r842.gateClear && r842.brickRouteClear,
        `piers=${r842.pierL}/${r842.pierR} planter=${r842.planterWall} stairs=${r842.stairsWall} gateClear=${r842.gateClear} routeClear=${r842.brickRouteClear} blocked=${JSON.stringify(r842.brickBlocked)}`,
      );
      check(
        'R8.42: 写真美術館の入口前庭とアプローチが空き、ヴェスティビュールの当たり判定と既存順路が維持されている',
        r842.vest && r842.approachClear && r842.museumRouteClear,
        `vest=${r842.vest} approachClear=${r842.approachClear} routeClear=${r842.museumRouteClear} blocked=${JSON.stringify(r842.museumBlocked)}`,
      );
    }

    // R8.43: サッポロ広場の東〜北側境界の生け垣・高木の列（C-05）と背景ビル群の多様化（X-06）
    {
      const r843 = await page.evaluate(() => {
        const p = (x, z) => window.__ew.probeCollision(x, z);
        const pts = [[529, 495], [529, 470], [530, 448], [531, 432], [524, 416], [499, 411], [465, 414], [430, 420], [533, 405], [541, 455]];
        const blocked = pts.filter(([x, z]) => p(x, z).res.hit);
        return { blocked, routeClear: blocked.length === 0 };
      });
      check(
        'R8.43: サッポロ広場の東〜北側境界に追加した生け垣・高木の列が既存の広場動線を塞いでいない',
        r843.routeClear,
        `routeClear=${r843.routeClear} blocked=${JSON.stringify(r843.blocked)}`,
      );
    }

    // R8.44: サッポロ広場の曲線帯・低い花壇・ベンチ（C-03）、本社北西入口の半円キャノピー・ガラス開口・植栽帯・車止め（C-04）、B1中庭の大木プランター・ベンチ追加（E-04）、タワー高層部のディテール（G-06）
    {
      const r844 = await page.evaluate(() => {
        const p = (x, z) => window.__ew.probeCollision(x, z);
        const has = (r, tag) => r.res.hit && r.near.some((n) => n.includes(tag));
        // C-03
        const bed1 = p(478.0, 402.5);
        const bed2 = p(504.5, 401.3);
        const bed3 = p(535.0, 459.0);
        const bench1 = p(487.0, 421.5);
        const bench2 = p(520.8, 431.0);
        const c03Route = [[430, 420], [465, 414], [499, 411], [524, 416], [531, 432], [530, 448], [529, 470], [529, 495], [533, 405], [541, 455]];
        const c03Blocked = c03Route.filter(([x, z]) => p(x, z).res.hit);
        // C-04（本社北西面 p0→p1）
        const hp0 = { x: 442.2, z: 442.3 };
        const hp1 = { x: 458.6, z: 426.3 };
        const hl = Math.hypot(hp1.x - hp0.x, hp1.z - hp0.z);
        const htx = (hp1.x - hp0.x) / hl;
        const htz = (hp1.z - hp0.z) / hl;
        const hnx = htz;
        const hnz = -htx;
        const hqAt = (d, out) => p(hp0.x + htx * d + hnx * out, hp0.z + htz * d + hnz * out);
        const pierL = hqAt(7.15, 0.45);
        const pierR = hqAt(14.85, 0.45);
        const planterEdge = hqAt(5.9, 1.45);
        const bC = { x: hp0.x + htx * 11 + hnx * 0.05, z: hp0.z + htz * 11 + hnz * 0.05 };
        const bollardProbes = [-48, -16, 16, 48].map((deg) => {
          const ph = (deg * Math.PI) / 180;
          return p(bC.x + hnx * 5.1 * Math.cos(ph) + htx * 5.1 * Math.sin(ph), bC.z + hnz * 5.1 * Math.cos(ph) + htz * 5.1 * Math.sin(ph));
        });
        const doorApproach = hqAt(11.0, 2.0);
        const c04Route = [[430, 420], [465, 414], [499, 411]];
        const c04Blocked = c04Route.filter(([x, z]) => p(x, z).res.hit);
        // E-04（B1 中庭の追加プランターとベンチ）
        const plNe = p(410.87, 519.46);
        const plSw = p(394.47, 530.22);
        const bnNe = p(409.31, 517.34);
        const bnSw = p(397.0, 530.8);
        const e04Route = [[392, 515.3], [396, 521], [399, 529], [401, 538], [409, 548], [421.4, 544.4]];
        const e04Blocked = e04Route.filter(([x, z]) => p(x, z).res.hit);
        return {
          beds: [bed1, bed2, bed3].every((r) => has(r, 'sapporo-garden-bed')),
          benches: has(bench1, 'sapporo-plaza-bench') && has(bench2, 'sapporo-plaza-bench'),
          c03Clear: c03Blocked.length === 0,
          c03Blocked,
          piers: has(pierL, 'sapporo-hq-entrance-pier') && has(pierR, 'sapporo-hq-entrance-pier'),
          planter: has(planterEdge, 'sapporo-hq-planter'),
          bollards: bollardProbes.every((r) => has(r, 'sapporo-hq-bollard')),
          doorClear: !doorApproach.res.hit,
          c04Clear: c04Blocked.length === 0,
          c04Blocked,
          planters: has(plNe, 'court-courtyard-planter') && has(plSw, 'court-courtyard-planter'),
          benchesE04: has(bnNe, 'court-courtyard-bench') && has(bnSw, 'court-courtyard-bench'),
          e04Clear: e04Blocked.length === 0,
          e04Blocked,
        };
      });
      check(
        'R8.44: サッポロ広場の曲線帯に沿う低い花壇3基とベンチ2台に当たり判定があり、既存の広場動線を塞いでいない',
        r844.beds && r844.benches && r844.c03Clear,
        `beds=${r844.beds} benches=${r844.benches} routeClear=${r844.c03Clear} blocked=${JSON.stringify(r844.c03Blocked)}`,
      );
      check(
        'R8.44: 本社北西入口の柱・植栽帯・車止めに当たり判定があり、入口前と既存順路を塞いでいない',
        r844.piers && r844.planter && r844.bollards && r844.doorClear && r844.c04Clear,
        `piers=${r844.piers} planter=${r844.planter} bollards=${r844.bollards} doorClear=${r844.doorClear} routeClear=${r844.c04Clear} blocked=${JSON.stringify(r844.c04Blocked)}`,
      );
      check(
        'R8.44: B1中庭の追加した大木プランター2基とベンチに当たり判定があり、既存の順路を塞いでいない',
        r844.planters && r844.benchesE04 && r844.e04Clear,
        `planters=${r844.planters} benches=${r844.benchesE04} routeClear=${r844.e04Clear} blocked=${JSON.stringify(r844.e04Blocked)}`,
      );
    }

    // R8.45: 時計広場の西〜南縁の低い花壇壁・生け垣・案内柱・ベンチ（B-03）、坂道の敷石の大きな幾何学模様（D-01）、
    // 坂道両サイドの大径植栽枡・草花・常緑樹・カフェテラス・ベンチ追加（D-02）
    {
      const r845 = await page.evaluate(() => {
        const p = (x, z) => window.__ew.probeCollision(x, z);
        const has = (r, tag) => r.res.hit && r.near.some((n) => n.includes(tag));
        // B-03: ブルーノート西面の花壇壁・南縁の花壇壁・案内柱・ベンチ2台
        const wallBn = has(p(309.54, 517.77), 'clock-edge-planter');
        const wallSouth = has(p(318.8, 555.25), 'clock-edge-planter');
        const pillar = has(p(315.35, 551.35), 'clock-edge-guide-pillar');
        const benchSouth = has(p(318.75, 552.35), 'clock-edge-bench');
        const benchWest = has(p(308.8, 516.0), 'clock-edge-bench');
        const clockRoute = [[298, 500.5], [303, 512], [301, 522], [305, 535], [308, 542], [310, 548], [312, 555], [322, 568], [326, 548], [338, 540], [351.5, 487.8]];
        const clockBlocked = clockRoute.filter(([x, z]) => p(x, z).res.hit);
        // D-02: 入口付近の丸型大径植栽枡2基、既存の並木の大径六角形植栽枡（中心と縁）、
        // カフェテラス4組、下り口付近の追加ベンチ2台
        const roundA = has(p(356.95, 487.01), 'slope-tree');
        const roundB = has(p(363.71, 480.25), 'slope-tree');
        const hexCenter = has(p(359.48, 489.85), 'slope-tree');
        const hexEdge = has(p(358.45, 489.85), 'slope-tree');
        const cafe = [[363.12, 492.43], [369.13, 486.42], [371.26, 500.57], [377.27, 494.56]].every(([x, z]) => has(p(x, z), 'slope-cafe-set'));
        const lowerBenches = has(p(385.54, 516.69), 'slope-bench') && has(p(393.39, 508.84), 'slope-bench');
        const slopeRoute = [[359.2, 482.5], [361.6, 484.9], [365.5, 488.8], [372.0, 495.3], [377.0, 500.3], [382.0, 505.3], [386.5, 509.8], [390.5, 513.8]];
        const slopeBlocked = slopeRoute.filter(([x, z]) => p(x, z).res.hit);
        return {
          wallBn,
          wallSouth,
          pillar,
          benchSouth,
          benchWest,
          clockClear: clockBlocked.length === 0,
          clockBlocked,
          roundA,
          roundB,
          hexCenter,
          hexEdge,
          cafe,
          lowerBenches,
          slopeClear: slopeBlocked.length === 0,
          slopeBlocked,
        };
      });
      check(
        'R8.45: 時計広場の西〜南縁の低い花壇壁・案内柱・ベンチに当たり判定があり、プロムナードと既存順路を塞いでいない',
        r845.wallBn && r845.wallSouth && r845.pillar && r845.benchSouth && r845.benchWest && r845.clockClear,
        `walls=${r845.wallBn}/${r845.wallSouth} pillar=${r845.pillar} benches=${r845.benchSouth}/${r845.benchWest} routeClear=${r845.clockClear} blocked=${JSON.stringify(r845.clockBlocked)}`,
      );
      check(
        'R8.45: 坂道の大径六角形・円形植栽枡、カフェテラス、追加ベンチに当たり判定があり、中央の歩行動線を塞いでいない',
        r845.roundA && r845.roundB && r845.hexCenter && r845.hexEdge && r845.cafe && r845.lowerBenches && r845.slopeClear,
        `round=${r845.roundA}/${r845.roundB} hex=${r845.hexCenter}/${r845.hexEdge} cafe=${r845.cafe} benches=${r845.lowerBenches} routeClear=${r845.slopeClear} blocked=${JSON.stringify(r845.slopeBlocked)}`,
      );
    }

    // R8.46: 北入口の赤レンガ広場・石帯・石の車止め・案内板・低い植栽枡（A-02）、
    // 西プロムナードの大径円形レンガ植栽枡・樹木・草花・ベンチ（A-04）、
    // グラススクエア南西角の店舗入口ポーチ・暗いガラス・テラス・花壇・カフェテーブル（A-05）
    {
      const r846 = await page.evaluate(() => {
        const p = (x, z) => window.__ew.probeCollision(x, z);
        const has = (r, tag) => r.res.hit && r.near.some((n) => n.includes(tag));
        // A-02
        const bollards = [[274.2, 467.0], [282.4, 463.2], [286.7, 469.6], [291.2, 469.7]].map(([x, z]) => has(p(x, z), 'north-entry-bollard'));
        const map = has(p(290.7, 472.2), 'north-entry-map');
        const northPlanters = [[288.2, 463.4], [288.9, 469.5]].map(([x, z]) => has(p(x, z), 'north-entry-planter'));
        const northRoute = [[281.5, 466], [282.5, 478], [287.5, 497.5], [298, 500.5], [300, 464]];
        const northBlocked = northRoute.filter(([x, z]) => p(x, z).res.hit);
        // A-04
        const planters = [[288.19, 503.92], [296.55, 523.84], [303.56, 544.69], [310.44, 565.65], [317.82, 586.37]].map(([x, z]) => has(p(x, z), 'promenade-round-planter'));
        const promBenches = [[289.9, 506.89], [298.21, 527.08], [305.17, 547.95]].map(([x, z]) => has(p(x, z), 'promenade-bench'));
        const promRoute = [[282.5, 478], [287.5, 497.5], [298, 500.5], [301, 522], [305, 535], [310, 548], [312, 555]];
        const promBlocked = promRoute.filter(([x, z]) => p(x, z).res.hit);
        // A-05
        const columns = [[316.3, 544.4], [316.3, 546.2], [320.6, 548.5]].map(([x, z]) => has(p(x, z), 'glass-square-portico-column'));
        const table = has(p(319.6, 547.2), 'glass-square-terrace-table');
        const terraceBeds = [[315.85, 548.1], [317.9, 548.95]].map(([x, z]) => has(p(x, z), 'glass-square-terrace-planter'));
        const terraceRoute = [[301, 522], [306, 536], [310, 548], [312, 555], [322, 568], [326, 548], [338, 540], [351.5, 487.8]];
        const terraceBlocked = terraceRoute.filter(([x, z]) => p(x, z).res.hit);
        return {
          bollards,
          map,
          northPlanters,
          northClear: northBlocked.length === 0,
          northBlocked,
          planters,
          promBenches,
          promClear: promBlocked.length === 0,
          promBlocked,
          columns,
          table,
          terraceBeds,
          terraceClear: terraceBlocked.length === 0,
          terraceBlocked,
        };
      });
      check(
        'R8.46: 北入口の石の車止め・案内板・低い植栽枡に当たり判定があり、北入口〜プロムナードの既存順路を塞いでいない',
        r846.bollards.every(Boolean) && r846.map && r846.northPlanters.every(Boolean) && r846.northClear,
        `bollards=${r846.bollards.join(',')} map=${r846.map} planters=${r846.northPlanters.join(',')} routeClear=${r846.northClear} blocked=${JSON.stringify(r846.northBlocked)}`,
      );
      check(
        'R8.46: 西プロムナードの大径円形レンガ植栽枡5基とベンチ3台に当たり判定があり、プロムナードの歩行帯を塞いでいない',
        r846.planters.every(Boolean) && r846.promBenches.every(Boolean) && r846.promClear,
        `planters=${r846.planters.join(',')} benches=${r846.promBenches.join(',')} routeClear=${r846.promClear} blocked=${JSON.stringify(r846.promBlocked)}`,
      );
      check(
        'R8.46: グラススクエア南西角の入口ポーチ柱・カフェテーブル・花壇に当たり判定があり、プロムナードと既存順路を塞いでいない',
        r846.columns.every(Boolean) && r846.table && r846.terraceBeds.every(Boolean) && r846.terraceClear,
        `columns=${r846.columns.join(',')} table=${r846.table} beds=${r846.terraceBeds.join(',')} routeClear=${r846.terraceClear} blocked=${JSON.stringify(r846.terraceBlocked)}`,
      );
    }

    // R8.48: OSMの噴水（X-04）と小さな神社（X-04/X-05）の追加に伴う当たり判定と既存順路の確認
    {
      const r848 = await page.evaluate(() => {
        const p = (x, z) => window.__ew.probeCollision(x, z);
        const has = (r, tag) => r.res.hit && r.near.some((n) => n.includes(tag));
        const fountain = has(p(520.5, 548.7), 'garden-fountain');
        const shrineHall = has(p(523.75, 482.45), 'shrine-hall');
        const torii = has(p(527.45, 481.2), 'shrine-torii-post') && has(p(527.45, 483.6), 'shrine-torii-post');
        const shrineRoute = [[529, 470], [529, 480], [529, 486], [529, 495], [529, 540], [523, 556], [516, 567]];
        const shrineBlocked = shrineRoute.filter(([x, z]) => p(x, z).res.hit);
        const fountainRoute = [[529, 540], [526, 548], [523, 556], [516, 567], [506, 576]];
        const fountainBlocked = fountainRoute.filter(([x, z]) => p(x, z).res.hit);
        return { fountain, shrineHall, torii, shrineBlocked, fountainBlocked };
      });
      check(
        'R8.48: 小さな神社の社殿・鳥居に当たり判定があり、プラタナス通り側の既存順路（7点）を塞いでいない',
        r848.shrineHall && r848.torii && r848.shrineBlocked.length === 0,
        `hall=${r848.shrineHall} torii=${r848.torii} blocked=${JSON.stringify(r848.shrineBlocked)}`,
      );
      check(
        'R8.48: 円形噴水に当たり判定があり、テラス弐番館東側の既存順路（5点）を塞いでいない',
        r848.fountain && r848.fountainBlocked.length === 0,
        `fountain=${r848.fountain} blocked=${JSON.stringify(r848.fountainBlocked)}`,
      );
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
      check('「最初から歩く」で坂道の下側のスタート地点に戻り音が再開する', Math.abs(restarted.snap.x - 388.5) < 1.5 && Math.abs(restarted.snap.z - 511.8) < 1.5 && restarted.snap.zone === 'D' && restarted.lv.masterRms > 0.0005, `pos=(${restarted.snap.x.toFixed(1)}, ${restarted.snap.z.toFixed(1)}) rms=${restarted.lv.masterRms.toFixed(4)}`);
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

    // 音楽モード（BGM プレイリスト）: 開く → 曲を選ぶ → 次/前 → 一時停止/再生 → リピート → 閉じる
    if (await page.locator('#title-screen').isVisible()) {
      await page.locator('#btn-music-open').click();
      await sleep(900);
      let mv = await page.evaluate(() => ({
        open: window.__ew.getSnapshot().musicOpen,
        lv: window.__ew.getAudioLevels(),
        visible: !document.getElementById('music-screen')?.classList.contains('hidden'),
        tracks: document.querySelectorAll('#music-list .music-track').length,
        ids: Array.from(document.querySelectorAll('#music-list .music-track')).map((el) => el.getAttribute('data-track-id')),
        nowMeta: document.getElementById('music-now-meta')?.textContent ?? '',
        firstMeta: document.querySelector('#music-list .music-track .track-meta')?.textContent ?? '',
        coreSelected: document.getElementById('music-tab-core')?.getAttribute('aria-selected'),
        allSelected: document.getElementById('music-tab-all')?.getAttribute('aria-selected'),
      }));
      check(
        'タイトルの「音楽を聴く」で音楽モードが開き、既定は「定番4曲」のプレイリスト再生になる',
        mv.open === true && mv.visible === true && mv.lv.bgmPlaybackMode === 'playlist' && mv.lv.bgmPlaylistLength === 4 && mv.tracks === 4 && mv.coreSelected === 'true' && mv.allSelected === 'false' && mv.ids.join(',') === 'joy-to-the-world,jingle-bells,silent-night,we-wish-you-a-merry-christmas',
        `open=${mv.open} mode=${mv.lv.bgmPlaybackMode} title=${mv.lv.bgmTitle} tracks=${mv.tracks} ids=${mv.ids?.join(',')}`,
      );
      check(
        '定番4曲の長さ表示が分秒形式になっている（約3分前後の曲）',
        /約\d分\d{2}秒/.test(mv.nowMeta) && mv.nowMeta.includes('全8パス') && /約\d分\d{2}秒/.test(mv.firstMeta) && mv.firstMeta.includes('約3分'),
        `nowMeta=${mv.nowMeta} firstMeta=${mv.firstMeta}`,
      );
      await page.locator('#music-tab-all').click();
      await sleep(400);
      const allTab = await page.evaluate(() => ({
        lv: window.__ew.getAudioLevels(),
        tracks: document.querySelectorAll('#music-list .music-track').length,
        coreSelected: document.getElementById('music-tab-core')?.getAttribute('aria-selected'),
        allSelected: document.getElementById('music-tab-all')?.getAttribute('aria-selected'),
      }));
      check(
        '「すべての曲（10曲）」タブに切り替えると 10 曲の一覧になり、曲順コレクションも 10 曲になる',
        allTab.tracks === 10 && allTab.lv.bgmPlaylistLength === 10 && allTab.coreSelected === 'false' && allTab.allSelected === 'true',
        `tracks=${allTab.tracks} length=${allTab.lv.bgmPlaylistLength}`,
      );
      await page.locator('.music-track[data-track-id="o-holy-night"]').click();
      await sleep(500);
      mv = await page.evaluate(() => ({ lv: window.__ew.getAudioLevels(), now: document.getElementById('music-now-title')?.textContent ?? '' }));
      check(
        '「すべての曲」から定番外の曲（オー・ホーリー・ナイト）を選ぶと即座に切り替わる',
        mv.lv.bgmPlaybackMode === 'playlist' && mv.lv.bgmTitle === 'オー・ホーリー・ナイト' && mv.now.includes('オー・ホーリー・ナイト'),
        `title=${mv.lv.bgmTitle} now=${mv.now}`,
      );
      await page.locator('#btn-music-next').click();
      await sleep(400);
      const nextTitle = await page.evaluate(() => window.__ew.getAudioLevels().bgmTitle);
      await page.locator('#btn-music-prev').click();
      await sleep(400);
      const prevTitle = await page.evaluate(() => window.__ew.getAudioLevels().bgmTitle);
      check('音楽モードの次へ・前へで曲を移動できる', nextTitle === 'もろびとこぞりて' && prevTitle === 'オー・ホーリー・ナイト', `next=${nextTitle} prev=${prevTitle}`);
      await page.locator('#btn-music-toggle').click();
      await sleep(300);
      const pausedLv = await page.evaluate(() => ({ paused: window.__ew.getAudioLevels().paused, rms: window.__ew.getAudioLevels().masterRms }));
      await page.locator('#btn-music-toggle').click();
      await sleep(700);
      const resumedLv = await page.evaluate(() => ({ paused: window.__ew.getAudioLevels().paused, rms: window.__ew.getAudioLevels().masterRms }));
      check('音楽モードで一時停止・再生できる', pausedLv.paused === true && pausedLv.rms === 0 && resumedLv.paused === false && resumedLv.rms > 0.0005, `pausedRms=${pausedLv.rms.toFixed(5)} resumedRms=${resumedLv.rms.toFixed(5)}`);
      await page.locator('#music-loop').check();
      await sleep(200);
      const loopOn = await page.evaluate(() => window.__ew.getAudioLevels().bgmLoopSingle);
      await page.locator('#music-loop').uncheck();
      check('「この曲を繰り返す」を切り替えられる', loopOn === true, `loop=${loopOn}`);
      await page.locator('#btn-music-close').click();
      await sleep(550);
      const closed = await page.evaluate(() => ({ open: window.__ew.getSnapshot().musicOpen, screen: window.__ew.getSnapshot().screen, rms: window.__ew.getAudioLevels().masterRms }));
      check('音楽モードを閉じるとタイトルへ戻り音が止まる', closed.open === false && closed.screen === 'title' && closed.rms === 0 && (await page.locator('#title-screen').isVisible()), `open=${closed.open} screen=${closed.screen} rms=${closed.rms}`);
    }

    // 音楽モードの「オート散策で聴く」: プレイリスト再生のまま自動散策（Pointer Lock なし）
    if (await page.locator('#title-screen').isVisible()) {
      await page.locator('#btn-music-open').click();
      await sleep(800);
      const reopenedCore = await page.evaluate(() => ({
        tracks: document.querySelectorAll('#music-list .music-track').length,
        coreSelected: document.getElementById('music-tab-core')?.getAttribute('aria-selected'),
        length: window.__ew.getAudioLevels().bgmPlaylistLength,
      }));
      check(
        '音楽モードを開き直すと既定の「定番4曲」タブに戻る',
        reopenedCore.tracks === 4 && reopenedCore.coreSelected === 'true' && reopenedCore.length === 4,
        `tracks=${reopenedCore.tracks} length=${reopenedCore.length}`,
      );
      await page.locator('.music-track[data-track-id="silent-night"]').click();
      await sleep(400);
      await page.locator('#music-tab-all').click();
      await sleep(300);
      await page.locator('#btn-music-auto').click();
      await page.waitForFunction(() => window.__ew.getSnapshot().screen === 'playing' && window.__ew.getSnapshot().autoMode === true, null, { timeout: 15000 });
      await sleep(1400);
      const combo = await page.evaluate(() => {
        const s = window.__ew.getSnapshot();
        const lv = window.__ew.getAudioLevels();
        const mini = document.getElementById('bgm-mini');
        return { auto: s.autoMode, locked: s.pointerLocked, mode: lv.bgmPlaybackMode, title: lv.bgmTitle, length: lv.bgmPlaylistLength, x: s.x, z: s.z, zone: s.zone, miniVisible: mini ? !mini.classList.contains('hidden') : false };
      });
      const comboMoved = Math.hypot(combo.x - 388.5, combo.z - 511.8);
      check(
        '音楽モードの「オート散策で聴く」で「すべての曲」の曲順を引き継ぎ、プレイリスト再生のまま自動散策が始まる（Pointer Lock なし）',
        combo.auto === true && combo.locked === false && combo.mode === 'playlist' && combo.title === 'きよしこの夜' && combo.length === 10 && (comboMoved > 0.1 || combo.zone !== 'D'),
        `auto=${combo.auto} locked=${combo.locked} mode=${combo.mode} title=${combo.title} length=${combo.length} moved=${comboMoved.toFixed(2)}`,
      );
      check('オート散策＋プレイリスト中は HUD にミニプレイヤーが表示される', combo.miniVisible === true);
      const nextBox = await page.locator('#btn-bgm-next').boundingBox();
      if (nextBox) await page.mouse.click(nextBox.x + nextBox.width / 2, nextBox.y + nextBox.height / 2);
      await sleep(450);
      const titleAfter = await page.evaluate(() => window.__ew.getAudioLevels().bgmTitle);
      check('ミニプレイヤーの「次の曲」で曲を送れる', titleAfter !== combo.title && titleAfter.length > 0, `before=${combo.title} after=${titleAfter}`);
      await page.keyboard.press('KeyW');
      await sleep(400);
      const afterManual = await page.evaluate(() => ({ auto: window.__ew.getSnapshot().autoMode, mode: window.__ew.getAudioLevels().bgmPlaybackMode }));
      check('オート散策を手動操作で解除してもプレイリスト再生は続く', afterManual.auto === false && afterManual.mode === 'playlist', `auto=${afterManual.auto} mode=${afterManual.mode}`);
      await page.keyboard.press('Escape');
      await sleep(400);
      if (await page.locator('#pause-screen').isVisible()) {
        await page.locator('#btn-to-title').click();
        await sleep(500);
      }
    }

    // R8.50: 開始場所の選択とおまかせ（ランダム）開始
    if (await page.locator('#title-screen').isVisible()) {
      const pauseForMenu = async () => {
        for (let i = 0; i < 2 && !(await page.locator('#pause-screen').isVisible()); i++) {
          await page.keyboard.press('Escape');
          await sleep(350);
        }
      };
      const backToTitle = async () => {
        if (await page.locator('#title-screen').isVisible()) return;
        await pauseForMenu();
        if (await page.locator('#pause-screen').isVisible()) {
          await page.locator('#btn-to-title').click();
          await sleep(450);
        }
        await page.waitForFunction(() => window.__ew.getSnapshot().screen === 'title', null, { timeout: 8000 });
      };
      const clickStartButton = async (id) => {
        const box = await page.locator(id).boundingBox();
        if (!box) throw new Error(`no bounding box: ${id}`);
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await page.waitForFunction(() => window.__ew.getSnapshot().screen === 'playing', null, { timeout: 15000 });
        await sleep(350);
      };

      await page.selectOption('#start-location', 'clock-plaza');
      await sleep(150);
      const chosenHint = await page.locator('#start-hint').textContent();
      await clickStartButton('#btn-start');
      const chosenStart = await page.evaluate(() => {
        const s = window.__ew.getSnapshot();
        return { x: s.x, z: s.z, zone: s.zone, last: window.__ew.getLastStartId(), selection: window.__ew.getStartSelection() };
      });
      check(
        'R8.50: 選んだ開始場所（時計広場）から散策が始まり、選択が反映される',
        chosenStart.last === 'clock-plaza' &&
          chosenStart.selection === 'clock-plaza' &&
          Math.abs(chosenStart.x - 342.0) < 0.25 &&
          Math.abs(chosenStart.z - 484.0) < 0.25 &&
          chosenStart.zone === 'B' &&
          (chosenHint ?? '').includes('時計広場'),
        `hint=${(chosenHint ?? '').slice(0, 24)} pos=(${chosenStart.x.toFixed(1)}, ${chosenStart.z.toFixed(1)}) zone=${chosenStart.zone} last=${chosenStart.last}`,
      );

      // 終了画面の「最初から歩く」でも選んだ開始場所が使われる
      await pauseForMenu();
      if (await page.locator('#btn-end').isVisible()) await page.locator('#btn-end').click();
      await sleep(300);
      await page.waitForFunction(() => window.__ew.getSnapshot().screen === 'ended', null, { timeout: 8000 });
      await page.locator('#btn-restart').click();
      await page.waitForFunction(() => window.__ew.getSnapshot().screen === 'playing', null, { timeout: 15000 });
      await sleep(350);
      const restartSelected = await page.evaluate(() => {
        const s = window.__ew.getSnapshot();
        return { x: s.x, z: s.z, zone: s.zone, last: window.__ew.getLastStartId() };
      });
      check(
        'R8.50: 終了画面の「最初から歩く」でも選択した開始場所が反映される',
        restartSelected.last === 'clock-plaza' &&
          Math.abs(restartSelected.x - 342.0) < 0.25 &&
          Math.abs(restartSelected.z - 484.0) < 0.25 &&
          restartSelected.zone === 'B',
        `pos=(${restartSelected.x.toFixed(1)}, ${restartSelected.z.toFixed(1)}) zone=${restartSelected.zone} last=${restartSelected.last}`,
      );
      await backToTitle();

      // 「おまかせ」に切り替えて続けて開始し、候補内で直前と同じ場所を避けることを確認
      await page.locator('#btn-random-start').click();
      await sleep(150);
      const randomUi = await page.evaluate(() => {
        const select = document.getElementById('start-location');
        return {
          value: select instanceof HTMLSelectElement ? select.value : null,
          hint: document.getElementById('start-hint')?.textContent ?? '',
        };
      });
      const startRandomOnce = async () => {
        const box = await page.locator('#btn-start').boundingBox();
        if (!box) throw new Error('no bounding box: #btn-start');
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        await page.waitForFunction(() => window.__ew.getSnapshot().screen === 'playing', null, { timeout: 15000 });
        await sleep(300);
        return page.evaluate(() => {
          const s = window.__ew.getSnapshot();
          const toast = document.getElementById('toast');
          return {
            id: window.__ew.getLastStartId(),
            x: s.x,
            z: s.z,
            zone: s.zone,
            toastVisible: toast ? !toast.classList.contains('hidden') : false,
            toastText: toast?.textContent ?? '',
            ids: window.__ew.getStartLocations().map((d) => d.id),
          };
        });
      };
      const random1 = await startRandomOnce();
      await backToTitle();
      const random2 = await startRandomOnce();
      const validRandom1 = random1.id !== null && random1.ids.includes(random1.id);
      const validRandom2 = random2.id !== null && random2.ids.includes(random2.id);
      check(
        'R8.50: おまかせは15地点からランダムに選び、続けて開始すると直前と同じ場所を避ける',
        randomUi.value === 'random' &&
          randomUi.hint.includes('おまかせ') &&
          validRandom1 &&
          validRandom2 &&
          random1.id !== random2.id &&
          random1.id !== 'clock-plaza' &&
          random1.toastVisible &&
          random1.toastText.includes('おまかせ'),
        `value=${randomUi.value} first=${random1.id} second=${random2.id} toast=${random1.toastText}`,
      );
      await backToTitle();

      // 選んだ場所からオート散策を開始できる
      await page.selectOption('#start-location', 'platanus');
      await sleep(120);
      await page.evaluate(() => window.__ew.setTimeScale(3));
      const autoStartBox = await page.locator('#btn-auto-start').boundingBox();
      if (autoStartBox) await page.mouse.click(autoStartBox.x + autoStartBox.width / 2, autoStartBox.y + autoStartBox.height / 2);
      await page.waitForFunction(() => window.__ew.getSnapshot().screen === 'playing', null, { timeout: 15000 });
      await sleep(1200);
      const selectedAuto = await page.evaluate(() => {
        const s = window.__ew.getSnapshot();
        return { auto: s.autoMode, locked: s.pointerLocked, x: s.x, z: s.z, zone: s.zone, last: window.__ew.getLastStartId() };
      });
      const selectedAutoMoved = Math.hypot(selectedAuto.x - 529.0, selectedAuto.z - 540.0);
      check(
        'R8.50: 選んだ開始場所（プラタナス通り）からオート散策が始まり、自動で前進する',
        selectedAuto.auto === true &&
          selectedAuto.locked === false &&
          selectedAuto.last === 'platanus' &&
          selectedAuto.zone === 'F' &&
          selectedAutoMoved > 0.1,
        `auto=${selectedAuto.auto} locked=${selectedAuto.locked} zone=${selectedAuto.zone} last=${selectedAuto.last} moved=${selectedAutoMoved.toFixed(2)}`,
      );
      await page.keyboard.press('KeyW');
      await sleep(250);
      await backToTitle();
      await page.evaluate(() => window.__ew.setTimeScale(1));
      await page.selectOption('#start-location', 'slope-bottom');
      await sleep(150);
    }

    // オート散策モード（タイトルから開始 → 自動で進む → 手動操作で解除）
    const autoVisible = await page.locator('#title-screen').isVisible();
    if (autoVisible) {
      await page.evaluate(() => window.__ew.setTimeScale(3));
      const autoBtn = await page.locator('#btn-auto-start').boundingBox();
      if (autoBtn) await page.mouse.click(autoBtn.x + autoBtn.width / 2, autoBtn.y + autoBtn.height / 2);
      await page.waitForFunction(() => window.__ew.getSnapshot().screen === 'playing', null, { timeout: 15000 });
      await sleep(1500);
      const auto1 = await page.evaluate(() => {
        const s = window.__ew.getSnapshot();
        return { autoMode: s.autoMode, pointerLocked: s.pointerLocked, x: s.x, z: s.z, zone: s.zone };
      });
      const autoMoved = Math.hypot(auto1.x - 388.5, auto1.z - 511.8);
      check(
        'オート散策ではじめるで自動散策が始まり、Pointer Lock なしで自動で前進する',
        auto1.autoMode === true && auto1.pointerLocked === false && (autoMoved > 0.15 || auto1.zone !== 'D'),
        `autoMode=${auto1.autoMode} locked=${auto1.pointerLocked} moved=${autoMoved.toFixed(2)}m zone=${auto1.zone}`,
      );
      const autoBadgeVisible = await page.locator('#auto-badge').isVisible();
      check('オート散策中は HUD に自動散策バッジが表示される', autoBadgeVisible);
      await page.keyboard.press('KeyW');
      await sleep(350);
      const auto2 = await page.evaluate(() => window.__ew.getSnapshot().autoMode);
      check('手動操作（W キー）でオート散策が解除される', auto2 === false);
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
    // R8.12: 外観改修の予算承認（2026-12-22）に合わせ、高画質上限を 650 コール／1,500,000 三角形へ引き上げた
    check('三角形が 1,500,000 以下', stats.triangles <= 1500000, `triangles=${stats.triangles}`);
    check('ドローコールが 650 以下（高画質）', stats.calls <= 650, `calls=${stats.calls}`);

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
