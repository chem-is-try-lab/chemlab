"""
Headless Blender 4.3 renderer for:
- 6 all-girl hairstyle bust portraits (assets/previews/hair_<id>.png)
- 4 basic lab coat torso portraits (assets/previews/coat_<id>.png)
Uses host.glb with HairStyle_<id> and CoatStyle_<id> visibility toggled, transparent background, 3-point soft portrait lighting.

Run from project root:
  blender --background --factory-startup --python-exit-code 1 --python blender_assets/render_hair_previews.py
"""
import bpy
from mathutils import Vector
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HOST_GLB = ROOT / 'assets' / 'models' / 'host.glb'
OUT_DIR = ROOT / 'assets' / 'previews'
OUT_DIR.mkdir(parents=True, exist_ok=True)

HAIR_STYLES = ['bob', 'ponytail', 'bun', 'wavy', 'pigtails', 'braid']
COAT_STYLES = ['classic', 'ribbon', 'cardigan', 'blazer']


def setup_engine(scene):
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    scene.render.resolution_x = 256
    scene.render.resolution_y = 256
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    if 'AgX' in [i.identifier for i in scene.view_settings.bl_rna.properties['view_transform'].enum_items]:
        scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = -0.18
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
                    break
            except Exception:
                continue
    except Exception:
        scene.cycles.device = 'CPU'


def add_area(name, loc, target, energy, size, color=(1, 1, 1)):
    ld = bpy.data.lights.new(name, type='AREA')
    ld.energy = energy
    ld.size = size
    ld.color = color
    ob = bpy.data.objects.new(name, ld)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
    return ob


def set_group_vis(all_objs, prefix, active_name):
    for ob in all_objs:
        if ob.name.startswith(prefix):
            vis = ob.name == active_name
            ob.hide_render = not vis
            ob.hide_viewport = not vis
            for ch in ob.children_recursive:
                ch.hide_render = not vis
                ch.hide_viewport = not vis


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    setup_engine(scene)

    bpy.ops.import_scene.gltf(filepath=str(HOST_GLB))
    all_objs = list(scene.objects)

    for ob in all_objs:
        if ob.type != 'MESH':
            continue
        for slot in ob.material_slots:
            if slot.material and slot.material.name == 'mat_hair' and slot.material.use_nodes:
                bsdf = slot.material.node_tree.nodes.get('Principled BSDF')
                if bsdf:
                    bsdf.inputs['Base Color'].default_value = (0.16, 0.06, 0.03, 1.0)
                    bsdf.inputs['Roughness'].default_value = 0.52

    target_head = Vector((0.0, 0.0, 1.04))
    add_area('Key', (-1.4, -1.6, 1.85), target_head, 72.0, 1.8, (1.0, 0.94, 0.86))
    add_area('Fill', (1.6, -1.2, 1.35), target_head, 36.0, 2.0, (0.84, 0.92, 1.0))
    add_area('Rim', (0.3, 1.6, 1.90), target_head, 40.0, 1.6, (1.0, 0.96, 0.90))

    cam_d = bpy.data.cameras.new('PortraitCam')
    cam_d.lens = 56
    cam = bpy.data.objects.new('PortraitCam', cam_d)
    bpy.context.collection.objects.link(cam)
    scene.camera = cam

    # 1. Render 6 all-girl hairstyle bust portraits (classic coat visible)
    cam.location = (0.36, -2.10, 1.24)
    cam.rotation_euler = (target_head - cam.location).to_track_quat('-Z', 'Y').to_euler()
    set_group_vis(all_objs, 'CoatStyle_', 'CoatStyle_classic')
    for style in HAIR_STYLES:
        set_group_vis(all_objs, 'HairStyle_', f'HairStyle_{style}')
        out = OUT_DIR / f'hair_{style}.png'
        scene.render.filepath = str(out)
        bpy.ops.render.render(write_still=True)
        print(f'Rendered {out}')

    # 2. Render 4 basic lab coat torso portraits (bob hair visible, tighter torso framing)
    target_coat = Vector((0.0, 0.0, 0.44))
    cam.location = (0.28, -1.52, 0.62)
    cam.rotation_euler = (target_coat - cam.location).to_track_quat('-Z', 'Y').to_euler()
    set_group_vis(all_objs, 'HairStyle_', 'HairStyle_bob')
    for coat in COAT_STYLES:
        set_group_vis(all_objs, 'CoatStyle_', f'CoatStyle_{coat}')
        out = OUT_DIR / f'coat_{coat}.png'
        scene.render.filepath = str(out)
        bpy.ops.render.render(write_still=True)
        print(f'Rendered {out}')


main()
