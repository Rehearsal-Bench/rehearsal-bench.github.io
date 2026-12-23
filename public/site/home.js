const names=['标准开局','中炮对屏风马','挺兵开局'];
const runs=[...new Set(trials.map(g=>g.run))];
const groups=[...new Set(trials.map(g=>g.group))].sort((a,b)=>a-b);
const replay=g=>'site/xiangqi.html?trial='+g.trialId;
const label=g=>g.score.points===1?'胜':g.score.points===0?'负':'和';
const tone=g=>g.score.points===1?'win':g.score.points===0?'loss':'draw';
const displayName=g=>({'gpt-6.3-astra':'GPT-6.3 Astra','deepseek-v4.1-flash-1214':'DeepSeek V4.1 Flash 1214'})[g.model];
$('#how').onclick=()=>$('#about').click();
function record(g,compact){
 const title=displayName(g)+' · 第 '+g.group+' 组 · '+names[g.opening]+' · 红方'+label(g)+' · '+g.score.rounds+' 回合';
 return '<a class="record '+tone(g)+'" href="'+replay(g)+'" title="'+title+'" aria-label="'+title+'"><span><b>'+label(g)+'</b>'+
   (compact?'':g.score.rounds+' 回合')+'</span></a>';
}
function render(group){
 const sample=trials.filter(g=>!group||g.group===group);
 const compact=group===0&&groups.length>1;
 const ranking=runs.map(run=>{
   const games=sample.filter(g=>g.run===run);
   const points=games.reduce((n,g)=>n+g.score.points,0)/games.length;
   const counts=[1,.5,0].map(p=>games.filter(g=>g.score.points===p).length);
   return {games,points,counts};
 }).sort((a,b)=>b.points-a.points);
 $('#sample').textContent=(group?'第 '+group+' 组':groups.length+' 组')+' · '+sample.length+' 盘已核验';
 $('#reading').textContent=compact?'每个开局从左到右为第 '+groups.join('、')+' 组。点击结果查看回放。':'点击任一结果查看回放。';
 for(const button of $('#filters').children)button.setAttribute('aria-pressed',Number(button.dataset.group)===group);
 const board=$('#leaderboard');
 board.replaceChildren();
 board.classList.toggle('compact',compact);
 let position;
 ranking.forEach(({games,points,counts},i)=>{
   const first=games[0],row=document.createElement('div');
   if(!i||ranking[i-1].points!==points)position=i+1;
   row.className='rankgrid modelrow';
   const results=names.map((name,index)=>{
     const links=games.filter(g=>g.opening===index).sort((a,b)=>a.group-b.group).map(g=>record(g,compact)).join('');
     return '<div class="records"><small>'+name+'</small>'+links+'</div>';
   }).join('');
   row.innerHTML='<span class="place">'+String(position).padStart(2,'0')+'</span>'+
     '<a href="'+replay(first)+'" class="identity"><strong>'+displayName(first)+'</strong><span>'+(first.mode==='high'?'High':'Max')+'</span></a>'+
     '<strong class="pts">'+points.toFixed(3)+'</strong><span class="wdl">'+counts.join(' / ')+'</span>'+results+
     '<a class="jump-link" href="'+replay(first)+'" aria-label="查看 '+displayName(first)+' 回放">→</a>';
   row.onclick=e=>{if(!e.target.closest('a'))location.href=replay(first)};
   board.append(row);
 });
 const url=new URL(location.href);
 if(group)url.searchParams.set('group',group);else url.searchParams.delete('group');
 try{history.replaceState(null,'',url)}catch{}
}
for(let g=0;g<=5;g++){
 const button=document.createElement('button');
 button.textContent=g?'第 '+g+' 组':'总榜';
 button.dataset.group=g;
 button.disabled=!!g&&!groups.includes(g);
 if(button.disabled)button.title='尚未完成整组核验';
 button.onclick=()=>render(g);
 $('#filters').append(button);
}
const requested=Number(new URLSearchParams(location.search).get('group'));
render(groups.includes(requested)?requested:0);
