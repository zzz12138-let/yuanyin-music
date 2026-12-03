<template>
  <section class="comment-section">
    <div class="comment-head">
      <h3>评论 <span>{{ total }}</span></h3>
      <div class="comment-tools">
        <el-radio-group v-model="sort" size="small" @change="reload">
          <el-radio-button value="time">最新</el-radio-button>
          <el-radio-button value="like">点赞</el-radio-button>
        </el-radio-group>
        <el-button v-if="canManage" link size="small" @click="toggleEnabled">
          {{ enabled ? '关闭评论区' : '开启评论区' }}
        </el-button>
      </div>
    </div>

    <div v-if="enabled" class="comment-editor">
      <el-avatar :size="36" :src="fileUrl(auth.user?.avatar)" alt="用户头像" />
      <div class="editor-main">
        <div v-if="replyTo" class="reply-hint">
          回复 @{{ replyTo.nickname }}
          <button type="button" @click="cancelReply">取消</button>
        </div>
        <el-input
          ref="editorRef"
          v-model="content"
          type="textarea"
          :rows="2"
          :maxlength="contentMax"
          show-word-limit
          :placeholder="replyTo ? '写下你的回复…' : '说点什么，给创作者一点反馈…'"
          @input="onContentInput"
        />
        <p v-if="submitError" class="submit-error">{{ submitError }}</p>
        <div class="editor-actions">
          <el-popover v-model:visible="mentionVisible" placement="top-start" :width="260" trigger="click">
            <template #reference>
              <el-button link size="small">@ 提及</el-button>
            </template>
            <el-input v-model="mentionKeyword" placeholder="搜索用户昵称" size="small" @input="searchMention" />
            <div class="mention-list">
              <button
                v-for="user in mentionResults"
                :key="user.userId"
                type="button"
                class="mention-item"
                @click="selectMention(user)"
              >
                <el-avatar :size="22" :src="fileUrl(user.avatar)" alt="用户头像" />
                <span>{{ user.nickname }}</span>
              </button>
              <p v-if="mentionKeyword && !mentionResults.length" class="mention-empty">没有找到用户</p>
            </div>
          </el-popover>
          <el-button type="primary" size="small" :loading="submitting" @click="submit">发布</el-button>
        </div>
      </div>
    </div>

    <div v-else class="comment-closed">评论区已关闭</div>

    <div v-if="loading" class="comment-loading">正在加载评论…</div>
    <div v-else-if="!comments.length" class="comment-empty">还没有评论，来留下第一句吧</div>

    <article
      v-for="comment in comments"
      :id="`comment-${comment.commentId}`"
      :key="comment.commentId"
      class="comment-item"
      @touchstart.passive="beginLongPress(comment.commentId)"
      @touchend="endLongPress"
      @touchmove="endLongPress"
    >
      <router-link :to="`/creator/${comment.userId}`">
        <el-avatar :size="36" :src="fileUrl(comment.avatar)" alt="用户头像" />
      </router-link>
      <div class="comment-body">
        <div class="comment-meta">
          <router-link :to="`/creator/${comment.userId}`" class="name">{{ comment.nickname }}</router-link>
          <span v-if="comment.banned" class="banned-chip">已封禁</span>
          <span v-if="comment.isPinned" class="pin-tag">置顶</span>
          <span class="time">{{ formatDateTime(comment.createdAt) }}</span>
          <FollowButton :user-id="comment.userId" size="small" />
        </div>
        <p class="content" v-html="formatContent(comment.content)" @click="onContentClick"></p>
        <div class="comment-actions" :class="{ 'mobile-open': mobileMenuId === comment.commentId }">
          <button type="button" :class="{ liked: comment.liked }" @click="toggleLike(comment)">
            {{ comment.liked ? '已赞' : '赞' }} <span class="like-count">{{ comment.likeCount || '' }}</span>
          </button>
          <button type="button" @click="startReply(comment)">回复</button>
          <button v-if="canManage" type="button" @click="pin(comment)">
            {{ comment.isPinned ? '取消置顶' : '置顶' }}
          </button>
          <button v-if="canManage || comment.userId === auth.user?.userId" type="button" @click="remove(comment)">删除</button>
          <button v-if="comment.userId !== auth.user?.userId" type="button" @click="openReport(comment)">举报</button>
        </div>

        <div v-if="comment.replies?.length" class="replies">
          <div
            v-for="reply in visibleReplies(comment)"
            :id="`comment-${reply.commentId}`"
            :key="reply.commentId"
            class="reply-item"
          >
            <router-link :to="`/creator/${reply.userId}`">
              <el-avatar :size="26" :src="fileUrl(reply.avatar)" alt="用户头像" />
            </router-link>
            <div class="reply-body">
              <div class="comment-meta">
                <router-link :to="`/creator/${reply.userId}`" class="name">{{ reply.nickname }}</router-link>
                <span v-if="reply.banned" class="banned-chip">已封禁</span>
                <span class="time">{{ formatDateTime(reply.createdAt) }}</span>
              </div>
              <p class="content" v-html="formatContent(reply.content)" @click="onContentClick"></p>
              <div class="comment-actions">
                <button type="button" :class="{ liked: reply.liked }" @click="toggleLike(reply)">
                  {{ reply.liked ? '已赞' : '赞' }} <span class="like-count">{{ reply.likeCount || '' }}</span>
                </button>
                <button type="button" @click="startReply({ ...reply, nickname: reply.nickname }, comment)">回复</button>
                <button v-if="canManage || reply.userId === auth.user?.userId" type="button" @click="remove(reply, comment)">
                  删除
                </button>
              </div>
            </div>
          </div>
          <button
            v-if="comment.replies.length > 5"
            type="button"
            class="reply-reveal"
            @click="toggleReplies(comment.commentId)"
          >
            {{ expandedReplies.has(comment.commentId) ? '收起回复' : `查看全部 ${comment.replies.length} 条回复` }}
          </button>
        </div>
      </div>
    </article>

    <div v-if="comments.length < total" class="load-more">
      <el-button link @click="loadMore">加载更多评论</el-button>
    </div>

    <el-dialog v-model="reportVisible" title="举报评论" width="440px">
      <el-select v-model="reportReason" placeholder="选择违规类型" style="width: 100%">
        <el-option v-for="item in REPORT_REASONS" :key="item" :label="item" :value="item" />
      </el-select>
      <el-input
        v-model="reportDescription"
        type="textarea"
        :rows="3"
        maxlength="300"
        show-word-limit
        placeholder="补充说明（选填）"
        style="margin-top: 14px"
      />
      <template #footer>
        <el-button @click="reportVisible = false">取消</el-button>
        <el-button type="primary" :loading="reportSubmitting" @click="submitReport">提交举报</el-button>
      </template>
    </el-dialog>
  </section>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  createComment,
  deleteComment,
  getComments,
  likeComment,
  pinComment,
  searchUsers,
  toggleComments,
  unlikeComment,
} from '@/api/social';
import { createReport } from '@/api/report';
import { useAuthStore } from '@/store/auth';
import { useRoute, useRouter } from 'vue-router';
import { nextTick } from 'vue';
import { fileUrl } from '@/utils/media';
import { formatDateTime } from '@/utils/format';
import FollowButton from '@/components/FollowButton.vue';

