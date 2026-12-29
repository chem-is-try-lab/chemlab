#!/usr/bin/env python3
"""
v40 Bespoke Shop Overhaul: Builds 72 genuinely distinct, multi-part 3D .glb models + 256x256 PNG thumbnails.
- 18 Benches, Stools & Functional Sinks (including 3 upgraded Gem/Diamond Flagships)
- 28 Furniture, Arcade/Toy Machines, HK Nostalgia, Creative Chem & Decor (including 3 Flagships)
- 15 Wall Items (including 3 Flagships)
- 11 Wear / Accessories (including 3 Flagships)
"""
import bpy
import bmesh
import math
import os
from mathutils import Vector, Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
MODELS_DIR = os.path.join(ROOT, 'assets', 'models')
THUMBS_DIR = os.path.join(ROOT, 'assets', 'thumbnails')

os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(THUMBS_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, hex_color, roughness=0.42, metallic=0.08, alpha=1.0, emissive=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    h = hex_color.lstrip('#')
    r, g, b = (int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4))
    bsdf.inputs['Base Color'].default_value = (r, g, b, 1.0)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if alpha < 0.999:
        bsdf.inputs['Alpha'].default_value = alpha
        if hasattr(mat, 'blend_method'):
            mat.blend_method = 'BLEND'
    if emissive > 0.0:
        if 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = (r, g, b, 1.0)
            bsdf.inputs['Emission Strength'].default_value = emissive
        elif 'Emission' in bsdf.inputs:
            bsdf.inputs['Emission'].default_value = (r, g, b, 1.0)
    return mat


def assign_mat(bm, faces, mat_idx):
    for f in faces:
        f.material_index = mat_idx


def add_box(bm, sx, sy, sz, loc=(0, 0, 0), rot=(0, 0, 0), mat_idx=0):
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res['verts']
    for v in verts:
        v.co.x *= sx
        v.co.y *= sy
        v.co.z *= sz
    if any(rot):
        bmesh.ops.rotate(bm, verts=verts, matrix=Euler(rot, 'XYZ').to_matrix())
    bmesh.ops.translate(bm, verts=verts, vec=Vector(loc))
    faces = {f for v in verts for f in v.link_faces}
    assign_mat(bm, faces, mat_idx)
    return verts


def add_cyl(bm, r1, r2, depth, segs=20, loc=(0, 0, 0), rot=(0, 0, 0), mat_idx=0):
    res = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=False, segments=segs,
        radius1=r1, radius2=r2, depth=depth
    )
    verts = res['verts']
    if any(rot):
        bmesh.ops.rotate(bm, verts=verts, matrix=Euler(rot, 'XYZ').to_matrix())
    bmesh.ops.translate(bm, verts=verts, vec=Vector(loc))
    faces = {f for v in verts for f in v.link_faces}
    assign_mat(bm, faces, mat_idx)
    return verts


def add_sphere(bm, radius, segs=16, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0), mat_idx=0):
    res = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=max(8, segs // 2), radius=radius)
    verts = res['verts']
    for v in verts:
        v.co.x *= scale[0]
        v.co.y *= scale[1]
        v.co.z *= scale[2]
    if any(rot):
        bmesh.ops.rotate(bm, verts=verts, matrix=Euler(rot, 'XYZ').to_matrix())
    bmesh.ops.translate(bm, verts=verts, vec=Vector(loc))
    faces = {f for v in verts for f in v.link_faces}
    assign_mat(bm, faces, mat_idx)
    return verts


def add_diamond(bm, radius, loc=(0, 0, 0), rot=(0, 0, 0), scale=(1, 1, 1.35), mat_idx=0):
    res = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=True, segments=8,
        radius1=radius, radius2=radius * 0.45, depth=radius * 0.55
    )
    v_top = res['verts']
    bmesh.ops.translate(bm, verts=v_top, vec=Vector((0, 0, radius * 0.275)))
    res2 = bmesh.ops.create_cone(
        bm, cap_ends=True, cap_tris=True, segments=8,
        radius1=0.001, radius2=radius, depth=radius * 1.1
    )
    v_bot = res2['verts']
    bmesh.ops.translate(bm, verts=v_bot, vec=Vector((0, 0, -radius * 0.55)))
    verts = v_top + v_bot
    for v in verts:
        v.co.x *= scale[0]
        v.co.y *= scale[1]
        v.co.z *= scale[2]
    if any(rot):
        bmesh.ops.rotate(bm, verts=verts, matrix=Euler(rot, 'XYZ').to_matrix())
    bmesh.ops.translate(bm, verts=verts, vec=Vector(loc))
    faces = {f for v in verts for f in v.link_faces}
    assign_mat(bm, faces, mat_idx)
    return verts


def add_torus(bm, major_r, minor_r, seg_maj=24, seg_min=10, loc=(0, 0, 0), rot=(0, 0, 0), mat_idx=0, arc=math.pi * 2):
    verts_grid = []
    closed = abs(arc - math.pi * 2) < 1e-3
    steps = seg_maj if closed else seg_maj + 1
    for i in range(steps):
        u = (i / seg_maj) * arc
        cu, su = math.cos(u), math.sin(u)
        ring = []
        for j in range(seg_min):
            v = (j / seg_min) * math.pi * 2
            cv, sv = math.cos(v), math.sin(v)
            x = (major_r + minor_r * cv) * cu
            y = (major_r + minor_r * cv) * su
            z = minor_r * sv
            ring.append(bm.verts.new((x, y, z)))
        verts_grid.append(ring)
    faces = []
    n_rings = len(verts_grid)
    end_i = n_rings if closed else n_rings - 1
    for i in range(end_i):
        ni = (i + 1) % n_rings
        for j in range(seg_min):
            nj = (j + 1) % seg_min
            f = bm.faces.new((verts_grid[i][j], verts_grid[ni][j], verts_grid[ni][nj], verts_grid[i][nj]))
            faces.append(f)
    all_v = [v for r in verts_grid for v in r]
    if any(rot):
        bmesh.ops.rotate(bm, verts=all_v, matrix=Euler(rot, 'XYZ').to_matrix())
    bmesh.ops.translate(bm, verts=all_v, vec=Vector(loc))
    assign_mat(bm, faces, mat_idx)
    return all_v


class Palette:
    def __init__(self):
        self.mats = []

    def add(self, name, hex_color, roughness=0.42, metallic=0.08, alpha=1.0, emissive=0.0):
        idx = len(self.mats)
        self.mats.append(make_mat(name, hex_color, roughness, metallic, alpha, emissive))
        return idx


def finalize_mesh(item_id, bm, pal):
    mesh = bpy.data.meshes.new(item_id)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(item_id, mesh)
    bpy.context.collection.objects.link(obj)
    for m in pal.mats:
        obj.data.materials.append(m)
    return obj


# ═══════════════════════════════════════════════════════════════════════════
# 1. BENCHES, STOOLS & FUNCTIONAL SINKS (18)
# ═══════════════════════════════════════════════════════════════════════════

