import { uploadPresigned } from '@vercel/blob/client';
import { apiFetch, getAuthToken } from '../services/authTokenStore';
import { realtimeClient } from '../services/realtimeClient';
import type {
  UserProfile,
  Post,
  Comment,
  Reel,
  Conversation,
  ChatMessage,
  AppNotification,
  UserRole,
  UserStatus,
  Story,
  StoryViewer,
  Annonce,
  FriendRequest,
  ReactionType,
} from './types';

export type Unsubscribe = () => void;

interface BlobStatusResponse {
  configured: boolean;
  mode: 'oidc' | 'token' | 'local';
  directUpload: boolean;
  backendUpload?: boolean;
  maxUploadBytes?: number;
  storeName?: string;
}

let cachedBlobStatus: { value: BlobStatusResponse; fetchedAt: number } | null = null;

async function fetchBlobStatus(): Promise<BlobStatusResponse> {
  const now = Date.now();
  if (cachedBlobStatus && now - cachedBlobStatus.fetchedAt < 30_000) {
    return cachedBlobStatus.value;
  }
  try {
    const status = await apiFetch<BlobStatusResponse>('/api/blob/status');
    cachedBlobStatus = { value: status, fetchedAt: now };
    return status;
  } catch {
    return { configured: false, mode: 'local', directUpload: false, backendUpload: true };
  }
}

// ================= MEDIA UTILITIES & UPLOAD =================

export function compressImageFile(file: File, maxWidth = 1080, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(event.target?.result as string);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.onerror = () => resolve(event.target?.result as string);
      img.src = event.target?.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function compressImageToFile(file: File, maxWidth = 1080, quality = 0.82): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') {
    return Promise.resolve(file);
  }
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
            resolve(new File([blob], `${baseName}.jpg`, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          quality
        );
      };
      img.onerror = () => resolve(file);
      img.src = event.target?.result as string;
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

export function readMediaFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function getExtensionForFile(file: File): string {
  const mimeMap: Record<string, string> = {
    'image/jpeg': 'jpg',
    'image/jpg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp',
    'image/gif': 'gif',
    'video/mp4': 'mp4',
    'video/webm': 'webm',
    'video/quicktime': 'mov',
  };
  if (file.type && mimeMap[file.type.toLowerCase()]) {
    return mimeMap[file.type.toLowerCase()];
  }
  const extMatch = /\.([a-zA-Z0-9]{2,5})$/.exec(file.name);
  return extMatch ? extMatch[1].toLowerCase() : 'bin';
}

function generateBlobPathname(file: File): string {
  const ext = getExtensionForFile(file);
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  return `agoralink/${id}.${ext}`;
}

export async function uploadDataUrl(
  dataUrl: string,
  fileName?: string
): Promise<{ url: string; proxyUrl?: string; pathname?: string; mediaType: 'image' | 'video'; fileName: string }> {
  return apiFetch('/api/media/upload', {
    method: 'POST',
    body: JSON.stringify({ dataUrl, fileName }),
  });
}

async function uploadRawFileViaBackend(
  file: File,
  token: string,
  contentType: string
): Promise<{ url: string; proxyUrl?: string; pathname?: string; mediaType: 'image' | 'video'; fileName: string }> {
  const response = await fetch('/api/media/upload-file', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': contentType,
      'X-File-Name': encodeURIComponent(file.name || 'media'),
    },
    body: file,
  });

  const text = await response.text();
  let data: any = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!response.ok) {
    throw new Error(data?.error || `Erreur lors du téléversement (${response.status}).`);
  }

  return data;
}

