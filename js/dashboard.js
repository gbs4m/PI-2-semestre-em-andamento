document.addEventListener('DOMContentLoaded',()=>{
  if(document.body.dataset.page!=='dashboard') return;
  const printers=APP.getPrinters();
  const orders=APP.getOrders();
  const $=id=>document.getElementById(id);
  if($('countOnline')) $('countOnline').textContent=printers.filter(p=>p.status==='online').length;
  if($('countProduction')) $('countProduction').textContent=orders.filter(o=>o.status==='production').length;
  if($('countDone')) $('countDone').textContent=orders.filter(o=>o.status==='done').length;
  if($('countModels')) $('countModels').textContent=orders.length+1;

  const list=$('printerPreview');
  if(list){
    list.innerHTML=printers.slice(0,3).map(p=>{
      const cls=p.status==='online'?'online':p.status==='busy'?'busy':'offline';
      const icon=p.status==='online'?'wifi':'activity';
      return `<a class="dash-v2-printer-row" href="printers.html">
        <div class="dash-v2-printer-icon ${cls}"><i data-lucide="${icon}"></i></div>
        <div class="dash-v2-printer-info"><strong>${p.name}</strong><span>${p.location} · ${p.material}</span></div>
        <div class="dash-v2-printer-state ${cls}"><i></i>${APP.statusLabel(p.status)}</div>
        <div class="dash-v2-printer-queue"><span>Fila</span><strong>${p.queue}</strong></div>
        <i class="dash-v2-printer-arrow" data-lucide="chevron-right"></i>
      </a>`;
    }).join('');
  }
  window.lucide?.createIcons();
});
