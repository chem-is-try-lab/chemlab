"""
Razor-Sharp 1080p Full HD 2-Shot Cinematic Cycles Metal GPU Renderer for STAR CHEMLAB.
ZERO depth-of-field blur, ZERO foggy glare haze, crisp sunlit shadows, and real game .glb assets.

Usage:
  # Render both 1080p hero stills first for visual inspection (~15s on M4 Metal GPU):
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender_assets/render_star_cinema.py -- --stills-only

  # Render full 4.5s 2-shot trailer + 3.0s cheering loop (1080p @ 24fps):
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender_assets/render_star_cinema.py
"""
import math
import sys
import bpy
from mathutils import Vector
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODELS_DIR = ROOT / 'assets' / 'models'
VID_DIR = ROOT / 'assets' / 'videos'
PREV_DIR = ROOT / 'assets' / 'previews'
VID_DIR.mkdir(parents=True, exist_ok=True)
PREV_DIR.mkdir(parents=True, exist_ok=True)

STILLS_ONLY = '--stills-only' in sys.argv
SHOT1_X = 25.0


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


def make_mat(name, color='#FFFFFF', roughness=0.42, metallic=0.0, emission=None, emission_strength=0.0, transmission=0.0, ior=1.45, alpha=1.0):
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


def make_sky_gradient_mat(name='ObsidianTealGrad'):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    emis = nt.nodes.new('ShaderNodeEmission')
    emis.inputs['Strength'].default_value = 1.0
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = hex_rgba('#050B0E')
    e1 = ramp.color_ramp.elements.new(0.48)
    e1.color = hex_rgba('#0D2028')
    ramp.color_ramp.elements[-1].position = 1.0
    ramp.color_ramp.elements[-1].color = hex_rgba('#13313B')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    tex = nt.nodes.new('ShaderNodeTexCoord')
    nt.links.new(tex.outputs['Generated'], sep.inputs['Vector'])
    nt.links.new(sep.outputs['Z'], ramp.inputs['Fac'])
    nt.links.new(ramp.outputs['Color'], emis.inputs['Color'])
    nt.links.new(emis.outputs['Emission'], out.inputs['Surface'])
    return mat


