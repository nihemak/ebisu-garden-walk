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


def make_material(name, srgb, rough=0.8, metal=0.0, emission=None, em_strength=0.0, double_sided=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    if double_sided:
        mat.use_backface_culling = False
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
            self.parts[mat] = {'verts': [], 'faces': [], 'smooth': [], 'uvs': []}
            self.order.append(mat)
        return self.parts[mat]

    def add(self, mat, verts, faces, smooth=True, face_uvs=None):
        p = self._part(mat)
        off = len(p['verts'])
        p['verts'].extend([tuple(v) for v in verts])
        for fi, f in enumerate(faces):
            p['faces'].append([off + i for i in f])
            p['smooth'].append(smooth)
            if face_uvs is not None and fi < len(face_uvs):
                p['uvs'].append(list(face_uvs[fi]))
            else:
                p['uvs'].append([(0.0, 0.0)] * len(f))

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


def add_card(b, mat, center, width, height, axis, roll=0.0):
    """葉カード（四角形の透過テクスチャ面）を、軸方向（茎→先端）に合わせて配置する。"""
    center = Vector(center)
    axis = Vector(axis)
    if axis.length < 1e-5:
        axis = Vector((0, 0, 1))
    axis.normalize()
    # ローカル Z を軸方向へ合わせ、Z まわりに roll で回す
    quat = axis.to_track_quat('Z', 'Y')
    rot = quat.to_matrix().to_4x4() @ Matrix.Rotation(roll, 4, 'Z')
    hw, hh = width / 2.0, height / 2.0
    local = [Vector((-hw, 0, -hh)), Vector((hw, 0, -hh)), Vector((hw, 0, hh)), Vector((-hw, 0, hh))]
    verts = [center + (rot @ v) for v in local]
    # 表裏どちらからでも見えるよう面は 1 枚（マテリアルは両面）
    b.add(mat, verts, [[0, 1, 2, 3]], smooth=False, face_uvs=[[(0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0)]])


def export_asset(name, builder, materials):
    all_verts = []
    all_faces = []
    all_face_uvs = []
    face_mats = []
    face_smooth = []
    for mat_name in builder.order:
        p = builder.parts[mat_name]
        off = len(all_verts)
        all_verts.extend(p['verts'])
        for f, sm, uvs in zip(p['faces'], p['smooth'], p['uvs']):
            all_faces.append([off + i for i in f])
            all_face_uvs.append(uvs)
            face_mats.append(mat_name)
            face_smooth.append(sm)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(all_verts, [], all_faces)
    mesh.update()
    # UV レイヤー（葉カード用。UV のない面は (0,0)）
    uv_layer = mesh.uv_layers.new(name='UVMap')
    for pi, poly in enumerate(mesh.polygons):
        uvs = all_face_uvs[pi] if pi < len(all_face_uvs) else []
        for k, li in enumerate(poly.loop_indices):
            uv = uvs[k] if k < len(uvs) else (0.0, 0.0)
            uv_layer.data[li].uv = (float(uv[0]), float(uv[1]))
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
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_cameras=False,
        export_lights=False,
    )
    print(f"[asset] {name}.glb tris={builder.tri_count()} size={os.path.getsize(path)} bytes")


