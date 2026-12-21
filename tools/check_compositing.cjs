// 用已启动的临时 Chrome 检查两个本地文件。加 --figures 覆盖讲义的三张截图。
const { chromium } = require('playwright');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { mkdirSync, readFileSync } = require('node:fs');
const assert = require('node:assert/strict');
const root = join(__dirname, '../knowledge/game/shaders');
const path = name => join(root, 'assets/compositing', name+'.png');
const url = name => pathToFileURL(join(root, name === '果冻按压实验' ? 'deformation' : 'basics', name+'.html')).href;
const figures = process.argv.includes('--figures');
const errors = [];

async function original(page) {
  await page.addInitScript(() => {
    const proto = WebGL2RenderingContext.prototype;
    window.calls = [];
    for (const fn of ['clear','drawElements','drawArrays','bindFramebuffer']) {
      const original = proto[fn];
      proto[fn] = function(...args) {
        if (fn === 'clear') window.calls = [];
        if (fn === 'bindFramebuffer' && args[1]) window.customTarget = true;
        if (fn === 'drawElements' && window.shadowOnly) return;
        if (fn.startsWith('draw')) window.calls.push([fn, this.isEnabled(this.DEPTH_TEST), this.isEnabled(this.BLEND)]);
        return original.apply(this,args);
      };
    }
  });
  await page.goto(url('果冻按压实验'));
  const settle = () => page.evaluate(() => new Promise(ok => requestAnimationFrame(()=>requestAnimationFrame(()=>ok()))));
  for(const id of ['hold','fruit','shell','marker']){
    await page.click('#'+id);
    await settle();
    const result=await page.evaluate(()=>[window.calls,!!window.customTarget,document.querySelectorAll('#overlay circle').length]);
    assert.deepEqual(result,[Array(4).fill([['drawArrays',false,false],['drawElements',true,false]]).flat(),false,id==='marker'?0:8]);
  }
  console.log('四格与三种开关均为 4 × (阴影 + 主体)，触点圆从 8 个变成 0 个。');
  if(!figures)return;
  await page.click('#reset');
  await settle();
  const box=await page.locator('.stage').boundingBox();
  const clip={x:box.x+box.width/2+1,y:box.y+box.height/2+1,width:box.width/2-2,height:box.height/2-2};
  const images=[];
  for(const mode of ['shadow','body','marker']){
    await page.evaluate(mode=>{
      window.shadowOnly=mode==='shadow';
      document.querySelector('.tags').hidden=true;
      document.querySelector('.tags').style.display='none';
      document.querySelector('#marker').checked=mode==='marker';
      document.querySelector('#hold').click();
    },mode);
    await settle();
    images.push((await page.screenshot({clip})).toString('base64'));
  }
  const labels=['① 画阴影','② 画果冻主体','③ 网页加上白圈'];
  const notes=['drawArrays · 关闭深度测试','drawElements · 花纹和亮斑一起算','SVG · 不增加 WebGL 绘制'];
  await page.goto("about:blank");
  await page.setContent(`<meta charset="utf-8"><style>
    body{margin:0;background:#fff5ef;font:16px system-ui;color:#362337}
    section{display:flex;padding:24px 14px;width:1080px;box-sizing:border-box}
    div{flex:1;text-align:center}img{display:block;width:100%;margin:8px 0}
    b{font-size:22px;color:#943048}</style><section>`+
    images.map((img,i)=>`<div><b>${labels[i]}</b><img src="data:image/png;base64,${img}">${notes[i]}</div>`).join('')+'</section>');
  await page.locator('section').screenshot({path:path('frame')});
}