def make_oak_plank_mat(name='SatinWalnutPlanks'):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    set_bsdf(bsdf, 'Roughness', 0.36)
    tex = nt.nodes.new('ShaderNodeTexCoord')
    mapping = nt.nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (1.6, 4.2, 1.0)
    brick = nt.nodes.new('ShaderNodeTexBrick')
    brick.offset = 0.5
    brick.inputs['Color1'].default_value = hex_rgba('#9A683E')
    brick.inputs['Color2'].default_value = hex_rgba('#885932')
    brick.inputs['Mortar'].default_value = hex_rgba('#5C3A1E')
    brick.inputs['Scale'].default_value = 2.6
    brick.inputs['Mortar Size'].default_value = 0.010
    brick.inputs['Mortar Smooth'].default_value = 0.2
    brick.inputs['Row Height'].default_value = 0.24
    brick.inputs['Brick Width'].default_value = 1.15
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.05
    nt.links.new(tex.outputs['Object'], mapping.inputs['Vector'])
    nt.links.new(mapping.outputs['Vector'], brick.inputs['Vector'])
    nt.links.new(brick.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(brick.outputs['Fac'], bump.inputs['Height'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    return mat


def smooth_obj(ob):
    if ob.type == 'MESH':
        for poly in ob.data.polygons:
            poly.use_smooth = True


def add_bevel(ob, width=0.014, segs=3):
    bev = ob.modifiers.new('Bevel', 'BEVEL')
    bev.width = width
    bev.segments = segs
    bev.limit_method = 'NONE'
    smooth_obj(ob)


def setup_cycles_metal(scene):
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 44 if STILLS_ONLY else 28
    scene.cycles.use_adaptive_sampling = True
    scene.cycles.adaptive_threshold = 0.025 if STILLS_ONLY else 0.035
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
        print('Metal GPU fallback:', exc)
    if not used_gpu:
        scene.cycles.device = 'CPU'
    print('Cycles device:', scene.cycles.device)

    scene.render.fps = 24
    scene.render.resolution_x = 1920
    scene.render.resolution_y = 1080
    scene.render.resolution_percentage = 100
    scene.use_nodes = False  # ZERO fog/glow haze for razor-sharp output

    vts = [i.identifier for i in scene.view_settings.bl_rna.properties['view_transform'].enum_items]
    scene.view_settings.view_transform = 'AgX' if 'AgX' in vts else 'Standard'
    try:
        scene.view_settings.look = 'AgX - Medium High Contrast'
    except Exception:
        pass
    scene.view_settings.exposure = -0.10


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


def upgrade_glass_and_liquid(mats, liquid_hex='#10B981', primary_hex=None, accent_hex=None):
    for m in mats:
        if not m.use_nodes:
            continue
        bsdf = m.node_tree.nodes.get('Principled BSDF')
        if not bsdf:
            continue
        n = m.name.lower()
        if 'glass' in n:
            set_bsdf(bsdf, 'Base Color', hex_rgba('#F6FCFF'))
            set_bsdf(bsdf, 'Roughness', 0.015)
            set_bsdf(bsdf, 'Metallic', 0.0)
            set_bsdf(bsdf, ['Transmission Weight', 'Transmission'], 0.97)
            set_bsdf(bsdf, 'IOR', 1.48)
        elif 'liq_sky' in n:
            set_bsdf(bsdf, 'Base Color', hex_rgba('#0EA5E9'))
            set_bsdf(bsdf, ['Emission Color', 'Emission'], hex_rgba('#38BDF8'))
            set_bsdf(bsdf, 'Emission Strength', 0.85)
            set_bsdf(bsdf, 'Roughness', 0.08)
        elif 'liq_coral' in n:
            set_bsdf(bsdf, 'Base Color', hex_rgba('#F43F5E'))
            set_bsdf(bsdf, ['Emission Color', 'Emission'], hex_rgba('#FB7185'))
            set_bsdf(bsdf, 'Emission Strength', 0.85)
            set_bsdf(bsdf, 'Roughness', 0.08)
        elif 'liquid' in n:
            set_bsdf(bsdf, 'Base Color', hex_rgba(liquid_hex))
            set_bsdf(bsdf, ['Emission Color', 'Emission'], hex_rgba(liquid_hex))
            set_bsdf(bsdf, 'Emission Strength', 1.05)
            set_bsdf(bsdf, 'Roughness', 0.08)
        elif 'brass' in n:
            set_bsdf(bsdf, 'Base Color', hex_rgba('#D4A446'))
            set_bsdf(bsdf, 'Metallic', 0.88)
            set_bsdf(bsdf, 'Roughness', 0.22)
        elif primary_hex and 'mat_primary' in n:
            set_bsdf(bsdf, 'Base Color', hex_rgba(primary_hex))
            set_bsdf(bsdf, 'Roughness', 0.48)
        elif accent_hex and 'mat_accent' in n:
            set_bsdf(bsdf, 'Base Color', hex_rgba(accent_hex))
            set_bsdf(bsdf, 'Roughness', 0.42)


def add_happy_smile(head_root, smile_mat):
    # HeadRoot in glTF-imported host.glb uses +Z = forward, +Y = up (because root has +90 X rot)
    bpy.ops.curve.primitive_bezier_curve_add(location=(0, -0.054, 0.190), rotation=(math.radians(-90), 0, 0))
    c_ob = bpy.context.active_object
    c_ob.name = 'HappySmile'
    c_ob.data.dimensions = '3D'
    c_ob.data.bevel_depth = 0.0085
    c_ob.data.bevel_resolution = 3
    pts = c_ob.data.splines[0].bezier_points
    pts[0].co = Vector((-0.038, 0.008, 0.015))
    pts[0].handle_left_type = 'FREE'
    pts[0].handle_right_type = 'FREE'
    pts[0].handle_left = Vector((-0.050, 0.010, 0.024))
    pts[0].handle_right = Vector((-0.016, -0.008, -0.014))

    pts[1].co = Vector((0.038, 0.008, 0.015))
    pts[1].handle_left_type = 'FREE'
    pts[1].handle_right_type = 'FREE'
    pts[1].handle_left = Vector((0.016, -0.008, -0.014))
    pts[1].handle_right = Vector((0.050, 0.010, 0.024))

    c_ob.parent = head_root
    c_ob.data.materials.append(smile_mat)
    return c_ob


def setup_chibi_host(loc, scale_val, hair_style, coat_style, hair_hex, coat_accent_hex, smile_mat, coat_main_hex='#FFFFFF'):
    root, objs, mats = import_glb_isolated('host.glb')
    root.location = loc
    root.scale = (scale_val, scale_val, scale_val)

    by_prefix = {}
    for o in objs:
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
            for o in list_o:
                set_branch_visible(o, k == hair_style)
        elif k.startswith('CoatStyle_'):
            for o in list_o:
                set_branch_visible(o, k == coat_style)

    for m in mats:
        if not m.use_nodes:
            continue
        bsdf = m.node_tree.nodes.get('Principled BSDF')
        if not bsdf:
            continue
        base_m = m.name.split('.')[0]
        if base_m == 'mat_hair':
            set_bsdf(bsdf, 'Base Color', hex_rgba(hair_hex))
            set_bsdf(bsdf, 'Roughness', 0.45)
        elif base_m in ('mat_tie', 'mat_sweater', 'mat_accent'):
            set_bsdf(bsdf, 'Base Color', hex_rgba(coat_accent_hex))
            set_bsdf(bsdf, 'Roughness', 0.52)
        elif base_m == 'mat_primary':
            set_bsdf(bsdf, 'Base Color', hex_rgba(coat_main_hex))
            set_bsdf(bsdf, 'Roughness', 0.60)
        elif base_m == 'skin':
            set_bsdf(bsdf, 'Base Color', hex_rgba('#FAD0B6'))
            set_bsdf(bsdf, 'Roughness', 0.55)
        elif base_m == 'blush':
            set_bsdf(bsdf, 'Base Color', hex_rgba('#F472B6'))
            set_bsdf(bsdf, 'Roughness', 0.65)

    arm_l = by_prefix.get('ArmLPivot', [None])[0]
    arm_r = by_prefix.get('ArmRPivot', [None])[0]
    head_r = by_prefix.get('HeadRoot', [None])[0]
    sock_hand_r = by_prefix.get('Socket_HandR', [None])[0]
    if arm_l:
        arm_l.rotation_mode = 'XYZ'
    if arm_r:
        arm_r.rotation_mode = 'XYZ'
    if head_r:
        add_happy_smile(head_r, smile_mat)
    return {'root': root, 'arm_l': arm_l, 'arm_r': arm_r, 'head': head_r, 'hand_r': sock_hand_r}


def make_cinema_flare_mesh(name, outer_r=0.11, inner_r=0.024, depth=0.026):
    # Sleek 4-point machined cinema star flare (high-taste luxury sparkle)
    mesh = bpy.data.meshes.new(name)
    verts = [(0.0, -depth * 0.5, 0.0), (0.0, depth * 0.5, 0.0)]
    faces = []
    for i in range(8):
        ang = math.radians(90 + i * 45)
        r = outer_r if i % 2 == 0 else inner_r
        verts.append((math.cos(ang) * r, -depth * 0.5, math.sin(ang) * r))
        verts.append((math.cos(ang) * r, depth * 0.5, math.sin(ang) * r))
    for i in range(8):
        ni = (i + 1) % 8
        fa, ba = 2 + i * 2, 3 + i * 2
        fb, bb = 2 + ni * 2, 3 + ni * 2
        faces.append((0, fa, fb))
        faces.append((1, bb, ba))
        faces.append((fa, ba, bb, fb))
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    return mesh


def make_element_tile(symbol, bg_hex, mat_white, loc=(0, 0, 0), mat_gold_trim=None):
    grp = bpy.data.objects.new(f'ElTile_{symbol}', None)
    bpy.context.collection.objects.link(grp)
    grp.location = loc
    m_tile = make_mat(f'Tile_{symbol}', bg_hex, roughness=0.22, metallic=0.82)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0))
    box = bpy.context.active_object
    box.scale = (0.155, 0.030, 0.155)
    bpy.ops.object.transform_apply(scale=True)
    box.parent = grp
    box.data.materials.append(m_tile)
    add_bevel(box, 0.010, 2)

    if mat_gold_trim:
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0.002, 0))
        rim = bpy.context.active_object
        rim.scale = (0.166, 0.018, 0.166)
        bpy.ops.object.transform_apply(scale=True)
        rim.parent = grp
        rim.data.materials.append(mat_gold_trim)
        add_bevel(rim, 0.008, 2)

    bpy.ops.object.text_add(location=(0, -0.018, 0), rotation=(math.radians(90), 0, 0))
    txt = bpy.context.active_object
    txt.data.body = symbol
    txt.data.size = 0.084 if len(symbol) == 1 else 0.068
    txt.data.align_x = 'CENTER'
    txt.data.align_y = 'CENTER'
    txt.data.extrude = 0.008
    txt.parent = grp
    txt.data.materials.append(mat_white)
    return grp


