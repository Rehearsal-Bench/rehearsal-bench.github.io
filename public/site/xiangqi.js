const X=XQ;
let s,analysis,choice,focus,preview,historyLog,timer,opening=1,replay=[];
const fmt=n=>Math.abs(n)>=50000?(n>0?'限内胜':'限内负'):(n>0?'+':'')+n;
function board(){
 let b=s.board;
 const line=choice?.line||[];
 for(const m of line.slice(0,preview))b=X.apply(b,m);
 const arrow=line[preview];
 const actions=preview===0&&!s.outcome?analysis.options.map(q=>q.action):[];
 let html=squares(b,{actions,focus,marked:preview?line[preview-1].slice(2):'',tag:'button'});
 if(arrow&&!focus){
   const [x,y,u,v]=X.decode(arrow);
   const length=Math.hypot(u-x,v-y);
   html+=`<svg viewBox="0 0 900 1000"><defs><marker id="tip" orient="auto" markerHeight="4" markerWidth="4" refX="3.6" refY="2"><path fill="#127356" d="M0 0L4 2L0 4Z"/></marker></defs>
   <path d="M${pt(x+.4*(u-x)/length,y+.4*(v-y)/length)}L${pt(u-.14*(u-x)/length,v-.14*(v-y)/length)}" stroke="#127356" opacity=".91" stroke-width="10" marker-end="url(#tip)"/></svg>`;
 }
 $('#board').innerHTML=html;
 document.querySelectorAll('.cell.active').forEach(el=>el.onclick=()=>{
   stop();
   const a=el.dataset.square, q=analysis.options.find(o=>o.action===focus+a);
   if(q){choice=q;focus=null;render()}
   else{focus=a===focus?null:a;board()}
 });
 $('#phase').textContent=s.outcome||(preview?'推演 · 第 '+preview+' 步':'实战 · 红方先行');
 $('#prompt').textContent=s.outcome?'本局已结束，下载记录可重放。':preview?'这里只是预演。点击“原局”返回实战局面。':
    focus?'点击绿色标记选择落点，再确认落子。':'绿箭头为候选着法。也可以点击红子，自选着法。';
}
function render(){
 const opts=analysis.options;
 $('#turn').textContent='第 '+(s.outcome?s.round-1:s.round)+' 回合';
 $('#search').textContent=s.outcome?'本局结果 · '+s.outcome+'（'+s.reason+'）':
   opts.length+' 种合法着法 · 搜索 '+analysis.nodes.toLocaleString()+' 个节点 · 分数越高越利红方';
 $('#auto').disabled=!!s.outcome;
 if(!timer)$('#auto').textContent=replay[historyLog.length]?'播放记录':'引擎自弈';
 $('#loss').textContent='平均估值损失 '+(historyLog.reduce((v,r)=>v+r.loss,0)/(historyLog.length||1)).toFixed(1);
 const show=opts.slice(0,4);
 if(choice&&!show.includes(choice))show.push(choice);
 $('#options').innerHTML=show.map(q=>`<button data-move="${q.action}" class="option ${choice===q?'chosen':''}"><span class="dot"></span><strong>${X.label(s.board,q.action)}　<span class="hint" style="display:inline">${q.action}</span></strong>${q===opts[0]?'<span class="badge">首选</span>':''}<b>${fmt(q.score)}</b></button>`).join('');
 document.querySelectorAll('[data-move]').forEach(el=>el.onclick=()=>{
    stop();preview=0;focus=null;choice=opts.find(q=>q.action===el.dataset.move);render()
 });
 let b=s.board;
 const line=(choice?.line||[]).map(m=>{
    const name=X.label(b,m);b=X.apply(b,m);return name;
 });
 $('#inspect').innerHTML=!choice?'<button id="again" class="primary">再来一局</button>':
  `<hr><h3>预演分支</h3><p class="hint">依次查看红方落子、黑方反制与红方续招。</p>
   <div class="moves">${['原局',...line].map((label,i)=>`<button class="${i===preview?'on':''}" data-step="${i}">${i?i+'. ':''}${label}</button>`).join('')}</div>
   <div class="hint">${preview?'已预演 '+preview+' 步，实战尚未改变。':'较引擎首选低 '+(opts[0].score-choice.score)+' 分。'} 落子后黑方独立搜索，可能偏离预演。</div>
   <button id="commit" class="primary">确认落子 · ${line[0]} →</button>`;
 document.querySelectorAll('[data-step]').forEach(el=>el.onclick=()=>{
    stop();focus=null;preview=Number(el.dataset.step);render();
 });
 if(choice)$('#commit').onclick=()=>{stop();commit()};
 else $('#again').onclick=reset;
 $('#records').innerHTML=historyLog.length?`<table><tr><th>回合</th><th>红方</th><th>黑方</th><th>损失</th></tr>${historyLog.slice().reverse().map(r=>`<tr><td>${r.round}</td><td>${r.action}</td><td>${r.reply||'—'}</td><td>${r.loss}</td></tr>`).join('')}</table>`:'<p class="sub">确认落子后，这里会记录双方的着法。</p>';
 board();
}
function preferred(){return analysis.options.find(o=>o.action===replay[historyLog.length]?.action)??analysis.options[0]}
function update(){
 if(replay.length&&historyLog.length>=replay.length){stop();replay=[]}
 preview=0;focus=null;
 analysis=s.outcome?{options:[]}:X.analyze(s.board);
 choice=preferred();render();
}
function commit(){
 if(replay.length&&replay[historyLog.length]?.action!==choice.action){
  replay=[];$('#trialStatus').textContent='已从原局分叉';
 }
 const next=X.advance(s,choice.action,analysis);
 historyLog.push({...next.receipt,candidates:analysis.options.slice(0,4)});
 s=next.state;if(s.outcome)stop();update();
}
function stop(){clearInterval(timer);timer=null;$('#auto').textContent='引擎自弈'}
function reset(trace){
 if(!trace?.history)$('#trialStatus').textContent='自由对弈';
 replay=trace?.history??[];if(trace?.task)$('#opening').value=trace.opening??1;
 stop();opening=Number($('#opening').value);s=X.initial(opening);historyLog=[];update();
}
$('#auto').onclick=()=>{
 if(timer){stop();return}
 $('#auto').textContent='暂停对弈';preview=0;focus=null;choice=preferred();render();
 timer=setInterval(()=>{if(preview<choice.line.length){preview++;render()}else commit()},750);
};
$('#opening').onchange=()=>{
 const wanted=$('#opening').value;
 if(historyLog.length){stop();$('#opening').value=opening;resetConfirm(()=>{$('#opening').value=wanted;reset()})}
 else reset();
};
$('#reset').onclick=()=>{stop();resetConfirm(reset)};
$('#save').onclick=()=>download({task:'xiangqi',opening,history:historyLog});
importFile('xiangqi',reset,stop);
reset();
