<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>敏感词拦截记录</h2>
        <p>基础词库前置拦截，命中记录保留供人工复核。</p>
      </div>
    </div>
    <AdminNav />
    <el-tabs v-model="tab">
      <el-tab-pane label="词库管理" name="words">
        <div class="section-card">
          <div class="toolbar word-toolbar">
            <el-input v-model="newWord" maxlength="50" placeholder="新增敏感词" style="width: 180px" @keyup.enter="addWord" />
            <el-select v-model="newCategory" style="width: 110px">
              <el-option v-for="item in CATEGORIES" :key="item.value" :label="item.label" :value="item.value" />
            </el-select>
            <el-button type="primary" @click="addWord">添加</el-button>
            <el-button @click="importVisible = true">批量导入</el-button>
            <el-input v-model="wordKeyword" placeholder="搜索词" clearable style="width: 160px" @keyup.enter="loadWords" @clear="loadWords" />
          </div>
          <el-table :data="words" v-loading="wordLoading" empty-text="词库为空">
            <el-table-column prop="word" label="敏感词" min-width="180" />
            <el-table-column label="分类" width="110">
              <template #default="{ row }">{{ CATEGORIES.find((item) => item.value === row.category)?.label || '广告' }}</template>
            </el-table-column>
            <el-table-column label="添加时间" width="170">
              <template #default="{ row }">{{ formatDateTime(row.created_at) }}</template>
            </el-table-column>
            <el-table-column label="操作" width="90">
              <template #default="{ row }">
                <el-button link type="danger" size="small" @click="removeWord(row)">删除</el-button>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </el-tab-pane>

      <el-tab-pane label="拦截记录" name="logs">
    <div class="section-card">
      <div class="toolbar">
        <span class="muted">共 {{ total }} 条拦截</span>
      </div>
      <el-table :data="list" v-loading="loading" empty-text="暂无拦截记录">
        <el-table-column prop="log_id" label="ID" width="70" />
        <el-table-column label="用户" width="150">
          <template #default="{ row }">{{ row.nickname || `用户 #${row.user_id}` }}</template>
        </el-table-column>
        <el-table-column prop="scene" label="场景" width="100" />
        <el-table-column prop="matched_word" label="命中词" width="120" />
        <el-table-column prop="content" label="内容" min-width="260" show-overflow-tooltip />
        <el-table-column prop="ip" label="IP" width="140" />
        <el-table-column label="时间" width="155">
          <template #default="{ row }">{{ formatDateTime(row.created_at) }}</template>
        </el-table-column>
      </el-table>
      <div class="pagination-bar">
        <el-pagination layout="prev, pager, next" :total="total" :page-size="pageSize" :current-page="page" background @current-change="onPage" />
      </div>
    </div>
      </el-tab-pane>
    </el-tabs>

    <el-dialog v-model="importVisible" title="批量导入敏感词" width="480px">
      <p class="muted">每行一个，或用逗号分隔；最多 500 个。</p>
      <el-input v-model="importText" type="textarea" :rows="8" placeholder="加微信&#10;代刷&#10;博彩" />
      <el-select v-model="importCategory" style="width: 120px; margin-top: 10px">
        <el-option v-for="item in CATEGORIES" :key="item.value" :label="item.label" :value="item.value" />
      </el-select>
      <template #footer>
        <el-button @click="importVisible = false">取消</el-button>
        <el-button type="primary" :loading="importing" @click="doImport">导入</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import AdminNav from '@/components/AdminNav.vue';
import { createSensitiveWord, deleteSensitiveWord, importSensitiveWords, listSensitiveLogs, listSensitiveWords } from '@/api/admin';
import { formatDateTime } from '@/utils/format';

const list = ref([]);
const total = ref(0);
const loading = ref(true);
const page = ref(1);
const pageSize = 20;
const tab = ref('words');
const words = ref([]);
const wordLoading = ref(false);
const wordKeyword = ref('');
const newWord = ref('');
const newCategory = ref(2);
const importVisible = ref(false);
const importText = ref('');
const importCategory = ref(2);
const importing = ref(false);
const CATEGORIES = [
  { value: 1, label: '低俗' },
  { value: 2, label: '广告' },
  { value: 3, label: '违法' },
];

async function load() {
  loading.value = true;
  try {
    const data = await listSensitiveLogs({ page: page.value, pageSize });
    list.value = data.list;
    total.value = data.total;
  } finally {
    loading.value = false;
  }
}
function onPage(value) { page.value = value; load(); }

async function loadWords() {
  wordLoading.value = true;
  try {
    const data = await listSensitiveWords({ keyword: wordKeyword.value.trim() || undefined });
    words.value = data.list;
  } finally {
    wordLoading.value = false;
  }
}

async function addWord() {
  if (!newWord.value.trim()) return;
  await createSensitiveWord(newWord.value.trim(), newCategory.value);
  ElMessage.success('敏感词已添加');
  newWord.value = '';
  await loadWords();
}

async function removeWord(row) {
  try {
    await ElMessageBox.confirm(`删除「${row.word}」后，新内容将不再因它被拦截。`, '删除敏感词', { type: 'warning' });
  } catch {
    return;
  }
  await deleteSensitiveWord(row.word_id);
  ElMessage.success('敏感词已删除');
  await loadWords();
}

async function doImport() {
  if (!importText.value.trim()) return;
  importing.value = true;
  try {
    const data = await importSensitiveWords(importText.value, importCategory.value);
    ElMessage.success(`已导入 ${data.count} 个敏感词`);
    importVisible.value = false;
    importText.value = '';
    await loadWords();
  } finally {
    importing.value = false;
  }
}

onMounted(() => {
  load();
  loadWords();
});
</script>

<style scoped>
.word-toolbar {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  align-items: center;
}
</style>
