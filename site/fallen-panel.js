(function(g){
'use strict';
function show({layer,ui,canvas,title,scroll,body,safety,cause,causeText,zone,summary}){
 cause.textContent=causeText||'本次没有可确认的最后伤害';
 safety.textContent=zone+'安全点';
 body.textContent=summary;
 ui.inert=true;ui.classList.add('behind-fallen');
 canvas.inert=true;
 layer.classList.remove('hidden');
 scroll.scrollTop=0;
 title.focus({preventScroll:true});
}
function hide({layer,ui,canvas}){
 layer.classList.add('hidden');ui.inert=false;ui.classList.remove('behind-fallen');canvas.inert=false;
}
function key(layer,e){
 if(layer.classList.contains('hidden'))return false;
 if(e.key==='Tab'){
  const controls=[...layer.querySelectorAll('button:not(:disabled),summary,[tabindex="0"]')].filter(x=>x.getClientRects().length);
  const i=controls.indexOf(document.activeElement);
  if(e.shiftKey&&(i<=0)){e.preventDefault();controls.at(-1)?.focus();}
  else if(!e.shiftKey&&(i===controls.length-1||i<0)){e.preventDefault();controls[0]?.focus();}
 }else if(e.key==='Escape'||(e.repeat&&['Enter',' '].includes(e.key)))e.preventDefault();
 return true;
}
g.PetalFallenPanel=Object.freeze({show,hide,key});
})(globalThis);
