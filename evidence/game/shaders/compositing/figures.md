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
- 本次离线 Chrome 检查在交叠点读到 191 和 128，满值 255。脚本验证逐步画面、换序前后的预乘 RGBA、分开、单块、背景切换、不透明度端点和中间值、375 像素视口与键盘取样。还模拟了 WebGL 2 不可用的情况，确认页面会停用 WebGL 控件并保留讲义入口。8 位 Alpha 允许 1 个单位的舍入差。截图受字体、设备缩放和图形实现影响，不对重绘结果逐字节断言。

## Flutter

[三种包法示意图](../../../../knowledge/game/shaders/assets/compositing/flutter.svg)是手工编写的 SVG。数字取自[可执行测试](../../../../tools/compositing_test.dart)。测试和[真机入口](../../../../tools/compositing_profile.dart)共用同一份场景。安装 Flutter SDK 后，从仓库根目录运行下面的命令，在临时目录准备独立工程。

```sh
PROBE="$(mktemp -d)/jelly_probe"
flutter create --empty --no-pub --platforms=android,ios "$PROBE"
mkdir -p "$PROBE/test"
cp tools/compositing_test.dart tools/compositing_profile.dart "$PROBE/test/"
cd "$PROBE"
flutter pub get
dart analyze test
flutter test --no-pub test/compositing_test.dart -r expanded
```

本次在 Flutter 3.47.8（`737ba8f885dc774b53b442759999a312c9461e4e`）的 flutter_test 环境运行。两矩形在 x 方向分别覆盖 10 至 60 和 40 至 90，y 方向覆盖 5 至 35。取样避开了抗锯齿边缘。颜色顺序固定为桃色在下，薄荷色在上。

| 透明背景上的 Widget 结构 | PictureLayer 数 | OpacityLayer 数 | 交叠点 (50, 20) 的 Alpha |
| --- | ---: | ---: | ---: |
| 直接画 | 1 | 0 | 255 |
| 分别包 | 2 | 2 | 192 |
| 整组包 | 1 | 1 | 128 |

Widget 测试只遍历指定重绘边界下的层树，使用 `toImage()` 读取这片区域。两个 Canvas 测试用 `PictureRecorder` 单独验证两种画法、交换顺序、纯色不透明底以及单块和空白区域。表中数值是测试观察，不要求所有 Flutter 版本生成同一结构。用于解释执行分支的[固定源码](manifest.json)是另一版本 Flutter 3.44.1。没有观测 Android 或 iOS 真机上的 pass、缓存、显存或帧耗时。

### 只移动白圈

沿用上面的独立工程与 Flutter 3.47.8，确保[测试](../../../../tools/compositing_test.dart)和场景文件已同步。要单独复查这一轮，可按测试名筛选。

```sh
flutter test --no-pub test/compositing_test.dart -r expanded --plain-name '只移动白圈'
```

**先预测。** 若两个画笔每次一起录，移动四步就各调用四次。若能只沿用主体记录，预计主体为零次、白圈四次。三种包法的同帧像素应相同。用 [3.44.1 源码断言](manifest.json) 中的 `compositing-repaint` 追踪这条路径，再对照实际输出。

**控制变量。** `_moveRing` 每轮重新挂载。固定取样外框内是 160 × 96 的 Stack，两个 CustomPaint 都铺满。这里看默认的 `sync=false`，主体不监听触点。白圈半径 10、线宽 4，只监听 `ValueNotifier<Offset>`。圆心 y 固定为 52，F0 至 F4 的 x 依次为 40、60、80、100、120。首帧确认两个计数均为 1 后归零。每次改坐标后仅 `pump` 一次，16 ms 是测试时钟步长。只有内侧 RepaintBoundary 的位置不同。

**先计数，后取图。** 每档先看 `sample=false`，全程不取图。再用相同轨迹跑 `sample=true`，每帧先核对计数和层树，再在 `runAsync` 中用 `toImage(pixelRatio: 1)` 读预乘 RGBA，取完立即复查计数。两轮每帧的计数都相符。下面是四次移动的累计调用数。O 表示 OffsetLayer，P 表示 PictureLayer，括号内按绘制顺序列孩子。最外层 O 是三组共用的取样条件。

| 模式 | 主体 paint | 白圈 paint | F0 到 F4 的层树 | 记录内容 |
| --- | ---: | ---: | --- | --- |
| none 不加 | 4 | 4 | `O(P)` | 同一份 P 画主体和圈 |
| body 只包主体 | 0 | 4 | `O(O(P),P)` | 内侧 O 的 P 画主体，后一个 P 画圈 |
| group 包整组 | 4 | 4 | `O(O(P))` | 内侧 O 的 P 画主体和圈 |

`body` 还用 `same` 核对主体的 PictureLayer 对象身份。每个帧号都以 `none` 为基准，另两组分别比较全部 61,440 字节，五帧均相同。以下两点可直接核对控制台输出。

| 帧 | (30, 52) | (130, 52) |
| --- | --- | --- |
| F0 | [255, 255, 255, 255] | [237, 104, 126, 255] |
| F1、F2、F3 | [237, 104, 126, 255] | [237, 104, 126, 255] |
| F4 | [237, 104, 126, 255] | [255, 255, 255, 255] |