export async function uploadMediaFile(
  file: File
): Promise<{ url: string; proxyUrl?: string; pathname?: string; mediaType: 'image' | 'video'; fileName: string }> {
  const isImage = file.type.startsWith('image/');
  const isVideo = file.type.startsWith('video/');
  if (!isImage && !isVideo) {
    throw new Error('Format non supporté. Choisissez une image (JPG, PNG, WebP, GIF) ou une vidéo (MP4, WebM, MOV).');
  }

  const maxBytes = 50 * 1024 * 1024;
  if (file.size > maxBytes) {
    throw new Error('Fichier trop volumineux (maximum 50 Mo).');
  }

  const token = getAuthToken();
  if (!token) {
    throw new Error('Veuillez vous connecter pour téléverser un fichier.');
  }

  const preparedFile = isImage ? await compressImageToFile(file, 1080, 0.82) : file;
  const contentType = preparedFile.type || (isVideo ? 'video/mp4' : 'image/jpeg');
  const status = await fetchBlobStatus();

  // Direct client-to-Vercel-Blob upload ONLY when OIDC presigned flow is active (no static token ever leaves the server)
  if (status.mode === 'oidc' && status.directUpload) {
    const pathname = generateBlobPathname(preparedFile);
    const multipart = preparedFile.size > 4.5 * 1024 * 1024;
    return await uploadPresigned(pathname, preparedFile, {
      access: 'public',
      handleUploadUrl: '/api/blob/upload',
      headers: {
        Authorization: `Bearer ${token}`,
      },
      contentType,
      multipart,
    }).then((result) => ({
      url: result.url,
      proxyUrl: `/api/media/file/${result.pathname}`,
      pathname: result.pathname,
      mediaType: isVideo ? ('video' as const) : ('image' as const),
      fileName: preparedFile.name || file.name,
    }));
  }

  // Primary secure backend upload (uses server-side BLOB_READ_WRITE_TOKEN or OIDC or local /uploads)
  return uploadRawFileViaBackend(preparedFile, token, contentType);
}

export async function listUploadedMediaFiles(): Promise<{
  files: Array<{ pathname: string; url: string; proxyUrl: string; size: number; uploadedAt: string }>;
  hasMore: boolean;
}> {
  return apiFetch('/api/media/files');
}

// ================= USER OPERATIONS =================

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const res = await apiFetch<{ user: UserProfile }>(`/api/users/${encodeURIComponent(uid)}`);
    return res.user;
  } catch {
    return null;
  }
}

export async function syncUserProfile(_profile: UserProfile): Promise<void> {
  // Handled server-side via /api/auth/*
}

export async function updateUserProfile(_uid: string, updates: Partial<UserProfile>): Promise<void> {
  const cleanUpdates = { ...updates };
  if (cleanUpdates.photoURL && cleanUpdates.photoURL.startsWith('data:')) {
    const uploaded = await uploadDataUrl(cleanUpdates.photoURL, 'avatar.jpg');
    cleanUpdates.photoURL = uploaded.url;
  }
  if (cleanUpdates.coverURL && cleanUpdates.coverURL.startsWith('data:')) {
    const uploaded = await uploadDataUrl(cleanUpdates.coverURL, 'cover.jpg');
    cleanUpdates.coverURL = uploaded.url;
  }
  await apiFetch('/api/users/me', {
    method: 'PATCH',
    body: JSON.stringify(cleanUpdates),
  });
}

export function subscribeToUsers(callback: (users: UserProfile[]) => void): Unsubscribe {
  let active = true;
  let cached: UserProfile[] = [];

  const load = async () => {
    try {
      const res = await apiFetch<{ users: UserProfile[] }>('/api/users');
      if (active) {
        cached = res.users || [];
        callback(cached);
      }
    } catch {
      // ignore transient
    }
  };

  load();

  const u1 = realtimeClient.subscribe('user:updated', () => load());
  const u2 = realtimeClient.subscribe('presence:update', (ev: any) => {
    if (!active) return;
    cached = cached.map((u) =>
      u.uid === ev.userId ? { ...u, isOnline: ev.isOnline, lastSeenAt: ev.lastSeenAt } : u
    );
    callback(cached);
  });
  const u3 = realtimeClient.subscribe('sync:tick', () => load());

  return () => {
    active = false;
    u1();
    u2();
    u3();
  };
}

export async function adminUpdateUserRole(uid: string, role: UserRole): Promise<void> {
  await apiFetch(`/api/admin/users/${encodeURIComponent(uid)}/role`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  });
}

