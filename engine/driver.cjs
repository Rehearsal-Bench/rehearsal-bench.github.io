const readline=require('node:readline');
require('../tasks/xiangqi/environment/vendor/chess.js');
require('../tasks/xiangqi/environment/vendor/ai.js');
require('../tasks/xiangqi/environment/world.js');
require('./session.js');
let game;
readline.createInterface({input:process.stdin}).on('line',line=>{
  try{
    const msg=JSON.parse(line);
    if(msg.task)game=session(msg.task,msg.seed,msg.opening,msg.blackDepth);
    const receipt=msg.task?null:game.step(msg.action,msg.player);
    console.log(JSON.stringify({receipt,view:game.done()?null:game.view(),score:game.score()}));
  }catch(e){ console.log(JSON.stringify({error:e.message})); }
});
