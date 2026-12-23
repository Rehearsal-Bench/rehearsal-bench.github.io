// Executed in a fresh Harbor environment. Never load agent code.
const fs=require('node:fs');
const {ids,play}=require(process.cwd()+'/match.cjs');
const file=(process.env.RB_ARTIFACTS||'/logs/artifacts')+'/actions.json';
const output=process.env.RB_VERIFIER||'/logs/verifier';
fs.mkdirSync(output,{recursive:true});
const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
function replay(){
  if(fs.statSync(file).size>1048576)throw Error('oversize');
  const records=JSON.parse(fs.readFileSync(file,'utf8'));
  if(!Array.isArray(records)||records.length!==ids.length)throw Error('incomplete set');
  return ids.map((id,i)=>{
    const actions=records[i];
    if(!Array.isArray(actions))throw Error('bad trial');
    let n=0;
    const score=play(id,()=>actions[n++],Number(process.env.RB_BLACK_DEPTH||3));
    if(n!==actions.length)throw Error('trailing actions');
    return score;
  });
}
let result;
try{result=grade(replay())}
catch(e){console.error('Rejected submission:',e.message);result={valid:0,reward:0}}
fs.writeFileSync(output+'/reward.json',JSON.stringify(result)+'\n');
function grade(rows){
  const points=mean(rows.map(x=>x.points));
  return {reward:Number(points>=0.5),valid:1,mean_points:points,
    wins:rows.filter(x=>x.points===1).length,draws:rows.filter(x=>x.points===0.5).length,
    losses:rows.filter(x=>x.points===0).length,mean_rounds:mean(rows.map(x=>x.actions.length))};
}
