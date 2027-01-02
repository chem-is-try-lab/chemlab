#!/usr/bin/env python3
"""
v43 Cosmic & Eclectic Shop Expansion: Builds 84 brand-new, 100% unique 3D .glb models
+ 256x256 studio PNG thumbnails (~50% Space/Astronomy/Sci-Fi + ~50% Music/Alchemy/JP/Lifestyle).
Every builder includes 'mat_primary' for color variant support.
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
    assign_mat(bm, {f for v in verts for f in v.link_faces}, mat_idx)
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
    assign_mat(bm, {f for v in verts for f in v.link_faces}, mat_idx)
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
    assign_mat(bm, {f for v in verts for f in v.link_faces}, mat_idx)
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
    assign_mat(bm, {f for v in verts for f in v.link_faces}, mat_idx)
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
            ring.append(bm.verts.new(((major_r + minor_r * cv) * cu, (major_r + minor_r * cv) * su, minor_r * sv)))
        verts_grid.append(ring)
    faces = []
    n_rings = len(verts_grid)
    end_i = n_rings if closed else n_rings - 1
    for i in range(end_i):
        ni = (i + 1) % n_rings
        for j in range(seg_min):
            nj = (j + 1) % seg_min
            faces.append(bm.faces.new((verts_grid[i][j], verts_grid[ni][j], verts_grid[ni][nj], verts_grid[i][nj])))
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
# 1. BENCHES, STOOLS & FUNCTIONAL SINKS (20)
# ═══════════════════════════════════════════════════════════════════════════

def build_bench_space_capsule(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#F8FAFC', 0.25, 0.2)
    m_nav = p.add('mat_navy', '#1E3A8A', 0.35, 0.4)
    m_org = p.add('mat_accent', '#F97316', 0.3, 0.15)
    m_glow = p.add('mat_emissive', '#38BDF8', 0.1, 0.1, emissive=2.2)
    add_box(bm, 1.76, 0.80, 0.08, (0, 0, 0.76), mat_idx=m_pri)
    add_box(bm, 1.62, 0.66, 0.025, (0, 0, 0.805), mat_idx=m_nav)
    for sx in (-0.72, 0.72):
        add_cyl(bm, 0.14, 0.18, 0.72, 16, (sx, 0, 0.36), mat_idx=m_pri)
        add_torus(bm, 0.16, 0.022, 18, 8, (sx, 0, 0.56), mat_idx=m_org)
        add_torus(bm, 0.17, 0.016, 18, 8, (sx, 0, 0.18), mat_idx=m_glow)
    add_box(bm, 1.12, 0.22, 0.16, (0, 0.22, 0.88), mat_idx=m_nav)
    add_box(bm, 0.92, 0.03, 0.10, (0, 0.10, 0.89), mat_idx=m_glow)
    return finalize_mesh(item_id, bm, p)


def build_bench_nebula_crystal_lab(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#312E81', 0.28, 0.5)
    m_gold = p.add('mat_gold', '#FBBF24', 0.2, 0.85)
    m_crys = p.add('mat_emissive', '#C084FC', 0.08, 0.2, alpha=0.88, emissive=2.4)
    add_box(bm, 1.78, 0.82, 0.07, (0, 0, 0.76), mat_idx=m_pri)
    add_box(bm, 1.82, 0.86, 0.025, (0, 0, 0.755), mat_idx=m_gold)
    for lx in (-0.78, 0.78):
        for ly in (-0.32, 0.32):
            add_diamond(bm, 0.07, (lx, ly, 0.38), scale=(1, 1, 3.2), mat_idx=m_crys)
    for cx in (-0.68, 0.68):
        add_diamond(bm, 0.055, (cx, 0.28, 0.86), mat_idx=m_crys)
    return finalize_mesh(item_id, bm, p)


def build_bench_kotatsu_warm(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#92400E', 0.48, 0.05)
    m_quilt = p.add('mat_quilt', '#DC2626', 0.78, 0.02)
    m_crm = p.add('mat_cream', '#FEF3C7', 0.75, 0.02)
    m_org = p.add('mat_mikan', '#F97316', 0.35, 0.02)
    add_box(bm, 1.72, 0.92, 0.56, (0, 0, 0.28), mat_idx=m_quilt)
    add_box(bm, 1.76, 0.96, 0.14, (0, 0, 0.52), mat_idx=m_crm)
    add_box(bm, 1.56, 0.78, 0.06, (0, 0, 0.64), mat_idx=m_pri)
    # Bowl of mikan oranges on top
    add_cyl(bm, 0.12, 0.08, 0.05, 16, (0, 0, 0.69), mat_idx=m_pri)
    for ox, oy in [(-0.04, 0), (0.04, 0.02), (0, -0.04)]:
        add_sphere(bm, 0.036, 10, (ox, oy, 0.73), mat_idx=m_org)
    return finalize_mesh(item_id, bm, p)


def build_bench_alchemist_runic(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#451A03', 0.5, 0.08)
    m_stone = p.add('mat_stone', '#334155', 0.6, 0.1)
    m_rune = p.add('mat_emissive', '#34D399', 0.12, 0.1, emissive=2.6)
    for lx in (-0.76, 0.76):
        add_box(bm, 0.16, 0.70, 0.72, (lx, 0, 0.36), mat_idx=m_pri)
    add_box(bm, 1.80, 0.84, 0.08, (0, 0, 0.76), mat_idx=m_stone)
    add_torus(bm, 0.24, 0.015, 24, 8, (0, 0, 0.805), mat_idx=m_rune)
    add_box(bm, 0.42, 0.02, 0.02, (0, 0, 0.805), mat_idx=m_rune)
    return finalize_mesh(item_id, bm, p)


def build_bench_lunar_rover_prep(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#CBD5E1', 0.28, 0.7)
    m_gold = p.add('mat_gold', '#F59E0B', 0.2, 0.85)
    m_blk = p.add('mat_tire', '#18181B', 0.75, 0.05)
    add_box(bm, 0.86, 0.78, 0.18, (0, 0, 0.66), mat_idx=m_gold)
    add_box(bm, 0.88, 0.80, 0.05, (0, 0, 0.77), mat_idx=m_pri)
    for wx in (-0.42, 0.42):
        for wy in (-0.30, 0.30):
            add_cyl(bm, 0.14, 0.14, 0.08, 16, (wx, wy, 0.14), (0, math.pi / 2, 0), mat_idx=m_blk)
            add_cyl(bm, 0.03, 0.03, 0.48, 10, (wx * 0.85, wy, 0.38), mat_idx=m_pri)
    return finalize_mesh(item_id, bm, p)


def build_bench_sushi_hinoki(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#FDE68A', 0.42, 0.02)
    m_blk = p.add('mat_slate', '#1E293B', 0.35, 0.1)
    m_sal = p.add('mat_salmon', '#FB7185', 0.3, 0.02)
    for lx in (-0.36, 0.36):
        add_box(bm, 0.08, 0.68, 0.72, (lx, 0, 0.36), mat_idx=m_pri)
    add_box(bm, 0.88, 0.80, 0.09, (0, 0, 0.76), mat_idx=m_pri)
    add_box(bm, 0.32, 0.20, 0.02, (0.18, -0.10, 0.815), mat_idx=m_blk)
    add_box(bm, 0.09, 0.05, 0.035, (0.12, -0.10, 0.84), mat_idx=m_sal)
    add_box(bm, 0.09, 0.05, 0.035, (0.24, -0.10, 0.84), mat_idx=m_sal)
    return finalize_mesh(item_id, bm, p)


def build_bench_starlight_supernova(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#F8FAFC', 0.12, 0.25)
    m_gold = p.add('mat_gold', '#FBBF24', 0.16, 0.92)
    m_star = p.add('mat_emissive', '#38BDF8', 0.06, 0.2, alpha=0.9, emissive=2.4)
    add_box(bm, 1.82, 0.84, 0.07, (0, 0, 0.76), mat_idx=m_gold)
    add_box(bm, 1.74, 0.76, 0.05, (0, 0, 0.80), mat_idx=m_pri)
    for sx in (-0.64, 0.64):
        add_torus(bm, 0.32, 0.025, 22, 10, (sx, 0, 0.38), (math.pi / 2, 0, 0), mat_idx=m_gold)
        add_diamond(bm, 0.10, (sx, 0, 0.38), mat_idx=m_star)
    add_diamond(bm, 0.06, (0, 0.34, 0.88), mat_idx=m_star)
    return finalize_mesh(item_id, bm, p)


def build_stool_ufo_hover(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#94A3B8', 0.2, 0.85)
    m_glow = p.add('mat_emissive', '#22D3EE', 0.1, 0.1, alpha=0.72, emissive=2.4)
    add_cyl(bm, 0.16, 0.06, 0.28, 20, (0, 0, 0.14), mat_idx=m_glow)
    add_sphere(bm, 0.24, 22, (0, 0, 0.36), (1.0, 1.0, 0.38), mat_idx=m_pri)
    add_torus(bm, 0.23, 0.018, 24, 8, (0, 0, 0.36), mat_idx=m_glow)
    add_sphere(bm, 0.14, 18, (0, 0, 0.44), (1.0, 1.0, 0.5), mat_idx=m_glow)
    return finalize_mesh(item_id, bm, p)


def build_stool_astronaut_pod(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#F8FAFC', 0.25, 0.15)
    m_cush = p.add('mat_accent', '#F97316', 0.55, 0.05)
    m_chr = p.add('mat_chrome', '#64748B', 0.2, 0.85)
    add_cyl(bm, 0.18, 0.16, 0.10, 20, (0, 0, 0.05), mat_idx=m_chr)
    add_cyl(bm, 0.06, 0.06, 0.26, 14, (0, 0, 0.22), mat_idx=m_chr)
    add_sphere(bm, 0.24, 20, (0, 0, 0.48), (1.0, 1.0, 0.85), mat_idx=m_pri)
    add_box(bm, 0.34, 0.30, 0.08, (0, -0.02, 0.42), mat_idx=m_cush)
    return finalize_mesh(item_id, bm, p)


def build_stool_planet_saturn(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#FDE68A', 0.35, 0.1)
    m_ring = p.add('mat_accent', '#38BDF8', 0.25, 0.3)
    m_base = p.add('mat_base', '#1E293B', 0.3, 0.6)
    add_cyl(bm, 0.16, 0.04, 0.24, 18, (0, 0, 0.12), mat_idx=m_base)
    add_sphere(bm, 0.20, 22, (0, 0, 0.36), mat_idx=m_pri)
    add_torus(bm, 0.30, 0.032, 24, 8, (0, 0, 0.38), (0.18, -0.15, 0), mat_idx=m_ring)
    return finalize_mesh(item_id, bm, p)


def build_stool_wizard_toadstool(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#EF4444', 0.35, 0.05)
    m_stem = p.add('mat_stem', '#FEF3C7', 0.55, 0.02)
    m_spot = p.add('mat_spot', '#FFFFFF', 0.4, 0.02)
    add_cyl(bm, 0.13, 0.10, 0.34, 18, (0, 0, 0.17), mat_idx=m_stem)
    add_sphere(bm, 0.24, 22, (0, 0, 0.38), (1.0, 1.0, 0.55), mat_idx=m_pri)
    for sx, sy, sz in [(-0.12, -0.10, 0.46), (0.12, -0.08, 0.46), (0, 0.12, 0.47), (0, -0.02, 0.50)]:
        add_sphere(bm, 0.042, 10, (sx, sy, sz), mat_idx=m_spot)
    return finalize_mesh(item_id, bm, p)


def build_stool_tatami_zaisu(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#84CC16', 0.65, 0.02)
    m_wood = p.add('mat_wood', '#78350F', 0.48, 0.05)
    m_cush = p.add('mat_cushion', '#1E3A8A', 0.72, 0.02)
    add_box(bm, 0.46, 0.46, 0.06, (0, 0, 0.03), mat_idx=m_pri)
    add_box(bm, 0.42, 0.40, 0.06, (0, 0, 0.09), mat_idx=m_cush)
    add_box(bm, 0.42, 0.05, 0.40, (0, 0.19, 0.26), (-0.15, 0, 0), mat_idx=m_wood)
    return finalize_mesh(item_id, bm, p)


def build_stool_surf_barrel(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#0EA5E9', 0.35, 0.1)
    m_band = p.add('mat_accent', '#FBBF24', 0.3, 0.4)
    m_top = p.add('mat_top', '#FEF3C7', 0.55, 0.02)
    add_cyl(bm, 0.18, 0.18, 0.46, 20, (0, 0, 0.23), mat_idx=m_pri)
    for z in (0.10, 0.36):
        add_torus(bm, 0.185, 0.015, 20, 8, (0, 0, z), mat_idx=m_band)
    add_cyl(bm, 0.17, 0.17, 0.04, 20, (0, 0, 0.47), mat_idx=m_top)
    return finalize_mesh(item_id, bm, p)


def build_stool_cosmic_nebula_throne(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#4C1D95', 0.32, 0.2)
    m_gold = p.add('mat_gold', '#FBBF24', 0.18, 0.92)
    m_gem = p.add('mat_emissive', '#EC4899', 0.08, 0.2, emissive=1.8)
    for ang in (0.785, 2.356, 3.927, 5.498):
        add_cyl(bm, 0.03, 0.02, 0.42, 12, (math.cos(ang) * 0.18, math.sin(ang) * 0.18, 0.21), mat_idx=m_gold)
    add_box(bm, 0.48, 0.46, 0.10, (0, 0, 0.45), mat_idx=m_pri)
    add_torus(bm, 0.28, 0.024, 24, 10, (0, 0.18, 0.72), (math.pi / 2, 0, 0), mat_idx=m_gold)
    add_diamond(bm, 0.065, (0, 0.18, 1.04), mat_idx=m_gem)
    return finalize_mesh(item_id, bm, p)


def build_tap_cryo_pod_wash(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#E2E8F0', 0.2, 0.75)
    m_glow = p.add('mat_emissive', '#38BDF8', 0.08, 0.1, alpha=0.8, emissive=2.0)
    add_cyl(bm, 0.34, 0.36, 0.74, 20, (0, 0, 0.37), mat_idx=m_pri)
    add_cyl(bm, 0.28, 0.28, 0.04, 18, (0, 0, 0.745), mat_idx=m_glow)
    add_torus(bm, 0.35, 0.02, 22, 8, (0, 0, 0.62), mat_idx=m_glow)
    add_box(bm, 0.05, 0.06, 0.26, (0, 0.28, 0.86), mat_idx=m_pri)
    add_box(bm, 0.05, 0.16, 0.04, (0, 0.22, 0.98), mat_idx=m_glow)
    return finalize_mesh(item_id, bm, p)


def build_tap_lunar_crater_basin(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#64748B', 0.72, 0.05)
    m_water = p.add('mat_water', '#22D3EE', 0.08, 0.1, alpha=0.72)
    m_gold = p.add('mat_accent', '#F59E0B', 0.22, 0.85)
    add_cyl(bm, 0.36, 0.28, 0.68, 16, (0, 0, 0.34), mat_idx=m_pri)
    add_torus(bm, 0.32, 0.065, 20, 10, (0, 0, 0.72), mat_idx=m_pri)
    add_cyl(bm, 0.28, 0.28, 0.04, 18, (0, 0, 0.72), mat_idx=m_water)
    add_cyl(bm, 0.022, 0.022, 0.24, 12, (0, 0.28, 0.86), mat_idx=m_gold)
    return finalize_mesh(item_id, bm, p)


def build_tap_onsen_hinoki_tub(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#D97706', 0.45, 0.04)
    m_band = p.add('mat_band', '#1E293B', 0.35, 0.6)
    m_water = p.add('mat_water', '#7DD3FC', 0.06, 0.1, alpha=0.7)
    add_cyl(bm, 0.34, 0.38, 0.72, 20, (0, 0, 0.36), mat_idx=m_pri)
    for z in (0.18, 0.56):
        add_torus(bm, 0.36, 0.014, 20, 8, (0, 0, z), mat_idx=m_band)
    add_cyl(bm, 0.34, 0.34, 0.04, 20, (0, 0, 0.71), mat_idx=m_water)
    add_cyl(bm, 0.026, 0.022, 0.24, 12, (0, 0.26, 0.85), mat_idx=m_pri)
    return finalize_mesh(item_id, bm, p)


def build_tap_alchemy_cauldron_sink(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#1E293B', 0.42, 0.65)
    m_pot = p.add('mat_emissive', '#34D399', 0.1, 0.1, alpha=0.82, emissive=1.8)
    m_cop = p.add('mat_copper', '#C2410C', 0.22, 0.85)
    add_sphere(bm, 0.38, 22, (0, 0, 0.42), (1.0, 1.0, 0.88), mat_idx=m_pri)
    add_torus(bm, 0.30, 0.045, 22, 10, (0, 0, 0.70), mat_idx=m_pri)
    add_cyl(bm, 0.28, 0.28, 0.04, 20, (0, 0, 0.70), mat_idx=m_pot)
    add_cyl(bm, 0.02, 0.02, 0.22, 12, (0, 0.26, 0.84), mat_idx=m_cop)
    return finalize_mesh(item_id, bm, p)


def build_tap_tropical_shell_basin(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#FFF1F2', 0.22, 0.08)
    m_coral = p.add('mat_accent', '#FB7185', 0.35, 0.05)
    m_water = p.add('mat_water', '#22D3EE', 0.06, 0.1, alpha=0.72)
    add_cyl(bm, 0.24, 0.14, 0.56, 16, (0, 0, 0.28), mat_idx=m_coral)
    add_sphere(bm, 0.38, 20, (0, 0, 0.64), (1.1, 0.95, 0.45), mat_idx=m_pri)
    add_cyl(bm, 0.28, 0.28, 0.04, 18, (0, -0.02, 0.74), mat_idx=m_water)
    add_sphere(bm, 0.055, 12, (0, 0.26, 0.86), mat_idx=m_pri)
    return finalize_mesh(item_id, bm, p)


def build_tap_stardust_galaxy_fountain(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#312E81', 0.2, 0.35)
    m_gold = p.add('mat_gold', '#FBBF24', 0.16, 0.92)
    m_star = p.add('mat_emissive', '#7DD3FC', 0.06, 0.2, alpha=0.88, emissive=2.2)
    add_cyl(bm, 0.38, 0.24, 0.54, 18, (0, 0, 0.27), mat_idx=m_pri)
    add_cyl(bm, 0.44, 0.38, 0.20, 20, (0, 0, 0.64), mat_idx=m_gold)
    add_cyl(bm, 0.36, 0.36, 0.04, 20, (0, 0, 0.75), mat_idx=m_star)
    add_torus(bm, 0.24, 0.016, 22, 8, (0, 0, 0.98), (0.35, 0.2, 0), mat_idx=m_gold)
    add_diamond(bm, 0.09, (0, 0, 1.04), mat_idx=m_star)
    return finalize_mesh(item_id, bm, p)


# ═══════════════════════════════════════════════════════════════════════════
# 2. FURNITURE: 10 INTERACTIVE + 21 REGULAR + 3 FLAGSHIPS (34)
# ═══════════════════════════════════════════════════════════════════════════

def build_furn_rocket_launch_pad(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#F8FAFC', 0.25, 0.2)
    m_red = p.add('mat_accent', '#EF4444', 0.3, 0.2)
    m_pad = p.add('mat_pad', '#334155', 0.45, 0.6)
    m_glow = p.add('mat_emissive', '#F97316', 0.1, 0.1, emissive=3.0)
    add_box(bm, 0.72, 0.72, 0.10, (0, 0, 0.05), mat_idx=m_pad)
    add_box(bm, 0.06, 0.06, 1.15, (-0.24, 0.20, 0.65), mat_idx=m_pad)
    add_cyl(bm, 0.14, 0.12, 0.76, 18, (0, 0, 0.56), mat_idx=m_pri)
    add_cyl(bm, 0.12, 0.005, 0.28, 18, (0, 0, 1.08), mat_idx=m_red)
    for a in (0, 2.094, 4.188):
        add_box(bm, 0.03, 0.14, 0.22, (math.cos(a) * 0.15, math.sin(a) * 0.15, 0.26), (0, 0, a + 1.57), mat_idx=m_red)
    add_cyl(bm, 0.09, 0.13, 0.12, 14, (0, 0, 0.14), mat_idx=m_glow)
    return finalize_mesh(item_id, bm, p)


def build_furn_brass_telescope(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#D97706', 0.2, 0.88)
    m_wood = p.add('mat_wood', '#78350F', 0.48, 0.05)
    m_lens = p.add('mat_lens', '#38BDF8', 0.06, 0.2, alpha=0.8)
    for i in range(3):
        a = i * math.pi * 2 / 3
        add_cyl(bm, 0.022, 0.016, 0.92, 10, (math.cos(a) * 0.18, math.sin(a) * 0.18, 0.42), (math.sin(a) * 0.36, -math.cos(a) * 0.36, 0), mat_idx=m_wood)
    add_cyl(bm, 0.075, 0.045, 0.68, 18, (0, -0.05, 0.96), (0.95, 0, 0), mat_idx=m_pri)
    add_cyl(bm, 0.072, 0.072, 0.02, 16, (0, -0.32, 1.16), (0.95, 0, 0), mat_idx=m_lens)
    return finalize_mesh(item_id, bm, p)


def build_furn_ufo_abduction_lamp(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#94A3B8', 0.18, 0.88)
    m_beam = p.add('mat_emissive', '#34D399', 0.08, 0.1, alpha=0.55, emissive=2.6)
    m_cow = p.add('mat_cow', '#FFFFFF', 0.4, 0.02)
    add_cyl(bm, 0.26, 0.09, 0.92, 22, (0, 0, 0.46), mat_idx=m_beam)
    add_box(bm, 0.14, 0.08, 0.08, (0, 0, 0.38), (0.15, 0.2, 0.4), mat_idx=m_cow)
    add_sphere(bm, 0.32, 24, (0, 0, 0.98), (1.0, 1.0, 0.32), mat_idx=m_pri)
    add_sphere(bm, 0.14, 18, (0, 0, 1.08), mat_idx=m_beam)
    return finalize_mesh(item_id, bm, p)


def build_furn_holo_orrery_table(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#1E293B', 0.32, 0.55)
    m_gold = p.add('mat_gold', '#FBBF24', 0.2, 0.88)
    m_sun = p.add('mat_emissive', '#FDE047', 0.1, 0.1, emissive=3.2)
    m_pl = p.add('mat_planet', '#38BDF8', 0.2, 0.2)
    add_cyl(bm, 0.26, 0.22, 0.72, 20, (0, 0, 0.36), mat_idx=m_pri)
    add_cyl(bm, 0.32, 0.32, 0.05, 22, (0, 0, 0.74), mat_idx=m_gold)
    add_sphere(bm, 0.09, 16, (0, 0, 0.98), mat_idx=m_sun)
    for r, ax, az in [(0.18, 0.2, 0), (0.28, -0.25, 1.8)]:
        add_torus(bm, r, 0.008, 22, 6, (0, 0, 0.98), (ax, 0, 0), mat_idx=m_gold)
        add_sphere(bm, 0.036, 12, (math.cos(az) * r, math.sin(az) * r, 0.98), mat_idx=m_pl)
    return finalize_mesh(item_id, bm, p)


def build_furn_upright_piano(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#18181B', 0.22, 0.25)
    m_wht = p.add('mat_keys', '#F8FAFC', 0.25, 0.05)
    m_gold = p.add('mat_gold', '#FBBF24', 0.2, 0.85)
    add_box(bm, 1.56, 0.54, 1.12, (0, 0.04, 0.56), mat_idx=m_pri)
    add_box(bm, 1.52, 0.26, 0.08, (0, -0.26, 0.68), mat_idx=m_pri)
    add_box(bm, 1.38, 0.16, 0.04, (0, -0.28, 0.73), mat_idx=m_wht)
    for k in range(-6, 7):
        if k in (-4, -1, 3):
            continue
        add_box(bm, 0.04, 0.09, 0.03, (k * 0.095, -0.25, 0.755), mat_idx=m_pri)
    for px in (-0.08, 0.08):
        add_box(bm, 0.04, 0.10, 0.03, (px, -0.22, 0.05), mat_idx=m_gold)
    return finalize_mesh(item_id, bm, p)


def build_furn_dj_turntable_booth(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#0F172A', 0.28, 0.5)
    m_neon = p.add('mat_emissive', '#EC4899', 0.12, 0.1, emissive=2.8)
    m_cyan = p.add('mat_emissive_2', '#22D3EE', 0.12, 0.1, emissive=2.4)
    m_chr = p.add('mat_chrome', '#CBD5E1', 0.16, 0.9)
    add_box(bm, 1.68, 0.72, 0.86, (0, 0, 0.43), mat_idx=m_pri)
    add_box(bm, 1.54, 0.03, 0.54, (0, -0.365, 0.46), mat_idx=m_neon)
    for dx in (-0.46, 0.46):
        add_cyl(bm, 0.20, 0.20, 0.03, 24, (dx, 0, 0.88), mat_idx=m_chr)
        add_cyl(bm, 0.17, 0.17, 0.035, 24, (dx, 0, 0.885), mat_idx=m_pri)
    add_box(bm, 0.34, 0.44, 0.04, (0, 0, 0.88), mat_idx=m_cyan)
    return finalize_mesh(item_id, bm, p)


def build_furn_retro_pinball(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#2563EB', 0.28, 0.25)
    m_red = p.add('mat_accent', '#EF4444', 0.3, 0.2)
    m_led = p.add('mat_emissive', '#FDE047', 0.12, 0.1, emissive=2.8)
    m_chr = p.add('mat_chrome', '#CBD5E1', 0.16, 0.88)
    for lx in (-0.28, 0.28):
        for ly in (-0.36, 0.32):
            add_cyl(bm, 0.024, 0.018, 0.72, 10, (lx, ly, 0.36), mat_idx=m_chr)
    add_box(bm, 0.68, 0.86, 0.24, (0, 0, 0.82), (0.08, 0, 0), mat_idx=m_pri)
    add_box(bm, 0.60, 0.76, 0.04, (0, 0, 0.94), (0.08, 0, 0), mat_idx=m_led)
    add_box(bm, 0.68, 0.16, 0.64, (0, 0.36, 1.24), mat_idx=m_red)
    add_box(bm, 0.56, 0.04, 0.48, (0, 0.27, 1.26), mat_idx=m_led)
    return finalize_mesh(item_id, bm, p)


def build_furn_popcorn_cart(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#DC2626', 0.32, 0.2)
    m_gold = p.add('mat_gold', '#FBBF24', 0.2, 0.85)
    m_glass = p.add('mat_glass', '#E0F2FE', 0.06, 0.1, alpha=0.38)
    m_pop = p.add('mat_emissive', '#FEF08A', 0.4, 0.02, emissive=0.9)
    add_box(bm, 0.58, 0.48, 0.52, (0, 0, 0.32), mat_idx=m_pri)
    for sx in (-0.32, 0.32):
        add_cyl(bm, 0.16, 0.16, 0.04, 18, (sx, 0, 0.16), (0, math.pi / 2, 0), mat_idx=m_gold)
    add_box(bm, 0.50, 0.42, 0.54, (0, 0, 0.86), mat_idx=m_glass)
    add_box(bm, 0.58, 0.50, 0.12, (0, 0, 1.18), mat_idx=m_pri)
    for px, py in [(-0.1, 0), (0.08, 0.06), (0, -0.08)]:
        add_sphere(bm, 0.08, 10, (px, py, 0.68), mat_idx=m_pop)
    return finalize_mesh(item_id, bm, p)


def build_furn_alchemy_cauldron(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#1E293B', 0.45, 0.7)
    m_fire = p.add('mat_emissive', '#A855F7', 0.1, 0.1, emissive=2.8)
    m_gold = p.add('mat_gold', '#D97706', 0.22, 0.85)
    for i in range(3):
        a = i * math.pi * 2 / 3
        add_cyl(bm, 0.03, 0.02, 0.22, 10, (math.cos(a) * 0.24, math.sin(a) * 0.24, 0.11), mat_idx=m_pri)
    add_sphere(bm, 0.34, 22, (0, 0, 0.42), (1.0, 1.0, 0.86), mat_idx=m_pri)
    add_torus(bm, 0.26, 0.04, 22, 8, (0, 0, 0.68), mat_idx=m_gold)
    add_cyl(bm, 0.24, 0.24, 0.04, 20, (0, 0, 0.68), mat_idx=m_fire)
    add_sphere(bm, 0.05, 10, (0.06, -0.04, 0.74), mat_idx=m_fire)
    return finalize_mesh(item_id, bm, p)


def build_furn_robot_helper_bot(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#F8FAFC', 0.22, 0.3)
    m_nav = p.add('mat_navy', '#1E3A8A', 0.3, 0.4)
    m_eye = p.add('mat_emissive', '#22D3EE', 0.1, 0.1, emissive=3.2)
    add_cyl(bm, 0.22, 0.16, 0.14, 18, (0, 0, 0.07), mat_idx=m_nav)
    add_cyl(bm, 0.18, 0.22, 0.46, 18, (0, 0, 0.38), mat_idx=m_pri)
    add_box(bm, 0.34, 0.26, 0.24, (0, 0, 0.78), mat_idx=m_pri)
    add_box(bm, 0.26, 0.04, 0.10, (0, -0.13, 0.78), mat_idx=m_eye)
    add_cyl(bm, 0.012, 0.008, 0.14, 8, (0, 0, 0.96), mat_idx=m_nav)
    add_sphere(bm, 0.028, 10, (0, 0, 1.04), mat_idx=m_eye)
    return finalize_mesh(item_id, bm, p)


def build_furn_satellite_dish_mini(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#E2E8F0', 0.25, 0.75)
    m_gold = p.add('mat_gold', '#F59E0B', 0.2, 0.88)
    m_glow = p.add('mat_emissive', '#EF4444', 0.1, 0.1, emissive=2.8)
    add_box(bm, 0.46, 0.46, 0.10, (0, 0, 0.05), mat_idx=m_pri)
    add_cyl(bm, 0.05, 0.04, 0.44, 14, (0, 0, 0.32), mat_idx=m_pri)
    add_sphere(bm, 0.34, 22, (0, -0.06, 0.72), (1.0, 0.35, 1.0), (0.5, 0, 0), mat_idx=m_pri)
    add_cyl(bm, 0.015, 0.015, 0.26, 10, (0, -0.18, 0.82), (0.5, 0, 0), mat_idx=m_gold)
    add_sphere(bm, 0.032, 10, (0, -0.24, 0.92), mat_idx=m_glow)
    return finalize_mesh(item_id, bm, p)


def build_furn_alien_terrarium_pod(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#334155', 0.3, 0.6)
    m_glass = p.add('mat_glass', '#E0F2FE', 0.06, 0.1, alpha=0.35)
    m_plant = p.add('mat_emissive', '#EC4899', 0.2, 0.1, emissive=2.0)
    add_cyl(bm, 0.20, 0.22, 0.08, 18, (0, 0, 0.04), mat_idx=m_pri)
    add_cyl(bm, 0.17, 0.17, 0.34, 18, (0, 0, 0.24), mat_idx=m_glass)
    add_sphere(bm, 0.17, 16, (0, 0, 0.41), mat_idx=m_glass)
    for sx, sz in [(-0.05, 0.22), (0.05, 0.26), (0, 0.32)]:
        add_sphere(bm, 0.055, 10, (sx, 0, sz), mat_idx=m_plant)
    return finalize_mesh(item_id, bm, p)


def build_furn_cryo_specimen_tube(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#1E293B', 0.28, 0.65)
    m_glow = p.add('mat_emissive', '#22D3EE', 0.08, 0.1, alpha=0.58, emissive=1.8)
    m_crys = p.add('mat_crystal', '#A7F3D0', 0.12, 0.2)
    add_cyl(bm, 0.30, 0.28, 0.16, 20, (0, 0, 0.08), mat_idx=m_pri)
    add_cyl(bm, 0.22, 0.22, 1.18, 20, (0, 0, 0.75), mat_idx=m_glow)
    add_cyl(bm, 0.28, 0.30, 0.14, 20, (0, 0, 1.38), mat_idx=m_pri)
    add_diamond(bm, 0.11, (0, 0, 0.75), scale=(1, 1, 2.2), mat_idx=m_crys)
    return finalize_mesh(item_id, bm, p)


def build_furn_meteorite_display(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#0F172A', 0.3, 0.4)
    m_rock = p.add('mat_rock', '#57534E', 0.85, 0.1)
    m_glow = p.add('mat_emissive', '#F97316', 0.2, 0.1, emissive=2.0)
    add_box(bm, 0.44, 0.44, 0.72, (0, 0, 0.36), mat_idx=m_pri)
    add_sphere(bm, 0.18, 10, (0, 0, 0.88), (1.15, 0.9, 1.05), (0.4, 0.2, 0.3), mat_idx=m_rock)
    add_diamond(bm, 0.07, (0.06, -0.08, 0.94), mat_idx=m_glow)
    return finalize_mesh(item_id, bm, p)


def build_furn_astronaut_statue(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#F8FAFC', 0.25, 0.15)
    m_gold = p.add('mat_gold', '#FBBF24', 0.1, 0.92)
    m_base = p.add('mat_base', '#334155', 0.35, 0.4)
    add_cyl(bm, 0.28, 0.28, 0.12, 20, (0, 0, 0.06), mat_idx=m_base)
    for lx in (-0.09, 0.09):
        add_cyl(bm, 0.06, 0.055, 0.36, 12, (lx, 0, 0.30), mat_idx=m_pri)
    add_box(bm, 0.28, 0.18, 0.36, (0, 0, 0.64), mat_idx=m_pri)
    add_sphere(bm, 0.16, 18, (0, 0, 0.96), mat_idx=m_pri)
    add_sphere(bm, 0.13, 16, (0, -0.05, 0.96), mat_idx=m_gold)
    return finalize_mesh(item_id, bm, p)


def build_furn_ramen_stall_cart(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#92400E', 0.48, 0.05)
    m_red = p.add('mat_accent', '#DC2626', 0.45, 0.02)
    m_lnt = p.add('mat_emissive', '#FEF08A', 0.2, 0.0, emissive=2.0)
    add_box(bm, 1.56, 0.68, 0.72, (0, 0, 0.36), mat_idx=m_pri)
    for sx in (-0.72, 0.72):
        add_box(bm, 0.06, 0.06, 0.92, (sx, -0.28, 1.14), mat_idx=m_pri)
    add_box(bm, 1.64, 0.74, 0.12, (0, 0, 1.62), mat_idx=m_pri)
    for nx in (-0.50, 0, 0.50):
        add_box(bm, 0.44, 0.03, 0.28, (nx, -0.32, 1.44), mat_idx=m_red)
    for lx in (-0.64, 0.64):
        add_sphere(bm, 0.09, 14, (lx, -0.36, 1.38), (0.9, 0.9, 1.3), mat_idx=m_lnt)
    return finalize_mesh(item_id, bm, p)


def build_furn_hk_fishball_cart(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#E2E8F0', 0.22, 0.85)
    m_red = p.add('mat_accent', '#EF4444', 0.3, 0.1)
    m_yel = p.add('mat_ball', '#FBBF24', 0.35, 0.02)
    add_box(bm, 0.76, 0.56, 0.74, (0, 0, 0.37), mat_idx=m_pri)
    add_box(bm, 0.78, 0.58, 0.18, (0, 0, 0.38), mat_idx=m_red)
    add_cyl(bm, 0.16, 0.16, 0.14, 16, (-0.14, 0, 0.80), mat_idx=m_pri)
    for bx, by in [(-0.18, -0.04), (-0.10, 0.04), (-0.14, 0)]:
        add_sphere(bm, 0.035, 10, (bx, by, 0.86), mat_idx=m_yel)
    return finalize_mesh(item_id, bm, p)


def build_furn_shaved_ice_machine(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#38BDF8', 0.24, 0.15)
    m_wht = p.add('mat_ice', '#F0F9FF', 0.35, 0.02)
    m_red = p.add('mat_syrup', '#F43F5E', 0.25, 0.05)
    add_box(bm, 0.28, 0.24, 0.05, (0, 0, 0.025), mat_idx=m_pri)
    add_cyl(bm, 0.09, 0.09, 0.28, 16, (0, 0.04, 0.18), mat_idx=m_pri)
    add_box(bm, 0.22, 0.18, 0.10, (0, -0.02, 0.34), mat_idx=m_pri)
    add_cyl(bm, 0.07, 0.05, 0.06, 14, (0, -0.05, 0.08), mat_idx=m_wht)
    add_cyl(bm, 0.065, 0.005, 0.09, 14, (0, -0.05, 0.14), mat_idx=m_red)
    return finalize_mesh(item_id, bm, p)


def build_furn_daruma_tower(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#DC2626', 0.25, 0.08)
    m_wht = p.add('mat_face', '#FEF3C7', 0.4, 0.02)
    m_gold = p.add('mat_gold', '#FBBF24', 0.2, 0.85)
    add_sphere(bm, 0.14, 18, (0, 0, 0.13), (1.0, 1.0, 0.92), mat_idx=m_pri)
    add_sphere(bm, 0.085, 14, (0, -0.07, 0.14), mat_idx=m_wht)
    add_sphere(bm, 0.09, 16, (0, 0, 0.31), (1.0, 1.0, 0.92), mat_idx=m_gold)
    add_sphere(bm, 0.055, 12, (0, -0.045, 0.32), mat_idx=m_wht)
    return finalize_mesh(item_id, bm, p)


def build_furn_mini_torii_garden(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#DC2626', 0.38, 0.05)
    m_blk = p.add('mat_blk', '#18181B', 0.4, 0.1)
    m_sand = p.add('mat_sand', '#E7E5E4', 0.75, 0.0)
    add_box(bm, 0.38, 0.28, 0.04, (0, 0, 0.02), mat_idx=m_sand)
    for sx in (-0.11, 0.11):
        add_cyl(bm, 0.022, 0.020, 0.32, 12, (sx, 0, 0.18), mat_idx=m_pri)
        add_cyl(bm, 0.026, 0.026, 0.04, 12, (sx, 0, 0.04), mat_idx=m_blk)
    add_box(bm, 0.34, 0.04, 0.035, (0, 0, 0.34), mat_idx=m_blk)
    add_box(bm, 0.28, 0.03, 0.025, (0, 0, 0.26), mat_idx=m_pri)
    return finalize_mesh(item_id, bm, p)


def build_furn_crystal_ball_stand(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#78350F', 0.38, 0.15)
    m_gold = p.add('mat_gold', '#FBBF24', 0.2, 0.88)
    m_orb = p.add('mat_emissive', '#C084FC', 0.05, 0.2, alpha=0.82, emissive=2.2)
    add_cyl(bm, 0.14, 0.10, 0.12, 16, (0, 0, 0.06), mat_idx=m_pri)
    add_torus(bm, 0.10, 0.015, 18, 8, (0, 0, 0.13), mat_idx=m_gold)
    add_sphere(bm, 0.14, 22, (0, 0, 0.26), mat_idx=m_orb)
    return finalize_mesh(item_id, bm, p)


def build_furn_floating_spellbooks(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#4C1D95', 0.38, 0.15)
    m_gold = p.add('mat_gold', '#FBBF24', 0.2, 0.88)
    m_glow = p.add('mat_emissive', '#38BDF8', 0.1, 0.1, emissive=2.2)
    add_cyl(bm, 0.20, 0.16, 0.42, 16, (0, 0, 0.21), mat_idx=m_pri)
    for bz, rot_z, col in [(0.56, 0.2, m_pri), (0.76, -0.4, m_gold), (0.96, 0.5, m_glow)]:
        add_box(bm, 0.26, 0.18, 0.05, (0, 0, bz), (0.12, 0, rot_z), mat_idx=col)
    return finalize_mesh(item_id, bm, p)


def build_furn_dragon_egg_nest(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#78350F', 0.72, 0.02)
    m_egg = p.add('mat_emissive', '#10B981', 0.2, 0.4, emissive=1.4)
    m_gold = p.add('mat_gold', '#FBBF24', 0.2, 0.85)
    add_torus(bm, 0.14, 0.045, 20, 10, (0, 0, 0.06), mat_idx=m_pri)
    add_sphere(bm, 0.11, 18, (0, 0, 0.18), (0.85, 0.85, 1.28), mat_idx=m_egg)
    add_torus(bm, 0.09, 0.012, 16, 6, (0, 0, 0.18), (0.3, 0.2, 0), mat_idx=m_gold)
    return finalize_mesh(item_id, bm, p)


def build_furn_treasure_chest_gold(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#78350F', 0.48, 0.08)
    m_gold = p.add('mat_gold', '#FBBF24', 0.18, 0.92)
    m_gem = p.add('mat_gem', '#E11D48', 0.08, 0.2)
    add_box(bm, 0.62, 0.42, 0.34, (0, 0, 0.17), mat_idx=m_pri)
    add_cyl(bm, 0.21, 0.21, 0.62, 18, (0, 0.06, 0.42), (-0.4, math.pi / 2, 0), mat_idx=m_pri)
    add_box(bm, 0.54, 0.32, 0.10, (0, 0, 0.36), mat_idx=m_gold)
    add_diamond(bm, 0.06, (0, -0.05, 0.44), mat_idx=m_gem)
    return finalize_mesh(item_id, bm, p)


def build_furn_pool_billiard_table(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#047857', 0.68, 0.02)
    m_wood = p.add('mat_wood', '#78350F', 0.42, 0.08)
    m_wht = p.add('mat_ball', '#F8FAFC', 0.2, 0.1)
    for lx in (-0.72, 0.72):
        for ly in (-0.34, 0.34):
            add_cyl(bm, 0.045, 0.035, 0.68, 12, (lx, ly, 0.34), mat_idx=m_wood)
    add_box(bm, 1.68, 0.88, 0.12, (0, 0, 0.72), mat_idx=m_wood)
    add_box(bm, 1.50, 0.72, 0.03, (0, 0, 0.775), mat_idx=m_pri)
    for bx, by in [(-0.4, 0), (0.3, 0.06), (0.35, -0.05), (0.4, 0.02)]:
        add_sphere(bm, 0.028, 10, (bx, by, 0.81), mat_idx=m_wht)
    return finalize_mesh(item_id, bm, p)


def build_furn_drum_kit_stage(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#DC2626', 0.26, 0.25)
    m_wht = p.add('mat_head', '#F8FAFC', 0.45, 0.02)
    m_gold = p.add('mat_cymbal', '#FBBF24', 0.18, 0.92)
    m_chr = p.add('mat_chrome', '#CBD5E1', 0.15, 0.9)
    add_cyl(bm, 0.28, 0.28, 0.36, 22, (0, 0.06, 0.30), (math.pi / 2, 0, 0), mat_idx=m_pri)
    add_cyl(bm, 0.27, 0.27, 0.38, 22, (0, 0.06, 0.30), (math.pi / 2, 0, 0), mat_idx=m_wht)
    for sx in (-0.38, 0.38):
        add_cyl(bm, 0.15, 0.15, 0.26, 16, (sx, -0.04, 0.44), mat_idx=m_pri)
        add_cyl(bm, 0.012, 0.012, 0.88, 8, (sx * 1.35, 0.10, 0.44), mat_idx=m_chr)
        add_cyl(bm, 0.20, 0.02, 0.02, 18, (sx * 1.35, 0.10, 0.88), (0.2, 0, 0), mat_idx=m_gold)
    return finalize_mesh(item_id, bm, p)


def build_furn_boxing_punch_bag(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#B91C1C', 0.38, 0.1)
    m_blk = p.add('mat_base', '#18181B', 0.45, 0.2)
    add_cyl(bm, 0.24, 0.20, 0.14, 18, (0, 0, 0.07), mat_idx=m_blk)
    add_cyl(bm, 0.03, 0.03, 0.44, 12, (0, 0, 0.34), mat_idx=m_blk)
    add_cyl(bm, 0.16, 0.16, 0.72, 18, (0, 0, 0.90), mat_idx=m_pri)
    add_sphere(bm, 0.16, 16, (0, 0, 1.26), mat_idx=m_pri)
    return finalize_mesh(item_id, bm, p)


def build_furn_cat_tree_tower(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#E7D8C9', 0.75, 0.02)
    m_sisal = p.add('mat_sisal', '#D97706', 0.85, 0.0)
    add_box(bm, 0.56, 0.56, 0.06, (0, 0, 0.03), mat_idx=m_pri)
    add_cyl(bm, 0.05, 0.05, 0.64, 14, (-0.14, 0, 0.36), mat_idx=m_sisal)
    add_cyl(bm, 0.05, 0.05, 1.02, 14, (0.14, 0, 0.54), mat_idx=m_sisal)
    add_box(bm, 0.34, 0.34, 0.28, (-0.14, 0, 0.72), mat_idx=m_pri)
    add_cyl(bm, 0.20, 0.20, 0.05, 18, (0.14, 0, 1.06), mat_idx=m_pri)
    return finalize_mesh(item_id, bm, p)


def build_furn_camping_tent_cozy(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#F59E0B', 0.65, 0.02)
    m_acc = p.add('mat_accent', '#0F766E', 0.65, 0.02)
    m_glow = p.add('mat_emissive', '#FEF08A', 0.2, 0.0, emissive=1.8)
    add_cyl(bm, 0.76, 0.02, 0.96, 4, (0, 0, 0.48), (0, 0, math.pi / 4), mat_idx=m_pri)
    add_box(bm, 0.42, 0.04, 0.54, (0, -0.44, 0.27), mat_idx=m_acc)
    add_sphere(bm, 0.09, 12, (0, -0.34, 0.22), mat_idx=m_glow)
    return finalize_mesh(item_id, bm, p)


def build_furn_glass_greenhouse(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#166534', 0.35, 0.4)
    m_glass = p.add('mat_glass', '#E0F2FE', 0.06, 0.1, alpha=0.35)
    m_leaf = p.add('mat_leaf', '#22C55E', 0.5, 0.02)
    add_box(bm, 1.56, 0.78, 0.28, (0, 0, 0.14), mat_idx=m_pri)
    add_box(bm, 1.50, 0.72, 0.88, (0, 0, 0.72), mat_idx=m_glass)
    add_box(bm, 1.58, 0.80, 0.06, (0, 0, 1.18), mat_idx=m_pri)
    for lx in (-0.42, 0, 0.42):
        add_sphere(bm, 0.18, 12, (lx, 0, 0.56), mat_idx=m_leaf)
    return finalize_mesh(item_id, bm, p)


def build_furn_ice_cream_cart(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#F472B6', 0.28, 0.1)
    m_wht = p.add('mat_white', '#FFFFFF', 0.3, 0.05)
    m_cone = p.add('mat_cone', '#F59E0B', 0.55, 0.02)
    add_box(bm, 0.72, 0.50, 0.52, (0, 0, 0.34), mat_idx=m_pri)
    for sx in (-0.38, 0.38):
        add_cyl(bm, 0.14, 0.14, 0.04, 16, (sx, 0, 0.14), (0, math.pi / 2, 0), mat_idx=m_wht)
    add_box(bm, 0.78, 0.56, 0.10, (0, 0, 1.24), mat_idx=m_wht)
    for sx in (-0.32, 0.32):
        add_cyl(bm, 0.02, 0.02, 0.62, 8, (sx, 0.20, 0.90), mat_idx=m_wht)
    add_cyl(bm, 0.02, 0.08, 0.18, 12, (0, -0.10, 0.70), mat_idx=m_cone)
    add_sphere(bm, 0.09, 12, (0, -0.10, 0.82), mat_idx=m_pri)
    return finalize_mesh(item_id, bm, p)


def build_furn_galaxy_portal_arch(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#312E81', 0.2, 0.6)
    m_gold = p.add('mat_gold', '#FBBF24', 0.18, 0.92)
    m_port = p.add('mat_emissive', '#38BDF8', 0.05, 0.2, alpha=0.72, emissive=2.8)
    add_box(bm, 1.62, 0.54, 0.14, (0, 0, 0.07), mat_idx=m_pri)
    add_torus(bm, 0.72, 0.09, 28, 12, (0, 0, 0.84), (math.pi / 2, 0, 0), mat_idx=m_gold)
    add_cyl(bm, 0.64, 0.64, 0.03, 28, (0, 0, 0.84), (math.pi / 2, 0, 0), mat_idx=m_port)
    add_diamond(bm, 0.12, (0, 0, 1.62), mat_idx=m_port)
    return finalize_mesh(item_id, bm, p)


def build_furn_crystal_grand_piano(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#E0F2FE', 0.08, 0.2, alpha=0.82)
    m_gold = p.add('mat_gold', '#FBBF24', 0.18, 0.92)
    m_wht = p.add('mat_keys', '#FFFFFF', 0.25, 0.05)
    for lx, ly in [(-0.56, -0.26), (0.56, -0.26), (0, 0.34)]:
        add_diamond(bm, 0.06, (lx, ly, 0.32), scale=(1, 1, 2.8), mat_idx=m_gold)
    add_box(bm, 1.48, 0.86, 0.18, (0, 0, 0.68), mat_idx=m_pri)
    add_box(bm, 1.32, 0.18, 0.05, (0, -0.44, 0.70), mat_idx=m_wht)
    add_box(bm, 1.36, 0.76, 0.03, (0, 0.06, 0.96), (0.42, 0, 0), mat_idx=m_pri)
    return finalize_mesh(item_id, bm, p)


def build_furn_celestial_armillary(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#FBBF24', 0.18, 0.92)
    m_mrb = p.add('mat_marble', '#F8FAFC', 0.22, 0.1)
    m_star = p.add('mat_emissive', '#EC4899', 0.06, 0.2, emissive=2.8)
    add_cyl(bm, 0.24, 0.18, 0.56, 18, (0, 0, 0.28), mat_idx=m_mrb)
    for rx, ry in [(0, 0), (0.8, 0.4), (-0.7, 0.8)]:
        add_torus(bm, 0.28, 0.016, 24, 8, (0, 0, 0.92), (rx, ry, 0), mat_idx=m_pri)
    add_diamond(bm, 0.09, (0, 0, 0.92), mat_idx=m_star)
    return finalize_mesh(item_id, bm, p)


# ═══════════════════════════════════════════════════════════════════════════
# 3. WALL ITEMS (16)
# ═══════════════════════════════════════════════════════════════════════════

def build_wall_space_porthole(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#94A3B8', 0.22, 0.85)
    m_sky = p.add('mat_emissive', '#1E3A8A', 0.1, 0.1, emissive=1.8)
    m_pl = p.add('mat_planet', '#FBBF24', 0.2, 0.1)
    add_torus(bm, 0.28, 0.055, 24, 10, (0, -0.02, 0.46), (math.pi / 2, 0, 0), mat_idx=m_pri)
    add_cyl(bm, 0.26, 0.26, 0.02, 22, (0, 0, 0.46), (math.pi / 2, 0, 0), mat_idx=m_sky)
    add_sphere(bm, 0.075, 14, (-0.06, -0.02, 0.50), mat_idx=m_pl)
    return finalize_mesh(item_id, bm, p)


def build_wall_constellation_map(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#0F172A', 0.3, 0.2)
    m_gold = p.add('mat_gold', '#FBBF24', 0.2, 0.85)
    m_star = p.add('mat_emissive', '#FEF08A', 0.1, 0.1, emissive=3.2)
    add_box(bm, 0.96, 0.04, 0.62, (0, 0, 0.46), mat_idx=m_gold)
    add_box(bm, 0.88, 0.048, 0.54, (0, -0.005, 0.46), mat_idx=m_pri)
    for sx, sz in [(-0.28, 0.54), (-0.12, 0.48), (0.04, 0.56), (0.18, 0.42), (0.28, 0.50)]:
        add_sphere(bm, 0.022, 10, (sx, -0.035, sz), mat_idx=m_star)
    return finalize_mesh(item_id, bm, p)


def build_wall_solar_system_relief(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#1E293B', 0.35, 0.3)
    m_sun = p.add('mat_sun', '#F59E0B', 0.2, 0.1)
    m_p1 = p.add('mat_p1', '#38BDF8', 0.25, 0.1)
    m_p2 = p.add('mat_p2', '#F43F5E', 0.25, 0.1)
    add_box(bm, 1.04, 0.04, 0.44, (0, 0, 0.46), mat_idx=m_pri)
    add_sphere(bm, 0.10, 14, (-0.34, -0.04, 0.46), mat_idx=m_sun)
    for px, r, pm in [(-0.12, 0.032, m_p1), (0.04, 0.048, m_p2), (0.22, 0.062, m_sun), (0.38, 0.042, m_p1)]:
        add_sphere(bm, r, 12, (px, -0.04, 0.46), mat_idx=pm)
    return finalize_mesh(item_id, bm, p)


def build_wall_neon_ufo_sign(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#1E293B', 0.35, 0.4)
    m_grn = p.add('mat_emissive', '#34D399', 0.1, 0.1, emissive=3.4)
    m_pnk = p.add('mat_emissive_2', '#F472B6', 0.1, 0.1, emissive=3.4)
    add_box(bm, 0.86, 0.04, 0.56, (0, 0, 0.46), mat_idx=m_pri)
    add_sphere(bm, 0.22, 18, (0, -0.035, 0.56), (1.2, 0.3, 0.35), mat_idx=m_pnk)
    add_cyl(bm, 0.18, 0.04, 0.26, 14, (0, -0.035, 0.34), mat_idx=m_grn)
    return finalize_mesh(item_id, bm, p)


def build_wall_cyber_hud_screen(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#0F172A', 0.25, 0.6)
    m_cyan = p.add('mat_emissive', '#22D3EE', 0.1, 0.1, emissive=2.8)
    add_box(bm, 1.02, 0.05, 0.62, (0, 0, 0.46), mat_idx=m_pri)
    add_box(bm, 0.92, 0.055, 0.52, (0, -0.008, 0.46), mat_idx=m_cyan)
    return finalize_mesh(item_id, bm, p)


def build_wall_ukiyo_wave_frame(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#78350F', 0.45, 0.05)
    m_sky = p.add('mat_sky', '#FEF3C7', 0.5, 0.02)
    m_sea = p.add('mat_sea', '#1D4ED8', 0.3, 0.1)
    m_wht = p.add('mat_foam', '#FFFFFF', 0.4, 0.02)
    add_box(bm, 0.92, 0.045, 0.64, (0, 0, 0.46), mat_idx=m_pri)
    add_box(bm, 0.82, 0.05, 0.54, (0, -0.005, 0.46), mat_idx=m_sky)
    add_box(bm, 0.82, 0.055, 0.22, (0, -0.01, 0.30), mat_idx=m_sea)
    add_torus(bm, 0.16, 0.04, 16, 8, (-0.10, -0.025, 0.46), (math.pi / 2, 0, 0), arc=math.pi, mat_idx=m_wht)
    return finalize_mesh(item_id, bm, p)


def build_wall_katana_display_rack(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#18181B', 0.35, 0.2)
    m_slv = p.add('mat_blade', '#E2E8F0', 0.12, 0.92)
    m_gold = p.add('mat_gold', '#FBBF24', 0.2, 0.85)
    add_box(bm, 0.72, 0.04, 0.48, (0, 0, 0.46), mat_idx=m_pri)
    for kz in (0.38, 0.54):
        add_box(bm, 0.82, 0.025, 0.035, (0, -0.04, kz), mat_idx=m_slv)
        add_box(bm, 0.22, 0.035, 0.042, (-0.28, -0.04, kz), mat_idx=m_gold)
    return finalize_mesh(item_id, bm, p)


def build_wall_neon_ramen_sign(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#1E293B', 0.35, 0.4)
    m_red = p.add('mat_emissive', '#EF4444', 0.1, 0.1, emissive=3.2)
    m_ylw = p.add('mat_emissive_2', '#FDE047', 0.1, 0.1, emissive=3.2)
    add_box(bm, 0.82, 0.04, 0.56, (0, 0, 0.46), mat_idx=m_pri)
    add_sphere(bm, 0.18, 16, (0, -0.035, 0.42), (1.1, 0.3, 0.65), mat_idx=m_red)
    for cx in (-0.08, 0, 0.08):
        add_cyl(bm, 0.012, 0.012, 0.18, 8, (cx, -0.035, 0.56), mat_idx=m_ylw)
    return finalize_mesh(item_id, bm, p)


def build_wall_magic_potion_shelf(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#78350F', 0.48, 0.05)
    m_p1 = p.add('mat_p1', '#EC4899', 0.15, 0.1)
    m_p2 = p.add('mat_p2', '#38BDF8', 0.15, 0.1)
    m_p3 = p.add('mat_p3', '#22C55E', 0.15, 0.1)
    add_box(bm, 0.82, 0.04, 0.52, (0, 0, 0.46), mat_idx=m_pri)
    add_box(bm, 0.76, 0.14, 0.03, (0, -0.06, 0.36), mat_idx=m_pri)
    for px, pm in [(-0.22, m_p1), (0, m_p2), (0.22, m_p3)]:
        add_sphere(bm, 0.065, 12, (px, -0.07, 0.45), mat_idx=pm)
        add_cyl(bm, 0.022, 0.022, 0.08, 10, (px, -0.07, 0.54), mat_idx=pm)
    return finalize_mesh(item_id, bm, p)


def build_wall_medieval_shield_crest(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#1E3A8A', 0.3, 0.5)
    m_gold = p.add('mat_gold', '#FBBF24', 0.18, 0.9)
    add_box(bm, 0.44, 0.05, 0.54, (0, -0.02, 0.46), mat_idx=m_pri)
    add_box(bm, 0.48, 0.04, 0.58, (0, 0, 0.46), mat_idx=m_gold)
    add_diamond(bm, 0.09, (0, -0.06, 0.46), mat_idx=m_gold)
    return finalize_mesh(item_id, bm, p)


def build_wall_surfboard_tropical(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#38BDF8', 0.22, 0.1)
    m_str = p.add('mat_accent', '#FBBF24', 0.25, 0.1)
    add_sphere(bm, 0.48, 18, (0, -0.03, 0.46), (1.0, 0.08, 0.32), (0, 0.18, 0), mat_idx=m_pri)
    add_box(bm, 0.86, 0.045, 0.06, (0, -0.03, 0.46), (0, 0.18, 0), mat_idx=m_str)
    return finalize_mesh(item_id, bm, p)


def build_wall_neon_music_note(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#1E293B', 0.35, 0.4)
    m_glow = p.add('mat_emissive', '#A855F7', 0.1, 0.1, emissive=3.4)
    add_box(bm, 0.62, 0.04, 0.62, (0, 0, 0.46), mat_idx=m_pri)
    add_sphere(bm, 0.075, 14, (-0.10, -0.04, 0.34), mat_idx=m_glow)
    add_sphere(bm, 0.075, 14, (0.10, -0.04, 0.38), mat_idx=m_glow)
    add_cyl(bm, 0.018, 0.018, 0.28, 8, (-0.04, -0.04, 0.48), mat_idx=m_glow)
    add_cyl(bm, 0.018, 0.018, 0.28, 8, (0.16, -0.04, 0.52), mat_idx=m_glow)
    add_box(bm, 0.22, 0.025, 0.04, (0.06, -0.04, 0.64), (0, -0.18, 0), mat_idx=m_glow)
    return finalize_mesh(item_id, bm, p)


def build_wall_bicycle_rack_mount(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#EF4444', 0.26, 0.35)
    m_tire = p.add('mat_tire', '#18181B', 0.65, 0.05)
    for wx in (-0.28, 0.28):
        add_torus(bm, 0.16, 0.022, 20, 8, (wx, -0.05, 0.40), (math.pi / 2, 0, 0), mat_idx=m_tire)
    add_box(bm, 0.44, 0.03, 0.03, (0, -0.05, 0.52), mat_idx=m_pri)
    add_box(bm, 0.03, 0.03, 0.24, (-0.12, -0.05, 0.44), (0, 0.4, 0), mat_idx=m_pri)
    return finalize_mesh(item_id, bm, p)


def build_wall_supernova_gem_mirror(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#FBBF24', 0.16, 0.92)
    m_mir = p.add('mat_emissive', '#E0F2FE', 0.05, 0.6, emissive=1.4)
    add_cyl(bm, 0.34, 0.34, 0.04, 24, (0, 0, 0.46), (math.pi / 2, 0, 0), mat_idx=m_pri)
    add_cyl(bm, 0.26, 0.26, 0.05, 24, (0, -0.008, 0.46), (math.pi / 2, 0, 0), mat_idx=m_mir)
    for i in range(8):
        a = i * math.pi / 4
        add_diamond(bm, 0.05, (math.cos(a) * 0.36, -0.02, 0.46 + math.sin(a) * 0.36), mat_idx=m_mir)
    return finalize_mesh(item_id, bm, p)


def build_wall_stardust_portal_window(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#312E81', 0.25, 0.5)
    m_gold = p.add('mat_gold', '#FBBF24', 0.18, 0.9)
    m_sky = p.add('mat_emissive', '#38BDF8', 0.08, 0.2, emissive=2.0)
    add_box(bm, 1.38, 0.06, 0.78, (0, 0, 0.48), mat_idx=m_gold)
    add_box(bm, 1.24, 0.07, 0.64, (0, -0.008, 0.48), mat_idx=m_pri)
    add_diamond(bm, 0.12, (-0.34, -0.05, 0.48), mat_idx=m_sky)
    add_diamond(bm, 0.15, (0.0, -0.05, 0.48), mat_idx=m_sky)
    add_diamond(bm, 0.12, (0.34, -0.05, 0.48), mat_idx=m_sky)
    return finalize_mesh(item_id, bm, p)


def build_wall_imperial_crown_crest(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#881337', 0.55, 0.1)
    m_gold = p.add('mat_gold', '#FBBF24', 0.16, 0.92)
    m_gem = p.add('mat_gem', '#34D399', 0.06, 0.2)
    add_box(bm, 1.32, 0.06, 0.74, (0, 0, 0.48), mat_idx=m_gold)
    add_box(bm, 1.20, 0.07, 0.62, (0, -0.008, 0.48), mat_idx=m_pri)
    for sx in (-0.28, 0, 0.28):
        add_diamond(bm, 0.10 if sx == 0 else 0.07, (sx, -0.06, 0.52), mat_idx=m_gold if sx != 0 else m_gem)
    return finalize_mesh(item_id, bm, p)


# ═══════════════════════════════════════════════════════════════════════════
# 4. WEAR / ACCESSORIES (14)
# ═══════════════════════════════════════════════════════════════════════════

def build_wear_alien_antenna_band(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#22C55E', 0.28, 0.15)
    m_glow = p.add('mat_emissive', '#BEF264', 0.1, 0.1, emissive=2.4)
    add_torus(bm, 0.20, 0.016, 22, 8, (0, 0, 0.10), (math.pi / 2, 0, 0), arc=math.pi, mat_idx=m_pri)
    for sx in (-0.11, 0.11):
        add_cyl(bm, 0.008, 0.008, 0.16, 8, (sx, 0, 0.26), (0, sx * 1.4, 0), mat_idx=m_pri)
        add_sphere(bm, 0.036, 12, (sx * 1.3, 0, 0.34), mat_idx=m_glow)
    return finalize_mesh(item_id, bm, p)


def build_wear_saturn_halo_crown(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#FBBF24', 0.18, 0.9)
    m_pl = p.add('mat_planet', '#38BDF8', 0.2, 0.2)
    add_torus(bm, 0.24, 0.018, 24, 8, (0, 0, 0.20), (0.2, 0, 0), mat_idx=m_pri)
    add_sphere(bm, 0.05, 12, (0, -0.24, 0.24), mat_idx=m_pl)
    return finalize_mesh(item_id, bm, p)


def build_wear_cyber_visor_pink(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#1E293B', 0.2, 0.6)
    m_glow = p.add('mat_emissive', '#EC4899', 0.08, 0.1, alpha=0.8, emissive=2.8)
    add_box(bm, 0.36, 0.04, 0.10, (0, -0.08, 0.14), mat_idx=m_glow)
    add_torus(bm, 0.20, 0.016, 20, 8, (0, 0.02, 0.14), arc=math.pi, mat_idx=m_pri)
    return finalize_mesh(item_id, bm, p)


def build_wear_wizard_pointed_hat(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#4C1D95', 0.5, 0.05)
    m_gold = p.add('mat_gold', '#FBBF24', 0.2, 0.85)
    add_cyl(bm, 0.30, 0.30, 0.025, 24, (0, 0, 0.06), mat_idx=m_pri)
    add_cyl(bm, 0.18, 0.005, 0.34, 20, (0, 0, 0.24), (0.14, 0, 0), mat_idx=m_pri)
    add_torus(bm, 0.18, 0.018, 22, 8, (0, 0, 0.08), mat_idx=m_gold)
    return finalize_mesh(item_id, bm, p)


def build_wear_kitsune_fox_mask(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#F8FAFC', 0.3, 0.05)
    m_red = p.add('mat_accent', '#DC2626', 0.35, 0.05)
    add_sphere(bm, 0.18, 18, (0, -0.04, 0.14), (1.0, 0.5, 1.05), mat_idx=m_pri)
    for sx in (-0.11, 0.11):
        add_cyl(bm, 0.05, 0.005, 0.12, 10, (sx, -0.04, 0.28), (0, sx * 1.5, 0), mat_idx=m_red)
    return finalize_mesh(item_id, bm, p)


def build_wear_elf_ear_cuffs(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#FDE68A', 0.35, 0.05)
    m_gold = p.add('mat_gold', '#FBBF24', 0.2, 0.88)
    for sx in (-0.22, 0.22):
        add_cyl(bm, 0.04, 0.005, 0.18, 10, (sx, 0, 0.16), (0, sx * 3.8, 0), mat_idx=m_pri)
        add_torus(bm, 0.032, 0.008, 12, 6, (sx * 0.9, 0, 0.14), mat_idx=m_gold)
    return finalize_mesh(item_id, bm, p)


def build_wear_snorkel_goggles(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#0EA5E9', 0.28, 0.1)
    m_ylw = p.add('mat_accent', '#FBBF24', 0.28, 0.1)
    m_lens = p.add('mat_lens', '#BAE6FD', 0.06, 0.1, alpha=0.6)
    add_box(bm, 0.32, 0.04, 0.11, (0, -0.04, 0.14), mat_idx=m_pri)
    add_box(bm, 0.28, 0.045, 0.08, (0, -0.045, 0.14), mat_idx=m_lens)
    add_cyl(bm, 0.016, 0.016, 0.24, 10, (0.20, 0, 0.20), mat_idx=m_ylw)
    return finalize_mesh(item_id, bm, p)


def build_wear_disco_shades(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#EC4899', 0.2, 0.2)
    m_lens = p.add('mat_lens', '#A855F7', 0.08, 0.3, alpha=0.78)
    add_box(bm, 0.36, 0.02, 0.02, (0, 0, 0.14), mat_idx=m_pri)
    for sx in (-0.11, 0.11):
        add_box(bm, 0.13, 0.025, 0.09, (sx, -0.01, 0.14), mat_idx=m_lens)
    return finalize_mesh(item_id, bm, p)


def build_wear_hologram_wings_cyber(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#1E293B', 0.25, 0.7)
    m_glow = p.add('mat_emissive', '#22D3EE', 0.08, 0.2, alpha=0.82, emissive=2.8)
    for s in (-1, 1):
        add_box(bm, 0.38, 0.02, 0.16, (s * 0.24, 0, 0.24), (0, s * 0.35, 0), mat_idx=m_glow)
        add_box(bm, 0.24, 0.03, 0.05, (s * 0.14, 0.01, 0.24), (0, s * 0.35, 0), mat_idx=m_pri)
    return finalize_mesh(item_id, bm, p)


def build_wear_guitar_strap_back(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#DC2626', 0.22, 0.2)
    m_map = p.add('mat_neck', '#FDE68A', 0.35, 0.05)
    add_sphere(bm, 0.14, 16, (-0.06, 0, 0.18), (1.0, 0.25, 1.25), (0, 0.55, 0), mat_idx=m_pri)
    add_box(bm, 0.04, 0.03, 0.38, (0.10, 0, 0.38), (0, -0.55, 0), mat_idx=m_map)
    return finalize_mesh(item_id, bm, p)


def build_wear_magic_broom_back(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#78350F', 0.48, 0.05)
    m_str = p.add('mat_straw', '#FDE68A', 0.72, 0.02)
    add_cyl(bm, 0.018, 0.018, 0.68, 10, (0, 0, 0.28), (0, 0.65, 0), mat_idx=m_pri)
    add_cyl(bm, 0.08, 0.03, 0.20, 12, (-0.24, 0, 0.08), (0, 0.65, 0), mat_idx=m_str)
    return finalize_mesh(item_id, bm, p)


def build_wear_supernova_crown(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#FBBF24', 0.16, 0.92)
    m_gem = p.add('mat_emissive', '#38BDF8', 0.06, 0.2, emissive=2.0)
    add_torus(bm, 0.20, 0.022, 24, 8, (0, 0, 0.10), mat_idx=m_pri)
    for i in range(6):
        a = i * math.pi / 3
        add_diamond(bm, 0.055 if i % 2 == 0 else 0.038, (math.cos(a) * 0.18, math.sin(a) * 0.18, 0.22), mat_idx=m_gem)
    return finalize_mesh(item_id, bm, p)


def build_wear_nebula_star_monocle(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#FBBF24', 0.16, 0.92)
    m_gem = p.add('mat_emissive', '#C084FC', 0.06, 0.2, alpha=0.82, emissive=1.8)
    add_torus(bm, 0.085, 0.012, 20, 8, (0.08, 0, 0.14), (math.pi / 2, 0, 0), mat_idx=m_pri)
    add_cyl(bm, 0.075, 0.075, 0.014, 18, (0.08, 0, 0.14), (math.pi / 2, 0, 0), mat_idx=m_gem)
    add_diamond(bm, 0.04, (0.17, -0.01, 0.18), mat_idx=m_gem)
    return finalize_mesh(item_id, bm, p)


def build_wear_phoenix_crystal_wings(item_id):
    bm, p = bmesh.new(), Palette()
    m_pri = p.add('mat_primary', '#FBBF24', 0.16, 0.92)
    m_gem = p.add('mat_emissive', '#FB7185', 0.06, 0.2, alpha=0.88, emissive=2.2)
    for s in (-1, 1):
        add_box(bm, 0.42, 0.025, 0.16, (s * 0.25, 0, 0.26), (0, s * 0.35, 0), mat_idx=m_pri)
        add_diamond(bm, 0.095, (s * 0.40, -0.015, 0.32), mat_idx=m_gem)
        add_diamond(bm, 0.07, (s * 0.26, -0.015, 0.18), mat_idx=m_gem)
        add_diamond(bm, 0.05, (s * 0.14, -0.015, 0.10), mat_idx=m_gem)
    return finalize_mesh(item_id, bm, p)


BUILDERS = {
    # Sheet 1 (20)
    'bench_space_capsule': build_bench_space_capsule,
    'bench_nebula_crystal_lab': build_bench_nebula_crystal_lab,
    'bench_kotatsu_warm': build_bench_kotatsu_warm,
    'bench_alchemist_runic': build_bench_alchemist_runic,
    'bench_lunar_rover_prep': build_bench_lunar_rover_prep,
    'bench_sushi_hinoki': build_bench_sushi_hinoki,
    'bench_starlight_supernova': build_bench_starlight_supernova,
    'stool_ufo_hover': build_stool_ufo_hover,
    'stool_astronaut_pod': build_stool_astronaut_pod,
    'stool_planet_saturn': build_stool_planet_saturn,
    'stool_wizard_toadstool': build_stool_wizard_toadstool,
    'stool_tatami_zaisu': build_stool_tatami_zaisu,
    'stool_surf_barrel': build_stool_surf_barrel,
    'stool_cosmic_nebula_throne': build_stool_cosmic_nebula_throne,
    'tap_cryo_pod_wash': build_tap_cryo_pod_wash,
    'tap_lunar_crater_basin': build_tap_lunar_crater_basin,
    'tap_onsen_hinoki_tub': build_tap_onsen_hinoki_tub,
    'tap_alchemy_cauldron_sink': build_tap_alchemy_cauldron_sink,
    'tap_tropical_shell_basin': build_tap_tropical_shell_basin,
    'tap_stardust_galaxy_fountain': build_tap_stardust_galaxy_fountain,

    # Sheet 2 (34)
    'furn_rocket_launch_pad': build_furn_rocket_launch_pad,
    'furn_brass_telescope': build_furn_brass_telescope,
    'furn_ufo_abduction_lamp': build_furn_ufo_abduction_lamp,
    'furn_holo_orrery_table': build_furn_holo_orrery_table,
    'furn_upright_piano': build_furn_upright_piano,
    'furn_dj_turntable_booth': build_furn_dj_turntable_booth,
    'furn_retro_pinball': build_furn_retro_pinball,
    'furn_popcorn_cart': build_furn_popcorn_cart,
    'furn_alchemy_cauldron': build_furn_alchemy_cauldron,
    'furn_robot_helper_bot': build_furn_robot_helper_bot,
    'furn_satellite_dish_mini': build_furn_satellite_dish_mini,
    'furn_alien_terrarium_pod': build_furn_alien_terrarium_pod,
    'furn_cryo_specimen_tube': build_furn_cryo_specimen_tube,
    'furn_meteorite_display': build_furn_meteorite_display,
    'furn_astronaut_statue': build_furn_astronaut_statue,
    'furn_ramen_stall_cart': build_furn_ramen_stall_cart,
    'furn_hk_fishball_cart': build_furn_hk_fishball_cart,
    'furn_shaved_ice_machine': build_furn_shaved_ice_machine,
    'furn_daruma_tower': build_furn_daruma_tower,
    'furn_mini_torii_garden': build_furn_mini_torii_garden,
    'furn_crystal_ball_stand': build_furn_crystal_ball_stand,
    'furn_floating_spellbooks': build_furn_floating_spellbooks,
    'furn_dragon_egg_nest': build_furn_dragon_egg_nest,
    'furn_treasure_chest_gold': build_furn_treasure_chest_gold,
    'furn_pool_billiard_table': build_furn_pool_billiard_table,
    'furn_drum_kit_stage': build_furn_drum_kit_stage,
    'furn_boxing_punch_bag': build_furn_boxing_punch_bag,
    'furn_cat_tree_tower': build_furn_cat_tree_tower,
    'furn_camping_tent_cozy': build_furn_camping_tent_cozy,
    'furn_glass_greenhouse': build_furn_glass_greenhouse,
    'furn_ice_cream_cart': build_furn_ice_cream_cart,
    'furn_galaxy_portal_arch': build_furn_galaxy_portal_arch,
    'furn_crystal_grand_piano': build_furn_crystal_grand_piano,
    'furn_celestial_armillary': build_furn_celestial_armillary,

    # Sheet 3 (16)
    'wall_space_porthole': build_wall_space_porthole,
    'wall_constellation_map': build_wall_constellation_map,
    'wall_solar_system_relief': build_wall_solar_system_relief,
    'wall_neon_ufo_sign': build_wall_neon_ufo_sign,
    'wall_cyber_hud_screen': build_wall_cyber_hud_screen,
    'wall_ukiyo_wave_frame': build_wall_ukiyo_wave_frame,
    'wall_katana_display_rack': build_wall_katana_display_rack,
    'wall_neon_ramen_sign': build_wall_neon_ramen_sign,
    'wall_magic_potion_shelf': build_wall_magic_potion_shelf,
    'wall_medieval_shield_crest': build_wall_medieval_shield_crest,
    'wall_surfboard_tropical': build_wall_surfboard_tropical,
    'wall_neon_music_note': build_wall_neon_music_note,
    'wall_bicycle_rack_mount': build_wall_bicycle_rack_mount,
    'wall_supernova_gem_mirror': build_wall_supernova_gem_mirror,
    'wall_stardust_portal_window': build_wall_stardust_portal_window,
    'wall_imperial_crown_crest': build_wall_imperial_crown_crest,

    # Sheet 4 (14)
    'wear_alien_antenna_band': build_wear_alien_antenna_band,
    'wear_saturn_halo_crown': build_wear_saturn_halo_crown,
    'wear_cyber_visor_pink': build_wear_cyber_visor_pink,
    'wear_wizard_pointed_hat': build_wear_wizard_pointed_hat,
    'wear_kitsune_fox_mask': build_wear_kitsune_fox_mask,
    'wear_elf_ear_cuffs': build_wear_elf_ear_cuffs,
    'wear_snorkel_goggles': build_wear_snorkel_goggles,
    'wear_disco_shades': build_wear_disco_shades,
    'wear_hologram_wings_cyber': build_wear_hologram_wings_cyber,
    'wear_guitar_strap_back': build_wear_guitar_strap_back,
    'wear_magic_broom_back': build_wear_magic_broom_back,
    'wear_supernova_crown': build_wear_supernova_crown,
    'wear_nebula_star_monocle': build_wear_nebula_star_monocle,
    'wear_phoenix_crystal_wings': build_wear_phoenix_crystal_wings,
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
        if idx % 14 == 0 or idx == len(items):
            print(f'[{idx}/{len(items)}] Built {item_id}')
    print(f'All {len(items)} v43 Cosmic & Eclectic Shop items built!')


if __name__ == '__main__':
    main()