def make_h2o_molecule(m_red, m_white, m_bond, loc=(0, 0, 0)):
    grp = bpy.data.objects.new('Mol_H2O', None)
    bpy.context.collection.objects.link(grp)
    grp.location = loc
    bpy.ops.mesh.primitive_uv_sphere_add(segments=18, ring_count=12, radius=0.055, location=(0, 0, 0))
    o_at = bpy.context.active_object
    o_at.parent = grp
    o_at.data.materials.append(m_red)
    smooth_obj(o_at)
    for sx in (-0.065, 0.065):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.036, location=(sx, 0, -0.048))
        h_at = bpy.context.active_object
        h_at.parent = grp
        h_at.data.materials.append(m_white)
        smooth_obj(h_at)
        mid = Vector((sx * 0.5, 0, -0.024))
        diff = Vector((sx, 0, -0.048))
        bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=0.012, depth=diff.length, location=mid)
        bd = bpy.context.active_object
        bd.parent = grp
        bd.rotation_euler = diff.to_track_quat('Z', 'Y').to_euler()
        bd.data.materials.append(m_bond)
        smooth_obj(bd)
    return grp


def make_benzene_ring(m_carbon, m_gold, loc=(0, 0, 0)):
    grp = bpy.data.objects.new('Mol_Benzene', None)
    bpy.context.collection.objects.link(grp)
    grp.location = loc
    r = 0.088
    pts = []
    for i in range(6):
        a = i * math.pi / 3.0
        p = Vector((math.cos(a) * r, 0, math.sin(a) * r))
        pts.append(p)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=14, ring_count=10, radius=0.024, location=p)
        at = bpy.context.active_object
        at.parent = grp
        at.data.materials.append(m_carbon)
        smooth_obj(at)
    for i in range(6):
        p1, p2 = pts[i], pts[(i + 1) % 6]
        diff = p2 - p1
        bpy.ops.mesh.primitive_cylinder_add(vertices=10, radius=0.009, depth=diff.length, location=(p1 + p2) * 0.5)
        bd = bpy.context.active_object
        bd.parent = grp
        bd.rotation_euler = diff.to_track_quat('Z', 'Y').to_euler()
        bd.data.materials.append(m_gold)
        smooth_obj(bd)
    return grp


def build_layered_logo(parent_name, loc, scale_val=1.0, with_orbit_rings=False):
    grp = bpy.data.objects.new(parent_name, None)
    bpy.context.collection.objects.link(grp)
    grp.location = loc
    grp.scale = (scale_val, scale_val, scale_val)

    m_star = make_mat(f'{parent_name}_Star', '#E5B454', roughness=0.16, metallic=0.94, emission='#F59E0B', emission_strength=0.18)
    m_chem = make_mat(f'{parent_name}_Chem', '#DCE8EC', roughness=0.18, metallic=0.90, emission='#14B8A6', emission_strength=0.15)
    m_rim = make_mat(f'{parent_name}_Rim', '#0B1A20', roughness=0.25, metallic=0.65)
    m_deco = make_mat(f'{parent_name}_Deco', '#E5B454', roughness=0.14, metallic=0.95, emission='#FDE047', emission_strength=0.85)

    for tname, text_str, size, z_off, mat_f in (
        ('STAR', 'STAR', 0.34, 0.20, m_star),
        ('CHEMLAB', 'CHEMLAB', 0.32, -0.14, m_chem),
    ):
        bpy.ops.object.text_add(location=(0, 0, z_off), rotation=(math.radians(90), 0, 0))
        tf = bpy.context.active_object
        tf.name = f'{parent_name}_{tname}'
        tf.data.body = text_str
        tf.data.size = size
        tf.data.align_x = 'CENTER'
        tf.data.align_y = 'CENTER'
        tf.data.extrude = 0.048
        tf.data.bevel_depth = 0.013
        tf.data.bevel_resolution = 3
        tf.parent = grp
        tf.data.materials.append(mat_f)

        bpy.ops.object.text_add(location=(0, 0.036, z_off - 0.008), rotation=(math.radians(90), 0, 0))
        tb = bpy.context.active_object
        tb.name = f'{parent_name}_{tname}_Rim'
        tb.data.body = text_str
        tb.data.size = size
        tb.data.align_x = 'CENTER'
        tb.data.align_y = 'CENTER'
        tb.data.extrude = 0.056
        tb.data.bevel_depth = 0.024
        tb.data.bevel_resolution = 2
        tb.parent = grp
        tb.data.materials.append(m_rim)

    st_mesh = make_cinema_flare_mesh(f'{parent_name}_FlareMesh', 0.135, 0.028, 0.026)
    st_mesh.materials.append(m_deco)
    for sx in (-0.74, 0.74):
        so = bpy.data.objects.new(f'{parent_name}_SideFlare_{sx}', st_mesh)
        bpy.context.collection.objects.link(so)
        so.parent = grp
        so.location = (sx, -0.015, 0.20)

    if with_orbit_rings:
        for idx, rot in enumerate(((math.radians(74), math.radians(18), 0), (math.radians(102), math.radians(-16), 0))):
            bpy.ops.mesh.primitive_torus_add(major_radius=1.18 + idx * 0.16, minor_radius=0.010, location=(0, 0.05, 0.03), rotation=rot)
            rg = bpy.context.active_object
            rg.name = f'{parent_name}_OrbitRing_{idx}'
            rg.parent = grp
            rg.data.materials.append(m_star)
            smooth_obj(rg)
    return grp


