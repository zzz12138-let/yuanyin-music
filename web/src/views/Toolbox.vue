<template>
  <div>
    <div class="page-heading">
      <div>
        <h2>创作工具箱</h2>
        <p>规则化辅助，只给参考，不替你下判断。音频不会保存。</p>
      </div>
      <span class="muted">今日剩余：标签 {{ quota.tags }} · 节拍 {{ quota.bpm }} · 歌词 {{ quota.lyrics }}</span>
    </div>

    <div class="tool-disclaimer">
      <el-icon><InfoFilled /></el-icon>
      所有结果仅供参考，不保证准确性；请勿直接当作成品，最终判断权在创作者。
    </div>

    <el-tabs v-model="tab" class="section-card tool-card">
      <el-tab-pane label="候选标签" name="tags">
        <div class="tool-grid">
          <div>
            <input class="file-input" type="file" accept=".mp3,.wav,.flac" @change="pickFile" />
            <p class="form-hint">上传一段音频，估算 3–5 个候选标签。</p>
            <el-button type="primary" :loading="running" :disabled="!file" @click="runTags">分析标签</el-button>
          </div>
          <div class="tool-result">
            <template v-if="tagResult">
              <div class="tag-list">
                <el-tag v-for="item in tagResult.suggestions" :key="item.name" effect="plain">{{ item.name }} · {{ item.confidence }}</el-tag>
              </div>
              <p class="form-hint">{{ tagResult.disclaimer }}</p>
              <el-button size="small" @click="useTags">带入发布页</el-button>
            </template>
            <p v-else class="form-hint">结果会出现在这里。</p>
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane label="节拍估算" name="bpm">
        <div class="tool-grid">
          <div>
            <input class="file-input" type="file" accept=".mp3,.wav,.flac" @change="pickFile" />
            <p class="form-hint">适合节奏清晰的 Demo；散板与变速会有偏差。</p>
            <el-button type="primary" :loading="running" :disabled="!file" @click="runBpm">估算 BPM</el-button>
          </div>
          <div class="tool-result">
            <template v-if="bpmResult">
              <strong class="bpm-number">{{ bpmResult.bpm }} <small>BPM</small></strong>
              <p class="form-hint">{{ bpmResult.stability }}</p>
              <p class="form-hint">{{ bpmResult.disclaimer }}</p>
            </template>
            <p v-else class="form-hint">结果会出现在这里。</p>
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane label="歌词灵感" name="lyrics">
        <div class="lyrics-grid">
          <div class="lyrics-form">
            <el-input v-model="lyricsForm.keywords" placeholder="关键词，例如：夜路、旧信" />
            <el-select v-model="lyricsForm.mood" placeholder="情绪">
              <el-option label="温柔" value="温柔" /><el-option label="孤独" value="孤独" /><el-option label="热烈" value="热烈" />
            </el-select>
            <el-input v-model="lyricsForm.theme" placeholder="主题，例如：城市" />
            <el-button type="primary" :loading="running" @click="runLyrics">生成片段</el-button>
          </div>
          <div class="tool-result">
            <template v-if="lyricsResult">
              <div v-for="(group, index) in lyricsResult.groups" :key="index" class="lyric-group">
                <p v-for="line in group" :key="line">{{ line }}</p>
              </div>
              <p class="form-hint">{{ lyricsResult.disclaimer }}</p>
            </template>
            <p v-else class="form-hint">三组四行片段，供你起句。</p>
          </div>
        </div>
      </el-tab-pane>

      <el-tab-pane v-if="aiEnabled" label="进阶助手" name="ai">
        <div class="ai-head">
          <div>
            <strong>可选的大模型辅助</strong>
            <p>只做创作参考，不生成完整作品；结果由你自行判断和使用。</p>
          </div>
          <span class="muted">今日剩余 {{ aiQuota.remaining }} / {{ aiQuota.limit }} 次</span>
        </div>
        <div class="ai-disclaimer">结果由大模型生成，仅供参考；不构成版权担保，版权与使用风险由创作者自行承担。</div>

        <el-tabs v-model="aiTab" class="ai-inner-tabs">
          <el-tab-pane label="歌词润色" name="lyrics_polish">
            <el-input v-model="aiForms.lyrics_polish.lyrics" type="textarea" :rows="5" maxlength="3000" show-word-limit placeholder="粘贴你的原始歌词" />
            <div class="ai-row"><el-input v-model="aiForms.lyrics_polish.style" placeholder="风格，例如：民谣 / 摇滚 / 电子" />
              <el-button type="primary" :loading="aiRunning" @click="runAiCap('lyrics_polish')">生成 3 版</el-button></div>
          </el-tab-pane>
          <el-tab-pane label="灵感发散" name="inspiration">
            <el-input v-model="aiForms.inspiration.keywords" maxlength="200" placeholder="主题关键词，例如：雨天、末班车" />
            <div class="ai-row"><el-input v-model="aiForms.inspiration.mood" maxlength="50" placeholder="情绪，例如：克制 / 温柔" />
              <el-button type="primary" :loading="aiRunning" @click="runAiCap('inspiration')">生成 5 个方向</el-button></div>
          </el-tab-pane>
          <el-tab-pane label="文案优化" name="copywriting">
            <el-input v-model="aiForms.copywriting.title" maxlength="100" placeholder="作品标题（可选）" />
            <el-input v-model="aiForms.copywriting.text" type="textarea" :rows="4" maxlength="3000" show-word-limit placeholder="作品简介或手记草稿" />
            <div class="ai-row"><el-input v-model="aiForms.copywriting.scene" maxlength="50" placeholder="使用场景，例如：作品发布" />
              <el-button type="primary" :loading="aiRunning" @click="runAiCap('copywriting')">生成 3 版文案</el-button></div>
          </el-tab-pane>
          <el-tab-pane label="和弦建议" name="chords">
            <div class="ai-row">
              <el-input v-model="aiForms.chords.mood" maxlength="50" placeholder="情绪，例如：温暖" />
              <el-input v-model="aiForms.chords.style" maxlength="50" placeholder="风格，例如：流行" />
              <el-input v-model="aiForms.chords.key" maxlength="10" placeholder="调性，例如 C" />
            </div>
            <el-button type="primary" :loading="aiRunning" @click="runAiCap('chords')">生成 3 组走向</el-button>
          </el-tab-pane>
        </el-tabs>

        <div v-if="aiResult" class="ai-result">
          <div class="ai-result-head"><strong>{{ aiResult.capabilityLabel }}</strong><span class="muted">本次结果</span></div>
          <pre>{{ aiResult.content }}</pre>
          <p class="form-hint">{{ aiResult.disclaimer }}</p>
          <div class="ai-actions">
            <el-button size="small" @click="copyAi">复制结果</el-button>
            <el-button size="small" type="primary" plain @click="insertAi">带入发布页</el-button>
          </div>
        </div>
        <p v-else class="form-hint ai-empty">选择一个能力，填写素材后生成参考结果。</p>
      </el-tab-pane>
    </el-tabs>

    <div v-if="lastTool" class="section-card feedback-card">
      <span>这次结果对你有用吗？</span>
      <el-button size="small" @click="feedback(true)">有用</el-button>
      <el-button size="small" @click="feedback(false)">没用</el-button>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { getToolQuota, runBpmTool, runLyricsTool, runTagTool, sendToolFeedback } from '@/api/v025';
