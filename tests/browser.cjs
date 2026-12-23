const {chromium}=require('playwright');
const assert=require('node:assert/strict'), fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true});
 try{
 const p=await b.newPage({viewport:{width:1360,height:900}});
 p.setDefaultTimeout(7000);
 const errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.log(e.message)});
 p.on('console',msg=>{if(msg.type()==='error')console.log('console',msg.text().slice(0,190))});
 const url='http://127.0.0.1:'+(process.env.PORT||18791)+'/';
 const goto=path=>p.goto(url+path);
 const shot=name=>process.env.SCREENSHOTS?p.screenshot({path:name+'.png',fullPage:true}):null;
 const mobile=async w=>{await p.setViewportSize({width:w,height:844});assert.equal(await p.evaluate(()=>document.body.scrollWidth),w)};
 await goto('');await shot('desk');
 await mobile(390);await shot('mobile');
 const hrefs=await p.locator('.record').evaluateAll(a=>a.map(e=>e.href));
 const groupNumbers=await p.evaluate(()=>[...new Set(trials.map(t=>t.group))]);
 assert.equal(hrefs.length,6*groupNumbers.length);
 assert.equal(new Set(hrefs).size,hrefs.length);
 assert.equal(await p.locator('#filters button').count(),6);
 for(const group of groupNumbers){
   await p.click('#filters [data-group="'+group+'"]');
   assert.equal(await p.locator('.record').count(),6);
   assert(await p.evaluate(g=>[...document.querySelectorAll('.record')].every(a=>
     trials.find(t=>t.trialId===Number(new URL(a.href).searchParams.get('trial'))).group===g),group));
 }
 await p.click('#filters [data-group="0"]');
 assert.equal(await p.locator('.record').count(),hrefs.length);
 assert.equal(await p.locator('.identity').count(),2);
 for(const [i,href] of hrefs.entries()){
   await p.goto(href);await p.click('#last');assert.equal(await p.evaluate(()=>current.score.outcome===frames.at(-1).s.outcome),true);
   assert.equal(await p.locator('#model option').count(),2);
   assert.equal(await p.locator('#games button').count(),3);
   assert.equal(await p.inputValue('#group'),await p.evaluate(()=>String(current.group)));
   assert.equal(await p.evaluate(()=>Number(new URL(location.href).searchParams.get('trial'))===current.trialId),true);
   if(i===0)await shot('replayMobile');
   if(await p.evaluate(()=>current.trialId===37)){
     assert.match(await p.innerText('#finish'),/第 30 回合/);
     assert.match(await p.innerText('#chapters'),/连续将军/);
   }
   if(await p.evaluate(()=>current.forcedRounds?.length))assert.match(await p.innerText('#inference'),/仅有一种合法着法/);
   console.log(i,await p.innerText('#result'));
   await mobile(390);
 }
 await goto('site/xiangqi.html?trial=20');
 await p.selectOption('#model','gpt-6.3-astra-high');assert.match(p.url(),/trial=26/);
 for(const group of groupNumbers){
   await p.selectOption('#group',String(group));
   assert(await p.evaluate(g=>current.group===g&&current.opening===2&&current.mode==='high',group));
 }
 await mobile(1360);await shot('groupDesktop');
 await goto('site/xiangqi-play.html');await p.waitForSelector('#board .stone');
 await mobile(1360);await goto('site/arena.html');await shot('setup');
 assert.equal(await p.textContent('#traceCount'),'面板已就绪');
 assert(await p.isVisible('#traceBody'));
 assert(!await p.isDisabled('#prepare'));
 await p.click('#thinking summary');assert(!await p.isVisible('#traceBody'));
 await mobile(390);await shot('mobsetup');await p.click('#duel');await mobile(360);await mobile(1280);
 const ref=['b0c2','b9c7','c2b0','c7b9'];let count=0,mode='repeat',seen=[];
 await p.route('https://*.example.invalid/**',async r=>{
   const req=r.request();
   if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'POST'}});
   const data=req.postDataJSON(),obs=JSON.parse(data.messages[1].content.split('\n').at(-1));
   assert.match(data.messages[0].content,/intent/);
   assert.doesNotMatch(JSON.stringify(obs),/intent|prediction|plan|摘要|接口示例片段/);
   assert.equal(data.stream,mode==='engine'?undefined:true);
   const side=obs.observation.side;
   const endpoint='https://'+side+'.example.invalid/v1/chat/completions';
   const auth=await req.headerValue('authorization');
   seen.push([side,req.url()===endpoint,auth==='Bearer test-'+side,data.model==='demo-'+side,data.reasoning_effort||'default']);
   let move=mode==='repeat'?ref[count%4]:mode==='bad'?'zzzz':'h2e2';
   const annotation=mode==='repeat'?{
     intent:side==='red'?'红方出马，控制中路。':'黑方出马，保护中卒。',
     prediction:count===1?'h0g2':ref[(count+1)%4],
     plan:count===2?'<img src=x onerror=alert(1)> test-red':'保持两翼机动。'
   }:{};
   count++;
   if(mode==='slow')await new Promise(f=>setTimeout(f,900));
   await r.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},json:{choices:[{message:{reasoning_content:mode==='repeat'?'接口示例片段':undefined,content:JSON.stringify({action:move,...annotation})}}]}}).catch(()=>{});
 });
 async function setup(dual,limit){
   await goto('site/arena.html'+(dual?'?mode=duel':''));
   for(const side of dual?['red','black']:['red']){
    const field=kind=>'#'+side+' .'+kind;
    await p.fill(field('base'),'https://'+side+'.example.invalid/v1'+(side==='red'?'':'/chat/completions'));
    await p.fill(field('model'),'demo-'+side);await p.fill(field('key'),'test-'+side);
   }
   if(mode==='engine')await p.uncheck('#red .stream');
   await p.selectOption('#red .effort','high');await p.fill('#limit',String(limit));
   await p.click('#thinking summary');
   await p.click('#prepare');assert.equal(await p.locator('#confirm').isVisible(),true);
   assert.doesNotMatch(await p.innerText('#confirm'),/test-red|test-black/);
   await p.click('#start');
 }
 await setup(true,20);await p.waitForSelector('#again');assert.match(await p.innerText('#matchTitle'),/和棋/);
 assert.equal(count,8);assert(seen.every(([s,url,auth,model,e])=>url&&auth&&model&&e===(s==='red'?'high':'default')));
 const moves=p.locator('#moves .decision');
 assert.equal(await moves.count(),8);
 assert.equal(await p.locator('#moves details[open]').count(),0);
 await moves.first().locator('summary').click();
 assert.match(await moves.first().innerText(),/红方出马/);
 assert.match(await moves.first().innerText(),/与预判一致/);
 await moves.nth(1).locator('summary').click();
 assert.match(await moves.nth(1).innerText(),/与预判不同/);
 assert.equal(await p.locator('#moves img').count(),0);
 await shot('duel');
 await mobile(375);await shot('mobileNotes');await mobile(1280);
 const dl=p.waitForEvent('download');await p.click('#save');const log=fs.readFileSync(await (await dl).path(),'utf8');
 assert.doesNotMatch(log,/test-red|test-black|example.invalid|接口示例片段/);
 assert.equal(JSON.parse(log).notes.length,8);assert(JSON.parse(log).notes.every(n=>!('trace' in n)));
 await p.click('#review');await p.waitForSelector('#last');await p.click('#last');assert.match(await p.innerText('#result'),/和棋/);
 assert.equal(await p.locator('#replayNote[open]').count(),0);
 await p.click('#first');await p.click('#next');await p.click('#replayNote summary');
 assert.match(await p.innerText('#replayNote'),/红方出马/);
 await p.click('#next');assert.match(await p.innerText('#replayNote'),/黑方出马/);
 await p.goto(url+'site/xiangqi.html');
 await p.locator('input[type=file]').setInputFiles({name:'game.json',mimeType:'application/json',buffer:Buffer.from(log)});
 await p.waitForFunction(()=>document.querySelector('#replayHeading').textContent==='本地棋谱回放');
 await p.click('#next');await p.click('#replayNote summary');
 assert.match(await p.innerText('#replayNote'),/与预判一致/);
 mode='bad';await setup(false,1);await p.waitForSelector('#error:not(:empty)');assert.match(await p.innerText('#error'),/非法/);assert(await p.isDisabled('#pause'));
 mode='slow';await setup(false,3);await p.click('#pause');await p.waitForTimeout(1200);assert.equal(await p.locator('#moves details').count(),0);
 assert.equal(await p.textContent('#traceCount'),'已中断');
 await p.click('#stop');assert.match(await p.innerText('#matchTitle'),/未完/);
 mode='engine';await setup(false,1);
 await p.waitForSelector('#expandNew');
 await p.check('#expandNew');
 await p.waitForFunction(()=>document.querySelector('#pause').disabled,null,{timeout:45000});
 const down=p.waitForEvent('download');await p.click('#save');const data=JSON.parse(fs.readFileSync(await (await down).path(),'utf8'));
 assert.deepEqual(data.history,[{action:'h2e2',reply:'b7c7'}]);assert.equal(data.notes[1].nodes,274633);
 assert.equal(data.notes[1].variation.split(' → ').length,5);
 await moves.first().locator('summary').click();
 assert.match(await moves.first().innerText(),/模型只返回了着法/);
 assert.equal(await moves.last().getAttribute('open'),'');
 assert.match(await moves.last().innerText(),/预演走法/);
 assert.equal(await p.textContent('#traceCount'),'未提供');
 await shot('engineNotes');console.log('five ply and notes ok');
 await goto('site/arena.html');
 await p.fill('#red .base','http://insecure.example.invalid/v1');
 await p.fill('#red .key','test-red');
 await p.fill('#red .model','demo');
 await p.click('#prepare');
 assert.match(await p.innerText('#error'),/HTTPS/);
 mode="stream";
 // Mixed protocols on separate hosts. Test only through intercepted requests.
 await goto('site/arena.html?mode=duel');
 const captured=[];
 await p.route('https://*.mixed.invalid/**',async r=>{
   const req=r.request();
   if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Content-Type, x-api-key, anthropic-version','Access-Control-Allow-Methods':'POST'}});
   captured.push([req.url(),req.postDataJSON(),await req.allHeaders()]);
   const headers={'Access-Control-Allow-Origin':'*'};
   if(req.url().endsWith('/messages')){
     const packets=[
       {type:'content_block_delta',delta:{type:'thinking_delta',thinking:'黑方接口片段'}},
       {type:'content_block_delta',delta:{type:'text_delta',text:'{"action":"b7c7"}'}},
       {type:'message_delta',delta:{stop_reason:'end_turn'}},{type:'message_stop'}
     ];
     return r.fulfill({headers,contentType:'text/event-stream',body:packets.map(x=>'event: '+x.type+'\ndata: '+JSON.stringify(x)+'\n\n').join('')});
   }
   return r.fulfill({headers,json:{choices:[{message:{reasoning_content:'红方接口片段',content:'{"action":"h2e2"}'}}]}});
 });
 await p.fill('#red .base','https://red.mixed.invalid/v1');
 await p.fill('#red .model','deepseek-v4.1-flash-1214');
 await p.selectOption('#red .effort','max');
 await p.fill('#red .model','kimi-k2.6');
 assert.equal(await p.inputValue('#red .effort'),'');
 assert.equal(await p.locator('#red .effort option[value=max]').count(),0);
 await p.fill('#red .model','alias');
 await p.click('#red .adapter summary');
 await p.selectOption('#red .family','glm');
 await p.selectOption('#red .effort','enabled');
 await p.fill('#red .key','demo-key-red');
 await p.fill('#black .base','https://black.mixed.invalid/v1/messages');
 await p.fill('#black .model','claude-sonnet-4-6');
 await p.selectOption('#black .effort','high');
 await p.fill('#black .key','demo-key-black');
 await p.fill('#limit','2');
 await mobile(375);await shot('mixedMobile');await mobile(1350);await shot('mixedSetup');
 await p.click('#prepare');
 assert.doesNotMatch(await p.innerText('#confirm'),/demo-key/);
 assert.match(await p.innerText('#confirm'),/output_config/);
 await p.click('#start');
 await p.waitForFunction(()=>document.querySelector('#pause').disabled);
 assert.equal(captured.length,2);
 const [[redURL,redBody,rh],[blackURL,blackBody,bh]]=captured;
 assert.equal(redURL,'https://red.mixed.invalid/v1/chat/completions');
 assert.equal(blackURL,'https://black.mixed.invalid/v1/messages');
 assert.deepEqual(redBody.thinking,{type:'enabled'});
 assert.equal(redBody.reasoning_effort,undefined);
 assert.equal(rh.authorization,'Bearer demo-key-red');assert.equal(rh['x-api-key'],undefined);
 assert.equal(bh['x-api-key'],'demo-key-black');assert.equal(bh.authorization,undefined);
 assert.equal(blackBody.output_config.effort,'high');assert.equal(blackBody.thinking.type,'adaptive');
 assert.equal(blackBody.messages.length,1);
 assert.doesNotMatch(JSON.stringify(blackBody),/红方接口片段|demo-key/);
 assert.equal(await moves.count(),2);
 assert.equal(await moves.last().locator('.trace-text').textContent(),'黑方接口片段');
 console.log('mixed protocols and presets ok');
 // Keep each reply open until the panel has visibly updated, before a move exists.
 await p.addInitScript(()=>{
   const original=window.fetch;
   window.fetch=async(url,options)=>{
     if(!String(url).includes('.example.invalid/'))return original(url,options);
     const body=JSON.parse(options.body),red=body.model==='demo-red';
     window.testBodies??=[];window.testBodies.push(body);
     const encoder=new TextEncoder();
     return new Response(new ReadableStream({start(controller){
       const send=text=>controller.enqueue(encoder.encode(text));
       const delta=obj=>'data: '+JSON.stringify({choices:[{delta:obj}]})+'\r\n\r\n';
       const first=encoder.encode(delta({reasoning_content:red?'红方测试片段\n':'黑方测试片段\n'}));
       const n=first.findIndex(byte=>byte>127)+1;
       controller.enqueue(first.slice(0,n));controller.enqueue(first.slice(n));
       window.finishMock=()=>{
         send(delta({reasoning_content:'文本'.repeat(1500)+'<img src=x>test-'}));
         send(delta({reasoning_content:(red?'red':'black')+' 末尾'}));
         send(delta({content:'{"action":"'}));send(delta({content:(red?'h2e2':'b7c7')+'"}'}));
         send('data: [DONE]\n\n');controller.close();
       };
     }}),{headers:{'Content-Type':'text/event-stream'}});
   };
 });
 await setup(true,2);
 await p.waitForFunction(()=>document.querySelector('#traceBody').textContent.includes('红方测试片段'));
 assert(await p.isVisible('#match #traceBody'));assert.equal(await moves.count(),0);
 assert.match(await p.textContent('#traceSide'),/红方实时推理 · 第 1 回合/);
 await shot('live');await p.evaluate(()=>window.finishMock());
 await p.waitForFunction(()=>document.querySelector('#traceBody').textContent.includes('黑方测试片段'));
 assert.equal(await moves.count(),1);await p.evaluate(()=>window.finishMock());
 await p.waitForFunction(()=>document.querySelector('#pause').disabled);
 assert.equal(await moves.count(),2);
 const bodies=await p.evaluate(()=>window.testBodies);
 assert(bodies.length===2&&bodies.every(body=>body.stream===true));
 assert.doesNotMatch(JSON.stringify(bodies),/测试片段|末尾/);
 assert.equal(await p.locator('#thinking img,#moves img').count(),0);
 const full=side=>side+'方测试片段\n'+'文本'.repeat(1500)+'<img src=x>[已隐藏] 末尾';
 assert.equal(await p.textContent('#traceBody'),full('黑'));
 assert.equal(await moves.first().locator('.trace-text').textContent(),full('红'));
 await mobile(375);await shot('streamMobile');await mobile(1280);
 await p.check('#includeTrace');
 const saveTrace=p.waitForEvent('download');await p.click('#save');
 const annotated=JSON.parse(fs.readFileSync(await (await saveTrace).path(),'utf8'));
 assert.deepEqual(annotated.notes.map(n=>n.trace),[full('红'),full('黑')]);
 await p.click('#review');await p.waitForSelector('#next');await p.click('#next');
 await p.click('#replayNote summary');
 assert.equal(await p.textContent('#replayNote .trace-text'),full('红'));
 await p.click('#next');assert.equal(await p.textContent('#replayNote .trace-text'),full('黑'));
 console.log('live stream, long traces and replay ok');
 assert.deepEqual(errors,[]);console.log('PASS');
 }finally{await b.close()}
})()
