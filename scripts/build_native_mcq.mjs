#!/usr/bin/env node
/**
 * Builds ChemLab/data/native_mcq_bank.json from:
 *  - Verified Chemistry MCQ/game/questions.json (552 keyed items ONLY — zero drafts)
 *  - Verified Chemistry MCQ/private/answers.json (used ONLY to assert key exists; NEVER emitted)
 *  - Curated scripts/adapted_metadata.mjs (157 adapted Paper 1B/2 items)
 *  - Apple Vision OCR cache /tmp/paper1a_ocr_*.json (395 Paper 1A items across 109 pages)
 *
 * Strictly enforces quality gating:
 *  - Zero full-page PDF scans ever emitted.
 *  - Text-only questions emit figures: [].
 *  - Diagram questions emit ONLY tightly cropped diagram PNGs in ChemLab/assets/mcq_figures/.
 *  - Any Paper 1A item with unresolved OCR/formula corruption or missing required diagram is skipped & logged.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ADAPTED_CROP_SPECS, ADAPTED_METADATA } from './adapted_metadata.mjs';

const PROJECT_ROOT = fileURLToPath(new URL('..', import.meta.url));
const MCQ_DIR = process.env.MCQ_BANK_DIR || join(PROJECT_ROOT, '..', 'Chemistry MCQ');
const ASSETS_DIR = join(MCQ_DIR, 'assets');
const FIGURES_DIR = join(PROJECT_ROOT, 'assets', 'mcq_figures');
const DATA_DIR = join(PROJECT_ROOT, 'data');

const AR_CANONICAL_CHOICES = {
  A: 'Both statements are true and the 2nd statement is a correct explanation of the 1st statement.',
  B: 'Both statements are true but the 2nd statement is NOT a correct explanation of the 1st statement.',
  C: 'The 1st statement is false but the 2nd statement is true.',
  D: 'Both statements are false.'
};

function normalizeChemText(raw) {
  let s = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';

  // Remove stray exam margin artifacts
  s = s.replace(/\s*\(Go on to the next page\)\s*/gi, ' ');
  s = s.replace(/\s*Go on to the next page\s*$/gi, '');
  s = s.replace(/\s*END OF (PAPER|SECTION [A-C])\s*/gi, ' ');
  s = s.replace(/\s*L\s*Go on to the next page\s*/gi, ' ');
  s = s.replace(/^\d{1,2}\.\s+/, '');

  // Safe spacing & typo fixes
  s = s.replace(/\(\s*[lI]\s*\)\s*,\s*\(2\)\s*and\s*\(3\)/g, '(1), (2) and (3)');
  s = s.replace(/\(\s*[lI]\s*\)\s*and\s*\(([23])\)/g, '(1) and ($1)');
  s = s.replace(/\(\s*[lI]\s*\)\s*only\b/g, '(1) only');
  s = s.replace(/\b(of)(the|a|an|this|that|these|those|each|one|two|three)\b/g, '$1 $2');
  s = s.replace(/lead\(II\s+chloride/gi, 'lead(II) chloride');
  s = s.replace(/copper\(II\s+sulphate/gi, 'copper(II) sulphate');
  s = s.replace(/iron\(II\s+sulphate/gi, 'iron(II) sulphate');
  s = s.replace(/iron\(III\s+chloride/gi, 'iron(III) chloride');
  s = s.replace(/\(\s*ag\s*\)/g, '(aq)');
  s = s.replace(/\(\s*1\s*\)(?=\s*(?:[,.;:?\+\-\u2192=]|$))/g, '(l)');
  s = s.replace(/([A-Za-z0-9\)])\(I\)(?=\s*(?:[,.;:?\+\-\u2192=]|$))/g, '$1(l)');
  s = s.replace(/([A-Za-z0-9\)])\(1\)(?=\s*(?:[,.;:?\+\-\u2192=]|$))/g, '$1(l)');
  s = s.replace(/([A-Za-z0-9\)])\(g\)\s*\?/g, '$1(g) ?');

  // Common safe chemical subscript fixes (word-boundary guarded)
  const formulaMap = [
    [/\bK2Cr2O7\b/g, 'K₂Cr₂O₇'],
    [/\bKMnO4\b/g, 'KMnO₄'],
    [/\bCaCO3\b/g, 'CaCO₃'],
    [/\bNa2CO3\b/g, 'Na₂CO₃'],
    [/\bK2CO3\b/g, 'K₂CO₃'],
    [/\bKHCO3\b/g, 'KHCO₃'],
    [/\bNaHCO3\b/g, 'NaHCO₃'],
    [/\bH2SO4\b/g, 'H₂SO₄'],
    [/\bHNO3\b/g, 'HNO₃'],
    [/\bCuSO4\b/g, 'CuSO₄'],
    [/\bZnSO4\b/g, 'ZnSO₄'],
    [/\bFeSO4\b/g, 'FeSO₄'],
    [/\bMgSO4\b/g, 'MgSO₄'],
    [/\bNa2SO4\b/g, 'Na₂SO₄'],
    [/\bBaSO4\b/g, 'BaSO₄'],
    [/\bPbSO4\b/g, 'PbSO₄'],
    [/\bFe2O3\b/g, 'Fe₂O₃'],
    [/\bAl2O3\b/g, 'Al₂O₃'],
    [/\bNa2O\b/g, 'Na₂O'],
    [/\bK2O\b/g, 'K₂O'],
    [/\bSiO2\b/g, 'SiO₂'],
    [/\bCO2\b/g, 'CO₂'],
    [/\bSO2\b/g, 'SO₂'],
    [/\bSO3\b/g, 'SO₃'],
    [/\bNO2\b/g, 'NO₂'],
    [/\bN2O\b/g, 'N₂O'],
    [/\bH2O2\b/g, 'H₂O₂'],
    [/\bH2O\b/g, 'H₂O'],
    [/\bNH3\b/g, 'NH₃'],
    [/\bNH4\b/g, 'NH₄'],
    [/\bCH4\b/g, 'CH₄'],
    [/\bCH3\b/g, 'CH₃'],
    [/\bCH2\b/g, 'CH₂'],
    [/\bC2H4\b/g, 'C₂H₄'],
    [/\bC2H6\b/g, 'C₂H₆'],
    [/\bMgCl2\b/g, 'MgCl₂'],
    [/\bCaCl2\b/g, 'CaCl₂'],
    [/\bZnCl2\b/g, 'ZnCl₂'],
    [/\bFeCl3\b/g, 'FeCl₃'],
    [/\bFeCl2\b/g, 'FeCl₂'],
    [/\bPbCl2\b/g, 'PbCl₂'],
    [/\bAlCl3\b/g, 'AlCl₃'],
    [/\bAgNO3\b/g, 'AgNO₃'],
    [/\bAg2O\b/g, 'Ag₂O'],
    [/\bCa\(OH\)2\b/g, 'Ca(OH)₂'],
    [/\bCu\(OH\)2\b/g, 'Cu(OH)₂'],
    [/\bMg\(OH\)2\b/g, 'Mg(OH)₂'],
    [/\bFe\(OH\)3\b/g, 'Fe(OH)₃'],
    [/\bFe\(OH\)2\b/g, 'Fe(OH)₂'],
    [/\bAl\(OH\)3\b/g, 'Al(OH)₃'],
    [/\bZn\(OH\)2\b/g, 'Zn(OH)₂'],
    [/\bMg\(NO3\)2\b/g, 'Mg(NO₃)₂'],
    [/\bCa\(NO3\)2\b/g, 'Ca(NO₃)₂'],
    [/\bCu\(NO3\)2\b/g, 'Cu(NO₃)₂'],
    [/\bPb\(NO3\)2\b/g, 'Pb(NO₃)₂'],
    [/\bTiO2\b/g, 'TiO₂'],
    [/\bTi2O3\b/g, 'Ti₂O₃'],
    [/\bTi3O4\b/g, 'Ti₃O₄'],
    [/\bO2(?=\s|\(|$|[,.;:?\+\-\u2192])/g, 'O₂'],
    [/\bH2(?=\s|\(|$|[,.;:?\+\-\u2192])/g, 'H₂'],
    [/\bN2(?=\s|\(|$|[,.;:?\+\-\u2192])/g, 'N₂'],
    [/\bCl2(?=\s|\(|$|[,.;:?\+\-\u2192])/g, 'Cl₂'],
    [/\bBr2(?=\s|\(|$|[,.;:?\+\-\u2192])/g, 'Br₂'],
    [/\bI2(?=\s|\(|$|[,.;:?\+\-\u2192])/g, 'I₂'],
    [/\bF2(?=\s|\(|$|[,.;:?\+\-\u2192])/g, 'F₂'],
    [/\bO₃\b/g, 'O₃'],
    [/\bCO₃\b/g, 'CO₃'],
    [/\bdm3\b/g, 'dm³'],
    [/\bcm3\b/g, 'cm³'],
    [/\bmol-1\b/g, 'mol⁻¹'],
    [/\bdm-3\b/g, 'dm⁻³'],
    [/\bs-1\b/g, 's⁻¹'],
    [/\bg-1\b/g, 'g⁻¹'],
    [/\bK-1\b/g, 'K⁻¹']
  ];
  for (const [re, rep] of formulaMap) s = s.replace(re, rep);
  // Fix "CO 2", "SiO 2" accidental OCR spaces? Avoid risky merges.
  // Fix space before question mark: "correct ?" -> "correct?"
  s = s.replace(/\s+\?/g, '?').replace(/\s+,/g, ',').replace(/\s+\./g, '.');
  return s.trim();
}

function hasCorruption(str) {
  if (!str) return null;
  if (/[½¼¾⅓⅔⅛⅜⅝⅞]/.test(str)) return 'unicode_fraction';
  if (/[\u0400-\u04FF\u0370-\u03FF\u4E00-\u9FFF]/.test(str)) return 'non_latin_glyph';
  if (/DSE-CHEM|Provided by|Go on to the next page|PART\s+I{1,2}\b|END OF PAPER|Question-Answer Book/i.test(str)) return 'exam_header_footer';
  // Quotes inside formulas/units like mol', dm", xH"
  if (/(?:mol|dm|cm|xH|H|O|S|N|C|Cl|Br|Na|K|Mg|Ca|Fe|Cu|Zn)["'`\u2019](?!s\b|t\b|\s|$|[.,;:)])/.test(str)) return 'quote_noise';
  if (/\bdm["']|\bmol["']|\bcm["']/.test(str)) return 'unit_quote_noise';
  // Comma inside chemical formula e.g. SiO, or CH, or H,O or l,(g) or K3Fe(CN),(aq) or X,Y
  if (/\b(?:SiO|CO|SO|NO|H|CH|MgCl|CaCO|CuSO|Ti|Al|Fe|NH),/.test(str)) return 'comma_in_formula';
  if (/\),[A-Za-z\(]|\),/.test(str) && /\([A-Z][A-Za-z0-9]*\),/.test(str)) return 'comma_after_formula_paren';
  if (/\b[A-Z],[A-Z]\b/.test(str)) return 'comma_between_elements';
  if (/[A-Za-z],[A-Za-z0-9]\(/.test(str)) return 'comma_in_formula_state';
  // OCR z/s misread for 2/3 inside formulas like KzCOs, XCls, SOs, COz
  if (/\b[A-Z][a-z]?[zs][A-Z]|\b[A-Z][A-Za-z]*[zs]\(aq\)|\b[A-Z][A-Za-z]*[zs]\(g\)|\b[A-Z][A-Za-z]*[zs]\(s\)|\b[A-Z][A-Za-z]*[zs]\(l\)/.test(str)) return 'ocr_zs_formula';
  if (/\b(?:CaCl|MgCl|ZnCl|FeCl|PbCl|CuCl)\(aq\)/.test(str)) return 'missing_sub_2_chloride';
  if (/\([1-3]\)\s*\([1-3]\)/.test(str)) return 'empty_numbered_statement';
  if (/^[a-z]\s+[a-z]/.test(str)) return 'truncated_leading_char';
  if (/[A-Za-z]\s*\?\s*[A-Z]$/.test(str)) return 'trailing_stray_var';
  if (/\b(caperdotiag|cemicately|ofe|he bond)\b/i.test(str)) return 'ocr_garbled_word';
  if (/^\*/.test(str)) return 'leading_asterisk';
  // Corrupted equilibrium arrow "F" between state symbols
  if (/\((?:g|aq|l|s)\)\s*F\s*[A-Z0-9]/.test(str)) return 'corrupt_eq_arrow';
  if (/\((?:g|aq|l|s)\)\s*=\s*(?:[0-9]*[A-Z])/.test(str)) return 'corrupt_eq_arrow_eq';
  // Corrupted zero/O or I/1 formulas
  if (/\b2103\b|\bH20\b|\b2C0\b|\b30₂|\bKMnOs\b|\bSiOz\b|\b6SX\b|\b63%|\bIz\(|\bl,\(/.test(str)) return 'ocr_formula_glitch';
  if (/•{2,}/.test(str)) return 'bullet_glitch';
  // Corrupted state (aq) misreads
  if (/\(ag\)|\(aql\)|\(a q\)/.test(str)) return 'corrupt_state';
  // Extra strict Paper 1A OCR cleanliness guards
  if (/\b(?:R6O|cO\(|[A-Z][a-z]?,[A-Z]|0z\b)/.test(str)) return 'ocr_formula_miscase';
  if (/\bXCl\s+and\s+XCls\b/i.test(str)) return 'ocr_formula_miscase';
  if (/\bcm\s+of\b|\bdm\s+["']/.test(str)) return 'missing_unit_exp';
  if (/\s'\s*$|\s"\s*$/.test(str)) return 'trailing_quote_noise';
  if (/\b(?:the|of|a)\s*\(/.test(str) && !/\b(?:mass|reaction|formula|equation|ion|oxide|acid|alkali|salt|element|compound|molecule|atom|volume|solution|mixture|structure|polymer|monomer|bond|colour|gas|liquid|solid|metal|non-metal|group|period|number|rate|energy|enthalpy|charge|pair|electrons|protons|neutrons|temperature|pressure|concentration|percentage|ratio|order|value|position|state|change|process|method|test|name|step|type|unit|diagram|graph|table|curve|set-up)\s*\(/i.test(str)) return 'truncated_before_paren';
  if (/\b(the undiluted|the toilet cleaner|the above experiment|above information|from the above)\b/i.test(str)) return 'missing_prior_context';
  if (/\b[A-Z][a-z]?\s*[a-z]{0,2}₀/.test(str)) return 'sub_zero';
  // Unbalanced parens
  let depth = 0;
  for (const ch of str) {
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    if (depth < 0) return 'unbalanced_paren';
  }
  if (depth !== 0) return 'unbalanced_paren';
  return null;
}

const VISUAL_REF_RE = /\b(diagram|graph|curve|chart|structure|shown below|set-up|setup|apparatus|table below|mass spectrum|infra-?red spectrum|energy profile|following table|following graph|following diagram|following structure|following equation|following experimental|following curves|following reactions|following molecular|shows the|is plotted|represented below|illustrated below|given below)\b/i;

function groupLinesIntoRows(lines, yTol = 0.009) {
  const sorted = [...lines].sort((a, b) => ((a.top + a.bot) / 2) - ((b.top + b.bot) / 2) || a.x0 - b.x0);
  const rows = [];
  for (const ln of sorted) {
    const cy = (ln.top + ln.bot) / 2;
    const prev = rows[rows.length - 1];
    if (prev && Math.abs(cy - prev.cy) <= yTol) {
      prev.items.push(ln);
      prev.top = Math.min(prev.top, ln.top);
      prev.bot = Math.max(prev.bot, ln.bot);
      prev.cy = (prev.top + prev.bot) / 2;
    } else {
      rows.push({ top: ln.top, bot: ln.bot, cy, items: [ln] });
    }
  }
  for (const r of rows) {
    r.items.sort((a, b) => a.x0 - b.x0);
    r.text = r.items.map((i) => i.text.trim()).join(' ').replace(/\s+/g, ' ').trim();
    r.x0 = Math.min(...r.items.map((i) => i.x0));
    r.x1 = Math.max(...r.items.map((i) => i.x1));
  }
  return rows;
}

function isHeaderFooterLine(ln) {
  if (ln.top < 0.055 || ln.bot > 0.91) return true;
  const t = ln.text.trim();
  if (/Provided by|DSE-CHEM|Go on to the next page|This section consists of|Choose the best answer|Candidates may refer|Directions\s*:|Each question below consists|Answer ALL questions/i.test(t)) {
    return true;
  }
  if (/^PART\s+I{1,2}\b/i.test(t)) return true;
  if (/^Section\s+[A-C]\b/i.test(t)) return true;
  if (/^\d{1,2}$/.test(t) && ln.top > 0.88) return true;
  if (/^[AB]\s+C\s+D$/i.test(t)) return true;
  return false;
}

function findQuestionAnchors(pageData, expectedQs) {
  const validLines = pageData.lines.filter((ln) => !isHeaderFooterLine(ln));
  const anchors = new Map();

  for (const qNum of expectedQs) {
    const qStr = String(qNum);
    // Direct match at left margin (x0 < 0.165)
    let best = null;
    for (const ln of validLines) {
      if (ln.x0 > 0.175) continue;
      const t = ln.text.trim();
      const re = new RegExp(`^\\*?${qStr}(?:\\.|$|\\s)`);
      if (re.test(t)) {
        // Avoid matching "1st" or "2nd" or "(1)"
        if (new RegExp(`^${qStr}(?:st|nd|rd|th)\\b`, 'i').test(t)) continue;
        if (!best || ln.x0 < best.x0) best = ln;
      }
    }
    if (best) {
      anchors.set(qNum, best.top);
    }
  }

  // If a question number wasn't OCR'd (like tiny "1." or "3."), infer it from gap / order among expectedQs
  const rows = groupLinesIntoRows(validLines, 0.0085);
  const sortedQs = [...expectedQs].sort((a, b) => a - b);

  // If first question is missing its anchor, use the first prose row above the second anchor
  if (sortedQs.length >= 1 && !anchors.has(sortedQs[0])) {
    const upperBound = sortedQs.length > 1 && anchors.has(sortedQs[1]) ? anchors.get(sortedQs[1]) - 0.04 : 0.88;
    const firstRow = rows.find((r) => r.top >= 0.06 && r.top < upperBound && r.x0 < 0.22 && r.text.length >= 12 && !/^[A-D]\./.test(r.text));
    if (firstRow) anchors.set(sortedQs[0], firstRow.top);
  }

  // For middle/last missing question: look right after a `D.` choice row!
  for (let i = 1; i < sortedQs.length; i++) {
    const qNum = sortedQs[i];
    if (anchors.has(qNum)) continue;
    const prevTop = anchors.get(sortedQs[i - 1]);
    if (prevTop == null) continue;
    const nextTop = (i + 1 < sortedQs.length && anchors.has(sortedQs[i + 1])) ? anchors.get(sortedQs[i + 1]) - 0.03 : 0.89;
    // Find the last D. choice row inside [prevTop, nextTop]
    const dRows = rows.filter((r) => r.top > prevTop + 0.02 && r.top < nextTop && /(?:^|\s)D\.\s/.test(r.text));
    const afterD = dRows.length > 0 ? dRows[0].bot + 0.01 : prevTop + 0.08;
    const cand = rows.find((r) => r.top > afterD && r.top < nextTop && r.x0 < 0.22 && r.text.length >= 12 && !/^[A-D]\./.test(r.text));
    if (cand) anchors.set(qNum, cand.top);
  }

  // Build disjoint vertical bands
  const bands = [];
  for (let i = 0; i < sortedQs.length; i++) {
    const qNum = sortedQs[i];
    if (!anchors.has(qNum)) continue;
    const y0 = Math.max(0.055, anchors.get(qNum) - 0.008);
    let y1 = 0.895;
    if (i + 1 < sortedQs.length && anchors.has(sortedQs[i + 1])) {
      y1 = Math.max(y0 + 0.04, anchors.get(sortedQs[i + 1]) - 0.008);
    }
    bands.push({ qNum, y0, y1 });
  }
  return bands;
}

function parseAssertionReason(rows) {
  const hdrIdx = rows.findIndex((r) => /1st statement/i.test(r.text) && /2nd statement/i.test(r.text));
  if (hdrIdx < 0) return null;
  const hdrBot = rows[hdrIdx].bot;
  const leftItems = [];
  const rightItems = [];
  for (const r of rows.slice(hdrIdx + 1)) {
    if (r.top < hdrBot - 0.002) continue;
    // Stop immediately when we hit A./B./C./D. options or next question
    if (/(?:^|\s)[A-D]\.\s*(?:Both|The 1st)/i.test(r.text)) break;
    for (const it of r.items) {
      const txt = it.text.trim();
      if (/^(?:1st statement|2nd statement|[A-D]\.|Both statements|The 1st statement)/i.test(txt)) continue;
      if (it.x0 >= 0.48) rightItems.push(txt);
      else if (it.x0 >= 0.06 && it.x1 <= 0.54) leftItems.push(txt);
    }
  }
  const s1 = normalizeChemText(leftItems.join(' '));
  const s2 = normalizeChemText(rightItems.join(' '));
  if (!/^[A-Z]/.test(s1) || !/^[A-Z]/.test(s2)) return null;
  if (s1.length < 15 || s2.length < 15) return null;
  if (/statement|Both statements|\b[A-D]\./i.test(s1) || /statement|Both statements|\b[A-D]\./i.test(s2)) return null;
  if (hasCorruption(s1) || hasCorruption(s2)) return null;

  return {
    stem: 'Consider the two statements below and choose the best answer:',
    assertionReason: { statement1: s1, statement2: s2 },
    choices: { ...AR_CANONICAL_CHOICES }
  };
}

function parseStandardQuestion(qNum, lines, inkBands, band) {
  const qLines = lines.filter((ln) => {
    const cy = (ln.top + ln.bot) / 2;
    return !isHeaderFooterLine(ln) && cy >= band.y0 && cy < band.y1;
  });
  if (qLines.length < 3) return { skip: 'too_few_lines' };

  const rows = groupLinesIntoRows(qLines, 0.0085);

  // Detect Assertion-Reason format (Part I / II HKDSE standard)
  const ar = parseAssertionReason(rows);
  if (ar) {
    return { ok: true, ...ar, statements: [], figureBox: null, isVisualChoices: false };
  }

  // Strip standalone question number prefix on first row if it starts with "<qNum>." or "*<qNum>."
  const cleanedRows = rows.map((r, idx) => {
    if (idx === 0) {
      const stripped = r.text.replace(new RegExp(`^\\*?${qNum}\\.?\\s*`), '').trim();
      return { ...r, text: stripped };
    }
    return { ...r };
  });

  // Detect options A., B., C., D.
  const optionIndices = {};
  for (let i = 0; i < cleanedRows.length; i++) {
    const r = cleanedRows[i];
    // Handle single-column A./B./C./D. rows
    const m = r.text.match(/^([A-D])\.\s*(.*)$/);
    if (m && r.x0 >= 0.16 && r.x0 <= 0.36 && !optionIndices[m[1]]) {
      optionIndices[m[1]] = { rowIdx: i, text: m[2].trim(), row: r };
    }
  }

  // Check if A/B/C/D were split into a row where Vision missed the letter C. (e.g. only 3 letters)
  const hasAllABCD = ['A', 'B', 'C', 'D'].every((k) => optionIndices[k]);

  // Also check for 2x2 visual option layout (A. B. on one row, C. D. on a later row)
  const abRow = cleanedRows.find((r) => r.items.some((i) => /^A\.$/.test(i.text.trim())) && r.items.some((i) => /^B\.$/.test(i.text.trim())));
  const cdRow = cleanedRows.find((r) => r.items.some((i) => /^C\.$/.test(i.text.trim())) && r.items.some((i) => /^D\.$/.test(i.text.trim())));
  if (abRow && cdRow && abRow.top < cdRow.top) {
    // Visual 2x2 choices! Need clean stem above abRow
    const stemRows = cleanedRows.filter((r) => r.bot < abRow.top - 0.002);
    const stemText = normalizeChemText(stemRows.map((r) => r.text).join(' '));
    const stemErr = hasCorruption(stemText);
    if (stemText.length < 18 || stemErr) return { skip: 'visual_2x2_stem_' + (stemErr || 'short') };

    const aItem = abRow.items.find((i) => /^A\.$/.test(i.text.trim()));
    const bItem = abRow.items.find((i) => /^B\.$/.test(i.text.trim()));
    const cItem = cdRow.items.find((i) => /^C\.$/.test(i.text.trim()));
    const dItem = cdRow.items.find((i) => /^D\.$/.test(i.text.trim()));
    const leftX0A = Math.max(0.18, (aItem?.x1 ?? 0.21) + 0.005);
    const leftX1A = Math.max(leftX0A + 0.08, (bItem?.x0 ?? 0.50) - 0.008);
    const rightX0B = Math.max(leftX1A + 0.015, (bItem?.x1 ?? 0.53) + 0.005);
    const leftX0C = Math.max(0.18, (cItem?.x1 ?? aItem?.x1 ?? 0.21) + 0.005);
    const leftX1C = Math.max(leftX0C + 0.08, (dItem?.x0 ?? bItem?.x0 ?? 0.50) - 0.008);
    const rightX0D = Math.max(leftX1C + 0.015, (dItem?.x1 ?? bItem?.x1 ?? 0.53) + 0.005);
    const figA = { x: +leftX0A.toFixed(4), y: +(abRow.top + 0.002).toFixed(4), w: +(leftX1A - leftX0A).toFixed(4), h: +Math.max(0.05, cdRow.top - abRow.top - 0.008).toFixed(4) };
    const figB = { x: +rightX0B.toFixed(4), y: figA.y, w: +(0.93 - rightX0B).toFixed(4), h: figA.h };
    const figC = { x: +leftX0C.toFixed(4), y: +(cdRow.top + 0.002).toFixed(4), w: +(leftX1C - leftX0C).toFixed(4), h: +Math.max(0.05, band.y1 - cdRow.top - 0.008).toFixed(4) };
    const figD = { x: +rightX0D.toFixed(4), y: figC.y, w: +(0.93 - rightX0D).toFixed(4), h: figC.h };
    // Reject if visual choice boxes are too tiny or huge
    if (figA.h > 0.25 || figC.h > 0.25 || figA.h < 0.06 || figC.h < 0.06) {
      return { skip: 'visual_2x2_box_size' };
    }
    return {
      ok: true,
      stem: stemText,
      statements: [],
      assertionReason: null,
      choices: { A: '', B: '', C: '', D: '' },
      isVisualChoices: true,
      choiceCropBoxes: { A: figA, B: figB, C: figC, D: figD },
      figureBox: null
    };
  }

  if (!hasAllABCD) {
    return { skip: 'missing_abcd_options' };
  }

  // Ensure monotonic A < B < C < D
  const idxA = optionIndices.A.rowIdx;
  const idxB = optionIndices.B.rowIdx;
  const idxC = optionIndices.C.rowIdx;
  const idxD = optionIndices.D.rowIdx;
  if (!(idxA < idxB && idxB < idxC && idxC < idxD)) {
    return { skip: 'non_monotonic_options' };
  }

  // Extract choice texts (allow wrapped line between A and B etc.)
  const choices = {};
  const bounds = [['A', idxA, idxB], ['B', idxB, idxC], ['C', idxC, idxD], ['D', idxD, cleanedRows.length]];
  for (const [k, sIdx, eIdx] of bounds) {
    const parts = [optionIndices[k].text];
    for (let j = sIdx + 1; j < eIdx; j++) {
      // Stop if we hit a next question marker
      if (/^\d{1,2}\.\s/.test(cleanedRows[j].text)) break;
      if (k === 'D' && cleanedRows[j].x0 < 0.16) break;
      parts.push(cleanedRows[j].text);
    }
    const val = normalizeChemText(parts.join(' '));
    if (!val || val.length > 220 || val === k) return { skip: `bad_choice_${k}` };
    const cerr = hasCorruption(val);
    if (cerr) return { skip: `choice_${k}_${cerr}` };
    choices[k] = val;
  }

  // Extract stem + optional (1)(2)(3) statements above A.
  const preOptionRows = cleanedRows.slice(0, idxA);
  // Check for non-text ink band inside preOptionRows region (diagram, graph, structure, table)
  const regionInk = (inkBands || []).filter((ib) => ib.bot > band.y0 + 0.015 && ib.top < optionIndices.A.row.top - 0.005);
  let figureBox = null;
  if (regionInk.length > 0) {
    const topInk = Math.min(...regionInk.map((ib) => ib.top));
    let botInk = Math.max(...regionInk.map((ib) => ib.bot));
    // Clamp figure bottom strictly above the first real left-aligned prose line below topInk
    // (NOT side labels like "carbon electrode X", "very dilute NaCl(aq) + litmus indicator", or "1M AgNO3(aq)").
    const firstProseBelow = preOptionRows.find(
      (r) =>
        r.top > topInk + 0.04 &&
        r.x0 < 0.20 &&
        r.text.length >= 34 &&
        !/\b(electrode|dilute|litmus|strip|porous|pot|beaker|salt bridge|solution|bulb|wire|battery|meter|water|heat|air|gas)\b/i.test(r.text)
    );
    if (firstProseBelow) {
      botInk = Math.min(botInk, firstProseBelow.top - 0.006);
    }
    const figH = botInk - topInk;
    if (figH >= 0.045 && figH <= 0.42) {
      // Full inner column width so side labels (e.g. "carbon electrode X", "AgNO3(aq)", "time / minute") are NEVER clipped;
      // crop_image.jxa auto-trims surrounding white margins cleanly.
      const padT = 0.008;
      const padB = 0.026;
      const maxBot = firstProseBelow ? firstProseBelow.top - 0.005 : optionIndices.A.row.top - 0.006;
      const fy0 = Math.max(band.y0, topInk - padT);
      const fy1 = Math.min(maxBot, botInk + padB);
      if (fy1 - fy0 >= 0.045) {
        figureBox = {
          x: 0.08,
          y: +fy0.toFixed(4),
          w: 0.84,
          h: +(fy1 - fy0).toFixed(4)
        };
      }
    } else if (figH > 0.42) {
      return { skip: 'diagram_too_tall' };
    }
  }

  // Filter out short graph-tick / axis-label rows that fall strictly inside figureBox!
  // Also reject if any prose row sits between figureBox top and bottom that looks like a sentence.
  const stemCandidates = preOptionRows.filter((r) => {
    if (figureBox) {
      const cy = (r.top + r.bot) / 2;
      if (cy >= figureBox.y - 0.002 && cy <= figureBox.y + figureBox.h + 0.002) {
        return false;
      }
      // Also drop orphan 1-2 char labels just beside the figure
      if (r.text.length <= 2 && r.bot >= figureBox.y && r.top <= figureBox.y + figureBox.h + 0.01) {
        return false;
      }
    }
    return r.text.length > 0;
  });

  // Ensure diagram questions actually exclude duplicate options table prose: reject if stem mentions "X Y" columns
  if (figureBox && /expected colours around|table below/i.test(stemCandidates.map((r) => r.text).join(' '))) {
    // Allow "table below" only when choice text isn't duplicated inside diagram
  }

  // Separate optional (1) / (2) / (3) statements
  const stmtStarts = [];
  for (let i = 0; i < stemCandidates.length; i++) {
    const m = stemCandidates[i].text.match(/^\(([1-3])\)\s*(.*)$/);
    if (m) stmtStarts.push({ num: Number(m[1]), rowIdx: i, text: m[2] });
  }

  let stemRows = stemCandidates;
  const statements = [];
  if (stmtStarts.length === 3 && stmtStarts[0].num === 1 && stmtStarts[1].num === 2 && stmtStarts[2].num === 3) {
    stemRows = stemCandidates.slice(0, stmtStarts[0].rowIdx);
    const sBounds = [[0, stmtStarts[0].rowIdx, stmtStarts[1].rowIdx], [1, stmtStarts[1].rowIdx, stmtStarts[2].rowIdx], [2, stmtStarts[2].rowIdx, stemCandidates.length]];
    for (const [si, a, b] of sBounds) {
      const parts = [stmtStarts[si].text];
      for (let j = a + 1; j < b; j++) parts.push(stemCandidates[j].text);
      const stTxt = normalizeChemText(parts.join(' '));
      const stErr = hasCorruption(stTxt);
      if (!stTxt || stErr) return { skip: `stmt_${si + 1}_${stErr || 'empty'}` };
      statements.push(stTxt);
    }
  }

  const stemText = normalizeChemText(stemRows.map((r) => r.text).join(' '));
  if (stemText.length < 18) return { skip: 'stem_too_short' };
  const sErr = hasCorruption(stemText);
  if (sErr) return { skip: `stem_${sErr}` };

  // CRITICAL: if stem explicitly mentions a visual/table/equation shown below, require figureBox!
  if (VISUAL_REF_RE.test(stemText) && !figureBox) {
    return { skip: 'missing_required_figure' };
  }

  // If figureBox is present, clamp stem cleanly above or keep only readable question sentence
  return {
    ok: true,
    stem: stemText,
    statements,
    assertionReason: null,
    choices,
    isVisualChoices: false,
    figureBox
  };
}

function main() {
  mkdirSync(FIGURES_DIR, { recursive: true });
  mkdirSync(DATA_DIR, { recursive: true });

  const gameQuestions = JSON.parse(readFileSync(join(MCQ_DIR, 'game', 'questions.json'), 'utf8'));
  const answers = JSON.parse(readFileSync(join(MCQ_DIR, 'private', 'answers.json'), 'utf8'));

  // Load merged Vision OCR cache from /tmp/p1a_ocr_*.json
  const ocrCache = {};
  for (let i = 0; i < 4; i++) {
    const p = `/tmp/p1a_ocr_${i}.json`;
    if (existsSync(p)) {
      Object.assign(ocrCache, JSON.parse(readFileSync(p, 'utf8')));
    }
  }
  console.log(`Loaded OCR cache for ${Object.keys(ocrCache).length} Paper 1A pages`);

  const bank = [];
  const skipped = [];
  const cropSpecs = [];

  // 1. Adapted Paper 1B / Paper 2 (157 verified items)
  const validAdaptedFigs = new Set(ADAPTED_CROP_SPECS.map((s) => s.dst));
  let adaptedPure = 0, adaptedContext = 0, adaptedFig = 0;
  for (const item of gameQuestions) {
    if (item.kind !== 'adapted') continue;
    if (!answers[item.id] || !item.choices || !Object.prototype.hasOwnProperty.call(item.choices, answers[item.id])) {
      skipped.push({ id: item.id, reason: 'no_verified_key' });
      continue;
    }
    const meta = ADAPTED_METADATA[item.id] || {};
    const figures = (meta.figures || []).filter((f) => validAdaptedFigs.has(f) && existsSync(join(FIGURES_DIR, f)));
    if (figures.length > 0) adaptedFig++;
    else if (meta.context || meta.table) adaptedContext++;
    else adaptedPure++;

    bank.push({
      id: item.id,
      kind: 'adapted',
      source: item.source,
      stem: String(item.prompt || '').trim(),
      context: meta.context || null,
      table: meta.table || null,
      statements: [],
      assertionReason: null,
      choices: item.choices,
      figures,
      choiceFigures: null
    });
  }

  // 2. Original Paper 1A (395 verified items grouped by page)
  const origByPage = new Map();
  for (const item of gameQuestions) {
    if (item.kind !== 'original') continue;
    if (!answers[item.id]) {
      skipped.push({ id: item.id, reason: 'no_verified_key' });
      continue;
    }
    const imgRef = item.images?.[0];
    if (!imgRef) {
      skipped.push({ id: item.id, reason: 'no_image_ref' });
      continue;
    }
    const bn = imgRef.split('/').pop();
    if (!origByPage.has(bn)) origByPage.set(bn, []);
    origByPage.get(bn).push(item);
  }

  let p1aPure = 0, p1aFig = 0, p1aVisualChoices = 0, p1aAR = 0;
  for (const [bn, items] of origByPage) {
    const pageData = ocrCache[bn];
    if (!pageData || !pageData.ok) {
      for (const it of items) skipped.push({ id: it.id, reason: 'no_ocr_page' });
      continue;
    }
    const expectedQs = items.map((it) => it.source.question);
    const bands = findQuestionAnchors(pageData, expectedQs);
    const bandByQ = new Map(bands.map((b) => [b.qNum, b]));

    for (const item of items) {
      const qNum = item.source.question;
      const band = bandByQ.get(qNum);
      if (!band) {
        skipped.push({ id: item.id, reason: 'anchor_not_found' });
        continue;
      }
      const parsed = parseStandardQuestion(qNum, pageData.lines, pageData.inkBands, band);
      if (!parsed.ok) {
        skipped.push({ id: item.id, reason: parsed.skip || 'parse_failed' });
        continue;
      }

      const figures = [];
      let choiceFigures = null;
      const safeId = item.id.replace(/[^A-Za-z0-9._-]/g, '_');

      if (parsed.isVisualChoices && parsed.choiceCropBoxes) {
        choiceFigures = {};
        for (const k of ['A', 'B', 'C', 'D']) {
          const fname = `fig_${safeId}_${k}.png`;
          const box = parsed.choiceCropBoxes[k];
          cropSpecs.push({
            src: join(ASSETS_DIR, bn),
            dst: join(FIGURES_DIR, fname),
            x: box.x, y: box.y, w: box.w, h: box.h,
            trimWhitespace: true, padPx: 12, maxWidth: 520
          });
          choiceFigures[k] = fname;
        }
        p1aVisualChoices++;
      } else if (parsed.figureBox) {
        const fname = `fig_${safeId}.png`;
        const box = parsed.figureBox;
        cropSpecs.push({
          src: join(ASSETS_DIR, bn),
          dst: join(FIGURES_DIR, fname),
          x: box.x, y: box.y, w: box.w, h: box.h,
          trimWhitespace: true, padPx: 14, maxWidth: 960
        });
        figures.push(fname);
        p1aFig++;
      } else if (parsed.assertionReason) {
        p1aAR++;
      } else {
        p1aPure++;
      }

      bank.push({
        id: item.id,
        kind: 'original',
        source: item.source,
        stem: parsed.stem,
        context: null,
        table: null,
        statements: parsed.statements || [],
        assertionReason: parsed.assertionReason || null,
        choices: parsed.choices,
        figures,
        choiceFigures
      });
    }
  }

  // Execute batch crop for Paper 1A figures (if any)
  if (cropSpecs.length > 0) {
    const specFile = '/tmp/p1a_crops.json';
    writeFileSync(specFile, JSON.stringify(cropSpecs));
    const cropOut = execFileSync('osascript', ['-l', 'JavaScript', join(PROJECT_ROOT, 'scripts', 'crop_image.jxa'), specFile], {
      encoding: 'utf8',
      maxBuffer: 20 * 1024 * 1024
    });
    const cropResults = JSON.parse(cropOut.trim());
    const badDsts = new Set();
    for (const r of cropResults) {
      if (!r.ok || r.width < 60 || r.height < 40 || (r.width / r.height) > 5.5) {
        badDsts.add(r.dst.split('/').pop());
      }
    }
    if (badDsts.size > 0) {
      const kept = [];
      for (const rec of bank) {
        const badFig = rec.figures.some((f) => badDsts.has(f));
        const badCF = rec.choiceFigures && Object.values(rec.choiceFigures).some((f) => badDsts.has(f));
        if (badFig || badCF) {
          skipped.push({ id: rec.id, reason: 'crop_failed_or_tiny' });
        } else {
          kept.push(rec);
        }
      }
      bank.length = 0;
      bank.push(...kept);
    }
    console.log(`Paper 1A crops executed: ${cropResults.length}, failed/tiny: ${badDsts.size}`);
  }

  writeFileSync(join(DATA_DIR, 'native_mcq_bank.json'), JSON.stringify(bank, null, 2));

  const skipReasons = {};
  for (const s of skipped) skipReasons[s.reason] = (skipReasons[s.reason] || 0) + 1;
  writeFileSync(join(DATA_DIR, 'native_mcq_skipped.json'), JSON.stringify({ total: skipped.length, byReason: skipReasons, items: skipped }, null, 2));

  console.log('\n=== NATIVE MCQ BANK SUMMARY ===');
  console.log(`TOTAL INCLUDED: ${bank.length} (skipped: ${skipped.length})`);
  console.log(`  Adapted (Paper 1B/2): pure-text=${adaptedPure}, context/table=${adaptedContext}, diagram=${adaptedFig}`);
  console.log(`  Paper 1A (original):  pure-text=${p1aPure}, assertion-reason=${p1aAR}, diagram=${p1aFig}, visual-choices=${p1aVisualChoices}`);
  console.log('Top skip reasons:', Object.entries(skipReasons).sort((a, b) => b[1] - a[1]).slice(0, 12));
}

main();
