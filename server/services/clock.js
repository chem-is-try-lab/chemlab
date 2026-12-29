import { examDate as DEFAULT_EXAM_DATE, zone as DEFAULT_ZONE } from '../../config/gameConfig.js';

const MS_PER_DAY = 86_400_000;
export const GAME_DAY_OFFSET_SEC = 6 * 3600; // Daily reset at 06:00 HKT

/**
 * Format Unix seconds as YYYY-MM-DD game day in Asia/Hong_Kong timezone (resets at 06:00 HKT).
 */
export function hkDay(unixSec = Math.floor(Date.now() / 1000), zone = DEFAULT_ZONE) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date((unixSec - GAME_DAY_OFFSET_SEC) * 1000));
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

/**
 * Daily Shop rotation key (rolls over at 06:00 HKT).
 */
export function hkShopDay(unixSec = Math.floor(Date.now() / 1000), zone = DEFAULT_ZONE) {
  return hkDay(unixSec, zone);
}

/**
 * Parse YYYY-MM-DD into UTC midnight epoch ms.
 */
export function dayToUtcMs(dayStr) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dayStr);
  if (!m) throw new Error(`Invalid date string: ${dayStr}`);
  return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

/**
 * Return previous calendar day YYYY-MM-DD.
 */
export function hkDayBounds(dayStr) {
  const startSec = Math.floor(dayToUtcMs(dayStr) / 1000) - 8 * 3600 + GAME_DAY_OFFSET_SEC;
  return { startSec, endSec: startSec + 86400 };
}

export function hkPrevDay(dayStr) {
  const ms = dayToUtcMs(dayStr) - MS_PER_DAY;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * Compute exam countdown days and milestone copy per spec (04-api.md).
 */
export function examCountdown(todayStr, examDateStr = DEFAULT_EXAM_DATE) {
  const days = Math.round((dayToUtcMs(examDateStr) - dayToUtcMs(todayStr)) / MS_PER_DAY);
  let milestone;
  if (days < 0) {
    milestone = 'Exam completed — well done!';
  } else if (days === 0) {
    milestone = 'Exam Day — good luck!';
  } else if (days <= 30) {
    milestone = `${days} days left — review one tricky concept each day.`;
  } else {
    milestone = `${days} days left — try a practice question today.`;
  }
  return { examDate: examDateStr, today: todayStr, days, milestone };
}
