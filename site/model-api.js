'use strict';
// Model ID picks a parameter preset. Only the URL or an explicit protocol choice
// determines the destination and authentication scheme.
const ModelAPI=(()=>{
 const families={auto:'自动识别',generic:'通用兼容',gpt:'GPT / o 系列',deepseek:'DeepSeek',glm:'GLM',kimi:'Kimi',minimax:'MiniMax',claude:'Claude'};
 const protocols={auto:'按地址识别',chat:'Chat Completions',messages:'Anthropic Messages'};
 const labels={'':'接口默认',none:'None',minimal:'Minimal',low:'Low',medium:'Medium',high:'High',xhigh:'XHigh',max:'Max',
   enabled:'开启思考',disabled:'关闭思考',adaptive:'自适应',budget:'指定预算',split:'分离推理文本',on:'enable_thinking 开',off:'enable_thinking 关'};
 const levels=['low','medium','high','xhigh','max'];
 const toggle=['enabled','disabled'];
 function detect(id){
   const model=id.toLowerCase();
   for(const [family,pattern] of [
     ['deepseek',/deep[-_]?seek/],['minimax',/mini[-_]?max/],['glm',/glm/],
     ['kimi',/kimi|moonshot/],['claude',/claude/],['gpt',/gpt|o[134](?:\b|_)/]
   ])if(pattern.test(model))return family;
   return 'generic';
 }
 function infer(url){
   const path=url.pathname.replace(/\/+$/,'');
   if(path.endsWith('/chat/completions'))return 'chat';
   if(/\/(?:messages|anthropic(?:\/v1)?)$/.test(path)||url.hostname==='api.anthropic.com')return 'messages';
   return 'chat';
 }
 function preset(model,base,family='auto',protocol='auto'){
   let url;
   try{url=new URL(base)}catch{}
   if(protocol==='auto')protocol=url?infer(url):'chat';
   if(family==='auto')family=detect(model);
   const id=model.toLowerCase().replaceAll('_','-');
   const native=protocol==='messages';
   const oldClaude=/claude-(?:3|(?:sonnet|opus|haiku)-4(?:[.-][015])?(?:$|-\d{8}$))/.test(id);
   const v46=/claude-(?:sonnet|opus)-4[.-]6/.test(id);
   const recentClaude=/claude-(?:(?:sonnet|opus|haiku)-4[.-][789]|(?:sonnet|opus|haiku)-5|mythos|fable)/.test(id);
   let options;
   if(native){
     if(oldClaude)options=['budget','disabled'];
     else if(v46)options=['adaptive','low','medium','high','max'];
     else if(recentClaude)options=['adaptive',...levels];
     else if(family==='minimax'&&/minimax-m(?:4|3[.-]1)/.test(id))options=['adaptive',...levels];
     else if(family==='minimax'&&/minimax-m3/.test(id))options=['adaptive','disabled'];
     else options=['adaptive',...levels,'budget','disabled'];
   }else switch(family){
     case 'gpt':options=['none','minimal',...levels];break;
     case 'deepseek':options=[...toggle,'low','high','max'];break;
     case 'glm':options=/glm-5[.-]3/.test(id)?['enabled','max']:toggle;break;
     case 'kimi':
       if(/kimi-k3/.test(id))options=['low','high','max'];
       else if(/kimi-k2(?:[.-]7|-thinking)/.test(id))options=['enabled'];
       else options=toggle;
       break;
     case 'minimax':
       if(/minimax-m(?:4|3[.-]1)/.test(id))options=levels;
       else if(/minimax-m3/.test(id))options=['adaptive','disabled'];
       else options=['split'];
       break;
     case 'claude':
       if(url?.hostname==='api.anthropic.com')options=recentClaude?[]:['budget'];
       else if(oldClaude)options=['budget','disabled'];
       else if(recentClaude||v46)options=['adaptive'];
       else options=['adaptive','budget','disabled'];
       break;
     default:options=[...levels,'none','minimal',...toggle,'on','off','split'];
   }
   return {protocol,family,options:['',...options]};
 }
 function endpoint(base,protocol){
   let url;
   try{url=new URL(base)}catch{throw Error('请填写有效的 Base URL。')}
   const local=['localhost','127.0.0.1'].includes(url.hostname);
   if((url.protocol!=='https:'&&!(local&&url.protocol==='http:'))||url.username||url.password||url.search||url.hash)
     throw Error('仅支持不含账号、查询参数和片段的 HTTPS 地址。本机测试可使用 HTTP。');
   let path=url.pathname.replace(/\/+$/,'');
   const native=protocol==='messages';
   if(/\/responses$/.test(path))throw Error('请填写 Chat Completions 或 Messages 地址，暂不支持 Responses。');
   if(path.endsWith(native?'/chat/completions':'/messages'))throw Error('接口协议与完整地址不匹配，请检查「接口适配」。');
   if(native){
     if(!path.endsWith('/messages'))path+=path.endsWith('/v1')?'/messages':'/v1/messages';
   }else if(!path.endsWith('/chat/completions')){
     if(!path)path=['api.z.ai','open.bigmodel.cn'].includes(url.hostname)?'/api/paas/v4':'/v1';
     path+='/chat/completions';
   }
   url.pathname=path;
   return url.href;
 }
 function parameters(profile,effort,limit,budget){
   if(!profile.options.includes(effort))throw Error('请选择适用于当前模型的推理设置。');
   const native=profile.protocol==='messages',params={};
   if(native||effort==='budget'){
     if(!Number.isSafeInteger(limit)||limit<=0)throw Error('请填写有效的每着输出上限。');
     params.max_tokens=limit;
   }
   if(!effort)return params;
   if(effort==='budget'){
     if(!Number.isSafeInteger(budget)||budget<1024||budget>=limit)
       throw Error('思考预算至少为 1024 tokens，并且要小于每着输出上限。');
     params.thinking={type:'enabled',budget_tokens:budget};
   }else if(['enabled','disabled','adaptive'].includes(effort))params.thinking={type:effort};
   else if(effort==='split')params.reasoning_split=true;
   else if(['on','off'].includes(effort))params.enable_thinking=effort==='on';
   else if(native){
     params.thinking={type:'adaptive'};
     params.output_config={effort};
   }else{
     params.reasoning_effort=effort;
     if(['deepseek','glm'].includes(profile.family))params.thinking={type:'enabled'};
   }
   return params;
 }
 function request(config,system,prompt){
   const {model,protocol,url,key,stream,params}=config;
   const headers={'Content-Type':'application/json'};
   const body={model,messages:[{role:'user',content:prompt}],...params};
   if(stream)body.stream=true;
   if(protocol==='messages'){
     headers['x-api-key']=key;
     headers['anthropic-version']='2023-06-01';
     if(new URL(url).hostname==='api.anthropic.com')headers['anthropic-dangerous-direct-browser-access']='true';
     body.system=system;
   }else{
     headers.Authorization='Bearer '+key;
     body.messages.unshift({role:'system',content:system});
   }
   return {headers,body};
 }
 return {families,protocols,labels,preset,parameters,endpoint,request};
})();