# ============================================================
# 1. もみの木 高詳細版（R8.7 試作B: 枝・小枝・針葉カードを増やし、
#    時計広場のメインツリー用に木らしい密度とシルエットを作る）
# ============================================================
def build_conifer():
    clear_scene()
    rng = random.Random(5101)
    b = Builder()
    H = 11.25

    def spine(t):
        t = max(0.0, min(1.0, t))
        return Vector((0.11 * math.sin(t * 6.1), 0.085 * math.cos(t * 7.6), H * 0.945 * t))

    def trunk_at(z):
        return spine(z / (H * 0.945))

    # 幹: 細かめの輪郭・根元の踏ん張り
    prev = Vector((0, 0, 0))
    nseg = 24
    for k in range(1, nseg + 1):
        t = k / nseg
        p = spine(t)
        r0 = 0.46 * (1 - 0.94 * (k - 1) / nseg) + 0.04
        r1 = 0.46 * (1 - 0.94 * k / nseg) + 0.04
        if k <= 2:
            r0 += 0.05 * (3 - k) / 2.0
        sides = 14 if k <= 8 else (10 if k <= 16 else 8)
        add_cylinder_between(b, 'bark', prev, p, r0, r1, sides=sides, caps=(k == 1 or k == nseg))
        prev = p
    # 根張り
    for k in range(7):
        a = k * 2 * math.pi / 7 + 0.25
        r_root = rng.uniform(0.62, 0.86)
        add_cylinder_between(
            b, 'bark',
            Vector((0.05 * math.cos(a), 0.05 * math.sin(a), rng.uniform(0.42, 0.62))),
            Vector((math.cos(a) * r_root, math.sin(a) * r_root, 0.02)),
            0.14, 0.055, sides=7,
        )
        add_icosphere(b, 'bark', Vector((math.cos(a) * 0.34, math.sin(a) * 0.34, 0.23)), (0.24, 0.24, 0.17), subdiv=0)

    def add_twig_cards(base, tip, t, twig_scale, light_bias):
        d = tip - base
        tw = d.length
        if tw < 1e-4:
            return
        axis = d.normalized()
        positions = (0.42, 0.72, 0.96) if rng.random() < 0.68 else (0.58, 0.97)
        for k, u in enumerate(positions):
            bpos = base.lerp(tip, u)
            c_axis = (axis + Vector((rng.uniform(-0.18, 0.18), rng.uniform(-0.18, 0.18), 0.18 + 0.06 * k))).normalized()
            hc = (tw * rng.uniform(0.86, 1.14) + 0.22) * twig_scale * (1.0 - 0.12 * k)
            wc = hc * rng.uniform(0.52, 0.64)
            c = bpos + c_axis * (hc * 0.36) + Vector((0, 0, 0.025))
            nroll = 3 if rng.random() < 0.35 else 2
            rolls = (0.0, math.pi / 2, math.pi / 3) if nroll == 3 else (0.0, math.pi / 2)
            for rr in rolls:
                mat = 'fir_card_light' if rng.random() < (light_bias + 0.06 * k) else 'fir_card_dark'
                add_card(
                    b, mat,
                    c + Vector((rng.uniform(-0.06, 0.06), rng.uniform(-0.06, 0.06), rng.uniform(-0.03, 0.05))),
                    wc * rng.uniform(0.92, 1.06), hc * rng.uniform(0.94, 1.08),
                    c_axis, rr + rng.uniform(-0.20, 0.20),
                )

    tiers = 16
    for i in range(tiers):
        t = i / (tiers - 1)
        zf = 1.05 + i * (9.15 / (tiers - 1))
        R = 3.95 * (1 - t) ** 0.88 + 0.24
        nbr = max(7, round(14 - 6 * t))
        base_ang = i * 2.37
        for j in range(nbr):
            ang = base_ang + j * 2 * math.pi / nbr + rng.uniform(-0.15, 0.15)
            L = R * rng.uniform(0.80, 1.10)
            droop = (-0.52 * (1 - t) + 0.22 * t) * rng.uniform(0.72, 1.25)
            p0 = trunk_at(zf + rng.uniform(-0.10, 0.10))
            dirv = Vector((math.cos(ang), math.sin(ang), 0))
            p1 = p0 + dirv * (L * 0.50) + Vector((0, 0, droop * 0.62))
            p2 = p0 + dirv * L + Vector((0, 0, droop))
            rb0 = 0.044 * (1 - 0.55 * t) + 0.015
            rb1 = 0.024 * (1 - 0.5 * t) + 0.007
            add_cylinder_between(b, 'bark', p0, p1, rb0, rb1, sides=6 if i < 13 else 5)
            add_cylinder_between(b, 'bark', p1, p2, rb1, 0.005, sides=5 if i < 13 else 4)
            # 内側を埋める大きめの葉カード（暗め）
            for kc, u in enumerate((0.28, 0.50, 0.70)):
                cpos = p0.lerp(p2, u + rng.uniform(-0.035, 0.035))
                c_axis = Vector((math.cos(ang) * (0.28 + 0.10 * kc), math.sin(ang) * (0.28 + 0.10 * kc), 0.92)).normalized()
                hc = L * rng.uniform(0.42, 0.62) * (1.0 - 0.10 * kc)
                mat = 'fir_card_dark' if rng.random() < 0.78 else 'fir_card_light'
                add_card(b, mat, cpos + c_axis * (hc * 0.16) + Vector((0, 0, 0.05)), hc * rng.uniform(0.52, 0.64), hc, c_axis, rng.uniform(0, math.pi))
                if kc == 1:
                    add_card(b, mat, cpos + c_axis * (hc * 0.10) + Vector((0, 0, 0.08)), hc * 0.52, hc, c_axis, math.pi / 2 + rng.uniform(-0.2, 0.2))
            # 側枝（2〜3 本）
            nsec = 3 if t < 0.38 else (2 if t < 0.72 else 1)
            for s_ in range(nsec):
                u = 0.26 + (s_ + rng.uniform(0.25, 0.80)) * (0.66 / max(1, nsec))
                u = min(0.93, u)
                b0 = p0.lerp(p2, u)
                sgn = rng.choice((-1, 1))
                phi = ang + sgn * rng.uniform(0.52, 1.08)
                L2 = L * rng.uniform(0.24, 0.36) * (1.0 - 0.22 * u)
                b1 = b0 + Vector((math.cos(phi) * L2, math.sin(phi) * L2, rng.uniform(-0.16, 0.04) - 0.04 * (1 - t)))
                add_cylinder_between(b, 'bark', b0, b1, 0.016 * (1 - 0.4 * u) + 0.006, 0.0035, sides=4)
                add_twig_cards(b0, b1, t, 0.92, 0.24 + 0.28 * u + 0.10 * t)
                if rng.random() < 0.45:
                    # 側枝の先をさらに 2 又に
                    for _ in range(2):
                        a3 = phi + rng.choice((-1, 1)) * rng.uniform(0.35, 0.75)
                        c0 = b0.lerp(b1, rng.uniform(0.45, 0.8))
                        L3 = L2 * rng.uniform(0.45, 0.65)
                        c1 = c0 + Vector((math.cos(a3) * L3, math.sin(a3) * L3, rng.uniform(-0.10, 0.03)))
                        add_cylinder_between(b, 'bark', c0, c1, 0.009, 0.0025, sides=4)
                        add_twig_cards(c0, c1, t, 0.78, 0.34 + 0.25 * u + 0.12 * t)
            # 主枝の小枝（4〜5 本）
            twig_n = 5 if t < 0.52 else 4
            for tw_ in range(twig_n):
                u = 0.24 + (tw_ + rng.uniform(0.15, 0.85)) * (0.74 / twig_n)
                u = min(0.96, u)
                base = p0.lerp(p2, u)
                sgn = rng.choice((-1, 1))
                phi = ang + sgn * rng.uniform(0.60, 1.25)
                tw_len = L * rng.uniform(0.16, 0.28) * (1.0 - 0.24 * u)
                tip_pt = base + Vector((math.cos(phi) * tw_len, math.sin(phi) * tw_len, -0.055 * rng.uniform(0.35, 1.0) + 0.03 * t))
                add_cylinder_between(b, 'bark', base, tip_pt, 0.012 * (1 - 0.35 * u) + 0.0045, 0.0025, sides=4)
                add_twig_cards(base, tip_pt, t, 0.82, 0.26 + 0.26 * u + 0.10 * t)
    # 天辺の若枝（軸を上にした葉カード）
    for k in range(18):
        a = k * 2 * math.pi / 18 + rng.uniform(-0.22, 0.22)
        z = 10.55 + (k % 4) * 0.17
        base = Vector((math.cos(a) * 0.10, math.sin(a) * 0.10, z))
        tip = Vector((math.cos(a) * rng.uniform(0.30, 0.48), math.sin(a) * rng.uniform(0.30, 0.48), z + rng.uniform(0.55, 0.80)))
        add_cylinder_between(b, 'bark', base, tip, 0.012, 0.003, sides=4)
        add_twig_cards(base, tip, 1.0, 0.60, 0.56)
    apex_center = Vector((0, 0, 11.18))
    for k in range(4):
        a = k * math.pi / 4
        axis = Vector((math.cos(a) * 0.18, math.sin(a) * 0.18, 1.0)).normalized()
        add_card(b, 'fir_card_light' if k % 2 == 0 else 'fir_card_dark', apex_center + axis * 0.34, 0.34, 0.78, axis, a)
    add_card(b, 'fir_card_light', Vector((0, 0, 11.22)), 0.35, 0.80, Vector((0, 0, 1)), 0.0)
    add_card(b, 'fir_card_light', Vector((0, 0, 11.22)), 0.35, 0.80, Vector((0, 0, 1)), math.pi / 2)

    mats = {
        'bark': make_material('bark', (0.24, 0.18, 0.12), rough=0.95),
        'fir_card_dark': make_material('fir_card_dark', (0.9, 0.95, 0.88), rough=0.9, double_sided=True),
        'fir_card_light': make_material('fir_card_light', (0.95, 1.0, 0.92), rough=0.88, double_sided=True),
    }
    export_asset('conifer_tree', b, mats)


