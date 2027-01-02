import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const catalogPath = join(process.cwd(), 'config', 'catalog.json');
const existing = JSON.parse(readFileSync(catalogPath, 'utf8'));
const list = Array.isArray(existing) ? existing : existing.items;
const byId = new Map(list.map((i) => [i.item_id, i]));

const NEW_ITEMS = [
  // ── Sheet 1: Benches, Stools & Functional Sinks (20: 17 regular + 3 Flagships) ──
  { item_id: 'bench_space_capsule', name: 'Space Capsule Command Bench', kind: 'furniture', min_level: 6, price: 135, footprint: [2, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_nebula_crystal_lab', name: 'Nebula Crystal Reactor Bench', kind: 'furniture', min_level: 15, price: 220, footprint: [2, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_kotatsu_warm', name: 'Japanese Kotatsu Study Bench', kind: 'furniture', min_level: 5, price: 115, footprint: [2, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_alchemist_runic', name: 'Runic Alchemist Stone Bench', kind: 'furniture', min_level: 11, price: 165, footprint: [2, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_lunar_rover_prep', name: 'Lunar Rover Mobile Bench', kind: 'furniture', min_level: 7, price: 98, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_sushi_hinoki', name: 'Hinoki Sushi Counter Bench', kind: 'furniture', min_level: 4, price: 82, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'bench_starlight_supernova', name: 'Supernova Orbit Atelier Bench', kind: 'furniture', min_level: 42, price: 2600, footprint: [2, 1], heightTier: 'L', flagship: true },
  { item_id: 'stool_ufo_hover', name: 'UFO Anti-Gravity Hover Stool', kind: 'furniture', min_level: 8, price: 86, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_astronaut_pod', name: 'Astronaut Capsule Seat', kind: 'furniture', min_level: 12, price: 118, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_planet_saturn', name: 'Saturn Ring Orbit Stool', kind: 'furniture', min_level: 5, price: 64, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_wizard_toadstool', name: 'Enchanted Toadstool Seat', kind: 'furniture', min_level: 3, price: 46, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_tatami_zaisu', name: 'Japanese Tatami Zaisu Seat', kind: 'furniture', min_level: 2, price: 36, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_surf_barrel', name: 'Tropical Wave Barrel Stool', kind: 'furniture', min_level: 6, price: 68, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'stool_cosmic_nebula_throne', name: 'Cosmic Nebula Halo Throne', kind: 'furniture', min_level: 34, price: 1750, footprint: [1, 1], heightTier: 'L', flagship: true },
  { item_id: 'tap_cryo_pod_wash', name: 'Cryo-Pod Plasma Wash Sink', kind: 'furniture', min_level: 10, price: 145, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'tap_lunar_crater_basin', name: 'Lunar Crater Stone Sink', kind: 'furniture', min_level: 14, price: 185, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'tap_onsen_hinoki_tub', name: 'Japanese Hinoki Onsen Sink', kind: 'furniture', min_level: 6, price: 110, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'tap_alchemy_cauldron_sink', name: 'Alchemist Elixir Basin', kind: 'furniture', min_level: 12, price: 160, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'tap_tropical_shell_basin', name: 'Tropical Pearl Shell Sink', kind: 'furniture', min_level: 8, price: 128, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'tap_stardust_galaxy_fountain', name: 'Stardust Galaxy Jewel Sink', kind: 'furniture', min_level: 48, price: 3400, footprint: [1, 1], heightTier: 'M', flagship: true },

  // ── Sheet 2: Furniture, Space/Sci-Fi, Music/Arcade, Alchemy & Lifestyle (34: 31 regular + 3 Flagships) ──
  { item_id: 'furn_rocket_launch_pad', name: 'Mini Rocket Launch Pad', kind: 'furniture', min_level: 12, price: 185, footprint: [1, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_brass_telescope', name: 'Astronomer Brass Telescope', kind: 'furniture', min_level: 6, price: 98, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_ufo_abduction_lamp', name: 'UFO Abduction Beam Lamp', kind: 'furniture', min_level: 9, price: 135, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_holo_orrery_table', name: 'Holographic Solar Orrery', kind: 'furniture', min_level: 14, price: 210, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_upright_piano', name: 'Classic Upright Studio Piano', kind: 'furniture', min_level: 11, price: 175, footprint: [2, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_dj_turntable_booth', name: 'Neon DJ Turntable Booth', kind: 'furniture', min_level: 13, price: 195, footprint: [2, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_retro_pinball', name: 'Retro Space Pinball Machine', kind: 'furniture', min_level: 15, price: 225, footprint: [1, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_popcorn_cart', name: 'Cinema Popcorn Maker Cart', kind: 'furniture', min_level: 7, price: 115, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_alchemy_cauldron', name: 'Bubbling Wizard Cauldron', kind: 'furniture', min_level: 10, price: 148, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_robot_helper_bot', name: 'Astro Lab Helper Robot', kind: 'furniture', min_level: 16, price: 240, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_satellite_dish_mini', name: 'Deep-Space Radar Dish', kind: 'furniture', min_level: 8, price: 112, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_alien_terrarium_pod', name: 'Alien Flora Bio-Pod', kind: 'furniture', min_level: 9, price: 126, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_cryo_specimen_tube', name: 'Cryo Crystal Specimen Tube', kind: 'furniture', min_level: 13, price: 178, footprint: [1, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_meteorite_display', name: 'Meteorite Crater Pedestal', kind: 'furniture', min_level: 7, price: 94, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_astronaut_statue', name: 'Apollo Astronaut Statue', kind: 'furniture', min_level: 11, price: 152, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_ramen_stall_cart', name: 'Midnight Ramen Yatai Stall', kind: 'furniture', min_level: 9, price: 142, footprint: [2, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_hk_fishball_cart', name: 'HK Curry Fishball Cart', kind: 'furniture', min_level: 8, price: 132, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_shaved_ice_machine', name: 'Retro Kakigori Ice Maker', kind: 'furniture', min_level: 4, price: 68, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_daruma_tower', name: 'Lucky Twin Daruma Dolls', kind: 'furniture', min_level: 3, price: 48, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_mini_torii_garden', name: 'Zen Torii Gate Garden', kind: 'furniture', min_level: 6, price: 88, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_crystal_ball_stand', name: 'Mystic Fortune Crystal Ball', kind: 'furniture', min_level: 7, price: 96, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_floating_spellbooks', name: 'Levitating Grimoire Stack', kind: 'furniture', min_level: 10, price: 138, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_dragon_egg_nest', name: 'Emerald Dragon Egg Nest', kind: 'furniture', min_level: 14, price: 198, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_treasure_chest_gold', name: 'Pirate Gold Treasure Chest', kind: 'furniture', min_level: 12, price: 168, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_pool_billiard_table', name: 'Tournament Billiard Table', kind: 'furniture', min_level: 13, price: 190, footprint: [2, 1], heightTier: 'L', flagship: false },
  { item_id: 'furn_drum_kit_stage', name: 'Rock Band Acoustic Drum Kit', kind: 'furniture', min_level: 12, price: 180, footprint: [2, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_boxing_punch_bag', name: 'Pro Boxing Heavy Bag', kind: 'furniture', min_level: 5, price: 76, footprint: [1, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_cat_tree_tower', name: 'Cozy Cat Condo Tower', kind: 'furniture', min_level: 4, price: 72, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_camping_tent_cozy', name: 'Starlight Camping Tent', kind: 'furniture', min_level: 8, price: 124, footprint: [2, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_glass_greenhouse', name: 'Botanical Glass Conservatory', kind: 'furniture', min_level: 15, price: 215, footprint: [2, 1], heightTier: 'H', flagship: false },
  { item_id: 'furn_ice_cream_cart', name: 'Pastel Gelato Street Cart', kind: 'furniture', min_level: 6, price: 95, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'furn_galaxy_portal_arch', name: 'Stargate Galaxy Portal Arch', kind: 'furniture', min_level: 44, price: 2950, footprint: [2, 1], heightTier: 'H', flagship: true },
  { item_id: 'furn_crystal_grand_piano', name: 'Diamond Crystal Grand Piano', kind: 'furniture', min_level: 40, price: 2500, footprint: [2, 1], heightTier: 'M', flagship: true },
  { item_id: 'furn_celestial_armillary', name: 'Celestial Gold Armillary', kind: 'furniture', min_level: 47, price: 3250, footprint: [1, 1], heightTier: 'M', flagship: true },

  // ── Sheet 3: Wall Items (16: 13 regular + 3 Flagships) ──
  { item_id: 'wall_space_porthole', name: 'Spaceship Planet Porthole', kind: 'furniture', min_level: 6, price: 86, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_constellation_map', name: 'Glowing Constellation Chart', kind: 'furniture', min_level: 5, price: 74, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_solar_system_relief', name: '3D Solar System Wall Relief', kind: 'furniture', min_level: 9, price: 118, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_neon_ufo_sign', name: 'Neon UFO Abduction Sign', kind: 'furniture', min_level: 8, price: 108, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_cyber_hud_screen', name: 'Sci-Fi Cyber HUD Monitor', kind: 'furniture', min_level: 11, price: 136, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_ukiyo_wave_frame', name: 'Ukiyo-e Great Wave Frame', kind: 'furniture', min_level: 7, price: 94, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_katana_display_rack', name: 'Twin Samurai Katana Rack', kind: 'furniture', min_level: 10, price: 128, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_neon_ramen_sign', name: 'Neon Midnight Ramen Sign', kind: 'furniture', min_level: 6, price: 88, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_magic_potion_shelf', name: 'Alchemist Potion Wall Shelf', kind: 'furniture', min_level: 5, price: 76, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_medieval_shield_crest', name: 'Royal Knight Shield Crest', kind: 'furniture', min_level: 8, price: 102, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_surfboard_tropical', name: 'Tropical Wave Surfboard', kind: 'furniture', min_level: 4, price: 62, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_neon_music_note', name: 'Neon Eighth-Note Wall Sign', kind: 'furniture', min_level: 5, price: 72, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_bicycle_rack_mount', name: 'Wall-Mounted Road Bicycle', kind: 'furniture', min_level: 9, price: 115, footprint: [1, 1], heightTier: 'M', flagship: false },
  { item_id: 'wall_supernova_gem_mirror', name: 'Supernova Diamond Mirror', kind: 'furniture', min_level: 38, price: 2150, footprint: [1, 1], heightTier: 'M', flagship: true },
  { item_id: 'wall_stardust_portal_window', name: 'Stardust Galaxy Wall Window', kind: 'furniture', min_level: 45, price: 3100, footprint: [2, 1], heightTier: 'M', flagship: true },
  { item_id: 'wall_imperial_crown_crest', name: 'Imperial Emerald Crown Crest', kind: 'furniture', min_level: 49, price: 3500, footprint: [2, 1], heightTier: 'M', flagship: true },

  // ── Sheet 4: Wear / Accessories (14: 11 regular + 3 Flagships) ──
  { item_id: 'wear_alien_antenna_band', name: 'Martian Glow Antenna Band', kind: 'wear', slot: 'Head', min_level: 2, price: 34, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_saturn_halo_crown', name: 'Saturn Orbit Halo Crown', kind: 'wear', slot: 'Head', min_level: 7, price: 84, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_cyber_visor_pink', name: 'Neon Cyber Pink Visor', kind: 'wear', slot: 'Face', min_level: 9, price: 108, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_wizard_pointed_hat', name: 'Starry Wizard Pointed Hat', kind: 'wear', slot: 'Head', min_level: 5, price: 62, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_kitsune_fox_mask', name: 'Festival Kitsune Fox Mask', kind: 'wear', slot: 'Head', min_level: 8, price: 96, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_elf_ear_cuffs', name: 'Elven Gold Ear Cuffs', kind: 'wear', slot: 'Head', min_level: 4, price: 52, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_snorkel_goggles', name: 'Ocean Snorkel & Goggles', kind: 'wear', slot: 'Face', min_level: 3, price: 42, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_disco_shades', name: 'Retro Disco Party Shades', kind: 'wear', slot: 'Face', min_level: 4, price: 48, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_hologram_wings_cyber', name: 'Cyber Hologram Light Wings', kind: 'wear', slot: 'Back', min_level: 13, price: 158, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_guitar_strap_back', name: 'Rockstar Electric Guitar', kind: 'wear', slot: 'Back', min_level: 8, price: 94, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_magic_broom_back', name: 'Enchanted Flying Broom', kind: 'wear', slot: 'Back', min_level: 10, price: 118, footprint: [1, 1], heightTier: 'L', flagship: false },
  { item_id: 'wear_supernova_crown', name: 'Supernova Diamond Crown', kind: 'wear', slot: 'Head', min_level: 43, price: 2650, footprint: [1, 1], heightTier: 'L', flagship: true },
  { item_id: 'wear_nebula_star_monocle', name: 'Nebula Amethyst Monocle', kind: 'wear', slot: 'Face', min_level: 35, price: 1850, footprint: [1, 1], heightTier: 'L', flagship: true },
  { item_id: 'wear_phoenix_crystal_wings', name: 'Phoenix Crystal Star Wings', kind: 'wear', slot: 'Back', min_level: 50, price: 3800, footprint: [1, 1], heightTier: 'L', flagship: true }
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
console.log(`Synced catalog.json: total ${out.length} items (${NEW_ITEMS.length} v43 items, ${out.filter((x) => x.flagship).length} flagships).`);
