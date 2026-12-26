"""
Standalone Blender 4.3.2 generator for ChemLab v16.0:
- decor_goldfish_tank.glb (animated goldfish tank on stand: fish_1..3, bubble_1..4)
- plant_monstera.glb (floor potted monstera)
- plant_bonsai.glb (tabletop bonsai in glazed tray)
- plant_cactus_trio.glb (tabletop trio of cacti in wooden tray)
- plant_hanging_fern.glb (tall arched stand with hanging fern planter)

Run from project root:
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender_assets/build_v16_aquarium_and_plants.py
"""
import math
from pathlib import Path
import bpy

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
        'primary': make_mat('mat_primary', (0.72, 0.52, 0.34), roughness=0.58),
        'accent': make_mat('mat_accent', (0.20, 0.58, 0.36), roughness=0.48),
        'brass': make_mat('mat_brass', (0.86, 0.68, 0.32), roughness=0.26, metallic=0.80),
        'liquid': make_mat('mat_liquid', (0.28, 0.78, 0.88), roughness=0.18, glow=0.25, alpha=0.45),
        'glass': make_mat('mat_glass', (0.86, 0.96, 1.0), roughness=0.08, alpha=0.24),
        'marks': make_mat('mat_marks', (0.28, 0.20, 0.14), roughness=0.65),
        'fish': make_mat('mat_fish', (0.96, 0.45, 0.14), roughness=0.35, glow=0.15),
        'bubble': make_mat('mat_bubble', (0.88, 0.97, 1.0), roughness=0.10, glow=0.35, alpha=0.65),
    }


def add_empty(name, parent=None, loc=(0, 0, 0)):
    ob = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    if parent:
        ob.parent = parent
    return ob


def finish_mesh(mat, name, parent, bevel=0.008, segments=2):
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


def box(parent, mat, name, x, y, z, sx, sy, sz, bevel=0.008, rot=(0, 0, 0), segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, y, z + sz / 2.0), rotation=rot)
    ob = bpy.context.object
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(mat, name, parent, bevel=bevel, segments=segments)


def cyl(parent, mat, name, x, y, z, r, h, verts=22, bevel=0.005, rot=(0, 0, 0), segments=2):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=r, depth=h, end_fill_type='NGON',
        location=(x, y, z + h / 2.0), rotation=rot
    )
    return finish_mesh(mat, name, parent, bevel=bevel, segments=segments)


def cone(parent, mat, name, x, y, z, r1, r2, h, verts=22, bevel=0.005, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts, radius1=r1, radius2=r2, depth=h, end_fill_type='NGON',
        location=(x, y, z + h / 2.0), rotation=rot
    )
    return finish_mesh(mat, name, parent, bevel=bevel, segments=2)


def sphere(parent, mat, name, x, y, z, r, scale=(1, 1, 1), segs=16, rings=10, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=r, location=(x, y, z), rotation=rot)
    ob = bpy.context.object
    if scale != (1, 1, 1):
        ob.scale = scale
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(mat, name, parent, bevel=0)


