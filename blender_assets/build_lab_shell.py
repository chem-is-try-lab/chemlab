"""
Procedural Blender 4.3 architectural generator for Luminous Chem Lab (Cozy Diorama Edition).
Generates assets/models/lab_shell.glb aligned to the 8x8 interior (x in [-4,4], y in [-4,4], floor z=0).
Features:
- Thick beveled warm honey-walnut diorama plinth base + upper rim lip
- Seamless cream wood floor (UV0 tiled floor UVs, UV1 1024x1024 Cycles AO)
- Seamless oatmeal/cream walls (Boolean window cutout, zero panel seams), warm oak baseboards & chair rail
- Sunlit left observation window with mullions, deep sill, and tiny sill props
- Softened pastel overhead duct + warm LED cove + Periodic Table wall chart + Safety poster
- Soft sage-mint rounded starter rug in front-center + wooden exit threshold at (7,7)
- Apple Silicon Metal GPU Cycles auto-detection with safe CPU fallback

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


def add_box(parent, mat, name, x, y, z_bot, sx, sy, sz, bevel=0.015, segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, y, z_bot + sz / 2.0))
    ob = bpy.context.object
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(parent, mat, name, bevel=bevel, segments=segments)


def add_cyl(parent, mat, name, x, y, z_bot, r, h, verts=24, bevel=0.01, segments=2, scale=(1, 1, 1)):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=r, depth=h, end_fill_type='NGON',
        location=(x, y, z_bot + h / 2.0)
    )
    ob = bpy.context.object
    if scale != (1, 1, 1):
        ob.scale = scale
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(parent, mat, name, bevel=bevel, segments=segments)


def add_sphere(parent, mat, name, x, y, z, r, scale=(1, 1, 1), segs=18, rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=r, location=(x, y, z))
    ob = bpy.context.object
    if scale != (1, 1, 1):
        ob.scale = scale
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(parent, mat, name, bevel=0)


def configure_cycles_device(scene, samples=48):
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = samples
    scene.cycles.use_denoising = False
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


def create_uv0(solid_objs, floor_obj):
    # First create crisp UV0 ('UVMap') for procedural floor/wall textures
    for ob in solid_objs:
        mesh = ob.data
        while len(mesh.uv_layers) > 0:
            mesh.uv_layers.remove(mesh.uv_layers[0])
        uv0 = mesh.uv_layers.new(name='UVMap')
        uv0.active = True
        uv0.active_render = True

        if ob is floor_obj:
            for poly in mesh.polygons:
                for loop_idx in poly.loop_indices:
                    v = mesh.vertices[mesh.loops[loop_idx].vertex_index]
                    wx = v.co.x + ob.location.x
                    wy = v.co.y + ob.location.y
                    uv0.data[loop_idx].uv = ((wx + 4.02) / 8.04, (wy + 4.02) / 8.04)
        else:
            bpy.ops.object.select_all(action='DESELECT')
            ob.select_set(True)
            bpy.context.view_layer.objects.active = ob
            bpy.ops.object.mode_set(mode='EDIT')
            bpy.ops.mesh.select_all(action='SELECT')
            bpy.ops.uv.cube_project(cube_size=2.0)
            bpy.ops.object.mode_set(mode='OBJECT')


def build_lab_shell():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'

    # Required themeable architectural materials (exact names preserved, no .001 suffixes)
    m_floor = make_mat('mat_floor', (0.95, 0.90, 0.81), roughness=0.76)
    m_wall = make_mat('mat_wall', (0.975, 0.952, 0.905), roughness=0.84)
    m_trim = make_mat('mat_trim', (0.76, 0.55, 0.37), roughness=0.68)
    m_glass = make_mat('mat_glass', (0.78, 0.93, 1.0), roughness=0.08, alpha=0.22)
    m_sky = make_mat('mat_window_sky', (0.78, 0.91, 1.0), roughness=0.95, glow=0.65)
    m_led = make_mat('mat_led', (1.0, 0.92, 0.74), roughness=0.30, glow=1.35)
    m_exit = make_mat('mat_exit', (0.48, 0.85, 0.72), roughness=0.45, glow=0.55)

    # Cozy diorama base, duct, rug & wall-art materials
    m_plinth = make_mat('mat_plinth', (0.62, 0.42, 0.27), roughness=0.72)
    m_wood = make_mat('mat_wood', (0.80, 0.60, 0.42), roughness=0.68)
    m_duct = make_mat('mat_duct', (0.86, 0.82, 0.76), roughness=0.58, metallic=0.08)
    m_rug = make_mat('mat_rug', (0.78, 0.89, 0.83), roughness=0.92)
    m_pt_bg = make_mat('mat_pt_bg', (0.98, 0.96, 0.92), roughness=0.72)
    m_pt_alkali = make_mat('mat_pt_alkali', (0.93, 0.60, 0.49), roughness=0.65)
    m_pt_trans = make_mat('mat_pt_trans', (0.52, 0.76, 0.84), roughness=0.65)
    m_pt_non = make_mat('mat_pt_non', (0.52, 0.80, 0.68), roughness=0.65)
    m_pt_noble = make_mat('mat_pt_noble', (0.71, 0.66, 0.87), roughness=0.65)
    m_pt_amber = make_mat('mat_pt_amber', (0.94, 0.78, 0.48), roughness=0.65)

    root = bpy.data.objects.new('CozyDioramaShell', None)
    bpy.context.collection.objects.link(root)

    # 1. Thick Beveled Handcrafted Diorama Plinth & Cream Wood Floor (floor top strictly Z = 0)
    add_box(root, m_plinth, 'DioramaPlinth', 0.0, 0.0, -0.52, 8.52, 8.52, 0.49, bevel=0.065, segments=3)
    add_box(root, m_wood, 'PlinthRim', 0.0, 0.0, -0.08, 8.24, 8.24, 0.07, bevel=0.02, segments=2)
    floor_obj = add_box(root, m_floor, 'CozyFloor', 0.0, 0.0, -0.04, 8.04, 8.04, 0.04, bevel=0.008, segments=2)

    # 2. Seamless Continuous Back Wall (no panel seams) + Warm Oak Baseboard / Chair Rail / Top Cap
    add_box(root, m_wall, 'BackWall', -0.12, 4.13, 0.0, 8.48, 0.26, 3.18, bevel=0.026, segments=2)
    add_box(root, m_trim, 'BackBaseboard', -0.11, 3.99, 0.0, 8.26, 0.05, 0.15, bevel=0.012, segments=2)
    add_box(root, m_wood, 'BackChairRail', -0.11, 3.995, 0.98, 8.24, 0.035, 0.055, bevel=0.01, segments=2)
    add_box(root, m_trim, 'BackTopCap', -0.12, 4.13, 3.15, 8.52, 0.30, 0.075, bevel=0.018, segments=2)

    # 3. Seamless Continuous Left Wall with Boolean Window Cutout (zero dotted seams!)
    left_wall = add_box(root, m_wall, 'LeftWall', -4.13, -0.02, 0.0, 0.26, 8.26, 3.18, bevel=0.0, segments=2)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-4.13, 0.0, 1.75))
    cutter = bpy.context.object
    cutter.name = 'WinCutter'
    cutter.scale = (0.60, 3.44, 1.42)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    bool_mod = left_wall.modifiers.new('CutWindow', 'BOOLEAN')
    bool_mod.operation = 'DIFFERENCE'
    bool_mod.object = cutter
    bpy.context.view_layer.objects.active = left_wall
    bpy.ops.object.modifier_apply(modifier='CutWindow')
    bpy.data.objects.remove(cutter, do_unlink=True)
    # Apply gentle wall bevels after Boolean cutout
    bevel_lw = left_wall.modifiers.new('Fillet', 'BEVEL')
    bevel_lw.width = 0.022
    bevel_lw.segments = 2
    bevel_lw.limit_method = 'ANGLE'

    add_box(root, m_trim, 'LeftBaseboard', -3.99, -0.11, 0.0, 0.05, 8.26, 0.15, bevel=0.012, segments=2)
    add_box(root, m_wood, 'LeftChairRailFront', -3.995, -2.86, 0.98, 0.035, 2.28, 0.055, bevel=0.01, segments=2)
    add_box(root, m_wood, 'LeftChairRailBack', -3.995, 2.86, 0.98, 0.035, 2.28, 0.055, bevel=0.01, segments=2)
    add_box(root, m_trim, 'LeftTopCap', -4.13, -0.02, 3.15, 0.30, 8.30, 0.075, bevel=0.018, segments=2)

    # 4. Sunlit Left Observation Window: warm oak casing, deep inner sill, crisp shadow-casting mullions
    add_box(root, m_trim, 'WindowSill', -3.98, 0.0, 0.99, 0.30, 3.60, 0.07, bevel=0.016, segments=2)
    add_box(root, m_trim, 'WindowHead', -4.05, 0.0, 2.43, 0.24, 3.58, 0.07, bevel=0.014, segments=2)
    for wy in (-1.71, -0.57, 0.57, 1.71):
        add_box(root, m_trim, f'WindowMullion_{wy:.1f}', -4.04, wy, 1.04, 0.12, 0.075, 1.42, bevel=0.012, segments=2)
    add_box(root, m_trim, 'WindowTransom', -4.04, 0.0, 1.94, 0.10, 3.44, 0.055, bevel=0.01, segments=2)
    add_box(root, m_glass, 'WindowGlass', -4.13, 0.0, 1.04, 0.02, 3.44, 1.42, bevel=0.0)
    add_box(root, m_sky, 'WindowSky', -4.27, 0.0, 1.00, 0.02, 3.64, 1.50, bevel=0.0)

    # Tiny cozy window-sill props (mini terracotta plant + warm reagent vial)
    add_cyl(root, m_pt_alkali, 'SillPot', -3.94, -1.18, 1.06, 0.068, 0.095, verts=16, bevel=0.008)
    add_sphere(root, m_pt_non, 'SillLeafL', -3.94, -1.21, 1.18, 0.052, scale=(1.1, 0.8, 0.65), segs=12, rings=8)
    add_sphere(root, m_pt_non, 'SillLeafR', -3.94, -1.15, 1.19, 0.048, scale=(0.9, 1.1, 0.7), segs=12, rings=8)
    add_cyl(root, m_glass, 'SillFlask', -3.94, 1.12, 1.06, 0.045, 0.12, verts=16, bevel=0.006)
    add_cyl(root, m_pt_amber, 'SillLiquid', -3.94, 1.12, 1.065, 0.036, 0.065, verts=14, bevel=0.004)

    # 5. Softened Pastel Overhead Ventilation Duct & Warm Cream LED Cove
    add_box(root, m_duct, 'VentDuctMain', 0.15, 3.74, 2.66, 7.15, 0.44, 0.34, bevel=0.045, segments=3)
    for idx, bx in enumerate((-2.7, -0.9, 0.9, 2.7)):
        add_box(root, m_trim, f'DuctBracket_{idx}', bx, 3.82, 2.62, 0.09, 0.48, 0.44, bevel=0.014, segments=2)
    add_box(root, m_led, 'CoveLightStrip', 0.15, 3.94, 2.58, 6.75, 0.05, 0.03, bevel=0.006, segments=2)

    # 6. Warm Framed Periodic Table Chart & Lab Safety Poster on Back Wall
    add_box(root, m_trim, 'PeriodicFrame', 0.05, 3.97, 1.15, 2.60, 0.06, 1.20, bevel=0.015, segments=2)
    add_box(root, m_pt_bg, 'PeriodicBoard', 0.05, 3.945, 1.21, 2.42, 0.03, 1.06, bevel=0.006, segments=2)
    block_rows = [
        (-0.92, 2.02, 0.30, 0.15, m_pt_alkali),
        (0.92, 2.02, 0.22, 0.15, m_pt_noble),
        (-0.92, 1.72, 0.34, 0.26, m_pt_alkali),
        (-0.18, 1.56, 1.02, 0.34, m_pt_trans),
        (0.62, 1.72, 0.44, 0.42, m_pt_non),
        (0.96, 1.72, 0.18, 0.42, m_pt_noble),
        (0.05, 1.29, 1.44, 0.15, m_pt_amber),
    ]
    for idx, (bx, bz, bw, bh, mat) in enumerate(block_rows):
        add_box(root, mat, f'PTGroup_{idx}', bx, 3.93, bz, bw, 0.018, bh, bevel=0.004, segments=2)

    add_box(root, m_trim, 'SafetyFrame', 2.25, 3.97, 1.45, 0.76, 0.06, 0.66, bevel=0.014, segments=2)
    add_box(root, m_pt_bg, 'SafetyMat', 2.25, 3.945, 1.50, 0.64, 0.03, 0.54, bevel=0.006, segments=2)
    add_box(root, m_pt_non, 'SafetyBadge', 2.25, 3.93, 1.62, 0.42, 0.016, 0.32, bevel=0.005, segments=2)

    # 7. Cozy Pastel Rounded Oval Starter Rug in front-center floor (Blender x=0.0, y=-0.75)
    add_cyl(root, m_rug, 'CozyRugOuter', 0.0, -0.75, 0.0, 1.0, 0.012, verts=40, bevel=0.004, segments=2, scale=(1.28, 0.74, 1.0))
    add_cyl(root, m_pt_bg, 'CozyRugInner', 0.0, -0.75, 0.004, 1.0, 0.010, verts=36, bevel=0.003, segments=2, scale=(1.04, 0.56, 1.0))

    # 8. Warm Entrance Threshold & Soft Exit Mat at corner (7,7) -> Blender x=3.50, y=-3.86
    add_box(root, m_trim, 'ExitThreshold', 3.50, -3.96, 0.0, 0.96, 0.08, 0.016, bevel=0.006, segments=2)
    add_box(root, m_exit, 'ExitBeacon', 3.50, -3.84, 0.0, 0.74, 0.08, 0.012, bevel=0.005, segments=2)

    # 9. Apply modifiers on solid objects, generate UV0 + UV1, bake 1024^2 Cycles AO
    bake_mats = {
        m_floor, m_wall, m_trim, m_plinth, m_wood, m_duct, m_rug,
        m_pt_bg, m_pt_alkali, m_pt_trans, m_pt_non, m_pt_noble, m_pt_amber
    }
    skip_mats = {m_glass, m_sky, m_led, m_exit}
    solid_objs = []
    hidden_objs = []

    for ob in list(bpy.context.scene.objects):
        if ob.type != 'MESH':
            continue
        mat = ob.active_material
        if mat in skip_mats:
            ob.hide_render = True
            ob.hide_viewport = True
            hidden_objs.append(ob)
        elif mat in bake_mats:
            bpy.context.view_layer.objects.active = ob
            for mod in list(ob.modifiers):
                try:
                    bpy.ops.object.modifier_apply(modifier=mod.name)
                except RuntimeError:
                    ob.modifiers.remove(mod)
            solid_objs.append(ob)

    create_uv0(solid_objs, floor_obj)

    # Create UV1 ('AO_UV') across all solid objects together for seamless corner AO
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
    used_gpu = configure_cycles_device(scene, samples=48)
    try:
        bpy.ops.object.bake(type='AO')
    except Exception as exc:
        if used_gpu:
            print(f'GPU AO bake failed ({exc}); falling back to CPU')
            scene.cycles.device = 'CPU'
            bpy.ops.object.bake(type='AO')
        else:
            raise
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

    # Restore UVMap as active before export
    for ob in solid_objs:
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
