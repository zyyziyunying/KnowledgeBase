// 在此登记实验。路径相对于 gallery.html，预览图按 id 命名。
// 默认查看页面内嵌源码。分模块实验可另列主要入口，证据与回归测试沿用专题文件。
const gallery = [
  {
    id: 'water', title: '水面着色', series: 'Shader 入门', tags: ['基础渲染', '材质'],
    question: '关掉随波法线，灯塔的倒影还会弯曲吗？',
    page: 'shaders/basics/水面着色实验.html', doc: 'shaders/basics/游戏Shader从水面到护盾.md',
    evidence: 'shaders/rendering'
  },
  {
    id: 'valley', title: '风过山谷', series: 'W01–W04', tags: ['天气联动', '风', '天光与雾'],
    question: '同一阵风里，草浪、落叶和云影怎样配合？',
    page: 'weather/integration/山谷天气联动实验.html', doc: 'weather/integration/实时天气系统第一阶段复审.md',
    review: 'weather/integration/实时天气系统第一阶段复审.md#复查入口', test: 'test_weather_scene.cjs'
  },
  {
    id: 'snowfall', title: '山谷落雪', series: 'W05', tags: ['降雪'],
    question: '从一片雪花到整场雪，怎样看出远近与风向？',
    page: 'weather/precipitation/山谷落雪实验.html', doc: 'weather/precipitation/雪怎样落进场景.md',
    evidence: 'weather/snowfall', test: 'test_snowfall.cjs'
  },
  {
    id: 'jelly', title: '果冻按压与回弹', series: 'Shader 01', tags: ['形变', '材质'],
    question: '按住同一点，四种形变的轮廓和高光有何不同？',
    page: 'shaders/deformation/果冻按压实验.html', doc: 'shaders/deformation/果冻按压与回弹.md',
    evidence: 'shaders/jelly', test: 'test_jelly_shader.cjs'
  },
  {
    id: 'hybrid-paws', title: '草坪上的一步', series: '场景设计 07', tags: ['场景设计', '风', '地表交互'],
    question: '整张猫狗精灵换脚时，草叶和足影该留在哪里？',
    page: 'scene-design/hybrid/paws.html', doc: 'scene-design/hybrid/整图四足.md',
    evidence: 'scene-design/whole-sprites', test: 'test_whole_sprites.mjs',
    modules: ['paws','whole-art','meadow','paws-ui'], keywords: ['2.5D','四足','光影','草叶','步态']
  },
  {
    id: 'hybrid-yard', title: '风过石阶', series: '场景设计 06', tags: ['场景设计', '风', '地表交互'],
    question: '四只脚站在不同高度时，草叶和影子还对得上吗？',
    page: 'scene-design/hybrid/yard.html', doc: 'scene-design/hybrid/四足、草叶与光.md',
    evidence: 'scene-design/hybrid-motion', test: 'test_hybrid_yard.mjs',
    modules: ['yard','lens','garden','lab'], keywords: ['2.5D','地形','编辑','四足','光照','标定']
  },
  {
    id: 'courtyard', title: '小院换景', series: '场景设计 01', tags: ['场景设计'],
    question: '从午后到入夜，把长椅搬到窗边，哪些光影要跟着变？',
    keywords: ['地图', '底图', '素材拆分', '摆放', '昼夜', '窗光'],
    page: 'scene-design/小院换景实验.html', doc: 'scene-design/从一张底图到可玩的场景.md',
    evidence: 'scene-design/layout', test: 'test_courtyard.cjs'
  },
  {
    id: 'pottery', title: '陶罐受光', series: '场景设计 02', tags: ['场景设计', '材质'],
    question: '同一盏灯从左移到右，主图、法线和遮罩各改变了什么？',
    keywords: ['Happy Harvest', '辅助纹理', '轮廓光', '受光', '光影'],
    page: 'scene-design/陶罐受光实验.html', doc: 'scene-design/HappyHarvest场景与素材拆解.md',
    evidence: 'scene-design/happy-harvest', test: 'test_pottery.cjs'
  },
  {
    id: 'living', title: '小人在客厅里', series: '场景设计 04', tags: ['场景设计'],
    question: '从门口走到沙发，哪里会被挡住，坐下时脚和身体又落在哪里？',
    keywords: ['角色', '小人', '家具', '整屋', '前景', '预渲染', '遮挡', '走动', '坐姿'],
    page: 'scene-design/小人在客厅里.html', doc: 'scene-design/小人在客厅里的空间关系.md',
    evidence: 'scene-design/living', test: 'test_living.cjs'
  },
  {
    id: 'free-room', title: '自由布置客厅（原型）', series: '场景设计 05', tags: ['场景设计'],
    question: '茶几堵住座位后，撤销搬动能让小人继续去坐下吗？',
    keywords: ['寻路', '小人', '家具', '受阻', '撤销'],
    page: 'scene-design/自由布置客厅.html', doc: 'scene-design/小人在客厅里的空间关系.md#5-自由布置原型的边界',
    review: 'scene-design/小人在客厅里的空间关系.md#5-自由布置原型的边界', test: 'test_free_room.cjs'
  },
  {
    id: 'room', title: '书房摆放', series: '场景设计 03', tags: ['场景设计'],
    question: '从空房到成品，怎样让花盆随桌子转，也能放进书柜？',
    keywords: ['家具', '道具', '白模', '占地', 'Unpacking', 'House Flipper'],
    page: 'scene-design/书房摆放实验.html', doc: 'scene-design/家具放置游戏的房间与道具.md',
    evidence: 'scene-design/furniture', test: 'test_room.cjs'
  },
  {
    id: 'cabinet', title: '柜子制作对照', series: '场景 04', tags: ['场景美术', '场景设计'],
    question: '同一只柜子开门、拉抽屉和转向时，哪一栏需要补图？',
    keywords: ['二维分层', '三维预渲染', '实时三维模型', '家具', '置物层', 'Blender', '图集'],
    page: 'scene-art/柜子制作对照实验.html', doc: 'scene-art/一只柜子的三种制作方法.md',
    evidence: 'scene-art/cabinet', test: 'test_cabinet.cjs'
  },
  {
    id: 'table', title: '木桌造型', series: '场景 01', tags: ['场景美术'],
    question: '从直角到圆角，倒角怎样改变桌沿的法线和亮带？',
    keywords: ['网格', '比例', '形状语言', '白模', '剪影'],
    page: 'scene-art/木桌造型实验.html', doc: 'scene-art/从白模到成品的造型取舍.md',
    evidence: 'scene-art/geometry', test: 'test_table_geometry.cjs'
  },
  {
    id: 'bench-layers', title: '长椅对照', series: '场景 02', tags: ['场景美术'],
    question: '小熊坐下时，七种画法怎样让扶手挡住袖口？',
    keywords: ['遮挡', '分层精灵', '简模', '投影', '重影'],
    page: 'scene-art/长椅对照实验.html', doc: 'scene-art/游戏道具如何融入场景.md',
    evidence: 'scene-art/props', test: 'test_bench_directions.cjs'
  },
  {
    id: 'grounding', title: '精灵接地', series: '场景 03', tags: ['场景美术', '地表交互'],
    question: '换入一张自己的 PNG，怎样让鞋底贴住地砖？',
    keywords: ['2.5D', '精灵图', '脚底', '锚点', '接触阴影', '悬空', '滑步'],
    page: 'scene-art/精灵接地实验.html', doc: 'scene-art/精灵角色怎样站稳在三维地面上.md',
    evidence: 'scene-art/grounding', test: 'test_sprite_grounding.cjs'
  },
  {
    id: 'walk', title: '自由行走', series: 'W13', tags: ['地表交互'],
    question: '沿原路折返，2D 精灵的双脚能对准雪印吗？',
    page: 'weather/interaction/自由行走实验.html', doc: 'weather/interaction/压草与踩雪.md#6-自由行走与连续接触',
    evidence: 'weather/footstep', modules: ['walk-model', 'walk-view', 'walk-ground', 'walk-sprite', 'walk-sprite-art', 'walk-hiker'],
    test: 'test_walk.mjs', extraTest: 'test_walk_sprite.mjs'
  },
  {
    id: 'cabin', title: '冬屋积雪', series: 'W11', tags: ['积雪'],
    question: '调高雪深，门阶、屋基和石块怎样接上雪面？',
    page: 'weather/accumulation/冬屋积雪实验.html', doc: 'weather/accumulation/草根与柱脚的程序化积雪.md#6-冬屋门口的雪怎样接起来',
    evidence: 'weather/snow-contact', modules: ['cabin-snow', 'cabin-view'], test: 'test_cabin_snow.mjs'
  },
  {
    id: 'compositing', title: '双果冻与图层合成', series: 'Shader 延伸', tags: ['基础渲染'],
    question: '同样是半透明，逐块和整组淡出的交叠处为何不同？',
    page: 'shaders/basics/图层合成实验.html', doc: 'shaders/basics/渲染管线与图层合成.md',
    evidence: 'shaders/compositing', test: 'check_compositing.cjs'
  },
  {
    id: 'step', title: '压草与踩雪', series: 'W13', tags: ['地表交互', '形变'],
    question: '同一只鞋抬起后，草叶怎样回正，雪面怎样留印？',
    page: 'weather/interaction/压草与踩雪实验.html', doc: 'weather/interaction/压草与踩雪.md',
    evidence: 'weather/footstep', modules: ['footstep','step-grass','step-snow','step-print','step-shoe','step-view'], test: 'test_footstep.mjs'
  },
  {
    id: 'edges', title: '雪落在交界处', series: 'W11', tags: ['积雪'],
    question: '从树枝看到屋檐，半积雪时哪里最容易露出破绽？',
    page: 'weather/accumulation/积雪交界实验.html', doc: 'weather/accumulation/天气与地表记忆.md#8-半积雪时怎样复查',
    evidence: 'weather/surface-memory', test: 'test_snow_edges.cjs'
  },
  {
    id: 'wind', title: '风向对照', series: 'W01', tags: ['风'],
    question: '风向反转时，叶子的位置和草尖的倾斜怎样变化？',
    page: 'weather/atmosphere/风向对照实验.html', doc: 'weather/atmosphere/看得见风吗.md',
    evidence: 'weather/wind', test: 'test_wind_direction.cjs'
  },
  {
    id: 'gust', title: '阵风经过草地', series: 'W02', tags: ['风'],
    question: '五根草依次弯下去，就能确定风在传播吗？',
    page: 'weather/atmosphere/阵风经过草地实验.html', doc: 'weather/atmosphere/阵风怎样经过草地.md',
    evidence: 'weather/gust', test: 'test_gust.cjs'
  },
  {
    id: 'daylight', title: '晴阴与昼夜', series: 'W03', tags: ['天光与雾'],
    question: '只看白墙与投影，怎样分辨云遮住太阳和天色变晚？',
    page: 'weather/atmosphere/晴阴与昼夜实验.html', doc: 'weather/atmosphere/晴阴与昼夜怎样区分.md',
    evidence: 'weather/daylight', test: 'test_daylight.cjs'
  },
  {
    id: 'fog', title: '雾与远近层次', series: 'W04', tags: ['天光与雾'],
    question: '让三棵树一起变淡，和按距离起雾有什么区别？',
    page: 'weather/atmosphere/雾与远近实验.html', doc: 'weather/atmosphere/雾与远近层次.md',
    evidence: 'weather/fog', test: 'test_fog.cjs'
  },
  {
    id: 'snowfield', title: '无痕雪原', series: 'W11', tags: ['积雪'],
    question: '没有树和房屋作参照，还能分清地势与雪厚吗？',
    page: 'weather/accumulation/雪地造型实验.html', doc: 'weather/accumulation/雪地本身的造型.md',
    evidence: 'weather/snowfield', modules: ['snowfield','snowfield-view','snow-powder'], test: 'test_snowfield.mjs'
  },
  {
    id: 'contact', title: '草根与柱脚', series: 'W11', tags: ['积雪', '风'],
    question: '反转风向，最高的雪坡会移到柱子的哪一侧？',
    page: 'weather/accumulation/根部积雪生成实验.html', doc: 'weather/accumulation/草根与柱脚的程序化积雪.md',
    evidence: 'weather/snow-contact', modules: ['snow-contact'], test: 'test_snow_contact.mjs'
  },
  {
    id: 'bench', title: '长椅遮挡', series: 'W11', tags: ['积雪'],
    question: '雪下到一半搬走长椅，原地应该留下多少雪？',
    page: 'weather/accumulation/积雪遮挡实验.html', doc: 'weather/accumulation/天气与地表记忆.md',
    evidence: 'weather/surface-memory', test: 'test_snow_cover.cjs'
  },
  {
    id: 'study', title: '雪后小院', series: 'W11', tags: ['选景参考', '积雪'],
    question: '对照作者原图与短片，从六个角度观察庭院积雪。',
    page: 'weather/accumulation/小院雪景选景.html', doc: 'weather/accumulation/草根与柱脚的程序化积雪.md#6-冬屋门口的雪怎样接起来',
    evidence: 'weather/snow-study', reference: true
  },
  {
    id: 'scenes', title: '小型雪景观摩', series: 'W11', tags: ['选景参考', '积雪'],
    question: '在作者的 Three.js 演示里比较院子、植被与角色。',
    page: 'weather/accumulation/小型雪景观摩.html', doc: 'weather/accumulation/草根与柱脚的程序化积雪.md#1-已经有哪些方案',
    evidence: 'weather/snow-scenes', reference: true
  }
];

function sourceFiles(item) {
  const dir = item.page.slice(0, item.page.lastIndexOf('/') + 1);
  const files = (item.modules || []).map(name => dir + name + '.mjs');
  files.push(item.page);
  for (const test of [item.test, item.extraTest]) if (test) files.push('../../tools/' + test);
  return files;
}

function evidenceFile(item) {
  return item.review || '../../evidence/game/' + item.evidence + '/manifest.json';
}
