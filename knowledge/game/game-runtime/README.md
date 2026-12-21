# 游戏运行基础

这里研究玩家的操作怎样进入游戏，哪些对象能修改世界，时间、事件与更新顺序如何影响结果。引擎源码用于查具体机制，教学规则与实际运行结果分别说明。

1. 读[一次操作怎样改变游戏世界](一次操作怎样改变游戏世界.md)。先跟一次跳跃和一次开门，再回到客厅检查指令被保留或替换时的区别。
2. 在仓库根目录运行 `node tools/trace_game_input.cjs` 看逐步记录。对照[教学模型](../../../tools/trace_game_input.cjs)、[回归测试](../../../tools/test_game_input.cjs)和[引擎源码证据](../../../evidence/game/game-runtime/input-world/manifest.json)。
3. 读[小人怎样走到家具前并使用它](小人怎样走到家具前并使用它.md)，用[行动回放](角色行动回放.html)对照绕路、等待、换目标与取消。复查[回放规则](action-trace.js)、[回归测试](../../../tools/test_character_action.cjs)与[导航和行为控制证据](../../../evidence/game/game-runtime/character-action/manifest.json)。
4. 读[玩家离开后世界怎样继续](玩家离开后世界怎样继续.md)。在仓库根目录运行 `node tools/trace_world_restore.cjs` 对照连续游玩、退出重进与写入中断。复查[存档实验](../../../tools/trace_world_restore.cjs)、[回归测试](../../../tools/test_world_restore.cjs)和[世界时钟与存档证据](../../../evidence/game/game-runtime/world-restore/manifest.json)。
5. 若要调整提前按键的宽容度，见[游戏手感](../game-feel/README.md)。若要决定哪些失败值得阻止，见[玩法设计](../gameplay-design/README.md)。角色和家具如何放在同一个场景里，见[场景设计与制作](../scene-design/README.md)。

返回[游戏研发知识地图](../README.md) · [调研路线](../ROADMAP.md)
