export const MAX_LEVEL=50;
export const levels=[
 0,270,540,810,1080,1350,1620,1890,
 2250,2610,2970,3330,3690,4050,4410,
 5170,5930,6690,7450,8210,8970,9730,10490,11250,12010,
 13110,14210,15310,16410,17510,18610,19710,20810,21910,23010,
 24760,26510,28260,30010,31760,33510,35260,
 37510,39760,42010,44260,46510,48760,51010,53260
];
export const EXPERIMENT_DURATION_SEC=12*3600; // 43200s (12 hours)

export const getMaxEnergyForLevel=level=>{
 if(level>=45)return 10;
 if(level>=38)return 9;
 if(level>=30)return 8;
 if(level>=22)return 7;
 if(level>=15)return 6;
 if(level>=10)return 5;
 if(level>=5)return 4;
 return 3;
};

export const getMaxBenchesForLevel=level=>{
 if(level>=44)return 6;
 if(level>=32)return 5;
 if(level>=20)return 4;
 if(level>=10)return 3;
 if(level>=3)return 2;
 return 1;
};

export const EXTRA_BENCH_TIERS=[
 {slot:2,min_level:3,price:30},
 {slot:3,min_level:10,price:80},
 {slot:4,min_level:20,price:180},
 {slot:5,min_level:32,price:350},
 {slot:6,min_level:44,price:600}
];

export const TAP_WASH_SPECS={
 tap:{hours:6,durationSec:6*3600,slots:2,label:'Standard Lab Washing Tap'},
 tap_brass:{hours:5,durationSec:5*3600,slots:3,label:'Swan-Neck Brass Lab Tap'},
 tap_sensor:{hours:4,durationSec:4*3600,slots:4,label:'Cleanroom Sensor Wash Tap'},
 tap_copper:{hours:3,durationSec:3*3600,slots:5,label:'Apothecary Copper Tap'},
 tap_crystal:{hours:2,durationSec:2*3600,slots:6,label:'Deionised Twin-Spout Tap'},
 tap_astral_fountain:{hours:1.5,durationSec:5400,slots:8,label:'Astral Crystal Twin-Fountain Sink'}
};
export const isTapItem=itemId=>typeof itemId==='string'&&(itemId==='tap'||itemId==='sink'||itemId.startsWith('tap_')||itemId.startsWith('sink_'));
export const getTapWashSpec=(itemId,minLevel=1)=>{
 if(itemId&&Object.prototype.hasOwnProperty.call(TAP_WASH_SPECS,itemId)){
  return{item_id:itemId,...TAP_WASH_SPECS[itemId]};
 }
 const lv=Number(minLevel)||1;
 if(lv>=40)return{item_id:itemId||'tap',hours:1.5,durationSec:5400,slots:8,label:'Master Lab Wash Station'};
 if(lv>=30)return{item_id:itemId||'tap',hours:2,durationSec:2*3600,slots:6,label:'High-Flow Deionised Sink'};
 if(lv>=20)return{item_id:itemId||'tap',hours:3,durationSec:3*3600,slots:5,label:'Precision Lab Sink'};
 if(lv>=10)return{item_id:itemId||'tap',hours:4,durationSec:4*3600,slots:4,label:'Modern Sensor Wash Sink'};
 if(lv>=5)return{item_id:itemId||'tap',hours:5,durationSec:5*3600,slots:3,label:'Upgraded Lab Sink'};
 return{item_id:itemId||'tap',...TAP_WASH_SPECS.tap};
};
export const isStoolItem=itemId=>typeof itemId==='string'&&(itemId==='stool'||itemId==='f01'||itemId.startsWith('stool_'));
export const normalizeWearSlot=slot=>{
 const s=String(slot||'').trim();
 if(s==='Head'||s==='Face'||s==='Body'||s==='Back')return s;
 const low=s.toLowerCase();
 if(low==='hat'||low==='headwear')return 'Head';
 if(low==='glasses'||low==='goggles'||low==='eyewear')return 'Face';
 if(low==='pin'||low==='coat'||low==='outfit')return 'Body';
 if(low==='aura'||low==='wings'||low==='back'||low==='bag')return 'Back';
 return 'Head';
};

export const APPARATUS_IDS=[
 'f06','f02','f03','f04','f07','f12','filter_set',
 'beakers','lamp','titrate','electro_cell','prism','hood','reflux_rig'
];

export const RAW_MATERIALS=[
 {id:'mat_distilled',name:'Distilled Water',formula:'H₂O(l)',min_level:1,price:2,color:'#67E8F9',desc:'Deionised solvent for filtration, dilution, and rinses.'},
 {id:'mat_indicator',name:'Universal Indicator',formula:'pH dye',min_level:1,price:3,color:'#A78BFA',desc:'Broad-range indicator showing pH 1–14 colour spectrum.'},
 {id:'mat_salt_mix',name:'Metal Salt Samples',formula:'Na⁺/K⁺/Cu²⁺',min_level:1,price:4,color:'#FBBF24',desc:'Assorted chloride salts for flame tests & crystallization.'},
 {id:'mat_carbonate',name:'Carbonate & Metal Strips',formula:'CaCO₃ / Mg',min_level:2,price:4,color:'#CBD5E1',desc:'Reactive solids for CO₂ and H₂ gas evolution tests.'},
 {id:'mat_acid_base',name:'Dilute HCl & NaOH',formula:'HCl / NaOH',min_level:2,price:5,color:'#F472B6',desc:'Standardized acid and alkali reagents for neutralization & titration.'},
 {id:'mat_precipitate',name:'AgNO₃ / BaCl₂ Reagent',formula:'Ag⁺ / Ba²⁺',min_level:4,price:7,color:'#FDE68A',desc:'Analytical halide and sulphate precipitation reagents.'},
 {id:'mat_oxidizer',name:'Acidified KMnO₄ & FeSO₄',formula:'MnO₄⁻ / Fe²⁺',min_level:8,price:10,color:'#C084FC',desc:'Deep-violet redox titrant and reducing iron(II) stock.'},
 {id:'mat_organic',name:'Ethanol & Ethanoic Acid',formula:'C₂H₅OH / CH₃COOH',min_level:8,price:14,color:'#FB923C',desc:'Organic feedstocks for distillation, esterification, and soap.'},
 {id:'mat_catalyst',name:'Catalyst Pack',formula:'conc. H₂SO₄',min_level:12,price:20,color:'#F87171',desc:'High-grade dehydrating acid catalyst for organic synthesis.'}
];
export const RAW_MATERIALS_BY_ID=new Map(RAW_MATERIALS.map(m=>[m.id,m]));

export const STARTER_PACK={
 apparatus:[],
 materials:{mat_distilled:4,mat_salt_mix:4,mat_indicator:2}
};
export const FREE_CLAIM_LIMIT=2;
export const NON_WASHABLE_APPARATUS_IDS=['f06','f07','hood'];
const NON_WASHABLE_SET=new Set(NON_WASHABLE_APPARATUS_IDS);
export const isWashableApparatus=itemId=>!NON_WASHABLE_SET.has(itemId);

