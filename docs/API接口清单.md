# 源起音乐 v0.27 · 接口说明清单

## 一、通用约定

- 基础地址：`http://localhost:3000/api`
- 除「登录 / 注册 / 验证码 / 找回密码」与「签名媒体」外，全部接口需要登录
- 鉴权方式：请求头 `Authorization: Bearer <token>`
- 统一响应：

```json
{ "code": 200, "message": "success", "data": {} }
```

- 状态码：`200` 成功、`400` 参数错误、`401` 未登录/登录失效、`403` 无权限、`404` 资源不存在、`429` 请求过于频繁、`500` 服务器错误
- 分页参数：`page`（默认 1）、`pageSize`（默认 10，最大 50）
- 分页返回：`{ "total": 0, "list": [], "page": 1, "pageSize": 10 }`
- 时间字段统一为 ISO 8601 字符串
- 媒体字段（`coverUrl`、`audioUrl`、`avatar`）返回带签名与有效期的地址，有效期 7 天
- 密码规则：8–20 位，必须同时包含字母和数字；弱密码直接拒绝
- 登录失败：同一账号连续 5 次密码错误锁定 15 分钟；同一 IP 10 分钟最多 10 次登录
- 限流：登录用户全接口 60 次/分钟；验证码 5 次/分钟；注册 5 次/小时
- 上传配额：单用户单日音频 20 个、图片 50 张（头像、封面均计入图片）
- 维护模式：开启后除 `/health`、`/site/status`、`/auth/login` 外全部返回 503；管理员 token 可正常访问
- 维护公告：`GET /site/status` 公开返回 `{ maintenance, notice, version }`

---

## 二、核心返回对象

### 用户对象 User

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| userId | number | 用户 ID |
| username | string | 用户名 |
| nickname | string | 昵称（已注销时为「已注销用户」） |
| avatar | string | 签名头像地址 |
| bio | string/null | 简介 |
| status | number | 0 正常 / 1 禁言 / 2 封禁 |
| isAdmin | boolean | 是否管理员 |
| deleteStatus | number | 0 正常 / 1 注销冷静期 / 2 已注销 |
| nicknameModifyTime | string/null | 昵称上次修改时间 |
| createdAt | string | 注册时间 |

### 作品对象 Demo

| 字段 | 类型 | 说明 |
| --- | --- | --- |
| demoId | number | 作品 ID |
| userId | number | 作者 ID |
| title / description / lyrics | string | 标题 / 简介 / 歌词 |
| category | number | 1 完整作品 / 2 片段草稿 / 3 纯器乐 |
| categoryLabel | string | 分类中文名 |
| coverUrl / coverThumbUrl / audioUrl | string | 签名媒体地址；`coverThumbUrl` 为 200×200 缩略图 |
| duration / fileSize | number | 时长（秒）/ 文件大小（字节） |
| playCount / collectCount | number | 播放数 / 收藏数 |
| isPublic / allowDownload | boolean | 公开 / 允许下载 |
| editCount / editLeft | number | 已修改次数 / 剩余次数 |
| isDeleted | boolean | 是否在回收站 |
| isAvailable | boolean | 当前是否可用（删除/私密/下架会标记 false） |
| isOwner | boolean | 请求者是否作者 |
| tags | string[] | 标签数组 |
| author | object | `{ userId, nickname, avatar }` |
| createdAt / updatedAt | string | ISO 时间 |
| recycleDaysLeft / recycleText | number/string | 回收站剩余可恢复天数 |
| share | object | 仅作者在详情接口可见：`{ key, expireAt, active, permanent }` |

### 歌单对象 Playlist

`playlistId`、`userId`、`title`、`description`、`coverUrl`、`isPublic`、`collectCount`、`itemCount`、`author`、`createdAt`。

---

## 三、账号与认证（公开）

| 方法 | 路径 | 必填参数 | 说明 |
| --- | --- | --- | --- |
| POST | `/auth/sms/send` | `phone` | 发送模拟验证码，返回 `{ code, expireIn, resendAfter }` |
| POST | `/auth/register` | `phone`、`code`、`username`、`password`、`nickname` | 注册并返回 `{ token, user, nicknameCooldown }` |
| POST | `/auth/login` | `loginType`、对应凭证 | 三种登录方式，见下 |
| POST | `/auth/reset-password` | `phone`、`code`、`password` | 验证码校验后直接重置密码 |
| GET | `/auth/check-username` | `username` | 注册页实时查重，返回 `{ available, reason }` |
| GET | `/auth/debug/code` | `phone` | 仅 `DEBUG=true` 可用，查看当前验证码 |

