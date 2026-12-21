# 实时天气系统

研究天气怎样进入画面，以及地表如何响应环境与角色。先在[山谷联动实验](integration/山谷天气联动实验.html)看一遍风、天光和雾，再按下表选单项对照。只想找画面可打开[实时渲染实验画廊](../gallery.html)，继续调研见[当前计划](ROADMAP.md#当前计划)。

本专题从 [Shader](../shaders/README.md) 拆出，保留 W01–W26 编号。编号用于检索，实验进度、备选问题与验证顺序由[天气调研路线](ROADMAP.md)维护。三维实验请按[画廊运行说明](../previews/README.md#运行实验)通过本地 HTTP 服务打开。

## 从风到降水

| 问题与讲义 | 实验 | 复查 |
| --- | --- | --- |
| W01 [看得见风吗](atmosphere/看得见风吗.md) | [风向对照](atmosphere/风向对照实验.html) | [风与植被](../../../evidence/game/weather/wind/manifest.json) |
| W02 [阵风怎样经过草地](atmosphere/阵风怎样经过草地.md) | [五根草的先后顺序](atmosphere/阵风经过草地实验.html) | [阵风](../../../evidence/game/weather/gust/manifest.json) |
| W03 [晴阴与昼夜怎样区分](atmosphere/晴阴与昼夜怎样区分.md) | [白墙与投影](atmosphere/晴阴与昼夜实验.html) | [天光与云影](../../../evidence/game/weather/daylight/manifest.json) |
| W04 [雾与远近层次](atmosphere/雾与远近层次.md) | [三棵树的轮廓](atmosphere/雾与远近实验.html) | [雾效](../../../evidence/game/weather/fog/manifest.json) |
| W01–W04 [第一阶段复审](integration/实时天气系统第一阶段复审.md) | [风过山谷](integration/山谷天气联动实验.html) | [分项证据与测试](integration/实时天气系统第一阶段复审.md#复查入口) |
| W05 [雪怎样落进场景](precipitation/雪怎样落进场景.md) | [山谷落雪](precipitation/山谷落雪实验.html) | [降雪](../../../evidence/game/weather/snowfall/manifest.json) |

## W11 从雪面到庭院

| 想看哪里 | 实验与资料 | 复查 |
| --- | --- | --- |
| [雪地本身的造型](accumulation/雪地本身的造型.md) | [无痕雪原](accumulation/雪地造型实验.html) | [造型依据](../../../evidence/game/weather/snowfield/manifest.json) |
| [天气与地表记忆](accumulation/天气与地表记忆.md) | [长椅遮挡](accumulation/积雪遮挡实验.html) · [积雪交界](accumulation/积雪交界实验.html) | [遮挡与积累](../../../evidence/game/weather/surface-memory/manifest.json) |
| [草根与柱脚的程序化积雪](accumulation/草根与柱脚的程序化积雪.md) | [根部积雪](accumulation/根部积雪生成实验.html) · [风向与草丛分布](accumulation/草根与柱脚的程序化积雪.md#5-风和邻近物体怎样改变雪形) | [造型与源码](../../../evidence/game/weather/snow-contact/manifest.json) |
| [冬屋交界拆解](accumulation/草根与柱脚的程序化积雪.md#6-冬屋门口的雪怎样接起来) | [冬屋积雪](accumulation/冬屋积雪实验.html) · [庭院雪面与交界](accumulation/草根与柱脚的程序化积雪.md#d-庭院雪面与交界) | [运行与复查](accumulation/草根与柱脚的程序化积雪.md#运行与复查) |
| 选参照画面 | [小型雪景观摩](accumulation/小型雪景观摩.html) · [小院雪景选景](accumulation/小院雪景选景.html) | [项目与许可](../../../evidence/game/weather/snow-scenes/manifest.json) · [选景来源](../../../evidence/game/weather/snow-study/manifest.json) |

## W13 从一步到连续行走

1. 在[单次落脚](interaction/压草与踩雪实验.html)固定时刻，跟着[压草与踩雪](interaction/压草与踩雪.md)切换地表。
2. 在[自由行走](interaction/自由行走实验.html)回放折返与交叉，再切到 [2D 精灵](interaction/自由行走实验.html#sprite)，对照[双脚接地与遮挡](interaction/压草与踩雪.md#7-二维精灵在三维地表上行走)。
3. 复查[制作资料与固定源码](../../../evidence/game/weather/footstep/manifest.json)，回弹模型另见[触摸形变与材质反馈](../game-feel/触摸形变与材质反馈.md#时间上的回弹)。

返回[游戏](../README.md) · [游戏调研路线](../ROADMAP.md)。
