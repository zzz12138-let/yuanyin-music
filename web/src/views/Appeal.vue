<template>
  <AuthShell title="账号申诉" subtitle="如果账号被处罚，可以在这里提交人工复核">
    <el-form label-position="top" size="large" @submit.prevent="submit">
      <el-form-item label="用户名">
        <el-input v-model="form.username" maxlength="16" placeholder="注册时的用户名" />
      </el-form-item>
      <el-form-item label="密码">
        <el-input v-model="form.password" type="password" show-password maxlength="20" placeholder="用于确认账号归属" />
      </el-form-item>
      <el-form-item label="处罚 ID（选填）">
        <el-input v-model="form.penaltyId" placeholder="不知道可以留空，默认申诉最近一条处罚" />
      </el-form-item>
      <el-form-item label="申诉说明">
        <el-input v-model="form.content" type="textarea" :rows="4" maxlength="500" show-word-limit placeholder="至少 10 个字，说明你认为处罚有误的原因" />
      </el-form-item>
      <el-button type="primary" size="large" style="width: 100%" :loading="submitting" @click="submit">提交申诉</el-button>
    </el-form>
    <div class="auth-foot">
      <router-link to="/login">返回登录</router-link>
      <router-link to="/rules">查看社区规则</router-link>
    </div>
  </AuthShell>
</template>

<script setup>
import { reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import AuthShell from '@/components/AuthShell.vue';
import { publicAppeal } from '@/api/penalty';

const router = useRouter();
const submitting = ref(false);
const form = reactive({ username: '', password: '', penaltyId: '', content: '' });

async function submit() {
  if (!form.username || !form.password) {
    ElMessage.warning('请输入用户名和密码');
    return;
  }
  if (form.content.trim().length < 10) {
    ElMessage.warning('申诉说明至少写 10 个字');
    return;
  }
  submitting.value = true;
  try {
    await publicAppeal({
      username: form.username.trim(),
      password: form.password,
      penaltyId: form.penaltyId ? Number(form.penaltyId) : undefined,
      content: form.content.trim(),
    });
    ElMessage.success('申诉已提交，我们会在 3 个工作日内人工复核');
    router.push('/login');
  } finally {
    submitting.value = false;
  }
}
</script>