def build_goldfish_tank(mats):
    root = add_empty('GoldfishTank')
    # Stand legs + lower shelf + top deck (footprint ~1.40 x 0.62)
    w, d, stand_h = 1.38, 0.58, 0.62
    for lx in (-w / 2 + 0.06, w / 2 - 0.06):
        for ly in (-d / 2 + 0.06, d / 2 - 0.06):
            box(root, mats['primary'], f'Leg_{lx:.2f}_{ly:.2f}', lx, ly, 0.0, 0.06, 0.06, stand_h, bevel=0.006)
    box(root, mats['primary'], 'StandLowerShelf', 0, 0, 0.16, w - 0.06, d - 0.06, 0.035, bevel=0.006)
    box(root, mats['primary'], 'StandTop', 0, 0, stand_h, w, d, 0.045, bevel=0.008)
    box(root, mats['brass'], 'StandTrim', 0, 0, stand_h + 0.045, w - 0.02, d - 0.02, 0.014, bevel=0.003)

    tank_z = stand_h + 0.059
    tw, td, th = 1.24, 0.48, 0.54
    # Gravel bed & rocks
    box(root, mats['marks'], 'GravelBed', 0, 0, tank_z + 0.005, tw - 0.04, td - 0.04, 0.045, bevel=0.008)
    sphere(root, mats['marks'], 'Rock1', -0.28, 0.04, tank_z + 0.06, 0.075, scale=(1.2, 0.9, 0.7))
    sphere(root, mats['marks'], 'Rock2', 0.24, -0.05, tank_z + 0.055, 0.065, scale=(1.0, 1.1, 0.65))

    # Aquatic plants
    for idx, (px, py, ph) in enumerate([(-0.42, -0.10, 0.28), (-0.36, 0.08, 0.22), (0.38, 0.06, 0.30), (0.44, -0.08, 0.20)]):
        for s in range(3):
            ang = (s - 1) * 0.22
            cyl(root, mats['accent'], f'Seaweed_{idx}_{s}', px + s * 0.02, py, tank_z + 0.04, 0.014, ph, verts=10, bevel=0.002, rot=(ang * 0.5, ang, 0))

    # Goldfish (3 distinct fish empties with body + tail so room.js can animate fish_1..3)
    fish_specs = [
        ('fish_1', -0.18, 0.04, tank_z + 0.26, 0.055),
        ('fish_2', 0.16, -0.04, tank_z + 0.34, 0.048),
        ('fish_3', 0.02, 0.08, tank_z + 0.18, 0.044),
    ]
    for fname, fx, fy, fz, fsize in fish_specs:
        froot = add_empty(fname, parent=root, loc=(fx, fy, fz))
        sphere(froot, mats['fish'], f'{fname}_body', 0, 0, 0, fsize, scale=(1.55, 0.65, 0.85), segs=14, rings=10)
        cone(froot, mats['fish'], f'{fname}_tail', -fsize * 1.45, 0, -fsize * 0.5, fsize * 0.75, 0.005, fsize * 0.9, verts=10, bevel=0.002, rot=(0, math.pi / 2, 0))

    # Rising bubbles (bubble_1..4)
    for b_idx, (bx, by, bz, br) in enumerate([
        (-0.30, 0.02, tank_z + 0.14, 0.014),
        (-0.26, -0.03, tank_z + 0.26, 0.011),
        (0.22, 0.04, tank_z + 0.20, 0.015),
        (0.26, -0.02, tank_z + 0.36, 0.010),
    ], start=1):
        sphere(root, mats['bubble'], f'bubble_{b_idx}', bx, by, bz, br, segs=10, rings=8)

    # Water volume & Glass walls & Top rim
    box(root, mats['liquid'], 'WaterVolume', 0, 0, tank_z + 0.05, tw - 0.03, td - 0.03, th - 0.10, bevel=0.004)
    box(root, mats['glass'], 'GlassTank', 0, 0, tank_z, tw, td, th, bevel=0.004)
    box(root, mats['primary'], 'TankHoodRim', 0, 0, tank_z + th, tw + 0.02, td + 0.02, 0.035, bevel=0.006)
    box(root, mats['brass'], 'TankLightBar', 0, 0, tank_z + th + 0.035, tw * 0.75, 0.08, 0.022, bevel=0.004)


def build_plant_monstera(mats):
    root = add_empty('PlantMonstera')
    # Ceramic pot + rim + soil
    cone(root, mats['primary'], 'Pot', 0, 0, 0.0, 0.16, 0.22, 0.34, verts=24, bevel=0.008)
    cyl(root, mats['brass'], 'PotRim', 0, 0, 0.32, 0.225, 0.025, verts=24, bevel=0.004)
    cyl(root, mats['marks'], 'Soil', 0, 0, 0.30, 0.205, 0.03, verts=20, bevel=0.003)
    cyl(root, mats['liquid'], 'WaterSaucer', 0, 0, 0.004, 0.19, 0.012, verts=22, bevel=0.002)

    # 6 stems + wide monstera leaves
    leaf_specs = [
        (0.0, 0.34, 0.30, 0.0, 0.38, 0.22),
        (1.05, 0.34, 0.28, 0.35, 0.35, 0.20),
        (2.15, 0.34, 0.32, -0.25, 0.36, 0.21),
        (3.25, 0.34, 0.26, 0.20, 0.32, 0.18),
        (4.35, 0.34, 0.35, -0.15, 0.34, 0.20),
        (5.40, 0.34, 0.24, 0.30, 0.30, 0.17),
    ]
    for i, (ang, sz, h, tilt, lw, ld) in enumerate(leaf_specs):
        dx = math.cos(ang) * 0.16
        dy = math.sin(ang) * 0.16
        cyl(root, mats['accent'], f'Stem_{i}', dx * 0.35, dy * 0.35, sz - 0.02, 0.013, h, verts=10, bevel=0.002,
            rot=(math.sin(ang) * 0.38, -math.cos(ang) * 0.38, 0))
        sphere(root, mats['accent'], f'Leaf_{i}', dx * 1.2, dy * 1.2, sz + h * 0.85, 0.16,
               scale=(lw / 0.32, ld / 0.32, 0.12), segs=16, rings=10, rot=(tilt, 0.25, ang))


