<template>
  <div class="player-root" :class="{ 'is-expanded': player.expanded }">
    <!-- 展开面板 -->
    <transition name="slide-up">
      <div v-if="player.expanded" class="player-expanded">
        <div class="expanded-inner">
          <div class="expanded-cover">
            <img v-if="player.current" :src="fileUrl(player.current.coverUrl)" alt="当前播放作品封面" />
            <div v-else class="cover-fallback"><el-icon><Headset /></el-icon></div>
          </div>
          <div class="expanded-meta">
            <span class="eyebrow">NOW PLAYING</span>
            <h2>{{ player.current?.title || '还没有播放中的作品' }}</h2>
            <p class="author">{{ player.current?.author || '源起音乐' }}</p>
            <div class="expanded-progress">
              <span>{{ formatDuration(displayTime) }}</span>
              <el-slider
                :model-value="seeking ? seekValue : player.currentTime"
                :max="maxDuration"
                :show-tooltip="false"
                :disabled="!player.current"
                @input="onSeekInput"
                @change="onSeekCommit"
              />
              <span>{{ formatDuration(maxDuration) }}</span>
            </div>
            <div class="expanded-actions">
              <el-button size="small" round @click="player.prev()" :disabled="!player.current">
                <el-icon><DArrowLeft /></el-icon>上一首
              </el-button>
              <el-button type="primary" round @click="player.toggle()" :disabled="!player.current">
                <el-icon><component :is="player.isPlaying ? 'VideoPause' : 'VideoPlay'" /></el-icon>
                {{ player.isPlaying ? '暂停' : '播放' }}
              </el-button>
              <el-button size="small" round @click="player.next()" :disabled="!player.current">
                下一首<el-icon><DArrowRight /></el-icon>
              </el-button>
              <el-button size="small" round text @click="player.toggleExpanded()">收起</el-button>
            </div>
            <p class="expanded-hint">播放队列与进度会自动保存在本机，刷新页面后可继续播放。</p>
          </div>
        </div>
      </div>
    </transition>

    <!-- 吸底主条 -->
    <div class="player-bar">
      <div class="track">
        <div class="track-cover" role="button" tabindex="0" aria-label="展开播放器" @click="player.toggleExpanded()" @keydown.enter="player.toggleExpanded()" @keydown.space.prevent="player.toggleExpanded()">
          <img v-if="player.current" :src="fileUrl(player.current.coverUrl)" alt="当前播放作品封面" />
          <div v-else class="cover-fallback"><el-icon><Headset /></el-icon></div>
          <span v-if="player.buffering" class="loading-dot"></span>
        </div>
        <div class="track-meta">
          <div class="track-title text-ellipsis">{{ player.current?.title || '还没有播放中的作品' }}</div>
          <div class="track-author text-ellipsis">
            {{ player.current?.author || '从首页挑一首开始吧' }}
          </div>
        </div>
      </div>

      <div class="center">
        <div class="controls">
          <el-tooltip :content="modeLabel" placement="top">
            <button class="icon-btn mode-btn" type="button" aria-label="切换播放模式" @click="cycleMode">
              <el-icon><component :is="modeIcon" /></el-icon>
            </button>
          </el-tooltip>

          <button class="icon-btn" type="button" aria-label="上一首" :disabled="!player.current" @click="player.prev()">
            <el-icon><DArrowLeft /></el-icon>
          </button>

          <button class="play-btn" type="button" :aria-label="player.isPlaying ? '暂停' : '播放'" :disabled="!player.current" @click="player.toggle()">
            <el-icon v-if="player.isPlaying"><VideoPause /></el-icon>
            <el-icon v-else><VideoPlay /></el-icon>
          </button>

          <button class="icon-btn" type="button" aria-label="下一首" :disabled="!player.current" @click="player.next()">
            <el-icon><DArrowRight /></el-icon>
          </button>

          <el-dropdown trigger="click" @command="player.setRate">
            <button class="rate-btn" type="button">{{ player.rate }}x</button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item v-for="r in PLAY_RATES" :key="r" :command="r" :class="{ active: player.rate === r }">
                  {{ r }}x
                </el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </div>

        <div class="progress">
          <span class="time">{{ formatDuration(displayTime) }}</span>
          <el-slider
            :model-value="seeking ? seekValue : player.currentTime"
            :max="maxDuration"
            :show-tooltip="false"
            :disabled="!player.current"
            @input="onSeekInput"
            @change="onSeekCommit"
          />
          <span class="time">{{ formatDuration(maxDuration) }}</span>
        </div>
      </div>

      <div class="right">
        <div class="volume">
          <button class="icon-btn" type="button" aria-label="静音开关" @click="player.toggleMute()">
            <el-icon><component :is="volumeIcon" /></el-icon>
          </button>
          <el-slider
            :model-value="player.muted ? 0 : Math.round(player.volume * 100)"
            :max="100"
            :show-tooltip="false"
            class="volume-slider"
            @input="(v) => player.setVolume(v / 100)"
          />
        </div>

        <el-tooltip content="播放队列" placement="top">
          <button class="icon-btn queue-btn" type="button" @click="openQueue">
            <el-icon><List /></el-icon>
            <span v-if="player.queue.length" class="queue-badge">{{ player.queue.length }}</span>
          </button>
        </el-tooltip>

        <el-tooltip :content="player.expanded ? '收起播放器' : '展开播放器'" placement="top">
          <button class="icon-btn" type="button" @click="player.toggleExpanded()">
            <el-icon><component :is="player.expanded ? 'ArrowDownBold' : 'ArrowUpBold'" /></el-icon>
          </button>
        </el-tooltip>
      </div>
    </div>

    <!-- 队列抽屉 -->
    <el-drawer v-model="queueVisible" title="播放队列" direction="rtl" size="min(380px, 92vw)" append-to-body class="queue-drawer">
      <div class="queue-toolbar">
        <span class="muted">共 {{ player.queue.length }} 首 · 可拖拽调整顺序</span>
        <el-button text size="small" :disabled="!player.queue.length" @click="onClear">清空</el-button>
      </div>

      <div v-if="!player.queue.length" class="empty-block" style="padding: 40px 12px">
        <el-icon><Headset /></el-icon>
        <p>队列还是空的，去发现音乐吧</p>
      </div>

      <div v-else class="queue-list">
        <div
          v-for="(item, index) in player.queue"
          :key="item.demoId"
          class="queue-item"
          :class="{ active: index === player.currentIndex, unavailable: item.unavailable, dragging: dragIndex === index }"
          draggable="true"
          @dragstart="onDragStart(index)"
          @dragover.prevent
          @drop="onDrop(index)"
          @dragend="dragIndex = -1"
        >
          <span class="queue-index">
            <el-icon v-if="index === player.currentIndex && player.isPlaying" class="playing-icon"><VideoPlay /></el-icon>
            <template v-else>{{ index + 1 }}</template>
          </span>
          <img :src="fileUrl(item.coverUrl)" alt="当前播放作品封面" class="queue-cover" />
          <div class="queue-meta" @click="playAt(index)">
            <div class="text-ellipsis">{{ item.title }}</div>
            <small>{{ item.unavailable ? '作品已失效' : item.author }}</small>
          </div>
          <span class="queue-time">{{ formatDuration(item.duration) }}</span>
          <button class="icon-btn small" type="button" @click.stop="player.removeAt(index)">
            <el-icon><Close /></el-icon>
          </button>
        </div>
      </div>
    </el-drawer>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import { usePlayerStore } from '@/store/player';
