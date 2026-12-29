import { readFileSync, writeFileSync, unlinkSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const catalogPath = join(process.cwd(), 'config', 'catalog.json');
const existing = JSON.parse(readFileSync(catalogPath, 'utf8'));
const list = Array.isArray(existing) ? existing : existing.items;

const normalizeWearSlot = (slot) => {
  const s = String(slot || '').trim();
  if (s === 'Head' || s === 'Face' || s === 'Body' || s === 'Back') return s;
  const low = s.toLowerCase();
  if (low === 'hat' || low === 'headwear') return 'Head';
  if (low === 'glasses' || low === 'goggles' || low === 'eyewear') return 'Face';
  if (low === 'pin' || low === 'coat' || low === 'outfit') return 'Body';
  if (low === 'aura' || low === 'wings' || low === 'back' || low === 'bag') return 'Back';
  return 'Head';
};

// Obsolete v39 lookalike IDs to purge from catalog.json & assets
const OBSOLETE_V39_IDS = new Set([
  'bench_walnut_studio', 'bench_nordic_birch', 'bench_sage_botanical', 'bench_cobalt_tech',
  'bench_terracotta_prep', 'bench_ivory_ceramic', 'bench_bamboo_zen', 'bench_rosewood_mini',
  'stool_walnut_round', 'stool_pastel_peach', 'stool_cloud_boucle', 'stool_cobalt_draft',
  'stool_forest_saddle', 'stool_brass_atelier', 'stool_lavender_puff', 'stool_terracotta_kiln',
  'tap_emerald_basin', 'tap_slate_waterfall', 'tap_rose_gold_spout',
  'furn_cabinet_oak_wide', 'furn_shelf_walnut_tall', 'furn_shelf_nordic_open',
  'furn_cabinet_mini_chest', 'furn_shelf_corner_oak', 'furn_table_round_bistro',
  'furn_table_marble_tea', 'furn_table_console_wide', 'furn_chair_boucle_arm',
  'furn_chair_nordic_wood', 'furn_pedestal_fluted', 'furn_pedestal_walnut',
  'furn_decor_ceramic_vase', 'furn_decor_terracotta_urn', 'furn_decor_porcelain_jar',
  'furn_decor_crystal_cluster', 'furn_decor_amber_prism', 'furn_decor_wooden_clock',
  'furn_decor_tea_set', 'furn_decor_book_stack',
  'furn_lamp_pleated_table', 'furn_lamp_brass_arc', 'furn_lamp_paper_lantern',
  'furn_lamp_stained_glass', 'furn_lamp_crystal_dome',
  'furn_plant_olive_tree', 'furn_plant_lavender_pot', 'furn_plant_bamboo_planter',
  'wall_botanical_triptych', 'wall_arch_brass_mirror', 'wall_round_oak_mirror',
  'wall_sunburst_clock', 'wall_pastel_pendulum', 'wall_floating_oak_ledge',
  'wall_brass_display_ledge', 'wall_macrame_tapestry', 'wall_emerald_tapestry',
  'wall_pearl_sconce', 'wall_lantern_sconce', 'wall_neon_crystal_sign',
  'wall_neon_coffee_sign', 'wall_floral_wreath', 'wall_gold_leaf_frame',
  'wall_ocean_canvas', 'wall_sunset_canvas', 'wall_gallery_grid_4',
  'wall_cork_moodboard', 'wall_herb_drying_rack', 'wall_stained_window_art',
  'wall_book_nook_shelf', 'wall_ribbon_award_board',
  'wear_pearl_hairband', 'wear_velvet_ribbon_bow', 'wear_straw_boater_hat',
  'wear_academy_cap', 'wear_crystal_hairpin', 'wear_rose_gold_frames',
  'wear_tortoise_glasses', 'wear_emerald_goggles', 'wear_amber_sunglasses',
  'wear_starlight_visor', 'wear_emerald_pendant', 'wear_ruby_heart_brooch',
  'wear_pearl_collar_pin', 'wear_silk_neckerchief', 'wear_velvet_ribbon_tie',
  'wear_plush_satchel', 'wear_canvas_tote_pack', 'wear_star_ribbon_cape'
]);

const filtered = list.filter((it) => !OBSOLETE_V39_IDS.has(it.item_id));
for (const it of filtered) {
  if (it.kind === 'wear') {
    it.slot = normalizeWearSlot(it.slot);
  }
}

// Clean up obsolete GLB & thumbnail files
let removedFiles = 0;
for (const oid of OBSOLETE_V39_IDS) {
  const glb = join(process.cwd(), 'assets', 'models', `${oid}.glb`);
  const thm = join(process.cwd(), 'assets', 'thumbnails', `${oid}_${oid}_1.png`);
  if (existsSync(glb)) { unlinkSync(glb); removedFiles++; }
  if (existsSync(thm)) { unlinkSync(thm); removedFiles++; }
}

const byId = new Map(filtered.map((i) => [i.item_id, i]));

const NEW_ITEMS = [
  // ── 1. Benches, Stools & Functional Sinks (18: 15 regular + 3 Flagships) ──
  { item_id: 'bench_periodic_table', name: 'Periodic Table Inlay Bench', kind: 'furniture', min_level: 4, price: 110, footprint: [2, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_hk_cha_chaan_teng', name: 'HK Cha Chaan Teng Booth Table', kind: 'furniture', min_level: 6, price: 130, footprint: [2, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_cyber_holo_desk', name: 'Cyber Neon Holo Lab Desk', kind: 'furniture', min_level: 12, price: 185, footprint: [2, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_bamboo_tea_prep', name: 'Bamboo Zen Tea Prep Bench', kind: 'furniture', min_level: 3, price: 75, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_industrial_steamer', name: 'Steampunk Copper Pipe Bench', kind: 'furniture', min_level: 9, price: 120, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_diamond_atelier', name: 'Diamond Inlay Atelier Bench', kind: 'furniture', min_level: 38, price: 2200, footprint: [2, 1], heightTier: 'L', flagship: true },
  { item_id: 'stool_hk_plastic_red', name: 'HK Cha Chaan Teng Plastic Stool', kind: 'furniture', min_level: 1, price: 28, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_milk_crate_retro', name: 'Retro Milk Crate Cushion Stool', kind: 'furniture', min_level: 3, price: 42, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_beanbag_lounge', name: 'Velvet Beanbag Lounge Pouf', kind: 'furniture', min_level: 5, price: 58, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_gaming_racing', name: 'Pro Racing Gaming Chair', kind: 'furniture', min_level: 10, price: 95, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_drum_throne', name: 'Chrome Band Drum Throne', kind: 'furniture', min_level: 7, price: 72, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_emerald_crown', name: 'Emerald Jewel Crown Throne', kind: 'furniture', min_level: 28, price: 1400, footprint: [1, 1], heightTier: 'L', flagship: true },
  { item_id: 'tap_porcelain_farm', name: 'Porcelain Farmhouse Wash Sink', kind: 'furniture', min_level: 5, price: 95, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'tap_retro_diner_chrome', name: '1950s Mint Diner Chrome Sink', kind: 'furniture', min_level: 8, price: 125, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'tap_bamboo_zen_fountain', name: 'Zen Bamboo Stone Basin', kind: 'furniture', min_level: 12, price: 160, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'tap_industrial_drum_wash', name: 'Steel Drum Copper Pipe Sink', kind: 'furniture', min_level: 16, price: 195, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'tap_obsidian_dual', name: 'Obsidian Twin-Jet Sensor Sink', kind: 'furniture', min_level: 24, price: 280, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'tap_sapphire_cascade', name: 'Sapphire Cascade Jewel Fountain', kind: 'furniture', min_level: 44, price: 2900, footprint: [1, 1], heightTier: 'M', flagship: true },

  // ── 2. Furniture, Arcade/Toy, HK Nostalgia, Creative Chem & Decor (28: 25 regular + 3 Flagships) ──
  { item_id: 'furn_soda_vending_machine', name: 'Retro Soda Vending Machine', kind: 'furniture', min_level: 8, price: 145, footprint: [1, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_arcade_basketball', name: 'Arcade Basketball Hoop Machine', kind: 'furniture', min_level: 14, price: 210, footprint: [1, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_claw_machine', name: 'Pastel Plushie Claw Machine', kind: 'furniture', min_level: 16, price: 230, footprint: [1, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_vinyl_turntable', name: 'Walnut Vinyl Turntable Console', kind: 'furniture', min_level: 7, price: 115, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_cinema_projector', name: 'Vintage Dual-Reel Cinema Projector', kind: 'furniture', min_level: 10, price: 140, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_gachapon_machine', name: 'Twin-Dome Gachapon Dispenser', kind: 'furniture', min_level: 6, price: 98, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_espresso_station', name: 'Italian Espresso Bar Station', kind: 'furniture', min_level: 9, price: 130, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_mini_fridge_retro', name: 'Pastel Mint Retro Mini Fridge', kind: 'furniture', min_level: 5, price: 92, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_carrom_board_table', name: 'HK Carrom Board Table', kind: 'furniture', min_level: 4, price: 84, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_magazine_rack', name: 'Tiered Wood & Brass Magazine Rack', kind: 'furniture', min_level: 2, price: 46, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_mic_stand_stage', name: 'Retro Chrome Stage Mic Stand', kind: 'furniture', min_level: 6, price: 78, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_guitar_amp_stand', name: 'Electric Guitar & Tweed Amp Set', kind: 'furniture', min_level: 11, price: 135, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_hk_red_a_lamp', name: 'HK Classic Red-A Floor Lamp', kind: 'furniture', min_level: 3, price: 62, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_hk_postbox_vintage', name: 'HK Vintage Pillar Postbox', kind: 'furniture', min_level: 13, price: 155, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_lucky_cat_maneki', name: 'Golden Maneki-Neko Lucky Cat', kind: 'furniture', min_level: 2, price: 48, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_skateboard_rack', name: 'Triple Street Skateboard Rack', kind: 'furniture', min_level: 5, price: 74, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_dna_helix_lamp', name: 'Glowing DNA Double-Helix Lamp', kind: 'furniture', min_level: 12, price: 150, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_test_tube_vase', name: 'Test-Tube Floral Trio Vase', kind: 'furniture', min_level: 1, price: 32, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_flask_aquarium', name: 'Boiling-Flask Goldfish Aquarium', kind: 'furniture', min_level: 8, price: 118, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_beaker_pour_over', name: 'Beaker Chem Pour-Over Coffee', kind: 'furniture', min_level: 4, price: 58, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_cabinet_mint_curio', name: 'Mint Glass Curio Cabinet', kind: 'furniture', min_level: 7, price: 145, footprint: [2, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_vitrine_glass_wide', name: 'Wide Museum Glass Vitrine', kind: 'furniture', min_level: 14, price: 195, footprint: [2, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_chair_velvet_emerald', name: 'Emerald Velvet Reading Chair', kind: 'furniture', min_level: 9, price: 105, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_decor_globe_vintage', name: 'Emerald Vintage Desk Globe', kind: 'furniture', min_level: 7, price: 54, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_plant_camellia_bonsai', name: 'Crimson Camellia Bonsai', kind: 'furniture', min_level: 10, price: 76, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_diamond_geode_pedestal', name: 'Diamond Geode Crown Pedestal', kind: 'furniture', min_level: 40, price: 2400, footprint: [1, 1], heightTier: 'M', flagship: true },
  { item_id: 'furn_ruby_chandelier_lamp', name: 'Ruby Jewel Chandelier Lamp', kind: 'furniture', min_level: 32, price: 1650, footprint: [1, 1], heightTier: 'M', flagship: true },
  { item_id: 'furn_emerald_gem_vitrine', name: 'Emerald Gemstone Grand Vitrine', kind: 'furniture', min_level: 46, price: 3100, footprint: [2, 1], heightTier: 'H', flagship: true },

  // ── 3. Wall Items (15: 12 regular + 3 Flagships) ──
  { item_id: 'wall_neon_chem_sign', name: 'HK Neon Benzene & Flask Sign', kind: 'furniture', min_level: 8, price: 115, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_projector_screen', name: 'Pull-Down Cinema Screen', kind: 'furniture', min_level: 7, price: 92, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_vintage_blackboard', name: 'Classic School Chalkboard', kind: 'furniture', min_level: 3, price: 54, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_dartboard_cabinet', name: 'Tournament Bristle Dartboard', kind: 'furniture', min_level: 6, price: 78, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_vinyl_record_gallery', name: 'Triple Vinyl Record Wall Art', kind: 'furniture', min_level: 5, price: 68, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_electric_guitar_mount', name: 'Teal Electric Guitar Wall Mount', kind: 'furniture', min_level: 10, price: 125, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_molecular_chandelier', name: 'Benzene Molecule Bulb Sconce', kind: 'furniture', min_level: 9, price: 108, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_cuckoo_clock_house', name: 'Alpine Chalet Cuckoo Clock', kind: 'furniture', min_level: 11, price: 132, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_hk_street_sign', name: 'HK Classic Street Name Plaque', kind: 'furniture', min_level: 4, price: 58, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_hanging_ivy_planter', name: 'Brass Ring Hanging Ivy Terrarium', kind: 'furniture', min_level: 4, price: 62, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_pegboard_pastel', name: 'Pastel Sky Wall Pegboard', kind: 'furniture', min_level: 2, price: 34, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_hanging_herb_rack', name: 'Hanging Herb & Flask Rack', kind: 'furniture', min_level: 7, price: 66, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_diamond_lattice_art', name: 'Diamond Lattice Jewel Wall Art', kind: 'furniture', min_level: 36, price: 1950, footprint: [2, 1], heightTier: 'M', flagship: true },
  { item_id: 'wall_sapphire_chrono_clock', name: 'Sapphire Jeweled Chrono Clock', kind: 'furniture', min_level: 26, price: 1250, footprint: [1, 1], heightTier: 'M', flagship: true },
  { item_id: 'wall_gold_gem_display_frame', name: '24K Gold & Emerald Gem Frame', kind: 'furniture', min_level: 45, price: 3050, footprint: [2, 1], heightTier: 'M', flagship: true },

  // ── 4. Wear / Accessories (11: 8 regular + 3 Flagships) ──
  { item_id: 'wear_space_helmet', name: 'Astronaut Gold-Visor Helmet', kind: 'wear', slot: 'Head', min_level: 12, price: 135, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_chef_toque', name: 'Master Chef Pleated Toque', kind: 'wear', slot: 'Head', min_level: 4, price: 52, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_cat_ear_headphones', name: 'Neon Cat-Ear Headphones', kind: 'wear', slot: 'Head', min_level: 6, price: 78, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_vr_headset', name: 'Holo Cyber VR Headset', kind: 'wear', slot: 'Face', min_level: 10, price: 118, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_graduation_cap', name: 'Scholar Graduation Cap', kind: 'wear', slot: 'Head', min_level: 8, price: 88, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_star_sunglasses', name: 'Pop-Star Gold Sunglasses', kind: 'wear', slot: 'Face', min_level: 3, price: 44, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_alchemist_cape', name: 'Royal Alchemist Cloak', kind: 'wear', slot: 'Back', min_level: 9, price: 105, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_jetpack_mini', name: 'Rocket Lab Mini Jetpack', kind: 'wear', slot: 'Back', min_level: 14, price: 155, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_diamond_tiara', name: 'Royal Diamond Tiara', kind: 'wear', slot: 'Head', min_level: 42, price: 2400, footprint: [1, 1], heightTier: 'L', flagship: true },
  { item_id: 'wear_sapphire_monocle', name: 'Sapphire Jeweled Monocle', kind: 'wear', slot: 'Face', min_level: 30, price: 1500, footprint: [1, 1], heightTier: 'L', flagship: true },
  { item_id: 'wear_diamond_starlight_wings', name: 'Diamond Starlight Wings', kind: 'wear', slot: 'Back', min_level: 49, price: 3300, footprint: [1, 1], heightTier: 'L', flagship: true }
];

const PALETTES = [
  ['Signature Edition', null],
  ['Rose Quartz Edition', { mat_primary: { color: '#BE123C' } }],
  ['Sapphire Edition', { mat_primary: { color: '#1D4ED8' } }],
  ['Emerald Edition', { mat_primary: { color: '#047857' } }]
];

for (const it of NEW_ITEMS) byId.delete(it.item_id);
for (const item of NEW_ITEMS) {
  const entry = {
    item_id: item.item_id,
    name: item.name,
    kind: item.kind,
    slot: item.slot || null,
    min_level: item.min_level,
    price: item.price,
    is_free: false,
    flagship: item.flagship,
    footprint: item.footprint,
    heightTier: item.heightTier,
    glbUrl: `/assets/models/${item.item_id}.glb`,
    variants: PALETTES.map(([vName, overrides], idx) => ({
      variant_id: `${item.item_id}_${idx + 1}`,
      name: idx === 0 && !item.flagship ? 'Standard Finish' : vName,
      thumbUrl: `/assets/thumbnails/${item.item_id}_${item.item_id}_1.png`,
      variantMaterialOverrides: overrides || {}
    }))
  };
  byId.set(item.item_id, entry);
}

const out = Array.from(byId.values());
writeFileSync(catalogPath, JSON.stringify(out, null, 2));
console.log(`Synced catalog.json: total ${out.length} items (${NEW_ITEMS.length} v40 bespoke items, ${out.filter((x) => x.flagship).length} flagships), purged ${removedFiles} obsolete asset files.`);
