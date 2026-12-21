const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const test=require('node:test');
const assert=require('node:assert/strict');
const base=join(__dirname,'../knowledge/game/scene-design');
const page=readFileSync(join(base,'小人在客厅里.html'),'utf8');
const engine=readFileSync(join(base,'living-geometry.js'),'utf8')+page.split('<script id="geometry">')[1].split('</script>')[0];
const set=readFileSync(join(base,'assets/living/set.js'),'utf8');
const {pose,projection,layerOrder,roomFrame,personFrame,joint,fadeOpacity}=Function(set+engine+
  ';return {pose,projection,layerOrder,roomFrame,personFrame,joint,fadeOpacity}')();
const room=roomFrame('baked',33,false).depth,clear=roomFrame('baked',33,true).depth;

test('沿路线走过前景柜、地毯和桌后，位置连续',()=>{
  let p=pose(0);
  for(let i=1;i<=1300;i++){
    const q=pose(i/100);
    assert.ok(Math.hypot(q.x-p.x,q.y-p.y)<.02);
    assert.ok(Math.abs(p.heading-q.heading)<.16);
    for(const angle of [12,33,65]){
      const [x,y]=projection(angle)([q.x,q.y,q.floor]);
      assert.ok(x>80 && x<1520 && y>315 && y<1250);
    }
    p=q;
  }
  assert.deepEqual(layerOrder(pose(5),false,false),['room','table','front','person']);
  assert.deepEqual(layerOrder(pose(11.85),true,false),['room','person','table']);
  assert.equal(layerOrder(pose(2.65),false,true).at(-1),'person');
});

test('比较同姿态下未被家具挡住的人物像素，排除半透明影子',()=>{
  function ratio(t,buffer){
    const p=pose(t);
    function count(top){
      const pixels=personFrame(p,1,'baked',33,buffer,top).rgba;
      let n=0;
      for(let i=3;i<pixels.length;i+=4)if(pixels[i]===255)n++;
      return n;
    }
    return count(false)/count(true);
  }
  const values=[ratio(2.65,room),ratio(2.65,clear),ratio(5,room),ratio(11.85,room),ratio(13,room)];
  console.log('柜后、收柜、毯边、桌后、坐下',values.map(n=>(100*n).toFixed(1)+'%'));
  assert.ok(values[0]<.4&&values[1]>.95);
  assert.ok(values[2]>.95&&values[3]<.92&&values[4]>.70);
  assert.equal(fadeOpacity(0),1);
  assert.ok(fadeOpacity(2.65)<.2);
  assert.equal(fadeOpacity(5),1);
});

test('不同身高的坐姿都按同一个坐垫高度定位',()=>{
  for(const size of [.7,1,1.25]){
    const p=pose(13);
    const seat=joint('torso',p,size)([0,0,.365]);
    assert.ok(Math.abs(seat[2]-.526)<1e-6);
    const knee=joint('shin1',p,size)([.112,0,.269]);
    assert.ok(knee[1]<1.075);
  }
});

test('同一视角下预渲染与实时模式共用相同深度，换视角后改变',()=>{
  const live=roomFrame('live',33,false);
  assert.deepEqual(live.depth,room);
  assert.notDeepEqual(roomFrame('live',60,false).depth,room);
});
