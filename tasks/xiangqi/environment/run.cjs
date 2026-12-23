const fs=require('node:fs');
const {ids,play}=require('./match.cjs');
const policy=require('./policy.cjs');
const trials=ids.map(id=>play(id,policy));
for(const {actions,...summary} of trials) console.log(actions.length,summary);
const output=process.env.RB_ARTIFACTS || '/logs/artifacts';
fs.mkdirSync(output,{recursive:true});
fs.writeFileSync(output+'/actions.json',JSON.stringify(trials.map(row=>row.actions)));
