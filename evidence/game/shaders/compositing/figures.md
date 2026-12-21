# 渲染管线与图层合成的配图和复查

[讲义](../../../../knowledge/game/shaders/basics/渲染管线与图层合成.md)的图片取自仓库内的教学实验和手绘示意图。无外部游戏素材。图中的视觉顺序、框架层树、前景像素分别核对，不能相互替代。

## 浏览器

在能加载 Playwright 的 Node 环境中，按浏览器测试约定启动一个临时 Chrome，将启动器给出的地址设为环境变量 `BROWSER_CDP`。从仓库根目录运行 [WebGL 复查脚本](../../../../tools/check_compositing.cjs)。默认只检查，加 `--figures` 会覆盖三张 PNG。结束后关闭临时浏览器。

```sh
node tools/check_compositing.cjs
node tools/check_compositing.cjs --figures
```

- [原实验分步图](../../../../knowledge/game/shaders/assets/compositing/frame.png)取自[四格实验](../../../../knowledge/game/shaders/deformation/果冻按压实验.html)固定按压时的 D 格。脚本先在正常运行时记录 WebGL 调用与深度、混合状态，检查开关和 SVG 圆数。为排图单独隐藏文字，第一幅跳过主体绘制并关触点，第二幅恢复主体，第三幅恢复触点。三幅是对照截图，不代表设备内部缓冲区快照。
- [中间画面](../../../../knowledge/game/shaders/assets/compositing/middle.png)与[最终结果](../../../../knowledge/game/shaders/assets/compositing/result.png)截自[合成实验](../../../../knowledge/game/shaders/basics/图层合成实验.html)第 2 和第 3 步。输入为 50% 不透明度、48% 间距、桃色先画，取样点在画布中心附近。白圈和棋盘是网页元素，不进入读数。
- 本次离线 Chrome 检查在交叠点读到 191 和 128，满值 255。脚本验证逐步画面、换序前后的预乘 RGBA、分开、单块、背景切换、不透明度端点和中间值、375 像素视口与键盘取样。还模拟了 WebGL 2 不可用的情况，确认页面会停用 WebGL 控件并保留讲义入口。8 位 Alpha 允许 1 个单位的舍入差。截图受字体、设备缩放和图形实现影响，不对重绘结果逐字节断言。
- 复查[第 1 节](../../../../knowledge/game/shaders/basics/渲染管线与图层合成.md#1-果冻画一帧究竟画了几次)时先重置，再点「固定按压」。保持「对照静止位置」关闭，才可以单独切换「触点标记」。对照原版的 `const shadow=`、`premultipliedAlpha:false` 与双果冻的 `premultipliedAlpha:true`、`gl.enable(gl.BLEND)`。前者的画布合成属性与后者的画布内混合开关分开查，见 [WebGL 上下文属性](https://registry.khronos.org/webgl/specs/1.0.3/)和 [WebGL 2 规范](https://registry.khronos.org/webgl/specs/2.0.0/)。
- 复查[第 3 节](../../../../knowledge/game/shaders/basics/渲染管线与图层合成.md#3-两块果冻都设为半透明重叠处为什么不同)时重置到第 3 步，取样点保持在中心。只勾纯色仍读到 191 / 128，保持纯色调到 100% 后为 255 / 255。再次重置，只点「分开」，中心为 0 / 0，点单块内部约为 128 / 128。第 3 步的 draw 数始终为 2 / 3。前两步 B 只把 `DRAW_FRAMEBUFFER` 切到默认帧缓冲后复制，读数来自仍绑定为读目标的自建帧缓冲。

## Flutter

[三种包法示意图](../../../../knowledge/game/shaders/assets/compositing/flutter.svg)是手工编写的 SVG。数字取自[可执行测试](../../../../tools/compositing_test.dart)。测试和[真机入口](../../../../tools/compositing_profile.dart)共用同一份场景。安装 Flutter SDK 后，从仓库根目录运行下面的命令，在临时目录准备独立工程。以下追加命令适用于新建空工程，末段为 `flutter:`。已有工程请把两个 Dart 文件和一个 frag 文件一起放进 `test/`，将同一项合并到 `flutter.shaders`，避免重复声明。

```sh
PROBE="$(mktemp -d)/jelly_probe"
flutter create --empty --no-pub --platforms=android,ios "$PROBE"
mkdir -p "$PROBE/test"
cp tools/compositing_test.dart tools/compositing_profile.dart tools/compositing_stripe.frag "$PROBE/test/"
cd "$PROBE"
cat >> pubspec.yaml <<'YAML'
  shaders:
    - test/compositing_stripe.frag
YAML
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

### 透明度分组的两条路径

[第 2 节的层树](../../../../knowledge/game/shaders/basics/渲染管线与图层合成.md#2-flutter-画一帧时layer-在哪一步出现)与[第 4 节的分组判断](../../../../knowledge/game/shaders/basics/渲染管线与图层合成.md#4-什么时候才需要中间画面)共用上面的矩形。独立工程里只复查这部分，可按已有测试名筛选。

```sh
flutter test --no-pub test/compositing_test.dart -r expanded --plain-name '同一个 Stack'
flutter test --no-pub test/compositing_test.dart -r expanded --plain-name '淡出'
```

**先核对读数的来源。** Widget 测试先遍历 Framework 层树，再取边界快照。Canvas 的 `sample` 直接录一份 Picture。上表的 255、192、128 来自前者。后者本次先画桃色再画薄荷色，分别淡出和整组淡出时，交叠点的预乘 RGBA 依次为 `[68, 115, 94, 192]` 和 `[4, 91, 75, 128]`。交换顺序后检查红色分量和交叠关系，铺白底只断言 Alpha 为 255。Flutter 测试没有把两个 Widget 移开去测优化分支。

复查完整输出时，`opaque`、`each`、`group` 三行依次读 `PictureLayer`、`OpacityLayer` 和 `alpha`。`group=false/true` 各打印四个预乘 RGBA，交叠点取第 9 至 12 个数，`whiteAlpha` 单列。[测试](../../../../tools/compositing_test.dart)允许 8 位 Alpha 与预期相差 1。两种取样都无法从像素还原真实帧的分组指令。

以下函数固定在 Flutter **3.44.1**（`924134a44c189315be2148659913dda1671cbe99`）。在 [manifest](manifest.json) 中查 `compositing-frame`、`compositing-opacity-scene`、`compositing-group`、`compositing-opacity-inherit`、`compositing-opacity-replay` 和 `compositing-intermediate`。以下为读源码得到的条件判断，不能用这些分支反推 3.47.8 的测试后端或设备命令。

#### 正文路径图的读法

两张 SVG 都按 Flutter 3.44.1 的源码手绘。原有 [图 2a](../../../../knowledge/game/shaders/assets/compositing/flutter.svg) 仍使用 3.47.8 的层数与取样值。两张新图省略了与分组无关的宿主、坐标变换和裁剪，没有新增设备观测。

- [图 2b](../../../../knowledge/game/shaders/assets/compositing/opacity-scene.svg) 对应下方「从两个 ColoredBox 到引擎层」。固定 `group` 的第一次提交，检查 `pushOpacity → addPicture → pop` 的嵌套关系。左右两列分别跟踪 Alpha 和绘制内容，箭头表示数据去向。
- [图 4](../../../../knowledge/game/shaders/assets/compositing/opacity-replay.svg) 对应下方「分组决定与后端执行」。A 和 B 分别取 `each` 和 `group`。帧记录为示意，省略参数与无关状态，0.5 表示约一半。按 [DrawDisplayList 记录](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L1684-L1687)、[嵌套列表分发](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L794-L811)和[组操作分发](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L308-L334)核对大小写和参数来源。图底色块用 SVG 表示合成关系，白圈标出取样处，像素仍以测试输出为准。

#### 从两个 ColoredBox 到引擎层

1. [Opacity.createRenderObject](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/widgets/basic.dart#L364-L374) 创建 RenderOpacity。[RenderStack.paintStack](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/stack.dart#L712-L730) 按[列表顺序](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/box.dart#L3364-L3372)画孩子，每个 [ColoredBox](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/widgets/basic.dart#L8555-L8572) 录一笔矩形。矩形均在 Stack 内，交叠区域为 `[40,60) × [5,35)`。
2. [Alpha 量化](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L502-L507)决定 [RenderOpacity 的边界条件](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/proxy_box.dart#L880-L916)。[paintChild](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L249-L291) 遇到边界时停止当前记录，首次绘制由 [\_repaintCompositedChild](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L128-L170) 调用 [RenderOpacity.updateCompositedLayer](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/proxy_box.dart#L940-L953)。注意 [PaintingContext.pushOpacity](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L836-L847) 也有创建同名层的代码，不能仅凭该语句认定本例调用了它。透明度变化时另查 [markNeedsCompositedLayerUpdate](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L3386-L3406) 和 [flushPaint](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L1318-L1331)。只改 0.5 到 0.6 时，先查边界在本次与上次都成立，且 `_needsPaint` 为假，再沿 [updateLayerProperties](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L199-L213) 查是否传入已有层。跨越量化后的零值可能改变边界，不能一概按只更新属性处理。
3. 看[框架 OpacityLayer](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/layer.dart#L2165-L2203) 首次加入场景的分支。有孩子且正常启用时，Alpha 128 走 [Dart pushOpacity](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/compositing.dart#L804-L820)，255 走 pushOffset。Alpha 0 时先查 RenderOpacity.paint 的提前返回。[引擎 pushOpacity](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/compositing/scene_builder.cc#L137-L150) 建组，[PictureLayer.addToScene](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/layer.dart#L892-L901) 经 [addPicture](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/compositing/scene_builder.cc#L236-L253) 加入持有 DisplayList 的孩子。组结束时 pop。后续帧另有[接回已有子树](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/layer.dart#L696-L716)的路径。
4. **快照与上屏分开追。** [RenderRepaintBoundary.toImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/proxy_box.dart#L3552-L3559) 经 [OffsetLayer.toImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/layer.dart#L1546-L1559) 和 [Scene::toImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/compositing/scene.cc#L61-L72) 把层树交给快照代码。直接的 [Picture::toImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture.cc#L42-L49) 已有 DisplayList。[DoRasterizeToImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture.cc#L225-L247) 只在传入层树时调用 [LayerTree::Flatten](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/layer_tree.cc#L147-L206)。读回本身用到了图像，不能证明正常上屏时某个 Opacity 也有一张图。

#### 分组决定与后端执行

按正常上屏、没有平台视图、没有缓存替代、矩形可见的情形读。以 Metal Impeller 为例。

1. [RenderView.compositeFrame](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/view.dart#L347-L362) 提交 Scene。[原生 render](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/window/platform_configuration.cc#L532-L541) 到 [RuntimeController::Render](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/runtime/runtime_controller.cc#L413-L424) 时[取出层树](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/compositing/scene.cc#L121-L133)。[Engine](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/engine.cc#L510-L523) 转给 [Animator](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/animator.cc#L188-L211)，[EndFrame](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/animator.cc#L121-L155) 提交队列任务，按需通知 [Shell](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/shell.cc#L1401-L1418)。[Rasterizer](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/rasterizer.cc#L731-L790) 获取帧画布，进入 [ScopedFrame::Raster](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/compositor_context.cc#L119-L154)。
2. **先查一份记录。** [记录器结束录制](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture_recorder.cc#L28-L44)时，[Build](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L66-L80) 保存整份列表能否应用组透明度。往回查 [drawRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L1168-L1181)、[范围累计](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L1863-L1895)和[相交检测](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/utils/dl_accumulation_rect.cc#L31-L51)。两笔在同一份 Picture 里时，第二笔的左边 40 小于第一笔的右边 60，纵向也相交，[兼容性判断](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.h#L561-L564)失败。分别录成两份时，每份内部只有一笔。另查 [画笔属性](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.h#L717-L750)和 [DlPaint::usesRuntimeEffect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_paint.h#L200-L203)，它检查运行时颜色源或运行时图像滤镜。
3. **再查一组孩子。** [DisplayListLayer::Preroll](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/display_list_layer.cc#L96-L107) 依据列表设置可接收透明度的标志。[容器](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/container_layer.cc#L122-L167) 汇总孩子标志，遇到范围重叠还会清零。[OpacityLayer::Preroll](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/opacity_layer.cc#L36-L69) 保留孩子的能力，自己仍可向上报告能接收透明度。分别包时，两组在父级相交不会改变各组内部的判断。
4. **跟踪这半份透明度。** [OpacityLayer::Paint](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/opacity_layer.cc#L71-L96) 调用 [applyOpacity](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/layer_state_stack.cc#L540-L544)，[OpacityEntry](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/layer_state_stack.cc#L246-L263) 累乘尚未应用的透明度。[PaintChildren](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/container_layer.cc#L169-L188) 通过 [applyState](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/layer_state_stack.h#L240-L249) 创建 [AutoRestore](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/layer_state_stack.h#L136-L147)。若孩子兼容，[DisplayListLayer::Paint](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/display_list_layer.cc#L109-L135) 把透明度随 DrawDisplayList 传走。若不兼容，[needs_save_layer](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/layer_state_stack.cc#L755-L780) 触发分组，[画布委托](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/layer_state_stack.cc#L96-L106) 记录 SaveLayer，[SaveLayerEntry](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/layer_state_stack.cc#L221-L236) 暂时清空已交给组处理的属性，避免组内再乘一次。退出作用域时恢复。
5. **显式分组在录制时就已指定。** 第 3 节的 B 从 [dart:ui](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L7763-L7790) 进入 [Canvas::saveLayer](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/canvas.cc#L56-L96)。[DisplayListBuilder](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L521-L557) 录入组操作，[RestoreLayer](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L589-L632) 写回能否分发、内容有无被裁掉或无界等标记。这里检查组内的操作。第 2 步检查整份记录，两者不能互换。
6. **最后查回放。** [LayerTree::Paint](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/layer_tree.cc#L96-L145) 使用帧画布。这里 [Metal 表面](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/gpu/gpu_surface_metal_impeller.mm#L209-L217) 启用 [DisplayListBuilder](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/surface_frame.cc#L39-L49)，可以把孩子的指令作为[嵌套绘制记录](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L1684-L1713)放进帧记录。编码时[取出帧记录](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/gpu/gpu_surface_metal_impeller.mm#L124-L132)并[交给 RenderToTarget](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/gpu/gpu_surface_metal_impeller.mm#L174-L189)。[分发过程中](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L1298-L1329)，显式的 [saveLayer](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L308-L339) 看组标记和边界，带透明度的 [drawDisplayList](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L778-L837) 看整份列表的兼容性。特别核对 B 的 [DrawDisplayList 末尾](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L1708-L1718)。[UpdateLayerOpacityCompatibility](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.h#L735-L741) 收到 `false` 会将外层组标为不兼容，随后 `RestoreLayer` 不会给它分发标记。组内的列表带 1，[分发列表时只做 Save](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L799-L811)。A 在分发列表时、B 在处理外层组时，都要看 [Impeller SaveLayer](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L1489-L1535) 的实际分支。
7. [Paint 条件](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/paint.h#L40-L45)包括普通 srcOver、无反色、无蒙版模糊、无图像滤镜和颜色滤镜。通过全部分发条件时，[后续绘制接收透明度](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L2076-L2088)。空覆盖还可能直接跳过。需要整组合成且内容可见时，按覆盖范围[请求子目标](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L1682-L1705)，检查[缓存与 MSAA 选择](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L137-L183)。恢复时[取得纹理](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L1755-L1775)，[设置组透明度](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L113-L127)，[画回父目标](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L1833-L1843)。普通纹理分支可追到[采样和乘 Alpha](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/shaders/texture_fill.frag#L19-L25)。这些分支没有给出设备的 pass 数、分配次数或耗时。

在仓库根目录运行下面两条命令，分别核对固定源码和手绘图。图像摘要与文末对应行比较。更换 revision 时还要手动确认条件分支与图中 A、B 的路径。

```sh
python3 tools/verify_evidence.py --online evidence/game/shaders/compositing/manifest.json
shasum -a 256 knowledge/game/shaders/assets/compositing/opacity-{scene,replay}.svg
```

**上游测试只读复查。** [OpacityInheritanceCompatibleChild 与 IncompatibleChild](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/opacity_layer_unittests.cc#L465-L487) 对比可接收与不可接收的孩子，注意向父级报告的标志在两种情况下都成立。[LayerStateStack 的 Opacity 测试](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/layer_state_stack_unittests.cc#L131-L194) 将两次 0.5 累乘为 0.25，分别核对组操作和直接带透明度绘制的预期列表。本次没有执行这两组 C++ 测试。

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

[前后对照图](../../../../knowledge/game/shaders/assets/compositing/repaint.svg)按两支画笔的坐标手绘，虚线、文字和记录色条为注解。[网页切换器](../../../../knowledge/game/shaders/basics/图层合成实验.html#repaint)引用同图的 `#frames` 视图，`showPaintCounts` 展示上表读数。修改测试时同步复核图和读数。`check_compositing.cjs` 检查三档显示和窄屏布局，实际 paint 次数由 Flutter 测试验证。

#### 从通知复查图 5b

[图 5b](../../../../knowledge/game/shaders/assets/compositing/repaint-path.svg) 只跟 `body + sync=false` 的 F3 → F4。J、R3、R4 是示意图给 Picture 起的名字。四张新增路径图均为按 Flutter 3.44.1 固定源码绘制的 SVG，调用次数和像素另用 3.47.8 验证。下面各节的函数链接与 [manifest](manifest.json) 共用 revision。可在仓库根目录先运行 `python3 tools/verify_evidence.py evidence/game/shaders/compositing/manifest.json` 检查结构，联网复查命令见下节。换源码时先核实分支条件，更新路径图后重算文末哈希。

1. 打开 [JellyScene](../../../../tools/compositing_profile.dart)，由 `showFrame` 跟到 `_Ring` 的 `super(repaint: touch)`。沿 [attach](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/custom_paint.dart#L545-L550) 和 [markNeedsPaint](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L3326-L3351) 找到第一个已有的边界，再检查 [Widget 创建的渲染对象](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/widgets/basic.dart#L7662-L7664) 和 [isRepaintBoundary](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/proxy_box.dart#L3486-L3491)。另看[更换画笔的分支](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/custom_paint.dart#L450-L463)，核实本轮移动没有替换委托。
2. 在 [外框重画](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L142-L187) 与 [接回孩子](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L269-L292) 两处分别确认 `child` 指的是谁。对照[测试](../../../../tools/compositing_test.dart)的 `_moveRing`（`same(originalBody)` 查 PictureLayer）和 `_observeStep`（`identical(current, oldBody)` 查 Picture）。期望 F4 的主体沿用，移动记录 `after` 与 `before` 不同。
3. 取样从 [RenderRepaintBoundary.toImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/proxy_box.dart#L3552-L3556) 追到 [OffsetLayer._createSceneForImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/layer.dart#L1519-L1525) 及 [toImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/layer.dart#L1546-L1559)。单独的 `buildScene` 解释了为什么正常组装计数只看无截图轮。探针仅包住 `pump`，原生取图的成本不计入本轮。

### 真机 profile 和帧捕获

[第 6 节](../../../../knowledge/game/shaders/basics/渲染管线与图层合成.md#6-主体没再调用-paintgpu-还要画它吗)只问同一个问题。主体 paint 为零的这一步，旧白圈下的粉色是怎样得到的？

**先写预测，再开工具。** 三档都应看到 F3 → F4 的同一对颜色变化。若局部更新可用且历史缓冲允许，`body` 可能只需要覆盖两圈附近的区域。`none`、`group` 的主体与圈在同一份绘制记录里，更新范围可能更大。若三组都走全帧路径，GPU 工作可能很接近。不能预填哪组更快。

**已复核的部分。** 本节初次复查时 Flutter 3.47.8 下六项测试通过。新增测试驱动 `JellyLoop` 走完一圈，统计函数用构造的 FrameTiming 检查分位数和计数，合成数据不用于估计真机性能。三档 Android arm64 profile AOT 都已编译，iOS 只验证了 `body` 的配置生成。没有在移动真机安装、计时或抓帧。下面是复查方案。

[前后图](../../../../knowledge/game/shaders/assets/compositing/raster.svg)按 `JellyScene` 坐标绘制，[网页](../../../../knowledge/game/shaders/basics/图层合成实验.html#pixels)切换同一 SVG 的 `#f3`、`#f4` 视图。A、B 为画面局部坐标，黑色注解不进取样。三组的原始 RGBA 均为下表读数。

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

[第 7 节](../../../../knowledge/game/shaders/basics/渲染管线与图层合成.md#7-拆出白圈后f4-实际写入的范围缩小了吗)沿用三档和同一条轨迹。先预计三组变色位置相同。若能局部更新，`body` 的损伤框有机会小于另外两组。检查平台入口后再决定设备上应该寻找什么证据。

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

`remaining` 每次从旧图的独立副本开始，逐行覆盖指定范围，再与 F4 全图比较。这里人为指定了底图和修补框，没有读到手机正在使用的缓冲区，也没有运行 C++ 损伤计算。[图 7](../../../../knowledge/game/shaders/assets/compositing/damage.svg) 的 `difference`、`residue` 路径分别取自 `body` 输出的 `F3-F4 mask`、`stale mask`，每段从 x 起点到终点，线宽 1，放在行中心。粉色底和白圈为局部示意。[切换器](../../../../knowledge/game/shaders/basics/图层合成实验.html#damage)回放三种结果。换引擎时重查边缘读数，精确计数只记录本轮观察。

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

[第 8 节](../../../../knowledge/game/shaders/basics/渲染管线与图层合成.md#8-仍然画整帧给主体包重绘边界省了什么)把第 5 节的三档各跑两次。预测只通知白圈时，`body` 能跳过主体录制，但仍需提交新场景。若两支画笔同帧收到通知，`body` 可能要分别开录和收尾，其他两档仍共用画布。先检验调用，再另测时间。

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
- [图 8](../../../../knowledge/game/shaders/assets/compositing/record.svg)手绘单步的两条路径。[网页](../../../../knowledge/game/shaders/basics/图层合成实验.html#record)的 `showRecording` 回放四步总数，`checkRecording` 检查两档切换和恢复。手绘示意、调用统计与 profile 时间分开使用。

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

### 色带分档与收益判定

[第 9 节](../../../../knowledge/game/shaders/basics/渲染管线与图层合成.md#9-主体画到多复杂重绘边界的收益才值得关注)先预测，静止主体隔开后，块数越多，UI 每步跳过的矩形计算和录制越多。两支画笔一起收到通知时，这项节省消失。raster 和 GPU 仍可能处理色带，先不预测哪一档耗时更低。

#### 逐档复查画面与录制

沿用[独立工程](#flutter)，更新两个 Dart 文件后在工程目录运行。原来第 5 至 8 节默认 `TILES=0`，没有色带，不与正数档比较像素。只跑新增两项可用下面的命令。

```sh
flutter test --no-pub test/compositing_test.dart -r expanded --plain-name '色带分档'
```

- [场景](../../../../tools/compositing_profile.dart)固定 160 × 96，圆心依次为 (40, 52)、(60, 52)、(80, 52)、(100, 52)、(120, 52)。主体原有三笔不动，增加一条从 (16, 28) 到 (144, 36) 的不透明色带。每次重画主体只创建一支色带画笔，关闭抗锯齿，各块以整数边界相接。改变切法也会改变循环、矩形尺寸和边缘数量。不能把结果外推到曲线、滤镜或片元着色器。
- [测试](../../../../tools/compositing_test.dart)每种组合先单独数调用。F0 断言色带画了 n 块后清零，F1 至 F4 不取图。再重新挂载逐帧取图，`pixelRatio=1`，每帧 61440 字节 rawRgba，逐字节比对 1 块、`none`、`sync=false` 的对应帧，并查 (80, 32) 为 [255, 173, 158, 255]。36 组全通过。设备 DPR、变换和后端可能影响细缝，真机须另取同帧图核对，尤其是 1 × 1 的小块。出现可见差异时先单列，不能沿用等画面前提。
- 六档均满足[录制和组装表](#对齐录制和组装)。下表来自 Flutter 3.47.8 的 36 行 `stripe` 输出。`rects` 只数新增色带的 Dart 调用。只有 `body + sync=false` 是 0，其他五种均为 4n。`freshBytes` 加总四步中传给 `addPicture` 的新 Picture 估算值。`keptBodyBytes` 单列 F4 仍沿用的首帧主体记录，只读一次。其他组输出 0 表示没有沿用这份记录。

| 块数 n | 列 × 行 | 4n 次 | 新录 B，none / group 两种通知 | 新录 B，body 只通知白圈 | 新录 B，body 也通知主体 | 沿用 B，body 只通知白圈 |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 1 × 1 | 4 | 1792 | 960 | 2496 | 384 |
| 8 | 8 × 1 | 32 | 2464 | 960 | 3168 | 552 |
| 32 | 16 × 2 | 128 | 4768 | 960 | 5472 | 1128 |
| 128 | 32 × 4 | 512 | 13984 | 960 | 14688 | 3432 |
| 512 | 64 × 8 | 2048 | 50848 | 960 | 51552 | 12648 |
| 1024 | 128 × 8 | 4096 | 100000 | 960 | 100704 | 24936 |

在 Flutter 3.44.1 固定源码中，[Picture.approximateBytesUsed](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L8513-L8518) 通过[原生绑定](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L8597-L8599)到 [Picture::GetAllocationSize](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture.cc#L134-L141)。有 DisplayList 时加上 Picture 自身大小。[DisplayList::bytes](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/display_list.h#L276-L282) 包括对象、指令存储和默认计入的嵌套指令字节。它可能漏掉引用的图像等开销。这里不测总分配量、存活内存、传输量、显存或时间。不同版本和架构的字节值可变，测试只断言调用、引用、画面和读数有效性。

[图 9](../../../../knowledge/game/shaders/assets/compositing/complexity.svg)手绘首尾两档。[网页](../../../../knowledge/game/shaders/basics/图层合成实验.html#complexity)用 SVG 标出切法，`showStripe` 回放表中数字。[checkComplexity](../../../../tools/check_compositing.cjs) 检查六档两种通知、三行数值、格数和页面宽度，包括 375 像素视口和 WebGL 2 失效场景。网页不测 Flutter 性能。

#### 对照图 9b 复查一笔矩形

[图 9b](../../../../knowledge/game/shaders/assets/compositing/complexity-path.svg) 只画 F3 → F4，表格和日志累计 F1 至 F4。图 9b、10b、11b、11c 都是按 Flutter **3.44.1**（`924134a44c189315be2148659913dda1671cbe99`）源码绘制的示意图。数值另取自 **3.47.8** 的 flutter_test。复查 [manifest](manifest.json) 中的 `compositing-rect-recording`、`compositing-rect-replay` 和 `compositing-complexity-measurement`。

1. 在 `_Jelly.paint` 代入 `tiles=1024`、`x=y=0`。[Dart 画布](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L7944-L7949)传入四条边，[原生入口](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/canvas.cc#L260-L276)还原画笔。[记录器](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L1168-L1181)从下往上读，先看 `DrawRect` 对画笔的处理，再找 `drawRect` 中 `Push<DrawRectOp>` 前的两个条件。`rectCalls++` 在 Dart 调用返回后执行，无法观测这两个条件或 GPU 命令数。
2. 对照 `sync=false` 下的两行 `stripe tiles=1024`。`none` 每步重录 1024 笔，合计 `rects=4096`。`body` 在外框[接回主体](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L269-L292)，再查[场景沿用条件](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/layer.dart#L696-L716)，合计 `rects=0 freshBytes=960 keptBodyBytes=24936`（日志中还会单列 `images`）。换成 `body sync=true`，检查 `rects=4096`、`freshBytes=100704` 和 `keptBodyBytes=0`。
3. [DisplayListLayer::Paint](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/flow/layers/display_list_layer.cc#L109-L135) 的缓存与绘制分支要分开看。仅沿重放分支跟到 [drawRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L547-L551) 与 [Canvas::DrawRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L816-L856)。这里假设矩形还在可绘制范围内，是否重放另按第 6、7 节查帧。

在仓库根目录复核本组三节的固定文件、断言和图像哈希。换 revision 后需要重读条件分支，逐项更新图和文末摘要。

```sh
python3 tools/verify_evidence.py --online evidence/game/shaders/compositing/manifest.json
shasum -a 256 knowledge/game/shaders/assets/compositing/{complexity,fragment,texture,sample}-path.svg
```

#### 同机 profile 分档

沿用[计时环境](#第一轮只计时)。先记录设备、系统、SDK、实际渲染后端、DPR、刷新率、供电和温度状态。保持前台，关闭录屏、取图和额外追踪。测试前写下 UI 慢帧需要节省的时间 δ（微秒），依据目标页面的时间预算确定。若没有目标，只报告差值。下面的命令一次跑完一轮。

```sh
DEVICE='真机 ID'
ENTRY=test/compositing_profile.dart
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=SWEEP=true --dart-define=ROUND=1
```

1. 等到 `jelly sweep complete round=1 cases=36` 后按 q。核对 36 行 `n=600`，各组合恰好一次。恢复相近温度再把 ROUND 改为 2、3 重跑，条件允许跑到 6。奇数轮从少到多，先只通知白圈。偶数轮从多到少，先同时通知。每轮轮换 `none / body / group` 的起点。自动模式用内置组合，无需另传 MODE、SYNC_BODY 或 TILES，不能同时开启 CAPTURE。
2. 每组重新挂载，轨迹循环包含复位步。引擎[成批返回报告](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/scheduler/binding.dart#L273-L284)。`TrialWindow` 从挂载后下一次帧回调的 [FrameData.frameNumber](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/window.dart#L1142-L1151) 开始，按 [FrameTiming.frameNumber](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/platform_dispatcher.dart#L2266-L2267) 排除上一组迟到、重复或逆序的报告。跳过前 120 条有效报告，取随后 600 条，批尾多余的丢弃。核对帧号范围，帧号不可用、弹窗、后台切换或热降频干扰时不采用该轮。记录每轮每档两种通知下三组的 [buildDuration 和 rasterDuration](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/platform_dispatcher.dart#L2211-L2219) 各自的 p50、p95（微秒），另记帧号跨度、异常和缓存计数。排除首帧的结果只适用于持续移动。
3. 沿用第 8 节的差值方向。每轮、每档、每种通知分别算 `ΔUI = p95(build, body) − p95(build, none)`，负数表示节省。同样计算 Δraster，另算 group 对 none。保留各轮差值，报告中位数和最小至最大值。不要把不同轮的帧混在一起，或将 UI 与 raster 分位数相加。先看只通知白圈的结果，再用同步通知和整组边界检查是否也出现类似趋势。若两组对照同样改善，不能仅归因于跳过主体录制。
4. 一种保守筛法是对每档取各轮节省量 `−ΔUI`，要求最小值超过 δ 且超过该档节省量的极差，并在相邻更高档复现。这是预先选定的筛选规则，不是统计显著性检验。只报上一未达标档与首个稳定达标档之间的候选区间。首档就通过则只报最低已测档，末档单独通过、方向反复或全未通过都不能定位稳定起点。用下面的单档命令补测中间档，替换成区间内 2 的幂（1 至 1024），同样跑齐[六种设置](#六组-profile-复查)并轮换重复。

```sh
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=TILES=64 --dart-define=MODE=body --dart-define=SYNC_BODY=false
```

5. 单独用 DevTools 时间线查候选档上下的 UI 录制和组装，build 包含其他 UI 工作。再按[单独抓帧](#第二轮单独抓帧)给对应命令加相同的 `--dart-define=TILES=64 --dart-define=SYNC_BODY=false`，替换成实际候选档和通知值，保留 `CAPTURE=true`，不传 SWEEP。对齐 F4，检查[裁剪和写入范围](#真机如何判定缩小)、缓存来源及色带处的几何或纹理命令。用设备支持的 GPU 计时和呈现记录复查，另报 raster 回退及错过显示期限的情况。仅凭 UI 达标无法断言整帧变快。

**已验证范围。** 独立工程静态分析和全部 8 项测试通过。组合顺序及跨批次窗口用构造的报告检查。Android arm64 profile 的六种单次配置及自动轮测入口已生成 AOT 产物。没有在移动真机跑这 36 组，尚无真实耗时、缓存命中、GPU 指令、掉帧率或收益起点。

### 单笔色带的片元分档

[第 10 节](../../../../knowledge/game/shaders/basics/渲染管线与图层合成.md#10-色带只画一笔片元计算变复杂还能省什么)的预测是，固定一个矩形后，增加片元循环轮数不会增加 Dart 绘制次数。只包主体且只通知白圈时，UI 能省掉每步重录主体的工作。若 GPU 仍用相同程序给同一范围着色，边界本身没有删掉循环。是否走这条路径、耗时是否可分辨，另行采集。

#### 固定一笔并复查输出

从[独立工程](#flutter)运行。已更新的 [Dart 入口](../../../../tools/compositing_profile.dart)和[测试](../../../../tools/compositing_test.dart)共用 [compositing_stripe.frag](../../../../tools/compositing_stripe.frag)。该源文件 SHA-256 为 `60437220d99f33fddd231e8253a9f3b19d98314df798b9f876dd568d3588e995`。要编译着色器，必须放到 `flutter.shaders`。仅复制 Dart 或只列为普通 assets 都不够。可对照 [Flutter 自定义片元着色器说明](https://docs.flutter.dev/ui/design/graphics/fragment-shaders)。

```sh
flutter test --no-pub test/compositing_test.dart -r expanded --dart-define=EXPORT_STRIPES=true --plain-name '片元分档'
shasum -a 256 build/stripe-frames.png
```

- 四档 `STEPS=1/4/16/64` 都走第 9 节的 1 列 × 1 行，同一条不透明色带、同一支片元程序，没有纹理输入。第 10、11 节只改变轮数参数，新增的换色参数 `uSwap` 始终为 0。程序加载在计时前，各组挂载时新建 Shader，设置一次轮数，移动时不再改参数。轮数只控制 Shader 内的退出条件。这里固定的是**每次主体 paint 画色带恰好一笔**。边界和通知仍会改变主体是否需要 paint。
- 画面 160 × 96，取样倍率 1。色带覆盖 x ∈ [16, 144)、y ∈ [28, 36)。白圈圆心 y = 52，x 依次为 40、60、80、100、120。每档跑[第 8 节的六种设置](#对齐录制和组装)。先断言 F0 色带调用一次，清零后在 F1 至 F4 数调用和新 Picture。重新挂载，关闭探针，逐帧比对同档 `none + sync=false` 的整张 RGBA。跨档逐帧比对色带外全部像素。带内要求同档静止、Alpha 为 255，且相邻两档颜色有差异。
- 独立用 Dart `sin` 从 (80.5, 32.5) 算出像素 (80, 32) 的预期绿、蓝通道，各允许相差 2 个 8 位单位。以输出约束检查参数传递和计算依赖，不用常数相消或无用计算增加负荷。编译器仍可改写循环，读回颜色不能证明某条硬件指令恰好执行了几次。

Flutter 3.47.8 的 flutter_test 读数如下。变化点数只和上一档的**同帧**相比，分母为 1024 个色带像素。每档 F0 至 F4 得到同样的点数。

| 轮数 | (80, 32) 的 RGBA | 色带内变色点 | 色带外变色点 |
| ---: | --- | ---: | ---: |
| 1 | [255, 216, 187, 255] | 基准 | 基准 |
| 4 | [255, 196, 174, 255] | 1018 | 0 |
| 16 | [255, 168, 155, 255] | 1023 | 0 |
| 64 | [255, 125, 125, 255] | 1021 | 0 |

下表每行在四档都相同。次数和新记录估算值累计四步，沿用主体只计一份。仍用[第 9 节的估算口径](#逐档复查画面与录制)，字节数不含 GPU 用时信息。

| 模式 | 通知 | 主体 / 白圈 paint | 色带 drawRect | 新 Picture | 新录 B | 沿用主体 B |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| none | 两种分别测 | 4 / 4 | 4 | 4 | 2080 | — |
| body | 只通知白圈 | 0 / 4 | 0 | 4 | 960 | 448 |
| body | 也通知主体 | 4 / 4 | 4 | 8 | 2752 | — |
| group | 两种分别测 | 4 / 4 | 4 | 4 | 2080 | — |

导出开关把各档基准组已读取的 F4 自上而下拼成[图集](../../../../knowledge/game/shaders/assets/compositing/stripe-frames.png)，无需额外 pump。确认取样与层树后可用输出更新同名文件。默认测试不写图。[网页](../../../../knowledge/game/shaders/basics/图层合成实验.html#fragment)切换图集位置并放大色带，[检查脚本](../../../../tools/check_compositing.cjs)的 `checkFragment` 复查四档、图集尺寸、位置、两种通知与表格，包括 375 像素视口及 WebGL 2 不可用的情况。[图 10](../../../../knowledge/game/shaders/assets/compositing/fragment.svg)手绘两端的计算过程，色块使用表中实测值。这里没有用 WebGL 代替 Flutter 测试。

#### 固定源码中的程序与参数

Flutter 3.44.1 的[证据清单](manifest.json)中查 `compositing-fragment-recording` 和 `compositing-fragment-replay`。

1. [FragmentProgram.fromAsset](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L5450-L5465) 按资源键查找程序，原生端[选择后端对应的着色阶段](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/fragment_program.cc#L138-L161)，分别有 [Impeller 和 Skia 分支](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/fragment_program.cc#L200-L225)。[fragmentShader](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L5620-L5626) 创建实例，[setFloat](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L6076-L6079) 写参数。即使程序已经加载，[颜色源](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/fragment_program.cc#L258-L263)仍会用到[录制时复制的参数](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/fragment_shader.cc#L110-L126)。
2. 在 Impeller 路径，[setColorSource](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L230-L234) 恢复画笔颜色源。[DrawRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L816-L857) 可走普通填充或 SDF 分支。后者遇到颜色源时会[组合形状与着色结果](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L1961-L1986)。[Paint::CreateContents](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/paint.cc#L235-L272) 准备 RuntimeEffectContents。不能拿一次 Dart 调用推算一个 GPU draw 或一个 pass。
3. [RuntimeEffectContents::Render](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/contents/runtime_effect_contents.cc#L284-L304) 检查程序注册，[绑定参数](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/contents/runtime_effect_contents.cc#L344-L369)，再看[取管线和画几何](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/contents/runtime_effect_contents.cc#L376-L390)。区分复用程序、复用管线、复用已着色的像素。前两种不证明第三种发生。第 6 节核过的三个 Impeller Surface 关闭 flow RasterCache，不能预设命中。

#### 对照图 10b 分别追坐标和参数

[图 10b](../../../../knowledge/game/shaders/assets/compositing/fragment-path.svg) 两列分别记录数据依赖。复查时先在 [Shader](../../../../tools/compositing_stripe.frag) 标出 `FlutterFragCoord`、`uSteps` 和 `uSwap`，再分别追到来源。

1. **位置。** 从 [runtime_effect.glsl](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/compiler/shader_lib/flutter/runtime_effect.glsl#L8-L22) 选 Impeller 分支，按 `_fragCoord` 同名输入查 [runtime_effect.vert](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/shaders/runtime_effect.vert#L12-L21)。对比 `gl_Position` 用的 MVP 变换和直接传出的 `position`。运行时效果[选择这个顶点程序](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/contents/runtime_effect_contents.cc#L376-L390)。头文件的 Skia 分支写作 `gl_FragCoord.xy`，不能据此把 Impeller 示例中的局部位置解释成屏幕物理像素。
2. **写入与复制。** [构造函数](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L5999-L6009)接到的浮点数组由[原生构造](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/fragment_shader.cc#L41-L48)用 `uniform_data_->writable_data()` 创建。[Paint::paint](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/paint.cc#L119-L131) 取 Shader，跟 [shader()](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/fragment_shader.cc#L110-L125) 里的 `memcpy` 到 `MakeDlColorSource`。同文件前面还有一次复制用于图像滤镜，查本例要认准返回类型 `DlColorSource`。对照 [SetRuntimeEffectColorSourceOp](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L241-L246) 和 [endRecording](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture_recorder.cc#L34-L46)，区分录这一笔时复制和整份 Picture 收尾。
3. **复用与绑定。** 沿 [CreateContents](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/paint.cc#L235-L272) 找传给运行时效果的数据。在[绑定回调](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/contents/runtime_effect_contents.cc#L338-L390)中对照非 Vulkan 的 `kFloat` 和 Vulkan 的 `kStruct`，两条分支都从记录带来的数据准备 uniform buffer。录制时复制不能证明 GPU 已收到数据。同一实例后改参数不会回写旧副本，这是源码推论。四档测试各建实例，没有对录完的实例做这种改写。
4. **核数。** 取 `wave steps=` 四行。`phase=13.65`，按 `i=0` 到 `steps−1` 递推，首尾两档 `wave` 约为 0.884 和 −0.993。按上面的通道容差复查，实读绿色依次为 216、196、168、125。再看 `stripe tiles=1 steps=64 mode=body sync=false bake=false`，`rects=0` 只覆盖 F1 至 F4。读回的颜色和次数无法辨认测试所走的原生后端分支。

#### 片元分档的真机计时

在[相同计时条件](#同机-profile-分档)下运行。使用同一台手机、后端、DPR、刷新率、方向和温度条件，先单独确认四档图样和同档六组画面。不要让录屏、调试追踪或捕获混进计时。

```sh
DEVICE='真机 ID'
ENTRY=test/compositing_profile.dart
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=FRAG_SWEEP=true --dart-define=ROUND=1
```

1. 不传 SWEEP、TILES、STEPS 或 CAPTURE。启动行应为 `tiles=1`、对应的 steps、MODE 和 syncBody、`profile=true capture=false`。等 24 行 `n=600` 和 `jelly sweep complete round=1 cases=24` 后按 q。改 ROUND 为 2、3 重跑，最好跑满 6 轮。奇偶轮反转档位和通知顺序，轮换三组起点。每组按帧编号排除旧报告和预热 120 条，统计随后 600 条，包含 F4 → F0。首次加载和冷启动另测。
2. **横向看边界。** 每轮每档在相同通知下比较 body、group 各自减 none 的 build 和 raster 的 p50/p95，单位微秒。**纵向看片元档位。** 固定模式与通知比较 64 轮减 1 轮，并检查中间两档。保留每轮差值和波动。build 包括其他 UI 工作，raster 可能受等待影响，不能把两者相加或用其中之一代替 GPU。若出现趋势，另用 DevTools 时间线复核录制与重放。面积小，测不到差异时记为未分辨。
3. 单档复跑可用下行。分别换为四档，三种 MODE 和两种 SYNC_BODY。抓帧前另存设备能提供的 GPU 帧时间、片元计数和呈现期限记录，注明统计范围。只有整帧数据时不能归到单独一条色带。

```sh
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=STEPS=64 --dart-define=MODE=body --dart-define=SYNC_BODY=false
```

#### F4 的色带由谁着色

先抓 1 和 64 轮，再按同样设置补中间档。沿用[单独抓帧](#第二轮单独抓帧)的设备连接、签名、启动和保存步骤。下面两条按平台选一条，参数只保留单档，开启 CAPTURE 后不汇总耗时。

```sh
flutter build ios --config-only --profile --no-codesign --no-pub -t "$ENTRY" --dart-define=STEPS=64 --dart-define=MODE=body --dart-define=SYNC_BODY=false --dart-define=CAPTURE=true
flutter run --debug -d "$DEVICE" -t "$ENTRY" --dart-define=STEPS=64 --dart-define=MODE=body --dart-define=SYNC_BODY=false --dart-define=CAPTURE=true
```

- Xcode 抓 Metal Profile，Android RenderDoc 另抓可调试包。核对实际后端与启动参数。每档各跑三组与两种通知。预热后用白圈圆心 (120, 52) 识别 F4，尽量留相邻 F3。换算部件原点、DPR、目标纹理方向及 pass 偏移，定位 (80, 32) 和整条色带，另看旧圈边 (90, 52)。
- 从最终附件反查色带像素的写入，沿复制、resolve 和采样追到生产者。记录事件号、目标、裁剪、矩形覆盖、片元入口、实际绑定的 `uSteps` 或对应缓冲偏移。检查片元程序及绘制结果是否对应色带。若它在中间目标上本帧刚算过，最终只采样纹理也不能算跨帧复用。若沿用旧图，要证明来源和未重写。若色带未进更新区，要结合[缓冲历史和裁剪](#同机-f4-验证)检查为何可以跳过。
- 在覆盖和程序路径相同的事件之间比较 GPU 时间或可用的计数器。着色器源码迭代、实际指令、片元调用和像素写入是不同读数。若只能看到命令，记录有无重新发出该绘制、参数和可见范围，片元执行数及耗时保留未知。调试抓帧不替代 profile 计时。

**本轮验证边界。** Flutter 3.47.8 的新建独立工程静态分析、全部 9 项测试、图集复现和浏览器检查通过。Android arm64 profile 的 24 组轮测入口和单档抓帧配置生成了 AOT 及同一份编译后 Shader 资源。未在移动真机计时或捕获，尚不知道 F4 实际执行路径、片元调用量、缓存与耗时变化。

### 静止色带的预生成与复用

[第 11 节](../../../../knowledge/game/shaders/basics/渲染管线与图层合成.md#11-静止色带先画成纹理复用多久才值得)先预测，预生成要额外录制并栅格化色带，后续有机会用较便宜的采样替代复杂着色。若原本只需着色一次，或两条路径后续都被裁掉，就很难摊回生成成本。先验证像素，再测成立条件。

#### 成对复查与分辨率反例

沿用[独立工程](#flutter)，复制最新的[场景](../../../../tools/compositing_profile.dart)、[测试](../../../../tools/compositing_test.dart)与[原片元程序](../../../../tools/compositing_stripe.frag)。已声明过着色器的工程不要再追加 YAML。下列命令只跑新增两项，并在工程的 build 目录导出图 11。

```sh
flutter test --no-pub test/compositing_test.dart -r expanded --dart-define=EXPORT_TEXTURE=true --plain-name '纹理复用'
shasum -a 256 build/texture-strips.png
```

1. `texturePlan(1)` 把原 24 组各展开为两条路径。每对固定 1、4、16、64 中同一轮数、同一边界、同一通知。画面 160 × 96，色带 [16,144) × [28,36)，圆心 y = 52，x 依次为 40、60、80、100、120。不同轮数保留各自的花纹，配对只改 `BAKE`。
2. `BAKE=false` 在主体 paint 用原 Shader 画一个矩形。`BAKE=true` 在挂载果冻之前用同一程序、参数和局部坐标单独录这一笔，等待 `Picture.toImage`，屏幕上只用 `drawImageRect` 画这张图。调用处关闭抗锯齿，图像选 `FilterQuality.none`。不把白圈烘进图，不在 paint 里创建快照，也不把数据读回 Dart 再上传。
3. 每个设置独立挂载两次。先在无取样轮核对生成数、首帧和[原层树及组装断言](#对齐录制和组装)。生成发生在 F0 之前，F0 两条路径各调用一次对应的 Canvas 方法，之后只重置画笔计数。F1 至 F4 每步检查生成数未变，始终引用同一 StripeImage 和其不可替换的 Image。再重新挂载关闭探针，逐帧取图。每对在 `pixelRatio=1` 下比较全部 61440 字节 rawRgba，24 × 5 对全部相同。每次挂载独立计数，不跨测试复用图像。
4. 另取 64 轮、`body`、`sync=false` 的 F4，在 2、3 倍取样下比较整帧，同倍率预生成均为 0 个像素不同。故意放大 1 倍图，分别有 3635、7701 个像素不同，变化只在色带内。测试还拒绝同场景重复生成，并检查卸载后图像句柄已释放。这些是 flutter_test 的取样倍率，不能替代手机显示结果。

以下为 Flutter 3.47.8 的观察，四档分别得到相同的调用次数和估算值。预生成路径每次挂载生成 1 次，直接路径 0 次。表中次数与新记录只计 F1 至 F4，**不含准备期录制器、F0 或生成的图像数据**。

| 边界 | 通知 | 主体 / 白圈 paint | 直接组 drawRect | 预生成组 drawImageRect | 新 Picture 份数，两边相同 | 新记录估算 B，直接 / 预生成 |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| none | 两种分别测 | 4 / 4 | 4 | 4 | 4 | 2080 / 1920 |
| body | 只通知白圈 | 0 / 4 | 0 | 0 | 4 | 960 / 960 |
| body | 也通知主体 | 4 / 4 | 4 | 4 | 8 | 2752 / 2624 |
| group | 两种分别测 | 4 / 4 | 4 | 4 | 4 | 2080 / 1920 |

`body + sync=false` 另保留一份主体 Picture，直接组约 448 B，预生成组约 416 B。后者还引用一张图。[估算接口](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L8513-L8518)不保证计入图像，不能据此说预生成少用了 32 B 内存。表里 0 次画图表示没有重新录这一笔，不能用它确定实际采样次数。

[图 11](../../../../knowledge/game/shaders/assets/compositing/texture-strips.png)是三张 3 倍 F4 按原始坐标截取的 384 × 24 色带，依次为直接、3 倍图和 1 倍图放大。图集没有改变实验用的画面。[网页](../../../../knowledge/game/shaders/basics/图层合成实验.html#texture)切换下面一条的来源，另提供假设成本试算。[checkTexture](../../../../tools/check_compositing.cjs) 检查图集尺寸和位置、相等与不等两种读数、刚好持平和开始节省的边界以及无法节省的情况，覆盖 375 像素视口与 WebGL 2 失效。

#### 快照、纹理采样与占用复查

以下限于 Flutter 3.44.1，[清单](manifest.json)中查 `compositing-stripe-snapshot`、`compositing-stripe-sampling` 和 `compositing-stripe-lifetime`。

- **制作。** [Picture.toImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L8528-L8545) 通过 [Picture::toImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture.cc#L42-L49) 进入[异步快照](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture.cc#L225-L247)。[SnapshotControllerImpeller::MakeRasterSnapshot](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/snapshot_controller_impeller.cc#L117-L146) 检查 GPU 状态。[DoMakeRasterSnapshot](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/snapshot_controller_impeller.cc#L22-L69) 按最大尺寸限制目标，请求生成 mip 层，返回带纹理的图像。[DisplayListToTexture](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L1217-L1296) 依能力和格式选普通或 MSAA 离屏目标，分发指令并返回目标纹理。Dart 端拿到 Image 只说明句柄可用。
- **复用。** [Canvas.drawImageRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L8123-L8144) 把图像、源框、目标框及过滤选项交给[原生入口](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/canvas.cc#L450-L468)。[SamplingFromIndex](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/image_filter.cc#L29-L45) 的第 0 档为最近邻。[DisplayListBuilder::drawImageRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L1496-L1513) 记录图像指令。[分发时](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L715-L731)取纹理，[Canvas::DrawImageRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L1190-L1242) 设置来源和采样器。普通纹理分支的 [TextureContents::Render](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/contents/texture_contents.cc#L227-L236) 绑定纹理再请求绘制，[片元程序](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/shaders/texture_fill.frag#L19-L25)仍需采样。本例主动持有图像，与第 6 节的 flow RasterCache 和第 10 节的管线缓存分别检查。
- **估算。** 对无额外边缘的 128 × 8 图，若按每像素 4 B，基级为 4096 B。上面 `generate_mips=true` 时，[MipCount](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/geometry/size.h#L137-L144) 对此尺寸算出请求值 3。若实际分配 128 × 8、64 × 4、32 × 2 三层，紧排合计 5376 B。这只是条件计算，不能默认应用到所有设备。记录真实格式、层数、采样数、行和分配对齐、MSAA 临时附件、解析目标与资源复用。不要把同一纹理的不同视图重复计入。
- **释放。** 生成后立即释放临时 Picture，场景卸载时释放图像和 Shader。异步返回时若场景已销毁，直接释放新图。[Image.dispose](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L2016-L2036) 释放当前句柄，不能保证设备分配同步消失。分开记录生成前、生成峰值、预热后驻留和释放后在途帧结束时的资源。在相同生命周期点减去直接组的基线，报告工具能看到的分配与驻留，缺项留空。

#### 对照图 11b 和 11c 从生成追到采样

1. **分清两份记录。** [图 11b](../../../../knowledge/game/shaders/assets/compositing/texture-path.svg) 右上方 G 从 `StripeImage.create` 的临时录制开始。[endRecording](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture_recorder.cc#L34-L46) 产出 Picture。[快照任务](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture.cc#L222-L247) 在 raster 端请求快照，再将结果交回 UI。对照 [离屏目标选择](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L1217-L1264)、[重放及返回纹理](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L1292-L1296)和[封装图像](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/snapshot_controller_impeller.cc#L64-L69)。右下方 S 才是主体记录里画图那一笔的显示成本。`G + N × S` 只适用于生成一次、同一口径且可相加的估算。不能把 `await` 墙钟时间加到 GPU 时间上。
2. **确认走哪支。** 本例整张图、无颜色滤镜、普通快照纹理。由 [drawImageRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L8123-L8140) 跟到 [kFast](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/canvas.cc#L455-L466)。[分发器](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L715-L731) 取出纹理，调用时省略最后一个约束参数。[默认值](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.h#L234-L240) 也是 `kFast`。[Canvas](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L1205-L1232) 设定源框和过滤，核对 [普通、严格源框及外部纹理分支](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/contents/texture_contents.cc#L161-L180)，本例查 [FS::BindTextureSampler](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/contents/texture_contents.cc#L227-L236)。
3. **复算坐标。** [图 11c](../../../../knowledge/game/shaders/assets/compositing/sample-path.svg) 左侧只画 1 倍整数对齐。`origin=0` 时，原点平移后的位置是 (64.5, 4.5)。[Project](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/geometry/rect.h#L665-L676) 投影的是源矩形，[四个顶点](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/contents/texture_contents.cc#L124-L142) 配对目标角点和纹理角点。[texture_fill.vert](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/shaders/texture_fill.vert#L14-L23) 调用 [IPRemapCoords](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/compiler/shader_lib/impeller/conversions.glsl#L8-L13)，方向系数为负时用 `1 − y`。按图像左上原点，插值到该位置的 UV 为 (0.50390625, 0.5625)。[texture_fill.frag](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/shaders/texture_fill.frag#L17-L25) 采样后乘透明度。若源框带偏移，按源框内的实际位置除以整张纹理的尺寸。
4. **复查采样层。** 对照 [SamplingFromIndex](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/image_filter.cc#L29-L44) 和 [ToSamplerDescriptor](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/skia_conversions.cc#L24-L32)，同时查放大、缩小的 `kNearest` 和层级的 `kBase`。以 Metal 为例，沿 [采样器描述符](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/renderer/backend/metal/sampler_library_mtl.mm#L27-L43) 到 [ToMTLSamplerMipFilter](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/renderer/backend/metal/formats_mtl.h#L349-L357) 的 `MTLSamplerMipFilterNotMipmapped`。这是固定源码的选项，无法代替设备资源检查。
5. **复查读数。** 对照两行 `stripe tiles=1 steps=64 mode=body sync=false`，`bake=false/true` 的 `generations` 为 0/1，`keptBodyBytes` 为 448/416。`texture F4 scale=3` 的 `matchedDiff=0 wrongDiff=7701` 对应图 11 的中、下排。图 11c 右侧只放大一个纹素，九个位置同色并不表示这九点都与直接计算不同。

#### 48 组同机计时

在[上一节的独立工程与设备条件](#片元分档的真机计时)下跑。固定版本、设备、方向、DPR、刷新率、后端、色彩空间与温度。先另取同帧无损输出，按物理坐标裁同一块果冻，核对尺寸、整帧差异点数和最大通道差。小数 DPR、居中偏移、离屏格式与量化都可能影响结果。出现差异先报告，不能算等像素的性能对照。场景假设尺寸与位置在本轮不变，窗口或密度变化后重启该组。

```sh
DEVICE='真机 ID'
ENTRY=test/compositing_profile.dart
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=TEXTURE_SWEEP=true --dart-define=ROUND=1
```

1. 只开 TEXTURE_SWEEP。每对相邻，奇数轮先直接、偶数轮先预生成，轮换起点和片元档位顺序。核对 `profile=true capture=false`、48 行 `n=600` 及 `jelly sweep complete round=1 cases=48`。按 q 结束，恢复温度再跑 ROUND 2、3，最好跑到 6。自动轮测共享已加载的 FragmentProgram。要看冷启动，另用下面的单档命令分别冷启多次，不与轮测混算。
2. **准备期。** 从创建场景到准备好记录 `prepareUs`、DPR、图像尺寸。直接组也创建 Shader，预生成组多了录图、等待 `toImage` 和回调调度。该值是经过时间，排除了共同的程序加载，也不能当纯 GPU 时间。第一次加载、首次建管线及第一次呈现另用时间线核对。
3. **第一帧。** 准备完成后在下一个帧回调挂载果冻。结果中的 `F0` 是该次挂载的引擎帧号，`buildUs` 和 `rasterUs` 来自同一帧报告。缺失时打印 null，不借用后续帧。另从系统时间线量触发到第一张正确画面呈现的延迟，不要把准备时间和两条线程时间直接相加。
4. **持续复用。** [计时窗口](#同机-profile-分档)剔除 120 条有效报告，随后取 600 条，包含复位步。每轮按 steps、MODE、syncBody 配对，分别比较预生成减直接的 UI 与 raster p50/p95。用独立采集查 GPU 执行、带宽、等待和错过呈现期限的帧。记录各轮差值和波动。未分辨差异时不拟合临界次数。调试抓帧、读回像素和资源检查都在计时轮外做。

```sh
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=STEPS=64 --dart-define=MODE=body --dart-define=SYNC_BODY=false --dart-define=BAKE=false
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=STEPS=64 --dart-define=MODE=body --dart-define=SYNC_BODY=false --dart-define=BAKE=true
```

#### 抓一次生成，再查跨帧复用

先用 64 轮查清路径，再分别换成 1、4、16，按三种 MODE 和两种 SYNC_BODY 配对复核。按[抓帧工具设置](#第二轮单独抓帧)选一条。先跑 BAKE=true，再改成 false。不要同时传轮测开关。下列命令沿用上面的 DEVICE 和 ENTRY。

```sh
flutter build ios --config-only --profile --no-codesign --no-pub -t "$ENTRY" --dart-define=STEPS=64 --dart-define=MODE=body --dart-define=SYNC_BODY=false --dart-define=BAKE=true --dart-define=CAPTURE=true --dart-define=START_ON_TAP=true
flutter run --debug -d "$DEVICE" -t "$ENTRY" --dart-define=STEPS=64 --dart-define=MODE=body --dart-define=SYNC_BODY=false --dart-define=BAKE=true --dart-define=CAPTURE=true --dart-define=START_ON_TAP=true
```

- **生成前后。** Xcode Metal 用 Profile，Android RenderDoc 按上文用可调试包。确认启动日志与实际图形 API。看到粉色横条时程序已加载，色带还未生成。在支持的工具里先开始连续采集再点屏幕。找离屏目标及其写入，核对尺寸、格式、轮数、可能的 resolve 和 mip 生成。可用 `Picture Snapshot` 或 `Picture Snapshot MSAA` 辅助定位。快照可能在首次上屏前单独提交，单帧工具若漏掉它，生成成本和生产者标为未捕获。
- **复用期。** 再单独预热后抓 F3、F4 和相邻帧，按白圈中心定位。在 (80, 32) 和整条色带反查附件，记录实际裁剪与覆盖。直接组找[运行时程序与参数](#f4-的色带由谁着色)。预生成组从纹理填充的采样绑定追到图像，查资源标识、期间写入和内容。确认同一资源跨帧被读且未重新生成，排除当帧中间图、交换缓冲和仅仅复用地址。分开捕获时无法关联资源就保留未知。
- **判断。** 只在同一计量口径下用 `N × (D − S) > G`。例如用同设备的 GPU 时间，G 为额外生成工作，D、S 分别为每次相同覆盖的直接与采样工作，不把 `prepareUs` 填进 G。D 大于 S 才有候选起点，严格节省的最小整数是 `floor(G / (D − S)) + 1`。N 从首次显示数到图像失效，双方都跳过的帧不算。若重做多次、覆盖不同或首用成本特殊，逐次比较两边实际总工作并计入所有生成，避免相减不同区间的分位数。只有整帧数据就只报告整帧差异。最后独立检查首显延迟、持续帧预算和内存峰值。

**已验证范围。** 新建独立工程静态分析和全部 11 项测试通过，两个图集可复现。另在测试环境检查了点击后生成、显示 F0、移动至 F4 和卸载。Android arm64 profile 的轮测、直接和预生成抓帧入口已生成 AOT 与着色器资源。没有移动真机采集，尚不确定首次实际延迟、纹理格式及驻留量、真实采样或重算次数、各阶段时间和各档临界次数。

### 改色与缩放的逐帧验证

[第 12 节](../../../../knowledge/game/shaders/basics/渲染管线与图层合成.md#12-色带换颜色或改大小什么时候必须重新生成纹理)先预测，旧图在目标换色时会保留原色，放大时能覆盖新范围但可能少细节。目标恢复后原图有机会重新匹配。把换色放到画图时处理，作为检验「换色一定要重做」的反例。

#### 单变量与逐帧读数

更新[独立工程](#flutter)里的[测试](../../../../tools/compositing_test.dart)、[入口](../../../../tools/compositing_profile.dart)和[片元程序](../../../../tools/compositing_stripe.frag)。后者增加第二个浮点参数 `uSwap`，沿用原资源声明，须重新编译。第 10、11 节的原图集复查哈希不变。

```sh
flutter test --no-pub test/compositing_test.dart -r expanded --plain-name '色带失效' --dart-define=EXPORT_CHANGES=true
shasum -a 256 build/stripe-changes.png build/stripe-pair.png
```

- `changePlan` 取四档片元轮数 × 三种边界 × 两种触点通知 × 两类改变 × 三条路径，共 144 组。额外 24 组仅检验改色时画图加矩阵。F0、F1 为 A，F2、F3 为 B，F4 恢复 A。固定 160 × 96，圆心 y = 52，x 依次为 40、60、80、100、120，白圈样式和顺序沿用第 5 节。循环播放时 F4 回 F0 只移白圈。
- `CHANGE=color` 始终为 [16,144) × [28,36)，只把 `uSwap` 从 0 切到 1 又切回 0。原波纹计算不变，最终交换 R、B。另测 `POLICY=remap`，保留 A 图，B 时用矩阵把 (R,G,B,A) 变成 (B,G,R,A)，恢复时撤销。只适用于这次可以从旧像素算出的颜色变化。
- `CHANGE=scale` 始终保持 `uSwap=0`。只改变色带在果冻内的大小，中心固定为 (80,32)。A 缩放为 0.5，范围 [48,112) × [30,34)。B 为 1，范围同改色组。直接与重做用同一局部变换，图像采样固定最近邻。测试倍率一直是 1，和第 11 节改变取样倍率的反例分开。
- `direct` 根据当前参数直接画。`old` 始终使用 F0 那张图，缩放时仍更新目标矩形。`refresh` 只保留一个版本，F2、F4 都重新生成，F3 沿用。两种通知都在 F2、F4 额外通知主体，连故意拿错图的 old 也一样，排除单纯没有标脏造成的旧画面。

`_editedFrames` 每组先跑无取图轮，F0 单列，F1 至 F4 用 `_observeStep` 检查真实层对象、录制器和 Scene 组装。另行重新挂载关闭探针，每步只推进一次，检查取图前后 paint 计数、触点与白圈右缘。按帧比较整个 61440 字节 rawRgba，任一通道不同就算一个像素。验证同路径的六种设置一致，独立检查交换通道、色带边缘、F3 保持和 F4 恢复。导出只用已读取的字节。

Flutter 3.47.8 下 48 组 refresh 和 24 组 remap 对应的 240 和 120 对整帧都与 direct 一致。old 的 F0、F1、F4 也一致，F2 和 F3 的错误均限于色带内，分母为 1024。点数不代表误差幅度或耗时。

| old 相对 direct，每帧不同的像素 | 1 轮 | 4 轮 | 16 轮 | 64 轮 |
| --- | ---: | ---: | ---: | ---: |
| 换色 F2、F3 各自 | 1024 | 1024 | 1024 | 1024 |
| 放大 F2、F3 各自 | 976 | 977 | 980 | 982 |

| 从挂载开始累计的操作 | F0 | F1 | F2 | F3 | F4 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 主体 paint，body 且 sync=false | 1 | 1 | 2 | 2 | 3 |
| 主体 paint，其他五种设置 | 1 | 2 | 3 | 4 | 5 |
| 白圈 paint，全部设置 | 1 | 2 | 3 | 4 | 5 |
| 图像生成，direct | 0 | 0 | 0 | 0 | 0 |
| 图像生成，old 或 remap | 1 | 1 | 1 | 1 | 1 |
| 图像生成，refresh | 1 | 1 | 2 | 2 | 3 |

这里数的是应用显式创建的色带图像，排除验证用的整帧读回。测试检查生成前后的句柄身份和尺寸，发布替换图后释放旧句柄，卸载时释放当前句柄。等待期间旧图仍有效。只包主体且只通知白圈时，F1、F3 可接回原主体，F2、F4 则重录主体与白圈。其余设置仍按[第 8 节](#对齐录制和组装)的通知及边界规则执行。

[图 12](../../../../knowledge/game/shaders/assets/compositing/stripe-pair.png)取 64 轮 F2。左列改色，右列缩放，三行依次为 direct、old、refresh。[回放图集](../../../../knowledge/game/shaders/assets/compositing/stripe-changes.png)每行五帧，每档依次放四行改色和三行缩放，改色第四行为 remap。两张都取 body、sync=false。[实验页](../../../../knowledge/game/shaders/basics/图层合成实验.html#changes)切换帧与档位并放大色带，改变边界与通知时复用相同像素，只切换计数。[checkChanges](../../../../tools/check_compositing.cjs) 检查图集定位、读数、窄屏和无 WebGL 2 场景。

#### 失效条件与固定源码

对照 Flutter 3.44.1 的[清单](manifest.json)中 `compositing-stripe-change-color`、`compositing-stripe-change-scale`、`compositing-stripe-change-cost`。

1. **通知和内容。** [CustomPainter.addListener](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/custom_paint.dart#L152-L163) 转接监听，[RenderCustomPaint.attach](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/custom_paint.dart#L545-L550) 挂上 markNeedsPaint。更新 [setFloat](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L6076-L6079) 只写参数。录制时 [ReusableFragmentShader::shader](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/fragment_shader.cc#L110-L126) 会复制当时的值。旧 DisplayList 或已生成的图像不会自动变成新颜色。用[颜色矩阵](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L4105-L4119)处理现有颜色时，[ColorFilter::initMatrix](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/color_filter.cc#L30-L43) 转换矩阵，[Paint::paint](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/paint.cc#L134-L144) 关联过滤器。不能由少生成一张图推断调色免费。
2. **内容正确与采样充分分开判断。** [Canvas::scale](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/canvas.cc#L112-L122) 记录坐标变换。[TextureContents::Render](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/contents/texture_contents.cc#L124-L142) 分别处理源纹理坐标和目标顶点。[最近邻与双线性](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L1039-L1054)使用已有样本。本轮只实测最近邻。若应用只要求某个可接受的误差，应预先设画质标准，不能把缩放一概等同于失效。
3. **重新生成和复用。** 沿用[第 11 节的快照和资源寿命](#快照纹理采样与占用复查)。判断缓存能否复用时，先核对程序、轮数、已烘入的颜色和局部坐标，再核对目标采样密度、设备倍率、像素对齐、过滤与色彩空间。可在合成时调整的参数可以独立处理。旧内容若无法满足目标，仍可直接着色或找到另一个匹配版本。实验的 refresh 只留一个版本，未验证多版本缓存策略。

#### 图 12b 的换色分支与失效判据

[图 12b](../../../../knowledge/game/shaders/assets/compositing/change-path.svg)、图 13b、图 14b 都是手绘路径图。以下原生和框架函数固定为 Flutter **3.44.1**（`924134a44c189315be2148659913dda1671cbe99`）。运行数字来自 Flutter **3.47.8** 的独立测试。图中的输入规则、最新号和画质策略由[共用入口](../../../../tools/compositing_profile.dart)定义。网页只回放实验结果。

1. **找出谁让主体重录。** 查 `JellyScene._jelly`、`prepareStep`、`commitStep` 和 `_StripeContent.publish`。`change != null` 时，[_MergingListenable.addListener](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/foundation/change_notifier.dart#L495-L505) 把 [画笔转交的监听](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/custom_paint.dart#L152-L163) 挂到每个输入。[attach](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/custom_paint.dart#L545-L550) 传入的函数由 [notifyListeners](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/foundation/change_notifier.dart#L430-L436) 调用，再查 [markNeedsPaint](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/object.dart#L3326-L3351) 的已标脏分支。`old` 路径也通知，`replacement == null` 才是继续持有旧图的原因。`sync=true` 同一步的两个通知不能直接算成两次 paint。
2. **从矩阵追到录制。** `swapRedBlue` 的第 1、3 行交换 R、B。[Dart 矩阵](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L4305-L4308) 变为 20 个浮点数，[原生转换](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/color_filter.cc#L30-L43) 归一化偏移列，本例该列全零。看 [drawImageRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/canvas.cc#L460-L466) 如何读 [Paint](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/paint.cc#L134-L144)。[DrawImageRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L1514-L1527) 先[设属性](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L373-L379)，对照 [矩阵指令](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L297-L317) 和 [画图指令](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L1496-L1512)。矩阵是画笔状态，不能把它算作一张新图。
3. **从重放追到取色。** 确认 [setColorFilter](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L237-L241) 和 [drawImageRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L715-L731) 使用带属性的画笔及[默认 kFast](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.h#L234-L240)。[DrawImageRect](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L1205-L1232) 先尝试优化。检查 [滤镜种类](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L67-L71)、[排除条件](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L450-L465)与[矩阵分支](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L488-L522)。本例无额外图像滤镜、反色或蒙版模糊，源框非严格约束。命中后即返回，不能再把下面的普通 `TextureContents` 路径算一次。看 [DrawImageRectAtlasGeometry](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/contents/atlas_contents.cc#L46-L73) 如何配对位置与 UV，[Render](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/contents/atlas_contents.cc#L311-L362) 绑定输入、4 × 4 矩阵和偏移向量，[片元程序](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/shaders/filters/color_matrix_color_filter.frag#L47-L59) 依次采样、解除预乘、矩阵乘加、限制范围并重新预乘。抓帧要核对实际分支，不能将类名解释成另建纹理图集的证据。
4. **对齐图中一格。** 在上面的测试输出查 `pixel color steps=64 body sync=false`。`old` 是 `[0, 0, 1024, 1024, 0]`，其余三行全为零。`_editedFrames` 的 `edit` 行给出累计次数，像素断言在测试中搜 `final x0`。由第 10 节的 (255,125,125,255) 交换通道，F2 正确值为 (125,125,255,255)。另看 `pixel scale` 的 `old` 行，64 轮为 `[0, 0, 982, 982, 0]`。在 `_placeStripe` 核对平移、缩放和原点，再按[源框投影](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/geometry/rect.h#L665-L676)与[最近邻描述符](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/skia_conversions.cc#L24-L32)复算。两条路径比较的是当前目标是否匹配，测试未使用引擎自动判定内容失效。

#### 变化帧与复用帧的同机计时

沿用[同机条件](#48-组同机计时)。先分开录制无损画面和计时，按相同部件原点、物理尺寸、方向及色彩空间逐帧核对。真机像素若不等，记录差异点和最大通道差。old 是故意保留的错误对照，不能拿它在 F2、F3 的用时证明同画质收益。

```sh
DEVICE='真机 ID'
ENTRY=test/compositing_profile.dart
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=CHANGE_SWEEP=true --dart-define=ROUND=1
```

- 只开 CHANGE_SWEEP。每组重新挂载，按四档、三种边界、两种通知分别跑 color、scale 及三条主路径。同一设置的三条路径相邻。奇偶轮反转档位、变化类别和通知顺序，逐轮轮换边界与路径起点。检查启动行 `profile=true capture=false`，保存 144 行 `n=600` 及其分步数据，等到 `jelly sweep complete round=1 cases=144` 后按 q。恢复相近温度，再把 ROUND 改为 2、3，条件允许跑到 6。整轮较长，可先用下面的单档命令，分批轮换配对。
- 准备与首次 F0 的读法同第 11 节。本节改变推进方式。上一个位置的[帧后回调](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/scheduler/binding.dart#L1342-L1358)启动下一步准备，`prepareStep` 等待新图就绪，再[请求下一帧](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/scheduler/binding.dart#L608-L620)，由 `commitStep` 一起切换图像和触点。三条主路径和换通道对照都串行推进，保留顺序，无法保证每步间隔相等。并发生成、快速连续手势和丢弃过时结果不在本轮范围内。
- 只接收已登记轨迹位置的帧号，前 120 条报告预热，随后 600 条汇总。另按 `step=F0…F4` 分组统计，检查每个位置样本数，理想情况下各 120 条。首次挂载的 F0 另列，分步 F0 是复位。映射记录提交步骤，不证明全部呈现。先比较每轮同档同设置下 refresh 与 direct 的 F2、F4，再看 F1、F3，另报复位。缩放时 F2 画面更大，F4 更小，不能把这两帧的差直接算成生成成本。
- `prepareP50/P95(us)` 是每步从开始准备到 Future 返回的经过时间，包含异步调度，不含其后等下一次帧回调的间隔。refresh 的 F2、F4 还包括录制快照、等待图像。直接组改参数发生在提交步骤。位置切换前的同步工作可能计入前一帧，端到端等待也可能跨越多个刷新周期。保留 UI build、raster、GPU 各自时间以及系统追踪中从准备开始到首张正确图呈现的延迟。不要相加各自的分位数。
- 另跑下列单档，换 `POLICY=direct/old/refresh` 中的一个值，改变 `CHANGE=color` 或 `scale`。remap 只支持 color，需要单独补测。单档不传 BAKE、TILES 或其他轮测开关。保留每轮差值及离散范围，检查复用次数能否抵消重新生成成本、等待和内存峰值，无法区分时保留未知。

```sh
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=STEPS=64 --dart-define=MODE=body --dart-define=SYNC_BODY=false --dart-define=CHANGE=color --dart-define=POLICY=refresh
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=STEPS=64 --dart-define=MODE=body --dart-define=SYNC_BODY=false --dart-define=CHANGE=color --dart-define=POLICY=remap
```

#### 捕获 F2 换图、F3 复用和 F4 恢复

按[平台工具设置](#第二轮单独抓帧)选用 Xcode Metal Profile 或 Android RenderDoc 可调试包。下面以放大为例，各组只改一项并核对启动行与实际后端。开启 CAPTURE 不汇总耗时。Android 调试捕获只用于辨认路径。

```sh
flutter build ios --config-only --profile --no-codesign --no-pub -t "$ENTRY" --dart-define=STEPS=64 --dart-define=MODE=body --dart-define=SYNC_BODY=false --dart-define=CHANGE=scale --dart-define=POLICY=refresh --dart-define=CAPTURE=true --dart-define=START_ON_TAP=true
flutter run --debug -d "$DEVICE" -t "$ENTRY" --dart-define=STEPS=64 --dart-define=MODE=body --dart-define=SYNC_BODY=false --dart-define=CHANGE=scale --dart-define=POLICY=refresh --dart-define=CAPTURE=true --dart-define=START_ON_TAP=true
```

1. 在粉色横条出现后先开连续捕获再点屏幕，记录初始化和一次完整循环。按白圈中心 x = 60、80、100、120 对齐 F1 至 F4。快照可能独立提交，回查 F1 到 F2、F3 到 F4 之间的命令。只看到 F2 上屏不能确认新图在何时生成。
2. 改色时在 (80,32) 追到最终写入者。direct 找片元程序和 uSwap，old 检查旧图是否原样采样，refresh 查新图写入和首次使用，remap 查旧图来源、通道交换及附加处理。缩放时再查 (20,32)，记录图像实际大小、来源和目标区域、采样器、裁剪及离屏附件。原点的小数偏移可能使图像多一行或一列，不能只拿逻辑尺寸乘 DPR 代替抓帧。
3. F3 查是否复用同一图像、是否实际需要着色色带。区分采样旧图、沿用上屏像素和当帧重做。F4 检查恢复时重新生成或再次使用 A 的证据。比较生成前、两图交接、稳定复用和在途工作结束后的资源。Dart 释放旧句柄不能证明显存立即下降。工具不能关联多帧资源或计时时，明确记录缺项。

**验证范围。** Flutter 3.47.8 新建独立工程静态分析与全部 12 项测试通过，四张图集可复现。另在测试工程用点击入口跑了 64 轮缩放 refresh 的两个循环，3 倍下图像依次在 192 × 12 和 384 × 24 之间切换，核对触点顺序与卸载。Android arm64 profile 的轮测、改色重做、放大旧图、通道交换入口已生成 AOT 与着色器资源。未在移动真机计时或捕获，实际采样画质、缓存与资源寿命、刷新延迟和各阶段收益仍未测得。

### 连续拖动与异步交付

[第 13 节](../../../../knowledge/game/shaders/basics/渲染管线与图层合成.md#13-连续拖动时怎样防止晚到的旧纹理盖回新画面)先预测，直接替换会让晚到的旧请求覆盖新图。按最新请求号验收能保住新结果，但已开工的图仍要处理。合并待办能跳过中间请求，最新图也可能等得更久。先测正确性，另跑无人工延迟的 profile。

#### 固定输入与放行次序

沿用[独立工程](#flutter)，更新[入口](../../../../tools/compositing_profile.dart)和[测试](../../../../tools/compositing_test.dart)，片元程序不变。只跑本轮三项测试并导出图集可用下列命令。

```sh
flutter test --no-pub test/compositing_test.dart -r expanded --plain-name '异步拖动' --dart-define=EXPORT_DRAG=true
shasum -a 256 build/drag-frames.png build/drag-pair.png
```

改色的 A、B 是桃色、蓝色，缩放的 A、B 是 64 × 4、128 × 8。[上一节](#单变量与逐帧读数)的画面尺寸、采样与触点不变。这次在连续三个输入点改变参数，以便旧请求未交付时再来两个请求。等图期间保留已发布的**整条色带及其目标矩形**。缩放时会暂时保留小图的显示尺寸，与上节把小图拉大的反例分开。

| 观察点 | F0 | F1 | F2 | F3 | F4 | H1 | H2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 白圈中心 x，y = 52 | 40 | 60 | 80 | 100 | 120 | 120 | 120 |
| 最新请求号 | 0 | 1 | 2 | 3 | 3 | 3 | 3 |
| 目标 | A | B | A | B | B | B | B |
| late 直接替换或丢弃，交付号 | — | — | — | — | 3 | 1 | 2 |
| late 合并，交付号 | — | — | — | — | — | 1 | 3 |
| fifo 直接替换或丢弃，交付号 | — | — | — | — | 1 | 2 | 3 |
| fifo 合并，交付号 | — | — | — | — | 1 | — | 3 |

- 初始图 #0 在挂载前做好。F1 至 F3 不等上一张图交付。H1、H2 在停手后观察，没有新触点。相同参数也重新编号。为隔离交付策略，不按内容查找缓存。
- `StripeDrag._run` 调用真实的 `StripeImage.create`。每个请求先设置参数并录完 Picture，再等图像。late、fifo 用 [Completer](https://api.dart.dev/dart-async/Completer-class.html) 控制结果何时交给应用。放行时若真实生成还没完成，就继续等它。不能用放行时刻推断 GPU 执行或原生回调顺序。
- `replace` 是故意保留的错误对照。`discard` 也发三次，只收最新编号。`merge` 在版本检查之外，只保留一个在途请求和一个可覆盖的待办。#2 被 #3 替代，#1 结束才启动 #3，无法按 3、1、2 交付。乱序试验的第一个放行位置留空，最后一个位置给 #3。这个安排用于演示等待，不能作为速度排名。
- `_dragRun` 每组独立挂载两次。第一轮不取图，第二轮逐步取 160 × 96、倍率 1 的 rawRgba。用 `_dragReference` 在相同触点下分别直接画 A、B。先确认整帧等于已采用编号对应的画面，再统计相对最新目标的差异。另核对触点、画笔次数、当前句柄身份和每一步的释放情况。靠显式放行控制先后，16 ms 只用于推进测试时钟。

#### 逐帧读数与资源账目

Flutter 3.47.8 下四档 × 三种边界 × 两种通知 × 两类改变 × 三种策略 × 两种顺序，共 288 组，每组 7 个观察点。各格为已发布图像的编号。

| 顺序与策略 | F0 | F1 | F2 | F3 | F4 | H1 | H2 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| late 直接替换 | 0 | 0 | 0 | 0 | 3 | 1 | 2 |
| late 丢弃过时 | 0 | 0 | 0 | 0 | 3 | 3 | 3 |
| late 合并 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |
| fifo 直接替换 | 0 | 0 | 0 | 0 | 1 | 2 | 3 |
| fifo 丢弃过时或合并 | 0 | 0 | 0 | 0 | 0 | 0 | 3 |

2016 个观察点与对应已发布编号的直接着色结果逐字节一致。改与最新目标比较，编号奇偶相同则差异为 0，奇偶不同则只在色带内有差异。改色四档均有 1024 个像素不同，缩放在 1、4、16、64 轮各为 1022、1021、1024、1016。F2 仍在显示 #0，恰好与目标 #2 同为 A。late 直接替换的 H1 从 #3 退回 #1，两张同为 B。仅查像素会漏掉编号回退，仅查末帧会漏掉 fifo 的中途错误。

| 策略 | 新开工 / 生成完成 | 交付后采用 | 交付后丢弃 | 未开工就合并 | H2 已释放 / 卸载后已释放 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 直接替换 | 3 / 3 | 3 | 0 | 0 | 3 / 4 |
| 丢弃过时 | 3 / 3 | 1 | 2 | 0 | 3 / 4 |
| 合并请求 | 2 / 2 | 1 | 1 | 1 | 2 / 3 |

- 新生成数排除初始图和验证用读回。释放数包含初始图。F0 至 F3 均未释放。F4、H1、H2 的累计释放数，直接替换与丢弃均为 1、2、3，合并在 late 为 0、1、2，在 fifo 为 1、1、2。H2 各留一张。用 [Image.debugDisposed](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L2039-L2051) 逐个检查 Dart 句柄。
- `started` 数启动生成的请求，`made` 数图像已返回的请求。测试逐步核对开工数及交付后的去向，H2 才要求生成完成数等于开工数。等放行的图可能已生成。合并组在途峰值为 1，其他组为 3，均含正在等待放行的请求。
- 只包主体、只通知白圈时，F0 至 F3 主体累计 paint 仍为 1。late 的 F4、H1、H2，直接替换为 2、3、4，丢弃为 2、2、2，合并为 1、1、2。其他五种设置在移动时主体跟着画。停手后若发生替换，未隔开主体与圈的组还可能带着白圈重录。
- 另测两种退出时机，受控组不放行就卸载，live 组发出请求后立即关闭。清空待办并等在途任务结束。三种策略都核对了无待办、无在途、未发布迟到图、已生成的句柄全部释放。未模拟设备丢失或生成失败。

[图 13](../../../../knowledge/game/shaders/assets/compositing/drag-pair.png)取 64 轮改色的 late，三行依次是 replace、discard、merge，三列是 F4、H1、H2。[图集](../../../../knowledge/game/shaders/assets/compositing/drag-frames.png)每行 7 格，按轮数、改变项、顺序、策略排列。取 body、sync=false。[网页](../../../../knowledge/game/shaders/basics/图层合成实验.html#drag)回放截图和读数。[checkDrag](../../../../tools/check_compositing.cjs) 检查 336 个位置的编号、像素差、开工及释放数，覆盖窄屏和无 WebGL 2 场景。

#### 请求号与生命周期的源码边界

Flutter 3.44.1 的[证据清单](manifest.json)查 `compositing-stripe-race`、`compositing-stripe-lifetime-async`。策略由应用实现，源码只核对下面的机制。

1. [Picture.toImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L8528-L8545) 返回 Future。[Picture::DoRasterizeToImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture.cc#L225-L247) 发起快照并把回调送回 UI，[创建图像句柄并回调 Dart](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture.cc#L212-L221)。[生成时复制的参数](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/fragment_shader.cc#L110-L126)对应当时那一笔。丢弃结果不能取消早先已提交的 GPU 工作。
2. [State.mounted](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/widgets/framework.dart#L968-L973) 只反映 State 是否挂载。本例另用 `_closed` 标记场景结束，收到输入时递增 `latest`，合并待办时也更新。版本检查放在最后一次等待之后，检查通过立即发布。若改为先等待再录制，需保留各请求独立的参数，不能跨等待共用会被修改的 Shader。
3. [ValueNotifier.value](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/foundation/change_notifier.dart#L552-L564) 赋同值不发变化通知。[画笔监听](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/custom_paint.dart#L545-L550)仍会收到图像替换的独立通知。新图交给当前内容持有，替换时[释放旧句柄](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L2016-L2036)，未被采用的新图在 finally 释放。Dart 句柄释放不等于 GPU 在途资源立即回收。

#### 图 13b 的两次等待和句柄交接

沿[图 13b](../../../../knowledge/game/shaders/assets/compositing/delivery-path.svg)走一次 `discard + late`。日志里 `shown` 是应用接受的编号，屏幕首次呈现时间另查。

1. **从请求到 Future。** 搜 `StripeDrag.request`、`_run`、`_makeDragStripe` 和 `StripeImage.create`。每个已开工请求都在等待前[复制 uniform](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/fragment_shader.cc#L110-L125)并[结束录制](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture_recorder.cc#L34-L46)。[Dart toImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L8528-L8545) 通过 [Picture::toImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture.cc#L42-L49)、[RasterizeToImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture.cc#L142-L148) 进入 [DoRasterizeToImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture.cc#L159-L181)。对照 [raster 和 UI 两处调度](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture.cc#L225-L247)、[UI 回调](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture.cc#L188-L221)与 [_futurize](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L9204-L9226)。图示取成功返回图像的分支。没有图像时回调空值，不能按成功发布记账。不要把两个任务执行器当成硬件线程数。
2. **从 Future 到应用放行。** `_Gate.open` 决定是否可以继续，`_Gate.done` 在 `finally` 中完成，`release` 等后者。若门先打开还得等图，若图先到还得等门。`_run` 的 `ready` 在门前，`drop` 或 `publish` 在门后。`merge` 只在 `finally` 中接下一单，和 `replace/discard` 的在途数不同。候选号与输入时更新的 `latest` 比较，检查后到发布之间没有下一次等待。
3. **从持有到释放。** `_dragRun` 用 `onMade` 留下句柄供断言，检查当前图与 `handles[q.shown]` 相同且未释放。未采用的结果看 `owned?.image.dispose()`，已采用的旧图看 `_StripeContent.publish`，退出看 `close`、`_drained` 和 `_StripeContent.dispose`。[创建句柄](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L1980-L1986)时登记到集合，[Image.dispose](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L2026-L2036) 移除当前句柄，仅集合为空才调 [_Image.dispose](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L2244-L2263)。[CanvasImage::dispose](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/image.cc#L40-L43) 重置其引用并清除包装。`debugDisposed` 能核对应用句柄，无法证明所有绘制记录和设备资源都已释放。
4. **按编号交叉核对。** 查 `drag color steps=64 body sync=false late` 的三行。H1 对应数组下标 5，`replace/discard` 的 `diff` 都是 0，`released` 都是 2，`shown` 分别为 1 和 3。`merge` 的 `started` 从 F4 的 1 到 H1 的 2，核对最终句柄键只有 0、1、3。对照 `fifo` 的 H1，再查两项卸载测试。这些数字来自受控交付，不能外推自然交付的等待时间。

#### 自然交付的 profile 复查

按[同机条件](#48-组同机计时)记录真机、系统、Flutter 和引擎版本、后端、图形 API、方向、DPR、刷新率、温度及供电。正常计时不要开启 TRACE_DRAG、CAPTURE 或指定放行顺序。

```sh
DEVICE='真机 ID'
ENTRY=test/compositing_profile.dart
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=STEPS=64 --dart-define=CHANGE=color --dart-define=MODE=body --dart-define=SYNC_BODY=false --dart-define=DRAG=discard
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=DRAG_SWEEP=true --dart-define=ROUND=1
```

1. 每次只运行一条。单组把 DRAG 分别换成 replace、discard、merge，看到汇总后按 q。自动轮测只开 DRAG_SWEEP，确认 `delivery=live`，144 个 `n=600` 汇总和 `jelly sweep complete round=1 cases=144`。结束按 q，降温后改 ROUND 为 2、3 重跑，条件允许跑满 6 轮。长时间运行受热影响时，改为单组轮换。不要混入上节的 POLICY 或 BAKE。
2. live 使用 [Ticker](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/scheduler/ticker.dart#L271-L282)，每回调推进一个位置，不等新图。循环顺序为 F0、F1、F2、F3、F4、H1、H2。下一圈 F0 另外请求恢复 A，编号持续递增。两个停留位置不发请求。与上一节等图推进的协议不同。实际完成顺序依设备而变，可能没有乱序，合并组也可能每次都来得及开工。
3. 首次准备和 F0 另记。按已登记的引擎帧号过滤报告，跳过 120 条，取随后 600 条。保留每组和各位置的 build、raster p50/p95 及样本数。H1、H2 若未产生对应报告就记缺失。不要把发出请求、Future 完成、应用发布、画笔重录和屏幕呈现视作一一对应。
4. 队列汇总从初始图准备好统计到计时回调打印，含预热及报告批次的尾部，和 600 条帧报告不同窗。记 requests、started、made、published、staleWrites、dropped、skipped、pending、inFlight、peak、failed。尚有在途时不要把它们计作已丢弃。`latestPublished` 只计发布时仍最新的结果，`requestToPublishP50/P95(us)` 从收到对应请求到采用结果前一刻，含待办等待，最多取前 2048 个有效样本，无样本记 NA。取不到新图的请求不会进入该分布，要一起报告被覆盖、丢弃和未完成数。
5. **先判正确性。** 看是否采用旧号、最新图出现前旧图保持多久、最新结果是否一直没机会显示。再看各轮同设置的 UI、raster 和独立的 GPU 计时。另开单组加 `--dart-define=TRACE_DRAG=true`，在 DevTools 时间线查 `stripe.request/start/ready/skip/drop/publish` 和各观察点事件，用请求号关联。ready 是取得图像句柄，publish 是应用换图。帧后事件中的 shown 也可能在呈现前再次被替换。要测输入到第一张正确画面的延迟，还要用系统呈现记录和实际像素确认，不能用发布分位数代替。追踪开启时的时间单列。

#### 手动放行与帧捕获

按[平台工具设置](#第二轮单独抓帧)选一条。先看 64 轮改色，再切换 scale。每轮只改一项，重复三种 DRAG 和两种 DELIVERY。此处的 CAPTURE 关闭计时汇总。

```sh
flutter build ios --config-only --profile --no-codesign --no-pub -t "$ENTRY" --dart-define=STEPS=64 --dart-define=CHANGE=color --dart-define=MODE=body --dart-define=SYNC_BODY=false --dart-define=DRAG=replace --dart-define=DELIVERY=late --dart-define=CAPTURE=true --dart-define=START_ON_TAP=true
flutter run --debug -d "$DEVICE" -t "$ENTRY" --dart-define=STEPS=64 --dart-define=CHANGE=color --dart-define=MODE=body --dart-define=SYNC_BODY=false --dart-define=DRAG=replace --dart-define=DELIVERY=late --dart-define=CAPTURE=true --dart-define=START_ON_TAP=true
```

- Xcode Metal 使用 Profile，Android RenderDoc 使用可调试包，核对后端。看到粉色横条后开始采集，点一次显示 F0。再点六次，依次推进 F1 至 H2。每次等对应 `drag F1` 等日志和画面稳定再点下一次，H2 后停住。重启再试 fifo。手动点击间隔与生成性能无关。
- 用日志对齐请求号和阶段，逐帧核对圆心、色带中心 (80,32)、边缘 (20,32) 与整帧。生成命令可能在 F1 至 F3 就已提交，不能只抓 H2。沿[快照写入与采样路径](#快照纹理采样与占用复查)找生产者、目标尺寸、写入和首次使用，查 #2 在合并组有无制作请求。采样处可能被裁掉，丢弃时也可能没有新画面提交。若两张图同色同尺寸，必须结合应用编号、资源及命令时间关联，证据不足就保留未知。
- 对照准备前、多个结果在途、交接、停手和卸载后的资源寿命、驻留与峰值。人为持图会改变峰值，另以 `DELIVERY=live` 采自然播放。调试捕获和手动交付都不用于性能排名。

**验证范围。** Flutter 3.47.8 全新独立工程静态分析和全部 15 项测试通过，六张图集可复现。另在测试工程核对了三种策略的手动乱序和自动播放入口。Android arm64 profile 轮测、三种策略的单组配置都已生成 AOT 与 Shader 资源。没有移动真机计时或帧捕获，实际回调先后、首张正确画面的延迟、GPU 工作量、显存和各策略的耗时差仍未知。

### 拖动预览与高清恢复

[讲义第 14 节](../../../../knowledge/game/shaders/basics/渲染管线与图层合成.md#14-拖动时先看预览停手后怎样恢复高清画面) · [交互回放](../../../../knowledge/game/shaders/basics/图层合成实验.html#preview) · [固定来源](manifest.json)中的 `compositing-preview-resolution`、`compositing-preview-iterations`、`compositing-preview-restore`。

**先预测。** 同一目标下，减少采样点可能出现台阶，少算几轮可能改变花纹。最后一张预览和高清图要求的颜色与显示尺寸可以相同，只按改色或缩放参数验收挡不住质量回退。预览能否更早上屏、能否抵消多一次高清生成，留给真机验证。

#### 只改拖动期间的生成方式

按[独立工程](#flutter)复制最新的[测试](../../../../tools/compositing_test.dart)、[共用入口](../../../../tools/compositing_profile.dart)和[同一个 Shader](../../../../tools/compositing_stripe.frag)。在工程根目录运行。

```sh
flutter test --no-pub test/compositing_test.dart -r expanded --plain-name '拖动预览' --dart-define=EXPORT_PREVIEW=true
shasum -a 256 build/preview-*.png
```

- 统一按第 13 节的 discard 验收，不合并，不做颜色后处理，显示时用最近邻。F0 是完整质量 A，F1、F2、F3 各请求 B、A、B。改色组 A 桃色、B 红蓝互换，均为 128 × 8。缩放组同色居中，A 64 × 4、B 128 × 8。白圈 y = 52，x 依次是 40、60、80、100、120。F4 代表明确的松手信号，内容仍要 B，H1、H2 停在 x = 120。未模拟手势识别或计时防抖。
- `stripeQuality` 的 full 始终用原尺寸和轮数。half 仅将离屏录制倍率和原点各乘 0.5，缩放 A 做成 32 × 2，B 做成 64 × 4。fewer 仅将片元轮数从 1、4、16、64 分别改成 1、1、4、16。1 轮不变，不追加恢复。尺寸为测试倍率 1 的读数。设备上按实际 DPR 与原点小数偏移向上取整，记录真实源矩形和图像尺寸。
- 固定 4 档 × 2 种内容 × 2 种交付 × 3 种画质策略 × 3 种边界 × 2 种触点通知，共 288 组。`_previewRun` 每组先不取样再重新挂载取样，分别检查触点、画笔计数、图像尺寸、轮数、采用编号、开工与释放。用相同画面直接着色的 `_dragReference` A、B 两套基准，逐帧比 160 × 96 的 rawRgba，共 2,016 个取样点。六种边界与通知组合的对应帧完全一致。每步 pump 的 16 ms 只推进测试时钟。
- [完整图集](../../../../knowledge/game/shaders/assets/compositing/preview-frames.png)每行七列 F0 至 H2，行从外向内按轮数升序、color/scale、fifo/late、full/half/fewer 排列，取只包主体且触点只通知白圈的一组。[前后图](../../../../knowledge/game/shaders/assets/compositing/preview-pair.png)取 64 轮改色 fifo 的 F3 和 H1。[浏览器检查](#浏览器)从 PNG 重新计算 48 × 7 格的色带差值，并核对回放位置、参数和计数。网页只回放，关闭 WebGL 仍可用。

#### 把等待和画质误差分开

日志的 `diff` 对照当前目标的高清图，`own` 对照实际显示内容的高清图，二者都数整帧中任一 RGBA 通道不同的像素。差异全部在以 (16,28) 为左上角的 128 × 8 区域内。`mae` 对目标图求 RGB 绝对差之和除以 3,072，范围 0 到 255。小色带也用同一分母，不能直接当作只在小色带内部的平均值。以下为 Flutter 3.47.8、64 轮的 `diff` 实测。

| 内容与交付 | 策略 | F0 | F1 | F2 | F3 | F4 松手 | H1 | H2 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 改色或缩放，按序 | full | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 改色，按序 | half | 0 | 982 | 982 | 982 | 982 | 0 | 0 |
| 改色，按序 | fewer | 0 | 1021 | 1021 | 1021 | 1021 | 0 | 0 |
| 缩放，按序 | half | 0 | 982 | 248 | 982 | 982 | 0 | 0 |
| 缩放，按序 | fewer | 0 | 1021 | 255 | 1021 | 1021 | 0 | 0 |
| 改色，扣住 #3 | full | 0 | 0 | 0 | 1024 | 1024 | 0 | 0 |
| 改色，扣住 #3 | half | 0 | 982 | 982 | 1024 | 1024 | 0 | 0 |
| 改色，扣住 #3 | fewer | 0 | 1021 | 1021 | 1024 | 1024 | 0 | 0 |
| 缩放，扣住 #3 | full | 0 | 0 | 0 | 1016 | 1016 | 0 | 0 |
| 缩放，扣住 #3 | half | 0 | 982 | 248 | 1017 | 1017 | 0 | 0 |
| 缩放，扣住 #3 | fewer | 0 | 1021 | 255 | 1022 | 1022 | 0 | 0 |

按序 F3 的 full、half、fewer 平均误差为 0、2.69、16.95。扣住 #3 时，缩放组 F4 仍用小图 #2，`own` 分别为 0、248、255，不能把表中相对大图的全部差异归因于画质。两种差异可能落在同一个像素上，不能相减来数「延迟造成的像素」。

| 放行和实际降质情况 | F0 至 H2 采用编号 | 累计释放句柄数，含初始图 | 卸载后 |
| --- | --- | --- | ---: |
| fifo，未降质 | 0 1 2 3 3 3 3 | 0 1 2 3 3 3 3 | 4 |
| fifo，降质 | 0 1 2 3 3 4 4 | 0 1 2 3 3 4 4 | 5 |
| late，未降质 | 0 1 2 2 2 3 3 | 0 1 2 2 2 3 3 | 4 |
| late，降质 | 0 1 2 2 2 4 4 | 0 1 2 2 2 3 4 | 5 |

1. 生成请求从 #1 起计，F1 至 F3 各开工一次。fifo 当步放行，late 扣住 #3。降质才在 F4 发高清 #4，H1 放行最新图，H2 才放行仍被扣住的 #3。未降质且 #3 已显示时无须等待。闸门设在生成结果和应用发布之间，控制的是交付顺序，不保证底层完成顺序。
2. `StripeDrag._run` 在最后一次等待后检查关闭状态和编号，检查到换图之间不再等待。未采用的句柄在 finally 释放，替换时释放旧图，卸载时释放当前图。逐个核对 `debugDisposed`，H2 没有在途任务、错误或过时发布。另测两种内容的两种降质策略，松手后再拖动，先交新预览 #5 再交旧高清 #4。#4 被释放，前后像素不变，第一次恢复没有计成功。再次停手才采用 #6，最终 7 个句柄均已释放。

#### 预览生成与恢复的固定源码

以下仅追 Flutter 3.44.1 的路径。手势、策略、编号和放行规则来自本实验。

- [Picture.toImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L8469-L8474)给出像素边界。`StripeImage.create` 同步调整画布变换，记录一笔 drawRect 后再取图。[Picture::DoRasterizeToImage](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/picture.cc#L225-L247)将工作交给 raster 并回传结果。Impeller 的[快照路径](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/shell/common/snapshot_controller_impeller.cc#L39-L69)会检查尺寸限制并请求生成 mip 层，还要查 [DisplayListToTexture](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L1217-L1262) 的目标和多重采样条件。输出像素数不足以推算分配、写入或耗时。
- [FragmentShader.setFloat](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L6076-L6079)更新参数，[ReusableFragmentShader::shader](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/fragment_shader.cc#L110-L126)复制当时的数据。[RuntimeEffectContents::Render](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/contents/runtime_effect_contents.cc#L344-L390)绑定参数。这里每个请求在第一次等待前完成录制。减少循环次数不会自动缩小目标，也不能据此断言 GPU 指令数的比例。
- 显示时 [TextureContents::Render](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/contents/texture_contents.cc#L124-L142)区分源和目标，[纹理片元程序](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/shaders/texture_fill.frag#L19-L25)读取纹理。三组都用 [FilterQuality.none](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L1039-L1054)。[Image.dispose](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L2016-L2036)核销应用句柄，显存何时回收需另查。

#### 图 14b 的恢复分支与第二次拖动

[图 14b](../../../../knowledge/game/shaders/assets/compositing/restore-path.svg) 上半部分比较请求质量，底部只走 `color + half + late`。以完整轮数 64 为例，按以下顺序复查。

1. **生成和显示。** 在 `_makeDragStripe` 核对 `setFloat(0, …)`、`_dpr * quality.scale`、`_origin * quality.scale` 和不随预览倍率改变的 `_target(alt)`。从 [Dart 缩放](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting.dart#L7805-L7808) 经 [Canvas::scale](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/painting/canvas.cc#L118-L122)、[ScaleOp](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/display_list/dl_builder.cc#L810-L817) 到 [分发](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L349-L353) 和 [Impeller 变换](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/canvas.cc#L370-L376)。同时核对[目标尺寸](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/display_list/dl_dispatcher.cc#L1217-L1262)和[顶点传出的局部位置](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/shaders/runtime_effect.vert#L12-L21)。半尺寸改采样位置，减轮数改参数。最终按[目标四角](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/impeller/entity/contents/texture_contents.cc#L124-L138)画回去。
2. **停手判定。** `input(4)` 调 `stop`。图中用质量相等提问，源码 `needsRestore` 用不等判断。比较的是 `stripeQuality(preview, scene.steps)` 和 `stripeQuality(null, scene.steps)`。`full` 和 1 轮的 `fewer` 都无需追加。对照 `readyAtStop`、`_stopId` 与 `recovered`，区分已经高清、继续等 #3、另发 #4。自然运行由 [Ticker._tick](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/scheduler/ticker.dart#L271-L301) 驱动 `drag.input`，手动组与测试用 `advance`。`_run` 的 `restored` 标记早于 `shown = job.id`，读标记时以 `id` 为准，再对齐 `publish`、[画笔通知](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/rendering/custom_paint.dart#L545-L550)和呈现。
3. **把误差配对。** 搜 `preview 64 color late` 三行，F4 对应下标 4，`diff` 都为 1024，`own` 依次为 0、982、1021。两组预览 H1 的 `shown=4`、累计 `released=3`，H2 仍为 #4，累计释放变为 4。换 `scale late half`，F4 的 `diff=1017`、`own=248`，此时仍显示 A 的小矩形。再看 `preview 1 color late fewer`，末尾采用 #3，未生成 #4。每个格子的 `own` 都用实际显示内容的高清基准，`mae` 始终用最新目标基准。
4. **查再拖动反例。** 在[测试](../../../../tools/compositing_test.dart)搜 `上一轮高清迟到`。`request(false, moving: true)` 将 `_stopId` 清零并递增 `latest`。`release(5)` 后记录画面，再 `release(4)`，核对 `shown=5`、`dropped=1`、`recovered=0`、`handles[4]!.debugDisposed` 和像素差 0。下一次 `stop` 后 `release(6)`，核对 `stops=2`、`recovered=1`，卸载后七个句柄均已释放。这一步单用既有测试验证，不包含在七格回放里。

#### 分开量拖动和停手

按[自然交付的 profile 复查](#自然交付的-profile-复查)记录设备条件，禁用手动放行和抓帧开关。在同一台真机单独运行以下各条。

```sh
DEVICE='真机 ID'
ENTRY=test/compositing_profile.dart
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=STEPS=64 --dart-define=CHANGE=color --dart-define=MODE=body --dart-define=SYNC_BODY=false --dart-define=PREVIEW=half
flutter run --profile -d "$DEVICE" -t "$ENTRY" --dart-define=PREVIEW_SWEEP=true --dart-define=ROUND=1
```

1. 单组依次换 full、half、fewer，另测 scale。轮测只开 PREVIEW_SWEEP，确认 `delivery=live` 和 144 组完成，降温后轮换 ROUND 为 2、3，条件允许跑满 6 轮。每组 [Ticker](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/packages/flutter/lib/src/scheduler/ticker.dart#L271-L282) 连续推进七个位置，不等上一张。下一圈 F0 额外请求高清 A，编号不复位。若上轮高清还没来，下一圈会使它过期。
2. 单列初始化 prepareUs、F0。按帧号匹配 [FrameTiming](https://github.com/flutter/flutter/blob/924134a44c189315be2148659913dda1671cbe99/engine/src/flutter/lib/ui/platform_dispatcher.dart#L2211-L2219)，预热 120 条后取 600 条。分列 F1–F3、F4、H1/H2、循环 F0 的样本数与 build/raster p50、p95，没报告的位置留空。用时间线查 UI 录制、通知和换图，以及 raster 线程处理快照、回放和提交的时段。异步快照可能落在别的帧或帧计时区间之外。不要把 build 当作单笔录制耗时，也不要把 raster 当作 GPU 执行时间。
3. 队列汇总含预热和报告尾部。记 started、made、published、dropped、inFlight、peak、failed，要求 staleWrites 为零。`movePublished` 与 `moveToPublishUs` 只算成功采用的移动请求，连同总移动请求数报告，本实验从 F1 起步，`requests - restores` 每四次依次为三次移动和一次 F0 重置，因此总移动请求数为 `m - (m ~/ 4)`，其中 `m = requests - restores`。`stops` 是停手次数，`restores` 是追加制作次数，`readyAtStop` 是已采用高清的次数。`recovered` 与 `stopToPublishUs` 只算停手后才采用高清的情况，也包括继续等 #3。两套延迟各取前 2,048 个有效样本的 p50/p95，无样本记 NA。用 stops 减去 readyAtStop 和 recovered，列出尚未恢复或已被后续输入打断的次数，结合 pendingHD 和失败数检查。只报成功样本会漏掉始终看不到预览的情况。
4. 另开单组加 `--dart-define=TRACE_DRAG=true`，用 DevTools 对齐 `stripe.request/start/ready/drop/publish/stop/restored`、请求号和帧号。stop 标记用最后的移动号，若追加高清，后续事件看新号。用系统呈现记录与实际画面分别找首次显示匹配参数的预览、首次显示最终高清，记录从对应输入或停手到呈现的时间。未显示的请求单列。无法对齐时只报告应用发布延迟。跟踪、截图、读回和抓帧均与正常计时分开。

#### 捕获预览和高清的交接

按[工具设置](#第二轮单独抓帧)选平台，沿用上面的 DEVICE 和 ENTRY。iOS 配置后用 Xcode 的 Profile 配置和 Metal 捕获。Android 使用可调试包与 RenderDoc，确认实际 API。

```sh
flutter build ios --config-only --profile --no-codesign --no-pub -t "$ENTRY" --dart-define=STEPS=64 --dart-define=CHANGE=color --dart-define=MODE=body --dart-define=PREVIEW=half --dart-define=DELIVERY=late --dart-define=CAPTURE=true --dart-define=START_ON_TAP=true
flutter run --debug -d "$DEVICE" -t "$ENTRY" --dart-define=STEPS=64 --dart-define=CHANGE=color --dart-define=MODE=body --dart-define=PREVIEW=half --dart-define=DELIVERY=late --dart-define=CAPTURE=true --dart-define=START_ON_TAP=true
```

- 粉色横条出现后开始连续捕获，点一次进入 F0，再点六次推进到 H2。等每次的 `drag` 日志和画面稳定。重启换 fifo，然后分别换 full、fewer 和 scale。先核对按序 F3 与 H1 的色带，再查乱序 F4 仍显示 #2、H1 采用最新高清、H2 未退回预览。H2 只丢图时可能没有新的屏幕提交。
- 从 F1 前开始查找离屏生产命令，尤其是 F3 预览和 F4 高清。沿资源编号查目标尺寸、有效区域、轮数参数、采样来源、mip、MSAA 与首次上屏。核对旧预览即使没被显示，是否已执行生成。恢复时可能同时持有旧图、在途预览和高清结果。对照生成前、交接时和卸载后的内存峰值与驻留。若命令或资源无法对应，记录未知。
- 换回 live，在无闸门的同机 profile 下用平台 GPU 时间线分别量离屏生成和最终采样，查带宽、片元负载与交接时的长帧。手动等待会人为延长持图时间。不要用调试捕获、句柄数、面积比例或循环上限给三组排速度。

**验证范围。** Flutter 3.47.8 全新工程静态分析、格式和 17 项测试通过，八张 PNG 导出可复现。另在测试工程跑通 full/late、half/late、fewer/fifo 分步入口和 half/live 自动入口，Android arm64 profile 的轮测及三种单组配置生成了 AOT 和着色器资源。未做移动真机 profile 或帧捕获，尚无实际呈现延迟、UI 与 raster 耗时差、GPU 时间、显存和设备画质结论。

### 第 9 至 14 节联合复查

上述各节的验证范围保留当时的测试总数。此次复查在 Flutter 3.47.8 的[独立工程](#flutter)运行现有 17 项测试，导出第 10 至 14 节的八张 PNG，逐字节比对仓库文件。路径图和示意图单独检查布局和哈希。未新增测试或重跑历史移动端构建。按上文准备好独立工程，在同一终端保留 `PROBE`，回到仓库根目录运行。

```sh
python3 tools/verify_evidence.py --online evidence/game/shaders/compositing/manifest.json
assets=knowledge/game/shaders/assets/compositing
shasum -a 256 "$assets"/{complexity,fragment,texture,sample,change,delivery,restore}-path.svg
(
  cd "$PROBE" || exit 1
  flutter test --no-pub test/compositing_test.dart -r expanded \
    --dart-define=EXPORT_STRIPES=true --dart-define=EXPORT_TEXTURE=true \
    --dart-define=EXPORT_CHANGES=true --dart-define=EXPORT_DRAG=true \
    --dart-define=EXPORT_PREVIEW=true > build-review.log
) && (
  for name in stripe-frames texture-strips stripe-changes stripe-pair drag-frames drag-pair preview-frames preview-pair; do
    cmp "$PROBE/build/$name.png" "$assets/$name.png" || exit 1
  done
  grep -E '^(stripe tiles=1024 |wave steps=|texture F4 |pixel (color|scale) steps=64 body sync=false|drag color steps=64 body sync=false late|preview (64 (color|scale) late|1 color late fewer))' "$PROBE/build-review.log"
)
```

第 9 节看 1024 块的六行 `stripe`，第 10 节看四行 `wave`，第 11 节核对两行 `texture F4`。第 12 节的 `edit` 和 `pixel` 各 168 行，`drag` 288 行，`preview` 只打印 `body + sync=false` 的 48 行。其余组合看测试断言。其他 SDK 或后端若有差异，先核对版本、同帧原始像素和取样倍率，保留原图供对照。

## 图片 SHA-256

- `repaint-path.svg`　`529ff456de80fa3715579c5820ec6e110cce6dfd5bee8439b1e2ddab54d70ff8`
- `raster-path.svg`　`6b8673ef6104ec02f041fd25ff37604181dfa0497bfef2aa85380265eb8db3a8`
- `damage-path.svg`　`941dbd8eccab921fdd7c39ddd9b7f9ade6510c0922dd8114000b1a4b55782217`
- `record-path.svg`　`88f6c5b20ec5bb6599cf1d2c5c8d7d0aeb831fce55997b13bee8c5d1338ff476`
- `damage.svg`　`cafe514f903d8c40cb7686c44ac727dee073ee04c262be81c2995a7dc5f9ecdb`
- `raster.svg`　`1de92246868e36a859f99c6e829879a70112bd27d24db7906c2d4d71f92d4dea`
- `change-path.svg`　`60e5ba86abb1827e8242287ef7f4c04a7f1fba343157a53dbd743548d2ca02f2`
- `delivery-path.svg`　`2238f238900a1aae98588f2fc92e5df4bfac4d77128f6bd779a2fa68ed7b1f37`
- `restore-path.svg`　`b973854efa0ac32ad72d84e4f6cc9827070607f2e80c4258bdea6dac97de8106`
- `complexity-path.svg`　`a31794a90f645ac0adfa264fd3e6b648434bfd3c5ae34902fcd20ce4b4140802`
- `fragment-path.svg`　`52e531b22b77deaa6f78815ae63df436e4a5f7ed9a6196f61d01f4524163865e`
- `texture-path.svg`　`40ab4ab7cc6e6711f24f5933999846adb98f5853a23d9665a714cd27179db38e`
- `sample-path.svg`　`bbb02d186778c85511434f99daf5b53047633029c9ccb2982eadd59f895fcd65`
- `fragment.svg`　`37b34ba7af89a6f73a6a60b2ffa5ab27fc00ceea8c32db347066480685dd177d`
- `texture-strips.png`　`015293d0bbfbb3eca77835c821c4af52b34011bb6144af783fdead8cfe5656e3`
- `stripe-changes.png`　`100394b50db3f17000e303a49844b63faa1ea7ba03618e429b2b44bc023eb187`
- `stripe-pair.png`　`402734ccfd0df25e4ca4bec4b2237e33cded1ea7205f73bcf1a95c62f4918245`
- `preview-frames.png`　`e1b8d72ee105922c092d0d5a16d263b2d1958b005c87eb79ab6c5f028725c437`
- `preview-pair.png`　`5e1d0da7f85c6ddc34983347a2c57be49246b9b670749549ae6f10ac7fd7e15e`
- `drag-frames.png`　`9c0309235065aa75547610f080e6237280a4f0bb01a6f40a2cedb5a0b6b15d58`
- `drag-pair.png`　`67c698d2d1163456ba8b4f2291a40b5f9f39f5485eb3ca0110d4f23354b4819e`
- `stripe-frames.png`　`9ed2a87a8d46cdb6f02ad0631986d9b8863707cffb348b3efa1d1250483ff694`
- `complexity.svg`　`f226a95ab1da2677019e026bd331e78285aad9c3f9c7a26e9e18bf0fa8b80488`
- `record.svg`　`25ab33bb9824a25422ab1d38a85eb09c97a3a89591499eed23c4da1141cf22e7`
- `repaint.svg`　`bc0db83ee782ec925146394a276269b48d7a1a2f217d7736703ec34c909489ed`
- `opacity-scene.svg`　`d4bf587ca039667938647bc7b3d3c4d295bb5fabf43786b581ca9f16479c8388`
- `opacity-replay.svg`　`0516fbb0b5a31a1decadf133f28e405f06e562d04cc1d8262de7204d08cb9996`
- `flutter.svg`　`da622caf79f15519fe3fdc22560c159ed78817bddbbac5e96b7034dc547e317c`
- `frame.png`　`7fff1f337f2492b3d398121a16065121320f04c15b57fb5ac81ae77f5fa0cd3c`
- `middle.png`　`6126ac39058f7f5898546ab034c32618a285eff4509c817aa389fb32ec88c1f4`
- `result.png`　`665de29220d9493d8c8bc37c9118e31749ea0ff722583d33dab049df61ff6767`
