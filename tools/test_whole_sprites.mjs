import test from 'node:test';
import assert from 'node:assert/strict';
import {trace,roots,review,presses,update,light,material,squash,pathY,hz,animals,drawing,elevation}
  from '../knowledge/game/scene-design/hybrid/paws.mjs';
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
function measure(kind,mode){
  const rows=trace(kind,mode),ref=trace(kind);
  const m={kind,mode,hold:0,drift:0,across:0,unknown:0,wrong:0,miss:0,blocked:0,
    falseStarts:0,missedStarts:0,truthStarts:0,rootJump:0,lockJump:0,extra:0,lost:0};
  const start=[];
  let previous=0;
  for(const r of rows){
    const b=rows[r.i-1],q=ref[r.i];
    if(r.action==='blocked'&&b.action==='blocked'&&r.frame!==b.frame)m.blocked++;
    if(r.action!=='walk'){previous=0;continue;}
    const same=b?.action==='walk'&&b.angle===r.angle;
    let sum=0,count=0;
    for(const [j,p] of r.paws.entries()){
      const old=b?.paws[j];
      const truth=review[q.frame-1][j]==='S', predicted=p.label==='S';
      if(predicted&&!truth)m.wrong++;
      if(!predicted&&truth)m.miss++;
      if(same){
        const touchdown=truth&&review[ref[r.i-1].frame-1][j]!=='S';
        const asserted=predicted&&old.label!=='S';
        if(touchdown)m.truthStarts++;
        if(p.touchdown&&!touchdown)m.extra++;
        if(!p.touchdown&&touchdown)m.lost++;
        if(asserted&&!touchdown)m.falseStarts++;
        if(!asserted&&touchdown)m.missedStarts++;
        if(b.frame!==r.frame&&[old.label,p.label].some(a=>a==='x'||a==='?'))m.unknown++;
      }
      if(!predicted)continue;
      if(!same||b.frame!==r.frame||!old.anchor)start[j]=p.candidate;
      m.hold=Math.max(m.hold,dist(start[j],p.candidate));
      m.drift=Math.max(m.drift,dist(p.anchor,p.candidate));
      if(same&&old.anchor&&r.frame!==b.frame)m.across=Math.max(m.across,dist(old.candidate,p.candidate));
      if(same&&old.anchor)m.lockJump=Math.max(m.lockJump,dist(old.anchor,p.anchor));
      sum+=p.anchor.x-p.candidate.x;count++;
    }
    const correction=count?sum/count:0;
    if(same&&r.angle===0)m.rootJump=Math.max(m.rootJump,Math.abs(correction-previous));
    previous=correction;
  }
  return m;
}
test('hold, drift and event errors use separate denominators',()=>{
  const metrics=[];
  for(const kind of Object.keys(animals)){
    const [a,b,c]=['timer','distance','marked'].map(mode=>measure(kind,mode));
    metrics.push(a,b,c);
    assert.equal(b.blocked,0);assert.ok(a.blocked>0);
    assert.ok(c.hold>0&&c.drift<a.drift);
    assert.equal(c.lockJump,0);assert.equal(c.wrong,0);
    assert.deepEqual([c.truthStarts,c.falseStarts,c.missedStarts,c.extra,c.lost],
      kind==='dog'?[47,11,8,0,20]:[56,6,2,0,4]);
    assert.deepEqual([a.drift,c.drift,c.hold,c.rootJump].map(n=>+n.toFixed(2)),
      kind==='dog'?[14.16,5.95,5.87,5.31]:[15,4.8,4.8,4.36]);
    assert.deepEqual({...b,mode:c.mode},c);
  }
  console.table(metrics);
});
test('same world path, different drawings, turns and pan do not create footprints',()=>{
  const d=trace(),c=trace('cat');
  for(const r of d){
    assert.equal(dist(r,c[r.i]),0);
    if(r.action==='turn'||r.action==='lie')assert.equal(presses(r,'feet').length,0);
    if(r.i>=375&&r.i<405)assert.deepEqual(presses(r,'feet'),presses(d[375],'feet'));
    for(const p of r.paws)if(p.label!=='S')assert.equal(p.anchor,null);
    for(const p of presses(r,'feet'))assert.equal(material(p.x,p.z),'grass');
  }
  assert.deepEqual(d[90].paws.map(p=>p.surface),['stone','stone','grass','grass']);
  assert.equal(presses(d[90],'feet').length,2);
  assert.equal(d[53].paws[1].anchor,d[60].paws[1].anchor);
  assert.equal(d[53].paws[1].touchdown,true);
  assert.equal(d[60].paws[2].touchdown,false);
  assert.equal(d[68].paws[1].anchor,null);
  assert.notEqual(c[53].frame,d[53].frame);
  for(const kind of ['dog','cat'])for(const a of [0,45,90,135,180])for(let k=1;k<=6;k++)
    drawing(kind,a,k).forEach((p,j)=>{
      if(p.label==='S'||p.label==='-')assert.equal(p.label,review[k-1][j]);
      assert.equal(p.lift===0,review[k-1][j]==='S');
    });
});
test('fixed roots, body overreach, pressure decay, return and second visitor',()=>{
  const all=roots(),backup=roots(),dog=trace(),cat=trace('cat');
  assert.equal(all.length,1667);
  for(const b of all){
    assert.equal(material(b.x,b.z),'grass');
    if(b.x>=3&&b.x<=57)assert.ok(b.z*squash<pathY(1)&&b.z*squash>pathY(-1)+43);
  }
  const single=new Float32Array(all.length),pair=single.slice(),other=single.slice();
  let extra=0,twice=0;
  for(const r of dog){
    const points=presses(r,'feet'),later=r.i>=60?presses(cat[r.i-60],'feet'):[];
    update(all,single,points);update(all,pair,points.concat(later));update(all,other,later);
    for(let j=0;j<all.length;j++){
      assert.ok(pair[j]>=Math.max(single[j],other[j])&&pair[j]<=1);
      if(pair[j]>single[j]+.1)extra++;
      if(r.i>=240&&r.i<300&&single[j]>.3&&all[j].x<0)twice++;
    }
    if([53,90,130,157,277,410].includes(r.i)){
      const within=input=>all.filter(b=>presses(r,input).some(p=>dist(b,p)<p.r));
      const byFoot=new Set(within('feet')),byBody=within('body');
      console.log(r.i,'targets',byFoot.size,'body',byBody.length,'body-only',byBody.filter(b=>!byFoot.has(b)).length);
    }
  }
  assert.ok(extra>0&&twice>0);assert.deepEqual(all,backup);
  const state=[1];
  for(let i=0;i<hz*.6;i++)update([all[0]],state,[]);
  assert.ok(Math.abs(state[0]-Math.exp(-1))<1e-10);
});
test('illumination and support are independent',()=>{
  const dog=trace();
  assert.equal(elevation(dog[155].x,0,true),0);
  assert.equal(elevation(dog[156].x,0,true),1.6);
  assert.equal(elevation(dog[156].x,0,false),0);
  assert.deepEqual(dog[90].paws.map(({anchor:p})=>elevation(p.x,p.z,true)),[1.6,1.6,0,0]);
  const morning=light('dawn',0),late=light('late',0),noon=light('noon',0),cloud=light('cloud',0);
  assert.ok(morning.sun>0&&late.sun<0);
  assert.ok(cloud.alpha<noon.alpha&&cloud.soft>noon.soft);
  assert.ok(light('dawn',-78).alpha<morning.alpha);
});

