/**
 * Interactive step-by-step Game Tour for new users (and replayable from Settings).
 * Follows a per-item 2-beat flow:
 *   1) Spotlight the outer dock/HUD button first
 *   2) Click/open the page and spotlight key inner controls with designed key-point pills
 */

const TOUR_STORAGE_PREFIX = 'chemlab_tour_done_v1_';

export function hasCompletedTour(username) {
  if (!username) return true;
  try {
    return localStorage.getItem(`${TOUR_STORAGE_PREFIX}${username}`) === '1';
  } catch {
    return false;
  }
}

export function markTourCompleted(username) {
  if (!username) return;
  try {
    localStorage.setItem(`${TOUR_STORAGE_PREFIX}${username}`, '1');
  } catch {}
}

function buildTourSteps(role, actions = {}) {
  if (role === 'teacher') {
    return [
      {
        selector: '[data-tour="hud-level"]',
        subLabel: 'Step 1 · Top Bar',
        title: 'Teacher HUD & Q&A Bank',
        pills: ['Full HKDSE Q&A Bank', 'Class Overview'],
        bullets: [
          'Tap Q&A at top-right to browse all 2,200+ questions, answers & Challenge bank.',
          'Teacher accounts focus on class analytics, lab design & student mentoring.'
        ],
        enter: () => actions.closeDrawer?.()
      },
      {
        selector: null,
        subLabel: 'Step 2 · 3D Classroom',
        title: 'Your 3D School Chemistry Lab',
        pills: ['Demo Bench', 'Drag Camera'],
        bullets: [
          'Tap the central bench to manage your class demo experiment.',
          'Drag anywhere on the floor to walk or rotate the 3D camera.'
        ],
        enter: () => actions.closeDrawer?.()
      },
      {
        selector: '[data-tour="dock-practice"]',
        subLabel: 'Step 3 · Bottom Dock',
        title: 'Tool 1: Class Stats',
        pills: ['Student Activity', 'Weakness Analysis'],
        bullets: [
          'Tap Stats to monitor student attempts, accuracy, and daily progress.'
        ],
        enter: () => actions.closeDrawer?.()
      },
      {
        selector: '.drawer .tabs',
        fallbackSelector: '.drawer',
        subLabel: 'Step 4 · Inside Stats',
        title: 'Students & Weakness Tabs',
        pills: ['Per-Student EXP', 'Topic Accuracy'],
        bullets: [
          'Switch between Students and Weakness tabs to spot challenging HKDSE topics.'
        ],
        cardDock: 'bottom',
        enter: () => actions.openPractice?.()
      },
      {
        selector: '[data-tour="dock-shop"]',
        subLabel: 'Step 5 · Bottom Dock',
        title: 'Tool 2: Teacher Free Shop',
        pills: ['$0 All Items', 'No Level Lock'],
        bullets: [
          'All furniture, wall art, apparatus & skins are FREE and unlocked for Teacher.'
        ],
        enter: () => actions.closeDrawer?.()
      },
      {
        selector: '[data-tour="inner-shop-tabs"]',
        fallbackSelector: '.drawer',
        subLabel: 'Step 6 · Inside Shop',
        title: 'Browse Categories & Wall Art',
        pills: ['FREE · Teacher', 'Wall Posters & LED TV'],
        bullets: [
          'Switch pillars above to equip interactive LED TVs, posters, furniture & lab gear.'
        ],
        cardDock: 'bottom',
        enter: () => actions.openShop?.()
      },
      {
        selector: '[data-tour="dock-decor"]',
        subLabel: 'Step 7 · Bottom Dock',
        title: 'Tool 3: My Items & Look',
        pills: ['All 40 Animal Skins', 'Lab Colours'],
        bullets: [
          'Tap My Items to customize your Teacher avatar and decorate your school lab.'
        ],
        enter: () => actions.closeDrawer?.()
      },
      {
        selector: '.drawer .drawer-sticky-footer',
        fallbackSelector: '.drawer',
        subLabel: 'Step 8 · Inside My Items',
        title: 'Save Look & Customize Lab',
        pills: ['Sticky Save Look', 'Colour Palettes'],
        bullets: [
          'Preview any skin or lab colour, then tap the bright Save Look button at the bottom.'
        ],
        cardDock: 'top',
        enter: () => actions.openLook?.()
      },
      {
        selector: '[data-tour="dock-visit"]',
        subLabel: 'Step 9 · Bottom Dock',
        title: 'Tool 4: Visit Students',
        pills: ['Inspect Labs', 'Leave Notes'],
        bullets: [
          'Visit any student lab to view their setups and leave encouraging guestbook notes.'
        ],
        enter: () => actions.closeDrawer?.()
      },
      {
        selector: '[data-tour="hud-settings"]',
        subLabel: 'Step 10 · Settings',
        title: 'Password Resets & Replay Tour',
        pills: ['Student Resets', 'Audio & Replay'],
        bullets: [
          'Approve student password reset requests or replay this guide anytime from Settings.'
        ],
        enter: () => actions.closeDrawer?.()
      }
    ];
  }

  return [
    {
      selector: '[data-tour="hud-level"]',
      subLabel: 'Step 1 · Top Bar',
      title: 'Level, CHEM Coins & Energy',
      pills: ['Lv & EXP', 'CHEM Coins', 'Assist Energy'],
      bullets: [
        'Earn EXP & CHEM Coins from experiments and questions to unlock new gear.',
        'Energy refills +1 every 30 mins (max 4) for assisting classmates.'
      ],
      enter: () => actions.closeDrawer?.()
    },
    {
      selector: null,
      subLabel: 'Step 2 · 3D Lab',
      title: 'Your Personal 3D Lab',
      pills: ['Tap Bench = Experiment', 'Tap Sink = Wash'],
      bullets: [
        'Tap your Lab Bench to set up or check experiments. Wash dirty glassware at the Sink!',
        'Drag the screen to rotate the camera or tap the floor to walk.'
      ],
      enter: () => actions.closeDrawer?.()
    },
    {
      selector: '[data-tour="dock-practice"]',
      subLabel: 'Step 3 · Tool 1',
      title: 'Practice & Challenges',
      pills: ['Daily Practice', 'Classmate Challenges'],
      bullets: [
        'Tap Practice to answer quick HKDSE concepts and classmate challenges every day.'
      ],
      enter: () => actions.closeDrawer?.()
    },
    {
      selector: '.drawer .tab-btn, .drawer .card',
      fallbackSelector: '.drawer',
      subLabel: 'Step 4 · Inside Practice',
      title: 'Solve Questions for EXP & Coins',
      pills: ['1st-Try Bonus', 'No Repeats After Mastery'],
      bullets: [
        'Choose Daily Practice or reply to Challenges sent by classmates.',
        'Questions answered right on the 1st try are marked mastered!'
      ],
      cardDock: 'bottom',
      enter: () => actions.openPractice?.()
    },
    {
      selector: '[data-tour="dock-shop"]',
      subLabel: 'Step 5 · Tool 2',
      title: 'Lab Shop',
      pills: ['2 Free Starters', 'Skins & Wall Art'],
      bullets: [
        'Tap Shop to claim your 2 free starter apparatus and buy furniture, chemicals & skins.'
      ],
      enter: () => actions.closeDrawer?.()
    },
    {
      selector: '[data-tour="inner-shop-tabs"]',
      fallbackSelector: '.drawer',
      subLabel: 'Step 6 · Inside Shop',
      title: '3 Main Shop Categories',
      pills: ['Apparatus', 'Decoration', 'Appearance'],
      bullets: [
        'Switch between Apparatus, Room Decoration (including LED TV & Posters), and Animal Skins.'
      ],
      cardDock: 'bottom',
      enter: () => actions.openShop?.()
    },
    {
      selector: '.drawer .grid-cards .card',
      fallbackSelector: '.drawer',
      subLabel: 'Step 7 · Inside Shop',
      title: 'Preview & Claim Free Gear',
      pills: ['Live 3D Preview', 'Function Cards'],
      bullets: [
        'Tap any card to preview it in 3D above, then tap Claim Free or Buy.'
      ],
      cardDock: 'bottom',
      enter: () => actions.openShop?.()
    },
    {
      selector: '[data-tour="dock-decor"]',
      subLabel: 'Step 8 · Tool 3',
      title: 'My Items & Look',
      pills: ['Animal Skins', 'Place & Rotate'],
      bullets: [
        'Tap My Items to change your 3D character look, place furniture, or switch lab styles.'
      ],
      enter: () => actions.closeDrawer?.()
    },
    {
      selector: '[data-tour="inner-look-appearance"]',
      fallbackSelector: '.drawer .tabs',
      subLabel: 'Step 9 · Inside My Items',
      title: 'Customize 3D Look & Styles',
      pills: ['2 Starter Animal Skins', '8 Free Presets'],
      bullets: [
        'Switch between Appearance, Wardrobe, Inventory & Lab Styles tabs here.'
      ],
      cardDock: 'bottom',
      enter: () => actions.openLook?.()
    },
    {
      selector: '.drawer .drawer-sticky-footer',
      fallbackSelector: '.drawer',
      subLabel: 'Step 10 · Inside My Items',
      title: 'Tap Save Look to Apply',
      pills: ['Sticky Bottom Bar', 'Instant 3D Update'],
      bullets: [
        'After picking a skin, coat, or lab colour, tap the bright Save Look button at the bottom.'
      ],
      cardDock: 'top',
      enter: () => actions.openLook?.()
    },
    {
      selector: '[data-tour="dock-visit"]',
      subLabel: 'Step 11 · Tool 4',
      title: 'Visit Classmates & Teacher',
      pills: ['Assist = +20% Bonus', 'Challenge Teacher'],
      bullets: [
        'Tap Visit to tour classmates’ labs, assist their experiments, and challenge the Teacher!'
      ],
      enter: () => actions.closeDrawer?.()
    },
    {
      selector: '.drawer .card',
      fallbackSelector: '.drawer',
      subLabel: 'Step 12 · Inside Visit',
      title: 'Assist Setups & Leave Notes',
      pills: ['Beaker / Flask Difficulty', '2h Teacher Cooldown'],
      bullets: [
        'Pick Beaker (Basic), Conical (Moderate), or Volumetric (Advanced) when assisting.',
        'Challenge Teacher every 2 hours for extra EXP & CHEM Coins!'
      ],
      cardDock: 'bottom',
      enter: () => actions.openVisit?.()
    },
    {
      selector: '[data-tour="dock-quests"]',
      subLabel: 'Step 13 · Tool 5',
      title: 'Quests & Daily Gift Box',
      pills: ['Daily Gift (10% Limited!)', 'Daily Missions'],
      bullets: [
        'Tap Quests to open your Daily Gift Box and claim daily mission rewards.'
      ],
      enter: () => actions.closeDrawer?.()
    },
    {
      selector: '.drawer .card',
      fallbackSelector: '.drawer',
      subLabel: 'Step 14 · Ready to Play!',
      title: 'Daily Check-In & Settings',
      pills: ['Streak Bonus', 'Replay Guide in Settings'],
      bullets: [
        'Open your Daily Gift Box every day for coins, items & a 10% chance at Limited gear!',
        'Need a refresher later? Tap Settings (top-right gear) → Replay Game Tour.'
      ],
      cardDock: 'bottom',
      enter: () => actions.openQuests?.()
    }
  ];
}

