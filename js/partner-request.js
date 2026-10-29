document.addEventListener('DOMContentLoaded',async()=>{
  if(!PARTNER.shell())return;
  const form=document.getElementById('partnerRequestForm'),model=document.getElementById('partnerModel'),error=document.getElementById('partnerRequestError'),button=document.getElementById('partnerSubmit');
  const draftKey='aacd3d_partner_draft';
  const fields=['item','type','quantity','reference','description'];
  try{const draft=JSON.parse(sessionStorage.getItem(draftKey)||'{}');fields.forEach(name=>{if(draft[name]!==undefined)form.elements[name].value=draft[name]})}catch{}
  form.addEventListener('input',()=>{const draft=Object.fromEntries(fields.map(name=>[name,form.elements[name].value]));sessionStorage.setItem(draftKey,JSON.stringify(draft))});
  function updatePreview(){document.getElementById('partnerPreview').href='partner-files.html?model='+encodeURIComponent(model.value)}
  model.addEventListener('change',()=>{sessionStorage.setItem('aacd3d_partner_model',model.value);updatePreview()});
  try{
    const records=[...PARTNER.models.library,...await PARTNER.models.list()];
    model.innerHTML=records.map(record=>`<option value="${PARTNER.escape(record.id)}">${PARTNER.escape(record.name)}${record.origin==='demo'?' · biblioteca':''}</option>`).join('');
    const selected=sessionStorage.getItem('aacd3d_partner_model');if(records.some(record=>record.id===selected))model.value=selected;
    model.disabled=false;button.disabled=false;updatePreview();
  }catch(err){error.textContent='Não foi possível abrir a biblioteca de modelos. Recarregue a página para tentar novamente.';error.hidden=false}
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(button.disabled)return;button.disabled=true;button.textContent='Enviando...';error.hidden=true;
    try{
      const data=Object.fromEntries(new FormData(form));const order=await PARTNER.submit(data);
      sessionStorage.removeItem(draftKey);sessionStorage.removeItem('aacd3d_partner_model');
      document.getElementById('partnerRequestContent').hidden=true;document.getElementById('partnerSuccessId').textContent='#'+order.id;
      document.getElementById('partnerRequestSuccess').hidden=false;window.scrollTo({top:0,behavior:document.body.classList.contains('reduced-motion')?'auto':'smooth'});
    }catch(err){error.textContent=err.message;error.hidden=false;button.disabled=false;button.textContent='Enviar para análise →'}
  });
});