export const GREET_REWARD={classmateExp:6,classmateTokens:3,teacherExp:6,teacherTokens:3,dailyCap:5};
export const CHALLENGE_REWARD={
 baseCoins:10,
 baseExp:22,
 rewardByTrial:trial=>{
  const scale=trial<=1?1.0:trial===2?0.6:trial===3?0.35:0.15;
  return [Math.max(1,Math.round(10*scale)),Math.max(2,Math.round(22*scale))];
 },
 extensionBonus:(hits,total)=>{
  if(total<=0||hits<=0)return 0;
  return Math.max(1,Math.round((hits/total)*6));
 }
};

export const DAILY_GIFT_MATERIALS=[
 {mat_distilled:2,mat_salt_mix:1},
 {mat_distilled:2,mat_indicator:1},
 {mat_salt_mix:2,mat_carbonate:1},
 {mat_acid_base:1,mat_indicator:1,mat_distilled:1},
 {mat_acid_base:2,mat_precipitate:1},
 {mat_precipitate:1,mat_oxidizer:1,mat_distilled:2},
 {mat_organic:1,mat_oxidizer:1,mat_acid_base:2}
];

export const EXPERIMENTS=[
 {id:'flame_test',name:'Flame Test',tier:'simple',min_level:1,durationSec:EXPERIMENT_DURATION_SEC,apparatus:['f06'],materials:{mat_salt_mix:1},rewardMol:18,rewardExp:35,equation:'Na⁺ yellow · Cu²⁺ blue-green · K⁺ lilac · Li⁺ crimson',summary:'Dip wire loop into metal salt solutions and observe characteristic emission flames.'},
 {id:'filtration',name:'Gravity Filtration',tier:'simple',min_level:1,durationSec:EXPERIMENT_DURATION_SEC,apparatus:['f02','filter_set'],materials:{mat_distilled:1,mat_salt_mix:1},rewardMol:22,rewardExp:42,equation:'Insoluble residue(s) | Filtrate(aq) → clear liquid',summary:'Separate insoluble precipitate from aqueous salt solution through pleated filter paper.'},
 {id:'ph_indicator',name:'pH & Universal Indicator',tier:'simple',min_level:1,durationSec:EXPERIMENT_DURATION_SEC,apparatus:['f03','f12'],materials:{mat_indicator:1,mat_distilled:1},rewardMol:25,rewardExp:50,equation:'pH 1–3 red · pH 7 emerald · pH 11–14 violet',summary:'Compare a 6-tube rainbow pH spectrum using universal indicator dropper bottles.'},
 {id:'crystallization',name:'Salt Crystallization',tier:'simple',min_level:5,durationSec:EXPERIMENT_DURATION_SEC,apparatus:['f06','f04'],materials:{mat_salt_mix:1,mat_distilled:1},rewardMol:32,rewardExp:62,equation:'CuSO₄(aq) → CuSO₄·5H₂O(s) blue crystals',summary:'Gently evaporate saturated copper(II) salt solution to grow blue geometric crystals.'},
 {id:'gas_evolution',name:'Gas Evolution Test (H₂ / CO₂)',tier:'simple',min_level:10,durationSec:EXPERIMENT_DURATION_SEC,apparatus:['f03','f02'],materials:{mat_acid_base:1,mat_carbonate:1},rewardMol:38,rewardExp:75,equation:'CaCO₃(s) + 2HCl(aq) → CaCl₂(aq) + H₂O(l) + CO₂(g)↑',summary:'Evolve colourless gas bubbles into limewater to confirm carbonate or active metal reaction.'},
 {id:'neutralization',name:'Acid-Base Neutralization',tier:'moderate',min_level:15,durationSec:EXPERIMENT_DURATION_SEC,apparatus:['lamp','f02'],materials:{mat_acid_base:1,mat_indicator:1},rewardMol:48,rewardExp:90,equation:'H⁺(aq) + OH⁻(aq) → H₂O(l)   ΔH < 0',summary:'Balance strong acid and alkali stoichiometrically until indicator reaches neutral emerald.'},
 {id:'precipitation',name:'Precipitation Analysis',tier:'moderate',min_level:18,durationSec:EXPERIMENT_DURATION_SEC,apparatus:['f03','beakers'],materials:{mat_precipitate:1,mat_salt_mix:1},rewardMol:56,rewardExp:105,equation:'Ag⁺(aq) + I⁻(aq) → AgI(s)↓  |  Ba²⁺ + SO₄²⁻ → BaSO₄(s)↓',summary:'Identify halide and sulphate ions by observing dense white and pale-yellow precipitates.'},
 {id:'titration',name:'Acid-Base Titration',tier:'moderate',min_level:22,durationSec:EXPERIMENT_DURATION_SEC,apparatus:['titrate','lamp','beakers'],materials:{mat_acid_base:2,mat_indicator:1},rewardMol:66,rewardExp:122,equation:'HCl(aq) + NaOH(aq) → NaCl(aq) + H₂O(l)',summary:'Perform volumetric titration with burette delivery to a persistent pale-pink endpoint.'},
 {id:'distillation',name:'Fractional Distillation',tier:'moderate',min_level:26,durationSec:EXPERIMENT_DURATION_SEC,apparatus:['prism','f06','lamp'],materials:{mat_organic:2,mat_distilled:1},rewardMol:75,rewardExp:140,equation:'Mixture(l) ⇄ Vapour(g) → Pure distillate(l)',summary:'Separate volatile ethanol fraction using a water-cooled Liebig condenser rig.'},
 {id:'electrolysis',name:'Electrolysis of Solutions',tier:'moderate',min_level:30,durationSec:EXPERIMENT_DURATION_SEC,apparatus:['electro_cell','f02','f03'],materials:{mat_salt_mix:2,mat_acid_base:1},rewardMol:85,rewardExp:160,equation:'2H₂O(l) → 2H₂(g)↑ (cathode) + O₂(g)↑ (anode)',summary:'Drive redox half-reactions at twin graphite electrodes and collect evolved gases.'},
 {id:'redox_titration',name:'Redox Titration (KMnO₄)',tier:'advanced',min_level:33,durationSec:EXPERIMENT_DURATION_SEC,apparatus:['titrate','beakers','hood'],materials:{mat_oxidizer:2,mat_acid_base:1},rewardMol:95,rewardExp:180,equation:'MnO₄⁻ + 8H⁺ + 5Fe²⁺ → Mn²⁺ + 5Fe³⁺ + 4H₂O',summary:'Self-indicating permanganate titration flashing deep violet to pale green at endpoint.'},
 {id:'clock_reaction',name:'Iodine Clock Reaction',tier:'advanced',min_level:36,durationSec:EXPERIMENT_DURATION_SEC,apparatus:['f07','lamp','f02','beakers'],materials:{mat_oxidizer:2,mat_carbonate:1,mat_distilled:1},rewardMol:108,rewardExp:200,equation:'IO₃⁻ + 3HSO₃⁻ → I⁻ + 3SO₄²⁻ + 3H⁺  →  blue-black starch',summary:'Precisely timed paired flasks snapping suddenly from colourless to deep starch-indigo.'},
 {id:'esterification',name:'Esterification under Reflux',tier:'advanced',min_level:39,durationSec:EXPERIMENT_DURATION_SEC,apparatus:['reflux_rig','lamp','hood'],materials:{mat_organic:2,mat_catalyst:1,mat_distilled:1},rewardMol:120,rewardExp:220,equation:'CH₃COOH + C₂H₅OH ⇌ CH₃COOC₂H₅ + H₂O',summary:'Heat ethanoic acid and ethanol under vertical reflux with conc. H₂SO₄ catalyst.'},
 {id:'saponification',name:'Saponification (Soap Synthesis)',tier:'advanced',min_level:42,durationSec:EXPERIMENT_DURATION_SEC,apparatus:['reflux_rig','filter_set','f07','f02'],materials:{mat_organic:2,mat_acid_base:2,mat_salt_mix:1},rewardMol:132,rewardExp:240,equation:'Ester / Triglyceride + 3NaOH → Glycerol + 3Soap(s)',summary:'Alkaline hydrolysis yielding pearlescent soap curds separated via salting-out filtration.'},
 {id:'aspirin_synthesis',name:'Aspirin Synthesis & Recrystallization',tier:'advanced',min_level:46,durationSec:EXPERIMENT_DURATION_SEC,apparatus:['reflux_rig','prism','f07','hood'],materials:{mat_organic:2,mat_catalyst:2,mat_indicator:1},rewardMol:145,rewardExp:260,equation:'Salicylic acid + (CH₃CO)₂O → Aspirin + CH₃COOH',summary:'Multi-stage reflux esterification and cooling recrystallization yielding needle crystals.'}
];
export const EXPERIMENTS_BY_ID=new Map(EXPERIMENTS.map(e=>[e.id,e]));

