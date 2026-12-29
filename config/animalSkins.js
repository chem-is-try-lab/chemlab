export const ANIMAL_SKINS = [
  // Top-Tier Target Skins (permanently shown in Shop)
  {
    id: 'white_gorilla',
    name: 'White Gorilla',
    tier: 'top',
    preciousMetal: 'bronze',
    min_level: 8,
    price: 180,
    category: 'primate',
    limbType: 'paw',
    tones: [
      { id: '0', name: 'Snowflake', base: '#F3ECE4', muzzle: '#E2C6B8', accent: '#D6CFC7', detail: '#292524' },
      { id: '1', name: 'Frost Silver', base: '#E5E9F0', muzzle: '#D5BDC2', accent: '#CBD5E1', detail: '#1E293B' },
      { id: '2', name: 'Ivory Mist', base: '#EFE5D5', muzzle: '#D8B7A6', accent: '#D6C7B2', detail: '#292524' },
      { id: '3', name: 'Imperial Platinum', royal: true, auraColor: '#E0F2FE', base: '#F8FAFC', muzzle: '#E2E8F0', accent: '#F59E0B', detail: '#1E293B' }
    ]
  },
  {
    id: 'tiger',
    name: 'Tiger',
    tier: 'top',
    preciousMetal: 'bronze',
    min_level: 16,
    price: 350,
    category: 'feline',
    limbType: 'paw',
    tones: [
      { id: '0', name: 'Bengal Amber', base: '#E8852A', muzzle: '#FFF3E0', accent: '#1F1B18', detail: '#F4A261' },
      { id: '1', name: 'White Siberian', base: '#F1EFEA', muzzle: '#FFFFFF', accent: '#2D3138', detail: '#D5D8DC' },
      { id: '2', name: 'Golden Tabby', base: '#F4B942', muzzle: '#FFF9E6', accent: '#7C4A22', detail: '#F8D57E' },
      { id: '3', name: 'Royal Gold-Obsidian', royal: true, auraColor: '#FBBF24', base: '#FDE047', muzzle: '#FFFBEB', accent: '#1E1B4B', detail: '#F59E0B' }
    ]
  },
  {
    id: 'lion',
    name: 'Lion',
    tier: 'top',
    preciousMetal: 'silver',
    min_level: 24,
    price: 600,
    category: 'feline',
    limbType: 'paw',
    tones: [
      { id: '0', name: 'Savanna Gold', base: '#D99B43', muzzle: '#F8E3BA', accent: '#5A3218', detail: '#E8B768' },
      { id: '1', name: 'Royal Ivory', base: '#EDE2CE', muzzle: '#FFFBF2', accent: '#B89B72', detail: '#F5EEDC' },
      { id: '2', name: 'Copper Mane', base: '#C97B3A', muzzle: '#F3D2AD', accent: '#3B1E10', detail: '#E09B5B' },
      { id: '3', name: 'Sun-King Aureate', royal: true, auraColor: '#FDE047', base: '#F59E0B', muzzle: '#FEF3C7', accent: '#78350F', detail: '#FBBF24' }
    ]
  },
  {
    id: 'dinosaur',
    name: 'Dinosaur',
    tier: 'top',
    preciousMetal: 'silver',
    min_level: 32,
    price: 1000,
    category: 'reptile',
    limbType: 'reptile',
    tones: [
      { id: '0', name: 'Raptor Emerald', base: '#4C9A4A', muzzle: '#A8D08D', accent: '#1F4D26', detail: '#F4D03F' },
      { id: '1', name: 'Cobalt Rex', base: '#34699A', muzzle: '#8AB4D8', accent: '#1B3554', detail: '#6EE7B7' },
      { id: '2', name: 'Volcanic Amber', base: '#A94438', muzzle: '#E29578', accent: '#4A1812', detail: '#FBBF24' },
      { id: '3', name: 'Emerald Starlight', royal: true, auraColor: '#34D399', base: '#10B981', muzzle: '#ECFDF5', accent: '#FBBF24', detail: '#064E3B' }
    ]
  },
  {
    id: 'unicorn',
    name: 'Unicorn',
    tier: 'top',
    preciousMetal: 'gold',
    min_level: 42,
    price: 1350,
    category: 'mythic',
    limbType: 'hoof',
    tones: [
      { id: '0', name: 'Cotton Candy Pink', base: '#F7A8C8', muzzle: '#FCE1EC', accent: '#A855F7', detail: '#38BDF8' },
      { id: '1', name: 'Starlight Ivory', base: '#F8FAFC', muzzle: '#FFF1F2', accent: '#F59E0B', detail: '#EC4899' },
      { id: '2', name: 'Lavender Dream', base: '#C4B5FD', muzzle: '#EDE9FE', accent: '#6366F1', detail: '#2DD4BF' },
      { id: '3', name: 'Celestial Diamond', royal: true, auraColor: '#BAE6FD', base: '#F0F9FF', muzzle: '#FFFFFF', accent: '#F472B6', detail: '#FBBF24' }
    ]
  },
  {
    id: 'dragon',
    name: 'Dragon',
    tier: 'top',
    preciousMetal: 'gold',
    min_level: 50,
    price: 1800,
    category: 'reptile',
    limbType: 'reptile',
    tones: [
      { id: '0', name: 'Azure Sky', base: '#2EB8C8', muzzle: '#FEF3C7', accent: '#D97706', detail: '#FBBF24' },
      { id: '1', name: 'Emerald Jade', base: '#10B981', muzzle: '#ECFDF5', accent: '#047857', detail: '#FDE047' },
      { id: '2', name: 'Crimson Flame', base: '#DC2626', muzzle: '#FEE2E2', accent: '#7F1D1D', detail: '#F59E0B' },
      { id: '3', name: 'Sovereign Celestial', royal: true, auraColor: '#FDE047', base: '#F59E0B', muzzle: '#FEF9C3', accent: '#38BDF8', detail: '#7C3AED' }
    ]
  },

  // 25 Standard Animal Skins (2 random free for new users; 2 random in daily Shop)
  {
    id: 'french_bulldog',
    name: 'French Bulldog',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'canine',
    tones: [
      { id: '0', name: 'Slate Grey', base: '#7B828C', muzzle: '#535861', accent: '#383B42', detail: '#F4B6C2' },
      { id: '1', name: 'Cream Fawn', base: '#E3C9A8', muzzle: '#5A483A', accent: '#3B2F26', detail: '#F4B6C2' },
      { id: '2', name: 'Brindle Cocoa', base: '#634E42', muzzle: '#3E2F27', accent: '#241B16', detail: '#E8A5B5' },
      { id: '3', name: 'Rose-Gold Pearl', royal: true, auraColor: '#FBCFE8', base: '#F9A8D4', muzzle: '#FFF1F2', accent: '#D97706', detail: '#4C1D95' }
    ]
  },
  {
    id: 'flamingo',
    name: 'Flamingo',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'bird',
    tones: [
      { id: '0', name: 'Coral Pink', base: '#F4727E', muzzle: '#FFF1F2', accent: '#1E293B', detail: '#FDBA74' },
      { id: '1', name: 'Blush Rose', base: '#F9A8D4', muzzle: '#FFF5F9', accent: '#334155', detail: '#F97316' },
      { id: '2', name: 'Sunset Crimson', base: '#E15A64', muzzle: '#FFE4E6', accent: '#0F172A', detail: '#FACC15' },
      { id: '3', name: 'Imperial Rose-Quartz', royal: true, auraColor: '#F472B6', base: '#EC4899', muzzle: '#FDF2F8', accent: '#FBBF24', detail: '#831843' }
    ]
  },
  {
    id: 'red_snapper',
    name: 'Red Snapper',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'aquatic',
    tones: [
      { id: '0', name: 'Ruby Coral', base: '#E35B5B', muzzle: '#FDE8E8', accent: '#B91C1C', detail: '#FCA5A5' },
      { id: '1', name: 'Rose Goldfish', base: '#F58A6C', muzzle: '#FFF5EB', accent: '#C2410C', detail: '#FDBA74' },
      { id: '2', name: 'Crimson Pearl', base: '#C83E4D', muzzle: '#FFE4E8', accent: '#881337', detail: '#FDA4AF' },
      { id: '3', name: 'Crimson Ruby', royal: true, auraColor: '#FB7185', base: '#E11D48', muzzle: '#FFE4E6', accent: '#FBBF24', detail: '#4C0519' }
    ]
  },
  {
    id: 'elephant',
    name: 'Elephant',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'safari',
    tones: [
      { id: '0', name: 'Savanna Grey', base: '#8B9098', muzzle: '#B5BAC2', accent: '#F8F4E6', detail: '#E5A9B8' },
      { id: '1', name: 'Dusty Blue', base: '#6E7F91', muzzle: '#9FB0C2', accent: '#FFFBEB', detail: '#F4B6C2' },
      { id: '2', name: 'Warm Taupe', base: '#9B8E82', muzzle: '#C4B7AB', accent: '#FEF3C7', detail: '#E8A5B5' },
      { id: '3', name: 'Moonstone Silver', royal: true, auraColor: '#93C5FD', base: '#DBEAFE', muzzle: '#F8FAFC', accent: '#D97706', detail: '#1E3A8A' }
    ]
  },
  {
    id: 'kangaroo',
    name: 'Kangaroo',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'marsupial',
    tones: [
      { id: '0', name: 'Outback Tan', base: '#C9A15D', muzzle: '#F5E6C8', accent: '#7C5329', detail: '#E8A5B5' },
      { id: '1', name: 'Red Earth', base: '#B96B42', muzzle: '#F2D3B8', accent: '#6B3418', detail: '#E8A5B5' },
      { id: '2', name: 'Sandy Cream', base: '#DEC28E', muzzle: '#FFF6E3', accent: '#8F6F44', detail: '#F4B6C2' },
      { id: '3', name: 'Amber Champagne', royal: true, auraColor: '#FCD34D', base: '#F59E0B', muzzle: '#FFFBEB', accent: '#92400E', detail: '#451A03' }
    ]
  },
  {
    id: 'rhinoceros',
    name: 'Rhinoceros',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'safari',
    tones: [
      { id: '0', name: 'Granite Grey', base: '#8D8E88', muzzle: '#B3B4AD', accent: '#EAE6D7', detail: '#595A55' },
      { id: '1', name: 'Steel Slate', base: '#6B747E', muzzle: '#98A1AB', accent: '#F3EFE0', detail: '#434A52' },
      { id: '2', name: 'Sandstone', base: '#A69A88', muzzle: '#CCC1B0', accent: '#FFFBEB', detail: '#6E6354' },
      { id: '3', name: 'Titanium Sapphire', royal: true, auraColor: '#60A5FA', base: '#94A3B8', muzzle: '#E2E8F0', accent: '#1D4ED8', detail: '#FBBF24' }
    ]
  },
  {
    id: 'cheetah',
    name: 'Cheetah',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'feline',
    tones: [
      { id: '0', name: 'Sunlit Gold', base: '#ECC275', muzzle: '#FFF3D9', accent: '#231F20', detail: '#D99B43' },
      { id: '1', name: 'Pale Savanna', base: '#F3D8A0', muzzle: '#FFF9EC', accent: '#2D2724', detail: '#E2B46A' },
      { id: '2', name: 'Amber Ochre', base: '#DC9E48', muzzle: '#FCE8C5', accent: '#1C1917', detail: '#B87B2D' },
      { id: '3', name: 'Gilded Topaz', royal: true, auraColor: '#FBBF24', base: '#FDE047', muzzle: '#FEFCE8', accent: '#312E81', detail: '#D97706' }
    ]
  },
  {
    id: 'hippopotamus',
    name: 'Hippopotamus',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'safari',
    tones: [
      { id: '0', name: 'River Slate', base: '#6C6A63', muzzle: '#9A968D', accent: '#F48FB1', detail: '#FFFDF7' },
      { id: '1', name: 'Plum Dusk', base: '#7B6D7E', muzzle: '#A899AB', accent: '#F48FB1', detail: '#FFFDF7' },
      { id: '2', name: 'Pebble Blue', base: '#647787', muzzle: '#93A5B5', accent: '#F9A8D4', detail: '#FFFDF7' },
      { id: '3', name: 'Amethyst Velvet', royal: true, auraColor: '#C084FC', base: '#A855F7', muzzle: '#F5F3FF', accent: '#FBBF24', detail: '#3B0764' }
    ]
  },
  {
    id: 'orange_cat',
    name: 'Orange Tabby Cat',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'feline',
    tones: [
      { id: '0', name: 'Marmalade', base: '#F29D38', muzzle: '#FFF5E6', accent: '#B45309', detail: '#F472B6' },
      { id: '1', name: 'Ginger Cream', base: '#F7BE73', muzzle: '#FFFFFF', accent: '#D97706', detail: '#F9A8D4' },
      { id: '2', name: 'Cinnamon', base: '#D97736', muzzle: '#FEF0DF', accent: '#92400E', detail: '#F472B6' },
      { id: '3', name: 'Sunburst Gold', royal: true, auraColor: '#FBBF24', base: '#FB923C', muzzle: '#FFF7ED', accent: '#D97706', detail: '#7C2D12' }
    ]
  },
  {
    id: 'shiba_inu',
    name: 'Shiba Inu',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'canine',
    tones: [
      { id: '0', name: 'Black & Tan', base: '#2D2E33', muzzle: '#F8F5EE', accent: '#D99B52', detail: '#18181B' },
      { id: '1', name: 'Red Sesame', base: '#D97D3A', muzzle: '#FFF8EE', accent: '#B45309', detail: '#27272A' },
      { id: '2', name: 'Cream Shiba', base: '#EFE4CE', muzzle: '#FFFFFF', accent: '#D4B48C', detail: '#27272A' },
      { id: '3', name: 'Imperial Gold-Cream', royal: true, auraColor: '#FDE047', base: '#F59E0B', muzzle: '#FFFBEB', accent: '#FDE68A', detail: '#78350F' }
    ]
  },
  {
    id: 'grey_cat',
    name: 'Grey Cat',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'feline',
    tones: [
      { id: '0', name: 'Silver Tabby', base: '#B2B6BC', muzzle: '#ECEEF1', accent: '#5B626B', detail: '#F4B6C2' },
      { id: '1', name: 'Russian Blue', base: '#7B8796', muzzle: '#C9D1DC', accent: '#475569', detail: '#F4B6C2' },
      { id: '2', name: 'Ash Charcoal', base: '#6E7278', muzzle: '#D4D6DA', accent: '#374151', detail: '#E8A5B5' },
      { id: '3', name: 'Silver Starlight', royal: true, auraColor: '#BAE6FD', base: '#CBD5E1', muzzle: '#F8FAFC', accent: '#38BDF8', detail: '#1E293B' }
    ]
  },
  {
    id: 'golden_monkey',
    name: 'Golden Monkey',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'primate',
    tones: [
      { id: '0', name: 'Golden Ochre', base: '#E49B32', muzzle: '#F7D8B5', accent: '#8E99A2', detail: '#5C3A21' },
      { id: '1', name: 'Saffron Brown', base: '#C67B35', muzzle: '#F3CCA4', accent: '#7C8790', detail: '#432818' },
      { id: '2', name: 'Honey Blonde', base: '#F0BC5E', muzzle: '#FCE6CB', accent: '#9CA3AF', detail: '#78350F' },
      { id: '3', name: '24K Celestial Gold', royal: true, auraColor: '#FDE047', base: '#FACC15', muzzle: '#FEF9C3', accent: '#B45309', detail: '#DC2626' }
    ]
  },
  {
    id: 'giraffe',
    name: 'Giraffe',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'safari',
    tones: [
      { id: '0', name: 'Savanna Patch', base: '#F6E6C9', muzzle: '#FFF9EE', accent: '#B86E2D', detail: '#5C3818' },
      { id: '1', name: 'Caramel Cream', base: '#F3D8A8', muzzle: '#FFF7E8', accent: '#9A5220', detail: '#4A2B12' },
      { id: '2', name: 'Ivory Bronze', base: '#FAF0DE', muzzle: '#FFFFFF', accent: '#C68443', detail: '#6B4226' },
      { id: '3', name: 'Royal Honey-Gold', royal: true, auraColor: '#FBBF24', base: '#FDE68A', muzzle: '#FFFBEB', accent: '#B45309', detail: '#78350F' }
    ]
  },
  {
    id: 'polar_bear',
    name: 'Polar Bear',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'arctic',
    tones: [
      { id: '0', name: 'Snow Ivory', base: '#F4F1EA', muzzle: '#FFFFFF', accent: '#1F2937', detail: '#DBEAFE' },
      { id: '1', name: 'Glacier Mist', base: '#E5EEF5', muzzle: '#F8FBFF', accent: '#1E293B', detail: '#93C5FD' },
      { id: '2', name: 'Warm Cream', base: '#EFE5D4', muzzle: '#FFFBF2', accent: '#292524', detail: '#FDE68A' },
      { id: '3', name: 'Glacier Diamond', royal: true, auraColor: '#7DD3FC', base: '#F0F9FF', muzzle: '#FFFFFF', accent: '#38BDF8', detail: '#0369A1' }
    ]
  },
  {
    id: 'giant_panda',
    name: 'Giant Panda',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'bear',
    tones: [
      { id: '0', name: 'Classic Bamboo', base: '#F6F4EF', muzzle: '#FFFFFF', accent: '#1F2124', detail: '#4ADE80' },
      { id: '1', name: 'Qinling Brown', base: '#F3EAE0', muzzle: '#FFFDF9', accent: '#6D4C3D', detail: '#86EFAC' },
      { id: '2', name: 'Ink Pearl', base: '#ECEFF4', muzzle: '#FFFFFF', accent: '#111827', detail: '#34D399' },
      { id: '3', name: 'Jade & Gold Imperial', royal: true, auraColor: '#34D399', base: '#F8FAFC', muzzle: '#ECFDF5', accent: '#065F46', detail: '#FBBF24' }
    ]
  },
  {
    id: 'spotted_seal',
    name: 'Spotted Seal',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'aquatic',
    tones: [
      { id: '0', name: 'Harbor Pearl', base: '#D8D6D0', muzzle: '#F7F6F2', accent: '#5A5E66', detail: '#1F2937' },
      { id: '1', name: 'Silver Mist', base: '#C2CDD6', muzzle: '#EFF4F8', accent: '#475569', detail: '#0F172A' },
      { id: '2', name: 'Sandy Seal', base: '#D9CFC1', muzzle: '#FAF6F0', accent: '#786C5E', detail: '#292524' },
      { id: '3', name: 'Aurora Pearl', royal: true, auraColor: '#A5F3FC', base: '#ECFEFF', muzzle: '#FFFFFF', accent: '#0EA5E9', detail: '#FBBF24' }
    ]
  },
  {
    id: 'sea_otter',
    name: 'Sea Otter',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'aquatic',
    tones: [
      { id: '0', name: 'Aqua Berry', base: '#38B6F0', muzzle: '#BAE6FD', accent: '#0284C7', detail: '#1E293B' },
      { id: '1', name: 'Mint Lagoon', base: '#2DD4BF', muzzle: '#CCFBF1', accent: '#0F766E', detail: '#1E293B' },
      { id: '2', name: 'Chestnut Otter', base: '#9A6B4C', muzzle: '#EED6C2', accent: '#5C3A24', detail: '#1E293B' },
      { id: '3', name: 'Bronze Champagne', royal: true, auraColor: '#FDBA74', base: '#D97706', muzzle: '#FEF3C7', accent: '#78350F', detail: '#FBBF24' }
    ]
  },
  {
    id: 'hamster',
    name: 'Hamster',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'rodent',
    tones: [
      { id: '0', name: 'Golden Honey', base: '#F0B348', muzzle: '#FFF9EB', accent: '#C27821', detail: '#F4A5B8' },
      { id: '1', name: 'Pudding Cream', base: '#F6D697', muzzle: '#FFFFFF', accent: '#D4A14E', detail: '#F9A8D4' },
      { id: '2', name: 'Cinnamon Puff', base: '#D9884A', muzzle: '#FFF4E8', accent: '#9A5423', detail: '#F4A5B8' },
      { id: '3', name: 'Honeycomb Pearl', royal: true, auraColor: '#FDE68A', base: '#FBBF24', muzzle: '#FFFBEB', accent: '#F472B6', detail: '#92400E' }
    ]
  },
  {
    id: 'eagle',
    name: 'Eagle',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'bird',
    tones: [
      { id: '0', name: 'Bald Eagle', base: '#F8FAFC', muzzle: '#FFFFFF', accent: '#F59E0B', detail: '#475569' },
      { id: '1', name: 'Golden Crown', base: '#FFFBEB', muzzle: '#FFFFFF', accent: '#FBBF24', detail: '#78350F' },
      { id: '2', name: 'Arctic Osprey', base: '#F1F5F9', muzzle: '#FFFFFF', accent: '#FB923C', detail: '#334155' },
      { id: '3', name: 'Sovereign Gold-Crest', royal: true, auraColor: '#FDE047', base: '#1E293B', muzzle: '#F8FAFC', accent: '#FBBF24', detail: '#0F172A' }
    ]
  },
  {
    id: 'penguin',
    name: 'Penguin',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'bird',
    limbType: 'bird',
    tones: [
      { id: '0', name: 'Emperor Tux', base: '#252932', muzzle: '#FFFFFF', accent: '#F59E0B', detail: '#FDE047' },
      { id: '1', name: 'Navy Chick', base: '#334155', muzzle: '#F8FAFC', accent: '#FB923C', detail: '#FDE68A' },
      { id: '2', name: 'Slate Rockhopper', base: '#3F4A56', muzzle: '#FFFFFF', accent: '#F97316', detail: '#FACC15' },
      { id: '3', name: 'Sapphire Tuxedo', royal: true, auraColor: '#60A5FA', base: '#1E3A8A', muzzle: '#F8FAFC', accent: '#FBBF24', detail: '#0EA5E9' }
    ]
  },
  {
    id: 'rabbit',
    name: 'Rabbit',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'rodent',
    limbType: 'paw',
    tones: [
      { id: '0', name: 'Caramel Lop', base: '#E2B887', muzzle: '#FFF9F0', accent: '#C6915B', detail: '#F4A5B8' },
      { id: '1', name: 'Snow Bunny', base: '#F8F6F2', muzzle: '#FFFFFF', accent: '#E2DDD5', detail: '#F9A8D4' },
      { id: '2', name: 'Mocha Mist', base: '#B5947B', muzzle: '#FAF3EB', accent: '#8C6B53', detail: '#F4A5B8' },
      { id: '3', name: 'Moonbeam Opal', royal: true, auraColor: '#F5D0FE', base: '#FAF5FF', muzzle: '#FFFFFF', accent: '#EC4899', detail: '#FBBF24' }
    ]
  },
  {
    id: 'red_panda',
    name: 'Red Panda',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'bear',
    limbType: 'paw',
    tones: [
      { id: '0', name: 'Autumn Rust', base: '#C85A32', muzzle: '#FFF7ED', accent: '#231F20', detail: '#EA8C55' },
      { id: '1', name: 'Maple Ginger', base: '#D97236', muzzle: '#FFFFFF', accent: '#2D2727', detail: '#F4A261' },
      { id: '2', name: 'Chestnut Ember', base: '#9E3E24', muzzle: '#FEF2E8', accent: '#18181B', detail: '#D97757' },
      { id: '3', name: 'Garnet & Gold', royal: true, auraColor: '#FB7185', base: '#BE123C', muzzle: '#FFF1F2', accent: '#FBBF24', detail: '#4C0519' }
    ]
  },
  {
    id: 'crocodile',
    name: 'Crocodile',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'reptile',
    limbType: 'reptile',
    tones: [
      { id: '0', name: 'Swamp Olive', base: '#8B9B5E', muzzle: '#D5D8B5', accent: '#4A572E', detail: '#F4B6C2' },
      { id: '1', name: 'Jade Gator', base: '#4E8B63', muzzle: '#B7DEC4', accent: '#285237', detail: '#F4B6C2' },
      { id: '2', name: 'Moss Bronze', base: '#7A7D4A', muzzle: '#CBC89D', accent: '#3F4222', detail: '#F4A5B8' },
      { id: '3', name: 'Imperial Jade', royal: true, auraColor: '#34D399', base: '#059669', muzzle: '#D1FAE5', accent: '#FBBF24', detail: '#064E3B' }
    ]
  },
  {
    id: 'chicken',
    name: 'Chicken',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'bird',
    limbType: 'bird',
    tones: [
      { id: '0', name: 'Snow White', base: '#F8FAFC', muzzle: '#FBBF24', accent: '#DC2626', detail: '#F59E0B' },
      { id: '1', name: 'Golden Bantam', base: '#F6D365', muzzle: '#F59E0B', accent: '#DC2626', detail: '#EA580C' },
      { id: '2', name: 'Silkie Cream', base: '#F3E8D2', muzzle: '#FBBF24', accent: '#E11D48', detail: '#D97706' },
      { id: '3', name: 'Golden Pheasant', royal: true, auraColor: '#FDE047', base: '#FEF3C7', muzzle: '#FFFFFF', accent: '#E11D48', detail: '#F59E0B' }
    ]
  },
  {
    id: 'brown_bear',
    name: 'Brown Bear',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'bear',
    limbType: 'paw',
    tones: [
      { id: '0', name: 'Cocoa Teddy', base: '#8B5A2B', muzzle: '#F3DEC0', accent: '#4A2C11', detail: '#F4A5B8' },
      { id: '1', name: 'Honey Grizzly', base: '#B57B45', muzzle: '#FAF0DC', accent: '#693E1B', detail: '#F4A5B8' },
      { id: '2', name: 'Caramel Cub', base: '#C68B59', muzzle: '#FFF5E6', accent: '#7C4A22', detail: '#F9A8D4' },
      { id: '3', name: 'Royal Bronze-Gold', royal: true, auraColor: '#F59E0B', base: '#B45309', muzzle: '#FEF3C7', accent: '#FBBF24', detail: '#451A03' }
    ]
  },
  {
    id: 'pig',
    name: 'Pig',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'safari',
    limbType: 'hoof',
    tones: [
      { id: '0', name: 'Blossom Pink', base: '#F4729E', muzzle: '#FBCFE8', accent: '#BE185D', detail: '#9D174D' },
      { id: '1', name: 'Peach Piglet', base: '#F9A8C2', muzzle: '#FFE4EE', accent: '#DB2777', detail: '#BE185D' },
      { id: '2', name: 'Spotted Truffle', base: '#F29BB2', muzzle: '#FCE7F3', accent: '#6B4226', detail: '#9D174D' },
      { id: '3', name: 'Rose-Gold Blossom', royal: true, auraColor: '#F9A8D4', base: '#FBCFE8', muzzle: '#FFF1F2', accent: '#D97706', detail: '#9D174D' }
    ]
  },
  {
    id: 'frog',
    name: 'Frog',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'reptile',
    limbType: 'frog',
    tones: [
      { id: '0', name: 'Spring Green', base: '#5CB82E', muzzle: '#ECFCCB', accent: '#365314', detail: '#FFFFFF' },
      { id: '1', name: 'Mint Treefrog', base: '#34D399', muzzle: '#ECFDF5', accent: '#065F46', detail: '#FFFFFF' },
      { id: '2', name: 'Golden Dart', base: '#EAB308', muzzle: '#FEF9C3', accent: '#1E293B', detail: '#FFFFFF' },
      { id: '3', name: 'Emerald Crown', royal: true, auraColor: '#4ADE80', base: '#10B981', muzzle: '#ECFDF5', accent: '#FBBF24', detail: '#065F46' }
    ]
  },
  {
    id: 'koala',
    name: 'Koala',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'marsupial',
    limbType: 'paw',
    tones: [
      { id: '0', name: 'Eucalyptus Grey', base: '#7A7E82', muzzle: '#E5E7EB', accent: '#1F2937', detail: '#F3F4F6' },
      { id: '1', name: 'Silver Gum', base: '#9CA3AF', muzzle: '#F3F4F6', accent: '#374151', detail: '#FFFFFF' },
      { id: '2', name: 'Misty Ash', base: '#64748B', muzzle: '#CBD5E1', accent: '#0F172A', detail: '#E2E8F0' },
      { id: '3', name: 'Silver Eucalyptus', royal: true, auraColor: '#A7F3D0', base: '#CBD5E1', muzzle: '#F8FAFC', accent: '#10B981', detail: '#FBBF24' }
    ]
  },
  {
    id: 'shark',
    name: 'Shark',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'aquatic',
    tones: [
      { id: '0', name: 'Ocean Sky', base: '#4AA8D8', muzzle: '#FFFFFF', accent: '#2577A3', detail: '#F87171' },
      { id: '1', name: 'Deep Steel', base: '#5B768E', muzzle: '#F8FAFC', accent: '#334155', detail: '#FB7185' },
      { id: '2', name: 'Lagoon Teal', base: '#2FA8B8', muzzle: '#FFFFFF', accent: '#0E7490', detail: '#F87171' },
      { id: '3', name: 'Cobalt Abyssal', royal: true, auraColor: '#38BDF8', base: '#1D4ED8', muzzle: '#EFF6FF', accent: '#BAE6FD', detail: '#FBBF24' }
    ]
  },
  {
    id: 'bee',
    name: 'Honey Bee',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'insect',
    limbType: 'paw',
    tones: [
      { id: '0', name: 'Sunny Honey', base: '#FACC15', muzzle: '#FEF9C3', accent: '#18181B', detail: '#FDE047' },
      { id: '1', name: 'Amber Bumble', base: '#F59E0B', muzzle: '#FEF3C7', accent: '#292524', detail: '#FBBF24' },
      { id: '2', name: 'Golden Pollinator', base: '#EAB308', muzzle: '#FFFBEB', accent: '#1E293B', detail: '#FEF08A' },
      { id: '3', name: 'Royal Honey-Diamond', royal: true, auraColor: '#FDE047', base: '#FACC15', muzzle: '#FEF9C3', accent: '#1E1B4B', detail: '#38BDF8' }
    ]
  },
  {
    id: 'parrot',
    name: 'Parrot',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'bird',
    limbType: 'bird',
    tones: [
      { id: '0', name: 'Emerald Amazon', base: '#16A34A', muzzle: '#BBF7D0', accent: '#F59E0B', detail: '#DC2626' },
      { id: '1', name: 'Scarlet Macaw', base: '#EF4444', muzzle: '#FEE2E2', accent: '#FBBF24', detail: '#2563EB' },
      { id: '2', name: 'Sky Budgie', base: '#0EA5E9', muzzle: '#E0F2FE', accent: '#FACC15', detail: '#10B981' },
      { id: '3', name: 'Prism Jewel', royal: true, auraColor: '#F472B6', base: '#0EA5E9', muzzle: '#FEF08A', accent: '#EC4899', detail: '#FBBF24' }
    ]
  },
  {
    id: 'cow',
    name: 'Milk Cow',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'mammal',
    limbType: 'hoof',
    tones: [
      { id: '0', name: 'Cream Dairy', base: '#F8FAFC', muzzle: '#F472B6', accent: '#1E293B', detail: '#FBCFE8' },
      { id: '1', name: 'Choco Holstein', base: '#FFFBEB', muzzle: '#F9A8D4', accent: '#78350F', detail: '#FDE68A' },
      { id: '2', name: 'Caramel Calf', base: '#FDE68A', muzzle: '#F472B6', accent: '#92400E', detail: '#FEF3C7' },
      { id: '3', name: 'Obsidian & Gold', royal: true, auraColor: '#FBBF24', base: '#F8FAFC', muzzle: '#FEF3C7', accent: '#1E293B', detail: '#F59E0B' }
    ]
  },
  {
    id: 'turtle',
    name: 'Turtle',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'reptile',
    limbType: 'reptile',
    tones: [
      { id: '0', name: 'Meadow Green', base: '#7CB342', muzzle: '#FEF08A', accent: '#C4A46B', detail: '#1B4332' },
      { id: '1', name: 'Jade Terrapin', base: '#2E7D32', muzzle: '#D9F99D', accent: '#92704A', detail: '#064E3B' },
      { id: '2', name: 'Golden Tortoise', base: '#A3B146', muzzle: '#FEF9C3', accent: '#D97706', detail: '#365314' },
      { id: '3', name: 'Jade & Gold Shell', royal: true, auraColor: '#34D399', base: '#10B981', muzzle: '#ECFDF5', accent: '#D97706', detail: '#064E3B' }
    ]
  },
  {
    id: 'deer',
    name: 'Deer',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'mammal',
    limbType: 'hoof',
    tones: [
      { id: '0', name: 'Autumn Stag', base: '#C87A46', muzzle: '#FDEBD0', accent: '#6E442A', detail: '#FFFBEB' },
      { id: '1', name: 'Fawn Cream', base: '#DFA06E', muzzle: '#FFF8EE', accent: '#7C4A2D', detail: '#FFFFFF' },
      { id: '2', name: 'Winter Reindeer', base: '#8D6E63', muzzle: '#EFEBE9', accent: '#4E342E', detail: '#FFFDF7' },
      { id: '3', name: 'Celestial Stag', royal: true, auraColor: '#FDE68A', base: '#D97706', muzzle: '#FFFBEB', accent: '#FBBF24', detail: '#78350F' }
    ]
  },
  {
    id: 'crab',
    name: 'Crab',
    tier: 'standard',
    min_level: 1,
    price: 40,
    category: 'aquatic',
    limbType: 'crab',
    tones: [
      { id: '0', name: 'Coral Red', base: '#E5482E', muzzle: '#FDBA74', accent: '#991B1B', detail: '#FDE047' },
      { id: '1', name: 'Sunset Orange', base: '#F97316', muzzle: '#FED7AA', accent: '#9A3412', detail: '#FEF08A' },
      { id: '2', name: 'Blue Swimmer', base: '#2563EB', muzzle: '#BAE6FD', accent: '#1E3A8A', detail: '#FDE047' },
      { id: '3', name: 'Ruby Coral-Gold', royal: true, auraColor: '#FB7185', base: '#E11D48', muzzle: '#FFE4E6', accent: '#FBBF24', detail: '#881337' }
    ]
  },
  {
    id: 'yellow_duck',
    name: 'Yellow Duck',
    tier: 'standard',
    min_level: 1,
    price: 30,
    category: 'bird',
    limbType: 'bird',
    tones: [
      { id: '0', name: 'Sunny Duckling', base: '#FACC15', muzzle: '#FEF08A', accent: '#F97316', detail: '#FEF9C3' },
      { id: '1', name: 'Honey Quack', base: '#FBBF24', muzzle: '#FDE68A', accent: '#EA580C', detail: '#FFFBEB' },
      { id: '2', name: 'Cream Mallard', base: '#FDE047', muzzle: '#FFFBEB', accent: '#FB923C', detail: '#FFFFFF' },
      { id: '3', name: 'Golden Ducat', royal: true, auraColor: '#FDE047', base: '#FACC15', muzzle: '#FEF9C3', accent: '#F97316', detail: '#FBBF24' }
    ]
  },
  {
    id: 'leopard_gecko',
    name: 'Leopard Gecko',
    tier: 'standard',
    min_level: 1,
    price: 50,
    category: 'reptile',
    limbType: 'reptile',
    tones: [
      { id: '0', name: 'Sunburst Gecko', base: '#F59E0B', muzzle: '#FEF3C7', accent: '#451A03', detail: '#FDE68A' },
      { id: '1', name: 'Tangerine Morph', base: '#FB923C', muzzle: '#FFEDD5', accent: '#3F2305', detail: '#FED7AA' },
      { id: '2', name: 'Moonlight Morph', base: '#E2E8F0', muzzle: '#F8FAFC', accent: '#334155', detail: '#CBD5E1' },
      { id: '3', name: 'Citrine Diamond', royal: true, auraColor: '#FDE047', base: '#FBBF24', muzzle: '#FEFCE8', accent: '#6D28D9', detail: '#F59E0B' }
    ]
  },
  {
    id: 'pug',
    name: 'Pug',
    tier: 'standard',
    min_level: 1,
    price: 75,
    category: 'canine',
    limbType: 'paw',
    tones: [
      { id: '0', name: 'Classic Fawn', base: '#DEC5A4', muzzle: '#2B2623', accent: '#3A322C', detail: '#C8A57E' },
      { id: '1', name: 'Silver Apricot', base: '#E7D6BE', muzzle: '#36302B', accent: '#574C43', detail: '#D4B895' },
      { id: '2', name: 'Midnight Black', base: '#333136', muzzle: '#1B1A1D', accent: '#4B4850', detail: '#524F58' },
      { id: '3', name: 'Champagne Royal', royal: true, auraColor: '#FDE68A', base: '#E7D3B8', muzzle: '#FFFBEB', accent: '#1E293B', detail: '#FBBF24' }
    ]
  },
  {
    id: 'lobster',
    name: 'Lobster',
    tier: 'standard',
    min_level: 1,
    price: 35,
    category: 'aquatic',
    limbType: 'claw',
    tones: [
      { id: '0', name: 'Crimson Reef', base: '#D91E2A', muzzle: '#EF4444', accent: '#27171A', detail: '#FB7185' },
      { id: '1', name: 'Royal Cobalt', base: '#1D4ED8', muzzle: '#3B82F6', accent: '#0F172A', detail: '#60A5FA' },
      { id: '2', name: 'Golden Amber', base: '#D97706', muzzle: '#F59E0B', accent: '#451A03', detail: '#FCD34D' },
      { id: '3', name: 'Imperial Vermilion', royal: true, auraColor: '#FB7185', base: '#DC2626', muzzle: '#FFE4E6', accent: '#FBBF24', detail: '#7F1D1D' }
    ]
  },
  {
    id: 'squid',
    name: 'Squid',
    tier: 'standard',
    min_level: 1,
    price: 35,
    category: 'aquatic',
    limbType: 'fin',
    tones: [
      { id: '0', name: 'Bubblegum Pink', base: '#F45D95', muzzle: '#FBD3E2', accent: '#BE185D', detail: '#FFFFFF' },
      { id: '1', name: 'Deep Violet', base: '#8B5CF6', muzzle: '#DDD6FE', accent: '#5B21B6', detail: '#FFFFFF' },
      { id: '2', name: 'Coral Peach', base: '#FB7185', muzzle: '#FFE4E6', accent: '#E11D48', detail: '#FFFFFF' },
      { id: '3', name: 'Cosmic Amethyst', royal: true, auraColor: '#C084FC', base: '#9333EA', muzzle: '#FAF5FF', accent: '#38BDF8', detail: '#FBBF24' }
    ]
  }
];

