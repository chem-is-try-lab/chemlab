"""
Procedural Blender 4.3 asset generator for 微光化學室 (ChemLab).
Generates all furniture, wearables, and animated host character GLBs into assets/models/
with consistent material slots (mat_primary, mat_accent, mat_liquid, mat_glass, mat_marks),
bottom-center origin, +Y up / +Z forward export, bevels, and weighted normals.

Run from project root:
  blender --background --factory-startup --python-exit-code 1 --python blender_assets/build_catalog_models.py
"""
import math
import os
import bpy
from mathutils import Euler, Vector
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets' / 'models'
OUT.mkdir(parents=True, exist_ok=True)


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'


def make_mat(name, color, roughness=0.74, metallic=0.0, glow=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*color, 1.0)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Alpha'].default_value = alpha
    bsdf.inputs['Emission Color'].default_value = (*color, 1.0)
    bsdf.inputs['Emission Strength'].default_value = glow
    if alpha < 1.0:
        mat.surface_render_method = 'BLENDED'
        mat.use_backface_culling = False
    return mat


def default_mats():
    return {
        'primary': make_mat('mat_primary', (0.96, 0.87, 0.70), roughness=0.78),
        'accent': make_mat('mat_accent', (0.72, 0.48, 0.32), roughness=0.68),
        'liquid': make_mat('mat_liquid', (0.94, 0.56, 0.20), roughness=0.22, glow=0.28),
        'glass': make_mat('mat_glass', (0.76, 0.93, 0.99), roughness=0.12, alpha=0.24),
        'marks': make_mat('mat_marks', (0.98, 0.96, 0.90), roughness=0.68),
        'skin': make_mat('skin', (1.0, 0.86, 0.73), roughness=0.65),
        'eye': make_mat('eye', (0.23, 0.17, 0.17), roughness=0.30),
        'blush': make_mat('blush', (0.98, 0.56, 0.56), roughness=0.70),
        'brass': make_mat('mat_brass', (0.84, 0.67, 0.34), roughness=0.32, metallic=0.65),
        'liq_mint': make_mat('mat_liq_mint', (0.14, 0.72, 0.52), roughness=0.22, glow=0.22),
        'liq_sky': make_mat('mat_liq_sky', (0.14, 0.56, 0.90), roughness=0.22, glow=0.22),
        'liq_coral': make_mat('mat_liq_coral', (0.86, 0.24, 0.34), roughness=0.22, glow=0.22),
        'terracotta': make_mat('mat_terracotta', (0.82, 0.45, 0.32), roughness=0.76),
        'plant': make_mat('mat_plant', (0.36, 0.68, 0.46), roughness=0.72),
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


def box(parent, mat, name, x, y, z, sx, sy, sz, bevel=0.018, rot=(0, 0, 0), segments=3):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, y, z + sz / 2.0), rotation=rot)
    ob = bpy.context.object
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(mat, name, parent, bevel=bevel, segments=segments)


def cyl(parent, mat, name, x, y, z, r, h, verts=28, bevel=0.012, rot=(0, 0, 0), open_ends=False, segments=3):
    fill = 'NOTHING' if open_ends else 'NGON'
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=r, depth=h, end_fill_type=fill,
        location=(x, y, z + h / 2.0), rotation=rot
    )
    return finish_mesh(mat, name, parent, bevel=0.0 if open_ends else bevel, segments=segments)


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
        export_animations=with_anims,
        export_image_format='JPEG',
        export_jpeg_quality=88,
    )


def build_bench(m):  # Handcrafted clear-top ACNH diorama lab bench 2x1 M (<= 8k tris)
    p = add_empty('Bench')
    # Smoothly rounded wooden legs + warm satin brass foot caps + crossbars
    for sx in (-0.80, 0.80):
        for sy in (-0.33, 0.33):
            cyl(p, m['brass'], 'FootPad', sx, sy, 0.0, 0.062, 0.036, verts=14, bevel=0.008, segments=2)
            box(p, m['accent'], 'Leg', sx, sy, 0.036, 0.098, 0.098, 0.674, bevel=0.024, segments=2)
        box(p, m['accent'], 'SideRail', sx, 0.0, 0.14, 0.056, 0.64, 0.056, bevel=0.014, segments=2)
    box(p, m['accent'], 'BackCrossbar', 0, 0.30, 0.14, 1.58, 0.056, 0.056, bevel=0.014, segments=2)
    # Cozy paneled under-bench double drawer cabinet with satin brass bar handles
    box(p, m['primary'], 'DrawerBoxL', -0.42, -0.02, 0.48, 0.68, 0.72, 0.23, bevel=0.024, segments=3)
    box(p, m['accent'], 'DrawerFaceL', -0.42, -0.38, 0.52, 0.58, 0.034, 0.15, bevel=0.012, segments=2)
    box(p, m['brass'], 'DrawerHandleL', -0.42, -0.41, 0.59, 0.22, 0.028, 0.028, bevel=0.008, segments=2)
    box(p, m['primary'], 'DrawerBoxR', 0.42, -0.02, 0.48, 0.68, 0.72, 0.23, bevel=0.024, segments=3)
    box(p, m['accent'], 'DrawerFaceR', 0.42, -0.38, 0.52, 0.58, 0.034, 0.15, bevel=0.012, segments=2)
    box(p, m['brass'], 'DrawerHandleR', 0.42, -0.41, 0.59, 0.22, 0.028, 0.028, bevel=0.008, segments=2)
    # Front apron recessed brass bezel & subtle status gem pip (keeps mat_liquid slot active)
    box(p, m['brass'], 'StatusBezel', 0.0, -0.39, 0.625, 0.095, 0.022, 0.052, bevel=0.006, segments=2)
    cyl(p, m['liquid'], 'StatusGem', 0.0, -0.405, 0.651, 0.018, 0.016, verts=14, rot=(math.pi / 2, 0, 0), bevel=0.004, segments=2)
    # Thick chunky beveled tabletop (CLEAR TOP for live on-bench experiments, top surface z = 0.80)
    box(p, m['primary'], 'Tabletop', 0, 0, 0.71, 1.94, 0.94, 0.09, bevel=0.030, segments=3)
    # Flush inlaid chemical-resistant work mat (recessed visually, top z = 0.801)
    box(p, m['accent'], 'WorkMat', 0, -0.02, 0.793, 1.66, 0.70, 0.008, bevel=0.003, segments=2)
    # Low beveled rear lip rail so placed apparatus never slide off the back edge
    box(p, m['accent'], 'RearLip', 0, 0.415, 0.80, 1.84, 0.055, 0.042, bevel=0.012, segments=2)
    for sx in (-0.82, 0.82):
        cyl(p, m['brass'], 'RailCap', sx, 0.415, 0.818, 0.022, 0.032, verts=12, bevel=0.004, segments=2)


def build_bench_extra(m):  # Expandable clear-top experiment bench 2x1 M with dual brass utility turrets
    p = add_empty('BenchExtra')
    for sx in (-0.80, 0.80):
        for sy in (-0.33, 0.33):
            cyl(p, m['brass'], 'FootCap', sx, sy, 0.0, 0.064, 0.042, verts=16, bevel=0.008, segments=2)
            box(p, m['accent'], 'Leg', sx, sy, 0.042, 0.094, 0.094, 0.668, bevel=0.022, segments=2)
        box(p, m['accent'], 'SideBar', sx, 0.0, 0.16, 0.052, 0.64, 0.052, bevel=0.012, segments=2)
    box(p, m['accent'], 'LowerShelf', 0, 0.0, 0.19, 1.56, 0.58, 0.042, bevel=0.012, segments=2)
    # Sleek center utility drawer + brass pull
    box(p, m['primary'], 'ApronFrame', 0, -0.02, 0.50, 1.48, 0.72, 0.21, bevel=0.022, segments=3)
    for dx in (-0.38, 0.38):
        box(p, m['accent'], 'DrawerPanel', dx, -0.38, 0.535, 0.62, 0.032, 0.135, bevel=0.010, segments=2)
        box(p, m['brass'], 'DrawerPull', dx, -0.405, 0.60, 0.20, 0.026, 0.026, bevel=0.008, segments=2)
    box(p, m['brass'], 'BadgeFrame', 0, -0.39, 0.635, 0.082, 0.022, 0.046, bevel=0.005, segments=2)
    cyl(p, m['liquid'], 'BadgeIndicator', 0, -0.404, 0.658, 0.017, 0.014, verts=14, rot=(math.pi / 2, 0, 0), bevel=0.003, segments=2)
    # Clear beveled tabletop (top z = 0.80)
    box(p, m['primary'], 'Tabletop', 0, 0, 0.71, 1.94, 0.94, 0.09, bevel=0.028, segments=3)
    box(p, m['accent'], 'SlateInlay', 0, -0.02, 0.793, 1.68, 0.70, 0.008, bevel=0.003, segments=2)
    # Rear brass gas/power utility rail + tiny corner turrets (keep center open for setups)
    box(p, m['accent'], 'RearRiser', 0, 0.415, 0.80, 1.84, 0.06, 0.048, bevel=0.012, segments=2)
    for sx in (-0.78, 0.78):
        cyl(p, m['brass'], 'TurretBase', sx, 0.41, 0.848, 0.042, 0.075, verts=16, bevel=0.008, segments=2)
        sphere(p, m['brass'], 'TurretCap', sx, 0.41, 0.935, 0.036, segs=12, rings=8)
        cyl(p, m['brass'], 'ValveKnob', sx + (0.048 if sx < 0 else -0.048), 0.37, 0.89, 0.018, 0.04, verts=12, rot=(math.pi / 2, 0, 0), bevel=0.004, segments=2)


def build_cupboard(m):  # Handcrafted tall open-front Apparatus & Chemical Cupboard 2x1 H (3 open shelves)
    p = add_empty('Cupboard')
    # Solid plinth base with beveled skirt
    box(p, m['accent'], 'BasePlinth', 0, 0, 0.0, 1.88, 0.62, 0.085, bevel=0.018, segments=2)
    # Lower paneled wooden storage cabinet (z = 0.085..0.70)
    box(p, m['primary'], 'LowerBody', 0, 0.01, 0.085, 1.84, 0.58, 0.615, bevel=0.022, segments=3)
    for dx in (-0.43, 0.43):
        box(p, m['accent'], 'DoorFrame', dx, -0.285, 0.145, 0.80, 0.030, 0.49, bevel=0.012, segments=2)
        box(p, m['primary'], 'DoorInset', dx, -0.295, 0.195, 0.66, 0.022, 0.39, bevel=0.008, segments=2)
    for hx in (-0.09, 0.09):
        cyl(p, m['brass'], 'DoorKnob', hx, -0.325, 0.42, 0.024, 0.036, verts=14, rot=(math.pi / 2, 0, 0), bevel=0.005, segments=2)
    # Lower counter ledge (top of shelf 0 = z 0.74)
    box(p, m['accent'], 'CounterLedge', 0, -0.01, 0.70, 1.92, 0.64, 0.042, bevel=0.012, segments=2)
    # Solid rear backplate + chamfered vertical side cheeks (leaves front wide open for owned 3D apparatus!)
    box(p, m['primary'], 'BackPanel', 0, 0.275, 0.74, 1.82, 0.055, 1.30, bevel=0.012, segments=2)
    for sx in (-0.88, 0.88):
        box(p, m['primary'], 'SideCheek', sx, 0.02, 0.74, 0.065, 0.54, 1.30, bevel=0.016, segments=2)
        # Slim beveled glass front-side viewing pilaster
        box(p, m['glass'], 'SideGlassStrip', sx, -0.235, 0.77, 0.022, 0.045, 1.24, bevel=0.004, segments=1)
        box(p, m['brass'], 'FrontTrim', sx, -0.258, 0.74, 0.036, 0.028, 1.30, bevel=0.006, segments=2)
    # 3 spacious open display shelves (top surfaces at z = 0.74, 1.17, 1.60)
    for sz in (1.135, 1.565):
        box(p, m['accent'], 'ShelfBoard', 0, 0.02, sz, 1.72, 0.48, 0.035, bevel=0.010, segments=2)
        box(p, m['brass'], 'ShelfLip', 0, -0.222, sz + 0.008, 1.72, 0.018, 0.022, bevel=0.004, segments=2)
    # Subtle rear recessed glass reagent divider trim & glowing indicator strip on crown
    box(p, m['accent'], 'CrownHeader', 0, 0.0, 2.02, 1.92, 0.62, 0.062, bevel=0.018, segments=3)
    box(p, m['brass'], 'CrownTrim', 0, -0.295, 2.045, 1.76, 0.022, 0.026, bevel=0.006, segments=2)
    # Small brass emblem plate with subtle mat_liquid inlay on header center
    box(p, m['brass'], 'HeaderPlaque', 0, -0.305, 2.036, 0.34, 0.020, 0.038, bevel=0.006, segments=2)
    box(p, m['liquid'], 'HeaderInlay', 0, -0.316, 2.046, 0.24, 0.010, 0.016, bevel=0.003, segments=1)


def build_filter_set(m):  # Glass Funnel & Filter Stand apparatus 1x1 L
    p = add_empty('FilterSet')
    box(p, m['primary'], 'StandBase', 0, 0, 0.0, 0.62, 0.48, 0.046, bevel=0.015, segments=3)
    box(p, m['accent'], 'BasePad', 0.08, -0.02, 0.044, 0.34, 0.32, 0.014, bevel=0.005, segments=2)
    # Brass retort rod + bosshead + ring clamp
    cyl(p, m['brass'], 'RetortBaseNut', -0.18, 0.08, 0.046, 0.045, 0.032, verts=16, bevel=0.006, segments=2)
    cyl(p, m['brass'], 'RetortRod', -0.18, 0.08, 0.075, 0.017, 0.66, verts=14, bevel=0.004, segments=2)
    box(p, m['accent'], 'BossHead', -0.18, 0.08, 0.44, 0.068, 0.062, 0.056, bevel=0.010, segments=2)
    box(p, m['brass'], 'ClampArm', -0.04, 0.03, 0.455, 0.28, 0.024, 0.022, bevel=0.005, segments=2)
    torus(p, m['brass'], 'FunnelRing', 0.09, -0.02, 0.466, 0.095, 0.011)
    # Glass funnel + pleated filter paper cone + stem
    cone(p, m['glass'], 'FunnelCone', 0.09, -0.02, 0.415, 0.018, 0.125, 0.175, verts=26)
    torus(p, m['glass'], 'FunnelRim', 0.09, -0.02, 0.59, 0.126, 0.009)
    cone(p, m['marks'], 'FilterPaper', 0.09, -0.02, 0.435, 0.014, 0.112, 0.165, verts=20)
    cyl(p, m['glass'], 'FunnelStem', 0.09, -0.02, 0.28, 0.015, 0.145, verts=14, open_ends=True)
    # Receiving beaker underneath with glowing clear filtrate
    cyl(p, m['glass'], 'ReceiverBeaker', 0.09, -0.02, 0.058, 0.115, 0.24, verts=26, open_ends=True)
    torus(p, m['glass'], 'ReceiverLip', 0.09, -0.02, 0.298, 0.118, 0.009)
    cyl(p, m['liquid'], 'FiltrateLiq', 0.09, -0.02, 0.068, 0.102, 0.11, verts=24)
    # Glass stirring rod resting diagonally against rim
    cyl(p, m['marks'], 'StirRod', 0.21, -0.06, 0.44, 0.009, 0.34, verts=10, rot=(0.14, 0.34, 0))


