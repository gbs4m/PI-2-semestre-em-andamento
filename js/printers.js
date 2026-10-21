document.addEventListener('DOMContentLoaded',()=>{
  if(document.body.dataset.page!=='printers')return;
  const grid=document.getElementById('printersGrid');
  const modal=document.getElementById('printerModal');
  let activeId=null;
  function render(){
    const connected=localStorage.getItem('aacd3d_connectedPrinter');
    grid.innerHTML=APP.getPrinters().map(p=>`<article class="printer-card card">
      <div class="printer-top"><div><div class="icon-box">▣</div><h3>${p.name}</h3><p>${p.location}</p></div><span class="pill ${APP.statusClass(p.status)}"><span class="dot"></span>${APP.statusLabel(p.status)}</span></div>
      <div class="printer-visual"><div class="printer-cube"></div></div><div class="printer-meta"><div class="meta-box"><span>Material</span><strong>${p.material}</strong></div><div class="meta-box"><span>Fila</span><strong>${p.queue} trabalho${p.queue===1?'':'s'}</strong></div><div class="meta-box"><span>Disponibilidade</span><strong>${p.availability}</strong></div><div class="meta-box"><span>Progresso</span><strong>${p.status==='busy'?p.progress+'%':'—'}</strong></div></div>
      ${p.status==='busy'?`<div class="progress" style="margin-bottom:16px"><span style="--value:${p.progress}%"></span></div>`:''}
      <div class="printer-actions">${p.status==='online'?`<button class="btn ${String(p.id)===connected?'btn-outline':'btn-primary'} btn-sm" data-connect="${p.id}">${String(p.id)===connected?'CONECTADA ✓':'CONECTAR'}</button>`:p.status==='busy'?`<button class="btn btn-outline btn-sm" data-view="${p.id}">VISUALIZAR</button>`:`<button class="btn btn-outline btn-sm" disabled>INDISPONÍVEL</button>`}</div>
    </article>`).join('');
    grid.querySelectorAll('[data-connect]').forEach(b=>b.addEventListener('click',()=>openModal(Number(b.dataset.connect))));
    grid.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>openModal(Number(b.dataset.view),true)));
  }
  function openModal(id,viewOnly=false){activeId=id;const p=APP.getPrinterById(id);document.getElementById('modalTitle').textContent=viewOnly?'Detalhes da impressora':'Conectar à '+p.name;document.getElementById('modalBody').innerHTML=`
    <div class="detail-list"><div class="detail-item"><span>Status</span><strong>${APP.statusLabel(p.status)}</strong></div><div class="detail-item"><span>Material</span><strong>${p.material}</strong></div><div class="detail-item"><span>Fila</span><strong>${p.queue} trabalho${p.queue===1?'':'s'}</strong></div><div class="detail-item"><span>Disponibilidade</span><strong>${p.availability}</strong></div><div class="detail-item"><span>Temperatura</span><strong>${p.temperature}</strong></div></div>`;
    const action=document.getElementById('modalConnect');action.style.display=viewOnly?'none':'inline-flex';modal.classList.add('open');
  }
  document.getElementById('modalCancel').addEventListener('click',()=>modal.classList.remove('open'));
  document.getElementById('modalConnect').addEventListener('click',e=>{const p=APP.getPrinterById(activeId);e.currentTarget.disabled=true;e.currentTarget.textContent='Conectando...';setTimeout(()=>{localStorage.setItem('aacd3d_connectedPrinter',String(activeId));modal.classList.remove('open');e.currentTarget.disabled=false;e.currentTarget.textContent='Conectar';APP.toast('Impressora conectada com sucesso.','success');render()},800)});
  modal.addEventListener('click',e=>{if(e.target===modal)modal.classList.remove('open')});
  render();
});
