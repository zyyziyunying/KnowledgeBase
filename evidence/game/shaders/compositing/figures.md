# 渲染管线与图层合成的配图和复查

[讲义](../../../../knowledge/game/shaders/渲染管线与图层合成.md)的图片取自仓库内的教学实验和手绘示意图。无外部游戏素材。图中的视觉顺序、框架层树、前景像素分别核对，不能相互替代。

## 浏览器

在能加载 Playwright 的 Node 环境中，按浏览器测试约定启动一个临时 Chrome，将启动器给出的地址设为环境变量 `BROWSER_CDP`。从仓库根目录运行 [WebGL 复查脚本](../../../../tools/check_compositing.cjs)。默认只检查，加 `--figures` 会覆盖三张 PNG。结束后关闭临时浏览器。

```sh
node tools/check_compositing.cjs
node tools/check_compositing.cjs --figures
```

- [原实验分步图](../../../../knowledge/game/shaders/assets/compositing/frame.png)取自[四格实验](../../../../knowledge/game/shaders/果冻按压实验.html)固定按压时的 D 格。脚本先在正常运行时记录 WebGL 调用与深度、混合状态，检查开关和 SVG 圆数。为排图单独隐藏文字，第一幅跳过主体绘制并关触点，第二幅恢复主体，第三幅恢复触点。三幅是对照截图，不代表设备内部缓冲区快照。
- [中间画面](../../../../knowledge/game/shaders/assets/compositing/middle.png)与[最终结果](../../../../knowledge/game/shaders/assets/compositing/result.png)截自[合成实验](../../../../knowledge/game/shaders/图层合成实验.html)第 2 和第 3 步。输入为 50% 不透明度、48% 间距、桃色先画，取样点在画布中心附近。白圈和棋盘是网页元素，不进入读数。
- 本次离线 Chrome 检查在交叠点读到 191 和 128，满值 255。脚本验证逐步画面、换序前后的预乘 RGBA、分开、单块、背景切换、不透明度端点和中间值、375 像素视口与键盘取样。还模拟了 WebGL 2 不可用的情况，确认页面会停用交互并保留讲义入口。8 位 Alpha 允许 1 个单位的舍入差。截图受字体、设备缩放和图形实现影响，不对重绘结果逐字节断言。

## Flutter

[三种包法示意图](../../../../knowledge/game/shaders/assets/compositing/flutter.svg)是手工编写的 SVG。数字取自[可执行测试](../../../../tools/compositing_test.dart)。安装 Flutter SDK 后，在含有 flutter_test 依赖的空 Flutter 工程里，将该文件复制为 `test/compositing_test.dart`，运行以下命令。

```sh
flutter pub get
flutter test --no-pub test/compositing_test.dart -r expanded
```

本次在 Flutter 3.47.8（`737ba8f885dc774b53b442759999a312c9461e4e`）的 flutter_test 环境运行。两矩形在 x 方向分别覆盖 10 至 60 和 40 至 90，y 方向覆盖 5 至 35。取样避开了抗锯齿边缘。颜色顺序固定为桃色在下，薄荷色在上。

| 透明背景上的 Widget 结构 | PictureLayer 数 | OpacityLayer 数 | 交叠点 (50, 20) 的 Alpha |
| --- | ---: | ---: | ---: |
| 直接画 | 1 | 0 | 255 |
| 分别包 | 2 | 2 | 192 |
| 整组包 | 1 | 1 | 128 |

Widget 测试只遍历指定重绘边界下的层树，使用 `toImage()` 读取这片区域。两个 Canvas 测试用 `PictureRecorder` 单独验证两种画法、交换顺序、纯色不透明底以及单块和空白区域。表中数值是测试观察，不要求所有 Flutter 版本生成同一结构。用于解释执行分支的[固定源码](manifest.json)是另一版本 Flutter 3.44.1。没有观测 Android 或 iOS 真机上的 pass、缓存、显存或帧耗时。

## 图片 SHA-256

- `flutter.svg`　`da622caf79f15519fe3fdc22560c159ed78817bddbbac5e96b7034dc547e317c`
- `frame.png`　`7fff1f337f2492b3d398121a16065121320f04c15b57fb5ac81ae77f5fa0cd3c`
- `middle.png`　`6126ac39058f7f5898546ab034c32618a285eff4509c817aa389fb32ec88c1f4`
- `result.png`　`665de29220d9493d8c8bc37c9118e31749ea0ff722583d33dab049df61ff6767`
