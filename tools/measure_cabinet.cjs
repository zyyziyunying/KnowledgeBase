// Optional offline check and article figures. Requires sharp.
const sharp = require('sharp');
const {readFileSync,statSync,writeFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInThisContext} = require('node:vm');
const base = join(__dirname,'../knowledge/game/scene-art');
const dest = join(base,'assets/cabinet');
const page = readFileSync(join(base,'柜子制作对照实验.html'),'utf8');
const mesh = readFileSync(join(dest,'mesh.js'),'utf8');
const engine = page.split('<script id="engine">')[1].split('</script>')[0];
const drawing = page.slice(page.indexOf('function drawArt()'),page.indexOf('function paint()'));
const {cabinetMesh,raster,defaults,sample,views,art} = runInThisContext(
  '(()=>{'+mesh+engine+';return {cabinetMesh,raster,defaults,sample,views,art(s,el,toggled){'+drawing+'drawArt();}}})()');
const size = 448;
const raw = {width:size,height:size,channels:4};

function layered(s){
  let svg = page.match(/<svg id="art"[\s\S]*?<\/svg>/)[0];
  const nodes = {};
  const el=id=>nodes[id]??={style:{},setAttribute(k,v){
    svg=svg.replace(new RegExp('<[^>]* id="'+id+'"[^>]*>'),tag=>{
      const re=new RegExp(' '+k+'="[^"]*"');
      return tag.replace(re,'').replace(' id=', ' '+k+'="'+v+'" id=');
    });
  }};
  art(s,el,()=>false);
  for(const id of ['shut','half','open'])if(el(id).style.display==='none')el(id).setAttribute('display','none');
  svg=svg.replace('<svg ','<svg width="448" height="448" xmlns:xlink="http://www.w3.org/1999/xlink" ').replaceAll(' href=',' xlink:href=');
  if(s===defaults)writeFileSync(join(dest,'layers.svg'),svg+'\n');
  return sharp(Buffer.from(svg)).ensureAlpha().raw().toBuffer();
}

async function compare(s,figure){
  const {path,row,col}=sample(s);
  const frame=await sharp(join(base,path)).extract({left:col*size,top:row*size,width:size,height:size})
    .ensureAlpha().raw().toBuffer();
  const real=Buffer.from(raster(cabinetMesh,s,size));
  let union=0,intersect=0;
  for(let i=3;i<frame.length;i+=4){
    const a=frame[i]>=128,b=real[i]>=128;
    union+=Number(a||b);intersect+=Number(a&&b);
  }
  if(figure){
    const images=[await layered(s),frame,real];
    await sharp({create:{width:3*size,height:size,channels:3,background:'#f3efe4'}})
      .composite(images.map((input,i)=>({input,raw,top:0,left:i*size})))
      .webp({quality:94}).toFile(join(dest,figure+'.webp'));
  }
  return intersect/union;
}

async function main(){
  const results=[];
  let bytes=0;
  for(const view of views)for(const slot of [0,1]){
    bytes+=statSync(join(base,sample({...defaults,view,slot}).path)).size;
    for(const door of [0,50,100])for(const drawer of [0,14,28]){
      const s={...defaults,view,slot,door,drawer};
      results.push({s,iou:await compare(s)});
    }
  }
  results.sort((a,b)=>a.iou-b.iou);
  console.log({bytes,triangles:cabinetMesh.parts.reduce((n,p)=>n+p[3].length/3,0),
    frames:results.length,min:results[0],mean:results.reduce((n,p)=>n+p.iou,0)/results.length});
  for(const [name,params] of Object.entries({aligned:{},between:{door:23,drawer:6,slot:1},reverse:{view:135,slot:1}})){
    console.log(name,await compare(name==='aligned'?defaults:{...defaults,...params},name));
  }
}
main().catch(err=>{console.error(err);process.exitCode=1});
