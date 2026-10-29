document.addEventListener('DOMContentLoaded',()=>{
  if(document.body.dataset.page!=='dashboard'||!APP.requireAuth())return;
  const $=id=>document.getElementById(id),esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  $('dashboardDate').textContent='VISÃO GERAL · '+new Date().toLocaleDateString('pt-BR',{day:'2-digit',month:'short',year:'numeric'}).toUpperCase();
  function render(){
    const printers=APP.getPrinters().map(p=>PRODUCTION.snapshot(p.id).printer),orders=APP.getOrders();
    $('countOnline').textContent=printers.filter(p=>p.status!=='offline').length;
    $('countProduction').textContent=orders.filter(o=>o.status==='production').length;
    $('countDone').textContent=orders.filter(o=>o.status==='done').length;
    $('countModels').textContent=new Set(orders.map(o=>o.modelId||o.file).filter(Boolean)).size;
    $('dashboardPartnerCount').textContent=orders.filter(o=>o.source==='partner'&&o.status==='Aguardando análise').length;
    $('printerPreview').innerHTML=printers.map(p=>{
      const cls=p.status==='offline'?'offline':p.status==='busy'?'busy':'online';
      return `<a class="dash-v2-printer-row" href="printers.html?impressora=${p.id}"><div class="dash-v2-printer-icon ${cls}"><i data-lucide="${p.connected?'activity':'printer'}"></i></div><div class="dash-v2-printer-info"><strong>${esc(p.name)}</strong><span>${esc(p.location)} · ${esc(p.material)}</span></div><div class="dash-v2-printer-state ${cls}"><i></i>${p.broken?'Quebrada':p.connected?(p.paused?'Pausada':APP.statusLabel(p.status)):'Conectar'}</div><div class="dash-v2-printer-queue"><span>Fila</span><strong>${p.queue}</strong></div><i class="dash-v2-printer-arrow" data-lucide="chevron-right"></i></a>`;
    }).join('');
    const active=orders.find(o=>o.status==='production'&&printers.find(p=>p.id===o.printerId)?.connected)||orders.find(o=>o.status==='production')||orders.find(o=>o.status==='queue');
    const printer=printers.find(p=>p.id===active?.printerId),running=active?.status==='production'&&printer?.connected&&!printer.paused;
    const panel=$('dashboardProduction');
    if(!active)panel.innerHTML='<div class="dash-v2-panel-head"><div><span class="dash-v2-label">PRODUÇÃO ATUAL</span><h2>Pronta para novos projetos</h2></div></div><p class="production-mode">Aprove uma solicitação de parceiro ou selecione um modelo da biblioteca para produção.</p><a class="btn btn-primary" href="printers.html">Abrir impressoras e filas →</a>';
    else panel.innerHTML=`<div class="dash-v2-panel-head"><div><span class="dash-v2-label">PRODUÇÃO ATUAL</span><h2>Pedido #${esc(active.id)}</h2></div><span class="dash-v2-status ${running?'busy':''}"><i></i>${!printer?.connected?'Aguardando conexão':printer.paused?'Pausada':APP.statusLabel(active.status)}</span></div><div class="dash-v2-product-row"><div class="dash-v2-product-thumb"><img src="assets/printers/printer-production.jpg" alt="Impressão 3D em andamento"></div><div><span>${esc(active.item||active.type)}</span><strong>${esc(printer?.name||'Aguardando impressora')}</strong><small>${esc(active.material||printer?.material||'')} · ${esc(active.company||'Equipe AACD')}</small></div><a href="order-details.html?pedido=${encodeURIComponent(active.id)}">Abrir pedido <i data-lucide="arrow-up-right"></i></a></div><div class="dash-v2-progress-head"><span>Progresso da produção</span><strong>${Number(active.progress)||0}%</strong></div><div class="dash-v2-progress"><span style="width:${Number(active.progress)||0}%"></span></div><div class="dash-v2-production-footer"><div><i data-lucide="clock-3"></i><span>Estimativa restante<strong>${esc(running?active.estimate:'Aguardando início ou retomada')}</strong></span></div><div><i data-lucide="thermometer"></i><span>Temperatura<strong>${esc(printer?.temperature||'24°C')}</strong></span></div><div><i data-lucide="list-ordered"></i><span>Próximos na fila<strong>${printer?.queue||0} item(ns)</strong></span></div></div><a class="btn btn-outline btn-sm" href="printers.html?impressora=${encodeURIComponent(printer?.id||'')}">${printer?.connected?'Abrir painel e fila':'Conectar e acompanhar impressão'} →</a>`;
    const activity=document.querySelector('.dash-v2-activity-list');
    if(activity)activity.innerHTML=orders.filter(o=>o.createdAt||o.reviewedAt||o.completedAt||['demo','internal'].includes(o.source)).slice(0,4).map(o=>`<div><span class="dash-v2-action-icon ${o.status==='done'?'green':'red'}"><i data-lucide="${o.status==='done'?'check-check':o.status==='production'?'printer':'file-up'}"></i></span><p><strong>${esc(APP.statusLabel(o.status))}</strong><small>#${esc(o.id)} · ${esc(o.item||o.type)}</small></p></div>`).join('')||'<p class="production-mode">As próximas solicitações e impressões aparecerão aqui.</p>';
    window.lucide?.createIcons();
  }
  window.addEventListener('production:change',render);window.addEventListener('partner:data',render);render();
});
