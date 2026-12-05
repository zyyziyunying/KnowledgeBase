# Pigeon Native Interop

Pigeon 是接口描述与代码生成工具。Native Interop 模式把同一份 Dart API 声明生成成 Dart 侧类型化 API、平台桥接代码和 JNI/FFI 绑定，使 Dart 与原生实现直接跨语言调用，不经过 Flutter Platform Channel 的消息队列。

文档基线：Flutter 官方 Pigeon 指南反映 Flutter 3.50 文档，页面更新于 2026-11-18；Pigeon Native Interop 指南与 README 固定在 Pigeon 30.0.4 对应提交 `bb302e4cd88120df48acc73b807746a86237045c`。证据入口：[manifest.json](../../../evidence/flutter/interop/pigeon-native-interop/manifest.json)。

## 接口声明与生成

Pigeon 输入文件是 Dart 声明，不是运行时代码。它定义 API、参数、返回值和数据类型。

| 注解 | API 实现位置 | 调用方向 |
| --- | --- | --- |
| `@HostApi()` | Android、iOS 或 macOS 原生端 | Dart 调用原生实现 |
| `@FlutterApi()` | Dart | 原生端回调 Dart |

运行 `pigeon` 后，生成的 Dart API 与原生端接口共享同一份类型定义。开发者实现并注册原生接口，再从 Flutter 调用生成的 API。修改接口时，需重新生成两端代码并保持版本一致。

## Native Interop 调用链

```mermaid
flowchart LR
    S[Dart Pigeon 声明] --> G[Pigeon 代码生成]
    G --> D[类型化 Dart API]
    G --> N[原生桥接与 FFI/JNI 绑定]
    D --> C{目标平台}
    C -->|Android| J[JNI / JNIgen]
    C -->|iOS、macOS| F[FFI / FFIgen]
    J --> H[原生 Host API 实现]
    F --> H
    H -. "@FlutterApi 回调" .-> D
    H --> R[返回值沿绑定路径返回]
    R --> D
```

Android 通过 JNI/JNIgen 连接 Dart 与 Kotlin/Java。iOS 和 macOS 使用 Dart FFI；由于 FFI 不能直接调用 Swift 符号，生成过程会加入 Objective-C 兼容桥接层。原生端返回值沿生成的绑定返回 Dart；`@FlutterApi` 描述反向回调。

## 与 Platform Channels 的区别

| 维度 | Pigeon + Platform Channels | Pigeon Native Interop |
| --- | --- | --- |
| 传输 | 编码消息，经 Flutter Channel 传递 | 跨 JNI 或 FFI 直接调用 |
| 数据 | 使用 `StandardMessageCodec` | `bool`、`int`、`double`、`String`、枚举及 `Uint8List`、`Int32List`、`Int64List`、`Float64List` 按绑定参数传递；数据类、列表、Map 和 Object 按每次调用编码到一个缓冲区 |
| 线程 | 由 Channel 与可选的 `TaskQueue` 调度 | 在调用方所在的原生线程执行；不支持 `@TaskQueue` |
| 平台 | Android、iOS、macOS、Windows、Linux | Android、iOS、macOS |

Native Interop 省去 Channel 消息封装和 Engine 消息调度，但不代表所有对象都零拷贝。复杂数据类型仍需编解码。它也不会自动把耗时工作挪到后台线程。

## 线程与使用边界

Host API 在调用 Dart isolate 所在线程执行。默认根 isolate 调用通常位于平台 UI 线程；同步方法会阻塞调用它的 isolate。耗时同步工作可能阻塞 Flutter UI。

后台 isolate 可以直接调用 Host API。若原生 API 操作 Android Activity/View 或 UIKit，原生实现仍须切回平台主线程。若要让原生处理异步工作，使用 Pigeon 的异步方法声明并在 Kotlin/Swift 中实现相应异步签名。

多 Engine 路由要区分版本和调用 isolate。Pigeon 30.0.4 指南称，原生端能识别 engine ID 时，根 isolate 可以精确路由；后台 isolate 没有 `PlatformDispatcher.engineId`，多 Engine 下可能回退到最近注册实例。当前 Flutter Pigeon 页面仍提示同名 API 会绑定到最近注册的 Host API。对持有 Activity、TextureRegistry 或 UIViewController 等 Engine 状态的 API，应为各 Engine 使用不同的 `messageChannelSuffix`，或保留在 Platform Channels，并在目标版本核验路由。

| 需求 | 选择建议 |
| --- | --- |
| Windows/Linux 支持、低频简单调用或更简单的构建 | Pigeon + Platform Channels |
| 高频、延迟敏感、同步 Host API 或后台 isolate 调用 | 评估 Pigeon Native Interop |
| 直接管理原生内存、裸指针或接入 C/C++ 库 | 直接使用 FFIgen 或 JNIgen |

Pigeon Native Interop 的生成流程需要额外的 FFIgen/JNIgen 工具链。官方 Flutter 指南将该模式标为预览。`@TaskQueue`、`@EventChannelApi` 和 `@ProxyApi` 不属于 Native Interop 支持的接口模型。
