// Chat Completions and Anthropic Messages over SSE or plain JSON. Keep provider text separate from move JSON.
async function readCompletion(response,onText){
 let content='',finish='',done=false,leading=true,tagged=false,hasField=false;
 function text(value){
   if(typeof value==='string')return value;
   if(Array.isArray(value))return value.map(text).join('');
   if(!value||typeof value!=='object'||value.type==='reasoning.encrypted')return '';
   return text(value.text??value.thinking??value.summary);
 }
 function parts(message){
   // Some gateways duplicate the same text across aliases. Prefer one per delta.
   const exposed=text(message.reasoning_content)||text(message.reasoning)||text(message.reasoning_details)||text(message.thinking);
   if(exposed){hasField=true;onText(exposed)}
   if(Array.isArray(message.content)){
     for(const block of message.content){
       if(['thinking','reasoning','reasoning_text'].includes(block.type)){
         if(!exposed)onText(text(block));
       }else content+=text(block);
     }
   }else content+=text(message.content);
   // A few compatible servers prefix the returned answer with a visible <think> block.
   if(leading){
     const start=content.trimStart();
     if('<think>'.startsWith(start)&&start!=='<think>')return;
     leading=false;
     if(start.startsWith('<think>')){tagged=true;content=start.slice(7)}
   }
   if(tagged){
     const end=content.indexOf('</think>');
     if(end>=0){
       if(!hasField)onText(content.slice(0,end));
       content=content.slice(end+8);tagged=false;
     }else{
       let keep=0;
       for(let n=1;n<8;n++)if(content.endsWith('</think>'.slice(0,n)))keep=n;
       if(!hasField)onText(content.slice(0,content.length-keep));
       content=content.slice(content.length-keep);
     }
   }
 }
 function accept(packet){
   if(packet.error||packet.type==='error'||packet.base_resp?.status_code>0)throw new Error('provider');
   // Messages returns typed content blocks. Ignore signatures and redacted blocks.
   switch(packet.type){
     case 'message':
       parts({content:packet.content?.filter(b=>['thinking','text'].includes(b.type))});
       finish=packet.stop_reason;
       return;
     case 'content_block_start':{
       const block=packet.content_block;
       if(block?.type==='thinking'&&block.thinking)onText(block.thinking);
       if(block?.type==='text')parts({content:block.text});
       return;
     }
     case 'content_block_delta':
       if(packet.delta?.type==='thinking_delta')onText(packet.delta.thinking);
       if(packet.delta?.type==='text_delta')parts({content:packet.delta.text});
       return;
     case 'message_delta':finish=packet.delta?.stop_reason||finish;return;
     case 'message_stop':done=true;return;
   }
   const choice=packet.choices?.find(c=>(c.index??0)===0);
   if(!choice)return;
   parts(choice.delta??choice.message??{});
   if(choice.finish_reason)finish=choice.finish_reason;
 }
 if(!response.body){accept(await response.json());return {content,finish}}
 const reader=response.body.getReader(),decoder=new TextDecoder();
 let buf='',event=[],sse=false,json=false;
 function dispatch(){
   if(!event.length)return;
   const data=event.join('\n').trim();
   event=[];
   if(data==='[DONE]')done=true;
   else if(data)accept(JSON.parse(data));
 }
 function parse(eof){
   if(!sse&&!json){
     const first=buf.trimStart();
     if(!first)return;
     json=first.startsWith('{')||first.startsWith('[');
     sse=!json;
   }
   if(json){if(eof)accept(JSON.parse(buf));return}
   // Keep an unfinished line (including a split CRLF pair) across network reads.
   let pos=0;
   while(!done){
     const end=buf.indexOf('\n',pos);
     if(end<0)break;
     const line=buf.slice(pos,end).replace(/\r$/,'');
     pos=end+1;
     if(!line)dispatch();
     else if(line.startsWith('data:'))event.push(line.slice(5).replace(/^ /,''));
   }
   buf=buf.slice(pos);
 }
 try{
   while(!done){
     const chunk=await reader.read();
     buf+=decoder.decode(chunk.value,{stream:!chunk.done});
     if(chunk.done)buf+='\n\n';
     parse(chunk.done);
     if(chunk.done)break;
   }
   if(tagged||sse&&!done&&!finish)throw new Error('incomplete');
   return {content,finish};
 }finally{
   reader.cancel().catch(()=>{});
   reader.releaseLock();
 }
}
