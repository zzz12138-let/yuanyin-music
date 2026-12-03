<template>
  <div class="auth-page">
    <div class="auth-visual">
      <div class="glow glow-a"></div>
      <div class="glow glow-b"></div>
      <div class="vinyl"></div>

      <div class="visual-content">
        <div class="brand-line">
          <span class="brand-mark">源</span>
          <span>源起音乐</span>
        </div>
        <h1>把你的 Demo，<br />唱给同频的人听。</h1>
        <p class="visual-sub">面向原创音乐人的小众创作社区 · v0.27</p>

        <ul class="visual-points">
          <li><span>01</span> 先发后审，作品即时公开</li>
          <li><span>02</span> 时间线曝光，不掺算法推荐</li>
          <li><span>03</span> 收藏、歌单与创作者主页</li>
        </ul>
      </div>

      <div class="visual-footer">ORIGIN MUSIC · DEMO COMMUNITY</div>
    </div>

    <div class="auth-panel">
      <div class="auth-card">
        <router-link to="/" class="mobile-brand">
          <span class="brand-mark">源</span> 源起音乐
        </router-link>
        <h2>{{ title }}</h2>
        <p class="subtitle">{{ subtitle }}</p>
        <slot />
      </div>
    </div>
  </div>
</template>

<script setup>
defineProps({
  title: { type: String, required: true },
  subtitle: { type: String, default: '' },
});
</script>

<style scoped>
.auth-page {
  min-height: 100vh;
  display: grid;
  grid-template-columns: 1.1fr 1fr;
  background: var(--yy-bg);
}

.auth-visual {
  position: relative;
  overflow: hidden;
  padding: 56px 52px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  background: linear-gradient(150deg, #171c3b 0%, #0f1222 62%);
  border-right: 1px solid var(--yy-line);
}

.glow {
  position: absolute;
  border-radius: 50%;
  filter: blur(80px);
  opacity: 0.65;
}
.glow-a {
  width: 380px;
  height: 380px;
  left: -80px;
  top: -60px;
  background: rgba(108, 92, 231, 0.5);
}
.glow-b {
  width: 300px;
  height: 300px;
  right: 40px;
  bottom: -60px;
  background: rgba(0, 210, 184, 0.22);
}

.vinyl {
  position: absolute;
  width: 560px;
  height: 560px;
  right: -200px;
  bottom: -220px;
  border-radius: 50%;
  background: repeating-radial-gradient(circle, rgba(255, 255, 255, 0.05) 0 1px, transparent 1px 16px);
  opacity: 0.6;
}

.visual-content {
  position: relative;
  z-index: 1;
  max-width: 470px;
}

.brand-line {
  display: flex;
  align-items: center;
  gap: 10px;
  font-weight: 600;
  letter-spacing: 1px;
  margin-bottom: 46px;
  color: var(--yy-text);
}

.brand-mark {
  width: 34px;
  height: 34px;
  border-radius: 11px;
  display: inline-grid;
  place-items: center;
  font-weight: 700;
  color: #fff;
  background: linear-gradient(135deg, #8d80ee, #5b4bd6);
}

.visual-content h1 {
  font-size: 42px;
  line-height: 1.35;
  margin: 0 0 18px;
  font-weight: 600;
  letter-spacing: 1px;
  color: #f5f7ff;
}

.visual-sub {
  color: var(--yy-text-3);
  font-size: 13px;
  letter-spacing: 0.6px;
  margin: 0 0 40px;
}

.visual-points {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 15px;
  color: var(--yy-text-2);
  font-size: 14px;
}

.visual-points span {
  color: #a99df7;
  font-family: 'SF Mono', monospace;
  margin-right: 10px;
  font-size: 11px;
}

.visual-footer {
  position: absolute;
  left: 52px;
  bottom: 32px;
  font-size: 10px;
  letter-spacing: 3px;
  color: var(--yy-text-3);
}

.auth-panel {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 40px 24px;
}

.auth-card {
  width: 100%;
  max-width: 400px;
  padding: 36px 32px;
  border-radius: 20px;
  background: #fff;
  box-shadow: 0 24px 60px rgba(4, 6, 20, 0.45);
}

.mobile-brand {
  display: none;
  align-items: center;
  gap: 8px;
  text-decoration: none;
  font-weight: 600;
  margin-bottom: 24px;
  color: var(--yy-ink);
}

.auth-card h2 {
  margin: 0 0 6px;
  font-size: 26px;
  font-weight: 600;
  color: var(--yy-ink);
}

.subtitle {
  margin: 0 0 26px;
  color: var(--yy-ink-3);
  font-size: 13px;
}

@media (max-width: 900px) {
  .auth-page {
    grid-template-columns: 1fr;
  }
  .auth-visual {
    display: none;
  }
  .mobile-brand {
    display: flex;
  }
  .auth-card {
    padding: 28px 22px;
  }
}
</style>
