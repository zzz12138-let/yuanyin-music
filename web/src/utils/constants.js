export const CATEGORIES = [
  { value: 0, label: '全部' },
  { value: 1, label: '完整作品' },
  { value: 2, label: '片段草稿' },
  { value: 3, label: '纯器乐' },
];

export const CATEGORY_MAP = {
  1: '完整作品',
  2: '片段草稿',
  3: '纯器乐',
};

export const PLAY_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

export const PLAY_MODES = [
  { value: 'sequence', label: '顺序播放', icon: 'Sort' },
  { value: 'single', label: '单曲循环', icon: 'RefreshRight' },
  { value: 'shuffle', label: '随机播放', icon: 'Switch' },
];

export const USER_STATUS = {
  0: { label: '正常', type: 'success' },
  1: { label: '禁言', type: 'warning' },
  2: { label: '封禁', type: 'danger' },
};

export const SHARE_EXPIRE_OPTIONS = [
  { value: 1, label: '1 天' },
  { value: 3, label: '3 天' },
  { value: 7, label: '7 天' },
  { value: 30, label: '30 天' },
  { value: 0, label: '永久' },
];

export const MAX_EDIT_COUNT = 3;
export const RECYCLE_DAYS = 30;
export const PLAY_REPORT_SECONDS = 8;
