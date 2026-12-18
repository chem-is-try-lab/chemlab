"""
Headless Blender 4.3 Batch 3D Chemistry Experiment Video Renderer for ChemLab.
Renders 4 studio-lit 768x432 H.264 MP4 clips (96 frames @ 24 fps = 4.0s loop) into assets/videos/:
  1. flame_test.mp4     — Bunsen burner & nichrome wire cycling Na+, K+, Ca2+, Cu2+ flame colours
  2. titration.mp4      — Burette dripping into swirling flask shifting clear -> magenta phenolphthalein
  3. effervescence.mp4  — Dilute HCl + Mg ribbon producing rising H2 gas bubbles & vapor wisps
  4. precipitation.mp4  — Silver nitrate / halide pipette drop forming settling golden-cream precipitate

Run from project root:
  blender --background --factory-startup --python-exit-code 1 --python blender_assets/render_experiment_videos.py
"""
import math
import bpy
from mathutils import Vector
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / 'assets' / 'videos'
OUT_DIR.mkdir(parents=True, exist_ok=True)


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
    for n in (names if isinstance(names, (list, tuple)) else [names]):
        if n in bsdf.inputs:
            bsdf.inputs[n].default_value = val
            return bsdf.inputs[n]
    return None


def make_mat(name, color='#FFFFFF', roughness=0.5, metallic=0.0, emission=None, emission_strength=0.0, transmission=0.0, alpha=1.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    set_bsdf(bsdf, 'Base Color', hex_rgba(color))
    set_bsdf(bsdf, 'Roughness', roughness)
    set_bsdf(bsdf, 'Metallic', metallic)
    if transmission > 0:
        set_bsdf(bsdf, ['Transmission Weight', 'Transmission'], transmission)
        set_bsdf(bsdf, 'IOR', 1.45)
    if emission is not None:
        set_bsdf(bsdf, ['Emission Color', 'Emission'], hex_rgba(emission))
        set_bsdf(bsdf, 'Emission Strength', emission_strength)
    if alpha < 1.0:
        set_bsdf(bsdf, 'Alpha', alpha)
        if hasattr(mat, 'blend_method'):
            mat.blend_method = 'BLEND'
    return mat, bsdf


def setup_scene(out_file, frame_end=96):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = frame_end
    scene.render.fps = 24
    scene.render.resolution_x = 768
    scene.render.resolution_y = 432
    scene.render.resolution_percentage = 100

    # Use Blender 4.3 EEVEE Next with Metal GPU acceleration & soft shadows
    scene.render.engine = 'BLENDER_EEVEE_NEXT' if 'BLENDER_EEVEE_NEXT' in [i.identifier for i in scene.render.bl_rna.properties['engine'].enum_items] else 'BLENDER_EEVEE'
    if hasattr(scene, 'eevee'):
        if hasattr(scene.eevee, 'taa_render_samples'):
            scene.eevee.taa_render_samples = 24
        if hasattr(scene.eevee, 'use_gtao'):
            scene.eevee.use_gtao = True

    scene.render.image_settings.file_format = 'FFMPEG'
    scene.render.ffmpeg.format = 'MPEG4'
    scene.render.ffmpeg.codec = 'H264'
    scene.render.ffmpeg.constant_rate_factor = 'MEDIUM'
    scene.render.ffmpeg.ffmpeg_preset = 'GOOD'
    scene.render.ffmpeg.audio_codec = 'NONE'
    scene.render.filepath = str(out_file)

    scene.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in scene.view_settings.bl_rna.properties['view_transform'].enum_items] else 'Standard'
    scene.view_settings.exposure = -0.1

    world = bpy.data.worlds.new('LabWorld')
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs['Color'].default_value = hex_rgba('#DED2BF')
        bg.inputs['Strength'].default_value = 0.55

    # Warm wood tabletop + cream studio backdrop wall
    m_wood, _ = make_mat('BenchOak', '#B5814C', roughness=0.58)
    m_wall, _ = make_mat('Backdrop', '#E6D9C3', roughness=0.90)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, -0.15))
    bench = bpy.context.active_object
    bench.scale = (4.2, 2.6, 0.3)
    bench.data.materials.append(m_wood)

    bpy.ops.mesh.primitive_plane_add(size=10.0, location=(0, 2.0, 1.5), rotation=(math.radians(90), 0, 0))
    wall = bpy.context.active_object
    wall.data.materials.append(m_wall)

    # Studio 3-point lighting
    def area(name, loc, target, energy, size, color):
        ld = bpy.data.lights.new(name, 'AREA')
        ld.energy = energy
        ld.size = size
        ld.color = color
        ob = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(ob)
        ob.location = loc
        ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
        return ob

    area('Key', (-2.4, -2.5, 3.0), (0, 0, 0.65), 180, 2.0, (1.0, 0.94, 0.84))
    area('Fill', (2.6, -2.0, 2.2), (0, 0, 0.65), 75, 2.4, (0.84, 0.93, 1.0))
    area('Rim', (0.6, 2.2, 2.4), (0, 0, 0.65), 85, 1.6, (1.0, 0.96, 0.88))

    cam_data = bpy.data.cameras.new('HeroCam')
    cam_data.lens = 45
    cam = bpy.data.objects.new('HeroCam', cam_data)
    bpy.context.collection.objects.link(cam)
    cam.location = (0.0, -2.35, 0.95)
    cam.rotation_euler = (Vector((0, 0, 0.56)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
    scene.camera = cam
    return scene, cam


def add_cylinder(name, loc, r1, r2, depth, mat, seg=32, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=seg, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    ob = bpy.context.active_object
    ob.name = name
    ob.data.materials.append(mat)
    return ob


def add_beaker_vessel(name, loc, radius, height, liquid_mat, liquid_level=0.58):
    m_glass, _ = make_mat(f'{name}_Glass', '#E6F7FF', roughness=0.06, transmission=0.82, alpha=0.35)
    outer = add_cylinder(f'{name}_Outer', (loc[0], loc[1], loc[2] + height / 2), radius, radius * 1.02, height, m_glass, seg=36)
    lh = height * liquid_level
    liq = add_cylinder(f'{name}_Liq', (loc[0], loc[1], loc[2] + lh / 2 + 0.012), radius * 0.90, radius * 0.91, lh, liquid_mat, seg=36)
    return outer, liq


def render_flame_test():
    scene, cam = setup_scene(OUT_DIR / 'flame_test.mp4', 96)
    m_brass, _ = make_mat('Brass', '#D4A556', roughness=0.28, metallic=0.82)
    m_wire, _ = make_mat('Nichrome', '#A7B2BE', roughness=0.32, metallic=0.85)
    m_slate, _ = make_mat('CeramicMat', '#ECE7DD', roughness=0.86)
    m_flame, flame_bsdf = make_mat('Flame', '#FFCC22', roughness=0.3, emission='#FFCC22', emission_strength=6.5, alpha=0.9)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0.02))
    mat_tile = bpy.context.active_object
    mat_tile.scale = (1.3, 0.9, 0.04)
    mat_tile.data.materials.append(m_slate)

    add_cylinder('BurnerBase', (0, 0, 0.06), 0.22, 0.16, 0.06, m_brass)
    add_cylinder('BurnerTube', (0, 0, 0.28), 0.055, 0.052, 0.40, m_brass)
    flame = add_cylinder('FlameCone', (0, 0, 0.68), 0.10, 0.004, 0.42, m_flame, seg=24)

    # Wire loop holder entering from right side
    add_cylinder('LoopRod', (0.48, 0, 0.62), 0.012, 0.012, 0.95, m_wire, rot=(0, math.radians(90), 0))
    bpy.ops.mesh.primitive_torus_add(major_radius=0.05, minor_radius=0.009, location=(0.02, 0, 0.62), rotation=(math.radians(90), 0, 0))
    loop = bpy.context.active_object
    loop.data.materials.append(m_wire)

    pt_data = bpy.data.lights.new('FlameGlow', 'POINT')
    pt_data.energy = 45
    pt_ob = bpy.data.objects.new('FlameGlow', pt_data)
    bpy.context.collection.objects.link(pt_ob)
    pt_ob.location = (0, -0.1, 0.68)

    # 4 sparks rising from flame
    sparks = []
    for i in range(5):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.018, location=(0, 0, 0.6))
        sp = bpy.context.active_object
        sp.data.materials.append(m_flame)
        sparks.append(sp)

    # Color sequence: Na+ Golden Yellow -> K+ Lilac -> Ca2+ Brick Red -> Cu2+ Emerald Blue-Green
    ion_hexes = ['#FFCC22', '#C78BFF', '#FF4E2A', '#28D99A']
    for seg_i, hx in enumerate(ion_hexes):
        f_start = 1 + seg_i * 24
        rgba = hex_rgba(hx)
        set_bsdf(flame_bsdf, 'Base Color', rgba)
        set_bsdf(flame_bsdf, ['Emission Color', 'Emission'], rgba)
        flame_bsdf.inputs['Base Color'].keyframe_insert('default_value', frame=f_start)
        flame_bsdf.inputs['Emission Color' if 'Emission Color' in flame_bsdf.inputs else 'Emission'].keyframe_insert('default_value', frame=f_start)
        pt_data.color = rgba[:3]
        pt_data.keyframe_insert('color', frame=f_start)

    for f in range(1, 97, 3):
        t = (f - 1) / 96.0
        flicker = 1.0 + 0.14 * math.sin(f * 0.85)
        flame.scale = (1.0 + 0.06 * math.cos(f * 0.7), 1.0 + 0.06 * math.cos(f * 0.7), flicker)
        flame.keyframe_insert('scale', frame=f)
        cam.location = (0.14 * math.sin(t * math.pi * 2), -2.25 + 0.18 * math.sin(t * math.pi), 0.92)
        cam.keyframe_insert('location', frame=f)
        for idx, sp in enumerate(sparks):
            phase = ((f / 24.0) + idx * 0.21) % 1.0
            sp.location = (math.sin(f * 0.4 + idx) * 0.05, math.cos(f * 0.3 + idx) * 0.04, 0.56 + phase * 0.52)
            s = max(0.01, (1.0 - phase) * 1.1)
            sp.scale = (s, s, s)
            sp.keyframe_insert('location', frame=f)
            sp.keyframe_insert('scale', frame=f)

    bpy.ops.render.render(animation=True)