# ============================================================
# 1b. もみの木 低詳細版（R8.7: B1 の飾りツリー用に旧来モデルを残す）
# ============================================================
def build_conifer_low():
    clear_scene()
    rng = random.Random(4101)
    b = Builder()
    H = 11.25

    def spine(k):
        t = k / 10.0
        return Vector((0.10 * math.sin(k * 0.7), 0.08 * math.cos(k * 0.9), H * 0.95 * t))

    # 幹
    prev = Vector((0, 0, 0))
    for k in range(1, 11):
        p = spine(k)
        r0 = 0.34 * (1 - 0.92 * (k - 1) / 10.0) + 0.045
        r1 = 0.34 * (1 - 0.92 * k / 10.0) + 0.045
        if k == 1:
            r0 = 0.44
        add_cylinder_between(b, 'bark', prev, p, r0, r1, sides=9)
        prev = p
    # 根張り
    for k in range(5):
        a = k * 2 * math.pi / 5 + 0.25
        add_cylinder_between(b, 'bark', Vector((0, 0, 0.5)), Vector((math.cos(a) * 0.62, math.sin(a) * 0.62, 0.0)), 0.13, 0.06, sides=6)

    def trunk_at(z):
        t = max(0.0, min(1.0, z / (H * 0.95)))
        return Vector((0.10 * math.sin(t * 10 * 0.7), 0.08 * math.cos(t * 10 * 0.9), z))

    tiers = 11
    for i in range(tiers):
        t = i / (tiers - 1)
        zf = 1.25 + i * (9.0 / (tiers - 1))
        R = 3.75 * (1 - t) ** 0.86 + 0.3
        nbr = max(5, round(11 - 4 * t))
        base_ang = i * 2.35
        for j in range(nbr):
            ang = base_ang + j * 2 * math.pi / nbr + rng.uniform(-0.16, 0.16)
            L = R * rng.uniform(0.84, 1.08)
            droop = (-0.45 * (1 - t) + 0.18 * t) * rng.uniform(0.7, 1.2)
            p0 = trunk_at(zf + rng.uniform(-0.12, 0.12))
            dirv = Vector((math.cos(ang), math.sin(ang), 0))
            p1 = p0 + dirv * (L * 0.52) + Vector((0, 0, droop * 0.55))
            p2 = p0 + dirv * L + Vector((0, 0, droop))
            rb0 = 0.05 * (1 - 0.55 * t) + 0.016
            rb1 = 0.026 * (1 - 0.5 * t) + 0.008
            add_cylinder_between(b, 'bark', p0, p1, rb0, rb1, sides=5)
            add_cylinder_between(b, 'bark', p1, p2, rb1, 0.007, sides=5)
            # 主枝にも大きめの葉カード（枝の内側〜中間）
            axis_m = (p2 - p0).normalized()
            for kc, (cu, cr) in enumerate(((0.42, 0.0), (0.42, math.pi / 2))):
                c_axis = Vector((math.cos(ang) * 0.4, math.sin(ang) * 0.4, 0.85)).normalized()
                hc = L * rng.uniform(0.72, 0.92)
                c = p0 + (p2 - p0) * cu + Vector((0, 0, 0.08 + 0.05 * kc))
                add_card(b, 'fir_card_dark' if rng.random() < 0.7 else 'fir_card_light', c + c_axis * (hc * 0.1), hc * 0.56, hc, c_axis, cr + rng.uniform(-0.3, 0.3))
            # 小枝＋葉カード（3 か所）
            for u in (0.38, 0.67, 0.94):
                base = p0.lerp(p2, u)
                sgn = rng.choice((-1, 1))
                phi = ang + sgn * rng.uniform(0.65, 1.25)
                tw = L * rng.uniform(0.24, 0.38) * (1.0 - 0.22 * u)
                tip = base + Vector((math.cos(phi) * tw, math.sin(phi) * tw, -0.06 * rng.uniform(0.4, 1.0)))
                add_cylinder_between(b, 'bark', base, tip, 0.016 * (1 - 0.4 * u), 0.004, sides=4)
                tw_axis = (tip - base)
                if tw_axis.length < 1e-4:
                    tw_axis = Vector((math.cos(phi), math.sin(phi), 0))
                tw_axis.normalize()
                hc = tw * rng.uniform(1.05, 1.35) + 0.22
                c = base + tw_axis * (hc * 0.5 - 0.06) + Vector((0, 0, 0.03))
                wc = hc * rng.uniform(0.5, 0.6)
                mat_light = rng.random() < (0.26 + 0.4 * u + 0.18 * t)
                mat = 'fir_card_light' if mat_light else 'fir_card_dark'
                rolls = (0.0, math.pi / 3, 2 * math.pi / 3) if rng.random() < 0.82 else (0.0, math.pi / 2)
                for rr_ in rolls:
                    add_card(b, mat, c, wc, hc, tw_axis, rr_ + rng.uniform(-0.18, 0.18))
    # 天辺の若枝（軸を上にした葉カード）
    for k in range(10):
        a = k * 2 * math.pi / 10 + rng.uniform(-0.2, 0.2)
        c = Vector((math.cos(a) * 0.12, math.sin(a) * 0.12, 10.75 + (k % 3) * 0.12))
        axis = Vector((math.cos(a) * 0.32, math.sin(a) * 0.32, 1.0)).normalized()
        add_card(b, 'fir_card_light' if k % 2 == 0 else 'fir_card_dark', c + axis * 0.32, 0.42, 0.8, axis, a)
    add_card(b, 'fir_card_light', Vector((0, 0, 11.35)), 0.36, 0.78, Vector((0, 0, 1)), 0.0)
    add_card(b, 'fir_card_light', Vector((0, 0, 11.35)), 0.36, 0.78, Vector((0, 0, 1)), math.pi / 2)

    mats = {
        'bark': make_material('bark', (0.24, 0.18, 0.12), rough=0.95),
        'fir_card_dark': make_material('fir_card_dark', (0.9, 0.95, 0.88), rough=0.9, double_sided=True),
        'fir_card_light': make_material('fir_card_light', (0.95, 1.0, 0.92), rough=0.88, double_sided=True),
    }
    export_asset('conifer_tree_low', b, mats)


