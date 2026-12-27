const SVG_NS = 'http://www.w3.org/2000/svg';

const PATHS = {
  flask: [
    ['path', { d: 'M9 3h6' }],
    ['path', { d: 'M10 3v5.2l-4.9 8.4A2 2 0 0 0 6.8 20h10.4a2 2 0 0 0 1.7-3.4L14 8.2V3' }],
    ['path', { d: 'M7.5 14h9' }]
  ],
  flame: [
    ['path', { d: 'M12 3c.6 3-1.8 4.6-2 7-.1 1.3.7 2.4 2 2.4 1.6 0 2.5-1.5 2.1-3.3 1.9 1.2 3.2 3.3 3.2 5.4A5.3 5.3 0 0 1 12 20a5.3 5.3 0 0 1-5.3-5.3c0-3.1 2.2-6 5.3-11.7Z' }]
  ],
  bubbles: [
    ['circle', { cx: '8.5', cy: '15.5', r: '3.5' }],
    ['circle', { cx: '16.5', cy: '10.5', r: '2.5' }],
    ['circle', { cx: '13', cy: '5.5', r: '1.7' }]
  ],
  video: [
    ['rect', { x: '3', y: '6', width: '13', height: '12', rx: '2' }],
    ['path', { d: 'm16 10 5-3v10l-5-3Z' }]
  ],
  play: [
    ['polygon', { points: '6 4 20 12 6 20 6 4' }]
  ],
  rotate: [
    ['path', { d: 'M3 12a9 9 0 1 0 3-6.7L3 8' }],
    ['path', { d: 'M3 3v5h5' }]
  ],
  move: [
    ['polyline', { points: '5 9 2 12 5 15' }],
    ['polyline', { points: '9 5 12 2 15 5' }],
    ['polyline', { points: '15 19 12 22 9 19' }],
    ['polyline', { points: '19 9 22 12 19 15' }],
    ['line', { x1: '2', y1: '12', x2: '22', y2: '12' }],
    ['line', { x1: '12', y1: '2', x2: '12', y2: '22' }]
  ],
  shop: [
    ['path', { d: 'M6 8h12l1 12H5L6 8Z' }],
    ['path', { d: 'M9 8V6a3 3 0 0 1 6 0v2' }]
  ],
  decor: [
    ['rect', { x: '3', y: '3', width: '7', height: '7', rx: '1.5' }],
    ['rect', { x: '14', y: '3', width: '7', height: '7', rx: '1.5' }],
    ['rect', { x: '3', y: '14', width: '7', height: '7', rx: '1.5' }],
    ['rect', { x: '14', y: '14', width: '7', height: '7', rx: '1.5' }]
  ],
  users: [
    ['circle', { cx: '9', cy: '8', r: '3.2' }],
    ['path', { d: 'M3.5 19a5.5 5.5 0 0 1 11 0' }],
    ['circle', { cx: '16.5', cy: '9.5', r: '2.3' }],
    ['path', { d: 'M15.5 19a4.5 4.5 0 0 1 5-4.3' }]
  ],
  award: [
    ['circle', { cx: '12', cy: '9', r: '5' }],
    ['path', { d: 'M9 13.5 8 21l4-2.2L16 21l-1-7.5' }]
  ],
  coin: [
    ['circle', { cx: '12', cy: '12', r: '8.5' }],
    ['path', { d: 'M12 7.5v9' }],
    ['path', { d: 'M14.5 9.8a2.5 2.5 0 0 0-5 0c0 1.4 1.3 1.9 2.5 2.2s2.5.8 2.5 2.2a2.5 2.5 0 0 1-5 0' }]
  ],
  check: [
    ['polyline', { points: '5 12.5 10 17.5 19 7' }]
  ],
  x: [
    ['path', { d: 'M18 6 6 18' }],
    ['path', { d: 'm6 6 12 12' }]
  ],
  heart: [
    ['path', { d: 'M12 20s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.4-7 10-7 10Z' }]
  ],
  'heart-filled': [
    ['path', { d: 'M12 20s-7-4.6-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.4-7 10-7 10Z', fill: 'currentColor' }]
  ],
  wave: [
    ['path', { d: 'M18 11V6a1.5 1.5 0 0 0-3 0v4' }],
    ['path', { d: 'M15 10V4.5a1.5 1.5 0 0 0-3 0V10' }],
    ['path', { d: 'M12 10V5.5a1.5 1.5 0 0 0-3 0V12' }],
    ['path', { d: 'M9 12v-1.5a1.5 1.5 0 0 0-3 0V14a6 6 0 0 0 12 0v-3Z' }]
  ],
  sparkles: [
    ['path', { d: 'm12 3 1.7 4.3L18 9l-4.3 1.7L12 15l-1.7-4.3L6 9l4.3-1.7Z' }],
    ['path', { d: 'm19 15 .8 2 .2.1 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8Z' }]
  ],
  zap: [
    ['polygon', { points: '13 2 4 14 11 14 10 22 20 10 13 10 13 2' }]
  ],
  leaf: [
    ['path', { d: 'M19 4C10 4 5 9 5 17c0 1.2.3 2.2.8 3 4.8-.5 9.2-2.7 11.7-7.2A13 13 0 0 0 19 4Z' }],
    ['path', { d: 'M5 19c3-3 7-6 11-9' }]
  ],
  eye: [
    ['path', { d: 'M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z' }],
    ['circle', { cx: '12', cy: '12', r: '2.5' }]
  ],
  'volume-on': [
    ['polygon', { points: '4 9 9 9 14 5 14 19 9 15 4 15 4 9' }],
    ['path', { d: 'M17.5 8.5a5 5 0 0 1 0 7' }],
    ['path', { d: 'M19.8 6a8.5 8.5 0 0 1 0 12' }]
  ],
  bell: [
    ['path', { d: 'M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9' }],
    ['path', { d: 'M13.73 21a2 2 0 0 1-3.46 0' }]
  ],
  'volume-off': [
    ['polygon', { points: '4 9 9 9 14 5 14 19 9 15 4 15 4 9' }],
    ['path', { d: 'm17 9 5 6' }],
    ['path', { d: 'm22 9-5 6' }]
  ],
  settings: [
    ['circle', { cx: '12', cy: '12', r: '3' }],
    ['path', { d: 'M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.79 1 1.44 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z' }]
  ],
  door: [
    ['path', { d: 'M5 20V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v15' }],
    ['path', { d: 'M3 20h18' }],
    ['circle', { cx: '14.5', cy: '12', r: '1' }]
  ],
  grad: [
    ['path', { d: 'm2 10 10-5 10 5-10 5-10-5Z' }],
    ['path', { d: 'M6 12.2v4.6c0 1.2 2.7 2.4 6 2.4s6-1.2 6-2.4v-4.6' }]
  ],
  film: [
    ['rect', { x: '3', y: '5', width: '18', height: '14', rx: '2' }],
    ['path', { d: 'M7 5v14' }],
    ['path', { d: 'M17 5v14' }],
    ['path', { d: 'M3 9.5h4' }],
    ['path', { d: 'M3 14.5h4' }],
    ['path', { d: 'M17 9.5h4' }],
    ['path', { d: 'M17 14.5h4' }]
  ],
  cupboard: [
    ['rect', { x: '4', y: '3', width: '16', height: '18', rx: '2' }],
    ['path', { d: 'M4 9h16' }],
    ['path', { d: 'M4 15h16' }],
    ['path', { d: 'M12 15v6' }]
  ],
  gift: [
    ['rect', { x: '3', y: '8', width: '18', height: '4', rx: '1' }],
    ['path', { d: 'M5 12v8a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-8' }],
    ['path', { d: 'M12 8v13' }],
    ['path', { d: 'M12 8c-1.5-3-5-3-5-1s3.5 1 5 1Z' }],
    ['path', { d: 'M12 8c1.5-3 5-3 5-1s-3.5 1-5 1Z' }]
  ],
  clock: [
    ['circle', { cx: '12', cy: '12', r: '9' }],
    ['polyline', { points: '12 7 12 12 15.5 14' }]
  ],
  droplet: [
    ['path', { d: 'M12 3s6.5 6.8 6.5 11.2a6.5 6.5 0 0 1-13 0C5.5 9.8 12 3 12 3Z' }]
  ],
  beaker: [
    ['path', { d: 'M6 4h12' }],
    ['path', { d: 'M7 4v14a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2V4' }],
    ['path', { d: 'M7 13h10' }]
  ]
};

