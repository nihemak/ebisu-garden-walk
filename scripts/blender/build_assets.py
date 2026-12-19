"""R4 ヒーローアセット生成スクリプト（Blender 4.0 headless）。

使い方:
  blender --background --python scripts/blender/build_assets.py

出力: src/assets/models/*.glb （実行時に Vite が同梱。外部URLは読まない）
すべてオリジナルの手続き生成。画像テクスチャ・外部モデルは使わない。
"""
import bpy
import bmesh
import math
import os
import random
from mathutils import Vector, Matrix, Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'src', 'assets', 'models')
os.makedirs(OUT, exist_ok=True)


def srgb_to_lin(c):
    def f(u):
        return u / 12.92 if u <= 0.04045 else ((u + 0.055) / 1.055) ** 2.4
    return tuple(f(max(0.0, min(1.0, x))) for x in c)


def hex_rgb(h):
    h = h.lstrip('#')
    return srgb_to_lin((int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0))


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, srgb, rough=0.8, metal=0.0, emission=None, em_strength=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*srgb_to_lin(srgb), 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emission is not None:
        if 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = (*srgb_to_lin(emission), 1.0)
            bsdf.inputs['Emission Strength'].default_value = em_strength
        elif 'Emission' in bsdf.inputs:
            bsdf.inputs['Emission'].default_value = (*srgb_to_lin(emission), 1.0)
            bsdf.inputs['Emission Strength'].default_value = em_strength
    return mat


# ---- アイコスフィアのテンプレート ----
_ICO_CACHE = {}


def ico_template(subdiv):
    if subdiv in _ICO_CACHE:
        return _ICO_CACHE[subdiv]
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    bm.verts.ensure_lookup_table()
    verts = [v.co.copy() for v in bm.verts]
    faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    _ICO_CACHE[subdiv] = (verts, faces)
    return _ICO_CACHE[subdiv]


class Builder:
    """マテリアルごとに頂点・面を集めて 1 オブジェクトにまとめる。"""

    def __init__(self):
        self.parts = {}  # mat_name -> dict(verts=[], faces=[], smooth=[])
        self.order = []

    def _part(self, mat):
        if mat not in self.parts:
            self.parts[mat] = {'verts': [], 'faces': [], 'smooth': []}
            self.order.append(mat)
        return self.parts[mat]

    def add(self, mat, verts, faces, smooth=True):
        p = self._part(mat)
        off = len(p['verts'])
        p['verts'].extend([tuple(v) for v in verts])
        for f in faces:
            p['faces'].append([off + i for i in f])
            p['smooth'].append(smooth)

    def tri_count(self):
        n = 0
        for p in self.parts.values():
            for f in p['faces']:
                n += max(1, len(f) - 2)
        return n


def xform(verts, loc=(0, 0, 0), rot=None, scale=(1, 1, 1)):
    if rot is None:
        rot = Euler((0, 0, 0))
    m = Matrix.Translation(Vector(loc)) @ rot.to_matrix().to_4x4() @ Matrix.Diagonal(Vector(scale)).to_4x4()
    return [m @ Vector(v) for v in verts]


def add_box(b, mat, center, size, rot=None, smooth=False):
    hx, hy, hz = size[0] / 2, size[1] / 2, size[2] / 2
    vs = [
        (-hx, -hy, -hz), (hx, -hy, -hz), (hx, hy, -hz), (-hx, hy, -hz),
        (-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz),
    ]
    fs = [
        [0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4],
        [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7],
    ]
    b.add(mat, xform(vs, center, rot), fs, smooth)


