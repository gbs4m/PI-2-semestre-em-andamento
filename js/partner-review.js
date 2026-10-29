document.addEventListener('DOMContentLoaded',()=>{
  if(!PARTNER.requireEmployee())return;
  const list=document.getElementById('partnerReviewList'),error=document.getElementById('reviewError'),esc=PARTNER.escape;
  const selections=new Map(),processing=new Set();
  const preferred=new URLSearchParams(location.search).get('impressora');let filter='pending';
  function render(){
    if(!PARTNER.requireEmployee())return;
    const companies=PARTNER.companies(),equipment=PARTNER.employeePrinters();
    document.getElementById('partnerCompanyList').innerHTML=companies.length?companies.map(company=>{
      const printers=equipment.filter(p=>p.partnerId===company.partnerId);
      return `<article class="partner-review-card">${PARTNER.companyMarkup(company.partnerId)}<p>${esc(company.name)} · ${esc(company.email)}</p><strong>${printers.length} impressora(s) cadastrada(s)</strong>${printers.map(p=>`<p>${esc(p.name)} · ${esc(p.model)} · ${esc(p.material)} · <a href="printers.html?impressora=${encodeURIComponent(p.id)}">Abrir painel e fila →</a></p>`).join('')}</article>`;
    }).join(''):'<p>As empresas aparecerão aqui assim que concluírem o cadastro.</p>';
    const all=PARTNER.employeeOrders();
    document.getElementById('reviewPendingCount').textContent=all.filter(o=>o.status===PARTNER.pending).length;
    const requests=all.filter(o=>filter==='all'||o.status===(filter==='pending'?PARTNER.pending:filter));
    const printers=APP.getPrinters().filter(p=>p.status!=='offline').map(p=>PRODUCTION.snapshot(p.id).printer);
    list.innerHTML=requests.length?requests.map(order=>{
      const pending=order.status===PARTNER.pending,selected=selections.get(order.id)||preferred;
      return `<article class="partner-review-card"><div class="partner-review-top"><div>${PARTNER.companyMarkup(order.partnerId)}<span class="eyebrow">#${esc(order.id)} · ${esc(order.company)}</span><h2>${esc(order.item)}</h2><span class="partner-item-meta">${esc(order.type)} · Enviado em ${esc(order.date)}</span></div><span class="pill ${PARTNER.badge(order.status)}">${esc(PARTNER.label(order.status))}</span></div><div class="partner-review-meta"><span class="partner-review-quantity">Quantidade: ${esc(order.quantity||1)}</span><span>Solicitante: ${esc(order.requestedName||order.requestedBy)}</span><span>Empresa: ${esc(order.company)}</span><span>Referência: ${esc(order.reference||'Não informada')}</span><span>Arquivo: ${esc(order.file)}</span></div><p>${esc(order.description||'Sem observações adicionais.')}</p><div class="partner-review-actions"><a class="btn btn-outline btn-sm" href="partner-files.html?review=1&model=${encodeURIComponent(order.modelId)}">Conferir modelo 3D ↗</a>${pending?`<form class="partner-review-actions" data-review-order="${esc(order.id)}" style="border:0;padding:0;flex:1"><div class="form-group"><label for="printer-${esc(order.id)}">Aprovar para a impressora</label><select id="printer-${esc(order.id)}" name="printerId" required><option value="">Selecione uma impressora...</option>${printers.map(p=>`<option value="${esc(p.id)}" ${String(p.id)===String(selected)?'selected':''}>${esc(p.name)}${p.company?' · '+esc(p.company):''} · ${p.queue} na fila · ${p.connected?'conectada':'conectar para iniciar'}</option>`).join('')}</select></div><button type="submit" class="btn btn-primary btn-sm" ${printers.length&&!processing.has(order.id)?'':'disabled'}>${processing.has(order.id)?'Aprovando...':'Aprovar e enviar para fila →'}</button></form>`:`<a class="btn btn-primary btn-sm" href="printers.html?impressora=${encodeURIComponent(order.printerId)}">Ver fila e impressão →</a><span class="partner-item-meta">${esc(APP.getPrinterById(order.printerId)?.name||'Produção')} · ${Number(order.progress)||0}%</span>`}</div>${pending&&!printers.length?'<p>Nenhuma impressora disponível para receber pedidos no momento.</p>':''}</article>`;
    }).join(''):'<div class="partner-section partner-empty"><strong>Nenhuma solicitação nesta etapa.</strong><p>Os itens enviados pelas empresas parceiras aparecerão aqui.</p></div>';
  }
  list.addEventListener('change',event=>{
    const form=event.target.closest('[data-review-order]');if(form)selections.set(form.dataset.reviewOrder,event.target.value);
  });
  list.addEventListener('submit',async event=>{
    const form=event.target.closest('[data-review-order]');if(!form)return;event.preventDefault();
    const id=form.dataset.reviewOrder;if(processing.has(id))return;
    const printerId=form.elements.printerId.value;processing.add(id);form.querySelector('button').disabled=true;error.hidden=true;
    try{
      const order=PARTNER.employeeOrders().find(o=>o.id===id);
      if(!order||!await PARTNER.models.get(order.modelId))throw new Error('O arquivo desta solicitação não está disponível. Confira o modelo antes de continuar.');
      const queued=await PARTNER.enqueue(id,printerId);
      const printer=APP.getPrinterById(queued.printerId);
      document.getElementById('reviewSuccessText').textContent='Pedido #'+queued.id+' aprovado e enviado para a fila da '+printer.name+'.'+(!printer.connected?' Conecte a impressora para iniciar.':'');
      document.getElementById('reviewSuccessQueue').href='printers.html?impressora='+encodeURIComponent(printer.id);document.getElementById('reviewSuccess').hidden=false;
      APP.toast('Solicitação aprovada e enviada para a fila.','success');
    }catch(err){error.textContent=err.message;error.hidden=false;error.scrollIntoView({block:'center',behavior:document.body.classList.contains('reduced-motion')?'auto':'smooth'})}
    finally{processing.delete(id);render()}
  });
  document.querySelectorAll('[data-review-filter]').forEach(button=>button.addEventListener('click',()=>{filter=button.dataset.reviewFilter;document.querySelectorAll('[data-review-filter]').forEach(el=>el.classList.toggle('active',el===button));render()}));
  window.addEventListener('partner:data',render);window.addEventListener('pageshow',render);render();
});
