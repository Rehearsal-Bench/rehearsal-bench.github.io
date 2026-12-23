const assert=require('node:assert/strict');
require('../tasks/xiangqi/environment/vendor/chess');
require('../tasks/xiangqi/environment/vendor/ai');
require('../tasks/xiangqi/environment/world');
const board=XQ.initial(0).board;
function perft(b,red,d){
 if(!d)return 1;
 return XQ.legal(b,red).reduce((n,m)=>n+perft(XQ.apply(b,m),!red,d-1),0);
}
assert.deepEqual([1,2,3].map(d=>perft(board,true,d)),[44,1920,79666]);
const pin=board.map(row=>row.map(()=>null));
pin[0][4]='k';pin[9][4]='K';pin[5][4]='R';
assert(!XQ.legal(pin).includes('e4d4'));
const orig=XQ.initial();
const a=XQ.analyze(orig.board);
assert.deepEqual(orig,XQ.initial());
for(const candidate of a.options){
 let b=orig.board;
 candidate.line.forEach((m,i)=>{
   assert(XQ.legal(b,i%2===0).includes(m));b=XQ.apply(b,m);
 });
}
let position=XQ.initial(0);
const retreat=['b0c2','b9c7','c2b0','c7b9'];
for(let i=0;i<8;i++){
  position=XQ.move(position,retreat[i%4],i%2===0);
  if(i<7)assert.equal(position.outcome,null);
}
assert.equal(position.reason,'三次重复局面');
const end=XQ.move({...XQ.initial(0),quiet:119},'b0c2',true);
assert.equal(end.reason,'连续120个半回合无吃子');
assert.equal(XQ.advance({...orig,round:21},'b0c2',a).state.outcome,null);
