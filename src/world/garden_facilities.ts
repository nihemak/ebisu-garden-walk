import * as THREE from 'three';
import type { WorldContext } from './context';
import { addBox, addInstances, addPlane, addRibbon, addSign, QuadBatch, type InstanceItem } from './helpers';
import {
  B1_Y,
  BLUE_NOTE_POLY,
  CENTER_PLAZA_BLDG,
  CENTER_PLAZA_PENTHOUSE,
  GARDEN_Y,
  GLASS_SQUARE_POLY,
  LOBBY,
  SAPPO_SQUARE,
  SAPPORO_HQ_POLY,
  TOWER,
  TOWER_GROUND_POLY,
  TOWER_SOLID_POLY,
  pointInPolygon,
  type Vec2,
} from './layout';
import type { GardenProps } from './garden_common';
import { addGardenSign, createPlaneMat } from './garden_common';
import { addBlock, addChordBox, addFacadeBlock, addLitWindows, addLightPool, addPavingPlane, addPolygonColliders, addPrism, makeFacadeMat, polyCenter, sharedMat, sharedPavingMat, sharedSnowMat } from './garden_util';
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
    // R8.19: ローズ石＋大きなガラス店先の専用ファサードへ（横12mで4ベイ・縦1枚）
    const side = makeFacadeMat(tex.centerPlazaFacade, { tint: '#fff4ea' });
    addPrism(scene, {
      pts: CENTER_PLAZA_BLDG,
      y0: B1_Y,
      y1: G + 12.6,
      side,
      top: mats.roofDark,
      uScale: 12,
      uvScale: [1.0, 1.0],
      name: 'center-plaza-building',
    });
    // R8.23: ローズ石＋2フロアの窓の上階ボリューム。R8.27: G+18.2でセットバックし、その上にペントハウスを載せる
    {
      const upperSide = makeFacadeMat(tex.centerPlazaUpperFacade, { tint: '#fff4ea' });
      addPrism(scene, {
        pts: CENTER_PLAZA_BLDG,
        y0: G + 12.6,
        y1: G + 18.2,
        side: upperSide,
        top: mats.roofDark,
        uScale: 12,
        uvScale: [1.0, 1.0],
        name: 'center-plaza-upper',
      });
      const pentSide = makeFacadeMat(tex.centerPlazaUpperFacade, { tint: '#fff4ea' });
      addPrism(scene, {
        pts: CENTER_PLAZA_PENTHOUSE,
        y0: G + 18.2,
        y1: G + 21.0,
        side: pentSide,
        top: mats.roofDark,
        uScale: 12,
        uvScale: [1.0, 0.5],
        name: 'center-plaza-penthouse',
      });
    }
    // R8.27: セットバックで生まれた屋上テラス（パラペット・クリーム石の笠・端の電飾）と
    // ペントハウス頂部のコーニス・植栽・白い格子スカイライト・屋上設備
    {
      const addStripRing = (pts: Vec2[], items: InstanceItem[], yCenter: number, sy: number, sz: number, pad: number): void => {
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const len = Math.hypot(dx, dz) || 1e-6;
          items.push({ x: (a.x + b.x) / 2, y: yCenter, z: (a.z + b.z) / 2, sx: len + pad, sy, sz, rotY: -Math.atan2(dz, dx) });
        }
      };
      const parapetItems: InstanceItem[] = [];
      const copingItems: InstanceItem[] = [];
      const pentPlinthItems: InstanceItem[] = [];
      const pentCorniceItems: InstanceItem[] = [];
      addStripRing(CENTER_PLAZA_BLDG, parapetItems, G + 18.41, 0.42, 0.28, 0.18);
      addStripRing(CENTER_PLAZA_BLDG, copingItems, G + 18.69, 0.14, 0.4, 0.28);
      addStripRing(CENTER_PLAZA_PENTHOUSE, pentPlinthItems, G + 18.42, 0.4, 0.32, 0.16);
      addStripRing(CENTER_PLAZA_PENTHOUSE, pentCorniceItems, G + 20.82, 0.34, 0.38, 0.24);
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.pinkStone, parapetItems, 'center-plaza-terrace-parapet');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5CreamTrim, copingItems, 'center-plaza-terrace-coping');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.pinkStone, pentPlinthItems, 'center-plaza-penthouse-plinth');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5CreamTrim, pentCorniceItems, 'center-plaza-penthouse-cornice');

      // 屋上テラスの縁に沿う暖色の電飾（パラペットの笠の上）
      let goldIdx = 0;
      for (let i = 0; i < CENTER_PLAZA_BLDG.length; i++) {
        const a = CENTER_PLAZA_BLDG[i];
        const b = CENTER_PLAZA_BLDG[(i + 1) % CENTER_PLAZA_BLDG.length];
        const len = Math.hypot(b.x - a.x, b.z - a.z) || 1e-6;
        const steps = Math.max(1, Math.round(len / 1.8));
        for (let k = 0; k < steps; k++) {
          const t = k / steps;
          const px = a.x + (b.x - a.x) * t;
          const pz = a.z + (b.z - a.z) * t;
          ctx.addGold(px, G + 18.86, pz);
          if (goldIdx % 7 === 0) ctx.addSparkle(px, G + 18.88, pz);
          goldIdx++;
        }
      }

      // 屋上テラスの植栽（ローズ石のプランター＋生け垣＋雪）
      const terracePlanters: [number, number, number, number, number][] = [
        [505.5, 540.0, 1.25, 2.6, 0],
        [490.5, 558.0, 2.4, 1.1, 0],
        [443.0, 532.0, 1.8, 0.9, 0],
      ];
      for (const [cx, cz, sx, sz, rotY] of terracePlanters) {
        addBox(scene, { material: mats.b5RoseStone, cx, cz, sx: sx + 0.12, sz: sz + 0.12, y0: G + 18.2, y1: G + 18.72, rotY, name: 'center-plaza-terrace-planter' });
        addBox(scene, { material: mats.foliageLit, cx, cz, sx: sx - 0.15, sz: sz - 0.15, y0: G + 18.7, y1: G + 19.15, rotY, name: 'center-plaza-terrace-hedge' });
        addBox(scene, { material: sharedSnowMat(), cx, cz, sx: sx - 0.28, sz: sz - 0.28, y0: G + 19.15, y1: G + 19.22, rotY, name: 'center-plaza-terrace-snow' });
      }

      // ペントハウス屋上の白い格子スカイライト（既存テクスチャ lobbySkylight を再利用）
      {
        const cx = 462.0;
        const cz = 521.5;
        addBox(scene, { material: mats.creamStone, cx, cz, sx: 4.9, sz: 2.5, y0: G + 21.0, y1: G + 21.14, name: 'center-plaza-penthouse-skylight-kerb' });
        addPlane(scene, mats.lobbySkylight, 4.45, 2.05, cx, G + 21.16, cz, 0, Math.PI / 2, 'center-plaza-penthouse-skylight');
      }

      // 屋上設備（空調室外機 2 台とベント 2 本。雪帽子付き）
      const addRoofHvac = (cx: number, cz: number, sx: number, sz: number, h: number, label: string): void => {
        addBox(scene, { material: mats.metalLight, cx, cz, sx, sz, y0: G + 21.0, y1: G + 21.0 + h, name: label });
        const fan = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(sx, sz) * 0.28, Math.min(sx, sz) * 0.28, 0.18, 16), mats.metalDark);
        fan.position.set(cx, G + 21.0 + h + 0.09, cz);
        fan.name = `${label}-fan`;
        scene.add(fan);
        addBox(scene, { material: sharedSnowMat(), cx, cz, sx: sx * 0.84, sz: sz * 0.84, y0: G + 21.0 + h + 0.12, y1: G + 21.0 + h + 0.2, name: `${label}-snow` });
      };
      addRoofHvac(478.0, 531.0, 3.2, 2.2, 1.05, 'center-plaza-roof-hvac-a');
      addRoofHvac(483.0, 542.5, 2.3, 1.7, 0.9, 'center-plaza-roof-hvac-b');
      for (const [vx, vz, vh] of [[453.0, 522.0, 0.95], [468.0, 540.0, 0.8]] as [number, number, number][]) {
        const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, vh, 10), mats.metalDark);
        vent.position.set(vx, G + 21.0 + vh / 2, vz);
        vent.name = 'center-plaza-roof-vent';
        scene.add(vent);
        addBox(scene, { material: sharedSnowMat(), cx: vx, cz: vz, sx: 0.42, sz: 0.42, y0: G + 21.0 + vh, y1: G + 21.0 + vh + 0.07, name: 'center-plaza-roof-vent-snow' });
      }
    }
    // R8.30: センタープラザ西側のガラス・ヴォールト（アトリウム屋根）
    // ペントハウス屋上 G+21.0m に低いドラムを載せ、その上にガラス・ヴォールトと鉄骨リブを架ける。
    {
      const cx = 392.0;
      const cz = 474.5;
      const ux = Math.SQRT1_2;
      const uz = Math.SQRT1_2; // 北西→南東（建物の軸）
      const vx = Math.SQRT1_2;
      const vz = -Math.SQRT1_2; // 北東（アーチの幅方向）
      const halfLen = 8.0;
      const halfWid = 4.0;
      const rot = -Math.atan2(uz, ux);
      const at = (s: number, t: number): { x: number; z: number } => ({
        x: cx + ux * s + vx * t,
        z: cz + uz * s + vz * t,
      });
      const drumTop = G + 22.2;
      const rise = 6.0;
      const steelMat = sharedMat('centerPlazaAtriumSteel', () =>
        new THREE.MeshStandardMaterial({ color: '#d6d0c2', roughness: 0.36, metalness: 0.55, emissive: '#4a463d', emissiveIntensity: 0.4 }),
      ) as THREE.Material;
      const archYAt = (t: number): number => drumTop + rise * Math.cos((t / halfWid) * (Math.PI / 2));

      // 低いドラム（ローズ石の台座・クリーム石のコーニス・雪）
      for (const side of [-1, 1]) {
        const p = at(0, side * halfWid);
        addBox(scene, { material: mats.b5RoseStone, cx: p.x, cz: p.z, sx: halfLen * 2 + 0.3, sz: 0.34, y0: G + 21.0, y1: drumTop, rotY: rot, name: 'center-plaza-atrium-drum' });
        const cap = at(0, side * (halfWid + 0.05));
        addBox(scene, { material: mats.b5CreamTrim, cx: cap.x, cz: cap.z, sx: halfLen * 2 + 0.5, sz: 0.46, y0: drumTop - 0.16, y1: drumTop + 0.12, rotY: rot, name: 'center-plaza-atrium-cornice' });
        const snow = at(0, side * (halfWid + 0.05));
        addBox(scene, { material: sharedSnowMat(), cx: snow.x, cz: snow.z, sx: halfLen * 2 + 0.2, sz: 0.34, y0: drumTop + 0.11, y1: drumTop + 0.17, rotY: rot, name: 'center-plaza-atrium-cornice-snow' });
      }
      for (const side of [-1, 1]) {
        const p = at(side * halfLen, 0);
        addBox(scene, { material: mats.b5RoseStone, cx: p.x, cz: p.z, sx: 0.34, sz: halfWid * 2 + 0.3, y0: G + 21.0, y1: drumTop, rotY: rot, name: 'center-plaza-atrium-drum' });
        const cap = at(side * (halfLen + 0.05), 0);
        addBox(scene, { material: mats.b5CreamTrim, cx: cap.x, cz: cap.z, sx: 0.46, sz: halfWid * 2 + 0.5, y0: drumTop - 0.16, y1: drumTop + 0.12, rotY: rot, name: 'center-plaza-atrium-cornice' });
      }
      for (const ss of [-1, 1]) {
        for (const tt of [-1, 1]) {
          const p = at(ss * (halfLen + 0.08), tt * (halfWid + 0.08));
          addBox(scene, { material: mats.b5CreamTrim, cx: p.x, cz: p.z, sx: 0.48, sz: 0.48, y0: G + 21.0, y1: drumTop + 0.12, rotY: rot, name: 'center-plaza-atrium-pier' });
        }
      }

      // ガラス・ヴォールト本体（半円筒の曲面）と両端のガラス面
      {
        const lenSeg = 10;
        const arcSeg = 16;
        const pos: number[] = [];
        const uvs: number[] = [];
        const idx: number[] = [];
        for (let i = 0; i <= lenSeg; i++) {
          const s = -halfLen + (i / lenSeg) * halfLen * 2;
          for (let j = 0; j <= arcSeg; j++) {
            const t = -halfWid + (j / arcSeg) * halfWid * 2;
            const p = at(s, t);
            pos.push(p.x, archYAt(t), p.z);
            uvs.push((i / lenSeg) * 3, j / arcSeg);
          }
        }
        for (let i = 0; i < lenSeg; i++) {
          for (let j = 0; j < arcSeg; j++) {
            const a = i * (arcSeg + 1) + j;
            const b = a + 1;
            const c = a + (arcSeg + 1);
            const d = c + 1;
            idx.push(a, c, b, b, c, d);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        const glass = new THREE.Mesh(geo, mats.glassRoof);
        glass.name = 'center-plaza-atrium-vault-glass';
        scene.add(glass);
        // 両端のガラス・アーチ面（扇状の三角形分割）
        for (const side of [-1, 1]) {
          const s = side * halfLen;
          const base = at(s, 0);
          const epos: number[] = [base.x, drumTop, base.z];
          const eidx: number[] = [];
          for (let j = 0; j <= arcSeg; j++) {
            const t = -halfWid + (j / arcSeg) * halfWid * 2;
            const p = at(s, t);
            epos.push(p.x, archYAt(t), p.z);
          }
          for (let j = 0; j < arcSeg; j++) eidx.push(0, j + 1, j + 2);
          const eg = new THREE.BufferGeometry();
          eg.setAttribute('position', new THREE.Float32BufferAttribute(epos, 3));
          eg.setIndex(eidx);
          eg.computeVertexNormals();
          const em = new THREE.Mesh(eg, mats.glassRoof);
          em.name = 'center-plaza-atrium-vault-end';
          scene.add(em);
        }
      }

      // 鉄骨のアーチリブ・縦パーリン・軒梁
      const ribStations = 8;
      for (let i = 0; i <= ribStations; i++) {
        const s = -halfLen + (i / ribStations) * halfLen * 2;
        const thick = i === 0 || i === ribStations ? 0.16 : 0.12;
        for (let j = 0; j < 16; j++) {
          const t0 = -halfWid + (j / 16) * halfWid * 2;
          const t1 = -halfWid + ((j + 1) / 16) * halfWid * 2;
          const p0 = at(s, t0);
          const p1 = at(s, t1);
          addChordBox(scene, { x: p0.x, y: archYAt(t0), z: p0.z }, { x: p1.x, y: archYAt(t1), z: p1.z }, thick, 0.2, steelMat, 'center-plaza-atrium-vault-rib');
        }
      }
      for (const frac of [-0.82, -0.5, 0, 0.5, 0.82]) {
        const t = frac * halfWid;
        const y = archYAt(t) + 0.02;
        const a = at(-halfLen, t);
        const b = at(halfLen, t);
        addChordBox(scene, { x: a.x, y, z: a.z }, { x: b.x, y, z: b.z }, 0.1, 0.14, steelMat, 'center-plaza-atrium-vault-purlin');
      }
      for (const side of [-1, 1]) {
        const a = at(-halfLen, side * halfWid);
        const b = at(halfLen, side * halfWid);
        addChordBox(scene, { x: a.x, y: drumTop + 0.04, z: a.z }, { x: b.x, y: drumTop + 0.04, z: b.z }, 0.16, 0.22, steelMat, 'center-plaza-atrium-vault-eave');
      }

      // 内部の暖色の光（発光ラインと金色の粒。点光源は増やさない）
      for (const side of [-1, 1]) {
        const p = at(0, side * (halfWid - 0.55));
        addBox(scene, { material: mats.glowWarm, cx: p.x, cz: p.z, sx: halfLen * 2 - 1.2, sz: 0.12, y0: drumTop + 0.04, y1: drumTop + 0.10, rotY: rot, name: 'center-plaza-atrium-glow' });
      }
      for (let i = 0; i <= 36; i++) {
        const s = -halfLen + 1.0 + (i / 36) * (halfLen * 2 - 2.0);
        const p = at(s, 0);
        ctx.addGold(p.x, archYAt(0) - 0.35, p.z);
        if (i % 6 === 0) ctx.addSparkle(p.x, archYAt(0) - 0.32, p.z);
      }
      for (let i = 0; i <= 18; i++) {
        const s = -halfLen + 0.8 + (i / 18) * (halfLen * 2 - 1.6);
        for (const side of [-1, 1]) {
          const t = side * halfWid * 0.62;
          const p = at(s, t);
          ctx.addGold(p.x, archYAt(t) - 0.3, p.z);
        }
      }
    }
    addPolygonColliders(collision, CENTER_PLAZA_BLDG, 'center-plaza-building');
    // R8.19/R8.47: 見える西〜南西ファサードの付柱・クリーム石の帯・深緑の日除け・上階の縦柱を
    // 材質ごとのインスタンスにまとめ、B-05に合わせて西側アトリウムのガラス屋根を追加する（当たり判定なし）。
    {
      const bldg = CENTER_PLAZA_BLDG;
      const nPts = bldg.length;
      const cx = bldg.reduce((a, p) => a + p.x, 0) / nPts;
      const cz = bldg.reduce((a, p) => a + p.z, 0) / nPts;
      const selectedEdges = new Set([0, 21, 22, 23, 24, 25]);
      const portal = { x: 366.78, z: 467.95 };
      const pilasterItems: InstanceItem[] = [];
      const trimItems: InstanceItem[] = [];
      const awningItems: InstanceItem[] = [];
      const upperPilasterItems: InstanceItem[] = [];
      const upperTrimItems: InstanceItem[] = [];
      let cum = 0;
      for (let i = 0; i < nPts; i++) {
        const a = bldg[i];
        const b = bldg[(i + 1) % nPts];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1e-6;
        const tx = dx / len;
        const tz = dz / len;
        const edgeMid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
        let nx = tz;
        let nz = -tx;
        if (nx * (edgeMid.x - cx) + nz * (edgeMid.z - cz) < 0) {
          nx = -nx;
          nz = -nz;
        }
        if (selectedEdges.has(i)) {
          const rot = -Math.atan2(tz, tx);
          const at = (d: number, out: number): { x: number; z: number } => ({ x: a.x + tx * d + nx * out, z: a.z + tz * d + nz * out });
          // 下階の付柱（3m おき＝テクスチャのベイ境界に合わせる）＋上階の縦柱＋クリーム石の台座・笠
          const k0 = Math.ceil(cum / 3 - 1e-4);
          const k1 = Math.floor((cum + len) / 3 + 1e-4);
          for (let k = k0; k <= k1; k++) {
            const d = k * 3 - cum;
            if (d < 0.12 || d > len - 0.12) continue;
            const q = at(d, 0.14);
            if (Math.hypot(q.x - portal.x, q.z - portal.z) < 2.6) continue;
            pilasterItems.push({ x: q.x, y: G + 6.25, z: q.z, sx: 0.36, sy: 12.5, sz: 0.28, rotY: rot });
            const qb = at(d, 0.17);
            trimItems.push({ x: qb.x, y: G + 0.24, z: qb.z, sx: 0.54, sy: 0.48, sz: 0.42, rotY: rot });
            trimItems.push({ x: qb.x, y: G + 12.25, z: qb.z, sx: 0.52, sy: 0.4, sz: 0.4, rotY: rot });
            // 上階（G+12.6〜G+18.2）の縦柱と帯を下階のリズムに揃える
            upperPilasterItems.push({ x: q.x, y: G + 15.4, z: q.z, sx: 0.32, sy: 5.6, sz: 0.24, rotY: rot });
            const qu = at(d, 0.16);
            upperTrimItems.push({ x: qu.x, y: G + 12.77, z: qu.z, sx: 0.46, sy: 0.26, sz: 0.36, rotY: rot });
            upperTrimItems.push({ x: qu.x, y: G + 18.0, z: qu.z, sx: 0.48, sy: 0.26, sz: 0.38, rotY: rot });
          }
          // 深緑の日除けと垂れ飾り（各ベイ中心）
          const m0 = Math.ceil((cum - 1.5) / 3 - 1e-4);
          const m1 = Math.floor((cum + len - 1.5) / 3 + 1e-4);
          for (let m = m0; m <= m1; m++) {
            const d = 1.5 + m * 3 - cum;
            if (d < 1.2 || d > len - 1.2) continue;
            const q = at(d, 0.5);
            if (Math.hypot(q.x - portal.x, q.z - portal.z) < 3.2) continue;
            awningItems.push({ x: q.x, y: G + 2.92, z: q.z, sx: 2.5, sy: 0.12, sz: 0.84, rotY: rot });
            const qv = at(d, 0.91);
            awningItems.push({ x: qv.x, y: G + 2.82, z: qv.z, sx: 2.5, sy: 0.2, sz: 0.07, rotY: rot });
          }
          // 中間のクリーム石帯と上部コーニス
          const midQ = at(len / 2, 0.15);
          trimItems.push({ x: midQ.x, y: G + 4.4, z: midQ.z, sx: len + 0.25, sy: 0.24, sz: 0.22, rotY: rot });
          const topQ = at(len / 2, 0.19);
          trimItems.push({ x: topQ.x, y: G + 12.37, z: topQ.z, sx: len + 0.35, sy: 0.46, sz: 0.4, rotY: rot });
        }
        cum += len;
      }
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5RoseStone, pilasterItems, 'center-plaza-west-pilasters');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5CreamTrim, trimItems, 'center-plaza-west-trims');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5GreenAwning, awningItems, 'center-plaza-west-awnings');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5RoseStone, upperPilasterItems, 'center-plaza-upper-pilasters');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5CreamTrim, upperTrimItems, 'center-plaza-upper-trims');

      // R8.47 (B-05): 西ファサードの南西寄り（西端の入口に連なる位置）に、深緑の鉄骨リブとガラスの
      // 片流れヴォールト（アトリウム屋根）を架け、屋上のB-01ガラス・ヴォールトとデザインを接続する。
      {
        const e0 = bldg[25];
        const e1 = bldg[26];
        const dx = e1.x - e0.x;
        const dz = e1.z - e0.z;
        const len = Math.hypot(dx, dz) || 1e-6;
        const tx = dx / len;
        const tz = dz / len;
        let nx = tz;
        let nz = -tx;
        const edgeMid = { x: (e0.x + e1.x) / 2, z: (e0.z + e1.z) / 2 };
        if (nx * (edgeMid.x - cx) + nz * (edgeMid.z - cz) < 0) {
          nx = -nx;
          nz = -nz;
        }
        const d0 = 19.5;
        const d1 = 31.6;
        const span = d1 - d0;
        const outMax = 3.7;
        const atC = (d: number, o: number, y: number): { x: number; y: number; z: number } => ({
          x: e0.x + tx * d + nx * o,
          y,
          z: e0.z + tz * d + nz * o,
        });
        const canopyY = (o: number): number => G + 8.8 - 2.1 * Math.pow(o / outMax, 1.8);
        const stD = 6;
        const stO = 8;
        const pos: number[] = [];
        const uvs: number[] = [];
        const idx: number[] = [];
        for (let i = 0; i <= stD; i++) {
          const d = d0 + (i / stD) * span;
          for (let j = 0; j <= stO; j++) {
            const o = (j / stO) * outMax;
            const q = atC(d, o, canopyY(o));
            pos.push(q.x, q.y, q.z);
            uvs.push((i / stD) * 2, j / stO);
          }
        }
        for (let i = 0; i < stD; i++) {
          for (let j = 0; j < stO; j++) {
            const a = i * (stO + 1) + j;
            const b = a + 1;
            const c = a + stO + 1;
            const d = c + 1;
            idx.push(a, c, b, b, c, d);
          }
        }
        const glassGeo = new THREE.BufferGeometry();
        glassGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        glassGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        glassGeo.setIndex(idx);
        glassGeo.computeVertexNormals();
        const atriumGlassMat = sharedMat('centerPlazaWestAtriumGlass', () =>
          new THREE.MeshPhysicalMaterial({
            color: '#7ec7b8',
            roughness: 0.1,
            metalness: 0.18,
            transparent: true,
            opacity: 0.36,
            depthWrite: false,
            side: THREE.DoubleSide,
            envMap: tex.nightEnv,
            envMapIntensity: 0.8,
            emissive: '#1d5a52',
            emissiveIntensity: 0.4,
          }),
        ) as THREE.Material;
        const glassMesh = new THREE.Mesh(glassGeo, atriumGlassMat);
        glassMesh.name = 'center-plaza-west-atrium-glass';
        scene.add(glassMesh);

        const frameItems: InstanceItem[] = [];
        const pushChord = (p0: { x: number; y: number; z: number }, p1: { x: number; y: number; z: number }, thick: number, tall: number): void => {
          const ddx = p1.x - p0.x;
          const ddy = p1.y - p0.y;
          const ddz = p1.z - p0.z;
          const horiz = Math.hypot(ddx, ddz);
          const len3 = Math.hypot(horiz, ddy);
          if (len3 < 1e-4) return;
          frameItems.push({
            x: (p0.x + p1.x) / 2,
            y: (p0.y + p1.y) / 2,
            z: (p0.z + p1.z) / 2,
            sx: len3,
            sy: tall,
            sz: thick,
            rotY: -Math.atan2(ddz, ddx),
            rz: Math.atan2(ddy, horiz),
          });
        };
        // アーチリブ（7 本・奥行き方向に 8 分割）
        for (let i = 0; i <= 6; i++) {
          const d = d0 + (i / 6) * span;
          for (let j = 0; j < stO; j++) {
            const o0 = (j / stO) * outMax;
            const o1 = ((j + 1) / stO) * outMax;
            pushChord(atC(d, o0, canopyY(o0) + 0.04), atC(d, o1, canopyY(o1) + 0.04), 0.1, 0.14);
          }
        }
        // 縦パーリン（4 本）、外側の軒梁、壁側の母屋
        for (const frac of [0.18, 0.42, 0.66, 0.88]) {
          const o = outMax * frac;
          pushChord(atC(d0, o, canopyY(o) + 0.05), atC(d1, o, canopyY(o) + 0.05), 0.075, 0.1);
        }
        pushChord(atC(d0, outMax - 0.1, canopyY(outMax - 0.1) + 0.03), atC(d1, outMax - 0.1, canopyY(outMax - 0.1) + 0.03), 0.15, 0.2);
        pushChord(atC(d0, 0.08, canopyY(0.08) + 0.03), atC(d1, 0.08, canopyY(0.08) + 0.03), 0.14, 0.18);
        addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5TealSteel, frameItems, 'center-plaza-west-atrium-frame');

        const eaveCenter = atC((d0 + d1) / 2, outMax - 0.18, canopyY(outMax - 0.18) - 0.08);
        addInstances(
          scene,
          new THREE.BoxGeometry(1, 1, 1),
          mats.glowWarm,
          [{ x: eaveCenter.x, y: eaveCenter.y, z: eaveCenter.z, sx: span - 0.5, sy: 0.05, sz: 0.06, rotY: -Math.atan2(tz, tx) }],
          'center-plaza-west-atrium-glow',
        );
        for (let i = 0; i <= 14; i++) {
          const d = d0 + 0.2 + (i / 14) * (span - 0.4);
          const q = atC(d, outMax - 0.06, canopyY(outMax - 0.06) + 0.02);
          ctx.addGold(q.x, q.y, q.z);
          if (i % 5 === 0) ctx.addSparkle(q.x, q.y + 0.03, q.z);
        }
      }
    }
    // R8.23: 上階ボリューム追加に伴い、屋上のスカイライト3連は撤去（上空に浮いて見えるため）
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
        drum.position.set(dx, G + 21.6, dz);
        drum.name = 'center-plaza-dome-drum';
        scene.add(drum);
        const dome = new THREE.Mesh(new THREE.SphereGeometry(3.0, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mats.creamStone);
        dome.position.set(dx, G + 22.2, dz);
        dome.scale.y = 0.85;
        dome.name = 'center-plaza-dome';
        scene.add(dome);
        const finial = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), mats.glowGold);
        finial.position.set(dx, G + 24.9, dz);
        scene.add(finial);
        ctx.addSparkle(dx, G + 24.9, dz);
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
    // R8.19: 明るい石＋大ガラスの専用ファサードへ
    const side = makeFacadeMat(tex.glassSquareFacade, { tint: '#ffffff' });
    addPrism(scene, { pts: GLASS_SQUARE_POLY, y0: G, y1: G + 11.6, side, top: mats.roofDark, uScale: 12, uvScale: [1.0, 1.0], name: 'glass-square-atrium' });
    // R8.19: 淡い石のコーニス・台座・隅柱と北面の深緑日除け（当たり判定なし）
    {
      const pts = GLASS_SQUARE_POLY;
      const nPts = pts.length;
      const cx = pts.reduce((a, p) => a + p.x, 0) / nPts;
      const cz = pts.reduce((a, p) => a + p.z, 0) / nPts;
      for (let i = 0; i < nPts; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % nPts];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1e-6;
        const tx = dx / len;
        const tz = dz / len;
        const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
        let nx = tz;
        let nz = -tx;
        if (nx * (mid.x - cx) + nz * (mid.z - cz) < 0) {
          nx = -nx;
          nz = -nz;
        }
        const rot = -Math.atan2(tz, tx);
        addBox(scene, { material: mats.b5CreamTrim, cx: mid.x + nx * 0.16, cz: mid.z + nz * 0.16, sx: len + 0.25, sy: 0.24, sz: 0.38, y0: G + 11.24, y1: G + 11.6, rotY: rot, name: 'glass-square-cornice' });
        addBox(scene, { material: mats.b5RoseStone, cx: mid.x + nx * 0.13, cz: mid.z + nz * 0.13, sx: len + 0.1, sy: 0.24, sz: 0.26, y0: G, y1: G + 0.55, rotY: rot, name: 'glass-square-plinth' });
        // 北面（インデックス0）に深緑の日除け
        if (i === 0) {
          const q = { x: mid.x + nx * 0.52, z: mid.z + nz * 0.52 };
          addBox(scene, { material: mats.b5GreenAwning, cx: q.x, cz: q.z, sx: 11.2, sy: 0.1, sz: 0.86, y0: G + 4.34, y1: G + 4.46, rotY: rot, name: 'glass-square-awning' });
          const qv = { x: mid.x + nx * 0.92, z: mid.z + nz * 0.92 };
          addBox(scene, { material: mats.b5GreenAwning, cx: qv.x, cz: qv.z, sx: 11.2, sy: 0.2, sz: 0.07, y0: G + 4.2, y1: G + 4.4, rotY: rot, name: 'glass-square-awning-valance' });
        }
      }
      for (const p of pts) {
        addBox(scene, { material: mats.b5CreamTrim, cx: p.x, cz: p.z, sx: 0.56, sy: 0.56, sz: 0.56, y0: G, y1: G + 11.1, name: 'glass-square-corner-pier' });
      }
    }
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
    addLitWindows(scene, { a: { x: GLASS_SQUARE_POLY[0].x + 0.8, z: GLASS_SQUARE_POLY[0].z - 0.05 }, b: { x: GLASS_SQUARE_POLY[1].x - 0.8, z: GLASS_SQUARE_POLY[1].z - 0.05 }, nx: 0, nz: -1, y: G + 2.5, height: 3.6, count: 2, material: mats.shop_flower, materials: [mats.shop_flower, mats.shop_lumi], margin: 0.4, offset: 0.08, aspect: 1.45, name: 'glass-square-shop-n' });
    addLitWindows(scene, { a: { x: GLASS_SQUARE_POLY[1].x + 0.05, z: GLASS_SQUARE_POLY[1].z + 0.8 }, b: { x: GLASS_SQUARE_POLY[2].x + 0.05, z: GLASS_SQUARE_POLY[2].z - 0.8 }, nx: 1, nz: 0, y: G + 2.5, height: 3.6, count: 2, material: mats.shop_kasa, materials: [mats.shop_kasa, mats.shop_record], margin: 0.4, offset: 0.08, aspect: 1.45, name: 'glass-square-shop-e' });
    addGardenSign(ctx, 'glassSquare', 3.6, 0.95, c.x, G + 8.2, c.z - 7.1, Math.PI);
    addPolygonColliders(collision, GLASS_SQUARE_POLY, 'glass-square');

    // ---- R8.46 (A-05/A-04): 西プロムナードに開く南西角の店舗入口ポーチとテラス ----
    // ブルーノート・プレイスとグラススクエアが重なる角のうち、南西側へ張り出した角（南面・西面）に
    // 白い庇と灰色の円柱、暗いガラスの店先、石のテラス、花壇、カフェテーブルを追加する。
    {
      const baseY = G + 0.03;
      // 石のテラス（既存のアイボリー舗装を再利用）
      const terraceMat = sharedPavingMat(tex.stonePaving, 'stoneIvory');
      addPavingPlane(scene, terraceMat, 7.0, 5.9, 318.7, baseY, 546.75, 7.0 / 4.2, 5.9 / 4.2, 'glass-square-terrace-paving');

      const creamItems: InstanceItem[] = [];
      const frameItems: InstanceItem[] = [];
      const glassItems: InstanceItem[] = [];
      const colItems: InstanceItem[] = [];
      const flowerItems: InstanceItem[] = [];

      // 白い庇（西アームと南アームのL字）と縁のファシア
      creamItems.push({ x: 317.25, y: G + 4.35, z: 545.4, sx: 2.7, sy: 0.22, sz: 3.0, rotY: 0 });
      creamItems.push({ x: 319.9, y: G + 4.35, z: 547.6, sx: 2.6, sy: 0.22, sz: 2.8, rotY: 0 });
      creamItems.push({ x: 316.0, y: G + 4.14, z: 545.4, sx: 0.16, sy: 0.62, sz: 3.0, rotY: 0 });
      creamItems.push({ x: 319.9, y: G + 4.14, z: 548.92, sx: 2.6, sy: 0.62, sz: 0.18, rotY: 0 });

      // 灰色の円柱3本（既存の metalLight。台座と柱頭はクリーム石）
      const columns: [number, number][] = [[316.3, 544.4], [316.3, 546.2], [320.6, 548.5]];
      for (const [cx, cz] of columns) {
        colItems.push({ x: cx, y: G + 2.08, z: cz, sx: 0.22, sy: 4.08, sz: 0.22, rotY: 0 });
        creamItems.push({ x: cx, y: G + 0.1, z: cz, sx: 0.5, sy: 0.2, sz: 0.5, rotY: 0 });
        creamItems.push({ x: cx, y: G + 4.16, z: cz, sx: 0.52, sy: 0.14, sz: 0.52, rotY: 0 });
        collision.addBoxCenter(cx, cz, 0.5, 0.5, 'glass-square-portico-column');
      }

      // 暗いガラスの店先（西面と南面の露出部分）と暗色のバック・方立・桟
      frameItems.push({ x: 318.36, y: G + 2.15, z: 544.9, sx: 0.06, sy: 3.2, sz: 1.8, rotY: 0 });
      glassItems.push({ x: 318.3, y: G + 2.15, z: 544.9, sx: 1.8, sy: 3.2, rotY: -Math.PI / 2 });
      frameItems.push({ x: 320.0, y: G + 2.15, z: 546.36, sx: 2.0, sy: 3.2, sz: 0.06, rotY: 0 });
      glassItems.push({ x: 320.0, y: G + 2.15, z: 546.42, sx: 2.0, sy: 3.2, rotY: 0 });
      for (const z of [544.0, 544.9, 545.8]) {
        frameItems.push({ x: 318.27, y: G + 2.15, z, sx: 0.07, sy: 3.2, sz: 0.07, rotY: 0 });
      }
      for (const y of [G + 0.58, G + 3.72]) {
        frameItems.push({ x: 318.27, y, z: 544.9, sx: 0.07, sy: 0.08, sz: 1.86, rotY: 0 });
      }
      for (const x of [319.0, 320.0, 321.0]) {
        frameItems.push({ x, y: G + 2.15, z: 546.42, sx: 0.08, sy: 3.2, sz: 0.07, rotY: 0 });
      }
      for (const y of [G + 0.58, G + 3.72]) {
        frameItems.push({ x: 320.0, y, z: 546.42, sx: 2.06, sy: 0.08, sz: 0.07, rotY: 0 });
      }

      // 南面・西面ファシアの店名サイン（既存の GLASS SQUARE サインを再利用）
      addGardenSign(ctx, 'glassSquare', 2.2, 0.58, 319.9, G + 4.14, 549.06, 0);
      addGardenSign(ctx, 'glassSquare', 1.52, 0.4, 315.9, G + 4.14, 545.4, -Math.PI / 2);

      // カフェテーブル1組（クリーム石の天板・座面・背もたれ＋暗色の支柱・脚）
      {
        const tx = 319.6;
        const tz = 547.2;
        creamItems.push({ x: tx, y: baseY + 0.75, z: tz, sx: 0.68, sy: 0.05, sz: 0.68, rotY: 0 });
        frameItems.push({ x: tx, y: baseY + 0.37, z: tz, sx: 0.08, sy: 0.66, sz: 0.08, rotY: 0 });
        frameItems.push({ x: tx, y: baseY + 0.05, z: tz, sx: 0.44, sy: 0.05, sz: 0.44, rotY: 0 });
        for (const dir of [-1, 1]) {
          const cx = tx + dir * 0.6;
          creamItems.push({ x: cx, y: baseY + 0.48, z: tz, sx: 0.42, sy: 0.06, sz: 0.42, rotY: 0 });
          creamItems.push({ x: tx + dir * 0.82, y: baseY + 0.94, z: tz, sx: 0.055, sy: 0.42, sz: 0.42, rotY: 0 });
          for (const lx of [-0.16, 0.16]) {
            for (const lz of [-0.16, 0.16]) {
              frameItems.push({ x: cx + lx, y: baseY + 0.25, z: tz + lz, sx: 0.045, sy: 0.44, sz: 0.045, rotY: 0 });
            }
          }
        }
        ctx.addSparkle(tx, baseY + 0.94, tz);
        collision.addBoxCenter(tx, tz, 2.2, 1.1, 'glass-square-terrace-table');
      }

      // 低い花壇2基（既存のローズ石植栽枡＋生け垣＋雪帽子のインスタンスに載せる）
      const beds: [number, number, number, number][] = [
        [315.85, 548.1, 1.05, 1.8],
        [317.9, 548.95, 1.6, 0.78],
      ];
      const flowerPalette = ['#d6493a', '#f0c14b', '#e8843c', '#f5e9cf', '#c95c7a', '#e0a13a', '#e86b54', '#f3d27a'];
      const terraceRng = createRng(9472);
      for (const [bx, bz, sx, sz] of beds) {
        props.addHedgeBox(bx, bz, sx, sz, 0.45, G + 0.035, false, true);
        collision.addBoxCenter(bx, bz, sx + 0.1, sz + 0.1, 'glass-square-terrace-planter');
        for (let k = 0; k < 14; k++) {
          const fx = bx + terraceRng.range(-sx * 0.4, sx * 0.4);
          const fz = bz + terraceRng.range(-sz * 0.38, sz * 0.38);
          const fr = terraceRng.range(0.08, 0.15);
          flowerItems.push({
            x: fx,
            y: G + 0.78 + terraceRng.range(0, 0.08),
            z: fz,
            sx: fr,
            sy: fr * 0.9,
            sz: fr,
            color: terraceRng.pick(flowerPalette),
          });
        }
      }

      const columnMat = sharedMat('glassSquarePorticoColumnMetal', () =>
        new THREE.MeshStandardMaterial({
          color: '#a5adb4',
          roughness: 0.36,
          metalness: 0.46,
          envMap: tex.nightEnv,
          envMapIntensity: 0.6,
          emissive: '#3d454c',
          emissiveIntensity: 0.38,
        }),
      ) as THREE.Material;
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5CreamTrim, creamItems, 'glass-square-portico-trim');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, frameItems, 'glass-square-portico-frames');
      addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 12), columnMat, colItems, 'glass-square-portico-columns');
      addInstances(scene, new THREE.PlaneGeometry(1, 1), mats.glassDark, glassItems, 'glass-square-portico-glass');
      const terraceFlowerMat = sharedMat('promenadePlanterFlowers', () =>
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.6, emissive: '#33200b', emissiveIntensity: 0.5 }),
      ) as THREE.Material;
      addInstances(scene, new THREE.IcosahedronGeometry(1, 0), terraceFlowerMat, flowerItems, 'glass-square-terrace-flowers');
    }
    const gl = new THREE.PointLight('#e8f3ff', 260, 26, 1.55);
    gl.position.set(c.x - 1, G + 4.8, c.z - 2);
    scene.add(gl);
    ctx.addPointLight(gl, 260, 180);
  }

  // ============================================================
  // ブルーノート・プレイス（旧ビヤステーション恵比寿。時計広場に面する赤レンガの歴史的ファサード）
  // ============================================================
  {
    const bnA = BLUE_NOTE_POLY[0];
    const bnB = BLUE_NOTE_POLY[1];
    const dx = bnB.x - bnA.x;
    const dz = bnB.z - bnA.z;
    const len = Math.hypot(dx, dz);
    const tx = dx / len;
    const tz = dz / len;
    const nx = tz;
    const nz = -tx;
    const nRot = Math.atan2(nx, nz);
    const faceRot = -Math.atan2(tz, tx);
    const bnAt = (d: number, out: number): { x: number; z: number } => ({ x: bnA.x + tx * d + nx * out, z: bnA.z + tz * d + nz * out });

    const brickTex = tex.brickWall.clone();
    brickTex.wrapS = THREE.RepeatWrapping;
    brickTex.wrapT = THREE.RepeatWrapping;
    brickTex.needsUpdate = true;
    const brickMat = sharedMat('blueNoteBrickWall', () =>
      new THREE.MeshStandardMaterial({
        map: brickTex,
        color: '#ffd4bd',
        roughness: 0.9,
        emissive: '#552919',
        emissiveIntensity: 0.44,
        side: THREE.DoubleSide,
      }),
    ) as THREE.Material;
    const stoneTrim = sharedMat('blueNoteStoneTrim', () =>
      new THREE.MeshStandardMaterial({ color: '#d9c9ad', roughness: 0.76, metalness: 0.03, emissive: '#4a3c28', emissiveIntensity: 0.3 }),
    ) as THREE.Material;
    const roofSlate = sharedMat('blueNoteRoofSlate', () =>
      new THREE.MeshStandardMaterial({
        color: '#3b4b57',
        roughness: 0.56,
        metalness: 0.26,
        emissive: '#1b2832',
        emissiveIntensity: 0.36,
        side: THREE.DoubleSide,
      }),
    ) as THREE.Material;
    const frameMat = sharedMat('blueNoteFrame', () =>
      new THREE.MeshStandardMaterial({ color: '#43545e', roughness: 0.46, metalness: 0.38, emissive: '#1f303a', emissiveIntensity: 0.35 }),
    ) as THREE.Material;
    const gableBrickMat = sharedMat('blueNoteGableBrick', () =>
      new THREE.MeshStandardMaterial({ color: '#874936', roughness: 0.86, metalness: 0.03, emissive: '#4c2719', emissiveIntensity: 0.4 }),
    ) as THREE.Material;
    const towerBrickTex = tex.brickWall.clone();
    towerBrickTex.wrapS = THREE.RepeatWrapping;
    towerBrickTex.wrapT = THREE.RepeatWrapping;
    towerBrickTex.repeat.set(2.2, 8.0);
    towerBrickTex.needsUpdate = true;
    const towerBrickMat = sharedMat('blueNoteTowerBrick', () =>
      new THREE.MeshStandardMaterial({
        map: towerBrickTex,
        color: '#ffd4bd',
        roughness: 0.9,
        emissive: '#552919',
        emissiveIntensity: 0.44,
      }),
    ) as THREE.Material;
    const drumBrickMat = sharedMat('blueNoteDrumBrick', () =>
      new THREE.MeshStandardMaterial({ color: '#844936', roughness: 0.86, metalness: 0.03, emissive: '#4b2619', emissiveIntensity: 0.4 }),
    ) as THREE.Material;

    // 本体（以前の 9.6m から 11.2m へ。外形・当たり判定は従来のまま）
    addPrism(scene, { pts: BLUE_NOTE_POLY, y0: G, y1: G + 11.2, side: brickMat, top: mats.roofDark, uScale: 2.0, uvScale: [1, 5.2], name: 'blue-note-place' });
    addPolygonColliders(collision, BLUE_NOTE_POLY, 'blue-note-place');

    const bnBox = (material: THREE.Material, d: number, y0: number, out: number, w: number, h: number, depth: number, name: string): void => {
      const p = bnAt(d, out);
      addBox(scene, { material, cx: p.x, cz: p.z, sx: w, sy: h, sz: depth, y0, y1: y0 + h, rotY: faceRot, name });
    };

    const addPolyMesh = (points: [number, number, number][], material: THREE.Material, name: string): void => {
      const geo = new THREE.BufferGeometry();
      const pos: number[] = [];
      const idx: number[] = [];
      for (const p of points) pos.push(p[0], p[1], p[2]);
      for (let i = 1; i < points.length - 1; i++) idx.push(0, i, i + 1);
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((points.length) * 2).fill(0), 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, material);
      mesh.name = name;
      scene.add(mesh);
    };

    // アーチ窓を 1 つ作る（ガラス、半円欄間、石の枠・迫り石、桟）。青年会館風の赤レンガと青灰色の建具。
    const addStationArch = (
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
      // 石の左右枠・窓台・半円アーチ・迫り石
      for (const side of [-1, 1]) {
        addBox(scene, {
          material: stoneTrim,
          cx: cx + txv * side * (r + 0.1) + nxv * 0.15,
          cz: cz + tzv * side * (r + 0.1) + nzv * 0.15,
          sx: 0.2,
          sy: hRect + 0.14,
          sz: 0.25,
          y0: yBottom - 0.04,
          y1: yBottom + hRect + 0.1,
          rotY: boxRot,
          name: `${name}-jamb`,
        });
      }
      addBox(scene, {
        material: stoneTrim,
        cx: cx + nxv * 0.13,
        cz: cz + nzv * 0.13,
        sx: w + 0.5,
        sy: 0.15,
        sz: 0.3,
        y0: yBottom - 0.14,
        y1: yBottom + 0.01,
        rotY: boxRot,
        name: `${name}-sill`,
      });
      const arch = new THREE.Mesh(new THREE.TorusGeometry(r + 0.07, 0.09, 6, 18, Math.PI), stoneTrim);
      arch.position.set(cx + nxv * 0.16, yBottom + hRect, cz + nzv * 0.16);
      arch.rotation.y = rot;
      arch.name = `${name}-arch`;
      scene.add(arch);
      addBox(scene, {
        material: stoneTrim,
        cx: cx + nxv * 0.19,
        cz: cz + nzv * 0.19,
        sx: 0.26,
        sy: 0.28,
        sz: 0.22,
        y0: yBottom + hRect + r - 0.02,
        y1: yBottom + hRect + r + 0.26,
        rotY: boxRot,
        name: `${name}-keystone`,
      });
      // 青灰色の建具（縦桟・横桟）
      addBox(scene, {
        material: frameMat,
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
        material: frameMat,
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

    // 基壇・石の帯・コーニス
    bnBox(mats.stoneDark, len / 2, G, 0.08, len + 0.3, 0.78, 0.36, 'blue-note-plinth');
    bnBox(stoneTrim, len / 2, G + 5.5, 0.06, len + 0.2, 0.2, 0.26, 'blue-note-belt');
    bnBox(stoneTrim, len / 2, G + 10.72, 0.08, len + 0.4, 0.46, 0.5, 'blue-note-cornice');

    // 中央の大アーチ入口（暖色のガラス扉＋半円欄間）
    {
      const cD = len / 2;
      const c = bnAt(cD, 0);
      const yBottom = G + 0.85;
      const w = 5.0;
      const hRect = 3.8;
      addPlane(scene, mats.windowWarm, w, hRect, c.x + nx * 0.06, yBottom + hRect / 2, c.z + nz * 0.06, nRot, 0, 'blue-note-entrance-doors');
      const fan = new THREE.Mesh(new THREE.CircleGeometry(w / 2, 24, 0, Math.PI), mats.glowWarm);
      fan.position.set(c.x + nx * 0.06, yBottom + hRect, c.z + nz * 0.06);
      fan.rotation.y = nRot;
      fan.name = 'blue-note-entrance-fanlight';
      scene.add(fan);
      // 石のアーチ枠
      for (const side of [-1, 1]) {
        addBox(scene, {
          material: stoneTrim,
          cx: c.x + tx * side * (w / 2 + 0.14) + nx * 0.15,
          cz: c.z + tz * side * (w / 2 + 0.14) + nz * 0.15,
          sx: 0.3,
          sy: hRect + 0.2,
          sz: 0.42,
          y0: yBottom - 0.08,
          y1: yBottom + hRect + 0.12,
          rotY: faceRot,
          name: 'blue-note-entrance-jamb',
        });
      }
      const entranceArch = new THREE.Mesh(new THREE.TorusGeometry(w / 2 + 0.12, 0.17, 6, 26, Math.PI), stoneTrim);
      entranceArch.position.set(c.x + nx * 0.18, yBottom + hRect, c.z + nz * 0.18);
      entranceArch.rotation.y = nRot;
      entranceArch.name = 'blue-note-entrance-arch';
      scene.add(entranceArch);
      addBox(scene, {
        material: stoneTrim,
        cx: c.x + nx * 0.2,
        cz: c.z + nz * 0.2,
        sx: 0.5,
        sy: 0.44,
        sz: 0.3,
        y0: yBottom + hRect + w / 2 - 0.05,
        y1: yBottom + hRect + w / 2 + 0.39,
        rotY: faceRot,
        name: 'blue-note-entrance-key',
      });
      // 青灰色の建具（縦枠・欄間・取っ手）
      for (const side of [-1.55, -0.55, 0.55, 1.55]) {
        addBox(scene, {
          material: frameMat,
          cx: c.x + tx * side + nx * 0.1,
          cz: c.z + tz * side + nz * 0.1,
          sx: 0.12,
          sy: hRect,
          sz: 0.14,
          y0: yBottom,
          y1: yBottom + hRect,
          rotY: faceRot,
          name: 'blue-note-door-frame',
        });
      }
      addBox(scene, { material: frameMat, cx: c.x + nx * 0.1, cz: c.z + nz * 0.1, sx: w, sy: 0.14, sz: 0.14, y0: yBottom + hRect * 0.5, y1: yBottom + hRect * 0.5 + 0.14, rotY: faceRot, name: 'blue-note-door-transom' });
      for (const side of [-0.32, 0.32]) {
        addBox(scene, {
          material: mats.metalBrass,
          cx: c.x + tx * side + nx * 0.22,
          cz: c.z + tz * side + nz * 0.22,
          sx: 0.07,
          sy: 0.7,
          sz: 0.07,
          y0: yBottom + 1.2,
          y1: yBottom + 1.9,
          rotY: faceRot,
          name: 'blue-note-door-handle',
        });
      }
      // 欄間の縦桟
      for (const off of [-1.35, -0.45, 0.45, 1.35]) {
        addBox(scene, {
          material: frameMat,
          cx: c.x + tx * off + nx * 0.1,
          cz: c.z + tz * off + nz * 0.1,
          sx: 0.08,
          sy: 2.0,
          sz: 0.1,
          y0: yBottom + hRect,
          y1: yBottom + hRect + 2.0,
          rotY: faceRot,
          name: 'blue-note-fanlight-bar',
        });
      }
      bnBox(mats.stoneTrim, cD, yBottom - 0.22, 0.18, w + 0.9, 0.28, 0.55, 'blue-note-entrance-step');
    }

    // 左右の地上階アーチ窓
    {
      const xs = [5.7, 11.4, len - 11.4, len - 5.7];
      const matsList = [mats.windowWarm2, mats.windowCool, mats.windowWarm, mats.windowDim];
      xs.forEach((d, i) => {
        const p = bnAt(d, 0);
        addStationArch(p.x, p.z, tx, tz, nx, nz, G + 1.15, 2.4, 2.7, matsList[i % matsList.length], 'blue-note-ground-window');
      });
    }
    // 上階のアーチ窓
    {
      const xs = [6.0, 11.7, len - 11.7, len - 6.0];
      const matsList = [mats.windowCool, mats.windowWarm, mats.windowWarm2, mats.windowDim];
      xs.forEach((d, i) => {
        const p = bnAt(d, 0);
        addStationArch(p.x, p.z, tx, tz, nx, nz, G + 6.85, 2.2, 2.7, matsList[i % matsList.length], 'blue-note-upper-window');
      });
    }

    // 正面の看板（既存の創作サイン）と電飾
    {
      bnBox(mats.woodDark, len / 2, G + 7.68, 0.14, 5.62, 1.44, 0.13, 'blue-note-sign-backing');
      const sp = bnAt(len / 2, 0.29);
      addGardenSign(ctx, 'blueNote', 5.4, 1.35, sp.x, G + 8.4, sp.z, nRot);
    }

    // 中央の切妻破風（赤レンガ）と円形の飾り
    {
      const cD = len / 2;
      const gHalf = 4.65;
      const eaveY = 11.15;
      const apexY = 14.8;
      const shape = new THREE.Shape();
      shape.moveTo(-gHalf, eaveY);
      shape.lineTo(gHalf, eaveY);
      shape.lineTo(0, apexY);
      shape.closePath();
      const gableGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.38, bevelEnabled: false });
      const gable = new THREE.Mesh(gableGeo, gableBrickMat);
      const gp = bnAt(cD, 0.02);
      gable.position.set(gp.x, G, gp.z);
      gable.rotation.y = nRot;
      gable.name = 'blue-note-gable';
      scene.add(gable);

      const apexP = bnAt(cD, 0.42);
      const leftP = bnAt(cD - gHalf, 0.42);
      const rightP = bnAt(cD + gHalf, 0.42);
      addChordBox(scene, { x: leftP.x, y: G + eaveY + 0.05, z: leftP.z }, { x: apexP.x, y: G + apexY + 0.05, z: apexP.z }, 0.24, 0.3, stoneTrim, 'blue-note-gable-barge-left');
      addChordBox(scene, { x: rightP.x, y: G + eaveY + 0.05, z: rightP.z }, { x: apexP.x, y: G + apexY + 0.05, z: apexP.z }, 0.24, 0.3, stoneTrim, 'blue-note-gable-barge-right');
      // 円形の飾り（エンブレム）
      const emX = apexP.x - tx * 0; // 中央
      const em = bnAt(cD, 0.45);
      void emX;
      const emblemRing = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.12, 8, 24), stoneTrim);
      emblemRing.position.set(em.x, G + 12.15, em.z);
      emblemRing.rotation.y = nRot;
      emblemRing.name = 'blue-note-gable-emblem-ring';
      scene.add(emblemRing);
      const emblemCore = new THREE.Mesh(new THREE.CircleGeometry(0.46, 24), mats.glowGold);
      emblemCore.position.set(em.x + nx * 0.01, G + 12.15, em.z + nz * 0.01);
      emblemCore.rotation.y = nRot;
      emblemCore.name = 'blue-note-gable-emblem-core';
      scene.add(emblemCore);
      const emblemDot = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 6, 16), mats.metalBrass);
      emblemDot.position.set(em.x + nx * 0.03, G + 12.15, em.z + nz * 0.03);
      emblemDot.rotation.y = nRot;
      emblemDot.name = 'blue-note-gable-emblem-dot';
      scene.add(emblemDot);
      ctx.addSparkle(em.x, G + 12.15, em.z);
      // 頂部の小尖塔
      const apexTop = new THREE.Mesh(new THREE.ConeGeometry(0.16, 1.05, 4).rotateY(Math.PI / 4), roofSlate);
      apexTop.position.set(apexP.x, G + apexY + 0.6, apexP.z);
      apexTop.name = 'blue-note-gable-finial';
      scene.add(apexTop);
    }

    // スレートの切妻屋根（正面・背面）と妻壁
    {
      const eaveOut = 0.55;
      const ridgeOut = -6.2;
      const backOut = -12.85;
      const eaveY = G + 11.2;
      const ridgeY = G + 15.6;
      const roofPt = (d: number, out: number, y: number): [number, number, number] => {
        const p = bnAt(d, out);
        return [p.x, y, p.z];
      };
      addPolyMesh(
        [roofPt(0, eaveOut, eaveY), roofPt(len, eaveOut, eaveY), roofPt(len, ridgeOut, ridgeY), roofPt(0, ridgeOut, ridgeY)],
        roofSlate,
        'blue-note-roof-front',
      );
      addPolyMesh(
        [roofPt(0, ridgeOut, ridgeY), roofPt(len, ridgeOut, ridgeY), roofPt(len, backOut, eaveY), roofPt(0, backOut, eaveY)],
        roofSlate,
        'blue-note-roof-back',
      );
      addPolyMesh([roofPt(0, eaveOut, eaveY), roofPt(0, ridgeOut, ridgeY), roofPt(0, backOut, eaveY)], gableBrickMat, 'blue-note-gable-end-a');
      addPolyMesh([roofPt(len, eaveOut, eaveY), roofPt(len, ridgeOut, ridgeY), roofPt(len, backOut, eaveY)], gableBrickMat, 'blue-note-gable-end-b');
      // 轩の笠と棟飾り
      bnBox(stoneTrim, len / 2, G + 11.08, eaveOut - 0.05, len + 0.35, 0.26, 0.3, 'blue-note-eave-fascia');
      const ridgeL = bnAt(0, ridgeOut);
      const ridgeR = bnAt(len, ridgeOut);
      addChordBox(
        scene,
        { x: ridgeL.x, y: ridgeY + 0.1, z: ridgeL.z },
        { x: ridgeR.x, y: ridgeY + 0.1, z: ridgeR.z },
        0.38,
        0.2,
        roofSlate,
        'blue-note-ridge',
      );
      // 棟の小さなスパイク 3 本
      for (const t of [0.27, 0.5, 0.73]) {
        const p = bnAt(len * t, ridgeOut);
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.1, 1.3, 4).rotateY(Math.PI / 4), mats.metalDark);
        spike.position.set(p.x, ridgeY + 0.85, p.z);
        spike.name = 'blue-note-ridge-spike';
        scene.add(spike);
      }
      // 屋根の雪だまり
      const snowItems: InstanceItem[] = [];
      const srng = createRng(8817);
      for (let i = 0; i < 18; i++) {
        if (srng.chance(0.16)) continue;
        const d = ((i + 0.5) / 18) * len;
        const p = bnAt(d, eaveOut - 0.02);
        snowItems.push({
          x: p.x,
          y: G + 11.47,
          z: p.z,
          sx: srng.range(0.45, 0.95),
          sy: srng.range(0.08, 0.14),
          sz: srng.range(0.26, 0.42),
          rotY: faceRot + srng.range(-0.25, 0.25),
        });
      }
      for (let i = 0; i < 9; i++) {
        const d = ((i + 0.5) / 9) * len;
        const q = bnAt(d, ridgeOut);
        snowItems.push({ x: q.x, y: ridgeY + 0.26, z: q.z, sx: srng.range(0.55, 0.9), sy: 0.1, sz: 0.28, rotY: faceRot + srng.range(-0.2, 0.2) });
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), snowItems, 'blue-note-roof-snow');
    }

    // 角塔屋（北西端の角、既存の建物外形内に収める）。赤レンガの塔身＋八角の鐘楼＋スレートの尖塔。
    {
      const halfT = 2.2;
      const towerCenter = { x: bnA.x + tx * halfT - nx * halfT, z: bnA.z + tz * halfT - nz * halfT };
      const towerTop = G + 16.8;
      addBlock(scene, { cx: towerCenter.x, cz: towerCenter.z, sx: 4.4, sz: 4.4, y0: G, y1: towerTop, rotY: faceRot, material: towerBrickMat, name: 'blue-note-tower-shaft' });
      for (const yb of [5.4, 10.9, 15.95]) {
        addBox(scene, { material: stoneTrim, cx: towerCenter.x, cz: towerCenter.z, sx: 4.64, sy: 0.36, sz: 4.64, y0: G + yb, y1: G + yb + 0.36, rotY: faceRot, name: 'blue-note-tower-band' });
      }
      addBox(scene, { material: stoneTrim, cx: towerCenter.x, cz: towerCenter.z, sx: 5.0, sy: 0.5, sz: 5.0, y0: towerTop, y1: towerTop + 0.5, rotY: faceRot, name: 'blue-note-tower-cornice' });
      // 白い隅石（4 隅 × 32 段をインスタンス 1 回で描く）
      {
        const quoins: InstanceItem[] = [];
        for (const su of [-1, 1]) {
          for (const sv of [-1, 1]) {
            for (let q = 0; q < 32; q++) {
              const wq = q % 2 === 0 ? 0.54 : 0.4;
              const offU = su * (halfT + 0.03);
              const offV = sv * (halfT + 0.03);
              quoins.push({
                x: towerCenter.x + tx * offU + nx * offV,
                y: G + 1.17 + q * 0.5,
                z: towerCenter.z + tz * offU + nz * offV,
                sx: wq,
                sy: 0.34,
                sz: wq,
                rotY: faceRot,
              });
            }
          }
        }
        addInstances(scene, new THREE.BoxGeometry(1, 1, 1), stoneTrim, quoins, 'blue-note-tower-quoins');
      }
      // 四面のアーチ窓（2 段）と小さな円窓
      const towerFaces: { n: { x: number; z: number }; t: { x: number; z: number } }[] = [
        { n: { x: nx, z: nz }, t: { x: tx, z: tz } },
        { n: { x: -nx, z: -nz }, t: { x: tx, z: tz } },
        { n: { x: tx, z: tz }, t: { x: nx, z: nz } },
        { n: { x: -tx, z: -tz }, t: { x: nx, z: nz } },
      ];
      const towerGlass = [mats.windowWarm2, mats.windowDim, mats.windowCool, mats.windowWarm];
      towerFaces.forEach((face, fi) => {
        const cxw = towerCenter.x + face.n.x * halfT;
        const czw = towerCenter.z + face.n.z * halfT;
        addStationArch(cxw, czw, face.t.x, face.t.z, face.n.x, face.n.z, G + 4.9, 1.45, 3.0, towerGlass[fi % towerGlass.length], 'blue-note-tower-window-low');
        addStationArch(cxw, czw, face.t.x, face.t.z, face.n.x, face.n.z, G + 10.2, 1.45, 2.7, towerGlass[(fi + 1) % towerGlass.length], 'blue-note-tower-window-mid');
        // 小さな円窓
        const oculus = new THREE.Mesh(new THREE.CircleGeometry(0.48, 16), mats.windowDim);
        oculus.position.set(cxw + face.n.x * 0.06, G + 14.75, czw + face.n.z * 0.06);
        oculus.rotation.y = Math.atan2(face.n.x, face.n.z);
        oculus.name = 'blue-note-tower-oculus';
        scene.add(oculus);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.08, 6, 16), stoneTrim);
        ring.position.set(cxw + face.n.x * 0.1, G + 14.75, czw + face.n.z * 0.1);
        ring.rotation.y = Math.atan2(face.n.x, face.n.z);
        ring.name = 'blue-note-tower-oculus-ring';
        scene.add(ring);
      });
      // 八角の鐘楼（ドラム）
      const drumBaseY = towerTop + 0.5;
      const drumH = 3.0;
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.95, 2.25, drumH, 8), drumBrickMat);
      drum.position.set(towerCenter.x, drumBaseY + drumH / 2, towerCenter.z);
      drum.name = 'blue-note-tower-drum';
      scene.add(drum);
      // 8 面の小さなアーチ窓
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const wx = towerCenter.x + Math.sin(a) * 2.08;
        const wz = towerCenter.z + Math.cos(a) * 2.08;
        const win = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.45), i % 3 === 0 ? mats.windowWarm : mats.windowDim);
        win.position.set(wx, drumBaseY + 1.25, wz);
        win.rotation.y = a;
        win.name = 'blue-note-tower-belfry-window';
        scene.add(win);
        const archRing = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.075, 5, 12, Math.PI), stoneTrim);
        archRing.position.set(wx + Math.sin(a) * 0.02, drumBaseY + 1.25 + 0.725, wz + Math.cos(a) * 0.02);
        archRing.rotation.y = a;
        archRing.name = 'blue-note-tower-belfry-arch';
        scene.add(archRing);
      }
      // 八角の笠とスレートの尖塔
      const drumCapY = drumBaseY + drumH;
      const drumCap = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.45, 0.34, 8), stoneTrim);
      drumCap.position.set(towerCenter.x, drumCapY + 0.17, towerCenter.z);
      drumCap.name = 'blue-note-tower-drum-cap';
      scene.add(drumCap);
      const spireBaseY = drumCapY + 0.34;
      const spireH = 4.35;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(2.5, spireH, 8), roofSlate);
      spire.position.set(towerCenter.x, spireBaseY + spireH / 2, towerCenter.z);
      spire.rotation.y = Math.PI / 8;
      spire.name = 'blue-note-tower-spire';
      scene.add(spire);
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 1.15, 8), mats.metalBrass);
      rod.position.set(towerCenter.x, spireBaseY + spireH + 0.45, towerCenter.z);
      rod.name = 'blue-note-tower-finial-rod';
      scene.add(rod);
      const finial = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), mats.glowGold);
      finial.position.set(towerCenter.x, spireBaseY + spireH + 1.03, towerCenter.z);
      finial.name = 'blue-note-tower-finial';
      scene.add(finial);
      ctx.addSparkle(towerCenter.x, spireBaseY + spireH + 1.03, towerCenter.z);
      // 塔の笠に雪
      const towerSnow: InstanceItem[] = [];
      for (let k = 0; k < 4; k++) {
        const a2 = (k / 4) * Math.PI * 2 + 0.5;
        towerSnow.push({
          x: towerCenter.x + Math.cos(a2) * 1.9,
          y: towerTop + 0.52,
          z: towerCenter.z + Math.sin(a2) * 1.9,
          sx: 0.5,
          sy: 0.09,
          sz: 0.45,
          rotY: a2,
        });
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), towerSnow, 'blue-note-tower-snow');
    }

    // 軒・破風・塔を彩る控えめな金色の電飾
    for (let i = 0; i <= 30; i++) {
      const d = (i / 30) * len;
      const p = bnAt(d, 0.66);
      ctx.addGold(p.x, G + 11.24, p.z);
      if (i % 6 === 0) ctx.addSparkle(p.x, G + 11.28, p.z);
    }
    // 南西側（プロムナードから見える側）の窓
    {
      const a = { x: 309.0, z: 531.6 };
      const b = { x: 322.9, z: 547.8 };
      addLitWindows(scene, { a, b, nx: -0.78, nz: -0.62, y: G + 2.9, height: 3.2, count: 2, material: mats.windowWarm, materials: [mats.windowWarm2, mats.windowDim], margin: 1.0, offset: 0.12, aspect: 1.2, name: 'blue-note-sw-window' });
    }
    // R8.29: ブルーノート前のパティオ（木の格子フェンス、カフェテーブル、椅子、植栽、電飾）
    {
      const latticeMat = sharedMat('blueNotePatioLattice', () =>
        new THREE.MeshStandardMaterial({ color: '#9a5d38', roughness: 0.66, metalness: 0.12, emissive: '#3b1e10', emissiveIntensity: 0.36 }),
      ) as THREE.Material;
      const postItems: InstanceItem[] = [];
      const roundTableItems: InstanceItem[] = [];
      const tablePedestalItems: InstanceItem[] = [];
      const chairSeatItems: InstanceItem[] = [];
      const chairBackItems: InstanceItem[] = [];
      const chairLegItems: InstanceItem[] = [];
      const planterItems: InstanceItem[] = [];
      const planterHedgeItems: InstanceItem[] = [];

      const addLatticeRun = (p0: { x: number; z: number }, p1: { x: number; z: number }, withCollider: boolean): void => {
        const dx = p1.x - p0.x;
        const dz = p1.z - p0.z;
        const L = Math.hypot(dx, dz);
        if (L < 0.25) return;
        const ux = dx / L;
        const uz = dz / L;
        const rot = -Math.atan2(uz, ux);
        const posts = Math.max(1, Math.round(L / 1.55));
        for (let i = 0; i <= posts; i++) {
          const t = i / posts;
          postItems.push({ x: p0.x + dx * t, y: G + 0.62, z: p0.z + dz * t, sx: 0.085, sy: 1.24, sz: 0.085, rotY: rot });
        }
        for (const y of [G + 1.18, G + 0.16]) {
          addBox(scene, { material: latticeMat, cx: (p0.x + p1.x) / 2, cz: (p0.z + p1.z) / 2, sx: L, sy: 0.055, sz: 0.055, y0: y, y1: y + 0.06, rotY: rot, name: 'blue-note-patio-rail' });
        }
        for (let i = 0; i < posts; i++) {
          const t0 = i / posts;
          const t1 = (i + 1) / posts;
          const ax = p0.x + dx * t0;
          const az = p0.z + dz * t0;
          const bx = p0.x + dx * t1;
          const bz = p0.z + dz * t1;
          addChordBox(scene, { x: ax, y: G + 0.22, z: az }, { x: bx, y: G + 1.16, z: bz }, 0.04, 0.055, latticeMat, 'blue-note-patio-lattice');
          addChordBox(scene, { x: bx, y: G + 0.22, z: bz }, { x: ax, y: G + 1.16, z: az }, 0.04, 0.055, latticeMat, 'blue-note-patio-lattice');
        }
        if (withCollider) collision.addWall(p0.x, p0.z, p1.x, p1.z, 'blue-note-patio-fence');
        // フェンス上端の控えめな電飾
        const nLights = Math.max(2, Math.round(L / 1.25));
        for (let i = 0; i <= nLights; i++) {
          const t = i / nLights;
          ctx.addGold(p0.x + dx * t, G + 1.32, p0.z + dz * t);
        }
      };

      const addChair = (cx: number, cz: number, awayX: number, awayZ: number): void => {
        const rotY = Math.atan2(awayX, awayZ);
        chairSeatItems.push({ x: cx, y: G + 0.48, z: cz, sx: 0.44, sy: 0.055, sz: 0.44, rotY });
        chairBackItems.push({ x: cx + awayX * 0.205, y: G + 0.78, z: cz + awayZ * 0.205, sx: 0.44, sy: 0.46, sz: 0.055, rotY });
        const rx = awayZ;
        const rz = -awayX;
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            chairLegItems.push({ x: cx + rx * sx * 0.18 - awayX * sz * 0.18, y: G + 0.24, z: cz + rz * sx * 0.18 - awayZ * sz * 0.18, sx: 0.045, sy: 0.48, sz: 0.045, rotY });
          }
        }
      };

      const pods: [number, number][] = [[5.0, 13.6], [23.0, 32.2]];
      const tableSpots: [number, number][] = [[7.0, 2.35], [11.4, 3.1], [24.8, 2.3], [30.2, 3.0]];
      for (const [d0, d1] of pods) {
        const outA = 1.42;
        const outB = 3.85;
        const a0 = bnAt(d0, outB);
        const a1 = bnAt(d1, outB);
        addLatticeRun(a0, a1, true);
        const fl = bnAt(d0, outA + 0.25);
        const fr = bnAt(d1, outA + 0.25);
        addLatticeRun(fl, a0, true);
        addLatticeRun(a1, fr, true);
        // 植栽枡（両端）
        for (const [d, out] of [[d0 + 0.3, outA + 0.35], [d1 - 0.3, outB - 0.45]] as [number, number][]) {
          const p = bnAt(d, out);
          planterItems.push({ x: p.x, y: G + 0.24, z: p.z, sx: 0.56, sy: 0.48, sz: 0.56, rotY: faceRot });
          planterHedgeItems.push({ x: p.x, y: G + 0.66, z: p.z, sx: 0.46, sy: 0.42, sz: 0.46, rotY: faceRot });
        }
      }
      for (const [d, out] of tableSpots) {
        const p = bnAt(d, out);
        roundTableItems.push({ x: p.x, y: G + 0.79, z: p.z, sx: 0.54, sy: 0.055, sz: 0.54 });
        tablePedestalItems.push({ x: p.x, y: G + 0.39, z: p.z, sx: 0.075, sy: 0.78, sz: 0.075 });
        collision.addBoxCenter(p.x, p.z, 1.0, 1.0, 'blue-note-patio-table');
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI * 2 + d * 0.2;
          const ax = Math.cos(a);
          const az = Math.sin(a);
          addChair(p.x + ax * 0.98, p.z + az * 0.98, ax, az);
        }
      }
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), latticeMat, postItems, 'blue-note-patio-posts');
      addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 16), mats.woodDark, roundTableItems, 'blue-note-patio-table-tops');
      addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 10), mats.metalDark, tablePedestalItems, 'blue-note-patio-table-legs');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.woodDark, chairSeatItems, 'blue-note-patio-chair-seats');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.woodDark, chairBackItems, 'blue-note-patio-chair-backs');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, chairLegItems, 'blue-note-patio-chair-legs');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5RoseStone, planterItems, 'blue-note-patio-planters');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.foliageLit, planterHedgeItems, 'blue-note-patio-planter-greens');
    }
    const bl = new THREE.PointLight('#ffd2a2', 360, 32, 1.5);
    const blPos = bnAt(len * 0.5, 2.5);
    bl.position.set(blPos.x, G + 5.4, blPos.z);
    scene.add(bl);
    ctx.addPointLight(bl, 360, 250);
  }

  // ============================================================
  // サッポロホールディングス本社 / YEBISU BREWERY TOKYO（OSM way 93182038・7 階 33.6m）
  // ============================================================
  {
    // R8.13: 赤褐色レンガ＋小さい正方形窓＋白い上層の専用ファサード（Step 0 の外観所見を反映）
    const side = makeFacadeMat(tex.headquartersFacade, { tint: '#fff2e4' });
    addPrism(scene, { pts: SAPPORO_HQ_POLY, y0: G, y1: G + 33.6, side, top: mats.roofDark, uScale: 24, uvScale: [0.95, 1.0], name: 'sapporo-hq-brewery' });
    addPolygonColliders(collision, SAPPORO_HQ_POLY, 'sapporo-hq-brewery');

    // R8.31 (C-01): サッポロ本社の段状テラス・円筒ガラス階段塔・屋上設備・赤レンガの陰影
    // NE ファサード（北西角 p3 → 南東角 p4）を基準に、外向き法線 n へ迫り出す。
    {
      const ax = 470.4;
      const az = 427.8;
      const bx = 508.5;
      const bz = 466.3;
      const fdx = bx - ax;
      const fdz = bz - az;
      const flen = Math.hypot(fdx, fdz);
      const ux = fdx / flen;
      const uz = fdz / flen;
      const nx = uz; // 北東向きの外向き法線
      const nz = -ux;
      const fRot = -Math.atan2(uz, ux);
      const atF = (s: number, d: number): { x: number; z: number } => ({ x: ax + ux * s + nx * d, z: az + uz * s + nz * d });
      const unitBox = new THREE.BoxGeometry(1, 1, 1);

      const stairGlassMat = sharedMat('hqStairGlass', () =>
        new THREE.MeshStandardMaterial({
          color: '#3d6b7d',
          roughness: 0.1,
          metalness: 0.42,
          transparent: true,
          opacity: 0.48,
          depthWrite: false,
          side: THREE.DoubleSide,
          emissive: '#2c556b',
          emissiveIntensity: 0.65,
          envMap: tex.nightEnv,
          envMapIntensity: 1.25,
        }),
      ) as THREE.Material;
      const stairTreadMat = sharedMat('hqStairTread', () =>
        new THREE.MeshStandardMaterial({
          color: '#f0dcb4',
          roughness: 0.6,
          metalness: 0.05,
          emissive: '#8a6532',
          emissiveIntensity: 0.85,
          side: THREE.DoubleSide,
        }),
      ) as THREE.Material;
      const stairSteelMat = sharedMat('hqStairSteel', () =>
        new THREE.MeshStandardMaterial({
          color: '#2a2f38',
          roughness: 0.34,
          metalness: 0.72,
          emissive: '#1b222b',
          emissiveIntensity: 0.35,
          envMap: tex.nightEnv,
          envMapIntensity: 0.7,
          side: THREE.DoubleSide,
        }),
      ) as THREE.Material;
      const stairCoreMat = sharedMat('hqStairCore', () =>
        new THREE.MeshStandardMaterial({ color: '#4a2f22', roughness: 0.85, metalness: 0.05, emissive: '#5a3520', emissiveIntensity: 0.35 }),
      ) as THREE.Material;

      const creamItems: InstanceItem[] = [];
      const roseItems: InstanceItem[] = [];
      const darkBrickItems: InstanceItem[] = [];
      const snowItems: InstanceItem[] = [];
      const hedgeItems: InstanceItem[] = [];
      const coniferItems: InstanceItem[] = [];
      const steelItems: InstanceItem[] = [];
      const metalBoxItems: InstanceItem[] = [];
      const pushLocalBox = (arr: InstanceItem[], s: number, d: number, y0: number, y1: number, sx: number, sz: number, rotY = fRot): void => {
        const p = atF(s, d);
        arr.push({ x: p.x, y: (y0 + y1) / 2, z: p.z, sx, sy: y1 - y0, sz, rotY });
      };

      // ---- 1. 円筒ガラス階段塔（NEファサード北西端に抱かせる。地上の歩行を妨げない位置） ----
      const towerC = atF(3.6, 0.55);
      const TR = 2.55;
      const tBase = G + 1.12;
      const tTop = G + 39.6;
      const towerH = tTop - tBase;
      {
        const plinth = new THREE.Mesh(new THREE.CylinderGeometry(TR + 0.26, TR + 0.36, 0.85, 28, 1), mats.b5RoseStone);
        plinth.position.set(towerC.x, G + 0.425, towerC.z);
        plinth.name = 'sapporo-stair-tower-plinth';
        scene.add(plinth);
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(TR + 0.34, TR + 0.36, 0.27, 28, 1), mats.b5CreamTrim);
        collar.position.set(towerC.x, G + 0.985, towerC.z);
        collar.name = 'sapporo-stair-tower-collar';
        scene.add(collar);

        const glassCyl = new THREE.Mesh(new THREE.CylinderGeometry(TR, TR, towerH, 28, 1, true), stairGlassMat);
        glassCyl.position.set(towerC.x, tBase + towerH / 2, towerC.z);
        glassCyl.name = 'sapporo-stair-tower-glass';
        scene.add(glassCyl);

        const coreH = tTop - 0.6 - tBase;
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, coreH, 16, 1), stairCoreMat);
        core.position.set(towerC.x, tBase + coreH / 2, towerC.z);
        core.name = 'sapporo-stair-tower-core';
        scene.add(core);

        // 内部の螺旋階段（ブルーのガラス越しに暖色の踏み板と真鍮の手すりが見える）
        const turns = 8.25;
        const segs = 180;
        const stairY0 = tBase + 0.55;
        const stairRise = towerH - 2.2;
        const stairPos: number[] = [];
        const railPos: number[] = [];
        const stairIdx: number[] = [];
        const railIdx: number[] = [];
        for (let i = 0; i <= segs; i++) {
          const t = i / segs;
          const ang = -Math.PI * 0.5 + t * turns * Math.PI * 2;
          const ca = Math.cos(ang);
          const sa = Math.sin(ang);
          const y = stairY0 + t * stairRise;
          stairPos.push(towerC.x + ca * 0.86, y, towerC.z + sa * 0.86, towerC.x + ca * 2.33, y, towerC.z + sa * 2.33);
          railPos.push(towerC.x + ca * 2.28, y + 1.0, towerC.z + sa * 2.28, towerC.x + ca * 2.35, y + 1.0, towerC.z + sa * 2.35);
          if (i < segs) {
            const a = i * 2;
            stairIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
            railIdx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
          }
        }
        const stairGeo = new THREE.BufferGeometry();
        stairGeo.setAttribute('position', new THREE.Float32BufferAttribute(stairPos, 3));
        stairGeo.setIndex(stairIdx);
        stairGeo.computeVertexNormals();
        const spiral = new THREE.Mesh(stairGeo, stairTreadMat);
        spiral.name = 'sapporo-stair-tower-spiral';
        scene.add(spiral);
        const railGeo = new THREE.BufferGeometry();
        railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPos, 3));
        railGeo.setIndex(railIdx);
        railGeo.computeVertexNormals();
        const handrail = new THREE.Mesh(railGeo, mats.metalBrass);
        handrail.name = 'sapporo-stair-tower-handrail';
        scene.add(handrail);

        // 螺旋階段まわりの電飾
        for (let i = 0; i <= segs; i += 5) {
          const t = i / segs;
          const ang = -Math.PI * 0.5 + t * turns * Math.PI * 2;
          const y = stairY0 + t * stairRise;
          const lx = towerC.x + Math.cos(ang) * 2.0;
          const lz = towerC.z + Math.sin(ang) * 2.0;
          ctx.addGold(lx, y + 0.35, lz);
          if (i % 25 === 0) ctx.addSparkle(lx, y + 0.4, lz);
        }

        // 塔の頂部（クリーム石のクラウン・暗色の円錐屋根・真鍮のフィニアル）
        const crown = new THREE.Mesh(new THREE.CylinderGeometry(TR + 0.36, TR + 0.36, 0.5, 28, 1), mats.b5CreamTrim);
        crown.position.set(towerC.x, tTop + 0.25, towerC.z);
        crown.name = 'sapporo-stair-tower-crown';
        scene.add(crown);
        const towerRoof = new THREE.Mesh(new THREE.ConeGeometry(TR + 0.3, 2.2, 28, 1), mats.metalDark);
        towerRoof.position.set(towerC.x, tTop + 0.5 + 1.1, towerC.z);
        towerRoof.name = 'sapporo-stair-tower-roof';
        scene.add(towerRoof);
        const finialRod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.8, 8), mats.metalBrass);
        finialRod.position.set(towerC.x, tTop + 3.6, towerC.z);
        finialRod.name = 'sapporo-stair-tower-finial-rod';
        scene.add(finialRod);
        const finialBall = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8), mats.metalBrass);
        finialBall.position.set(towerC.x, tTop + 4.6, towerC.z);
        finialBall.name = 'sapporo-stair-tower-finial';
        scene.add(finialBall);
        ctx.addSparkle(towerC.x, tTop + 4.6, towerC.z);
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2;
          ctx.addGold(towerC.x + Math.cos(a) * (TR + 0.42), tTop + 0.58, towerC.z + Math.sin(a) * (TR + 0.42));
        }

        // 縦枠（マリオン）。リング・ルーバー・手すり支柱などと同じ鋼材のインスタンスにまとめる
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2 + 0.2;
          steelItems.push({
            x: towerC.x + Math.cos(a) * (TR + 0.04),
            y: tBase + (towerH + 0.45) / 2,
            z: towerC.z + Math.sin(a) * (TR + 0.04),
            sx: i % 2 === 0 ? 0.11 : 0.08,
            sy: towerH + 0.45,
            sz: i % 2 === 0 ? 0.14 : 0.1,
          });
        }
        // 階ごとの真鍮の水平リング
        const ringItems: InstanceItem[] = [];
        for (let i = 1; i <= 8; i++) ringItems.push({ x: towerC.x, y: G + 4.8 * i + 0.02, z: towerC.z, rx: Math.PI / 2 });
        addInstances(scene, new THREE.TorusGeometry(TR + 0.04, 0.075, 6, 28), mats.metalBrass, ringItems, 'sapporo-stair-tower-ring');

        // 八角形の当たり判定（塔の台座より少し広く取る）
        const octPts: Vec2[] = [];
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          octPts.push({ x: towerC.x + Math.cos(a) * (TR + 0.36), z: towerC.z + Math.sin(a) * (TR + 0.36) });
        }
        addPolygonColliders(collision, octPts, 'sapporo-glass-stair-tower');
      }

      // ---- 2. 段状テラス（下段 G+14.64・上段 G+24.35）----
      const addPlanter = (s: number, d: number, baseY: number, lit: boolean): void => {
        pushLocalBox(roseItems, s, d, baseY, baseY + 0.55, 2.5, 0.88);
        pushLocalBox(hedgeItems, s, d, baseY + 0.55, baseY + 1.0, 2.2, 0.64);
        pushLocalBox(snowItems, s, d, baseY + 1.0, baseY + 1.05, 2.1, 0.58);
        const p = atF(s, d);
        coniferItems.push({ x: p.x, y: baseY + 1.85, z: p.z, sx: 0.95, sy: 1.0, sz: 0.95 });
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * Math.PI * 2;
          const rr = 0.43 - (k % 3) * 0.12;
          const hh = 0.35 + (k % 3) * 0.38;
          if (lit) ctx.addGold(p.x + Math.cos(a) * rr, baseY + 1.0 + hh, p.z + Math.sin(a) * rr);
        }
        if (lit) ctx.addSparkle(p.x, baseY + 2.72, p.z);
      };
      const buildTerrace = (ty: number, s0: number, s1: number, D: number, planterS: number[]): void => {
        const L = s1 - s0;
        const sm = (s0 + s1) / 2;
        // 床スラブ（ファサードに 0.1m 食い込ませる）
        pushLocalBox(creamItems, sm, (D - 0.1) / 2, ty - 0.32, ty, L, D + 0.1);
        // 迫り出しを支えるレンガの持ち送り
        const n = Math.max(3, Math.round(L / 2.6));
        for (let i = 0; i < n; i++) {
          const s = s0 + 0.9 + (i / (n - 1)) * (L - 1.8);
          pushLocalBox(darkBrickItems, s, D - 0.78, ty - 0.92, ty - 0.32, 0.36, 1.15);
        }
        // パラペット（正面・両端）と笠・雪
        const parH = 0.88;
        pushLocalBox(roseItems, sm, D - 0.12, ty, ty + parH, L, 0.24);
        pushLocalBox(creamItems, sm, D - 0.12, ty + parH, ty + parH + 0.14, L + 0.24, 0.36);
        pushLocalBox(snowItems, sm, D - 0.12, ty + parH + 0.14, ty + parH + 0.2, L + 0.16, 0.3);
        for (const side of [-1, 1]) {
          const s = sm + side * (L / 2 - 0.12);
          pushLocalBox(roseItems, s, (D - 0.24) / 2, ty, ty + parH, 0.24, D - 0.24);
          pushLocalBox(creamItems, s, (D - 0.24) / 2, ty + parH, ty + parH + 0.14, 0.36, D - 0.12);
          pushLocalBox(snowItems, s, (D - 0.24) / 2, ty + parH + 0.14, ty + parH + 0.2, 0.3, Math.max(0.2, D - 0.24));
        }
        // 植栽枡と常緑の低木・小さな針葉樹
        for (const s of planterS) addPlanter(s, D - 0.66, ty, true);
        // パラペット天端の電飾
        const count = Math.round(L / 0.9);
        for (let i = 0; i <= count; i++) {
          const s = s0 + 0.3 + (i / count) * (L - 0.6);
          const p = atF(s, D + 0.06);
          ctx.addGold(p.x, ty + parH + 0.2, p.z);
          if (i % 4 === 0) ctx.addSparkle(p.x, ty + parH + 0.21, p.z);
        }
      };
      buildTerrace(G + 14.64, 10.0, 38.0, 1.7, [15.2, 24.0, 32.8]);
      buildTerrace(G + 24.35, 15.0, 33.0, 1.45, [19.6, 24.0, 28.4]);

      // ---- 3. 赤レンガの陰影（石の帯・南東角のキョイン・屋上のコーニス）----
      pushLocalBox(creamItems, (7.2 + flen) / 2, 0.04, G + 4.62, G + 4.84, flen - 7.2, 0.3);
      pushLocalBox(creamItems, (7.2 + flen) / 2, 0.04, G + 29.45, G + 29.63, flen - 7.2, 0.28);
      pushLocalBox(creamItems, flen / 2, -0.12, G + 33.46, G + 33.88, flen + 0.4, 0.56);
      pushLocalBox(snowItems, flen / 2, -0.12, G + 33.88, G + 33.95, flen + 0.32, 0.5);
      for (let i = 0; i < 10; i++) {
        const y0 = G + 5.0 + i * 2.35;
        const wide = i % 2 === 0;
        pushLocalBox(creamItems, flen - (wide ? 0.52 : 0.4), 0.14, y0, y0 + 0.72, wide ? 1.04 : 0.8, 0.34);
      }

      // ---- 4. 屋上テラス（NE寄り）・手すり・植栽 ----
      const deckY = G + 33.76;
      const deckS0 = 8.0;
      const deckS1 = 46.0;
      const deckL = deckS1 - deckS0;
      const deckSm = (deckS0 + deckS1) / 2;
      {
        const deckC = atF(deckSm, -2.85);
        addBox(scene, { material: mats.b5RosePaving, cx: deckC.x, cz: deckC.z, sx: deckL, sy: 0.16, sz: 4.7, y0: G + 33.6, y1: deckY, rotY: fRot, name: 'sapporo-roof-terrace-deck' });
        const glassC = atF(deckSm, -0.58);
        addBox(scene, { material: stairGlassMat, cx: glassC.x, cz: glassC.z, sx: deckL, sy: 0.95, sz: 0.05, y0: deckY, y1: deckY + 0.95, rotY: fRot, name: 'sapporo-roof-terrace-glass' });
        pushLocalBox(steelItems, deckSm, -0.58, deckY + 0.94, deckY + 1.02, deckL + 0.1, 0.1);
        for (let i = 0; i < 16; i++) {
          const s = deckS0 + 0.5 + (i / 15) * (deckL - 1.0);
          pushLocalBox(steelItems, s, -0.58, deckY, deckY + 0.98, 0.09, 0.13);
        }
        for (let i = 0; i <= 32; i++) {
          const s = deckS0 + 0.4 + (i / 32) * (deckL - 0.8);
          const p = atF(s, -0.52);
          ctx.addGold(p.x, deckY + 0.45 + (i % 2) * 0.22, p.z);
          if (i % 4 === 0) ctx.addSparkle(p.x, deckY + 0.5, p.z);
        }
        for (const s of [12.5, 22.0, 31.5, 41.0]) addPlanter(s, -4.0, deckY, true);
      }

      // ---- 5. 屋上設備（機械室・空調室外機・ファン・ベント・アンテナ）----
      const mechY0 = G + 33.6;
      {
        const mechS = 13.5;
        const mechD = -10.5;
        const mechC = atF(mechS, mechD);
        const mechW = 7.0;
        const mechDep = 4.2;
        const mechY1 = mechY0 + 4.2;
        addBox(scene, { material: mats.brick, cx: mechC.x, cz: mechC.z, sx: mechW, sz: mechDep, y0: mechY0, y1: mechY1, rotY: fRot, name: 'sapporo-roof-mech-penthouse' });
        pushLocalBox(creamItems, mechS, mechD, mechY1, mechY1 + 0.32, mechW + 0.4, mechDep + 0.4);
        pushLocalBox(snowItems, mechS, mechD, mechY1 + 0.32, mechY1 + 0.39, mechW + 0.25, mechDep + 0.25);
        for (let i = 0; i < 6; i++) {
          pushLocalBox(steelItems, mechS, mechD + mechDep / 2 + 0.07, mechY0 + 0.8 + i * 0.52, mechY0 + 1.0 + i * 0.52, mechW - 0.8, 0.14);
        }
        for (let i = 0; i < 4; i++) {
          pushLocalBox(steelItems, mechS - mechW / 2 - 0.07, mechD, mechY0 + 0.8 + i * 0.52, mechY0 + 1.0 + i * 0.52, 0.14, mechDep - 0.8);
        }

        // 空調室外機 3 台（天面にファンのリング）
        const hvac = [
          { s: 38.5, d: -9.2, rot: fRot },
          { s: 43.0, d: -13.0, rot: fRot },
          { s: 35.0, d: -15.2, rot: fRot + Math.PI / 2 },
        ];
        const fanItems: InstanceItem[] = [];
        for (const h of hvac) {
          const p = atF(h.s, h.d);
          metalBoxItems.push({ x: p.x, y: mechY0 + 1.0, z: p.z, sx: 3.4, sy: 2.0, sz: 1.6, rotY: h.rot });
          fanItems.push({ x: p.x, y: mechY0 + 2.03, z: p.z, rx: Math.PI / 2 });
        }
        addInstances(scene, new THREE.TorusGeometry(0.62, 0.09, 6, 20), mats.metalDark, fanItems, 'sapporo-roof-hvac-fan');

        // ベント煙突 3 本
        const stackItems: InstanceItem[] = [];
        for (const [s, d] of [[22.0, -14.2], [26.5, -17.0], [18.5, -17.2]] as [number, number][]) {
          const p = atF(s, d);
          stackItems.push({ x: p.x, y: mechY0 + 1.4, z: p.z });
          pushLocalBox(snowItems, s, d, mechY0 + 2.78, mechY0 + 2.84, 0.86, 0.86);
        }
        addInstances(scene, new THREE.CylinderGeometry(0.34, 0.4, 2.8, 12), mats.metalLight, stackItems, 'sapporo-roof-vent-stack');

        // アンテナマストと赤い航空障害灯
        const mastBase = atF(30.0, -11.0);
        const mastH = 7.6;
        const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, mastH, 8), mats.metalDark);
        mast.position.set(mastBase.x, mechY0 + mastH / 2, mastBase.z);
        mast.name = 'sapporo-roof-antenna-mast';
        scene.add(mast);
        for (let i = 0; i < 3; i++) {
          steelItems.push({ x: mastBase.x, y: mechY0 + 4.6 + i * 1.1, z: mastBase.z, sx: 1.8 - i * 0.4, sy: 0.07, sz: 0.07, rotY: -Math.PI / 4 + i * (Math.PI / 3) });
        }
        ctx.addRed(mastBase.x, mechY0 + mastH + 0.12, mastBase.z);
      }

      // ---- 6. 白いペントハウス両端のガラスカーテンウォール（既存の帯窓と合わせて四角いガラスの王冠に）----
      {
        const phCx = 471;
        const phCz = 463;
        const tH = { x: Math.SQRT1_2, z: Math.SQRT1_2 };
        const nH = { x: Math.SQRT1_2, z: -Math.SQRT1_2 };
        for (const side of [-1, 1]) {
          const px = phCx + tH.x * side * 6.84;
          const pz = phCz + tH.z * side * 6.84;
          addPlane(scene, stairGlassMat, 7.3, 1.45, px, G + 36.9, pz, Math.atan2(tH.x * side, tH.z * side), 0, 'sapporo-penthouse-curtain-wall');
          for (const off of [-2.8, 0, 2.8]) {
            steelItems.push({ x: px + tH.x * side * 0.05 + nH.x * off, y: G + 36.9, z: pz + tH.z * side * 0.05 + nH.z * off, sx: 0.1, sy: 1.55, sz: 0.14 });
          }
        }
      }

      // ---- 7. インスタンスをまとめて描画（コール数を抑える）----
      addInstances(scene, unitBox, mats.b5CreamTrim, creamItems, 'sapporo-cream-trim');
      addInstances(scene, unitBox, mats.b5RoseStone, roseItems, 'sapporo-rose-stone');
      addInstances(scene, unitBox, mats.brickDark, darkBrickItems, 'sapporo-brick-corbel');
      addInstances(scene, unitBox, sharedSnowMat(), snowItems, 'sapporo-roof-snow');
      addInstances(scene, unitBox, mats.foliageLit, hedgeItems, 'sapporo-terrace-hedge');
      addInstances(scene, new THREE.ConeGeometry(0.5, 1.7, 8), mats.foliageLit, coniferItems, 'sapporo-terrace-conifer');
      addInstances(scene, unitBox, stairSteelMat, steelItems, 'sapporo-stair-steel-trim');
      addInstances(scene, unitBox, mats.metalLight, metalBoxItems, 'sapporo-roof-hvac');
    }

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
      // 屋上サイン（北西＝くすのき通り／本社正面を向く創作名。実在ロゴは使わない）
      // R8.14: 屋根の奥に置くと北側の地上から屋根の縁に隠れるため、北西の軒先（パラペット際）に載せる。
      {
        const p0 = SAPPORO_HQ_POLY[0];
        const p1 = SAPPORO_HQ_POLY[1];
        const edx = p1.x - p0.x;
        const edz = p1.z - p0.z;
        const elen = Math.hypot(edx, edz);
        const etx = edx / elen;
        const etz = edz / elen;
        const enx = etz; // 北西向きの外向き法線
        const enz = -etx;
        const emx = (p0.x + p1.x) / 2;
        const emz = (p0.z + p1.z) / 2;
        const faceRot = -Math.atan2(etz, etx);
        // 看板面（外向き）・背板・支柱の奥行きを軒先からの張り出しで決める
        const signX = emx + enx * 0.45;
        const signZ = emz + enz * 0.45;
        const backX = emx + enx * 0.22;
        const backZ = emz + enz * 0.22;
        addBox(scene, { material: mats.woodDark, cx: backX, cz: backZ, sx: 9.1, sy: 1.95, sz: 0.24, y0: G + 34.375, y1: G + 36.325, rotY: faceRot, name: 'sapporo-rooftop-sign-backing' });
        addGardenSign(ctx, 'gardenBrewery', 8.8, 1.65, signX, G + 35.35, signZ, Math.atan2(enx, enz));
        for (const off of [-3.8, -1.3, 1.3, 3.8]) {
          const px = emx + etx * off + enx * 0.06;
          const pz = emz + etz * off + enz * 0.06;
          addBox(scene, { material: mats.metalDark, cx: px, cz: pz, sx: 0.15, sy: 2.75, sz: 0.15, y0: G + 33.6, y1: G + 36.35, rotY: faceRot, name: 'sapporo-rooftop-sign-post' });
          // 屋根側へ渡す控え柱（風対策の斜め材の代わりの短い支柱）
          addBox(scene, { material: mats.metalDark, cx: emx + etx * off - enx * 0.55, cz: emz + etz * off - enz * 0.55, sx: 0.12, sy: 1.1, sz: 0.12, y0: G + 33.6, y1: G + 34.7, rotY: faceRot, name: 'sapporo-rooftop-sign-brace' });
        }
        addBox(scene, { material: mats.metalBrass, cx: emx + enx * 0.36, cz: emz + enz * 0.36, sx: 8.95, sy: 0.09, sz: 0.1, y0: G + 36.22, y1: G + 36.31, rotY: faceRot, name: 'sapporo-rooftop-sign-rod' });
        for (let i = 0; i <= 10; i++) {
          const off = -4.25 + (i / 10) * 8.5;
          ctx.addGold(emx + etx * off + enx * 0.5, G + 36.42, emz + etz * off + enz * 0.5);
          if (i % 4 === 0) ctx.addSparkle(emx + etx * off + enx * 0.54, G + 36.46, emz + etz * off + enz * 0.54);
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
  // R8.14: サッポロ本社前の記念物広場（北西側）と、本社北東側の水辺の庭園
  // OSM: historic=monument（約 443,422）／ leisure=garden＋natural=water（本社北東側）
  // 大型の円形噴水や、本社北東に張り出す建物は置かない。
  // ============================================================
  {
    const monumentX = 443.0;
    const monumentZ = 422.8;
    const stoneTrim = sharedMat('blueNoteStoneTrim', () =>
      new THREE.MeshStandardMaterial({ color: '#d9c9ad', roughness: 0.76, metalness: 0.03, emissive: '#4a3c28', emissiveIntensity: 0.3 }),
    ) as THREE.Material;
    const inlayMat = sharedMat('sapporoSquareInlayStone', () =>
      new THREE.MeshStandardMaterial({ color: '#b8957f', roughness: 0.8, metalness: 0.04, emissive: '#3a271e', emissiveIntensity: 0.22 }),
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

    // ---- 記念物広場：円形の敷石と、北西に寄せた控えめな花壇 ----
    {
      const outerTex = tex.brickPaving.clone();
      outerTex.wrapS = THREE.RepeatWrapping;
      outerTex.wrapT = THREE.RepeatWrapping;
      outerTex.repeat.set(4.0, 4.0);
      outerTex.needsUpdate = true;
      const outerMat = new THREE.MeshStandardMaterial({
        map: outerTex,
        color: '#ceb39b',
        roughness: 0.8,
        metalness: 0.05,
        emissive: '#2a1b13',
        emissiveIntensity: 0.2,
      });
      const outer = new THREE.Mesh(new THREE.CircleGeometry(8.4, 48), outerMat);
      outer.rotation.x = -Math.PI / 2;
      outer.position.set(monumentX, G + 0.016, monumentZ);
      outer.name = 'sapporo-monument-paving-outer';
      scene.add(outer);

      const outerRing = new THREE.Mesh(new THREE.RingGeometry(8.34, 8.54, 56), inlayMat);
      outerRing.rotation.x = -Math.PI / 2;
      outerRing.position.set(monumentX, G + 0.024, monumentZ);
      outerRing.name = 'sapporo-monument-paving-outer-ring';
      scene.add(outerRing);

      const innerTex = tex.stonePaving.clone();
      innerTex.wrapS = THREE.RepeatWrapping;
      innerTex.wrapT = THREE.RepeatWrapping;
      innerTex.repeat.set(2.4, 2.4);
      innerTex.needsUpdate = true;
      const innerMat = new THREE.MeshStandardMaterial({
        map: innerTex,
        color: '#c8ab93',
        roughness: 0.78,
        metalness: 0.05,
        emissive: '#3a281c',
        emissiveIntensity: 0.22,
      });
      const inner = new THREE.Mesh(new THREE.CircleGeometry(4.3, 40), innerMat);
      inner.rotation.x = -Math.PI / 2;
      inner.position.set(monumentX, G + 0.022, monumentZ);
      inner.name = 'sapporo-monument-paving-inner';
      scene.add(inner);

      const innerRing = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.33, 48), inlayMat);
      innerRing.rotation.x = -Math.PI / 2;
      innerRing.position.set(monumentX, G + 0.028, monumentZ);
      innerRing.name = 'sapporo-monument-paving-inner-ring';
      scene.add(innerRing);

      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const rr = 6.35;
        addBox(scene, {
          material: inlayMat,
          cx: monumentX + Math.cos(ang) * rr,
          cz: monumentZ + Math.sin(ang) * rr,
          sx: 3.75,
          sy: 0.03,
          sz: 0.14,
          y0: G + 0.018,
          y1: G + 0.048,
          rotY: -ang,
          name: 'sapporo-monument-paving-spoke',
        });
      }
    }

    // ---- 黒い抽象彫刻（石の台座＋削り出した石の主塊＋黒い岩＋三日月形の金属） ----
    const sculptureBaseY = G + 0.54;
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
      const plinth1 = new THREE.Mesh(new THREE.CylinderGeometry(2.88, 3.02, 0.26, 8), mats.stoneDark);
      plinth1.rotation.y = Math.PI / 8;
      plinth1.position.set(monumentX, G + 0.13, monumentZ);
      plinth1.name = 'sapporo-monument-plinth-lower';
      scene.add(plinth1);
      const plinth2 = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.62, 0.22, 8), mats.stoneDark);
      plinth2.rotation.y = Math.PI / 8;
      plinth2.position.set(monumentX, G + 0.37, monumentZ);
      plinth2.name = 'sapporo-monument-plinth-upper';
      scene.add(plinth2);
      const plinthCap = new THREE.Mesh(new THREE.CylinderGeometry(2.52, 2.56, 0.06, 24), stoneTrim);
      plinthCap.position.set(monumentX, G + 0.51, monumentZ);
      plinthCap.name = 'sapporo-monument-plinth-cap';
      scene.add(plinthCap);

      // 主塊（下段・上段）と、わりばし状に立てた欠片
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.28, 1.68, 6, 1), stoneMat);
      lower.scale.z = 0.66;
      lower.rotation.y = 0.35;
      lower.position.set(monumentX - 0.32, sculptureBaseY + 0.84, monumentZ + 0.1);
      lower.name = 'sapporo-monument-stone-lower';
      scene.add(lower);

      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.9, 2.75, 6, 1), stoneMat);
      upper.scale.z = 0.62;
      upper.rotation.y = 0.55;
      upper.position.set(monumentX - 0.16, sculptureBaseY + 1.68 + 1.375, monumentZ + 0.14);
      upper.name = 'sapporo-monument-stone-upper';
      scene.add(upper);

      const shard = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), stoneMat);
      shard.scale.set(0.62, 1.5, 0.55);
      shard.rotation.y = 0.9;
      shard.position.set(monumentX + 0.5, sculptureBaseY + 1.55, monumentZ + 0.32);
      shard.name = 'sapporo-monument-shard';
      scene.add(shard);

      // 手前の黒い岩（不定形）
      const blackRock = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 0), darkMat);
      blackRock.scale.set(1.28, 0.95, 1.08);
      blackRock.rotation.set(0.08, 0.7, -0.06, 'YXZ');
      blackRock.position.set(monumentX + 1.55, sculptureBaseY + 0.82, monumentZ + 0.18);
      blackRock.name = 'sapporo-monument-black-rock';
      scene.add(blackRock);

      // 三日月形の金属（大きい弧＋小さい弧）
      const crescent = new THREE.Mesh(new THREE.TorusGeometry(1.02, 0.115, 8, 28, Math.PI * 1.18), bronzeMat);
      crescent.position.set(monumentX - 0.16, sculptureBaseY + 4.55, monumentZ + 0.12);
      crescent.rotation.set(-0.18, -0.55, 0.82, 'YXZ');
      crescent.name = 'sapporo-monument-crescent-main';
      scene.add(crescent);
      const crescent2 = new THREE.Mesh(new THREE.TorusGeometry(0.64, 0.085, 6, 22, Math.PI * 1.12), bronzeMat);
      crescent2.position.set(monumentX - 0.85, sculptureBaseY + 4.0, monumentZ + 0.28);
      crescent2.rotation.set(0.12, -0.45, -0.55, 'YXZ');
      crescent2.name = 'sapporo-monument-crescent-small';
      scene.add(crescent2);

      // 台座の縁に載る雪だまり
      const baseSnow: InstanceItem[] = [];
      const snowRng = createRng(8131);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + 0.25;
        const rr = snowRng.range(2.1, 2.7);
        baseSnow.push({
          x: monumentX + Math.cos(a) * rr,
          y: G + 0.57,
          z: monumentZ + Math.sin(a) * rr,
          sx: snowRng.range(0.3, 0.52),
          sy: snowRng.range(0.07, 0.12),
          sz: snowRng.range(0.28, 0.46),
          rotY: a,
        });
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), baseSnow, 'sapporo-monument-snow');
      collision.addBoxCenter(monumentX, monumentZ, 5.6, 5.6, 'sapporo-monument');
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
      addBox(scene, { material: bedBrickMat, cx, cz, sx: w, sy: 0.56, sz: d, y0: G, y1: G + 0.56, rotY, name: 'sapporo-garden-bed' });
      addBox(scene, { material: mats.creamStone, cx, cz, sx: w + 0.16, sy: 0.1, sz: d + 0.16, y0: G + 0.52, y1: G + 0.62, rotY, name: 'sapporo-garden-bed-cap' });
      addBox(scene, { material: mats.foliageLit, cx, cz, sx: w - 0.35, sy: 0.24, sz: d - 0.35, y0: G + 0.6, y1: G + 0.84, rotY, name: 'sapporo-garden-bed-greens' });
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
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), bedSnow, 'sapporo-garden-bed-snow');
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
          leafScale: opts.leafScale ?? 0.68,
        });
        ctx.addSparkle(cx, G + opts.treeHeight + 0.15, cz);
      }
      const hx = Math.abs(c) * (w / 2) + Math.abs(s) * (d / 2);
      const hz = Math.abs(s) * (w / 2) + Math.abs(c) * (d / 2);
      collision.addBoxCenter(cx, cz, hx * 2 + 0.08, hz * 2 + 0.08, 'sapporo-garden-bed');
    };

    // 記念物広場の控えめな植栽帯（歩行ルートの南北に離して置く）
    addBed(432.5, 430.0, 4.2, 1.55, 0.1, 8151, { flowerCount: 12 });
    addBed(438.2, 406.8, 4.4, 1.55, -0.04, 8152, { flowerCount: 12 });

    // ---- 本社北東側の水辺の庭園（R8.29: 矩形の暗色タイル水盤＋ローズ石の縁＋レンガ階段） ----
    // 本社の北東壁に沿うローカル座標 (s: 南東, v: 北東) で矩形の水盤を定義する。
    const poolP0 = { x: 470.4, z: 427.8 };
    const poolU = { x: Math.SQRT1_2, z: Math.SQRT1_2 };
    const poolV = { x: Math.SQRT1_2, z: -Math.SQRT1_2 };
    const poolS0 = 16.0;
    const poolS1 = 38.0;
    const poolV0 = 1.0;
    const poolV1 = 6.5;
    const poolAt = (s: number, v: number): { x: number; z: number } => ({
      x: poolP0.x + poolU.x * s + poolV.x * v,
      z: poolP0.z + poolU.z * s + poolV.z * v,
    });
    const poolCorners: [number, number][] = [
      [poolS0, poolV0],
      [poolS1, poolV0],
      [poolS1, poolV1],
      [poolS0, poolV1],
    ];
    // 庭園の下地（池の外側の芝・苔。冬なので落ち着いた緑）
    const gardenPts: [number, number][] = [
      [484.5, 434.0], [473.4, 421.7], [473.5, 418.6], [476.7, 417.4], [480.5, 416.6], [485.6, 415.8], [491.2, 416.2], [497.3, 418.0],
      [503.0, 420.2], [507.5, 423.1], [511.5, 427.1], [515.6, 431.9], [518.3, 436.5], [520.2, 441.2], [521.0, 447.3], [521.0, 453.5],
      [520.3, 458.9], [519.1, 462.9], [514.9, 463.6], [503.3, 452.5], [503.3, 448.0], [501.8, 441.9], [497.5, 437.3], [492.3, 434.6],
      [487.9, 433.8], [484.5, 434.0],
    ];
    {
      const lawnShape = new THREE.Shape();
      lawnShape.moveTo(gardenPts[0][0], -gardenPts[0][1]);
      for (let i = 1; i < gardenPts.length; i++) lawnShape.lineTo(gardenPts[i][0], -gardenPts[i][1]);
      lawnShape.closePath();
      const lawnGeo = new THREE.ShapeGeometry(lawnShape);
      lawnGeo.rotateX(-Math.PI / 2);
      const lawnMat = sharedMat('sapporoGardenLawn', () =>
        new THREE.MeshStandardMaterial({
          color: '#46573a',
          roughness: 0.96,
          metalness: 0.0,
          emissive: '#222d1c',
          emissiveIntensity: 0.34,
          side: THREE.DoubleSide,
        }),
      ) as THREE.Material;
      const lawn = new THREE.Mesh(lawnGeo, lawnMat);
      lawn.position.y = G + 0.03;
      lawn.name = 'sapporo-garden-lawn';
      scene.add(lawn);

      // 北〜東の外縁に沿う低い石の縁取り（本社の壁に接する区間は除く）
      for (let i = 0; i < 18; i++) {
        const a = gardenPts[i];
        const b = gardenPts[i + 1];
        addChordBox(
          scene,
          { x: a[0], y: G + 0.13, z: a[1] },
          { x: b[0], y: G + 0.13, z: b[1] },
          0.24,
          0.24,
          mats.stoneDark,
          'sapporo-garden-curb',
        );
      }
    }
    {
      const basinRot = -Math.atan2(poolU.z, poolU.x); // ローカル X を (s: 南東) に合わせる
      const poolLen = poolS1 - poolS0;
      const poolDep = poolV1 - poolV0;
      const poolMid = { s: (poolS0 + poolS1) / 2, v: (poolV0 + poolV1) / 2 };
      const poolCenter = poolAt(poolMid.s, poolMid.v);

      // 水面（暗色のタイル張り。タイルは細い目地で表現する）
      {
        const shape = new THREE.Shape();
        const c0 = poolAt(poolCorners[0][0], poolCorners[0][1]);
        shape.moveTo(c0.x, -c0.z);
        for (let i = 1; i < poolCorners.length; i++) {
          const c = poolAt(poolCorners[i][0], poolCorners[i][1]);
          shape.lineTo(c.x, -c.z);
        }
        shape.closePath();
        const geo = new THREE.ShapeGeometry(shape);
        geo.rotateX(-Math.PI / 2);
        const waterMat = sharedMat('sapporoBasinTileWater', () =>
          new THREE.MeshStandardMaterial({
            color: '#243f48',
            roughness: 0.10,
            metalness: 0.42,
            emissive: '#102a33',
            emissiveIntensity: 0.82,
            envMap: tex.nightEnv,
            envMapIntensity: 1.15,
            side: THREE.DoubleSide,
          }),
        ) as THREE.Material;
        const water = new THREE.Mesh(geo, waterMat);
        water.position.y = G + 0.055;
        water.name = 'sapporo-basin-water';
        scene.add(water);
      }

      // 目地（タイルの格子）：水面に沿う細い暗色の帯
      {
        const groutMat = sharedMat('sapporoBasinGrout', () =>
          new THREE.MeshStandardMaterial({ color: '#13272e', roughness: 0.45, metalness: 0.18, emissive: '#081a20', emissiveIntensity: 0.3 }),
        ) as THREE.Material;
        const groutItems: InstanceItem[] = [];
        const lineY = G + 0.065;
        const cols = 7;
        for (let i = 1; i <= cols; i++) {
          const sline = poolS0 + (poolLen * i) / (cols + 1);
          const c = poolAt(sline, poolMid.v);
          groutItems.push({ x: c.x, y: lineY, z: c.z, sx: 0.045, sy: 0.018, sz: poolDep - 0.1, rotY: basinRot });
        }
        const rows = 3;
        for (let j = 1; j <= rows; j++) {
          const vline = poolV0 + (poolDep * j) / (rows + 1);
          const c = poolAt(poolMid.s, vline);
          groutItems.push({ x: c.x, y: lineY + 0.002, z: c.z, sx: poolLen - 0.1, sy: 0.018, sz: 0.045, rotY: basinRot });
        }
        addInstances(scene, new THREE.BoxGeometry(1, 1, 1), groutMat, groutItems, 'sapporo-basin-grout');
      }

      // ローズ石の縁とクリーム石の笠（4辺）
      {
        const rimOf = (a: { x: number; z: number }, sx: number, sz: number, nm: string): void => {
          addBox(scene, { material: mats.b5RoseStone, cx: a.x, cz: a.z, sx, sz, y0: G, y1: G + 0.38, rotY: basinRot, name: nm });
          addBox(scene, { material: mats.b5CreamTrim, cx: a.x, cz: a.z, sx: sx + 0.08, sz: sz + 0.08, y0: G + 0.36, y1: G + 0.48, rotY: basinRot, name: `${nm}-cap` });
        };
        for (const side of [0, 1]) {
          const vv = side === 0 ? poolV0 - 0.2 : poolV1 + 0.2;
          rimOf(poolAt(poolMid.s, vv), poolLen + 0.8, 0.42, 'sapporo-basin-rim');
        }
        for (const side of [0, 1]) {
          const ss = side === 0 ? poolS0 - 0.2 : poolS1 + 0.2;
          rimOf(poolAt(ss, poolMid.v), 0.42, poolDep + 0.8, 'sapporo-basin-rim-end');
        }
      }

      // 北東側（v > poolV1）のレンガ階段テラス 2 段（花崗岩の縁から lawn 側へ下がる）
      {
        const stepLen = poolLen - 2.4;
        for (const [vOff, depth, h] of [[poolV1 + 0.62, 0.82, 0.30], [poolV1 + 1.42, 0.82, 0.16]] as [number, number, number][]) {
          const c = poolAt(poolMid.s, vOff);
          addBox(scene, { material: mats.brick, cx: c.x, cz: c.z, sx: stepLen, sz: depth, y0: G, y1: G + h, rotY: basinRot, name: 'sapporo-basin-terrace-step' });
          const edge = poolAt(poolMid.s, vOff + depth / 2 + 0.03);
          addBox(scene, { material: mats.b5CreamTrim, cx: edge.x, cz: edge.z, sx: stepLen + 0.04, sz: 0.08, y0: G + h - 0.035, y1: G + h + 0.015, rotY: basinRot, name: 'sapporo-basin-terrace-nosing' });
        }
      }

      // 池の水面に映る控えめな灯りと、縁の雪だまり
      for (const [sOff, vOff] of [[0.28, 0.3], [0.5, 0.65], [0.72, 0.35], [0.88, 0.6]] as [number, number][]) {
        const p = poolAt(poolS0 + poolLen * sOff, poolV0 + poolDep * vOff);
        ctx.addSparkle(p.x, G + 0.12, p.z);
      }
      const rimSnow: InstanceItem[] = [];
      for (const [sOff, side] of [[0.12, 0], [0.36, 1], [0.62, 0], [0.86, 1], [0.22, 1], [0.74, 0]] as [number, number][]) {
        const p = poolAt(poolS0 + poolLen * sOff, side === 0 ? poolV0 - 0.2 : poolV1 + 0.2);
        rimSnow.push({ x: p.x, y: G + 0.51, z: p.z, sx: 0.52, sy: 0.08, sz: 0.28, rotY: basinRot + (side ? 0.2 : -0.2) });
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), rimSnow, 'sapporo-basin-rim-snow');

      // 池の当たり判定（外周ポリゴン）— 既存の順路・広場動線から離れている
      collision.addPolygon(
        [
          poolAt(poolS0 - 0.2, poolV0 - 0.2),
          poolAt(poolS1 + 0.2, poolV0 - 0.2),
          poolAt(poolS1 + 0.2, poolV1 + 0.2),
          poolAt(poolS0 - 0.2, poolV1 + 0.2),
        ],
        'sapporo-basin',
        true,
      );
      void poolCenter;
    }

    // 池の外側（本社北東〜東側）の低い花壇と植栽。歩行ルートからは離す。
    addBed(479.0, 405.8, 5.6, 1.8, 0.02, 8153, { treeHeight: 4.3, treeLights: 58, leafScale: 0.66, flowerCount: 14 });
    addBed(516.0, 426.5, 3.8, 1.5, -0.35, 8154, { flowerCount: 12 });
    addBed(522.5, 456.5, 3.4, 1.4, -0.1, 8155, { flowerCount: 10 });

    // ---- 既存の常緑イルミネーションツリー、ベンチ、街灯 ----
    props.addBench(431.0, 424.5, Math.atan2(monumentX - 431.0, monumentZ - 424.5), G);
    collision.addBoxCenter(431.0, 424.5, 1.4, 1.4, 'sapporo-monument-bench');
    props.addLamp({ x: 427.0, z: 409.0, baseY: G, height: 4.6 });
    props.addLamp({ x: 429.0, z: 438.0, baseY: G, height: 4.6 });
    props.addLamp({ x: 464.5, z: 423.5, baseY: G, height: 4.6 });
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
    // 記念物広場の足元に置く雪だまり（花壇・彫刻・ルートを避ける）
    {
      const snowItems: InstanceItem[] = [];
      for (const [sx, sz, w] of [[426.5, 430.5, 0.9], [461.5, 434.0, 0.8], [466.0, 405.5, 0.85], [534.0, 424.0, 0.85], [534.5, 457.0, 0.9], [511.0, 464.0, 0.85]] as [number, number, number][]) {
        snowItems.push({ x: sx, y: G + 0.1, z: sz, sx: w, sy: 0.22, sz: w * 0.75, rotY: sx * 0.3 });
      }
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), snowItems, 'sapporo-garden-snow-piles');
    }
    // 記念物と庭園を照らす暖色の点光源と足元の淡い光だまり
    const fl = new THREE.PointLight('#ffe0b8', 90, 36, 1.75);
    fl.position.set(monumentX + 2.0, G + 8.5, monumentZ + 1.0);
    scene.add(fl);
    ctx.addPointLight(fl, 90, 55);
    addLightPool(scene, tex.glow, monumentX, G + 0.06, monumentZ, 8.5, 8.5, '#ffcc99', 0.006);

    // ホットワインのワゴン（創作の屋台）。記念物広場の北寄り、くすのき通り沿いに置く
    {
      const wx = 452.0;
      const wz = 407.0;
      const wRot = 0.18; // 正面を南（記念物広場・ルート側）へ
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

    // ---- R8.44 (C-03): サッポロ広場の赤レンガ／青灰レンガの曲線帯、低い花壇、樹木、ベンチ ----
    {
      const blueTex = tex.brickPaving.clone();
      blueTex.wrapS = THREE.RepeatWrapping;
      blueTex.wrapT = THREE.RepeatWrapping;
      blueTex.needsUpdate = true;
      const blueBandMat = sharedMat('sapporoBlueBrickBand', () =>
        new THREE.MeshStandardMaterial({
          map: blueTex, color: '#8fa0aa', roughness: 0.82, metalness: 0.05, emissive: '#2b353c', emissiveIntensity: 0.26,
        }),
      ) as THREE.Material;
      const arcPts = (cx: number, cz: number, r: number, a0: number, a1: number, n: number): Vec2[] =>
        Array.from({ length: n + 1 }, (_, i) => {
          const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
          return { x: cx + r * Math.cos(a), z: cz - r * Math.sin(a) };
        });
      const arcCx = 481.0;
      const arcCz = 458.0;
      addRibbon(scene, { material: blueBandMat, points: arcPts(arcCx, arcCz, 55.0, 150, 30, 36), halfW: 1.15, y: () => G + 0.045, vScale: 2.4, uvAcross: 1.2, name: 'sapporo-plaza-curve-band-blue-outer' });
      addRibbon(scene, { material: inlayMat, points: arcPts(arcCx, arcCz, 50.2, 147, 33, 34), halfW: 0.5, y: () => G + 0.043, vScale: 2.4, uvAcross: 1.0, name: 'sapporo-plaza-curve-band-stone-mid' });
      addRibbon(scene, { material: blueBandMat, points: arcPts(arcCx, arcCz, 45.6, 146, 34, 32), halfW: 0.95, y: () => G + 0.041, vScale: 2.4, uvAcross: 1.2, name: 'sapporo-plaza-curve-band-blue-inner' });
      addRibbon(scene, { material: inlayMat, points: arcPts(arcCx, arcCz, 41.0, 128, 56, 26), halfW: 0.45, y: () => G + 0.043, vScale: 2.4, uvAcross: 1.0, name: 'sapporo-plaza-curve-band-stone-inner' });
      // 曲線帯に沿う控えめな金色の灯り
      for (let i = 0; i <= 16; i++) {
        const a = ((150 - (120 * i) / 16) * Math.PI) / 180;
        const bx = arcCx + 55.0 * Math.cos(a);
        const bz = arcCz - 55.0 * Math.sin(a);
        ctx.addGold(bx, G + 0.18, bz);
        if (i % 4 === 0) ctx.addSparkle(bx, G + 0.22, bz);
      }
      // 低いレンガ花壇（既存の addBed を再利用。当たり判定は sapporo-garden-bed）
      addBed(478.0, 402.5, 3.4, 1.15, 0.06, 8161, { flowerCount: 10 });
      addBed(504.5, 401.3, 3.0, 1.1, -0.04, 8162, { flowerCount: 9 });
      addBed(535.0, 459.0, 4.0, 1.5, Math.PI / 2, 8163, { treeHeight: 5.6, treeLights: 64, leafScale: 0.66, flowerCount: 8 });
      // ベンチ 2 台（広場の北〜東寄り。既存順路から離す）
      props.addBench(487.0, 421.5, 0.15, G);
      collision.addBoxCenter(487.0, 421.5, 1.5, 1.5, 'sapporo-plaza-bench');
      props.addBench(520.8, 431.0, -0.25, G);
      collision.addBoxCenter(520.8, 431.0, 1.5, 1.5, 'sapporo-plaza-bench');
    }

    // ---- R8.44 (C-04): 本社北西正面のエントランス（白い半円キャノピー・ガラス開口・植栽帯・車止め） ----
    {
      const hp0 = SAPPORO_HQ_POLY[0];
      const hp1 = SAPPORO_HQ_POLY[1];
      const hdx = hp1.x - hp0.x;
      const hdz = hp1.z - hp0.z;
      const hlen = Math.hypot(hdx, hdz);
      const htx = hdx / hlen;
      const htz = hdz / hlen;
      const hnx = htz; // 北西（外向き）
      const hnz = -htx;
      const hFaceRot = -Math.atan2(htz, htx);
      const hSignRot = Math.atan2(hnx, hnz);
      const hqAt = (d: number, out: number, y: number): { x: number; y: number; z: number } => ({
        x: hp0.x + htx * d + hnx * out,
        y,
        z: hp0.z + htz * d + hnz * out,
      });
      const hqGlassMat = sharedMat('sapporoHqEntranceGlass', () =>
        new THREE.MeshStandardMaterial({
          color: '#82aabf', roughness: 0.08, metalness: 0.34, transparent: true, opacity: 0.36, depthWrite: false,
          side: THREE.DoubleSide, emissive: '#2c4a58', emissiveIntensity: 0.55, envMap: tex.nightEnv, envMapIntensity: 1.1,
        }),
      ) as THREE.Material;
      const hqCanopyMat = sharedMat('sapporoHqCanopyWhite', () =>
        new THREE.MeshStandardMaterial({
          color: '#e9e5da', roughness: 0.44, metalness: 0.14, emissive: '#5c574a', emissiveIntensity: 0.4, envMap: tex.nightEnv, envMapIntensity: 0.35,
        }),
      ) as THREE.Material;
      const dC = 11.0;
      // 1. ガラス張りの開口（暖色のロビー背景＋青灰のガラス面）と暗色の枠・真鍮の取っ手
      {
        const lb = hqAt(dC, 0.05, G + 2.52);
        addPlane(scene, mats.shop_lumi, 6.1, 4.35, lb.x, G + 2.52, lb.z, hSignRot, 0, 'sapporo-hq-entrance-lobby');
        const gl = hqAt(dC, 0.14, G + 2.52);
        addPlane(scene, hqGlassMat, 6.2, 4.4, gl.x, G + 2.52, gl.z, hSignRot, 0, 'sapporo-hq-entrance-glass');
      }
      const darkItems: InstanceItem[] = [];
      const brassItems: InstanceItem[] = [];
      const brickItems: InstanceItem[] = [];
      const creamItems: InstanceItem[] = [];
      const hedgeItems: InstanceItem[] = [];
      const snowItems: InstanceItem[] = [];
      const glowItems: InstanceItem[] = [];
      const hqPush = (arr: InstanceItem[], d: number, out: number, y: number, sx: number, sy: number, sz: number, rotY = hFaceRot): void => {
        const q = hqAt(d, out, y);
        arr.push({ x: q.x, y, z: q.z, sx, sy, sz, rotY });
      };
      for (const d of [7.85, 9.0, 10.1, 11.0, 11.9, 13.0, 14.15]) {
        hqPush(darkItems, d, 0.16, G + 2.55, 0.14, 4.6, 0.16);
      }
      for (const yy of [G + 0.24, G + 3.35, G + 4.78]) hqPush(darkItems, dC, 0.16, yy, 6.5, 0.13, 0.17);
      for (const d of [10.1, 11.0, 11.9]) {
        hqPush(darkItems, d, 0.19, G + 0.42, 0.86, 0.28, 0.08);
        hqPush(darkItems, d, 0.19, G + 4.1, 0.86, 0.12, 0.08);
      }
      for (const d of [10.55, 11.45]) hqPush(brassItems, d, 0.22, G + 1.6, 0.055, 1.05, 0.08);
      // 入口の低い石の踏み台
      hqPush(creamItems, dC, 1.05, G + 0.07, 6.9, 0.14, 1.1);
      hqPush(creamItems, dC, 1.95, G + 0.035, 7.5, 0.07, 0.8);
      // 2. 大きな赤レンガの入口柱 2 本（台座・クリーム石の笠・当たり判定）
      for (const d of [7.15, 14.85]) {
        const q = hqAt(d, 0.45, 0);
        hqPush(brickItems, d, 0.45, G + 2.95, 0.98, 5.9, 0.88);
        hqPush(creamItems, d, 0.47, G + 0.22, 1.14, 0.44, 1.04);
        hqPush(creamItems, d, 0.47, G + 5.96, 1.16, 0.26, 1.06);
        collision.addBoxCenter(q.x, q.z, 1.12, 1.12, 'sapporo-hq-entrance-pier');
      }
      // 3. 白い半円キャノピー（壁面に沿う半円盤・半径4.25m・厚さ0.28m）
      {
        const cp = hqAt(dC, 0.06, G + 5.2);
        const canopy = new THREE.Mesh(new THREE.CylinderGeometry(4.25, 4.25, 0.28, 28, 1, false, 0, Math.PI), hqCanopyMat);
        canopy.position.set(cp.x, G + 5.2, cp.z);
        canopy.rotation.y = Math.atan2(-hnz, hnx);
        canopy.name = 'sapporo-hq-semicircle-canopy';
        scene.add(canopy);
        // キャノピー裏の同心の半円の発光ラインとダウンライト
        for (const rr of [2.35, 3.55]) {
          const pts: Vec2[] = [];
          for (let i = 0; i <= 22; i++) {
            const ph = ((-72 + (144 * i) / 22) * Math.PI) / 180;
            pts.push({
              x: cp.x + hnx * rr * Math.cos(ph) + htx * rr * Math.sin(ph),
              z: cp.z + hnz * rr * Math.cos(ph) + htz * rr * Math.sin(ph),
            });
          }
          addRibbon(scene, { material: mats.glowWarm, points: pts, halfW: 0.07, y: () => G + 5.0, vScale: 4, name: 'sapporo-hq-canopy-light-ring' });
        }
        for (let i = 0; i < 9; i++) {
          const ph = ((-64 + (128 * i) / 8) * Math.PI) / 180;
          const lx = cp.x + hnx * 2.95 * Math.cos(ph) + htx * 2.95 * Math.sin(ph);
          const lz = cp.z + hnz * 2.95 * Math.cos(ph) + htz * 2.95 * Math.sin(ph);
          glowItems.push({ x: lx, y: G + 5.02, z: lz, sx: 0.2, sy: 0.06, sz: 0.2, rotY: hFaceRot });
          ctx.addSparkle(lx, G + 5.0, lz);
        }
      }
      // 4. 入口の両脇の低い植栽帯（レンガの段＋クリーム石の笠＋生け垣＋雪）
      const hqPlanters: [number, number][] = [[2.0, 5.9], [16.1, 20.0]];
      for (const [d0, d1] of hqPlanters) {
        const w = d1 - d0;
        const dc = (d0 + d1) / 2;
        hqPush(brickItems, dc, 0.95, G + 0.28, w, 0.56, 1.1);
        hqPush(creamItems, dc, 0.95, G + 0.61, w + 0.12, 0.1, 1.22);
        const n = Math.max(2, Math.round(w / 0.85));
        for (let k = 0; k < n; k++) {
          const dd = d0 + (w * (k + 0.5)) / n;
          hqPush(hedgeItems, dd, 0.95, G + 0.92, 0.72, 0.52, 0.86, hFaceRot + (k % 2 ? 0.25 : -0.25));
          if (k % 2 === 0) ctx.addSparkle(hqAt(dd, 1.0, G + 1.24).x, G + 1.24, hqAt(dd, 1.0, G + 1.24).z);
        }
        for (let k = 0; k < 3; k++) {
          const dd = d0 + (w * (k + 0.5)) / 3;
          const sp = hqAt(dd, 0.95, G + 1.2);
          snowItems.push({ x: sp.x, y: G + 1.2, z: sp.z, sx: 0.66, sy: 0.1, sz: 0.78, rotY: hFaceRot });
        }
        collision.addPolygon(
          [hqAt(d0, 0.35, 0), hqAt(d1, 0.35, 0), hqAt(d1, 1.55, 0), hqAt(d0, 1.55, 0)],
          'sapporo-hq-planter',
          true,
        );
      }
      // 5. 車止め（半円キャノピーの前の弧上に4本）
      const bollardItems: InstanceItem[] = [];
      const bollardCapItems: InstanceItem[] = [];
      const bC = hqAt(dC, 0.05, 0);
      for (const deg of [-48, -16, 16, 48]) {
        const ph = (deg * Math.PI) / 180;
        const bx = bC.x + hnx * 5.1 * Math.cos(ph) + htx * 5.1 * Math.sin(ph);
        const bz = bC.z + hnz * 5.1 * Math.cos(ph) + htz * 5.1 * Math.sin(ph);
        bollardItems.push({ x: bx, y: G + 0.41, z: bz, sx: 0.34, sy: 0.82, sz: 0.34 });
        bollardCapItems.push({ x: bx, y: G + 0.85, z: bz, sx: 0.42, sy: 0.09, sz: 0.42 });
        collision.addBoxCenter(bx, bz, 0.4, 0.4, 'sapporo-hq-bollard');
      }
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, darkItems, 'sapporo-hq-entry-dark');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalBrass, brassItems, 'sapporo-hq-entry-brass');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.brick, brickItems, 'sapporo-hq-entry-brick');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5CreamTrim, creamItems, 'sapporo-hq-entry-cream');
      addInstances(scene, new THREE.IcosahedronGeometry(1, 1), mats.foliageLit, hedgeItems, 'sapporo-hq-entry-hedge');
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), snowItems, 'sapporo-hq-entry-snow');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowWarm, glowItems, 'sapporo-hq-canopy-downlights');
      addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 14), mats.stoneDark, bollardItems, 'sapporo-hq-bollards');
      addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 14), mats.metalBrass, bollardCapItems, 'sapporo-hq-bollard-caps');
    }

  }

  // ============================================================
  // 恵比寿ガーデンプレイスタワー（基壇 22m + 高層シャフト 167m）+ 1 階ロビー（Zone G）
  // ============================================================
  {
    // 基壇（ロビーをえぐった多角形を押し出す）
    // R8.38: 地上階（G〜G+6.2m）は南西辺を 4.8m 奥へずらした TOWER_GROUND_POLY にして、
    // 深いアーケード（西〜南の通り抜け動線）を彫り込む。上層（G+6.2〜22m）は従来の外形のまま。
    const podiumSide = makeFacadeMat(tex.glassFacade, { tint: '#ffeed8' });
    addPrism(scene, {
      pts: TOWER_SOLID_POLY,
      y0: G + 6.2,
      y1: G + 22.0,
      side: podiumSide,
      top: mats.roofDark,
      uScale: 22,
      uvScale: [1.5, 1.4],
      name: 'tower-podium',
    });
    addPrism(scene, {
      pts: TOWER_GROUND_POLY,
      y0: G,
      y1: G + 6.2,
      side: podiumSide,
      top: mats.roofDark,
      topCap: false,
      uScale: 22,
      uvScale: [1.5, 0.42],
      name: 'tower-podium-ground',
    });
    addPolygonColliders(collision, TOWER_GROUND_POLY, 'tower-podium');
    // R8.38: 追加装飾は材質ごとに 1 つのインスタンスメッシュへまとめる（低画質のコール節約）
    const r838Granite: InstanceItem[] = [];
    const r838Dark: InstanceItem[] = [];
    const r838Glass: InstanceItem[] = [];
    const r838Glow: InstanceItem[] = [];
    const r838Cream: InstanceItem[] = [];
    const r838GlassMat = sharedMat('towerR838Glass', () =>
      new THREE.MeshStandardMaterial({
        color: '#d6e9f2', roughness: 0.06, metalness: 0.12, transparent: true, opacity: 0.17,
        depthWrite: false, side: THREE.DoubleSide, emissive: '#7e9bb0', emissiveIntensity: 0.4,
        envMap: tex.nightEnv, envMapIntensity: 0.65,
      }),
    ) as THREE.Material;
    const r838SoffitMat = sharedMat('towerR838Soffit', () =>
      new THREE.MeshStandardMaterial({
        color: '#25201c', roughness: 0.68, metalness: 0.22, emissive: '#2c2218', emissiveIntensity: 0.34,
      }),
    ) as THREE.Material;
    const r838SoilMat = sharedMat('towerR838Soil', () =>
      new THREE.MeshStandardMaterial({ color: '#3a2a1e', roughness: 0.95, metalness: 0.02, emissive: '#1b120c', emissiveIntensity: 0.25 }),
    ) as THREE.Material;
    // ロビーと南西アーケードで共有する斜め市松床マテリアル
    const r838CheckerTex = tex.checkerTile.clone();
    r838CheckerTex.wrapS = THREE.RepeatWrapping;
    r838CheckerTex.wrapT = THREE.RepeatWrapping;
    r838CheckerTex.center.set(0.5, 0.5);
    r838CheckerTex.rotation = Math.PI / 4;
    r838CheckerTex.repeat.set(6, 6);
    r838CheckerTex.needsUpdate = true;
    const lobbyCheckerMat = sharedMat('towerLobbyCheckerFloor', () =>
      new THREE.MeshStandardMaterial({
        map: r838CheckerTex, color: '#f4f2ec', roughness: 0.42, metalness: 0.12,
        emissive: '#2e2a24', emissiveIntensity: 0.2, envMap: tex.nightEnv, envMapIntensity: 0.3,
      }),
    ) as THREE.Material;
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
    const towerMap = makeFacadeMat(tex.towerFacade, { tint: '#ffffff' });
    const topY = G + TOWER.height;
    addFacadeBlock(scene, { cx: TOWER.cx, cz: TOWER.cz, sx: TOWER.size, sz: TOWER.size, y0: G + 22.0, y1: topY, rotY: TOWER.rotY, material: towerMap, uvScale: [2, 2], name: 'garden-tower' });
    // 塔の角のノッチ（縦の陰影）: 4 隅に細いガラスのフィン
    const finMat = new THREE.MeshStandardMaterial({ color: '#e8f0fa', roughness: 0.28, metalness: 0.5, emissive: '#a9bdd6', emissiveIntensity: 0.72 });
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
    const crownMat = makeFacadeMat(tex.towerFacade, { tint: '#f4f8ff' });
    addFacadeBlock(scene, { cx: TOWER.cx, cz: TOWER.cz, sx: TOWER.size - 6, sz: TOWER.size - 6, y0: topY, y1: topY + 5.0, rotY: TOWER.rotY, material: crownMat, uvScale: [2, 0.5], name: 'tower-crown' });
    addBlock(scene, { cx: TOWER.cx, cz: TOWER.cz, sx: TOWER.size - 16, sz: TOWER.size - 16, y0: topY + 5.0, y1: topY + 8.4, rotY: TOWER.rotY, material: mats.roofDark, name: 'tower-crown-top' });
    // R8.44 (G-06): タワー高層部のさりげないディテール（機械階のルーバー帯・上層の縦フィン・クラウンのフィンと光の縁）
    {
      const tCos = Math.cos(TOWER.rotY);
      const tSin = Math.sin(TOWER.rotY);
      const tLocal = (lx: number, lz: number): { x: number; z: number } => ({ x: TOWER.cx + lx * tCos + lz * tSin, z: TOWER.cz - lx * tSin + lz * tCos });
      const bandItems: InstanceItem[] = [];
      const bandGlow: InstanceItem[] = [];
      const half = TOWER.size / 2 + 0.22;
      for (const yy of [G + 68.0, G + 114.0, G + 150.0]) {
        for (const sgn of [-1, 1]) {
          const fz = tLocal(0, sgn * half);
          bandItems.push({ x: fz.x, y: yy, z: fz.z, sx: TOWER.size * 0.86, sy: 1.7, sz: 0.46, rotY: TOWER.rotY });
          bandGlow.push({ x: fz.x, y: yy - 0.92, z: fz.z, sx: TOWER.size * 0.8, sy: 0.08, sz: 0.5, rotY: TOWER.rotY });
          const fx = tLocal(sgn * half, 0);
          bandItems.push({ x: fx.x, y: yy, z: fx.z, sx: 0.46, sy: 1.7, sz: TOWER.size * 0.86, rotY: TOWER.rotY });
          bandGlow.push({ x: fx.x, y: yy - 0.92, z: fx.z, sx: 0.5, sy: 0.08, sz: TOWER.size * 0.8, rotY: TOWER.rotY });
        }
      }
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, bandItems, 'tower-mech-louver-bands');
      // 上層の縦フィン（16本）とクラウンのフィン（8本）
      const upperFinItems: InstanceItem[] = [];
      const finY0 = G + 126.0;
      const finY1 = topY - 0.6;
      const finOff = TOWER.size / 2 + 0.24;
      for (const u of [-10.5, -3.5, 3.5, 10.5]) {
        for (const sgn of [-1, 1]) {
          const fz = tLocal(u, sgn * finOff);
          upperFinItems.push({ x: fz.x, y: (finY0 + finY1) / 2, z: fz.z, sx: 0.5, sy: finY1 - finY0, sz: 0.72, rotY: TOWER.rotY });
          const fx = tLocal(sgn * finOff, u);
          upperFinItems.push({ x: fx.x, y: (finY0 + finY1) / 2, z: fx.z, sx: 0.72, sy: finY1 - finY0, sz: 0.5, rotY: TOWER.rotY });
        }
      }
      const crownHalf = (TOWER.size - 16) / 2;
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          const q = tLocal(sx * crownHalf, sz * crownHalf);
          upperFinItems.push({ x: q.x, y: topY + 5.0 + 2.1, z: q.z, sx: 0.55, sy: 4.2, sz: 0.55, rotY: TOWER.rotY });
        }
      }
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), finMat, upperFinItems, 'tower-upper-fins');
      // クラウン下端の光の縁と金色の粒
      for (const sgn of [-1, 1]) {
        const fz = tLocal(0, sgn * (TOWER.size / 2 - 2.7));
        bandGlow.push({ x: fz.x, y: topY + 4.95, z: fz.z, sx: TOWER.size - 7.2, sy: 0.08, sz: 0.3, rotY: TOWER.rotY });
        const fx = tLocal(sgn * (TOWER.size / 2 - 2.7), 0);
        bandGlow.push({ x: fx.x, y: topY + 4.95, z: fx.z, sx: 0.3, sy: 0.08, sz: TOWER.size - 7.2, rotY: TOWER.rotY });
      }
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowWarm, bandGlow, 'tower-mech-band-glow');
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const q = tLocal(Math.cos(a) * (TOWER.size - 6.5), Math.sin(a) * (TOWER.size - 6.5));
        ctx.addGold(q.x, topY + 5.12, q.z);
        if (i % 4 === 0) ctx.addSparkle(q.x, topY + 5.16, q.z);
      }
    }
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

    // ---- タワー 1 階ロビー／基壇の外観（Zone G）: ピンク花崗岩の柱列・市松床・ガラス・スカイライト ----
    const lx0 = LOBBY.xMin;
    const lx1 = LOBBY.xMax;
    const lz0 = LOBBY.zMin;
    const lz1 = LOBBY.zMax;
    const lobbyCeil = G + 6.0;
    const midX = (lx0 + lx1) / 2;
    const midZ = (lz0 + lz1) / 2;
    const granite = mats.b22PinkGranite;
    const roseWall = sharedMat('towerLobbyRoseWall', () =>
      new THREE.MeshStandardMaterial({
        map: tex.stoneBlock, color: '#d8a694', roughness: 0.74, metalness: 0.04,
        emissive: '#4b2a21', emissiveIntensity: 0.42, envMap: tex.nightEnv, envMapIntensity: 0.18,
      }),
    ) as THREE.Material;
    const darkMetal = mats.metalDark;
    // 床: 白黒の斜め市松（R8.18 の checkerTile を複製して回転・高密度化。R8.38 でロビー外アーケードと共有）
    addPlane(scene, lobbyCheckerMat, lx1 - lx0 + 0.2, lz1 - lz0 + 0.2, midX, G + 0.03, midZ, 0, -Math.PI / 2, 'tower-lobby-floor');
    // 天井: 白い明るい格子状スカイライトとクリーム石の縁
    addPlane(scene, mats.lobbySkylight, lx1 - lx0 + 0.4, lz1 - lz0 + 0.4, midX, lobbyCeil, midZ, 0, Math.PI / 2, 'tower-lobby-skylight');
    for (const [cx, cz, sx, sz] of [
      [midX, lz0 + 0.2, lx1 - lx0 + 0.5, 0.4],
      [midX, lz1 - 0.2, lx1 - lx0 + 0.5, 0.4],
      [lx0 + 0.2, midZ, 0.4, lz1 - lz0 + 0.5],
      [lx1 - 0.2, midZ, 0.4, lz1 - lz0 + 0.5],
    ] as [number, number, number, number][]) {
      addBox(scene, { material: mats.b5CreamTrim, cx, cz, sx, sz, y0: lobbyCeil - 0.2, y1: lobbyCeil + 0.06, name: 'tower-lobby-skylight-trim' });
    }
    // ぶら下がる白いリング照明 2 灯
    for (const px of [midX - 4.0, midX + 4.0]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.5, 6), mats.metalBrass);
      rod.position.set(px, lobbyCeil - 0.75, midZ + 3.0);
      scene.add(rod);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.1, 8, 28), mats.glowWhite);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(px, lobbyCeil - 1.55, midZ + 3.0);
      ring.name = 'tower-lobby-pendant-ring';
      scene.add(ring);
      ctx.addSparkle(px, lobbyCeil - 1.6, midZ + 3.0);
    }
    // 壁（ローズ石）と腰板・ピンク花崗岩の付柱
    const wallMat = roseWall;
    const wallDark = mats.woodDark;
    addBox(scene, { material: wallMat, cx: lx1 - 0.12, cz: midZ, sx: 0.3, sz: lz1 - lz0 + 0.4, y0: G, y1: lobbyCeil, name: 'tower-lobby-wall-e' });
    addBox(scene, { material: wallDark, cx: lx1 - 0.3, cz: midZ, sx: 0.08, sz: lz1 - lz0 - 0.6, y0: G, y1: G + 1.0, name: 'tower-lobby-wainscot-e' });
    // エレベーターバンク（3基）と行先案内
    for (const ez of [530.5, 535.0, 539.5] as number[]) {
      addBox(scene, { material: mats.metalBrass, cx: lx1 - 0.32, cz: ez, sx: 0.08, sz: 2.3, y0: G + 0.05, y1: G + 2.9, name: 'tower-lobby-elevator-door' });
      addBox(scene, { material: mats.glowWarm, cx: lx1 - 0.36, cz: ez, sx: 0.04, sy: 0.16, sz: 2.5, y0: G + 3.05, y1: G + 3.21, name: 'tower-lobby-elevator-header' });
      addBox(scene, { material: mats.glowWhite, cx: lx1 - 0.36, cz: ez, sx: 0.04, sy: 0.08, sz: 0.35, y0: G + 3.6, y1: G + 3.68, name: 'tower-lobby-elevator-call' });
    }
    addGardenSign(ctx, 'towerLobby', 4.4, 1.1, lx1 - 0.42, G + 4.55, midZ, -Math.PI / 2);
    // 南壁（z=lz1）: ローズ石の壁＋腰板＋暖色のガラス店先 2 区画
    addBox(scene, { material: wallMat, cx: midX, cz: lz1 - 0.12, sx: lx1 - lx0 + 0.3, sz: 0.3, y0: G, y1: lobbyCeil, name: 'tower-lobby-wall-s' });
    addBox(scene, { material: wallDark, cx: midX, cz: lz1 - 0.3, sx: lx1 - lx0 - 0.8, sz: 0.08, y0: G, y1: G + 1.0, name: 'tower-lobby-wainscot-s' });
    {
      const bays: [number, number, THREE.Material][] = [
        [lx0 + 6.0, 4.4, mats.shop_lumi],
        [lx1 - 6.0, 4.4, mats.shop_flower2],
      ];
      for (const [cx, w, mat] of bays) {
        addPlane(scene, mat, w, 3.0, cx, G + 2.55, lz1 - 0.31, Math.PI, 0, 'tower-lobby-shop-glass');
        // 濃色金属の外枠・縦桟・まぐさ
        for (const off of [-w / 2 - 0.08, 0, w / 2 + 0.08]) {
          addBox(scene, { material: darkMetal, cx: cx + off, cz: lz1 - 0.33, sx: off === 0 ? 0.08 : 0.16, sz: 0.1, y0: G + 0.95, y1: G + 4.15, name: 'tower-lobby-shop-frame' });
        }
        addBox(scene, { material: darkMetal, cx, cz: lz1 - 0.33, sx: w + 0.32, sz: 0.12, y0: G + 4.05, y1: G + 4.2, name: 'tower-lobby-shop-frame' });
        addBox(scene, { material: darkMetal, cx, cz: lz1 - 0.33, sx: w + 0.32, sz: 0.12, y0: G + 0.95, y1: G + 1.08, name: 'tower-lobby-shop-frame' });
        addBox(scene, { material: mats.glowWarm, cx, cz: lz1 - 0.36, sx: w * 0.86, sy: 0.06, sz: 0.08, y0: G + 4.26, y1: G + 4.32, name: 'tower-lobby-shop-header-light' });
      }
    }
    // 西壁（x=lx0、z 532..548）: ローズ石の壁＋店先
    addBox(scene, { material: wallMat, cx: lx0 + 0.12, cz: (532 + lz1) / 2, sx: 0.3, sz: lz1 - 532, y0: G, y1: lobbyCeil, name: 'tower-lobby-wall-w' });
    addBox(scene, { material: wallDark, cx: lx0 + 0.3, cz: (532 + lz1) / 2, sx: 0.08, sz: lz1 - 532 - 0.8, y0: G, y1: G + 1.0, name: 'tower-lobby-wainscot-w' });
    addLitWindows(scene, { a: { x: lx0 + 0.32, z: 533.6 }, b: { x: lx0 + 0.32, z: 546.4 }, nx: 1, nz: 0, y: G + 2.55, height: 2.9, count: 2, material: mats.shop_kasa, materials: [mats.shop_kasa, mats.shop_record], margin: 0.5, offset: 0.05, aspect: 1.15, name: 'tower-lobby-shopfront-w' });
    // 北壁（z=lz0、x 360..374）: ローズ石＋暖色の窓
    addBox(scene, { material: wallMat, cx: (360 + lx1) / 2 - 0.5, cz: lz0 + 0.12, sx: lx1 - 359.5, sz: 0.3, y0: G, y1: lobbyCeil, name: 'tower-lobby-wall-n' });
    addBox(scene, { material: wallDark, cx: (360 + lx1) / 2 - 0.5, cz: lz0 + 0.3, sx: lx1 - 360.2, sz: 0.08, y0: G, y1: G + 1.0, name: 'tower-lobby-wainscot-n' });
    addLitWindows(scene, { a: { x: 362.0, z: lz0 + 0.32 }, b: { x: lx1 - 1.0, z: lz0 + 0.32 }, nx: 0, nz: 1, y: G + 3.3, height: 2.2, count: 2, material: mats.windowWarm, materials: [mats.windowWarm, mats.windowCool], margin: 0.6, offset: 0.04, aspect: 1.3, name: 'tower-lobby-north-window' });
    // ローズ石壁のピンク花崗岩の付柱
    for (const [px, pz] of [
      [lx1 - 0.5, 525.0], [lx1 - 0.5, 545.5],
      [lx0 + 0.5, 534.5], [lx0 + 0.5, 543.5],
      [354.0, lz1 - 0.5], [370.0, lz1 - 0.5],
      [372.0, lz0 + 0.5],
    ] as [number, number][]) {
      addBox(scene, { material: granite, cx: px, cz: pz, sx: 0.55, sz: 0.55, y0: G, y1: lobbyCeil - 0.35, name: 'tower-lobby-pilaster' });
    }
    // 受付カウンター（ローズ花崗岩の筐体＋クリーム石天板＋真鍮・発光）
    addBox(scene, { material: granite, cx: lx1 - 4.2, cz: 537.0, sx: 1.1, sz: 5.2, y0: G, y1: G + 1.1, name: 'tower-lobby-reception-desk' });
    addBox(scene, { material: mats.b5CreamTrim, cx: lx1 - 4.2, cz: 537.0, sx: 1.35, sz: 5.5, y0: G + 1.1, y1: G + 1.2, name: 'tower-lobby-reception-top' });
    addBox(scene, { material: mats.glowWarm, cx: lx1 - 4.2, cz: 537.0, sx: 0.06, sy: 0.08, sz: 5.0, y0: G + 1.22, y1: G + 1.3, name: 'tower-lobby-reception-glow' });
    collision.addBoxCenter(lx1 - 4.2, 537.0, 1.4, 5.5, 'lobby-desk');
    // 観葉植物のプランター（入口脇）とベンチ
    for (const [px, pz] of [
      [lx1 - 1.2, lz0 + 1.4],
      [lx1 - 1.2, lz1 - 1.4],
      [lx0 + 1.2, lz0 + 1.6],
    ] as [number, number][]) {
      addBox(scene, { material: granite, cx: px, cz: pz, sx: 0.9, sz: 0.9, y0: G, y1: G + 0.6 });
      addBox(scene, { material: mats.foliageLit, cx: px, cz: pz, sx: 0.85, sy: 1.3, sz: 0.85, y0: G + 0.6, y1: G + 1.9 });
      collision.addBoxCenter(px, pz, 0.95, 0.95, 'lobby-planter');
    }
    props.addBench(lx0 + 6.5, lz0 + 2.0, 0, G);
    props.addBench(lx0 + 6.5, lz1 - 2.0, 0, G);

    // ---- 基壇の屋外コロネード（ピンク花崗岩の角柱列・ローズ石の梁・モザイク舗装）----
    {
      const colItems: InstanceItem[] = [];
      const baseItems: InstanceItem[] = [];
      const towerC = { x: TOWER.cx, z: TOWER.cz };
      const addColonnadeEdge = (
        a: { x: number; z: number },
        b: { x: number; z: number },
        ts: number[],
        mosaicScale: number,
      ): void => {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1e-6;
        const rot = -Math.atan2(dz, dx);
        const mx = (a.x + b.x) / 2;
        const mz = (a.z + b.z) / 2;
        let nx = mx - towerC.x;
        let nz = mz - towerC.z;
        const nl = Math.hypot(nx, nz) || 1e-6;
        nx /= nl;
        nz /= nl;
        for (const t of ts) {
          const along = t * len;
          const qx = a.x + (dx / len) * along + nx * 0.62;
          const qz = a.z + (dz / len) * along + nz * 0.62;
          colItems.push({ x: qx, y: G + 3.0, z: qz, sx: 1.05, sy: 6.0, sz: 1.05, rotY: rot });
          baseItems.push({ x: qx, y: G + 0.2, z: qz, sx: 1.32, sy: 0.4, sz: 1.32, rotY: rot });
          baseItems.push({ x: qx, y: G + 5.52, z: qz, sx: 1.32, sy: 0.36, sz: 1.32, rotY: rot });
          collision.addBoxCenter(qx, qz, 1.15, 1.15, 'tower-colonnade-column');
        }
        const beam = { x: mx + nx * 0.62, z: mz + nz * 0.62 };
        addBox(scene, { material: granite, cx: beam.x, cz: beam.z, sx: len + 0.4, sz: 1.25, y0: G + 5.75, y1: G + 6.25, rotY: rot, name: 'tower-colonnade-beam' });
        addBox(scene, { material: mats.b5CreamTrim, cx: beam.x, cz: beam.z, sx: len + 0.6, sz: 1.45, y0: G + 6.25, y1: G + 6.5, rotY: rot, name: 'tower-colonnade-cornice' });
        const p1 = { x: a.x + nx * 1.35, z: a.z + nz * 1.35 };
        const p2 = { x: b.x + nx * 1.35, z: b.z + nz * 1.35 };
        addRibbon(scene, { material: mats.lobbyMosaic, points: [p1, p2], halfW: 1.35, y: () => G + 0.028, vScale: mosaicScale, uvAcross: 1.0, name: 'tower-arcade-mosaic' });
      };
      // 南西側の基壇北西辺（ロビー入口の西側）と北東側の基壇角の辺
      addColonnadeEdge({ x: 350.5, z: 532.0 }, { x: 340.1, z: 550.5 }, [0.1, 0.35, 0.6, 0.85], 8);
      addColonnadeEdge({ x: 360.0, z: 522.0 }, { x: 367.8, z: 514.2 }, [0.35, 0.8], 4);
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), granite, colItems, 'tower-colonnade-columns');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), granite, baseItems, 'tower-colonnade-caps');
    }
    // ---- R8.26: 基壇の南西・南東・西側ファサードに多層アーケードの帯・柱・ガラスキューポラを追加 ----
    {
      const outerColumns: InstanceItem[] = [];
      const outerCaps: InstanceItem[] = [];
      const outerPilasters: InstanceItem[] = [];
      const atriumMullions: InstanceItem[] = [];
      const makeFrame = (a: { x: number; z: number }, b: { x: number; z: number }) => {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1e-6;
        const tx = dx / len;
        const tz = dz / len;
        let nx = -tz;
        let nz = tx;
        const mx = (a.x + b.x) / 2;
        const mz = (a.z + b.z) / 2;
        if (nx * (mx - TOWER.cx) + nz * (mz - TOWER.cz) < 0) {
          nx = -nx;
          nz = -nz;
        }
        return {
          len,
          tx,
          tz,
          nx,
          nz,
          rot: -Math.atan2(tz, tx),
          P: (t: number, out: number): { x: number; z: number } => ({
            x: a.x + dx * t + nx * out,
            z: a.z + dz * t + nz * out,
          }),
        };
      };
      const addOuterEdge = (
        a: { x: number; z: number },
        b: { x: number; z: number },
        opts: {
          cols: number[];
          pilasters: number[];
          mosaicScale: number;
          mosaic?: boolean;
          lights?: boolean;
        },
      ): void => {
        const f = makeFrame(a, b);
        for (const t of opts.cols) {
          const p = f.P(t, 0.62);
          outerColumns.push({ x: p.x, y: G + 3.0, z: p.z, sx: 1.05, sy: 6.0, sz: 1.05, rotY: f.rot });
          outerCaps.push({ x: p.x, y: G + 0.2, z: p.z, sx: 1.32, sy: 0.4, sz: 1.32, rotY: f.rot });
          outerCaps.push({ x: p.x, y: G + 5.52, z: p.z, sx: 1.32, sy: 0.36, sz: 1.32, rotY: f.rot });
          collision.addBoxCenter(p.x, p.z, 1.15, 1.15, 'tower-outer-colonnade-column');
        }
        const beam = f.P(0.5, 0.62);
        addBox(scene, { material: granite, cx: beam.x, cz: beam.z, sx: f.len + 0.4, sz: 1.25, y0: G + 5.75, y1: G + 6.25, rotY: f.rot, name: 'tower-outer-colonnade-beam' });
        addBox(scene, { material: mats.b5CreamTrim, cx: beam.x, cz: beam.z, sx: f.len + 0.6, sz: 1.45, y0: G + 6.25, y1: G + 6.5, rotY: f.rot, name: 'tower-outer-colonnade-cornice' });
        if (opts.mosaic !== false) {
          const p1 = f.P(0, 1.35);
          const p2 = f.P(1, 1.35);
          addRibbon(scene, { material: mats.lobbyMosaic, points: [p1, p2], halfW: 1.35, y: () => G + 0.028, vScale: opts.mosaicScale, uvAcross: 1.0, name: 'tower-outer-arcade-mosaic' });
        }
        // 多層アーケードのクラシカルな水平帯（下層・中層・頂部の3段）
        for (const [y0, y1, nm, mat] of [
          [G + 7.15, G + 7.6, 'tower-podium-band-lower', mats.b5CreamTrim],
          [G + 14.35, G + 14.85, 'tower-podium-band-upper', mats.b5CreamTrim],
          [G + 21.25, G + 21.65, 'tower-podium-band-top', granite],
        ] as [number, number, string, THREE.Material][]) {
          const c = f.P(0.5, 0.16);
          addBox(scene, { material: mat, cx: c.x, cz: c.z, sx: f.len + 0.3, sz: 0.34, y0, y1, rotY: f.rot, name: nm });
        }
        for (const t of opts.pilasters) {
          const p = f.P(t, 0.18);
          outerPilasters.push({ x: p.x, y: (G + 6.5 + G + 21.2) / 2, z: p.z, sx: 0.82, sy: 14.7, sz: 0.34, rotY: f.rot });
        }
        if (opts.lights !== false) {
          const n = Math.max(2, Math.round(f.len / 2.2));
          for (let i = 0; i <= n; i++) {
            const p = f.P(i / n, 0.78);
            ctx.addGold(p.x, G + 6.56, p.z);
            if (i % 6 === 0) ctx.addSparkle(p.x, G + 6.58, p.z);
          }
        }
      };

      // 南西側（プロムナード・タワー西側から見える辺）、南東側（ガーデンホール側）、南側の切欠き
      // R8.38: 南西アーケードの柱を 4 本から 8 本へ増やし、奥行き 4.7m の柱廊に見合うリズムにする
      addOuterEdge({ x: 385.2, z: 626.2 }, { x: 335.1, z: 576.7 }, { cols: [0.10, 0.22, 0.36, 0.48, 0.60, 0.72, 0.84, 0.94], pilasters: [0.06, 0.2, 0.34, 0.66, 0.8, 0.94], mosaicScale: 10 });
      addOuterEdge({ x: 443.1, z: 609.7 }, { x: 394.5, z: 656.0 }, { cols: [0.12, 0.36, 0.6, 0.84], pilasters: [0.06, 0.2, 0.34, 0.48, 0.62, 0.76, 0.9], mosaicScale: 9 });
      addOuterEdge({ x: 394.5, z: 656.0 }, { x: 374.8, z: 636.6 }, { cols: [0.3, 0.72], pilasters: [0.1, 0.36, 0.62, 0.88], mosaicScale: 4 });
      // 既存の北西コロネードの上にも水平帯とピラスターを重ね、基壇全体の階層をそろえる
      addOuterEdge({ x: 350.5, z: 532.0 }, { x: 340.1, z: 550.5 }, { cols: [], pilasters: [0.1, 0.4, 0.7, 0.95], mosaicScale: 4, mosaic: false, lights: false });
      addOuterEdge({ x: 360.0, z: 522.0 }, { x: 367.8, z: 514.2 }, { cols: [], pilasters: [0.2, 0.65], mosaicScale: 4, mosaic: false, lights: false });

      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), granite, outerColumns, 'tower-outer-colonnade-columns');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), granite, outerCaps, 'tower-outer-colonnade-caps');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), granite, outerPilasters, 'tower-podium-pilasters');

      // 南西側の中央に、白い格子スカイライトのキャノピーとガラスキューポラ（屋外から見えるアトリウム）を追加
      {
        const f = makeFrame({ x: 385.2, z: 626.2 }, { x: 335.1, z: 576.7 });
        const t0 = 0.375;
        const t1 = 0.585;
        const midT = (t0 + t1) / 2;
        const segLen = (t1 - t0) * f.len;
        const gx = f.P(midT, 0.08);
        const glassRot = Math.atan2(f.nx, f.nz);
        const glassY0 = G + 7.65;
        const glassY1 = G + 14.25;
        addPlane(scene, mats.glassRoof, segLen, glassY1 - glassY0, gx.x, (glassY0 + glassY1) / 2, gx.z, glassRot, 0, 'tower-podium-atrium-glass');
        // ガラス面の縦桟と横桟
        const mullionN = 6;
        for (let i = 0; i <= mullionN; i++) {
          const p = f.P(t0 + (t1 - t0) * (i / mullionN), 0.14);
          atriumMullions.push({ x: p.x, y: (glassY0 + glassY1) / 2, z: p.z, sx: 0.1, sy: glassY1 - glassY0, sz: 0.12, rotY: f.rot });
        }
        for (const y of [G + 9.0, G + 11.2, G + 13.4]) {
          const c = f.P(midT, 0.14);
          addBox(scene, { material: mats.metalDark, cx: c.x, cz: c.z, sx: segLen + 0.1, sz: 0.12, y0: y - 0.05, y1: y + 0.05, rotY: f.rot, name: 'tower-podium-atrium-transom' });
        }
        addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, atriumMullions, 'tower-podium-atrium-mullions');

        // 白い格子スカイライトの傾斜キャノピー（6 面の格子パネルを1つのジオメトリにまとめる）
        const halfW = segLen / 2 + 0.35;
        const outTop = 0.18;
        const outLow = 3.55;
        const yTop = G + 8.35;
        const yLow = G + 6.55;
        const C = f.P(midT, 0);
        const pt = (u: number, out: number, y: number): { x: number; y: number; z: number } => ({
          x: C.x + f.tx * u + f.nx * out,
          y,
          z: C.z + f.tz * u + f.nz * out,
        });
        const panels = 6;
        const pos: number[] = [];
        const uvs: number[] = [];
        const idx: number[] = [];
        for (let i = 0; i < panels; i++) {
          const u0 = -halfW + (i / panels) * halfW * 2;
          const u1 = -halfW + ((i + 1) / panels) * halfW * 2;
          const A = pt(u0, outTop, yTop);
          const B = pt(u1, outTop, yTop);
          const C2 = pt(u1, outLow, yLow);
          const D = pt(u0, outLow, yLow);
          const base = i * 4;
          pos.push(A.x, A.y, A.z, B.x, B.y, B.z, C2.x, C2.y, C2.z, D.x, D.y, D.z);
          uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
          idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
        const canopyGeo = new THREE.BufferGeometry();
        canopyGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        canopyGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        canopyGeo.setIndex(idx);
        canopyGeo.computeVertexNormals();
        const canopy = new THREE.Mesh(canopyGeo, mats.lobbySkylight);
        canopy.name = 'tower-podium-atrium-skylight';
        scene.add(canopy);
        // キャノピーの外周フレーム（花崗岩の妻梁・側梁）と中間リブ
        const A0 = pt(-halfW, outTop, yTop);
        const B0 = pt(halfW, outTop, yTop);
        const C0 = pt(halfW, outLow, yLow);
        const D0 = pt(-halfW, outLow, yLow);
        addChordBox(scene, A0, B0, 0.14, 0.18, granite, 'tower-podium-atrium-frame-top');
        addChordBox(scene, D0, C0, 0.18, 0.22, granite, 'tower-podium-atrium-eave');
        addChordBox(scene, A0, D0, 0.14, 0.18, granite, 'tower-podium-atrium-frame-side');
        addChordBox(scene, B0, C0, 0.14, 0.18, granite, 'tower-podium-atrium-frame-side');
        for (const frac of [-0.5, 0, 0.5]) {
          const uu = frac * halfW;
          addChordBox(scene, pt(uu, outTop, yTop), pt(uu, outLow, yLow), 0.07, 0.11, mats.metalDark, 'tower-podium-atrium-rib');
        }
      }
    }
    // ---- R8.33 (G-01): 基壇の曲面グリーンガラス・大屋根ヴォールト・多層アーケード ----
    {
      const greenGlass = sharedMat('towerPodiumGreenGlass', () =>
        new THREE.MeshStandardMaterial({
          color: '#7fae9f',
          roughness: 0.1,
          metalness: 0.38,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
          side: THREE.DoubleSide,
          emissive: '#2f5a4c',
          emissiveIntensity: 0.6,
          envMap: tex.nightEnv,
          envMapIntensity: 1.15,
        }),
      ) as THREE.Material;
      const makeFace = (a: { x: number; z: number }, b: { x: number; z: number }) => {
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1e-6;
        const tx = dx / len;
        const tz = dz / len;
        let nx = -tz;
        let nz = tx;
        const mx = (a.x + b.x) / 2;
        const mz = (a.z + b.z) / 2;
        if (nx * (mx - TOWER.cx) + nz * (mz - TOWER.cz) < 0) {
          nx = -nx;
          nz = -nz;
        }
        return {
          len,
          tx,
          tz,
          nx,
          nz,
          rot: -Math.atan2(tz, tx),
          P: (t: number, out: number): { x: number; z: number } => ({
            x: a.x + dx * t + nx * out,
            z: a.z + dz * t + nz * out,
          }),
        };
      };
      type Face = ReturnType<typeof makeFace>;
      const fSW = makeFace({ x: 385.2, z: 626.2 }, { x: 335.1, z: 576.7 });
      const fSE = makeFace({ x: 443.1, z: 609.7 }, { x: 394.5, z: 656.0 });

      const glassPos: number[] = [];
      const glassUv: number[] = [];
      const glassIdx: number[] = [];
      const gridItems: InstanceItem[] = [];
      const frameItems: InstanceItem[] = [];
      const glowItems: InstanceItem[] = [];
      const baySegs = 8;

      const addGlassBay = (f: Face, t0: number, t1: number, y0: number, y1: number, baseOut: number, bulge: number): void => {
        const W = (t1 - t0) * f.len;
        const outAt = (u: number): number => baseOut + bulge * Math.sin(Math.PI * u);
        const base = glassPos.length / 3;
        for (let i = 0; i <= baySegs; i++) {
          const u = i / baySegs;
          const p = f.P(t0 + (t1 - t0) * u, outAt(u));
          glassPos.push(p.x, y0, p.z, p.x, y1, p.z);
          glassUv.push(u * (W / 6), 0, u * (W / 6), 1);
        }
        for (let i = 0; i < baySegs; i++) {
          const a = base + i * 2;
          glassIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
        // 縦桟（マリオン）
        for (let i = 0; i <= baySegs; i++) {
          const u = i / baySegs;
          const p = f.P(t0 + (t1 - t0) * u, outAt(u) + 0.05);
          gridItems.push({ x: p.x, y: (y0 + y1) / 2, z: p.z, sx: 0.075, sy: y1 - y0, sz: 0.11, rotY: f.rot });
        }
        // 横桟（カーブに沿って分割した弦材）
        for (let r = 0; r < 5; r++) {
          const yy = y0 + ((r + 1) / 6) * (y1 - y0);
          for (let i = 0; i < baySegs; i++) {
            const u0 = i / baySegs;
            const u1 = (i + 1) / baySegs;
            const p0 = f.P(t0 + (t1 - t0) * u0, outAt(u0) + 0.055);
            const p1 = f.P(t0 + (t1 - t0) * u1, outAt(u1) + 0.055);
            const dx = p1.x - p0.x;
            const dz = p1.z - p0.z;
            gridItems.push({ x: (p0.x + p1.x) / 2, y: yy, z: (p0.z + p1.z) / 2, sx: Math.hypot(dx, dz) + 0.02, sy: 0.06, sz: 0.09, rotY: -Math.atan2(dz, dx) });
          }
        }
        // 花崗岩の窓台・まぐさ・両端の付柱
        const mid = f.P((t0 + t1) / 2, 0.95);
        const frameDepth = baseOut + bulge + 0.25;
        frameItems.push({ x: mid.x, y: y0 - 0.14, z: mid.z, sx: W + 0.5, sy: 0.28, sz: frameDepth, rotY: f.rot });
        frameItems.push({ x: mid.x, y: y1 + 0.14, z: mid.z, sx: W + 0.5, sy: 0.28, sz: frameDepth, rotY: f.rot });
        for (const t of [t0, t1]) {
          const pp = f.P(t, 0.3);
          frameItems.push({ x: pp.x, y: (y0 + y1) / 2, z: pp.z, sx: 0.42, sy: y1 - y0, sz: 0.56, rotY: f.rot });
        }
        // ガラス越しに暖色の室内灯（横帯）
        const levels = Math.max(2, Math.round((y1 - y0) / 2.5));
        for (let k = 1; k <= levels; k++) {
          const yy = y0 + (k / (levels + 1)) * (y1 - y0);
          const p = f.P((t0 + t1) / 2, 0.34);
          glowItems.push({ x: p.x, y: yy, z: p.z, sx: W - 0.9, sy: 0.09, sz: 0.08, rotY: f.rot });
        }
        // 窓台前面の電飾
        const nL = Math.max(2, Math.round(W / 1.25));
        for (let i = 0; i <= nL; i++) {
          const t = t0 + (i / nL) * (t1 - t0);
          const p = f.P(t, baseOut + bulge + 0.14);
          ctx.addGold(p.x, y0 - 0.03, p.z);
          if (i % 4 === 0) ctx.addSparkle(p.x, y0 + 0.02, p.z);
        }
      };

      // 南西面の左右の窓（既存の中央キューポラを挟む形）と、南東面の背の高い中央窓
      addGlassBay(fSW, 0.07, 0.33, G + 7.65, G + 14.25, 0.45, 1.15);
      addGlassBay(fSW, 0.67, 0.93, G + 7.65, G + 14.25, 0.45, 1.15);
      addGlassBay(fSE, 0.37, 0.59, G + 7.65, G + 20.45, 0.45, 1.25);

      const bayGlass = new THREE.BufferGeometry();
      bayGlass.setAttribute('position', new THREE.Float32BufferAttribute(glassPos, 3));
      bayGlass.setAttribute('uv', new THREE.Float32BufferAttribute(glassUv, 2));
      bayGlass.setIndex(glassIdx);
      bayGlass.computeVertexNormals();
      const bayGlassMesh = new THREE.Mesh(bayGlass, greenGlass);
      bayGlassMesh.name = 'tower-podium-glass-bays';
      scene.add(bayGlassMesh);

      // ---- 白い格子スカイライトのアウェニング（南西の左右の窓＋南東の大きな窓） ----
      const addAwning = (
        pos: number[],
        uv: number[],
        idx: number[],
        f: Face,
        t0: number,
        t1: number,
        halfW: number,
        outTop: number,
        outLow: number,
        yTop: number,
        yLow: number,
        panels: number,
        withFrames: boolean,
        ribs: number[],
        frameChords: { p0: { x: number; y: number; z: number }; p1: { x: number; y: number; z: number } }[],
      ): void => {
        const C = f.P((t0 + t1) / 2, 0);
        const pt = (u: number, out: number, y: number): { x: number; y: number; z: number } => ({
          x: C.x + f.tx * u + f.nx * out,
          y,
          z: C.z + f.tz * u + f.nz * out,
        });
        for (let i = 0; i < panels; i++) {
          const u0 = -halfW + (i / panels) * halfW * 2;
          const u1 = -halfW + ((i + 1) / panels) * halfW * 2;
          const A = pt(u0, outTop, yTop);
          const B = pt(u1, outTop, yTop);
          const C2 = pt(u1, outLow, yLow);
          const D = pt(u0, outLow, yLow);
          const base = pos.length / 3;
          pos.push(A.x, A.y, A.z, B.x, B.y, B.z, C2.x, C2.y, C2.z, D.x, D.y, D.z);
          uv.push(0, 0, 1, 0, 1, 1, 0, 1);
          idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
        if (withFrames) {
          frameChords.push({ p0: pt(-halfW, outTop, yTop), p1: pt(halfW, outTop, yTop) });
          frameChords.push({ p0: pt(-halfW, outLow, yLow), p1: pt(halfW, outLow, yLow) });
          for (const frac of ribs) {
            const uu = frac * halfW;
            frameChords.push({ p0: pt(uu, outTop, yTop), p1: pt(uu, outLow, yLow) });
          }
        }
        // 軒先の電飾
        const n = Math.max(2, Math.round((halfW * 2) / 1.3));
        for (let i = 0; i <= n; i++) {
          const u = -halfW + (i / n) * halfW * 2;
          const p = pt(u, outLow + 0.06, yLow - 0.1);
          ctx.addGold(p.x, p.y, p.z);
          if (i % 5 === 0) ctx.addSparkle(p.x, p.y + 0.02, p.z);
        }
      };

      const swSkyPos: number[] = [];
      const swSkyUv: number[] = [];
      const swSkyIdx: number[] = [];
      const swChords: { p0: { x: number; y: number; z: number }; p1: { x: number; y: number; z: number } }[] = [];
      for (const [t0, t1] of [[0.07, 0.33], [0.67, 0.93]] as [number, number][]) {
        const W = (t1 - t0) * fSW.len;
        addAwning(swSkyPos, swSkyUv, swSkyIdx, fSW, t0, t1, W / 2 + 0.28, 1.72, 4.35, G + 8.35, G + 6.6, 6, true, [], swChords);
      }
      {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(swSkyPos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(swSkyUv, 2));
        geo.setIndex(swSkyIdx);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, mats.lobbySkylight);
        mesh.name = 'tower-podium-sw-skylight-flank';
        scene.add(mesh);
        for (const ch of swChords) addChordBox(scene, ch.p0, ch.p1, 0.14, 0.18, granite, 'tower-podium-sw-skylight-frame');
      }
      const seSkyPos: number[] = [];
      const seSkyUv: number[] = [];
      const seSkyIdx: number[] = [];
      const seChords: { p0: { x: number; y: number; z: number }; p1: { x: number; y: number; z: number } }[] = [];
      {
        const W = (0.59 - 0.37) * fSE.len;
        addAwning(seSkyPos, seSkyUv, seSkyIdx, fSE, 0.37, 0.59, W / 2 + 0.35, 1.8, 5.1, G + 8.6, G + 6.7, 8, true, [-0.5, 0, 0.5], seChords);
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(seSkyPos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(seSkyUv, 2));
        geo.setIndex(seSkyIdx);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, mats.lobbySkylight);
        mesh.name = 'tower-podium-se-skylight';
        scene.add(mesh);
        for (const ch of seChords) addChordBox(scene, ch.p0, ch.p1, 0.15, 0.2, granite, 'tower-podium-se-skylight-frame');
      }

      // ---- 屋上に載せる大きなガラス屋根（グリーンガラスのヴォールト） ----
      const qx = Math.SQRT1_2;
      const qz = Math.SQRT1_2;
      const nx = Math.SQRT1_2;
      const nz = -Math.SQRT1_2;
      const V = fSE.P(0.48, -8.2);
      const VR = 4.25;
      const VL = 21.0;
      const vBase = G + 22.35;
      {
        const segL = 8;
        const segA = 20;
        const vPos: number[] = [];
        const vUv: number[] = [];
        const vIdx: number[] = [];
        for (let i = 0; i <= segL; i++) {
          const u = -VL / 2 + (i / segL) * VL;
          for (let j = 0; j <= segA; j++) {
            const th = (j / segA) * Math.PI;
            vPos.push(V.x + nx * u + qx * VR * Math.cos(th), vBase + VR * Math.sin(th), V.z + nz * u + qz * VR * Math.cos(th));
            vUv.push((i / segL) * (VL / 4), (j / segA) * 2);
          }
        }
        for (let i = 0; i < segL; i++) {
          for (let j = 0; j < segA; j++) {
            const a = i * (segA + 1) + j;
            const b = a + 1;
            const c = a + (segA + 1);
            const d = c + 1;
            vIdx.push(a, c, b, b, c, d);
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(vPos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(vUv, 2));
        geo.setIndex(vIdx);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, greenGlass);
        mesh.name = 'tower-podium-roof-vault-glass';
        scene.add(mesh);

        // 両端の半円ガラス面
        const ePos: number[] = [];
        const eIdx: number[] = [];
        for (const side of [-1, 1]) {
          const u = side * VL / 2;
          const cx = V.x + nx * u;
          const cz = V.z + nz * u;
          const b0 = ePos.length / 3;
          ePos.push(cx, vBase, cz);
          for (let j = 0; j <= segA; j++) {
            const th = (j / segA) * Math.PI;
            ePos.push(cx + qx * VR * Math.cos(th), vBase + VR * Math.sin(th), cz + qz * VR * Math.cos(th));
          }
          for (let j = 0; j < segA; j++) eIdx.push(b0, b0 + 1 + j, b0 + 2 + j);
        }
        const eGeo = new THREE.BufferGeometry();
        eGeo.setAttribute('position', new THREE.Float32BufferAttribute(ePos, 3));
        eGeo.setIndex(eIdx);
        eGeo.computeVertexNormals();
        const ends = new THREE.Mesh(eGeo, greenGlass);
        ends.name = 'tower-podium-roof-vault-ends';
        scene.add(ends);

        // 鉄骨のアーチリブ9本・縦パーリン5本・花崗岩の立上り・雪
        const ribItems: InstanceItem[] = [];
        for (let i = 0; i <= 8; i++) {
          const u = -VL / 2 + (i / 8) * VL;
          ribItems.push({ x: V.x + nx * u, y: vBase, z: V.z + nz * u, rotY: (3 * Math.PI) / 4 });
        }
        addInstances(scene, new THREE.TorusGeometry(VR, 0.12, 6, 24, Math.PI), mats.metalLight, ribItems, 'tower-podium-roof-vault-ribs');
        const purlinItems: InstanceItem[] = [];
        for (const th of [Math.PI / 6, Math.PI / 3, Math.PI / 2, (2 * Math.PI) / 3, (5 * Math.PI) / 6]) {
          purlinItems.push({
            x: V.x + qx * VR * Math.cos(th),
            y: vBase + VR * Math.sin(th) + 0.06,
            z: V.z + qz * VR * Math.cos(th),
            sx: VL + 0.3,
            sy: 0.1,
            sz: 0.13,
            rotY: Math.PI / 4,
          });
        }
        addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalLight, purlinItems, 'tower-podium-roof-vault-purlins');
        const kerbItems: InstanceItem[] = [];
        const snowItems: InstanceItem[] = [];
        for (const side of [-1, 1]) {
          kerbItems.push({ x: V.x + qx * (VR - 0.14) * side, y: G + 22.175, z: V.z + qz * (VR - 0.14) * side, sx: VL + 0.5, sy: 0.35, sz: 0.34, rotY: Math.PI / 4 });
          kerbItems.push({ x: V.x + nx * (VL / 2 - 0.12) * side, y: G + 22.175, z: V.z + nz * (VL / 2 - 0.12) * side, sx: 2 * (VR - 0.05), sy: 0.35, sz: 0.34, rotY: -Math.PI / 4 });
          snowItems.push({ x: V.x + qx * (VR - 0.14) * side, y: G + 22.41, z: V.z + qz * (VR - 0.14) * side, sx: VL + 0.3, sy: 0.08, sz: 0.4, rotY: Math.PI / 4 });
          snowItems.push({ x: V.x + nx * (VL / 2 - 0.12) * side, y: G + 22.41, z: V.z + nz * (VL / 2 - 0.12) * side, sx: 2 * (VR - 0.2), sy: 0.08, sz: 0.4, rotY: -Math.PI / 4 });
        }
        snowItems.push({ x: V.x, y: vBase + VR + 0.07, z: V.z, sx: VL * 0.72, sy: 0.12, sz: 0.46, rotY: Math.PI / 4 });
        addInstances(scene, new THREE.BoxGeometry(1, 1, 1), granite, kerbItems, 'tower-podium-roof-vault-base');
        addInstances(scene, new THREE.BoxGeometry(1, 1, 1), sharedSnowMat(), snowItems, 'tower-podium-roof-vault-snow');

        // ヴォールト内部の暖色の帯と電飾
        for (let k = 0; k < 3; k++) {
          glowItems.push({ x: V.x, y: vBase + 1.1 + k * 0.95, z: V.z, sx: VL - 2.4, sy: 0.1, sz: 0.1, rotY: Math.PI / 4 });
        }
        for (let i = 0; i <= 20; i++) {
          const u = -VL / 2 + (i / 20) * VL;
          const gx = V.x + nx * u;
          const gz = V.z + nz * u;
          ctx.addGold(gx, vBase + VR + 0.16, gz);
          if (i % 4 === 0) ctx.addSparkle(gx, vBase + VR + 0.2, gz);
        }
        for (const side of [-1, 1]) {
          for (let i = 0; i <= 16; i++) {
            const u = -VL / 2 + 0.4 + (i / 16) * (VL - 0.8);
            const gx = V.x + nx * u + qx * VR * side;
            const gz = V.z + nz * u + qz * VR * side;
            ctx.addGold(gx, vBase + 0.2, gz);
            if (i % 5 === 0) ctx.addSparkle(gx, vBase + 0.25, gz);
          }
          ctx.addSparkle(V.x + nx * (VL / 2) * side, vBase + VR + 0.08, V.z + nz * (VL / 2) * side);
        }
      }

      // ---- 多層アーケードの仕上げ（追加の石の帯・歯飾りコーニス） ----
      const extraBands: InstanceItem[] = [];
      for (const [f, y0, y1] of [[fSW, G + 17.7, G + 18.05], [fSE, G + 10.9, G + 11.25], [fSE, G + 17.7, G + 18.05]] as [Face, number, number][]) {
        const c = f.P(0.5, 0.24);
        extraBands.push({ x: c.x, y: (y0 + y1) / 2, z: c.z, sx: f.len + 0.1, sy: y1 - y0, sz: 0.34, rotY: f.rot });
      }
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5CreamTrim, extraBands, 'tower-podium-extra-bands');

      const dentilItems: InstanceItem[] = [];
      for (const f of [fSW, fSE]) {
        const n = Math.round(f.len / 0.95);
        for (let i = 0; i <= n; i++) {
          const p = f.P(i / n, 0.42);
          dentilItems.push({ x: p.x, y: G + 21.0, z: p.z, sx: 0.42, sy: 0.44, sz: 0.34, rotY: f.rot });
        }
      }
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5CreamTrim, dentilItems, 'tower-podium-dentils');

      // ---- ガラス面の桟・枠・室内灯をまとめて描画 ----
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalLight, gridItems, 'tower-podium-glass-grid');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), granite, frameItems, 'tower-podium-glass-frames');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowWarm, glowItems, 'tower-podium-glass-glow');
    }
    // 正面のガラス越しの明るいロビーの見た目を強調する透明ガラス面
    addPlane(scene, new THREE.MeshStandardMaterial({ color: '#dcebf5', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false, emissive: '#7e9bb0', emissiveIntensity: 0.35 }), 13.5, 5.4, 355.25, G + 2.72, 527.0, 0.811, 0, 'lobby-front-glass');
    // 入口のキャノピー（基壇の北西辺から張り出すガラス屋根）と頭上サイン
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
      const onx = utz;
      const onz = -utx;
      const canX = mcx + onx * 1.6;
      const canZ = mcz + onz * 1.6;
      const rot = -Math.atan2(utz, utx);
      addBox(scene, { material: mats.glassRoof, cx: canX, cz: canZ, sx: mlen + 2.2, sy: 0.12, sz: 3.4, y0: lobbyCeil - 0.12, y1: lobbyCeil, rotY: rot, name: 'tower-lobby-canopy' });
      addBox(scene, { material: granite, cx: mcx + onx * 1.6, cz: mcz + onz * 1.6, sx: mlen + 2.4, sz: 0.28, y0: lobbyCeil - 0.28, y1: lobbyCeil + 0.05, rotY: rot, name: 'tower-lobby-canopy-fascia' });
      addBox(scene, { material: mats.glowWarm, cx: canX, cz: canZ, sx: mlen + 1.6, sy: 0.06, sz: 2.4, y0: lobbyCeil - 0.24, y1: lobbyCeil - 0.18, rotY: rot, name: 'tower-lobby-canopy-light' });
      addBox(scene, { material: mats.metalBrass, cx: mcx + onx * 0.08, cz: mcz + onz * 0.08, sx: mlen + 0.3, sy: 0.3, sz: 0.25, y0: lobbyCeil, y1: lobbyCeil + 0.3, rotY: rot, name: 'tower-lobby-lintel' });
      addGardenSign(ctx, 'towerLobby', 4.6, 1.15, mcx + onx * 0.28, lobbyCeil + 0.95, mcz + onz * 0.28, Math.atan2(onx, onz));
      for (let i = 0; i <= 18; i++) {
        const t = (i / 18 - 0.5) * (mlen + 1.2);
        const px = mcx + utx * t + onx * 1.2;
        const pz = mcz + utz * t + onz * 1.2;
        ctx.addGold(px, lobbyCeil - 0.4, pz);
        if (i % 6 === 0) ctx.addSparkle(px, lobbyCeil - 0.35, pz);
      }
    }
    // ロビーの明るい点光源（暖色系の白）
    const ll = new THREE.PointLight('#fff2de', 115, 32, 1.5);
    ll.position.set(midX, G + 4.6, midZ + 1.0);
    scene.add(ll);
    ctx.addPointLight(ll, 115, 75);
    const llOutside = new THREE.PointLight('#ffe2bd', 85, 26, 1.6);
    llOutside.position.set(353.0, G + 5.0, 524.5);
    scene.add(llOutside);
    ctx.addPointLight(llOutside, 85, 55);

    // ============================================================
    // R8.38: ロビー入口のガラス扉・内側ロッジア（G-04/G-07）／南西アーケードの通り抜け（G-02/G-08/D-04）／
    // 東コーナーと南東の屋外入口・搬入口（G-03/G-08）
    // ============================================================
    {
      const r838Concrete: InstanceItem[] = [];
      const r838Brick: InstanceItem[] = [];
      const r838Soil: InstanceItem[] = [];
      const r838Soffit: InstanceItem[] = [];
      const r838Shop: InstanceItem[] = [];
      const r838CanopyBatch = new QuadBatch();
      const r838CanopyMat = sharedMat('towerR838Canopy', () =>
        new THREE.MeshStandardMaterial({
          color: '#2c2f35', roughness: 0.42, metalness: 0.62, emissive: '#191b1f', emissiveIntensity: 0.42,
          side: THREE.DoubleSide, envMap: tex.nightEnv, envMapIntensity: 0.5,
        }),
      ) as THREE.Material;
      const addAngularCanopy = (
        center: { x: number; z: number },
        tx: number,
        tz: number,
        nx: number,
        nz: number,
        halfW: number,
        outBack: number,
        outFront: number,
        yBack: number,
        yFront: number,
        thick: number,
      ): void => {
        const pt = (u: number, v: number, yy: number): [number, number, number] => [center.x + tx * u + nx * v, yy, center.z + tz * u + nz * v];
        const fw = halfW * 0.82;
        const A = pt(-halfW, outBack, yBack);
        const B = pt(halfW, outBack, yBack);
        const C = pt(fw, outFront, yFront);
        const D = pt(-fw, outFront, yFront);
        const A2 = pt(-halfW, outBack, yBack - thick);
        const B2 = pt(halfW, outBack, yBack - thick);
        const C2 = pt(fw, outFront, yFront - thick);
        const D2 = pt(-fw, outFront, yFront - thick);
        r838CanopyBatch.quad(A, B, C, D);
        r838CanopyBatch.quad(A2, D2, C2, B2);
        r838CanopyBatch.quad(D, C, C2, D2);
        r838CanopyBatch.quad(A, D, D2, A2);
        r838CanopyBatch.quad(B, B2, C2, C);
        r838CanopyBatch.quad(A, A2, B2, B);
      };
      const pushCir = (arr: InstanceItem[], x: number, y: number, z: number, r: number, sy: number): void => {
        arr.push({ x, y, z, sx: r, sy, sz: r });
      };

      // ---- 1. ロビー入口（北西の間口）のガラスカーテンウォールと自動ドア（G-07）----
      {
        const mA = { x: lx0, z: 532.0 };
        const mB = { x: 360.0, z: lz0 };
        const mdx = mB.x - mA.x;
        const mdz = mB.z - mA.z;
        const mLen = Math.hypot(mdx, mdz);
        const mtx = mdx / mLen;
        const mtz = mdz / mLen;
        const mOutX = mtz;
        const mOutZ = -mtx; // 北西（外側）向き
        const mRot = -Math.atan2(mtz, mtx);
        const mP = (s: number, out: number): { x: number; z: number } => ({ x: mA.x + mtx * s + mOutX * out, z: mA.z + mtz * s + mOutZ * out });
        const bay = mLen / 4;
        const glassBottom = G + 0.12;
        const glassTop = G + 4.5;
        const glassH = glassTop - glassBottom;
        const glassCy = (glassBottom + glassTop) / 2;
        const openBays = new Set([1, 3]);
        // 通路上の交点: 入口側 s≈5.46（bay1 の開口 3.70〜6.60）、退出側 s≈11.57〜11.88（bay3 の開口 10.44〜13.76）
        // 退出側は角 B=(360,522) の既存壁コライダーに飲み込まれないよう、角の付柱際まで大きく開ける。
        const openSpans: Record<number, [number, number]> = { 1: [3.7, 6.6], 3: [10.44, mLen - 0.03] };
        for (let i = 0; i < 4; i++) {
          const s0 = i * bay;
          const s1 = (i + 1) * bay;
          const sc = (s0 + s1) / 2;
          const ac = mP(sc, -0.02);
          if (!openBays.has(i)) {
            const w = bay - 0.18;
            r838Glass.push({ x: ac.x, y: glassCy, z: ac.z, sx: w, sy: glassH, sz: 0.045, rotY: mRot });
            // 中央の縦框・蹴上げ板・取っ手
            r838Dark.push({ x: ac.x, y: glassCy, z: ac.z, sx: 0.07, sy: glassH, sz: 0.1, rotY: mRot });
            const kick = mP(sc, -0.05);
            r838Dark.push({ x: kick.x, y: G + 0.28, z: kick.z, sx: w, sy: 0.28, sz: 0.06, rotY: mRot });
            for (const side of [-1, 1]) {
              const hnd = mP(sc + side * 0.16, 0.03);
              r838Dark.push({ x: hnd.x, y: G + 1.65, z: hnd.z, sx: 0.045, sy: 0.85, sz: 0.06, rotY: mRot });
            }
          } else {
            const [os0, os1] = openSpans[i];
            const oc = (os0 + os1) / 2;
            // 開口脇の固定ガラス（袖ガラス）
            for (const [a, b] of [[s0 + 0.07, os0 - 0.08], [os1 + 0.08, s1 - 0.07]] as [number, number][]) {
              const sw = b - a;
              if (sw > 0.05) {
                const p = mP((a + b) / 2, -0.02);
                r838Glass.push({ x: p.x, y: glassCy, z: p.z, sx: sw, sy: glassH, sz: 0.045, rotY: mRot });
              }
            }
            // 自動ドアの扉枠・敷居・センサー
            for (const sj of [os0, os1]) {
              const p = mP(sj, -0.02);
              r838Dark.push({ x: p.x, y: glassCy + 0.04, z: p.z, sx: 0.13, sy: glassH + 0.18, sz: 0.17, rotY: mRot });
            }
            const trk = mP(oc, 0.0);
            r838Dark.push({ x: trk.x, y: G + 0.055, z: trk.z, sx: os1 - os0, sy: 0.045, sz: 0.2, rotY: mRot });
            const sen = mP(oc, -0.09);
            r838Dark.push({ x: sen.x, y: G + 4.44, z: sen.z, sx: 0.6, sy: 0.1, sz: 0.16, rotY: mRot });
            const led = mP(oc, -0.02);
            r838Glow.push({ x: led.x, y: G + 4.37, z: led.z, sx: 0.26, sy: 0.05, sz: 0.05, rotY: mRot });
          }
        }
        // 間口を横切るヘッダー・格子ルーバー・方立・幕板
        const hc = mP(mLen / 2, 0.0);
        r838Dark.push({ x: hc.x, y: G + 4.68, z: hc.z, sx: mLen + 0.16, sy: 0.34, sz: 0.2, rotY: mRot });
        r838Dark.push({ x: hc.x, y: G + 2.86, z: hc.z, sx: mLen, sy: 0.055, sz: 0.08, rotY: mRot });
        for (let k = 0; k < 5; k++) {
          r838Dark.push({ x: hc.x, y: G + 4.96 + k * 0.17, z: hc.z, sx: mLen - 0.16, sy: 0.075, sz: 0.13, rotY: mRot });
        }
        for (let i = 0; i <= 4; i++) {
          const p = mP(i * bay, -0.03);
          r838Dark.push({ x: p.x, y: glassCy + 0.04, z: p.z, sx: 0.14, sy: glassH + 0.2, sz: 0.15, rotY: mRot });
        }
        // 間口両端のピンク花崗岩の付柱とクリーム石の台座・柱頭
        for (const s of [0, mLen]) {
          const p = mP(s, -0.04);
          r838Granite.push({ x: p.x, y: G + 2.46, z: p.z, sx: 0.5, sy: 4.85, sz: 0.5, rotY: mRot });
          r838Cream.push({ x: p.x, y: G + 0.16, z: p.z, sx: 0.64, sy: 0.32, sz: 0.64, rotY: mRot });
          r838Cream.push({ x: p.x, y: G + 4.82, z: p.z, sx: 0.64, sy: 0.26, sz: 0.64, rotY: mRot });
        }
        // ガラス面の当たり判定（通路の 2 つの開口だけ開ける）
        const solidSpans: [number, number][] = [
          [0, openSpans[1][0]],
          [openSpans[1][1], openSpans[3][0]],
          [openSpans[3][1], mLen],
        ];
        for (const [a, b] of solidSpans) {
          if (b - a < 0.06) continue;
          const pa = mP(a, 0);
          const pb = mP(b, 0);
          collision.addWall(pa.x, pa.z, pb.x, pb.z, 'tower-lobby-glass-front');
        }
      }

      // ---- 2. ロビー内部の奥行き・ルーバー扉・案内板・内側ロッジア（G-04）----
      {
        // 南壁中央の暗色ルーバー／ガレージ扉ベイ
        const shCx = (lx0 + lx1) / 2 + 0.35;
        const shW = 4.2;
        const shZ = lz1 - 0.34;
        for (let k = 0; k < 12; k++) {
          r838Dark.push({ x: shCx, y: G + 0.3 + k * 0.24, z: shZ, sx: shW, sy: 0.13, sz: 0.1 });
        }
        for (const off of [-shW / 2 - 0.15, shW / 2 + 0.15]) {
          r838Cream.push({ x: shCx + off, y: G + 1.74, z: shZ - 0.02, sx: 0.28, sy: 3.4, sz: 0.22 });
        }
        r838Cream.push({ x: shCx, y: G + 3.3, z: shZ - 0.02, sx: shW + 0.62, sy: 0.3, sz: 0.26 });
        r838Glow.push({ x: shCx, y: G + 3.12, z: shZ - 0.08, sx: shW, sy: 0.06, sz: 0.07 });
        // 北壁西寄りの細いルーバー板
        for (let k = 0; k < 8; k++) {
          r838Dark.push({ x: 360.95, y: G + 0.55 + k * 0.22, z: lz0 + 0.32, sx: 0.86, sy: 0.11, sz: 0.09 });
        }
        // 案内板（自立式・創作サイン）と当たり判定
        {
          const bx = 358.0;
          const bz = 542.4;
          const bRot = Math.atan2(355.2 - bx, 527.0 - bz);
          r838Granite.push({ x: bx, y: G + 0.16, z: bz, sx: 0.9, sy: 0.32, sz: 0.55, rotY: bRot });
          r838Dark.push({ x: bx, y: G + 1.36, z: bz, sx: 1.5, sy: 2.05, sz: 0.14, rotY: bRot });
          r838Cream.push({ x: bx, y: G + 2.43, z: bz, sx: 1.6, sy: 0.11, sz: 0.22, rotY: bRot });
          const nX = Math.sin(bRot);
          const nZ = Math.cos(bRot);
          r838Cream.push({ x: bx + nX * 0.08, y: G + 1.42, z: bz + nZ * 0.08, sx: 0.86, sy: 0.62, sz: 0.02, rotY: bRot });
          r838Cream.push({ x: bx + nX * 0.08, y: G + 0.76, z: bz + nZ * 0.08, sx: 0.86, sy: 0.42, sz: 0.02, rotY: bRot });
          addGardenSign(ctx, 'towerDirectory', 1.28, 0.34, bx + nX * 0.1, G + 2.18, bz + nZ * 0.1, bRot);
          collision.addBoxCenter(bx, bz, 1.0, 0.75, 'lobby-directory');
          ctx.addSparkle(bx, G + 2.52, bz);
        }
        // 入口から 5.2m 奥の柱列（内側ロッジア）と梁・発光ライン
        {
          const mA2 = { x: lx0, z: 532.0 };
          const mB2 = { x: 360.0, z: lz0 };
          const ddx = mB2.x - mA2.x;
          const ddz = mB2.z - mA2.z;
          const dl = Math.hypot(ddx, ddz);
          const dtx = ddx / dl;
          const dtz = ddz / dl;
          const dOutX = dtz;
          const dOutZ = -dtx;
          const dRot = -Math.atan2(dtz, dtx);
          const dP = (s: number, out: number): { x: number; z: number } => ({ x: mA2.x + dtx * s + dOutX * out, z: mA2.z + dtz * s + dOutZ * out });
          for (const s of [1.2, 3.8, 7.6, 11.4]) {
            const p = dP(s, -5.2);
            r838Granite.push({ x: p.x, y: (G + 0.02 + lobbyCeil - 0.08) / 2, z: p.z, sx: 0.66, sy: lobbyCeil - 0.1 - G, sz: 0.66, rotY: dRot });
            r838Granite.push({ x: p.x, y: G + 0.28, z: p.z, sx: 0.88, sy: 0.56, sz: 0.88, rotY: dRot });
            r838Cream.push({ x: p.x, y: lobbyCeil - 0.2, z: p.z, sx: 0.92, sy: 0.28, sz: 0.92, rotY: dRot });
            collision.addBoxCenter(p.x, p.z, 0.82, 0.82, 'lobby-inner-column');
          }
          const bp = dP(dl / 2, -5.2);
          r838Granite.push({ x: bp.x, y: G + 4.86, z: bp.z, sx: dl + 0.2, sy: 0.34, sz: 0.44, rotY: dRot });
          r838Glow.push({ x: bp.x, y: G + 4.68, z: bp.z, sx: dl - 1.0, sy: 0.05, sz: 0.08, rotY: dRot });
        }
      }

      // ---- 3. 南西アーケードの通り抜け（地面階の彫り込み・市松床・店先・オフィス入口・柱廊）----
      const swA = { x: 338.5, z: 573.4 };
      const swB = { x: 388.57, z: 622.79 };
      const swDx = swB.x - swA.x;
      const swDz = swB.z - swA.z;
      const swLen = Math.hypot(swDx, swDz);
      const swTx = swDx / swLen;
      const swTz = swDz / swLen;
      const swOutX = -swTz;
      const swOutZ = swTx; // 南西（外向き）
      const swRot = -Math.atan2(swTz, swTx);
      const swSignRot = Math.atan2(swOutX, swOutZ);
      const swP = (s: number, out: number): { x: number; z: number } => ({ x: swA.x + swTx * s + swOutX * out, z: swA.z + swTz * s + swOutZ * out });
      if (true) {
        // 市松床のランナー（内壁から柱列の手前まで）
        addRibbon(scene, {
          material: lobbyCheckerMat,
          points: [swP(-0.2, 2.25), swP(swLen + 0.2, 2.25)],
          halfW: 2.28,
          y: () => G + 0.032,
          vScale: 4.6,
          uvAcross: 1.0,
          name: 'tower-sw-arcade-checker',
        });
        // 天井（ソフィット）と発光ライン
        const sc = swP(swLen / 2, 2.25);
        r838Soffit.push({ x: sc.x, y: G + 6.07, z: sc.z, sx: swLen + 0.6, sy: 0.26, sz: 5.0, rotY: swRot });
        for (let k = 0; k < 13; k++) {
          const s = 2.6 + k * 5.4;
          for (const out of [0.62, 3.86]) {
            const p = swP(s, out);
            r838Glow.push({ x: p.x, y: G + 5.9, z: p.z, sx: 2.2, sy: 0.05, sz: 0.075, rotY: swRot });
          }
          const d = swP(s + 2.7, 2.25);
          ctx.addSparkle(d.x, G + 5.9, d.z);
          ctx.addGold(d.x, G + 5.86, d.z);
        }
        // 内壁のローズ石クラッディング・花崗岩の巾木と帯・上部のルーバー
        const wallC = swP(swLen / 2, 0.07);
        addBox(scene, { material: roseWall, cx: wallC.x, cz: wallC.z, sx: swLen, sz: 0.14, y0: G, y1: G + 5.5, rotY: swRot, name: 'tower-sw-arcade-wall' });
        const plinth = swP(swLen / 2, 0.21);
        r838Granite.push({ x: plinth.x, y: G + 0.44, z: plinth.z, sx: swLen, sy: 0.88, sz: 0.18, rotY: swRot });
        r838Granite.push({ x: plinth.x, y: G + 5.14, z: plinth.z, sx: swLen, sy: 0.3, sz: 0.26, rotY: swRot });
        for (let k = 0; k < 3; k++) {
          const p = swP(swLen / 2, 0.17);
          r838Dark.push({ x: p.x, y: G + 5.6 + k * 0.14, z: p.z, sx: swLen, sy: 0.09, sz: 0.18, rotY: swRot });
        }
        // 両端の花崗岩の付柱
        for (const [s, w] of [[0.55, 1.1], [swLen - 0.85, 1.7]] as [number, number][]) {
          const p = swP(s, 0.36);
          r838Granite.push({ x: p.x, y: G + 2.72, z: p.z, sx: w, sy: 5.44, sz: 0.56, rotY: swRot });
          r838Cream.push({ x: p.x, y: G + 0.18, z: p.z, sx: w + 0.16, sy: 0.36, sz: 0.72, rotY: swRot });
        }
        // 案内板・掲示板エリア（s=1.4〜7.4）
        for (const [s, w, h] of [[2.7, 1.1, 1.45], [5.2, 1.3, 1.6]] as [number, number, number][]) {
          const p = swP(s, 0.2);
          r838Dark.push({ x: p.x, y: G + 1.9, z: p.z, sx: w, sy: h, sz: 0.1, rotY: swRot });
          const paper = swP(s, 0.26);
          r838Cream.push({ x: paper.x, y: G + 1.9, z: paper.z, sx: w - 0.2, sy: h - 0.24, sz: 0.02, rotY: swRot });
        }
        {
          const sp = swP(3.9, 0.84);
          addGardenSign(ctx, 'towerDirectory', 1.7, 0.45, sp.x, G + 3.05, sp.z, swSignRot);
          const lp = swP(3.9, 0.5);
          r838Glow.push({ x: lp.x, y: G + 3.62, z: lp.z, sx: 1.3, sy: 0.05, sz: 0.08, rotY: swRot });
        }
        // オフィス入口（s=9.2〜14.2、角張った暗色メタルのキャノピー・花崗岩ポータル・ガラス扉・2段のステップ）
        {
          const sC = 11.7;
          for (const s of [sC - 1.95, sC + 1.95]) {
            const p = swP(s, 0.44);
            r838Granite.push({ x: p.x, y: G + 2.05, z: p.z, sx: 0.56, sy: 4.1, sz: 0.58, rotY: swRot });
            r838Cream.push({ x: p.x, y: G + 0.16, z: p.z, sx: 0.72, sy: 0.32, sz: 0.72, rotY: swRot });
            r838Cream.push({ x: p.x, y: G + 4.02, z: p.z, sx: 0.72, sy: 0.28, sz: 0.72, rotY: swRot });
          }
          const hp = swP(sC, 0.44);
          r838Granite.push({ x: hp.x, y: G + 4.56, z: hp.z, sx: 4.56, sy: 0.62, sz: 0.68, rotY: swRot });
          r838Cream.push({ x: hp.x, y: G + 4.94, z: hp.z, sx: 4.74, sy: 0.16, sz: 0.8, rotY: swRot });
          // ガラス扉 2 枚
          for (const s of [sC - 0.67, sC + 0.67]) {
            const g = swP(s, 0.22);
            r838Glass.push({ x: g.x, y: G + 1.93, z: g.z, sx: 1.25, sy: 3.35, sz: 0.05, rotY: swRot });
            const k = swP(s, 0.15);
            r838Dark.push({ x: k.x, y: G + 0.38, z: k.z, sx: 1.25, sy: 0.28, sz: 0.07, rotY: swRot });
            const hnd = swP(s + (s < sC ? 0.42 : -0.42), 0.18);
            r838Dark.push({ x: hnd.x, y: G + 1.7, z: hnd.z, sx: 0.05, sy: 0.95, sz: 0.09, rotY: swRot });
            for (const ds of [-0.65, 0.65]) {
              const st = swP(s + ds, 0.17);
              r838Dark.push({ x: st.x, y: G + 1.92, z: st.z, sx: 0.085, sy: 3.5, sz: 0.12, rotY: swRot });
            }
            const thr = swP(s, 0.17);
            r838Dark.push({ x: thr.x, y: G + 3.62, z: thr.z, sx: 1.3, sy: 0.1, sz: 0.12, rotY: swRot });
          }
          // 2 段のピンク石ステップと段鼻
          const step1 = swP(sC, 0.74);
          const step2 = swP(sC, 0.33);
          r838Granite.push({ x: step1.x, y: G + 0.07, z: step1.z, sx: 4.0, sy: 0.14, sz: 0.78, rotY: swRot });
          r838Granite.push({ x: step2.x, y: G + 0.14, z: step2.z, sx: 3.8, sy: 0.28, sz: 0.56, rotY: swRot });
          r838Cream.push({ x: swP(sC, 1.13).x, y: G + 0.14, z: swP(sC, 1.13).z, sx: 4.04, sy: 0.035, sz: 0.08, rotY: swRot });
          // 角張った暗色メタルのキャノピー（壁から 2.3m 張り出す。看板とまぐさの下に収める）
          addAngularCanopy(swP(sC, 0), swTx, swTz, swOutX, swOutZ, 2.55, 0.44, 2.5, G + 3.96, G + 3.5, 0.22);
          const cl = swP(sC, 1.95);
          r838Glow.push({ x: cl.x, y: G + 3.22, z: cl.z, sx: 2.5, sy: 0.05, sz: 0.08, rotY: swRot });
          // 入口看板とステップ両脇の手すり
          const sg = swP(sC, 0.82);
          addGardenSign(ctx, 'towerEntrance', 3.0, 0.6, sg.x, G + 4.6, sg.z, swSignRot);
          for (const s of [sC - 2.25, sC + 2.25]) {
            const post = swP(s, 1.05);
            r838Dark.push({ x: post.x, y: G + 0.62, z: post.z, sx: 0.06, sy: 0.84, sz: 0.06, rotY: swRot });
          }
          const rail = swP(sC, 1.05);
          r838Dark.push({ x: rail.x, y: G + 1.06, z: rail.z, sx: 4.56, sy: 0.05, sz: 0.05, rotY: swRot });
        }
        // 店先 4 ベイ（既存の創作店先テクスチャをインスタンス 1 コールで）
        for (const [s, w] of [[18.9, 4.8], [24.7, 4.8], [36.4, 4.4], [41.6, 4.4]] as [number, number][]) {
          const p = swP(s, 0.23);
          r838Shop.push({ x: p.x, y: G + 2.4, z: p.z, sx: w, sy: 2.9, sz: 1, rotY: swRot });
          for (const ds of [-w / 2 - 0.08, w / 2 + 0.08]) {
            const f = swP(s + ds, 0.2);
            r838Dark.push({ x: f.x, y: G + 2.4, z: f.z, sx: 0.11, sy: 3.1, sz: 0.12, rotY: swRot });
          }
          const top = swP(s, 0.2);
          r838Dark.push({ x: top.x, y: G + 3.92, z: top.z, sx: w + 0.3, sy: 0.1, sz: 0.12, rotY: swRot });
          r838Glow.push({ x: top.x, y: G + 3.78, z: top.z, sx: w * 0.86, sy: 0.06, sz: 0.07, rotY: swRot });
        }
        // ルーバー／ガレージ扉（s=28.6〜33.0）
        {
          const sC = 30.8;
          for (let k = 0; k < 11; k++) {
            const p = swP(sC, 0.24);
            r838Dark.push({ x: p.x, y: G + 0.45 + k * 0.3, z: p.z, sx: 3.5, sy: 0.15, sz: 0.1, rotY: swRot });
          }
          for (const ds of [-1.86, 1.86]) {
            const f = swP(sC + ds, 0.22);
            r838Cream.push({ x: f.x, y: G + 1.95, z: f.z, sx: 0.28, sy: 3.5, sz: 0.24, rotY: swRot });
          }
          const top = swP(sC, 0.22);
          r838Cream.push({ x: top.x, y: G + 3.82, z: top.z, sx: 4.0, sy: 0.32, sz: 0.28, rotY: swRot });
          r838Glow.push({ x: top.x, y: G + 3.62, z: top.z, sx: 3.3, sy: 0.06, sz: 0.07, rotY: swRot });
        }
        // ガラスカーテンウォール（s=45.6〜68.4）と発光帯
        {
          const s0 = 45.7;
          const s1 = 68.3;
          const nBays = 5;
          const seg = (s1 - s0) / nBays;
          for (let i = 0; i < nBays; i++) {
            const s = s0 + seg * (i + 0.5);
            const p = swP(s, 0.22);
            r838Glass.push({ x: p.x, y: G + 2.55, z: p.z, sx: seg - 0.32, sy: 4.3, sz: 0.05, rotY: swRot });
            const g1 = swP(s, 0.17);
            r838Glow.push({ x: g1.x, y: G + 2.3, z: g1.z, sx: seg - 0.8, sy: 0.07, sz: 0.05, rotY: swRot });
            r838Glow.push({ x: g1.x, y: G + 3.5, z: g1.z, sx: seg - 0.8, sy: 0.07, sz: 0.05, rotY: swRot });
          }
          for (let i = 0; i <= nBays; i++) {
            const p = swP(s0 + i * seg, 0.42);
            r838Dark.push({ x: p.x, y: G + 2.55, z: p.z, sx: 0.12, sy: 4.42, sz: 0.16, rotY: swRot });
          }
          for (const yy of [G + 1.45, G + 2.8, G + 4.05, G + 4.74]) {
            const p = swP((s0 + s1) / 2, 0.24);
            r838Dark.push({ x: p.x, y: yy, z: p.z, sx: s1 - s0 + 0.14, sy: 0.075, sz: 0.13, rotY: swRot });
          }
          for (const s of [s0 - 0.1, s1 + 0.1]) {
            const p = swP(s, 0.3);
            r838Granite.push({ x: p.x, y: G + 2.6, z: p.z, sx: 0.42, sy: 5.2, sz: 0.5, rotY: swRot });
          }
        }
        // 南東端の妻壁（角の通路側を向く面）に暗色ルーバーのサービス扉と掲示板
        {
          const pA = { x: 385.2, z: 626.2 };
          const pB = { x: 388.57, z: 622.79 };
          const ex = pB.x - pA.x;
          const ez = pB.z - pA.z;
          const eLen = Math.hypot(ex, ez);
          const etx = ex / eLen;
          const etz = ez / eLen;
          const eOutX = -etz;
          const eOutZ = etx; // 南東（妻壁の外向き）
          const eRot = -Math.atan2(etz, etx);
          const eP = (u: number, out: number): { x: number; z: number } => ({ x: pA.x + etx * u + eOutX * out, z: pA.z + etz * u + eOutZ * out });
          const eC = eP(eLen / 2, 0.09);
          for (let k = 0; k < 8; k++) {
            r838Dark.push({ x: eC.x, y: G + 0.55 + k * 0.32, z: eC.z, sx: 2.8, sy: 0.17, sz: 0.08, rotY: eRot });
          }
          for (const du of [-1.5, 1.5]) {
            const f = eP(eLen / 2 + du, 0.1);
            r838Cream.push({ x: f.x, y: G + 1.66, z: f.z, sx: 0.24, sy: 3.1, sz: 0.16, rotY: eRot });
          }
          const top = eP(eLen / 2, 0.1);
          r838Cream.push({ x: top.x, y: G + 3.3, z: top.z, sx: 3.24, sy: 0.3, sz: 0.2, rotY: eRot });
          r838Glow.push({ x: top.x, y: G + 3.12, z: top.z, sx: 2.6, sy: 0.06, sz: 0.06, rotY: eRot });
          const nb = eP(eLen / 2 + 1.9, 0.1);
          r838Dark.push({ x: nb.x, y: G + 1.75, z: nb.z, sx: 0.95, sy: 1.2, sz: 0.08, rotY: eRot });
          const nbP = eP(eLen / 2 + 1.9, 0.14);
          r838Cream.push({ x: nbP.x, y: G + 1.75, z: nbP.z, sx: 0.78, sy: 1.0, sz: 0.02, rotY: eRot });
          ctx.addSparkle(eP(eLen / 2, 0.4).x, G + 3.9, eP(eLen / 2, 0.4).z);
        }
        // ベンチ 2 脚（壁際・当たり判定付き。通路の中央線は塞がない）
        for (const s of [20.2, 47.0]) {
          const b = swP(s, 0.55);
          props.addBench(b.x, b.z, swRot, G);
          collision.addBoxCenter(b.x, b.z, 1.3, 0.8, 'tower-arcade-bench');
        }
      }

      // ---- 4. 東コーナー（チャトー広場・スロープ側）のタワー入口と柱廊、NE 面の案内板（G-08）----
      const neA = { x: 367.8, z: 514.2 };
      const neB = { x: 432.6, z: 578.3 };
      const neDx = neB.x - neA.x;
      const neDz = neB.z - neA.z;
      const neLen = Math.hypot(neDx, neDz);
      const neTx = neDx / neLen;
      const neTz = neDz / neLen;
      const neOutX = neTz;
      const neOutZ = -neTx; // 北東（外向き）
      const neRot = -Math.atan2(neTz, neTx);
      const neSignRot = Math.atan2(neOutX, neOutZ);
      const neP = (s: number, out: number): { x: number; z: number } => ({ x: neA.x + neTx * s + neOutX * out, z: neA.z + neTz * s + neOutZ * out });
      {
        const sC = 76.5;
        // ポータル（花崗岩の柱・まぐさ・クリーム石の台座と笠）
        for (const s of [sC - 2.25, sC + 2.25]) {
          const p = neP(s, 0.44);
          r838Granite.push({ x: p.x, y: G + 2.15, z: p.z, sx: 0.6, sy: 4.3, sz: 0.62, rotY: neRot });
          r838Cream.push({ x: p.x, y: G + 0.15, z: p.z, sx: 0.78, sy: 0.3, sz: 0.78, rotY: neRot });
          r838Cream.push({ x: p.x, y: G + 4.32, z: p.z, sx: 0.78, sy: 0.26, sz: 0.78, rotY: neRot });
        }
        const hp = neP(sC, 0.44);
        r838Granite.push({ x: hp.x, y: G + 4.68, z: hp.z, sx: 5.1, sy: 0.66, sz: 0.72, rotY: neRot });
        r838Cream.push({ x: hp.x, y: G + 5.07, z: hp.z, sx: 5.3, sy: 0.16, sz: 0.84, rotY: neRot });
        // 2 段のステップ
        const st1 = neP(sC, 0.74);
        const st2 = neP(sC, 0.32);
        r838Granite.push({ x: st1.x, y: G + 0.07, z: st1.z, sx: 4.5, sy: 0.14, sz: 0.78, rotY: neRot });
        r838Granite.push({ x: st2.x, y: G + 0.14, z: st2.z, sx: 4.3, sy: 0.28, sz: 0.56, rotY: neRot });
        // ガラス扉 2 枚
        for (const s of [sC - 0.7, sC + 0.7]) {
          const g = neP(s, 0.24);
          r838Glass.push({ x: g.x, y: G + 2.06, z: g.z, sx: 1.3, sy: 3.4, sz: 0.05, rotY: neRot });
          const k = neP(s, 0.17);
          r838Dark.push({ x: k.x, y: G + 0.55, z: k.z, sx: 1.3, sy: 0.28, sz: 0.07, rotY: neRot });
          for (const ds of [-0.67, 0.67]) {
            const st = neP(s + ds, 0.19);
            r838Dark.push({ x: st.x, y: G + 2.08, z: st.z, sx: 0.085, sy: 3.55, sz: 0.12, rotY: neRot });
          }
          const hnd = neP(s + (s < sC ? 0.44 : -0.44), 0.2);
          r838Dark.push({ x: hnd.x, y: G + 1.85, z: hnd.z, sx: 0.05, sy: 0.95, sz: 0.09, rotY: neRot });
          const top = neP(s, 0.19);
          r838Dark.push({ x: top.x, y: G + 3.76, z: top.z, sx: 1.36, sy: 0.1, sz: 0.12, rotY: neRot });
        }
        // 角張った暗色メタルのキャノピーと発光ライン（看板とまぐさの下に収める）
        addAngularCanopy(neP(sC, 0), neTx, neTz, neOutX, neOutZ, 2.85, 0.44, 2.55, G + 4.06, G + 3.56, 0.22);
        const cl = neP(sC, 1.98);
        r838Glow.push({ x: cl.x, y: G + 3.28, z: cl.z, sx: 2.7, sy: 0.05, sz: 0.08, rotY: neRot });
        // 入口看板
        const sg = neP(sC, 0.83);
        addGardenSign(ctx, 'towerEntrance', 3.0, 0.6, sg.x, G + 4.7, sg.z, neSignRot);
        // 掲示板 2 面
        for (const ds of [-3.55, 3.55]) {
          const nb = neP(sC + ds, 0.14);
          r838Dark.push({ x: nb.x, y: G + 1.82, z: nb.z, sx: 0.95, sy: 1.25, sz: 0.08, rotY: neRot });
          const paper = neP(sC + ds, 0.19);
          r838Cream.push({ x: paper.x, y: G + 1.82, z: paper.z, sx: 0.78, sy: 1.04, sz: 0.02, rotY: neRot });
        }
        // ステップ両脇の手すり
        for (const s of [sC - 2.42, sC + 2.42]) {
          const post = neP(s, 1.12);
          r838Dark.push({ x: post.x, y: G + 0.66, z: post.z, sx: 0.06, sy: 0.9, sz: 0.06, rotY: neRot });
        }
        const rail = neP(sC, 1.12);
        r838Dark.push({ x: rail.x, y: G + 1.1, z: rail.z, sx: 4.9, sy: 0.05, sz: 0.05, rotY: neRot });
        // 入口前の市松しき布
        const ck = neP(sC, 1.95);
        addPlane(scene, lobbyCheckerMat, 5.4, 3.3, ck.x, G + 0.042, ck.z, neRot, -Math.PI / 2, 'tower-east-entry-checker');
        // 角の大きな丸柱（ピンク花崗岩）
        const colBase = neP(sC + 12.2, 1.15);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 5.9, 20), granite);
        col.position.set(colBase.x, G + 2.95, colBase.z);
        col.name = 'tower-east-entry-column';
        scene.add(col);
        r838Cream.push({ x: colBase.x, y: G + 0.2, z: colBase.z, sx: 1.62, sy: 0.4, sz: 1.62 });
        r838Cream.push({ x: colBase.x, y: G + 5.78, z: colBase.z, sx: 1.62, sy: 0.36, sz: 1.62 });
        collision.addBoxCenter(colBase.x, colBase.z, 1.35, 1.35, 'tower-east-entry-column');
        // 東コーナー（スロープ上がり口〜チャトー広場側）の屋外柱廊
        const arcS0 = 60.5;
        const arcS1 = 91.0;
        const arcMid = (arcS0 + arcS1) / 2;
        const so = neP(arcMid, 2.35);
        r838Soffit.push({ x: so.x, y: G + 6.02, z: so.z, sx: arcS1 - arcS0 + 0.6, sy: 0.24, sz: 5.1, rotY: neRot });
        for (const s of [62.6, 69.8, 77.0, 84.2, 90.2]) {
          const p = neP(s, 4.65);
          r838Granite.push({ x: p.x, y: G + 2.9, z: p.z, sx: 1.05, sy: 5.8, sz: 1.05, rotY: neRot });
          r838Cream.push({ x: p.x, y: G + 0.2, z: p.z, sx: 1.32, sy: 0.4, sz: 1.32, rotY: neRot });
          r838Cream.push({ x: p.x, y: G + 5.52, z: p.z, sx: 1.32, sy: 0.36, sz: 1.32, rotY: neRot });
          collision.addBoxCenter(p.x, p.z, 1.15, 1.15, 'tower-east-arcade-column');
        }
        const bm = neP(arcMid, 4.65);
        r838Granite.push({ x: bm.x, y: G + 5.72, z: bm.z, sx: arcS1 - arcS0 + 0.5, sy: 0.44, sz: 0.95, rotY: neRot });
        for (let k = 0; k < 6; k++) {
          const s = arcS0 + 2.4 + k * 5.2;
          for (const out of [0.7, 4.0]) {
            const p = neP(s, out);
            r838Glow.push({ x: p.x, y: G + 5.86, z: p.z, sx: 2.2, sy: 0.05, sz: 0.075, rotY: neRot });
          }
          const d = neP(s + 2.4, 2.35);
          ctx.addSparkle(d.x, G + 5.88, d.z);
          ctx.addGold(d.x, G + 5.84, d.z);
        }
        // 柱廊内の案内板とプランター（当たり判定付き）
        const nb2 = neP(68.4, 0.14);
        r838Dark.push({ x: nb2.x, y: G + 1.8, z: nb2.z, sx: 1.3, sy: 1.5, sz: 0.08, rotY: neRot });
        const nb2p = neP(68.4, 0.19);
        r838Cream.push({ x: nb2p.x, y: G + 1.8, z: nb2p.z, sx: 1.1, sy: 1.26, sz: 0.02, rotY: neRot });
        addGardenSign(ctx, 'towerDirectory', 1.8, 0.48, neP(68.4, 0.22).x, G + 2.85, neP(68.4, 0.22).z, neSignRot);
      }

      // ---- 5. 南東面の駐車・搬入口（G-03）----
      {
        const seA = { x: 443.1, z: 609.7 };
        const seB = { x: 394.5, z: 656.0 };
        const seDx = seB.x - seA.x;
        const seDz = seB.z - seA.z;
        const seLen = Math.hypot(seDx, seDz);
        const seTx = seDx / seLen;
        const seTz = seDz / seLen;
        const seOutX = seTz;
        const seOutZ = -seTx; // 南東（外向き）
        const seRot = -Math.atan2(seTz, seTx);
        const seSignRot = Math.atan2(seOutX, seOutZ);
        const seP = (s: number, out: number): { x: number; z: number } => ({ x: seA.x + seTx * s + seOutX * out, z: seA.z + seTz * s + seOutZ * out });
        const sC = 50.5;
        // コンクリートの門型フレーム・低い庇・角柱 2 本
        for (const ds of [-3.15, 3.15]) {
          const p = seP(sC + ds, 0.36);
          r838Concrete.push({ x: p.x, y: G + 1.85, z: p.z, sx: 0.6, sy: 3.7, sz: 0.62, rotY: seRot });
          const pc = seP(sC + ds * 0.92, 2.05);
          r838Concrete.push({ x: pc.x, y: G + 1.85, z: pc.z, sx: 0.5, sy: 3.7, sz: 0.5, rotY: seRot });
          collision.addBoxCenter(pc.x, pc.z, 0.64, 0.64, 'tower-loading-column');
        }
        const hd = seP(sC, 0.38);
        r838Concrete.push({ x: hd.x, y: G + 3.62, z: hd.z, sx: 6.9, sy: 0.56, sz: 0.66, rotY: seRot });
        const cn = seP(sC, 1.3);
        r838Concrete.push({ x: cn.x, y: G + 4.0, z: cn.z, sx: 7.2, sy: 0.22, sz: 2.3, rotY: seRot });
        // 暗色のロールアップシャッターと上部のガラス欄間
        for (let k = 0; k < 8; k++) {
          const p = seP(sC, 0.12);
          r838Dark.push({ x: p.x, y: G + 0.32 + k * 0.38, z: p.z, sx: 5.45, sy: 0.26, sz: 0.08, rotY: seRot });
        }
        const th = seP(sC, 0.14);
        r838Glass.push({ x: th.x, y: G + 3.3, z: th.z, sx: 5.2, sy: 0.44, sz: 0.05, rotY: seRot });
        const gl = seP(sC, 1.05);
        r838Glow.push({ x: gl.x, y: G + 3.86, z: gl.z, sx: 5.6, sy: 0.06, sz: 0.08, rotY: seRot });
        // 搬入口看板とデリニエーター（縁石）
        const sg = seP(sC, 0.74);
        addGardenSign(ctx, 'towerService', 3.2, 0.56, sg.x, G + 3.62, sg.z, seSignRot);
        for (const ds of [-2.35, 0, 2.35]) {
          const bp = seP(sC + ds, 2.55);
          r838Cream.push({ x: bp.x, y: G + 0.42, z: bp.z, sx: 0.24, sy: 0.84, sz: 0.24, rotY: seRot });
          ctx.addGold(bp.x, G + 0.9, bp.z);
        }
      }

      // ---- 6. G-02: 西〜南のアプローチに大径の円形レンガ植栽枡・樹木・ベンチ・手すり ----
      {
        const planters = [
          { x: 324.6, z: 590.6, r: 2.1, treeH: 5.4, seed: 83801, bench: { x: 329.2, z: 592.4, rot: Math.PI * 0.72 } },
          // R8.42: 写真美術館の入口前庭と重なっていたため、南側の広場（(396.0,672.0)）へ移設
          { x: 396.0, z: 672.0, r: 1.75, treeH: 4.6, seed: 83802, bench: { x: 399.2, z: 669.8, rot: Math.PI * 0.2 } },
        ];
        for (const pl of planters) {
          // 2 段のレンガ台座と円形のレンガ植栽枡
          pushCir(r838Brick, pl.x, G + 0.04, pl.z, pl.r + 0.9, 0.08);
          pushCir(r838Brick, pl.x, G + 0.11, pl.z, pl.r + 0.52, 0.14);
          pushCir(r838Brick, pl.x, G + 0.4, pl.z, pl.r, 0.58);
          pushCir(r838Soil, pl.x, G + 0.66, pl.z, pl.r - 0.16, 0.06);
          props.addTree({
            x: pl.x,
            z: pl.z,
            baseY: G + 0.66,
            height: pl.treeH,
            style: 'evergreen',
            lights: 92,
            seed: pl.seed,
            leafScale: 0.94,
            baseCover: false,
            contactShadow: 2.5,
          });
          // 円形の当たり判定（12 角形）
          const ring: { x: number; z: number }[] = [];
          for (let i = 0; i < 12; i++) {
            const ang = (i / 12) * Math.PI * 2;
            ring.push({ x: pl.x + Math.cos(ang) * (pl.r + 0.28), z: pl.z + Math.sin(ang) * (pl.r + 0.28) });
          }
          collision.addPolygon(ring, 'tower-approach-planter', true);
          // ベンチと当たり判定
          props.addBench(pl.bench.x, pl.bench.z, pl.bench.rot, G);
          collision.addBoxCenter(pl.bench.x, pl.bench.z, 1.5, 1.5, 'tower-approach-bench');
          for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2 + 0.3;
            ctx.addSparkle(pl.x + Math.cos(ang) * (pl.r - 0.1), G + 0.78, pl.z + Math.sin(ang) * (pl.r - 0.1));
          }
        }
        // 西アプローチのレンガ階段テラス（2 段・当たり判定なしの低い縁）
        {
          const bx = 318.4;
          const bz = 594.0;
          r838Brick.push({ x: bx, y: G + 0.09, z: bz, sx: 3.4, sy: 0.18, sz: 2.2, rotY: 0.28 });
          r838Brick.push({ x: bx - 0.55, y: G + 0.05, z: bz + 0.7, sx: 4.4, sy: 0.1, sz: 1.5, rotY: 0.28 });
          r838Cream.push({ x: bx + 0.62, y: G + 0.2, z: bz - 0.2, sx: 3.44, sy: 0.04, sz: 0.1, rotY: 0.28 });
          // 手すり（真鍮風の暗色メタル）
          for (const dx of [-1.5, 1.5]) {
            r838Dark.push({ x: bx + dx, y: G + 0.52, z: bz + 0.6, sx: 0.06, sy: 0.68, sz: 0.06 });
          }
          r838Dark.push({ x: bx, y: G + 0.88, z: bz + 0.6, sx: 3.1, sy: 0.055, sz: 0.055, rotY: 0.28 });
        }
      }

      // ---- 型ごとにインスタンスを確定（材質あたり 1 コール）----
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), granite, r838Granite, 'tower-r838-granite');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), darkMetal, r838Dark, 'tower-r838-metal');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), r838GlassMat, r838Glass, 'tower-r838-glass');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowWarm, r838Glow, 'tower-r838-glow');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5CreamTrim, r838Cream, 'tower-r838-cream');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.concrete, r838Concrete, 'tower-r838-concrete');
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), r838SoffitMat, r838Soffit, 'tower-r838-soffit');
      addInstances(scene, new THREE.PlaneGeometry(1, 1), mats.shop_lumi, r838Shop, 'tower-r838-shops');
      addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 24), mats.brick, r838Brick, 'tower-r838-brick');
      addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 24), r838SoilMat, r838Soil, 'tower-r838-soil');
      r838CanopyBatch.build(scene, r838CanopyMat, 'tower-r838-canopies');
    }
  }

  // 未使用の抑制
  void addSign;
  void addRibbon;
  void SAPPO_SQUARE;
}