def build_bench_periodic_table(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#1E293B', 0.35, 0.25)
    m_top = p.add('mat_top', '#F8FAFC', 0.25, 0.05)
    m_gold = p.add('mat_accent', '#D97706', 0.22, 0.8)
    m_t1 = p.add('mat_tile_cyan', '#0EA5E9', 0.25, 0.1)
    m_t2 = p.add('mat_tile_rose', '#F43F5E', 0.25, 0.1)
    m_t3 = p.add('mat_tile_lime', '#22C55E', 0.25, 0.1)
    m_t4 = p.add('mat_tile_amber', '#F59E0B', 0.25, 0.1)
    m_glass = p.add('mat_glass', '#BAE6FD', 0.08, 0.1, alpha=0.55)
    # 4 legs + frame
    for lx in (-0.82, 0.82):
        for ly in (-0.34, 0.34):
            add_cyl(bm, 0.036, 0.032, 0.72, 14, (lx, ly, 0.36), mat_idx=m_pri)
            add_cyl(bm, 0.044, 0.044, 0.04, 14, (lx, ly, 0.02), mat_idx=m_gold)
    add_box(bm, 1.72, 0.76, 0.08, (0, 0, 0.70), mat_idx=m_pri)
    add_box(bm, 1.78, 0.82, 0.05, (0, 0, 0.77), mat_idx=m_top)
    # Raised Periodic Table inlaid tiles on tabletop
    tile_mats = [m_t1, m_t2, m_t3, m_t4]
    for col in range(10):
        for row in range(4):
            if row == 0 and 1 <= col <= 8:
                continue
            if row == 1 and 2 <= col <= 7:
                continue
            tx = -0.68 + col * 0.15
            ty = 0.22 - row * 0.14
            add_box(bm, 0.125, 0.115, 0.022, (tx, ty, 0.805), mat_idx=tile_mats[(col + row) % 4])
    # Glass shelf under
    add_box(bm, 1.48, 0.54, 0.025, (0, 0, 0.24), mat_idx=m_glass)
    return finalize_mesh(item_id, bm, p)


def build_bench_hk_cha_chaan_teng(item_id):
    bm, p = bmesh.new(), Palette()
    m_cream = p.add('mat_primary', '#FEFCE8', 0.28, 0.05)
    m_mint = p.add('mat_mint', '#34D399', 0.32, 0.05)
    m_chrome = p.add('mat_chrome', '#E2E8F0', 0.14, 0.9)
    m_red = p.add('mat_accent', '#DC2626', 0.3, 0.2)
    m_soy = p.add('mat_soy', '#451A03', 0.2, 0.1)
    # Chrome edge & pedestal legs
    add_box(bm, 1.76, 0.82, 0.055, (0, 0, 0.77), mat_idx=m_chrome)
    add_box(bm, 1.70, 0.76, 0.06, (0, 0, 0.775), mat_idx=m_cream)
    # Classic checkered inlay
    for ix in range(8):
        for iy in range(4):
            if (ix + iy) % 2 == 0:
                add_box(bm, 0.19, 0.17, 0.012, (-0.665 + ix * 0.19, -0.255 + iy * 0.17, 0.805), mat_idx=m_mint)
    for lx in (-0.52, 0.52):
        add_cyl(bm, 0.045, 0.045, 0.73, 16, (lx, 0, 0.365), mat_idx=m_red)
        add_box(bm, 0.14, 0.58, 0.04, (lx, 0, 0.02), mat_idx=m_chrome)
    # Corner condiment caddy (soy sauce bottle + toothpick jar)
    add_box(bm, 0.22, 0.14, 0.025, (0.64, 0.24, 0.818), mat_idx=m_chrome)
    add_cyl(bm, 0.032, 0.022, 0.13, 12, (0.59, 0.24, 0.89), mat_idx=m_soy)
    add_cyl(bm, 0.028, 0.028, 0.09, 12, (0.68, 0.24, 0.87), mat_idx=m_red)
    return finalize_mesh(item_id, bm, p)


def build_bench_cyber_holo_desk(item_id):
    bm, p = bmesh.new(), Palette()
    m_slate = p.add('mat_primary', '#0F172A', 0.28, 0.5)
    m_silver = p.add('mat_silver', '#64748B', 0.2, 0.85)
    m_glow = p.add('mat_emissive', '#22D3EE', 0.15, 0.1, emissive=3.2)
    # Angled sci-fi legs
    for lx in (-0.76, 0.76):
        add_box(bm, 0.10, 0.64, 0.06, (lx, 0, 0.03), mat_idx=m_slate)
        add_box(bm, 0.09, 0.12, 0.72, (lx, -0.14, 0.38), (0.25, 0, 0), mat_idx=m_silver)
        add_box(bm, 0.09, 0.12, 0.72, (lx, 0.14, 0.38), (-0.25, 0, 0), mat_idx=m_silver)
        add_box(bm, 0.025, 0.54, 0.025, (lx + (0.05 if lx > 0 else -0.05), 0, 0.40), mat_idx=m_glow)
    # Top slab + glowing neon trim
    add_box(bm, 1.80, 0.84, 0.07, (0, 0, 0.76), mat_idx=m_slate)
    add_box(bm, 1.82, 0.86, 0.022, (0, 0, 0.76), mat_idx=m_glow)
    add_box(bm, 1.56, 0.62, 0.02, (0, 0, 0.798), mat_idx=m_silver)
    return finalize_mesh(item_id, bm, p)


def build_bench_bamboo_tea_prep(item_id):
    bm, p = bmesh.new(), Palette()
    m_bamboo = p.add('mat_primary', '#D97706', 0.48, 0.05)
    m_stone = p.add('mat_stone', '#334155', 0.55, 0.1)
    m_brass = p.add('mat_accent', '#F59E0B', 0.22, 0.85)
    for lx in (-0.36, 0.36):
        for ly in (-0.34, 0.34):
            add_cyl(bm, 0.038, 0.034, 0.74, 12, (lx, ly, 0.37), mat_idx=m_bamboo)
    add_box(bm, 0.86, 0.80, 0.10, (0, 0, 0.73), mat_idx=m_bamboo)
    add_box(bm, 0.72, 0.66, 0.03, (0, 0, 0.79), mat_idx=m_stone)
    # Bamboo slatted lower shelf + side towel rail
    for i in range(5):
        add_box(bm, 0.74, 0.09, 0.025, (0, -0.26 + i * 0.13, 0.20), mat_idx=m_bamboo)
    add_cyl(bm, 0.014, 0.014, 0.54, 10, (0.47, 0, 0.72), (math.pi / 2, 0, 0), mat_idx=m_brass)
    return finalize_mesh(item_id, bm, p)


def build_bench_industrial_steamer(item_id):
    bm, p = bmesh.new(), Palette()
    m_iron = p.add('mat_primary', '#1E293B', 0.45, 0.75)
    m_oak = p.add('mat_oak', '#92400E', 0.5, 0.05)
    m_copper = p.add('mat_copper', '#C2410C', 0.25, 0.85)
    m_dial = p.add('mat_dial', '#FEF3C7', 0.3, 0.1)
    for lx in (-0.36, 0.36):
        for ly in (-0.34, 0.34):
            add_box(bm, 0.07, 0.07, 0.74, (lx, ly, 0.37), mat_idx=m_iron)
    add_box(bm, 0.86, 0.80, 0.18, (0, 0, 0.64), mat_idx=m_iron)
    add_box(bm, 0.88, 0.82, 0.055, (0, 0, 0.77), mat_idx=m_oak)
    # Side copper steam pipe & gauge
    add_cyl(bm, 0.025, 0.025, 0.52, 12, (-0.46, 0.15, 0.48), mat_idx=m_copper)
    add_cyl(bm, 0.065, 0.065, 0.03, 16, (-0.46, 0.15, 0.76), (0, math.pi / 2, 0), mat_idx=m_copper)
    add_cyl(bm, 0.05, 0.05, 0.035, 16, (-0.46, 0.15, 0.76), (0, math.pi / 2, 0), mat_idx=m_dial)
    return finalize_mesh(item_id, bm, p)


def build_bench_diamond_atelier(item_id):
    bm, p = bmesh.new(), Palette()
    m_gold = p.add('mat_gold', '#FBBF24', 0.18, 0.92)
    m_quartz = p.add('mat_primary', '#F8FAFC', 0.12, 0.15)
    m_dia = p.add('mat_emissive', '#7DD3FC', 0.06, 0.25, alpha=0.88, emissive=1.1)
    # Ornate diamond-faceted legs + gold capitals
    for lx in (-0.78, 0.78):
        for ly in (-0.33, 0.33):
            add_diamond(bm, 0.08, (lx, ly, 0.38), scale=(1.0, 1.0, 3.2), mat_idx=m_dia)
            add_cyl(bm, 0.075, 0.055, 0.08, 12, (lx, ly, 0.04), mat_idx=m_gold)
            add_cyl(bm, 0.055, 0.075, 0.08, 12, (lx, ly, 0.68), mat_idx=m_gold)
    add_box(bm, 1.78, 0.80, 0.06, (0, 0, 0.74), mat_idx=m_gold)
    add_box(bm, 1.72, 0.74, 0.05, (0, 0, 0.78), mat_idx=m_quartz)
    # Corner jewel finials
    for lx in (-0.82, 0.82):
        for ly in (-0.34, 0.34):
            add_diamond(bm, 0.05, (lx, ly, 0.85), mat_idx=m_dia)
    return finalize_mesh(item_id, bm, p)


def build_stool_hk_plastic_red(item_id):
    bm, p = bmesh.new(), Palette()
    m_red = p.add('mat_primary', '#DC2626', 0.26, 0.05)
    m_dark = p.add('mat_hole', '#7F1D1D', 0.4, 0.05)
    # Classic round plastic seat with finger slot
    add_cyl(bm, 0.19, 0.18, 0.045, 24, (0, 0, 0.46), mat_idx=m_red)
    add_box(bm, 0.08, 0.032, 0.05, (0, 0, 0.465), mat_idx=m_dark)
    # 4 splayed plastic legs + cross-brace ring
    for ang in (0.785, 2.356, 3.927, 5.498):
        lx, ly = math.cos(ang) * 0.15, math.sin(ang) * 0.15
        add_cyl(bm, 0.026, 0.020, 0.46, 10, (lx, ly, 0.23), (math.sin(ang) * 0.12, -math.cos(ang) * 0.12, 0), mat_idx=m_red)
    add_torus(bm, 0.145, 0.015, 20, 8, (0, 0, 0.20), mat_idx=m_red)
    return finalize_mesh(item_id, bm, p)


def build_stool_milk_crate_retro(item_id):
    bm, p = bmesh.new(), Palette()
    m_teal = p.add('mat_primary', '#0D9488', 0.42, 0.05)
    m_cush = p.add('mat_cushion', '#FEF3C7', 0.72, 0.02)
    m_stripe = p.add('mat_accent', '#F97316', 0.65, 0.02)
    # Slatted crate walls
    add_box(bm, 0.36, 0.36, 0.04, (0, 0, 0.02), mat_idx=m_teal)
    for lx in (-0.16, 0.16):
        for ly in (-0.16, 0.16):
            add_box(bm, 0.04, 0.04, 0.36, (lx, ly, 0.20), mat_idx=m_teal)
    for z in (0.10, 0.22, 0.34):
        for s in (-0.16, 0.16):
            add_box(bm, 0.36, 0.025, 0.045, (0, s, z), mat_idx=m_teal)
            add_box(bm, 0.025, 0.36, 0.045, (s, 0, z), mat_idx=m_teal)
    # Cushion on top
    add_box(bm, 0.38, 0.38, 0.08, (0, 0, 0.42), mat_idx=m_cush)
    add_box(bm, 0.39, 0.10, 0.085, (0, 0, 0.422), mat_idx=m_stripe)
    return finalize_mesh(item_id, bm, p)


def build_stool_beanbag_lounge(item_id):
    bm, p = bmesh.new(), Palette()
    m_velvet = p.add('mat_primary', '#7C3AED', 0.85, 0.02)
    m_seam = p.add('mat_accent', '#DDD6FE', 0.75, 0.02)
    add_sphere(bm, 0.28, 22, (0, 0, 0.20), (1.05, 1.05, 0.78), mat_idx=m_velvet)
    add_sphere(bm, 0.20, 18, (0, 0.08, 0.34), (0.95, 0.72, 0.85), mat_idx=m_velvet)
    add_torus(bm, 0.26, 0.014, 24, 8, (0, 0, 0.21), mat_idx=m_seam)
    return finalize_mesh(item_id, bm, p)


def build_stool_gaming_racing(item_id):
    bm, p = bmesh.new(), Palette()
    m_blk = p.add('mat_primary', '#1E293B', 0.38, 0.15)
    m_red = p.add('mat_accent', '#EF4444', 0.4, 0.05)
    m_chr = p.add('mat_chrome', '#CBD5E1', 0.18, 0.85)
    # 5-star caster base
    add_cyl(bm, 0.032, 0.032, 0.32, 12, (0, 0, 0.20), mat_idx=m_chr)
    for i in range(5):
        a = i * math.pi * 2 / 5
        add_box(bm, 0.22, 0.035, 0.03, (math.cos(a) * 0.11, math.sin(a) * 0.11, 0.05), (0, 0, a), mat_idx=m_chr)
        add_cyl(bm, 0.025, 0.025, 0.025, 10, (math.cos(a) * 0.20, math.sin(a) * 0.20, 0.025), (math.pi / 2, 0, a), mat_idx=m_blk)
    # Bucket seat + high racing backrest + armrests
    add_box(bm, 0.44, 0.44, 0.08, (0, 0, 0.39), mat_idx=m_blk)
    add_box(bm, 0.38, 0.10, 0.62, (0, 0.20, 0.72), (-0.12, 0, 0), mat_idx=m_blk)
    add_box(bm, 0.24, 0.11, 0.44, (0, 0.19, 0.72), (-0.12, 0, 0), mat_idx=m_red)
    add_box(bm, 0.22, 0.07, 0.10, (0, 0.14, 0.96), mat_idx=m_red)
    for sx in (-0.25, 0.25):
        add_box(bm, 0.05, 0.26, 0.04, (sx, 0.02, 0.54), mat_idx=m_blk)
        add_box(bm, 0.04, 0.04, 0.14, (sx, 0.04, 0.46), mat_idx=m_chr)
    return finalize_mesh(item_id, bm, p)


def build_stool_drum_throne(item_id):
    bm, p = bmesh.new(), Palette()
    m_chr = p.add('mat_chrome', '#E2E8F0', 0.15, 0.9)
    m_red = p.add('mat_primary', '#991B1B', 0.55, 0.05)
    m_blk = p.add('mat_trim', '#18181B', 0.45, 0.1)
    add_cyl(bm, 0.024, 0.024, 0.38, 12, (0, 0, 0.25), mat_idx=m_chr)
    for i in range(3):
        a = i * math.pi * 2 / 3
        add_cyl(bm, 0.016, 0.016, 0.30, 10, (math.cos(a) * 0.11, math.sin(a) * 0.11, 0.11), (math.sin(a) * 0.7, -math.cos(a) * 0.7, 0), mat_idx=m_chr)
    add_cyl(bm, 0.19, 0.19, 0.11, 24, (0, 0, 0.48), mat_idx=m_blk)
    add_cyl(bm, 0.185, 0.185, 0.03, 24, (0, 0, 0.535), mat_idx=m_red)
    return finalize_mesh(item_id, bm, p)


def build_stool_emerald_crown(item_id):
    bm, p = bmesh.new(), Palette()
    m_gold = p.add('mat_gold', '#FBBF24', 0.18, 0.92)
    m_em = p.add('mat_primary', '#059669', 0.35, 0.15)
    m_gem = p.add('mat_emissive', '#34D399', 0.08, 0.2, alpha=0.9, emissive=1.0)
    # Golden cabriole legs + cushion
    for ang in (0.785, 2.356, 3.927, 5.498):
        add_cyl(bm, 0.028, 0.020, 0.44, 12, (math.cos(ang) * 0.16, math.sin(ang) * 0.16, 0.22), mat_idx=m_gold)
    add_cyl(bm, 0.22, 0.21, 0.09, 24, (0, 0, 0.46), mat_idx=m_em)
    add_torus(bm, 0.22, 0.018, 24, 10, (0, 0, 0.46), mat_idx=m_gold)
    # Crown backrest with 5 emerald spires
    for i, a in enumerate((-0.7, -0.35, 0, 0.35, 0.7)):
        x, y = math.sin(a) * 0.20, math.cos(a) * 0.20
        h = 0.26 if i == 2 else (0.20 if i in (1, 3) else 0.15)
        add_cyl(bm, 0.018, 0.010, h, 10, (x, y, 0.50 + h * 0.5), mat_idx=m_gold)
        add_diamond(bm, 0.042 if i == 2 else 0.028, (x, y, 0.51 + h), mat_idx=m_gem)
    return finalize_mesh(item_id, bm, p)


def build_tap_porcelain_farm(item_id):
    bm, p = bmesh.new(), Palette()
    m_porc = p.add('mat_primary', '#F8FAFC', 0.18, 0.05)
    m_brass = p.add('mat_accent', '#D97706', 0.2, 0.85)
    m_water = p.add('mat_water', '#38BDF8', 0.08, 0.1, alpha=0.65)
    m_oak = p.add('mat_oak', '#92400E', 0.5, 0.05)
    add_box(bm, 0.84, 0.72, 0.52, (0, 0, 0.26), mat_idx=m_oak)
    add_box(bm, 0.82, 0.70, 0.28, (0, 0, 0.66), mat_idx=m_porc)
    add_box(bm, 0.68, 0.52, 0.04, (0, -0.02, 0.74), mat_idx=m_water)
    add_cyl(bm, 0.02, 0.02, 0.22, 12, (0, 0.28, 0.90), mat_idx=m_brass)
    add_torus(bm, 0.08, 0.016, 16, 8, (0, 0.20, 1.00), (0, math.pi / 2, 0), arc=math.pi, mat_idx=m_brass)
    return finalize_mesh(item_id, bm, p)


def build_tap_retro_diner_chrome(item_id):
    bm, p = bmesh.new(), Palette()
    m_mint = p.add('mat_primary', '#34D399', 0.25, 0.1)
    m_chr = p.add('mat_chrome', '#E2E8F0', 0.12, 0.92)
    m_wht = p.add('mat_white', '#FFFFFF', 0.2, 0.05)
    m_water = p.add('mat_water', '#38BDF8', 0.08, 0.1, alpha=0.65)
    add_box(bm, 0.84, 0.72, 0.78, (0, 0, 0.39), mat_idx=m_mint)
    add_box(bm, 0.86, 0.74, 0.04, (0, 0, 0.79), mat_idx=m_chr)
    add_box(bm, 0.68, 0.52, 0.04, (0, -0.02, 0.795), mat_idx=m_water)
    add_box(bm, 0.84, 0.06, 0.24, (0, 0.34, 0.92), mat_idx=m_wht)
    for sx in (-0.18, 0.18):
        add_cyl(bm, 0.018, 0.018, 0.18, 12, (sx, 0.28, 0.90), mat_idx=m_chr)
        add_torus(bm, 0.06, 0.014, 14, 8, (sx, 0.22, 0.99), (0, math.pi / 2, 0), arc=math.pi, mat_idx=m_chr)
    return finalize_mesh(item_id, bm, p)


def build_tap_bamboo_zen_fountain(item_id):
    bm, p = bmesh.new(), Palette()
    m_stone = p.add('mat_primary', '#475569', 0.68, 0.05)
    m_bam = p.add('mat_bamboo', '#CA8A04', 0.42, 0.05)
    m_water = p.add('mat_water', '#22D3EE', 0.06, 0.1, alpha=0.7)
    add_cyl(bm, 0.28, 0.34, 0.68, 18, (0, 0, 0.34), mat_idx=m_stone)
    add_cyl(bm, 0.38, 0.36, 0.18, 20, (0, 0, 0.74), mat_idx=m_stone)
    add_cyl(bm, 0.31, 0.31, 0.04, 20, (0, 0, 0.815), mat_idx=m_water)
    add_cyl(bm, 0.032, 0.032, 0.34, 12, (0, 0.26, 0.94), mat_idx=m_bam)
    add_cyl(bm, 0.025, 0.022, 0.24, 12, (0, 0.16, 1.04), (1.25, 0, 0), mat_idx=m_bam)
    return finalize_mesh(item_id, bm, p)


def build_tap_industrial_drum_wash(item_id):
    bm, p = bmesh.new(), Palette()
    m_drum = p.add('mat_primary', '#1D4ED8', 0.36, 0.55)
    m_cop = p.add('mat_copper', '#C2410C', 0.22, 0.88)
    m_red = p.add('mat_valve', '#DC2626', 0.3, 0.2)
    m_water = p.add('mat_water', '#38BDF8', 0.08, 0.1, alpha=0.65)
    add_cyl(bm, 0.34, 0.34, 0.78, 22, (0, 0, 0.39), mat_idx=m_drum)
    for z in (0.18, 0.42, 0.66):
        add_torus(bm, 0.345, 0.016, 22, 8, (0, 0, z), mat_idx=m_drum)
    add_cyl(bm, 0.29, 0.29, 0.03, 20, (0, 0, 0.785), mat_idx=m_water)
    add_cyl(bm, 0.022, 0.022, 0.26, 12, (0, 0.24, 0.91), mat_idx=m_cop)
    add_cyl(bm, 0.02, 0.02, 0.16, 12, (0, 0.17, 1.03), (math.pi / 2, 0, 0), mat_idx=m_cop)
    add_torus(bm, 0.045, 0.010, 14, 6, (0.12, 0.24, 0.92), (0, math.pi / 2, 0), mat_idx=m_red)
    return finalize_mesh(item_id, bm, p)


def build_tap_obsidian_dual(item_id):
    bm, p = bmesh.new(), Palette()
    m_obs = p.add('mat_primary', '#0F172A', 0.22, 0.45)
    m_chr = p.add('mat_chrome', '#94A3B8', 0.15, 0.9)
    m_glow = p.add('mat_emissive', '#22D3EE', 0.1, 0.1, emissive=2.5)
    add_box(bm, 0.86, 0.74, 0.78, (0, 0, 0.39), mat_idx=m_obs)
    add_box(bm, 0.72, 0.54, 0.04, (0, -0.02, 0.77), mat_idx=m_glow)
    for sx in (-0.18, 0.18):
        add_box(bm, 0.035, 0.04, 0.22, (sx, 0.28, 0.88), mat_idx=m_chr)
        add_box(bm, 0.035, 0.14, 0.03, (sx, 0.22, 0.98), mat_idx=m_chr)
    return finalize_mesh(item_id, bm, p)


def build_tap_sapphire_cascade(item_id):
    bm, p = bmesh.new(), Palette()
    m_gold = p.add('mat_gold', '#FBBF24', 0.18, 0.92)
    m_sap = p.add('mat_primary', '#1D4ED8', 0.12, 0.25)
    m_water = p.add('mat_emissive', '#60A5FA', 0.06, 0.15, alpha=0.82, emissive=1.4)
    add_cyl(bm, 0.36, 0.28, 0.56, 16, (0, 0, 0.28), mat_idx=m_sap)
    add_cyl(bm, 0.42, 0.34, 0.24, 16, (0, 0, 0.68), mat_idx=m_gold)
    add_cyl(bm, 0.36, 0.36, 0.04, 18, (0, 0, 0.79), mat_idx=m_water)
    # Swan-neck gold fountain + floating sapphire crystal
    add_cyl(bm, 0.03, 0.024, 0.34, 12, (0, 0.26, 0.94), mat_idx=m_gold)
    add_torus(bm, 0.11, 0.018, 16, 8, (0, 0.15, 1.09), (0, math.pi / 2, 0), arc=math.pi, mat_idx=m_gold)
    add_diamond(bm, 0.075, (0, 0.26, 1.15), mat_idx=m_water)
    return finalize_mesh(item_id, bm, p)


# ═══════════════════════════════════════════════════════════════════════════
# 2. FURNITURE, ARCADE/TOY, HK NOSTALGIA, CREATIVE CHEM & DECOR (28)
# ═══════════════════════════════════════════════════════════════════════════

def build_furn_soda_vending_machine(item_id):
    bm, p = bmesh.new(), Palette()
    m_red = p.add('mat_primary', '#DC2626', 0.28, 0.25)
    m_crm = p.add('mat_cream', '#FEF3C7', 0.35, 0.05)
    m_glass = p.add('mat_emissive', '#E0F2FE', 0.08, 0.1, alpha=0.82, emissive=1.1)
    m_c1 = p.add('mat_can1', '#EF4444', 0.25, 0.4)
    m_c2 = p.add('mat_can2', '#22C55E', 0.25, 0.4)
    m_c3 = p.add('mat_can3', '#3B82F6', 0.25, 0.4)
    m_chr = p.add('mat_chrome', '#CBD5E1', 0.18, 0.85)
    # Main cabinet
    add_box(bm, 0.82, 0.62, 1.62, (0, 0, 0.81), mat_idx=m_red)
    add_box(bm, 0.84, 0.64, 0.10, (0, 0, 1.59), mat_idx=m_crm)
    # Illuminated soda display window + 3 rows of colorful cans
    add_box(bm, 0.48, 0.04, 0.82, (-0.08, -0.30, 1.06), mat_idx=m_glass)
    for r_idx, rz in enumerate((0.80, 1.05, 1.30)):
        add_box(bm, 0.44, 0.08, 0.02, (-0.08, -0.25, rz - 0.07), mat_idx=m_chr)
        for c_idx in range(4):
            cx = -0.23 + c_idx * 0.10
            add_cyl(bm, 0.032, 0.032, 0.11, 10, (cx, -0.26, rz), mat_idx=[m_c1, m_c2, m_c3][(r_idx + c_idx) % 3])
    # Side selection panel + dispensing flap
    add_box(bm, 0.16, 0.04, 0.62, (0.27, -0.30, 1.05), mat_idx=m_chr)
    for bz in range(5):
        add_box(bm, 0.08, 0.03, 0.04, (0.27, -0.32, 0.86 + bz * 0.09), mat_idx=m_glass)
    add_box(bm, 0.56, 0.06, 0.22, (0, -0.30, 0.28), mat_idx=m_chr)
    return finalize_mesh(item_id, bm, p)


def build_furn_arcade_basketball(item_id):
    bm, p = bmesh.new(), Palette()
    m_navy = p.add('mat_primary', '#1E3A8A', 0.35, 0.25)
    m_org = p.add('mat_accent', '#F97316', 0.45, 0.05)
    m_wht = p.add('mat_white', '#F8FAFC', 0.25, 0.05)
    m_led = p.add('mat_emissive', '#EF4444', 0.12, 0.1, emissive=3.2)
    m_net = p.add('mat_net', '#E2E8F0', 0.5, 0.05)
    # Base cabinet + angled ball return ramp
    add_box(bm, 0.84, 0.88, 0.68, (0, 0, 0.34), mat_idx=m_navy)
    add_box(bm, 0.78, 0.82, 0.06, (0, -0.02, 0.70), (0.22, 0, 0), mat_idx=m_navy)
    # Tall side poles + backboard + LED scoreboard
    for sx in (-0.38, 0.38):
        add_box(bm, 0.06, 0.06, 1.15, (sx, 0.36, 1.24), mat_idx=m_navy)
    add_box(bm, 0.76, 0.05, 0.52, (0, 0.36, 1.48), mat_idx=m_wht)
    add_box(bm, 0.34, 0.06, 0.18, (0, 0.34, 1.46), mat_idx=m_org)
    add_box(bm, 0.54, 0.06, 0.16, (0, 0.35, 1.80), mat_idx=m_led)
    # Hoop + net
    add_torus(bm, 0.14, 0.018, 18, 8, (0, 0.18, 1.36), mat_idx=m_org)
    add_cyl(bm, 0.13, 0.09, 0.16, 14, (0, 0.18, 1.27), mat_idx=m_net)
    # 3 basketballs waiting on ramp
    for bx, bz in [(-0.18, 0.76), (0.04, 0.78), (0.22, 0.74)]:
        add_sphere(bm, 0.085, 14, (bx, -0.18, bz), mat_idx=m_org)
    return finalize_mesh(item_id, bm, p)


def build_furn_claw_machine(item_id):
    bm, p = bmesh.new(), Palette()
    m_pink = p.add('mat_primary', '#F472B6', 0.3, 0.15)
    m_mint = p.add('mat_mint', '#34D399', 0.3, 0.15)
    m_glass = p.add('mat_glass', '#E0F2FE', 0.06, 0.1, alpha=0.38)
    m_chr = p.add('mat_chrome', '#CBD5E1', 0.15, 0.88)
    m_led = p.add('mat_emissive', '#FDE047', 0.15, 0.1, emissive=2.4)
    # Lower cabinet + control deck
    add_box(bm, 0.82, 0.76, 0.72, (0, 0, 0.36), mat_idx=m_pink)
    add_box(bm, 0.84, 0.20, 0.10, (0, -0.36, 0.72), mat_idx=m_mint)
    add_cyl(bm, 0.012, 0.012, 0.09, 8, (-0.16, -0.40, 0.80), mat_idx=m_chr)
    add_sphere(bm, 0.028, 10, (-0.16, -0.40, 0.85), mat_idx=m_pink)
    add_cyl(bm, 0.032, 0.032, 0.025, 12, (0.08, -0.40, 0.78), mat_idx=m_led)
    # Corner pillars + glass box + top marquee
    for lx in (-0.37, 0.37):
        for ly in (-0.32, 0.32):
            add_box(bm, 0.07, 0.07, 0.84, (lx, ly, 1.14), mat_idx=m_mint)
    add_box(bm, 0.74, 0.64, 0.78, (0, 0, 1.12), mat_idx=m_glass)
    add_box(bm, 0.84, 0.78, 0.18, (0, 0, 1.62), mat_idx=m_pink)
    add_box(bm, 0.72, 0.04, 0.12, (0, -0.39, 1.62), mat_idx=m_led)
    # Plush balls inside + 3-prong claw
    for px, py, pz, mi in [(-0.18, -0.1, 0.82, m_pink), (0.08, 0.05, 0.82, m_mint), (0.20, -0.12, 0.82, m_led), (-0.04, 0.14, 0.82, m_pink)]:
        add_sphere(bm, 0.095, 12, (px, py, pz), mat_idx=mi)
    add_cyl(bm, 0.012, 0.012, 0.34, 8, (0, 0, 1.36), mat_idx=m_chr)
    for a in (0, 2.09, 4.18):
        add_box(bm, 0.015, 0.08, 0.02, (math.cos(a) * 0.05, math.sin(a) * 0.05, 1.16), (0.4, 0, a), mat_idx=m_chr)
    return finalize_mesh(item_id, bm, p)


def build_furn_vinyl_turntable(item_id):
    bm, p = bmesh.new(), Palette()
    m_wal = p.add('mat_primary', '#78350F', 0.45, 0.05)
    m_blk = p.add('mat_vinyl', '#0F172A', 0.18, 0.25)
    m_red = p.add('mat_accent', '#EF4444', 0.3, 0.1)
    m_chr = p.add('mat_chrome', '#E2E8F0', 0.15, 0.9)
    m_led = p.add('mat_emissive', '#FBBF24', 0.15, 0.1, emissive=2.0)
    # Console legs + walnut body
    for lx in (-0.34, 0.34):
        for ly in (-0.22, 0.22):
            add_cyl(bm, 0.024, 0.016, 0.44, 10, (lx, ly, 0.22), mat_idx=m_wal)
    add_box(bm, 0.82, 0.56, 0.26, (0, 0, 0.56), mat_idx=m_wal)
    # Twin front speaker grilles
    for sx in (-0.22, 0.22):
        add_cyl(bm, 0.09, 0.09, 0.02, 18, (sx, -0.28, 0.56), (math.pi / 2, 0, 0), mat_idx=m_blk)
    # Vinyl platter + record + tonearm
    add_cyl(bm, 0.21, 0.21, 0.025, 28, (-0.06, 0, 0.705), mat_idx=m_blk)
    add_cyl(bm, 0.065, 0.065, 0.028, 18, (-0.06, 0, 0.708), mat_idx=m_red)
    add_cyl(bm, 0.012, 0.012, 0.05, 10, (-0.06, 0, 0.72), mat_idx=m_chr)
    add_cyl(bm, 0.010, 0.010, 0.26, 8, (0.22, -0.02, 0.72), (1.35, 0, 0.45), mat_idx=m_chr)
    add_sphere(bm, 0.018, 8, (0.30, -0.18, 0.705), mat_idx=m_led)
    return finalize_mesh(item_id, bm, p)


def build_furn_cinema_projector(item_id):
    bm, p = bmesh.new(), Palette()
    m_brass = p.add('mat_brass', '#D97706', 0.22, 0.85)
    m_blk = p.add('mat_primary', '#1E293B', 0.35, 0.45)
    m_glow = p.add('mat_emissive', '#FEF08A', 0.1, 0.1, emissive=3.8)
    # Tripod legs
    for i in range(3):
        a = i * math.pi * 2 / 3
        add_cyl(bm, 0.022, 0.016, 0.92, 10, (math.cos(a) * 0.18, math.sin(a) * 0.18, 0.44), (math.sin(a) * 0.38, -math.cos(a) * 0.38, 0), mat_idx=m_brass)
    add_box(bm, 0.34, 0.22, 0.22, (0, 0, 0.98), mat_idx=m_blk)
    # Dual film reels on top
    for ry in (-0.12, 0.12):
        add_cyl(bm, 0.14, 0.14, 0.035, 22, (0, ry, 1.22), (0, math.pi / 2, 0), mat_idx=m_brass)
        add_cyl(bm, 0.05, 0.05, 0.04, 14, (0, ry, 1.22), (0, math.pi / 2, 0), mat_idx=m_blk)
    # Glowing projector lens
    add_cyl(bm, 0.065, 0.085, 0.14, 16, (0, -0.18, 0.98), (math.pi / 2, 0, 0), mat_idx=m_brass)
    add_cyl(bm, 0.06, 0.06, 0.02, 16, (0, -0.25, 0.98), (math.pi / 2, 0, 0), mat_idx=m_glow)
    return finalize_mesh(item_id, bm, p)


def build_furn_gachapon_machine(item_id):
    bm, p = bmesh.new(), Palette()
    m_red = p.add('mat_primary', '#EF4444', 0.28, 0.2)
    m_wht = p.add('mat_white', '#F8FAFC', 0.25, 0.05)
    m_glass = p.add('mat_glass', '#E0F2FE', 0.06, 0.1, alpha=0.38)
    m_chr = p.add('mat_chrome', '#CBD5E1', 0.15, 0.9)
    m_c1 = p.add('mat_c1', '#FBBF24', 0.25, 0.1)
    m_c2 = p.add('mat_c2', '#38BDF8', 0.25, 0.1)
    m_c3 = p.add('mat_c3', '#EC4899', 0.25, 0.1)
    add_box(bm, 0.44, 0.42, 0.56, (0, 0, 0.28), mat_idx=m_red)
    add_box(bm, 0.40, 0.38, 0.34, (0, 0, 0.72), mat_idx=m_wht)
    # Rotary crank + coin slot
    add_cyl(bm, 0.055, 0.055, 0.03, 16, (0, -0.20, 0.72), (math.pi / 2, 0, 0), mat_idx=m_chr)
    add_box(bm, 0.12, 0.04, 0.025, (0, -0.22, 0.72), mat_idx=m_chr)
    # Clear dome packed with colorful capsules
    add_sphere(bm, 0.22, 20, (0, 0, 1.06), mat_idx=m_glass)
    add_cyl(bm, 0.18, 0.22, 0.04, 20, (0, 0, 1.26), mat_idx=m_red)
    for cx, cy, cz, cm in [(-0.08, -0.05, 0.98, m_c1), (0.08, 0.04, 0.99, m_c2), (0, -0.08, 1.08, m_c3), (0.07, -0.04, 1.12, m_c1), (-0.06, 0.07, 1.09, m_c2)]:
        add_sphere(bm, 0.06, 10, (cx, cy, cz), mat_idx=cm)
    return finalize_mesh(item_id, bm, p)


def build_furn_espresso_station(item_id):
    bm, p = bmesh.new(), Palette()
    m_red = p.add('mat_primary', '#B91C1C', 0.22, 0.35)
    m_chr = p.add('mat_chrome', '#E2E8F0', 0.12, 0.92)
    m_blk = p.add('mat_handle', '#18181B', 0.4, 0.1)
    m_glow = p.add('mat_emissive', '#FDE047', 0.15, 0.1, emissive=2.0)
    add_box(bm, 0.46, 0.38, 0.06, (0, 0, 0.03), mat_idx=m_chr)
    add_box(bm, 0.44, 0.28, 0.34, (0, 0.04, 0.22), mat_idx=m_red)
    add_box(bm, 0.42, 0.26, 0.04, (0, 0.04, 0.40), mat_idx=m_chr)
    # Portafilter + cup + steam wand
    add_cyl(bm, 0.04, 0.04, 0.04, 14, (-0.08, -0.11, 0.25), mat_idx=m_chr)
    add_cyl(bm, 0.015, 0.015, 0.14, 10, (-0.08, -0.18, 0.25), (math.pi / 2, 0, 0), mat_idx=m_blk)
    add_cyl(bm, 0.035, 0.028, 0.06, 14, (-0.08, -0.10, 0.09), mat_idx=m_chr)
    add_cyl(bm, 0.032, 0.026, 0.055, 14, (0.10, 0.04, 0.44), mat_idx=m_chr)
    add_sphere(bm, 0.016, 10, (0.14, -0.11, 0.32), mat_idx=m_glow)
    return finalize_mesh(item_id, bm, p)


def build_furn_mini_fridge_retro(item_id):
    bm, p = bmesh.new(), Palette()
    m_mint = p.add('mat_primary', '#6EE7B7', 0.22, 0.15)
    m_chr = p.add('mat_chrome', '#F1F5F9', 0.12, 0.9)
    m_glow = p.add('mat_emissive', '#FEF08A', 0.15, 0.1, emissive=1.5)
    add_box(bm, 0.56, 0.54, 0.88, (0, 0, 0.44), mat_idx=m_mint)
    add_box(bm, 0.52, 0.50, 0.06, (0, 0, 0.90), mat_idx=m_mint)
    add_box(bm, 0.035, 0.05, 0.24, (0.20, -0.29, 0.64), mat_idx=m_chr)
    add_box(bm, 0.18, 0.02, 0.04, (-0.12, -0.28, 0.78), mat_idx=m_chr)
    add_box(bm, 0.08, 0.02, 0.02, (-0.12, -0.28, 0.72), mat_idx=m_glow)
    return finalize_mesh(item_id, bm, p)


def build_furn_carrom_board_table(item_id):
    bm, p = bmesh.new(), Palette()
    m_wood = p.add('mat_primary', '#92400E', 0.45, 0.05)
    m_board = p.add('mat_board', '#FEF3C7', 0.35, 0.02)
    m_red = p.add('mat_red', '#DC2626', 0.3, 0.05)
    m_grn = p.add('mat_grn', '#16A34A', 0.3, 0.05)
    m_blk = p.add('mat_pocket', '#18181B', 0.6, 0.05)
    # Folding X legs
    for sx in (-0.36, 0.36):
        add_box(bm, 0.05, 0.76, 0.05, (sx, 0, 0.34), (0.75, 0, 0), mat_idx=m_wood)
        add_box(bm, 0.05, 0.76, 0.05, (sx, 0, 0.34), (-0.75, 0, 0), mat_idx=m_wood)
    # Carrom frame + playing surface + 4 corner pockets
    add_box(bm, 0.86, 0.86, 0.07, (0, 0, 0.68), mat_idx=m_wood)
    add_box(bm, 0.74, 0.74, 0.02, (0, 0, 0.715), mat_idx=m_board)
    for px in (-0.32, 0.32):
        for py in (-0.32, 0.32):
            add_cyl(bm, 0.045, 0.045, 0.025, 14, (px, py, 0.72), mat_idx=m_blk)
    # Center ring + red/green carrom men
    add_torus(bm, 0.10, 0.008, 20, 6, (0, 0, 0.728), mat_idx=m_red)
    for i, a in enumerate((0, 1.05, 2.1, 3.14, 4.19, 5.24)):
        add_cyl(bm, 0.022, 0.022, 0.018, 12, (math.cos(a) * 0.055, math.sin(a) * 0.055, 0.734), mat_idx=m_red if i % 2 == 0 else m_grn)
    add_cyl(bm, 0.028, 0.028, 0.02, 14, (0, -0.22, 0.735), mat_idx=m_grn)
    return finalize_mesh(item_id, bm, p)


def build_furn_magazine_rack(item_id):
    bm, p = bmesh.new(), Palette()
    m_oak = p.add('mat_primary', '#B45309', 0.48, 0.05)
    m_brass = p.add('mat_accent', '#F59E0B', 0.22, 0.85)
    m_c1 = p.add('mat_m1', '#EF4444', 0.4, 0.02)
    m_c2 = p.add('mat_m2', '#38BDF8', 0.4, 0.02)
    m_c3 = p.add('mat_m3', '#A855F7', 0.4, 0.02)
    for sx in (-0.28, 0.28):
        add_box(bm, 0.04, 0.34, 0.86, (sx, 0, 0.43), mat_idx=m_oak)
    for tier, (ty, tz) in enumerate([(-0.08, 0.22), (0.0, 0.48), (0.08, 0.74)]):
        add_box(bm, 0.54, 0.03, 0.22, (0, ty, tz), (-0.25, 0, 0), mat_idx=m_oak)
        add_cyl(bm, 0.010, 0.010, 0.54, 8, (0, ty - 0.06, tz - 0.04), (0, math.pi / 2, 0), mat_idx=m_brass)
        for j, mx in enumerate((-0.15, 0.0, 0.15)):
            add_box(bm, 0.13, 0.018, 0.19, (mx, ty - 0.025, tz + 0.04), (-0.25, 0, 0), mat_idx=[m_c1, m_c2, m_c3][(tier + j) % 3])
    return finalize_mesh(item_id, bm, p)


def build_furn_mic_stand_stage(item_id):
    bm, p = bmesh.new(), Palette()
    m_blk = p.add('mat_primary', '#18181B', 0.35, 0.5)
    m_chr = p.add('mat_chrome', '#E2E8F0', 0.12, 0.92)
    m_gold = p.add('mat_accent', '#FBBF24', 0.2, 0.88)
    add_cyl(bm, 0.19, 0.16, 0.045, 24, (0, 0, 0.022), mat_idx=m_blk)
    add_cyl(bm, 0.018, 0.016, 1.18, 12, (0, 0, 0.62), mat_idx=m_chr)
    # Boom arm + retro silver capsule mic + pop filter
    add_cyl(bm, 0.012, 0.012, 0.46, 10, (0, -0.10, 1.24), (1.15, 0, 0), mat_idx=m_chr)
    add_cyl(bm, 0.032, 0.026, 0.07, 14, (0, -0.28, 1.32), (0.3, 0, 0), mat_idx=m_blk)
    add_sphere(bm, 0.042, 14, (0, -0.30, 1.36), (1.0, 1.0, 1.25), mat_idx=m_gold)
    add_cyl(bm, 0.055, 0.055, 0.01, 18, (0, -0.37, 1.34), (math.pi / 2, 0, 0), mat_idx=m_blk)
    return finalize_mesh(item_id, bm, p)


def build_furn_guitar_amp_stand(item_id):
    bm, p = bmesh.new(), Palette()
    m_tweed = p.add('mat_primary', '#D97706', 0.6, 0.05)
    m_blk = p.add('mat_blk', '#18181B', 0.35, 0.3)
    m_sun = p.add('mat_guitar', '#DC2626', 0.22, 0.15)
    m_map = p.add('mat_neck', '#FDE68A', 0.35, 0.05)
    # Tweed guitar amp
    add_box(bm, 0.42, 0.26, 0.42, (0.18, 0.08, 0.21), mat_idx=m_tweed)
    add_box(bm, 0.36, 0.02, 0.32, (0.18, -0.055, 0.20), mat_idx=m_blk)
    # Electric guitar on A-stand
    add_box(bm, 0.03, 0.30, 0.34, (-0.18, 0, 0.17), mat_idx=m_blk)
    add_sphere(bm, 0.15, 16, (-0.18, -0.02, 0.32), (1.0, 0.22, 1.25), (0.18, 0, 0.15), mat_idx=m_sun)
    add_box(bm, 0.045, 0.03, 0.46, (-0.18, 0.04, 0.68), (0.18, 0, 0.15), mat_idx=m_map)
    return finalize_mesh(item_id, bm, p)


def build_furn_hk_red_a_lamp(item_id):
    bm, p = bmesh.new(), Palette()
    m_brass = p.add('mat_primary', '#D97706', 0.22, 0.85)
    m_red = p.add('mat_emissive', '#EF4444', 0.22, 0.05, alpha=0.88, emissive=1.8)
    m_bulb = p.add('mat_bulb', '#FEF08A', 0.1, 0.0, emissive=3.5)
    add_cyl(bm, 0.18, 0.16, 0.04, 20, (0, 0, 0.02), mat_idx=m_brass)
    add_cyl(bm, 0.020, 0.016, 1.25, 12, (0, 0, 0.65), mat_idx=m_brass)
    add_cyl(bm, 0.24, 0.07, 0.22, 22, (0, 0, 1.28), mat_idx=m_red)
    add_sphere(bm, 0.055, 12, (0, 0, 1.22), mat_idx=m_bulb)
    return finalize_mesh(item_id, bm, p)


def build_furn_hk_postbox_vintage(item_id):
    bm, p = bmesh.new(), Palette()
    m_grn = p.add('mat_primary', '#065F46', 0.35, 0.45)
    m_gold = p.add('mat_accent', '#FBBF24', 0.22, 0.8)
    m_blk = p.add('mat_slot', '#0F172A', 0.4, 0.3)
    add_cyl(bm, 0.24, 0.22, 0.10, 22, (0, 0, 0.05), mat_idx=m_grn)
    add_cyl(bm, 0.20, 0.20, 0.92, 22, (0, 0, 0.56), mat_idx=m_grn)
    add_cyl(bm, 0.24, 0.22, 0.08, 22, (0, 0, 1.04), mat_idx=m_grn)
    add_sphere(bm, 0.21, 20, (0, 0, 1.08), (1.0, 1.0, 0.65), mat_idx=m_grn)
    add_box(bm, 0.18, 0.04, 0.045, (0, -0.20, 0.88), mat_idx=m_blk)
    add_box(bm, 0.14, 0.03, 0.10, (0, -0.20, 0.68), mat_idx=m_gold)
    return finalize_mesh(item_id, bm, p)


def build_furn_lucky_cat_maneki(item_id):
    bm, p = bmesh.new(), Palette()
    m_wht = p.add('mat_primary', '#FFFFFF', 0.24, 0.05)
    m_red = p.add('mat_cushion', '#DC2626', 0.65, 0.02)
    m_gold = p.add('mat_gold', '#FBBF24', 0.18, 0.88)
    m_blk = p.add('mat_eyes', '#18181B', 0.2, 0.1)
    add_box(bm, 0.34, 0.34, 0.06, (0, 0, 0.03), mat_idx=m_red)
    add_sphere(bm, 0.14, 18, (0, 0, 0.18), (1.0, 0.92, 1.12), mat_idx=m_wht)
    add_sphere(bm, 0.12, 18, (0, -0.01, 0.34), (1.05, 0.95, 0.92), mat_idx=m_wht)
    for sx in (-0.08, 0.08):
        add_cyl(bm, 0.042, 0.005, 0.08, 10, (sx, 0, 0.44), (0, sx * 2.5, 0), mat_idx=m_red)
    # Raised beckoning paw + gold koban coin
    add_cyl(bm, 0.035, 0.030, 0.16, 12, (0.12, -0.08, 0.34), (0.3, 0, -0.2), mat_idx=m_wht)
    add_box(bm, 0.07, 0.025, 0.10, (-0.03, -0.13, 0.18), mat_idx=m_gold)
    add_torus(bm, 0.095, 0.014, 18, 8, (0, -0.01, 0.25), mat_idx=m_red)
    add_sphere(bm, 0.022, 10, (0, -0.11, 0.23), mat_idx=m_gold)
    for ex in (-0.045, 0.045):
        add_sphere(bm, 0.014, 8, (ex, -0.115, 0.35), mat_idx=m_blk)
    return finalize_mesh(item_id, bm, p)


def build_furn_skateboard_rack(item_id):
    bm, p = bmesh.new(), Palette()
    m_wood = p.add('mat_primary', '#B45309', 0.48, 0.05)
    m_d1 = p.add('mat_d1', '#0EA5E9', 0.28, 0.1)
    m_d2 = p.add('mat_d2', '#F43F5E', 0.28, 0.1)
    m_d3 = p.add('mat_d3', '#FBBF24', 0.28, 0.1)
    m_whl = p.add('mat_whl', '#F8FAFC', 0.3, 0.05)
    add_box(bm, 0.56, 0.36, 0.05, (0, 0, 0.025), mat_idx=m_wood)
    for sx in (-0.25, 0.25):
        add_box(bm, 0.04, 0.06, 0.62, (sx, 0.08, 0.33), mat_idx=m_wood)
    add_box(bm, 0.56, 0.04, 0.05, (0, 0.08, 0.62), mat_idx=m_wood)
    for idx, (dx, dm) in enumerate([(-0.16, m_d1), (0.0, m_d2), (0.16, m_d3)]):
        add_box(bm, 0.13, 0.025, 0.66, (dx, -0.04, 0.39), (0.18, 0, 0), mat_idx=dm)
        for wz in (0.22, 0.54):
            add_cyl(bm, 0.024, 0.024, 0.09, 10, (dx, -0.08 + wz * 0.06, wz), (0, math.pi / 2, 0), mat_idx=m_whl)
    return finalize_mesh(item_id, bm, p)


def build_furn_dna_helix_lamp(item_id):
    bm, p = bmesh.new(), Palette()
    m_base = p.add('mat_primary', '#1E293B', 0.28, 0.65)
    m_c1 = p.add('mat_emissive', '#22D3EE', 0.12, 0.1, emissive=2.8)
    m_c2 = p.add('mat_emissive_2', '#EC4899', 0.12, 0.1, emissive=2.8)
    m_rung = p.add('mat_silver', '#E2E8F0', 0.2, 0.8)
    add_cyl(bm, 0.20, 0.18, 0.05, 22, (0, 0, 0.025), mat_idx=m_base)
    add_cyl(bm, 0.14, 0.14, 0.03, 22, (0, 0, 1.32), mat_idx=m_base)
    for i in range(16):
        t = i / 15.0
        z = 0.12 + t * 1.15
        a = t * math.pi * 2.5
        x1, y1 = math.cos(a) * 0.11, math.sin(a) * 0.11
        x2, y2 = -x1, -y1
        add_sphere(bm, 0.032, 10, (x1, y1, z), mat_idx=m_c1)
        add_sphere(bm, 0.032, 10, (x2, y2, z), mat_idx=m_c2)
        if i % 2 == 0:
            add_cyl(bm, 0.010, 0.010, 0.22, 8, (0, 0, z), (math.pi / 2, 0, a - math.pi / 2), mat_idx=m_rung)
    return finalize_mesh(item_id, bm, p)


def build_furn_test_tube_vase(item_id):
    bm, p = bmesh.new(), Palette()
    m_oak = p.add('mat_primary', '#92400E', 0.45, 0.05)
    m_glass = p.add('mat_glass', '#E0F2FE', 0.06, 0.1, alpha=0.45)
    m_stem = p.add('mat_leaf', '#16A34A', 0.45, 0.02)
    m_f1 = p.add('mat_f1', '#F43F5E', 0.35, 0.02)
    m_f2 = p.add('mat_f2', '#FBBF24', 0.35, 0.02)
    m_f3 = p.add('mat_f3', '#A855F7', 0.35, 0.02)
    add_box(bm, 0.32, 0.14, 0.03, (0, 0, 0.015), mat_idx=m_oak)
    add_box(bm, 0.30, 0.10, 0.025, (0, 0, 0.18), mat_idx=m_oak)
    for sx in (-0.12, 0.12):
        add_cyl(bm, 0.012, 0.012, 0.17, 10, (sx, 0, 0.10), mat_idx=m_oak)
    for tx, fm in [(-0.08, m_f1), (0.0, m_f2), (0.08, m_f3)]:
        add_cyl(bm, 0.024, 0.024, 0.22, 12, (tx, 0, 0.14), mat_idx=m_glass)
        add_cyl(bm, 0.008, 0.008, 0.16, 8, (tx, 0, 0.25), mat_idx=m_stem)
        add_sphere(bm, 0.042, 10, (tx, 0, 0.34), (1.1, 1.1, 0.7), mat_idx=fm)
    return finalize_mesh(item_id, bm, p)


def build_furn_flask_aquarium(item_id):
    bm, p = bmesh.new(), Palette()
    m_wood = p.add('mat_primary', '#78350F', 0.48, 0.05)
    m_glass = p.add('mat_glass', '#E0F2FE', 0.05, 0.1, alpha=0.35)
    m_water = p.add('mat_emissive', '#38BDF8', 0.08, 0.1, alpha=0.72, emissive=1.1)
    m_fish = p.add('mat_fish', '#F97316', 0.25, 0.05)
    m_coral = p.add('mat_coral', '#EC4899', 0.45, 0.02)
    add_cyl(bm, 0.16, 0.18, 0.06, 18, (0, 0, 0.03), mat_idx=m_wood)
    add_sphere(bm, 0.21, 22, (0, 0, 0.23), mat_idx=m_glass)
    add_cyl(bm, 0.065, 0.075, 0.14, 16, (0, 0, 0.44), mat_idx=m_glass)
    add_torus(bm, 0.075, 0.015, 16, 8, (0, 0, 0.51), mat_idx=m_glass)
    add_sphere(bm, 0.18, 18, (0, 0, 0.21), (1.0, 1.0, 0.85), mat_idx=m_water)
    add_sphere(bm, 0.032, 10, (0.04, -0.04, 0.23), (1.4, 0.7, 0.8), mat_idx=m_fish)
    add_cyl(bm, 0.025, 0.012, 0.08, 8, (-0.05, 0.02, 0.12), mat_idx=m_coral)
    return finalize_mesh(item_id, bm, p)


def build_furn_beaker_pour_over(item_id):
    bm, p = bmesh.new(), Palette()
    m_brass = p.add('mat_accent', '#D97706', 0.22, 0.85)
    m_wood = p.add('mat_primary', '#78350F', 0.45, 0.05)
    m_glass = p.add('mat_glass', '#F8FAFC', 0.06, 0.1, alpha=0.45)
    m_coffee = p.add('mat_coffee', '#451A03', 0.15, 0.05)
    add_box(bm, 0.28, 0.22, 0.03, (0, 0, 0.015), mat_idx=m_wood)
    add_cyl(bm, 0.012, 0.012, 0.38, 10, (-0.09, 0.06, 0.20), mat_idx=m_brass)
    add_torus(bm, 0.065, 0.010, 16, 8, (0.02, 0, 0.27), mat_idx=m_brass)
    # Upper glass dripper cone + lower graduated beaker server
    add_cyl(bm, 0.02, 0.075, 0.11, 16, (0.02, 0, 0.31), mat_idx=m_glass)
    add_cyl(bm, 0.075, 0.07, 0.16, 18, (0.02, 0, 0.11), mat_idx=m_glass)
    add_cyl(bm, 0.068, 0.068, 0.08, 16, (0.02, 0, 0.07), mat_idx=m_coffee)
    return finalize_mesh(item_id, bm, p)


def build_cabinet_style(item_id, c1, c2, c3, is_flagship=False):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', c1, 0.38, 0.15)
    m_sec = p.add('mat_secondary', c2, 0.18, 0.1, alpha=0.48)
    m_acc = p.add('mat_accent', c3, 0.22, 0.85)
    m_glow = p.add('mat_emissive', '#34D399' if is_flagship else '#BAE6FD', 0.1, 0.2, emissive=1.2 if is_flagship else 0.0)
    add_box(bm, 1.72, 0.62, 0.08, (0, 0, 0.04), mat_idx=m_pri)
    add_box(bm, 1.72, 0.62, 0.08, (0, 0, 1.88), mat_idx=m_pri)
    for sx in (-0.83, 0.83):
        add_box(bm, 0.06, 0.60, 1.84, (sx, 0, 0.96), mat_idx=m_pri)
    add_box(bm, 1.66, 0.04, 1.84, (0, 0.28, 0.96), mat_idx=m_pri)
    for sz in (0.58, 1.02, 1.44):
        add_box(bm, 1.64, 0.54, 0.035, (0, 0, sz), mat_idx=m_acc if is_flagship else m_pri)
    add_box(bm, 1.60, 0.03, 1.76, (0, -0.27, 0.96), mat_idx=m_sec)
    if is_flagship:
        for gx in (-0.36, 0.0, 0.36):
            add_diamond(bm, 0.085 if gx == 0 else 0.055, (gx, 0, 1.98), mat_idx=m_glow)
        for sx in (-0.75, 0.75):
            add_diamond(bm, 0.045, (sx, -0.29, 1.90), mat_idx=m_acc)
    return finalize_mesh(item_id, bm, p)


def build_furn_chair_velvet_emerald(item_id):
    bm, p = bmesh.new(), Palette()
    m_em = p.add('mat_primary', '#047857', 0.75, 0.05)
    m_gold = p.add('mat_accent', '#D97706', 0.2, 0.88)
    for lx in (-0.26, 0.26):
        for ly in (-0.24, 0.24):
            add_cyl(bm, 0.024, 0.016, 0.32, 10, (lx, ly, 0.16), mat_idx=m_gold)
    add_box(bm, 0.64, 0.60, 0.14, (0, 0, 0.38), mat_idx=m_em)
    add_box(bm, 0.64, 0.14, 0.52, (0, 0.23, 0.68), mat_idx=m_em)
    for sx in (-0.26, 0.26):
        add_box(bm, 0.12, 0.52, 0.28, (sx, 0.02, 0.54), mat_idx=m_em)
    return finalize_mesh(item_id, bm, p)


def build_furn_decor_globe_vintage(item_id):
    bm, p = bmesh.new(), Palette()
    m_brass = p.add('mat_accent', '#B45309', 0.22, 0.85)
    m_sea = p.add('mat_primary', '#0F766E', 0.3, 0.1)
    m_land = p.add('mat_land', '#FEF3C7', 0.45, 0.05)
    add_cyl(bm, 0.12, 0.10, 0.04, 18, (0, 0, 0.02), mat_idx=m_brass)
    add_cyl(bm, 0.018, 0.018, 0.10, 12, (0, 0, 0.09), mat_idx=m_brass)
    add_torus(bm, 0.17, 0.012, 22, 8, (0, 0, 0.28), (math.pi / 2, 0.35, 0), arc=math.pi * 1.25, mat_idx=m_brass)
    add_sphere(bm, 0.14, 20, (0, 0, 0.28), mat_idx=m_sea)
    add_sphere(bm, 0.143, 12, (0.01, -0.01, 0.29), (0.65, 0.55, 0.65), mat_idx=m_land)
    return finalize_mesh(item_id, bm, p)


def build_furn_plant_camellia_bonsai(item_id):
    bm, p = bmesh.new(), Palette()
    m_pot = p.add('mat_primary', '#334155', 0.32, 0.15)
    m_trk = p.add('mat_trunk', '#78350F', 0.65, 0.02)
    m_leaf = p.add('mat_leaf', '#16A34A', 0.48, 0.02)
    m_blm = p.add('mat_accent', '#F43F5E', 0.35, 0.02)
    add_cyl(bm, 0.14, 0.18, 0.12, 16, (0, 0, 0.06), mat_idx=m_pot)
    add_cyl(bm, 0.032, 0.022, 0.24, 10, (-0.02, 0, 0.22), (0.15, -0.25, 0), mat_idx=m_trk)
    for lx, ly, lz in [(-0.08, 0, 0.34), (0.07, 0.04, 0.38), (0.0, -0.05, 0.42)]:
        add_sphere(bm, 0.095, 12, (lx, ly, lz), (1.2, 1.1, 0.7), mat_idx=m_leaf)
        add_sphere(bm, 0.032, 8, (lx, ly - 0.05, lz + 0.03), mat_idx=m_blm)
    return finalize_mesh(item_id, bm, p)


def build_furn_diamond_geode_pedestal(item_id):
    bm, p = bmesh.new(), Palette()
    m_mrb = p.add('mat_primary', '#F8FAFC', 0.22, 0.1)
    m_gold = p.add('mat_gold', '#FBBF24', 0.18, 0.9)
    m_geo = p.add('mat_emissive', '#7DD3FC', 0.08, 0.2, alpha=0.88, emissive=1.5)
    add_box(bm, 0.46, 0.46, 0.08, (0, 0, 0.04), mat_idx=m_mrb)
    add_cyl(bm, 0.16, 0.14, 0.86, 20, (0, 0, 0.51), mat_idx=m_mrb)
    add_box(bm, 0.44, 0.44, 0.07, (0, 0, 0.97), mat_idx=m_gold)
    # Giant split crystal geode cluster
    for gx, gy, gz, rot, sc in [(0, 0, 1.24, (0, 0, 0), 0.12), (-0.11, -0.04, 1.16, (0.2, -0.35, 0), 0.075), (0.11, 0.03, 1.17, (-0.15, 0.35, 0), 0.08)]:
        add_diamond(bm, sc, (gx, gy, gz), rot=rot, scale=(1, 1, 1.7), mat_idx=m_geo)
    return finalize_mesh(item_id, bm, p)


def build_furn_ruby_chandelier_lamp(item_id):
    bm, p = bmesh.new(), Palette()
    m_gold = p.add('mat_primary', '#FBBF24', 0.18, 0.92)
    m_ruby = p.add('mat_emissive', '#E11D48', 0.08, 0.2, alpha=0.88, emissive=2.0)
    m_glow = p.add('mat_bulb', '#FFE4E6', 0.1, 0.0, emissive=3.2)
    add_cyl(bm, 0.22, 0.18, 0.06, 20, (0, 0, 0.03), mat_idx=m_gold)
    add_cyl(bm, 0.026, 0.020, 1.38, 14, (0, 0, 0.72), mat_idx=m_gold)
    for tier_z, r, n in [(1.12, 0.26, 6), (1.36, 0.18, 4)]:
        add_torus(bm, r, 0.014, 24, 8, (0, 0, tier_z), mat_idx=m_gold)
        for i in range(n):
            a = i * math.pi * 2 / n
            x, y = math.cos(a) * r, math.sin(a) * r
            add_sphere(bm, 0.034, 10, (x, y, tier_z + 0.045), mat_idx=m_glow)
            add_diamond(bm, 0.038, (x, y, tier_z - 0.075), mat_idx=m_ruby)
    add_diamond(bm, 0.06, (0, 0, 1.50), mat_idx=m_ruby)
    return finalize_mesh(item_id, bm, p)


# ═══════════════════════════════════════════════════════════════════════════
# 3. WALL ITEMS (15)
# ═══════════════════════════════════════════════════════════════════════════

def build_wall_neon_chem_sign(item_id):
    bm, p = bmesh.new(), Palette()
    m_grid = p.add('mat_primary', '#0F172A', 0.35, 0.5)
    m_pink = p.add('mat_emissive', '#EC4899', 0.1, 0.1, emissive=3.6)
    m_cyan = p.add('mat_emissive_2', '#22D3EE', 0.1, 0.1, emissive=3.6)
    add_box(bm, 0.92, 0.04, 0.56, (0, 0, 0.45), mat_idx=m_grid)
    # Glowing benzene hexagon + flask outline in neon tubes
    for i in range(6):
        a = i * math.pi / 3
        nx, nz = -0.20 + math.cos(a) * 0.15, 0.45 + math.sin(a) * 0.15
        add_cyl(bm, 0.014, 0.014, 0.16, 8, (nx, -0.035, nz), (0, a + math.pi / 2, 0), mat_idx=m_pink)
    add_cyl(bm, 0.025, 0.14, 0.22, 16, (0.22, -0.035, 0.40), mat_idx=m_cyan)
    add_cyl(bm, 0.035, 0.035, 0.12, 14, (0.22, -0.035, 0.56), mat_idx=m_cyan)
    return finalize_mesh(item_id, bm, p)


def build_wall_projector_screen(item_id):
    bm, p = bmesh.new(), Palette()
    m_case = p.add('mat_primary', '#1E293B', 0.35, 0.5)
    m_scr = p.add('mat_screen', '#F8FAFC', 0.55, 0.02)
    m_blk = p.add('mat_border', '#0F172A', 0.4, 0.2)
    add_cyl(bm, 0.045, 0.045, 1.06, 16, (0, -0.02, 0.80), (0, math.pi / 2, 0), mat_idx=m_case)
    add_box(bm, 0.98, 0.02, 0.64, (0, -0.02, 0.46), mat_idx=m_blk)
    add_box(bm, 0.90, 0.025, 0.56, (0, -0.025, 0.46), mat_idx=m_scr)
    add_torus(bm, 0.028, 0.008, 12, 6, (0, -0.03, 0.10), (math.pi / 2, 0, 0), mat_idx=m_case)
    return finalize_mesh(item_id, bm, p)


def build_wall_vintage_blackboard(item_id):
    bm, p = bmesh.new(), Palette()
    m_oak = p.add('mat_primary', '#92400E', 0.48, 0.05)
    m_slate = p.add('mat_board', '#14532D', 0.72, 0.02)
    m_wht = p.add('mat_chalk1', '#FFFFFF', 0.8, 0.0)
    m_pnk = p.add('mat_chalk2', '#F472B6', 0.8, 0.0)
    add_box(bm, 1.02, 0.045, 0.66, (0, 0, 0.48), mat_idx=m_oak)
    add_box(bm, 0.92, 0.05, 0.56, (0, -0.008, 0.48), mat_idx=m_slate)
    add_box(bm, 0.98, 0.10, 0.03, (0, -0.045, 0.16), mat_idx=m_oak)
    add_cyl(bm, 0.010, 0.010, 0.06, 8, (-0.22, -0.065, 0.185), (0, math.pi / 2, 0), mat_idx=m_wht)
    add_cyl(bm, 0.010, 0.010, 0.06, 8, (-0.12, -0.065, 0.185), (0, math.pi / 2, 0), mat_idx=m_pnk)
    add_box(bm, 0.10, 0.045, 0.03, (0.24, -0.065, 0.19), mat_idx=m_oak)
    return finalize_mesh(item_id, bm, p)


def build_wall_dartboard_cabinet(item_id):
    bm, p = bmesh.new(), Palette()
    m_blk = p.add('mat_primary', '#18181B', 0.45, 0.1)
    m_red = p.add('mat_red', '#DC2626', 0.4, 0.05)
    m_grn = p.add('mat_grn', '#16A34A', 0.4, 0.05)
    m_crm = p.add('mat_cream', '#FEF3C7', 0.45, 0.05)
    m_gold = p.add('mat_gold', '#FBBF24', 0.2, 0.85)
    add_cyl(bm, 0.30, 0.30, 0.045, 24, (0, 0, 0.46), (math.pi / 2, 0, 0), mat_idx=m_blk)
    add_cyl(bm, 0.24, 0.24, 0.05, 24, (0, -0.005, 0.46), (math.pi / 2, 0, 0), mat_idx=m_crm)
    add_cyl(bm, 0.14, 0.14, 0.055, 20, (0, -0.008, 0.46), (math.pi / 2, 0, 0), mat_idx=m_grn)
    add_cyl(bm, 0.045, 0.045, 0.06, 16, (0, -0.012, 0.46), (math.pi / 2, 0, 0), mat_idx=m_red)
    # 3 pinned darts
    for dx, dz, dm in [(0.02, 0.48, m_red), (-0.11, 0.54, m_grn), (0.09, 0.38, m_gold)]:
        add_cyl(bm, 0.008, 0.014, 0.12, 8, (dx, -0.08, dz), (math.pi / 2, 0, 0), mat_idx=dm)
    return finalize_mesh(item_id, bm, p)


def build_wall_vinyl_record_gallery(item_id):
    bm, p = bmesh.new(), Palette()
    m_blk = p.add('mat_primary', '#0F172A', 0.16, 0.3)
    m_c1 = p.add('mat_l1', '#F43F5E', 0.35, 0.05)
    m_c2 = p.add('mat_l2', '#38BDF8', 0.35, 0.05)
    m_c3 = p.add('mat_l3', '#FBBF24', 0.35, 0.05)
    for vx, vz, cm in [(-0.30, 0.52, m_c1), (0.0, 0.42, m_c2), (0.30, 0.52, m_c3)]:
        add_box(bm, 0.24, 0.02, 0.24, (vx - 0.04, 0, vz), mat_idx=cm)
        add_cyl(bm, 0.13, 0.13, 0.018, 22, (vx + 0.06, -0.02, vz), (math.pi / 2, 0, 0), mat_idx=m_blk)
        add_cyl(bm, 0.045, 0.045, 0.022, 16, (vx + 0.06, -0.022, vz), (math.pi / 2, 0, 0), mat_idx=cm)
    return finalize_mesh(item_id, bm, p)


def build_wall_electric_guitar_mount(item_id):
    bm, p = bmesh.new(), Palette()
    m_oak = p.add('mat_oak', '#92400E', 0.45, 0.05)
    m_teal = p.add('mat_primary', '#0D9488', 0.2, 0.2)
    m_wht = p.add('mat_pick', '#F8FAFC', 0.25, 0.05)
    m_map = p.add('mat_neck', '#FDE68A', 0.35, 0.05)
    add_box(bm, 0.64, 0.03, 0.16, (0, 0, 0.46), mat_idx=m_oak)
    add_sphere(bm, 0.17, 16, (-0.18, -0.05, 0.45), (1.25, 0.24, 0.95), (0, 0.15, 0), mat_idx=m_teal)
    add_box(bm, 0.14, 0.05, 0.14, (-0.14, -0.075, 0.45), (0, 0.15, 0), mat_idx=m_wht)
    add_box(bm, 0.46, 0.035, 0.055, (0.14, -0.05, 0.50), (0, -0.15, 0), mat_idx=m_map)
    return finalize_mesh(item_id, bm, p)


def build_wall_molecular_chandelier(item_id):
    bm, p = bmesh.new(), Palette()
    m_gold = p.add('mat_primary', '#D97706', 0.2, 0.88)
    m_bulb = p.add('mat_emissive', '#FEF08A', 0.1, 0.1, emissive=3.0)
    add_cyl(bm, 0.08, 0.08, 0.03, 16, (0, 0, 0.46), (math.pi / 2, 0, 0), mat_idx=m_gold)
    for i in range(6):
        a = i * math.pi / 3
        bx, bz = math.cos(a) * 0.24, 0.46 + math.sin(a) * 0.24
        add_cyl(bm, 0.012, 0.012, 0.24, 8, (bx * 0.5, -0.04, 0.46 + math.sin(a) * 0.12), (0, a + math.pi / 2, 0), mat_idx=m_gold)
        add_sphere(bm, 0.055, 12, (bx, -0.06, bz), mat_idx=m_bulb)
    return finalize_mesh(item_id, bm, p)


def build_wall_cuckoo_clock_house(item_id):
    bm, p = bmesh.new(), Palette()
    m_wood = p.add('mat_primary', '#78350F', 0.5, 0.05)
    m_roof = p.add('mat_roof', '#B91C1C', 0.45, 0.05)
    m_crm = p.add('mat_dial', '#FEF3C7', 0.3, 0.05)
    m_gold = p.add('mat_gold', '#FBBF24', 0.2, 0.85)
    add_box(bm, 0.34, 0.16, 0.36, (0, -0.04, 0.50), mat_idx=m_wood)
    add_box(bm, 0.28, 0.20, 0.04, (-0.10, -0.04, 0.72), (0, -0.65, 0), mat_idx=m_roof)
    add_box(bm, 0.28, 0.20, 0.04, (0.10, -0.04, 0.72), (0, 0.65, 0), mat_idx=m_roof)
    add_cyl(bm, 0.09, 0.09, 0.025, 18, (0, -0.13, 0.48), (math.pi / 2, 0, 0), mat_idx=m_crm)
    add_cyl(bm, 0.010, 0.010, 0.24, 8, (0, -0.06, 0.20), mat_idx=m_gold)
    add_cyl(bm, 0.04, 0.04, 0.02, 14, (0, -0.06, 0.08), (math.pi / 2, 0, 0), mat_idx=m_gold)
    return finalize_mesh(item_id, bm, p)


def build_wall_hk_street_sign(item_id):
    bm, p = bmesh.new(), Palette()
    m_wht = p.add('mat_primary', '#F8FAFC', 0.28, 0.05)
    m_blk = p.add('mat_border', '#18181B', 0.35, 0.2)
    add_box(bm, 0.88, 0.04, 0.34, (0, 0, 0.48), mat_idx=m_blk)
    add_box(bm, 0.82, 0.048, 0.28, (0, -0.006, 0.48), mat_idx=m_wht)
    # T-bar street sign motif
    add_box(bm, 0.56, 0.055, 0.04, (0, -0.01, 0.54), mat_idx=m_blk)
    add_box(bm, 0.38, 0.055, 0.035, (0, -0.01, 0.44), mat_idx=m_blk)
    return finalize_mesh(item_id, bm, p)


def build_wall_hanging_ivy_planter(item_id):
    bm, p = bmesh.new(), Palette()
    m_brass = p.add('mat_primary', '#D97706', 0.22, 0.88)
    m_glass = p.add('mat_glass', '#E0F2FE', 0.08, 0.1, alpha=0.45)
    m_leaf = p.add('mat_leaf', '#16A34A', 0.45, 0.02)
    add_torus(bm, 0.26, 0.014, 24, 8, (0, -0.02, 0.48), (math.pi / 2, 0, 0), mat_idx=m_brass)
    add_cyl(bm, 0.12, 0.09, 0.14, 16, (0, -0.04, 0.36), mat_idx=m_glass)
    for lx, lz in [(-0.08, 0.44), (0.06, 0.45), (0.0, 0.30), (-0.09, 0.24)]:
        add_sphere(bm, 0.055, 10, (lx, -0.06, lz), mat_idx=m_leaf)
    return finalize_mesh(item_id, bm, p)


def build_wall_pegboard_pastel(item_id):
    bm, p = bmesh.new(), Palette()
    m_sky = p.add('mat_primary', '#BAE6FD', 0.4, 0.05)
    m_wht = p.add('mat_white', '#F8FAFC', 0.3, 0.05)
    m_ylw = p.add('mat_accent', '#FBBF24', 0.3, 0.1)
    add_box(bm, 0.78, 0.035, 0.54, (0, 0, 0.46), mat_idx=m_sky)
    add_box(bm, 0.42, 0.10, 0.025, (-0.12, -0.05, 0.36), mat_idx=m_wht)
    add_cyl(bm, 0.04, 0.04, 0.09, 12, (-0.22, -0.06, 0.42), mat_idx=m_ylw)
    add_box(bm, 0.16, 0.03, 0.18, (0.22, -0.04, 0.52), mat_idx=m_wht)
    return finalize_mesh(item_id, bm, p)


def build_wall_hanging_herb_rack(item_id):
    bm, p = bmesh.new(), Palette()
    m_oak = p.add('mat_primary', '#92400E', 0.48, 0.05)
    m_glass = p.add('mat_glass', '#E0F2FE', 0.08, 0.1, alpha=0.48)
    m_herb = p.add('mat_leaf', '#22C55E', 0.45, 0.02)
    add_box(bm, 0.84, 0.04, 0.52, (0, 0, 0.46), mat_idx=m_oak)
    add_box(bm, 0.76, 0.14, 0.035, (0, -0.06, 0.34), mat_idx=m_oak)
    for fx in (-0.22, 0.0, 0.22):
        add_cyl(bm, 0.042, 0.042, 0.16, 12, (fx, -0.07, 0.44), mat_idx=m_glass)
        add_sphere(bm, 0.04, 10, (fx, -0.07, 0.54), mat_idx=m_herb)
    return finalize_mesh(item_id, bm, p)


def build_wall_diamond_lattice_art(item_id):
    bm, p = bmesh.new(), Palette()
    m_gold = p.add('mat_gold', '#FBBF24', 0.18, 0.9)
    m_nav = p.add('mat_primary', '#1E293B', 0.35, 0.2)
    m_dia = p.add('mat_emissive', '#BAE6FD', 0.06, 0.2, alpha=0.9, emissive=1.3)
    add_box(bm, 1.36, 0.06, 0.76, (0, 0, 0.48), mat_idx=m_gold)
    add_box(bm, 1.24, 0.07, 0.64, (0, -0.01, 0.48), mat_idx=m_nav)
    for gx in (-0.38, 0.0, 0.38):
        add_diamond(bm, 0.11 if gx == 0 else 0.08, (gx, -0.06, 0.48), mat_idx=m_dia)
    return finalize_mesh(item_id, bm, p)


def build_wall_sapphire_chrono_clock(item_id):
    bm, p = bmesh.new(), Palette()
    m_gold = p.add('mat_primary', '#FBBF24', 0.18, 0.92)
    m_sap = p.add('mat_emissive', '#3B82F6', 0.08, 0.2, emissive=1.2)
    m_wht = p.add('mat_dial', '#F8FAFC', 0.25, 0.05)
    add_cyl(bm, 0.32, 0.32, 0.05, 24, (0, 0, 0.46), (math.pi / 2, 0, 0), mat_idx=m_gold)
    add_cyl(bm, 0.25, 0.25, 0.06, 24, (0, -0.008, 0.46), (math.pi / 2, 0, 0), mat_idx=m_wht)
    for i in range(12):
        a = i * math.pi / 6
        add_diamond(bm, 0.025, (math.cos(a) * 0.20, -0.045, 0.46 + math.sin(a) * 0.20), mat_idx=m_sap)
    add_box(bm, 0.02, 0.02, 0.16, (0, -0.05, 0.52), mat_idx=m_gold)
    add_box(bm, 0.12, 0.02, 0.02, (0.05, -0.05, 0.46), mat_idx=m_gold)
    return finalize_mesh(item_id, bm, p)


def build_wall_gold_gem_display_frame(item_id):
    bm, p = bmesh.new(), Palette()
    m_gold = p.add('mat_gold', '#FBBF24', 0.18, 0.92)
    m_vel = p.add('mat_primary', '#064E3B', 0.65, 0.05)
    m_em = p.add('mat_emissive', '#10B981', 0.06, 0.2, emissive=1.4)
    m_rb = p.add('mat_emissive_2', '#F43F5E', 0.06, 0.2, emissive=1.4)
    m_sp = p.add('mat_emissive_3', '#38BDF8', 0.06, 0.2, emissive=1.4)
    add_box(bm, 1.36, 0.08, 0.76, (0, 0, 0.48), mat_idx=m_gold)
    add_box(bm, 1.22, 0.09, 0.62, (0, -0.01, 0.48), mat_idx=m_vel)
    add_diamond(bm, 0.10, (-0.36, -0.07, 0.48), mat_idx=m_sp)
    add_diamond(bm, 0.13, (0.0, -0.07, 0.48), mat_idx=m_em)
    add_diamond(bm, 0.10, (0.36, -0.07, 0.48), mat_idx=m_rb)
    return finalize_mesh(item_id, bm, p)


# ═══════════════════════════════════════════════════════════════════════════
# 4. WEAR / ACCESSORIES (11)
# ═══════════════════════════════════════════════════════════════════════════

def build_wear_space_helmet(item_id):
    bm, p = bmesh.new(), Palette()
    m_wht = p.add('mat_primary', '#F8FAFC', 0.22, 0.15)
    m_gold = p.add('mat_gold', '#FBBF24', 0.08, 0.92)
    m_red = p.add('mat_accent', '#EF4444', 0.3, 0.2)
    add_sphere(bm, 0.24, 24, (0, 0, 0.24), mat_idx=m_wht)
    add_sphere(bm, 0.20, 20, (0, -0.07, 0.24), (1.05, 0.85, 0.82), mat_idx=m_gold)
    add_torus(bm, 0.21, 0.025, 22, 10, (0, 0, 0.04), mat_idx=m_red)
    add_cyl(bm, 0.010, 0.006, 0.14, 8, (0.22, 0, 0.34), mat_idx=m_red)
    return finalize_mesh(item_id, bm, p)


def build_wear_chef_toque(item_id):
    bm, p = bmesh.new(), Palette()
    m_wht = p.add('mat_primary', '#FFFFFF', 0.55, 0.02)
    m_red = p.add('mat_accent', '#DC2626', 0.4, 0.05)
    add_cyl(bm, 0.19, 0.19, 0.10, 22, (0, 0, 0.08), mat_idx=m_wht)
    add_cyl(bm, 0.195, 0.195, 0.03, 22, (0, 0, 0.05), mat_idx=m_red)
    add_sphere(bm, 0.23, 20, (0, 0, 0.22), (1.05, 1.05, 0.72), mat_idx=m_wht)
    return finalize_mesh(item_id, bm, p)


def build_wear_cat_ear_headphones(item_id):
    bm, p = bmesh.new(), Palette()
    m_blk = p.add('mat_primary', '#1E293B', 0.3, 0.2)
    m_pink = p.add('mat_emissive', '#F472B6', 0.18, 0.1, emissive=1.8)
    add_torus(bm, 0.22, 0.024, 22, 10, (0, 0, 0.16), (math.pi / 2, 0, 0), arc=math.pi, mat_idx=m_blk)
    for sx in (-0.22, 0.22):
        add_cyl(bm, 0.075, 0.075, 0.05, 16, (sx, 0, 0.12), (0, math.pi / 2, 0), mat_idx=m_blk)
        add_cyl(bm, 0.055, 0.055, 0.055, 16, (sx, 0, 0.12), (0, math.pi / 2, 0), mat_idx=m_pink)
        add_cyl(bm, 0.048, 0.005, 0.10, 10, (sx * 0.65, 0, 0.38), (0, sx * 1.1, 0), mat_idx=m_pink)
    return finalize_mesh(item_id, bm, p)


def build_wear_vr_headset(item_id):
    bm, p = bmesh.new(), Palette()
    m_wht = p.add('mat_primary', '#F8FAFC', 0.2, 0.1)
    m_blk = p.add('mat_visor', '#0F172A', 0.15, 0.4)
    m_glow = p.add('mat_emissive', '#22D3EE', 0.1, 0.1, emissive=2.8)
    add_box(bm, 0.34, 0.14, 0.14, (0, -0.06, 0.14), mat_idx=m_wht)
    add_box(bm, 0.32, 0.04, 0.11, (0, -0.12, 0.14), mat_idx=m_blk)
    add_box(bm, 0.28, 0.02, 0.02, (0, -0.135, 0.14), mat_idx=m_glow)
    add_torus(bm, 0.20, 0.018, 20, 8, (0, 0.02, 0.14), arc=math.pi, mat_idx=m_blk)
    return finalize_mesh(item_id, bm, p)


def build_wear_graduation_cap(item_id):
    bm, p = bmesh.new(), Palette()
    m_blk = p.add('mat_primary', '#18181B', 0.5, 0.05)
    m_gold = p.add('mat_gold', '#FBBF24', 0.22, 0.8)
    add_cyl(bm, 0.19, 0.18, 0.10, 20, (0, 0, 0.08), mat_idx=m_blk)
    add_box(bm, 0.42, 0.42, 0.025, (0, 0, 0.145), (0, 0, math.pi / 4), mat_idx=m_blk)
    add_cyl(bm, 0.02, 0.02, 0.025, 10, (0, 0, 0.165), mat_idx=m_gold)
    add_cyl(bm, 0.008, 0.008, 0.18, 8, (0.14, -0.08, 0.14), (0, 1.3, -0.5), mat_idx=m_gold)
    add_cyl(bm, 0.018, 0.028, 0.08, 10, (0.22, -0.12, 0.07), mat_idx=m_gold)
    return finalize_mesh(item_id, bm, p)


def build_wear_star_sunglasses(item_id):
    bm, p = bmesh.new(), Palette()
    m_gold = p.add('mat_primary', '#FBBF24', 0.18, 0.9)
    m_lens = p.add('mat_lens', '#EC4899', 0.08, 0.2, alpha=0.72)
    add_box(bm, 0.36, 0.02, 0.02, (0, 0, 0.14), mat_idx=m_gold)
    for sx in (-0.11, 0.11):
        add_diamond(bm, 0.085, (sx, -0.01, 0.14), (math.pi / 2, 0, 0), (1.0, 1.0, 0.25), mat_idx=m_gold)
        add_cyl(bm, 0.065, 0.065, 0.022, 12, (sx, -0.015, 0.14), (math.pi / 2, 0, 0), mat_idx=m_lens)
    return finalize_mesh(item_id, bm, p)


def build_wear_alchemist_cape(item_id):
    bm, p = bmesh.new(), Palette()
    m_navy = p.add('mat_primary', '#1E3A8A', 0.55, 0.08)
    m_gold = p.add('mat_gold', '#FBBF24', 0.2, 0.88)
    add_cyl(bm, 0.24, 0.14, 0.38, 18, (0, 0.04, 0.20), (0.18, 0, 0), mat_idx=m_navy)
    add_torus(bm, 0.14, 0.025, 18, 8, (0, 0, 0.38), mat_idx=m_gold)
    add_diamond(bm, 0.04, (0, -0.14, 0.38), mat_idx=m_gold)
    return finalize_mesh(item_id, bm, p)


def build_wear_jetpack_mini(item_id):
    bm, p = bmesh.new(), Palette()
    m_slv = p.add('mat_primary', '#CBD5E1', 0.2, 0.88)
    m_red = p.add('mat_accent', '#DC2626', 0.3, 0.3)
    m_glow = p.add('mat_emissive', '#22D3EE', 0.1, 0.1, emissive=3.2)
    add_box(bm, 0.22, 0.08, 0.24, (0, 0, 0.22), mat_idx=m_red)
    for sx in (-0.09, 0.09):
        add_cyl(bm, 0.06, 0.06, 0.30, 14, (sx, -0.04, 0.22), mat_idx=m_slv)
        add_sphere(bm, 0.06, 12, (sx, -0.04, 0.37), mat_idx=m_red)
        add_cyl(bm, 0.045, 0.065, 0.07, 12, (sx, -0.04, 0.05), mat_idx=m_glow)
    return finalize_mesh(item_id, bm, p)


def build_wear_diamond_tiara(item_id):
    bm, p = bmesh.new(), Palette()
    m_slv = p.add('mat_primary', '#F8FAFC', 0.14, 0.92)
    m_dia = p.add('mat_emissive', '#7DD3FC', 0.06, 0.25, alpha=0.92, emissive=1.4)
    add_torus(bm, 0.20, 0.016, 24, 8, (0, 0, 0.10), mat_idx=m_slv)
    for sx, sz in [(-0.14, 0.17), (-0.07, 0.21), (0, 0.26), (0.07, 0.21), (0.14, 0.17)]:
        add_diamond(bm, 0.042 if sx != 0 else 0.068, (sx, -0.16, sz), mat_idx=m_dia)
    return finalize_mesh(item_id, bm, p)


def build_wear_sapphire_monocle(item_id):
    bm, p = bmesh.new(), Palette()
    m_gold = p.add('mat_primary', '#FBBF24', 0.18, 0.92)
    m_sap = p.add('mat_emissive', '#3B82F6', 0.08, 0.2, alpha=0.78, emissive=1.1)
    add_torus(bm, 0.085, 0.012, 22, 8, (0.08, 0, 0.14), (math.pi / 2, 0, 0), mat_idx=m_gold)
    add_cyl(bm, 0.075, 0.075, 0.014, 20, (0.08, 0, 0.14), (math.pi / 2, 0, 0), mat_idx=m_sap)
    add_diamond(bm, 0.032, (0.165, -0.01, 0.16), mat_idx=m_sap)
    add_cyl(bm, 0.005, 0.005, 0.14, 8, (0.15, 0, 0.05), (0, 0.15, 0), mat_idx=m_gold)
    return finalize_mesh(item_id, bm, p)


def build_wear_diamond_starlight_wings(item_id):
    bm, p = bmesh.new(), Palette()
    m_gold = p.add('mat_primary', '#FBBF24', 0.18, 0.92)
    m_dia = p.add('mat_emissive', '#BAE6FD', 0.06, 0.2, alpha=0.88, emissive=1.6)
    for s in (-1, 1):
        add_box(bm, 0.36, 0.025, 0.14, (s * 0.22, 0, 0.24), (0, s * 0.32, 0), mat_idx=m_gold)
        add_diamond(bm, 0.085, (s * 0.36, -0.015, 0.30), mat_idx=m_dia)
        add_diamond(bm, 0.065, (s * 0.24, -0.015, 0.18), mat_idx=m_dia)
        add_diamond(bm, 0.048, (s * 0.13, -0.015, 0.12), mat_idx=m_dia)
    return finalize_mesh(item_id, bm, p)


BUILDERS = {
    # 1. Benches, Stools & Sinks (18)
    'bench_periodic_table': build_bench_periodic_table,
    'bench_hk_cha_chaan_teng': build_bench_hk_cha_chaan_teng,
    'bench_cyber_holo_desk': build_bench_cyber_holo_desk,
    'bench_bamboo_tea_prep': build_bench_bamboo_tea_prep,
    'bench_industrial_steamer': build_bench_industrial_steamer,
    'bench_diamond_atelier': build_bench_diamond_atelier,
    'stool_hk_plastic_red': build_stool_hk_plastic_red,
    'stool_milk_crate_retro': build_stool_milk_crate_retro,
    'stool_beanbag_lounge': build_stool_beanbag_lounge,
    'stool_gaming_racing': build_stool_gaming_racing,
    'stool_drum_throne': build_stool_drum_throne,
    'stool_emerald_crown': build_stool_emerald_crown,
    'tap_porcelain_farm': build_tap_porcelain_farm,
    'tap_retro_diner_chrome': build_tap_retro_diner_chrome,
    'tap_bamboo_zen_fountain': build_tap_bamboo_zen_fountain,
    'tap_industrial_drum_wash': build_tap_industrial_drum_wash,
    'tap_obsidian_dual': build_tap_obsidian_dual,
    'tap_sapphire_cascade': build_tap_sapphire_cascade,

    # 2. Furniture, Arcade/Toy, HK Nostalgia, Creative Chem & Decor (28)
    'furn_soda_vending_machine': build_furn_soda_vending_machine,
    'furn_arcade_basketball': build_furn_arcade_basketball,
    'furn_claw_machine': build_furn_claw_machine,
    'furn_vinyl_turntable': build_furn_vinyl_turntable,
    'furn_cinema_projector': build_furn_cinema_projector,
    'furn_gachapon_machine': build_furn_gachapon_machine,
    'furn_espresso_station': build_furn_espresso_station,
    'furn_mini_fridge_retro': build_furn_mini_fridge_retro,
    'furn_carrom_board_table': build_furn_carrom_board_table,
    'furn_magazine_rack': build_furn_magazine_rack,
    'furn_mic_stand_stage': build_furn_mic_stand_stage,
    'furn_guitar_amp_stand': build_furn_guitar_amp_stand,
    'furn_hk_red_a_lamp': build_furn_hk_red_a_lamp,
    'furn_hk_postbox_vintage': build_furn_hk_postbox_vintage,
    'furn_lucky_cat_maneki': build_furn_lucky_cat_maneki,
    'furn_skateboard_rack': build_furn_skateboard_rack,
    'furn_dna_helix_lamp': build_furn_dna_helix_lamp,
    'furn_test_tube_vase': build_furn_test_tube_vase,
    'furn_flask_aquarium': build_furn_flask_aquarium,
    'furn_beaker_pour_over': build_furn_beaker_pour_over,
    'furn_cabinet_mint_curio': lambda iid: build_cabinet_style(iid, '#0D9488', '#CCFBF1', '#F8FAFC', False),
    'furn_vitrine_glass_wide': lambda iid: build_cabinet_style(iid, '#334155', '#E0F2FE', '#F59E0B', False),
    'furn_chair_velvet_emerald': build_furn_chair_velvet_emerald,
    'furn_decor_globe_vintage': build_furn_decor_globe_vintage,
    'furn_plant_camellia_bonsai': build_furn_plant_camellia_bonsai,
    'furn_diamond_geode_pedestal': build_furn_diamond_geode_pedestal,
    'furn_ruby_chandelier_lamp': build_furn_ruby_chandelier_lamp,
    'furn_emerald_gem_vitrine': lambda iid: build_cabinet_style(iid, '#047857', '#A7F3D0', '#FBBF24', True),

    # 3. Wall Items (15)
    'wall_neon_chem_sign': build_wall_neon_chem_sign,
    'wall_projector_screen': build_wall_projector_screen,
    'wall_vintage_blackboard': build_wall_vintage_blackboard,
    'wall_dartboard_cabinet': build_wall_dartboard_cabinet,
    'wall_vinyl_record_gallery': build_wall_vinyl_record_gallery,
    'wall_electric_guitar_mount': build_wall_electric_guitar_mount,
    'wall_molecular_chandelier': build_wall_molecular_chandelier,
    'wall_cuckoo_clock_house': build_wall_cuckoo_clock_house,
    'wall_hk_street_sign': build_wall_hk_street_sign,
    'wall_hanging_ivy_planter': build_wall_hanging_ivy_planter,
    'wall_pegboard_pastel': build_wall_pegboard_pastel,
    'wall_hanging_herb_rack': build_wall_hanging_herb_rack,
    'wall_diamond_lattice_art': build_wall_diamond_lattice_art,
    'wall_sapphire_chrono_clock': build_wall_sapphire_chrono_clock,
    'wall_gold_gem_display_frame': build_wall_gold_gem_display_frame,

    # 4. Wear / Accessories (11)
    'wear_space_helmet': build_wear_space_helmet,
    'wear_chef_toque': build_wear_chef_toque,
    'wear_cat_ear_headphones': build_wear_cat_ear_headphones,
    'wear_vr_headset': build_wear_vr_headset,
    'wear_graduation_cap': build_wear_graduation_cap,
    'wear_star_sunglasses': build_wear_star_sunglasses,
    'wear_alchemist_cape': build_wear_alchemist_cape,
    'wear_jetpack_mini': build_wear_jetpack_mini,
    'wear_diamond_tiara': build_wear_diamond_tiara,
    'wear_sapphire_monocle': build_wear_sapphire_monocle,
    'wear_diamond_starlight_wings': build_wear_diamond_starlight_wings,
}


def setup_studio_camera_and_lights(obj):
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 8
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
    items = list(BUILDERS.items())
    for idx, (item_id, fn) in enumerate(items, 1):
        clear_scene()
        obj = fn(item_id)
        glb_path = os.path.join(MODELS_DIR, f'{item_id}.glb')
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.export_scene.gltf(filepath=glb_path, export_format='GLB', use_selection=True, export_apply=True)

        setup_studio_camera_and_lights(obj)
        out_png = os.path.join(THUMBS_DIR, f'{item_id}_{item_id}_1.png')
        bpy.context.scene.render.filepath = out_png
        bpy.ops.render.render(write_still=True)
        if idx % 12 == 0 or idx == len(items):
            print(f'[{idx}/{len(items)}] Built {item_id}')
    print(f'All {len(items)} v40 Bespoke Shop items built!')


if __name__ == '__main__':
    main()
