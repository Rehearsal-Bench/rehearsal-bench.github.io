(() => {
const glyph={K:'帅',A:'仕',B:'相',N:'马',R:'车',C:'炮',P:'兵',k:'将',a:'士',b:'象',n:'馬',r:'車',c:'砲',p:'卒'};
const values=new ChessAI(new ChineseChess());
const coord=(x,y)=>'abcdefghi'[x]+(9-y);
const square=(s)=>[s.charCodeAt(0)-97,9-Number(s[1])];
function decode(m){return [...square(m),...square(m.slice(2))]}
function label(b,m){
  const [x,y,u,v]=decode(m), p=b[y][x], red=p===p.toUpperCase();
  const file=i=>red?'九八七六五四三二一'[i]:String(i+1);
  const verb=y===v?'平':(y>v)===red?'进':'退';
  const n=Math.abs(y-v);
  const dst=x===u?(red?'〇一二三四五六七八九'[n]:n):file(u);
  return glyph[p]+file(x)+verb+dst;
}
function gameOf(board,red=true){
  const game=Object.create(ChineseChess.prototype);
  game.board=board;
  game.currentPlayer=red?'red':'black';
  return game;
}
function attacked(b,red){
  const g=gameOf(b);
  const k=red?'K':'k';
  for(let y=0;y<10;y++)for(let x=0;x<9;x++){
    const p=b[y][x];
    if(p && g.isRed(p)!==red && g.getLegalMoves(x,y).some(t=>b[t.y][t.x]===k))return true;
  }
  return false;
}
function apply(board,m){
  const [x,y,u,v]=decode(m);
  const b=board.map(row=>row.slice());
  b[v][u]=b[y][x]; b[y][x]=null;
  return b;
}
function legal(b,red=true,onlyOne=false){
  const g=gameOf(b,red),moves=[];
  for(let y=0;y<10;y++)for(let x=0;x<9;x++){
    if(!g.isCurrentPlayerPiece(b[y][x]))continue;
    for(const {x:u,y:v} of g.getLegalMoves(x,y)){
      if(b[v][u]?.toLowerCase()==='k')continue;
      const m=coord(x,y)+coord(u,v);
      if(!attacked(apply(b,m),red)){
        if(onlyOne)return [m];
        if(b[v][u])moves.unshift(m);else moves.push(m);
      }
    }
  }
  return moves;
}
function evaluate(b){
  values.chess=gameOf(b);
  return values.evaluateMaterial();
}
// Each root move gets a full minimax window so rankings are comparable.
function analyze(b,depth=3,black=false){
  let nodes=0;
  function search(board,red,d,alpha,beta){
    nodes++;
    if(d===0){
      // At a leaf, stop at the first legal move unless the position is terminal.
      if(legal(board,red,true).length)return {score:evaluate(board),line:[]};
      return {score:red?-50000:50000,line:[]};
    }
    const options=legal(board,red);
    if(!options.length)return {score:(red?-1:1)*(50000+d),line:[]};
    let best={score:red?-Infinity:Infinity,line:[]};
    for(const m of options){
      const child=search(apply(board,m),!red,d-1,alpha,beta);
      if(red?child.score>best.score:child.score<best.score){
        best={score:child.score,line:[m,...child.line]};
      }
      if(red)alpha=Math.max(alpha,best.score);else beta=Math.min(beta,best.score);
      if(alpha>=beta)break;
    }
    return best;
  }
  if(black){
    const best=search(b,false,depth,-Infinity,Infinity);
    return {...best,nodes,depth};
  }
  const options=legal(b).map(action=>{
    const child=search(apply(b,action),false,depth-1,-Infinity,Infinity);
    return {action,score:child.score,line:[action,...child.line]};
  }).sort((x,y)=>y.score-x.score);
  return {nodes,options,depth};
}
const openings=[
 [],
 ['h2e2','h9g7','h0g2','b9c7','i0h0','i9h9','c3c4','g6g5'],
 ['c3c4','b7c7','h2e2','c9e7','h0g2','h9g7','i0h0','i9h9']
];
const key=(board,red)=> (red?'R':'B')+board.flat().map(p=>p||'.').join('');
function initial(opening=0){
  let board=new ChineseChess().board;
  const seen={[key(board,true)]:1};
  let quiet=0;
  openings[opening].forEach((m,i)=>{
    if(!legal(board,i%2===0).includes(m))throw Error('开局错误 '+m);
    const [, ,u,v]=decode(m);
    quiet=board[v][u]?0:quiet+1;
    board=apply(board,m);
    const k=key(board,i%2!==0);
    seen[k]=(seen[k]||0)+1;
  });
  return {board,round:1,outcome:null,seen,quiet};
}
function observe(s){
  return {board:s.board.map(row=>row.map(p=>p||'.').join('')),round:s.round,
    side:'red',quietPlies:s.quiet,occurrences:s.seen[key(s.board,true)]};
}
// Adjudicate after each ply, including a draw triggered before Black can reply.
function move(s,m,red){
  const [,,u,v]=decode(m);
  const board=apply(s.board,m);
  const k=key(board,!red),seen={...s.seen,[k]:(s.seen[k]||0)+1};
  const quiet=s.board[v][u]?0:s.quiet+1;
  let outcome=null,reason=null;
  if(!legal(board,!red,true).length){
    outcome=red?'红胜':'黑胜';
    reason=attacked(board,!red)?'将死':'困毙';
  }else if(seen[k]>=3){
    outcome='和棋';reason='三次重复局面';
  }else if(quiet>=120){
    outcome='和棋';reason='连续120个半回合无吃子';
  }
  return {...s,board,seen,quiet,outcome,reason};
}
function advance(s,a,analysis=analyze(s.board),blackDepth=3){
  if(![3,5].includes(blackDepth))throw Error('Invalid black search depth');
  if(s.outcome)throw Error('已终局');
  const choice=analysis.options.find(o=>o.action===a);
  if(!choice || !legal(s.board).includes(a))throw Error('非法着法');
  const after=move(s,a,true);
  // The opponent searches independently, without access to Red's ranking.
  const opponent=after.outcome?null:analyze(after.board,blackDepth,true);
  const reply=opponent?opponent.line[0]:null;
  const next=reply?move(after,reply,false):after;
  return {state:{...next,round:s.round+1},receipt:{round:s.round,action:a,
    ...(blackDepth===5?{blackDepth,blackNodes:opponent?.nodes??0}:{}),
    reply,score:choice.score,loss:analysis.options[0].score-choice.score,
    line:choice.line,position:evaluate(next.board),outcome:next.outcome,reason:next.reason}};
}
globalThis.XQ={initial,legal,observe,analyze,apply,advance,coord,square,decode,label,glyph,attacked,evaluate,key,move};
})();
