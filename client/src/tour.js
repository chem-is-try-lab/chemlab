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
      fallbackSelector: '[data-tour="hud-pill"]',
      subLabel: 'Step 1 · Top Bar',
      title: 'Level & Experience',
      pills: ['Lv.1–20', 'EXP Bar'],
      bullets: [
        'Earn EXP from practice questions, lab assists & quests to level up and unlock new benches and top-tier skins.'
      ],
      enter: () => actions.closeDrawer?.()
    },
    {
      selector: '[data-tour="hud-coins"]',
      fallbackSelector: '[data-tour="hud-pill"]',
      subLabel: 'Step 2 · Top Bar',
      title: 'CHEM Coins',
      pills: ['Currency', 'Shop & Refills'],
      bullets: [
        'Spend CHEM Coins in the Shop for furniture, wall art, animal skins, or instant Energy refills.'
      ],
      enter: () => actions.closeDrawer?.()
    },
    {
      selector: '[data-tour="hud-energy"]',
      fallbackSelector: '[data-tour="hud-pill"]',
      subLabel: 'Step 3 · Top Bar',
      title: 'Assist Energy',
      pills: ['Max 4 Energy', '1 Coin / 10m Refill'],
      bullets: [
        'Each classmate lab assist uses 1 Energy (+1 recovers every 30m). Tap Energy anytime to refill with Coins.'
      ],
      enter: () => actions.closeDrawer?.()
    },
    {
      selector: '[data-tour="dock-practice"]',
      interactive: true,
      subLabel: 'Step 4 · Try Tapping',
      title: 'Tap Practice Below',
      pills: ['Daily Questions', 'Classmate Challenges'],
      bullets: [
        'Tap the glowing Practice button to open live HKDSE questions.'
      ],
      enter: () => actions.closeDrawer?.()
    },
    {
      selector: '.drawer-body',
      fallbackSelector: '.drawer',
      subLabel: 'Step 5 · Live Practice',
      title: 'Answer & Unlock Hints',
      pills: ['1st-Try Mastery', 'Hints on Retry'],
      bullets: [
        'Pick A–D on the live question card for EXP & Coins; wrong tries unlock Hints below.'
      ],
      cardDock: 'bottom',
      enter: () => actions.openPractice?.()
    },
    {
      selector: '[data-tour="dock-shop"]',
      interactive: true,
      subLabel: 'Step 6 · Try Tapping',
      title: 'Tap Shop Below',
      pills: ['2 Free Starters', 'Skins & Wall Art'],
      bullets: [
        'Tap the glowing Shop button to browse Furniture, Art & Animal Skins.'
      ],
      enter: () => actions.closeDrawer?.()
    },
    {
      selector: '[data-tour="inner-shop-tabs"]',
      fallbackSelector: '.drawer',
      interactive: true,
      subLabel: 'Step 7 · Live Shop',
      title: 'Browse Categories',
      pills: ['Apparatus', 'Decoration', 'Animal Skins'],
      bullets: [
        'Tap any category tab to switch items, or tap Next to continue.'
      ],
      cardDock: 'bottom',
      enter: () => actions.openShop?.()
    },
    {
      selector: '[data-tour="dock-decor"]',
      interactive: true,
      subLabel: 'Step 8 · Try Tapping',
      title: 'Tap My Items Below',
      pills: ['Place & Move', 'Wear Owned Skins'],
      bullets: [
        'Tap My Items to arrange owned furniture, Lab Styles & skins.'
      ],
      enter: () => actions.closeDrawer?.()
    },
    {
      selector: '.drawer .tabs',
      fallbackSelector: '.drawer',
      subLabel: 'Step 9 · Live My Items',
      title: 'Decorate & Save Look',
      pills: ['Inventory & Placed', 'Save Look'],
      bullets: [
        'Place items in your 3D lab or switch looks, then tap Save Look.'
      ],
      cardDock: 'bottom',
      enter: () => actions.openLook?.()
    },
    {
      selector: '[data-tour="dock-visit"]',
      interactive: true,
      subLabel: 'Step 10 · Try Tapping',
      title: 'Tap Visit Below',
      pills: ['Teacher & Classmates', 'Assist = +20%'],
      bullets: [
        'Tap Visit to tour Teacher & classmates’ labs.'
      ],
      enter: () => actions.closeDrawer?.()
    },
    {
      selector: '[data-tour="visit-teacher-card"]',
      fallbackSelector: '.drawer-body',
      subLabel: 'Step 11 · Visit Drawer',
      title: 'Enter Teacher’s Lab',
      pills: ['Faculty Lab', 'Assist 1/day + 2h Challenge'],
      bullets: [
        'Tap Visit Teacher at the top of the Visit drawer to tour the Teacher’s demonstration lab.'
      ],
      cardDock: 'bottom',
      enter: () => actions.openVisit?.()
    },
    {
      selector: '[data-tour="visit-top-bar"]',
      fallbackSelector: '.visit-banner',
      subLabel: 'Step 12 · Inside Teacher’s Lab',
      title: 'Visit Action Bar',
      pills: ['Assist · Cheer · Note', 'Challenge · Home'],
      bullets: [
        'Use the top bar to Assist setups, Cheer the host, leave a Lab Note, take a Challenge, or return Home.'
      ],
      cardDock: 'bottom',
      enter: () => actions.enterTeacherLabForTour?.()
    },
    {
      selector: '.bench-float-badge.visit-assist-ready',
      fallbackSelector: '.visit-action-pointer',
      subLabel: 'Step 13 · Assist Setup',
      title: 'Tap the Bench Setup Badge',
      pills: ['+20% Coins & EXP', '1 Assist / Day'],
      bullets: [
        'Look for the glowing Assist Setup badge above the bench (or pointer above the host) and tap it to help!'
      ],
      cardDock: 'bottom'
    },
    {
      selector: '.drawer-body',
      fallbackSelector: '.drawer',
      subLabel: 'Step 14 · Live Assist Lab',
      title: 'Answer Assist Question',
      pills: ['HKDSE Question', 'Instant Reward'],
      bullets: [
        'Pick A–D to solve the Teacher’s lab question and earn bonus EXP & CHEM Coins.'
      ],
      cardDock: 'bottom',
      enter: () => actions.openTeacherAssistForTour?.()
    },
    {
      selector: '[data-tour="dock-quests"]',
      interactive: true,
      subLabel: 'Step 15 · Try Tapping',
      title: 'Tap Quests Below',
      pills: ['5-Day Golden Gift', 'Daily Missions'],
      bullets: [
        'Tap Quests to open your Daily Gift Box & claim rewards (Day 5 unlocks a Golden Gift!).'
      ],
      enter: async () => {
        await actions.exitTourVisitIfNeeded?.();
        actions.closeDrawer?.();
      }
    },
    {
      selector: '[data-tour="hud-settings"]',
      fallbackSelector: '.drawer',
      subLabel: 'Step 16 · Ready!',
      title: 'You’re All Set',
      pills: ['Replay in Settings', 'Have Fun!'],
      bullets: [
        'Tap Settings anytime to adjust audio or replay this interactive tour.'
      ],
      enter: () => actions.closeDrawer?.()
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
  let cleanupInteractive = null;
  const overlay = document.createElement('div');
  overlay.className = 'tour-overlay';
  const spotlight = document.createElement('div');
  spotlight.className = 'tour-spotlight';
  const tapHint = document.createElement('span');
  tapHint.className = 'tour-tap-hint';
  tapHint.textContent = 'Tap here';
  tapHint.hidden = true;
  spotlight.appendChild(tapHint);
  const card = document.createElement('div');
  card.className = 'tour-card';
  overlay.append(spotlight, card);
  document.body.appendChild(overlay);

  const finish = () => {
    cleanupInteractive?.();
    cleanupInteractive = null;
    window.removeEventListener('resize', positionStep);
    overlay.remove();
    actions.closeDrawer?.();
    actions.exitTourVisitIfNeeded?.();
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

    const isInteractive = Boolean(step.interactive && target && target.getBoundingClientRect().width > 0);
    overlay.classList.toggle('is-interactive', isInteractive);
    spotlight.classList.toggle('interactive', isInteractive);
    tapHint.hidden = !isInteractive;

    cleanupInteractive?.();
    cleanupInteractive = null;
    if (isInteractive && target) {
      const expectedIdx = idx;
      const onTargetClick = () => {
        setTimeout(() => {
          if (idx === expectedIdx && idx < steps.length - 1) {
            goTo(idx + 1);
          }
        }, 160);
      };
      target.addEventListener('click', onTargetClick, { once: true });
      cleanupInteractive = () => target.removeEventListener('click', onTargetClick);
    }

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
      setTimeout(positionStep, 350);
    });
  };

  window.addEventListener('resize', positionStep);
  goTo(0);
}