async function compare(page) {
  await page.goto(url('图层合成实验'));
  assert.equal(await page.textContent('#error'),'');
  async function check(expected) {
    const values=await page.evaluate(()=>['bytesA','bytesB','drawA','drawB'].map(id=>+document.getElementById(id).textContent.match(/\d+/)[0]));
    console.log(values);
    values.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<=(i<2?1:0),values+' expected '+expected));
  }
  const click=id=>page.click('#'+id);
  const step=n=>page.click('[data-step="'+n+'"]');
  await check([192,128,2,3]);
  if(figures)await page.locator('.grid').screenshot({path:path('result')});
  await step(1);
  await check([128,255,1,1]);
  await step(2);
  await check([192,255,2,2]);
  if(figures)await page.locator('.grid').screenshot({path:path('middle')});
  await step(3);
  await click('flat');
  const pixel=()=>page.evaluate(()=>[direct, group].map(paint=>
    [...paint({...state,alpha:.5,gap:.48,flat:true}).rgba]));
  // 交叠处检查预乘 RGB 和 Alpha，防止整组淡出只改了 Alpha。
  function checkColors(actual,expected){
    expected.flat().forEach((value,i)=>assert.ok(Math.abs(actual.flat()[i]-value)<=2,
      JSON.stringify({actual,expected})));
  }
  const first=await pixel();
  await click('swap');
  const second=await pixel();
  checkColors(first,[[68,115,93,191],[5,91,75,128]]);
  checkColors(second,[[130,93,74,191],[128,48,37,128]]);
  await check([192,128,2,3]);
  await click('apart');
  await check([0,0,2,3]);
  await step(2);
  await check([0,0,2,2]);
  assert.doesNotMatch(await page.textContent('#guide'), /看交叠处/);
  await step(3);
  const box=await page.locator('#direct').boundingBox();
  await page.locator('#direct').click({position:{x:box.width/4,y:box.height/2}});
  await check([128,128,2,3]);
  await click('dark');
  await check([128,128,2,3]);
  await click('reset');
  for(const v of [0,25,75,100]){
    await page.locator('#alpha').evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input'))},v);
    await check([Math.round(255*(1-(1-v/100)**2)),Math.round(255*v/100),2,3]);
    if(v===0 || v===100){
      for(const n of [1,2]){
        await step(n);
        await check([v===0?0:255,255,n,n]);
        assert.ok((await page.textContent('#guide')).includes(v+'%'));
      }
      await step(3);
    }
  }
  await click('reset');
  await page.setViewportSize({width:375,height:812});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.locator('#group').press('ArrowRight');
  assert.equal(await page.evaluate(()=>state.x),486);
  await check([192,128,2,3]);
  for(const [mode,body] of [['none',4],['body',0],['group',4]]){
    await page.selectOption('#boundary',mode);
    assert.equal(await page.textContent('#counts'),`主体 ${body} 次　白圈 4 次`);
  }
  for(const [frame,colors] of [['f3','A 白色　B 粉色'],['f4','A 粉色　B 白色']]){
    await page.selectOption('#frame',frame);
    await page.locator('#edge').evaluate(img=>img.decode());
    assert.equal(await page.textContent('#colors'),colors);
    assert.equal(await page.getAttribute('#edge','src'),'../assets/compositing/raster.svg#'+frame);
  }
  await checkRepair(page);
  await checkRecording(page);
  await checkComplexity(page);
  await checkFragment(page);
  await checkTexture(page);
  await checkChanges(page);
  await checkDrag(page);
  await checkPreview(page);
  assert.ok(await page.evaluate(()=>document.querySelector('#repaint img').naturalWidth>0 &&
    document.documentElement.scrollWidth<=innerWidth && state.x===486));
}
async function checkRecording(page){
  for(const [choice,body] of [['ring',[0,4,4,4]],['both',[4,4,8,4]],['ring',[0,4,4,4]]]){
    await page.selectOption('#notify',choice);
    const rows=await page.locator('#record tbody tr').evaluateAll(rows=>
      rows.map(row=>Array.from(row.querySelectorAll('td'),td=>Number(td.textContent))));
    assert.deepEqual(rows,[[4,4,4,4],body,[4,4,4,4]]);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
}
async function checkComplexity(page){
  for(const [n,combined,split,kept] of [
    [1,1792,2496,384],[8,2464,3168,552],[32,4768,5472,1128],
    [128,13984,14688,3432],[512,50848,51552,12648],[1024,100000,100704,24936]
  ]){
    await page.selectOption('#tiles',String(n));
    assert.equal(await page.locator('#cells').evaluate(el=>
      1024/(el.width.baseVal.value*el.height.baseVal.value)),n);
    for(const sync of [false,true]){
      await page.selectOption('#stripeNotify',sync?'both':'ring');
      const rows=await page.locator('#complexity tbody tr').evaluateAll(rows=>
        rows.map(row=>Array.from(row.querySelectorAll('td'),td=>Number(td.textContent))));
      const baseline=[4,4*n,combined];
      assert.deepEqual(rows,[baseline,sync?[4,4*n,split]:[0,0,960],baseline]);
      assert.ok((await page.textContent('#stripeResult')).includes(sync?'8 份':kept+' B'));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
  }
}
async function checkFragment(page){
  await page.locator('#still img').evaluate(img=>img.decode());
  for(const [steps,g,b] of [[1,216,187],[4,196,174],[16,168,155],[64,125,125]]){
    await page.selectOption('#waveSteps',String(steps));
    assert.equal(await page.textContent('#waveSample'),`[255, ${g}, ${b}, 255]`);
    for(const sync of [false,true]){
      await page.selectOption('#waveNotify',sync?'both':'ring');
      const rows=await page.locator('#fragment tbody tr').evaluateAll(rows=>
        rows.map(row=>Array.from(row.querySelectorAll('td'),td=>Number(td.textContent))));
      assert.deepEqual(rows,[[4,4,2080],sync?[4,8,2752]:[0,4,960],[4,4,2080]]);
      assert.ok(await page.evaluate(()=>{
        const img=document.querySelector('#still img');
        const offset=img.parentElement.getBoundingClientRect().top-img.getBoundingClientRect().top;
        return img.naturalWidth===160 && img.naturalHeight===384 &&
          Math.abs(offset-96*document.querySelector('#waveSteps').selectedIndex)<1 &&
          document.documentElement.scrollWidth<=innerWidth;
      }));
    }
  }
}
async function checkTexture(page){
  const strip=page.locator('#bakedStrip');
  await strip.evaluate(img=>img.decode());
  for(const [scale,row,diff] of [['3',1,0],['1',2,7701],['3',1,0]]){
    await page.selectOption('#bakeSize',scale);
    assert.ok((await page.textContent('#match')).includes(diff+' 个像素'));
    assert.ok(await strip.evaluate((img,index)=>{
      const crop=img.parentElement.getBoundingClientRect();
      return img.naturalWidth===384 && img.naturalHeight===72 &&
        Math.abs(crop.top-img.getBoundingClientRect().top-crop.height*index)<1;
    },row));
  }
  for(const [cost,n,expected] of [['3','5',/持平。.*6 次/],['3','6',/少花 2 份/],
    ['2','10',/持平。.*11 次/],['2','11',/少花 1 份/],['1','20',/多花 10 份。再多用/]]){
    await page.selectOption('#shadeCost',cost);
    await page.selectOption('#uses',n);
    assert.match(await page.textContent('#costResult'),expected);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
}
async function checkChanges(page){
  const img=page.locator('.editFrame img').first();
  await img.evaluate(el=>el.decode());
  assert.deepEqual(await img.evaluate(el=>[el.naturalWidth,el.naturalHeight]),[800,2688]);
  for(const what of ['color','scale']){
    await page.selectOption('#editWhat',what);
    const scale=what==='scale';
    for(const [level,steps] of [1,4,16,64].entries()){
      await page.selectOption('#editSteps',String(steps));
      for(let f=0;f<5;f++){
        await page.selectOption('#editFrame','F'+f);
        const d=f===2||f===3?(scale?[976,977,980,982][level]:1024):0;
        const result=await page.locator('.editRow:visible').evaluateAll(rows=>rows.map(row=>{
          const frame=row.querySelector('.editFrame').getBoundingClientRect();
          const image=row.querySelector('img').getBoundingClientRect();
          return [Math.round((frame.left-image.left)/frame.width),
            Math.round((frame.top-image.top)/frame.height),row.querySelector('strong').textContent,
            parseInt(row.querySelector('small').textContent.split(' ')[1])];
        }));
        assert.deepEqual(result,[0,1,1+Math.floor(f/2),1].slice(0,scale?3:4).map((n,i)=>
          [f,level*7+(scale?4:0)+i,i===0?'基准':(i===1?d:0)+' 个像素不同',n]));
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
    }
  }
  for(const mode of ['body','none','group']){
    await page.selectOption('#editBoundary',mode);
    for(const sync of ['ring','both']){
      await page.selectOption('#editSync',sync);
      const total=mode==='body'&&sync==='ring'?3:5;
      assert.ok((await page.textContent('#editResult')).startsWith('从 F0 起，主体累计 paint '+total+' 次。'));
    }
  }
}
async function checkDrag(page){
  const img=page.locator('.dragShot img').first();
  await img.evaluate(el=>el.decode());
  assert.deepEqual(await img.evaluate(el=>[el.naturalWidth,el.naturalHeight]),[1120,4608]);
  let row=0;
  for(const [level,steps] of [1,4,16,64].entries()){
    await page.selectOption('#dragSteps',String(steps));
    for(const what of ['color','scale']){
      await page.selectOption('#dragWhat',what);
      for(const order of ['late','fifo']){
        await page.selectOption('#delivery',order);
        const late=order==='late';
        const ids=late?['0000312','0000333','0000003']:['0000123','0000003','0000003'];
        for(const [f,phase] of ['F0','F1','F2','F3','F4','H1','H2'].entries()){
          await page.selectOption('#dragFrame',phase);
          const actual=await page.locator('.dragCard').evaluateAll(cards=>cards.map(card=>{
            const box=card.querySelector('.dragShot').getBoundingClientRect();
            const image=card.querySelector('img').getBoundingClientRect();
            return [Math.round((box.left-image.left)/box.width),Math.round((box.top-image.top)/box.height),
              ...Array.from(card.textContent.matchAll(/\d+/g),m=>+m[0])];
          }));
          assert.deepEqual(actual,ids.map((path,i)=>{
            const id=+path[f];
            const diff=id%2===Math.min(f,3)%2?0:what==='color'?1024:[1022,1021,1024,1016][level];
            const starts=i<2?'0123333':late?'0111122':'0111222';
            const freed=i<2?'0000123':late?'0000012':'0000112';
            return [f,row+i,id,diff,+starts[f],+freed[f]];
          }));
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        }
        row+=3;
      }
    }
  }
}
async function checkPreview(page){
  const img=page.locator('.previewShot img').first();
  await img.evaluate(el=>el.decode());
  assert.deepEqual(await img.evaluate(el=>[el.naturalWidth,el.naturalHeight]),[1120,4608]);
  // 从 Flutter 原图复算三列的误差，CSS 放大和设备像素比不参与。
  const pixels=await page.evaluate(async data=>{
    const el=new Image();
    el.src='data:image/png;base64,'+data;
    await el.decode();
    const ctx=new OffscreenCanvas(128,8).getContext('2d',{willReadFrequently:true});
    function band(row,f){
      ctx.clearRect(0,0,128,8);
      ctx.drawImage(el,f*160+16,row*96+28,128,8,0,0,128,8);
      return ctx.getImageData(0,0,128,8).data;
    }
    return Array.from({length:48},(_,row)=>Array.from({length:7},(_,f)=>{
      const base=row-row%6, target=band(base,f), actual=band(row,f);
      const own=band(base+(row%6>=3?3:0),f);
      let diff=0,error=0,sameContent=0;
      for(let i=0;i<actual.length;i+=4){
        let a=0,b=0;
        for(let c=i;c<i+3;c++){
          a+=Math.abs(actual[c]-target[c]);
          b+=Math.abs(actual[c]-own[c]);
        }
        diff+=Number(a>0);sameContent+=Number(b>0);error+=a;
      }
      return [diff,sameContent,+(error/3072).toFixed(2)];
    }));
  },readFileSync(path('preview-frames'),'base64'));
  let row=0;
  for(const n of [1,4,16,64]){
    await page.selectOption('#previewSteps',String(n));
    for(const change of ['color','scale']){
      await page.selectOption('#previewWhat',change);
      for(const order of ['fifo','late']){
        await page.selectOption('#previewOrder',order);
        for(const [f,phase] of ['F0','F1','F2','F3','F4','H1','H2'].entries()){
          await page.selectOption('#previewFrame',phase);
          const cards=await page.locator('.previewCard').evaluateAll(list=>list.map(card=>{
            const box=card.querySelector('.previewShot').getBoundingClientRect();
            const img=card.querySelector('img').getBoundingClientRect();
            const nums=selector=>card.querySelector(selector).textContent.match(/\d+(?:\.\d+)?/g).map(Number);
            const [diff,error]=nums('.previewDiff');
            return [Math.round((box.left-img.left)/box.width),Math.round((box.top-img.top)/box.height),
              ...nums('strong'),diff,+card.dataset.own,error,...nums('.previewCounts')];
          }));
          if(order==='late' && f===6){
            const status=await page.textContent('#previewResult');
            assert.match(status,/降过画质的组.*高清图 #4/);
            assert.match(status,/未降质的组.*高清图 #3/);
          }
          assert.deepEqual(cards,[0,1,2].map(i=>{
            const reduced=i===1||i===2&&n!==1;
            const late=order==='late';
            const id=+(late?(reduced?'0122244':'0122233'):(reduced?'0123344':'0123333'))[f];
            const low=reduced&&id>0&&id<4;
            const w=(change==='scale'&&(id===0||id===2)?64:128)/(low&&i===1?2:1);
            return [f,row+i,id,w,w/16,low&&i===2?n/4:n,...pixels[row+i][f],
              +(reduced?'0123444':'0123333')[f],+(late?(reduced?'0122234':'0122233'):(reduced?'0123344':'0123333'))[f]];
          }));
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        }
        row+=3;
      }
    }
  }
}
async function checkRepair(page){
  const result=async(view,expected)=>{
    await page.locator('#repair').evaluate(img=>img.decode());
    assert.equal(await page.getAttribute('#repair','src'),'../assets/compositing/damage.svg#'+view);
    assert.match(await page.textContent('#repairResult'),expected);
  };
  await result('recent',/完全相同/);
  assert.ok(await page.isDisabled('#expand'));
  await page.selectOption('#previous','F2');
  await result('older',/262/);
  await page.check('#expand');
  await result('repaired',/完全相同/);
  await page.selectOption('#previous','F3');
  await result('recent',/完全相同/);
  assert.ok(!await page.isChecked('#expand') && await page.isDisabled('#expand'));
}
async function unavailable(page){
  await page.addInitScript(()=>{HTMLCanvasElement.prototype.getContext=()=>null});
  await page.goto(url('图层合成实验'));
  assert.match(await page.textContent('#error'),/WebGL 2/);
  assert.ok(await page.isHidden('.grid'));
  assert.equal(await page.locator('button:enabled,input:enabled').count(),0);
  assert.ok(await page.isVisible('a[href="渲染管线与图层合成.md"]'));
  await checkRepair(page);
  await checkRecording(page);
  await checkComplexity(page);
  await checkFragment(page);
  await checkTexture(page);
  await checkChanges(page);
  await checkDrag(page);
  await checkPreview(page);
}
(async()=>{
  const browser=await chromium.connectOverCDP(process.env.BROWSER_CDP,{timeout:10000});
  const ctx=await browser.newContext({offline:true,viewport:{width:1180,height:1060},deviceScaleFactor:1.25});
  try{
    if(figures)mkdirSync(join(root,'assets/compositing'),{recursive:true});
    for(const run of [compare,original,unavailable]){
      const page=await ctx.newPage();
      page.setDefaultTimeout(6000);
      page.on('pageerror',e=>errors.push(e.message));
      page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text())});
      await run(page);
      await page.close();
    }
    assert.deepEqual(errors,[]);
  } finally {
    await ctx.close();
    await browser.close();
  }
})().catch(e=>{console.error(e,errors);process.exitCode=1});
