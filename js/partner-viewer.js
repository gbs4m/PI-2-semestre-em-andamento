import * as THREE from 'three';
import { OrbitControls } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/controls/OrbitControls.js';
import { STLLoader } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/OBJLoader.js';
import { ThreeMFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.180.0/examples/jsm/loaders/3MFLoader.js';

const DEMO=PARTNER.models.demo;
let selectedRecord=DEMO;
let loadedRecordId=null;
let loadVersion=0;
let scene,camera,renderer,controls,modelRoot,grid,resizeObserver;
let reducedMotion=!!window.ACCESSIBILITY?.preferences().reduced;
let wireframe=false,autoRotate=!reducedMotion,gridVisible=true,rotationBeforeReduction=true;
const $=id=>document.getElementById(id);
function applyMotionPreference(reduced){
  if(reduced&&!reducedMotion)rotationBeforeReduction=autoRotate;
  if(!reduced&&reducedMotion)autoRotate=rotationBeforeReduction;
  reducedMotion=reduced;if(reduced)autoRotate=false;
  if(controls){controls.autoRotate=autoRotate;controls.enableDamping=!reduced}
  const button=$('rotateBtn');if(!button)return;
  button.disabled=reduced;button.classList.toggle('active',autoRotate);button.setAttribute('aria-pressed',String(autoRotate));
  button.title=reduced?'Rotação automática desativada em Reduzir movimentos':'Rotação automática';
}
window.addEventListener('aacd:accessibility',event=>applyMotionPreference(event.detail.reduced));

function openDB(){return Promise.resolve()}
function dbPut(record){return PARTNER.models.upload(record.blob).then(saved=>Object.assign(record,saved))}
function dbDelete(id){return PARTNER.models.remove(id)}
function dbGet(id){return PARTNER.models.get(id)}
function dbAll(){return PARTNER.models.list()}

function escapeHTML(value=''){return String(value).replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]))}
function formatDate(iso){try{return new Intl.DateTimeFormat('pt-BR',{day:'2-digit',month:'short',year:'numeric'}).format(new Date(iso))}catch{return 'Hoje'}}
function fileExt(name){return (name.split('.').pop()||'').toLowerCase()}
function formatBytes(bytes){return window.APP?.formatBytes(bytes)||`${Math.round(bytes/1024)} KB`}

function initViewer(){
  const canvas=$('modelCanvas');
  const stage=$('viewerStage');
  scene=new THREE.Scene();
  scene.background=new THREE.Color(0x101318);
  scene.fog=new THREE.Fog(0x101318,500,1200);

  camera=new THREE.PerspectiveCamera(38,1,0.1,5000);
  camera.position.set(180,150,230);

  renderer=new THREE.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,2));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;

  controls=new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=!reducedMotion;
  controls.dampingFactor=.075;
  controls.minDistance=35;
  controls.maxDistance=1200;
  controls.autoRotate=autoRotate;
  controls.autoRotateSpeed=1.25;

  scene.add(new THREE.HemisphereLight(0xf7fbff,0x2a1821,2.5));
  const key=new THREE.DirectionalLight(0xffffff,3.2);key.position.set(180,260,200);key.castShadow=true;scene.add(key);
  const rim=new THREE.DirectionalLight(0xd61542,2.1);rim.position.set(-180,80,-160);scene.add(rim);
  const warm=new THREE.PointLight(0xffa92e,18,650);warm.position.set(80,-40,100);scene.add(warm);

  grid=new THREE.GridHelper(500,20,0x4c5664,0x252b33);grid.position.y=-90;scene.add(grid);

  modelRoot=new THREE.Group();scene.add(modelRoot);

  const resize=()=>{
    const rect=stage.getBoundingClientRect();
    const width=Math.max(1,rect.width),height=Math.max(1,rect.height);
    renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();
  };
  resize();
  resizeObserver=new ResizeObserver(resize);resizeObserver.observe(stage);

  const animate=()=>{requestAnimationFrame(animate);controls.autoRotate=autoRotate;controls.update();renderer.render(scene,camera)};
  animate();
}

function clearModel(){
  while(modelRoot.children.length){
    const child=modelRoot.children[0];
    modelRoot.remove(child);
    child.traverse?.(o=>{
      if(o.geometry)o.geometry.dispose?.();
      if(o.material){const mats=Array.isArray(o.material)?o.material:[o.material];mats.forEach(m=>m.dispose?.())}
    });
  }
}