`loginType` 取值：

- `sms`：`phone` + `code`
- `phone_password`：`phone` + `password`
- `username_password`：`username` + `password`

登录返回：`{ token, user, nicknameCooldown, reactivated }`。`reactivated=true` 表示注销冷静期内登录已自动撤销注销申请。

登录失败会返回剩余尝试次数；第 5 次失败返回 403 并锁定 15 分钟，锁定期内即使密码正确也返回 403。

注册 / 重置密码同样校验密码强度；关闭注册开关后 `/auth/register` 返回 403。维护模式下普通账号登录返回 503，仅管理员可登录。

---

## 四、个人中心（需登录）

| 方法 | 路径 | 必填参数 | 说明 |
| --- | --- | --- | --- |
| GET | `/user/me` | - | 当前用户完整资料 + 昵称冷却 + 注销冷静期信息 |
| PUT | `/user/nickname` | `nickname` | 修改昵称，30 天冷却 |
| PUT | `/user/password` | `oldPassword`、`newPassword` | 修改密码，成功后旧 token 失效 |
| PUT | `/user/profile` | `bio` | 修改个人简介（≤200 字） |
| POST | `/user/avatar` | form-data `avatar` | 上传头像（JPG/PNG ≤5MB） |
| POST | `/user/deactivate` | `confirm=true` | 提交注销申请，进入 30 天冷静期 |
| POST | `/user/deactivate/cancel` | - | 撤销注销申请 |

`GET /user/me` 额外返回：

```json
{
  "nicknameCooldown": { "allowed": true, "remainingMs": 0, "text": "" },
  "deactivate": {
    "pending": true,
    "remainingMs": 0,
    "remainingText": "29天3小时",
    "deadline": "2026-12-19T03:00:00.000Z"
  }
}
```

---

## 五、创作者公开主页（需登录）

| 方法 | 路径 | 必填参数 | 说明 |
| --- | --- | --- | --- |
| GET | `/users/:id` | 路径 `id` | 公开资料：昵称、头像、简介、创作天数、公开作品数 |
| GET | `/users/:id/demos` | 可选 `page`、`pageSize`、`category` | 该用户公开作品，按发布时间倒序 |

`GET /users/:id` 返回：

```json
{
  "userId": 2,
  "username": "shanye",
  "nickname": "山野拾音",
  "avatar": "/api/media/avatar/...",
  "bio": "...",
  "isAdmin": false,
  "isDeleted": false,
  "createdAt": "2026-08-21T03:00:00.000Z",
  "createDays": 91,
  "demoCount": 2,
  "isSelf": false
}
```

---

## 六、作品

| 方法 | 路径 | 必填参数 | 说明 |
| --- | --- | --- | --- |
| GET | `/demos` | 可选 `page`、`pageSize`、`category`、`keyword`、`tag` | 公开作品列表；`keyword` 标题模糊搜索，`tag` 标签精准匹配 |
| POST | `/demos` | form-data：`audio`、`title`、`category`；可选 `cover`、`description`、`lyrics`、`tags`、`isPublic`、`allowDownload` | 发布作品 |
| GET | `/demos/:id` | - | 详情；私密作品仅作者可访问 |
| PUT | `/demos/:id` | 同发布，`audio` 可选 | 编辑；内容修改计入次数（上限 3），仅切换公开状态不计次 |
| DELETE | `/demos/:id` | - | 软删除到回收站（30 天） |
| POST | `/demos/:id/play` | 可选 `shareKey` | 播放上报，+1；同一用户同一作品 60 秒内只计 1 次 |
| GET | `/demos/:id/download` | - | 返回签名下载地址（需作品允许下载） |
| GET | `/demos/mine/list` | 可选 `page`、`pageSize` | 我的作品（不含回收站） |
| GET | `/demos/recycle/list` | - | 回收站列表 |
| POST | `/demos/:id/restore` | - | 恢复作品 |
| DELETE | `/demos/:id/permanent` | - | 永久删除（含媒体文件） |
| GET | `/demos/availability` | `ids=1,2,3` | 批量查询可用性，返回 `{ "1": true, "2": false }` |

