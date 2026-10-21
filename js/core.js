(function(){
  const STORE={
    printers:'aacd3d_printers',orders:'aacd3d_orders',auth:'aacdLoggedIn',user:'aacdUserName',email:'aacdUserEmail',session:'aacdSession',expires:'aacdSessionExpires',access:'aacd3d_access'
  };

  const seedPrinters=[
    {id:1,name:'AACD 3D Printer #01',location:'Unidade Central',status:'online',material:'PLA Biomédico',queue:0,progress:0,availability:'Imediata',temperature:'24°C'},
    {id:2,name:'AACD 3D Printer #02',location:'Laboratório de Tecnologia Assistiva',status:'busy',material:'TPU',queue:2,progress:73,availability:'Em produção',temperature:'215°C'},
    {id:3,name:'AACD 3D Printer #03',location:'Centro de Prototipagem',status:'online',material:'PETG',queue:1,progress:0,availability:'Após 1 trabalho',temperature:'25°C'},
    {id:4,name:'AACD 3D Printer #04',location:'Laboratório 02',status:'offline',material:'PLA',queue:0,progress:0,availability:'Indisponível',temperature:'--'}
  ];
  const seedOrders=[
    {id:'AACD-001',patient:'Paciente',type:'Prótese de membro superior',printerId:2,date:'15/09/2026',status:'production',progress:68,file:'protese_braco_v2.stl',material:'TPU',estimate:'3h 20min restantes',description:'Modelo personalizado para membro superior.'},
    {id:'AACD-002',patient:'Paciente',type:'Prótese de mão',printerId:1,date:'15/09/2026',status:'queue',progress:0,file:'protese_mao.stl',material:'PLA Biomédico',estimate:'Aguardando fila',description:'Modelo de mão protética.'},
    {id:'AACD-003',patient:'Paciente',type:'Componente personalizado',printerId:3,date:'10/09/2026',status:'done',progress:100,file:'componente_v3.3mf',material:'PETG',estimate:'Concluído',description:'Componente ortopédico personalizado.'}
  ];

  function parse(key,fallback){try{const v=localStorage.getItem(key);return v?JSON.parse(v):fallback}catch(e){return fallback}}
  function set(key,val){localStorage.setItem(key,JSON.stringify(val))}
  function seed(){if(!localStorage.getItem(STORE.printers))set(STORE.printers,seedPrinters);if(!localStorage.getItem(STORE.orders))set(STORE.orders,seedOrders)}
  seed();

  const APP={
    STORE,
    getPrinters:()=>parse(STORE.printers,seedPrinters),
    savePrinters:(v)=>set(STORE.printers,v),
    getOrders:()=>parse(STORE.orders,seedOrders),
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
    statusClass(status){return status==='online'||status==='done'?'status-online':status==='busy'||status==='production'?'status-busy':status==='queue'?'status-queue':'status-offline'},
    printerName(id){const p=APP.getPrinterById(id);return p?p.name.replace('AACD 3D ',''): '—'},
    nextOrderId(){const nums=APP.getOrders().map(o=>parseInt(String(o.id).split('-')[1],10)).filter(Number.isFinite);return 'AACD-'+String((Math.max(0,...nums)+1)).padStart(3,'0')},
    formatBytes(bytes){if(!Number.isFinite(bytes))return '0 MB';const mb=bytes/1024/1024;return mb>=1?mb.toFixed(1)+' MB':(bytes/1024).toFixed(0)+' KB'}
  };
  window.APP=APP;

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
        ${navItem('printers.html','Impressoras 3D','▣','printers',current)}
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
          <button type="button" data-placeholder>⚙ Configurações</button>
          <button type="button" id="profileLogout">⇥ Sair da conta</button>
        </div>
      </div>`;

    document.getElementById('logoutBtn')?.addEventListener('click',APP.logout);
    document.getElementById('profileLogout')?.addEventListener('click',APP.logout);
    document.getElementById('mobileSideToggle')?.addEventListener('click',()=>sidebar?.classList.toggle('mobile-open'));
    document.getElementById('notifyBtn')?.addEventListener('click',()=>APP.toast('Você está em dia. Nenhuma nova notificação.','success'));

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

  function initAccessibility(){
    const saved=parse(STORE.access,{scale:1,contrast:false,reduced:false});
    const apply=()=>{
      document.documentElement.style.setProperty('--font-scale',saved.scale||1);
      document.body.classList.toggle('high-contrast',!!saved.contrast);
      document.body.classList.toggle('reduced-motion',!!saved.reduced);
    };
    apply();
    const btn=document.createElement('button');
    btn.className='accessibility-btn';btn.innerHTML='♿';btn.setAttribute('aria-label','Abrir opções de acessibilidade');
    const panel=document.createElement('div');
    panel.className='accessibility-panel';
    panel.innerHTML=`<h4>Acessibilidade</h4>
      <button data-a="plus">A+ Aumentar fonte</button><button data-a="minus">A− Diminuir fonte</button><button data-a="contrast">◐ Alto contraste</button><button data-a="motion">≋ Reduzir animações</button><button data-a="reset">↺ Restaurar padrão</button>`;
    document.body.append(btn,panel);
    btn.addEventListener('click',()=>panel.classList.toggle('open'));
    panel.addEventListener('click',e=>{
      const a=e.target.dataset.a;if(!a)return;
      if(a==='plus')saved.scale=Math.min(1.25,(saved.scale||1)+.1);
      if(a==='minus')saved.scale=Math.max(.9,(saved.scale||1)-.1);
      if(a==='contrast')saved.contrast=!saved.contrast;
      if(a==='motion')saved.reduced=!saved.reduced;
      if(a==='reset'){saved.scale=1;saved.contrast=false;saved.reduced=false}
      set(STORE.access,saved);apply();
    });
  }

  document.addEventListener('DOMContentLoaded',()=>{
    renderShell();
    initAccessibility();
    document.getElementById('mobileNavToggle')?.addEventListener('click',()=>document.getElementById('navLinks')?.classList.toggle('open'));
  });
})();
