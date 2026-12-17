"""
Procedural Blender 4.3 asset generator for 微光化學室 (ChemLab).
Generates all furniture, wearables, and animated host character GLBs into assets/models/
with consistent material slots (mat_primary, mat_accent, mat_liquid, mat_glass, mat_marks),
bottom-center origin, +Y up / +Z forward export, bevels, and weighted normals.

Run from project root:
  blender --background --factory-startup --python-exit-code 1 --python blender_assets/build_catalog_models.py
"""
import math
import bpy
from mathutils import Euler
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets' / 'models'
OUT.mkdir(parents=True, exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'


def make_mat(name, color, roughness=0.72, glow=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = 0.0
    bsdf.inputs['Alpha'].default_value = alpha
    bsdf.inputs['Emission Color'].default_value = (*color, 1.0)
    bsdf.inputs['Emission Strength'].default_value = glow
    if alpha < 1.0:
        mat.surface_render_method = 'BLENDED'
        mat.use_backface_culling = False
    return mat


def default_mats():
    return {
        'primary': make_mat('mat_primary', (0.96, 0.86, 0.67), roughness=0.78),
        'accent': make_mat('mat_accent', (0.67, 0.44, 0.31), roughness=0.70),
        'liquid': make_mat('mat_liquid', (1.0, 0.68, 0.33), roughness=0.35, glow=1.25),
        'glass': make_mat('mat_glass', (0.72, 0.92, 0.98), roughness=0.18, alpha=0.28),
        'marks': make_mat('mat_marks', (0.98, 0.96, 0.88), roughness=0.65),
        'skin': make_mat('skin', (1.0, 0.86, 0.73), roughness=0.65),
        'eye': make_mat('eye', (0.27, 0.20, 0.20), roughness=0.35),
        'blush': make_mat('blush', (0.97, 0.58, 0.57), roughness=0.70),
    }


def add_empty(name, parent=None, loc=(0, 0, 0)):
    ob = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    if parent:
        ob.parent = parent
    return ob


def finish_mesh(mat, name, parent, bevel=0.015, segments=3):
    ob = bpy.context.object
    ob.name = name
    ob.parent = parent
    ob.data.materials.append(mat)
    for p in ob.data.polygons:
        p.use_smooth = True
    if bevel > 0:
        mod = ob.modifiers.new('Fillet', 'BEVEL')
        mod.width = bevel
        mod.segments = segments
        mod.limit_method = 'ANGLE'
    ob.modifiers.new('Normals', 'WEIGHTED_NORMAL')
    return ob


def box(parent, mat, name, x, y, z, sx, sy, sz, bevel=0.016, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, y, z + sz / 2.0), rotation=rot)
    ob = bpy.context.object
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(mat, name, parent, bevel=bevel)


def cyl(parent, mat, name, x, y, z, r, h, verts=32, bevel=0.01, rot=(0, 0, 0), open_ends=False):
    fill = 'NOTHING' if open_ends else 'NGON'
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=r, depth=h, end_fill_type=fill,
        location=(x, y, z + h / 2.0), rotation=rot
    )
    return finish_mesh(mat, name, parent, bevel=0.0 if open_ends else bevel)


def sphere(parent, mat, name, x, y, z, r, scale=(1, 1, 1), segs=24, rings=16):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=r, location=(x, y, z))
    ob = bpy.context.object
    if scale != (1, 1, 1):
        ob.scale = scale
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(mat, name, parent, bevel=0)


def torus(parent, mat, name, x, y, z, major_r, minor_r, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r, minor_radius=minor_r,
        major_segments=36, minor_segments=10,
        location=(x, y, z), rotation=rot
    )
    return finish_mesh(mat, name, parent, bevel=0)


def cone(parent, mat, name, x, y, z, r1, r2, h, verts=28, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts, radius1=r1, radius2=r2, depth=h,
        location=(x, y, z + h / 2.0), rotation=rot
    )
    return finish_mesh(mat, name, parent, bevel=0.008)


def export_glb(filename, with_anims=False):
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / filename),
        export_format='GLB',
        export_yup=True,
        export_apply=not with_anims,
        export_materials='EXPORT',
        export_animations=with_anims
    )