上传限制（前后端双重校验）：

- 音频：MP3 ≤ 50MB，WAV/FLAC ≤ 100MB，时长 ≤ 10 分钟
- 封面：JPG/PNG ≤ 5MB
- 单用户单日音频 20 个、图片 50 张，超限返回 403
- 校验后缀名 + MIME + 文件头魔数，文件随机重命名
- 关闭发布开关后，发布 / 编辑在接收文件之前返回 403

编辑返回额外字段：`{ demo, audioReplaced, editLeft }`，`audioReplaced=true` 表示替换了音频。

---

## 七、私密分享

| 方法 | 路径 | 必填参数 | 说明 |
| --- | --- | --- | --- |
| POST | `/demos/:id/share` | `expireDays`（`0/1/3/7/30`） | 生成或覆盖分享密钥，`0` 为永久 |
| GET | `/demos/:id/share` | - | 查询当前分享状态 `{ shareKey, expireAt, permanent, active }` |
| DELETE | `/demos/:id/share` | - | 撤销分享链接 |
| GET | `/shares/:key` | - | 登录用户通过分享密钥访问作品 |

分享访问返回作品展示信息与 `shareKey`、`expireAt`、签名媒体地址。链接过期、被撤销或作品被删除后返回 404。

---

## 八、收藏

| 方法 | 路径 | 必填参数 | 说明 |
| --- | --- | --- | --- |
| POST | `/collects/:id` | 路径为作品 ID | 收藏 / 取消收藏（切换），返回 `{ collected, collectCount }` |
| GET | `/collects` | 可选 `page`、`pageSize` | 我的收藏，收藏时间倒序；失效作品 `isAvailable=false` |

---

## 九、歌单

| 方法 | 路径 | 必填参数 | 说明 |
| --- | --- | --- | --- |
| GET | `/playlists` | `scope=mine\|public`；公开列表可分页 | 我的歌单 / 他人公开歌单 |
| POST | `/playlists` | `title`；可选 `description`、`isPublic`（默认 0 私密） | 创建歌单 |
| GET | `/playlists/:id` | - | 详情 + 曲目列表；私密歌单仅作者可见 |
| DELETE | `/playlists/:id` | - | 软删除（30 天冷静期） |
| POST | `/playlists/:id/restore` | - | 恢复歌单 |
| POST | `/playlists/:id/items` | `demoId` | 添加作品 |
| DELETE | `/playlists/:id/items/:demoId` | - | 移除作品 |
| PUT | `/playlists/:id/reorder` | `demoIds: number[]` | 调整顺序（需包含全部曲目） |
| POST | `/playlists/:id/collect` | - | 收藏 / 取消收藏歌单 |

歌单详情额外返回：`isOwner`、`isCollected`、`items[]`（含 `isAvailable`、签名媒体地址）。

---

## 十、管理后台（需管理员）

| 方法 | 路径 | 必填参数 | 说明 |
| --- | --- | --- | --- |
| GET | `/manage-inner/users` | 可选 `page`、`pageSize`、`keyword`、`status` | 用户列表 |
| PUT | `/manage-inner/users/:id/status` | `status`（0/1/2） | 解封 / 禁言 / 封禁；封禁会把该用户公开作品转为私密 |
| PUT | `/manage-inner/users/:id/password` | `password` | 重置密码 |
| GET | `/manage-inner/demos` | 可选 `page`、`pageSize`、`keyword`、`status`（`public/private/deleted`） | 作品列表 |
| PUT | `/manage-inner/demos/:id/public` | `isPublic`（0/1） | 下架 / 设为公开 |
| DELETE | `/manage-inner/demos/:id` | - | 移入回收站 |
| DELETE | `/manage-inner/demos/:id/purge` | - | 永久删除（含媒体文件） |
| GET | `/manage-inner/reports` | 可选 `page`、`pageSize` | 举报列表（预留，第一阶段仅展示） |
| GET | `/manage-inner/settings` | - | 全局开关：`{ registerEnabled, publishEnabled, interactionEnabled }` |
| PUT | `/manage-inner/settings` | `key`、`value` | 更新开关；`key` 取 `register_enabled / publish_enabled / interaction_enabled` |
| PUT | `/manage-inner/reports/:id` | `status`（0/1/2） | 标记待处理 / 已处理 / 驳回，写入操作日志 |
| GET | `/manage-inner/logs` | 可选 `page`、`pageSize` | 管理员操作日志，倒序 |