export const ASSIST_RULES={
 maxClassmateVisitsPerDay:3,
 maxTeacherVisitsPerDay:1,
 hostBonusPerAssist:0.20,
 maxHostBonusAssisters:5,
 visitorReward:(trial,isTeacher)=>{
  const baseMol=isTeacher?12:6;
  const baseExp=isTeacher?22:12;
  const scale=trial<=1?1.0:trial===2?0.6:trial===3?0.35:0.15;
  const minMol=isTeacher?2:1;
  const minExp=isTeacher?4:2;
  return [Math.max(minMol,Math.round(baseMol*scale)),Math.max(minExp,Math.round(baseExp*scale))];
 },
 extensionBonus:(isTeacher,hits,total)=>{
  if(total<=0||hits<=0)return 0;
  const maxB=isTeacher?8:4;
  return Math.max(1,Math.round((hits/total)*maxB));
 },
 hostBonusMultiplier:assistCount=>1+Math.min(5,Math.max(0,assistCount))*0.20
};

export const BASIC_PRACTICE_RULES={
 dailyCap:1,
 expByTrial:trial=>{
  const scale=trial<=1?1.0:trial===2?0.6:trial===3?0.35:0.20;
  return Math.max(1,Math.round(15*scale));
 },
 tokensByTrial:trial=>{
  const scale=trial<=1?1.0:trial===2?0.6:trial===3?0.35:0.20;
  return Math.max(1,Math.round(6*scale));
 }
};

export const MALE_HAIR_STYLE_IDS=[
 'short_classic','side_part','slick_back','academic_wave','ivy_crop','professor_tidy'
];

export const HAIR_STYLE_CHOICES=[
 ['bob','Classic Bob'],
 ['ponytail','High Ponytail'],
 ['bun','Twin Buns'],
 ['wavy','Wavy Long'],
 ['pigtails','Twin Pigtails'],
 ['braid','Side Braid'],
 ['hime_cut','Hime Straight'],
 ['half_up','Half-Up Ribbon'],
 ['pixie_bob','Soft Pixie Bob'],
 ['long_curl','Long Curls'],
 ['short_classic','Short Classic'],
 ['side_part','Neat Side Part'],
 ['slick_back','Slicked Back'],
 ['academic_wave','Academic Wave'],
 ['ivy_crop','Ivy League Crop'],
 ['professor_tidy','Professor Tidy']
];

export const GENDER_CHOICES=[
 ['female','Girl'],
 ['male','Boy']
];

export const EYE_STYLE_CHOICES=[
 ['bright','Bright Round','#141820'],
 ['calm','Calm Almond','#141820'],
 ['curious','Wide Curious','#141820'],
 ['scholar','Sharp Scholar','#141820'],
 ['cheerful','Happy Wink','#141820'],
 ['crescent','Crescent Smile','#141820'],
 ['starry','Starry Sparkle','#141820'],
 ['sleepy','Gentle Droop','#141820']
];

export const BROW_STYLE_CHOICES=[
 ['soft','Soft Arch'],
 ['classic','Classic Straight'],
 ['bold','Bold Thick'],
 ['gentle','Gentle Curve'],
 ['angled','Sharp Angled'],
 ['thin','Fine Slim']
];

export const EAR_STYLE_CHOICES=[
 ['classic','Classic'],
 ['pearl_stud','Pearl Stud'],
 ['gold_hoop','Gold Stud']
];

export const MOUTH_STYLE_CHOICES=[
 ['smile','Warm Smile'],
 ['grin','Happy Grin'],
 ['cat','Playful'],
 ['serene','Serene']
];

export const NOSE_STYLE_CHOICES=[
 ['classic','Button'],
 ['petite','Petite'],
 ['bridge','Defined']
];

export const SKIN_COLOR_CHOICES=[
 ['porcelain','Porcelain','#FBE5D6'],
 ['peach','Soft Peach','#F6D2BE'],
 ['warm','Warm Ivory','#EFC2A4'],
 ['honey','Honey','#DBA783'],
 ['caramel','Caramel','#C0865E'],
 ['chestnut','Deep Chestnut','#946243']
];
export const SKIN_COLOR_HEX=Object.fromEntries(SKIN_COLOR_CHOICES.map(([id,,hex])=>[id,hex]));

export const HAIR_COLOR_CHOICES=[
 ['chestnut','Chestnut','#6E422C'],
 ['espresso','Espresso','#3B2820'],
 ['honey','Honey Gold','#C79252'],
 ['matcha','Matcha','#538A74'],
 ['berry','Berry Rose','#A8586B'],
 ['slate','Slate Blue','#5D6B82'],
 ['sakura','Sakura Pink','#D98AA0'],
 ['lavender','Lilac Mist','#9B86BD'],
 ['rosegold','Rose Gold','#D89A8E'],
 ['ashblonde','Ash Blonde','#D8C59E'],
 ['navy','Midnight Navy','#2E3A59'],
 ['cocoa','Cocoa Truffle','#54392D'],
 ['peach','Peach Coral','#E59882'],
 ['mintfrost','Mint Frost','#7FBAA9']
];
export const HAIR_COLOR_HEX=Object.fromEntries(HAIR_COLOR_CHOICES.map(([id,,hex])=>[id,hex]));