def sample_logo_points(logo_loc, count=96):
    pts = []
    for text_str, size, z_off in (('STAR', 0.34, 0.20), ('CHEMLAB', 0.32, -0.14)):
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
            pts.append((v.x, v.y - 0.04, v.z))
        bpy.data.objects.remove(tobj, do_unlink=True)
        bpy.data.meshes.remove(m)
    while len(pts) < count:
        pts.append(pts[len(pts) % max(1, len(pts))])
    return pts[:count]


def build_shot1_zone():
    # Dedicated Shot 1 Blockbuster Obsidian-Teal Cinema Stage at X = SHOT1_X
    m_sky_grad = make_sky_gradient_mat('Shot1ObsidianTealGrad')
    bpy.ops.mesh.primitive_plane_add(size=22.0, location=(SHOT1_X, 5.2, 1.5), rotation=(math.radians(90), 0, 0))
    bg_plane = bpy.context.active_object
    bg_plane.data.materials.append(m_sky_grad)

    m_dark_floor = make_mat('Shot1SatinFloor', '#081115', roughness=0.34, metallic=0.22)
    bpy.ops.mesh.primitive_plane_add(size=22.0, location=(SHOT1_X, 0.0, -0.08))
    bpy.context.active_object.data.materials.append(m_dark_floor)

    logo_loc = (SHOT1_X, 0.0, 1.24)
    logo1 = build_layered_logo('Shot1Logo', logo_loc, scale_val=1.0, with_orbit_rings=True)

    # Wave 1: Real High-Detail Game Apparatus in Sleek Dark-Anodized + Optical Glass
    sweep_specs = [
        ('glass_crystal_set.glb', (SHOT1_X - 2.6, -1.6, 0.7), (SHOT1_X - 1.38, -0.35, 1.62), 0.80, '#10B981', '#141E24', '#C99A42'),
        ('glass_gold_burette.glb', (SHOT1_X + 2.6, -1.5, 1.8), (SHOT1_X + 1.42, -0.30, 1.48), 0.74, '#0EA5E9', '#C99A42', '#38BDF8'),
        ('beakers.glb', (SHOT1_X - 2.4, -1.4, 2.0), (SHOT1_X - 1.28, -0.20, 0.58), 0.66, '#F59E0B', '#141E24', '#C99A42'),
        ('electro_cell.glb', (SHOT1_X + 2.4, -1.4, 0.6), (SHOT1_X + 1.28, -0.25, 0.62), 0.70, '#E11D48', '#141E24', '#C99A42'),
        ('digital_balance.glb', (SHOT1_X - 1.8, -2.0, 0.2), (SHOT1_X - 1.62, 0.22, 1.12), 0.58, '#38BDF8', '#1E293B', '#C99A42'),
        ('decor_neon_dna.glb', (SHOT1_X + 1.9, -2.0, 2.2), (SHOT1_X + 1.62, 0.25, 1.05), 0.54, '#2DD4BF', '#1E293B', '#2DD4BF'),
    ]
    sweep_objs = []
    for fname, s_pos, e_pos, sc, lhex, phex, ahex in sweep_specs:
        r, _, ms = import_glb_isolated(fname)
        r.location = s_pos
        r.scale = (sc, sc, sc)
        upgrade_glass_and_liquid(ms, lhex, phex, ahex)
        sweep_objs.append((r, s_pos, e_pos))

    # Wave 2: 96 Sleek Scientific Symbols (Titanium Element Plaques, H2O, Benzene, Flares, Mini Flasks)
    m_white = make_mat('TileWhite', '#F8FAFC', roughness=0.20, metallic=0.35, emission='#FFFFFF', emission_strength=0.18)
    m_ruby = make_mat('MolRuby', '#BE123C', roughness=0.16, metallic=0.25)
    m_bond = make_mat('MolBond', '#94A3B8', roughness=0.20, metallic=0.75)
    m_carbon = make_mat('MolCarbon', '#0F172A', roughness=0.20, metallic=0.65)
    m_gold = make_mat('MolGold', '#E5B454', roughness=0.16, metallic=0.92)
    m_mint = make_mat('SymMint', '#0D9488', roughness=0.12, metallic=0.2, emission='#14B8A6', emission_strength=0.55)

    elements = [('Au', '#1E293B'), ('Pt', '#16242C'), ('C', '#111827'), ('H', '#2B1622'), ('O', '#112233'), ('Na', '#1D1830'), ('Cu', '#122926'), ('Ag', '#1E242B')]
    flare_mesh = make_cinema_flare_mesh('S1_FlareMesh', 0.095, 0.022, 0.022)
    flare_mesh.materials.append(m_gold)

    bpy.ops.mesh.primitive_cone_add(vertices=24, radius1=0.065, radius2=0.020, depth=0.12, location=(0, 0, 0))
    fl_tpl = bpy.context.active_object
    fl_tpl.data.materials.append(m_mint)
    smooth_obj(fl_tpl)
    fl_mesh = fl_tpl.data
    bpy.data.objects.remove(fl_tpl, do_unlink=True)

    target_pts = sample_logo_points(logo_loc, count=96)
    swarm_objs = []
    for i in range(96):
        kind = i % 5
        if kind == 0:
            sym, col = elements[i % len(elements)]
            ob = make_element_tile(sym, col, m_white, mat_gold_trim=m_gold)
        elif kind == 1:
            ob = make_h2o_molecule(m_ruby, m_white, m_bond)
        elif kind == 2:
            ob = make_benzene_ring(m_carbon, m_gold)
        elif kind == 3:
            ob = bpy.data.objects.new(f'S1_Flare_{i}', flare_mesh)
            bpy.context.collection.objects.link(ob)
        else:
            ob = bpy.data.objects.new(f'S1_Flask_{i}', fl_mesh)
            bpy.context.collection.objects.link(ob)

        ang = (i / 96.0) * math.tau * 3.0
        rad = 2.9 + (i % 5) * 0.4
        sx = SHOT1_X + math.cos(ang) * rad
        sy = -1.2 + (i % 4) * 0.35
        sz = 0.25 + ((i * 5) % 13) * 0.19

        is_hero = (i % 4 == 0 and i < 96)
        oa = (i / 96.0) * math.tau
        ox = SHOT1_X + math.cos(oa) * 1.65
        oz = 1.24 + math.sin(oa) * 0.78
        if abs(ox - SHOT1_X) < 1.05 and abs(oz - 1.24) < 0.48:
            oz = 1.24 + (0.68 if oz >= 1.24 else -0.68)
        oy = -0.25 + (i % 3) * 0.22
        swarm_objs.append((ob, (sx, sy, sz), target_pts[i], (ox, oy, oz), is_hero, i * 0.47))

    # Dramatic Blockbuster 3-Point Lighting + Emerald Backlight Halo
    def add_area(lname, loc, target, energy, size, color):
        ld = bpy.data.lights.new(lname, 'AREA')
        ld.energy = energy
        ld.size = size
        ld.color = hex_rgba(color)[:3]
        ob = bpy.data.objects.new(lname, ld)
        bpy.context.collection.objects.link(ob)
        ob.location = loc
        ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        ob.visible_camera = False
        return ob

    add_area('S1_KeyGold', (SHOT1_X - 2.9, -2.9, 3.0), (SHOT1_X, 0, 1.24), 420, 2.2, '#FFE0A3')
    add_area('S1_RimTeal', (SHOT1_X + 2.8, -2.4, 2.2), (SHOT1_X, 0, 1.24), 280, 2.8, '#2DD4BF')
    add_area('S1_TopSpec', (SHOT1_X, -0.5, 3.8), (SHOT1_X, 0, 1.24), 190, 2.0, '#FFFFFF')
    halo_ob = add_area('S1_BackHalo', (SHOT1_X, 2.6, 1.25), (SHOT1_X, 0, 1.24), 240, 2.6, '#14B8A6')
    halo_ob.visible_glossy = False

    c1_tgt = bpy.data.objects.new('S1_CamTgt', None)
    bpy.context.collection.objects.link(c1_tgt)
    c1_tgt.location = (SHOT1_X, 0.0, 1.24)
    c1_data = bpy.data.cameras.new('Shot1Cam')
    c1_data.lens = 28
    c1_data.dof.use_dof = False
    c1 = bpy.data.objects.new('Shot1Cam', c1_data)
    bpy.context.collection.objects.link(c1)
    c1.location = (SHOT1_X, -3.45, 0.96)
    trk = c1.constraints.new('TRACK_TO')
    trk.target = c1_tgt
    trk.track_axis = 'TRACK_NEGATIVE_Z'
    trk.up_axis = 'UP_Y'

    return {'cam': c1, 'logo': logo1, 'sweeps': sweep_objs, 'swarm': swarm_objs}