def build_bench(m):
    p = add_empty('Bench')
    for sx in (-0.82, 0.82):
        for sy in (-0.34, 0.34):
            box(p, m['accent'], 'Leg', sx, sy, 0.0, 0.09, 0.09, 0.72, bevel=0.012)
    box(p, m['accent'], 'Crossbar', 0, 0.28, 0.16, 1.62, 0.06, 0.06, bevel=0.01)
    box(p, m['primary'], 'Tabletop', 0, 0, 0.72, 1.88, 0.88, 0.08, bevel=0.02)
    box(p, m['accent'], 'Tray', -0.46, -0.05, 0.80, 0.42, 0.32, 0.03, bevel=0.01)
    cyl(p, m['glass'], 'FlaskBody', -0.50, -0.05, 0.83, 0.10, 0.14, open_ends=True)
    cyl(p, m['liquid'], 'FlaskLiq', -0.50, -0.05, 0.835, 0.09, 0.07)
    cyl(p, m['accent'], 'BurnerBase', 0.42, -0.05, 0.80, 0.11, 0.03)
    cyl(p, m['accent'], 'BurnerTube', 0.42, -0.05, 0.83, 0.03, 0.16)
    cone(p, m['liquid'], 'Flame', 0.42, -0.05, 0.99, 0.04, 0.005, 0.09)
    box(p, m['marks'], 'Notebook', 0.02, -0.10, 0.80, 0.32, 0.24, 0.025, bevel=0.006, rot=(0, 0, 0.12))


def build_f01(m):  # 圓凳 1x1 L
    p = add_empty('Stool')
    for a in (0, 2.094, 4.188):
        box(p, m['accent'], 'Leg', math.cos(a) * 0.22, math.sin(a) * 0.22, 0.0, 0.06, 0.06, 0.40, bevel=0.012, rot=(0, 0, a))
    torus(p, m['accent'], 'Ring', 0, 0, 0.16, 0.20, 0.02)
    cyl(p, m['primary'], 'Seat', 0, 0, 0.40, 0.32, 0.07, bevel=0.022)
    cyl(p, m['liquid'], 'Dot', 0, 0, 0.47, 0.08, 0.01, bevel=0.004)


def build_f02(m):  # 筆筒 1x1 L
    p = add_empty('PenHolder')
    cyl(p, m['primary'], 'Cup', 0, 0, 0.0, 0.19, 0.30, bevel=0.02)
    torus(p, m['accent'], 'Rim', 0, 0, 0.29, 0.19, 0.018)
    cyl(p, m['liquid'], 'Pen1', -0.05, 0.02, 0.18, 0.022, 0.26, rot=(0.15, -0.12, 0))
    cyl(p, m['accent'], 'Pen2', 0.06, -0.02, 0.18, 0.020, 0.24, rot=(-0.12, 0.16, 0))
    cyl(p, m['marks'], 'Ruler', 0.0, 0.05, 0.18, 0.028, 0.28, rot=(-0.1, 0, 0.3))


def build_f03(m):  # 試管架 1x1 L
    p = add_empty('TubeRack')
    box(p, m['primary'], 'Base', 0, 0, 0.0, 0.68, 0.28, 0.05, bevel=0.012)
    for sx in (-0.28, 0.28):
        box(p, m['accent'], 'Post', sx, 0, 0.05, 0.05, 0.12, 0.26, bevel=0.01)
    box(p, m['primary'], 'TopBar', 0, 0, 0.28, 0.64, 0.14, 0.04, bevel=0.01)
    for i, x in enumerate((-0.18, -0.06, 0.06, 0.18)):
        cyl(p, m['glass'], 'Tube', x, 0, 0.06, 0.036, 0.36, open_ends=True)
        cyl(p, m['liquid'], 'Reagent', x, 0, 0.065, 0.030, 0.16 + 0.03 * (i % 2))


def build_f04(m):  # 軟木墊 1x1 L
    p = add_empty('CorkMat')
    cyl(p, m['primary'], 'CorkDisk', 0, 0, 0.0, 0.38, 0.05, bevel=0.015)
    torus(p, m['accent'], 'EdgeTrim', 0, 0, 0.03, 0.37, 0.016)
    cyl(p, m['liquid'], 'Gem', 0.12, -0.10, 0.05, 0.06, 0.04, bevel=0.01)


def build_f05(m):  # 幼苗盆 1x1 M
    p = add_empty('SproutPot')
    cone(p, m['primary'], 'Pot', 0, 0, 0.0, 0.20, 0.26, 0.30)
    torus(p, m['accent'], 'PotRim', 0, 0, 0.30, 0.26, 0.025)
    cyl(p, m['accent'], 'Soil', 0, 0, 0.26, 0.23, 0.04)
    cyl(p, m['liquid'], 'Stem', 0, 0, 0.30, 0.024, 0.32)
    for s, rot in ((-1, 0.5), (1, -0.5)):
        sphere(p, m['liquid'], 'Leaf', s * 0.12, 0, 0.60, 0.12, scale=(1.3, 0.7, 0.35))


