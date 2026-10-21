document.addEventListener('DOMContentLoaded',()=>{
  if(document.body.dataset.page!=='login') return;
  if(APP.isLogged()){ location.replace('dashboard.html'); return; }

  const form=document.getElementById('loginForm');
  const emailInput=document.getElementById('email');
  const passwordInput=document.getElementById('password');
  const remember=document.getElementById('remember');

  form?.addEventListener('submit',e=>{
    e.preventDefault();
    const email=emailInput.value.trim().toLowerCase();
    const password=passwordInput.value;
    const submit=form.querySelector('button[type="submit"]');

    if(!email || !password){ APP.toast('Preencha e-mail e senha.','warning'); return; }

    submit.disabled=true;
    submit.innerHTML='Validando acesso...';

    setTimeout(()=>{
      if(email==='gabriel@aacd3d.com' && password==='AACD@2026'){
        const duration=remember?.checked ? 7*24*60*60*1000 : 8*60*60*1000;
        const expires=Date.now()+duration;
        const session=btoa(`gabriel:${Date.now()}:aacd3d`);
        localStorage.setItem(APP.STORE.auth,'true');
        localStorage.setItem(APP.STORE.user,'Gabriel');
        localStorage.setItem(APP.STORE.email,email);
        localStorage.setItem(APP.STORE.session,session);
        localStorage.setItem(APP.STORE.expires,String(expires));
        APP.toast('Login realizado. Abrindo o painel...','success',900);
        setTimeout(()=>location.replace('dashboard.html'),650);
      }else{
        APP.toast('E-mail ou senha incorretos.','error');
        submit.disabled=false;
        submit.innerHTML='Entrar no painel →';
      }
    },700);
  });

  document.getElementById('forgotLink')?.addEventListener('click',e=>{
    e.preventDefault();
    APP.toast('Use o acesso de demonstração exibido nesta tela.','warning');
  });
});
