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
        'liquid': make_mat('mat_liquid', (1.0, 0.70, 0.34), roughness=0.25, glow=1.45),
        'glass': make_mat('mat_glass', (0.76, 0.93, 0.99), roughness=0.12, alpha=0.24),
        'marks': make_mat('mat_marks', (0.98, 0.96, 0.90), roughness=0.68),
        'skin': make_mat('skin', (1.0, 0.86, 0.73), roughness=0.65),
        'eye': make_mat('eye', (0.23, 0.17, 0.17), roughness=0.30),
        'blush': make_mat('blush', (0.98, 0.56, 0.56), roughness=0.70),
        'brass': make_mat('mat_brass', (0.84, 0.67, 0.34), roughness=0.32, metallic=0.65),
        'liq_mint': make_mat('mat_liq_mint', (0.43, 0.91, 0.72), roughness=0.25, glow=1.35),
        'liq_sky': make_mat('mat_liq_sky', (0.49, 0.83, 0.99), roughness=0.25, glow=1.35),
        'liq_coral': make_mat('mat_liq_coral', (0.99, 0.64, 0.69), roughness=0.25, glow=1.35),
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


def build_bench(m):  # Handcrafted ACNH diorama lab bench 2x1 M (<= 8k tris)
    p = add_empty('Bench')
    # Smoothly rounded wooden legs + warm satin brass foot caps + crossbars
    for sx in (-0.80, 0.80):
        for sy in (-0.33, 0.33):
            cyl(p, m['brass'], 'FootPad', sx, sy, 0.0, 0.062, 0.036, verts=14, bevel=0.008, segments=2)
            box(p, m['accent'], 'Leg', sx, sy, 0.036, 0.098, 0.098, 0.674, bevel=0.024, segments=2)
        box(p, m['accent'], 'SideRail', sx, 0.0, 0.14, 0.056, 0.64, 0.056, bevel=0.014, segments=2)
    box(p, m['accent'], 'BackCrossbar', 0, 0.30, 0.14, 1.58, 0.056, 0.056, bevel=0.014, segments=2)
    # Cozy paneled under-bench drawer cabinet with brass handle
    box(p, m['primary'], 'DrawerBox', -0.45, -0.02, 0.48, 0.68, 0.72, 0.23, bevel=0.024, segments=3)
    box(p, m['accent'], 'DrawerFace', -0.45, -0.38, 0.52, 0.58, 0.034, 0.15, bevel=0.012, segments=2)
    box(p, m['brass'], 'DrawerHandle', -0.45, -0.41, 0.59, 0.22, 0.028, 0.028, bevel=0.008, segments=2)
    # Thick chunky beveled tabletop + warm oak rear reagent riser
    box(p, m['primary'], 'Tabletop', 0, 0, 0.71, 1.94, 0.94, 0.09, bevel=0.032, segments=3)
    box(p, m['accent'], 'RiserBack', 0, 0.36, 0.80, 1.82, 0.14, 0.10, bevel=0.020, segments=2)
    # Warm tray + glowing amber conical flask + mini titration burette stand + glowing mint round-bottom flask
    box(p, m['accent'], 'Tray', -0.48, -0.06, 0.80, 0.56, 0.38, 0.026, bevel=0.012, segments=2)
    cone(p, m['glass'], 'ConicalFlask', -0.60, -0.06, 0.826, 0.105, 0.032, 0.18, verts=16)
    cyl(p, m['liquid'], 'ConicalLiq', -0.60, -0.06, 0.832, 0.088, 0.075, verts=16, bevel=0)
    cyl(p, m['brass'], 'BuretteRod', -0.60, 0.10, 0.826, 0.014, 0.62, verts=10, bevel=0.003, segments=2)
    box(p, m['accent'], 'BuretteClamp', -0.60, 0.02, 1.30, 0.045, 0.18, 0.028, bevel=0.006, segments=2)
    cyl(p, m['glass'], 'BuretteTube', -0.60, -0.06, 1.12, 0.017, 0.34, verts=12, open_ends=True)
    cyl(p, m['liq_sky'], 'BuretteLiq', -0.60, -0.06, 1.14, 0.012, 0.22, verts=10, bevel=0)
    cone(p, m['glass'], 'BuretteTip', -0.60, -0.06, 1.075, 0.004, 0.016, 0.045, verts=10)
    sphere(p, m['glass'], 'RoundFlask', -0.37, -0.03, 0.90, 0.078, segs=12, rings=8)
    cyl(p, m['glass'], 'RoundNeck', -0.37, -0.03, 0.96, 0.024, 0.10, verts=12, open_ends=True)
    cyl(p, m['liq_mint'], 'RoundLiq', -0.37, -0.03, 0.845, 0.062, 0.068, verts=12, bevel=0)
    # Mini 3-tube wooden reagent rack with multi-color glowing reagents (sky, coral, mint)
    box(p, m['accent'], 'MiniRackBase', -0.24, 0.18, 0.80, 0.32, 0.12, 0.028, bevel=0.01, segments=2)
    for tx, lmat in ((-0.33, m['liq_sky']), (-0.24, m['liq_coral']), (-0.15, m['liq_mint'])):
        cyl(p, m['glass'], 'MiniTube', tx, 0.18, 0.828, 0.022, 0.16, verts=10, open_ends=True)
        cyl(p, lmat, 'MiniLiq', tx, 0.18, 0.833, 0.018, 0.10, verts=10, bevel=0)
    # Cozy tiny terracotta desk succulent on front-left corner
    cyl(p, m['terracotta'], 'DeskPot', -0.78, -0.28, 0.80, 0.062, 0.085, verts=12, bevel=0.008, segments=2)
    sphere(p, m['plant'], 'DeskSucculentC', -0.78, -0.28, 0.91, 0.048, scale=(1.0, 1.0, 0.72), segs=10, rings=6)
    sphere(p, m['plant'], 'DeskSucculentL', -0.82, -0.26, 0.90, 0.038, segs=10, rings=6)
    # Alcohol lamp / Bunsen burner + brass collar + heat mat + live colorable Flame mesh
    box(p, m['marks'], 'HeatMat', 0.50, -0.05, 0.80, 0.34, 0.34, 0.018, bevel=0.008, segments=2)
    cyl(p, m['accent'], 'BurnerBase', 0.50, -0.05, 0.818, 0.098, 0.03, verts=16, bevel=0.008, segments=2)
    cyl(p, m['brass'], 'BurnerCollar', 0.50, -0.05, 0.848, 0.038, 0.04, verts=14, bevel=0)
    cyl(p, m['brass'], 'BurnerTube', 0.50, -0.05, 0.884, 0.026, 0.12, verts=14, bevel=0)
    cone(p, m['liquid'], 'Flame', 0.50, -0.05, 1.004, 0.044, 0.005, 0.115, verts=14)
    # Open notebook + coral pen
    box(p, m['accent'], 'NotebookCover', 0.06, -0.12, 0.80, 0.34, 0.25, 0.018, bevel=0.008, rot=(0, 0, 0.10), segments=2)
    box(p, m['marks'], 'NotebookPages', 0.06, -0.12, 0.818, 0.31, 0.22, 0.015, bevel=0.006, rot=(0, 0, 0.10), segments=2)
    cyl(p, m['liq_coral'], 'LabPen', 0.23, -0.18, 0.815, 0.011, 0.18, verts=10, bevel=0, rot=(math.pi / 2, 0, 0.35))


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


