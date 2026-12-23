// Enumerate all replies to each candidate at Red's last turn. This checks
// whether a loss was immediate, not whether Red could eventually draw.
const assert = require('node:assert/strict');
require('../tasks/xiangqi/environment/match.cjs');

function defenses(game) {
  assert.equal(game.blackDepth,5);
  let s = XQ.initial(game.opening);
  for(const h of game.history.slice(0,-1)) s = XQ.move(XQ.move(s,h.action,true),h.reply,false);
  const choices = XQ.legal(s.board,true);
  const safe = choices.filter(action=>{
    const after = XQ.move(s,action,true);
    if(after.outcome) return after.outcome!=='黑胜';
    return !XQ.legal(after.board,false).some(reply=>XQ.move(after,reply,false).outcome==='黑胜');
  });
  const last = game.history.at(-1);
  const red = XQ.move(s,last.action,true);
  const end = last.reply ? XQ.move(red,last.reply,false) : red;
  assert.equal(end.outcome,game.score.outcome);
  assert.equal(end.reason,game.score.reason);
  assert.equal(safe.includes(last.action),end.outcome!=='黑胜');
  return {choices,safe};
}

const groups = {
  'astra': [[32,7,'e0f0'],[15,4,'e1f2'],[26,5,'b5b1']],
  'astra-high': [null,null,[9,1,'f0e1']]
};
for (const [group,examples] of Object.entries(groups)){
  examples.forEach((expected,i)=>{
    if(!expected)return;
    const game = require('../results/xiangqi-'+group+'-depth5/gpt-6.3-astra--xiangqi-'+(i+1)+'.json');
    const {choices,safe}=defenses(game);
    const [total,count,example]=expected;
    assert.equal(choices.length,total);
    assert.equal(safe.length,count);
    if(example)assert.ok(safe.includes(example));
    console.log(group,i,'avoids immediate loss',safe.length,'/',choices.length);
  });
}
