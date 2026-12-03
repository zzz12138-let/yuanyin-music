<template>
  <div class="not-found">
    <div class="code">404</div>
    <h2>这一页没有被写进歌里</h2>
    <p>你访问的页面不存在，或者已经被移到回收站。</p>
    <el-button type="primary" round size="large" @click="$router.push('/')">回到发现音乐</el-button>
  </div>
</template>

<style scoped>
.not-found {
  padding: 100px 20px;
  text-align: center;
}

.code {
  font-size: 72px;
  font-weight: 700;
  letter-spacing: 6px;
  background: linear-gradient(135deg, #f3c483, #8b6a44);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.not-found h2 {
  margin: 10px 0 8px;
  font-size: 22px;
  font-weight: 600;
}

.not-found p {
  margin: 0 0 24px;
  color: var(--yy-text-3);
  font-size: 13px;
}
</style>