def add_cylinder_between(b, mat, p0, p1, r0, r1, sides=8, caps=True, smooth=True):
    p0 = Vector(p0)
    p1 = Vector(p1)
    d = p1 - p0
    L = d.length
    if L < 1e-5:
        return
    zaxis = d / L
    ref = Vector((0, 0, 1)) if abs(zaxis.z) < 0.9 else Vector((1, 0, 0))
    u = zaxis.cross(ref)
    if u.length < 1e-5:
        ref = Vector((0, 1, 0))
        u = zaxis.cross(ref)
    u.normalize()
    v = zaxis.cross(u).normalized()
    verts = []
    for i in range(sides):
        a = 2 * math.pi * i / sides
        dirv = u * math.cos(a) + v * math.sin(a)
        verts.append(tuple(p0 + dirv * r0))
    for i in range(sides):
        a = 2 * math.pi * i / sides
        dirv = u * math.cos(a) + v * math.sin(a)
        verts.append(tuple(p1 + dirv * r1))
    faces = []
    for i in range(sides):
        j = (i + 1) % sides
        faces.append([i, j, sides + j, sides + i])
    if caps:
        if r0 > 1e-4:
            faces.append([i for i in range(sides - 1, -1, -1)])
        if r1 > 1e-4:
            faces.append([sides + i for i in range(sides)])
    b.add(mat, verts, faces, smooth)


def add_tube_path(b, mat, pts, radius, sides=6, joint_spheres=True, smooth=True):
    pts = [Vector(p) for p in pts]
    if isinstance(radius, (int, float)):
        radii = [radius] * len(pts)
    else:
        radii = list(radius)
    for i in range(len(pts) - 1):
        add_cylinder_between(b, mat, pts[i], pts[i + 1], radii[i], radii[i + 1], sides=sides, caps=(i == 0 or i == len(pts) - 2), smooth=smooth)
    if joint_spheres:
        for i in range(1, len(pts) - 1):
            add_icosphere(b, mat, pts[i], (radii[i], radii[i], radii[i]), subdiv=0, smooth=True)


def add_icosphere(b, mat, center, scale=(1, 1, 1), rot=None, subdiv=1, smooth=True):
    vs, fs = ico_template(subdiv)
    if isinstance(scale, (int, float)):
        scale = (scale, scale, scale)
    b.add(mat, xform(vs, center, rot, scale), fs, smooth)


def add_lathe(b, mat, profile, sides=12, center=(0, 0, 0), smooth=True):
    """profile: [(radius, z), ...] を Z 軸まわりに回転。radius=0 の端点は 1 点にまとめる。"""
    cx, cy, cz = center
    verts = []
    rings = []
    for (r, z) in profile:
        if r <= 1e-6:
            rings.append([len(verts)])
            verts.append((cx, cy, cz + z))
        else:
            idxs = []
            for i in range(sides):
                a = 2 * math.pi * i / sides
                idxs.append(len(verts))
                verts.append((cx + math.cos(a) * r, cy + math.sin(a) * r, cz + z))
            rings.append(idxs)
    faces = []
    for k in range(len(rings) - 1):
        a = rings[k]
        c = rings[k + 1]
        if len(a) == 1 and len(c) > 1:
            for i in range(sides):
                j = (i + 1) % sides
                faces.append([a[0], c[j], c[i]])
        elif len(a) > 1 and len(c) == 1:
            for i in range(sides):
                j = (i + 1) % sides
                faces.append([a[i], a[j], c[0]])
        elif len(a) > 1 and len(c) > 1:
            for i in range(sides):
                j = (i + 1) % sides
                faces.append([a[i], a[j], c[j], c[i]])
    b.add(mat, verts, faces, smooth)


def add_disc(b, mat, center, radius, z=None, thickness=0.02, sides=16, smooth=False):
    cx, cy, cz = center
    add_lathe(b, mat, [(0, -thickness / 2), (radius, -thickness / 2), (radius, thickness / 2), (0, thickness / 2)], sides=sides, center=center, smooth=smooth)


def export_asset(name, builder, materials):
    all_verts = []
    all_faces = []
    face_mats = []
    face_smooth = []
    for mat_name in builder.order:
        p = builder.parts[mat_name]
        off = len(all_verts)
        all_verts.extend(p['verts'])
        for f, sm in zip(p['faces'], p['smooth']):
            all_faces.append([off + i for i in f])
            face_mats.append(mat_name)
            face_smooth.append(sm)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(all_verts, [], all_faces)
    mesh.validate()
    mesh.update()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for mat_name in builder.order:
        mesh.materials.append(materials[mat_name])
    mat_index = {m.name: i for i, m in enumerate(mesh.materials)}
    for poly, mn, sm in zip(mesh.polygons, face_mats, face_smooth):
        poly.material_index = mat_index[mn]
        poly.use_smooth = sm
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(
        filepath=path,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_texcoords=False,
        export_normals=True,
        export_materials='EXPORT',
        export_cameras=False,
        export_lights=False,
    )
    print(f"[asset] {name}.glb tris={builder.tri_count()} size={os.path.getsize(path)} bytes")


