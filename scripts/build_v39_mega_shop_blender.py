#!/usr/bin/env python3
"""
v39 Mega Shop Expansion: Builds 108 brand-new 3D .glb models + 256x256 studio PNG thumbnails
across Bench/Stool/Tap, Furniture/Lamps/Home Decor, Wall Items, and Wear Accessories,
featuring Jewelry, Gems & Diamonds Flagship editions.
"""
import bpy
import bmesh
import math
import os
from mathutils import Vector, Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
MODELS_DIR = os.path.join(ROOT, 'assets', 'models')
THUMBS_DIR = os.path.join(ROOT, 'assets', 'thumbnails')

# 108 new items (24 Bench/Stool/Tap + 36 Furniture/Home Decor + 27 Wall + 21 Wear)
ITEMS = [
    # ── 1. Bench, Stool & Functional Sinks (24: 21 regular + 3 Gem/Diamond Flagships) ──
    ('bench_walnut_studio', 'bench2', '#78350F', '#FEF3C7', '#D97706', False),
    ('bench_nordic_birch', 'bench2', '#E7D8C9', '#F8FAFC', '#0F766E', False),
    ('bench_sage_botanical', 'bench2', '#4D7C0F', '#ECFCCB', '#92400E', False),
    ('bench_cobalt_tech', 'bench2', '#1E3A8A', '#DBEAFE', '#38BDF8', False),
    ('bench_terracotta_prep', 'bench1', '#C2410C', '#FFEDD5', '#78350F', False),
    ('bench_ivory_ceramic', 'bench1', '#F5F5F4', '#E7E5E4', '#0F766E', False),
    ('bench_bamboo_zen', 'bench1', '#A16207', '#FEF9C3', '#15803D', False),
    ('bench_rosewood_mini', 'bench1', '#881337', '#FFE4E6', '#D4AF37', False),
    ('stool_walnut_round', 'stool', '#78350F', '#FDE68A', '#451A03', False),
    ('stool_pastel_peach', 'stool', '#FDBA74', '#FFF7ED', '#94A3B8', False),
    ('stool_cloud_boucle', 'stool', '#F8FAFC', '#E2E8F0', '#D97706', False),
    ('stool_cobalt_draft', 'stool', '#1D4ED8', '#DBEAFE', '#334155', False),
    ('stool_forest_saddle', 'stool', '#166534', '#DCFCE7', '#78350F', False),
    ('stool_brass_atelier', 'stool', '#B45309', '#FEF3C7', '#1E293B', False),
    ('stool_lavender_puff', 'stool', '#A78BFA', '#EDE9FE', '#D4AF37', False),
    ('stool_terracotta_kiln', 'stool', '#EA580C', '#FFEDD5', '#78350F', False),
    ('tap_porcelain_farm', 'tap', '#F8FAFC', '#CBD5E1', '#B45309', False),
    ('tap_emerald_basin', 'tap', '#047857', '#D1FAE5', '#D4AF37', False),
    ('tap_slate_waterfall', 'tap', '#334155', '#94A3B8', '#38BDF8', False),
    ('tap_rose_gold_spout', 'tap', '#BE185D', '#FCE7F3', '#FBBF24', False),
    ('tap_obsidian_dual', 'tap', '#0F172A', '#475569', '#22D3EE', False),
    ('bench_diamond_atelier', 'bench2', '#F8FAFC', '#BAE6FD', '#FBBF24', True),
    ('stool_emerald_crown', 'stool', '#059669', '#A7F3D0', '#FBBF24', True),
    ('tap_sapphire_cascade', 'tap', '#1D4ED8', '#BAE6FD', '#FBBF24', True),

    # ── 2. Furniture, Cabinets, Lamps, Plants & Home Decor (36: 33 regular + 3 Gem/Diamond Flagships) ──
    ('furn_cabinet_oak_wide', 'cabinet2', '#92400E', '#FEF3C7', '#D97706', False),
    ('furn_cabinet_mint_curio', 'cabinet2', '#0D9488', '#CCFBF1', '#F8FAFC', False),
    ('furn_shelf_walnut_tall', 'shelf2', '#78350F', '#FDE68A', '#15803D', False),
    ('furn_shelf_nordic_open', 'shelf2', '#E2E8F0', '#F8FAFC', '#0EA5E9', False),
    ('furn_vitrine_glass_wide', 'cabinet2', '#334155', '#E0F2FE', '#F59E0B', False),
    ('furn_cabinet_mini_chest', 'cabinet1', '#B45309', '#FFEDD5', '#D4AF37', False),
    ('furn_shelf_corner_oak', 'shelf1', '#A16207', '#FEF9C3', '#78350F', False),
    ('furn_table_round_bistro', 'table1', '#78350F', '#F8FAFC', '#D4AF37', False),
    ('furn_table_marble_tea', 'table1', '#F8FAFC', '#CBD5E1', '#B45309', False),
    ('furn_table_console_wide', 'table2', '#92400E', '#FDE68A', '#0F766E', False),
    ('furn_chair_boucle_arm', 'chair', '#F5F5F4', '#E7E5E4', '#92400E', False),
    ('furn_chair_velvet_emerald', 'chair', '#047857', '#A7F3D0', '#D4AF37', False),
    ('furn_chair_nordic_wood', 'chair', '#D97706', '#FEF3C7', '#78350F', False),
    ('furn_pedestal_fluted', 'pedestal', '#F8FAFC', '#E2E8F0', '#D4AF37', False),
    ('furn_pedestal_walnut', 'pedestal', '#78350F', '#D4AF37', '#FEF3C7', False),
    ('furn_decor_ceramic_vase', 'vase', '#0EA5E9', '#E0F2FE', '#F8FAFC', False),
    ('furn_decor_terracotta_urn', 'vase', '#C2410C', '#FFEDD5', '#16A34A', False),
    ('furn_decor_porcelain_jar', 'vase', '#F8FAFC', '#1D4ED8', '#D4AF37', False),
    ('furn_decor_crystal_cluster', 'gem_orb', '#38BDF8', '#E0F2FE', '#FBBF24', False),
    ('furn_decor_amber_prism', 'gem_orb', '#F59E0B', '#FEF3C7', '#78350F', False),
    ('furn_decor_wooden_clock', 'deskclock', '#78350F', '#F8FAFC', '#D4AF37', False),
    ('furn_decor_tea_set', 'teaset', '#F8FAFC', '#86EFAC', '#D97706', False),
    ('furn_decor_book_stack', 'books', '#1D4ED8', '#DC2626', '#FBBF24', False),
    ('furn_decor_globe_vintage', 'orb', '#0F766E', '#FEF3C7', '#B45309', False),
    ('furn_lamp_pleated_table', 'desklamp', '#FDE68A', '#78350F', '#FEF08A', False),
    ('furn_lamp_brass_arc', 'floorlamp', '#D4AF37', '#F8FAFC', '#FEF08A', False),
    ('furn_lamp_paper_lantern', 'floorlamp', '#FFFBEB', '#78350F', '#FDE047', False),
    ('furn_lamp_stained_glass', 'desklamp', '#EC4899', '#38BDF8', '#FDE047', False),
    ('furn_lamp_crystal_dome', 'desklamp', '#E0F2FE', '#D4AF37', '#FEF9C3', False),
    ('furn_plant_olive_tree', 'plant', '#4D7C0F', '#E7E5E4', '#78350F', False),
    ('furn_plant_lavender_pot', 'plant', '#9333EA', '#F5F5F4', '#16A34A', False),
    ('furn_plant_bamboo_planter', 'plant', '#16A34A', '#334155', '#A16207', False),
    ('furn_plant_camellia_bonsai', 'plant', '#F43F5E', '#78350F', '#22C55E', False),
    ('furn_diamond_geode_pedestal', 'gem_pedestal', '#F8FAFC', '#7DD3FC', '#FBBF24', True),
    ('furn_ruby_chandelier_lamp', 'gem_lamp', '#E11D48', '#FBBF24', '#FFE4E6', True),
    ('furn_emerald_gem_vitrine', 'cabinet2', '#065F46', '#6EE7B7', '#FBBF24', True),

    # ── 3. Wall Items (27: 24 regular + 3 Gem/Diamond Flagships) ──
    ('wall_botanical_triptych', 'wall_art', '#F8FAFC', '#15803D', '#78350F', False),
    ('wall_arch_brass_mirror', 'wall_mirror', '#D4AF37', '#E0F2FE', '#F8FAFC', False),
    ('wall_round_oak_mirror', 'wall_mirror', '#92400E', '#E0F2FE', '#FEF3C7', False),
    ('wall_sunburst_clock', 'wall_clock', '#D4AF37', '#F8FAFC', '#78350F', False),
    ('wall_pastel_pendulum', 'wall_clock', '#6EE7B7', '#F8FAFC', '#B45309', False),
    ('wall_floating_oak_ledge', 'wall_shelf', '#92400E', '#FEF3C7', '#16A34A', False),
    ('wall_brass_display_ledge', 'wall_shelf', '#B45309', '#F8FAFC', '#38BDF8', False),
    ('wall_macrame_tapestry', 'wall_banner', '#FEF3C7', '#D97706', '#78350F', False),
    ('wall_emerald_tapestry', 'wall_banner', '#047857', '#FBBF24', '#ECFDF5', False),
    ('wall_pearl_sconce', 'wall_sconce', '#F8FAFC', '#D4AF37', '#FEF08A', False),
    ('wall_lantern_sconce', 'wall_sconce', '#1E293B', '#F59E0B', '#FEF08A', False),
    ('wall_neon_crystal_sign', 'wall_neon', '#1E1B4B', '#38BDF8', '#F472B6', False),
    ('wall_neon_coffee_sign', 'wall_neon', '#312E81', '#FBBF24', '#FB7185', False),
    ('wall_floral_wreath', 'wall_wreath', '#16A34A', '#F472B6', '#FDE68A', False),
    ('wall_gold_leaf_frame', 'wall_art', '#D4AF37', '#FFFBEB', '#0F766E', False),
    ('wall_ocean_canvas', 'wall_art', '#0284C7', '#BAE6FD', '#78350F', False),
    ('wall_sunset_canvas', 'wall_art', '#EA580C', '#FDE047', '#78350F', False),
    ('wall_gallery_grid_4', 'wall_art', '#F8FAFC', '#78350F', '#38BDF8', False),
    ('wall_pegboard_pastel', 'wall_board', '#E0F2FE', '#0284C7', '#F59E0B', False),
    ('wall_cork_moodboard', 'wall_board', '#D97706', '#FEF3C7', '#F43F5E', False),
    ('wall_herb_drying_rack', 'wall_shelf', '#78350F', '#22C55E', '#A78BFA', False),
    ('wall_stained_window_art', 'wall_art', '#1E293B', '#38BDF8', '#F43F5E', False),
    ('wall_book_nook_shelf', 'wall_shelf', '#92400E', '#1D4ED8', '#DC2626', False),
    ('wall_ribbon_award_board', 'wall_board', '#0F766E', '#FBBF24', '#F8FAFC', False),
    ('wall_diamond_lattice_art', 'wall_gem', '#1E293B', '#BAE6FD', '#FBBF24', True),
    ('wall_sapphire_chrono_clock', 'wall_clock', '#1E3A8A', '#7DD3FC', '#FBBF24', True),
    ('wall_gold_gem_display_frame', 'wall_gem', '#B45309', '#34D399', '#FBBF24', True),

    # ── 4. Accessories / Wear (21: 18 regular + 3 Gem/Diamond Flagships) ──
    ('wear_pearl_hairband', 'hat', '#F8FAFC', '#FBBF24', '#FCE7F3', False),
    ('wear_velvet_ribbon_bow', 'hat', '#BE123C', '#FDA4AF', '#FBBF24', False),
    ('wear_straw_boater_hat', 'hat', '#FDE68A', '#0F766E', '#78350F', False),
    ('wear_academy_cap', 'hat', '#1E3A8A', '#FBBF24', '#F8FAFC', False),
    ('wear_crystal_hairpin', 'hat', '#38BDF8', '#E0F2FE', '#D4AF37', False),
    ('wear_rose_gold_frames', 'glasses', '#FB7185', '#E0F2FE', '#D4AF37', False),
    ('wear_tortoise_glasses', 'glasses', '#92400E', '#BAE6FD', '#FDE68A', False),
    ('wear_emerald_goggles', 'glasses', '#059669', '#A7F3D0', '#1E293B', False),
    ('wear_amber_sunglasses', 'glasses', '#D97706', '#FEF08A', '#78350F', False),
    ('wear_starlight_visor', 'glasses', '#312E81', '#38BDF8', '#C084FC', False),
    ('wear_emerald_pendant', 'badge', '#059669', '#D4AF37', '#A7F3D0', False),
    ('wear_ruby_heart_brooch', 'badge', '#E11D48', '#FBBF24', '#FFE4E6', False),
    ('wear_pearl_collar_pin', 'badge', '#F8FAFC', '#FBBF24', '#0F766E', False),
    ('wear_silk_neckerchief', 'bowtie', '#0EA5E9', '#E0F2FE', '#FBBF24', False),
    ('wear_velvet_ribbon_tie', 'bowtie', '#7C3AED', '#DDD6FE', '#FBBF24', False),
    ('wear_plush_satchel', 'backpack', '#92400E', '#FDE68A', '#D4AF37', False),
    ('wear_canvas_tote_pack', 'backpack', '#0F766E', '#CCFBF1', '#F8FAFC', False),
    ('wear_star_ribbon_cape', 'backpack', '#312E81', '#FBBF24', '#38BDF8', False),
    ('wear_diamond_tiara', 'tiara', '#F8FAFC', '#BAE6FD', '#FBBF24', True),
    ('wear_sapphire_monocle', 'glasses', '#1D4ED8', '#7DD3FC', '#FBBF24', True),
    ('wear_diamond_starlight_wings', 'wings', '#E0F2FE', '#FBBF24', '#C084FC', True),
]


