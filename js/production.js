(function(){
  'use strict';
  const PENDING='Aguardando análise',DURATION=6*60*60*1000;
  const read=(key)=>{try{const value=JSON.parse(localStorage.getItem(key)||'[]');return Array.isArray(value)?value:[]}catch{return []}};
  const clone=value=>JSON.parse(JSON.stringify(value));
  const iso=now=>new Date(now).toISOString();
  const employee=()=>APP.isLogged()&&localStorage.getItem(APP.STORE.email)==='gabriel@aacd3d.com';
  function demandEmployee(){if(!employee())throw new Error('Esta ação é exclusiva do funcionário.')}
  function state(){return {orders:read(APP.STORE.orders).map(APP.presentOrder),printers:APP.getPrinters()}}
  function nextId(orders){return 'AACD-'+String(Math.max(0,...orders.map(order=>Number(String(order.id).split('-')[1])).filter(Number.isFinite))+1).padStart(3,'0')}
  function duration(order){
    if(Number(order.simDurationMs)>0)return Number(order.simDurationMs);
    const hand=order.modelId==='demo-protese-mao'||/pr[oó]tese de m[aã]o/i.test(order.type||'');
    return hand?240000*Math.max(1,Number(order.quantity)||1):DURATION+Math.min(9,Math.max(0,Number(order.quantity||1)-1))*15*60*1000;
  }
  function assignShortDuration(order){
    if(String(order.modelId||'').startsWith('handi-')){
      order.simDurationMs=(60+Math.floor(Math.random()*121))*1000*Math.max(1,Number(order.quantity)||1);
      order.shortDurationVersion=1;
    }
  }
  const remainingFor=order=>Math.max(0,duration(order)-(Number.isFinite(order.simElapsedMs)?order.simElapsedMs:(Number(order.progress)||0)/100*duration(order)));
  function queueFor(data,id){return data.orders.filter(order=>String(order.printerId)===String(id)&&order.status==='queue').sort((a,b)=>{
    const rankA=Number.isFinite(a.queuePosition)?a.queuePosition:Infinity,rankB=Number.isFinite(b.queuePosition)?b.queuePosition:Infinity;
    if(rankA!==rankB)return rankA-rankB;
    const timeA=Date.parse(a.queuedAt||a.createdAt||'')||0,timeB=Date.parse(b.queuedAt||b.createdAt||'')||0;
    return timeA-timeB||String(a.id).localeCompare(String(b.id),undefined,{numeric:true});
  })}
  const activeFor=(data,id)=>data.orders.find(order=>String(order.printerId)===String(id)&&order.status==='production');
  function reconcile(data){
    data.printers.forEach(printer=>{
      const active=activeFor(data,printer.id),queue=queueFor(data,printer.id);
      queue.forEach((order,index)=>order.queuePosition=index+1);
      if(printer.broken)printer.status='offline';
      printer.connected=printer.status==='offline'?false:!!printer.connected;
      printer.paused=!!printer.paused;printer.queue=queue.length;printer.currentOrderId=active?.id||null;printer.progress=active?.progress||0;
      if(printer.status!=='offline')printer.status=active?'busy':'online';
      printer.availability=printer.broken?'Quebrada — aguardando manutenção':printer.status==='offline'?'Indisponível':active?'Em produção':queue.length?'Aguardando início':'Imediata';
      printer.temperature=active&&printer.connected&&!printer.paused?(printer.material==='TPU'?'215°C':'205°C'):'24°C';
    });
  }
  function advance(data,now){
    data.printers.forEach(printer=>{
      if(printer.broken||printer.status==='offline'||!printer.connected||printer.paused)return;
      let active=activeFor(data,printer.id);
      const previous=Number(printer.simUpdatedAt);
      let budget=active&&Number.isFinite(previous)?Math.max(0,now-previous):0;
      // Older ticks from another tab must not move the clock backwards.
      const effectiveNow=Number.isFinite(previous)?Math.max(now,previous):now;
      while(true){
        if(!active){
          active=queueFor(data,printer.id)[0];if(!active)break;
          const eligibleAt=Date.parse(active.queuedAt||active.createdAt||'')||0;
          if(eligibleAt>effectiveNow)break;
          budget=Math.max(0,effectiveNow-Math.max(effectiveNow-budget,eligibleAt));
          Object.assign(active,{status:'production',simDurationMs:duration(active),startedAt:active.startedAt||iso(effectiveNow-budget),estimate:'Em produção'});
          delete active.suspended;
        }
        const total=duration(active);
        const elapsed=Math.max(0,Math.min(total,Number.isFinite(active.simElapsedMs)?active.simElapsedMs:Math.max(0,Number(active.progress)||0)/100*total));
        const used=Math.min(budget,total-elapsed);
        active.simDurationMs=total;active.simElapsedMs=elapsed+used;active.progress=Math.min(100,Math.floor(active.simElapsedMs/total*100));
        active.estimate=APP.formatDuration(total-active.simElapsedMs)+' restantes';
        budget-=used;printer.simUpdatedAt=effectiveNow;
        if(active.simElapsedMs<total)break;
        Object.assign(active,{status:'done',progress:100,completedAt:iso(effectiveNow-budget),estimate:'Concluído'});active=null;
      }
    });
    reconcile(data);
  }
  function structural(data){return JSON.stringify({orders:data.orders.map(o=>[o.id,o.status,o.printerId,o.queuePosition,o.modelId,o.needsModel]),printers:data.printers.map(p=>[p.id,p.connected,p.paused,p.status])})}
  let observedStructure=structural(state());
  function persist(before,after,reason){
    const oldPrinters=JSON.stringify(before.printers),oldOrders=JSON.stringify(before.orders),newPrinters=JSON.stringify(after.printers),newOrders=JSON.stringify(after.orders);
    if(oldPrinters===newPrinters&&oldOrders===newOrders)return;
    const savedPrinters=localStorage.getItem(APP.STORE.printers),savedOrders=localStorage.getItem(APP.STORE.orders);
    try{
      if(oldPrinters!==newPrinters)localStorage.setItem(APP.STORE.printers,newPrinters);
      if(oldOrders!==newOrders)localStorage.setItem(APP.STORE.orders,newOrders);
    }catch(error){
      if(savedPrinters===null)localStorage.removeItem(APP.STORE.printers);else localStorage.setItem(APP.STORE.printers,savedPrinters);
      if(savedOrders===null)localStorage.removeItem(APP.STORE.orders);else localStorage.setItem(APP.STORE.orders,savedOrders);
      throw error;
    }
    const changed=structural(before)!==structural(after);
    observedStructure=structural(after);
    window.dispatchEvent(new CustomEvent('production:change',{detail:{reason,structural:changed}}));
    if(changed)window.dispatchEvent(new Event('partner:data'));
  }
  // Serialize writes from all same-origin tabs when Web Locks is available.
  // The local chain also keeps multiple actions in this tab in order.
  let chain=Promise.resolve();
  function serialized(run){
    const task=()=>window.navigator?.locks?.request?window.navigator.locks.request('aacd3d-production',run):run();
    const result=chain.then(task,task);chain=result.catch(()=>{});return result;
  }
  function transaction(reason,change,{staff=true,now=Date.now(),sync=true}={}){
    return serialized(async()=>{
      await APP.ready;
      if(staff)demandEmployee();
      const before=state(),after=clone(before);
      const result=change(after,now);
      if(sync)reconcile(after);
      persist(before,after,reason);return result;
    });
  }
  function usablePrinter(data,id){
    const printer=data.printers.find(p=>String(p.id)===String(id));
    if(!printer||printer.broken||printer.status==='offline')throw new Error('Selecione uma impressora disponível.');
    return printer;
  }
  const production={
    durationMs:DURATION,employee,
    resetPresentation(){return serialized(async()=>{
      demandEmployee();await APP.ready;
      const data=await APP.resetPresentationState();observedStructure=structural(data);
      window.dispatchEvent(new CustomEvent('production:change',{detail:{reason:'reset',structural:true}}));
      window.dispatchEvent(new Event('partner:data'));return data;
    })},
    snapshot(id){
      const data=state();reconcile(data);
      const printer=data.printers.find(p=>String(p.id)===String(id));
      return {printer,active:activeFor(data,id)||null,queue:queueFor(data,id),finished:data.orders.filter(o=>String(o.printerId)===String(id)&&o.status==='done').sort((a,b)=>String(b.completedAt||'').localeCompare(String(a.completedAt||'')))};
    },
    trackingInfo(id){
      const data=state(),order=data.orders.find(o=>o.id===id),partner=window.PARTNER?.session();
      if(!order||(!employee()&&(!partner||order.partnerId!==partner.partnerId)))return null;
      const printer=data.printers.find(p=>String(p.id)===String(order.printerId)),active=activeFor(data,order.printerId),queue=queueFor(data,order.printerId),index=queue.findIndex(o=>o.id===id);
      const remaining=active?Math.max(0,duration(active)-(Number.isFinite(active.simElapsedMs)?active.simElapsedMs:(Number(active.progress)||0)/100*duration(active))):0;
      return {position:index<0?null:index+1,remainingMs:order.status==='production'?remaining:null,waitMs:index<0?null:remaining+queue.slice(0,index).reduce((total,item)=>total+remainingFor(item),0),connected:!!printer?.connected,paused:!!printer?.paused,printerName:employee()?printer?.name:null};
    },
    tick(now=Date.now()){return transaction('tick',data=>advance(data,now),{now})},
    connect(id){return transaction('connect',(data,now)=>{
      const printer=usablePrinter(data,id);
      if(printer.connected){advance(data,now);return printer}
      printer.connected=true;printer.simUpdatedAt=now;advance(data,now);return printer;
    })},
    disconnect(id){return transaction('disconnect',(data,now)=>{const printer=usablePrinter(data,id);advance(data,now);printer.connected=false;printer.simUpdatedAt=now;return printer})},
    setPaused(id,paused){return transaction('pause',(data,now)=>{
      const printer=usablePrinter(data,id);if(!printer.connected)throw new Error('Conecte a impressora para controlar a produção.');
      advance(data,now);printer.paused=!!paused;printer.simUpdatedAt=now;if(!paused)advance(data,now);return printer;
    })},
    printNow(id){return transaction('switch',(data,now)=>{
      const order=data.orders.find(o=>o.id===id);
      if(!order||order.status!=='queue')throw new Error('Escolha um pedido da fila.');
      const printer=usablePrinter(data,order.printerId);
      if(!printer.connected)throw new Error('Conecte a impressora antes de trocar o pedido.');
      if(order.source==='partner'&&!order.reviewedAt)throw new Error('A solicitação precisa ser aprovada.');
      advance(data,now);
      if(order.status==='done')throw new Error('Este pedido já foi concluído.');
      const current=activeFor(data,printer.id);
      if(current&&current.id!==order.id){
        Object.assign(current,{status:'queue',suspended:true,queuedAt:iso(now),estimate:'Pausado · progresso salvo'});
      }
      const rest=queueFor(data,printer.id).filter(item=>item.id!==order.id&&item.id!==current?.id);
      const queue=[order,...(current&&current.id!==order.id?[current]:[]),...rest];
      queue.forEach((item,index)=>item.queuePosition=index+1);
      printer.paused=false;printer.simUpdatedAt=now;advance(data,now);return order;
    })},
    approvePartner(id,printerId){return transaction('approve',(data,now)=>{
      const order=data.orders.find(o=>o.id===id);const printer=usablePrinter(data,printerId);
      if(!order||order.source!=='partner'||order.status!==PENDING)throw new Error('Esta solicitação já foi analisada ou não está disponível.');
      if(!order.modelId||!order.file||order.needsModel)throw new Error('Anexe um modelo 3D antes de aprovar esta sugestão.');
      Object.assign(order,{status:'queue',printerId:printer.id,material:printer.material,progress:0,estimate:'Aguardando produção',queuedAt:iso(now),reviewedAt:iso(now),reviewedBy:localStorage.getItem(APP.STORE.email)});return order;
    })},
    attachPartnerModel(id,model){return transaction('attach',(data,now)=>{
      const order=data.orders.find(order=>order.id===id&&order.source==='partner');
      if(!order||order.status!==PENDING||order.modelId)throw new Error('Esta solicitação não está aguardando um arquivo.');
      if(!model?.id||!model.name)throw new Error('Selecione um modelo 3D válido.');
      Object.assign(order,{modelId:model.id,file:model.name,needsModel:false,modelAttachedAt:iso(now),modelAttachedBy:localStorage.getItem(APP.STORE.email)});
      assignShortDuration(order);return order;
    })},
    moveQueued(id,printerId){return transaction('move',(data,now)=>{
      const printer=usablePrinter(data,printerId),order=data.orders.find(o=>o.id===id);
      if(!order||order.status!=='queue')throw new Error('Somente itens que estão na fila podem ser movidos.');
      if(String(order.printerId)===String(printer.id))throw new Error('Este pedido já está na fila desta impressora.');
      if(order.source==='partner'&&!order.reviewedAt)throw new Error('A solicitação precisa ser aprovada antes de entrar na fila.');
      delete order.queuePosition;
      Object.assign(order,{printerId:printer.id,material:printer.material,queuedAt:iso(now)});return order;
    })},
    reorderQueued(id,direction){return transaction('reorder',(data,now)=>{
      const order=data.orders.find(o=>o.id===id);
      if(!order||order.status!=='queue')throw new Error('A ordem pode ser alterada somente para itens que ainda estão na fila.');
      if(!['up','down','first','last'].includes(direction))throw new Error('Escolha uma ação válida para organizar a fila.');
      const queue=queueFor(data,order.printerId),index=queue.findIndex(o=>o.id===id);
      const target=direction==='first'?0:direction==='last'?queue.length-1:Math.max(0,Math.min(queue.length-1,index+(direction==='up'?-1:1)));
      queue.splice(index,1);queue.splice(target,0,order);queue.forEach((item,position)=>item.queuePosition=position+1);
      // Start the chosen job immediately if this printer is idle.
      if(!activeFor(data,order.printerId))advance(data,now);return order;
    })},
    addDemo(printerId){return transaction('demo',(data,now)=>{
      const printer=usablePrinter(data,printerId);
      const order={id:nextId(data.orders),item:'Prótese de mão personalizada',type:'Prótese de mão',patient:'Projeto interno',quantity:1,source:'internal',printerId:printer.id,status:'queue',progress:0,file:'protese-mao.stl',modelId:'demo-protese-mao',material:printer.material,createdAt:iso(now),queuedAt:iso(now),date:new Date(now).toLocaleDateString('pt-BR'),description:'Modelo cadastrado pela equipe de produção.',estimate:'Aguardando produção'};
      assignShortDuration(order);data.orders.unshift(order);return order;
    })},
    submitPartner(fields){return transaction('request',(data,now)=>{
      const account=window.PARTNER?.session();if(!account)throw new Error('Sua sessão expirou. Entre novamente.');
      const suggestion=fields.requestKind==='suggestion';
      if(!suggestion&&(!fields.model?.id||!fields.model.name))throw new Error('Selecione um modelo 3D.');
      const order={id:nextId(data.orders),item:fields.item,type:fields.type,quantity:fields.quantity,reference:fields.reference,description:fields.description,patient:fields.reference||'Não informado',partnerId:account.partnerId,company:account.company,requestedName:account.name,requestedBy:account.email,source:'partner',createdAt:iso(now),date:new Date(now).toLocaleDateString('pt-BR'),status:PENDING,progress:0,printerId:null,requestKind:suggestion?'suggestion':'model',needsModel:suggestion,file:suggestion?null:fields.model.name,modelId:suggestion?null:fields.model.id,estimate:suggestion?'Aguardando análise e modelo 3D':'Aguardando análise da equipe'};
      assignShortDuration(order);data.orders.unshift(order);return order;
    },{staff:false,sync:false})},
    submitEmployee(fields){return transaction('request',(data,now)=>{
      const printer=usablePrinter(data,fields.printerId);
      if(!fields.patient?.trim()||!fields.type||!fields.file)throw new Error('Preencha os dados e selecione um modelo.');
      const order={id:nextId(data.orders),patient:fields.patient.trim(),type:fields.type,description:fields.description||'',source:'employee',printerId:printer.id,status:'queue',progress:0,file:fields.file,modelId:fields.modelId||null,quantity:1,material:printer.material,createdAt:iso(now),queuedAt:iso(now),date:new Date(now).toLocaleDateString('pt-BR'),estimate:'Aguardando produção'};
      assignShortDuration(order);data.orders.unshift(order);return order;
    })}
  };
  window.PRODUCTION=production;APP.production=production;
  let ticking=false;
  async function pulse(){
    if(ticking||!employee())return;
    ticking=true;
    try{await production.tick()}catch(error){console.error('Falha ao atualizar a produção.',error)}finally{ticking=false}
  }
  document.addEventListener('DOMContentLoaded',()=>{
    if(!document.body.classList.contains('app-body')&&document.body.dataset.page!=='partner-tracking')return;
    pulse();setInterval(pulse,1000);document.addEventListener('visibilitychange',pulse);
  });
  window.addEventListener('storage',event=>{
    if(![APP.STORE.orders,APP.STORE.printers,APP.STORE.partnerPrinters].includes(event.key))return;
    const next=structural(state()),changed=next!==observedStructure;observedStructure=next;
    window.dispatchEvent(new CustomEvent('production:change',{detail:{reason:'storage',structural:changed}}));
    if(changed)window.dispatchEvent(new Event('partner:data'));
  });
})();