def build_plant_bonsai(mats):
    root = add_empty('PlantBonsai')
    # Glazed shallow rectangular tray + feet
    for fx in (-0.18, 0.18):
        for fy in (-0.11, 0.11):
            box(root, mats['primary'], f'Foot_{fx}_{fy}', fx, fy, 0.0, 0.04, 0.04, 0.022, bevel=0.003)
    box(root, mats['primary'], 'Tray', 0, 0, 0.02, 0.46, 0.30, 0.075, bevel=0.008)
    box(root, mats['marks'], 'MossBed', 0, 0, 0.085, 0.40, 0.24, 0.025, bevel=0.006)
    sphere(root, mats['liquid'], 'DewDrop', 0.14, 0.06, 0.115, 0.015, segs=10, rings=8)

    # Sculpted trunk segments
    cyl(root, mats['marks'], 'Trunk1', -0.05, 0, 0.10, 0.038, 0.15, verts=14, bevel=0.004, rot=(0.12, 0.32, 0))
    cyl(root, mats['marks'], 'Trunk2', 0.02, 0.01, 0.21, 0.028, 0.14, verts=12, bevel=0.004, rot=(-0.15, -0.35, 0))
    cyl(root, mats['marks'], 'BranchL', -0.07, 0.02, 0.22, 0.016, 0.11, verts=10, bevel=0.003, rot=(0.1, -0.65, 0))
    cyl(root, mats['marks'], 'BranchR', 0.06, -0.02, 0.28, 0.015, 0.10, verts=10, bevel=0.003, rot=(-0.1, 0.60, 0))

    # Foliage pads
    sphere(root, mats['accent'], 'PadTop', -0.01, 0.0, 0.39, 0.14, scale=(1.35, 1.05, 0.48), segs=18, rings=10)
    sphere(root, mats['accent'], 'PadLeft', -0.14, 0.03, 0.29, 0.10, scale=(1.25, 0.95, 0.45), segs=16, rings=10)
    sphere(root, mats['accent'], 'PadRight', 0.13, -0.03, 0.33, 0.095, scale=(1.20, 0.95, 0.45), segs=16, rings=10)


def build_plant_cactus_trio(mats):
    root = add_empty('PlantCactusTrio')
    # Wooden tray base
    box(root, mats['primary'], 'WoodTray', 0, 0, 0.0, 0.56, 0.24, 0.035, bevel=0.006)
    box(root, mats['brass'], 'TrayRim', 0, 0, 0.035, 0.54, 0.22, 0.012, bevel=0.002)

    # 3 mini pots
    for idx, px in enumerate((-0.18, 0.0, 0.18)):
        cone(root, mats['primary'], f'MiniPot_{idx}', px, 0, 0.045, 0.062, 0.078, 0.11, verts=18, bevel=0.005)
        cyl(root, mats['marks'], f'MiniSoil_{idx}', px, 0, 0.145, 0.068, 0.015, verts=16, bevel=0.002)

    # Left: Saguaro with two arms
    cyl(root, mats['accent'], 'SaguaroMain', -0.18, 0, 0.15, 0.032, 0.22, verts=14, bevel=0.006)
    sphere(root, mats['accent'], 'SaguaroCap', -0.18, 0, 0.37, 0.032)
    cyl(root, mats['accent'], 'SaguaroArmL', -0.23, 0, 0.25, 0.018, 0.08, verts=12, bevel=0.004, rot=(0, -0.45, 0))
    cyl(root, mats['accent'], 'SaguaroArmR', -0.13, 0, 0.27, 0.018, 0.07, verts=12, bevel=0.004, rot=(0, 0.45, 0))

    # Center: Round barrel cactus + tiny glowing flower
    sphere(root, mats['accent'], 'BarrelCactus', 0.0, 0, 0.21, 0.065, scale=(1.0, 1.0, 0.92), segs=18, rings=12)
    sphere(root, mats['liquid'], 'CactusFlower', 0.0, 0, 0.275, 0.022, scale=(1.1, 1.1, 0.7), segs=12, rings=8)

    # Right: Prickly pear pads
    sphere(root, mats['accent'], 'PearPad1', 0.18, 0, 0.20, 0.052, scale=(0.95, 0.38, 1.15), segs=14, rings=10)
    sphere(root, mats['accent'], 'PearPad2', 0.15, 0.01, 0.29, 0.038, scale=(0.95, 0.38, 1.10), segs=14, rings=10, rot=(0, -0.35, 0.2))
    sphere(root, mats['accent'], 'PearPad3', 0.22, -0.01, 0.27, 0.035, scale=(0.95, 0.38, 1.05), segs=14, rings=10, rot=(0, 0.40, -0.2))


