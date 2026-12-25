"""
Studio-Grade Cycles Metal GPU Renderer for STAR CHEMLAB Intro Trailer & Login Loop.
Uses Apple Silicon Metal GPU + Cycles Path Tracing + OpenImageDenoise + Compositor Glare,
and imports the actual high-detail game .glb assets (host.glb x4, bench.glb, beakers.glb,
glass_crystal_set.glb, glass_gold_burette.glb, cupboard.glb, decor_terrarium.glb,
decor_neon_dna.glb, lamp.glb).

Usage:
  # Fast single-frame visual quality check (~4s):
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender_assets/render_intro_trailer.py -- --poster-only

  # Full HD 3.5s trailer + 3.0s seamless loop + poster:
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender_assets/render_intro_trailer.py
"""
import math
import sys
import bpy
from mathutils import Vector, Euler
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODELS_DIR = ROOT / 'assets' / 'models'
VID_DIR = ROOT / 'assets' / 'videos'
PREV_DIR = ROOT / 'assets' / 'previews'
VID_DIR.mkdir(parents=True, exist_ok=True)
PREV_DIR.mkdir(parents=True, exist_ok=True)

POSTER_ONLY = '--poster-only' in sys.argv


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(hex_str, alpha=1.0):
    h = str(hex_str).lstrip('#')
    return (
        srgb_to_linear(int(h[0:2], 16) / 255.0),
        srgb_to_linear(int(h[2:4], 16) / 255.0),
        srgb_to_linear(int(h[4:6], 16) / 255.0),
        alpha,
    )


def set_bsdf(bsdf, names, val):
    if not bsdf:
        return None
    for n in (names if isinstance(names, (list, tuple)) else [names]):
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = val
            return bsdf.inputs[n]
    return None


