<template>
  <div class="loading-notes">
    <div class="notes">
      <span v-for="i in 4" :key="i" :style="{ animationDelay: `${(i - 1) * 0.14}s` }">♪</span>
    </div>
    <p>{{ text }}</p>
  </div>
</template>

<script setup>
defineProps({
  text: { type: String, default: '正在翻找同频的声音…' },
});
</script>

<style scoped>
.loading-notes {
  padding: 56px 20px;
  text-align: center;
}

.notes {
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 6px;
  height: 34px;
  margin-bottom: 12px;
}

.notes span {
  font-size: 20px;
  color: var(--yy-primary);
  animation: bounce-note 1s ease-in-out infinite;
  opacity: 0.4;
}

.notes span:nth-child(2) {
  color: var(--yy-accent);
}
.notes span:nth-child(3) {
  color: #a99df7;
}

@keyframes bounce-note {
  0%,
  100% {
    transform: translateY(0);
    opacity: 0.35;
  }
  40% {
    transform: translateY(-14px);
    opacity: 1;
  }
}

p {
  margin: 0;
  font-size: 12.5px;
  color: var(--yy-text-3);
}
</style>
