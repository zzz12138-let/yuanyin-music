<template>
  <div class="page-wrap">
    <div class="page-heading">
      <div>
        <h1>私信</h1>
        <p>一对一交流，作品、歌单与招募申请都可以直接分享。</p>
      </div>
      <router-link to="/notifications" class="muted-link">消息中心</router-link>
    </div>

    <div class="messages-layout">
      <aside class="conversation-panel">
        <div class="panel-head">会话</div>
        <div v-if="!conversations.length" class="panel-empty">还没有私信</div>
        <button
          v-for="item in conversations"
          :key="item.peer.userId"
          type="button"
          class="conversation"
          :class="{ active: Number(activePeer) === Number(item.peer.userId) }"
          @click="selectPeer(item.peer.userId)"
        >
          <el-avatar :size="34" :src="fileUrl(item.peer.avatar)" alt="用户头像" />
          <div class="conversation-main">
            <div class="conversation-top">
              <span>{{ item.peer.nickname }}</span>
              <small>{{ formatDateTime(item.lastMessage?.createdAt) }}</small>
            </div>
            <p>{{ preview(item.lastMessage) }}</p>
          </div>
          <el-badge v-if="item.unread" :value="item.unread" />
        </button>
      </aside>

      <section class="chat-panel">
        <template v-if="activePeer">
          <div class="chat-head">
            <router-link :to="`/creator/${activePeer}`" class="peer-name">{{ peerInfo?.nickname || '对话' }}</router-link>
            <el-button link type="danger" size="small" @click="removeConversation">删除会话</el-button>
          </div>

          <div ref="messageBox" class="chat-body">
            <div v-if="!messages.length" class="panel-empty">还没有消息，打个招呼吧</div>
            <div
              v-for="msg in messages"
              :key="msg.message_id"
              class="message-row"
              :class="{ mine: Number(msg.from_user_id) === Number(auth.user?.userId) }"
            >
              <div class="bubble">
                <router-link
                  v-if="msg.message_type !== 1"
                  :to="cardLink(msg)"
                  class="message-card"
                >
                  <span class="card-tag">{{ cardLabel(msg) }}</span>
                  <button
                    v-if="msg.message_type === 2"
                    type="button"
                    class="card-play"
                    @click.prevent.stop="playCard(msg)"
                  >播放</button>
                  <p>{{ msg.content || '查看卡片' }}</p>
                </router-link>
                <p v-else class="message-text">{{ msg.content }}</p>
                <div v-if="msg._failed" class="send-failed">
                  <span :title="msg._error || '发送失败'">!</span>
                  <button type="button" @click="retry(msg)">重发</button>
                </div>
                <div class="message-meta">
                  <span v-if="msg.tag === 'recruit'" class="recruit-tag">招募申请</span>
                  <small>{{ formatDateTime(msg.created_at) }}</small>
                  <button type="button" @click="removeMessage(msg)">删除</button>
                </div>
              </div>
            </div>
          </div>

          <div class="chat-input">
            <el-dropdown trigger="click" @command="insertCard">
              <el-button link size="small" class="card-insert">＋ 卡片</el-button>
              <template #dropdown>
                <el-dropdown-menu>
                  <el-dropdown-item :command="2">作品</el-dropdown-item>
                  <el-dropdown-item :command="3">歌单</el-dropdown-item>
                  <el-dropdown-item :command="4">社群</el-dropdown-item>
                  <el-dropdown-item :command="5">招募</el-dropdown-item>
                </el-dropdown-menu>
              </template>
            </el-dropdown>
            <el-input
              v-model="content"
              type="textarea"
              :rows="2"
              maxlength="1000"
              show-word-limit
              placeholder="写点什么…（Enter 换行，Ctrl+Enter 发送）"
              @keyup.ctrl.enter="send"
            />
            <el-button type="primary" :loading="sending" @click="send">发送</el-button>
          </div>
        </template>
        <div v-else class="chat-placeholder">选择一个会话开始聊天</div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { getDemo } from '@/api/demo';