def build_shot2_zone():
    # Dedicated Shot 2 Sunlit Boutique Architectural Chemistry Studio at Origin (0,0,0)
    m_floor = make_oak_plank_mat('Shot2WalnutFloor')
    m_plaster = make_mat('Shot2Alabaster', '#EAE5D9', roughness=0.86)
    m_wainscot = make_mat('Shot2SageSlate', '#2F524C', roughness=0.65)
    m_trim = make_mat('Shot2BrassTrim', '#C99A42', roughness=0.26, metallic=0.82)
    m_board_fr = make_mat('BoardBrassFrame', '#B68A38', roughness=0.28, metallic=0.82)
    m_board_bg = make_mat('BoardCharcoal', '#132421', roughness=0.45)
    m_sky_out = make_mat('WindowSky', '#A8DCFF', roughness=0.2, emission='#CBEBFF', emission_strength=1.45)
    m_white_smile = make_mat('SmileColor', '#BE123C', roughness=0.32)
    m_white = make_mat('S2White', '#F8FAFC', roughness=0.22)
    m_gold_trim = make_mat('S2GoldTrim', '#E5B454', roughness=0.18, metallic=0.90)

    bpy.ops.mesh.primitive_plane_add(size=14.0, location=(0, 0, 0))
    bpy.context.active_object.data.materials.append(m_floor)

    # Back wall + Left wall
    for loc, rot in (((0, 2.35, 2.4), (math.radians(90), 0, 0)), ((-3.1, 0, 2.4), (math.radians(90), 0, math.radians(90)))):
        bpy.ops.mesh.primitive_plane_add(size=14.0, location=loc, rotation=rot)
        bpy.context.active_object.data.materials.append(m_plaster)

    # Wainscoting & Dado Rail (Back & Left)
    for loc, sc in (((0, 2.31, 0.45), (14.0, 0.06, 0.90)), ((-3.06, 0, 0.45), (0.06, 14.0, 0.90))):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        w = bpy.context.active_object
        w.scale = sc
        bpy.ops.object.transform_apply(scale=True)
        w.data.materials.append(m_wainscot)

    for loc, sc in (((0, 2.28, 0.91), (14.0, 0.08, 0.055)), ((-3.03, 0, 0.91), (0.08, 14.0, 0.055))):
        bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
        d = bpy.context.active_object
        d.scale = sc
        bpy.ops.object.transform_apply(scale=True)
        d.data.materials.append(m_trim)
        add_bevel(d, 0.008, 2)

    # Sunlit Window on Left Wall
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-3.02, 0.35, 1.72))
    wf = bpy.context.active_object
    wf.scale = (0.08, 1.55, 1.25)
    bpy.ops.object.transform_apply(scale=True)
    wf.data.materials.append(m_trim)
    add_bevel(wf, 0.012, 2)
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(-2.97, 0.35, 1.72), rotation=(math.radians(90), 0, math.radians(90)))
    wp = bpy.context.active_object
    wp.scale = (1.38, 1.08, 1.0)
    wp.data.materials.append(m_sky_out)

    # Framed Chalkboard on Back Wall with Crisp "H2O + NaCl" Chemistry Chalk Text
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-0.15, 2.28, 1.68))
    bf = bpy.context.active_object
    bf.scale = (2.15, 0.06, 1.02)
    bpy.ops.object.transform_apply(scale=True)
    bf.data.materials.append(m_board_fr)
    add_bevel(bf, 0.014, 2)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(-0.15, 2.25, 1.68))
    bb = bpy.context.active_object
    bb.scale = (1.98, 0.02, 0.86)
    bpy.ops.object.transform_apply(scale=True)
    bb.data.materials.append(m_board_bg)

    bpy.ops.object.text_add(location=(-0.15, 2.23, 1.72), rotation=(math.radians(90), 0, 0))
    ch_txt = bpy.context.active_object
    ch_txt.data.body = 'HCl + NaOH -> NaCl + H2O'
    ch_txt.data.size = 0.11
    ch_txt.data.align_x = 'CENTER'
    ch_txt.data.materials.append(m_white)

    # Background Lab Furniture
    cup_r, _, cup_m = import_glb_isolated('cupboard.glb')
    cup_r.location = (-1.95, 1.65, 0.0)
    cup_r.rotation_euler = (0, 0, math.radians(24))
    upgrade_glass_and_liquid(cup_m, '#10B981', '#6E4224', '#264640')

    dna_r, _, dna_m = import_glb_isolated('decor_neon_dna.glb')
    dna_r.location = (1.68, 1.62, 0.0)
    dna_r.rotation_euler = (0, 0, math.radians(-22))
    upgrade_glass_and_liquid(dna_m, '#38BDF8', '#1E293B', '#2DD4BF')

    ter_r, _, ter_m = import_glb_isolated('decor_terrarium.glb')
    ter_r.location = (1.30, 1.18, 0.0)
    upgrade_glass_and_liquid(ter_m, '#34D399', '#7D4E2A', '#34D399')

    # Foreground Hero Bench & Crystal Glassware (Rich Walnut + Deep Slate + Brushed Brass)
    bench_r, _, bench_m = import_glb_isolated('bench.glb')
    bench_r.location = (0.0, -0.22, 0.0)
    bench_r.scale = (0.80, 0.80, 0.80)
    upgrade_glass_and_liquid(bench_m, '#10B981', '#7D4E2A', '#1F2E32')

    cry_r, _, cry_m = import_glb_isolated('glass_crystal_set.glb')
    cry_r.location = (0.0, -0.20, 0.63)
    cry_r.scale = (0.74, 0.74, 0.74)
    upgrade_glass_and_liquid(cry_m, '#10B981', '#1A242B', '#14B8A6')

    bkr_r, _, bkr_m = import_glb_isolated('beakers.glb')
    bkr_r.location = (-0.42, -0.24, 0.63)
    bkr_r.scale = (0.48, 0.48, 0.48)
    upgrade_glass_and_liquid(bkr_m, '#F59E0B', '#6E4224', '#E5B454')

    bur_r, _, bur_m = import_glb_isolated('glass_gold_burette.glb')
    bur_r.location = (0.42, -0.24, 0.63)
    bur_r.scale = (0.54, 0.54, 0.54)
    upgrade_glass_and_liquid(bur_m, '#0EA5E9', '#C99A42', '#38BDF8')

    # Rising Iridescent Bubbles & Golden 4-Point Sparkles over Bench
    m_bub = make_mat('S2Bubble', '#A7F3D0', roughness=0.05, emission='#34D399', emission_strength=1.2, alpha=0.88)
    m_spark = make_mat('S2SparkStar', '#E5B454', roughness=0.14, metallic=0.88, emission='#FDE047', emission_strength=1.0)
    sp_mesh = make_cinema_flare_mesh('S2FlareMesh', 0.044, 0.010, 0.012)
    sp_mesh.materials.append(m_spark)
    bubbles = []
    for i in range(14):
        ang = i * 2.399
        bx = math.cos(ang) * (0.04 + (i % 4) * 0.03)
        by = -0.20 + math.sin(ang) * (0.04 + (i % 4) * 0.03)
        if i % 3 == 0:
            ob = bpy.data.objects.new(f'S2Spark_{i}', sp_mesh)
            bpy.context.collection.objects.link(ob)
        else:
            bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=8, radius=0.013 + (i % 2) * 0.004, location=(bx, by, 0.72))
            ob = bpy.context.active_object
            ob.data.materials.append(m_bub)
            smooth_obj(ob)
        bubbles.append((ob, bx, by, i / 14.0))

    # 4 Cohesive Boutique-Styled Game Characters (host.glb x4 + happy curved smiles)
    protag = setup_chibi_host((0.04, 0.28, 0.0), 0.98, 'HairStyle_wavy', 'CoatStyle_ribbon', '#4A2C1A', '#0D9488', m_white_smile)
    cheer1 = setup_chibi_host((-1.04, 0.78, 0.0), 0.94, 'HairStyle_pigtails', 'CoatStyle_cardigan', '#5C331D', '#9F1239', m_white_smile)
    cheer2 = setup_chibi_host((-0.42, 1.04, 0.0), 0.94, 'HairStyle_ponytail', 'CoatStyle_blazer', '#17202A', '#0369A1', m_white_smile)
    cheer3 = setup_chibi_host((0.88, 0.74, 0.0), 0.94, 'HairStyle_bun', 'CoatStyle_classic', '#A36629', '#6D28D9', m_white_smile)

    cheer1['root'].rotation_euler = (0, 0, math.radians(-22))
    cheer2['root'].rotation_euler = (0, 0, math.radians(-10))
    cheer3['root'].rotation_euler = (0, 0, math.radians(18))

    # Give protagonist a glowing emerald reagent vial in her right hand
    if protag['hand_r']:
        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=0.024, depth=0.11, location=(0, 0, 0.02))
        vial = bpy.context.active_object
        vial.parent = protag['hand_r']
        vial.data.materials.append(make_mat('HandVial', '#10B981', roughness=0.08, emission='#34D399', emission_strength=1.0))
        smooth_obj(vial)

    # Give Cheer1 a golden 4-point star flare wand & Cheer3 a sleek titanium/gold "Au" plaque
    if cheer1['hand_r']:
        wand = bpy.data.objects.new('CheerStarWand', sp_mesh)
        bpy.context.collection.objects.link(wand)
        wand.scale = (1.7, 1.7, 1.7)
        wand.location = (0, 0, 0.05)
        wand.parent = cheer1['hand_r']
    if cheer3['hand_r']:
        tile = make_element_tile('Au', '#16242C', m_white, (0, 0, 0.06), mat_gold_trim=m_gold_trim)
        tile.scale = (1.05, 1.05, 1.05)
        tile.parent = cheer3['hand_r']

    # Compact sleek brushed-gold & platinum "STAR CHEMLAB" Emblem in upper-right wall space
    logo2 = build_layered_logo('Shot2LogoBadge', (1.12, 0.85, 1.68), scale_val=0.42)

    # Crisp Sunlight Key (SUN) + Sky Fill + Rim
    sun_ld = bpy.data.lights.new('MorningSun', 'SUN')
    sun_ld.energy = 4.2
    sun_ld.angle = math.radians(0.7)
    sun_ld.color = hex_rgba('#FFF3D6')[:3]
    sun_ob = bpy.data.objects.new('MorningSun', sun_ld)
    bpy.context.collection.objects.link(sun_ob)
    sun_ob.location = (-3.5, -2.2, 4.2)
    sun_ob.rotation_euler = (Vector((0, 0, 0.6)) - Vector((-3.5, -2.2, 4.2))).to_track_quat('-Z', 'Y').to_euler()

    def add_area(lname, loc, target, energy, size, color):
        ld = bpy.data.lights.new(lname, 'AREA')
        ld.energy = energy
        ld.size = size
        ld.color = hex_rgba(color)[:3]
        ob = bpy.data.objects.new(lname, ld)
        bpy.context.collection.objects.link(ob)
        ob.location = loc
        ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        ob.visible_camera = False
        return ob

    add_area('S2_SkyFill', (2.6, -2.8, 2.6), (0, 0.2, 0.8), 145, 3.8, '#CDE8FF')
    add_area('S2_WarmRim', (0.2, 2.0, 2.8), (0, 0.2, 0.8), 110, 2.6, '#FFE8A8')

    c2_tgt = bpy.data.objects.new('S2_CamTgt', None)
    bpy.context.collection.objects.link(c2_tgt)
    c2_tgt.location = (0.0, 0.28, 0.88)
    c2_data = bpy.data.cameras.new('Shot2Cam')
    c2_data.lens = 36
    c2_data.dof.use_dof = False
    c2 = bpy.data.objects.new('Shot2Cam', c2_data)
    bpy.context.collection.objects.link(c2)
    c2.location = (-1.05, -3.25, 1.26)
    trk = c2.constraints.new('TRACK_TO')
    trk.target = c2_tgt
    trk.track_axis = 'TRACK_NEGATIVE_Z'
    trk.up_axis = 'UP_Y'

    return {
        'cam': c2,
        'logo': logo2,
        'protag': protag,
        'cheers': [cheer1, cheer2, cheer3],
        'bubbles': bubbles,
    }


