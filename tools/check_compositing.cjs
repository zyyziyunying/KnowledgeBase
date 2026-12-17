// 用已启动的临时 Chrome 检查两个本地文件。加 --figures 覆盖讲义的三张截图。
const { chromium } = require('playwright');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { mkdirSync } = require('node:fs');
const assert = require('node:assert/strict');
const root = join(__dirname, '../knowledge/game/shaders');
const path = name => join(root, 'assets/compositing', name+'.png');
const url = name => pathToFileURL(join(root, name+'.html')).href;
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
    assert.equal(await page.getAttribute('#edge','src'),'assets/compositing/raster.svg#'+frame);
  }
  await checkRepair(page);
  await checkRecording(page);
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
async function checkRepair(page){
  const result=async(view,expected)=>{
    await page.locator('#repair').evaluate(img=>img.decode());
    assert.equal(await page.getAttribute('#repair','src'),'assets/compositing/damage.svg#'+view);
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
