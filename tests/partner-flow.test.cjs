const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {webcrypto}=require('node:crypto');

const root=path.resolve(__dirname,'..');
const originalCore=fs.readFileSync(path.join(root,'js/core.js'),'utf8');
const productionCore=fs.readFileSync(path.join(root,'js/production.js'),'utf8');
const accessibilityCore=fs.readFileSync(path.join(root,'js/accessibility.js'),'utf8');
const trackingCore=fs.readFileSync(path.join(root,'js/tracking.js'),'utf8');
const partnerCore=fs.readFileSync(path.join(root,'js/partner-core.js'),'utf8');
const RUN=6*60*60*1000;
function storage(){
  const entries=new Map();let failure;
  return {getItem:key=>entries.get(key)??null,setItem(key,value){if(failure===key){failure=null;throw new Error('Storage full')}entries.set(key,String(value))},removeItem:key=>entries.delete(key),failNext(key){failure=key}};
}
// A shared transactional IndexedDB fixture lets independent browser-tab contexts
// exercise the actual portal code and preserve real File/Blob contents.
function fakeIndexedDB(){
  const records=new Map();let initialized=false;
  return {records,open(){
    const request={};
    queueMicrotask(()=>{
      request.result={close(){},objectStoreNames:{contains:()=>initialized},createObjectStore(){initialized=true;return {createIndex(){}}},transaction(){
        const transaction={};
        transaction.objectStore=()=>Object.fromEntries(['get','getAll','put','delete','clear'].map(operation=>[operation,value=>{
          const result={};
          queueMicrotask(()=>{
            try{
              if(operation==='put')records.set(value.id,structuredClone(value));
              if(operation==='delete')records.delete(value);
              if(operation==='clear')records.clear();
              result.result=operation==='getAll'?structuredClone([...records.values()]):operation==='get'?structuredClone(records.get(value)):value?.id;
              transaction.oncomplete?.();
            }catch(error){transaction.error=error;transaction.onerror?.()}
          });
          return result;
        }]));
        return transaction;
      }};
      if(!initialized)request.onupgradeneeded?.();
      request.onsuccess?.();
    });return request;
  }};
}
function client(shared,pathname='/partner.html',search=''){
  const events=new EventTarget();
  const context={localStorage:shared.localStorage,sessionStorage:storage(),indexedDB:shared.indexedDB,crypto:webcrypto,URLSearchParams,TextEncoder,btoa,Event,CustomEvent,Date:shared.ClockDate,console,setTimeout,clearTimeout,navigator:{locks:shared.locks},
    location:{pathname,search,replace(url){this.redirect=url}},
    document:{addEventListener(){}},
    addEventListener:events.addEventListener.bind(events),dispatchEvent:events.dispatchEvent.bind(events)};
  // Model the existing API contract in these browser-unit tests without a real database.
  const api=shared.api||(shared.api={partners:[],printers:[]});
  context.API={
    async post(route,body){
      const id=webcrypto.randomUUID().replaceAll('-','').slice(0,24),createdAt=new shared.ClockDate().toISOString();
      if(route==='/parceiros'){const partner={_id:id,...body,criadoEm:createdAt};api.partners.push(partner);return partner}
      if(route==='/impressoras'){
        if(api.printers.some(p=>p.parceiroId===body.parceiroId&&p.nome.toLowerCase()===body.nome.toLowerCase()))throw new Error('Já existe uma impressora com esse nome.');
        const printer={_id:id,...body,criadoEm:createdAt,status:'livre',jobAtual:null};api.printers.push(printer);return printer;
      }
      throw new Error('Rota inesperada no teste: '+route);
    },
    async get(route){const query=new URLSearchParams(route.split('?')[1]);return api.printers.filter(p=>p.parceiroId===query.get('parceiroId'))}
  };
  context.window=context;vm.createContext(context);vm.runInContext(originalCore,context);vm.runInContext(accessibilityCore,context);vm.runInContext(productionCore,context);vm.runInContext(partnerCore,context);vm.runInContext(trackingCore,context);return context;
}
function fixture({fresh=false}={}){
  const clock={now:Date.now()},tails=new Map(),localStorage=storage();
  class ClockDate extends Date{constructor(...args){super(...(args.length?args:[clock.now]))}static now(){return clock.now}}
  if(!fresh){
    // Explicit engine-regression scenario: one active, one queued, one done.
    // Fresh-start and presentation tests below exercise the actual app seeds.
    localStorage.setItem('aacd3d_state_version','presentation-2026-10-22-v1');
    localStorage.setItem('aacd3d_printers',JSON.stringify([
      {id:1,name:'Printer #01',status:'online',material:'PLA Biomédico',queue:1},
      {id:2,name:'Printer #02',status:'busy',material:'TPU',queue:0},
      {id:3,name:'Printer #03',status:'online',material:'PETG',queue:0},
      {id:4,name:'Printer #04',status:'offline',material:'PLA',queue:0}
    ]));
    localStorage.setItem('aacd3d_orders',JSON.stringify([
      {id:'AACD-001',printerId:2,status:'production',progress:68,type:'Órtese',simDurationMs:RUN},
      {id:'AACD-002',printerId:1,status:'queue',progress:0,type:'Prótese de mão',simDurationMs:RUN},
      {id:'AACD-003',printerId:3,status:'done',progress:100,type:'Componente personalizado'}
    ]));
  }
  return {localStorage,indexedDB:fakeIndexedDB(),clock,ClockDate,locks:{request(name,operation){const tail=tails.get(name)||Promise.resolve(),task=tail.then(operation,operation);tails.set(name,task.catch(()=>{}));return task}}};
}
function logoFile(){return new File([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aP1sAAAAASUVORK5CYII=','base64')],'logo.png',{type:'image/png'})}
async function signInPartner(context,remember=false){
  const accounts=JSON.parse(context.localStorage.getItem('aacd3d_partner_accounts')||'[]');
  if(!accounts.some(a=>a.email==='parceiro@aacd3d.com'))await context.PARTNER.register({name:'Conecta Saúde',email:'parceiro@aacd3d.com',password:'Parceiro@2026',logo:logoFile()});
  return context.PARTNER.login('parceiro@aacd3d.com','Parceiro@2026',remember);
}
function signInEmployee(shared){
  const local=shared.localStorage;
  local.setItem('aacdLoggedIn','true');local.setItem('aacdSession','employee-demo-session');local.setItem('aacdSessionExpires',shared.clock.now+30*24*3600000);local.setItem('aacdUserEmail','gabriel@aacd3d.com');local.setItem('aacdUserName','Gabriel');
}
function sampleRequest(modelId='demo-protese-mao'){
  return {item:'Suporte de demonstração',type:'Componente personalizado',quantity:3,reference:'PI-042',description:'Peça de teste do fluxo de parceria.',modelId};
}

test('partner login rejects bad credentials and never grants employee access',async()=>{
  const shared=fixture(),partner=client(shared);
  await assert.rejects(()=>partner.PARTNER.login('gabriel@aacd3d.com','AACD@2026',false),/incorretos/);
  assert.equal(partner.PARTNER.session(),null);
  await signInPartner(partner);
  assert.equal(partner.PARTNER.session().company,'Conecta Saúde');
  assert.equal(partner.APP.isLogged(),false);
  assert.equal(shared.localStorage.getItem('aacdLoggedIn'),null);
  assert.equal(partner.PARTNER.requireEmployee(),false);
  assert.equal(partner.location.redirect,'login.html?perfil=funcionario&destino=parceiros');
});

test('partner and employee sessions coexist and partner logout preserves employee login',async()=>{
  const shared=fixture();signInEmployee(shared);
  const partner=client(shared);await signInPartner(partner,true);partner.PARTNER.logout();
  assert.equal(partner.PARTNER.session(),null);
  assert.equal(partner.APP.isLogged(),true);
  assert.equal(shared.localStorage.getItem('aacdSession'),'employee-demo-session');
  assert.equal(partner.location.redirect,'login.html?perfil=parceiro');
});

test('expired partner sessions cannot access or submit requests',async()=>{
  const context=client(fixture());await signInPartner(context);
  context.sessionStorage.setItem('aacd3d_partner_session',JSON.stringify({email:'parceiro@aacd3d.com',expires:Date.now()-1}));
  assert.equal(context.PARTNER.requirePartner(),false);
  await assert.rejects(()=>context.PARTNER.submit(sampleRequest()),/sessão expirou/);
});

test('uploaded file bytes persist and other companies and legacy uploads stay private',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);
  const file=new File(['solid demo\nendsolid demo'],'modelo-parceiro.stl');
  const model=await partner.PARTNER.models.upload(file);
  shared.indexedDB.records.set('other-model',{id:'other-model',ownerId:'another-company',name:'private.obj'});
  shared.indexedDB.records.set('employee-model',{id:'employee-model',name:'legacy.stl'});
  const uploads=await partner.PARTNER.models.list();
  assert.deepEqual(Array.from(uploads,record=>record.id),[model.id]);
  assert.equal(await partner.PARTNER.models.get('other-model'),null);
  assert.equal(await partner.PARTNER.models.get('employee-model'),null);
  assert.equal(await (await partner.PARTNER.models.get(model.id)).blob.text(),await file.text());
  await assert.rejects(()=>partner.PARTNER.submit(sampleRequest('other-model')),/sua biblioteca/);
  await assert.rejects(()=>partner.PARTNER.models.upload(new File(['text'],'invalid.txt')),/STL, OBJ ou 3MF/);
  await assert.rejects(()=>partner.PARTNER.models.upload(new File([],'empty.stl')),/não vazio/);
  await assert.rejects(()=>partner.PARTNER.models.upload({name:'large.stl',size:51*1024*1024}),/50 MB/);
});

test('partner submission is pending, scoped to its company and readable by unchanged employee code',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);
  const beforePrinters=shared.localStorage.getItem('aacd3d_printers');
  const order=await partner.PARTNER.submit({...sampleRequest(),status:'queue',printerId:1,partnerId:'spoofed'});
  assert.equal(order.id,'AACD-004');assert.equal(order.status,partner.PARTNER.pending);assert.equal(order.printerId,null);assert.equal(order.partnerId,partner.PARTNER.session().partnerId);
  assert.equal(partner.PARTNER.ownOrders().length,1);
  assert.equal(partner.PARTNER.ownOrders()[0].quantity,3);
  assert.equal(shared.localStorage.getItem('aacd3d_printers'),beforePrinters);
  const employeeView=partner.APP.getOrderById(order.id);
  assert.equal(partner.APP.statusLabel(employeeView.status),'Aguardando análise');
  await assert.rejects(()=>partner.PARTNER.enqueue(order.id,1),/exclusiva do funcionário/);
});

