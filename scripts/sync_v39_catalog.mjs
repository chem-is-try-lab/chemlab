import { readFileSync, writeFileSync } from 'node:fs';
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

for (const it of list) {
  if (it.kind === 'wear') {
    it.slot = normalizeWearSlot(it.slot);
  }
}

const byId = new Map(list.map((i) => [i.item_id, i]));

const NEW_ITEMS = [
  // ── 1. Bench, Stool & Functional Sinks (24: 21 regular + 3 Gem/Diamond Flagships) ──
  { item_id: 'bench_walnut_studio', name: 'Walnut Studio Double Bench', kind: 'furniture', min_level: 3, price: 90, footprint: [2, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_nordic_birch', name: 'Nordic Birch Double Bench', kind: 'furniture', min_level: 5, price: 110, footprint: [2, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_sage_botanical', name: 'Sage Botanical Double Bench', kind: 'furniture', min_level: 8, price: 135, footprint: [2, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_cobalt_tech', name: 'Cobalt Tech Double Bench', kind: 'furniture', min_level: 12, price: 165, footprint: [2, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_terracotta_prep', name: 'Terracotta Prep Island', kind: 'furniture', min_level: 2, price: 55, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_ivory_ceramic', name: 'Ivory Ceramic Worktable', kind: 'furniture', min_level: 6, price: 75, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_bamboo_zen', name: 'Bamboo Zen Prep Bench', kind: 'furniture', min_level: 10, price: 95, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_rosewood_mini', name: 'Rosewood Atelier Mini Bench', kind: 'furniture', min_level: 14, price: 120, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_walnut_round', name: 'Walnut Round Studio Stool', kind: 'furniture', min_level: 1, price: 32, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_pastel_peach', name: 'Pastel Peach Lounge Stool', kind: 'furniture', min_level: 2, price: 38, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_cloud_boucle', name: 'Cloud Bouclé Cushion Stool', kind: 'furniture', min_level: 4, price: 48, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_cobalt_draft', name: 'Cobalt Drafting Stool', kind: 'furniture', min_level: 7, price: 62, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_forest_saddle', name: 'Forest Saddle Stool', kind: 'furniture', min_level: 9, price: 72, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_brass_atelier', name: 'Brass Atelier Swivel Stool', kind: 'furniture', min_level: 11, price: 85, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_lavender_puff', name: 'Lavender Velvet Puff Stool', kind: 'furniture', min_level: 13, price: 92, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_terracotta_kiln', name: 'Terracotta Kiln Bar Stool', kind: 'furniture', min_level: 15, price: 105, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'tap_porcelain_farm', name: 'Porcelain Farmhouse Wash Sink', kind: 'furniture', min_level: 5, price: 95, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'tap_emerald_basin', name: 'Emerald Glazed Lab Sink', kind: 'furniture', min_level: 10, price: 135, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'tap_slate_waterfall', name: 'Slate Waterfall Sensor Sink', kind: 'furniture', min_level: 16, price: 185, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'tap_rose_gold_spout', name: 'Rose-Gold Designer Wash Sink', kind: 'furniture', min_level: 22, price: 240, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'tap_obsidian_dual', name: 'Obsidian Twin-Jet Sink', kind: 'furniture', min_level: 30, price: 320, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'bench_diamond_atelier', name: 'Diamond Inlay Atelier Bench', kind: 'furniture', min_level: 38, price: 2200, footprint: [2, 1], heightTier: 'L', flagship: true },
  { item_id: 'stool_emerald_crown', name: 'Emerald Jewel Crown Stool', kind: 'furniture', min_level: 28, price: 1400, footprint: [1, 1], heightTier: 'L', flagship: true },
  { item_id: 'tap_sapphire_cascade', name: 'Sapphire Cascade Jewel Sink', kind: 'furniture', min_level: 44, price: 2900, footprint: [1, 1], heightTier: 'M', flagship: true },

  // ── 2. Furniture, Cabinets, Lamps, Plants & Home Decor (36: 33 regular + 3 Gem/Diamond Flagships) ──
  { item_id: 'furn_cabinet_oak_wide', name: 'Oak 2-Tier Display Cabinet', kind: 'furniture', min_level: 3, price: 115, footprint: [2, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_cabinet_mint_curio', name: 'Mint Glass Curio Cabinet', kind: 'furniture', min_level: 7, price: 145, footprint: [2, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_shelf_walnut_tall', name: 'Walnut Wide Open Bookcase', kind: 'furniture', min_level: 5, price: 125, footprint: [2, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_shelf_nordic_open', name: 'Nordic Wide Gallery Shelf', kind: 'furniture', min_level: 9, price: 155, footprint: [2, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_vitrine_glass_wide', name: 'Wide Museum Glass Vitrine', kind: 'furniture', min_level: 14, price: 195, footprint: [2, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_cabinet_mini_chest', name: 'Brass-Trim Mini Hutch', kind: 'furniture', min_level: 4, price: 85, footprint: [1, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_shelf_corner_oak', name: 'Oak Compact 3-Tier Shelf', kind: 'furniture', min_level: 2, price: 70, footprint: [1, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_table_round_bistro', name: 'Round Bistro Cafe Table', kind: 'furniture', min_level: 2, price: 52, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_table_marble_tea', name: 'White Marble Tea Table', kind: 'furniture', min_level: 8, price: 95, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_table_console_wide', name: 'Warm Oak Wide Console Table', kind: 'furniture', min_level: 6, price: 110, footprint: [2, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_chair_boucle_arm', name: 'Cream Bouclé Lounge Armchair', kind: 'furniture', min_level: 3, price: 68, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_chair_velvet_emerald', name: 'Emerald Velvet Reading Chair', kind: 'furniture', min_level: 9, price: 105, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_chair_nordic_wood', name: 'Nordic Timber Study Chair', kind: 'furniture', min_level: 1, price: 42, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_pedestal_fluted', name: 'Fluted Gallery Display Pedestal', kind: 'furniture', min_level: 5, price: 60, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_pedestal_walnut', name: 'Walnut Gold-Trim Pedestal', kind: 'furniture', min_level: 10, price: 88, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_decor_ceramic_vase', name: 'Azure Glazed Ceramic Vase', kind: 'furniture', min_level: 1, price: 24, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_decor_terracotta_urn', name: 'Terracotta Botanical Urn', kind: 'furniture', min_level: 2, price: 28, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_decor_porcelain_jar', name: 'Blue & White Porcelain Jar', kind: 'furniture', min_level: 6, price: 48, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_decor_crystal_cluster', name: 'Aquamarine Crystal Cluster', kind: 'furniture', min_level: 11, price: 78, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_decor_amber_prism', name: 'Golden Amber Quartz Prism', kind: 'furniture', min_level: 13, price: 92, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_decor_wooden_clock', name: 'Mantel Walnut Desk Clock', kind: 'furniture', min_level: 4, price: 36, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_decor_tea_set', name: 'Matcha Ceramic Tea Set', kind: 'furniture', min_level: 3, price: 32, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_decor_book_stack', name: 'Hardcover Chemistry Book Stack', kind: 'furniture', min_level: 1, price: 18, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_decor_globe_vintage', name: 'Emerald Vintage Desk Globe', kind: 'furniture', min_level: 7, price: 54, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_lamp_pleated_table', name: 'Warm Pleated Table Lamp', kind: 'furniture', min_level: 2, price: 35, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_lamp_brass_arc', name: 'Brushed Brass Arc Floor Lamp', kind: 'furniture', min_level: 8, price: 82, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_lamp_paper_lantern', name: 'Rice-Paper Standing Lantern', kind: 'furniture', min_level: 4, price: 46, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_lamp_stained_glass', name: 'Rose & Azure Tiffany Lamp', kind: 'furniture', min_level: 12, price: 110, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_lamp_crystal_dome', name: 'Crystal Dome Ambient Lamp', kind: 'furniture', min_level: 15, price: 130, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_plant_olive_tree', name: 'Potted Mediterranean Olive Tree', kind: 'furniture', min_level: 5, price: 62, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_plant_lavender_pot', name: 'French Lavender Ceramic Pot', kind: 'furniture', min_level: 2, price: 28, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_plant_bamboo_planter', name: 'Lucky Bamboo Slate Planter', kind: 'furniture', min_level: 3, price: 34, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_plant_camellia_bonsai', name: 'Crimson Camellia Bonsai', kind: 'furniture', min_level: 10, price: 76, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_diamond_geode_pedestal', name: 'Diamond Geode Crown Pedestal', kind: 'furniture', min_level: 40, price: 2400, footprint: [1, 1], heightTier: 'M', flagship: true },
  { item_id: 'furn_ruby_chandelier_lamp', name: 'Ruby Jewel Chandelier Lamp', kind: 'furniture', min_level: 32, price: 1650, footprint: [1, 1], heightTier: 'M', flagship: true },
  { item_id: 'furn_emerald_gem_vitrine', name: 'Emerald Gemstone Grand Vitrine', kind: 'furniture', min_level: 46, price: 3100, footprint: [2, 1], heightTier: 'H', flagship: true },

  // ── 3. Wall Items (27: 24 regular + 3 Gem/Diamond Flagships) ──
  { item_id: 'wall_botanical_triptych', name: 'Botanical Leaf Framed Art', kind: 'furniture', min_level: 2, price: 28, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_arch_brass_mirror', name: 'Arched Brass Wall Mirror', kind: 'furniture', min_level: 5, price: 54, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_round_oak_mirror', name: 'Round Oak Vanity Mirror', kind: 'furniture', min_level: 3, price: 40, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_sunburst_clock', name: 'Golden Sunburst Wall Clock', kind: 'furniture', min_level: 8, price: 72, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_pastel_pendulum', name: 'Mint Pendulum Wall Clock', kind: 'furniture', min_level: 6, price: 58, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_floating_oak_ledge', name: 'Floating Oak Display Ledge', kind: 'furniture', min_level: 4, price: 44, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_brass_display_ledge', name: 'Brass Glassware Wall Ledge', kind: 'furniture', min_level: 9, price: 68, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_macrame_tapestry', name: 'Woven Cream Wall Tapestry', kind: 'furniture', min_level: 3, price: 36, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_emerald_tapestry', name: 'Emerald Woven Banner', kind: 'furniture', min_level: 7, price: 64, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_pearl_sconce', name: 'Pearl Globe Wall Sconce', kind: 'furniture', min_level: 5, price: 52, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_lantern_sconce', name: 'Warm Iron Lantern Sconce', kind: 'furniture', min_level: 6, price: 56, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_neon_crystal_sign', name: 'Neon Crystal Silhouette Sign', kind: 'furniture', min_level: 11, price: 95, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_neon_coffee_sign', name: 'Neon Lab Break Sign', kind: 'furniture', min_level: 12, price: 98, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_floral_wreath', name: 'Botanical Blossom Wall Wreath', kind: 'furniture', min_level: 4, price: 38, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_gold_leaf_frame', name: 'Gold-Leaf Botanical Frame', kind: 'furniture', min_level: 10, price: 82, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_ocean_canvas', name: 'Azure Horizon Oil Canvas', kind: 'furniture', min_level: 4, price: 42, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_sunset_canvas', name: 'Amber Sunset Studio Canvas', kind: 'furniture', min_level: 5, price: 45, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_gallery_grid_4', name: 'Quad Photo Gallery Frame', kind: 'furniture', min_level: 8, price: 70, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_pegboard_pastel', name: 'Pastel Sky Wall Pegboard', kind: 'furniture', min_level: 2, price: 30, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_cork_moodboard', name: 'Warm Cork Inspiration Board', kind: 'furniture', min_level: 1, price: 22, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_herb_drying_rack', name: 'Hanging Herb & Flask Rack', kind: 'furniture', min_level: 7, price: 58, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_stained_window_art', name: 'Stained-Glass Prism Wall Art', kind: 'furniture', min_level: 13, price: 115, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_book_nook_shelf', name: 'Hanging Book Nook Shelf', kind: 'furniture', min_level: 6, price: 54, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_ribbon_award_board', name: 'Emerald Honor Ribbon Board', kind: 'furniture', min_level: 9, price: 74, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_diamond_lattice_art', name: 'Diamond Lattice Jewel Wall Art', kind: 'furniture', min_level: 36, price: 1950, footprint: [2, 1], heightTier: 'M', flagship: true },
  { item_id: 'wall_sapphire_chrono_clock', name: 'Sapphire Jeweled Chrono Clock', kind: 'furniture', min_level: 26, price: 1250, footprint: [1, 1], heightTier: 'M', flagship: true },
  { item_id: 'wall_gold_gem_display_frame', name: '24K Gold & Emerald Gem Frame', kind: 'furniture', min_level: 45, price: 3050, footprint: [2, 1], heightTier: 'M', flagship: true },

  // ── 4. Accessories / Wear (21: 18 regular + 3 Gem/Diamond Flagships) ──
  { item_id: 'wear_pearl_hairband', name: 'Pearl Blossom Hairband', kind: 'wear', slot: 'Head', min_level: 1, price: 24, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_velvet_ribbon_bow', name: 'Crimson Velvet Hair Bow', kind: 'wear', slot: 'Head', min_level: 3, price: 34, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_straw_boater_hat', name: 'Sunny Straw Boater Hat', kind: 'wear', slot: 'Head', min_level: 5, price: 48, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_academy_cap', name: 'Royal Academy Crest Cap', kind: 'wear', slot: 'Head', min_level: 4, price: 42, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_crystal_hairpin', name: 'Crystal Star Hairpin', kind: 'wear', slot: 'Head', min_level: 7, price: 56, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_rose_gold_frames', name: 'Rose-Gold Round Glasses', kind: 'wear', slot: 'Face', min_level: 2, price: 30, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_tortoise_glasses', name: 'Tortoiseshell Scholar Glasses', kind: 'wear', slot: 'Face', min_level: 4, price: 44, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_emerald_goggles', name: 'Emerald Safety Goggles', kind: 'wear', slot: 'Face', min_level: 3, price: 36, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_amber_sunglasses', name: 'Amber Sun-Tint Glasses', kind: 'wear', slot: 'Face', min_level: 6, price: 52, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_starlight_visor', name: 'Starlight Prism Goggles', kind: 'wear', slot: 'Face', min_level: 10, price: 85, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_emerald_pendant', name: 'Emerald Drop Necklace', kind: 'wear', slot: 'Body', min_level: 8, price: 68, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_ruby_heart_brooch', name: 'Ruby Heart Lapel Brooch', kind: 'wear', slot: 'Body', min_level: 9, price: 74, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_pearl_collar_pin', name: 'Pearl Collar Crest Pin', kind: 'wear', slot: 'Body', min_level: 2, price: 28, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_silk_neckerchief', name: 'Azure Silk Neckerchief', kind: 'wear', slot: 'Body', min_level: 4, price: 40, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_velvet_ribbon_tie', name: 'Violet Velvet Ribbon Tie', kind: 'wear', slot: 'Body', min_level: 5, price: 46, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_plush_satchel', name: 'Warm Leather Lab Satchel', kind: 'wear', slot: 'Back', min_level: 3, price: 45, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_canvas_tote_pack', name: 'Emerald Canvas Backpack', kind: 'wear', slot: 'Back', min_level: 6, price: 62, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_star_ribbon_cape', name: 'Starlight Scholar Cape', kind: 'wear', slot: 'Back', min_level: 12, price: 110, footprint: [1, 1], heightTier: 'L', flagship: false },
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
console.log(`Synced catalog.json: total ${out.length} items (${NEW_ITEMS.length} v39 items, ${out.filter((x) => x.flagship).length} flagships)`);
