"""
Headless Blender 4.3 Starter Lab Preview Renderer for Luminous Chem Lab.
Renders 6 crisp 640x400 PNGs (assets/previews/starter_<id>.png) showing each of the
6 genuinely different starter lab styles from the enclosed interior camera angle.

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
STOOL_GLB = ROOT / 'assets' / 'models' / 'f01.glb'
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


# Keep wallStyle / floorStyle / benchPose synchronized with config/starterLabs.js
STYLES = [
    {
        'id': 'classic',
        'wall': '#E6D9C3',
        'floor': '#B88350',
        'trim': '#8A5834',
        'wood': '#AD7443',
        'rug': '#6BA890',
        'sky': '#8ED0F8',
        'bench': {'x': 4.0, 'z': 2.6, 'rot': 0},
    },
    {
        'id': 'greenhouse',
        'wall': '#CCE4D7',
        'floor': '#D7CCB4',
        'trim': '#6E8E6B',
        'wood': '#82A67E',
        'rug': '#5C9680',
        'sky': '#9CE0C8',
        'bench': {'x': 1.15, 'z': 3.65, 'rot': 90},
    },
    {
        'id': 'cleanroom',
        'wall': '#DCEFE9',
        'floor': '#C8DAE3',
        'trim': '#6F889B',
        'wood': '#8DA5B8',
        'rug': '#64A4CE',
        'sky': '#B8E4FA',
        'bench': {'x': 6.2, 'z': 1.5, 'rot': 0},
    },
    {
        'id': 'apothecary',
        'wall': '#C89270',
        'floor': '#8F5F3D',
        'trim': '#573624',
        'wood': '#7A4C32',
        'rug': '#D47E66',
        'sky': '#FFD8AD',
        'bench': {'x': 2.6, 'z': 2.35, 'rot': 15},
    },
    {
        'id': 'observatory',
        'wall': '#25345C',
        'floor': '#545E78',
        'trim': '#75689B',
        'wood': '#4D4773',
        'rug': '#5D7CA8',
        'sky': '#273D73',
        'bench': {'x': 4.0, 'z': 1.75, 'rot': 0},
    },
    {
        'id': 'marine',
        'wall': '#EAE3D3',
        'floor': '#D4C7AE',
        'trim': '#5A8194',
        'wood': '#7B9EB0',
        'rug': '#64A4CE',
        'sky': '#7CD2F5',
        'bench': {'x': 1.35, 'z': 4.95, 'rot': 270},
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
    scene.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in scene.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Standard'
    scene.view_settings.exposure = 0.05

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


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SHELL_GLB))

    # Import hero Bench into its own parent container
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(BENCH_GLB))
    bench_root = bpy.data.objects.new('PreviewBench', None)
    bpy.context.collection.objects.link(bench_root)
    for ob in set(bpy.data.objects) - before:
        if ob.parent is None and ob != bench_root:
            ob.parent = bench_root

    # Interior PerspectiveCamera matching Three.js enclosed room framing
    # Three.js pos=(0, 4.10, 7.25) -> Blender pos=(0, -7.25, 4.10)
    # Three.js tgt=(0, 0.92, -1.15) -> Blender tgt=(0, 1.15, 0.92)
    cam_data = bpy.data.cameras.new('InteriorCam')
    cam_data.type = 'PERSP'
    cam_data.lens = 30.0
    cam_data.clip_start = 0.1
    cam_data.clip_end = 50.0
    cam_ob = bpy.data.objects.new('InteriorCam', cam_data)
    bpy.context.collection.objects.link(cam_ob)
    cam_pos = Vector((0.0, -7.25, 4.10))
    cam_tgt = Vector((0.0, 1.15, 0.92))
    cam_ob.location = cam_pos
    cam_ob.rotation_euler = (cam_tgt - cam_pos).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = cam_ob

    # Studio interior lighting (key sunlight from left window + soft interior fill)
    sun_d = bpy.data.lights.new('SunKey', type='SUN')
    sun_d.energy = 3.2
    sun_d.color = (1.0, 0.94, 0.84)
    sun_o = bpy.data.objects.new('SunKey', sun_d)
    bpy.context.collection.objects.link(sun_o)
    sun_o.location = (-8.5, -1.5, 6.2)
    sun_o.rotation_euler = (Vector((0.5, 0.2, 0.0)) - sun_o.location).to_track_quat('-Z', 'Y').to_euler()

    # Disable shadow casting on Ceiling & Back/Right/Front walls so window sunlight enters freely
    for ob in bpy.data.objects:
        if ob.type == 'MESH' and any(k in ob.name for k in ('LabCeiling', 'BackWall', 'RightWall', 'FrontWall', 'WindowGlass', 'WindowSky')):
            ob.visible_shadow = False

    fill_d = bpy.data.lights.new('RoomFill', type='AREA')
    fill_d.energy = 155.0
    fill_d.size = 7.5
    fill_d.color = (0.90, 0.95, 1.0)
    fill_o = bpy.data.objects.new('RoomFill', fill_d)
    bpy.context.collection.objects.link(fill_o)
    fill_o.location = (1.2, -3.5, 3.85)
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
        set_mat_color('mat_window_sky', st['sky'], emissive=0.65)

        b = st['bench']
        rot_deg = b['rot']
        rotated = rot_deg in (90, 270)
        bw = 1.0 if rotated else 2.0
        bd = 2.0 if rotated else 1.0
        # Three.js (x+w/2-5, 0, z+d/2-5) -> Blender (x+w/2-5, -(z+d/2-5), 0)
        bx = b['x'] + bw / 2.0 - 5.0
        by = -(b['z'] + bd / 2.0 - 5.0)
        bench_root.location = (bx, by, 0.0)
        bench_root.rotation_euler = (0.0, 0.0, math.radians(-rot_deg))

        out_path = OUT_DIR / f'starter_{sid}.png'
        bpy.context.scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)

    print(f'Rendered {len(STYLES)} starter lab previews into {OUT_DIR}')


main()