export const COAT_STYLE_CHOICES=[
 ['classic','Classic Lab Coat'],
 ['ribbon','Ribbon Capelet'],
 ['cardigan','Cardigan Coat'],
 ['blazer','Academy Blazer']
];

export const COAT_COLOR_CHOICES=[
 {id:'ivory_mint',name:'Ivory & Mint',coat:'#F5EFE4',sweater:'#4FA38E',tie:'#E47760',accent:'#4FA38E',skirt:'#5B4B44'},
 {id:'blush_sakura',name:'Sakura Blush',coat:'#FBF0F3',sweater:'#E08DA6',tie:'#C85C7E',accent:'#D98AA0',skirt:'#6C4A58'},
 {id:'lavender_mist',name:'Lavender Mist',coat:'#F4F0FA',sweater:'#9B86BD',tie:'#6D549B',accent:'#8E76B8',skirt:'#483C61'},
 {id:'sky_sailor',name:'Sky Sailor',coat:'#F0F6FB',sweater:'#558DBC',tie:'#D95F5F',accent:'#4C84B5',skirt:'#2D4160'},
 {id:'butter_honey',name:'Honey Cream',coat:'#FDF6E7',sweater:'#D8A24A',tie:'#B86843',accent:'#C8923E',skirt:'#6B5138'},
 {id:'sage_botanic',name:'Botanical Sage',coat:'#EEF5EE',sweater:'#649675',tie:'#C96F56',accent:'#558766',skirt:'#3F5447'},
 {id:'berry_velvet',name:'Berry Velvet',coat:'#F9EEF2',sweater:'#9E4B68',tie:'#E0B05B',accent:'#8B3B56',skirt:'#4D2C3A'},
 {id:'navy_academy',name:'Navy Academy',coat:'#F4F1EA',sweater:'#34496E',tie:'#C85A5A',accent:'#2B3F66',skirt:'#25324C'},
 {id:'rose_quartz',name:'Rose Quartz',coat:'#FCEEF0',sweater:'#CE7D88',tie:'#9D4E5A',accent:'#C26E79',skirt:'#5C3B42'},
 {id:'mint_sorbet',name:'Mint Sorbet',coat:'#EDF8F4',sweater:'#5CB49F',tie:'#E28E63',accent:'#4AA38E',skirt:'#37544E'},
 {id:'cream_caramel',name:'Cream Caramel',coat:'#FAF2E6',sweater:'#B87E4C',tie:'#7F4B2B',accent:'#A66D3E',skirt:'#4F3626'},
 {id:'cobalt_prep',name:'Cobalt Prep',coat:'#F1F4FC',sweater:'#3E5EA8',tie:'#D6A44A',accent:'#335096',skirt:'#263354'},
 {id:'olive_botanic',name:'Olive Botanic',coat:'#F2F4E8',sweater:'#7E8D54',tie:'#C2734D',accent:'#6E7D45',skirt:'#414930'},
 {id:'lilac_cream',name:'Lilac Cream',coat:'#F8F2FA',sweater:'#A97EB5',tie:'#D68BA5',accent:'#9668A3',skirt:'#4E3856'}
];
export const COAT_COLOR_BY_ID=new Map(COAT_COLOR_CHOICES.map(c=>[c.id,c]));

export const WALL_DESIGN_CHOICES=[
 ['cream_plaster','Smooth Plaster'],
 ['mint_tile','Ceramic Tile'],
 ['vintage_brick','Brick'],
 ['wainscot_panel','Wainscot'],
 ['starry_navy','Starry'],
 ['school_tile','School Lab Tile'],
 ['hex_lab_tile','Hex Lab Tile'],
 ['chalkboard_panel','Chalkboard Wall'],
 ['cedar_shiplap','Cedar Shiplap'],
 ['botanical_mural','Botanical Mural']
];
export const SHOP_WALL_DESIGNS=[
 {id:'hex_lab_tile',name:'Hexagon Lab Tile',price:12,min_level:1,previewHex:'#B8DCD0',desc:'Clean geometric honeycomb ceramic tile for modern labs.'},
 {id:'chalkboard_panel',name:'Slate Chalkboard Wall',price:15,min_level:1,previewHex:'#2F5246',desc:'Matte green-slate chalkboard finish with faint grid lines.'},
 {id:'cedar_shiplap',name:'Cedar Shiplap Panel',price:14,min_level:1,previewHex:'#B9885E',desc:'Warm horizontal beveled cedar timber slats.'},
 {id:'botanical_mural',name:'Botanical Hex Mural',price:18,min_level:2,previewHex:'#9CC3A6',desc:'Minimalist botanical leaf & chemistry hexagon accent wall.'}
];
export const SHOP_WALL_DESIGNS_BY_ID=new Map(SHOP_WALL_DESIGNS.map(d=>[d.id,d]));

export const SHOP_COLOR_PACKS=[
 {id:'pack_pastel',name:'Pastel Sorbet Palette',price:10,min_level:1,wallColor:'sakura',floorColor:'pearl_terrazzo',rugColor:'lilac_mist',swatches:['#EBD0DA','#CBE2DA','#DCE8F4','#EFE4BF'],desc:'Unlocks soft Sakura, Seafoam, Cloud Blue & Vanilla swatches.'},
 {id:'pack_academy',name:'Royal Academy Palette',price:14,min_level:1,wallColor:'emerald',floorColor:'mahogany',rugColor:'gold_ochre',swatches:['#2B5B4E','#3B4268','#7C3F44','#593425'],desc:'Unlocks Emerald, Royal Indigo, Burgundy & Mahogany swatches.'},
 {id:'pack_nordic',name:'Nordic Studio Palette',price:12,min_level:2,wallColor:'oat_linen',floorColor:'birch',rugColor:'mist_grey',swatches:['#E2DACB','#C8CDD3','#D6CBB8','#8B9BA8'],desc:'Unlocks Oat Linen, Mist Grey, Birch & Nordic Slate swatches.'}
];
export const SHOP_COLOR_PACKS_BY_ID=new Map(SHOP_COLOR_PACKS.map(p=>[p.id,p]));