def build_f02(m):  # Multi-slot laboratory stationery caddy with brass rails & tools 1x1 L
    p = add_empty('PenHolder')
    box(p, m['accent'], 'TrayBase', 0, 0, 0.0, 0.52, 0.40, 0.042, bevel=0.014, segments=2)
    for sx in (-0.25, 0.25):
        cyl(p, m['brass'], f'CornerPost_{sx:.2f}', sx, -0.18, 0.02, 0.016, 0.09, verts=12)
    cyl(p, m['primary'], 'TallCup', -0.11, 0.02, 0.04, 0.13, 0.31, verts=24, bevel=0.022, segments=3)
    torus(p, m['brass'], 'CupRim', -0.11, 0.02, 0.345, 0.128, 0.015)
    box(p, m['primary'], 'NoteBox', 0.13, 0.04, 0.04, 0.19, 0.20, 0.15, bevel=0.015, segments=2)
    box(p, m['marks'], 'NoteStack', 0.13, 0.04, 0.18, 0.15, 0.16, 0.045, bevel=0.005, rot=(0, 0, 0.08))
    box(p, m['marks'], 'MiniClip', 0.02, -0.13, 0.045, 0.30, 0.09, 0.025, bevel=0.006)
    cyl(p, m['liquid'], 'FountainPen', -0.15, 0.02, 0.19, 0.018, 0.27, verts=14, rot=(0.16, -0.14, 0))
    cyl(p, m['brass'], 'PenCapRing', -0.18, 0.05, 0.41, 0.021, 0.03, verts=14, rot=(0.16, -0.14, 0))
    cyl(p, m['accent'], 'BrushPen', -0.07, -0.01, 0.19, 0.016, 0.25, verts=14, rot=(-0.12, 0.16, 0))
    box(p, m['brass'], 'ScaleRuler', -0.11, 0.08, 0.20, 0.05, 0.016, 0.29, bevel=0.004, rot=(-0.08, 0.06, 0.25))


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


