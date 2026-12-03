<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>{{ communityId ? '社群共创接力' : 'Demo 共创接力' }}</h2>
        <p>围绕一个主题，一人一棒接力创作。没有评选、没有排名，只把创作过程串起来。</p>
      </div>
      <el-button v-if="canCreate" type="primary" round @click="openCreate">发起接力</el-button>
    </div>

    <div v-if="loading" class="section-card"><el-skeleton :rows="4" animated /></div>
    <template v-else>
      <div v-if="!list.length" class="section-card empty-card">
        <p>{{ communityId ? '这个社群还没有接力，群主可以发起一场。' : '还没有正在进行的接力，管理员可以发起全站主题。' }}</p>
        <el-button v-if="canCreate" size="small" round @click="openCreate">发起第一场</el-button>
      </div>
      <div v-else class="relay-grid">
        <article v-for="item in list" :key="item.id" class="section-card relay-card" @click="$router.push(`/relays/${item.id}`)">
          <div class="relay-top">
            <span class="relay-status" :class="`s${item.status}`">{{ STATUS[item.status] }}</span>
            <span class="muted">{{ item.participantCount }} 人报名 · {{ item.segmentCount }} 棒</span>
          </div>
          <h3>{{ item.title }}</h3>
          <p>{{ item.intro }}</p>
          <el-progress :percentage="item.progress" :show-text="false" :stroke-width="6" />
          <div class="relay-foot">
            <span>{{ item.barsCurrent }} / {{ item.barsTotal }} 棒</span>
            <span>{{ item.communityName ? `#${item.communityName}` : '全站主题' }}</span>
            <span>{{ formatDateTime(item.createdAt) }}</span>
          </div>
        </article>
      </div>
    </template>

    <el-dialog v-model="createVisible" title="发起共创接力" width="600px">
      <el-form label-position="top">
        <el-form-item label="接力主题"><el-input v-model="form.title" maxlength="100" show-word-limit placeholder="例如：给夏天留一段间奏" /></el-form-item>
        <el-form-item label="活动说明"><el-input v-model="form.intro" type="textarea" :rows="3" maxlength="1000" show-word-limit /></el-form-item>
        <el-form-item label="接力规则（可选）"><el-input v-model="form.rules" type="textarea" :rows="2" maxlength="1000" show-word-limit placeholder="例如：每段 8 小节，风格不限" /></el-form-item>
        <el-form-item label="总棒数"><el-input-number v-model="form.barsTotal" :min="2" :max="20" /></el-form-item>
        <el-form-item label="起止时间">
          <el-date-picker v-model="range" type="datetimerange" range-separator="至" start-placeholder="开始" end-placeholder="结束" />
        </el-form-item>
      </el-form>
      <div class="copyright-note">片段版权归各自创作者所有，接力只做展示聚合；请确认你有权上传。</div>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="create">发起</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { listRelays, createGlobalRelay, createCommunityRelay } from '@/api/v027';
import { getCommunity } from '@/api/community';
import { useAuthStore } from '@/store/auth';
import { formatDateTime } from '@/utils/format';

const route = useRoute();
const auth = useAuthStore();
const communityId = computed(() => (route.query.communityId ? Number(route.query.communityId) : null));
const list = ref([]);
const loading = ref(true);
const createVisible = ref(false);
const saving = ref(false);
const range = ref([]);
const communityRole = ref(0);
const form = reactive({ title: '', intro: '', rules: '', barsTotal: 8 });
const STATUS = { 0: '招募中', 1: '进行中', 2: '已完结', 3: '已归档' };
const canCreate = computed(() => {
  if (!communityId.value) return auth.isAdmin;
  return auth.isAdmin || (communityRole.value > 0 && communityRole.value <= 2);
});

async function load() {
  loading.value = true;
  try {
    if (communityId.value) {
      const community = await getCommunity(communityId.value);
      communityRole.value = Number(community.role || 0);
    }
    const data = await listRelays(communityId.value ? { communityId: communityId.value } : {});
    list.value = data.list || [];
  } catch {
    list.value = [];
  } finally {
    loading.value = false;
  }
}

function openCreate() {
  form.title = '';
  form.intro = '';
  form.rules = '';
  form.barsTotal = 8;
  range.value = [new Date(), new Date(Date.now() + 7 * 86400000)];
  createVisible.value = true;
}

async function create() {
  if (!form.title.trim() || !form.intro.trim() || !range.value?.length) {
    ElMessage.warning('把主题、说明和时间都填上');
    return;
  }
  saving.value = true;
  try {
    const payload = {
      ...form,
      startAt: range.value[0].toISOString(),
      endAt: range.value[1].toISOString(),
    };
    if (communityId.value) await createCommunityRelay(communityId.value, payload);
    else await createGlobalRelay(payload);
    ElMessage.success('接力已发起');
    createVisible.value = false;
    await load();
  } catch {
    /* 已提示 */
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.relay-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; }
.relay-card { cursor: pointer; transition: transform 0.16s ease, border-color 0.16s ease; }
.relay-card:hover { transform: translateY(-2px); border-color: rgba(108, 92, 231, 0.45); }
.relay-top, .relay-foot { display: flex; justify-content: space-between; gap: 10px; align-items: center; color: var(--yy-ink-3); font-size: 11px; }
.relay-card h3 { margin: 12px 0 8px; }
.relay-card p { margin: 0 0 18px; color: var(--yy-ink-3); font-size: 13px; line-height: 1.7; min-height: 44px; }
.relay-card .el-progress { margin-bottom: 12px; }
.relay-status { padding: 3px 9px; border-radius: 999px; background: rgba(108, 92, 231, 0.12); color: #6c5ce7; }
.relay-status.s0 { color: #9a7b2e; background: #fff6df; }
.relay-status.s2 { color: #188a6a; background: rgba(79, 179, 107, 0.13); }
.relay-status.s3 { color: #8b91a2; background: #f1f3f8; }
.empty-card { text-align: center; padding: 36px 18px; color: var(--yy-ink-3); }
.copyright-note { margin-top: 8px; padding: 10px 12px; border-radius: 10px; background: #fff8e9; color: #8a6a2d; font-size: 11px; line-height: 1.6; }
@media (max-width: 767px) { .relay-grid { grid-template-columns: 1fr; } }
</style>