def build_f06(m):  # 白瓷杯 1x1 L
    p = add_empty('CeramicMug')
    cyl(p, m['marks'], 'Saucer', 0, 0, 0.0, 0.28, 0.03, bevel=0.012)
    cyl(p, m['primary'], 'Mug', 0, 0, 0.03, 0.17, 0.28, bevel=0.02)
    torus(p, m['accent'], 'Handle', 0.18, 0, 0.17, 0.08, 0.022, rot=(math.pi / 2, 0, 0))
    cyl(p, m['liquid'], 'Tea', 0, 0, 0.28, 0.14, 0.02)


def build_f07(m):  # 筆記簿 1x1 L
    p = add_empty('Notebook')
    box(p, m['primary'], 'CoverBottom', 0, 0, 0.0, 0.66, 0.52, 0.05, bevel=0.012)
    box(p, m['marks'], 'Pages', 0, 0, 0.05, 0.60, 0.46, 0.06, bevel=0.008)
    box(p, m['accent'], 'Spine', -0.31, 0, 0.0, 0.06, 0.52, 0.12, bevel=0.01)
    box(p, m['liquid'], 'Bookmark', 0.15, -0.26, 0.06, 0.06, 0.10, 0.02, bevel=0.004)


def build_f08(m):  # 小黑板 2x1 M
    p = add_empty('Chalkboard')
    for sx in (-0.72, 0.72):
        box(p, m['accent'], 'Leg', sx, 0, 0.0, 0.09, 0.44, 0.12, bevel=0.015)
        box(p, m['accent'], 'Post', sx, 0, 0.12, 0.08, 0.08, 0.96, bevel=0.012)
    box(p, m['primary'], 'Frame', 0, 0, 0.34, 1.56, 0.10, 0.76, bevel=0.018)
    box(p, m['accent'], 'Board', 0, -0.04, 0.40, 1.40, 0.04, 0.64, bevel=0.006)
    box(p, m['marks'], 'ChalkFormula', -0.22, -0.065, 0.68, 0.55, 0.02, 0.05, bevel=0.003)
    box(p, m['liquid'], 'HighlightNote', 0.32, -0.065, 0.56, 0.28, 0.02, 0.06, bevel=0.003)


def build_f09(m):  # 木矮櫃 2x1 M
    p = add_empty('LowCabinet')
    box(p, m['primary'], 'Body', 0, 0, 0.08, 1.76, 0.80, 0.74, bevel=0.025)
    for sx in (-0.76, 0.76):
        for sy in (-0.30, 0.30):
            cyl(p, m['accent'], 'Foot', sx, sy, 0.0, 0.06, 0.08)
    for sx in (-0.42, 0.42):
        box(p, m['accent'], 'Door', sx, -0.40, 0.15, 0.76, 0.04, 0.58, bevel=0.012)
        sphere(p, m['liquid'], 'Knob', sx * 0.35, -0.44, 0.44, 0.035)


def build_f10(m):  # 砂時計 1x1 L
    p = add_empty('Hourglass')
    cyl(p, m['primary'], 'Base', 0, 0, 0.0, 0.24, 0.05, bevel=0.012)
    cyl(p, m['primary'], 'Cap', 0, 0, 0.42, 0.24, 0.05, bevel=0.012)
    for a in (0, 2.094, 4.188):
        cyl(p, m['accent'], 'Pillar', math.cos(a) * 0.19, math.sin(a) * 0.19, 0.05, 0.022, 0.37)
    cone(p, m['glass'], 'LowerGlass', 0, 0, 0.05, 0.14, 0.02, 0.18)
    cone(p, m['glass'], 'UpperGlass', 0, 0, 0.23, 0.02, 0.14, 0.19)
    cone(p, m['liquid'], 'Sand', 0, 0, 0.055, 0.11, 0.01, 0.11)


def build_f11(m):  # 毛氈墊 2x1 L
    p = add_empty('FeltRug')
    box(p, m['primary'], 'Mat', 0, 0, 0.0, 1.82, 0.86, 0.04, bevel=0.018)
    box(p, m['accent'], 'Border', 0, 0, 0.035, 1.62, 0.68, 0.015, bevel=0.006)
    cyl(p, m['liquid'], 'AtomBadge', 0, 0, 0.048, 0.12, 0.015)


def build_f12(m):  # 滴瓶組 1x1 L
    p = add_empty('DropperSet')
    box(p, m['primary'], 'Tray', 0, 0, 0.0, 0.72, 0.56, 0.05, bevel=0.015)
    for i, (x, y) in enumerate(((-0.18, -0.06), (0.0, 0.06), (0.18, -0.06))):
        cyl(p, m['glass'], 'Bottle', x, y, 0.05, 0.085, 0.22, open_ends=True)
        cyl(p, m['liquid'], 'Fluid', x, y, 0.055, 0.075, 0.12 + 0.02 * i)
        cyl(p, m['accent'], 'Cap', x, y, 0.27, 0.045, 0.06)
        cyl(p, m['accent'], 'Bulb', x, y, 0.33, 0.03, 0.08)