import { getAiStatus, runAi } from '@/api/v027';
import { useSiteStore } from '@/store/site';

const router = useRouter();
const site = useSiteStore();
const tab = ref('tags');
const file = ref(null);
const running = ref(false);
const quota = reactive({ tags: 10, bpm: 10, lyrics: 10 });
const tagResult = ref(null);
const bpmResult = ref(null);
const lyricsResult = ref(null);
const lyricsForm = reactive({ keywords: '', mood: '温柔', theme: '夜晚' });
const lastTool = ref('');
const aiTab = ref('lyrics_polish');
const aiRunning = ref(false);
const aiResult = ref(null);
const aiQuota = reactive({ remaining: 0, limit: 10 });
const aiForms = reactive({
  lyrics_polish: { lyrics: '', style: '' },
  inspiration: { keywords: '', mood: '' },
  copywriting: { title: '', text: '', scene: '作品发布' },
  chords: { mood: '温暖', style: '流行', key: 'C' },
});
const aiEnabled = computed(() => site.features.AI_ASSISTANT !== false && site.ai.enabled === true);

function pickFile(event) { file.value = event.target.files?.[0] || null; }
async function loadQuota() { try { Object.assign(quota, await getToolQuota()); } catch { /* ignore */ } }
async function runTags() {
  running.value = true;
  try { tagResult.value = await runTagTool(file.value); lastTool.value = 'tags'; await loadQuota(); } catch { /* message */ } finally { running.value = false; }
}
async function runBpm() {
  running.value = true;
  try { bpmResult.value = await runBpmTool(file.value); lastTool.value = 'bpm'; await loadQuota(); } catch { /* message */ } finally { running.value = false; }
}
async function runLyrics() {
  running.value = true;
  try { lyricsResult.value = await runLyricsTool({ ...lyricsForm }); lastTool.value = 'lyrics'; await loadQuota(); } catch { /* message */ } finally { running.value = false; }
}
function useTags() {
  const tags = tagResult.value.suggestions.map((item) => item.name).join(',');
  router.push({ path: '/publish', query: { tags } });
}
async function loadAi() {
  if (!aiEnabled.value) return;
  try { const data = await getAiStatus(); aiQuota.remaining = data.quota?.remaining ?? data.remaining ?? 0; aiQuota.limit = data.quota?.limit ?? data.dailyLimit ?? 10; } catch { /* ignore */ }
}
async function runAiCap(capability) {
  aiRunning.value = true;
  try {
    aiResult.value = await runAi(capability, aiForms[capability]);
    if (aiResult.value.quota) aiQuota.remaining = aiResult.value.quota.remaining;
  } catch { /* message */ } finally { aiRunning.value = false; }
}
async function copyAi() {
  try { await navigator.clipboard.writeText(aiResult.value.content); ElMessage.success('已复制'); } catch { ElMessage.warning('复制失败，请手动选择'); }
}
function insertAi() {
  localStorage.setItem('yy_ai_draft', aiResult.value.content);
  router.push('/publish?ai=1');
}
async function feedback(useful) {
  if (!lastTool.value) return;
  await sendToolFeedback(lastTool.value, useful);
  ElMessage.success('谢谢你的反馈');
  lastTool.value = '';
}
onMounted(() => { loadQuota(); loadAi(); });
</script>

