const assert=require('node:assert/strict');
const fs=require('node:fs');
const read=require('node:vm').runInNewContext(
 fs.readFileSync(require.resolve('../site/completion.js'),'utf8')+'\nreadCompletion',{TextDecoder});
const answer='{"action":"h2e2"}';
const packet=(delta,finish_reason=null)=>'data: '+JSON.stringify({choices:[{delta,finish_reason}]})+'\r\n\r\n';
async function check(raw,expected){
 let text='';
 const bytes=Buffer.from(raw);
 const stream=new ReadableStream({start(controller){
   for(const b of bytes)controller.enqueue(Uint8Array.of(b));
   controller.close();
 }});
 const result=await read(new Response(stream),piece=>text+=piece);
 assert.equal(result.content,answer);
 assert.equal(text,expected);
}
(async()=>{
 await check(': ping\r\n\r\n'+packet({reasoning_content:'第一行\n',reasoning:'第一行\n'})+
   packet({reasoning:'第二行'})+packet({content:answer})+'data: [DONE]','第一行\n第二行');
 await check(packet({content:'<thi'})+packet({content:'nk>片段</th'})+
   packet({content:'ink>'+answer},'stop'),'片段');
 for(const message of [
   {reasoning_content:'示例',content:answer},
   {reasoning_details:[{type:'reasoning.encrypted',data:'secret'},{type:'reasoning.text',text:'示例'}],content:answer},
   {content:[{type:'thinking',thinking:'示例'},{type:'text',text:answer}]},
   {content:'<think>示例</think>'+answer}
 ])await check(JSON.stringify({choices:[{message}]}),'示例');
 await check(JSON.stringify({choices:[{message:{content:answer}}]}),'');
 await assert.rejects(check(packet({content:answer}),''),/incomplete/);
 await assert.rejects(check('data: {"error":{"message":"bad"}}\n\n',''),/provider/);
 const blocks=[{type:'thinking',thinking:'示例'},{type:'redacted_thinking',data:'secret'},{type:'text',text:answer}];
 await check(JSON.stringify({type:'message',content:blocks,stop_reason:'end_turn'}),'示例');
 const events=[
   {type:'message_start'},
   {type:'content_block_start',content_block:{type:'thinking',thinking:''}},
   {type:'content_block_delta',delta:{type:'thinking_delta',thinking:'示例'}},
   {type:'content_block_delta',delta:{type:'signature_delta',signature:'secret'}},
   {type:'content_block_delta',delta:{type:'text_delta',text:answer}},
   {type:'message_delta',delta:{stop_reason:'end_turn'}},{type:'message_stop'}
 ];
 await check(events.map(e=>'event: '+e.type+'\ndata: '+JSON.stringify(e)+'\n\n').join(''),'示例');
 console.log('Anthropic JSON and Messages streams OK');
 console.log('PASS: SSE, JSON, split UTF-8, trace aliases, errors and interrupted streams');
})().catch(e=>{console.error(e);process.exitCode=1});
