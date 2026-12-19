export const STARTER_LABS = [
  {
    id: 'classic',
    name: 'Classic HKDSE School Lab',
    tagline: 'Sunlit oak timber & chalk-rail academy',
    description: 'Traditional warm oak flooring, cream plaster walls, rafters, brass school clock, and central demonstration bench.',
    previewUrl: '/assets/previews/starter_classic.png',
    highlights: ['Timber rafters & wall clock', 'Central 2x1 hero bench', 'Periodic Table showcase'],
    shell_style: {
      starterStyle: 'classic',
      wallStyle: 'cream_plaster',
      floorStyle: 'warm_oak',
      wallArt: 'periodic_classic',
      rugStyle: 'sage_oval'
    },
    benchPose: { x: 4.0, z: 2.6, rotation: 0 }
  },
  {
    id: 'greenhouse',
    name: 'Botanical Alchemy Conservatory',
    tagline: 'Arched glass bay & hanging herbarium',
    description: 'Sage ceramic wainscoting, stone tiles, arched conservatory mullions, overhead hanging planters, and window-side titration bench.',
    previewUrl: '/assets/previews/starter_greenhouse.png',
    highlights: ['Arched window & herb beam', 'Window-side angled bench', 'Tiered botanical wall rack'],
    shell_style: {
      starterStyle: 'greenhouse',
      wallStyle: 'mint_tile',
      floorStyle: 'beige_stone',
      wallArt: 'botanical_lab',
      rugStyle: 'sage_oval'
    },
    benchPose: { x: 1.15, z: 3.65, rotation: 90 }
  },
  {
    id: 'cleanroom',
    name: 'Modern Analytical Cleanroom',
    tagline: 'HEPA laminar bay & clinical precision',
    description: 'Bright analytical checkerboard floor, recessed LED light troffers, HEPA filtration wall bay, and back-right assay station.',
    previewUrl: '/assets/previews/starter_cleanroom.png',
    highlights: ['LED troffers & HEPA hood bay', 'Right-side assay corner', 'Pass-through safety console'],
    shell_style: {
      starterStyle: 'cleanroom',
      wallStyle: 'mint_tile',
      floorStyle: 'checkered_tile',
      wallArt: 'dse_formulas',
      rugStyle: 'sky_cloud'
    },
    benchPose: { x: 6.2, z: 1.5, rotation: 0 }
  },
  {
    id: 'apothecary',
    name: 'Vintage Oxford Apothecary',
    tagline: 'Warm brick, walnut library & brass sconces',
    description: 'Kiln-fired brick walls, full-height walnut reagent bookcase along the right wall, brass sconces, and angled bench.',
    previewUrl: '/assets/previews/starter_apothecary.png',
    highlights: ['Built-in walnut specimen shelf', 'Brass wall sconces & trim', '15° angled master bench'],
    shell_style: {
      starterStyle: 'apothecary',
      wallStyle: 'vintage_brick',
      floorStyle: 'warm_oak',
      wallArt: 'periodic_classic',
      rugStyle: 'peach_woven'
    },
    benchPose: { x: 2.6, z: 2.35, rotation: 15 }
  },
  {
    id: 'observatory',
    name: 'Molecular Star Observatory',
    tagline: 'Midnight indigo dome & brass armillary',
    description: 'Star-speckled indigo walls, flecked terrazzo floor, suspended brass celestial rings, and luminous star-chart alcove.',
    previewUrl: '/assets/previews/starter_observatory.png',
    highlights: ['Suspended brass armillary', 'Luminous star-chart alcove', 'Center-stage reaction bench'],
    shell_style: {
      starterStyle: 'observatory',
      wallStyle: 'starry_navy',
      floorStyle: 'terrazzo',
      wallArt: 'neon_molecules',
      rugStyle: 'sky_cloud'
    },
    benchPose: { x: 4.0, z: 1.75, rotation: 0 }
  },
  {
    id: 'marine',
    name: 'Coastal Electrochemistry Studio',
    tagline: 'Driftwood paneling & brass porthole bay',
    description: 'Breezy driftwood trim, stone deck flooring, circular brass porthole window, glass float shelf, and sunlit window bench.',
    previewUrl: '/assets/previews/starter_marine.png',
    highlights: ['Brass porthole wall window', 'Driftwood coastal paneling', 'Sunlit west window bench'],
    shell_style: {
      starterStyle: 'marine',
      wallStyle: 'cream_plaster',
      floorStyle: 'beige_stone',
      wallArt: 'dse_formulas',
      rugStyle: 'sky_cloud'
    },
    benchPose: { x: 1.35, z: 4.95, rotation: 270 }
  }
];

export const STARTER_LABS_BY_ID = new Map(STARTER_LABS.map((s) => [s.id, s]));
