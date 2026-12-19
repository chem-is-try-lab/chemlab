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
  }
];

export const STARTER_LABS_BY_ID = new Map(STARTER_LABS.map((s) => [s.id, s]));