export async function adminUpdateUserStatus(uid: string, status: UserStatus): Promise<void> {
  await apiFetch(`/api/admin/users/${encodeURIComponent(uid)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

// ================= BLOCKING =================

export async function getBlockedUsers(): Promise<{ blockedByMe: string[]; blockedMe: string[] }> {
  if (!getAuthToken()) return { blockedByMe: [], blockedMe: [] };
  return apiFetch('/api/blocks');
}

export async function blockUser(targetUid: string): Promise<void> {
  await apiFetch(`/api/blocks/${encodeURIComponent(targetUid)}`, { method: 'POST' });
}

export async function unblockUser(targetUid: string): Promise<void> {
  await apiFetch(`/api/blocks/${encodeURIComponent(targetUid)}`, { method: 'DELETE' });
}

// ================= PUBLICATION OPERATIONS =================

export function subscribeToPublications(callback: (posts: Post[]) => void): Unsubscribe {
  let active = true;
  let cached: Post[] = [];

  const load = async () => {
    try {
      const res = await apiFetch<{ posts: Post[] }>('/api/posts');
      if (active) {
        cached = res.posts || [];
        callback(cached);
      }
    } catch {
      // ignore transient
    }
  };

  load();

  const u1 = realtimeClient.subscribe('post:created', (ev: any) => {
    if (!active || !ev.post) return;
    if (!cached.some((p) => p.id === ev.post.id)) {
      cached = [ev.post, ...cached];
      callback(cached);
    }
  });
  const u2 = realtimeClient.subscribe('post:updated', (ev: any) => {
    if (!active || !ev.post) return;
    const exists = cached.some((p) => p.id === ev.post.id);
    cached = exists ? cached.map((p) => (p.id === ev.post.id ? ev.post : p)) : [ev.post, ...cached];
    callback(cached);
  });
  const u3 = realtimeClient.subscribe('post:deleted', (ev: any) => {
    if (!active || !ev.postId) return;
    cached = cached.filter((p) => p.id !== ev.postId);
    callback(cached);
  });
  const u4 = realtimeClient.subscribe('block:updated', () => load());
  const u5 = realtimeClient.subscribe('friends:updated', () => load());
  const u6 = realtimeClient.subscribe('sync:tick', () => load());

  return () => {
    active = false;
    u1();
    u2();
    u3();
    u4();
    u5();
    u6();
  };
}

export async function createPublication(
  post: Omit<Post, 'id' | 'likesCount' | 'commentsCount' | 'sharesCount' | 'isFlagged' | 'createdAt'>
): Promise<string> {
  let finalMediaUrl = post.mediaUrl;
  let finalMediaType = post.mediaType;

  if (finalMediaUrl && finalMediaUrl.startsWith('data:')) {
    const uploaded = await apiFetch<{ url: string; mediaType: 'image' | 'video' }>('/api/media/upload', {
      method: 'POST',
      body: JSON.stringify({ dataUrl: finalMediaUrl }),
    });
    finalMediaUrl = uploaded.url;
    finalMediaType = uploaded.mediaType;
  }

  const res = await apiFetch<{ post: Post }>('/api/posts', {
    method: 'POST',
    body: JSON.stringify({
      content: post.content,
      mediaUrl: finalMediaUrl,
      mediaType: finalMediaType,
      bgGradient: post.bgGradient,
      privacy: post.privacy || 'public',
      isAnnouncement: post.isAnnouncement,
      announcementPriority: post.announcementPriority,
      tags: post.tags,
    }),
  });
  return res.post.id;
}

export async function deletePublication(postId: string, _authorId?: string): Promise<void> {
  await apiFetch(`/api/posts/${encodeURIComponent(postId)}`, { method: 'DELETE' });
}

export async function editPublication(
  postId: string,
  updates: Partial<Pick<Post, 'content' | 'mediaUrl' | 'mediaType' | 'bgGradient' | 'privacy' | 'tags'>>
): Promise<void> {
  const cleanUpdates = { ...updates };
  if (cleanUpdates.mediaUrl && cleanUpdates.mediaUrl.startsWith('data:')) {
    const uploaded = await uploadDataUrl(cleanUpdates.mediaUrl);
    cleanUpdates.mediaUrl = uploaded.url;
    cleanUpdates.mediaType = uploaded.mediaType;
  }
  await apiFetch(`/api/posts/${encodeURIComponent(postId)}`, {
    method: 'PATCH',
    body: JSON.stringify(cleanUpdates),
  });
}

export async function flagPublication(postId: string, isFlagged: boolean, reason?: string): Promise<void> {
  await apiFetch(`/api/posts/${encodeURIComponent(postId)}/flag`, {
    method: 'POST',
    body: JSON.stringify({ isFlagged, reason }),
  });
}

export async function togglePostReaction(
  postId: string,
  _userProfile: UserProfile,
  reactionType: ReactionType
): Promise<void> {
  await apiFetch(`/api/posts/${encodeURIComponent(postId)}/react`, {
    method: 'POST',
    body: JSON.stringify({ type: reactionType }),
  });
}

export async function sharePostToFeed(
  _author: UserProfile,
  originalPost: Post,
  captionText?: string
): Promise<string> {
  const res = await apiFetch<{ post: Post }>(`/api/posts/${encodeURIComponent(originalPost.id)}/share`, {
    method: 'POST',
    body: JSON.stringify({ captionText }),
  });
  return res.post.id;
}

export function subscribeToComments(postId: string, callback: (comments: Comment[]) => void): Unsubscribe {
  let active = true;
  let cached: Comment[] = [];

  const load = async () => {
    try {
      const res = await apiFetch<{ comments: Comment[] }>(`/api/comments/${encodeURIComponent(postId)}`);
      if (active) {
        cached = res.comments || [];
        callback(cached);
      }
    } catch {
      // ignore
    }
  };

  load();

  const u1 = realtimeClient.subscribe('comment:created', (ev: any) => {
    if (!active || ev.targetId !== postId || !ev.comment) return;
    if (!cached.some((c) => c.id === ev.comment.id)) {
      cached = [...cached, ev.comment];
      callback(cached);
    }
  });
  const u2 = realtimeClient.subscribe('comment:updated', (ev: any) => {
    if (!active || !ev.comment) return;
    cached = cached.map((c) =>
      c.id === ev.comment.id ? { ...c, likesCount: ev.comment.likesCount, likedBy: ev.comment.likedBy } : c
    );
    callback(cached);
  });
  const u3 = realtimeClient.subscribe('sync:tick', () => load());

  return () => {
    active = false;
    u1();
    u2();
    u3();
  };
}

export async function addComment(postId: string, commentData: Omit<Comment, 'id' | 'createdAt'>): Promise<string> {
  const res = await apiFetch<{ comment: Comment }>(`/api/comments/${encodeURIComponent(postId)}`, {
    method: 'POST',
    body: JSON.stringify({ content: commentData.content, targetType: 'post' }),
  });
  return res.comment.id;
}

export async function addCommentReply(
  postId: string,
  parentCommentId: string,
  replyData: Omit<Comment, 'id' | 'createdAt'>
): Promise<string> {
  const res = await apiFetch<{ comment: Comment }>(`/api/comments/${encodeURIComponent(postId)}`, {
    method: 'POST',
    body: JSON.stringify({
      content: replyData.content,
      targetType: 'post',
      parentCommentId,
    }),
  });
  return res.comment.id;
}

export async function likeComment(
  _postId: string,
  commentId: string,
  _userId: string,
  _currentlyLiked: boolean
): Promise<void> {
  await apiFetch(`/api/comments/item/${encodeURIComponent(commentId)}/like`, {
    method: 'POST',
  });
}

// ================= REELS OPERATIONS =================

export function subscribeToReels(callback: (reels: Reel[]) => void): Unsubscribe {
  let active = true;
  const load = async () => {
    try {
      const res = await apiFetch<{ reels: Reel[] }>('/api/reels');
      if (active) callback(res.reels || []);
    } catch {
      // ignore
    }
  };
  load();
  const u1 = realtimeClient.subscribe('reel:updated', () => load());
  const u2 = realtimeClient.subscribe('sync:tick', () => load());
  return () => {
    active = false;
    u1();
    u2();
  };
}

export async function createReel(
  reel: Omit<Reel, 'id' | 'likesCount' | 'commentsCount' | 'sharesCount' | 'isFlagged' | 'createdAt'>
): Promise<string> {
  let finalVideoUrl = reel.videoUrl;
  if (finalVideoUrl.startsWith('data:')) {
    const uploaded = await apiFetch<{ url: string }>('/api/media/upload', {
      method: 'POST',
      body: JSON.stringify({ dataUrl: finalVideoUrl }),
    });
    finalVideoUrl = uploaded.url;
  }
  const res = await apiFetch<{ reel: Reel }>('/api/reels', {
    method: 'POST',
    body: JSON.stringify({
      videoUrl: finalVideoUrl,
      title: reel.title,
      caption: reel.caption,
      soundTitle: reel.soundTitle,
    }),
  });
  return res.reel.id;
}

export async function deleteReel(reelId: string, _authorId?: string): Promise<void> {
  await apiFetch(`/api/reels/${encodeURIComponent(reelId)}`, { method: 'DELETE' });
}

export async function toggleLikeReel(reelId: string, _userId: string, _isCurrentlyLiked: boolean): Promise<void> {
  await apiFetch(`/api/reels/${encodeURIComponent(reelId)}/like`, { method: 'POST' });
}

export function subscribeToReelLikes(reelId: string, _userId: string, callback: (liked: boolean) => void): Unsubscribe {
  let active = true;
  const load = async () => {
    if (!getAuthToken()) return callback(false);
    try {
      const res = await apiFetch<{ liked: boolean }>(`/api/reels/${encodeURIComponent(reelId)}/liked`);
      if (active) callback(res.liked);
    } catch {
      // ignore
    }
  };
  load();
  const u1 = realtimeClient.subscribe('reel:updated', () => load());
  return () => {
    active = false;
    u1();
  };
}

export function subscribeToReelComments(reelId: string, callback: (comments: Comment[]) => void): Unsubscribe {
  return subscribeToComments(reelId, callback);
}

export async function addReelComment(reelId: string, commentData: Omit<Comment, 'id' | 'createdAt'>): Promise<string> {
  const res = await apiFetch<{ comment: Comment }>(`/api/comments/${encodeURIComponent(reelId)}`, {
    method: 'POST',
    body: JSON.stringify({ content: commentData.content, targetType: 'reel' }),
  });
  return res.comment.id;
}

// ================= FAVORITES =================

export function subscribeToFavorites(userId: string, callback: (favorites: string[]) => void): Unsubscribe {
  let active = true;
  const load = async () => {
    if (!userId || !getAuthToken()) return callback([]);
    try {
      const res = await apiFetch<{ favorites: string[] }>('/api/favorites');
      if (active) callback(res.favorites || []);
    } catch {
      // ignore
    }
  };
  load();
  const u1 = realtimeClient.subscribe('sync:tick', () => load());
  return () => {
    active = false;
    u1();
  };
}

export async function toggleFavorite(_userId: string, postId: string, _isFavorited: boolean): Promise<void> {
  await apiFetch(`/api/favorites/${encodeURIComponent(postId)}`, { method: 'POST' });
}

// ================= CONVERSATIONS & REAL-TIME MESSENGER =================

export function subscribeToConversations(
  userId: string,
  callback: (conversations: Conversation[]) => void,
  includeArchived = false
): Unsubscribe {
  let active = true;
  let cached: Conversation[] = [];

  const load = async () => {
    if (!userId || !getAuthToken()) return callback([]);
    try {
      const qs = includeArchived ? '?includeArchived=true' : '';
      const res = await apiFetch<{ conversations: Conversation[] }>(`/api/conversations${qs}`);
      if (active) {
        cached = res.conversations || [];
        callback(cached);
      }
    } catch {
      // ignore
    }
  };

  load();

  const u1 = realtimeClient.subscribe('conversation:updated', () => load());
  const u2 = realtimeClient.subscribe('message:new', () => load());
  const u3 = realtimeClient.subscribe('block:updated', () => load());
  const u4 = realtimeClient.subscribe('presence:update', (ev: any) => {
    if (!active) return;
    cached = cached.map((c) => {
      if (!c.participantDetails?.[ev.userId]) return c;
      return {
        ...c,
        participantDetails: {
          ...c.participantDetails,
          [ev.userId]: {
            ...c.participantDetails[ev.userId],
            isOnline: ev.isOnline,
            lastSeenAt: ev.lastSeenAt,
          },
        },
      };
    });
    callback(cached);
  });
  const u5 = realtimeClient.subscribe('sync:tick', () => load());

  return () => {
    active = false;
    u1();
    u2();
    u3();
    u4();
    u5();
  };
}

export async function getOrCreateConversation(_currentUser: UserProfile, targetUser: UserProfile): Promise<string> {
  const res = await apiFetch<{ conversationId: string }>('/api/conversations', {
    method: 'POST',
    body: JSON.stringify({ targetUserId: targetUser.uid }),
  });
  return res.conversationId;
}

export async function archiveConversation(conversationId: string, isArchived: boolean): Promise<void> {
  await apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/archive`, {
    method: 'PATCH',
    body: JSON.stringify({ isArchived }),
  });
}

