document.addEventListener('DOMContentLoaded',()=>{
  if(!PARTNER.requireEmployee())return;
  const $=id=>document.getElementById(id),esc=PARTNER.escape;
  function render(){
    if(!PARTNER.employee())return;
    const people=PARTNER.onlinePeople(),companies=[...new Set(people.map(p=>p.company))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
    $('networkOnlineCount').textContent=people.length;$('networkCompanyCount').textContent=companies.length;$('networkPrinterCount').textContent=PARTNER.employeePrinters().length;
    const selected=$('networkCompany').value;
    $('networkCompany').innerHTML='<option value="">Todas as empresas</option>'+companies.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
    if(companies.includes(selected))$('networkCompany').value=selected;
    const query=$('networkSearch').value.trim().toLocaleLowerCase('pt-BR');
    const shown=people.filter(p=>(!$('networkCompany').value||p.company===$('networkCompany').value)&&[p.name,p.company,p.role,p.city].join(' ').toLocaleLowerCase('pt-BR').includes(query));
    $('networkResults').textContent=shown.length+' pessoa(s) online';
    $('networkPeople').innerHTML=shown.length?shown.map(person=>{
      const initials=person.name.trim().split(/\s+/).filter(Boolean).map(part=>part[0]).filter((_,index,array)=>index===0||index===array.length-1).join('');
      return `<article class="network-person"><div class="network-person-top"><span class="network-avatar" style="--avatar-color:${person.color}">${esc(initials)}<i aria-hidden="true"></i></span><span class="network-online"><i></i> Online agora</span></div><h3>${esc(person.name)}</h3><p class="network-person-role">${esc(person.role)}</p><div class="network-person-company">${person.logo?`<img src="${esc(person.logo)}" alt="Logo de ${esc(person.company)}">`:'<span class="network-company-mark" aria-hidden="true">▦</span>'}<span><small>EMPRESA PARCEIRA</small><strong>${esc(person.company)}</strong></span></div><p class="network-person-location">${esc(person.city)}</p></article>`;
    }).join(''):'<p class="network-empty">Nenhuma pessoa encontrada. Tente outro nome ou empresa.</p>';
  }
  $('networkSearch').addEventListener('input',render);$('networkCompany').addEventListener('change',render);
  window.addEventListener('partner:data',render);window.addEventListener('pageshow',render);setInterval(render,30000);render();
});