def build_electro_cell(m):  # Electrolysis & Galvanic Cell with DC Power Unit 1x1 L
    p = add_empty('ElectroCell')
    box(p, m['primary'], 'TrayPlinth', 0, 0, 0.0, 0.78, 0.58, 0.045, bevel=0.015, segments=3)
    # Compact DC power supply block on left with brass dial & glowing terminal lamps
    box(p, m['accent'], 'PowerBox', -0.22, 0.04, 0.045, 0.28, 0.34, 0.26, bevel=0.018, segments=3)
    box(p, m['marks'], 'PowerFace', -0.22, -0.132, 0.08, 0.22, 0.018, 0.19, bevel=0.006, segments=2)
    cyl(p, m['brass'], 'VoltageDial', -0.26, -0.148, 0.18, 0.042, 0.024, verts=18, rot=(math.pi / 2, 0, 0), bevel=0.005, segments=2)
    cyl(p, m['liq_coral'], 'TermPos', -0.16, -0.146, 0.11, 0.018, 0.028, verts=12, rot=(math.pi / 2, 0, 0))
    cyl(p, m['liq_sky'], 'TermNeg', -0.28, -0.146, 0.11, 0.018, 0.028, verts=12, rot=(math.pi / 2, 0, 0))
    # Rectangular glass electrolytic tank on right
    box(p, m['glass'], 'CellWall', 0.17, 0.0, 0.048, 0.36, 0.30, 0.32, bevel=0.014, segments=2)
    box(p, m['liquid'], 'Electrolyte', 0.17, 0.0, 0.062, 0.31, 0.25, 0.21, bevel=0.008, segments=2)
    # Twin graphite electrodes + brass alligator clamps + inverted gas collection tubes
    for ex, tcol in ((0.08, m['liq_coral']), (0.26, m['liq_sky'])):
        cyl(p, m['accent'], 'Electrode', ex, 0.0, 0.085, 0.020, 0.34, verts=14, bevel=0.004, segments=2)
        cyl(p, m['brass'], 'Clamp', ex, 0.0, 0.40, 0.028, 0.042, verts=14, bevel=0.005, segments=2)
        cyl(p, m['glass'], 'GasTube', ex, 0.0, 0.22, 0.036, 0.30, verts=18, open_ends=True)
        sphere(p, m['glass'], 'GasTubeDome', ex, 0.0, 0.52, 0.036, scale=(1.0, 1.0, 0.65), segs=14, rings=8)
        cyl(p, tcol, 'LeadWire', (ex - 0.18) * 0.5 + 0.02, -0.08, 0.36, 0.009, 0.28, verts=10, rot=(0.35, 1.15, 0))


def build_reflux_rig(m):  # Reflux Condenser & Heating Mantle Rig 1x1 M
    p = add_empty('RefluxRig')
    box(p, m['primary'], 'RigBase', 0, 0, 0.0, 0.68, 0.56, 0.046, bevel=0.016, segments=3)
    # Brass retort stand & clamps
    cyl(p, m['brass'], 'StandRod', -0.22, 0.10, 0.046, 0.020, 1.18, verts=14, bevel=0.004, segments=2)
    for cz in (0.58, 0.96):
        box(p, m['accent'], 'Boss', -0.22, 0.10, cz, 0.068, 0.062, 0.056, bevel=0.010, segments=2)
        box(p, m['brass'], 'ClampArm', -0.09, 0.04, cz + 0.015, 0.26, 0.024, 0.022, bevel=0.005, segments=2)
    # Electric heating mantle bowl with brass dial
    cyl(p, m['accent'], 'MantleFoot', 0.05, -0.02, 0.046, 0.175, 0.045, verts=28, bevel=0.012, segments=2)
    cone(p, m['primary'], 'MantleShell', 0.05, -0.02, 0.088, 0.185, 0.160, 0.185, verts=28)
    torus(p, m['brass'], 'MantleRim', 0.05, -0.02, 0.273, 0.158, 0.016)
    cyl(p, m['brass'], 'TempKnob', 0.05, -0.195, 0.16, 0.028, 0.026, verts=16, rot=(math.pi / 2, 0, 0), bevel=0.005, segments=2)
    cyl(p, m['liq_coral'], 'PowerLed', 0.11, -0.196, 0.16, 0.010, 0.016, verts=10, rot=(math.pi / 2, 0, 0))
    # Round-bottom synthesis flask nestled in mantle
    sphere(p, m['glass'], 'SynthesisFlask', 0.05, -0.02, 0.31, 0.145, segs=22, rings=14)
    cyl(p, m['liquid'], 'ReactionLiq', 0.05, -0.02, 0.215, 0.122, 0.115, verts=22)
    cyl(p, m['glass'], 'FlaskNeck', 0.05, -0.02, 0.43, 0.040, 0.14, verts=18, open_ends=True)
    # Vertical Liebig/Graham reflux condenser jacket with inner spiral rings & water ports
    cyl(p, m['glass'], 'CondenserJacket', 0.05, -0.02, 0.57, 0.068, 0.54, verts=22, open_ends=True)
    torus(p, m['glass'], 'JacketBotCap', 0.05, -0.02, 0.57, 0.066, 0.011)
    torus(p, m['glass'], 'JacketTopCap', 0.05, -0.02, 1.11, 0.066, 0.011)
    for rz in (0.64, 0.72, 0.80, 0.88, 0.96, 1.04):
        torus(p, m['liq_sky'], f'Coil_{rz:.2f}', 0.05, -0.02, rz, 0.036, 0.008)
    for pz in (0.63, 1.05):
        cyl(p, m['glass'], 'WaterPort', 0.14, -0.02, pz, 0.014, 0.085, verts=12, rot=(0, math.pi / 2, 0))
    cyl(p, m['glass'], 'CondenserTop', 0.05, -0.02, 1.11, 0.026, 0.09, verts=16, open_ends=True)


def build_f01(m):  # Cozy tufted lab stool with splayed legs, brass ferrules & double footrest 1x1 L
    p = add_empty('Stool')
    for i in range(4):
        a = i * math.pi / 2.0 + math.pi / 4.0
        bx = math.cos(a) * 0.24
        by = math.sin(a) * 0.24
        tx = math.cos(a) * 0.18
        ty = math.sin(a) * 0.18
        cyl(p, m['brass'], f'FootFerrule_{i}', bx, by, 0.0, 0.042, 0.042, verts=14, bevel=0.006, segments=2)
        box(p, m['accent'], f'Leg_{i}', (bx + tx) * 0.5, (by + ty) * 0.5, 0.038, 0.068, 0.068, 0.365, bevel=0.02, rot=(0.08 * math.sin(a), -0.08 * math.cos(a), a), segments=2)
    torus(p, m['brass'], 'FootRingLow', 0, 0, 0.14, 0.215, 0.020)
    torus(p, m['accent'], 'UnderApron', 0, 0, 0.38, 0.26, 0.028)
    cyl(p, m['primary'], 'SeatBase', 0, 0, 0.39, 0.35, 0.085, verts=32, bevel=0.032, segments=3)
    sphere(p, m['primary'], 'SeatCrown', 0, 0, 0.455, 0.34, scale=(1.0, 1.0, 0.16), segs=28, rings=12)
    torus(p, m['accent'], 'SeatPiping', 0, 0, 0.468, 0.338, 0.016)
    cyl(p, m['liquid'], 'TuftButton', 0, 0, 0.495, 0.068, 0.018, verts=20, bevel=0.006, segments=2)


def build_f02(m):  # Beaker & Measuring Cylinder Set on beveled lab tray 1x1 L
    p = add_empty('BeakerCylinderSet')
    box(p, m['primary'], 'TrayBase', 0, 0, 0.0, 0.72, 0.50, 0.045, bevel=0.015, segments=3)
    box(p, m['accent'], 'TrayRim', 0, 0, 0.042, 0.64, 0.42, 0.012, bevel=0.005, segments=2)
    # Tall graduated measuring cylinder with hexagonal foot
    cyl(p, m['accent'], 'CylHexBase', -0.20, 0.06, 0.054, 0.115, 0.028, verts=6, bevel=0.006, segments=2)
    cyl(p, m['glass'], 'GradCylinder', -0.20, 0.06, 0.082, 0.048, 0.56, verts=22, open_ends=True)
    torus(p, m['glass'], 'CylRim', -0.20, 0.06, 0.642, 0.050, 0.008)
    cyl(p, m['liq_sky'], 'CylLiquid', -0.20, 0.06, 0.090, 0.039, 0.36, verts=20)
    for gz in (0.19, 0.29, 0.39, 0.49, 0.58):
        torus(p, m['marks'], f'CylMark_{gz:.2f}', -0.20, 0.06, gz, 0.049, 0.0035)
    # Medium spouted beaker with glass stirring rod
    cyl(p, m['glass'], 'BeakerMed', 0.05, 0.05, 0.054, 0.115, 0.29, verts=26, open_ends=True)
    torus(p, m['glass'], 'BeakerMedLip', 0.05, 0.05, 0.344, 0.118, 0.009)
    cyl(p, m['liquid'], 'BeakerMedLiq', 0.05, 0.05, 0.064, 0.102, 0.17, verts=24)
    for gz in (0.13, 0.20, 0.27):
        torus(p, m['marks'], f'MedMark_{gz:.2f}', 0.05, 0.05, gz, 0.116, 0.0035)
    cyl(p, m['marks'], 'StirRod', 0.08, 0.05, 0.12, 0.009, 0.38, verts=10, rot=(0.08, 0.22, 0))
    # Small beaker in front-right
    cyl(p, m['glass'], 'BeakerSmall', 0.24, -0.09, 0.054, 0.082, 0.19, verts=24, open_ends=True)
    torus(p, m['glass'], 'BeakerSmallLip', 0.24, -0.09, 0.244, 0.084, 0.008)
    cyl(p, m['liq_mint'], 'BeakerSmallLiq', 0.24, -0.09, 0.062, 0.072, 0.11, verts=22)


def build_f03(m):  # Deluxe 6-tube hardwood reagent rack with turned spindles & brass brackets 1x1 L
    p = add_empty('TubeRack')
    box(p, m['primary'], 'PlinthBase', 0, 0, 0.0, 0.78, 0.34, 0.052, bevel=0.016, segments=3)
    box(p, m['accent'], 'DripInlay', 0, 0, 0.048, 0.66, 0.22, 0.014, bevel=0.005)
    for sx in (-0.33, 0.33):
        cyl(p, m['brass'], f'PostFoot_{sx:.2f}', sx, 0, 0.05, 0.045, 0.04, verts=14)
        cyl(p, m['accent'], f'TurnedPost_{sx:.2f}', sx, 0, 0.09, 0.036, 0.24, verts=16, bevel=0.008)
        cyl(p, m['brass'], f'Bracket_{sx:.2f}', sx, 0, 0.31, 0.044, 0.035, verts=14)
    box(p, m['primary'], 'TopBridge', 0, 0, 0.33, 0.74, 0.18, 0.045, bevel=0.014, segments=3)
    liq_mats = [m['liquid'], m['liq_mint'], m['liq_sky'], m['liq_coral'], m['liquid'], m['liq_mint']]
    for i, x in enumerate((-0.22, -0.132, -0.044, 0.044, 0.132, 0.22)):
        cyl(p, m['glass'], f'Tube_{i}', x, 0, 0.07, 0.031, 0.38, verts=18, open_ends=True)
        torus(p, m['glass'], f'TubeLip_{i}', x, 0, 0.45, 0.032, 0.006)
        cyl(p, liq_mats[i], f'Reagent_{i}', x, 0, 0.078, 0.024, 0.14 + 0.035 * (i % 3), verts=16)
        if i % 2 == 0:
            cyl(p, m['accent'], f'Stopper_{i}', x, 0, 0.44, 0.026, 0.04, verts=14)


def build_f04(m):  # Porcelain Mortar & Pestle with crushed crystal reagent & watch glass 1x1 L
    p = add_empty('MortarPestle')
    box(p, m['accent'], 'WoodMat', 0, 0, 0.0, 0.68, 0.52, 0.036, bevel=0.014, segments=3)
    # Thick stoneware mortar bowl (base + tapered cup + rounded pouring rim)
    cyl(p, m['primary'], 'MortarFoot', -0.08, 0.02, 0.036, 0.145, 0.038, verts=28, bevel=0.012)
    cone(p, m['primary'], 'MortarWall', -0.08, 0.02, 0.072, 0.145, 0.215, 0.185, verts=32)
    torus(p, m['primary'], 'MortarLip', -0.08, 0.02, 0.258, 0.198, 0.028)
    cyl(p, m['marks'], 'MortarInnerRim', -0.08, 0.02, 0.235, 0.172, 0.022, verts=28)
    cone(p, m['liquid'], 'PowderMound', -0.08, 0.02, 0.205, 0.155, 0.030, 0.068, verts=22)
    # Angled pestle resting cleanly inside bowl
    cyl(p, m['marks'], 'PestleShaft', 0.02, 0.04, 0.18, 0.032, 0.34, verts=18, bevel=0.01, rot=(0.12, 0.58, 0.15))
    sphere(p, m['marks'], 'PestleKnob', 0.13, 0.02, 0.48, 0.044, segs=16, rings=10)
    # Watch glass holding crystal granules beside mortar
    cone(p, m['glass'], 'WatchGlass', 0.20, -0.11, 0.038, 0.065, 0.115, 0.028, verts=24)
    sphere(p, m['liq_sky'], 'CrystalSample', 0.20, -0.11, 0.064, 0.038, scale=(1.2, 0.9, 0.55), segs=12, rings=8)
    cyl(p, m['brass'], 'LabSpatula', 0.24, 0.14, 0.040, 0.011, 0.26, verts=10, rot=(math.pi / 2, 0, -0.55))