export async function markConversationRead(conversationId: string): Promise<void> {
  if (!getAuthToken()) return;
  await apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}/read`, {
    method: 'POST',
  });
}

export async function deleteConversation(conversationId: string): Promise<void> {
  await apiFetch(`/api/conversations/${encodeURIComponent(conversationId)}`, {
    method: 'DELETE',
  });
}

export function subscribeToMessages(conversationId: string, callback: (messages: ChatMessage[]) => void): Unsubscribe {
  let active = true;
  let cached: ChatMessage[] = [];

  const load = async () => {
    if (!conversationId || !getAuthToken()) return callback([]);
    try {
      const res = await apiFetch<{ messages: ChatMessage[] }>(
        `/api/conversations/${encodeURIComponent(conversationId)}/messages`
      );
      if (active) {
        cached = res.messages || [];
        callback(cached);
      }
    } catch {
      // ignore
    }
  };

  load();

  const u1 = realtimeClient.subscribe('message:new', (ev: any) => {
    if (!active || ev.conversationId !== conversationId || !ev.message) return;
    if (!cached.some((m) => m.id === ev.message.id)) {
      cached = [...cached, ev.message];
      callback(cached);
    }
  });

  const u2 = realtimeClient.subscribe('message:receipt', (ev: any) => {
    if (!active || ev.conversationId !== conversationId) return;
    const readIds = new Set<string>(ev.readMessageIds || []);
    cached = cached.map((m) =>
      readIds.has(m.id) ? { ...m, receiptStatus: 'read', isRead: true } : m
    );
    callback(cached);
  });

  const u3 = realtimeClient.subscribe('message:deleted', (ev: any) => {
    if (!active || ev.conversationId !== conversationId) return;
    cached = cached.map((m) =>
      m.id === ev.messageId
        ? { ...m, isDeleted: true, text: 'Ce message a été supprimé', mediaUrl: undefined, attachments: [] }
        : m
    );
    callback(cached);
  });

  const u4 = realtimeClient.subscribe('sync:tick', () => load());

  return () => {
    active = false;
    u1();
    u2();
    u3();
    u4();
  };
}

export async function sendMessage(
  conversationId: string,
  message: Omit<ChatMessage, 'id' | 'createdAt'> & { replyToMessageId?: string },
  _recipientId?: string
): Promise<string> {
  let finalMediaUrl = message.mediaUrl;
  let finalMediaType = message.mediaType;

  if (finalMediaUrl && finalMediaUrl.startsWith('data:')) {
    const uploaded = await apiFetch<{ url: string; mediaType: 'image' | 'video' }>('/api/media/upload', {
      method: 'POST',
      body: JSON.stringify({ dataUrl: finalMediaUrl }),
    });
    finalMediaUrl = uploaded.url;
    finalMediaType = uploaded.mediaType;
  }

  const res = await apiFetch<{ message: ChatMessage }>(
    `/api/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify({
        text: message.text,
        replyToMessageId: message.replyToMessageId,
        mediaUrl: finalMediaUrl,
        mediaType: finalMediaType,
      }),
    }
  );
  return res.message.id;
}

