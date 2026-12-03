<template>
  <div class="empty-block">
    <div class="empty-art">
      <svg viewBox="0 0 120 120" width="104" height="104" fill="none">
        <circle cx="60" cy="60" r="42" stroke="currentColor" stroke-width="2" opacity="0.28" />
        <circle cx="60" cy="60" r="30" stroke="currentColor" stroke-width="1.5" opacity="0.2" />
        <circle cx="60" cy="60" r="8" fill="currentColor" opacity="0.16" />
        <circle cx="60" cy="60" r="3" fill="currentColor" opacity="0.5" />
        <path
          d="M78 34v26.5a7.5 7.5 0 1 1-3-6V40l-14 3v22.5a7.5 7.5 0 1 1-3-6V36l20-4.5v2.5z"
          fill="currentColor"
          opacity="0.55"
        />
      </svg>
    </div>
    <p class="title">{{ title }}</p>
    <p v-if="description">{{ description }}</p>
    <div v-if="$slots.default" class="actions"><slot /></div>
  </div>
</template>

<script setup>
defineProps({
  icon: { type: String, default: 'Headset' },
  title: { type: String, default: '这里还是空的' },
  description: { type: String, default: '' },
});
</script>

<style scoped>
.empty-art {
  color: var(--yy-text-3);
  margin-bottom: 6px;
  display: flex;
  justify-content: center;
}

.section-card .empty-art {
  color: #a99df7;
}

.title {
  color: var(--yy-text-2);
  font-size: 14px;
}
.actions {
  margin-top: 16px;
}
</style>
