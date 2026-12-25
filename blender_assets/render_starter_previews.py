"""
Headless Blender 4.3 Starter & Shop Lab Preview Renderer for STAR CHEMLAB.
Renders 16 crisp 640x400 3D PNGs (assets/previews/starter_<id>.png) showing every
8 starter + 8 shop preset architecture with its exact high-contrast palette and layout.

Run from project root:
  /Applications/Blender.app/Contents/MacOS/Blender --background --factory-startup --python-exit-code 1 --python blender_assets/render_starter_previews.py
"""
import math
import bpy
from mathutils import Vector
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SHELL_GLB = ROOT / 'assets' / 'models' / 'lab_shell.glb'
BENCH_GLB = ROOT / 'assets' / 'models' / 'bench.glb'
TAP_GLB = ROOT / 'assets' / 'models' / 'tap.glb'
CUPBOARD_GLB = ROOT / 'assets' / 'models' / 'cupboard.glb'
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


# Synchronized with config/starterLabs.js (8 Starters + 8 Shop Styles)
STYLES = [
    # --- 8 Free Starters ---
    {
        'id': 'classic', 'accent': 'classic',
        'wall': '#D4C4AA', 'floor': '#9D683A', 'trim': '#7A4520', 'wood': '#9C6234', 'rug': '#68A18D', 'sky': '#78BDF2',
        'bench': {'x': 4.0, 'z': 2.6, 'rot': 0}, 'tap': {'x': 7.6, 'z': 0.7, 'rot': 0}, 'cup': {'x': 0.85, 'z': 0.35, 'rot': 0}
    },
    {
        'id': 'greenhouse', 'accent': 'greenhouse',
        'wall': '#B6CBB7', 'floor': '#9BB09E', 'trim': '#4CA868', 'wood': '#7BC98E', 'rug': '#899964', 'sky': '#8ED8BC',
        'bench': {'x': 1.5, 'z': 3.4, 'rot': 90}, 'tap': {'x': 7.8, 'z': 2.1, 'rot': 270}, 'cup': {'x': 4.1, 'z': 0.35, 'rot': 0}
    },
    {
        'id': 'cleanroom', 'accent': 'cleanroom',
        'wall': '#CBE2DA', 'floor': '#E7E3DC', 'trim': '#94A3B8', 'wood': '#F1F5F9', 'rug': '#7DAECA', 'sky': '#B8E4FA',
        'bench': {'x': 5.7, 'z': 1.85, 'rot': 0}, 'tap': {'x': 1.25, 'z': 0.65, 'rot': 0}, 'cup': {'x': 0.35, 'z': 3.6, 'rot': 90}
    },
    {
        'id': 'apothecary', 'accent': 'apothecary',
        'wall': '#B07050', 'floor': '#6C4B33', 'trim': '#5E2918', 'wood': '#8C3E27', 'rug': '#9F5870', 'sky': '#EAB985',
        'bench': {'x': 3.4, 'z': 4.1, 'rot': 0}, 'tap': {'x': 1.0, 'z': 1.1, 'rot': 90}, 'cup': {'x': 6.8, 'z': 0.35, 'rot': 0}
    },
    {
        'id': 'observatory', 'accent': 'observatory',
        'wall': '#28375E', 'floor': '#464F6B', 'trim': '#4F46E5', 'wood': '#312E81', 'rug': '#5B6E9E', 'sky': '#1E3160',
        'bench': {'x': 6.2, 'z': 3.5, 'rot': 270}, 'tap': {'x': 7.75, 'z': 1.05, 'rot': 270}, 'cup': {'x': 0.75, 'z': 0.35, 'rot': 0}
    },
    {
        'id': 'marine', 'accent': 'marine',
        'wall': '#28375E', 'floor': '#96B7CE', 'trim': '#0284C7', 'wood': '#0E7490', 'rug': '#4E9599', 'sky': '#60BCE8',
        'bench': {'x': 1.65, 'z': 4.15, 'rot': 270}, 'tap': {'x': 7.5, 'z': 0.75, 'rot': 0}, 'cup': {'x': 3.8, 'z': 0.30, 'rot': 0}
    },
    {
        'id': 'gold_vault', 'accent': 'apothecary',
        'wall': '#2B5B4E', 'floor': '#6C4B33', 'trim': '#F59E0B', 'wood': '#1B4332', 'rug': '#C69B42', 'sky': '#FDE68A',
        'bench': {'x': 5.4, 'z': 4.2, 'rot': 0}, 'tap': {'x': 1.0, 'z': 0.75, 'rot': 0}, 'cup': {'x': 7.5, 'z': 0.45, 'rot': 0}
    },
    {
        'id': 'copper_earth', 'accent': 'classic',
        'wall': '#CA9474', 'floor': '#7A8B9C', 'trim': '#C8734A', 'wood': '#475569', 'rug': '#D97762', 'sky': '#FDBA74',
        'bench': {'x': 1.8, 'z': 2.2, 'rot': 90}, 'tap': {'x': 7.4, 'z': 3.2, 'rot': 270}, 'cup': {'x': 4.6, 'z': 0.35, 'rot': 0}
    },
    # --- 8 Shop Premium Styles ---
    {
        'id': 'nordic_glass', 'accent': 'cleanroom',
        'wall': '#C8CDD3', 'floor': '#4C382B', 'trim': '#64748B', 'wood': '#94A3B8', 'rug': '#8B9BA8', 'sky': '#CBD5E1',
        'bench': {'x': 1.6, 'z': 3.6, 'rot': 90}, 'tap': {'x': 7.5, 'z': 0.7, 'rot': 0}, 'cup': {'x': 4.5, 'z': 0.35, 'rot': 0}
    },
    {
        'id': 'kyoto_zen', 'accent': 'greenhouse',
        'wall': '#EBD0DA', 'floor': '#D6CBB8', 'trim': '#EC4899', 'wood': '#D6CBB8', 'rug': '#C98492', 'sky': '#FBCFE8',
        'bench': {'x': 4.2, 'z': 3.8, 'rot': 0}, 'tap': {'x': 1.1, 'z': 0.7, 'rot': 0}, 'cup': {'x': 7.4, 'z': 0.35, 'rot': 0}
    },
    {
        'id': 'cyber_quantum', 'accent': 'observatory',
        'wall': '#374151', 'floor': '#64748B', 'trim': '#06B6D4', 'wood': '#1E293B', 'rug': '#5B6E9E', 'sky': '#0891B2',
        'bench': {'x': 6.0, 'z': 3.2, 'rot': 270}, 'tap': {'x': 1.2, 'z': 1.2, 'rot': 90}, 'cup': {'x': 3.8, 'z': 0.35, 'rot': 0}
    },
    {
        'id': 'art_deco', 'accent': 'apothecary',
        'wall': '#7C3F44', 'floor': '#6C4B33', 'trim': '#FBBF24', 'wood': '#7F1D1D', 'rug': '#C69B42', 'sky': '#FDE68A',
        'bench': {'x': 3.6, 'z': 2.3, 'rot': 0}, 'tap': {'x': 7.6, 'z': 3.4, 'rot': 270}, 'cup': {'x': 0.85, 'z': 0.35, 'rot': 0}
    },
    {
        'id': 'steampunk_brass', 'accent': 'apothecary',
        'wall': '#CA9474', 'floor': '#593425', 'trim': '#D97706', 'wood': '#593425', 'rug': '#D97762', 'sky': '#FDBA74',
        'bench': {'x': 2.0, 'z': 1.9, 'rot': 0}, 'tap': {'x': 7.4, 'z': 0.65, 'rot': 0}, 'cup': {'x': 0.45, 'z': 4.2, 'rot': 90}
    },
    {
        'id': 'crystal_cavern', 'accent': 'observatory',
        'wall': '#3B4268', 'floor': '#D8B8BC', 'trim': '#A855F7', 'wood': '#3B4268', 'rug': '#C7B7DE', 'sky': '#7C3AED',
        'bench': {'x': 2.4, 'z': 4.2, 'rot': 0}, 'tap': {'x': 7.6, 'z': 1.2, 'rot': 270}, 'cup': {'x': 5.2, 'z': 0.35, 'rot': 0}
    },
    {
        'id': 'paris_atelier', 'accent': 'classic',
        'wall': '#B8CFE2', 'floor': '#E2DACB', 'trim': '#3B82F6', 'wood': '#E2DACB', 'rug': '#DFBE6E', 'sky': '#93C5FD',
        'bench': {'x': 5.6, 'z': 2.5, 'rot': 0}, 'tap': {'x': 1.1, 'z': 0.7, 'rot': 0}, 'cup': {'x': 0.45, 'z': 3.8, 'rot': 90}
    },
    {
        'id': 'aurora_ice', 'accent': 'marine',
        'wall': '#DCE8F4', 'floor': '#E7E3DC', 'trim': '#22D3EE', 'wood': '#CFFAFE', 'rug': '#4E9599', 'sky': '#67E8F9',
        'bench': {'x': 4.1, 'z': 2.1, 'rot': 0}, 'tap': {'x': 7.7, 'z': 2.5, 'rot': 270}, 'cup': {'x': 0.85, 'z': 0.35, 'rot': 0}
    },
]


def setup_render(scene):
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 24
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
    cup_root = import_under(CUPBOARD_GLB, 'PreviewCupboard')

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
        accent_key = st['accent']
        for ar in accent_roots:
            set_tree_visible(ar, ar.name == f'StyleAccents_{accent_key}')

        set_mat_color('mat_wall', st['wall'])
        set_mat_color('mat_floor', st['floor'])
        set_mat_color('mat_trim', st['trim'])
        set_mat_color('mat_wood', st['wood'])
        set_mat_color('mat_rug', st['rug'])
        set_mat_color('mat_window_sky', st['sky'], emissive=0.62)

        place_item(bench_root, st['bench'], 2.0, 1.0)
        place_item(tap_root, st['tap'], 1.0, 1.0)
        place_item(cup_root, st['cup'], 2.0, 1.0)

        out_path = OUT_DIR / f'starter_{sid}.png'
        bpy.context.scene.render.filepath = str(out_path)
        bpy.ops.render.render(write_still=True)

    print(f'Rendered {len(STYLES)} 3D lab previews into {OUT_DIR}')


main()