def build_lamp(m):  # 蘑菇檯燈 1x1 M
    p = add_empty('MushroomLamp')
    cyl(p, m['accent'], 'Base', 0, 0, 0.0, 0.24, 0.06, bevel=0.018)
    cyl(p, m['accent'], 'Stem', 0, 0, 0.06, 0.07, 0.42)
    cone(p, m['primary'], 'Cap', 0, 0, 0.42, 0.38, 0.14, 0.26)
    torus(p, m['liquid'], 'GlowRing', 0, 0, 0.43, 0.30, 0.035)
    for a in (0, 2.1, 4.2):
        sphere(p, m['marks'], 'Spot', math.cos(a) * 0.20, math.sin(a) * 0.20, 0.56, 0.045)


def build_trolley(m):  # 試劑推車 1x1 M
    p = add_empty('ReagentTrolley')
    for sx in (-0.34, 0.34):
        for sy in (-0.34, 0.34):
            cyl(p, m['accent'], 'Wheel', sx, sy, 0.0, 0.05, 0.06, rot=(math.pi / 2, 0, 0))
            cyl(p, m['accent'], 'Post', sx, sy, 0.06, 0.035, 0.86)
    for z in (0.14, 0.50, 0.84):
        box(p, m['primary'], 'Shelf', 0, 0, z, 0.78, 0.78, 0.05, bevel=0.014)
    for x in (-0.14, 0.12):
        cyl(p, m['glass'], 'Bottle', x, 0, 0.89, 0.08, 0.18, open_ends=True)
        cyl(p, m['liquid'], 'Fluid', x, 0, 0.895, 0.07, 0.11)


def build_scope(m):  # 顯微鏡 1x1 M
    p = add_empty('Microscope')
    box(p, m['primary'], 'Base', 0, 0, 0.0, 0.54, 0.62, 0.08, bevel=0.02)
    box(p, m['accent'], 'Arm', 0, 0.18, 0.08, 0.12, 0.14, 0.56, bevel=0.016)
    box(p, m['accent'], 'Stage', 0, -0.04, 0.34, 0.34, 0.32, 0.04, bevel=0.01)
    cyl(p, m['liquid'], 'LampSpot', 0, -0.04, 0.08, 0.07, 0.04)
    cyl(p, m['primary'], 'BodyTube', 0, -0.02, 0.44, 0.075, 0.34, rot=(0.3, 0, 0))
    cyl(p, m['accent'], 'Eyepiece', 0, 0.08, 0.74, 0.048, 0.14, rot=(0.3, 0, 0))


def build_titrate(m):  # 滴定台 2x1 M
    p = add_empty('TitrationStand')
    box(p, m['primary'], 'Bench', 0, 0, 0.0, 1.82, 0.86, 0.10, bevel=0.02)
    box(p, m['accent'], 'StandBase', -0.35, 0.08, 0.10, 0.42, 0.36, 0.04, bevel=0.01)
    cyl(p, m['accent'], 'Rod', -0.45, 0.18, 0.14, 0.025, 0.92)
    box(p, m['accent'], 'Clamp', -0.34, 0.10, 0.76, 0.24, 0.06, 0.04, bevel=0.008)
    cyl(p, m['glass'], 'Burette', -0.24, 0.05, 0.38, 0.03, 0.68, open_ends=True)
    cyl(p, m['liquid'], 'Titrant', -0.24, 0.05, 0.42, 0.022, 0.42)
    cone(p, m['glass'], 'Erlenmeyer', -0.24, 0.05, 0.14, 0.13, 0.04, 0.19)
    cyl(p, m['liquid'], 'Indicator', -0.24, 0.05, 0.145, 0.11, 0.06)
    box(p, m['marks'], 'Tile', 0.40, -0.05, 0.10, 0.46, 0.34, 0.03, bevel=0.008)


def build_sink(m):  # 陶瓷洗槽 2x1 M
    p = add_empty('CeramicSink')
    box(p, m['primary'], 'Cabinet', 0, 0, 0.0, 1.82, 0.86, 0.72, bevel=0.024)
    box(p, m['marks'], 'BasinRim', 0, -0.02, 0.72, 1.76, 0.80, 0.12, bevel=0.02)
    box(p, m['accent'], 'BasinWell', 0, -0.04, 0.79, 1.24, 0.56, 0.06, bevel=0.01)
    cyl(p, m['accent'], 'FaucetPost', -0.45, 0.26, 0.84, 0.04, 0.22)
    box(p, m['accent'], 'Spout', -0.45, 0.16, 1.02, 0.06, 0.22, 0.06, bevel=0.01)
    cyl(p, m['liquid'], 'WaterDrop', -0.45, 0.07, 0.86, 0.025, 0.12)


