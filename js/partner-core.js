(function(){
  'use strict';
  const SESSION='aacd3d_partner_session';
  const REMEMBER='aacd3d_partner_remember';
  const ACCOUNTS='aacd3d_partner_accounts',PRINTERS='aacd3d_partner_printers',PRESENCE='aacd3d_partner_presence';
  const LOGOS=Object.freeze([
    {id:'usp',name:'USP',company:'Universidade de São Paulo',src:'assets/network/usp.svg',background:'#ffffff',category:'Universidade'},
    {id:'unicamp',name:'Unicamp',company:'Universidade Estadual de Campinas',src:'assets/network/unicamp.svg',background:'#ffffff',category:'Universidade'},
    {id:'ufabc',name:'UFABC',company:'Universidade Federal do ABC',src:'assets/network/ufabc.png',background:'#174c3c',category:'Universidade'},
    {id:'mackenzie',name:'Mackenzie',company:'Universidade Presbiteriana Mackenzie',src:'assets/network/mackenzie.svg',background:'#b31b34',category:'Universidade'},
    {id:'senai',name:'SENAI',company:'SENAI São Paulo',src:'assets/network/senai.svg',background:'#ffffff',category:'Educação e tecnologia'},
    {id:'bosch',name:'Bosch',company:'Bosch',src:'assets/network/bosch.svg',background:'#ffffff',category:'Empresa'},
    {id:'totvs',name:'TOTVS',company:'TOTVS',src:'assets/network/totvs.png',background:'#ffffff',category:'Empresa'},
    {id:'weg',name:'WEG',company:'WEG',src:'assets/network/weg.png',background:'#ffffff',category:'Empresa'}
  ].map(Object.freeze));
  const logoBackground=src=>LOGOS.find(logo=>logo.src===src)?.background||'#ffffff';
  const NETWORK=[
    {id:'network-01',name:'Marina Costa',logoPreset:'usp',city:'São Paulo, SP',role:'Pesquisa em tecnologia assistiva',color:'#1094ab'},
    {id:'network-02',name:'Lucas Almeida',logoPreset:'mackenzie',city:'Barueri, SP',role:'Engenharia e desenvolvimento de produto',color:'#bc1b32'},
    {id:'network-03',name:'Camila Ribeiro',logoPreset:'senai',city:'Sorocaba, SP',role:'Manufatura aditiva e prototipagem',color:'#ba2334'},
    {id:'network-04',name:'Rafael Santos',logoPreset:'bosch',city:'Campinas, SP',role:'Engenharia de aplicação',color:'#375e79'},
    {id:'network-05',name:'Beatriz Lima',logoPreset:'unicamp',city:'Campinas, SP',role:'Design de produtos acessíveis',color:'#88436b'},
    {id:'network-06',name:'Pedro Oliveira',logoPreset:'ufabc',city:'Santo André, SP',role:'Pesquisa em materiais e biomecânica',color:'#176b56'},
    {id:'network-07',name:'Ana Martins',logoPreset:'totvs',city:'Belo Horizonte, MG',role:'Integração de soluções digitais',color:'#007ba2'},
    {id:'network-08',name:'Gustavo Rocha',logoPreset:'weg',city:'Jaraguá do Sul, SC',role:'Automação e eficiência de produção',color:'#0b5fa0'}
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
  function registeredPeople(){
    const now=Date.now(),presence=Object.values(read(PRESENCE,{}));
    return accounts().map(account=>{
      const active=presence.filter(p=>p.partnerId===account.partnerId&&p.expires>now&&now-p.lastSeen<=90000);
      return {id:account.partnerId,name:account.name,company:account.company,logo:account.logo,logoBackground:logoBackground(account.logo),role:'Representante da organização',city:'Cadastro no Conecta Parceiros',category:'Organização cadastrada',online:active.length>0,illustrative:false,createdAt:account.createdAt,lastSeen:Math.max(0,...active.map(p=>p.lastSeen)),color:'#9b2544'};
    }).sort((a,b)=>Number(b.online)-Number(a.online)||(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0));
  }
  const notify=()=>{window.dispatchEvent(new Event('partner:data'))};
  const notifyPresence=()=>{window.dispatchEvent(new Event('partner:presence'))};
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
    localStorage.setItem(PRESENCE,JSON.stringify(presence));notifyPresence();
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
    // Liga a conta do parceiro (criada no navegador) a um parceiro no banco.
  let apiPartnerPromise = null;
  function ensureApiPartner(account) {
    if (account.apiId) return Promise.resolve(account.apiId);
    if (!apiPartnerPromise) {
      apiPartnerPromise = API.post('/parceiros', {
        nome: account.company,
        contato: { email: account.email, responsavel: account.name }
      }).then(created => {
        const records = accounts().map(a =>
          a.partnerId === account.partnerId ? { ...a, apiId: created._id } : a);
        localStorage.setItem(ACCOUNTS, JSON.stringify(records));
        return created._id;
      }).catch(error => { apiPartnerPromise = null; throw error; });
    }
    return apiPartnerPromise;
  }
  const portal={
    get account(){return session()},pending:PENDING,session,employee,reviewing,reviewer,requirePartner,requireEmployee,escape,models,logoPresets:LOGOS,
    async register({name,company,email,password,logo,logoPreset}){
      name=clean(name,100);company=clean(company||name,100);email=clean(email).toLowerCase();
      if(!name||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||typeof password!=='string'||password.length<6)throw new Error('Informe nome, e-mail válido e senha com pelo menos 6 caracteres.');
      if(email==='gabriel@aacd3d.com')throw new Error('Use o e-mail da sua empresa parceira.');
      if(logo&&logoPreset)throw new Error('Escolha uma logo pronta ou envie a sua imagem.');
      const preset=LOGOS.find(option=>option.id===logoPreset);
      if(logoPreset&&!preset)throw new Error('Escolha uma logo disponível no cadastro.');
      if(!logo&&!preset)throw new Error('Escolha uma logo pronta ou envie uma imagem PNG, JPEG ou WebP de até 1 MB.');
      const image=preset?preset.src:await logoData(logo),salt=crypto.randomUUID();
      const hash=await passwordHash(password,salt);
      return locked(()=>{
        const records=accounts();if(records.some(account=>account.email===email))throw new Error('Este e-mail já está cadastrado. Entre na sua conta.');
        const account={partnerId:crypto.randomUUID(),name,company,email,logo:image,logoPreset:preset?.id||null,salt,passwordHash:hash,createdAt:new Date().toISOString()};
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
      return registeredPeople().filter(person=>person.online);
    },
    directoryPeople(){return employee()?[...registeredPeople(),...NETWORK.map(person=>{
      const logo=LOGOS.find(logo=>logo.id===person.logoPreset);
      return {...person,company:logo.company,logo:logo.src,logoBackground:logo.background,category:logo.category,online:false,illustrative:true};
    })]:[]},
    companies(){return employee()?accounts().map(publicAccount):[]},
    company(id){const account=accounts().find(a=>a.partnerId===id);return account&&(employee()||session()?.partnerId===id)?publicAccount(account):null},
    companyMarkup(id){const account=portal.company(id);return account?`<span class="partner-company-identity"><img class="partner-company-logo" src="${escape(account.logo)}" alt="Logo de ${escape(account.company)}" style="background:${logoBackground(account.logo)}"><strong>${escape(account.company)}</strong></span>`:''},
    partnerPrinters(){const account=session();if(!account)throw new Error('Entre como parceiro.');return read(PRINTERS,[]).filter(p=>p.partnerId===account.partnerId)},
    employeePrinters(){return employee()?read(PRINTERS,[]):[]},
        async partnerPrintersApi(){
      const account=session();if(!account)throw new Error('Entre como parceiro.');
      const parceiroId=await ensureApiPartner(account);
      const list=await API.get('/impressoras?parceiroId='+parceiroId);
      return list.map(p=>({
        id:p._id,name:p.nome,model:p.modelo,material:p.material,createdAt:p.criadoEm,
        status:p.status,finishAt:p.jobAtual?.previsaoTerminoEm||null
      }));
    },
    async registerPrinter({name,model,material}){
      const account=session();if(!account)throw new Error('Entre como parceiro.');
      name=clean(name,100);model=clean(model,100);material=clean(material,100);
      if(!name||!model||!material)throw new Error('Preencha nome, modelo e material da impressora.');
      const parceiroId=await ensureApiPartner(account);
      const p=await API.post('/impressoras',{parceiroId,nome:name,modelo:model,material});
      // Cópia local (com o mesmo id do banco) pra o resto do front continuar funcionando
      const printer={id:p._id,partnerId:account.partnerId,company:account.company,name,model,material,createdAt:p.criadoEm};
      localStorage.setItem(PRINTERS,JSON.stringify([...read(PRINTERS,[]),printer]));
      notify();return printer;
    },
    async registerPrinterAntiga({name,model,material}){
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
      const requestKind=data.requestKind||'model',description=clean(data.description,2000);
      if(!['model','suggestion'].includes(requestKind))throw new Error('Escolha como deseja enviar a solicitação.');
      if(requestKind==='suggestion'&&description.length<10)throw new Error('Descreva a peça sugerida e sua finalidade com pelo menos 10 caracteres.');
      const model=requestKind==='model'?await models.get(data.modelId):null;
      if(requestKind==='model'&&!model)throw new Error('Selecione um modelo 3D da sua biblioteca.');
      if(!session())throw new Error('Sua sessão expirou. Entre novamente.');
      return PRODUCTION.submitPartner({item,type,quantity,reference:clean(data.reference),description,requestKind,model});
    },
    async attachModel(orderId,{file,modelId}={}){
      if(!reviewer())throw new Error('Esta ação é exclusiva do funcionário na análise de solicitações.');
      const order=orders().find(order=>order.id===orderId&&order.source==='partner');
      if(!order||order.status!==PENDING||order.modelId)throw new Error('Esta solicitação não está aguardando um arquivo.');
      if(file&&modelId)throw new Error('Envie um arquivo ou escolha um modelo da biblioteca.');
      let record,uploaded=false;
      if(file){
        const ext=(file.name?.split('.').pop()||'').toLowerCase();
        if(!['stl','obj','3mf'].includes(ext))throw new Error('Use um arquivo STL, OBJ ou 3MF.');
        if(!file.size||file.size>50*1024*1024)throw new Error('Envie um arquivo não vazio de até 50 MB.');
        record={id:crypto.randomUUID(),ownerId:order.partnerId,name:file.name,ext,size:file.size,createdAt:new Date().toISOString(),origin:'upload',uploadedBy:localStorage.getItem(APP.STORE.email),blob:file};
        await query('put',record);uploaded=true;
      }else record=APP.library.find(model=>model.id===modelId);
      if(!record)throw new Error('Selecione um arquivo 3D ou um modelo da biblioteca.');
      try{return await PRODUCTION.attachPartnerModel(orderId,record)}
      catch(error){if(uploaded)await query('delete',record.id);throw error}
    },
    async enqueue(id,printerId){
      if(!employee())throw new Error('Esta ação é exclusiva do funcionário.');
      return PRODUCTION.approvePartner(id,printerId);
    },
    label(status){return ({queue:'Na fila',production:'Em produção',done:'Concluído'})[status]||status},
    badge(status){return status===PENDING?'partner-status-pending':status==='queue'?'status-queue':status==='done'?'status-online':'status-busy'},
    shell(){
      if(!requirePartner())return false;
      document.querySelectorAll('[data-partner-logo]').forEach(el=>{el.src=session().logo;el.alt='Logo de '+session().company;el.style.background=logoBackground(session().logo)});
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
  window.addEventListener('storage',event=>{if(event.key===PRESENCE)notifyPresence();else if([ACCOUNTS,PRINTERS].includes(event.key))notify()});
})();