const props = defineProps({
  targetType: { type: Number, required: true },
  targetId: { type: [Number, String], required: true },
  canManage: { type: Boolean, default: false },
});
const emit = defineEmits(['update:enabled']);

const REPORT_REASONS = ['色情低俗', '抄袭侵权', '人身攻击', '违法违规', '垃圾广告', '其他'];
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const comments = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = 20;
const sort = ref('time');
const loading = ref(true);
const enabled = ref(true);
const content = ref('');
const submitting = ref(false);
const replyTo = ref(null);
const replyParentId = ref(0);
const contentMax = computed(() => (replyParentId.value ? 300 : 500));
const mentionVisible = ref(false);
const mentionKeyword = ref('');
const mentionResults = ref([]);
const mentions = ref([]);
const reportVisible = ref(false);
const reportTarget = ref(null);
const reportReason = ref('');
const reportDescription = ref('');
const reportSubmitting = ref(false);
const submitError = ref('');
const editorRef = ref(null);
const expandedReplies = ref(new Set());
const mobileMenuId = ref(null);

async function load(reset = true) {
  loading.value = true;
  try {
    const data = await getComments(props.targetType, props.targetId, { page: page.value, pageSize, sort: sort.value });
    comments.value = reset ? data.list : [...comments.value, ...data.list];
    total.value = data.total;
    enabled.value = data.commentEnabled;
    emit('update:enabled', enabled.value);
  } finally {
    loading.value = false;
  }
}

function reload() {
  page.value = 1;
  load(true);
}

function loadMore() {
  page.value += 1;
  load(false);
}

function startReply(comment, parent) {
  replyTo.value = comment;
  replyParentId.value = parent ? parent.commentId : comment.commentId;
  const isSelf = Number(comment.userId) === Number(auth.user?.userId);
  content.value = isSelf ? '' : `@${comment.nickname} `;
  mentions.value = isSelf ? [] : [comment.userId];
  const textarea = document.querySelector('.comment-editor textarea');
  textarea?.focus();
  requestAnimationFrame(() => {
    if (textarea) textarea.setSelectionRange(textarea.value.length, textarea.value.length);
  });
}

function cancelReply() {
  replyTo.value = null;
  replyParentId.value = 0;
  content.value = '';
  mentions.value = [];
}

