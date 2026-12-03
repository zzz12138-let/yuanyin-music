<template>
  <article
  class="demo-card"
  :class="{ unavailable: !demo.isAvailable }"
  role="link"
  tabindex="0"
  @click="goDetail"
  @keydown.enter="goDetail"
  @keydown.space.prevent="goDetail"
>
    <div class="cover-wrap">
      <img :src="fileUrl(demo.coverThumbUrl || demo.coverUrl)" :alt="demo.title" loading="lazy" />
      <div class="cover-shade"></div>

      <span class="category-chip">{{ demo.categoryLabel }}</span>
      <span v-if="!demo.isPublic" class="private-chip">私密</span>
      <span v-if="isNew" class="new-chip">新作</span>

      <button class="play-fab" type="button" :disabled="!demo.isAvailable" @click.stop="$emit('play', demo)">
        <el-icon><VideoPlay /></el-icon>
      </button>

      <div v-if="!demo.isAvailable" class="unavailable-mask">作品已失效</div>
    </div>

    <div class="card-info">
      <h3 class="text-ellipsis">{{ demo.title }}</h3>
      <div class="meta-row">
        <div class="author">
          <el-avatar :size="18" :src="fileUrl(demo.author?.avatar)" alt="用户头像" />
          <span class="text-ellipsis">{{ demo.author?.nickname || '已注销用户' }}</span>
          <span v-if="demo.author?.banned" class="banned-tag">已封禁</span>
        </div>
        <span class="time">{{ fromNow(demo.createdAt) }}</span>
      </div>
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue';
import { useRouter } from 'vue-router';
import dayjs from 'dayjs';
import { fileUrl } from '@/utils/media';
import { fromNow } from '@/utils/format';

const props = defineProps({
  demo: { type: Object, required: true },
});
defineEmits(['play']);

const router = useRouter();

const isNew = computed(() => {
  if (!props.demo.createdAt) return false;
  return dayjs().diff(dayjs(props.demo.createdAt), 'hour') < 24;
});

function goDetail() {
  router.push(`/demo/${props.demo.demoId}`);
}
</script>

<style scoped>
.demo-card {
  cursor: pointer;
  border-radius: 16px;
  background: #fff;
  border: 1px solid var(--yy-card-line);
  overflow: hidden;
  transition: transform 0.24s ease, box-shadow 0.24s ease;
}

.demo-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 18px 36px rgba(6, 8, 24, 0.22);
}

.cover-wrap {
  position: relative;
  aspect-ratio: 1 / 1;
  overflow: hidden;
  background: #eef0f7;
}

.cover-wrap img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.45s ease;
}

.demo-card:hover .cover-wrap img {
  transform: scale(1.05);
}

.cover-shade {
  position: absolute;
  inset: auto 0 0 0;
  height: 40%;
  background: linear-gradient(180deg, transparent, rgba(15, 18, 34, 0.45));
  pointer-events: none;
}

.category-chip,
.private-chip {
  position: absolute;
  top: 10px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 10px;
  letter-spacing: 0.4px;
  background: rgba(15, 18, 34, 0.55);
  color: #f1f2fb;
  backdrop-filter: blur(6px);
}

.category-chip {
  left: 10px;
}

.private-chip {
  right: 10px;
  background: rgba(108, 92, 231, 0.85);
  color: #fff;
}

.new-chip {
  position: absolute;
  left: 10px;
  bottom: 10px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 10px;
  letter-spacing: 0.5px;
  background: rgba(167, 139, 250, 0.95);
  color: #2e1065;
  font-weight: 600;
  z-index: 2;
}

.play-fab {
  position: absolute;
  right: 12px;
  bottom: 12px;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: none;
  display: grid;
  place-items: center;
  font-size: 17px;
  color: #fff;
  background: linear-gradient(135deg, #7c6cf0, #5b4bd6);
  box-shadow: 0 8px 20px rgba(12, 10, 40, 0.45);
  opacity: 0;
  transform: translateY(6px);
  transition: opacity 0.2s ease, transform 0.2s ease;
  cursor: pointer;
  z-index: 3;
}

.demo-card:hover .play-fab {
  opacity: 1;
  transform: translateY(0);
}

.play-fab:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}

.demo-card.unavailable .cover-wrap img {
  filter: grayscale(1);
}

.card-info {
  padding: 12px 14px 14px;
}

.card-info h3 {
  margin: 0 0 7px;
  font-size: 15px;
  font-weight: 600;
  color: var(--yy-ink);
}

.meta-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.banned-tag {
  flex: none;
  padding: 1px 5px;
  border-radius: 4px;
  background: rgba(148, 163, 184, 0.18);
  color: var(--yy-text-3);
  font-size: 10px;
}

.author {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--yy-ink-3);
  min-width: 0;
}

.time {
  flex-shrink: 0;
  font-size: 11px;
  color: var(--yy-ink-3);
}

@media (max-width: 767px) {
  .play-fab {
    opacity: 1;
    transform: none;
    width: 34px;
    height: 34px;
    font-size: 14px;
  }
  .card-info h3 {
    font-size: 13.5px;
  }
  .author {
    font-size: 11px;
  }
  .time {
    font-size: 10px;
  }
}
</style>
