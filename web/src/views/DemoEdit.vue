<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>编辑作品</h2>
        <p>
          累计修改上限 3 次，当前剩余 <strong class="highlight">{{ editLeft }}</strong> 次。
          公开 / 私密切换不计入修改次数。
        </p>
      </div>
      <el-button text @click="$router.push('/my/demos')">返回我的作品</el-button>
    </div>

    <div v-if="loading" class="section-card">
      <el-skeleton :rows="8" animated />
    </div>

    <div v-else-if="demo" class="section-card">
      <div class="edit-banner" :class="{ warning: editLeft === 0 }">
        <el-icon><InfoFilled /></el-icon>
        <span v-if="editLeft > 0">
          已修改 {{ demo.editCount }} 次。替换音频后旧文件不可恢复，请确认后再提交。
        </span>
        <span v-else>
          修改次数已用完（上限 3 次）。如需调整公开状态，请到「我的作品」直接切换，该操作不占用修改次数。
        </span>
      </div>

      <DemoForm ref="formRef" mode="edit" :initial="demo" />

      <div v-if="uploading" class="upload-progress">
        <div class="progress-label">
          <span>正在保存 {{ uploadPercent }}%</span>
          <span class="muted">请勿关闭页面</span>
        </div>
        <el-progress :percentage="uploadPercent" :show-text="false" :stroke-width="6" />
      </div>

      <div class="edit-bar">
        <span class="bar-tip">修改会实时同步到作品详情页</span>
        <div class="bar-actions">
          <el-button @click="$router.push(`/demo/${demo.demoId}`)">取消</el-button>
          <el-button type="primary" :loading="submitting" :disabled="uploading || editLeft === 0" @click="submit">
            保存修改
          </el-button>
        </div>
      </div>
    </div>

    <EmptyState v-else title="作品不存在或无权编辑" description="它可能已被删除，或不属于当前账号">
      <el-button type="primary" round @click="$router.push('/my/demos')">返回我的作品</el-button>
    </EmptyState>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import DemoForm from '@/components/DemoForm.vue';
import EmptyState from '@/components/EmptyState.vue';
import { getDemo, updateDemo } from '@/api/demo';

const route = useRoute();
const router = useRouter();
const formRef = ref(null);
const demo = ref(null);
const loading = ref(true);
const submitting = ref(false);
const uploading = ref(false);
const uploadPercent = ref(0);
const editLeft = ref(0);

async function load() {
  loading.value = true;
  try {
    const data = await getDemo(route.params.id);
    if (!data.isOwner) {
      ElMessage.error('只能编辑自己的作品');
      router.replace(`/demo/${route.params.id}`);
      return;
    }
    demo.value = data;
    editLeft.value = data.editLeft;
  } catch {
    demo.value = null;
  } finally {
    loading.value = false;
  }
}

async function submit() {
  if (!formRef.value || !demo.value) return;
  const valid = await formRef.value.validate();
  if (!valid) return;

  if (formRef.value.hasNewAudio()) {
    try {
      await ElMessageBox.confirm(
        '替换音频会覆盖原文件，且不可恢复。本次操作将计入一次修改，确定继续吗？',
        '替换音频确认',
        { confirmButtonText: '确认替换', cancelButtonText: '再想想', type: 'warning' }
      );
    } catch {
      return;
    }
  }

  const { payload, audio, cover } = formRef.value.getPayload();
  submitting.value = true;
  uploading.value = true;
  uploadPercent.value = 0;
  try {
    const result = await updateDemo(demo.value.demoId, payload, { audio, cover }, (event) => {
      if (event.total) uploadPercent.value = Math.round((event.loaded / event.total) * 100);
    });
    ElMessage.success(result.audioReplaced ? '作品已更新，音频已替换' : '作品已更新');
    router.replace(`/demo/${demo.value.demoId}`);
  } catch {
    /* 已提示 */
  } finally {
    submitting.value = false;
    uploading.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.highlight {
  color: var(--yy-primary);
  font-size: 16px;
}

.edit-banner {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 14px;
  border-radius: 10px;
  background: #f5f3ff;
  border: 1px solid #e4e0fb;
  color: #5b4bd6;
  font-size: 12.5px;
  margin-bottom: 20px;
}

.edit-banner.warning {
  background: #fff1f3;
  border-color: #ffd7dd;
  color: #c9455a;
}

.upload-progress {
  margin-top: 18px;
}

.progress-label {
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  margin-bottom: 8px;
  color: var(--yy-ink-2);
}

.edit-bar {
  position: sticky;
  bottom: calc(var(--player-height, 80px) + 14px);
  z-index: 12;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin: 24px -22px -22px;
  padding: 14px 22px;
  border-top: 1px solid var(--yy-card-line);
  border-radius: 0 0 16px 16px;
  background: rgba(255, 255, 255, 0.94);
  backdrop-filter: blur(10px);
}

.bar-tip {
  font-size: 11.5px;
  color: var(--yy-ink-3);
}

.bar-actions {
  display: flex;
  gap: 10px;
}

@media (max-width: 767px) {
  .edit-bar {
    margin: 20px -16px -16px;
    padding: 12px 16px;
    bottom: calc(var(--player-height, 112px) + 10px);
  }
  .bar-tip {
    display: none;
  }
}
</style>
