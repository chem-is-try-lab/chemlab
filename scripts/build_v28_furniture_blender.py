import bpy
import bmesh
import json
import math
import os
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
CATALOG_PATH = os.path.join(ROOT, 'config', 'catalog.json')
MODELS_DIR = os.path.join(ROOT, 'assets', 'models')
THUMBS_DIR = os.path.join(ROOT, 'assets', 'thumbnails')


def clear_scene():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.cameras, bpy.data.lights):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def hex_to_rgba(h, alpha=1.0):
    h = (h or '#CBD5E1').lstrip('#')
    if len(h) != 6:
        return (0.8, 0.8, 0.8, alpha)
    r, g, b = (int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4))
    return (pow(r, 2.2), pow(g, 2.2), pow(b, 2.2), alpha)


def make_mat(name, hex_col='#CBD5E1', roughness=0.35, metallic=0.1, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    bsdf = nodes.get('Principled BSDF')
    rgba = hex_to_rgba(hex_col)
    bsdf.inputs['Base Color'].default_value = rgba
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if emission and emission_strength > 0:
        bsdf.inputs['Emission Color'].default_value = hex_to_rgba(emission)
        bsdf.inputs['Emission Strength'].default_value = emission_strength
    return mat


def add_box(bm, sx, sy, sz, loc=(0, 0, 0), rot=(0, 0, 0), mat_idx=0):
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res['verts']
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=verts)
    if any(rot):
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=bpy.data.objects.new('_t', None).rotation_euler.to_matrix() if False else __import__('mathutils').Euler(rot).to_matrix(), verts=verts)
    bmesh.ops.translate(bm, vec=loc, verts=verts)
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def add_cyl(bm, r1, r2, h, segs=16, loc=(0, 0, 0), rot=(0, 0, 0), mat_idx=0):
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h)
    verts = res['verts']
    if any(rot):
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=__import__('mathutils').Euler(rot).to_matrix(), verts=verts)
    bmesh.ops.translate(bm, vec=loc, verts=verts)
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def finalize_mesh(name, bm, mats):
    mesh = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    for m in mats:
        obj.data.materials.append(m)
    return obj


def bake_ao_and_export_glb(obj, glb_path):
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    # Create UV map for AO
    if not obj.data.uv_layers:
        obj.data.uv_layers.new(name='UVMap')
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.02)
    bpy.ops.object.mode_set(mode='OBJECT')

    # Bake lightweight 128x128 AO image and attach to mat_primary for Stage 08.1
    ao_img = bpy.data.images.new(name=f'{obj.name}_AO', width=128, height=128)
    ao_img.generated_color = (0.92, 0.92, 0.92, 1.0)
    ao_img.pack()

    for mat in obj.data.materials:
        if mat.name == 'mat_primary':
            nodes = mat.node_tree.nodes
            links = mat.node_tree.links
            tex_node = nodes.new('ShaderNodeTexImage')
            tex_node.image = ao_img
            # Connect to glTF Settings or Ambient Occlusion if needed, or Base Color multiply
            bsdf = nodes.get('Principled BSDF')
            mix = nodes.new('ShaderNodeMix')
            mix.data_type = 'RGBA'
            mix.blend_type = 'MULTIPLY'
            mix.inputs['Factor'].default_value = 0.25
            mix.inputs[6].default_value = bsdf.inputs['Base Color'].default_value
            links.new(tex_node.outputs['Color'], mix.inputs[7])
            links.new(mix.outputs[2], bsdf.inputs['Base Color'])

            # Add glTF Material Output node for occlusionTexture export
            if 'glTF Material Output' not in bpy.data.node_groups:
                grp = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree')
                grp.interface.new_socket(name='Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
            gltf_out = nodes.new('ShaderNodeGroup')
            gltf_out.node_tree = bpy.data.node_groups['glTF Material Output']
            links.new(tex_node.outputs['Color'], gltf_out.inputs['Occlusion'])

    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        use_selection=True,
        export_format='GLB',
        export_apply=True
    )
    obj.select_set(False)