test('employee reviews the same binary model and queues the request exactly once',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);
  const file=new File(['solid shared\nendsolid shared'],'projeto.stl'),model=await partner.PARTNER.models.upload(file);
  const order=await partner.PARTNER.submit(sampleRequest(model.id));
  signInEmployee(shared);const employee=client(shared,'/partner-review.html');
  assert.equal(employee.PARTNER.employeeOrders()[0].id,order.id);
  assert.equal(await (await employee.PARTNER.models.get(model.id)).blob.text(),await file.text());
  await assert.rejects(()=>employee.PARTNER.enqueue(order.id,4),/impressora/);
  await employee.PRODUCTION.tick();
  const queueBefore=employee.APP.getPrinterById(1).queue;
  await employee.PARTNER.enqueue(order.id,1);
  const updated=partner.PARTNER.ownOrders()[0];
  assert.equal(updated.status,'queue');assert.equal(updated.printerId,1);assert.equal(updated.material,'PLA Biomédico');assert.equal(updated.reviewedBy,'gabriel@aacd3d.com');
  assert.equal(employee.APP.getPrinterById(1).queue,queueBefore+1);
  assert.equal(employee.APP.getOrderById(order.id).status,'queue');
  await assert.rejects(()=>employee.PARTNER.enqueue(order.id,1),/já foi analisada/);
  assert.equal(employee.APP.getPrinterById(1).queue,queueBefore+1);
  await assert.rejects(()=>partner.PARTNER.models.remove(model.id),/vinculado/);
});

test('invalid quantities do not create orders and failed saves do not change printer queues',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);
  for(const quantity of [0,101,1.5,'invalid'])await assert.rejects(()=>partner.PARTNER.submit({...sampleRequest(),quantity}),/quantidade/);
  await assert.rejects(()=>partner.PARTNER.submit({...sampleRequest(),type:'<img src=x onerror=alert(1)>'}),/tipo de item válido/);
  assert.equal(partner.PARTNER.ownOrders().length,0);
  const order=await partner.PARTNER.submit(sampleRequest());signInEmployee(shared);
  const employee=client(shared,'/partner-review.html'),before=shared.localStorage.getItem('aacd3d_printers');
  shared.localStorage.failNext('aacd3d_orders');
  await assert.rejects(()=>employee.PARTNER.enqueue(order.id,1),/Storage full/);
  assert.equal(shared.localStorage.getItem('aacd3d_printers'),before);
  assert.equal(employee.PARTNER.employeeOrders()[0].status,employee.PARTNER.pending);
});

test('new pages have valid local links and scripts with no duplicate element IDs',async()=>{
  const pages=['index.html','login.html','dashboard.html','printers.html','orders.html','order-details.html','new-request.html','tracking.html','partner-tracking.html','partner-login.html','partner.html','partner-files.html','partner-request.html','partner-review.html','partner-printers.html','partner-network.html'];
  for(const name of pages){
    const html=fs.readFileSync(path.join(root,name),'utf8'),ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
    assert.equal(new Set(ids).size,ids.length,`Duplicate ID in ${name}`);
    for(const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)){
      const target=match[1];if(/^(?:https?:|#|data:)/.test(target))continue;
      assert.ok(fs.existsSync(path.join(root,target.split('?')[0])),`Missing ${target} in ${name}`);
    }
    assert.ok(!/solicita\?\?|funcion\?rio|n\?o encontrado/.test(html),`Invalid encoding in ${name}`);
  }
  const viewer=fs.readFileSync(path.join(root,'js/partner-viewer.js'),'utf8'),html=fs.readFileSync(path.join(root,'partner-files.html'),'utf8');
  for(const match of viewer.matchAll(/\$\('([^']+)'\)/g))assert.ok(html.includes(`id="${match[1]}"`),`Missing viewer element ${match[1]}`);
  for(const [script,page] of [['printers.js','printers.html'],['dashboard.js','dashboard.html']]){
    const source=fs.readFileSync(path.join(root,'js',script),'utf8'),markup=fs.readFileSync(path.join(root,page),'utf8');
    for(const match of source.matchAll(/\$\('([^']+)'\)/g))assert.ok(markup.includes(`id="${match[1]}"`),`Missing ${match[1]} in ${page}`);
  }
});

// Exercise the real login event handlers against elements identified in the
// actual HTML. No browser or rendering engine is supplied by this fixture.
class LoginElement extends EventTarget{
  constructor(){super();this.attributes=new Map();this.value='';this.hidden=false;this.disabled=false;this.checked=false;this.dataset={};this.type='password';this.classNames=new Set();this.classList={toggle:(name,on)=>on?this.classNames.add(name):this.classNames.delete(name)}}
  setAttribute(name,value){this.attributes.set(name,String(value))}
  getAttribute(name){return this.attributes.get(name)??null}
  removeAttribute(name){this.attributes.delete(name)}
  focus(){this.focused=true}
  click(){this.dispatchEvent(new Event('click'))}
}
function loginScreen(shared=fixture(),search=''){
  const context=client(shared,'/login.html',search),html=fs.readFileSync(path.join(root,'login.html'),'utf8');
  const elements=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(match=>[match[1],new LoginElement()]));
  const buttons=['employee','partner'].map(role=>{const button=new LoginElement();button.dataset.loginRole=role;return button});
  const logoButtons=context.PARTNER.logoPresets.map(preset=>{const button=new LoginElement();button.dataset.logoPreset=preset.id;button.closest=selector=>selector==='[data-logo-preset]'?button:null;return button});
  const body=new LoginElement();body.dataset.page='login';
  const ready=[];
  context.document={body,getElementById:id=>elements.get(id),querySelectorAll:selector=>selector==='[data-login-role]'?buttons:selector==='[data-logo-preset]'?logoButtons:[],addEventListener(name,callback){if(name==='DOMContentLoaded')ready.push(callback)}};
  let blobNumber=0;const revoked=[];
  context.URL={createObjectURL:()=>`blob:logo-${++blobNumber}`,revokeObjectURL:url=>revoked.push(url)};
  context.history={replaceState(_state,_title,url){const parsed=new URL(url,'http://localhost');context.location.pathname=parsed.pathname;context.location.search=parsed.search}};
  context.btoa=btoa;
  elements.get('loginForm').reportValidity=()=>!!elements.get('email').value&&!!elements.get('password').value;
  vm.runInContext(fs.readFileSync(path.join(root,'js/auth.js'),'utf8'),context);
  ready.forEach(callback=>callback());
  return {context,shared,elements,buttons,logoButtons,revoked,selectLogo(id){const button=logoButtons.find(button=>button.dataset.logoPreset===id);assert.ok(button);const event=new Event('click');Object.defineProperty(event,'target',{value:button});elements.get('registerLogoPresets').dispatchEvent(event)},async submit(){elements.get('loginForm').dispatchEvent(new Event('submit',{cancelable:true}));while(elements.get('loginSubmit').disabled&&!context.location.redirect)await new Promise(resolve=>setTimeout(resolve,10))}};
}

test('main login starts with the employee demo filled and opens the employee dashboard',async()=>{
  const screen=loginScreen();
  assert.equal(screen.elements.get('email').value,'gabriel@aacd3d.com');
  assert.equal(screen.elements.get('password').value,'AACD@2026');
  assert.equal(screen.elements.get('loginTitle').textContent,'Acesso do funcionário');
  await screen.submit();
  assert.equal(screen.context.location.redirect,'dashboard.html');
  assert.equal(screen.context.APP.isLogged(),true);
  assert.equal(screen.context.PARTNER.session(),null);
});

test('partner switch starts empty and signs in using a newly registered company',async()=>{
  const screen=loginScreen();screen.buttons[1].click();
  assert.equal(screen.elements.get('email').value,'');assert.equal(screen.elements.get('password').value,'');
  assert.equal(screen.elements.has('loginDemoBox'),false);
  assert.equal(screen.elements.has('fillDemo'),false);
  assert.equal(screen.elements.get('partnerRegisterLink').hidden,false);
  await signInPartner(screen.context);screen.context.PARTNER.logout();
  screen.elements.get('email').value='parceiro@aacd3d.com';screen.elements.get('password').value='Parceiro@2026';
  screen.context.location.redirect=undefined;await screen.submit();
  assert.equal(screen.context.location.redirect,'partner.html');assert.equal(screen.context.APP.isLogged(),false);
});

test('partner link still opens the partner panel when an employee is already signed in',async()=>{
  const shared=fixture();signInEmployee(shared);
  const screen=loginScreen(shared,'?perfil=parceiro');
  assert.equal(screen.context.location.redirect,undefined);
  assert.equal(screen.elements.get('loginTitle').textContent,'Conecta Parceiros');
  await signInPartner(screen.context);screen.elements.get('email').value='parceiro@aacd3d.com';screen.elements.get('password').value='Parceiro@2026';
  await screen.submit();
  assert.equal(screen.context.location.redirect,'partner.html');
  assert.equal(screen.context.APP.isLogged(),true);
  assert.equal(screen.context.PARTNER.session().email,'parceiro@aacd3d.com');
});

test('mixed profile credentials fail and switching profiles clears the error',async()=>{
  const screen=loginScreen();
  screen.elements.get('email').value='parceiro@aacd3d.com';screen.elements.get('password').value='Parceiro@2026';await screen.submit();
  assert.equal(screen.elements.get('loginError').hidden,false);
  assert.equal(screen.elements.get('loginSubmit').disabled,false);
  assert.equal(screen.context.APP.isLogged(),false);
  screen.buttons[1].click();
  assert.equal(screen.elements.get('loginError').hidden,true);
  assert.equal(screen.elements.get('email').getAttribute('aria-invalid'),null);
  screen.elements.get('email').value='gabriel@aacd3d.com';screen.elements.get('password').value='AACD@2026';await screen.submit();
  assert.equal(screen.elements.get('loginError').hidden,false);
  assert.equal(screen.context.PARTNER.session(),null);
});

test('employee review login returns to analysis and does not accept external destinations',async()=>{
  const review=loginScreen(fixture(),'?perfil=funcionario&destino=parceiros');await review.submit();
  assert.equal(review.context.location.redirect,'partner-review.html');
  const other=loginScreen(fixture(),'?destino=https://example.com');await other.submit();
  assert.equal(other.context.location.redirect,'dashboard.html');
});

test('connecting a printer starts its queued work and persists actual queue counts',async()=>{
  const shared=fixture();signInEmployee(shared);const employee=client(shared,'/printers.html');
  const before=employee.PRODUCTION.snapshot(1);
  assert.equal(before.queue.length,1);assert.equal(before.active,null);
  await employee.PRODUCTION.connect(1);
  const connected=employee.PRODUCTION.snapshot(1);
  assert.equal(connected.printer.connected,true);assert.equal(connected.active.id,'AACD-002');
  assert.equal(connected.printer.queue,0);assert.equal(connected.printer.status,'busy');
  shared.clock.now+=RUN/10;await employee.PRODUCTION.tick();
  assert.equal(employee.PRODUCTION.snapshot(1).active.progress,10);
  assert.equal(employee.APP.getOrderById('AACD-002').progress,10);
  const reloaded=client(shared,'/printers.html');
  assert.equal(reloaded.PRODUCTION.snapshot(1).active.progress,10);
});

test('printing finishes and starts subsequent jobs in FIFO order with leftover time',async()=>{
  const shared=fixture();signInEmployee(shared);const employee=client(shared,'/printers.html');
  await employee.PRODUCTION.connect(2);
  const first=await employee.PRODUCTION.addDemo(2),second=await employee.PRODUCTION.addDemo(2);
  assert.deepEqual(Array.from(employee.PRODUCTION.snapshot(2).queue,o=>o.id),[first.id,second.id]);
  shared.clock.now+=RUN*.32+120000;await employee.PRODUCTION.tick();
  let current=employee.PRODUCTION.snapshot(2);
  assert.equal(employee.APP.getOrderById('AACD-001').status,'done');assert.equal(current.active.id,first.id);
  assert.equal(current.active.progress,50);assert.equal(current.queue[0].id,second.id);
  shared.clock.now+=240000;await employee.PRODUCTION.tick();
  current=employee.PRODUCTION.snapshot(2);
  assert.equal(employee.APP.getOrderById(first.id).status,'done');assert.equal(current.active.id,second.id);assert.equal(current.active.progress,50);
  shared.clock.now+=RUN;await employee.PRODUCTION.tick();
  current=employee.PRODUCTION.snapshot(2);
  assert.equal(current.active,null);assert.equal(current.queue.length,0);assert.equal(current.printer.status,'online');
  assert.equal(employee.APP.getOrderById(second.id).progress,100);
});

test('pause, resume and disconnect preserve progress without counting paused time',async()=>{
  const shared=fixture();signInEmployee(shared);const employee=client(shared,'/printers.html');
  await employee.PRODUCTION.connect(1);shared.clock.now+=RUN/10;await employee.PRODUCTION.tick();
  await employee.PRODUCTION.setPaused(1,true);
  shared.clock.now+=RUN*2/3;await employee.PRODUCTION.tick();assert.equal(employee.PRODUCTION.snapshot(1).active.progress,10);
  await employee.PRODUCTION.setPaused(1,false);
  shared.clock.now+=RUN/10;await employee.PRODUCTION.tick();assert.equal(employee.PRODUCTION.snapshot(1).active.progress,20);
  await employee.PRODUCTION.disconnect(1);
  shared.clock.now+=RUN;await employee.PRODUCTION.tick();assert.equal(employee.PRODUCTION.snapshot(1).active.progress,20);
  await employee.PRODUCTION.connect(1);
  shared.clock.now+=RUN/10;await employee.PRODUCTION.tick();assert.equal(employee.PRODUCTION.snapshot(1).active.progress,30);
});

test('partner approval reaches the printer queue, prints, and updates the partner completion',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);
  const order=await partner.PARTNER.submit({...sampleRequest(),quantity:1});
  signInEmployee(shared);const employee=client(shared,'/partner-review.html');
  await employee.PARTNER.enqueue(order.id,3);
  assert.equal(partner.PARTNER.ownOrders()[0].status,'queue');assert.equal(employee.PRODUCTION.snapshot(3).queue[0].id,order.id);
  await employee.PRODUCTION.connect(3);
  assert.equal(partner.PARTNER.ownOrders()[0].status,'production');
  shared.clock.now+=RUN;await employee.PRODUCTION.tick();
  assert.equal(partner.PARTNER.ownOrders()[0].status,'done');assert.equal(partner.PARTNER.ownOrders()[0].progress,100);
  assert.equal(employee.PRODUCTION.snapshot(3).printer.queue,0);
});

