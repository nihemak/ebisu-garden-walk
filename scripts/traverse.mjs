#!/usr/bin/env node
/**
 * 実入力踏破テスト（Playwright + ローカル静的サーバー）
 * - タイトルからクリックで開始し、実キー入力（W / Shift / Q / E）だけで
 *   1番出口 → エスカレーター → アトレ3階 → JR東口 → スカイウォーク → 屋外
 *   → 北入口 → 時計広場 → サッポロ広場 → プラタナス通り → シャトー広場 → 写真美術館前
 *   → 美術館南まわり → BRICK END前 → タワー1階ロビー → 坂道のプロムナード
 *   → センター広場 B1（大屋根）→ スロープ → シャトー広場 まで歩き、全必須ゾーン A〜G と主なエリアを訪れたことを確認する。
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

// スカイウォークはベルト外側の歩行帯（右法線方向 +3.1m）を通る。OSM 線形の折れ曲がり 2 ヶ所は中心付近にウェイポイントを置く
const SW = [[115.8, 152.7], [186.0, 312.8], [204.0, 305.1], [264.7, 444.5], [269.4, 448.6]];
function offsetPoint(a, b, t, lateral) {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.hypot(dx, dz);
  const nx = -dz / len;
  const nz = dx / len;
  return [Math.round((a[0] + dx * t + nx * lateral) * 10) / 10, Math.round((a[1] + dz * t + nz * lateral) * 10) / 10];
}
const swWp = [];
{
  const len1 = Math.hypot(SW[1][0] - SW[0][0], SW[1][1] - SW[0][1]);
  for (const s of [25, 65, 110, 155]) swWp.push([...offsetPoint(SW[0], SW[1], s / len1, 3.1), 1.9, `D:スカイウォーク${swWp.length + 1}`]);
  swWp.push([186.0, 313.5, 2.0, 'D:スカイウォーク折れ曲がり(1)']);
  swWp.push([...offsetPoint(SW[1], SW[2], 0.5, 0), 2.0, `D:スカイウォーク${swWp.length + 1}`]);
  swWp.push([204.0, 305.8, 2.0, 'D:スカイウォーク折れ曲がり(2)']);
  const len3 = Math.hypot(SW[3][0] - SW[2][0], SW[3][1] - SW[2][1]);
  for (const s of [22, 55, 90, 125, 146]) swWp.push([...offsetPoint(SW[2], SW[3], s / len3, 3.1), 1.9, `D:スカイウォーク${swWp.length + 1}`]);
  swWp.push([...offsetPoint(SW[3], SW[4], 0.55, 3.0), 1.8, 'D:スカイウォーク終点手前']);
}

// [x, z, tolerance, label]
// R1 の順路: 1番出口 → エスカレーター → アトレ3F → JR東口 → スカイウォーク → 北入口 → JR線路沿いプロムナード
//   → 時計広場 → サッポロ広場 → ガーデンテラス弐番館東側 → プラタナス通り → シャトー広場 → 写真美術館前
//   → 美術館南まわり → BRICK END前 → タワー1階ロビー → 坂道のプロムナード → センター広場 B1（大屋根）
//   → スロープ → シャトー広場（ゴール）
const waypoints = [
  [8, 6.2, 1.6, 'A:1番出口'],
  [24, 18.9, 1.6, 'A:エスカレーター'],
  [39.8, 31.6, 1.5, 'A:エスカレーター上'],
  [47.0, 43.2, 1.7, 'B:アトレ入口'],
  [70.5, 80.6, 1.9, 'B:アトレ通路'],
  [95.8, 120.8, 1.9, 'C:JR東口前'],
  [111.0, 145.0, 1.6, 'C:JR東口'],
  [117.0, 157.0, 1.7, 'D:スカイウォーク入口'],
  ...swWp,
  [267.5, 447.0, 2.0, 'D:スカイウォーク終点'],
  [277.5, 465.5, 1.6, 'E:北入口ゲート'],
  [282.5, 478.0, 1.5, 'E:北入口プロムナード'],
  [287.5, 497.5, 1.5, 'E:JR線路沿いプロムナード'],
  [298.0, 500.5, 1.6, 'F:時計広場入口'],
  [308.0, 500.0, 1.6, 'F:時計広場'],
  [313.0, 490.0, 1.6, 'F:時計広場'],
  [325.0, 484.0, 1.5, 'F:時計広場'],
  [342.0, 484.0, 1.5, 'F:時計広場'],
  [345.0, 462.0, 1.7, 'F:時計広場北'],
  [370.0, 442.0, 1.8, 'F:サッポロ広場へ'],
  [395.0, 430.0, 1.8, 'F:サッポロ広場へ'],
  [430.0, 420.0, 1.8, 'F:サッポロ広場へ'],
  [465.0, 414.0, 1.8, 'F:サッポロ広場へ'],
  [499.0, 411.0, 1.8, 'F:サッポロ広場'],
  [524.0, 416.0, 1.6, 'F:サッポロ広場'],
  [531.0, 432.0, 1.6, 'F:サッポロ広場'],
  [530.0, 448.0, 1.6, 'F:サッポロ広場'],
  [529.0, 470.0, 1.7, 'F:サッポロ広場南'],
  [529.0, 495.0, 1.8, 'F:ガーデンテラス弐番館東'],
  [528.0, 520.0, 1.8, 'F:プラタナス通り側'],
  [529.0, 540.0, 1.6, 'F:プラタナス通り'],
  [523.0, 556.0, 1.6, 'F:プラタナス通り'],
  [516.0, 567.0, 1.6, 'F:テラス弐番館前'],
  [506.0, 576.0, 1.6, 'F:シャトー広場'],
  [482.0, 584.0, 1.6, 'F:シャトー前'],
  [495.0, 598.0, 1.6, 'F:シャトー広場'],
  [486.0, 612.0, 1.5, 'F:プラタナス通り'],
  [479.0, 624.0, 1.5, 'F:プラタナス通り'],
  [468.0, 633.0, 1.5, 'F:美術館へ'],
  [455.0, 635.0, 1.6, 'F:美術館へ'],
  [420.0, 650.0, 1.8, 'F:美術館へ'],
  [398.0, 658.0, 1.5, 'F:写真美術館前'],
  [392.0, 663.0, 1.4, 'F:写真美術館前'],
  [382.0, 676.0, 1.6, 'F:美術館南'],
  [364.0, 688.0, 1.5, 'F:プロムナード南端'],
  [357.0, 672.0, 1.5, 'F:プロムナード'],
  [351.0, 652.0, 1.5, 'F:プロムナード'],
  [343.0, 630.0, 1.5, 'F:プロムナード'],
  [332.0, 612.0, 1.5, 'E:JR線路沿いプロムナード'],
  [333.0, 596.0, 1.5, 'F:BRICK ENDへ'],
  [342.0, 594.0, 1.4, 'F:BRICK END前'],
  [350.0, 594.5, 1.4, 'F:BRICK END前'],
  [342.0, 590.0, 1.5, 'F:BRICK END戻り'],
  [332.0, 582.0, 1.5, 'F:タワー西側'],
  [322.0, 568.0, 1.5, 'E:JR線路沿いプロムナード'],
  [326.0, 548.0, 1.5, 'F:タワー西側'],
  [338.0, 540.0, 1.5, 'F:タワー西側'],
  [346.0, 530.0, 1.4, 'G:ロビー入口'],
  [352.0, 526.0, 1.4, 'G:ロビー入口'],
  [362.0, 535.0, 1.5, 'G:タワー1階ロビー'],
  [356.0, 514.0, 1.5, 'F:ロビー前'],
  [356.0, 502.0, 1.5, 'F:時計広場'],
  [360.0, 493.0, 1.5, 'F:時計広場'],
  [362.0, 487.5, 1.5, 'F:坂道入口'],
  [366.2, 490.2, 1.5, 'F:坂道のプロムナード'],
  [371.9, 495.9, 1.5, 'F:坂道のプロムナード'],
  [377.6, 501.6, 1.5, 'F:坂道のプロムナード'],
  [383.2, 507.2, 1.5, 'F:坂道のプロムナード'],
  [388.9, 512.9, 1.4, 'F:坂道のプロムナード'],
  [392.0, 516.0, 1.4, 'F:センター広場'],
  [396.0, 521.0, 1.5, 'F:センター広場'],
  [399.0, 529.0, 1.5, 'F:センター広場'],
  [401.0, 538.0, 1.5, 'F:センター広場'],
  [409.0, 548.0, 1.5, 'F:センター広場'],
  [421.4, 544.4, 1.5, 'F:スロープ入口'],
  [435.7, 558.7, 1.5, 'F:スロープ'],
  [450.0, 573.0, 1.5, 'F:スロープ上'],
  [462.0, 575.0, 1.5, 'F:シャトー広場'],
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
    const maxTotalMs = 480000;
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
    const expectedAreaKeywords = ['1番出口', 'アトレ恵比寿 3階', 'JR恵比寿駅 東口改札前', '恵比寿スカイウォーク', '北入口', 'JR線路沿いプロムナード', '時計広場', 'サッポロ広場', '坂道のプロムナード', 'センター広場', 'プラタナス通り', 'シャトー広場', 'BRICK END', 'タワー1階 公共ロビー'];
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