def apply_shot1_frame(s1, f):
    # f in 1..53
    for idx, (ob, s_pos, e_pos) in enumerate(s1['sweeps']):
        u = min(1.0, max(0.0, (f - 1 - idx * 2) / 26.0))
        su = 1.0 - (1.0 - u) ** 3
        ob.location = (
            s_pos[0] + (e_pos[0] - s_pos[0]) * su,
            s_pos[1] + (e_pos[1] - s_pos[1]) * su,
            s_pos[2] + (e_pos[2] - s_pos[2]) * su + math.sin(u * math.pi) * 0.25,
        )
        ob.rotation_euler = (0.2 * math.sin(u * math.pi), 0.3 * u, idx * 0.4 + u * 1.4)

    if f < 26:
        sc = 0.001
    elif f <= 40:
        u = (f - 26) / 14.0
        sc = max(0.001, 1.0 + 2.70158 * ((u - 1.0) ** 3) + 1.70158 * ((u - 1.0) ** 2))
    else:
        sc = 1.0 + math.sin((f - 40) / 13.0 * math.tau) * 0.015
    s1['logo'].scale = (sc, sc, sc)

    for ob, sp, tp, op, is_hero, ph in s1['swarm']:
        if f <= 34:
            u = (f - 1) / 33.0
            su = 1.0 - (1.0 - u) ** 3
            ob.location = (
                sp[0] + (tp[0] - sp[0]) * su,
                sp[1] + (tp[1] - sp[1]) * su,
                sp[2] + (tp[2] - sp[2]) * su + math.sin(u * math.pi) * 0.25,
            )
            ob.scale = (0.95, 0.95, 0.95)
            ob.rotation_euler = (u * math.tau, ph, u * math.pi)
        elif f <= 42:
            u = (f - 34) / 8.0
            if is_hero:
                ob.location = (tp[0] + (op[0] - tp[0]) * u, tp[1] + (op[1] - tp[1]) * u, tp[2] + (op[2] - tp[2]) * u)
                ob.scale = (1.1, 1.1, 1.1)
            else:
                s = max(0.001, 0.95 * (1.0 - u))
                ob.scale = (s, s, s)
            ob.rotation_euler = (0.15 * u, ph + u * 2.0, 0)
        else:
            if is_hero:
                tb = (f - 42) / 11.0 * math.pi
                ob.scale = (1.1, 1.1, 1.1)
                ob.location = (op[0], op[1], op[2] + math.sin(tb + ph) * 0.05)
                ob.rotation_euler = (0.15 * math.sin(tb + ph), tb + ph, 0)
            else:
                ob.scale = (0.001, 0.001, 0.001)
                ob.location = (SHOT1_X, 0, -10)


