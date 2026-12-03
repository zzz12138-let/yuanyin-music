<template>
  <div class="page-wrap narrow rules-page">
    <div class="page-heading">
      <div>
        <h1>社区规则</h1>
        <p>这里是一个安静的原创音乐社区。规则不复杂，只希望每个人都能被好好听见。</p>
      </div>
    </div>

    <section class="section-card">
      <h2>社区公约</h2>
      <p>围绕原创 Demo 交流，尊重创作者，也尊重不同的声音。不攀比数据，不制造焦虑，不把这里变成灌水广场。</p>
    </section>

    <section class="section-card">
      <h2>行为规范</h2>
      <ul>
        <li>不发布色情低俗、违法违规、人身攻击、垃圾广告内容。</li>
        <li>不抄袭、不盗用他人作品，引用请先获得授权。</li>
        <li>不恶意刷播放、刷赞、刷评论，不批量骚扰其他用户。</li>
        <li>私信保持克制，对方明确拒绝后不要继续打扰。</li>
      </ul>
    </section>

    <section class="section-card">
      <h2>处罚标准</h2>
      <div class="level"><strong>一级 · 内容下架</strong><span>初次轻微违规，仅移除违规内容。</span></div>
      <div class="level"><strong>二级 · 账号警告</strong><span>发送站内警告并留存记录。</span></div>
      <div class="level"><strong>三级 · 短期禁言</strong><span>3 / 7 / 30 天，限制发布作品、发帖、评论，保留浏览、点赞、收藏与私信。</span></div>
      <div class="level"><strong>四级 · 永久封禁</strong><span>永久限制全部交互功能，并下架账号公开内容。</span></div>
      <p class="muted">所有处罚人工审核，可在「个人设置 - 我的处罚」提交申诉，3 个工作日内复核。</p>
    </section>

<section class="section-card">
      <h2>合集与标签</h2>
      <ul>
        <li>个人合集默认私密，最多创建 10 个；删除后进入 30 天回收站，冷静期内占用创建名额。</li>
        <li>私密合集可生成 1 天 / 7 天 / 30 天 / 永久分享链接，仅登录用户可查看和播放；合集转为公开、删除或进入回收站后链接立即失效。</li>
        <li>创作者标签最多 3 个，每个不超过 8 个字；设置后 7 天内不可修改。</li>
        <li>合集标题、简介、创作者标签、社群公告、招募标题与正文均经过敏感词校验。</li>
      </ul>
    </section>

    <section class="section-card">
      <h2>举报与申诉</h2>
      <p>作品、评论、帖子、招募、用户主页均有举报入口。同一用户对同一内容 24 小时内只能举报 1 次；举报后由人工处理，处理结果会通过站内消息通知。</p>
      <p>每条处罚记录仅可提交 1 次申诉，申诉驳回后不可再次提交；审核结果会通过站内消息送达。</p>
      <router-link to="/settings" class="muted-link">前往个人设置查看处罚与申诉</router-link>
    </section>

    <section id="privacy" class="section-card">
      <h2>隐私说明</h2>
      <p>我们只收集完成注册、登录、发布和互动所必需的信息：手机号用于登录与找回账号，昵称、头像、简介和作品用于展示，评论、私信和举报用于社区互动与人工治理。</p>
      <ul>
        <li>手机号、密码等敏感信息不会展示给其他用户；密码仅以加密摘要形式保存。</li>
        <li>我们不会把个人信息出售给第三方，也不会用于广告追踪或算法推荐。</li>
        <li>你可以在「个人设置」导出自己的账号、作品、评论和私信数据，也可以申请注销账号。</li>
        <li>注销冷静期结束后，手机号、密码、简介、标签和登录信息会被清空，公开内容保留并署名「已注销用户」。</li>
        <li>举报、处罚和申诉记录仅用于社区治理与安全审计，按日志保留规则定期清理。</li>
      </ul>
      <p class="muted">如对隐私处理有疑问，可通过站内举报/申诉入口联系管理员。</p>
    </section>
  </div>
</template>

<style scoped>
h2 {
  margin: 0 0 10px;
  font-size: 17px;
}

p,
li {
  color: var(--yy-text-2);
  line-height: 1.85;
  font-size: 13px;
}

ul {
  padding-left: 18px;
  margin: 0;
}

.level {
  display: flex;
  gap: 12px;
  padding: 9px 0;
  border-bottom: 1px solid var(--yy-line);
}

.level strong {
  min-width: 120px;
  font-size: 13px;
}

.level span {
  color: var(--yy-text-3);
  font-size: 12px;
}

.muted {
  margin: 14px 0 0;
  color: var(--yy-text-3);
  font-size: 12px;
}
</style>
