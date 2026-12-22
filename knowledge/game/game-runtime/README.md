# 游戏运行基础

这里研究玩家的操作怎样进入游戏，哪些对象能修改世界，时间、事件与更新顺序如何影响结果。引擎源码用于查具体机制，教学规则与实际运行结果分别说明。

**按架构学习**，先读[游戏系统架构总图](游戏系统架构.md#1-把房间和角色放进同一张图)，按下表前五篇依次查对象、行为、写入职责、更新顺序和内容定义。再用后三篇追踪一次操作直到退出重进，回到[同一步搬动与取消](游戏系统架构.md#3-取消后为什么又坐下)复查。后续见[架构研究顺序](../ROADMAP.md#游戏系统架构的研究顺序)。

## 按问题查原文和实验

| 阅读顺序与事实源 | 复查方法 | 代码、测试与证据 |
| --- | --- | --- |
| 1 [游戏世界与实体](游戏世界与实体.md) · 定义、实例、引用与生命周期 | 在仓库根目录运行 `node tools/trace_world_entities.cjs`，比较搬动、移除与同款替换 | [世界模型](../../../tools/trace_world_entities.cjs) · [身份测试](../../../tools/test_world_entities.cjs) · [引擎对象和实体引用](../../../evidence/game/game-runtime/world-entities/manifest.json) |
| 2 [逻辑拆分与组件化](逻辑拆分与组件化.md) · 继承、组合、组件与行为冲突 | 在仓库根目录运行 `node tools/trace_furniture_parts.cjs`，比较长凳的三种写法 | [长凳模型](../../../tools/trace_furniture_parts.cjs) · [装配与读档测试](../../../tools/test_furniture_parts.cjs) · [类型、关系与组件依赖](../../../evidence/game/game-runtime/furniture-parts/manifest.json) |
| 3 [系统协作与状态所有权](系统协作与状态所有权.md) · 写入职责、申请凭据与迟到回调 | 在仓库根目录运行 `node tools/trace_state_ownership.cjs`，跟一次取消和重新预订 | [协作模型](../../../tools/trace_state_ownership.cjs) · [交付顺序与读档测试](../../../tools/test_state_ownership.cjs) · [引擎调用与申请接口](../../../evidence/game/game-runtime/state-ownership/manifest.json) |
| 4 [更新顺序与系统调度](更新顺序与系统调度.md) · 步内依赖、写入生效与画面采样 | 在仓库根目录运行 `node tools/trace_update_order.cjs`，交换到达、取消和搬动的顺序 | [调度实验](../../../tools/trace_update_order.cjs) · [顺序与生效测试](../../../tools/test_update_order.cjs) · [引擎调度与同步](../../../evidence/game/game-runtime/update-order/manifest.json) |
| 5 [数据驱动](数据驱动.md) · 款式、实例、动作与兼容性 | 在仓库根目录运行 `node tools/trace_data_driven.cjs`，换座位定义、加长凳、查看箱内物品 | [长凳目录](bench-catalog.json) · [加载实验](../../../tools/trace_data_driven.cjs) · [坏输入与恢复测试](../../../tools/test_data_driven.cjs) · [资源与加载](../../../evidence/game/game-runtime/data-driven/manifest.json) |
| 6 [一次操作怎样改变游戏世界](一次操作怎样改变游戏世界.md) · 请求、事件、状态与游戏循环 | 在仓库根目录运行 `node tools/trace_game_input.cjs`，跟一次跳跃和一次开门 | [教学模型](../../../tools/trace_game_input.cjs) · [输入测试](../../../tools/test_game_input.cjs) · [引擎源码](../../../evidence/game/game-runtime/input-world/manifest.json) |
| 7 [小人怎样走到家具前并使用它](小人怎样走到家具前并使用它.md) · 目标、站位、占用与中断 | 用[行动回放](角色行动回放.html)对照绕路、等待、换目标与取消 | [回放规则](action-trace.js) · [角色测试](../../../tools/test_character_action.cjs) · [导航和行为控制](../../../evidence/game/game-runtime/character-action/manifest.json) |
| 8 [玩家离开后世界怎样继续](玩家离开后世界怎样继续.md) · 实例关系、时间与恢复 | 在仓库根目录运行 `node tools/trace_world_restore.cjs`，对照连续游玩、退出重进与写入中断 | [存档实验](../../../tools/trace_world_restore.cjs) · [恢复测试](../../../tools/test_world_restore.cjs) · [世界时钟与存档](../../../evidence/game/game-runtime/world-restore/manifest.json) |

## 跨专题分工

[游戏系统架构](游戏系统架构.md)维护不同机制之间的关系和跨系统对照。单项规则与来源在上表各篇维护。家具的占地和附着见[场景设计与制作](../scene-design/README.md)，第二份内容的制作与试玩见[游戏制作与试玩](../production/README.md)。决定哪些失败值得阻止看[玩法设计](../gameplay-design/README.md)，调整按键宽容度看[游戏手感](../game-feel/README.md)。

返回[游戏研发知识地图](../README.md) · [调研路线](../ROADMAP.md)
