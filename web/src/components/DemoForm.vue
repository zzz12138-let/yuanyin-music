<template>
  <div class="demo-form-wrap">
    <div class="form-grid">
      <!-- 左：上传预览区 -->
      <aside class="media-col">
        <div class="media-card">
          <div class="media-head">
            <span class="media-title">上传预览</span>
            <span class="media-tip">创作工作台</span>
          </div>

          <label class="media-label">音频文件 <span class="required">*</span></label>
          <div class="dropzone" :class="{ filled: audioInfo || initialAudio }" @click="pickAudio">
            <input ref="audioInput" type="file" accept=".mp3,.wav,.flac" hidden @change="onAudioChange" />
            <template v-if="audioInfo">
              <el-icon class="drop-icon"><Headset /></el-icon>
              <div class="drop-title text-ellipsis">{{ audioInfo.name }}</div>
              <div class="drop-meta">{{ formatSize(audioInfo.size) }} · {{ formatDuration(audioInfo.duration) }}</div>
              <div class="drop-hint">点击重新选择</div>
            </template>
            <template v-else-if="initialAudio">
              <el-icon class="drop-icon"><Headset /></el-icon>
              <div class="drop-title">已上传音频</div>
              <div class="drop-meta">{{ formatDuration(initial.duration) }}</div>
              <div class="drop-hint">点击选择新音频（替换需确认）</div>
            </template>
            <template v-else>
              <el-icon class="drop-icon"><UploadFilled /></el-icon>
              <div class="drop-title">把你的 Demo 放到这里</div>
              <div class="drop-meta">MP3 ≤ 50MB · WAV/FLAC ≤ 100MB</div>
              <div class="drop-hint">时长不超过 10 分钟</div>
            </template>
          </div>

          <label class="media-label">封面图</label>
          <div class="cover-box" @click="pickCover">
            <input ref="coverInput" type="file" accept=".jpg,.jpeg,.png" hidden @change="onCoverChange" />
            <img v-if="coverPreview" :src="coverPreview" alt="封面预览" />
            <div v-else class="cover-empty">
              <el-icon><Picture /></el-icon>
              <span>JPG / PNG，≤ 5MB</span>
            </div>
          </div>

          <p class="media-note">
            放心上传：我们会替你检查文件格式与大小，并做好安全处理。
          </p>
        </div>
      </aside>

      <!-- 右：表单编辑区 -->
      <div class="fields-col">
        <el-form ref="formRef" :model="form" :rules="rules" label-position="top">
          <section class="form-section">
            <h3 class="section-title">基础信息</h3>
            <el-form-item label="作品标题" prop="title">
              <el-input v-model="form.title" maxlength="100" show-word-limit placeholder="给这首 Demo 起个名字" />
            </el-form-item>
            <el-form-item label="作品简介">
              <el-input
                v-model="form.description"
                type="textarea"
                :rows="3"
                maxlength="1000"
                show-word-limit
                placeholder="创作背景、想表达的情绪、用到的设备……"
              />
            </el-form-item>
            <el-form-item label="歌词（纯文字，可空）">
              <el-input
                v-model="form.lyrics"
                type="textarea"
                :rows="4"
                maxlength="5000"
                placeholder="一行一句，详情页会保留换行展示"
              />
            </el-form-item>
          </section>

          <section class="form-section">
            <h3 class="section-title">内容设置</h3>
            <el-form-item label="作品分类" prop="category">
              <el-radio-group v-model="form.category">
                <el-radio-button :value="1">完整作品</el-radio-button>
                <el-radio-button :value="2">片段草稿</el-radio-button>
                <el-radio-button :value="3">纯器乐</el-radio-button>
              </el-radio-group>
            </el-form-item>

            <el-form-item label="标签">
              <div class="tag-editor">
                <el-tag v-for="tag in form.tags" :key="tag" closable effect="light" @close="removeTag(tag)">
                  {{ tag }}
                </el-tag>
                <el-input
                  v-if="form.tags.length < 5"
                  v-model="tagInput"
                  class="tag-input"
                  placeholder="输入后回车添加"
                  maxlength="10"
                  @keyup.enter="addTag"
                  @blur="addTag"
                />
                <span class="form-hint">最多 5 个，自动转小写并去重</span>
              </div>
            </el-form-item>
          </section>

          <section class="form-section">
            <h3 class="section-title">权限设置</h3>
            <div class="switch-row">
              <el-form-item label="公开作品">
                <el-switch v-model="form.isPublic" :active-value="1" :inactive-value="0" />
                <span class="form-hint switch-hint">私密作品仅自己可见，可通过分享链接给同好</span>
              </el-form-item>
              <el-form-item label="允许下载">
                <el-switch v-model="form.allowDownload" :active-value="1" :inactive-value="0" />
                <span class="form-hint switch-hint">关闭后仅可在站内试听</span>
              </el-form-item>
            </div>
          </section>
        </el-form>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { fileUrl } from '@/utils/media';
