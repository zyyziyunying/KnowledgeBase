const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const {performance}=require('node:perf_hooks');
const {garden,restore}=require('./trace_world_restore.cjs');
const src=['scene-design/free-room.js','game-runtime/action-trace.js','production/room-check.js'];
const {RoomCheck:R,ActionTrace}=Function(src.map(f=>readFileSync(join(__dirname,'../knowledge/game',f),'utf8'))
  .join('\n')+'\nreturn {RoomCheck,ActionTrace}')();
const keys=Object.keys(R.plans).flatMap(p=>Object.keys(R.sets).map(s=>[p,s]));
const points=(room,h)=>ActionTrace.candidates(h,'sofa',room.affordances).filter(o=>o.distance!==null).length;
function complete(h){
  for(let step=0;step<=600;step++){
    if(h.phase==='use'&&h.person.sit===1)return step;
    if(h.phase==='blocked')return null;
    h.tick(1/60);
  }
  throw Error('600 步内未完成落座');
}
function probe(pack){
  const {room,obstacle}=pack;
  const base=new room.Home(),h=R.start(pack);
  const before=points(room,base), blocked=points(room,h);
  const error=h.move(h.history.at(-1),true);
  if(error)throw Error(error);
  const steps=complete(h);
  // Every displacement starts at the very same blocked state, in world axes.
  let legal=0,seated=0;
  const rows=[];
  for(let y=4;y>=-4;y--){
    let row='';
    for(let x=-4;x<=4;x++){
      if(!x&&!y){row+='@';continue}
      const trial=R.start(pack);
      const error=trial.move({...obstacle,x:obstacle.x+x*.25,y:obstacle.y+y*.25});
      if(error){row+='#';continue}
      legal++;
      if(complete(trial)!==null){seated++;row+='+'}else row+='.';
    }
    rows.push(row);
  }
  return {key:pack.key,before,blocked,steps,legal,seated,rows};
}
function saveBlocked(pack){
  const {person:{x,y,heading},layout,action}=R.start(pack);
  return {content:pack.key,state:{version:1,actor:{x,y,heading},layout,target:action,orb:null,garden:garden()}};
}
function reload(pack,raw,options={}){
  const {content,state}=JSON.parse(raw);
  if(content!==pack.key)throw Error('房间或套装不匹配');
  return restore(state,600,options,pack.room);
}
function benchmark(data){
  const pack=R.compile(data);
  function run(){
    const h=R.start(pack);
    h.move(h.history.at(-1),true);
    return complete(h);
  }
  for(let i=0;i<50;i++)run();
  const samples=[];
  for(let i=0;i<101;i++){
    const t=performance.now();
    for(let j=0;j<10;j++)run();
    samples.push((performance.now()-t)/10);
  }
  return samples.sort((a,b)=>a-b)[50].toFixed(3);
}
if(require.main===module){
  const bad=R.source('reading','cane');
  bad.spec.sofa.seat=R.sets.oak.spec.sofa.seat;
  try{R.compile(bad)}catch(e){console.log('旧坐点导入',e.message)}
  for(const pair of keys){
    const data=R.source(...pair), pack=R.compile(data);
    const {rows,...summary}=probe(pack);
    const r=reload(pack,JSON.stringify(saveBlocked(pack)));
    console.log(summary,'读档',r.start.phase,'花朵',r.state.garden.flowers,'每次耗时中位数（毫秒）',benchmark(data));
    console.log(rows.join('\n'));
  }
}
module.exports={R,keys,points,complete,probe,saveBlocked,reload};
