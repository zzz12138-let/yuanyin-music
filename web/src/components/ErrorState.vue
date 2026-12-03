<template>
  <div class="error-state">
    <div class="art">
      <svg viewBox="0 0 80 80" width="64" height="64" fill="none">
        <circle cx="40" cy="40" r="30" stroke="currentColor" stroke-width="2.5" opacity="0.5" />
        <path d="M40 24v20" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" />
        <circle cx="40" cy="55" r="2.6" fill="currentColor" />
      </svg>
    </div>
    <p class="title">{{ title }}</p>
    <p class="desc">{{ description }}</p>
    <el-button v-if="retryText" round :loading="loading" @click="$emit('retry')">{{ retryText }}</el-button>
  </div>
</template>

<script setup>
defineProps({
  title: { type: String, default: '网络好像开小差了' },
  description: { type: String, default: '检查一下网络，或者稍后再试试吧' },
  retryText: { type: String, default: '重新加载' },
  loading: { type: Boolean, default: false },
});
defineEmits(['retry']);
</script>

<style scoped>
.error-state {
  padding: 52px 20px;
  text-align: center;
  border: 1px dashed var(--yy-line-strong);
  border-radius: 16px;
  background: rgba(255, 255, 255, 0.02);
  color: var(--yy-text-3);
}

.art {
  color: #ff9aa8;
  margin-bottom: 8px;
}

.title {
  margin: 0 0 6px;
  font-size: 14px;
  color: var(--yy-text-2);
}

.desc {
  margin: 0 0 18px;
  font-size: 12.5px;
}
</style>