# ============================================================
# 1. 高精細なもみの木（クリスマスツリー用・高さ約11.3m）
# ============================================================
def build_conifer():
    clear_scene()
    rng = random.Random(4101)
    b = Builder()
    H = 11.25

    def spine(k):
        t = k / 10.0
        return Vector((0.10 * math.sin(k * 0.7), 0.08 * math.cos(k * 0.9), H * 0.95 * t))

    # 幹（根元は根張り、上へ taper）
    prev = Vector((0, 0, 0))
    for k in range(1, 11):
        p = spine(k)
        r0 = 0.34 * (1 - 0.92 * (k - 1) / 10.0) + 0.045
        r1 = 0.34 * (1 - 0.92 * k / 10.0) + 0.045
        if k == 1:
            r0 = 0.42
        add_cylinder_between(b, 'bark', prev, p, r0, r1, sides=9)
        prev = p

    def trunk_at(z):
        t = max(0.0, min(1.0, z / (H * 0.95)))
        return Vector((0.10 * math.sin(t * 10 * 0.7), 0.08 * math.cos(t * 10 * 0.9), z))

    tiers = 10
    for i in range(tiers):
        t = i / (tiers - 1)
        zf = 1.35 + i * (8.95 / (tiers - 1))
        R = 3.85 * (1 - t) ** 0.86 + 0.32
        nbr = max(5, round(11 - 4 * t))
        base_ang = i * 2.35
        for j in range(nbr):
            ang = base_ang + j * 2 * math.pi / nbr + rng.uniform(-0.16, 0.16)
            L = R * rng.uniform(0.84, 1.06)
            droop = (-0.42 * (1 - t) + 0.20 * t) * rng.uniform(0.7, 1.2)
            p0 = trunk_at(zf)
            dirv = Vector((math.cos(ang), math.sin(ang), 0))
            p1 = p0 + dirv * (L * 0.52) + Vector((0, 0, droop * 0.55))
            p2 = p0 + dirv * L + Vector((0, 0, droop))
            rb0 = 0.048 * (1 - 0.55 * t) + 0.016
            rb1 = 0.026 * (1 - 0.5 * t) + 0.008
            add_cylinder_between(b, 'bark', p0, p1, rb0, rb1, sides=5)
            add_cylinder_between(b, 'bark', p1, p2, rb1, 0.007, sides=5)
            # 小枝＋葉の房（3 か所）
            for u in (0.38, 0.66, 0.93):
                base = p0.lerp(p2, u)
                sgn = rng.choice((-1, 1))
                phi = ang + sgn * rng.uniform(0.65, 1.25)
                # 小枝は進行方向の左右斜め下／上へ
                tw = L * rng.uniform(0.23, 0.36) * (1.0 - 0.25 * u)
                tip = base + Vector((math.cos(phi) * tw, math.sin(phi) * tw, -0.06 * rng.uniform(0.4, 1.0)))
                add_cylinder_between(b, 'bark', base, tip, 0.016 * (1 - 0.4 * u), 0.005, sides=4)
                for w, sc in ((0.55, 0.9), (0.95, 1.05)):
                    c = base.lerp(tip, w) + Vector((0, 0, 0.02))
                    # 葉の房は横に広がる扁平なクラスタ
                    sx = tw * 0.98 * sc * rng.uniform(0.85, 1.1)
                    sy = (0.26 + 0.12 * (1 - u)) * rng.uniform(0.85, 1.2)
                    sz = (0.15 + 0.05 * rng.random()) * rng.uniform(0.85, 1.2)
                    rot = Euler((0, 0, phi + rng.uniform(-0.5, 0.5)))
                    mat = 'fir_light' if rng.random() < (0.25 + 0.45 * u + 0.2 * t) else 'fir_dark'
                    add_icosphere(b, mat, c, (sx, sy, sz), rot=rot, subdiv=2)
                # 小さな上向きの芽（明るい緑）
                if rng.random() < 0.55:
                    c2 = base.lerp(tip, 1.05) + Vector((0, 0, 0.08))
                    add_icosphere(b, 'fir_light', c2, (0.16, 0.14, 0.13), subdiv=0)
    # 天辺の若枝と葉（星は three.js 側で追加）
    for k in range(9):
        a = k * 2.4
        r = 0.25 + 0.1 * (k % 3)
        c = Vector((math.cos(a) * r, math.sin(a) * r, 10.55 + (k % 3) * 0.14))
        add_icosphere(b, 'fir_light' if k % 2 == 0 else 'fir_dark', c, (0.33, 0.3, 0.28), subdiv=2)
    add_icosphere(b, 'fir_light', (0, 0, 11.05), (0.24, 0.24, 0.38), subdiv=2)

    mats = {
        'bark': make_material('bark', (0.34, 0.25, 0.18), rough=0.95),
        'fir_dark': make_material('fir_dark', (0.10, 0.21, 0.12), rough=0.92, emission=(0.03, 0.08, 0.04), em_strength=0.35),
        'fir_light': make_material('fir_light', (0.20, 0.36, 0.19), rough=0.9, emission=(0.06, 0.12, 0.05), em_strength=0.45),
    }
    export_asset('conifer_tree', b, mats)