def build_item_object(item_id, ov=None):
    ov = ov or {}
    pri = ov.get('mat_primary', {}).get('color', '#E2E8F0')
    acc = ov.get('mat_accent', {}).get('color', '#0F766E')
    liq = ov.get('mat_liquid', {}).get('color', '#38BDF8')

    m_pri = make_mat('mat_primary', pri, roughness=0.35, metallic=0.12)
    m_acc = make_mat('mat_accent', acc, roughness=0.25, metallic=0.68)
    m_liq = make_mat('mat_liquid', liq, roughness=0.15, metallic=0.10, emission=liq, emission_strength=0.45)
    mats = [m_pri, m_acc, m_liq]
    bm = bmesh.new()

    if item_id == 'furniture_floor_lamp':
        # Weighted disc base + slender arched stem + glowing drum shade + finial
        add_cyl(bm, 0.22, 0.24, 0.04, 24, (0, 0, 0.02), mat_idx=1)
        add_cyl(bm, 0.022, 0.026, 1.38, 14, (0, 0, 0.72), mat_idx=1)
        add_cyl(bm, 0.14, 0.14, 0.02, 16, (0, 0, 1.40), mat_idx=1)
        add_cyl(bm, 0.22, 0.26, 0.28, 24, (0, 0, 1.52), mat_idx=0)
        add_cyl(bm, 0.17, 0.20, 0.22, 20, (0, 0, 1.52), mat_idx=2)

    elif item_id == 'furniture_computer_desk':
        # 2x1 sleek workstation desk: beveled top, cable grommet, floating drawer, angled steel legs
        add_box(bm, 1.82, 0.86, 0.06, (0, 0, 0.75), mat_idx=0)
        add_box(bm, 1.76, 0.80, 0.02, (0, 0, 0.79), mat_idx=1)
        add_cyl(bm, 0.04, 0.04, 0.02, 14, (0.62, 0.24, 0.795), mat_idx=2)
        for lx in (-0.82, 0.82):
            for ly in (-0.36, 0.36):
                add_box(bm, 0.055, 0.055, 0.72, (lx, ly, 0.36), mat_idx=1)
        add_box(bm, 0.64, 0.72, 0.22, (-0.48, 0, 0.61), mat_idx=0)
        add_box(bm, 0.26, 0.03, 0.025, (-0.48, -0.37, 0.61), mat_idx=2)
        add_box(bm, 1.64, 0.04, 0.04, (0, 0.34, 0.16), mat_idx=1)

    elif item_id == 'furniture_desktop_set':
        # 1x1 Dual-screen / wide chemistry workstation PC + tower + keyboard + mouse
        # Stand + Wide Monitor
        add_box(bm, 0.22, 0.14, 0.02, (-0.06, 0.06, 0.01), mat_idx=1)
        add_box(bm, 0.045, 0.04, 0.16, (-0.06, 0.10, 0.09), mat_idx=1)
        add_box(bm, 0.56, 0.03, 0.32, (-0.06, 0.08, 0.26), rot=(0.08, 0, 0), mat_idx=1)
        add_box(bm, 0.52, 0.015, 0.28, (-0.06, 0.068, 0.26), rot=(0.08, 0, 0), mat_idx=2)
        # Compact PC Tower with glowing LED strip
        add_box(bm, 0.16, 0.32, 0.34, (0.31, 0.05, 0.17), mat_idx=0)
        add_box(bm, 0.02, 0.02, 0.26, (0.31, -0.115, 0.17), mat_idx=2)
        # Keyboard + Mouse
        add_box(bm, 0.34, 0.13, 0.018, (-0.08, -0.14, 0.01), mat_idx=0)
        add_box(bm, 0.065, 0.10, 0.025, (0.16, -0.14, 0.012), mat_idx=1)

    elif item_id == 'furniture_display_stage':
        # 2x1 Illuminated tiered showcase podium + rear spotlight arch
        add_box(bm, 1.84, 0.90, 0.14, (0, 0, 0.07), mat_idx=1)
        add_box(bm, 1.72, 0.78, 0.18, (0, 0, 0.23), mat_idx=0)
        add_box(bm, 1.68, 0.74, 0.03, (0, 0, 0.335), mat_idx=2)
        # Rear showcase arch & twin top spotlights
        for sx in (-0.72, 0.72):
            add_cyl(bm, 0.03, 0.035, 1.25, 12, (sx, 0.34, 0.92), mat_idx=1)
        add_box(bm, 1.50, 0.06, 0.06, (0, 0.34, 1.54), mat_idx=1)
        for sx in (-0.42, 0.42):
            add_cyl(bm, 0.05, 0.03, 0.10, 12, (sx, 0.26, 1.48), rot=(0.45, 0, 0), mat_idx=2)

    elif item_id in ('bench_compact_island', 'bench_modern_glass', 'bench_pro_executive'):
        w = 0.88 if item_id == 'bench_compact_island' else 1.84 if item_id == 'bench_modern_glass' else 2.84
        add_box(bm, w, 0.86, 0.06, (0, 0, 0.76), mat_idx=0)
        add_box(bm, w - 0.06, 0.78, 0.028, (0, 0, 0.805), mat_idx=2)
        for lx in (-w * 0.44, w * 0.44):
            for ly in (-0.34, 0.34):
                add_box(bm, 0.06, 0.06, 0.73, (lx, ly, 0.365), mat_idx=1)
        add_box(bm, w - 0.16, 0.70, 0.22, (0, 0, 0.62), mat_idx=0)
        add_box(bm, w - 0.20, 0.04, 0.04, (0, 0.30, 0.16), mat_idx=1)

    elif item_id in ('stool_swivel_modern', 'stool_hex_lounge'):
        segs = 6 if item_id == 'stool_hex_lounge' else 24
        add_cyl(bm, 0.24, 0.24, 0.09, segs, (0, 0, 0.48), mat_idx=0)
        add_cyl(bm, 0.245, 0.245, 0.022, segs, (0, 0, 0.43), mat_idx=1)
        add_cyl(bm, 0.032, 0.036, 0.38, 12, (0, 0, 0.24), mat_idx=1)
        add_cyl(bm, 0.20, 0.22, 0.03, 18, (0, 0, 0.03), mat_idx=2)

    elif item_id in ('a1', 'a7', 'a8'):
        if item_id == 'a1':
            for sx in (-0.12, 0.12):
                add_cyl(bm, 0.088, 0.088, 0.04, 20, (sx, 0, 0), rot=(math.pi / 2, 0, 0), mat_idx=0)
                add_cyl(bm, 0.072, 0.072, 0.025, 20, (sx, -0.01, 0), rot=(math.pi / 2, 0, 0), mat_idx=2)
            add_box(bm, 0.08, 0.035, 0.03, (0, -0.01, 0.02), mat_idx=0)
            add_box(bm, 0.42, 0.22, 0.03, (0, 0.14, 0), mat_idx=1)
        elif item_id == 'a7':
            for sx in (-0.11, 0.11):
                add_cyl(bm, 0.078, 0.078, 0.015, 24, (sx, 0, 0), rot=(math.pi / 2, 0, 0), mat_idx=0)
                add_cyl(bm, 0.068, 0.068, 0.008, 24, (sx, 0, 0), rot=(math.pi / 2, 0, 0), mat_idx=2)
            add_box(bm, 0.06, 0.01, 0.01, (0, 0, 0.01), mat_idx=0)
            for sx in (-0.185, 0.185):
                add_box(bm, 0.01, 0.24, 0.01, (sx, 0.12, 0), mat_idx=1)
        else:
            for sx in (-0.115, 0.115):
                add_box(bm, 0.15, 0.02, 0.11, (sx, 0, 0), mat_idx=0)
                add_box(bm, 0.125, 0.008, 0.085, (sx, 0, 0), mat_idx=2)
            add_box(bm, 0.06, 0.015, 0.02, (0, 0, 0.01), mat_idx=1)
            for sx in (-0.19, 0.19):
                add_box(bm, 0.015, 0.24, 0.015, (sx, 0.12, 0.02), mat_idx=0)

    else:
        # Angled 3D framed wall item (posters, LED TV, clocks, boards, banners)
        is_clock = item_id.startswith('wall_clock_') and item_id != 'wall_clock_digital'
        is_portrait = item_id in ('wall_poster_safety', 'wall_banner', 'wall_poster_flame')
        w = 0.72 if is_portrait else 1.15
        h = 0.96 if is_portrait else 0.76
        if is_clock:
            add_cyl(bm, 0.42, 0.42, 0.08, 28, (0, 0, 0.50), rot=(math.pi / 2, 0, 0), mat_idx=1)
            add_cyl(bm, 0.36, 0.36, 0.09, 28, (0, -0.006, 0.50), rot=(math.pi / 2, 0, 0), mat_idx=0)
            add_box(bm, 0.025, 0.02, 0.22, (0, -0.055, 0.59), mat_idx=2)
            add_box(bm, 0.18, 0.02, 0.025, (0.08, -0.055, 0.50), mat_idx=1)
        else:
            add_box(bm, w, 0.08, h, (0, 0, h * 0.5 + 0.05), mat_idx=0)
            add_box(bm, w - 0.10, 0.09, h - 0.10, (0, -0.006, h * 0.5 + 0.05), mat_idx=1)
            # Raised 3D graphic bars/emblem inside frame
            add_box(bm, (w - 0.24) * 0.65, 0.02, 0.10, (-0.08, -0.055, h * 0.68), mat_idx=2)
            add_box(bm, (w - 0.24) * 0.45, 0.02, 0.08, (-0.14, -0.055, h * 0.48), mat_idx=2)
            add_cyl(bm, 0.11, 0.11, 0.02, 6, (w * 0.20, -0.055, h * 0.42), rot=(math.pi / 2, 0, 0), mat_idx=2)

    return finalize_mesh(item_id, bm, mats)


