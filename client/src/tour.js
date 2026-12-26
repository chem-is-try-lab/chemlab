/**
 * Interactive step-by-step Game Tour for new users (and replayable from Settings).
 * Highlights each key HUD / Dock / 3D Lab element with a spotlight & concise guide card.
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

function buildTourSteps(role) {
  const isTeacher = role === 'teacher';
  const steps = [
    {
      selector: '[data-tour="hud-level"]',
      title: 'Level & EXP',
      text: 'Shows your current Chemistry Level and EXP progress. Earn EXP by completing experiments, answering questions, and helping classmates.'
    },
    {
      selector: '[data-tour="hud-coins"]',
      title: 'CHEM Coins',
      text: 'Your lab currency. Spend CHEM coins in the Shop on apparatus, chemicals, furniture, lab styles, and new Animal Skins.'
    }
  ];

  if (!isTeacher) {
    steps.push({
      selector: '[data-tour="hud-energy"]',
      title: 'Assist Energy',
      text: 'Used when assisting classmates on their lab benches (+1 recharges every 30 minutes, or tap here to refill).'
    });
  }

  steps.push({
    selector: null,
    title: isTeacher ? 'Your School Lab Bench' : 'Your 3D Lab Bench',
    text: isTeacher
      ? 'Tap any lab bench in your 3D room to Move it or Manage your Teacher Demonstration Experiment.'
      : 'Tap any Lab Bench in your 3D room to either Move it or Set Up / Show an Experiment. Tap the Sink to wash dirty glassware!'
  });

  if (isTeacher) {
    steps.push({
      selector: '[data-tour="dock-practice"]',
      title: 'Class Analytics & Stats',
      text: 'View student progress, 1st-try accuracy, and question weakness breakdown across your class.'
    });
  } else {
    steps.push({
      selector: '[data-tour="dock-practice"]',
      title: 'Daily Practice & Challenges',
      text: 'Answer your daily chemistry question and incoming classmate challenges to earn CHEM coins and EXP.'
    });
  }

  steps.push(
    {
      selector: '[data-tour="dock-shop"]',
      title: 'Lab Shop',
      text: 'Buy apparatus, chemicals, skill cards, furniture, wall decor, lab styles, and Animal Skins.'
    },
    {
      selector: '[data-tour="dock-decor"]',
      title: 'My Items & Look',
      text: 'Arrange furniture, rotate or withdraw placed items, and customize your 3D Animal Skin, coat, and accessories.'
    },
    {
      selector: '[data-tour="dock-visit"]',
      title: 'Visit Classmates & Teacher',
      text: isTeacher
        ? 'Visit student labs to check their setups and leave friendly notes.'
        : 'Visit classmates to assist their experiments (+20% bonus!) or challenge the Teacher Lab.'
    },
    {
      selector: '[data-tour="dock-quests"]',
      title: 'Quests & Daily Gift Box',
      text: 'Claim your Daily Check-In Gift Box (with a 10% chance for limited collectibles!) and complete daily quests.'
    },
    {
      selector: '[data-tour="hud-settings"]',
      title: 'Settings, Audio & Replay Tour',
      text: 'Adjust sound effects, background music, display name, or replay this Game Tour anytime.'
    }
  );

  return steps;
}

export function startGameTour({ username, role = 'student', force = false, onFinish } = {}) {
  if (typeof document === 'undefined') return;
  if (!force && hasCompletedTour(username)) {
    onFinish?.();
    return;
  }
  document.querySelector('.tour-overlay')?.remove();

  const rawSteps = buildTourSteps(role);
  // Filter out steps whose selector is not currently visible (unless selector is null for 3D canvas)
  const steps = rawSteps.filter((s) => {
    if (!s.selector) return true;
    const node = document.querySelector(s.selector);
    if (!node) return false;
    const r = node.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });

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
    markTourCompleted(username);
    onFinish?.();
  };

  const positionStep = () => {
    const step = steps[idx];
    if (!step) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const target = step.selector ? document.querySelector(step.selector) : null;

    let rect;
    if (target) {
      const r = target.getBoundingClientRect();
      const pad = 6;
      rect = {
        left: Math.max(4, r.left - pad),
        top: Math.max(4, r.top - pad),
        width: Math.min(vw - 8, r.width + pad * 2),
        height: Math.min(vh - 8, r.height + pad * 2)
      };
    } else {
      // Center 3D Lab spotlight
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

    card.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'tour-card-head';
    const badge = document.createElement('span');
    badge.className = 'badge amber';
    badge.textContent = `Guide · ${idx + 1} / ${steps.length}`;
    const skipBtn = document.createElement('button');
    skipBtn.type = 'button';
    skipBtn.className = 'tour-skip-btn';
    skipBtn.textContent = 'Skip Tour';
    skipBtn.onclick = finish;
    head.append(badge, skipBtn);

    const titleEl = document.createElement('strong');
    titleEl.className = 'tour-card-title';
    titleEl.textContent = step.title;

    const descEl = document.createElement('p');
    descEl.className = 'tour-card-desc';
    descEl.textContent = step.text;

    const actions = document.createElement('div');
    actions.className = 'tour-card-actions';
    if (idx > 0) {
      const backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'btn';
      backBtn.textContent = 'Back';
      backBtn.onclick = () => {
        idx -= 1;
        positionStep();
      };
      actions.appendChild(backBtn);
    }
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'btn primary';
    nextBtn.textContent = idx >= steps.length - 1 ? 'Start Playing!' : 'Next';
    nextBtn.onclick = () => {
      if (idx >= steps.length - 1) finish();
      else {
        idx += 1;
        positionStep();
      }
    };
    actions.appendChild(nextBtn);
    card.append(head, titleEl, descEl, actions);

    // Position card cleanly below or above spotlight without overflowing viewport
    const cardW = Math.min(340, vw - 24);
    card.style.width = `${cardW}px`;
    const cardH = card.offsetHeight || 168;
    const spaceBelow = vh - (rect.top + rect.height + 14);
    const top = spaceBelow >= cardH + 12
      ? rect.top + rect.height + 12
      : Math.max(12, rect.top - cardH - 12);
    const centerLeft = rect.left + rect.width / 2 - cardW / 2;
    const left = Math.max(12, Math.min(vw - cardW - 12, centerLeft));
    card.style.top = `${top}px`;
    card.style.left = `${left}px`;
  };

  window.addEventListener('resize', positionStep, { passive: true });
  requestAnimationFrame(positionStep);
}
