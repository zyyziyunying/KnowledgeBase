// Encode the preset walk in the baked room with the temporary foreground fade.
const sharp=require('sharp');
const fs=require('node:fs');
const path=require('node:path');
const {spawn}=require('node:child_process');
const {once}=require('node:events');
const base=path.join(__dirname,'../knowledge/game/scene-design');
const dir=path.join(base,'assets/living');
const page=fs.readFileSync(path.join(base,'小人在客厅里.html'),'utf8');
const engine=fs.readFileSync(path.join(base,'living-geometry.js'),'utf8')+page.split('<script id="geometry">')[1].split('</script>')[0];
const {W,H,pose,roomFrame,personFrame,fadeOpacity}=Function(fs.readFileSync(path.join(dir,'set.js'),'utf8')+engine+
  ';return {W,H,pose,roomFrame,personFrame,fadeOpacity}')();
async function main(){
  const [full,clear]=await Promise.all(['lounge','clear'].map(name=>
    sharp(path.join(dir,name+'.webp')).flatten({background:'#f3e8d8'}).raw().toBuffer()));
  const z=roomFrame('baked',33,false).depth,empty=roomFrame('baked',33,true).depth;
  const cabinet=[];
  for(let j=0;j<z.length;j++)if(z[j]>empty[j]+.002)cabinet.push(j*3);
  const encoder=spawn('ffmpeg',['-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',W+'x'+H,
    '-r','30','-i','-','-vf','scale=1200:960','-pix_fmt','yuv420p','-c:v','libx264','-crf','17','-movflags','+faststart',
    path.join(dir,'walk.mp4')],{stdio:['pipe','ignore','inherit']});
  const exit=once(encoder,'exit');
  for(let frame=0;frame<450;frame++){
    const t=Math.max(0,Math.min(13,frame/30-.7)),opacity=fadeOpacity(t);
    const pixel=Buffer.from(opacity<1?clear:full);
    const {rgba,left,y,width,height}=personFrame(pose(t),1,'baked',33,opacity<1?empty:z,false);
    for(let j=0;j<height;j++)for(let i=0;i<width;i++){
      const k=(j*width+i)*4,a=rgba[k+3]/255;
      if(!a)continue;
      const off=((j+y)*W+i+left)*3;
      for(let q=0;q<3;q++)pixel[off+q]=a*rgba[k+q]+(1-a)*pixel[off+q];
    }
    if(opacity<1)for(const k of cabinet)for(let q=0;q<3;q++)pixel[k+q]=opacity*full[k+q]+(1-opacity)*pixel[k+q];
    if(!encoder.stdin.write(pixel))await once(encoder.stdin,'drain');
  }
  encoder.stdin.end();
  if((await exit)[0])throw Error('Encoding failed');
}
main().catch(err=>{console.error(err);process.exitCode=1});
