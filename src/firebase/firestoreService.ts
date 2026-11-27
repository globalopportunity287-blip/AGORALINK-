import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  increment,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  UserProfile,
  Post,
  Comment,
  Reel,
  Conversation,
  ChatMessage,
  AppNotification,
  FavoriteItem,
  UserRole,
  UserStatus,
  Story,
  StoryViewer,
  Annonce,
  FriendRequest,
  ReactionType,
  ReactionDetail,
  SharedPostMeta,
} from './types';
import { checkAndSeedRealisticProfiles, injectRealisticProfilesAndData } from './seedRealisticCommunity';

// ================= USER OPERATIONS =================

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `utilisateurs/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'utilisateurs', uid));
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncUserProfile(profile: UserProfile): Promise<void> {
  const path = `utilisateurs/${profile.uid}`;
  try {
    await setDoc(doc(db, 'utilisateurs', profile.uid), profile, { merge: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfile(uid: string, updates: Partial<UserProfile>): Promise<void> {
  const path = `utilisateurs/${uid}`;
  try {
    await updateDoc(doc(db, 'utilisateurs', uid), {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToUsers(callback: (users: UserProfile[]) => void): Unsubscribe {
  const path = 'utilisateurs';
  try {
    const q = query(collection(db, 'utilisateurs'), limit(100));
    return onSnapshot(
      q,
      (snapshot) => {
        const users: UserProfile[] = [];
        snapshot.forEach((d) => users.push(d.data() as UserProfile));
        callback(users);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateUserRole(uid: string, role: UserRole): Promise<void> {
  const path = `utilisateurs/${uid}`;
  try {
    await updateDoc(doc(db, 'utilisateurs', uid), {
      role,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateUserStatus(uid: string, status: UserStatus): Promise<void> {
  const path = `utilisateurs/${uid}`;
  try {
    await updateDoc(doc(db, 'utilisateurs', uid), {
      status,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ================= PUBLICATION OPERATIONS =================

export function subscribeToPublications(callback: (posts: Post[]) => void): Unsubscribe {
  const path = 'publications';
  try {
    const q = query(collection(db, 'publications'), orderBy('createdAt', 'desc'), limit(50));
    return onSnapshot(
      q,
      (snapshot) => {
        const posts: Post[] = [];
        snapshot.forEach((d) => posts.push({ id: d.id, ...d.data() } as Post));
        callback(posts);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createPublication(post: Omit<Post, 'id' | 'likesCount' | 'commentsCount' | 'sharesCount' | 'isFlagged' | 'createdAt'>): Promise<string> {
  const newPostId = `post_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const path = `publications/${newPostId}`;
  try {
    const fullPost: Post = {
      ...post,
      id: newPostId,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      isFlagged: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'publications', newPostId), fullPost);

    // Increment user's posts count
    try {
      await updateDoc(doc(db, 'utilisateurs', post.authorId), {
        postsCount: increment(1),
      });
    } catch {
      // non-blocking
    }

    return newPostId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// Browser-side canvas image compression utility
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

