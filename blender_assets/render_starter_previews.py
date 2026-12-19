"""
Headless Blender 4.3 Starter Lab Preview Renderer for Luminous Chem Lab.
Renders 6 crisp 640x400 PNGs (assets/previews/starter_<id>.png) showing each of the
6 totally different room architectures with synchronized benchPose & tapPose.

Run from project root:
  blender --background --factory-startup --python-exit-code 1 --python blender_assets/render_starter_previews.py
"""
import math
import bpy
from mathutils import Vector
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SHELL_GLB = ROOT / 'assets' / 'models' / 'lab_shell.glb'
BENCH_GLB = ROOT / 'assets' / 'models' / 'bench.glb'
TAP_GLB = ROOT / 'assets' / 'models' / 'tap.glb'
OUT_DIR = ROOT / 'assets' / 'previews'
OUT_DIR.mkdir(parents=True, exist_ok=True)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_rgba(hex_str):
    h = str(hex_str).lstrip('#')
    r = srgb_to_linear(int(h[0:2], 16) / 255.0)
    g = srgb_to_linear(int(h[2:4], 16) / 255.0)
    b = srgb_to_linear(int(h[4:6], 16) / 255.0)
    return (r, g, b, 1.0)


# Synchronized with config/starterLabs.js
STYLES = [
    {
        'id': 'classic',
        'wall': '#D1BEA0',
        'floor': '#9E6B3E',
        'trim': '#6E4224',
        'wood': '#8F5B32',
        'rug': '#4F8F77',
        'sky': '#78BDF2',
        'bench': {'x': 3.8, 'z': 2.35, 'rot': 0},
        'tap': {'x': 7.4, 'z': 0.65, 'rot': 0},
    },
    {
        'id': 'greenhouse',
        'wall': '#A3C9B4',
        'floor': '#B3A68A',
        'trim': '#526F4F',
        'wood': '#698A65',
        'rug': '#4A826C',
        'sky': '#8ED8BC',
        'bench': {'x': 1.45, 'z': 3.15, 'rot': 90},
        'tap': {'x': 7.8, 'z': 2.05, 'rot': 270},
    },
    {
        'id': 'cleanroom',
        'wall': '#B8D0D8',
        'floor': '#99B2BE',
        'trim': '#526A7C',
        'wood': '#6C879B',
        'rug': '#4E8FB8',
        'sky': '#9AD5F5',
        'bench': {'x': 5.55, 'z': 1.65, 'rot': 0},
        'tap': {'x': 1.25, 'z': 0.65, 'rot': 0},
    },
    {
        'id': 'apothecary',
        'wall': '#9E684B',
        'floor': '#6F462B',
        'trim': '#452819',
        'wood': '#5E3923',
        'rug': '#B25C46',
        'sky': '#EAB985',
        'bench': {'x': 3.1, 'z': 2.45, 'rot': 15},
        'tap': {'x': 1.0, 'z': 1.1, 'rot': 90},
    },
    {
        'id': 'observatory',
        'wall': '#1D294D',
        'floor': '#464F6B',
        'trim': '#605485',
        'wood': '#3E3960',
        'rug': '#486896',
        'sky': '#1E3160',
        'bench': {'x': 3.9, 'z': 2.25, 'rot': 0},
        'tap': {'x': 7.75, 'z': 1.05, 'rot': 270},
    },
    {
        'id': 'marine',
        'wall': '#C8C2B0',
        'floor': '#AD9E85',
        'trim': '#3F6578',
        'wood': '#5D8092',
        'rug': '#4A89B0',
        'sky': '#60BCE8',
        'bench': {'x': 1.65, 'z': 4.15, 'rot': 270},
        'tap': {'x': 7.5, 'z': 0.75, 'rot': 0},
    },
]


def setup_render(scene):
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 28
    scene.cycles.use_denoising = True
    try:
        scene.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    scene.render.resolution_x = 640
    scene.render.resolution_y = 400
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    if 'AgX' in [i.identifier for i in scene.view_settings.bl_rna.properties['view_transform'].enum_items]:
        scene.view_settings.view_transform = 'AgX'
    scene.view_settings.exposure = -0.10

    used_gpu = False
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        for backend in ('METAL', 'CUDA', 'OPTIX', 'HIP'):
            try:
                prefs.compute_device_type = backend
                prefs.get_devices()
                devs = [d for d in prefs.devices if d.type != 'CPU']
                if devs:
                    for d in prefs.devices:
                        d.use = True
                    scene.cycles.device = 'GPU'
                    used_gpu = True
                    break
            except Exception:
                continue
    except Exception:
        used_gpu = False
    if not used_gpu:
        scene.cycles.device = 'CPU'