const TIER2_SKIN_IDS = new Set([
  'giant_panda', 'red_panda', 'sea_otter', 'polar_bear', 'eagle',
  'flamingo', 'rhinoceros', 'giraffe', 'shark', 'crocodile',
  'penguin', 'koala', 'deer', 'turtle', 'golden_monkey', 'leopard_gecko', 'pug'
]);

for (const skin of ANIMAL_SKINS) {
  if (skin.tier === 'standard') {
    const isT2 = TIER2_SKIN_IDS.has(skin.id);
    skin.rarity = isT2 ? 'tier2' : 'tier1';
    skin.price = isT2 ? 75 : 35;
  }
}

export const ANIMAL_SKIN_BY_ID = new Map(ANIMAL_SKINS.map((s) => [s.id, s]));
export function getAnimalLimbType(skin) {
  if (!skin) return 'paw';
  if (skin.limbType) return skin.limbType;
  if (skin.id === 'crab') return 'crab';
  if (['elephant', 'rhinoceros', 'hippopotamus', 'giraffe', 'pig', 'deer', 'cow'].includes(skin.id)) return 'hoof';
  if (skin.category === 'bird') return 'bird';
  if (skin.category === 'aquatic') return 'aquatic';
  if (skin.category === 'reptile') return 'reptile';
  return 'paw';
}
export const STANDARD_ANIMAL_SKINS = ANIMAL_SKINS.filter((s) => s.tier === 'standard');
export const TIER1_ANIMAL_SKINS = STANDARD_ANIMAL_SKINS.filter((s) => s.rarity === 'tier1');
export const TIER2_ANIMAL_SKINS = STANDARD_ANIMAL_SKINS.filter((s) => s.rarity === 'tier2');
export const TOP_TIER_ANIMAL_SKINS = ANIMAL_SKINS.filter((s) => s.tier === 'top');

