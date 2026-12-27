import { writeFileSync, chmodSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openDatabase } from '../db.js';
import { generateInitialPassword, hashPassword } from '../services/auth.js';
import { STARTER_PACK } from '../../config/gameConfig.js';
import { pickStarterAnimalIds } from '../../config/animalSkins.js';

/**
 * Provision s01..s30 (default password 'student') and Teacher (default password 'pokemon') with unique scrypt hashes,
 * must_change = 1, onboarding_step = 0, and default layouts.
 * Idempotent: existing usernames are never overwritten.
 */
export async function provisionClassroom(db, { now = Math.floor(Date.now() / 1000), studentCount = 30 } = {}) {
  const accounts = [];
  for (let i = 1; i <= studentCount; i++) {
    const num = String(i).padStart(2, '0');
    accounts.push({
      username: `s${num}`,
      displayName: `Student ${num}`,
      role: 'student',
      password: 'student',
      avatar: JSON.stringify({
        gender: 'female',
        hairStyle: 'bob',
        hairColor: 'chestnut',
        coatStyle: 'classic',
        coatColor: 'ivory_mint',
        eyeStyle: 'bright',
        browStyle: 'soft',
        earStyle: 'classic',
        mouthStyle: 'smile',
        noseStyle: 'classic'
      })
    });
  }
  accounts.push({
    username: 'Teacher',
    displayName: 'Chem Teacher',
    role: 'teacher',
    password: 'pokemon',
    avatar: JSON.stringify({
      gender: 'male',
      hairStyle: 'short_classic',
      hairColor: 'espresso',
      coatStyle: 'classic',
      coatColor: 'navy_academy',
      eyeStyle: 'calm',
      browStyle: 'classic',
      earStyle: 'classic',
      mouthStyle: 'smile',
      noseStyle: 'classic'
    })
  });

  const existingRows = db.prepare('SELECT username FROM students').all();
  const existingSet = new Set(existingRows.map((r) => r.username));
  const pending = accounts.filter((a) => !existingSet.has(a.username));

  const hashed = [];
  for (const acc of pending) {
    hashed.push({
      ...acc,
      hash: await hashPassword(acc.password)
    });
  }

  const insertStudent = db.prepare(
    `INSERT INTO students(username, password_hash, must_change, onboarding_step, class_id, display_name, role, free_items_claimed, level, exp, tokens, avatar, avatar_rev)
     VALUES(?, ?, 1, 0, 'default', ?, ?, 0, ?, 0, 0, ?, 0)`
  );
  const insertSeedBench = db.prepare(
    "INSERT INTO inventory(student_id, item_id, variant_id, source, acquired_at) VALUES(?, 'bench', 'bench_1', 'seed', ?)"
  );
  const insertSeedTap = db.prepare(
    "INSERT INTO inventory(student_id, item_id, variant_id, source, acquired_at) VALUES(?, 'tap', 'tap_1', 'seed', ?)"
  );
  const insertSeedCupboard = db.prepare(
    "INSERT INTO inventory(student_id, item_id, variant_id, source, acquired_at) VALUES(?, 'cupboard', 'cupboard_1', 'seed', ?)"
  );
  const insertSeedStool = db.prepare(
    "INSERT INTO inventory(student_id, item_id, variant_id, source, acquired_at) VALUES(?, 'stool', 'stool_1', 'seed', ?)"
  );
  const insertApparatus = db.prepare(
    "INSERT INTO student_apparatus(student_id, item_id, state, inv_id) VALUES(?, ?, 'clean', NULL)"
  );
  const insertMaterial = db.prepare(
    'INSERT OR IGNORE INTO student_materials(student_id, material_id, qty) VALUES(?, ?, ?)'
  );
  const insertLayout = db.prepare(
    "INSERT INTO lab_layouts(student_id, revision, theme_id, placements, shell_style, updated_at) VALUES(?, 0, NULL, ?, '{}', ?)"
  );
  const insertAnimalSkin = db.prepare(
    "INSERT OR IGNORE INTO student_animal_skins(student_id, skin_id, acquired_at, source) VALUES(?, ?, ?, 'starter')"
  );

  db.exec('BEGIN IMMEDIATE');
  try {
    for (const acc of hashed) {
      const stuRes = insertStudent.run(acc.username, acc.hash, acc.displayName, acc.role, acc.role === 'teacher' ? 50 : 1, acc.avatar || '{}');
      const studentId = Number(stuRes.lastInsertRowid);
      if (acc.role !== 'teacher') {
        for (const skinId of pickStarterAnimalIds(2)) {
          insertAnimalSkin.run(studentId, skinId, now);
        }
      }
      if (acc.role === 'teacher') {
        const invRes = insertSeedBench.run(studentId, now);
        const invId = Number(invRes.lastInsertRowid);
        const tapRes = insertSeedTap.run(studentId, now);
        const tapInvId = Number(tapRes.lastInsertRowid);
        const cupRes = insertSeedCupboard.run(studentId, now);
        const cupInvId = Number(cupRes.lastInsertRowid);
        const stoolRes = insertSeedStool.run(studentId, now);
        const stoolInvId = Number(stoolRes.lastInsertRowid);
        const grantGift = db.prepare(
          "INSERT INTO inventory(student_id, item_id, variant_id, source, acquired_at) VALUES(?, ?, ?, 'gift', ?)"
        );
        const bench2Id = Number(grantGift.run(studentId, 'bench_extra', 'bench_extra_4', now).lastInsertRowid);
        const bench3Id = Number(grantGift.run(studentId, 'bench_extra', 'bench_extra_4', now).lastInsertRowid);
        const hoodId = Number(grantGift.run(studentId, 'hood', 'hood_1', now).lastInsertRowid);
        const easelId = Number(grantGift.run(studentId, 'f08', 'f08_3', now).lastInsertRowid);
        const tubeId = Number(grantGift.run(studentId, 'f03', 'f03_1', now).lastInsertRowid);
        const cabId = Number(grantGift.run(studentId, 'cabinet', 'cabinet_1', now).lastInsertRowid);
        const shelfId = Number(grantGift.run(studentId, 'shelf', 'shelf_1', now).lastInsertRowid);
        const teacherPlacements = [
          { id: invId, item_id: 'bench', variant_id: 'bench_1', x: 6.0, z: 2.0, rotation: 0, w: 2, d: 1 },
          { id: stoolInvId, item_id: 'stool', variant_id: 'stool_1', x: 6.5, z: 3.15, rotation: 180, w: 1, d: 1 },
          { id: bench2Id, item_id: 'bench_extra', variant_id: 'bench_extra_4', x: 3.2, z: 5.8, rotation: 0, w: 2, d: 1 },
          { id: bench3Id, item_id: 'bench_extra', variant_id: 'bench_extra_4', x: 8.6, z: 5.8, rotation: 0, w: 2, d: 1 },
          { id: tapInvId, item_id: 'tap', variant_id: 'tap_1', x: 11.8, z: 0.55, rotation: 0, w: 1, d: 1 },
          { id: cupInvId, item_id: 'cupboard', variant_id: 'cupboard_1', x: 0.55, z: 0.35, rotation: 0, w: 2, d: 1 },
          { id: hoodId, item_id: 'hood', variant_id: 'hood_1', x: 0.45, z: 4.5, rotation: 90, w: 1, d: 3 },
          { id: easelId, item_id: 'f08', variant_id: 'f08_3', x: 12.2, z: 4.4, rotation: 270, w: 1, d: 2 },
          { id: cabId, item_id: 'cabinet', variant_id: 'cabinet_1', x: 0.45, z: 9.2, rotation: 90, w: 1, d: 2 },
          { id: shelfId, item_id: 'shelf', variant_id: 'shelf_1', x: 12.2, z: 8.8, rotation: 270, w: 1, d: 2 },
          { id: tubeId, item_id: 'f03', variant_id: 'f03_1', x: 6.2, z: 2.0, rotation: 0, w: 1, d: 1, layer: 'surface', hostId: invId }
        ];
        const teacherShell = {
          starterStyle: 'school_lab',
          styleChosen: true,
          wallStyle: 'school_tile',
          wallColor: 'sage',
          floorStyle: 'epoxy_lab',
          floorColor: 'slate',
          wallArt: 'periodic_classic',
          rugStyle: 'none',
          roomSize: 'grand',
          roomShape: 'square',
          unlockedSizes: ['standard', 'expanded', 'grand'],
          unlockedShapes: ['square'],
          unlockedWallDesigns: ['school_tile'],
          unlockedFloorDesigns: ['epoxy_lab'],
          unlockedColorPacks: []
        };
        db.prepare(
          'INSERT INTO lab_layouts(student_id, revision, theme_id, placements, shell_style, updated_at) VALUES(?, 0, NULL, ?, ?, ?)'
        ).run(studentId, JSON.stringify(teacherPlacements), JSON.stringify(teacherShell), now);
        db.prepare('UPDATE students SET level = 50 WHERE id = ?').run(studentId);
      } else {
        const invRes = insertSeedBench.run(studentId, now);
        const invId = Number(invRes.lastInsertRowid);
        const tapRes = insertSeedTap.run(studentId, now);
        const tapInvId = Number(tapRes.lastInsertRowid);
        const cupRes = insertSeedCupboard.run(studentId, now);
        const cupInvId = Number(cupRes.lastInsertRowid);
        const stoolRes = insertSeedStool.run(studentId, now);
        const stoolInvId = Number(stoolRes.lastInsertRowid);
        const initialPlacements = [
          { id: invId, item_id: 'bench', variant_id: 'bench_1', x: 4, z: 3, rotation: 0, w: 2, d: 1 },
          { id: stoolInvId, item_id: 'stool', variant_id: 'stool_1', x: 4.5, z: 4.1, rotation: 180, w: 1, d: 1 },
          { id: tapInvId, item_id: 'tap', variant_id: 'tap_1', x: 7.2, z: 0.5, rotation: 0, w: 1, d: 1 },
          { id: cupInvId, item_id: 'cupboard', variant_id: 'cupboard_1', x: 0.85, z: 0.3, rotation: 0, w: 2, d: 1 }
        ];
        insertLayout.run(studentId, JSON.stringify(initialPlacements), now);
      }
      for (const appId of STARTER_PACK.apparatus) {
        insertApparatus.run(studentId, appId);
      }
      for (const [matId, qty] of Object.entries(STARTER_PACK.materials)) {
        insertMaterial.run(studentId, matId, qty);
      }
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return hashed.map(({ username, displayName, role, password }) => ({
    username,
    displayName,
    role,
    password
  }));
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dbPath = process.env.DB_PATH || join(process.env.HOME || '/tmp', 'ChemPrivate', 'class.sqlite');
  const outPath = process.env.OUT_PATH || join(dirname(dbPath), 'initial_passwords.txt');
  const studentCount = process.env.STUDENT_COUNT ? Number(process.env.STUDENT_COUNT) : 30;
  if (!Number.isInteger(studentCount) || studentCount < 1 || studentCount > 100) {
    throw new Error(`Invalid STUDENT_COUNT (expected integer 1..100): ${process.env.STUDENT_COUNT}`);
  }
  const db = openDatabase(dbPath);
  const created = await provisionClassroom(db, { studentCount });
  db.close();

  if (created.length === 0) {
    console.log('All 31 accounts already provisioned; no new passwords generated.');
  } else {
    mkdirSync(dirname(outPath), { recursive: true, mode: 0o700 });
    const lines = created.map((c) => `${c.username}\t${c.role}\t${c.displayName}\t${c.password}`).join('\n') + '\n';
    writeFileSync(outPath, lines, { mode: 0o600 });
    chmodSync(outPath, 0o600);
    console.log(`Provisioned ${created.length} accounts. Initial passwords written once (0600) to: ${outPath}`);
  }
}