function materialForModel(){return new THREE.MeshPhysicalMaterial({color:0xd71945,metalness:.08,roughness:.34,clearcoat:.28,clearcoatRoughness:.35,side:THREE.DoubleSide,wireframe})}
function applyMaterial(object){object.traverse(o=>{if(o.isMesh){o.material=materialForModel();o.castShadow=true;o.receiveShadow=true}})}

function normalizeAndFit(object){
  const box=new THREE.Box3().setFromObject(object);
  const size=new THREE.Vector3();const center=new THREE.Vector3();box.getSize(size);box.getCenter(center);
  object.position.sub(center);
  const maxDim=Math.max(size.x,size.y,size.z)||1;
  const target=190;
  const scale=target/maxDim;object.scale.setScalar(scale);
  object.rotation.x=-Math.PI/2;
  object.updateMatrixWorld(true);

  const normalizedBox=new THREE.Box3().setFromObject(object);
  const normalizedSize=new THREE.Vector3();normalizedBox.getSize(normalizedSize);
  const normalizedCenter=new THREE.Vector3();normalizedBox.getCenter(normalizedCenter);
  object.position.sub(normalizedCenter);
  object.position.y+=8;
  object.updateMatrixWorld(true);

  const originalDims=[size.x,size.y,size.z].map(v=>Math.abs(v));
  $('metricDimensions').textContent=originalDims.every(Number.isFinite)?`${originalDims[0].toFixed(1)} × ${originalDims[1].toFixed(1)} × ${originalDims[2].toFixed(1)} mm`:'—';
  let triangles=0;object.traverse(o=>{if(o.isMesh&&o.geometry){const g=o.geometry;triangles+=g.index?g.index.count/3:(g.attributes.position?.count||0)/3}});
  $('metricTriangles').textContent=Math.round(triangles).toLocaleString('pt-BR');

  fitCamera();
}

function fitCamera(){
  if(!modelRoot.children.length)return;
  const box=new THREE.Box3().setFromObject(modelRoot);const size=new THREE.Vector3();const center=new THREE.Vector3();box.getSize(size);box.getCenter(center);
  const maxSize=Math.max(size.x,size.y,size.z)||180;
  const fov=THREE.MathUtils.degToRad(camera.fov);let distance=maxSize/(2*Math.tan(fov/2));distance*=1.8;
  camera.position.set(center.x+distance*.72,center.y+distance*.55,center.z+distance);
  camera.near=Math.max(.1,distance/100);camera.far=distance*20;camera.updateProjectionMatrix();
  controls.target.copy(center);controls.update();controls.saveState();
}

async function parseRecord(record){
  let buffer;
  if(record.origin==='demo'){
    const res=await fetch(record.path);if(!res.ok)throw new Error('Não foi possível abrir o modelo da biblioteca.');buffer=await res.arrayBuffer();
  }else{
    const stored=record.blob?record:await dbGet(record.id);if(!stored?.blob)throw new Error('O arquivo não está mais disponível.');buffer=await stored.blob.arrayBuffer();
  }
  const ext=record.ext||fileExt(record.name);
  if(ext==='stl'){
    const geometry=new STLLoader().parse(buffer);geometry.computeVertexNormals();
    return new THREE.Mesh(geometry,materialForModel());
  }
  if(ext==='obj'){
    const text=new TextDecoder().decode(buffer);const obj=new OBJLoader().parse(text);applyMaterial(obj);return obj;
  }
  if(ext==='3mf'){
    const group=new ThreeMFLoader().parse(buffer);applyMaterial(group);return group;
  }
  throw new Error('Formato não compatível com o visualizador.');
}

async function loadRecord(record){
  const version=++loadVersion;
  loadedRecordId=null;
  $('sendProductionBtn').disabled=true;
  $('metricDimensions').textContent='?';$('metricTriangles').textContent='?';
  selectedRecord=record;
  updateInspector(record);
  $('viewerLoader').classList.add('show');$('webglError').classList.remove('show');
  clearModel();
  try{
    const object=await parseRecord(record);
    if(version!==loadVersion){object.traverse(o=>{o.geometry?.dispose();if(o.material){const materials=Array.isArray(o.material)?o.material:[o.material];materials.forEach(m=>m.dispose())}});return}
    applyMaterial(object);modelRoot.add(object);normalizeAndFit(object);loadedRecordId=record.id;$('sendProductionBtn').disabled=false;
  }catch(err){
    console.error(err);$('webglError').classList.add('show');window.APP?.toast(err.message||'Não foi possível abrir o modelo.','error',4200);
  }finally{if(version===loadVersion)$('viewerLoader').classList.remove('show')}
}