# ============================================================
# 2. 金色のプラタナス（坂道・並木用・高さ約7.5m）
# ============================================================
def build_platanus():
    clear_scene()
    rng = random.Random(4202)
    b = Builder()
    # 少し傾いた幹
    trunk_pts = [Vector((0, 0, 0)), Vector((0.10, 0.04, 1.1)), Vector((0.16, -0.03, 2.2)), Vector((0.10, 0.02, 3.3))]
    radii = [0.36, 0.30, 0.24, 0.20]
    for i in range(len(trunk_pts) - 1):
        add_cylinder_between(b, 'bark', trunk_pts[i], trunk_pts[i + 1], radii[i], radii[i + 1], sides=9)
    # 根張り
    for k in range(5):
        a = k * 2 * math.pi / 5 + 0.3
        add_cylinder_between(b, 'bark', Vector((0, 0, 0.4)), Vector((math.cos(a) * 0.55, math.sin(a) * 0.55, 0.0)), 0.13, 0.07, sides=6)

    top = trunk_pts[-1]
    limbs = []
    n_limbs = 5
    for i in range(n_limbs):
        ang = i * 2 * math.pi / n_limbs + rng.uniform(-0.25, 0.25)
        up0 = 0.70 + rng.uniform(-0.12, 0.12)
        L = rng.uniform(2.15, 2.75)
        p0 = top + Vector((math.cos(ang) * 0.08, math.sin(ang) * 0.08, -0.15 * rng.random()))
        mid = p0 + Vector((math.cos(ang) * L * 0.55, math.sin(ang) * L * 0.55, L * up0 * 0.6))
        tip = p0 + Vector((math.cos(ang) * L, math.sin(ang) * L, L * up0))
        add_cylinder_between(b, 'bark', p0, mid, 0.15, 0.10, sides=7)
        add_cylinder_between(b, 'bark', mid, tip, 0.10, 0.045, sides=6)
        limbs.append((p0, mid, tip, ang))
        # 2 本のサブリム
        for s in range(2):
            side = rng.choice((-1, 1))
            a2 = ang + side * rng.uniform(0.45, 0.9)
            L2 = rng.uniform(1.0, 1.55)
            b0 = mid.lerp(tip, 0.25 + 0.35 * rng.random())
            b1 = b0 + Vector((math.cos(a2) * L2, math.sin(a2) * L2, L2 * rng.uniform(0.38, 0.62)))
            add_cylinder_between(b, 'bark', b0, b1, 0.07, 0.022, sides=5)
            limbs.append((b0, b0.lerp(b1, 0.55), b1, a2))

    # 葉の房（枝先と途中に、小さめの房を多数重ねて植物らしい陰影を出す）
    clumps = []
    for (p0, mid, tip, ang) in limbs:
        for u in (0.52, 0.76, 0.98):
            c = p0.lerp(tip, u) + Vector((rng.uniform(-0.32, 0.32), rng.uniform(-0.32, 0.32), rng.uniform(-0.16, 0.32)))
            clumps.append(c)
        c = p0.lerp(mid, 0.8) + Vector((rng.uniform(-0.15, 0.15), rng.uniform(-0.15, 0.15), rng.uniform(0.15, 0.45)))
        clumps.append(c)
    # 樹冠の頂部（小さめの房を輪状に重ねる）
    for k in range(12):
        a = k * 2 * math.pi / 12 + rng.uniform(-0.3, 0.3)
        r = rng.uniform(0.25, 1.35)
        clumps.append(top + Vector((math.cos(a) * r, math.sin(a) * r, 3.15 + rng.uniform(-0.4, 0.65))))
    for c in clumps:
        sx = rng.uniform(0.36, 0.72)
        sy = rng.uniform(0.34, 0.64)
        sz = rng.uniform(0.24, 0.5)
        rot = Euler((rng.uniform(0, 3.14), rng.uniform(0, 3.14), rng.uniform(0, 3.14)))
        mat = 'leaves_gold' if rng.random() < 0.58 else 'leaves_amber'
        add_icosphere(b, mat, c, (sx, sy, sz), rot=rot, subdiv=2)
    # 内側の深い陰影クラスタ（葉の隙間の暗がり）
    for k in range(18):
        a = rng.uniform(0, 6.28)
        rr = rng.uniform(0.25, 1.55)
        c = top + Vector((math.cos(a) * rr, math.sin(a) * rr, rng.uniform(1.4, 3.2)))
        add_icosphere(b, 'leaves_deep', c, (rng.uniform(0.32, 0.58), rng.uniform(0.3, 0.52), rng.uniform(0.24, 0.42)), rot=Euler((rng.uniform(0, 3), rng.uniform(0, 3), 0)), subdiv=2)

    mats = {
        'bark': make_material('bark', (0.22, 0.17, 0.12), rough=0.95),
        'leaves_gold': make_material('leaves_gold', (0.72, 0.52, 0.16), rough=0.8, emission=(0.42, 0.26, 0.07), em_strength=0.55),
        'leaves_amber': make_material('leaves_amber', (0.82, 0.62, 0.22), rough=0.78, emission=(0.48, 0.32, 0.10), em_strength=0.6),
        'leaves_deep': make_material('leaves_deep', (0.42, 0.30, 0.10), rough=0.86, emission=(0.22, 0.14, 0.04), em_strength=0.35),
    }
    export_asset('platanus_gold', b, mats)