不能禁言/封禁自己或其他管理员。开关变更、封禁、重置密码等操作会写入操作日志，5 秒内生效。

---

## 十一、媒体资源（签名访问）

| 方法 | 路径 | 参数 | 说明 |
| --- | --- | --- | --- |
| GET | `/media/audio/:filename` | `exp`、`sig` | 音频流，签名校验通过后返回 |
| GET | `/media/cover/:filename` | `exp`、`sig` | 封面图片；`*_thumb.jpg` 为 200×200 缩略图 |
| GET | `/media/avatar/:filename` | `exp`、`sig` | 头像图片 |
| GET | 同上 | 追加 `download=1` | 以附件形式下载 |

- 签名由已鉴权的业务接口下发，绑定资源路径与过期时间（默认 7 天）
- 签名无效、过期或路径非法返回 403
- `uploads` 目录不对外静态暴露，直接访问 `/uploads/...` 返回 404

---

## 十二、错误示例

```json
{ "code": 401, "message": "请先登录", "data": null }
{ "code": 403, "message": "账号已被禁言，无法发布或修改内容", "data": null }
{ "code": 403, "message": "密码连续错误 5 次，账号已锁定 15 分钟", "data": null }
{ "code": 403, "message": "注册暂时关闭，稍后再来看看吧", "data": null }
{ "code": 403, "message": "今天的音频上传额度已用完，明天再来吧", "data": null }
{ "code": 503, "message": "站点正在维护升级，稍后回来吧", "data": { "maintenance": true } }
{ "code": 400, "message": "昵称每 30 天只能修改一次，修改昵称还需等待 12天3小时", "data": null }
{ "code": 429, "message": "请求过于频繁，请 42 秒后再试", "data": null }
```

`DEBUG=true` 时 `data` 可能包含 `{ detail }` 调试信息；生产环境请设置 `DEBUG=false`。

---

## 十三、v0.11 变更摘要

- 新增：`/manage-inner/settings`、`/manage-inner/logs`；作品新增 `coverThumbUrl`。
- 强化：强密码、登录锁定、IP 限流、全接口限流、上传配额、媒体签名 7 天。
- 行为变化：播放计数 60 秒去重；关闭开关后注册 / 发布 / 互动返回 403；发布开关在 multer 之前拦截。
- 生产环境 `/auth/debug/code` 不可用；`DEFAULT_SMS_CODE` 为空时验证码登录不可用（密码登录不受影响）。


---

## 十四、v0.12 新增接口

### GET `/site/status`（公开）

返回站点是否维护与公告文案：

```json
{ "code": 200, "message": "ok", "data": { "maintenance": false, "notice": "站点正在做一次小小的维护升级，很快回来。", "version": "0.12.0" } }
```

### POST `/reports`

作品 / 用户举报，需要登录。

| 参数 | 类型 | 说明 |
| --- | --- | --- |
| targetType | number | `1` 作品、`2` 用户 |
| targetId | number | 对象 ID |
| reason | string | `违规内容 / 低俗色情 / 侵权盗用 / 虚假信息 / 其他` |
| description | string | 可选，≤300 字 |

- 不能举报自己；作品需可见。
- 同一用户对同一对象存在待处理举报时返回 400。
- 成功：`200`，`data` 为 `null`，message 为「收到你的反馈，我们会尽快处理」。

### PUT `/manage-inner/reports/:id`

管理员处理举报：`{ "status": 1 }` 已处理、`2` 驳回、`0` 改回待处理；操作写入管理员日志。

## 十五、v0.13 变更摘要

- 后台接口前缀由 `/api/admin` 改为 `/api/manage-inner`。
- 新增 `PUT /demos/:id/status`，公开/私密切换不计修改次数。
- 搜索关键词同时匹配标题与标签。
- 管理员必须使用 8–20 位字母+数字强密码，且不支持短信登录。
- 生产环境错误 `data` 恒为 `null`，`/auth/debug/code` 不可用。
- 维护模式、举报、开关等接口保持不变。

## 十六、v0.12 变更摘要