function updateInspector(record){
  const ext=(record.ext||fileExt(record.name)).toUpperCase();
  $('viewerTitle').textContent=record.label||record.name.replace(/\.[^.]+$/,'').replace(/[-_]/g,' ');
  $('selectedExt').textContent=ext;
  $('selectedName').textContent=record.name;
  $('selectedMeta').textContent=record.origin==='demo'?'Modelo da biblioteca • pronto para visualização':'Modelo disponível para visualização';
  $('selectedOrigin').textContent=record.origin==='demo'?'Biblioteca AACD 3D':'Upload local';
  $('selectedSize').textContent=formatBytes(record.size||0);
  $('selectedDate').textContent=record.origin==='demo'?'Biblioteca AACD':formatDate(record.createdAt);
  $('metricFormat').textContent=ext;$('metricSize').textContent=formatBytes(record.size||0);
  $('deleteModelBtn').disabled=record.origin==='demo'||PARTNER.reviewing()||PARTNER.ownOrders().some(order=>order.modelId===record.id);
  document.querySelectorAll('.files3d-model-card').forEach(card=>card.classList.toggle('selected',card.dataset.id===record.id));
}

async function renderLibrary(filter=''){
  const uploads=await dbAll();
  const records=[...PARTNER.models.library,...uploads.sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt))];
  const q=filter.trim().toLowerCase();
  const shown=records.filter(r=>r.name.toLowerCase().includes(q));
  $('statModels').textContent=records.length;
  $('libraryEmpty').classList.toggle('show',shown.length===0);
  $('modelLibrary').innerHTML=shown.map((r,i)=>{
    const ext=(r.ext||fileExt(r.name)).toUpperCase();
    return `<button class="files3d-model-card ${r.id===selectedRecord.id?'selected':''}" data-id="${escapeHTML(r.id)}" type="button">
      <div class="files3d-model-preview"><div class="files3d-model-shape shape-${i%4}"><span></span><i></i><b></b></div><span class="files3d-ext-badge">${ext}</span></div>
      <div class="files3d-model-copy"><strong>${escapeHTML(r.label||r.name)}</strong><span>${formatBytes(r.size||0)} • ${r.origin==='demo'?'Biblioteca AACD':formatDate(r.createdAt)}</span></div>
      <span class="files3d-model-arrow">›</span>
    </button>`;
  }).join('');
  $('modelLibrary').querySelectorAll('.files3d-model-card').forEach(card=>card.addEventListener('click',async()=>{
    const id=card.dataset.id;const record=await dbGet(id);if(record)loadRecord(record);
  }));
}

async function handleUpload(file){
  if(!file)return;
  const ext=fileExt(file.name);
  if(!['stl','obj','3mf'].includes(ext)){window.APP.toast('Use arquivos STL, OBJ ou 3MF.','error');return}
  if(file.size>50*1024*1024){window.APP.toast('O arquivo deve ter no máximo 50 MB.','error');return}
  $('uploadFileName').textContent=file.name;$('uploadProgress').classList.add('show');$('uploadBar').style.width='10%';$('uploadPercent').textContent='10%';
  const id=(crypto.randomUUID?.()||`model-${Date.now()}`);
  const record={id,name:file.name,ext,size:file.size,createdAt:new Date().toISOString(),origin:'upload',blob:file};
  try{
    await new Promise(r=>setTimeout(r,180));$('uploadBar').style.width='55%';$('uploadPercent').textContent='55%';
    await dbPut(record);await new Promise(r=>setTimeout(r,180));$('uploadBar').style.width='100%';$('uploadPercent').textContent='100%';
    await renderLibrary();await loadRecord(record);window.APP.toast('Modelo 3D adicionado à biblioteca.','success');
    setTimeout(closeUpload,420);
  }catch(err){console.error(err);window.APP.toast('Não foi possível salvar o arquivo no navegador.','error')}
}

function openUpload(){ $('uploadModal').classList.add('open');$('uploadProgress').classList.remove('show');$('uploadBar').style.width='0';$('filesInput').value=''; }
function closeUpload(){ $('uploadModal').classList.remove('open'); }

