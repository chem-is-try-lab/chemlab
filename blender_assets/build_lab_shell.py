"""
Procedural Blender 4.3 architectural generator for 微光化學室 (ChemLab) Modern University Lab shell.
Generates assets/models/lab_shell.glb aligned to the 8x8 interior (x in [-4,4], z in [-4,4], floor y=0).
Includes seamless matte epoxy floor (no grid), white lab panels, recessed observation window,
metallic ventilation duct, periodic table wall chart, lab exit threshold, and 512^2 Cycles AO.

Run from project root:
  blender --background --factory-startup --python-exit-code 1 --python blender_assets/build_lab_shell.py
"""
import math
import bpy
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'assets' / 'models'
OUT.mkdir(parents=True, exist_ok=True)


def make_mat(name, color, roughness=0.72, metallic=0.0, glow=0.0, alpha=1.0):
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


def add_box(parent, mat, name, x, y, z_bot, sx, sy, sz, bevel=0.015):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, y, z_bot + sz / 2.0))
    ob = bpy.context.object
    ob.name = name
    ob.parent = parent
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    ob.data.materials.append(mat)
    for p in ob.data.polygons:
        p.use_smooth = True
    if bevel > 0:
        mod = ob.modifiers.new('Fillet', 'BEVEL')
        mod.width = bevel
        mod.segments = 3
        mod.limit_method = 'ANGLE'
    ob.modifiers.new('Normals', 'WEIGHTED_NORMAL')
    return ob


