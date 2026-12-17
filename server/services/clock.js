import { examDate as DEFAULT_EXAM_DATE, zone as DEFAULT_ZONE } from '../../config/gameConfig.js';

const MS_PER_DAY = 86_400_000;

/**
 * Format Unix seconds as YYYY-MM-DD in Asia/Hong_Kong timezone.
 */
export function hkDay(unixSec = Math.floor(Date.now() / 1000), zone = DEFAULT_ZONE) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date(unixSec * 1000));
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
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
    milestone = '辛苦了';
  } else if (days === 0) {
    milestone = '今天考試';
  } else if (days <= 30) {
    milestone = `尚餘 ${days} 天，每天重溫一個易錯概念。`;
  } else {
    milestone = `還有 ${days} 天，今天先試一題。`;
  }
  return { examDate: examDateStr, today: todayStr, days, milestone };
}
