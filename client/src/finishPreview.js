import {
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