test('moving an approved order removes it from its old queue without duplicates',async()=>{
  const shared=fixture();signInEmployee(shared);const employee=client(shared,'/printers.html');
  await employee.PRODUCTION.moveQueued('AACD-002',3);
  assert.equal(employee.PRODUCTION.snapshot(1).queue.length,0);
  assert.equal(employee.PRODUCTION.snapshot(3).queue[0].id,'AACD-002');
  await assert.rejects(()=>employee.PRODUCTION.moveQueued('AACD-002',3),/já está na fila/);
  assert.equal(employee.PRODUCTION.snapshot(3).queue.length,1);
  await employee.PRODUCTION.connect(3);
  await assert.rejects(()=>employee.PRODUCTION.moveQueued('AACD-002',1),/Somente itens/);
});

test('two tabs cannot approve twice or double the simulation speed',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);const order=await partner.PARTNER.submit(sampleRequest());
  signInEmployee(shared);const first=client(shared,'/partner-review.html'),second=client(shared,'/partner-review.html');
  const results=await Promise.allSettled([first.PARTNER.enqueue(order.id,3),second.PARTNER.enqueue(order.id,3)]);
  assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
  assert.equal(first.PRODUCTION.snapshot(3).queue.length,1);
  await first.PRODUCTION.connect(1);shared.clock.now+=RUN/10;
  await Promise.all([first.PRODUCTION.tick(),second.PRODUCTION.tick()]);
  assert.equal(first.PRODUCTION.snapshot(1).active.progress,10);
  const progress=first.PRODUCTION.snapshot(1).active.progress;
  await second.PRODUCTION.tick(shared.clock.now-5000);await first.PRODUCTION.tick();
  assert.equal(first.PRODUCTION.snapshot(1).active.progress,progress);
});

test('pending requests never start and partner accounts cannot control printer actions',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);const order=await partner.PARTNER.submit(sampleRequest());
  await assert.rejects(()=>partner.PRODUCTION.connect(1),/exclusiva do funcionário/);
  await assert.rejects(()=>partner.PRODUCTION.addDemo(1),/exclusiva do funcionário/);
  await assert.rejects(()=>partner.PRODUCTION.moveQueued(order.id,1),/exclusiva do funcionário/);
  signInEmployee(shared);const employee=client(shared,'/printers.html');
  await assert.rejects(()=>employee.PRODUCTION.connect(4),/impressora disponível/);
  await assert.rejects(()=>employee.PRODUCTION.moveQueued(order.id,1),/Somente itens/);
  await employee.PRODUCTION.connect(3);shared.clock.now+=RUN*10/9;await employee.PRODUCTION.tick();
  assert.equal(employee.PRODUCTION.snapshot(3).active,null);assert.equal(partner.PARTNER.ownOrders()[0].status,partner.PARTNER.pending);
});

test('a new partner submission is not lost while another tab advances production',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);signInEmployee(shared);
  const employee=client(shared,'/printers.html');await employee.PRODUCTION.connect(1);shared.clock.now+=RUN/10;
  const [order]=await Promise.all([partner.PARTNER.submit(sampleRequest()),employee.PRODUCTION.tick()]);
  assert.equal(employee.APP.getOrderById(order.id).status,partner.PARTNER.pending);
  assert.equal(employee.APP.getOrderById('AACD-002').progress,10);
});

test('catch-up after a hidden tab never prints a newly queued job before approval time',async()=>{
  const shared=fixture();signInEmployee(shared);const employee=client(shared,'/printers.html');
  await employee.PRODUCTION.connect(1);
  shared.clock.now+=RUN*4/3;
  const added=await employee.PRODUCTION.addDemo(1);
  await employee.PRODUCTION.tick();
  const snapshot=employee.PRODUCTION.snapshot(1);
  assert.equal(employee.APP.getOrderById('AACD-002').status,'done');
  assert.equal(snapshot.active.id,added.id);assert.equal(snapshot.active.progress,0);
  assert.equal(snapshot.active.startedAt,new Date(shared.clock.now).toISOString());
});

test('cross-tab progress events do not reset pending approval selections',async()=>{
  const shared=fixture();signInEmployee(shared);
  const printerTab=client(shared,'/printers.html'),reviewTab=client(shared,'/partner-review.html');
  let updates=0;reviewTab.addEventListener('partner:data',()=>updates++);
  const storageEvent=()=>{const event=new Event('storage');Object.defineProperty(event,'key',{value:'aacd3d_orders'});reviewTab.dispatchEvent(event)};
  await printerTab.PRODUCTION.connect(1);storageEvent();assert.equal(updates,1);
  shared.clock.now+=RUN/10;await printerTab.PRODUCTION.tick();storageEvent();assert.equal(updates,1);
  shared.clock.now+=RUN;await printerTab.PRODUCTION.tick();storageEvent();assert.equal(updates,2);
});

test('queue priorities change while printing without interrupting the current piece',async()=>{
  const shared=fixture();signInEmployee(shared);const employee=client(shared,'/printers.html');
  await employee.PRODUCTION.connect(1);shared.clock.now+=RUN/10;await employee.PRODUCTION.tick();
  const first=await employee.PRODUCTION.addDemo(1),second=await employee.PRODUCTION.addDemo(1),third=await employee.PRODUCTION.addDemo(1);
  await employee.PRODUCTION.reorderQueued(third.id,'first');
  let snapshot=employee.PRODUCTION.snapshot(1);
  assert.deepEqual(Array.from(snapshot.queue,o=>o.id),[third.id,first.id,second.id]);
  assert.equal(snapshot.active.id,'AACD-002');assert.equal(snapshot.active.progress,10);
  await employee.PRODUCTION.reorderQueued(first.id,'up');
  await employee.PRODUCTION.reorderQueued(first.id,'down');
  assert.deepEqual(Array.from(employee.PRODUCTION.snapshot(1).queue,o=>o.id),[third.id,first.id,second.id]);
  const reloaded=client(shared,'/printers.html');
  assert.deepEqual(Array.from(reloaded.PRODUCTION.snapshot(1).queue,o=>o.id),[third.id,first.id,second.id]);
  shared.clock.now+=RUN*.9;await employee.PRODUCTION.tick();
  snapshot=employee.PRODUCTION.snapshot(1);assert.equal(snapshot.active.id,third.id);assert.equal(snapshot.active.progress,0);
});

test('new and transferred jobs go to the end of a manually ordered queue',async()=>{
  const shared=fixture();signInEmployee(shared);const employee=client(shared,'/printers.html');
  const first=await employee.PRODUCTION.addDemo(3),second=await employee.PRODUCTION.addDemo(3);
  await employee.PRODUCTION.reorderQueued(second.id,'first');
  const last=await employee.PRODUCTION.addDemo(3);await employee.PRODUCTION.moveQueued('AACD-002',3);
  assert.deepEqual(Array.from(employee.PRODUCTION.snapshot(3).queue,o=>o.id),[second.id,first.id,last.id,'AACD-002']);
  assert.deepEqual(Array.from(employee.PRODUCTION.snapshot(3).queue,o=>o.queuePosition),[1,2,3,4]);
  await employee.PRODUCTION.reorderQueued(second.id,'last');
  assert.deepEqual(Array.from(employee.PRODUCTION.snapshot(3).queue,o=>o.id),[first.id,last.id,'AACD-002',second.id]);
});

test('queue management rejects partner access and already running or completed items',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);
  await assert.rejects(()=>partner.PRODUCTION.reorderQueued('AACD-002','first'),/exclusiva do funcionário/);
  signInEmployee(shared);const employee=client(shared,'/printers.html');
  await assert.rejects(()=>employee.PRODUCTION.reorderQueued('AACD-001','first'),/ainda estão na fila/);
  await assert.rejects(()=>employee.PRODUCTION.reorderQueued('AACD-003','up'),/ainda estão na fila/);
  await assert.rejects(()=>employee.PRODUCTION.reorderQueued('AACD-002','invalid'),/ação válida/);
});

