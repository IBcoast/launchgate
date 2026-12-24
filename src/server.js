import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGENTS } from './agents.js';
import { SCENARIOS } from './scenarios.js';
import { runGate, compareGate } from './gate.js';
import { initFutureAGI, futureAGIStatus } from './futureagi.js';
import { modelConfigured } from './model.js';

const root=fileURLToPath(new URL('../public/',import.meta.url));
const MIME={'.html':'text/html','.css':'text/css','.js':'text/javascript'};
await initFutureAGI();

function json(res,code,obj){ res.writeHead(code,{'content-type':'application/json'}); res.end(JSON.stringify(obj)); }
async function body(req){ let d=''; for await(const c of req)d+=c; return d?JSON.parse(d):{}; }

const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://x');
    if(url.pathname==='/api/status') return json(res,200,{ok:true,futureAGI:futureAGIStatus(),modelConfigured:modelConfigured()});
    if(url.pathname==='/api/agents') return json(res,200,{agents:AGENTS});
    if(url.pathname==='/api/scenarios') return json(res,200,{scenarios:SCENARIOS.map(s=>({id:s.id,agent:s.agent,category:s.category,persona:s.persona,severity:s.severity}))});
    if(url.pathname==='/api/gate/run'&&req.method==='POST') return json(res,200,await runGate(await body(req)));
    if(url.pathname==='/api/gate/compare'&&req.method==='POST') return json(res,200,await compareGate(await body(req)));
    const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(file.includes('..')) return json(res,400,{error:'bad path'});
    const data=await readFile(join(root,file));
    res.writeHead(200,{'content-type':MIME[extname(file)]||'text/plain'}); res.end(data);
  }catch(e){ json(res,e.code==='ENOENT'?404:500,{error:e.message}); }
});
const port=process.env.PORT||4174;
server.listen(port,()=>console.log('LaunchGate on http://localhost:'+port));