def build_f05(m):  # Fluted Botanical Terrarium Planter on Wooden Stand 1x1 M
    p = add_empty('BotanicalPlanter')
    for a in (0.785, 2.356, 3.927, 5.498):
        box(p, m['accent'], f'StandLeg_{a:.2f}', math.cos(a) * 0.20, math.sin(a) * 0.20, 0.0, 0.055, 0.055, 0.26, bevel=0.014, rot=(0, 0, a))
    box(p, m['accent'], 'StandCrossA', 0, 0, 0.14, 0.44, 0.055, 0.04, bevel=0.01)
    box(p, m['accent'], 'StandCrossB', 0, 0, 0.14, 0.055, 0.44, 0.04, bevel=0.01)
    cone(p, m['primary'], 'FlutedPot', 0, 0, 0.17, 0.18, 0.25, 0.30, verts=24)
    torus(p, m['brass'], 'PotCollar', 0, 0, 0.46, 0.255, 0.024)
    cyl(p, m['accent'], 'SoilMound', 0, 0, 0.43, 0.22, 0.04, verts=20)
    cyl(p, m['liquid'], 'MainStem', 0, 0, 0.47, 0.024, 0.26, verts=12)
    for i in range(6):
        ang = i * (math.pi * 2.0 / 6.0)
        sphere(p, m['liquid'], f'PetalOuter_{i}', math.cos(ang) * 0.13, math.sin(ang) * 0.13, 0.61, 0.095, scale=(1.35, 0.72, 0.38), segs=14, rings=8)
    for i in range(4):
        ang = i * (math.pi * 2.0 / 4.0) + 0.4
        sphere(p, m['liq_mint'], f'PetalInner_{i}', math.cos(ang) * 0.065, math.sin(ang) * 0.065, 0.70, 0.068, scale=(1.2, 0.75, 0.42), segs=12, rings=8)
    sphere(p, m['liquid'], 'CrownBud', 0, 0, 0.75, 0.048, segs=12, rings=8)


def build_f06(m):  # Spirit Burner, Iron Tripod, Wire Gauze & Heating Beaker 1x1 L
    p = add_empty('SpiritBurnerTripod')
    box(p, m['primary'], 'HeatTile', 0, 0, 0.0, 0.60, 0.60, 0.036, bevel=0.012, segments=2)
    # 3-legged splayed laboratory tripod stand
    for i in range(3):
        a = i * (math.pi * 2.0 / 3.0) + 0.5
        lx, ly = math.cos(a) * 0.19, math.sin(a) * 0.19
        cyl(p, m['accent'], f'TripodLeg_{i}', lx, ly, 0.036, 0.018, 0.34, verts=12, rot=(math.sin(a) * 0.18, -math.cos(a) * 0.18, 0))
    torus(p, m['accent'], 'TripodRing', 0, 0, 0.37, 0.165, 0.020)
    box(p, m['brass'], 'WireGauze', 0, 0, 0.388, 0.32, 0.32, 0.016, bevel=0.005, segments=2)
    # Glass alcohol spirit burner underneath tripod
    cyl(p, m['glass'], 'BurnerBody', 0, 0, 0.036, 0.095, 0.135, verts=22, bevel=0.02)
    cyl(p, m['liq_sky'], 'AlcoholFluid', 0, 0, 0.045, 0.082, 0.080, verts=20)
    cyl(p, m['brass'], 'WickCollar', 0, 0, 0.171, 0.034, 0.036, verts=16)
    cone(p, m['liquid'], 'BurnerFlame', 0, 0, 0.207, 0.034, 0.004, 0.115, verts=16)
    # Heating beaker resting on wire gauze
    cyl(p, m['glass'], 'TopBeaker', 0, 0, 0.404, 0.105, 0.23, verts=24, open_ends=True)
    torus(p, m['glass'], 'TopBeakerLip', 0, 0, 0.634, 0.108, 0.009)
    cyl(p, m['liq_coral'], 'HeatedSoln', 0, 0, 0.412, 0.094, 0.125, verts=22)


def build_f07(m):  # Digital Analytical Balance with weighing pan & draft shield 1x1 L
    p = add_empty('AnalyticalBalance')
    for sx in (-0.24, 0.24):
        for sy in (-0.26, 0.24):
            cyl(p, m['accent'], f'LevelFoot_{sx}_{sy}', sx, sy, 0.0, 0.036, 0.028, verts=14)
    box(p, m['primary'], 'BalanceBody', 0, 0.02, 0.028, 0.56, 0.60, 0.135, bevel=0.022, segments=3)
    # Angled front control console with glowing digital LCD readout
    box(p, m['accent'], 'ConsoleSlope', 0, -0.27, 0.055, 0.52, 0.16, 0.09, bevel=0.014, rot=(0.55, 0, 0))
    box(p, m['liquid'], 'DigitalReadout', -0.04, -0.33, 0.095, 0.28, 0.022, 0.068, bevel=0.004, rot=(0.55, 0, 0))
    for bx in (0.14, 0.20):
        box(p, m['brass'], f'TareBtn_{bx:.2f}', bx, -0.33, 0.098, 0.038, 0.024, 0.034, bevel=0.004, rot=(0.55, 0, 0))
    # Brushed steel circular weighing pan & glass wind draft shield enclosure
    cyl(p, m['brass'], 'PanStem', 0, 0.04, 0.163, 0.048, 0.045, verts=18)
    cyl(p, m['marks'], 'WeighPan', 0, 0.04, 0.208, 0.165, 0.024, verts=28, bevel=0.006)
    torus(p, m['accent'], 'PanGuard', 0, 0.04, 0.215, 0.172, 0.010)
    box(p, m['glass'], 'DraftBack', 0, 0.26, 0.165, 0.44, 0.02, 0.34, bevel=0.004)
    for sx in (-0.215, 0.215):
        box(p, m['glass'], f'DraftSide_{sx:.2f}', sx, 0.05, 0.165, 0.02, 0.42, 0.34, bevel=0.004)
    box(p, m['accent'], 'DraftFrameTop', 0, 0.05, 0.505, 0.46, 0.44, 0.028, bevel=0.008)
    # Calibration brass weight sitting on pan
    cyl(p, m['brass'], 'CalWeight', 0, 0.04, 0.232, 0.034, 0.064, verts=18, bevel=0.005)
    sphere(p, m['brass'], 'CalKnob', 0, 0.04, 0.308, 0.016, segs=12, rings=8)


def build_f08(m):  # Studio A-Frame Chalkboard Easel + Molecule Model 2x1 M
    p = add_empty('Chalkboard')
    for sx in (-0.72, 0.72):
        box(p, m['brass'], f'FootCap_{sx:.2f}', sx, -0.05, 0.0, 0.08, 0.10, 0.04, bevel=0.01)
        box(p, m['accent'], f'FrontPost_{sx:.2f}', sx, -0.04, 0.04, 0.075, 0.075, 1.18, bevel=0.014, rot=(0.08, 0, 0))
        box(p, m['accent'], f'RearProp_{sx:.2f}', sx, 0.18, 0.0, 0.065, 0.065, 1.05, bevel=0.012, rot=(-0.28, 0, 0))
    box(p, m['primary'], 'OuterFrame', 0, -0.04, 0.38, 1.62, 0.095, 0.80, bevel=0.020, rot=(0.08, 0, 0), segments=3)
    box(p, m['accent'], 'SlateSurface', 0, -0.08, 0.44, 1.44, 0.04, 0.66, bevel=0.006, rot=(0.08, 0, 0))
    box(p, m['primary'], 'ChalkLedge', 0, -0.14, 0.36, 1.56, 0.14, 0.042, bevel=0.01)
    box(p, m['marks'], 'Eraser', -0.45, -0.16, 0.40, 0.16, 0.06, 0.04, bevel=0.008)
    cyl(p, m['liquid'], 'Chalk1', -0.18, -0.16, 0.41, 0.014, 0.10, verts=10, rot=(0, math.pi / 2, 0.15))
    box(p, m['marks'], 'FormulaLine', -0.22, -0.105, 0.78, 0.62, 0.02, 0.05, bevel=0.003, rot=(0.08, 0, 0))
    sphere(p, m['liquid'], 'MolCenter', 0.56, -0.04, 1.24, 0.055, segs=14, rings=10)
    for ox, oz in ((-0.09, 0.04), (0.09, 0.04)):
        sphere(p, m['marks'], f'MolH_{ox:.2f}', 0.56 + ox, -0.04, 1.24 + oz, 0.036, segs=12, rings=8)


def build_f09(m):  # Apothecary Sideboard Cabinet with Brass Cup Pulls & Lower Bottle Rack 2x1 M
    p = add_empty('LowCabinet')
    for sx in (-0.76, 0.76):
        for sy in (-0.30, 0.30):
            cyl(p, m['brass'], f'FootCap_{sx}_{sy}', sx, sy, 0.0, 0.046, 0.035, verts=14)
            cyl(p, m['accent'], f'TaperLeg_{sx}_{sy}', sx, sy, 0.035, 0.052, 0.095, verts=14)
    box(p, m['primary'], 'BodyCase', 0, 0, 0.13, 1.76, 0.80, 0.62, bevel=0.024, segments=3)
    box(p, m['accent'], 'TopOverhang', 0, 0, 0.74, 1.88, 0.88, 0.075, bevel=0.022, segments=3)
    for sx in (-0.42, 0.42):
        box(p, m['accent'], f'Drawer_{sx:.2f}', sx, -0.40, 0.48, 0.76, 0.04, 0.21, bevel=0.012, segments=2)
        box(p, m['brass'], f'CupPull_{sx:.2f}', sx, -0.43, 0.58, 0.14, 0.03, 0.045, bevel=0.008)
        box(p, m['accent'], f'LowerDoor_{sx:.2f}', sx, -0.40, 0.18, 0.76, 0.04, 0.26, bevel=0.012, segments=2)
        sphere(p, m['brass'], f'DoorKnob_{sx:.2f}', sx * 0.25, -0.43, 0.32, 0.030, segs=12, rings=8)
    for bx, lmat in ((-0.56, m['liquid']), (-0.34, m['liq_sky']), (0.48, m['liq_coral'])):
        cyl(p, m['glass'], f'TopVial_{bx:.2f}', bx, 0.14, 0.815, 0.068, 0.19, verts=16, open_ends=True)
        cyl(p, lmat, f'TopVialLiq_{bx:.2f}', bx, 0.14, 0.822, 0.058, 0.11, verts=14)
        cyl(p, m['brass'], f'TopVialCap_{bx:.2f}', bx, 0.14, 1.005, 0.042, 0.036, verts=12)


def build_f10(m):  # Brass Laboratory Hourglass with Turned Plinths & Glass Bulbs 1x1 L
    p = add_empty('Hourglass')
    cyl(p, m['primary'], 'BasePlinth', 0, 0, 0.0, 0.25, 0.055, verts=28, bevel=0.016, segments=3)
    cyl(p, m['accent'], 'BaseStep', 0, 0, 0.045, 0.22, 0.022, verts=28, bevel=0.008)
    cyl(p, m['primary'], 'CapPlinth', 0, 0, 0.44, 0.25, 0.055, verts=28, bevel=0.016, segments=3)
    cyl(p, m['accent'], 'CapStep', 0, 0, 0.425, 0.22, 0.022, verts=28, bevel=0.008)
    for i, a in enumerate((0.4, 1.97, 3.54, 5.11)):
        px, py = math.cos(a) * 0.19, math.sin(a) * 0.19
        cyl(p, m['brass'], f'BrassRod_{i}', px, py, 0.06, 0.016, 0.37, verts=12)
        sphere(p, m['brass'], f'FinialTop_{i}', px, py, 0.505, 0.024, segs=10, rings=8)
    sphere(p, m['glass'], 'LowerBulb', 0, 0, 0.155, 0.13, scale=(1.0, 1.0, 0.85), segs=22, rings=14)
    sphere(p, m['glass'], 'UpperBulb', 0, 0, 0.34, 0.13, scale=(1.0, 1.0, 0.85), segs=22, rings=14)
    cone(p, m['liquid'], 'SandMound', 0, 0, 0.072, 0.105, 0.012, 0.095, verts=20)
    cyl(p, m['liquid'], 'SandStream', 0, 0, 0.16, 0.009, 0.13, verts=10)


def build_f11(m):  # Woven Fringe Rug + Plush Floor Pouf & Book Stack (replaces flat rectangle) 2x1 L
    p = add_empty('WovenRugLounge')
    box(p, m['primary'], 'RugBase', 0, 0, 0.0, 1.78, 0.90, 0.032, bevel=0.015, segments=2)
    box(p, m['accent'], 'InnerWeave', 0, 0, 0.026, 1.54, 0.70, 0.014, bevel=0.008)
    for sx in (-0.91, 0.91):
        for fy in (-0.34, -0.17, 0.0, 0.17, 0.34):
            box(p, m['marks'], f'Fringe_{sx}_{fy}', sx, fy, 0.004, 0.08, 0.055, 0.012, bevel=0.004)
    cyl(p, m['accent'], 'CozyPouf', -0.44, -0.04, 0.035, 0.28, 0.18, verts=24, bevel=0.045, segments=3)
    torus(p, m['primary'], 'PoufPiping', -0.44, -0.04, 0.20, 0.255, 0.018)
    sphere(p, m['liquid'], 'PoufButton', -0.44, -0.04, 0.22, 0.036, scale=(1.0, 1.0, 0.5), segs=12, rings=8)
    box(p, m['primary'], 'BookBot', 0.44, 0.08, 0.035, 0.34, 0.25, 0.06, bevel=0.01, rot=(0, 0, 0.14))
    box(p, m['liquid'], 'BookTop', 0.43, 0.07, 0.095, 0.30, 0.22, 0.05, bevel=0.01, rot=(0, 0, -0.18))


def build_f12(m):  # Apothecary Dropper Bottle Tray + Porcelain Crucible 1x1 L
    p = add_empty('DropperSet')
    box(p, m['primary'], 'Tray', 0, 0, 0.0, 0.78, 0.58, 0.046, bevel=0.016, segments=3)
    for sx in (-0.38, 0.38):
        cyl(p, m['brass'], f'TrayHandle_{sx:.2f}', sx, 0, 0.045, 0.016, 0.22, verts=12, rot=(math.pi / 2, 0, 0))
    liq_mats = [m['liquid'], m['liq_mint'], m['liq_sky'], m['liq_coral']]
    for i, (x, y) in enumerate(((-0.22, 0.09), (-0.06, -0.07), (0.10, 0.09), (0.24, -0.08))):
        cyl(p, m['glass'], f'Bottle_{i}', x, y, 0.046, 0.072, 0.20, verts=18, open_ends=True)
        cyl(p, liq_mats[i], f'Fluid_{i}', x, y, 0.052, 0.062, 0.105 + 0.018 * i, verts=16)
        cyl(p, m['brass'], f'Collar_{i}', x, y, 0.245, 0.042, 0.036, verts=14)
        cyl(p, m['accent'], f'PipetteBulb_{i}', x, y, 0.28, 0.028, 0.075, verts=14, bevel=0.01)
    cone(p, m['marks'], 'CrucibleBowl', -0.22, -0.11, 0.046, 0.065, 0.095, 0.09, verts=18)
    cyl(p, m['brass'], 'Spatula', 0.06, -0.16, 0.05, 0.011, 0.22, verts=10, rot=(math.pi / 2, 0, 0.3))


