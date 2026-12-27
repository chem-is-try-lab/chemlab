"""
Blender headless generator for all 33 ChemLab Animal Skin 3D heads (.glb)
and studio-lit 256x256 PNG thumbnails (all 33 x 3 tones + 3D Human Female/Male).

Usage:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/build_animal_heads_blender.py
"""
import json
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Euler

GLB_ONLY = "--glb-only" in sys.argv
ONLY_IDS = None
for _arg in sys.argv:
    if _arg.startswith("--only="):
        ONLY_IDS = {x.strip() for x in _arg.split("=", 1)[1].split(",") if x.strip()}

ROOT_DIR = "/Users/kw/KW_PROCOWORK/CHEM LAB/ChemLab"
MANIFEST_PATH = "/tmp/animal_skins_manifest.json"
GLB_OUT_DIR = os.path.join(ROOT_DIR, "assets", "models", "animals")
THUMB_OUT_DIR = os.path.join(ROOT_DIR, "assets", "thumbnails", "animals")

os.makedirs(GLB_OUT_DIR, exist_ok=True)
os.makedirs(THUMB_OUT_DIR, exist_ok=True)


def hex_to_rgba(hex_str, alpha=1.0):
    s = hex_str.strip().lstrip("#")
    if len(s) == 3:
        s = "".join(c * 2 for c in s)
    r = int(s[0:2], 16) / 255.0
    g = int(s[2:4], 16) / 255.0
    b = int(s[4:6], 16) / 255.0
    # Convert sRGB to linear for Blender Principled BSDF
    def lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (lin(r), lin(g), lin(b), alpha)


def make_mat(name, hex_str, roughness=0.48, metallic=0.02, specular=0.45):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = hex_to_rgba(hex_str)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
        if "Specular IOR Level" in bsdf.inputs:
            bsdf.inputs["Specular IOR Level"].default_value = specular
    return m


def set_mat_color(mat_obj, hex_str):
    if not mat_obj or not mat_obj.use_nodes:
        return
    bsdf = mat_obj.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = hex_to_rgba(hex_str)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def add_smooth(obj, levels=2):
    for p in obj.data.polygons:
        p.use_smooth = True
    if not GLB_ONLY and levels > 0:
        mod = obj.modifiers.new(name="Subsurf", type="SUBSURF")
        mod.levels = levels
        mod.render_levels = levels


def create_sphere(name, radius, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), mat=None, subsurf=1, segs=20, rings=14):
    if GLB_ONLY:
        segs = min(segs, 14)
        rings = min(rings, 10)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=radius, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    if mat:
        obj.data.materials.append(mat)
    add_smooth(obj, subsurf)
    return obj


def create_capsule(name, radius, depth, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), mat=None, subsurf=1):
    segs = 12 if GLB_ONLY else 16
    rings = 8 if GLB_ONLY else 12
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=radius, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = (scale[0], scale[1], scale[2] * max(1.0, depth / (2.0 * radius)))
    if mat:
        obj.data.materials.append(mat)
    add_smooth(obj, subsurf)
    return obj


def create_cone_smooth(name, r1, r2, depth, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1), mat=None, subsurf=1, verts=16):
    if GLB_ONLY:
        verts = min(verts, 12)
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    if mat:
        obj.data.materials.append(mat)
    add_smooth(obj, subsurf)
    return obj


def create_smile_arc(name, width=0.042, thickness=0.0085, loc=(0, -0.32, -0.07), rot=(0, 0, 0), mat=None):
    # Smooth upward-curving happy smile tube using curve -> mesh
    curve_data = bpy.data.curves.new(name + "_curve", type="CURVE")
    curve_data.dimensions = "3D"
    curve_data.bevel_depth = thickness
    curve_data.bevel_resolution = 1 if GLB_ONLY else 3
    if GLB_ONLY:
        curve_data.resolution_u = 4
    spline = curve_data.splines.new("NURBS")
    pts = [
        (-width, 0.012, 0.018),
        (-width * 0.45, -0.004, 0.002),
        (0.0, -0.008, -0.004),
        (width * 0.45, -0.004, 0.002),
        (width, 0.012, 0.018),
    ]
    spline.points.add(len(pts) - 1)
    for i, (px, py, pz) in enumerate(pts):
        # Curve in Blender local space: X=width, Z=up/down smile curve, Y=depth
        spline.points[i].co = (px, pz, py, 1.0)
    spline.use_endpoint_u = True
    spline.order_u = 3
    obj = bpy.data.objects.new(name, curve_data)
    bpy.context.collection.objects.link(obj)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    # Convert curve to mesh so GLTF exporter includes it cleanly
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.active_object
    for p in obj.data.polygons:
        p.use_smooth = True
    return obj


def build_shared_materials(tone):
    return {
        "base": make_mat("mat_base", tone["base"], roughness=0.52),
        "muzzle": make_mat("mat_muzzle", tone["muzzle"], roughness=0.48),
        "accent": make_mat("mat_accent", tone["accent"], roughness=0.46),
        "detail": make_mat("mat_detail", tone["detail"], roughness=0.42),
        "sclera": make_mat("mat_sclera", "#FFFFFF", roughness=0.18, specular=0.7),
        "iris": make_mat("mat_iris", "#18202C", roughness=0.10, specular=0.9),
        "shine": make_mat("mat_shine", "#FFFFFF", roughness=0.05, specular=1.0),
        "blush": make_mat("mat_blush", "#F7A6B8", roughness=0.68),
        "smile": make_mat("mat_smile", "#5A2428", roughness=0.35),
        "nose_dark": make_mat("mat_nose_dark", "#1C1E24", roughness=0.22, specular=0.8),
        "tooth": make_mat("mat_tooth", "#FFFDF7", roughness=0.24, specular=0.6),
    }


def add_happy_eyes(mats, x=0.108, y=-0.278, z=0.048, r=0.038, blush_z_off=-0.068):
    objs = []
    for s in (-1, 1):
        yaw = -s * 0.22
        # Crisp sclera + glossy iris + double catchlights (uplifted, joyful!)
        objs.append(create_sphere(f"EyeSclera_{s}", r * 1.22, (s * x, y + 0.005, z), (1.02, 0.45, 1.08), (0, 0, yaw), mats["sclera"], subsurf=1, segs=16, rings=12))
        objs.append(create_sphere(f"EyeIris_{s}", r * 0.96, (s * x, y - 0.003, z), (1.0, 0.52, 1.05), (0, 0, yaw), mats["iris"], subsurf=1, segs=16, rings=12))
        objs.append(create_sphere(f"EyeShine1_{s}", r * 0.34, (s * x - 0.008, y - r * 0.54, z + r * 0.32), (1, 0.7, 1), (0, 0, 0), mats["shine"], subsurf=0, segs=10, rings=8))
        objs.append(create_sphere(f"EyeShine2_{s}", r * 0.16, (s * x + 0.009, y - r * 0.52, z - r * 0.20), (1, 0.7, 1), (0, 0, 0), mats["shine"], subsurf=0, segs=8, rings=6))
        # Soft warm cheek blush
        objs.append(create_sphere(f"CheekBlush_{s}", 0.028, (s * (x + 0.056), y + 0.018, z + blush_z_off), (1.18, 0.28, 0.62), (0, 0, -s * 0.34), mats["blush"], subsurf=0, segs=12, rings=8))
    return objs


def add_round_ears(mats, x=0.22, y=0.02, z=0.24, r=0.11, m_outer="base", m_inner="detail"):
    for s in (-1, 1):
        create_sphere(f"EarOut_{s}", r, (s * x, y, z), (1.0, 0.52, 1.0), (0, 0, 0), mats[m_outer], subsurf=1)
        create_sphere(f"EarIn_{s}", r * 0.62, (s * x, y - r * 0.34, z), (1.0, 0.34, 1.0), (0, 0, 0), mats[m_inner], subsurf=1)


def add_pointed_ears(mats, x=0.19, y=0.0, z=0.26, r=0.095, h=0.20, tilt=0.26, m_outer="base", m_inner="detail"):
    for s in (-1, 1):
        create_cone_smooth(f"EarPt_{s}", r, 0.014, h, (s * x, y, z), (-0.12, -s * tilt, 0), (1.0, 0.58, 1.0), mats[m_outer], subsurf=1)
        create_cone_smooth(f"EarPtIn_{s}", r * 0.58, 0.008, h * 0.66, (s * x, y - 0.030, z - 0.008), (-0.12, -s * tilt, 0), (1.0, 0.42, 1.0), mats[m_inner], subsurf=1)


def add_sculpted_snout(mats, y=-0.268, z=-0.055, rx=0.125, ry=0.092, rz=0.086, nose_r=0.034, nose_mat="nose_dark", smile_w=None):
    create_sphere("Snout", 1.0, (0, y, z), (rx, ry, rz), (0, 0, 0), mats["muzzle"], subsurf=1, segs=20, rings=14)
    create_sphere("Nose", nose_r, (0, y - ry * 0.88, z + rz * 0.44), (1.22, 0.78, 0.85), (0, 0, 0), mats[nose_mat], subsurf=1, segs=14, rings=10)
    create_sphere("NoseShine", nose_r * 0.25, (-nose_r * 0.34, y - ry * 1.16, z + rz * 0.58), (1, 1, 1), (0, 0, 0), mats["shine"], subsurf=0, segs=8, rings=6)
    sw = smile_w if smile_w is not None else min(0.044, rx * 0.36)
    create_smile_arc("Smile", width=sw, thickness=0.0072, loc=(0, y - ry * 0.90, z - rz * 0.35), mat=mats["smile"])


