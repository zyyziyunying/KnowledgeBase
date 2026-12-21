# 游戏 Shader 与实时视觉效果

从一帧画面出发，追踪顶点、片元、材质与图层合成。想按画面挑实验，打开[实时渲染实验画廊](../gallery.html)。本专题的三个页面均可在支持 WebGL 2 的浏览器里离线打开。

## 阅读顺序

| 先动手 | 再读原理 | 复查 |
| --- | --- | --- |
| ① 在[水面着色实验](basics/水面着色实验.html)暂停，切换网格和法线 | [从水面到护盾](basics/游戏Shader从水面到护盾.md) · 从几何、光照读到玩法提示 | [规范与源码](../../../evidence/game/shaders/rendering/manifest.json) |
| ② 在[四格果冻实验](deformation/果冻按压实验.html)固定按压，转到侧面 | [Shader 01 · 果冻按压与回弹](deformation/果冻按压与回弹.md) · 对照形变与材质 | [来源](../../../evidence/game/shaders/jelly/manifest.json) · [配图与测试](../../../evidence/game/shaders/jelly/figures.md) |
| ③ 在[双果冻实验](basics/图层合成实验.html)切换逐块与整组淡出 | [渲染管线与图层合成](basics/渲染管线与图层合成.md) · 从一帧画面追到 Flutter 重绘与纹理复用 | [来源](../../../evidence/game/shaders/compositing/manifest.json) · [配图与测试](../../../evidence/game/shaders/compositing/figures.md) |

## 按问题继续

- 基础流程和合成在 `basics/`，按压与回弹在 `deformation/`。材质识别、交互特效等后续问题沿用[游戏调研路线](../ROADMAP.md#材质研究)的 Shader 编号。
- 风、天光、降水和地表历史已独立为[实时天气系统](../weather/README.md)，按 W 编号检索。
- 触摸输入与局部形变见[游戏手感与交互反馈](../game-feel/README.md)，贴图和材质资产见[AI 原生游戏研发与自动化](../ai-game-development/README.md)。

返回[游戏](../README.md)。
