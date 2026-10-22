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
  const context={localStorage:shared.localStorage,sessionStorage:storage(),indexedDB:shared.indexedDB,crypto:webcrypto,URLSearchParams,Event,CustomEvent,Date:shared.ClockDate,console,setTimeout,clearTimeout,navigator:{locks:shared.locks},
    location:{pathname,search,replace(url){this.redirect=url}},
    document:{addEventListener(){}},
    addEventListener:events.addEventListener.bind(events),dispatchEvent:events.dispatchEvent.bind(events)};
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
function signInPartner(context,remember=false){return context.PARTNER.login('parceiro@aacd3d.com','Parceiro@2026',remember)}
function signInEmployee(shared){
  const local=shared.localStorage;
  local.setItem('aacdLoggedIn','true');local.setItem('aacdSession','employee-demo-session');local.setItem('aacdSessionExpires',shared.clock.now+30*24*3600000);local.setItem('aacdUserEmail','gabriel@aacd3d.com');local.setItem('aacdUserName','Gabriel');
}
function sampleRequest(modelId='demo-protese-mao'){
  return {item:'Suporte de demonstração',type:'Componente personalizado',quantity:3,reference:'PI-042',description:'Peça de teste do fluxo de parceria.',modelId};
}

test('partner login rejects bad credentials and never grants employee access',()=>{
  const shared=fixture(),partner=client(shared);
  assert.throws(()=>partner.PARTNER.login('gabriel@aacd3d.com','AACD@2026',false),/incorretos/);
  assert.equal(partner.PARTNER.session(),null);
  signInPartner(partner);
  assert.equal(partner.PARTNER.session().company,'Conecta Saúde');
  assert.equal(partner.APP.isLogged(),false);
  assert.equal(shared.localStorage.getItem('aacdLoggedIn'),null);
  assert.equal(partner.PARTNER.requireEmployee(),false);
  assert.equal(partner.location.redirect,'login.html?perfil=funcionario&destino=parceiros');
});

test('partner and employee sessions coexist and partner logout preserves employee login',()=>{
  const shared=fixture();signInEmployee(shared);
  const partner=client(shared);signInPartner(partner,true);partner.PARTNER.logout();
  assert.equal(partner.PARTNER.session(),null);
  assert.equal(partner.APP.isLogged(),true);
  assert.equal(shared.localStorage.getItem('aacdSession'),'employee-demo-session');
  assert.equal(partner.location.redirect,'login.html?perfil=parceiro');
});

test('expired partner sessions cannot access or submit requests',async()=>{
  const context=client(fixture());signInPartner(context);
  context.sessionStorage.setItem('aacd3d_partner_session',JSON.stringify({email:'parceiro@aacd3d.com',expires:Date.now()-1}));
  assert.equal(context.PARTNER.requirePartner(),false);
  await assert.rejects(()=>context.PARTNER.submit(sampleRequest()),/sessão expirou/);
});

test('uploaded file bytes persist and other companies and legacy uploads stay private',async()=>{
  const shared=fixture(),partner=client(shared);signInPartner(partner);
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
  const shared=fixture(),partner=client(shared);signInPartner(partner);
  const beforePrinters=shared.localStorage.getItem('aacd3d_printers');
  const order=await partner.PARTNER.submit({...sampleRequest(),status:'queue',printerId:1,partnerId:'spoofed'});
  assert.equal(order.id,'AACD-004');assert.equal(order.status,partner.PARTNER.pending);assert.equal(order.printerId,null);assert.equal(order.partnerId,'parceiro-demo');
  assert.equal(partner.PARTNER.ownOrders().length,1);
  assert.equal(partner.PARTNER.ownOrders()[0].quantity,3);
  assert.equal(shared.localStorage.getItem('aacd3d_printers'),beforePrinters);
  const employeeView=partner.APP.getOrderById(order.id);
  assert.equal(partner.APP.statusLabel(employeeView.status),'Aguardando análise');
  await assert.rejects(()=>partner.PARTNER.enqueue(order.id,1),/exclusiva do funcionário/);
});