def set_mat_color(name, hex_col, emissive=0.0):
    mat = bpy.data.materials.get(name)
    if not mat or not mat.use_nodes:
        return
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    if not bsdf:
        return
    rgba = hex_rgba(hex_col)
    bsdf.inputs['Base Color'].default_value = rgba
    if emissive > 0 and 'Emission Color' in bsdf.inputs:
        bsdf.inputs['Emission Color'].default_value = rgba
        bsdf.inputs['Emission Strength'].default_value = emissive


def import_under(glb_path, name):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    holder = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(holder)
    for ob in set(bpy.data.objects) - before:
        if ob.parent is None and ob != holder:
            ob.parent = holder
    return holder


def place_item(holder, pose, base_w=2.0, base_d=1.0):
    rot_deg = pose['rot']
    rotated = rot_deg in (90, 270)
    bw = base_d if rotated else base_w
    bd = base_w if rotated else base_d
    bx = pose['x'] + bw / 2.0 - 5.0
    by = -(pose['z'] + bd / 2.0 - 5.0)
    holder.location = (bx, by, 0.0)
    holder.rotation_euler = (0.0, 0.0, math.radians(-rot_deg))


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SHELL_GLB))

    bench_root = import_under(BENCH_GLB, 'PreviewBench')
    tap_root = import_under(TAP_GLB, 'PreviewTap')

    # Zoomed-out overview camera matching room.js DEFAULT_CAM_POS / DEFAULT_TARGET
    cam_data = bpy.data.cameras.new('InteriorCam')
    cam_data.type = 'PERSP'
    cam_data.lens = 25.0
    cam_data.clip_start = 0.1
    cam_data.clip_end = 50.0
    cam_ob = bpy.data.objects.new('InteriorCam', cam_data)
    bpy.context.collection.objects.link(cam_ob)
    cam_pos = Vector((0.0, -8.65, 4.48))
    cam_tgt = Vector((0.0, 0.85, 0.88))
    cam_ob.location = cam_pos
    cam_ob.rotation_euler = (cam_tgt - cam_pos).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam_ob

    sun_d = bpy.data.lights.new('SunKey', type='SUN')
    sun_d.energy = 3.0
    sun_d.color = (1.0, 0.92, 0.80)
    sun_o = bpy.data.objects.new('SunKey', sun_d)
    bpy.context.collection.objects.link(sun_o)
    sun_o.location = (-8.5, -1.5, 6.2)
    sun_o.rotation_euler = (Vector((0.5, 0.2, 0.0)) - sun_o.location).to_track_quat('-Z', 'Y').to_euler()

    for ob in bpy.data.objects:
        if ob.type == 'MESH' and any(k in ob.name for k in ('LabCeiling', 'BackWall', 'RightWall', 'FrontWall', 'WindowGlass', 'WindowSky')):
            ob.visible_shadow = False

    fill_d = bpy.data.lights.new('RoomFill', type='AREA')
    fill_d.energy = 140.0
    fill_d.size = 7.5
    fill_d.color = (0.88, 0.94, 1.0)
    fill_o = bpy.data.objects.new('RoomFill', fill_d)
    bpy.context.collection.objects.link(fill_o)
    fill_o.location = (1.2, -3.5, 4.10)
    fill_o.rotation_euler = (Vector((0.0, 0.5, 0.5)) - fill_o.location).to_track_quat('-Z', 'Y').to_euler()

    setup_render(bpy.context.scene)

    accent_roots = [ob for ob in bpy.data.objects if ob.name.startswith('StyleAccents_')]

    def set_tree_visible(ob, vis):
        ob.hide_render = not vis
        ob.hide_viewport = not vis
        for ch in ob.children:
            set_tree_visible(ch, vis)

    for st in STYLES:
        sid = st['id']
        for ar in accent_roots:
            set_tree_visible(ar, ar.name == f'StyleAccents_{sid}')

        set_mat_color('mat_wall', st['wall'])
        set_mat_color('mat_floor', st['floor'])
        set_mat_color('mat_trim', st['trim'])
        set_mat_color('mat_wood', st['wood'])
        set_mat_color('mat_rug', st['rug'])
        set_mat_color('mat_window_sky', st['sky'], emissive=0.62)

        place_item(bench_root, st['bench'], 2.0, 1.0)
        place_item(tap_root, st['tap'], 1.0, 1.0)

        out_path = OUT_DIR / f'starter_{sid}.png'
        bpy.context.scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)

    print(f'Rendered {len(STYLES)} starter lab previews into {OUT_DIR}')


main()