def render_titration():
    scene, cam = setup_scene(OUT_DIR / 'titration.mp4', 96)
    m_stand, _ = make_mat('RetortStand', '#5B6876', roughness=0.35, metallic=0.72)
    m_glass, _ = make_mat('BuretteGlass', '#E6F7FF', roughness=0.05, transmission=0.84, alpha=0.34)
    m_liq, liq_bsdf = make_mat('FlaskLiquid', '#CBEFFF', roughness=0.14, emission='#8AD8FF', emission_strength=0.6, alpha=0.85)
    m_drop, _ = make_mat('AcidDrop', '#E0F7FF', roughness=0.05, emission='#FFFFFF', emission_strength=1.1, alpha=0.9)

    add_cylinder('BasePlate', (0, 0, 0.02), 0.46, 0.46, 0.04, m_stand, seg=4)
    add_cylinder('StandRod', (-0.32, 0.12, 0.68), 0.024, 0.024, 1.32, m_stand)
    add_cylinder('ClampArm', (-0.16, 0.06, 0.96), 0.018, 0.018, 0.36, m_stand, rot=(0, math.radians(90), math.radians(-16)))
    add_cylinder('BuretteTube', (0, 0, 0.96), 0.036, 0.028, 0.68, m_glass)
    add_cylinder('BuretteLiq', (0, 0, 0.98), 0.026, 0.022, 0.50, m_drop)

    # Conical Erlenmeyer flask + dynamic indicator liquid
    add_cylinder('FlaskBody', (0, 0, 0.22), 0.26, 0.075, 0.36, m_glass, seg=36)
    add_cylinder('FlaskNeck', (0, 0, 0.46), 0.072, 0.072, 0.14, m_glass, seg=32)
    add_cylinder('LiquidCone', (0, 0, 0.16), 0.23, 0.12, 0.20, m_liq, seg=36)

    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.022, location=(0, 0, 0.60))
    drop = bpy.context.active_object
    drop.data.materials.append(m_drop)

    clear_col = hex_rgba('#D2F0FF')
    pink_col = hex_rgba('#F472B6')
    for f in range(1, 97, 3):
        t = (f - 1) / 95.0
        # Shift from pale clear solution -> vivid magenta endpoint after t=0.55
        mix = max(0.0, min(1.0, (t - 0.35) / 0.45))
        col = tuple(clear_col[i] + (pink_col[i] - clear_col[i]) * mix for i in range(4))
        set_bsdf(liq_bsdf, 'Base Color', col)
        set_bsdf(liq_bsdf, ['Emission Color', 'Emission'], col)
        set_bsdf(liq_bsdf, 'Emission Strength', 0.45 + mix * 1.45)
        liq_bsdf.inputs['Base Color'].keyframe_insert('default_value', frame=f)
        liq_bsdf.inputs['Emission Color' if 'Emission Color' in liq_bsdf.inputs else 'Emission'].keyframe_insert('default_value', frame=f)
        liq_bsdf.inputs['Emission Strength'].keyframe_insert('default_value', frame=f)

        drop_cycle = ((f - 1) % 24) / 24.0
        drop.location = (0, 0, 0.60 - drop_cycle * 0.36)
        ds = 1.0 if drop_cycle < 0.85 else 0.05
        drop.scale = (ds, ds, ds * 1.35)
        drop.keyframe_insert('location', frame=f)
        drop.keyframe_insert('scale', frame=f)

        cam.location = (0.16 * math.sin(t * math.pi), -2.18 + 0.14 * t, 0.86)
        cam.keyframe_insert('location', frame=f)

    bpy.ops.render.render(animation=True)


