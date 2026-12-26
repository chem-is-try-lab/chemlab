import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {seed,items} from '../server/catalog.js';
import {bonus,reward} from '../config/gameConfig.js';
import {model,style} from '../client/models.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync('server/schema.sql','utf8'));seed(db);
assert.equal(items.length,109);assert.equal(items.filter(i=>i.is_free).length,2);
db.exec("INSERT INTO students(username,password_hash,display_name) VALUES('student01','test','阿晴')");
const grant=db.prepare("INSERT INTO inventory(student_id,item_id,variant_id,source,acquired_at) VALUES(1,?,?,?,0)");
grant.run('bench','bench_1','seed');
grant.run('stool','stool_1','seed');
grant.run('tap','tap_1','seed');
grant.run('cupboard','cupboard_1','seed');
assert.throws(()=>grant.run('f02','f01_1','free'),/FOREIGN/);
grant.run('f02','f02_1','free');
assert.throws(()=>grant.run('f02','f02_1','free'),/UNIQUE/);
grant.run('filter_set','filter_set_1','free');
assert.throws(()=>grant.run('f02','f02_1','free'),/FREE_LIMIT/);
assert.equal(db.prepare('SELECT free_items_claimed n FROM students').get().n,2);
assert.deepEqual([1,2,3,4,5].map(reward).map(x=>x[0]),[4,3,2,1,1]);
assert.deepEqual([49,50,79,80].map(x=>bonus(x,100)),[0,1,1,2]);
globalThis.self ??= globalThis;
const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(readFileSync('assets/models/beakers.glb')).buffer,'');
let first;
for(const v of items.find(i=>i.item_id==='beakers').variants){
 const obj=style(scene.clone(),v.variantMaterialOverrides);
 const names=new Set();
 obj.traverse(o=>{if(o.isMesh){names.add(o.material.name);if(o.material.name==='mat_primary'){
 assert.equal('#'+o.material.color.getHexString(),v.variantMaterialOverrides.mat_primary.color.toLowerCase());first??=o.material;
 }}});
 for(const n of ['mat_primary','mat_accent','mat_liquid'])assert(names.has(n));
}
assert.equal(first.color.getHexString(),'f6dbac');
assert((await model({actor:true})).getObjectByName('Socket_Head'));
assert((await model({})).children.length);
console.log('SQLite, catalog, rewards, GLB, variants and fallback OK');