test('tracking shows only the company requests and updates through completion',async()=>{
  const shared=fixture(),partner=client(shared,'/partner-tracking.html');await signInPartner(partner);
  const request=await partner.PARTNER.submit({...sampleRequest(),quantity:1});
  await partner.PARTNER.submit(sampleRequest());
  assert.equal(partner.TRACKING.visibleOrders(true).length,2);assert.equal(partner.TRACKING.visibleOrders(false).length,0);
  assert.equal(partner.PRODUCTION.trackingInfo('AACD-001'),null);
  assert.equal(partner.TRACKING.summary(partner.TRACKING.visibleOrders(true)).pending,2);
  assert.match(partner.TRACKING.estimate(partner.PARTNER.ownOrders()[0]),/análise/);
  signInEmployee(shared);const employee=client(shared,'/tracking.html');
  await employee.PARTNER.enqueue(request.id,3);await employee.PRODUCTION.connect(3);
  assert.equal(partner.TRACKING.summary(partner.TRACKING.visibleOrders(true)).active,1);
  assert.match(partner.TRACKING.estimate(partner.PARTNER.ownOrders().find(o=>o.id===request.id)),/Previsão de conclusão/);
  shared.clock.now+=RUN;await employee.PRODUCTION.tick();
  assert.equal(partner.TRACKING.summary(partner.TRACKING.visibleOrders(true)).done,1);
  assert.equal(partner.TRACKING.summary(partner.TRACKING.visibleOrders(true)).total,2);
  assert.equal(partner.PARTNER.ownOrders().find(o=>o.id===request.id).progress,100);
  assert.match(partner.TRACKING.estimate(partner.PARTNER.ownOrders().find(o=>o.id===request.id)),/finalizada/);
  assert.equal(employee.TRACKING.summary(employee.TRACKING.visibleOrders(false)).total,5);
});

test('tracking positions and estimated waiting time follow manual priorities',async()=>{
  const shared=fixture();signInEmployee(shared);const employee=client(shared,'/tracking.html');
  await employee.PRODUCTION.connect(1);
  const first=await employee.PRODUCTION.addDemo(1),second=await employee.PRODUCTION.addDemo(1);
  assert.equal(employee.PRODUCTION.trackingInfo(second.id).position,2);
  assert.equal(employee.PRODUCTION.trackingInfo(second.id).waitMs,RUN+240000);
  await employee.PRODUCTION.reorderQueued(second.id,'first');
  assert.equal(employee.PRODUCTION.trackingInfo(second.id).position,1);
  assert.equal(employee.PRODUCTION.trackingInfo(second.id).waitMs,RUN);
  assert.equal(employee.PRODUCTION.trackingInfo(first.id).position,2);
});

test('accessibility settings persist and clamp text size to usable limits',async()=>{
  const shared=fixture(),page=client(shared);
  assert.equal(page.ACCESSIBILITY.preferences().scale,1);
  page.ACCESSIBILITY.update({scale:3,contrast:true,reduced:true,links:true});
  assert.equal(page.ACCESSIBILITY.preferences().scale,1.3);
  const reloaded=client(shared);assert.equal(reloaded.ACCESSIBILITY.preferences().contrast,true);assert.equal(reloaded.ACCESSIBILITY.preferences().reduced,true);assert.equal(reloaded.ACCESSIBILITY.preferences().links,true);
  reloaded.ACCESSIBILITY.update({scale:.1});assert.equal(reloaded.ACCESSIBILITY.preferences().scale,.9);
  shared.localStorage.setItem('aacd3d_access','invalid json');assert.equal(reloaded.ACCESSIBILITY.preferences().scale,1);
});

test('product pages expose tracking and have no prototype labels in visible text',async()=>{
  const pages=fs.readdirSync(root).filter(name=>name.endsWith('.html'));
  for(const name of pages){
    const html=fs.readFileSync(path.join(root,name),'utf8');
    const visible=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi,'').replace(/<[^>]+>/g,' ');
    assert.ok(!/\b(demo|teste|demonstração|demonstrativo|simulação|simulada)\b/i.test(visible),`Prototype label on ${name}`);
    if(name.startsWith('partner')&&html.includes('class="partner-nav"'))assert.ok(html.includes('href="partner-tracking.html"'),`Missing partner tracking in ${name}`);
  }
  for(const image of ['printer-production.jpg','printer-precision.jpg']){
    const data=fs.readFileSync(path.join(root,'assets/printers',image));assert.equal(data[0],255);assert.equal(data[1],216);assert.ok(data.length>10000);
  }
});

test('printing keeps progressing when the employee tab is in the background',async()=>{
  const shared=fixture();signInEmployee(shared);const employee=client(shared,'/printers.html');
  await employee.PRODUCTION.connect(1);
  let ready,interval;
  employee.document={visibilityState:'hidden',body:{dataset:{page:'printers'},classList:{contains:name=>name==='app-body'}},addEventListener(name,callback){if(name==='DOMContentLoaded')ready=callback}};
  employee.setInterval=callback=>{interval=callback;return 1};
  vm.runInContext(productionCore,employee);ready();await employee.PRODUCTION.tick();
  shared.clock.now+=RUN/10;await interval();assert.equal(employee.APP.getOrderById('AACD-002').progress,10);
});

test('tracking links return to the correct profile after authentication',async()=>{
  const employee=loginScreen(fixture(),'?perfil=funcionario&destino=acompanhamento');await employee.submit();assert.equal(employee.context.location.redirect,'tracking.html');
  const partner=loginScreen(fixture(),'?perfil=parceiro&destino=acompanhamento');await signInPartner(partner.context);partner.elements.get('email').value='parceiro@aacd3d.com';partner.elements.get('password').value='Parceiro@2026';await partner.submit();assert.equal(partner.context.location.redirect,'partner-tracking.html');
});

test('fresh presentation starts with three running printers, long queues and no old history',async()=>{
  const shared=fixture({fresh:true}),page=client(shared,'/index.html');await page.APP.ready;
  assert.equal(page.APP.getOrders().length,5);
  assert.equal(page.APP.getOrders().filter(o=>o.status==='production').length,3);
  assert.equal(page.APP.getOrders().filter(o=>o.status==='queue').length,2);
  assert.equal(page.APP.getOrders().filter(o=>o.status==='done'||o.source==='partner').length,0);
  signInEmployee(shared);
  assert.equal(page.PRODUCTION.trackingInfo('AACD-001').remainingMs,240000);
  assert.equal(page.PRODUCTION.trackingInfo('AACD-002').remainingMs,6*3600000);
  assert.equal(page.PRODUCTION.trackingInfo('AACD-003').remainingMs,7*3600000);
  assert.deepEqual(Array.from(page.PRODUCTION.snapshot(2).queue,o=>o.simDurationMs),[6.5*3600000,7*3600000]);
  assert.equal(page.PRODUCTION.snapshot(4).printer.connected,false);
  assert.equal(shared.localStorage.getItem('aacd3d_files_reset'),null);
});

test('opening the public site in advance does not consume the four-minute print',async()=>{
  const shared=fixture({fresh:true}),home=client(shared,'/index.html');await home.APP.ready;
  shared.clock.now+=24*3600000;signInEmployee(shared);
  const employee=client(shared,'/printers.html');await employee.PRODUCTION.tick();
  assert.equal(employee.PRODUCTION.trackingInfo('AACD-001').remainingMs,240000);
  shared.clock.now+=1000;await employee.PRODUCTION.tick();
  assert.equal(employee.PRODUCTION.trackingInfo('AACD-001').remainingMs,239000);
  assert.equal(employee.APP.getOrderById('AACD-001').estimate,'3 min 59 s restantes');
});

test('presentation flow prioritizes a newly approved partner order before the long jobs',async()=>{
  const shared=fixture({fresh:true}),partner=client(shared);await signInPartner(partner);
  const model=await partner.PARTNER.models.upload(new File(['solid model\nendsolid model'],'peca-apresentacao.stl'));
  const request=await partner.PARTNER.submit({...sampleRequest(model.id),quantity:1,item:'Novo suporte personalizado'});
  assert.equal(partner.PARTNER.ownOrders().length,1);
  signInEmployee(shared);const employee=client(shared,'/printers.html');await employee.PRODUCTION.tick();
  await employee.PARTNER.enqueue(request.id,2);
  assert.equal(employee.PRODUCTION.trackingInfo(request.id).position,3);
  await employee.PRODUCTION.reorderQueued(request.id,'first');
  assert.equal(employee.PRODUCTION.trackingInfo(request.id).position,1);
  assert.equal(employee.PRODUCTION.trackingInfo(request.id).waitMs,240000);
  shared.clock.now+=239000;await employee.PRODUCTION.tick();
  assert.equal(employee.PRODUCTION.snapshot(2).active.id,'AACD-001');
  assert.equal(employee.PRODUCTION.snapshot(2).active.estimate,'1 s restantes');
  shared.clock.now+=1000;await employee.PRODUCTION.tick();
  const snapshot=employee.PRODUCTION.snapshot(2);
  assert.equal(employee.APP.getOrderById('AACD-001').status,'done');
  assert.equal(snapshot.active.id,request.id);assert.equal(snapshot.active.progress,0);
  assert.deepEqual(Array.from(snapshot.queue,o=>o.id),['AACD-004','AACD-005']);
  assert.equal(snapshot.active.simDurationMs,RUN);
  assert.equal(partner.PARTNER.ownOrders()[0].status,'production');
  assert.equal(employee.PRODUCTION.trackingInfo('AACD-002').remainingMs,6*3600000-240000);
  assert.equal(employee.PRODUCTION.trackingInfo('AACD-003').remainingMs,7*3600000-240000);
  const reloaded=client(shared,'/printers.html');await reloaded.APP.ready;
  assert.equal(reloaded.PRODUCTION.snapshot(2).active.id,request.id);
  assert.equal(reloaded.PRODUCTION.snapshot(2).finished.length,1);
});

test('the new version clears old local activity and uploads once while keeping access and preferences',async()=>{
  const shared=fixture({fresh:true});signInEmployee(shared);
  shared.localStorage.setItem('aacd3d_orders',JSON.stringify([{id:'OLD',status:'done'}]));
  shared.localStorage.setItem('aacd3d_access',JSON.stringify({contrast:true}));
  shared.localStorage.setItem('unrelated-site-setting','keep');
  shared.indexedDB.records.set('old-model',{id:'old-model',name:'old.stl'});
  const page=client(shared);await page.APP.ready;
  assert.equal(page.APP.getOrderById('OLD'),undefined);assert.equal(shared.indexedDB.records.size,0);
  assert.equal(page.APP.isLogged(),true);assert.equal(page.ACCESSIBILITY.preferences().contrast,true);
  assert.equal(shared.localStorage.getItem('unrelated-site-setting'),'keep');
  await signInPartner(page);const order=await page.PARTNER.submit(sampleRequest());
  const model=await page.PARTNER.models.upload(new File(['solid new'],'new.stl'));
  const reloaded=client(shared);await reloaded.APP.ready;
  assert.equal(reloaded.APP.getOrderById(order.id).status,page.PARTNER.pending);
  assert.equal(shared.indexedDB.records.has(model.id),true);
});

