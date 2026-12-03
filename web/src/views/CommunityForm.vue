<template>
  <div class="page-wrap narrow">
    <div class="page-heading">
      <div>
        <h1>{{ isEdit ? '编辑社群' : '创建社群' }}</h1>
        <p>社群是兴趣聚集地，不是灌水广场。写清楚它属于哪种声音。</p>
      </div>
    </div>

    <div class="section-card">
      <el-form label-position="top">
        <el-form-item label="社群名称">
          <el-input v-model="form.name" maxlength="40" show-word-limit placeholder="例如：卧室民谣交换所" />
        </el-form-item>
        <el-form-item label="社群号">
          <el-input v-model="form.communityNo" :disabled="isEdit" maxlength="12" placeholder="4-12 位字母或数字，留空自动生成" />
        </el-form-item>
        <el-form-item label="简介">
          <el-input v-model="form.description" type="textarea" :rows="3" maxlength="300" show-word-limit />
        </el-form-item>
        <el-form-item label="公告">
          <el-input v-model="form.announcement" type="textarea" :rows="3" maxlength="200" show-word-limit />
        </el-form-item>
        <el-form-item label="加入方式">
          <el-radio-group v-model="form.joinMode">
            <el-radio :value="1">自由加入</el-radio>
            <el-radio :value="2">密码加入</el-radio>
            <el-radio :value="3">申请审核</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-if="form.joinMode === 2" label="入群密码">
          <el-input v-model="form.joinPassword" type="password" show-password placeholder="至少 4 位" />
        </el-form-item>
        <el-form-item label="公开状态">
          <el-switch v-model="form.isPublic" active-text="广场可见" inactive-text="私密" />
        </el-form-item>
        <el-button type="primary" :loading="saving" @click="submit">{{ isEdit ? '保存设置' : '创建社群' }}</el-button>
      </el-form>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { createCommunity, getCommunity, updateCommunity } from '@/api/community';

const route = useRoute();
const router = useRouter();
const isEdit = computed(() => Boolean(route.params.id));
const saving = ref(false);
const form = reactive({
  name: '',
  communityNo: '',
  description: '',
  announcement: '',
  joinMode: 1,
  joinPassword: '',
  isPublic: true,
});

async function load() {
  if (!isEdit.value) return;
  const data = await getCommunity(route.params.id);
  Object.assign(form, {
    name: data.name,
    communityNo: data.communityNo,
    description: data.description || '',
    announcement: data.announcement || '',
    joinMode: data.joinMode,
    joinPassword: '',
    isPublic: data.isPublic,
  });
}

async function submit() {
  if (!form.name.trim()) {
    ElMessage.warning('先给社群起个名字');
    return;
  }
  saving.value = true;
  try {
    if (isEdit.value) {
      await updateCommunity(route.params.id, { ...form, communityNo: undefined });
      ElMessage.success('社群设置已更新');
      router.push(`/community/${route.params.id}`);
    } else {
      const data = await createCommunity(form);
      ElMessage.success('社群已创建');
      router.push(`/community/${data.communityId}`);
    }
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>
