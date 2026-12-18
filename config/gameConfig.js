import {fileURLToPath} from 'node:url';
export const QUESTION_DB_PATH=process.env.QUESTION_DB_PATH || fileURLToPath(new URL('../data/questions_sample.json',import.meta.url));
export const examDate='2027-04-20'; // 示範日期，開班前按正式時間表更新
export const zone='Asia/Hong_Kong';
export const levels=[0,40,100,180,280,410,570,760,990,1260];
export const streak=[[1,2],[2,2],[2,3],[3,3],[3,4],[4,4],[6,6,'hint']];
export const lighting={ // sky, ground, hemi, key, key強度, local, exposure
 morning:['#d8ecff','#eed6ba',0.72,'#fff0d6',2.08,'#4de8ca',1.0],
 dusk:['#c4b3de','#e0ae8a',0.65,'#ffb06c',1.85,'#72f0df',0.96],
 night:['#42568f','#2f2742',0.50,'#ffd894',1.0,'#ffa954',0.94]
};
export const caps={simulation:[3,600,2,3],visit:[3,0,0,3]}; // 次數、冷卻秒、幣、EXP
export const reward=n=>[Math.max(1,5-n),Math.max(2,6-n)]; // n 由後端正題次數得出，從 1 起
export const bonus=(hit,total)=>hit*5>=total*4?2:hit*2>=total?1:0;