test('restart clears requests, uploads and selections and restores the exact presentation times',async()=>{
  const shared=fixture({fresh:true}),partner=client(shared);await signInPartner(partner);
  await partner.PARTNER.models.upload(new File(['solid old'],'old.stl'));await partner.PARTNER.submit(sampleRequest());
  signInEmployee(shared);const employee=client(shared,'/printers.html');await employee.PRODUCTION.tick();
  shared.clock.now+=120000;await employee.PRODUCTION.tick();
  for(const key of ['aacd3d_selected_model','aacd3d_selectedOrder','aacd3d_search','aacd3d_connectedPrinter'])shared.localStorage.setItem(key,'old');
  employee.sessionStorage.setItem('aacd3d_partner_model','old');employee.sessionStorage.setItem('aacd3d_partner_draft','old');
  employee.ACCESSIBILITY.update({contrast:true});
  const secondTab=client(shared,'/tracking.html');let reloads=0;secondTab.location.reload=()=>reloads++;
  secondTab.sessionStorage.setItem('aacd3d_partner_draft','old');
  await Promise.all([employee.PRODUCTION.resetPresentation(),secondTab.PRODUCTION.tick()]);
  assert.equal(employee.APP.getOrders().length,5);assert.equal(partner.PARTNER.ownOrders().length,0);
  assert.equal(shared.indexedDB.records.size,0);assert.equal(employee.PRODUCTION.trackingInfo('AACD-001').remainingMs,240000);
  assert.equal(employee.PRODUCTION.snapshot(2).finished.length,0);assert.equal(employee.APP.isLogged(),true);
  assert.equal(employee.ACCESSIBILITY.preferences().contrast,true);
  for(const key of ['aacd3d_selected_model','aacd3d_selectedOrder','aacd3d_search','aacd3d_connectedPrinter'])assert.equal(shared.localStorage.getItem(key),null);
  assert.equal(employee.sessionStorage.getItem('aacd3d_partner_draft'),null);
  const event=new Event('storage');Object.defineProperties(event,{key:{value:employee.APP.STORE.epoch},newValue:{value:shared.localStorage.getItem(employee.APP.STORE.epoch)}});secondTab.dispatchEvent(event);
  assert.equal(reloads,1);assert.equal(secondTab.sessionStorage.getItem('aacd3d_partner_draft'),null);
  shared.clock.now+=1000;await employee.PRODUCTION.tick();assert.equal(employee.PRODUCTION.trackingInfo('AACD-001').remainingMs,239000);
});

test('restart rejects partner access and a failed write preserves the previous operation and uploads',async()=>{
  const shared=fixture({fresh:true}),partner=client(shared);await signInPartner(partner);
  await assert.rejects(()=>partner.PRODUCTION.resetPresentation(),/exclusiva do funcionário/);
  const model=await partner.PARTNER.models.upload(new File(['solid keep'],'keep.stl'));
  const request=await partner.PARTNER.submit(sampleRequest());signInEmployee(shared);
  const employee=client(shared,'/printers.html'),before=shared.localStorage.getItem('aacd3d_orders'),epoch=shared.localStorage.getItem('aacd3d_state_epoch');
  shared.localStorage.failNext('aacd3d_orders');await assert.rejects(()=>employee.PRODUCTION.resetPresentation(),/Storage full/);
  assert.equal(shared.localStorage.getItem('aacd3d_orders'),before);assert.equal(shared.localStorage.getItem('aacd3d_state_epoch'),epoch);
  assert.equal(employee.APP.getOrderById(request.id).status,partner.PARTNER.pending);assert.equal(shared.indexedDB.records.has(model.id),true);
});

test('two employee tabs share the four-minute clock and show hours, minutes and seconds',async()=>{
  const shared=fixture({fresh:true});signInEmployee(shared);
  const first=client(shared,'/printers.html'),second=client(shared,'/tracking.html');await first.PRODUCTION.tick();
  shared.clock.now+=1000;await Promise.all([first.PRODUCTION.tick(),second.PRODUCTION.tick()]);
  assert.equal(first.PRODUCTION.trackingInfo('AACD-001').remainingMs,239000);
  assert.equal(first.APP.getOrderById('AACD-002').estimate,'5 h 59 min 59 s restantes');
  assert.match(first.TRACKING.estimate(first.APP.getOrderById('AACD-003')),/6 h 59 min 59 s/);
});

test('the actual printer-page restart buttons open, cancel and reset the operation',async()=>{
  const shared=fixture({fresh:true});signInEmployee(shared);
  const page=client(shared,'/printers.html','?impressora=2');await page.APP.ready;
  const extra=await page.PRODUCTION.addDemo(2);
  const markup=fs.readFileSync(path.join(root,'printers.html'),'utf8');
  const elements=new Map([...markup.matchAll(/\bid="([^"]+)"/g)].map(match=>{
    const element=new LoginElement();element.style={setProperty(){}};element.querySelectorAll=()=>[];element.scrollIntoView=()=>{};
    element.showModal=()=>{element.open=true};element.close=()=>{element.open=false};
    return [match[1],element];
  }));
  let ready;
  page.document={body:{dataset:{page:'printers'}},getElementById:id=>elements.get(id),addEventListener(name,callback){if(name==='DOMContentLoaded')ready=callback}};
  page.history={replaceState(){}};page.APP.toast=()=>{};
  vm.runInContext(fs.readFileSync(path.join(root,'js/printers.js'),'utf8'),page);ready();
  elements.get('openReset').click();assert.equal(elements.get('resetDialog').open,true);
  elements.get('cancelReset').click();assert.equal(elements.get('resetDialog').open,false);
  assert.ok(page.APP.getOrderById(extra.id));
  elements.get('openReset').click();elements.get('confirmReset').click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(elements.get('resetDialog').open,false);assert.equal(elements.get('confirmReset').disabled,false);
  assert.equal(page.APP.getOrderById(extra.id),undefined);assert.equal(page.APP.getOrders().length,5);
  assert.equal(elements.get('controlTitle').textContent,'AACD 3D Printer #02');
  assert.equal(elements.get('controlEstimate').textContent,'4 min restantes');
});


test('hand prosthesis prints in four minutes per unit and the broken printer rejects work',async()=>{
  const shared=fixture({fresh:true});signInEmployee(shared);const page=client(shared,'/printers.html');
  await page.PRODUCTION.tick();
  const request=await page.PRODUCTION.addDemo(1);
  await page.PRODUCTION.reorderQueued(request.id,'first');
  assert.equal(page.PRODUCTION.trackingInfo(request.id).position,1);
  const printer=page.PRODUCTION.snapshot(4).printer;
  assert.equal(printer.broken,true);assert.equal(printer.status,'offline');assert.equal(printer.connected,false);
  await assert.rejects(()=>page.PRODUCTION.connect(4),/disponível/);
  await assert.rejects(()=>page.PRODUCTION.moveQueued(request.id,4),/disponível/);
  const local=fixture();signInEmployee(local);const employee=client(local,'/printers.html');
  const demo=await employee.PRODUCTION.addDemo(3);await employee.PRODUCTION.connect(3);
  local.clock.now+=239000;await employee.PRODUCTION.tick();
  assert.equal(employee.PRODUCTION.snapshot(3).active.id,demo.id);
  assert.equal(employee.PRODUCTION.trackingInfo(demo.id).remainingMs,1000);
  local.clock.now+=1000;await employee.PRODUCTION.tick();
  assert.equal(employee.APP.getOrderById(demo.id).status,'done');
  const partner=client(local);await signInPartner(partner);
  const multi=await partner.PARTNER.submit({...sampleRequest(),modelId:'demo-protese-mao',quantity:2});
  await employee.PARTNER.enqueue(multi.id,3);await employee.PRODUCTION.tick();
  assert.equal(employee.PRODUCTION.trackingInfo(multi.id).remainingMs,480000);
});

test('all bundled STL components are readable by partners and can be submitted',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);
  assert.equal(partner.PARTNER.models.library.length,7);
  for(const model of partner.PARTNER.models.library){
    const record=await partner.PARTNER.models.get(model.id);assert.equal(record.id,model.id);
    const data=fs.readFileSync(path.join(root,model.path));assert.equal(data.length,model.size);
    assert.equal(data.length,84+50*data.readUInt32LE(80));
    await assert.rejects(()=>partner.PARTNER.models.remove(model.id),/excluído/);
    const order=await partner.PARTNER.submit({...sampleRequest(model.id),quantity:1});assert.equal(order.modelId,model.id);
  }
});

test('prioritizing on an idle connected printer starts the selected item immediately',async()=>{
  const shared=fixture();signInEmployee(shared);const page=client(shared,'/printers.html');
  await page.PRODUCTION.connect(3);
  const first=await page.PRODUCTION.addDemo(3),second=await page.PRODUCTION.addDemo(3);
  await page.PRODUCTION.reorderQueued(second.id,'first');
  assert.equal(page.PRODUCTION.snapshot(3).active.id,second.id);
  assert.equal(page.PRODUCTION.snapshot(3).queue[0].id,first.id);
});


test('print now saves the current progress and resumes it after the selected job',async()=>{
  const shared=fixture();signInEmployee(shared);const page=client(shared,'/printers.html');
  await page.PRODUCTION.connect(1);shared.clock.now+=RUN/10;await page.PRODUCTION.tick();
  const saved=page.APP.getOrderById('AACD-002').simElapsedMs;
  const next=await page.PRODUCTION.addDemo(1);
  await page.PRODUCTION.setPaused(1,true);
  shared.clock.now+=60000;
  await page.PRODUCTION.printNow(next.id);
  let snapshot=page.PRODUCTION.snapshot(1);
  assert.equal(snapshot.active.id,next.id);assert.equal(snapshot.printer.paused,false);
  assert.equal(snapshot.queue[0].id,'AACD-002');assert.equal(snapshot.queue[0].suspended,true);
  assert.equal(snapshot.queue[0].simElapsedMs,saved);assert.equal(snapshot.queue[0].progress,10);
  const reload=client(shared,'/printers.html');assert.equal(reload.PRODUCTION.snapshot(1).queue[0].simElapsedMs,saved);
  shared.clock.now+=240000;await page.PRODUCTION.tick();
  snapshot=page.PRODUCTION.snapshot(1);assert.equal(snapshot.active.id,'AACD-002');
  assert.equal(snapshot.active.simElapsedMs,saved);assert.equal(snapshot.active.progress,10);
  shared.clock.now+=60000;await page.PRODUCTION.tick();
  assert.equal(page.PRODUCTION.snapshot(1).active.simElapsedMs,saved+60000);
});

test('repeated switches preserve both jobs and exclude paused elapsed time from waiting estimates',async()=>{
  const shared=fixture();signInEmployee(shared);const page=client(shared,'/printers.html');
  await page.PRODUCTION.connect(1);
  const next=await page.PRODUCTION.addDemo(1);await page.PRODUCTION.printNow(next.id);
  shared.clock.now+=60000;await page.PRODUCTION.tick();
  await page.PRODUCTION.printNow('AACD-002');
  assert.equal(page.APP.getOrderById(next.id).simElapsedMs,60000);
  const third=await page.PRODUCTION.addDemo(1);
  assert.equal(page.PRODUCTION.trackingInfo(third.id).waitMs,RUN+180000);
  await page.PRODUCTION.printNow(next.id);
  assert.equal(page.PRODUCTION.snapshot(1).active.simElapsedMs,60000);
  await assert.rejects(()=>page.PRODUCTION.printNow(next.id),/pedido da fila/);
});

