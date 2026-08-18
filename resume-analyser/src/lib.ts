import winkNLP from 'wink-nlp';
import model from 'wink-eng-lite-web-model';
import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.mjs?url';
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
import mammoth from 'mammoth';
import { Analysis, Job, Keyword } from './types';

const nlp = winkNLP(model);
const STOP = new Set('the a an and or to of in for with on at from by as is are was were be this that it your you our their they we i i am have has had will can should using use used into over under than through about across based role work working team strong good excellent responsible responsibilities'.split(' '));
const SKILL_BANK: Record<string,string[]> = {
  frontend:['react','typescript','javascript','html','css','tailwind','next.js','redux','vite','accessibility'],
  backend:['node.js','node','express','python','java','rest api','graphql','postgresql','mongodb','sql'],
  cloud:['aws','azure','gcp','docker','kubernetes','ci/cd','github actions'],
  data:['sql','pandas','numpy','machine learning','data analysis','statistics','tableau','power bi'],
  general:['git','testing','jest','playwright','agile','scrum','api','oauth','supabase','figma','communication','leadership']
};

export function normalize(s:string){return s.toLowerCase().replace(/[^a-z0-9+#.\-/ ]/g,' ').replace(/\s+/g,' ').trim();}
function stem(s:string){ const doc=nlp.readDoc(s); return doc.tokens().out(nlp.its.stem).join(' '); }
export async function parseFile(file:File):Promise<string>{
  if(file.type==='text/plain' || file.name.endsWith('.txt')) return file.text();
  if(file.type==='application/pdf' || file.name.endsWith('.pdf')){
    const buf=await file.arrayBuffer();
    const pdf=await pdfjsLib.getDocument({data:buf}).promise;
    const pages:string[]=[];
    for(let i=1;i<=pdf.numPages;i++){ const page=await pdf.getPage(i); const content=await page.getTextContent(); pages.push(content.items.map((x:any)=>x.str).join(' ')); }
    return pages.join('\n');
  }
  if(file.name.endsWith('.docx')){ const result=await mammoth.extractRawText({arrayBuffer:await file.arrayBuffer()}); return result.value; }
  throw new Error('Please upload a PDF, DOCX or TXT file.');
}

export function extractKeywords(text:string, job:Job):Keyword[]{
  const normalized=normalize(text), stemmed=stem(normalized);
  const requested = job.skills.length ? job.skills : Object.values(SKILL_BANK).flat();
  const unique=[...new Set(requested.map(normalize).filter(Boolean))];
  const foundTerms = unique.filter(t=>normalized.includes(t) || stemmed.includes(stem(t)));
  const tokens=normalized.split(' ').filter(Boolean);
  const freq=new Map<string,number>(); tokens.forEach(t=>{if(t.length>2&&!STOP.has(t))freq.set(t,(freq.get(t)||0)+1)});
  const top=[...freq.entries()].sort((a,b)=>b[1]-a[1]).map(([t])=>t).filter(t=>!unique.includes(t)).slice(0,25);
  return [...unique.map(t=>({term:t,weight:job.skills.includes(t)?3:2,category:categorize(t),matched:foundTerms.includes(t)})),...top.map(t=>({term:t,weight:1,category:'resume',matched:true}))].slice(0,20);
}
function categorize(t:string){for(const [cat,list] of Object.entries(SKILL_BANK))if(list.some(x=>normalize(x)===t))return cat;return 'job';}

export function analyse(text:string, job:Job):Analysis{
  const normalized=normalize(text), stemmed=stem(normalized);
  const required=[...new Set(job.skills.map(normalize).filter(Boolean))];
  const keywords=extractKeywords(text,job).filter(k=>required.length?required.includes(k.term):true);
  const weights=required.map(t=>({t,w:job.skills.some(s=>normalize(s)===t)?3:1}));
  const matched=weights.filter(x=>normalized.includes(x.t)||stemmed.includes(stem(x.t)));
  const totalWeight=weights.reduce((a,x)=>a+x.w,0)||1;
  const score=Math.min(100,Math.round(matched.reduce((a,x)=>a+x.w,0)/totalWeight*100));
  const sections=['experience','education','skills','projects','summary','contact'].map(name=>({name,found:new RegExp(`\\b${name}\\b`,'i').test(text),quality:Math.min(100, Math.round((text.match(new RegExp(name,'gi'))||[]).length*35))}));
  const missing=weights.filter(x=>!matched.includes(x)).map(x=>x.t);
  const flags=[];
  if(!/email|@/.test(normalized))flags.push('Email address not detected');
  if(!/phone|\+?\d[\d ()-]{7,}/.test(text))flags.push('Phone number may be missing');
  if(text.length<700)flags.push('Resume content is short for ATS parsing');
  return {score,matched:matched.length,total:weights.length,missing,keywords,sections,
    strengths:[matched.length?`Matches ${matched.length} of ${weights.length} weighted job skills.`:'The resume has usable text for analysis.',sections.filter(s=>s.found).length>=4?'Core ATS sections detected.':'Some standard sections are present.'],
    improvements:[...missing.slice(0,4).map(x=>`Add evidence for “${x}” if it is genuinely part of your experience.`),...(flags.length?flags:[])].slice(0,5),
    profile:text.slice(0,240).replace(/\s+/g,' ').trim(),atsFlags:flags};
}

export const DEMO_JOB:Job={title:'Frontend Software Engineer',company:'TechNova',description:'Build polished web applications with React and TypeScript. Collaborate with backend engineers, ship APIs, write tests, and deploy cloud-native applications.',skills:['React','TypeScript','JavaScript','HTML','CSS','REST API','Git','Testing','Node.js','SQL','AWS','Docker']};