def build_shelf(m):  # 標本架 2x1 H
    p = add_empty('SpecimenShelf')
    for sx in (-0.82, 0.82):
        box(p, m['accent'], 'Side', sx, 0, 0.0, 0.10, 0.78, 2.24, bevel=0.018)
    box(p, m['primary'], 'Back', 0, 0.34, 0.0, 1.72, 0.08, 2.24, bevel=0.015)
    for z in (0.14, 0.82, 1.50, 2.16):
        box(p, m['primary'], 'Plank', 0, 0, z, 1.66, 0.74, 0.07, bevel=0.014)
    for i, (x, z) in enumerate(((-0.4, 0.89), (0.2, 0.89), (-0.25, 1.57), (0.35, 1.57))):
        cyl(p, m['glass'], 'Jar', x, -0.04, z, 0.11, 0.28, open_ends=True)
        cyl(p, m['liquid'], 'Sample', x, -0.04, z + 0.01, 0.09, 0.15)


def build_sofa(m):  # 雲朵沙發 2x1 M
    p = add_empty('CloudSofa')
    for sx in (-0.74, 0.74):
        for sy in (-0.28, 0.28):
            cyl(p, m['accent'], 'Leg', sx, sy, 0.0, 0.06, 0.12)
    box(p, m['primary'], 'Seat', 0, -0.04, 0.12, 1.74, 0.74, 0.26, bevel=0.06)
    box(p, m['primary'], 'Backrest', 0, 0.26, 0.34, 1.72, 0.24, 0.48, bevel=0.06)
    for sx in (-0.76, 0.76):
        box(p, m['accent'], 'Armrest', sx, -0.04, 0.26, 0.22, 0.70, 0.32, bevel=0.05)
    box(p, m['liquid'], 'Pillow', -0.45, 0.08, 0.38, 0.34, 0.18, 0.28, bevel=0.05, rot=(0.2, 0, 0.15))


def build_cabinet(m):  # 藥品櫃 2x1 H
    p = add_empty('ReagentCabinet')
    box(p, m['primary'], 'Carcass', 0, 0, 0.0, 1.80, 0.82, 2.30, bevel=0.024)
    for sx in (-0.43, 0.43):
        box(p, m['accent'], 'LowerDoor', sx, -0.41, 0.08, 0.80, 0.05, 0.92, bevel=0.014)
        box(p, m['glass'], 'UpperGlass', sx, -0.40, 1.08, 0.76, 0.04, 1.08, bevel=0.008)
    for x in (-0.42, 0.0, 0.42):
        cyl(p, m['liquid'], 'Bottle', x, -0.10, 1.24, 0.10, 0.28)


def build_prism(m):  # 光譜儀 2x1 M
    p = add_empty('Spectrometer')
    box(p, m['primary'], 'Deck', 0, 0, 0.0, 1.78, 0.84, 0.16, bevel=0.024)
    box(p, m['accent'], 'Housing', -0.25, 0.04, 0.16, 0.98, 0.62, 0.44, bevel=0.025)
    cyl(p, m['accent'], 'Collimator', 0.46, 0.0, 0.36, 0.10, 0.42, rot=(0, math.pi / 2, 0))
    box(p, m['liquid'], 'SpectrumScreen', -0.25, -0.28, 0.24, 0.68, 0.04, 0.28, bevel=0.008)
    cone(p, m['glass'], 'Prism', -0.25, 0.04, 0.62, 0.18, 0.02, 0.22, verts=3)


def build_hood(m):  # 通風櫃 3x1 H
    p = add_empty('FumeHood')
    box(p, m['primary'], 'BaseCab', 0, 0, 0.0, 2.82, 0.88, 0.84, bevel=0.025)
    box(p, m['primary'], 'TopHood', 0, 0, 2.02, 2.82, 0.88, 0.44, bevel=0.025)
    for sx in (-1.30, 1.30):
        box(p, m['accent'], 'SideWall', sx, 0, 0.84, 0.20, 0.86, 1.18, bevel=0.018)
    box(p, m['accent'], 'BackWall', 0, 0.36, 0.84, 2.42, 0.14, 1.18, bevel=0.012)
    box(p, m['glass'], 'Sash', 0, -0.38, 1.24, 2.40, 0.04, 0.78, bevel=0.006)
    cyl(p, m['liquid'], 'LampStrip', 0, 0.0, 1.96, 0.06, 1.80, rot=(0, math.pi / 2, 0))