def build_animal_head(spec):
    clear_scene()
    sid = spec["id"]
    tone = spec["tones"][0]
    mats = build_shared_materials(tone)

    # Smooth sculpted cranium (subtle cheek fullness)
    create_sphere("Cranium", 0.302, (0, 0, 0.005), (1.03, 0.98, 1.0), (0, 0, 0), mats["base"], subsurf=1, segs=20, rings=14)

    if sid == "crocodile":
        # Smooth organic tapered snout + joyful curved grin + cute rounded teeth + eye ridges
        create_sphere("CrocSnoutUpper", 1.0, (0, -0.34, -0.02), (0.145, 0.20, 0.072), (0.06, 0, 0), mats["base"], subsurf=2, segs=22, rings=14)
        create_sphere("CrocSnoutLower", 1.0, (0, -0.32, -0.095), (0.132, 0.18, 0.042), (-0.05, 0, 0), mats["muzzle"], subsurf=2, segs=20, rings=12)
        for s in (-1, 1):
            create_sphere(f"CrocNostril_{s}", 0.024, (s * 0.048, -0.495, 0.025), (1, 1, 0.8), (0, 0, 0), mats["accent"], subsurf=1)
            create_sphere(f"CrocEyeRidge_{s}", 0.062, (s * 0.11, -0.195, 0.135), (1, 1.0, 0.9), (0, 0, 0), mats["accent"], subsurf=1)
            for t in range(3):
                create_cone_smooth(f"CrocTooth_{s}_{t}", 0.015, 0.003, 0.032, (s * (0.075 + t * 0.016), -0.44 + t * 0.058, -0.068), (math.pi, 0, 0), (1, 1, 1), mats["tooth"], subsurf=1, verts=10)
        for i in range(3):
            create_cone_smooth(f"CrocRidge_{i}", 0.044, 0.012, 0.065, (0, 0.06 + i * 0.11, 0.27 - i * 0.04), (0.45 + i * 0.25, 0, 0), (0.8, 1.2, 1), mats["detail"], subsurf=1)
        create_smile_arc("CrocSmile", width=0.078, thickness=0.008, loc=(0, -0.49, -0.062), mat=mats["smile"])
        add_happy_eyes(mats, x=0.11, y=-0.272, z=0.125, r=0.038, blush_z_off=-0.10)

    elif sid == "giraffe":
        # Graceful tapered muzzle, tall ossicones, leaf ears, warm giraffe spots
        add_sculpted_snout(mats, y=-0.295, z=-0.065, rx=0.125, ry=0.125, rz=0.088, nose_r=0.028, nose_mat="accent", smile_w=0.046)
        for s in (-1, 1):
            create_cone_smooth(f"OssiconeStem_{s}", 0.026, 0.022, 0.15, (s * 0.085, 0.01, 0.335), (0.06, -s * 0.16, 0), (1, 1, 1), mats["base"], subsurf=1)
            create_sphere(f"OssiconeTip_{s}", 0.042, (s * 0.10, 0.002, 0.415), (1, 1, 0.9), (0, 0, 0), mats["accent"], subsurf=1)
            create_sphere(f"GiraffeEar_{s}", 0.068, (s * 0.25, 0.02, 0.18), (1.35, 0.42, 0.68), (0, -s * 0.25, 0), mats["base"], subsurf=1)
            create_sphere(f"GiraffeSpotCheek_{s}", 0.046, (s * 0.23, -0.15, 0.02), (0.45, 0.95, 1.05), (0, 0, s * 0.4), mats["accent"], subsurf=1)
            create_sphere(f"GiraffeSpotTop_{s}", 0.038, (s * 0.12, -0.22, 0.17), (1.1, 0.35, 0.85), (0.4, 0, -s * 0.3), mats["accent"], subsurf=1)
        create_sphere("GiraffeSpotForehead", 0.042, (0, -0.255, 0.16), (1.1, 0.35, 0.9), (0.45, 0, 0), mats["accent"], subsurf=1)
        add_happy_eyes(mats, x=0.118, y=-0.275, z=0.055, r=0.038)

    elif sid == "eagle":
        # Classic Snow-White Bald Eagle: layered white crown/cheek plumes + ruffled collar + golden hooked beak
        for i in range(3):
            create_cone_smooth(f"EagleCrownPlume_{i}", 0.052, 0.010, 0.14, (0, -0.04 + i * 0.07, 0.305 - i * 0.025), (0.45 + i * 0.22, 0, 0), (0.72, 1.0, 1.0), mats["base"], subsurf=1)
        for s in (-1, 1):
            create_cone_smooth(f"EagleCheekPlume1_{s}", 0.065, 0.012, 0.15, (s * 0.26, -0.05, 0.11), (0.12, -s * 0.92, 0), (0.85, 0.45, 1), mats["base"], subsurf=1)
            create_cone_smooth(f"EagleCheekPlume2_{s}", 0.058, 0.010, 0.14, (s * 0.25, -0.06, -0.02), (0.18, -s * 1.05, 0), (0.85, 0.45, 1), mats["muzzle"], subsurf=1)
            create_sphere(f"EagleBrow_{s}", 0.048, (s * 0.112, -0.255, 0.112), (1.35, 0.45, 0.42), (0.15, 0, -s * 0.15), mats["base"], subsurf=1)
        for i in range(8):
            a = (i / 8.0) * math.pi * 2.0
            create_cone_smooth(f"EagleNeckRuff_{i}", 0.056, 0.012, 0.10, (math.cos(a) * 0.20, math.sin(a) * 0.20, -0.23), (math.pi - 0.35, 0, a), (1, 1, 1), mats["detail"], subsurf=1)
        create_sphere("EagleBeakUpper", 1.0, (0, -0.345, -0.018), (0.078, 0.125, 0.062), (0.28, 0, 0), mats["accent"], subsurf=2)
        create_cone_smooth("EagleBeakHook", 0.046, 0.008, 0.095, (0, -0.44, -0.062), (-2.38, 0, 0), (0.85, 1.0, 1.0), mats["accent"], subsurf=1)
        create_sphere("EagleBeakLower", 1.0, (0, -0.32, -0.074), (0.060, 0.088, 0.032), (-0.06, 0, 0), mats["accent"], subsurf=1)
        create_smile_arc("EagleSmile", width=0.048, thickness=0.0068, loc=(0, -0.405, -0.054), mat=mats["smile"])
        add_happy_eyes(mats, x=0.112, y=-0.278, z=0.058, r=0.038)

    elif sid == "rhinoceros":
        # Rounded broad snout + two smooth organic ivory horns + folded ears + happy smile
        add_pointed_ears(mats, x=0.20, y=0.01, z=0.24, r=0.075, h=0.145, tilt=0.30, m_outer="base", m_inner="muzzle")
        create_sphere("RhinoSnout", 1.0, (0, -0.30, -0.055), (0.145, 0.125, 0.085), (0, 0, 0), mats["muzzle"], subsurf=2)
        create_cone_smooth("RhinoHornBig", 0.054, 0.012, 0.20, (0, -0.385, 0.075), (-0.42, 0, 0), (0.85, 1.0, 1.0), mats["accent"], subsurf=2)
        create_cone_smooth("RhinoHornSmall", 0.034, 0.009, 0.11, (0, -0.295, 0.125), (-0.25, 0, 0), (0.85, 1.0, 1.0), mats["accent"], subsurf=2)
        create_smile_arc("RhinoSmile", width=0.052, thickness=0.0075, loc=(0, -0.415, -0.092), mat=mats["smile"])
        add_happy_eyes(mats, x=0.12, y=-0.275, z=0.06, r=0.038)

    elif sid == "dinosaur":
        # Sleek rounded dino head & tapered smiling snout + cute rounded teeth + smooth dorsal crest spikes
        create_sphere("DinoSnoutUpper", 1.0, (0, -0.315, -0.018), (0.135, 0.17, 0.088), (0.04, 0, 0), mats["base"], subsurf=2)
        create_sphere("DinoJaw", 1.0, (0, -0.30, -0.095), (0.12, 0.15, 0.042), (-0.05, 0, 0), mats["muzzle"], subsurf=2)
        for s in (-1, 1):
            create_sphere(f"DinoNostril_{s}", 0.018, (s * 0.045, -0.455, 0.035), (1, 1, 0.8), (0, 0, 0), mats["accent"], subsurf=1)
            for t in range(2):
                create_cone_smooth(f"DinoTooth_{s}_{t}", 0.016, 0.004, 0.034, (s * (0.07 + t * 0.018), -0.42 + t * 0.055, -0.068), (math.pi, 0, 0), (1, 1, 1), mats["tooth"], subsurf=1, verts=10)
        for i in range(4):
            create_cone_smooth(f"DinoCrest_{i}", 0.052, 0.012, 0.115, (0, -0.05 + i * 0.115, 0.31 - i * 0.045), (0.45 + i * 0.25, 0, 0), (0.72, 1.05, 1.0), mats["detail"], subsurf=2)
        create_smile_arc("DinoSmile", width=0.068, thickness=0.0078, loc=(0, -0.445, -0.062), mat=mats["smile"])
        add_happy_eyes(mats, x=0.115, y=-0.28, z=0.068, r=0.038, blush_z_off=-0.075)

    elif sid == "flamingo":
        # Graceful downward-curved two-tone beak + fluffy crown crest feathers + joyful smile
        create_sphere("FlamingoBeakBase", 1.0, (0, -0.335, -0.028), (0.068, 0.105, 0.052), (0.20, 0, 0), mats["muzzle"], subsurf=2)
        create_cone_smooth("FlamingoBeakTip", 0.046, 0.010, 0.115, (0, -0.415, -0.088), (-2.38, 0, 0), (0.85, 1.0, 1.0), mats["accent"], subsurf=2)
        for i in range(3):
            create_cone_smooth(f"FlamingoPlume_{i}", 0.036, 0.008, 0.13, (0, 0.02 + i * 0.045, 0.33 - i * 0.02), (0.35 + i * 0.25, 0, 0), (0.8, 1.0, 1.0), mats["detail"], subsurf=1)
        create_smile_arc("FlamingoSmile", width=0.042, thickness=0.0065, loc=(0, -0.395, -0.052), mat=mats["smile"])
        add_happy_eyes(mats, x=0.106, y=-0.28, z=0.052, r=0.038)

    elif sid == "yellow_duck":
        # Broad cute rounded orange duck bill + fluffy yellow crown tuft + cheerful smile
        create_sphere("DuckBillUpper", 1.0, (0, -0.335, -0.042), (0.145, 0.125, 0.048), (0.06, 0, 0), mats["accent"], subsurf=2)
        create_sphere("DuckBillLower", 1.0, (0, -0.320, -0.078), (0.125, 0.105, 0.032), (-0.06, 0, 0), mats["accent"], subsurf=2)
        for i in range(2):
            create_cone_smooth(f"DuckTuft_{i}", 0.038, 0.008, 0.105, (i * 0.035 - 0.015, 0.02 + i * 0.04, 0.32), (0.28 + i * 0.25, 0, 0), (0.9, 1.0, 1.0), mats["base"], subsurf=1)
        create_smile_arc("DuckSmile", width=0.065, thickness=0.007, loc=(0, -0.425, -0.062), mat=mats["smile"])
        add_happy_eyes(mats, x=0.108, y=-0.278, z=0.055, r=0.038)

    elif sid == "leopard_gecko":
        # Detailed Leopard Gecko: tapered snout, brow ridges, pale jawline, 16+ organic leopard spots & bright eyes
        create_sphere("GeckoSnoutUpper", 1.0, (0, -0.295, -0.032), (0.155, 0.140, 0.068), (0.06, 0, 0), mats["base"], subsurf=2)
        create_sphere("GeckoJawLower", 1.0, (0, -0.285, -0.078), (0.150, 0.125, 0.048), (-0.04, 0, 0), mats["muzzle"], subsurf=2)
        for s in (-1, 1):
            create_sphere(f"GeckoBrow_{s}", 1.0, (s * 0.125, -0.255, 0.115), (0.065, 0.048, 0.030), (0.15, 0, -s * 0.22), mats["base"], subsurf=1)
            create_sphere(f"GeckoEar_{s}", 0.018, (s * 0.285, -0.02, -0.02), (0.45, 0.9, 0.9), (0, 0, 0), mats["accent"], subsurf=1)
            create_sphere(f"GeckoNostril_{s}", 0.013, (s * 0.045, -0.415, -0.015), (1, 1, 0.8), (0, 0, 0), mats["accent"], subsurf=1)
            spots = [
                (0.055, -0.215, 0.215, 0.022), (0.130, -0.195, 0.185, 0.026), (0.092, -0.255, 0.155, 0.018),
                (0.185, -0.185, 0.125, 0.025), (0.235, -0.145, 0.045, 0.024), (0.205, -0.205, -0.015, 0.019),
                (0.045, -0.115, 0.275, 0.024), (0.145, -0.105, 0.235, 0.022), (0.210, -0.065, 0.155, 0.020)
            ]
            for idx, (sx, sy, sz, sr) in enumerate(spots):
                create_sphere(f"GeckoSpot_{s}_{idx}", sr, (s * sx, sy, sz), (1.0, 0.55, 1.0), (0, 0, 0), mats["accent"], subsurf=1)
        create_smile_arc("GeckoSmile", width=0.078, thickness=0.0075, loc=(0, -0.405, -0.062), mat=mats["smile"])
        add_happy_eyes(mats, x=0.118, y=-0.278, z=0.055, r=0.044)

    elif sid == "unicorn":
        # Graceful equine Unicorn: narrower cranium, tapered horse nasal bridge & muzzle, side-angled nostrils,
        # sleek spiraled pearlescent horn, tall horse ears, and lush multi-color rainbow mane
        cranium_obj = bpy.data.objects.get("Cranium")
        if cranium_obj:
            cranium_obj.scale = (0.84, 1.05, 0.96)
        add_pointed_ears(mats, x=0.165, y=0.01, z=0.275, r=0.066, h=0.20, tilt=0.16, m_outer="base", m_inner="muzzle")
        # Tapered equine nasal bridge + elongated muzzle (same base colour as plush reference, with visible nostrils & smile)
        create_sphere("UnicornBridge", 1.0, (0, -0.255, -0.020), (0.095, 0.175, 0.088), (0.28, 0, 0), mats["base"], subsurf=2)
        create_sphere("UnicornMuzzle", 1.0, (0, -0.390, -0.078), (0.084, 0.105, 0.074), (0.22, 0, 0), mats["base"], subsurf=2)
        for s in (-1, 1):
            # Delicate side-angled nostrils on muzzle tip
            create_sphere(f"UnicornNostril_{s}", 0.013, (s * 0.040, -0.478, -0.068), (0.65, 0.75, 1.15), (0.2, 0, s * 0.40), mats["blush"], subsurf=1)
        create_smile_arc("UnicornSmile", width=0.048, thickness=0.007, loc=(0, -0.468, -0.132), mat=mats["smile"])
        # Sleek pearlescent spiraled horn
        m_horn = make_mat("mat_unicorn_horn", tone["accent"], roughness=0.18, specular=0.9)
        create_cone_smooth("UnicornHorn", 0.040, 0.005, 0.29, (0, -0.165, 0.365), (0.42, 0, 0), (1.0, 1.0, 1.0), m_horn, subsurf=2)
        for r_i in range(5):
            t_r = r_i / 5.0
            rad = 0.036 * (1.0 - t_r * 0.68)
            create_capsule(f"UnicornHornRing_{r_i}", rad, 0.010, (0, -0.120 - t_r * 0.095, 0.265 + t_r * 0.195), (0.42 + math.pi / 2, 0, 0), mat=mats["detail"])
        # Lush multi-color rainbow mane locks sweeping from forelock down crest & sides
        m_violet = make_mat("mat_mane_violet", "#A855F7", roughness=0.52)
        m_sky = make_mat("mat_mane_sky", "#38BDF8", roughness=0.52)
        m_lime = make_mat("mat_mane_lime", "#A3E635", roughness=0.52)
        m_pink = make_mat("mat_mane_pink", "#F472B6", roughness=0.52)
        mane_locks = [
            # Forelock tuft
            (0.0, -0.145, 0.305, 0.068, 0.15, (0.85, 0, 0), m_violet),
            (-0.045, -0.115, 0.310, 0.062, 0.14, (0.75, 0.35, 0), m_sky),
            (0.045, -0.115, 0.310, 0.062, 0.14, (0.75, -0.35, 0), m_pink),
            # Crest & sweeping side mane
            (0.0, 0.02, 0.315, 0.078, 0.18, (-0.35, 0, 0), m_sky),
            (-0.095, 0.04, 0.245, 0.075, 0.22, (-0.55, 0.65, 0), m_lime),
            (0.095, 0.04, 0.245, 0.075, 0.22, (-0.55, -0.65, 0), m_violet),
            (-0.145, 0.10, 0.135, 0.072, 0.22, (-0.75, 0.85, 0), m_sky),
            (0.145, 0.10, 0.135, 0.072, 0.22, (-0.75, -0.85, 0), m_lime),
            (0.0, 0.17, 0.235, 0.082, 0.22, (-0.85, 0, 0), m_pink),
            (0.0, 0.24, 0.105, 0.078, 0.20, (-1.15, 0, 0), m_violet),
        ]
        for idx, (mx, my, mz, mr, mh, mrot, mmat) in enumerate(mane_locks):
            create_cone_smooth(f"UnicornManeLock_{idx}", mr, 0.014, mh, (mx, my, mz), mrot, (1.0, 0.85, 1.0), mmat, subsurf=1)
        add_happy_eyes(mats, x=0.114, y=-0.255, z=0.068, r=0.038)

    elif sid == "pug":
        # Cute plush Pug: curved forehead wrinkles, flat dark velvety mask, broad snout, floppy ears & golden-rimmed eyes
        for s in (-1, 1):
            # Floppy dark triangular ears angled outward
            create_capsule(f"PugEar_{s}", 0.062, 0.175, (s * 0.245, -0.03, 0.145), (0.35, s * 0.92, s * 0.25), (1.0, 0.55, 1.0), mats["muzzle"])
            # Curved brow wrinkle ridges
            create_capsule(f"PugWrinkleTop_{s}", 0.014, 0.085, (s * 0.085, -0.245, 0.165), (0.18, math.pi / 2 - s * 0.25, 0), mat=mats["accent"])
            create_capsule(f"PugWrinkleSide_{s}", 0.012, 0.075, (s * 0.155, -0.225, 0.115), (0.10, math.pi / 2 - s * 0.45, 0), mat=mats["accent"])
            # Golden iris rim behind large glossy eyes
            create_sphere(f"PugEyeGold_{s}", 0.052, (s * 0.118, -0.270, 0.045), (1.0, 0.65, 1.0), (0, 0, 0), mats["detail"], subsurf=1)
        create_capsule("PugBridgeWrinkle", 0.015, 0.095, (0, -0.285, 0.085), (0, math.pi / 2, 0), mat=mats["base"])
        # Flat dark velvety mask + upturned snout + button nose
        create_sphere("PugMask", 1.0, (0, -0.272, -0.048), (0.165, 0.095, 0.115), (0.05, 0, 0), mats["muzzle"], subsurf=2)
        create_sphere("PugChin", 1.0, (0, -0.288, -0.108), (0.085, 0.068, 0.045), (0, 0, 0), mats["muzzle"], subsurf=2)
        create_sphere("PugNose", 1.0, (0, -0.352, -0.018), (0.046, 0.036, 0.034), (0, 0, 0), mats["nose_dark"], subsurf=2)
        create_smile_arc("PugSmile", width=0.048, thickness=0.007, loc=(0, -0.355, -0.072), mat=mats["smile"])
        add_happy_eyes(mats, x=0.118, y=-0.278, z=0.045, r=0.043)

    elif sid == "lobster":
        # Glossy crimson Lobster: arched carapace, rostrum, black crown segment band, connected sweeping antennae & bright eyes
        create_sphere("LobsterCarapaceTop", 1.0, (0, -0.04, 0.10), (0.245, 0.295, 0.205), (0.12, 0, 0), mats["base"], subsurf=2)
        create_cone_smooth("LobsterRostrum", 0.080, 0.014, 0.18, (0, -0.345, -0.025), (1.42, 0, 0), (1.0, 0.72, 1.0), mats["base"], subsurf=2)
        create_capsule("LobsterSegmentBand", 0.022, 0.25, (0, 0.06, 0.265), (0, math.pi / 2, 0), (1.0, 1.15, 1.0), mats["accent"])
        for s in (-1, 1):
            # Continuous sweeping antennae anchored directly into top of forehead/rostrum
            create_cone_smooth(f"LobsterAntMain_{s}", 0.022, 0.006, 0.28, (s * 0.14, -0.18, 0.30), (0.35, s * 0.55, 0), (1.0, 1.0, 1.0), mats["base"], subsurf=2)
            # Short inner antennules
            create_cone_smooth(f"LobsterInnerAnt_{s}", 0.011, 0.003, 0.11, (s * 0.032, -0.37, 0.015), (1.15, 0, -s * 0.18), (1.0, 1.0, 1.0), mats["muzzle"], subsurf=1)
            # Carapace bumps
            for b_i, (bx, by, bz) in enumerate([(0.09, -0.18, 0.18), (0.14, -0.06, 0.21), (0.07, -0.25, 0.10)]):
                create_sphere(f"LobsterBump_{s}_{b_i}", 0.016, (s * bx, by, bz), (1, 1, 0.7), (0, 0, 0), mats["muzzle"], subsurf=1)
        add_happy_eyes(mats, x=0.105, y=-0.285, z=0.055, r=0.036)
        create_smile_arc("LobsterSmile", width=0.055, thickness=0.007, loc=(0, -0.365, -0.065), mat=mats["smile"])

    elif sid == "squid":
        # Cute plush Squid: tapered conical mantle hood, attached triangular top fins, bright white-ringed eyes & tentacle crown
        create_cone_smooth("SquidMantle", 0.245, 0.035, 0.42, (0, 0.02, 0.30), (-0.12, 0, 0), (0.95, 0.88, 1.0), mats["base"], subsurf=2)
        for s in (-1, 1):
            # Attached triangular mantle fins at top
            create_cone_smooth(f"SquidFin_{s}", 0.095, 0.012, 0.18, (s * 0.115, 0.04, 0.345), (0, -s * 1.10, 0), (0.45, 0.85, 1.0), mats["accent"], subsurf=1)
            # Large white-ringed eyes (behind happy eyes!)
            create_sphere(f"SquidSclera_{s}", 0.054, (s * 0.112, -0.255, 0.052), (1.0, 0.55, 1.0), (0, 0, 0), mats["detail"], subsurf=1)
            # Short outer tentacles + longer feeding tentacles framing chin
            create_capsule(f"SquidTentOuter_{s}", 0.034, 0.14, (s * 0.14, -0.24, -0.21), (0.25, 0, s * 0.18), mat=mats["base"])
            create_capsule(f"SquidTentLong_{s}", 0.028, 0.20, (s * 0.065, -0.26, -0.26), (0.32, 0, s * 0.06), mat=mats["muzzle"])
        add_happy_eyes(mats, x=0.112, y=-0.285, z=0.052, r=0.036)
        create_smile_arc("SquidSmile", width=0.055, thickness=0.007, loc=(0, -0.305, -0.068), mat=mats["smile"])

    elif sid == "tiger":
        # Plush sculpted feline muzzle + puffy smiling cheek ruffs + curved tiger stripes (happy, NO angry brows!)
        add_pointed_ears(mats, x=0.20, y=0.0, z=0.255, r=0.095, h=0.19, tilt=0.25, m_outer="base", m_inner="detail")
        add_sculpted_snout(mats, y=-0.272, z=-0.058, rx=0.125, ry=0.090, rz=0.085, nose_r=0.034, nose_mat="nose_dark", smile_w=0.046)
        for s in (-1, 1):
            create_sphere(f"TigerCheekRuff_{s}", 0.068, (s * 0.24, -0.11, -0.05), (1.15, 0.72, 0.85), (0, 0, s * 0.25), mats["muzzle"], subsurf=1)
            create_capsule(f"TigerCheekStripe1_{s}", 0.014, 0.095, (s * 0.23, -0.18, -0.01), (0.2, math.pi / 2 + s * 0.15, -s * 0.5), mat=mats["accent"])
            create_capsule(f"TigerCheekStripe2_{s}", 0.013, 0.085, (s * 0.23, -0.18, -0.055), (0.2, math.pi / 2 - s * 0.1, -s * 0.5), mat=mats["accent"])
        for i in (-1, 0, 1):
            create_capsule(f"TigerForeheadStripe_{i}", 0.015, 0.088, (i * 0.062, -0.255, 0.185), (0.25, i * 0.14, 0), mat=mats["accent"])
        add_happy_eyes(mats, x=0.108, y=-0.282, z=0.048, r=0.038)

    elif sid in ("orange_cat", "grey_cat"):
        add_pointed_ears(mats, x=0.20, y=0.0, z=0.255, r=0.095, h=0.19, tilt=0.26)
        add_sculpted_snout(mats, y=-0.27, z=-0.06, rx=0.115, ry=0.085, rz=0.08, nose_r=0.028, nose_mat="detail", smile_w=0.040)
        for i in (-1, 0, 1):
            create_capsule(f"CatStripe_{i}", 0.013, 0.075, (i * 0.058, -0.255, 0.185), (0.25, i * 0.14, 0), mat=mats["accent"])
        add_happy_eyes(mats)

    elif sid == "lion":
        for i in range(14):
            a = (i / 14.0) * math.pi * 2.0
            create_sphere(f"LionMane_{i}", 0.135, (math.cos(a) * 0.27, 0.05, math.sin(a) * 0.27 + 0.02), (1.0, 0.82, 1.0), (0, 0, 0), mats["accent"], subsurf=1)
        add_round_ears(mats, x=0.21, y=-0.04, z=0.24, r=0.085, m_inner="muzzle")
        add_sculpted_snout(mats, y=-0.27, z=-0.06, rx=0.125, ry=0.09, rz=0.085, nose_r=0.034, nose_mat="nose_dark")
        add_happy_eyes(mats)

    elif sid == "french_bulldog":
        for s in (-1, 1):
            create_capsule(f"FrenchieEar_{s}", 0.065, 0.21, (s * 0.20, 0.01, 0.28), (0, -s * 0.18, 0), (1.0, 0.52, 1.0), mats["base"])
            create_capsule(f"FrenchieEarIn_{s}", 0.04, 0.15, (s * 0.20, -0.018, 0.27), (0, -s * 0.18, 0), (1.0, 0.38, 1.0), mats["detail"])
        add_sculpted_snout(mats, y=-0.265, z=-0.065, rx=0.148, ry=0.075, rz=0.092, nose_r=0.040, nose_mat="nose_dark")
        add_happy_eyes(mats)

    elif sid == "shiba_inu":
        add_pointed_ears(mats, x=0.19, y=0.0, z=0.255, r=0.095, h=0.19, tilt=0.24, m_inner="accent")
        add_sculpted_snout(mats, y=-0.27, z=-0.06, rx=0.125, ry=0.098, rz=0.086, nose_r=0.032, nose_mat="nose_dark")
        for s in (-1, 1):
            create_sphere(f"ShibaBrow_{s}", 0.025, (s * 0.095, -0.278, 0.112), (1.1, 0.42, 0.82), (0, 0, 0), mats["accent"], subsurf=1)
        add_happy_eyes(mats)

    elif sid == "elephant":
        for s in (-1, 1):
            create_sphere(f"EleEar_{s}", 0.22, (s * 0.34, 0.04, 0.02), (0.95, 0.22, 1.25), (0, 0, s * 0.35), mats["base"], subsurf=2)
            create_sphere(f"EleEarIn_{s}", 0.16, (s * 0.33, 0.01, 0.01), (0.88, 0.16, 1.15), (0, 0, s * 0.35), mats["detail"], subsurf=1)
            create_cone_smooth(f"EleTusk_{s}", 0.028, 0.008, 0.16, (s * 0.09, -0.33, -0.10), (-1.2, -s * 0.2, 0), (1, 1, 1), mats["accent"], subsurf=1)
        create_cone_smooth("EleTrunk", 0.056, 0.036, 0.26, (0, -0.34, -0.08), (-0.95, 0, 0), (1, 1, 1), mats["base"], subsurf=2)
        create_sphere("EleTrunkTip", 0.040, (0, -0.43, -0.16), (1, 1, 1), (0, 0, 0), mats["base"], subsurf=1)
        create_smile_arc("EleSmile", width=0.045, thickness=0.007, loc=(0, -0.31, -0.12), mat=mats["smile"])
        add_happy_eyes(mats, x=0.115, y=-0.285, z=0.055)

    elif sid == "hippopotamus":
        add_round_ears(mats, x=0.20, y=0.02, z=0.25, r=0.072, m_inner="detail")
        create_sphere("HippoSnout", 1.0, (0, -0.305, -0.065), (0.175, 0.125, 0.105), (0, 0, 0), mats["muzzle"], subsurf=2)
        for s in (-1, 1):
            create_sphere(f"HippoNostril_{s}", 0.026, (s * 0.072, -0.39, -0.005), (1.1, 0.6, 0.8), (0, 0, 0), mats["accent"], subsurf=1)
        create_smile_arc("HippoSmile", width=0.062, thickness=0.0078, loc=(0, -0.42, -0.105), mat=mats["smile"])
        add_happy_eyes(mats, x=0.115, y=-0.28, z=0.065)

    elif sid == "cheetah":
        add_round_ears(mats, x=0.21, y=0.02, z=0.24, r=0.088, m_inner="accent")
        add_sculpted_snout(mats, y=-0.27, z=-0.06, rx=0.115, ry=0.088, rz=0.082, nose_r=0.032, nose_mat="nose_dark")
        for s in (-1, 1):
            create_capsule(f"CheetahLine_{s}", 0.011, 0.095, (s * 0.088, -0.278, -0.015), (0.15, -s * 0.18, 0), mat=mats["accent"])
        for a, b, c in ((0.14, -0.24, 0.14), (-0.14, -0.24, 0.14), (0, -0.27, 0.19), (0.20, -0.18, 0.07), (-0.20, -0.18, 0.07)):
            create_sphere(f"CheetahSpot_{a}_{c}", 0.022, (a, b, c), (1, 0.55, 1), (0, 0, 0), mats["accent"], subsurf=0)
        add_happy_eyes(mats)

    elif sid == "kangaroo":
        for s in (-1, 1):
            create_capsule(f"RooEar_{s}", 0.056, 0.24, (s * 0.16, 0.02, 0.30), (0, -s * 0.22, 0), (1, 0.52, 1), mats["base"])
            create_capsule(f"RooEarIn_{s}", 0.034, 0.17, (s * 0.16, -0.005, 0.29), (0, -s * 0.22, 0), (1, 0.38, 1), mats["detail"])
        add_sculpted_snout(mats, y=-0.285, z=-0.055, rx=0.11, ry=0.11, rz=0.085, nose_r=0.032, nose_mat="nose_dark")
        add_happy_eyes(mats)

    elif sid == "rabbit":
        for s in (-1, 1):
            create_capsule(f"RabEar_{s}", 0.055, 0.30, (s * 0.115, 0.02, 0.35), (0.10, -s * 0.09, 0), (1, 0.48, 1), mats["base"])
            create_capsule(f"RabEarIn_{s}", 0.032, 0.22, (s * 0.115, -0.005, 0.34), (0.10, -s * 0.09, 0), (1, 0.35, 1), mats["detail"])
        add_sculpted_snout(mats, y=-0.27, z=-0.058, rx=0.105, ry=0.075, rz=0.075, nose_r=0.026, nose_mat="detail")
        add_happy_eyes(mats)

    elif sid == "white_gorilla":
        # Plush snow-white gorilla sagittal dome + fluffy cheek tufts + warm-taupe face plate + happy smile
        create_sphere("GorillaCrownDome", 0.165, (0, 0.02, 0.215), (0.92, 0.96, 0.85), (0, 0, 0), mats["base"], subsurf=1)
        create_sphere("GorillaFace", 0.21, (0, -0.155, -0.032), (0.98, 0.65, 1.02), (0, 0, 0), mats["muzzle"], subsurf=2)
        create_sphere("GorillaMuzzle", 0.115, (0, -0.265, -0.068), (1.15, 0.72, 0.78), (0, 0, 0), mats["muzzle"], subsurf=1)
        create_sphere("GorillaBrow", 1.0, (0, -0.275, 0.105), (0.145, 0.048, 0.030), (0, 0, 0), mats["accent"], subsurf=1)
        for s in (-1, 1):
            create_sphere(f"GorillaCheekTuft_{s}", 0.095, (s * 0.245, -0.07, -0.04), (0.85, 0.75, 1.15), (0, 0, s * 0.18), mats["base"], subsurf=1)
            create_sphere(f"GorillaNostril_{s}", 0.020, (s * 0.032, -0.342, -0.035), (1.1, 0.6, 0.85), (0, 0, 0), mats["nose_dark"], subsurf=1)
        add_round_ears(mats, x=0.285, y=0.0, z=0.045, r=0.072, m_outer="muzzle", m_inner="accent")
        create_smile_arc("GorillaSmile", width=0.052, thickness=0.0075, loc=(0, -0.335, -0.102), mat=mats["smile"])
        add_happy_eyes(mats, x=0.098, y=-0.288, z=0.048)

    elif sid in ("polar_bear", "brown_bear"):
        add_round_ears(mats, x=0.22, y=0.02, z=0.23, r=0.098, m_inner="muzzle")
        add_sculpted_snout(mats, y=-0.27, z=-0.06, rx=0.125, ry=0.095, rz=0.088, nose_r=0.036, nose_mat="nose_dark")
        add_happy_eyes(mats)

    elif sid in ("panda", "giant_panda"):
        # Iconic big black round panda ears + bold angled black eye patches + crisp white face + happy smile
        add_round_ears(mats, x=0.22, y=0.015, z=0.245, r=0.108, m_outer="accent", m_inner="accent")
        for s in (-1, 1):
            create_sphere(f"PandaPatch_{s}", 0.086, (s * 0.108, -0.258, 0.042), (1.12, 0.36, 0.94), (0, 0, -s * 0.28), mats["accent"], subsurf=1)
        add_sculpted_snout(mats, y=-0.27, z=-0.06, rx=0.122, ry=0.086, rz=0.082, nose_r=0.034, nose_mat="nose_dark")
        add_happy_eyes(mats, x=0.108, y=-0.286, z=0.048, r=0.036)

    elif sid == "red_panda":
        add_round_ears(mats, x=0.22, y=0.02, z=0.24, r=0.095, m_outer="base", m_inner="muzzle")
        for s in (-1, 1):
            create_sphere(f"RPWhiteCheek_{s}", 0.072, (s * 0.18, -0.22, -0.05), (1.1, 0.55, 0.85), (0, 0, -s * 0.3), mats["muzzle"], subsurf=1)
            create_sphere(f"RPBrow_{s}", 0.028, (s * 0.095, -0.278, 0.112), (1.2, 0.42, 0.72), (0, 0, 0), mats["muzzle"], subsurf=1)
        add_sculpted_snout(mats, y=-0.275, z=-0.06, rx=0.115, ry=0.085, rz=0.08, nose_r=0.032, nose_mat="nose_dark")
        add_happy_eyes(mats)

    elif sid == "golden_monkey":
        create_sphere("MonkeyFace", 0.215, (0, -0.145, -0.032), (1.0, 0.68, 1.0), (0, 0, 0), mats["muzzle"], subsurf=2)
        add_round_ears(mats, x=0.28, y=0.0, z=0.05, r=0.085, m_outer="base", m_inner="muzzle")
        create_cone_smooth("MonkeyTuft", 0.052, 0.008, 0.10, (0, -0.05, 0.33), (0.2, 0, 0), (1, 1, 1), mats["accent"], subsurf=1)
        create_smile_arc("MonkeySmile", width=0.048, thickness=0.0072, loc=(0, -0.295, -0.095), mat=mats["smile"])
        add_happy_eyes(mats, x=0.098, y=-0.285, z=0.048)

    elif sid == "koala":
        for s in (-1, 1):
            create_sphere(f"KoalaEar_{s}", 0.145, (s * 0.275, 0.02, 0.13), (1.05, 0.42, 1.15), (0, 0, 0), mats["base"], subsurf=2)
            create_sphere(f"KoalaEarIn_{s}", 0.095, (s * 0.275, -0.015, 0.13), (0.95, 0.32, 1.05), (0, 0, 0), mats["muzzle"], subsurf=1)
        create_sphere("KoalaNose", 0.055, (0, -0.31, -0.015), (0.92, 0.72, 1.38), (0, 0, 0), mats["accent"], subsurf=2)
        create_sphere("KoalaNoseShine", 0.014, (-0.015, -0.345, 0.025), (1, 1, 1), (0, 0, 0), mats["shine"], subsurf=0)
        create_smile_arc("KoalaSmile", width=0.042, thickness=0.0072, loc=(0, -0.305, -0.105), mat=mats["smile"])
        add_happy_eyes(mats, x=0.115, y=-0.28, z=0.055)

    elif sid == "hamster":
        add_round_ears(mats, x=0.20, y=0.02, z=0.23, r=0.075, m_inner="detail")
        for s in (-1, 1):
            create_sphere(f"HamsterCheek_{s}", 0.11, (s * 0.17, -0.19, -0.07), (1.15, 0.9, 0.95), (0, 0, 0), mats["muzzle"], subsurf=1)
        add_sculpted_snout(mats, y=-0.27, z=-0.06, rx=0.095, ry=0.072, rz=0.072, nose_r=0.024, nose_mat="detail")
        add_happy_eyes(mats)

    elif sid == "pig":
        for s in (-1, 1):
            create_cone_smooth(f"PigEar_{s}", 0.09, 0.016, 0.16, (s * 0.19, -0.05, 0.25), (-0.42, -s * 0.35, 0), (1, 0.55, 1), mats["base"], subsurf=1)
        create_cone_smooth("PigSnout", 0.088, 0.082, 0.075, (0, -0.31, -0.045), (math.pi / 2, 0, 0), (1.2, 0.92, 1.0), mats["muzzle"], subsurf=1)
        for s in (-1, 1):
            create_sphere(f"PigNostril_{s}", 0.018, (s * 0.032, -0.35, -0.045), (1, 0.5, 1.3), (0, 0, 0), mats["accent"], subsurf=0)
        create_smile_arc("PigSmile", width=0.045, thickness=0.0072, loc=(0, -0.315, -0.125), mat=mats["smile"])
        add_happy_eyes(mats)

    elif sid == "frog":
        for s in (-1, 1):
            create_sphere(f"FrogEyeDome_{s}", 0.095, (s * 0.14, -0.14, 0.23), (1, 1, 1), (0, 0, 0), mats["base"], subsurf=2)
        create_sphere("FrogJaw", 0.25, (0, -0.09, -0.07), (1.12, 0.9, 0.7), (0, 0, 0), mats["muzzle"], subsurf=1)
        create_smile_arc("FrogSmile", width=0.095, thickness=0.008, loc=(0, -0.305, -0.048), mat=mats["smile"])
        add_happy_eyes(mats, x=0.14, y=-0.22, z=0.235, r=0.040, blush_z_off=-0.19)

    elif sid == "chicken":
        for i in range(3):
            create_sphere(f"Comb_{i}", 0.048 - i * 0.006, (0, -0.05 + i * 0.07, 0.325 - i * 0.02), (0.55, 1.0, 1.25), (0, 0, 0), mats["accent"], subsurf=1)
        create_cone_smooth("ChickenBeak", 0.052, 0.008, 0.11, (0, -0.335, -0.045), (-math.pi / 2, 0, 0), (1, 0.78, 1), mats["detail"], subsurf=1)
        for s in (-1, 1):
            create_sphere(f"Wattle_{s}", 0.026, (s * 0.024, -0.305, -0.108), (0.85, 0.85, 1.25), (0, 0, 0), mats["accent"], subsurf=1)
        create_smile_arc("ChickenSmile", width=0.036, thickness=0.0062, loc=(0, -0.34, -0.072), mat=mats["smile"])
        add_happy_eyes(mats, x=0.11, y=-0.28, z=0.052)

    elif sid == "penguin":
        create_sphere("PenguinFace", 0.24, (0, -0.125, -0.015), (1.02, 0.75, 1.02), (0, 0, 0), mats["muzzle"], subsurf=2)
        create_cone_smooth("PenguinBeak", 0.058, 0.008, 0.12, (0, -0.335, -0.048), (-math.pi / 2 - 0.1, 0, 0), (1.2, 0.65, 1.0), mats["accent"], subsurf=1)
        create_smile_arc("PenguinSmile", width=0.040, thickness=0.0065, loc=(0, -0.345, -0.075), mat=mats["smile"])
        add_happy_eyes(mats, x=0.105, y=-0.285, z=0.05)

    elif sid in ("shark", "red_snapper", "spotted_seal", "sea_otter"):
        if sid == "shark":
            create_cone_smooth("SharkFin", 0.068, 0.010, 0.22, (0, 0.04, 0.34), (0.45, 0, 0), (0.35, 1.15, 1.0), mats["base"], subsurf=2)
            for s in (-1, 1):
                create_cone_smooth(f"SharkSideFin_{s}", 0.052, 0.008, 0.14, (s * 0.29, 0.02, -0.02), (0.2, -s * 1.1, 0), (0.35, 1, 1), mats["base"], subsurf=1)
            create_sphere("SharkBelly", 0.24, (0, -0.11, -0.065), (1.02, 0.85, 0.85), (0, 0, 0), mats["muzzle"], subsurf=1)
            create_smile_arc("SharkSmile", width=0.068, thickness=0.0078, loc=(0, -0.315, -0.075), mat=mats["smile"])
            add_happy_eyes(mats, x=0.125, y=-0.275, z=0.052)
        elif sid == "red_snapper":
            create_cone_smooth("SnapperDorsal", 0.062, 0.010, 0.17, (0, 0.04, 0.33), (0.5, 0, 0), (0.32, 1.25, 1.0), mats["accent"], subsurf=2)
            for s in (-1, 1):
                create_cone_smooth(f"SnapperFin_{s}", 0.048, 0.008, 0.13, (s * 0.29, 0.02, -0.02), (0.2, -s * 1.15, 0), (0.32, 1, 1), mats["detail"], subsurf=1)
            create_sphere("SnapperMouth", 0.065, (0, -0.31, -0.065), (1.25, 0.65, 0.72), (0, 0, 0), mats["muzzle"], subsurf=1)
            create_smile_arc("SnapperSmile", width=0.045, thickness=0.007, loc=(0, -0.345, -0.072), mat=mats["smile"])
            add_happy_eyes(mats, x=0.125, y=-0.275, z=0.052)
        elif sid == "spotted_seal":
            # Earless plump harbor seal head + soft heart-shaped whisker muzzle + rich dark spots
            for s in (-1, 1):
                create_sphere(f"SealWhiskerPad_{s}", 0.072, (s * 0.048, -0.285, -0.065), (1.05, 0.72, 0.85), (0, 0, 0), mats["muzzle"], subsurf=1)
            create_sphere("SealNose", 0.030, (0, -0.342, -0.028), (1.2, 0.78, 0.85), (0, 0, 0), mats["nose_dark"], subsurf=1)
            create_sphere("SealNoseShine", 0.008, (-0.010, -0.362, -0.018), (1, 1, 1), (0, 0, 0), mats["shine"], subsurf=0)
            create_smile_arc("SealSmile", width=0.046, thickness=0.0072, loc=(0, -0.335, -0.095), mat=mats["smile"])
            for a, b, c, r in (
                (0.15, -0.21, 0.18, 0.028), (-0.14, -0.20, 0.19, 0.025),
                (0.02, -0.24, 0.21, 0.022), (0.21, -0.15, 0.06, 0.026),
                (-0.22, -0.14, 0.04, 0.028), (0.18, -0.06, 0.22, 0.024),
                (-0.17, -0.05, 0.23, 0.022)
            ):
                create_sphere(f"SealSpot_{a}_{c}", r, (a, b, c), (1.0, 0.45, 1.0), (0, 0, 0), mats["accent"], subsurf=0)
            add_happy_eyes(mats, x=0.112, y=-0.282, z=0.052)
        else:
            add_round_ears(mats, x=0.22, y=0.02, z=0.18, r=0.062, m_inner="muzzle")
            add_sculpted_snout(mats, y=-0.27, z=-0.06, rx=0.125, ry=0.088, rz=0.082, nose_r=0.032, nose_mat="nose_dark")
            add_happy_eyes(mats)

    elif sid == "turtle":
        # Cute smiling green turtle head + soft yellow-green jaw + little nostrils (shell backpack on body!)
        create_sphere("TurtleJaw", 1.0, (0, -0.14, -0.09), (0.24, 0.22, 0.13), (0, 0, 0), mats["muzzle"], subsurf=1)
        create_sphere("TurtleSnout", 1.0, (0, -0.285, -0.035), (0.14, 0.11, 0.085), (0, 0, 0), mats["base"], subsurf=1)
        for s in (-1, 1):
            create_sphere(f"TurtleNostril_{s}", 0.014, (s * 0.032, -0.382, -0.005), (1, 0.6, 1), (0, 0, 0), mats["detail"], subsurf=0)
        create_smile_arc("TurtleSmile", width=0.058, thickness=0.0075, loc=(0, -0.378, -0.065), mat=mats["smile"])
        add_happy_eyes(mats, x=0.118, y=-0.278, z=0.058, r=0.040)

    elif sid == "deer":
        # Graceful chestnut deer: branching antlers + leaf ears + cream snout + forehead/cheek spots + smile
        for s in (-1, 1):
            create_cone_smooth(f"DeerAntlerMain_{s}", 0.026, 0.010, 0.24, (s * 0.105, 0.02, 0.355), (0.12, -s * 0.32, 0), (1, 1, 1), mats["accent"], subsurf=1)
            create_cone_smooth(f"DeerAntlerTine1_{s}", 0.016, 0.006, 0.10, (s * 0.125, -0.01, 0.355), (-0.45, -s * 0.55, 0), (1, 1, 1), mats["accent"], subsurf=1)
            create_cone_smooth(f"DeerAntlerTine2_{s}", 0.015, 0.005, 0.09, (s * 0.145, 0.03, 0.405), (0.35, -s * 0.65, 0), (1, 1, 1), mats["accent"], subsurf=1)
            create_sphere(f"DeerEar_{s}", 0.078, (s * 0.26, 0.02, 0.18), (1.35, 0.38, 0.65), (0, -s * 0.35, 0), mats["base"], subsurf=1)
            create_sphere(f"DeerEarIn_{s}", 0.052, (s * 0.26, -0.01, 0.18), (1.15, 0.28, 0.48), (0, -s * 0.35, 0), mats["muzzle"], subsurf=1)
            create_sphere(f"DeerSpot_{s}", 0.022, (s * 0.16, -0.21, 0.15), (1.1, 0.4, 0.9), (0, 0, 0), mats["detail"], subsurf=0)
        add_sculpted_snout(mats, y=-0.285, z=-0.058, rx=0.115, ry=0.112, rz=0.082, nose_r=0.030, nose_mat="nose_dark", smile_w=0.042)
        add_happy_eyes(mats, x=0.112, y=-0.278, z=0.055, r=0.038)

    elif sid == "crab":
        # Vibrant red crab shell head + cute stalked eyes + top shell ridges + feelers + joyful big smile
        create_sphere("CrabLower", 1.0, (0, -0.05, -0.08), (0.28, 0.25, 0.16), (0, 0, 0), mats["muzzle"], subsurf=1)
        for s in (-1, 1):
            create_capsule(f"CrabEyeStalk_{s}", 0.026, 0.14, (s * 0.105, -0.16, 0.295), (-0.35, -s * 0.12, 0), mat=mats["base"])
            create_capsule(f"CrabFeeler_{s}", 0.012, 0.11, (s * 0.052, -0.26, 0.215), (-0.45, -s * 0.25, 0), mat=mats["accent"])
        for i in (-2, -1, 0, 1, 2):
            create_cone_smooth(f"CrabRidge_{i}", 0.035, 0.008, 0.065, (i * 0.085, 0.0, 0.29 - abs(i) * 0.02), (0.2, -i * 0.15, 0), (1, 0.6, 1), mats["accent"], subsurf=1)
        create_smile_arc("CrabSmile", width=0.072, thickness=0.0085, loc=(0, -0.295, -0.055), mat=mats["smile"])
        add_happy_eyes(mats, x=0.112, y=-0.215, z=0.355, r=0.042, blush_z_off=-0.32)

    elif sid == "dragon":
        # Majestic happy sky dragon: tapered snout + golden horns + flame cheek/crown mane + whiskers
        create_sphere("DragonSnout", 1.0, (0, -0.32, -0.025), (0.125, 0.165, 0.078), (0.04, 0, 0), mats["base"], subsurf=2)
        create_sphere("DragonJaw", 1.0, (0, -0.305, -0.092), (0.112, 0.145, 0.038), (-0.04, 0, 0), mats["muzzle"], subsurf=1)
        for s in (-1, 1):
            create_cone_smooth(f"DragonHorn_{s}", 0.034, 0.010, 0.22, (s * 0.115, 0.05, 0.345), (0.45, -s * 0.28, 0), (1, 1, 1), mats["accent"], subsurf=1)
            create_cone_smooth(f"DragonHornBranch_{s}", 0.018, 0.005, 0.09, (s * 0.145, 0.03, 0.39), (-0.25, -s * 0.55, 0), (1, 1, 1), mats["accent"], subsurf=1)
            create_cone_smooth(f"DragonEar_{s}", 0.048, 0.008, 0.16, (s * 0.24, 0.03, 0.16), (0.15, -s * 0.85, 0), (0.8, 0.45, 1), mats["base"], subsurf=1)
            create_cone_smooth(f"DragonManeCheek_{s}", 0.052, 0.008, 0.15, (s * 0.26, -0.04, -0.02), (0.1, -s * 1.05, 0), (0.7, 0.6, 1), mats["detail"], subsurf=1)
            create_sphere(f"DragonNostril_{s}", 0.016, (s * 0.042, -0.458, 0.028), (1, 1, 0.8), (0, 0, 0), mats["accent"], subsurf=1)
            create_capsule(f"DragonWhisker_{s}", 0.009, 0.18, (s * 0.145, -0.35, -0.065), (0.4, -s * 1.15, 0.3), mat=mats["detail"])
        for i in range(3):
            create_cone_smooth(f"DragonManeTop_{i}", 0.045, 0.008, 0.13, (0, -0.02 + i * 0.09, 0.32 - i * 0.04), (0.45 + i * 0.25, 0, 0), (0.65, 1.0, 1.0), mats["detail"], subsurf=1)
        create_smile_arc("DragonSmile", width=0.064, thickness=0.0078, loc=(0, -0.448, -0.062), mat=mats["smile"])
        add_happy_eyes(mats, x=0.112, y=-0.282, z=0.068, r=0.038)

    elif sid == "bee":
        # Sunny yellow honey bee: black curved antennae + golden mini wings + black stripe + happy smile
        for s in (-1, 1):
            create_capsule(f"BeeAntenna_{s}", 0.018, 0.16, (s * 0.095, -0.11, 0.34), (-0.35, -s * 0.22, 0), mat=mats["accent"])
            create_sphere(f"BeeAntennaTip_{s}", 0.032, (s * 0.12, -0.16, 0.415), (1, 1, 1), (0, 0, 0), mats["accent"], subsurf=1)
            create_sphere(f"BeeWing_{s}", 0.12, (s * 0.19, 0.16, 0.20), (0.75, 0.28, 1.25), (0.2, -s * 0.35, 0), mats["muzzle"], subsurf=1)
        create_capsule("BeeStripeTop", 0.022, 0.18, (0, -0.08, 0.28), (0, math.pi / 2, 0), mat=mats["accent"])
        create_smile_arc("BeeSmile", width=0.056, thickness=0.0085, loc=(0, -0.295, -0.058), mat=mats["smile"])
        add_happy_eyes(mats, x=0.108, y=-0.282, z=0.048, r=0.040)

    elif sid == "parrot":
        # Vibrant parrot: curved golden beak + ruby-red cheek/chest plumage patches + crown crest + smile
        create_sphere("ParrotBeakUpper", 1.0, (0, -0.335, -0.015), (0.068, 0.098, 0.056), (0.32, 0, 0), mats["accent"], subsurf=2)
        create_cone_smooth("ParrotBeakHook", 0.042, 0.008, 0.075, (0, -0.405, -0.052), (-2.42, 0, 0), (0.85, 1.0, 1.0), mats["accent"], subsurf=1)
        create_sphere("ParrotBeakLower", 1.0, (0, -0.315, -0.068), (0.054, 0.072, 0.030), (-0.08, 0, 0), mats["accent"], subsurf=1)
        for s in (-1, 1):
            create_sphere(f"ParrotCheekPatch_{s}", 0.075, (s * 0.21, -0.14, -0.06), (0.65, 0.85, 0.95), (0, 0, s * 0.25), mats["detail"], subsurf=1)
        for i in range(2):
            create_cone_smooth(f"ParrotCrest_{i}", 0.032, 0.008, 0.10, (0, -0.02 + i * 0.05, 0.32 - i * 0.02), (0.35 + i * 0.25, 0, 0), (0.7, 1, 1), mats["detail"], subsurf=1)
        create_smile_arc("ParrotSmile", width=0.042, thickness=0.0065, loc=(0, -0.382, -0.048), mat=mats["smile"])
        add_happy_eyes(mats, x=0.112, y=-0.278, z=0.056, r=0.038)

    elif sid == "cow":
        # Cute milk cow: stubby horns + floppy ears + big wide soft-pink muzzle + classic cow spot + smile
        for s in (-1, 1):
            create_cone_smooth(f"CowHorn_{s}", 0.028, 0.010, 0.095, (s * 0.125, 0.01, 0.305), (0.1, -s * 0.25, 0), (1, 1, 1), mats["accent"], subsurf=1)
            create_sphere(f"CowEar_{s}", 0.072, (s * 0.265, 0.02, 0.13), (1.28, 0.45, 0.62), (0, -s * 0.32, 0), mats["base"], subsurf=1)
            create_sphere(f"CowNostril_{s}", 0.018, (s * 0.048, -0.392, -0.038), (1.1, 0.5, 0.85), (0, 0, 0), mats["accent"], subsurf=0)
        create_sphere("CowSpot", 0.095, (0.135, -0.18, 0.175), (0.95, 0.42, 0.88), (0.35, 0, -0.35), mats["accent"], subsurf=1)
        create_sphere("CowMuzzle", 1.0, (0, -0.295, -0.068), (0.165, 0.112, 0.092), (0, 0, 0), mats["muzzle"], subsurf=2)
        create_smile_arc("CowSmile", width=0.056, thickness=0.0078, loc=(0, -0.398, -0.105), mat=mats["smile"])
        add_happy_eyes(mats, x=0.112, y=-0.282, z=0.055, r=0.038)

    elif sid == "turtle":
        # Cute smiling green turtle head + soft yellow-green jaw + little nostrils (shell backpack on body!)
        create_sphere("TurtleJaw", 1.0, (0, -0.14, -0.09), (0.24, 0.22, 0.13), (0, 0, 0), mats["muzzle"], subsurf=1)
        create_sphere("TurtleSnout", 1.0, (0, -0.285, -0.035), (0.14, 0.11, 0.085), (0, 0, 0), mats["base"], subsurf=1)
        for s in (-1, 1):
            create_sphere(f"TurtleNostril_{s}", 0.014, (s * 0.032, -0.382, -0.005), (1, 0.6, 1), (0, 0, 0), mats["detail"], subsurf=0)
        create_smile_arc("TurtleSmile", width=0.058, thickness=0.0075, loc=(0, -0.378, -0.065), mat=mats["smile"])
        add_happy_eyes(mats, x=0.118, y=-0.278, z=0.058, r=0.040)

    elif sid == "deer":
        # Graceful chestnut deer: branching antlers + leaf ears + cream snout + forehead/cheek spots + smile
        for s in (-1, 1):
            create_cone_smooth(f"DeerAntlerMain_{s}", 0.026, 0.010, 0.24, (s * 0.105, 0.02, 0.355), (0.12, -s * 0.32, 0), (1, 1, 1), mats["accent"], subsurf=1)
            create_cone_smooth(f"DeerAntlerTine1_{s}", 0.016, 0.006, 0.10, (s * 0.125, -0.01, 0.355), (-0.45, -s * 0.55, 0), (1, 1, 1), mats["accent"], subsurf=1)
            create_cone_smooth(f"DeerAntlerTine2_{s}", 0.015, 0.005, 0.09, (s * 0.145, 0.03, 0.405), (0.35, -s * 0.65, 0), (1, 1, 1), mats["accent"], subsurf=1)
            create_sphere(f"DeerEar_{s}", 0.078, (s * 0.26, 0.02, 0.18), (1.35, 0.38, 0.65), (0, -s * 0.35, 0), mats["base"], subsurf=1)
            create_sphere(f"DeerEarIn_{s}", 0.052, (s * 0.26, -0.01, 0.18), (1.15, 0.28, 0.48), (0, -s * 0.35, 0), mats["muzzle"], subsurf=1)
            create_sphere(f"DeerSpot_{s}", 0.022, (s * 0.16, -0.21, 0.15), (1.1, 0.4, 0.9), (0, 0, 0), mats["detail"], subsurf=0)
        add_sculpted_snout(mats, y=-0.285, z=-0.058, rx=0.115, ry=0.112, rz=0.082, nose_r=0.030, nose_mat="nose_dark", smile_w=0.042)
        add_happy_eyes(mats, x=0.112, y=-0.278, z=0.055, r=0.038)

    elif sid == "crab":
        # Vibrant red crab shell head + cute stalked eyes + top shell ridges + feelers + joyful big smile
        create_sphere("CrabLower", 1.0, (0, -0.05, -0.08), (0.28, 0.25, 0.16), (0, 0, 0), mats["muzzle"], subsurf=1)
        for s in (-1, 1):
            create_capsule(f"CrabEyeStalk_{s}", 0.026, 0.14, (s * 0.105, -0.16, 0.295), (-0.35, -s * 0.12, 0), mat=mats["base"])
            create_capsule(f"CrabFeeler_{s}", 0.012, 0.11, (s * 0.052, -0.26, 0.215), (-0.45, -s * 0.25, 0), mat=mats["accent"])
        for i in (-2, -1, 0, 1, 2):
            create_cone_smooth(f"CrabRidge_{i}", 0.035, 0.008, 0.065, (i * 0.085, 0.0, 0.29 - abs(i) * 0.02), (0.2, -i * 0.15, 0), (1, 0.6, 1), mats["accent"], subsurf=1)
        create_smile_arc("CrabSmile", width=0.072, thickness=0.0085, loc=(0, -0.295, -0.055), mat=mats["smile"])
        add_happy_eyes(mats, x=0.112, y=-0.215, z=0.355, r=0.042, blush_z_off=-0.32)

    else:
        add_round_ears(mats)
        add_sculpted_snout(mats)
        add_happy_eyes(mats)

    return mats


