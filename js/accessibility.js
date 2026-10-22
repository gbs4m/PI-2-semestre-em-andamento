(function(){
  'use strict';
  const key='aacd3d_access',defaults={scale:1,contrast:false,reduced:!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,links:false};
  let mounted=false,trigger,panel;
  function preferences(){
    try{const saved=JSON.parse(localStorage.getItem(key)||'{}')||{};const scale=Number(saved.scale);return {scale:Number.isFinite(scale)?Math.max(.9,Math.min(1.3,Math.round(scale*10)/10)):1,contrast:typeof saved.contrast==='boolean'?saved.contrast:defaults.contrast,reduced:typeof saved.reduced==='boolean'?saved.reduced:defaults.reduced,links:typeof saved.links==='boolean'?saved.links:defaults.links}}catch{return {...defaults}}
  }
  function apply(){
    const saved=preferences();
    document.documentElement.style.setProperty('--font-scale',saved.scale);
    document.body.classList.toggle('high-contrast',saved.contrast);document.body.classList.toggle('reduced-motion',saved.reduced);document.body.classList.toggle('highlight-links',saved.links);
    if(panel){
      panel.querySelector('[data-a11y-value]').textContent=Math.round(saved.scale*100)+'%';
      panel.querySelector('[data-a11y-action="smaller"]').disabled=saved.scale<=.9;
      panel.querySelector('[data-a11y-action="larger"]').disabled=saved.scale>=1.3;
      ['contrast','reduced','links'].forEach(name=>panel.querySelector('[data-a11y-action="'+name+'"]').setAttribute('aria-pressed',String(saved[name])));
    }
    window.dispatchEvent(new CustomEvent('aacd:accessibility',{detail:saved}));return saved;
  }
  function update(change){const next={...preferences(),...change};localStorage.setItem(key,JSON.stringify(next));if(mounted)apply();return preferences()}
  const icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="4" r="2"/><path d="M4 9l8-2 8 2M12 7v7m0 0l-5 7m5-7l5 7"/></svg>';
  function init(){
    if(mounted)return;mounted=true;
    const main=document.querySelector('main');
    if(main){if(!main.id)main.id='main-content';main.tabIndex=-1;const skip=document.createElement('a');skip.className='a11y-skip';skip.href='#'+main.id;skip.textContent='Pular para o conteúdo';document.body.prepend(skip)}
    trigger=document.createElement('button');trigger.type='button';trigger.className='a11y-trigger';trigger.setAttribute('aria-label','Abrir opções de acessibilidade');trigger.setAttribute('aria-controls','a11y-panel');trigger.setAttribute('aria-expanded','false');trigger.innerHTML=icon+'<span>Acessibilidade</span>';
    panel=document.createElement('section');panel.id='a11y-panel';panel.className='a11y-panel';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','false');panel.setAttribute('aria-labelledby','a11y-title');
    panel.innerHTML=`<div class="a11y-heading"><div><small>DO SEU JEITO</small><h2 id="a11y-title">Acessibilidade</h2></div><button type="button" class="a11y-close" aria-label="Fechar acessibilidade">×</button></div><p class="a11y-intro">Ajuste a leitura e a navegação para você.</p><div class="a11y-font"><div><strong>Tamanho do texto</strong><span>Encontre a leitura ideal</span></div><div class="a11y-stepper"><button type="button" data-a11y-action="smaller" aria-label="Diminuir tamanho do texto">A−</button><output data-a11y-value aria-live="polite">100%</output><button type="button" data-a11y-action="larger" aria-label="Aumentar tamanho do texto">A+</button></div></div><button type="button" class="a11y-toggle" data-a11y-action="contrast" aria-pressed="false"><span class="a11y-feature-icon" aria-hidden="true">◐</span><span><strong>Alto contraste</strong><small>Mais definição para ler</small></span><i aria-hidden="true"></i></button><button type="button" class="a11y-toggle" data-a11y-action="reduced" aria-pressed="false"><span class="a11y-feature-icon" aria-hidden="true">Ⅱ</span><span><strong>Reduzir movimentos</strong><small>Uma navegação mais tranquila</small></span><i aria-hidden="true"></i></button><button type="button" class="a11y-toggle" data-a11y-action="links" aria-pressed="false"><span class="a11y-feature-icon" aria-hidden="true">↗</span><span><strong>Destacar links</strong><small>Identifique onde clicar</small></span><i aria-hidden="true"></i></button><button type="button" class="a11y-reset" data-a11y-action="reset">Restaurar preferências</button>`;
    document.body.append(trigger,panel);
    function close(restore=true){panel.hidden=true;trigger.setAttribute('aria-expanded','false');if(restore)trigger.focus()}
    trigger.addEventListener('click',()=>{if(!panel.hidden){close();return}panel.hidden=false;trigger.setAttribute('aria-expanded','true');panel.querySelector('.a11y-close').focus()});
    panel.querySelector('.a11y-close').addEventListener('click',()=>close());
    panel.addEventListener('click',event=>{
      const action=event.target.closest('[data-a11y-action]')?.dataset.a11yAction;if(!action)return;
      const saved=preferences();
      if(action==='larger')update({scale:Math.min(1.3,Math.round((saved.scale+.1)*10)/10)});
      else if(action==='smaller')update({scale:Math.max(.9,Math.round((saved.scale-.1)*10)/10)});
      else if(action==='reset')update(defaults);else update({[action]:!saved[action]});
    });
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!panel.hidden){event.preventDefault();close()}});
    document.addEventListener('click',event=>{if(!panel.hidden&&!panel.contains(event.target)&&!trigger.contains(event.target))close(false)});
    window.addEventListener('storage',event=>{if(event.key===key)apply()});apply();
  }
  window.ACCESSIBILITY={preferences,update,init};
})();
