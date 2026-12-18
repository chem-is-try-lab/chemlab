import {fileURLToPath} from 'node:url';
export const QUESTION_DB_PATH=process.env.QUESTION_DB_PATH || fileURLToPath(new URL('../data/questions_sample.json',import.meta.url));
export const examDate='2027-04-20'; // 示範日期，開班前按正式時間表更新
export const zone='Asia/Hong_Kong';
export const levels=[0,40,100,180,280,410,570,760,990,1260];
export const streak=[[1,2],[2,2],[2,3],[3,3],[3,4],[4,4],[6,6,'hint']];
export const lighting={ // sky, ground, hemi, key, key強度, local, exposure
 morning:['#d8ecff','#f0d7b8',1.05,'#fff1d6',2.4,'#73ffe2',1.08],
 dusk:['#d7c8ea','#e7bda2',0.96,'#ffb87c',2.05,'#8efaf1',1.02],
 night:['#5f74b8','#473c56',0.66,'#ffe2a6',1.2,'#ffbf73',0.96]
};
export const caps={simulation:[3,600,2,3],visit:[3,0,0,3]}; // 次數、冷卻秒、幣、EXP
export const reward=n=>[Math.max(1,5-n),Math.max(2,6-n)]; // n 由後端正題次數得出，從 1 起
export const bonus=(hit,total)=>hit*5>=total*4?2:hit*2>=total?1:0;
