<template>
  <div class="page-wrap narrow">
    <div class="page-heading">
      <div>
        <h1>{{ isFollowers ? '粉丝' : '关注' }}</h1>
        <p>{{ isFollowers ? '这些人在关注 TA。' : 'TA 正在关注的创作者。' }}</p>
      </div>
      <router-link :to="`/creator/${route.params.id}`" class="muted-link">返回主页</router-link>
    </div>

    <div v-if="loading" class="section-card">正在加载…</div>
    <div v-else-if="error" class="section-card empty-card">{{ error }}</div>
    <div v-else-if="!list.length" class="section-card empty-card">
      {{ isFollowers ? '还没有粉丝' : '还没有关注任何人' }}
    </div>
    <div v-else class="follow-list">
      <div v-for="user in list" :key="user.userId" class="follow-row">
        <router-link :to="`/creator/${user.userId}`" class="person">
          <el-avatar :size="42" :src="fileUrl(user.avatar)" alt="用户头像" />
          <div>
            <strong>{{ user.nickname }}</strong>
            <p>{{ user.bio || '这位创作者还没有写下简介。' }}</p>
          </div>
        </router-link>
        <FollowButton :user-id="user.userId" size="small" />
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import { getFollowers, getFollowing } from '@/api/social';
import FollowButton from '@/components/FollowButton.vue';
import { fileUrl } from '@/utils/media';

const route = useRoute();
const list = ref([]);
const loading = ref(true);
const error = ref('');
const isFollowers = computed(() => route.path.endsWith('/followers'));

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const api = isFollowers.value ? getFollowers : getFollowing;
    const data = await api(route.params.id, { page: 1, pageSize: 50 });
    list.value = data.list;
  } catch (err) {
    error.value = err?.response?.data?.message || '这个列表暂时不可见';
    list.value = [];
  } finally {
    loading.value = false;
  }
}

onMounted(load);
watch(() => route.fullPath, load);
</script>

<style scoped>
.follow-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.follow-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 14px 16px;
  border-radius: 14px;
  background: var(--yy-bg-soft);
  border: 1px solid var(--yy-line);
}

.person {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--yy-text);
  min-width: 0;
}

.person strong {
  font-size: 14px;
}

.person p {
  margin: 3px 0 0;
  color: var(--yy-text-3);
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 420px;
}
</style>
