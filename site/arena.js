'use strict';
const X=XQ;
(()=>{
const names=['标准开局','中炮对屏风马','挺兵开局'];
const system='你是决策者。比较候选行动的长期后果后，从合法列表选一项。最终答案只返回一行 JSON {"action":"合法动作代码","intent":"这一步的目的","prediction":"预计对手最可能应对的四字符动作代码","plan":"若对方这样走，下一着的打算"}。intent 和 plan 是给观众的简明中文讲解，各限一句，结合具体棋子和局面。不能预测或已终局时将 prediction 和 plan 留空。';
const sides=['red','black'];
const fields=side=>`<fieldset id="${side}"><legend>${side==='red'?'● 红方模型':'● 黑方模型'}</legend>
 <label>Base URL<input type="url" class="base" inputmode="url" spellcheck="false" autocomplete="off" required placeholder="https://api.example.com/v1"></label>
 <div class="cols"><label>Model ID<input type="text" class="model" autocomplete="off" spellcheck="false" required maxlength="100" placeholder="模型标识"></label>
 <label>推理设置<select class="effort"></select></label></div>
 <details class="adapter">
  <summary><span class="current"></span><span>接口适配</span></summary>
  <div class="cols"><label>模型系列<select class="family"></select></label>
  <label>接口协议<select class="protocol"></select></label></div>
  <p class="adapter-help"></p>
  <code class="params"></code>
 </details>
 <div class="cols budgets" hidden>
  <label>每着上限（tokens）<input type="number" min="1" step="1" class="tokens" value="16384" required></label>
  <label>思考预算（tokens）<input type="number" min="1024" step="1" class="budget" value="8192" required></label>
 </div>
 <label>API Key<input type="password" class="key" required autocomplete="off" spellcheck="false" placeholder="仅用于本局"></label>
 <label class="toggle-line"><input class="stream" type="checkbox" checked> 流式接收，实时查看接口返回的推理</label>
 </fieldset>`;
$('#sides').innerHTML=sides.map(fields).join('');
let duel,game,players,pending,active;
const opening=()=>Number($('#opening').value);
function renderBoard(state,last){
 $('#board').innerHTML=squares(state.board,{marked:last?.slice(2)});
}
function preview(){
 $('#turn').textContent=names[opening()];
 $('#phase').textContent='红方先行';
 $('#redLabel').textContent='红方模型';
 $('#blackLabel').textContent=duel?'黑方模型':'五层引擎';
 renderBoard(X.initial(opening()));
}
function changeMode(flag){
 duel=flag;
 $('#duel').setAttribute('aria-pressed',flag);
 $('#engine').setAttribute('aria-pressed',!flag);
 $('#black').disabled=$('#black').hidden=!flag;
 if(!flag)$('#black .key').value='';
 $('#error').textContent='';
 preview();
}
$('#engine').onclick=()=>changeMode(false);
$('#duel').onclick=()=>changeMode(true);
$('#opening').onchange=preview;
changeMode(new URLSearchParams(location.search).get('mode')==='duel');
class Problem extends Error{}
function controls(side){
 const root=$('#'+side),field=name=>root.querySelector('.'+name);
 const value=name=>field(name).value.trim();
 const {families,protocols,labels}=ModelAPI;
 const effort=field('effort');
 for(const [name,choices] of [['family',families],['protocol',protocols]]){
   for(const [v,label] of Object.entries(choices))field(name).add(new Option(label,v));
 }
 function profile(){
   return ModelAPI.preset(value('model'),value('base'),value('family'),value('protocol'));
 }
 function params(info){
   return ModelAPI.parameters(info,effort.value,field('tokens').valueAsNumber,field('budget').valueAsNumber);
 }
 function update(){
   const info=profile();
   const {protocol,family,options}=info;
   const key=[protocol,family,...options].join('/');
   if(effort.dataset.profile!==key){
     effort.replaceChildren(...options.map(v=>new Option(labels[v],v)));
     effort.dataset.profile=key;
   }
   const budgeted=effort.value==='budget';
   const native=protocol==='messages';
   field('budgets').hidden=field('tokens').disabled=!(budgeted||native);
   field('budget').parentElement.hidden=field('budget').disabled=!budgeted;
   const auto=value('family')==='auto'&&value('protocol')==='auto';
   field('current').textContent=(auto?'自动 · ':'手动 · ')+families[family]+' / '+(native?'Messages':'Chat Completions');
   field('adapter-help').textContent=native
     ?'Messages 使用 x-api-key。输出上限含思考预算，支持的档位取决于具体版本。'
     :'使用 Bearer 鉴权。别名可手动指定系列，网关有自己的档位时可选通用兼容。可用参数以服务商为准。';
   try{
     const args=params(info);
     field('params').textContent=Object.keys(args).length?JSON.stringify(args):'按接口默认设置，不额外发送推理参数。';
   }catch(err){field('params').textContent=err.message}
 }
 for(const name of ['base','model','family','protocol','effort','tokens','budget']){
   field(name).addEventListener('input',update);
   field(name).addEventListener('change',update);
 }
 update();
 return ()=>{
   update();
   const info=profile();
   const model=value('model'),key=value('key');
   if(!model||!key||/\s/.test(key))throw new Problem('请输入模型 ID 和有效的 API Key。');
   try{
     return {model,key,protocol:info.protocol,family:info.family,effort:effort.value,
       url:ModelAPI.endpoint(value('base'),info.protocol),stream:field('stream').checked,params:params(info)};
   }catch(err){throw new Problem(err.message)}
 };
}
const readPlayer={red:controls('red'),black:controls('black')};
function clearKeys(){
 document.querySelectorAll('.key').forEach(el=>el.value='');
 players=null;pending=null;
}
$('#settings').onsubmit=e=>{
 e.preventDefault();
 $('#error').textContent='';
 try{
  const configs=[readPlayer.red(),duel?readPlayer.black():null];
  const targets=configs.filter(Boolean);
  if(targets.some(p=>targets.some(q=>q.model===p.key||(p.key.length>=8&&(q.model.includes(p.key)||q.url.includes(p.key))))))throw new Problem('请勿将密钥填入模型 ID 或地址。');
  $('#destinations').replaceChildren(...targets.map(({url,model,effort,family,protocol,params,stream},i)=>{
    const p=document.createElement('p');
    p.textContent=(i?'黑方':'红方')+' · '+model+' · '+ModelAPI.labels[effort]+'\n'
      +ModelAPI.families[family]+' / '+ModelAPI.protocols[protocol]+' · '+(stream?'流式接收':'整次返回')+'\n'+url;
    if(Object.keys(params).length){
      const code=document.createElement('code');
      code.textContent=JSON.stringify(params);p.append(code);
    }
    return p;
  }));
  const limit=Number($('#limit').value);
  pending={configs,limit,opening:opening()};
  $('#cost').textContent=names[pending.opening]+' · '+(duel?'两方共':'红方')+'最多发出 '+limit+' 次计费请求，终局即停。';
  $('#confirm').showModal();
 }catch(err){$('#error').textContent=err instanceof Problem?err.message:'请检查接口设置。'}
};
$('#back').onclick=()=>$('#confirm').close();
$('#confirm').oncancel=()=>{pending=null};
$('#confirm').onclose=()=>{pending=null};
function view(){
 const {state,red,history}=game;
 const observation=X.observe(state);
 observation.side=red?'red':'black';
 observation.occurrences=state.seen[X.key(state.board,red)];
 return {observation,legal_actions:X.legal(state.board,red),history:history.slice(-6).map(({action,reply})=>({action,reply}))};
}
function rules(red){
 const other=duel?'对方也是模型。':'黑方独立搜索五层。';
 return '执'+(red?'红':'黑')+'下中国象棋，每次选一个合法着法，目标赢棋。坐标从左到右 a–i，从上到下 9–0。大写红方，小写黑方，K 将帅、A 士仕、B 象相、N 马、R 车、C 炮、P 兵卒。四字符起止坐标，例如 b0c2。'+other+'注意保护'+(red?'帅':'将')+'和无根子，避免送子。将死或困毙判负，含行棋方的局面三次出现或连续120个半回合无吃子判和。没有总回合限制。\n';
}
function readyTrace(){
 const panel=$('#thinking');
 $('#settings').before(panel);
 panel.hidden=false;
 panel.open=true;
 panel.dataset.state='ready';
 $('#traceSide').textContent='实时推理';
 $('#traceCount').textContent='面板已就绪';
 $('#traceBody').textContent='开局后，这里会逐段显示接口返回的推理原文。';
}
function beginTrace(side,config){
 const panel=$('#thinking'),box=$('#traceBody');
 panel.hidden=false;
 panel.dataset.state='pending';
 $('#traceSide').textContent=side+'实时推理 · 第 '+game.state.round+' 回合';
 $('#traceCount').textContent=config.stream?'等待数据':'整次返回';
 box.textContent=config.stream?'正在等待接口返回推理文本…':'已关闭流式接收，完成后显示接口返回的文本。';
 box.scrollTop=0;
}
function showTrace(value,complete=false){
 const box=$('#traceBody');
 const follow=box.scrollHeight-box.scrollTop-box.clientHeight<36;
 $('#thinking').dataset.state=complete?'complete':value?'receiving':'pending';
 if(box.firstChild&&value&&value.startsWith(box.textContent)){
   box.firstChild.appendData(value.slice(box.textContent.length));
 }else box.textContent=value||(complete?'接口没有返回可见的推理文本。':'正在等待接口返回推理文本…');
 $('#traceCount').textContent=value?(complete?'已接收':'接收中')+' · '+value.length.toLocaleString()+' 字':(complete?'未提供':'等待数据');
 if(follow)box.scrollTop=box.scrollHeight;
}
async function request(config,controller){
 const {body,headers}=ModelAPI.request(config,system,rules(game.red)+JSON.stringify(view()));
 const timer=setTimeout(()=>controller.abort('timeout'),1200000);
 try{
   const response=await fetch(config.url,{method:'POST',headers,
    body:JSON.stringify(body),signal:controller.signal,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store'});
   if([400,422].includes(response.status))throw new Problem('接口返回 HTTP '+response.status+'，请核对模型、协议和推理参数。可用「接口默认」重新开局，未自动重试。');
   if(!response.ok)throw new Problem('接口返回 HTTP '+response.status+'，请核对地址、鉴权、额度与参数。');
   let trace='',frame=0;
   const redact=value=>value.replaceAll(config.key,'[已隐藏]');
   function update(){
     frame=0;
     if(controller!==active)return;
     // Avoid displaying a credential prefix if a server echoes it across chunks.
     let safe=redact(trace);
     for(let n=Math.min(config.key.length-1,safe.length);n>0;n--){
       if(safe.endsWith(config.key.slice(0,n))){safe=safe.slice(0,-n);break}
     }
     showTrace(safe);
   }
   let result;
   try{
     result=await readCompletion(response,text=>{
       if(!text||controller!==active)return;
       trace+=text;
       if(!frame)frame=requestAnimationFrame(update);
     });
   }catch(error){
     if(frame){cancelAnimationFrame(frame);update()}
     throw error;
   }finally{
     cancelAnimationFrame(frame);
   }
   if(controller!==active)throw new Problem('请求已取消');
   trace=redact(trace);
   showTrace(trace,true);
   let raw=result.content;
   if(!raw||['length','content_filter','max_tokens','refusal','model_context_window_exceeded'].includes(result.finish))throw new Problem('接口没有返回完整的着法。');
   raw=raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
   const {action,intent,prediction,plan}=JSON.parse(raw);
   // Only accept the public annotation returned alongside the move.
   const clean=text=>{
     if(typeof text!=='string')return '';
     return text.replaceAll(config.key,'[已隐藏]').trim().slice(0,180);
   };
   return {action,trace,intent:clean(intent),prediction:clean(prediction),plan:clean(plan)};
 }catch(e){
   if(e instanceof Problem)throw e;
   if(controller.signal.reason==='timeout')throw new Problem('请求超时。');
   if(e.message==='incomplete')throw new Problem('流式响应提前断开，未落子。');
   if(e.message==='provider')throw new Problem('模型服务返回错误，未落子。');
   if(e instanceof SyntaxError)throw new Problem('模型没有按 JSON 格式返回着法。');
   throw new Problem('无法连接，请检查网络、接口地址和服务商的跨域设置。');
 }finally{clearTimeout(timer)}
}
function engine(signal){
 if(location.protocol==='file:')return new Promise((resolve,reject)=>setTimeout(()=>{
   if(signal.aborted)return reject();
   try{resolve(X.analyze(game.state.board,5,true))}catch{reject()}
 },50));
 return new Promise((resolve,reject)=>{
   const worker=new Worker('engine-worker.js');
   const stop=()=>{worker.terminate();reject(new Problem('本地引擎无法运行，请检查站点文件。'))};
   signal.addEventListener('abort',stop,{once:true});
   worker.onerror=stop;
   worker.onmessage=({data})=>{worker.terminate();resolve(data)};
   worker.postMessage(game.state.board);
 });
}
function engineNote(state,{line,nodes}){
 let board=state.board;
 const variation=line.map(move=>{
   const name=X.label(board,move);
   board=X.apply(board,move);
   return name;
 });
 return {source:'engine',variation:variation.join(' → '),nodes,
         prediction:line[1]||''};
}
function addMove(red,move,name,note,before){
 const list=$('#moves');
 const follow=list.scrollHeight-list.scrollTop-list.clientHeight<32;
 const previous=list.lastElementChild;
 if(previous){
   const earlier=game.notes.at(-2);
   if(earlier.prediction)renderNote(previous,earlier,move,before);
 }
 const item=document.createElement('details');
 item.className='decision'+(red?' red-move':'');
 item.open=$('#expandNew').checked;
 const summary=document.createElement('summary');
 for(const text of [game.history.length,red?'红方':'黑方',name,move,note.source==='engine'?'引擎预演':note.trace?'推理原文':'未返回推理']){
   const part=document.createElement('span');
   part.textContent=text;
   summary.append(part);
 }
 item.append(summary);
 renderNote(item,note,null,game.state.board);
 list.append(item);
 if(follow)list.scrollTop=list.scrollHeight;
}
function record(decision,local){
 const {state,red,history}=game;
 const move=local?decision.line[0]:decision.action;
 if(!X.legal(state.board,red).includes(move))throw new Problem('收到非法着法，棋局已停在原位。');
 const name=X.label(state.board,move);
 game.state=X.move(state,move,red);
 const note=local?engineNote(state,decision):{source:'model',trace:decision.trace,intent:decision.intent,plan:decision.plan,prediction:decision.prediction};
 if(game.state.outcome||!X.legal(game.state.board,!red).includes(note.prediction))note.prediction='';
 if(game.state.outcome&&!local)note.plan='';
 if(red)history.push({action:move,reply:null});
 else{
   history.at(-1).reply=move;
   game.state.round++;
 }
 game.notes.push(note);
 $('.movesheet').hidden=false;
 addMove(red,move,name,note,state.board);
 game.red=!red;
 $('#turn').textContent='第 '+history.length+' 回合';
 $('#phase').textContent=(red?'红':'黑')+' · '+name+(X.attacked(game.state.board,!red)?' · 将军':'');
 renderBoard(game.state,move);
}
function count(){$('#calls').textContent=game.calls+' / '+game.limit+' 次请求'}
function interrupt(){
 const old=active;active=null;
 old?.abort();
 const panel=$('#thinking');
 if(old&&['pending','receiving'].includes(panel.dataset.state)){
   if(panel.dataset.state==='pending')$('#traceBody').textContent='本次请求未收到推理文本。';
   panel.dataset.state='interrupted';
   $('#traceCount').textContent='已中断';
 }
}
function finish(){
 interrupt();
 clearKeys();
 const {outcome,reason}=game.state;
 $('#matchTitle').textContent=outcome?outcome+' · '+reason:'已结束 · 未完局';
 $('#message').textContent='共 '+game.history.length+' 回合。密钥已清除，本局不计入排行榜。';
 $('#pause').hidden=$('#stop').hidden=true;
 $('#again').hidden=false;
 $('#review').disabled=false;
 $('#error').textContent='';
}
function pause(error=''){
 interrupt();
 $('#matchTitle').textContent='已暂停';
 $('#pause').textContent='继续';
 $('#review').disabled=true;
 $('#message').textContent='轮到'+(game.red?'红方':'黑方')+'。继续时会重新计算当前着法，结束后可复盘。';
 $('#error').textContent=error;
 if(game.calls>=game.limit&&players[game.red?0:1]){
   $('#pause').disabled=true;
   $('#review').disabled=false;
   $('#message').textContent='已达到请求上限，未完局不计分。可下载棋谱或结束本局。';
 }
}
async function play(){
 if(active||!players)return;
 $('#error').textContent='';
 $('#matchTitle').textContent='对弈中';
 $('#pause').textContent='暂停';
 $('#review').disabled=true;
 while(players&&!game.state.outcome){
   const cfg=players[game.red?0:1];
   if(cfg&&game.calls>=game.limit){pause();return}
   const task=new AbortController();
   active=task;
   const side=game.red?'红方':'黑方';
   $('#message').textContent=cfg?side+'正在思考…':'黑方正在本机搜索五层…';
   try{
     if(cfg){game.calls++;count();beginTrace(side,cfg)}
     const decision=cfg?await request(cfg,task):await engine(task.signal);
     if(active!==task)return;
     record(decision,!cfg);
     if(cfg)$('#message').textContent=side+'已落子，可在棋谱展开本着。';
     if(game.state.outcome){finish();return}
     await new Promise(r=>setTimeout(r,350));
     if(active!==task)return;
   }catch(err){
     if(active===task)pause(err instanceof Problem?err.message:'对弈中断，未自动重试。');
     return;
   }
 }
}
$('#start').onclick=()=>{
 if(!pending)return;
 const {configs,opening,limit}=pending;
 pending=null;
 $('#confirm').close();
 clearKeys();
 players=configs;
 game={opening,limit,calls:0,red:true,state:X.initial(opening),history:[],notes:[],
       redName:configs[0].model,blackName:configs[1]?.model||'五层引擎'};
 $('#redLabel').textContent='红 · '+game.redName;
 $('#blackLabel').textContent='黑 · '+game.blackName;
 $('#settings').hidden=true;$('#match').hidden=false;
 $('#message').after($('#thinking'));
 $('#thinking').open=true;
 $('#again').hidden=$('.movesheet').hidden=true;
 $('#pause').disabled=$('#pause').hidden=$('#stop').hidden=false;
 $('#moves').replaceChildren();count();
 $('#includeTrace').checked=false;
 document.body.classList.add('playing');
 if(innerWidth<871)$('.live').scrollIntoView({block:'start'});
 play();
};
$('#pause').onclick=()=>active?pause():play();
$('#stop').onclick=finish;
$('#again').onclick=()=>{
 $('#settings').hidden=false;$('#match').hidden=$('.movesheet').hidden=true;
 document.body.classList.remove('playing');
 readyTrace();$('#moves').replaceChildren();
 game=null;preview();
};
function transcript(){
 const {opening,redName,blackName,history}=game;
 const notes=$('#includeTrace').checked?game.notes:game.notes.map(({trace,...note})=>note);
 return {task:'xiangqi',opening,redName,blackName,history,notes};
}
$('#save').onclick=()=>download(transcript());
$('#review').onclick=()=>{
 if(active)return;
 try{
   sessionStorage.setItem('rb-local',JSON.stringify(transcript()));
   clearKeys();location.href='xiangqi.html?local=1';
 }catch{$('#error').textContent='浏览器临时存储不可用或空间不足。请下载棋谱再导入，或取消包含推理原文。'}
};
if(typeof readCompletion==='function'){
 readyTrace();
 $('#startup').remove();
 $('#prepare').disabled=false;
}else{
 $('#startup').textContent='推理脚本加载失败，请重新载入页面。尚未发起请求。';
}
addEventListener('pagehide',()=>{interrupt();clearKeys()});
addEventListener('pageshow',e=>{if(e.persisted&&game&&!game.state.outcome)finish()});
})();
