/**
 * Interactive step-by-step Game Tour for new users (and replayable from Settings).
 * Opens key inner pages (Shop, My Items & Look, Practice/Stats, Visit) with concise visual bullets.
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
  const isTeacher = role === 'teacher';
  const steps = [
    {
      selector: '[data-tour="hud-level"]',
      title: 'Top Bar · Level, Coins & Energy',
      bullets: [
        'Lv & EXP: Level up to unlock items',
        'CHEM Coins: Spend in Lab Shop',
        isTeacher ? 'Q&A: Browse full question bank' : 'Energy: Assist classmates (+1 / 30m)'
      ],
      enter: () => actions.closeDrawer?.()
    },
    {
      selector: null,
      title: isTeacher ? 'Your 3D School Lab' : 'Your 3D Lab Bench',
      bullets: isTeacher
        ? [
            'Tap Bench → Move or Manage Demo',
            'Tap Decor → Customize wall & floor colours',
            'Drag screen to rotate 3D camera'
          ]
        : [
            'Tap Bench → Set Up Experiment or Move',
            'Tap Sink → Wash dirty glassware',
            'Drag screen to rotate 3D camera'
          ],
      enter: () => actions.closeDrawer?.()
    },
    {
      selector: '.drawer',
      fallbackSelector: '[data-tour="dock-shop"]',
      title: 'Inside Shop · Gear & Skins',
      bullets: isTeacher
        ? [
            'Buy furniture, wall decor & lab gear',
            'Switch categories via top tabs'
          ]
        : [
            'Claim 2 Free Starter Apparatus',
            'Buy Chemicals, Furniture & Animal Skins',
            'Use Skill Cards to speed up setups'
          ],
      cardDock: 'bottom',
      enter: () => actions.openShop?.()
    },
    {
      selector: '.drawer',
      fallbackSelector: '[data-tour="dock-decor"]',
      title: 'Inside My Items & Look',
      bullets: [
        'Look: Switch 3D Animal Skins & Coats',
        'Placed / Inventory: Move, rotate or place items',
        isTeacher ? 'Styles: Adjust Teacher Lab colour palette' : 'Styles: Switch 6 free lab presets'
      ],
      cardDock: 'bottom',
      enter: () => actions.openLook?.()
    },
    {
      selector: '.drawer',
      fallbackSelector: '[data-tour="dock-practice"]',
      title: isTeacher ? 'Inside Class Analytics' : 'Inside Practice & Challenges',
      bullets: isTeacher
        ? [
            'Students: Check daily activity & EXP',
            'Weakness: Spot tough topics & accuracy'
          ]
        : [
            'Daily Practice: Quick concept questions',
            'Classmate Challenges: Reply to earn coins'
          ],
      cardDock: 'bottom',
      enter: () => actions.openPractice?.()
    },
    {
      selector: '.drawer',
      fallbackSelector: '[data-tour="dock-visit"]',
      title: 'Inside Visit · Classmates & Teacher',
      bullets: isTeacher
        ? [
            'Visit student labs & view setups',
            'Leave encouraging guestbook notes'
          ]
        : [
            'Assist setups → +20% bonus rewards',
            'Challenge Teacher → 2h cooldown timer',
            'Cheer & leave notes for classmates'
          ],
      cardDock: 'bottom',
      enter: () => actions.openVisit?.()
    },
    {
      selector: '[data-tour="hud-settings"]',
      title: 'Quests, Audio & Replay Tour',
      bullets: [
        'Quests: Open Daily Gift Box (10% limited!)',
        'Settings: Toggle SFX / Music & Replay Tour'
      ],
      enter: () => actions.closeDrawer?.()
    }
  ];

  return steps;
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
    badge.textContent = `Guide · ${idx + 1} / ${steps.length}`;
    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'tour-skip-btn';
    skipBtn.textContent = 'Skip';
    skipBtn.onclick = finish;
    head.append(badge, skipBtn);

    const titleEl = document.createElement('strong');
    titleEl.className = 'tour-card-title';
    titleEl.textContent = step.title;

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
    card.append(head, titleEl, ul, actionsRow);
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
      const pad = step.selector === '.drawer' ? 2 : 6;
      rect = {
        left: Math.max(4, r.left - pad),
        top: Math.max(4, r.top - pad),
        width: Math.min(vw - 8, r.width + pad * 2),
        height: Math.min(vh - 8, r.height + pad * 2)
      };
    } else {
      const boxW = Math.min(240, vw * 0.62);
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

    const cardW = Math.min(350, vw - 24);
    card.style.width = `${cardW}px`;
    const cardH = card.offsetHeight || 176;

    let top;
    if (step.cardDock === 'bottom') {
      top = Math.max(12, vh - cardH - 14);
    } else {
      const spaceBelow = vh - (rect.top + rect.height + 14);
      top = spaceBelow >= cardH + 12
        ? rect.top + rect.height + 12
        : Math.max(12, rect.top - cardH - 12);
    }
    const centerLeft = step.cardDock === 'bottom' ? (vw - cardW) / 2 : rect.left + rect.width / 2 - cardW / 2;
    const left = Math.max(12, Math.min(vw - cardW - 12, centerLeft));
    card.style.top = `${top}px`;
    card.style.left = `${left}px`;
  };

  const goTo = (nextIdx) => {
    idx = nextIdx;
    const step = steps[idx];
    try {
      step.enter?.();
    } catch {}
    renderStepContent(step);
    requestAnimationFrame(() => {
      positionStep();
      setTimeout(positionStep, 120);
    });
  };

  window.addEventListener('resize', positionStep, { passive: true });
  goTo(0);
}
