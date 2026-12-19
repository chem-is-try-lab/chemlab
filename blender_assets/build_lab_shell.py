"""
Procedural Blender 4.3 architectural generator for Luminous Chem Lab (Enclosed 6-Style Interior Edition).
Generates assets/models/lab_shell.glb with full enclosed walls, ceiling, extended seamless floor,
panoramic sunlit left window, entrance doorway, and 6 toggleable architectural StyleAccents_<id> groups:
  - StyleAccents_classic: timber rafters, brass school wall clock, chalk rail & coat hooks
  - StyleAccents_greenhouse: arched conservatory mullions, overhead hanging herbarium beam, tiered plant shelf
  - StyleAccents_cleanroom: brushed steel ceiling LED troffers, HEPA laminar filtration bay, safety console
  - StyleAccents_apothecary: tall walnut apothecary bookcase along right wall, brass sconces, ornate crown rail
  - StyleAccents_observatory: suspended brass celestial armillary chandelier, illuminated star-chart alcove
  - StyleAccents_marine: coastal beadboard ribs, brass porthole right window, glass float & carboy shelf

All 10x10 playable floor coords sit in Blender X in [-5,5], Y in [-5,5], floor Z = 0.
Apple Silicon Metal GPU Cycles auto-detection + OpenImageDenoise.
"""
import math
import bpy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets' / 'models'
OUT.mkdir(parents=True, exist_ok=True)


def make_mat(name, color, roughness=0.75, metallic=0.0, glow=0.0, alpha=1.0):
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


def make_empty(name, parent=None, loc=(0, 0, 0)):
    ob = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    if parent:
        ob.parent = parent
    return ob


def finish_mesh(parent, mat, name, bevel=0.015, segments=2):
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


def add_box(parent, mat, name, x, y, z_bot, sx, sy, sz, bevel=0.016, segments=2, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, y, z_bot + sz / 2.0), rotation=rot)
    ob = bpy.context.object
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(parent, mat, name, bevel=bevel, segments=segments)


def add_cyl(parent, mat, name, x, y, z_bot, r, h, verts=24, bevel=0.008, segments=2, scale=(1, 1, 1), rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=r, depth=h, end_fill_type='NGON',
        location=(x, y, z_bot + h / 2.0), rotation=rot
    )
    ob = bpy.context.object
    if scale != (1, 1, 1):
        ob.scale = scale
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(parent, mat, name, bevel=bevel, segments=segments)


def add_sphere(parent, mat, name, x, y, z, r, scale=(1, 1, 1), segs=14, rings=10):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=r, location=(x, y, z))
    ob = bpy.context.object
    if scale != (1, 1, 1):
        ob.scale = scale
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(parent, mat, name, bevel=0)


def add_torus(parent, mat, name, x, y, z, major_r, minor_r, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r, minor_radius=minor_r,
        major_segments=36, minor_segments=10,
        location=(x, y, z), rotation=rot
    )
    return finish_mesh(parent, mat, name, bevel=0)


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
                    print(f'Cycles GPU enabled via {backend}: {[d.name for d in gpu_devs]}')
                    break
            except Exception:
                continue
    except Exception:
        used_gpu = False

    if not used_gpu:
        scene.cycles.device = 'CPU'
        print('Cycles using CPU')
    return used_gpu


def map_planar_uv0(ob, fn):
    mesh = ob.data
    while len(mesh.uv_layers) > 0:
        mesh.uv_layers.remove(mesh.uv_layers[0])
    uv0 = mesh.uv_layers.new(name='UVMap')
    uv0.active = True
    uv0.active_render = True
    ox, oy, oz = ob.location
    for poly in mesh.polygons:
        for loop_idx in poly.loop_indices:
            v = mesh.vertices[mesh.loops[loop_idx].vertex_index]
            uv0.data[loop_idx].uv = fn(v.co.x + ox, v.co.y + oy, v.co.z + oz)


