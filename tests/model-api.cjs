const assert=require('node:assert/strict');
const fs=require('node:fs');
const api=require('node:vm').runInThisContext(fs.readFileSync(require.resolve('../site/model-api.js'),'utf8')+'\nModelAPI');
const url='https://gateway.example.invalid/v1';
const options=(m,e,base=url)=>api.parameters(api.preset(m,base),e,16384,8192);
const enabled={type:'enabled'};
assert.deepEqual(options('deepseek-v4.1-flash-1214','max'),{reasoning_effort:'max',thinking:enabled});
assert.deepEqual(options('gpt-6.3-astra','high'),{reasoning_effort:'high'});
assert.deepEqual(options('z-ai/glm-5.1','disabled'),{thinking:{type:'disabled'}});
assert.throws(()=>options('glm-5.3-flash','disabled'));
assert.deepEqual(options('glm-5.3-flash','max'),{reasoning_effort:'max',thinking:enabled});
assert.deepEqual(options('moonshotai/kimi-k2.6','enabled'),{thinking:enabled});
assert.throws(()=>options('kimi-k2.7-code','disabled'));
assert.deepEqual(options('kimi-k3.1-pro','max'),{reasoning_effort:'max'});
assert.deepEqual(options('MiniMax-M2.5','split'),{reasoning_split:true});
assert.deepEqual(options('MiniMax-M4','max'),{reasoning_effort:'max'});
assert.deepEqual(options('vendor/whatever','on'),{enable_thinking:true});
assert.equal(api.preset('test',url,'glm').family,'glm');
assert.equal(api.preset('claude-sonnet-4-6',url).protocol,'chat');
assert.throws(()=>options('claude-opus-4-7','budget'));
assert.throws(()=>options('claude-sonnet-4-5','adaptive'));
assert.deepEqual(options('claude-sonnet-4-5','budget','https://api.anthropic.com/v1/chat/completions').thinking,{type:'enabled',budget_tokens:8192});
const native='https://api.anthropic.com',id='claude-sonnet-4-6';
assert.deepEqual(options(id,'high',native),{max_tokens:16384,thinking:{type:'adaptive'},output_config:{effort:'high'}});
assert.throws(()=>options(id,'xhigh',native));
assert.throws(()=>options('claude-opus-4-7','budget',native));
assert.deepEqual(options('claude-sonnet-4-5','budget',native),{max_tokens:16384,thinking:{type:'enabled',budget_tokens:8192}});
assert.throws(()=>api.parameters(api.preset('claude-sonnet-4-5',native),'budget',1024,1024));
for(const [base,proto,result] of [
 [native,'messages',native+'/v1/messages'],[url+'/messages','messages',url+'/messages'],
 [url+'/','chat',url+'/chat/completions'],[url+'/chat/completions','chat',url+'/chat/completions'],
 ['https://open.bigmodel.cn','chat','https://open.bigmodel.cn/api/paas/v4/chat/completions'],
 [url+'/anthropic','messages',url+'/anthropic/v1/messages']
]){
 const profile=api.preset(id,base);
 assert.equal(profile.protocol,proto);
 assert.equal(api.endpoint(base,proto),result);
 const {headers,body}=api.request({model:id,protocol:proto,url:result,key:'demo',stream:true,params:api.parameters(profile,'',16384,8192)},'sys','move');
 assert.equal(body.stream,true);assert.equal(body.thinking,undefined);
 assert(!JSON.stringify(body).includes('demo'));
 if(proto==='messages'){
   assert.equal(headers['x-api-key'],'demo');assert.equal(headers.Authorization,undefined);
   assert.equal(body.system,'sys');assert.equal(body.messages.length,1);
 }else{
   assert.equal(headers.Authorization,'Bearer demo');assert.equal(headers['x-api-key'],undefined);
   assert.equal(body.messages[0].content,'sys');assert.equal(body.max_tokens,undefined);
 }
}
for(const base of ['http://example.invalid',url+'/responses',url+'/messages',url+'?secret=1'])assert.throws(()=>api.endpoint(base,'chat'));
assert.throws(()=>api.endpoint(url+'/chat/completions','messages'));
console.log('PASS: model presets, protocol routing, budget limits, isolated credentials');
