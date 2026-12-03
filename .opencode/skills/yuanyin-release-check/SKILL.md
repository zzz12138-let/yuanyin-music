---
name: yuanyin-release-check
description: 源起音乐发布前检查：本地构建、数据库/备份、接口回归、公网只读演示与报告一致性。用于准备课程提交或下一次发布。
metadata:
  author: "zhangzhengzhuo"
---

# 源起音乐发布检查

## 何时使用

- 准备把本地 v0.27（或后续版本）发布到 GitHub Pages + Railway 时。
- 准备课程提交、答辩或对外演示时。
- 修改只读开关、CORS、API base、媒体存储、管理员密码后。

## 前置确认

1. 当前分支、最新提交、工作区是否干净。
2. 本地 `.env` 是否齐全；不得把 `.env`、备份、上传文件提交。
3. 数据库是否有当天备份；备份是否在临时库恢复过。
4. 当前版本号、迁移脚本、回滚脚本是否一致。

## 本地检查

```bash
cd yuanyin-music
npm --prefix web run build
```

- 主包 gzip 必须低于 158 KB。
- 运行 8 套回归：`test:api`、`test:social`、`test:v022`、`test:v023`、`test:v0231`、`test:v024`、`test:v025`、`test:v027`。
- 管理员测试需设置 `TEST_ADMIN_PASSWORD`，不要把密码写进脚本。
- 检查 `/api/health` 返回版本、db、features、玩法 ready、AI 状态。
- 恢复最终备份到临时库，确认表数与关键行数。

## 公网检查

1. GitHub Actions 的 Pages 构建成功。
2. Railway 部署成功；`/api/health` 返回 `db ok`。
3. 用 `demo / 123456` 登录；首页至少 10 首公开作品。
4. 打开一首作品，确认封面/音频签名 URL 返回 200。
5. 浏览器控制台无错误；截图留证。
6. `GET /api/site/status`：`register_enabled`、`publish_enabled`、`interaction_enabled` 均为 false。
7. 确认注册/发布/收藏入口隐藏；后端仍拒绝写入。
8. 确认公开仓库不含 `.env`、备份、上传音频、管理员密码。

## 只读演示边界

- 公开站不是生产环境；不要写「已生产运营」。
- Railway Trial、无自定义域名、无监控/远程恢复演练要如实记录。
- 管理员密码单独交付；不写入 README、报告、Git。
- GitHub Pages 的 SPA 深链是 `404.html` 回退，HTTP 状态不是 200。

## 报告一致性

- 报告文件名：`Firstname Lastname_project name.pdf`。
- 报告里的版本、表数、用例数、构建体积、备份文件名、Git 提交数必须与当前仓库一致。
- 更新报告后重新导出 PDF，确认页数不超过 8 页。
- 公开链接、源码链接、体验账号必须可打开。

## 失败处理

- 构建/测试失败：停止发布，先修本地。
- 健康检查失败：看 Railway 日志与数据库连接，不要反复重部署掩盖问题。
- 媒体 404：检查 volume 挂载、文件路径、`FILE_BASE_URL` 与签名。
- 登录失败：检查 CORS、API base、账号状态与限流。
- 只读开关失效：先关总开关/维护模式，再排查前后端。
