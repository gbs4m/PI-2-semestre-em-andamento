document.addEventListener('DOMContentLoaded',()=>{
  if(!PARTNER.shell())return;
  const $=id=>document.getElementById(id),esc=PARTNER.escape;
  function render(){
    if(!PARTNER.requirePartner())return;
    const printers=PARTNER.partnerPrinters().map(record=>({...record,...PRODUCTION.snapshot(record.id).printer}));
    $('partnerPrinterList').innerHTML=printers.length?printers.map(p=>`<article class="partner-review-card"><h3>${esc(p.name)}</h3><p>${esc(p.model)} · ${esc(p.material)}</p><p><span class="pill ${APP.statusClass(p.status)}">${esc(p.connected?(p.paused?'Pausada':APP.statusLabel(p.status)):'Disponível para conexão')}</span> · ${p.queue||0} na fila · ${p.progress||0}%</p><small>Cadastrada em ${esc(new Date(p.createdAt).toLocaleDateString('pt-BR'))}</small></article>`).join(''):'<p>Nenhuma impressora cadastrada. Adicione seu primeiro equipamento acima.</p>';
  }
  $('partnerPrinterForm').addEventListener('submit',async event=>{
    event.preventDefault();const button=$('partnerPrinterSubmit');if(button.disabled)return;
    button.disabled=true;$('partnerPrinterError').hidden=true;$('partnerPrinterSuccess').hidden=true;
    try{await PARTNER.registerPrinter(Object.fromEntries(new FormData(event.currentTarget)));$('partnerPrinterForm').reset();$('partnerPrinterSuccess').textContent='Impressora cadastrada. A equipe AACD já pode consultar o equipamento.';$('partnerPrinterSuccess').hidden=false;render()}
    catch(err){$('partnerPrinterError').textContent=err.message;$('partnerPrinterError').hidden=false}finally{button.disabled=false}
  });
  window.addEventListener('partner:data',render);window.addEventListener('production:change',render);render();
});