- 新增维护模式：后台开关 + 可编辑公告 + 全屏维护层；维护时仅管理员可登录与访问接口。
- 新增举报提交与处理闭环；管理后台支持状态筛选。
- 作品详情新增举报入口；首页新增本地搜索历史；创作者主页新增分类筛选；24 小时内作品显示「新作」。
- 进度条拖动改为松手后跳转；生产构建移除 console。


---

## 十六、v0.20 社区社交接口

### 评论

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/comments?targetType=&targetId=&sort=time|like&page=` | 通用评论列表（1 作品 / 2 社群帖子 / 3 招募） |
| POST | `/comments` | `targetType,targetId,content,parentId?,mentions?` |
| DELETE | `/comments/:id` | 本人或内容作者删除；主评论同步删除回复 |
| POST/DELETE | `/comments/:id/like` | 点赞 / 取消 |
| PUT | `/comments/:id/pin` | 内容作者置顶 / 取消 |
| PUT | `/comments/settings` | 内容作者开关评论区 |

### 关注与动态

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST/DELETE | `/follows/:id` | 关注 / 取消 |
| GET | `/follows/:id/status` | 关注状态与计数 |
| GET | `/follows/:id/following`、`/followers` | 关注 / 粉丝列表（隐私校验） |
| GET | `/follows/feed` | 已关注创作者的公开作品时间线 |

### 私信 / 黑名单 / 隐私

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/messages` | `toUserId,content,type?,refId?,tag?` |
| GET | `/messages/conversations`、`/messages/:userId` | 会话 / 消息 |
| DELETE | `/messages/conversations/:userId`、`/messages/:id` | 单向删除 |
| GET/POST/DELETE | `/blacklist`、`/blacklist/:id` | 黑名单 |
| GET/PUT | `/privacy` | 关注列表公开、拒收陌生人私信 |

### 通知

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/notifications?type=&page=` | 通知列表 |
| GET | `/notifications/unread` | 未读数 |
| PUT | `/notifications/:id/read`、`/read-all` | 标记已读 |

### 社群

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET/POST | `/communities` | 广场 / 创建（每人最多 2 个） |
| GET | `/communities/my`、`/:id` | 我的 / 详情 |
| PUT | `/communities/:id` | 群主修改设置 |
| POST | `/:id/join`、`/:id/apply` | 加入 / 申请 |
| GET/PUT | `/:id/applies`、`/:id/applies/:applyId` | 申请列表 / 审核 |
| GET/POST | `/:id/posts` | 帖子列表 / 发布 |
| GET/PUT/DELETE | `/posts/:postId` | 帖子详情 / 编辑 / 删除 |
| PUT | `/posts/:postId/pin`、`POST /like` | 置顶 / 点赞 |
| GET/DELETE | `/:id/members`、`/:id/members/:userId` | 成员 / 移出 |
| GET/POST/DELETE | `/:id/blacklist...` | 社群黑名单 |
| POST | `/:id/exit`、`/:id/transfer`、`DELETE /:id` | 退出 / 移交 / 解散 |

### 招募

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET/POST | `/recruits` | 列表 / 发布 |
| GET | `/recruits/mine`、`/:id` | 我的 / 详情 |
| PUT/DELETE | `/recruits/:id` | 编辑 / 删除 |
| PUT | `/:id/status`、`/:id/reactivate` | 状态 / 重新激活 |
| POST | `/:id/apply` | 申请合作（生成招募申请私信） |

### 举报 / 处罚 / 申诉

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/reports` | `targetType` 1 作品 / 2 用户 / 3 歌单 / 4 评论 / 5 帖子 / 6 招募 |
| GET/POST | `/manage-inner/penalties` | 处罚列表 / 四级处罚 |
| GET | `/penalties/mine` | 我的处罚 |
| POST | `/penalties/:id/appeal` | 登录用户申诉 |
| POST | `/appeals/public` | 封禁用户公开申诉（用户名 + 密码） |
| GET/PUT | `/manage-inner/appeals`、`/:id` | 申诉列表 / 维持或撤销 |

