const pt=(x,y)=>(50+x*100)+' '+(50+y*100);
function grid(){
 let d='M350 50L550 250M550 50L350 250M350 750L550 950M550 750L350 950';
 for(let y=0;y<10;y++)d+='M50 '+(50+y*100)+'h800';
 for(let x=50;x<900;x+=100)d+='M'+x+' 50v400M'+x+' 550v400';
 d+='M50 450v100M850 450v100';
 return `<svg viewBox="0 0 900 1000"><path d="${d}" stroke="#8e5a33" stroke-width="2" fill="none"/>
 <g font-size="49" fill="#87582c" text-anchor="middle" font-family="STKaiti,serif"><text x="242" y="518">楚　河</text><text x="658" y="518">漢　界</text></g></svg>`;
}
function squares(b,{actions=[],marked='',focus=null,tag='span'}={}){
 let html=grid();
 b.forEach((row,y)=>row.forEach((p,x)=>{
   const a=X.coord(x,y), target=focus&&actions.includes(focus+a);
   const friendly=actions.some(m=>m.startsWith(a));
   const active=(friendly||target);
   const chip=p?`<span class="stone ${p===p.toUpperCase()?'red':''}">${X.glyph[p]}</span>`:'';
   html+=`<${tag} class="cell ${active?'active':''} ${a===focus?'selected':''} ${target?'target':''} ${marked===a?'marked':''}" style="left:${100*x/9}%;top:${y*10}%" aria-label="${a} ${p?X.glyph[p]:'空'}" data-square="${a}" ${tag==='button'&&!active?'tabindex="-1" aria-disabled="true"':''}>${chip}</${tag}>`;
 }));
 return html;
}
