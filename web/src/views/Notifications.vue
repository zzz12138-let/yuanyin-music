<template>
  <div class="page-wrap narrow">
    <div class="page-heading">
      <div>
        <h1>消息中心</h1>
        <p>互动、关注、私信与系统通知都在这里。</p>
      </div>
      <el-button link @click="readAll">{{ group === 'interaction' && interactionType !== 'all' ? '本分类全部已读' : '全部已读' }}</el-button>
    </div>

    <el-tabs v-model="group" @tab-change="reload">
      <el-tab-pane label="私信" name="message" />
      <el-tab-pane label="互动" name="interaction" />
      <el-tab-pane label="关注" name="follow" />
      <el-tab-pane label="系统" name="system" />
    </el-tabs>

    <div v-if="group === 'interaction'" class="interaction-filter">
      <button v-for="item in INTERACTION_TYPES" :key="item.value" type="button" :class="{ active: interactionType === item.value }" @click="switchInteraction(item.value)">
        {{ item.label }}
      </button>
    </div>

    <div v-if="loading" class="section-card"><el-skeleton :rows="4" animated /></div>
    <div v-else-if="!list.length" class="section-card empty-card">暂时没有新消息</div>
    <div v-else class="notice-list">
      <article
        v-for="item in list"
        :key="item.notification_id"
        class="notice-item"
        :class="{ unread: !item.is_read }"
        @click="open(item)"
      >
        <div class="dot" />
        <div class="notice-body">
          <div class="notice-title" :class="{ important: isImportant(item) }">{{ item.title }}</div>
          <p>{{ item.content || '' }}</p>
          <span>{{ formatDateTime(item.created_at) }}</span>
        </div>
      </article>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { getNotifications, markAllNotificationsRead, markNotificationRead } from '@/api/notification';
import { formatDateTime } from '@/utils/format';

const router = useRouter();
const group = ref('interaction');
const interactionType = ref('all');
const INTERACTION_TYPES = [
  { value: 'all', label: '全部互动' },
  { value: 'comment', label: '评论我的' },
  { value: 'like', label: '点赞我的' },
  { value: 'mention', label: '@我的' },
  { value: 'quiz', label: '答题互动' },
  { value: 'relay', label: '接力提醒' },
];
const list = ref([]);
const loading = ref(true);

async function load() {
  loading.value = true;
  try {
    const params = { page: 1, pageSize: 50, group: group.value };
    if (group.value === 'interaction' && interactionType.value !== 'all') params.type = interactionType.value;
    const data = await getNotifications(params);
    list.value = data.list;
  } finally {
    loading.value = false;
  }
}

function reload() {
  load();
}

function switchInteraction(value) {
  interactionType.value = value;
  reload();
}

function isImportant(item) {
  return item.type === 'system' && /处罚|封禁|申诉|异地登录|永久/.test(`${item.title || ''}${item.content || ''}`);
}

async function open(item) {
  if (!item.is_read) {
    await markNotificationRead(item.notification_id).catch(() => {});
    item.is_read = 1;
    window.dispatchEvent(new Event('yy:notifications-changed'));
  }
  if (item.link) router.push(item.link);
  else load();
}

async function readAll() {
  const params = { group: group.value };
  if (group.value === 'interaction' && interactionType.value !== 'all') params.type = interactionType.value;
  await markAllNotificationsRead(params);
  list.value.forEach((item) => { item.is_read = 1; });
  window.dispatchEvent(new Event('yy:notifications-changed'));
  ElMessage.success('已全部标记为已读');
}

onMounted(load);
</script>

<style scoped>
.interaction-filter {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin: -4px 0 14px;
}

.interaction-filter button {
  border: 1px solid var(--yy-line);
  background: transparent;
  color: var(--yy-text-2);
  border-radius: 999px;
  padding: 5px 13px;
  font-size: 12px;
  cursor: pointer;
}

.interaction-filter button.active {
  border-color: var(--yy-accent);
  color: var(--yy-accent);
  background: rgba(167, 139, 250, 0.1);
}

.notice-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.notice-item {
  display: flex;
  gap: 12px;
  padding: 16px 18px;
  border-radius: 14px;
  background: var(--yy-bg-soft);
  border: 1px solid var(--yy-line);
  cursor: pointer;
}

.notice-item.unread {
  border-color: rgba(167, 139, 250, 0.45);
}

.dot {
  width: 8px;
  height: 8px;
  margin-top: 7px;
  border-radius: 50%;
  background: transparent;
}

.unread .dot {
  background: var(--el-color-primary);
}

.notice-body {
  flex: 1;
}

.notice-title {
  font-weight: 500;
}

.notice-title.important {
  font-weight: 700;
}

.notice-body p {
  margin: 4px 0;
  color: var(--yy-text-2);
  font-size: 13px;
}

.notice-body span {
  color: var(--yy-text-3);
  font-size: 12px;
}
</style>
