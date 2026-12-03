<template>
  <AuthShell title="加入源起音乐" subtitle="注册后即可发布 Demo、创建歌单">
    <el-form ref="formRef" :model="form" :rules="rules" label-position="top" size="large" @submit.prevent="submit">
      <el-form-item label="手机号" prop="phone">
        <el-input v-model="form.phone" placeholder="请输入手机号" maxlength="11" />
      </el-form-item>

      <el-form-item label="验证码" prop="code">
        <div class="code-row">
          <el-input v-model="form.code" placeholder="6 位验证码" maxlength="6" />
          <el-button :disabled="countdown > 0 || sending" :loading="sending" @click="handleSend">
            {{ countdown > 0 ? `${countdown}s` : '获取验证码' }}
          </el-button>
        </div>
      </el-form-item>

      <el-form-item label="用户名" prop="username">
        <el-input v-model="form.username" placeholder="4-16 位字母、数字或下划线" maxlength="16" @blur="checkName">
          <template #suffix>
            <el-icon v-if="nameState === 'ok'" color="#6fb98a"><CircleCheck /></el-icon>
            <el-icon v-else-if="nameState === 'taken'" color="#d9695c"><CircleClose /></el-icon>
          </template>
        </el-input>
        <div v-if="nameHint" class="field-hint" :class="nameState">{{ nameHint }}</div>
      </el-form-item>

      <el-form-item label="密码" prop="password">
        <el-input v-model="form.password" type="password" show-password placeholder="8-20 位，需含字母和数字" maxlength="20" />
      </el-form-item>

      <el-form-item label="确认密码" prop="confirmPassword">
        <el-input v-model="form.confirmPassword" type="password" show-password placeholder="再次输入密码" maxlength="20" />
      </el-form-item>

      <el-form-item label="昵称" prop="nickname">
        <el-input v-model="form.nickname" placeholder="展示给其他创作者的名字" maxlength="20" />
      </el-form-item>

      <el-button type="primary" class="w-full submit-btn" :loading="loading" native-type="submit">注册并登录</el-button>
    </el-form>

    <div class="auth-links">
      <router-link to="/login">已有账号，返回登录</router-link>
      <span class="muted">注册即表示同意社区基础规范</span>
    </div>
  </AuthShell>
</template>

<script setup>
import { onBeforeUnmount, reactive, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import AuthShell from '@/components/AuthShell.vue';
import { useAuthStore } from '@/store/auth';
import { checkUsername, sendSms } from '@/api/auth';

const router = useRouter();
const auth = useAuthStore();

const formRef = ref(null);
const loading = ref(false);
const sending = ref(false);
const countdown = ref(0);
const nameState = ref('');
const nameHint = ref('');
let timer = null;
let checkTimer = null;

const form = reactive({
  phone: '',
  code: '',
  username: '',
  password: '',
  confirmPassword: '',
  nickname: '',
});

const rules = {
  phone: [
    { required: true, message: '请输入手机号', trigger: 'blur' },
    { pattern: /^1[3-9]\d{9}$/, message: '请输入正确的手机号', trigger: 'blur' },
  ],
  code: [{ required: true, message: '请输入验证码', trigger: 'blur' }],
  username: [
    { required: true, message: '请输入用户名', trigger: 'blur' },
    { pattern: /^[A-Za-z0-9_]{4,16}$/, message: '用户名需为4-16位字母、数字或下划线', trigger: 'blur' },
  ],
  password: [
    { required: true, message: '请输入密码', trigger: 'blur' },
    { pattern: /^(?=.*[A-Za-z])(?=.*\d)[^\s]{8,20}$/, message: '密码需为8-20位，且同时包含字母和数字', trigger: 'blur' },
  ],
  confirmPassword: [
    { required: true, message: '请再次输入密码', trigger: 'blur' },
    {
      validator: (_rule, value, callback) => {
        if (value !== form.password) callback(new Error('两次输入的密码不一致'));
        else callback();
      },
      trigger: 'blur',
    },
  ],
  nickname: [
    { required: true, message: '请输入昵称', trigger: 'blur' },
    { max: 20, message: '昵称不能超过20个字符', trigger: 'blur' },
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

async function checkName() {
  const username = form.username.trim();
  if (!/^[A-Za-z0-9_]{4,16}$/.test(username)) {
    nameState.value = '';
    nameHint.value = '';
    return;
  }
  try {
    const data = await checkUsername(username);
    nameState.value = data.available ? 'ok' : 'taken';
    nameHint.value = data.available ? '用户名可用' : data.reason || '用户名已被占用';
  } catch {
    /* 忽略实时校验失败，提交时仍会校验 */
  }
}

function onUsernameInput() {
  clearTimeout(checkTimer);
  checkTimer = setTimeout(checkName, 500);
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
    await auth.register({
      phone: form.phone.trim(),
      code: form.code.trim(),
      username: form.username.trim(),
      password: form.password,
      confirmPassword: form.confirmPassword,
      nickname: form.nickname.trim(),
    });
    ElMessage.success('注册成功，欢迎加入源起音乐');
    router.replace('/');
  } catch {
    /* 已提示 */
  } finally {
    loading.value = false;
  }
}

onBeforeUnmount(() => {
  clearInterval(timer);
  clearTimeout(checkTimer);
});

// 监听用户名输入，做防抖查重
watch(
  () => form.username,
  () => onUsernameInput()
);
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
.submit-btn {
  margin-top: 6px;
}
.auth-links {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  margin-top: 18px;
  font-size: 12.5px;
  flex-wrap: wrap;
}
.auth-links a {
  color: var(--yy-text-3);
  text-decoration: none;
}
.auth-links a:hover {
  color: var(--yy-primary);
}
.field-hint {
  font-size: 11.5px;
  margin-top: 4px;
}
.field-hint.ok {
  color: #6fb98a;
}
.field-hint.taken {
  color: #d9695c;
}
</style>
