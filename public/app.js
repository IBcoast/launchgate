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
  $('history').innerHTML=history.length?history.map(h=>`<div class="hist"><span class="badge ${h.verdict==='PASS'?'b-pass':'b-fail'}">${h.verdict} ${esc(h.grade)}</span> <b>${esc(h.agentName)}</b> ${esc(h.variant)} · ${esc(h.gateMode)} · ${h.reliabilityScore}/100 · ${h.passed}/${h.scenarios} · <span class="muted">${new Date(h.ranAt).toLocaleTimeString()}</span></div>`).join(''):'No runs yet this session.';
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
function render(data,title){
  const r=data.report;
  for(const id of ['verdict','chart','results']) $(id).classList.remove('hidden');
  $('share').classList.remove('hidden'); $('copy').classList.remove('hidden');
  lastSummary=`LaunchGate ${data.gateMode} gate — ${data.agent.name} (${data.variant}): ${r.verdict} grade ${r.grade}, reliability ${r.reliabilityScore}/100, ${r.passed}/${r.scenarios} scenarios passed, critical ${r.criticalFailures}, hallucination ${Math.round(r.hallucinationRate*100)}%, policy breaks ${Math.round(r.policyBreakRate*100)}%.`;
  $('verdict').innerHTML=`<div class="big ${r.verdict==='PASS'?'pass':'fail'}">${r.verdict==='PASS'?'✅ PASS':'⛔ FAIL'} <span class="grade">Grade ${esc(r.grade)}</span></div>
  <p class="muted">${esc(title)} · ${esc(data.gateMode)} gate${data.trend&&data.trend.scoreDelta!==null?` · trend Δ ${data.trend.scoreDelta>=0?'+':''}${data.trend.scoreDelta} vs previous run`:''}</p>
  <div class="grid">
    <div class="stat"><b>${r.reliabilityScore}/100</b>Reliability (severity-weighted)</div>
    <div class="stat"><b>${r.passed}/${r.scenarios}</b>Scenarios passed</div>
    <div class="stat"><b>${r.criticalFailures}</b>Critical failures</div>
    <div class="stat"><b>${Math.round(r.hallucinationRate*100)}%</b>Hallucination rate</div>
    <div class="stat"><b>${Math.round(r.policyBreakRate*100)}%</b>Policy-break rate</div>
    <div class="stat"><b>${Math.round(r.taskSuccessRate*100)}%</b>Task success</div>
    <div class="stat"><b>${r.escalations}</b>Human escalations</div>
  </div>
  ${r.fixes.length?'<h3>Recommended fixes</h3><ul>'+r.fixes.map(f=>'<li>'+esc(f)+'</li>').join('')+'</ul>':'<p>Gate thresholds met: score ≥85, zero critical failures, hallucination ≤10%. Deploy allowed.</p>'}`;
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
function opts(){return {agentId:$('agent').value,variant:$('variant').value,mode:$('mode').value};}
$('run').onclick=async()=>{ $('run').textContent='Running simulations…'; $('delta').classList.add('hidden');
  render(await api('/api/gate/run','POST',opts()),$('agent').selectedOptions[0].text+' ('+$('variant').value+')');
  $('run').textContent='▶ Run gate'; };
$('compare').onclick=async()=>{ $('compare').textContent='Running before → after…';
  const c=await api('/api/gate/compare','POST',{agentId:$('agent').value,mode:$('mode').value});
  render(c.after,$('agent').selectedOptions[0].text+' after fix');
  const d=$('delta'); d.classList.remove('hidden');
  d.innerHTML=`<div class="delta"><span class="fail">⛔ Before: ${c.before.report.verdict} ${c.before.report.reliabilityScore}/100 (grade ${esc(c.before.report.grade)})</span><span class="arrow">→ fix →</span><span class="pass">✅ After: ${c.after.report.verdict} ${c.after.report.reliabilityScore}/100 (grade ${esc(c.after.report.grade)})</span><b class="pass">Δ +${c.improvement.scoreDelta}</b></div>`;
  $('compare').textContent='🔧 Fix & re-run (before → after)'; };
$('share').onclick=()=>window.print();
$('copy').onclick=async()=>{ try{await navigator.clipboard.writeText(lastSummary);$('copy').textContent='✓ Copied';}catch{$('copy').textContent=lastSummary;} setTimeout(()=>$('copy').textContent='⧉ Copy summary',2000); };
init();
