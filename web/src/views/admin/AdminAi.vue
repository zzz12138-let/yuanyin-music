<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>大模型进阶助手</h2>
        <p>可选能力，不替代本地规则工具箱；关闭总开关后用户入口自动隐藏。</p>
      </div>
    </div>
    <AdminNav />

    <div v-if="loading" class="section-card"><el-skeleton :rows="6" animated /></div>
    <div v-else class="ai-layout">
      <section class="section-card">
        <h3>接口配置</h3>
        <p class="form-hint">支持 OpenAI 兼容接口。密钥只保存于数据库，保存后仅显示末四位。</p>
        <el-form label-position="top">
          <el-form-item label="总开关">
            <el-switch v-model="form.enabled" active-text="开启" inactive-text="关闭" />
          </el-form-item>
          <el-form-item label="服务商">
            <el-input v-model="form.provider" disabled />
          </el-form-item>
          <el-form-item label="接口地址">
            <el-input v-model="form.baseUrl" placeholder="https://api.openai.com/v1" />
          </el-form-item>
          <el-form-item label="模型名称">
            <el-input v-model="form.model" placeholder="gpt-4o-mini" />
          </el-form-item>
          <el-form-item label="API Key">
            <el-input v-model="form.apiKey" type="password" show-password placeholder="不修改可留空" />
            <div class="key-row">
              <span class="form-hint">{{ config.hasKey ? `已配置：${config.apiKey}` : '尚未配置密钥' }}</span>
              <el-button v-if="config.hasKey" size="small" text type="danger" @click="form.clearKey = !form.clearKey">
                {{ form.clearKey ? '取消清除' : '清除密钥' }}
              </el-button>
            </div>
          </el-form-item>
          <el-form-item label="单用户每日额度">
            <el-input-number v-model="form.dailyLimit" :min="1" :max="100" />
          </el-form-item>
          <el-button type="primary" :loading="saving" @click="save">保存配置</el-button>
          <span class="form-hint" style="margin-left: 10px">当前用户侧状态：{{ config.enabled ? '可用' : '未开启或未配置' }}</span>
        </el-form>
      </section>

      <section class="section-card">
        <div class="stat-head"><h3>近 7 天调用</h3><el-button size="small" @click="load">刷新</el-button></div>
        <div v-if="!stats.length" class="form-hint">还没有调用记录。</div>
        <el-table v-else :data="stats" size="small">
          <el-table-column prop="date" label="日期" width="110" />
          <el-table-column prop="label" label="能力" />
          <el-table-column prop="total" label="调用" width="70" />
          <el-table-column prop="success" label="成功" width="70" />
          <el-table-column prop="failed" label="失败" width="70" />
        </el-table>
        <div class="stat-note">调用日志保留 30 天；额度按用户自然日独立统计，与本地工具箱额度互不影响。</div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import AdminNav from '@/components/AdminNav.vue';
import { getAiConfig, updateAiConfig, getAiStats } from '@/api/v027';

const loading = ref(true);
const saving = ref(false);
const config = ref({ enabled: false, hasKey: false, apiKey: '' });
const stats = ref([]);
const form = reactive({ enabled: false, provider: 'openai-compatible', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', apiKey: '', dailyLimit: 10, clearKey: false });

async function load() {
  loading.value = true;
  try {
    const data = await getAiConfig();
    config.value = data;
    Object.assign(form, {
      enabled: Boolean(data.enabled), provider: data.provider, baseUrl: data.baseUrl,
      model: data.model, apiKey: '', dailyLimit: data.dailyLimit, clearKey: false,
    });
    stats.value = (await getAiStats(7)).list || [];
  } catch { /* message */ } finally { loading.value = false; }
}

async function save() {
  saving.value = true;
  try {
    const data = await updateAiConfig({ ...form });
    config.value = data;
    form.apiKey = '';
    form.clearKey = false;
    ElMessage.success('大模型配置已保存');
  } catch { /* message */ } finally { saving.value = false; }
}

onMounted(load);
</script>

<style scoped>
.ai-layout { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr); gap: 18px; }
.key-row { display: flex; justify-content: space-between; align-items: center; width: 100%; gap: 10px; }
.stat-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.stat-head h3 { margin: 0; }
.stat-note { margin-top: 14px; color: var(--yy-ink-3); font-size: 11px; line-height: 1.7; }
@media (max-width: 900px) { .ai-layout { grid-template-columns: 1fr; } }
</style>