import { formatDuration } from '@/utils/format';
import { fileUrl } from '@/utils/media';
import { PLAY_RATES } from '@/utils/constants';
import { getAvailability } from '@/api/demo';

const player = usePlayerStore();
const queueVisible = ref(false);
const dragIndex = ref(-1);

// 拖动时只更新本地显示，松手后再真正 seek，避免频繁跳转卡顿
const seeking = ref(false);
const seekValue = ref(0);
const displayTime = computed(() => (seeking.value ? seekValue.value : player.currentTime));

watch(
  () => player.currentTime,
  (value) => {
    if (!seeking.value) seekValue.value = value;
  }
);

const maxDuration = computed(() => Math.max(1, player.duration || player.current?.duration || 0));

const MODE_META = {
  sequence: { label: '顺序播放', icon: 'Sort' },
  single: { label: '单曲循环', icon: 'RefreshRight' },
  shuffle: { label: '随机播放', icon: 'Switch' },
};

const modeIcon = computed(() => MODE_META[player.mode]?.icon || 'Sort');
const modeLabel = computed(() => MODE_META[player.mode]?.label || '顺序播放');

const volumeIcon = computed(() => {
  if (player.muted || player.volume === 0) return 'Mute';
  if (player.volume < 0.5) return 'Microphone';
  return 'Headset';
});

