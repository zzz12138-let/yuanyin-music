<template>
  <section v-if="visible" class="journal-block">
    <div class="journal-head"><h3>创作手记</h3><el-button v-if="isOwner" size="small" text type="primary" @click="openEditor">{{ journal ? '编辑手记' : '写一篇手记' }}</el-button></div>
    <template v-if="journal">
      <p class="journal-content" :class="{ collapsed: !expanded && journal.content.length > 300 }">{{ journal.content }}</p>
      <button v-if="journal.content.length > 300" class="expand" type="button" @click="expanded = !expanded">{{ expanded ? '收起' : '展开阅读' }}</button>
      <div v-if="journal.images?.length" class="journal-images"><el-image v-for="src in journal.images" :key="src" :src="src" fit="cover" :preview-src-list="journal.images" alt="创作手记配图" /></div>
    </template>
    <p v-else class="form-hint">作者还没有留下创作手记。</p>
    <el-dialog v-model="editorVisible" title="创作手记" width="560px">
      <el-input v-model="draft" type="textarea" :rows="10" maxlength="3000" show-word-limit placeholder="写下这首歌的来路、乐器、卡住的地方……" />
      <div class="image-editor">
        <input type="file" accept="image/jpeg,image/png" multiple @change="pickImages" />
        <span class="form-hint">最多 3 张配图</span>
        <div v-if="draftImages.length" class="draft-images"><span v-for="item in draftImages" :key="item">{{ item.split('/').pop() }}</span></div>
      </div>
      <template #footer>
        <el-button v-if="journal" text type="danger" @click="remove">删除手记</el-button>
        <el-button @click="editorVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="save">保存</el-button>
      </template>
    </el-dialog>
  </section>
</template>
<script setup>
import { onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { deleteJournal, getJournal, saveJournal } from '@/api/v025';
import { uploadPostImages } from '@/api/socialSettings';
const props = defineProps({ demoId: { type: Number, required: true }, isOwner: { type: Boolean, default: false } });
const journal = ref(null); const visible = ref(true); const expanded = ref(false); const editorVisible = ref(false); const draft = ref(''); const draftImages = ref([]); const saving = ref(false); const emit = defineEmits(['edit']);
function openEditor() { draft.value = journal.value?.content || ''; draftImages.value = []; editorVisible.value = true; }
async function pickImages(event) { const files = [...(event.target.files || [])].slice(0, 3); if (!files.length) return; const data = await uploadPostImages(files); draftImages.value = data.urls.slice(0, 3); }
async function save() { if (!draft.value.trim()) { ElMessage.warning('先写一点内容'); return; } saving.value = true; try { journal.value = await saveJournal(props.demoId, draft.value, draftImages.value); editorVisible.value = false; ElMessage.success('创作手记已保存'); } catch { /* message */ } finally { saving.value = false; } }
async function remove() { await deleteJournal(props.demoId); journal.value = null; editorVisible.value = false; ElMessage.success('创作手记已删除'); }
async function load() { try { journal.value = await getJournal(props.demoId); } catch { visible.value = false; } }
onMounted(load);
</script>
<style scoped>
.journal-block { border-top: 1px solid #eef0f6; margin-top: 18px; padding-top: 14px; }
.journal-head { display: flex; align-items: center; justify-content: space-between; } .journal-head h3 { margin: 0; }
.journal-content { white-space: pre-wrap; line-height: 1.8; color: #4f5668; font-size: 13px; margin: 12px 0 0; }
.journal-content.collapsed { max-height: 150px; overflow: hidden; }
.expand { border: 0; background: none; color: #5b4bd6; font-size: 12px; cursor: pointer; padding: 6px 0; }
.journal-images { display: flex; gap: 8px; margin-top: 12px; } .journal-images .el-image { width: 110px; height: 80px; border-radius: 8px; }
.image-editor { display: flex; align-items: center; gap: 10px; margin-top: 12px; flex-wrap: wrap; }
.draft-images { display: flex; gap: 6px; color: #8b91a2; font-size: 10px; }
</style>
