require('./vendor/chess.js');
require('./vendor/ai.js');
require('./world.js');
const ids=[0,1,2];
function play(opening,choose,blackDepth=3){
  if(![3,5].includes(blackDepth))throw Error('invalid depth');
  let state=XQ.initial(opening);
  const history=[],actions=[];
  while(!state.outcome){
    const view={observation:XQ.observe(state),legal_actions:XQ.legal(state.board),history:history.slice(-6)};
    const action=choose(structuredClone(view));
    if(!view.legal_actions.includes(action))throw Error('invalid action');
    const after=XQ.move(state,action,true);
    const reply=after.outcome?null:XQ.analyze(after.board,blackDepth,true).line[0];
    history.push({action,reply});
    actions.push(action);
    const next=reply?XQ.move(after,reply,false):after;
    state={...next,round:state.round+1};
  }
  return {actions,points:({'红胜':1,'和棋':0.5,'黑胜':0})[state.outcome],reason:state.reason};
}
module.exports={ids,play};
