# 源起音乐 v0.27

## 在线演示

- 网站：<https://zzz12138-let.github.io/yuanyin-music/>
- 后端健康检查：<https://api-production-7ca29d14.up.railway.app/api/health>
- 公开仓库：<https://github.com/zzz12138-let/yuanyin-music>
- 体验账号：`demo / 123456`（仅浏览与答题；公开站已关闭注册、发布和收藏写入）
- 管理员密码不在仓库中，公网管理员密码已单独随机化。

> GitHub Pages 仅托管前端；后端与 MySQL 部署在 Railway。完整部署方式见 [GitHub 公开发布](docs/GitHub发布.md)。

## 课程项目文件

- [PROJECT_SCOPE.md](PROJECT_SCOPE.md)：项目目的、用户、核心功能、Non-goals、约束、技术选择与成功标准。
- [PLAN.md](PLAN.md)：P1–P6 阶段计划、验收标准、AI 自测、人工验收与退出条件。
- [DISCUSS.md](DISCUSS.md)：开发前的产品问答与需求口径。
- [RESEARCH.md](RESEARCH.md)：同类产品、组件 License、维护状态与选型结论。
- [DEV_LOG.md](DEV_LOG.md)：各阶段完成事项、问题与下一步。
- [DECISIONS.md](DECISIONS.md)：重要产品/技术决策与取舍。
- [ERROR_LOG.md](ERROR_LOG.md)：有学习价值的错误五问记录。
- [.opencode/skills/yuanyin-release-check/SKILL.md](.opencode/skills/yuanyin-release-check/SKILL.md)：发布前检查 Skill。

面向原创音乐人的小众兴趣创作社区。v0.1 跑通「注册登录 → 发布作品 → 试听播放 → 内容收纳 → 创作者主页」核心闭环；v0.11 完成安全、性能、体验与运维加固；v0.12 补齐维护模式与举报闭环；v0.13 完成安全底线、规则边界与运维兜底加固；v0.20 进入第二阶段，落地评论、关注、私信、通知、兴趣社群、联合创作与分级治理；v0.21 打磨 @ 提及、通知分类、作品卡片与社群/主页体验；v0.22 完成举报申诉闭环、敏感词拦截记录、批量治理、备份校验、发布限流与边界规则；v0.23 补齐评论/社群/私信体验，新增个人合集、创作者标签、招募多成品、敏感词管理与治理看板；v0.23.1 补全评论 @/字数/Emoji、全局播放互斥与合集连播、10 秒幂等、合集回收站与私密分享、标签冷却、批量治理、数据导出、隐私说明、无障碍与运维看板；v0.24 新增听歌识创作者、人工精选、个人动态流、运营趋势/CSV、社群签到与玩法/任务健康检查；v0.25 新增版本记录、公开留言板、合集备注、创作工具箱、主题挑战、标签聚合、创作手记与功能开关；v0.27 新增答题玩法、Demo 共创接力、大模型进阶助手与运行时功能开关。

## 技术栈

| 层级 | 选型 |
| --- | --- |
| 前端 | Vue 3 + Element Plus（按需）+ Vue Router + Pinia + axios + dayjs |
| 后端 | Node.js + Express + JWT + mysql2 + multer + node-schedule + music-metadata + sharp |
| 数据库 | MySQL 8.0 |
| 文件存储 | 服务器本地目录（签名 URL 访问，不直接暴露静态目录） |
| 运维 | 本地 pm2 + Nginx；公网 GitHub Pages + Railway；每日数据库备份 |

## 目录结构

```
yuanyin-music/
├── server/                 后端服务
│   ├── src/
│   │   ├── config/         环境变量、数据库连接池
│   │   ├── controllers/    控制层
│   │   ├── middlewares/    鉴权、上传、限流、开关守卫、日志、错误处理
│   │   ├── models/         数据访问层（全部参数化查询）
│   │   ├── routes/         路由层
│   │   ├── services/       定时清理、备份、系统设置缓存
│   │   └── utils/          常量、JWT、密码、校验、媒体签名、日志、映射
│   ├── sql/                schema.sql / init.sql / migrations/
│   ├── scripts/            测试数据、缩略图、备份、恢复
│   ├── bin/                pm2 启停脚本
│   ├── uploads/            本地音频、封面、头像
│   ├── logs/               按天日志（30 天）
│   ├── backups/            数据库备份（7 天）
│   ├── ecosystem.config.js pm2 配置
│   └── .env.example
└── web/                    前端应用
    └── src/
        ├── api/            接口封装
        ├── components/     播放器、作品卡片、空状态、错误重试等
        ├── layouts/        页面布局
        ├── router/         路由、登录守卫、403
        ├── store/          auth / player
        ├── styles/         全局视觉系统
        ├── utils/          常量、格式化、媒体地址
        └── views/          页面（含 admin 后台）
```

## 快速开始

详细步骤见 [docs/启动与部署.md](docs/启动与部署.md)；上线见 [docs/生产部署.md](docs/生产部署.md) 与 [docs/上线检查清单.md](docs/上线检查清单.md)；接口见 [docs/API接口清单.md](docs/API接口清单.md)。

