document.addEventListener('DOMContentLoaded',()=>{
  const page=document.body.dataset.page;
  if(!['orders','order-details'].includes(page)||!APP.requireAuth())return;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  if(page==='orders'){
    const body=document.getElementById('ordersBody'),search=document.getElementById('orderSearch');let filter='all';
    const stored=localStorage.getItem('aacd3d_search');if(stored){search.value=stored;localStorage.removeItem('aacd3d_search')}
    function render(){
      const q=search.value.trim().toLowerCase();
      const rows=APP.getOrders().filter(o=>o.status!=='Aguardando análise'&&(filter==='all'||o.status===filter)&&(!q||[o.id,o.item,o.type,APP.printerName(o.printerId),o.patient,o.company,o.requestedName].join(' ').toLowerCase().includes(q)));
      body.innerHTML=rows.length?rows.map(o=>`<tr><td><strong>#${esc(o.id)}</strong>${o.source==='partner'?'<br><small>'+esc(o.requestedName||o.requestedBy)+' · '+esc(o.company)+'</small>':''}</td><td>${esc(o.item||o.type)}</td><td>${esc(APP.printerName(o.printerId))}</td><td>${esc(o.date)}</td><td><span class="pill ${APP.statusClass(o.status)}">${esc(APP.statusLabel(o.status))}</span></td><td class="table-progress"><div style="font-size:.78rem;margin-bottom:5px">${Number(o.progress)||0}%</div><div class="progress"><span style="--value:${Number(o.progress)||0}%"></span></div></td><td><a class="btn btn-outline btn-sm" href="order-details.html?pedido=${encodeURIComponent(o.id)}">Detalhes</a></td></tr>`).join(''):'<tr><td colspan="7" class="sim-queue-empty">Nenhum pedido de produção encontrado. As solicitações aguardando aprovação estão na aba de parceiros.</td></tr>';
    }
    search.addEventListener('input',render);
    document.querySelectorAll('.filter-btn').forEach(button=>button.addEventListener('click',()=>{document.querySelectorAll('.filter-btn').forEach(el=>el.classList.toggle('active',el===button));filter=button.dataset.filter;render()}));
    window.addEventListener('production:change',render);render();
  }else{
    const id=new URLSearchParams(location.search).get('pedido')||localStorage.getItem('aacd3d_selectedOrder')||'AACD-001';
    function render(){
      const order=APP.getOrderById(id);if(!order){document.getElementById('orderTitle').textContent='Pedido não encontrado';return}
      const snapshot=PRODUCTION.snapshot(order.printerId),printer=snapshot.printer,running=printer?.connected&&!printer?.paused&&!!snapshot.active;
      const values={orderTitle:'Pedido #'+order.id,orderBadge:APP.statusLabel(order.status),breadcrumbOrder:'#'+order.id,detailType:order.item||order.type,detailRequester:order.requestedName||order.requestedBy||'Equipe AACD',detailCompany:order.company||'AACD',detailFile:order.file||'Aguardando anexo da equipe',detailMaterial:order.material||printer?.material||'—',detailPrinter:printer?.name||'Aguardando aprovação',detailDate:order.date,detailEstimate:order.status==='production'&&!printer?.connected?'Conecte a impressora para iniciar a produção':order.estimate||'—',detailProgress:(order.progress||0)+'%',machineName:printer?.name||'Aguardando impressora',machineStatus:printer?.paused?'PAUSADA':running?'IMPRIMINDO #'+snapshot.active.id:printer?.connected?'PRONTA':'DESCONECTADA',machineMaterial:printer?.material||'—',machineProgress:(snapshot.active?.progress||0)+'%',machineTemperature:printer?.temperature||'24°C',machineBed:running?'60°C':'24°C',machineSpeed:running?'65 mm/s':'0 mm/s',machineConnection:printer?.connected?'Conectada':'Sem conexão'};
      Object.entries(values).forEach(([key,value])=>{const el=document.getElementById(key);if(el)el.textContent=value});
      document.getElementById('orderBadge').className='pill '+APP.statusClass(order.status);document.getElementById('orderProgress').style.setProperty('--value',(order.progress||0)+'%');
      const animation=document.querySelector('.machine-animation');animation?.classList.toggle('is-running',!!running);
      const machine=document.querySelector('.machine-panel');if(machine)machine.hidden=!printer;
      const stages=['Solicitação recebida','Modelo analisado','Impressora selecionada',order.status==='queue'?'Na fila para impressão':'Impressão iniciada','Controle de qualidade','Produção concluída'];
      const completed=order.status==='done'?6:order.status==='production'||order.status==='queue'?3:1;
      const times=[order.createdAt,order.reviewedAt,order.queuedAt,order.startedAt,order.completedAt,order.completedAt];
      document.querySelector('.timeline-vertical').innerHTML=stages.map((label,index)=>`<div class="timeline-v-item ${index<completed?'done':index===completed?'current':''}"><div class="timeline-v-dot">${index<completed?'✓':index===completed?'●':'○'}</div><div><strong>${label}</strong>${times[index]?'<br><small>'+esc(new Date(times[index]).toLocaleString('pt-BR'))+'</small>':''}</div></div>`).join('');
    }
    window.addEventListener('production:change',render);render();
  }
});