function cycleMode() {
  const order = ['sequence', 'single', 'shuffle'];
  const next = order[(order.indexOf(player.mode) + 1) % order.length];
  player.setMode(next);
}

function onSeekInput(value) {
  seeking.value = true;
  seekValue.value = value;
}

function onSeekCommit(value) {
  seeking.value = false;
  player.seek(value);
}

function playAt(index) {
  const item = player.queue[index];
  if (!item) return;
  if (item.unavailable) return;
  player.playDemo(
    {
      demoId: item.demoId,
      title: item.title,
      coverUrl: item.coverUrl,
      audioUrl: item.audioUrl,
      duration: item.duration,
      author: { nickname: item.author, avatar: item.authorAvatar },
      reportable: item.reportable !== false,
    },
    { shareKey: item.shareKey }
  );
}

async function openQueue() {
  queueVisible.value = true;
  await player.refreshAvailability(getAvailability);
}

function onClear() {
  player.clearQueue();
}

function onDragStart(index) {
  dragIndex.value = index;
}

function onDrop(index) {
  if (dragIndex.value >= 0) player.moveItem(dragIndex.value, index);
  dragIndex.value = -1;
}
</script>

<style scoped>
.player-root {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 100;
  pointer-events: none;
}

.player-bar {
  pointer-events: auto;
  height: var(--player-height);
  display: grid;
  grid-template-columns: minmax(180px, 1fr) minmax(320px, 1.6fr) minmax(180px, 1fr);
  align-items: center;
  gap: 18px;
  padding: 0 22px;
  background: rgba(20, 19, 24, 0.94);
  border-top: 1px solid var(--yy-line);
  backdrop-filter: blur(18px);
}

.track {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.track-cover {
  position: relative;
  width: 54px;
  height: 54px;
  border-radius: 12px;
  overflow: hidden;
  flex-shrink: 0;
  cursor: pointer;
  background: #2a2730;
  box-shadow: 0 6px 16px rgba(0, 0, 0, 0.35);
}

.track-cover img,
.expanded-cover img,
.queue-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cover-fallback {
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
  color: var(--yy-text-3);
  font-size: 20px;
}

.loading-dot {
  position: absolute;
  right: 4px;
  bottom: 4px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--yy-primary);
  box-shadow: 0 0 0 3px rgba(108, 92, 231, 0.25);
}

.track-meta {
  min-width: 0;
}

.track-title {
  font-size: 13.5px;
  font-weight: 600;
}

.track-author {
  font-size: 11.5px;
  color: var(--yy-text-3);
  margin-top: 3px;
}

.center {
  min-width: 0;
}

.controls {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
}

.icon-btn {
  display: inline-grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: none;
  background: transparent;
  color: var(--yy-text-2);
  cursor: pointer;
  position: relative;
  transition: color 0.15s ease, background 0.15s ease;
}

.icon-btn:hover:not(:disabled) {
  color: var(--yy-text);
  background: rgba(255, 255, 255, 0.07);
}

.icon-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.icon-btn.small {
  width: 24px;
  height: 24px;
  font-size: 12px;
}

.mode-btn {
  color: var(--yy-primary);
}

.play-btn {
  width: 42px;
  height: 42px;
  border-radius: 50%;
  border: none;
  display: grid;
  place-items: center;
  font-size: 18px;
  color: #ffffff;
  background: linear-gradient(135deg, #8d80ee, #5b4bd6);
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(108, 92, 231, 0.35);
  transition: transform 0.15s ease;
}

.play-btn:hover:not(:disabled) {
  transform: scale(1.04);
}

.play-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.rate-btn {
  border: 1px solid var(--yy-line);
  background: transparent;
  color: var(--yy-text-2);
  border-radius: 999px;
  font-size: 11px;
  padding: 3px 8px;
  cursor: pointer;
}

.rate-btn:hover {
  color: var(--yy-text);
  border-color: var(--yy-line-strong);
}

.progress {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 2px;
}

.progress :deep(.el-slider) {
  flex: 1;
  --el-slider-height: 3px;
  --el-slider-button-size: 10px;
}

.progress :deep(.el-slider__runway) {
  background-color: rgba(255, 255, 255, 0.1);
}

.time {
  font-size: 10.5px;
  color: var(--yy-text-3);
  font-variant-numeric: tabular-nums;
  width: 36px;
  text-align: center;
}

.right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 10px;
}

.volume {
  display: flex;
  align-items: center;
  gap: 2px;
}

