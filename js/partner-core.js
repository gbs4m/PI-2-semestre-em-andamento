(function(){
  'use strict';
  const SESSION='aacd3d_partner_session';
  const REMEMBER='aacd3d_partner_remember';
  const ACCOUNTS='aacd3d_partner_accounts',PRINTERS='aacd3d_partner_printers',PRESENCE='aacd3d_partner_presence';
  const NETWORK=[
    {id:'network-01',name:'Marina Costa',company:'Forma Assistiva',city:'São Paulo, SP',role:'Engenheira de produto',color:'#9b2544'},
    {id:'network-02',name:'Lucas Almeida',company:'Nexo 3D',city:'Campinas, SP',role:'Coordenador de impressão',color:'#315b70'},
    {id:'network-03',name:'Camila Ribeiro',company:'Movva Tecnologia',city:'Santos, SP',role:'Designer de produto',color:'#7a5d3a'},
    {id:'network-04',name:'Rafael Santos',company:'Órbita Ortopedia',city:'Curitiba, PR',role:'Especialista em próteses',color:'#4c6b56'},
    {id:'network-05',name:'Beatriz Lima',company:'Forma Assistiva',city:'São Paulo, SP',role:'Coordenadora de parcerias',color:'#655480'},
    {id:'network-06',name:'Pedro Oliveira',company:'Impulso Digital',city:'São Carlos, SP',role:'Técnico de manufatura',color:'#996044'},
    {id:'network-07',name:'Ana Martins',company:'Vértice Soluções',city:'Belo Horizonte, MG',role:'Engenheira de aplicação',color:'#376b68'},
    {id:'network-08',name:'Gustavo Rocha',company:'Nexo 3D',city:'Campinas, SP',role:'Analista de produção',color:'#696075'}
  ];
  // Keep a readable pending status compatible with the unchanged employee tables.
  const PENDING='Aguardando análise';
  const TYPES=['Prótese de mão','Membro superior','Membro inferior','Órtese','Componente personalizado','Protótipo','Outro'];
  const DEMO={id:'demo-protese-mao',name:'protese-mao.stl',ext:'stl',size:141484,origin:'demo',path:'assets/models/protese-mao-demo.stl',label:'Prótese de mão personalizada'};
  const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||'null')||fallback}catch{return fallback}};
  const orders=()=>read('aacd3d_orders',[]).map(APP.presentOrder);
  const clean=(value,max=160)=>String(value||'').trim().slice(0,max);
  const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const accounts=()=>read(ACCOUNTS,[]);
  const publicAccount=({passwordHash,salt,...account})=>account;
  const notify=()=>{window.dispatchEvent(new Event('partner:data'))};
  const locked=run=>window.navigator?.locks?.request?window.navigator.locks.request('aacd3d-partner-accounts',run):run();
  async function passwordHash(password,salt){
    const bytes=value=>Uint8Array.from(value,c=>c.charCodeAt(0));
    const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
    const bits=await crypto.subtle.deriveBits({name:'PBKDF2',salt:bytes(salt),iterations:120000,hash:'SHA-256'},key,256);
    return Array.from(new Uint8Array(bits),byte=>byte.toString(16).padStart(2,'0')).join('');
  }
  async function logoData(file){
    if(!file||!file.size||file.size>1024*1024)throw new Error('Selecione uma logo PNG, JPEG ou WebP de até 1 MB.');
    const bytes=new Uint8Array(await file.arrayBuffer());
    const png=bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71;
    const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
    const webp=String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
    if(!png&&!jpeg&&!webp)throw new Error('Use uma imagem PNG, JPEG ou WebP para a logo.');
    let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.slice(i,i+8192));
    return 'data:image/'+(png?'png':jpeg?'jpeg':'webp')+';base64,'+btoa(binary);
  }
  function touchPresence(){
    const account=session();if(!account)return;
    const data=JSON.parse(sessionStorage.getItem(SESSION)||localStorage.getItem(REMEMBER)||'null');
    const presence=read(PRESENCE,{}),now=Date.now();
    Object.keys(presence).forEach(key=>{if(presence[key].expires<=now||now-presence[key].lastSeen>90000)delete presence[key]});
    presence[data.token]={partnerId:account.partnerId,lastSeen:now,expires:data.expires};
    localStorage.setItem(PRESENCE,JSON.stringify(presence));notify();
  }
  function leavePresence(){
    const data=readSession(),presence=read(PRESENCE,{});
    if(data?.token&&presence[data.token]){delete presence[data.token];localStorage.setItem(PRESENCE,JSON.stringify(presence))}
  }
  function readSession(){try{return JSON.parse(sessionStorage.getItem(SESSION)||localStorage.getItem(REMEMBER)||'null')}catch{return null}}
  function startSession(account,remember=false){
    leavePresence();
    const data={partnerId:account.partnerId,email:account.email,token:crypto.randomUUID(),expires:Date.now()+(remember?7*24:8)*60*60*1000};
    sessionStorage.setItem(SESSION,JSON.stringify(data));
    if(remember)localStorage.setItem(REMEMBER,JSON.stringify(data));else localStorage.removeItem(REMEMBER);
    sessionStorage.removeItem('aacd3d_partner_model');sessionStorage.removeItem('aacd3d_partner_draft');
    touchPresence();return session();
  }
  function session(){
    try{
      const data=JSON.parse(sessionStorage.getItem(SESSION)||localStorage.getItem(REMEMBER)||'null');
      const account=accounts().find(account=>account.partnerId===data?.partnerId&&account.email===data?.email);
      return account&&data?.token&&Number(data.expires)>Date.now()?{...publicAccount(account),expires:data.expires}:null;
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
  function canRead(record){return !!record&&(reviewer()||(!!session()&&(APP.library.some(model=>model.id===record.id)||record.ownerId===session()?.partnerId)))}
  const models={
    demo:DEMO,library:APP.library,
    async list(){if(!session()&&!reviewer())throw new Error('Entre na sua conta.');return (await query('getAll')).filter(canRead)},
    async get(id){const record=APP.library.find(model=>model.id===id)||await query('get',id);return canRead(record)?record:null},
    async upload(file){
      if(!session()||reviewing())throw new Error('Entre como parceiro para enviar um modelo.');
      const ext=(file?.name?.split('.').pop()||'').toLowerCase();
      if(!['stl','obj','3mf'].includes(ext))throw new Error('Use um arquivo STL, OBJ ou 3MF.');
      if(!file.size||file.size>50*1024*1024)throw new Error('Envie um arquivo não vazio de até 50 MB.');
      const record={id:crypto.randomUUID(),ownerId:session()?.partnerId,name:file.name,ext,size:file.size,createdAt:new Date().toISOString(),origin:'upload',blob:file};
      await query('put',record);return record;
    },
    async remove(id){
      const record=await models.get(id);
      if(!session()||reviewing()||!record||APP.library.some(model=>model.id===record.id)||record.ownerId!==session()?.partnerId)throw new Error('Este modelo não pode ser excluído.');
      if(orders().some(o=>o.modelId===id))throw new Error('Este modelo está vinculado a uma solicitação e precisa ser mantido.');
      await query('delete',id);
    }
  };
  const portal={
    get account(){return session()},pending:PENDING,session,employee,reviewing,reviewer,requirePartner,requireEmployee,escape,models,
    async register({name,company,email,password,logo}){
      name=clean(name,100);company=clean(company||name,100);email=clean(email).toLowerCase();
      if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof password!=='string'||password.length<6)throw new Error('Informe nome, e-mail válido e senha com pelo menos 6 caracteres.');
      if(email==='gabriel@aacd3d.com')throw new Error('Use o e-mail da sua empresa parceira.');
      const image=await logoData(logo),salt=crypto.randomUUID();
      const hash=await passwordHash(password,salt);
      return locked(()=>{
        const records=accounts();if(records.some(account=>account.email===email))throw new Error('Este e-mail já está cadastrado. Entre na sua conta.');
        const account={partnerId:crypto.randomUUID(),name,company,email,logo:image,salt,passwordHash:hash,createdAt:new Date().toISOString()};
        localStorage.setItem(ACCOUNTS,JSON.stringify([...records,account]));
        const result=startSession(account);notify();return result;
      });
    },
    async login(email,password,remember){
      const account=accounts().find(account=>account.email===clean(email).toLowerCase());
      if(!account||await passwordHash(password,account.salt)!==account.passwordHash)throw new Error('E-mail ou senha incorretos. Confira seus dados de acesso.');
      return startSession(account,remember);
    },
    touchPresence,
    onlinePeople(){
      if(!employee()&&!session())return [];
      const now=Date.now(),presence=Object.values(read(PRESENCE,{}));
      const connected=accounts().filter(account=>presence.some(p=>p.partnerId===account.partnerId&&p.expires>now&&now-p.lastSeen<=90000));
      return [...NETWORK.map(person=>({...person,online:true})),...connected.map(account=>({id:account.partnerId,name:account.name,company:account.company,logo:account.logo,role:'Parceiro da rede',city:'Conectado ao portal',online:true,color:'#9b2544'}))];
    },
    companies(){return employee()?accounts().map(publicAccount):[]},
    company(id){const account=accounts().find(a=>a.partnerId===id);return account&&(employee()||session()?.partnerId===id)?publicAccount(account):null},
    companyMarkup(id){const account=portal.company(id);return account?`<span class="partner-company-identity"><img class="partner-company-logo" src="${escape(account.logo)}" alt="Logo de ${escape(account.company)}"><strong>${escape(account.company)}</strong></span>`:''},
    partnerPrinters(){const account=session();if(!account)throw new Error('Entre como parceiro.');return read(PRINTERS,[]).filter(p=>p.partnerId===account.partnerId)},
    employeePrinters(){return employee()?read(PRINTERS,[]):[]},
    async registerPrinter({name,model,material}){
      const account=session();if(!account)throw new Error('Entre como parceiro.');
      name=clean(name,100);model=clean(model,100);material=clean(material,100);
      if(!name||!model||!material)throw new Error('Preencha nome, modelo e material da impressora.');
      return locked(()=>{
        if(session()?.partnerId!==account.partnerId)throw new Error('Sua sessão expirou. Entre novamente.');
        const records=read(PRINTERS,[]);
        if(records.some(p=>p.partnerId===account.partnerId&&p.name.toLowerCase()===name.toLowerCase()))throw new Error('Já existe uma impressora com esse nome.');
        const printer={id:crypto.randomUUID(),partnerId:account.partnerId,company:account.company,name,model,material,createdAt:new Date().toISOString()};
        localStorage.setItem(PRINTERS,JSON.stringify([...records,printer]));notify();return printer;
      });
    },
    logout(){leavePresence();sessionStorage.removeItem(SESSION);localStorage.removeItem(REMEMBER);sessionStorage.removeItem('aacd3d_partner_model');notify();location.replace('login.html?perfil=parceiro')},
    ownOrders(){return session()?orders().filter(o=>o.partnerId===session()?.partnerId):[]},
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
      document.querySelectorAll('[data-partner-logo]').forEach(el=>{el.src=session().logo;el.alt='Logo de '+session().company});
      document.querySelectorAll('[data-partner-name]').forEach(el=>el.textContent=session().name);
      document.querySelectorAll('[data-partner-company]').forEach(el=>el.textContent=session().company);
      document.querySelectorAll('[data-partner-logout]').forEach(el=>el.addEventListener('click',portal.logout));
      document.body.classList.add('partner-ready');return true;
    }
  };
  window.PARTNER=portal;
  document.addEventListener('DOMContentLoaded',()=>{
    if(!document.body.classList.contains('partner-page'))return;
    touchPresence();setInterval(()=>{try{touchPresence()}catch(error){console.error('Falha ao atualizar conexão.',error)}},25000);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)touchPresence()});
  });
  window.addEventListener('storage',event=>{if([ACCOUNTS,PRINTERS,PRESENCE].includes(event.key))notify()});
})();
