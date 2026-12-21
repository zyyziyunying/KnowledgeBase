const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const html = readFileSync(join(__dirname,'../knowledge/game/weather/accumulation/积雪遮挡实验.html'),'utf8');
const measure = runInNewContext(html.match(/<script id="model">([\s\S]*?)<\/script>/)[1]+'\nmeasure');
const values=(...args)=>JSON.parse(JSON.stringify(measure(...args).depths));
test('搬动前后只有当前遮挡算法产生跳变',()=>{
  assert.deepEqual(values(6,0,false,true),[[6,6],[0,6],[0,6]]);
  assert.deepEqual(values(6,0,false,false),[[6,6],[6,0],[0,6]]);
});
test('停雪后保持旧址和新址的积雪，完全透雪时不再可区分',()=>{
  assert.deepEqual(values(10,0,true)[2],[0,6]);
  assert.deepEqual(values(10,0,false)[2],[4,6]);
  for(const t of [0,4.5,6,8,10])for(const pair of values(t,1,false))assert.deepEqual(pair,[t,t]);
});
test('独立分步积分，时间步跨过搬动时刻也要拆开',()=>{
  for(const step of [7,73,150,601])for(const r of [0,.25,.65,1])for(const stop of [false,true]){
    let t=0,left=0,right=0;
    while(t<600){
      const end=Math.min(600,t+step,t<360?360:600);
      const snow=stop && t>=360?0:(end-t)/60;
      left+=snow*(t<360?r:1);
      right+=snow*(t<360?1:r);
      const [a,b]=measure(end/60,r,stop).depths[2];
      assert.ok(Math.abs(a-left)<1e-10 && Math.abs(b-right)<1e-10);
      t=end;
    }
  }
});