def render_effervescence():
    scene, cam = setup_scene(OUT_DIR / 'effervescence.mp4', 96)
    m_liq, _ = make_mat('HClSol', '#73F2D0', roughness=0.12, emission='#4CE0B3', emission_strength=0.75, alpha=0.82)
    m_mg, _ = make_mat('MgRibbon', '#B8C4D0', roughness=0.28, metallic=0.88)
    m_bub, _ = make_mat('H2Bubble', '#EFFFFB', roughness=0.05, emission='#FFFFFF', emission_strength=1.5, alpha=0.9)

    add_beaker_vessel('EffBeaker', (0, 0, 0.0), 0.34, 0.68, m_liq, liquid_level=0.62)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0, 0, 0.05), rotation=(0.1, 0.2, 0.6))
    mg = bpy.context.active_object
    mg.scale = (0.24, 0.06, 0.025)
    mg.data.materials.append(m_mg)

    bubbles = []
    for i in range(18):
        ang = (i / 18.0) * math.pi * 2
        rad = 0.04 + (i % 4) * 0.045
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.018 + (i % 3) * 0.006, location=(math.cos(ang) * rad, math.sin(ang) * rad, 0.08))
        b = bpy.context.active_object
        b.data.materials.append(m_bub)
        bubbles.append((b, ang, rad, i * 0.13))

    for f in range(1, 97, 3):
        t = (f - 1) / 96.0
        for b, ang, rad, off in bubbles:
            p = (t * 2.2 + off) % 1.0
            z = 0.07 + p * 0.44
            wob = 0.022 * math.sin(f * 0.5 + off * 10)
            b.location = (math.cos(ang) * rad + wob, math.sin(ang) * rad, z)
            s = min(1.25, 0.5 + p * 0.8) if p < 0.92 else 0.05
            b.scale = (s, s, s)
            b.keyframe_insert('location', frame=f)
            b.keyframe_insert('scale', frame=f)
        cam.location = (-0.18 + 0.36 * t, -2.05, 0.84)
        cam.keyframe_insert('location', frame=f)

    bpy.ops.render.render(animation=True)


