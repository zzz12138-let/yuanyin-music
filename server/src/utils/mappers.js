/**
 * 数据库行 -> 前端 DTO。
 * 统一 camelCase、ISO 8601 时间、签名媒体地址。
 */
const { DEMO, USER } = require('./constants');
const { recycleText, recycleDaysLeft } = require('./time');
const { toIso } = require('./datetime');
const { signMediaUrl } = require('./mediaSign');

const DEFAULT_COVER = '/uploads/cover/playlist-default.png';

function mapUser(row) {
  if (!row) return null;
  const deleted = row.delete_status === USER.DELETE_STATUS.DELETED;
  return {
    userId: row.user_id,
    username: row.username,
    nickname: deleted ? USER.DELETED_NICKNAME : row.nickname,
    phone: row.phone,
    avatar: signMediaUrl(deleted ? '/uploads/avatar/default.png' : row.avatar),
    bio: deleted ? null : row.bio,
    status: row.status,
    isAdmin: row.is_admin === 1,
    allowQuiz: row.allow_quiz === undefined ? true : Number(row.allow_quiz) === 1,
    quizNotify: row.quiz_notify === undefined ? true : Number(row.quiz_notify) === 1,
    guestbookEnabled: row.guestbook_enabled === undefined ? true : Number(row.guestbook_enabled) === 1,
    deleteStatus: row.delete_status,
    deleteTime: toIso(row.delete_time),
    nicknameModifyTime: toIso(row.nickname_modify_time),
    createdAt: toIso(row.created_at),
  };
}

function mapDemo(row) {
  if (!row) return null;
  const deleted = row.is_deleted === 1;
  return {
    demoId: row.demo_id,
    userId: row.user_id,
    title: row.title,
    description: row.description,
    lyrics: row.lyrics,
    category: row.category,
    categoryLabel: DEMO.CATEGORY_LABELS[row.category] || '未分类',
    coverUrl: signMediaUrl(row.cover_url || DEFAULT_COVER),
    coverThumbUrl: signMediaUrl(row.cover_thumb_url || row.cover_url || DEFAULT_COVER),
    audioUrl: signMediaUrl(row.current_audio_url || row.audio_url),
    duration: row.current_duration || row.duration,
    fileSize: row.file_size,
    playCount: row.play_count,
    likeCount: row.like_count,
    collectCount: row.collect_count,
    isPublic: row.is_public === 1,
    allowDownload: row.allow_download === 1,
    editCount: row.edit_count,
    currentVersion: row.current_version || 1,
    editLeft: Math.max(0, DEMO.MAX_EDIT_COUNT - row.edit_count),
    isDeleted: deleted,
    isAvailable: row.is_available === undefined ? !deleted && row.is_public === 1 : row.is_available === 1,
    isOwner: row.is_owner === 1,
    isFeatured: row.is_featured === 1,
    featuredAt: toIso(row.featured_at),
    deleteTime: toIso(row.delete_time),
    recycleDaysLeft: deleted ? recycleDaysLeft(row.delete_time, DEMO.RECYCLE_DAYS) : null,
    recycleText: deleted ? recycleText(row.delete_time, DEMO.RECYCLE_DAYS) : '',
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    author: row.author_nickname
      ? { userId: row.user_id, nickname: row.author_nickname, avatar: signMediaUrl(row.author_avatar), banned: Number(row.author_status) === 2 }
      : undefined,
    tags: row.tags || [],
  };
}

function mapPlaylist(row) {
  if (!row) return null;
  return {
    playlistId: row.playlist_id,
    userId: row.user_id,
    title: row.title,
    description: row.description,
    coverUrl: signMediaUrl(row.cover_url || DEFAULT_COVER),
    coverThumbUrl: signMediaUrl(row.cover_thumb_url || row.cover_url || DEFAULT_COVER),
    isPublic: row.is_public === 1,
    collectCount: row.collect_count,
    itemCount: row.item_count !== undefined ? Number(row.item_count) : undefined,
    isDeleted: row.is_deleted === 1,
    deleteTime: toIso(row.delete_time),
    createdAt: toIso(row.created_at),
    author: row.author_nickname
      ? { userId: row.user_id, nickname: row.author_nickname, avatar: signMediaUrl(row.author_avatar), banned: Number(row.author_status) === 2 }
      : undefined,
  };
}

function mapPlaylistItem(row) {
  return {
    sort: row.sort,
    addedAt: toIso(row.added_at),
    demoId: row.demo_id,
    title: row.title,
    category: row.category,
    categoryLabel: DEMO.CATEGORY_LABELS[row.category] || '未分类',
    coverUrl: signMediaUrl(row.cover_url || DEFAULT_COVER),
    coverThumbUrl: signMediaUrl(row.cover_thumb_url || row.cover_url || DEFAULT_COVER),
    audioUrl: signMediaUrl(row.audio_url),
    duration: row.duration,
    playCount: row.play_count,
    collectCount: row.collect_count,
    isPublic: row.is_public === 1,
    isDeleted: row.is_deleted === 1,
    isAvailable: row.is_available === 1,
    author: { userId: row.user_id, nickname: row.author_nickname, avatar: signMediaUrl(row.author_avatar) },
  };
}

module.exports = { mapUser, mapDemo, mapPlaylist, mapPlaylistItem, DEFAULT_COVER };
