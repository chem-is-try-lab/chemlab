"""
Procedural Blender 4.3 architectural generator for Luminous Chem Lab (10x10 Zoned ACNH Diorama Edition).
Generates assets/models/lab_shell.glb aligned to the 10x10 interior (x in [-5,5], y in [-5,5], floor z=0).
Features:
- Layered 0.58-unit thick beveled walnut + warm honey-oak diorama plinth
- Seamless 10x10 floor (UV0 tiled UVs, UV1 denoised 1024^2 Metal Cycles AO)
- Seamless Back Wall & Boolean-cut Left Wall with 4-pane panoramic sunlit window + rosette plant + vials
- Three distinct zones: Central Experiment Zone (braided oval rug), Wall Equipment Zone, Corner Lounge Zone
- Architectural warm timber ceiling beam + 5 rafters + golden recessed cove light
- Planar-UV0 Periodic Table / Wall Art board + Cork Bulletin Board + Entrance threshold at (9,9)
- Apple Silicon Metal GPU Cycles auto-detection + OpenImageDenoise

Run from project root:
  blender --background --factory-startup --python-exit-code 1 --python blender_assets/build_lab_shell.py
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


def add_box(parent, mat, name, x, y, z_bot, sx, sy, sz, bevel=0.016, segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, y, z_bot + sz / 2.0))
    ob = bpy.context.object
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(parent, mat, name, bevel=bevel, segments=segments)


def add_cyl(parent, mat, name, x, y, z_bot, r, h, verts=24, bevel=0.008, segments=2, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=r, depth=h, end_fill_type='NGON',
        location=(x, y, z_bot + h / 2.0)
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


def configure_cycles_device(scene, samples=96):
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    scene.render.bake.margin = 8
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
        bpy.ops.uv.cube_project(cube_size=3.6 if ob in wall_set else 2.0)
        bpy.ops.object.mode_set(mode='OBJECT')


def build_lab_shell():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'

    m_floor = make_mat('mat_floor', (0.89, 0.75, 0.56), roughness=0.75)
    m_wall = make_mat('mat_wall', (0.965, 0.935, 0.880), roughness=0.84)
    m_trim = make_mat('mat_trim', (0.74, 0.51, 0.32), roughness=0.66)
    m_glass = make_mat('mat_glass', (0.78, 0.93, 1.0), roughness=0.08, alpha=0.20)
    m_sky = make_mat('mat_window_sky', (0.78, 0.91, 1.0), roughness=0.95, glow=0.75)
    m_led = make_mat('mat_led', (1.0, 0.90, 0.66), roughness=0.30, glow=1.45)
    m_exit = make_mat('mat_exit', (0.50, 0.85, 0.70), roughness=0.50, glow=0.45)

    m_plinth = make_mat('mat_plinth', (0.44, 0.27, 0.17), roughness=0.72)
    m_wood = make_mat('mat_wood', (0.78, 0.55, 0.36), roughness=0.68)
    m_rug = make_mat('mat_rug', (0.82, 0.91, 0.86), roughness=0.94)
    m_lounge = make_mat('mat_lounge_mat', (0.95, 0.86, 0.76), roughness=0.92)
    m_pt_board = make_mat('mat_pt_board', (0.99, 0.97, 0.93), roughness=0.72)
    m_cork_board = make_mat('mat_cork_board', (0.82, 0.62, 0.42), roughness=0.86)
    m_terracotta = make_mat('mat_terracotta', (0.84, 0.46, 0.33), roughness=0.76)
    m_plant = make_mat('mat_plant', (0.38, 0.69, 0.46), roughness=0.72)
    m_liq_sky = make_mat('mat_liq_sky', (0.49, 0.83, 0.99), roughness=0.25, glow=1.35)
    m_liq_coral = make_mat('mat_liq_coral', (0.99, 0.64, 0.69), roughness=0.25, glow=1.35)

    root = bpy.data.objects.new('CozyDioramaShell10x10', None)
    bpy.context.collection.objects.link(root)

    # 1. Layered 0.58-unit Thick Beveled 10x10 Diorama Plinth + Floor (interior [-5,5]x[-5,5], Z=0)
    add_box(root, m_plinth, 'DioramaPlinth', 0.0, 0.0, -0.58, 10.60, 10.60, 0.46, bevel=0.075, segments=3)
    add_box(root, m_wood, 'PlinthRim', 0.0, 0.0, -0.12, 10.34, 10.34, 0.11, bevel=0.028, segments=3)
    floor_obj = add_box(root, m_floor, 'CozyFloor', 0.0, 0.0, -0.04, 10.04, 10.04, 0.04, bevel=0.008, segments=2)

    # Subtle Zone Transition Runner Strip in Wall-Side Equipment Zone (Y = +4.55)
    add_box(root, m_wood, 'EquipZoneStrip', 0.0, 3.96, 0.0, 9.80, 0.06, 0.007, bevel=0.002, segments=1)

    # 2. Seamless Back Wall (Y = +5.14) + Oak Baseboard (0.18m), Dado Rail, Wainscoting & Cap
    back_wall = add_box(root, m_wall, 'BackWall', -0.13, 5.14, 0.0, 10.56, 0.28, 3.20, bevel=0.032, segments=3)
    add_box(root, m_trim, 'BackBaseboard', -0.12, 4.99, 0.0, 10.28, 0.06, 0.18, bevel=0.014, segments=2)
    add_box(root, m_wood, 'BackChairRail', -0.12, 4.99, 0.96, 10.28, 0.045, 0.065, bevel=0.012, segments=2)
    add_box(root, m_trim, 'BackTopCap', -0.13, 5.14, 3.16, 10.62, 0.34, 0.085, bevel=0.022, segments=3)
    for wx in (-3.6, -1.2, 1.2, 3.6):
        add_box(root, m_wood, f'BackWainscot_{wx:.1f}', wx, 5.00, 0.28, 1.95, 0.025, 0.56, bevel=0.008, segments=2)

    # 3. Seamless Boolean-Cut Left Wall (X = -5.14) + Baseboard, Wainscoting & Cap
    left_wall = add_box(root, m_wall, 'LeftWall', -5.14, -0.01, 0.0, 0.28, 10.30, 3.20, bevel=0.0, segments=2)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-5.14, 0.0, 1.78))
    cutter = bpy.context.object
    cutter.name = 'WinCutter'
    cutter.scale = (0.65, 4.56, 1.48)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    bool_mod = left_wall.modifiers.new('CutWindow', 'BOOLEAN')
    bool_mod.operation = 'DIFFERENCE'
    bool_mod.object = cutter
    bpy.context.view_layer.objects.active = left_wall
    bpy.ops.object.modifier_apply(modifier='CutWindow')
    bpy.data.objects.remove(cutter, do_unlink=True)
    bevel_lw = left_wall.modifiers.new('Fillet', 'BEVEL')
    bevel_lw.width = 0.030
    bevel_lw.segments = 3
    bevel_lw.limit_method = 'ANGLE'

    add_box(root, m_trim, 'LeftBaseboard', -4.99, -0.12, 0.0, 0.06, 10.28, 0.18, bevel=0.014, segments=2)
    add_box(root, m_wood, 'LeftChairRailFront', -4.99, -3.62, 0.96, 0.045, 2.74, 0.065, bevel=0.012, segments=2)
    add_box(root, m_wood, 'LeftChairRailBack', -4.99, 3.62, 0.96, 0.045, 2.74, 0.065, bevel=0.012, segments=2)
    add_box(root, m_trim, 'LeftTopCap', -5.14, -0.01, 3.16, 0.34, 10.36, 0.085, bevel=0.022, segments=3)
    for wy in (-3.65, 3.65):
        add_box(root, m_wood, f'LeftWainscot_{wy:.1f}', -5.00, wy, 0.28, 0.025, 2.15, 0.56, bevel=0.008, segments=2)

    # 4. Panoramic 4-Pane Sunlit Window (Y in [-2.3, 2.3], Z in [1.04, 2.52]) + Sill Plant & Vials
    add_box(root, m_trim, 'WindowSill', -4.95, 0.0, 0.98, 0.36, 4.78, 0.08, bevel=0.020, segments=3)
    add_box(root, m_trim, 'WindowHead', -5.05, 0.0, 2.49, 0.28, 4.74, 0.08, bevel=0.018, segments=3)
    for wy in (-2.28, -1.14, 0.0, 1.14, 2.28):
        add_box(root, m_trim, f'WindowMullion_{wy:.1f}', -5.04, wy, 1.04, 0.14, 0.085, 1.48, bevel=0.014, segments=2)
    add_box(root, m_trim, 'WindowTransom', -5.04, 0.0, 1.98, 0.12, 4.56, 0.065, bevel=0.012, segments=2)
    add_box(root, m_glass, 'WindowGlass', -5.14, 0.0, 1.04, 0.02, 4.56, 1.48, bevel=0.0)
    add_box(root, m_sky, 'WindowSky', -5.30, 0.0, 0.94, 0.02, 4.88, 1.66, bevel=0.0)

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

    # 5. Architectural Warm Timber Ceiling Beam + 5 Rafters & Recessed Warm Cove Strip
    add_box(root, m_wood, 'CeilingFrieze', 0.05, 4.98, 2.88, 9.85, 0.06, 0.24, bevel=0.014, segments=2)
    add_box(root, m_wood, 'CeilingBeamMain', 0.05, 4.74, 2.75, 9.40, 0.24, 0.22, bevel=0.030, segments=2)
    for idx, bx in enumerate((-3.8, -1.9, 0.0, 1.9, 3.8)):
        add_box(root, m_trim, f'BeamRafter_{idx}', bx, 4.82, 2.70, 0.11, 0.42, 0.36, bevel=0.014, segments=2)
    add_box(root, m_led, 'CoveLightStrip', 0.05, 4.93, 2.71, 9.00, 0.05, 0.035, bevel=0.006, segments=2)

    # 6. Warm Oak Framed Wall Art / Periodic Table & Cork Bulletin Board (planar UV0)
    add_box(root, m_trim, 'PeriodicFrame', -0.15, 4.97, 1.15, 2.78, 0.065, 1.26, bevel=0.016, segments=2)
    pt_board_obj = add_box(root, m_pt_board, 'PeriodicBoard', -0.15, 4.94, 1.21, 2.60, 0.03, 1.12, bevel=0.005, segments=2)

    add_box(root, m_trim, 'CorkFrame', 2.68, 4.97, 1.30, 1.34, 0.065, 1.00, bevel=0.016, segments=2)
    cork_board_obj = add_box(root, m_cork_board, 'CorkBoard', 2.68, 4.94, 1.36, 1.20, 0.03, 0.88, bevel=0.005, segments=2)

    # 7. Visual Zones: Central Braided Oval Experiment Rug + Front-Left Corner Lounge Mat
    rug_obj = add_cyl(
        root, m_rug, 'CozyRug', 0.0, -0.75, 0.0, 1.0, 0.012,
        verts=40, bevel=0.004, segments=2, scale=(1.42, 0.86, 1.0)
    )
    lounge_obj = add_cyl(
        root, m_lounge, 'LoungeMat', -3.15, -3.05, 0.0, 1.0, 0.010,
        verts=36, bevel=0.004, segments=2, scale=(1.12, 0.92, 1.0)
    )

    # 8. Entrance Threshold & Exit Mat at corner (9,9) -> Blender x=4.50, y=-4.84
    add_box(root, m_trim, 'ExitThreshold', 4.50, -4.96, 0.0, 0.96, 0.08, 0.018, bevel=0.007, segments=2)
    add_box(root, m_exit, 'ExitBeacon', 4.50, -4.84, 0.0, 0.74, 0.08, 0.012, bevel=0.005, segments=2)

    # 9. Apply modifiers, generate UV0 + UV1, bake denoised 1024^2 Metal Cycles AO
    bake_mats = {
        m_floor, m_wall, m_trim, m_plinth, m_wood,
        m_pt_board, m_cork_board, m_terracotta, m_plant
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

    create_uv0(solid_objs, floor_obj, [back_wall, left_wall], pt_board_obj, cork_board_obj, rug_obj, lounge_obj)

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
    configure_cycles_device(scene, samples=96)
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