### 配图

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/uploads/images` | 最多 9 张 JPG/PNG，返回原始路径与签名预览 |


---

## v0.21 / v0.22 增量接口

### 通知与互动
- `GET /notifications?group=message|interaction|follow|system`：消息中心 4 类聚合。
- 评论创建支持 `mentions: [userId]`，通知 `link` 带 `?comment=评论ID`。
- `POST /messages` 支持正文中的 `/demo/ID` 自动解析为作品卡片。

### 举报 / 敏感词 / 批量
- `GET /reports/mine`：我的举报列表。
- `PUT /manage-inner/reports/:id`：新增 `remark`、`violationType`、`notifyReporter`。
- `GET /manage-inner/sensitive-logs`：敏感词拦截记录。
- `POST /manage-inner/demos/batch`：`{ ids, action: block|public|delete }`。
- `POST /manage-inner/users/batch`：`{ ids, action: warn|mute|ban|unban }`。
- `GET /manage-inner/comments|posts`、`POST /manage-inner/comments|posts/batch`：内容批量管理。
- `GET /manage-inner/logs?action=&from=&to=&adminId=`：操作日志筛选。

### 社群边界
- `DELETE /communities/:id`：申请解散，进入 7 天只读期。
- `POST /communities/:id/dissolve/cancel`：只读期内撤销解散。
- 社群/帖子响应新增 `readOnly`、`dissolveStatus`、`inactive`；帖子新增 `demo` 卡片数据。

## 十八、v0.23 生态与治理接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/user/me` | 增加 `creatorTags` |
| PUT | `/user/tags` | 设置创作者标签（≤3 个，每个 ≤8 字） |
| GET | `/collections/mine` | 我的合集 |
| GET | `/collections/user/:userId` | 用户公开合集 |
| POST | `/collections` | 创建合集（默认私密，最多 10 个） |
| GET/PUT/DELETE | `/collections/:id` | 合集详情/编辑/删除 |
| POST | `/collections/:id/items` | 添加本人公开作品 |
| DELETE | `/collections/:id/items/:demoId` | 移除作品 |
| PUT | `/collections/:id/order` | 调整作品顺序 |
| PUT | `/recruits/:id/results` | 设置多个协作成品（≤9 个本人公开作品） |
| GET | `/manage-inner/sensitive-words` | 敏感词列表 |
| POST | `/manage-inner/sensitive-words` | 新增敏感词 |
| POST | `/manage-inner/sensitive-words/batch` | 批量导入 |
| DELETE | `/manage-inner/sensitive-words/:id` | 删除敏感词 |
| GET | `/manage-inner/dashboard` | 治理看板与最近备份状态 |

通知新增 `mention` 类型；`GET /notifications?type=mention` 可按 @ 分类查询。


## 十九、v0.23.1 体验、治理与隐私接口

### 评论与幂等
- `POST /comments`：主评论最多 500 字，`parentId` 存在时最多 300 字；`mentions` 最多 5 人；重复请求 10 秒内返回同一 `commentId`。
- `POST /communities/:id/posts`、`POST /messages`、`POST /demos`：同样启用 10 秒幂等；重复成功响应头带 `X-Idempotent-Replay: 1`。
- 所有发布类幂等键由用户、方法、路由、规范化请求体和上传文件字段/文件名/大小组成。

### 合集回收站与分享
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/collections/trash` | 30 天回收站列表，返回 `trashDaysLeft` |
| POST | `/collections/:id/restore` | 恢复未过期合集 |
| DELETE | `/collections/:id/permanent` | 永久删除并释放创建名额 |
| GET | `/collections/:id/share` | 查看当前分享 key / 过期时间 |
| POST | `/collections/:id/share` | 生成分享链接，`days` 为 0/1/7/30 |
| DELETE | `/collections/:id/share` | 撤销分享 |
| GET | `/collections/shared/:key` | 登录用户通过 key 查看私密合集，返回 `isOwner:false` |

合集公开、删除、进入回收站时自动清空 `share_key`；过期或失效统一返回 404「该分享链接已失效」。

### 个人数据与隐私
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/user/export` | 导出本人 JSON：account、demos、comments、messages、playlists、collections；不含密码 |
| GET | `/user/me` | 新增 `creatorTags`、`tagCooldown`（7 天） |
| PUT | `/user/tags` | 标签未变化不消耗冷却；冷却期内返回 400 |

注销冷静期结束后清空手机号、密码、简介、标签、头像和登录信息，公开内容通过 `delete_status` 动态署名「已注销用户」。