/**
 * Render a clean 1.75px stroke inline SVG icon element.
 */
export function svgIcon(name, size = 16, cls = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', cls ? `ui-icon ${cls}` : 'ui-icon');

  const shapes = PATHS[name] || PATHS.flask;
  for (const [tag, attrs] of shapes) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      node.setAttribute(k, v);
    }
    svg.appendChild(node);
  }
  return svg;
}

/**
 * Build a span containing an SVG icon + crisp label text (zero raw emoji strings).
 */
export function iconLabel(iconName, text, size = 15) {
  const wrap = document.createElement('span');
  wrap.className = 'icon-label';
  wrap.appendChild(svgIcon(iconName, size));
  if (text !== undefined && text !== null && text !== '') {
    const span = document.createElement('span');
    span.textContent = String(text);
    wrap.appendChild(span);
  }
  return wrap;
}

/**
 * Custom CHEM Coin logo SVG: hexagonal golden medallion with embossed Erlenmeyer flask emblem.
 */
export function chemCoinIcon(size = 18) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 28 28');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'chem-coin-logo');
  svg.innerHTML =
    '<defs>' +
    '<linearGradient id="chemGoldRim" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0%" stop-color="#FFE68C"/>' +
    '<stop offset="52%" stop-color="#F2A92C"/>' +
    '<stop offset="100%" stop-color="#B96A12"/>' +
    '</linearGradient>' +
    '<linearGradient id="chemGoldCore" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="#FFF2B8"/>' +
    '<stop offset="100%" stop-color="#E7941D"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<polygon points="14,1.5 24.8,7.7 24.8,20.3 14,26.5 3.2,20.3 3.2,7.7" fill="url(#chemGoldRim)" stroke="#8F4C08" stroke-width="1.2"/>' +
    '<polygon points="14,4.3 22.4,9.1 22.4,18.9 14,23.7 5.6,18.9 5.6,9.1" fill="url(#chemGoldCore)" stroke="#FFF7D4" stroke-width="0.8"/>' +
    '<path d="M11.6 8.2h4.8M12.5 8.2v4.3l-3.4 5.5a1.2 1.2 0 0 0 1 1.8h7.8a1.2 1.2 0 0 0 1-1.8l-3.4-5.5V8.2" fill="none" stroke="#7A3E06" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M10.1 16.5h7.8l1 1.6a0.8 0.8 0 0 1-.7 1.2H9.8a0.8 0.8 0 0 1-.7-1.2l1-1.6Z" fill="#2CB598"/>' +
    '<circle cx="19.5" cy="7.5" r="1.15" fill="#FFFFFF" opacity="0.9"/>';
  return svg;
}

