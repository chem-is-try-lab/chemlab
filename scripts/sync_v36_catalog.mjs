import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const catalogPath = join(process.cwd(), 'config', 'catalog.json');
const existing = JSON.parse(readFileSync(catalogPath, 'utf8'));
const list = Array.isArray(existing) ? existing : existing.items;
const byId = new Map(list.map((i) => [i.item_id, i]));

const NEW_ITEMS = [
  // 1. Bench / Stool / Tap (11: 8 regular + 3 flagships)
  { item_id: 'bench_oak_double', name: 'Nordic Oak Double Bench', kind: 'furniture', min_level: 2, price: 85, footprint: [2, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_steel_island', name: 'Industrial Steel Prep Island', kind: 'furniture', min_level: 4, price: 65, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_macaron_mint', name: 'Pastel Mint Macaron Stool', kind: 'furniture', min_level: 1, price: 35, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_ergo_tall', name: 'Ergonomic Lab High Stool', kind: 'furniture', min_level: 6, price: 70, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_velvet_bar', name: 'Crimson Velvet Bar Stool', kind: 'furniture', min_level: 12, price: 95, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'tap_copper_single', name: 'Vintage Copper Single Tap', kind: 'furniture', min_level: 5, price: 90, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'tap_matte_black', name: 'Minimal Matte-Black Sensor Tap', kind: 'furniture', min_level: 12, price: 145, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'tap_marble_twin', name: 'Marble Twin-Basin Sink', kind: 'furniture', min_level: 18, price: 220, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'bench_quantum_holo', name: 'Quantum Hologram Lab Bench', kind: 'furniture', min_level: 20, price: 950, footprint: [2, 1], heightTier: 'L', flagship: true },
  { item_id: 'bench_royal_marble', name: 'Royal Marble & Gold Executive Island', kind: 'furniture', min_level: 35, price: 1900, footprint: [2, 1], heightTier: 'L', flagship: true },
  { item_id: 'tap_astral_fountain', name: 'Astral Crystal Twin-Fountain Sink', kind: 'furniture', min_level: 48, price: 3200, footprint: [1, 1], heightTier: 'M', flagship: true },

  // 2. Furniture / Lighting / Plants (18: 15 regular + 3 flagships)
  { item_id: 'furn_steel_trolley', name: '2-Tier Steel Lab Trolley', kind: 'furniture', min_level: 2, price: 55, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_corner_vitrine', name: 'Glass Reagent Corner Vitrine', kind: 'furniture', min_level: 6, price: 110, footprint: [1, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_reading_table', name: 'Solid Oak Study Table', kind: 'furniture', min_level: 4, price: 95, footprint: [2, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_storage_locker', name: 'Industrial Steel Storage Locker', kind: 'furniture', min_level: 8, price: 120, footprint: [1, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_beanbag_lounge', name: 'Blush Lounge Beanbag', kind: 'furniture', min_level: 1, price: 45, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_cloud_lamp', name: 'Floating Cloud Floor Lamp', kind: 'furniture', min_level: 3, price: 65, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_banker_lamp', name: 'Emerald Banker Desk Lamp', kind: 'furniture', min_level: 5, price: 40, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_orrery_lamp', name: 'Solar Orrery Table Lamp', kind: 'furniture', min_level: 14, price: 135, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_terrarium_jar', name: 'Succulent Glass Terrarium', kind: 'furniture', min_level: 1, price: 22, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_sakura_bonsai', name: 'Sakura Blossom Bonsai', kind: 'furniture', min_level: 7, price: 58, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_monstera_pot', name: 'Ceramic Monstera Planter', kind: 'furniture', min_level: 3, price: 38, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_fiddle_fig', name: 'Tall Fiddle-Leaf Fig', kind: 'furniture', min_level: 9, price: 75, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_mushroom_nightlight', name: 'Glowing Mushroom Nightlight', kind: 'furniture', min_level: 2, price: 28, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_notebook_shelf', name: 'Lab Notebook Bookcase', kind: 'furniture', min_level: 10, price: 140, footprint: [1, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_vinyl_console', name: 'Retro Vinyl Audio Console', kind: 'furniture', min_level: 16, price: 185, footprint: [2, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_coral_aquarium', name: 'Bioluminescent Coral Reef Aquarium', kind: 'furniture', min_level: 20, price: 900, footprint: [2, 1], heightTier: 'M', flagship: true },
  { item_id: 'furn_maglev_globe', name: 'Floating Magnetic Levitation Globe', kind: 'furniture', min_level: 35, price: 1750, footprint: [1, 1], heightTier: 'L', flagship: true },
  { item_id: 'furn_crystal_stage', name: 'Grand Chandelier Crystal Stage', kind: 'furniture', min_level: 48, price: 3200, footprint: [2, 2], heightTier: 'L', flagship: true },

  // 3. Wall Decor (16: 13 regular + 3 flagships)
  { item_id: 'wall_safety_wood_sign', name: 'Carved Wood Safety Rules Sign', kind: 'furniture', min_level: 1, price: 24, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_organic_chart', name: 'Organic Functional Groups Chart', kind: 'furniture', min_level: 3, price: 32, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_orbital_relief', name: '3D Molecular Orbital Relief', kind: 'furniture', min_level: 8, price: 85, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_nebula_periodic', name: 'Nebula Wide Periodic Poster', kind: 'furniture', min_level: 5, price: 48, footprint: [2, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_gear_clock', name: 'Vintage Brass Gear Clock', kind: 'furniture', min_level: 6, price: 65, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_nordic_clock', name: 'Minimal Nordic Silent Clock', kind: 'furniture', min_level: 2, price: 38, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_neon_flask_sconce', name: 'Neon Flask Wall Sconce', kind: 'furniture', min_level: 10, price: 95, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_brass_twin_sconce', name: 'Warm Brass Twin Wall Sconce', kind: 'furniture', min_level: 7, price: 78, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_cork_planner', name: 'Cork Experiment Planner Board', kind: 'furniture', min_level: 1, price: 20, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_honor_pennant', name: 'Emerald Lab Honor Pennant', kind: 'furniture', min_level: 4, price: 36, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_hex_cubbies', name: 'Hexagonal Honeycomb Wall Cubbies', kind: 'furniture', min_level: 11, price: 115, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_chemist_portrait', name: 'Classic Chemist Framed Portrait', kind: 'furniture', min_level: 9, price: 72, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_testtube_vases', name: 'Hanging Test-Tube Vase Rack', kind: 'furniture', min_level: 4, price: 42, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_smart_4k_display', name: 'Ultra-Wide 4K Smart Lab Display', kind: 'furniture', min_level: 20, price: 950, footprint: [2, 1], heightTier: 'M', flagship: true },
  { item_id: 'wall_gold_periodic', name: '24K Gold Relief Periodic Table', kind: 'furniture', min_level: 35, price: 1850, footprint: [2, 1], heightTier: 'M', flagship: true },
  { item_id: 'wall_holo_galaxy_mural', name: 'Holographic Galaxy Molecule Mural', kind: 'furniture', min_level: 48, price: 3400, footprint: [2, 1], heightTier: 'M', flagship: true },

  // 4. Special Instruments & Glassware (10: 7 regular + 3 flagships)
  { item_id: 'inst_bino_microscope', name: 'Binocular Research Microscope', kind: 'furniture', min_level: 5, price: 115, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'inst_water_bath', name: 'Digital Thermostatic Water Bath', kind: 'furniture', min_level: 8, price: 130, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'inst_mini_centrifuge', name: 'High-Speed Mini Centrifuge', kind: 'furniture', min_level: 10, price: 155, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'inst_ph_meter', name: 'Precision Digital pH Meter', kind: 'furniture', min_level: 3, price: 65, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'inst_spiral_condenser', name: 'Iridescent Spiral Condenser Set', kind: 'furniture', min_level: 12, price: 175, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'inst_diamond_flasks', name: 'Diamond-Cut Conical Flask Set', kind: 'furniture', min_level: 6, price: 90, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'inst_brass_balance', name: 'Antique Brass Precision Balance', kind: 'furniture', min_level: 4, price: 80, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'inst_raman_laser', name: 'Laser Raman Spectrometer Pro', kind: 'furniture', min_level: 20, price: 1000, footprint: [1, 1], heightTier: 'L', flagship: true },
  { item_id: 'inst_gold_alchemist_tower', name: 'Golden Alchemist Distillation Tower', kind: 'furniture', min_level: 35, price: 2000, footprint: [1, 1], heightTier: 'L', flagship: true },
  { item_id: 'inst_cryo_plasma_core', name: 'Cryo-Plasma Molecular Synthesizer', kind: 'furniture', min_level: 48, price: 3500, footprint: [1, 1], heightTier: 'L', flagship: true },

  // 5. Wardrobe Accessories (12: 9 regular + 3 flagships)
  { item_id: 'wear_gold_round_glasses', name: 'Gold-Rim Scholar Glasses', kind: 'wear', slot: 'glasses', min_level: 1, price: 25, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_cateye_glasses', name: 'Crimson Cat-Eye Glasses', kind: 'wear', slot: 'glasses', min_level: 4, price: 45, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_tinted_goggles', name: 'Azure Tinted Lab Goggles', kind: 'wear', slot: 'goggles', min_level: 3, price: 38, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_lab_lanyard', name: 'Researcher ID Lanyard', kind: 'wear', slot: 'pin', min_level: 1, price: 22, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_plaid_bowtie', name: 'Tartan Academy Bowtie', kind: 'wear', slot: 'pin', min_level: 5, price: 48, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_atom_brooch', name: 'Golden Atom Lapel Brooch', kind: 'wear', slot: 'pin', min_level: 8, price: 65, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_knit_beret', name: 'Violet Knit Chemist Beret', kind: 'wear', slot: 'hat', min_level: 6, price: 55, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_tech_headphones', name: 'Neon Studio Headphones', kind: 'wear', slot: 'hat', min_level: 12, price: 110, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_flask_hairpin', name: 'Emerald Flask Hairpin', kind: 'wear', slot: 'hat', min_level: 2, price: 32, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_cyber_visor', name: 'Cyber Visor Holo-Goggles', kind: 'wear', slot: 'goggles', min_level: 20, price: 800, footprint: [1, 1], heightTier: 'L', flagship: true },
  { item_id: 'wear_nobel_crown', name: 'Nobel Laureate Golden Crown', kind: 'wear', slot: 'hat', min_level: 35, price: 1650, footprint: [1, 1], heightTier: 'L', flagship: true },
  { item_id: 'wear_celestial_halo', name: 'Celestial Plasma Halo', kind: 'wear', slot: 'hat', min_level: 48, price: 3000, footprint: [1, 1], heightTier: 'L', flagship: true }
];

const PALETTES = [
  ['Signature Edition', null],
  ['Emerald Edition', { mat_primary: { color: '#0F766E' } }],
  ['Cobalt Edition', { mat_primary: { color: '#1D4ED8' } }],
  ['Amber Gold Edition', { mat_primary: { color: '#D97706' } }]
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
console.log(`Synced catalog.json: total ${out.length} items (${NEW_ITEMS.length} v36 items, ${out.filter((x) => x.flagship).length} flagships)`);
