import { readFileSync, existsSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { validateQuestionsArray } from '../services/import.js';

/**
 * Dry-run validator collecting per-item errors and summary statistics for a question bank JSON.
 */
export function dryRunValidateQuestions(filePath) {
  if (!filePath || !existsSync(filePath)) {
    return {
      ok: false,
      errors: [`File not found: ${filePath || '(no path provided)'}`],
      summary: null
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(readFileSync(filePath, 'utf8'));
  } catch (err) {
    return {
      ok: false,
      errors: [`Invalid JSON: ${err.message}`],
      summary: null
    };
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    return {
      ok: false,
      errors: ['Question bank must be a non-empty JSON array'],
      summary: null
    };
  }

  const errors = [];
  const seen = new Set();
  const units = {};
  let mainCount = 0;
  let visitCount = 0;
  const distinctIds = new Set();

  for (let i = 0; i < parsed.length; i++) {
    const q = parsed[i];
    const tag = `[#${i}] ${q?.id ?? 'missing-id'} v${q?.version ?? '?'}`;
    try {
      validateQuestionsArray([q]);
      const key = `${q.id}\0${q.version}`;
      if (seen.has(key)) {
        errors.push(`${tag}: duplicate (id, version) pair`);
      } else {
        seen.add(key);
      }
      distinctIds.add(q.id);
      if (q.pool === 'main') mainCount++;
      else if (q.pool === 'visit') visitCount++;
      units[q.unit] = (units[q.unit] || 0) + 1;
    } catch (err) {
      errors.push(`${tag}: ${err.message}`);
    }
  }

  if (errors.length === 0) {
    try {
      validateQuestionsArray(parsed);
    } catch (err) {
      errors.push(err.message);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    summary: {
      total: parsed.length,
      distinctIds: distinctIds.size,
      mainCount,
      visitCount,
      units
    }
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const target = process.argv[2] || process.env.QUESTION_DB_PATH;
  if (!target) {
    console.error('Usage: npm run validate-questions -- <path/to/questions.json>');
    process.exit(1);
  }
  const res = dryRunValidateQuestions(target);
  if (!res.ok) {
    console.error(`Validation FAILED (${res.errors.length} error(s)):`);
    for (const e of res.errors.slice(0, 50)) {
      console.error('  -', e);
    }
    if (res.errors.length > 50) {
      console.error(`  ... and ${res.errors.length - 50} more errors`);
    }
    process.exit(1);
  }
  console.log('Question bank validation PASSED:');
  console.log(JSON.stringify(res.summary, null, 2));
}
