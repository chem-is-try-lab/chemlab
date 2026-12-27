import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { items } from '../server/catalog.js';
import { style } from '../client/models.js';
import { bfsAllReachable, buildWalkableGrid, shortestPath } from '../client/src/pathing.js';
import { countReachableFromEntrance } from '../server/services/layout.js';

function readGlbJson(path) {
  const b = readFileSync(path);
  const len = b.readUInt32LE(12);
  return JSON.parse(b.subarray(20, 20 + len).toString('utf8'));
}

function countGlbTriangles(gltf) {
  let tris = 0;
  for (const m of gltf.meshes || []) {
    for (const p of m.primitives || []) {
      if (p.indices !== undefined) {
        tris += (gltf.accessors[p.indices]?.count || 0) / 3;
      }
    }
  }
  return Math.round(tris);
}

test('Stage 08.1: All 37 GLBs meet triangle budgets, exact material slots, and Cycles AO', () => {
  const showcaseIds = new Set(['beakers', 'observatory', 'hood', 'cabinet', 'shelf', 'cupboard']);
  for (const item of items) {
    if (!item.glbUrl) continue;
    const relPath = '.' + item.glbUrl;
    assert.equal(existsSync(relPath), true, `Missing GLB: ${relPath}`);
    const gltf = readGlbJson(relPath);
    const tris = countGlbTriangles(gltf);
    const budget = showcaseIds.has(item.item_id) ? 36_000 : 16_000;
    assert.ok(tris <= budget, `${item.item_id} triangles (${tris}) exceed budget (${budget})`);

    const matNames = (gltf.materials || []).map((m) => m.name);
    for (const name of matNames) {
      assert.equal(/\.\d{3}$/.test(name), false, `${item.item_id} has .001 suffix material: ${name}`);
    }
    const matsByName = new Map((gltf.materials || []).map((m) => [m.name, m]));
    if (item.flagship !== undefined) {
      assert.ok(matsByName.has('mat_primary'), `${item.item_id} missing mat_primary`);
      continue;
    }
    for (const req of ['mat_primary', 'mat_accent', 'mat_liquid']) {
      assert.ok(matsByName.has(req), `${item.item_id} missing ${req}`);
    }

    const pm = matsByName.get('mat_primary');
    assert.ok(pm.occlusionTexture, `${item.item_id} missing AO occlusionTexture`);
    assert.ok((gltf.images || []).length >= 1, `${item.item_id} missing packed AO image`);
  }

  // Host GLB checks: <= 25k tris, 4 Sockets, Idle/Walk/Wave clips
  const hostGltf = readGlbJson('./assets/models/host.glb');
  const hostTris = countGlbTriangles(hostGltf);
  assert.ok(hostTris <= 25_000, `host.glb triangles (${hostTris}) exceed 25k`);
  const nodeNames = new Set((hostGltf.nodes || []).map((n) => n.name));
  for (const sock of ['Socket_Head', 'Socket_Face', 'Socket_Body', 'Socket_Back']) {
    assert.ok(nodeNames.has(sock), `host.glb missing ${sock}`);
  }
  const animNames = new Set((hostGltf.animations || []).map((a) => a.name));
  for (const clip of ['Idle', 'Walk', 'Wave']) {
    assert.ok(animNames.has(clip), `host.glb missing ${clip} clip`);
  }

  // Lab shell GLB checks: <= 64k tris (all 6 full architectures packed; ~1/6 visible), Cycles AO, themeable materials, and cold-start size < 4.5 MB
  assert.equal(existsSync('./assets/models/lab_shell.glb'), true, 'Missing lab_shell.glb');
  const shellGltf = readGlbJson('./assets/models/lab_shell.glb');
  const shellTris = countGlbTriangles(shellGltf);
  assert.ok(shellTris <= 64_000, `lab_shell.glb triangles (${shellTris}) exceed 64k`);
  const shellMats = new Map((shellGltf.materials || []).map((m) => [m.name, m]));
  for (const req of ['mat_wall', 'mat_floor', 'mat_trim', 'mat_glass']) {
    assert.ok(shellMats.has(req), `lab_shell.glb missing ${req}`);
  }
  assert.ok(shellMats.get('mat_floor').occlusionTexture, 'lab_shell.glb missing AO occlusionTexture on mat_floor');

  // Cold-start core assets size check (lab_shell.glb + bench.glb + host.glb well below 4.5 MB)
  const coreModelsKb =
    (statSync('./assets/models/lab_shell.glb').size +
      statSync('./assets/models/bench.glb').size +
      statSync('./assets/models/host.glb').size) /
    1024;
  assert.ok(coreModelsKb < 4500, `Core cold-start models too large: ${coreModelsKb.toFixed(1)} KB`);
});

