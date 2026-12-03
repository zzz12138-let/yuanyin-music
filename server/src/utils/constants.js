/**
 * 全局业务常量。
 * 所有周期、阈值、限制值只允许在这里定义，业务代码必须引用本文件。
 */
const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

module.exports = {
  VERSION: '0.27.0',
  DAY_MS,
  MINUTE_MS,

  // 统一状态码
  HTTP_STATUS: {
    OK: 200,
    BAD_REQUEST: 400,
    UNAUTHORIZED: 401,
    FORBIDDEN: 403,
    NOT_FOUND: 404,
    CONFLICT: 409,
    TOO_MANY_REQUESTS: 429,
    SERVER_ERROR: 500,
    SERVICE_UNAVAILABLE: 503,
  },

  // 账号相关
  USER: {
    USERNAME_REGEX: /^[A-Za-z0-9_]{4,16}$/,
    PASSWORD_MIN: 8,
    PASSWORD_MAX: 20,
    NICKNAME_REGEX: /^[\u4e00-\u9fa5A-Za-z0-9_]{1,20}$/,
    NICKNAME_MIN: 1,
    NICKNAME_MAX: 20,
    NICKNAME_COOLDOWN_DAYS: 30,
    TAG_COOLDOWN_DAYS: 7,
    DELETE_COOLDOWN_DAYS: 30,
    BIO_MAX: 200,
    STATUS: { NORMAL: 0, MUTED: 1, BANNED: 2 },
    DELETE_STATUS: { NORMAL: 0, PENDING: 1, DELETED: 2 },
    DELETED_NICKNAME: '已注销用户',
  },

  // 密码强度与常见弱密码
  PASSWORD: {
    MIN: 8,
    MAX: 20,
    WEAK_LIST: [
      '123456', '12345678', '123456789', '1234567890', '11111111', '88888888',
      'password', 'password1', 'qwerty123', 'abc12345', 'admin123', 'iloveyou',
      'woaini1314', 'a1234567', '1qaz2wsx',
    ],
  },

  // 登录暴力破解防护
  LOGIN: {
    MAX_FAIL: 5,
    LOCK_MINUTES: 15,
    IP_WINDOW_MS: 10 * MINUTE_MS,
    IP_MAX_ATTEMPTS: 10,
  },

  // 全接口单用户限流
  USER_API_RATE: {
    WINDOW_MS: MINUTE_MS,
    MAX: 60,
  },

  // 上传配额（单用户单日）
  UPLOAD_QUOTA: {
    AUDIO_PER_DAY: 20,
    IMAGE_PER_DAY: 50,
  },

  // 播放量防刷（内存实现，单机有效；重启后计数清零）
  PLAY_ANTI_SPAM: {
    // 同一用户同一作品：60 秒内最多计数 1 次
    DEDUP_SECONDS: 60,
    // 同一用户同一作品：24 小时内最多计数 5 次
    DAILY_MAX: 5,
    DAILY_WINDOW_MS: DAY_MS,
    // 同一 IP：1 分钟内最多上报 200 次（仅作极端兜底，避免 NAT 共用出口误伤）
    IP_MAX: 200,
    IP_WINDOW_MS: MINUTE_MS,
  },

  // 兼容旧引用，值等于 PLAY_ANTI_SPAM.DEDUP_SECONDS
  PLAY_DEDUP_SECONDS: 60,

  // 媒体签名与缓存（受签名有效期约束）
  MEDIA: {
    TTL_SECONDS: 7 * 24 * 60 * 60,
    AUDIO_CACHE_SECONDS: 7 * 24 * 60 * 60,
    IMAGE_CACHE_SECONDS: 7 * 24 * 60 * 60,
  },

  // 封面缩略图
  THUMB: {
    SIZE: 200,
    QUALITY: 80,
  },

  // 验证码
  SMS: {
    EXPIRE_MINUTES: 3,
    RESEND_SECONDS: 60,
  },

  // 作品相关
  DEMO: {
    TITLE_MAX: 100,
    DESCRIPTION_MAX: 1000,
    LYRICS_MAX: 5000,
    MAX_EDIT_COUNT: 3,
    RECYCLE_DAYS: 30,
    PLAY_COUNT_THRESHOLD_SECONDS: 8,
    CATEGORY: { FULL: 1, DRAFT: 2, INSTRUMENTAL: 3 },
    CATEGORY_LABELS: { 1: '完整作品', 2: '片段草稿', 3: '纯器乐' },
    TAG_MAX_COUNT: 5,
    TAG_NAME_MAX: 10,
    PAGE_SIZE: 10,
    PAGE_SIZE_MAX: 50,
  },

  // 上传限制
  UPLOAD: {
    // 音频
    AUDIO_MAX_MB: 100,
    MP3_MAX_MB: 50,
    AUDIO_MAX_DURATION_SECONDS: 10 * 60,
    AUDIO_EXTS: ['mp3', 'wav', 'flac'],
    AUDIO_MIME: [
      'audio/mpeg',
      'audio/mp3',
      'audio/wav',
      'audio/x-wav',
      'audio/wave',
      'audio/flac',
      'audio/x-flac',
      'application/octet-stream',
    ],
    // 图片
    IMAGE_MAX_MB: 5,
    IMAGE_EXTS: ['jpg', 'jpeg', 'png'],
    IMAGE_MIME: ['image/jpeg', 'image/png'],
  },

  // 歌单相关
  PLAYLIST: {
    TITLE_MAX: 100,
    DESCRIPTION_MAX: 500,
    RECYCLE_DAYS: 30,
    PAGE_SIZE: 10,
  },

  // 分享链接有效期（天）
  SHARE: {
    EXPIRE_DAYS_OPTIONS: [1, 3, 7, 30],
    DEFAULT_EXPIRE_DAYS: 7,
  },

  // 限流：默认 1 分钟 5 次
  RATE_LIMIT: {
    WINDOW_MS: MINUTE_MS,
    MAX_REQUESTS: 5,
  },

  // ===== v0.20 社区社交层 =====
  SOCIAL: {
    COMMENT: {
      CONTENT_MAX: 500,
      REPLY_CONTENT_MAX: 300,
      PAGE_SIZE: 20,
      TARGET: { DEMO: 1, POST: 2, RECRUIT: 3 },
      SORT: { TIME: 'time', LIKE: 'like' },
    },
    FOLLOW: {
      PAGE_SIZE: 20,
    },
    MESSAGE: {
      CONTENT_MAX: 1000,
      RETAIN_DAYS: 30,
      PAGE_SIZE: 30,
      TYPE: { TEXT: 1, DEMO: 2, PLAYLIST: 3, COMMUNITY: 4, RECRUIT: 5 },
    },
    NOTIFICATION: {
      RETAIN_DAYS: 30,
      PAGE_SIZE: 20,
      TYPE: {
        COMMENT: 'comment',
        MENTION: 'mention',
        LIKE: 'like',
        FOLLOW: 'follow',
        MESSAGE: 'message',
        SYSTEM: 'system',
        RECRUIT: 'recruit',
        PENALTY: 'penalty',
        REPORT: 'report',
        CHALLENGE: 'challenge',
        GUESTBOOK: 'guestbook',
        QUIZ: 'quiz',
        RELAY: 'relay',
      },
    },
    COMMUNITY: {
      MAX_PER_USER: 2,
      NAME_MAX: 40,
      DESC_MAX: 300,
      ANNOUNCEMENT_MAX: 200,
      POST_MAX_IMAGES: 9,
      POST_EDIT_MINUTES: 3,
      PAGE_SIZE: 12,
      JOIN: { OPEN: 1, PASSWORD: 2, APPLY: 3 },
      ROLE: { OWNER: 1, ADMIN: 2, MEMBER: 3 },
      MEMBER_STATUS: { NORMAL: 1, BANNED: 2 },
      APPLY: { PENDING: 0, APPROVED: 1, REJECTED: 2 },
    },
    RECRUIT: {
      TITLE_MAX: 80,
      CONTENT_MAX: 5000,
      TAG_MAX: 8,
      STALE_DAYS: 30,
      PAGE_SIZE: 12,
      STATUS: { OPEN: 1, FULL: 2, FINISHED: 3 },
    },
    PENALTY: {
      LEVEL: { CONTENT: 1, WARNING: 2, MUTE: 3, BAN: 4 },
      MUTE_DAYS: [3, 7, 30],
    },
    REPORT_TARGET: { DEMO: 1, USER: 2, PLAYLIST: 3, COMMENT: 4, POST: 5, RECRUIT: 6 },
  },


  // ===== v0.25 创新优化专项 =====
  VERSION_MAX_PER_DEMO: 10,
  VERSION_NOTE_MAX: 100,
  GUESTBOOK_PAGE_SIZE: 20,
  GUESTBOOK_MAX_PAGE: 20,
  GUESTBOOK_CONTENT_MAX: 200,
  GUESTBOOK_INTERVAL_SEC: 60,
  NOTE_CONTENT_MAX: 500,
  NOTE_KEEP_DAYS: 30,
  TOOL_DAILY_LIMIT: 10,
  TAG_AGGREGATE_MIN_DEMOS: 3,
  TAG_AGGREGATE_PAGE_SIZE: 12,
  CHALLENGE_FEATURE_MAX: 10,
  CHALLENGE_ARCHIVE_DAYS: 30,
  CHALLENGE_NOTIFY_DAYS: 30,
  JOURNAL_CONTENT_MAX: 3000,
  JOURNAL_IMAGE_MAX: 3,
  IDEMPOTENT_WINDOW_SEC: 10,
  NOTICE_KEEP_DAYS: 30,
  METRICS_KEEP_DAYS: 90,

  // v0.27 答题 / 接力 / 大模型助手
  CREATOR_QUIZ_MAX: 5,
  CREATOR_QUIZ_QUESTION_MAX: 200,
  CREATOR_QUIZ_OPTION_MAX: 80,
  CHALLENGE_QUIZ_MAX: 10,
  RELAY_BARS_MAX: 20,
  RELAY_BARS_DEFAULT: 8,
  RELAY_ARCHIVE_DAYS: 7,
  RELAY_NOTE_MAX: 500,
  AI_DAILY_LIMIT_DEFAULT: 10,
  AI_TIMEOUT_MS: 25000,
  AI_CAPABILITIES: ['lyrics_polish', 'inspiration', 'copywriting', 'chords'],

  // 功能开关默认值；环境变量可用同名变量覆盖为 0/false 关闭
  FEATURE_FLAGS: {
    VERSION_HISTORY: true,
    GUESTBOOK: true,
    COLLECT_NOTE: true,
    TOOLBOX: true,
    CHALLENGE: true,
    TAG_AGGREGATE: true,
    JOURNAL: true,
    CREATOR_QUIZ: true,
    CHALLENGE_QUIZ: true,
    RELAY: true,
    AI_ASSISTANT: true,
    GUESS_NAME: true,
    GUESS_CATEGORY: true,
  },
};