def build_observatory(m):  # 星軌觀測台 2x2 H
    p = add_empty('Observatory')
    cyl(p, m['primary'], 'Plinth', 0, 0, 0.0, 0.86, 0.22, bevel=0.024)
    cyl(p, m['accent'], 'Column', 0, 0, 0.22, 0.34, 0.96, bevel=0.02)
    torus(p, m['accent'], 'OuterRing', 0, 0, 1.66, 0.62, 0.055, rot=(0.45, 0.2, 0))
    torus(p, m['primary'], 'InnerRing', 0, 0, 1.66, 0.46, 0.045, rot=(-0.55, 0.4, 0.2))
    sphere(p, m['liquid'], 'StarCore', 0, 0, 1.66, 0.20)
    cyl(p, m['glass'], 'LensTube', 0.18, -0.22, 1.36, 0.12, 0.86, rot=(1.0, 0, -0.4), open_ends=True)


def build_wear_a1(m):  # 護目鏡 Face
    p = add_empty('Goggles')
    for sx in (-0.11, 0.11):
        torus(p, m['primary'], 'Frame', sx, -0.02, 0.0, 0.09, 0.022, rot=(math.pi / 2, 0, 0))
        cyl(p, m['glass'], 'Lens', sx, -0.02, 0.0, 0.08, 0.015, rot=(math.pi / 2, 0, 0))
    box(p, m['accent'], 'Bridge', 0, -0.02, 0.01, 0.08, 0.03, 0.025, bevel=0.005)
    sphere(p, m['liquid'], 'SideGem', 0.21, 0.0, 0.0, 0.024)


def build_wear_a2(m):  # 貓耳帽 Head
    p = add_empty('CatCap')
    sphere(p, m['primary'], 'CapDome', 0, 0, 0.0, 0.30, scale=(1.02, 1.02, 0.65))
    box(p, m['accent'], 'Brim', 0, -0.20, -0.06, 0.38, 0.22, 0.04, bevel=0.012)
    for sx in (-0.16, 0.16):
        cone(p, m['primary'], 'Ear', sx, 0.02, 0.14, 0.09, 0.01, 0.18)
        cone(p, m['liquid'], 'InnerEar', sx, 0.0, 0.15, 0.05, 0.005, 0.12)


def build_wear_a3(m):  # 葉芽髮夾 Head
    p = add_empty('SproutClip')
    box(p, m['accent'], 'Clip', 0, 0, 0.0, 0.14, 0.04, 0.03, bevel=0.006)
    cyl(p, m['primary'], 'Stem', 0, 0, 0.03, 0.018, 0.16)
    sphere(p, m['liquid'], 'LeafL', -0.07, 0, 0.19, 0.07, scale=(1.3, 0.7, 0.35))
    sphere(p, m['primary'], 'LeafR', 0.07, 0, 0.19, 0.07, scale=(1.3, 0.7, 0.35))


def build_wear_a4(m):  # 實驗袍 Body
    p = add_empty('LabCoat')
    cone(p, m['primary'], 'CoatTorso', 0, 0, -0.22, 0.26, 0.21, 0.44)
    box(p, m['accent'], 'Lapel', 0, -0.20, -0.02, 0.18, 0.05, 0.26, bevel=0.01)
    box(p, m['liquid'], 'Badge', 0.12, -0.22, 0.04, 0.06, 0.02, 0.08, bevel=0.004)


def build_wear_a5(m):  # 星砂背包 Back
    p = add_empty('StarBackpack')
    box(p, m['primary'], 'Pack', 0, 0.14, 0.0, 0.34, 0.20, 0.38, bevel=0.04)
    box(p, m['accent'], 'Pocket', 0, 0.24, -0.06, 0.24, 0.08, 0.18, bevel=0.02)
    sphere(p, m['liquid'], 'StarCharm', 0, 0.29, 0.08, 0.055)


def build_wear_a6(m):  # 月桂冠 Head
    p = add_empty('LaurelCrown')
    torus(p, m['accent'], 'Band', 0, 0, 0.02, 0.30, 0.024)
    for i in range(8):
        ang = (i / 8.0) * math.pi * 2.0
        sphere(p, m['primary'], f'Leaf_{i}', math.cos(ang) * 0.31, math.sin(ang) * 0.31, 0.04, 0.06, scale=(1.2, 0.6, 0.4))
    sphere(p, m['liquid'], 'Crest', 0, -0.32, 0.06, 0.05)


