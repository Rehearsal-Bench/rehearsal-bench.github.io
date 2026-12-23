const X=XQ;
const games=window.trials.filter(t=>t.task==='xiangqi'&&t.blackDepth===5);
const models=[...new Map(games.map(g=>[g.run,g.label]))];
$('#model').replaceChildren(...models.map(([model,label])=>new Option(label,model)));
const groups=[...new Set(games.map(g=>g.group))].sort((a,b)=>a-b);
$('#group').replaceChildren(...groups.map(n=>new Option('第 '+n+' 组',n)));
const openings=['标准开局','中炮对屏风马','挺兵开局'];
const icon=path=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${path}"/></svg>`;
const triangle=icon('M6 3v18l14-9Z');
for(const [id,path] of Object.entries({
 first:'M4 4h2v16H4z M19 4v16L7 12Z',prev:'M17 4v16L5 12Z',
 next:'M7 4v16l12-8Z',last:'M18 4h2v16h-2z M5 4v16l12-8Z'
}))$('#'+id).innerHTML=icon(path);

// Round, side and a brief description of each verified depth-five turning point.
const fivePlyNotes=[
 [
  [7,false,'黑炮沉底吃车','黑炮从 i3 直下 i0，隔着红相吃掉红车。第 9 回合，黑车又在底线吃掉红炮。'],
  [11,false,'黑车长驱直入','黑车从 h9 直进九格，吃掉红马。第 15 回合黑象再吃掉红方最后一门炮。'],
  [24,false,'双车联手将死','红兵刚吃掉黑马，黑车随即平到 d1 将军。另一辆黑车在 e1 保护它，红帅无法脱身。']
 ],
 [
  [14,false,'黑车吃掉中路红车','红相进七吃马，黑车从 b6 横移到 e6，吃掉红车。黑方保住了两辆车。'],
  [37,false,'黑炮解将还将','红炮平五将军。黑炮从 e1 退到 e6，吃炮解将，同时又向红帅将军。'],
  [49,true,'车六平九，漏掉一步杀','实战黑车平到 d3 将死。复盘改走帅六退一，黑方 44 种应着均不能立即将死，后续胜负仍未定。']
 ],
 [
  [21,true,'换车后少一炮','红车在 a8 吃车，下一着黑炮就把红车吃回。双方各剩一车，但黑方多一门炮。'],
  [29,false,'黑车连吃马、车','黑车先在 c3 吃马，再平到 d3 吃掉红方最后一辆车。'],
  [32,false,'双炮沉底将死','黑炮进到 b0，给 a0 的另一门炮搭起炮架，沿底线将军。黑车守在 d1，红帅无路可走。']
 ]
];

const highNotes=[
 [
  [17,true,'双车占住七路','红车从 g7 平到 c7 吃马。另一辆红车就在前方 c8，下一回合进到 c9 吃象。'],
  [50,true,'连续将军，再横车吃车','红车先到 i9 将军，退到 i8 再将军，逼黑将走到 f7。第 52 回合横移到 b8，吃掉黑方最后一辆车。'],
  [54,true,'车八平四，单车将死','红车移到 f5，封住黑将在 f 线上的进退。若黑将横移到 e8 就会与红帅照面，黑方无着可解。']
 ],
 [
  [19,true,'红车吃马，黑车反将','红车横移到 i8 吃马。黑车随即沉底将军，接着退回 h8 再将军，第 21 回合吃掉红车。'],
  [37,true,'红兵走到 e6','记住这个局面。黑将退回 f9，红兵平到 f6，黑将又进到 f8。'],
  [41,true,'红兵回中，三次重复判和','第 37、39、41 回合红方落子后，棋子位置完全相同，且都轮到黑方走。按本次评测规则判和。']
 ],
 [
  [4,false,'黑车直下吃车','红马吃掉将军的黑炮，黑车沿空出的八路从 h9 直下 h0，吃掉红车。'],
  [14,true,'吃士将军后丢车','红车平到 e8 吃士将军，被黑马吃回。第 15 回合红马吃掉这匹黑马，另一匹黑马跳到 c2。'],
  [16,true,'跳马吃象，漏掉一步杀','实战黑车平到 d0 吃仕将死。红方 9 种走法中只有仕四进五能避开当场被杀，后续胜负未定。']
 ]
];

