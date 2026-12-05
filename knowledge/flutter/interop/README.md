# Flutter Interop

本专题维护 Dart 与宿主平台之间的接口定义、绑定生成和调用边界。平台视图与 Flutter 绘制的组合方式由 [Rendering 专题](../rendering/README.md)维护。

## 阅读顺序

1. [Pigeon Native Interop](Pigeon-Native-Interop.md)：Pigeon 的 Platform Channel 与直接 JNI/FFI 调用路径、数据传递和线程约束。
2. [对应证据包](../../../evidence/flutter/interop/pigeon-native-interop/manifest.json)：Flutter 官方文档与固定到 Pigeon 30.0.4 的 Native Interop 指南。

## 范围与边界

本文解释生成绑定怎样连接 Dart 和原生实现，不覆盖具体插件的业务 API、Engine 生命周期或平台控件合成。Pigeon 的 Platform Channel 模式与 Native Interop 是两种传输方式；使用 Pigeon 不代表一定绕过 Platform Channel。
