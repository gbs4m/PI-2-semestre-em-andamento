document.addEventListener('DOMContentLoaded',()=>{
  if(!PARTNER.shell())return;
  const $=id=>document.getElementById(id),esc=PARTNER.escape;
  async function render(){
    if(!PARTNER.requirePartner())return;
    const box=$('partnerPrinterList');
    try{
      const printers=await PARTNER.partnerPrintersApi();
      const label={livre:'Disponível',ocupada:'Ocupada',manutencao:'Em manutenção',offline:'Offline'};
      const css={livre:'status-online',ocupada:'status-busy'};
      box.innerHTML=printers.length?printers.map(p=>`<article class="partner-review-card"><h3>${esc(p.name)}</h3><p>${esc(p.model)} · ${esc(p.material)}</p><p><span class="pill ${css[p.status]||'status-queue'}">${esc(label[p.status]||p.status)}</span>${p.finishAt?' · livre às '+esc(new Date(p.finishAt).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'})):''}</p><small>Cadastrada em ${esc(new Date(p.createdAt).toLocaleDateString('pt-BR'))}</small></article>`).join(''):'<p>Nenhuma impressora cadastrada. Adicione seu primeiro equipamento acima.</p>';
    }catch(err){box.innerHTML=`<p role="alert">${esc(err.message)}</p>`}
  }
  $('partnerPrinterForm').addEventListener('submit',async event=>{
    event.preventDefault();const button=$('partnerPrinterSubmit');if(button.disabled)return;
    button.disabled=true;$('partnerPrinterError').hidden=true;$('partnerPrinterSuccess').hidden=true;
    try{await PARTNER.registerPrinter(Object.fromEntries(new FormData(event.currentTarget)));$('partnerPrinterForm').reset();$('partnerPrinterSuccess').textContent='Impressora cadastrada. A equipe AACD já pode consultar o equipamento.';$('partnerPrinterSuccess').hidden=false;render()}
    catch(err){$('partnerPrinterError').textContent=err.message;$('partnerPrinterError').hidden=false}finally{button.disabled=false}
  });
  window.addEventListener('partner:data',render);window.addEventListener('production:change',render);render();
});