<style scoped>
.tool-disclaimer { display: flex; align-items: center; gap: 8px; margin-bottom: 14px; padding: 12px 14px; border-radius: 12px; background: #fff8e9; color: #8a6a2d; font-size: 12px; }
.tool-card { min-height: 300px; }
.tool-grid, .lyrics-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
.file-input { display: block; width: 100%; padding: 10px; margin-bottom: 10px; }
.tool-result { min-height: 150px; padding: 18px; border-radius: 14px; background: #f7f8fd; }
.tag-list { display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 18px; }
.bpm-number { display: block; font-size: 42px; color: #5b4bd6; margin-bottom: 12px; }
.bpm-number small { font-size: 13px; color: #7b8190; }
.lyrics-form { display: flex; flex-direction: column; gap: 10px; }
.lyrics-form .el-select { width: 100%; }
.lyric-group { padding: 10px 0; border-bottom: 1px dashed #e3e6ef; }
.feedback-card { display: flex; align-items: center; gap: 10px; margin-top: 14px; }
.ai-head { display: flex; justify-content: space-between; gap: 16px; align-items: flex-start; margin-bottom: 12px; }
.ai-head p { margin: 5px 0 0; color: var(--yy-ink-3); font-size: 12px; }
.ai-disclaimer { margin-bottom: 14px; padding: 10px 12px; border-radius: 10px; background: #fff8e9; color: #8a6a2d; font-size: 11px; line-height: 1.6; }
.ai-inner-tabs { margin-top: 4px; }
.ai-row { display: flex; gap: 10px; align-items: center; margin-top: 10px; flex-wrap: wrap; }
.ai-row .el-input { flex: 1; min-width: 160px; }
.ai-result { margin-top: 16px; padding: 16px; border-radius: 12px; background: #f7f8fd; }
.ai-result-head { display: flex; justify-content: space-between; margin-bottom: 10px; }
.ai-result pre { white-space: pre-wrap; word-break: break-word; font-family: inherit; font-size: 13px; line-height: 1.8; margin: 0 0 10px; }
.ai-actions { display: flex; gap: 8px; }
.ai-empty { padding: 22px 0; }
@media (max-width: 767px) { .ai-head { flex-direction: column; } }
@media (max-width: 767px) {
  .page-heading { align-items: flex-start; flex-direction: column; }
  .tool-grid, .lyrics-grid { grid-template-columns: 1fr; }
}
</style>