import { formatDuration, formatSize } from '@/utils/format';

const props = defineProps({
  initial: { type: Object, default: null },
  mode: { type: String, default: 'create' },
});

const formRef = ref(null);
const audioInput = ref(null);
const coverInput = ref(null);
const audioFile = ref(null);
const coverFile = ref(null);
const audioInfo = ref(null);
const coverPreview = ref('');
const tagInput = ref('');
const initialAudio = ref(false);

const form = reactive({
  title: '',
  description: '',
  lyrics: '',
  category: 2,
  tags: [],
  isPublic: 1,
  allowDownload: 0,
});

watch(
  () => props.initial,
  (value) => {
    if (!value) return;
    form.title = value.title || '';
    form.description = value.description || '';
    form.lyrics = value.lyrics || '';
    form.category = value.category || 2;
    form.tags = Array.isArray(value.tags) ? [...value.tags] : [];
    form.isPublic = value.isPublic ? 1 : 0;
    form.allowDownload = value.allowDownload ? 1 : 0;
    initialAudio.value = Boolean(value.audioUrl);
    coverPreview.value = value.coverUrl ? fileUrl(value.coverUrl) : '';
  },
  { immediate: true }
);

const rules = {
  title: [
    { required: true, message: '请输入作品标题', trigger: 'blur' },
    { max: 100, message: '标题不能超过100个字符', trigger: 'blur' },
  ],
  category: [{ required: true, message: '请选择作品分类', trigger: 'change' }],
};

function pickAudio() {
  audioInput.value?.click();
}

function pickCover() {
  coverInput.value?.click();
}

function readDuration(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const d = audio.duration;
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(d) ? Math.round(d) : 0);
    };
    audio.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    audio.src = url;
  });
}

async function onAudioChange(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;

  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!['mp3', 'wav', 'flac'].includes(ext)) {
    ElMessage.error('音频仅支持 MP3 / WAV / FLAC');
    return;
  }
  const maxMb = ext === 'mp3' ? 50 : 100;
  if (file.size > maxMb * 1024 * 1024) {
    ElMessage.error(`该格式音频不能超过 ${maxMb}MB`);
    return;
  }
  const duration = await readDuration(file);
  if (!duration) {
    ElMessage.error('无法读取音频信息，请确认文件完整');
    return;
  }
  if (duration > 600) {
    ElMessage.error('音频时长不能超过 10 分钟');
    return;
  }

  audioFile.value = file;
  audioInfo.value = { name: file.name, size: file.size, duration };
  initialAudio.value = false;
}

function onCoverChange(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (!['jpg', 'jpeg', 'png'].includes(ext)) {
    ElMessage.error('封面仅支持 JPG / PNG');
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    ElMessage.error('封面不能超过 5MB');
    return;
  }
  coverFile.value = file;
  coverPreview.value = URL.createObjectURL(file);
}

function addTag() {
  const value = tagInput.value.trim().toLowerCase();
  if (!value) return;
  if (form.tags.includes(value)) {
    tagInput.value = '';
    return;
  }
  if (form.tags.length >= 5) {
    ElMessage.warning('最多添加 5 个标签');
    return;
  }
  if (value.length > 10) {
    ElMessage.warning('单个标签不能超过 10 个字符');
    return;
  }
  form.tags.push(value);
  tagInput.value = '';
}