def build_lamp(m):  # Conical (Erlenmeyer) Flask Set — 3 unmistakable graduated flasks on tray 1x1 M
    p = add_empty('ConicalFlaskSet')
    box(p, m['primary'], 'TrayBase', 0, 0, 0.0, 0.80, 0.58, 0.055, bevel=0.018, segments=3)
    box(p, m['accent'], 'TrayInlay', 0, 0, 0.052, 0.70, 0.48, 0.014, bevel=0.006, segments=2)
    specs = [
        (-0.22, 0.04, 0.145, 0.042, 0.25, 0.17, m['liquid']),
        (0.03, 0.08, 0.175, 0.048, 0.31, 0.20, m['liq_mint']),
        (0.24, -0.09, 0.115, 0.036, 0.19, 0.14, m['liq_coral']),
    ]
    for idx, (x, y, r_b, r_n, h_c, h_n, lm) in enumerate(specs):
        cone(p, m['glass'], f'ErlenBody_{idx}', x, y, 0.066, r_b, r_n, h_c, verts=28)
        cyl(p, m['glass'], f'ErlenNeck_{idx}', x, y, 0.066 + h_c, r_n, h_n, verts=22, open_ends=True)
        torus(p, m['glass'], f'ErlenRim_{idx}', x, y, 0.066 + h_c + h_n, r_n + 0.006, 0.010)
        cone(p, lm, f'ErlenLiq_{idx}', x, y, 0.074, r_b * 0.86, r_b * 0.42, h_c * 0.62, verts=24)
        cyl(p, m['accent'], f'Stopper_{idx}', x, y, 0.066 + h_c + h_n - 0.015, r_n * 0.82, 0.055, verts=16, bevel=0.008)
        for m_frac in (0.35, 0.65):
            torus(p, m['marks'], f'Grad_{idx}_{m_frac}', x, y, 0.066 + h_c * m_frac, r_b + (r_n - r_b) * m_frac + 0.004, 0.004)


def build_beakers(m):  # Volumetric Flask Set — 3 long-neck calibrated bulbs on wooden stand 1x1 L
    p = add_empty('VolumetricFlaskSet')
    box(p, m['primary'], 'StandPlinth', 0, 0, 0.0, 0.82, 0.56, 0.055, bevel=0.018, segments=3)
    box(p, m['accent'], 'StandInlay', 0, 0, 0.052, 0.72, 0.46, 0.014, bevel=0.006, segments=2)
    specs = [
        (-0.24, 0.04, 0.125, 0.025, 0.36, m['liquid']),
        (0.0, 0.06, 0.155, 0.028, 0.44, m['liq_sky']),
        (0.24, -0.05, 0.105, 0.022, 0.30, m['liq_coral']),
    ]
    for idx, (x, y, rb, rn, hn, lm) in enumerate(specs):
        # Pear-shaped flat-bottom volumetric bulb + tall narrow neck + calibration mark + ground stopper
        sphere(p, m['glass'], f'VolBulb_{idx}', x, y, 0.066 + rb * 0.85, rb, scale=(1.0, 1.0, 0.86), segs=24, rings=16)
        cyl(p, m['glass'], f'VolNeck_{idx}', x, y, 0.066 + rb * 1.48, rn, hn, verts=18, open_ends=True)
        torus(p, m['glass'], f'VolLip_{idx}', x, y, 0.066 + rb * 1.48 + hn, rn + 0.007, 0.009)
        sphere(p, lm, f'VolLiq_{idx}', x, y, 0.066 + rb * 0.80, rb * 0.86, scale=(1.0, 1.0, 0.82), segs=22, rings=14)
        cyl(p, lm, f'VolLiqNeck_{idx}', x, y, 0.066 + rb * 1.38, rn * 0.74, hn * 0.56, verts=16)
        # Signature volumetric calibration ring
        torus(p, m['marks'], f'CalRing_{idx}', x, y, 0.066 + rb * 1.48 + hn * 0.56, rn + 0.004, 0.0055)
        cyl(p, m['accent'], f'GlassStopper_{idx}', x, y, 0.066 + rb * 1.48 + hn - 0.01, rn * 0.88, 0.052, verts=16, bevel=0.008)
        sphere(p, m['accent'], f'StopperKnob_{idx}', x, y, 0.066 + rb * 1.48 + hn + 0.058, rn * 1.15, scale=(1.2, 0.7, 1.0), segs=14, rings=10)


def build_trolley(m):  # Brass-Rail Chemical Trolley with Push Handle & Glassware 1x1 M
    p = add_empty('ReagentTrolley')
    for sx in (-0.34, 0.34):
        for sy in (-0.34, 0.34):
            cyl(p, m['accent'], f'Caster_{sx}_{sy}', sx, sy, 0.0, 0.052, 0.055, rot=(math.pi / 2, 0, 0))
            cyl(p, m['brass'], f'Post_{sx}_{sy}', sx, sy, 0.055, 0.034, 0.88, verts=16)
    cyl(p, m['brass'], 'PushHandle', 0, 0.37, 0.94, 0.026, 0.70, verts=12, rot=(0, math.pi / 2, 0))
    for z in (0.14, 0.50, 0.86):
        box(p, m['primary'], f'TrayDeck_{z:.2f}', 0, 0, z, 0.78, 0.78, 0.048, bevel=0.016, segments=3)
        box(p, m['brass'], f'GuardRailF_{z:.2f}', 0, -0.37, z + 0.06, 0.74, 0.018, 0.025, bevel=0.004)
    for tx, mat_l in ((-0.16, m['liq_sky']), (0.14, m['liquid'])):
        cyl(p, m['glass'], f'ReagentBottle_{tx:.2f}', tx, -0.05, 0.91, 0.082, 0.20, verts=20, open_ends=True)
        cyl(p, mat_l, f'BottleFluid_{tx:.2f}', tx, -0.05, 0.915, 0.072, 0.125, verts=18)
        cyl(p, m['accent'], f'BottleCap_{tx:.2f}', tx, -0.05, 1.11, 0.045, 0.04, verts=14)
    cone(p, m['glass'], 'MidFlask', -0.14, 0.06, 0.55, 0.095, 0.03, 0.18, verts=18)
    cyl(p, m['liq_mint'], 'MidLiq', -0.14, 0.06, 0.556, 0.078, 0.075, verts=16)
    box(p, m['marks'], 'ReagentCrate', 0.14, 0.05, 0.55, 0.24, 0.24, 0.16, bevel=0.012)


def build_scope(m):  # Research binocular microscope 1x1 M
    p = add_empty('Microscope')
    box(p, m['primary'], 'Base', 0, 0, 0.0, 0.56, 0.66, 0.08, bevel=0.022)
    cyl(p, m['liquid'], 'Illuminator', 0, -0.06, 0.08, 0.075, 0.035)
    box(p, m['accent'], 'ArmBase', 0, 0.20, 0.08, 0.14, 0.16, 0.46, bevel=0.018)
    box(p, m['primary'], 'ArmTop', 0, 0.10, 0.50, 0.14, 0.32, 0.12, bevel=0.018, rot=(0.25, 0, 0))
    box(p, m['accent'], 'Stage', 0, -0.06, 0.33, 0.36, 0.34, 0.035, bevel=0.01)
    box(p, m['marks'], 'GlassSlide', 0, -0.06, 0.365, 0.18, 0.08, 0.008, bevel=0.002)
    cyl(p, m['accent'], 'FocusKnobL', -0.10, 0.20, 0.22, 0.055, 0.04, rot=(0, math.pi / 2, 0))
    cyl(p, m['accent'], 'FocusKnobR', 0.10, 0.20, 0.22, 0.055, 0.04, rot=(0, math.pi / 2, 0))
    cyl(p, m['accent'], 'Turret', 0, -0.05, 0.46, 0.095, 0.045)
    for ox, oy in ((0.0, -0.05), (-0.045, 0.02), (0.045, 0.02)):
        cyl(p, m['marks'], 'Objective', ox, -0.05 + oy, 0.40, 0.022, 0.075)
    box(p, m['primary'], 'HeadBlock', 0, -0.01, 0.56, 0.16, 0.18, 0.14, bevel=0.02)
    for sx in (-0.05, 0.05):
        cyl(p, m['accent'], 'Eyepiece', sx, -0.11, 0.66, 0.032, 0.16, rot=(-0.65, 0, 0))


def build_titrate(m):  # Modern titration bench 2x1 M
    p = add_empty('TitrationStand')
    for sx in (-0.82, 0.82):
        for sy in (-0.34, 0.34):
            box(p, m['accent'], 'Leg', sx, sy, 0.0, 0.07, 0.07, 0.12, bevel=0.01)
    box(p, m['primary'], 'Bench', 0, 0, 0.12, 1.84, 0.86, 0.09, bevel=0.02)
    box(p, m['marks'], 'PorcelainTile', -0.32, -0.04, 0.21, 0.46, 0.40, 0.025, bevel=0.008)
    box(p, m['accent'], 'StandBase', -0.32, 0.16, 0.235, 0.38, 0.22, 0.03, bevel=0.008)
    cyl(p, m['marks'], 'RetortRod', -0.32, 0.22, 0.265, 0.02, 0.90)
    box(p, m['accent'], 'BuretteClamp', -0.32, 0.10, 0.82, 0.08, 0.26, 0.035, bevel=0.006)
    cyl(p, m['glass'], 'Burette', -0.32, -0.02, 0.46, 0.026, 0.66, open_ends=True)
    cyl(p, m['liquid'], 'Titrant', -0.32, -0.02, 0.50, 0.020, 0.46)
    box(p, m['accent'], 'Stopcock', -0.32, -0.02, 0.46, 0.075, 0.025, 0.025, bevel=0.005)
    cone(p, m['glass'], 'BuretteTip', -0.32, -0.02, 0.415, 0.005, 0.022, 0.045, verts=12)
    cone(p, m['glass'], 'Erlenmeyer', -0.32, -0.02, 0.235, 0.125, 0.038, 0.19)
    cyl(p, m['liquid'], 'Indicator', -0.32, -0.02, 0.24, 0.105, 0.065)
    # Digital pH meter + reagent bottle + live Flame accent dish
    box(p, m['accent'], 'PHMeterBody', 0.44, 0.06, 0.21, 0.34, 0.28, 0.14, bevel=0.016)
    box(p, m['liquid'], 'PHScreen', 0.44, -0.06, 0.29, 0.24, 0.02, 0.08, bevel=0.004)
    cyl(p, m['glass'], 'WashBottle', 0.14, -0.08, 0.21, 0.075, 0.20, open_ends=True)
    cyl(p, m['liquid'], 'WashLiq', 0.14, -0.08, 0.215, 0.065, 0.12)
    cone(p, m['liquid'], 'Flame', 0.68, -0.14, 0.24, 0.03, 0.004, 0.08)


def build_sink(m):  # Lab chemical sink workstation 2x1 M
    p = add_empty('CeramicSink')
    box(p, m['primary'], 'Cabinet', 0, 0, 0.0, 1.84, 0.86, 0.72, bevel=0.024)
    for sx in (-0.43, 0.43):
        box(p, m['accent'], 'Door', sx, -0.43, 0.08, 0.82, 0.03, 0.56, bevel=0.01)
    box(p, m['marks'], 'BasinRim', 0, -0.02, 0.72, 1.80, 0.82, 0.11, bevel=0.02)
    box(p, m['accent'], 'BasinWell', -0.20, -0.04, 0.78, 1.06, 0.56, 0.06, bevel=0.01)
    cyl(p, m['accent'], 'FaucetPost', -0.35, 0.26, 0.83, 0.038, 0.24)
    box(p, m['accent'], 'Spout', -0.35, 0.14, 1.03, 0.055, 0.24, 0.05, bevel=0.01)
    cyl(p, m['liquid'], 'WaterDrop', -0.35, 0.04, 0.87, 0.022, 0.11)
    # Pegboard drying rack on right side
    box(p, m['accent'], 'DryBoard', 0.62, 0.28, 0.83, 0.44, 0.06, 0.44, bevel=0.01)
    for px, pz in ((0.52, 0.96), (0.72, 0.96), (0.62, 1.12)):
        cyl(p, m['marks'], 'Peg', px, 0.21, pz, 0.014, 0.12, rot=(math.pi / 2, 0, 0))


def build_shelf(m):  # Specimen display shelf 2x1 H
    p = add_empty('SpecimenShelf')
    for sx in (-0.82, 0.82):
        box(p, m['accent'], 'Side', sx, 0, 0.0, 0.10, 0.78, 2.26, bevel=0.018)
    box(p, m['primary'], 'Back', 0, 0.34, 0.0, 1.72, 0.08, 2.26, bevel=0.015)
    for z in (0.14, 0.82, 1.50, 2.18):
        box(p, m['primary'], 'Plank', 0, 0, z, 1.66, 0.74, 0.07, bevel=0.014)
    for x, z in ((-0.46, 0.89), (0.16, 0.89), (-0.28, 1.57), (0.34, 1.57)):
        cyl(p, m['glass'], 'Jar', x, -0.04, z, 0.11, 0.28, open_ends=True)
        cyl(p, m['liquid'], 'Sample', x, -0.04, z + 0.01, 0.09, 0.16)
        cyl(p, m['accent'], 'Lid', x, -0.04, z + 0.28, 0.115, 0.04)
    box(p, m['marks'], 'SpecimenBox', 0.48, -0.02, 0.89, 0.32, 0.36, 0.22, bevel=0.012)


def build_sofa(m):  # Deep plush studio lounge sofa with rolled arms, throw & twin cushions 2x1 M
    p = add_empty('CloudSofa')
    for sx in (-0.74, 0.74):
        for sy in (-0.28, 0.28):
            cyl(p, m['brass'], f'FootFerrule_{sx}_{sy}', sx, sy, 0.0, 0.044, 0.035, verts=14)
            cyl(p, m['accent'], f'Leg_{sx}_{sy}', sx, sy, 0.035, 0.054, 0.09, verts=14)
    box(p, m['accent'], 'PlinthFrame', 0, -0.02, 0.125, 1.78, 0.76, 0.08, bevel=0.024, segments=3)
    for sx in (-0.40, 0.40):
        box(p, m['primary'], f'SeatCushion_{sx:.2f}', sx, -0.05, 0.20, 0.76, 0.68, 0.20, bevel=0.065, segments=3)
    box(p, m['primary'], 'Backrest', 0, 0.26, 0.34, 1.74, 0.26, 0.52, bevel=0.075, segments=3)
    for sx in (-0.78, 0.78):
        box(p, m['accent'], f'Armrest_{sx:.2f}', sx, -0.03, 0.22, 0.22, 0.74, 0.38, bevel=0.065, segments=3)
    box(p, m['liquid'], 'PillowL', -0.46, 0.08, 0.42, 0.32, 0.16, 0.28, bevel=0.05, rot=(0.22, 0, 0.18))
    box(p, m['marks'], 'PillowR', 0.48, 0.08, 0.42, 0.28, 0.15, 0.24, bevel=0.05, rot=(0.20, 0, -0.15))
    box(p, m['liq_mint'], 'FoldedThrow', 0.28, -0.12, 0.39, 0.34, 0.46, 0.045, bevel=0.02)