# ============================================================
# 3. ベンチ（白スラット＋ティールのフレーム）
# ============================================================
def build_bench():
    clear_scene()
    b = Builder()
    slat = 'bench_slat'
    frame = 'bench_frame'
    # 座面スラット 5 本（X 方向 1.9m）
    for i in range(5):
        y = -0.22 + i * 0.11
        add_box(b, slat, (0, y, 0.455), (1.9, 0.085, 0.045))
    # 背面スラット 4 本（少し後ろへ傾ける）
    tilt = Euler((-0.14, 0, 0))
    for i in range(4):
        z = 0.58 + i * 0.105
        y = -0.29 - (z - 0.58) * 0.16
        add_box(b, slat, (0, y, z), (1.9, 0.04, 0.085), rot=tilt)
    # 背面上部の横桟（フレーム）
    add_box(b, frame, (0, -0.325, 0.885), (1.94, 0.055, 0.055))
    for x in (-0.86, 0.86):
        # 前脚・後脚（後脚は背もたれ支柱を兼ねる）
        add_box(b, frame, (x, 0.21, 0.225), (0.065, 0.065, 0.45))
        add_box(b, frame, (x, -0.22, 0.30), (0.065, 0.065, 0.60))
        add_box(b, frame, (x, -0.315, 0.62), (0.055, 0.055, 0.52), rot=Euler((-0.10, 0, 0)))
        # 座面の横桟
        add_box(b, frame, (x, 0.0, 0.41), (0.065, 0.52, 0.055))
        # 肘掛け（3 分割の折れ線チューブ）
        p_back = Vector((x, -0.30, 0.69))
        p_mid = Vector((x, -0.08, 0.675))
        p_front = Vector((x, 0.24, 0.66))
        add_tube_path(b, frame, [p_back, p_mid, p_front], 0.028, sides=6, joint_spheres=True)
        # 肘掛け前支柱
        add_box(b, frame, (x, 0.22, 0.55), (0.05, 0.05, 0.22))
        # 脚先の接地パッド
        add_box(b, frame, (x, 0.21, 0.018), (0.11, 0.11, 0.036))
        add_box(b, frame, (x, -0.22, 0.018), (0.11, 0.11, 0.036))
    # 中央の補強桟
    add_box(b, frame, (0, 0.0, 0.39), (0.055, 0.5, 0.045))
    add_box(b, frame, (0, -0.22, 0.39), (0.055, 0.055, 0.44))
    mats = {
        'bench_slat': make_material('bench_slat', (0.86, 0.82, 0.72), rough=0.55, emission=(0.25, 0.22, 0.15), em_strength=0.2),
        'bench_frame': make_material('bench_frame', (0.075, 0.26, 0.28), rough=0.42, metal=0.55, emission=(0.03, 0.10, 0.11), em_strength=0.35),
    }
    export_asset('bench', b, mats)