export const SHOP_SPECIAL_FINISHES=[
 {id:'finish_gold',name:'24K Gold Leaf',price:65,min_level:2,color:'#D8A838',accent:'#F2D272',metalness:0.92,roughness:0.22,desc:'Lustrous 24K gold metallic finish applicable to any placed item.'},
 {id:'finish_silver',name:'Brushed Silver',price:45,min_level:1,color:'#CBD5E1',accent:'#E2E8F0',metalness:0.88,roughness:0.25,desc:'Crisp laboratory-grade brushed silver finish for any item.'},
 {id:'finish_copper',name:'Hammered Copper',price:55,min_level:2,color:'#C8734A',accent:'#E59A73',metalness:0.86,roughness:0.28,desc:'Warm apothecary copper sheen applicable to any furniture or apparatus.'},
 {id:'finish_iron',name:'Forged Cast Iron',price:40,min_level:1,color:'#47505A',accent:'#64748B',metalness:0.80,roughness:0.38,desc:'Matte forged iron finish for industrial & classic benches.'},
 {id:'finish_rosegold',name:'Rose Gold Satin',price:80,min_level:4,color:'#D99B8C',accent:'#F2C4B8',metalness:0.88,roughness:0.24,desc:'Warm rose-gold satin finish for luxury lab customization.'},
 {id:'finish_obsidian',name:'Obsidian Titanium',price:95,min_level:6,color:'#2A303B',accent:'#4C5A70',metalness:0.85,roughness:0.26,desc:'Deep dark titanium sheen with subtle specular highlights.'}
];
export const SHOP_SPECIAL_FINISHES_BY_ID=new Map(SHOP_SPECIAL_FINISHES.map(f=>[f.id,f]));

export const WALL_COLOR_CHOICES=[
 ['cream','Warm Cream','#D4C4AA'],
 ['sage','Sage Mist','#B6CBB7'],
 ['mint','Mint','#A4CEBC'],
 ['rose','Dusty Rose','#DFBAC0'],
 ['powder_blue','Powder Blue','#B8CFE2'],
 ['butter','Buttercream','#ECDDA6'],
 ['terracotta','Terracotta','#CA9474'],
 ['brick','Brick Clay','#B07050'],
 ['lavender','Lavender','#C6BAD8'],
 ['peach','Peach','#E2B9A1'],
 ['slate','Slate','#99A7B6'],
 ['forest','Forest','#6A8B78'],
 ['navy','Navy','#28375E'],
 ['charcoal','Charcoal','#4B5563'],
 // Pack: Pastel Sorbet
 ['sakura','Sakura','#EBD0DA','pack_pastel'],
 ['seafoam','Seafoam','#CBE2DA','pack_pastel'],
 ['cloud_blue','Cloud Blue','#DCE8F4','pack_pastel'],
 ['vanilla','Vanilla','#EFE4BF','pack_pastel'],
 // Pack: Royal Academy
 ['emerald','Emerald','#2B5B4E','pack_academy'],
 ['royal_indigo','Royal Indigo','#3B4268','pack_academy'],
 ['burgundy','Burgundy','#7C3F44','pack_academy'],
 // Pack: Nordic Studio
 ['oat_linen','Oat Linen','#E2DACB','pack_nordic'],
 ['mist_grey','Mist Grey','#C8CDD3','pack_nordic']
];
export const WALL_COLOR_HEX=Object.fromEntries(WALL_COLOR_CHOICES.map(([id,,hex])=>[id,hex]));

export const FLOOR_DESIGN_CHOICES=[
 ['warm_oak','Wood Plank'],
 ['honey_herringbone','Herringbone Wood'],
 ['chevron_parquet','Chevron Parquet'],
 ['beige_stone','Stone Slab'],
 ['terrazzo','Terrazzo'],
 ['brick_tile','Heritage Brick'],
 ['checkered_tile','Checkered Tile'],
 ['marble_tile','Marble Tile'],
 ['hex_tile','Hexagonal Tile'],
 ['epoxy_lab','Epoxy Lab Tile'],
 ['slate_mosaic','Slate Mosaic'],
 ['plush_carpet','Plush Full Carpet'],
 ['woven_carpet','Woven Full Carpet'],
 ['velvet_carpet','Velvet Star Carpet']
];
export const SHOP_FLOOR_DESIGNS=[
 {id:'brick_tile',name:'Heritage Brick Floor',price:14,min_level:1,previewHex:'#B25D44',desc:'Warm kiln-fired brick floor with crisp mortar joints.'},
 {id:'checkered_tile',name:'Checkered Studio Tile',price:14,min_level:1,previewHex:'#CBD5E1',desc:'Classic two-tone checkered ceramic laboratory tiles.'},
 {id:'marble_tile',name:'Veined Marble Tile',price:20,min_level:1,previewHex:'#E2E8F0',desc:'Polished architectural marble floor slabs with subtle veining.'},
 {id:'hex_tile',name:'Hexagonal Ceramic Tile',price:18,min_level:1,previewHex:'#78A094',desc:'Modern honeycomb hexagonal floor tiles.'},
 {id:'epoxy_lab',name:'Chemical Epoxy Floor',price:12,min_level:1,previewHex:'#8B9CA8',desc:'Smooth school-grade chemical-resistant epoxy floor.'},
 {id:'slate_mosaic',name:'Slate Diamond Mosaic',price:16,min_level:1,previewHex:'#7F8C96',desc:'Refined stone mosaic grid with contrasting corner diamonds.'},
 {id:'chevron_parquet',name:'Chevron Wood Parquet',price:18,min_level:2,previewHex:'#B58250',desc:'Warm angled chevron hardwood parquet flooring.'},
 {id:'plush_carpet',name:'Plush Full Carpet',price:18,min_level:1,previewHex:'#68A18D',desc:'Soft wall-to-wall plush tufted laboratory carpet.'},
 {id:'woven_carpet',name:'Woven Nordic Carpet',price:20,min_level:2,previewHex:'#8D99AE',desc:'Cozy herringbone-weave full-room textile carpet.'},
 {id:'velvet_carpet',name:'Velvet Star Carpet',price:26,min_level:3,previewHex:'#4338CA',desc:'Rich deep-pile velvet carpet with subtle woven sheen.'}
];
export const SHOP_FLOOR_DESIGNS_BY_ID=new Map(SHOP_FLOOR_DESIGNS.map(d=>[d.id,d]));

export const FLOOR_COLOR_CHOICES=[
 ['warm_oak','Warm Oak','#9D683A'],
 ['honey_pine','Honey Pine','#C29158'],
 ['walnut','Walnut','#6C4B33'],
 ['ash_wood','Ash Wood','#C6B69B'],
 ['mint_tile','Mint Tile','#96C0B0'],
 ['cream_marble','Cream Marble','#E2DACB'],
 ['terracotta','Terracotta Tile','#B87454'],
 ['slate','Slate Tile','#7A8B9C'],
 ['sage_stone','Sage Stone','#9BB09E'],
 ['blush','Blush Terrazzo','#D8B8BC'],
 ['sky','Sky Tile','#96B7CE'],
 ['espresso','Espresso','#4C382B'],
 // Pack: Pastel Sorbet
 ['pearl_terrazzo','Pearl','#E7E3DC','pack_pastel'],
 // Pack: Royal Academy
 ['mahogany','Mahogany','#593425','pack_academy'],
 // Pack: Nordic Studio
 ['birch','Birch','#D6CBB8','pack_nordic']
];
export const FLOOR_COLOR_HEX=Object.fromEntries(FLOOR_COLOR_CHOICES.map(([id,,hex])=>[id,hex]));

