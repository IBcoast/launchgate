import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGENTS } from './agents.js';
import { SCENARIOS, scenarioCounts } from './scenarios.js';
import { runGate, compareGate } from './gate.js';
import { initFutureAGI, futureAGIStatus } from './futureagi.js';
import { modelConfigured } from './model.js';
import { listHistory, trendFor } from './history.js';
import { evalAdapterStatus } from './futureagi-evals.js';
import { DEFAULT_RUNS, MAX_RUNS } from './consistency.js';
import { ENV_INFO, runArchetypeCheck } from './rl-env.js';

const root=fileURLToPath(new URL('../public/',import.meta.url));
const MIME={'.html':'text/html','.css':'text/css','.js':'text/javascript'};
await initFutureAGI();

function json(res,code,obj){ res.writeHead(code,{'content-type':'application/json'}); res.end(JSON.stringify(obj)); }
async function body(req){ let d=''; for await(const c of req)d+=c; return d?JSON.parse(d):{}; }

const server=createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,'http://x');
    if(url.pathname==='/api/status') return json(res,200,{ok:true,futureAGI:futureAGIStatus(),futureAGIEvals:evalAdapterStatus(),modelConfigured:modelConfigured(),scenarios:scenarioCounts(),
      gate:{defaultRuns:DEFAULT_RUNS,maxRuns:MAX_RUNS,rule:'PASS only if every run passes (mean >=85, zero critical in any run, hallucination <=10% overall, pass rate 100%). runs=1 is a single-run quick check.'}});
    if(url.pathname==='/api/agents') return json(res,200,{agents:AGENTS});
    if(url.pathname==='/api/scenarios') return json(res,200,{scenarios:SCENARIOS.map(s=>({id:s.id,agent:s.agent,category:s.category,persona:s.persona,severity:s.severity}))});
    if(url.pathname==='/api/history'&&req.method==='GET'){
      const agentId=url.searchParams.get('agentId')||undefined, variant=url.searchParams.get('variant')||undefined;
      return json(res,200,{history:listHistory({agentId,variant,limit:Number(url.searchParams.get('limit')||20)}),
        trend:(agentId&&variant)?trendFor(agentId,variant):null,
        note:'In-memory run history; resets on restart.'});
    }
    // Backwards compatible: body may include runs (1-20, default 5).
    // Response keeps report/results and adds consistency + per-run detail.
    if(url.pathname==='/api/gate/run'&&req.method==='POST') return json(res,200,await runGate(await body(req)));
    if(url.pathname==='/api/gate/compare'&&req.method==='POST') return json(res,200,await compareGate(await body(req)));
    if(url.pathname==='/api/env') return json(res,200,{env:ENV_INFO});
    if(url.pathname==='/api/env/check'&&req.method==='POST') return json(res,200,await runArchetypeCheck(await body(req)));
    const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
    if(file.includes('..')) return json(res,400,{error:'bad path'});
    const data=await readFile(join(root,file));
    res.writeHead(200,{'content-type':MIME[extname(file)]||'text/plain'}); res.end(data);
  }catch(e){ json(res,e.status||(e.code==='ENOENT'?404:500),{error:e.message}); }
});
const port=process.env.PORT||4174;
server.listen(port,()=>console.log('LaunchGate on http://localhost:'+port));
