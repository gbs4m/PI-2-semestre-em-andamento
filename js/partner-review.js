document.addEventListener('DOMContentLoaded',()=>{
  if(!PARTNER.requireEmployee())return;
  const list=document.getElementById('partnerReviewList'),error=document.getElementById('reviewError'),esc=PARTNER.escape;
  const selections=new Map(),attachments=new Map(),processing=new Set();
  const preferred=new URLSearchParams(location.search).get('impressora');let filter='pending';
  function modelControls(order){
    if(order.modelId)return `<a class="btn btn-outline btn-sm" href="partner-files.html?review=1&model=${encodeURIComponent(order.modelId)}">Conferir modelo 3D ↗</a>`;
    if(order.status!==PARTNER.pending)return '<span class="partner-item-meta">Modelo não disponível</span>';
    const selected=attachments.get(order.id)||{},busy=processing.has(order.id);
    return `<form class="partner-attach-form" data-attach-order="${esc(order.id)}"><div class="partner-attach-heading"><strong>Anexar modelo para esta sugestão</strong><span>O arquivo ficará disponível para o parceiro.</span></div><div class="form-group"><label for="attach-file-${esc(order.id)}">Enviar arquivo 3D</label><input id="attach-file-${esc(order.id)}" type="file" name="modelFile" accept=".stl,.obj,.3mf" ${busy?'disabled':''}><small>${selected.file?'Selecionado: '+esc(selected.file.name):'STL, OBJ ou 3MF · até 50 MB'}</small></div><div class="form-group"><label for="attach-model-${esc(order.id)}">Ou escolher da biblioteca</label><select id="attach-model-${esc(order.id)}" name="modelId" ${busy?'disabled':''}><option value="">Selecione um modelo...</option>${APP.library.map(model=>`<option value="${esc(model.id)}" ${selected.modelId===model.id?'selected':''}>${esc(model.label||model.name)}</option>`).join('')}</select></div><button type="submit" class="btn btn-outline btn-sm" ${busy?'disabled':''}>${busy?'Anexando...':'Anexar modelo ao pedido'}</button></form>`;
  }
  function approvalControls(order,printers){
    if(order.status!==PARTNER.pending)return `<a class="btn btn-primary btn-sm" href="printers.html?impressora=${encodeURIComponent(order.printerId)}">Ver fila e impressão →</a><span class="partner-item-meta">${esc(APP.getPrinterById(order.printerId)?.name||'Produção')} · ${Number(order.progress)||0}%</span>`;
    const selected=selections.get(order.id)||preferred,needsModel=!order.modelId||order.needsModel;
    return `<form class="partner-approval-form" data-review-order="${esc(order.id)}"><div class="form-group"><label for="printer-${esc(order.id)}">Aprovar para a impressora</label><select id="printer-${esc(order.id)}" name="printerId" required><option value="">Selecione uma impressora...</option>${printers.map(p=>`<option value="${esc(p.id)}" ${String(p.id)===String(selected)?'selected':''}>${esc(p.name)}${p.company?' · '+esc(p.company):''} · ${p.queue} na fila</option>`).join('')}</select></div><button type="submit" class="btn btn-primary btn-sm" ${printers.length&&!needsModel&&!processing.has(order.id)?'':'disabled'}>${processing.has(order.id)?'Processando...':'Aprovar e enviar para fila →'}</button>${needsModel?'<small>Anexe o modelo 3D para liberar a aprovação.</small>':''}</form>`;
  }
  function render(){
    if(!PARTNER.requireEmployee())return;
    const companies=PARTNER.companies(),equipment=PARTNER.employeePrinters();
    document.getElementById('partnerCompanyList').innerHTML=companies.length?companies.map(company=>{
      const printers=equipment.filter(p=>p.partnerId===company.partnerId);
      return `<article class="partner-review-card">${PARTNER.companyMarkup(company.partnerId)}<p>${esc(company.name)} · ${esc(company.email)}</p><strong>${printers.length} impressora(s) cadastrada(s)</strong>${printers.map(p=>`<p>${esc(p.name)} · ${esc(p.model)} · ${esc(p.material)} · <a href="printers.html?impressora=${encodeURIComponent(p.id)}">Abrir painel e fila →</a></p>`).join('')}</article>`;
    }).join(''):'<p>As empresas aparecerão aqui assim que concluírem o cadastro.</p>';
    const all=PARTNER.employeeOrders();
    document.getElementById('reviewPendingCount').textContent=all.filter(o=>o.status===PARTNER.pending).length;
    const requests=all.filter(o=>filter==='all'||(filter==='suggestions'?o.requestKind==='suggestion':o.status===(filter==='pending'?PARTNER.pending:filter)));
    const printers=APP.getPrinters().filter(p=>p.status!=='offline').map(p=>PRODUCTION.snapshot(p.id).printer);
    list.innerHTML=requests.length?requests.map(order=>{
      return `<article class="partner-review-card ${order.needsModel?'needs-model':''}"><div class="partner-review-top"><div>${PARTNER.companyMarkup(order.partnerId)}<span class="eyebrow">#${esc(order.id)} · ${esc(order.company)}</span><h2>${esc(order.item)}</h2><span class="partner-item-meta">${esc(order.type)} · Enviado em ${esc(order.date)}</span></div><div>${order.requestKind==='suggestion'?'<span class="pill suggestion-badge">Sugestão de peça</span> ':''}<span class="pill ${PARTNER.badge(order.status)}">${esc(PARTNER.label(order.status))}</span></div></div><div class="partner-review-meta"><span class="partner-review-quantity">Quantidade: ${esc(order.quantity||1)}</span><span>Solicitante: ${esc(order.requestedName||order.requestedBy)}</span><span>Referência: ${esc(order.reference||'Não informada')}</span><span>Arquivo: ${esc(order.file||'Aguardando anexo da equipe')}</span></div><div class="partner-request-description"><strong>${order.requestKind==='suggestion'?'O que o parceiro precisa':'Observações do parceiro'}</strong><p>${esc(order.description||'Sem observações adicionais.')}</p></div><div class="partner-review-actions">${modelControls(order)}${approvalControls(order,printers)}</div></article>`;
    }).join(''):'<div class="partner-section partner-empty"><strong>Nenhuma solicitação nesta etapa.</strong><p>Os itens enviados pelas empresas parceiras aparecerão aqui.</p></div>';
  }
  list.addEventListener('change',event=>{
    const review=event.target.closest('[data-review-order]');if(review){selections.set(review.dataset.reviewOrder,event.target.value);return}
    const form=event.target.closest('[data-attach-order]');if(!form)return;
    const selected=attachments.get(form.dataset.attachOrder)||{};
    if(event.target.name==='modelFile'){selected.file=event.target.files[0];selected.modelId='';form.elements.modelId.value=''}
    if(event.target.name==='modelId'){selected.modelId=event.target.value;selected.file=null;form.elements.modelFile.value=''}
    attachments.set(form.dataset.attachOrder,selected);
  });
  list.addEventListener('submit',async event=>{
    const form=event.target.closest('[data-review-order],[data-attach-order]');if(!form)return;event.preventDefault();
    const attaching=!!form.dataset.attachOrder,id=form.dataset.attachOrder||form.dataset.reviewOrder;if(processing.has(id))return;
    const printerId=form.elements.printerId?.value;processing.add(id);form.querySelector('button').disabled=true;error.hidden=true;
    try{
      if(attaching){
        const selected=attachments.get(id)||{file:form.elements.modelFile.files[0],modelId:form.elements.modelId.value};
        await PARTNER.attachModel(id,selected);attachments.delete(id);APP.toast('Modelo anexado. Confira o arquivo e aprove a produção.','success');return;
      }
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
