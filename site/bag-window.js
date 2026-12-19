(function(g){
'use strict';
const SIZE=24;
function layout(entries,{search='',rarity='all',sort='rarity',page=0}={}){
 const norm=String(search).trim().toLocaleLowerCase();
 const rows=entries.filter(e=>(!norm||e.name.toLocaleLowerCase().includes(norm))&&(rarity==='all'||e.rank===Number(rarity))).sort((a,b)=>{
  if(sort==='count')return b.count-a.count||b.rank-a.rank||a.name.localeCompare(b.name,'zh');
  if(sort==='name')return a.name.localeCompare(b.name,'zh')||b.rank-a.rank;
  return b.rank-a.rank||a.name.localeCompare(b.name,'zh');
 });
 const pages=Math.max(1,Math.ceil(rows.length/SIZE)),current=Math.max(0,Math.min(Number.isInteger(page)?page:0,pages-1));
 return Object.freeze({page:current,pages,visible:rows.length,total:entries.length,items:Object.freeze(rows.slice(current*SIZE,(current+1)*SIZE))});
}
g.PetalBagWindow=Object.freeze({layout,size:SIZE});
})(globalThis);