def create_uv0(solid_objs, floor_obj, wall_objs, pt_board_obj, cork_board_obj, rug_obj, lounge_obj):
    # Scale UV0 consistently (10.04m per repeat) across extended interior floor
    map_planar_uv0(floor_obj, lambda wx, wy, _wz: ((wx + 5.02) / 10.04, (wy + 5.02) / 10.04))
    map_planar_uv0(pt_board_obj, lambda wx, _wy, wz: ((wx - (-1.45)) / 2.60, (wz - 1.21) / 1.12))
    map_planar_uv0(cork_board_obj, lambda wx, _wy, wz: ((wx - 2.08) / 1.20, (wz - 1.36) / 0.88))
    map_planar_uv0(rug_obj, lambda wx, wy, _wz: ((wx - 0.0 + 1.42) / 2.84, (wy - (-0.75) + 0.86) / 1.72))
    map_planar_uv0(lounge_obj, lambda wx, wy, _wz: ((wx - (-3.15) + 1.12) / 2.24, (wy - (-3.05) + 0.92) / 1.84))

    wall_set = set(wall_objs)
    special = {floor_obj, pt_board_obj, cork_board_obj, rug_obj, lounge_obj}
    for ob in solid_objs:
        if ob in special:
            continue
        mesh = ob.data
        while len(mesh.uv_layers) > 0:
            mesh.uv_layers.remove(mesh.uv_layers[0])
        uv0 = mesh.uv_layers.new(name='UVMap')
        uv0.active = True
        uv0.active_render = True

        bpy.ops.object.select_all(action='DESELECT')
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.cube_project(cube_size=4.2 if ob in wall_set else 2.2)
        bpy.ops.object.mode_set(mode='OBJECT')