// Exercise the real button handlers and Canvas 2D draw calls without a browser.
// Keep only the source frame, the sprite origin, foot shadows and diagnostic dots.
function recordingCanvas(panels){
  const calls={red:[],cyan:[],shadows:[]};
  const canvas={calls,getContext:()=>ctx,toDataURL:()=>''};
  const noop=()=>{};
  const ctx={canvas,save:noop,restore:noop,beginPath:noop,moveTo:noop,lineTo:noop,
    stroke:noop,fill:noop,fillText:noop,fillRect:noop,clearRect:noop,roundRect:noop,
    scale:noop,rotate:noop,bezierCurveTo:noop,createRadialGradient:()=>({addColorStop:noop}),
    drawImage(src,...args){
      if(src.width===2048)calls.frame=1+args[0]/256;
      if(src.width===256){calls.frame=src.calls.frame;calls.origin=args.slice(0,2);}
      if(canvas.width===1170)panels.push({frame:src.calls.frame,origin:src.calls.origin});
    },
    translate(x,y){if(canvas.width===390)calls.shadows.push([x,y]);},
    ellipse(x,y){
      if(ctx.fillStyle==='#ff2654')calls.red.push([x,y]);
      if(ctx.fillStyle==='#24ecff')calls.cyan.push([x,y]);
    }
  };
  return canvas;
}
test('comparison export and point overlays follow the displayed sprite',async t=>{
  const panels=[],screen=recordingCanvas(panels),elements={canvas:screen};
  const get=id=>elements[id]??={};
  for(const [id,value] of Object.entries({kind:'dog',time:'dawn',view:'phone',mode:'timer',fur:'off',contact:'off'}))
    get(id).value=value;
  globalThis.document={body:{},getElementById:get,querySelector:get,querySelectorAll:()=>[],
    createElement:tag=>tag==='canvas'?recordingCanvas(panels):{click(){}}};
  globalThis.location={search:'?i=53'};
  globalThis.requestAnimationFrame=()=>{};
  t.after(()=>{delete globalThis.document;delete globalThis.location;delete globalThis.requestAnimationFrame;});
  await import('../knowledge/game/scene-design/hybrid/paws-ui.mjs');
  const seek=i=>{get('i').value=i;get('i').oninput({target:get('i')});};
  for(const [i,mode,frame,local] of [[53,'timer',2,false],[125,'timer',2,true],[157,'marked',3,true]]){
    await t.test('six panels keep pose and support at #'+i,()=>{
      get('mode').value=mode;get('local').checked=local;seek(i);
      const expected={frame,origin:screen.calls.origin};
      assert.equal(screen.calls.frame,frame);
      panels.length=0;
      get('compare').onclick();
      assert.deepEqual(panels,Array(6).fill(expected));
    });
  }
  get('mode').value='marked';get('marks').checked=true;get('contact').value='feet';
  for(const [i,local] of [[90,false],[90,true],[157,true]]){
    await t.test('dots match soles and shadow centers at #'+i+' local='+local,()=>{
      get('local').checked=local;
      const {red,cyan,shadows}=screen.calls;
      red.length=cyan.length=shadows.length=0;
      seek(i);
      const paws=trace()[i].paws;
      const [x,y]=screen.calls.origin;
      // #90 has the body on grass, #157 on stone. Both straddle the boundary.
      assert.equal(y,-80-(local&&i===157?1.6:0));
      const expected=paws.filter(p=>p.anchor).map(p=>[
        p.anchor.x,p.anchor.z*.55-(local&&p.surface==='stone'?1.6:0)
      ]);
      const soles=paws.filter(p=>p.pixel).map(p=>[x+p.pixel[0],y+p.pixel[1]]);
      // The initial translation centers the camera. Only contact shadows follow.
      assert.deepEqual(red,expected);
      assert.deepEqual(red,shadows.slice(1));
      assert.equal(cyan.length,soles.length);
      soles.forEach(([u,v],j)=>assert.ok(Math.hypot(cyan[j][0]-u,cyan[j][1]-v)<1e-9));
    });
  }
});