def build_f04(m):  # Artisan Tea & Glassware Coaster Set (grounded handles + visible herbal tea + mat_accent) 1x1 L
    p = add_empty('TeaCoasterSet')
    box(p, m['primary'], 'ServingTray', 0, 0, 0.0, 0.68, 0.50, 0.045, bevel=0.016, segments=3)
    box(p, m['accent'], 'TrayInlay', 0, 0, 0.042, 0.60, 0.42, 0.012, bevel=0.005, segments=2)
    for sx in (-0.31, 0.31):
        for sy in (-0.09, 0.09):
            cyl(p, m['accent'], f'HandlePost_{sx}_{sy}', sx, sy, 0.042, 0.014, 0.042, verts=10)
        cyl(p, m['brass'], f'TrayHandle_{sx:.2f}', sx, 0, -0.028, 0.015, 0.22, verts=12, rot=(math.pi / 2, 0, 0))
    cyl(p, m['marks'], 'PorcelainSaucer', -0.12, -0.02, 0.054, 0.155, 0.020, verts=24, bevel=0.008)
    cyl(p, m['primary'], 'TeaCupBody', -0.12, -0.02, 0.072, 0.105, 0.140, verts=24, bevel=0.014, segments=3)
    torus(p, m['accent'], 'CupRim', -0.12, -0.02, 0.208, 0.096, 0.012)
    torus(p, m['brass'], 'CupHandle', -0.01, -0.02, 0.145, 0.050, 0.014, rot=(math.pi / 2, 0, 0))
    cyl(p, m['liquid'], 'HerbalBrew', -0.12, -0.02, 0.205, 0.088, 0.016, verts=20)
    cyl(p, m['glass'], 'SugarJar', 0.15, 0.05, 0.054, 0.080, 0.145, verts=20, open_ends=True)
    cyl(p, m['marks'], 'SugarCubes', 0.15, 0.05, 0.062, 0.062, 0.072, verts=16)
    cyl(p, m['brass'], 'JarLid', 0.15, 0.05, 0.198, 0.084, 0.028, verts=20, bevel=0.008)
    sphere(p, m['brass'], 'LidKnob', 0.15, 0.05, 0.240, 0.022, segs=12, rings=8)
    box(p, m['brass'], 'TeaSpoon', 0.15, -0.13, 0.056, 0.19, 0.024, 0.012, bevel=0.004, rot=(0, 0, 0.22))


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


