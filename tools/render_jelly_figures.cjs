// 为《果冻按压与回弹》离线排图。使用已启动的临时浏览器，连接方式见配图说明。
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

const topic = join(__dirname, '../knowledge/game/shaders');
const out = join(topic, 'assets/jelly');
const frames = process.argv.includes('--motion');

// 在实验页面内执行，复用它自己的 renderer、height、projection 和 replay。
// 每张图都从确定的实验时刻绘制，不需要等待计时器走到目标帧。
function illustrate() {
  const draw = renderer();
  const size = 560;
  canvas.width = canvas.height = 2*size;
  const sheet = document.createElement('canvas');
  const ctx = sheet.getContext('2d');
  const ink='#362337', muted='#735e6b', berry='#b32350', sea='#076f71', pale='#e9d9d2';
  const W=840;
  function start(h, ratio=1.5) {
    sheet.width=W*ratio;
    sheet.height=h*ratio;
    ctx.scale(ratio,ratio);
    ctx.fillStyle='#fff9f3';
    ctx.fillRect(0,0,W,h);
  }
  function text(x,y,s,px=19,color=ink,weight=600,align='center'){
    ctx.fillStyle=color;
    ctx.font=weight+' '+px+'px "PingFang SC",system-ui,sans-serif';
    ctx.textAlign=align;
    ctx.textBaseline='middle';
    ctx.fillText(s,x,y);
  }
  function line(x,y,x2,y2,color=pale,width=1,dash=[]){
    ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x2,y2);
    ctx.setLineDash(dash);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();ctx.setLineDash([]);
  }
  function dot(x,y,r,color){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
  }
  function ring(x,y,r=10,color=ink) {
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);
    ctx.lineWidth=4;ctx.strokeStyle=color;ctx.stroke();
    ctx.lineWidth=2;ctx.strokeStyle='white';ctx.stroke();
  }
  function arrow(x,y,xx,yy,color){
    line(x,y,xx,yy,color,2.6);
    const a=Math.atan2(yy-y,xx-x);
    for(const dir of [-1,1]) line(xx,yy,xx-10*Math.cos(a+dir*.5),yy-10*Math.sin(a+dir*.5),color,2.6);
  }
  function state(ms=0,mode='spring'){return {...replay(ms,mode),y:0}}
  function jelly(x,y,u,{id=3,deg=36,s=state(),lamp=-48,rough=.24,fruit=true,shell=true}={}){
    const a=deg*Math.PI/180, c=Math.cos(a),t=Math.sin(a);
    $('lamp').value=lamp;
    $('rough').value=rough;
    $('fruit').checked=fruit;
    $('shell').checked=shell;
    const unit=size*.366;
    draw(s,[.732,.732],c,t);
    // 让每格共用相同的投影原点与比例，抵消实验中为标题预留的空间。
    const k=u/unit;
    ctx.drawImage(canvas,(id%2)*size,(id>>1)*size,size,size,
      x-size*k/2,y-(size/2+Math.round(.047*size))*k,size*k,size*k);
    return d=>{
      const [mx,my]=projection(s,c,t,d);
      return [x+u*mx,y-u*my];
    };
  }
  function profile(x,y,u,d,color,stretch=1,ghost=false){
    ctx.beginPath();
    for(let j=0;j<=320;j++){
      const p=j/160-1;
      const xx=x+u*p*(1+.16*d), yy=y-u*stretch*height(p,0,d,0,0);
      if(j)ctx.lineTo(xx,yy);else ctx.moveTo(xx,yy);
    }
    ctx.strokeStyle=color;ctx.lineWidth=ghost?2.1:3.3;
    ctx.setLineDash(ghost?[6,5]:[]);ctx.stroke();ctx.setLineDash([]);
  }
  function comparison(){
    start(640);
    for(const [i,title] of ['静止参照','只改法线','只改形状','形状和法线一起改'].entries()){
      const x=i%2*420, y=(i>>1)*320;
      const pos=jelly(x+210,y+155,103,{id:i,deg:36});
      ring(...pos(i>1?1:0),9);
      dot(x+36,y+33,16,i===3?berry:ink);
      text(x+36,y+33,'ABCD'[i],18,'white',700);
      text(x+62,y+33,title,21,i===3?berry:ink,650,'left');
      text(x+210,y+294,['看原来的轮廓和反光','白圈旁多了一道亮斑','身体变宽，坑却不明显','外沿变宽，坑壁也有反光'][i],18,muted,500);
    }
    line(420,12,420,628);line(12,320,828,320);
  }
  function light(){
    start(434);
    for(const sign of [-1,1]){
      const x=sign<0?210:630;
      const pos=jelly(x,164,102,{deg:0,fruit:false,lamp:48*sign});
      ring(...pos(1),10);
      const hx=x-23*sign,hy=185;
      // 让箭头止于高光外沿，以免压住白色反光。
      arrow(x-114*sign,234,hx-13*sign,hy+7,ink);
      text(x,26,sign<0?'灯在左上  ·  −48°':'灯在右上  ·  +48°',21);
      text(x,309,sign<0?'亮斑在坑的右下侧':'亮斑在坑的左下侧',20,berry);
      profile(x,396,97,1,berry);
      const p=-sign*.23, y=396-97*height(p,0,1,0,0);
      const dx=(height(p+.001,0,1,0,0)-height(p-.001,0,1,0,0))/.00232;
      dot(x+p*97*1.16,y,4.5,berry);
      arrow(x+p*97*1.16,y,x+p*97*1.16-46*dx,y-46,sea);
      text(x+sign*125,363,'法线',17,sea);
      line(x+sign*100,366,x+p*97*1.16-38*dx,y-39,sea,1.4,[4,4]);
    }
    line(420,14,420,420);
  }
  function section(){
    start(316);
    text(193,32,'从侧面看  ·  82°',21);
    jelly(193,164,138,{deg:82,fruit:false});
    text(193,279,'前沿挡住了坑底',19,muted);
    line(384,25,384,291);
    text(612,32,'穿过中心切开看',21);
    const x=612,y=174,u=166;
    profile(x,y,u,0,muted,1,true);
    profile(x,y,u,1,berry);
    const high=y-u*.54,low=y-u*height(0,0,1,0,0);
    arrow(x,high+3,x,low-7,sea);
    dot(x,high,4,muted);dot(x,low,5,berry);
    text(x+12,high+27,'0.591',19,sea,700,'left');
    text(x,low+22,'坑底',17,berry);
    line(459,277,502,277,muted,2,[6,5]);text(514,277,'按压前',18,muted,500,'left');
    line(641,277,684,277,berry,3);text(696,277,'按压后',18,berry,500,'left');
  }
  function material(){
    start(578);
    for(const i of [0,1,2,3]){
      const x=i%2*420+210,y=(i>>1)*289;
      const row=i>1;
      jelly(x,y+149,102,{s:state(row?500:0),rough:row ? .24 : (i ? .85 : .08),shell:i===3,fruit:row});
      text(x,y+25,['粗糙度 0.08  ·  亮斑集中','粗糙度 0.85  ·  亮斑散开','只开花纹  ·  看小花','再开外皮  ·  看花瓣和边缘'][i],20);
    }
    line(420,12,420,566);line(12,289,828,289);
  }
  function release(){
    start(398);
    for(const [i,mode] of ['snap','soft','spring'].entries()){
      const s=state(980,mode),x=140+280*i;
      text(x,30,['立即复位','平稳恢复','弹几下'][i],21);
      jelly(x,131,107,{deg:82,s});
      profile(x,322,102,s.d,berry,1.1);
      profile(x,322,102,0,muted,1.1,true);
      dot(x,322-112.2*height(0,0,s.d,0,0),5,berry);
      text(x,368,['已回位','仍下沉 0.098','已上弹 0.236'][i],20,berry);
    }
    for(const x of [280,560])line(x,16,x,382);
  }
  function projectionView(){
    start(328);
    for(const [i,deg] of [0,36,82].entries()){
      const x=140+i*280,y=164;
      text(x,28,['正面 0°','斜看 36°','侧面 82°'][i],21);
      const pos=jelly(x,y,94,{deg,fruit:false});
      const [a,b]=pos(0),[c,d]=pos(1);
      line(a,b,c,d,ink,2,[4,4]);dot(a,b,4.3,ink);ring(c,d,9);
      text(x,300,'偏移 '+(Math.hypot(a-c,b-d)/94).toFixed(3),20,berry);
    }
    for(const x of [280,560])line(x,14,x,314);
  }
  function motion(ms){
    start(442,1);
    for(const [i,mode] of ['soft','spring'].entries()){
      const s=state(ms,mode),x=210+i*420;
      text(x,28,i?'弹几下':'平稳恢复',22);
      jelly(x,153,137,{s,deg:82,fruit:false});
      profile(x,360,108,0,muted,1,true);
      profile(x,360,108,s.d,berry);
      dot(x,360-108*height(0,0,s.d,0,0),4.5,berry);
    }
    line(420,48,420,388);
    text(420,28,ms+' ms',17,muted,500);
    text(420,416,ms<800?'按住':ms<980?'松手':ms<1330?'再次按压':'第二次松手',21,berry);
  }
  const figures={comparison,light,section,material,release,projectionView,motion};
  window.renderPlate=({name,ms})=>{
    figures[name](ms);
    return sheet.toDataURL('image/png').split(',')[1];
  };
}

