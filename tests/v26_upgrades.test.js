import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../server/main.js';
import { hashPassword } from '../server/services/auth.js';
import { items } from '../server/catalog.js';

test('v26: Separate Goggles (a1) & Glasses (a7, a8) in catalog and synced DB', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v26-'));
  const dbPath = join(dir, 'class.sqlite');
  const app = await buildApp({ dbPath, classCode: '111111' });

  try {
    for (const id of ['a1', 'a7', 'a8']) {
      const catItem = items.find((i) => i.item_id === id);
      assert.ok(catItem, `Missing ${id}`);
      assert.equal(catItem.kind, 'wear');
      assert.equal(catItem.slot, 'Face');
      const row = app.db.prepare('SELECT item_id FROM catalog_items WHERE item_id = ?').get(id);
      assert.ok(row, `Missing ${id} in SQLite catalog_items`);
    }
    const hash = await hashPassword('pokemon');
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('Teacher', ?, 0, 3, 'Chem Teacher', 'teacher', 1, 0, 0)"
    ).run(hash);
    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions',
      payload: { username: 'Teacher', password: 'pokemon' }
    });
    assert.equal(loginRes.statusCode, 201);
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
