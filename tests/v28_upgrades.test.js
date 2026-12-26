import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildApp } from '../server/main.js';
import { hashPassword } from '../server/services/auth.js';
import { items } from '../server/catalog.js';
import { POWERABLE_ITEM_IDS } from '../config/gameRules.js';

function cookieHeader(res) {
  const raw = res.headers['set-cookie'];
  const arr = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return arr.map((c) => c.split(';')[0]).join('; ');
}

test('v28: 4 new Blender 3D furniture items, desktop surface host, and powerOn persistence', async () => {
  const newIds = ['furniture_floor_lamp', 'furniture_computer_desk', 'furniture_desktop_set', 'furniture_display_stage'];
  for (const id of newIds) {
    const it = items.find((i) => i.item_id === id);
    assert.ok(it, `Missing ${id}`);
    assert.equal(it.variants.length, 4);
  }
  assert.ok(POWERABLE_ITEM_IDS.includes('furniture_floor_lamp'));
  assert.ok(POWERABLE_ITEM_IDS.includes('furniture_desktop_set'));
  assert.ok(POWERABLE_ITEM_IDS.includes('furniture_display_stage'));

  const dir = mkdtempSync(join(tmpdir(), 'chemlab-v28-'));
  const dbPath = join(dir, 'class.sqlite');
  const app = await buildApp({ dbPath, classCode: '111111' });

  try {
    const hash = await hashPassword('pokemon');
    app.db.prepare(
      "INSERT INTO students(username, password_hash, must_change, onboarding_step, display_name, role, level, exp, tokens) VALUES('Teacher', ?, 0, 3, 'Chem Teacher', 'teacher', 1, 0, 0)"
    ).run(hash);
    const tRow = app.db.prepare("SELECT id FROM students WHERE username = 'Teacher'").get();
    app.db.prepare(
      "INSERT INTO lab_layouts(student_id, theme_id, placements, shell_style, revision, updated_at) VALUES(?, NULL, '[]', '{}', 1, 0)"
    ).run(tRow.id);

    const loginRes = await app.inject({
      method: 'POST',
      url: '/api/v1/sessions',
      payload: { username: 'Teacher', password: 'pokemon' }
    });
    assert.equal(loginRes.statusCode, 201);
    const cookie = cookieHeader(loginRes);
    const csrf = loginRes.json().csrf;
    const headers = { cookie, 'x-csrf-token': csrf };

    const buyItem = async (item_id, variant_id) => {
      const r = await app.inject({
        method: 'POST',
        url: '/api/v1/me/purchases',
        headers: { ...headers, 'idempotency-key': randomUUID() },
        payload: { item_id, variant_id }
      });
      assert.equal(r.statusCode, 201, r.body);
      return r.json().id;
    };

    const lampId = await buyItem('furniture_floor_lamp', 'furniture_floor_lamp_1');
    const deskId = await buyItem('furniture_computer_desk', 'furniture_computer_desk_1');
    const pcId = await buyItem('furniture_desktop_set', 'furniture_desktop_set_1');
    const stageId = await buyItem('furniture_display_stage', 'furniture_display_stage_1');

    await app.inject({ method: 'GET', url: '/api/v1/bootstrap', headers: { cookie } });
    const labRes = await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: { cookie } });
    assert.equal(labRes.statusCode, 200, labRes.body);
    const lab = labRes.json();

    const saveRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/me/lab',
      headers: { ...headers, 'idempotency-key': randomUUID() },
      payload: {
        revision: lab.revision,
        theme_id: lab.theme_id,
        shell_style: lab.shell_style || {},
        placements: [
          ...lab.placements,
          { id: lampId, item_id: 'furniture_floor_lamp', variant_id: 'furniture_floor_lamp_1', x: 1, z: 7, rotation: 0, w: 1, d: 1, powerOn: false },
          { id: deskId, item_id: 'furniture_computer_desk', variant_id: 'furniture_computer_desk_1', x: 3, z: 7, rotation: 0, w: 2, d: 1 },
          { id: pcId, item_id: 'furniture_desktop_set', variant_id: 'furniture_desktop_set_1', x: 3, z: 7, rotation: 0, w: 1, d: 1, layer: 'surface', hostId: deskId, powerOn: false },
          { id: stageId, item_id: 'furniture_display_stage', variant_id: 'furniture_display_stage_1', x: 6, z: 7, rotation: 0, w: 2, d: 1 }
        ]
      }
    });
    assert.equal(saveRes.statusCode, 200, saveRes.body);

    const after = (await app.inject({ method: 'GET', url: '/api/v1/me/lab', headers: { cookie } })).json();
    const lampPlaced = after.placements.find((p) => p.id === lampId);
    const pcPlaced = after.placements.find((p) => p.id === pcId);
    assert.equal(lampPlaced.powerOn, false);
    assert.equal(pcPlaced.powerOn, false);
    assert.equal(pcPlaced.hostId, deskId);
  } finally {
    await app.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
