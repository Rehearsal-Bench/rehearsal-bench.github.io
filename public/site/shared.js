const $=s=>document.querySelector(s);
const page=document.body.dataset.page, here=page==='home'?'site/':'',home=here?'index.html':'../index.html';
const link=(id,url,name)=>'<a '+(page===id?'aria-current="page"':'')+' href="'+url+'">'+name+'</a>';
$('header').innerHTML='<div class="nav"><a class="brand" href="'+home+'"><img src="'+here+'brand.svg" alt="">Rehearsal-Bench</a><nav>'+
 link('home',home,'排行榜')+link('chess',here+'xiangqi.html','实测回放')+link('arena',here+'arena.html'+new URL(document.currentScript.src).search,'公开对弈')+
 '<button id="about">评测方法 <span>↗</span></button></nav></div>';
$('footer').innerHTML='<span>Rehearsal-Bench　/　Xiangqi</span><a href="'+here+'xiangqi-play.html">人机练习 ↗</a>';
document.body.insertAdjacentHTML('beforeend','<dialog id="info"><button aria-label="关闭" class="close">×</button><div id="content"></div></dialog>');
function show(html){$('#content').innerHTML=html;$('#info').showModal()}
$('.close').onclick=()=>$('#info').close();
$('#info').onclick=e=>{if(e.target===$('#info'))$('#info').close()};
$('#about').onclick=()=>show(`<small>METHOD　/　XIANGQI</small><h2>排名如何计算？</h2>
<p>模型执红，每组在标准开局、中炮对屏风马、挺兵开局各下一盘。共安排五组，双方六盘全部核验后该组才计入总榜。每胜 1 分，和棋 0.5 分，负 0 分。总榜按全部入榜对局的场均分排名，分组榜只计本组三盘，同分并列。回合数不含预置着法，不用于排名。</p>
<h3>模型能看到什么？</h3><p>规则、当前棋盘、可选着法和最近六回合记录。黑方在红方落子后独立搜索五层，依次模拟黑、红、黑、红、黑。模型看不到搜索结果。</p>
<h3>对局何时结束？</h3><p>将死或困毙判负。同一行棋方的局面累计出现三次，或连续 120 着无吃子判和。没有总回合上限，不另裁长将长捉。未完局不计分。</p>
<h3>结果如何核验？</h3><p>榜单仅收录经本地引擎重算、独立棋规和任务裁判复核的完整对局。每个模型在每种开局各测五盘，样本量有限。High 与 Max 指请求的推理档位，未限制输出长度。有多个合法选择时，缺少推理信号的响应会重试。Astra 有三处仅一种合法应着且未检测到推理信号，均由模型自行返回该着并经独立棋规核验，已在回放注明。</p>
<p>公开对弈供个人试验，不计入榜单。棋规及估值改编自 <a href="https://github.com/shibing624/chinese-chess-ai" rel="noreferrer" target="_blank"><u>chinese-chess-ai</u></a>，<a href="${here}../tasks/xiangqi/environment/vendor/LICENSE"><u>Apache 2.0</u></a>。</p>`);
function download(data){
 const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.download='xiangqi-'+(data.trialId??'local')+'-'+data.history.length+'.json';a.href=url;a.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function resetConfirm(reset){
 show('<h2>重新开始？</h2><p>当前记录将被清空，建议先下载棋谱。</p><button class="primary" id="yes">重新开始</button>');
 $('#yes').onclick=()=>{$('#info').close();reset()};
}
// Validate all coordinates before rendering. Never trust imported metadata as markup.
function readLocal(data){
 if(data?.task!=='xiangqi'||![0,1,2].includes(data.opening)||!Array.isArray(data.history)||!data.history.length||data.history.length>2000)throw Error();
 let state=XQ.initial(data.opening);
 const history=data.history.map(({action,reply},i)=>{
   for(const [red,move] of [[true,action],[false,reply]]){
     if(!red&&move===null&&i===data.history.length-1)break;
     if(state.outcome||!XQ.legal(state.board,red).includes(move))throw Error();
     state=XQ.move(state,move,red);
   }
   return {action,reply};
 });
 const notes=[];
 if(Array.isArray(data.notes)){
   const text=v=>typeof v==='string'?v.trim().slice(0,180):'';
   const count=history.length*2-(history.at(-1).reply===null?1:0);
   for(let i=0;i<count;i++){
     const n=data.notes[i];
     const prediction=/^[a-i][0-9][a-i][0-9]$/.test(text(n?.prediction))?text(n.prediction):'';
     if(n?.source==='engine'&&Number.isSafeInteger(n.nodes)&&n.nodes>0){
       notes.push({source:'engine',variation:text(n.variation),nodes:n.nodes,prediction});
     }else{
       const note={source:'model',intent:text(n?.intent),plan:text(n?.plan),prediction};
       if(typeof n?.trace==='string')note.trace=n.trace;
       notes.push(note);
     }
   }
 }
 const name=v=>typeof v==='string'?v.slice(0,80):'';
 return {task:'xiangqi',opening:data.opening,history,notes,redName:name(data.redName)||'导入棋谱',blackName:name(data.blackName)||'本地记录'};
}
function importFile(task,load,stop){
 const input=document.createElement('input');
 input.type='file';input.accept='.json';input.hidden=true;
 document.body.append(input);
 const button=document.createElement('button');button.textContent='导入棋谱';
 $('#save').before(button);
 button.onclick=()=>{stop();input.value='';input.click()};
 input.onchange=async()=>{
  const file=input.files[0];if(!file)return;
  try{
   if(file.size>32*1024*1024)throw Error();
   const data=JSON.parse(await file.text());
   const clean=readLocal(data);
   const official=window.trials.find(g=>g.opening===clean.opening&&g.model===data.model&&
     (data.trialId==null||g.trialId===data.trialId)&&
     JSON.stringify(g.history)===JSON.stringify(clean.history));
   if(page==='practice'){
     if(official){show('<h2>实测棋谱</h2><p><a href="xiangqi.html?trial='+official.trialId+'"><u>查看这盘五层回放</u></a></p>');return}
     const game=session(task,20261216,clean.opening);
     for(const row of clean.history)if(game.step(row.action).reply!==row.reply)throw Error();
     if(historyLog.length)resetConfirm(()=>load(clean));else load(clean);
   }else load(official||clean);
  }catch{show('<h2>无法回放</h2><p>请检查 JSON 棋谱的开局、着法和完整性。公开对弈棋谱请在实测回放页导入。</p>')}
 };
}

// Use text nodes for both model output and untrusted imported annotations.
function renderNote(panel,note,actual,board){
 const previous=panel.querySelector('dl');
 const appendReply=previous&&panel.closest('#moves')&&actual;
 const body=appendReply?previous:document.createElement('dl');
 function line(label,value){
   if(!value)return;
   const dt=document.createElement('dt'),dd=document.createElement('dd');
   dt.textContent=label;dd.textContent=value;
   body.append(dt,dd);
 }
 const predicted=note.prediction;
 function reply(){
   if(predicted&&actual)line('实战应着',XQ.label(board,actual)+' · '+actual+(predicted===actual?'　与预判一致':'　与预判不同'));
 }
 // Keep the existing text and selection intact as the opponent moves.
 if(appendReply){reply();return}
 if(note.source==='engine'){
   line('本地搜索','五层 · '+note.nodes.toLocaleString('zh-CN')+' 个节点');
   line('预演走法',note.variation);
 }else{
   if(note.trace){
     line('接口返回的推理原文',note.trace);
     body.firstChild.className='trace-title';
     body.lastChild.className='trace-text';
     body.lastChild.tabIndex=0;
   }
   line('本着目的',note.intent);
 }
 if(predicted){
   const [x,y]=XQ.decode(predicted);
   if(board[y][x])line('预判应着',XQ.label(board,predicted)+' · '+predicted);
 }
 if(note.source==='model')line('后续打算',note.plan);
 if(!body.childElementCount)line('暂无摘要','模型只返回了着法。');
 reply();
 previous?.remove();
 panel.append(body);
}
