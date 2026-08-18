export type Job = { title:string; company:string; description:string; skills:string[] };
export type Keyword = { term:string; weight:number; category:string; matched:boolean };
export type Analysis = {
  score:number; matched:number; total:number; missing:string[]; keywords:Keyword[];
  sections:{name:string; found:boolean; quality:number}[]; strengths:string[]; improvements:string[];
  profile:string; atsFlags:string[];
};
export type Resume = { fileName:string; text:string; fileType:string; size:number };
