<template>
  <div class="image-uploader">
    <div class="image-grid">
      <div v-for="(url, index) in previews" :key="url + index" class="image-item">
        <img :src="url" alt="已上传图片" />
        <button type="button" class="remove" @click="remove(index)">×</button>
      </div>
      <label v-if="paths.length < max" class="add">
        <input type="file" accept="image/jpeg,image/png" multiple hidden @change="onFiles" />
        <span>+</span>
        <small>添加配图</small>
      </label>
    </div>
    <p class="tip">最多 {{ max }} 张 JPG / PNG，单张不超过 5MB</p>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { uploadPostImages } from '@/api/socialSettings';

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  initialPreviews: { type: Array, default: () => [] },
  max: { type: Number, default: 9 },
});
const emit = defineEmits(['update:modelValue']);

const paths = ref([...props.modelValue]);
const previews = ref([...props.initialPreviews]);

watch(
  () => props.modelValue,
  (value) => {
    if (JSON.stringify(value) !== JSON.stringify(paths.value)) paths.value = [...value];
  }
);

async function onFiles(event) {
  const files = Array.from(event.target.files || []);
  event.target.value = '';
  if (!files.length) return;
  if (paths.value.length + files.length > props.max) {
    ElMessage.warning(`最多上传 ${props.max} 张配图`);
    return;
  }
  try {
    const data = await uploadPostImages(files.slice(0, props.max - paths.value.length));
    paths.value = [...paths.value, ...data.urls];
    previews.value = [...previews.value, ...data.previews];
    emit('update:modelValue', paths.value);
  } catch {
    /* 已提示 */
  }
}

function remove(index) {
  paths.value.splice(index, 1);
  previews.value.splice(index, 1);
  emit('update:modelValue', [...paths.value]);
}
</script>

<style scoped>
.image-grid {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

.image-item,
.add {
  position: relative;
  width: 92px;
  height: 92px;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid var(--yy-line);
  background: rgba(255, 255, 255, 0.06);
}

.image-item img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.remove {
  position: absolute;
  top: 4px;
  right: 4px;
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  cursor: pointer;
}

.add {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  color: var(--yy-text-3);
  cursor: pointer;
}

.add span {
  font-size: 22px;
  line-height: 1;
}

.add small {
  font-size: 11px;
}

.tip {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--yy-text-3);
}
</style>