export function startGameTour({ username, role = 'student', force = false, actions = {}, onFinish } = {}) {
  if (typeof document === 'undefined') return;
  if (!force && hasCompletedTour(username)) {
    onFinish?.();
    return;
  }
  document.querySelector('.tour-overlay')?.remove();

  const steps = buildTourSteps(role, actions);
  if (!steps.length) {
    markTourCompleted(username);
    onFinish?.();
    return;
  }

  let idx = 0;
  const overlay = document.createElement('div');
  overlay.className = 'tour-overlay';
  const spotlight = document.createElement('div');
  spotlight.className = 'tour-spotlight';
  const card = document.createElement('div');
  card.className = 'tour-card';
  overlay.append(spotlight, card);
  document.body.appendChild(overlay);

  const finish = () => {
    window.removeEventListener('resize', positionStep);
    overlay.remove();
    actions.closeDrawer?.();
    markTourCompleted(username);
    onFinish?.();
  };

  const renderStepContent = (step) => {
    card.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'tour-card-head';
    const badge = document.createElement('span');
    badge.className = 'badge amber';
    badge.textContent = `${idx + 1} / ${steps.length}`;
    const sub = document.createElement('span');
    sub.className = 'tour-sub-label';
    sub.textContent = step.subLabel || 'Lab Guide';
    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'tour-skip-btn';
    skipBtn.textContent = 'Skip';
    skipBtn.onclick = finish;
    head.append(badge, sub, skipBtn);

    const titleEl = document.createElement('strong');
    titleEl.className = 'tour-card-title';
    titleEl.textContent = step.title;

    card.append(head, titleEl);

    if (Array.isArray(step.pills) && step.pills.length > 0) {
      const pillsRow = document.createElement('div');
      pillsRow.className = 'tour-key-pills';
      for (const p of step.pills) {
        const span = document.createElement('span');
        span.className = 'tour-key-pill';
        span.textContent = p;
        pillsRow.appendChild(span);
      }
      card.appendChild(pillsRow);
    }

    const ul = document.createElement('ul');
    ul.className = 'tour-bullets';
    for (const line of step.bullets || []) {
      const li = document.createElement('li');
      li.className = 'tour-bullet';
      li.textContent = line;
      ul.appendChild(li);
    }

    const actionsRow = document.createElement('div');
    actionsRow.className = 'tour-card-actions';
    if (idx > 0) {
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'btn';
      backBtn.textContent = 'Back';
      backBtn.onclick = () => goTo(idx - 1);
      actionsRow.appendChild(backBtn);
    }
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'btn primary';
    nextBtn.textContent = idx >= steps.length - 1 ? 'Start Playing!' : 'Next';
    nextBtn.onclick = () => {
      if (idx >= steps.length - 1) finish();
      else goTo(idx + 1);
    };
    actionsRow.appendChild(nextBtn);
    card.append(ul, actionsRow);
  };

  const positionStep = () => {
    const step = steps[idx];
    if (!step) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let target = step.selector ? document.querySelector(step.selector) : null;
    if ((!target || target.getBoundingClientRect().width === 0) && step.fallbackSelector) {
      target = document.querySelector(step.fallbackSelector);
    }

    let rect;
    if (target && target.getBoundingClientRect().width > 0) {
      const r = target.getBoundingClientRect();
      const pad = target.classList?.contains('drawer') ? 2 : 6;
      rect = {
        left: Math.max(4, r.left - pad),
        top: Math.max(4, r.top - pad),
        width: Math.min(vw - 8, r.width + pad * 2),
        height: Math.min(vh - 8, r.height + pad * 2)
      };
    } else {
      const boxW = Math.min(260, vw * 0.65);
      const boxH = Math.min(180, vh * 0.28);
      rect = {
        left: (vw - boxW) / 2,
        top: (vh - boxH) / 2 - 20,
        width: boxW,
        height: boxH
      };
    }

    spotlight.style.left = `${rect.left}px`;
    spotlight.style.top = `${rect.top}px`;
    spotlight.style.width = `${rect.width}px`;
    spotlight.style.height = `${rect.height}px`;

    const cardW = Math.min(360, vw - 24);
    card.style.width = `${cardW}px`;
    const cardH = card.offsetHeight || 200;

    let top;
    if (step.cardDock === 'bottom') {
      top = Math.max(12, vh - cardH - 14);
    } else if (step.cardDock === 'top') {
      top = 14;
    } else {
      const spaceBelow = vh - (rect.top + rect.height + 14);
      top = spaceBelow >= cardH + 12
        ? rect.top + rect.height + 12
        : Math.max(12, rect.top - cardH - 12);
    }
    const centerLeft = (step.cardDock === 'bottom' || step.cardDock === 'top')
      ? (vw - cardW) / 2
      : rect.left + rect.width / 2 - cardW / 2;
    const left = Math.max(12, Math.min(vw - cardW - 12, centerLeft));
    card.style.left = `${left}px`;
    card.style.top = `${Math.max(10, Math.min(vh - cardH - 10, top))}px`;
  };

  const goTo = (nextIdx) => {
    idx = nextIdx;
    const step = steps[idx];
    step.enter?.();
    renderStepContent(step);
    requestAnimationFrame(() => {
      positionStep();
      setTimeout(positionStep, 120);
    });
  };

  window.addEventListener('resize', positionStep);
  goTo(0);
}
