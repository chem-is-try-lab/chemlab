import {readFileSync} from 'node:fs';
import {LIMITED_GIFT_ITEM_SET} from '../config/gameConfig.js';
export const items=JSON.parse(readFileSync(new URL('../config/catalog.json',import.meta.url)));
export const FLAGSHIP_ITEM_SET=new Set(items.filter(i=>i.flagship).map(i=>i.item_id));
export const ACTIVE_CATALOG_ID_SET=new Set(items.map(i=>i.item_id));
export const VARIANT_THUMB_MAP=new Map(items.flatMap(i=>(i.variants||[]).filter(v=>v.thumbUrl).map(v=>[v.variant_id,v.thumbUrl])));
export function syncCatalog(db){
 db.exec('BEGIN IMMEDIATE');
 try{
 const insItem=db.prepare(`INSERT INTO catalog_items VALUES(?,?,?,?,?,?,?,?,?,?,?)
  ON CONFLICT(item_id) DO UPDATE SET name=excluded.name,kind=excluded.kind,min_level=excluded.min_level,price=excluded.price,is_free=excluded.is_free,w=excluded.w,d=excluded.d,height_tier=excluded.height_tier,slot=excluded.slot,glb_url=excluded.glb_url`);
 const insVar=db.prepare(`INSERT INTO item_variants VALUES(?,?,?,?)
  ON CONFLICT(variant_id) DO UPDATE SET name=excluded.name,overrides=excluded.overrides`);
 for(const i of items){
 insItem.run(i.item_id,i.name,i.kind,i.min_level,i.price,+i.is_free,...i.footprint,i.heightTier,i.slot,i.glbUrl);
 for(const v of i.variants)insVar.run(v.variant_id,i.item_id,v.name,JSON.stringify(v.variantMaterialOverrides));
 }
 const existingIds=db.prepare('SELECT item_id FROM catalog_items').all().map(r=>r.item_id);
 const hasInv=Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='inventory'").get());
 const delVars=hasInv
  ? db.prepare('DELETE FROM item_variants WHERE item_id=? AND NOT EXISTS(SELECT 1 FROM inventory WHERE inventory.variant_id=item_variants.variant_id)')
  : db.prepare('DELETE FROM item_variants WHERE item_id=?');
 const delItem=hasInv
  ? db.prepare('DELETE FROM catalog_items WHERE item_id=? AND NOT EXISTS(SELECT 1 FROM inventory WHERE inventory.item_id=catalog_items.item_id) AND NOT EXISTS(SELECT 1 FROM item_variants WHERE item_variants.item_id=catalog_items.item_id)')
  : db.prepare('DELETE FROM catalog_items WHERE item_id=? AND NOT EXISTS(SELECT 1 FROM item_variants WHERE item_variants.item_id=catalog_items.item_id)');
 for(const oid of existingIds){
  if(!ACTIVE_CATALOG_ID_SET.has(oid)){
   delVars.run(oid);
   delItem.run(oid);
  }
 }
 db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e}
}
export function seed(db){
 db.exec('BEGIN IMMEDIATE');
 try{
 for(const i of items){
 const isGiftOnly=LIMITED_GIFT_ITEM_SET.has(i.item_id)||i.item_id.startsWith('gift_');
 if(!isGiftOnly&&['wear','furniture'].includes(i.kind)&&i.price&&![4,5,6].includes(i.variants.length))throw Error(i.item_id);
 db.prepare('INSERT INTO catalog_items VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(i.item_id,i.name,i.kind,i.min_level,i.price,+i.is_free,...i.footprint,i.heightTier,i.slot,i.glbUrl);
 for(const v of i.variants)db.prepare('INSERT INTO item_variants VALUES(?,?,?,?)').run(v.variant_id,i.item_id,v.name,JSON.stringify(v.variantMaterialOverrides));
 }
 db.exec('COMMIT');
 }catch(e){db.exec('ROLLBACK');throw e}
}