# ============================================================
# 4. 街灯（鋳鉄風の台座・支柱・ガラス球・フィニアル）
# ============================================================
def build_lamp():
    clear_scene()
    b = Builder()
    metal = 'lamp_metal'
    # 台座（八角の段付き）
    add_lathe(b, metal, [(0.31, 0.0), (0.31, 0.06), (0.26, 0.10), (0.24, 0.16), (0.18, 0.20), (0.155, 0.55), (0.19, 0.58), (0.19, 0.64), (0.12, 0.70), (0.095, 0.74)], sides=10, smooth=False)
    # 支柱
    add_lathe(b, metal, [(0.085, 0.72), (0.075, 1.0), (0.062, 2.4), (0.055, 3.35), (0.075, 3.55), (0.11, 3.72), (0.16, 3.80), (0.11, 3.88)], sides=10, smooth=True)
    # 装飾リング 2 つ
    for z, r in ((0.95, 0.105), (2.65, 0.085)):
        add_lathe(b, metal, [(r - 0.02, z - 0.035), (r, z), (r - 0.02, z + 0.035)], sides=10, smooth=True)
    # 上部の曲がり腕（左右に小さな飾りアーム）
    for s in (-1, 1):
        pts = [Vector((0, 0, 3.62)), Vector((s * 0.22, 0, 3.72)), Vector((s * 0.34, 0, 3.92)), Vector((s * 0.30, 0, 4.08))]
        add_tube_path(b, metal, pts, 0.022, sides=5, joint_spheres=True)
        add_icosphere(b, metal, pts[-1], (0.035, 0.035, 0.05), subdiv=0)
    # ソケットカップ
    add_lathe(b, metal, [(0.09, 4.02), (0.15, 4.10), (0.17, 4.18), (0.13, 4.22)], sides=10, smooth=True)
    # ガラス球（発光）
    add_icosphere(b, 'lamp_globe', (0, 0, 4.52), (0.29, 0.29, 0.32), subdiv=3)
    # 笠とフィニアル
    add_lathe(b, metal, [(0.13, 4.84), (0.21, 4.90), (0.17, 4.96), (0.07, 5.02), (0.035, 5.08), (0.05, 5.16), (0.02, 5.24), (0.0, 5.30)], sides=10, smooth=True)
    mats = {
        'lamp_metal': make_material('lamp_metal', (0.06, 0.085, 0.10), rough=0.42, metal=0.65, emission=(0.02, 0.03, 0.04), em_strength=0.3),
        'lamp_globe': make_material('lamp_globe', (1.0, 0.92, 0.74), rough=0.18, emission=(1.0, 0.82, 0.52), em_strength=3.2),
    }
    export_asset('lamp_post', b, mats)