import { usePlayerStore } from '@/store/player';
import { nextTick, onMounted, onUnmounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import {
  deleteConversation as deleteConversationApi,
  deleteMessage as deleteMessageApi,
  getConversations,
  getMessages,
  sendMessage,
} from '@/api/message';
import { getPublicProfile } from '@/api/social';
import { useAuthStore } from '@/store/auth';
import { fileUrl } from '@/utils/media';
import { formatDateTime } from '@/utils/format';

const route = useRoute();
const player = usePlayerStore();
const router = useRouter();
const auth = useAuthStore();
const conversations = ref([]);
const activePeer = ref(null);
const peerInfo = ref(null);
const messages = ref([]);
const content = ref('');
const sending = ref(false);
const messageBox = ref(null);
let timer = null;

function preview(last) {
  if (!last) return '暂无消息';
  return String(last.content || '[卡片]').slice(0, 24);
}

async function playCard(msg) {
  if (player.current?.demoId === msg.ref_id) {
    player.toggle();
    return;
  }
  const demo = await getDemo(msg.ref_id);
  player.playDemo(demo);
}

function cardLink(msg) {
  if (msg.message_type === 2) return `/demo/${msg.ref_id}`;
  if (msg.message_type === 3) return `/playlist/${msg.ref_id}`;
  if (msg.message_type === 4) return `/community/${msg.ref_id}`;
  if (msg.message_type === 5) return `/recruit/${msg.ref_id}`;
  return '/';
}

function cardLabel(msg) {
  return { 2: '作品', 3: '歌单', 4: '社群', 5: '招募' }[msg.message_type] || '卡片';
}

async function loadConversations() {
  const data = await getConversations();
  conversations.value = data.list;
}

async function selectPeer(userId) {
  activePeer.value = Number(userId);
  router.replace({ path: '/messages', query: { peer: activePeer.value } });
  const found = conversations.value.find((item) => Number(item.peer.userId) === Number(userId));
  peerInfo.value = found?.peer || null;
  if (!peerInfo.value) {
    peerInfo.value = await getPublicProfile(userId).catch(() => null);
  }
  await loadMessages();
}

async function loadMessages() {
  if (!activePeer.value) return;
  const data = await getMessages(activePeer.value, { page: 1, pageSize: 100 });
  messages.value = data.list;
  await nextTick();
  if (messageBox.value) messageBox.value.scrollTop = messageBox.value.scrollHeight;
}

async function sendText(text) {
  if (!text || !activePeer.value) return;
  sending.value = true;
  try {
    await sendMessage({ toUserId: activePeer.value, content: text });
    content.value = '';
    await Promise.all([loadMessages(), loadConversations()]);
  } catch (err) {
    messages.value.push({
      message_id: `temp-${Date.now()}`,
      from_user_id: auth.user?.userId,
      content: text,
      message_type: 1,
      created_at: new Date().toISOString(),
      _failed: true,
      _error: err?.message || '发送失败，请重试',
    });
  } finally {
    sending.value = false;
  }
}

async function send() {
  await sendText(content.value.trim());
}

async function retry(msg) {
  messages.value = messages.value.filter((item) => item !== msg);
  content.value = msg.content;
  await sendText(msg.content);
}

async function insertCard(type) {
  const labels = { 2: '作品', 3: '歌单', 4: '社群', 5: '招募' };
  let refId;
  try {
    const result = await ElMessageBox.prompt(`输入${labels[type]} ID`, `插入${labels[type]}卡片`, {
      inputPattern: /^\d+$/,
      inputErrorMessage: '请输入数字 ID',
    });
    refId = Number(result.value);
  } catch {
    return;
  }
  await sendMessage({
    toUserId: activePeer.value,
    content: `分享了一个${labels[type]}`,
    type,
    refId,
  });
  await Promise.all([loadMessages(), loadConversations()]);
}

async function removeConversation() {
  try {
    await ElMessageBox.confirm('删除后仅影响你的会话列表，对方记录不受影响。', '删除会话', { type: 'warning' });
  } catch {
    return;
  }
  await deleteConversationApi(activePeer.value);
  ElMessage.success('会话已删除');
  activePeer.value = null;
  messages.value = [];
  await loadConversations();
}

async function removeMessage(msg) {
  await deleteMessageApi(msg.message_id);
  await loadMessages();
}

onMounted(async () => {
  await loadConversations();
  const peer = Number(route.query.peer);
  if (peer) await selectPeer(peer);
  timer = window.setInterval(async () => {
    if (!activePeer.value) return;
    await loadMessages().catch(() => {});
    await loadConversations().catch(() => {});
  }, 15000);
});

onUnmounted(() => window.clearInterval(timer));
</script>

<style scoped>
.messages-layout {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  gap: 16px;
  min-height: 520px;
}

.conversation-panel,
.chat-panel {
  border-radius: 16px;
  background: var(--yy-bg-soft);
  border: 1px solid var(--yy-line);
  overflow: hidden;
}

.panel-head {
  padding: 14px 16px;
  font-size: 13px;
  color: var(--yy-text-3);
  border-bottom: 1px solid var(--yy-line);
}

.panel-empty,
.chat-placeholder {
  padding: 40px 16px;
  text-align: center;
  color: var(--yy-text-3);
  font-size: 13px;
}

.conversation {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 12px 14px;
  border: none;
  background: transparent;
  color: var(--yy-text);
  text-align: left;
  cursor: pointer;
}

.conversation:hover,
.conversation.active {
  background: rgba(167, 139, 250, 0.09);
}

.conversation-main {
  flex: 1;
  min-width: 0;
}

.conversation-top {
  display: flex;
  justify-content: space-between;
  gap: 6px;
}

.conversation-top small {
  color: var(--yy-text-3);
  font-size: 10px;
}

.conversation-main p {
  margin: 3px 0 0;
  color: var(--yy-text-3);
  font-size: 12px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.chat-panel {
  display: flex;
  flex-direction: column;
}

.chat-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 13px 18px;
  border-bottom: 1px solid var(--yy-line);
}

.peer-name {
  font-weight: 500;
}

.chat-body {
  flex: 1;
  padding: 18px;
  overflow: auto;
  max-height: 480px;
}

.message-row {
  display: flex;
  margin-bottom: 12px;
}

.message-row.mine {
  justify-content: flex-end;
}

.bubble {
  max-width: 72%;
  padding: 10px 13px;
  border-radius: 13px;
  background: rgba(255, 255, 255, 0.06);
}

.mine .bubble {
  background: rgba(124, 108, 255, 0.22);
}

.send-failed {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 4px;
  color: var(--el-color-danger);
  font-size: 12px;
}

.send-failed > span {
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--el-color-danger);
  color: #fff;
  text-align: center;
  line-height: 16px;
  font-size: 11px;
  cursor: help;
}