test('print now rejects partner access, disconnected printers and completed orders',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);
  await assert.rejects(()=>partner.PRODUCTION.printNow('AACD-002'),/exclusiva/);
  signInEmployee(shared);const page=client(shared,'/printers.html');
  await assert.rejects(()=>page.PRODUCTION.printNow('AACD-002'),/Conecte/);
  await assert.rejects(()=>page.PRODUCTION.printNow('AACD-003'),/pedido da fila/);
});

test('new STL durations are short, randomized once and stable across reloads and ticks',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);
  const durations=[];
  for(const model of partner.PARTNER.models.library.slice(1)){
    const order=await partner.PARTNER.submit({...sampleRequest(model.id),quantity:1});
    assert.ok(order.simDurationMs>=60000&&order.simDurationMs<=180000);
    durations.push([order.id,order.simDurationMs]);
  }
  signInEmployee(shared);const page=client(shared,'/printers.html');
  await page.PARTNER.enqueue(durations[0][0],3);await page.PRODUCTION.connect(3);
  await page.PRODUCTION.tick();
  const reload=client(shared,'/printers.html');
  for(const [id,duration] of durations)assert.equal(reload.APP.getOrderById(id).simDurationMs,duration);
  assert.equal(page.PRODUCTION.snapshot(3).active.simDurationMs,durations[0][1]);
});


test('registration requires a logo, rejects duplicates and stores a salted password hash',async()=>{
  const shared=fixture(),page=client(shared);
  await assert.rejects(()=>page.PARTNER.login('parceiro@aacd3d.com','Parceiro@2026'),/incorretos/);
  const fields={name:'Oficina Nova',email:'nova@empresa.com',password:'senha123',logo:logoFile()};
  await assert.rejects(()=>page.PARTNER.register({...fields,logo:null}),/logo/);
  await assert.rejects(()=>page.PARTNER.register({...fields,logo:new File(['text'],'logo.png',{type:'image/png'})}),/imagem/);
  await assert.rejects(()=>page.PARTNER.register({...fields,logo:{size:1024*1024+1}}),/1 MB/);
  await assert.rejects(()=>page.PARTNER.register({...fields,password:'123'}),/6 caracteres/);
  const account=await page.PARTNER.register(fields);
  assert.equal(account.name,fields.name);assert.ok(account.logo.startsWith('data:image/png;base64,'));
  assert.equal(account.passwordHash,undefined);assert.equal(account.salt,undefined);
  const stored=shared.localStorage.getItem('aacd3d_partner_accounts');assert.ok(!stored.includes(fields.password));
  await assert.rejects(()=>page.PARTNER.register({...fields,email:'NOVA@EMPRESA.COM'}),/já está cadastrado/);
  page.PARTNER.logout();await assert.rejects(()=>page.PARTNER.login(fields.email,'wrong'),/incorretos/);
  await page.PARTNER.login(fields.email,fields.password);assert.equal(page.PARTNER.session().partnerId,account.partnerId);
});

test('companies keep separate models, orders and printers while employees see logos and all equipment',async()=>{
  const shared=fixture(),first=client(shared),second=client(shared);
  await first.PARTNER.register({name:'Empresa A',email:'a@empresa.com',password:'senha123',logo:logoFile()});
  const firstId=first.PARTNER.session().partnerId;
  const model=await first.PARTNER.models.upload(new File(['solid a'],'a.stl'));
  await first.PARTNER.submit(sampleRequest(model.id));
  const printer=await first.PARTNER.registerPrinter({name:'Impressora A',model:'Ender 3',material:'PLA'});
  await assert.rejects(()=>first.PARTNER.registerPrinter({name:'Impressora A',model:'Ender 3',material:'PLA'}),/Já existe/);
  await assert.rejects(()=>first.PARTNER.registerPrinter({name:'',model:'Ender 3',material:'PLA'}),/Preencha/);
  await second.PARTNER.register({name:'Empresa B',email:'b@empresa.com',password:'senha456',logo:logoFile()});
  assert.equal(second.PARTNER.partnerPrinters().length,0);assert.equal(second.PARTNER.ownOrders().length,0);
  assert.equal(await second.PARTNER.models.get(model.id),null);assert.equal(second.PARTNER.company(firstId),null);
  assert.equal(second.PARTNER.companies().length,0);assert.equal(second.PARTNER.employeePrinters().length,0);
  await second.PARTNER.registerPrinter({name:'Impressora B',model:'Prusa',material:'PETG'});
  const reload=client(shared);await reload.PARTNER.login('a@empresa.com','senha123');
  assert.equal(reload.PARTNER.partnerPrinters()[0].id,printer.id);
  signInEmployee(shared);const employee=client(shared,'/partner-review.html');
  assert.equal(employee.PARTNER.companies().length,2);assert.equal(employee.PARTNER.employeePrinters().length,2);
  assert.ok(employee.PARTNER.companyMarkup(firstId).includes('data:image/png;base64,'));
  assert.equal(employee.PARTNER.company(firstId).passwordHash,undefined);
});

test('the registration form saves the person and company separately',async()=>{
  const screen=loginScreen(fixture(),'?perfil=parceiro');
  screen.elements.get('partnerRegisterLink').click();
  assert.equal(screen.elements.get('loginForm').hidden,true);assert.equal(screen.elements.get('partnerRegisterForm').hidden,false);
  screen.elements.get('registerName').value='Júlia Monteiro';screen.elements.get('registerCompany').value='Empresa Apresentação';screen.elements.get('registerEmail').value='apresentacao@empresa.com';
  screen.elements.get('registerPassword').value='senha123';screen.elements.get('registerLogo').files=[logoFile()];
  screen.elements.get('partnerRegisterForm').reportValidity=()=>true;
  screen.elements.get('partnerRegisterForm').dispatchEvent(new Event('submit',{cancelable:true}));
  while(screen.elements.get('registerSubmit').disabled)await new Promise(resolve=>setTimeout(resolve,10));
  assert.equal(screen.context.location.redirect,'partner.html');assert.equal(screen.context.PARTNER.session().company,'Empresa Apresentação');
});


test('partner printers appear across employee tabs and support the entire printing lifecycle',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);signInEmployee(shared);
  const staff=client(shared,'/printers.html');let changes=0;
  staff.addEventListener('production:change',event=>{if(event.detail.structural)changes++});
  const equipment=await partner.PARTNER.registerPrinter({name:'Equipamento compartilhado',model:'Ender 3',material:'PLA'});
  const event=new Event('storage');Object.defineProperty(event,'key',{value:staff.APP.STORE.partnerPrinters});staff.dispatchEvent(event);
  assert.equal(changes,1);assert.equal(staff.APP.getPrinterById(equipment.id).company,'Conecta Saúde');
  const request=await partner.PARTNER.submit({...sampleRequest('handi-palma-direita'),quantity:1});
  await staff.PARTNER.enqueue(request.id,equipment.id);await staff.PRODUCTION.connect(equipment.id);
  shared.clock.now+=10000;await staff.PRODUCTION.tick();
  const saved=staff.APP.getOrderById(request.id).simElapsedMs;
  assert.equal(saved,10000);assert.equal(staff.PRODUCTION.snapshot(equipment.id).active.id,request.id);
  await staff.PRODUCTION.setPaused(equipment.id,true);shared.clock.now+=30000;await staff.PRODUCTION.tick();
  assert.equal(staff.APP.getOrderById(request.id).simElapsedMs,saved);
  const replacement=await staff.PRODUCTION.addDemo(equipment.id);await staff.PRODUCTION.printNow(replacement.id);
  shared.clock.now+=240000;await staff.PRODUCTION.tick();
  assert.equal(staff.PRODUCTION.snapshot(equipment.id).active.id,request.id);
  assert.equal(staff.APP.getOrderById(request.id).simElapsedMs,saved);
  shared.clock.now+=staff.APP.getOrderById(request.id).simDurationMs;await staff.PRODUCTION.tick();
  assert.equal(partner.PARTNER.ownOrders()[0].status,'done');
  const reload=client(shared,'/printers.html');assert.equal(reload.PRODUCTION.snapshot(equipment.id).finished.length,2);
  await reload.PRODUCTION.disconnect(equipment.id);assert.equal(reload.PRODUCTION.snapshot(equipment.id).printer.connected,false);
});

test('previously registered printers remain available after an operation reset without duplication',async()=>{
  const shared=fixture({fresh:true});signInEmployee(shared);
  shared.localStorage.setItem('aacd3d_partner_printers',JSON.stringify([{id:'legacy-partner-printer',partnerId:'existing-company',name:'Impressora antiga',company:'Empresa existente',model:'Prusa',material:'PETG'}]));
  const staff=client(shared,'/printers.html');assert.equal(staff.APP.getPrinters().length,5);
  await staff.PRODUCTION.connect('legacy-partner-printer');await staff.PRODUCTION.addDemo('legacy-partner-printer');await staff.PRODUCTION.tick();
  assert.equal(staff.PRODUCTION.snapshot('legacy-partner-printer').active.status,'production');
  await staff.PRODUCTION.resetPresentation();assert.equal(staff.APP.getPrinters().length,5);
  assert.equal(staff.PRODUCTION.snapshot('legacy-partner-printer').queue.length,0);
  await staff.PRODUCTION.connect('legacy-partner-printer');assert.equal(staff.APP.getPrinters().filter(p=>p.id==='legacy-partner-printer').length,1);
});

test('new requests use the signed-in person and company instead of fields supplied by the form',async()=>{
  const shared=fixture(),partner=client(shared);
  await partner.PARTNER.register({name:'Júlia Monteiro',company:'Atlas Impressão',email:'julia@atlas.com',password:'senha123',logo:logoFile()});
  const order=await partner.PARTNER.submit({...sampleRequest(),requestedName:'Outra pessoa',company:'Outra empresa'});
  assert.equal(order.requestedName,'Júlia Monteiro');assert.equal(order.company,'Atlas Impressão');
  assert.equal(order.requestedBy,'julia@atlas.com');
  signInEmployee(shared);const staff=client(shared,'/partner-review.html');
  assert.equal(staff.PARTNER.employeeOrders()[0].requestedName,'Júlia Monteiro');
  assert.ok(staff.PARTNER.companyMarkup(partner.PARTNER.session().partnerId).includes('Atlas Impressão'));
});

test('the online directory includes connected accounts and removes logged-out and expired sessions',async()=>{
  const shared=fixture(),partner=client(shared);assert.equal(partner.PARTNER.onlinePeople().length,0);
  signInEmployee(shared);const staff=client(shared,'/partner-network.html');const initial=staff.PARTNER.onlinePeople().length;
  assert.equal(initial,0);assert.ok(staff.PARTNER.directoryPeople().filter(person=>person.illustrative).length>=6);
  await partner.PARTNER.register({name:'Júlia Monteiro',company:'Atlas Impressão',email:'julia@atlas.com',password:'senha123',logo:logoFile()});
  assert.equal(staff.PARTNER.onlinePeople().length,initial+1);
  await partner.PARTNER.login('julia@atlas.com','senha123');partner.PARTNER.logout();
  assert.equal(staff.PARTNER.onlinePeople().length,initial);
  await partner.PARTNER.login('julia@atlas.com','senha123');shared.clock.now+=91000;
  assert.equal(staff.PARTNER.onlinePeople().length,initial);
  partner.PARTNER.touchPresence();assert.equal(staff.PARTNER.onlinePeople().length,initial+1);
});

