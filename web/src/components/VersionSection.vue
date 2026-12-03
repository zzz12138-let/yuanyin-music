<template>
  <section v-if="enabled" class="version-block">
    <button class="block-head" type="button" @click="open = !open">
      <span>版本记录 <small>{{ versions.length }} 个版本</small></span>
      <el-icon><ArrowDown v-if="!open" /><ArrowUp v-else /></el-icon>
    </button>
    <div v-if="open" class="version-body">
      <div v-if="!versions.length" class="form-hint">还没有版本记录，首版就是当前音频。</div>
      <div v-for="item in versions" :key="item.versionId || item.versionNo" class="version-row">
        <div class="version-main">
          <strong>v{{ item.versionNo }} <span v-if="item.versionNo === currentVersion" class="latest">最新</span></strong>
          <p>{{ item.note || '未填写更新说明' }}</p>
          <small>{{ item.createdAt ? formatDateTime(item.createdAt) : '' }}</small>
        </div>
        <div class="version-actions">
          <el-button size="small" circle @click="play(item)"><el-icon><VideoPlay /></el-icon></el-button>
          <el-button v-if="isOwner && item.versionId" size="small" text type="danger" @click="remove(item)">删除</el-button>
        </div>
      </div>
      <div v-if="isOwner" class="version-add">
        <input ref="fileInput" type="file" accept=".mp3,.wav,.flac" class="file-input" />
        <el-input v-model="note" placeholder="更新说明（选填，100 字内）" maxlength="100" />
        <el-button type="primary" size="small" :loading="uploading" @click="upload">发布新版本</el-button>
      </div>
    </div>
  </section>
</template>
<script setup>
import { onMounted, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { createVersion, deleteVersion, listVersions } from '@/api/v025';
import { usePlayerStore } from '@/store/player';
import { formatDateTime } from '@/utils/format';
const props = defineProps({ demoId: { type: Number, required: true }, title: { type: String, default: '版本试听' }, isOwner: { type: Boolean, default: false } });
const emit = defineEmits(['changed']);
const player = usePlayerStore();
const open = ref(false); const versions = ref([]); const currentVersion = ref(1); const note = ref(''); const fileInput = ref(null); const uploading = ref(false);
const enabled = ref(true);
async function load() {
  try { const data = await listVersions(props.demoId); versions.value = data.list; currentVersion.value = data.currentVersion; }
  catch { enabled.value = false; }
}
async function upload() {
  const file = fileInput.value?.files?.[0];
  if (!file) { ElMessage.warning('先选择新版本音频'); return; }
  uploading.value = true;
  try { await createVersion(props.demoId, { audio: file, note: note.value }); ElMessage.success('新版本已发布'); note.value = ''; if (fileInput.value) fileInput.value.value = ''; await load(); emit('changed'); }
  catch { /* message */ } finally { uploading.value = false; }
}
function play(item) {
  player.playAll([{ demoId: -Number(props.demoId * 1000 + item.versionNo), title: `${props.title} · v${item.versionNo}`, audioUrl: item.audioUrl, duration: item.duration, author: { nickname: '版本试听' }, reportable: false, isAvailable: true }]);
}
async function remove(item) {
  try { await ElMessageBox.confirm('删除后无法恢复这个历史版本，确定吗？', '删除版本', { type: 'warning' }); } catch { return; }
  await deleteVersion(props.demoId, item.versionId);
  ElMessage.success('版本已删除'); await load(); emit('changed');
}
onMounted(load);
</script>
<style scoped>
.version-block { border-top: 1px solid #eef0f6; margin-top: 18px; padding-top: 14px; }
.block-head { display: flex; width: 100%; border: 0; background: none; justify-content: space-between; align-items: center; cursor: pointer; font-size: 15px; font-weight: 600; color: #24283a; padding: 0; }
.block-head small { color: #9aa0af; font-weight: 400; margin-left: 6px; font-size: 11px; }
.version-body { margin-top: 10px; } .version-row { display: flex; align-items: center; gap: 10px; padding: 10px 0; border-bottom: 1px dashed #eef0f6; }
.version-main { flex: 1; } .version-main p { margin: 4px 0; font-size: 12px; color: #6f7688; } .version-main small { color: #9aa0af; font-size: 10px; }
.latest { color: #5b4bd6; font-size: 10px; background: #efedff; padding: 2px 5px; border-radius: 5px; margin-left: 4px; }
.version-actions { display: flex; align-items: center; gap: 4px; }
.version-add { display: flex; align-items: center; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
.file-input { max-width: 210px; font-size: 11px; }
@media (max-width: 640px) { .version-add { align-items: stretch; flex-direction: column; } }
</style>