# ============================================================
# 2. 金色のプラタナス（R5: 枝＋葉クラスタカード。詳細版と簡略版）
# ============================================================
def _platanus_geometry(b, rng, detailed=True):
    trunk_pts = [Vector((0, 0, 0)), Vector((0.10, 0.04, 1.1)), Vector((0.16, -0.03, 2.2)), Vector((0.10, 0.02, 3.3))]
    radii = [0.36, 0.30, 0.24, 0.20]
    for i in range(len(trunk_pts) - 1):
        add_cylinder_between(b, 'bark', trunk_pts[i], trunk_pts[i + 1], radii[i], radii[i + 1], sides=9 if detailed else 6)
    # 根張り
    for k in range(5 if detailed else 3):
        a = k * 2 * math.pi / (5 if detailed else 3) + 0.3
        add_cylinder_between(b, 'bark', Vector((0, 0, 0.4)), Vector((math.cos(a) * 0.55, math.sin(a) * 0.55, 0.0)), 0.13, 0.07, sides=6 if detailed else 4)
    top = trunk_pts[-1]
    limbs = []
    n_limbs = 5 if detailed else 4
    for i in range(n_limbs):
        ang = i * 2 * math.pi / n_limbs + rng.uniform(-0.25, 0.25)
        up0 = 0.70 + rng.uniform(-0.12, 0.12)
        L = rng.uniform(2.15, 2.75)
        p0 = top + Vector((math.cos(ang) * 0.08, math.sin(ang) * 0.08, -0.15 * rng.random()))
        mid = p0 + Vector((math.cos(ang) * L * 0.55, math.sin(ang) * L * 0.55, L * up0 * 0.6))
        tip = p0 + Vector((math.cos(ang) * L, math.sin(ang) * L, L * up0))
        add_cylinder_between(b, 'bark', p0, mid, 0.15, 0.10, sides=7 if detailed else 5)
        add_cylinder_between(b, 'bark', mid, tip, 0.10, 0.045, sides=6 if detailed else 4)
        limbs.append((p0, mid, tip, ang))
        if detailed:
            for s_ in range(2):
                side = rng.choice((-1, 1))
                a2 = ang + side * rng.uniform(0.45, 0.9)
                L2 = rng.uniform(1.0, 1.55)
                b0 = mid.lerp(tip, 0.25 + 0.35 * rng.random())
                b1 = b0 + Vector((math.cos(a2) * L2, math.sin(a2) * L2, L2 * rng.uniform(0.38, 0.62)))
                add_cylinder_between(b, 'bark', b0, b1, 0.07, 0.022, sides=5)
                limbs.append((b0, b0.lerp(b1, 0.55), b1, a2))
    return top, limbs


