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
    const side = makeFacadeMat(tex.brickFacade, { tint: '#ffe5cc' });
    addPrism(scene, { pts: SAPPORO_HQ_POLY, y0: G, y1: G + 33.6, side, top: mats.roofDark, uScale: 24, uvScale: [1.4, 1.0], name: 'sapporo-hq-brewery' });
    addPolygonColliders(collision, SAPPORO_HQ_POLY, 'sapporo-hq-brewery');
    // 屋上の塔屋・機器・植栽
    addBlock(scene, { cx: 471, cz: 463, sx: 10, sz: 8, y0: G + 33.6, y1: G + 38.0, rotY: -Math.PI / 4, material: sharedMat('roofPlant', () => new THREE.MeshStandardMaterial({ color: '#8a7f6d', roughness: 0.85, emissive: '#3a3328', emissiveIntensity: 0.4 })), name: 'sapporo-rooftop-penthouse' });
    for (let i = 0; i < 5; i++) {
      const t = i / 4;
      const px = 452 + t * 40;
      const pz = 446 + t * 40;
      addBox(scene, { material: mats.foliageLit, cx: px, cz: pz, sx: 3.2, sy: 0.9, sz: 3.2, y0: G + 33.6, y1: G + 34.5, rotY: -Math.PI / 4, name: 'sapporo-roof-garden' });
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
  // サッポロ広場（本社ビルの北東。芝生・半円の噴水・並木）
  // ============================================================
  {
    const fx = 521.0;
    const fz = 434.0;
    // 芝生の円形広場（中心は噴水）。外縁に石の縁を取り、芝の面を二重リングで整える
    const lawnMat = new THREE.MeshStandardMaterial({ color: '#3b6646', roughness: 0.95, emissive: '#1a3422', emissiveIntensity: 0.35 });
    const lawn = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 10.5, 0.08, 48), lawnMat);
    lawn.position.set(fx, G + 0.034, fz);
    lawn.name = 'sapporo-lawn';
    scene.add(lawn);
    const lawnBorder = new THREE.Mesh(new THREE.RingGeometry(10.35, 10.95, 64), mats.stoneLight);
    lawnBorder.rotation.x = -Math.PI / 2;
    lawnBorder.position.set(fx, G + 0.078, fz);
    lawnBorder.name = 'sapporo-lawn-border';
    scene.add(lawnBorder);
    const innerLawn = new THREE.Mesh(new THREE.RingGeometry(5.2, 5.65, 56), new THREE.MeshStandardMaterial({ color: '#d8c8a8', roughness: 0.7, emissive: '#4a3c28', emissiveIntensity: 0.25, side: THREE.DoubleSide }));
    innerLawn.rotation.x = -Math.PI / 2;
    innerLawn.position.set(fx, G + 0.075, fz);
    innerLawn.name = 'sapporo-lawn-inner-ring';
    scene.add(innerLawn);

    // 噴水の池（石の縁＋外苑＋光る水面）と波紋
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(4.5, 4.78, 0.55, 48), mats.stoneLight);
    rim.position.set(fx, G + 0.3, fz);
    rim.name = 'sapporo-fountain-rim';
    scene.add(rim);
    const rimCap = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.15, 8, 48), mats.creamStone);
    rimCap.rotation.x = Math.PI / 2;
    rimCap.position.set(fx, G + 0.57, fz);
    scene.add(rimCap);
    const outerStep = new THREE.Mesh(new THREE.CylinderGeometry(5.15, 5.3, 0.2, 48), mats.stoneDark);
    outerStep.position.set(fx, G + 0.12, fz);
    scene.add(outerStep);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(4.15, 4.15, 0.06, 48), new THREE.MeshStandardMaterial({ color: '#3f82ad', roughness: 0.1, metalness: 0.3, emissive: '#2a6b93', emissiveIntensity: 0.95 }));
    water.position.set(fx, G + 0.52, fz);
    water.name = 'sapporo-fountain-water';
    scene.add(water);
    for (const [r, y, op] of [[1.35, 0.54, 0.35], [2.3, 0.545, 0.28], [3.25, 0.55, 0.2]] as [number, number, number][]) {
      const ripple = new THREE.Mesh(new THREE.RingGeometry(r - 0.05, r + 0.05, 40), new THREE.MeshBasicMaterial({ color: '#cfeaff', transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false }));
      ripple.rotation.x = -Math.PI / 2;
      ripple.position.set(fx, G + y, fz);
      ripple.name = 'sapporo-fountain-ripple';
      scene.add(ripple);
    }
    // 中央の噴水（高さ約 3.4m）と、まわりを囲む 8 本の小さなアーチ噴水
    const jetMat = new THREE.MeshBasicMaterial({ color: '#d6eeff', transparent: true, opacity: 0.72 });
    const jetCapMat = new THREE.MeshBasicMaterial({ color: '#f0f8ff', transparent: true, opacity: 0.55 });
    const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.34, 3.2, 10), jetMat);
    jet.position.set(fx, G + 2.12, fz);
    jet.name = 'sapporo-fountain-jet';
    scene.add(jet);
    const jetCap = new THREE.Mesh(new THREE.SphereGeometry(0.6, 12, 10), jetCapMat);
    jetCap.position.set(fx, G + 3.72, fz);
    scene.add(jetCap);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.35;
      const ax = Math.cos(a) * 2.35;
      const az = Math.sin(a) * 2.35;
      const jt = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.08, 1.15, 6), jetMat);
      jt.position.set(fx + ax, G + 1.05, fz + az);
      jt.rotation.set(Math.sin(a) * 0.28, 0, -Math.cos(a) * 0.28);
      jt.name = 'sapporo-fountain-small-jet';
      scene.add(jt);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), jetCapMat);
      tip.position.set(fx + ax * 0.86, G + 1.68, fz + az * 0.86);
      scene.add(tip);
      for (let k = 0; k < 3; k++) ctx.addSparkle(fx + ax * (0.55 + k * 0.25), G + 1.15 + k * 0.22, fz + az * (0.55 + k * 0.25));
    }
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      ctx.addSparkle(fx + Math.cos(a) * (0.9 + (i % 3) * 0.75), G + 0.85 + (i % 5) * 0.55, fz + Math.sin(a) * (0.9 + (i % 3) * 0.75));
    }
    collision.addBoxCenter(fx, fz, 9.2, 9.2, 'sapporo-fountain');

    // 噴水を囲むベンチと街灯、常緑のイルミネーション
    for (const a of [0.2, 1.5, 2.8, 4.1, 5.4]) {
      props.addBench(fx + Math.cos(a) * 7.4, fz + Math.sin(a) * 7.4, -a + Math.PI / 2, G);
    }
    props.addLamp({ x: fx - 8.5, z: fz - 2.0, baseY: G, height: 4.6 });
    props.addLamp({ x: fx + 7.8, z: fz + 5.5, baseY: G, height: 4.6 });
    props.addLamp({ x: fx - 5.0, z: fz + 9.0, baseY: G, height: 4.6 });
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
    {
      const snowItems: InstanceItem[] = [];
      for (const [sx, sz, w] of [[510.0, 441.0, 1.2], [530.5, 425.2, 0.9], [512.5, 428.5, 0.85], [537.0, 460.0, 1.0], [505.5, 458.5, 0.95], [535.5, 403.0, 0.85]] as [number, number, number][]) {
        snowItems.push({ x: sx, y: G + 0.1, z: sz, sx: w, sy: 0.22, sz: w * 0.75, rotY: sx * 0.3 });
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), snowItems, 'sapporo-snow-piles');
    }
    const fl = new THREE.PointLight('#e6f2ff', 140, 35, 1.5);
    fl.position.set(fx, G + 9.0, fz);
    scene.add(fl);
    ctx.addPointLight(fl, 140, 95);
    addGardenSign(ctx, 'brewery', 4.2, 1.05, 515.0, G + 2.4, 447.5, Math.atan2(-0.2, 0.98));
    addLightPool(scene, tex.glow, fx, G + 0.085, fz, 11.0, 11.0, '#dcecff', 0.009);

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

    // R8: ブリュワリーの北東ファサード（サッポロ広場に面する長い赤レンガの壁）に立体の表情を付ける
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
      const fb = (d: number, out: number): { x: number; z: number } => ({ x: a.x + tx * d + nx * out, z: a.z + tz * d + nz * out });
      const faceRot = -Math.atan2(tz, tx);
      const stoneTrim = sharedMat('breweryStoneTrim', () => new THREE.MeshStandardMaterial({ color: '#d8c5a4', roughness: 0.78, metalness: 0.03, emissive: '#463723', emissiveIntensity: 0.28 })) as THREE.Material;
      const plinthC = fb(bLen / 2, 0.22);
      addBox(scene, { material: mats.stoneDark, cx: plinthC.x, cz: plinthC.z, sx: bLen + 0.25, sy: 1.15, sz: 0.42, y0: G, y1: G + 1.15, rotY: faceRot, name: 'brewery-ne-plinth' });
      const corniceC = fb(bLen / 2, 0.26);
      addBox(scene, { material: stoneTrim, cx: corniceC.x, cz: corniceC.z, sx: bLen + 0.4, sy: 0.55, sz: 0.72, y0: G + 32.35, y1: G + 32.9, rotY: faceRot, name: 'brewery-ne-cornice' });
      const pilN = 8;
      const bayW = bLen / pilN;
      for (let i = 0; i <= pilN; i++) {
        const d = Math.min(bLen - 0.2, Math.max(0.2, i * bayW));
        const p = fb(d, 0.3);
        addBox(scene, { material: stoneTrim, cx: p.x, cz: p.z, sx: 0.62, sz: 0.48, y0: G + 0.4, y1: G + 8.3, rotY: faceRot, name: 'brewery-ne-pilaster' });
      }
      for (const yBand of [8.25, 16.65, 25.05]) {
        const c = fb(bLen / 2, 0.24);
        addBox(scene, { material: stoneTrim, cx: c.x, cz: c.z, sx: bLen + 0.25, sy: 0.4, sz: 0.5, y0: G + yBand, y1: G + yBand + 0.4, rotY: faceRot, name: 'brewery-ne-belt-course' });
      }
      const shopKeys = ['wineShop', 'lumi', 'pan', 'kasa', 'wineShop', 'mimosa', 'flower', 'record'];
      for (let i = 0; i < pilN; i++) {
        const dCenter = (i + 0.5) * bayW;
        const bay = bayW - 1.15;
        if (i === 3 || i === 4) {
          const wc = fb(dCenter, 0.1);
          addPlane(scene, mats.windowWarm, bay * 0.86, 4.0, wc.x, G + 3.2, wc.z, nRot, 0, 'brewery-ne-taproom-window');
          if (i === 3) {
            const archC = fb(bLen / 2, 0.36);
            const arch = new THREE.Mesh(new THREE.TorusGeometry(2.9, 0.18, 6, 26, Math.PI), stoneTrim);
            arch.position.set(archC.x, G + 5.2, archC.z);
            arch.rotation.y = nRot;
            arch.name = 'brewery-ne-arch-frame';
            scene.add(arch);
          }
        } else {
          const wc = fb(dCenter, 0.1);
          addPlane(scene, mats[`shop_${shopKeys[i]}`], bay * 0.86, 3.3, wc.x, G + 2.5, wc.z, nRot, 0, 'brewery-ne-shopfront');
          // 2 階相当の窓台（石の帯）と、左右の桟
          const sl = fb(dCenter, 0.2);
          addBox(scene, { material: stoneTrim, cx: sl.x, cz: sl.z, sx: bay * 0.8, sy: 0.16, sz: 0.42, y0: G + 9.25, y1: G + 9.41, rotY: faceRot, name: 'brewery-ne-window-sill' });
        }
        if (i !== 3 && i !== 4) {
          const aw = fb(dCenter, 0.85);
          addBox(scene, { material: mats.tealMetal, cx: aw.x, cz: aw.z, sx: bay * 0.88, sy: 0.14, sz: 1.5, y0: G + 4.25, y1: G + 4.39, rotY: faceRot, name: 'brewery-ne-awning' });
          const av = fb(dCenter, 1.56);
          addBox(scene, { material: mats.tealMetal, cx: av.x, cz: av.z, sx: bay * 0.88, sy: 0.34, sz: 0.06, y0: G + 3.94, y1: G + 4.28, rotY: faceRot, name: 'brewery-ne-awning-valance' });
          for (const off of [-bay * 0.42, bay * 0.42]) {
            const fp = fb(dCenter + off, 0.17);
            addBox(scene, { material: mats.woodDark, cx: fp.x, cz: fp.z, sx: 0.18, sy: 3.75, sz: 0.22, y0: G + 0.7, y1: G + 4.45, rotY: faceRot, name: 'brewery-ne-shop-post' });
          }
          const l = fb(dCenter, 1.1);
          addBox(scene, { material: mats.metalDark, cx: l.x, cz: l.z, sx: 0.1, sy: 0.1, sz: 0.1, y0: G + 3.3, y1: G + 4.1, rotY: nRot, name: 'brewery-ne-lamp-arm' });
          const lg = fb(dCenter, 1.05);
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), mats.glowSoft);
          lamp.position.set(lg.x, G + 4.1, lg.z);
          lamp.name = 'brewery-ne-lantern';
          scene.add(lamp);
          ctx.addSparkle(lg.x, G + 4.12, lg.z);
        }
      }
      const signC = fb(bLen * 0.5, 0.55);
      addGardenSign(ctx, 'brewery', 5.8, 1.4, signC.x, G + 9.45, signC.z, nRot);
      for (let i = 0; i <= 44; i++) {
        const d = (i / 44) * bLen;
        const p = fb(d, 0.6);
        ctx.addGold(p.x, G + 32.28, p.z);
        if (i % 6 === 0) ctx.addSparkle(p.x, G + 32.33, p.z);
      }
      const snowItems: InstanceItem[] = [];
      const srng = createRng(8833);
      for (let i = 0; i < 26; i++) {
        if (srng.chance(0.2)) continue;
        const d = ((i + 0.5) / 26) * bLen;
        const p = fb(d, 0.38);
        snowItems.push({ x: p.x, y: G + 32.96, z: p.z, sx: srng.range(0.5, 0.95), sy: srng.range(0.1, 0.16), sz: srng.range(0.35, 0.55), rotY: faceRot + srng.range(-0.25, 0.25) });
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), snowItems, 'brewery-ne-cornice-snow');
      for (const [bbd, bbout, th, seed] of [[7.2, 2.4, 4.6, 8841], [26.0, 2.5, 4.9, 8842], [45.0, 2.4, 4.5, 8843]] as [number, number, number, number][]) {
        const tp = fb(bbd, bbout);
        props.addTree({ x: tp.x, z: tp.z, baseY: G, height: th, style: 'evergreen', lights: 88, seed, leafScale: 0.82 });
        ctx.addSparkle(tp.x, G + th + 0.1, tp.z);
        for (let k = 0; k < 3; k++) {
          const bp = fb(bbd + 1.6 + k * 1.15, bbout - 1.1);
          const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 1.0, 12), mats.woodDark);
          barrel.position.set(bp.x, G + 0.5, bp.z);
          barrel.name = 'brewery-ne-barrel';
          scene.add(barrel);
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.035, 5, 16), mats.metalBrass);
          ring.rotation.x = Math.PI / 2;
          ring.position.set(bp.x, G + 0.76, bp.z);
          scene.add(ring);
          for (let q = 0; q < 3; q++) ctx.addGold(bp.x + Math.cos(q * 2.1) * 0.32, G + 1.03, bp.z + Math.sin(q * 2.1) * 0.32);
        }
        collision.addBoxCenter(tp.x, tp.z, 0.9, 0.9, 'brewery-ne-tree');
      }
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