def build_cabinet(m):  # Glass-door chemical cabinet 2x1 H
    p = add_empty('ReagentCabinet')
    box(p, m['primary'], 'Carcass', 0, 0, 0.0, 1.80, 0.82, 2.32, bevel=0.024)
    for sx in (-0.43, 0.43):
        box(p, m['accent'], 'LowerDoor', sx, -0.41, 0.08, 0.80, 0.05, 0.92, bevel=0.014)
        box(p, m['marks'], 'Handle', sx * 0.32, -0.45, 0.68, 0.04, 0.03, 0.16, bevel=0.005)
        box(p, m['glass'], 'UpperGlass', sx, -0.40, 1.08, 0.76, 0.04, 1.08, bevel=0.008)
    box(p, m['accent'], 'MidShelf', 0, -0.04, 1.56, 1.66, 0.72, 0.05, bevel=0.008)
    for x in (-0.44, 0.0, 0.44):
        cyl(p, m['liquid'], 'Bottle', x, -0.10, 1.61, 0.095, 0.26)
        cyl(p, m['accent'], 'Cap', x, -0.10, 1.87, 0.045, 0.05)


def build_prism(m):  # Liebig Distillation Rig — heating mantle, boiling flask, water-jacket condenser & receiver 2x1 M
    p = add_empty('LiebigDistillation')
    box(p, m['primary'], 'LabBase', 0, 0, 0.0, 1.80, 0.80, 0.065, bevel=0.02, segments=3)
    # Retort stand rods & clamps
    for sx in (-0.52, 0.12):
        cyl(p, m['accent'], f'StandRod_{sx:.2f}', sx, 0.22, 0.065, 0.022, 1.15, verts=14)
    # Left: Heating mantle + Round-bottom boiling flask + distillation head
    cyl(p, m['accent'], 'HeatingMantle', -0.52, -0.02, 0.065, 0.21, 0.20, verts=24, bevel=0.02)
    box(p, m['liquid'], 'MantleDial', -0.52, -0.23, 0.12, 0.10, 0.03, 0.06, bevel=0.004)
    sphere(p, m['glass'], 'BoilingFlask', -0.52, -0.02, 0.36, 0.19, segs=24, rings=16)
    sphere(p, m['liq_coral'], 'BoilLiquid', -0.52, -0.02, 0.33, 0.155, scale=(1.0, 1.0, 0.72), segs=22, rings=14)
    cyl(p, m['glass'], 'StillHead', -0.52, -0.02, 0.52, 0.042, 0.44, verts=18, open_ends=True)
    cyl(p, m['accent'], 'ThermometerStopper', -0.52, -0.02, 0.94, 0.048, 0.045, verts=16)
    cyl(p, m['liquid'], 'Thermometer', -0.52, -0.02, 0.96, 0.011, 0.24, verts=10)
    # Angled Liebig water-jacket condenser spanning left to right
    cyl(p, m['glass'], 'CondenserInner', -0.02, -0.02, 0.28, 0.024, 1.08, verts=16, rot=(0, 1.24, 0), open_ends=True)
    cyl(p, m['glass'], 'CondenserJacket', -0.02, -0.02, 0.36, 0.062, 0.78, verts=20, rot=(0, 1.24, 0), open_ends=True)
    cyl(p, m['liq_sky'], 'CoolingWater', -0.02, -0.02, 0.39, 0.046, 0.72, verts=18, rot=(0, 1.24, 0))
    box(p, m['brass'], 'BossClampL', -0.52, 0.09, 0.76, 0.05, 0.26, 0.045, bevel=0.008)
    box(p, m['brass'], 'BossClampR', 0.12, 0.09, 0.62, 0.05, 0.26, 0.045, bevel=0.008)
    # Right: Receiving Erlenmeyer conical flask with glowing distillate
    cone(p, m['glass'], 'ReceiverFlask', 0.54, -0.02, 0.065, 0.165, 0.045, 0.28, verts=24)
    cyl(p, m['glass'], 'ReceiverNeck', 0.54, -0.02, 0.345, 0.045, 0.16, verts=18, open_ends=True)
    cone(p, m['liq_mint'], 'DistillateLiq', 0.54, -0.02, 0.075, 0.145, 0.085, 0.14, verts=22)


def _add_gooseneck_spout(p, mat_metal, name_prefix, x, y, z_base, height=0.38, reach=0.22):
    cyl(p, mat_metal, f'{name_prefix}Riser', x, y, z_base, 0.030, height, verts=18)
    r = reach / 2.0
    yc = y - r
    zc = z_base + height
    segs = 16
    dtheta = math.pi / segs
    seg_len = 2.0 * r * math.sin(dtheta / 2.0) * 1.12
    for i in range(segs):
        theta = (i + 0.5) * dtheta
        py = yc + r * math.cos(theta)
        pz = zc + r * math.sin(theta)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=16, radius=0.028, depth=seg_len, end_fill_type='NGON',
            location=(x, py, pz), rotation=(theta, 0.0, 0.0)
        )
        finish_mesh(mat_metal, f'{name_prefix}Arch_{i}', p, bevel=0)
    cyl(p, mat_metal, f'{name_prefix}Nozzle', x, y - reach, zc - 0.085, 0.026, 0.085, verts=16)
    add_empty('TapSpout', parent=p, loc=(x, y - reach, zc - 0.085))


def _add_recessed_basin(p, rim_mat, well_mat, water_mat, drain_mat, x, y, z_top, bw, bd, depth=0.065):
    rim_t = 0.055
    box(p, well_mat, 'BasinFloor', x, y, z_top - depth, bw, bd, 0.018, bevel=0.004, segments=1)
    box(p, rim_mat, 'BasinRimF', x, y - bd / 2 + rim_t / 2, z_top - depth, bw, rim_t, depth, bevel=0.008, segments=2)
    box(p, rim_mat, 'BasinRimB', x, y + bd / 2 - rim_t / 2, z_top - depth, bw, rim_t, depth, bevel=0.008, segments=2)
    box(p, rim_mat, 'BasinRimL', x - bw / 2 + rim_t / 2, y, z_top - depth, rim_t, bd - rim_t * 2, depth, bevel=0.008, segments=2)
    box(p, rim_mat, 'BasinRimR', x + bw / 2 - rim_t / 2, y, z_top - depth, rim_t, bd - rim_t * 2, depth, bevel=0.008, segments=2)
    cyl(p, water_mat, 'BasinWater', x, y, z_top - depth + 0.022, min(bw, bd) * 0.34, 0.012, verts=24)
    cyl(p, drain_mat, 'DrainGrate', x, y, z_top - depth + 0.030, 0.048, 0.008, verts=16)


def build_tap(m):  # Standard Lab Washing Tap — freestanding pedestal sink & chrome gooseneck 1x1 M
    p = add_empty('StandardLabTap')
    box(p, m['primary'], 'PedestalBase', 0, 0.04, 0.0, 0.68, 0.60, 0.72, bevel=0.022, segments=3)
    box(p, m['accent'], 'CabinetDoor', 0, -0.265, 0.08, 0.56, 0.03, 0.56, bevel=0.01)
    cyl(p, m['brass'], 'DoorKnob', 0.18, -0.295, 0.36, 0.024, 0.03, verts=14, rot=(math.pi / 2, 0, 0))
    box(p, m['marks'], 'SinkDeck', 0, 0.04, 0.72, 0.78, 0.68, 0.065, bevel=0.02, segments=3)
    _add_recessed_basin(p, m['marks'], m['primary'], m['liquid'], m['accent'], 0, -0.02, 0.835, 0.56, 0.42, depth=0.055)
    box(p, m['marks'], 'BackSplash', 0, 0.34, 0.785, 0.78, 0.08, 0.18, bevel=0.012, segments=2)
    _add_gooseneck_spout(p, m['accent'], 'ChromeTap', 0, 0.25, 0.785, height=0.38, reach=0.22)
    cyl(p, m['accent'], 'ValveHandle', 0.16, 0.25, 0.785, 0.028, 0.075, verts=14)
    box(p, m['accent'], 'LeverArm', 0.21, 0.25, 0.84, 0.11, 0.025, 0.022, bevel=0.005)
    cyl(p, m['glass'], 'DryFlask', -0.26, 0.20, 0.785, 0.062, 0.15, verts=18, open_ends=True)


def build_tap_brass(m):  # Swan-Neck Brass Lab Tap — walnut-trimmed station with cross-wheel valves & flask 1x1 M
    p = add_empty('BrassSwanTap')
    for sx in (-0.30, 0.30):
        for sy in (-0.22, 0.26):
            cyl(p, m['accent'], f'BrassFoot_{sx}_{sy}', sx, sy, 0.0, 0.038, 0.08, verts=14)
    box(p, m['primary'], 'WashCabinet', 0, 0.02, 0.08, 0.78, 0.62, 0.66, bevel=0.025, segments=3)
    box(p, m['accent'], 'PanelTrim', 0, -0.295, 0.16, 0.62, 0.035, 0.48, bevel=0.012)
    box(p, m['marks'], 'MarbleTop', 0, 0.02, 0.74, 0.88, 0.72, 0.065, bevel=0.022, segments=3)
    _add_recessed_basin(p, m['accent'], m['primary'], m['liquid'], m['brass'], 0, -0.02, 0.855, 0.54, 0.40, depth=0.055)
    box(p, m['primary'], 'BackPanel', 0, 0.33, 0.805, 0.88, 0.08, 0.26, bevel=0.016)
    _add_gooseneck_spout(p, m['accent'], 'SwanTap', 0, 0.24, 0.805, height=0.45, reach=0.25)
    for sx in (-0.18, 0.18):
        cyl(p, m['accent'], f'CrossStem_{sx:.2f}', sx, 0.24, 0.805, 0.026, 0.09, verts=14)
        box(p, m['accent'], f'CrossBarA_{sx:.2f}', sx, 0.24, 0.88, 0.11, 0.022, 0.022, bevel=0.004)
        box(p, m['accent'], f'CrossBarB_{sx:.2f}', sx, 0.24, 0.88, 0.022, 0.11, 0.022, bevel=0.004)
    cyl(p, m['accent'], 'SoapPump', -0.28, 0.18, 0.805, 0.042, 0.14, verts=16)
    cone(p, m['glass'], 'DryConical', 0.28, 0.16, 0.805, 0.085, 0.028, 0.16, verts=20)


def build_tap_sensor(m):  # Cleanroom Sensor Wash Tap — sleek cylindrical column & cyan IR ring 1x1 M
    p = add_empty('SensorWashTap')
    cyl(p, m['primary'], 'ColumnBase', 0, 0.04, 0.0, 0.29, 0.06, verts=28, bevel=0.016)
    cyl(p, m['primary'], 'ColumnBody', 0, 0.04, 0.06, 0.24, 0.68, verts=28, bevel=0.02)
    torus(p, m['accent'], 'ChromeBand', 0, 0.04, 0.74, 0.29, 0.024)
    cyl(p, m['marks'], 'CleanDeck', 0, 0.04, 0.74, 0.36, 0.09, verts=32, bevel=0.02)
    cyl(p, m['primary'], 'BasinBowl', 0, -0.02, 0.81, 0.24, 0.032, verts=28)
    cyl(p, m['liquid'], 'SensorWater', 0, -0.02, 0.832, 0.14, 0.014, verts=22)
    _add_gooseneck_spout(p, m['accent'], 'SensorTap', 0, 0.24, 0.83, height=0.40, reach=0.25)
    torus(p, m['liquid'], 'IRSensorRing', 0, 0.21, 0.90, 0.046, 0.011, rot=(math.pi / 2, 0, 0))
    cyl(p, m['liquid'], 'StatusLED', 0, 0.24, 1.24, 0.026, 0.018, verts=16)


def build_tap_copper(m):  # Apothecary Copper Tap — carved cabinet, apron basin & antique spoked wheel 1x1 M
    p = add_empty('CopperApothTap')
    box(p, m['primary'], 'ApothBase', 0, 0.02, 0.0, 0.82, 0.66, 0.72, bevel=0.026, segments=3)
    for sx in (-0.34, 0.34):
        cyl(p, m['accent'], f'FlutedPilaster_{sx:.2f}', sx, -0.30, 0.06, 0.045, 0.62, verts=14)
    box(p, m['marks'], 'ApronSinkBase', 0, -0.05, 0.56, 0.68, 0.58, 0.21, bevel=0.024, segments=3)
    _add_recessed_basin(p, m['marks'], m['primary'], m['liquid'], m['accent'], 0, -0.05, 0.835, 0.62, 0.50, depth=0.068)
    box(p, m['accent'], 'BackPlate', 0, 0.31, 0.72, 0.62, 0.06, 0.46, bevel=0.016)
    _add_gooseneck_spout(p, m['accent'], 'CopperPump', 0, 0.24, 0.72, height=0.535, reach=0.26)
    torus(p, m['accent'], 'SpokeWheel', 0.22, 0.26, 0.98, 0.088, 0.014, rot=(math.pi / 2, 0, 0))
    cyl(p, m['glass'], 'AmberRinseBottle', -0.28, 0.20, 0.72, 0.068, 0.30, verts=18, open_ends=True)
    cyl(p, m['liq_coral'], 'RinseFluid', -0.28, 0.20, 0.73, 0.058, 0.16, verts=16)


def build_tap_crystal(m):  # Deionised Twin-Spout Tap — illuminated purification resin column & dual goosenecks 1x1 M
    p = add_empty('DeionisedTwinTap')
    box(p, m['primary'], 'PureCabinet', 0, 0.02, 0.0, 0.88, 0.68, 0.74, bevel=0.025, segments=3)
    box(p, m['accent'], 'FrontTrimBand', 0, -0.32, 0.56, 0.86, 0.04, 0.08, bevel=0.008)
    box(p, m['marks'], 'PureDeck', 0, 0.02, 0.74, 0.92, 0.74, 0.065, bevel=0.022, segments=3)
    _add_recessed_basin(p, m['primary'], m['primary'], m['liquid'], m['accent'], -0.06, -0.04, 0.855, 0.56, 0.44, depth=0.055)
    # Illuminated glass deionisation resin column on right back corner
    cyl(p, m['accent'], 'ResinCapB', 0.30, 0.24, 0.825, 0.095, 0.06, verts=20)
    cyl(p, m['glass'], 'ResinTube', 0.30, 0.24, 0.885, 0.084, 0.50, verts=22, open_ends=True)
    cyl(p, m['liquid'], 'ResinCore', 0.30, 0.24, 0.90, 0.066, 0.44, verts=20)
    cyl(p, m['accent'], 'ResinCapT', 0.30, 0.24, 1.385, 0.095, 0.06, verts=20)
    # Twin goosenecks (standard + deionised spout)
    _add_gooseneck_spout(p, m['accent'], 'MainSpout', -0.14, 0.24, 0.825, height=0.42, reach=0.26)
    _add_gooseneck_spout(p, m['accent'], 'DISpout', 0.06, 0.24, 0.825, height=0.34, reach=0.22)
    box(p, m['accent'], 'DryingPegRack', -0.34, 0.28, 0.825, 0.12, 0.08, 0.32, bevel=0.01)
    cyl(p, m['glass'], 'InvertedBeaker', -0.34, 0.22, 1.05, 0.055, 0.13, verts=16, open_ends=True)


