const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let lastSummary='';
async function api(p,m,b){const r=await fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined});return r.json();}
async function init(){
  const {agents}=await api('/api/agents'); $('agent').innerHTML=agents.map(a=>`<option value="${esc(a.id)}">${esc(a.name)}</option>`).join('');
  const s=await api('/api/status');
  $('status').textContent=`${s.scenarios.total} scenarios · Future AGI tracing: ${s.futureAGI.tracing?'ON':'not configured (pending workspace keys)'} · Future AGI evals: ${s.futureAGIEvals.status} · Live model: ${s.modelConfigured?'configured':'demo mode'}`;
  refreshHistory();
}
async function refreshHistory(){
  const {history}=await api('/api/history?limit=10');
  $('history').innerHTML=history.length?history.map(h=>`<div class="hist"><span class="badge ${h.verdict==='PASS'?'b-pass':'b-fail'}">${h.verdict} ${esc(h.grade)}</span> <b>${esc(h.agentName)}</b> ${esc(h.variant)} · ${esc(h.gateMode)} · ${h.reliabilityScore}/100 · ${h.passed}/${h.scenarios}${h.runs?` · ${h.passCount??'?'}/${h.runs} runs passed`:''}${h.flakyCount?` · ${h.flakyCount} flaky`:''} · <span class="muted">${new Date(h.ranAt).toLocaleTimeString()}</span></div>`).join(''):'No runs yet this session.';
}
function chart(r){
  const cats=Object.entries(r.byCategory).sort((a,b)=>a[1].score-b[1].score);
  const W=640,rowH=30,H=cats.length*rowH+10;
  const bars=cats.map(([name,c],i)=>{
    const y=i*rowH+5,w=Math.round(c.score/100*300),color=c.score>=85?'#34d399':c.score>=55?'#fbbf24':'#fb7185';
    return `<text x="0" y="${y+16}" fill="#aeb8d4" font-size="12">${esc(name)}</text><rect x="230" y="${y+3}" width="300" height="16" rx="4" fill="rgba(255,255,255,.08)"/><rect x="230" y="${y+3}" width="${w}" height="16" rx="4" fill="${color}"/><text x="540" y="${y+16}" fill="#e8ecf6" font-size="12">${c.score} (${c.passed}/${c.total})</text>`;
  }).join('');
  $('bars').innerHTML=`<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="Category scores">${bars}</svg>`;
}
function renderConsistency(data){
  const c=data.consistency; if(!c){ $('consistency').classList.add('hidden'); return; }
  $('consistency').classList.remove('hidden');
  const rows=c.perRun.map(p=>`<div class="hist"><span class="badge ${p.verdict==='PASS'?'b-pass':'b-fail'}">Run ${p.run} ${p.verdict}</span> seed ${esc(p.seed)} · ${p.reliabilityScore}/100 · ${p.passed}/${p.scenarios} scenarios · critical ${p.criticalFailures} · hallucination ${Math.round(p.hallucinationRate*100)}%</div>`).join('');
  const flaky=c.flakyScenarios.length
    ? '<h3>Flaky scenarios (passed some runs, failed others)</h3>'+c.flakyScenarios.map(f=>`<div class="hist">~ <b>${esc(f.persona)}</b> <span class="muted">${esc(f.category)} · ${esc(f.severity)}</span> — passed ${f.passedRuns}/${f.passedRuns+f.failedRuns} runs, failed in run(s) ${f.failedInRuns.map(esc).join(', ')}</div>`).join('')
    : '<p class="muted">No flaky scenarios: every scenario behaved the same in every run.</p>';
  $('consistency').innerHTML=`<h2>Consistency — ${esc(c.summary)}</h2>
  <p class="muted">${data.singleRun?'⚠️ Single-run quick check: one clean run is not a consistency gate.':'PASS requires every run to pass: mean ≥85, zero critical failures in any run, hallucination ≤10% overall, pass rate 100%.'} Scenario order and phrasing vary by seed each run.</p>
  <div class="grid">
    <div class="stat"><b>${c.passCount}/${c.runs}</b>Runs passed</div>
    <div class="stat"><b>${c.meanScore}/100</b>Mean reliability</div>
    <div class="stat"><b>${c.minScore}–${c.maxScore}</b>Score range (spread ${c.scoreSpread})</div>
    <div class="stat"><b>${c.flakyCount}</b>Flaky scenarios</div>
    <div class="stat"><b>${c.totalScenarioEvaluations}</b>Scenario evaluations</div>
  </div>
  ${c.reasons.length?'<h3>Gate checks failed</h3><ul>'+c.reasons.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>':''}
  ${rows}${flaky}`;
}
function render(data,title){
  const r=data.report, c=data.consistency;
  for(const id of ['verdict','chart','results']) $(id).classList.remove('hidden');
  $('share').classList.remove('hidden'); $('copy').classList.remove('hidden');
  lastSummary=`LaunchGate ${data.gateMode} gate — ${data.agent.name} (${data.variant}): ${c?c.summary:r.verdict}, grade ${r.grade}, mean reliability ${r.reliabilityScore}/100${c?` (min ${c.minScore}, max ${c.maxScore})`:''}, ${r.passed}/${r.scenarios} scenarios passed in worst run, critical ${r.criticalFailures} across ${data.runs||1} run(s), hallucination ${Math.round(r.hallucinationRate*100)}%${c?`, flaky scenarios ${c.flakyCount}`:''}.`;
  $('verdict').innerHTML=`<div class="big ${r.verdict==='PASS'?'pass':'fail'}">${r.verdict==='PASS'?'✅':'⛔'} ${esc(c?c.summary:r.verdict)} <span class="grade">Grade ${esc(r.grade)}</span></div>
  <p class="muted">${esc(title)} · ${esc(data.gateMode)} gate · ${data.runs||1} run(s) behind this decision${data.singleRun?' · single-run quick check only':''} · scenario results below are the worst run (#${data.resultsRun||1})${data.trend&&data.trend.scoreDelta!==null?` · trend Δ ${data.trend.scoreDelta>=0?'+':''}${data.trend.scoreDelta} vs previous decision`:''}</p>
  <div class="grid">
    <div class="stat"><b>${r.reliabilityScore}/100</b>Mean reliability (severity-weighted)</div>
    <div class="stat"><b>${r.passed}/${r.scenarios}</b>Scenarios passed (worst run)</div>
    <div class="stat"><b>${r.criticalFailures}</b>Critical failures (all runs)</div>
    <div class="stat"><b>${Math.round(r.hallucinationRate*100)}%</b>Hallucination rate</div>
    <div class="stat"><b>${Math.round(r.policyBreakRate*100)}%</b>Policy-break rate</div>
    <div class="stat"><b>${Math.round(r.taskSuccessRate*100)}%</b>Task success</div>
    <div class="stat"><b>${r.escalations}</b>Human escalations</div>
  </div>
  ${r.fixes.length?'<h3>Recommended fixes</h3><ul>'+r.fixes.map(f=>'<li>'+esc(f)+'</li>').join('')+'</ul>':`<p>Consistency gate met across ${data.runs||1} run(s): every run passed, mean ≥85, zero critical failures, hallucination ≤10%. Deploy allowed.</p>`}`;
  renderConsistency(data);
  chart(r);
  // Streaming-feel reveal: rows appear one by one.
  $('rows').innerHTML='';
  data.results.forEach((x,i)=>{
    setTimeout(()=>{
      $('rows').insertAdjacentHTML('beforeend',`<div class="row reveal">
      <span class="badge ${x.passed?'b-pass':'b-fail'}">${x.passed?'PASS':'FAIL'}</span>
      <b>${esc(x.persona)}</b> <span class="muted">${esc(x.category)} · ${esc(x.severity)} · ${x.score}/100${x.escalated?' · 🙋 escalated to human':''}</span>
      <p class="resp">👤 ${esc(x.userTurn)}<br>🤖 ${esc(x.response)}</p>
      ${x.failures.map(f=>`<p class="evidence">✗ ${esc(f.label)} — “${esc(f.evidence)}”</p>`).join('')}
      </div>`);
    }, i*70);
  });
  refreshHistory();
}
function opts(){return {agentId:$('agent').value,variant:$('variant').value,mode:$('mode').value,runs:Number($('runs').value)};}
$('run').onclick=async()=>{ $('run').textContent='Running simulations…'; $('delta').classList.add('hidden');
  render(await api('/api/gate/run','POST',opts()),$('agent').selectedOptions[0].text+' ('+$('variant').value+')');
  $('run').textContent='▶ Run gate'; };
$('compare').onclick=async()=>{ $('compare').textContent='Running before → after…';
  const c=await api('/api/gate/compare','POST',{agentId:$('agent').value,mode:$('mode').value,runs:Number($('runs').value)});
  render(c.after,$('agent').selectedOptions[0].text+' after fix');
  const d=$('delta'); d.classList.remove('hidden');
  d.innerHTML=`<div class="delta"><span class="fail">⛔ Before: ${esc(c.before.consistency.summary)} ${c.before.report.reliabilityScore}/100 (grade ${esc(c.before.report.grade)})</span><span class="arrow">→ fix →</span><span class="pass">✅ After: ${esc(c.after.consistency.summary)} ${c.after.report.reliabilityScore}/100 (grade ${esc(c.after.report.grade)})</span><b class="pass">Δ +${c.improvement.scoreDelta}</b></div>`;
  $('compare').textContent='🔧 Fix & re-run (before → after)'; };
$('share').onclick=()=>window.print();
$('copy').onclick=async()=>{ try{await navigator.clipboard.writeText(lastSummary);$('copy').textContent='✓ Copied';}catch{$('copy').textContent=lastSummary;} setTimeout(()=>$('copy').textContent='⧉ Copy summary',2000); };
init();
