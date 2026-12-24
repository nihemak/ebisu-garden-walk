import * as THREE from 'three';
import type { WorldContext } from './context';
import { addBox, addInstances, addPlane, addRibbon, QuadBatch, type InstanceItem } from './helpers';
import {
  GARDEN_PRECINCT,
  GARDEN_Y,
  PLATANUS_HALF_W,
  TERRACE1_POLY,
  TERRACE2_POLY,
  WESTIN_POLY,
  type Vec2,
} from './layout';
import type { GardenProps } from './garden_common';
import { addGardenSign } from './garden_common';
import { addBlock, addChordBox, addFacadeBlock, addLitWindows, addPolygonColliders, addPrism, makeFacadeMat, markLowHide, polyCenter, sharedMat, sharedSnowMat } from './garden_util';
import { createRng } from './rng';

const G = GARDEN_Y;

/** Zone F5〜外周: テラス弐番館・ウェスティン・テラス壱番館・外周フェンス・背景の街並み */
export function buildGardenFinale(ctx: WorldContext, props: GardenProps): void {
  const { scene, collision, mats, tex } = ctx;
  const rng = createRng(7707);

  // ============================================================
  // 外周の当たり判定（北入口の開口 edge[last→0] を除く全辺）と目隠しの柵・生け垣
  // ============================================================
  {
    const pts = GARDEN_PRECINCT;
    const n = pts.length;
    // コライダー（最終辺は北入口の開口なので追加しない）
    for (let i = 0; i < n - 1; i++) {
      collision.addWall(pts[i].x, pts[i].z, pts[i + 1].x, pts[i + 1].z, 'garden-boundary');
    }
    // 柵・壁のインスタンス（区間ごとに特性を変える）
    const meshPanels: InstanceItem[] = [];
    const meshPosts: InstanceItem[] = [];
    const stoneBlocks: InstanceItem[] = [];
    const hedgeBlocks: InstanceItem[] = [];
    const capLights: InstanceItem[] = [];
    // 区間の種別: 0=線路側（鉄道フェンス）, 1=北側（くすのき通り沿い低い石壁+生け垣）, 2=東側（プラタナス通り沿い低い石壁+ボラード）
    const northStartIdx = pts.findIndex((p) => Math.abs(p.x - 539.7) < 0.2 && Math.abs(p.z - 391.9) < 0.3);
    const eastStartIdx = pts.findIndex((p) => Math.abs(p.x - 540.8) < 0.2 && Math.abs(p.z - 469.5) < 0.2);
    const southStartIdx = pts.findIndex((p) => Math.abs(p.x - 434.1) < 0.2 && Math.abs(p.z - 661.1) < 0.2);
    for (let i = 0; i < n - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.5) continue;
      const rot = -Math.atan2(dz, dx);
      const nx = -dz / len;
      const nz = dx / len;
      const segs = Math.max(1, Math.round(len / 3.2));
      const segLen = len / segs;
      // 区間種別の判定（外周は時計回り: 西→南→東→北の順に並んでいる）
      // pts: [0..5] 西（線路側）, [6..8] 南, [9..23] 東（プラタナス通り）, [24..30] 北（くすのき通り）
      let kind = 0;
      if (i >= southStartIdx && i < eastStartIdx) kind = 2;
      else if (i >= eastStartIdx && i < northStartIdx) kind = 2;
      else if (i >= northStartIdx) kind = 1;
      else if (i > 5 && i < southStartIdx) kind = 0;
      for (let k = 0; k < segs; k++) {
        const t = (k + 0.5) * segLen;
        const px = a.x + (dx / len) * t + nx * 0.18;
        const pz = a.z + (dz / len) * t + nz * 0.18;
        if (kind === 0) {
          // 線路側: ダークグリーンの鉄道フェンス（高さ 2.4m）+ 支柱
          meshPanels.push({ x: px, y: G + 1.3, z: pz, sx: segLen - 0.08, sy: 2.1, sz: 0.07, rotY: rot });
          meshPanels.push({ x: px, y: G + 0.25, z: pz, sx: segLen, sy: 0.5, sz: 0.2, rotY: rot });
        } else if (kind === 1) {
          // 北側: 低い石の擁壁 + 生け垣 + 小さな灯り
          stoneBlocks.push({ x: px, y: G + 0.42, z: pz, sx: segLen + 0.04, sy: 0.84, sz: 0.5, rotY: rot });
          hedgeBlocks.push({ x: px, y: G + 1.12, z: pz, sx: segLen * 0.9, sy: 0.62, sz: 0.55, rotY: rot });
          if (k % 2 === 0) capLights.push({ x: px, y: G + 1.5, z: pz, sx: 0.16, sy: 0.16, sz: 0.16 });
        } else {
          // 東側: プラタナス通り沿い。低い石の台 + 植え込み + ボラード
          stoneBlocks.push({ x: px, y: G + 0.36, z: pz, sx: segLen * 0.72, sy: 0.72, sz: 0.42, rotY: rot });
          if (k % 2 === 0) {
            hedgeBlocks.push({ x: px, y: G + 0.9, z: pz, sx: segLen * 0.62, sy: 0.5, sz: 0.5, rotY: rot });
            capLights.push({ x: px, y: G + 1.2, z: pz, sx: 0.14, sy: 0.14, sz: 0.14 });
          } else {
            meshPosts.push({ x: px, y: G + 0.7, z: pz, sx: 0.12, sy: 1.4, sz: 0.12, rotY: rot });
            capLights.push({ x: px, y: G + 1.45, z: pz, sx: 0.18, sy: 0.16, sz: 0.18 });
          }
        }
        // 継ぎ柱（3m ごと）
        if (k === 0) {
          meshPosts.push({ x: a.x, y: G + 1.35, z: a.z, sx: 0.12, sy: kind === 0 ? 2.7 : 1.5, sz: 0.12 });
        }
      }
      // 区間の終点の支柱
      if (i === n - 2) meshPosts.push({ x: b.x, y: G + 1.35, z: b.z, sx: 0.12, sy: kind === 0 ? 2.7 : 1.5, sz: 0.12 });
    }
    const fenceMat = new THREE.MeshStandardMaterial({ color: '#2f4a3c', roughness: 0.6, metalness: 0.4, emissive: '#15271e', emissiveIntensity: 0.5 });
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), fenceMat, meshPanels, 'garden-boundary-fence');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, meshPosts, 'garden-boundary-posts');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.stoneLight, stoneBlocks, 'garden-boundary-stone');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.foliageLit, hedgeBlocks, 'garden-boundary-hedge');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.glowSoft, capLights, 'garden-boundary-lights');
    // R8.29: 南〜東側境界の内側に連続する高めの生け垣とローズ石の植栽枡を追加（外周の緑の量を増やす）
    for (let i = southStartIdx; i < northStartIdx; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.5) continue;
      const nx = -dz / len;
      const nz = dx / len;
      const segs = Math.max(1, Math.round(len / 2.8));
      for (let k = 0; k < segs; k++) {
        const t0 = k / segs;
        const t1 = (k + 1) / segs;
        const off = -0.88;
        const ax = a.x + dx * t0 + nx * off;
        const az = a.z + dz * t0 + nz * off;
        const bx = a.x + dx * t1 + nx * off;
        const bz = a.z + dz * t1 + nz * off;
        props.addHedgeLine(ax, az, bx, bz, 0.78, 1.05, G - 0.02, false, true);
      }
    }
    // 北入口の両ポストに付く柵の端の石柱（skywalk 側で建てたポストと重なる場合は高さのみ調整）
    // 線路側の背景: 線路の架線柱と街明かり（フェンス越しに鉄道が見える）
    const trackLight: InstanceItem[] = [];
    for (let i = 0; i < pts.length - 8; i += 1) {
      const a = pts[i];
      const b = pts[i + 1];
      if (a.x > 330) break;
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const nseg = Math.max(1, Math.round(len / 18));
      for (let k = 0; k <= nseg; k++) {
        const t = k / nseg;
        const px = a.x + (b.x - a.x) * t - 7.0;
        const pz = a.z + (b.z - a.z) * t + 1.0;
        trackLight.push({ x: px, y: G + 2.2, z: pz, sx: 0.24, sy: 4.4, sz: 0.24 });
        ctx.addSparkle(px, G + 4.5, pz);
      }
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, trackLight, 'railway-boundary-posts');
  }

  // ============================================================
  // 恵比寿ガーデンテラス弐番館（OSM way 93182036。低層にシネマ・ショップ）
  // ============================================================
  {
    const side = makeFacadeMat(tex.terrace2Facade, { tint: '#ffe9dc' });
    addPrism(scene, { pts: TERRACE2_POLY, y0: G, y1: G + 44.5, side, top: mats.roofDark, uScale: 20, uvScale: [1.5, 1.15], name: 'terrace2-building' });
    addPolygonColliders(collision, TERRACE2_POLY, 'terrace2-building');
    // 屋上の塔屋・植栽・スカイライト
    addBlock(scene, { cx: 490, cz: 538, sx: 14, sz: 9, y0: G + 44.5, y1: G + 47.5, rotY: -Math.PI / 4, material: sharedMat('roofPlant', () => new THREE.MeshStandardMaterial({ color: '#8a7f6d', roughness: 0.85, emissive: '#3a3328', emissiveIntensity: 0.4 })), name: 'terrace2-rooftop' });
    addBox(scene, { material: mats.foliageLit, cx: 498, cz: 552, sx: 5, sy: 0.9, sz: 4, y0: G + 44.5, y1: G + 45.4, rotY: -Math.PI / 4, name: 'terrace2-roof-garden' });
    // 低層部（1〜2 階）: シネマとショップの明るいファサード。南面（シャトー広場向き）
    {
      const a = { x: 480.0, z: 569.2 };
      const b = { x: 505.0, z: 569.2 };
      const nx = 0;
      const nz = 1;
      const rotY = Math.atan2(nx, nz);
      // 大きなガラス戸（シネマ入口）と店先 2 軒
      addPlane(scene, mats.cinemaLobby, 5.6, 4.0, 492.5, G + 2.4, 569.35, rotY, 0, 'terrace2-cinema-lobby-glass');
      addPlane(scene, mats.shop_mimosa, 4.6, 3.8, 483.8, G + 2.3, 569.3, rotY, 0, 'terrace2-shop-s1');
      addPlane(scene, mats.shop_flower2, 4.6, 3.8, 501.2, G + 2.3, 569.3, rotY, 0, 'terrace2-shop-s2');
      addLitWindows(scene, { a: { x: 481.0, z: 569.35 }, b: { x: 504.0, z: 569.35 }, nx, nz, y: G + 7.25, height: 2.0, count: 8, material: mats.windowWarm, materials: [mats.windowWarm, mats.windowCool, mats.windowWarm2, mats.windowDim], margin: 1.3, offset: 0.02, aspect: 1.08, name: 'terrace2-2f-window' });
      // シネマのマーキー（庇）と電飾
      addBox(scene, { material: mats.metalDark, cx: 492.5, cz: 570.6, sx: 25.5, sy: 0.36, sz: 2.8, y0: G + 4.6, y1: G + 4.96, name: 'terrace2-marquee' });
      addBox(scene, { material: mats.glowWarm, cx: 492.5, cz: 570.8, sx: 24.5, sy: 0.06, sz: 0.2, y0: G + 4.52, y1: G + 4.58, name: 'terrace2-marquee-light' });
      for (let i = 0; i <= 26; i++) {
        const t = (i / 26 - 0.5) * 24.6;
        ctx.addGold(492.5 + t, G + 4.95, 571.96);
        if (i % 2 === 0) ctx.addSparkle(492.5 + t, G + 5.0, 571.96);
      }
      addGardenSign(ctx, 'cinema', 6.4, 1.5, 492.5, G + 5.95, 569.38, rotY);
    }
    // 東面（プラタナス通り向き）
    {
      const a = { x: 517.0, z: 535.0 };
      const b = { x: 517.0, z: 561.0 };
      const nx = 1;
      const nz = 0;
      const rotY = Math.atan2(nx, nz);
      addLitWindows(scene, { a, b, nx, nz, y: G + 2.5, height: 3.8, count: 3, material: mats.shop_lumi, margin: 1.0, offset: 0.12, aspect: 1.2, name: 'terrace2-east-shop' });
      addLitWindows(scene, { a, b, nx, nz, y: G + 7.2, height: 2.2, count: 8, material: mats.windowWarm, materials: [mats.windowWarm2, mats.windowCool, mats.windowWarm, mats.windowDim], margin: 1.2, offset: 0.1, aspect: 1.05, name: 'terrace2-east-window' });
      addBox(scene, { material: mats.metalDark, cx: 518.2, cz: 548.0, sx: 2.4, sy: 0.22, sz: 26.5, y0: G + 4.65, y1: G + 4.87, name: 'terrace2-east-canopy' });
      for (let i = 0; i <= 20; i++) {
        ctx.addGold(519.3, G + 4.82, 534.5 + i * 1.35);
      }
      addGardenSign(ctx, 'cinema', 5.2, 1.25, 517.28, G + 5.9, 548.0, rotY);
      void rotY;
    }
    // R8.19: シネマ入口のローズ石タイル・石のまぐさ・ポスター灯・ガラス扉の建具（当たり判定なし）
    {
      const roseStone = mats.b5RoseStone;
      const roseTile = mats.b5RoseTile;
      const cream = mats.b5CreamTrim;
      const metal = mats.metalDark;
      // 南面（z=568.8）のローズ石の付柱と帯
      for (const px of [480.0, 487.0, 497.2, 504.7]) {
        addBox(scene, { material: roseStone, cx: px, cz: 569.05, sx: 0.55, sz: 0.34, y0: G, y1: G + 4.28, name: 'terrace2-cinema-pilaster' });
        addBox(scene, { material: cream, cx: px, cz: 569.10, sx: 0.75, sz: 0.42, y0: G, y1: G + 0.4, name: 'terrace2-cinema-pilaster-base' });
        addBox(scene, { material: cream, cx: px, cz: 569.10, sx: 0.7, sz: 0.4, y0: G + 3.92, y1: G + 4.32, name: 'terrace2-cinema-pilaster-cap' });
      }
      addBox(scene, { material: roseStone, cx: 492.5, cz: 569.02, sx: 25.3, sz: 0.34, y0: G + 4.28, y1: G + 4.6, name: 'terrace2-cinema-lintel' });
      addBox(scene, { material: cream, cx: 492.5, cz: 569.08, sx: 25.7, sz: 0.42, y0: G + 4.6, y1: G + 4.74, name: 'terrace2-cinema-lintel-cap' });
      // 入口上のローズ石タイルのサイン板とクリーム石の縁
      addBox(scene, { material: roseTile, cx: 492.5, cz: 569.02, sx: 7.1, sz: 0.3, y0: G + 5.12, y1: G + 6.78, name: 'terrace2-cinema-sign-panel' });
      addBox(scene, { material: cream, cx: 492.5, cz: 569.12, sx: 7.4, sz: 0.36, y0: G + 5.12, y1: G + 5.26, name: 'terrace2-cinema-sign-panel-trim-bottom' });
      addBox(scene, { material: cream, cx: 492.5, cz: 569.12, sx: 7.4, sz: 0.36, y0: G + 6.64, y1: G + 6.8, name: 'terrace2-cinema-sign-panel-trim-top' });
      // ポスター用ライトボックス 2 台（柱間の壁面）
      for (const [px, mat] of [[488.35, mats.windowWarm], [495.95, mats.windowCool]] as [number, THREE.Material][]) {
        addBox(scene, { material: metal, cx: px, cz: 569.08, sx: 1.06, sz: 0.1, y0: G + 0.92, y1: G + 2.38, name: 'terrace2-cinema-poster-frame' });
        addPlane(scene, mat, 0.9, 1.3, px, G + 1.65, 569.16, 0, 0, 'terrace2-cinema-poster');
      }
      // ロビーのガラス扉の建具（縦枠・横桟・真鍮の取っ手）
      for (const px of [489.72, 491.57, 493.43, 495.28]) {
        addBox(scene, { material: metal, cx: px, cz: 569.42, sx: 0.1, sz: 0.14, y0: G + 0.4, y1: G + 4.4, name: 'terrace2-cinema-door-frame' });
      }
      addBox(scene, { material: metal, cx: 492.5, cz: 569.42, sx: 5.66, sz: 0.14, y0: G + 3.46, y1: G + 3.58, name: 'terrace2-cinema-door-transom' });
      addBox(scene, { material: metal, cx: 492.5, cz: 569.42, sx: 5.66, sz: 0.14, y0: G + 0.36, y1: G + 0.46, name: 'terrace2-cinema-door-bottom' });
      for (const px of [492.1, 492.9]) {
        addBox(scene, { material: mats.metalBrass, cx: px, cz: 569.5, sx: 0.05, sz: 0.08, y0: G + 1.55, y1: G + 2.3, name: 'terrace2-cinema-door-handle' });
      }
      // 東面（プラタナス通り向き、x=516.9）のローズ石の付柱・帯・台座
      for (const pz of [533.2, 540.6, 548.0, 555.4, 562.2]) {
        addBox(scene, { material: roseStone, cx: 517.03, cz: pz, sx: 0.3, sz: 0.52, y0: G, y1: G + 4.28, name: 'terrace2-east-pilaster' });
        addBox(scene, { material: cream, cx: 517.08, cz: pz, sx: 0.4, sz: 0.72, y0: G, y1: G + 0.4, name: 'terrace2-east-pilaster-base' });
        addBox(scene, { material: cream, cx: 517.08, cz: pz, sx: 0.38, sz: 0.68, y0: G + 3.92, y1: G + 4.32, name: 'terrace2-east-pilaster-cap' });
      }
      addBox(scene, { material: roseStone, cx: 517.02, cz: 548.0, sx: 0.3, sz: 31.6, y0: G + 4.28, y1: G + 4.6, name: 'terrace2-east-lintel' });
      addBox(scene, { material: cream, cx: 517.08, cz: 548.0, sx: 0.4, sz: 31.9, y0: G + 4.6, y1: G + 4.74, name: 'terrace2-east-lintel-cap' });
      addBox(scene, { material: roseTile, cx: 517.02, cz: 548.0, sx: 0.28, sz: 2.2, y0: G + 5.15, y1: G + 6.65, name: 'terrace2-east-sign-panel' });
      addBox(scene, { material: cream, cx: 517.06, cz: 548.0, sx: 0.34, sz: 2.44, y0: G + 5.02, y1: G + 5.15, name: 'terrace2-east-sign-panel-trim-bottom' });
      addBox(scene, { material: cream, cx: 517.06, cz: 548.0, sx: 0.34, sz: 2.44, y0: G + 6.65, y1: G + 6.78, name: 'terrace2-east-sign-panel-trim-top' });
    }
    // R8.29: テラス弐番館の東側に、ガラス・ヴォールトの屋根を持つ地下通路入口（階段）を追加
    {
      const cx = 522.5;
      const cz = 534.5;
      const widthX = 2.7;
      const lengthZ = 4.2;
      const springY = G + 0.74;
      const R = 1.62;
      const z0 = cz - lengthZ / 2 - 0.2;
      const z1 = cz + lengthZ / 2 + 0.2;
      // 花崗岩の側壁・笠・雪
      for (const side of [-1, 1]) {
        const wx = cx + side * (widthX / 2 + 0.12);
        addBox(scene, { material: mats.b5RoseStone, cx: wx, cz, sx: 0.24, sz: lengthZ + 0.36, y0: G, y1: G + 0.44, name: 'terrace2-underground-cheek' });
        addBox(scene, { material: mats.b5CreamTrim, cx: wx, cz, sx: 0.34, sz: lengthZ + 0.48, y0: G + 0.40, y1: G + 0.54, name: 'terrace2-underground-cheek-cap' });
        addBox(scene, { material: sharedSnowMat(), cx: wx, cz, sx: 0.28, sz: lengthZ + 0.4, y0: G + 0.53, y1: G + 0.6, name: 'terrace2-underground-cheek-snow' });
      }
      // 奥の壁と暗い通路開口
      addBox(scene, { material: mats.b5RoseStone, cx, cz: cz + lengthZ / 2 + 0.1, sx: widthX + 0.5, sz: 0.22, y0: G, y1: G + 0.96, name: 'terrace2-underground-back-wall' });
      addBox(scene, { material: mats.b5CreamTrim, cx, cz: cz + lengthZ / 2 + 0.1, sx: widthX + 0.58, sz: 0.3, y0: G + 0.92, y1: G + 1.04, name: 'terrace2-underground-back-cap' });
      addBox(scene, { material: mats.metalDark, cx, cz: cz + lengthZ / 2 + 0.02, sx: widthX - 0.28, sz: 0.08, y0: G + 0.14, y1: G + 2.18, name: 'terrace2-underground-mouth' });
      // 下り階段（北側から南側へ少しずつ下がる）
      for (let i = 0; i < 4; i++) {
        const topY = G + 0.30 - i * 0.06;
        const zc = cz - lengthZ / 2 + 0.55 + i * 0.84;
        addBox(scene, { material: mats.stoneLight, cx, cz: zc, sx: widthX - 0.26, sz: 0.78, y0: G, y1: topY, name: 'terrace2-underground-step' });
        addBox(scene, { material: mats.b5CreamTrim, cx, cz: zc - 0.36, sx: widthX - 0.3, sz: 0.06, y0: topY - 0.025, y1: topY + 0.012, name: 'terrace2-underground-step-nosing' });
      }
      // 支え柱 4 本とガラス・ヴォールト
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addBox(scene, { material: mats.b5TealSteel, cx: cx + sx * (widthX / 2 + 0.08), cz: cz + sz * (lengthZ / 2 - 0.12), sx: 0.1, sz: 0.1, y0: G + 0.54, y1: springY, name: 'terrace2-underground-post' });
        }
      }
      {
        const arcSeg = 12;
        const pos: number[] = [];
        const uvs: number[] = [];
        const idx: number[] = [];
        for (let iz = 0; iz < 2; iz++) {
          for (let i = 0; i <= arcSeg; i++) {
            const th = (Math.PI * i) / arcSeg;
            pos.push(cx + R * Math.cos(th), springY + R * Math.sin(th), iz === 0 ? z0 : z1);
            uvs.push(i / arcSeg, iz);
          }
        }
        for (let i = 0; i < arcSeg; i++) {
          const a = i;
          const b = i + 1;
          const c = arcSeg + 1 + i;
          const d = arcSeg + 1 + i + 1;
          idx.push(a, b, c, b, d, c);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(idx);
        geo.computeVertexNormals();
        const glass = new THREE.Mesh(geo, mats.glassRoof);
        glass.name = 'terrace2-underground-canopy-glass';
        scene.add(glass);
      }
      for (const rz of [z0, cz, z1]) {
        const rib = new THREE.Mesh(new THREE.TorusGeometry(R, 0.055, 6, 20, Math.PI), mats.b5TealSteel);
        rib.position.set(cx, springY, rz);
        rib.name = 'terrace2-underground-canopy-rib';
        scene.add(rib);
      }
      addChordBox(scene, { x: cx, y: springY + R, z: z0 - 0.05 }, { x: cx, y: springY + R, z: z1 + 0.05 }, 0.07, 0.09, mats.b5TealSteel, 'terrace2-underground-ridge');
      for (const side of [-1, 1]) {
        addChordBox(scene, { x: cx + side * R, y: springY, z: z0 - 0.05 }, { x: cx + side * R, y: springY, z: z1 + 0.05 }, 0.08, 0.1, mats.b5TealSteel, 'terrace2-underground-eave');
      }
      addBox(scene, { material: mats.glowWarm, cx, cz, sx: 0.34, sy: 0.05, sz: lengthZ - 0.2, y0: springY + R - 0.16, y1: springY + R - 0.11, name: 'terrace2-underground-light' });
      ctx.addSparkle(cx, springY + R - 0.08, cz);
      // 地下入口の当たり判定（既存の順路・プラタナス通りから離れている）
      collision.addBoxCenter(cx, cz, widthX + 0.55, lengthZ + 0.7, 'terrace2-underground-stair');
    }
    // ---- R8.40 (F-12): テラス弐番館の北側エントランス（ピンク石の角柱・折り畳み金属キャノピー・グリッド天井・レンガ花壇） ----
    {
      const zFace = 509.6;
      const bayX0 = 468.8;
      const bayX1 = 490.2;
      const bayCx = (bayX0 + bayX1) / 2;
      const bayW = bayX1 - bayX0;
      const granite = mats.b22PinkGranite;
      const cream = mats.b5CreamTrim;
      const dark = mats.metalDark;
      const t2Granite: InstanceItem[] = [];
      const t2Brick: InstanceItem[] = [];
      const t2Cream: InstanceItem[] = [];
      const t2Dark: InstanceItem[] = [];
      const t2Doors: InstanceItem[] = [];
      const t2Glow: InstanceItem[] = [];
      const t2Lamps: InstanceItem[] = [];
      const t2Hedge: InstanceItem[] = [];
      const t2Snow: InstanceItem[] = [];
      const metalDoor = sharedMat('terrace2NorthDoorMetal', () =>
        new THREE.MeshStandardMaterial({
          color: '#8d9295', roughness: 0.46, metalness: 0.5, emissive: '#2a2d2f', emissiveIntensity: 0.34, envMap: tex.nightEnv, envMapIntensity: 0.45,
        }),
      ) as THREE.Material;
      const canopyMat = sharedMat('terrace2NorthCanopy', () =>
        new THREE.MeshStandardMaterial({
          color: '#46474a', roughness: 0.42, metalness: 0.58, emissive: '#1f2022', emissiveIntensity: 0.36,
          side: THREE.DoubleSide, envMap: tex.nightEnv, envMapIntensity: 0.5,
        }),
      ) as THREE.Material;
      // 1. 花崗岩・レンガの壁と角柱
      t2Granite.push({ x: bayCx, y: G + 2.2, z: zFace - 0.14, sx: bayW, sy: 4.4, sz: 0.16 });
      for (const yy of [G + 1.45, G + 2.85]) t2Cream.push({ x: bayCx, y: yy, z: zFace - 0.16, sx: bayW, sy: 0.055, sz: 0.18 });
      for (const xJ of [474.0, 485.0]) t2Cream.push({ x: xJ, y: G + 2.2, z: zFace - 0.16, sx: 0.055, sy: 4.3, sz: 0.18 });
      // 両端のタン／レンガ調の付柱
      for (const xP of [bayX0 + 0.55, bayX1 - 0.55]) {
        t2Brick.push({ x: xP, y: G + 2.35, z: zFace - 0.36, sx: 0.86, sy: 4.7, sz: 0.5 });
        t2Cream.push({ x: xP, y: G + 0.15, z: zFace - 0.38, sx: 1.04, sy: 0.3, sz: 0.64 });
        t2Cream.push({ x: xP, y: G + 4.58, z: zFace - 0.38, sx: 1.04, sy: 0.24, sz: 0.64 });
      }
      // 入口を挟むピンク石の角柱 2 本（台座・柱頭付き・当たり判定付き）
      for (const xC of [474.7, 484.3]) {
        const zC = zFace - 0.62;
        t2Granite.push({ x: xC, y: G + 2.05, z: zC, sx: 0.78, sy: 4.1, sz: 0.78 });
        t2Cream.push({ x: xC, y: G + 0.17, z: zC, sx: 0.98, sy: 0.34, sz: 0.98 });
        t2Cream.push({ x: xC, y: G + 4.06, z: zC, sx: 0.96, sy: 0.24, sz: 0.96 });
        collision.addBoxCenter(xC, zC, 0.88, 0.88, 'terrace2-north-column');
      }
      // 2. 金属の両開き扉と枠・取っ手
      for (const sgn of [-1, 1]) {
        const dx = 479.5 + sgn * 0.72;
        t2Doors.push({ x: dx, y: G + 1.43, z: zFace - 0.24, sx: 1.42, sy: 2.7, sz: 0.08 });
        t2Dark.push({ x: dx + sgn * 0.44, y: G + 1.55, z: zFace - 0.19, sx: 0.06, sy: 1.05, sz: 0.1 });
        t2Dark.push({ x: dx, y: G + 0.28, z: zFace - 0.2, sx: 1.42, sy: 0.28, sz: 0.07 });
        t2Dark.push({ x: dx, y: G + 2.78, z: zFace - 0.2, sx: 1.44, sy: 0.1, sz: 0.13 });
      }
      t2Dark.push({ x: 479.5, y: G + 1.48, z: zFace - 0.2, sx: 0.07, sy: 2.86, sz: 0.13 });
      for (const xJ of [478.02, 480.98]) t2Dark.push({ x: xJ, y: G + 1.48, z: zFace - 0.2, sx: 0.09, sy: 2.9, sz: 0.14 });
      t2Dark.push({ x: 479.5, y: G + 2.98, z: zFace - 0.2, sx: 3.1, sy: 0.14, sz: 0.15 });
      t2Cream.push({ x: 479.5, y: G + 0.045, z: zFace - 0.3, sx: 3.1, sy: 0.09, sz: 1.1 });
      addGardenSign(ctx, 'terrace2Entrance', 3.4, 0.62, 479.5, G + 3.36, zFace - 0.28, Math.PI);
      // 3. 折り畳み金属キャノピー（壁面から北へ約3m 張り出すプリーツ状の屋根）
      {
        const xSt = [467.8, 471.5, 475.0, 478.1, 479.5, 480.9, 484.0, 487.5, 491.2];
        const outSt = [2.5, 3.25, 2.55, 3.5, 3.85, 3.5, 2.55, 3.25, 2.5];
        const ySt = [G + 4.16, G + 3.98, G + 4.2, G + 3.98, G + 3.92, G + 3.98, G + 4.2, G + 3.98, G + 4.16];
        const attachY = G + 4.38;
        const attachZ = zFace - 0.3;
        const qb = new QuadBatch();
        const topPt = (i: number): [number, number, number] => [xSt[i], ySt[i], zFace - outSt[i]];
        const botPt = (i: number): [number, number, number] => [xSt[i], ySt[i] - 0.16, zFace - outSt[i]];
        const attTop = (i: number): [number, number, number] => [xSt[i], attachY, attachZ];
        const attBot = (i: number): [number, number, number] => [xSt[i], attachY - 0.16, attachZ];
        for (let i = 0; i < xSt.length - 1; i++) {
          qb.quad(attTop(i), attTop(i + 1), topPt(i + 1), topPt(i));
          qb.quad(attBot(i), botPt(i), botPt(i + 1), attBot(i + 1));
          qb.quad(topPt(i), topPt(i + 1), botPt(i + 1), botPt(i));
          if (i === 0) qb.quad(attTop(0), topPt(0), botPt(0), attBot(0));
          if (i === xSt.length - 2) qb.quad(attTop(i + 1), attBot(i + 1), botPt(i + 1), topPt(i + 1));
        }
        qb.build(scene, canopyMat, 'terrace2-north-folded-canopy');
        // キャノピーの壁側の取付梁（暗色のフレーム）
        t2Dark.push({ x: bayCx, y: attachY - 0.05, z: attachZ, sx: bayW + 3.8, sy: 0.16, sz: 0.14 });
      }
      // 4. グリッド天井（薄暗い格子の梁と発光ライン・ダウンライト）
      {
        const gridY = G + 3.58;
        for (const out of [0.55, 1.15, 1.75, 2.35, 2.95]) {
          t2Dark.push({ x: bayCx, y: gridY + 0.05, z: zFace - out, sx: 15.6, sy: 0.08, sz: 0.06 });
        }
        for (let k = 0; k <= 11; k++) {
          const gx = 471.9 + k * 1.45;
          t2Dark.push({ x: gx, y: gridY + 0.05, z: zFace - 1.75, sx: 0.06, sy: 0.08, sz: 2.5 });
        }
        for (const out of [0.85, 2.05, 3.15]) {
          t2Glow.push({ x: bayCx, y: gridY - 0.02, z: zFace - out, sx: 8.6, sy: 0.045, sz: 0.1 });
        }
        for (let k = 0; k < 5; k++) {
          const lx = 473.2 + k * 3.1;
          ctx.addSparkle(lx, gridY - 0.05, zFace - 1.5);
          ctx.addSparkle(lx + 1.5, gridY - 0.05, zFace - 2.6);
        }
      }
      // 5. 壁面のブラケットランプと掲示板・案内板
      for (const lx of [472.6, 486.4]) {
        t2Dark.push({ x: lx, y: G + 3.02, z: zFace - 0.34, sx: 0.2, sy: 0.12, sz: 0.42 });
        t2Lamps.push({ x: lx, y: G + 2.94, z: zFace - 0.52, sx: 0.34, sy: 0.34, sz: 0.34 });
        ctx.addSparkle(lx, G + 2.94, zFace - 0.52);
      }
      for (const nx0 of [471.55, 487.45]) {
        t2Dark.push({ x: nx0, y: G + 1.9, z: zFace - 0.24, sx: 0.98, sy: 1.28, sz: 0.07 });
        t2Cream.push({ x: nx0, y: G + 1.9, z: zFace - 0.28, sx: 0.8, sy: 1.08, sz: 0.02 });
      }
      // 6. レンガ花壇（左右）＋低木・雪、西側のレンガ柱の球灯
      const planters = [
        { x0: 469.7, x1: 476.3, z: 506.95, depth: 1.05 },
        { x0: 482.7, x1: 487.5, z: 507.05, depth: 0.95 },
      ];
      for (const pl of planters) {
        const w = pl.x1 - pl.x0;
        const cx = (pl.x0 + pl.x1) / 2;
        t2Brick.push({ x: cx, y: G + 0.36, z: pl.z, sx: w, sy: 0.72, sz: pl.depth });
        t2Cream.push({ x: cx, y: G + 0.75, z: pl.z, sx: w + 0.1, sy: 0.08, sz: pl.depth + 0.1 });
        const n = Math.max(2, Math.round(w / 1.1));
        for (let k = 0; k < n; k++) {
          const hx = pl.x0 + (w * (k + 0.5)) / n;
          t2Hedge.push({ x: hx, y: G + 1.02, z: pl.z + ((k % 2) * 2 - 1) * 0.04, sx: 0.58, sy: 0.56, sz: 0.74, rotY: k * 0.7 });
          if (k % 2 === 0) ctx.addSparkle(hx, G + 1.34, pl.z);
        }
        const m = Math.max(2, Math.round(w / 1.5));
        for (let k = 0; k < m; k++) {
          const sx = pl.x0 + (w * (k + 0.5)) / m;
          t2Snow.push({ x: sx, y: G + 1.33, z: pl.z, sx: 0.62, sy: 0.09, sz: 0.7 });
        }
        collision.addBoxCenter(cx, pl.z, w + 0.1, pl.depth + 0.16, 'terrace2-north-planter');
      }
      // 西側のレンガ柱と球灯（写真のアプローチのアクセント）
      {
        const lx = 468.3;
        const lz = 505.4;
        t2Brick.push({ x: lx, y: G + 0.95, z: lz, sx: 0.66, sy: 1.9, sz: 0.66 });
        t2Cream.push({ x: lx, y: G + 1.93, z: lz, sx: 0.8, sy: 0.16, sz: 0.8 });
        t2Granite.push({ x: lx, y: G + 2.12, z: lz, sx: 0.28, sy: 0.24, sz: 0.28 });
        t2Lamps.push({ x: lx, y: G + 2.42, z: lz, sx: 0.46, sy: 0.46, sz: 0.46 });
        ctx.addSparkle(lx, G + 2.44, lz);
        collision.addBoxCenter(lx, lz, 0.78, 0.78, 'terrace2-north-lamp');
      }
      const boxGeo = new THREE.BoxGeometry(1, 1, 1);
      addInstances(scene, boxGeo, granite, t2Granite, 'terrace2-north-granite');
      addInstances(scene, boxGeo, mats.brick, t2Brick, 'terrace2-north-brick');
      addInstances(scene, boxGeo, cream, t2Cream, 'terrace2-north-cream');
      addInstances(scene, boxGeo, dark, t2Dark, 'terrace2-north-dark');
      addInstances(scene, boxGeo, metalDoor, t2Doors, 'terrace2-north-doors');
      addInstances(scene, boxGeo, mats.glowWarm, t2Glow, 'terrace2-north-glow');
      addInstances(scene, new THREE.SphereGeometry(0.5, 12, 10), mats.glowSoft, t2Lamps, 'terrace2-north-lamps');
      addInstances(scene, new THREE.IcosahedronGeometry(1, 1), mats.foliageLit, t2Hedge, 'terrace2-north-hedge');
      addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), t2Snow, 'terrace2-north-snow');
    }
    const tl = new THREE.PointLight('#ffe0b6', 480, 36, 1.42);
    tl.position.set(493.0, G + 4.9, 573.0);
    scene.add(tl);
    ctx.addPointLight(tl, 480, 335);
  }

  // ============================================================
  // ウェスティンホテル東京（OSM way 187289869。21 階・89.9m）
  // ============================================================
  {
    const side = makeFacadeMat(tex.hotelFacade, { tint: '#fff3e2' });
    addPrism(scene, { pts: WESTIN_POLY, y0: G, y1: G + 82.0, side, top: mats.roofDark, uScale: 22, uvScale: [1.8, 1.15], name: 'westin-hotel' });
    addPolygonColliders(collision, WESTIN_POLY, 'westin-hotel');
    // セットバックした上層部とクラウン
    addFacadeBlock(scene, { cx: 560.0, cz: 606.0, sx: 36, sz: 28, y0: G + 82.0, y1: G + 89.9, rotY: 0.32, material: side, uvScale: [1.4, 0.6], name: 'westin-hotel-upper' });
    // R8.20: ベージュ／グレーの段状クラウンへ（旧: 暗い金属の箱）
    addBlock(scene, { cx: 560.0, cz: 606.0, sx: 30, sz: 22, y0: G + 89.9, y1: G + 92.2, rotY: 0.32, material: mats.b5CreamTrim, name: 'westin-hotel-crown' });
    addBlock(scene, { cx: 560.0, cz: 606.0, sx: 22, sz: 16, y0: G + 92.2, y1: G + 94.7, rotY: 0.32, material: mats.b5CreamTrim, name: 'westin-hotel-crown-step' });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), mats.glowRed);
    beacon.position.set(560, G + 95.3, 606);
    beacon.name = 'tower-aviation-beacon';
    beacon.userData.noMerge = true;
    scene.add(beacon);
    ctx.addRed(560, G + 95.3, 606);
    // 西側（プラタナス通り向き）の明るいホテルエントランスとロビー窓
    {
      const a = { x: 523.6, z: 626.0 };
      const b = { x: 523.6, z: 652.0 };
      const nx = -1;
      const nz = 0;
      const rotY = Math.atan2(nx, nz);
      addLitWindows(scene, { a, b, nx, nz, y: G + 2.8, height: 4.0, count: 3, material: mats.glowSoft, margin: 1.4, offset: 0.14, aspect: 1.3, name: 'westin-lobby-glass' });
      addLitWindows(scene, { a, b, nx, nz, y: G + 7.4, height: 2.4, count: 4, material: mats.glowWarm, margin: 1.4, offset: 0.12, aspect: 1.1, name: 'westin-2f-window' });
      // エントランスのキャノピー（西側へ張り出す）
      addBox(scene, { material: mats.creamStone, cx: 521.0, cz: 639.0, sx: 4.4, sy: 0.4, sz: 17.0, y0: G + 5.2, y1: G + 5.6, name: 'westin-entrance-canopy' });
      addBox(scene, { material: mats.glowWarm, cx: 520.7, cz: 639.0, sx: 0.14, sy: 0.08, sz: 15.8, y0: G + 5.1, y1: G + 5.16, name: 'westin-canopy-light' });
      for (let i = 0; i <= 18; i++) {
        ctx.addGold(519.3, G + 5.5, 630.8 + i * 0.9);
        if (i % 3 === 0) ctx.addSparkle(519.2, G + 5.55, 630.8 + i * 0.9);
      }
      addGardenSign(ctx, 'hotel', 5.6, 1.4, 520.6, G + 6.6, 642.0, rotY);
      // 玄関ポーチの柱とランタン（歩道側に軽く置く。外周フェンスの外なのでコライダー不要）
      for (const z of [632.0, 646.0]) {
        addBox(scene, { material: mats.metalBrass, cx: 519.9, cz: z, sx: 0.22, sz: 0.22, y0: G, y1: G + 5.2, name: 'westin-portal-column' });
        addBox(scene, { material: mats.glowSoft, cx: 519.9, cz: z, sx: 0.4, sy: 0.4, sz: 0.4, y0: G + 5.65, y1: G + 6.05, name: 'westin-portal-lantern' });
        ctx.addSparkle(519.9, G + 5.85, z);
      }
      // 車寄せの植え込み
      for (const z of [622.0, 656.0]) {
        addBox(scene, { material: mats.stoneDark, cx: 520.5, cz: z, sx: 4.0, sy: 0.6, sz: 1.4, y0: G, y1: G + 0.6, name: 'westin-planter' });
        addBox(scene, { material: mats.foliageLit, cx: 520.5, cz: z, sx: 3.6, sy: 0.8, sz: 1.1, y0: G + 0.6, y1: G + 1.4, name: 'westin-planter-hedge' });
      }
    }
    // 北側（プラタナス通りのカーブに面する）の明るい低層窓
    addLitWindows(scene, { a: { x: 549.0, z: 592.0 }, b: { x: 568.0, z: 580.0 }, nx: -0.5, nz: -0.86, y: G + 3.0, height: 3.8, count: 3, material: mats.glowWarm, margin: 1.2, offset: 0.25, aspect: 1.25, name: 'westin-north-window' });
    const wl = new THREE.PointLight('#ffe4be', 460, 36, 1.42);
    wl.position.set(515.5, G + 4.8, 639.0);
    scene.add(wl);
    ctx.addPointLight(wl, 460, 320);
  }

  // ============================================================
  // 恵比寿ガーデンテラス壱番館（OSM way 220455217。32 階・107.97m）
  // ============================================================
  {
    const side = makeFacadeMat(tex.terraceFacade, { tint: '#fff2e4' });
    addPrism(scene, { pts: TERRACE1_POLY, y0: G, y1: G + 101.0, side, top: mats.roofDark, uScale: 22, uvScale: [1.4, 1.25], name: 'terrace1-building' });
    addPolygonColliders(collision, TERRACE1_POLY, 'terrace1-building');
    addFacadeBlock(scene, { cx: 500.0, cz: 681.0, sx: 32, sz: 30, y0: G + 101.0, y1: G + 107.97, rotY: 0.1, material: side, uvScale: [1.2, 0.5], name: 'terrace1-crown' });
    addBlock(scene, { cx: 500.0, cz: 681.0, sx: 24, sz: 20, y0: G + 107.97, y1: G + 110.4, rotY: 0.1, material: mats.metalDark, name: 'terrace1-crown-top' });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 6), mats.glowRed);
    beacon.position.set(500, G + 111.0, 681);
    beacon.name = 'tower-aviation-beacon';
    beacon.userData.noMerge = true;
    scene.add(beacon);
    ctx.addRed(500, G + 111.0, 681);
    // 低層部の店舗・エントランス（プラタナス通りに面する西側 x≈476, z 678..708）
    addLitWindows(scene, { a: { x: 476.0, z: 680.0 }, b: { x: 476.0, z: 707.0 }, nx: -1, nz: 0, y: G + 2.8, height: 3.6, count: 2, material: mats.glowWarm, margin: 1.6, offset: 0.18, aspect: 1.3, name: 'terrace1-shop-window' });
    addBox(scene, { material: mats.creamStone, cx: 474.4, cz: 694.0, sx: 3.0, sy: 0.3, sz: 11.0, y0: G + 4.8, y1: G + 5.1, name: 'terrace1-entrance-canopy' });
    addBox(scene, { material: mats.glowWarm, cx: 474.7, cz: 694.0, sx: 0.14, sy: 0.07, sz: 10.2, y0: G + 4.72, y1: G + 4.79, name: 'terrace1-canopy-light' });
    addGardenSign(ctx, 'towerLobby', 4.4, 1.1, 474.8, G + 6.2, 694.0, Math.atan2(-1, 0));
  }

  // ============================================================
  // R8.34 (F-04): ウェスティン／テラス壱／テラス弐の段状バルコニー・ルーバー・クラウン
  // 見える面に、石の縦柱・各階のバルコニー床・水平帯・ルーバー・段状のクラウンフィンを追加する。
  // すべて既存の建物外形の外側に重ねる装飾で、当たり判定は変更しない。
  // ============================================================
  {
    const westinTrim = sharedMat('towerWestinTrim', () =>
      new THREE.MeshStandardMaterial({ color: '#c9ad96', roughness: 0.62, metalness: 0.08, emissive: '#47382b', emissiveIntensity: 0.34 }),
    ) as THREE.Material;
    const silverTrim = sharedMat('towerSilverTrim', () =>
      new THREE.MeshStandardMaterial({
        color: '#cfd4d9',
        roughness: 0.5,
        metalness: 0.34,
        emissive: '#454d57',
        emissiveIntensity: 0.36,
        envMap: tex.nightEnv,
        envMapIntensity: 0.35,
      }),
    ) as THREE.Material;
    const westinItems: InstanceItem[] = [];
    const silverItems: InstanceItem[] = [];
    const louverItems: InstanceItem[] = [];
    type HFace = { len: number; tx: number; tz: number; nx: number; nz: number; rot: number; P: (t: number, out: number) => { x: number; z: number } };
    const mkFace = (ax: number, az: number, bx: number, bz: number, cx: number, cz: number): HFace => {
      const dx = bx - ax;
      const dz = bz - az;
      const len = Math.hypot(dx, dz) || 1e-6;
      const tx = dx / len;
      const tz = dz / len;
      let nx = -tz;
      let nz = tx;
      const mx = (ax + bx) / 2;
      const mz = (az + bz) / 2;
      if (nx * (mx - cx) + nz * (mz - cz) < 0) {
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
        P: (t: number, out: number): { x: number; z: number } => ({ x: ax + dx * t + nx * out, z: az + dz * t + nz * out }),
      };
    };
    const boxAtFace = (arr: InstanceItem[], f: HFace, t: number, out: number, y0: number, y1: number, sx: number, sz: number): void => {
      const p = f.P(t, out);
      arr.push({ x: p.x, y: (y0 + y1) / 2, z: p.z, sx, sy: y1 - y0, sz, rotY: f.rot });
    };

    // ---- ウェスティン（beige の縦柱＋各階のバルコニー床＋低層ルーバー＋段状クラウン） ----
    {
      const wcx = 563.7;
      const wcz = 607.4;
      const floorH = 82 / 27.6; // テクスチャの階数（24行×1.15）に合わせる
      const westinFaces: HFace[] = [
        mkFace(524.0, 651.4, 524.2, 624.6, wcx, wcz),
        mkFace(547.5, 606.9, 547.6, 596.8, wcx, wcz),
        mkFace(563.8, 592.1, 563.9, 581.9, wcx, wcz),
        mkFace(526.6, 664.4, 524.0, 651.4, wcx, wcz),
        mkFace(527.0, 624.4, 527.0, 613.2, wcx, wcz),
        mkFace(534.9, 606.8, 547.5, 606.9, wcx, wcz),
        mkFace(552.6, 592.0, 563.8, 592.1, wcx, wcz),
        mkFace(595.2, 576.3, 603.8, 576.3, wcx, wcz),
      ];
      for (const f of westinFaces) {
        const bays = Math.max(1, Math.round(f.len / 4.8));
        const pierW = 0.95;
        const ts: number[] = [];
        for (let i = 0; i <= bays; i++) {
          const t = 0.035 + (i / bays) * 0.93;
          ts.push(t);
          // 縦の石の柱（わずかに壁面から迫り出す）
          boxAtFace(westinItems, f, t, 0.3, G + 5.2, G + 83.4, pierW, 0.6);
        }
        // ベイごとに各階のバルコニー床を重ねる
        for (let b = 0; b < bays; b++) {
          const tc = (ts[b] + ts[b + 1]) / 2;
          const bayW = (ts[b + 1] - ts[b]) * f.len - pierW - 0.25;
          for (let k = 3; k <= 26; k++) {
            const y = G + k * floorH;
            boxAtFace(westinItems, f, tc, 0.42, y - 0.13, y + 0.13, bayW, 0.84);
          }
        }
        // 頂部の段状フィン（屋根の上へ伸びる）
        boxAtFace(westinItems, f, 0.035, 0.38, G + 78.5, G + 92.6, 1.7, 0.9);
        boxAtFace(westinItems, f, 0.965, 0.38, G + 78.5, G + 92.6, 1.7, 0.9);
        if (f.len > 14) boxAtFace(westinItems, f, 0.5, 0.38, G + 80.5, G + 90.6, 1.3, 0.8);
        // 低層の水平ルーバー（暗色の細い帯）
        if (f.len > 11) {
          for (let k = 0; k < 7; k++) {
            const y = G + 9.1 + k * 0.38;
            boxAtFace(louverItems, f, 0.5, 0.2, y, y + 0.13, f.len * 0.78, 0.34);
          }
        }
      }
      // セットバックした上層棟（36×28・rotY 0.32）の水平帯と四隅・中央のフィン
      const wRot = 0.32;
      const wbx = 560;
      const wbz = 606;
      const wLocal = (lx: number, lz: number): { x: number; z: number } => ({
        x: wbx + lx * Math.cos(wRot) + lz * Math.sin(wRot),
        z: wbz - lx * Math.sin(wRot) + lz * Math.cos(wRot),
      });
      for (const yy of [G + 85.0, G + 88.0]) {
        for (const [lx, lz, sx, sz] of [[0, -14.25, 36.6, 0.5], [0, 14.25, 36.6, 0.5], [-18.25, 0, 0.5, 28.5], [18.25, 0, 0.5, 28.5]] as [number, number, number, number][]) {
          const p = wLocal(lx, lz);
          westinItems.push({ x: p.x, y: yy, z: p.z, sx, sy: 0.42, sz, rotY: wRot });
        }
      }
      for (const [lx, lz] of [[-17.4, -13.4], [17.4, -13.4], [17.4, 13.4], [-17.4, 13.4]] as [number, number][]) {
        const p = wLocal(lx, lz);
        westinItems.push({ x: p.x, y: (G + 82.0 + G + 96.8) / 2, z: p.z, sx: 3.0, sy: 14.8, sz: 3.0, rotY: wRot });
      }
      for (const [lx, lz] of [[0, -14.3], [0, 14.3], [-18.3, 0], [18.3, 0]] as [number, number][]) {
        const p = wLocal(lx, lz);
        westinItems.push({ x: p.x, y: (G + 82.0 + G + 95.4) / 2, z: p.z, sx: 1.6, sy: 13.4, sz: 1.6, rotY: wRot });
      }
      // 既存の段状クラウン（30×22・22×16）を縁取るベージュの笠帯
      for (const [halfW, halfD, yy] of [[15.4, 11.4, G + 90.2], [11.4, 8.4, G + 92.45]] as [number, number, number][]) {
        for (const [lx, lz, sx, sz] of [[0, -halfD, halfW * 2 + 0.6, 0.5], [0, halfD, halfW * 2 + 0.6, 0.5], [-halfW, 0, 0.5, halfD * 2 + 0.6], [halfW, 0, 0.5, halfD * 2 + 0.6]] as [number, number, number, number][]) {
          const p = wLocal(lx, lz);
          westinItems.push({ x: p.x, y: yy, z: p.z, sx, sy: 0.45, sz, rotY: wRot });
        }
      }
    }

    // ---- テラス壱番館（シルバーの水平帯＋縦柱＋段状バルコニー＋段状クラウン） ----
    {
      const tcx = 502.1;
      const tcz = 686.3;
      const floorH = 101 / 37.5; // テクスチャの階数（30行×1.25）に合わせる
      const t1Faces: { f: HFace; balconyCols?: number[] }[] = [
        { f: mkFace(475.8, 709.1, 475.5, 676.8, tcx, tcz), balconyCols: [0.22, 0.78] },
        { f: mkFace(488.1, 676.7, 487.9, 646.9, tcx, tcz), balconyCols: [0.38] },
        { f: mkFace(500.8, 665.3, 500.9, 676.4, tcx, tcz) },
        { f: mkFace(500.1, 634.9, 511.5, 634.8, tcx, tcz) },
        { f: mkFace(511.7, 665.2, 500.8, 665.3, tcx, tcz) },
        { f: mkFace(500.9, 676.4, 520.2, 676.3, tcx, tcz) },
        { f: mkFace(475.5, 676.8, 488.1, 676.7, tcx, tcz) },
      ];
      for (const { f, balconyCols } of t1Faces) {
        // 各階のシルバーの水平帯
        const first = Math.ceil(13.0 / floorH);
        const last = Math.floor(97.5 / floorH);
        for (let k = first; k <= last; k++) {
          const y = G + k * floorH;
          boxAtFace(silverItems, f, 0.5, 0.18, y - 0.14, y + 0.14, f.len * 0.97, 0.36);
        }
        // 縦柱（屋根の上へ少し伸ばす）
        const bays = Math.max(1, Math.round(f.len / 5.5));
        for (let i = 0; i <= bays; i++) {
          const t = 0.02 + (i / bays) * 0.96;
          boxAtFace(silverItems, f, t, 0.28, G + 4.2, G + 101.4, 0.72, 0.56);
        }
        // 上部の機械階ルーバー
        if (f.len > 10) {
          for (let k = 0; k < 4; k++) {
            const y = G + 97.8 + k * 0.44;
            boxAtFace(louverItems, f, 0.5, 0.2, y, y + 0.15, f.len * 0.82, 0.36);
          }
        }
        // 段状バルコニー（床＋手すり）
        for (const t of balconyCols ?? []) {
          const bw = Math.min(3.0, f.len * 0.16);
          for (let k = 6; k <= 35; k++) {
            const y = G + k * floorH;
            boxAtFace(silverItems, f, t, 0.52, y - 0.13, y + 0.13, bw, 1.04);
            boxAtFace(silverItems, f, t, 0.98, y + 0.13, y + 0.8, bw, 0.09);
          }
        }
      }
      // クラウンの段状フィンと水平帯（既存の 32×30 と 24×20 の上層に重ねる）
      const cRot = 0.1;
      const cxb = 500;
      const czb = 681;
      const cLocal = (lx: number, lz: number): { x: number; z: number } => ({
        x: cxb + lx * Math.cos(cRot) + lz * Math.sin(cRot),
        z: czb - lx * Math.sin(cRot) + lz * Math.cos(cRot),
      });
      for (const [lx, lz] of [[-16.4, -15.4], [16.4, -15.4], [16.4, 15.4], [-16.4, 15.4]] as [number, number][]) {
        const p = cLocal(lx, lz);
        silverItems.push({ x: p.x, y: (G + 100.0 + G + 113.8) / 2, z: p.z, sx: 1.9, sy: 13.8, sz: 1.9, rotY: cRot });
      }
      for (const [lx, lz] of [[-12.5, -10.5], [12.5, -10.5], [12.5, 10.5], [-12.5, 10.5]] as [number, number][]) {
        const p = cLocal(lx, lz);
        silverItems.push({ x: p.x, y: (G + 105.0 + G + 112.4) / 2, z: p.z, sx: 1.1, sy: 7.4, sz: 1.1, rotY: cRot });
      }
      for (const [halfW, halfD, yy, th] of [[16.2, 15.2, G + 100.9, 0.55], [12.3, 10.3, G + 108.0, 0.45], [8.8, 7.2, G + 110.5, 0.4]] as [number, number, number, number][]) {
        for (const [lx, lz, sx, sz] of [[0, -halfD, halfW * 2 + 0.6, 0.45], [0, halfD, halfW * 2 + 0.6, 0.45], [-halfW, 0, 0.45, halfD * 2 + 0.6], [halfW, 0, 0.45, halfD * 2 + 0.6]] as [number, number, number, number][]) {
          const p = cLocal(lx, lz);
          silverItems.push({ x: p.x, y: yy, z: p.z, sx, sy: th, sz, rotY: cRot });
        }
      }
    }

    // ---- テラス弐番館（水平帯＋縦柱＋段状バルコニー＋スレート屋上の段状クラウン） ----
    {
      const tcx = 489.4;
      const tcz = 537.5;
      const floorH = 44.5 / 10.35; // テクスチャの階数（9行×1.15）に合わせる
      const t2Faces: { f: HFace; balconyCols?: number[] }[] = [
        { f: mkFace(505.3, 568.8, 479.4, 568.8, tcx, tcz), balconyCols: [0.24, 0.74] },
        { f: mkFace(516.9, 532.0, 516.9, 563.7, tcx, tcz), balconyCols: [0.26] },
        { f: mkFace(464.0, 509.6, 495.5, 509.6, tcx, tcz) },
        { f: mkFace(460.5, 547.1, 460.5, 512.8, tcx, tcz), balconyCols: [0.3] },
      ];
      for (const { f, balconyCols } of t2Faces) {
        for (let k = 2; k <= 10; k++) {
          const y = G + k * floorH;
          boxAtFace(silverItems, f, 0.5, 0.18, y - 0.14, y + 0.14, f.len * 0.96, 0.36);
        }
        const bays = Math.max(1, Math.round(f.len / 6.2));
        for (let i = 0; i <= bays; i++) {
          const t = 0.025 + (i / bays) * 0.95;
          boxAtFace(silverItems, f, t, 0.27, G + 4.5, G + 45.1, 0.75, 0.54);
        }
        for (const t of balconyCols ?? []) {
          const bw = Math.min(3.0, f.len * 0.16);
          for (let k = 2; k <= 10; k++) {
            const y = G + k * floorH;
            boxAtFace(silverItems, f, t, 0.48, y - 0.13, y + 0.13, bw, 0.96);
            boxAtFace(silverItems, f, t, 0.91, y + 0.13, y + 0.74, bw, 0.09);
          }
        }
        if (f.len > 15) {
          for (let k = 0; k < 4; k++) {
            const y = G + 39.8 + k * 0.42;
            boxAtFace(louverItems, f, 0.5, 0.2, y, y + 0.14, f.len * 0.78, 0.34);
          }
        }
      }
      // 屋上の塔屋（14×9・rotY -π/4）の上に段状クラウンと四隅のフィン
      const rRot = -Math.PI / 4;
      const rCx = 490;
      const rCz = 538;
      const rLocal = (lx: number, lz: number): { x: number; z: number } => ({
        x: rCx + lx * Math.cos(rRot) + lz * Math.sin(rRot),
        z: rCz - lx * Math.sin(rRot) + lz * Math.cos(rRot),
      });
      for (const [sx, sz, y0, y1] of [[11.5, 7.4, G + 47.5, G + 49.4], [8.6, 5.4, G + 49.4, G + 50.9], [5.6, 3.4, G + 50.9, G + 52.0]] as [number, number, number, number][]) {
        silverItems.push({ x: rCx, y: (y0 + y1) / 2, z: rCz, sx, sy: y1 - y0, sz, rotY: rRot });
      }
      for (const [lx, lz] of [[-6.7, -4.2], [6.7, -4.2], [6.7, 4.2], [-6.7, 4.2]] as [number, number][]) {
        const p = rLocal(lx, lz);
        silverItems.push({ x: p.x, y: (G + 44.6 + G + 51.2) / 2, z: p.z, sx: 0.85, sy: 6.6, sz: 0.85, rotY: rRot });
      }
    }

    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), westinTrim, westinItems, 'highrise-westin-trim');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), silverTrim, silverItems, 'highrise-silver-trim');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, louverItems, 'highrise-dark-louvers');
  }

  // ============================================================
  // R8.36 (X-01 / X-02): 西側の鉄道・赤レンガ高架・ツタの金網、南側の緑色高架歩道
  // 歩行範囲外（外周の向こう側）に置く背景・都市構造の装飾。当たり判定は追加しない。
  // ============================================================
  {
    const precinct = GARDEN_PRECINCT;
    const offsetPolyline = (points: { x: number; z: number }[], dist: number): { x: number; z: number }[] => {
      const n = points.length;
      const out: { x: number; z: number }[] = [];
      for (let i = 0; i < n; i++) {
        let nx = 0;
        let nz = 0;
        const addSeg = (a: { x: number; z: number }, b: { x: number; z: number }): void => {
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const l = Math.hypot(dx, dz) || 1;
          nx += -dz / l;
          nz += dx / l;
        };
        if (i > 0) addSeg(points[i - 1], points[i]);
        if (i < n - 1) addSeg(points[i], points[i + 1]);
        const l = Math.hypot(nx, nz) || 1;
        out.push({ x: points[i].x + (nx / l) * dist, z: points[i].z + (nz / l) * dist });
      }
      return out;
    };
    const sampleAlong = (line: { x: number; z: number }[], spacing: number): { x: number; z: number; rot: number }[] => {
      const res: { x: number; z: number; rot: number }[] = [];
      for (let i = 0; i < line.length - 1; i++) {
        const a = line[i];
        const b = line[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1e-6;
        const rot = -Math.atan2(dz, dx);
        const n = Math.max(1, Math.round(len / spacing));
        for (let k = 0; k < n; k++) {
          const t = k / n;
          res.push({ x: a.x + dx * t, z: a.z + dz * t, rot });
        }
      }
      return res;
    };
    type P2 = { x: number; z: number };

    const railwayMeshMat = sharedMat('railwayVineMesh', () =>
      new THREE.MeshStandardMaterial({ color: '#2f4a3c', roughness: 0.75, metalness: 0.25, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide }),
    ) as THREE.Material;
    const railwayArchDark = sharedMat('railwayArchDark', () =>
      new THREE.MeshStandardMaterial({ color: '#1b1512', roughness: 0.95, metalness: 0.05, emissive: '#100b08', emissiveIntensity: 0.3, side: THREE.DoubleSide }),
    ) as THREE.Material;
    const railwayEmbankment = sharedMat('railwayEmbankment', () =>
      new THREE.MeshStandardMaterial({ color: '#243b2b', roughness: 0.96, metalness: 0.02, emissive: '#132018', emissiveIntensity: 0.25, side: THREE.DoubleSide }),
    ) as THREE.Material;
    const viaductTex = tex.brickWall.clone();
    viaductTex.wrapS = THREE.RepeatWrapping;
    viaductTex.wrapT = THREE.RepeatWrapping;
    viaductTex.repeat.set(24, 5);
    viaductTex.needsUpdate = true;
    const viaductBrick = sharedMat('railwayViaductBrick', () =>
      new THREE.MeshStandardMaterial({ map: viaductTex, color: '#f0c8b2', roughness: 0.9, metalness: 0.02, emissive: '#3c1f14', emissiveIntensity: 0.38 }),
    ) as THREE.Material;

    // ---- X-01: 西側の鉄道・赤レンガのアーチ高架・ツタの金網・ガラスオフィス ----
    {
      const westPts = precinct.slice(0, 6);
      const p0 = westPts[0];
      const p5 = westPts[5];
      const northDir = { x: westPts[0].x - westPts[1].x, z: westPts[0].z - westPts[1].z };
      const nN = Math.hypot(northDir.x, northDir.z);
      const southDir = { x: westPts[5].x - westPts[4].x, z: westPts[5].z - westPts[4].z };
      const nS = Math.hypot(southDir.x, southDir.z);
      const trackPts: P2[] = [
        { x: p0.x + (northDir.x / nN) * 26, z: p0.z + (northDir.z / nN) * 26 },
        ...westPts.map((p) => ({ x: p.x, z: p.z })),
        { x: p5.x + (southDir.x / nS) * 26, z: p5.z + (southDir.z / nS) * 26 },
      ];

      // 1. 境界内側の木立に沿う、ツタの生い茂る金網フェンス（既存の柵の外側に重ねる）
      const fenceLine = offsetPolyline(westPts, 1.15);
      {
        const pos: number[] = [];
        const uv: number[] = [];
        const idx: number[] = [];
        let acc = 0;
        for (let i = 0; i < fenceLine.length; i++) {
          if (i > 0) acc += Math.hypot(fenceLine[i].x - fenceLine[i - 1].x, fenceLine[i].z - fenceLine[i - 1].z);
          pos.push(fenceLine[i].x, G - 0.45, fenceLine[i].z, fenceLine[i].x, G + 3.35, fenceLine[i].z);
          uv.push(acc / 1.2, 0, acc / 1.2, 3.8);
          if (i < fenceLine.length - 1) {
            const a = i * 2;
            idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeVertexNormals();
        const mesh = new THREE.Mesh(g, railwayMeshMat);
        mesh.name = 'railway-vine-chainlink';
        scene.add(mesh);

        const fenceItems: InstanceItem[] = [];
        for (let i = 0; i < fenceLine.length - 1; i++) {
          const a = fenceLine[i];
          const b = fenceLine[i + 1];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const len = Math.hypot(dx, dz) || 1e-6;
          const rot = -Math.atan2(dz, dx);
          const nx = (a.x + b.x) / 2;
          const nz = (a.z + b.z) / 2;
          fenceItems.push({ x: nx, y: G + 3.4, z: nz, sx: len + 0.1, sy: 0.1, sz: 0.09, rotY: rot });
          fenceItems.push({ x: nx, y: G + 1.9, z: nz, sx: len + 0.05, sy: 0.07, sz: 0.07, rotY: rot });
          const nPost = Math.max(1, Math.round(len / 3.2));
          for (let k = 0; k <= nPost; k++) {
            const t = k / nPost;
            fenceItems.push({ x: a.x + dx * t, y: G + 1.45, z: a.z + dz * t, sx: 0.1, sy: 3.9, sz: 0.12, rotY: rot });
          }
        }
        addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, fenceItems, 'railway-fence-frame');
      }

      // 2. 植栽の法面・擁壁・地面（外周の虚空を埋める）
      addRibbon(scene, { material: railwayEmbankment, points: offsetPolyline(trackPts, 2.7), halfW: 1.8, y: () => G - 0.42, vScale: 2, uvAcross: 2, name: 'railway-embankment' });
      {
        const wallLine = offsetPolyline(trackPts, 4.9);
        const pos: number[] = [];
        const uv: number[] = [];
        const idx: number[] = [];
        let acc = 0;
        for (let i = 0; i < wallLine.length; i++) {
          if (i > 0) acc += Math.hypot(wallLine[i].x - wallLine[i - 1].x, wallLine[i].z - wallLine[i - 1].z);
          pos.push(wallLine[i].x, G - 2.65, wallLine[i].z, wallLine[i].x, G - 0.35, wallLine[i].z);
          uv.push(acc / 4, 0, acc / 4, 0.6);
          if (i < wallLine.length - 1) {
            const a = i * 2;
            idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
          }
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        g.setIndex(idx);
        g.computeVertexNormals();
        const wall = new THREE.Mesh(g, mats.concrete);
        wall.name = 'railway-retaining-wall';
        scene.add(wall);
      }
      addRibbon(scene, { material: mats.asphalt, points: offsetPolyline(trackPts, 32), halfW: 27.5, y: () => G - 2.55, vScale: 6, uvAcross: 8, name: 'railway-ground' });

      // 3. 複線の線路（バラスト・枕木・レール）と架線柱
      addRibbon(scene, { material: mats.stoneDark, points: offsetPolyline(trackPts, 8.4), halfW: 4.1, y: () => G - 2.2, vScale: 3, uvAcross: 4, name: 'railway-ballast' });
      {
        const sleepers: InstanceItem[] = [];
        for (const centerOff of [6.6, 10.2]) {
          const line = offsetPolyline(trackPts, centerOff);
          for (const s of sampleAlong(line, 0.95)) {
            sleepers.push({ x: s.x, y: G - 2.06, z: s.z, sx: 0.22, sy: 0.12, sz: 2.4, rotY: s.rot });
          }
        }
        addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.concrete, sleepers, 'railway-sleepers');
      }
      {
        const railItems: InstanceItem[] = [];
        for (const off of [6.05, 7.15, 9.65, 10.75]) {
          const line = offsetPolyline(trackPts, off);
          for (let i = 0; i < line.length - 1; i++) {
            const a = line[i];
            const b = line[i + 1];
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const len = Math.hypot(dx, dz) || 1e-6;
            railItems.push({ x: (a.x + b.x) / 2, y: G - 1.9, z: (a.z + b.z) / 2, sx: len + 0.05, sy: 0.16, sz: 0.08, rotY: -Math.atan2(dz, dx) });
          }
        }
        addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalLight, railItems, 'railway-rails');
      }
      {
        const catItems: InstanceItem[] = [];
        // 架線柱と腕金
        const postLine = offsetPolyline(trackPts, 13.6);
        for (const s of sampleAlong(postLine, 24)) {
          catItems.push({ x: s.x, y: G + 0.8, z: s.z, sx: 0.24, sy: 6.6, sz: 0.24, rotY: s.rot });
        }
        const a0 = offsetPolyline(trackPts, 13.6);
        const a1 = offsetPolyline(trackPts, 5.2);
        for (let i = 0; i < a0.length - 1; i++) {
          const mx = (a0[i].x + a1[i].x) / 2;
          const mz = (a0[i].z + a1[i].z) / 2;
          const dx = a0[i].x - a1[i].x;
          const dz = a0[i].z - a1[i].z;
          const len = Math.hypot(dx, dz) || 1e-6;
          // 腕金は線路と直交する向き
          const tx = a0[i + 1].x - a0[i].x;
          const tz = a0[i + 1].z - a0[i].z;
          const rot = -Math.atan2(tz, tx);
          catItems.push({ x: mx, y: G + 3.0, z: mz, sx: 0.16, sy: 0.18, sz: len, rotY: rot });
        }
        // 架線（2線）
        for (const off of [6.6, 10.2]) {
          const line = offsetPolyline(trackPts, off);
          for (let i = 0; i < line.length - 1; i++) {
            const a = line[i];
            const b = line[i + 1];
            const dx = b.x - a.x;
            const dz = b.z - a.z;
            const len = Math.hypot(dx, dz) || 1e-6;
            catItems.push({ x: (a.x + b.x) / 2, y: G + 2.55, z: (a.z + b.z) / 2, sx: len + 0.1, sy: 0.035, sz: 0.035, rotY: -Math.atan2(dz, dx) });
          }
        }
        addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalDark, catItems, 'railway-catenary');
        // 赤い信号灯（光の粒）
        const sig1 = offsetPolyline(trackPts, 5.8);
        ctx.addRed(sig1[3].x, G + 0.9, sig1[3].z);
        ctx.addRed(sig1[4].x, G + 0.9, sig1[4].z);
      }

      // 4. 赤レンガのアーチ高架（歩行範囲の西の向こう側）とガラスオフィス
      const cdx = p5.x - p0.x;
      const cdz = p5.z - p0.z;
      const cLen = Math.hypot(cdx, cdz);
      const ctx2 = cdx / cLen;
      const ctz = cdz / cLen;
      const cnx = -ctz;
      const cnz = ctx2;
      const cRot = -Math.atan2(ctz, ctx2);
      const chordAt = (s: number, out: number): P2 => ({ x: p0.x + ctx2 * s + cnx * out, z: p0.z + ctz * s + cnz * out });
      const viaductS0 = 34;
      const viaductS1 = 124;
      const viaductLen = viaductS1 - viaductS0;
      const viaductSC = (viaductS0 + viaductS1) / 2;
      const viaductFront = 24.0;
      const viaductBase = G - 2.6;
      const viaductTop = G + 7.2;
      {
        const c = chordAt(viaductSC, viaductFront + 3.5);
        addBox(scene, { material: viaductBrick, cx: c.x, cz: c.z, sx: viaductLen, sz: 7.0, y0: viaductBase, y1: viaductTop, rotY: cRot, name: 'railway-brick-viaduct' });
        addBox(scene, { material: mats.creamStone, cx: c.x, cz: c.z, sx: viaductLen + 0.9, sz: 7.8, y0: viaductTop, y1: viaductTop + 0.55, rotY: cRot, name: 'railway-viaduct-cornice' });

        // アーチの暗い開口（7つ）と石のアーチリング
        const archN = 7;
        const archGap = viaductLen / archN;
        const archCenters: number[] = [];
        for (let i = 0; i < archN; i++) archCenters.push(viaductS0 + (i + 0.5) * archGap);
        const archShape = new THREE.Shape();
        archShape.moveTo(-3.6, 0);
        archShape.lineTo(3.6, 0);
        archShape.lineTo(3.6, 4.8);
        archShape.absarc(0, 4.8, 3.6, 0, Math.PI, false);
        archShape.lineTo(-3.6, 0);
        const archGeo = new THREE.ShapeGeometry(archShape, 20);
        const eDir = { x: -cnx, z: -cnz }; // ガーデン側（東）を向く
        const faceRot = Math.atan2(eDir.x, eDir.z);
        const openingItems: InstanceItem[] = [];
        const ringItems: InstanceItem[] = [];
        for (const sc of archCenters) {
          const pt = chordAt(sc, viaductFront - 0.06);
          openingItems.push({ x: pt.x, y: viaductBase, z: pt.z, rotY: faceRot });
          const rp = chordAt(sc, viaductFront - 0.16);
          ringItems.push({ x: rp.x, y: viaductBase + 4.8, z: rp.z, rotY: faceRot });
        }
        addInstances(scene, archGeo, railwayArchDark, openingItems, 'railway-arch-openings');
        addInstances(scene, new THREE.TorusGeometry(3.6, 0.5, 6, 20, Math.PI), mats.creamStone, ringItems, 'railway-arch-rings');

        // レンガの付柱（8本）とパラペット（前後）
        const brickItems: InstanceItem[] = [];
        for (let i = 0; i <= archN; i++) {
          const sc = viaductS0 + i * archGap;
          const pt = chordAt(sc, viaductFront - 0.35);
          brickItems.push({ x: pt.x, y: (viaductBase + viaductTop) / 2, z: pt.z, sx: 2.2, sy: viaductTop - viaductBase, sz: 0.8, rotY: cRot });
        }
        for (const out of [viaductFront + 0.25, viaductFront + 6.75]) {
          const pt = chordAt(viaductSC, out);
          brickItems.push({ x: pt.x, y: viaductTop + 1.0, z: pt.z, sx: viaductLen + 0.4, sy: 0.7, sz: 0.45, rotY: cRot });
        }
        addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.brick, brickItems, 'railway-brick-trim');
      }

      // 5. ガラスオフィス（高架の背後にそびえるガラス張りの大オフィス）と青緑のトラス回廊
      {
        const officeS0 = 44;
        const officeS1 = 100;
        const officeLen = officeS1 - officeS0;
        const officeSC = (officeS0 + officeS1) / 2;
        const officeFront = 35.6;
        const officeDepth = 16.0;
        const oc = chordAt(officeSC, officeFront + officeDepth / 2);
        const officeMat = makeFacadeMat(tex.glassFacade, { tint: '#e3f2ec' });
        addFacadeBlock(scene, {
          cx: oc.x,
          cz: oc.z,
          sx: officeLen,
          sz: officeDepth,
          y0: G - 2.6,
          y1: G + 31.0,
          rotY: cRot,
          material: officeMat,
          uvScale: [2.0, 1.5],
          name: 'railway-glass-office',
        });
        // オフィスの窓を縁取る金属の水平帯と縦柱
        const trimItems: InstanceItem[] = [];
        for (const yy of [G + 2.0, G + 6.0, G + 10.0, G + 14.0, G + 18.0, G + 22.0, G + 26.0, G + 29.6]) {
          const pt = chordAt(officeSC, officeFront - 0.22);
          trimItems.push({ x: pt.x, y: yy, z: pt.z, sx: officeLen + 0.6, sy: 0.28, sz: 0.36, rotY: cRot });
        }
        for (let i = 0; i <= 8; i++) {
          const sc = officeS0 + 0.4 + (i / 8) * (officeLen - 0.8);
          const pt = chordAt(sc, officeFront - 0.28);
          trimItems.push({ x: pt.x, y: (G + 0.4 + G + 30.6) / 2, z: pt.z, sx: 0.6, sy: 30.2, sz: 0.5, rotY: cRot });
        }
        addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.metalLight, trimItems, 'railway-office-trim');

        // 青緑の鉄骨トラス回廊（高架の背後の窓際に張り出す）
        const trussOut = 33.2;
        const trussS0 = 48;
        const trussS1 = 96;
        const trussLen = trussS1 - trussS0;
        const trussSC = (trussS0 + trussS1) / 2;
        const trussItems: InstanceItem[] = [];
        for (const yy of [G + 8.9, G + 11.7]) {
          const pt = chordAt(trussSC, trussOut);
          trussItems.push({ x: pt.x, y: yy, z: pt.z, sx: trussLen, sy: 0.26, sz: 0.26, rotY: cRot });
        }
        const trussBays = 7;
        for (let i = 0; i <= trussBays; i++) {
          const sc = trussS0 + (i / trussBays) * trussLen;
          const pt = chordAt(sc, trussOut);
          trussItems.push({ x: pt.x, y: G + 10.3, z: pt.z, sx: 0.22, sy: 2.8, sz: 0.22, rotY: cRot });
        }
        const bayLen = trussLen / trussBays;
        const diagAng = Math.atan2(2.8, bayLen);
        const diagLen = Math.hypot(2.8, bayLen);
        for (let i = 0; i < trussBays; i++) {
          const sc = trussS0 + (i + 0.5) * bayLen;
          const pt = chordAt(sc, trussOut);
          trussItems.push({ x: pt.x, y: G + 10.3, z: pt.z, sx: diagLen, sy: 0.16, sz: 0.16, rotY: cRot, rz: i % 2 === 0 ? diagAng : -diagAng });
        }
        addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5TealSteel, trussItems, 'railway-office-truss');
        const tg = chordAt(trussSC, trussOut + 0.4);
        addBox(scene, { material: mats.glassRoof, cx: tg.x, cz: tg.z, sx: trussLen - 2.0, sz: 4.6, y0: G + 8.62, y1: G + 8.76, rotY: cRot, name: 'railway-office-truss-glass' });
      }

      // 6. ツタ・低木の塊（金網・高架の上・法面）
      {
        const ivy: InstanceItem[] = [];
        for (const s of sampleAlong(fenceLine, 2.7)) {
          const sx = rng.range(0.85, 1.45);
          ivy.push({ x: s.x + rng.range(-0.25, 0.35), y: G + rng.range(1.25, 3.0), z: s.z + rng.range(-0.25, 0.35), sx, sy: rng.range(0.65, 1.1), sz: rng.range(0.7, 1.05), rotY: rng.range(0, Math.PI) });
        }
        for (const s of sampleAlong(offsetPolyline(trackPts, 2.6), 3.4)) {
          ivy.push({ x: s.x, y: G - 0.15, z: s.z, sx: rng.range(1.0, 1.7), sy: rng.range(0.55, 0.95), sz: rng.range(0.9, 1.4), rotY: rng.range(0, Math.PI) });
        }
        for (const sc of [40, 50, 61, 73, 84, 96, 108, 119]) {
          const out = rng.range(24.4, 30.4);
          const pt = chordAt(sc, out);
          ivy.push({ x: pt.x, y: G + 8.25, z: pt.z, sx: rng.range(1.3, 2.2), sy: rng.range(0.6, 1.0), sz: rng.range(1.1, 1.8), rotY: rng.range(0, Math.PI) });
        }
        addInstances(scene, new THREE.IcosahedronGeometry(1, 1), mats.foliageLit, ivy, 'railway-ivy');
      }
    }

    // ---- X-02: 南側の緑色の鉄骨手すりとガラス／アクリルパネルの高架歩道（昇開デッキ） ----
    {
      const southPts = precinct.slice(5, 13).map((p) => ({ x: p.x, z: p.z }));
      const deckLine = offsetPolyline(southPts, 5.2);
      const roadLine = offsetPolyline(southPts, 12.0);
      // デッキ下の道路（虚空を埋め、歩道が道路の上に架かるように見せる）
      addRibbon(scene, { material: mats.asphalt, points: roadLine, halfW: 10.0, y: () => G - 1.3, vScale: 6, uvAcross: 8, name: 'south-road-surface' });
      // 歩道デッキの床（レンガ舗装）
      addRibbon(scene, { material: mats.brickPaving, points: deckLine, halfW: 1.6, y: () => G + 0.35, vScale: 2.2, uvAcross: 1.6, name: 'south-deck-floor' });

      const frameItems: InstanceItem[] = [];
      const archItems: InstanceItem[] = [];
      const panelItems: InstanceItem[] = [];
      const panelShape = new THREE.Shape();
      panelShape.moveTo(-1, 0);
      panelShape.lineTo(1, 0);
      panelShape.lineTo(1, 0.85);
      panelShape.absarc(0, 0.85, 1, 0, Math.PI, false);
      panelShape.lineTo(-1, 0);
      const panelGeo = new THREE.ShapeGeometry(panelShape, 12);

      for (let i = 0; i < deckLine.length - 1; i++) {
        const a = deckLine[i];
        const b = deckLine[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz) || 1e-6;
        const tx = dx / len;
        const tz = dz / len;
        const rot = -Math.atan2(tz, tx);
        const nX = -tz;
        const nZ = tx; // 外側（道路側）の法線
        const at = (t: number, lateral: number): P2 => ({ x: a.x + dx * t + nX * lateral, z: a.z + dz * t + nZ * lateral });
        const mx = (a.x + b.x) / 2;
        const mz = (a.z + b.z) / 2;
        // 床の縁梁・腰壁・手すり（両側）
        for (const side of [-1, 1]) {
          const lx = mx + nX * side * 1.55;
          const lz = mz + nZ * side * 1.55;
          frameItems.push({ x: lx, y: (G + 0.08 + G + 0.35) / 2, z: lz, sx: len, sy: 0.27, sz: 0.16, rotY: rot });
          frameItems.push({ x: lx, y: (G + 0.35 + G + 1.02) / 2, z: lz, sx: len, sy: 0.67, sz: 0.11, rotY: rot });
          frameItems.push({ x: lx, y: G + 1.075, z: lz, sx: len + 0.06, sy: 0.11, sz: 0.2, rotY: rot });
        }
        // 緑の鉄骨アーチとアクリルパネル（両側）
        const nB = Math.max(1, Math.round(len / 2.25));
        const bayW = len / nB;
        const k = bayW * 0.47;
        for (const side of [-1, 1]) {
          for (let j = 0; j < nB; j++) {
            const t = (j + 0.5) / nB;
            const c = at(t, side * 1.56);
            archItems.push({ x: c.x, y: G + 1.12 + 0.85 * k, z: c.z, sx: k, sy: k, sz: 1, rotY: rot });
            panelItems.push({ x: c.x, y: G + 1.12, z: c.z, sx: k, sy: k, sz: 1, rotY: rot });
          }
          for (let j = 0; j <= nB; j++) {
            const c = at(j / nB, side * 1.56);
            frameItems.push({ x: c.x, y: G + 1.12 + (0.85 * k) / 2, z: c.z, sx: 0.085, sy: 0.85 * k, sz: 0.085, rotY: rot });
          }
        }
        // 道路へ立つ支柱とデッキ下の横梁
        const nCol = Math.max(1, Math.round(len / 7.5));
        for (let j = 0; j <= nCol; j++) {
          const t = j / nCol;
          for (const side of [-1, 1]) {
            const c = at(t, side * 1.25);
            frameItems.push({ x: c.x, y: (G - 1.3 + G + 0.08) / 2, z: c.z, sx: 0.2, sy: G + 0.08 - (G - 1.3), sz: 0.2, rotY: rot });
          }
        }
        const nBeam = Math.max(1, Math.round(len / 4.5));
        for (let j = 0; j <= nBeam; j++) {
          const c = at(j / nBeam, 0);
          frameItems.push({ x: c.x, y: G + 0.05, z: c.z, sx: 0.16, sy: 0.14, sz: 3.3, rotY: rot });
        }
      }
      addInstances(scene, new THREE.BoxGeometry(1, 1, 1), mats.b5TealSteel, frameItems, 'south-deck-green-frame');
      addInstances(scene, new THREE.TorusGeometry(1, 0.06, 5, 12, Math.PI), mats.b5TealSteel, archItems, 'south-deck-arches');
      addInstances(scene, panelGeo, mats.glassTint, panelItems, 'south-deck-panels');
    }
  }

  // ============================================================
  // 背景の街並み（敷地の外側の高層ビル群。夜の窓明かりで奥行きを出す）
  // ============================================================
  {
    type BgMatKey = 'cityA' | 'cityB' | 'cityC' | 'cityD' | 'cityE' | 'cityF' | 'cityG';
    type BgStyle = 'box' | 'setback' | 'cyl' | 'slab' | 'brick' | 'glassTower' | 'whiteTower';
    // R8.43 (X-06): 高さ・形態・色・窓パターンの異なる街並み（ガラス／集合住宅スラブ／赤レンガ／白いタワー）
    const bgDefs: { x: number; z: number; w: number; d: number; h: number; mat: BgMatKey; rotY?: number; style?: BgStyle }[] = [
      // 東側（恵比寿通り・白金方面）
      { x: 648, z: 598, w: 30, d: 32, h: 64, mat: 'cityD', rotY: 0.2, style: 'setback' },
      { x: 676, z: 548, w: 28, d: 26, h: 48, mat: 'cityG', rotY: -0.1, style: 'whiteTower' },
      { x: 684, z: 652, w: 26, d: 24, h: 28, mat: 'cityF', rotY: 0.3, style: 'brick' },
      { x: 640, z: 516, w: 36, d: 16, h: 44, mat: 'cityE', rotY: 0.1, style: 'slab' },
      { x: 604, z: 482, w: 22, d: 24, h: 38, mat: 'cityA', rotY: -0.2 },
      { x: 712, z: 620, w: 34, d: 32, h: 82, mat: 'cityD', rotY: 0.16, style: 'setback' },
      { x: 716, z: 486, w: 26, d: 26, h: 60, mat: 'cityD', style: 'cyl' },
      // 南側（目黒方面）
      { x: 588, z: 716, w: 28, d: 26, h: 56, mat: 'cityG', rotY: 0.15, style: 'whiteTower' },
      { x: 636, z: 742, w: 28, d: 26, h: 44, mat: 'cityC', rotY: 0.15 },
      { x: 460, z: 758, w: 44, d: 16, h: 38, mat: 'cityE', rotY: -0.08, style: 'slab' },
      { x: 412, z: 742, w: 24, d: 26, h: 34, mat: 'cityC', rotY: 0.05 },
      { x: 696, z: 720, w: 30, d: 22, h: 22, mat: 'cityF', rotY: 0.2, style: 'brick' },
      { x: 540, z: 792, w: 46, d: 16, h: 36, mat: 'cityE', rotY: 0.1, style: 'slab' },
      // 西側（線路の向こう・恵比寿南）
      { x: 244, z: 640, w: 28, d: 24, h: 26, mat: 'cityF', rotY: 0.25, style: 'brick' },
      { x: 222, z: 710, w: 28, d: 28, h: 44, mat: 'cityB', rotY: 0.1 },
      { x: 202, z: 584, w: 24, d: 22, h: 22, mat: 'cityF', rotY: 0.12, style: 'brick' },
      // 北側・北東（くすのき通り・ビール坂の向こう）
      { x: 592, z: 438, w: 34, d: 15, h: 34, mat: 'cityE', rotY: 0.35, style: 'slab' },
      { x: 636, z: 378, w: 30, d: 28, h: 56, mat: 'cityD', rotY: 0.2, style: 'glassTower' },
      { x: 560, z: 356, w: 24, d: 24, h: 34, mat: 'cityC', rotY: 0.1 },
      { x: 602, z: 318, w: 26, d: 24, h: 66, mat: 'cityG', rotY: 0.12, style: 'whiteTower' },
      { x: 378, z: 324, w: 36, d: 14, h: 28, mat: 'cityE', rotY: -0.1, style: 'slab' },
      { x: 322, z: 380, w: 26, d: 26, h: 26, mat: 'cityC', rotY: -0.15 },
      { x: 278, z: 350, w: 24, d: 24, h: 22, mat: 'cityB', rotY: 0.0 },
    ];
    // 背景用の専用マテリアル（低画質では非表示にするため複製して lowHide を付ける）
    const bgMatA = markLowHide((mats.cityA as THREE.MeshBasicMaterial).clone());
    const bgMatB = markLowHide((mats.cityB as THREE.MeshBasicMaterial).clone());
    const bgMatC = markLowHide((mats.cityC as THREE.MeshBasicMaterial).clone());
    const bgMatD = markLowHide((mats.cityD as THREE.MeshBasicMaterial).clone());
    const bgMatE = markLowHide((mats.cityE as THREE.MeshBasicMaterial).clone());
    const bgMatF = markLowHide((mats.cityF as THREE.MeshBasicMaterial).clone());
    const bgMatG = markLowHide((mats.cityG as THREE.MeshBasicMaterial).clone());
    const bgMatOf = (k: BgMatKey): THREE.Material => (k === 'cityB' ? bgMatB : k === 'cityC' ? bgMatC : k === 'cityD' ? bgMatD : k === 'cityE' ? bgMatE : k === 'cityF' ? bgMatF : k === 'cityG' ? bgMatG : bgMatA);
    const bgRoofMat = markLowHide((mats.roofDark as THREE.MeshStandardMaterial).clone());
    const bgAcMat = markLowHide((mats.metalDark as THREE.MeshStandardMaterial).clone());
    const bgTankMat = markLowHide((mats.concreteDark as THREE.MeshStandardMaterial).clone());
    const bgAntennaMat = markLowHide((mats.metalLight as THREE.MeshStandardMaterial).clone());
    const bgTrimMat = markLowHide((mats.b5CreamTrim as THREE.MeshStandardMaterial).clone());
    const bgAcItems: InstanceItem[] = [];
    const bgTankItems: InstanceItem[] = [];
    const bgAntennaItems: InstanceItem[] = [];
    const bgTrimItems: InstanceItem[] = [];
    const bgDarkTrimItems: InstanceItem[] = [];
    const bgRng = createRng(7788);
    const bgCylGeo = new THREE.CylinderGeometry(1, 1, 1, 24);
    const localToWorld = (b: { x: number; z: number; rotY?: number }, lx: number, lz: number): { x: number; z: number } => {
      const rot = b.rotY ?? 0;
      const c = Math.cos(rot);
      const sn = Math.sin(rot);
      return { x: b.x + lx * c + lz * sn, z: b.z - lx * sn + lz * c };
    };
    for (let bi = 0; bi < bgDefs.length; bi++) {
      const b = bgDefs[bi];
      const rot = b.rotY ?? 0;
      const style = b.style ?? 'box';
      const bottom = G - 0.5;
      const top = bottom + b.h;
      const bgMat = bgMatOf(b.mat);
      const c = Math.cos(rot);
      const sn = Math.sin(rot);

      // ---- 円筒形のガラス塔（ロータリー風） ----
      if (style === 'cyl') {
        addInstances(scene, bgCylGeo, bgMat, [{ x: b.x, y: bottom + b.h / 2, z: b.z, sx: b.w / 2, sy: b.h, sz: b.d / 2 }], 'garden-bg-cyl-tower');
        addInstances(scene, bgCylGeo, bgTrimMat, [
          { x: b.x, y: top + 0.55, z: b.z, sx: b.w / 2 + 0.65, sy: 1.1, sz: b.d / 2 + 0.65 },
          { x: b.x, y: bottom + b.h * 0.52, z: b.z, sx: b.w / 2 + 0.3, sy: 0.36, sz: b.d / 2 + 0.3 },
        ], 'garden-bg-cyl-crown');
        addInstances(scene, bgCylGeo, bgMat, [{ x: b.x, y: top + 2.2, z: b.z, sx: b.w * 0.23, sy: 2.2, sz: b.d * 0.23 }], 'garden-bg-cyl-lantern');
        bgAntennaItems.push({ x: b.x, y: top + 5.2, z: b.z, sx: 0.1, sy: 4.2, sz: 0.1 });
        ctx.addRed(b.x, top + 7.4, b.z);
        continue;
      }

      // ---- セットバック塔・集合住宅スラブ・赤レンガ棟・フィン付きタワー・通常の箱 ----
      let bodyW = b.w;
      let bodyD = b.d;
      let bodyTop = top;
      if (style === 'setback') {
        const lowerTop = bottom + b.h * 0.74;
        const upperW = b.w * 0.66;
        const upperD = b.d * 0.66;
        addBlock(scene, { cx: b.x, cz: b.z, sx: b.w, sz: b.d, y0: bottom, y1: lowerTop, rotY: rot, material: bgMat, name: 'garden-bg-tower' });
        addBlock(scene, { cx: b.x, cz: b.z, sx: upperW, sz: upperD, y0: lowerTop, y1: top, rotY: rot, material: bgMat, name: 'garden-bg-tower-upper' });
        bodyW = upperW;
        bodyD = upperD;
        bgTrimItems.push({ x: b.x, y: lowerTop + 0.2, z: b.z, sx: b.w + 0.55, sy: 0.4, sz: b.d + 0.55, rotY: rot });
        bgTrimItems.push({ x: b.x, y: top + 0.18, z: b.z, sx: upperW + 0.5, sy: 0.36, sz: upperD + 0.5, rotY: rot });
        bgDarkTrimItems.push({ x: b.x, y: lowerTop + 0.55, z: b.z, sx: b.w + 0.3, sy: 0.14, sz: b.d + 0.3, rotY: rot });
        // 上層の縦ルーバー
        for (const sgnX of [-1, 1]) {
          for (const sgnZ of [-1, 1]) {
            const q = localToWorld(b, sgnX * upperW * 0.5, sgnZ * upperD * 0.5);
            bgDarkTrimItems.push({ x: q.x, y: (lowerTop + top) / 2, z: q.z, sx: 0.55, sy: top - lowerTop - 0.2, sz: 0.55, rotY: rot });
          }
        }
      } else if (style === 'slab') {
        addBlock(scene, { cx: b.x, cz: b.z, sx: b.w, sz: b.d, y0: bottom, y1: top, rotY: rot, material: bgMat, name: 'garden-bg-slab' });
        // バルコニーの水平帯（3.2m おき）
        for (let yy = bottom + 3.0; yy < top - 1.2; yy += 3.2) {
          bgTrimItems.push({ x: b.x, y: yy, z: b.z, sx: b.w + 0.4, sy: 0.24, sz: b.d + 0.55, rotY: rot });
        }
        // 階段室・エレベーターコアの縦フィン（暗色）と屋上の塔屋
        for (const lx of [-b.w * 0.24, b.w * 0.24]) {
          const q = localToWorld(b, lx, 0);
          bgDarkTrimItems.push({ x: q.x, y: (bottom + top) / 2, z: q.z, sx: 0.8, sy: b.h + 0.6, sz: b.d + 0.8, rotY: rot });
        }
        bgTrimItems.push({ x: b.x, y: top + 0.16, z: b.z, sx: b.w + 0.55, sy: 0.32, sz: b.d + 0.6, rotY: rot });
        const q = localToWorld(b, b.w * 0.1, 0);
        addBlock(scene, { cx: q.x, cz: q.z, sx: 6.2, sz: b.d * 0.55, y0: top + 0.45, y1: top + 3.1, rotY: rot, material: bgMat, name: 'garden-bg-slab-penthouse' });
      } else if (style === 'brick') {
        addBlock(scene, { cx: b.x, cz: b.z, sx: b.w, sz: b.d, y0: bottom, y1: top, rotY: rot, material: bgMat, name: 'garden-bg-brick' });
        // 白い石の帯とコーニス
        for (const frac of [0.34, 0.68]) {
          bgTrimItems.push({ x: b.x, y: bottom + b.h * frac, z: b.z, sx: b.w + 0.35, sy: 0.34, sz: b.d + 0.35, rotY: rot });
        }
        bgTrimItems.push({ x: b.x, y: top + 0.28, z: b.z, sx: b.w + 0.65, sy: 0.56, sz: b.d + 0.65, rotY: rot });
        bgDarkTrimItems.push({ x: b.x, y: top + 0.9, z: b.z, sx: b.w * 0.4, sy: 0.75, sz: b.d * 0.4, rotY: rot });
      } else if (style === 'glassTower' || style === 'whiteTower') {
        addBlock(scene, { cx: b.x, cz: b.z, sx: b.w, sz: b.d, y0: bottom, y1: top, rotY: rot, material: bgMat, name: 'garden-bg-tower' });
        const finY = bottom + (b.h + 3.6) / 2;
        for (const sgnX of [-1, 1]) {
          for (const sgnZ of [-1, 1]) {
            const q = localToWorld(b, sgnX * b.w * 0.5, sgnZ * b.d * 0.5);
            const item: InstanceItem = { x: q.x, y: finY, z: q.z, sx: 0.78, sy: b.h + 3.6, sz: 0.78, rotY: rot };
            if (style === 'whiteTower') bgTrimItems.push(item);
            else bgDarkTrimItems.push(item);
          }
        }
        // 塔の頂部の笠とランタン
        bgTrimItems.push({ x: b.x, y: top + 0.26, z: b.z, sx: b.w + 0.9, sy: 0.52, sz: b.d + 0.9, rotY: rot });
        addBlock(scene, { cx: b.x, cz: b.z, sx: b.w * 0.5, sz: b.d * 0.5, y0: top + 0.5, y1: top + 3.4, rotY: rot, material: style === 'glassTower' ? bgMat : bgTrimMat, name: 'garden-bg-lantern' });
        // ガラスタワーは縦の細いフィンを各面に追加
        if (style === 'glassTower') {
          for (const lx of [-b.w * 0.22, b.w * 0.22]) {
            for (const lz of [-b.d * 0.5, b.d * 0.5]) {
              const q = localToWorld(b, lx, lz);
              bgDarkTrimItems.push({ x: q.x, y: bottom + b.h / 2, z: q.z, sx: 0.3, sy: b.h, sz: 0.34, rotY: rot });
            }
          }
        }
      } else {
        addBlock(scene, { cx: b.x, cz: b.z, sx: b.w, sz: b.d, y0: bottom, y1: top, rotY: rot, material: bgMat, name: 'garden-bg-tower' });
      }

      // パラペット（屋根の縁）と屋上設備・給水塔・アンテナでスカイラインに表情を付ける
      addBox(scene, { material: bgRoofMat, cx: b.x, cz: b.z, sx: bodyW + 0.45, sy: 0.45, sz: bodyD + 0.45, y0: bodyTop, y1: bodyTop + 0.45, rotY: rot, name: 'garden-bg-parapet' });
      // 屋上の塔屋（高いビルのみ）
      if (b.h >= 48 && style !== 'slab') {
        addBox(scene, { material: bgRoofMat, cx: b.x, cz: b.z, sx: bodyW * 0.42, sy: bodyD * 0.36, sz: bodyD * 0.42, y0: bodyTop + 0.45, y1: bodyTop + 2.3, rotY: rot, name: 'garden-bg-rooftop-penthouse' });
        ctx.addRed(b.x, bodyTop + 2.9, b.z);
      }
      const at = (lx: number, lz: number, y: number, sx: number, sy: number, sz: number): InstanceItem => ({
        x: b.x + lx * c + lz * sn,
        y,
        z: b.z - lx * sn + lz * c,
        sx,
        sy,
        sz,
        rotY: rot,
      });
      // 室外機・空調設備（全棟に 2〜4 基）
      const acN = 2 + Math.floor(bgRng.range(0, 2.99));
      for (let k = 0; k < acN; k++) {
        const lx = bgRng.range(-bodyW * 0.3, bodyW * 0.3);
        const lz = bgRng.range(-bodyD * 0.3, bodyD * 0.3);
        bgAcItems.push(at(lx, lz, bodyTop + 0.45 + 0.45, bgRng.range(1.6, 2.8), bgRng.range(0.7, 1.1), bgRng.range(1.3, 2.2)));
      }
      // 給水塔（一部のビル）
      if (b.h >= 30 && bi % 2 === 0) {
        const lx = bgRng.range(-bodyW * 0.22, bodyW * 0.22);
        const lz = bgRng.range(-bodyD * 0.22, bodyD * 0.22);
        bgTankItems.push(at(lx, lz, bodyTop + 0.45 + 1.55, 1.05, 1.7, 1.05));
      }
      // アンテナ（一部のビル）
      if (bi % 2 === 0 || b.h >= 40) {
        const lx = bgRng.range(-bodyW * 0.25, bodyW * 0.25);
        const lz = bgRng.range(-bodyD * 0.25, bodyD * 0.25);
        bgAntennaItems.push(at(lx, lz, bodyTop + 3.4, 0.08, 5.2, 0.08));
      }
    }
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), bgRoofMat, bgDarkTrimItems, 'garden-bg-dark-trims');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), bgTrimMat, bgTrimItems, 'garden-bg-trims');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), bgAcMat, bgAcItems, 'garden-bg-ac');
    addInstances(scene, new THREE.CylinderGeometry(1, 1, 1, 10), bgTankMat, bgTankItems, 'garden-bg-water-tanks');
    addInstances(scene, new THREE.BoxGeometry(1, 1, 1), bgAntennaMat, bgAntennaItems, 'garden-bg-antennas');
    // 遠景のスカイライン（R5: 無地の暗い箱をやめ、窓明かりのある遠景テクスチャにする）
    const farTex = tex.cityC.clone();
    farTex.wrapS = THREE.RepeatWrapping;
    farTex.wrapT = THREE.RepeatWrapping;
    farTex.repeat.set(5, 4);
    farTex.needsUpdate = true;
    const farMat = markLowHide(new THREE.MeshBasicMaterial({ map: farTex, color: '#a7b5c9' }));
    for (const [x, z, w, h] of [
      [760, 560, 70, 110],
      [800, 690, 80, 140],
      [700, 800, 90, 90],
      [560, 860, 100, 75],
      [330, 860, 90, 65],
      [140, 780, 80, 60],
      [80, 560, 80, 85],
      // R8.12: [170,330,90,70] は時計広場の背景に暗い立方体ビルとして大きく見えていたため撤去
      [420, 250, 110, 80],
      [720, 300, 90, 100],
    ] as [number, number, number, number][]) {
      addBlock(scene, { cx: x, cz: z, sx: w, sz: w * 0.8, y0: G - 0.5, y1: G - 0.5 + h, material: farMat, name: 'garden-bg-far' });
    }
  }

  // ============================================================
  // 外周まわりの植栽・街灯・ベンチ・雪の演出
  // ============================================================
  {
    // くすのき通り沿いの並木（北側の境界の外側。南側の視界を緑で縁取る）
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const x = 318 + t * 218;
      const z = 452 - t * 56 - 6.5;
      props.addTree({ x, z, baseY: G, height: 6.2 + (i % 3) * 0.5, style: 'platanus', lights: 60, seed: 9100 + i, leafScale: 0.85 });
    }
    // サッポロ広場の北東の並木
    props.addLamp({ x: 533.0, z: 405.0, baseY: G, height: 4.6 });
    props.addLamp({ x: 541.0, z: 455.0, baseY: G, height: 4.6 });
    // R8.43 (C-05): サッポロ広場の東〜北側境界に連続する厚い生け垣（高さ約2.05m）と高木の列
    {
      const hedgeSegs: [number, number, number, number][] = [
        [539.9, 495.0, 539.9, 470.0],
        [539.9, 470.0, 539.2, 441.0],
        [539.2, 441.0, 538.9, 397.5],
        [538.6, 393.0, 490.0, 397.2],
        [490.0, 397.2, 449.6, 401.4],
        [449.6, 401.4, 428.2, 404.2],
      ];
      for (const [x1, z1, x2, z2] of hedgeSegs) props.addHedgeLine(x1, z1, x2, z2, 1.1, 2.05, G - 0.02, false, true);
      const treeSpots: [number, number, number, number][] = [
        [537.6, 486.0, 8.2, 9201],
        [537.6, 470.0, 7.6, 9202],
        [537.2, 452.0, 8.0, 9203],
        [537.0, 432.0, 7.8, 9204],
        [536.9, 412.0, 8.4, 9205],
        [522.0, 395.2, 7.4, 9206],
        [498.0, 397.8, 8.0, 9207],
        [474.0, 400.2, 7.6, 9208],
        [452.0, 402.4, 8.2, 9209],
        [436.0, 405.0, 7.8, 9210],
      ];
      for (const [tx, tz, th, seed] of treeSpots) {
        props.addTree({ x: tx, z: tz, baseY: G, height: th, style: 'evergreen', lights: 58, seed, leafScale: 0.95 });
        ctx.addSparkle(tx, G + th + 0.15, tz);
      }
    }
    // 南側の境界沿いの街灯
    props.addLamp({ x: 400.0, z: 676.0, baseY: G, height: 4.4 });
    props.addLamp({ x: 447.0, z: 650.0, baseY: G, height: 4.4 });
    props.addLamp({ x: 356.0, z: 688.0, baseY: G, height: 4.4 });
    // 雪の白い房飾り（柵の上）
    const snowCaps: InstanceItem[] = [];
    for (let i = 0; i < 28; i++) {
      const p = GARDEN_PRECINCT[(i * 2) % (GARDEN_PRECINCT.length - 2)];
      snowCaps.push({ x: p.x + rng.range(-1.2, 1.2), y: G + 0.95, z: p.z + rng.range(-1.2, 1.2), sx: rng.range(0.4, 0.9), sy: rng.range(0.14, 0.26), sz: rng.range(0.4, 0.8) });
    }
    addInstances(scene, new THREE.SphereGeometry(1, 8, 5), sharedSnowMat(), snowCaps, 'boundary-snow-caps');
  }

  // 未使用の抑制
  void addPlane;
  void addRibbon;
  void PLATANUS_HALF_W;
  void polyCenter;
  void rng;
}
