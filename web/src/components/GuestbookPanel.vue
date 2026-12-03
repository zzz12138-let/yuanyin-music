<template>
  <div class="guestbook">
    <div class="guestbook-head">
      <div><h2>留言板</h2><p>想对 TA 说点什么，不用挂在某一首作品下面。</p></div>
      <el-button v-if="isSelf" size="small" @click="toggleBoard">{{ enabled ? '关闭留言板' : '开启留言板' }}</el-button>
    </div>

    <div v-if="enabled && !isSelf" class="guestbook-editor">
      <el-input v-model="content" type="textarea" :rows="3" maxlength="200" show-word-limit :placeholder="`给 ${nickname} 留一句话…`" />
      <div class="editor-actions"><span class="form-hint">纯文字，最多 200 字</span><el-button type="primary" :loading="posting" :disabled="!content.trim()" @click="submit">发送留言</el-button></div>
    </div>
    <div v-else-if="!enabled" class="section-card empty-card">该创作者暂不接收留言</div>

    <div v-if="loading" class="section-card"><el-skeleton :rows="4" animated /></div>
    <div v-else-if="!list.length" class="section-card empty-card">还没有人留言，说点什么吧</div>
    <div v-else class="guestbook-list">
      <div v-for="item in list" :key="item.id" class="guestbook-item" :class="{ pinned: item.isPinned }">
        <el-avatar :size="32" :src="fileUrl(item.author.avatar)" alt="留言者头像" />
        <div class="guestbook-main">
          <div class="guestbook-name"><strong>{{ item.author.nickname }}</strong><span v-if="item.isPinned">置顶</span><small>{{ formatDateTime(item.createdAt) }}</small></div>
          <p>{{ item.content }}</p>
        </div>
        <div class="guestbook-actions">
          <el-button v-if="isSelf" size="small" text @click="pin(item)">{{ item.isPinned ? '取消置顶' : '置顶' }}</el-button>
          <el-button v-if="isSelf || item.author.userId === auth.user?.userId" size="small" text type="danger" @click="remove(item)">删除</el-button>
        </div>
      </div>
    </div>
    <div v-if="total > pageSize" class="pagination-bar">
      <el-pagination layout="prev, pager, next" :total="total" :page-size="pageSize" :current-page="page" background @current-change="onPage" />
    </div>
  </div>
</template>
<script setup>
import { computed, onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { createGuestbook, deleteGuestbook, listGuestbook, pinGuestbook, switchGuestbook } from '@/api/v025';
import { useAuthStore } from '@/store/auth';
import { fileUrl } from '@/utils/media';
import { formatDateTime } from '@/utils/format';
const props = defineProps({ userId: { type: Number, required: true }, nickname: { type: String, default: '创作者' }, initialEnabled: { type: Boolean, default: true } });
const auth = useAuthStore();
const enabled = ref(props.initialEnabled); const content = ref(''); const posting = ref(false); const loading = ref(true);
const list = ref([]); const total = ref(0); const page = ref(1); const pageSize = 20;
const isSelf = computed(() => auth.user?.userId === props.userId);
async function load() { loading.value = true; try { const data = await listGuestbook(props.userId, { page: page.value }); list.value = data.list; total.value = data.total; enabled.value = data.enabled; } catch { list.value = []; } finally { loading.value = false; } }
function onPage(value) { page.value = value; load(); }
async function submit() { posting.value = true; try { await createGuestbook(props.userId, content.value.trim()); content.value = ''; page.value = 1; await load(); ElMessage.success('留言已发布'); } catch { /* message */ } finally { posting.value = false; } }
async function toggleBoard() { await switchGuestbook(props.userId, !enabled.value); enabled.value = !enabled.value; ElMessage.success(enabled.value ? '留言板已开启' : '留言板已关闭'); }
async function pin(item) { await pinGuestbook(props.userId, item.id, !item.isPinned); await load(); }
async function remove(item) { await deleteGuestbook(item.id); await load(); }
onMounted(load);
</script>
<style scoped>
.guestbook-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; }
.guestbook-head h2 { margin: 0; font-size: 17px; } .guestbook-head p { margin: 5px 0 0; color: #8b91a2; font-size: 12px; }
.guestbook-editor { margin-bottom: 16px; } .editor-actions { display: flex; justify-content: space-between; align-items: center; margin-top: 8px; }
.guestbook-list { display: flex; flex-direction: column; gap: 8px; }
.guestbook-item { display: flex; gap: 10px; padding: 12px; border-radius: 12px; background: #fafbff; }
.guestbook-item.pinned { background: #fffaf0; }
.guestbook-main { flex: 1; min-width: 0; } .guestbook-name { display: flex; align-items: center; gap: 8px; font-size: 12px; } .guestbook-name span { color: #a37c2a; background: #fff1d4; padding: 1px 5px; border-radius: 5px; font-size: 10px; } .guestbook-name small { color: #9aa0af; font-size: 10px; }
.guestbook-main p { margin: 6px 0 0; color: #4f5668; font-size: 13px; white-space: pre-wrap; word-break: break-word; }
.guestbook-actions { display: flex; align-items: center; gap: 2px; }
.empty-card { padding: 24px; text-align: center; color: #8b91a2; font-size: 12px; }
@media (max-width: 640px) { .guestbook-item { flex-wrap: wrap; } .guestbook-actions { margin-left: 42px; } }
</style>