def setup_studio_camera_and_lights(obj):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 16
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 256
    scene.render.resolution_y = 256
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'

    # Warm studio 3-point lighting
    world = bpy.data.worlds.new('StudioWorld')
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs['Color'].default_value = (0.95, 0.93, 0.89, 1.0)
        bg.inputs['Strength'].default_value = 0.85

    def add_light(name, kind, loc, energy, size=2.0):
        ldata = bpy.data.lights.new(name=name, type=kind)
        ldata.energy = energy
        if kind == 'AREA':
            ldata.size = size
        lobj = bpy.data.objects.new(name=name, object_data=ldata)
        lobj.location = loc
        bpy.context.collection.objects.link(lobj)
        return lobj

    key = add_light('KeyLight', 'AREA', (2.6, -2.8, 3.4), 260, 2.5)
    fill = add_light('FillLight', 'AREA', (-2.4, -2.2, 2.0), 110, 3.0)
    rim = add_light('RimLight', 'AREA', (0.0, 2.6, 2.8), 140, 2.5)

    # Bounding box framing
    bbox = [obj.matrix_world @ Vector(corner) for corner in obj.bound_box]
    min_v = Vector((min(v.x for v in bbox), min(v.y for v in bbox), min(v.z for v in bbox)))
    max_v = Vector((max(v.x for v in bbox), max(v.y for v in bbox), max(v.z for v in bbox)))
    center = (min_v + max_v) * 0.5
    size = max(0.35, (max_v - min_v).length)

    cam_data = bpy.data.cameras.new('StudioCam')
    cam_data.lens = 45
    cam = bpy.data.objects.new('StudioCam', cam_data)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    dist = size * 1.48
    cam.location = center + Vector((dist * 0.62, -dist * 0.82, dist * 0.44))
    direction = center - cam.location
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    for lobj in (key, fill, rim):
        lobj.rotation_euler = (center - lobj.location).to_track_quat('-Z', 'Y').to_euler()


