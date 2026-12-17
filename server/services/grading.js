import { bonus } from '../../config/gameConfig.js';
import { ApiError } from './transactions.js';

const SEGMENT_SPLIT_RE = /[。！？!?\n\r;；,，]+/;
const NEGATION_RE = /(並非|不是)/;

function normalizeText(s) {
  return s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
}

/**
 * Check if a normalized phrase appears in a normalized segment,
 * ensuring numeric endings are not immediately followed by extra digits or '.'.
 */
function matchesPhrase(segment, phrase) {
  if (!phrase) return false;
  const endsWithDigit = /[0-9]$/.test(phrase);
  let fromIndex = 0;
  while (true) {
    const idx = segment.indexOf(phrase, fromIndex);
    if (idx === -1) return false;
    // Exclude negated segments where 並非 or 不是 precedes the phrase
    const prefix = segment.slice(0, idx);
    if (!NEGATION_RE.test(prefix) && !segment.startsWith('並非') && !segment.startsWith('不是')) {
      if (!endsWithDigit) return true;
      const nextChar = segment[idx + phrase.length] || '';
      if (!/[0-9.]/.test(nextChar)) return true;
    }
    fromIndex = idx + 1;
  }
}

/**
 * Grade an extension free-response against rubric synonym groups (04-api.md).
 */
export function gradeExtension(rawText, rubricPoints) {
  if (typeof rawText !== 'string') {
    throw new ApiError(400, 'INVALID_EXTENSION_TEXT');
  }
  const trimmed = rawText.trim();
  if (Array.from(trimmed).length > 600) {
    throw new ApiError(422, 'EXTENSION_TOO_LONG');
  }

  const segments = trimmed
    .split(SEGMENT_SPLIT_RE)
    .map(normalizeText)
    .filter(Boolean);

  const points = [];
  let hits = 0;
  const total = rubricPoints.length;

  for (const group of rubricPoints) {
    const label = group[0];
    const matched = segments.some((seg) =>
      group.some((synonym) => matchesPhrase(seg, normalizeText(synonym)))
    );
    if (matched) hits++;
    points.push([label, matched]);
  }

  const token = bonus(hits, total);
  const percent = total > 0 ? Math.round((hits * 100) / total) : 0;
  return { hits, total, percent, token, points };
}
