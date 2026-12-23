// The local harness records decisions, while the verifier recomputes every reply.
(() => {
function session(task,seed=20261216,opening=1,blackDepth=3){
  if(task!=='xiangqi'||![3,5].includes(blackDepth)||![0,1,2].includes(opening))throw Error('Invalid configuration');
  let state=XQ.initial(opening);
  const history=[];
  const done=()=>Boolean(state.outcome);
  function view(){
    if(done())throw Error('Task complete');
    return {observation:XQ.observe(state),legal_actions:XQ.legal(state.board),
      history:history.slice(-6).map(({action,reply})=>({action,reply}))};
  }
  function step(action,player){
    if(done())throw Error('Task complete');
    const choices=XQ.legal(state.board),tree=XQ.analyze(state.board);
    if(player==='planner')action=tree.options[0].action;
    if(player==='basic')action=choices[0];
    if(!choices.includes(action))throw Error('Illegal action');
    const next=XQ.advance(state,action,tree,blackDepth);
    state=next.state;
    history.push(next.receipt);
    return next.receipt;
  }
  function score(){
    if(!done())return null;
    return {outcome:state.outcome,reason:state.reason,points:({'红胜':1,'和棋':0.5,'黑胜':0})[state.outcome],
      rounds:history.length,meanLoss:history.reduce((v,r)=>v+r.loss,0)/history.length};
  }
  return {done,view,step,score};
}
globalThis.session=session;
})();