export const RUG_DESIGN_CHOICES=[
 ['sage_oval','Woven Oval'],
 ['rose_braid','Braided Ring'],
 ['sky_cloud','Cloud Scallop'],
 ['none','No Rug']
];
export const RUG_COLOR_CHOICES=[
 ['sage','Sage','#68A18D'],
 ['peach','Peach','#DC997B'],
 ['sky','Sky','#7DAECA'],
 ['lavender','Lavender','#A693C4'],
 ['butter','Butter','#DFBE6E'],
 ['rose','Rose','#C98492'],
 ['cream','Cream','#DDD2BE'],
 ['teal','Teal','#4E9599'],
 ['coral','Coral','#D97762'],
 ['indigo','Indigo','#5B6E9E'],
 ['olive','Olive','#899964'],
 ['berry','Berry','#9F5870'],
 // Pack: Pastel Sorbet
 ['lilac_mist','Lilac Mist','#C7B7DE','pack_pastel'],
 // Pack: Royal Academy
 ['gold_ochre','Gold Ochre','#C69B42','pack_academy'],
 // Pack: Nordic Studio
 ['mist_grey','Mist Grey','#8B9BA8','pack_nordic']
];
export const RUG_COLOR_HEX=Object.fromEntries(RUG_COLOR_CHOICES.map(([id,,hex])=>[id,hex]));

export const LIMITED_GIFT_ITEM_IDS=[
 'lim_gold_burner','lim_crystal_flask','lim_aurora_easel','lim_brass_scope','lim_laurel_crown'
];
export const LIMITED_GIFT_ITEM_SET=new Set(LIMITED_GIFT_ITEM_IDS);

export const DAILY_GIFT_BOX_POOL={
 limitedChancePct:10,
 basic:[
  {id:'gb_test_tube',kind:'item',itemId:'gift_test_tube',variantId:'gift_test_tube_1',title:'Test Tube Stand',subtitle:'Basic lab glassware collectible for your bench or shelf!'},
  {id:'gb_stationery',kind:'item',itemId:'gift_stationery',variantId:'gift_stationery_1',title:'Lab Stationery Set',subtitle:'Handy reagent bottles, notebook & pen set for your lab!'},
  {id:'gb_beaker',kind:'item',itemId:'f02',variantId:'f02_1',title:'Beaker & Cylinder Set',subtitle:'Clean starter beaker set added to your lab & apparatus cupboard!'},
  {id:'gb_exp_5',kind:'exp',amount:5,title:'+5 Bonus EXP',subtitle:'Extra experience to help you level up faster!'},
  {id:'gb_coins_5',kind:'coins',amount:5,title:'+5 CHEM Coins',subtitle:'Bonus coins to spend in the Lab Shop!'},
  {id:'gb_reagents',kind:'materials',materials:{mat_distilled:2,mat_salt_mix:2},title:'Starter Reagent Pack',subtitle:'2× Distilled Water & 2× Metal Salt Samples!'}
 ],
 limited:[
  {id:'lim_gold_burner',kind:'item',itemId:'lim_gold_burner',variantId:'lim_gold_burner_1',title:'24K Gold & Sapphire Burner',subtitle:'Special Limited Edition (10% Drop) — not sold in Shop!'},
  {id:'lim_crystal_flask',kind:'item',itemId:'lim_crystal_flask',variantId:'lim_crystal_flask_1',title:'Starlight Prism Flask Set',subtitle:'Special Limited Edition (10% Drop) — not sold in Shop!'},
  {id:'lim_aurora_easel',kind:'item',itemId:'lim_aurora_easel',variantId:'lim_aurora_easel_1',title:'Aurora Gold Periodic Easel',subtitle:'Special Limited Edition (10% Drop) — not sold in Shop!'},
  {id:'lim_brass_scope',kind:'item',itemId:'lim_brass_scope',variantId:'lim_brass_scope_1',title:'Imperial Rose-Gold Microscope',subtitle:'Special Limited Edition (10% Drop) — not sold in Shop!'},
  {id:'lim_laurel_crown',kind:'item',itemId:'lim_laurel_crown',variantId:'lim_laurel_crown_1',title:'Royal Alchemist Crown',subtitle:'Special Limited Edition Headwear (10% Drop) — not sold in Shop!'}
 ]
};

export const WALL_STYLE_CHOICES=[
 ['cream_plaster','Cream Plaster','#E5D7BF'],
 ['mint_tile','Mint Tile','#B2DBD0'],
 ['vintage_brick','Vintage Brick','#B87758'],
 ['wainscot_panel','Wainscot','#D4C4AA'],
 ['starry_navy','Starry Navy','#253257'],
 ['sage_mist','Sage Mist','#B7CBB8'],
 ['dusty_rose','Dusty Rose','#DFBCC1'],
 ['powder_blue','Powder Blue','#BBD2E4'],
 ['buttercream','Buttercream','#EFE0AC'],
 ['warm_terracotta','Terracotta','#CFA082'],
 ['slate_studio','Slate Studio','#9EAAB8']
];
export const FLOOR_STYLE_CHOICES=[
 ['warm_oak','Warm Oak','#A87242'],
 ['checkered_tile','Checkered Tile','#97C0B0'],
 ['beige_stone','Beige Stone','#C4B69C'],
 ['terrazzo','Terrazzo','#D9CFC0'],
 ['honey_herringbone','Herringbone','#BD8C54'],
 ['walnut_parquet','Walnut Parquet','#6D4C34'],
 ['cream_marble','Cream Marble','#E4DDD0'],
 ['mint_terrazzo','Mint Terrazzo','#B5D4CA']
];
export const RUG_STYLE_CHOICES=[
 ['sage_oval','Sage Oval','#68A18D'],
 ['peach_woven','Peach Woven','#DC997B'],
 ['sky_cloud','Cloud Rug','#7DAECA'],
 ['lavender_petal','Lavender Petal','#A693C4'],
 ['butter_tuft','Butter Tuft','#DFBE6E'],
 ['rose_braid','Rose Braid','#C98492'],
 ['none','No Rug','#D5C9B6']
];