def hex_to_rgba(hex_str):
    h = hex_str.lstrip('#')
    return tuple(int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4)) + (1.0,)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, hex_color, metallic=0.0, roughness=0.45, emission_strength=0.0, transmission=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    rgba = hex_to_rgba(hex_color)
    if bsdf:
        bsdf.inputs['Base Color'].default_value = rgba
        bsdf.inputs['Metallic'].default_value = metallic
        bsdf.inputs['Roughness'].default_value = roughness
        if 'Transmission Weight' in bsdf.inputs and transmission > 0:
            bsdf.inputs['Transmission Weight'].default_value = transmission
        if emission_strength > 0 and 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = rgba
            bsdf.inputs['Emission Strength'].default_value = emission_strength
    return mat


def add_box(bm, sx, sy, sz, loc=(0, 0, 0), rot=(0, 0, 0), mat_idx=0):
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res['verts']
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=verts)
    if any(rot):
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Euler(rot, 'XYZ').to_matrix(), verts=verts)
    bmesh.ops.translate(bm, vec=loc, verts=verts)
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx
            f.smooth = False
    return verts


def add_cyl(bm, r1, r2, h, segs=16, loc=(0, 0, 0), rot=(0, 0, 0), mat_idx=0):
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h)
    verts = res['verts']
    if any(rot):
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Euler(rot, 'XYZ').to_matrix(), verts=verts)
    bmesh.ops.translate(bm, vec=loc, verts=verts)
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx
            f.smooth = True
    return verts


