<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>我的收藏</h2>
        <p>失效的作品会灰显保留，不会自动移除。</p>
      </div>
      <div class="collect-search"><el-input v-model="keyword" clearable placeholder="按备注搜索" style="width: 220px" /></div>
    </div>

    <div class="section-card">
      <div v-if="loading" class="skeleton-list">
        <el-skeleton :rows="6" animated />
      </div>

      <EmptyState
        v-else-if="!list.length"
        icon="Star"
        title="还没有收藏的作品，去发现好听的 Demo 吧"
        description="听到喜欢的作品，点一下收藏就会出现在这里"
      >
        <el-button type="primary" round @click="$router.push('/')">去发现音乐</el-button>
      </EmptyState>

      <div v-else class="collect-list">
        <div
          v-for="item in displayList"
          :key="item.demoId"
          class="collect-item"
          :class="{ unavailable: !item.isAvailable }"
        >
          <div class="cover" role="button" tabindex="0" @click="go(item)" @keydown.enter="go(item)" @keydown.space.prevent="go(item)">
            <img :src="fileUrl(item.coverUrl)" alt="作品封面" />
            <div v-if="!item.isAvailable" class="unavailable-mask">已失效</div>
          </div>

          <div class="info" role="button" tabindex="0" @click="go(item)" @keydown.enter="go(item)" @keydown.space.prevent="go(item)">
            <div class="title">{{ item.title }}</div>
            <div class="meta">
              <span>{{ item.author?.nickname || '已注销用户' }}</span>
              <span>{{ item.categoryLabel }}</span>
              <span>{{ formatDuration(item.duration) }}</span>
            </div>
            <div class="collected-at">收藏于 {{ formatDateTime(item.collectedAt) }}</div>
          </div>

          <div class="actions">
            <el-button circle :disabled="!item.isAvailable" @click="play(item)">
              <el-icon><VideoPlay /></el-icon>
            </el-button>
            <el-button text @click="openNote(item)">{{ notesMap[item.demoId] ? "备注" : "写备注" }}</el-button>
            <el-button text type="danger" @click="remove(item)">移除</el-button>
          </div>
        </div>
      </div>

      <div v-if="total > pageSize" class="pagination-bar">
        <el-pagination
          layout="prev, pager, next"
          :total="total"
          :page-size="pageSize"
          :current-page="page"
          background
          @current-change="onPageChange"
        />
      </div>
    </div>

    <el-dialog v-model="noteVisible" title="收藏备注" width="520px">
      <p class="form-hint">{{ noteItem?.title }} · 仅本人可见</p>
      <el-input v-model="noteContent" type="textarea" :rows="5" maxlength="500" show-word-limit placeholder="为什么把它收进来？" />
      <template #footer>
        <el-button v-if="noteItem && notesMap[noteItem.demoId]" text type="danger" @click="removeNote">删除备注</el-button>
        <el-button @click="noteVisible = false">取消</el-button>
        <el-button type="primary" @click="saveNoteHandler">保存</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import EmptyState from '@/components/EmptyState.vue';
import { listCollects, toggleCollect } from '@/api/collect';
import { deleteNote, listNotes, saveNote } from '@/api/v025';
import { usePlayerStore } from '@/store/player';
import { fileUrl } from '@/utils/media';
import { formatDateTime, formatDuration } from '@/utils/format';

const router = useRouter();
const player = usePlayerStore();
const list = ref([]);
const loading = ref(true);
const total = ref(0);
const page = ref(1);
const pageSize = 10;
const keyword = ref('');
const notesMap = ref({});
const noteVisible = ref(false);
const noteItem = ref(null);
const noteContent = ref('');
const displayList = computed(() => {
  const key = keyword.value.trim();
  if (!key) return list.value;
  return list.value.filter((item) => String(notesMap.value[item.demoId] || '').includes(key));
});

async function load() {
  loading.value = true;
  try {
    const [data, notes] = await Promise.all([listCollects({ page: page.value, pageSize }), listNotes().catch(() => ({ list: [] }))]);
    list.value = data.list;
    total.value = data.total;
    notesMap.value = Object.fromEntries(notes.list.map((item) => [item.demoId, item.content]));
  } catch {
    list.value = [];
  } finally {
    loading.value = false;
  }
}

function onPageChange(value) {
  page.value = value;
  load();
}

function openNote(item) {
  noteItem.value = item;
  noteContent.value = notesMap.value[item.demoId] || '';
  noteVisible.value = true;
}
async function saveNoteHandler() {
  if (!noteContent.value.trim()) { ElMessage.warning('写一点备注再保存'); return; }
  await saveNote(noteItem.value.demoId, noteContent.value.trim());
  notesMap.value = { ...notesMap.value, [noteItem.value.demoId]: noteContent.value.trim() };
  noteVisible.value = false;
  ElMessage.success('备注已保存');
}
async function removeNote() {
  await deleteNote(noteItem.value.demoId);
  const next = { ...notesMap.value }; delete next[noteItem.value.demoId]; notesMap.value = next; noteVisible.value = false; ElMessage.success('备注已删除');
}
function go(item) {
  if (!item.isAvailable) return;
  router.push(`/demo/${item.demoId}`);
}

function play(item) {
  player.playDemo(item);
  ElMessage.success(`已加入播放队列：${item.title}`);
}

async function remove(item) {
  await toggleCollect(item.demoId);
  ElMessage.success('已取消收藏');
  if (list.value.length === 1 && page.value > 1) page.value -= 1;
  load();
}

onMounted(load);
</script>

<style scoped>
.collect-search { display: flex; justify-content: flex-end; }
.collect-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.collect-item {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 10px;
  border-radius: 12px;
  transition: background 0.15s ease;
}

.collect-item:hover {
  background: #f7f8fd;
}

.collect-item.unavailable {
  opacity: 0.55;
}

.cover {
  position: relative;
  width: 58px;
  height: 58px;
  border-radius: 10px;
  overflow: hidden;
  flex-shrink: 0;
  cursor: pointer;
  background: #221f27;
}

.cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.info {
  flex: 1;
  min-width: 0;
  cursor: pointer;
}

.title {
  font-size: 14px;
  font-weight: 600;
  margin-bottom: 4px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.meta {
  display: flex;
  gap: 12px;
  font-size: 11.5px;
  color: var(--yy-text-3);
}

.collected-at {
  margin-top: 4px;
  font-size: 10.5px;
  color: var(--yy-text-3);
}

.actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

@media (max-width: 640px) {
  .meta {
    flex-wrap: wrap;
    gap: 6px;
  }
}
</style>
