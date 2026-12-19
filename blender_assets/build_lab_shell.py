"""
Procedural Blender 4.3 architectural generator for Luminous Chem Lab (6 Distinct Full-Room Architectures).
Generates assets/models/lab_shell.glb with extended enclosed walls (y in [-9.75, 5.14], ceiling z = 4.85),
sunlit left window, entrance doorway, and 6 completely distinct StyleAccents_<id> room architectures:
  - StyleAccents_classic: Periodic Table board, cork board, oak wainscoting, timber rafters, brass clock & coat hooks
  - StyleAccents_greenhouse: Twin arched glass conservatory back windows, cedar herbarium rack, pergola beams, hanging & tiered plants
  - StyleAccents_cleanroom: Brushed steel modular cladding, wide HEPA laminar hood & overhead ducts, glowing analytical monitor, LED troffers & pass-through bay
  - StyleAccents_apothecary: Twin towering open walnut bookcases flanking a Gothic-arched reagent hearth niche, coffered dark beams, pendant lanterns & brass sconces
  - StyleAccents_observatory: Giant 2.5m backlit molecular-orbital celestial oculus, indigo pilasters, plasma columns, curved dome ribs, brass armillary chandelier & spectroscopy vitrine
  - StyleAccents_marine: Illuminated 3.2m coastal electrolysis aquarium tank with brass bolted frame & electrodes, driftwood shiplap ribs, deck louvers, ship lantern & twin brass portholes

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


def add_half_arch(parent, mat, name, x, y, z_center, radius, tube_r, plane='XZ', segs=16):
    """Build a clean open 180-degree semi-circular arch above z_center with zero lower loop."""
    parts = []
    dtheta = math.pi / segs
    seg_len = 2.0 * radius * math.sin(dtheta / 2.0) * 1.16
    for i in range(segs):
        theta = (i + 0.5) * dtheta
        c = math.cos(theta)
        s = math.sin(theta)
        if plane == 'XZ':
            px = x + radius * c
            py = y
            pz = z_center + radius * s
            rot = (0.0, -theta, 0.0)
        else:  # 'YZ'
            px = x
            py = y + radius * c
            pz = z_center + radius * s
            rot = (theta, 0.0, 0.0)
        bpy.ops.mesh.primitive_cylinder_add(
            vertices=14, radius=tube_r, depth=seg_len, end_fill_type='NGON',
            location=(px, py, pz), rotation=rot
        )
        parts.append(finish_mesh(parent, mat, f'{name}_{i}', bevel=0))
    return parts


def configure_cycles_device(scene, samples=48):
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


def cube_project_uv0(ob, cube_size=2.2):
    mesh = ob.data
    while len(mesh.uv_layers) > 0:
        mesh.uv_layers.remove(mesh.uv_layers[0])
    uv0 = mesh.uv_layers.new(name='UVMap')
    uv0.active = True
    uv0.active_render = True

    prev_hide = ob.hide_viewport
    ob.hide_viewport = False
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.cube_project(cube_size=cube_size)
    bpy.ops.object.mode_set(mode='OBJECT')
    ob.hide_viewport = prev_hide


def build_lab_shell():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'

    # Richer, clearer mid-tone PBR palette (avoid washed-out whites)
    m_floor = make_mat('mat_floor', (0.76, 0.59, 0.40), roughness=0.60)
    m_wall = make_mat('mat_wall', (0.83, 0.78, 0.70), roughness=0.90)
    m_trim = make_mat('mat_trim', (0.52, 0.33, 0.19), roughness=0.56)
    m_wood = make_mat('mat_wood', (0.60, 0.39, 0.23), roughness=0.58)
    m_plinth = make_mat('mat_plinth', (0.28, 0.17, 0.10), roughness=0.64)
    m_ceiling = make_mat('mat_ceiling', (0.84, 0.80, 0.73), roughness=0.92)
    m_brass = make_mat('mat_brass', (0.80, 0.60, 0.28), roughness=0.26, metallic=0.88)
    m_steel = make_mat('mat_steel', (0.68, 0.73, 0.79), roughness=0.28, metallic=0.82)
    m_glass = make_mat('mat_glass', (0.72, 0.90, 0.98), roughness=0.07, alpha=0.24)
    m_sky = make_mat('mat_window_sky', (0.60, 0.82, 0.98), roughness=0.95, glow=0.72)
    m_led = make_mat('mat_led', (1.0, 0.86, 0.58), roughness=0.30, glow=0.85)
    m_exit = make_mat('mat_exit', (0.74, 0.56, 0.30), roughness=0.32, metallic=0.78)

    m_rug = make_mat('mat_rug', (0.72, 0.84, 0.78), roughness=0.94)
    m_pt_board = make_mat('mat_pt_board', (0.95, 0.93, 0.88), roughness=0.72)
    m_cork_board = make_mat('mat_cork_board', (0.72, 0.52, 0.34), roughness=0.86)
    m_obs_chart = make_mat('mat_obs_chart', (0.14, 0.24, 0.48), roughness=0.45, glow=0.85)
    m_aquarium = make_mat('mat_aquarium', (0.10, 0.52, 0.68), roughness=0.20, glow=0.85)
    m_terracotta = make_mat('mat_terracotta', (0.74, 0.38, 0.26), roughness=0.74)
    m_plant = make_mat('mat_plant', (0.28, 0.58, 0.36), roughness=0.70)
    m_liq_sky = make_mat('mat_liq_sky', (0.26, 0.72, 0.94), roughness=0.22, glow=1.05)
    m_liq_coral = make_mat('mat_liq_coral', (0.90, 0.40, 0.48), roughness=0.22, glow=1.05)
    m_liq_mint = make_mat('mat_liq_mint', (0.22, 0.80, 0.62), roughness=0.22, glow=1.05)

    root = make_empty('EnclosedLabInterior')

    # 1. Extended Seamless Floor & Ceiling Enclosure (supports zoomed-out view & wide free camera drag)
    # Interior playable 10x10 region spans x in [-5,5], y in [-5,5]; room extends back to y = -9.75.
    floor_obj = add_box(root, m_floor, 'CozyFloor', 0.0, -2.225, -0.06, 10.60, 15.05, 0.06, bevel=0.0, segments=1)
    add_box(root, m_ceiling, 'LabCeiling', 0.0, -2.225, 4.85, 10.70, 15.15, 0.16, bevel=0.0, segments=1)

    # 2. Full-Height Enclosed Structural Walls (height 4.90m) + Minimal Shared Baseboard / Crown
    back_wall = add_box(root, m_wall, 'BackWall', 0.0, 5.14, 0.0, 10.60, 0.28, 4.90, bevel=0.02, segments=2)
    add_box(root, m_trim, 'BackBaseboard', 0.0, 4.99, 0.0, 10.16, 0.06, 0.18, bevel=0.014, segments=2)
    add_box(root, m_trim, 'BackCrownTrim', 0.0, 4.97, 4.68, 10.20, 0.08, 0.16, bevel=0.018, segments=2)

    # Left Wall (Boolean-Cut 4-Pane Sunlit Panoramic Window Y in [-2.3, 2.3], Z in [1.04, 2.86])
    left_wall = add_box(root, m_wall, 'LeftWall', -5.14, -2.225, 0.0, 0.28, 15.05, 4.90, bevel=0.0, segments=2)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-5.14, 0.0, 1.95))
    cutter = bpy.context.object
    cutter.name = 'WinCutter'
    cutter.scale = (0.65, 4.56, 1.82)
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

    add_box(root, m_trim, 'LeftBaseboard', -4.99, -2.225, 0.0, 0.06, 14.85, 0.18, bevel=0.014, segments=2)
    add_box(root, m_trim, 'LeftCrownTrim', -4.97, -2.225, 4.68, 0.08, 14.85, 0.16, bevel=0.018, segments=2)

    # Right Wall (Enclosed x = +5.14) + Baseboard, Crown Trim & Lab Entrance Doorway
    right_wall = add_box(root, m_wall, 'RightWall', 5.14, -2.225, 0.0, 0.28, 15.05, 4.90, bevel=0.02, segments=2)
    add_box(root, m_trim, 'RightBaseboard', 4.99, -2.225, 0.0, 0.06, 14.85, 0.18, bevel=0.014, segments=2)
    add_box(root, m_trim, 'RightCrownTrim', 4.97, -2.225, 4.68, 0.08, 14.85, 0.16, bevel=0.018, segments=2)

    # Lab Entrance Door on Right Wall near (9,9) (y = -3.65)
    add_box(root, m_trim, 'DoorFrame', 4.99, -3.65, 0.0, 0.10, 1.34, 2.38, bevel=0.018, segments=2)
    add_box(root, m_plinth, 'DoorLeaf', 5.01, -3.65, 0.02, 0.06, 1.16, 2.28, bevel=0.012, segments=2)
    add_box(root, m_glass, 'DoorGlass', 4.98, -3.65, 1.32, 0.03, 0.52, 0.72, bevel=0.0)
    add_box(root, m_brass, 'DoorHandle', 4.94, -4.08, 1.02, 0.06, 0.14, 0.035, bevel=0.008, segments=2)

    # Front Wall behind camera (y = -9.60) to fully close the room box on zoomed-out/wide orbits
    front_wall = add_box(root, m_wall, 'FrontWall', 0.0, -9.60, 0.0, 10.60, 0.28, 4.90, bevel=0.0, segments=1)

    # 3. Left Window Frames + Sill Prop Details
    add_box(root, m_trim, 'WindowSill', -4.95, 0.0, 0.98, 0.36, 4.78, 0.08, bevel=0.020, segments=3)
    add_box(root, m_trim, 'WindowHead', -5.04, 0.0, 2.83, 0.28, 4.74, 0.08, bevel=0.018, segments=3)
    for wy in (-2.28, -1.14, 0.0, 1.14, 2.28):
        add_box(root, m_trim, f'WindowMullion_{wy:.1f}', -5.03, wy, 1.04, 0.14, 0.085, 1.82, bevel=0.014, segments=2)
    add_box(root, m_trim, 'WindowTransom', -5.03, 0.0, 2.24, 0.12, 4.56, 0.065, bevel=0.012, segments=2)
    add_box(root, m_glass, 'WindowGlass', -5.14, 0.0, 1.04, 0.02, 4.56, 1.82, bevel=0.0)
    add_box(root, m_sky, 'WindowSky', -5.32, 0.0, 0.88, 0.02, 5.20, 2.15, bevel=0.0)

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

    # 4. Cozy Center Rug & Doorway Brass Threshold
    rug_obj = add_cyl(
        root, m_rug, 'CozyRug', 0.0, -0.75, 0.0, 1.0, 0.012,
        verts=40, bevel=0.004, segments=2, scale=(1.42, 0.86, 1.0)
    )
    add_box(root, m_trim, 'ExitThreshold', 4.50, -4.92, 0.0, 0.92, 0.08, 0.018, bevel=0.007, segments=2)
    add_box(root, m_exit, 'ExitBeacon', 4.50, -4.80, 0.0, 0.72, 0.08, 0.012, bevel=0.005, segments=2)

    # Collect special UV0 planes across all 6 styles
    planar_boards = []

    # 5. Six Totally Different Full-Room Architectural Feature Groups (StyleAccents_<id>)
    # (5a) CLASSIC HKDSE SCHOOL LAB — Oak wainscoting, Periodic Table + Cork Board, exposed rafters, clock & coat hooks
    g_classic = make_empty('StyleAccents_classic', parent=root)
    add_box(g_classic, m_wood, 'ClassicChairRailB', 0.0, 4.99, 0.96, 10.16, 0.045, 0.065, bevel=0.012, segments=2)
    for wx in (-3.6, -1.2, 1.2, 3.6):
        add_box(g_classic, m_wood, f'ClassicWainscotB_{wx:.1f}', wx, 5.00, 0.26, 1.95, 0.025, 0.58, bevel=0.008, segments=2)
    for wy in (3.65, 1.35, -1.10):
        add_box(g_classic, m_wood, f'ClassicWainscotR_{wy:.1f}', 5.00, wy, 0.26, 0.025, 1.95, 0.58, bevel=0.008, segments=2)
    add_box(g_classic, m_wood, 'ClassicFrieze', 0.0, 4.97, 3.55, 9.95, 0.06, 0.24, bevel=0.014, segments=2)
    add_box(g_classic, m_led, 'CoveLightStrip', 0.0, 4.93, 3.49, 9.20, 0.05, 0.035, bevel=0.006, segments=2)
    add_box(g_classic, m_trim, 'PeriodicFrame', -0.45, 4.97, 1.32, 3.06, 0.07, 1.36, bevel=0.016, segments=2)
    pt_classic = add_box(g_classic, m_pt_board, 'PeriodicBoard', -0.45, 4.935, 1.39, 2.86, 0.03, 1.22, bevel=0.005, segments=2)
    planar_boards.append((pt_classic, lambda wx, _wy, wz: ((wx - (-1.88)) / 2.86, (wz - 1.39) / 1.22)))
    add_box(g_classic, m_trim, 'ClassicChalkRail', -0.45, 4.86, 1.24, 3.06, 0.14, 0.055, bevel=0.012, segments=2)
    add_box(g_classic, m_trim, 'CorkFrame', 2.65, 4.97, 1.44, 1.48, 0.07, 1.08, bevel=0.016, segments=2)
    cork_classic = add_box(g_classic, m_cork_board, 'CorkBoard', 2.65, 4.935, 1.51, 1.32, 0.03, 0.94, bevel=0.005, segments=2)
    planar_boards.append((cork_classic, lambda wx, _wy, wz: ((wx - 1.99) / 1.32, (wz - 1.51) / 0.94)))
    for idx, by in enumerate((4.55, 1.9, -0.8, -3.5)):
        add_box(g_classic, m_trim, f'ClassicBeam_{idx}', 0.0, by, 4.38, 9.96, 0.20, 0.34, bevel=0.022, segments=2)
    add_cyl(g_classic, m_brass, 'ClassicClockRim', -0.45, 4.95, 2.94, 0.34, 0.06, verts=28, bevel=0.01, rot=(math.pi / 2, 0, 0))
    add_cyl(g_classic, m_pt_board, 'ClassicClockFace', -0.45, 4.915, 2.94, 0.28, 0.03, verts=28, bevel=0.0, rot=(math.pi / 2, 0, 0))
    add_box(g_classic, m_wood, 'ClassicCoatRail', 4.96, -1.2, 1.56, 0.05, 1.40, 0.12, bevel=0.012, segments=2)
    for hy in (-1.65, -1.20, -0.75):
        add_cyl(g_classic, m_brass, f'ClassicHook_{hy:.2f}', 4.90, hy, 1.56, 0.025, 0.07, verts=12, rot=(0, math.pi / 2, 0))

    # (5b) BOTANICAL ALCHEMY CONSERVATORY — Twin tall arched glass windows on back wall, central cedar herbarium rack, pergola & hanging plants
    g_green = make_empty('StyleAccents_greenhouse', parent=root)
    for bx in (-2.55, 2.55):
        # 4 perimeter frame bars (no solid backing box blocking the sky glass!)
        add_box(g_green, m_trim, f'ConservFrameL_{bx:.1f}', bx - 1.07, 4.92, 0.90, 0.11, 0.12, 2.48, bevel=0.014, segments=2)
        add_box(g_green, m_trim, f'ConservFrameR_{bx:.1f}', bx + 1.07, 4.92, 0.90, 0.11, 0.12, 2.48, bevel=0.014, segments=2)
        add_box(g_green, m_trim, f'ConservFrameB_{bx:.1f}', bx, 4.91, 0.90, 2.25, 0.16, 0.10, bevel=0.014, segments=2)
        add_box(g_green, m_trim, f'ConservFrameT_{bx:.1f}', bx, 4.92, 3.28, 2.25, 0.12, 0.10, bevel=0.014, segments=2)
        add_box(g_green, m_sky, f'ConservBackSky_{bx:.1f}', bx, 4.97, 1.00, 2.02, 0.03, 2.34, bevel=0.0)
        add_box(g_green, m_glass, f'ConservBackGlass_{bx:.1f}', bx, 4.93, 1.00, 2.04, 0.03, 2.34, bevel=0.0)
        add_box(g_green, m_trim, f'ConservBackMullV_{bx:.1f}', bx, 4.90, 1.00, 0.07, 0.08, 2.34, bevel=0.01, segments=1)
        for mz in (1.72, 2.52):
            add_box(g_green, m_trim, f'ConservBackMullH_{bx:.1f}_{mz:.1f}', bx, 4.90, mz, 2.04, 0.08, 0.07, bevel=0.01, segments=1)
        add_half_arch(g_green, m_trim, f'ConservBackArch_{bx:.1f}', bx, 4.92, 3.34, 0.98, 0.048, plane='XZ', segs=14)
        add_cyl(g_green, m_sky, f'ConservArchSky_{bx:.1f}', bx, 4.97, 2.40, 0.95, 0.03, verts=28, rot=(math.pi / 2, 0, 0))
    # Central cedar herbarium shelving unit between the twin arched windows (no chalkboard!)
    add_box(g_green, m_wood, 'HerbBackPanel', 0.0, 4.96, 0.25, 2.15, 0.06, 3.15, bevel=0.014, segments=2)
    for hx in (-1.05, 1.05):
        add_box(g_green, m_trim, f'HerbPillar_{hx:.1f}', hx, 4.82, 0.25, 0.12, 0.34, 3.22, bevel=0.014, segments=2)
    for idx_s, sz in enumerate((1.10, 1.85, 2.60)):
        add_box(g_green, m_wood, f'HerbShelf_{sz:.2f}', 0.0, 4.82, sz, 2.02, 0.32, 0.06, bevel=0.012, segments=2)
        for px in (-0.65, 0.0, 0.65):
            if (idx_s + int(px > 0)) % 2 == 0:
                add_cyl(g_green, m_terracotta, f'HerbPot_{sz}_{px}', px, 4.78, sz + 0.06, 0.10, 0.15, verts=14, bevel=0.01)
                add_sphere(g_green, m_plant, f'HerbLeaf_{sz}_{px}', px, 4.78, sz + 0.28, 0.15, scale=(1.15, 1.15, 0.72), segs=10, rings=6)
            else:
                add_cyl(g_green, m_glass, f'HerbJar_{sz}_{px}', px, 4.78, sz + 0.06, 0.08, 0.24, verts=14, bevel=0.008)
                add_cyl(g_green, m_liq_mint, f'HerbLiq_{sz}_{px}', px, 4.78, sz + 0.07, 0.062, 0.14, verts=12)
    # Left window conservatory arches & pergola ceiling
    for wy in (-1.71, -0.57, 0.57, 1.71):
        add_torus(g_green, m_trim, f'ConservatoryArch_{wy:.2f}', -5.01, wy, 2.52, 0.48, 0.035, rot=(0, math.pi / 2, 0))
    for px in (-3.2, -1.0, 1.2, 3.4):
        add_box(g_green, m_wood, f'PergolaRafter_{px:.1f}', px, 0.0, 4.30, 0.14, 11.4, 0.22, bevel=0.02, segments=2)
    add_box(g_green, m_wood, 'HangingPlantBeam', -2.35, 0.0, 3.85, 0.16, 9.2, 0.18, bevel=0.022, segments=2)
    for hy in (-2.0, 0.2, 2.4):
        add_cyl(g_green, m_brass, f'HangRod_{hy:.1f}', -2.35, hy, 3.12, 0.012, 0.74, verts=10)
        add_cyl(g_green, m_terracotta, f'HangPot_{hy:.1f}', -2.35, hy, 2.90, 0.16, 0.22, verts=16, bevel=0.015)
        add_sphere(g_green, m_plant, f'HangFoliage_{hy:.1f}', -2.35, hy, 3.18, 0.24, scale=(1.2, 1.2, 0.65), segs=12, rings=8)
    for sz in (1.20, 1.95, 2.70):
        add_box(g_green, m_wood, f'BotanShelf_{sz:.2f}', 4.78, 2.2, sz, 0.42, 2.60, 0.06, bevel=0.012, segments=2)
        for py in (1.35, 2.2, 3.05):
            add_cyl(g_green, m_terracotta, f'BotanPot_{sz}_{py}', 4.78, py, sz + 0.06, 0.10, 0.14, verts=14, bevel=0.01)
            add_sphere(g_green, m_plant, f'BotanLeaf_{sz}_{py}', 4.78, py, sz + 0.26, 0.14, scale=(1.1, 1.1, 0.72), segs=10, rings=6)

    # (5c) MODERN ANALYTICAL CLEANROOM — Modular steel back wall, wide HEPA hood + ducts, LED troffers & pass-through bay
    g_clean = make_empty('StyleAccents_cleanroom', parent=root)
    for px in (-3.6, -1.2, 1.2, 3.6):
        add_box(g_clean, m_steel, f'CleanPanelRib_{px:.1f}', px, 4.97, 0.18, 0.08, 0.04, 4.50, bevel=0.008, segments=1)
    add_box(g_clean, m_steel, 'CleanDados', 0.0, 4.96, 1.02, 10.04, 0.05, 0.08, bevel=0.01, segments=1)
    # Recessed wide analytical data monitor (replaces wood board)
    add_box(g_clean, m_steel, 'CleanMonitorFrame', -1.35, 4.95, 1.48, 2.95, 0.08, 1.38, bevel=0.018, segments=2)
    pt_clean = add_box(g_clean, m_pt_board, 'CleanMonitorScreen', -1.35, 4.91, 1.56, 2.75, 0.03, 1.22, bevel=0.004, segments=1)
    planar_boards.append((pt_clean, lambda wx, _wy, wz: ((wx - (-2.725)) / 2.75, (wz - 1.56) / 1.22)))
    # Wide stainless HEPA laminar filtration hood & overhead steel ducting
    add_box(g_clean, m_steel, 'HepaHousing', 2.60, 4.76, 1.45, 3.40, 0.44, 1.95, bevel=0.025, segments=2)
    add_box(g_clean, m_glass, 'HepaBaffle', 2.60, 4.53, 1.75, 3.12, 0.04, 1.18, bevel=0.006, segments=2)
    add_box(g_clean, m_led, 'HepaLightBar', 2.60, 4.65, 3.05, 2.90, 0.10, 0.05, bevel=0.004, segments=1)
    add_cyl(g_clean, m_steel, 'HepaDuctV', 2.60, 4.72, 3.40, 0.24, 1.42, verts=20, bevel=0.01)
    add_cyl(g_clean, m_steel, 'HepaDuctMain', 0.0, 4.35, 4.38, 0.22, 9.80, verts=20, bevel=0.01, rot=(0, math.pi / 2, 0))
    for tx in (-2.6, 2.2):
        for ty in (2.2, -1.6):
            add_box(g_clean, m_steel, f'TrofferRim_{tx}_{ty}', tx, ty, 4.68, 2.15, 0.90, 0.08, bevel=0.015, segments=2)
            add_box(g_clean, m_led, f'TrofferGlow_{tx}_{ty}', tx, ty, 4.66, 1.94, 0.72, 0.03, bevel=0.0, segments=1)
    add_box(g_clean, m_steel, 'PassThroughFrame', 4.92, 1.8, 1.20, 0.20, 2.00, 1.45, bevel=0.02, segments=2)
    add_box(g_clean, m_glass, 'PassThroughGlass', 4.83, 1.8, 1.36, 0.04, 1.72, 1.12, bevel=0.0, segments=1)

    # (5d) VINTAGE OXFORD APOTHECARY — Twin towering walnut bookcases flanking Gothic reagent hearth niche, coffered ceiling & lanterns
    g_apoth = make_empty('StyleAccents_apothecary', parent=root)
    for bx in (-2.85, 2.85):
        add_box(g_apoth, m_plinth, f'ApothBackB_{bx:.1f}', bx, 4.95, 0.0, 2.55, 0.08, 3.65, bevel=0.014, segments=2)
        for sx_off in (-1.22, 1.22):
            add_box(g_apoth, m_trim, f'ApothSideB_{bx:.1f}_{sx_off:.1f}', bx + sx_off, 4.78, 0.0, 0.12, 0.36, 3.65, bevel=0.012, segments=2)
        add_box(g_apoth, m_trim, f'ApothCrownB_{bx:.1f}', bx, 4.74, 3.62, 2.68, 0.44, 0.16, bevel=0.02, segments=2)
        for idx_r, sz in enumerate((0.95, 1.65, 2.35, 3.05)):
            add_box(g_apoth, m_wood, f'ApothShB_{bx:.1f}_{sz:.2f}', bx, 4.78, sz, 2.38, 0.34, 0.055, bevel=0.01, segments=2)
            for idx_j, jx in enumerate((-0.82, -0.28, 0.28, 0.82)):
                jm = (m_liq_sky, m_liq_coral, m_liq_mint)[(idx_r + idx_j) % 3]
                add_cyl(g_apoth, jm, f'ApothBottleB_{bx:.1f}_{sz:.1f}_{jx:.1f}', bx + jx, 4.74, sz + 0.055, 0.072, 0.24, verts=14, bevel=0.008)
                add_cyl(g_apoth, m_brass, f'ApothStopB_{bx:.1f}_{sz:.1f}_{jx:.1f}', bx + jx, 4.74, sz + 0.295, 0.044, 0.045, verts=12)
    # Central Gothic arched hearth niche with glowing alchemical jars
    add_box(g_apoth, m_plinth, 'ApothHearthBase', 0.0, 4.72, 0.0, 2.65, 0.48, 0.92, bevel=0.02, segments=2)
    for hx in (-1.20, 1.20):
        add_box(g_apoth, m_trim, f'ApothHearthCol_{hx:.1f}', hx, 4.72, 0.92, 0.28, 0.44, 1.92, bevel=0.02, segments=2)
    add_half_arch(g_apoth, m_trim, 'ApothHearthArch', 0.0, 4.74, 2.82, 1.18, 0.14, plane='XZ', segs=16)
    add_box(g_apoth, m_brass, 'ApothMantel', 0.0, 4.66, 0.92, 2.74, 0.56, 0.08, bevel=0.015, segments=2)
    for idx_m, mx in enumerate((-0.70, 0.0, 0.70)):
        add_cyl(g_apoth, m_glass, f'HearthCarboy_{idx_m}', mx, 4.68, 1.00, 0.16 - idx_m * 0.02 if idx_m != 1 else 0.20, 0.46, verts=16, bevel=0.01)
        mm = (m_liq_coral, m_led, m_liq_mint)[idx_m]
        add_cyl(g_apoth, mm, f'HearthLiq_{idx_m}', mx, 4.68, 1.02, 0.12 if idx_m != 1 else 0.16, 0.28, verts=14)
    # Coffered dark ceiling beams & twin brass pendant lanterns
    for by in (4.3, 1.4, -1.5, -4.4):
        add_box(g_apoth, m_plinth, f'ApothBeamX_{by:.1f}', 0.0, by, 4.44, 10.1, 0.24, 0.36, bevel=0.02, segments=2)
    for lx in (-2.0, 2.0):
        add_cyl(g_apoth, m_brass, f'ApothChain_{lx:.1f}', lx, 1.4, 3.25, 0.016, 1.25, verts=10)
        add_cyl(g_apoth, m_brass, f'ApothLanternCap_{lx:.1f}', lx, 1.4, 3.16, 0.24, 0.10, verts=16)
        add_cyl(g_apoth, m_led, f'ApothLanternBulb_{lx:.1f}', lx, 1.4, 2.86, 0.16, 0.28, verts=14)
    # Right-wall tall open walnut bookcase
    add_box(g_apoth, m_plinth, 'ApothCaseBack', 4.96, 1.9, 0.0, 0.08, 3.10, 3.55, bevel=0.014, segments=2)
    for py in (0.40, 3.40):
        add_box(g_apoth, m_trim, f'ApothCaseSide_{py:.1f}', 4.78, py, 0.0, 0.36, 0.12, 3.55, bevel=0.012, segments=2)
    add_box(g_apoth, m_trim, 'ApothCrown', 4.76, 1.9, 3.52, 0.42, 3.24, 0.14, bevel=0.02, segments=2)
    for sz in (1.05, 1.80, 2.55):
        add_box(g_apoth, m_wood, f'ApothShelf_{sz:.2f}', 4.78, 1.9, sz, 0.34, 3.00, 0.055, bevel=0.01, segments=2)
        for idx_b, by in enumerate((0.85, 1.45, 2.30, 2.90)):
            mat_b = m_liq_sky if idx_b % 2 == 0 else m_liq_coral
            add_cyl(g_apoth, mat_b, f'ApothJar_{sz}_{by}', 4.74, by, sz + 0.055, 0.072, 0.24, verts=14, bevel=0.008)
            add_cyl(g_apoth, m_brass, f'ApothCap_{sz}_{by}', 4.74, by, sz + 0.295, 0.044, 0.045, verts=12)

    # (5e) MOLECULAR STAR OBSERVATORY — Giant 2.5m backlit orbital star oculus, plasma pilasters, dome ribs & armillary
    g_obs = make_empty('StyleAccents_observatory', parent=root)
    add_torus(g_obs, m_brass, 'ObsOculusFrame', 0.0, 4.91, 2.28, 1.28, 0.085, rot=(math.pi / 2, 0, 0))
    obs_disc = add_cyl(g_obs, m_obs_chart, 'ObsOculusChart', 0.0, 4.93, 1.04, 1.24, 0.04, verts=48, bevel=0.0, rot=(math.pi / 2, 0, 0))
    planar_boards.append((obs_disc, lambda wx, _wy, wz: ((wx + 1.24) / 2.48, (wz - 1.04) / 2.48)))
    # Fluted dark pilasters with glowing cyan plasma columns
    for px in (-2.85, 2.85):
        add_box(g_obs, m_plinth, f'ObsPilaster_{px:.1f}', px, 4.86, 0.0, 0.42, 0.26, 4.68, bevel=0.02, segments=2)
        add_cyl(g_obs, m_liq_sky, f'ObsPlasmaCol_{px:.1f}', px, 4.70, 0.55, 0.09, 3.25, verts=16)
        add_cyl(g_obs, m_brass, f'ObsPlasmaCapT_{px:.1f}', px, 4.70, 3.80, 0.14, 0.10, verts=16)
        add_cyl(g_obs, m_brass, f'ObsPlasmaCapB_{px:.1f}', px, 4.70, 0.45, 0.14, 0.10, verts=16)
    # Ceiling-hugging radial brass observatory ribs + medallion ring (strictly above z = 4.45)
    add_torus(g_obs, m_brass, 'ObsCeilingMedallion', 0.0, 0.2, 4.74, 1.35, 0.055)
    add_torus(g_obs, m_brass, 'ObsCeilingOuterRing', 0.0, 0.2, 4.72, 3.45, 0.045)
    for ang_deg in (0, 45, 90, 135):
        add_box(g_obs, m_brass, f'ObsDomeRib_{ang_deg}', 0.0, 0.2, 4.68, 9.40, 0.09, 0.10, bevel=0.015, segments=2, rot=(0.0, 0.0, math.radians(ang_deg)))
    add_cyl(g_obs, m_brass, 'ArmillaryStem', 0.0, 0.2, 3.85, 0.036, 0.98, verts=14)
    add_torus(g_obs, m_brass, 'ArmillaryOuter', 0.0, 0.2, 3.68, 0.80, 0.032, rot=(0.35, 0.15, 0))
    add_torus(g_obs, m_brass, 'ArmillaryMid', 0.0, 0.2, 3.68, 0.56, 0.026, rot=(-0.45, 0.35, 0.2))
    add_sphere(g_obs, m_led, 'ArmillaryStar', 0.0, 0.2, 3.68, 0.15, segs=16, rings=12)
    # Right-wall backlit spectroscopy vitrine
    add_box(g_obs, m_plinth, 'ObsAlcoveFrame', 4.92, 1.85, 1.05, 0.22, 2.60, 1.85, bevel=0.02, segments=2)
    obs_side = add_box(g_obs, m_obs_chart, 'ObsChartGlow', 4.82, 1.85, 1.18, 0.03, 2.34, 1.58, bevel=0.005, segments=1)
    planar_boards.append((obs_side, lambda _wx, wy, wz: ((wy - 0.68) / 2.34, (wz - 1.18) / 1.58)))
    add_torus(g_obs, m_brass, 'ObsOrbitRing', 4.79, 1.85, 1.97, 0.48, 0.024, rot=(0, math.pi / 2, 0))

    # (5f) COASTAL ELECTROCHEMISTRY STUDIO — Illuminated 3.2m electrolysis aquarium tank, shiplap ribs, deck louvers & twin portholes
    g_marine = make_empty('StyleAccents_marine', parent=root)
    add_box(g_marine, m_wood, 'MarineTankCabinet', 0.0, 4.78, 0.0, 3.80, 0.42, 1.02, bevel=0.02, segments=2)
    add_box(g_marine, m_brass, 'MarineTankFrame', 0.0, 4.86, 1.02, 3.68, 0.28, 1.66, bevel=0.022, segments=2)
    marine_tank = add_box(g_marine, m_aquarium, 'MarineTankGlow', 0.0, 4.71, 1.18, 3.36, 0.04, 1.34, bevel=0.004, segments=1)
    planar_boards.append((marine_tank, lambda wx, _wy, wz: ((wx + 1.68) / 3.36, (wz - 1.18) / 1.34)))
    add_box(g_marine, m_glass, 'MarineTankGlass', 0.0, 4.68, 1.18, 3.38, 0.03, 1.36, bevel=0.0)
    # Submerged copper & zinc electrode rods inside tank frame
    add_cyl(g_marine, m_brass, 'MarineElectrodeL', -0.95, 4.76, 1.24, 0.06, 1.32, verts=14)
    add_cyl(g_marine, m_steel, 'MarineElectrodeR', 0.95, 4.76, 1.24, 0.06, 1.32, verts=14)
    # Horizontal driftwood shiplap ribs on back wall sides
    for rz in (1.15, 1.65, 2.15, 2.65, 3.15):
        for rx in (-3.45, 3.45):
            add_box(g_marine, m_wood, f'Shiplap_{rx:.1f}_{rz:.1f}', rx, 4.97, rz, 2.60, 0.05, 0.09, bevel=0.01, segments=1)
    # Coastal timber ceiling deck louvers + brass ship lantern
    for ly in (-3.8, -1.6, 0.6, 2.8, 4.5):
        add_box(g_marine, m_wood, f'CoastalLouver_{ly:.1f}', 0.0, ly, 4.48, 9.96, 0.14, 0.22, bevel=0.016, segments=2)
    add_cyl(g_marine, m_brass, 'ShipLanternStem', 0.0, 0.6, 3.60, 0.02, 0.90, verts=10)
    add_cyl(g_marine, m_led, 'ShipLanternGlow', 0.0, 0.6, 3.24, 0.18, 0.34, verts=16)
    add_torus(g_marine, m_brass, 'ShipLanternRing', 0.0, 0.6, 3.42, 0.24, 0.022)
    # Twin circular brass portholes on Right Wall
    for py in (1.10, 3.05):
        add_torus(g_marine, m_brass, f'PortholeRing_{py:.1f}', 4.96, py, 2.24, 0.58, 0.072, rot=(0, math.pi / 2, 0))
        add_cyl(g_marine, m_sky, f'PortholeSky_{py:.1f}', 4.98, py, 2.22, 0.52, 0.04, verts=32, rot=(0, math.pi / 2, 0))
        add_cyl(g_marine, m_glass, f'PortholeGlass_{py:.1f}', 4.94, py, 2.225, 0.52, 0.03, verts=32, rot=(0, math.pi / 2, 0))
    add_box(g_marine, m_wood, 'MarineSpecimenShelf', 4.78, -0.5, 1.38, 0.40, 1.80, 0.06, bevel=0.012, segments=2)
    for my in (-1.05, -0.5, 0.05):
        add_sphere(g_marine, m_liq_sky, f'GlassFloat_{my:.2f}', 4.78, my, 1.58, 0.14, segs=16, rings=12)

    # 6. Apply modifiers, generate UV0 + UV1, bake denoised 1024^2 Metal Cycles AO on SHARED shell only
    # (so StyleAccents_* groups never stamp cross-style ghost shadows onto the shared walls/floor)
    style_accent_objs = set()
    for g in (g_classic, g_green, g_clean, g_apoth, g_obs, g_marine):
        for ch in g.children_recursive:
            if ch.type == 'MESH':
                style_accent_objs.add(ch)

    bake_mats = {m_floor, m_wall, m_trim, m_plinth, m_wood, m_ceiling, m_brass, m_steel}
    skip_mats = {m_glass, m_sky, m_led, m_exit, m_rug, m_obs_chart, m_aquarium, m_liq_sky, m_liq_coral, m_liq_mint}
    bake_objs = []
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
        if ob in style_accent_objs:
            ob.hide_render = True
            ob.hide_viewport = True
            hidden_objs.append(ob)
            continue
        mat = ob.active_material
        if mat in skip_mats:
            ob.hide_render = True
            ob.hide_viewport = True
            hidden_objs.append(ob)
        elif mat in bake_mats:
            bake_objs.append(ob)

    # UV0 on shared shell
    map_planar_uv0(floor_obj, lambda wx, wy, _wz: ((wx + 5.02) / 10.04, (wy + 5.02) / 10.04))
    map_planar_uv0(rug_obj, lambda wx, wy, _wz: ((wx + 1.42) / 2.84, (wy + 0.75 + 0.86) / 1.72))
    wall_set = {back_wall, left_wall, right_wall, front_wall}
    for ob in bake_objs:
        if ob is floor_obj:
            continue
        cube_project_uv0(ob, cube_size=4.2 if ob in wall_set else 2.2)

    # UV0 on StyleAccents_* (planar for displays/boards, cube projection for solids)
    planar_set = {ob for ob, _fn in planar_boards}
    for ob, fn in planar_boards:
        map_planar_uv0(ob, fn)
    for ob in style_accent_objs:
        if ob in planar_set:
            continue
        cube_project_uv0(ob, cube_size=2.4)

    # AO_UV + Cycles bake on shared shell only
    for ob in bake_objs:
        ao_uv = ob.data.uv_layers.new(name='AO_UV')
        ao_uv.active = True
        ao_uv.active_render = False

    bpy.ops.object.select_all(action='DESELECT')
    for ob in bake_objs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = bake_objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.015)
    bpy.ops.object.mode_set(mode='OBJECT')

    ao_img = bpy.data.images.new('Shell_AO', width=1024, height=1024, alpha=False)
    ao_img.colorspace_settings.name = 'Non-Color'
    used_bake_mats = {ob.active_material for ob in bake_objs if ob.active_material in bake_mats}
    tex_nodes = {}
    for mat in used_bake_mats:
        nodes = mat.node_tree.nodes
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = ao_img
        nodes.active = tex
        tex_nodes[mat] = tex

    scene = bpy.context.scene
    configure_cycles_device(scene, samples=48)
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

    for ob in bake_objs:
        ob.data.uv_layers['UVMap'].active = True
        ob.data.uv_layers['UVMap'].active_render = True
    rug_obj.data.uv_layers['UVMap'].active = True
    rug_obj.data.uv_layers['UVMap'].active_render = True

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