// Disambiguate two identical pieces on one file, keeping the coordinate as a tooltip.
function notation(b,m){
 const [x,y]=X.decode(m),piece=b[y][x],name=X.label(b,m);
 const rows=b.map((row,j)=>row[x]===piece?j:-1).filter(j=>j>=0);
 if(rows.length!==2||!'RNCPrncp'.includes(piece))return name;
 const front=piece===piece.toUpperCase()?rows[0]:rows[1];
 return (y===front?'前':'后')+name[0]+name.slice(2);
}
function framesFor(t){
 let s=X.initial(t.opening??1);
 const frames=[{s}];
 for(const [i,row] of t.history.entries()){
  for(const red of [true,false]){
   const move=red?row.action:row.reply;
   if(!red&&move===null&&(s.outcome||(!t.score&&i===t.history.length-1)))continue;
   if(s.outcome||!X.legal(s.board,red).includes(move))throw Error('棋谱含非法着法');
   const [,,x,y]=X.decode(move);
   const captured=X.glyph[s.board[y][x]];
   const label=notation(s.board,move);
   s=X.move(s,move,red);
   const check=X.attacked(s.board,!red);
   frames.push({s,move,red,label,captured,check,round:i+1});
  }
 }
 if(t.score&&(s.outcome!==t.score.outcome||s.reason!==t.score.reason||t.score.rounds!==t.history.length))throw Error('棋谱和终局不一致');
 return frames;
}
const shortResult=s=>s.outcome||'未完';
const tone=s=>s.outcome==='红胜'?'win':s.outcome==='黑胜'?'defeat':'';
const badge=s=>`<span class="result ${tone(s)}">${shortResult(s)}</span>`;
const outcome=s=>s.outcome?(s.reason==='三次重复局面'?'三次重复':s.reason):'记录结束';
const side=red=>red?'红方':'黑方';
let current,frames,chapters,ply=0,timer=null;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
function closingChecks(){
 const last=frames.length-1;
 if(frames[last].s.reason!=='将死'||!frames[last].check)return [];
 const checks=[];
 for(let i=last;i>0&&frames[i].check;i-=2)checks.unshift(i);
 return checks.length>=2?checks:[];
}
function notes(t){
 const book=t.group===1&&games.includes(t)&&{'deepseek-v4.1-flash-1214':fivePlyNotes,'gpt-6.3-astra-high':highNotes}[t.run]?.[t.opening];
 if(book&&book.at(-1)[0]===t.history.length)
  return book.map(([n,red,title,text])=>[2*n-Number(red),title,text]);
 const end=frames.length-1,seen=[];
 const checks=closingChecks();
 const indices=[frames.findIndex(f=>f.captured),frames.findIndex(f=>f.check),...checks,end];
 for(const i of indices.filter(i=>i>0).sort((a,b)=>a-b)){
  if(seen.some(n=>n[0]===i))continue;
  const f=frames[i],name=side(f.red)+f.label;
  if(i===end)seen.push([i,shortResult(f.s)+' · '+outcome(f.s),name+(f.captured?'，吃掉'+side(!f.red)+'的'+f.captured:'')+'。'+(f.s.outcome?'本局在此结束。':'文件仅记录到这一着。')]);
  else if(checks.includes(i)){
    const reply=frames[i+1];
    const capture=f.captured?'，吃掉'+side(!f.red)+'的'+f.captured:'';
    seen.push([i,'连续将军 · 第 '+(checks.indexOf(i)+1)+' 着',name+capture+'。'+side(reply.red)+reply.label+'应将。']);
  }
  else if(f.check)seen.push([i,'首次将军',name+'，'+side(!f.red)+'需要应将。']);
  else seen.push([i,'首次吃子',name+'，吃掉'+side(!f.red)+'的'+f.captured+'。']);
 }
 return seen;
}
function populate(t){
 const active=games.indexOf(t);
 $('#replayNote').open=false;
 $('#replayHeading').textContent=active<0?'本地棋谱回放':'象棋实测回放';
 $('#engineHint').hidden=active<0;
 $('#modelName').textContent=active<0?(t.redName||'导入棋谱'):t.label;
 $('#blackName').textContent=active<0?'黑方':'黑方 · 本地引擎';
 $('#modelName').hidden=active>=0&&models.length>1;
 $('#model').hidden=!$('#modelName').hidden;
 $('#model').value=t.run;
 $('#restore').hidden=active>=0;
 $('#inference').textContent=active<0?'':({ 'flash-max':'红方开启 Max 思考。', high:'红方请求 High 推理。', default:'红方使用接口默认推理设置。' })[t.mode]+`本局在 ${t.observed}/${t.responses} 次响应中检测到推理信号。`;
 if(active>=0&&t.forcedRounds?.length)
   $('#inference').textContent+='第 '+t.forcedRounds.join('、')+' 回合仅有一种合法着法，模型返回该着，未检测到推理信号。';
 $('#group').hidden=active<0;
 $('#group').value=t.group;
 const selected=games.filter(g=>g.run===t.run&&g.group===t.group);
 $('#depth').textContent=active<0?(t.blackName||'导入棋谱'):'五层搜索';
 const totals=['红胜','和棋','黑胜'].map(k=>selected.filter(r=>r.score.outcome===k).length);
 $('.total').hidden=active<0;
 $('#total').textContent=active<0?'':totals[0]+' 胜 '+totals[1]+' 和 '+totals[2]+' 负';
 $('#games').innerHTML=selected.map(g=>`<button data-game="${games.indexOf(g)}" aria-pressed="${g===t}"><b>${openings[g.opening]}</b><span class="summary">${badge(g.score)}<small>${g.score.rounds} 回合</small></span></button>`).join('');
 $('#games').hidden=active<0;
 $('#games').querySelectorAll('button').forEach(b=>b.onclick=()=>loadGame(games[+b.dataset.game]));
 const final=frames.at(-1).s;
 $('#result').textContent=`本局 ${shortResult(final)} · ${outcome(final)} · ${t.history.length} 回合`;
 $('#seek').max=frames.length-1;
 chapters=notes(t);
 $('#chapters').innerHTML=chapters.map(([i,title,body])=>`<button class="chapter" data-ply="${i}" title="跳至第 ${frames[i].round} 回合"><span class="jump">${String(frames[i].round).padStart(2,'0')}</span><span><b>${title}</b><span class="hint">${body}</span></span></button>`).join('');
 const firstCheck=closingChecks()[0];
 const firstClosing=chapters.find(([i])=>frames[i].round>t.history.length-10);
 const from=t.group===1&&games.includes(t)&&t.run==='gpt-6.3-astra-high'&&t.opening===0?50:
   firstCheck?frames[firstCheck].round:Math.max(1,Math.min(t.history.length-5,frames[firstClosing[0]].round));
 $('#finish').innerHTML=triangle+' 从第 '+from+' 回合看';
 $('#finish').onclick=()=>{jump(2*(from-1));revealBoard();play()};
 function entry(i){
  const f=frames[i];
  if(!f)return '<span>—</span>';
  const flag=f.s.outcome?outcome(f.s):f.check?'将军':f.captured?'吃'+f.captured:'';
  return `<button class="ply ${f.red?'red-text':''}" data-ply="${i}" title="${f.move}" aria-label="第${f.round}回合 ${side(f.red)} ${f.label} ${flag}">${f.label}<i>${flag}</i></button>`;
 }
 $('#notation').innerHTML=t.history.map((_,i)=>`<div class="pair"><span class="num">${i+1}</span>${entry(i*2+1)}${entry(i*2+2)}</div>`).join('');
 $('#notation').scrollTop=0;
 document.querySelectorAll('[data-ply]').forEach(b=>b.onclick=()=>{jump(+b.dataset.ply);revealBoard()});
}
function revealBoard(){
 if(matchMedia('(max-width:920px)').matches) $('.stage').scrollIntoView({block:'nearest'});
}
function drawBoard(f,animate){
 const el=$('#board');
 el.innerHTML=squares(f.s.board);
 if(!f.move)return;
 const [x,y,u,v]=X.decode(f.move),color=f.red?'#bc361e':'#1f4939';
 const tile=xy=>el.querySelector('[data-square="'+xy+'"]');
 const dest=tile(f.move.slice(2));
 el.style.setProperty('--side',color);
 tile(f.move.slice(0,2)).classList.add('source');
 dest.classList.add('last');
 el.insertAdjacentHTML('beforeend',`<svg viewBox="0 0 900 1000" aria-hidden="true"><path d="M${pt(x,y)}L${pt(u,v)}" stroke="${color}" stroke-width="9" opacity=".77" stroke-linecap="round" stroke-dasharray="14 14"/></svg>`);
 if(f.check){
  const k=f.s.board.flat().indexOf(f.red?'k':'K');
  tile(X.coord(k%9,Math.floor(k/9))).classList.add('king');
 }
 if(animate&&!reduced.matches){
  dest.style.zIndex='2';
  dest.animate([{transform:`translate(${(x-u)*100}%,${(y-v)*100}%)`},{transform:'none'}],{duration:Math.min(290,420/Number($('#speed').value)),easing:'ease-out'});
 }
}
function display(n,animate=false){
 ply=Math.max(0,Math.min(n,frames.length-1));
 const f=frames[ply],end=ply===frames.length-1;
 if(end)pause();
 drawBoard(f,animate);
 const panel=$('#replayNote'),note=current.notes?.[ply-1];
 panel.hidden=!note;
 if(note){
  panel.querySelector('summary').textContent=side(f.red)+' · '+f.label+'　'+(note.source==='engine'?'引擎预演':note.trace?'推理原文与说明':'思路摘要');
  renderNote(panel,note,frames[ply+1]?.move,f.s.board);
 }
 $('#seek').value=ply;
 $('#count').textContent=ply+' / '+(frames.length-1)+' 着';
 $('#turn').textContent=ply?'第 '+f.round+' 回合':'开局';
 const flag=f.s.outcome?f.s.outcome+' · '+outcome(f.s):f.check?'将军':'';
 $('#now').innerHTML=ply?`<b class="${f.red?'red-text':''}">${side(f.red)} · ${f.label}</b><small>${f.move}</small>${f.captured?'<i>吃'+f.captured+'</i>':''}${flag?'<i>'+flag+'</i>':''}`:
  openings[current.opening??1]+' · 红方先行';
 $('#prev').disabled=$('#first').disabled=!ply;
 $('#next').disabled=$('#last').disabled=end;
 const list=$('#notation');
 const row=list.querySelector('[data-ply="'+ply+'"]');
 list.querySelector('[aria-current]')?.removeAttribute('aria-current');
 if(row){
  row.setAttribute('aria-current','true');
  const rect=row.getBoundingClientRect(),box=list.getBoundingClientRect();
  if(rect.bottom>box.bottom||rect.top<box.top)list.scrollTop+=rect.top-box.top-box.height/2+rect.height/2;
 }else list.scrollTop=0;
 const chapter=chapters.filter(([i])=>i<=ply).at(-1);
 document.querySelectorAll('.chapter').forEach(b=>b.setAttribute('aria-current',+b.dataset.ply===chapter?.[0]));
 buttons();
}
function buttons(){
 $('#play').innerHTML=timer?icon('M5 4h5v16H5z M14 4h5v16h-5z')+'暂停':triangle+(ply===frames.length-1?'重播':ply?'继续':'播放');
}
function pause(){clearInterval(timer);timer=null;if(frames)buttons()}
function jump(n){pause();display(n,n===ply+1)}
function play(){
 pause();
 if(ply===frames.length-1)display(0);
 timer=setInterval(()=>display(ply+1,true),1500/Number($('#speed').value));
 buttons();
}
function loadGame(t,start=0){
 pause();
 const built=framesFor(t);
 current=t;frames=built;
 populate(t);
 display(Number.isInteger(start)?start:0);
 const url=new URL(location.href);
 url.searchParams.delete('ply');
 if(games.includes(t)){url.searchParams.delete('local');url.searchParams.set('trial',t.trialId)}else url.searchParams.delete('trial');
 try{history.replaceState(null,'',url)}catch{/* Some local file origins disallow history replacement. */}
}
$('#model').onchange=$('#group').onchange=()=>loadGame(games.find(g=>
 g.opening===current.opening&&g.group===Number($('#group').value)&&g.run===$('#model').value));
