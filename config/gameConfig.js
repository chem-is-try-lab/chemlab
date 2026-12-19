import {fileURLToPath} from 'node:url';
export * from './gameRules.js';
export const QUESTION_DB_PATH=process.env.QUESTION_DB_PATH || fileURLToPath(new URL('../data/questions_sample.json',import.meta.url));
export const examDate='2027-04-20'; // Demo date; update before term starts
export const zone='Asia/Hong_Kong';
export const streak=[[1,2],[2,2],[2,3],[3,3],[3,4],[4,4],[6,6,'hint']];
export const lighting={ // sky, ground, hemi, key, key intensity, local, exposure
 morning:['#D8ECFF','#E4C7A3',0.64,'#FFF0D6',2.15,'#FFD79E',0.98],
 dusk:['#D8ECFF','#E4C7A3',0.64,'#FFF0D6',2.15,'#FFD79E',0.98],
 night:['#D8ECFF','#E4C7A3',0.64,'#FFF0D6',2.15,'#FFD79E',0.98]
};
export const caps={simulation:[3,600,2,3],visit:[3,0,8,14]}; // count, cooldown sec, CHEM coins, EXP
export const reward=n=>[Math.max(1,5-n),Math.max(2,6-n)]; // legacy main question reward
export const bonus=(hit,total)=>hit*5>=total*4?2:hit*2>=total?1:0;