export function pickStarterAnimalIds(count = 2) {
  const t1 = TIER1_ANIMAL_SKINS.map((s) => s.id);
  const t2 = TIER2_ANIMAL_SKINS.map((s) => s.id);
  const pick1 = t1[Math.floor(Math.random() * t1.length)];
  const pick2 = t2[Math.floor(Math.random() * t2.length)];
  if (count === 2 && pick1 && pick2) return [pick1, pick2];
  const pool = STANDARD_ANIMAL_SKINS.map((s) => s.id);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

/**
 * Deterministic permanent 2 Today's Special animal skins per student:
 * 1 unowned Tier 1 (30 Token) + 1 unowned Tier 2 (50 Token).
 */
export function getPermanentShopAnimalIds(studentId, starterOwnedSet = new Set()) {
  const seedStr = `perm:${studentId}`;
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const pickFrom = (arr) => {
    const unowned = arr.filter((s) => !starterOwnedSet.has(s.id)).map((s) => s.id);
    const pool = unowned.length > 0 ? unowned : arr.map((s) => s.id);
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return pool[h % pool.length];
  };
  return [pickFrom(TIER1_ANIMAL_SKINS), pickFrom(TIER2_ANIMAL_SKINS)].filter(Boolean);
}

/**
 * Daily 06:00 HKT per-player random 2 Today's Special animal skins:
 * 1 unowned Tier 1 + 1 unowned Tier 2, hashed by studentId + dayKey.
 */
export function getDailyShopAnimalIds(studentId, hkDayStr, ownedSet = new Set()) {
  const dayKey = hkDayStr || 'default';
  const seedStr = `${studentId}:${dayKey}:chemlab-daily-special`;
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  const pickFrom = (arr) => {
    const unowned = arr.filter((s) => !ownedSet.has(s.id)).map((s) => s.id);
    const pool = unowned.length > 0 ? unowned : arr.map((s) => s.id);
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return pool[h % pool.length];
  };
  return [pickFrom(TIER1_ANIMAL_SKINS), pickFrom(TIER2_ANIMAL_SKINS)].filter(Boolean);
}


export const ROYAL_TONE_ID = '3';
export const isRoyalAnimalTone = (toneId) => String(toneId) === ROYAL_TONE_ID;