test('partner printer registration during an employee tick cannot lose either equipment or queue progress',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);signInEmployee(shared);const staff=client(shared,'/printers.html');
  await staff.PRODUCTION.connect(1);shared.clock.now+=60000;
  const [printer]=await Promise.all([partner.PARTNER.registerPrinter({name:'Impressora concorrente',model:'K1',material:'PLA'}),staff.PRODUCTION.tick()]);
  assert.ok(staff.APP.getPrinterById(printer.id));assert.equal(staff.APP.getOrderById('AACD-002').simElapsedMs,60000);
  await staff.PRODUCTION.connect(printer.id);assert.equal(staff.APP.getPrinters().filter(p=>p.id===printer.id).length,1);
});

const sampleSuggestion=()=>({...sampleRequest(),quantity:1,requestKind:'suggestion',modelId:undefined,item:'Órtese para apoio de punho',type:'Órtese',description:'Uma peça leve para apoiar o punho, com ajuste da fixação.'});

test('suggestions keep the partner description without a model and cannot be queued prematurely',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);
  const request=await partner.PARTNER.submit({...sampleSuggestion(),modelId:'demo-protese-mao',needsModel:false,status:'queue'});
  assert.equal(request.modelId,null);assert.equal(request.file,null);assert.equal(request.needsModel,true);
  assert.equal(request.status,partner.PARTNER.pending);assert.equal(request.description,sampleSuggestion().description);
  assert.match(partner.TRACKING.estimate(request),/aguardando modelo 3D/);
  assert.equal(partner.PARTNER.ownOrders()[0].id,request.id);
  signInEmployee(shared);const staff=client(shared,'/partner-review.html');
  await assert.rejects(()=>staff.PARTNER.enqueue(request.id,3),/Anexe um modelo 3D/);
  assert.equal(staff.APP.getOrderById(request.id).status,partner.PARTNER.pending);
  await assert.rejects(()=>partner.PARTNER.submit({...sampleSuggestion(),description:'curta'}),/10 caracteres/);
  await assert.rejects(()=>partner.PARTNER.submit({...sampleRequest(),modelId:undefined}),/modelo 3D/);
});

test('employee attaches a library model and the same suggestion completes the production lifecycle',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);
  const request=await partner.PARTNER.submit(sampleSuggestion());signInEmployee(shared);
  const staff=client(shared,'/partner-review.html');let updates=0;staff.addEventListener('partner:data',()=>updates++);
  const attached=await staff.PARTNER.attachModel(request.id,{modelId:'handi-falange-distal'});
  assert.equal(attached.id,request.id);assert.equal(attached.needsModel,false);assert.equal(attached.requestKind,'suggestion');
  assert.equal(attached.modelAttachedBy,'gabriel@aacd3d.com');assert.ok(attached.modelAttachedAt);assert.equal(updates,1);
  assert.equal((await partner.PARTNER.models.get(attached.modelId)).id,'handi-falange-distal');
  assert.ok(attached.simDurationMs>=60000&&attached.simDurationMs<=180000);
  await staff.PARTNER.enqueue(request.id,3);await staff.PRODUCTION.connect(3);
  shared.clock.now+=attached.simDurationMs;await staff.PRODUCTION.tick();
  assert.equal(partner.PARTNER.ownOrders()[0].status,'done');assert.equal(partner.PARTNER.ownOrders()[0].progress,100);
  assert.equal(partner.PARTNER.ownOrders()[0].description,sampleSuggestion().description);
});

test('employee-uploaded model bytes belong to the requesting company and remain private to other partners',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);
  const request=await partner.PARTNER.submit(sampleSuggestion());signInEmployee(shared);
  const staff=client(shared,'/partner-review.html'),file=new File(['solid suporte\nendsolid suporte'],'suporte-punho.stl');
  const attached=await staff.PARTNER.attachModel(request.id,{file});
  const record=await partner.PARTNER.models.get(attached.modelId);
  assert.equal(await record.blob.text(),await file.text());assert.equal(record.ownerId,partner.PARTNER.session().partnerId);
  assert.equal(attached.file,file.name);assert.equal(partner.PARTNER.ownOrders()[0].needsModel,false);
  const other=client(shared);await other.PARTNER.register({name:'Outra Pessoa',company:'Outra Organização',email:'outra@example.test',password:'senha123',logo:logoFile()});
  assert.equal(await other.PARTNER.models.get(attached.modelId),null);assert.equal(other.PARTNER.ownOrders().length,0);
});

test('attachments reject partner controls, invalid files, missing requests and duplicate files',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);
  const request=await partner.PARTNER.submit(sampleSuggestion());
  await assert.rejects(()=>partner.PARTNER.attachModel(request.id,{modelId:'demo-protese-mao'}),/exclusiva do funcionário/);
  await assert.rejects(()=>partner.PRODUCTION.attachPartnerModel(request.id,{id:'bad',name:'bad.stl'}),/exclusiva do funcionário/);
  signInEmployee(shared);const staff=client(shared,'/partner-review.html');
  await assert.rejects(()=>staff.PARTNER.attachModel('missing',{modelId:'demo-protese-mao'}),/aguardando um arquivo/);
  await assert.rejects(()=>staff.PARTNER.attachModel(request.id,{file:new File(['text'],'bad.txt')}),/STL, OBJ ou 3MF/);
  await assert.rejects(()=>staff.PARTNER.attachModel(request.id,{file:new File([],'empty.stl')}),/não vazio/);
  await assert.rejects(()=>staff.PARTNER.attachModel(request.id,{file:{name:'large.stl',size:51*1024*1024}}),/50 MB/);
  await assert.rejects(()=>staff.PARTNER.attachModel(request.id,{modelId:'other-company-model'}),/Selecione um arquivo/);
  await staff.PARTNER.attachModel(request.id,{modelId:'demo-protese-mao'});
  await assert.rejects(()=>staff.PARTNER.attachModel(request.id,{modelId:'handi-falange-distal'}),/aguardando um arquivo/);
});

test('failed and concurrent attachments preserve the request and leave no orphan uploads',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);
  const request=await partner.PARTNER.submit(sampleSuggestion());signInEmployee(shared);
  const staff=client(shared,'/partner-review.html'),other=client(shared,'/partner-review.html');
  shared.localStorage.failNext('aacd3d_orders');
  await assert.rejects(()=>staff.PARTNER.attachModel(request.id,{file:new File(['solid a'],'a.stl')}),/Storage full/);
  assert.equal(shared.indexedDB.records.size,0);assert.equal(staff.APP.getOrderById(request.id).needsModel,true);
  const results=await Promise.allSettled([staff.PARTNER.attachModel(request.id,{file:new File(['solid a'],'a.stl')}),other.PARTNER.attachModel(request.id,{file:new File(['solid b'],'b.stl')})]);
  assert.equal(results.filter(result=>result.status==='fulfilled').length,1);assert.equal(shared.indexedDB.records.size,1);
  assert.equal(staff.APP.getOrders().filter(order=>order.id===request.id).length,1);
});

test('new registered people lead the directory and reference brands never inflate online counts',async()=>{
  const shared=fixture();signInEmployee(shared);const staff=client(shared,'/partner-network.html'),partner=client(shared);
  assert.equal(staff.PARTNER.onlinePeople().length,0);
  const reference=staff.PARTNER.directoryPeople();assert.ok(reference.length>=6);assert.ok(reference.every(p=>p.illustrative&&!p.online));
  for(const person of reference){assert.ok(fs.existsSync(path.join(root,person.logo)));assert.ok(fs.statSync(path.join(root,person.logo)).size>100)}
  const account=await partner.PARTNER.register({name:'Júlia Monteiro',company:'Oficina Nova',email:'julia@example.test',password:'senha123',logo:logoFile()});
  const person=staff.PARTNER.directoryPeople()[0];assert.equal(person.id,account.partnerId);assert.equal(person.name,account.name);assert.equal(person.company,account.company);
  assert.equal(person.online,true);assert.equal(person.illustrative,false);assert.equal(person.logo,account.logo);
  assert.equal(staff.PARTNER.onlinePeople().length,1);assert.equal(person.passwordHash,undefined);
  partner.PARTNER.logout();assert.equal(staff.PARTNER.onlinePeople().length,0);
  assert.equal(staff.PARTNER.directoryPeople().find(p=>p.id===account.partnerId).online,false);
});

function markupElements(name){
  const html=fs.readFileSync(path.join(root,name),'utf8');
  return new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(match=>{const element=new LoginElement();element.style={setProperty(){}};element.scrollIntoView=()=>{};return [match[1],element]}));
}

test('the people page updates immediately when a new registration arrives from another tab',async()=>{
  const shared=fixture();signInEmployee(shared);const staff=client(shared,'/partner-network.html'),partner=client(shared),elements=markupElements('partner-network.html');let ready;
  elements.get('networkStatus').value='all';
  staff.document={getElementById:id=>elements.get(id),addEventListener(name,callback){if(name==='DOMContentLoaded')ready=callback}};staff.setInterval=()=>1;
  vm.runInContext(fs.readFileSync(path.join(root,'js/partner-network.js'),'utf8'),staff);ready();
  assert.equal(elements.get('networkOnlineCount').textContent,0);
  await partner.PARTNER.register({name:'Marina Nova',company:'Empresa Recém-cadastrada',email:'marina@example.test',password:'senha123',logo:logoFile()});
  const event=new Event('storage');Object.defineProperty(event,'key',{value:'aacd3d_partner_presence'});staff.dispatchEvent(event);
  assert.equal(elements.get('networkOnlineCount').textContent,1);assert.equal(elements.get('networkCompanyCount').textContent,1);
  assert.match(elements.get('networkPeople').innerHTML,/Marina Nova/);assert.match(elements.get('networkPeople').innerHTML,/Online agora/);
  elements.get('networkStatus').value='online';elements.get('networkStatus').dispatchEvent(new Event('change'));
  assert.ok(!elements.get('networkPeople').innerHTML.includes('Perfil de referência'));
  assert.match(elements.get('networkPeople').innerHTML,/Empresa Recém-cadastrada/);
});

