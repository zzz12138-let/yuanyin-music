<template>
  <AuthShell title="欢迎回来" subtitle="登录后即可试听、探索并参与创作社区">
    <el-tabs v-model="tab" class="login-tabs">
      <el-tab-pane label="验证码登录" name="sms" />
      <el-tab-pane label="密码登录" name="password" />
    </el-tabs>

    <el-form ref="formRef" :model="form" :rules="rules" label-position="top" size="large" @submit.prevent="submit">
      <template v-if="tab === 'sms'">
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
      </template>

      <template v-else>
        <el-form-item label="登录方式">
          <el-radio-group v-model="form.accountType">
            <el-radio-button value="phone">手机号</el-radio-button>
            <el-radio-button value="username">用户名</el-radio-button>
          </el-radio-group>
        </el-form-item>
        <el-form-item :label="form.accountType === 'phone' ? '手机号' : '用户名'" prop="account">
          <el-input
            v-model="form.account"
            :placeholder="form.accountType === 'phone' ? '请输入手机号' : '请输入用户名'"
            :maxlength="form.accountType === 'phone' ? 11 : 16"
          />
        </el-form-item>
        <el-form-item label="密码" prop="password">
          <el-input v-model="form.password" type="password" show-password placeholder="请输入密码" maxlength="20" />
        </el-form-item>
      </template>

      <el-button type="primary" class="w-full submit-btn" :loading="loading" native-type="submit">
        登录
      </el-button>
    </el-form>

    <div class="auth-links">
      <router-link v-if="site.settings.registerEnabled" to="/register">还没有账号？立即注册</router-link>
      <router-link to="/forgot-password">忘记密码</router-link>
      <router-link to="/appeal">账号被处罚？提交申诉</router-link>
    </div>

    <div class="demo-account">
      <span>体验账号</span>
      <code>demo / 123456</code>
      <span class="muted">（普通用户）</span>
    </div>
  </AuthShell>
</template>

<script setup>
import { computed, onBeforeUnmount, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import AuthShell from '@/components/AuthShell.vue';
import { useAuthStore } from '@/store/auth';
import { useSiteStore } from '@/store/site';
import { sendSms } from '@/api/auth';

const router = useRouter();
const route = useRoute();
const auth = useAuthStore();
const site = useSiteStore();

const tab = ref('sms');
const formRef = ref(null);
const loading = ref(false);
const sending = ref(false);
const countdown = ref(0);
let timer = null;

const form = reactive({
  phone: '',
  code: '',
  accountType: 'phone',
  account: '',
  password: '',
});

const phoneValidator = (_rule, value, callback) => {
  if (!/^1[3-9]\d{9}$/.test(String(value || '').trim())) callback(new Error('请输入正确的手机号'));
  else callback();
};

const rules = computed(() =>
  tab.value === 'sms'
    ? {
        phone: [{ required: true, message: '请输入手机号', trigger: 'blur' }, { validator: phoneValidator, trigger: 'blur' }],
        code: [{ required: true, message: '请输入验证码', trigger: 'blur' }],
      }
    : {
        account: [{ required: true, message: '请输入账号', trigger: 'blur' }],
        password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
      }
);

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
    /* 错误已统一提示 */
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
    if (tab.value === 'sms') {
      await auth.login({ loginType: 'sms', phone: form.phone.trim(), code: form.code.trim() });
    } else if (form.accountType === 'phone') {
      await auth.login({ loginType: 'phone_password', phone: form.account.trim(), password: form.password });
    } else {
      await auth.login({ loginType: 'username_password', username: form.account.trim(), password: form.password });
    }
    ElMessage.success('登录成功');
    const redirect = typeof route.query.redirect === 'string' ? route.query.redirect : '/';
    router.replace(redirect.startsWith('/') ? redirect : '/');
  } catch {
    /* 错误已统一提示 */
  } finally {
    loading.value = false;
  }
}

onBeforeUnmount(() => clearInterval(timer));
</script>

<style scoped>
.login-tabs {
  margin-bottom: 18px;
}

.login-tabs :deep(.el-tabs__header) {
  margin: 0 0 20px;
}

.code-row {
  display: flex;
  gap: 10px;
  width: 100%;
}

.code-row .el-input {
  flex: 1;
}

.submit-btn {
  margin-top: 8px;
}

.auth-links {
  display: flex;
  justify-content: space-between;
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

.demo-account {
  margin-top: 26px;
  padding: 12px 14px;
  border: 1px dashed var(--yy-line-strong);
  border-radius: 10px;
  font-size: 12px;
  color: var(--yy-text-2);
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.demo-account code {
  background: rgba(255, 255, 255, 0.06);
  padding: 2px 6px;
  border-radius: 6px;
}
</style>
