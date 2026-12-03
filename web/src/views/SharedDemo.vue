<template>
  <div class="share-page">
    <div v-if="loading" class="section-card">
      <el-skeleton :rows="6" animated />
    </div>

    <template v-else-if="demo">
      <div class="share-card">
        <div class="share-cover">
          <img :src="fileUrl(demo.coverUrl)" alt="作品封面" />
        </div>
        <div class="share-body">
          <span class="eyebrow">PRIVATE SHARE · 仅登录可见</span>
          <h2>{{ demo.title }}</h2>
          <div class="author">
            <el-avatar :size="28" :src="fileUrl(demo.author?.avatar)" alt="用户头像" />
            <span>{{ demo.author?.nickname || '已注销用户' }}</span>
          </div>

          <div class="share-stats">
            <span>{{ demo.categoryLabel }}</span>
            <span>{{ formatDuration(demo.duration) }}</span>
            <span>{{ formatCount(demo.playCount) }} 播放</span>
          </div>

          <div class="share-actions">
            <el-button type="primary" round size="large" @click="play">
              <el-icon><VideoPlay /></el-icon>播放并加入队列
            </el-button>
            <el-button round size="large" @click="$router.push('/')">去发现更多</el-button>
          </div>

          <p class="expire-hint">
            {{ demo.expireAt ? `该链接有效期至 ${formatDateTime(demo.expireAt)}，过期后需重新获取。` : '该分享链接永久有效，可随时由作者撤销。' }}
          </p>

          <div class="soft-divider"></div>
          <h3 class="block-title">作品简介</h3>
          <p class="desc">{{ demo.description || '创作者还没有填写简介。' }}</p>

          <template v-if="demo.lyrics">
            <div class="soft-divider"></div>
            <h3 class="block-title">歌词</h3>
            <pre class="lyrics">{{ demo.lyrics }}</pre>
          </template>
        </div>
      </div>
    </template>

    <EmptyState v-else icon="Link" title="分享链接已失效" description="链接可能已过期、被撤销，或作品已下架">
      <el-button type="primary" round @click="$router.push('/')">回到发现音乐</el-button>
    </EmptyState>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import EmptyState from '@/components/EmptyState.vue';
import { accessShare } from '@/api/demo';
import { usePlayerStore } from '@/store/player';
import { fileUrl } from '@/utils/media';
import { formatCount, formatDateTime, formatDuration } from '@/utils/format';

const route = useRoute();
const player = usePlayerStore();
const demo = ref(null);
const loading = ref(true);

async function load() {
  loading.value = true;
  try {
    demo.value = await accessShare(route.params.key);
  } catch {
    demo.value = null;
  } finally {
    loading.value = false;
  }
}

function play() {
  player.playDemo(demo.value, { shareKey: route.params.key });
  ElMessage.success('已加入播放队列');
}

onMounted(load);
</script>

<style scoped>
.share-page {
  max-width: 900px;
  margin: 0 auto;
}

.share-card {
  display: grid;
  grid-template-columns: 300px 1fr;
  gap: 28px;
  padding: 24px;
  border-radius: 20px;
  border: 1px solid var(--yy-line);
  background:
    radial-gradient(circle at 8% 10%, rgba(221, 154, 76, 0.16), transparent 45%),
    linear-gradient(160deg, rgba(255, 255, 255, 0.04), rgba(255, 255, 255, 0.012));
}

.share-cover {
  aspect-ratio: 1 / 1;
  border-radius: 16px;
  overflow: hidden;
  background: #221f27;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
}

.share-cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.eyebrow {
  font-size: 10px;
  letter-spacing: 2px;
  color: var(--yy-primary);
}

.share-body h2 {
  margin: 8px 0 12px;
  font-size: 28px;
  font-weight: 600;
}

.author {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  margin-bottom: 16px;
}

.share-stats {
  display: flex;
  gap: 16px;
  font-size: 11.5px;
  color: var(--yy-text-3);
  margin-bottom: 20px;
}

.share-actions {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.expire-hint {
  font-size: 11px;
  color: var(--yy-text-3);
  margin: 14px 0 0;
}

.block-title {
  margin: 0 0 10px;
  font-size: 13.5px;
  font-weight: 600;
}

.desc {
  margin: 0;
  color: var(--yy-text-2);
  font-size: 13px;
  line-height: 1.9;
  white-space: pre-wrap;
}

.lyrics {
  margin: 0;
  font-family: inherit;
  color: var(--yy-text-2);
  font-size: 13px;
  line-height: 2;
  white-space: pre-wrap;
}

@media (max-width: 760px) {
  .share-card {
    grid-template-columns: 1fr;
  }
  .share-cover {
    max-width: 220px;
  }
  .share-body h2 {
    font-size: 22px;
  }
}
</style>
