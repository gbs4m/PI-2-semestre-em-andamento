document.addEventListener('DOMContentLoaded',()=>{
  if(document.body.dataset.page!=='printers'||!APP.requireAuth())return;
  const $=id=>document.getElementById(id),esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const grid=$('printersGrid'),error=$('printerError');
  const institutionLogos=[
    {src:'assets/network/usp.svg',name:'Universidade de São Paulo',background:'#ffffff'},
    {src:'assets/network/unicamp.svg',name:'Unicamp',background:'#ffffff'},
    {src:'assets/network/ufabc.png',name:'Universidade Federal do ABC',background:'#174c3c'},
    {src:'assets/network/mackenzie.svg',name:'Universidade Presbiteriana Mackenzie',background:'#b31b34'}
  ];
  let selectedId=new URLSearchParams(location.search).get('impressora')||localStorage.getItem('aacd3d_connectedPrinter');
  const pending=new Set();
  $('openReset').addEventListener('click',()=>{$('resetError').hidden=true;$('resetDialog').showModal()});
  $('cancelReset').addEventListener('click',()=>$('resetDialog').close());
  $('confirmReset').addEventListener('click',async()=>{
    const button=$('confirmReset');button.disabled=true;$('cancelReset').disabled=true;$('resetError').hidden=true;
    try{
      await PRODUCTION.resetPresentation();selectedId='2';localStorage.setItem('aacd3d_connectedPrinter','2');
      history.replaceState(null,'','printers.html?impressora=2');renderCards();renderControl();$('resetDialog').close();
      APP.toast('Operação reiniciada. Os tempos começam a contar a partir de agora.','success');
      await PRODUCTION.tick();$('printerControl').scrollIntoView({behavior:'auto',block:'start'});
    }catch(err){$('resetError').textContent=err.message;$('resetError').hidden=false}
    finally{button.disabled=false;$('cancelReset').disabled=false}
  });
  function status(printer,active){return printer.broken?'Quebrada — manutenção':printer.status==='offline'?'Indisponível':!printer.connected?'Aguardando conexão':printer.paused?'Produção pausada':active?'Imprimindo':'Pronta para produzir'}
  function renderCards(){
    let companies=[];try{const saved=JSON.parse(localStorage.getItem('aacd3d_partner_accounts')||'[]');if(Array.isArray(saved))companies=saved}catch{}
    grid.innerHTML=APP.getPrinters().map(original=>{
      const {printer:p,active,queue}=PRODUCTION.snapshot(original.id),running=p.connected&&!p.paused&&!!active;
      const company=companies.find(company=>company.partnerId===p.partnerId);
      const institution=institutionLogos[Number(p.id)-1]||{src:'assets/aacd-mark.jpg',name:'AACD',background:'#ffffff'};
      const logo=company?.logo?{src:company.logo,name:company.company,background:institutionLogos.find(item=>item.src===company.logo)?.background||'#ffffff'}:institution;
      return `<article class="card sim-printer"><div class="sim-printer-top"><div><h2>${esc(p.name)}</h2><p>${esc(p.location)}</p></div><span class="pill ${p.status==='offline'?'status-offline':running?'status-busy':'status-queue'}">${esc(status(p,active))}</span></div><span class="sim-connection ${p.connected?'connected':''}">${p.connected?'Conexão ativa':'Sem conexão'}</span><figure class="printer-photo printer-institution"><img src="${esc(logo.src)}" alt="Logo de ${esc(logo.name)}" loading="lazy" width="480" height="238" style="background:${logo.background}"><figcaption class="printer-photo-caption ${running?'running':''}">${p.broken?'Equipamento quebrado · aguardando manutenção':running?'Produção em andamento':active?'Trabalho aguardando retomada':'Disponível para os próximos projetos'}</figcaption></figure><strong class="sim-job-title">${esc(active?active.item||active.type:'Nenhum item em impressão')}</strong><span class="sim-job-note">${p.broken?'Equipamento indisponível para novos pedidos.':active?'#'+esc(active.id)+' · '+esc(active.quantity||1)+' unidade(s)':queue.length?queue.length+' item(ns) aguardando na fila':'Selecione uma solicitação aprovada ou um modelo da biblioteca.'}</span><div class="sim-progress-label"><span>${p.broken?'Aguardando manutenção':active?esc(active.estimate||'Em andamento'):'Pronta para receber pedidos'}</span><strong>${Number(active?.progress)||0}%</strong></div><div class="progress"><span style="--value:${Number(active?.progress)||0}%"></span></div><div class="sim-printer-meta"><span>${esc(p.material)}</span><span>${queue.length} na fila</span><span>${esc(p.temperature)}</span></div><div class="sim-printer-actions"><button class="btn ${p.connected?'btn-outline':'btn-primary'} btn-sm" data-connect="${p.id}" ${p.status==='offline'||pending.has(String(p.id))?'disabled':''}>${pending.has(String(p.id))?'Conectando...':p.broken?'Quebrada':p.status==='offline'?'Indisponível':p.connected?'Abrir painel e fila':'Conectar e abrir painel'}</button></div></article>`;
    }).join('');
  }
  function renderControl(structural=true){
    const {printer:p,active,queue,finished}=PRODUCTION.snapshot(selectedId);
    $('printerControl').hidden=!p;if(!p)return;
    const running=p.connected&&!p.paused&&!!active;
    $('controlTitle').textContent=p.name;$('controlLocation').textContent=p.location+' · '+p.material;
    $('controlStatus').textContent=status(p,active);$('controlStatus').className='pill '+(running?'status-busy':p.connected?'status-online':'status-queue');
    $('controlJob').textContent=active?(active.item||active.type):'Pronta para o próximo item';
    $('controlJobMeta').textContent=active?'#'+active.id+' · '+(active.quantity||1)+' unidade(s) · '+(active.requestedName?active.requestedName+' · '+active.company:active.company||'Equipe AACD'):queue.length?'Conecte a impressora e retome a produção para iniciar a fila.':'A fila desta impressora está vazia.';
    $('controlEstimate').textContent=p.broken?'Equipamento quebrado — aguardando manutenção':!p.connected?'Conecte para iniciar a produção':p.paused?'Progresso preservado durante a pausa':active?.estimate||'Aguardando pedido';
    $('controlProgress').textContent=(active?.progress||0)+'%';$('controlProgressBar').style.setProperty('--value',(active?.progress||0)+'%');
    $('controlTemperature').textContent=p.temperature;$('controlBed').textContent=running?'60°C':'24°C';$('controlSpeed').textContent=running?'65 mm/s':'0 mm/s';
    $('controlConnect').hidden=p.connected;$('controlConnect').disabled=p.status==='offline';
    $('controlPause').disabled=!p.connected||(!active&&!queue.length);$('controlPause').textContent=p.paused?'Retomar produção':'Pausar impressão';
    $('controlDisconnect').disabled=!p.connected;$('controlDemo').disabled=p.status==='offline';
    $('controlDetail').hidden=!active;$('controlDetail').href=active?'order-details.html?pedido='+encodeURIComponent(active.id):'order-details.html';
    $('controlQueueCount').textContent='('+queue.length+')';$('controlRequests').href='partner-review.html?impressora='+encodeURIComponent(p.id);
    $('controlRequests').hidden=p.status==='offline'||!APP.getOrders().some(order=>order.source==='partner'&&order.status==='Aguardando análise');
    $('controlFinished').textContent=finished.length?'Últimos concluídos: '+finished.slice(0,3).map(order=>'#'+order.id).join(', '):'';
    if(!structural)return;
    $('controlQueue').innerHTML=queue.length?queue.map((order,index)=>`<li><span class="sim-queue-position">${index+1}</span><div><strong>${esc(order.item||order.type)}</strong><small>#${esc(order.id)} · ${esc(order.requestedName?order.requestedName+' · '+order.company:order.company||'Equipe AACD')} · ${esc(order.quantity||1)} unidade(s)${order.suspended?' · Pausado: '+(Number(order.progress)||0)+'% salvo':''}${order.simDurationMs?' · '+esc(APP.formatDuration(Math.max(0,order.simDurationMs-(Number(order.simElapsedMs)||0))))+' restantes':''}</small></div><div class="queue-controls" aria-label="Alterar ordem do pedido ${esc(order.id)}"><button type="button" data-queue-order="${esc(order.id)}" data-queue-action="now" title="Pausar a peça atual e iniciar este pedido" ${!p.connected||p.broken?'disabled':''}>Imprimir agora</button><button type="button" data-queue-order="${esc(order.id)}" data-queue-action="first" aria-label="Priorizar pedido ${esc(order.id)}" title="Colocar como próximo item" ${index===0?'disabled':''}>Priorizar</button><button type="button" data-queue-order="${esc(order.id)}" data-queue-action="up" aria-label="Subir pedido ${esc(order.id)} na fila" title="Subir na fila" ${index===0?'disabled':''}>↑</button><button type="button" data-queue-order="${esc(order.id)}" data-queue-action="down" aria-label="Descer pedido ${esc(order.id)} na fila" title="Descer na fila" ${index===queue.length-1?'disabled':''}>↓</button></div><a class="btn btn-outline btn-sm" href="order-details.html?pedido=${encodeURIComponent(order.id)}">Ver</a></li>`).join(''):'<li class="sim-queue-empty">A fila está livre. Aprove uma solicitação ou escolha um modelo da biblioteca para produzir.</li>';
    const previous=$('transferOrder').value;
    const candidates=APP.getOrders().filter(order=>order.status==='queue'&&String(order.printerId)!==String(p.id)&& (order.source!=='partner'||order.reviewedAt));
    $('transferOrder').innerHTML=candidates.length?'<option value="">Selecione um pedido aprovado...</option>'+candidates.map(order=>`<option value="${esc(order.id)}">#${esc(order.id)} · ${esc(order.item||order.type)}</option>`).join(''):'<option value="">Nenhum pedido disponível em outra fila</option>';
    if(candidates.some(order=>order.id===previous))$('transferOrder').value=previous;
    $('transferOrder').disabled=!candidates.length;$('transferSubmit').disabled=!candidates.length||p.status==='offline';
  }
  async function act(button,operation){
    button.disabled=true;error.hidden=true;
    try{await operation();renderCards();renderControl()}
    catch(err){error.textContent=err.message;error.hidden=false}
    finally{button.disabled=false;renderControl()}
  }
  grid.addEventListener('click',async event=>{
    const button=event.target.closest('[data-connect]');if(!button||button.disabled)return;
    const id=button.dataset.connect;pending.add(String(id));selectedId=id;
    await act(button,async()=>{await PRODUCTION.connect(id);localStorage.setItem('aacd3d_connectedPrinter',String(id));history.replaceState(null,'','printers.html?impressora='+encodeURIComponent(id));APP.toast('Impressora conectada. A fila será processada automaticamente.','success')});
    pending.delete(String(id));renderCards();renderControl();$('printerControl').scrollIntoView({behavior:document.body.classList.contains('reduced-motion')?'auto':'smooth',block:'start'});
  });
  $('controlConnect').addEventListener('click',event=>act(event.currentTarget,()=>PRODUCTION.connect(selectedId)));
  $('controlPause').addEventListener('click',event=>act(event.currentTarget,()=>PRODUCTION.setPaused(selectedId,!PRODUCTION.snapshot(selectedId).printer.paused)));
  $('controlDisconnect').addEventListener('click',event=>act(event.currentTarget,()=>PRODUCTION.disconnect(selectedId)));
  $('controlDemo').addEventListener('click',event=>act(event.currentTarget,async()=>{const order=await PRODUCTION.addDemo(selectedId);APP.toast('Item #'+order.id+' adicionado à fila.','success')}));
  $('transferForm').addEventListener('submit',event=>{event.preventDefault();act($('transferSubmit'),()=>PRODUCTION.moveQueued($('transferOrder').value,selectedId))});
  $('controlQueue').addEventListener('click',async event=>{
    const button=event.target.closest('[data-queue-action]');if(!button||button.disabled)return;
    const id=button.dataset.queueOrder,action=button.dataset.queueAction;
    await act(button,async()=>{if(action==='now'){await PRODUCTION.printNow(id);APP.toast('Pedido iniciado. O progresso da peça anterior foi salvo.','success');return}await PRODUCTION.reorderQueued(id,action);APP.toast(action==='first'?'Prioridade aplicada: este pedido será o próximo após a peça atual.':'Ordem de produção atualizada.','success')});
    const controls=[...$('controlQueue').querySelectorAll('[data-queue-order]')].filter(item=>item.dataset.queueOrder===id&&!item.disabled);
    (controls.find(item=>item.dataset.queueAction===action)||controls[0])?.focus();
  });
  window.addEventListener('production:change',event=>{renderCards();renderControl(event.detail?.structural!==false)});
  renderCards();renderControl();
});