def setup_studio_render(engine_name):
    scene = bpy.context.scene
    scene.render.engine = engine_name
    if engine_name == "CYCLES":
        scene.cycles.device = "CPU"
        scene.cycles.samples = 16
        scene.cycles.use_denoising = True
        scene.cycles.max_bounces = 4
    scene.render.resolution_x = 256
    scene.render.resolution_y = 256
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "AgX" if "AgX" in [i.identifier for i in scene.view_settings.bl_rna.properties["view_transform"].enum_items] else "Filmic"

    # Camera at flattering 3/4 portrait angle
    cam_data = bpy.data.cameras.new("StudioCam")
    cam_data.lens = 48
    cam_obj = bpy.data.objects.new("StudioCam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    cam_obj.location = Vector((0.36, -1.42, 0.18))
    direction = Vector((0.0, -0.04, 0.01)) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.camera = cam_obj

    # 3-point studio lights
    def add_light(name, ltype, energy, loc, color=(1, 1, 1), size=1.5):
        ld = bpy.data.lights.new(name, type=ltype)
        ld.energy = energy
        ld.color = color
        if hasattr(ld, "size"):
            ld.size = size
        lo = bpy.data.objects.new(name, ld)
        bpy.context.collection.objects.link(lo)
        lo.location = loc
        d = Vector((0, 0, 0)) - lo.location
        lo.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()

    add_light("KeyLight", "AREA", 180, (1.4, -1.8, 1.8), (1.0, 0.97, 0.92), 1.8)
    add_light("FillLight", "AREA", 95, (-1.6, -1.4, 0.8), (0.88, 0.95, 1.0), 2.2)
    add_light("RimLight", "AREA", 140, (0.0, 1.5, 1.4), (1.0, 0.96, 0.85), 1.5)


def export_glb_and_render_thumbs(spec, engine_name):
    sid = spec["id"]
    mats = build_animal_head(spec)

    # Export clean head-only .glb
    glb_path = os.path.join(GLB_OUT_DIR, f"{sid}.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb_path,
        export_format="GLB",
        export_apply=True,
        export_yup=True,
        export_materials="EXPORT",
    )
    if GLB_ONLY:
        return

    # Add temporary white lab coat collar bust for thumbnail rendering only
    collar_mat = make_mat("mat_collar_tmp", "#F8FAFC", roughness=0.55)
    create_cone_smooth("TmpCollar", 0.23, 0.16, 0.12, (0, 0, -0.32), (0, 0, 0), (1, 0.9, 1), collar_mat, subsurf=1)
    setup_studio_render(engine_name)

    for idx, tone in enumerate(spec["tones"]):
        set_mat_color(mats["base"], tone["base"])
        set_mat_color(mats["muzzle"], tone["muzzle"])
        set_mat_color(mats["accent"], tone["accent"])
        set_mat_color(mats["detail"], tone["detail"])
        out_png = os.path.join(THUMB_OUT_DIR, f"{sid}_{idx}.png")
        bpy.context.scene.render.filepath = out_png
        bpy.ops.render.render(write_still=True)


def render_human_3d_thumbs(engine_name):
    for variant in ("female", "male"):
        clear_scene()
        is_male = variant == "male"
        skin_mat = make_mat("mat_h_skin", "#F6C9B2", roughness=0.50)
        hair_mat = make_mat("mat_h_hair", "#4A2E22" if not is_male else "#2D1E18", roughness=0.45)
        eye_mat = make_mat("mat_h_eye", "#18202C", roughness=0.10, specular=0.9)
        sclera_mat = make_mat("mat_h_sclera", "#FFFFFF", roughness=0.18, specular=0.7)
        shine_mat = make_mat("mat_h_shine", "#FFFFFF", roughness=0.05, specular=1.0)
        blush_mat = make_mat("mat_h_blush", "#F7A6B8", roughness=0.68)
        smile_mat = make_mat("mat_h_smile", "#C84B59", roughness=0.38)
        collar_mat = make_mat("mat_h_collar", "#F8FAFC", roughness=0.55)

        create_sphere("HumanHead", 0.295, (0, 0, 0.01), (1.0, 0.96, 1.02), (0, 0, 0), skin_mat, subsurf=2, segs=24, rings=18)
        # Ears
        for s in (-1, 1):
            create_sphere(f"HEar_{s}", 0.055, (s * 0.295, 0.01, -0.01), (0.45, 0.75, 1.15), (0, 0, 0), skin_mat, subsurf=1)
        # Hair cap + bangs (kept back/up so forehead & eyes sit cleanly on skin)
        create_sphere("HairCap", 0.306, (0, 0.062, 0.088), (1.01, 0.98, 0.96), (0, 0, 0), hair_mat, subsurf=1, segs=20, rings=14)
        create_sphere("HairBangs", 0.20, (0, -0.155, 0.225), (1.24, 0.55, 0.45), (0.38, 0, 0), hair_mat, subsurf=1)
        if not is_male:
            # Cute side locks / twin waves
            for s in (-1, 1):
                create_capsule(f"SideHair_{s}", 0.088, 0.36, (s * 0.255, 0.02, -0.04), (0, s * 0.12, 0), (0.85, 0.95, 1.0), hair_mat)
        # Eyes + smile + blush
        for s in (-1, 1):
            create_sphere(f"HSclera_{s}", 0.040, (s * 0.105, -0.275, 0.032), (1.02, 0.45, 1.08), (0, 0, -s * 0.22), sclera_mat, subsurf=1)
            create_sphere(f"HIris_{s}", 0.032, (s * 0.105, -0.282, 0.032), (1.0, 0.52, 1.05), (0, 0, -s * 0.22), eye_mat, subsurf=1)
            create_sphere(f"HShine_{s}", 0.011, (s * 0.105 - 0.007, -0.298, 0.042), (1, 0.7, 1), (0, 0, 0), shine_mat, subsurf=0)
            create_sphere(f"HBlush_{s}", 0.028, (s * 0.165, -0.255, -0.035), (1.18, 0.28, 0.62), (0, 0, -s * 0.34), blush_mat, subsurf=0)
        create_smile_arc("HSmile", width=0.044, thickness=0.0075, loc=(0, -0.288, -0.068), mat=smile_mat)
        create_cone_smooth("HCollar", 0.23, 0.16, 0.12, (0, 0, -0.31), (0, 0, 0), (1, 0.9, 1), collar_mat, subsurf=1)

        setup_studio_render(engine_name)
        bpy.context.scene.render.filepath = os.path.join(THUMB_OUT_DIR, f"human_{variant}.png")
        bpy.ops.render.render(write_still=True)


def main():
    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        animals = json.load(f)

    # Detect available EEVEE engine
    clear_scene()
    engine_name = "CYCLES"
    print(f"Using Blender render engine: {engine_name} (CPU 16spp) for {len(animals)} animals + 2 human busts")

    for i, spec in enumerate(animals, 1):
        if ONLY_IDS is not None and spec["id"] not in ONLY_IDS:
            continue
        print(f"[{i}/{len(animals)}] Building {spec['id']}...")
        export_glb_and_render_thumbs(spec, engine_name)

    if not GLB_ONLY and ONLY_IDS is None:
        print("Rendering 3D Human Female & Male thumbnails...")
        render_human_3d_thumbs(engine_name)
    print("Done!")


if __name__ == "__main__":
    main()
