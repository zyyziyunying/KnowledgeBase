# Flutter Rendering

本专题维护 Flutter 背景滤镜、原生内容集成及系统合成的交界。线程调度的通用模型由 [Engine 专题](../engine/README.md)维护。

## 阅读顺序

1. [线程模型与性能同步](../engine/线程模型与性能同步.md)：先区分 UI、platform、raster 的执行归属与同步边界。
2. [Android Platform Views 与原生渲染](Android-Platform-Views与原生渲染.md)：原生控件与外部纹理的选择，VD、TLHC、HC、HCPP 的合成路径，以及创建、交互与验证边界。
3. [对应证据包](../../../evidence/flutter/rendering/android-platform-views/manifest.json)：固定源码版本、哈希、断言和官方文档元数据。
4. [动态背景滤镜与帧耗时归因](动态背景滤镜与帧耗时归因.md)涵盖背景、模糊和 shader 的绘制过程，以及用 Android fence 和对照实验定位瓶颈的方法。
5. [渲染管线与图层合成](../../game/shaders/basics/渲染管线与图层合成.md)通过果冻实验对照 Flutter 的 Layer、Canvas 和分组透明度。

Flutter Scene 库及 Lantern Spirit 案例的渲染、动画与交互文档统一由 [Scene 专题](../scene/README.md)管理。

## 范围与拆分边界

原生内容集成与动态背景滤镜各有事实源。iOS 的系统合成只记录平台差异入口。后续 Layer tree、Skia、Impeller 后端与资源管理需要独立维护时，在本专题下建立相应事实源。

Android 的 Surface、BufferQueue、SurfaceFlinger 和 HWC 机制归入 [Android 领域](../../android/README.md)。涉及 Android 图形栈时，本专题只解释 Flutter 与这些机制的交界；不保存具体应用、设备、trace 或一次运行的性能结论。
