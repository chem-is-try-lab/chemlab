import { bonus } from '../../config/gameConfig.js';
import { ApiError } from './transactions.js';

const SEGMENT_SPLIT_RE = /(?<![0-9])\.|\.(?![0-9])|[!?。！？\n\r;；,，]+/;
const NEGATION_TOKEN_RE = /(?:^|\b)(?:not|isn't|isnt|aren't|arent|doesn't|doesnt|don't|dont|never|cannot|can't)\b|並非|不是/i;
const SYNONYM_HAS_NEGATION_RE = /\b(?:not|no|never|unchanged|constant|same)\b|並非|不是|不變/i;

function normalizeSpaced(s) {
  return s.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

function normalizeCompact(s) {
  return s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
}

/**
 * Check whether normalized phrase matches normalized segment while respecting
 * negation prefixes and numeric trailing boundaries.
 */
function matchesSegment(segSpaced, segCompact, rawSynonym) {
  const phraseSpaced = normalizeSpaced(rawSynonym);
  const phraseCompact = normalizeCompact(rawSynonym);
  if (!phraseCompact) return false;

  const synonymIsNegative = SYNONYM_HAS_NEGATION_RE.test(phraseSpaced);
  const endsWithDigit = /[0-9]$/.test(phraseCompact);

  const searchIn = (haystack, needle, checkSpacedNegation) => {
    let from = 0;
    while (true) {
      const idx = haystack.indexOf(needle, from);
      if (idx === -1) return false;
      const prefix = haystack.slice(0, idx);
      const negated =
        !synonymIsNegative &&
        (checkSpacedNegation ? NEGATION_TOKEN_RE.test(prefix) : /(?:並非|不是)/.test(prefix));
      if (!negated) {
        if (!endsWithDigit) return true;
        const nextChar = haystack[idx + needle.length] || '';
        if (!/[0-9.]/.test(nextChar)) return true;
      }
      from = idx + 1;
    }
  };

  return searchIn(segSpaced, phraseSpaced, true) || searchIn(segCompact, phraseCompact, false);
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
    .map((s) => ({ spaced: normalizeSpaced(s), compact: normalizeCompact(s) }))
    .filter((s) => s.compact.length > 0);

  const points = [];
  let hits = 0;
  const total = rubricPoints.length;

  for (const group of rubricPoints) {
    const label = group[0];
    const matched = segments.some((seg) =>
      group.some((synonym) => matchesSegment(seg.spaced, seg.compact, synonym))
    );
    if (matched) hits++;
    points.push([label, matched]);
  }

  const token = bonus(hits, total);
  const percent = total > 0 ? Math.round((hits * 100) / total) : 0;
  return { hits, total, percent, token, points };
}
