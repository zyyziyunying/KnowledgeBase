# 果冻实验配图复现

[讲义](../../../../knowledge/game/shaders/deformation/果冻按压与回弹.md)的六张静态图和一张动图均由[本仓库的实验](../../../../knowledge/game/shaders/deformation/果冻按压实验.html)生成。配图为原创教学材料，未单独授予再分发许可，未引入第三方图像或游戏截图。图片用于解释实验，不能用来证明参考作品的内部算法或运行性能。

## 生成方式

[制图脚本](../../../../tools/render_jelly_figures.cjs)在本地实验页面中调用 WebGL 渲染器，用同一套高度函数绘制中心截面，用固定回放计算位移。图中文字、引线和法线方向示意由脚本绘制。静态图的排版宽度为 840，输出宽度为 1260 像素。图中的标记按讲解需要显示或隐藏。

在仓库根目录使用已能加载 Playwright 的 Node 环境，按浏览器测试约定启动临时浏览器，把启动器返回的连接地址设为环境变量 `BROWSER_CDP`。生成 GIF 另需 FFmpeg。生成命令会覆盖对应的教学图，平时阅读讲义不依赖这些工具。

```sh
node tools/render_jelly_figures.cjs
node tools/render_jelly_figures.cjs --motion
```

- 四格对照取固定按压、36° 斜视。侧视截面取 D 格 82°。换灯图取 D 格正面、关闭花纹、灯位分别为 −48° 和 +48°。
- 材质图上排固定按压、粗糙度 0.08 和 0.85，下排取 500 毫秒、粗糙度 0.24，对照外皮开关。
- 动图取 D 格侧面，隐藏花纹，从 700 到 1850 毫秒每 10 毫秒绘一帧，以每秒 25 帧播放，结尾停留后循环。三种松手方式的静态图取 980 毫秒，截面纵向放大 1.1 倍。
- 位置图取 D 格固定按压，隐藏花纹，以相同缩放观察 0°、36°、82° 时中心点的投影。

## 文件校验

哈希对应当前输出。重新渲染时字体、GPU 实现和编码器差异可能改变文件字节，需同时检查轮廓、标注和时间轴读数。

| 文件 | SHA-256 |
| --- | --- |
| [comparison.png](../../../../knowledge/game/shaders/assets/jelly/comparison.png) | `c98db6c926bd66b743b5ee5f315d0aae07fbe2afff24700ceab8069dedb532bd` |
| [section.png](../../../../knowledge/game/shaders/assets/jelly/section.png) | `2e018d87af6aa7b5475360e4dfa730d120674b4373d9439d6a64890431fac027` |
| [light.png](../../../../knowledge/game/shaders/assets/jelly/light.png) | `d3b81f1e06a4616206cf7db03e2ae30cc3eeb70ccc7e5e216c50948cdd5d1e66` |
| [material.png](../../../../knowledge/game/shaders/assets/jelly/material.png) | `4d304625b892fe9c6cdcbb5ea79ae1bf53e1ea4d6095cdf042181bd25d212588` |
| [motion.gif](../../../../knowledge/game/shaders/assets/jelly/motion.gif) | `808b9a6012ba09f2e80c79ff2aff5787bbbb11f74e76347b2eea5830035e6e99` |
| [release.png](../../../../knowledge/game/shaders/assets/jelly/release.png) | `b14fdd68592a1a83d139e4ee56cafc86dd054d09ae7f6a74ddaf3c8e7b84073d` |
| [projectionView.png](../../../../knowledge/game/shaders/assets/jelly/projectionView.png) | `ab6fddfd04f32df93a31806fea2a234e1ae2b73f0f00f2b2e6b4808c52fadb55` |