def render_precipitation():
    scene, cam = setup_scene(OUT_DIR / 'precipitation.mp4', 96)
    m_liq, _ = make_mat('ClearSol', '#BDE6FA', roughness=0.10, emission='#89D2F5', emission_strength=0.45, alpha=0.80)
    m_glass, _ = make_mat('PipetteGlass', '#E6F7FF', roughness=0.05, transmission=0.84, alpha=0.38)
    m_ppt, ppt_bsdf = make_mat('Precipitate', '#FCD34D', roughness=0.65, emission='#FDE68A', emission_strength=0.65, alpha=0.92)

    add_beaker_vessel('PptBeaker', (0, 0, 0.0), 0.34, 0.66, m_liq, liquid_level=0.60)
    add_cylinder('Pipette', (0, 0, 0.88), 0.028, 0.010, 0.40, m_glass)

    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.022, location=(0, 0, 0.62))
    drop = bpy.context.active_object
    drop.data.materials.append(m_ppt)

    flakes = []
    for i in range(16):
        ang = i * 2.399
        rad = 0.04 + (i % 4) * 0.055
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.032 + (i % 3) * 0.008, location=(math.cos(ang) * rad, math.sin(ang) * rad, 0.34))
        fl = bpy.context.active_object
        fl.data.materials.append(m_ppt)
        flakes.append((fl, math.cos(ang) * rad, math.sin(ang) * rad, (i % 5) * 0.04))

    for f in range(1, 97, 3):
        t = (f - 1) / 95.0
        dc = ((f - 1) % 32) / 32.0
        drop.location = (0, 0, 0.62 - dc * 0.28)
        drop.scale = (1, 1, 1.3) if dc < 0.85 else (0.05, 0.05, 0.05)
        drop.keyframe_insert('location', frame=f)
        drop.keyframe_insert('scale', frame=f)

        grow = max(0.05, min(1.0, (t - 0.15) / 0.55))
        settle = max(0.0, (t - 0.45) / 0.55)
        for idx, (fl, bx, by, zoff) in enumerate(flakes):
            fl.scale = (grow * 1.15, grow * 1.15, grow * 0.85)
            z = 0.32 - settle * (0.24 - zoff * 0.5) + 0.02 * math.sin(f * 0.35 + idx)
            fl.location = (bx * (0.4 + 0.6 * grow), by * (0.4 + 0.6 * grow), max(0.05, z))
            fl.keyframe_insert('location', frame=f)
            fl.keyframe_insert('scale', frame=f)

        cam.location = (0.14 * math.sin(t * math.pi), -2.08, 0.84)
        cam.keyframe_insert('location', frame=f)

    bpy.ops.render.render(animation=True)


def main():
    import sys
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    only = argv[0] if argv else None
    jobs = {
        'flame_test': render_flame_test,
        'titration': render_titration,
        'effervescence': render_effervescence,
        'precipitation': render_precipitation,
    }
    for name, fn in jobs.items():
        if only and name != only:
            continue
        fn()
    print(f'Rendered studio H.264 experiment MP4 videos into {OUT_DIR}')


main()
