document.addEventListener('DOMContentLoaded',()=>{
  if(document.body.dataset.page!=='login')return;
  const profiles={
    employee:{param:'funcionario',name:'funcionário',email:'gabriel@aacd3d.com',password:'AACD@2026',title:'Acesso do funcionário',greeting:'Equipe AACD',brand:'3D Connect · Funcionários',kicker:'ÁREA DO FUNCIONÁRIO',hero:'Tecnologia que organiza cada etapa da produção.',heroDescription:'Acesse o painel para acompanhar pedidos, visualizar equipamentos e iniciar novas solicitações 3D.',description:'Gerencie as impressoras, analise solicitações e organize a produção.',emailLabel:'E-mail do funcionário',placeholder:'nome@aacd3d.com',icon:'scan-face',demo:'Acesso do funcionário',security:'Acesso ao painel operacional e à análise dos pedidos recebidos.',badges:[['shield-check','Sessão protegida'],['printer','Rede 3D'],['activity','Gestão da produção']]},
    partner:{param:'parceiro',name:'parceiro',email:'',password:'',title:'Conecta Parceiros',greeting:'Sua parceria transforma',brand:'Conecta Parceiros',kicker:'PORTAL DE EMPRESAS PARCEIRAS',hero:'Juntos, damos forma a novas possibilidades.',heroDescription:'Um espaço para sua empresa conectar ideias ao cuidado. Envie modelos 3D e acompanhe suas solicitações com a equipe AACD.',description:'Visualize seus modelos 3D, envie itens para análise e acompanhe as solicitações da sua empresa.',emailLabel:'E-mail da empresa parceira',placeholder:'nome@empresa.com.br',icon:'handshake',demo:'Acesso da empresa',security:'Acesso exclusivo aos modelos e às solicitações da sua empresa. A equipe AACD organiza a produção.',badges:[['handshake','Empresas parceiras'],['box','Modelos 3D'],['heart-handshake','Impacto compartilhado']]}
  };
  const $=id=>document.getElementById(id);
  const form=$('loginForm'),email=$('email'),password=$('password'),submit=$('loginSubmit'),error=$('loginError');
  const buttons=[...document.querySelectorAll('[data-login-role]')];
  let role='employee';
  function clearError(){error.hidden=true;email.removeAttribute('aria-invalid');password.removeAttribute('aria-invalid')}
  function fillDemo(){email.value=profiles[role].email;password.value=profiles[role].password;clearError()}
  function selectProfile(next,updateUrl=true){
    role=next==='partner'?'partner':'employee';const profile=profiles[role];
    document.body.classList.toggle('is-partner',role==='partner');
    buttons.forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.loginRole===role)));
    const copy={loginBrand:profile.brand,loginKicker:profile.kicker,loginHeroTitle:profile.hero,loginHeroDescription:profile.heroDescription,loginGreeting:profile.greeting,loginTitle:profile.title,loginDescription:profile.description,loginEmailLabel:profile.emailLabel,loginDemoLabel:profile.demo,loginDemoEmail:profile.email,loginDemoPassword:profile.password,loginSecurity:profile.security};
    Object.entries(copy).forEach(([id,value])=>$(id).textContent=value);
    $('loginProfileIcon').innerHTML=`<i data-lucide="${profile.icon}"></i>`;
    $('loginBadges').innerHTML=profile.badges.map(([icon,label])=>`<span><i data-lucide="${icon}"></i> ${label}</span>`).join('');
    submit.innerHTML=`Entrar como ${profile.name} <i data-lucide="arrow-right"></i>`;submit.disabled=false;
    email.placeholder=profile.placeholder;password.type='password';$('remember').checked=false;
    $('togglePassword').setAttribute('aria-label','Mostrar senha');$('togglePassword').setAttribute('aria-pressed','false');
    $('loginEmployeeHelp').hidden=role==='partner';
    $('loginDemoBox').hidden=role==='partner';$('partnerRegisterLink').hidden=role!=='partner';
    $('partnerRegisterForm').hidden=true;form.hidden=false;
    document.body.classList.toggle('is-registering',false);
    document.title=role==='partner'?'Conecta Parceiros | Entrar':'Funcionário | AACD 3D Connect';
    fillDemo();window.lucide?.createIcons();
    if(updateUrl){const params=new URLSearchParams(location.search);params.set('perfil',profile.param);history.replaceState(null,'',location.pathname+'?'+params.toString())}
  }
  buttons.forEach(button=>button.addEventListener('click',()=>selectProfile(button.dataset.loginRole)));
  $('fillDemo').addEventListener('click',()=>{fillDemo();email.focus()});
  form.addEventListener('input',clearError);
  $('togglePassword').addEventListener('click',()=>{
    const show=password.type==='password';password.type=show?'text':'password';
    $('togglePassword').setAttribute('aria-label',show?'Ocultar senha':'Mostrar senha');$('togglePassword').setAttribute('aria-pressed',String(show));
  });
  $('forgotLink').addEventListener('click',event=>{event.preventDefault();APP.toast(role==='partner'?'Use o e-mail e a senha definidos no cadastro da sua empresa.':'Confira os dados do acesso do funcionário.','warning',4500)});
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(submit.disabled||!form.reportValidity())return;
    submit.disabled=true;clearError();const profile=profiles[role];
    try{
      if(role==='partner'){
        await PARTNER.login(email.value,password.value,$('remember').checked);location.replace(new URLSearchParams(location.search).get('destino')==='acompanhamento'?'partner-tracking.html':'partner.html');return;
      }
      if(email.value.trim().toLowerCase()!==profile.email||password.value!==profile.password)throw new Error('E-mail ou senha incorretos para o perfil de funcionário.');
      const expires=Date.now()+($('remember').checked?7*24:8)*60*60*1000;
      localStorage.setItem(APP.STORE.user,'Gabriel');localStorage.setItem(APP.STORE.email,profile.email);
      localStorage.setItem(APP.STORE.session,btoa(`gabriel:${Date.now()}:aacd3d`));localStorage.setItem(APP.STORE.expires,String(expires));localStorage.setItem(APP.STORE.auth,'true');
      const destination=new URLSearchParams(location.search).get('destino');
      location.replace(destination==='acompanhamento'?'tracking.html':destination==='parceiros'?'partner-review.html':'dashboard.html');
    }catch(err){error.textContent=err.message;error.hidden=false;email.setAttribute('aria-invalid','true');password.setAttribute('aria-invalid','true');submit.disabled=false}
  });
  $('partnerRegisterLink').addEventListener('click',()=>{
    form.hidden=true;$('partnerRegisterForm').hidden=false;$('partnerRegisterLink').hidden=true;
    document.body.classList.toggle('is-registering',true);
    $('loginTitle').textContent='Cadastre sua parceria';$('loginDescription').textContent='Informe seus dados e escolha uma logo pronta ou envie a sua.';
    $('registerName').focus();
  });
  $('backToPartnerLogin').addEventListener('click',()=>selectProfile('partner'));
  let previewUrl,logoPreset='',suggestedCompany='';
  const logoOptions=PARTNER.logoPresets;
  $('registerLogoPresets').innerHTML=logoOptions.map(option=>`<button type="button" class="register-logo-option" data-logo-preset="${option.id}" aria-pressed="false" aria-label="Escolher logo ${PARTNER.escape(option.name)}"><span class="register-logo-image" style="background:${option.background}"><img src="${option.src}" alt="Logo ${PARTNER.escape(option.name)}" width="110" height="44"></span><span>${PARTNER.escape(option.name)}</span><span class="register-logo-check" aria-hidden="true">✓</span></button>`).join('');
  function releasePreview(){if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=undefined}}
  function updateLogoSelection(src,label,background='#ffffff'){
    const preview=$('registerLogoPreview');preview.hidden=!src;
    if(src){preview.src=src;preview.alt='Logo selecionada: '+label;preview.setAttribute('style','background:'+background)}else preview.removeAttribute('src');
    $('registerLogoName').textContent=src?'Logo selecionada: '+label:'Nenhuma logo selecionada.';
    document.querySelectorAll('[data-logo-preset]').forEach(option=>option.setAttribute('aria-pressed',String(option.dataset.logoPreset===logoPreset)));
    $('registerError').hidden=true;
  }
  $('registerLogoPresets').addEventListener('click',event=>{
    const button=event.target.closest('[data-logo-preset]');if(!button||button.disabled)return;
    const option=logoOptions.find(option=>option.id===button.dataset.logoPreset);if(!option)return;
    releasePreview();logoPreset=option.id;$('registerLogo').value='';
    if(!$('registerCompany').value.trim()||$('registerCompany').value===suggestedCompany)$('registerCompany').value=option.company;
    suggestedCompany=option.company;updateLogoSelection(option.src,option.name,option.background);
  });
  $('registerLogo').addEventListener('change',()=>{
    releasePreview();logoPreset='';
    const file=$('registerLogo').files?.[0];
    if(file)previewUrl=URL.createObjectURL(file);
    updateLogoSelection(previewUrl,file?.name||'');
  });
  $('partnerRegisterForm').addEventListener('submit',async event=>{
    event.preventDefault();const registration=$('partnerRegisterForm'),button=$('registerSubmit'),message=$('registerError');
    if(button.disabled||!registration.reportValidity())return;
    button.disabled=true;message.hidden=true;
    try{
      await PARTNER.register({name:$('registerName').value,company:$('registerCompany').value,email:$('registerEmail').value,password:$('registerPassword').value,logo:logoPreset?undefined:$('registerLogo').files?.[0],logoPreset:logoPreset||undefined});
      location.replace('partner.html');
    }catch(err){message.textContent=err.message;message.hidden=false}finally{button.disabled=false}
  });
  const fromUrl=()=>selectProfile(new URLSearchParams(location.search).get('perfil')==='parceiro'?'partner':'employee',false);
  window.addEventListener('popstate',fromUrl);fromUrl();
});
