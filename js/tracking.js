(function(){
  'use strict';
  const PENDING='Aguardando análise';
  function visibleOrders(partner){return partner?PARTNER.ownOrders():PRODUCTION.employee()?APP.getOrders():[]}
  function summary(orders){return {total:orders.length,pending:orders.filter(o=>o.status===PENDING||o.status==='queue').length,active:orders.filter(o=>o.status==='production').length,done:orders.filter(o=>o.status==='done').length}}
  const timeLabel=milliseconds=>APP.formatDuration(milliseconds);
  function estimate(order){
    if(order.status==='done')return 'Produção finalizada';
    if(order.status===PENDING)return order.needsModel?'Sugestão recebida · aguardando modelo 3D da equipe':'Aguardando análise da equipe';
    const info=PRODUCTION.trackingInfo(order.id);
    if(!info)return 'Aguardando atualização';
    if(info.paused)return 'Produção pausada · aguardando retomada';
    if(!info.connected)return 'Programado · aguardando início';
    return order.status==='production'?'Previsão de conclusão: '+timeLabel(info.remainingMs):info.position+'º na fila · início em aproximadamente '+timeLabel(info.waitMs);
  }
  window.TRACKING={visibleOrders,summary,estimate};
  document.addEventListener('DOMContentLoaded',()=>{
    const partner=document.body.dataset.page==='partner-tracking';
    if(partner?!PARTNER.shell():!PARTNER.requireEmployee())return;
    const $=id=>document.getElementById(id),esc=PARTNER.escape,list=$('trackingList'),search=$('trackingSearch');let filter='all';
    function render(structural=true){
      if(partner?!PARTNER.requirePartner():!PARTNER.requireEmployee())return;
      const orders=visibleOrders(partner),stats=summary(orders);
      $('trackingTotal').textContent=stats.total;$('trackingPending').textContent=stats.pending;$('trackingActive').textContent=stats.active;$('trackingDone').textContent=stats.done;
      if(!structural){
        list.querySelectorAll('[data-tracking-id]').forEach(card=>{
          const order=orders.find(o=>o.id===card.dataset.trackingId);if(!order)return;
          card.querySelector('[data-tracking-percent]').textContent=(Number(order.progress)||0)+'%';card.querySelector('[role=progressbar]').setAttribute('aria-valuenow',String(Number(order.progress)||0));card.querySelector('[data-tracking-bar]').style.setProperty('--value',(Number(order.progress)||0)+'%');card.querySelector('[data-tracking-estimate]').textContent=estimate(order);
        });return;
      }
      const query=search.value.trim().toLowerCase(),shown=orders.filter(o=>(filter==='all'||o.status===filter)&&[o.id,o.item,o.type,o.company,o.reference,o.requestedName].join(' ').toLowerCase().includes(query)).sort((a,b)=>(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0)||String(b.id).localeCompare(String(a.id),undefined,{numeric:true}));
      list.innerHTML=shown.length?shown.map(order=>{
        const current=order.status==='done'?5:order.status==='production'?3:order.status==='queue'?2:1;
        const steps=[['Recebida',order.createdAt],['Análise',order.reviewedAt],['Na fila',order.queuedAt],['Em produção',order.startedAt],['Concluída',order.completedAt]];
        const link=partner?(order.modelId?'partner-files.html?model='+encodeURIComponent(order.modelId):'partner.html#solicitacao-'+encodeURIComponent(order.id)):'order-details.html?pedido='+encodeURIComponent(order.id);
        const info=PRODUCTION.trackingInfo(order.id);
        return `<article class="tracking-card" data-tracking-id="${esc(order.id)}"><div class="tracking-card-head"><div><span class="eyebrow">#${esc(order.id)}</span><h2>${esc(order.item||order.type)}</h2><small>${esc(order.source==='partner'?(order.requestedName||order.requestedBy)+' · '+order.company:'Equipe AACD')}</small></div><span class="pill ${PARTNER.badge(order.status)}">${esc(PARTNER.label(order.status))}</span></div><div class="tracking-card-meta"><span>${esc(order.quantity||1)} unidade(s)</span><span>Enviada em ${esc(order.date)}</span>${info?.position?'<span>'+info.position+'º lugar na fila</span>':''}${order.completedAt?'<span>Finalizada em '+esc(new Date(order.completedAt).toLocaleString('pt-BR'))+'</span>':''}</div><div class="tracking-progress-head"><span data-tracking-estimate>${esc(estimate(order))}</span><strong data-tracking-percent>${Number(order.progress)||0}%</strong></div><div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Number(order.progress)||0}" aria-label="Progresso do pedido ${esc(order.id)}"><span data-tracking-bar style="--value:${Number(order.progress)||0}%"></span></div><ol class="tracking-steps" aria-label="Etapas da solicitação">${steps.map(([label,date],index)=>`<li class="${index<current?'done':index===current?'current':''}" ${index===current?'aria-current="step"':''}>${label}${date?'<small>'+esc(new Date(date).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}))+'</small>':''}</li>`).join('')}</ol><div class="tracking-card-foot"><span>${esc(order.reference?'Referência: '+order.reference:order.status==='done'?'Seu item concluiu todas as etapas.':'Acompanhe as atualizações nesta página.')}</span><a class="btn btn-outline btn-sm" href="${link}">${partner?(order.modelId?'Ver modelo 3D':'Ler sugestão'):'Detalhes da solicitação'} →</a></div></article>`;
      }).join(''):'<div class="tracking-empty">Nenhuma solicitação encontrada para este filtro.</div>';
    }
    search.addEventListener('input',()=>render());
    document.querySelectorAll('[data-tracking-filter]').forEach(button=>button.addEventListener('click',()=>{filter=button.dataset.trackingFilter;document.querySelectorAll('[data-tracking-filter]').forEach(item=>{item.classList.toggle('active',item===button);item.setAttribute('aria-pressed',String(item===button))});render()}));
    window.addEventListener('production:change',event=>render(event.detail?.structural!==false));window.addEventListener('pageshow',()=>render());render();
  });
})();
