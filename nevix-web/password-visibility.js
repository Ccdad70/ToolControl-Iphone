// Password visibility is local to the input; never read or transmit its value.
function setVisibility(input,button,visible){
 input.type=visible?'text':'password';
 button.setAttribute('aria-pressed',String(visible));
 button.setAttribute('aria-label',visible?'Ocultar contraseña':'Mostrar contraseña');
 button.title=visible?'Ocultar contraseña':'Mostrar contraseña';
 button.querySelector('.eye-open').hidden=visible;
 button.querySelector('.eye-closed').hidden=!visible;
}
const controls=[];
for(const button of document.querySelectorAll('[data-password-toggle]')){
 const input=document.getElementById(button.getAttribute('aria-controls'));
 if(!input)continue;
 const hide=()=>setVisibility(input,button,false);
 controls.push(hide);
 hide();
 button.addEventListener('click',()=>{if(!input.disabled)setVisibility(input,button,input.type==='password');});
 const field=input.closest('[data-field]');
 if(field)new MutationObserver(()=>{if(field.hidden)hide();}).observe(field,{attributes:true,attributeFilter:['hidden']});
}
const hideAll=()=>controls.forEach(hide=>hide());
document.querySelector('#account-form')?.addEventListener('reset',hideAll);
document.addEventListener('visibilitychange',()=>{if(document.hidden)hideAll();});
