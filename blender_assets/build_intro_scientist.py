"""
Blender 4.3.2 Builder for `assets/models/intro_scientist.glb`
Creates a sleek, well-proportioned 5.5-head-tall (~1.62m) stylized chemistry student
matching the game protagonist's warm facial aesthetic (NOT big-headed chibi), with
4 toggleable hairstyles (`Hair_wavy`, `Hair_ponytail`, `Hair_bob`, `Hair_bun`),
`Prop_Goggles`, tailored open-front lab coat, and articulated `ArmLPivot` / `ArmRPivot` / `HandRSocket`.

Run:
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender_assets/build_intro_scientist.py
"""
import math
import bpy
from mathutils import Vector
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets' / 'models' / 'intro_scientist.glb'
OUT.parent.mkdir(parents=True, exist_ok=True)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(hex_str, alpha=1.0):
    h = str(hex_str).lstrip('#')
    return (
        srgb_to_linear(int(h[0:2], 16) / 255.0),
        srgb_to_linear(int(h[2:4], 16) / 255.0),
        srgb_to_linear(int(h[4:6], 16) / 255.0),
        alpha,
    )


def make_mat(name, color='#FFFFFF', roughness=0.5, metallic=0.0, transmission=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = hex_rgba(color)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if transmission > 0 and 'Transmission Weight' in bsdf.inputs:
        bsdf.inputs['Transmission Weight'].default_value = transmission
    if alpha < 1.0:
        bsdf.inputs['Alpha'].default_value = alpha
    return mat


def smooth(ob):
    if ob.type == 'MESH':
        for p in ob.data.polygons:
            p.use_smooth = True


def add_bevel(ob, w=0.006, segs=2):
    b = ob.modifiers.new('Bevel', 'BEVEL')
    b.width = w
    b.segments = segs
    b.limit_method = 'NONE'
    smooth(ob)


def mk_empty(name, loc=(0, 0, 0), parent=None):
    ob = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    if parent:
        ob.parent = parent
    return ob


def mk_sphere(name, mat, loc, scale, parent=None, segs=24, rings=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1.0, location=loc)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    if parent:
        ob.parent = parent
    ob.data.materials.append(mat)
    smooth(ob)
    return ob


def mk_cyl(name, mat, loc, r1, r2, h, rot=(0, 0, 0), parent=None, verts=20):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=h, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    if parent:
        ob.parent = parent
    ob.data.materials.append(mat)
    smooth(ob)
    return ob


def mk_box(name, mat, loc, scale, rot=(0, 0, 0), parent=None, bevel=0.006):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.scale = scale
    bpy.ops.object.transform_apply(scale=True)
    if parent:
        ob.parent = parent
    ob.data.materials.append(mat)
    if bevel > 0:
        add_bevel(ob, bevel, 2)
    return ob


def build():
    bpy.ops.wm.read_factory_settings(use_empty=True)

    m_skin = make_mat('mat_skin', '#F8D3BA', roughness=0.56)
    m_coat = make_mat('mat_coat', '#F8FAFC', roughness=0.62)
    m_shirt = make_mat('mat_shirt', '#E2E8F0', roughness=0.65)
    m_accent = make_mat('mat_accent', '#0D9488', roughness=0.45)
    m_pants = make_mat('mat_pants', '#1E293B', roughness=0.68)
    m_shoes = make_mat('mat_shoes', '#3B281E', roughness=0.42)
    m_hair = make_mat('mat_hair', '#4A2C1A', roughness=0.46)
    m_eye = make_mat('mat_eye', '#111827', roughness=0.14)
    m_white = make_mat('mat_white', '#FFFFFF', roughness=0.12)
    m_blush = make_mat('mat_blush', '#F48FB1', roughness=0.68)
    m_smile = make_mat('mat_smile', '#D9536F', roughness=0.35)
    m_brass = make_mat('mat_brass', '#D4A446', roughness=0.22, metallic=0.86)
    m_glass = make_mat('mat_glass', '#E6F7FF', roughness=0.05, transmission=0.85, alpha=0.35)

    root = mk_empty('IntroScientist')
    body = mk_empty('BodyPivot', (0, 0, 0), root)

    # ── 1. Legs, Skirt/Trousers & Loafers (0.0 .. 0.76) ──────────────────────
    for sx in (-0.068, 0.068):
        mk_cyl(f'Leg_{sx}', m_skin, (sx, 0, 0.40), 0.036, 0.045, 0.68, parent=body)
        mk_cyl(f'Sock_{sx}', m_white, (sx, 0, 0.14), 0.039, 0.040, 0.16, parent=body)
        mk_sphere(f'Loafer_{sx}', m_shoes, (sx, -0.025, 0.032), (0.044, 0.078, 0.032), parent=body)

    # Tailored pleated navy skirt + open lab coat lower panels
    mk_cyl('Skirt', m_pants, (0, 0, 0.64), 0.175, 0.128, 0.30, parent=body, verts=28)
    for sx in (-0.095, 0.095):
        mk_box(f'CoatTail_{sx}', m_coat, (sx, 0.022, 0.68), (0.145, 0.17, 0.40), rot=(0, 0, math.radians(-8 if sx < 0 else 8)), parent=body, bevel=0.010)
    mk_box('CoatBack', m_coat, (0, 0.062, 0.70), (0.28, 0.08, 0.44), parent=body, bevel=0.010)

    # ── 2. Slender Torso & Tailored White Lab Coat (0.76 .. 1.24) ────────────
    mk_cyl('InnerShirt', m_shirt, (0, -0.015, 1.00), 0.116, 0.130, 0.45, parent=body, verts=24)
    mk_box('Tie', m_accent, (0, -0.138, 1.04), (0.036, 0.016, 0.22), parent=body, bevel=0.004)
    mk_sphere('TieKnot', m_accent, (0, -0.140, 1.16), (0.025, 0.018, 0.020), parent=body)

    # Lab coat bodice + lapels + pocket + brass buttons
    mk_cyl('CoatTorso', m_coat, (0, 0.018, 0.99), 0.135, 0.144, 0.45, parent=body, verts=24)
    for sx in (-0.068, 0.068):
        mk_box(f'Lapel_{sx}', m_coat, (sx, -0.130, 1.10), (0.052, 0.022, 0.17), rot=(0, math.radians(14 if sx < 0 else -14), 0), parent=body, bevel=0.005)
    mk_box('Pocket', m_coat, (0.078, -0.144, 1.04), (0.052, 0.014, 0.060), parent=body, bevel=0.003)
    mk_cyl('Pen1', m_accent, (0.070, -0.149, 1.08), 0.004, 0.004, 0.032, parent=body)
    mk_cyl('Pen2', m_brass, (0.084, -0.149, 1.08), 0.004, 0.004, 0.032, parent=body)
    for bz in (0.86, 0.96):
        mk_sphere(f'Btn_{bz}', m_brass, (0, -0.146, bz), (0.012, 0.008, 0.012), parent=body)

    # ── 3. Articulated Arms (ArmLPivot, ArmRPivot, HandRSocket) ──────────────
    for side, sx in (('L', -0.170), ('R', 0.170)):
        piv = mk_empty(f'Arm{side}Pivot', (sx, 0, 1.17), body)
        mk_sphere(f'Shoulder_{side}', m_coat, (0, 0, 0), (0.048, 0.048, 0.048), parent=piv)
        mk_cyl(f'Sleeve_{side}', m_coat, (0, 0, -0.19), 0.036, 0.044, 0.38, parent=piv, verts=18)
        mk_cyl(f'Cuff_{side}', m_coat, (0, 0, -0.37), 0.038, 0.038, 0.032, parent=piv, verts=18)
        mk_sphere(f'Hand_{side}', m_skin, (0, 0, -0.41), (0.032, 0.028, 0.036), parent=piv)
        if side == 'R':
            mk_empty('HandRSocket', (0, -0.02, -0.42), piv)

    # ── 4. Seamless Neck & Stylish 4.8-Head-Tall Head (1.21 .. 1.56) ─────────
    mk_cyl('NeckCollar', m_shirt, (0, 0, 1.215), 0.072, 0.056, 0.055, parent=body)
    mk_cyl('Neck', m_skin, (0, 0, 1.255), 0.048, 0.046, 0.065, parent=body)
    head = mk_empty('HeadPivot', (0, 0, 1.28), body)

    # Sleek sculpted oval head (matching game protagonist warmth, balanced stylish proportions)
    mk_sphere('HeadMesh', m_skin, (0, 0, 0.135), (0.128, 0.120, 0.134), parent=head, segs=28, rings=20)
    for sx in (-0.124, 0.124):
        mk_sphere(f'Ear_{sx}', m_skin, (sx, 0.008, 0.125), (0.018, 0.024, 0.032), parent=head)

    # Game-style expressive eyes + bright catchlights + brows + nose + blush + warm smile
    for sx in (-0.048, 0.048):
        mk_sphere(f'Eye_{sx}', m_eye, (sx, -0.108, 0.132), (0.020, 0.012, 0.025), parent=head)
        mk_sphere(f'Catch_{sx}', m_white, (sx - 0.005, -0.118, 0.142), (0.0065, 0.005, 0.0085), parent=head)
        mk_box(f'Brow_{sx}', m_hair, (sx, -0.108, 0.172), (0.036, 0.008, 0.007), rot=(0, math.radians(-8 if sx < 0 else 8), 0), parent=head, bevel=0.002)
        mk_sphere(f'Blush_{sx}', m_blush, (sx * 1.48, -0.098, 0.102), (0.022, 0.010, 0.013), parent=head)

    mk_sphere('Nose', m_skin, (0, -0.120, 0.112), (0.011, 0.012, 0.010), parent=head)

    # Sculpted curved happy smile
    bpy.ops.curve.primitive_bezier_curve_add(location=(0, -0.114, 0.084))
    sm = bpy.context.active_object
    sm.name = 'Smile'
    sm.data.dimensions = '3D'
    sm.data.bevel_depth = 0.0044
    sm.data.bevel_resolution = 2
    pts = sm.data.splines[0].bezier_points
    pts[0].co = Vector((-0.024, 0.005, 0.008))
    pts[0].handle_left_type = 'FREE'
    pts[0].handle_right_type = 'FREE'
    pts[0].handle_left = Vector((-0.032, 0.007, 0.014))
    pts[0].handle_right = Vector((-0.010, -0.003, -0.006))
    pts[1].co = Vector((0.024, 0.005, 0.008))
    pts[1].handle_left_type = 'FREE'
    pts[1].handle_right_type = 'FREE'
    pts[1].handle_left = Vector((0.010, -0.003, -0.006))
    pts[1].handle_right = Vector((0.032, 0.007, 0.014))
    sm.parent = head
    sm.data.materials.append(m_smile)

    # Sleek Forehead Safety Goggles (Prop_Goggles)
    goggles = mk_empty('Prop_Goggles', (0, -0.015, 0.210), head)
    for sx in (-0.048, 0.048):
        mk_box(f'GogRim_{sx}', m_brass, (sx, -0.100, 0), (0.058, 0.024, 0.036), parent=goggles, bevel=0.006)
        mk_box(f'GogLens_{sx}', m_glass, (sx, -0.106, 0), (0.048, 0.010, 0.028), parent=goggles, bevel=0.004)
    mk_box('GogBridge', m_brass, (0, -0.102, 0), (0.024, 0.014, 0.012), parent=goggles, bevel=0.003)

    # ── 5. Four Sleek Toggleable Layered Hairstyles ──────────────────────────
    def build_base_hair(grp):
        mk_sphere('Cap', m_hair, (0, 0.012, 0.160), (0.136, 0.130, 0.132), parent=grp)
        for bx, rz in ((-0.054, 12), (0.0, 0), (0.054, -12)):
            mk_sphere(f'Bang_{bx}', m_hair, (bx, -0.095, 0.208), (0.046, 0.036, 0.044), parent=grp)

    h_wavy = mk_empty('Hair_wavy', (0, 0, 0), head)
    build_base_hair(h_wavy)
    for sx in (-0.112, 0.112):
        mk_sphere(f'WavySide_{sx}', m_hair, (sx, 0.018, 0.04), (0.042, 0.058, 0.135), parent=h_wavy)
    mk_sphere('WavyBack', m_hair, (0, 0.095, 0.04), (0.115, 0.055, 0.140), parent=h_wavy)

    h_pony = mk_empty('Hair_ponytail', (0, 0, 0), head)
    build_base_hair(h_pony)
    mk_sphere('PonyTie', m_accent, (0, 0.140, 0.195), (0.026, 0.026, 0.026), parent=h_pony)
    mk_cyl('PonyTail', m_hair, (0, 0.172, 0.06), 0.032, 0.052, 0.26, rot=(math.radians(16), 0, 0), parent=h_pony)

    h_bob = mk_empty('Hair_bob', (0, 0, 0), head)
    build_base_hair(h_bob)
    for sx in (-0.114, 0.114):
        mk_sphere(f'BobSide_{sx}', m_hair, (sx, 0.01, 0.08), (0.042, 0.064, 0.095), parent=h_bob)
    mk_sphere('BobBack', m_hair, (0, 0.098, 0.09), (0.122, 0.050, 0.10), parent=h_bob)

    h_bun = mk_empty('Hair_bun', (0, 0, 0), head)
    build_base_hair(h_bun)
    mk_sphere('TopBun', m_hair, (0, 0.065, 0.282), (0.058, 0.058, 0.052), parent=h_bun)
    mk_sphere('BunRing', m_accent, (0, 0.065, 0.254), (0.060, 0.060, 0.014), parent=h_bun)

    bpy.ops.export_scene.gltf(
        filepath=str(OUT),
        export_format='GLB',
        export_yup=True,
        export_materials='EXPORT',
    )
    print('Exported', OUT)


if __name__ == '__main__':
    build()