def build_plant_hanging_fern(mats):
    root = add_empty('PlantHangingFern')
    # Tall arched stand
    cyl(root, mats['primary'], 'BasePlate', 0, 0, 0.0, 0.22, 0.032, verts=26, bevel=0.006)
    cyl(root, mats['brass'], 'StandPole', -0.14, 0, 0.03, 0.018, 1.26, verts=16, bevel=0.003)
    cyl(root, mats['brass'], 'TopArm', -0.03, 0, 1.27, 0.015, 0.26, verts=14, bevel=0.003, rot=(0, math.pi / 2, 0))
    cyl(root, mats['brass'], 'Chain', 0.08, 0, 1.02, 0.008, 0.26, verts=10, bevel=0.002)

    # Hanging pot
    cone(root, mats['primary'], 'HangingPot', 0.08, 0, 0.84, 0.11, 0.16, 0.18, verts=22, bevel=0.006)
    cyl(root, mats['marks'], 'HangingSoil', 0.08, 0, 1.00, 0.145, 0.02, verts=18, bevel=0.003)
    cyl(root, mats['liquid'], 'DripTray', 0.08, 0, 0.832, 0.115, 0.012, verts=20, bevel=0.002)

    # Cascading fern fronds
    for i in range(10):
        ang = i * (2 * math.pi / 10)
        fx = 0.08 + math.cos(ang) * 0.14
        fy = math.sin(ang) * 0.14
        sphere(root, mats['accent'], f'Frond_{i}', fx, fy, 0.96, 0.11,
               scale=(1.55, 0.48, 0.26), segs=12, rings=8, rot=(0.0, 0.52, ang))
    sphere(root, mats['accent'], 'FernCrown', 0.08, 0, 1.05, 0.11, scale=(1.1, 1.1, 0.65), segs=14, rings=10)


def apply_ao_bake(mats, res=512, samples=24):
    hidden_objs = []
    solid_objs = []
    for ob in bpy.context.scene.objects:
        if ob.type != 'MESH':
            continue
        mat = ob.active_material
        if mat and mat.name in ('mat_glass', 'mat_liquid', 'mat_bubble'):
            ob.hide_render = True
            ob.hide_viewport = True
            hidden_objs.append(ob)
        else:
            solid_objs.append(ob)

    if not solid_objs:
        return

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
    scene.cycles.samples = samples
    scene.cycles.use_denoising = True
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for d in prefs.devices:
            d.use = True
        scene.cycles.device = 'GPU'
    except Exception:
        scene.cycles.device = 'CPU'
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


V16_BUILDERS = {
    'decor_goldfish_tank.glb': build_goldfish_tank,
    'plant_monstera.glb': build_plant_monstera,
    'plant_bonsai.glb': build_plant_bonsai,
    'plant_cactus_trio.glb': build_plant_cactus_trio,
    'plant_hanging_fern.glb': build_plant_hanging_fern,
}


for filename, fn in V16_BUILDERS.items():
    reset_scene()
    mats = default_mats()
    fn(mats)
    apply_ao_bake(mats, res=512, samples=24)
    bpy.ops.export_scene.gltf(
        filepath=str(OUT / filename),
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
        export_animations=False,
        export_image_format='JPEG',
        export_jpeg_quality=88,
    )
    print('Exported', filename)
