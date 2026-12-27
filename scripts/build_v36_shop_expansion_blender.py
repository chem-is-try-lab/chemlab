import bpy
import bmesh
import math
import os
from mathutils import Vector, Euler

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
MODELS_DIR = os.path.join(ROOT, 'assets', 'models')
THUMBS_DIR = os.path.join(ROOT, 'assets', 'thumbnails')

# 67 new items across 5 categories (3 Flagships per category = 15 Flagships)
ITEMS = [
    # 1. Bench / Stool / Tap (11 items: 8 regular + 3 flagships)
    ('bench_oak_double', 'bench', '#D4A373', '#FAEDCD', '#5C4033', False),
    ('bench_steel_island', 'bench1', '#334155', '#94A3B8', '#0EA5E9', False),
    ('stool_macaron_mint', 'stool', '#6EE7B7', '#ECFDF5', '#94A3B8', False),
    ('stool_ergo_tall', 'stool', '#1E293B', '#475569', '#38BDF8', False),
    ('stool_velvet_bar', 'stool', '#BE123C', '#FDA4AF', '#D4AF37', False),
    ('tap_copper_single', 'tap', '#B45309', '#FDE68A', '#94A3B8', False),
    ('tap_matte_black', 'tap', '#1F2937', '#64748B', '#38BDF8', False),
    ('tap_marble_twin', 'tap', '#F8FAFC', '#CBD5E1', '#D4AF37', False),
    ('bench_quantum_holo', 'bench', '#0F172A', '#38BDF8', '#F59E0B', True),
    ('bench_royal_marble', 'bench', '#F8FAFC', '#E2E8F0', '#F59E0B', True),
    ('tap_astral_fountain', 'tap', '#E0F2FE', '#22D3EE', '#FBBF24', True),

    # 2. Furniture / Lighting / Plants (18 items: 15 regular + 3 flagships)
    ('furn_steel_trolley', 'trolley', '#CBD5E1', '#64748B', '#0EA5E9', False),
    ('furn_corner_vitrine', 'cabinet', '#78350F', '#BAE6FD', '#D97706', False),
    ('furn_reading_table', 'table', '#92400E', '#FDE68A', '#451A03', False),
    ('furn_storage_locker', 'cabinet', '#475569', '#94A3B8', '#F59E0B', False),
    ('furn_beanbag_lounge', 'chair', '#F472B6', '#FBCFE8', '#DB2777', False),
    ('furn_cloud_lamp', 'lamp', '#F8FAFC', '#BAE6FD', '#FDE047', False),
    ('furn_banker_lamp', 'desklamp', '#15803D', '#D97706', '#FEF08A', False),
    ('furn_orrery_lamp', 'orb', '#1E293B', '#F59E0B', '#38BDF8', False),
    ('furn_terrarium_jar', 'plant', '#86EFAC', '#A16207', '#BAE6FD', False),
    ('furn_sakura_bonsai', 'plant', '#F9A8D4', '#78350F', '#FDE68A', False),
    ('furn_monstera_pot', 'plant', '#16A34A', '#E2E8F0', '#854D0E', False),
    ('furn_fiddle_fig', 'plant', '#22C55E', '#D97706', '#FEF3C7', False),
    ('furn_mushroom_nightlight', 'lamp', '#FB7185', '#FFF1F2', '#FDE047', False),
    ('furn_notebook_shelf', 'cabinet', '#B45309', '#FEF3C7', '#0F766E', False),
    ('furn_vinyl_console', 'table', '#78350F', '#1E293B', '#F59E0B', False),
    ('furn_coral_aquarium', 'aquarium', '#0EA5E9', '#FB7185', '#1E293B', True),
    ('furn_maglev_globe', 'orb', '#1E293B', '#38BDF8', '#FBBF24', True),
    ('furn_crystal_stage', 'stage', '#F8FAFC', '#FBBF24', '#38BDF8', True),

    # 3. Wall Decor (16 items: 13 regular + 3 flagships)
    ('wall_safety_wood_sign', 'wall_board', '#92400E', '#FEF3C7', '#15803D', False),
    ('wall_organic_chart', 'wall_poster', '#F8FAFC', '#0EA5E9', '#7C3AED', False),
    ('wall_orbital_relief', 'wall_art', '#1E293B', '#38BDF8', '#F43F5E', False),
    ('wall_nebula_periodic', 'wall_poster', '#312E81', '#22D3EE', '#F472B6', False),
    ('wall_gear_clock', 'wall_clock', '#78350F', '#D4AF37', '#FEF3C7', False),
    ('wall_nordic_clock', 'wall_clock', '#F8FAFC', '#94A3B8', '#0F766E', False),
    ('wall_neon_flask_sconce', 'wall_neon', '#1E293B', '#2DD4BF', '#A855F7', False),
    ('wall_brass_twin_sconce', 'wall_sconce', '#B45309', '#FEF08A', '#78350F', False),
    ('wall_cork_planner', 'wall_board', '#D97706', '#FEF3C7', '#EF4444', False),
    ('wall_honor_pennant', 'wall_banner', '#0F766E', '#FBBF24', '#F8FAFC', False),
    ('wall_hex_cubbies', 'wall_shelf', '#A16207', '#FDE68A', '#38BDF8', False),
    ('wall_chemist_portrait', 'wall_frame', '#78350F', '#FDE68A', '#1E293B', False),
    ('wall_testtube_vases', 'wall_shelf', '#92400E', '#BAE6FD', '#22C55E', False),
    ('wall_smart_4k_display', 'wall_tv', '#0F172A', '#38BDF8', '#22D3EE', True),
    ('wall_gold_periodic', 'wall_gold', '#B45309', '#FBBF24', '#FEF08A', True),
    ('wall_holo_galaxy_mural', 'wall_neon', '#1E1B4B', '#C084FC', '#38BDF8', True),

    # 4. Special Instruments & Glassware (10 items: 7 regular + 3 flagships)
    ('inst_bino_microscope', 'microscope', '#F8FAFC', '#1E293B', '#0EA5E9', False),
    ('inst_water_bath', 'box_inst', '#CBD5E1', '#38BDF8', '#EF4444', False),
    ('inst_mini_centrifuge', 'centrifuge', '#F8FAFC', '#0F766E', '#94A3B8', False),
    ('inst_ph_meter', 'box_inst', '#334155', '#22C55E', '#38BDF8', False),
    ('inst_spiral_condenser', 'glass_tall', '#BAE6FD', '#A855F7', '#94A3B8', False),
    ('inst_diamond_flasks', 'glass_set', '#F472B6', '#38BDF8', '#FBBF24', False),
    ('inst_brass_balance', 'balance', '#D4AF37', '#78350F', '#F8FAFC', False),
    ('inst_raman_laser', 'laser_inst', '#1E293B', '#EF4444', '#38BDF8', True),
    ('inst_gold_alchemist_tower', 'glass_tall', '#D4AF37', '#10B981', '#FDE047', True),
    ('inst_cryo_plasma_core', 'plasma_inst', '#0F172A', '#22D3EE', '#C084FC', True),

    # 5. Wardrobe Accessories (12 items: 9 regular + 3 flagships)
    ('wear_gold_round_glasses', 'glasses', '#D4AF37', '#BAE6FD', '#78350F', False),
    ('wear_cateye_glasses', 'glasses', '#BE123C', '#BAE6FD', '#FDA4AF', False),
    ('wear_tinted_goggles', 'glasses', '#0EA5E9', '#38BDF8', '#1E293B', False),
    ('wear_lab_lanyard', 'badge', '#0F766E', '#F8FAFC', '#F59E0B', False),
    ('wear_plaid_bowtie', 'bowtie', '#DC2626', '#FEF3C7', '#1E293B', False),
    ('wear_atom_brooch', 'badge', '#FBBF24', '#38BDF8', '#1E293B', False),
    ('wear_knit_beret', 'hat', '#7C3AED', '#DDD6FE', '#4C1D95', False),
    ('wear_tech_headphones', 'headphones', '#1E293B', '#22D3EE', '#64748B', False),
    ('wear_flask_hairpin', 'hat', '#10B981', '#BAE6FD', '#FBBF24', False),
    ('wear_cyber_visor', 'visor', '#0F172A', '#22D3EE', '#38BDF8', True),
    ('wear_nobel_crown', 'crown', '#F59E0B', '#FEF08A', '#B45309', True),
    ('wear_celestial_halo', 'halo', '#38BDF8', '#FBBF24', '#E0F2FE', True),
]


