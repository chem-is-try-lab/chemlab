import {
  FLOOR_COLOR_HEX,
  RUG_COLOR_HEX,
  WALL_COLOR_HEX,
  resolveFloorFinish,
  resolveRugFinish,
  resolveWallFinish
} from '../../config/gameRules.js';

function shade(hex, amt = 0) {
  const clean = String(hex || '#D4C4AA').replace('#', '');
  const full = clean.length === 3
    ? clean.split('').map((c) => c + c).join('')
    : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

function buildWallPatternDef(id, designId, hex) {
  const light = shade(hex, 22);
  const dark = shade(hex, -22);
  const deeper = shade(hex, -44);

  if (designId === 'mint_tile') {
    return `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse">
      <rect width="16" height="16" fill="${hex}"/>
      <path d="M16 0H0V16" fill="none" stroke="${light}" stroke-width="1.2"/>
    </pattern>`;
  }
  if (designId === 'vintage_brick') {
    return `<pattern id="${id}" width="24" height="16" patternUnits="userSpaceOnUse">
      <rect width="24" height="16" fill="${hex}"/>
      <path d="M0 8H24 M12 0V8 M0 8V16 M24 8V16" fill="none" stroke="${light}" stroke-width="1.3" opacity="0.72"/>
      <rect x="2" y="2" width="8" height="4" fill="${dark}" opacity="0.16"/>
      <rect x="14" y="10" width="8" height="4" fill="${dark}" opacity="0.14"/>
    </pattern>`;
  }
  if (designId === 'wainscot_panel') {
    return `<pattern id="${id}" width="28" height="96" patternUnits="userSpaceOnUse">
      <rect width="28" height="96" fill="${hex}"/>
      <rect x="0" y="54" width="28" height="42" fill="${dark}" opacity="0.45"/>
      <rect x="0" y="52" width="28" height="3" fill="${deeper}" opacity="0.55"/>
      <rect x="4" y="60" width="20" height="30" rx="2" fill="none" stroke="${light}" stroke-width="1.1" opacity="0.6"/>
    </pattern>`;
  }
  if (designId === 'starry_navy') {
    return `<pattern id="${id}" width="28" height="28" patternUnits="userSpaceOnUse">
      <rect width="28" height="28" fill="${hex}"/>
      <circle cx="6" cy="7" r="1.2" fill="#FFFFFF" opacity="0.72"/>
      <circle cx="20" cy="12" r="0.9" fill="#FFFFFF" opacity="0.55"/>
      <circle cx="13" cy="23" r="1.1" fill="#FFF3C4" opacity="0.68"/>
      <circle cx="24" cy="24" r="0.7" fill="#FFFFFF" opacity="0.45"/>
    </pattern>`;
  }
  if (designId === 'school_tile') {
    return `<pattern id="${id}" width="12" height="12" patternUnits="userSpaceOnUse">
      <rect width="12" height="12" fill="${hex}"/>
      <path d="M12 0H0V12" fill="none" stroke="${dark}" stroke-width="0.9" opacity="0.45"/>
    </pattern>`;
  }
  if (designId === 'hex_lab_tile') {
    return `<pattern id="${id}" width="24" height="21" patternUnits="userSpaceOnUse">
      <rect width="24" height="21" fill="${hex}"/>
      <polygon points="12,1 22,6 22,15 12,20 2,15 2,6" fill="none" stroke="${light}" stroke-width="1.2" opacity="0.78"/>
    </pattern>`;
  }
  if (designId === 'chalkboard_panel') {
    return `<pattern id="${id}" width="48" height="36" patternUnits="userSpaceOnUse">
      <rect width="48" height="36" fill="${hex}"/>
      <rect x="3" y="3" width="42" height="30" rx="2" fill="none" stroke="${deeper}" stroke-width="1.5"/>
      <path d="M9 14H27 M9 21H34" stroke="#FFFFFF" stroke-width="1" stroke-linecap="round" opacity="0.28"/>
    </pattern>`;
  }
  if (designId === 'cedar_shiplap') {
    return `<pattern id="${id}" width="32" height="10" patternUnits="userSpaceOnUse">
      <rect width="32" height="10" fill="${hex}"/>
      <line x1="0" y1="9.5" x2="32" y2="9.5" stroke="${deeper}" stroke-width="1" opacity="0.45"/>
      <line x1="0" y1="1" x2="32" y2="1" stroke="${light}" stroke-width="0.6" opacity="0.35"/>
    </pattern>`;
  }
  if (designId === 'botanical_mural') {
    return `<pattern id="${id}" width="28" height="28" patternUnits="userSpaceOnUse">
      <rect width="28" height="28" fill="${hex}"/>
      <ellipse cx="9" cy="10" rx="4.5" ry="2.2" transform="rotate(-28 9 10)" fill="${light}" opacity="0.5"/>
      <ellipse cx="20" cy="20" rx="4.2" ry="2" transform="rotate(26 20 20)" fill="${dark}" opacity="0.35"/>
    </pattern>`;
  }
  // cream_plaster or fallback
  return `<pattern id="${id}" width="20" height="20" patternUnits="userSpaceOnUse">
    <rect width="20" height="20" fill="${hex}"/>
  </pattern>`;
}

function buildFloorPatternDef(id, designId, hex, usePerspective = true) {
  const light = shade(hex, 22);
  const dark = shade(hex, -22);
  const deeper = shade(hex, -40);
  const xform = usePerspective ? ' patternTransform="skewX(-30) scale(1,0.6)"' : '';

  if (designId === 'warm_oak') {
    return `<pattern id="${id}" width="36" height="16" patternUnits="userSpaceOnUse"${xform}>
      <rect width="36" height="16" fill="${hex}"/>
      <path d="M0 8H36 M18 0V8 M6 8V16" fill="none" stroke="${deeper}" stroke-width="1" opacity="0.45"/>
      <rect x="1" y="1" width="16" height="6" fill="${light}" opacity="0.16"/>
    </pattern>`;
  }
  if (designId === 'checkered_tile') {
    return `<pattern id="${id}" width="20" height="20" patternUnits="userSpaceOnUse"${xform}>
      <rect width="20" height="20" fill="${hex}"/>
      <rect x="0" y="0" width="10" height="10" fill="${light}"/>
      <rect x="10" y="10" width="10" height="10" fill="${light}"/>
    </pattern>`;
  }
  if (designId === 'brick_tile') {
    return `<pattern id="${id}" width="24" height="14" patternUnits="userSpaceOnUse"${xform}>
      <rect width="24" height="14" fill="${hex}"/>
      <path d="M0 7H24 M12 0V7 M0 7V14" fill="none" stroke="${light}" stroke-width="1.3" opacity="0.7"/>
    </pattern>`;
  }
  if (designId === 'marble_tile') {
    return `<pattern id="${id}" width="28" height="28" patternUnits="userSpaceOnUse"${xform}>
      <rect width="28" height="28" fill="${light}"/>
      <path d="M28 0H0V28" fill="none" stroke="${dark}" stroke-width="1" opacity="0.4"/>
      <path d="M4 8 Q14 14 24 22" fill="none" stroke="${dark}" stroke-width="1" opacity="0.35"/>
    </pattern>`;
  }
  if (designId === 'hex_tile') {
    return `<pattern id="${id}" width="22" height="19" patternUnits="userSpaceOnUse"${xform}>
      <rect width="22" height="19" fill="${hex}"/>
      <polygon points="11,1 20,5 20,14 11,18 2,14 2,5" fill="none" stroke="${light}" stroke-width="1.2" opacity="0.75"/>
    </pattern>`;
  }
  if (designId === 'plush_carpet' || designId === 'woven_carpet' || designId === 'velvet_carpet') {
    return `<pattern id="${id}" width="12" height="12" patternUnits="userSpaceOnUse"${xform}>
      <rect width="12" height="12" fill="${hex}"/>
      <circle cx="3" cy="3" r="1" fill="${light}" opacity="0.35"/>
      <circle cx="9" cy="9" r="1" fill="${dark}" opacity="0.28"/>
    </pattern>`;
  }
  if (designId === 'honey_herringbone') {
    return `<pattern id="${id}" width="24" height="24" patternUnits="userSpaceOnUse"${xform}>
      <rect width="24" height="24" fill="${hex}"/>
      <path d="M0 12L12 0L24 12 M0 24L12 12L24 24" fill="none" stroke="${deeper}" stroke-width="1.2" opacity="0.5"/>
    </pattern>`;
  }
  if (designId === 'beige_stone') {
    return `<pattern id="${id}" width="40" height="28" patternUnits="userSpaceOnUse"${xform}>
      <rect width="40" height="28" fill="${hex}"/>
      <path d="M0 14H40 M20 0V14 M8 14V28" fill="none" stroke="${dark}" stroke-width="1.2" opacity="0.5"/>
    </pattern>`;
  }
  if (designId === 'terrazzo') {
    return `<pattern id="${id}" width="28" height="28" patternUnits="userSpaceOnUse"${xform}>
      <rect width="28" height="28" fill="${hex}"/>
      <polygon points="4,5 9,3 8,9" fill="#E07A5F" opacity="0.65"/>
      <polygon points="18,6 23,8 20,13" fill="#3D5A80" opacity="0.6"/>
      <polygon points="10,18 15,16 14,22" fill="#81B29A" opacity="0.7"/>
      <circle cx="23" cy="22" r="2.2" fill="${deeper}" opacity="0.55"/>
    </pattern>`;
  }
  if (designId === 'epoxy_lab') {
    return `<pattern id="${id}" width="44" height="32" patternUnits="userSpaceOnUse"${xform}>
      <rect width="44" height="32" fill="${hex}"/>
      <path d="M4 10L24 4" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" opacity="0.22"/>
    </pattern>`;
  }
  if (designId === 'slate_mosaic') {
    return `<pattern id="${id}" width="24" height="24" patternUnits="userSpaceOnUse"${xform}>
      <rect width="24" height="24" fill="${hex}"/>
      <path d="M24 0H0V24" fill="none" stroke="${deeper}" stroke-width="1" opacity="0.45"/>
      <polygon points="12,8 16,12 12,16 8,12" fill="${light}" opacity="0.6"/>
    </pattern>`;
  }
  if (designId === 'chevron_parquet') {
    return `<pattern id="${id}" width="24" height="16" patternUnits="userSpaceOnUse"${xform}>
      <rect width="24" height="16" fill="${hex}"/>
      <path d="M0 16L12 4L24 16 M0 8L12 -4L24 8" fill="none" stroke="${deeper}" stroke-width="1.2" opacity="0.5"/>
    </pattern>`;
  }
  return `<pattern id="${id}" width="20" height="20" patternUnits="userSpaceOnUse">
    <rect width="20" height="20" fill="${hex}"/>
  </pattern>`;
}

export function makeRoomFinishPreviewSvg(shell = {}) {
  const wallFin = resolveWallFinish(shell);
  const floorFin = resolveFloorFinish(shell);
  const rugFin = resolveRugFinish(shell);
  const wallArt = shell?.wallArt || 'periodic_classic';
  const baseboard = shade(wallFin.hex, -48);
  const leftWallShade = shade(wallFin.hex, -14);

  const wallDef = buildWallPatternDef('wPat', wallFin.design, wallFin.hex);
  const wallLeftDef = buildWallPatternDef('wPatL', wallFin.design, leftWallShade);
  const floorDef = buildFloorPatternDef('fPat', floorFin.design, floorFin.hex, true);

  let rugMarkup = '';
  if (rugFin.design !== 'none') {
    const rFill = rugFin.hex;
    const rTrim = shade(rFill, 26);
    if (rugFin.design === 'rose_braid') {
      rugMarkup = `<ellipse cx="195" cy="162" rx="64" ry="24" fill="${rFill}" stroke="${rTrim}" stroke-width="2.5"/>
        <ellipse cx="195" cy="162" rx="46" ry="16" fill="none" stroke="${rTrim}" stroke-width="1.8" opacity="0.8"/>
        <ellipse cx="195" cy="162" rx="26" ry="9" fill="none" stroke="${rTrim}" stroke-width="1.4" opacity="0.7"/>`;
    } else if (rugFin.design === 'sky_cloud') {
      rugMarkup = `<g fill="${rFill}" stroke="${rTrim}" stroke-width="1.8">
        <circle cx="165" cy="162" r="20"/><circle cx="195" cy="156" r="24"/>
        <circle cx="225" cy="162" r="20"/><circle cx="195" cy="168" r="21"/>
        <ellipse cx="195" cy="162" rx="46" ry="16" stroke="none"/>
      </g>`;
    } else {
      rugMarkup = `<ellipse cx="195" cy="162" rx="64" ry="23" fill="${rFill}" stroke="${rTrim}" stroke-width="2.5"/>`;
    }
  }

  let posterInner = '';
  if (wallArt === 'neon_molecules') {
    posterInner = `<rect x="192" y="47" width="66" height="44" rx="4" fill="#1E293B" stroke="#64748B" stroke-width="2"/>
      <line x1="210" y1="69" x2="225" y2="59" stroke="#38BDF8" stroke-width="2"/>
      <line x1="225" y1="59" x2="241" y2="71" stroke="#38BDF8" stroke-width="2"/>
      <circle cx="210" cy="69" r="4.5" fill="#F472B6"/>
      <circle cx="225" cy="59" r="5" fill="#38BDF8"/>
      <circle cx="241" cy="71" r="4.5" fill="#34D399"/>`;
  } else if (wallArt === 'botanical_lab') {
    posterInner = `<rect x="192" y="47" width="66" height="44" rx="4" fill="#ECFDF5" stroke="#2C7A66" stroke-width="2"/>
      <ellipse cx="225" cy="69" rx="14" ry="8" transform="rotate(-25 225 69)" fill="#34D399"/>
      <line x1="214" y1="76" x2="236" y2="62" stroke="#065F46" stroke-width="1.6"/>`;
  } else if (wallArt === 'dse_formulas') {
    posterInner = `<rect x="192" y="47" width="66" height="44" rx="4" fill="#FFFBEB" stroke="#B45309" stroke-width="2"/>
      <path d="M201 58H246 M201 67H238 M201 76H249" stroke="#78350F" stroke-width="2.2" stroke-linecap="round"/>`;
  } else {
    posterInner = `<rect x="192" y="47" width="66" height="44" rx="4" fill="#FFFDF8" stroke="#9C6B43" stroke-width="2"/>
      <g fill="#4F9D8B" opacity="0.85">
        <rect x="199" y="54" width="8" height="6"/><rect x="243" y="54" width="8" height="6"/>
        <rect x="199" y="62" width="52" height="6"/><rect x="199" y="70" width="52" height="6"/>
        <rect x="207" y="78" width="36" height="5" fill="#E59866"/>
      </g>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200">
    <defs>${wallDef}${wallLeftDef}${floorDef}</defs>
    <polygon points="0,0 90,30 90,125 0,172" fill="url(#wPatL)"/>
    <polygon points="90,30 320,30 320,125 90,125" fill="url(#wPat)"/>
    <polygon points="0,172 90,125 320,125 320,200 0,200" fill="url(#fPat)"/>
    <!-- Baseboards -->
    <polygon points="0,162 90,117 90,125 0,172" fill="${baseboard}"/>
    <rect x="90" y="117" width="230" height="8" fill="${baseboard}"/>
    <!-- Window on back wall -->
    <rect x="110" y="45" width="56" height="46" rx="3" fill="#BFE3F8" stroke="#5A3E2B" stroke-width="2.5"/>
    <line x1="138" y1="45" x2="138" y2="91" stroke="#5A3E2B" stroke-width="2"/>
    <line x1="110" y1="68" x2="166" y2="68" stroke="#5A3E2B" stroke-width="2"/>
    <!-- Poster -->
    ${posterInner}
    <!-- Rug -->
    ${rugMarkup}
    <!-- Corner edge line -->
    <line x1="90" y1="30" x2="90" y2="125" stroke="rgba(0,0,0,0.14)" stroke-width="1.5"/>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function makeSurfaceSwatchSvg(kind, designId, hex) {
  const def = kind === 'floor'
    ? buildFloorPatternDef('swPat', designId, hex, false)
    : buildWallPatternDef('swPat', designId, hex);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 80">
    <defs>${def}</defs>
    <rect width="240" height="80" fill="url(#swPat)"/>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function makeProceduralItemThumbSvg(item, variantId = '') {
  const v = item?.variants?.find((x) => x.variant_id === variantId) || item?.variants?.[0];
  const ov = v?.variantMaterialOverrides || {};
  const pri = ov.mat_primary?.color || '#334155';
  const acc = ov.mat_accent?.color || '#38BDF8';
  const liq = ov.mat_liquid?.color || '#34D399';
  let body = '';
  if (item?.item_id === 'led_screen') {
    body = `<rect x="14" y="24" width="92" height="62" rx="8" fill="${pri}" stroke="#1E293B" stroke-width="3"/><rect x="20" y="30" width="80" height="50" rx="4" fill="#0F172A"/><path d="M26 66 L44 48 L60 58 L78 38 L94 48" fill="none" stroke="${liq}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="78" cy="38" r="4" fill="${acc}"/><rect x="48" y="88" width="24" height="8" rx="3" fill="${acc}"/>`;
  } else if (item?.item_id === 'digital_balance') {
    body = `<rect x="26" y="34" width="68" height="34" rx="6" fill="#E0F2FE" stroke="#64748B" stroke-width="2.5"/><rect x="20" y="66" width="80" height="24" rx="6" fill="${pri}" stroke="#334155" stroke-width="2.5"/><rect x="38" y="60" width="44" height="6" rx="2" fill="${acc}"/><rect x="34" y="74" width="52" height="10" rx="3" fill="#0F172A"/><text x="60" y="82" text-anchor="middle" font-size="8" font-weight="bold" fill="${liq}">0.00g</text>`;
  } else if (item?.item_id === 'magnetic_stirrer') {
    body = `<rect x="22" y="70" width="76" height="24" rx="6" fill="${pri}" stroke="#334155" stroke-width="2.5"/><rect x="34" y="64" width="52" height="6" rx="2" fill="${acc}"/><path d="M44 26 H76 V62 H44 Z" fill="#F0F9FF" stroke="#334155" stroke-width="2.5"/><rect x="46" y="42" width="28" height="18" fill="${liq}" opacity="0.88"/><circle cx="38" cy="82" r="4" fill="${acc}"/><circle cx="82" cy="82" r="4" fill="${acc}"/>`;
  } else if (item?.item_id === 'smart_spectrometer') {
    body = `<rect x="18" y="54" width="84" height="38" rx="7" fill="${pri}" stroke="#334155" stroke-width="2.5"/><rect x="24" y="36" width="34" height="20" rx="4" fill="${acc}"/><rect x="64" y="44" width="32" height="22" rx="4" fill="#0F172A"/><path d="M68 60 Q76 46 84 56 T92 48" fill="none" stroke="${liq}" stroke-width="2.5"/>`;
  } else if (item?.item_id === 'glass_crystal_set') {
    body = `<rect x="18" y="86" width="84" height="10" rx="4" fill="${pri}"/><circle cx="44" cy="64" r="18" fill="#F0F9FF" stroke="#334155" stroke-width="2.5"/><path d="M27 66 A17 17 0 0 0 61 66 Z" fill="${liq}"/><rect x="39" y="34" width="10" height="14" fill="#F0F9FF" stroke="#334155" stroke-width="2"/><polygon points="78,36 94,84 62,84" fill="#F0F9FF" stroke="#334155" stroke-width="2.5"/><polygon points="78,56 90,82 66,82" fill="${liq}" opacity="0.9"/>`;
  } else if (item?.item_id === 'glass_gold_burette') {
    body = `<rect x="24" y="88" width="72" height="8" rx="3" fill="${pri}"/><rect x="32" y="20" width="6" height="68" fill="${pri}"/><rect x="66" y="18" width="10" height="46" rx="3" fill="#F0F9FF" stroke="#334155" stroke-width="2"/><rect x="68" y="32" width="6" height="28" fill="${liq}"/><path d="M56 70 H86 L82 88 H60 Z" fill="#F0F9FF" stroke="#334155" stroke-width="2"/><rect x="60" y="78" width="22" height="8" fill="${liq}"/>`;
  } else if (item?.item_id === 'neon_molecule_art') {
    body = `<rect x="14" y="24" width="92" height="68" rx="10" fill="${pri}" stroke="${acc}" stroke-width="3"/><polygon points="60,34 80,46 80,70 60,82 40,70 40,46" fill="none" stroke="${liq}" stroke-width="4"/><circle cx="60" cy="58" r="11" fill="none" stroke="${acc}" stroke-width="3"/><circle cx="60" cy="34" r="4" fill="${liq}"/><circle cx="80" cy="46" r="4" fill="${liq}"/><circle cx="80" cy="70" r="4" fill="${liq}"/>`;
  } else {
    body = `<rect x="22" y="16" width="76" height="88" rx="6" fill="${pri}" stroke="#334155" stroke-width="2.5"/><rect x="28" y="24" width="64" height="64" rx="3" fill="#E0F2FE" opacity="0.88"/><line x1="28" y1="48" x2="92" y2="48" stroke="${pri}" stroke-width="3"/><line x1="28" y1="70" x2="92" y2="70" stroke="${pri}" stroke-width="3"/><circle cx="46" cy="40" r="6" fill="${liq}"/><rect x="66" y="54" width="12" height="14" rx="2" fill="${acc}"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="16" fill="#F5EFE1"/>${body}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function makeFacialFeatureSvg(kind, id) {
  let inner = '';
  if (kind === 'eye') {
    const col = '#141820';
    if (id === 'cheerful') {
      inner = `<path d="M10 26 Q24 14 38 26" fill="none" stroke="${col}" stroke-width="3.5" stroke-linecap="round"/><circle cx="38" cy="24" r="2.2" fill="#F472B6"/>`;
    } else if (id === 'crescent') {
      inner = `<path d="M10 27 Q24 15 38 27" fill="none" stroke="${col}" stroke-width="3.8" stroke-linecap="round"/>`;
    } else if (id === 'sleepy') {
      inner = `<ellipse cx="24" cy="27" rx="10.5" ry="6" fill="${col}"/><path d="M10 21 L38 21" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round"/><circle cx="27" cy="25" r="2" fill="#fff"/>`;
    } else if (id === 'starry') {
      inner = `<ellipse cx="24" cy="24" rx="10.5" ry="11" fill="${col}"/><polygon points="27,16 28.5,19.5 32,21 28.5,22.5 27,26 25.5,22.5 22,21 25.5,19.5" fill="#fff"/><circle cx="20" cy="28" r="2" fill="#fff"/>`;
    } else if (id === 'calm') {
      inner = `<ellipse cx="24" cy="25" rx="11" ry="6.5" fill="${col}"/><path d="M11 22 Q24 17 37 22" fill="none" stroke="#141820" stroke-width="2.5" stroke-linecap="round"/><circle cx="27" cy="23" r="2" fill="#fff"/>`;
    } else if (id === 'scholar') {
      inner = `<ellipse cx="24" cy="25" rx="9.5" ry="9" fill="${col}"/><path d="M12 19 L36 21" fill="none" stroke="${col}" stroke-width="2.6" stroke-linecap="round"/><circle cx="27" cy="22" r="2.5" fill="#fff"/>`;
    } else if (id === 'curious') {
      inner = `<circle cx="24" cy="24" r="11.5" fill="${col}"/><circle cx="28" cy="20" r="3.5" fill="#fff"/><circle cx="20" cy="28" r="1.8" fill="#fff"/>`;
    } else {
      inner = `<ellipse cx="24" cy="24" rx="10" ry="10.5" fill="${col}"/><circle cx="27.5" cy="20" r="3.2" fill="#fff"/><circle cx="21" cy="27" r="1.5" fill="#fff"/>`;
    }
  } else if (kind === 'brow') {
    if (id === 'classic') inner = `<path d="M9 26 L39 24" fill="none" stroke="#3B2820" stroke-width="3.6" stroke-linecap="round"/>`;
    else if (id === 'bold') inner = `<path d="M9 26 Q24 21 39 24" fill="none" stroke="#1F1510" stroke-width="5.8" stroke-linecap="round"/>`;
    else if (id === 'gentle') inner = `<path d="M9 28 Q24 17 39 26" fill="none" stroke="#3B2820" stroke-width="3.2" stroke-linecap="round"/>`;
    else if (id === 'angled') inner = `<path d="M9 28 L25 18 L39 24" fill="none" stroke="#2D1E16" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`;
    else if (id === 'thin') inner = `<path d="M10 25 Q24 21 38 25" fill="none" stroke="#4A3528" stroke-width="2" stroke-linecap="round"/>`;
    else inner = `<path d="M9 26 Q24 19 39 25" fill="none" stroke="#3B2820" stroke-width="3" stroke-linecap="round"/>`;
  } else if (kind === 'ear') {
    const stud = id === 'pearl_stud'
      ? `<circle cx="24" cy="31" r="4" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2"/>`
      : id === 'gold_hoop'
        ? `<circle cx="24" cy="32" r="4.5" fill="none" stroke="#F59E0B" stroke-width="2.4"/>`
        : '';
    inner = `<path d="M18 14 C14 14 13 24 16 32 C18 37 25 38 28 33 C31 27 30 14 23 14 Z" fill="#F6D2BE" stroke="#C0865E" stroke-width="1.8"/><path d="M21 19 C19 21 19 27 23 29" fill="none" stroke="#C0865E" stroke-width="1.6" stroke-linecap="round"/>${stud}`;
  } else if (kind === 'mouth') {
    if (id === 'grin') inner = `<path d="M10 21 Q24 35 38 21 Z" fill="#F43F5E" stroke="#9F1239" stroke-width="2" stroke-linejoin="round"/><path d="M14 22 L34 22" stroke="#fff" stroke-width="2.5"/>`;
    else if (id === 'cat') inner = `<path d="M11 23 Q17.5 31 24 23 Q30.5 31 37 23" fill="none" stroke="#B4535A" stroke-width="3" stroke-linecap="round"/>`;
    else if (id === 'serene') inner = `<path d="M14 25 L34 25" fill="none" stroke="#B4535A" stroke-width="3" stroke-linecap="round"/>`;
    else inner = `<path d="M12 22 Q24 33 36 22" fill="none" stroke="#B4535A" stroke-width="3.2" stroke-linecap="round"/>`;
  } else if (kind === 'nose') {
    if (id === 'petite') inner = `<circle cx="24" cy="26" r="3.2" fill="#E5A98A" stroke="#C0865E" stroke-width="1.5"/>`;
    else if (id === 'bridge') inner = `<path d="M24 13 L24 28 Q24 32 28 31" fill="none" stroke="#C0865E" stroke-width="2.4" stroke-linecap="round"/>`;
    else inner = `<ellipse cx="24" cy="25" rx="5" ry="4" fill="#E5A98A" stroke="#C0865E" stroke-width="1.6"/>`;
  }
  return `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${inner}</svg>`)}`;
}

const STYLE_ACCENT_HEX = {
  classic: '#7A4520',
  greenhouse: '#4CA868',
  cleanroom: '#64748B',
  apothecary: '#8C3E27',
  observatory: '#4F46E5',
  marine: '#0284C7',
  gold_vault: '#F59E0B',
  copper_earth: '#C8734A',
  nordic_glass: '#64748B',
  kyoto_zen: '#EC4899',
  cyber_quantum: '#06B6D4',
  art_deco: '#FBBF24',
  steampunk_brass: '#D97706',
  crystal_cavern: '#A855F7',
  paris_atelier: '#3B82F6',
  aurora_ice: '#22D3EE'
};

export function makeStarterStylePreviewSvg(styleObj) {
  const id = styleObj?.id || 'classic';
  const s = styleObj?.shell_style || {};
  const wallHex = WALL_COLOR_HEX[s.wallColor] || '#D4C4AA';
  const floorHex = FLOOR_COLOR_HEX[s.floorColor] || '#9D683A';
  const rugHex = RUG_COLOR_HEX[s.rugColor] || '#68A18D';
  const trimHex = STYLE_ACCENT_HEX[id] || '#267F68';
  const bx = Math.round(16 + ((styleObj?.benchPose?.x ?? 4) / 10) * 148);
  const by = Math.round(78 + ((styleObj?.benchPose?.z ?? 3) / 10) * 34);
  const cx = Math.round(16 + ((styleObj?.cupboardPose?.x ?? 1) / 10) * 150);
  const tx = Math.round(16 + ((styleObj?.tapPose?.x ?? 8) / 10) * 150);

  let arch = '';
  if (id === 'classic' || id === 'apothecary') {
    arch = `<rect x="20" y="0" width="8" height="70" fill="${trimHex}" opacity="0.65"/><rect x="172" y="0" width="8" height="70" fill="${trimHex}" opacity="0.65"/>`;
  } else if (id === 'greenhouse' || id === 'nordic_glass') {
    arch = `<rect x="18" y="8" width="164" height="28" rx="4" fill="#E0F2FE" opacity="0.55" stroke="${trimHex}" stroke-width="2"/><line x1="65" y1="8" x2="65" y2="36" stroke="${trimHex}" stroke-width="2"/><line x1="135" y1="8" x2="135" y2="36" stroke="${trimHex}" stroke-width="2"/>`;
  } else if (id === 'gold_vault' || id === 'art_deco' || id === 'aurora_ice') {
    arch = `<path d="M44 68 A56 50 0 0 1 156 68" fill="none" stroke="${trimHex}" stroke-width="4"/>`;
  } else if (id === 'cyber_quantum' || id === 'crystal_cavern') {
    arch = `<polygon points="100,12 118,22 118,44 100,54 82,44 82,22" fill="none" stroke="${trimHex}" stroke-width="3"/><line x1="18" y1="8" x2="182" y2="8" stroke="${trimHex}" stroke-width="3"/>`;
  } else if (id === 'kyoto_zen') {
    arch = `<rect x="16" y="14" width="38" height="46" fill="#FAF3E3" stroke="${trimHex}" stroke-width="2"/><rect x="146" y="14" width="38" height="46" fill="#FAF3E3" stroke="${trimHex}" stroke-width="2"/>`;
  } else if (id === 'steampunk_brass' || id === 'copper_earth') {
    arch = `<line x1="0" y1="14" x2="200" y2="14" stroke="${trimHex}" stroke-width="5"/><circle cx="38" cy="30" r="10" fill="none" stroke="${trimHex}" stroke-width="3"/><circle cx="162" cy="30" r="10" fill="none" stroke="${trimHex}" stroke-width="3"/>`;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 130">
    <rect width="200" height="76" fill="${wallHex}"/>
    <rect y="68" width="200" height="8" fill="${trimHex}"/>
    <rect y="76" width="200" height="54" fill="${floorHex}"/>
    ${arch}
    <ellipse cx="100" cy="105" rx="46" ry="15" fill="${rugHex}" stroke="${trimHex}" stroke-width="2"/>
    <rect x="64" y="18" width="72" height="36" rx="4" fill="#1F3B32" stroke="${trimHex}" stroke-width="3"/>
    <rect x="${cx}" y="34" width="26" height="44" rx="3" fill="${trimHex}" stroke="#fff" stroke-width="1.2"/>
    <rect x="${tx}" y="52" width="16" height="26" rx="3" fill="#CBD5E1" stroke="${trimHex}" stroke-width="1.5"/>
    <rect x="${bx}" y="${by}" width="38" height="18" rx="4" fill="${trimHex}" stroke="#fff" stroke-width="1.5"/>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