const DOCK_THEMES = {
  practice: {
    bg1: '#34D399',
    bg2: '#059669',
    rim: '#047857',
    art: '<path d="M12.5 7.5h7M14 7.5v4.8l-4 6.7a1.8 1.8 0 0 0 1.5 2.7h9a1.8 1.8 0 0 0 1.5-2.7l-4-6.7V7.5" fill="#E6FFFA" stroke="#064E3B" stroke-width="1.6" stroke-linejoin="round"/><path d="M11.6 17.5h8.8l1 1.7a1 1 0 0 1-.8 1.5h-9.2a1 1 0 0 1-.8-1.5l1-1.7Z" fill="#FBBF24"/><circle cx="15" cy="14" r="1.1" fill="#10B981"/><circle cx="17.5" cy="12" r="0.9" fill="#34D399"/>'
  },
  stats: {
    bg1: '#60A5FA',
    bg2: '#2563EB',
    rim: '#1D4ED8',
    art: '<rect x="8.5" y="16" width="3.5" height="6.5" rx="1.2" fill="#FDE047" stroke="#1E3A8A" stroke-width="1.2"/><rect x="14.2" y="12" width="3.5" height="10.5" rx="1.2" fill="#6EE7B7" stroke="#1E3A8A" stroke-width="1.2"/><rect x="20" y="8.5" width="3.5" height="14" rx="1.2" fill="#FFFFFF" stroke="#1E3A8A" stroke-width="1.2"/><path d="M9 12.5 15 8.5 22 6.5" fill="none" stroke="#FDE047" stroke-width="1.7" stroke-linecap="round"/>'
  },
  shop: {
    bg1: '#FBBF24',
    bg2: '#D97706',
    rim: '#B45309',
    art: '<path d="M9.5 11.5h13l1.2 10.5a1.5 1.5 0 0 1-1.5 1.7H9.8a1.5 1.5 0 0 1-1.5-1.7l1.2-10.5Z" fill="#FFFBEB" stroke="#78350F" stroke-width="1.6" stroke-linejoin="round"/><path d="M12.5 11.5V9.5a3.5 3.5 0 0 1 7 0v2" fill="none" stroke="#78350F" stroke-width="1.7" stroke-linecap="round"/><circle cx="16" cy="17.2" r="2.3" fill="#F59E0B" stroke="#78350F" stroke-width="1.1"/>'
  },
  decor: {
    bg1: '#F472B6',
    bg2: '#DB2777',
    rim: '#9D174D',
    art: '<rect x="8" y="8.5" width="7" height="7" rx="1.8" fill="#FFF1F2" stroke="#831843" stroke-width="1.3"/><rect x="17" y="8.5" width="7" height="7" rx="1.8" fill="#FDE68A" stroke="#831843" stroke-width="1.3"/><rect x="8" y="17.5" width="7" height="7" rx="1.8" fill="#A7F3D0" stroke="#831843" stroke-width="1.3"/><rect x="17" y="17.5" width="7" height="7" rx="1.8" fill="#BAE6FD" stroke="#831843" stroke-width="1.3"/>'
  },
  history: {
    bg1: '#38BDF8',
    bg2: '#0284C7',
    rim: '#0369A1',
    art: '<rect x="9.5" y="7.5" width="13" height="16.5" rx="2.2" fill="#F0F9FF" stroke="#0C4A6E" stroke-width="1.5"/><path d="M12.5 12h7M12.5 15.8h5M12.5 19.6l2 2 4-4.2" fill="none" stroke="#0284C7" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>'
  },
  visit: {
    bg1: '#A78BFA',
    bg2: '#7C3AED',
    rim: '#5B21B6',
    art: '<circle cx="13" cy="12" r="3.2" fill="#FEF3C7" stroke="#4C1D95" stroke-width="1.3"/><path d="M7.5 22.5a5.5 5.5 0 0 1 11 0" fill="#DDD6FE" stroke="#4C1D95" stroke-width="1.4" stroke-linecap="round"/><circle cx="20.5" cy="13.2" r="2.4" fill="#FBCFE8" stroke="#4C1D95" stroke-width="1.2"/><path d="M18.2 22.5a4.5 4.5 0 0 1 6.3-3.6" fill="none" stroke="#FFFFFF" stroke-width="1.6" stroke-linecap="round"/>'
  },
  quests: {
    bg1: '#FB923C',
    bg2: '#EA580C',
    rim: '#9A3412',
    art: '<polygon points="16,7 18.8,12.5 24.8,13.4 20.4,17.6 21.5,23.5 16,20.6 10.5,23.5 11.6,17.6 7.2,13.4 13.2,12.5" fill="#FEF08A" stroke="#7C2D12" stroke-width="1.4" stroke-linejoin="round"/>'
  }
};