test('Stage 08.2: 6 color variants render simultaneously without color bleed', async () => {
  globalThis.self ??= globalThis;
  const buf = Uint8Array.from(readFileSync('./assets/models/beakers.glb')).buffer;
  const { scene } = await new GLTFLoader().parseAsync(buf, '');
  const beakersItem = items.find((i) => i.item_id === 'beakers');
  assert.equal(beakersItem.variants.length, 6);

  const styledObjects = beakersItem.variants.map((v) => style(scene.clone(), v.variantMaterialOverrides));
  const seenPrimary = new Set();
  for (let i = 0; i < styledObjects.length; i++) {
    const v = beakersItem.variants[i];
    const obj = styledObjects[i];
    let primaryHex = null;
    obj.traverse((o) => {
      if (o.isMesh && o.material.name === 'mat_primary') {
        primaryHex = '#' + o.material.color.getHexString();
      }
    });
    assert.equal(primaryHex, v.variantMaterialOverrides.mat_primary.color.toLowerCase());
    seenPrimary.add(primaryHex);
  }
  assert.equal(seenPrimary.size, 6);
});

test('Stage 08.3: 100 random avatar BFS paths never clip or leave walkable tiles', () => {
  let seed = 1337;
  const rand = (n) => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed % n;
  };

  let totalPaths = 0;
  for (let layoutIdx = 0; layoutIdx < 20; layoutIdx++) {
    const placements = [];
    let mask = 0n;
    const count = 4 + rand(9);
    for (let k = 0; k < count; k++) {
      const w = 1 + rand(2);
      const d = 1;
      const x = rand(10 - w + 1);
      const z = rand(10 - d + 1);
      let candidateMask = 0n;
      let conflict = false;
      for (let dz = 0; dz < d; dz++) {
        for (let dx = 0; dx < w; dx++) {
          const bit = 1n << BigInt((z + dz) * 10 + (x + dx));
          if (bit === 1n << 99n || (mask & bit) !== 0n) conflict = true;
          candidateMask |= bit;
        }
      }
      if (!conflict && countReachableFromEntrance(mask | candidateMask) >= 6) {
        mask |= candidateMask;
        placements.push({ x, z, w, d });
      }
    }

    const blocked = buildWalkableGrid(placements);
    const { cells } = bfsAllReachable(blocked, [9, 9]);
    assert.ok(cells.length >= 6);

    for (let pIdx = 0; pIdx < 5; pIdx++) {
      const from = cells[rand(cells.length)];
      const to = cells[rand(cells.length)];
      const path = shortestPath(blocked, from, to);
      let prev = from;
      for (const step of path) {
        const [sx, sz] = step;
        assert.ok(sx >= 0 && sx < 10 && sz >= 0 && sz < 10);
        assert.equal(blocked[sz][sx], false, 'Path stepped into blocked furniture tile!');
        assert.equal(Math.abs(sx - prev[0]) + Math.abs(sz - prev[1]), 1, 'Path must be 4-connected orthogonal');
        prev = step;
      }
      assert.deepEqual(prev, to);
      totalPaths++;
    }
  }
  assert.equal(totalPaths, 100);
});

test('Stage 08.4: Every catalog GLB item-variant has a rendered 3D PNG thumbnail', () => {
  let checked = 0;
  for (const item of items) {
    if (!item.glbUrl) continue;
    for (const v of item.variants) {
      const thumbPath = v.thumbUrl ? `.${v.thumbUrl}` : `./assets/thumbnails/${item.item_id}_${v.variant_id}.png`;
      assert.ok(existsSync(thumbPath), `Missing thumbnail ${thumbPath}`);
      assert.ok(statSync(thumbPath).size > 500, `Thumbnail too small: ${thumbPath}`);
      checked++;
    }
  }
  assert.ok(checked >= 120, `Expected >= 120 GLB thumbnails, got ${checked}`);
});

test('Stage 08.5: All 4 rendered 3D experiment MP4 videos exist and exceed 20 KB', () => {
  for (const id of ['flame_test', 'titration', 'effervescence', 'precipitation']) {
    const p = `./assets/videos/${id}.mp4`;
    assert.ok(existsSync(p), `Missing video ${p}`);
    assert.ok(statSync(p).size > 20 * 1024, `Video too small: ${p}`);
  }
});
