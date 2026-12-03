<template>
  <AuthShell title="找回密码" subtitle="通过手机验证码重置密码">
    <el-form ref="formRef" :model="form" :rules="rules" label-position="top" size="large" @submit.prevent="submit">
      <el-form-item label="手机号" prop="phone">
        <el-input v-model="form.phone" placeholder="请输入注册手机号" maxlength="11" />
      </el-form-item>

      <el-form-item label="验证码" prop="code">
        <div class="code-row">
          <el-input v-model="form.code" placeholder="6 位验证码" maxlength="6" />
          <el-button :disabled="countdown > 0 || sending" :loading="sending" @click="handleSend">
            {{ countdown > 0 ? `${countdown}s` : '获取验证码' }}
          </el-button>
        </div>
      </el-form-item>

      <el-form-item label="新密码" prop="password">
        <el-input v-model="form.password" type="password" show-password placeholder="8-20 位，需含字母和数字" maxlength="32" />
      </el-form-item>

      <el-form-item label="确认新密码" prop="confirmPassword">
        <el-input v-model="form.confirmPassword" type="password" show-password placeholder="再次输入新密码" maxlength="32" />
      </el-form-item>

      <el-button type="primary" class="w-full" :loading="loading" native-type="submit">重置密码</el-button>
    </el-form>

    <div class="auth-links">
      <router-link to="/login">返回登录</router-link>
    </div>
  </AuthShell>
</template>

<script setup>
import { onBeforeUnmount, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import AuthShell from '@/components/AuthShell.vue';
import { resetPassword, sendSms } from '@/api/auth';

const router = useRouter();
const formRef = ref(null);
const loading = ref(false);
const sending = ref(false);
const countdown = ref(0);
let timer = null;

const form = reactive({
  phone: '',
  code: '',
  password: '',
  confirmPassword: '',
});

const rules = {
  phone: [
    { required: true, message: '请输入手机号', trigger: 'blur' },
    { pattern: /^1[3-9]\d{9}$/, message: '请输入正确的手机号', trigger: 'blur' },
  ],
  code: [{ required: true, message: '请输入验证码', trigger: 'blur' }],
  password: [
    { required: true, message: '请输入新密码', trigger: 'blur' },
    { pattern: /^(?=.*[A-Za-z])(?=.*\d)[^\s]{8,20}$/, message: '密码需为8-20位，且同时包含字母和数字', trigger: 'blur' },
  ],
  confirmPassword: [
    { required: true, message: '请再次输入新密码', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value !== form.password) callback(new Error('两次输入的密码不一致'));
        else callback();
      },
      trigger: 'blur',
    },
  ],
};

function startCountdown() {
  countdown.value = 60;
  timer = setInterval(() => {
    countdown.value -= 1;
    if (countdown.value <= 0) clearInterval(timer);
  }, 1000);
}

async function handleSend() {
  if (!/^1[3-9]\d{9}$/.test(form.phone)) {
    ElMessage.warning('请先输入正确的手机号');
    return;
  }
  sending.value = true;
  try {
    const data = await sendSms(form.phone);
    ElMessage.success(`验证码已发送（模拟）：${data.code}`);
    startCountdown();
  } catch {
    /* 已提示 */
  } finally {
    sending.value = false;
  }
}

async function submit() {
  if (!formRef.value) return;
  try {
    await formRef.value.validate();
  } catch {
    return;
  }
  loading.value = true;
  try {
    await resetPassword({
      phone: form.phone.trim(),
      code: form.code.trim(),
      password: form.password,
      confirmPassword: form.confirmPassword,
    });
    ElMessage.success('密码已重置，请使用新密码登录');
    router.replace('/login');
  } catch {
    /* 已提示 */
  } finally {
    loading.value = false;
  }
}

onBeforeUnmount(() => clearInterval(timer));
</script>

<style scoped>
.code-row {
  display: flex;
  gap: 10px;
  width: 100%;
}
.code-row .el-input {
  flex: 1;
}
.auth-links {
  margin-top: 18px;
  font-size: 12.5px;
}
.auth-links a {
  color: var(--yy-text-3);
  text-decoration: none;
}
.auth-links a:hover {
  color: var(--yy-primary);
}
</style>
