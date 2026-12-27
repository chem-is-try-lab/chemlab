import {readFileSync} from 'node:fs';
import {LIMITED_GIFT_ITEM_SET} from '../config/gameConfig.js';
export const items=JSON.parse(readFileSync(new URL('../config/catalog.json',import.meta.url)));
export const FLAGSHIP_ITEM_SET=new Set(items.filter(i=>i.flagship).map(i=>i.item_id));
export function syncCatalog(db){
 db.exec('BEGIN IMMEDIATE');
 try{
 const insItem=db.prepare('INSERT OR IGNORE INTO catalog_items VALUES(?,?,?,?,?,?,?,?,?,?,?)');
 const insVar=db.prepare('INSERT OR IGNORE INTO item_variants VALUES(?,?,?,?)');
 for(const i of items){
 insItem.run(i.item_id,i.name,i.kind,i.min_level,i.price,+i.is_free,...i.footprint,i.heightTier,i.slot,i.glbUrl);
 for(const v of i.variants)insVar.run(v.variant_id,i.item_id,v.name,JSON.stringify(v.variantMaterialOverrides));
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
