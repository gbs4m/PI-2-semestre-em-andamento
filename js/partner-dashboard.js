document.addEventListener('DOMContentLoaded',()=>{
  if(!PARTNER.shell())return;
  const search=document.getElementById('partnerSearch'),body=document.getElementById('partnerOrders'),empty=document.getElementById('partnerEmpty'),esc=PARTNER.escape;
  function render(){
    if(!PARTNER.requirePartner())return;
    const orders=PARTNER.ownOrders(),q=search.value.trim().toLowerCase();
    document.getElementById('partnerTotal').textContent=orders.length;
    document.getElementById('partnerPending').textContent=orders.filter(o=>o.status===PARTNER.pending).length;
    document.getElementById('partnerActive').textContent=orders.filter(o=>['queue','production'].includes(o.status)).length;
    document.getElementById('partnerDone').textContent=orders.filter(o=>o.status==='done').length;
    const shown=orders.filter(o=>[o.id,o.item,o.type,o.file,o.reference,o.requestedName,o.company].join(' ').toLowerCase().includes(q));
    empty.hidden=orders.length>0;
    body.innerHTML=shown.map(o=>`<tr id="solicitacao-${esc(o.id)}"><td><strong class="partner-item-name">${esc(o.item)}</strong><span class="partner-item-meta">#${esc(o.id)} · ${esc(o.type)}</span>${o.requestKind==='suggestion'?`<details class="partner-suggestion-details"><summary>Ler sugestão</summary><p>${esc(o.description)}</p></details>`:''}</td><td>${esc(o.quantity||1)}</td><td>${o.modelId?`<a class="btn btn-outline btn-sm" href="partner-files.html?model=${encodeURIComponent(o.modelId)}">Ver modelo 3D</a>${o.modelAttachedAt?'<span class="partner-item-meta">Anexado pela equipe</span>':''}`:'<span class="pill partner-status-pending">Aguardando arquivo da equipe</span>'}</td><td>${esc(o.date)}</td><td><span class="pill ${PARTNER.badge(o.status)}">${esc(PARTNER.label(o.status))}</span></td></tr>`).join('')||(orders.length?'<tr><td colspan="5" class="partner-empty">Nenhuma solicitação encontrada para esta pesquisa.</td></tr>':'');
  }
  search.addEventListener('input',render);window.addEventListener('partner:data',render);window.addEventListener('pageshow',render);render();
});
