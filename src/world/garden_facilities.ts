import * as THREE from 'three';
import type { WorldContext } from './context';
import { addBox, addInstances, addPlane, addRibbon, addSign, type InstanceItem } from './helpers';
import {
  B1_Y,
  BLUE_NOTE_POLY,
  CENTER_PLAZA_BLDG,
  GARDEN_Y,
  GLASS_SQUARE_POLY,
  LOBBY,
  SAPPO_SQUARE,
  SAPPORO_HQ_POLY,
  TOWER,
  TOWER_SOLID_POLY,
  pointInPolygon,
  type Vec2,
} from './layout';
import type { GardenProps } from './garden_common';
import { addGardenSign, createPlaneMat } from './garden_common';
import { addBlock, addFacadeBlock, addLitWindows, addLightPool, addPolygonColliders, addPrism, makeFacadeMat, polyCenter, sharedMat, sharedSnowMat } from './garden_util';
import { createRng } from './rng';

const G = GARDEN_Y;

/** Zone F: センタープラザ・グラススクエア・ブルーノート・サッポロ本社/醸造所・サッポロ広場・タワー/ロビー */
export function buildGardenFacilities(ctx: WorldContext, props: GardenProps): void {
  const { scene, collision, mats, tex } = ctx;
  const rng = createRng(5505);

  // ============================================================
  // センタープラザ（OSM way 343173486 を簡略化した商業棟。B1〜3F 相当）
  // ============================================================
  {
    const side = makeFacadeMat(tex.glassFacade, { tint: '#ffeed8' });
    addPrism(scene, {
      pts: CENTER_PLAZA_BLDG,
      y0: B1_Y,
      y1: G + 12.6,
      side,
      top: mats.roofDark,
      uScale: 20,
      uvScale: [1.4, 1.2],
      name: 'center-plaza-building',
    });
    addPolygonColliders(collision, CENTER_PLAZA_BLDG, 'center-plaza-building');
    // 屋上のスカイライト（3 連のガラスドーム）と植栽
    for (const [x, z, w, d] of [
      [399, 512, 11, 8],
      [443, 531, 13, 9],
      [490, 545, 10, 9],
    ] as [number, number, number, number][]) {
      addBlock(scene, { cx: x, cz: z, sx: w, sz: d, y0: G + 12.6, y1: G + 13.6, rotY: -Math.PI / 4, material: mats.glassRoof, name: 'center-plaza-roof-skylight' });
      addBox(scene, { material: mats.glowSoft, cx: x, cz: z, sx: w * 0.7, sy: 0.08, sz: d * 0.6, y0: G + 13.6, y1: G + 13.68, rotY: -Math.PI / 4, name: 'center-plaza-skylight-glow' });
    }
    // R8: 時計広場に面するローズピンクのアーチ玄関（センター広場の西側ファサードに移設）
    {
      const O = { x: 366.78, z: 467.95 }; // 西側ファサードの中点（壁面上）
      const T = { x: 0, z: 1 }; // ファサードの接線（南向き）
      const n = { x: -1, z: 0 }; // 西（時計広場）向きの外向き法線
      const rotN = Math.atan2(n.x, n.z); // -π/2
      const at = (d: number, out: number, y: number): { x: number; y: number; z: number } => ({ x: O.x + T.x * d + n.x * out, y, z: O.z + T.z * d + n.z * out });
      // ローズピンクの石の柱（左右）と石の台座・柱頭
      for (const d of [-2.05, 2.05]) {
        const c = at(d, 0.36, G + 2.25);
        addBox(scene, { material: mats.pinkStone, cx: c.x, cz: c.z, sx: 0.8, sz: 0.8, y0: G, y1: G + 4.45, rotY: rotN, name: 'center-plaza-portal-column' });
        addBox(scene, { material: mats.creamStone, cx: c.x, cz: c.z, sx: 1.02, sz: 1.02, y0: G, y1: G + 0.44, rotY: rotN, name: 'center-plaza-portal-column-base' });
        addBox(scene, { material: mats.creamStone, cx: c.x, cz: c.z, sx: 0.98, sz: 0.98, y0: G + 4.24, y1: G + 4.52, rotY: rotN, name: 'center-plaza-portal-column-cap' });
        // 白い球の街灯（丸いグローブランプ）
        for (const dd of [-0.3, 0.3]) {
          const lampP = at(d + dd, 0.74, G + 4.62);
          const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.18, 8), mats.metalBrass);
          stem.position.set(lampP.x - n.x * 0.02, G + 4.52, lampP.z - n.z * 0.02);
          scene.add(stem);
          const globe = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), mats.glowSoft);
          globe.position.set(lampP.x, lampP.y, lampP.z);
          globe.name = 'center-plaza-portal-globe';
          scene.add(globe);
          ctx.addSparkle(lampP.x, lampP.y, lampP.z);
        }
      }
      // アーチ（ローズピンクの半円リング）と迫り石風のアクセント
      {
        const arch = new THREE.Mesh(new THREE.TorusGeometry(2.05, 0.26, 8, 30, Math.PI), mats.pinkStone);
        const ap = at(0, 0.36, G + 4.45);
        arch.position.set(ap.x, ap.y, ap.z);
        arch.rotation.y = rotN;
        arch.name = 'center-plaza-portal-arch';
        scene.add(arch);
        addBox(scene, { material: mats.creamStone, cx: at(0, 0.42, G + 6.55).x, cz: at(0, 0.42, G + 6.55).z, sx: 0.62, sy: 0.56, sz: 0.3, y0: G + 6.27, y1: G + 6.83, rotY: rotN, name: 'center-plaza-keystone' });
      }
      // フリーズ（CENTER PLAZA の看板を載せる石の帯）とコーニス
      addBox(scene, { material: mats.pinkStone, cx: at(0, 0.44, G + 5.02).x, cz: at(0, 0.44, G + 5.02).z, sx: 4.82, sy: 0.82, sz: 0.72, y0: G + 4.61, y1: G + 5.43, rotY: rotN, name: 'center-plaza-portal-frieze' });
      addBox(scene, { material: mats.creamStone, cx: at(0, 0.46, G + 5.55).x, cz: at(0, 0.46, G + 5.55).z, sx: 5.25, sy: 0.22, sz: 0.88, y0: G + 5.44, y1: G + 5.66, rotY: rotN, name: 'center-plaza-portal-cornice' });
      {
        const sp = at(0, 0.83, G + 5.02);
        addGardenSign(ctx, 'centerPlaza', 4.2, 0.74, sp.x, sp.y, sp.z, rotN);
      }
      // ガラス戸の入口・木枠・半円の欄間・取っ手
      {
        const gp = at(0, 0.13, G + 1.82);
        addPlane(scene, mats.windowWarm, 3.34, 3.4, gp.x, gp.y, gp.z, rotN, 0, 'center-plaza-portal-doors');
        for (const d of [-1.68, 0, 1.68]) {
          const f = at(d, 0.18, G + 1.83);
          addBox(scene, { material: mats.woodDark, cx: f.x, cz: f.z, sx: 0.14, sy: 3.55, sz: 0.16, y0: G, y1: G + 3.55, rotY: rotN, name: 'center-plaza-door-frame' });
        }
        const tr = at(0, 0.18, G + 3.55);
        addBox(scene, { material: mats.woodDark, cx: tr.x, cz: tr.z, sx: 3.56, sy: 0.14, sz: 0.16, y0: G + 3.48, y1: G + 3.62, rotY: rotN, name: 'center-plaza-door-transom' });
        // 半円の欄間（暖色のガラス）
        const fan = new THREE.Mesh(new THREE.CircleGeometry(1.68, 24, 0, Math.PI), mats.glowWarm);
        const fp = at(0, 0.14, G + 3.62);
        fan.position.set(fp.x, fp.y, fp.z);
        fan.rotation.y = rotN;
        fan.name = 'center-plaza-fanlight';
        scene.add(fan);
        for (const d of [-0.78, 0.02, 0.78]) {
          const bar = at(d, 0.18, G + 4.3);
          addBox(scene, { material: mats.woodDark, cx: bar.x, cz: bar.z, sx: 0.06, sy: 1.1, sz: 0.1, y0: G + 3.66, y1: G + 4.76, rotY: rotN, name: 'center-plaza-fanlight-bar' });
        }
        // 真鍮の取っ手（左右の扉）
        for (const d of [-0.32, 0.32]) {
          const hp = at(d, 0.22, G + 1.55);
          addBox(scene, { material: mats.metalBrass, cx: hp.x, cz: hp.z, sx: 0.06, sy: 0.62, sz: 0.06, y0: G + 1.24, y1: G + 1.86, rotY: rotN, name: 'center-plaza-door-handle' });
        }
      }
      // ファサードの両端を縁取る石の付柱と、上部の窓・コーニス
      for (const d of [-2.56, 2.56]) {
        const pp = at(d, 0.16, G + 4.3);
        addBox(scene, { material: mats.creamStone, cx: pp.x, cz: pp.z, sx: 0.38, sz: 0.32, y0: G, y1: G + 8.6, rotY: rotN, name: 'center-plaza-portal-border-pilaster' });
        addBox(scene, { material: mats.creamStone, cx: pp.x, cz: pp.z, sx: 0.52, sz: 0.42, y0: G, y1: G + 0.46, rotY: rotN, name: 'center-plaza-portal-border-base' });
        addBox(scene, { material: mats.creamStone, cx: pp.x, cz: pp.z, sx: 0.52, sz: 0.42, y0: G + 8.1, y1: G + 8.56, rotY: rotN, name: 'center-plaza-portal-border-cap' });
      }
      // ガーランド（アーチに沿う暖色の電飾）と柱の縦の電飾
      for (let i = 0; i <= 26; i++) {
        const a = (i / 26) * Math.PI;
        const d = Math.cos(a) * 2.2;
        const y = G + 4.5 + Math.sin(a) * 2.2;
        const p = at(d, 0.6, y);
        ctx.addGold(p.x, p.y, p.z);
        if (i % 4 === 0) ctx.addSparkle(p.x, p.y + 0.03, p.z);
      }
      for (const d of [-2.05, 2.05]) {
        for (let i = 0; i < 12; i++) {
          const p = at(d, 0.8, G + 0.7 + i * 0.3);
          ctx.addGold(p.x, p.y, p.z);
          if (i % 4 === 0) ctx.addSparkle(p.x, p.y + 0.02, p.z);
        }
      }
      // 扉の欄間のリース（常緑の輪＋赤いリボン＋金色の粒）
      {
        const wp = at(0, 0.25, G + 4.16);
        const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.11, 8, 24), mats.foliage);
        wreath.position.set(wp.x, wp.y, wp.z);
        wreath.rotation.y = rotN;
        wreath.name = 'center-plaza-wreath';
        scene.add(wreath);
        addBox(scene, { material: mats.brick, cx: wp.x - n.x * 0.1, cz: wp.z - n.z * 0.1, sx: 0.26, sy: 0.22, sz: 0.06, y0: G + 3.54, y1: G + 3.76, rotY: rotN, name: 'center-plaza-wreath-bow' });
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          ctx.addGold(wp.x + n.x * 0.12 + T.x * Math.cos(a) * 0.44, wp.y + Math.sin(a) * 0.44, wp.z + n.z * 0.12 + T.z * Math.cos(a) * 0.44);
        }
      }
      // 赤絨毯のランナーと真鍮の縁取り（扉から時計広場へ約 8.8m）
      {
        const carpetMat = new THREE.MeshStandardMaterial({ color: '#5e141a', roughness: 0.9, metalness: 0.03, emissive: '#2a070a', emissiveIntensity: 0.2 });
        const runCenter = at(0, 4.95, G + 0.065);
        addBox(scene, { material: carpetMat, cx: runCenter.x, cz: runCenter.z, sx: 2.2, sy: 0.02, sz: 8.8, y0: G + 0.052, y1: G + 0.072, rotY: rotN, name: 'center-plaza-red-runner' });
        for (const d of [-1.14, 1.14]) {
          const ep = at(d, 4.95, G + 0.07);
          addBox(scene, { material: mats.metalBrass, cx: ep.x, cz: ep.z, sx: 0.05, sy: 0.035, sz: 8.8, y0: G + 0.06, y1: G + 0.095, rotY: rotN, name: 'center-plaza-red-runner-trim' });
        }
      }
      // コーニスと看板の上の雪
      {
        const snowItems: InstanceItem[] = [];
        const snowRng = createRng(8123);
        for (let i = 0; i < 9; i++) {
          const d = -2.3 + (i / 8) * 4.6;
          const sp = at(d, 0.52, G + 5.74);
          snowItems.push({ x: sp.x, y: sp.y, z: sp.z, sx: snowRng.range(0.34, 0.56), sy: snowRng.range(0.07, 0.12), sz: snowRng.range(0.2, 0.32), rotY: rotN });
        }
        for (const d of [-2.96, 2.96]) {
          const sp = at(d, 0.45, G + 0.52);
          snowItems.push({ x: sp.x, y: sp.y, z: sp.z, sx: 0.456, sy: 0.1, sz: 0.46, rotY: rotN });
        }
        const ks = at(0, 0.42, G + 6.86);
        snowItems.push({ x: ks.x, y: ks.y, z: ks.z, sx: 0.46, sy: 0.1, sz: 0.24, rotY: rotN });
        addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), snowItems, 'center-plaza-portal-snow');
      }
      // 両脇の植木鉢（常緑の小枝と雪）
      for (const d of [-3.0, 3.0]) {
        const potP = at(d, 0.95, G);
        props.addPottedPlant(potP.x, potP.z, G, 0.95, d * 0.7 + 0.4);
        ctx.addSparkle(potP.x, G + 1.15, potP.z);
        collision.addBoxCenter(potP.x, potP.z, 0.72, 0.72, 'center-plaza-portal-pot');
      }
      // 屋上のドーム（ローズピンクのドラムと淡いクリームの丸屋根）
      {
        const dx = 386.0;
        const dz = 462.5;
        const drum = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.25, 1.25, 24), mats.pinkStone);
        drum.position.set(dx, G + 13.2, dz);
        drum.name = 'center-plaza-dome-drum';
        scene.add(drum);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(3.0, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mats.creamStone);
        dome.position.set(dx, G + 13.8, dz);
        dome.scale.y = 0.85;
        dome.name = 'center-plaza-dome';
        scene.add(dome);
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), mats.glowGold);
        finial.position.set(dx, G + 16.5, dz);
        scene.add(finial);
        ctx.addSparkle(dx, G + 16.5, dz);
      }
    }
    // シャトー広場に面する南東ウィングの店先
    {
      const a = { x: 474.0, z: 569.0 };
      const b = { x: 506.0, z: 566.0 };
      addLitWindows(scene, { a, b, nx: 0.1, nz: 0.99, y: G + 2.7, height: 3.6, count: 3, material: mats.shop_pan, margin: 0.8, offset: 0.15, aspect: 1.35, name: 'center-plaza-se-shop' });
    }
    const pl = new THREE.PointLight('#ffd6b0', 230, 32, 1.55);
    pl.position.set(363.4, G + 4.7, 467.8);
    scene.add(pl);
    ctx.addPointLight(pl, 230, 155);
  }

  // ============================================================
  // グラススクエア（ガラス張りのアトリウム。ブルーノートの南西隣）
  // ============================================================
  {
    const side = makeFacadeMat(tex.glassFacade, { tint: '#ffeed8' });
    addPrism(scene, { pts: GLASS_SQUARE_POLY, y0: G, y1: G + 11.6, side, top: mats.roofDark, uScale: 15, uvScale: [1.1, 1.6], name: 'glass-square-atrium' });
    // ガラスのピラミッド屋根 + 頂部のランタン
    const c = polyCenter(GLASS_SQUARE_POLY);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.SQRT2, 1, 4, 1), mats.glassRoof);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(8.4, 3.4, 9.0);
    roof.position.set(c.x, G + 11.6 + 1.7, c.z);
    roof.name = 'glass-square-glass-roof';
    scene.add(roof);
    addBox(scene, { material: mats.glowSoft, cx: c.x, cz: c.z, sx: 2.6, sy: 0.16, sz: 2.6, y0: G + 14.95, y1: G + 15.11, name: 'glass-square-lantern' });
    ctx.addSparkle(c.x, G + 15.2, c.z);
    // 1 階の明るい店先（北面・東面）
    addLitWindows(scene, { a: { x: GLASS_SQUARE_POLY[0].x + 0.8, z: GLASS_SQUARE_POLY[0].z - 0.05 }, b: { x: GLASS_SQUARE_POLY[1].x - 0.8, z: GLASS_SQUARE_POLY[1].z - 0.05 }, nx: 0, nz: -1, y: G + 2.5, height: 3.6, count: 2, material: mats.glowWarm, margin: 0.4, offset: 0.08, aspect: 1.25, name: 'glass-square-shop-n' });
    addLitWindows(scene, { a: { x: GLASS_SQUARE_POLY[1].x + 0.05, z: GLASS_SQUARE_POLY[1].z + 0.8 }, b: { x: GLASS_SQUARE_POLY[2].x + 0.05, z: GLASS_SQUARE_POLY[2].z - 0.8 }, nx: 1, nz: 0, y: G + 2.5, height: 3.6, count: 2, material: mats.glowWarm, margin: 0.4, offset: 0.08, aspect: 1.25, name: 'glass-square-shop-e' });
    addGardenSign(ctx, 'glassSquare', 3.6, 0.95, c.x, G + 8.2, c.z - 7.1, Math.PI);
    addPolygonColliders(collision, GLASS_SQUARE_POLY, 'glass-square');
    const gl = new THREE.PointLight('#e8f3ff', 260, 26, 1.55);
    gl.position.set(c.x - 1, G + 4.8, c.z - 2);
    scene.add(gl);
    ctx.addPointLight(gl, 260, 180);
  }

  // ============================================================
  // ブルーノート・プレイス（ライブ・ダイニング。2 階建て・暖色の店先）
  // ============================================================
  {
    const side = makeFacadeMat(tex.brickFacadeDark, { tint: '#ffe7d2' });
    addPrism(scene, { pts: BLUE_NOTE_POLY, y0: G, y1: G + 9.6, side, top: mats.roofDark, uScale: 16, uvScale: [1.35, 0.95], name: 'blue-note-place' });
    addPolygonColliders(collision, BLUE_NOTE_POLY, 'blue-note-place');
    // 屋根の銅板風のアクセントと採光
    const c = polyCenter(BLUE_NOTE_POLY);
    addBlock(scene, { cx: c.x, cz: c.z, sx: 16, sz: 11, y0: G + 9.6, y1: G + 11.0, rotY: -Math.PI / 4 + 0.1, material: sharedMat('roofCopperGreen', () => new THREE.MeshStandardMaterial({ color: '#315a4a', roughness: 0.5, metalness: 0.45, emissive: '#16382c', emissiveIntensity: 0.45 })), name: 'blue-note-roof' });
    // 北東のファサード（時計広場向き）: 店先 + 大きなサイン + テラス
    {
      const a = BLUE_NOTE_POLY[0];
      const b = BLUE_NOTE_POLY[1];
      const nx = 0.707;
      const nz = -0.707;
      const shopMats = [mats.shop_record, mats.shop_wineShop, mats.shop_lumi];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      const tx = dx / len;
      const tz = dz / len;
      const margin = 1.4;
      const bay = (len - margin * 2) / shopMats.length;
      for (let i = 0; i < shopMats.length; i++) {
        const d = margin + bay * (i + 0.5);
        addPlane(scene, shopMats[i], bay * 0.82, 3.9, a.x + tx * d + nx * 0.1, G + 2.75, a.z + tz * d + nz * 0.1, Math.atan2(nx, nz), 0, 'blue-note-shopfront');
      }
      // R5: ファサードの柱・胴長押・庇・窓台の植栽（空白の壁をなくす）
      {
        const facadeRot = Math.atan2(-tz, tx);
        const trimMat = sharedMat('blueNoteTrim', () =>
          new THREE.MeshStandardMaterial({ color: '#c8b28d', roughness: 0.78, emissive: '#463626', emissiveIntensity: 0.26 }),
        ) as THREE.Material;
        // 店先の間の付柱（4 本）
        for (let i = 0; i <= 3; i++) {
          const d = margin + bay * i;
          if (i === 0) continue;
          addBox(scene, { material: mats.woodDark, cx: a.x + tx * d + nx * 0.16, cz: a.z + tz * d + nz * 0.16, sx: 0.24, sy: 0.28, sz: 0.3, y0: G + 0.9, y1: G + 4.6, rotY: facadeRot, name: 'blue-note-pilaster' });
        }
        // 店先の上のマリオン（連続した木調の帯）
        addBox(scene, { material: mats.woodDark, cx: a.x + dx * 0.5 + nx * 0.24, cz: a.z + dz * 0.5 + nz * 0.24, sx: len - margin * 2 + 0.4, sy: 0.24, sz: 0.32, y0: G + 4.55, y1: G + 4.79, rotY: facadeRot, name: 'blue-note-shop-lintel' });
        // 屋根まわりのコーニス（銅屋根の下の石の帯）
        addBox(scene, { material: trimMat, cx: a.x + dx * 0.5 + nx * 0.22, cz: a.z + dz * 0.5 + nz * 0.22, sx: len + 0.3, sy: 0.24, sz: 0.52, y0: G + 9.26, y1: G + 9.5, rotY: facadeRot, name: 'blue-note-cornice' });
        // 腰の石の帯（地面からの立上がり）
        addBox(scene, { material: mats.stoneDark, cx: a.x + dx * 0.5 + nx * 0.12, cz: a.z + dz * 0.5 + nz * 0.12, sx: len + 0.1, sy: 0.62, sz: 0.32, y0: G, y1: G + 0.62, rotY: facadeRot, name: 'blue-note-plinth' });
        // 上階の窓台（バルコニー風の張り出し）と植栽
        const bayUp = (len - 1.6 * 2) / 4;
        addBox(scene, { material: trimMat, cx: a.x + dx * 0.5 + nx * 0.3, cz: a.z + dz * 0.5 + nz * 0.3, sx: len - 2.4, sy: 0.16, sz: 0.72, y0: G + 5.82, y1: G + 5.98, rotY: facadeRot, name: 'blue-note-balcony-ledge' });
        const planters: InstanceItem[] = [];
        const planterGreens: InstanceItem[] = [];
        for (let i = 0; i < 4; i++) {
          const d = 1.6 + bayUp * (i + 0.5);
          const px = a.x + tx * d + nx * 0.36;
          const pz = a.z + tz * d + nz * 0.36;
          planters.push({ x: px, y: G + 6.2, z: pz, sx: bayUp * 0.68, sy: 0.36, sz: 0.5, rotY: facadeRot });
          planterGreens.push({ x: px, y: G + 6.5, z: pz, sx: bayUp * 0.6, sy: 0.34, sz: 0.42, rotY: facadeRot });
          ctx.addGold(px, G + 6.7, pz);
          if (i % 2 === 0) ctx.addSparkle(px, G + 6.74, pz);
        }
        addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.creamStone, planters, 'blue-note-window-planters');
        addInstances(scene, new THREE.IcosahedronGeometry(1, 1), mats.foliageLit, planterGreens, 'blue-note-window-greens');
        // 屋根の電飾（コーニスに沿って）
        for (let i = 0; i <= 24; i++) {
          const tt = i / 24;
          const px = a.x + dx * tt + nx * 0.56;
          const pz = a.z + dz * tt + nz * 0.56;
          if (i % 2 === 0) ctx.addGold(px, G + 9.16, pz);
          if (i % 6 === 0) ctx.addSparkle(px, G + 9.2, pz);
        }
      }
      // 上階の窓（暖色）
      addLitWindows(scene, { a, b, nx, nz, y: G + 7.1, height: 2.2, count: 4, material: mats.windowWarm, materials: [mats.windowWarm, mats.windowCool, mats.windowWarm2, mats.windowDim], margin: 1.6, offset: 0.1, aspect: 1.1, name: 'blue-note-upper-window' });
      // サインと電飾
      const mx = a.x + dx * 0.5 + nx * 0.35;
      const mz = a.z + dz * 0.5 + nz * 0.35;
      addGardenSign(ctx, 'blueNote', 5.4, 1.35, mx, G + 6.1, mz, Math.atan2(nx, nz));
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        ctx.addGold(a.x + dx * t + nx * 0.55, G + 9.7, a.z + dz * t + nz * 0.55);
        if (i % 5 === 0) ctx.addSparkle(a.x + dx * t + nx * 0.58, G + 9.72, a.z + dz * t + nz * 0.58);
      }
      // テラスの小さな日除けとランタン（店先の前を歩けるよう collider はなし）
      for (let i = 0; i < 3; i++) {
        const d = margin + bay * (i + 0.5);
        const px = a.x + tx * d + nx * 0.85;
        const pz = a.z + tz * d + nz * 0.85;
        addBox(scene, { material: mats.roofRed, cx: px, cz: pz, sx: bay * 0.84, sy: 0.1, sz: 1.45, y0: G + 4.75, y1: G + 4.85, rotY: Math.atan2(-tz, tx), name: 'blue-note-awning' });
        addBox(scene, { material: mats.glowSoft, cx: px, cz: pz, sx: 0.22, sy: 0.3, sz: 0.22, y0: G + 3.7, y1: G + 4.0, name: 'blue-note-lantern' });
        ctx.addSparkle(px, G + 3.85, pz);
      }
    }
    // 南西側（プロムナードから見える白い壁）の窓と小さなサイン
    {
      const a = { x: 309.0, z: 531.6 };
      const b = { x: 322.9, z: 547.8 };
      addLitWindows(scene, { a, b, nx: -0.78, nz: -0.62, y: G + 2.6, height: 3.2, count: 2, material: mats.windowWarm, materials: [mats.windowWarm2, mats.windowDim], margin: 1.0, offset: 0.12, aspect: 1.2, name: 'blue-note-sw-window' });
    }
    const bl = new THREE.PointLight('#ffd0a2', 330, 28, 1.5);
    bl.position.set(341, G + 4.6, 500);
    scene.add(bl);
    ctx.addPointLight(bl, 330, 230);
  }

  // ============================================================
  // サッポロホールディングス本社 / YEBISU BREWERY TOKYO（OSM way 93182038・7 階 33.6m）
  // ============================================================
  {
    // R8.13: 赤褐色レンガ＋小さい正方形窓＋白い上層の専用ファサード（Step 0 の外観所見を反映）
    const side = makeFacadeMat(tex.headquartersFacade, { tint: '#fff2e4' });
    addPrism(scene, { pts: SAPPORO_HQ_POLY, y0: G, y1: G + 33.6, side, top: mats.roofDark, uScale: 24, uvScale: [0.95, 1.0], name: 'sapporo-hq-brewery' });
    addPolygonColliders(collision, SAPPORO_HQ_POLY, 'sapporo-hq-brewery');
    // 屋上: 白いペントハウス（ガラスのリボン窓付き）と植栽、創作の屋上サイン
    {
      const phRot = -Math.PI / 4;
      const phCx = 471;
      const phCz = 463;
      const phMat = sharedMat('hqPenthouseWhite', () =>
        new THREE.MeshStandardMaterial({ color: '#e9e1d2', roughness: 0.6, metalness: 0.04, emissive: '#5b5345', emissiveIntensity: 0.32 }),
      ) as THREE.Material;
      const phGlassMat = sharedMat('hqPenthouseGlass', () =>
        new THREE.MeshStandardMaterial({
          color: '#2c4054',
          roughness: 0.16,
          metalness: 0.52,
          side: THREE.DoubleSide,
          emissive: '#1a2e42',
          emissiveIntensity: 0.42,
          envMap: tex.nightEnv,
          envMapIntensity: 0.8,
        }),
      ) as THREE.Material;
      addBlock(scene, { cx: phCx, cz: phCz, sx: 13.6, sz: 8.2, y0: G + 33.6, y1: G + 37.9, rotY: phRot, material: phMat, name: 'sapporo-rooftop-penthouse' });
      addBlock(scene, { cx: phCx, cz: phCz, sx: 14.4, sz: 9.0, y0: G + 37.9, y1: G + 38.35, rotY: phRot, material: phMat, name: 'sapporo-penthouse-cornice' });
      addBlock(scene, { cx: phCx, cz: phCz, sx: 12.9, sz: 7.5, y0: G + 38.35, y1: G + 38.72, rotY: phRot, material: mats.roofDark, name: 'sapporo-penthouse-roof' });
      // ペントハウスのガラス带（北東面と南西面）
      const tH = { x: Math.SQRT1_2, z: Math.SQRT1_2 };
      const nH = { x: Math.SQRT1_2, z: -Math.SQRT1_2 };
      const nRot = Math.atan2(nH.x, nH.z);
      addPlane(scene, phGlassMat, 11.6, 1.35, phCx + nH.x * 4.13, G + 36.9, phCz + nH.z * 4.13, nRot, 0, 'sapporo-penthouse-ribbon-ne');
      addPlane(scene, phGlassMat, 11.6, 1.35, phCx - nH.x * 4.13, G + 36.9, phCz - nH.z * 4.13, nRot + Math.PI, 0, 'sapporo-penthouse-ribbon-sw');
      for (const off of [-5.0, -2.5, 0, 2.5, 5.0]) {
        addBox(scene, {
          material: phMat,
          cx: phCx + tH.x * off + nH.x * 4.16,
          cz: phCz + tH.z * off + nH.z * 4.16,
          sx: 0.14,
          sy: 1.45,
          sz: 0.1,
          y0: G + 36.18,
          y1: G + 37.63,
          rotY: -Math.PI / 4,
          name: 'sapporo-penthouse-mullion',
        });
      }
      // 屋上の植栽（斜めの棟の四隅に寄せる）
      const atRoof = (u: number, v: number): { x: number; z: number } => ({ x: phCx + tH.x * u + nH.x * v, z: phCz + tH.z * u + nH.z * v });
      for (const [u, v] of [[-9.6, 3.2], [9.6, 3.2], [-9.6, -3.2], [9.6, -3.2]] as [number, number][]) {
        const rp = atRoof(u, v);
        addBox(scene, { material: mats.foliageLit, cx: rp.x, cz: rp.z, sx: 3.0, sy: 0.85, sz: 3.0, y0: G + 33.6, y1: G + 34.45, rotY: -Math.PI / 4, name: 'sapporo-roof-garden' });
        addBox(scene, { material: sharedSnowMat(), cx: rp.x, cz: rp.z, sx: 2.7, sy: 0.06, sz: 2.7, y0: G + 34.44, y1: G + 34.5, rotY: -Math.PI / 4, name: 'sapporo-roof-garden-snow' });
      }
      // 屋上サイン（北東のサッポロ広場側を向く創作名。実在ロゴは使わない）
      {
        const mid = { x: (SAPPORO_HQ_POLY[4].x + SAPPORO_HQ_POLY[3].x) / 2, z: (SAPPORO_HQ_POLY[4].z + SAPPORO_HQ_POLY[3].z) / 2 };
        const signX = mid.x - nH.x * 2.6;
        const signZ = mid.z - nH.z * 2.6;
        const faceRot = -Math.PI / 4;
        const backX = signX - nH.x * 0.18;
        const backZ = signZ - nH.z * 0.18;
        addBox(scene, { material: mats.woodDark, cx: backX, cz: backZ, sx: 11.5, sy: 2.42, sz: 0.24, y0: G + 34.25, y1: G + 36.67, rotY: faceRot, name: 'sapporo-rooftop-sign-backing' });
        addGardenSign(ctx, 'gardenBrewery', 11.1, 2.08, signX, G + 35.46, signZ, Math.atan2(nH.x, nH.z));
        // 屋上の支持フレーム
        for (const off of [-4.9, -1.65, 1.65, 4.9]) {
          const px = backX + tH.x * off - nH.x * 0.14;
          const pz = backZ + tH.z * off - nH.z * 0.14;
          addBox(scene, { material: mats.metalDark, cx: px, cz: pz, sx: 0.15, sy: 1.4, sz: 0.15, y0: G + 33.6, y1: G + 35.0, rotY: faceRot, name: 'sapporo-rooftop-sign-post' });
        }
        addBox(scene, { material: mats.metalBrass, cx: backX - nH.x * 0.15, cz: backZ - nH.z * 0.15, sx: 11.3, sy: 0.1, sz: 0.1, y0: G + 36.55, y1: G + 36.65, rotY: faceRot, name: 'sapporo-rooftop-sign-rod' });
        for (let i = 0; i <= 10; i++) {
          const off = -5.4 + (i / 10) * 10.8;
          ctx.addGold(backX + tH.x * off + nH.x * 0.16, G + 36.78, backZ + tH.z * off + nH.z * 0.16);
          if (i % 4 === 0) ctx.addSparkle(backX + tH.x * off + nH.x * 0.2, G + 36.82, backZ + tH.z * off + nH.z * 0.2);
        }
      }
    }
    // 南西側（サッポロ広場・センター広場側）の醸造所エントランスと銅の仕込み釜
    {
      // 入口に面した店先（大きなガラス窓の明かり）
      addLitWindows(scene, { a: { x: 449.5, z: 472.0 }, b: { x: 474.0, z: 491.0 }, nx: -0.74, nz: 0.67, y: G + 2.9, height: 4.2, count: 3, material: mats.glowWarm, margin: 1.4, offset: 0.18, aspect: 1.35, name: 'brewery-taproom-window' });
      addLitWindows(scene, { a: { x: 449.5, z: 472.0 }, b: { x: 474.0, z: 491.0 }, nx: -0.74, nz: 0.67, y: G + 8.4, height: 2.6, count: 4, material: mats.glowSoft, margin: 1.4, offset: 0.14, aspect: 1.05, name: 'brewery-upper-window' });
      // サイン
      addGardenSign(ctx, 'brewery', 5.2, 1.3, 459.5 - 0.74 * 0.65, G + 6.5, 480.5 + 0.67 * 0.65, Math.atan2(-0.74, 0.67));
      // 大きな半円アーチ窓と丸い飾り（映像の赤レンガのブリュワリー風ファサードに着想を得た創作）
      {
        const nx = -0.74;
        const nz = 0.67;
        const mx = 461.75;
        const mz = 481.5;
        const rotN = Math.atan2(nx, nz);
        const ax = mx + nx * 0.24;
        const az = mz + nz * 0.24;
        // 半円アーチのガラス窓（外枠＋内側の暖色の明かり）
        const archGlass = new THREE.Mesh(new THREE.CircleGeometry(2.5, 28, 0, Math.PI), mats.glassRoof);
        archGlass.position.set(ax, G + 11.4, az);
        archGlass.rotation.y = rotN;
        archGlass.name = 'brewery-arch-window';
        scene.add(archGlass);
        const archGlow = new THREE.Mesh(new THREE.CircleGeometry(2.1, 24, 0, Math.PI), mats.glowWarm);
        archGlow.position.set(ax + nx * 0.02, G + 11.4, az + nz * 0.02);
        archGlow.rotation.y = rotN;
        archGlow.name = 'brewery-arch-window-glow';
        scene.add(archGlow);
        // アーチの迫り石風フレーム（白い石の半円リング）
        const archRing = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.2, 6, 28, Math.PI), mats.creamStone);
        archRing.position.set(ax + nx * 0.06, G + 11.4, az + nz * 0.06);
        archRing.rotation.y = rotN;
        archRing.name = 'brewery-arch-frame';
        scene.add(archRing);
        // 縦の窓枠（ガラスを 3 分割）と敷居
        for (const off of [-0.85, 0, 0.85]) {
          addBox(scene, { material: mats.creamStone, cx: ax + 0.79 * off + nx * 0.08, cz: az + 0.61 * off + nz * 0.08, sx: 0.12, sy: 2.5, sz: 0.14, y0: G + 8.9, y1: G + 11.4, rotY: Math.atan2(0.613, 0.79), name: 'brewery-arch-mullion' });
        }
        // 丸い飾り（ロゼット）と真鍮の中心
        const ros = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.17, 8, 24), mats.creamStone);
        ros.position.set(mx + nx * 0.36, G + 15.9, mz + nz * 0.36);
        ros.rotation.y = rotN;
        ros.name = 'brewery-round-ornament';
        scene.add(ros);
        const rosCore = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), mats.glowGold);
        rosCore.position.set(mx + nx * 0.4, G + 15.9, mz + nz * 0.4);
        rosCore.scale.z = 0.35;
        rosCore.rotation.y = rotN;
        rosCore.name = 'brewery-round-ornament-core';
        scene.add(rosCore);
        ctx.addSparkle(rosCore.position.x, rosCore.position.y, rosCore.position.z);
        // 足元の石の台座と敷居（映像の石の台座に着想を得た創作）
        const rotT = -Math.atan2(0.613, 0.79);
        addBox(scene, { material: mats.creamStone, cx: mx + nx * 0.32, cz: mz + nz * 0.32, sx: 12.4, sy: 0.62, sz: 0.68, y0: G, y1: G + 0.62, rotY: rotT, name: 'brewery-plinth' });
        addBox(scene, { material: mats.stoneLight, cx: mx + nx * 0.5, cz: mz + nz * 0.5, sx: 13.2, sy: 0.3, sz: 1.2, y0: G, y1: G + 0.3, rotY: rotT, name: 'brewery-plinth-step' });
      }
      // 銅の仕込み釜（3 基）を入口前の小広場に置く
      const copper = sharedMat('copper', () => new THREE.MeshStandardMaterial({ color: '#b97336', roughness: 0.32, metalness: 0.78, emissive: '#5a2c10', emissiveIntensity: 0.55 }));
      const copperBand = sharedMat('copperBand', () => new THREE.MeshStandardMaterial({ color: '#e0b060', roughness: 0.3, metalness: 0.7, emissive: '#6b4818', emissiveIntensity: 0.5 }));
      const kettlePositions: [number, number][] = [
        [448.0, 486.0],
        [442.5, 492.5],
        [456.5, 500.5],
      ];
      for (const [kx, kz] of kettlePositions) {
        addBox(scene, { material: mats.stoneDark, cx: kx, cz: kz, sx: 2.5, sz: 2.5, y0: G, y1: G + 1.0, name: 'kettle-plinth' });
        const body = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.12, 2.6, 16), copper);
        body.position.set(kx, G + 2.3, kz);
        body.name = 'brew-kettle-body';
        scene.add(body);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(1.02, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), copper);
        dome.position.set(kx, G + 3.6, kz);
        dome.scale.y = 0.72;
        dome.name = 'brew-kettle-dome';
        scene.add(dome);
        const band = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.07, 6, 24), copperBand);
        band.rotation.x = Math.PI / 2;
        band.position.set(kx, G + 3.35, kz);
        scene.add(band);
        const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.6, 10), copperBand);
        stack.position.set(kx, G + 4.5, kz);
        scene.add(stack);
        collision.addBoxCenter(kx, kz, 2.6, 2.6, 'brew-kettle');
        // 湯気の代わりの淡い湯気の粒
        for (let i = 0; i < 6; i++) ctx.addGold(kx + rng.range(-0.3, 0.3), G + 5.3 + i * 0.35, kz + rng.range(-0.3, 0.3));
      }
    }
    // ビール坂側（東側）のファサードの明るい窓と彩り
    addLitWindows(scene, { a: { x: 500.0, z: 470.0 }, b: { x: 506.0, z: 464.0 }, nx: 0.7, nz: 0.7, y: G + 4.2, height: 3.2, count: 2, material: mats.glowWarm, margin: 0.7, offset: 0.2, aspect: 1.2, name: 'brewery-east-window' });
    const brl = new THREE.PointLight('#ffd2a0', 520, 40, 1.4);
    brl.position.set(457, G + 5.2, 485);
    scene.add(brl);
    ctx.addPointLight(brl, 520, 360);
    const brl2 = new THREE.PointLight('#ffdfb8', 260, 30, 1.55);
    brl2.position.set(490, G + 4.5, 470);
    scene.add(brl2);
    ctx.addPointLight(brl2, 260, 180);
  }

  // ============================================================
  // R8.13: サッポロ広場（大型噴水を撤去し、黒い抽象彫刻＋低い植栽帯＋花壇のレンガ広場へ）
  // 既存の歩行ルート・ホットワインのワゴンは維持し、彫刻・花壇・ベンチの当たり判定はルートから離す。
  // ============================================================
  {
    const sqCx = 521.0;
    const sqCz = 434.0;
    const stoneTrim = sharedMat('breweryStoneTrim', () =>
      new THREE.MeshStandardMaterial({ color: '#e8dbc2', roughness: 0.72, metalness: 0.03, emissive: '#4b3d28', emissiveIntensity: 0.32 }),
    ) as THREE.Material;
    const bedBrickTex = tex.brickWall.clone();
    bedBrickTex.wrapS = THREE.RepeatWrapping;
    bedBrickTex.wrapT = THREE.RepeatWrapping;
    bedBrickTex.needsUpdate = true;
    const bedBrickMat = sharedMat('sapporoSquareBedBrick', () =>
      new THREE.MeshStandardMaterial({
        map: bedBrickTex,
        color: '#d9a08b',
        roughness: 0.86,
        metalness: 0.03,
        emissive: '#45251b',
        emissiveIntensity: 0.34,
      }),
    ) as THREE.Material;

    const inlayMat = sharedMat('sapporoSquareInlayStone', () =>
      new THREE.MeshStandardMaterial({ color: '#b8957f', roughness: 0.8, metalness: 0.04, emissive: '#3a271e', emissiveIntensity: 0.22 }),
    ) as THREE.Material;

    // ---- 敷石：外周の円形レンガ＋ローズストーンのメダリオン＋石のリングと放射帯 ----
    {
      const outerTex = tex.brickPaving.clone();
      outerTex.wrapS = THREE.RepeatWrapping;
      outerTex.wrapT = THREE.RepeatWrapping;
      outerTex.repeat.set(5.2, 5.2);
      outerTex.needsUpdate = true;
      const outerMat = new THREE.MeshStandardMaterial({
        map: outerTex,
        color: '#ceb39b',
        roughness: 0.8,
        metalness: 0.05,
        emissive: '#2a1b13',
        emissiveIntensity: 0.2,
      });
      const outer = new THREE.Mesh(new THREE.CircleGeometry(10.9, 56), outerMat);
      outer.rotation.x = -Math.PI / 2;
      outer.position.set(sqCx, G + 0.016, sqCz);
      outer.name = 'sapporo-square-paving-outer';
      scene.add(outer);

      const outerRing = new THREE.Mesh(new THREE.RingGeometry(10.86, 11.08, 64), inlayMat);
      outerRing.rotation.x = -Math.PI / 2;
      outerRing.position.set(sqCx, G + 0.024, sqCz);
      outerRing.name = 'sapporo-square-paving-outer-ring';
      scene.add(outerRing);

      const innerTex = tex.stonePaving.clone();
      innerTex.wrapS = THREE.RepeatWrapping;
      innerTex.wrapT = THREE.RepeatWrapping;
      innerTex.repeat.set(3.2, 3.2);
      innerTex.needsUpdate = true;
      const innerMat = new THREE.MeshStandardMaterial({
        map: innerTex,
        color: '#c8ab93',
        roughness: 0.78,
        metalness: 0.05,
        emissive: '#3a281c',
        emissiveIntensity: 0.22,
      });
      const inner = new THREE.Mesh(new THREE.CircleGeometry(5.65, 48), innerMat);
      inner.rotation.x = -Math.PI / 2;
      inner.position.set(sqCx, G + 0.022, sqCz);
      inner.name = 'sapporo-square-paving-inner';
      scene.add(inner);

      const innerRing = new THREE.Mesh(new THREE.RingGeometry(5.56, 5.7, 56), inlayMat);
      innerRing.rotation.x = -Math.PI / 2;
      innerRing.position.set(sqCx, G + 0.028, sqCz);
      innerRing.name = 'sapporo-square-paving-inner-ring';
      scene.add(innerRing);

      // 8 本の放射状の石帯（外周とメダリオンの境を飾る）
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const rr = 8.25;
        addBox(scene, {
          material: inlayMat,
          cx: sqCx + Math.cos(ang) * rr,
          cz: sqCz + Math.sin(ang) * rr,
          sx: 4.95,
          sy: 0.03,
          sz: 0.16,
          y0: G + 0.018,
          y1: G + 0.048,
          rotY: -ang,
          name: 'sapporo-square-paving-spoke',
        });
      }
    }

    // ---- 中央の黒い抽象彫刻（石の台座＋削り出したような石の主塊＋黒い岩＋三日月形の金属） ----
    const sculptureBaseY = G + 0.59;
    {
      const stoneMat = sharedMat('sapporoSculptureStone', () =>
        new THREE.MeshStandardMaterial({
          color: '#3c3b3a',
          roughness: 0.84,
          metalness: 0.18,
          emissive: '#1b1a18',
          emissiveIntensity: 0.22,
          flatShading: true,
          envMap: tex.nightEnv,
          envMapIntensity: 0.35,
        }),
      ) as THREE.Material;
      const darkMat = sharedMat('sapporoSculptureBasalt', () =>
        new THREE.MeshStandardMaterial({
          color: '#242526',
          roughness: 0.74,
          metalness: 0.25,
          emissive: '#101011',
          emissiveIntensity: 0.25,
          flatShading: true,
        }),
      ) as THREE.Material;
      const bronzeMat = sharedMat('sapporoSculptureBronze', () =>
        new THREE.MeshStandardMaterial({
          color: '#3c352d',
          roughness: 0.28,
          metalness: 0.82,
          emissive: '#2a1f14',
          emissiveIntensity: 0.4,
          envMap: tex.nightEnv,
          envMapIntensity: 0.9,
        }),
      ) as THREE.Material;

      // 八角形の二段台座（石の台座＋明るい石の縁）
      const plinth1 = new THREE.Mesh(new THREE.CylinderGeometry(3.35, 3.52, 0.28, 8), mats.stoneDark);
      plinth1.rotation.y = Math.PI / 8;
      plinth1.position.set(sqCx, G + 0.14, sqCz);
      plinth1.name = 'sapporo-sculpture-plinth-lower';
      scene.add(plinth1);
      const plinth2 = new THREE.Mesh(new THREE.CylinderGeometry(2.95, 3.08, 0.24, 8), mats.stoneDark);
      plinth2.rotation.y = Math.PI / 8;
      plinth2.position.set(sqCx, G + 0.4, sqCz);
      plinth2.name = 'sapporo-sculpture-plinth-upper';
      scene.add(plinth2);
      const plinthCap = new THREE.Mesh(new THREE.CylinderGeometry(2.97, 3.01, 0.07, 24), stoneTrim);
      plinthCap.position.set(sqCx, G + 0.555, sqCz);
      plinthCap.name = 'sapporo-sculpture-plinth-cap';
      scene.add(plinthCap);

      // 主塊（下段・上段）と、わりばし状に立てた欠片
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.34, 1.78, 6, 1), stoneMat);
      lower.scale.z = 0.66;
      lower.rotation.y = 0.35;
      lower.position.set(sqCx - 0.35, sculptureBaseY + 0.89, sqCz + 0.1);
      lower.name = 'sapporo-sculpture-monolith-lower';
      scene.add(lower);

      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.95, 2.95, 6, 1), stoneMat);
      upper.scale.z = 0.62;
      upper.rotation.y = 0.55;
      upper.position.set(sqCx - 0.18, sculptureBaseY + 1.78 + 1.475, sqCz + 0.14);
      upper.name = 'sapporo-sculpture-monolith-upper';
      scene.add(upper);

      const shard = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), stoneMat);
      shard.scale.set(0.66, 1.62, 0.58);
      shard.rotation.y = 0.9;
      shard.position.set(sqCx + 0.55, sculptureBaseY + 1.62, sqCz + 0.35);
      shard.name = 'sapporo-sculpture-monolith-shard';
      scene.add(shard);

      // 手前の黒い岩（不定形）
      const blackRock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), darkMat);
      blackRock.scale.set(1.42, 1.04, 1.22);
      blackRock.rotation.set(0.08, 0.7, -0.06, 'YXZ');
      blackRock.position.set(sqCx + 1.95, sculptureBaseY + 0.9, sqCz + 0.18);
      blackRock.name = 'sapporo-sculpture-black-rock';
      scene.add(blackRock);

      // 三日月形の金属（大きい弧＋小さい弧）
      const crescent = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.125, 8, 28, Math.PI * 1.18), bronzeMat);
      crescent.position.set(sqCx - 0.18, sculptureBaseY + 4.92, sqCz + 0.12);
      crescent.rotation.set(-0.18, -0.55, 0.82, 'YXZ');
      crescent.name = 'sapporo-sculpture-crescent-main';
      scene.add(crescent);
      const crescent2 = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.09, 6, 22, Math.PI * 1.12), bronzeMat);
      crescent2.position.set(sqCx - 0.95, sculptureBaseY + 4.3, sqCz + 0.3);
      crescent2.rotation.set(0.12, -0.45, -0.55, 'YXZ');
      crescent2.name = 'sapporo-sculpture-crescent-small';
      scene.add(crescent2);

      // 台座の縁に載る雪だまり
      const baseSnow: InstanceItem[] = [];
      const snowRng = createRng(8131);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + 0.25;
        const rr = snowRng.range(2.5, 3.15);
        baseSnow.push({
          x: sqCx + Math.cos(a) * rr,
          y: G + 0.62,
          z: sqCz + Math.sin(a) * rr,
          sx: snowRng.range(0.34, 0.62),
          sy: snowRng.range(0.07, 0.13),
          sz: snowRng.range(0.3, 0.5),
          rotY: a,
        });
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), baseSnow, 'sapporo-sculpture-snow');

      // 彫刻まわりの低い黒い車止め（8 本）
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const bx = sqCx + Math.cos(a) * 5.25;
        const bz = sqCz + Math.sin(a) * 5.25;
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.72, 8), mats.metalDark);
        post.position.set(bx, G + 0.36, bz);
        post.name = 'sapporo-sculpture-bollard';
        scene.add(post);
        const band = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 8), mats.metalBrass);
        band.position.set(bx, G + 0.64, bz);
        band.name = 'sapporo-sculpture-bollard-band';
        scene.add(band);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), mats.metalDark);
        cap.scale.y = 0.55;
        cap.position.set(bx, G + 0.74, bz);
        cap.name = 'sapporo-sculpture-bollard-cap';
        scene.add(cap);
        collision.addBoxCenter(bx, bz, 0.26, 0.26, 'sapporo-sculpture-bollard');
      }
      collision.addBoxCenter(sqCx, sqCz, 7.2, 7.2, 'sapporo-sculpture');
    }

    // ---- 低い植栽帯・花壇の共通ヘルパー ----
    const addBed = (
      cx: number,
      cz: number,
      w: number,
      d: number,
      rotY: number,
      seed: number,
      opts: { treeHeight?: number; treeLights?: number; leafScale?: number; flowerCount?: number } = {},
    ): void => {
      addBox(scene, { material: bedBrickMat, cx, cz, sx: w, sy: 0.56, sz: d, y0: G, y1: G + 0.56, rotY, name: 'sapporo-square-bed' });
      addBox(scene, { material: mats.creamStone, cx, cz, sx: w + 0.16, sy: 0.1, sz: d + 0.16, y0: G + 0.52, y1: G + 0.62, rotY, name: 'sapporo-square-bed-cap' });
      addBox(scene, { material: mats.foliageLit, cx, cz, sx: w - 0.35, sy: 0.24, sz: d - 0.35, y0: G + 0.6, y1: G + 0.84, rotY, name: 'sapporo-square-bed-greens' });
      const rngBed = createRng(seed);
      const nFlowers = opts.flowerCount ?? Math.max(6, Math.round(w * 2.2));
      const c = Math.cos(rotY);
      const s = Math.sin(rotY);
      const bedSnow: InstanceItem[] = [];
      for (let k = 0; k < 4; k++) {
        const lx = (k / 3 - 0.5) * (w - 0.9);
        const lz = ((k % 2) - 0.5) * d * 0.3;
        bedSnow.push({
          x: cx + lx * c + lz * s,
          y: G + 0.85,
          z: cz - lx * s + lz * c,
          sx: rngBed.range(0.6, 0.95),
          sy: 0.08,
          sz: rngBed.range(0.36, 0.48),
          rotY,
        });
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), bedSnow, 'sapporo-square-bed-snow');
      for (let k = 0; k < nFlowers; k++) {
        const lx = ((k + 0.5) / nFlowers - 0.5) * (w - 0.65) + rngBed.range(-0.12, 0.12);
        const lz = ((k % 3) - 1) * d * 0.23 + rngBed.range(-0.08, 0.08);
        const fx = cx + lx * c + lz * s;
        const fz = cz - lx * s + lz * c;
        if (k % 3 === 0) ctx.addRed(fx, G + 0.91, fz);
        else if (k % 3 === 1) ctx.addGold(fx, G + 0.92, fz);
        else ctx.addSparkle(fx, G + 0.93, fz);
      }
      if (opts.treeHeight) {
        props.addTree({
          x: cx,
          z: cz,
          baseY: G,
          height: opts.treeHeight,
          style: 'evergreen',
          lights: opts.treeLights ?? 56,
          seed: seed + 101,
          leafScale: opts.leafScale ?? 0.7,
        });
        ctx.addSparkle(cx, G + opts.treeHeight + 0.15, cz);
      }
      const hx = Math.abs(c) * (w / 2) + Math.abs(s) * (d / 2);
      const hz = Math.abs(s) * (w / 2) + Math.abs(c) * (d / 2);
      collision.addBoxCenter(cx, cz, hx * 2 + 0.08, hz * 2 + 0.08, 'sapporo-square-bed');
    };

    // ブリュワリー棟の前の植栽帯（入口は避け、3 ベイの前に置く）
    const wingFb = (d: number, out: number): { x: number; z: number } => ({
      x: 470.4 + Math.SQRT1_2 * d + Math.SQRT1_2 * out,
      z: 427.8 + Math.SQRT1_2 * d - Math.SQRT1_2 * out,
    });
    {
      const b1 = wingFb(10.25, 5.35);
      addBed(b1.x, b1.z, 5.0, 1.8, -Math.PI / 4, 8141, { treeHeight: 4.3, treeLights: 60, leafScale: 0.7 });
      const b2 = wingFb(30.73, 5.35);
      addBed(b2.x, b2.z, 4.8, 1.75, -Math.PI / 4, 8142, { flowerCount: 16 });
      const b3 = wingFb(44.4, 5.35);
      addBed(b3.x, b3.z, 4.6, 1.75, -Math.PI / 4, 8143, { treeHeight: 4.1, treeLights: 56, leafScale: 0.68 });
    }
    // 彫刻の西側（奥と手前）の花壇
    addBed(sqCx - 6.7, sqCz - 5.6, 3.6, 1.45, -Math.PI / 4, 8144, { flowerCount: 12 });
    addBed(sqCx - 6.7, sqCz + 5.6, 3.6, 1.45, -Math.PI / 4, 8145, { flowerCount: 12 });
    // 北側の縁の植栽帯（歩行ルートの北側に離して置く）
    addBed(480.5, 402.4, 5.0, 1.7, 0, 8146, { treeHeight: 4.2, treeLights: 58, leafScale: 0.68 });
    addBed(502.5, 402.4, 4.8, 1.7, 0, 8147, { flowerCount: 14 });

    // ---- 彫刻を囲むベンチと街灯、既存の常緑イルミネーション ----
    for (const [bx, bz] of [[494.0, 432.0], [509.0, 419.5], [514.0, 450.0], [524.5, 456.0]] as [number, number][]) {
      props.addBench(bx, bz, Math.atan2(sqCx - bx, sqCz - bz), G);
      collision.addBoxCenter(bx, bz, 1.4, 1.4, 'sapporo-square-bench');
    }
    props.addLamp({ x: 509.5, z: 423.5, baseY: G, height: 4.6 });
    props.addLamp({ x: 508.5, z: 453.5, baseY: G, height: 4.6 });
    props.addLamp({ x: 496.5, z: 416.5, baseY: G, height: 4.6 });
    for (const [tx, tz, seed] of [
      [513.0, 404.0, 6101],
      [528.0, 405.0, 6102],
      [534.0, 445.0, 6103],
      [508.0, 450.0, 6104],
    ] as [number, number, number][]) {
      props.addTree({ x: tx, z: tz, baseY: G, height: 6.8 + (seed % 3) * 0.7, style: 'evergreen', lights: 128, seed, leafScale: 0.98 });
    }
    for (const [tx, tz, th, seed] of [[510.0, 421.0, 4.1, 6121], [509.5, 444.0, 4.4, 6122]] as [number, number, number, number][]) {
      props.addTree({ x: tx, z: tz, baseY: G, height: th, style: 'evergreen', lights: 82, seed, leafScale: 0.8 });
      ctx.addSparkle(tx, G + th + 0.15, tz);
    }
    // 広場の雪だまり（彫刻・花壇・ルートを避けて配置）
    {
      const snowItems: InstanceItem[] = [];
      for (const [sx, sz, w] of [[488.0, 424.5, 1.05], [534.0, 424.0, 0.85], [497.0, 458.5, 0.95], [534.5, 457.0, 0.9], [511.0, 463.5, 0.95], [473.0, 424.0, 0.9]] as [number, number, number][]) {
        snowItems.push({ x: sx, y: G + 0.1, z: sz, sx: w, sy: 0.22, sz: w * 0.75, rotY: sx * 0.3 });
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), snowItems, 'sapporo-snow-piles');
    }
    // 彫刻と広場を照らす暖色の点光源（噴水用の青白いライトは撤去）
    const fl = new THREE.PointLight('#ffe0b8', 90, 36, 1.75);
    fl.position.set(sqCx, G + 10.5, sqCz);
    scene.add(fl);
    ctx.addPointLight(fl, 90, 55);
    addLightPool(scene, tex.glow, sqCx, G + 0.085, sqCz, 9.5, 9.5, '#ffcc99', 0.006);

    // ホットワインのワゴン（創作の屋台）。広場の西寄りに置き、ヒーロー 7 の右手前に見える
    {
      const wx = 502.0;
      const wz = 434.0;
      const wRot = 2.07; // 正面を北東（カメラ側）へ
      const sideX = Math.cos(wRot);
      const sideZ = -Math.sin(wRot);
      const frontX = Math.sin(wRot);
      const frontZ = Math.cos(wRot);
      const wAt = (along: number, out: number, y: number): { x: number; y: number; z: number } => ({ x: wx + sideX * along + frontX * out, y, z: wz + sideZ * along + frontZ * out });
      for (const along of [-1.75, 1.75]) {
        const wh = wAt(along, 0, G + 0.52);
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.52, 0.16, 16), mats.woodDark);
        wheel.position.set(wh.x, wh.y, wh.z);
        wheel.rotation.set(0, wRot, Math.PI / 2, 'YXZ');
        wheel.name = 'sapporo-wagon-wheel';
        scene.add(wheel);
        const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.2, 10), mats.metalBrass);
        hub.position.set(wh.x, wh.y, wh.z);
        hub.rotation.set(0, wRot, Math.PI / 2, 'YXZ');
        scene.add(hub);
      }
      addBox(scene, { material: mats.woodDark, cx: wx, cz: wz, sx: 4.1, sy: 2.1, sz: 2.2, y0: G + 0.55, y1: G + 2.65, rotY: wRot, name: 'sapporo-wagon-body' });
      const counter = wAt(0, 1.28, G + 1.88);
      addBox(scene, { material: mats.creamStone, cx: counter.x, cz: counter.z, sx: 4.5, sy: 0.16, sz: 0.55, y0: G + 1.8, y1: G + 1.96, rotY: wRot, name: 'sapporo-wagon-counter' });
      const winP = wAt(0, 1.12, G + 2.02);
      addPlane(scene, mats.shop_wineShop, 2.9, 1.1, winP.x, winP.y, winP.z, wRot, 0, 'sapporo-wagon-front');
      const roofP = wAt(0, 0.12, G + 3.05);
      addBox(scene, { material: mats.roofRed, cx: roofP.x, cz: roofP.z, sx: 5.1, sy: 0.14, sz: 3.15, y0: G + 2.98, y1: G + 3.12, rotY: wRot, name: 'sapporo-wagon-awning' });
      const valP = wAt(0, 1.72, G + 2.78);
      addBox(scene, { material: mats.woodDark, cx: valP.x, cz: valP.z, sx: 4.9, sy: 0.32, sz: 0.06, y0: G + 2.62, y1: G + 2.94, rotY: wRot, name: 'sapporo-wagon-valance' });
      const snowRoof = wAt(0, 0.12, G + 3.14);
      addBox(scene, { material: sharedSnowMat(), cx: snowRoof.x, cz: snowRoof.z, sx: 4.8, sy: 0.12, sz: 2.95, y0: G + 3.12, y1: G + 3.24, rotY: wRot, name: 'sapporo-wagon-snow' });
      for (const along of [-2.1, 2.1]) {
        const post = wAt(along, 1.55, G + 1.55);
        addBox(scene, { material: mats.metalBrass, cx: post.x, cz: post.z, sx: 0.08, sy: 2.9, sz: 0.08, y0: G, y1: G + 2.9, rotY: wRot, name: 'sapporo-wagon-post' });
        const lan = wAt(along, 1.2, G + 2.65);
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), mats.glowSoft);
        globe.position.set(lan.x, lan.y, lan.z);
        globe.name = 'sapporo-wagon-lantern';
        scene.add(globe);
        ctx.addSparkle(lan.x, lan.y, lan.z);
      }
      const signP = wAt(0, 1.78, G + 3.1);
      addGardenSign(ctx, 'hotWine', 2.4, 0.52, signP.x, signP.y, signP.z, wRot);
      for (let i = 0; i <= 16; i++) {
        const tt = (i / 16 - 0.5) * 4.85;
        const lp = wAt(tt, 1.78, G + 2.7);
        ctx.addGold(lp.x, lp.y, lp.z);
        if (i % 4 === 0) ctx.addSparkle(lp.x, lp.y + 0.03, lp.z);
      }
      for (const [along, out] of [[2.55, 0.9], [2.95, 0.1]] as [number, number][]) {
        const bp = wAt(along, out, G + 0.55);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 1.1, 14), mats.woodDark);
        barrel.position.set(bp.x, G + 0.55, bp.z);
        barrel.name = 'sapporo-wagon-barrel';
        scene.add(barrel);
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.035, 5, 18), mats.metalBrass);
        band.rotation.x = Math.PI / 2;
        band.position.set(bp.x, G + 0.82, bp.z);
        scene.add(band);
        for (let k = 0; k < 5; k++) ctx.addGold(bp.x + Math.cos(k * 1.3) * 0.36, G + 1.12, bp.z + Math.sin(k * 1.3) * 0.36);
      }
      collision.addBoxCenter(wx, wz, 4.6, 3.4, 'sapporo-wagon');
    }

  }

  // ============================================================
  // R8.13: サッポロ本社の北東ファサードに、赤レンガの歴史的なブリュワリー棟・角塔屋・屋根を重ねる
  // 既存の建物外形（SAPPORO_HQ_POLY）と当たり判定は維持し、張り出し分だけ壁で囲う。
  // ============================================================
  {
    const a = { x: 470.4, z: 427.8 };
    const b = { x: 508.5, z: 466.3 };
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const bLen = Math.hypot(dx, dz);
    const tx = dx / bLen;
    const tz = dz / bLen;
    const nx = tz;
    const nz = -tx;
    const nRot = Math.atan2(nx, nz);
    const faceRot = -Math.atan2(tz, tx);
    const fb = (d: number, out: number): { x: number; z: number } => ({ x: a.x + tx * d + nx * out, z: a.z + tz * d + nz * out });
    const stoneTrim = sharedMat('breweryStoneTrim', () =>
      new THREE.MeshStandardMaterial({ color: '#e8dbc2', roughness: 0.72, metalness: 0.03, emissive: '#4b3d28', emissiveIntensity: 0.32 }),
    ) as THREE.Material;
    const tealAwning = sharedMat('breweryAwningTeal', () =>
      new THREE.MeshStandardMaterial({ color: '#1f938a', roughness: 0.66, metalness: 0.05, emissive: '#0d3c3a', emissiveIntensity: 0.5 }),
    ) as THREE.Material;

    // 赤レンガの壁（既存の brickWall を複製し、塔・棟で繰り返し回数を変える）
    const brickTex = tex.brickWall.clone();
    brickTex.wrapS = THREE.RepeatWrapping;
    brickTex.wrapT = THREE.RepeatWrapping;
    brickTex.needsUpdate = true;
    const breweryBrickMat = sharedMat('breweryWingBrick', () =>
      new THREE.MeshStandardMaterial({
        map: brickTex,
        color: '#ffd6bd',
        roughness: 0.9,
        emissive: '#522916',
        emissiveIntensity: 0.46,
        side: THREE.DoubleSide,
      }),
    ) as THREE.Material;
    const towerTex = tex.brickWall.clone();
    towerTex.wrapS = THREE.RepeatWrapping;
    towerTex.wrapT = THREE.RepeatWrapping;
    towerTex.repeat.set(2.4, 18);
    towerTex.needsUpdate = true;
    const towerBrickMat = sharedMat('breweryTowerBrick', () =>
      new THREE.MeshStandardMaterial({
        map: towerTex,
        color: '#ffd6bd',
        roughness: 0.9,
        emissive: '#522916',
        emissiveIntensity: 0.46,
      }),
    ) as THREE.Material;
    const roofMat = sharedMat('breweryRoofSlate', () =>
      new THREE.MeshStandardMaterial({
        color: '#374b47',
        roughness: 0.58,
        metalness: 0.24,
        emissive: '#1d2b27',
        emissiveIntensity: 0.38,
        side: THREE.DoubleSide,
      }),
    ) as THREE.Material;

    const wingD0 = 0.0;
    const wingD1 = 47.8;
    const wingOut = 2.7;
    const wingH = 12.8;
    const bayCount = 7;
    const bayW = wingD1 / bayCount;
    const archGlassMats = [mats.windowWarm, mats.windowWarm2, mats.windowDim, mats.windowCool, mats.windowWarm2, mats.windowWarm, mats.windowDim];

    const addPolyMesh = (points: [number, number, number][], material: THREE.Material, name: string): void => {
      const geo = new THREE.BufferGeometry();
      const pos: number[] = [];
      const uvs: number[] = [];
      const idx: number[] = [];
      for (const p of points) {
        pos.push(p[0], p[1], p[2]);
        uvs.push(0, 0);
      }
      for (let i = 1; i < points.length - 1; i++) idx.push(0, i, i + 1);
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = name;
      scene.add(mesh);
    };

    // アーチ窓（ガラス、半円欄間、石の枠・迫り石、木の十字桟）を四面・各ベイに共通で置く
    const addArchAt = (
      cx: number,
      cz: number,
      txv: number,
      tzv: number,
      nxv: number,
      nzv: number,
      yBottom: number,
      w: number,
      hRect: number,
      glassMat: THREE.Material,
      name: string,
    ): void => {
      const rot = Math.atan2(nxv, nzv);
      const boxRot = -Math.atan2(tzv, txv);
      const r = w / 2;
      addPlane(scene, glassMat, w, hRect, cx + nxv * 0.06, yBottom + hRect / 2, cz + nzv * 0.06, rot, 0, `${name}-glass`);
      const fan = new THREE.Mesh(new THREE.CircleGeometry(r, 20, 0, Math.PI), glassMat);
      fan.position.set(cx + nxv * 0.06, yBottom + hRect, cz + nzv * 0.06);
      fan.rotation.y = rot;
      fan.renderOrder = 1;
      fan.name = `${name}-fanlight`;
      scene.add(fan);
      for (const side of [-1, 1]) {
        addBox(scene, {
          material: stoneTrim,
          cx: cx + txv * side * (r + 0.1) + nxv * 0.16,
          cz: cz + tzv * side * (r + 0.1) + nzv * 0.16,
          sx: 0.2,
          sy: hRect + 0.16,
          sz: 0.26,
          y0: yBottom - 0.05,
          y1: yBottom + hRect + 0.11,
          rotY: boxRot,
          name: `${name}-jamb`,
        });
      }
      addBox(scene, {
        material: stoneTrim,
        cx: cx + nxv * 0.14,
        cz: cz + nzv * 0.14,
        sx: w + 0.52,
        sy: 0.16,
        sz: 0.32,
        y0: yBottom - 0.15,
        y1: yBottom + 0.01,
        rotY: boxRot,
        name: `${name}-sill`,
      });
      const arch = new THREE.Mesh(new THREE.TorusGeometry(r + 0.08, 0.1, 6, 18, Math.PI), stoneTrim);
      arch.position.set(cx + nxv * 0.17, yBottom + hRect, cz + nzv * 0.17);
      arch.rotation.y = rot;
      arch.name = `${name}-arch`;
      scene.add(arch);
      addBox(scene, {
        material: stoneTrim,
        cx: cx + nxv * 0.2,
        cz: cz + nzv * 0.2,
        sx: 0.27,
        sy: 0.3,
        sz: 0.24,
        y0: yBottom + hRect + r - 0.02,
        y1: yBottom + hRect + r + 0.28,
        rotY: boxRot,
        name: `${name}-keystone`,
      });
      addBox(scene, {
        material: mats.woodDark,
        cx: cx + nxv * 0.085,
        cz: cz + nzv * 0.085,
        sx: 0.055,
        sy: hRect,
        sz: 0.05,
        y0: yBottom,
        y1: yBottom + hRect,
        rotY: boxRot,
        name: `${name}-mullion`,
      });
      addBox(scene, {
        material: mats.woodDark,
        cx: cx + nxv * 0.085,
        cz: cz + nzv * 0.085,
        sx: w,
        sy: 0.055,
        sz: 0.05,
        y0: yBottom + hRect * 0.62,
        y1: yBottom + hRect * 0.62 + 0.055,
        rotY: boxRot,
        name: `${name}-transom`,
      });
    };

    // ---- 赤レンガのブリュワリー棟（北東ファサードに沿って 2.7m 張り出す） ----
    const wingPts = [fb(wingD0, 0), fb(wingD1, 0), fb(wingD1, wingOut), fb(wingD0, wingOut)];
    addPrism(scene, {
      pts: wingPts,
      y0: G,
      y1: G + wingH,
      side: breweryBrickMat,
      top: mats.roofDark,
      topCap: false,
      uScale: 1.6,
      uvScale: [1, 5.4],
      name: 'brewery-wing',
    });
    {
      const plinth = fb(wingD1 / 2, wingOut + 0.06);
      addBox(scene, { material: mats.stoneDark, cx: plinth.x, cz: plinth.z, sx: wingD1 + 0.35, sy: 0.92, sz: 0.36, y0: G, y1: G + 0.92, rotY: faceRot, name: 'brewery-wing-plinth' });
      const belt = fb(wingD1 / 2, wingOut + 0.08);
      addBox(scene, { material: stoneTrim, cx: belt.x, cz: belt.z, sx: wingD1 + 0.3, sy: 0.38, sz: 0.4, y0: G + 10.62, y1: G + 11.0, rotY: faceRot, name: 'brewery-wing-belt' });
      const cornice = fb(wingD1 / 2, wingOut + 0.1);
      addBox(scene, { material: stoneTrim, cx: cornice.x, cz: cornice.z, sx: wingD1 + 0.58, sy: 0.54, sz: 0.72, y0: G + wingH - 0.38, y1: G + wingH + 0.16, rotY: faceRot, name: 'brewery-wing-cornice' });
    }
    const shopKeys = ['wineShop', 'lumi', 'pan', '', 'kasa', 'mimosa', 'record'];
    for (let i = 0; i < bayCount; i++) {
      const dCenter = (i + 0.5) * bayW;
      const center = fb(dCenter, wingOut);
      if (i > 0) {
        const pp = fb(i * bayW, wingOut + 0.05);
        addBox(scene, { material: stoneTrim, cx: pp.x, cz: pp.z, sx: 0.56, sy: 10.1, sz: 0.46, y0: G + 0.92, y1: G + 11.02, rotY: faceRot, name: 'brewery-wing-pilaster' });
        addBox(scene, { material: stoneTrim, cx: pp.x, cz: pp.z, sx: 0.74, sy: 0.42, sz: 0.56, y0: G + 0.55, y1: G + 0.97, rotY: faceRot, name: 'brewery-wing-pilaster-base' });
        addBox(scene, { material: stoneTrim, cx: pp.x, cz: pp.z, sx: 0.72, sy: 0.34, sz: 0.54, y0: G + 10.35, y1: G + 10.69, rotY: faceRot, name: 'brewery-wing-pilaster-cap' });
      }
      addArchAt(center.x, center.z, tx, tz, nx, nz, G + 6.15, 2.0, 3.15, i === 3 ? mats.windowWarm : archGlassMats[i % archGlassMats.length], 'brewery-wing-arch');

      if (i === 3) {
        // 中央玄関: 大きなアーチ扉＋白い庇
        const doorBottom = G + 0.95;
        const doorH = 4.0;
        addPlane(scene, mats.windowWarm, 3.3, doorH, center.x + nx * 0.06, doorBottom + doorH / 2, center.z + nz * 0.06, nRot, 0, 'brewery-wing-entrance-doors');
        const fan = new THREE.Mesh(new THREE.CircleGeometry(1.65, 22, 0, Math.PI), mats.glowWarm);
        fan.position.set(center.x + nx * 0.06, doorBottom + doorH, center.z + nz * 0.06);
        fan.rotation.y = nRot;
        fan.name = 'brewery-wing-entrance-fanlight';
        scene.add(fan);
        for (const side of [-1, 1]) {
          addBox(scene, {
            material: stoneTrim,
            cx: center.x + tx * side * 1.82 + nx * 0.15,
            cz: center.z + tz * side * 1.82 + nz * 0.15,
            sx: 0.32,
            sy: 4.15,
            sz: 0.42,
            y0: G + 0.78,
            y1: G + 4.93,
            rotY: faceRot,
            name: 'brewery-wing-entrance-jamb',
          });
          addBox(scene, {
            material: mats.woodDark,
            cx: center.x + tx * side * 0.62 + nx * 0.1,
            cz: center.z + tz * side * 0.62 + nz * 0.1,
            sx: 0.1,
            sy: doorH,
            sz: 0.12,
            y0: doorBottom,
            y1: doorBottom + doorH,
            rotY: faceRot,
            name: 'brewery-wing-door-frame',
          });
        }
        const eaveArch = new THREE.Mesh(new THREE.TorusGeometry(1.82, 0.16, 6, 24, Math.PI), stoneTrim);
        eaveArch.position.set(center.x + nx * 0.18, doorBottom + doorH, center.z + nz * 0.18);
        eaveArch.rotation.y = nRot;
        eaveArch.name = 'brewery-wing-entrance-arch';
        scene.add(eaveArch);
        const canC = fb(dCenter, wingOut + 1.1);
        addBox(scene, { material: stoneTrim, cx: canC.x, cz: canC.z, sx: 5.15, sy: 0.24, sz: 2.2, y0: G + 5.35, y1: G + 5.59, rotY: faceRot, name: 'brewery-wing-entrance-canopy' });
        const canFront = fb(dCenter, wingOut + 2.16);
        const rounded = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 5.2, 10), stoneTrim);
        rounded.position.set(canFront.x, G + 5.45, canFront.z);
        rounded.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(tx, 0, tz));
        rounded.name = 'brewery-wing-entrance-canopy-edge';
        scene.add(rounded);
        const glowStrip = fb(dCenter, wingOut + 1.25);
        addBox(scene, { material: mats.glowWarm, cx: glowStrip.x, cz: glowStrip.z, sx: 3.7, sy: 0.06, sz: 0.1, y0: G + 5.27, y1: G + 5.33, rotY: faceRot, name: 'brewery-wing-entrance-canopy-light' });
        for (const off of [-1.7, 0, 1.7]) {
          const lp = fb(dCenter + off, wingOut + 1.72);
          const g = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), mats.glowSoft);
          g.position.set(lp.x, G + 5.27, lp.z);
          g.name = 'brewery-wing-entrance-downlight';
          scene.add(g);
          ctx.addSparkle(lp.x, G + 5.24, lp.z);
        }
      } else {
        const shopMat = mats[`shop_${shopKeys[i]}`] ?? mats.shop_lumi;
        addPlane(scene, shopMat, 4.55, 3.15, center.x + nx * 0.055, G + 2.55, center.z + nz * 0.055, nRot, 0, 'brewery-wing-shopfront');
        for (const side of [-1, 1]) {
          addBox(scene, {
            material: mats.woodDark,
            cx: center.x + tx * side * 2.38 + nx * 0.12,
            cz: center.z + tz * side * 2.38 + nz * 0.12,
            sx: 0.2,
            sy: 3.35,
            sz: 0.26,
            y0: G + 0.92,
            y1: G + 4.27,
            rotY: faceRot,
            name: 'brewery-wing-shop-post',
          });
        }
        addBox(scene, { material: stoneTrim, cx: center.x + nx * 0.1, cz: center.z + nz * 0.1, sx: 4.9, sy: 0.16, sz: 0.3, y0: G + 0.92, y1: G + 1.08, rotY: faceRot, name: 'brewery-wing-shop-sill' });
        const awBox = fb(dCenter, wingOut + 0.75);
        addBox(scene, { material: tealAwning, cx: awBox.x, cz: awBox.z, sx: 4.95, sy: 0.14, sz: 1.55, y0: G + 4.33, y1: G + 4.47, rotY: faceRot, name: 'brewery-wing-awning' });
        const val = fb(dCenter, wingOut + 1.46);
        addBox(scene, { material: tealAwning, cx: val.x, cz: val.z, sx: 4.95, sy: 0.32, sz: 0.06, y0: G + 3.96, y1: G + 4.28, rotY: faceRot, name: 'brewery-wing-awning-valance' });
      }
      // ベイごとの小さなランタン（付柱の手前）
      const lampP = fb(dCenter + bayW / 2, wingOut + 0.38);
      addBox(scene, { material: mats.metalDark, cx: lampP.x, cz: lampP.z, sx: 0.07, sy: 0.07, sz: 0.36, y0: G + 4.62, y1: G + 4.69, rotY: nRot, name: 'brewery-wing-lamp-arm' });
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), mats.glowSoft);
      globe.position.set(lampP.x + nx * 0.12, G + 4.55, lampP.z + nz * 0.12);
      globe.name = 'brewery-wing-lantern';
      scene.add(globe);
      ctx.addSparkle(globe.position.x, globe.position.y, globe.position.z);
    }
    // 両端の付柱
    for (const d of [0.0, wingD1]) {
      const ep = fb(d, wingOut + 0.05);
      addBox(scene, { material: stoneTrim, cx: ep.x, cz: ep.z, sx: 0.56, sy: 10.1, sz: 0.48, y0: G + 0.92, y1: G + 11.02, rotY: faceRot, name: 'brewery-wing-end-pilaster' });
    }
    // 入口上の看板（創作名）とコーニス電飾
    {
      const signC = fb(wingD1 / 2, wingOut + 0.36);
      addBox(scene, { material: mats.woodDark, cx: signC.x - nx * 0.1, cz: signC.z - nz * 0.1, sx: 5.05, sy: 1.36, sz: 0.12, y0: G + 11.1, y1: G + 12.46, rotY: faceRot, name: 'brewery-wing-sign-backing' });
      addGardenSign(ctx, 'brewery', 4.8, 1.2, signC.x, G + 11.78, signC.z, nRot);
      for (let i = 0; i <= 48; i++) {
        const d = (i / 48) * wingD1;
        const p = fb(d, wingOut + 0.5);
        ctx.addGold(p.x, G + wingH + 0.16, p.z);
        if (i % 6 === 0) ctx.addSparkle(p.x, G + wingH + 0.2, p.z);
      }
    }
    // 屋根（正面の登り勾配＋短い背面）と妻壁
    {
      const eaveOut = wingOut + 0.38;
      const eaveY = G + wingH + 0.12;
      const ridgeOut = 0.65;
      const ridgeY = G + 16.15;
      const backOut = -0.55;
      const backY = G + 13.55;
      const roofPt = (d: number, out: number, y: number): [number, number, number] => {
        const p = fb(d, out);
        return [p.x, y, p.z];
      };
      addPolyMesh([roofPt(wingD0, eaveOut, eaveY), roofPt(wingD1, eaveOut, eaveY), roofPt(wingD1, ridgeOut, ridgeY), roofPt(wingD0, ridgeOut, ridgeY)], roofMat, 'brewery-wing-roof-front');
      addPolyMesh([roofPt(wingD0, ridgeOut, ridgeY), roofPt(wingD1, ridgeOut, ridgeY), roofPt(wingD1, backOut, backY), roofPt(wingD0, backOut, backY)], roofMat, 'brewery-wing-roof-back');
      addPolyMesh([roofPt(wingD0, wingOut, G + wingH), roofPt(wingD0, ridgeOut, ridgeY), roofPt(wingD0, 0, G + wingH)], mats.brick, 'brewery-wing-gable-a');
      addPolyMesh([roofPt(wingD1, wingOut, G + wingH), roofPt(wingD1, ridgeOut, ridgeY), roofPt(wingD1, 0, G + wingH)], mats.brick, 'brewery-wing-gable-b');
      const eaveMid = fb(wingD1 / 2, eaveOut - 0.02);
      addBox(scene, { material: stoneTrim, cx: eaveMid.x, cz: eaveMid.z, sx: wingD1 + 0.45, sy: 0.28, sz: 0.42, y0: G + wingH - 0.08, y1: G + wingH + 0.2, rotY: faceRot, name: 'brewery-wing-eave-fascia' });
      const snowItems: InstanceItem[] = [];
      const srng = createRng(8813);
      for (let i = 0; i < 18; i++) {
        if (srng.chance(0.18)) continue;
        const d = ((i + 0.5) / 18) * wingD1;
        const p = fb(d, eaveOut - 0.05);
        snowItems.push({ x: p.x, y: G + wingH + 0.34, z: p.z, sx: srng.range(0.45, 0.9), sy: srng.range(0.09, 0.15), sz: srng.range(0.28, 0.44), rotY: faceRot + srng.range(-0.25, 0.25) });
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), snowItems, 'brewery-wing-eave-snow');
    }
    // 角塔屋（北東端）: 赤レンガの塔身＋白い帯・隅石＋アーチ窓＋スレートの尖塔
    {
      const tSize = 4.8;
      const th = tSize / 2;
      const towerCenter = fb(50.9, 1.25);
      const towerTopY = G + 34.4;
      addBlock(scene, { cx: towerCenter.x, cz: towerCenter.z, sx: tSize, sz: tSize, y0: G, y1: towerTopY, rotY: faceRot, material: towerBrickMat, name: 'brewery-tower-shaft' });
      for (const yBand of [10.8, 20.4, 29.7]) {
        addBox(scene, { material: stoneTrim, cx: towerCenter.x, cz: towerCenter.z, sx: tSize + 0.28, sy: 0.42, sz: tSize + 0.28, y0: G + yBand, y1: G + yBand + 0.42, rotY: faceRot, name: 'brewery-tower-band' });
      }
      addBox(scene, { material: stoneTrim, cx: towerCenter.x, cz: towerCenter.z, sx: tSize + 0.7, sy: 0.62, sz: tSize + 0.7, y0: towerTopY - 0.25, y1: towerTopY + 0.37, rotY: faceRot, name: 'brewery-tower-cornice' });
      // 四隅のクォイン
      for (const su of [-1, 1]) {
        for (const sv of [-1, 1]) {
          for (let q = 0; q < 63; q++) {
            const wq = q % 2 === 0 ? 0.56 : 0.4;
            const offU = su * (th + 0.03);
            const offV = sv * (th + 0.03);
            const pos = {
              x: towerCenter.x + tx * offU + nx * offV,
              z: towerCenter.z + tz * offU + nz * offV,
            };
            addBox(scene, {
              material: stoneTrim,
              cx: pos.x,
              cz: pos.z,
              sx: wq,
              sy: 0.36,
              sz: wq,
              y0: G + 1.15 + q * 0.52,
              y1: G + 1.51 + q * 0.52,
              rotY: faceRot,
              name: 'brewery-tower-quoin',
            });
          }
        }
      }
      // 四面のアーチ窓（3段＋鐘楼の開口）
      const towerFaces: { n: { x: number; z: number }; t: { x: number; z: number } }[] = [
        { n: { x: nx, z: nz }, t: { x: tx, z: tz } },
        { n: { x: -nx, z: -nz }, t: { x: tx, z: tz } },
        { n: { x: tx, z: tz }, t: { x: nx, z: nz } },
        { n: { x: -tx, z: -tz }, t: { x: nx, z: nz } },
      ];
      const towerWindowMats = [mats.windowWarm, mats.windowDim, mats.windowCool, mats.glowWarm];
      towerFaces.forEach((face, fi) => {
        const cxw = towerCenter.x + face.n.x * th;
        const czw = towerCenter.z + face.n.z * th;
        const mat = towerWindowMats[fi % towerWindowMats.length];
        addArchAt(cxw, czw, face.t.x, face.t.z, face.n.x, face.n.z, G + 5.1, 1.55, 3.2, mat, 'brewery-tower-window-low');
        addArchAt(cxw, czw, face.t.x, face.t.z, face.n.x, face.n.z, G + 13.0, 1.55, 3.35, mat, 'brewery-tower-window-mid');
        addArchAt(cxw, czw, face.t.x, face.t.z, face.n.x, face.n.z, G + 22.0, 1.55, 3.35, fi === 0 ? mats.windowWarm : mat, 'brewery-tower-window-high');
        addArchAt(cxw, czw, face.t.x, face.t.z, face.n.x, face.n.z, G + 30.0, 2.05, 3.05, mats.roofDark, 'brewery-tower-belfry');
      });
      // 尖塔（スレート）と頂飾り
      const spireBaseY = towerTopY + 0.37;
      const spireH = 4.5;
      const spireGeo = new THREE.ConeGeometry(Math.SQRT2, 1, 4, 1);
      spireGeo.rotateY(Math.PI / 4);
      const spire = new THREE.Mesh(spireGeo, roofMat);
      spire.scale.set(tSize / 2 + 0.42, spireH, tSize / 2 + 0.42);
      spire.position.set(towerCenter.x, spireBaseY + spireH / 2, towerCenter.z);
      spire.rotation.y = faceRot;
      spire.name = 'brewery-tower-spire';
      scene.add(spire);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 1.15, 8), mats.metalBrass);
      rod.position.set(towerCenter.x, spireBaseY + spireH + 0.45, towerCenter.z);
      rod.name = 'brewery-tower-finial-rod';
      scene.add(rod);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), mats.glowGold);
      finial.position.set(towerCenter.x, spireBaseY + spireH + 1.02, towerCenter.z);
      finial.name = 'brewery-tower-finial';
      scene.add(finial);
      ctx.addSparkle(towerCenter.x, spireBaseY + spireH + 1.02, towerCenter.z);
      const towerSnow: InstanceItem[] = [];
      for (let k = 0; k < 4; k++) {
        const a2 = (k / 4) * Math.PI * 2 + 0.4;
        towerSnow.push({
          x: towerCenter.x + Math.cos(a2) * (th + 0.2),
          y: towerTopY + 0.42,
          z: towerCenter.z + Math.sin(a2) * (th + 0.2),
          sx: 0.55,
          sy: 0.1,
          sz: 0.5,
          rotY: a2,
        });
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), towerSnow, 'brewery-tower-snow');
      collision.addBoxCenter(towerCenter.x, towerCenter.z, tSize + 0.4, tSize + 0.4, 'brewery-corner-tower');
    }
    // 張り出し棟の当たり判定（前面と両端の壁。既存の建物多角形コライダーと組み合わせる）
    {
      const f0 = fb(wingD0, wingOut + 0.05);
      const f1 = fb(wingD1, wingOut + 0.05);
      collision.addWall(f0.x, f0.z, f1.x, f1.z, 'brewery-wing-front');
      const b0 = fb(wingD0, 0.0);
      const e0 = fb(wingD0, wingOut + 0.05);
      collision.addWall(b0.x, b0.z, e0.x, e0.z, 'brewery-wing-end-a');
      const b1 = fb(wingD1, 0.0);
      const e1 = fb(wingD1, wingOut + 0.05);
      collision.addWall(b1.x, b1.z, e1.x, e1.z, 'brewery-wing-end-b');
    }
    // 正面の低い花壇（店先の前を彩る。歩行ルートからは離れている）
    for (const d of [10.25, 30.74, 44.4]) {
      const c = fb(d, wingOut + 3.05);
      const bedW = 4.4;
      const bedD = 1.55;
      addBox(scene, { material: mats.brickDark, cx: c.x, cz: c.z, sx: bedW, sy: 0.58, sz: bedD, y0: G, y1: G + 0.58, rotY: faceRot, name: 'brewery-wing-front-bed' });
      addBox(scene, { material: stoneTrim, cx: c.x, cz: c.z, sx: bedW + 0.14, sy: 0.1, sz: bedD + 0.14, y0: G + 0.54, y1: G + 0.64, rotY: faceRot, name: 'brewery-wing-front-bed-cap' });
      addBox(scene, { material: mats.foliageLit, cx: c.x, cz: c.z, sx: bedW - 0.35, sy: 0.26, sz: bedD - 0.35, y0: G + 0.6, y1: G + 0.86, rotY: faceRot, name: 'brewery-wing-front-bed-greens' });
      addBox(scene, { material: sharedSnowMat(), cx: c.x, cz: c.z, sx: bedW * 0.7, sy: 0.08, sz: bedD * 0.55, y0: G + 0.86, y1: G + 0.94, rotY: faceRot, name: 'brewery-wing-front-bed-snow' });
      for (let k = 0; k < 12; k++) {
        const u = (k / 11 - 0.5) * (bedW - 0.6);
        const v = ((k % 3) - 1) * (bedD * 0.24);
        const fx = c.x + tx * u + nx * v;
        const fz = c.z + tz * u + nz * v;
        if (k % 3 === 0) ctx.addRed(fx, G + 0.92, fz);
        else ctx.addGold(fx, G + 0.92, fz);
        if (k % 4 === 0) ctx.addSparkle(fx, G + 0.98, fz);
      }
      const col = (bedW + bedD) * Math.SQRT1_2;
      collision.addBoxCenter(c.x, c.z, col, col, 'brewery-wing-front-bed');
    }
    // 小さな樽（既存の雰囲気を引き継ぐ）
    for (const [d, out] of [[4.9, 4.6], [18.0, 4.6], [37.8, 4.5]] as [number, number][]) {
      const bp = fb(d, out);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.95, 12), mats.woodDark);
      barrel.position.set(bp.x, G + 0.48, bp.z);
      barrel.name = 'brewery-front-barrel';
      scene.add(barrel);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.035, 5, 16), mats.metalBrass);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(bp.x, G + 0.74, bp.z);
      scene.add(ring);
      addBox(scene, { material: sharedSnowMat(), cx: bp.x, cz: bp.z, sx: 0.5, sy: 0.08, sz: 0.5, y0: G + 0.96, y1: G + 1.04, rotY: 0, name: 'brewery-front-barrel-snow' });
      ctx.addGold(bp.x, G + 1.06, bp.z);
      collision.addBoxCenter(bp.x, bp.z, 0.85, 0.85, 'brewery-front-barrel');
    }
  }

  // ============================================================
  // 恵比寿ガーデンプレイスタワー（基壇 22m + 高層シャフト 167m）+ 1 階ロビー（Zone G）
  // ============================================================
  {
    // 基壇（ロビーをえぐった多角形を押し出す）
    const podiumSide = makeFacadeMat(tex.glassFacade, { tint: '#ffeed8' });
    addPrism(scene, {
      pts: TOWER_SOLID_POLY,
      y0: G,
      y1: G + 22.0,
      side: podiumSide,
      top: mats.roofDark,
      uScale: 22,
      uvScale: [1.5, 1.4],
      name: 'tower-podium',
    });
    addPolygonColliders(collision, TOWER_SOLID_POLY, 'tower-podium');
    // 基壇の屋上テラス（植栽・照明・パーゴラ）
    {
      for (const [x, z] of [
        [360, 540],
        [382, 568],
        [414, 598],
        [436, 598],
        [394, 640],
      ] as [number, number][]) {
        if (pointInPolygon(x, z, TOWER_SOLID_POLY)) {
          addBox(scene, { material: mats.foliageLit, cx: x, cz: z, sx: 3.4, sy: 0.9, sz: 3.4, y0: G + 22.0, y1: G + 22.9, rotY: -Math.PI / 4, name: 'podium-roof-planter' });
        }
      }
      addBlock(scene, { cx: 420, cz: 598, sx: 16, sz: 8, y0: G + 22.0, y1: G + 24.4, rotY: -Math.PI / 4, material: mats.creamStone, name: 'podium-roof-pavilion' });
      for (let i = 0; i < 26; i++) {
        const t = i / 25;
        ctx.addGold(349 + t * 84, G + 22.9, 535 + t * 78);
      }
    }
    // 高層シャフト（36m 角・45° 回転・40 階建て）
    const towerMap = makeFacadeMat(tex.towerFacade, { tint: '#f2f7ff' });
    const topY = G + TOWER.height;
    addFacadeBlock(scene, { cx: TOWER.cx, cz: TOWER.cz, sx: TOWER.size, sz: TOWER.size, y0: G + 22.0, y1: topY, rotY: TOWER.rotY, material: towerMap, uvScale: [2, 2], name: 'garden-tower' });
    // 塔の角のノッチ（縦の陰影）: 4 隅に細いガラスのフィン
    const finMat = new THREE.MeshStandardMaterial({ color: '#dfe8f4', roughness: 0.3, metalness: 0.5, emissive: '#8c9bb0', emissiveIntensity: 0.65 });
    const halfDiag = (TOWER.size / 2) * Math.SQRT2;
    const finItems: InstanceItem[] = [];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const dx = (sx * TOWER.size) / 2;
        const dz = (sz * TOWER.size) / 2;
        const wx = TOWER.cx + dx * Math.cos(TOWER.rotY) + dz * Math.sin(TOWER.rotY);
        const wz = TOWER.cz - dx * Math.sin(TOWER.rotY) + dz * Math.cos(TOWER.rotY);
        finItems.push({ x: wx, y: (G + 22.0 + topY) / 2, z: wz, sx: 0.9, sy: topY - G - 22.0, sz: 0.9, rotY: TOWER.rotY });
      }
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), finMat, finItems, 'tower-corner-fins');
    // クラウン（段状のランタン）とアンテナ
    const crownMat = makeFacadeMat(tex.towerFacade, { tint: '#f2f7ff' });
    addFacadeBlock(scene, { cx: TOWER.cx, cz: TOWER.cz, sx: TOWER.size - 6, sz: TOWER.size - 6, y0: topY, y1: topY + 5.0, rotY: TOWER.rotY, material: crownMat, uvScale: [2, 0.5], name: 'tower-crown' });
    addBlock(scene, { cx: TOWER.cx, cz: TOWER.cz, sx: TOWER.size - 16, sz: TOWER.size - 16, y0: topY + 5.0, y1: topY + 8.4, rotY: TOWER.rotY, material: mats.roofDark, name: 'tower-crown-top' });
    // アンテナと赤い航空灯
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.5, 16.0, 8), mats.metalLight);
    antenna.position.set(TOWER.cx, topY + 8.4 + 8.0, TOWER.cz);
    antenna.name = 'tower-antenna';
    scene.add(antenna);
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), mats.glowRed);
    beacon.position.set(TOWER.cx, topY + 8.4 + 16.3, TOWER.cz);
    beacon.name = 'tower-aviation-beacon';
    beacon.userData.noMerge = true;
    scene.add(beacon);
    ctx.addRed(TOWER.cx, topY + 8.4 + 16.3, TOWER.cz);
    ctx.addSparkle(TOWER.cx, topY + 8.4 + 16.3, TOWER.cz);
    void halfDiag;

    // ---- タワー 1 階ロビー（Zone G）: 基壇に差し込む明るいエントランスホール ----
    const lx0 = LOBBY.xMin;
    const lx1 = LOBBY.xMax;
    const lz0 = LOBBY.zMin;
    const lz1 = LOBBY.zMax;
    const lobbyCeil = G + 6.0;
    // 床（明るい大理石調）
    addPlane(scene, createPlaneMat(tex.stonePaving, 5, 5, { roughness: 0.3, basic: false, color: '#fff4e2' }), lx1 - lx0 + 0.2, lz1 - lz0 + 0.2, (lx0 + lx1) / 2, G + 0.03, (lz0 + lz1) / 2, 0, -Math.PI / 2, 'tower-lobby-floor');
    // 中央の赤絨毯
    addPlane(scene, new THREE.MeshStandardMaterial({ color: '#7a1f24', roughness: 0.9, emissive: '#3c0c10', emissiveIntensity: 0.32 }), 2.4, lz1 - lz0 - 3.0, (lx0 + lx1) / 2, G + 0.04, (lz0 + lz1) / 2 + 1.0, 0, -Math.PI / 2, 'tower-lobby-carpet');
    // 天井（明るい折り上げ天井 + 発光）
    const lobbyCeilMat = new THREE.MeshStandardMaterial({ color: '#f1e7d5', roughness: 0.7, side: THREE.DoubleSide, emissive: '#867354', emissiveIntensity: 0.42 });
    addPlane(scene, lobbyCeilMat, lx1 - lx0 + 0.4, lz1 - lz0 + 0.4, (lx0 + lx1) / 2, lobbyCeil, (lz0 + lz1) / 2, 0, Math.PI / 2, 'tower-lobby-ceiling');
    // 木目の折り上げ（中央の楕円）と発光ライン
    addPlane(scene, new THREE.MeshStandardMaterial({ color: '#b89364', roughness: 0.6, side: THREE.DoubleSide, emissive: '#4a3216', emissiveIntensity: 0.38 }), 15, 5.5, (lx0 + lx1) / 2, lobbyCeil - 0.04, (lz0 + lz1) / 2, 0, Math.PI / 2, 'tower-lobby-coffer');
    for (let i = 0; i < 5; i++) {
      const zz = lz0 + 3.4 + i * 4.7;
      addBox(scene, { material: mats.glowWarm, cx: (lx0 + lx1) / 2, cz: zz, sx: 13.5, sy: 0.05, sz: 0.24, y0: lobbyCeil - 0.14, y1: lobbyCeil - 0.09, name: 'tower-lobby-ceiling-light' });
      ctx.addSparkle((lx0 + lx1) / 2 + 4.5, lobbyCeil - 0.3, zz);
      ctx.addSparkle((lx0 + lx1) / 2 - 4.5, lobbyCeil - 0.3, zz);
    }
    // 中央のリング照明（真鍮のリング + 発光）
    {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.1, 8, 40), mats.glowSoft);
      ring.rotation.x = Math.PI / 2;
      ring.position.set((lx0 + lx1) / 2, lobbyCeil - 1.1, (lz0 + lz1) / 2 + 4.0);
      scene.add(ring);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.0, 6), mats.metalBrass);
      rod.position.set((lx0 + lx1) / 2, lobbyCeil - 0.55, (lz0 + lz1) / 2 + 4.0);
      scene.add(rod);
    }
    // 壁: 奥（東 x=lx1）・南 z=lz1・西 x=lx0 (z 532..548)・北 z=lz0 (x 360..374)
    const wallMat = new THREE.MeshStandardMaterial({ color: '#e3d0b3', roughness: 0.62, emissive: '#5a462c', emissiveIntensity: 0.33 });
    const wallDark = new THREE.MeshStandardMaterial({ color: '#6a4d34', roughness: 0.55, metalness: 0.15, emissive: '#33200f', emissiveIntensity: 0.45 });
    addBox(scene, { material: wallMat, cx: lx1 - 0.12, cz: (lz0 + lz1) / 2, sx: 0.3, sz: lz1 - lz0 + 0.4, y0: G, y1: lobbyCeil, name: 'tower-lobby-wall-e' });
    // 奥の壁の腰板（木目）+ エレベーターバンク（3 基） + 発光する行先案内
    addBox(scene, { material: wallDark, cx: lx1 - 0.3, cz: (lz0 + lz1) / 2, sx: 0.08, sz: lz1 - lz0 - 0.6, y0: G, y1: G + 1.1, name: 'tower-lobby-wainscot-e' });
    for (const ez of [530.5, 535.0, 539.5] as number[]) {
      addBox(scene, { material: mats.metalBrass, cx: lx1 - 0.32, cz: ez, sx: 0.08, sz: 2.3, y0: G + 0.05, y1: G + 2.9, name: 'tower-lobby-elevator-door' });
      addBox(scene, { material: mats.glowWarm, cx: lx1 - 0.36, cz: ez, sx: 0.04, sy: 0.16, sz: 2.5, y0: G + 3.05, y1: G + 3.21, name: 'tower-lobby-elevator-header' });
      addBox(scene, { material: mats.glowWhite, cx: lx1 - 0.36, cz: ez, sx: 0.04, sy: 0.08, sz: 0.35, y0: G + 3.6, y1: G + 3.68, name: 'tower-lobby-elevator-call' });
    }
    addGardenSign(ctx, 'towerLobby', 4.4, 1.1, lx1 - 0.42, G + 4.6, (lz0 + lz1) / 2, -Math.PI / 2);
    // 南壁（z=lz1）: 壁 + 大きなアートパネル（発光する抽象画風の色面）
    addBox(scene, { material: wallMat, cx: (lx0 + lx1) / 2, cz: lz1 - 0.12, sx: lx1 - lx0 + 0.3, sz: 0.3, y0: G, y1: lobbyCeil, name: 'tower-lobby-wall-s' });
    addBox(scene, { material: wallDark, cx: (lx0 + lx1) / 2, cz: lz1 - 0.3, sx: lx1 - lx0 - 0.8, sz: 0.08, y0: G, y1: G + 1.1, name: 'tower-lobby-wainscot-s' });
    addPlane(scene, new THREE.MeshBasicMaterial({ color: '#e8b45c' }), 4.2, 2.4, lx0 + 6.0, G + 2.6, lz1 - 0.32, Math.PI, 0, 'tower-lobby-art-panel-1');
    addPlane(scene, new THREE.MeshBasicMaterial({ color: '#7fa9c6' }), 2.8, 2.4, lx0 + 10.0, G + 2.6, lz1 - 0.32, Math.PI, 0, 'tower-lobby-art-panel-2');
    // アートパネルの額縁（真鍮）と控えめなフレーム（縦横）
    for (const [cx, w] of [[lx0 + 6.0, 4.2], [lx0 + 10.0, 2.8]] as [number, number][]) {
      addBox(scene, { material: mats.metalBrass, cx, cz: lz1 - 0.3, sx: w + 0.24, sy: 0.12, sz: 0.08, y0: G + 3.78, y1: G + 3.9, name: 'tower-lobby-art-frame' });
      addBox(scene, { material: mats.metalBrass, cx, cz: lz1 - 0.3, sx: w + 0.24, sy: 0.12, sz: 0.08, y0: G + 1.34, y1: G + 1.46, name: 'tower-lobby-art-frame' });
      for (const off of [-w / 2 - 0.06, w / 2 + 0.06]) {
        addBox(scene, { material: mats.metalBrass, cx: cx + off, cz: lz1 - 0.3, sx: 0.12, sy: 2.56, sz: 0.08, y0: G + 1.32, y1: G + 3.88, name: 'tower-lobby-art-frame' });
      }
    }
    // 天井の木格子（折り上げのアクセント）と壁の縦ルーバー（木目のアクセント）
    const lobbyLouver: InstanceItem[] = [];
    for (let i = 0; i < 9; i++) {
      const xx = lx0 + 3.2 + i * 1.8;
      lobbyLouver.push({ x: xx, y: G + 2.1, z: lz1 - 0.36, sx: 0.12, sy: 4.2, sz: 0.12 });
    }
    for (let i = 0; i < 5; i++) {
      const zz = lz0 + 3.2 + i * 1.6;
      lobbyLouver.push({ x: lx0 + 0.32, y: G + 2.1, z: zz, sx: 0.12, sy: 4.2, sz: 0.12 });
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.wood, lobbyLouver, 'tower-lobby-louvers');
    // 西壁（x=lx0、z 532..548）
    addBox(scene, { material: wallMat, cx: lx0 + 0.12, cz: (532 + lz1) / 2, sx: 0.3, sz: lz1 - 532, y0: G, y1: lobbyCeil, name: 'tower-lobby-wall-w' });
    addLitWindows(scene, { a: { x: lx0 + 0.32, z: 534.0 }, b: { x: lx0 + 0.32, z: 546.0 }, nx: 1, nz: 0, y: G + 2.7, height: 2.8, count: 2, material: mats.shop_lumi, margin: 0.6, offset: 0.05, aspect: 1.15, name: 'tower-lobby-shopfront-w' });
    // 北壁（z=lz0、x 360..374）※開口の東側
    addBox(scene, { material: wallMat, cx: (360 + lx1) / 2 - 0.5, cz: lz0 + 0.12, sx: lx1 - 359.5, sz: 0.3, y0: G, y1: lobbyCeil, name: 'tower-lobby-wall-n' });
    addLitWindows(scene, { a: { x: 361.0, z: lz0 + 0.32 }, b: { x: lx1 - 1.0, z: lz0 + 0.32 }, nx: 0, nz: 1, y: G + 3.4, height: 2.4, count: 2, material: mats.glowWarm, margin: 0.4, offset: 0.04, aspect: 1.3, name: 'tower-lobby-north-window' });
    // 受付カウンター（木目 + 真鍮 + 発光天板）
    addBox(scene, { material: mats.woodDark, cx: lx1 - 4.2, cz: 537.0, sx: 1.1, sz: 5.2, y0: G, y1: G + 1.1, name: 'tower-lobby-reception-desk' });
    addBox(scene, { material: mats.creamStone, cx: lx1 - 4.2, cz: 537.0, sx: 1.35, sy: 0.1, sz: 5.5, y0: G + 1.1, y1: G + 1.2, name: 'tower-lobby-reception-top' });
    addBox(scene, { material: mats.glowWarm, cx: lx1 - 4.2, cz: 537.0, sx: 0.06, sy: 0.08, sz: 5.0, y0: G + 1.22, y1: G + 1.3, name: 'tower-lobby-reception-glow' });
    collision.addBoxCenter(lx1 - 4.2, 537.0, 1.4, 5.5, 'lobby-desk');
    // 観葉植物のプランター（入口脇）とベンチ
    for (const [px, pz] of [
      [lx1 - 1.2, lz0 + 1.4],
      [lx1 - 1.2, lz1 - 1.4],
      [lx0 + 1.2, lz0 + 1.6],
    ] as [number, number][]) {
      addBox(scene, { material: mats.stoneDark, cx: px, cz: pz, sx: 0.9, sz: 0.9, y0: G, y1: G + 0.6 });
      addBox(scene, { material: mats.foliageLit, cx: px, cz: pz, sx: 0.85, sy: 1.3, sz: 0.85, y0: G + 0.6, y1: G + 1.9 });
      collision.addBoxCenter(px, pz, 0.95, 0.95, 'lobby-planter');
    }
    props.addBench(lx0 + 6.5, lz0 + 2.0, 0, G);
    props.addBench(lx0 + 6.5, lz1 - 2.0, 0, G);
    // 入口のガラス扉（自動ドア風のフレーム）
    addBox(scene, { material: mats.metalBrass, cx: 353.0, cz: 530.0, sx: 0.06, sy: 3.0, sz: 2.4, y0: G, y1: G + 3.0, rotY: -0.81, name: 'lobby-glass-door-frame' });
    // 正面のガラス越しの明るいロビーの見た目を強調するガラス面（透明・かすかに発光）
    addPlane(scene, new THREE.MeshStandardMaterial({ color: '#dcebf5', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false, emissive: '#7e9bb0', emissiveIntensity: 0.4 }), 13.5, 5.4, 355.25, G + 2.72, 527.0, 0.811, 0, 'lobby-front-glass');
    // 入口のキャノピー（基壇の北西辺から張り出す明るい庇）と頭上サイン
    {
      const mouthA = { x: lx0, z: 532.0 };
      const mouthB = { x: 360.0, z: lz0 };
      const mcx = (mouthA.x + mouthB.x) / 2;
      const mcz = (mouthA.z + mouthB.z) / 2;
      const mdx = mouthB.x - mouthA.x;
      const mdz = mouthB.z - mouthA.z;
      const mlen = Math.hypot(mdx, mdz);
      const utx = mdx / mlen;
      const utz = mdz / mlen;
      // 外向き（北西）法線
      const onx = utz;
      const onz = -utx;
      const canX = mcx + onx * 1.6;
      const canZ = mcz + onz * 1.6;
      const rot = -Math.atan2(utz, utx);
      addBox(scene, { material: mats.creamStone, cx: canX, cz: canZ, sx: mlen + 2.2, sy: 0.3, sz: 3.4, y0: lobbyCeil - 0.3, y1: lobbyCeil, rotY: rot, name: 'tower-lobby-canopy' });
      addBox(scene, { material: mats.glowWarm, cx: canX + onx * 0.0, cz: canZ + onz * 0.0, sx: mlen + 1.6, sy: 0.06, sz: 2.4, y0: lobbyCeil - 0.42, y1: lobbyCeil - 0.36, rotY: rot, name: 'tower-lobby-canopy-light' });
      addBox(scene, { material: mats.metalBrass, cx: mcx + onx * 0.08, cz: mcz + onz * 0.08, sx: mlen + 0.3, sy: 0.3, sz: 0.25, y0: lobbyCeil, y1: lobbyCeil + 0.3, rotY: rot, name: 'tower-lobby-lintel' });
      addGardenSign(ctx, 'towerLobby', 4.6, 1.15, mcx + onx * 0.28, lobbyCeil + 0.95, mcz + onz * 0.28, Math.atan2(onx, onz));
      // キャノピー下の金の粒
      for (let i = 0; i <= 18; i++) {
        const t = (i / 18 - 0.5) * (mlen + 1.2);
        const px = mcx + utx * t + onx * 1.2;
        const pz = mcz + utz * t + onz * 1.2;
        ctx.addGold(px, lobbyCeil - 0.5, pz);
        if (i % 6 === 0) ctx.addSparkle(px, lobbyCeil - 0.45, pz);
      }
    }
    // ロビーの明るい点光源（暖色系の白）
    const ll = new THREE.PointLight('#ffeed6', 85, 30, 1.5);
    ll.position.set((lx0 + lx1) / 2, G + 4.6, (lz0 + lz1) / 2 + 1.0);
    scene.add(ll);
    ctx.addPointLight(ll, 85, 60);
    const llOutside = new THREE.PointLight('#ffe2bd', 70, 24, 1.6);
    llOutside.position.set(353.0, G + 5.0, 524.5);
    scene.add(llOutside);
    ctx.addPointLight(llOutside, 70, 50);
  }

  // 未使用の抑制
  void addSign;
  void addRibbon;
  void SAPPO_SQUARE;
}