# ============================================================
# 5. テラコッタの植木鉢＋植栽
# ============================================================
def build_potted_plant():
    clear_scene()
    rng = random.Random(4303)
    b = Builder()
    # 鉢（外壁と縁の厚み）
    add_lathe(b, 'terracotta', [(0.18, 0.0), (0.23, 0.02), (0.30, 0.42), (0.345, 0.45), (0.35, 0.55), (0.315, 0.575), (0.30, 0.55)], sides=14, smooth=True)
    # 土
    add_lathe(b, 'soil', [(0.0, 0.50), (0.295, 0.50), (0.295, 0.525), (0.0, 0.525)], sides=14, smooth=False)
    # 枝葉（5 本の茎と葉の房）
    for s in range(6):
        a = s * 2 * math.pi / 6 + rng.uniform(-0.3, 0.3)
        r = rng.uniform(0.04, 0.16)
        base = Vector((math.cos(a) * r, math.sin(a) * r, 0.5))
        h = rng.uniform(0.42, 0.72)
        tip = base + Vector((math.cos(a) * 0.16, math.sin(a) * 0.16, h))
        mid = base.lerp(tip, 0.55) + Vector((rng.uniform(-0.06, 0.06), rng.uniform(-0.06, 0.06), 0.0))
        add_tube_path(b, 'stem', [base, mid, tip], 0.018, sides=5, joint_spheres=False)
        for u in (0.55, 0.85, 1.05):
            c = base.lerp(tip, u) + Vector((rng.uniform(-0.08, 0.08), rng.uniform(-0.08, 0.08), 0.02))
            sc = rng.uniform(0.13, 0.22)
            mat = 'plant_light' if rng.random() < 0.5 else 'plant_dark'
            add_icosphere(b, mat, c, (sc * 1.25, sc, sc * 0.75), rot=Euler((rng.uniform(0, 3), rng.uniform(0, 3), rng.uniform(0, 3))), subdiv=2)
        if rng.random() < 0.7:
            c = tip + Vector((0, 0, 0.04))
            add_icosphere(b, 'plant_blossom', c, 0.045, subdiv=1)
    mats = {
        'terracotta': make_material('terracotta', (0.65, 0.25, 0.13), rough=0.86),
        'soil': make_material('soil', (0.14, 0.095, 0.065), rough=0.98),
        'stem': make_material('stem', (0.20, 0.16, 0.09), rough=0.9),
        'plant_dark': make_material('plant_dark', (0.10, 0.23, 0.12), rough=0.9, emission=(0.03, 0.07, 0.035), em_strength=0.35),
        'plant_light': make_material('plant_light', (0.22, 0.40, 0.19), rough=0.88, emission=(0.06, 0.13, 0.055), em_strength=0.45),
        'plant_blossom': make_material('plant_blossom', (0.95, 0.82, 0.52), rough=0.6, emission=(0.8, 0.6, 0.25), em_strength=0.8),
    }
    export_asset('potted_plant', b, mats)