def make_mat(name, color='#FFFFFF', roughness=0.45, metallic=0.0, emission=None, emission_strength=0.0, transmission=0.0, ior=1.45, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    set_bsdf(bsdf, 'Base Color', hex_rgba(color))
    set_bsdf(bsdf, 'Roughness', roughness)
    set_bsdf(bsdf, 'Metallic', metallic)
    if transmission > 0:
        set_bsdf(bsdf, ['Transmission Weight', 'Transmission'], transmission)
        set_bsdf(bsdf, 'IOR', ior)
    if emission is not None:
        set_bsdf(bsdf, ['Emission Color', 'Emission'], hex_rgba(emission))
        set_bsdf(bsdf, 'Emission Strength', emission_strength)
    if alpha < 1.0:
        set_bsdf(bsdf, 'Alpha', alpha)
    return mat


def smooth_obj(ob):
    if ob.type == 'MESH':
        for poly in ob.data.polygons:
            poly.use_smooth = True


def add_bevel(ob, width=0.015, segs=3):
    bev = ob.modifiers.new('Bevel', 'BEVEL')
    bev.width = width
    bev.segments = segs
    bev.limit_method = 'NONE'
    smooth_obj(ob)


def setup_cycles_metal(scene):
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 20
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.045
    scene.cycles.use_denoising = True
    if hasattr(scene.cycles, 'denoiser'):
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    scene.cycles.max_bounces = 6
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 4
    scene.cycles.transmission_bounces = 6
    scene.cycles.transparent_max_bounces = 6

    used_gpu = False
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'
        prefs.get_devices()
        for dev in prefs.devices:
            if dev.type == 'METAL':
                dev.use = True
                used_gpu = True
        if used_gpu:
            scene.cycles.device = 'GPU'
    except Exception as exc:
        print('Metal GPU fallback to CPU:', exc)
    if not used_gpu:
        scene.cycles.device = 'CPU'
    print('Cycles device:', scene.cycles.device)

    scene.render.fps = 24
    scene.render.resolution_x = 1280
    scene.render.resolution_y = 720
    scene.render.resolution_percentage = 100

    vts = [i.identifier for i in scene.view_settings.bl_rna.properties['view_transform'].enum_items]
    scene.view_settings.view_transform = 'AgX' if 'AgX' in vts else 'Standard'
    try:
        scene.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        pass
    scene.view_settings.exposure = -0.18

    # Subtle Compositor Fog Glow for glowing reagents & stars
    scene.use_nodes = True
    tree = scene.node_tree
    tree.nodes.clear()
    rl = tree.nodes.new('CompositorNodeRLayers')
    glare = tree.nodes.new('CompositorNodeGlare')
    glare.glare_type = 'FOG_GLOW'
    glare.quality = 'HIGH'
    glare.threshold = 1.45
    glare.size = 7
    glare.mix = -0.78
    comp = tree.nodes.new('CompositorNodeComposite')
    tree.links.new(rl.outputs['Image'], glare.inputs['Image'])
    tree.links.new(glare.outputs['Image'], comp.inputs['Image'])


def import_glb_isolated(filename):
    before_objs = set(bpy.data.objects)
    before_mats = set(bpy.data.materials)
    bpy.ops.import_scene.gltf(filepath=str(MODELS_DIR / filename))
    new_objs = [o for o in bpy.data.objects if o not in before_objs]
    new_mats = [m for m in bpy.data.materials if m not in before_mats]
    for o in new_objs:
        if o.animation_data:
            o.animation_data_clear()
        if o.type == 'MESH':
            smooth_obj(o)
    roots = [o for o in new_objs if o.parent is None or o.parent not in new_objs]
    return roots[0] if len(roots) == 1 else roots, new_objs, new_mats


def upgrade_imported_glass_and_liquid(mats, liquid_hex='#10B981', primary_hex=None, accent_hex=None):
    for m in mats:
        if not m.use_nodes:
            continue
        bsdf = m.node_tree.nodes.get('Principled BSDF')
        if not bsdf:
            continue
        n = m.name.lower()
        if 'glass' in n:
            set_bsdf(bsdf, 'Base Color', hex_rgba('#F2FBFF'))
            set_bsdf(bsdf, 'Roughness', 0.03)
            set_bsdf(bsdf, 'Metallic', 0.0)
            set_bsdf(bsdf, ['Transmission Weight', 'Transmission'], 0.94)
            set_bsdf(bsdf, 'IOR', 1.45)
        elif 'liq_sky' in n:
            set_bsdf(bsdf, 'Base Color', hex_rgba('#0EA5E9'))
            set_bsdf(bsdf, ['Emission Color', 'Emission'], hex_rgba('#38BDF8'))
            set_bsdf(bsdf, 'Emission Strength', 1.3)
            set_bsdf(bsdf, 'Roughness', 0.1)
        elif 'liq_coral' in n:
            set_bsdf(bsdf, 'Base Color', hex_rgba('#F43F5E'))
            set_bsdf(bsdf, ['Emission Color', 'Emission'], hex_rgba('#FB7185'))
            set_bsdf(bsdf, 'Emission Strength', 1.3)
            set_bsdf(bsdf, 'Roughness', 0.1)
        elif 'liquid' in n:
            set_bsdf(bsdf, 'Base Color', hex_rgba(liquid_hex))
            set_bsdf(bsdf, ['Emission Color', 'Emission'], hex_rgba(liquid_hex))
            set_bsdf(bsdf, 'Emission Strength', 1.6)
            set_bsdf(bsdf, 'Roughness', 0.1)
        elif 'brass' in n:
            set_bsdf(bsdf, 'Base Color', hex_rgba('#D4A446'))
            set_bsdf(bsdf, 'Metallic', 0.88)
            set_bsdf(bsdf, 'Roughness', 0.24)
        elif primary_hex and 'mat_primary' in n:
            set_bsdf(bsdf, 'Base Color', hex_rgba(primary_hex))
            set_bsdf(bsdf, 'Roughness', 0.50)
        elif accent_hex and 'mat_accent' in n:
            set_bsdf(bsdf, 'Base Color', hex_rgba(accent_hex))
            set_bsdf(bsdf, 'Roughness', 0.45)


def setup_chibi_host(loc, scale_val, hair_style, coat_style, hair_hex, coat_accent_hex, coat_main_hex='#FFFFFF'):
    root, objs, mats = import_glb_isolated('host.glb')
    root.location = loc
    root.scale = (scale_val, scale_val, scale_val)

    by_prefix = {}
    for o in objs:
        # glTF importer deduplicates names with .001 etc.; match prefix cleanly
        base = o.name.split('.')[0]
        by_prefix.setdefault(base, []).append(o)

    def set_branch_visible(node_obj, vis):
        node_obj.hide_render = not vis
        node_obj.hide_viewport = not vis
        for ch in node_obj.children_recursive:
            ch.hide_render = not vis
            ch.hide_viewport = not vis

    for k, list_o in by_prefix.items():
        if k.startswith('HairStyle_'):
            vis = (k == hair_style)
            for o in list_o:
                set_branch_visible(o, vis)
        elif k.startswith('CoatStyle_'):
            vis = (k == coat_style)
            for o in list_o:
                set_branch_visible(o, vis)

    # Customize materials for this character
    for m in mats:
        if not m.use_nodes:
            continue
        bsdf = m.node_tree.nodes.get('Principled BSDF')
        if not bsdf:
            continue
        base_m = m.name.split('.')[0]
        if base_m == 'mat_hair':
            set_bsdf(bsdf, 'Base Color', hex_rgba(hair_hex))
            set_bsdf(bsdf, 'Roughness', 0.48)
        elif base_m in ('mat_tie', 'mat_sweater', 'mat_accent'):
            set_bsdf(bsdf, 'Base Color', hex_rgba(coat_accent_hex))
            set_bsdf(bsdf, 'Roughness', 0.55)
        elif base_m == 'mat_primary':
            set_bsdf(bsdf, 'Base Color', hex_rgba(coat_main_hex))
            set_bsdf(bsdf, 'Roughness', 0.62)
        elif base_m == 'skin':
            set_bsdf(bsdf, 'Base Color', hex_rgba('#FAD2B8'))
            set_bsdf(bsdf, 'Roughness', 0.58)
        elif base_m == 'blush':
            set_bsdf(bsdf, 'Base Color', hex_rgba('#F48FB1'))
            set_bsdf(bsdf, 'Roughness', 0.68)

    arm_l = by_prefix.get('ArmLPivot', [None])[0]
    arm_r = by_prefix.get('ArmRPivot', [None])[0]
    head_r = by_prefix.get('HeadRoot', [None])[0]
    if arm_l:
        arm_l.rotation_mode = 'XYZ'
    if arm_r:
        arm_r.rotation_mode = 'XYZ'
    return {'root': root, 'arm_l': arm_l, 'arm_r': arm_r, 'head': head_r}


def make_star_mesh(name, outer_r=0.09, inner_r=0.042, depth=0.036):
    mesh = bpy.data.meshes.new(name)
    verts = [(0.0, -depth * 0.5, 0.0), (0.0, depth * 0.5, 0.0)]
    faces = []
    for i in range(10):
        ang = math.radians(90 + i * 36)
        r = outer_r if i % 2 == 0 else inner_r
        verts.append((math.cos(ang) * r, -depth * 0.5, math.sin(ang) * r))
        verts.append((math.cos(ang) * r, depth * 0.5, math.sin(ang) * r))
    for i in range(10):
        ni = (i + 1) % 10
        fa, ba = 2 + i * 2, 3 + i * 2
        fb, bb = 2 + ni * 2, 3 + ni * 2
        faces.append((0, fa, fb))
        faces.append((1, bb, ba))
        faces.append((fa, ba, bb, fb))
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    return mesh


def build_symbol_templates():
    m_gold = make_mat('SymGold', '#F59E0B', roughness=0.20, metallic=0.55, emission='#FBBF24', emission_strength=0.9)
    m_mint = make_mat('SymMint', '#10B981', roughness=0.18, emission='#34D399', emission_strength=0.8)
    m_sky = make_mat('SymSky', '#0EA5E9', roughness=0.18, emission='#38BDF8', emission_strength=0.8)
    m_coral = make_mat('SymCoral', '#F43F5E', roughness=0.20, emission='#FB7185', emission_strength=0.75)
    m_violet = make_mat('SymViolet', '#8B5CF6', roughness=0.20, emission='#A78BFA', emission_strength=0.75)
    m_white = make_mat('SymWhite', '#F1F5F9', roughness=0.25)

    templates = []

    # 1. Golden Star
    st_mesh = make_star_mesh('Tpl_Star', 0.068, 0.031, 0.028)
    st_mesh.materials.append(m_gold)
    templates.append(st_mesh)

    # 2. Mini Conical Flask
    bpy.ops.mesh.primitive_cone_add(vertices=20, radius1=0.056, radius2=0.018, depth=0.105, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.data.materials.append(m_mint)
    smooth_obj(ob)
    templates.append(ob.data)
    bpy.data.objects.remove(ob, do_unlink=True)

    # 3. Mini Round Flask
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=0.046, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.data.materials.append(m_sky)
    smooth_obj(ob)
    templates.append(ob.data)
    bpy.data.objects.remove(ob, do_unlink=True)

    # 4. Mini Test Tube
    bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.022, depth=0.115, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.data.materials.append(m_coral)
    smooth_obj(ob)
    templates.append(ob.data)
    bpy.data.objects.remove(ob, do_unlink=True)

    # 5. Mini Atom / Ring
    bpy.ops.mesh.primitive_torus_add(major_radius=0.045, minor_radius=0.012, location=(0, 0, 0))
    ob = bpy.context.active_object
    ob.data.materials.append(m_violet)
    smooth_obj(ob)
    templates.append(ob.data)
    bpy.data.objects.remove(ob, do_unlink=True)

    return templates, m_coral, m_white, m_gold


def sample_logo_points(logo_loc, count=90):
    pts = []
    for text_str, size, z_off in (('STAR', 0.25, 0.145), ('CHEMLAB', 0.24, -0.105)):
        bpy.ops.object.text_add(location=(logo_loc[0], logo_loc[1], logo_loc[2] + z_off), rotation=(math.radians(90), 0, 0))
        tobj = bpy.context.active_object
        tobj.data.body = text_str
        tobj.data.size = size
        tobj.data.align_x = 'CENTER'
        tobj.data.align_y = 'CENTER'
        bpy.context.view_layer.objects.active = tobj
        bpy.ops.object.convert(target='MESH')
        m = tobj.data
        mw = tobj.matrix_world
        step = max(1, len(m.vertices) // (count // 2))
        for i in range(0, len(m.vertices), step):
            v = mw @ m.vertices[i].co
            pts.append((v.x, v.y - 0.03, v.z))
        bpy.data.objects.remove(tobj, do_unlink=True)
        bpy.data.meshes.remove(m)
    # Trim or pad to exact count
    while len(pts) < count:
        pts.append(pts[len(pts) % max(1, len(pts))])
    return pts[:count]


def build_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    setup_cycles_metal(scene)

    world = bpy.data.worlds.new('CozyWorld')
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs['Color'].default_value = hex_rgba('#B5E0FF')
        bg.inputs['Strength'].default_value = 0.72

    # ── 1. Cozy Sunlit Lab Environment (Warm Oak + Mint Wainscoting) ─────────
    m_floor = make_mat('OakFloor', '#B57B48', roughness=0.52)
    m_plaster = make_mat('WallPlaster', '#E6F2EC', roughness=0.88)
    m_wainscot = make_mat('WallWainscot', '#94C9B8', roughness=0.72)
    m_trim = make_mat('OakTrim', '#9E6637', roughness=0.48)
    m_window = make_mat('SunWin', '#FFE9C2', roughness=0.2, emission='#FFE8BE', emission_strength=1.4)

    bpy.ops.mesh.primitive_plane_add(size=14.0, location=(0, 0, 0))
    fl = bpy.context.active_object
    fl.data.materials.append(m_floor)

    bpy.ops.mesh.primitive_plane_add(size=14.0, location=(0, 2.25, 2.4), rotation=(math.radians(90), 0, 0))
    wall = bpy.context.active_object
    wall.data.materials.append(m_plaster)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 2.22, 0.45))
    wain = bpy.context.active_object
    wain.scale = (14.0, 0.05, 0.90)
    bpy.ops.object.transform_apply(scale=True)
    wain.data.materials.append(m_wainscot)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 2.19, 0.91))
    dado = bpy.context.active_object
    dado.scale = (14.0, 0.07, 0.055)
    bpy.ops.object.transform_apply(scale=True)
    dado.data.materials.append(m_trim)
    add_bevel(dado, 0.008, 2)

    # Soft sunlit window glow on left wall
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(-2.35, 2.20, 1.55), rotation=(math.radians(90), 0, 0))
    win = bpy.context.active_object
    win.scale = (1.35, 1.45, 1.0)
    win.data.materials.append(m_window)

    # ── 2. Real Game Background Props ────────────────────────────────────────
    cup_r, _, cup_mats = import_glb_isolated('cupboard.glb')
    cup_r.location = (-1.65, 1.65, 0.0)
    cup_r.rotation_euler = (0, 0, math.radians(16))
    upgrade_imported_glass_and_liquid(cup_mats, '#10B981', '#A66E3E', '#2A8F74')

    dna_r, _, dna_mats = import_glb_isolated('decor_neon_dna.glb')
    dna_r.location = (1.65, 1.68, 0.0)
    dna_r.rotation_euler = (0, 0, math.radians(-18))
    upgrade_imported_glass_and_liquid(dna_mats, '#38BDF8', '#334155', '#2DD4BF')

    ter_r, _, ter_mats = import_glb_isolated('decor_terrarium.glb')
    ter_r.location = (1.28, 1.22, 0.0)
    upgrade_imported_glass_and_liquid(ter_mats, '#34D399', '#A87344', '#6EE7B7')

    # ── 3. Center Lab Bench & Crystal Glassware ──────────────────────────────
    bench_r, _, bench_mats = import_glb_isolated('bench.glb')
    bench_r.location = (0.0, -0.24, 0.0)
    bench_r.scale = (0.76, 0.76, 0.76)
    upgrade_imported_glass_and_liquid(bench_mats, '#10B981', '#AE7342', '#267F68')

    # Bench top is ~0.60 at scale 0.76
    crystal_r, _, crystal_mats = import_glb_isolated('glass_crystal_set.glb')
    crystal_r.location = (0.0, -0.22, 0.595)
    crystal_r.scale = (0.70, 0.70, 0.70)
    upgrade_imported_glass_and_liquid(crystal_mats, '#10B981', '#2B3A42', '#14B8A6')

    beaker_r, _, beaker_mats = import_glb_isolated('beakers.glb')
    beaker_r.location = (-0.38, -0.25, 0.595)
    beaker_r.scale = (0.46, 0.46, 0.46)
    upgrade_imported_glass_and_liquid(beaker_mats, '#F59E0B', '#9E6637', '#FBBF24')

    bur_r, _, bur_mats = import_glb_isolated('glass_gold_burette.glb')
    bur_r.location = (0.38, -0.25, 0.595)
    bur_r.scale = (0.52, 0.52, 0.52)
    upgrade_imported_glass_and_liquid(bur_mats, '#0EA5E9', '#D4A446', '#38BDF8')

    # Glowing bubbles rising from center crystal conical flask
    m_bubble = make_mat('BubbleGlow', '#A7F3D0', roughness=0.08, emission='#34D399', emission_strength=1.7, alpha=0.88)
    bubbles = []
    for i in range(12):
        ang = i * 2.399
        bx = math.cos(ang) * (0.025 + (i % 3) * 0.022)
        by = -0.22 + math.sin(ang) * (0.025 + (i % 3) * 0.022)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.014 + (i % 2) * 0.005, location=(bx, by, 0.70))
        bub = bpy.context.active_object
        bub.data.materials.append(m_bubble)
        smooth_obj(bub)
        bubbles.append((bub, bx, by, i / 12.0))

    # ── 4. 4 Real Game Chibi Characters (host.glb) ───────────────────────────
    protag = setup_chibi_host((0.02, 0.28, 0.0), 0.98, 'HairStyle_wavy', 'CoatStyle_ribbon', '#5A3620', '#10B981')
    cheer1 = setup_chibi_host((-0.96, 0.68, 0.0), 0.92, 'HairStyle_pigtails', 'CoatStyle_cardigan', '#6E3A24', '#F43F5E')
    cheer2 = setup_chibi_host((-0.52, 0.90, 0.0), 0.92, 'HairStyle_ponytail', 'CoatStyle_blazer', '#1E293B', '#0EA5E9')
    cheer3 = setup_chibi_host((0.76, 0.72, 0.0), 0.92, 'HairStyle_bun', 'CoatStyle_classic', '#C47B2B', '#8B5CF6')

    # Slight inward turn for side classmates
    cheer1['root'].rotation_euler = (0, 0, math.radians(-16))
    cheer2['root'].rotation_euler = (0, 0, math.radians(-8))
    cheer3['root'].rotation_euler = (0, 0, math.radians(16))

    # ── 5. Glossy Multi-Layer 3D "STAR CHEMLAB" Logo ─────────────────────────
    logo_loc = (0.0, 0.12, 1.54)
    logo_grp = bpy.data.objects.new('StarChemLabLogo', None)
    bpy.context.collection.objects.link(logo_grp)
    logo_grp.location = logo_loc

    m_logo_star = make_mat('LogoStar', '#F59E0B', roughness=0.16, metallic=0.45, emission='#FBBF24', emission_strength=0.45)
    m_logo_chem = make_mat('LogoChem', '#0D9488', roughness=0.16, metallic=0.25, emission='#14B8A6', emission_strength=0.35)
    m_logo_rim = make_mat('LogoRim', '#0F2E2A', roughness=0.35, metallic=0.2)
    m_star_gold = make_mat('LogoStarDeco', '#FBBF24', roughness=0.15, metallic=0.65, emission='#FDE047', emission_strength=1.2)

    def add_layered_3d_text(tname, text_str, size, z_off, mat_front):
        # Front glossy layer
        bpy.ops.object.text_add(location=(0, 0, z_off), rotation=(math.radians(90), 0, 0))
        tf = bpy.context.active_object
        tf.name = tname
        tf.data.body = text_str
        tf.data.size = size
        tf.data.align_x = 'CENTER'
        tf.data.align_y = 'CENTER'
        tf.data.extrude = 0.036
        tf.data.bevel_depth = 0.011
        tf.data.bevel_resolution = 2
        tf.parent = logo_grp
        tf.data.materials.append(mat_front)

        # Deep navy-teal outline/drop extrusion slightly behind for crisp contrast
        bpy.ops.object.text_add(location=(0, 0.028, z_off - 0.008), rotation=(math.radians(90), 0, 0))
        tb = bpy.context.active_object
        tb.name = tname + '_Rim'
        tb.data.body = text_str
        tb.data.size = size
        tb.data.align_x = 'CENTER'
        tb.data.align_y = 'CENTER'
        tb.data.extrude = 0.044
        tb.data.bevel_depth = 0.022
        tb.data.bevel_resolution = 2
        tb.parent = logo_grp
        tb.data.materials.append(m_logo_rim)

    add_layered_3d_text('TextSTAR', 'STAR', 0.25, 0.145, m_logo_star)
    add_layered_3d_text('TextCHEMLAB', 'CHEMLAB', 0.24, -0.105, m_logo_chem)

    st_mesh = make_star_mesh('LogoDecoStarMesh', 0.088, 0.040, 0.036)
    st_mesh.materials.append(m_star_gold)
    for sx in (-0.54, 0.54):
        so = bpy.data.objects.new(f'LogoStar_{sx}', st_mesh)
        bpy.context.collection.objects.link(so)
        so.parent = logo_grp
        so.location = (sx, -0.01, 0.145)

    # ── 6. 90 Swarming Q-Version Chem Symbols & Apparatus ────────────────────
    target_pts = sample_logo_points(logo_loc, count=90)
    templates, _, _, _ = build_symbol_templates()
    swarm_objs = []
    for i in range(90):
        tpl = templates[i % len(templates)]
        ob = bpy.data.objects.new(f'SwarmSym_{i}', tpl)
        bpy.context.collection.objects.link(ob)

        ang = (i / 90.0) * math.tau * 3.0
        rad = 2.8 + (i % 5) * 0.45
        sx = math.cos(ang) * rad
        sy = -0.6 + ((i * 7) % 11) * 0.14
        sz = 0.35 + ((i * 5) % 13) * 0.18
        tx, ty, tz = target_pts[i]

        # 20 hero symbols stay orbiting around the upper logo (never blocking faces!)
        is_hero = (i % 4 == 0 and len([1 for j in range(i) if j % 4 == 0]) < 20)
        h_ang = (i / 90.0) * math.tau
        ox = math.cos(h_ang) * 1.15
        if abs(ox) < 0.78:
            ox = 0.92 if ox >= 0 else -0.92
        oy = 0.05 + (i % 3) * 0.16
        oz = 1.24 + ((math.sin(h_ang) + 1.0) * 0.5) * 0.62

        swarm_objs.append((ob, (sx, sy, sz), (tx, ty, tz), (ox, oy, oz), is_hero, i * 0.43))

    # ── 7. 3-Point Studio Cycles Lighting ────────────────────────────────────
    def add_area(lname, loc, target, energy, size, color):
        ld = bpy.data.lights.new(lname, 'AREA')
        ld.energy = energy
        ld.size = size
        ld.color = hex_rgba(color)[:3]
        ob = bpy.data.objects.new(lname, ld)
        bpy.context.collection.objects.link(ob)
        ob.location = loc
        ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        return ob

    add_area('KeyWarm', (-2.8, -2.6, 3.3), (0, 0.2, 0.8), 260, 2.8, '#FFE9C4')
    add_area('FillCool', (2.8, -2.4, 2.4), (0, 0.2, 0.8), 115, 3.4, '#C2E2FF')
    add_area('RimGold', (0.0, 2.6, 2.7), (0, 0.2, 0.8), 140, 2.6, '#FDE68A')

    flask_pt = bpy.data.lights.new('FlaskGlowLight', 'POINT')
    flask_pt.energy = 3.2
    flask_pt.color = hex_rgba('#34D399')[:3]
    flask_pt_ob = bpy.data.objects.new('FlaskGlowLight', flask_pt)
    bpy.context.collection.objects.link(flask_pt_ob)
    flask_pt_ob.location = (0.0, -0.22, 0.72)

    # ── 8. Camera + Depth of Field ───────────────────────────────────────────
    cam_target = bpy.data.objects.new('CamTarget', None)
    bpy.context.collection.objects.link(cam_target)
    cam_target.location = (0.0, 0.10, 0.92)

    cam_data = bpy.data.cameras.new('HeroCam')
    cam_data.lens = 36
    cam_data.dof.use_dof = True
    cam_data.dof.focus_object = protag['root']
    cam_data.dof.aperture_fstop = 3.5
    cam = bpy.data.objects.new('HeroCam', cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    trk = cam.constraints.new('TRACK_TO')
    trk.target = cam_target
    trk.track_axis = 'TRACK_NEGATIVE_Z'
    trk.up_axis = 'UP_Y'

    return {
        'scene': scene,
        'cam': cam,
        'logo': logo_grp,
        'protag': protag,
        'cheers': [cheer1, cheer2, cheer3],
        'bubbles': bubbles,
        'swarm': swarm_objs,
        'flask_pt': flask_pt,
    }


def configure_mp4(scene, out_path, frame_end):
    scene.frame_start = 1
    scene.frame_end = frame_end
    scene.render.image_settings.file_format = 'FFMPEG'
    scene.render.ffmpeg.format = 'MPEG4'
    scene.render.ffmpeg.codec = 'H264'
    scene.render.ffmpeg.constant_rate_factor = 'MEDIUM'
    scene.render.ffmpeg.ffmpeg_preset = 'GOOD'
    scene.render.ffmpeg.audio_codec = 'NONE'
    scene.render.filepath = str(out_path)


def clear_anim_channels(ctx):
    for ob in bpy.data.objects:
        if ob.animation_data:
            ob.animation_data_clear()
    if ctx['flask_pt'].animation_data:
        ctx['flask_pt'].animation_data_clear()


def ease_out_back(t):
    c1 = 1.70158
    c3 = c1 + 1.0
    return 1.0 + c3 * ((t - 1.0) ** 3) + c1 * ((t - 1.0) ** 2)


def apply_hero_pose(ctx, ang=0.0):
    ctx['cam'].location = (
        math.sin(ang) * 0.12,
        -3.55 + math.cos(ang) * 0.06,
        1.14 + math.sin(ang * 2.0) * 0.025,
    )
    ctx['logo'].scale = (1.0, 1.0, 1.0)
    ctx['logo'].location = (0.0, 0.12, 1.54 + math.sin(ang) * 0.03)

    protag = ctx['protag']
    protag['root'].location = (0.0, 0.30, abs(math.sin(ang * 2.0)) * 0.04)
    if protag['arm_r']:
        protag['arm_r'].rotation_euler = (math.radians(-42), math.radians(-110 + math.sin(ang * 2.0) * 24), 0)
    if protag['arm_l']:
        protag['arm_l'].rotation_euler = (math.radians(-35), math.radians(55 + math.cos(ang * 2.0) * 14), 0)

    for idx, ch in enumerate(ctx['cheers']):
        ph = idx * 2.1
        jump = max(0.0, math.sin(ang * 2.0 + ph)) * 0.10
        ch['root'].location = (ch['root'].location[0], ch['root'].location[1], jump)
        wave = math.sin(ang * 2.0 + ph) * 22
        if ch['arm_l']:
            ch['arm_l'].rotation_euler = (math.radians(-28), math.radians(135 + wave), 0)
        if ch['arm_r']:
            ch['arm_r'].rotation_euler = (math.radians(-28), math.radians(-135 - wave), 0)

    for ob, _, _, orbit_p, is_hero, phase in ctx['swarm']:
        if is_hero:
            ob.scale = (1.1, 1.1, 1.1)
            ob.location = (orbit_p[0], orbit_p[1], orbit_p[2] + math.sin(ang + phase) * 0.06)
            ob.rotation_euler = (0.15 * math.sin(ang + phase), ang + phase, 0.0)
        else:
            ob.scale = (0.001, 0.001, 0.001)
            ob.location = (0, 0, -5)


def render_all():
    ctx = build_scene()
    scene = ctx['scene']

    if POSTER_ONLY:
        apply_hero_pose(ctx, ang=0.35)
        scene.render.image_settings.file_format = 'PNG'
        scene.render.filepath = str(PREV_DIR / 'intro_poster.png')
        bpy.ops.render.render(write_still=True)
        print('Rendered poster-only intro_poster.png')
        return

    # ── 1. 3.5s Intro Trailer (84 frames @ 24fps) ─────────────────────────────
    configure_mp4(scene, VID_DIR / 'intro_trailer.mp4', 84)
    cam = ctx['cam']
    logo = ctx['logo']
    protag = ctx['protag']
    cheers = ctx['cheers']
    bubbles = ctx['bubbles']
    swarm = ctx['swarm']

    for f in range(1, 85, 2):
        # Camera pull-back from logo assembly to full hero stage
        if f <= 42:
            u = (f - 1) / 41.0
            cam.location = (0.0, -2.55 - 0.35 * u, 1.44 - 0.10 * u)
        else:
            u = (f - 42) / 42.0
            us = u * u * (3 - 2 * u)
            cam.location = (0.0, -2.90 - 0.65 * us, 1.34 - 0.20 * us)
        cam.keyframe_insert('location', frame=f)

        # Logo pops in f32..f50 as swarm converges on letter positions
        if f < 32:
            sc = 0.001
        elif f <= 50:
            sc = max(0.001, ease_out_back((f - 32) / 18.0))
        else:
            sc = 1.0 + math.sin((f - 50) / 34.0 * math.tau) * 0.02
        logo.scale = (sc, sc, sc)
        logo.location = (0.0, 0.12, 1.54 + math.sin(f * 0.10) * 0.02)
        logo.keyframe_insert('scale', frame=f)
        logo.keyframe_insert('location', frame=f)

        # 90 Symbols swarm into exact STAR CHEMLAB letter points (f1..f38), then 20 orbit & 70 burst/fade
        for ob, start_p, target_p, orbit_p, is_hero, phase in swarm:
            if f <= 38:
                u = (f - 1) / 37.0
                su = 1.0 - (1.0 - u) ** 3
                ob.location = (
                    start_p[0] + (target_p[0] - start_p[0]) * su,
                    start_p[1] + (target_p[1] - start_p[1]) * su,
                    start_p[2] + (target_p[2] - start_p[2]) * su + math.sin(u * math.pi) * 0.22,
                )
                ob.scale = (0.85, 0.85, 0.85)
                ob.rotation_euler = (u * math.tau, phase, u * math.pi)
            elif f <= 54:
                u = (f - 38) / 16.0
                if is_hero:
                    ob.location = (
                        target_p[0] + (orbit_p[0] - target_p[0]) * u,
                        target_p[1] + (orbit_p[1] - target_p[1]) * u,
                        target_p[2] + (orbit_p[2] - target_p[2]) * u,
                    )
                    sc_s = 0.85 + 0.25 * u
                    ob.scale = (sc_s, sc_s, sc_s)
                else:
                    sc_s = max(0.001, 0.85 * (1.0 - u))
                    ob.scale = (sc_s, sc_s, sc_s)
                    ob.location = (target_p[0], target_p[1], target_p[2] + u * 0.15)
                ob.rotation_euler = (0.2 * u, phase + u * 2.0, 0.0)
            else:
                if is_hero:
                    tb = (f - 54) / 30.0 * math.tau
                    ob.scale = (1.1, 1.1, 1.1)
                    ob.location = (orbit_p[0], orbit_p[1], orbit_p[2] + math.sin(tb + phase) * 0.06)
                    ob.rotation_euler = (0.15 * math.sin(tb + phase), tb + phase, 0.0)
                else:
                    ob.scale = (0.001, 0.001, 0.001)
                    ob.location = (0, 0, -5)
            ob.keyframe_insert('location', frame=f)
            ob.keyframe_insert('scale', frame=f)
            ob.keyframe_insert('rotation_euler', frame=f)

        # Characters bounce & cheer
        ta = f * 0.22
        protag['root'].location = (0.0, 0.30, abs(math.sin(ta)) * 0.04)
        protag['root'].keyframe_insert('location', frame=f)
        if protag['arm_r']:
            protag['arm_r'].rotation_euler = (math.radians(-42), math.radians(-110 + math.sin(ta * 1.4) * 24), 0)
            protag['arm_r'].keyframe_insert('rotation_euler', frame=f)
        if protag['arm_l']:
            protag['arm_l'].rotation_euler = (math.radians(-35), math.radians(55 + math.cos(ta) * 14), 0)
            protag['arm_l'].keyframe_insert('rotation_euler', frame=f)

        for idx, ch in enumerate(cheers):
            ph = idx * 1.3
            jump = max(0.0, math.sin(ta + ph)) * 0.10
            ch['root'].location = (ch['root'].location[0], ch['root'].location[1], jump)
            ch['root'].keyframe_insert('location', frame=f)
            wave = math.sin(ta * 1.4 + ph) * 22
            if ch['arm_l']:
                ch['arm_l'].rotation_euler = (math.radians(-28), math.radians(135 + wave), 0)
                ch['arm_l'].keyframe_insert('rotation_euler', frame=f)
            if ch['arm_r']:
                ch['arm_r'].rotation_euler = (math.radians(-28), math.radians(-135 - wave), 0)
                ch['arm_r'].keyframe_insert('rotation_euler', frame=f)

        tb = (f - 1) / 83.0
        for bub, bx, by, phase in bubbles:
            p = (phase + tb * 2.2) % 1.0
            bub.location = (bx, by, 0.68 + p * 0.22)
            bub.keyframe_insert('location', frame=f)

    bpy.ops.render.render(animation=True)
    print('Rendered Cycles HD intro_trailer.mp4')

    # ── 2. 3.0s Seamless Cheering Loop (72 frames @ 24fps) ────────────────────
    clear_anim_channels(ctx)
    configure_mp4(scene, VID_DIR / 'login_loop.mp4', 72)

    for f in range(1, 74, 3):
        t = (f - 1) / 72.0
        ang = t * math.tau
        apply_hero_pose(ctx, ang=ang)
        cam.keyframe_insert('location', frame=f)
        logo.keyframe_insert('location', frame=f)
        logo.keyframe_insert('scale', frame=f)
        protag['root'].keyframe_insert('location', frame=f)
        if protag['arm_r']:
            protag['arm_r'].keyframe_insert('rotation_euler', frame=f)
        if protag['arm_l']:
            protag['arm_l'].keyframe_insert('rotation_euler', frame=f)
        for ch in cheers:
            ch['root'].keyframe_insert('location', frame=f)
            if ch['arm_l']:
                ch['arm_l'].keyframe_insert('rotation_euler', frame=f)
            if ch['arm_r']:
                ch['arm_r'].keyframe_insert('rotation_euler', frame=f)
        for ob, _, _, _, _, _ in swarm:
            ob.keyframe_insert('location', frame=f)
            ob.keyframe_insert('scale', frame=f)
            ob.keyframe_insert('rotation_euler', frame=f)
        for bub, bx, by, phase in bubbles:
            p = (phase + t * 2.0) % 1.0
            bub.location = (bx, by, 0.68 + p * 0.22)
            bub.keyframe_insert('location', frame=f)

    bpy.ops.render.render(animation=True)
    print('Rendered Cycles HD login_loop.mp4')

    # ── 3. Crisp 1280x720 Poster PNG ──────────────────────────────────────────
    scene.frame_set(1)
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(PREV_DIR / 'intro_poster.png')
    bpy.ops.render.render(write_still=True)
    print('Rendered Cycles HD intro_poster.png')


if __name__ == '__main__':
    render_all()