export async function deleteMessage(messageId: string): Promise<void> {
  await apiFetch(`/api/messages/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
  });
}

// ================= NOTIFICATIONS & BROADCASTS =================

export function subscribeToNotifications(userId: string, callback: (notifs: AppNotification[]) => void): Unsubscribe {
  let active = true;

  const load = async () => {
    if (!userId || !getAuthToken()) return callback([]);
    try {
      const res = await apiFetch<{ notifications: AppNotification[] }>('/api/notifications');
      if (active) callback(res.notifications || []);
    } catch {
      // ignore
    }
  };

  load();

  const u1 = realtimeClient.subscribe('notification:new', () => load());
  const u2 = realtimeClient.subscribe('sync:tick', () => load());

  return () => {
    active = false;
    u1();
    u2();
  };
}

export async function sendGlobalBroadcast(
  _adminName: string,
  _adminPhoto: string,
  title: string,
  message: string
): Promise<string> {
  const res = await apiFetch<{ notification: AppNotification }>('/api/notifications/broadcast', {
    method: 'POST',
    body: JSON.stringify({ title, message }),
  });
  return res.notification.id;
}

export async function markNotificationAsRead(notifId: string): Promise<void> {
  await apiFetch(`/api/notifications/${encodeURIComponent(notifId)}/read`, { method: 'POST' });
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiFetch('/api/notifications/read-all', { method: 'POST' });
}

// ================= SEED DATA =================

export async function seedInitialCommunityDataIfEmpty(_currentUser: UserProfile): Promise<void> {
  try {
    await apiFetch('/api/seed', {
      method: 'POST',
      body: JSON.stringify({ force: false }),
    });
  } catch {
    // ignore
  }
}

export async function reseedRealisticProfiles(): Promise<void> {
  await apiFetch('/api/seed', {
    method: 'POST',
    body: JSON.stringify({ force: true }),
  });
}

// ================= STORIES (24H) =================

export function subscribeToStories(callback: (stories: Story[]) => void): Unsubscribe {
  let active = true;
  const load = async () => {
    try {
      const res = await apiFetch<{ stories: Story[] }>('/api/stories');
      if (active) callback(res.stories || []);
    } catch {
      // ignore
    }
  };
  load();
  const u1 = realtimeClient.subscribe('story:created', () => load());
  const u2 = realtimeClient.subscribe('story:updated', () => load());
  const u3 = realtimeClient.subscribe('sync:tick', () => load());
  return () => {
    active = false;
    u1();
    u2();
    u3();
  };
}

export async function createStory(story: Omit<Story, 'id' | 'createdAt' | 'expiresAt'>): Promise<string> {
  let finalMediaUrl = story.mediaUrl;
  if (finalMediaUrl && finalMediaUrl.startsWith('data:')) {
    const uploaded = await apiFetch<{ url: string }>('/api/media/upload', {
      method: 'POST',
      body: JSON.stringify({ dataUrl: finalMediaUrl }),
    });
    finalMediaUrl = uploaded.url;
  }
  const res = await apiFetch<{ story: Story }>('/api/stories', {
    method: 'POST',
    body: JSON.stringify({
      type: story.type,
      content: story.content,
      mediaUrl: finalMediaUrl,
      gradient: story.gradient,
    }),
  });
  return res.story.id;
}

export async function deleteStory(storyId: string): Promise<void> {
  await apiFetch(`/api/stories/${encodeURIComponent(storyId)}`, { method: 'DELETE' });
}

export async function recordStoryView(storyId: string, _viewer: StoryViewer): Promise<void> {
  if (!getAuthToken()) return;
  await apiFetch(`/api/stories/${encodeURIComponent(storyId)}/view`, { method: 'POST' });
}

export async function reactToStory(storyId: string, _userId: string, emoji: string): Promise<void> {
  await apiFetch(`/api/stories/${encodeURIComponent(storyId)}/react`, {
    method: 'POST',
    body: JSON.stringify({ emoji }),
  });
}

// ================= AMIS & DEMANDES D'AMITIÉ =================

async function fetchFriendsSnapshot() {
  if (!getAuthToken()) {
    return { receivedPending: [], sentPending: [], accepted: [] };
  }
  return apiFetch<{
    receivedPending: FriendRequest[];
    sentPending: FriendRequest[];
    accepted: FriendRequest[];
  }>('/api/friends');
}

export function subscribeToFriendRequests(
  userId: string,
  callback: (requests: FriendRequest[]) => void
): Unsubscribe {
  let active = true;
  const load = async () => {
    if (!userId || !getAuthToken()) return callback([]);
    try {
      const data = await fetchFriendsSnapshot();
      if (active) callback(data.receivedPending || []);
    } catch {
      // ignore
    }
  };
  load();
  const u1 = realtimeClient.subscribe('friends:updated', () => load());
  const u2 = realtimeClient.subscribe('sync:tick', () => load());
  return () => {
    active = false;
    u1();
    u2();
  };
}

export function subscribeToSentFriendRequests(
  userId: string,
  callback: (requests: FriendRequest[]) => void
): Unsubscribe {
  let active = true;
  const load = async () => {
    if (!userId || !getAuthToken()) return callback([]);
    try {
      const data = await fetchFriendsSnapshot();
      if (active) callback(data.sentPending || []);
    } catch {
      // ignore
    }
  };
  load();
  const u1 = realtimeClient.subscribe('friends:updated', () => load());
  const u2 = realtimeClient.subscribe('sync:tick', () => load());
  return () => {
    active = false;
    u1();
    u2();
  };
}

export function subscribeToFriendships(
  userId: string,
  callback: (friendships: FriendRequest[]) => void
): Unsubscribe {
  let active = true;
  const load = async () => {
    if (!userId || !getAuthToken()) return callback([]);
    try {
      const data = await fetchFriendsSnapshot();
      if (active) callback(data.accepted || []);
    } catch {
      // ignore
    }
  };
  load();
  const u1 = realtimeClient.subscribe('friends:updated', () => load());
  const u2 = realtimeClient.subscribe('sync:tick', () => load());
  return () => {
    active = false;
    u1();
    u2();
  };
}

export async function sendFriendRequest(_sender: UserProfile, receiver: UserProfile): Promise<string> {
  const res = await apiFetch<{ id: string }>('/api/friends/request', {
    method: 'POST',
    body: JSON.stringify({ receiverId: receiver.uid }),
  });
  return res.id;
}

export async function acceptFriendRequest(
  requestId: string,
  _senderId: string,
  _receiverId: string
): Promise<void> {
  await apiFetch(`/api/friends/accept/${encodeURIComponent(requestId)}`, {
    method: 'POST',
  });
}

export async function declineFriendRequest(requestId: string): Promise<void> {
  await apiFetch(`/api/friends/${encodeURIComponent(requestId)}`, { method: 'DELETE' });
}

export async function cancelFriendRequest(requestId: string): Promise<void> {
  await apiFetch(`/api/friends/${encodeURIComponent(requestId)}`, { method: 'DELETE' });
}

export async function removeFriendship(
  friendshipId: string,
  _user1Id: string,
  _user2Id: string
): Promise<void> {
  await apiFetch(`/api/friends/${encodeURIComponent(friendshipId)}`, { method: 'DELETE' });
}

export async function getFollowingUserIds(): Promise<string[]> {
  if (!getAuthToken()) return [];
  try {
    const res = await apiFetch<{ followingIds: string[] }>('/api/follows');
    return res.followingIds || [];
  } catch {
    return [];
  }
}

export async function toggleFollowUser(
  _currentUserId: string,
  targetUserId: string,
  _isFollowing: boolean
): Promise<void> {
  await apiFetch(`/api/follows/${encodeURIComponent(targetUserId)}`, { method: 'POST' });
}

// ================= ANNONCES OFFICIELLES DE L'ADMINISTRATION =================

export function subscribeToAnnouncements(callback: (annonces: Annonce[]) => void): Unsubscribe {
  let active = true;
  const load = async () => {
    try {
      const res = await apiFetch<{ announcements: Annonce[] }>('/api/announcements');
      if (active) callback(res.announcements || []);
    } catch {
      // ignore
    }
  };
  load();
  const u1 = realtimeClient.subscribe('announcement:created', () => load());
  const u2 = realtimeClient.subscribe('sync:tick', () => load());
  return () => {
    active = false;
    u1();
    u2();
  };
}

export async function createAnnouncement(
  _admin: UserProfile,
  data: {
    title: string;
    content: string;
    mediaUrl?: string;
    mediaType?: 'image' | 'video' | 'none';
    priority?: 'info' | 'nouveaute' | 'urgent';
    pinned?: boolean;
  }
): Promise<string> {
  let finalMediaUrl = data.mediaUrl;
  let finalMediaType = data.mediaType;
  if (finalMediaUrl && finalMediaUrl.startsWith('data:')) {
    const uploaded = await apiFetch<{ url: string; mediaType: 'image' | 'video' }>('/api/media/upload', {
      method: 'POST',
      body: JSON.stringify({ dataUrl: finalMediaUrl }),
    });
    finalMediaUrl = uploaded.url;
    finalMediaType = uploaded.mediaType;
  }

  const res = await apiFetch<{ annonceId: string }>('/api/announcements', {
    method: 'POST',
    body: JSON.stringify({
      title: data.title,
      content: data.content,
      mediaUrl: finalMediaUrl,
      mediaType: finalMediaType,
      priority: data.priority,
      pinned: data.pinned,
    }),
  });
  return res.annonceId;
}

export async function editAnnouncement(
  annonceId: string,
  updates: Partial<Pick<Annonce, 'title' | 'content' | 'mediaUrl' | 'mediaType' | 'priority' | 'pinned'>>
): Promise<void> {
  const cleanUpdates = { ...updates };
  if (cleanUpdates.mediaUrl && cleanUpdates.mediaUrl.startsWith('data:')) {
    const uploaded = await uploadDataUrl(cleanUpdates.mediaUrl);
    cleanUpdates.mediaUrl = uploaded.url;
    cleanUpdates.mediaType = uploaded.mediaType;
  }
  await apiFetch(`/api/announcements/${encodeURIComponent(annonceId)}`, {
    method: 'PATCH',
    body: JSON.stringify(cleanUpdates),
  });
}

export async function deleteAnnouncement(annonceId: string): Promise<void> {
  await apiFetch(`/api/announcements/${encodeURIComponent(annonceId)}`, { method: 'DELETE' });
}