def build_hood(m):  # University fume hood 3x1 H
    p = add_empty('FumeHood')
    box(p, m['primary'], 'BaseCab', 0, 0, 0.0, 2.84, 0.88, 0.84, bevel=0.025)
    for sx in (-0.90, 0.0, 0.90):
        box(p, m['accent'], 'CabDoor', sx, -0.44, 0.08, 0.82, 0.03, 0.68, bevel=0.01)
    box(p, m['primary'], 'TopHood', 0, 0, 2.02, 2.84, 0.88, 0.46, bevel=0.025)
    cyl(p, m['accent'], 'ExhaustCollar', 0, 0.12, 2.48, 0.24, 0.12)
    for sx in (-1.30, 1.30):
        box(p, m['accent'], 'SideWall', sx, 0, 0.84, 0.22, 0.86, 1.18, bevel=0.018)
    box(p, m['accent'], 'BackWall', 0, 0.36, 0.84, 2.42, 0.14, 1.18, bevel=0.012)
    box(p, m['marks'], 'AirflowGauge', 1.30, -0.44, 1.66, 0.14, 0.03, 0.16, bevel=0.004)
    box(p, m['glass'], 'Sash', 0, -0.38, 1.18, 2.38, 0.03, 0.82, bevel=0.004)
    box(p, m['marks'], 'SashHandle', 0, -0.40, 1.18, 2.36, 0.04, 0.04, bevel=0.006)
    cyl(p, m['liquid'], 'LampStrip', 0, 0.0, 1.96, 0.055, 1.88, rot=(0, math.pi / 2, 0))


def build_observatory(m):  # Star-orbit observatory 2x2 H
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


def build_decor_arch_lamp(m):  # Curving brass arch floor lamp w/ faceted stained-glass dome 1x1 M
    p = add_empty('ArchFloorLamp')
    cyl(p, m['primary'], 'MarblePlinth', 0, 0.14, 0.0, 0.24, 0.075, verts=24, bevel=0.016, segments=2)
    cyl(p, m['accent'], 'BaseCollar', 0, 0.14, 0.075, 0.068, 0.055, verts=16, bevel=0.008)
    # Graceful segmented brass arch curving forward over seating/desk space
    pts = [
        (0, 0.14, 0.13), (0, 0.18, 0.56), (0, 0.16, 1.02),
        (0, 0.04, 1.38), (0, -0.14, 1.54), (0, -0.26, 1.46)
    ]
    for i in range(len(pts) - 1):
        a, b = Vector(pts[i]), Vector(pts[i + 1])
        mid = (a + b) * 0.5
        dv = b - a
        rot = dv.normalized().to_track_quat('Z', 'Y').to_euler()
        cyl(p, m['accent'], f'ArchSeg_{i}', mid.x, mid.y, mid.z - dv.length * 0.5, 0.022, dv.length, verts=12, rot=rot, bevel=0)
    # Faceted stained-glass bell shade + glowing bulb diffuser + brass finial
    cyl(p, m['accent'], 'ShadeNeck', 0, -0.26, 1.35, 0.045, 0.08, verts=14, bevel=0.006)
    cone(p, m['primary'], 'LampShadeOuter', 0, -0.26, 1.14, 0.23, 0.065, 0.22, verts=12)
    torus(p, m['accent'], 'ShadeRim', 0, -0.26, 1.14, 0.232, 0.014)
    sphere(p, m['liquid'], 'WarmDiffuser', 0, -0.26, 1.14, 0.115, segs=14, rings=8)
    for i in range(6):
        ang = (i / 6.0) * math.pi * 2.0
        sphere(p, m['liquid'], f'StainedGem_{i}', math.cos(ang) * 0.155, -0.26 + math.sin(ang) * 0.155, 1.24, 0.036, segs=8, rings=6)


def build_decor_terrarium(m):  # Arched botanical stand suspending glass orb terrarium 1x1 M
    p = add_empty('HangingTerrarium')
    cyl(p, m['primary'], 'StandFoot', 0, 0, 0.0, 0.25, 0.058, verts=22, bevel=0.014, segments=2)
    torus(p, m['accent'], 'HoopFrame', 0, 0, 0.80, 0.36, 0.022, rot=(math.pi / 2, 0, 0))
    box(p, m['accent'], 'StemLeft', -0.14, 0, 0.055, 0.038, 0.038, 0.42, bevel=0.008)
    box(p, m['accent'], 'StemRight', 0.14, 0, 0.055, 0.038, 0.038, 0.42, bevel=0.008)
    cyl(p, m['accent'], 'HangChain', 0, 0, 0.99, 0.009, 0.16, verts=8, bevel=0)
    # Faceted botanical glass orb + layered moss/pebbles + mini succulent + glowing dewdrop
    sphere(p, m['glass'], 'TerrariumOrb', 0, 0, 0.78, 0.225, segs=18, rings=12)
    torus(p, m['accent'], 'OrbBand', 0, 0, 0.78, 0.228, 0.012)
    cyl(p, m['terracotta'], 'SoilLayer', 0, 0, 0.62, 0.175, 0.068, verts=16)
    sphere(p, m['plant'], 'SucculentBase', 0, 0, 0.72, 0.092, scale=(1.2, 1.2, 0.68), segs=12, rings=8)
    for i in range(5):
        ang = (i / 5.0) * math.pi * 2.0
        sphere(p, m['plant'], f'Petal_{i}', math.cos(ang) * 0.075, math.sin(ang) * 0.075, 0.76, 0.055, scale=(1.2, 0.7, 0.45), segs=8, rings=6)
    sphere(p, m['liquid'], 'GlowDewdrop', 0.06, -0.05, 0.85, 0.038, segs=10, rings=6)


def build_decor_neon_dna(m):  # Pedestal w/ twin-strand spiraling glowing DNA double-helix 1x1 M
    p = add_empty('NeonDnaSculpture')
    box(p, m['primary'], 'PedestalBase', 0, 0, 0.0, 0.48, 0.48, 0.085, bevel=0.018, segments=2)
    box(p, m['accent'], 'PedestalCol', 0, 0, 0.085, 0.34, 0.34, 0.32, bevel=0.018, segments=2)
    box(p, m['primary'], 'PedestalCap', 0, 0, 0.405, 0.42, 0.42, 0.048, bevel=0.012, segments=2)
    cyl(p, m['accent'], 'CenterAxis', 0, 0, 0.45, 0.014, 1.12, verts=10, bevel=0)
    steps = 14
    for i in range(steps):
        t = i / (steps - 1)
        z = 0.50 + t * 1.00
        ang = t * math.pi * 2.6
        dx, dy = math.cos(ang) * 0.145, math.sin(ang) * 0.145
        sphere(p, m['accent'], f'StrandA_{i}', dx, dy, z, 0.032, segs=10, rings=6)
        sphere(p, m['primary'], f'StrandB_{i}', -dx, -dy, z, 0.032, segs=10, rings=6)
        cyl(p, m['liquid'] if i % 2 == 0 else m['liq_sky'], f'Rung_{i}', 0, 0, z, 0.014, 0.28, verts=8, bevel=0, rot=(math.pi / 2, 0, ang + math.pi / 2))
    sphere(p, m['liquid'], 'TopOrb', 0, 0, 1.59, 0.046, segs=12, rings=8)


def build_decor_plush_chair(m):  # Scalloped plush velvet shell lounge chair 1x1 L (sittable!)
    p = add_empty('PlushShellChair')
    for sx in (-0.23, 0.23):
        for sy in (-0.22, 0.22):
            cyl(p, m['accent'], f'BrassTip_{sx}_{sy}', sx, sy, 0.0, 0.032, 0.06, verts=12)
            cyl(p, m['accent'], f'Leg_{sx}_{sy}', sx * 0.94, sy * 0.94, 0.06, 0.026, 0.30, verts=12, bevel=0.004)
    cyl(p, m['primary'], 'SeatCushion', 0, -0.02, 0.34, 0.33, 0.115, verts=24, bevel=0.035, segments=3)
    torus(p, m['accent'], 'SeatPiping', 0, -0.02, 0.45, 0.305, 0.016)
    # Scalloped shell backrest ribs (5 plush vertical petals)
    for i, ang in enumerate((-0.72, -0.36, 0.0, 0.36, 0.72)):
        bx = math.sin(ang) * 0.265
        by = math.cos(ang) * 0.24
        h = 0.48 - abs(i - 2) * 0.055
        sp = sphere(p, m['primary'], f'ShellPetal_{i}', bx, by, 0.46 + h * 0.35, 0.11, scale=(0.95, 0.56, h * 4.2), segs=12, rings=8)
        sp.rotation_euler = Euler((0.14, 0, -ang))
    # Round pastel accent throw pillow + small button tuft
    pw = sphere(p, m['liquid'], 'ThrowPillow', -0.06, 0.05, 0.52, 0.125, scale=(1.05, 0.48, 0.92), segs=12, rings=8)
    pw.rotation_euler = Euler((0.24, 0.18, 0.15))


def build_decor_globe(m):  # Turned tripod stand w/ brass meridian ring & celestial star globe 1x1 M
    p = add_empty('CelestialGlobe')
    for i in range(3):
        ang = (i / 3.0) * math.pi * 2.0 + 0.5
        cyl(p, m['accent'], f'TripodLeg_{i}', math.cos(ang) * 0.16, math.sin(ang) * 0.16, 0.0, 0.026, 0.56, verts=10, rot=(-math.sin(ang) * 0.32, math.cos(ang) * 0.32, 0))
    cyl(p, m['accent'], 'HubCollar', 0, 0, 0.48, 0.095, 0.10, verts=18, bevel=0.012)
    cyl(p, m['accent'], 'StemPost', 0, 0, 0.58, 0.044, 0.24, verts=14, bevel=0.008)
    torus(p, m['accent'], 'MeridianRing', 0, 0, 1.06, 0.295, 0.018, rot=(math.pi / 2, 0.35, 0))
    torus(p, m['accent'], 'HorizonRing', 0, 0, 1.06, 0.335, 0.018)
    sphere(p, m['primary'], 'StarGlobe', 0, 0, 1.06, 0.245, segs=22, rings=14)
    # Glowing latitude/constellation bands + finial star
    torus(p, m['liquid'], 'EclipticBand', 0, 0, 1.06, 0.248, 0.010, rot=(0.42, 0.18, 0))
    torus(p, m['liquid'], 'OrbitBand', 0, 0, 1.06, 0.248, 0.008, rot=(-0.38, -0.25, 0))
    sphere(p, m['liquid'], 'NorthStar', 0, 0, 1.385, 0.040, segs=10, rings=6)


def build_decor_jelly_tank(m):  # Illuminated cylindrical marine tank w/ floating jellyfish 1x1 M
    p = add_empty('JellyfishTank')
    cyl(p, m['primary'], 'TankPedestal', 0, 0, 0.0, 0.33, 0.54, verts=24, bevel=0.02, segments=2)
    torus(p, m['accent'], 'LowerTrimRing', 0, 0, 0.54, 0.335, 0.022)
    cyl(p, m['glass'], 'CylinderGlass', 0, 0, 0.54, 0.30, 0.78, verts=24, open_ends=True)
    cyl(p, m['liq_sky'], 'WaterColumn', 0, 0, 0.56, 0.265, 0.72, verts=22)
    cyl(p, m['primary'], 'TankCanopy', 0, 0, 1.32, 0.33, 0.11, verts=24, bevel=0.02, segments=2)
    cyl(p, m['liquid'], 'TopLampRing', 0, 0, 1.30, 0.22, 0.02, verts=20)
    # 3 floating glowing jellyfish silhouettes inside tank
    for jx, jy, jz, sc in ((-0.09, -0.04, 1.08, 1.0), (0.10, 0.06, 0.88, 0.82), (0.01, -0.10, 0.74, 0.65)):
        sphere(p, m['liquid'], f'JellyDome_{jz:.2f}', jx, jy, jz, 0.072 * sc, scale=(1.0, 1.0, 0.68), segs=12, rings=8)
        for tx in (-0.032, 0.0, 0.032):
            cyl(p, m['marks'], f'Tentacle_{jz:.2f}_{tx}', jx + tx * sc, jy, jz - 0.13 * sc, 0.006 * sc, 0.12 * sc, verts=6, bevel=0)


def build_decor_library(m):  # Arched chemistry library bookcase w/ angled books, scrolls & crystal 2x1 H
    p = add_empty('AlchemyLibrary')
    box(p, m['primary'], 'LibBase', 0, 0, 0.0, 1.88, 0.58, 0.12, bevel=0.02, segments=2)
    box(p, m['accent'], 'BackWall', 0, 0.24, 0.12, 1.76, 0.06, 1.78, bevel=0.01)
    for sx in (-0.88, 0.88):
        box(p, m['primary'], 'SideStile', sx, 0, 0.12, 0.10, 0.54, 1.78, bevel=0.018, segments=2)
    for sz in (0.58, 1.04, 1.50, 1.90):
        box(p, m['primary'], f'Shelf_{sz:.2f}', 0, 0.0, sz, 1.76, 0.50, 0.055, bevel=0.012, segments=2)
    torus(p, m['accent'], 'CrownArch', 0, -0.02, 1.94, 0.86, 0.055, rot=(math.pi / 2, 0, 0))
    # Assorted hardcover books across shelves
    mats_cycle = [m['accent'], m['liquid'], m['primary'], m['liq_coral'], m['liq_sky'], m['liq_mint']]
    for r_idx, sz in enumerate((0.635, 1.095, 1.555)):
        x_cur = -0.74
        k = 0
        while x_cur < 0.72:
            if r_idx == 1 and -0.18 < x_cur < 0.16:
                x_cur = 0.20
                continue
            bw = 0.075 + ((k + r_idx) % 3) * 0.018
            bh = 0.25 + ((k * 2 + r_idx) % 4) * 0.036
            tilt = 0.18 if (k == 4 or k == 9) else 0.0
            box(p, mats_cycle[(k + r_idx) % len(mats_cycle)], f'Book_{r_idx}_{k}', x_cur + bw * 0.5, -0.02, sz, bw, 0.30, bh, bevel=0.008, rot=(0, tilt, 0))
            x_cur += bw + 0.016
            k += 1
    # Center glowing specimen crystal display & top scrolls
    cyl(p, m['accent'], 'CrystalBase', 0, -0.02, 1.095, 0.11, 0.045, verts=16)
    cone(p, m['liquid'], 'HeroCrystal', 0, -0.02, 1.14, 0.078, 0.012, 0.26, verts=6)
    for ox in (-0.32, 0.30):
        cyl(p, m['marks'], f'Scroll_{ox:.2f}', ox, -0.04, 1.98, 0.042, 0.34, verts=12, rot=(0, math.pi / 2, 0.12))