const LEGACY_WALL_MAP={
 cream_plaster:{design:'cream_plaster',colorId:'cream'},
 mint_tile:{design:'mint_tile',colorId:'mint'},
 vintage_brick:{design:'vintage_brick',colorId:'brick'},
 wainscot_panel:{design:'wainscot_panel',colorId:'cream'},
 starry_navy:{design:'starry_navy',colorId:'navy'},
 sage_mist:{design:'cream_plaster',colorId:'sage'},
 dusty_rose:{design:'cream_plaster',colorId:'rose'},
 powder_blue:{design:'cream_plaster',colorId:'powder_blue'},
 buttercream:{design:'cream_plaster',colorId:'butter'},
 warm_terracotta:{design:'cream_plaster',colorId:'terracotta'},
 slate_studio:{design:'cream_plaster',colorId:'slate'}
};
const LEGACY_FLOOR_MAP={
 warm_oak:{design:'warm_oak',colorId:'warm_oak'},
 checkered_tile:{design:'checkered_tile',colorId:'mint_tile'},
 beige_stone:{design:'beige_stone',colorId:'ash_wood'},
 terrazzo:{design:'terrazzo',colorId:'cream_marble'},
 honey_herringbone:{design:'honey_herringbone',colorId:'honey_pine'},
 walnut_parquet:{design:'honey_herringbone',colorId:'walnut'},
 cream_marble:{design:'beige_stone',colorId:'cream_marble'},
 mint_terrazzo:{design:'terrazzo',colorId:'mint_tile'}
};
const LEGACY_RUG_MAP={
 sage_oval:{design:'sage_oval',colorId:'sage'},
 peach_woven:{design:'sage_oval',colorId:'peach'},
 sky_cloud:{design:'sky_cloud',colorId:'sky'},
 lavender_petal:{design:'sky_cloud',colorId:'lavender'},
 butter_tuft:{design:'rose_braid',colorId:'butter'},
 rose_braid:{design:'rose_braid',colorId:'rose'},
 none:{design:'none',colorId:'cream'}
};

export function resolveWallFinish(shell={}){
 const rawStyle=shell?.wallStyle||'cream_plaster';
 const mapped=LEGACY_WALL_MAP[rawStyle]||LEGACY_WALL_MAP.cream_plaster;
 const design=WALL_DESIGN_CHOICES.some(([id])=>id===rawStyle)?rawStyle:mapped.design;
 const colorId=shell?.wallColor&&WALL_COLOR_HEX[shell.wallColor]?shell.wallColor:mapped.colorId;
 return {design,colorId,hex:WALL_COLOR_HEX[colorId]||'#D4C4AA'};
}
export function resolveFloorFinish(shell={}){
 const rawStyle=shell?.floorStyle||'warm_oak';
 const mapped=LEGACY_FLOOR_MAP[rawStyle]||LEGACY_FLOOR_MAP.warm_oak;
 const design=FLOOR_DESIGN_CHOICES.some(([id])=>id===rawStyle)?rawStyle:mapped.design;
 const colorId=shell?.floorColor&&FLOOR_COLOR_HEX[shell.floorColor]?shell.floorColor:mapped.colorId;
 return {design,colorId,hex:FLOOR_COLOR_HEX[colorId]||'#9D683A'};
}
export function resolveRugFinish(shell={}){
 const rawStyle=shell?.rugStyle||'sage_oval';
 if(rawStyle==='none')return {design:'none',colorId:shell?.rugColor&&RUG_COLOR_HEX[shell.rugColor]?shell.rugColor:'sage',hex:RUG_COLOR_HEX[shell?.rugColor]||'#68A18D'};
 const mapped=LEGACY_RUG_MAP[rawStyle]||LEGACY_RUG_MAP.sage_oval;
 const design=RUG_DESIGN_CHOICES.some(([id])=>id===rawStyle)?rawStyle:mapped.design;
 const colorId=shell?.rugColor&&RUG_COLOR_HEX[shell.rugColor]?shell.rugColor:mapped.colorId;
 return {design,colorId,hex:RUG_COLOR_HEX[colorId]||'#68A18D'};
}

export const FUTURE_APPARATUS_IDS=['scope','f10'];
export const FUTURE_APPARATUS_NOTES={
 scope:'Prepared for upcoming Crystal & Microscopy experiments',
 f10:'Prepared for upcoming Rate of Reaction experiments'
};
export const BENCH_ITEM_IDS=[
 'bench','bench_extra','bench_compact_island','bench_modern_glass','bench_pro_executive',
 'bench_oak_double','bench_steel_island','bench_quantum_holo','bench_royal_marble'
];
const BENCH_ITEM_SET=new Set(BENCH_ITEM_IDS);
export const isBenchItem=itemId=>typeof itemId==='string'&&(itemId==='bench'||itemId.startsWith('bench_'));
export const getBenchSlotCount=item=>{
 if(!item||!isBenchItem(item.item_id))return 0;
 return Math.max(Number(item.w||1),Number(item.d||1))>=2?2:1;
};

export const SHOP_APPARATUS_IDS=[...APPARATUS_IDS,...FUTURE_APPARATUS_IDS];
export const SHOP_BENCH_TAP_IDS=[
 'bench_extra','bench_compact_island','bench_modern_glass','bench_pro_executive',
 'bench_oak_double','bench_steel_island','bench_quantum_holo','bench_royal_marble',
 'bench_walnut_studio','bench_nordic_birch','bench_sage_botanical','bench_cobalt_tech',
 'bench_terracotta_prep','bench_ivory_ceramic','bench_bamboo_zen','bench_rosewood_mini','bench_diamond_atelier',
 'stool_swivel_modern','stool_hex_lounge','stool_macaron_mint','stool_ergo_tall','stool_velvet_bar',
 'stool_walnut_round','stool_pastel_peach','stool_cloud_boucle','stool_cobalt_draft',
 'stool_forest_saddle','stool_brass_atelier','stool_lavender_puff','stool_terracotta_kiln','stool_emerald_crown',
 'tap_brass','tap_sensor','tap_copper','tap_crystal','tap_copper_single','tap_matte_black','tap_marble_twin','tap_astral_fountain','sink',
 'tap_porcelain_farm','tap_emerald_basin','tap_slate_waterfall','tap_rose_gold_spout','tap_obsidian_dual','tap_sapphire_cascade'
];

