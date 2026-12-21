// Optional rebuild of the room assets. Requires sharp and the output from build_living.py.
const sharp=require('sharp');
const fs=require('node:fs');
const path=require('node:path');
const game=path.join(__dirname,'../knowledge/game');
const dir=path.join(game,'scene-design/assets/living');
const src=process.argv[2];
if(!src)throw Error('Pass the Blender output directory.');
fs.copyFileSync(path.join(src,'set.js'),path.join(dir,'set.js'));
const page=fs.readFileSync(path.join(game,'scene-design/小人在客厅里.html'),'utf8');
const engine=fs.readFileSync(path.join(game,'scene-design/living-geometry.js'),'utf8')+page.split('<script id="geometry">')[1].split('</script>')[0];
const {W,H,pose,roomFrame,personFrame,layerOrder}=Function(fs.readFileSync(path.join(dir,'set.js'),'utf8')+engine+
  ';return {W,H,pose,roomFrame,personFrame,layerOrder}')();
const raw={width:W,height:H,channels:4};
const bg='#f3e8d8';
const asset=name=>path.join(dir,name+'.webp');
const cache=new Map();
async function shot(at,mode='baked',clear=false,angle=33){
  let stack=[];
  const key=mode+clear+angle;
  if(!cache.has(key)&&mode!=='flat')cache.set(key,roomFrame(mode,angle,clear));
  const room=cache.get(key);
  const p=pose(at);
  const person=personFrame(p,1,mode,angle,room?.depth,false);
  const humanoid={input:Buffer.from(person.rgba),raw:{width:person.width,height:person.height,channels:4},left:person.left,top:person.y};
  if(mode==='flat'){
    stack=layerOrder(p,clear,false).map(name=>name==='person'?humanoid:{input:asset(name)});
  }else stack=[mode==='baked'?{input:asset(clear?'clear':'lounge')}:{input:Buffer.from(room.rgb),raw},humanoid];
  return sharp({create:{...raw,background:bg}}).composite(stack).png().toBuffer();
}
async function main(){
  for(const name of ['lounge','clear']){
    await sharp(path.join(src,name+'.png')).webp({quality:94}).toFile(asset(name));
  }
  for(const name of ['room','table','front']){
    const {rgb}=roomFrame(name,33,false);
    await sharp(Buffer.from(rgb),{raw}).webp({quality:96}).toFile(asset(name));
  }
  const hero=await shot(5);
  await sharp(hero).resize(1150).webp({quality:93}).toFile(asset('overview'));
  await sharp(hero).resize(720,405,{fit:'contain',background:bg}).webp({quality:93}).toFile(path.join(game,'previews/living.webp'));
  for(const [name,params] of Object.entries({compare:[[5,'flat'],[5],[5,'live']],cover:[[2.65],[2.65,'baked',true]],sit:[[11.85],[13]]})){
    const stack=[];
    for(const args of params){
      stack.push({input:await sharp(await shot(...args)).resize(700).png().toBuffer(),left:stack.length*704,top:0});
    }
    await sharp({create:{width:stack.length*704-4,height:560,channels:3,background:'#fffcf6'}}).composite(stack).webp({quality:92}).toFile(asset(name));
  }
}
main().catch(err=>{console.error(err);process.exitCode=1});
