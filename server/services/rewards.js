/**
 * Single server-side source of truth for XP & CHEM Coin rewards.
 * Never trust client-supplied scores or difficulty multipliers.
 */

export const APPARATUS_TO_DIFFICULTY = {
  beaker: 'Basic',
  conical_flask: 'Moderate',
  volumetric_flask: 'Advanced'
};

export const DIFFICULTY_MULTIPLIER = {
  Basic: 1.0,
  Moderate: 1.5,
  Advanced: 2.167
};

export const STANDARD_BASE = {
  exp: 30,
  tokens: 12,
  extExp: 15,
  extTokens: 6
};

export function normalizeApparatus(apparatus) {
  if (apparatus === 'conical_flask' || apparatus === 'volumetric_flask') return apparatus;
  return 'beaker';
}

export function apparatusToDifficulty(apparatus) {
  return APPARATUS_TO_DIFFICULTY[normalizeApparatus(apparatus)];
}

export function trialDecay(trial) {
  const t = Math.max(1, Number(trial) || 1);
  if (t === 1) return 1.0;
  if (t === 2) return 0.6;
  if (t === 3) return 0.35;
  return 0.2;
}

/**
 * Standard Assist / Question reward scaled by difficulty, trial decay, and optional teacher bonus.
 */
export function computeAssistReward({ difficulty = 'Basic', trial = 1, isTeacherHost = false } = {}) {
  const diffMult = DIFFICULTY_MULTIPLIER[difficulty] ?? 1.0;
  const tMult = trialDecay(trial);
  const hostMult = isTeacherHost ? 1.25 : 1.0;
  const exp = Math.max(2, Math.round(STANDARD_BASE.exp * diffMult * tMult * hostMult));
  const tokens = Math.max(1, Math.round(STANDARD_BASE.tokens * diffMult * tMult * hostMult));
  return { exp, tokens, difficulty, diffMult };
}

/**
 * Follow-up (Extension) question reward on 1st-try correct main answer.
 */
export function computeExtensionReward({ difficulty = 'Basic', isTeacherHost = false, hits = 0, total = 1 } = {}) {
  if (total <= 0 || hits <= 0) return { exp: 0, tokens: 0 };
  const diffMult = DIFFICULTY_MULTIPLIER[difficulty] ?? 1.0;
  const hostMult = isTeacherHost ? 1.25 : 1.0;
  const ratio = Math.min(1, hits / total);
  const exp = Math.max(1, Math.round(STANDARD_BASE.extExp * diffMult * hostMult * ratio));
  const tokens = Math.max(1, Math.round(STANDARD_BASE.extTokens * diffMult * hostMult * ratio));
  return { exp, tokens };
}

/**
 * Self Practice reward: strictly 1/2 of Standard Basic reward (10 XP, 5 Coins on 1st try).
 */
export function computeSelfPracticeReward(trial = 1) {
  const tMult = trialDecay(trial);
  return {
    exp: Math.max(1, Math.round((STANDARD_BASE.exp / 2) * tMult)),
    tokens: Math.max(1, Math.round((STANDARD_BASE.tokens / 2) * tMult))
  };
}

/**
 * Visit Lab Cheer Classmates reward: strictly 1/5 of Standard Basic reward (4 XP, 2 Coins).
 */
export function computeCheerReward() {
  return {
    exp: Math.round(STANDARD_BASE.exp / 5),
    tokens: Math.round(STANDARD_BASE.tokens / 5)
  };
}
