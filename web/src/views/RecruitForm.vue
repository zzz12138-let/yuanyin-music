<template>
  <div class="page-wrap narrow">
    <div class="page-heading">
      <div>
        <h1>{{ isEdit ? '编辑招募' : '发布招募' }}</h1>
        <p>写清楚你想找什么样的搭档，比写得漂亮更重要。</p>
      </div>
    </div>

    <div class="section-card">
      <el-form label-position="top">
        <el-form-item label="标题"><el-input v-model="form.title" maxlength="80" show-word-limit /></el-form-item>
        <el-form-item label="内容"><el-input v-model="form.content" type="textarea" :rows="6" maxlength="5000" show-word-limit /></el-form-item>
        <el-form-item label="标签">
          <el-input v-model="form.tagsText" placeholder="用逗号分隔，例如：编曲, 混音, 民谣" />
        </el-form-item>
        <el-form-item label="配图">
          <ImageUploader v-model="form.images" :initial-previews="previews" />
        </el-form-item>
        <el-button type="primary" :loading="saving" @click="submit">{{ isEdit ? '保存' : '发布招募' }}</el-button>
      </el-form>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import { createRecruit, getRecruit, updateRecruit } from '@/api/recruit';
import ImageUploader from '@/components/ImageUploader.vue';

const route = useRoute();
const router = useRouter();
const isEdit = computed(() => Boolean(route.params.id));
const saving = ref(false);
const previews = ref([]);
const form = reactive({ title: '', content: '', tagsText: '', images: [] });

async function load() {
  if (!isEdit.value) return;
  const data = await getRecruit(route.params.id);
  form.title = data.title;
  form.content = data.content;
  form.tagsText = (data.tags || []).join(', ');
  form.images = data.imagePaths || [];
  previews.value = data.images || [];
}

async function submit() {
  if (!form.title.trim() || !form.content.trim()) {
    ElMessage.warning('标题和内容都要写一点');
    return;
  }
  saving.value = true;
  try {
    const payload = {
      title: form.title.trim(),
      content: form.content.trim(),
      tags: form.tagsText.split(',').map((tag) => tag.trim()).filter(Boolean),
      images: form.images,
    };
    if (isEdit.value) {
      await updateRecruit(route.params.id, payload);
      ElMessage.success('招募已更新');
      router.push(`/recruit/${route.params.id}`);
    } else {
      const data = await createRecruit(payload);
      ElMessage.success('招募已发布');
      router.push(`/recruit/${data.recruitId}`);
    }
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>