async function main(){
  const browser=await chromium.connectOverCDP(process.env.BROWSER_CDP,{timeout:10000});
  const context=await browser.newContext({viewport:{width:1200,height:900}});
  try{
    const page=await context.newPage();
    await page.goto(pathToFileURL(join(topic,'deformation/果冻按压实验.html')).href);
    await page.waitForFunction(()=>document.querySelector('#depth').value,{},{timeout:8000});
    await page.evaluate(illustrate);
    mkdirSync(out,{recursive:true});
    async function save(name,file,ms){
      const png=await page.evaluate(o=>window.renderPlate(o),{name,ms});
      writeFileSync(file,Buffer.from(png,'base64'));
    }
    if(!frames){
      for(const name of ['comparison','light','section','material','release','projectionView']){
        await save(name,join(out,name+'.png'));
      }
      return;
    }
    const temp=mkdtempSync(join(tmpdir(),'jelly-frames-'));
    try{
      for(let t=700;t<=1850;t+=10){
        await save('motion',join(temp,(t-700)/10+'.png'),t);
      }
      execFileSync('ffmpeg',['-loglevel','error','-y','-framerate','25','-i',join(temp,'%d.png'),
        '-filter_complex','split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
        '-loop','0','-final_delay','70',join(out,'motion.gif')]);
    }finally{rmSync(temp,{recursive:true,force:true})}
  }finally{await context.close();await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