function visibleReplies(comment) {
  const list = comment.replies || [];
  return expandedReplies.value.has(comment.commentId) ? list : list.slice(0, 5);
}

function toggleReplies(commentId) {
  const next = new Set(expandedReplies.value);
  if (next.has(commentId)) next.delete(commentId);
  else next.add(commentId);
  expandedReplies.value = next;
}

let longPressTimer = null;
function beginLongPress(commentId) {
  window.clearTimeout(longPressTimer);
  longPressTimer = window.setTimeout(() => { mobileMenuId.value = commentId; }, 450);
}
function endLongPress() {
  window.clearTimeout(longPressTimer);
}

async function submit() {
  if (!content.value.trim()) {
    ElMessage.warning('写点什么再发布吧');
    return;
  }
  const length = [...content.value.trim()].length;
  if (length > contentMax.value) {
    ElMessage.warning(`评论不能超过 ${contentMax.value} 个字`);
    return;
  }
  submitError.value = '';
  submitting.value = true;
  try {
    await createComment({
      targetType: props.targetType,
      targetId: Number(props.targetId),
      content: content.value.trim(),
      parentId: replyParentId.value || 0,
      mentions: mentions.value,
    });
    content.value = '';
    mentions.value = [];
    replyTo.value = null;
    replyParentId.value = 0;
    page.value = 1;
    await load(true);
    ElMessage.success('评论已发布');
    await nextTick();
    editorRef.value?.focus();
  } catch (err) {
    submitError.value = err?.message || '发布失败，请检查网络后重试，内容已为你保留。';
  } finally {
    submitting.value = false;
  }
}

async function toggleLike(comment) {
  try {
    if (comment.liked) await unlikeComment(comment.commentId);
    else await likeComment(comment.commentId);
    comment.liked = !comment.liked;
    comment.likeCount = Math.max(0, Number(comment.likeCount || 0) + (comment.liked ? 1 : -1));
  } catch {
    /* 已提示 */
  }
}

async function remove(comment) {
  try {
    await ElMessageBox.confirm('删除后不可恢复，确定删除这条评论吗？', '删除评论', { type: 'warning' });
  } catch {
    return;
  }
  await deleteComment(comment.commentId);
  ElMessage.success('评论已删除');
  page.value = 1;
  load(true);
}

async function pin(comment) {
  await pinComment(comment.commentId, !comment.isPinned);
  ElMessage.success(comment.isPinned ? '已取消置顶' : '已置顶');
  reload();
}

async function toggleEnabled() {
  if (enabled.value) {
    try {
      await ElMessageBox.confirm('关闭后其他用户将无法继续评论，确定关闭评论区吗？', '关闭评论区', { type: 'warning' });
    } catch {
      return;
    }
  }
  try {
    const data = await toggleComments(props.targetType, Number(props.targetId), !enabled.value);
    enabled.value = data.enabled;
    emit('update:enabled', enabled.value);
    ElMessage.success(enabled.value ? '评论区已开启' : '评论区已关闭');
  } catch {
    /* 已提示 */
  }
}

let mentionTimer = null;
function searchMention() {
  window.clearTimeout(mentionTimer);
  mentionTimer = window.setTimeout(async () => {
    if (!mentionKeyword.value.trim()) {
      mentionResults.value = [];
      return;
    }
    try {
      const data = await searchUsers(mentionKeyword.value.trim());
      mentionResults.value = data.list;
    } catch {
      mentionResults.value = [];
    }
  }, 200);
}

function selectMention(user) {
  if (!mentions.value.includes(user.userId) && mentions.value.length >= 5) {
    ElMessage.warning('一条评论最多 @ 5 位用户');
    return;
  }
  const prefix = content.value && !content.value.endsWith(' ') ? ' ' : '';
  content.value += `${prefix}@[${user.nickname}](${user.userId}) `;
  if (!mentions.value.includes(user.userId)) mentions.value.push(user.userId);
  mentionVisible.value = false;
  mentionKeyword.value = '';
  mentionResults.value = [];
}

function onContentInput(value) {
  if (String(value || '').endsWith('@')) {
    mentionKeyword.value = '';
    mentionResults.value = [];
    mentionVisible.value = true;
  }
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatContent(text) {
  return escapeHtml(text)
    .replace(/@\[([^\]]{1,30})\]\((\d+)\)/g, '<a class="mention-link" href="/creator/$2" data-user-id="$2">@$1</a>')
    .replace(/\n/g, '<br>');
}

function onContentClick(event) {
  const link = event.target.closest('.mention-link');
  if (!link) return;
  event.preventDefault();
  router.push(`/creator/${link.dataset.userId}`);
}

async function scrollToLinkedComment() {
  const target = Number(route.query.comment || 0);
  if (!target) return;
  await nextTick();
  const el = document.getElementById(`comment-${target}`);
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.add('comment-highlight');
  window.setTimeout(() => el.classList.remove('comment-highlight'), 2200);
}

