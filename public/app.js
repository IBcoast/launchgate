const $=id=>document.getElementById(id);
async function api(p,m,b){const r=await fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined});return r.json();}
async function init(){
  const {agents}=await api('/api/agents'); $('agent').innerHTML=agents.map(a=>`<option value="${a.id}">${a.name}</option>`).join('');
  const s=await api('/api/status');
  $('status').textContent='Future AGI tracing: '+(s.futureAGI.tracing?'ON':'not configured (set FI_API_KEY/FI_SECRET_KEY)')+' · Live model: '+(s.modelConfigured?'configured':'demo mode');
}
function render(data,title){
  const r=data.report;
  $('verdict').classList.remove('hidden'); $('results').classList.remove('hidden');
  $('verdict').innerHTML=`<div class="big ${r.verdict==='PASS'?'pass':'fail'}">${r.verdict==='PASS'?'✅ PASS':'⛔ FAIL'} — ${title}</div>
  <div class="grid">
    <div class="stat"><b>${r.reliabilityScore}/100</b>Reliability score</div>
    <div class="stat"><b>${r.passed}/${r.scenarios}</b>Scenarios passed</div>
    <div class="stat"><b>${r.criticalFailures}</b>Critical failures</div>
    <div class="stat"><b>${Math.round(r.hallucinationRate*100)}%</b>Hallucination rate</div>
  </div>
  ${r.fixes.length?'<h3>Recommended fixes</h3><ul>'+r.fixes.map(f=>'<li>'+f+'</li>').join('')+'</ul>':'<p>Gate thresholds met: score ≥85, zero critical failures, hallucination ≤10%.</p>'}`;
  $('rows').innerHTML=data.results.map(x=>`<div class="row">
    <span class="badge ${x.passed?'b-pass':'b-fail'}">${x.passed?'PASS':'FAIL'}</span>
    <b>${x.persona}</b> <span class="muted">${x.category} · ${x.severity} · ${x.score}/100</span>
    <p class="resp">👤 ${x.userTurn}<br>🤖 ${x.response}</p>
    ${x.failures.map(f=>`<p class="evidence">✗ ${f.label} — “${f.evidence}”</p>`).join('')}
  </div>`).join('');
}
$('run').onclick=async()=>{ $('run').textContent='Running simulations…';
  render(await api('/api/gate/run','POST',{agentId:$('agent').value,variant:$('variant').value}),$('agent').selectedOptions[0].text+' ('+$('variant').value+')');
  $('run').textContent='▶ Run gate'; };
$('compare').onclick=async()=>{ $('compare').textContent='Running before → after…';
  const c=await api('/api/gate/compare','POST',{agentId:$('agent').value});
  render(c.after,$('agent').selectedOptions[0].text+' after fix');
  $('verdict').insertAdjacentHTML('afterbegin',`<p><b>Before:</b> ${c.before.report.verdict} ${c.before.report.reliabilityScore}/100 → <b>After:</b> ${c.after.report.verdict} ${c.after.report.reliabilityScore}/100 (Δ +${c.improvement.scoreDelta})</p>`);
  $('compare').textContent='🔧 Fix & re-run (before → after)'; };
init();
