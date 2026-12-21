import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SIZE,N,STEP,REST,RATE,stats,makePatterns,buildField,surfaceHeight,settle,maxChange} from '../knowledge/game/weather/accumulation/snowfield.mjs';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
const p=makePatterns(127);
test('中央区域每格 5 cm，换形和复位可复现',()=>{
  assert.equal(STEP,.05);
  assert.equal(N*STEP,SIZE);
  assert.equal(p.broad.length,N*N);
  assert.deepEqual(p,makePatterns(127));
  assert.notDeepEqual(p.drift,makePatterns(264).drift);
});

test('相同平均厚度下各阶段与深度边界均保持非负且总量一致',()=>{
  for(const depth of [.1,.2,.55,.9]){
    for(const mode of ['A','B','C','D']){
      const field=buildField(p,depth,mode,120);
      assert.ok(field.every(v=>Number.isFinite(v)&&v>=0));
      close(stats(field).mean,depth);
    }
  }
});

test('切换底面不改变雪厚，换雪形或雪量不改变地势',()=>{
  const ground=surfaceHeight(new Float64Array(N*N),true);
  const {low,high}=stats(ground);
  assert.ok(high-low>.2);
  for(const f of [buildField(p,.2,'D',50),buildField(makePatterns(264),.55,'C',50)]){
    const copy=f.slice();
    const surface=surfaceHeight(f,true);
    assert.deepEqual(surfaceHeight(f,false),copy);
    assert.deepEqual(f,copy);
    assert.ok(surface.every((h,i)=>Math.abs(h-copy[i]-ground[i])<1e-12));
  }
});

// Both endpoints must lie inside the sampled square. Exclude wraparound pairs.
function metreMedian(f,span=SIZE){
  const start=(N-span/STEP)/2,end=N-start,stride=1/STEP;
  const deltas=[];
  for(let j=start;j<end;j++)for(let i=start;i<end;i++){
    const k=j*N+i;
    if(i+stride<end)deltas.push(Math.abs(f[k]-f[k+stride]));
    if(j+stride<end)deltas.push(Math.abs(f[k]-f[k+stride*N]));
  }
  deltas.sort((a,b)=>a-b);
  const middle=deltas.length/2;
  return 50*(deltas[middle-1]+deltas[middle]); // cm
}

test('固定种子下分别复查减小平均雪深、调整雪形和加入地势的效果',()=>{
  const deep=buildField(p,.55,'C',50),shallow=buildField(p,.2,'C',50);
  const yard=buildField(p,.2,'D',50);
  assert.deepEqual(yard,settle(buildField(p,.2,'D',0),50));
  const cm=f=>metreMedian(f).toFixed(2);
  assert.deepEqual([deep,shallow,yard,surfaceHeight(yard,true)].map(cm),
    ['13.56','5.14','1.32','1.99']);
  assert.ok(metreMedian(yard,4)<metreMedian(shallow,4)/2);
  assert.ok(maxChange(yard,p.local,.2)>.01);
});

test('单格峰的四邻转移、边界回绕与同步更新可手算',()=>{
  const input=new Float64Array(25);input[0]=1;
  const f=settle(input,1,5);
  const out=RATE*(1-REST*STEP);
  close(f[0],1-4*out);
  for(const k of [1,4,5,20])close(f[k],out);
  assert.equal(f[2],0);
  close(stats(f).mean,.04);
  assert.equal(input[0],1);
});

test('等厚面与低于坡度阈值的微起伏不会被无条件抹平',()=>{
  const f=new Float64Array(49).fill(.42);
  assert.deepEqual(f,settle(f,45,7));
  f[6]+=REST*STEP*.99;
  assert.deepEqual(f,settle(f,45,7));
});

test('沉降 0 轮与 B 相同，多次重算不改变原始形状',()=>{
  const b=buildField(p,.55,'B',0);
  const c=buildField(p,.55,'C',50);
  assert.deepEqual(buildField(p,.55,'C',0),b);
  assert.deepEqual(settle(settle(b,25),25),c);
  assert.deepEqual(buildField(p,.55,'B',120),b);
  assert.ok(stats(c).high<=stats(b).high && stats(c).low>=stats(b).low);
  assert.ok(maxChange(c,p.drift,.55)>.09);
});

test('重分布确实削弱陡坡，且没有整体抬高或压低',()=>{
  const b=buildField(p,.55,'B',0),c=buildField(p,.55,'C',50);
  function excess(f){
    let total=0;
    for(let i=0;i<f.length;i++){
      const right=i%N===N-1?i+1-N:i+1;
      for(const j of [right,(i+N)%f.length])total+=Math.max(0,Math.abs(f[i]-f[j])-STEP*REST)**2;
    }
    return total;
  }
  assert.ok(excess(c)<excess(b));
  assert.ok(c.some((v,i)=>v>b[i])&&c.some((v,i)=>v<b[i]));
  close(stats(c).mean,stats(b).mean);
});
