# 源起音乐 · ERROR_LOG

> 只记录有学习价值的错误，按课程五问：发生了什么、一开始以为是什么、真正原因、怎么修、学到什么。

## E1 · 迁移脚本跑第二遍就报错

- **What happened?** 在已有库上执行 v0.27 迁移成功；为了演练再跑一遍，报 `Duplicate column name`。
- **What did we first think was wrong?** 第一反应是 SQL 写错或字段撞名。
- **What was the real cause?** 迁移里用了 `ALTER TABLE ADD COLUMN`，只保证第一次正确，不保证可重复执行；而文档要求按顺序执行全部迁移，半途失败就会卡在中间状态。
- **How was it fixed?** 拆成三件套：`v0.27.sql`（增量，只跑一次）、`v0.27-init.sql`（幂等，先判存在再加）、`v0.27-rollback.sql`（回退）；文档逐行写明执行条件。
- **What did I learn?** 迁移脚本的第一属性不是「能建表」，而是「能在任意状态下安全执行」。

## E2 · 回滚演练后「数据少了几张表」

- **What happened?** 执行 `v0.27-rollback.sql` 后只剩 46 张表；作品 11 条、用户 7 条仍在。恢复最终备份后回到 55 表。
- **What did we first think was wrong?** 以为回滚把用户数据删了。
- **What was the real cause?** 回滚脚本按 v0.25 结构重建，v0.27 新增的 9 张表被一起丢掉；数据行在备份里，结构回到了旧版本。
- **How was it fixed?** 演练流程固定为：备份 → 回滚 → 记录表数 → 恢复 → 校验关键行数；表数与行数写进上线检查清单。
- **What did I learn?** 备份不等于可恢复，只有演练过的恢复才算。

## E3 · 前端主包体积贴着限额

- **What happened?** 生产构建主包 gzip 一度接近 158 KB 自限额，只差约 3 KB。
- **What did we first think was wrong?** 以为 Element Plus 太大，必须换组件库。
- **What was the real cause?** 体积主要来自全量引入 + 非首屏页面同步加载，不是组件库本身不能用。
- **How was it fixed?** 组件/样式按需引入、路由级懒加载、列表字段收敛、封面统一缩略图；最终 458.69 KB / gzip 155.11 KB。
- **What did I learn?** 体积问题通常是「少加载」，不是「换框架」；下一版加功能前先算体积。

## E4 · 写报告时才发现答题选项看不清

- **What happened?** 为截答题图时发现选项按钮深底深字，名字几乎看不见，只剩头像。
- **What did we first think was wrong?** 以为截图没截好或字体没加载。
- **What was the real cause?** 选项底色用了后台深色卡片变量 `#141833`，文字是正文深墨色 `#1a1a2e`，对比度接近于零；组件放进浅色卡片后没有换配色。
- **How was it fixed?** 已记入待办（一行配色修正），本次不藏；同时把「看得见」写进交付前自检。
- **What did I learn?** 自动化测试能证明「接口对」，证明不了「看得见」——AI 说 Done ≠ 完成。

## E5 · 大模型助手「看起来能用，其实没有 Key」

- **What happened?** 入口在、按钮能点，点下去报错。
- **What did we first think was wrong?** 以为接口 URL 配错。
- **What was the real cause?** 把「功能存在」和「能力可用」混为一谈；未配置 Key 时没有隐藏入口。
- **How was it fixed?** 三层兜底：总开关默认关；未配置 Key 时后端明确返回并隐藏入口；调用失败降级到本地规则工具。
- **What did I learn?** 外部依赖必须可缺席，主链路不能依赖它。

## E6 · 答题页差点变成空白页

- **What happened?** 清空测试数据后只剩 6 首可出题作品、5 位创作者，题库页面接近空白。
- **What did we first think was wrong?** 以为题库接口坏了。
- **What was the real cause?** 不是 bug，而是内容不足的真实状态；前端没有设计空状态。
- **How was it fixed?** 健康检查返回 `eligibleDemos`、`creators`、`ready`；前端提示「素材还不够，先多听几首」。
- **What did I learn?** 玩法类功能要先回答：没有内容时它长什么样。

## 当前仍未修

- E4 的选项对比度：已记录，待一行配色修正；修正后需重新构建并更新截图。
