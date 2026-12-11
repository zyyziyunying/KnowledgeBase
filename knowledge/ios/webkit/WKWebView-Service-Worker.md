# WKWebView 的 Service Worker 与 App-Bound Domains

在普通 iOS App 中，HTTPS 能让顶层网页进入安全上下文。Service Worker 还需要 `WKWebView` 暴露网页 API，并通过 WebKit 对新注册的域名检查。

## 1. HTTPS 页面为何可能用不了 Service Worker

```mermaid
flowchart TD
    A["顶层页面加载"] --> B{"文档处于安全上下文？"}
    B -->|否| D["网页拿不到 navigator.serviceWorker"]
    B -->|是| C{"WebView 启用了 Service Worker？"}
    C -->|否| D
    C -->|是| E["网页可以调用 register()"]
    E --> F{"WebKit 允许该顶层站点新增注册？"}
    F -->|否| G["注册请求被拒绝"]
    F -->|是| H["继续处理注册"]
```

`WKWebView` 初始化时检查 App 的签名 entitlement 和实例配置 `limitsNavigationsToAppBoundDomains`。普通 App 没有相关 entitlement 时，开关关闭会让 WebKit 禁用 `ServiceWorkersEnabled`。此时 HTTPS 页可以同时满足 `window.isSecureContext === true`、`navigator.serviceWorker === undefined`。 [Service Workers 规范](https://www.w3.org/TR/2026/CRD-service-workers-20261208/#secure-context) · [WKWebView 初始化](https://github.com/WebKit/WebKit/blob/71730beeaf06cb924a28ba92efe710393c28c740/Source/WebKit/UIProcess/API/Cocoa/WKWebView.mm#L872-L877) · [网页 API 绑定](https://github.com/WebKit/WebKit/blob/71730beeaf06cb924a28ba92efe710393c28c740/Source/WebCore/page/NavigatorServiceWorker.idl#L26-L31)

实例开关打开后，远端站点的新注册还要通过 `SWServer` 的检查。对没有相关 entitlement 的普通 App，WebKit 用顶层来源的可注册域匹配 `WKAppBoundDomains`，并检查注册额度。域名策略拒绝时，`register()` 返回的 Promise 会以 `TypeError` 拒绝。注册成功后，可用 `navigator.serviceWorker.controller` 查看当前页面是否已被 Worker 接管。 [SWServer 注册检查](https://github.com/WebKit/WebKit/blob/71730beeaf06cb924a28ba92efe710393c28c740/Source/WebCore/workers/service/server/SWServer.cpp#L616-L672) · [ServiceWorkerContainer](https://www.w3.org/TR/2026/CRD-service-workers-20261208/#serviceworkercontainer)

## 2. 本机 HTTP 地址为何是例外

1. **安全上下文。** `127.0.0.1` 是环回地址，流量留在设备内部。规范把环回 IP 视为潜在可信来源。WebKit 也识别 `localhost`，因此这些地址的顶层 HTTP 页面可以进入安全上下文。局域网 IP 不享有环回例外。 [Secure Contexts 规范](https://www.w3.org/TR/2023/CRD-secure-contexts-20231110/#is-origin-trustworthy) · [WebKit 来源判断](https://github.com/WebKit/WebKit/blob/71730beeaf06cb924a28ba92efe710393c28c740/Source/WebCore/page/SecurityOrigin.cpp#L69-L105)
2. **注册域名。** `SWServer::allowLoopbackIPAddress` 单独放行 WebKit 识别的本机环回来源。`http://127.0.0.1:<port>/` 可以在主包省略 `WKAppBoundDomains` 时通过这项检查。普通 App 仍需打开该实例的 `limitsNavigationsToAppBoundDomains`，网页才能拿到 API。 [SWServer 环回分支](https://github.com/WebKit/WebKit/blob/71730beeaf06cb924a28ba92efe710393c28c740/Source/WebCore/workers/service/server/SWServer.cpp#L605-L631)

App-Bound 顶层导航也有本机识别分支，会在包级策略启用时把环回地址和 `file:`、`data:` 等 URL 视为 App-Bound 内容。 [WebKit 顶层导航](https://github.com/WebKit/WebKit/blob/71730beeaf06cb924a28ba92efe710393c28c740/Source/WebKit/UIProcess/WebPageProxy.cpp#L5373-L5417)

### 本机代理返回页面与 302 跳转

下图以已打开实例开关的普通 iOS App 为例。WebKit 用最终加载的顶层页面来源来判断首次注册适用哪条域名规则。 [SWServer 注册检查](https://github.com/WebKit/WebKit/blob/71730beeaf06cb924a28ba92efe710393c28c740/Source/WebCore/workers/service/server/SWServer.cpp#L605-L672)

```mermaid
flowchart TD
    A["WKWebView 请求 http://127.0.0.1:8080/"] --> B{"本机 HTTP 入口如何响应？"}
    B -->|代理返回页面| C["入口从线上 HTTPS 取内容，由本机 HTTP 返回给 WebView"]
    C --> D["页面来源是 http://127.0.0.1:8080"]
    D --> E["首次注册走环回例外"]
    B -->|302 跳转| F["WebView 按 Location 请求线上 HTTPS"]
    F -->|导航成功| G["页面来源是线上 HTTPS 站点"]
    G --> H["首次注册检查 WKAppBoundDomains"]
```

Worker 脚本须通过 HTTP 或 HTTPS 加载，并与注册页面同源。代理路径中的页面和 Worker 脚本因此要使用相同的协议、主机和端口。若主包已声明全局名单且目标站点未绑定，302 路径会先被拦在顶层导航。 [RFC 9110 来源定义](https://www.rfc-editor.org/rfc/rfc9110.html#section-4.3.1) · [RFC 9110 对 302 的定义](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.4.3) · [Service Worker 注册算法](https://www.w3.org/TR/2026/CRD-service-workers-20261208/#register-algorithm) · [WebKit 顶层导航](https://github.com/WebKit/WebKit/blob/71730beeaf06cb924a28ba92efe710393c28c740/Source/WebKit/UIProcess/WebPageProxy.cpp#L5373-L5417)

## 3. 全局名单为何影响同一个 App 的其他 WebView

WebKit 从 App 主包的 `Info.plist` 读取 `WKAppBoundDomains`。**键存在就会启用包级隐私策略，空数组也会触发。** WebKit 借此限制宿主在任意网站注入脚本、收发桥接消息和操作 Cookie 的能力，减少通过应用内浏览收集用户行为的机会。SDK 在同一 App 内创建的 `WKWebView` 也采用这套默认策略。 [WebKit App-Bound Domains](https://webkit.org/blog/10882/app-bound-domains/) · [读取主包配置](https://github.com/WebKit/WebKit/blob/71730beeaf06cb924a28ba92efe710393c28c740/Source/WebKit/UIProcess/WebsiteData/Cocoa/WebsiteDataStoreCocoa.mm#L630-L669) · [启用条件](https://github.com/WebKit/WebKit/blob/71730beeaf06cb924a28ba92efe710393c28c740/Source/WebKit/UIProcess/WebsiteData/Cocoa/WebsiteDataStoreCocoa.mm#L717-L729)

| `WKAppBoundDomains` 键 | 创建时的实例开关 | 顶层导航和宿主 API |
| --- | --- | --- |
| 未声明 | 开或关 | 按常规导航和宿主权限执行。实例开关仍参与 Service Worker 的启用判断。 |
| 已声明 | 关 | 起初可浏览普通远端网页，宿主 API 受限。顶层导航到本机内容会使实例进入 App-Bound 模式。 |
| 已声明 | 开 | 顶层导航限于已绑定的站点和 WebKit 认可的本机内容。匹配时可使用受限 API。 |

主包声明名单后，WebKit 在顶层导航检查中识别环回地址、`file:`、`data:` 等本机内容，并开启该实例的内部导航限制。此后，同一实例会拒绝未绑定远端站点的顶层导航，先前未调用过受限 API 也适用。 [WebKit 本机导航分支](https://github.com/WebKit/WebKit/blob/71730beeaf06cb924a28ba92efe710393c28c740/Source/WebKit/UIProcess/WebPageProxy.cpp#L5373-L5417)

表中的限制针对宿主调用，网页自身的 JavaScript 按原有设置运行。受限 API 与导航的顺序也会影响表现。如果先用了受限 API，随后尝试打开非绑定站点，WebKit 可能直接拒绝导航。 [WebKit 导航与 API 调用顺序](https://webkit.org/blog/10882/app-bound-domains/#:~:text=Due%20to%20the%20asynchronous%20nature)

## 4. HTTPS 与本机地址的配置对照

表格适用于没有相关 entitlement 的普通 iOS App，比较顶层网页的首次注册。本机地址指 `http://127.0.0.1` 或 `http://localhost` 等环回 HTTP 地址。实例开关是 `limitsNavigationsToAppBoundDomains`，全局名单是主包的 `WKAppBoundDomains`。默认配置关闭实例开关，默认配置和只开实例开关均省略全局名单键。

| 页面地址 | 配置 | 能否拿到 `navigator.serviceWorker` | 能否首次注册 |
| --- | --- | --- | --- |
| 远端 HTTPS | 默认配置 | 否，API 未暴露 | 否，无法调用 `register()` |
| 远端 HTTPS | 只开实例开关 | 能 | 否，域名检查拒绝 |
| 远端 HTTPS | 开实例开关并加全局名单，名单包含该可注册域 | 能 | 能，受注册额度限制 |
| 本机环回 HTTP | 默认配置 | 否，API 未暴露 | 否，无法调用 `register()` |
| 本机环回 HTTP | 只开实例开关 | 能 | 能，走环回例外 |
| 本机环回 HTTP | 开实例开关并加全局名单 | 能 | 能，走环回例外，名单可省略该地址 |

实例开关和全局名单都启用时，名单外的远端 HTTPS 顶层导航会先被拦截，该页面无法执行 API 检查或注册。表中的“能注册”表示 App-Bound 策略放行，网页仍需满足同源、脚本和作用域等注册条件。 [WebKit 顶层导航](https://github.com/WebKit/WebKit/blob/71730beeaf06cb924a28ba92efe710393c28c740/Source/WebKit/UIProcess/WebPageProxy.cpp#L5373-L5417) · [SWServer 注册检查](https://github.com/WebKit/WebKit/blob/71730beeaf06cb924a28ba92efe710393c28c740/Source/WebCore/workers/service/server/SWServer.cpp#L605-L672)

## 5. iOS 模拟器最小验证

1. 在普通测试 App 中创建 `WKWebView` 前，将 `limitsNavigationsToAppBoundDomains` 设为 `true`。基线测试包省略 `WKAppBoundDomains`，用于本机代理和 302 两条路径。本次测试包设置 `NSAllowsLocalNetworking = true`。
2. 在 Mac 上用环回 HTTP 服务提供两个入口。代理路径 `/proxy/blank.html` 从 HTTPS 取回空白页并返回 `200`，同目录的 `/proxy/empty-worker.js` 用同样方式返回脚本及其 JavaScript MIME 类型。跳转路径 `/redirect` 返回 `302`，`Location` 指向同一个 HTTPS 空白页。 [WPT 空白页](https://wpt.live/service-workers/service-worker/resources/blank.html) · [WPT 空 Worker](https://wpt.live/service-workers/service-worker/resources/empty-worker.js)
3. 每条路径创建一个 `WKWebView`，加载对应的本机入口。在 `didFinish` 中用 `callAsyncJavaScript` 在主帧的 `.page` 内容世界执行下方脚本。每轮使用新的 scope。注册成功后先记录结果，再等待本轮注销完成，之后才开始下一轮。导航失败与注销失败分别记录。 [Apple `callAsyncJavaScript` 文档](https://developer.apple.com/documentation/webkit/wkwebview/callasyncjavascript%28_%3Aarguments%3Ain%3Ain%3Acompletionhandler%3A%29) · [Service Worker 注销规范](https://www.w3.org/TR/2026/CRD-service-workers-20261208/#navigator-service-worker-unregister)
4. 正向对照在主包的 `WKAppBoundDomains` 数组中加入 `wpt.live`。重建测试包，保持实例开关开启，使用同一个测试页和探测脚本重跑 `/redirect`。

```js
const worker = navigator.serviceWorker;
const result = {
  url: location.href,
  origin: location.origin,
  isSecureContext: window.isSecureContext,
  hasServiceWorker: Boolean(worker),
  registration: "skipped",
};
if (!worker) return result;

let registration;
try {
  const scope = "./probe-" + crypto.randomUUID() + "/";
  registration = await worker.register("./empty-worker.js", { scope });
} catch (error) {
  result.registration = "rejected";
  result.errorName = error.name;
  result.errorMessage = error.message;
  return result;
}

result.registration = "resolved";
result.scope = registration.scope;
try {
  result.unregistered = await registration.unregister();
} catch (error) {
  result.unregistered = false;
  result.unregisterError = `${error.name}: ${error.message}`;
}
return result;
```

2026-12-10 在独立的 iOS 27.2 模拟器上验证基线包和正向对照包。三个用例均完成顶层导航，`isSecureContext` 均为 `true`。

| 路径 | `WKAppBoundDomains` | 最终 `location.origin` | `hasServiceWorker` | 首次注册 |
| --- | --- | --- | --- | --- |
| 本机代理 | 省略键 | `http://127.0.0.1:63090`（本轮监听端口） | `true` | `resolved` |
| 本机入口返回 302 | 省略键 | `https://wpt.live` | `true` | `rejected`，`TypeError: Job rejected for non app-bound domain` |
| 本机入口返回 302（正向对照） | 含 `wpt.live` | `https://wpt.live` | `true` | `resolved` |

### 连续四轮 302 正向复验

2026-12-11 在同一个 iOS 27.2 模拟器上安装一次正向对照包，连续加载 `/redirect` 四次。四轮共用默认持久数据存储，每轮使用新的 `WKWebView` 和 scope，并等待本轮脚本返回后再启动下一轮。

四轮均收到 `302`，最终页面来源均为 `https://wpt.live`，`hasServiceWorker` 和 `isSecureContext` 均为 `true`。

| 轮次 | 首次注册 | `unregister()` 返回值 |
| --- | --- | --- |
| 1 | `resolved` | `true` |
| 2 | `resolved` | `true` |
| 3 | `resolved` | `true` |
| 4 | `resolved` | `true` |

## 适用范围

App-Bound Domains 随 iOS 14 引入。本文讨论普通 iOS App 的顶层文档和新注册，详细分支以 WebKit 上游 `71730bee`（2026-06-27）为核对基线。WebKit 中有专门的浏览器和 Service Worker entitlement 分支。运行验证覆盖第 5 节的 iOS 27.2 模拟器，真机与其他 iOS 版本待验证。 [WebKit 发布说明](https://webkit.org/blog/10882/app-bound-domains/) · [证据包](../../../evidence/ios/webkit/wkwebview-service-worker/manifest.json)