$('#first').onclick=()=>jump(0);
$('#last').onclick=()=>jump(frames.length-1);
$('#next').onclick=()=>jump(ply+1);
$('#prev').onclick=()=>jump(ply-1);
$('#play').onclick=()=>timer?pause():play();
$('#speed').onchange=()=>{if(timer)play()};
$('#seek').oninput=e=>jump(+e.target.value);
$('#save').onclick=()=>download(current);
$('#about').addEventListener('click',pause);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause()});
document.addEventListener('keydown',e=>{
 if($('dialog').open||e.altKey||e.ctrlKey||e.metaKey||e.target.matches('input,select'))return;
 if(e.key==='ArrowLeft')jump(ply-1);
 else if(e.key==='ArrowRight')jump(ply+1);
 else if(e.code==='Space'&&!e.target.matches('a,summary,button'))$('#play').click();
 else return;
 e.preventDefault();
});
importFile('xiangqi',data=>loadGame(data),pause);
const query=new URLSearchParams(location.search);
const featured=games[0];
const requested=games.find(g=>String(g.trialId)===query.get('trial'));
if(query.has('local')){
 try{loadGame(readLocal(JSON.parse(sessionStorage.getItem('rb-local'))))}
 catch{loadGame(featured);show('<h2>本地棋谱不可用</h2><p>请在原标签页打开，或导入下载的棋谱。</p>')}
}else loadGame(requested??featured,requested?Number(query.get('ply')):0);
