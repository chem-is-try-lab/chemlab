import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {clone} from 'three/addons/utils/SkeletonUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
const cache=new Map(), loader=new GLTFLoader();
function fallback(actor,[w,d]){
 const g=new T.Group();
 function part(geometry,name,color,x,y,z){
  const m=new T.MeshStandardMaterial({color,roughness:.7});m.name=name;
  const obj=new T.Mesh(geometry,m);obj.position.set(x,y,z);g.add(obj);return obj;
 }
 if(!actor){
  part(new RoundedBoxGeometry(w-.12,.36,d-.12,5,.085),'mat_primary',0xf2dbb1,0,.18,0);
  part(new RoundedBoxGeometry(w-.08,.08,d-.08,4,.035),'mat_accent',0x76b3a1,0,.39,0);
  return g;
 }
 const ball=(r,...a)=>part(new T.SphereGeometry(r,32,20),...a);
 ball(.29,'skin',0xffdcba,0,1,0);
 part(new T.CapsuleGeometry(.186,.15,10,24),'mat_primary',0x69bcae,0,.49,0);
 for(const s of [-1,1]){
  ball(.026,'eye',0x463332,.106*s,1,.269);
  ball(.047,'blush',0xf79491,.155*s,.933,.239).scale.set(1,.54,.24);
  part(new T.CapsuleGeometry(.067,.13,8,16),'skin',0xffdcba,.215*s,.5,0).rotation.z=.25*s;
  part(new T.CapsuleGeometry(.082,.13,8,16),'mat_accent',0x926447,.092*s,.147,0);
 }
 for(const [n,y,z] of [['Head',1.28,0],['Body',.5,0],['Face',1,.29],['Back',.54,-.18]]){
  const p=new T.Group();p.name='Socket_'+n;p.position.set(0,y,z);g.add(p);
 }
 return g;
}
export function style(root,overrides={}){
 root.traverse(o=>{
  if(!o.isMesh)return;
  const copy=m=>{
   const v=m.clone(),p=overrides[m.name]||{};
   for(const k of ['color','emissive'])if(p[k]&&v[k])v[k].set(p[k]);
   for(const k of ['roughness','metalness','emissiveIntensity','opacity'])if(Number.isFinite(p[k]))v[k]=p[k];
   if(v.opacity<1){v.transparent=true;v.depthWrite=false}
   return v;
  };
  o.material=Array.isArray(o.material)?o.material.map(copy):copy(o.material);
  o.castShadow=!([o.material].flat().some(m=>m.transparent));o.receiveShadow=true;
 });
 return root;
}
export async function model({glbUrl,footprint=[1,1],actor=false},variantMaterialOverrides={}){
 let root;
 if(glbUrl)try{
  if(!cache.has(glbUrl))cache.set(glbUrl,loader.loadAsync(glbUrl));
  const asset=await cache.get(glbUrl);root=clone(asset.scene);root.animations=asset.animations;
 }catch(err){cache.delete(glbUrl);console.warn('Asset fallback',glbUrl,err.message)}
 return style(root||fallback(actor,footprint),variantMaterialOverrides);
}
