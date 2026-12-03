/**
 * 全局播放器状态：队列、播放模式、进度、持久化、8 秒播放上报。
 * 音频对象由 store 持有，切换路由不会中断播放。
 */
import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import { reportPlay } from '@/api/demo';
import { fileUrl } from '@/utils/media';
import { PLAY_REPORT_SECONDS } from '@/utils/constants';
import { ElMessage } from 'element-plus';

const STORAGE_KEY = 'yuanyin_player_v1';

function toQueueItem(demo, shareKey = null) {
  return {
    demoId: demo.demoId,
    title: demo.title,
    coverUrl: demo.coverUrl,
    audioUrl: demo.audioUrl,
    duration: Number(demo.duration) || 0,
    author: demo.author?.nickname || '未知创作者',
    authorAvatar: demo.author?.avatar || '',
    shareKey: shareKey || null,
    reportable: demo.reportable !== false,
    unavailable: false,
  };
}

export const usePlayerStore = defineStore('player', () => {
  const queue = ref([]);
  const currentIndex = ref(-1);
  const isPlaying = ref(false);
  const currentTime = ref(0);
  const duration = ref(0);
  const volume = ref(0.8);
  const muted = ref(false);
  const rate = ref(1);
  const mode = ref('sequence');
  const expanded = ref(false);
  const reported = ref(false);
  const buffering = ref(false);

  const current = computed(() => queue.value[currentIndex.value] || null);
  const hasQueue = computed(() => queue.value.length > 0);

  let audio = null;
  let pendingSeek = null;
  let persistTimer = null;
  // 累计「真实播放」的秒数，用于 8 秒播放上报（拖动进度条不会 mock 计算）
  let listenedSeconds = 0;
  let lastPosition = 0;
  let retryCount = 0;
  let fadeTimer = null;
  let fadeInPending = false;

  function resetListenProgress() {
    listenedSeconds = 0;
    lastPosition = 0;
  }

  function persist() {
    if (persistTimer) {
      clearTimeout(persistTimer);
      persistTimer = null;
    }
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          queue: queue.value,
          currentIndex: currentIndex.value,
          volume: volume.value,
          muted: muted.value,
          rate: rate.value,
          mode: mode.value,
          currentTime: currentTime.value,
        })
      );
    } catch {
      /* 隐私模式或超出配额时忽略 */
    }
  }

  function schedulePersist() {
    if (persistTimer) return;
    persistTimer = setTimeout(persist, 1500);
  }

  function restore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw);
      if (Array.isArray(data.queue)) {
        queue.value = data.queue.map((item) => ({ ...item, unavailable: false }));
      }
      if (Number.isInteger(data.currentIndex) && data.currentIndex >= 0 && data.currentIndex < queue.value.length) {
        currentIndex.value = data.currentIndex;
        currentTime.value = Number(data.currentTime) || 0;
        duration.value = queue.value[currentIndex.value]?.duration || 0;
      }
      if (Number.isFinite(data.volume)) volume.value = Math.min(1, Math.max(0, data.volume));
      muted.value = Boolean(data.muted);
      if (Number.isFinite(data.rate)) rate.value = data.rate;
      if (['sequence', 'single', 'shuffle'].includes(data.mode)) mode.value = data.mode;
    } catch {
      /* 数据损坏时忽略 */
    }
  }

  /** 切歌淡入，避免突然爆音 */
  function fadeTo(target, duration = 380) {
    if (!audio) return;
    clearInterval(fadeTimer);
    const start = audio.volume;
    const steps = 12;
    let step = 0;
    fadeTimer = setInterval(() => {
      step += 1;
      audio.volume = Math.max(0, Math.min(1, start + (target - start) * (step / steps)));
      if (step >= steps) {
        clearInterval(fadeTimer);
        audio.volume = Math.max(0, Math.min(1, target));
      }
    }, Math.max(16, duration / steps));
  }

  function applySettings() {
    if (!audio) return;
    audio.volume = volume.value;
    audio.muted = muted.value;
    audio.playbackRate = rate.value;
  }

  function ensureAudio() {
    if (audio) return audio;
    audio = new Audio();
    audio.preload = 'metadata';

    audio.addEventListener('loadedmetadata', () => {
      duration.value = Number.isFinite(audio.duration) ? audio.duration : current.value?.duration || 0;
      if (pendingSeek !== null) {
        try {
          audio.currentTime = Math.min(pendingSeek, Math.max(0, duration.value - 0.2));
        } catch {
          /* 元数据未就绪时忽略 */
        }
        pendingSeek = null;
      }
    });

    audio.addEventListener('timeupdate', () => {
      const position = audio.currentTime || 0;
      const delta = position - lastPosition;
      // 只累计连续的小幅前进，避免拖动进度条直接凑满 8 秒
      if (!audio.paused && delta > 0 && delta < 2) listenedSeconds += delta;
      lastPosition = position;
      currentTime.value = position;

      if (!reported.value && listenedSeconds >= PLAY_REPORT_SECONDS) {
        reported.value = true;
        const item = current.value;
        if (item && item.reportable !== false) reportPlay(item.demoId, item.shareKey).catch(() => {});
      }
      schedulePersist();
    });

    audio.addEventListener('play', () => {
      isPlaying.value = true;
    });
    audio.addEventListener('pause', () => {
      isPlaying.value = false;
    });
    audio.addEventListener('waiting', () => {
      buffering.value = true;
    });
    audio.addEventListener('playing', () => {
      buffering.value = false;
      if (fadeInPending) {
        fadeInPending = false;
        fadeTo(volume.value);
      }
    });
    audio.addEventListener('ended', () => {
      if (mode.value === 'single') {
        audio.currentTime = 0;
        reported.value = false;
        resetListenProgress();
        audio.play().catch(() => {});
        return;
      }
      next(true);
    });
    audio.addEventListener('error', () => {
      const item = current.value;
      if (!item) return;

      // 自动重试 2 次，仍失败再标记不可用并提示
      if (retryCount < 2) {
        retryCount += 1;
        buffering.value = true;
        const target = currentTime.value;
        window.setTimeout(() => {
          if (!current.value || current.value.demoId !== item.demoId) return;
          pendingSeek = target;
          audio.src = `${fileUrl(current.value.audioUrl)}&retry=${retryCount}`;
          applySettings();
          audio.load();
          if (isPlaying.value) audio.play().catch(() => {});
        }, 600);
        return;
      }

      item.unavailable = true;
      isPlaying.value = false;
      buffering.value = false;
      const nextIndex = queue.value.findIndex(
        (row, index) => index > currentIndex.value && !row.unavailable
      );
      if (nextIndex >= 0) {
        ElMessage.warning('当前作品加载失败，已为你切换下一首');
        jumpTo(nextIndex, true);
      } else {
        ElMessage.error('当前作品加载失败，队列里暂时没有下一首了');
      }
    });

    applySettings();
    return audio;
  }

  function loadCurrent(autoplay = true, startAt = 0) {
    const item = current.value;
    if (!item) return;
    ensureAudio();
    resetListenProgress();
    retryCount = 0;
    item.unavailable = false;
    pendingSeek = startAt;
    currentTime.value = startAt;
    buffering.value = true;
    audio.src = fileUrl(item.audioUrl);
    applySettings();
    // 新歌从 0 音量淡入
    fadeInPending = true;
    audio.volume = 0;
    if (autoplay) {
      audio.play().catch(() => {
        isPlaying.value = false;
        buffering.value = false;
      });
    } else {
      buffering.value = false;
    }
    persist();
  }

  function jumpTo(index, autoplay = true) {
    if (index < 0 || index >= queue.value.length) return;
    let target = index;
    while (target < queue.value.length && queue.value[target].unavailable) target += 1;
    if (target >= queue.value.length) return;
    currentIndex.value = target;
    reported.value = false;
    loadCurrent(autoplay);
  }

  /** 点击作品：追加到队列末尾并播放；已在队列中则跳转到该位置 */
  function playDemo(demo, options = {}) {
    if (!demo?.demoId) return;
    const item = toQueueItem(demo, options.shareKey);
    const index = queue.value.findIndex((i) => i.demoId === demo.demoId);

    if (index >= 0) {
      queue.value[index] = { ...queue.value[index], ...item, unavailable: false };
      if (index === currentIndex.value) {
        reported.value = false;
        if (!audio || !audio.src) {
          loadCurrent(true, 0);
        } else {
          resetListenProgress();
          try {
            audio.currentTime = 0;
          } catch {
            /* ignore */
          }
          applySettings();
          audio.play().catch(() => {});
        }
        return;
      }
      reported.value = false;
      jumpTo(index, true);
      return;
    }

    queue.value.push(item);
    reported.value = false;
    jumpTo(queue.value.length - 1, true);
  }

  /** 用一组作品替换队列（播放全部） */
  function playAll(list, options = {}) {
    if (!Array.isArray(list)) return;
    const available = list.filter((demo) => demo && demo.available !== false && demo.isAvailable !== false);
    if (!available.length) return;
    queue.value = available.map((demo) => toQueueItem(demo, options.shareKey));
    reported.value = false;
    jumpTo(0, true);
  }

  function toggle() {
    const item = current.value;
    if (!item) return;
    ensureAudio();
    if (!audio.src) {
      // 刷新页面后首次播放：从本地恢复的进度继续
      loadCurrent(true, currentTime.value > 0 ? currentTime.value : 0);
      return;
    }
    if (audio.paused) {
      applySettings();
      audio.play().catch(() => {});
    } else {
      audio.pause();
    }
  }

  function pause() {
    if (audio) audio.pause();
  }

  function seek(seconds) {
    const target = Math.max(0, Math.min(Number(seconds) || 0, duration.value || 0));
    currentTime.value = target;
    if (!audio || !audio.src) {
      pendingSeek = target;
      return;
    }
    try {
      audio.currentTime = target;
    } catch {
      pendingSeek = target;
    }
  }

  function next(auto = false) {
    if (!queue.value.length) return;
    if (mode.value === 'shuffle' && queue.value.length > 1) {
      let index = currentIndex.value;
      while (index === currentIndex.value) index = Math.floor(Math.random() * queue.value.length);
      jumpTo(index, true);
      return;
    }
    const nextIndex = currentIndex.value + 1;
    if (nextIndex >= queue.value.length) {
      if (auto) {
        // 顺序播放到队尾后停止
        isPlaying.value = false;
        if (audio) audio.pause();
        return;
      }
      jumpTo(0, true);
      return;
    }
    jumpTo(nextIndex, true);
  }

  function prev() {
    if (!queue.value.length) return;
    const prevIndex = currentIndex.value - 1;
    jumpTo(prevIndex < 0 ? queue.value.length - 1 : prevIndex, true);
  }

  function removeAt(index) {
    if (index < 0 || index >= queue.value.length) return;
    const currentId = current.value?.demoId;
    const removingCurrent = index === currentIndex.value;
    queue.value.splice(index, 1);

    if (!queue.value.length) {
      if (audio) audio.pause();
      currentIndex.value = -1;
      currentTime.value = 0;
      duration.value = 0;
      isPlaying.value = false;
      persist();
      return;
    }

    if (removingCurrent) {
      const target = Math.min(index, queue.value.length - 1);
      jumpTo(target, isPlaying.value);
    } else if (currentId) {
      currentIndex.value = queue.value.findIndex((i) => i.demoId === currentId);
    }
    persist();
  }

  function clearQueue() {
    if (audio) {
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    queue.value = [];
    currentIndex.value = -1;
    currentTime.value = 0;
    duration.value = 0;
    isPlaying.value = false;
    reported.value = false;
    persist();
  }

  function moveItem(from, to) {
    if (from === to || from < 0 || to < 0 || from >= queue.value.length || to >= queue.value.length) return;
    const currentId = current.value?.demoId;
    const list = [...queue.value];
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    queue.value = list;
    if (currentId) {
      const idx = list.findIndex((i) => i.demoId === currentId);
      if (idx >= 0) currentIndex.value = idx;
    }
    persist();
  }

  function setVolume(value) {
    volume.value = Math.min(1, Math.max(0, Number(value) || 0));
    if (volume.value > 0) muted.value = false;
    clearInterval(fadeTimer);
    fadeInPending = false;
    applySettings();
    persist();
  }

  function toggleMute() {
    muted.value = !muted.value;
    applySettings();
    persist();
  }

  function setRate(value) {
    rate.value = Number(value) || 1;
    applySettings();
    persist();
  }

  function setMode(value) {
    if (['sequence', 'single', 'shuffle'].includes(value)) {
      mode.value = value;
      persist();
    }
  }

  /** 刷新队列中作品的可用状态（打开队列面板时调用） */
  async function refreshAvailability(fetcher) {
    if (!queue.value.length) return;
    try {
      const map = await fetcher(queue.value.map((i) => i.demoId));
      queue.value = queue.value.map((item) => ({
        ...item,
        unavailable: map[item.demoId] === false,
      }));
    } catch {
      /* 状态刷新失败不影响播放 */
    }
  }

  function toggleExpanded() {
    expanded.value = !expanded.value;
  }

  return {
    queue,
    currentIndex,
    isPlaying,
    currentTime,
    duration,
    volume,
    muted,
    rate,
    mode,
    expanded,
    reported,
    buffering,
    current,
    hasQueue,
    restore,
    playDemo,
    playAll,
    toggle,
    pause,
    seek,
    next,
    prev,
    removeAt,
    clearQueue,
    moveItem,
    setVolume,
    toggleMute,
    setRate,
    setMode,
    refreshAvailability,
    toggleExpanded,
    persist,
  };
});
