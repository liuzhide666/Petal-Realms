(function(g){
'use strict';
const names={arrival:'实地到达',observation:'已验证观察',reward:'已领取任务'};
function mount(root,model){
 const make=(tag,msg)=>{const e=document.createElement(tag);if(msg)e.textContent=msg;return e;};
 const card=make('section');card.className='field-card';card.id='fieldBooklet';
 const title=make('h3','远征记事编册'),tip=make('p','用已经存在的真实到达、观察和领取回执编一页。选择本身不改任务或存档。'),form=make('form');form.onsubmit=e=>e.preventDefault();
 const label=make('label','主题 '),select=make('select');select.setAttribute('aria-label','编册主题');label.append(select);form.append(label);
 for(const [id,v] of Object.entries(g.PetalFieldBooklet.themes)){const o=make('option',v.label);o.value=id;select.append(o);}
 const list=make('fieldset');list.append(make('legend','添加真实证据'));const checks=[];
 for(const e of model.evidence){const row=make('label'),input=make('input');input.type='checkbox';row.append(input,document.createTextNode(names[e.type]+' · '+e.label));list.append(row);checks.push([e.key,input]);}
 if(!checks.length)list.append(make('p','还没有可用回执。先实地完成路线、演练观察或一次领取。'));
 const status=make('p');status.id='fieldBookletStatus';status.setAttribute('aria-live','polite');
 const action=make('button','下载本页 JSON');action.type='button';form.append(list,status,action);card.append(title,tip,form);root.append(card);
 function sync(){
  const keys=checks.filter(([,c])=>c.checked).map(([k])=>k);
  const v=g.PetalFieldBooklet.build(model.evidence,select.value,keys);
  status.textContent=!v?'最多选六份回执':(v.complete?'完整 · 可下载':'还需要 '+v.missing.map(k=>names[k]).join('、'))+' · 已选 '+v.evidence.length;
  action.disabled=!v?.complete;
  return v;
 }
 select.onchange=sync;for(const [,c] of checks)c.onchange=sync;
 action.onclick=()=>{const v=sync();if(v?.complete)model.download(v);};
 sync();
}
g.PetalFieldBookletUI=Object.freeze({mount});
})(globalThis);
