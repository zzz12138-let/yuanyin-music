# GitHub 公开发布

## 当前发布状态

- 公开站点：<https://zzz12138-let.github.io/yuanyin-music/>
- 后端健康检查：<https://api-production-7ca29d14.up.railway.app/api/health>
- Railway 项目：`yuanyin-music`，服务 `api` + `MySQL`，API 域名 `api-production-7ca29d14.up.railway.app`
- 公开站已关闭注册、发布和收藏/歌单写入，仅保留浏览、试听、答题体验。
- 已用 Playwright 完成公网登录验收：`demo / 123456` 可登录，首页 10 首公开作品加载，控制台无错误。

## 仓库与前端

- 公开仓库：<https://github.com/zzz12138-let/yuanyin-music>
- 前端由 GitHub Pages 托管，仓库推送后由 `.github/workflows/pages.yml` 构建。
- Pages 地址：<https://zzz12138-let.github.io/yuanyin-music/>

首次启用 Pages：

1. 仓库 Settings → Pages → Build and deployment → Source 选择 **GitHub Actions**。
2. Settings → Secrets and variables → Actions → Variables 新增：
   - `VITE_API_BASE_URL`：后端公开地址 + `/api`，例如 `https://api-production-7ca29d14.up.railway.app/api`
   - `VITE_FILE_BASE`：后端公开地址，例如 `https://api-production-7ca29d14.up.railway.app`
   - `VITE_BASE_PATH`：可选，默认 `/<仓库名>/`；绑定自定义域名后改为 `/`
3. 重新运行 `Deploy frontend to GitHub Pages`。

> GitHub Pages 只托管前端静态文件，不运行 Express，也不提供 MySQL。后端和数据库必须部署到其他平台。

## 后端（Railway 方案）

1. 在 Railway 创建项目，添加 **MySQL**。
2. 添加 GitHub 仓库服务，Railway 会读取根目录 `Dockerfile`。
3. 给后端服务挂载持久化卷到 `/data`，否则上传文件在重新部署后丢失。
4. 配置环境变量：

```dotenv
NODE_ENV=production
DEBUG=false
PORT=3000
DB_HOST=<Railway MySQL 内网 host>
DB_PORT=<Railway MySQL 端口>
DB_USER=<Railway MySQL 用户>
DB_PASSWORD=<Railway MySQL 密码>
DB_NAME=<Railway MySQL 数据库>
JWT_SECRET=<openssl rand -hex 32>
JWT_EXPIRES_IN=7d
UPLOAD_ROOT=/data/uploads
BACKUP_DIR=/data/backups
FILE_BASE_URL=https://api-production-7ca29d14.up.railway.app
CORS_ORIGIN=https://zzz12138-let.github.io
DEFAULT_SMS_CODE=
```

5. 在 Railway 生成公开域名，再把地址写入 GitHub Actions Variables。
6. 首次部署后在 Railway Shell 执行 `server/sql/schema.sql`、`server/sql/init.sql` 与全部迁移；生产管理员密码必须立即修改。

## 安全边界

- 公开仓库不包含 `.env`、备份、上传音频和本地数据库。
- 演示账号只用于本地联调，公网部署前删除或重置。
- `DEBUG` 必须为 `false`，`JWT_SECRET` 必须使用随机值。
- 前端 Pages 与后端分域时，后端 `CORS_ORIGIN` 必须填写 Pages 域名。
- GitHub Pages 的 SPA 直达路由依赖 `404.html` 回退，工作流已自动生成。