def build_decor_tea_cart(m):  # Two-tier wheeled brass tea trolley w/ teapot & macaron stand 1x1 L
    p = add_empty('StudioTeaCart')
    for sx in (-0.30, 0.30):
        for sy in (-0.22, 0.22):
            cyl(p, m['accent'], f'Wheel_{sx}_{sy}', sx, sy, 0.06, 0.062, 0.028, verts=16, rot=(0, math.pi / 2, 0))
            cyl(p, m['accent'], f'Leg_{sx}_{sy}', sx, sy, 0.06, 0.022, 0.66, verts=10)
    box(p, m['accent'], 'PushHandle', 0, 0.29, 0.72, 0.64, 0.028, 0.028, bevel=0.006)
    for sz in (0.24, 0.62):
        box(p, m['primary'], f'CartTray_{sz:.2f}', 0, 0, sz, 0.66, 0.48, 0.036, bevel=0.012, segments=2)
        torus(p, m['accent'], f'TrayRail_{sz:.2f}', 0, 0, sz + 0.06, 0.28, 0.011)
    # Porcelain teapot & twin teacups on upper tray
    sphere(p, m['marks'], 'TeapotBody', -0.14, -0.04, 0.74, 0.095, segs=14, rings=10)
    sphere(p, m['liquid'], 'TeapotLid', -0.14, -0.04, 0.84, 0.028, segs=10, rings=6)
    cone(p, m['marks'], 'TeapotSpout', -0.24, -0.04, 0.73, 0.026, 0.012, 0.09, verts=10, rot=(0, -1.05, 0))
    for cx, cy in ((0.06, 0.08), (0.20, 0.06)):
        cyl(p, m['marks'], f'Cup_{cx:.2f}', cx, cy, 0.656, 0.042, 0.055, verts=12)
        cyl(p, m['liquid'], f'Tea_{cx:.2f}', cx, cy, 0.70, 0.034, 0.010, verts=12)
    # Tiered pastel macaron stand
    cyl(p, m['accent'], 'StandRod', 0.14, -0.10, 0.656, 0.012, 0.22, verts=10)
    cyl(p, m['marks'], 'PlateBot', 0.14, -0.10, 0.69, 0.105, 0.016, verts=16)
    cyl(p, m['marks'], 'PlateTop', 0.14, -0.10, 0.80, 0.072, 0.016, verts=16)
    for mx, mz, mm in ((0.09, 0.71, m['liq_coral']), (0.18, 0.71, m['liq_mint']), (0.14, 0.82, m['liq_sky'])):
        sphere(p, mm, f'Macaron_{mx:.2f}', mx, -0.10, mz, 0.030, scale=(1.0, 1.0, 0.55), segs=10, rings=6)


def build_host(m):  # Hero 2.2-head-tall ALL-GIRL ACNH / blind-box chibi chemist (6 hair + 4 basic coat designs)
    def bake_mods(ob):
        bpy.context.view_layer.objects.active = ob
        for mod in list(ob.modifiers):
            try:
                bpy.ops.object.modifier_apply(modifier=mod.name)
            except RuntimeError:
                ob.modifiers.remove(mod)
        return ob

    root = add_empty('HostAvatar')
    body = add_empty('BodyRoot', parent=root, loc=(0, 0, 0.46))

    # Shared pleated skirt hem peeking out cleanly below coat hem
    bake_mods(cone(body, m['pants'], 'PleatedSkirt', 0, 0, -0.27, 0.255, 0.195, 0.16, verts=20))

    # 4 Toggleable Basic Lab Coat Styles (share mat_primary, mat_sweater, mat_tie, mat_accent, mat_brass)
    c_classic = add_empty('CoatStyle_classic', parent=body)
    bake_mods(cone(c_classic, m['primary'], 'ClassicTorso', 0, 0, -0.21, 0.228, 0.160, 0.41, verts=18))
    bake_mods(box(c_classic, m['sweater'], 'ClassicInner', 0, -0.145, -0.02, 0.138, 0.058, 0.25, bevel=0.012, segments=2))
    bake_mods(box(c_classic, m['tie'], 'ClassicRibbonL', -0.036, -0.178, 0.075, 0.058, 0.020, 0.036, bevel=0.006, rot=(0, 0, 0.28), segments=1))
    bake_mods(box(c_classic, m['tie'], 'ClassicRibbonR', 0.036, -0.178, 0.075, 0.058, 0.020, 0.036, bevel=0.006, rot=(0, 0, -0.28), segments=1))
    bake_mods(sphere(c_classic, m['tie'], 'ClassicBowKnot', 0, -0.184, 0.075, 0.022, segs=8, rings=6))
    for sx in (-1, 1):
        bake_mods(box(c_classic, m['primary'], f'ClassicLapel_{sx}', sx * 0.084, -0.162, 0.06, 0.068, 0.034, 0.155, bevel=0.009, rot=(0, 0, -0.26 * sx), segments=1))
        bake_mods(box(c_classic, m['accent'], f'ClassicPocket_{sx}', sx * 0.122, -0.172, -0.14, 0.072, 0.030, 0.082, bevel=0.008, segments=1))
    bake_mods(cyl(c_classic, m['liquid'], 'ClassicPen', 0.095, -0.184, 0.03, 0.010, 0.072, verts=8))
    for bz in (0.005, -0.07, -0.14):
        bake_mods(sphere(c_classic, m['brass'], f'ClassicBtn_{bz:.2f}', 0.0, -0.192, bz, 0.016, segs=10, rings=6))

    c_ribbon = add_empty('CoatStyle_ribbon', parent=body)
    bake_mods(cone(c_ribbon, m['primary'], 'RibbonTorso', 0, 0, -0.21, 0.242, 0.162, 0.41, verts=18))
    bake_mods(cone(c_ribbon, m['accent'], 'RibbonCapelet', 0, 0, 0.03, 0.245, 0.145, 0.145, verts=18))
    bake_mods(box(c_ribbon, m['sweater'], 'RibbonInner', 0, -0.148, -0.04, 0.122, 0.055, 0.22, bevel=0.012, segments=1))
    for sx in (-1, 1):
        bake_mods(sphere(c_ribbon, m['tie'], f'RibbonWing_{sx}', sx * 0.068, -0.196, 0.065, 0.048, scale=(1.2, 0.48, 0.72), segs=10, rings=6))
        bake_mods(box(c_ribbon, m['tie'], f'RibbonTail_{sx}', sx * 0.036, -0.190, -0.025, 0.030, 0.018, 0.115, bevel=0.005, rot=(0, 0, 0.22 * sx), segments=1))
    bake_mods(sphere(c_ribbon, m['brass'], 'RibbonBrooch', 0, -0.205, 0.065, 0.024, segs=10, rings=6))
    for sx in (-1, 1):
        bake_mods(sphere(c_ribbon, m['accent'], f'RibbonPocket_{sx}', sx * 0.128, -0.168, -0.135, 0.046, scale=(1.0, 0.45, 1.0), segs=10, rings=6))

    c_cardigan = add_empty('CoatStyle_cardigan', parent=body)
    bake_mods(cone(c_cardigan, m['primary'], 'CardiOuter', 0, 0, -0.21, 0.232, 0.164, 0.41, verts=18))
    bake_mods(box(c_cardigan, m['sweater'], 'CardiKnitFront', 0, -0.152, -0.05, 0.165, 0.062, 0.30, bevel=0.014, segments=2))
    bake_mods(box(c_cardigan, m['tie'], 'CardiScarf', 0, -0.165, 0.105, 0.21, 0.068, 0.055, bevel=0.014, segments=1))
    for sx in (-1, 1):
        bake_mods(box(c_cardigan, m['accent'], f'CardiTrim_{sx}', sx * 0.088, -0.172, -0.04, 0.026, 0.036, 0.30, bevel=0.006, segments=1))
        bake_mods(box(c_cardigan, m['brass'], f'CardiToggle_{sx}', 0.0, -0.194, -0.02 + sx * 0.055, 0.062, 0.018, 0.020, bevel=0.004, segments=1))
    bake_mods(box(c_cardigan, m['liquid'], 'CardiBadge', 0.11, -0.180, 0.02, 0.046, 0.018, 0.046, bevel=0.005, segments=1))

    c_blazer = add_empty('CoatStyle_blazer', parent=body)
    bake_mods(cone(c_blazer, m['primary'], 'BlazerTorso', 0, 0, -0.21, 0.222, 0.166, 0.41, verts=18))
    bake_mods(box(c_blazer, m['sweater'], 'BlazerVest', 0, -0.145, -0.01, 0.132, 0.058, 0.26, bevel=0.012, segments=1))
    bake_mods(box(c_blazer, m['tie'], 'BlazerTie', 0, -0.176, 0.02, 0.042, 0.024, 0.15, bevel=0.005, segments=1))
    for sx in (-1, 1):
        bake_mods(box(c_blazer, m['accent'], f'BlazerLapel_{sx}', sx * 0.088, -0.164, 0.055, 0.066, 0.032, 0.16, bevel=0.008, rot=(0, 0, -0.24 * sx), segments=1))
        for bz in (0.01, -0.07):
            bake_mods(sphere(c_blazer, m['brass'], f'BlazerBtn_{sx}_{bz:.2f}', sx * 0.054, -0.188, bz, 0.015, segs=8, rings=6))
    bake_mods(sphere(c_blazer, m['brass'], 'BlazerCrest', 0.105, -0.182, 0.03, 0.028, scale=(0.9, 0.4, 1.15), segs=10, rings=6))

    # 2.2-head-tall head with ears, button nose, glossy eyes + eyelashes, smile & blush
    head = add_empty('HeadRoot', parent=body, loc=(0, 0, 0.49))
    bake_mods(sphere(head, m['skin'], 'HeadSphere', 0, 0, 0.0, 0.305, scale=(1.03, 0.98, 0.98), segs=20, rings=14))
    for sx in (-1, 1):
        bake_mods(sphere(head, m['skin'], f'Ear_{sx}', 0.295 * sx, 0.0, -0.02, 0.064, scale=(0.55, 0.72, 1.0), segs=10, rings=6))
    bake_mods(sphere(head, m['blush'], 'ButtonNose', 0, -0.298, -0.035, 0.022, scale=(1.0, 0.75, 0.75), segs=8, rings=6))
    bake_mods(box(head, m['tie'], 'Smile', 0, -0.286, -0.095, 0.046, 0.016, 0.011, bevel=0.004, segments=1))

    # Expressive eyes + delicate outer girl eyelashes + catchlights + soft brows + rosy blush
    for s in (-1, 1):
        bake_mods(sphere(head, m['marks'], f'Sclera_{s}', 0.112 * s, -0.270, -0.008, 0.042, scale=(1.02, 0.48, 1.22), segs=12, rings=8))
        bake_mods(sphere(head, m['eye'], f'Iris_{s}', 0.114 * s, -0.282, -0.008, 0.033, scale=(0.95, 0.46, 1.15), segs=12, rings=8))
        bake_mods(box(head, m['eye'], f'Lash_{s}', 0.145 * s, -0.278, 0.024, 0.046, 0.014, 0.012, bevel=0.003, rot=(0, -0.35 * s, 0), segments=1))
        bake_mods(sphere(head, m['marks'], f'CatchHi_{s}', 0.124 * s, -0.296, 0.007, 0.012, segs=8, rings=6))
        bake_mods(sphere(head, m['marks'], f'CatchLo_{s}', 0.104 * s, -0.294, -0.022, 0.006, segs=8, rings=6))
        bake_mods(box(head, m['hair'], f'Brow_{s}', 0.112 * s, -0.272, 0.064, 0.062, 0.016, 0.013, bevel=0.004, rot=(0, 0.12 * s, 0), segments=1))
        bake_mods(sphere(head, m['blush'], f'Blush_{s}', 0.174 * s, -0.252, -0.078, 0.056, scale=(1.15, 0.35, 0.56), segs=10, rings=6))

    # 6 All-Girl Sculpted Toggleable Hairstyles sharing mat_hair (+ mat_tie ribbons)
    hs_bob = add_empty('HairStyle_bob', parent=head)
    bake_mods(sphere(hs_bob, m['hair'], 'BobCrown', 0, 0.035, 0.06, 0.312, scale=(1.04, 1.03, 0.96), segs=16, rings=12))
    bake_mods(sphere(hs_bob, m['hair'], 'BobTop', 0, -0.02, 0.22, 0.20, scale=(1.22, 1.04, 0.68), segs=12, rings=8))
    for sx, bx in ((-1, -0.11), (0, 0.0), (1, 0.11)):
        bake_mods(sphere(hs_bob, m['hair'], f'BobBang_{sx}', bx, -0.235, 0.155, 0.095, scale=(1.0, 0.68, 0.9), segs=10, rings=6))
    for sx in (-1, 1):
        bake_mods(sphere(hs_bob, m['hair'], f'BobLock_{sx}', 0.26 * sx, -0.08, 0.01, 0.092, scale=(0.65, 0.85, 1.42), segs=10, rings=6))

    hs_pony = add_empty('HairStyle_ponytail', parent=head)
    bake_mods(sphere(hs_pony, m['hair'], 'PonyCrown', 0, 0.035, 0.06, 0.310, scale=(1.03, 1.02, 0.96), segs=16, rings=12))
    for sx in (-1, 1):
        bake_mods(sphere(hs_pony, m['hair'], f'PonyBang_{sx}', 0.105 * sx, -0.24, 0.15, 0.095, scale=(1.08, 0.66, 0.88), segs=10, rings=6))
        bake_mods(sphere(hs_pony, m['hair'], f'PonySide_{sx}', 0.25 * sx, -0.08, 0.0, 0.072, scale=(0.6, 0.8, 1.25), segs=8, rings=6))
    bake_mods(torus(hs_pony, m['tie'], 'PonyScrunchie', 0, 0.27, 0.19, 0.085, 0.030, rot=(0.65, 0, 0)))
    ptm = bake_mods(sphere(hs_pony, m['hair'], 'PonyTailMain', 0, 0.38, 0.04, 0.135, scale=(0.9, 1.0, 1.65), segs=12, rings=8))
    ptm.rotation_euler = Euler((0.45, 0, 0))

    hs_bun = add_empty('HairStyle_bun', parent=head)
    bake_mods(sphere(hs_bun, m['hair'], 'BunCap', 0, 0.03, 0.055, 0.310, scale=(1.03, 1.02, 0.95), segs=16, rings=12))
    for sx in (-1, 1):
        bake_mods(sphere(hs_bun, m['hair'], f'BunOrb_{sx}', 0.22 * sx, 0.02, 0.29, 0.125, segs=12, rings=8))
        bake_mods(torus(hs_bun, m['tie'], f'BunBand_{sx}', 0.19 * sx, 0.02, 0.225, 0.090, 0.020, rot=(0, 0.55 * sx, 0)))
        bake_mods(sphere(hs_bun, m['hair'], f'BunBang_{sx}', 0.10 * sx, -0.24, 0.155, 0.095, scale=(1.05, 0.65, 0.85), segs=10, rings=6))

    hs_wavy = add_empty('HairStyle_wavy', parent=head)
    bake_mods(sphere(hs_wavy, m['hair'], 'WavyCrown', 0, 0.04, 0.055, 0.314, scale=(1.06, 1.04, 0.97), segs=16, rings=12))
    for sx in (-1, 1):
        bake_mods(sphere(hs_wavy, m['hair'], f'WavyCurtain_{sx}', 0.25 * sx, -0.06, -0.06, 0.11, scale=(0.68, 0.95, 1.65), segs=10, rings=6))
        bake_mods(sphere(hs_wavy, m['hair'], f'WavyFlare_{sx}', 0.27 * sx, -0.02, -0.18, 0.105, scale=(0.85, 0.9, 1.0), segs=10, rings=6))
        bake_mods(sphere(hs_wavy, m['hair'], f'WavyBang_{sx}', 0.11 * sx, -0.24, 0.14, 0.095, scale=(1.1, 0.68, 0.92), segs=10, rings=6))

    hs_pigtails = add_empty('HairStyle_pigtails', parent=head)
    bake_mods(sphere(hs_pigtails, m['hair'], 'PigCrown', 0, 0.035, 0.055, 0.310, scale=(1.04, 1.02, 0.95), segs=16, rings=12))
    for sx in (-1, 1):
        bake_mods(sphere(hs_pigtails, m['hair'], f'PigBang_{sx}', 0.105 * sx, -0.24, 0.15, 0.095, scale=(1.08, 0.65, 0.85), segs=10, rings=6))
        bake_mods(sphere(hs_pigtails, m['tie'], f'PigBow_{sx}', 0.285 * sx, 0.04, 0.10, 0.050, scale=(0.6, 1.25, 0.85), segs=8, rings=6))
        pd = bake_mods(sphere(hs_pigtails, m['hair'], f'PigDrop_{sx}', 0.32 * sx, 0.04, -0.09, 0.098, scale=(0.82, 0.85, 1.75), segs=10, rings=8))
        pd.rotation_euler = Euler((0, -0.15 * sx, 0))

    hs_braid = add_empty('HairStyle_braid', parent=head)
    bake_mods(sphere(hs_braid, m['hair'], 'BraidCrown', 0, 0.035, 0.058, 0.312, scale=(1.04, 1.03, 0.96), segs=16, rings=12))
    for sx in (-1, 1):
        bake_mods(sphere(hs_braid, m['hair'], f'BraidBang_{sx}', 0.10 * sx, -0.24, 0.15, 0.095, scale=(1.05, 0.65, 0.85), segs=10, rings=6))
    bake_mods(box(hs_braid, m['brass'], 'BraidHairpin', -0.20, -0.22, 0.12, 0.08, 0.018, 0.022, bevel=0.005, rot=(0, 0.25, 0.4), segments=1))
    for bi in range(4):
        bake_mods(sphere(hs_braid, m['hair'], f'BraidLink_{bi}', 0.22 + bi * 0.01, -0.10 - bi * 0.02, -0.02 - bi * 0.10, 0.072 - bi * 0.007, scale=(0.9, 0.85, 1.1), segs=8, rings=6))
    bake_mods(sphere(hs_braid, m['tie'], 'BraidTie', 0.255, -0.17, -0.37, 0.040, segs=8, rings=6))

    # Articulated arms with rolled cuffs & rounded hands
    arm_l = add_empty('ArmLPivot', parent=body, loc=(-0.215, 0, 0.14))
    bake_mods(cyl(arm_l, m['primary'], 'SleeveL', 0, 0, -0.15, 0.056, 0.15, verts=14, bevel=0.012, segments=2))
    bake_mods(cyl(arm_l, m['marks'], 'CuffL', 0, 0, -0.175, 0.060, 0.032, verts=14, bevel=0.007, segments=1))
    bake_mods(sphere(arm_l, m['skin'], 'HandL', 0, 0, -0.205, 0.052, segs=10, rings=6))

    arm_r = add_empty('ArmRPivot', parent=body, loc=(0.215, 0, 0.14))
    bake_mods(cyl(arm_r, m['primary'], 'SleeveR', 0, 0, -0.15, 0.056, 0.15, verts=14, bevel=0.012, segments=2))
    bake_mods(cyl(arm_r, m['marks'], 'CuffR', 0, 0, -0.175, 0.060, 0.032, verts=14, bevel=0.007, segments=1))
    bake_mods(sphere(arm_r, m['skin'], 'HandR', 0, 0, -0.205, 0.052, segs=10, rings=6))

    # Articulated girl knee socks + Mary-Jane strap shoes
    leg_l = add_empty('LegLPivot', parent=body, loc=(-0.09, 0, -0.20))
    bake_mods(cyl(leg_l, m['skin'], 'LegL', 0, 0, -0.14, 0.064, 0.14, verts=12, bevel=0.01, segments=1))
    bake_mods(cyl(leg_l, m['marks'], 'SockL', 0, 0, -0.23, 0.066, 0.10, verts=12, bevel=0.008, segments=1))
    bake_mods(box(leg_l, m['shoes'], 'ShoeL', 0, -0.03, -0.26, 0.124, 0.185, 0.054, bevel=0.020, segments=2))
    bake_mods(box(leg_l, m['marks'], 'ShoeSoleL', 0, -0.03, -0.28, 0.130, 0.192, 0.020, bevel=0.007, segments=1))

    leg_r = add_empty('LegRPivot', parent=body, loc=(0.09, 0, -0.20))
    bake_mods(cyl(leg_r, m['skin'], 'LegR', 0, 0, -0.14, 0.064, 0.14, verts=12, bevel=0.01, segments=1))
    bake_mods(cyl(leg_r, m['marks'], 'SockR', 0, 0, -0.23, 0.066, 0.10, verts=12, bevel=0.008, segments=1))
    bake_mods(box(leg_r, m['shoes'], 'ShoeR', 0, -0.03, -0.26, 0.124, 0.185, 0.054, bevel=0.020, segments=2))
    bake_mods(box(leg_r, m['marks'], 'ShoeSoleR', 0, -0.03, -0.28, 0.130, 0.192, 0.020, bevel=0.007, segments=1))

    add_empty('Socket_Head', parent=head, loc=(0, 0, 0.305))
    add_empty('Socket_Face', parent=head, loc=(0, -0.285, -0.008))
    add_empty('Socket_Body', parent=body, loc=(0, 0, 0.02))
    add_empty('Socket_Back', parent=body, loc=(0, 0.14, 0.04))
    add_empty('Socket_HandR', parent=arm_r, loc=(0, 0, -0.22))

    def set_pose(frame, bob=0.0, head_tilt=0.0, leg_ang=0.0, arm_l_rot=(0, 0, 0), arm_r_rot=(0, 0, 0)):
        body.location = (0, 0, 0.46 + bob)
        body.keyframe_insert('location', frame=frame)
        head.rotation_euler = Euler((0, head_tilt, 0))
        head.keyframe_insert('rotation_euler', frame=frame)
        leg_l.rotation_euler = Euler((leg_ang, 0, 0))
        leg_r.rotation_euler = Euler((-leg_ang, 0, 0))
        leg_l.keyframe_insert('rotation_euler', frame=frame)
        leg_r.keyframe_insert('rotation_euler', frame=frame)
        arm_l.rotation_euler = Euler(arm_l_rot)
        arm_r.rotation_euler = Euler(arm_r_rot)
        arm_l.keyframe_insert('rotation_euler', frame=frame)
        arm_r.keyframe_insert('rotation_euler', frame=frame)

    clips = [
        ('Idle', [
            (1, {'bob': 0.0, 'head_tilt': -0.04, 'arm_l_rot': (0, -0.14, 0), 'arm_r_rot': (0, 0.14, 0)}),
            (16, {'bob': 0.028, 'head_tilt': 0.04, 'arm_l_rot': (0, -0.20, 0), 'arm_r_rot': (0, 0.20, 0)}),
            (32, {'bob': 0.0, 'head_tilt': -0.04, 'arm_l_rot': (0, -0.14, 0), 'arm_r_rot': (0, 0.14, 0)}),
        ]),
        ('Walk', [
            (1, {'bob': 0.0, 'leg_ang': 0.0, 'arm_l_rot': (0, -0.12, 0), 'arm_r_rot': (0, 0.12, 0)}),
            (8, {'bob': 0.035, 'leg_ang': 0.52, 'arm_l_rot': (-0.45, -0.12, 0), 'arm_r_rot': (0.45, 0.12, 0)}),
            (16, {'bob': 0.0, 'leg_ang': 0.0, 'arm_l_rot': (0, -0.12, 0), 'arm_r_rot': (0, 0.12, 0)}),
            (24, {'bob': 0.035, 'leg_ang': -0.52, 'arm_l_rot': (0.45, -0.12, 0), 'arm_r_rot': (-0.45, 0.12, 0)}),
            (32, {'bob': 0.0, 'leg_ang': 0.0, 'arm_l_rot': (0, -0.12, 0), 'arm_r_rot': (0, 0.12, 0)}),
        ]),
        ('Wave', [
            (1, {'bob': 0.0, 'arm_l_rot': (0, -0.14, 0), 'arm_r_rot': (0, 0.14, 0)}),
            (8, {'bob': 0.03, 'head_tilt': -0.08, 'arm_l_rot': (0, -0.14, 0), 'arm_r_rot': (0, 2.35, 0.25)}),
            (16, {'bob': 0.01, 'head_tilt': 0.06, 'arm_l_rot': (0, -0.14, 0), 'arm_r_rot': (0, 2.75, -0.25)}),
            (24, {'bob': 0.03, 'head_tilt': -0.08, 'arm_l_rot': (0, -0.14, 0), 'arm_r_rot': (0, 2.35, 0.25)}),
            (32, {'bob': 0.0, 'arm_l_rot': (0, -0.14, 0), 'arm_r_rot': (0, 0.14, 0)}),
        ]),
    ]
    for ob in (body, head, leg_l, leg_r, arm_l, arm_r):
        ob.animation_data_create()
    for clip_name, frames in clips:
        for ob in (body, head, leg_l, leg_r, arm_l, arm_r):
            ob.animation_data.action = None
        for f, kw in frames:
            set_pose(f, **kw)
        for ob in (body, head, leg_l, leg_r, arm_l, arm_r):
            act = ob.animation_data.action
            track = ob.animation_data.nla_tracks.new()
            track.name = clip_name
            track.strips.new(clip_name, 1, act)
            ob.animation_data.action = None