.send-failed button {
  border: none;
  background: none;
  color: var(--el-color-danger);
  font-size: 12px;
  cursor: pointer;
  padding: 0;
}

.message-text {
  margin: 0;
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.65;
}

.message-card {
  display: block;
  color: var(--yy-text);
}

.card-tag {
  font-size: 10px;
  color: var(--el-color-primary);
}

.message-card p {
  margin: 3px 0 0;
}

.message-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 5px;
  color: var(--yy-text-3);
  font-size: 10px;
}

.message-meta button {
  border: none;
  background: none;
  color: var(--yy-text-3);
  cursor: pointer;
}

.recruit-tag {
  padding: 1px 6px;
  border-radius: 5px;
  background: rgba(167, 139, 250, 0.2);
  color: #b7a5ff;
}

.chat-input {
  display: flex;
  gap: 10px;
  align-items: flex-end;
  padding: 12px 16px;
  border-top: 1px solid var(--yy-line);
}

@media (max-width: 767px) {
  .messages-layout {
    grid-template-columns: 1fr;
  }
  .conversation-panel {
    max-height: 220px;
    overflow: auto;
  }
}
.card-play {
  border: 0;
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  border-radius: 999px;
  padding: 2px 9px;
  font-size: 11px;
  cursor: pointer;
}
@media (max-width: 640px) {
  .composer button,
  .composer .el-button,
  .conversation-item {
    min-height: 44px;
  }
}
</style>