.volume-slider {
  width: 82px;
  --el-slider-height: 3px;
  --el-slider-button-size: 8px;
}

.queue-badge {
  position: absolute;
  top: -1px;
  right: -2px;
  min-width: 15px;
  height: 15px;
  padding: 0 3px;
  border-radius: 999px;
  background: var(--yy-primary);
  color: #ffffff;
  font-size: 9px;
  line-height: 15px;
  font-weight: 700;
}

.player-expanded {
  pointer-events: auto;
  position: fixed;
  left: 0;
  right: 0;
  bottom: var(--player-height);
  height: 232px;
  background: linear-gradient(180deg, rgba(28, 26, 33, 0.98), rgba(19, 18, 23, 0.99));
  border-top: 1px solid var(--yy-line);
  padding: 24px 40px;
}

.expanded-inner {
  max-width: 1100px;
  margin: 0 auto;
  display: flex;
  gap: 28px;
  align-items: center;
  height: 100%;
}

.expanded-cover {
  width: 170px;
  height: 170px;
  border-radius: 18px;
  overflow: hidden;
  flex-shrink: 0;
  background: #2a2730;
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
}

.expanded-meta {
  flex: 1;
  min-width: 0;
}

.eyebrow {
  font-size: 10px;
  letter-spacing: 2.5px;
  color: var(--yy-primary);
}

.expanded-meta h2 {
  margin: 6px 0 2px;
  font-size: 24px;
  font-weight: 600;
}

.author {
  margin: 0 0 14px;
  color: var(--yy-text-3);
  font-size: 13px;
}

.expanded-progress {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 11px;
  color: var(--yy-text-3);
}

.expanded-progress :deep(.el-slider) {
  flex: 1;
}

.expanded-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  flex-wrap: wrap;
}

.expanded-hint {
  margin: 12px 0 0;
  font-size: 11px;
  color: var(--yy-text-3);
}

.queue-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  font-size: 12px;
}

.queue-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.queue-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 8px;
  border-radius: 10px;
  cursor: grab;
  transition: background 0.15s ease;
}

.queue-item:hover {
  background: rgba(255, 255, 255, 0.045);
}

.queue-item.active {
  background: var(--yy-primary-soft);
}

.queue-item.unavailable {
  opacity: 0.45;
  filter: grayscale(1);
}

.queue-item.dragging {
  opacity: 0.4;
}

.queue-index {
  width: 18px;
  text-align: center;
  font-size: 11px;
  color: var(--yy-text-3);
  flex-shrink: 0;
}

.playing-icon {
  color: var(--yy-primary);
  font-size: 12px;
}

.queue-cover {
  width: 36px;
  height: 36px;
  border-radius: 8px;
  flex-shrink: 0;
}

.queue-meta {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  cursor: pointer;
}

.queue-meta small {
  color: var(--yy-text-3);
  font-size: 10.5px;
}

.queue-time {
  font-size: 10.5px;
  color: var(--yy-text-3);
}

.slide-up-enter-active,
.slide-up-leave-active {
  transition: transform 0.22s ease, opacity 0.22s ease;
}
.slide-up-enter-from,
.slide-up-leave-to {
  transform: translateY(16px);
  opacity: 0;
}

@media (max-width: 1100px) {
  .volume-slider {
    display: none;
  }
  .player-bar {
    grid-template-columns: minmax(150px, 1fr) minmax(280px, 1.8fr) auto;
    gap: 12px;
  }
}

@media (max-width: 760px) {
  .player-bar {
    grid-template-columns: minmax(0, 1fr) auto;
    grid-template-rows: auto auto;
    height: auto;
    padding: 8px 14px 10px;
    row-gap: 4px;
  }
  .track-cover {
    width: 44px;
    height: 44px;
  }
  .center {
    grid-column: 1 / -1;
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .controls {
    gap: 6px;
  }
  .play-btn {
    width: 46px;
    height: 46px;
    font-size: 19px;
  }
  .icon-btn {
    width: 44px;
    height: 44px;
  }
  .progress {
    flex: 1;
    margin-top: 0;
  }
  .time {
    display: none;
  }
  .volume {
    display: none;
  }
  .player-expanded {
    height: 200px;
    padding: 16px;
  }
  .expanded-cover {
    width: 110px;
    height: 110px;
  }
  .expanded-meta h2 {
    font-size: 18px;
  }
  .expanded-hint,
  .expanded-actions .el-button:nth-child(1),
  .expanded-actions .el-button:nth-child(3) {
    display: none;
  }
}
</style>