test('employee reviews the same binary model and queues the request exactly once',async()=>{
  const shared=fixture(),partner=client(shared);signInPartner(partner);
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
  const shared=fixture(),partner=client(shared);signInPartner(partner);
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

test('new pages have valid local links and scripts with no duplicate element IDs',()=>{
  const pages=['index.html','login.html','dashboard.html','printers.html','orders.html','order-details.html','new-request.html','tracking.html','partner-tracking.html','partner-login.html','partner.html','partner-files.html','partner-request.html','partner-review.html'];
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
  const body=new LoginElement();body.dataset.page='login';
  const ready=[];
  context.document={body,getElementById:id=>elements.get(id),querySelectorAll:selector=>selector==='[data-login-role]'?buttons:[],addEventListener(name,callback){if(name==='DOMContentLoaded')ready.push(callback)}};
  context.history={replaceState(_state,_title,url){const parsed=new URL(url,'http://localhost');context.location.pathname=parsed.pathname;context.location.search=parsed.search}};
  context.btoa=btoa;
  elements.get('loginForm').reportValidity=()=>!!elements.get('email').value&&!!elements.get('password').value;
  vm.runInContext(fs.readFileSync(path.join(root,'js/auth.js'),'utf8'),context);
  ready.forEach(callback=>callback());
  return {context,shared,elements,buttons,submit(){elements.get('loginForm').dispatchEvent(new Event('submit',{cancelable:true}))}};
}

test('main login starts with the employee demo filled and opens the employee dashboard',()=>{
  const screen=loginScreen();
  assert.equal(screen.elements.get('email').value,'gabriel@aacd3d.com');
  assert.equal(screen.elements.get('password').value,'AACD@2026');
  assert.equal(screen.elements.get('loginTitle').textContent,'Acesso do funcionário');
  screen.submit();
  assert.equal(screen.context.location.redirect,'dashboard.html');
  assert.equal(screen.context.APP.isLogged(),true);
  assert.equal(screen.context.PARTNER.session(),null);
});

test('partner switch updates the panel, fills its demo and authenticates only the partner',()=>{
  const screen=loginScreen();screen.buttons[1].click();
  assert.equal(screen.buttons[1].getAttribute('aria-pressed'),'true');
  assert.equal(screen.buttons[0].getAttribute('aria-pressed'),'false');
  assert.equal(screen.elements.get('loginTitle').textContent,'Conecta Parceiros');
  assert.equal(screen.elements.get('email').value,'parceiro@aacd3d.com');
  assert.equal(screen.elements.get('password').value,'Parceiro@2026');
  assert.equal(screen.elements.get('loginEmployeeHelp').hidden,true);
  assert.equal(new URLSearchParams(screen.context.location.search).get('perfil'),'parceiro');
  screen.elements.get('password').value='';screen.elements.get('fillDemo').click();
  assert.equal(screen.elements.get('password').value,'Parceiro@2026');
  screen.submit();
  assert.equal(screen.context.location.redirect,'partner.html');
  assert.equal(screen.context.PARTNER.session().email,'parceiro@aacd3d.com');
  assert.equal(screen.context.APP.isLogged(),false);
});

test('partner link still opens the partner panel when an employee is already signed in',()=>{
  const shared=fixture();signInEmployee(shared);
  const screen=loginScreen(shared,'?perfil=parceiro');
  assert.equal(screen.context.location.redirect,undefined);
  assert.equal(screen.elements.get('loginTitle').textContent,'Conecta Parceiros');
  screen.submit();
  assert.equal(screen.context.location.redirect,'partner.html');
  assert.equal(screen.context.APP.isLogged(),true);
  assert.equal(screen.context.PARTNER.session().email,'parceiro@aacd3d.com');
});

test('mixed profile credentials fail and switching profiles clears the error',()=>{
  const screen=loginScreen();
  screen.elements.get('email').value='parceiro@aacd3d.com';screen.elements.get('password').value='Parceiro@2026';screen.submit();
  assert.equal(screen.elements.get('loginError').hidden,false);
  assert.equal(screen.elements.get('loginSubmit').disabled,false);
  assert.equal(screen.context.APP.isLogged(),false);
  screen.buttons[1].click();
  assert.equal(screen.elements.get('loginError').hidden,true);
  assert.equal(screen.elements.get('email').getAttribute('aria-invalid'),null);
  screen.elements.get('email').value='gabriel@aacd3d.com';screen.elements.get('password').value='AACD@2026';screen.submit();
  assert.equal(screen.elements.get('loginError').hidden,false);
  assert.equal(screen.context.PARTNER.session(),null);
});

test('employee review login returns to analysis and does not accept external destinations',()=>{
  const review=loginScreen(fixture(),'?perfil=funcionario&destino=parceiros');review.submit();
  assert.equal(review.context.location.redirect,'partner-review.html');
  const other=loginScreen(fixture(),'?destino=https://example.com');other.submit();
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
  shared.clock.now+=RUN*4/9;await employee.PRODUCTION.tick();
  let current=employee.PRODUCTION.snapshot(2);
  assert.equal(employee.APP.getOrderById('AACD-001').status,'done');assert.equal(current.active.id,first.id);
  assert.equal(current.active.progress,12);assert.equal(current.queue[0].id,second.id);
  shared.clock.now+=RUN*8/9;await employee.PRODUCTION.tick();
  current=employee.PRODUCTION.snapshot(2);
  assert.equal(employee.APP.getOrderById(first.id).status,'done');assert.equal(current.active.id,second.id);assert.equal(current.active.progress,1);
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
  const shared=fixture(),partner=client(shared);signInPartner(partner);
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
  const shared=fixture(),partner=client(shared);signInPartner(partner);const order=await partner.PARTNER.submit(sampleRequest());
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
  const shared=fixture(),partner=client(shared);signInPartner(partner);const order=await partner.PARTNER.submit(sampleRequest());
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
  const shared=fixture(),partner=client(shared);signInPartner(partner);signInEmployee(shared);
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
  const shared=fixture(),partner=client(shared);signInPartner(partner);
  await assert.rejects(()=>partner.PRODUCTION.reorderQueued('AACD-002','first'),/exclusiva do funcionário/);
  signInEmployee(shared);const employee=client(shared,'/printers.html');
  await assert.rejects(()=>employee.PRODUCTION.reorderQueued('AACD-001','first'),/ainda estão na fila/);
  await assert.rejects(()=>employee.PRODUCTION.reorderQueued('AACD-003','up'),/ainda estão na fila/);
  await assert.rejects(()=>employee.PRODUCTION.reorderQueued('AACD-002','invalid'),/ação válida/);
});

test('tracking shows only the company requests and updates through completion',async()=>{
  const shared=fixture(),partner=client(shared,'/partner-tracking.html');signInPartner(partner);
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
  assert.equal(employee.PRODUCTION.trackingInfo(second.id).waitMs,RUN*2);
  await employee.PRODUCTION.reorderQueued(second.id,'first');
  assert.equal(employee.PRODUCTION.trackingInfo(second.id).position,1);
  assert.equal(employee.PRODUCTION.trackingInfo(second.id).waitMs,RUN);
  assert.equal(employee.PRODUCTION.trackingInfo(first.id).position,2);
});

test('accessibility settings persist and clamp text size to usable limits',()=>{
  const shared=fixture(),page=client(shared);
  assert.equal(page.ACCESSIBILITY.preferences().scale,1);
  page.ACCESSIBILITY.update({scale:3,contrast:true,reduced:true,links:true});
  assert.equal(page.ACCESSIBILITY.preferences().scale,1.3);
  const reloaded=client(shared);assert.equal(reloaded.ACCESSIBILITY.preferences().contrast,true);assert.equal(reloaded.ACCESSIBILITY.preferences().reduced,true);assert.equal(reloaded.ACCESSIBILITY.preferences().links,true);
  reloaded.ACCESSIBILITY.update({scale:.1});assert.equal(reloaded.ACCESSIBILITY.preferences().scale,.9);
  shared.localStorage.setItem('aacd3d_access','invalid json');assert.equal(reloaded.ACCESSIBILITY.preferences().scale,1);
});

test('product pages expose tracking and have no prototype labels in visible text',()=>{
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

test('tracking links return to the correct profile after authentication',()=>{
  const employee=loginScreen(fixture(),'?perfil=funcionario&destino=acompanhamento');employee.submit();assert.equal(employee.context.location.redirect,'tracking.html');
  const partner=loginScreen(fixture(),'?perfil=parceiro&destino=acompanhamento');partner.submit();assert.equal(partner.context.location.redirect,'partner-tracking.html');
});

test('fresh presentation starts with three running printers, long queues and no old history',async()=>{
  const shared=fixture({fresh:true}),page=client(shared,'/index.html');await page.APP.ready;
  assert.equal(page.APP.getOrders().length,5);
  assert.equal(page.APP.getOrders().filter(o=>o.status==='production').length,3);
  assert.equal(page.APP.getOrders().filter(o=>o.status==='queue').length,2);
  assert.equal(page.APP.getOrders().filter(o=>o.status==='done'||o.source==='partner').length,0);
  signInEmployee(shared);
  assert.equal(page.PRODUCTION.trackingInfo('AACD-001').remainingMs,300000);
  assert.equal(page.PRODUCTION.trackingInfo('AACD-002').remainingMs,6*3600000);
  assert.equal(page.PRODUCTION.trackingInfo('AACD-003').remainingMs,7*3600000);
  assert.deepEqual(Array.from(page.PRODUCTION.snapshot(2).queue,o=>o.simDurationMs),[6.5*3600000,7*3600000]);
  assert.equal(page.PRODUCTION.snapshot(4).printer.connected,false);
  assert.equal(shared.localStorage.getItem('aacd3d_files_reset'),null);
});

test('opening the public site in advance does not consume the five-minute print',async()=>{
  const shared=fixture({fresh:true}),home=client(shared,'/index.html');await home.APP.ready;
  shared.clock.now+=24*3600000;signInEmployee(shared);
  const employee=client(shared,'/printers.html');await employee.PRODUCTION.tick();
  assert.equal(employee.PRODUCTION.trackingInfo('AACD-001').remainingMs,300000);
  shared.clock.now+=1000;await employee.PRODUCTION.tick();
  assert.equal(employee.PRODUCTION.trackingInfo('AACD-001').remainingMs,299000);
  assert.equal(employee.APP.getOrderById('AACD-001').estimate,'4 min 59 s restantes');
});

test('presentation flow prioritizes a newly approved partner order before the long jobs',async()=>{
  const shared=fixture({fresh:true}),partner=client(shared);signInPartner(partner);
  const model=await partner.PARTNER.models.upload(new File(['solid model\nendsolid model'],'peca-apresentacao.stl'));
  const request=await partner.PARTNER.submit({...sampleRequest(model.id),quantity:1,item:'Novo suporte personalizado'});
  assert.equal(partner.PARTNER.ownOrders().length,1);
  signInEmployee(shared);const employee=client(shared,'/printers.html');await employee.PRODUCTION.tick();
  await employee.PARTNER.enqueue(request.id,2);
  assert.equal(employee.PRODUCTION.trackingInfo(request.id).position,3);
  await employee.PRODUCTION.reorderQueued(request.id,'first');
  assert.equal(employee.PRODUCTION.trackingInfo(request.id).position,1);
  assert.equal(employee.PRODUCTION.trackingInfo(request.id).waitMs,300000);
  shared.clock.now+=299000;await employee.PRODUCTION.tick();
  assert.equal(employee.PRODUCTION.snapshot(2).active.id,'AACD-001');
  assert.equal(employee.PRODUCTION.snapshot(2).active.estimate,'1 s restantes');
  shared.clock.now+=1000;await employee.PRODUCTION.tick();
  const snapshot=employee.PRODUCTION.snapshot(2);
  assert.equal(employee.APP.getOrderById('AACD-001').status,'done');
  assert.equal(snapshot.active.id,request.id);assert.equal(snapshot.active.progress,0);
  assert.deepEqual(Array.from(snapshot.queue,o=>o.id),['AACD-004','AACD-005']);
  assert.equal(snapshot.active.simDurationMs,RUN);
  assert.equal(partner.PARTNER.ownOrders()[0].status,'production');
  assert.equal(employee.PRODUCTION.trackingInfo('AACD-002').remainingMs,6*3600000-300000);
  assert.equal(employee.PRODUCTION.trackingInfo('AACD-003').remainingMs,7*3600000-300000);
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
  signInPartner(page);const order=await page.PARTNER.submit(sampleRequest());
  const model=await page.PARTNER.models.upload(new File(['solid new'],'new.stl'));
  const reloaded=client(shared);await reloaded.APP.ready;
  assert.equal(reloaded.APP.getOrderById(order.id).status,page.PARTNER.pending);
  assert.equal(shared.indexedDB.records.has(model.id),true);
});

test('restart clears requests, uploads and selections and restores the exact presentation times',async()=>{
  const shared=fixture({fresh:true}),partner=client(shared);signInPartner(partner);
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
  assert.equal(shared.indexedDB.records.size,0);assert.equal(employee.PRODUCTION.trackingInfo('AACD-001').remainingMs,300000);
  assert.equal(employee.PRODUCTION.snapshot(2).finished.length,0);assert.equal(employee.APP.isLogged(),true);
  assert.equal(employee.ACCESSIBILITY.preferences().contrast,true);
  for(const key of ['aacd3d_selected_model','aacd3d_selectedOrder','aacd3d_search','aacd3d_connectedPrinter'])assert.equal(shared.localStorage.getItem(key),null);
  assert.equal(employee.sessionStorage.getItem('aacd3d_partner_draft'),null);
  const event=new Event('storage');Object.defineProperties(event,{key:{value:employee.APP.STORE.epoch},newValue:{value:shared.localStorage.getItem(employee.APP.STORE.epoch)}});secondTab.dispatchEvent(event);
  assert.equal(reloads,1);assert.equal(secondTab.sessionStorage.getItem('aacd3d_partner_draft'),null);
  shared.clock.now+=1000;await employee.PRODUCTION.tick();assert.equal(employee.PRODUCTION.trackingInfo('AACD-001').remainingMs,299000);
});

test('restart rejects partner access and a failed write preserves the previous operation and uploads',async()=>{
  const shared=fixture({fresh:true}),partner=client(shared);signInPartner(partner);
  await assert.rejects(()=>partner.PRODUCTION.resetPresentation(),/exclusiva do funcionário/);
  const model=await partner.PARTNER.models.upload(new File(['solid keep'],'keep.stl'));
  const request=await partner.PARTNER.submit(sampleRequest());signInEmployee(shared);
  const employee=client(shared,'/printers.html'),before=shared.localStorage.getItem('aacd3d_orders'),epoch=shared.localStorage.getItem('aacd3d_state_epoch');
  shared.localStorage.failNext('aacd3d_orders');await assert.rejects(()=>employee.PRODUCTION.resetPresentation(),/Storage full/);
  assert.equal(shared.localStorage.getItem('aacd3d_orders'),before);assert.equal(shared.localStorage.getItem('aacd3d_state_epoch'),epoch);
  assert.equal(employee.APP.getOrderById(request.id).status,partner.PARTNER.pending);assert.equal(shared.indexedDB.records.has(model.id),true);
});

test('two employee tabs share the five-minute clock and show hours, minutes and seconds',async()=>{
  const shared=fixture({fresh:true});signInEmployee(shared);
  const first=client(shared,'/printers.html'),second=client(shared,'/tracking.html');await first.PRODUCTION.tick();
  shared.clock.now+=1000;await Promise.all([first.PRODUCTION.tick(),second.PRODUCTION.tick()]);
  assert.equal(first.PRODUCTION.trackingInfo('AACD-001').remainingMs,299000);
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
  assert.equal(elements.get('controlEstimate').textContent,'5 min restantes');
});
