# 游戏制作与试玩

研究一份可玩内容怎样变成可重复的制作流程，以及怎样用观察检验玩家能否理解操作。玩法取舍见[玩法设计](../gameplay-design/README.md)，素材与空间组织见[场景设计](../scene-design/README.md)，角色和存档规则见[游戏运行基础](../game-runtime/README.md)。

1. 想先自己试一次，可以直接打开[换房试玩](换房试玩.html)。读过解法后再玩，请将记录归入练习。
2. 读[换一间房后玩家还会坐下吗](换一间房后玩家还会坐下吗.md)。对照[两间房和两套家具](room-check.js)、[试玩界面](room-view.js)与[来源和适用范围](../../../evidence/game/production/room-check/manifest.json)。
3. 在仓库根目录运行 `node tools/trace_room_production.cjs` 查看[对照结果](../../../tools/trace_room_production.cjs)。运行 `node --test tools/test_room_production.cjs` 复查[导入、回归和试玩记录](../../../tools/test_room_production.cjs)。

返回[游戏研发知识地图](../README.md) · [调研路线](../ROADMAP.md)