test('employee review form displays the suggestion, attaches a model and enables approval for the same request',async()=>{
  const shared=fixture(),partner=client(shared);await signInPartner(partner);
  const request=await partner.PARTNER.submit(sampleSuggestion());signInEmployee(shared);
  const staff=client(shared,'/partner-review.html'),elements=markupElements('partner-review.html');let ready;
  staff.document={getElementById:id=>elements.get(id),querySelectorAll:()=>[],addEventListener(name,callback){if(name==='DOMContentLoaded')ready=callback}};staff.APP.toast=()=>{};
  vm.runInContext(fs.readFileSync(path.join(root,'js/partner-review.js'),'utf8'),staff);ready();
  const list=elements.get('partnerReviewList');assert.match(list.innerHTML,/Sugestão de peça/);assert.match(list.innerHTML,/Uma peça leve para apoiar o punho/);
  assert.match(list.innerHTML,/Anexe o modelo 3D para liberar a aprovação/);
  const attach={dataset:{attachOrder:request.id},elements:{modelFile:{files:[]},modelId:{value:'handi-falange-distal'}},querySelector:()=>({disabled:false})};attach.closest=()=>attach;
  const event=new Event('submit',{cancelable:true});Object.defineProperty(event,'target',{value:attach});list.dispatchEvent(event);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(staff.APP.getOrderById(request.id).needsModel,false);assert.match(list.innerHTML,/Conferir modelo 3D/);
  assert.ok(!list.innerHTML.includes('Anexe o modelo 3D para liberar a aprovação'));
  const approval={dataset:{reviewOrder:request.id},elements:{printerId:{value:'3'}},querySelector:()=>({disabled:false})};approval.closest=()=>approval;
  const submit=new Event('submit',{cancelable:true});Object.defineProperty(submit,'target',{value:approval});list.dispatchEvent(submit);await new Promise(resolve=>setImmediate(resolve));
  assert.equal(staff.APP.getOrderById(request.id).status,'queue');assert.equal(elements.get('reviewSuccess').hidden,false);
});

async function requestScreen(search='',libraryError=false){
  const shared=fixture(),page=client(shared,'/partner-request.html',search);await signInPartner(page);
  const elements=markupElements('partner-request.html'),form=elements.get('partnerRequestForm');
  const fields={item:elements.get('partnerItem'),type:elements.get('partnerType'),quantity:elements.get('partnerQuantity'),reference:elements.get('partnerReference'),description:elements.get('partnerDescription'),modelId:elements.get('partnerModel')};
  Object.assign(fields.item,{value:'Apoio de punho'});fields.type.value='Órtese';fields.quantity.value='1';fields.description.value='Precisamos de um apoio leve para o punho.';fields.modelId.value='demo-protese-mao';
  const modes=['suggestion','model'].map(value=>{const mode=new LoginElement();mode.value=value;return mode});
  form.elements=fields;form.querySelectorAll=()=>modes;form.reportValidity=()=>true;
  let ready;page.document={body:{classList:{contains:()=>false,add(){}}},querySelectorAll:()=>[],getElementById:id=>elements.get(id),addEventListener(name,callback){if(name==='DOMContentLoaded')ready=callback}};
  page.scrollTo=()=>{};
  page.FormData=class{constructor(){this.data=new Map([...Object.entries(fields).filter(([,input])=>!input.disabled).map(([name,input])=>[name,input.value]),['requestKind',modes.find(mode=>mode.checked)?.value]])}[Symbol.iterator](){return this.data[Symbol.iterator]()}};
  if(libraryError)page.PARTNER.models.list=async()=>{throw new Error('Biblioteca indisponível')};
  vm.runInContext(fs.readFileSync(path.join(root,'js/partner-request.js'),'utf8'),page);await ready();
  return {page,elements,form,modes,fields,async submit(){form.dispatchEvent(new Event('submit',{cancelable:true}));await new Promise(resolve=>setImmediate(resolve))}};
}

test('the partner request form starts in suggestion mode and submits without a model even if the library fails',async()=>{
  const screen=await requestScreen('',true);
  assert.equal(screen.modes[0].checked,true);assert.equal(screen.fields.modelId.disabled,true);
  assert.equal(screen.elements.get('partnerModelSection').hidden,true);assert.equal(screen.elements.get('partnerSubmit').disabled,false);
  await screen.submit();const request=screen.page.PARTNER.ownOrders()[0];
  assert.equal(request.requestKind,'suggestion');assert.equal(request.modelId,null);assert.equal(request.needsModel,true);
  assert.equal(screen.elements.get('partnerRequestSuccess').hidden,false);assert.match(screen.elements.get('partnerSuccessMessage').textContent,/anexar o arquivo/);
});

test('the model request form keeps the existing viewer flow and accepts optional description',async()=>{
  const screen=await requestScreen('?modo=modelo');
  assert.equal(screen.modes[1].checked,true);assert.equal(screen.fields.modelId.disabled,false);
  assert.equal(screen.elements.get('partnerModelSection').hidden,false);assert.equal(screen.fields.description.required,false);
  screen.fields.description.value='';await screen.submit();
  const request=screen.page.PARTNER.ownOrders()[0];assert.equal(request.requestKind,'model');assert.equal(request.modelId,'demo-protese-mao');assert.equal(request.needsModel,false);
});

test('presence refreshes leave pending review controls intact',async()=>{
  const shared=fixture();signInEmployee(shared);const staff=client(shared,'/partner-review.html');let data=0,presence=0;
  staff.addEventListener('partner:data',()=>data++);staff.addEventListener('partner:presence',()=>presence++);
  const event=new Event('storage');Object.defineProperty(event,'key',{value:'aacd3d_partner_presence'});staff.dispatchEvent(event);
  assert.equal(data,0);assert.equal(presence,1);
});

test('the logo catalog has readable local assets and the reference network uses distinct organizations',()=>{
  const shared=fixture();signInEmployee(shared);const page=client(shared,'/partner-network.html'),logos=page.PARTNER.logoPresets;
  assert.equal(logos.length,8);assert.equal(new Set(logos.map(logo=>logo.id)).size,logos.length);
  for(const logo of logos){
    const file=path.join(root,logo.src);assert.ok(fs.existsSync(file));assert.ok(fs.statSync(file).size>100);
    if(logo.src.endsWith('.svg')){
      const svg=fs.readFileSync(file,'utf8');assert.ok(svg.includes('<svg'));assert.ok(!/<script|foreignObject|\bonload=|javascript:/i.test(svg));
    }
  }
  const usp=logos.find(logo=>logo.id==='usp');assert.equal(usp.src,'assets/network/usp.svg');
  assert.match(fs.readFileSync(path.join(root,usp.src),'utf8'),/fill:#142d69/);
  const people=page.PARTNER.directoryPeople();assert.equal(new Set(people.map(p=>p.company)).size,people.length);
  assert.ok(new Set(people.map(p=>p.category)).size>=3);assert.ok(new Set(people.map(p=>p.city)).size>=5);
  assert.ok(people.every(p=>!p.online&&p.illustrative));
});

test('registration with a preset works without a file and preserves the logo in login and employee views',async()=>{
  const shared=fixture(),partner=client(shared);
  const account=await partner.PARTNER.register({name:'Júlia Monteiro',company:'Projeto Acadêmico',email:'preset@example.test',password:'senha123',logoPreset:'ufabc'});
  assert.equal(account.logo,'assets/network/ufabc.png');assert.equal(account.logoPreset,'ufabc');assert.equal(account.company,'Projeto Acadêmico');
  partner.PARTNER.logout();const reload=client(shared);await reload.PARTNER.login('preset@example.test','senha123');
  assert.equal(reload.PARTNER.session().logo,'assets/network/ufabc.png');
  signInEmployee(shared);const staff=client(shared,'/partner-network.html'),person=staff.PARTNER.onlinePeople()[0];
  assert.equal(person.name,account.name);assert.equal(person.logoBackground,'#174c3c');
  assert.match(staff.PARTNER.companyMarkup(account.partnerId),/background:#174c3c/);
});

test('registration rejects unknown logo paths and ambiguous upload plus preset choices',async()=>{
  const page=client(fixture()),fields={name:'Parceiro',company:'Organização',email:'logo@example.test',password:'senha123'};
  await assert.rejects(()=>page.PARTNER.register({...fields,logoPreset:'https://example.test/logo.svg'}),/logo disponível/);
  await assert.rejects(()=>page.PARTNER.register({...fields,logoPreset:'../../private.svg'}),/logo disponível/);
  await assert.rejects(()=>page.PARTNER.register({...fields,logoPreset:'usp',logo:logoFile()}),/logo pronta ou envie/);
  await assert.rejects(()=>page.PARTNER.register(fields),/Escolha uma logo/);
  assert.equal(page.PARTNER.session(),null);
});

function fillRegistration(screen){
  screen.elements.get('partnerRegisterLink').click();
  screen.elements.get('registerName').value='Júlia Monteiro';screen.elements.get('registerEmail').value='form-logo@example.test';screen.elements.get('registerPassword').value='senha123';
  screen.elements.get('partnerRegisterForm').reportValidity=()=>true;
}
async function submitRegistration(screen){
  screen.elements.get('partnerRegisterForm').dispatchEvent(new Event('submit',{cancelable:true}));
  while(screen.elements.get('registerSubmit').disabled)await new Promise(resolve=>setTimeout(resolve,10));
}

test('the registration picker previews logos, updates an empty organization and submits without uploading',async()=>{
  const screen=loginScreen(fixture(),'?perfil=parceiro');fillRegistration(screen);
  screen.selectLogo('usp');assert.equal(screen.elements.get('registerLogoPreview').src,'assets/network/usp.svg');
  assert.equal(screen.elements.get('registerLogoPreview').hidden,false);assert.equal(screen.elements.get('registerCompany').value,'Universidade de São Paulo');
  assert.equal(screen.logoButtons.find(button=>button.dataset.logoPreset==='usp').getAttribute('aria-pressed'),'true');
  screen.selectLogo('ufabc');assert.equal(screen.elements.get('registerCompany').value,'Universidade Federal do ABC');
  assert.equal(screen.elements.get('registerLogoPreview').getAttribute('style'),'background:#174c3c');
  assert.equal(screen.logoButtons.find(button=>button.dataset.logoPreset==='usp').getAttribute('aria-pressed'),'false');
  await submitRegistration(screen);assert.equal(screen.context.location.redirect,'partner.html');
  assert.equal(screen.context.PARTNER.session().logoPreset,'ufabc');
});

test('changing the suggested logo preserves a custom organization name and supports switching to an upload',async()=>{
  const screen=loginScreen(fixture(),'?perfil=parceiro');fillRegistration(screen);
  screen.elements.get('registerCompany').value='Minha Organização';screen.selectLogo('bosch');screen.selectLogo('weg');
  assert.equal(screen.elements.get('registerCompany').value,'Minha Organização');
  screen.elements.get('registerLogo').files=[logoFile()];screen.elements.get('registerLogo').dispatchEvent(new Event('change'));
  assert.equal(screen.elements.get('registerLogoPreview').src,'blob:logo-1');
  assert.ok(screen.logoButtons.every(button=>button.getAttribute('aria-pressed')==='false'));
  await submitRegistration(screen);assert.equal(screen.context.PARTNER.session().logoPreset,null);
  assert.ok(screen.context.PARTNER.session().logo.startsWith('data:image/png;base64,'));
});

test('choosing a preset after a file releases the old preview and saves the preset',async()=>{
  const screen=loginScreen(fixture(),'?perfil=parceiro');fillRegistration(screen);
  screen.elements.get('registerLogo').files=[logoFile()];screen.elements.get('registerLogo').dispatchEvent(new Event('change'));
  screen.selectLogo('mackenzie');assert.deepEqual(screen.revoked,['blob:logo-1']);
  assert.equal(screen.elements.get('registerLogo').value,'');assert.equal(screen.elements.get('registerLogoPreview').getAttribute('style'),'background:#b31b34');
  await submitRegistration(screen);assert.equal(screen.context.PARTNER.session().logoPreset,'mackenzie');
  assert.equal(screen.context.PARTNER.session().logo,'assets/network/mackenzie.svg');
});
