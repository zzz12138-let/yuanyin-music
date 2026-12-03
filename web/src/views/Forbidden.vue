<template>
  <div class="forbidden">
    <div class="lock-art">
      <svg viewBox="0 0 120 120" width="120" height="120" fill="none">
        <rect x="24" y="52" width="72" height="50" rx="12" stroke="currentColor" stroke-width="3" opacity="0.55" />
        <path d="M42 52V40a18 18 0 0 1 36 0v12" stroke="currentColor" stroke-width="3" opacity="0.55" />
        <circle cx="60" cy="74" r="6" fill="currentColor" opacity="0.75" />
        <path d="M60 80v10" stroke="currentColor" stroke-width="3" stroke-linecap="round" opacity="0.75" />
      </svg>
    </div>
    <div class="code">403</div>
    <h2>你暂时没有权限访问这个内容</h2>
    <p>这里可能是站长后台或他人的私密空间，回首页继续听歌吧。</p>
    <div class="actions">
      <el-button type="primary" round size="large" @click="$router.push('/')">返回首页</el-button>
      <el-button round size="large" @click="$router.back()">返回上一页</el-button>
    </div>
  </div>
</template>

<style scoped>
.forbidden {
  padding: 90px 20px;
  text-align: center;
  color: var(--yy-text);
}

.lock-art {
  color: #a99df7;
  margin-bottom: 6px;
}

.code {
  font-size: 54px;
  font-weight: 700;
  letter-spacing: 8px;
  background: linear-gradient(135deg, #a99df7, #6c5ce7);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.forbidden h2 {
  margin: 8px 0 8px;
  font-size: 22px;
  font-weight: 600;
  color: #f5f7ff;
}

.forbidden p {
  margin: 0 0 26px;
  color: var(--yy-text-3);
  font-size: 13px;
}

.actions {
  display: flex;
  gap: 10px;
  justify-content: center;
}
</style>