def apply_shot2_pose(s2, ang, cam_u=1.0):
    # 3/4 orbital sweep from (-1.10, -3.28, 1.28) toward (-0.48, -3.05, 1.16)
    us = cam_u * cam_u * (3 - 2 * cam_u)
    s2['cam'].location = (
        -1.10 + 0.62 * us + math.sin(ang) * 0.08,
        -3.28 + 0.23 * us + math.cos(ang) * 0.05,
        1.28 - 0.12 * us + math.sin(ang * 2.0) * 0.015,
    )
    s2['logo'].location = (1.12, 0.85, 1.70 + math.sin(ang) * 0.025)

    p = s2['protag']
    p['root'].location = (0.04, 0.28, abs(math.sin(ang * 2.0)) * 0.035)
    if p['arm_r']:
        p['arm_r'].rotation_euler = (math.radians(-58 + math.sin(ang * 2.0) * 14), math.radians(-22), 0)
    if p['arm_l']:
        p['arm_l'].rotation_euler = (math.radians(-25), math.radians(110 + math.cos(ang * 2.0) * 20), 0)

    for idx, ch in enumerate(s2['cheers']):
        ph = idx * 2.1
        ch['root'].location = (ch['root'].location[0], ch['root'].location[1], max(0.0, math.sin(ang * 2.0 + ph)) * 0.095)
        w = math.sin(ang * 2.0 + ph) * 22
        if ch['arm_l']:
            ch['arm_l'].rotation_euler = (math.radians(-25), math.radians(135 + w), 0)
        if ch['arm_r']:
            ch['arm_r'].rotation_euler = (math.radians(-25), math.radians(-135 - w), 0)

    t = ang / math.tau
    for ob, bx, by, phase in s2['bubbles']:
        pr = (phase + t * 2.0) % 1.0
        ob.location = (bx, by, 0.68 + pr * 0.28)
        ob.rotation_euler = (0, 0, ang + phase)


