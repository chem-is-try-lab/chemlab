import { ANIMAL_SKIN_BY_ID, ROYAL_TONE_ID } from '../../config/animalSkins.js';

/**
 * Attempts to grant a Gift-Box-exclusive Royal Edition (4th tone) for an animal skin
 * that the student already owns and has not yet unlocked the Royal Edition for.
 * Teachers already have all Royal Editions unlocked and never consume drops.
 */
export function tryGrantRoyalAnimalSkin(db, studentId, chance, now, rollFn = null) {
  const stu = db.prepare('SELECT role FROM students WHERE id = ?').get(studentId);
  if (!stu || stu.role === 'teacher') return null;

  const eligible = db
    .prepare('SELECT skin_id FROM student_animal_skins WHERE student_id = ? AND royal_unlocked = 0 ORDER BY skin_id ASC')
    .all(studentId);
  if (!eligible.length) return null;

  const r = process.env.FORCE_ROYAL_SKIN === '1'
    ? 0
    : (typeof rollFn === 'function' ? rollFn() : Math.random());
  if (r >= chance) return null;

  const pick = eligible[Math.floor(Math.random() * eligible.length)];
  const spec = ANIMAL_SKIN_BY_ID.get(pick.skin_id);
  const royalTone = spec?.tones?.find((t) => String(t.id) === ROYAL_TONE_ID || t.royal) || null;
  if (!spec || !royalTone) return null;

  db.prepare('UPDATE student_animal_skins SET royal_unlocked = 1, royal_unlocked_at = ? WHERE student_id = ? AND skin_id = ?')
    .run(now, studentId, pick.skin_id);

  return {
    skinId: spec.id,
    skinName: spec.name,
    toneId: ROYAL_TONE_ID,
    toneName: royalTone.name,
    auraColor: royalTone.auraColor || '#FDE047'
  };
}
