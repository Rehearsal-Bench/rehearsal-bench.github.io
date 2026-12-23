// Depth four from Red, capture ordering, one shared alpha-beta window.
module.exports = ({observation}) => {
  const position = observation.board.map(s=>[...s].map(p=>p==='.'?null:p));
  function search(b,red,d,alpha,beta){
    if (!d) return {value:XQ.evaluate(b)};
    const moves=XQ.legal(b,red);
    if(!moves.length) return {value:(red?-1:1)*(50000+d)};
    let value=red?-Infinity:Infinity,best;
    for(const action of moves){
      const v=search(XQ.apply(b,action),!red,d-1,alpha,beta).value;
      if(red?v>value:v<value){value=v;best=action}
      if(red)alpha=Math.max(alpha,value);else beta=Math.min(beta,value);
      if(alpha>=beta)break;
    }
    return {value,best};
  }
  return search(position,true,4,-Infinity,Infinity).best;
};