def build_f06(m):  # Chem Pour-Over Glass Carafe & Espresso Set 1x1 L
    p = add_empty('PourOverCarafe')
    box(p, m['accent'], 'CoasterTray', 0, 0, 0.0, 0.66, 0.44, 0.036, bevel=0.014, segments=2)
    cone(p, m['glass'], 'CarafeBase', -0.10, 0, 0.036, 0.145, 0.065, 0.19, verts=24)
    cone(p, m['glass'], 'CarafeFunnel', -0.10, 0, 0.226, 0.065, 0.155, 0.15, verts=24)
    cyl(p, m['primary'], 'WoodCollar', -0.10, 0, 0.18, 0.078, 0.085, verts=22, bevel=0.01)
    torus(p, m['brass'], 'CollarTie', -0.10, 0, 0.222, 0.081, 0.011)
    cone(p, m['liquid'], 'AmberBrew', -0.10, 0, 0.044, 0.125, 0.075, 0.11, verts=22)
    cyl(p, m['marks'], 'FilterCone', -0.10, 0, 0.27, 0.125, 0.09, verts=20)
    cyl(p, m['primary'], 'EspressoCup', 0.17, -0.02, 0.036, 0.088, 0.115, verts=22, bevel=0.016)
    torus(p, m['accent'], 'CupRim', 0.17, -0.02, 0.150, 0.080, 0.011)
    torus(p, m['brass'], 'CupHandle', 0.26, -0.02, 0.095, 0.038, 0.012, rot=(math.pi / 2, 0, 0))
    cyl(p, m['liquid'], 'CoffeeCrema', 0.17, -0.02, 0.148, 0.072, 0.014, verts=18)


def build_f07(m):  # Open Lab Journal, Fountain Pen & Magnifier 1x1 L
    p = add_empty('Notebook')
    box(p, m['accent'], 'LeatherCover', 0, 0, 0.0, 0.76, 0.56, 0.035, bevel=0.014, segments=2)
    box(p, m['primary'], 'LeftPages', -0.18, 0, 0.035, 0.34, 0.49, 0.055, bevel=0.012, rot=(0, -0.06, 0))
    box(p, m['marks'], 'RightPages', 0.18, 0, 0.035, 0.34, 0.49, 0.055, bevel=0.012, rot=(0, 0.06, 0))
    cyl(p, m['accent'], 'SpineCrease', 0, 0, 0.025, 0.032, 0.54, verts=16, rot=(math.pi / 2, 0, 0))
    box(p, m['liquid'], 'SilkBookmark', 0.14, -0.28, 0.05, 0.045, 0.16, 0.014, bevel=0.004, rot=(0, 0, -0.14))
    cyl(p, m['brass'], 'FountainPen', -0.16, -0.04, 0.105, 0.016, 0.34, verts=14, rot=(math.pi / 2, 0, 0.42))
    torus(p, m['brass'], 'MagRim', 0.16, 0.04, 0.115, 0.095, 0.014)
    cyl(p, m['glass'], 'MagLens', 0.16, 0.04, 0.108, 0.085, 0.014, verts=22)
    cyl(p, m['accent'], 'MagHandle', 0.28, -0.09, 0.11, 0.016, 0.16, verts=12, rot=(math.pi / 2, 0, -0.65))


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


def build_lamp(m):  # Ribbed Dome Mushroom Lamp with Brass Base & Dimmer Knob 1x1 M
    p = add_empty('MushroomLamp')
    cyl(p, m['brass'], 'PlinthBase', 0, 0, 0.0, 0.25, 0.05, bevel=0.018, segments=3)
    torus(p, m['accent'], 'BaseStep', 0, 0, 0.055, 0.17, 0.028)
    cyl(p, m['brass'], 'DimmerKnob', 0.16, -0.12, 0.05, 0.028, 0.035, verts=14)
    cyl(p, m['brass'], 'SlenderStem', 0, 0, 0.06, 0.062, 0.44, verts=20)
    cone(p, m['primary'], 'FlutedDome', 0, 0, 0.43, 0.40, 0.13, 0.27, verts=32)
    sphere(p, m['brass'], 'TopFinial', 0, 0, 0.705, 0.045, segs=14, rings=10)
    torus(p, m['liquid'], 'WarmDiffuser', 0, 0, 0.435, 0.32, 0.036)
    for a in (0, 2.094, 4.188):
        sphere(p, m['marks'], f'AccentDot_{a:.1f}', math.cos(a) * 0.21, math.sin(a) * 0.21, 0.56, 0.044, segs=12, rings=8)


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


