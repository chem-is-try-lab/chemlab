export const STARTER_LABS = [
  {
    id: 'classic',
    name: 'Classic HKDSE School Lab',
    tagline: 'Timber rafters, periodic board & brass clock',
    description: 'Traditional oak school laboratory with exposed rafters, wide oak-framed Periodic Table showcase, chalk rail, cork bulletin board, and central demonstration bench.',
    previewUrl: '/assets/previews/starter_classic.png',
    highlights: ['Periodic Table & brass clock', 'Exposed timber ceiling rafters', 'Central bench & right wash tap'],
    shell_style: {
      starterStyle: 'classic',
      wallStyle: 'cream_plaster',
      floorStyle: 'warm_oak',
      wallArt: 'periodic_classic',
      rugStyle: 'sage_oval'
    },
    benchPose: { x: 3.8, z: 2.35, rotation: 0 },
    tapPose: { x: 7.4, z: 0.65, rotation: 0 },
    cupboardPose: { x: 0.85, z: 0.30, rotation: 0 }
  },
  {
    id: 'greenhouse',
    name: 'Botanical Alchemy Conservatory',
    tagline: 'Arched glass windows, pergola & herbarium',
    description: 'Twin arched conservatory windows across the back wall, slatted cedar herbarium rack, hanging terracotta planters under pergola beams, and sunlit stone floor.',
    previewUrl: '/assets/previews/starter_greenhouse.png',
    highlights: ['Twin arched glass back wall', 'Cedar herbarium & hanging pots', 'West window bench & wash bay'],
    shell_style: {
      starterStyle: 'greenhouse',
      wallStyle: 'mint_tile',
      floorStyle: 'beige_stone',
      wallArt: 'botanical_lab',
      rugStyle: 'sage_oval'
    },
    benchPose: { x: 1.45, z: 3.15, rotation: 90 },
    tapPose: { x: 7.8, z: 2.05, rotation: 270 },
    cupboardPose: { x: 4.0, z: 0.30, rotation: 0 }
  },
  {
    id: 'cleanroom',
    name: 'Modern Analytical Cleanroom',
    tagline: 'Brushed steel bay, HEPA ducting & LED troffers',
    description: 'Clinical brushed-steel wall cladding, wide stainless HEPA laminar filtration hood with overhead ventilation ducts, glowing analytical monitor, and right-wall pass-through airlock.',
    previewUrl: '/assets/previews/starter_cleanroom.png',
    highlights: ['Steel cladding & HEPA hood bay', 'Recessed LED ceiling troffers', 'Assay corner & sensor tap zone'],
    shell_style: {
      starterStyle: 'cleanroom',
      wallStyle: 'mint_tile',
      floorStyle: 'checkered_tile',
      wallArt: 'dse_formulas',
      rugStyle: 'sky_cloud'
    },
    benchPose: { x: 5.55, z: 1.65, rotation: 0 },
    tapPose: { x: 1.25, z: 0.65, rotation: 0 },
    cupboardPose: { x: 0.30, z: 3.4, rotation: 90 }
  },
  {
    id: 'apothecary',
    name: 'Vintage Oxford Apothecary',
    tagline: 'Walnut bookcases, Gothic hearth & lanterns',
    description: 'Kiln-fired brick walls, twin towering walnut specimen bookcases flanking a Gothic-arched reagent hearth niche, coffered dark timber beams, and brass pendant lanterns.',
    previewUrl: '/assets/previews/starter_apothecary.png',
    highlights: ['Gothic hearth & twin bookcases', 'Coffered beams & pendant lamps', 'Angled bench & copper tap nook'],
    shell_style: {
      starterStyle: 'apothecary',
      wallStyle: 'vintage_brick',
      floorStyle: 'warm_oak',
      wallArt: 'periodic_classic',
      rugStyle: 'peach_woven'
    },
    benchPose: { x: 3.1, z: 2.45, rotation: 15 },
    tapPose: { x: 1.0, z: 1.1, rotation: 90 },
    cupboardPose: { x: 6.8, z: 0.35, rotation: 0 }
  },
  {
    id: 'observatory',
    name: 'Molecular Star Observatory',
    tagline: 'Celestial oculus, plasma columns & dome ribs',
    description: 'Midnight-indigo dome ribs converging on a brass armillary chandelier, giant backlit molecular-orbital star oculus on the back wall, plasma pilasters, and spectroscopy vitrine.',
    previewUrl: '/assets/previews/starter_observatory.png',
    highlights: ['Backlit orbital star oculus', 'Dome ribs & brass armillary', 'Plasma columns & terrazzo deck'],
    shell_style: {
      starterStyle: 'observatory',
      wallStyle: 'starry_navy',
      floorStyle: 'terrazzo',
      wallArt: 'neon_molecules',
      rugStyle: 'sky_cloud'
    },
    benchPose: { x: 3.9, z: 2.25, rotation: 0 },
    tapPose: { x: 7.75, z: 1.05, rotation: 270 },
    cupboardPose: { x: 0.75, z: 0.35, rotation: 0 }
  },
  {
    id: 'marine',
    name: 'Coastal Electrochemistry Studio',
    tagline: 'Illuminated aquarium tank & brass portholes',
    description: 'Horizontal driftwood shiplap ribs, built-in backlit marine electrolysis aquarium tank with copper/zinc electrodes across the back wall, deck louvers, and twin brass portholes.',
    previewUrl: '/assets/previews/starter_marine.png',
    highlights: ['Wall electrolysis aquarium tank', 'Twin brass porthole windows', 'Ship lantern & deck louvers'],
    shell_style: {
      starterStyle: 'marine',
      wallStyle: 'cream_plaster',
      floorStyle: 'beige_stone',
      wallArt: 'dse_formulas',
      rugStyle: 'sky_cloud'
    },
    benchPose: { x: 1.65, z: 4.15, rotation: 270 },
    tapPose: { x: 7.5, z: 0.75, rotation: 0 },
    cupboardPose: { x: 3.8, z: 0.30, rotation: 0 }
  },
  {
    id: 'nordic_glass',
    name: 'Nordic Glass Atrium',
    tagline: 'Pale birch mullions, skylight rafters & sunlit minimalism',
    description: 'Scandinavian birch wall slats, expansive frosted atrium glazing, pale limestone deck, and clean minimalist glassware showcase.',
    previewUrl: '/assets/previews/starter_classic.png',
    shopOnly: true,
    price: 60,
    min_level: 1,
    highlights: ['Birch atrium mullions', 'Skylight ceiling beams', 'Clean limestone deck'],
    shell_style: {
      starterStyle: 'nordic_glass',
      wallStyle: 'cedar_shiplap',
      wallColor: 'oat_linen',
      floorStyle: 'beige_stone',
      floorColor: 'cream_marble',
      wallArt: 'dse_formulas',
      rugStyle: 'sky_cloud'
    },
    benchPose: { x: 3.8, z: 2.35, rotation: 0 },
    tapPose: { x: 7.4, z: 0.65, rotation: 0 },
    cupboardPose: { x: 0.85, z: 0.30, rotation: 0 }
  },
  {
    id: 'kyoto_zen',
    name: 'Kyoto Zen Tea & Alchemy',
    tagline: 'Shoji lattice screens, bamboo rafters & moss alcove',
    description: 'Warm cedar shoji grid screens, calm tatami-toned timber deck, hanging paper lanterns, and tranquil botanical alcove.',
    previewUrl: '/assets/previews/starter_greenhouse.png',
    shopOnly: true,
    price: 75,
    min_level: 2,
    highlights: ['Shoji lattice wall screens', 'Lantern beam canopy', 'Zen moss stone plinth'],
    shell_style: {
      starterStyle: 'kyoto_zen',
      wallStyle: 'wainscot_panel',
      wallColor: 'sage',
      floorStyle: 'honey_herringbone',
      floorColor: 'honey_pine',
      wallArt: 'botanical_lab',
      rugStyle: 'sage_oval'
    },
    benchPose: { x: 3.8, z: 2.4, rotation: 0 },
    tapPose: { x: 7.5, z: 0.65, rotation: 0 },
    cupboardPose: { x: 0.8, z: 0.35, rotation: 0 }
  },
  {
    id: 'cyber_quantum',
    name: 'Quantum Neon Synthesis Bay',
    tagline: 'Cyan-lit hex panels, holographic molecule wall & titanium deck',
    description: 'Sleek dark-slate acoustic panels, glowing cyan hex frames, overhead neon gantry, and high-tech spectroscopy console.',
    previewUrl: '/assets/previews/starter_cleanroom.png',
    shopOnly: true,
    price: 95,
    min_level: 3,
    highlights: ['Cyan hex light wall', 'Overhead neon gantry', 'Spectroscopy console'],
    shell_style: {
      starterStyle: 'cyber_quantum',
      wallStyle: 'hex_lab_tile',
      wallColor: 'charcoal',
      floorStyle: 'slate_mosaic',
      floorColor: 'slate',
      wallArt: 'neon_molecules',
      rugStyle: 'sky_cloud'
    },
    benchPose: { x: 4.0, z: 2.4, rotation: 0 },
    tapPose: { x: 7.6, z: 0.65, rotation: 0 },
    cupboardPose: { x: 0.75, z: 0.35, rotation: 0 }
  },
  {
    id: 'art_deco',
    name: 'Art Deco Brass Salon',
    tagline: 'Emerald fluted pilasters, gilded sunburst arch & chevron parquet',
    description: '1920s emerald-and-gold fluted pilasters, geometric brass sunburst medallion, chevron walnut parquet, and velvet lounge accents.',
    previewUrl: '/assets/previews/starter_apothecary.png',
    shopOnly: true,
    price: 110,
    min_level: 4,
    highlights: ['Gilded sunburst arch', 'Emerald fluted pilasters', 'Chevron walnut parquet'],
    shell_style: {
      starterStyle: 'art_deco',
      wallStyle: 'wainscot_panel',
      wallColor: 'emerald',
      floorStyle: 'chevron_parquet',
      floorColor: 'walnut',
      wallArt: 'periodic_classic',
      rugStyle: 'rose_braid'
    },
    benchPose: { x: 3.6, z: 2.5, rotation: 0 },
    tapPose: { x: 7.4, z: 0.7, rotation: 0 },
    cupboardPose: { x: 0.85, z: 0.35, rotation: 0 }
  },
  {
    id: 'steampunk_brass',
    name: 'Clockwork Brass Foundry',
    tagline: 'Copper boiler pipes, pressure gauges & mahogany beams',
    description: 'Riveted copper distillation manifolds, twin brass pressure dials, warm brick backdrop, and dark mahogany workbench deck.',
    previewUrl: '/assets/previews/starter_apothecary.png',
    shopOnly: true,
    price: 125,
    min_level: 5,
    highlights: ['Copper boiler manifolds', 'Brass pressure dials', 'Mahogany timber deck'],
    shell_style: {
      starterStyle: 'steampunk_brass',
      wallStyle: 'vintage_brick',
      wallColor: 'terracotta',
      floorStyle: 'warm_oak',
      floorColor: 'mahogany',
      wallArt: 'periodic_classic',
      rugStyle: 'peach_woven'
    },
    benchPose: { x: 3.5, z: 2.5, rotation: 0 },
    tapPose: { x: 7.4, z: 0.65, rotation: 0 },
    cupboardPose: { x: 0.85, z: 0.35, rotation: 0 }
  },
  {
    id: 'crystal_cavern',
    name: 'Amethyst Crystal Vault',
    tagline: 'Faceted quartz pillars, glowing geode niche & slate deck',
    description: 'Luminous faceted crystal clusters, carved basalt wall ribs, mineral display niche, and shimmering terrazzo floor.',
    previewUrl: '/assets/previews/starter_observatory.png',
    shopOnly: true,
    price: 140,
    min_level: 6,
    highlights: ['Glowing crystal clusters', 'Carved basalt wall ribs', 'Shimmering mineral deck'],
    shell_style: {
      starterStyle: 'crystal_cavern',
      wallStyle: 'starry_navy',
      wallColor: 'royal_indigo',
      floorStyle: 'terrazzo',
      floorColor: 'slate',
      wallArt: 'neon_molecules',
      rugStyle: 'lavender_petal'
    },
    benchPose: { x: 3.8, z: 2.35, rotation: 0 },
    tapPose: { x: 7.5, z: 0.65, rotation: 0 },
    cupboardPose: { x: 0.85, z: 0.35, rotation: 0 }
  },
  {
    id: 'paris_atelier',
    name: 'Parisian Perfumery Atelier',
    tagline: 'Cream boiserie molding, brass chandeliers & blush marble',
    description: 'Classic French wall molding, arched mirror vitrine, soft blush-marble floor, and refined fragrance distillation counter.',
    previewUrl: '/assets/previews/starter_classic.png',
    shopOnly: true,
    price: 160,
    min_level: 8,
    highlights: ['French boiserie molding', 'Arched brass vitrine', 'Blush marble flooring'],
    shell_style: {
      starterStyle: 'paris_atelier',
      wallStyle: 'wainscot_panel',
      wallColor: 'sakura',
      floorStyle: 'beige_stone',
      floorColor: 'blush',
      wallArt: 'botanical_lab',
      rugStyle: 'rose_braid'
    },
    benchPose: { x: 3.8, z: 2.35, rotation: 0 },
    tapPose: { x: 7.4, z: 0.65, rotation: 0 },
    cupboardPose: { x: 0.85, z: 0.35, rotation: 0 }
  },
  {
    id: 'aurora_ice',
    name: 'Polar Aurora Cryo-Lab',
    tagline: 'Frosted glass arches, aurora light ribbons & cryo-stone',
    description: 'Glacial frosted-glass wall arches, undulating emerald-cyan aurora light ribbons, pearl terrazzo deck, and cryo-storage bay.',
    previewUrl: '/assets/previews/starter_observatory.png',
    shopOnly: true,
    price: 180,
    min_level: 10,
    highlights: ['Aurora light ribbons', 'Frosted glacial arches', 'Pearl cryo-stone floor'],
    shell_style: {
      starterStyle: 'aurora_ice',
      wallStyle: 'mint_tile',
      wallColor: 'cloud_blue',
      floorStyle: 'terrazzo',
      floorColor: 'pearl_terrazzo',
      wallArt: 'neon_molecules',
      rugStyle: 'sky_cloud'
    },
    benchPose: { x: 3.8, z: 2.35, rotation: 0 },
    tapPose: { x: 7.4, z: 0.65, rotation: 0 },
    cupboardPose: { x: 0.85, z: 0.35, rotation: 0 }
  }
];

export const STARTER_LABS_BY_ID = new Map(STARTER_LABS.map((s) => [s.id, s]));