def clear_scene():
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete(use_global=False)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.cameras, bpy.data.lights):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def hex_to_rgba(h, alpha=1.0):
    h = (h or '#CBD5E1').lstrip('#')
    if len(h) != 6:
        return (0.8, 0.8, 0.8, alpha)
    r, g, b = (int(h[i:i+2], 16) / 255.0 for i in (0, 2, 4))
    return (pow(r, 2.2), pow(g, 2.2), pow(b, 2.2), alpha)


def make_mat(name, hex_col='#CBD5E1', roughness=0.35, metallic=0.1, emission=None, emission_strength=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = hex_to_rgba(hex_col)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    if emission and emission_strength > 0:
        bsdf.inputs['Emission Color'].default_value = hex_to_rgba(emission)
        bsdf.inputs['Emission Strength'].default_value = emission_strength
    return mat


def add_box(bm, sx, sy, sz, loc=(0, 0, 0), rot=(0, 0, 0), mat_idx=0):
    res = bmesh.ops.create_cube(bm, size=1.0)
    verts = res['verts']
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=verts)
    if any(rot):
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Euler(rot).to_matrix(), verts=verts)
    bmesh.ops.translate(bm, vec=loc, verts=verts)
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def add_cyl(bm, r1, r2, h, segs=16, loc=(0, 0, 0), rot=(0, 0, 0), mat_idx=0):
    res = bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs, radius1=r1, radius2=r2, depth=h)
    verts = res['verts']
    if any(rot):
        bmesh.ops.rotate(bm, cent=(0, 0, 0), matrix=Euler(rot).to_matrix(), verts=verts)
    bmesh.ops.translate(bm, vec=loc, verts=verts)
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def add_sphere(bm, r, segs=14, loc=(0, 0, 0), scale=(1, 1, 1), mat_idx=0):
    res = bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=10, radius=r)
    verts = res['verts']
    if scale != (1, 1, 1):
        bmesh.ops.scale(bm, vec=scale, verts=verts)
    bmesh.ops.translate(bm, vec=loc, verts=verts)
    for f in bm.faces:
        if all(v in verts for v in f.verts):
            f.material_index = mat_idx


