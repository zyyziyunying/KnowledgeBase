# 游戏 Shader 与实时视觉效果

本专题从玩家看见的效果出发，追踪实时着色所需的数据、渲染步骤与验证方法。引擎和游戏用作案例，具体项目的画质配置与设备预算留在项目内。

1. 在支持 WebGL 2 的浏览器中打开[水面着色实验](水面着色实验.html)，暂停并切换网格与法线。实验无需联网。
2. 读[游戏 Shader 入门 · 从水面到护盾](游戏Shader从水面到护盾.md)，对照实验、游戏制作分享和开源实现。
3. 复查[规范、版本与源码断言](../../../evidence/game/shaders/rendering/manifest.json)。
4. 打开[果冻按压实验](果冻按压实验.html)，跟着 [Shader 01 · 果冻按压与回弹](果冻按压与回弹.md)比较四种形变，复查[软体、材质与弹簧源码](../../../evidence/game/shaders/jelly/manifest.json)。
5. 读[渲染管线与图层合成](渲染管线与图层合成.md)，用[双果冻合成实验](图层合成实验.html)对照 Flutter 的绘制和分组。
6. 打开 [W01–W04 山谷联动实验](山谷天气联动实验.html)，读[实时天气系统第一阶段复审](实时天气系统第一阶段复审.md)，再从[当前计划](实时天气系统调研路线.md#当前计划)选一项独立对照。
7. 读 [W01 · 看得见风吗](看得见风吗.md)，打开[风向对照实验](风向对照实验.html)，复查[风与植被的制作资料和源码](../../../evidence/game/shaders/wind/manifest.json)。
8. 读 [W02 · 阵风怎样经过草地](阵风怎样经过草地.md)，用[五根草的对照实验](阵风经过草地实验.html)观察先后顺序，复查[阵风资料与源码](../../../evidence/game/shaders/gust/manifest.json)。
9. 读 [W03 · 晴阴与昼夜怎样区分](晴阴与昼夜怎样区分.md)，用[天光实验](晴阴与昼夜实验.html)对照白墙与投影，复查[游戏资料与云影源码](../../../evidence/game/shaders/daylight/manifest.json)。
10. 读 [W04 · 雾与远近层次](雾与远近层次.md)，用[三棵树的实验](雾与远近实验.html)比较轮廓反差，复查[游戏资料与雾效源码](../../../evidence/game/shaders/fog/manifest.json)。
11. 读 [W05 · 雪怎样落进场景](雪怎样落进场景.md)，用[山谷落雪实验](山谷落雪实验.html)对照单片轨迹和整场雪，复查[雨雪制作资料与源码](../../../evidence/game/shaders/snowfall/manifest.json)。
12. 读 [W11 · 天气与地表记忆](天气与地表记忆.md)，对照[长椅遮挡](积雪遮挡实验.html)和[积雪交界](积雪交界实验.html)，复查[制作资料与固定源码](../../../evidence/game/shaders/weather/manifest.json)。
13. 读 [W11 · 草根与柱脚的程序化积雪](草根与柱脚的程序化积雪.md)，用本地 HTTP 服务打开[三维接地实验](根部积雪生成实验.html)，对照[风向与草丛分布](草根与柱脚的程序化积雪.md#5-风和邻近物体怎样改变雪形)，复查 [Three.js 源码与造型依据](../../../evidence/game/shaders/snow-contact/manifest.json)。
14. 在[小型 Three.js 雪景观摩页](小型雪景观摩.html)切换作者原站演示，对照院子、草地、树根和角色，核查[项目版本及许可记录](../../../evidence/game/shaders/snow-scenes/manifest.json)。
15. 在[小院雪景选景手册](小院雪景选景.html)按部位对照作者原图、短片和引擎演示，查阅[来源与固定源码](../../../evidence/game/shaders/snow-study/manifest.json)。
16. 阅读[冬屋交界拆解](草根与柱脚的程序化积雪.md#6-冬屋门口的雪怎样接起来)，打开[冬屋积雪实验](冬屋积雪实验.html)，按部位对照岩石、草根、门廊和栅栏，再看[庭院雪面与交界](草根与柱脚的程序化积雪.md#d-庭院雪面与交界)。
17. 打开[无痕雪原](雪地造型实验.html)，对照[连续雪面的造型和沉降](雪地本身的造型.md)，[分开看地势与雪厚](雪地本身的造型.md#4-分开看地势与雪厚)，复查[造型依据](../../../evidence/game/shaders/snowfield/manifest.json)。
18. 读 [W13 · 压草与踩雪](压草与踩雪.md)，从[单次落脚](压草与踩雪实验.html)到[自由行走](自由行走实验.html)对照草叶回正与雪面留印，再看[2D 精灵与三维地表](压草与踩雪.md#7-二维精灵在三维地表上行走)，复查[游戏资料和源码](../../../evidence/game/shaders/footstep/manifest.json)。
19. 从[游戏调研路线](../ROADMAP.md)选择下一个 Shader 问题，查看实验步骤和完成标准。

入门篇维护通用流程，独立实验与验证方法按效果分篇维护。材质资产与贴图通道见[AI 原生游戏研发与自动化](../ai-game-development/README.md)，输入和形变状态见[游戏手感与交互反馈](../game-feel/README.md)。

返回[游戏](../README.md)。