export function readMediaFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export async function deletePublication(postId: string, authorId?: string): Promise<void> {
  const path = `publications/${postId}`;
  try {
    await deleteDoc(doc(db, 'publications', postId));
    if (authorId) {
      try {
        await updateDoc(doc(db, 'utilisateurs', authorId), {
          postsCount: increment(-1),
        });
      } catch {
        // non-blocking
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function editPublication(
  postId: string,
  updates: Partial<Pick<Post, 'content' | 'mediaUrl' | 'mediaType' | 'bgGradient' | 'privacy' | 'tags'>>
): Promise<void> {
  const path = `publications/${postId}`;
  try {
    await updateDoc(doc(db, 'publications', postId), {
      ...updates,
      isEdited: true,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleLikePublication(postId: string, userId: string, isCurrentlyLiked: boolean): Promise<void> {
  const likePath = `publications/${postId}/likes/${userId}`;
  const postPath = `publications/${postId}`;
  try {
    const likeRef = doc(db, 'publications', postId, 'likes', userId);
    const postRef = doc(db, 'publications', postId);

    if (isCurrentlyLiked) {
      await deleteDoc(likeRef);
      await updateDoc(postRef, {
        likesCount: increment(-1),
      });
    } else {
      await setDoc(likeRef, {
        userId,
        createdAt: new Date().toISOString(),
      });
      await updateDoc(postRef, {
        likesCount: increment(1),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, likePath);
  }
}

export function subscribeToPostLikes(postId: string, userId: string, callback: (liked: boolean) => void): Unsubscribe {
  const path = `publications/${postId}/likes/${userId}`;
  try {
    const likeRef = doc(db, 'publications', postId, 'likes', userId);
    return onSnapshot(
      likeRef,
      (snap) => {
        callback(snap.exists());
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function flagPublication(postId: string, isFlagged: boolean): Promise<void> {
  const path = `publications/${postId}`;
  try {
    await updateDoc(doc(db, 'publications', postId), {
      isFlagged,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeToComments(postId: string, callback: (comments: Comment[]) => void): Unsubscribe {
  const path = `publications/${postId}/commentaires`;
  try {
    const q = query(collection(db, 'publications', postId, 'commentaires'), orderBy('createdAt', 'asc'));
    return onSnapshot(
      q,
      (snapshot) => {
        const comments: Comment[] = [];
        snapshot.forEach((d) => comments.push({ id: d.id, ...d.data() } as Comment));
        callback(comments);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addComment(postId: string, commentData: Omit<Comment, 'id' | 'createdAt'>): Promise<string> {
  const commentId = `comment_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const path = `publications/${postId}/commentaires/${commentId}`;
  try {
    const newComment: Comment = {
      ...commentData,
      id: commentId,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'publications', postId, 'commentaires', commentId), newComment);
    await updateDoc(doc(db, 'publications', postId), {
      commentsCount: increment(1),
    });
    return commentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ================= REELS OPERATIONS =================

export function subscribeToReels(callback: (reels: Reel[]) => void): Unsubscribe {
  const path = 'reels';
  try {
    const q = query(collection(db, 'reels'), orderBy('createdAt', 'desc'), limit(30));
    return onSnapshot(
      q,
      (snapshot) => {
        const reels: Reel[] = [];
        snapshot.forEach((d) => reels.push({ id: d.id, ...d.data() } as Reel));
        callback(reels);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createReel(reel: Omit<Reel, 'id' | 'likesCount' | 'commentsCount' | 'sharesCount' | 'isFlagged' | 'createdAt'>): Promise<string> {
  const newReelId = `reel_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const path = `reels/${newReelId}`;
  try {
    const fullReel: Reel = {
      ...reel,
      id: newReelId,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      isFlagged: false,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'reels', newReelId), fullReel);

    try {
      await updateDoc(doc(db, 'utilisateurs', reel.authorId), {
        reelsCount: increment(1),
      });
    } catch {
      // non-blocking
    }

    return newReelId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteReel(reelId: string, authorId?: string): Promise<void> {
  const path = `reels/${reelId}`;
  try {
    await deleteDoc(doc(db, 'reels', reelId));
    if (authorId) {
      try {
        await updateDoc(doc(db, 'utilisateurs', authorId), {
          reelsCount: increment(-1),
        });
      } catch {
        // non-blocking
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function toggleLikeReel(reelId: string, userId: string, isCurrentlyLiked: boolean): Promise<void> {
  const likePath = `reels/${reelId}/likes/${userId}`;
  const reelPath = `reels/${reelId}`;
  try {
    const likeRef = doc(db, 'reels', reelId, 'likes', userId);
    const reelRef = doc(db, 'reels', reelId);

    if (isCurrentlyLiked) {
      await deleteDoc(likeRef);
      await updateDoc(reelRef, {
        likesCount: increment(-1),
      });
    } else {
      await setDoc(likeRef, {
        userId,
        createdAt: new Date().toISOString(),
      });
      await updateDoc(reelRef, {
        likesCount: increment(1),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, likePath);
  }
}

export function subscribeToReelLikes(reelId: string, userId: string, callback: (liked: boolean) => void): Unsubscribe {
  const path = `reels/${reelId}/likes/${userId}`;
  try {
    const likeRef = doc(db, 'reels', reelId, 'likes', userId);
    return onSnapshot(
      likeRef,
      (snap) => {
        callback(snap.exists());
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeToReelComments(reelId: string, callback: (comments: Comment[]) => void): Unsubscribe {
  const path = `reels/${reelId}/commentaires`;
  try {
    const q = query(collection(db, 'reels', reelId, 'commentaires'), orderBy('createdAt', 'asc'));
    return onSnapshot(
      q,
      (snapshot) => {
        const comments: Comment[] = [];
        snapshot.forEach((d) => comments.push({ id: d.id, ...d.data() } as Comment));
        callback(comments);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addReelComment(reelId: string, commentData: Omit<Comment, 'id' | 'createdAt'>): Promise<string> {
  const commentId = `comment_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const path = `reels/${reelId}/commentaires/${commentId}`;
  try {
    const newComment: Comment = {
      ...commentData,
      id: commentId,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'reels', reelId, 'commentaires', commentId), newComment);
    await updateDoc(doc(db, 'reels', reelId), {
      commentsCount: increment(1),
    });
    return commentId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ================= FAVORITES =================

export function subscribeToFavorites(userId: string, callback: (favorites: string[]) => void): Unsubscribe {
  const path = 'favoris';
  try {
    const q = query(collection(db, 'favoris'), where('userId', '==', userId));
    return onSnapshot(
      q,
      (snapshot) => {
        const postIds: string[] = [];
        snapshot.forEach((d) => postIds.push(d.data().postId));
        callback(postIds);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleFavorite(userId: string, postId: string, isFavorited: boolean): Promise<void> {
  const favId = `${userId}_${postId}`;
  const path = `favoris/${favId}`;
  try {
    if (isFavorited) {
      await deleteDoc(doc(db, 'favoris', favId));
    } else {
      await setDoc(doc(db, 'favoris', favId), {
        id: favId,
        userId,
        postId,
        createdAt: new Date().toISOString(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ================= CONVERSATIONS & CHAT =================

export function subscribeToConversations(userId: string, callback: (conversations: Conversation[]) => void): Unsubscribe {
  const path = 'conversations';
  try {
    const q = query(
      collection(db, 'conversations'),
      where('participants', 'array-contains', userId),
      orderBy('updatedAt', 'desc'),
      limit(30)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const convs: Conversation[] = [];
        snapshot.forEach((d) => convs.push({ id: d.id, ...d.data() } as Conversation));
        callback(convs);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function getOrCreateConversation(
  currentUser: UserProfile,
  targetUser: UserProfile
): Promise<string> {
  const convId = [currentUser.uid, targetUser.uid].sort().join('_');
  const path = `conversations/${convId}`;
  try {
    const ref = doc(db, 'conversations', convId);
    const snap = await getDoc(ref);

    if (!snap.exists()) {
      const newConv: Conversation = {
        id: convId,
        participants: [currentUser.uid, targetUser.uid],
        participantDetails: {
          [currentUser.uid]: {
            displayName: currentUser.displayName,
            photoURL: currentUser.photoURL,
            email: currentUser.email,
          },
          [targetUser.uid]: {
            displayName: targetUser.displayName,
            photoURL: targetUser.photoURL,
            email: targetUser.email,
          },
        },
        lastMessage: 'Début de votre conversation',
        lastMessageTime: new Date().toISOString(),
        unreadBy: [],
        updatedAt: new Date().toISOString(),
      };
      await setDoc(ref, newConv);
    }
    return convId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToMessages(conversationId: string, callback: (messages: ChatMessage[]) => void): Unsubscribe {
  const path = `conversations/${conversationId}/messages`;
  try {
    const q = query(
      collection(db, 'conversations', conversationId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(100)
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const messages: ChatMessage[] = [];
        snapshot.forEach((d) => messages.push({ id: d.id, ...d.data() } as ChatMessage));
        callback(messages);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendMessage(
  conversationId: string,
  message: Omit<ChatMessage, 'id' | 'createdAt'>,
  recipientId?: string
): Promise<string> {
  const msgId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const path = `conversations/${conversationId}/messages/${msgId}`;
  try {
    const newMsg: ChatMessage = {
      ...message,
      id: msgId,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'conversations', conversationId, 'messages', msgId), newMsg);

    // Update conversation metadata
    await updateDoc(doc(db, 'conversations', conversationId), {
      lastMessage: message.text,
      lastMessageTime: newMsg.createdAt,
      updatedAt: newMsg.createdAt,
      unreadBy: recipientId ? [recipientId] : [],
    });

    return msgId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ================= NOTIFICATIONS & BROADCASTS =================

export function subscribeToNotifications(userId: string, callback: (notifs: AppNotification[]) => void): Unsubscribe {
  const path = 'notifications';
  try {
    const q = query(collection(db, 'notifications'), orderBy('createdAt', 'desc'), limit(50));
    return onSnapshot(
      q,
      (snapshot) => {
        const notifs: AppNotification[] = [];
        snapshot.forEach((d) => {
          const item = { id: d.id, ...d.data() } as AppNotification;
          if (item.targetUserId === userId || item.targetUserId === 'all') {
            notifs.push(item);
          }
        });
        callback(notifs);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendNotification(notification: Omit<AppNotification, 'id' | 'createdAt' | 'read'>): Promise<string> {
  const notifId = `notif_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const path = `notifications/${notifId}`;
  try {
    const fullNotif: AppNotification = {
      ...notification,
      id: notifId,
      read: false,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'notifications', notifId), fullNotif);
    return notifId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function sendGlobalBroadcast(
  adminName: string,
  adminPhoto: string,
  title: string,
  message: string
): Promise<string> {
  return sendNotification({
    targetUserId: 'all',
    type: 'broadcast',
    title,
    message,
    senderName: adminName,
    senderPhoto: adminPhoto,
  });
}

export async function markNotificationAsRead(notifId: string): Promise<void> {
  const path = `notifications/${notifId}`;
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ================= SEED DATA =================

export async function seedInitialCommunityDataIfEmpty(currentUser: UserProfile): Promise<void> {
  try {
    const postsSnap = await getDocs(query(collection(db, 'publications'), limit(1)));
    if (postsSnap.empty) {
      console.log('Seeding initial community posts & reels...');

      // Seed Welcome Post by AgoraLink Team / Global Admin
      const initialPosts: Omit<Post, 'id'>[] = [
        {
          authorId: 'admin_agoralink',
          authorName: 'AgoraLink Officiel',
          authorPhoto: '/assets/aistudio/file_000000002f408208949abb63083d2ace_b4ebc3e9_b4ebc3e9.webp',
          authorRole: 'admin',
          content: 'Bienvenue sur AgoraLink ! 🚀 La nouvelle plateforme sociale connectée, fluide et sécurisée. Partagez vos pensées, découvrez les Reels en direct et échangez avec toute la communauté.',
          mediaUrl: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80',
          mediaType: 'image',
          likesCount: 24,
          commentsCount: 3,
          sharesCount: 7,
          tags: ['Bienvenue', 'AgoraLink', 'Tech', 'Communauté'],
          isFlagged: false,
          createdAt: new Date(Date.now() - 3600000 * 2).toISOString(),
        },
        {
          authorId: 'sophie_design',
          authorName: 'Sophie Morel',
          authorPhoto: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=256&q=80',
          authorRole: 'member',
          content: 'Session de design mobile-first sous le soleil de la côte d’Azur ☀️ L’interface utilisateur d’AgoraLink avec ses accents bleu électrique et indigo est ultra réactive ! Vous préférez le mode sombre ou le thème clair ?',
          mediaUrl: 'https://images.unsplash.com/photo-1507238691740-187a5b1d37b8?auto=format&fit=crop&w=1200&q=80',
          mediaType: 'image',
          likesCount: 18,
          commentsCount: 2,
          sharesCount: 4,
          tags: ['Design', 'MobileFirst', 'Inspiration'],
          isFlagged: false,
          createdAt: new Date(Date.now() - 3600000 * 5).toISOString(),
        },
        {
          authorId: 'alex_dev',
          authorName: 'Alexandre Roy',
          authorPhoto: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=256&q=80',
          authorRole: 'member',
          content: 'Architecture cloud Firebase + React 19 déployée en quelques minutes. Les règles de sécurité granulaires et la messagerie temps réel sont au top niveau. Hâte de tester la diffusion live !',
          mediaType: 'none',
          likesCount: 12,
          commentsCount: 1,
          sharesCount: 2,
          tags: ['WebDev', 'React', 'Firebase'],
          isFlagged: false,
          createdAt: new Date(Date.now() - 3600000 * 12).toISOString(),
        },
      ];

      for (const p of initialPosts) {
        const pid = `post_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        await setDoc(doc(db, 'publications', pid), { ...p, id: pid });
      }

      // Seed Welcome Notification
      await sendNotification({
        targetUserId: 'all',
        type: 'broadcast',
        title: 'Bienvenue sur AgoraLink !',
        message: 'Explorez le fil d’actualités, découvrez les Reels et configurez votre profil sécurisé avec MFA SMS.',
        senderName: 'AgoraLink Équipe',
        senderPhoto: '/assets/aistudio/file_000000002f408208949abb63083d2ace_b4ebc3e9_b4ebc3e9.webp',
      });
    }

    // Seed Reels if empty
    const reelsSnap = await getDocs(query(collection(db, 'reels'), limit(1)));
    if (reelsSnap.empty) {
      const initialReels: Omit<Reel, 'id'>[] = [
        {
          authorId: 'sophie_design',
          authorName: 'Sophie Morel',
          authorPhoto: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=256&q=80',
          authorRole: 'member',
          videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
          title: 'Découverte des côtes sauvages en drone 🌊',
          caption: 'Une vue aérienne imprenable sur les vagues de l’Atlantique. La nature dans toute sa splendeur !',
          soundTitle: 'Ocean Breeze - Chill Beats',
          likesCount: 142,
          commentsCount: 19,
          sharesCount: 34,
          isFlagged: false,
          createdAt: new Date(Date.now() - 3600000 * 3).toISOString(),
        },
        {
          authorId: 'alex_dev',
          authorName: 'Alexandre Roy',
          authorPhoto: 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=256&q=80',
          authorRole: 'member',
          videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
          title: 'Roadtrip & exploration urbaine nocturne 🌃',
          caption: 'Lumières de la ville et atmosphère futuriste. Quel est votre endroit préféré pour voyager ?',
          soundTitle: 'Night Cityscape - Synthwave Odyssey',
          likesCount: 98,
          commentsCount: 8,
          sharesCount: 15,
          isFlagged: false,
          createdAt: new Date(Date.now() - 3600000 * 8).toISOString(),
        },
        {
          authorId: 'admin_agoralink',
          authorName: 'AgoraLink Officiel',
          authorPhoto: '/assets/aistudio/file_000000002f408208949abb63083d2ace_b4ebc3e9_b4ebc3e9.webp',
          authorRole: 'admin',
          videoUrl: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/WeAreGoingOnBullrun.mp4',
          title: 'Aventure et adrénaline en plein désert 🏜️',
          caption: 'La communauté AgoraLink partage ses moments les plus intenses en direct.',
          soundTitle: 'Adrenaline Rush - Electronic Drive',
          likesCount: 320,
          commentsCount: 42,
          sharesCount: 65,
          isFlagged: false,
          createdAt: new Date(Date.now() - 3600000 * 18).toISOString(),
        },
      ];

      for (const r of initialReels) {
        const rid = `reel_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        await setDoc(doc(db, 'reels', rid), { ...r, id: rid });
      }
    }

    // Check and seed the 6 realistic profiles
    await checkAndSeedRealisticProfiles();
  } catch (err) {
    console.warn('Initial seeding note:', err);
  }
}

// Manual trigger for Admin Panel to load/reload the 6 realistic profiles
export async function reseedRealisticProfiles(): Promise<void> {
  await injectRealisticProfilesAndData();
}

// ================= STORIES (24H) =================

export function subscribeToStories(callback: (stories: Story[]) => void): Unsubscribe {
  const path = 'stories';
  try {
    const q = query(collection(db, 'stories'), orderBy('createdAt', 'desc'), limit(30));
    return onSnapshot(
      q,
      (snapshot) => {
        const stories: Story[] = [];
        snapshot.forEach((d) => {
          const s = { id: d.id, ...d.data() } as Story;
          // Filter out expired stories (older than 24h)
          if (!s.expiresAt || new Date(s.expiresAt).getTime() > Date.now()) {
            stories.push(s);
          }
        });
        callback(stories);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createStory(story: Omit<Story, 'id' | 'createdAt' | 'expiresAt'>): Promise<string> {
  const storyId = `story_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const path = `stories/${storyId}`;
  try {
    const fullStory: Story = {
      ...story,
      id: storyId,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
    };
    await setDoc(doc(db, 'stories', storyId), fullStory);
    return storyId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteStory(storyId: string): Promise<void> {
  const path = `stories/${storyId}`;
  try {
    await deleteDoc(doc(db, 'stories', storyId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordStoryView(storyId: string, viewer: StoryViewer): Promise<void> {
  const path = `stories/${storyId}`;
  try {
    const storyRef = doc(db, 'stories', storyId);
    const snap = await getDoc(storyRef);
    if (!snap.exists()) return;
    const story = snap.data() as Story;

    if (story.authorId === viewer.uid) return;

    const existingViewers = story.viewers || [];
    if (existingViewers.some((v) => v.uid === viewer.uid)) return;

    await updateDoc(storyRef, {
      viewers: [...existingViewers, viewer],
      viewsCount: increment(1),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reactToStory(storyId: string, userId: string, emoji: string): Promise<void> {
  const path = `stories/${storyId}`;
  try {
    const storyRef = doc(db, 'stories', storyId);
    await updateDoc(storyRef, {
      [`reactions.${userId}`]: emoji,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ================= REACTIONS MULTIPLES (FACEBOOK STYLE) =================

export async function togglePostReaction(
  postId: string,
  userProfile: UserProfile,
  reactionType: ReactionType
): Promise<void> {
  const postPath = `publications/${postId}`;
  const reactionPath = `publications/${postId}/reactions/${userProfile.uid}`;
  try {
    const postRef = doc(db, 'publications', postId);
    const postSnap = await getDoc(postRef);

    if (!postSnap.exists()) return;
    const postData = postSnap.data() as Post;

    const currentReactions = postData.reactions || {};
    const currentReactionCount = postData.reactionsCount || {};
    const existingReaction = currentReactions[userProfile.uid];

    let newReactions = { ...currentReactions };
    let newCounts = { ...currentReactionCount };
    let newLikesCount = postData.likesCount || 0;

    if (existingReaction === reactionType) {
      // Removing existing reaction
      delete newReactions[userProfile.uid];
      newCounts[reactionType] = Math.max(0, (newCounts[reactionType] || 1) - 1);
      newLikesCount = Math.max(0, newLikesCount - 1);
      await deleteDoc(doc(db, 'publications', postId, 'reactions', userProfile.uid));
    } else {
      // If switching from another reaction
      if (existingReaction) {
        newCounts[existingReaction] = Math.max(0, (newCounts[existingReaction] || 1) - 1);
      } else {
        newLikesCount += 1;
      }
      newReactions[userProfile.uid] = reactionType;
      newCounts[reactionType] = (newCounts[reactionType] || 0) + 1;

      await setDoc(doc(db, 'publications', postId, 'reactions', userProfile.uid), {
        userId: userProfile.uid,
        userName: userProfile.displayName,
        userPhoto: userProfile.photoURL,
        type: reactionType,
        createdAt: new Date().toISOString(),
      });
    }

    await updateDoc(postRef, {
      reactions: newReactions,
      reactionsCount: newCounts,
      likesCount: newLikesCount,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, postPath);
  }
}

// ================= PARTAGE DE PUBLICATION =================

export async function sharePostToFeed(
  author: UserProfile,
  originalPost: Post,
  captionText?: string
): Promise<string> {
  const newPostId = `post_share_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const path = `publications/${newPostId}`;
  try {
    const sharedMeta: SharedPostMeta = {
      id: originalPost.id,
      authorId: originalPost.authorId,
      authorName: originalPost.authorName,
      authorPhoto: originalPost.authorPhoto,
      authorRole: originalPost.authorRole,
      content: originalPost.content,
      mediaUrl: originalPost.mediaUrl,
      mediaType: originalPost.mediaType,
      createdAt: originalPost.createdAt,
    };

    const newPost: Post = {
      id: newPostId,
      authorId: author.uid,
      authorName: author.displayName,
      authorPhoto: author.photoURL,
      authorRole: author.role,
      content: captionText?.trim() || `A partagé la publication de ${originalPost.authorName}`,
      mediaType: 'none',
      sharedPost: sharedMeta,
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      isFlagged: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await setDoc(doc(db, 'publications', newPostId), newPost);

    // Increment share counter on the original post
    try {
      await updateDoc(doc(db, 'publications', originalPost.id), {
        sharesCount: increment(1),
      });
    } catch {
      // non-blocking
    }

    return newPostId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ================= COMMENTAIRES IMBRIQUÉS & LIKES =================

export async function likeComment(
  postId: string,
  commentId: string,
  userId: string,
  currentlyLiked: boolean
): Promise<void> {
  const path = `publications/${postId}/commentaires/${commentId}`;
  try {
    const commRef = doc(db, 'publications', postId, 'commentaires', commentId);
    await updateDoc(commRef, {
      likesCount: increment(currentlyLiked ? -1 : 1),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addCommentReply(
  postId: string,
  parentCommentId: string,
  replyData: Omit<Comment, 'id' | 'createdAt'>
): Promise<string> {
  const replyId = `comm_reply_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const path = `publications/${postId}/commentaires/${replyId}`;
  try {
    const newReply: Comment = {
      ...replyData,
      id: replyId,
      parentCommentId,
      createdAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'publications', postId, 'commentaires', replyId), newReply);
    await updateDoc(doc(db, 'publications', postId), {
      commentsCount: increment(1),
    });
    return replyId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// ================= AMIS & DEMANDES D'AMITIÉ =================

export function subscribeToFriendRequests(
  userId: string,
  callback: (requests: FriendRequest[]) => void
): Unsubscribe {
  const path = 'amis';
  try {
    const q = query(
      collection(db, 'amis'),
      where('receiverId', '==', userId),
      where('status', '==', 'pending')
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const reqs: FriendRequest[] = [];
        snapshot.forEach((d) => reqs.push({ id: d.id, ...d.data() } as FriendRequest));
        callback(reqs);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeToFriendships(
  userId: string,
  callback: (friendships: FriendRequest[]) => void
): Unsubscribe {
  const path = 'amis';
  try {
    const q = query(collection(db, 'amis'), limit(100));
    return onSnapshot(
      q,
      (snapshot) => {
        const friends: FriendRequest[] = [];
        snapshot.forEach((d) => {
          const item = { id: d.id, ...d.data() } as FriendRequest;
          if (
            (item.senderId === userId || item.receiverId === userId) &&
            item.status === 'accepted'
          ) {
            friends.push(item);
          }
        });
        callback(friends);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function sendFriendRequest(
  sender: UserProfile,
  receiver: UserProfile
): Promise<string> {
  const reqId = `friend_${[sender.uid, receiver.uid].sort().join('_')}`;
  const path = `amis/${reqId}`;
  try {
    const newReq: FriendRequest = {
      id: reqId,
      senderId: sender.uid,
      receiverId: receiver.uid,
      status: 'pending',
      senderDetails: {
        displayName: sender.displayName,
        photoURL: sender.photoURL,
        city: sender.city,
        profession: sender.profession,
      },
      receiverDetails: {
        displayName: receiver.displayName,
        photoURL: receiver.photoURL,
        city: receiver.city,
        profession: receiver.profession,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await setDoc(doc(db, 'amis', reqId), newReq);

    // Send notification to receiver
    await sendNotification({
      targetUserId: receiver.uid,
      type: 'friend_request',
      title: 'Nouvelle demande d’ami !',
      message: `${sender.displayName} vous a envoyé une demande d'ami.`,
      senderId: sender.uid,
      senderName: sender.displayName,
      senderPhoto: sender.photoURL,
    });

    return reqId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function acceptFriendRequest(
  requestId: string,
  senderId: string,
  receiverId: string
): Promise<void> {
  const path = `amis/${requestId}`;
  try {
    await updateDoc(doc(db, 'amis', requestId), {
      status: 'accepted',
      updatedAt: new Date().toISOString(),
    });

    // Update friendsCount for both
    try {
      await updateDoc(doc(db, 'utilisateurs', senderId), {
        friendsCount: increment(1),
      });
      await updateDoc(doc(db, 'utilisateurs', receiverId), {
        friendsCount: increment(1),
      });
    } catch {
      // non-blocking
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function declineFriendRequest(requestId: string): Promise<void> {
  const path = `amis/${requestId}`;
  try {
    await deleteDoc(doc(db, 'amis', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cancelFriendRequest(requestId: string): Promise<void> {
  const path = `amis/${requestId}`;
  try {
    await deleteDoc(doc(db, 'amis', requestId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function removeFriendship(
  friendshipId: string,
  user1Id: string,
  user2Id: string
): Promise<void> {
  const path = `amis/${friendshipId}`;
  try {
    await deleteDoc(doc(db, 'amis', friendshipId));
    try {
      await updateDoc(doc(db, 'utilisateurs', user1Id), {
        friendsCount: increment(-1),
      });
      await updateDoc(doc(db, 'utilisateurs', user2Id), {
        friendsCount: increment(-1),
      });
    } catch {
      // non-blocking
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeToSentFriendRequests(
  userId: string,
  callback: (requests: FriendRequest[]) => void
): Unsubscribe {
  const path = 'amis';
  try {
    const q = query(
      collection(db, 'amis'),
      where('senderId', '==', userId),
      where('status', '==', 'pending')
    );
    return onSnapshot(
      q,
      (snapshot) => {
        const reqs: FriendRequest[] = [];
        snapshot.forEach((d) => reqs.push({ id: d.id, ...d.data() } as FriendRequest));
        callback(reqs);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function toggleFollowUser(
  currentUserId: string,
  targetUserId: string,
  isFollowing: boolean
): Promise<void> {
  try {
    await updateDoc(doc(db, 'utilisateurs', targetUserId), {
      followersCount: increment(isFollowing ? -1 : 1),
    });
    await updateDoc(doc(db, 'utilisateurs', currentUserId), {
      followingCount: increment(isFollowing ? -1 : 1),
    });
  } catch (error) {
    console.warn('Error updating follow counts:', error);
  }
}

// ================= ANNONCES OFFICIELLES DE L'ADMINISTRATION =================

export function subscribeToAnnouncements(
  callback: (annonces: Annonce[]) => void
): Unsubscribe {
  const path = 'annonces';
  try {
    const q = query(collection(db, 'annonces'), orderBy('createdAt', 'desc'), limit(50));
    return onSnapshot(
      q,
      (snapshot) => {
        const annonces: Annonce[] = [];
        snapshot.forEach((d) => annonces.push({ id: d.id, ...d.data() } as Annonce));
        callback(annonces);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAnnouncement(
  admin: UserProfile,
  data: {
    title: string;
    content: string;
    mediaUrl?: string;
    mediaType?: 'image' | 'video' | 'none';
    priority?: 'info' | 'nouveaute' | 'urgent';
    pinned?: boolean;
  }
): Promise<string> {
  const annonceId = `annonce_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const path = `annonces/${annonceId}`;
  try {
    const newAnnonce: Annonce = {
      id: annonceId,
      authorId: admin.uid,
      authorName: admin.displayName,
      authorPhoto: admin.photoURL,
      title: data.title.trim(),
      content: data.content.trim(),
      mediaUrl: data.mediaUrl?.trim() || undefined,
      mediaType: data.mediaType || (data.mediaUrl ? 'image' : 'none'),
      priority: data.priority || 'info',
      pinned: data.pinned ?? true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // 1. Enregistrer dans la collection permanente annonces
    await setDoc(doc(db, 'annonces', annonceId), newAnnonce);

    // 2. Publier dans le fil d'actualités des membres avec badge officiel
    await createPublication({
      authorId: admin.uid,
      authorName: admin.displayName,
      authorPhoto: admin.photoURL,
      authorRole: 'admin',
      content: `📢 [ANNONCE OFFICIELLE : ${data.title.trim()}]\n\n${data.content.trim()}`,
      mediaUrl: data.mediaUrl?.trim() || undefined,
      mediaType: data.mediaType || (data.mediaUrl ? 'image' : 'none'),
      isAnnouncement: true,
      announcementPriority: data.priority || 'info',
      privacy: 'public',
      tags: ['AnnonceOfficielle', 'AgoraLink', data.priority || 'Info'],
    });

    // 3. Envoyer la notification globale persistante à TOUS les comptes existants et futurs
    await sendNotification({
      targetUserId: 'all',
      type: 'admin',
      title: `📢 Annonce : ${data.title.trim()}`,
      message: data.content.trim().slice(0, 150) + (data.content.length > 150 ? '...' : ''),
      senderId: admin.uid,
      senderName: admin.displayName,
      senderPhoto: admin.photoURL,
    });

    return annonceId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function editAnnouncement(
  annonceId: string,
  updates: Partial<Pick<Annonce, 'title' | 'content' | 'mediaUrl' | 'mediaType' | 'priority' | 'pinned'>>
): Promise<void> {
  const path = `annonces/${annonceId}`;
  try {
    await updateDoc(doc(db, 'annonces', annonceId), {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAnnouncement(annonceId: string): Promise<void> {
  const path = `annonces/${annonceId}`;
  try {
    await deleteDoc(doc(db, 'annonces', annonceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteConversation(conversationId: string): Promise<void> {
  const path = `conversations/${conversationId}`;
  try {
    await deleteDoc(doc(db, 'conversations', conversationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