export const WALL_DECOR_ITEM_IDS=[
 'led_screen','neon_molecule_art',
 'wall_blackboard','wall_whiteboard','wall_clock_classic','wall_clock_modern',
 'wall_clock_digital','wall_timetable','wall_sconce_lamp','wall_neon_light',
 'wall_banner','wall_poster_safety',
 'wall_poster_periodic','wall_art_molecular','wall_frame_honor','wall_poster_flame',
 'wall_safety_wood_sign','wall_organic_chart','wall_orbital_relief','wall_nebula_periodic',
 'wall_gear_clock','wall_nordic_clock','wall_neon_flask_sconce','wall_brass_twin_sconce',
 'wall_cork_planner','wall_honor_pennant','wall_hex_cubbies','wall_chemist_portrait',
 'wall_testtube_vases','wall_smart_4k_display','wall_gold_periodic','wall_holo_galaxy_mural',
 'wall_botanical_triptych','wall_arch_brass_mirror','wall_round_oak_mirror','wall_sunburst_clock',
 'wall_pastel_pendulum','wall_floating_oak_ledge','wall_brass_display_ledge','wall_macrame_tapestry',
 'wall_emerald_tapestry','wall_pearl_sconce','wall_lantern_sconce','wall_neon_crystal_sign',
 'wall_neon_coffee_sign','wall_floral_wreath','wall_gold_leaf_frame','wall_ocean_canvas',
 'wall_sunset_canvas','wall_gallery_grid_4','wall_pegboard_pastel','wall_cork_moodboard',
 'wall_herb_drying_rack','wall_stained_window_art','wall_book_nook_shelf','wall_ribbon_award_board',
 'wall_diamond_lattice_art','wall_sapphire_chrono_clock','wall_gold_gem_display_frame'
];
export const DECOR_ITEM_IDS=[
 'bench_compact_island','bench_modern_glass','bench_pro_executive',
 'bench_oak_double','bench_steel_island','bench_quantum_holo','bench_royal_marble',
 'stool_swivel_modern','stool_hex_lounge','stool_macaron_mint','stool_ergo_tall','stool_velvet_bar',
 'furniture_floor_lamp','furniture_computer_desk','furniture_desktop_set','furniture_display_stage',
 'furn_steel_trolley','furn_corner_vitrine','furn_reading_table','furn_storage_locker',
 'furn_beanbag_lounge','furn_cloud_lamp','furn_banker_lamp','furn_orrery_lamp',
 'furn_terrarium_jar','furn_sakura_bonsai','furn_monstera_pot','furn_fiddle_fig',
 'furn_mushroom_nightlight','furn_notebook_shelf','furn_vinyl_console',
 'furn_coral_aquarium','furn_maglev_globe','furn_crystal_stage',
 'side_table','coffee_table','wall_bookcase','corner_console',
 'led_screen','digital_balance','magnetic_stirrer','smart_spectrometer',
 'inst_bino_microscope','inst_water_bath','inst_mini_centrifuge','inst_ph_meter',
 'inst_spiral_condenser','inst_diamond_flasks','inst_brass_balance',
 'inst_raman_laser','inst_gold_alchemist_tower','inst_cryo_plasma_core',
 'glass_crystal_set','glass_gold_burette','neon_molecule_art','display_cabinet',
 ...WALL_DECOR_ITEM_IDS,
 'lamp_pendant_stand','lamp_desk_brass','lamp_crystal_orb',
 'decor_neon_dna','decor_plush_chair',
 'decor_goldfish_tank','plant_monstera','plant_bonsai','plant_cactus_trio','plant_hanging_fern'
];

export const POWERABLE_ITEM_IDS=[
 'furniture_floor_lamp','furniture_desktop_set','furniture_display_stage',
 'decor_arch_lamp','decor_neon_dna','led_screen','digital_balance',
 'magnetic_stirrer','smart_spectrometer','neon_molecule_art','wall_clock_digital',
 'wall_sconce_lamp','wall_neon_light','lamp_pendant_stand','lamp_desk_brass','lamp_crystal_orb',
 'bench_quantum_holo','tap_astral_fountain','furn_cloud_lamp','furn_banker_lamp','furn_orrery_lamp',
 'furn_mushroom_nightlight','furn_coral_aquarium','furn_maglev_globe','furn_crystal_stage',
 'wall_neon_flask_sconce','wall_brass_twin_sconce','wall_smart_4k_display','wall_holo_galaxy_mural',
 'inst_raman_laser','inst_cryo_plasma_core',
 'bench_cyber_holo_desk','furn_soda_vending_machine','furn_arcade_basketball','furn_claw_machine',
 'furn_vinyl_turntable','furn_cinema_projector','furn_espresso_station','furn_mini_fridge_retro',
 'furn_hk_red_a_lamp','furn_dna_helix_lamp','furn_flask_aquarium','furn_ruby_chandelier_lamp',
 'wall_neon_chem_sign','wall_molecular_chandelier',
 'bench_nebula_crystal_lab','bench_alchemist_runic','bench_starlight_supernova',
 'stool_ufo_hover','tap_cryo_pod_wash','tap_stardust_galaxy_fountain',
 'furn_rocket_launch_pad','furn_ufo_abduction_lamp','furn_holo_orrery_table',
 'furn_dj_turntable_booth','furn_retro_pinball','furn_popcorn_cart',
 'furn_alchemy_cauldron','furn_robot_helper_bot','furn_satellite_dish_mini',
 'furn_alien_terrarium_pod','furn_cryo_specimen_tube','furn_ramen_stall_cart',
 'furn_crystal_ball_stand','furn_floating_spellbooks','furn_dragon_egg_nest',
 'furn_camping_tent_cozy','furn_galaxy_portal_arch','furn_celestial_armillary',
 'wall_space_porthole','wall_constellation_map','wall_neon_ufo_sign',
 'wall_cyber_hud_screen','wall_neon_ramen_sign','wall_neon_music_note',
 'wall_supernova_gem_mirror','wall_stardust_portal_window'
];

export const STYLE_PACKAGE_SWITCH_PRICE=5;

export const ROOM_SIZE_TIERS=[
 {id:'standard',name:'Standard Lab (10×10)',base:10,min_level:1,price:0,desc:'Cozy 10×10m school chemistry lab.'},
 {id:'expanded',name:'Expanded Studio (12×12)',base:12,min_level:3,price:35,desc:'+44% floor space for extra benches and display zones.'},
 {id:'grand',name:'Grand Academy (14×14)',base:14,min_level:7,price:80,desc:'+96% floor space for multi-bench research setups.'}
];
export const ROOM_SIZE_BY_ID=new Map(ROOM_SIZE_TIERS.map(t=>[t.id,t]));

export const ROOM_SHAPE_OPTIONS=[
 {id:'square',name:'Classic Square',dw:0,dd:0,min_level:1,price:0,desc:'Balanced square studio proportions.'},
 {id:'wide',name:'Wide Panorama',dw:2,dd:-1,min_level:1,price:20,desc:'Panoramic extra-wide wall span for long bench rows.'},
 {id:'conservatory',name:'Deep Conservatory',dw:-1,dd:2,min_level:1,price:20,desc:'Extended sunlit window wall & deep laboratory gallery.'},
 {id:'bay',name:'Chamfered Bay Gallery',dw:0,dd:0,min_level:2,price:30,desc:'Sculpted chamfered bay corners with warm timber pilasters & display alcoves.'}
];
export const ROOM_SHAPE_BY_ID=new Map(ROOM_SHAPE_OPTIONS.map(s=>[s.id,s]));

export function getRoomDimensions(shellStyle={}){
 const sizeId=ROOM_SIZE_BY_ID.has(shellStyle?.roomSize)?shellStyle.roomSize:'standard';
 const shapeId=ROOM_SHAPE_BY_ID.has(shellStyle?.roomShape)?shellStyle.roomShape:'square';
 const base=ROOM_SIZE_BY_ID.get(sizeId).base;
 const shape=ROOM_SHAPE_BY_ID.get(shapeId);
 const gridW=Math.max(8,Math.min(18,base+shape.dw));
 const gridD=Math.max(8,Math.min(18,base+shape.dd));
 return {gridW,gridD,sizeId,shapeId};
}