async function downloadSelected(){
  if(selectedRecord.origin==='demo'){
    const a=document.createElement('a');a.href=selectedRecord.path;a.download=selectedRecord.name;document.body.appendChild(a);a.click();a.remove();return;
  }
  const record=await dbGet(selectedRecord.id);if(!record?.blob)return;
  const url=URL.createObjectURL(record.blob);const a=document.createElement('a');a.href=url;a.download=record.name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

async function deleteSelected(){
  if(selectedRecord.origin==='demo')return;
  if(!confirm(`Excluir ${selectedRecord.name} da biblioteca 3D?`))return;
  await dbDelete(selectedRecord.id);selectedRecord=DEMO;await renderLibrary();await loadRecord(DEMO);window.APP.toast('Modelo removido da biblioteca.','success');
}

function sendToProduction(){
  if(PARTNER.reviewing()){location.href='partner-review.html';return}
  if(!PARTNER.requirePartner()||loadedRecordId!==selectedRecord.id)return;
  sessionStorage.setItem('aacd3d_partner_model',selectedRecord.id);
  location.href='partner-request.html?modo=modelo';
}

function bindUI(){
  $('openUploadBtn').addEventListener('click',openUpload);$('libraryUploadBtn').addEventListener('click',openUpload);$('closeUploadBtn').addEventListener('click',closeUpload);
  $('uploadModal').addEventListener('click',e=>{if(e.target===$('uploadModal'))closeUpload()});
  const zone=$('filesDropzone'),input=$('filesInput');zone.addEventListener('click',()=>input.click());input.addEventListener('change',()=>handleUpload(input.files[0]));
  ['dragenter','dragover'].forEach(type=>zone.addEventListener(type,e=>{e.preventDefault();zone.classList.add('dragover')}));
  ['dragleave','drop'].forEach(type=>zone.addEventListener(type,e=>{e.preventDefault();zone.classList.remove('dragover')}));zone.addEventListener('drop',e=>handleUpload(e.dataTransfer.files[0]));
  $('modelSearch').addEventListener('input',e=>renderLibrary(e.target.value));
  $('fitBtn').addEventListener('click',fitCamera);
  $('wireBtn').addEventListener('click',e=>{wireframe=!wireframe;e.currentTarget.classList.toggle('active',wireframe);modelRoot.traverse(o=>{if(o.isMesh&&o.material)o.material.wireframe=wireframe})});
  $('rotateBtn').addEventListener('click',()=>{if(reducedMotion)return;autoRotate=!autoRotate;applyMotionPreference(false)});
  applyMotionPreference(!!window.ACCESSIBILITY?.preferences().reduced);
  $('gridBtn').addEventListener('click',e=>{gridVisible=!gridVisible;grid.visible=gridVisible;e.currentTarget.classList.toggle('active',gridVisible)});$('gridBtn').classList.add('active');
  $('sendProductionBtn').addEventListener('click',sendToProduction);$('downloadModelBtn').addEventListener('click',downloadSelected);$('deleteModelBtn').addEventListener('click',()=>deleteSelected().catch(error=>APP.toast(error.message,'error',4500)));
}

async function boot(){
  if(PARTNER.reviewing()){
    if(!PARTNER.requireEmployee())return;
    document.body.classList.add('partner-ready');
    $('partnerViewerNav').innerHTML='<a href="partner-review.html">Solicitações de parceiros</a><a href="dashboard.html">Painel do funcionário</a>';
    $('partnerViewerAccount').textContent='Equipe AACD · Análise de modelo';
    $('openUploadBtn').hidden=true;$('libraryUploadBtn').hidden=true;$('deleteModelBtn').hidden=true;
    $('sendProductionBtn').textContent='Voltar à análise →';
  }else if(!PARTNER.shell())return;
  try{
    await openDB();initViewer();bindUI();await renderLibrary();
    const id=new URLSearchParams(location.search).get('model')||DEMO.id;
    const record=await dbGet(id);
    if(!record){APP.toast('Modelo não encontrado ou indisponível para esta conta.','error',4500);await loadRecord(DEMO);return}
    await loadRecord(record);
  }catch(err){console.error(err);$('webglError')?.classList.add('show');window.APP?.toast('Não foi possível iniciar o visualizador 3D. Verifique a conexão e o suporte a WebGL.','error',5000)}
}

document.addEventListener('DOMContentLoaded',boot);
