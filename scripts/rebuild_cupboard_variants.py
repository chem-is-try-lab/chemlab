import bpy
import bmesh
import math
import os
from mathutils import Vector, Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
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


def make_mat(name, hex_col='#CBD5E1', roughness=0.42, metallic=0.1, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = hex_to_rgba(hex_col)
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
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Euler(rot).to_matrix(), verts=verts)
    bmesh.ops.translate(bm, vec=loc, verts=verts)
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def add_cyl(bm, r1, r2, h, segs=16, loc=(0, 0, 0), rot=(0, 0, 0), mat_idx=0):
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h)
    verts = res['verts']
    if any(rot):
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Euler(rot).to_matrix(), verts=verts)
    bmesh.ops.translate(bm, vec=loc, verts=verts)
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def build_cupboard_variant(variant_key):
    bm = bmesh.new()
    if variant_key == 'cupboard_gothic':
        m_primary = make_mat('mat_primary', '#48364A', roughness=0.48, metallic=0.08)
        m_shelf = make_mat('mat_shelf', '#5C4338', roughness=0.52, metallic=0.04)
        m_accent = make_mat('mat_accent', '#D4AF37', roughness=0.28, metallic=0.82)
        m_door = make_mat('mat_door', '#3A2B3D', roughness=0.46, metallic=0.10)
    elif variant_key == 'cupboard_scifi':
        m_primary = make_mat('mat_primary', '#CBD5E1', roughness=0.28, metallic=0.55)
        m_shelf = make_mat('mat_shelf', '#475569', roughness=0.26, metallic=0.45)
        m_accent = make_mat('mat_accent', '#22D3EE', roughness=0.18, metallic=0.20, emission='#22D3EE', emission_strength=1.4)
        m_door = make_mat('mat_door', '#334155', roughness=0.30, metallic=0.60)
    else:  # cupboard_botanical
        m_primary = make_mat('mat_primary', '#8B5A3C', roughness=0.54, metallic=0.02)
        m_shelf = make_mat('mat_shelf', '#A47148', roughness=0.50, metallic=0.02)
        m_accent = make_mat('mat_accent', '#3F7D4C', roughness=0.45, metallic=0.04)
        m_door = make_mat('mat_door', '#6F452B', roughness=0.54, metallic=0.02)

    mats = [m_primary, m_shelf, m_accent, m_door]

    # Plinth base
    add_box(bm, 1.66, 0.54, 0.06, (0, 0, 0.03), mat_idx=3)
    # Lower cabinet box (z = 0.06..0.72)
    add_box(bm, 1.64, 0.52, 0.66, (0, 0.01, 0.39), mat_idx=0)
    # Lower front double doors (-Y front)
    add_box(bm, 0.76, 0.03, 0.58, (-0.40, -0.255, 0.39), mat_idx=3)
    add_box(bm, 0.76, 0.03, 0.58, (0.40, -0.255, 0.39), mat_idx=3)
    # Door handles
    add_box(bm, 0.03, 0.03, 0.14, (-0.08, -0.28, 0.42), mat_idx=2)
    add_box(bm, 0.03, 0.03, 0.14, (0.08, -0.28, 0.42), mat_idx=2)

    # Countertop ledge at z = 0.73
    add_box(bm, 1.70, 0.58, 0.04, (0, -0.01, 0.73), mat_idx=1)

    # Upper open display frame (z = 0.75..1.88, -Y is completely open!)
    # Back panel (+Y = +0.25)
    add_box(bm, 1.64, 0.04, 1.13, (0, 0.25, 1.315), mat_idx=0)
    # Left & Right side walls
    add_box(bm, 0.06, 0.50, 1.13, (-0.79, 0.01, 1.315), mat_idx=0)
    add_box(bm, 0.06, 0.50, 1.13, (0.79, 0.01, 1.315), mat_idx=0)
    # Top cornice
    add_box(bm, 1.72, 0.58, 0.07, (0, -0.01, 1.895), mat_idx=0)

    # Two open interior shelves (z = 1.155, 1.585) -> plus countertop (0.73) = 3 open apparatus tiers!
    for sz in (1.155, 1.585):
        add_box(bm, 1.52, 0.46, 0.035, (0, 0.01, sz), mat_idx=1)
        if variant_key == 'cupboard_scifi':
            add_box(bm, 1.52, 0.018, 0.018, (0, -0.22, sz), mat_idx=2)

    # Variant-specific architectural accents (all keeping -Y open!)
    if variant_key == 'cupboard_gothic':
        # Gold corner finials + gothic front upper arch trim
        for sx in (-0.74, 0.74):
            add_cyl(bm, 0.05, 0.008, 0.16, 12, (sx, -0.20, 2.00), mat_idx=2)
            add_box(bm, 0.05, 0.04, 1.10, (sx * 1.02, -0.245, 1.31), mat_idx=3)
        add_box(bm, 1.56, 0.04, 0.07, (0, -0.245, 1.83), mat_idx=2)
    elif variant_key == 'cupboard_scifi':
        # Glowing cyan vertical bio-tubes flanking the open display bay
        for sx in (-0.82, 0.82):
            add_cyl(bm, 0.055, 0.055, 1.08, 16, (sx, -0.23, 1.31), mat_idx=2)
            add_cyl(bm, 0.07, 0.07, 0.06, 16, (sx, -0.23, 0.77), mat_idx=3)
            add_cyl(bm, 0.07, 0.07, 0.06, 16, (sx, -0.23, 1.85), mat_idx=3)
    else:
        # Botanical crown leaf crest + slatted side trims
        add_box(bm, 1.58, 0.04, 0.06, (0, -0.24, 1.84), mat_idx=2)
        for sx in (-0.52, 0.0, 0.52):
            add_box(bm, 0.18, 0.05, 0.08, (sx, -0.24, 1.94), mat_idx=2)
        for sz in (0.95, 1.35, 1.72):
            for sx in (-0.83, 0.83):
                add_box(bm, 0.02, 0.36, 0.05, (sx, 0.01, sz), mat_idx=2)

    mesh = bpy.data.meshes.new(variant_key)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(variant_key, mesh)
    bpy.context.collection.objects.link(obj)
    for m in mats:
        obj.data.materials.append(m)
    return obj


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
    cam.rotation_euler = (center - cam.location).to_track_quat('-Z', 'Y').to_euler()
    for lobj in (key, fill, rim):
        lobj.rotation_euler = (center - lobj.location).to_track_quat('-Z', 'Y').to_euler()


def main():
    variants = [
        ('cupboard_gothic', 'cupboard_cupboard_2.png'),
        ('cupboard_scifi', 'cupboard_cupboard_3.png'),
        ('cupboard_botanical', 'cupboard_cupboard_4.png')
    ]
    for key, thumb_name in variants:
        clear_scene()
        obj = build_cupboard_variant(key)
        glb_path = os.path.join(MODELS_DIR, f'{key}.glb')
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.export_scene.gltf(
            filepath=glb_path,
            export_format='GLB',
            use_selection=True,
            export_apply=True
        )
        setup_studio_camera_and_lights(obj)
        bpy.context.scene.render.filepath = os.path.join(THUMBS_DIR, thumb_name)
        bpy.ops.render.render(write_still=True)
        print('Rebuilt:', key, '->', thumb_name)


if __name__ == '__main__':
    main()