export function energyLogoIcon(size = 18) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 28 28');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'energy-logo-icon');
  svg.innerHTML =
    '<defs>' +
    '<linearGradient id="energyCoreGrad" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0%" stop-color="#38BDF8"/>' +
    '<stop offset="52%" stop-color="#0EA5E9"/>' +
    '<stop offset="100%" stop-color="#10B981"/>' +
    '</linearGradient>' +
    '<linearGradient id="energyBoltGrad" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0%" stop-color="#FEF9C3"/>' +
    '<stop offset="55%" stop-color="#FDE047"/>' +
    '<stop offset="100%" stop-color="#F59E0B"/>' +
    '</linearGradient>' +
    '</defs>' +
    '<path d="M14 1.6 24.4 6.4v7.4c0 6-4.4 10.7-10.4 12.6C8 24.5 3.6 19.8 3.6 13.8V6.4L14 1.6Z" fill="url(#energyCoreGrad)" stroke="#0369A1" stroke-width="1.3" stroke-linejoin="round"/>' +
    '<path d="M14 3.6 22.3 7.5v5.8c0 4.8-3.4 8.7-8.3 10.4-4.9-1.7-8.3-5.6-8.3-10.4V7.5L14 3.6Z" fill="none" stroke="#E0F2FE" stroke-width="0.9" opacity="0.72"/>' +
    '<polygon points="15.4,5.4 8.6,15 13.4,15 11.8,22.4 19.6,12.2 14.6,12.2" fill="url(#energyBoltGrad)" stroke="#92400E" stroke-width="0.95" stroke-linejoin="round"/>' +
    '<circle cx="19.6" cy="7.6" r="1.25" fill="#FFFFFF" opacity="0.92"/>';
  return svg;
}