def render_all():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    setup_cycles_metal(scene)

    world = bpy.data.worlds.new('SunWorld')
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs['Color'].default_value = hex_rgba('#BCE6FF')
        bg.inputs['Strength'].default_value = 0.65

    s1 = build_shot1_zone()
    s2 = build_shot2_zone()

    if STILLS_ONLY:
        scene.render.image_settings.file_format = 'PNG'
        # Still 1: Shot 1 at f44
        scene.camera = s1['cam']
        apply_shot1_frame(s1, 44)
        scene.render.filepath = str(PREV_DIR / 'shot1_logo_still.png')
        bpy.ops.render.render(write_still=True)
        print('Rendered shot1_logo_still.png')

        # Still 2: Shot 2 at f96 (3/4 sunlit lab)
        scene.camera = s2['cam']
        apply_shot2_pose(s2, ang=0.45, cam_u=0.78)
        scene.render.filepath = str(PREV_DIR / 'shot2_lab_still.png')
        bpy.ops.render.render(write_still=True)
        print('Rendered shot2_lab_still.png')
        return

    # Full 1080p MP4 rendering (2-shot trailer + seamless cheering loop)
    def configure_mp4(out_path, f_end):
        scene.frame_start = 1
        scene.frame_end = f_end
        scene.render.image_settings.file_format = 'FFMPEG'
        scene.render.ffmpeg.format = 'MPEG4'
        scene.render.ffmpeg.codec = 'H264'
        scene.render.ffmpeg.constant_rate_factor = 'HIGH'
        scene.render.ffmpeg.ffmpeg_preset = 'BEST'
        scene.render.ffmpeg.audio_codec = 'NONE'
        scene.render.filepath = str(out_path)

    # Keyframe Shot 1 (f1..53) + Shot 2 (f54..108) with camera marker switch
    configure_mp4(VID_DIR / 'intro_trailer.mp4', 108)
    scene.timeline_markers.clear()
    m1 = scene.timeline_markers.new('Shot1', frame=1)
    m1.camera = s1['cam']
    m2 = scene.timeline_markers.new('Shot2', frame=54)
    m2.camera = s2['cam']

    for f in range(1, 54, 2):
        apply_shot1_frame(s1, f)
        s1['logo'].keyframe_insert('scale', frame=f)
        for ob, _, _ in s1['sweeps']:
            ob.keyframe_insert('location', frame=f)
            ob.keyframe_insert('rotation_euler', frame=f)
        for ob, _, _, _, _, _ in s1['swarm']:
            ob.keyframe_insert('location', frame=f)
            ob.keyframe_insert('scale', frame=f)
            ob.keyframe_insert('rotation_euler', frame=f)

    for f in range(54, 109, 2):
        u = (f - 54) / 54.0
        apply_shot2_pose(s2, ang=u * math.tau, cam_u=u)
        s2['cam'].keyframe_insert('location', frame=f)
        s2['logo'].keyframe_insert('location', frame=f)
        s2['protag']['root'].keyframe_insert('location', frame=f)
        if s2['protag']['arm_r']:
            s2['protag']['arm_r'].keyframe_insert('rotation_euler', frame=f)
        if s2['protag']['arm_l']:
            s2['protag']['arm_l'].keyframe_insert('rotation_euler', frame=f)
        for ch in s2['cheers']:
            ch['root'].keyframe_insert('location', frame=f)
            if ch['arm_l']:
                ch['arm_l'].keyframe_insert('rotation_euler', frame=f)
            if ch['arm_r']:
                ch['arm_r'].keyframe_insert('rotation_euler', frame=f)
        for ob, _, _, _ in s2['bubbles']:
            ob.keyframe_insert('location', frame=f)
            ob.keyframe_insert('rotation_euler', frame=f)

    bpy.ops.render.render(animation=True)
    print('Rendered 1080p intro_trailer.mp4')

    # Render 3.0s seamless loop on Shot 2 (f1..72)
    scene.timeline_markers.clear()
    scene.camera = s2['cam']
    for ob in bpy.data.objects:
        if ob.animation_data:
            ob.animation_data_clear()
    configure_mp4(VID_DIR / 'login_loop.mp4', 72)

    for f in range(1, 74, 3):
        ang = ((f - 1) / 72.0) * math.tau
        apply_shot2_pose(s2, ang=ang, cam_u=1.0)
        s2['cam'].keyframe_insert('location', frame=f)
        s2['logo'].keyframe_insert('location', frame=f)
        s2['protag']['root'].keyframe_insert('location', frame=f)
        if s2['protag']['arm_r']:
            s2['protag']['arm_r'].keyframe_insert('rotation_euler', frame=f)
        if s2['protag']['arm_l']:
            s2['protag']['arm_l'].keyframe_insert('rotation_euler', frame=f)
        for ch in s2['cheers']:
            ch['root'].keyframe_insert('location', frame=f)
            if ch['arm_l']:
                ch['arm_l'].keyframe_insert('rotation_euler', frame=f)
            if ch['arm_r']:
                ch['arm_r'].keyframe_insert('rotation_euler', frame=f)
        for ob, _, _, _ in s2['bubbles']:
            ob.keyframe_insert('location', frame=f)
            ob.keyframe_insert('rotation_euler', frame=f)

    bpy.ops.render.render(animation=True)
    print('Rendered 1080p login_loop.mp4')

    scene.frame_set(1)
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(PREV_DIR / 'intro_poster.png')
    bpy.ops.render.render(write_still=True)
    print('Rendered 1080p intro_poster.png')


if __name__ == '__main__':
    render_all()
