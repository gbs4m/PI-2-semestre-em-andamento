document.addEventListener('DOMContentLoaded',()=>{
  if(document.body.dataset.page!=='new-request'||!APP.requireAuth())return;
  const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const panels=[...document.querySelectorAll('.wizard-panel')],steps=[...document.querySelectorAll('.wizard-step')];
  let current=0,fileData=null,selectedPrinter=null;
  const $=id=>document.getElementById(id);
  function showFile(){if(!fileData)return;$('fileName').textContent=fileData.name;$('fileSize').textContent=APP.formatBytes(fileData.size)+(fileData.fromLibrary?' · selecionado em Arquivos 3D':'');$('fileCard').classList.add('visible')}
  try{const model=JSON.parse(localStorage.getItem('aacd3d_selected_model')||'null');if(model?.name){fileData={id:model.id,name:model.name,size:Number(model.size)||0,fromLibrary:true};showFile()}}catch{}
  function show(index){current=index;panels.forEach((panel,n)=>panel.classList.toggle('active',n===index));steps.forEach((step,n)=>{step.classList.toggle('active',n===index);step.classList.toggle('done',n<index)});window.scrollTo({top:0,behavior:document.body.classList.contains('reduced-motion')?'auto':'smooth'})}
  document.querySelectorAll('[data-next]').forEach(button=>button.addEventListener('click',()=>{
    if(current===0&&(!$('patient').value.trim()||!$('type').value)){APP.toast('Preencha o nome do paciente e o tipo de prótese.','error');return}
    if(current===1&&!fileData){APP.toast('Selecione um arquivo 3D para continuar.','error');return}
    if(current===2&&!selectedPrinter){APP.toast('Selecione uma impressora para receber o pedido.','error');return}
    if(current===2)fillReview();show(Math.min(3,current+1));
  }));
  document.querySelectorAll('[data-back]').forEach(button=>button.addEventListener('click',()=>show(Math.max(0,current-1))));
  const drop=$('dropzone'),input=$('modelFile');
  function handleFile(file){
    if(!file)return;
    if(!['stl','obj','3mf'].includes(file.name.split('.').pop().toLowerCase())){APP.toast('Use arquivos STL, OBJ ou 3MF.','error');return}
    if(!file.size||file.size>50*1024*1024){APP.toast('Envie um arquivo não vazio de até 50 MB.','error');return}
    fileData={name:file.name,size:file.size};localStorage.removeItem('aacd3d_selected_model');showFile();
  }
  drop.addEventListener('click',()=>input.click());drop.addEventListener('dragover',event=>{event.preventDefault();drop.classList.add('dragover')});drop.addEventListener('dragleave',()=>drop.classList.remove('dragover'));
  drop.addEventListener('drop',event=>{event.preventDefault();drop.classList.remove('dragover');handleFile(event.dataTransfer.files[0])});input.addEventListener('change',()=>handleFile(input.files[0]));
  $('removeFile').addEventListener('click',()=>{fileData=null;input.value='';localStorage.removeItem('aacd3d_selected_model');$('fileCard').classList.remove('visible')});$('replaceFile').addEventListener('click',()=>input.click());
  const printers=APP.getPrinters().filter(printer=>printer.status!=='offline'),printerList=$('requestPrinters');
  printerList.innerHTML=printers.map(printer=>`<label class="radio-card" data-pcard="${printer.id}"><div><strong>${esc(printer.name)}</strong><div style="color:var(--muted);font-size:.88rem;margin-top:4px">${esc(printer.material)}${printer.company?' · '+esc(printer.company):''} · ${PRODUCTION.snapshot(printer.id).queue.length} na fila</div></div><input type="radio" name="printer" value="${printer.id}"></label>`).join('')||'<p>Nenhuma impressora disponível.</p>';
  printerList.addEventListener('change',event=>{selectedPrinter=String(event.target.value);document.querySelectorAll('[data-pcard]').forEach(card=>card.classList.toggle('selected',String(card.dataset.pcard)===selectedPrinter))});
  function fillReview(){const printer=APP.getPrinterById(selectedPrinter);const values={reviewPatient:$('patient').value,reviewType:$('type').value,reviewDescription:$('description').value||'—',reviewFile:fileData.name,reviewPrinter:printer.name,reviewMaterial:printer.material};Object.entries(values).forEach(([id,value])=>$(id).textContent=value)}
  $('submitRequest').addEventListener('click',async event=>{
    const button=event.currentTarget;if(button.disabled)return;button.disabled=true;button.textContent='Enviando...';
    try{
      const order=await PRODUCTION.submitEmployee({patient:$('patient').value,type:$('type').value,description:$('description').value.trim(),printerId:selectedPrinter,file:fileData?.name,modelId:fileData?.id});
      localStorage.setItem('aacd3d_selectedOrder',order.id);localStorage.removeItem('aacd3d_selected_model');$('successOrder').textContent='#'+order.id;$('successModal').classList.add('open');
    }catch(error){APP.toast(error.message,'error',4500);button.disabled=false;button.textContent='ENVIAR PARA PRODUÇÃO'}
  });
  $('goOrders').addEventListener('click',()=>location.href='orders.html');
});
