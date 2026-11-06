document.addEventListener('DOMContentLoaded',async()=>{
  if(!PARTNER.shell())return;
  const $=id=>document.getElementById(id),form=$('partnerRequestForm'),model=$('partnerModel'),error=$('partnerRequestError'),button=$('partnerSubmit');
  const draftKey='aacd3d_partner_draft',fields=['item','type','quantity','reference','description'];
  const modes=[...form.querySelectorAll('[name=requestKind]')];
  let loaded=false,sending=false,draft={};
  try{draft=JSON.parse(sessionStorage.getItem(draftKey)||'{}');fields.forEach(name=>{if(draft[name]!==undefined)form.elements[name].value=draft[name]})}catch{}
  const requested=new URLSearchParams(location.search).get('modo');
  const initial=requested==='modelo'?'model':requested==='sugestao'?'suggestion':draft.requestKind||(sessionStorage.getItem('aacd3d_partner_model')?'model':'suggestion');
  modes.forEach(input=>input.checked=input.value===initial);
  const kind=()=>modes.find(input=>input.checked)?.value||'suggestion';
  function setMode(){
    const suggestion=kind()==='suggestion';
    $('partnerModelSection').hidden=suggestion;$('partnerSuggestionNote').hidden=!suggestion;
    model.required=!suggestion;model.disabled=suggestion||!loaded;
    $('partnerDescription').required=suggestion;$('partnerDescription').minLength=suggestion?10:0;
    $('partnerDescriptionLabel').textContent=suggestion?'Descreva sua necessidade *':'Observações para a equipe';
    button.disabled=sending||(!suggestion&&!loaded);button.textContent=sending?'Enviando...':suggestion?'Enviar sugestão →':'Enviar para análise →';
  }
  function saveDraft(){sessionStorage.setItem(draftKey,JSON.stringify({...Object.fromEntries(fields.map(name=>[name,form.elements[name].value])),requestKind:kind()}))}
  form.addEventListener('input',saveDraft);modes.forEach(input=>input.addEventListener('change',()=>{error.hidden=true;setMode();saveDraft()}));
  const updatePreview=()=>$('partnerPreview').href='partner-files.html?model='+encodeURIComponent(model.value);
  model.addEventListener('change',()=>{sessionStorage.setItem('aacd3d_partner_model',model.value);updatePreview()});setMode();
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(button.disabled||!form.reportValidity())return;sending=true;setMode();error.hidden=true;
    try{
      const data=Object.fromEntries(new FormData(form));data.requestKind=kind();
      const order=await PARTNER.submit(data);
      sessionStorage.removeItem(draftKey);sessionStorage.removeItem('aacd3d_partner_model');
      $('partnerRequestContent').hidden=true;$('partnerSuccessId').textContent='#'+order.id;
      $('partnerSuccessMessage').textContent=order.needsModel?'Sua sugestão foi recebida. O funcionário vai analisar a descrição, anexar o arquivo 3D e preparar a produção.':'A equipe vai conferir seu modelo e organizar a entrada na fila.';
      $('partnerRequestSuccess').hidden=false;window.scrollTo({top:0,behavior:document.body.classList.contains('reduced-motion')?'auto':'smooth'});
    }catch(err){error.textContent=err.message;error.hidden=false;sending=false;setMode()}
  });
  try{
    const records=[...PARTNER.models.library,...await PARTNER.models.list()];
    model.innerHTML=records.map(record=>`<option value="${PARTNER.escape(record.id)}">${PARTNER.escape(record.name)}${record.origin==='demo'?' · biblioteca':''}</option>`).join('');
    const selected=sessionStorage.getItem('aacd3d_partner_model');if(records.some(record=>record.id===selected))model.value=selected;
    loaded=records.length>0;updatePreview();setMode();
  }catch(err){if(kind()==='model'){error.textContent='Não foi possível abrir os modelos. Você pode enviar uma sugestão sem arquivo.';error.hidden=false}}
});
