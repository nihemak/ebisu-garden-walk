#!/usr/bin/env node
/**
 * 描画予算の計測スクリプト（Playwright + SwiftShader）
 * - 複数の代表地点・向き・画質（高/中/低）でドローコール・三角形・テクスチャ等を計測し、最大値を記録する
 * - dist の合計サイズと内訳も記録する
 * 実行: node scripts/budget.mjs（事前に npm run build）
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

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };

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

function dirSize(dir) {
  let total = 0;
  const files = [];
  const walk = (d) => {
    for (const name of fs.readdirSync(d)) {
      const p = path.join(d, name);
      const st = fs.statSync(p);
      if (st.isDirectory()) walk(p);
      else {
        total += st.size;
        files.push({ file: path.relative(root, p), bytes: st.size });
      }
    }
  };
  if (fs.existsSync(dir)) walk(dir);
  return { totalBytes: total, files };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    console.error('dist/index.html がありません。先に npm run build を実行してください。');
    process.exit(1);
  }
  const { server, port } = await startServer();
  const baseUrl = `http://127.0.0.1:${port}`;
  const browser = await chromium.launch({
    headless: true,
    executablePath: findChromiumExecutable(),
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'],
  });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(String(e)));

  await page.goto(`${baseUrl}/`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForFunction(() => window.__ew && document.getElementById('loading')?.classList.contains('done'), null, { timeout: 60000 });
  await sleep(400);
  await page.evaluate(() => {
    const r = window.__ew.getStartButtonRect();
    return r;
  });
  const rect = await page.evaluate(() => window.__ew.getStartButtonRect());
  await page.mouse.click(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.waitForFunction(() => window.__ew.getSnapshot().screen === 'playing', null, { timeout: 15000 });
  await sleep(500);

  const waitFrames = async (n = 2) => {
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
  };

  const cameras = [
    // R6: 時計広場の新スタート（ツリー・坂道・シャンデリアが一直線）から各エリアを確認する 26 視点
    { name: 'start_clock_axis', x: 345.0, z: 468.3, yaw: 135, pitch: 12 },
    { name: 'north_gate', x: 277.5, z: 466, yaw: 122, pitch: 6 },
    { name: 'clock_plaza', x: 335, z: 482, yaw: 72, pitch: 4 },
    { name: 'clock_tree', x: 342.5, z: 488, yaw: 136, pitch: 8 },
    { name: 'clock_market', x: 308, z: 494, yaw: 62, pitch: 4 },
    { name: 'sapporo_square', x: 524, z: 420, yaw: 165, pitch: 2 },
    { name: 'center_plaza_arch', x: 393, z: 515.5, yaw: 140, pitch: 21 },
    { name: 'slope_top_tree_axis', x: 391.5, z: 514.8, yaw: 315, pitch: -7 },
    { name: 'slope_promenade', x: 372.0, z: 495.3, yaw: 135, pitch: -4 },
    { name: 'center_b1_arcade', x: 418, z: 540, yaw: 290, pitch: 6 },
    { name: 'b1_gold_trees_sw', x: 392.42, z: 527.74, yaw: 135, pitch: 2 },
    { name: 'b1_decor_tree', x: 393.48, z: 526.68, yaw: 281, pitch: 3 },
    { name: 'b1_steps', x: 415.4, z: 534.46, yaw: 75, pitch: -2 },
    { name: 'platanus_street', x: 528, z: 540, yaw: 180, pitch: 2 },
    { name: 'chateau_plaza', x: 495, z: 574.5, yaw: 221, pitch: 5 },
    { name: 'brick_end', x: 334, z: 610, yaw: 355, pitch: 4 },
    { name: 'museum', x: 392, z: 663, yaw: 292, pitch: 4 },
    { name: 'tower_lobby', x: 360, z: 534, yaw: 88, pitch: 0 },
    { name: 'kitchen_sink_north_n', x: 282.5, z: 473.5, yaw: 0, pitch: 0 },
    { name: 'kitchen_sink_north_e', x: 282.5, z: 473.5, yaw: 90, pitch: 0 },
    { name: 'kitchen_sink_north_s', x: 282.5, z: 473.5, yaw: 180, pitch: 0 },
    { name: 'kitchen_sink_north_w', x: 282.5, z: 473.5, yaw: 270, pitch: 0 },
    { name: 'kitchen_sink_garden_nw', x: 455, z: 568, yaw: 315, pitch: 4 },
    { name: 'kitchen_sink_garden_se', x: 455, z: 568, yaw: 135, pitch: 4 },
    { name: 'kitchen_sink_garden_ne', x: 455, z: 568, yaw: 45, pitch: 4 },
    { name: 'kitchen_sink_garden_sw', x: 455, z: 568, yaw: 225, pitch: 4 },
  ];

  const report = { measuredAt: new Date().toISOString(), viewport: '1280x720', qualities: {}, errors: [] };
  for (const quality of ['high', 'medium', 'low']) {
    await page.evaluate((q) => {
      window.__ew.setPhotoMode(false);
      window.__ew.setQuality(q);
    }, quality);
    await waitFrames(3);
    const samples = [];
    for (const cam of cameras) {
      await page.evaluate((c) => window.__ew.teleport(c.x, c.z, c.yaw, c.pitch), cam);
      await waitFrames(2);
      const stats = await page.evaluate(() => window.__ew.getStats());
      samples.push({ name: cam.name, ...stats });
    }
    const maxCalls = Math.max(...samples.map((s) => s.calls));
    const maxTris = Math.max(...samples.map((s) => s.triangles));
    const maxTexture = Math.max(...samples.map((s) => s.textureMemoryMB));
    const worstCalls = samples.reduce((a, b) => (b.calls > a.calls ? b : a), samples[0]);
    const worstTris = samples.reduce((a, b) => (b.triangles > a.triangles ? b : a), samples[0]);
    report.qualities[quality] = {
      maxCalls,
      maxTriangles: maxTris,
      maxTextureMemoryMB: maxTexture,
      worstCallsAt: worstCalls.name,
      worstTrianglesAt: worstTris.name,
      textures: samples[0].textures,
      pointLights: samples[0].pointLights,
      goldPoints: samples[0].goldPoints,
      sparklePoints: samples[0].sparklePoints,
      samples,
    };
  }
  report.dist = dirSize(distDir);
  report.errors = errors;
  fs.writeFileSync(path.join(artifactsDir, 'budget-report.json'), JSON.stringify(report, null, 2));

  console.log('=== BUDGET REPORT ===');
  for (const q of ['high', 'medium', 'low']) {
    const r = report.qualities[q];
    console.log(`${q.padEnd(6)} maxCalls=${String(r.maxCalls).padStart(3)} (${r.worstCallsAt})  maxTriangles=${r.maxTriangles} (${r.worstTrianglesAt})  textures=${r.textures}  texMem≈${r.maxTextureMemoryMB}MB  lights=${r.pointLights}  gold=${r.goldPoints} sparkle=${r.sparklePoints}`);
  }
  console.log(`dist size: ${(report.dist.totalBytes / 1024 / 1024).toFixed(2)} MB (${report.dist.files.length} files)`);
  console.log(`console/page errors: ${errors.length}`);
  await browser.close();
  server.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