def build_host(m):  # Stylized chibi scientist with Idle / Walk / Wave clips + Sockets
    root = add_empty('HostAvatar')
    body = add_empty('BodyRoot', parent=root, loc=(0, 0, 0.45))

    torso = cyl(body, m['primary'], 'Torso', 0, 0, -0.15, 0.18, 0.30, bevel=0.04)
    head = sphere(body, m['skin'], 'Head', 0, 0, 0.48, 0.28)
    hair = sphere(head, m['accent'], 'HairCap', 0, 0.03, 0.06, 0.285, scale=(1.0, 1.0, 0.92))

    for s in (-1, 1):
        sphere(head, m['eye'], 'Eye', 0.105 * s, -0.255, 0.0, 0.026)
        sphere(head, m['blush'], 'Blush', 0.155 * s, -0.23, -0.065, 0.046, scale=(1.0, 0.35, 0.55))

    arm_l = cyl(body, m['skin'], 'ArmL', -0.22, 0, -0.04, 0.055, 0.22, bevel=0.03)
    arm_r = cyl(body, m['skin'], 'ArmR', 0.22, 0, -0.04, 0.055, 0.22, bevel=0.03)
    leg_l = cyl(body, m['accent'], 'LegL', -0.09, 0, -0.45, 0.075, 0.26, bevel=0.03)
    leg_r = cyl(body, m['accent'], 'LegR', 0.09, 0, -0.45, 0.075, 0.26, bevel=0.03)

    add_empty('Socket_Head', parent=head, loc=(0, 0, 0.28))
    add_empty('Socket_Face', parent=head, loc=(0, -0.27, 0.0))
    add_empty('Socket_Body', parent=torso, loc=(0, 0, 0.15))
    add_empty('Socket_Back', parent=torso, loc=(0, 0.12, 0.16))

    # Build 3 NLA actions: Idle, Walk, Wave
    def set_pose(frame, bob=0.0, leg_ang=0.0, arm_r_rot=(0, 0, 0), arm_l_rot=(0, 0, 0)):
        body.location = (0, 0, 0.45 + bob)
        body.keyframe_insert('location', frame=frame)
        leg_l.rotation_euler = Euler((leg_ang, 0, 0))
        leg_r.rotation_euler = Euler((-leg_ang, 0, 0))
        leg_l.keyframe_insert('rotation_euler', frame=frame)
        leg_r.keyframe_insert('rotation_euler', frame=frame)
        arm_l.rotation_euler = Euler(arm_l_rot)
        arm_r.rotation_euler = Euler(arm_r_rot)
        arm_l.keyframe_insert('rotation_euler', frame=frame)
        arm_r.keyframe_insert('rotation_euler', frame=frame)

    def make_clip(name, keyframes):
        for ob in (body, leg_l, leg_r, arm_l, arm_r):
            ob.animation_data_clear()
        for f, kw in keyframes:
            set_pose(f, **kw)
        # Push into NLA strip on each animated object under shared action name
        # Note: in glTF export, active action or NLA tracks with same clip name merge into one glTF animation.
        for idx, ob in enumerate((body, leg_l, leg_r, arm_l, arm_r)):
            if ob.animation_data and ob.animation_data.action:
                act = ob.animation_data.action
                act.name = f'{name}_{idx}'
                track = ob.animation_data.nla_tracks.new()
                track.name = name
                strip = track.strips.new(name, 1, act)
                strip.action_frame_end = keyframes[-1][0]
                ob.animation_data.action = None

    # Actually let's bake cleanly via NLA track per clip using a shared helper:
    actions_by_clip = {}
    clips = [
        ('Idle', [(1, {'bob': 0.0}), (15, {'bob': 0.025}), (30, {'bob': 0.0})]),
        ('Walk', [
            (1, {'bob': 0.0, 'leg_ang': 0.0, 'arm_l_rot': (0, -0.2, 0), 'arm_r_rot': (0, 0.2, 0)}),
            (8, {'bob': 0.03, 'leg_ang': 0.45, 'arm_l_rot': (-0.4, -0.2, 0), 'arm_r_rot': (0.4, 0.2, 0)}),
            (16, {'bob': 0.0, 'leg_ang': 0.0, 'arm_l_rot': (0, -0.2, 0), 'arm_r_rot': (0, 0.2, 0)}),
            (24, {'bob': 0.03, 'leg_ang': -0.45, 'arm_l_rot': (0.4, -0.2, 0), 'arm_r_rot': (-0.4, 0.2, 0)}),
            (32, {'bob': 0.0, 'leg_ang': 0.0, 'arm_l_rot': (0, -0.2, 0), 'arm_r_rot': (0, 0.2, 0)}),
        ]),
        ('Wave', [
            (1, {'bob': 0.0, 'arm_r_rot': (0, 0.2, 0)}),
            (8, {'bob': 0.02, 'arm_r_rot': (0, 2.3, 0.2)}),
            (16, {'bob': 0.02, 'arm_r_rot': (0, 2.7, -0.2)}),
            (24, {'bob': 0.02, 'arm_r_rot': (0, 2.3, 0.2)}),
            (32, {'bob': 0.0, 'arm_r_rot': (0, 0.2, 0)}),
        ]),
    ]
    for ob in (body, leg_l, leg_r, arm_l, arm_r):
        ob.animation_data_create()
    for clip_name, frames in clips:
        for ob in (body, leg_l, leg_r, arm_l, arm_r):
            ob.animation_data.action = None
        for f, kw in frames:
            set_pose(f, **kw)
        for ob in (body, leg_l, leg_r, arm_l, arm_r):
            act = ob.animation_data.action
            track = ob.animation_data.nla_tracks.new()
            track.name = clip_name
            track.strips.new(clip_name, 1, act)
            ob.animation_data.action = None


