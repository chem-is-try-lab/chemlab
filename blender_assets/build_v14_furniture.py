"""
Standalone Blender 4.3.2 generator for ChemLab v14.0 furniture, electronics,
special glassware, and surface-host tables/shelves + Cycles AO bake.

Run from project root:
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender_assets/build_v14_furniture.py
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
        'primary': make_mat('mat_primary', (0.76, 0.56, 0.36), roughness=0.58),
        'accent': make_mat('mat_accent', (0.28, 0.62, 0.58), roughness=0.38, metallic=0.45),
        'brass': make_mat('mat_brass', (0.84, 0.67, 0.34), roughness=0.28, metallic=0.75),
        'liquid': make_mat('mat_liquid', (0.20, 0.84, 0.64), roughness=0.24, glow=0.65),
        'glass': make_mat('mat_glass', (0.78, 0.94, 0.99), roughness=0.12, alpha=0.28),
        'marks': make_mat('mat_marks', (0.10, 0.14, 0.20), roughness=0.42),
    }


def add_empty(name, parent=None, loc=(0, 0, 0)):
    ob = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    if parent:
        ob.parent = parent
    return ob


def finish_mesh(mat, name, parent, bevel=0.012, segments=2):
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


def box(parent, mat, name, x, y, z, sx, sy, sz, bevel=0.012, rot=(0, 0, 0), segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, y, z + sz / 2.0), rotation=rot)
    ob = bpy.context.object
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(mat, name, parent, bevel=bevel, segments=segments)


def cyl(parent, mat, name, x, y, z, r, h, verts=22, bevel=0.008, rot=(0, 0, 0), segments=2):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=r, depth=h, end_fill_type='NGON',
        location=(x, y, z + h / 2.0), rotation=rot
    )
    return finish_mesh(mat, name, parent, bevel=bevel, segments=segments)


def sphere(parent, mat, name, x, y, z, r, scale=(1, 1, 1), segs=20, rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=r, location=(x, y, z))
    ob = bpy.context.object
    if scale != (1, 1, 1):
        ob.scale = scale
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(mat, name, parent, bevel=0)


def torus(parent, mat, name, x, y, z, major_r, minor_r, maj=28, min_seg=10, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r, minor_radius=minor_r,
        major_segments=maj, minor_segments=min_seg,
        location=(x, y, z), rotation=rot
    )
    return finish_mesh(mat, name, parent, bevel=0)


def cone(parent, mat, name, x, y, z, r1, r2, h, verts=22, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(
        vertices=verts, radius1=r1, radius2=r2, depth=h,
        location=(x, y, z + h / 2.0), rotation=rot
    )
    return finish_mesh(mat, name, parent, bevel=0.006, segments=2)


def build_led_screen(m):
    p = add_empty('LedScreen')
    box(p, m['primary'], 'Chassis', 0, 0, 0.0, 1.56, 0.08, 0.92, bevel=0.02)
    box(p, m['accent'], 'BezelTop', 0, 0.035, 0.88, 1.52, 0.03, 0.04, bevel=0.008)
    box(p, m['accent'], 'BezelBot', 0, 0.035, 0.0, 1.52, 0.03, 0.04, bevel=0.008)
    box(p, m['marks'], 'ScreenBacking', 0, 0.032, 0.07, 1.42, 0.02, 0.78, bevel=0.006)
    for i, (bx, bh) in enumerate([(-0.48, 0.28), (-0.28, 0.46), (-0.08, 0.34), (0.12, 0.56), (0.32, 0.40), (0.50, 0.24)]):
        box(p, m['liquid'], f'SpecBar_{i}', bx, 0.045, 0.14, 0.11, 0.016, bh, bevel=0.004)
    box(p, m['accent'], 'HeaderStripe', 0, 0.046, 0.74, 1.24, 0.014, 0.055, bevel=0.004)
    cyl(p, m['brass'], 'StatusLED', 0.64, 0.045, 0.05, 0.016, 0.02, verts=12, rot=(math.pi / 2, 0, 0))


def build_digital_balance(m):
    p = add_empty('DigitalBalance')
    box(p, m['primary'], 'Base', 0, 0, 0.0, 0.42, 0.46, 0.11, bevel=0.016)
    box(p, m['marks'], 'LCDPanel', 0, 0.19, 0.06, 0.30, 0.08, 0.045, bevel=0.008, rot=(-0.45, 0, 0))
    box(p, m['liquid'], 'LCDScreen', 0, 0.20, 0.09, 0.22, 0.02, 0.032, bevel=0.003, rot=(-0.45, 0, 0))
    cyl(p, m['accent'], 'PanRing', 0, -0.04, 0.11, 0.12, 0.022, verts=22)
    cyl(p, m['brass'], 'PanCenter', 0, -0.04, 0.13, 0.095, 0.012, verts=22)
    box(p, m['glass'], 'DraftShield', 0, -0.04, 0.13, 0.32, 0.30, 0.24, bevel=0.012)
    for sx in (-0.15, 0.15):
        for sy in (-0.18, 0.10):
            cyl(p, m['accent'], f'Pillar_{sx}_{sy}', sx, sy, 0.11, 0.012, 0.26, verts=10)
    box(p, m['accent'], 'TopLidRim', 0, -0.04, 0.365, 0.33, 0.31, 0.022, bevel=0.006)


def build_magnetic_stirrer(m):
    p = add_empty('MagneticStirrer')
    box(p, m['primary'], 'Body', 0, 0, 0.0, 0.44, 0.44, 0.11, bevel=0.016)
    cyl(p, m['accent'], 'Hotplate', 0, -0.03, 0.11, 0.155, 0.024, verts=24)
    for kx in (-0.12, 0.12):
        cyl(p, m['accent'], f'Dial_{kx}', kx, 0.17, 0.07, 0.028, 0.04, verts=14, rot=(math.pi / 3, 0, 0))
    cyl(p, m['glass'], 'Beaker', 0, -0.03, 0.135, 0.105, 0.22, verts=22)
    cyl(p, m['liquid'], 'Liquid', 0, -0.03, 0.145, 0.092, 0.12, verts=20)
    box(p, m['marks'], 'StirBar', 0, -0.03, 0.145, 0.055, 0.016, 0.016, bevel=0.004, rot=(0, 0, 0.4))
    cyl(p, m['brass'], 'SupportRod', -0.16, -0.17, 0.11, 0.012, 0.45, verts=12)


def build_smart_spectrometer(m):
    p = add_empty('SmartSpectrometer')
    box(p, m['primary'], 'MainHousing', 0, 0, 0.0, 0.56, 0.42, 0.18, bevel=0.018)
    box(p, m['accent'], 'ChamberLid', -0.13, -0.03, 0.175, 0.24, 0.22, 0.07, bevel=0.012)
    cyl(p, m['glass'], 'Cuvette', -0.13, -0.03, 0.245, 0.035, 0.06, verts=16)
    box(p, m['marks'], 'DisplayFrame', 0.14, 0.06, 0.18, 0.22, 0.14, 0.04, bevel=0.008, rot=(-0.45, 0, 0))
    box(p, m['liquid'], 'SpectrumGlow', 0.14, 0.07, 0.21, 0.18, 0.10, 0.015, bevel=0.003, rot=(-0.45, 0, 0))


def build_glass_crystal_set(m):
    p = add_empty('GlassCrystalSet')
    box(p, m['primary'], 'Tray', 0, 0, 0.0, 0.54, 0.36, 0.04, bevel=0.01)
    sphere(p, m['glass'], 'RoundFlask', -0.13, 0, 0.15, 0.115, segs=20, rings=12)
    sphere(p, m['liquid'], 'RoundLiquid', -0.13, 0, 0.135, 0.092, scale=(1, 1, 0.85), segs=18, rings=10)
    cyl(p, m['glass'], 'RoundNeck', -0.13, 0, 0.24, 0.032, 0.11, verts=16)
    torus(p, m['accent'], 'RoundCollar', -0.13, 0, 0.34, 0.038, 0.010)
    cone(p, m['glass'], 'ConicalFlask', 0.13, 0.02, 0.04, 0.105, 0.030, 0.24, verts=20)
    cone(p, m['liquid'], 'ConicalLiquid', 0.13, 0.02, 0.048, 0.088, 0.055, 0.11, verts=18)
    cyl(p, m['glass'], 'ConicalNeck', 0.13, 0.02, 0.275, 0.030, 0.06, verts=16)


def build_glass_gold_burette(m):
    p = add_empty('GlassGoldBurette')
    box(p, m['primary'], 'StandBase', 0, 0, 0.0, 0.44, 0.34, 0.044, bevel=0.01)
    cyl(p, m['brass'], 'StandRod', -0.12, -0.06, 0.04, 0.016, 0.64, verts=14)
    box(p, m['brass'], 'ClampArm', -0.03, -0.02, 0.45, 0.19, 0.035, 0.03, bevel=0.006)
    cone(p, m['glass'], 'Flask', 0.06, 0.02, 0.045, 0.092, 0.032, 0.16, verts=20)
    cone(p, m['liquid'], 'FlaskLiq', 0.06, 0.02, 0.052, 0.078, 0.052, 0.08, verts=18)
    cyl(p, m['glass'], 'BuretteTube', 0.06, 0.02, 0.23, 0.028, 0.42, verts=18)
    cyl(p, m['liquid'], 'BuretteLiq', 0.06, 0.02, 0.26, 0.020, 0.24, verts=14)
    torus(p, m['accent'], 'Stopcock', 0.06, 0.02, 0.25, 0.038, 0.010)


def build_neon_molecule_art(m):
    p = add_empty('NeonMoleculeArt')
    box(p, m['primary'], 'BackingBoard', 0, 0, 0.0, 1.42, 0.05, 0.84, bevel=0.018)
    box(p, m['accent'], 'TrimFrame', 0, 0.02, 0.03, 1.36, 0.025, 0.78, bevel=0.01)
    torus(p, m['liquid'], 'BenzeneHex', 0, 0.048, 0.42, 0.24, 0.024, maj=6, min_seg=10, rot=(math.pi / 2, 0, 0))
    torus(p, m['accent'], 'InnerRing', 0, 0.048, 0.42, 0.14, 0.014, maj=24, min_seg=10, rot=(math.pi / 2, 0, 0))
    for i in range(6):
        ang = i * math.pi / 3.0
        sphere(p, m['liquid'], f'Atom_{i}', math.cos(ang) * 0.34, 0.048, 0.42 + math.sin(ang) * 0.34, 0.040, segs=12, rings=8)


def build_display_cabinet(m):
    p = add_empty('DisplayCabinet')
    box(p, m['primary'], 'LowerBase', 0, 0, 0.0, 1.34, 0.58, 0.22, bevel=0.016)
    box(p, m['primary'], 'TopCrown', 0, 0, 1.47, 1.38, 0.60, 0.09, bevel=0.014)
    for sx in (-0.62, 0.62):
        for sy in (-0.24, 0.24):
            box(p, m['primary'], f'Post_{sx}_{sy}', sx, sy, 0.21, 0.07, 0.07, 1.28, bevel=0.01)
    box(p, m['glass'], 'VitrineGlass', 0, 0, 0.23, 1.20, 0.48, 1.24, bevel=0.008)
    for idx, sz in enumerate((0.60, 1.02)):
        box(p, m['primary'], f'Shelf_{idx}', 0, 0, sz, 1.16, 0.42, 0.035, bevel=0.006)
        cyl(p, m['liquid'], f'FlaskA_{idx}', -0.32, 0, sz + 0.035, 0.065, 0.18, verts=14)
        sphere(p, m['accent'], f'OrbB_{idx}', 0.28, 0, sz + 0.10, 0.072, segs=14, rings=10)
    for hx in (-0.14, 0.14):
        sphere(p, m['brass'], f'Knob_{hx}', hx, 0.29, 0.12, 0.024, segs=10, rings=8)


def build_side_table(m):
    p = add_empty('SideTable')
    box(p, m['primary'], 'TableTop', 0, 0, 0.625, 0.86, 0.86, 0.055, bevel=0.016)
    box(p, m['primary'], 'Apron', 0, 0, 0.54, 0.74, 0.74, 0.09, bevel=0.01)
    box(p, m['accent'], 'LowerShelf', 0, 0, 0.20, 0.72, 0.72, 0.035, bevel=0.01)
    for sx in (-0.34, 0.34):
        for sy in (-0.34, 0.34):
            cyl(p, m['primary'], f'Leg_{sx}_{sy}', sx, sy, 0.04, 0.036, 0.58, verts=14)
            cyl(p, m['brass'], f'Foot_{sx}_{sy}', sx, sy, 0.0, 0.040, 0.045, verts=14)
    sphere(p, m['brass'], 'DrawerKnob', 0, 0.38, 0.585, 0.024, segs=10, rings=8)
    cyl(p, m['liquid'], 'ShelfInlay', 0, 0, 0.232, 0.045, 0.008, verts=14)


def build_coffee_table(m):
    p = add_empty('CoffeeTable')
    box(p, m['primary'], 'TopSlab', 0, 0, 0.405, 1.56, 0.82, 0.055, bevel=0.018)
    box(p, m['accent'], 'TopInlay', 0, 0, 0.456, 1.26, 0.54, 0.010, bevel=0.004)
    for sx in (-0.64, 0.64):
        for sy in (-0.30, 0.30):
            cyl(p, m['primary'], f'Leg_{sx}_{sy}', sx, sy, 0.04, 0.040, 0.38, verts=14)
            cyl(p, m['brass'], f'Foot_{sx}_{sy}', sx, sy, 0.0, 0.044, 0.045, verts=14)
    for idx, sy in enumerate((-0.18, 0.0, 0.18)):
        box(p, m['primary'], f'Slat_{idx}', 0, sy, 0.13, 1.26, 0.11, 0.025, bevel=0.006)
    cyl(p, m['liquid'], 'ShelfAccent', 0, 0, 0.152, 0.045, 0.008, verts=14)


def build_wall_bookcase(m):
    p = add_empty('WallBookcase')
    box(p, m['primary'], 'BackPanel', 0, -0.22, 0.02, 1.64, 0.04, 1.48, bevel=0.01)
    box(p, m['primary'], 'BaseBox', 0, 0, 0.0, 1.66, 0.50, 0.48, bevel=0.014)
    box(p, m['primary'], 'TopDeck', 0, 0, 1.465, 1.68, 0.52, 0.055, bevel=0.014)
    for sx in (-0.79, 0.79):
        box(p, m['primary'], f'Side_{sx}', sx, 0, 0.46, 0.06, 0.48, 1.02, bevel=0.01)
    for idx, sz in enumerate((0.82, 1.14)):
        box(p, m['primary'], f'Tier_{idx}', 0, 0.02, sz, 1.54, 0.42, 0.036, bevel=0.008)
    for hx in (-0.28, 0.28):
        sphere(p, m['brass'], f'Handle_{hx}', hx, 0.26, 0.32, 0.026, segs=10, rings=8)
    for idx, bx in enumerate((-0.56, -0.44, 0.48)):
        box(p, m['accent'], f'Book_{idx}', bx, -0.10, 0.855, 0.07, 0.16, 0.20, bevel=0.005)
    cyl(p, m['liquid'], 'ShelfVial', 0.58, -0.10, 0.855, 0.032, 0.11, verts=12)


def build_corner_console(m):
    p = add_empty('CornerConsole')
    box(p, m['primary'], 'CounterTop', 0, 0, 0.78, 1.66, 0.72, 0.06, bevel=0.016)
    box(p, m['accent'], 'CounterTrim', 0, 0.35, 0.79, 1.66, 0.02, 0.04, bevel=0.006)
    box(p, m['primary'], 'DrawerBody', 0, 0, 0.58, 1.52, 0.64, 0.20, bevel=0.012)
    box(p, m['primary'], 'LowerRack', 0, 0, 0.18, 1.48, 0.58, 0.036, bevel=0.008)
    for sx in (-0.72, 0.72):
        for sy in (-0.26, 0.26):
            cyl(p, m['accent'], f'Leg_{sx}_{sy}', sx, sy, 0.0, 0.034, 0.78, verts=14)
    for dx in (-0.38, 0.38):
        box(p, m['brass'], f'Pull_{dx}', dx, 0.33, 0.67, 0.18, 0.025, 0.025, bevel=0.006)
    cyl(p, m['liquid'], 'RackGem', 0, 0, 0.212, 0.040, 0.008, verts=14)


def apply_ao_bake(mats, res=512, samples=24):
    solid_mats = {mats['primary'], mats['accent'], mats['marks'], mats['brass']}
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


V14_BUILDERS = {
    'led_screen.glb': build_led_screen,
    'digital_balance.glb': build_digital_balance,
    'magnetic_stirrer.glb': build_magnetic_stirrer,
    'smart_spectrometer.glb': build_smart_spectrometer,
    'glass_crystal_set.glb': build_glass_crystal_set,
    'glass_gold_burette.glb': build_glass_gold_burette,
    'neon_molecule_art.glb': build_neon_molecule_art,
    'display_cabinet.glb': build_display_cabinet,
    'side_table.glb': build_side_table,
    'coffee_table.glb': build_coffee_table,
    'wall_bookcase.glb': build_wall_bookcase,
    'corner_console.glb': build_corner_console,
}


for filename, fn in V14_BUILDERS.items():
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
