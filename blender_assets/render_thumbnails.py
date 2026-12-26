"""
Headless Blender 4.3 Batch 3D Thumbnail Renderer for ChemLab.
Renders 512x512 transparent PNG thumbnails into assets/thumbnails/{item_id}_{variant_id}.png
using a 45-degree isometric orthographic camera, 3-point soft studio lighting, and Metal GPU Cycles
with OpenImageDenoise (falling back cleanly to EEVEE Next / CPU if unavailable).

Run from project root:
  blender --background --factory-startup --python-exit-code 1 --python blender_assets/render_thumbnails.py
"""
import json
import math
import os
import bpy
from mathutils import Vector
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CATALOG_PATH = ROOT / 'config' / 'catalog.json'
OUT_DIR = ROOT / 'assets' / 'thumbnails'
OUT_DIR.mkdir(parents=True, exist_ok=True)


def srgb_to_linear_channel(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_linear_rgba(hex_str):
    h = str(hex_str or '#CCCCCC').lstrip('#')
    if len(h) == 3:
        h = ''.join(ch * 2 for ch in h)
    r = srgb_to_linear_channel(int(h[0:2], 16) / 255.0)
    g = srgb_to_linear_channel(int(h[2:4], 16) / 255.0)
    b = srgb_to_linear_channel(int(h[4:6], 16) / 255.0)
    return (r, g, b, 1.0)


def setup_render_engine(scene):
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in scene.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Standard'
    scene.view_settings.exposure = -0.22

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
                    print(f'Thumbnails using GPU via {backend}')
                    break
            except Exception:
                continue
    except Exception:
        used_gpu = False
    if not used_gpu:
        scene.cycles.device = 'CPU'
        print('Thumbnails using CPU')


def add_area_light(name, loc, target, energy, size, color=(1.0, 1.0, 1.0)):
    ld = bpy.data.lights.new(name=name, type='AREA')
    ld.energy = energy
    ld.size = size
    ld.color = color
    ob = bpy.data.objects.new(name, ld)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    direction = Vector(target) - Vector(loc)
    ob.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    return ob


def setup_studio(center, radius):
    # Warm 3-point studio lighting calibrated around item center
    dist = max(1.8, radius * 2.8)
    add_area_light(
        'KeyLight',
        (center.x - dist * 0.9, center.y - dist * 0.8, center.z + dist * 1.15),
        center,
        energy=135 * (dist / 2.5) ** 2,
        size=dist * 0.9,
        color=(1.0, 0.95, 0.86),
    )
    add_area_light(
        'FillLight',
        (center.x + dist * 1.0, center.y - dist * 0.6, center.z + dist * 0.55),
        center,
        energy=60 * (dist / 2.5) ** 2,
        size=dist * 1.2,
        color=(0.86, 0.94, 1.0),
    )
    add_area_light(
        'RimLight',
        (center.x + dist * 0.4, center.y + dist * 1.1, center.z + dist * 0.9),
        center,
        energy=55 * (dist / 2.5) ** 2,
        size=dist * 0.8,
        color=(1.0, 0.96, 0.90),
    )

    world = bpy.data.worlds.new('StudioWorld')
    bpy.context.scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs['Color'].default_value = (0.98, 0.95, 0.90, 1.0)
        bg.inputs['Strength'].default_value = 0.42

    # 45-degree isometric orthographic camera
    cam_data = bpy.data.cameras.new('IsoCam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = max(0.55, radius * 2.05)
    cam_data.clip_start = 0.05
    cam_data.clip_end = 100.0
    cam_ob = bpy.data.objects.new('IsoCam', cam_data)
    bpy.context.collection.objects.link(cam_ob)

    cam_dir = Vector((1.0, -1.0, 0.92)).normalized()
    cam_ob.location = center + cam_dir * (max(3.0, radius * 6.0))
    cam_ob.rotation_euler = (-cam_dir).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam_ob


def compute_scene_bounds(meshes):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    mn = Vector((1e9, 1e9, 1e9))
    mx = Vector((-1e9, -1e9, -1e9))
    for ob in meshes:
        ev = ob.evaluated_get(depsgraph)
        for corner in ev.bound_box:
            wc = ev.matrix_world @ Vector(corner)
            mn.x = min(mn.x, wc.x)
            mn.y = min(mn.y, wc.y)
            mn.z = min(mn.z, wc.z)
            mx.x = max(mx.x, wc.x)
            mx.y = max(mx.y, wc.y)
            mx.z = max(mx.z, wc.z)
    center = (mn + mx) * 0.5
    span = mx - mn
    radius = max(0.28, span.length * 0.44)
    return center, radius


def apply_variant_overrides(overrides):
    for mat_name, props in (overrides or {}).items():
        mat = bpy.data.materials.get(mat_name)
        if not mat or not mat.use_nodes:
            continue
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        if not bsdf:
            continue
        if 'color' in props:
            bsdf.inputs['Base Color'].default_value = hex_to_linear_rgba(props['color'])
        if 'emissive' in props and 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = hex_to_linear_rgba(props['emissive'])
        if 'emissiveIntensity' in props and 'Emission Strength' in bsdf.inputs:
            bsdf.inputs['Emission Strength'].default_value = float(props['emissiveIntensity']) * 0.28
        if 'roughness' in props and 'Roughness' in bsdf.inputs:
            bsdf.inputs['Roughness'].default_value = float(props['roughness'])
        if 'metalness' in props and 'Metallic' in bsdf.inputs:
            bsdf.inputs['Metallic'].default_value = float(props['metalness'])


def main():
    items = json.loads(CATALOG_PATH.read_text('utf-8'))
    only_raw = os.environ.get('ONLY_ITEMS', '').strip()
    only_set = {x.strip() for x in only_raw.split(',') if x.strip()} if only_raw else None
    rendered = 0
    for item in items:
        if only_set is not None and item['item_id'] not in only_set:
            continue
        glb_rel = item.get('glbUrl')
        if not glb_rel:
            continue
        glb_path = ROOT / glb_rel.lstrip('/')
        if not glb_path.exists():
            print(f'Skipping missing GLB: {glb_path}')
            continue

        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=str(glb_path))

        meshes = [ob for ob in bpy.context.scene.objects if ob.type == 'MESH']
        if not meshes:
            continue

        setup_render_engine(bpy.context.scene)
        center, radius = compute_scene_bounds(meshes)
        setup_studio(center, radius)

        loaded_glb = None
        for variant in item.get('variants', []):
            out_file = OUT_DIR / f"{item['item_id']}_{variant['variant_id']}.png"
            if os.environ.get('ONLY_MISSING') == '1' and out_file.exists() and out_file.stat().st_size > 500:
                continue
            v_glb = variant.get('variantMaterialOverrides', {}).get('glbUrl') or glb_rel
            if v_glb != loaded_glb:
                v_path = ROOT / v_glb.lstrip('/')
                if not v_path.exists():
                    continue
                bpy.ops.wm.read_factory_settings(use_empty=True)
                bpy.ops.import_scene.gltf(filepath=str(v_path))
                meshes = [ob for ob in bpy.context.scene.objects if ob.type == 'MESH']
                if not meshes:
                    continue
                setup_render_engine(bpy.context.scene)
                center, radius = compute_scene_bounds(meshes)
                setup_studio(center, radius)
                loaded_glb = v_glb
            apply_variant_overrides(variant.get('variantMaterialOverrides', {}))
            bpy.context.scene.render.filepath = str(out_file)
            bpy.ops.render.render(write_still=True)
            rendered += 1

    print(f'Rendered {rendered} 512x512 PNG thumbnails into {OUT_DIR}')


main()
