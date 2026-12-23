importScripts('../tasks/xiangqi/environment/vendor/chess.js','../tasks/xiangqi/environment/vendor/ai.js','../tasks/xiangqi/environment/world.js');
onmessage=({data})=>{
 const {line,nodes}=XQ.analyze(data,5,true);
 postMessage({line,nodes});
};