def add_sphere(bm, radius, segs=14, loc=(0, 0, 0), scale=(1, 1, 1), mat_idx=0):
    res = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=max(8, segs // 2), radius=radius)
    verts = res['verts']
    if scale != (1, 1, 1):
        bmesh.ops.scale(bm, vec=scale, verts=verts)
    bmesh.ops.translate(bm, vec=loc, verts=verts)
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx
            f.smooth = True
    return verts


def add_diamond(bm, radius, loc=(0, 0, 0), scale=(1, 1, 1.35), mat_idx=1):
    # Faceted octahedral/brilliant gem
    res = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=radius)
    verts = res['verts']
    bmesh.ops.scale(bm, vec=scale, verts=verts)
    bmesh.ops.translate(bm, vec=loc, verts=verts)
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx
            f.smooth = False
    return verts


def build_item(item_id, shape, c1, c2, c3, is_flagship):
    bm = bmesh.new()
    is_gem = is_flagship or shape.startswith('gem_') or shape in ('tiara', 'wings', 'wall_gem')
    m0 = make_mat('mat_primary', c1, metallic=0.15 if is_flagship else 0.05, roughness=0.35 if is_flagship else 0.48)
    m1 = make_mat(
        'mat_secondary', c2,
        metallic=0.25 if is_gem else 0.15,
        roughness=0.14 if is_gem else 0.35,
        emission_strength=1.1 if is_flagship else 0.2
    )
    m2 = make_mat(
        'mat_accent', c3,
        metallic=0.85 if is_flagship else 0.45,
        roughness=0.22,
        emission_strength=0.9 if ('lamp' in shape or 'neon' in shape or is_flagship) else 0.0
    )
    mats = [m0, m1, m2]

    if shape == 'bench2':
        add_box(bm, 1.88, 0.88, 0.08, (0, 0, 0.78), mat_idx=1)
        add_box(bm, 1.76, 0.78, 0.22, (0, 0, 0.63), mat_idx=0)
        for sx in (-0.82, 0.82):
            for sy in (-0.34, 0.34):
                add_cyl(bm, 0.04, 0.035, 0.74, 12, (sx, sy, 0.37), mat_idx=2)
        for sx in (-0.42, 0.42):
            add_box(bm, 0.68, 0.03, 0.15, (sx, -0.40, 0.63), mat_idx=1)
            add_box(bm, 0.20, 0.03, 0.025, (sx, -0.42, 0.63), mat_idx=2)
        if is_flagship:
            add_box(bm, 1.92, 0.92, 0.03, (0, 0, 0.82), mat_idx=2)
            for sx in (-0.70, 0.0, 0.70):
                add_diamond(bm, 0.06, (sx, -0.41, 0.78), mat_idx=1)
    elif shape == 'bench1':
        add_box(bm, 0.92, 0.88, 0.08, (0, 0, 0.78), mat_idx=1)
        add_box(bm, 0.82, 0.78, 0.24, (0, 0, 0.62), mat_idx=0)
        for sx in (-0.36, 0.36):
            for sy in (-0.34, 0.34):
                add_box(bm, 0.07, 0.07, 0.74, (sx, sy, 0.37), mat_idx=2)
        add_box(bm, 0.60, 0.03, 0.14, (0, -0.40, 0.62), mat_idx=1)
    elif shape == 'stool':
        add_cyl(bm, 0.22, 0.22, 0.08, 22, (0, 0, 0.50), mat_idx=0)
        add_cyl(bm, 0.19, 0.21, 0.05, 22, (0, 0, 0.54), mat_idx=1)
        add_cyl(bm, 0.035, 0.035, 0.44, 14, (0, 0, 0.25), mat_idx=2)
        add_cyl(bm, 0.20, 0.20, 0.03, 20, (0, 0, 0.015), mat_idx=2)
        if is_flagship:
            for ang in range(0, 360, 60):
                rad = math.radians(ang)
                add_diamond(bm, 0.045, (0.20 * math.cos(rad), 0.20 * math.sin(rad), 0.55), mat_idx=2)
    elif shape == 'tap':
        add_box(bm, 0.88, 0.76, 0.76, (0, 0, 0.38), mat_idx=0)
        add_box(bm, 0.92, 0.80, 0.08, (0, 0, 0.78), mat_idx=1)
        add_box(bm, 0.62, 0.48, 0.04, (0, -0.04, 0.81), mat_idx=2)
        add_cyl(bm, 0.032, 0.028, 0.30, 12, (0, 0.24, 0.95), mat_idx=2)
        add_cyl(bm, 0.025, 0.022, 0.18, 12, (0, 0.16, 1.08), (1.1, 0, 0), mat_idx=2)
        if is_flagship:
            add_diamond(bm, 0.08, (0, 0.24, 1.14), mat_idx=1)
            for sx in (-0.26, 0.26):
                add_diamond(bm, 0.055, (sx, 0.20, 0.88), mat_idx=2)
    elif shape in ('cabinet2', 'shelf2'):
        add_box(bm, 1.82, 0.58, 0.08, (0, 0, 0.04), mat_idx=0)
        add_box(bm, 1.82, 0.58, 0.06, (0, 0, 1.84), mat_idx=0)
        for sx in (-0.88, 0.88):
            add_box(bm, 0.06, 0.58, 1.80, (sx, 0, 0.92), mat_idx=0)
        add_box(bm, 1.76, 0.04, 1.80, (0, 0.27, 0.92), mat_idx=0)
        for sz in (0.58, 1.00, 1.42):
            add_box(bm, 1.72, 0.52, 0.04, (0, -0.01, sz), mat_idx=1)
        if shape == 'cabinet2':
            for sx in (-0.43, 0.43):
                add_box(bm, 0.82, 0.04, 0.48, (sx, -0.27, 0.32), mat_idx=1)
                add_sphere(bm, 0.03, 10, (sx * 0.2, -0.30, 0.32), mat_idx=2)
        if is_flagship:
            add_diamond(bm, 0.11, (0, -0.04, 1.62), mat_idx=1)
            add_diamond(bm, 0.08, (-0.52, -0.04, 1.18), mat_idx=2)
            add_diamond(bm, 0.08, (0.52, -0.04, 1.18), mat_idx=2)
    elif shape in ('cabinet1', 'shelf1'):
        add_box(bm, 0.88, 0.56, 0.08, (0, 0, 0.04), mat_idx=0)
        add_box(bm, 0.88, 0.56, 0.06, (0, 0, 1.56), mat_idx=0)
        for sx in (-0.41, 0.41):
            add_box(bm, 0.06, 0.56, 1.52, (sx, 0, 0.78), mat_idx=0)
        add_box(bm, 0.82, 0.04, 1.52, (0, 0.26, 0.78), mat_idx=0)
        for sz in (0.52, 0.90, 1.24):
            add_box(bm, 0.78, 0.50, 0.04, (0, -0.01, sz), mat_idx=1)
    elif shape in ('table1', 'table2'):
        w = 1.72 if shape == 'table2' else 0.88
        add_cyl(bm, w * 0.48, w * 0.48, 0.06, 24, (0, 0, 0.74), mat_idx=1) if shape == 'table1' else add_box(bm, w, 0.76, 0.06, (0, 0, 0.74), mat_idx=1)
        if shape == 'table1':
            add_cyl(bm, 0.06, 0.09, 0.70, 16, (0, 0, 0.36), mat_idx=0)
            add_cyl(bm, 0.26, 0.26, 0.04, 20, (0, 0, 0.02), mat_idx=2)
        else:
            for sx in (-0.76, 0.76):
                for sy in (-0.30, 0.30):
                    add_cyl(bm, 0.035, 0.03, 0.72, 12, (sx, sy, 0.36), mat_idx=0)
    elif shape == 'chair':
        add_box(bm, 0.68, 0.66, 0.16, (0, 0, 0.34), mat_idx=0)
        add_box(bm, 0.68, 0.16, 0.44, (0, 0.26, 0.58), mat_idx=0)
        for sx in (-0.28, 0.28):
            add_box(bm, 0.12, 0.54, 0.28, (sx, 0, 0.44), mat_idx=1)
            for sy in (-0.24, 0.24):
                add_cyl(bm, 0.035, 0.025, 0.26, 10, (sx, sy, 0.13), mat_idx=2)
    elif shape in ('pedestal', 'gem_pedestal'):
        add_cyl(bm, 0.28, 0.24, 0.10, 20, (0, 0, 0.05), mat_idx=0)
        add_cyl(bm, 0.16, 0.16, 0.72, 20, (0, 0, 0.46), mat_idx=0)
        add_cyl(bm, 0.26, 0.28, 0.08, 20, (0, 0, 0.86), mat_idx=2)
        if shape == 'gem_pedestal':
            add_diamond(bm, 0.22, (0, 0, 1.18), scale=(1.0, 1.0, 1.45), mat_idx=1)
            for ang in (0, 90, 180, 270):
                r = math.radians(ang)
                add_diamond(bm, 0.08, (0.16 * math.cos(r), 0.16 * math.sin(r), 1.02), mat_idx=2)
    elif shape == 'vase':
        add_cyl(bm, 0.10, 0.18, 0.18, 20, (0, 0, 0.09), mat_idx=0)
        add_cyl(bm, 0.18, 0.09, 0.22, 20, (0, 0, 0.29), mat_idx=0)
        add_cyl(bm, 0.11, 0.13, 0.06, 20, (0, 0, 0.42), mat_idx=2)
        add_sphere(bm, 0.09, 12, (-0.06, 0, 0.50), mat_idx=1)
        add_sphere(bm, 0.08, 12, (0.06, 0.04, 0.54), mat_idx=1)
    elif shape == 'gem_orb':
        add_cyl(bm, 0.18, 0.14, 0.08, 18, (0, 0, 0.04), mat_idx=2)
        add_diamond(bm, 0.18, (0, 0, 0.28), scale=(1.0, 1.0, 1.35), mat_idx=0)
        add_diamond(bm, 0.10, (0.14, -0.05, 0.20), scale=(0.8, 0.8, 1.3), mat_idx=1)
        add_diamond(bm, 0.09, (-0.12, 0.06, 0.22), scale=(0.8, 0.8, 1.2), mat_idx=1)
    elif shape in ('deskclock', 'teaset', 'books', 'orb'):
        if shape == 'deskclock':
            add_box(bm, 0.30, 0.14, 0.32, (0, 0, 0.16), mat_idx=0)
            add_cyl(bm, 0.10, 0.10, 0.04, 20, (0, -0.07, 0.18), (math.pi/2, 0, 0), mat_idx=1)
        elif shape == 'teaset':
            add_cyl(bm, 0.24, 0.24, 0.03, 22, (0, 0, 0.015), mat_idx=2)
            add_sphere(bm, 0.11, 14, (-0.06, 0, 0.13), scale=(1, 1, 0.85), mat_idx=0)
            add_cyl(bm, 0.05, 0.04, 0.08, 14, (0.12, -0.04, 0.07), mat_idx=1)
        elif shape == 'books':
            for bi, (bz, rotz, mi) in enumerate([(0.05, 0.05, 0), (0.13, -0.08, 1), (0.21, 0.12, 2)]):
                add_box(bm, 0.28, 0.22, 0.07, (0, 0, bz), (0, 0, rotz), mat_idx=mi)
        else:
            add_cyl(bm, 0.16, 0.12, 0.06, 18, (0, 0, 0.03), mat_idx=2)
            add_sphere(bm, 0.18, 18, (0, 0, 0.30), mat_idx=0)
            add_cyl(bm, 0.22, 0.22, 0.02, 22, (0, 0, 0.30), (0.4, 0, 0), mat_idx=2)
    elif shape in ('desklamp', 'floorlamp', 'gem_lamp'):
        h = 1.35 if shape in ('floorlamp', 'gem_lamp') else 0.42
        add_cyl(bm, 0.18, 0.16, 0.05, 18, (0, 0, 0.025), mat_idx=1)
        add_cyl(bm, 0.025, 0.022, h, 12, (0, 0, h * 0.5 + 0.04), mat_idx=1)
        if shape == 'gem_lamp':
            add_cyl(bm, 0.34, 0.22, 0.18, 20, (0, 0, h + 0.06), mat_idx=2)
            for ang in range(0, 360, 45):
                r = math.radians(ang)
                add_diamond(bm, 0.055, (0.28 * math.cos(r), 0.28 * math.sin(r), h - 0.06), mat_idx=0)
        else:
            add_cyl(bm, 0.22, 0.14, 0.20, 18, (0, 0, h + 0.05), mat_idx=0)
            add_sphere(bm, 0.07, 12, (0, 0, h + 0.02), mat_idx=2)
    elif shape == 'plant':
        add_cyl(bm, 0.14, 0.19, 0.26, 16, (0, 0, 0.13), mat_idx=1)
        add_cyl(bm, 0.03, 0.02, 0.34, 10, (0, 0, 0.38), mat_idx=2)
        for lx, ly, lz in [(0, 0, 0.58), (-0.12, 0.08, 0.50), (0.12, -0.06, 0.52), (0.04, 0.12, 0.48)]:
            add_sphere(bm, 0.13, 12, (lx, ly, lz), scale=(1.1, 1.1, 0.8), mat_idx=0)
    elif shape in ('wall_art', 'wall_board', 'wall_gem'):
        add_box(bm, 0.92, 0.05, 0.68, (0, 0, 0.45), mat_idx=0)
        add_box(bm, 0.80, 0.06, 0.56, (0, -0.01, 0.45), mat_idx=1)
        if shape == 'wall_gem':
            for gx in (-0.22, 0.0, 0.22):
                add_diamond(bm, 0.09, (gx, -0.05, 0.45), mat_idx=2 if gx == 0 else 1)
    elif shape in ('wall_mirror', 'wall_clock', 'wall_sconce', 'wall_neon', 'wall_wreath'):
        add_cyl(bm, 0.32, 0.32, 0.05, 24, (0, 0, 0.45), (math.pi/2, 0, 0), mat_idx=0)
        add_cyl(bm, 0.26, 0.26, 0.06, 24, (0, -0.01, 0.45), (math.pi/2, 0, 0), mat_idx=1)
        add_sphere(bm, 0.06, 12, (0, -0.04, 0.45), mat_idx=2)
        if is_flagship:
            add_diamond(bm, 0.08, (0, -0.05, 0.68), mat_idx=2)
    elif shape in ('wall_banner', 'wall_shelf'):
        add_box(bm, 0.86, 0.14, 0.64, (0, 0, 0.45), mat_idx=0)
        add_box(bm, 0.76, 0.18, 0.05, (0, -0.04, 0.38), mat_idx=1)
        add_cyl(bm, 0.05, 0.05, 0.18, 12, (-0.18, -0.05, 0.50), mat_idx=2)
        add_cyl(bm, 0.05, 0.05, 0.18, 12, (0.18, -0.05, 0.50), mat_idx=2)
    elif shape == 'glasses':
        for sx in (-0.11, 0.11):
            add_cyl(bm, 0.075, 0.075, 0.025, 16, (sx, 0, 0.12), (math.pi/2, 0, 0), mat_idx=1)
        add_box(bm, 0.36, 0.02, 0.02, (0, 0, 0.14), mat_idx=0)
        if is_flagship:
            add_diamond(bm, 0.035, (0.18, -0.02, 0.15), mat_idx=2)
    elif shape in ('badge', 'bowtie'):
        add_box(bm, 0.22, 0.04, 0.14, (0, 0, 0.14), mat_idx=0)
        add_diamond(bm, 0.055, (0, -0.03, 0.14), mat_idx=1)
    elif shape == 'backpack':
        add_box(bm, 0.28, 0.16, 0.32, (0, 0, 0.18), mat_idx=0)
        add_box(bm, 0.24, 0.06, 0.16, (0, -0.10, 0.14), mat_idx=1)
        add_box(bm, 0.06, 0.03, 0.04, (0, -0.13, 0.20), mat_idx=2)
    elif shape == 'wings':
        for s in (-1, 1):
            add_box(bm, 0.36, 0.03, 0.22, (s * 0.24, 0, 0.22), (0, s * 0.35, 0), mat_idx=0)
            add_diamond(bm, 0.07, (s * 0.34, -0.02, 0.28), mat_idx=1)
            add_diamond(bm, 0.05, (s * 0.20, -0.02, 0.16), mat_idx=2)
    elif shape == 'tiara':
        add_cyl(bm, 0.20, 0.20, 0.04, 22, (0, 0, 0.10), mat_idx=0)
        for sx, sz in [(-0.14, 0.17), (-0.07, 0.21), (0, 0.25), (0.07, 0.21), (0.14, 0.17)]:
            add_diamond(bm, 0.045 if sx != 0 else 0.07, (sx, -0.16, sz), mat_idx=1)
    else:  # hat
        add_cyl(bm, 0.21, 0.18, 0.09, 20, (0, 0, 0.12), mat_idx=0)
        add_cyl(bm, 0.24, 0.24, 0.025, 20, (0, 0, 0.08), mat_idx=1)
        add_sphere(bm, 0.045, 10, (0, -0.16, 0.14), mat_idx=2)

    mesh = bpy.data.meshes.new(item_id)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(item_id, mesh)
    bpy.context.collection.objects.link(obj)
    for m in mats:
        obj.data.materials.append(m)
    return obj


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
    for idx, (item_id, shape, c1, c2, c3, is_flagship) in enumerate(ITEMS, 1):
        clear_scene()
        obj = build_item(item_id, shape, c1, c2, c3, is_flagship)
        glb_path = os.path.join(MODELS_DIR, f'{item_id}.glb')
        bpy.ops.object.select_all(action='DESELECT')
        obj.select_set(True)
        bpy.context.view_layer.objects.active = obj
        bpy.ops.export_scene.gltf(filepath=glb_path, export_format='GLB', use_selection=True, export_apply=True)

        setup_studio_camera_and_lights(obj)
        out_png = os.path.join(THUMBS_DIR, f'{item_id}_{item_id}_1.png')
        bpy.context.scene.render.filepath = out_png
        bpy.ops.render.render(write_still=True)
        if idx % 20 == 0 or idx == len(ITEMS):
            print(f'[{idx}/{len(ITEMS)}] Built {item_id}')
    print(f'All {len(ITEMS)} v39 Mega Shop items built!')


if __name__ == '__main__':
    main()