def build_lab_shell():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'

    # Core themeable architectural materials
    m_floor = make_mat('mat_floor', (0.847, 0.875, 0.894), roughness=0.58)
    m_wall = make_mat('mat_wall', (0.933, 0.949, 0.961), roughness=0.78)
    m_trim = make_mat('mat_trim', (0.588, 0.647, 0.690), roughness=0.40, metallic=0.18)
    m_duct = make_mat('mat_duct', (0.710, 0.745, 0.776), roughness=0.35, metallic=0.25)
    m_glass = make_mat('mat_glass', (0.72, 0.89, 0.96), roughness=0.12, alpha=0.24)
    m_sky = make_mat('mat_window_sky', (0.86, 0.94, 0.99), roughness=0.95, glow=0.45)
    m_led = make_mat('mat_led', (0.88, 0.98, 0.96), roughness=0.30, glow=1.15)
    m_exit = make_mat('mat_exit', (0.25, 0.88, 0.74), roughness=0.35, glow=0.85)

    # Periodic table / safety badge accent materials
    m_pt_bg = make_mat('mat_pt_bg', (0.98, 0.99, 0.99), roughness=0.65)
    m_pt_alkali = make_mat('mat_pt_alkali', (0.93, 0.50, 0.36), roughness=0.55)
    m_pt_trans = make_mat('mat_pt_trans', (0.33, 0.67, 0.78), roughness=0.55)
    m_pt_non = make_mat('mat_pt_non', (0.30, 0.74, 0.58), roughness=0.55)
    m_pt_noble = make_mat('mat_pt_noble', (0.58, 0.54, 0.82), roughness=0.55)

    root = bpy.data.objects.new('UniversityLabShell', None)
    bpy.context.collection.objects.link(root)

    # 1. Seamless matte epoxy floor (top strictly at Blender Z = 0 -> Three.js Y = 0)
    add_box(root, m_floor, 'EpoxyFloor', 0.0, 0.0, -0.14, 8.04, 8.04, 0.14, bevel=0.01)
    # Outer floor skirt bevel border
    add_box(root, m_trim, 'FloorEdgeFrontX', 4.04, 0.0, -0.14, 0.08, 8.16, 0.138, bevel=0.01)
    add_box(root, m_trim, 'FloorEdgeFrontY', 0.0, -4.04, -0.14, 8.16, 0.08, 0.138, bevel=0.01)

    # 2. Back wall (Blender Y = +4 -> Three.js Z = -4) in 3 sleek paneled columns
    for i, (cx, w) in enumerate(((-2.68, 2.66), (0.0, 2.66), (2.68, 2.66))):
        add_box(root, m_wall, f'BackPanel_{i}', cx, 4.10, 0.0, w, 0.20, 3.15, bevel=0.012)
    add_box(root, m_trim, 'BackBaseboard', -0.09, 4.00, 0.0, 8.22, 0.04, 0.12, bevel=0.008)
    add_box(root, m_trim, 'BackTopCap', -0.09, 4.10, 3.13, 8.22, 0.24, 0.06, bevel=0.01)

    # 3. Left wall (Blender X = -4 -> Three.js X = -4) framing recessed observation window
    # Window span: Blender Y in [-1.75, 1.75], Z in [1.05, 2.45]
    add_box(root, m_wall, 'LeftWallSill', -4.10, 0.0, 0.0, 0.20, 8.04, 1.05, bevel=0.012)
    add_box(root, m_wall, 'LeftWallHeader', -4.10, 0.0, 2.45, 0.20, 8.04, 0.70, bevel=0.012)
    add_box(root, m_wall, 'LeftWallPillarBack', -4.10, 2.97, 1.05, 0.20, 2.44, 1.40, bevel=0.012)
    add_box(root, m_wall, 'LeftWallPillarFront', -4.10, -2.875, 1.05, 0.20, 2.25, 1.40, bevel=0.012)
    add_box(root, m_trim, 'LeftBaseboard', -4.00, -0.09, 0.0, 0.04, 8.22, 0.12, bevel=0.008)
    add_box(root, m_trim, 'LeftTopCap', -4.10, -0.09, 3.13, 0.24, 8.22, 0.06, bevel=0.01)

    # Observation window aluminum frame, mullions, glass, and day/night sky plane
    add_box(root, m_trim, 'WindowSill', -4.05, 0.0, 1.03, 0.22, 3.56, 0.06, bevel=0.008)
    add_box(root, m_trim, 'WindowHead', -4.05, 0.0, 2.41, 0.22, 3.56, 0.06, bevel=0.008)
    for wy in (-1.75, -0.58, 0.58, 1.75):
        add_box(root, m_trim, 'WindowMullion', -4.06, wy, 1.05, 0.10, 0.06, 1.40, bevel=0.006)
    add_box(root, m_glass, 'WindowGlass', -4.10, 0.0, 1.06, 0.02, 3.46, 1.36, bevel=0.0)
    add_box(root, m_sky, 'WindowSky', -4.22, 0.0, 1.04, 0.02, 3.56, 1.42, bevel=0.0)

    # 4. Metallic overhead ventilation duct & LED cove along back wall
    add_box(root, m_duct, 'VentDuctMain', 0.15, 3.74, 2.66, 7.20, 0.44, 0.34, bevel=0.025)
    for bx in (-2.8, -0.9, 1.0, 2.9):
        add_box(root, m_trim, 'DuctBracket', bx, 3.82, 2.62, 0.08, 0.48, 0.42, bevel=0.008)
    add_box(root, m_led, 'CoveLightStrip', 0.15, 3.92, 2.58, 6.80, 0.06, 0.03, bevel=0.004)

    # 5. Periodic Table Wall Chart & Safety Sign on back wall (interactive study station!)
    add_box(root, m_trim, 'PeriodicFrame', 0.10, 3.97, 1.15, 2.56, 0.05, 1.18, bevel=0.01)
    add_box(root, m_pt_bg, 'PeriodicBoard', 0.10, 3.95, 1.21, 2.42, 0.03, 1.06, bevel=0.004)
    # Periodic table colored group blocks (18-column stylized silhouette)
    block_rows = [
        (-0.88, 2.02, 0.32, 0.16, m_pt_alkali),
        (0.98, 2.02, 0.22, 0.16, m_pt_noble),
        (-0.88, 1.72, 0.36, 0.28, m_pt_alkali),
        (-0.14, 1.56, 1.04, 0.36, m_pt_trans),
        (0.66, 1.72, 0.46, 0.44, m_pt_non),
        (1.00, 1.72, 0.18, 0.44, m_pt_noble),
        (0.08, 1.28, 1.48, 0.16, m_pt_trans),
    ]
    for idx, (bx, bz, bw, bh, mat) in enumerate(block_rows):
        add_box(root, mat, f'PTGroup_{idx}', bx, 3.935, bz, bw, 0.016, bh, bevel=0.003)

    # Lab Safety Sign next to Periodic Table
    add_box(root, m_trim, 'SafetyFrame', 2.25, 3.97, 1.45, 0.72, 0.05, 0.62, bevel=0.008)
    add_box(root, m_pt_non, 'SafetySign', 2.25, 3.95, 1.50, 0.62, 0.03, 0.52, bevel=0.004)

    # 6. Entrance Threshold & Subtle Mint Exit Strip at corner (7,7) -> Blender x=[3..4], y=[-4..-3]
    add_box(root, m_trim, 'ExitThreshold', 3.50, -3.96, 0.0, 0.92, 0.08, 0.016, bevel=0.004)
    add_box(root, m_exit, 'ExitBeacon', 3.50, -3.86, 0.0, 0.72, 0.05, 0.012, bevel=0.003)

    # 7. Cycles CPU 512x512 AO bake on architectural solid surfaces
    bake_mats = {m_floor, m_wall, m_trim, m_duct, m_pt_bg, m_pt_alkali, m_pt_trans, m_pt_non, m_pt_noble}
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

    bpy.ops.object.select_all(action='DESELECT')
    for ob in solid_objs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active = solid_objs[0]
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=0.02)
    bpy.ops.object.mode_set(mode='OBJECT')

    ao_img = bpy.data.images.new('Shell_AO', width=512, height=512, alpha=False)
    ao_img.colorspace_settings.name = 'Non-Color'
    tex_nodes = {}
    for mat in bake_mats:
        nodes = mat.node_tree.nodes
        tex = nodes.new('ShaderNodeTexImage')
        tex.image = ao_img
        nodes.active = tex
        tex_nodes[mat] = tex

    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.samples = 32
    scene.cycles.use_denoising = False
    scene.render.bake.margin = 6
    scene.render.bake.use_clear = True
    bpy.ops.object.bake(type='AO')
    ao_img.pack()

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

    out_path = OUT / 'lab_shell.glb'
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT'
    )
    print(f'Generated {out_path} ({out_path.stat().st_size // 1024} KB)')


build_lab_shell()