export function dockIcon(name, size = 24) {
  const th = DOCK_THEMES[name] || DOCK_THEMES.practice;
  const gid = `dockG_${name}`;
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', 'dock-color-icon');
  svg.innerHTML =
    `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${th.bg1}"/><stop offset="100%" stop-color="${th.bg2}"/></linearGradient></defs>` +
    `<rect x="1.5" y="1.5" width="29" height="29" rx="9.5" fill="url(#${gid})" stroke="${th.rim}" stroke-width="1.4"/>` +
    `<rect x="3.2" y="3.2" width="25.6" height="12" rx="7" fill="#FFFFFF" opacity="0.22"/>` +
    th.art;
  return svg;
}

export function homeColorIcon(size = 20) {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', '0 0 28 28');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML =
    '<path d="M3.5 13 14 4.2 24.5 13" fill="none" stroke="#EA580C" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M6 12.2V23a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 22 23V12.2L14 5.5 6 12.2Z" fill="#FEF3C7" stroke="#B45309" stroke-width="1.4" stroke-linejoin="round"/>' +
    '<rect x="11.2" y="15.8" width="5.6" height="8.7" rx="1.1" fill="#0D9488" stroke="#065F46" stroke-width="1.1"/>' +
    '<rect x="8" y="11.2" width="3.2" height="3.2" rx="0.6" fill="#38BDF8" stroke="#0369A1" stroke-width="0.9"/>' +
    '<rect x="16.8" y="11.2" width="3.2" height="3.2" rx="0.6" fill="#38BDF8" stroke="#0369A1" stroke-width="0.9"/>';
  return svg;
}
