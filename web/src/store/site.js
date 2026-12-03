import { defineStore } from 'pinia';
import { ref } from 'vue';
import { getSiteStatus } from '@/api/site';

/** 站点级状态：维护模式与公告。 */
export const useSiteStore = defineStore('site', () => {
  const maintenance = ref(false);
  const notice = ref('');
  const features = ref({ VERSION_HISTORY: true, GUESTBOOK: true, COLLECT_NOTE: true, TOOLBOX: true, CHALLENGE: true, TAG_AGGREGATE: true, JOURNAL: true, CREATOR_QUIZ: true, CHALLENGE_QUIZ: true, RELAY: true, AI_ASSISTANT: true, GUESS_NAME: true, GUESS_CATEGORY: true });
  const ai = ref({ enabled: false, configured: false, dailyLimit: 10, remaining: 0 });
  const settings = ref({ publishEnabled: true, registerEnabled: true, interactionEnabled: true });
  const checked = ref(false);

  async function check() {
    try {
      const data = await getSiteStatus();
      maintenance.value = Boolean(data.maintenance);
      notice.value = data.notice || '';
      if (data.features) features.value = { ...features.value, ...data.features };
      if (data.ai) ai.value = { ...ai.value, ...data.ai };
      if (data.settings) settings.value = { ...settings.value, ...data.settings };
    } catch {
      /* 状态获取失败不阻塞页面 */
    } finally {
      checked.value = true;
    }
  }

  function show(text = '') {
    maintenance.value = true;
    if (text) notice.value = text;
  }

  return { maintenance, notice, features, ai, settings, checked, check, show };
});
