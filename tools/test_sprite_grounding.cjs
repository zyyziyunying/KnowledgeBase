const test = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {runInNewContext, Script} = require('node:vm');
const html = readFileSync(join(__dirname, '../knowledge/game/scene-art/精灵接地实验.html'), 'utf8');
const script = html.split('<script>')[1].split('</script>')[0];
new Script(script);
const {pose, pivot, gardenY} = runInNewContext(script.split('const get=')[0] + '({pose,pivot,gardenY})');
const close = (a,b) => assert.ok(Math.abs(a-b)<1e-9, a+' vs '+b);

test('从左上脚点换算左下锚点，按实际取样框归一化', () => {
  const [x,y] = pivot(128,160,64,148);
  close(x,.5);
  close(y,.075);
  close(pivot(108,144,54,140)[1],4/144);
  close(pivot(128,160,128-47,148)[0],1-pivot(128,160,47,148)[0]);
});
test('原图底边留下透明间隙，修正后偏心脚点在不同俯角下都贴地', () => {
  for (const angle of [20,36,65]) {
    const raw = pose(128,160,47,148,false,angle,0,15);
    close(348-raw.footY,12*raw.scale);
    close(300-raw.footX,17*raw.scale);
    const p = pose(128,160,47,148,true,angle,0,15);
    close(p.footX,300);
    close(p.footY,348);
    close(p.tight,1);
  }
});
test('离地高度按俯角投影，鞋底暗部先消失，身体地影仍可见', () => {
  const at = h => pose(512,640,256,558,true,60,h,15);
  const p = at(10);
  close(348-p.footY,.05*p.height);
  close(p.sin,Math.sqrt(3)/2);
  assert.ok(at(0).tight>at(3).tight && at(3).tight>0);
  close(at(6).tight,0);
  close(p.tight,0);
  assert.ok(at(0).broad>p.broad && p.broad>0);
});

test('示例和宽图使用相同的暗部半宽单位，花草根部和地砖随俯角共同投影', () => {
  const groundZ = (120-348)/Math.sin(36*Math.PI/180);
  for (const [width,height] of [[512,640],[301,100]]) {
    for (const angle of [20,36,65]) {
      const p = pose(width,height,width/2,height,true,angle,0,15);
      close(p.half,p.height*.15);
      close(gardenY(120,p.sin),348+groundZ*p.sin);
    }
  }
});
