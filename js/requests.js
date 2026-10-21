document.addEventListener('DOMContentLoaded',()=>{
  if(document.body.dataset.page!=='new-request')return;
  const panels=[...document.querySelectorAll('.wizard-panel')],steps=[...document.querySelectorAll('.wizard-step')];let current=0;let fileData=null;let selectedPrinter=null;
  try{
    const selectedModel=JSON.parse(localStorage.getItem('aacd3d_selected_model')||'null');
    if(selectedModel?.name){
      fileData={name:selectedModel.name,size:Number(selectedModel.size)||0,fromLibrary:true};
      document.getElementById('fileName').textContent=fileData.name;
      document.getElementById('fileSize').textContent=APP.formatBytes(fileData.size)+' • selecionado em Arquivos 3D';
      document.getElementById('fileCard').classList.add('visible');
    }
  }catch(e){}
  const show=i=>{current=i;panels.forEach((p,n)=>p.classList.toggle('active',n===i));steps.forEach((s,n)=>{s.classList.toggle('active',n===i);s.classList.toggle('done',n<i)});window.scrollTo({top:0,behavior:'smooth'})};
  document.querySelectorAll('[data-next]').forEach(btn=>btn.addEventListener('click',()=>{
    if(current===0){const patient=document.getElementById('patient').value.trim(),type=document.getElementById('type').value;if(!patient||!type){APP.toast('Preencha o nome do paciente e o tipo de prótese.','error');return}}
    if(current===1&&!fileData){APP.toast('Selecione um arquivo 3D para continuar.','error');return}
    if(current===2&&!selectedPrinter){APP.toast('Selecione uma impressora disponível.','error');return}
    if(current===2)fillReview();show(Math.min(3,current+1));
  }));
  document.querySelectorAll('[data-back]').forEach(btn=>btn.addEventListener('click',()=>show(Math.max(0,current-1))));
  const drop=document.getElementById('dropzone'),input=document.getElementById('modelFile');
  drop.addEventListener('click',()=>input.click());drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('dragover')});drop.addEventListener('dragleave',()=>drop.classList.remove('dragover'));drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('dragover');handleFile(e.dataTransfer.files[0])});input.addEventListener('change',()=>handleFile(input.files[0]));
  function handleFile(file){if(!file)return;const ext=file.name.split('.').pop().toLowerCase();if(!['stl','obj','3mf'].includes(ext)){APP.toast('Use arquivos .STL, .OBJ ou .3MF.','error');return}if(file.size>50*1024*1024){APP.toast('O arquivo deve ter no máximo 50 MB.','error');return}fileData={name:file.name,size:file.size};document.getElementById('fileName').textContent=file.name;document.getElementById('fileSize').textContent=APP.formatBytes(file.size);document.getElementById('fileCard').classList.add('visible');localStorage.removeItem('aacd3d_selected_model')}
  document.getElementById('removeFile').addEventListener('click',()=>{fileData=null;input.value='';localStorage.removeItem('aacd3d_selected_model');document.getElementById('fileCard').classList.remove('visible')});
  document.getElementById('replaceFile').addEventListener('click',()=>input.click());
  const online=APP.getPrinters().filter(p=>p.status==='online');const printerList=document.getElementById('requestPrinters');printerList.innerHTML=online.map(p=>`<label class="radio-card" data-pcard="${p.id}"><div><strong>${p.name}</strong><div style="color:var(--muted);font-size:.88rem;margin-top:4px">${p.material} • ${p.availability}</div></div><input type="radio" name="printer" value="${p.id}"></label>`).join('');
  printerList.addEventListener('change',e=>{selectedPrinter=Number(e.target.value);document.querySelectorAll('[data-pcard]').forEach(c=>c.classList.toggle('selected',Number(c.dataset.pcard)===selectedPrinter))});
  function fillReview(){const p=APP.getPrinterById(selectedPrinter);const rows={reviewPatient:document.getElementById('patient').value,reviewType:document.getElementById('type').value,reviewDescription:document.getElementById('description').value||'—',reviewFile:fileData.name,reviewPrinter:p.name,reviewMaterial:p.material};Object.entries(rows).forEach(([id,v])=>document.getElementById(id).textContent=v)}
  document.getElementById('submitRequest').addEventListener('click',e=>{const btn=e.currentTarget;btn.disabled=true;btn.textContent='Enviando...';setTimeout(()=>{const p=APP.getPrinterById(selectedPrinter);const id=APP.nextOrderId();const order={id,patient:document.getElementById('patient').value.trim(),type:document.getElementById('type').value,description:document.getElementById('description').value.trim(),printerId:selectedPrinter,date:new Date().toLocaleDateString('pt-BR'),status:'queue',progress:0,file:fileData.name,material:p.material,estimate:'7h 45min'};const orders=APP.getOrders();orders.unshift(order);APP.saveOrders(orders);localStorage.setItem('aacd3d_selectedOrder',id);localStorage.removeItem('aacd3d_selected_model');document.getElementById('successOrder').textContent='#'+id;document.getElementById('successModal').classList.add('open');btn.disabled=false;btn.textContent='ENVIAR PARA PRODUÇÃO'},900)});
  document.getElementById('goOrders').addEventListener('click',()=>location.href='orders.html');
});
