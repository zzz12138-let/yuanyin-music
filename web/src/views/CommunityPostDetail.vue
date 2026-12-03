<template>
  <div v-if="post" class="page-wrap narrow">
    <div class="post-detail">
      <div class="post-head">
        <router-link :to="`/creator/${post.author.userId}`" class="author">
          <el-avatar :size="38" :src="fileUrl(post.author.avatar)" alt="用户头像" />
          <span>{{ post.author.nickname }}</span>
          <span v-if="post.author.banned" class="banned-chip">已封禁</span>
        </router-link>
        <router-link :to="`/community/${post.community.communityId}`" class="community-link">
          {{ post.community.name }}
        </router-link>
      </div>

      <p class="post-content">{{ post.content }}</p>
      <div v-if="post.images?.length" class="post-images">
        <img v-for="(img, index) in post.images" :key="index" :src="img" :alt="`帖子配图 ${index + 1}`" loading="lazy" />
      </div>

      <div class="post-actions">
        <button type="button" :class="{ liked: post.liked }" @click="toggleLike">
          {{ post.liked ? '已赞' : '赞' }} {{ post.likeCount || '' }}
        </button>
        <button v-if="canManage" type="button" @click="pin">{{ post.isPinned ? '取消置顶' : '置顶' }}</button>
        <button v-if="canManage" type="button" @click="remove">删除帖子</button>
        <button v-if="post.author.userId !== auth.user?.userId" type="button" @click="reportVisible = true">举报</button>
        <span>{{ formatDateTime(post.createdAt) }}</span>
      </div>

      <CommentSection :target-type="2" :target-id="post.postId" :can-manage="canManage" />
    </div>

    <el-dialog v-model="reportVisible" title="举报帖子" width="440px">
      <el-select v-model="reportReason" placeholder="选择违规类型" style="width: 100%">
        <el-option v-for="item in REASONS" :key="item" :label="item" :value="item" />
      </el-select>
      <el-input v-model="reportDescription" type="textarea" :rows="3" maxlength="300" show-word-limit placeholder="补充说明（选填）" style="margin-top: 14px" />
      <template #footer>
        <el-button @click="reportVisible = false">取消</el-button>
        <el-button type="primary" :loading="reporting" @click="submitReport">提交举报</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  deleteCommunityPost,
  getCommunityPost,
  likeCommunityPost,
  pinCommunityPost,
  unlikeCommunityPost,
} from '@/api/community';
import { createReport } from '@/api/report';
import { useAuthStore } from '@/store/auth';
import { fileUrl } from '@/utils/media';
import { formatDateTime } from '@/utils/format';
import CommentSection from '@/components/CommentSection.vue';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const post = ref(null);
const reportVisible = ref(false);
const reportReason = ref('');
const reportDescription = ref('');
const reporting = ref(false);
const REASONS = ['色情低俗', '抄袭侵权', '人身攻击', '违法违规', '垃圾广告', '其他'];

const canManage = computed(
  () => post.value && (post.value.author.userId === auth.user?.userId || post.value.community.isOwner)
);

async function load() {
  post.value = await getCommunityPost(route.params.postId);
}

async function toggleLike() {
  if (post.value.liked) await unlikeCommunityPost(post.value.postId);
  else await likeCommunityPost(post.value.postId);
  post.value.liked = !post.value.liked;
  post.value.likeCount = Math.max(0, Number(post.value.likeCount || 0) + (post.value.liked ? 1 : -1));
}

async function pin() {
  await pinCommunityPost(post.value.postId, !post.value.isPinned);
  ElMessage.success(post.value.isPinned ? '已取消置顶' : '已置顶');
  await load();
}

async function remove() {
  try {
    await ElMessageBox.confirm('删除后帖子立即不可见，确定删除吗？', '删除帖子', { type: 'warning' });
  } catch {
    return;
  }
  await deleteCommunityPost(post.value.postId);
  ElMessage.success('帖子已删除');
  router.push(`/community/${post.value.community.communityId}`);
}

async function submitReport() {
  if (!reportReason.value) {
    ElMessage.warning('先选择违规类型');
    return;
  }
  reporting.value = true;
  try {
    await createReport({
      targetType: 5,
      targetId: post.value.postId,
      reason: reportReason.value,
      description: reportDescription.value.trim(),
    });
    ElMessage.success('收到你的反馈');
    reportVisible.value = false;
  } finally {
    reporting.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.post-detail {
  padding: 22px;
  border-radius: 17px;
  background: var(--yy-bg-soft);
  border: 1px solid var(--yy-line);
}

.post-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.author {
  display: flex;
  align-items: center;
  gap: 9px;
  color: var(--yy-text);
}

.community-link {
  font-size: 12px;
  color: var(--yy-text-3);
}

.post-content {
  margin: 18px 0;
  font-size: 15px;
  line-height: 1.9;
  white-space: pre-wrap;
}

.post-images {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 8px;
}

.post-images img {
  width: 100%;
  height: 170px;
  object-fit: cover;
  border-radius: 10px;
}

.post-actions {
  display: flex;
  gap: 16px;
  align-items: center;
  flex-wrap: wrap;
  margin-top: 18px;
  color: var(--yy-text-3);
  font-size: 12px;
}

.post-actions button {
  border: none;
  background: none;
  color: var(--yy-text-3);
  cursor: pointer;
}

.post-actions button.liked {
  color: var(--el-color-primary);
}
.banned-chip {
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(245, 108, 108, 0.14);
  color: #f56c6c;
  font-size: 10px;
}
</style>