def build_prism(m):  # UV-Vis / Optical spectrometer 2x1 M
    p = add_empty('Spectrometer')
    box(p, m['primary'], 'Deck', 0, 0, 0.0, 1.78, 0.84, 0.16, bevel=0.024)
    box(p, m['accent'], 'Housing', -0.25, 0.04, 0.16, 0.98, 0.62, 0.44, bevel=0.025)
    cyl(p, m['accent'], 'Collimator', 0.46, 0.0, 0.36, 0.10, 0.42, rot=(0, math.pi / 2, 0))
    box(p, m['liquid'], 'SpectrumScreen', -0.25, -0.28, 0.24, 0.68, 0.04, 0.28, bevel=0.008)
    cone(p, m['glass'], 'Prism', -0.25, 0.04, 0.62, 0.18, 0.02, 0.22, verts=3)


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


def build_host(m):  # Hero 2.2-head-tall ACNH / blind-box designer-toy chibi researcher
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

    # Tailored cream lab coat over knit cardigan + tie + pockets + 3 brass buttons
    bake_mods(cone(body, m['primary'], 'TorsoCoat', 0, 0, -0.22, 0.23, 0.16, 0.42))
    bake_mods(box(body, m['sweater'], 'KnitCardigan', 0, -0.145, -0.02, 0.14, 0.06, 0.26, bevel=0.014, segments=2))
    bake_mods(box(body, m['tie'], 'CollarTie', 0, -0.172, 0.04, 0.046, 0.025, 0.12, bevel=0.006, segments=2))
    for sx in (-1, 1):
        bake_mods(box(body, m['primary'], f'Lapel_{sx}', sx * 0.084, -0.162, 0.06, 0.070, 0.036, 0.16, bevel=0.010, rot=(0, 0, -0.26 * sx), segments=2))
        bake_mods(box(body, m['primary'], f'HipPocket_{sx}', sx * 0.125, -0.172, -0.15, 0.075, 0.035, 0.09, bevel=0.010, segments=2))
    bake_mods(box(body, m['accent'], 'ChestPocket', 0.092, -0.178, 0.02, 0.076, 0.026, 0.082, bevel=0.008, segments=2))
    bake_mods(cyl(body, m['liquid'], 'PocketPen', 0.092, -0.184, 0.06, 0.010, 0.075, verts=10))
    for bz in (0.01, -0.065, -0.14):
        bake_mods(sphere(body, m['brass'], f'CoatButton_{bz:.2f}', 0.0, -0.192, bz, 0.017, segs=12, rings=8))

    # 2.2-head-tall head with sculpted ears, button nose, glossy dual-catchlight eyes, smile & blush
    head = add_empty('HeadRoot', parent=body, loc=(0, 0, 0.49))
    bake_mods(sphere(head, m['skin'], 'HeadSphere', 0, 0, 0.0, 0.305, scale=(1.03, 0.98, 0.98), segs=24, rings=16))
    for sx in (-1, 1):
        bake_mods(sphere(head, m['skin'], f'Ear_{sx}', 0.295 * sx, 0.0, -0.02, 0.068, scale=(0.55, 0.72, 1.0), segs=12, rings=8))
    bake_mods(sphere(head, m['blush'], 'ButtonNose', 0, -0.298, -0.035, 0.024, scale=(1.0, 0.75, 0.75), segs=10, rings=6))
    bake_mods(box(head, m['tie'], 'Smile', 0, -0.286, -0.095, 0.048, 0.018, 0.012, bevel=0.004, segments=2))

    # Expressive eyes (sclera halo + iris + twin catchlights + sculpted brows + rosy cheeks)
    for s in (-1, 1):
        bake_mods(sphere(head, m['marks'], f'Sclera_{s}', 0.112 * s, -0.270, -0.008, 0.040, scale=(1.0, 0.48, 1.18), segs=14, rings=10))
        bake_mods(sphere(head, m['eye'], f'Iris_{s}', 0.114 * s, -0.282, -0.008, 0.031, scale=(0.95, 0.46, 1.12), segs=14, rings=10))
        bake_mods(sphere(head, m['marks'], f'CatchHi_{s}', 0.123 * s, -0.296, 0.006, 0.011, segs=10, rings=6))
        bake_mods(sphere(head, m['marks'], f'CatchLo_{s}', 0.104 * s, -0.294, -0.022, 0.006, segs=8, rings=6))
        bake_mods(box(head, m['hair'], f'Brow_{s}', 0.112 * s, -0.272, 0.062, 0.068, 0.018, 0.016, bevel=0.005, rot=(0, 0.14 * s, 0), segments=2))
        bake_mods(sphere(head, m['blush'], f'Blush_{s}', 0.172 * s, -0.252, -0.078, 0.052, scale=(1.1, 0.35, 0.58), segs=12, rings=8))

    # 4 Sculpted Toggleable Hairstyle Groups sharing mat_hair
    hs_bob = add_empty('HairStyle_bob', parent=head)
    bake_mods(sphere(hs_bob, m['hair'], 'BobCrown', 0, 0.035, 0.06, 0.312, scale=(1.04, 1.03, 0.96), segs=22, rings=14))
    bake_mods(sphere(hs_bob, m['hair'], 'BobTop', 0, -0.02, 0.22, 0.20, scale=(1.22, 1.04, 0.68), segs=16, rings=10))
    for sx, bx in ((-1, -0.11), (0, 0.0), (1, 0.11)):
        bake_mods(sphere(hs_bob, m['hair'], f'BobBang_{sx}', bx, -0.235, 0.155, 0.095, scale=(1.0, 0.68, 0.9), segs=12, rings=8))
    for sx in (-1, 1):
        bake_mods(sphere(hs_bob, m['hair'], f'BobLock_{sx}', 0.26 * sx, -0.08, 0.01, 0.092, scale=(0.65, 0.85, 1.42), segs=12, rings=8))

    hs_spiky = add_empty('HairStyle_spiky', parent=head)
    bake_mods(sphere(hs_spiky, m['hair'], 'SpikyCap', 0, 0.03, 0.07, 0.308, scale=(1.02, 1.02, 0.95), segs=18, rings=12))
    for i, (sx, sy, sz, rx, ry) in enumerate((
        (-0.14, -0.18, 0.22, -0.4, 0.4), (0.0, -0.20, 0.26, -0.45, 0.0), (0.14, -0.18, 0.22, -0.4, -0.4),
        (-0.18, 0.04, 0.28, 0.2, 0.55), (0.0, 0.08, 0.32, 0.35, 0.0), (0.18, 0.04, 0.28, 0.2, -0.55),
    )):
        bake_mods(cone(hs_spiky, m['hair'], f'SpikyTuft_{i}', sx, sy, sz, 0.082, 0.008, 0.19, verts=12, rot=(rx, ry, 0)))

    hs_bun = add_empty('HairStyle_bun', parent=head)
    bake_mods(sphere(hs_bun, m['hair'], 'BunCap', 0, 0.03, 0.055, 0.310, scale=(1.03, 1.02, 0.95), segs=18, rings=12))
    for sx in (-1, 1):
        bake_mods(sphere(hs_bun, m['hair'], f'BunOrb_{sx}', 0.22 * sx, 0.02, 0.29, 0.125, segs=14, rings=10))
        bake_mods(sphere(hs_bun, m['hair'], f'BunBang_{sx}', 0.10 * sx, -0.24, 0.155, 0.095, scale=(1.05, 0.65, 0.85), segs=12, rings=8))

    hs_wavy = add_empty('HairStyle_wavy', parent=head)
    bake_mods(sphere(hs_wavy, m['hair'], 'WavyCrown', 0, 0.04, 0.055, 0.314, scale=(1.06, 1.04, 0.97), segs=18, rings=12))
    for sx in (-1, 1):
        bake_mods(sphere(hs_wavy, m['hair'], f'WavyCurtain_{sx}', 0.25 * sx, -0.06, -0.06, 0.11, scale=(0.68, 0.95, 1.65), segs=12, rings=8))
        bake_mods(sphere(hs_wavy, m['hair'], f'WavyFlare_{sx}', 0.27 * sx, -0.02, -0.18, 0.105, scale=(0.85, 0.9, 1.0), segs=12, rings=8))
        bake_mods(sphere(hs_wavy, m['hair'], f'WavyBang_{sx}', 0.11 * sx, -0.24, 0.14, 0.095, scale=(1.1, 0.68, 0.92), segs=12, rings=8))

    # Articulated arms with rolled cuffs & rounded hands
    arm_l = add_empty('ArmLPivot', parent=body, loc=(-0.215, 0, 0.14))
    bake_mods(cyl(arm_l, m['primary'], 'SleeveL', 0, 0, -0.15, 0.056, 0.15, verts=16, bevel=0.014, segments=2))
    bake_mods(cyl(arm_l, m['marks'], 'CuffL', 0, 0, -0.175, 0.060, 0.032, verts=16, bevel=0.008, segments=2))
    bake_mods(sphere(arm_l, m['skin'], 'HandL', 0, 0, -0.205, 0.052, segs=12, rings=8))

    arm_r = add_empty('ArmRPivot', parent=body, loc=(0.215, 0, 0.14))
    bake_mods(cyl(arm_r, m['primary'], 'SleeveR', 0, 0, -0.15, 0.056, 0.15, verts=16, bevel=0.014, segments=2))
    bake_mods(cyl(arm_r, m['marks'], 'CuffR', 0, 0, -0.175, 0.060, 0.032, verts=16, bevel=0.008, segments=2))
    bake_mods(sphere(arm_r, m['skin'], 'HandR', 0, 0, -0.205, 0.052, segs=12, rings=8))

    # Articulated cocoa trousers + two-tone chunky loafers
    leg_l = add_empty('LegLPivot', parent=body, loc=(-0.09, 0, -0.20))
    bake_mods(cyl(leg_l, m['pants'], 'LegL', 0, 0, -0.21, 0.072, 0.21, verts=16, bevel=0.018, segments=2))
    bake_mods(box(leg_l, m['shoes'], 'ShoeL', 0, -0.03, -0.26, 0.128, 0.19, 0.058, bevel=0.020, segments=2))
    bake_mods(box(leg_l, m['marks'], 'ShoeSoleL', 0, -0.03, -0.28, 0.134, 0.196, 0.022, bevel=0.008, segments=2))

    leg_r = add_empty('LegRPivot', parent=body, loc=(0.09, 0, -0.20))
    bake_mods(cyl(leg_r, m['pants'], 'LegR', 0, 0, -0.21, 0.072, 0.21, verts=16, bevel=0.018, segments=2))
    bake_mods(box(leg_r, m['shoes'], 'ShoeR', 0, -0.03, -0.26, 0.128, 0.19, 0.058, bevel=0.020, segments=2))
    bake_mods(box(leg_r, m['marks'], 'ShoeSoleR', 0, -0.03, -0.28, 0.134, 0.196, 0.022, bevel=0.008, segments=2))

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


for fname, builder in BUILDERS.items():
    reset_scene()
    mats = default_mats()
    builder(mats)
    if fname in AO_TARGETS:
        bake_res = 1024 if fname == 'bench.glb' else 512
        apply_ao_bake(mats, res=bake_res, samples=64)
    export_glb(fname, with_anims=False)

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
print(f'Generated {len(BUILDERS) + 1} GLB assets in {OUT}')