两个固定点不能证明中间三步都移动了。每帧另查当前右缘为白色、圆心为粉色，移动后查旧左缘恢复粉色。每步恰好走一个直径，旧右缘与新左缘重合，用那里检查残影会误判。

[前后对照图](../../../../knowledge/game/shaders/assets/compositing/repaint.svg)按两支画笔的坐标手绘，虚线、文字和记录色条为注解。[网页切换器](../../../../knowledge/game/shaders/图层合成实验.html#repaint)引用同图的 `#frames` 视图，`showPaintCounts` 展示上表读数。修改测试时同步复核图和读数。`check_compositing.cjs` 检查三档显示和窄屏布局，实际 paint 次数由 Flutter 测试验证。

#### 从通知复查图 5b

[图 5b](../../../../knowledge/game/shaders/assets/compositing/repaint-path.svg) 只跟 `body + sync=false` 的 F3 → F4。J、R3、R4 是示意图给 Picture 起的名字。四张新增路径图均为按 Flutter 3.44.1 固定源码绘制的 SVG，调用次数和像素另用 3.47.8 验证。下面各节的函数链接与 [manifest](manifest.json) 共用 revision。可在仓库根目录先运行 `python3 tools/verify_evidence.py evidence/game/shaders/compositing/manifest.json` 检查结构，联网复查命令见下节。换源码时先核实分支条件，更新路径图后重算文末哈希。

1. 打开 [JellyScene](../../../../tools/compositing_profile.dart)，由 `showFrame` 跟到 `_Ring` 的 `super(repaint: touch)`。沿 [attach](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/custom_paint.dart#L545-L550) 和 [markNeedsPaint](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L3326-L3351) 找到第一个已有的边界，再检查 [Widget 创建的渲染对象](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/widgets/basic.dart#L7662-L7664) 和 [isRepaintBoundary](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/proxy_box.dart#L3486-L3491)。另看[更换画笔的分支](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/custom_paint.dart#L450-L463)，核实本轮移动没有替换委托。
2. 在 [外框重画](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L142-L187) 与 [接回孩子](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L269-L292) 两处分别确认 `child` 指的是谁。对照[测试](../../../../tools/compositing_test.dart)的 `_moveRing`（`same(originalBody)` 查 PictureLayer）和 `_observeStep`（`identical(current, oldBody)` 查 Picture）。期望 F4 的主体沿用，移动记录 `after` 与 `before` 不同。
3. 取样从 [RenderRepaintBoundary.toImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/proxy_box.dart#L3552-L3556) 追到 [OffsetLayer._createSceneForImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/layer.dart#L1519-L1525) 及 [toImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/layer.dart#L1546-L1559)。单独的 `buildScene` 解释了为什么正常组装计数只看无截图轮。探针仅包住 `pump`，原生取图的成本不计入本轮。

### 真机 profile 和帧捕获

[第 6 节](../../../../knowledge/game/shaders/渲染管线与图层合成.md#6-主体没再调用-paintgpu-还要画它吗)只问同一个问题。主体 paint 为零的这一步，旧白圈下的粉色是怎样得到的？

**先写预测，再开工具。** 三档都应看到 F3 → F4 的同一对颜色变化。若局部更新可用且历史缓冲允许，`body` 可能只需要覆盖两圈附近的区域。`none`、`group` 的主体与圈在同一份绘制记录里，更新范围可能更大。若三组都走全帧路径，GPU 工作可能很接近。不能预填哪组更快。

**已复核的部分。** 本节初次复查时 Flutter 3.47.8 下六项测试通过。新增测试驱动 `JellyLoop` 走完一圈，统计函数用构造的 FrameTiming 检查分位数和计数，合成数据不用于估计真机性能。三档 Android arm64 profile AOT 都已编译，iOS 只验证了 `body` 的配置生成。没有在移动真机安装、计时或抓帧。下面是复查方案。

[前后图](../../../../knowledge/game/shaders/assets/compositing/raster.svg)按 `JellyScene` 坐标绘制，[网页](../../../../knowledge/game/shaders/图层合成实验.html#pixels)切换同一 SVG 的 `#f3`、`#f4` 视图。A、B 为画面局部坐标，黑色注解不进取样。三组的原始 RGBA 均为下表读数。

| 帧号 | 圆心 | A (90, 52) | B (130, 52) |
| --- | --- | --- | --- |
| F3 | (100, 52) | [255, 255, 255, 255] | [237, 104, 126, 255] |
| F4 | (120, 52) | [237, 104, 126, 255] | [255, 255, 255, 255] |

#### 第一轮只计时

在上面的独立工程里用 `flutter --version` 和 `flutter devices` 记录 SDK、引擎提交和真机目标。为复核固定源码可选 3.44.1，并用该 SDK 新建工程。使用其他版本需重新核对后端路径。把下方的设备 ID 换成真机 ID，每次看到 `n=600` 后按 q 停止，再跑下一档。iOS 需先在 Runner 配好开发签名。

```sh
DEVICE='真机 ID'
ENTRY=test/compositing_profile.dart
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=MODE=none
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=MODE=body
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=MODE=group
```

- 核对启动行的档位、`profile=true`、`capture=false`。另从启动日志或工具确认实际渲染器和图形 API，未确认就记未知。固定设备、方向、刷新率、DPR、电源和温度条件。每档独立启动至少三轮，轮换起始档，保持前台，不录屏、不取图、不开 GPU 捕获或增强追踪。
- [入口](../../../../tools/compositing_profile.dart)每个 Ticker 回调推进一格。F0 → F1 → F2 → F3 → F4 → F0 循环，复位这一步也计时。这里的 F4 表示轨迹位置，与引擎帧编号不同。跳过前 120 条帧报告，取随后 600 条，一次打印帧号范围、build 和 raster 各自的 p50、p95（微秒，升序第 300、570 项）以及窗口内 Picture、Layer 缓存计数各自的最大值。切后台或受系统弹窗干扰时重跑。启动开销另采。
- [FrameTiming](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/platform_dispatcher.dart#L2199-L2259) 的 build 区间包括提交前的框架工作，raster 区间反映光栅线程的时间。两者都不能直接读出 GPU 执行时间。缓存数字是整帧统计，既不能定位果冻，也不计命中次数。需要对齐异常帧时，另用 [DevTools Performance](https://docs.flutter.dev/tools/devtools/performance) 看时间线，保留捕获与普通计时的区别。[Flutter 构建模式](https://docs.flutter.dev/testing/build-modes)

#### 第二轮单独抓帧

保持同一工程、同一设备和后端，每次只换 `MODE`。下面先抓 `body`，再对另两档重复。启用 `CAPTURE=true` 后只跑轨迹，不汇总耗时。预热后连续抓相邻帧，工具只支持单帧时多抓几次，按圆心选出 F4。没抓到相邻帧就不声称看到了跨帧复用。

**iOS / Metal。** 在同一终端和工程中生成供 Xcode 使用的配置。

```sh
flutter build ios --config-only --profile --no-codesign --no-pub -t "$ENTRY" --dart-define=MODE=body --dart-define=CAPTURE=true
```

用 Xcode 打开 `ios/Runner.xcworkspace`，选择已签名的 Runner 和物理设备。在 Edit Scheme → Run 中将 Build Configuration 设为 Profile，在 Options 的 GPU Frame Capture 选择 Metal。运行后核对启动行的 `MODE`、`profile=true`、`capture=true`。在调试栏点击 Capture GPU Frame，保存 GPU Trace。若开发签名或工具限制导致无法附加，记录缺口。参考固定版 [Xcode GPU 捕获设置](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/docs/engine/impeller/docs/xcode_frame_capture.md#L71-L85)，只借用捕获选项，工程使用这里的 Runner。

**Android / Vulkan 或 GLES。** 按[固定版 RenderDoc Android 指南](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/docs/engine/impeller/docs/renderdoc_frame_capture.md#L50-L70)，用可调试包检查命令。它与上述 profile 包的构建模式不同，不能用它衡量 profile 耗时，也不能直接认定两者命令完全相同。

```sh
flutter run --debug -d "$DEVICE" -t "$ENTRY" --dart-define=MODE=body --dart-define=CAPTURE=true
```

确认应用运行后按 q 退出。在支持目标 API 的 RenderDoc 中连接已授权的 Android 真机，选择 Android 上下文，在 Launch Application 的 Executable Path 选择刚安装的实验包，Launch 后触发帧捕获，保存 `.rdc`。每次重装后重新核对启动日志和图形 API。RenderDoc 重新启动进程时不能假设继承了 Flutter CLI 的引擎开关。若后端改变，单列该次观察。

#### 如何判断 A 点从哪里来

1. 在最终颜色附件上找圆心。全屏无额外变换时，先将局部坐标加上居中偏移，再乘 DPR。中间目标需要按实际 viewport、偏移和坐标原点换算。先对齐轮廓和白圈，不要求真机颜色管理、抗锯齿和测试 RGBA 逐字节相同。
2. 从 A 点最后一次写入反查。工具支持像素历史时先看写入事件，否则逐步回放并比较颜色附件。若最后是 blit 或 resolve，继续回查源附件的生产者。记录目标尺寸、裁剪框、绘制前后内容、实际绑定的几何和纹理、复制范围与 pass。裁剪框只能给出范围约束，不能当片元执行数。
3. 若找到覆盖 A 的粉色几何，核对顶点、变换、颜色常量和输出。可找 `Solid Fill` 标签，但还要确认形状与位置。若命令采样纹理，查它是否含整个主体、是否也含新白圈、何时写入。只看到资源名相同或纹理地址相同，无法排除资源被重新写入。
4. 在支持这套缓存的引擎中，[命中事件](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/display_list_layer.cc#L116-L134)若能与主体对应，再结合跨帧图像内容、生成与取样证据判断。单个 `raster cache hit`、缓存计数上涨或一张截图都不足以归因。没有证据就填「未知」。GPU 时间另取工具支持的 GPU 时间戳或计数器，并记录测量范围。
5. 每次留一行记录，包含版本、设备和图形 API、构建模式、档位、轮次、帧号与轨迹位置、计时分位数或捕获文件及事件编号、A 点来源、裁剪与复制范围、仍未知的项。计时和抓帧分行保存。原始设备数据留在实验环境。

固定源码用 [manifest](manifest.json) 中的 `compositing-raster`、`compositing-raster-cache`、`compositing-solid-fill`、`compositing-partial-copy` 和 `compositing-measurement` 复核。尤其对照 [DiffChildren](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/container_layer.cc#L67-L103) 怎样处理旧区域和新孩子、[AddLayerBounds](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/diff_context.cc#L172-L189) 怎样添加新范围，以及 [Metal 表面](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/gpu/gpu_surface_metal_impeller.mm#L128-L207) 怎样累积各缓冲区的变化。回到仓库根目录，用以下命令单独复核本专题。

```sh
python3 tools/verify_evidence.py --online evidence/game/shaders/compositing/manifest.json
```

#### 从帧画布复查图 6b

[图 6b](../../../../knowledge/game/shaders/assets/compositing/raster-path.svg) 的入口是第 5 节保留下来的主体。先核对左列的路径，再把右列当成启用 flow RasterCache 时的分支单独检查。

- 从 [addRetained 与 addPicture](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/compositing/scene_builder.cc#L228-L253) 到 [Surface 开关的调用点](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/rasterizer.cc#L781-L790)，核对 [Preroll 上下文](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/layer_tree.cc#L43-L61) 和 [Paint 上下文](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/layer_tree.cc#L112-L144) 中的缓存指针。沿 [PrerollChildren](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/container_layer.cc#L121-L149)、[PaintChildren](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/container_layer.cc#L169-L188)、[needs_painting](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/layer.h#L218-L231) 及 [DisplayListLayer::Paint](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/display_list_layer.cc#L109-L135) 分开记下遍历、跳过、命中返回、指令回放的判断。
- 对比 [PictureRecorder](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture_recorder.cc#L28-L43) 的 `prepare_rtree=true` 和 [SurfaceFrame 的帧记录器](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/surface_frame.cc#L39-L49) 的 `false`。核对 [Metal 表面提交](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/gpu/gpu_surface_metal_impeller.mm#L149-L183)、[嵌套列表分发](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L813-L832) 和 [Dispatch](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/display_list.cc#L194-L208) 中的索引、透视、空范围和整表覆盖条件。抓帧里若仍见粉色圆角矩形，沿 [drawRoundRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L568-L572) → [DrawRoundRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L952-L969) 复查。层相交不能单独证明高光那一笔执行过。
- 右列先读 [AutoCache](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/cacheable_layer.cc#L10-L36) 的编译开关及指针判断，再看 [PrerollSetup 和 Finalize](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/display_list_raster_cache_item.cc#L74-L125)、[后端选择](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/benchmarking/dl_complexity.cc#L25-L44)和[朴素评分器](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/benchmarking/dl_complexity.h#L36-L47)。后者用 `op_count(true) > 5` 判断，不能把该阈值套给其他评分器或当成 Dart 画笔调用数。用 [MarkSeen](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/raster_cache.cc#L144-L155) 和 `access_threshold()` 的比较核对访问资格，不把经过的帧数当命中数。
- 沿 [TryToRasterCache](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/layer_tree.cc#L67-L91) → [TryToPrepareRasterCache](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/display_list_raster_cache_item.cc#L147-L178) → [UpdateCacheEntry](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/raster_cache.cc#L118-L141) 查看祖先状态、生成额度和 `!entry.image`。按同一缓存键、帧序号与目标，对齐 `Rasterize` 和 [Draw](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/raster_cache.cc#L176-L193)。若当帧既写又读，标为当帧生成并使用。只有看到更早生产且中间未重写，才能记录跨帧复用。无法追到生产者时保留未知。

### 同机 F4 验证

[第 7 节](../../../../knowledge/game/shaders/渲染管线与图层合成.md#7-拆出白圈后f4-实际写入的范围缩小了吗)沿用三档和同一条轨迹。先预计三组变色位置相同。若能局部更新，`body` 的损伤框有机会小于另外两组。检查平台入口后再决定设备上应该寻找什么证据。

#### 复查像素和反例

进入上面的独立工程，保持两个 Dart 文件同步。用 `PRINT_DIFF` 额外输出图 7 的逐行坐标。

```sh
flutter test --no-pub test/compositing_test.dart -r expanded --dart-define=PRINT_DIFF=true --plain-name '只移动白圈'
```

[测试](../../../../tools/compositing_test.dart)的 `_checkDamage` 使用每档取样轮已经读回的 F2、F3、F4，不额外取图或推进帧。`_diff` 对每个位置的四个预乘 RGBA 字节做相等比较，任一通道不同就计一个像素，包含抗锯齿边缘。坐标原点在左上，矩形用 `[左, 右) × [上, 下)` 表示。Flutter 3.47.8 下三组输出相同。

| 复查项 | 结果 |
| --- | --- |
| F3 → F4 变色数和外接框 | 574，`[88,132) × [40,64)` |
| F2 → F3 变色外接框 | `[68,112) × [40,64)` |
| 两框的最小外接矩形 | `[68,132) × [40,64)` |
| `remaining=0/262/0` | F4 小框贴回 F3、贴回 F2、F4 大框贴回 F2 后，分别还有多少像素与完整 F4 不同 |

`remaining` 每次从旧图的独立副本开始，逐行覆盖指定范围，再与 F4 全图比较。这里人为指定了底图和修补框，没有读到手机正在使用的缓冲区，也没有运行 C++ 损伤计算。[图 7](../../../../knowledge/game/shaders/assets/compositing/damage.svg) 的 `difference`、`residue` 路径分别取自 `body` 输出的 `F3-F4 mask`、`stale mask`，每段从 x 起点到终点，线宽 1，放在行中心。粉色底和白圈为局部示意。[切换器](../../../../knowledge/game/shaders/图层合成实验.html#damage)回放三种结果。换引擎时重查边缘读数，精确计数只记录本轮观察。

**哪些值由测试锁定。** `_checkDamage` 精确断言前两次差分框、合并框、`from3 == 0` 和 `repaired == 0`，对 `delta.count` 检查 `0 < count < 1056`，对 `from2` 检查大于零。要复核图中的 574 和 262，需在三条 `F3-F4=` 日志中逐条检查 `count` 与 `remaining` 中间项。若版本变更后测试仍通过但数字不同，重新核对遮罩、图注和网页回放。

#### 固定源码复查顺序

按 [manifest](manifest.json) 的 `compositing-damage-bounds`、`compositing-damage-platform`、`compositing-damage-clip` 核对 3.44.1。下面先判定能否进入，再读条件分支。不要默认 3.47.8、其他嵌入器或 Skia 路径相同。

1. **看表面能力。** [Vulkan 两个建帧分支](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/gpu/gpu_surface_vulkan_impeller.cc#L131-L143)分别使用空初始化和[只开启读回](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/gpu/gpu_surface_vulkan_impeller.cc#L272-L281)，沿用 [FramebufferInfo](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/surface_frame.h#L33-L61) 的 `supports_partial_repaint=false`。[GL 表面](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/gpu/gpu_surface_gl_impeller.cc#L128-L135) 询问委托，[Android Impeller 委托](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/platform/android/android_surface_gl_impeller.cc#L135-L141) 返回关闭。此时 [DrawToSurfaceUnsafe](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/rasterizer.cc#L758-L799) 不创建 FrameDamage，不能把缺失的矩形记成面积零。
2. **再查 iOS。** [FlutterEngine](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/platform/darwin/ios/framework/Source/FlutterEngine.mm#L891-L907) 创建 PlatformViewIOS 和 Rasterizer。[Shell::Setup](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/shell.cc#L874-L881) 安装 [IOSExternalViewEmbedder](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/platform/darwin/ios/platform_view_ios.mm#L130-L133)，与这帧有没有放 UIKit 控件分开判断。它的 [SupportsDynamicThreadMerging](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/platform/darwin/ios/ios_external_view_embedder.mm#L99-L102) 返回 false，[Rasterizer::Setup](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/rasterizer.cc#L94-L104) 不建立合并器。因此在该标准初始化路径下，即使 Metal 表面支持局部更新，`external_view_embedder_ && (!raster_thread_merger_ || raster_thread_merger_->IsMerged())` 也成立。没有传入上一棵树，[ComputeClipRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/compositor_context.cc#L13-L43) 按全帧标脏。前后尺寸不同也按全帧处理。
3. **仅在能比较层树时估算局部范围。** [drawCircle](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L1196-L1214) 从半径算边界，[AdjustBoundsForPaint](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L1782-L1809) 扩入描边。结合上文的 DiffChildren、AddLayerBounds 和 [AddDamage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/diff_context.cc#L230-L239)，跟踪未匹配的旧范围和新范围。[ComputeDamage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/diff_context.cc#L104-L137) 额外考虑历史和读回，向外取整、限制到帧内并按要求对齐。可对照[上游 ClipAlignment 测试](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/diff_context_unittests.cc#L10-L33)手算，水平对齐 8 时区间 [30,50) 扩到 [24,56)。本轮只读了该上游测试。
4. **判断局部框是否留下。** 对有裁剪框且帧尺寸为正的 Impeller 路径，[ShouldPerformPartialRepaint](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/compositor_context.cc#L210-L225) 排除整帧后，检查宽比或高比至少一个不超过 0.7。分母是整帧对应边长，不能拿 160 × 96 取样框当屏幕，也不比较面积比例。比如宽高各占 80% 时面积只有 64%，仍会退回全帧。[放弃裁剪](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/compositor_context.cc#L120-L133)时，[Reset](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/compositor_context.h#L78-L95) 让 GetBufferDamage 不再提供矩形，保留帧损伤。Metal 收到显式空矩形又是另一种情况，可[跳过绘制准备呈现](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/gpu/gpu_surface_metal_impeller.mm#L166-L183)。
5. **查命令。** 保留局部框时，[PaintLayerTreeImpeller](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/compositor_context.cc#L183-L197) 先设 ClipRect。[clipRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L424-L431) 转入 [ClipGeometry](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L1097-L1134)。[矩形裁剪](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/entity_pass_clip_stack.cc#L152-L184) 可能只需更新裁剪状态，找不到独立的裁剪 draw 也合理。[SetClipScissor](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L87-L102) 按当前 pass 偏移换算，向外取整并限制到目标内，再由 [RenderPassMTL](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/renderer/backend/metal/render_pass_mtl.mm#L283-L286) 和 [PassBindingsCacheMTL](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/renderer/backend/metal/pass_bindings_cache_mtl.mm#L138-L150) 设置 scissor。另查[颜色附件的清除和多重采样解析](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/renderer/backend/metal/surface_mtl.mm#L74-L88)以及[呈现前的复制矩形](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/renderer/backend/metal/surface_mtl.mm#L229-L248)，不可把一次 draw 的 scissor 套到这些操作上。

**用[图 7b](../../../../knowledge/game/shaders/assets/compositing/damage-path.svg)复查第 3 步。** 只在允许比较前后树的条件下跟这条分支。图左的 Android 和 iOS 框分别给出两种标准路径在不同位置退出的实例。图右以本例正尺寸帧、存在根层为前提。

- 沿 [TransformLayer::Diff](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/transform_layer.cc#L20-L32) 检查祖先变换。读 [DiffChildren](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/container_layer.cc#L47-L103) 的首尾匹配、旧区域和新孩子三段。接回同一层，且没有读回和纹理层时，核对 `AddExistingPaintRegion`、`PreservePaintRegion`。再查 [AddLayerBounds](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/diff_context.cc#L172-L189) 的 `IsSubtreeDirty()`，区分保存范围与计入损伤。
- 对重新录制的 Picture，检查 [IsReplacing、Compare](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/display_list_layer.cc#L31-L94) 中的偏移、实例、操作数、字节数、边界以及[允许深度比较的上限](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/display_list_layer.h#L18-L22)，最后跟到 [Equals](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/display_list.cc#L466-L479) 的 `CompareOps`。`body + sync=true` 仅提供画法相同的新 Picture 这个例子。测试未读取引擎比较结果，也未对同步通知组执行 `_checkDamage`。
- 返回 [ComputeClipRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/compositor_context.cc#L13-L43)，确认给后续判断的是 `buffer_damage`。在 [ScopedFrame::Raster](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/compositor_context.cc#L120-L133) 对照 [Reset](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/compositor_context.h#L79-L94)、[提交字段](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/rasterizer.cc#L795-L811) 及 [Metal 表面处理空矩形](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/gpu/gpu_surface_metal_impeller.mm#L149-L173)。未建对象、未传矩形、传空矩形要分开记录。

#### 真机如何判定缩小

- 复用[第一轮计时](#第一轮只计时)和[第二轮抓帧](#第二轮单独抓帧)。固定同一台手机、同一 SDK 与后端、同一模式、方向、DPR 和目标尺寸。每档预热后抓多轮，定位从 (100, 52) 到 (120, 52) 的相邻提交，排除 F4 → F0 的回跳。用连续捕获确认该 drawable 上次出现在哪一帧。不能确定历史时记未知，不假设一定是 F2 或 F3。
- 若能调试相同 revision 的本地引擎，在上述 Rasterizer 和 ScopedFrame 分支另跑一次，按视图和提交序号记录 `supports_partial_repaint`、`force_full_repaint`、`existing_damage`、计算后的两个 damage、最终 clip 及提交的 buffer_damage。区分未计算、无值、空矩形、全帧和局部矩形。不要把断点这轮用于计时。
- 用同一目标的像素坐标，分别记主体和圈的绘制、颜色附件的清除与 resolve、到待显示图像的复制。记录每步的事件号、源和目标、viewport、scissor、读写掩码、目标矩形。抽查旧圈边 (90,52)、新圈边 (130,52)、更早圈边 (70,52) 和远处高光 (44,22)。回放同色写入时也查像素历史。几个点只能验证具体事件。
- 对每个目标和每个 F4 单列一行。能逐像素确认写入时，取同一目标全部相关事件的写入位置并集，重叠只算一次，再比较 `body` 与 `none`、`group` 的面积和范围。仅能确认 blit 目的矩形缩小时，结论只写「该次复制范围缩小」。只有裁剪框、画面差分或时间时，实际写入范围填「未知」。命令层覆盖也不能直接换算为芯片写回的字节数。
- 本轮没有 Android 或 iOS 真机捕获。三档的实际写入区域、附件带宽和耗时差均待测。

### 重绘边界的成本对照

[第 8 节](../../../../knowledge/game/shaders/渲染管线与图层合成.md#8-仍然画整帧给主体包重绘边界省了什么)把第 5 节的三档各跑两次。预测只通知白圈时，`body` 能跳过主体录制，但仍需提交新场景。若两支画笔同帧收到通知，`body` 可能要分别开录和收尾，其他两档仍共用画布。先检验调用，再另测时间。

#### 对齐录制和组装

在[独立工程](#flutter)中运行[只移动白圈](#只移动白圈)的测试命令，两种通知设置都会执行。`sync=false` 是原对照，`sync=true` 让主体也监听同一个触点。没有改画法、尺寸、层树形状或轨迹。每个设置都重新挂载，首帧确认两支画笔各画一次后清零。以下是 Flutter 3.47.8 的观察。

| 通知 | 模式 | 主体 / 白圈 paint | 新录制器 | addPicture | 内侧 addRetained | 内侧 pushOffset 传旧层 | SceneBuilder.build |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 只通知白圈 | none | 4 / 4 | 4 | 4 | — | — | 4 |
| 只通知白圈 | body | 0 / 4 | 4 | 4 | 4 | 0 | 4 |
| 只通知白圈 | group | 4 / 4 | 4 | 4 | 0 | 4 | 4 |
| 也通知主体 | none | 4 / 4 | 4 | 4 | — | — | 4 |
| 也通知主体 | body | 4 / 4 | 8 | 8 | 0 | 4 | 4 |
| 也通知主体 | group | 4 / 4 | 4 | 4 | 0 | 4 | 4 |

- [测试](../../../../tools/compositing_test.dart)的 `_RecordingBinding` 使用 [RendererBinding 的测试接口](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/binding.dart#L374-L397)。只在 `sample=false` 的 F1 至 F4 的 pump 内计数。创建真实录制器，`_RecordingBuilder` 转发本例用到的操作，未覆盖的命令会让测试失败。录制器、addPicture、build 统计整个最小测试视图。测试核对 addPicture 收到的正是层树里的新 Picture。本例两列相同，不推广成接口的一一对应关系。
- `_observeStep` 每一步都保存变化前的对象引用。只针对额外边界上一次的 EngineLayer 检查 `innerRetained` 和 `innerOldLayer`，表中数字为四次布尔判断为真的步数。破折号表示没有内侧边界。固定外框和宿主不计入这两列。内侧 OffsetLayer 对象始终相同。只有 `body + sync=false` 保留了其原来的 Picture 和引擎层句柄。包含移动白圈的 Picture 每步都换。
- `sample=true` 关闭这些计数，另跑同一轨迹取图。六种设置都用 `none + sync=false` 的对应帧作基准，F0 至 F4 逐字节一致。第 7 节的差分只需在默认三组运行。图中的「三笔」按[画笔代码](../../../../tools/compositing_profile.dart)中的 drawRRect、drawOval、drawCircle 计算，不含 Canvas 状态操作，也没有数 GPU 命令。
- [图 8](../../../../knowledge/game/shaders/assets/compositing/record.svg)手绘单步的两条路径。[网页](../../../../knowledge/game/shaders/图层合成实验.html#record)的 `showRecording` 回放四步总数，`checkRecording` 检查两档切换和恢复。手绘示意、调用统计与 profile 时间分开使用。

#### 源码和提交边界

固定版 3.44.1 对应 [manifest](manifest.json) 的 `compositing-record-work`、`compositing-retain-work`、`compositing-submit-work`。在第 8 节各函数之间可继续查三处。

1. [flushPaint 和 compositeFrame](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/binding.dart#L642-L652) 分开执行。[buildScene](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/layer.dart#L1118-L1130) 先更新标记，再[逐个处理孩子](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/layer.dart#L1369-L1375)。[保留子树](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/layer.dart#L696-L715)可以跳过其内部的 addToScene，仍有标记遍历和连接成本。传 oldLayer 时，[_NativeSceneBuilder](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/compositing.dart#L672-L685) 返回新的句柄，原生 [AssignOldLayer](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/layer.h#L132-L141) 关联原始层 ID。由此不能推算显存分配。
2. [原生 render 入口](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/window/platform_configuration.cc#L532-L539) 转给 [RuntimeController](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/runtime/runtime_controller.cc#L413-L425)，[Scene::takeLayerTree](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/compositing/scene.cc#L121-L133) 用根层和尺寸生成层树。[Engine::Render](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/engine.cc#L510-L523) 转交 Animator。[EndFrame](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/animator.cc#L121-L155) 把任务交给队列，成功且为首项时通知 [Shell](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/shell.cc#L1401-L1414)。因此 build 次数、唤醒 raster 的次数、用户看到的帧数不能互相替换。
3. [Rasterizer::Draw](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/rasterizer.cc#L246-L267) 消费任务。对仍要画的区域，[PrerollChildren](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/container_layer.cc#L122-L148) 和 [PaintChildren](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/container_layer.cc#L169-L188) 仍有遍历和判断。实际抵达 GPU 的工作沿用第 6、7 节的捕获方法核对。

**用[图 8b](../../../../knowledge/game/shaders/assets/compositing/record-path.svg)回查同一次 F4。** 在无取样轮的输出里分别找下列两行。`innerRetained` 与 `innerOldLayer` 是旧句柄是否出现在对应操作中的布尔值，不统计宿主。

```text
body sync=false F4 recorders=1 addPicture=1 innerRetained=true innerOldLayer=false build=1
body sync=true F4 recorders=2 addPicture=2 innerRetained=false innerOldLayer=true build=1
```

1. 对照 [flushPaint](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L1315-L1333) 的 `b.depth - a.depth`，再核对 [_paintWithContext](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L3564-L3568) 清理标记的时机。用 [_compositeChild](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L269-L292) 复查父级接回时是否还要重录。日志记录调用与对象，先后因果由固定源码解释。
2. 左列查 [addRetained](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/layer.dart#L696-L715)，右列查 [pushOffset](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/layer.dart#L1497-L1511) 及[原生关联](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/compositing/scene_builder.cc#L58-L70)。把 [original_layer_id_](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/layer.h#L132-L141)、[新记录的 unique_id](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/display_list.cc#L48-L56) 和[缓存项 ID](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/display_list_raster_cache_item.cc#L52-L63) 分开。对照 [RasterCacheKey](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/raster_cache_key.h#L78-L112) 的矩阵平移清零、键相等条件和 [Draw 查找](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/raster_cache.cc#L176-L193)。`Equals` 成立不保证旧键命中。
3. 从 [Animator::Render](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/animator.cc#L188-L211) 到 [EndFrame](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/animator.cc#L121-L155) 核对按视图登记、提交成功且为队首的条件，再看 [Shell](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/shell.cc#L1401-L1416) 和 [Rasterizer::Draw](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/rasterizer.cc#L246-L269)。图下半部只画正常提交，未统计引擎重试或实际呈现。

#### 六组 profile 复查

沿用[第一轮只计时](#第一轮只计时)的独立工程和设备条件。测试绑定不进真机入口，profile 下画笔计数也关闭。每次仅运行一条，核对启动行中的 MODE、syncBody、profile=true、capture=false。收到 `n=600` 汇总后按 q 停止。默认跳过前 120 条，统计随后 600 条，包含 F4 回到 F0 的复位步。

```sh
DEVICE='真机 ID'
ENTRY=test/compositing_profile.dart
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=MODE=none  --dart-define=SYNC_BODY=false
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=MODE=body  --dart-define=SYNC_BODY=false
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=MODE=group --dart-define=SYNC_BODY=false
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=MODE=none  --dart-define=SYNC_BODY=true
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=MODE=body  --dart-define=SYNC_BODY=true
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=MODE=group --dart-define=SYNC_BODY=true
```

1. 在同一台手机、相同版本与后端轮换顺序，至少三轮。每次记录档位、通知开关、帧号范围、build 与 raster 的 p50/p95（微秒）和异常情况。启动另算。计时轮不启用额外追踪或抓帧。
2. 在同一通知设置内比较 `body − none`，分别看 build 和 raster 的重复差值，`group` 用于检查加边界却没有隔开主体的情况。若默认组的 build 降低，而同步组反复升高，才有该设备上 UI 收益反转的证据。同步开关还会增加一次监听回调，单比两次 `body` 无法隔离边界成本。方向反复或差值落在轮间波动内，记作未分辨出差异。
3. 另跑 [DevTools Performance](https://docs.flutter.dev/tools/devtools/performance) 定位画笔、组装和 raster 工作。buildDuration 覆盖 UI 阶段，不能全算给 paint。不要相加两栏的分位数估算一帧延迟。按[同机 F4 验证](#同机-f4-验证)保留对应的 SYNC_BODY 设置，另做捕获，确认整帧前提、命令覆盖及可用的 GPU 时间。未排除局部更新或缓存差异时，不能只归因给录制。要说用户看见卡顿，还要核对错过显示期限的帧。
4. 本轮六种 Android arm64 profile AOT 已编译并核对编译参数。没有移动真机实跑，没有测到各阶段耗时、GPU 覆盖或掉帧率。上述分位数只规定测量方法。

## 图片 SHA-256

- `repaint-path.svg`　`529ff456de80fa3715579c5820ec6e110cce6dfd5bee8439b1e2ddab54d70ff8`
- `raster-path.svg`　`6b8673ef6104ec02f041fd25ff37604181dfa0497bfef2aa85380265eb8db3a8`
- `damage-path.svg`　`941dbd8eccab921fdd7c39ddd9b7f9ade6510c0922dd8114000b1a4b55782217`
- `record-path.svg`　`88f6c5b20ec5bb6599cf1d2c5c8d7d0aeb831fce55997b13bee8c5d1338ff476`
- `damage.svg`　`cafe514f903d8c40cb7686c44ac727dee073ee04c262be81c2995a7dc5f9ecdb`
- `raster.svg`　`1de92246868e36a859f99c6e829879a70112bd27d24db7906c2d4d71f92d4dea`
- `record.svg`　`25ab33bb9824a25422ab1d38a85eb09c97a3a89591499eed23c4da1141cf22e7`
- `repaint.svg`　`bc0db83ee782ec925146394a276269b48d7a1a2f217d7736703ec34c909489ed`
- `flutter.svg`　`da622caf79f15519fe3fdc22560c159ed78817bddbbac5e96b7034dc547e317c`
- `frame.png`　`7fff1f337f2492b3d398121a16065121320f04c15b57fb5ac81ae77f5fa0cd3c`
- `middle.png`　`6126ac39058f7f5898546ab034c32618a285eff4509c817aa389fb32ec88c1f4`
- `result.png`　`665de29220d9493d8c8bc37c9118e31749ea0ff722583d33dab049df61ff6767`