### 治理与运维
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| POST | `/manage-inner/users/batch` | action 增加 `unban` 批量解封 |
| POST | `/manage-inner/demos/batch` | action 增加 `public` 解封、`restore` 恢复 |
| POST | `/manage-inner/reports/batch` | action `dismiss` 批量取消、`pending` 改回待处理 |
| GET | `/manage-inner/system` | 版本、运行时长、数据库状态、磁盘占用、最近备份 |
| POST | `/manage-inner/system/reset-rate-limit` | 清空内存限流与短信冷却计数 |
| POST | `/manage-inner/system/cleanup-logs` | 触发 90 天前日志清理 |

`GET /manage-inner/dashboard` 增加 `system` 字段；`GET /penalties/mine` 每条记录增加 `resolved`（禁言到期或申诉通过）。

### 社群边界
- `PUT /communities/posts/:postId/pin`：最多 3 条同时置顶，第 4 条返回 400。
- `PUT /communities/:id` 公告最多 200 字，支持换行；公告变化时给成员发送系统通知。
- 公开社群列表按 `created_at DESC` 排序，`inactive=1` 只影响前端弱化样式。

## 二十、v0.24 玩法、精选、动态与签到接口

### 听歌识创作者
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/quiz/daily` | 获取/继续当日挑战；5 题、4 个选项、15 秒片段；不返回正确答案 |
| GET | `/quiz/practice?count=5` | 自由练习，每次新会话，不写正式成绩 |
| POST | `/quiz/answer` | 提交 `sessionId/questionId/optionUserId`；完成返回得分与最高连对 |
| GET | `/quiz/me` | 本人最高分、最高连对、近 30 天历史 |
| PUT | `/quiz/setting` | 创作者开关 `{ allowQuiz: boolean }` |

题目仅包含公开、未删除/下架、时长 ≥30 秒且创作者允许的作品；每日挑战按 `(user_id, quiz_date)` 唯一，重复提交返回已完成结果。

### 精选与动态
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/demos?featured=1` | 精选公开作品，按 `featured_at DESC` |
| PUT | `/manage-inner/demos/:id/featured` | 管理员标记/取消精选，body `{ featured: 0\|1 }` |
| GET | `/users/:id/dynamics` | 个人主页动态：公开作品、公开社群帖子、公开招募 |

### 运营与签到
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/manage-inner/dashboard` | 总用户/作品/社群/帖子、举报处理率、7 日趋势 |
| GET | `/manage-inner/reports/daily.csv` | 今日运营 CSV 下载 |
| POST | `/manage-inner/system/cleanup-expired` | 清理 30 天前通知/日志/玩法/签到 |
| GET | `/communities/:id/checkin` | 本人签到状态与连续天数 |
| POST | `/communities/:id/checkin` | 每日签到；重复签到返回 `justChecked:false` |

`GET /health` 新增 `quiz`（eligibleDemos/creators/ready）与 `jobs`（cleanup/backup）状态，不包含敏感配置。

## 二十一、v0.25 版本、留言板、备注、工具、挑战、聚合与手记接口

### 版本
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/demos/:id/versions` | 版本列表；首版为虚拟记录，按版本号倒序 |
| POST | `/demos/:id/versions` | 作者上传新版本，multipart `audio` + `note`，最多 10 版 |
| GET | `/demos/:id/versions/:vid/play` | 获取该版本签名播放地址 |
| DELETE | `/demos/:id/versions/:vid` | 软删除版本；当前版自动回退 |

### 留言板与备注
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/users/:id/guestbook` | 留言分页，置顶优先；最多 20 页 |
| POST | `/users/:id/guestbook` | 发布 200 字内留言；60 秒内同人同板一次 |
| DELETE | `/guestbook/:gid` | 留言者或板主删除 |
| PUT | `/users/:id/guestbook/pin` | 板主置顶/取消置顶 |
| PUT | `/users/:id/guestbook/switch` | 板主开关留言板 |
| PUT | `/collections/note` | 新增/覆盖本人收藏备注 |
| GET | `/collections/notes?keyword=` | 本人备注检索 |
| DELETE | `/collections/note/:demoId` | 删除本人备注 |

### 工具箱
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/tools/quota` | 三项工具今日剩余次数 |
| POST | `/tools/tags` | 音频 multipart，返回 3–5 个候选标签 |
| POST | `/tools/bpm` | 音频 multipart，返回 BPM 与稳定度描述 |
| POST | `/tools/lyrics` | JSON 关键词/情绪/主题，返回三组四行片段 |
| POST | `/tools/feedback` | `{tool,useful}`，仅系统级计数 |