def _add_platanus_cards(b, rng, top, limbs, detailed=True):
    clusters = []
    if detailed:
        for (p0, mid, tip, ang) in limbs:
            for u in (0.55, 0.8, 0.99):
                c = p0.lerp(tip, u) + Vector((rng.uniform(-0.32, 0.32), rng.uniform(-0.32, 0.32), rng.uniform(-0.14, 0.36)))
                clusters.append((c, 2 if rng.random() < 0.8 else 3, 1.15 + rng.uniform(0.0, 0.45)))
            c = p0.lerp(mid, 0.8) + Vector((rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), rng.uniform(0.15, 0.5)))
            clusters.append((c, 2, 1.05 + rng.uniform(0.0, 0.3)))
        for k in range(12):
            a = k * 2 * math.pi / 12 + rng.uniform(-0.3, 0.3)
            r = rng.uniform(0.25, 1.35)
            clusters.append((top + Vector((math.cos(a) * r, math.sin(a) * r, 3.15 + rng.uniform(-0.4, 0.65))), 2, 1.15 + rng.uniform(0.0, 0.4)))
        for k in range(10):
            a = rng.uniform(0, 6.28)
            rr = rng.uniform(0.25, 1.45)
            clusters.append((top + Vector((math.cos(a) * rr, math.sin(a) * rr, rng.uniform(1.5, 2.9))), 2, 1.0 + rng.uniform(0.0, 0.25)))
    else:
        # 簡略版: 主枝の先に大きな葉カードを 1 枚ずつ
        for (p0, mid, tip, ang) in limbs:
            for u in (0.72, 0.98):
                c = p0.lerp(tip, u) + Vector((rng.uniform(-0.2, 0.2), rng.uniform(-0.2, 0.2), rng.uniform(-0.1, 0.25)))
                clusters.append((c, 1, 1.35 + rng.uniform(0.0, 0.3)))
        for k in range(6):
            a = k * 2 * math.pi / 6 + rng.uniform(-0.3, 0.3)
            r = rng.uniform(0.3, 0.9)
            clusters.append((top + Vector((math.cos(a) * r, math.sin(a) * r, 3.2 + rng.uniform(-0.3, 0.4))), 1, 1.25 + rng.uniform(0.0, 0.25)))
    for (c, ncards, size) in clusters:
        # 葉カードの軸は「上向き＋わずかな外向き」。茎側が下になる。
        axis = Vector((rng.uniform(-0.22, 0.22), rng.uniform(-0.22, 0.22), 1.0)).normalized()
        base_center = c + Vector((0, 0, -size * 0.26))
        # 深い陰影の葉は低め・内側に多めに
        for k in range(ncards):
            roll = (k * math.pi / ncards) + rng.uniform(-0.3, 0.3)
            r = rng.random()
            mat = 'leaf_card_gold' if r < 0.56 else ('leaf_card_amber' if r < 0.86 else 'leaf_card_deep')
            if c.z < top.z + 1.2 and r < 0.35:
                mat = 'leaf_card_deep'
            add_card(b, mat, base_center + Vector((rng.uniform(-0.12, 0.12), rng.uniform(-0.12, 0.12), rng.uniform(0, 0.18))), size * rng.uniform(0.82, 1.0), size * rng.uniform(1.0, 1.12), axis, roll)


