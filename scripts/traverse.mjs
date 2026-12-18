#!/usr/bin/env node
/**
 * 実入力踏破テスト（Playwright + ローカル静的サーバー）
 * - タイトルからクリックで開始し、実キー入力（W / Shift / Q / E）だけで
 *   1番出口 → エスカレーター → アトレ3階 → JR東口 → スカイウォーク → 屋外
 *   → 時計広場 → サッポロ広場 → 坂道のプロムナード → センター広場 → スロープ
 *   → プラタナス通り → シャトー広場 → フォアコート → タワー1階ロビー → BRICK END前
 *   まで歩き、全必須ゾーン A〜G と主なエリアを訪れたことを確認する。
 * - ヘッドレス（SwiftShader）の低フレームレート対策として、検証用の時間スケールと旋回スケールを
 *   デバッグ API で調整する（ユーザー向け UI には存在しない検証用補助）。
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
fs.mkdirSync(artifactsDir, { recursive: true });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' };

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      try {
        let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
        if (rel === '/') rel = '/index.html';
        const file = path.join(distDir, rel);
        if (!file.startsWith(distDir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
          res.writeHead(404);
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
  if (process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE && fs.existsSync(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE)) return process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
  const base = path.join(process.env.HOME ?? '', '.cache', 'ms-playwright');
  if (!fs.existsSync(base)) return undefined;
  for (const d of fs.readdirSync(base).filter((x) => x.startsWith('chromium-'))) {
    for (const sub of ['chrome-linux-arm64/chrome', 'chrome-linux/chrome']) {
      const p = path.join(base, d, sub);
      if (fs.existsSync(p)) return p;
    }
  }
  return undefined;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// スカイウォークは歩行帯（右法線方向 +2.6m）を通る
const SW = [[116, 152], [160, 230], [204, 305], [236, 378], [270, 449]];
function offsetPoint(a, b, t, lateral) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(dx, dz);
  const nx = -dz / len;
  const nz = dx / len;
  return [Math.round((a[0] + dx * t + nx * lateral) * 10) / 10, Math.round((a[1] + dz * t + nz * lateral) * 10) / 10];
}
const skywalkWaypoints = [];
for (let i = 0; i < SW.length - 1; i++) {
  for (const t of [0.14, 0.45, 0.78, 1]) {
    if (t === 1 && i < SW.length - 2) continue; // 共有頂点は重複させない
    skywalkWaypoints.push(offsetPoint(SW[i], SW[i + 1], t, 2.6));
  }
}

// [x, z, tolerance, label]
const waypoints = [
  [8, 6, 1.6, 'A:1番出口'],
  [15, 11, 1.6, 'A:エスカレーター'],
  [25, 18, 1.6, 'A:エスカレーター上'],
  [28, 20, 1.6, 'B:アトレ入口'],
  [50, 45, 1.9, 'B:アトレ通路'],
  [72, 86, 1.9, 'B:アトレ中間'],
  [95, 114, 1.9, 'C:JR東口前'],
  [108, 146, 1.7, 'C:JR東口'],
  [116, 153, 1.4, 'D:スカイウォーク入口'],
  ...skywalkWaypoints.map(([x, z], i) => [x, z, 1.9, `D:スカイウォーク${i + 1}`]),
  [270, 449, 1.5, 'D:スカイウォーク終点'],
  [275, 462, 1.5, 'D→E:終点エスカレーター'],
  [281, 472, 1.4, 'E:地上'],
  [285, 480, 1.2, 'E:くすのき通り'],
  [286, 487, 1.2, 'E:北西入口'],
  [295, 498, 1.4, 'F:入口アプローチ'],
  [302, 507, 1.3, 'F:時計広場'],
  // サッポロ広場へ（エントランスパビリオンの南側の通路を通る）
  [324, 518, 1.3, 'F:パビリオン南'],
  [340, 520, 1.3, 'F:パビリオン南東'],
  [353, 520, 1.2, 'F:サッポロ広場入口'],
  [374, 512, 1.4, 'F:サッポロ広場'],
  // 時計広場へ戻って坂道のプロムナードへ
  [356, 521, 1.3, 'F:サッポロ広場戻り'],
  [340, 520, 1.3, 'F:パビリオン南'],
  [324, 518, 1.3, 'F:時計広場南'],
  [310, 518, 1.2, 'F:時計広場'],
  [304, 526, 1.2, 'F:坂道入口'],
  [310, 532, 1.4, 'F:坂道のプロムナード'],
  [318, 540, 1.5, 'F:坂道中間'],
  [336, 551, 1.4, 'F:坂道'],
  [350, 560, 1.3, 'F:坂道終点'],
  [360, 563, 1.4, 'F:センター広場'],
  [372, 563, 1.5, 'F:センター広場'],
  [381, 564, 1.4, 'F:センター広場'],
  [395, 565, 1.5, 'F:センター広場'],
  [404, 568, 1.3, 'F:センター広場'],
  [410, 572, 1.2, 'F:スロープ入口'],
  [415, 574, 1.2, 'F:スロープ'],
  [425, 574, 1.3, 'F:スロープ'],
  [434, 574, 1.3, 'F:プラタナス通り入口'],
  [452, 568, 1.5, 'F:プラタナス通り'],
  [478, 560, 1.6, 'F:プラタナス通り'],
  [500, 566, 1.5, 'F:プラタナス通り'],
  [520, 572, 1.5, 'F:プラタナス通り'],
  [535, 588, 1.4, 'F:プラタナス通り'],
  [548, 604, 1.4, 'F:プラタナス通り'],
  [549, 614, 1.2, 'F:シャトー広場入口'],
  [552, 632, 1.4, 'F:シャトー広場'],
  [544, 641, 1.3, 'F:シャトー前'],
  [530, 647, 1.3, 'F:シャトー広場'],
  [520, 646, 1.2, 'F:シャトー広場'],
  [507, 647.5, 1.3, 'F:シャトー広場'],
  [495, 651, 1.3, 'F:フォアコート'],
  [486, 650, 1.3, 'F:フォアコート'],
  [474, 640, 1.4, 'F:フォアコート'],
  [462, 634, 1.3, 'F:フォアコート'],
  [451, 632, 1.2, 'F:ロビー前'],
  [451, 614, 1.0, 'G:ロビー入口前'],
  [440, 613.8, 1.1, 'G:タワー1階ロビー'],
  [451, 614, 1.1, 'F:ロビー前'],
  [451, 632, 1.2, 'F:フォアコート'],
  [466, 640, 1.4, 'F:フォアコート'],
  [484, 650, 1.4, 'F:フォアコート'],
  [500, 654, 1.4, 'F:フォアコート'],
  [512, 661, 1.4, 'F:BRICK END前'],
];

async function main() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    console.error('dist/index.html がありません。先に npm run build を実行してください。');
    process.exit(1);
  }
  const { server, port } = await startServer();
  const baseUrl = `http://127.0.0.1:${port}`;
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const externalRequests = [];
  const browser = await chromium.launch({
    headless: true,
    executablePath: findChromiumExecutable(),
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
  });
  const context = await browser.newContext({ viewport: { width: 480, height: 270 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('console', (m) => {
    if (m.type() === 'error') consoleErrors.push(m.text());
  });
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  page.on('requestfailed', (r) => failedRequests.push(`${r.method()} ${r.url()}`));
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith(baseUrl) && !u.startsWith('data:')) externalRequests.push(u);
  });

  const started = Date.now();
  const visitedZones = new Set();
  const visitedAreas = new Set();
  let stuck = null;
  let completed = 0;
  try {
    await page.goto(`${baseUrl}/`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForFunction(() => window.__ew && document.getElementById('loading')?.classList.contains('done'), null, { timeout: 60000 });
    await sleep(300);
    await page.locator('#btn-start').click();
    await page.waitForFunction(() => window.__ew.getSnapshot().screen === 'playing', null, { timeout: 15000 });
    await sleep(400);
    await page.evaluate(() => {
      window.__ew.setQuality('low');
      window.__ew.setTimeScale(8);
      window.__ew.setTurnScale(0.375);
      // SwiftShader は低速なため、踏破テスト中は描画のみ一時停止してゲームロジック（入力・当たり判定・音・ゾーン判定）を実時間で回す
      window.__ew.setRenderEnabled(false);
    });
    await sleep(200);

    let turnKey = null;
    const setTurn = async (key) => {
      if (turnKey === key) return;
      if (turnKey) await page.keyboard.up(turnKey);
      turnKey = key;
      if (key) await page.keyboard.down(key);
    };

    await page.keyboard.down('KeyW');
    await page.keyboard.down('ShiftLeft');
    let shiftDown = true;
    const setShift = async (on) => {
      if (shiftDown === on) return;
      shiftDown = on;
      if (on) await page.keyboard.down('ShiftLeft');
      else await page.keyboard.up('ShiftLeft');
    };

    let wi = 0;
    let lastPos = null;
    let stuckSince = Date.now();
    let wpStart = Date.now();
    const maxTotalMs = 240000;
    while (wi < waypoints.length && Date.now() - started < maxTotalMs) {
      const snap = await page.evaluate(() => window.__ew.getSnapshot());
      visitedZones.add(snap.zone);
      visitedAreas.add(snap.area.name);
      const [tx, tz, tol, label] = waypoints[wi];
      const dx = tx - snap.x;
      const dz = tz - snap.z;
      const dist = Math.hypot(dx, dz);
      if (dist < tol) {
        visitedZones.add(snap.zone);
        visitedAreas.add(snap.area.name);
        console.log(`[${((Date.now() - started) / 1000).toFixed(1)}s] ${String(wi + 1).padStart(2)}/${waypoints.length} ${label} — (${snap.x.toFixed(1)}, ${snap.z.toFixed(1)}) zone=${snap.zone} floor=${snap.floorY.toFixed(1)}`);
        wi++;
        completed = wi;
        wpStart = Date.now();
        stuckSince = Date.now();
        lastPos = [snap.x, snap.z];
        continue;
      }
      if (wi === 0) {
        // 出発直後も記録
        visitedZones.add(snap.zone);
      }
      const targetYaw = Math.atan2(dx, -dz);
      let err = targetYaw - snap.yaw;
      while (err > Math.PI) err -= Math.PI * 2;
      while (err < -Math.PI) err += Math.PI * 2;
      const thr = dist < 4 ? 0.06 : 0.14;
      if (err > thr) await setTurn('KeyE');
      else if (err < -thr) await setTurn('KeyQ');
      else await setTurn(null);
      // 目標が近いときはゆっくり歩いて精密に進入する
      await setShift(dist > 4.5);
      if (!lastPos || Math.hypot(snap.x - lastPos[0], snap.z - lastPos[1]) > 0.12) {
        lastPos = [snap.x, snap.z];
        stuckSince = Date.now();
      }
      if (Date.now() - wpStart > 18000 || Date.now() - stuckSince > 5500) {
        stuck = { waypointIndex: wi, label, target: [tx, tz], pos: [Number(snap.x.toFixed(2)), Number(snap.z.toFixed(2))], yawDeg: Number(((snap.yaw * 180) / Math.PI).toFixed(1)), floorY: snap.floorY, area: snap.area.name };
        break;
      }
      await sleep(25);
    }
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ShiftLeft');
    await setTurn(null);

    await page.evaluate(() => window.__ew.setRenderEnabled(true));
    await sleep(500);
    const finalSnap = await page.evaluate(() => window.__ew.getSnapshot());
    visitedZones.add(finalSnap.zone);
    visitedAreas.add(finalSnap.area.name);
    const caps = await page.evaluate(() => window.__ew.getCapabilities());
    const requiredZones = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const missingZones = requiredZones.filter((z) => !visitedZones.has(z));
    const areaList = [...visitedAreas];
    const expectedAreaKeywords = ['1番出口', 'アトレ恵比寿 3階', 'JR恵比寿駅 東口改札前', '恵比寿スカイウォーク', 'くすのき通り', '時計広場', 'サッポロ広場', '坂道のプロムナード', 'センター広場', 'プラタナス通り', 'シャトー広場', 'BRICK END', 'タワー1階 公共ロビー'];
    const missingAreas = expectedAreaKeywords.filter((kw) => !areaList.some((a) => a.includes(kw)));
    const checks = [
      { name: '全ウェイポイントを実キー入力で踏破', ok: completed === waypoints.length && !stuck, detail: `${completed}/${waypoints.length}${stuck ? ` stuck@${stuck.label} ${JSON.stringify(stuck.pos)}` : ''}` },
      { name: '必須ゾーン A〜G をすべて訪問', ok: missingZones.length === 0, detail: `visited=${[...visitedZones].join(',')} missing=${missingZones.join(',')}` },
      { name: '主なエリア（駅・アトレ・JR・スカイウォーク・屋外・各主役ゾーン・ロビー）を訪問', ok: missingAreas.length === 0, detail: `missing=${missingAreas.join(',')} visitedCount=${areaList.length}` },
      { name: 'Pointer Lock が取得できた（実マウス視点が可能）', ok: finalSnap.pointerLocked === true, detail: `pointerLocked=${finalSnap.pointerLocked}` },
      { name: 'コンソールエラー 0', ok: consoleErrors.length === 0, detail: consoleErrors.slice(0, 2).join(' | ') },
      { name: 'ページエラー 0', ok: pageErrors.length === 0, detail: pageErrors.slice(0, 2).join(' | ') },
      { name: '失敗リクエスト 0', ok: failedRequests.length === 0, detail: failedRequests.slice(0, 2).join(' | ') },
      { name: '外部リクエスト 0', ok: externalRequests.length === 0, detail: externalRequests.slice(0, 2).join(' | ') },
    ];
    const ok = checks.every((c) => c.ok);
    const report = {
      measuredAt: new Date().toISOString(),
      durationSec: Number(((Date.now() - started) / 1000).toFixed(1)),
      waypointsTotal: waypoints.length,
      waypointsCompleted: completed,
      stuck,
      visitedZones: [...visitedZones],
      visitedAreas: areaList,
      missingZones,
      missingAreas,
      supports: caps,
      pointerLocked: finalSnap.pointerLocked,
      finalPosition: { x: Number(finalSnap.x.toFixed(2)), z: Number(finalSnap.z.toFixed(2)), zone: finalSnap.zone, area: finalSnap.area.name },
      checks,
    };
    fs.writeFileSync(path.join(artifactsDir, 'traverse-report.json'), JSON.stringify(report, null, 2));
    for (const c of checks) console.log(`${c.ok ? 'PASS' : 'FAIL'}  ${c.name}${c.detail ? ` — ${c.detail}` : ''}`);
    console.log(`\n=== TRAVERSE SUMMARY: ${checks.filter((c) => c.ok).length}/${checks.length} passed in ${report.durationSec}s (visited areas: ${areaList.length}) ===`);
    await page.screenshot({ path: path.join(artifactsDir, 'shots', 'traverse_end.png') });
    await browser.close();
    server.close();
    if (!ok) process.exit(1);
  } catch (err) {
    console.error('TRAVERSE ERROR', err);
    try {
      await page.screenshot({ path: path.join(artifactsDir, 'shots', 'traverse_error.png') });
    } catch {
      /* noop */
    }
    await browser.close();
    server.close();
    process.exit(1);
  }
}

main();
