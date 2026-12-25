"""
Standalone Blender 4.3.2 generator for ChemLab v15.0 wall-mounted items
(blackboard, whiteboard, 3 clocks, timetable, sconce, neon light, banner, safety poster)
and 3 new lighting fixtures (floor pendant stand, brass desk lamp, crystal orb lamp) + Cycles AO bake.

Run from project root:
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender_assets/build_v15_wall_and_decor.py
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
        'accent': make_mat('mat_accent', (0.20, 0.52, 0.48), roughness=0.38, metallic=0.35),
        'brass': make_mat('mat_brass', (0.86, 0.68, 0.32), roughness=0.26, metallic=0.80),
        'liquid': make_mat('mat_liquid', (0.24, 0.88, 0.72), roughness=0.22, glow=0.75),
        'glass': make_mat('mat_glass', (0.82, 0.94, 0.99), roughness=0.10, alpha=0.32),
        'marks': make_mat('mat_marks', (0.12, 0.16, 0.22), roughness=0.45),
    }


def add_empty(name, parent=None, loc=(0, 0, 0)):
    ob = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    if parent:
        ob.parent = parent
    return ob


def finish_mesh(mat, name, parent, bevel=0.010, segments=2):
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


def box(parent, mat, name, x, y, z, sx, sy, sz, bevel=0.010, rot=(0, 0, 0), segments=2):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(x, y, z + sz / 2.0), rotation=rot)
    ob = bpy.context.object
    ob.scale = (sx, sy, sz)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return finish_mesh(mat, name, parent, bevel=bevel, segments=segments)


def cyl(parent, mat, name, x, y, z, r, h, verts=22, bevel=0.006, rot=(0, 0, 0), segments=2):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=r, depth=h, end_fill_type='NGON',
        location=(x, y, z + h / 2.0), rotation=rot
    )
    return finish_mesh(mat, name, parent, bevel=bevel, segments=segments)


def sphere(parent, mat, name, x, y, z, r, scale=(1, 1, 1), segs=18, rings=12):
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
    return finish_mesh(mat, name, parent, bevel=0.005, segments=2)


# 1. Wall Blackboard (centered around local Z=0 for wall mounting)
def build_wall_blackboard(m):
    p = add_empty('WallBlackboard')
    box(p, m['primary'], 'FrameBack', 0, 0.02, -0.44, 1.56, 0.04, 0.88, bevel=0.015)
    box(p, m['accent'], 'SlateBoard', 0, 0.042, -0.38, 1.42, 0.02, 0.76, bevel=0.006)
    box(p, m['primary'], 'ChalkTray', 0, 0.08, -0.44, 1.48, 0.09, 0.05, bevel=0.010)
    cyl(p, m['liquid'], 'ChalkStickA', -0.22, 0.08, -0.39, 0.012, 0.09, rot=(0, math.pi / 2, 0))
    cyl(p, m['brass'], 'ChalkStickB', 0.16, 0.08, -0.39, 0.012, 0.08, rot=(0, math.pi / 2, 0))
    box(p, m['marks'], 'Eraser', 0.42, 0.08, -0.39, 0.14, 0.05, 0.04, bevel=0.006)


# 2. Wall Magnetic Whiteboard
def build_wall_whiteboard(m):
    p = add_empty('WallWhiteboard')
    box(p, m['accent'], 'AlumFrame', 0, 0.02, -0.44, 1.52, 0.04, 0.88, bevel=0.014)
    box(p, m['primary'], 'DryEraseSurface', 0, 0.042, -0.39, 1.40, 0.018, 0.78, bevel=0.004)
    box(p, m['accent'], 'MarkerTray', 0, 0.075, -0.44, 1.38, 0.08, 0.04, bevel=0.008)
    for i, sx in enumerate([-0.30, -0.14, 0.04]):
        cyl(p, m['liquid'], f'Marker_{i}', sx, 0.08, -0.40, 0.013, 0.11, rot=(0, math.pi / 2, 0))
    for mx, mz in [(-0.48, 0.24), (0.46, 0.22), (-0.42, -0.22)]:
        cyl(p, m['brass'], f'Magnet_{mx}', mx, 0.055, mz, 0.026, 0.012, rot=(math.pi / 2, 0, 0))


# 3. Wall Clock Classic (Brass Pendulum Round Clock)
def build_wall_clock_classic(m):
    p = add_empty('WallClockClassic')
    cyl(p, m['primary'], 'ClockCase', 0, 0.04, -0.28, 0.28, 0.07, verts=28, rot=(math.pi / 2, 0, 0))
    cyl(p, m['glass'], 'ClockFace', 0, 0.06, -0.23, 0.23, 0.02, verts=28, rot=(math.pi / 2, 0, 0))
    torus(p, m['brass'], 'ClockBezel', 0, 0.07, 0.0, 0.24, 0.018, rot=(math.pi / 2, 0, 0))
    box(p, m['marks'], 'HourHand', 0.05, 0.08, 0.01, 0.11, 0.012, 0.020, bevel=0.002, rot=(0, -0.4, 0))
    box(p, m['marks'], 'MinHand', 0.0, 0.082, 0.02, 0.018, 0.012, 0.16, bevel=0.002)
    cyl(p, m['accent'], 'PendulumRod', 0, 0.03, -0.46, 0.012, 0.26)
    cyl(p, m['liquid'], 'PendulumBob', 0, 0.035, -0.52, 0.06, 0.025, rot=(math.pi / 2, 0, 0))


# 4. Wall Clock Modern (Minimalist Hexagon Atom Clock)
def build_wall_clock_modern(m):
    p = add_empty('WallClockModern')
    cyl(p, m['primary'], 'HexBody', 0, 0.03, -0.27, 0.27, 0.05, verts=6, rot=(math.pi / 2, 0, 0))
    cyl(p, m['accent'], 'InnerFace', 0, 0.05, -0.22, 0.22, 0.02, verts=6, rot=(math.pi / 2, 0, 0))
    for i in range(6):
        ang = i * math.pi / 3.0
        sphere(p, m['liquid'], f'Tick_{i}', math.cos(ang) * 0.16, 0.068, math.sin(ang) * 0.16, 0.016)
    box(p, m['brass'], 'HandA', 0.05, 0.072, 0.0, 0.12, 0.01, 0.018, bevel=0.002)
    box(p, m['brass'], 'HandB', 0.0, 0.075, 0.04, 0.018, 0.01, 0.15, bevel=0.002)


# 5. Wall Clock Digital (LED Lab Timer Display)
def build_wall_clock_digital(m):
    p = add_empty('WallClockDigital')
    box(p, m['primary'], 'DigitalHousing', 0, 0.03, -0.17, 0.72, 0.06, 0.34, bevel=0.016)
    box(p, m['marks'], 'ScreenRecess', 0, 0.055, -0.13, 0.64, 0.02, 0.26, bevel=0.006)
    for sx in [-0.20, -0.09, 0.09, 0.20]:
        box(p, m['liquid'], f'Digit_{sx}', sx, 0.068, -0.08, 0.07, 0.015, 0.16, bevel=0.003)
    for sz in [-0.03, 0.03]:
        sphere(p, m['accent'], f'Colon_{sz}', 0, 0.072, sz, 0.016)


# 6. Wall Timetable (Class Schedule Board)
def build_wall_timetable(m):
    p = add_empty('WallTimetable')
    box(p, m['primary'], 'WoodFrame', 0, 0.02, -0.40, 1.06, 0.04, 0.80, bevel=0.014)
    box(p, m['glass'], 'BoardFace', 0, 0.042, -0.35, 0.96, 0.016, 0.70, bevel=0.004)
    box(p, m['accent'], 'HeaderStrip', 0, 0.054, 0.23, 0.90, 0.016, 0.09, bevel=0.004)
    for r in range(3):
        for c in range(4):
            mat_pick = m['liquid'] if (r + c) % 3 == 0 else m['brass']
            box(p, mat_pick, f'Card_{r}_{c}', -0.33 + c * 0.22, 0.055, 0.08 - r * 0.17, 0.18, 0.015, 0.12, bevel=0.003)


# 7. Wall Sconce Lamp
def build_wall_sconce_lamp(m):
    p = add_empty('WallSconceLamp')
    cyl(p, m['primary'], 'Backplate', 0, 0.02, -0.11, 0.11, 0.04, verts=22, rot=(math.pi / 2, 0, 0))
    cyl(p, m['accent'], 'ArmStem', 0, 0.12, -0.02, 0.022, 0.18, rot=(math.pi / 2, 0, 0))
    cone(p, m['primary'], 'Shade', 0, 0.22, 0.02, 0.14, 0.05, 0.16)
    sphere(p, m['liquid'], 'BulbGlow', 0, 0.22, 0.02, 0.065)


# 8. Wall Neon Light (Glowing Benzene/Flask Sign)
def build_wall_neon_light(m):
    p = add_empty('WallNeonLight')
    box(p, m['primary'], 'AcrylicBack', 0, 0.02, -0.34, 0.74, 0.025, 0.68, bevel=0.012)
    torus(p, m['liquid'], 'HexRing', 0, 0.048, 0.0, 0.23, 0.020, maj=6, min_seg=10, rot=(math.pi / 2, 0, 0))
    torus(p, m['accent'], 'InnerRing', 0, 0.050, 0.0, 0.13, 0.015, maj=24, min_seg=10, rot=(math.pi / 2, 0, 0))
    for i in range(3):
        ang = i * (2 * math.pi / 3)
        sphere(p, m['liquid'], f'Node_{i}', math.cos(ang) * 0.23, 0.052, math.sin(ang) * 0.23, 0.028)


# 9. Wall Banner (Chemistry House Pennant)
def build_wall_banner(m):
    p = add_empty('WallBanner')
    cyl(p, m['brass'], 'Rod', 0, 0.03, 0.42, 0.018, 0.72, rot=(0, math.pi / 2, 0))
    box(p, m['primary'], 'ClothBody', 0, 0.03, -0.28, 0.56, 0.025, 0.68, bevel=0.008)
    box(p, m['accent'], 'CenterStripe', 0, 0.044, -0.22, 0.16, 0.016, 0.56, bevel=0.004)
    torus(p, m['liquid'], 'CrestRing', 0, 0.055, 0.06, 0.11, 0.016, rot=(math.pi / 2, 0, 0))


# 10. Wall Poster Safety (Framed Lab Safety Chart)
def build_wall_poster_safety(m):
    p = add_empty('WallPosterSafety')
    box(p, m['primary'], 'Frame', 0, 0.02, -0.44, 0.72, 0.035, 0.88, bevel=0.012)
    box(p, m['glass'], 'Backing', 0, 0.038, -0.39, 0.62, 0.015, 0.78, bevel=0.004)
    box(p, m['accent'], 'TitleBand', 0, 0.048, 0.26, 0.56, 0.014, 0.10, bevel=0.004)
    for i, sz in enumerate([0.08, -0.08, -0.24]):
        box(p, m['liquid'], f'IconBox_{i}', -0.18, 0.050, sz, 0.11, 0.014, 0.10, bevel=0.003)
        box(p, m['marks'], f'TextBar_{i}', 0.08, 0.050, sz + 0.02, 0.30, 0.012, 0.04, bevel=0.002)


# 11. Floor Pendant Stand Lamp
def build_lamp_pendant_stand(m):
    p = add_empty('LampPendantStand')
    cyl(p, m['primary'], 'BaseDisc', 0, 0, 0.0, 0.26, 0.05, verts=28)
    cyl(p, m['accent'], 'PoleLower', -0.10, 0, 0.05, 0.025, 1.38)
    cyl(p, m['accent'], 'ArmTop', 0.08, 0, 1.42, 0.020, 0.42, rot=(0, math.pi / 2.6, 0))
    cone(p, m['primary'], 'BellShade', 0.24, 0, 1.24, 0.22, 0.07, 0.22)
    sphere(p, m['liquid'], 'WarmBulb', 0.24, 0, 1.22, 0.075)


# 12. Brass Desk Lamp (Surface)
def build_lamp_desk_brass(m):
    p = add_empty('LampDeskBrass')
    cyl(p, m['primary'], 'Base', 0, 0, 0.0, 0.14, 0.035, verts=24)
    cyl(p, m['accent'], 'Stem', -0.03, 0, 0.035, 0.018, 0.36, rot=(0, -0.15, 0))
    cyl(p, m['accent'], 'Neck', 0.03, 0, 0.38, 0.015, 0.18, rot=(0, 0.75, 0))
    cone(p, m['primary'], 'BankerShade', 0.10, 0, 0.32, 0.13, 0.04, 0.12)
    sphere(p, m['liquid'], 'Bulb', 0.10, 0, 0.30, 0.048)


# 13. Crystal Orb Lamp (Surface)
def build_lamp_crystal_orb(m):
    p = add_empty('LampCrystalOrb')
    cyl(p, m['primary'], 'Pedestal', 0, 0, 0.0, 0.13, 0.08, verts=24)
    torus(p, m['accent'], 'RingCollar', 0, 0, 0.085, 0.105, 0.016)
    sphere(p, m['liquid'], 'GlowOrb', 0, 0, 0.21, 0.135)
    torus(p, m['brass'], 'OrbitBand', 0, 0, 0.21, 0.165, 0.010, rot=(0.55, 0.35, 0))


def apply_ao_bake(mats, res=512, samples=24):
    hidden_mats = {mats['glass'], mats['liquid']}
    solid_mats = {mats['primary'], mats['accent'], mats['brass'], mats['marks']}

    solid_objs = []
    hidden_objs = []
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


V15_BUILDERS = {
    'wall_blackboard.glb': build_wall_blackboard,
    'wall_whiteboard.glb': build_wall_whiteboard,
    'wall_clock_classic.glb': build_wall_clock_classic,
    'wall_clock_modern.glb': build_wall_clock_modern,
    'wall_clock_digital.glb': build_wall_clock_digital,
    'wall_timetable.glb': build_wall_timetable,
    'wall_sconce_lamp.glb': build_wall_sconce_lamp,
    'wall_neon_light.glb': build_wall_neon_light,
    'wall_banner.glb': build_wall_banner,
    'wall_poster_safety.glb': build_wall_poster_safety,
    'lamp_pendant_stand.glb': build_lamp_pendant_stand,
    'lamp_desk_brass.glb': build_lamp_desk_brass,
    'lamp_crystal_orb.glb': build_lamp_crystal_orb,
}


for filename, fn in V15_BUILDERS.items():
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
