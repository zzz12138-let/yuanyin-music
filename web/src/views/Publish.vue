<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>发布作品</h2>
        <p>先发后审，发布后即时公开。「保存草稿」会以私密片段草稿的形式保存。</p>
      </div>
      <el-button text @click="$router.push('/my/demos')">我的作品</el-button>
    </div>

    <div class="section-card">
      <div v-if="challenges.length" class="challenge-select">
        <span>投稿到进行中的活动（选填）</span>
        <el-select v-model="challengeId" clearable placeholder="不投稿" style="width: 260px">
          <el-option v-for="item in challenges" :key="item.id" :label="item.title" :value="item.id" />
        </el-select>
      </div>
      <DemoForm ref="formRef" mode="create" />

      <div v-if="uploading" class="upload-progress">
        <div class="progress-label">
          <span>正在上传 {{ uploadPercent }}%</span>
          <span class="muted">请勿关闭页面</span>
        </div>
        <el-progress :percentage="uploadPercent" :show-text="false" :stroke-width="6" />
      </div>

      <div class="publish-bar">
        <span class="bar-tip">
          <el-icon><InfoFilled /></el-icon>
          发布后会即时和同好见面，违规内容由人工巡查与举报兜底
        </span>
        <div class="bar-actions">
          <el-button :loading="submitting && mode === 'draft'" :disabled="uploading" @click="submit('draft')">
            保存草稿
          </el-button>
          <el-button
            type="primary"
            :loading="submitting && mode === 'publish'"
            :disabled="uploading"
            @click="submit('publish')"
          >
            立即发布
          </el-button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { nextTick, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import DemoForm from '@/components/DemoForm.vue';
import { publishDemo } from '@/api/demo';
import { listChallenges } from '@/api/v025';

const router = useRouter();
const formRef = ref(null);
const submitting = ref(false);
const uploading = ref(false);
const uploadPercent = ref(0);
const mode = ref('publish');
const challenges = ref([]);
const challengeId = ref(null);

async function loadChallenges() {
  try { const data = await listChallenges(); challenges.value = data.list.filter((item) => item.status === 1); } catch { challenges.value = []; }
}
onMounted(async () => {
  await loadChallenges();
  const draft = localStorage.getItem('yy_ai_draft');
  if (draft) {
    localStorage.removeItem('yy_ai_draft');
    await nextTick();
    formRef.value?.setDescription(draft);
    ElMessage.success('已把助手结果带入作品简介，可继续修改');
  }
});

async function submit(type) {
  if (!formRef.value) return;
  const valid = await formRef.value.validate();
  if (!valid) return;

  mode.value = type;
  const { payload, audio, cover } = formRef.value.getPayload();
  if (challengeId.value && type === 'publish') payload.challengeId = challengeId.value;
  if (type === 'draft') {
    payload.isPublic = 0;
    payload.category = 2;
  }

  submitting.value = true;
  uploading.value = true;
  uploadPercent.value = 0;
  try {
    const demo = await publishDemo(payload, { audio, cover }, (event) => {
      if (event.total) uploadPercent.value = Math.round((event.loaded / event.total) * 100);
    });
    ElMessage.success(type === 'draft' ? '已保存为私密草稿，随时回来继续完善' : '发布成功，你的 Demo 已经和同好们见面啦');
    router.replace(`/demo/${demo.demoId}`);
  } catch {
    /* 错误已统一提示 */
  } finally {
    submitting.value = false;
    uploading.value = false;
  }
}
</script>

<style scoped>
.challenge-select { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; padding: 12px 14px; border-radius: 12px; background: #f7f8fd; font-size: 12px; color: #6f7688; }

.upload-progress {
  margin-top: 20px;
}

.progress-label {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  margin-bottom: 8px;
  color: var(--yy-ink-2);
}

.publish-bar {
  position: sticky;
  bottom: calc(var(--player-height, 80px) + 14px);
  z-index: 12;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
  margin: 24px -22px -22px;
  padding: 14px 22px;
  border-top: 1px solid var(--yy-card-line);
  border-radius: 0 0 16px 16px;
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(10px);
}

.bar-tip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11.5px;
  color: var(--yy-ink-3);
}

.bar-actions {
  display: flex;
  gap: 10px;
}

@media (max-width: 767px) {
  .publish-bar {
    margin: 20px -16px -16px;
    padding: 12px 16px;
    bottom: calc(var(--player-height, 112px) + 10px);
  }
  .bar-tip {
    display: none;
  }
  .bar-actions {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