def build_platanus():
    clear_scene()
    rng = random.Random(4202)
    b = Builder()
    top, limbs = _platanus_geometry(b, rng, detailed=True)
    _add_platanus_cards(b, rng, top, limbs, detailed=True)
    mats = {
        'bark': make_material('bark', (0.22, 0.17, 0.12), rough=0.95),
        'leaf_card_gold': make_material('leaf_card_gold', (0.92, 0.9, 0.82), rough=0.82, double_sided=True),
        'leaf_card_amber': make_material('leaf_card_amber', (1.0, 0.95, 0.86), rough=0.8, double_sided=True),
        'leaf_card_deep': make_material('leaf_card_deep', (0.82, 0.78, 0.68), rough=0.86, double_sided=True),
    }
    export_asset('platanus_gold', b, mats)


def build_platanus_low():
    clear_scene()
    rng = random.Random(4203)
    b = Builder()
    top, limbs = _platanus_geometry(b, rng, detailed=False)
    _add_platanus_cards(b, rng, top, limbs, detailed=False)
    mats = {
        'bark': make_material('bark', (0.22, 0.17, 0.12), rough=0.95),
        'leaf_card_gold': make_material('leaf_card_gold', (0.92, 0.9, 0.82), rough=0.82, double_sided=True),
        'leaf_card_amber': make_material('leaf_card_amber', (1.0, 0.95, 0.86), rough=0.8, double_sided=True),
        'leaf_card_deep': make_material('leaf_card_deep', (0.82, 0.78, 0.68), rough=0.86, double_sided=True),
    }
    export_asset('platanus_gold_low', b, mats)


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
    # 枝葉（6 本の茎と葉カード）
    for s_ in range(6):
        a = s_ * 2 * math.pi / 6 + rng.uniform(-0.3, 0.3)
        r = rng.uniform(0.04, 0.16)
        base = Vector((math.cos(a) * r, math.sin(a) * r, 0.5))
        h = rng.uniform(0.42, 0.72)
        tip = base + Vector((math.cos(a) * 0.16, math.sin(a) * 0.16, h))
        mid = base.lerp(tip, 0.55) + Vector((rng.uniform(-0.06, 0.06), rng.uniform(-0.06, 0.06), 0.0))
        add_tube_path(b, 'stem', [base, mid, tip], 0.018, sides=5, joint_spheres=False)
        axis = (tip - base).normalized()
        # 茎に沿って 2 段 × 2 枚（計 4 枚）の葉カードを直交気味に重ねる
        for lvl, (u, base_size) in enumerate(((0.42, 0.36), (0.72, 0.42))):
            for kc in range(2):
                roll = rng.uniform(0, math.pi) + kc * math.pi / 2
                size = base_size * rng.uniform(0.86, 1.12)
                c = base.lerp(tip, u) + Vector((0, 0, 0.03 + 0.05 * lvl))
                mat = 'plant_card_light' if rng.random() < 0.5 else 'plant_card_dark'
                add_card(b, mat, c, size * 0.96, size, axis, roll)
        # 先端の芽（発光する小花）
        if rng.random() < 0.8:
            c = tip + Vector((0, 0, 0.05))
            add_icosphere(b, 'plant_blossom', c, 0.045, subdiv=1)
    # 上部を埋める葉カード（6 枚を放射状に重ねて茂みを豊かに）
    for k in range(6):
        a = k * math.pi / 3
        add_card(
            b,
            'plant_card_light' if k % 2 == 0 else 'plant_card_dark',
            Vector((rng.uniform(-0.09, 0.09), rng.uniform(-0.09, 0.09), 1.02 + (k % 2) * 0.04)),
            0.46,
            0.52,
            Vector((math.cos(a) * 0.36, math.sin(a) * 0.36, 1.0)).normalized(),
            a + 0.3,
        )
    mats = {
        'terracotta': make_material('terracotta', (0.65, 0.25, 0.13), rough=0.86),
        'soil': make_material('soil', (0.14, 0.095, 0.065), rough=0.98),
        'stem': make_material('stem', (0.20, 0.16, 0.09), rough=0.9),
        'plant_card_dark': make_material('plant_card_dark', (0.88, 0.94, 0.86), rough=0.88, double_sided=True),
        'plant_card_light': make_material('plant_card_light', (0.96, 1.0, 0.92), rough=0.86, double_sided=True),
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
    build_conifer_low()
    build_platanus()
    build_platanus_low()
    build_bench()
    build_lamp()
    build_potted_plant()
    build_filigree()
    print('[done] all R4 assets exported to', OUT)


if __name__ == '__main__':
    main()