def build_lab_shell():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'

    m_floor = make_mat('mat_floor', (0.89, 0.75, 0.56), roughness=0.64)
    m_wall = make_mat('mat_wall', (0.93, 0.89, 0.82), roughness=0.90)
    m_trim = make_mat('mat_trim', (0.68, 0.46, 0.28), roughness=0.58)
    m_wood = make_mat('mat_wood', (0.76, 0.53, 0.34), roughness=0.60)
    m_plinth = make_mat('mat_plinth', (0.36, 0.22, 0.14), roughness=0.68)
    m_ceiling = make_mat('mat_ceiling', (0.95, 0.92, 0.86), roughness=0.92)
    m_brass = make_mat('mat_brass', (0.80, 0.62, 0.34), roughness=0.28, metallic=0.85)
    m_steel = make_mat('mat_steel', (0.78, 0.82, 0.86), roughness=0.30, metallic=0.78)
    m_glass = make_mat('mat_glass', (0.78, 0.93, 1.0), roughness=0.08, alpha=0.22)
    m_sky = make_mat('mat_window_sky', (0.76, 0.90, 1.0), roughness=0.95, glow=0.72)
    m_led = make_mat('mat_led', (1.0, 0.90, 0.66), roughness=0.30, glow=1.35)
    m_exit = make_mat('mat_exit', (0.78, 0.61, 0.35), roughness=0.34, metallic=0.75)

    m_rug = make_mat('mat_rug', (0.82, 0.91, 0.86), roughness=0.94)
    m_lounge = make_mat('mat_lounge_mat', (0.95, 0.86, 0.76), roughness=0.92)
    m_pt_board = make_mat('mat_pt_board', (0.99, 0.97, 0.93), roughness=0.72)
    m_cork_board = make_mat('mat_cork_board', (0.82, 0.62, 0.42), roughness=0.86)
    m_terracotta = make_mat('mat_terracotta', (0.84, 0.46, 0.33), roughness=0.76)
    m_plant = make_mat('mat_plant', (0.36, 0.68, 0.45), roughness=0.72)
    m_liq_sky = make_mat('mat_liq_sky', (0.45, 0.80, 0.96), roughness=0.25, glow=1.15)
    m_liq_coral = make_mat('mat_liq_coral', (0.96, 0.56, 0.62), roughness=0.25, glow=1.15)

    root = make_empty('EnclosedLabInterior')

    # 1. Extended Seamless Floor & Ceiling Enclosure (zero exterior void visible from inside camera)
    # Interior playable 10x10 region spans x in [-5,5], y in [-5,5]; floor extends back to y = -8.6 behind camera.
    floor_obj = add_box(root, m_floor, 'CozyFloor', 0.0, -1.68, -0.06, 10.60, 13.90, 0.06, bevel=0.0, segments=1)
    add_box(root, m_ceiling, 'LabCeiling', 0.0, -1.68, 4.42, 10.70, 14.00, 0.16, bevel=0.0, segments=1)

    # 2. Full-Height Enclosed Walls (height 4.45m) + Baseboard + Dado Rail + Wainscoting
    back_wall = add_box(root, m_wall, 'BackWall', 0.0, 5.14, 0.0, 10.60, 0.28, 4.45, bevel=0.02, segments=2)
    add_box(root, m_trim, 'BackBaseboard', 0.0, 4.99, 0.0, 10.16, 0.06, 0.18, bevel=0.014, segments=2)
    add_box(root, m_wood, 'BackChairRail', 0.0, 4.99, 0.96, 10.16, 0.045, 0.065, bevel=0.012, segments=2)
    add_box(root, m_trim, 'BackCrownTrim', 0.0, 4.97, 4.28, 10.20, 0.08, 0.14, bevel=0.018, segments=2)
    for wx in (-3.6, -1.2, 1.2, 3.6):
        add_box(root, m_wood, f'BackWainscot_{wx:.1f}', wx, 5.00, 0.28, 1.95, 0.025, 0.56, bevel=0.008, segments=2)

    # Left Wall (Boolean-Cut 4-Pane Sunlit Panoramic Window Y in [-2.3, 2.3], Z in [1.04, 2.66])
    left_wall = add_box(root, m_wall, 'LeftWall', -5.14, -1.68, 0.0, 0.28, 13.90, 4.45, bevel=0.0, segments=2)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-5.14, 0.0, 1.85))
    cutter = bpy.context.object
    cutter.name = 'WinCutter'
    cutter.scale = (0.65, 4.56, 1.62)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bool_mod = left_wall.modifiers.new('CutWindow', 'BOOLEAN')
    bool_mod.operation = 'DIFFERENCE'
    bool_mod.object = cutter
    bpy.context.view_layer.objects.active = left_wall
    bpy.ops.object.modifier_apply(modifier='CutWindow')
    bpy.data.objects.remove(cutter, do_unlink=True)
    bevel_lw = left_wall.modifiers.new('Fillet', 'BEVEL')
    bevel_lw.width = 0.022
    bevel_lw.segments = 2
    bevel_lw.limit_method = 'ANGLE'

    add_box(root, m_trim, 'LeftBaseboard', -4.99, -1.68, 0.0, 0.06, 13.70, 0.18, bevel=0.014, segments=2)
    add_box(root, m_wood, 'LeftChairRailFront', -4.99, -5.45, 0.96, 0.045, 6.32, 0.065, bevel=0.012, segments=2)
    add_box(root, m_wood, 'LeftChairRailBack', -4.99, 3.62, 0.96, 0.045, 2.74, 0.065, bevel=0.012, segments=2)
    add_box(root, m_trim, 'LeftCrownTrim', -4.97, -1.68, 4.28, 0.08, 13.70, 0.14, bevel=0.018, segments=2)
    for wy in (-3.65, 3.65):
        add_box(root, m_wood, f'LeftWainscot_{wy:.1f}', -5.00, wy, 0.28, 0.025, 2.15, 0.56, bevel=0.008, segments=2)

    # Right Wall (Enclosed x = +5.14) + Baseboard, Chair Rail, Crown Trim & Lab Entrance Doorway
    right_wall = add_box(root, m_wall, 'RightWall', 5.14, -1.68, 0.0, 0.28, 13.90, 4.45, bevel=0.02, segments=2)
    add_box(root, m_trim, 'RightBaseboard', 4.99, -1.68, 0.0, 0.06, 13.70, 0.18, bevel=0.014, segments=2)
    add_box(root, m_wood, 'RightChairRailFront', 4.99, -5.95, 0.96, 0.045, 2.90, 0.065, bevel=0.012, segments=2)
    add_box(root, m_wood, 'RightChairRailBack', 4.99, 1.35, 0.96, 0.045, 7.20, 0.065, bevel=0.012, segments=2)
    add_box(root, m_trim, 'RightCrownTrim', 4.97, -1.68, 4.28, 0.08, 13.70, 0.14, bevel=0.018, segments=2)
    for wy in (3.65, 1.35, -1.10):
        add_box(root, m_wood, f'RightWainscot_{wy:.1f}', 5.00, wy, 0.28, 0.025, 1.95, 0.56, bevel=0.008, segments=2)

    # Lab Entrance Door on Right Wall near (9,9) (y = -3.65)
    add_box(root, m_trim, 'DoorFrame', 4.99, -3.65, 0.0, 0.10, 1.34, 2.38, bevel=0.018, segments=2)
    add_box(root, m_plinth, 'DoorLeaf', 5.01, -3.65, 0.02, 0.06, 1.16, 2.28, bevel=0.012, segments=2)
    add_box(root, m_glass, 'DoorGlass', 4.98, -3.65, 1.32, 0.03, 0.52, 0.72, bevel=0.0)
    add_box(root, m_brass, 'DoorHandle', 4.94, -4.08, 1.02, 0.06, 0.14, 0.035, bevel=0.008, segments=2)

    # Front Wall behind camera (y = -8.45) to fully close the room box on 360 orbits
    front_wall = add_box(root, m_wall, 'FrontWall', 0.0, -8.45, 0.0, 10.60, 0.28, 4.45, bevel=0.0, segments=1)

    # 3. Left Window Frames + Sill Prop Details
    add_box(root, m_trim, 'WindowSill', -4.95, 0.0, 0.98, 0.36, 4.78, 0.08, bevel=0.020, segments=3)
    add_box(root, m_trim, 'WindowHead', -5.04, 0.0, 2.63, 0.28, 4.74, 0.08, bevel=0.018, segments=3)
    for wy in (-2.28, -1.14, 0.0, 1.14, 2.28):
        add_box(root, m_trim, f'WindowMullion_{wy:.1f}', -5.03, wy, 1.04, 0.14, 0.085, 1.62, bevel=0.014, segments=2)
    add_box(root, m_trim, 'WindowTransom', -5.03, 0.0, 2.12, 0.12, 4.56, 0.065, bevel=0.012, segments=2)
    add_box(root, m_glass, 'WindowGlass', -5.14, 0.0, 1.04, 0.02, 4.56, 1.62, bevel=0.0)
    add_box(root, m_sky, 'WindowSky', -5.32, 0.0, 0.90, 0.02, 5.10, 1.92, bevel=0.0)

    add_cyl(root, m_terracotta, 'SillPot', -4.88, -1.62, 1.06, 0.078, 0.105, verts=16, bevel=0.012, segments=2)
    add_cyl(root, m_terracotta, 'SillPotRim', -4.88, -1.62, 1.148, 0.086, 0.024, verts=16, bevel=0.008, segments=2)
    add_sphere(root, m_plant, 'SillLeafC', -4.88, -1.62, 1.20, 0.052, scale=(1.0, 1.0, 0.72), segs=10, rings=6)
    for ang_deg in (0, 72, 144, 216, 288):
        rad = math.radians(ang_deg)
        add_sphere(
            root, m_plant, f'SillPetal_{ang_deg}',
            -4.88 + math.cos(rad) * 0.044, -1.62 + math.sin(rad) * 0.044, 1.185,
            0.036, scale=(1.1, 0.85, 0.60), segs=8, rings=6
        )
    add_cyl(root, m_glass, 'SillFlask1', -4.89, 1.48, 1.06, 0.048, 0.145, verts=14, bevel=0.006, segments=2)
    add_cyl(root, m_liq_sky, 'SillLiq1', -4.89, 1.48, 1.066, 0.038, 0.082, verts=12, bevel=0.004, segments=2)
    add_cyl(root, m_glass, 'SillFlask2', -4.89, 1.66, 1.06, 0.042, 0.115, verts=14, bevel=0.006, segments=2)
    add_cyl(root, m_liq_coral, 'SillLiq2', -4.89, 1.66, 1.066, 0.032, 0.062, verts=12, bevel=0.004, segments=2)

    # 4. Warm Timber Ceiling Cross-Beams & Cove Strip
    add_box(root, m_wood, 'CeilingFrieze', 0.0, 4.97, 3.18, 9.95, 0.06, 0.24, bevel=0.014, segments=2)
    add_box(root, m_led, 'CoveLightStrip', 0.0, 4.93, 3.12, 9.20, 0.05, 0.035, bevel=0.006, segments=2)

    # 5. Back Wall Periodic Table & Cork Board (planar UV0)
    add_box(root, m_trim, 'PeriodicFrame', -0.40, 4.97, 1.25, 2.78, 0.065, 1.26, bevel=0.016, segments=2)
    pt_board_obj = add_box(root, m_pt_board, 'PeriodicBoard', -0.40, 4.94, 1.31, 2.60, 0.03, 1.12, bevel=0.005, segments=2)

    add_box(root, m_trim, 'CorkFrame', 2.48, 4.97, 1.36, 1.34, 0.065, 1.00, bevel=0.016, segments=2)
    cork_board_obj = add_box(root, m_cork_board, 'CorkBoard', 2.48, 4.94, 1.42, 1.20, 0.03, 0.88, bevel=0.005, segments=2)

    # 6. Cozy Floor Rugs & Doorway Brass Threshold
    rug_obj = add_cyl(
        root, m_rug, 'CozyRug', 0.0, -0.75, 0.0, 1.0, 0.012,
        verts=40, bevel=0.004, segments=2, scale=(1.42, 0.86, 1.0)
    )
    lounge_obj = add_cyl(
        root, m_lounge, 'LoungeMat', -3.15, -3.05, 0.0, 1.0, 0.010,
        verts=36, bevel=0.004, segments=2, scale=(1.12, 0.92, 1.0)
    )
    add_box(root, m_trim, 'ExitThreshold', 4.50, -4.92, 0.0, 0.92, 0.08, 0.018, bevel=0.007, segments=2)
    add_box(root, m_exit, 'ExitBeacon', 4.50, -4.80, 0.0, 0.72, 0.08, 0.012, bevel=0.005, segments=2)

    # 7. Six Genuinely Distinct Architectural Feature Groups (StyleAccents_<id>)
    # (7a) Classic HKDSE School Lab: ceiling rafters, brass wall clock, chalk ledge & coat hooks
    g_classic = make_empty('StyleAccents_classic', parent=root)
    for idx, by in enumerate((4.78, 2.1, -0.6, -3.3)):
        add_box(g_classic, m_trim, f'ClassicBeam_{idx}', 0.0, by, 4.02, 9.96, 0.18, 0.32, bevel=0.022, segments=2)
    add_cyl(g_classic, m_brass, 'ClassicClockRim', -0.40, 4.94, 2.66, 0.32, 0.06, verts=28, bevel=0.01, rot=(math.pi / 2, 0, 0))
    add_cyl(g_classic, m_pt_board, 'ClassicClockFace', -0.40, 4.91, 2.66, 0.27, 0.03, verts=28, bevel=0.0, rot=(math.pi / 2, 0, 0))
    add_box(g_classic, m_trim, 'ClassicChalkRail', -0.40, 4.88, 1.15, 2.78, 0.14, 0.055, bevel=0.012, segments=2)
    add_box(g_classic, m_wood, 'ClassicCoatRail', 4.96, -1.2, 1.56, 0.05, 1.40, 0.12, bevel=0.012, segments=2)
    for hy in (-1.65, -1.20, -0.75):
        add_cyl(g_classic, m_brass, f'ClassicHook_{hy:.2f}', 4.90, hy, 1.56, 0.025, 0.07, verts=12, rot=(0, math.pi / 2, 0))

    # (7b) Botanical Alchemy Conservatory: arched transom woodwork, hanging herbarium beam + tiered plant shelves
    g_green = make_empty('StyleAccents_greenhouse', parent=root)
    for wy in (-1.71, -0.57, 0.57, 1.71):
        add_torus(g_green, m_trim, f'ConservatoryArch_{wy:.2f}', -5.01, wy, 2.38, 0.48, 0.035, rot=(0, math.pi / 2, 0))
    add_box(g_green, m_wood, 'HangingPlantBeam', -2.6, 0.0, 3.65, 0.16, 8.6, 0.18, bevel=0.022, segments=2)
    for hy in (-2.2, 0.0, 2.2):
        add_cyl(g_green, m_brass, f'HangRod_{hy:.1f}', -2.6, hy, 2.98, 0.012, 0.68, verts=10)
        add_cyl(g_green, m_terracotta, f'HangPot_{hy:.1f}', -2.6, hy, 2.76, 0.16, 0.22, verts=16, bevel=0.015)
        add_sphere(g_green, m_plant, f'HangFoliage_{hy:.1f}', -2.6, hy, 3.04, 0.24, scale=(1.2, 1.2, 0.65), segs=12, rings=8)
    # Tiered botanical wall rack on Right Wall back side
    for sz in (1.35, 2.05):
        add_box(g_green, m_wood, f'BotanShelf_{sz:.2f}', 4.78, 2.2, sz, 0.42, 2.40, 0.06, bevel=0.012, segments=2)
        for py in (1.5, 2.2, 2.9):
            add_cyl(g_green, m_terracotta, f'BotanPot_{sz}_{py}', 4.78, py, sz + 0.06, 0.10, 0.14, verts=14, bevel=0.01)
            add_sphere(g_green, m_plant, f'BotanLeaf_{sz}_{py}', 4.78, py, sz + 0.26, 0.14, scale=(1.1, 1.1, 0.72), segs=10, rings=6)

    # (7c) Modern Analytical Cleanroom: flush brushed steel ceiling LED troffers, HEPA wall filtration bay & console
    g_clean = make_empty('StyleAccents_cleanroom', parent=root)
    for tx in (-2.4, 2.4):
        for ty in (2.2, -1.6):
            add_box(g_clean, m_steel, f'TrofferRim_{tx}_{ty}', tx, ty, 4.30, 1.90, 0.85, 0.08, bevel=0.015, segments=2)
            add_box(g_clean, m_led, f'TrofferGlow_{tx}_{ty}', tx, ty, 4.28, 1.72, 0.68, 0.03, bevel=0.0, segments=1)
    # Laminar HEPA hood unit recessed along Back-Right wall
    add_box(g_clean, m_steel, 'HepaHousing', 3.9, 4.82, 2.55, 1.85, 0.36, 1.25, bevel=0.025, segments=2)
    add_box(g_clean, m_glass, 'HepaBaffle', 3.9, 4.64, 2.65, 1.68, 0.04, 0.92, bevel=0.006, segments=2)
    # Right-wall pass-through safety console
    add_box(g_clean, m_steel, 'PassThroughFrame', 4.92, 1.8, 1.35, 0.20, 1.80, 1.25, bevel=0.02, segments=2)
    add_box(g_clean, m_glass, 'PassThroughGlass', 4.84, 1.8, 1.48, 0.04, 1.56, 0.98, bevel=0.0, segments=1)

    # (7d) Vintage Oxford Apothecary: open walnut right-wall bookcase with visible glowing specimen bottles & brass wall sconces
    g_apoth = make_empty('StyleAccents_apothecary', parent=root)
    add_box(g_apoth, m_plinth, 'ApothCaseBack', 4.96, 1.9, 0.0, 0.08, 3.10, 3.35, bevel=0.014, segments=2)
    for py in (0.38, 1.90, 3.42):
        add_box(g_apoth, m_plinth, f'ApothSide_{py:.2f}', 4.78, py, 0.0, 0.34, 0.09, 3.35, bevel=0.014, segments=2)
    add_box(g_apoth, m_trim, 'ApothCrown', 4.76, 1.9, 3.32, 0.42, 3.24, 0.14, bevel=0.02, segments=2)
    for sz in (1.05, 1.75, 2.45):
        add_box(g_apoth, m_wood, f'ApothShelf_{sz:.2f}', 4.78, 1.9, sz, 0.34, 3.00, 0.055, bevel=0.01, segments=2)
        for idx_b, by in enumerate((0.85, 1.45, 2.30, 2.90)):
            mat_b = m_liq_sky if idx_b % 2 == 0 else m_liq_coral
            add_cyl(g_apoth, mat_b, f'ApothJar_{sz}_{by}', 4.74, by, sz + 0.055, 0.072, 0.24, verts=14, bevel=0.008)
            add_cyl(g_apoth, m_brass, f'ApothCap_{sz}_{by}', 4.74, by, sz + 0.295, 0.044, 0.045, verts=12)
    # Vintage Brass Wall Sconces on Back Wall
    for sx in (-2.5, 1.05, 4.15):
        add_cyl(g_apoth, m_brass, f'SconcePlate_{sx:.1f}', sx, 4.96, 2.25, 0.11, 0.04, verts=18, rot=(math.pi / 2, 0, 0))
        add_cyl(g_apoth, m_led, f'SconceShade_{sx:.1f}', sx, 4.78, 2.32, 0.10, 0.18, verts=16, bevel=0.01)

    # (7e) Molecular Star Observatory: suspended brass armillary chandelier + luminous star-chart alcove on right wall
    g_obs = make_empty('StyleAccents_observatory', parent=root)
    add_cyl(g_obs, m_brass, 'ArmillaryStem', 0.0, 0.0, 3.25, 0.035, 1.18, verts=14)
    add_torus(g_obs, m_brass, 'ArmillaryOuter', 0.0, 0.0, 3.18, 0.85, 0.032, rot=(0.35, 0.15, 0))
    add_torus(g_obs, m_brass, 'ArmillaryMid', 0.0, 0.0, 3.18, 0.62, 0.028, rot=(-0.45, 0.35, 0.2))
    add_sphere(g_obs, m_led, 'ArmillaryStar', 0.0, 0.0, 3.18, 0.16, segs=16, rings=12)
    # Illuminated Star-Chart Console Alcove along Right Wall
    add_box(g_obs, m_plinth, 'ObsAlcoveFrame', 4.92, 1.85, 1.15, 0.22, 2.40, 1.65, bevel=0.02, segments=2)
    add_box(g_obs, m_liq_sky, 'ObsChartGlow', 4.82, 1.85, 1.28, 0.03, 2.12, 1.38, bevel=0.005, segments=1)
    add_torus(g_obs, m_brass, 'ObsOrbitRing', 4.80, 1.85, 1.97, 0.48, 0.022, rot=(0, math.pi / 2, 0))

    # (7f) Coastal Electrochemistry Studio: brass porthole window on right wall, glass float shelf & driftwood louvers
    g_marine = make_empty('StyleAccents_marine', parent=root)
    add_torus(g_marine, m_brass, 'PortholeRing', 4.96, 1.85, 2.15, 0.62, 0.075, rot=(0, math.pi / 2, 0))
    add_cyl(g_marine, m_sky, 'PortholeSky', 4.98, 1.85, 2.13, 0.56, 0.04, verts=32, rot=(0, math.pi / 2, 0))
    add_cyl(g_marine, m_glass, 'PortholeGlass', 4.94, 1.85, 2.135, 0.56, 0.03, verts=32, rot=(0, math.pi / 2, 0))
    for ly in (3.8, 1.5, -0.8, -3.1):
        add_box(g_marine, m_wood, f'CoastalLouver_{ly:.1f}', 0.0, ly, 4.16, 9.96, 0.14, 0.20, bevel=0.016, segments=2)
    add_box(g_marine, m_wood, 'MarineSpecimenShelf', 4.78, -0.2, 1.45, 0.40, 1.80, 0.06, bevel=0.012, segments=2)
    for my in (-0.75, -0.2, 0.35):
        add_sphere(g_marine, m_liq_sky, f'GlassFloat_{my:.2f}', 4.78, my, 1.66, 0.14, segs=16, rings=12)

    # 8. Apply modifiers, generate UV0 + UV1, bake denoised 1024^2 Metal Cycles AO
    bake_mats = {
        m_floor, m_wall, m_trim, m_plinth, m_wood, m_ceiling,
        m_pt_board, m_cork_board, m_terracotta, m_plant, m_brass, m_steel
    }
    skip_mats = {m_glass, m_sky, m_led, m_exit, m_rug, m_lounge, m_liq_sky, m_liq_coral}
    solid_objs = []
    hidden_objs = []

    for ob in list(bpy.context.scene.objects):
        if ob.type != 'MESH':
            continue
        bpy.context.view_layer.objects.active = ob
        for mod in list(ob.modifiers):
            try:
                bpy.ops.object.modifier_apply(modifier=mod.name)
            except RuntimeError:
                ob.modifiers.remove(mod)
        mat = ob.active_material
        if mat in skip_mats:
            ob.hide_render = True
            ob.hide_viewport = True
            hidden_objs.append(ob)
        elif mat in bake_mats:
            solid_objs.append(ob)

    create_uv0(solid_objs, floor_obj, [back_wall, left_wall, right_wall, front_wall], pt_board_obj, cork_board_obj, rug_obj, lounge_obj)

    for ob in solid_objs:
        ao_uv = ob.data.uv_layers.new(name='AO_UV')
        ao_uv.active = True
        ao_uv.active_render = False

    bpy.ops.object.select_all(action='DESELECT')
    for ob in solid_objs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = solid_objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.015)
    bpy.ops.object.mode_set(mode='OBJECT')

    ao_img = bpy.data.images.new('Shell_AO', width=1024, height=1024, alpha=False)
    ao_img.colorspace_settings.name = 'Non-Color'
    used_bake_mats = {ob.active_material for ob in solid_objs if ob.active_material in bake_mats}
    tex_nodes = {}
    for mat in used_bake_mats:
        nodes = mat.node_tree.nodes
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = ao_img
        nodes.active = tex
        tex_nodes[mat] = tex

    scene = bpy.context.scene
    configure_cycles_device(scene, samples=64)
    try:
        bpy.ops.object.bake(type='AO')
    except Exception as exc:
        print(f'AO bake retry ({exc}); falling back to safe CPU denoised=False')
        scene.cycles.device = 'CPU'
        scene.cycles.use_denoising = False
        bpy.ops.object.bake(type='AO')
    ao_img.pack()

    gltf_grp = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
    gltf_grp.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
    for mat, tex in tex_nodes.items():
        nt = mat.node_tree
        uv_node = nt.nodes.new('ShaderNodeUVMap')
        uv_node.uv_map = 'AO_UV'
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        grp_node = nt.nodes.new('ShaderNodeGroup')
        grp_node.node_tree = gltf_grp
        nt.links.new(uv_node.outputs['UV'], tex.inputs['Vector'])
        nt.links.new(tex.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Red'], grp_node.inputs['Occlusion'])

    for ob in solid_objs:
        ob.data.uv_layers['UVMap'].active = True
        ob.data.uv_layers['UVMap'].active_render = True
    for ob in (rug_obj, lounge_obj):
        ob.data.uv_layers['UVMap'].active = True
        ob.data.uv_layers['UVMap'].active_render = True

    for ob in hidden_objs:
        ob.hide_render = False
        ob.hide_viewport = False

    out_path = OUT / 'lab_shell.glb'
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
        export_image_format='JPEG',
        export_jpeg_quality=88,
    )
    print(f'Generated {out_path} ({out_path.stat().st_size // 1024} KB)')


build_lab_shell()
