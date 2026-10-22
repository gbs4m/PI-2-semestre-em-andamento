(function(){
  'use strict';
  const SESSION='aacd3d_partner_session';
  const REMEMBER='aacd3d_partner_remember';
  const ACCOUNT={email:'parceiro@aacd3d.com',name:'Equipe Conecta Saúde',company:'Conecta Saúde',partnerId:'parceiro-demo'};
  // Keep a readable pending status compatible with the unchanged employee tables.
  const PENDING='Aguardando análise';
  const TYPES=['Prótese de mão','Membro superior','Membro inferior','Órtese','Componente personalizado','Protótipo','Outro'];
  const DEMO={id:'demo-protese-mao',name:'protese-mao.stl',ext:'stl',size:141484,origin:'demo',path:'assets/models/protese-mao-demo.stl',label:'Prótese de mão personalizada'};
  const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||'null')||fallback}catch{return fallback}};
  const orders=()=>read('aacd3d_orders',[]).map(APP.presentOrder);
  const clean=(value,max=160)=>String(value||'').trim().slice(0,max);
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function session(){
    try{
      const data=JSON.parse(sessionStorage.getItem(SESSION)||localStorage.getItem(REMEMBER)||'null');
      return data?.email===ACCOUNT.email&&Number(data.expires)>Date.now()?{...ACCOUNT,expires:data.expires}:null;
    }catch{return null}
  }
  function employee(){
    return localStorage.getItem('aacdLoggedIn')==='true'&&!!localStorage.getItem('aacdSession')&&localStorage.getItem('aacdUserEmail')==='gabriel@aacd3d.com'&&Number(localStorage.getItem('aacdSessionExpires'))>Date.now();
  }
  const reviewing=()=>new URLSearchParams(location.search).get('review')==='1'||location.pathname.endsWith('/partner-review.html');
  const reviewer=()=>reviewing()&&employee();
  function requirePartner(){if(session())return true;location.replace('login.html?perfil=parceiro'+(location.pathname.endsWith('/partner-tracking.html')?'&destino=acompanhamento':''));return false}
  function requireEmployee(){if(employee())return true;location.replace('login.html?perfil=funcionario&destino='+(location.pathname.endsWith('/tracking.html')?'acompanhamento':'parceiros'));return false}
  let dbPromise;
  function database(){
    if(!dbPromise)dbPromise=APP.ready.then(()=>new Promise((resolve,reject)=>{
      const request=indexedDB.open('aacd3d_files_db',1);
      request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('models')){const store=request.result.createObjectStore('models',{keyPath:'id'});store.createIndex('createdAt','createdAt')}};
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>{dbPromise=null;reject(request.error)};
    }));
    return dbPromise;
  }
  async function query(operation,value){
    const db=await database();
    return new Promise((resolve,reject)=>{
      const transaction=db.transaction('models',['put','delete'].includes(operation)?'readwrite':'readonly');
      const request=transaction.objectStore('models')[operation](value);
      transaction.oncomplete=()=>resolve(request.result);
      transaction.onerror=()=>reject(transaction.error);
      transaction.onabort=()=>reject(transaction.error||new Error('Operação de arquivo cancelada.'));
    });
  }
  function canRead(record){return !!record&&(reviewer()||(!!session()&&(record.id===DEMO.id||record.ownerId===ACCOUNT.partnerId)))}
  const models={
    demo:DEMO,
    async list(){if(!session()&&!reviewer())throw new Error('Entre na sua conta.');return (await query('getAll')).filter(canRead)},
    async get(id){const record=id===DEMO.id?{...DEMO}:await query('get',id);return canRead(record)?record:null},
    async upload(file){
      if(!session()||reviewing())throw new Error('Entre como parceiro para enviar um modelo.');
      const ext=(file?.name?.split('.').pop()||'').toLowerCase();
      if(!['stl','obj','3mf'].includes(ext))throw new Error('Use um arquivo STL, OBJ ou 3MF.');
      if(!file.size||file.size>50*1024*1024)throw new Error('Envie um arquivo não vazio de até 50 MB.');
      const record={id:crypto.randomUUID(),ownerId:ACCOUNT.partnerId,name:file.name,ext,size:file.size,createdAt:new Date().toISOString(),origin:'upload',blob:file};
      await query('put',record);return record;
    },
    async remove(id){
      const record=await models.get(id);
      if(!session()||reviewing()||!record||record.id===DEMO.id||record.ownerId!==ACCOUNT.partnerId)throw new Error('Este modelo não pode ser excluído.');
      if(orders().some(o=>o.modelId===id))throw new Error('Este modelo está vinculado a uma solicitação e precisa ser mantido.');
      await query('delete',id);
    }
  };
  const portal={
    account:ACCOUNT,pending:PENDING,session,employee,reviewing,reviewer,requirePartner,requireEmployee,escape,models,
    login(email,password,remember){
      if(clean(email).toLowerCase()!==ACCOUNT.email||password!=='Parceiro@2026')throw new Error('E-mail ou senha incorretos. Confira seus dados de acesso.');
      const data={email:ACCOUNT.email,expires:Date.now()+(remember?7*24:8)*60*60*1000};
      sessionStorage.setItem(SESSION,JSON.stringify(data));
      if(remember)localStorage.setItem(REMEMBER,JSON.stringify(data));else localStorage.removeItem(REMEMBER);
      return session();
    },
    logout(){sessionStorage.removeItem(SESSION);localStorage.removeItem(REMEMBER);sessionStorage.removeItem('aacd3d_partner_model');location.replace('login.html?perfil=parceiro')},
    ownOrders(){return session()?orders().filter(o=>o.partnerId===ACCOUNT.partnerId):[]},
    employeeOrders(){if(!employee())return [];return orders().filter(o=>o.source==='partner')},
    async submit(data){
      if(!session())throw new Error('Sua sessão expirou. Entre novamente.');
      const item=clean(data.item),type=clean(data.type),quantity=Number(data.quantity);
      if(!item||!type||!Number.isInteger(quantity)||quantity<1||quantity>100)throw new Error('Preencha o item, o tipo e uma quantidade de 1 a 100.');
      if(!TYPES.includes(type))throw new Error('Escolha um tipo de item válido.');
      const model=await models.get(data.modelId);
      if(!model)throw new Error('Selecione um modelo 3D da sua biblioteca.');
      if(!session())throw new Error('Sua sessão expirou. Entre novamente.');
      return PRODUCTION.submitPartner({item,type,quantity,reference:clean(data.reference),description:clean(data.description,2000),model});
    },
    async enqueue(id,printerId){
      if(!employee())throw new Error('Esta ação é exclusiva do funcionário.');
      return PRODUCTION.approvePartner(id,printerId);
    },
    label(status){return ({queue:'Na fila',production:'Em produção',done:'Concluído'})[status]||status},
    badge(status){return status===PENDING?'partner-status-pending':status==='queue'?'status-queue':status==='done'?'status-online':'status-busy'},
    shell(){
      if(!requirePartner())return false;
      document.querySelectorAll('[data-partner-company]').forEach(el=>el.textContent=ACCOUNT.company);
      document.querySelectorAll('[data-partner-logout]').forEach(el=>el.addEventListener('click',portal.logout));
      document.body.classList.add('partner-ready');return true;
    }
  };
  window.PARTNER=portal;
})();
