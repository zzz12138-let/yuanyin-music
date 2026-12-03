<template>
  <div>
    <div v-if="loading" class="section-card"><el-skeleton :rows="6" animated /></div>
    <template v-else-if="challenge">
      <div class="page-heading">
        <div><h2>{{ challenge.title }}</h2><p>{{ challenge.intro }}</p></div>
        <el-tag effect="plain">#{{ challenge.tag }}</el-tag>
      </div>
      <div class="challenge-meta section-card">
        <span>{{ STATUS[challenge.status] }}</span>
        <span>{{ formatDateTime(challenge.startAt) }} — {{ formatDateTime(challenge.endAt) }}</span>
        <span>{{ total }} 份投稿</span>
      </div>
      <ChallengeQuizSection v-if="challenge" :challenge-id="challenge.id" :status="challenge.status" />
      <div v-if="canSubmit" class="section-card submit-box">
        <span>把你的公开作品投到这个主题：</span>
        <el-select v-model="selectedDemo" placeholder="选择作品" style="width: 260px">
          <el-option v-for="item in myDemos" :key="item.demoId" :label="item.title" :value="item.demoId" />
        </el-select>
        <el-button type="primary" :disabled="!selectedDemo" :loading="submitting" @click="submit">投稿</el-button>
      </div>
      <div class="section-card">
        <EmptyState v-if="!entries.length" title="这个主题还没有投稿" description="成为第一个写下答案的人" />
        <div v-else class="entry-grid">
          <div v-for="entry in entries" :key="entry.demoId" class="entry-item">
            <router-link :to="`/demo/${entry.demoId}`" class="entry-link">
              <img v-if="entry.coverUrl" :src="fileUrl(entry.coverUrl)" alt="作品封面" />
              <div><strong>{{ entry.title }}</strong><small>{{ entry.author?.nickname }} · {{ formatDateTime(entry.enteredAt) }}</small></div>
            </router-link>
            <span v-if="entry.isFeatured" class="featured">编辑精选</span>
            <el-button v-if="auth.isAdmin && [2,3].includes(challenge.status)" size="small" text :type="entry.isFeatured ? 'info' : 'primary'" @click="toggleFeature(entry)">
              {{ entry.isFeatured ? '取消精选' : '精选' }}
            </el-button>
          </div>
        </div>
      </div>
      <div class="back-row"><el-button text @click="$router.push('/challenges')">返回活动列表</el-button></div>
    </template>
    <EmptyState v-else title="活动不存在" description="它可能已被归档或删除" />
  </div>
</template>
<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { featureChallengeEntry, getChallenge, listChallenges, submitChallenge } from '@/api/v025';
import { listMine } from '@/api/demo';
import { useAuthStore } from '@/store/auth';
import { formatDateTime } from '@/utils/format';
import { fileUrl } from '@/utils/media';
import EmptyState from '@/components/EmptyState.vue';
import ChallengeQuizSection from '@/components/ChallengeQuizSection.vue';
const route = useRoute(); const auth = useAuthStore();
const STATUS = { 0: '未开始', 1: '进行中', 2: '已结束', 3: '已归档' };
const challenge = ref(null); const entries = ref([]); const total = ref(0); const loading = ref(true);
const myDemos = ref([]); const selectedDemo = ref(null); const submitting = ref(false);
const canSubmit = computed(() => challenge.value?.status === 1 && myDemos.value.length > 0);
async function load() {
  loading.value = true;
  try {
    const data = await getChallenge(route.params.id);
    challenge.value = data.challenge; entries.value = data.list; total.value = data.total;
    const mine = await listMine({ page: 1, pageSize: 50 });
    myDemos.value = mine.list.filter((item) => item.isPublic);
  } catch { challenge.value = null; } finally { loading.value = false; }
}
async function submit() {
  submitting.value = true;
  try { await submitChallenge(challenge.value.id, selectedDemo.value); ElMessage.success('投稿成功'); await load(); } catch { /* message */ } finally { submitting.value = false; }
}
async function toggleFeature(entry) {
  await featureChallengeEntry(challenge.value.id, entry.demoId, !entry.isFeatured);
  ElMessage.success('已更新精选');
  await load();
}
onMounted(load);
</script>
<style scoped>
.challenge-meta { display: flex; gap: 22px; flex-wrap: wrap; font-size: 12px; color: #7a8192; margin-bottom: 14px; }
.submit-box { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; font-size: 13px; }
.entry-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.entry-item { display: flex; align-items: center; gap: 8px; padding: 10px; border-radius: 12px; background: #fafbff; }
.entry-link { display: flex; align-items: center; gap: 10px; flex: 1; min-width: 0; color: inherit; text-decoration: none; }
.entry-link img { width: 48px; height: 48px; border-radius: 8px; object-fit: cover; }
.entry-link div { min-width: 0; } .entry-link strong, .entry-link small { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.entry-link small { margin-top: 5px; color: #8b91a2; font-size: 10px; }
.featured { color: #9a7b2e; background: #fff6df; border-radius: 8px; padding: 2px 6px; font-size: 10px; white-space: nowrap; }
.back-row { margin-top: 12px; }
@media (max-width: 767px) { .entry-grid { grid-template-columns: 1fr; } }
</style>