# ============================================================
# 6. シャンデリアケースの白いフィリグリー（透かし細工）パネル
# ============================================================
def build_filigree():
    clear_scene()
    b = Builder()
    mat = 'filigree_white'
    def circle_pts(cx, cz, r, n=18, plane_offset=0.0):
        return [Vector((cx + math.cos(2 * math.pi * k / n) * r, plane_offset, cz + math.sin(2 * math.pi * k / n) * r)) for k in range(n + 1)]
    def arch_pts(half_w, z_base, rise, n=20):
        pts = []
        for k in range(n + 1):
            t = math.pi * k / n
            pts.append(Vector((-half_w * math.cos(t), 0.0, z_base + rise * math.sin(t))))
        return pts
    # 外枠: 左右の柱とアーチ
    for s in (-1, 1):
        add_tube_path(b, mat, [Vector((s * 2.82, 0, 0.32)), Vector((s * 2.82, 0, 3.0)), Vector((s * 2.82, 0, 5.4)), Vector((s * 2.78, 0, 6.55))], 0.065, sides=6, joint_spheres=True)
        # 柱下部の丸い足
        add_icosphere(b, mat, (s * 2.82, 0, 0.32), (0.11, 0.11, 0.09), subdiv=1)
        # 上部の渦巻き飾り（柱の内側）
        add_tube_path(b, mat, circle_pts(s * 2.34, 5.95, 0.27, 16), 0.038, sides=5, joint_spheres=False)
        # 柱に沿う S 字カーブ
        add_tube_path(b, mat, [Vector((s * 2.82, 0, 1.25)), Vector((s * 2.5, 0, 1.7)), Vector((s * 2.6, 0, 2.25)), Vector((s * 2.82, 0, 2.75))], 0.035, sides=5, joint_spheres=True)
    # メインアーチ
    add_tube_path(b, mat, arch_pts(2.82, 6.55, 2.72, 28), 0.085, sides=7, joint_spheres=True)
    # 内側のアーチ 2 重
    add_tube_path(b, mat, arch_pts(2.15, 6.15, 2.05, 24), 0.05, sides=6, joint_spheres=True)
    add_tube_path(b, mat, arch_pts(1.35, 5.65, 1.35, 20), 0.04, sides=5, joint_spheres=True)
    # 下の梁
    add_tube_path(b, mat, [Vector((-2.82, 0, 0.32)), Vector((2.82, 0, 0.32))], 0.075, sides=6, joint_spheres=False)
    # 縦の優美な曲線リブ（左右対称）
    for s in (-1, 1):
        add_tube_path(b, mat, [Vector((s * 1.98, 0, 0.32)), Vector((s * 1.88, 0, 1.8)), Vector((s * 2.02, 0, 3.3)), Vector((s * 1.9, 0, 4.8)), Vector((s * 2.05, 0, 5.95))], 0.045, sides=5, joint_spheres=True)
        add_tube_path(b, mat, [Vector((s * 1.05, 0, 0.32)), Vector((s * 0.98, 0, 1.6)), Vector((s * 1.08, 0, 3.0)), Vector((s * 0.96, 0, 4.4)), Vector((s * 1.2, 0, 5.55))], 0.038, sides=5, joint_spheres=True)
        # 装飾リング（各所）
        for (cx, cz, rr) in ((s * 1.5, 2.35, 0.24), (s * 1.45, 4.1, 0.3), (s * 2.3, 1.5, 0.18)):
            add_tube_path(b, mat, circle_pts(cx, cz, rr, 14), 0.028, sides=5, joint_spheres=False)
    # 中央の装飾（上部の小さなアーチと円）
    add_tube_path(b, mat, circle_pts(0, 7.55, 0.36, 18), 0.04, sides=5, joint_spheres=False)
    add_tube_path(b, mat, [Vector((0, 0, 0.32)), Vector((0, 0, 1.5)), Vector((0, 0, 2.8)), Vector((0.02, 0, 4.2)), Vector((0, 0, 5.3))], 0.045, sides=5, joint_spheres=True)
    # 下端のダイヤ格子（控えめ）
    for s in (-1, 1):
        for k in range(3):
            x0 = s * (0.5 + k * 0.62)
            add_tube_path(b, mat, [Vector((x0, 0, 0.32)), Vector((x0 + s * 0.3, 0, 0.95)), Vector((x0, 0, 1.55))], 0.028, sides=4, joint_spheres=False)
    mats = {
        'filigree_white': make_material('filigree_white', (0.86, 0.83, 0.74), rough=0.32, metal=0.55, emission=(0.55, 0.50, 0.38), em_strength=0.35),
    }
    export_asset('chandelier_filigree', b, mats)


def main():
    clear_scene()
    build_conifer()
    build_platanus()
    build_bench()
    build_lamp()
    build_potted_plant()
    build_filigree()
    print('[done] all R4 assets exported to', OUT)


if __name__ == '__main__':
    main()
