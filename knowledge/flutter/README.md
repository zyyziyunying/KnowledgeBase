# Flutter

本领域维护可复用的 Flutter 跨层知识。当前从 Android 上“输入到路由首帧”的链路开始建设；具体应用、设备和一次实测的结论仍应保留在对应项目的事实源中。

## 专题

| 专题 | 状态 | 入口 |
| --- | --- | --- |
| Flutter Framework | Widget、Element 与状态生命周期 | [Framework](framework/README.md) |
| Flutter Engine | 已开始；先维护线程模型与性能同步，再维护 Android 输入、UI/raster、帧调度与首帧诊断的交界 | [Engine](engine/README.md) |
| Flutter Interop | Dart 与原生平台接口声明、代码生成和调用路径 | [Interop](interop/README.md) |
| Flutter Rendering | 背景滤镜、原生视图、外部纹理与系统合成 | [Rendering](rendering/README.md) |
| Flutter Scene | Scene 库的渲染、动画与交互机制；Lantern Spirit 开源案例 | [Scene](scene/README.md) |
| Flutter 建设路线 | 当前建设顺序、延期项与完成标准 | [ROADMAP.md](ROADMAP.md) |

## 规划边界

| 主题 | 预留路径 | 范围 |
| --- | --- | --- |
| Flutter Framework | `framework/` | Widget、Element、RenderObject、布局、绘制与状态更新 |
| Flutter Engine | `engine/` | Dart Runtime、线程模型、帧管线、平台与渲染接口 |
| Flutter Interop | `interop/` | Platform Channels、Pigeon 与 JNI/FFI 生成绑定的调用边界 |
| Android Embedding | `embedding/android/` | Activity、View、Engine 生命周期、JNI、插件与 Platform Channel |
| Rendering | `rendering/` | Flutter 渲染架构及其与平台图形栈的关系 |
| Flutter Scene | `scene/` | Scene 库的底层实现与开源案例中的动画、拾取、转场和触摸反馈 |
| Skia | `rendering/skia/` | Skia 的职责、接入边界和历史版本关系 |
| Impeller | `rendering/impeller/` | Impeller 架构、着色器、后端及性能验证 |

已建立的专题从上表进入。其余主题在有实际内容和证据时建立入口。

## 与 Android 的关系

Flutter 在 Android 上的启动、生命周期、Surface、输入和显示最终依赖 Android 平台机制。相关系统侧知识由 [Android 领域](../android/README.md)维护；Flutter 文档只解释 Flutter 自己的实现及两者交界，不复制 Android 正文。

具体 Flutter 项目的架构和运行状态不属于本仓库，应由对应项目自己的事实源维护。
