# 整图四足的可复查附件

[讲义](../../../../knowledge/game/scene-design/hybrid/整图四足.md) · [回放](../../../../knowledge/game/scene-design/hybrid/paws.html) · [外部来源](manifest.json) · [文件哈希](SHA256SUMS)

2026-12-22，以本仓库[自制图形](../../../../knowledge/game/scene-design/hybrid/whole-art.mjs)和[手工姿态表](../../../../knowledge/game/scene-design/hybrid/paws.mjs)在桌面 Chrome 的 Canvas 2D 输出，供本专题及其验证实验复用。未分发第三方游戏或论文图片。外部资料版权依各出版方。PNG 保留透明通道，WebP 仅供观察，换浏览器或编码器不保证字节一致。

| 附件 | 重现方法 |
| --- | --- |
| [前爪滑动](slide.png) | [三组图解](../../../../knowledge/game/scene-design/hybrid/paws.html?guide=1)第一组，Chrome 960×900 视口截取第一张图文卡。取 #53 和 #56，同一地面坐标画红线，抵消跟随镜头的移动 |
| [犬](dog.png)、[猫](cat.png) | 各选一次角色，点「完整原图 PNG」，2048×1120，五向各八张 |
| [#53](paws-53.webp)、[#90](paws-90.webp) | 默认犬、08:00、无风、单宠、距离加足标，定位抬落、跨界停步，点「同帧对照图」。上排中间是下排三项的共同基线 |
| [#410](paws-view-410.webp) | [跟随放大](../../../../knowledge/game/scene-design/hybrid/paws.html?i=410&view=zoom&grass=feet&contact=feet)，点「画面截取」 |
| [画廊预览](../../../../knowledge/game/previews/hybrid-paws.webp) | [双宠全院](../../../../knowledge/game/scene-design/hybrid/paws.html?i=317&two=1&grass=feet&view=wide&long=1&fur=flat&contact=feet)，点「画面截取」 |

「同帧对照图」统一使用手机构图，保留当前采样、播放方式和支撑面。按脚压草和足影两格单独使用该姿势的足标。可在[定时受阻](../../../../knowledge/game/scene-design/hybrid/paws.html?i=125&mode=timer)核对六格均为第 2 张原图。打开[跨界停步](../../../../knowledge/game/scene-design/hybrid/paws.html?i=90&local=1&marks=1&contact=feet&view=zoom)和[刚上石](../../../../knowledge/game/scene-design/hybrid/paws.html?i=157&local=1&marks=1&contact=feet&view=zoom)，青点应跟随整图爪底，红点应对准各自的足影中心。

默认「逐帧 JSON」可导出首只犬的 421 个样本。仪表与下载调用同一条轨迹。原图点位坐标和标记含义见讲义。进入此目录运行 `shasum -a 256 -c SHA256SUMS` 验证附件。在仓库根运行以下命令验证机制和来源。

```sh
node --test tools/test_whole_sprites.mjs tools/test_gallery.cjs
python3 tools/verify_evidence.py --online evidence/game/scene-design/whole-sprites/manifest.json
```