### 挑战、聚合与手记
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/challenges` | 活动列表与当前活动 |
| GET | `/challenges/:id` | 活动详情、精选在前、投稿时间线 |
| POST | `/challenges/:id/entries` | 作者投公开作品；同活动唯一 |
| POST | `/manage-inner/challenges` | 管理员创建活动 |
| PUT | `/manage-inner/challenges/:id` | 管理员编辑/结束/归档 |
| PUT | `/manage-inner/challenges/:id/feature` | 管理员标记/取消精选 |
| GET | `/tags/:name/aggregate?type=demo\|creator\|group\|recruit` | 标签四分区聚合；作品不足 3 条返回回落 |
| GET/PUT/DELETE | `/demos/:id/journal` | 手记读取/作者保存/作者删除 |

`GET /health` 新增 `features` 七项开关状态；`GET /site/status` 同样返回开关，供前端隐藏入口。

## 二十二、v0.27 答题、接力与大模型助手接口

### 统一答题
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/quiz/modes` | 五种答题模式与开关状态 |
| GET | `/quiz/guess?type=guess_name\|guess_category&count=5` | 猜歌名/猜分类会话，不返回作品 ID |
| POST | `/quiz/typed/answer` | `{sessionId,questionId,optionId}`；提交后返回正误 |
| GET | `/quiz/daily` / `/quiz/practice` | 原有识创作者模式保留 |
| POST | `/quiz/answer` | 原有识创作者答案提交 |

### 创作者自定义答题
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/demos/:id/quiz` | 题目列表；他人不返回正确答案 |
| POST | `/demos/:id/quiz` | 作者新增，单作品最多 5 道 |
| PUT | `/demos/:id/quiz/:quizId` | 作者编辑 |
| DELETE | `/demos/:id/quiz/:quizId` | 作者删除 |
| POST | `/demos/:id/quiz/:quizId/answer` | `{selectedIndex}`，仅当前页面反馈 |
| GET | `/demos/:id/quiz/stats` | 作者查看总答题数、正确数、正确率 |

### 主题挑战答题
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/challenges/:id/quiz` | 活动题目与个人最高分 |
| POST | `/challenges/:id/quiz/answer` | `{quizId,selectedIndex}` |
| GET | `/challenges/:id/quiz/me` | 个人最高分/已答数 |
| GET | `/manage-inner/challenges/:id/quiz` | 管理员查看题目与统计 |
| POST | `/manage-inner/challenges/:id/quiz/generate` | 从当期公开投稿生成题目，最多 10 道 |
| DELETE | `/manage-inner/challenges/:id/quiz/:quizId` | 管理员删除题目 |

### 共创接力
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/relays` | 全站接力列表 |
| GET | `/relays/:id` | 详情、队列、时间线 |
| POST | `/relays/:id/join` | 报名排队 |
| POST | `/relays/:id/segments` | 上传一棒，multipart `audio` + `note` |
| POST | `/manage-inner/relays` | 管理员发起全站接力 |
| PUT | `/manage-inner/relays/:id/status` | 管理员切换状态 |
| GET | `/communities/:id/relays` | 社群接力列表（需成员） |
| POST | `/communities/:id/relays` | 群主/管理员发起社群接力 |

### 大模型助手
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/ai/status` | 是否可用、模型、剩余额度 |
| GET | `/ai/quota` | 当日已用/上限/剩余 |
| POST | `/ai/lyrics_polish` | 歌词润色，body `{lyrics,style}` |
| POST | `/ai/inspiration` | 灵感发散，body `{keywords,mood}` |
| POST | `/ai/copywriting` | 文案优化，body `{title,text,scene}` |
| POST | `/ai/chords` | 和弦建议，body `{mood,style,key}` |
| GET | `/manage-inner/ai/config` | 管理员读取配置，密钥仅末四位 |
| PUT | `/manage-inner/ai/config` | 保存服务商、地址、模型、额度、开关、密钥 |
| GET | `/manage-inner/ai/stats?days=7` | 每日各能力调用统计 |

### 功能开关与举报
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/manage-inner/features` | 13 项功能开关 |
| PUT | `/manage-inner/features` | `{name,enabled}`，立即生效并写操作日志 |
| POST | `/reports` | targetType 9–12：自定义题/接力片段/AI 内容/挑战题 |