function removeTag(tag) {
  form.tags = form.tags.filter((item) => item !== tag);
}

async function validate() {
  if (!formRef.value) return false;
  if (!audioFile.value && !initialAudio.value) {
    ElMessage.warning('请选择音频文件');
    return false;
  }
  try {
    await formRef.value.validate();
    return true;
  } catch {
    return false;
  }
}

function setDescription(value) {
  form.description = String(value || '').slice(0, 1000);
}

function getPayload() {
  return {
    payload: {
      title: form.title.trim(),
      description: form.description.trim(),
      lyrics: form.lyrics,
      category: form.category,
      tags: form.tags,
      isPublic: form.isPublic,
      allowDownload: form.allowDownload,
    },
    audio: audioFile.value,
    cover: coverFile.value,
  };
}

defineExpose({ validate, getPayload, setDescription, hasNewAudio: () => Boolean(audioFile.value) });
</script>

<style scoped>
.form-grid {
  display: grid;
  grid-template-columns: 340px 1fr;
  gap: 26px;
  align-items: start;
}

.media-card {
  position: sticky;
  top: 80px;
  padding: 18px;
  border-radius: 16px;
  background: linear-gradient(165deg, #f6f4ff, #fbfaff 65%);
  border: 1px solid #e7e3fb;
}

.media-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 14px;
}

.media-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--yy-ink);
}

.media-tip {
  font-size: 10px;
  letter-spacing: 1.5px;
  color: #8d80ee;
}

.media-label {
  display: block;
  font-size: 12.5px;
  color: var(--yy-ink-2);
  margin: 12px 0 8px;
}

.required {
  color: var(--yy-danger);
}

.dropzone {
  border: 1.5px dashed #c9c1f5;
  border-radius: 14px;
  background: rgba(108, 92, 231, 0.05);
  min-height: 138px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 16px;
  text-align: center;
  cursor: pointer;
  transition: border-color 0.2s ease, background 0.2s ease;
}

.dropzone:hover {
  border-color: var(--yy-primary);
  background: rgba(108, 92, 231, 0.09);
}

.dropzone.filled {
  border-style: solid;
  border-color: rgba(108, 92, 231, 0.4);
  background: rgba(108, 92, 231, 0.08);
}

.drop-icon {
  font-size: 24px;
  color: var(--yy-primary);
  margin-bottom: 4px;
}

.drop-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--yy-ink);
  max-width: 100%;
}

.drop-meta {
  font-size: 11px;
  color: var(--yy-ink-3);
}

.drop-hint {
  font-size: 10.5px;
  color: #8d80ee;
  margin-top: 2px;
}

.cover-box {
  height: 150px;
  border-radius: 14px;
  border: 1px dashed #c9c1f5;
  overflow: hidden;
  cursor: pointer;
  display: grid;
  place-items: center;
  background: rgba(255, 255, 255, 0.6);
}

.cover-box img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.cover-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  color: var(--yy-ink-3);
  font-size: 11.5px;
}

.cover-empty .el-icon {
  font-size: 24px;
  color: #a99df7;
}

.media-note {
  margin: 14px 0 0;
  font-size: 11px;
  line-height: 1.7;
  color: var(--yy-ink-3);
}

.form-section {
  padding-bottom: 18px;
  margin-bottom: 18px;
  border-bottom: 1px solid var(--yy-card-line);
}

.form-section:last-child {
  border-bottom: none;
  margin-bottom: 0;
  padding-bottom: 0;
}

.section-title {
  margin: 0 0 16px;
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 1px;
  color: #8d80ee;
}

.tag-editor {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.tag-input {
  width: 160px;
}

.switch-row {
  display: flex;
  gap: 44px;
  flex-wrap: wrap;
}

.switch-hint {
  margin-left: 10px;
}

@media (max-width: 900px) {
  .form-grid {
    grid-template-columns: 1fr;
  }
  .media-card {
    position: static;
  }
  .switch-row {
    gap: 6px;
    flex-direction: column;
  }
}
</style>
