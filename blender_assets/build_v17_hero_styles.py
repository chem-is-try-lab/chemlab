"""
Standalone Blender 4.3.2 generator for ChemLab v17.0 imaginative hero styles
for Starter Lab Bench, Apparatus & Chemical Cupboard, and Lab Stool + Cycles AO bake:
  - bench_cyber.glb, bench_alchemy.glb, bench_botanical.glb
  - cupboard_gothic.glb, cupboard_scifi.glb, cupboard_botanical.glb
  - stool_hover.glb, stool_steampunk.glb, stool_mushroom.glb

Run from project root:
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender_assets/build_v17_hero_styles.py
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


def make_mat(name, color, roughness=0.65, metallic=0.0, glow=0.0, alpha=1.0):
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
        'primary': make_mat('mat_primary', (0.72, 0.56, 0.38), roughness=0.55),
        'accent': make_mat('mat_accent', (0.20, 0.54, 0.68), roughness=0.34, metallic=0.45),
        'brass': make_mat('mat_brass', (0.86, 0.68, 0.32), roughness=0.26, metallic=0.82),
        'liquid': make_mat('mat_liquid', (0.22, 0.90, 0.78), roughness=0.20, glow=0.85),
        'glass': make_mat('mat_glass', (0.84, 0.95, 1.0), roughness=0.08, alpha=0.28),
        'marks': make_mat('mat_marks', (0.14, 0.18, 0.24), roughness=0.48),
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


def cyl(parent, mat, name, x, y, z, r, h, verts=20, bevel=0.005, rot=(0, 0, 0), segments=2):
    bpy.ops.mesh.primitive_cylinder_add(
        vertices=verts, radius=r, depth=h, end_fill_type='NGON',
        location=(x, y, z + h / 2.0), rotation=rot
    )
    return finish_mesh(mat, name, parent, bevel=bevel, segments=segments)


def cone(parent, mat, name, x, y, z, r1, r2, h, verts=20, bevel=0.005, rot=(0, 0, 0)):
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


def torus(parent, mat, name, x, y, z, major_r, minor_r, maj=24, min_seg=10, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_torus_add(
        major_radius=major_r, minor_radius=minor_r,
        major_segments=maj, minor_segments=min_seg,
        location=(x, y, z), rotation=rot
    )
    return finish_mesh(mat, name, parent, bevel=0)


# ==================== 1. BENCHES (2x1 footprint, ~1.72 x 0.78 x 0.85) ====================

def build_bench_cyber(mats):
    root = add_empty('BenchCyber')
    # Angled twin cyber pedestals
    for sx, ang in ((-0.68, -0.18), (0.68, 0.18)):
        box(root, mats['primary'], f'BaseFoot_{sx}', sx, 0, 0.0, 0.28, 0.66, 0.06, bevel=0.01)
        box(root, mats['accent'], f'AngledPillar_{sx}', sx * 0.92, 0, 0.05, 0.16, 0.44, 0.74, bevel=0.012, rot=(0, ang, 0))
        box(root, mats['liquid'], f'NeonStrip_{sx}', sx * 0.88, 0.23, 0.14, 0.04, 0.03, 0.54, bevel=0.004, rot=(0, ang, 0))
    # Crossbeam & floating deck
    box(root, mats['marks'], 'CrossBeam', 0, -0.10, 0.36, 1.18, 0.14, 0.10, bevel=0.008)
    box(root, mats['primary'], 'DeckSlab', 0, 0, 0.76, 1.74, 0.78, 0.08, bevel=0.014)
    box(root, mats['liquid'], 'HoloEdge', 0, 0.38, 0.78, 1.66, 0.03, 0.035, bevel=0.004)
    box(root, mats['marks'], 'WorkMat', 0, 0.02, 0.84, 1.24, 0.56, 0.014, bevel=0.004)
    # Floating holo console bar at back
    for px in (-0.42, 0.42):
        cyl(root, mats['accent'], f'HoloPost_{px}', px, -0.30, 0.84, 0.022, 0.22, verts=12, bevel=0.003)
    box(root, mats['glass'], 'HoloMonitor', 0, -0.30, 0.96, 1.04, 0.024, 0.24, bevel=0.006, rot=(-0.18, 0, 0))
    box(root, mats['liquid'], 'HoloDataBar', 0, -0.285, 1.04, 0.86, 0.012, 0.04, bevel=0.002, rot=(-0.18, 0, 0))


def build_bench_alchemy(mats):
    root = add_empty('BenchAlchemy')
    # Heavy forged iron arch legs + copper pipes
    for sx in (-0.68, 0.68):
        box(root, mats['marks'], f'IronBase_{sx}', sx, 0, 0.0, 0.22, 0.66, 0.07, bevel=0.01)
        for sy in (-0.24, 0.24):
            cyl(root, mats['marks'], f'ForgedLeg_{sx}_{sy}', sx, sy, 0.06, 0.045, 0.70, verts=14, bevel=0.005)
        # Side copper manifold + gauge
        cyl(root, mats['accent'], f'CopperPipe_{sx}', sx * 1.12, 0, 0.20, 0.032, 0.52, verts=14, bevel=0.004)
        cyl(root, mats['brass'], f'Gauge_{sx}', sx * 1.14, 0.08, 0.56, 0.065, 0.035, verts=18, bevel=0.004, rot=(0, math.pi / 2, 0))
    # Lower storage grate & riveted timber top
    box(root, mats['primary'], 'LowerShelf', 0, 0, 0.22, 1.24, 0.52, 0.04, bevel=0.008)
    box(root, mats['primary'], 'ForgeTop', 0, 0, 0.76, 1.72, 0.78, 0.09, bevel=0.012)
    box(root, mats['accent'], 'CopperTrim', 0, 0, 0.75, 1.75, 0.81, 0.03, bevel=0.005)
    # Back glowing reagent vial rack
    box(root, mats['brass'], 'VialRack', -0.42, -0.26, 0.85, 0.56, 0.12, 0.04, bevel=0.004)
    for idx, vx in enumerate((-0.60, -0.48, -0.36, -0.24)):
        cyl(root, mats['glass'], f'VialGlass_{idx}', vx, -0.26, 0.87, 0.025, 0.16, verts=12, bevel=0.002)
        cyl(root, mats['liquid'], f'VialLiq_{idx}', vx, -0.26, 0.88, 0.020, 0.09 + (idx % 2) * 0.03, verts=12, bevel=0.002)


def build_bench_botanical(mats):
    root = add_empty('BenchBotanical')
    # Timber trestle A-frames
    for sx in (-0.64, 0.64):
        box(root, mats['primary'], f'TrestleFoot_{sx}', sx, 0, 0.0, 0.12, 0.68, 0.06, bevel=0.008)
        box(root, mats['primary'], f'TrestleArmF_{sx}', sx, 0.12, 0.05, 0.08, 0.08, 0.74, bevel=0.006, rot=(-0.22, 0, 0))
        box(root, mats['primary'], f'TrestleArmB_{sx}', sx, -0.12, 0.05, 0.08, 0.08, 0.74, bevel=0.006, rot=(0.22, 0, 0))
    # Slatted lower shelf + glazed tabletop
    for sy in (-0.16, -0.05, 0.05, 0.16):
        box(root, mats['primary'], f'Slat_{sy}', 0, sy, 0.24, 1.32, 0.07, 0.025, bevel=0.004)
    box(root, mats['primary'], 'TableFrame', 0, 0, 0.76, 1.72, 0.78, 0.07, bevel=0.01)
    box(root, mats['liquid'], 'GlazedInlay', 0, 0, 0.825, 1.46, 0.58, 0.015, bevel=0.004)
    # Side planter boxes with sculpted foliage
    for sx in (-0.82, 0.82):
        box(root, mats['primary'], f'PlanterBox_{sx}', sx, 0, 0.58, 0.16, 0.56, 0.18, bevel=0.008)
        for ly in (-0.16, 0.0, 0.16):
            sphere(root, mats['accent'], f'Herb_{sx}_{ly}', sx, ly, 0.80, 0.08, scale=(0.9, 0.9, 0.65), segs=12, rings=8)


# ==================== 2. CUPBOARDS (2x1 footprint, ~1.65 x 0.68 x 2.05) ====================

def build_cupboard_gothic(mats):
    root = add_empty('CupboardGothic')
    # Plinth & lower gothic paneled doors
    box(root, mats['primary'], 'Plinth', 0, 0, 0.0, 1.66, 0.68, 0.10, bevel=0.01)
    box(root, mats['primary'], 'LowerBody', 0, 0, 0.10, 1.56, 0.62, 0.68, bevel=0.01)
    for sx in (-0.38, 0.38):
        box(root, mats['accent'], f'DoorArch_{sx}', sx, 0.31, 0.18, 0.58, 0.03, 0.50, bevel=0.006)
        cyl(root, mats['brass'], f'Knob_{sx}', sx * 0.28, 0.34, 0.44, 0.022, 0.04, verts=12, bevel=0.003, rot=(math.pi / 2, 0, 0))
    # Upper arched observatory cabinet
    box(root, mats['primary'], 'BackPanel', 0, -0.24, 0.78, 1.52, 0.10, 1.02, bevel=0.008)
    for sx in (-0.70, 0.0, 0.70):
        cyl(root, mats['primary'], f'RibPillar_{sx}', sx, 0.22, 0.78, 0.055, 1.02, verts=16, bevel=0.005)
    for sz in (1.10, 1.44):
        box(root, mats['primary'], f'Shelf_{sz}', 0, 0.0, sz, 1.44, 0.52, 0.04, bevel=0.006)
    # Cathedral pointed crown + glowing crystal alcove
    cone(root, mats['accent'], 'SpireL', -0.58, 0.0, 1.80, 0.14, 0.02, 0.36, verts=8, bevel=0.004)
    cone(root, mats['accent'], 'SpireR', 0.58, 0.0, 1.80, 0.14, 0.02, 0.36, verts=8, bevel=0.004)
    box(root, mats['primary'], 'CrownArch', 0, 0.0, 1.78, 1.62, 0.62, 0.12, bevel=0.012)
    cone(root, mats['liquid'], 'CenterCrystal', 0, 0.06, 1.48, 0.09, 0.01, 0.26, verts=6, bevel=0.002)
    box(root, mats['glass'], 'GlassDoors', 0, 0.26, 0.80, 1.36, 0.02, 0.96, bevel=0.003)


def build_cupboard_scifi(mats):
    root = add_empty('CupboardSciFi')
    # Chamfered tech vault base
    box(root, mats['marks'], 'TechBase', 0, 0, 0.0, 1.68, 0.68, 0.14, bevel=0.015)
    box(root, mats['primary'], 'VaultBody', 0, -0.02, 0.14, 1.36, 0.62, 1.68, bevel=0.016)
    # Twin side bio-stasis glass cylinders with glowing liquid
    for sx in (-0.72, 0.72):
        cyl(root, mats['accent'], f'PodCapB_{sx}', sx, 0.04, 0.14, 0.15, 0.16, verts=20, bevel=0.008)
        cyl(root, mats['glass'], f'PodGlass_{sx}', sx, 0.04, 0.30, 0.12, 1.32, verts=20, bevel=0.004)
        cyl(root, mats['liquid'], f'PodCore_{sx}', sx, 0.04, 0.34, 0.065, 1.24, verts=16, bevel=0.004)
        cyl(root, mats['accent'], f'PodCapT_{sx}', sx, 0.04, 1.62, 0.15, 0.16, verts=20, bevel=0.008)
    # Bulkhead doors & holographic header visor
    for sx in (-0.32, 0.32):
        box(root, mats['accent'], f'Bulkhead_{sx}', sx, 0.30, 0.22, 0.56, 0.04, 0.66, bevel=0.01)
    for sz in (1.02, 1.38):
        box(root, mats['accent'], f'TechShelf_{sz}', 0, 0.02, sz, 1.18, 0.48, 0.04, bevel=0.006)
    box(root, mats['marks'], 'VisorCrown', 0, 0.02, 1.82, 1.64, 0.66, 0.18, bevel=0.016)
    box(root, mats['liquid'], 'VisorGlow', 0, 0.35, 1.86, 1.10, 0.03, 0.06, bevel=0.004)


def build_cupboard_botanical(mats):
    root = add_empty('CupboardBotanical')
    # Treehouse curved-branch hutch
    box(root, mats['primary'], 'BasePlinth', 0, 0, 0.0, 1.60, 0.66, 0.10, bevel=0.012)
    box(root, mats['primary'], 'LowerHutch', 0, 0, 0.10, 1.50, 0.60, 0.66, bevel=0.012)
    for sx in (-0.36, 0.36):
        box(root, mats['accent'], f'WovenPanel_{sx}', sx, 0.30, 0.18, 0.56, 0.03, 0.48, bevel=0.008)
    # Organic curved side trunks
    for sx, ang in ((-0.70, -0.06), (0.70, 0.06)):
        cyl(root, mats['primary'], f'BranchPost_{sx}', sx, 0.0, 0.74, 0.065, 1.08, verts=12, bevel=0.008, rot=(0, ang, 0))
    box(root, mats['primary'], 'BackSlate', 0, -0.24, 0.76, 1.40, 0.08, 1.02, bevel=0.008)
    for sz in (1.10, 1.44):
        box(root, mats['primary'], f'WoodShelf_{sz}', 0, 0.0, sz, 1.36, 0.48, 0.04, bevel=0.006)
    # Canopy roof + hanging leaves + glowing lantern finial
    box(root, mats['primary'], 'CanopyRoof', 0, 0.02, 1.78, 1.70, 0.70, 0.11, bevel=0.018)
    for lx in (-0.64, -0.24, 0.24, 0.64):
        sphere(root, mats['accent'], f'CanopyLeaf_{lx}', lx, 0.34, 1.82, 0.12, scale=(1.2, 0.75, 0.65), segs=12, rings=8)
    cyl(root, mats['liquid'], 'LanternOrb', 0, 0.34, 1.66, 0.055, 0.10, verts=14, bevel=0.006)


# ==================== 3. STOOLS (1x1 footprint, ~0.48 x 0.48 x 0.54) ====================

def build_stool_hover(mats):
    root = add_empty('StoolHover')
    # Metallic hover pad + glowing levitation ring + sculpted saddle seat
    cyl(root, mats['marks'], 'HoverBase', 0, 0, 0.0, 0.24, 0.05, verts=24, bevel=0.008)
    torus(root, mats['liquid'], 'LevitationRing', 0, 0, 0.14, 0.17, 0.024, maj=24, min_seg=10)
    cyl(root, mats['accent'], 'CoreStem', 0, 0, 0.05, 0.055, 0.36, verts=16, bevel=0.005)
    sphere(root, mats['primary'], 'SaddleSeat', 0, 0, 0.44, 0.24, scale=(1.08, 0.92, 0.28), segs=20, rings=12)
    torus(root, mats['liquid'], 'SeatRimGlow', 0, 0, 0.43, 0.22, 0.012, maj=22, min_seg=8)


def build_stool_steampunk(mats):
    root = add_empty('StoolSteampunk')
    # Tripod cast-iron legs + spoked foot ring + brass screw column + tufted cushion
    for i in range(3):
        ang = i * (2 * math.pi / 3)
        lx = math.cos(ang) * 0.16
        ly = math.sin(ang) * 0.16
        cyl(root, mats['marks'], f'IronLeg_{i}', lx, ly, 0.0, 0.026, 0.36, verts=12, bevel=0.004,
            rot=(math.sin(ang) * 0.34, -math.cos(ang) * 0.34, 0))
    torus(root, mats['brass'], 'FootRing', 0, 0, 0.16, 0.18, 0.016, maj=22, min_seg=8)
    cyl(root, mats['brass'], 'ScrewCol', 0, 0, 0.14, 0.036, 0.30, verts=16, bevel=0.004)
    for sz in (0.22, 0.27, 0.32, 0.37):
        torus(root, mats['accent'], f'Thread_{sz}', 0, 0, sz, 0.042, 0.008, maj=16, min_seg=6)
    cyl(root, mats['primary'], 'WoodPan', 0, 0, 0.43, 0.21, 0.04, verts=22, bevel=0.006)
    sphere(root, mats['accent'], 'TuftedCushion', 0, 0, 0.49, 0.20, scale=(1.0, 1.0, 0.26), segs=20, rings=10)
    sphere(root, mats['liquid'], 'CenterRivet', 0, 0, 0.53, 0.022, segs=10, rings=8)


def build_stool_mushroom(mats):
    root = add_empty('StoolMushroom')
    # Whimsical mushroom cap seat + carved stem + mossy brass collar
    cyl(root, mats['primary'], 'StemBase', 0, 0, 0.0, 0.14, 0.08, verts=18, bevel=0.01)
    cone(root, mats['primary'], 'MushroomStem', 0, 0, 0.06, 0.12, 0.085, 0.36, verts=18, bevel=0.01)
    torus(root, mats['brass'], 'CollarRing', 0, 0, 0.38, 0.11, 0.018, maj=18, min_seg=8)
    sphere(root, mats['accent'], 'MushroomCap', 0, 0, 0.44, 0.27, scale=(1.0, 1.0, 0.44), segs=22, rings=12)
    # Glowing spore spots on cap
    for idx, (sx, sy, sz) in enumerate([
        (-0.12, 0.10, 0.51), (0.14, -0.08, 0.51), (0.04, 0.16, 0.49), (-0.08, -0.15, 0.49)
    ]):
        sphere(root, mats['liquid'], f'CapSpot_{idx}', sx, sy, sz, 0.036, scale=(1.0, 1.0, 0.45), segs=10, rings=8)


def apply_ao_bake(mats, res=512, samples=24):
    hidden_objs = []
    solid_objs = []
    for ob in bpy.context.scene.objects:
        if ob.type != 'MESH':
            continue
        mat = ob.active_material
        if mat and mat.name in ('mat_glass', 'mat_liquid'):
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


V17_BUILDERS = {
    'bench_cyber.glb': build_bench_cyber,
    'bench_alchemy.glb': build_bench_alchemy,
    'bench_botanical.glb': build_bench_botanical,
    'cupboard_gothic.glb': build_cupboard_gothic,
    'cupboard_scifi.glb': build_cupboard_scifi,
    'cupboard_botanical.glb': build_cupboard_botanical,
    'stool_hover.glb': build_stool_hover,
    'stool_steampunk.glb': build_stool_steampunk,
    'stool_mushroom.glb': build_stool_mushroom,
}


for filename, fn in V17_BUILDERS.items():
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