def build_item(item_id, shape, c1, c2, c3, is_flagship):
    bm = bmesh.new()
    m1 = make_mat('mat_primary', c1, roughness=0.35, metallic=0.25 if is_flagship else 0.1)
    m2 = make_mat('mat_accent', c2, roughness=0.28, metallic=0.35 if is_flagship else 0.15,
                  emission=c2 if is_flagship else None, emission_strength=1.1 if is_flagship else 0.0)
    m3 = make_mat('mat_trim', c3, roughness=0.25, metallic=0.65 if is_flagship else 0.25)
    mats = [m1, m2, m3]

    if shape == 'bench':
        add_box(bm, 1.85, 0.88, 0.06, (0, 0, 0.78), mat_idx=1)
        add_box(bm, 1.76, 0.80, 0.24, (0, 0, 0.63), mat_idx=0)
        for sx in (-0.78, 0.78):
            for sy in (-0.34, 0.34):
                add_box(bm, 0.08, 0.08, 0.75, (sx, sy, 0.375), mat_idx=2)
        if is_flagship:
            add_box(bm, 1.88, 0.91, 0.02, (0, 0, 0.79), mat_idx=2)
            add_cyl(bm, 0.04, 0.05, 0.22, 12, (-0.55, -0.1, 0.91), mat_idx=1)
            add_cyl(bm, 0.05, 0.02, 0.20, 12, (0.55, -0.1, 0.90), mat_idx=1)
    elif shape == 'bench1':
        add_box(bm, 0.92, 0.88, 0.06, (0, 0, 0.78), mat_idx=1)
        add_box(bm, 0.84, 0.80, 0.24, (0, 0, 0.63), mat_idx=0)
        for sx in (-0.36, 0.36):
            for sy in (-0.34, 0.34):
                add_box(bm, 0.07, 0.07, 0.75, (sx, sy, 0.375), mat_idx=2)
    elif shape == 'stool':
        add_cyl(bm, 0.22, 0.22, 0.07, 20, (0, 0, 0.52), mat_idx=0)
        add_cyl(bm, 0.04, 0.04, 0.44, 14, (0, 0, 0.26), mat_idx=2)
        add_cyl(bm, 0.20, 0.22, 0.03, 20, (0, 0, 0.02), mat_idx=1)
    elif shape == 'tap':
        add_box(bm, 0.86, 0.76, 0.76, (0, 0, 0.38), mat_idx=0)
        add_box(bm, 0.72, 0.56, 0.04, (0, -0.02, 0.77), mat_idx=1)
        add_cyl(bm, 0.035, 0.035, 0.28, 14, (0, 0.24, 0.90), mat_idx=2)
        add_cyl(bm, 0.025, 0.025, 0.16, 12, (0, 0.16, 1.03), (math.pi/2, 0, 0), mat_idx=2)
        if is_flagship:
            for sx in (-0.28, 0.28):
                add_cyl(bm, 0.04, 0.02, 0.42, 14, (sx, 0.24, 0.98), mat_idx=1)
    elif shape == 'trolley':
        for sz in (0.18, 0.52, 0.82):
            add_box(bm, 0.82, 0.52, 0.035, (0, 0, sz), mat_idx=0)
        for sx in (-0.38, 0.38):
            for sy in (-0.23, 0.23):
                add_cyl(bm, 0.02, 0.02, 0.86, 10, (sx, sy, 0.45), mat_idx=1)
                add_cyl(bm, 0.045, 0.045, 0.03, 12, (sx, sy, 0.045), (0, math.pi/2, 0), mat_idx=2)
    elif shape == 'cabinet':
        add_box(bm, 0.92, 0.48, 1.55, (0, 0, 0.775), mat_idx=0)
        for sz in (0.45, 0.85, 1.25):
            add_box(bm, 0.84, 0.44, 0.03, (0, -0.04, sz), mat_idx=1)
        add_box(bm, 0.03, 0.03, 0.14, (0.35, -0.26, 0.78), mat_idx=2)
    elif shape == 'table':
        add_box(bm, 1.35, 0.74, 0.05, (0, 0, 0.72), mat_idx=0)
        for sx in (-0.60, 0.60):
            for sy in (-0.30, 0.30):
                add_box(bm, 0.06, 0.06, 0.70, (sx, sy, 0.35), mat_idx=2)
        add_box(bm, 0.42, 0.34, 0.08, (0, 0, 0.78), mat_idx=1)
    elif shape == 'chair':
        add_sphere(bm, 0.42, 16, (0, 0, 0.28), (1.0, 1.0, 0.72), mat_idx=0)
        add_sphere(bm, 0.28, 14, (0, 0.16, 0.46), (1.0, 0.8, 0.85), mat_idx=1)
    elif shape == 'lamp':
        add_cyl(bm, 0.18, 0.16, 0.04, 18, (0, 0, 0.02), mat_idx=2)
        add_cyl(bm, 0.025, 0.025, 1.15, 12, (0, 0, 0.60), mat_idx=2)
        add_sphere(bm, 0.22, 16, (0, 0, 1.25), (1.2, 0.9, 0.9), mat_idx=0)
        add_sphere(bm, 0.12, 12, (0.12, 0, 1.30), (1.0, 0.9, 0.9), mat_idx=1)
    elif shape == 'desklamp':
        add_cyl(bm, 0.14, 0.12, 0.04, 16, (0, 0, 0.02), mat_idx=1)
        add_cyl(bm, 0.02, 0.02, 0.34, 12, (0, 0.03, 0.20), mat_idx=1)
        add_cyl(bm, 0.14, 0.08, 0.12, 16, (0, -0.05, 0.36), (0.3, 0, 0), mat_idx=0)
    elif shape == 'orb':
        add_cyl(bm, 0.16, 0.12, 0.08, 18, (0, 0, 0.04), mat_idx=0)
        add_sphere(bm, 0.18, 18, (0, 0, 0.30), mat_idx=1)
        add_cyl(bm, 0.26, 0.26, 0.02, 24, (0, 0, 0.30), (0.4, 0.3, 0), mat_idx=2)
    elif shape == 'plant':
        add_cyl(bm, 0.16, 0.20, 0.24, 16, (0, 0, 0.12), mat_idx=1)
        for ang in range(0, 360, 60):
            rad = math.radians(ang)
            add_sphere(bm, 0.12, 10, (math.cos(rad)*0.12, math.sin(rad)*0.12, 0.34), (1.2, 0.7, 0.9), mat_idx=0)
        add_sphere(bm, 0.13, 12, (0, 0, 0.42), mat_idx=0)
    elif shape == 'aquarium':
        add_box(bm, 1.35, 0.56, 0.65, (0, 0, 0.325), mat_idx=2)
        add_box(bm, 1.30, 0.50, 0.55, (0, 0, 0.925), mat_idx=0)
        add_sphere(bm, 0.08, 10, (-0.30, 0, 0.85), (1.4, 0.7, 0.9), mat_idx=1)
        add_sphere(bm, 0.06, 10, (0.28, 0, 0.98), (1.4, 0.7, 0.9), mat_idx=1)
    elif shape == 'stage':
        add_cyl(bm, 0.82, 0.78, 0.14, 24, (0, 0, 0.07), mat_idx=0)
        add_cyl(bm, 0.64, 0.60, 0.12, 24, (0, 0, 0.20), mat_idx=1)
        add_cyl(bm, 0.44, 0.42, 0.10, 24, (0, 0, 0.31), mat_idx=2)
    elif shape in ('wall_board', 'wall_poster', 'wall_art', 'wall_tv', 'wall_gold', 'wall_frame'):
        w, h = (1.65, 0.88) if is_flagship else (1.05, 0.74)
        add_box(bm, w, 0.06, h, (0, 0, h*0.5 + 0.1), mat_idx=0)
        add_box(bm, w*0.88, 0.03, h*0.82, (0, -0.03, h*0.5 + 0.1), mat_idx=1)
        add_box(bm, w*0.55, 0.04, h*0.25, (0, -0.045, h*0.5 + 0.1), mat_idx=2)
    elif shape == 'wall_clock':
        add_cyl(bm, 0.34, 0.34, 0.08, 24, (0, 0, 0.45), (math.pi/2, 0, 0), mat_idx=0)
        add_cyl(bm, 0.28, 0.28, 0.03, 24, (0, -0.035, 0.45), (math.pi/2, 0, 0), mat_idx=2)
        add_box(bm, 0.03, 0.03, 0.18, (0, -0.055, 0.52), mat_idx=1)
    elif shape in ('wall_neon', 'wall_sconce'):
        add_box(bm, 0.72, 0.06, 0.62, (0, 0, 0.42), mat_idx=0)
        add_cyl(bm, 0.18, 0.18, 0.04, 18, (0, -0.04, 0.42), (math.pi/2, 0, 0), mat_idx=1)
        add_sphere(bm, 0.10, 12, (0, -0.06, 0.42), mat_idx=2)
    elif shape in ('wall_banner', 'wall_shelf'):
        add_box(bm, 0.85, 0.12, 0.72, (0, 0, 0.46), mat_idx=0)
        add_box(bm, 0.68, 0.14, 0.06, (0, -0.02, 0.44), mat_idx=1)
        add_cyl(bm, 0.05, 0.05, 0.22, 12, (-0.16, -0.04, 0.56), mat_idx=2)
        add_cyl(bm, 0.05, 0.05, 0.22, 12, (0.16, -0.04, 0.56), mat_idx=2)
    elif shape in ('microscope', 'laser_inst'):
        add_box(bm, 0.28, 0.32, 0.05, (0, 0, 0.025), mat_idx=1)
        add_box(bm, 0.08, 0.10, 0.36, (0, 0.08, 0.20), mat_idx=0)
        add_cyl(bm, 0.045, 0.045, 0.22, 14, (0, -0.04, 0.32), (0.35, 0, 0), mat_idx=2)
    elif shape in ('box_inst', 'centrifuge', 'balance', 'plasma_inst'):
        add_box(bm, 0.38, 0.34, 0.24, (0, 0, 0.12), mat_idx=0)
        add_cyl(bm, 0.12, 0.14, 0.10, 16, (0, 0, 0.28), mat_idx=1)
        if is_flagship:
            add_sphere(bm, 0.14, 16, (0, 0, 0.42), mat_idx=1)
            add_cyl(bm, 0.22, 0.22, 0.02, 20, (0, 0, 0.42), (0.4, 0.2, 0), mat_idx=2)
    elif shape in ('glass_tall', 'glass_set'):
        add_cyl(bm, 0.14, 0.14, 0.04, 16, (0, 0, 0.02), mat_idx=2)
        add_cyl(bm, 0.07, 0.04, 0.38, 16, (0, 0, 0.22), mat_idx=0)
        add_sphere(bm, 0.11, 14, (0, 0, 0.26), mat_idx=1)
    elif shape in ('glasses', 'visor'):
        for sx in (-0.11, 0.11):
            add_box(bm, 0.16, 0.03, 0.10, (sx, 0, 0.12), mat_idx=1)
        add_box(bm, 0.38, 0.025, 0.025, (0, 0, 0.14), mat_idx=0)
    elif shape in ('badge', 'bowtie'):
        add_box(bm, 0.24, 0.04, 0.16, (0, 0, 0.14), mat_idx=0)
        add_sphere(bm, 0.05, 12, (0, -0.02, 0.14), mat_idx=1)
    else:  # hat, headphones, crown, halo
        add_cyl(bm, 0.20, 0.18, 0.08, 20, (0, 0, 0.12), mat_idx=0)
        for sx in (-0.14, 0, 0.14):
            add_cyl(bm, 0.04, 0.01, 0.14, 10, (sx, 0, 0.22), mat_idx=1)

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
    scene.cycles.samples = 12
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
        print(f'[{idx}/{len(ITEMS)}] Built {item_id}')
    print('All 67 v36 Shop items built!')


if __name__ == '__main__':
    main()
