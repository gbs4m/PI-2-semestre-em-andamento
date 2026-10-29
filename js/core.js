(function(){
  const STORE={
    printers:'aacd3d_printers',orders:'aacd3d_orders',auth:'aacdLoggedIn',user:'aacdUserName',email:'aacdUserEmail',session:'aacdSession',expires:'aacdSessionExpires',access:'aacd3d_access',version:'aacd3d_state_version',epoch:'aacd3d_state_epoch',filesReset:'aacd3d_files_reset',partnerPrinters:'aacd3d_partner_printers'
  };
  const STATE_VERSION='presentation-2026-10-22-v1';
  const LIBRARY=[{"id": "demo-protese-mao", "name": "protese-mao.stl", "ext": "stl", "size": 141484, "origin": "demo", "path": "assets/models/protese-mao-demo.stl", "label": "Prótese de mão personalizada"}, {"id": "handi-palma-direita", "name": "handi-palma-direita.stl", "ext": "stl", "size": 2335484, "origin": "demo", "path": "assets/models/handi-palma-direita.stl", "label": "Palma dorsal direita HANDi", "source": "https://github.com/BLINCdev/HANDi-Hand", "license": "CC BY-SA 4.0"}, {"id": "handi-palma-esquerda", "name": "handi-palma-esquerda.stl", "ext": "stl", "size": 2338484, "origin": "demo", "path": "assets/models/handi-palma-esquerda.stl", "label": "Palma dorsal esquerda HANDi", "source": "https://github.com/BLINCdev/HANDi-Hand", "license": "CC BY-SA 4.0"}, {"id": "handi-palma-ventral", "name": "handi-palma-ventral.stl", "ext": "stl", "size": 1259684, "origin": "demo", "path": "assets/models/handi-palma-ventral.stl", "label": "Palma ventral direita HANDi", "source": "https://github.com/BLINCdev/HANDi-Hand", "license": "CC BY-SA 4.0"}, {"id": "handi-falange-proximal", "name": "handi-falange-proximal.stl", "ext": "stl", "size": 149984, "origin": "demo", "path": "assets/models/handi-falange-proximal.stl", "label": "Falange proximal do indicador HANDi", "source": "https://github.com/BLINCdev/HANDi-Hand", "license": "CC BY-SA 4.0"}, {"id": "handi-falange-distal", "name": "handi-falange-distal.stl", "ext": "stl", "size": 176384, "origin": "demo", "path": "assets/models/handi-falange-distal.stl", "label": "Falange distal HANDi", "source": "https://github.com/BLINCdev/HANDi-Hand", "license": "CC BY-SA 4.0"}, {"id": "handi-conector-punho", "name": "handi-conector-punho.stl", "ext": "stl", "size": 330184, "origin": "demo", "path": "assets/models/handi-conector-punho.stl", "label": "Conector de punho HANDi", "source": "https://github.com/BLINCdev/HANDi-Hand", "license": "CC BY-SA 4.0"}];
  const selectionKeys=['aacd3d_selected_model','aacd3d_selectedOrder','aacd3d_search','aacd3d_connectedPrinter'];
  function initialState(now=Date.now()){
    const hour=3600000,date=new Date(now).toLocaleDateString('pt-BR'),createdAt=new Date(now).toISOString();
    const make=(id,printerId,item,type,material,total,elapsed=0)=>({id,printerId,item,type,material,patient:'Projeto interno',source:'internal',quantity:1,date,createdAt,queuedAt:createdAt,file:'protese-mao.stl',modelId:'demo-protese-mao',description:'Produção de componentes personalizados da oficina.',status:elapsed?'production':'queue',progress:Math.floor(elapsed/total*100),simDurationMs:total,simElapsedMs:elapsed,estimate:elapsed?formatDuration(total-elapsed)+' restantes':'Aguardando produção',...(elapsed?{startedAt:new Date(now-elapsed).toISOString()}:{})});
    const orders=[
      {...make('AACD-001',2,'Prótese de mão personalizada','Prótese de mão','TPU',240000),status:'production',startedAt:createdAt},
      make('AACD-002',1,'Órtese de apoio de punho','Órtese','PLA Biomédico',7*hour,hour),
      make('AACD-003',3,'Componente de adaptação ortopédica','Componente personalizado','PETG',7.5*hour,.5*hour),
      {...make('AACD-004',2,'Suporte articulado personalizado','Componente personalizado','TPU',6.5*hour),queuePosition:1},
      {...make('AACD-005',2,'Prótese de membro superior','Membro superior','TPU',7*hour),queuePosition:2}
    ];
    const printers=[
      {id:1,name:'AACD 3D Printer #01',location:'Unidade Central',material:'PLA Biomédico'},
      {id:2,name:'AACD 3D Printer #02',location:'Laboratório de Tecnologia Assistiva',material:'TPU'},
      {id:3,name:'AACD 3D Printer #03',location:'Centro de Prototipagem',material:'PETG'},
      {id:4,name:'AACD 3D Printer #04',location:'Laboratório 02',material:'PLA'}
    ].map(printer=>{
      const active=orders.find(o=>o.printerId===printer.id&&o.status==='production');
      // No clock is persisted until the first employee tick: opening the home
      // page before the presentation does not consume the four-minute window.
      return {...printer,broken:printer.id===4,status:active?'busy':'offline',connected:!!active,paused:false,queue:orders.filter(o=>o.printerId===printer.id&&o.status==='queue').length,currentOrderId:active?.id||null,progress:active?.progress||0,availability:active?'Em produção':'Indisponível',temperature:active?(printer.material==='TPU'?'215°C':'205°C'):'--'};
    });
    return {printers,orders};
  }
  function formatDuration(milliseconds){
    const total=Math.ceil(Math.max(0,Number(milliseconds)||0)/1000),hours=Math.floor(total/3600),minutes=Math.floor(total%3600/60),seconds=total%60;
    return [hours?hours+' h':'',minutes?minutes+' min':'',seconds||(!hours&&!minutes)?seconds+' s':''].filter(Boolean).join(' ');
  }

  function parse(key,fallback){try{const v=localStorage.getItem(key);return v?JSON.parse(v):fallback}catch(e){return fallback}}
  function set(key,val){localStorage.setItem(key,JSON.stringify(val))}
  function clearDrafts(){
    ['aacd3d_partner_model','aacd3d_partner_draft'].forEach(key=>sessionStorage.removeItem(key));
    sessionStorage.setItem(STORE.epoch,localStorage.getItem(STORE.epoch)||'');
  }
  function resetStoredState(){
    const data=initialState(),epoch=window.crypto?.randomUUID?.()||String(Date.now());
    const keys=[STORE.printers,STORE.orders,STORE.version,STORE.epoch,STORE.filesReset,...selectionKeys];
    const previous=keys.map(key=>[key,localStorage.getItem(key)]);
    try{
      set(STORE.printers,data.printers);set(STORE.orders,data.orders);
      selectionKeys.forEach(key=>localStorage.removeItem(key));
      localStorage.setItem(STORE.filesReset,epoch);
      localStorage.setItem(STORE.version,STATE_VERSION);
      localStorage.setItem(STORE.epoch,epoch);
    }catch(error){previous.forEach(([key,value])=>value===null?localStorage.removeItem(key):localStorage.setItem(key,value));throw error}
    clearDrafts();return data;
  }
  async function clearStoredModels(){
    const run=async()=>{
      const pending=localStorage.getItem(STORE.filesReset);if(!pending)return;
      await new Promise((resolve,reject)=>{
        const request=indexedDB.open('aacd3d_files_db',1);
        request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('models')){const store=request.result.createObjectStore('models',{keyPath:'id'});store.createIndex('createdAt','createdAt')}};
        request.onerror=()=>reject(request.error);
        request.onsuccess=()=>{
          const db=request.result;
          try{
            const transaction=db.transaction('models','readwrite');transaction.objectStore('models').clear();
            transaction.oncomplete=()=>{db.close();resolve()};
            transaction.onerror=transaction.onabort=()=>{db.close();reject(transaction.error||new Error('Não foi possível limpar a biblioteca.'))};
          }catch(error){db.close();reject(error)}
        };
      });
      if(localStorage.getItem(STORE.filesReset)===pending)localStorage.removeItem(STORE.filesReset);
    };
    return window.navigator?.locks?.request?window.navigator.locks.request('aacd3d-files-reset',run):run();
  }
  function seed(){
    if(localStorage.getItem(STORE.version)!==STATE_VERSION||!localStorage.getItem(STORE.printers)||!localStorage.getItem(STORE.orders))resetStoredState();
    if(sessionStorage.getItem(STORE.epoch)!==localStorage.getItem(STORE.epoch))clearDrafts();
  }
  seed();
  // Upgrade without deleting requests or uploaded models.
  if(localStorage.getItem('aacd3d_operation_update')!=='2026-10-29'){
    const printers=parse(STORE.printers,[]),orders=parse(STORE.orders,[]);
    const broken=printers.find(p=>p.id===4);
    if(broken)Object.assign(broken,{broken:true,status:'offline',connected:false,availability:'Quebrada — aguardando manutenção'});
    orders.forEach(order=>{
      if(order.id==='AACD-001'&&order.item==='Prótese de mão personalizada'&&order.status!=='done'){
        order.simDurationMs=240000;order.simElapsedMs=0;order.progress=0;
        order.estimate=order.status==='production'?'4 min restantes':'Aguardando produção';
        const printer=printers.find(p=>p.id===order.printerId);if(printer)delete printer.simUpdatedAt;
      }
    });
    set(STORE.printers,printers);set(STORE.orders,orders);
    localStorage.setItem('aacd3d_operation_update','2026-10-29');
  }

  function presentOrder(order){
    const result={...order};
    if(result.company==='Empresa Parceira Demo')result.company='Conecta Saúde';
    if(result.item==='Prótese de mão · demonstração')result.item='Prótese de mão personalizada';
    if(result.patient==='Demonstração')result.patient='Projeto interno';
    if(result.file==='protese-mao-demo.stl')result.file='protese-mao.stl';
    if(result.description==='Trabalho de demonstração da fila de impressão.')result.description='Modelo cadastrado pela equipe de produção.';
    if(result.source==='partner'&&!result.requestedName){
      const account=parse('aacd3d_partner_accounts',[]).find(a=>a.partnerId===result.partnerId);
      result.requestedName=account?.name||result.requestedBy||'Responsável pela solicitação';
    }
    if(result.estimate)result.estimate=result.estimate.replace(/\s*·\s*simulação/gi,'').replace('Em produção simulada','Em produção');
    return result;
  }

  {
    const orders=parse(STORE.orders,[]);let changed=false;
    orders.forEach(order=>{
      if(String(order.modelId||'').startsWith('handi-')&&order.status!=='done'&&order.shortDurationVersion!==1){
        const fraction=Number(order.simDurationMs)>0?(Number(order.simElapsedMs)||0)/Number(order.simDurationMs):(Number(order.progress)||0)/100;
        order.simDurationMs=(60+Math.floor(Math.random()*121))*1000*Math.max(1,Number(order.quantity)||1);
        order.simElapsedMs=Math.floor(Math.min(1,Math.max(0,fraction))*order.simDurationMs);
        order.shortDurationVersion=1;changed=true;
      }
    });
    if(changed)set(STORE.orders,orders);
  }
  function operationalPrinters(){
    const printers=parse(STORE.printers,[]);
    parse(STORE.partnerPrinters,[]).forEach(record=>{
      const existing=printers.find(p=>String(p.id)===String(record.id));
      const identity={id:record.id,name:record.name,model:record.model,material:record.material,partnerId:record.partnerId,company:record.company,location:record.company+' · '+record.model};
      if(existing)Object.assign(existing,identity);
      else printers.push({...identity,status:'online',connected:false,paused:false,broken:false,queue:0,progress:0,currentOrderId:null,availability:'Imediata',temperature:'24°C'});
    });
    return printers;
  }
  const APP={
    STORE,STATE_VERSION,initialState,formatDuration,library:LIBRARY,
    presentOrder,
    getPrinters:operationalPrinters,
    savePrinters:(v)=>set(STORE.printers,v),
    getOrders:()=>parse(STORE.orders,[]).map(presentOrder),
    saveOrders:(v)=>set(STORE.orders,v),
    getPrinterById:(id)=>APP.getPrinters().find(p=>String(p.id)===String(id)),
    getOrderById:(id)=>APP.getOrders().find(o=>String(o.id)===String(id)),
    isLogged:()=>{
      const ok=localStorage.getItem(STORE.auth)==='true';
      const session=localStorage.getItem(STORE.session);
      const expires=Number(localStorage.getItem(STORE.expires)||0);
      if(!ok || !session || !expires || Date.now()>expires){
        if(ok || session || expires) APP.clearAuth();
        return false;
      }
      return true;
    },
    clearAuth(){
      [STORE.auth,STORE.user,STORE.email,STORE.session,STORE.expires].forEach(k=>localStorage.removeItem(k));
    },
    requireAuth(){if(!APP.isLogged()){location.replace('login.html');return false}return true},
    logout(){APP.clearAuth();location.replace('login.html')},
    toast(message,type='success',duration=2800){
      let stack=document.querySelector('.toast-stack');
      if(!stack){stack=document.createElement('div');stack.className='toast-stack';document.body.appendChild(stack)}
      const t=document.createElement('div');t.className='toast '+type;t.setAttribute('role','status');t.textContent=message;stack.appendChild(t);
      setTimeout(()=>{t.style.opacity='0';t.style.transform='translateX(12px)';setTimeout(()=>t.remove(),220)},duration);
    },
    statusLabel(status){return status==='online'?'ONLINE':status==='busy'?'EM PRODUÇÃO':status==='offline'?'OFFLINE':status==='production'?'Em produção':status==='queue'?'Na fila':status==='done'?'Concluído':status},
    statusClass(status){return status==='Aguardando análise'?'status-pending':status==='online'||status==='done'?'status-online':status==='busy'||status==='production'?'status-busy':status==='queue'?'status-queue':'status-offline'},
    printerName(id){const p=APP.getPrinterById(id);return p?p.name.replace('AACD 3D ',''): '—'},
    nextOrderId(){const nums=APP.getOrders().map(o=>parseInt(String(o.id).split('-')[1],10)).filter(Number.isFinite);return 'AACD-'+String((Math.max(0,...nums)+1)).padStart(3,'0')},
    formatBytes(bytes){if(!Number.isFinite(bytes))return '0 MB';const mb=bytes/1024/1024;return mb>=1?mb.toFixed(1)+' MB':(bytes/1024).toFixed(0)+' KB'}
  };
  window.APP=APP;
  APP.ready=clearStoredModels();APP.ready.catch(()=>{});
  APP.resetPresentationState=async()=>{
    if(!APP.isLogged()||localStorage.getItem(STORE.email)!=='gabriel@aacd3d.com')throw new Error('Esta ação é exclusiva do funcionário.');
    const data=resetStoredState();APP.ready=clearStoredModels();APP.ready.catch(()=>{});await APP.ready;return data;
  };
  window.addEventListener('storage',event=>{
    if(event.key===STORE.epoch&&event.newValue!==sessionStorage.getItem(STORE.epoch)){clearDrafts();location.reload()}
  });

  function navItem(file,label,icon,page,current){return `<a href="${file}" class="${page===current?'active':''}"><span class="side-icon">${icon}</span><span>${label}</span></a>`}

  function renderShell(){
    const body=document.body;
    if(!body.classList.contains('app-body'))return;
    if(!APP.requireAuth())return;

    const current=body.dataset.page||'';
    const user=localStorage.getItem(STORE.user)||'Gabriel';
    const email=localStorage.getItem(STORE.email)||'gabriel@aacd3d.com';
    const sidebar=document.getElementById('sidebar');
    const topbar=document.getElementById('topbar');

    if(sidebar) sidebar.innerHTML=`
      <div class="brand">
        <span class="brand-mark"><img src="assets/aacd-mark.jpg" alt="Marca AACD"></span>
        <div class="brand-name">AACD 3D Connect<small>painel de produção</small></div>
      </div>
      <nav class="side-nav" aria-label="Navegação principal">
        ${navItem('dashboard.html','Dashboard','⌂','dashboard',current)}
        <a href="partner-review.html" class="partner-inbox-link ${current==='partner-review'?'active':''}"><span class="side-icon">⇥</span><span>Solicitações de parceiros</span><strong class="partner-inbox-count" id="partnerInboxCount">0</strong></a>
        ${navItem('partner-network.html','Pessoas online','◉','partner-network',current)}
        ${navItem('printers.html','Impressoras 3D','▣','printers',current)}
        ${navItem('tracking.html','Acompanhamento','◷','tracking',current)}
        ${navItem('new-request.html','Nova Prótese','＋','new-request',current)}
        ${navItem('orders.html','Meus Pedidos','☷','orders',current)}
        ${navItem('files.html','Arquivos 3D','◫','files',current)}
        <a href="#" data-placeholder><span class="side-icon">↻</span><span>Histórico</span></a>
      </nav>
      <div class="side-spacer"></div>
      <div class="sidebar-profile">
        <div class="avatar">${user.charAt(0).toUpperCase()}</div>
        <div><strong>${user}</strong><span>Operador 3D</span></div>
      </div>
      <button class="side-logout" id="logoutBtn"><span class="side-icon">⇥</span><span>Sair</span></button>`;

    if(topbar) topbar.innerHTML=`
      <div style="display:flex;align-items:center;gap:12px;width:100%">
        <button class="icon-btn mobile-side-toggle" id="mobileSideToggle" aria-label="Abrir menu">☰</button>
        <div class="top-search"><span>⌕</span><input id="globalSearch" type="search" placeholder="Pesquisar pedidos ou impressoras..." aria-label="Pesquisar"></div>
      </div>
      <div class="top-actions">
        <button class="icon-btn" id="notifyBtn" aria-label="Notificações">♢</button>
        <button class="profile-trigger" id="profileTrigger" aria-expanded="false">
          <div class="avatar" aria-hidden="true">${user.charAt(0).toUpperCase()}</div>
          <div class="user-meta"><strong>${user}</strong><span>Operador 3D</span></div>
        </button>
        <div class="profile-menu" id="profileMenu">
          <div class="profile-menu-head"><strong>${user}</strong><span>${email}</span></div>
          <button type="button" id="profileInfoBtn">👤 Meu perfil</button>
          <button type="button" id="operationSettings">⚙ Configurações da operação</button>
          <button type="button" id="profileLogout">⇥ Sair da conta</button>
        </div>
      </div>`;

    document.getElementById('logoutBtn')?.addEventListener('click',APP.logout);
    document.getElementById('profileLogout')?.addEventListener('click',APP.logout);
    document.getElementById('operationSettings')?.addEventListener('click',()=>location.href='printers.html');
    document.getElementById('mobileSideToggle')?.addEventListener('click',()=>sidebar?.classList.toggle('mobile-open'));
    document.getElementById('notifyBtn')?.addEventListener('click',()=>{
      const count=APP.getOrders().filter(o=>o.source==='partner'&&o.status==='Aguardando análise').length;
      if(count)location.href='partner-review.html';else APP.toast('Nenhuma solicitação de parceiro aguardando análise.','success');
    });

    const trigger=document.getElementById('profileTrigger');
    const menu=document.getElementById('profileMenu');
    trigger?.addEventListener('click',()=>{
      const open=menu.classList.toggle('open');
      trigger.setAttribute('aria-expanded',String(open));
    });
    document.addEventListener('click',e=>{
      if(menu && trigger && !menu.contains(e.target) && !trigger.contains(e.target)){
        menu.classList.remove('open');trigger.setAttribute('aria-expanded','false');
      }
    });
    document.getElementById('profileInfoBtn')?.addEventListener('click',()=>{
      APP.toast(`${user} • ${email} • Perfil: Operador 3D`,'success',3600);
      menu?.classList.remove('open');
    });

    document.querySelectorAll('[data-placeholder]').forEach(el=>el.addEventListener('click',e=>{
      e.preventDefault();APP.toast('Este recurso está reservado para a próxima integração.','warning');
    }));

    const search=document.getElementById('globalSearch');
    search?.addEventListener('keydown',e=>{
      if(e.key==='Enter'&&search.value.trim()){
        localStorage.setItem('aacd3d_search',search.value.trim());
        location.href='orders.html';
      }
    });
  }

  function initAccessibility(){window.ACCESSIBILITY?.init()}

  document.addEventListener('DOMContentLoaded',()=>{
    renderShell();
    initAccessibility();
    APP.ready.catch(error=>{console.error('Falha ao preparar os dados da operação.',error);APP.toast('Não foi possível preparar os dados. Recarregue a página para tentar novamente.','error',7000)});
    const updateInbox=()=>{
      const badge=document.getElementById('partnerInboxCount');if(!badge)return;
      const count=APP.getOrders().filter(o=>o.source==='partner'&&o.status==='Aguardando análise').length;
      badge.textContent=count;badge.setAttribute('aria-label',count+' solicitações aguardando análise');
      badge.closest('a').classList.toggle('has-pending',count>0);
    };
    updateInbox();window.addEventListener('partner:data',updateInbox);window.addEventListener('production:change',updateInbox);
    window.addEventListener('storage',event=>{if(event.key===STORE.orders)updateInbox()});
    document.getElementById('mobileNavToggle')?.addEventListener('click',()=>document.getElementById('navLinks')?.classList.toggle('open'));
  });
})();
