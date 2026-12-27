import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ANIMAL_SKIN_BY_ID, TOP_TIER_ANIMAL_SKINS } from '../config/animalSkins.js';

test('v37: 4 new animal skins (Unicorn Top Tier Lv.42, Pug Tier 2, Lobster & Squid Tier 1), 6-tier Top Tier ladder & ?v=37 cache-busting', () => {
  const expectedTop = [
    ['white_gorilla', 8, 180],
    ['tiger', 16, 350],
    ['lion', 24, 600],
    ['dinosaur', 32, 1000],
    ['unicorn', 42, 1350],
    ['dragon', 50, 1800]
  ];
  assert.equal(TOP_TIER_ANIMAL_SKINS.length, expectedTop.length);
  for (let i = 0; i < expectedTop.length; i++) {
    const [id, minLv, price] = expectedTop[i];
    assert.equal(TOP_TIER_ANIMAL_SKINS[i].id, id);
    assert.equal(TOP_TIER_ANIMAL_SKINS[i].min_level, minLv);
    assert.equal(TOP_TIER_ANIMAL_SKINS[i].price, price);
  }

  assert.equal(ANIMAL_SKIN_BY_ID.get('pug').rarity, 'tier2');
  assert.equal(ANIMAL_SKIN_BY_ID.get('pug').price, 75);
  for (const id of ['lobster', 'squid']) {
    assert.equal(ANIMAL_SKIN_BY_ID.get(id).rarity, 'tier1');
    assert.equal(ANIMAL_SKIN_BY_ID.get(id).price, 35);
  }

  for (const id of ['unicorn', 'pug', 'lobster', 'squid']) {
    assert.equal(existsSync(join(process.cwd(), 'assets', 'models', 'animals', `${id}.glb`)), true, `${id}.glb missing`);
    for (const t of ['0', '1', '2']) {
      assert.equal(existsSync(join(process.cwd(), 'assets', 'thumbnails', 'animals', `${id}_${t}.png`)), true, `${id}_${t}.png missing`);
    }
  }

  const modelsJs = readFileSync(join(process.cwd(), 'client', 'models.js'), 'utf8');
  const mainJs = readFileSync(join(process.cwd(), 'client', 'src', 'main.js'), 'utf8');
  const animalsJs = readFileSync(join(process.cwd(), 'client', 'src', 'animalSkins.js'), 'utf8');
  assert.equal(modelsJs.includes('?v=37'), true);
  assert.equal(mainJs.includes('?v=37'), true);
  assert.equal(animalsJs.includes('?v=37'), true);
});
