# Flutter GlobalKey 与跨页面转场

`GlobalKey` 能让页面 B 接手页面 A 的有状态组件，沿用原来的 `State`。它也能找到组件的 `State`、`BuildContext` 和当前 `Widget` 配置，用于表单校验、滚动定位和局部截图。

## 换父节点与 State 生命周期

`Widget` 是配置，`Element` 是挂载在树中的实例，`StatefulElement` 持有 `State`。Flutter 根据 `GlobalKey` 查找旧的 `Element`，并用 `Widget.canUpdate` 检查新旧配置的 `runtimeType` 与 key。匹配时，新父节点可以接走旧的 `Element`。这个过程叫换父节点（reparenting）。对应证据 `global-key-001`。 [GlobalKey](https://api.flutter.dev/flutter/widgets/GlobalKey-class.html) · [Widget.canUpdate](https://api.flutter.dev/flutter/widgets/Widget/canUpdate.html)

```mermaid
flowchart TD
    removed["原 Element 脱离旧父节点<br/>State.deactivate()"] --> handoff{"同一帧内接到新父节点？"}
    handoff -->|是| reused["State.activate()<br/>沿用原来的 State"]
    handoff -->|否| disposed["帧末卸载旧 Element<br/>State.dispose()"]
```

用长寿命的 `State` 字段持有 key。一把 key 在同一棵树里只对应一个挂载点。换父节点会让子树重新建立对 `Theme` 等 `InheritedWidget` 的依赖，适合在布局切换或转场交接时使用。 [GlobalKey](https://api.flutter.dev/flutter/widgets/GlobalKey-class.html) · [State.activate](https://api.flutter.dev/flutter/widgets/State/activate.html)

## 跨路由交接

`MaterialPageRoute` 默认启用 `maintainState`。`Navigator.push` 盖住 A 之后，A 的子树仍可保持挂载。让 A 在 B 接手的同一帧交出原组件。需要稳定布局时，A 可以留一个等尺寸的占位。A、B 同时保留同一把 key 会触发调试断言。 [MaterialPageRoute](https://api.flutter.dev/flutter/material/MaterialPageRoute/MaterialPageRoute.html) · [OverlayEntry.maintainState](https://api.flutter.dev/flutter/widgets/OverlayEntry/maintainState.html)

返回时，`Navigator.push` 的 Future 完成后，B 可能还在播放退场动画。让两页根据同一份状态决定组件挂在哪一侧。返回时更新这份状态，让 B 在同一帧显示占位，由 A 接手原组件。对应证据 `global-key-002`。 [Navigator.push](https://api.flutter.dev/flutter/widgets/Navigator/push.html) · [TransitionRoute.completed](https://api.flutter.dev/flutter/widgets/TransitionRoute/completed.html)

## 转场方案

| 要延续的内容 | 场景 | 做法 |
| --- | --- | --- |
| 画面 | 缩略图飞进详情页 | 两端用同 `tag` 的 `Hero`，目标端在入场动画首帧就挂载。Flutter 在 `Overlay` 上补间位置和大小。对应证据 `global-key-003`。 [Hero](https://api.flutter.dev/flutter/widgets/Hero-class.html) |
| 数据 | 保留表单草稿或播放进度 | 把状态或 controller 放在 A、B 共用的上层，两页各自渲染。 |
| 同一个组件实例 | 编辑器从底部移到侧栏，或播放器小窗展开 | 需要换父节点时，用 `GlobalKey` 同帧交接。播放器也可以常驻路由外层的 `Stack`，用 `AnimatedPositioned.fromRect` 改变位置和大小。 [AnimatedPositioned](https://api.flutter.dev/flutter/widgets/AnimatedPositioned-class.html) |

如果组件飞行后要挂到 B，可以安排 `A → 动画层 → B` 两次同帧交接。起点取 A 移出前的绘制矩形，落点对齐 B 接手时的绘制矩形。B 布局完成后，路由动画仍可能移动或缩放它。固定落点时，可以等 B 入场到位再起飞。飞行与入场同时进行时，可以随 B 更新落点。Flutter 的 `HeroController` 会在起飞前测量目标端的最终位置。对应证据 `global-key-004`。 [ModalRoute.offstage](https://api.flutter.dev/flutter/widgets/ModalRoute/offstage.html)

异步加载详情时，先在目标端的 `Hero` 内放置与目标等尺寸的占位，数据到达后再更新内容。两端的 `Hero` 各有自己的子树，默认飞行内容使用目标端的 `child`。自定义 `flightShuttleBuilder` 时，如果起点子树仍挂载，就给飞行内容独立的 key。起点也可以用 `placeholderBuilder` 换成等尺寸占位，为飞行子树释放原 key。 [flightShuttleBuilder](https://api.flutter.dev/flutter/widgets/Hero/flightShuttleBuilder.html)

## 通过 currentState 操作组件

把类型化的 key 挂到目标组件。目标挂载并且 `State` 类型匹配时，`currentState` 才能给出实例。 [GlobalKey.currentState](https://api.flutter.dev/flutter/widgets/GlobalKey/currentState.html)

| 场景 | 用法 |
| --- | --- |
| 从表单外校验 | `GlobalKey<FormState>` 挂到 `Form`，保存按钮调用 `formKey.currentState?.validate()`。 [FormState.validate](https://api.flutter.dev/flutter/widgets/FormState/validate.html) |
| 从工具栏触发下拉刷新 | `GlobalKey<RefreshIndicatorState>` 调用 `show()`，显示指示器并执行 `onRefresh`。 [RefreshIndicatorState.show](https://api.flutter.dev/flutter/material/RefreshIndicatorState/show.html) |
| 动画增删列表项 | `GlobalKey<AnimatedListState>` 调用 `insertItem()` 或 `removeItem()`，并同步更新列表数据。 [插入](https://api.flutter.dev/flutter/widgets/AnimatedListState/insertItem.html) · [删除](https://api.flutter.dev/flutter/widgets/AnimatedListState/removeItem.html) |
| 点击通知后导航 | 将 `GlobalKey<NavigatorState>` 传给 `MaterialApp.navigatorKey`。应用层回调在 Navigator 挂载后调用 `navigatorKey.currentState?.push(...)`。 [navigatorKey](https://api.flutter.dev/flutter/material/MaterialApp/navigatorKey.html) |
| 在当前页面显示全局提示 | 将 `GlobalKey<ScaffoldMessengerState>` 传给 `MaterialApp.scaffoldMessengerKey`，通过 `currentState` 调用 `showSnackBar()`。 [scaffoldMessengerKey](https://api.flutter.dev/flutter/material/MaterialApp/scaffoldMessengerKey.html) |

## 通过 currentContext 定位和截图

| 场景 | 用法 |
| --- | --- |
| 点目录滚到章节 | 给标题挂 key，取得非空的 `key.currentContext` 后调用 `Scrollable.ensureVisible()`。按需构建的长列表可以先按索引定位，等目标挂载后再对齐。 [ensureVisible](https://api.flutter.dev/flutter/widgets/Scrollable/ensureVisible.html) · [ListView.builder](https://api.flutter.dev/flutter/widgets/ListView/ListView.builder.html) |
| 给控件做引导高亮或测量转场位置 | 布局完成后，通过 `currentContext?.findRenderObject()` 取得 `RenderBox`，把完整的局部矩形换算到动画层的坐标系。 [findRenderObject](https://api.flutter.dev/flutter/widgets/BuildContext/findRenderObject.html) · [getTransformTo](https://api.flutter.dev/flutter/rendering/RenderObject/getTransformTo.html) |
| 把卡片或画布导出成图片 | 用带 key 的 `RepaintBoundary` 包住目标，绘制完成后调用 `RenderRepaintBoundary.toImage()`。 [toImage](https://api.flutter.dev/flutter/rendering/RenderRepaintBoundary/toImage.html) |

`box` 是目标控件的 `RenderBox`，`stackBox` 是目标与飞行组件共用的祖先 `Stack` 的 `RenderBox`。转换整个矩形时，父节点的缩放也会反映到飞行组件的尺寸上。 [MatrixUtils.transformRect](https://api.flutter.dev/flutter/painting/MatrixUtils/transformRect.html)

```dart
final rect = MatrixUtils.transformRect(
  box.getTransformTo(stackBox),
  Offset.zero & box.size,
);
```

保存表单时，可以用 `formKey.currentState?.validateGranularly()` 找到有错误的字段。按表单显示顺序选中一项，等错误提示布局完成，再把该字段的 `context` 交给 `Scrollable.ensureVisible()`。 [validateGranularly](https://api.flutter.dev/flutter/widgets/FormState/validateGranularly.html)

## 源码与复查

源码基线为 Flutter 3.47.8。关键入口是 `Element.inflateWidget`、`BuildOwner.finalizeTree`、`ModalRoute.createOverlayEntries` 和 `HeroController`。 [固定 revision、SHA-256 和断言](../../../evidence/flutter/framework/global-key/manifest.json)

以下结果来自基于 Flutter 3.47.8 编写并运行的临时组件测试。复查时可以在 `testWidgets` 中用 `pump()` 分隔帧，用 `same(oldState)` 验证实例身份。

| 操作 | 观测结果 |
| --- | --- |
| A 上把计数加到 `1`，在一次按钮回调中让 A 交出组件并 `push` 到 B，B 使用同一把 key | B 仍显示 `1`。`State` 和 `BuildContext` 是原来的实例，`deactivate` 和 `activate` 各发生一次。 |
| B 返回时，在 `Navigator.push` 的 Future 完成后把两页共用的挂载位置切回 A，再推进一帧 | B 仍在退场，A 已接回原 `State`，B 的槽位已换成占位。退场结束后，A 仍显示 `1`。 |
| 移除计数器，推进一帧，再用同一把 key 挂载 | 帧末销毁了旧 `State`，重新挂载时创建新的 `State`。 |
| 在共用的 `Stack` 中，让布局尺寸为 100×60 的目标以 `0.5` 倍缩放并水平滑入 | 换算后的绘制尺寸为 50×30。滑入中途和结束时的矩形位置不同，按结束时的矩形放置飞行组件后，两者对齐。 |