BUILDERS = {
    'bench.glb': build_bench,
    'f01.glb': build_f01,
    'f02.glb': build_f02,
    'f03.glb': build_f03,
    'f04.glb': build_f04,
    'f05.glb': build_f05,
    'f06.glb': build_f06,
    'f07.glb': build_f07,
    'f08.glb': build_f08,
    'f09.glb': build_f09,
    'f10.glb': build_f10,
    'f11.glb': build_f11,
    'f12.glb': build_f12,
    'lamp.glb': build_lamp,
    'trolley.glb': build_trolley,
    'scope.glb': build_scope,
    'titrate.glb': build_titrate,
    'sink.glb': build_sink,
    'shelf.glb': build_shelf,
    'sofa.glb': build_sofa,
    'cabinet.glb': build_cabinet,
    'prism.glb': build_prism,
    'hood.glb': build_hood,
    'observatory.glb': build_observatory,
    'a1.glb': build_wear_a1,
    'a2.glb': build_wear_a2,
    'a3.glb': build_wear_a3,
    'a4.glb': build_wear_a4,
    'a5.glb': build_wear_a5,
    'a6.glb': build_wear_a6,
}

AO_TARGETS = {
    'bench.glb', 'lamp.glb', 'trolley.glb', 'scope.glb',
    'titrate.glb', 'sink.glb', 'shelf.glb', 'sofa.glb',
    'cabinet.glb', 'prism.glb', 'hood.glb', 'observatory.glb',
}


def apply_ao_bake(mats, res=512, samples=32):
    solid_mats = {mats['primary'], mats['accent'], mats['marks']}
    hidden_mats = {mats['glass'], mats['liquid']}
    solid_objs = []
    hidden_objs = []

    bpy.ops.object.select_all(action='DESELECT')
    for ob in list(bpy.context.scene.objects):
        if ob.type != 'MESH':
            continue
        mat = ob.active_material
        if mat in hidden_mats:
            ob.hide_render = True
            ob.hide_viewport = True
            hidden_objs.append(ob)
        elif mat in solid_mats:
            bpy.context.view_layer.objects.active = ob
            for mod in list(ob.modifiers):
                try:
                    bpy.ops.object.modifier_apply(modifier=mod.name)
                except RuntimeError:
                    ob.modifiers.remove(mod)
            solid_objs.append(ob)

    if not solid_objs:
        return

    # Shared non-overlapping UV0 atlas across all solid meshes
    bpy.ops.object.select_all(action='DESELECT')
    for ob in solid_objs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = solid_objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.025)
    bpy.ops.object.mode_set(mode='OBJECT')

    ao_img = bpy.data.images.new('AO_Map', width=res, height=res, alpha=False)
    ao_img.colorspace_settings.name = 'Non-Color'

    used_solid_mats = {ob.active_material for ob in solid_objs if ob.active_material}
    tex_nodes = {}
    for mat in used_solid_mats:
        nodes = mat.node_tree.nodes
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = ao_img
        nodes.active = tex
        tex_nodes[mat] = tex

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
    scene.render.bake.margin = 6
    scene.render.bake.use_clear = True

    bpy.ops.object.bake(type='AO')
    ao_img.pack()

    # Hook packed AO texture to glTF Material Output -> Occlusion (red channel)
    gltf_grp = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    gltf_grp.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')

    for mat, tex in tex_nodes.items():
        nt = mat.node_tree
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        grp_node = nt.nodes.new('ShaderNodeGroup')
        grp_node.node_tree = gltf_grp
        nt.links.new(tex.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Red'], grp_node.inputs['Occlusion'])

    for ob in hidden_objs:
        ob.hide_render = False
        ob.hide_viewport = False


for fname, builder in BUILDERS.items():
    reset_scene()
    mats = default_mats()
    builder(mats)
    if fname in AO_TARGETS:
        apply_ao_bake(mats, res=512, samples=32)
    export_glb(fname, with_anims=False)

reset_scene()
mats = default_mats()
build_host(mats)
export_glb('host.glb', with_anims=True)
print(f'Generated {len(BUILDERS) + 1} GLB assets in {OUT}')
