<template>
  <el-button
    v-if="!isSelf"
    :size="size"
    :type="following ? 'default' : 'primary'"
    :plain="following"
    :loading="loading"
    round
    @click.stop="toggle"
  >
    {{ following ? '已关注' : '关注' }}
  </el-button>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { ElMessage } from 'element-plus';
import { followUser, getFollowStatus, unfollowUser } from '@/api/social';
import { useAuthStore } from '@/store/auth';

const props = defineProps({
  userId: { type: [Number, String], required: true },
  size: { type: String, default: 'default' },
});
const emit = defineEmits(['change']);
const auth = useAuthStore();
const following = ref(false);
const loading = ref(false);

const isSelf = computed(() => Number(auth.user?.userId) === Number(props.userId));

async function load() {
  if (isSelf.value) return;
  try {
    const data = await getFollowStatus(props.userId);
    following.value = data.following;
  } catch {
    following.value = false;
  }
}

async function toggle() {
  loading.value = true;
  try {
    if (following.value) await unfollowUser(props.userId);
    else await followUser(props.userId);
    following.value = !following.value;
    emit('change', following.value);
    ElMessage.success(following.value ? '已关注' : '已取消关注');
  } catch {
    /* 已提示 */
  } finally {
    loading.value = false;
  }
}

onMounted(load);
watch(() => props.userId, load);
</script>