BUILDERS = {
    'bench.glb': build_bench,
    'bench_extra.glb': build_bench_extra,
    'cupboard.glb': build_cupboard,
    'filter_set.glb': build_filter_set,
    'electro_cell.glb': build_electro_cell,
    'reflux_rig.glb': build_reflux_rig,
    'beakers.glb': build_beakers,
    'tap.glb': build_tap,
    'tap_brass.glb': build_tap_brass,
    'tap_sensor.glb': build_tap_sensor,
    'tap_copper.glb': build_tap_copper,
    'tap_crystal.glb': build_tap_crystal,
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
    'decor_arch_lamp.glb': build_decor_arch_lamp,
    'decor_terrarium.glb': build_decor_terrarium,
    'decor_neon_dna.glb': build_decor_neon_dna,
    'decor_plush_chair.glb': build_decor_plush_chair,
    'decor_globe.glb': build_decor_globe,
    'decor_jelly_tank.glb': build_decor_jelly_tank,
    'decor_library.glb': build_decor_library,
    'decor_tea_cart.glb': build_decor_tea_cart,
}

AO_TARGETS = set(BUILDERS.keys())


def configure_cycles_device(scene, samples=64):
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    scene.render.bake.margin = 6
    scene.render.bake.use_clear = True

    used_gpu = False
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for backend in ('METAL', 'CUDA', 'OPTIX', 'HIP'):
            try:
                prefs.compute_device_type = backend
                prefs.get_devices()
                gpu_devs = [d for d in prefs.devices if d.type != 'CPU']
                if gpu_devs:
                    for d in prefs.devices:
                        d.use = True
                    scene.cycles.device = 'GPU'
                    used_gpu = True
                    break
            except Exception:
                continue
    except Exception:
        used_gpu = False

    if not used_gpu:
        scene.cycles.device = 'CPU'
    return used_gpu


def apply_ao_bake(mats, res=512, samples=64):
    solid_mats = {
        mats['primary'], mats['accent'], mats['marks'],
        mats.get('brass'), mats.get('terracotta'), mats.get('plant')
    } - {None}
    hidden_mats = {
        mats['glass'], mats['liquid'],
        mats.get('liq_mint'), mats.get('liq_sky'), mats.get('liq_coral')
    } - {None}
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
    configure_cycles_device(scene, samples=samples)
    try:
        bpy.ops.object.bake(type='AO')
    except Exception as exc:
        print(f'AO bake retry ({exc}); falling back to safe CPU denoised=False')
        scene.cycles.device = 'CPU'
        scene.cycles.use_denoising = False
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


only_raw = os.environ.get('ONLY_GLBS', '').strip()
only_glbs = {x.strip() for x in only_raw.split(',') if x.strip()} if only_raw else None

for fname, builder in BUILDERS.items():
    if only_glbs is not None and fname not in only_glbs:
        continue
    reset_scene()
    mats = default_mats()
    builder(mats)
    if fname in AO_TARGETS:
        bake_res = 1024 if fname == 'bench.glb' else 512
        apply_ao_bake(mats, res=bake_res, samples=64)
    export_glb(fname, with_anims=False)

if only_glbs is None or 'host.glb' in only_glbs:
    reset_scene()
    mats = {
        'primary': make_mat('mat_primary', (0.96, 0.92, 0.84), roughness=0.80),
        'accent': make_mat('mat_accent', (0.30, 0.64, 0.56), roughness=0.78),
        'sweater': make_mat('mat_sweater', (0.30, 0.64, 0.56), roughness=0.85),
        'tie': make_mat('mat_tie', (0.89, 0.47, 0.38), roughness=0.68),
        'hair': make_mat('mat_hair', (0.42, 0.25, 0.17), roughness=0.62),
        'pants': make_mat('mat_pants', (0.34, 0.27, 0.23), roughness=0.82),
        'shoes': make_mat('mat_shoes', (0.62, 0.39, 0.25), roughness=0.65),
        'brass': make_mat('mat_brass', (0.84, 0.67, 0.34), roughness=0.32, metallic=0.65),
        'liquid': make_mat('mat_liquid', (0.96, 0.68, 0.36), roughness=0.32, glow=1.35),
        'glass': make_mat('mat_glass', (0.76, 0.93, 0.99), roughness=0.14, alpha=0.25),
        'marks': make_mat('mat_marks', (0.99, 0.97, 0.92), roughness=0.45),
        'skin': make_mat('skin', (1.0, 0.86, 0.73), roughness=0.65),
        'eye': make_mat('eye', (0.20, 0.14, 0.14), roughness=0.25),
        'blush': make_mat('blush', (0.98, 0.55, 0.55), roughness=0.70),
    }
    build_host(mats)
    export_glb('host.glb', with_anims=True)
print(f'Generated {"filtered" if only_glbs else len(BUILDERS) + 1} GLB assets in {OUT}')
