<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>系统开关</h2>
        <p>紧急情况下几秒内止损，无需改代码。所有变更都会写入操作日志。</p>
      </div>
    </div>

    <AdminNav />

    <div v-if="loading" class="section-card">
      <el-skeleton :rows="5" animated />
    </div>

    <div v-else class="setting-grid">
      <div v-for="item in items" :key="item.key" class="section-card setting-card">
        <div class="setting-top">
          <div class="icon-wrap">
            <el-icon><component :is="item.icon" /></el-icon>
          </div>
          <el-switch
            :model-value="item.value"
            :loading="item.loading"
            @change="(value) => toggle(item, value)"
          />
        </div>
        <h3>{{ item.title }}</h3>
        <p class="desc">{{ item.desc }}</p>
        <span class="status" :class="item.value ? 'on' : 'off'">
          {{ item.value ? '当前已开启' : '当前已关闭' }}
        </span>
      </div>
    </div>

    <div class="section-card feature-card">
      <h3>v0.25 / v0.27 功能开关</h3>
      <p class="desc">独立开启或下线，切换后立即生效；关闭后入口隐藏、接口返回维护提示。</p>
      <div class="feature-grid">
        <div v-for="item in featureList" :key="item.name" class="feature-row">
          <div><strong>{{ item.label }}</strong><small>{{ item.name }}</small></div>
          <el-switch :model-value="item.enabled" :loading="item.loading" @change="(value) => toggleFeature(item, value)" />
        </div>
      </div>
    </div>

    <div class="section-card notice-card">
      <h3>维护公告</h3>
      <p class="desc">开启维护模式后，访客会看到这段文字；管理员不受影响，可随时回到后台关闭维护。</p>
      <el-input
        v-model="notice"
        type="textarea"
        :rows="3"
        maxlength="200"
        show-word-limit
        placeholder="写一句温和的维护说明，例如：正在给播放器换一根更好的线，很快回来。"
      />
      <div class="notice-actions">
        <el-button type="primary" :loading="noticeSaving" @click="saveNotice">保存公告</el-button>
      </div>
    </div>

    <p class="hint">
      开关状态有 5 秒缓存，切换后最多 5 秒全站生效。关闭注册后，已有用户仍可正常登录。
    </p>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { ElMessage } from 'element-plus';
import AdminNav from '@/components/AdminNav.vue';
import { getSystemSettings, updateSystemSetting } from '@/api/admin';
import { getFeatureFlags, updateFeatureFlag } from '@/api/v027';
import { useSiteStore } from '@/store/site';

const site = useSiteStore();
const loading = ref(true);
const notice = ref('');
const noticeSaving = ref(false);
const featureList = ref([]);
const items = ref([
  {
    key: 'register_enabled',
    field: 'registerEnabled',
    title: '新用户注册',
    desc: '关闭后注册接口立即拦截，新用户暂时无法创建账号。',
    icon: 'UserFilled',
    value: true,
    loading: false,
  },
  {
    key: 'publish_enabled',
    field: 'publishEnabled',
    title: '作品发布 / 上传',
    desc: '关闭后所有发布、编辑与上传请求会被拦截，适合突发违规内容止损。',
    icon: 'UploadFilled',
    value: true,
    loading: false,
  },
  {
    key: 'interaction_enabled',
    field: 'interactionEnabled',
    title: '全站互动',
    desc: '关闭后收藏、创建歌单、添加曲目等互动写操作暂停，浏览与播放不受影响。',
    icon: 'ChatDotRound',
    value: true,
    loading: false,
  },
  {
    key: 'maintenance_mode',
    field: 'maintenanceMode',
    title: '站点维护模式',
    desc: '开启后所有访客看到维护公告，仅管理员可登录并进入后台。',
    icon: 'Tools',
    value: false,
    loading: false,
  },
]);

async function load() {
  loading.value = true;
  try {
    const data = await getSystemSettings();
    const featureData = await getFeatureFlags();
    featureList.value = (featureData.list || []).map((item) => ({ ...item, loading: false }));
    items.value.forEach((item) => {
      item.value = Boolean(data[item.field]);
    });
    notice.value = data.maintenanceNotice || '';
  } catch {
    /* 已提示 */
  } finally {
    loading.value = false;
  }
}

async function toggle(item, value) {
  item.loading = true;
  try {
    await updateSystemSetting(item.key, value);
    item.value = value;
    if (item.key === 'maintenance_mode') site.check();
    ElMessage.success(value ? `已开启「${item.title}」` : `已关闭「${item.title}」`);
  } catch {
    /* 失败保持原状态 */
  } finally {
    item.loading = false;
  }
}

async function toggleFeature(item, value) {
  item.loading = true;
  try {
    await updateFeatureFlag(item.name, value);
    item.enabled = value;
    await site.check();
    ElMessage.success(`${item.label}已${value ? '开启' : '关闭'}`);
  } catch {
    /* 失败保持原状态 */
  } finally {
    item.loading = false;
  }
}

async function saveNotice() {
  if (!notice.value.trim()) {
    ElMessage.warning('公告内容不能为空');
    return;
  }
  noticeSaving.value = true;
  try {
    await updateSystemSetting('maintenance_notice', notice.value.trim());
    ElMessage.success('维护公告已更新');
    site.check();
  } catch {
    /* 已提示 */
  } finally {
    noticeSaving.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.setting-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 18px;
}

.setting-card {
  display: flex;
  flex-direction: column;
}

.setting-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.icon-wrap {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  background: #f3f1fd;
  color: var(--el-color-primary);
  font-size: 19px;
}

.notice-card {
  margin-top: 18px;
}

.notice-card h3 {
  margin: 0 0 8px;
}

.notice-actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 14px;
}

.setting-card h3 {
  margin: 0 0 8px;
  font-size: 15px;
  color: var(--yy-ink);
}

.desc {
  margin: 0 0 16px;
  font-size: 12.5px;
  line-height: 1.8;
  color: var(--yy-ink-3);
  flex: 1;
}

.status {
  font-size: 11.5px;
  padding: 3px 10px;
  border-radius: 999px;
  align-self: flex-start;
}

.status.on {
  color: #0f8f7e;
  background: rgba(0, 210, 184, 0.12);
}

.status.off {
  color: #c9455a;
  background: rgba(255, 122, 138, 0.14);
}

.hint {
  margin-top: 18px;
  font-size: 12px;
  color: var(--yy-text-3);
}

@media (max-width: 900px) {
  .setting-grid {
    grid-template-columns: 1fr;
  }
}
</style>