```bash
# 1. 新库：导入结构与测试数据
mysql -u root -p < server/sql/schema.sql
mysql -u root -p < server/sql/init.sql
# 新库仍需执行下方全部增量迁移到 v0.27（schema.sql 是 v0.1 基础结构）

# 已有库按版本顺序执行增量迁移：
mysql -u root -p yuanyin_music < server/sql/migrations/v0.13.sql
mysql -u root -p yuanyin_music < server/sql/migrations/v0.20.sql
mysql -u root -p yuanyin_music < server/sql/migrations/v0.20.1.sql
mysql -u root -p yuanyin_music < server/sql/migrations/v0.21.sql
mysql -u root -p yuanyin_music < server/sql/migrations/v0.22.sql
mysql -u root -p yuanyin_music < server/sql/migrations/v0.23.sql
mysql -u root -p yuanyin_music < server/sql/migrations/v0.23.1.sql
mysql -u root -p yuanyin_music < server/sql/migrations/v0.23.1-privacy.sql
mysql -u root -p yuanyin_music < server/sql/migrations/v0.23.1-index.sql
mysql -u root -p yuanyin_music < server/sql/migrations/v0.23.1-init.sql
mysql -u root -p yuanyin_music < server/sql/migrations/v0.24.sql
mysql -u root -p yuanyin_music < server/sql/migrations/v0.24-init.sql
mysql -u root -p yuanyin_music < server/sql/migrations/v0.25.sql
mysql -u root -p yuanyin_music < server/sql/migrations/v0.25-init.sql
mysql -u root -p yuanyin_music < server/sql/migrations/v0.27.sql
mysql -u root -p yuanyin_music < server/sql/migrations/v0.27-init.sql

# 2. 启动后端
cd server
cp .env.example .env.development   # 本地开发；生产复制 .env.production.example 为 .env.production
npm install
npm run gen:thumbs        # 为历史作品补缩略图
npm run dev

# 3. 启动前端
cd ../web
npm install
npm run dev
```

默认地址：前端 `http://localhost:5173`，后端 `http://localhost:3000`，健康检查 `http://localhost:3000/api/health`。

管理员账号为 `admin`，密码以本地初始化设置为准；公开部署前必须立即修改。演示用户由 `server/sql/init.sql` 创建，仅用于本地联调，公网部署前应删除或重置。后台 API 前缀为 `/api/manage-inner`。

常用命令：

```bash
cd server
npm run gen:thumbs                 # 批量生成封面缩略图
bash scripts/backup-db.sh          # 手动备份
bash scripts/monitor.sh            # 健康检查（失败写日志并退出 1）
export TEST_ADMIN_PASSWORD='本地管理员密码'   # 测试脚本不再内置管理员密码
npm run test:social                # 第二阶段社交回归 19 条
npm run test:v022                  # v0.21/v0.22 体验与治理专项 10 条
npm run test:v023                  # v0.23 生态专项 8 条
npm run test:v0231                 # v0.23.1 体验/治理/隐私专项 8 条
npm run test:v024                  # v0.24 玩法/精选/动态/签到专项 10 条
npm run test:v025                  # v0.25 版本/留言/备注/工具/挑战/聚合/手记 18 组
npm run test:v027                  # v0.27 答题/接力/大模型助手/举报/清理 12 组
npm run test:play                  # 播放三层防刷专项
npm run test:api                   # 61 条接口回归（需本地服务）
bash scripts/restore-db.sh <file>  # 恢复（会覆盖目标库）
pm2 start ecosystem.config.js      # 生产启动
```

## 文档

- [v0.21 增量说明](docs/v0.21增量说明.md)
- [v0.22 增量说明](docs/v0.22增量说明.md)
- [v0.23 增量说明](docs/v0.23增量说明.md)
- [v0.23.1 增量说明](docs/v0.23.1增量说明.md)
- [v0.24 增量说明](docs/v0.24增量说明.md)
- [v0.25 增量说明](docs/v0.25增量说明.md)
- [v0.27 增量说明](docs/v0.27增量说明.md)
- [v0.20 增量说明](docs/v0.20增量说明.md)
- [v0.13 增量说明](docs/v0.13增量说明.md)
- [v0.12 增量说明](docs/v0.12增量说明.md)
- [v0.11 增量说明](docs/v0.11增量说明.md)
- [本地启动与部署](docs/启动与部署.md)
- [生产部署](docs/生产部署.md)
- [上线检查清单](docs/上线检查清单.md)
- [API 接口清单](docs/API接口清单.md)

## 版本

- v0.1 · MVP 第一阶段 · 社区底层基础设施
- v0.11 · 安全、性能、体验与运维加固（兼容 v0.1 数据结构）
- v0.12 · 维护模式、举报闭环、搜索历史与社区氛围（兼容 v0.11 数据）
- v0.13 · 安全底线、规则边界、体验与运维终版加固（兼容 v0.12 数据）
- v0.20 · 社区社交层：评论、关注、私信、通知、社群、联合创作、分级治理
- v0.21 · 体验优化：评论 @、通知 4 类、作品卡片、社群与主页细节
- v0.22 · 治理加固：举报/申诉闭环、敏感词、批量管理、备份校验、限流与边界规则
- v0.23 · 生态收尾：评论/社群/私信体验、个人合集、创作者标签、招募多成品、敏感词管理与看板
- v0.23.1 · 体验补漏：评论 @/字数/Emoji、全局播放、幂等、合集回收站/分享、治理批量、隐私与运维
- v0.24 · 玩法与生态：听歌识创作者、人工精选、个人动态、运营趋势/CSV、社群签到、健康检查
- v0.25 · 创作与连接：版本记录、留言板、备注、工具箱、挑战、标签聚合、手记
- v0.27 · 玩法升级：统一答题、猜歌名/猜分类、自定义题、挑战题、共创接力、大模型助手