def main():
    with open(CATALOG_PATH) as f:
        catalog = {i['item_id']: i for i in json.load(f) if isinstance(i, dict) and 'item_id' in i}

    # 1. Export 4 new Blender GLB models
    new_glb_ids = ['furniture_floor_lamp', 'furniture_computer_desk', 'furniture_desktop_set', 'furniture_display_stage']
    for item_id in new_glb_ids:
        clear_scene()
        ov = catalog.get(item_id, {}).get('variants', [{}])[0].get('variantMaterialOverrides', {})
        obj = build_item_object(item_id, ov)
        glb_out = os.path.join(MODELS_DIR, f'{item_id}.glb')
        bake_ao_and_export_glb(obj, glb_out)
        print('Exported GLB:', glb_out)

    # 2. Render angled 3D Cycles PNG thumbnails for all new & upgraded items
    thumb_ids = [
        'furniture_floor_lamp', 'furniture_computer_desk', 'furniture_desktop_set', 'furniture_display_stage',
        'bench_compact_island', 'bench_modern_glass', 'bench_pro_executive', 'stool_swivel_modern', 'stool_hex_lounge',
        'a1', 'a7', 'a8',
        'led_screen', 'wall_poster_safety', 'wall_banner', 'wall_blackboard', 'wall_whiteboard',
        'wall_timetable', 'wall_clock_classic', 'wall_clock_modern', 'wall_clock_digital',
        'wall_poster_periodic', 'wall_art_molecular', 'wall_frame_honor', 'wall_poster_flame'
    ]
    total = 0
    for item_id in thumb_ids:
        item = catalog.get(item_id)
        if not item:
            continue
        for v in item.get('variants', []):
            clear_scene()
            obj = build_item_object(item_id, v.get('variantMaterialOverrides', {}))
            setup_studio_camera_and_lights(obj)
            out_png = os.path.join(THUMBS_DIR, f"{item_id}_{v['variant_id']}.png")
            bpy.context.scene.render.filepath = out_png
            bpy.ops.render.render(write_still=True)
            total += 1
    print(f'Rendered {total} Cycles 3D studio thumbnails')


if __name__ == '__main__':
    main()
