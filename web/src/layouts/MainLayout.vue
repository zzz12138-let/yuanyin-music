<template>
  <div class="app-shell">
    <AppHeader />
    <main class="page-container">
      <router-view v-slot="{ Component }">
        <transition name="fade-slide" mode="out-in">
          <component :is="Component" />
        </transition>
      </router-view>
    </main>
    <MusicPlayer />
  </div>
</template>

<script setup>
import { onMounted } from 'vue';
import { usePlayerStore } from '@/store/player';
import AppHeader from '@/components/AppHeader.vue';
import MusicPlayer from '@/components/MusicPlayer.vue';

const player = usePlayerStore();
onMounted(() => player.restore());
</script>

<style scoped>
.app-shell {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.page-container {
  flex: 1;
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  padding: 28px 24px calc(var(--player-height, 80px) + 44px);
}

.fade-slide-enter-active,
.fade-slide-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}
.fade-slide-enter-from {
  opacity: 0;
  transform: translateY(8px);
}
.fade-slide-leave-to {
  opacity: 0;
}

@media (max-width: 767px) {
  .page-container {
    padding: 20px 14px calc(var(--player-height, 112px) + 28px);
  }
}
</style>