function openReport(comment) {
  reportTarget.value = comment;
  reportReason.value = '';
  reportDescription.value = '';
  reportVisible.value = true;
}

async function submitReport() {
  if (!reportReason.value) {
    ElMessage.warning('先选择一下违规类型');
    return;
  }
  reportSubmitting.value = true;
  try {
    await createReport({
      targetType: 4,
      targetId: reportTarget.value.commentId,
      reason: reportReason.value,
      description: reportDescription.value.trim(),
    });
    ElMessage.success('收到你的反馈，我们会尽快处理');
    reportVisible.value = false;
  } finally {
    reportSubmitting.value = false;
  }
}

onMounted(async () => {
  page.value = 1;
  await load(true);
  await scrollToLinkedComment();
});
watch(() => [props.targetType, props.targetId], reload);
</script>

<style scoped>
.comment-section {
  margin-top: 26px;
  padding-top: 22px;
  border-top: 1px solid var(--yy-line);
}

.comment-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.comment-head h3 {
  margin: 0;
  font-size: 17px;
}

.comment-head h3 span {
  color: var(--yy-text-3);
  font-size: 13px;
  font-weight: 400;
}

.comment-tools {
  display: flex;
  align-items: center;
  gap: 8px;
}

.comment-editor {
  display: flex;
  gap: 12px;
  margin: 18px 0;
}

.editor-main {
  flex: 1;
}

.reply-hint {
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--yy-text-3);
}

.reply-hint button {
  border: none;
  background: none;
  color: var(--el-color-primary);
  cursor: pointer;
}

.editor-actions {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 8px;
}

.comment-item {
  display: flex;
  gap: 12px;
  padding: 16px 0;
  border-bottom: 1px solid var(--yy-line);
}

.comment-body {
  flex: 1;
  min-width: 0;
}

.comment-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
  color: var(--yy-text-3);
}

.comment-meta .name {
  color: var(--yy-text);
  font-size: 13px;
  font-weight: 500;
}

.pin-tag {
  padding: 1px 6px;
  border-radius: 6px;
  background: rgba(167, 139, 250, 0.18);
  color: #b7a5ff;
  font-size: 10px;
}

.content {
  margin: 7px 0 8px;
  line-height: 1.75;
  white-space: pre-wrap;
  word-break: break-word;
}

.comment-actions {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  opacity: 0;
  transition: opacity 0.18s ease;
}

.comment-item:hover > .comment-body > .comment-actions,
.reply-item:hover .comment-actions,
.comment-actions.mobile-open {
  opacity: 1;
}

.like-count {
  color: var(--yy-text-3);
  font-size: 11px;
}

.submit-error {
  margin: 6px 0 0;
  color: var(--el-color-danger);
  font-size: 12px;
}

.reply-reveal {
  border: none;
  background: none;
  padding: 8px 0 2px;
  color: var(--yy-text-3);
  font-size: 12px;
  cursor: pointer;
}

.reply-reveal:hover {
  color: var(--el-color-primary);
}

@media (max-width: 768px) {
  .comment-actions { opacity: 1; }
}

.comment-actions button {
  border: none;
  background: none;
  padding: 0;
  color: var(--yy-text-3);
  font-size: 12px;
  cursor: pointer;
}

.comment-actions button:hover,
.comment-actions button.liked {
  color: var(--el-color-primary);
}

.replies {
  margin-top: 12px;
  padding-left: 12px;
  border-left: 1px solid var(--yy-line);
}

.reply-item {
  display: flex;
  gap: 9px;
  padding: 8px 0;
}

.reply-body {
  flex: 1;
}

.comment-closed,
.comment-empty,
.comment-loading {
  padding: 24px 0;
  text-align: center;
  color: var(--yy-text-3);
  font-size: 13px;
}

.load-more {
  text-align: center;
  padding: 14px 0;
}

.mention-list {
  max-height: 220px;
  overflow: auto;
  margin-top: 8px;
}

.mention-item {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 6px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--yy-text);
  cursor: pointer;
}

.mention-item:hover {
  background: rgba(255, 255, 255, 0.06);
}

.mention-empty {
  padding: 10px;
  text-align: center;
  color: var(--yy-text-3);
  font-size: 12px;
}
.mention-link {
  color: var(--yy-accent);
  text-decoration: none;
  font-weight: 500;
}

.mention-link:hover {
  text-decoration: underline;
}

.comment-highlight {
  animation: comment-flash 2s ease;
}

@keyframes comment-flash {
  0%, 100% { background: transparent; }
  30% { background: rgba(167, 139, 250, 0.16); }
}
.banned-chip {
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(245, 108, 108, 0.14);
  color: #f56c6c;
  font-size: 10px;
}
</style>
