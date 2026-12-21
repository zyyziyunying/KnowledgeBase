const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext} = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');

const page = readFileSync(join(__dirname,'../knowledge/game/scene-design/书房摆放实验.html'),'utf8');
const scripts = [...page.matchAll(/<script id="\w+">([\s\S]+?)<\/script>/g)];
const {initial,attempt,plant,footprint,decode,drawRoom} = runInNewContext(
  scripts.map(m=>m[1]).join('\n')+'\n({initial,attempt,plant,footprint,decode,drawRoom})');
const move = (s,a) => {
  const result = attempt(s,a);
  assert.equal(result.error,'');
  return result.state;
};

test('固定占地格角，旋转四次还原，桌面两处落点始终在桌内',()=>{
  for (const station of ['window','center']) for (const slot of ['A','B']){
    const start = move(move(initial,station),slot);
    let s=start;
    const positions = new Set();
    for(let i=0;i<4;i++){
      const [x,y,z]=plant(s),[w,d]=footprint(s);
      assert.equal(w*d,6);
      assert.equal(z,72);
      assert.ok(x>s.x && x<s.x+w && y>s.y && y<s.y+d);
      positions.add([x,y].join());
      s=move(s,'turn');
    }
    assert.equal(positions.size,4);
    assert.deepEqual(s,start);
  }
  assert.deepEqual([...plant(move(initial,'turn'))],[2.52,2.55,72]);
});

test('高层可放，换到书柜后不跟桌子转，读档重建同一位置',()=>{
  const s=move(initial,'high');
  const saved=JSON.stringify(move(move(s,'window'),'turn'));
  assert.deepEqual(plant(decode(saved)),plant(s));
  assert.equal(plant(s)[2],55);
  assert.deepEqual(decode(JSON.stringify(initial)),initial);
});

test('挡门、侵占柜位和净高不够均保留原位，拒绝损坏的存档',()=>{
  for(const [action,reason] of [['door',/门/],['shelf',/柜/],['low',/净高/]]){
    const result=attempt(initial,action);
    assert.equal(result.state,initial);
    assert.match(result.error,reason);
    assert.throws(()=>decode(JSON.stringify(result.rejected)));
  }
  for(const item of [{slot:'missing'},{x:-1},{x:5},{y:1.3},{q:4},{q:null}]){
    assert.throws(()=>decode(JSON.stringify({...initial,...item})));
  }
});

test('空房不含柜体，白模与成品都把花盆画在背板之后、前框之前',()=>{
  const s=move(initial,'high');
  assert.doesNotMatch(drawRoom(s,'empty',true),/case-back/);
  for(const mode of ['block','finish']){
    const svg=drawRoom(s,mode,true);
    assert.match(svg,/case-back.*case-item"><(ellipse|polygon).*case-front/);
    assert.doesNotMatch(svg,/NaN|undefined/);
  }
});
