import crypto from 'crypto';
import { eq, and, or, desc, asc, gt, inArray, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  users,
  profiles,
  blockedUsers,
  friendRequests,
  follows,
  conversations,
  conversationMembers,
  messages,
  messageAttachments,
  messageReceipts,
  posts,
  postMedia,
  comments,
  reactions,
  notifications,
  stories,
  reels,
  announcements,
  favorites,
  postReports,
} from './schema.ts';
import { ADMIN_EMAIL } from '../middleware/auth.ts';

function sanitizeDbError(err: unknown, context: string): never {
  if (
    err instanceof Error &&
    !('code' in err) &&
    (err.message.includes('Non autorisé') ||
      err.message.includes('introuvable') ||
      err.message.includes('bloqué') ||
      err.message.includes('suspendu') ||
      err.message.includes('partagée') ||
      err.message.includes('vous-même'))
  ) {
    throw err;
  }
  console.error(`Database error [${context}]:`, err);
  throw new Error(`Erreur base de données (${context}). Veuillez réessayer.`, { cause: err });
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
}

export interface ApiUserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  coverURL?: string;
  bio?: string;
  city?: string;
  profession?: string;
  role: 'admin' | 'member';
  mfaEnabled: boolean;
  phoneNumber?: string;
  friendsCount: number;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  reelsCount: number;
  isOnline: boolean;
  lastSeenAt?: string;
  status: 'active' | 'suspended';
  createdAt: string;
  updatedAt: string;
}

function mapRowToUserProfile(u: typeof users.$inferSelect, p: typeof profiles.$inferSelect | null): ApiUserProfile {
  return {
    uid: u.uid,
    email: u.email,
    displayName: p?.displayName || u.email.split('@')[0],
    photoURL: p?.photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${u.uid}`,
    coverURL: p?.coverUrl || undefined,
    bio: p?.bio || undefined,
    city: p?.city || undefined,
    profession: p?.profession || undefined,
    role: u.email.toLowerCase().trim() === ADMIN_EMAIL ? 'admin' : ((u.role as 'admin' | 'member') || 'member'),
    mfaEnabled: u.mfaEnabled,
    phoneNumber: u.phoneNumber || undefined,
    friendsCount: p?.friendsCount ?? 0,
    followersCount: p?.followersCount ?? 0,
    followingCount: p?.followingCount ?? 0,
    postsCount: p?.postsCount ?? 0,
    reelsCount: p?.reelsCount ?? 0,
    isOnline: p?.isOnline ?? false,
    lastSeenAt: p?.lastSeenAt?.toISOString(),
    status: (u.status as 'active' | 'suspended') || 'active',
    createdAt: u.createdAt.toISOString(),
    updatedAt: (p?.updatedAt || u.updatedAt).toISOString(),
  };
}

// ================= USERS & PROFILES =================

export async function upsertUserAndProfile(data: {
  uid: string;
  email: string;
  passwordHash?: string;
  displayName: string;
  photoURL: string;
  coverURL?: string;
  bio?: string;
  city?: string;
  profession?: string;
  role?: 'admin' | 'member';
  isOnline?: boolean;
}): Promise<ApiUserProfile> {
  const performUpsert = async (): Promise<ApiUserProfile> => {
    const cleanEmail = (data.email || '').toLowerCase().trim();
    const emailLower = cleanEmail || `${data.uid}@agoralink.local`;
    const isAdminEmail = emailLower === ADMIN_EMAIL;
    const assignedRole = isAdminEmail ? 'admin' : data.role || 'member';

    const existingByUid = await db.select().from(users).where(eq(users.uid, data.uid)).limit(1);
    const existingByEmail = existingByUid[0]
      ? existingByUid
      : await db.select().from(users).where(eq(users.email, emailLower)).limit(1);

    const existingUser = existingByUid[0] || existingByEmail[0];
    const targetUid = existingUser ? existingUser.uid : data.uid;

    const existingProfiles = await db.select().from(profiles).where(eq(profiles.userId, targetUid)).limit(1);

    const [savedUser] = await db
      .insert(users)
      .values({
        uid: targetUid,
        email: emailLower,
        passwordHash: data.passwordHash,
        role: assignedRole,
        status: existingUser?.status || 'active',
        mfaEnabled: existingUser?.mfaEnabled || false,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: emailLower,
          role: isAdminEmail ? 'admin' : existingUser?.role || assignedRole,
          ...(data.passwordHash ? { passwordHash: data.passwordHash } : {}),
          updatedAt: new Date(),
        },
      })
      .returning();

    const defaultBio = isAdminEmail
      ? 'Administrateur Principal AgoraLink 🛡️ | Gestion & communauté.'
      : 'Membre actif de la communauté AgoraLink.';

    const [savedProfile] = await db
      .insert(profiles)
      .values({
        userId: targetUid,
        displayName: data.displayName || emailLower.split('@')[0],
        photoUrl: data.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${targetUid}`,
        coverUrl:
          data.coverURL ||
          'https://images.unsplash.com/photo-1707343843437-caacff5cfa74?auto=format&fit=crop&w=1200&q=80',
        bio: data.bio ?? defaultBio,
        city: data.city,
        profession: data.profession,
        isOnline: data.isOnline ?? true,
        lastSeenAt: new Date(),
      })
      .onConflictDoUpdate({
        target: profiles.userId,
        set: {
          displayName: existingProfiles[0]?.displayName || data.displayName || emailLower.split('@')[0],
          photoUrl: existingProfiles[0]?.photoUrl || data.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${targetUid}`,
          isOnline: data.isOnline ?? true,
          lastSeenAt: new Date(),
          updatedAt: new Date(),
        },
      })
      .returning();

    return mapRowToUserProfile(savedUser, savedProfile);
  };

  try {
    return await performUpsert();
  } catch (err: any) {
    const pgCode = err?.code || err?.cause?.code;
    if (pgCode === '23505') {
      try {
        return await performUpsert();
      } catch (retryErr) {
        sanitizeDbError(retryErr, 'upsertUserAndProfile');
      }
    }
    sanitizeDbError(err, 'upsertUserAndProfile');
  }
}

export async function getUserByEmail(email: string) {
  try {
    const rows = await db.select().from(users).where(eq(users.email, email.toLowerCase().trim())).limit(1);
    return rows[0] || null;
  } catch (err) {
    sanitizeDbError(err, 'getUserByEmail');
  }
}

export async function getUserProfileByUid(uid: string): Promise<ApiUserProfile | null> {
  try {
    const rows = await db
      .select({ user: users, profile: profiles })
      .from(users)
      .leftJoin(profiles, eq(users.uid, profiles.userId))
      .where(eq(users.uid, uid))
      .limit(1);
    if (!rows[0]) return null;
    return mapRowToUserProfile(rows[0].user, rows[0].profile);
  } catch (err) {
    sanitizeDbError(err, 'getUserProfileByUid');
  }
}

export async function getAllUserProfiles(): Promise<ApiUserProfile[]> {
  try {
    const rows = await db
      .select({ user: users, profile: profiles })
      .from(users)
      .leftJoin(profiles, eq(users.uid, profiles.userId))
      .orderBy(desc(profiles.followersCount));
    return rows.map((r) => mapRowToUserProfile(r.user, r.profile));
  } catch (err) {
    sanitizeDbError(err, 'getAllUserProfiles');
  }
}

export async function updateUserProfileData(
  uid: string,
  updates: {
    displayName?: string;
    photoURL?: string;
    coverURL?: string;
    bio?: string;
    city?: string;
    profession?: string;
    mfaEnabled?: boolean;
    phoneNumber?: string;
    isOnline?: boolean;
  }
): Promise<ApiUserProfile | null> {
  try {
    if (updates.mfaEnabled !== undefined || updates.phoneNumber !== undefined) {
      await db
        .update(users)
        .set({
          ...(updates.mfaEnabled !== undefined ? { mfaEnabled: updates.mfaEnabled } : {}),
          ...(updates.phoneNumber !== undefined ? { phoneNumber: updates.phoneNumber } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.uid, uid));
    }

    const profileUpdates: Partial<typeof profiles.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (updates.displayName !== undefined) profileUpdates.displayName = updates.displayName;
    if (updates.photoURL !== undefined) profileUpdates.photoUrl = updates.photoURL;
    if (updates.coverURL !== undefined) profileUpdates.coverUrl = updates.coverURL;
    if (updates.bio !== undefined) profileUpdates.bio = updates.bio;
    if (updates.city !== undefined) profileUpdates.city = updates.city;
    if (updates.profession !== undefined) profileUpdates.profession = updates.profession;
    if (updates.isOnline !== undefined) {
      profileUpdates.isOnline = updates.isOnline;
      profileUpdates.lastSeenAt = new Date();
    }

    await db.update(profiles).set(profileUpdates).where(eq(profiles.userId, uid));
    return await getUserProfileByUid(uid);
  } catch (err) {
    sanitizeDbError(err, 'updateUserProfileData');
  }
}

export async function adminUpdateUserRole(uid: string, role: 'admin' | 'member') {
  try {
    await db.update(users).set({ role, updatedAt: new Date() }).where(eq(users.uid, uid));
  } catch (err) {
    sanitizeDbError(err, 'adminUpdateUserRole');
  }
}

export async function adminUpdateUserStatus(uid: string, status: 'active' | 'suspended') {
  try {
    await db.update(users).set({ status, updatedAt: new Date() }).where(eq(users.uid, uid));
  } catch (err) {
    sanitizeDbError(err, 'adminUpdateUserStatus');
  }
}

// ================= BLOCKED USERS =================

export async function getBlockedRelationIds(userId: string): Promise<{ blockedByMe: string[]; blockedMe: string[] }> {
  try {
    const rows = await db
      .select()
      .from(blockedUsers)
      .where(or(eq(blockedUsers.blockerId, userId), eq(blockedUsers.blockedId, userId)));

    const blockedByMe: string[] = [];
    const blockedMe: string[] = [];
    for (const r of rows) {
      if (r.blockerId === userId) blockedByMe.push(r.blockedId);
      if (r.blockedId === userId) blockedMe.push(r.blockerId);
    }
    return { blockedByMe, blockedMe };
  } catch (err) {
    sanitizeDbError(err, 'getBlockedRelationIds');
  }
}

export async function isBlockedBetween(uidA: string, uidB: string): Promise<boolean> {
  try {
    const rows = await db
      .select()
      .from(blockedUsers)
      .where(
        or(
          and(eq(blockedUsers.blockerId, uidA), eq(blockedUsers.blockedId, uidB)),
          and(eq(blockedUsers.blockerId, uidB), eq(blockedUsers.blockedId, uidA))
        )
      )
      .limit(1);
    return rows.length > 0;
  } catch (err) {
    sanitizeDbError(err, 'isBlockedBetween');
  }
}

export async function blockUser(blockerId: string, blockedId: string): Promise<void> {
  try {
    if (blockerId === blockedId) return;
    await db
      .insert(blockedUsers)
      .values({ blockerId, blockedId })
      .onConflictDoNothing();
  } catch (err) {
    sanitizeDbError(err, 'blockUser');
  }
}

export async function unblockUser(blockerId: string, blockedId: string): Promise<void> {
  try {
    await db
      .delete(blockedUsers)
      .where(and(eq(blockedUsers.blockerId, blockerId), eq(blockedUsers.blockedId, blockedId)));
  } catch (err) {
    sanitizeDbError(err, 'unblockUser');
  }
}

// ================= FRIENDS & FOLLOWS =================

export async function getFriendshipsAndRequests(userId: string) {
  try {
    const rows = await db
      .select()
      .from(friendRequests)
      .where(or(eq(friendRequests.senderId, userId), eq(friendRequests.receiverId, userId)))
      .orderBy(desc(friendRequests.createdAt));

    const userIds = Array.from(new Set(rows.flatMap((r) => [r.senderId, r.receiverId])));
    const profileMap = new Map<string, ApiUserProfile>();
    if (userIds.length > 0) {
      const profRows = await db
        .select({ user: users, profile: profiles })
        .from(users)
        .leftJoin(profiles, eq(users.uid, profiles.userId))
        .where(inArray(users.uid, userIds));
      for (const r of profRows) {
        profileMap.set(r.user.uid, mapRowToUserProfile(r.user, r.profile));
      }
    }

    const mapped = rows.map((r) => {
      const s = profileMap.get(r.senderId);
      const rec = profileMap.get(r.receiverId);
      return {
        id: r.id,
        senderId: r.senderId,
        receiverId: r.receiverId,
        status: r.status as 'pending' | 'accepted' | 'declined' | 'cancelled',
        senderDetails: s
          ? { displayName: s.displayName, photoURL: s.photoURL, city: s.city, profession: s.profession }
          : undefined,
        receiverDetails: rec
          ? { displayName: rec.displayName, photoURL: rec.photoURL, city: rec.city, profession: rec.profession }
          : undefined,
        createdAt: r.createdAt.toISOString(),
        updatedAt: r.updatedAt.toISOString(),
      };
    });

    return {
      receivedPending: mapped.filter((r) => r.receiverId === userId && r.status === 'pending'),
      sentPending: mapped.filter((r) => r.senderId === userId && r.status === 'pending'),
      accepted: mapped.filter((r) => r.status === 'accepted'),
    };
  } catch (err) {
    sanitizeDbError(err, 'getFriendshipsAndRequests');
  }
}

export async function sendFriendRequestRecord(senderId: string, receiverId: string) {
  try {
    if (senderId === receiverId) throw new Error('Action invalide.');
    const blocked = await isBlockedBetween(senderId, receiverId);
    if (blocked) throw new Error('Impossible d’envoyer une invitation à cet utilisateur.');

    const reqId = `friend_${[senderId, receiverId].sort().join('_')}`;
    await db
      .insert(friendRequests)
      .values({
        id: reqId,
        senderId,
        receiverId,
        status: 'pending',
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: friendRequests.id,
        set: {
          senderId,
          receiverId,
          status: 'pending',
          updatedAt: new Date(),
        },
      });

    const sender = await getUserProfileByUid(senderId);
    if (sender) {
      await createNotificationRecord({
        targetUserId: receiverId,
        type: 'friend_request',
        title: 'Nouvelle demande d’ami !',
        message: `${sender.displayName} vous a envoyé une demande d'ami.`,
        senderId: sender.uid,
        senderName: sender.displayName,
        senderPhoto: sender.photoURL,
        targetLink: 'Amis',
      });
    }

    return reqId;
  } catch (err) {
    sanitizeDbError(err, 'sendFriendRequestRecord');
  }
}

export async function acceptFriendRequestRecord(requestId: string, actingUserId: string) {
  try {
    const rows = await db.select().from(friendRequests).where(eq(friendRequests.id, requestId)).limit(1);
    const req = rows[0];
    if (!req) throw new Error('Demande introuvable.');
    if (req.receiverId !== actingUserId) throw new Error('Non autorisé à accepter cette demande.');

    await db
      .update(friendRequests)
      .set({ status: 'accepted', updatedAt: new Date() })
      .where(eq(friendRequests.id, requestId));

    await db
      .update(profiles)
      .set({ friendsCount: sql`${profiles.friendsCount} + 1` })
      .where(inArray(profiles.userId, [req.senderId, req.receiverId]));

    const receiver = await getUserProfileByUid(actingUserId);
    if (receiver) {
      await createNotificationRecord({
        targetUserId: req.senderId,
        type: 'friend_accept',
        title: 'Demande d’ami acceptée',
        message: `${receiver.displayName} a accepté votre demande d'ami.`,
        senderId: receiver.uid,
        senderName: receiver.displayName,
        senderPhoto: receiver.photoURL,
        targetLink: 'Amis',
      });
    }
    return req;
  } catch (err) {
    sanitizeDbError(err, 'acceptFriendRequestRecord');
  }
}

export async function deleteFriendRequestRecord(requestId: string, actingUserId: string) {
  try {
    const rows = await db.select().from(friendRequests).where(eq(friendRequests.id, requestId)).limit(1);
    const req = rows[0];
    if (!req) return;
    if (req.senderId !== actingUserId && req.receiverId !== actingUserId) {
      throw new Error('Non autorisé.');
    }
    const wasAccepted = req.status === 'accepted';
    await db.delete(friendRequests).where(eq(friendRequests.id, requestId));

    if (wasAccepted) {
      await db
        .update(profiles)
        .set({ friendsCount: sql`GREATEST(0, ${profiles.friendsCount} - 1)` })
        .where(inArray(profiles.userId, [req.senderId, req.receiverId]));
    }
  } catch (err) {
    sanitizeDbError(err, 'deleteFriendRequestRecord');
  }
}

export async function toggleFollowUserRecord(followerId: string, followingId: string) {
  try {
    const existing = await db
      .select()
      .from(follows)
      .where(and(eq(follows.followerId, followerId), eq(follows.followingId, followingId)))
      .limit(1);

    if (existing.length > 0) {
      await db
        .delete(follows)
        .where(and(eq(follows.followerId, followerId), eq(follows.followingId, followingId)));
      await db
        .update(profiles)
        .set({ followersCount: sql`GREATEST(0, ${profiles.followersCount} - 1)` })
        .where(eq(profiles.userId, followingId));
      await db
        .update(profiles)
        .set({ followingCount: sql`GREATEST(0, ${profiles.followingCount} - 1)` })
        .where(eq(profiles.userId, followerId));
      return false;
    } else {
      await db.insert(follows).values({ followerId, followingId });
      await db
        .update(profiles)
        .set({ followersCount: sql`${profiles.followersCount} + 1` })
        .where(eq(profiles.userId, followingId));
      await db
        .update(profiles)
        .set({ followingCount: sql`${profiles.followingCount} + 1` })
        .where(eq(profiles.userId, followerId));
      return true;
    }
  } catch (err) {
    sanitizeDbError(err, 'toggleFollowUserRecord');
  }
}

export async function getFollowingUserIds(userId: string): Promise<string[]> {
  try {
    const rows = await db.select().from(follows).where(eq(follows.followerId, userId));
    return rows.map((r) => r.followingId);
  } catch (err) {
    sanitizeDbError(err, 'getFollowingUserIds');
  }
}

// ================= POSTS, MEDIA, REACTIONS, COMMENTS =================

async function hydratePosts(postRows: Array<typeof posts.$inferSelect>) {
  if (postRows.length === 0) return [];
  const postIds = postRows.map((p) => p.id);
  const authorIds = Array.from(new Set(postRows.map((p) => p.authorId)));

  const [authorRows, mediaRows, reactionRows] = await Promise.all([
    db
      .select({ user: users, profile: profiles })
      .from(users)
      .leftJoin(profiles, eq(users.uid, profiles.userId))
      .where(inArray(users.uid, authorIds)),
    db.select().from(postMedia).where(inArray(postMedia.postId, postIds)),
    db.select().from(reactions).where(inArray(reactions.postId, postIds)),
  ]);

  const authorMap = new Map<string, ApiUserProfile>();
  for (const r of authorRows) {
    authorMap.set(r.user.uid, mapRowToUserProfile(r.user, r.profile));
  }

  const mediaMap = new Map<string, typeof postMedia.$inferSelect>();
  for (const m of mediaRows) {
    if (!mediaMap.has(m.postId)) mediaMap.set(m.postId, m);
  }

  const reactionsByPost = new Map<string, Record<string, string>>();
  const countsByPost = new Map<string, Record<string, number>>();
  for (const r of reactionRows) {
    const map = reactionsByPost.get(r.postId) || {};
    map[r.userId] = r.type;
    reactionsByPost.set(r.postId, map);

    const counts = countsByPost.get(r.postId) || {};
    counts[r.type] = (counts[r.type] || 0) + 1;
    countsByPost.set(r.postId, counts);
  }

  return postRows.map((p) => {
    const author = authorMap.get(p.authorId);
    const media = mediaMap.get(p.id);
    const reactMap = reactionsByPost.get(p.id) || {};
    const reactCounts = countsByPost.get(p.id) || {};
    const totalReactions = Object.keys(reactMap).length;
    return {
      id: p.id,
      authorId: p.authorId,
      authorName: author?.displayName || 'Membre AgoraLink',
      authorPhoto: author?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${p.authorId}`,
      authorRole: author?.role || 'member',
      content: p.content,
      mediaUrl: media?.url || undefined,
      mediaType: (media?.mediaType as 'image' | 'video') || 'none',
      bgGradient: p.bgGradient || undefined,
      privacy: (p.privacy as 'public' | 'friends' | 'only_me') || 'public',
      isAnnouncement: p.isAnnouncement,
      announcementPriority: p.announcementPriority as 'info' | 'nouveaute' | 'urgent' | undefined,
      sharedPost: p.sharedPostJson || undefined,
      tags: p.tags || [],
      likesCount: Math.max(p.likesCount, totalReactions),
      reactions: reactMap,
      reactionsCount: reactCounts,
      commentsCount: p.commentsCount,
      sharesCount: p.sharesCount,
      isFlagged: p.isFlagged,
      isEdited: p.isEdited,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
    };
  });
}

export async function getFeedPosts(viewerUid?: string, viewerIsAdmin = false) {
  try {
    let friendIds = new Set<string>();
    let blockedSet = new Set<string>();

    if (viewerUid) {
      const [friendRows, blockData] = await Promise.all([
        db
          .select()
          .from(friendRequests)
          .where(
            and(
              eq(friendRequests.status, 'accepted'),
              or(eq(friendRequests.senderId, viewerUid), eq(friendRequests.receiverId, viewerUid))
            )
          ),
        getBlockedRelationIds(viewerUid),
      ]);
      for (const f of friendRows) {
        friendIds.add(f.senderId === viewerUid ? f.receiverId : f.senderId);
      }
      for (const id of [...blockData.blockedByMe, ...blockData.blockedMe]) {
        blockedSet.add(id);
      }
    }

    const allRows = await db.select().from(posts).orderBy(desc(posts.createdAt)).limit(100);

    const visibleRows = allRows.filter((p) => {
      if (blockedSet.has(p.authorId)) return false;
      if (p.privacy === 'public') return true;
      if (!viewerUid) return false;
      if (viewerIsAdmin || p.authorId === viewerUid) return true;
      if (p.privacy === 'friends') return friendIds.has(p.authorId);
      return false; // 'only_me'
    });

    return await hydratePosts(visibleRows);
  } catch (err) {
    sanitizeDbError(err, 'getFeedPosts');
  }
}

export async function getSinglePost(postId: string) {
  try {
    const rows = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
    if (!rows[0]) return null;
    const hydrated = await hydratePosts(rows);
    return hydrated[0] || null;
  } catch (err) {
    sanitizeDbError(err, 'getSinglePost');
  }
}

export async function createPostRecord(data: {
  authorId: string;
  content: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'none';
  bgGradient?: string;
  privacy?: 'public' | 'friends' | 'only_me';
  isAnnouncement?: boolean;
  announcementPriority?: 'info' | 'nouveaute' | 'urgent';
  sharedPost?: unknown;
  tags?: string[];
}) {
  try {
    const postId = makeId('post');
    await db.insert(posts).values({
      id: postId,
      authorId: data.authorId,
      content: data.content,
      bgGradient: data.bgGradient || null,
      privacy: data.privacy || 'public',
      isAnnouncement: Boolean(data.isAnnouncement),
      announcementPriority: data.announcementPriority || null,
      sharedPostJson: data.sharedPost || null,
      tags: data.tags || [],
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    if (data.mediaUrl && data.mediaType && data.mediaType !== 'none') {
      await db.insert(postMedia).values({
        id: makeId('pmedia'),
        postId,
        url: data.mediaUrl,
        mediaType: data.mediaType,
      });
    }

    await db
      .update(profiles)
      .set({ postsCount: sql`${profiles.postsCount} + 1` })
      .where(eq(profiles.userId, data.authorId));

    return await getSinglePost(postId);
  } catch (err) {
    sanitizeDbError(err, 'createPostRecord');
  }
}

export async function editPostRecord(
  postId: string,
  actingUid: string,
  isAdmin: boolean,
  updates: { content?: string; bgGradient?: string | null; privacy?: 'public' | 'friends' | 'only_me' }
) {
  try {
    const existing = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
    if (!existing[0]) throw new Error('Publication introuvable.');
    if (existing[0].authorId !== actingUid && !isAdmin) {
      throw new Error('Non autorisé à modifier cette publication.');
    }

    await db
      .update(posts)
      .set({
        ...(updates.content !== undefined ? { content: updates.content } : {}),
        ...(updates.bgGradient !== undefined ? { bgGradient: updates.bgGradient } : {}),
        ...(updates.privacy !== undefined ? { privacy: updates.privacy } : {}),
        isEdited: true,
        updatedAt: new Date(),
      })
      .where(eq(posts.id, postId));

    return await getSinglePost(postId);
  } catch (err) {
    sanitizeDbError(err, 'editPostRecord');
  }
}

export async function deletePostRecord(postId: string, actingUid: string, isAdmin: boolean) {
  try {
    const existing = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
    if (!existing[0]) return null;
    if (existing[0].authorId !== actingUid && !isAdmin) {
      throw new Error('Non autorisé à supprimer cette publication.');
    }
    await db.delete(posts).where(eq(posts.id, postId));
    await db
      .update(profiles)
      .set({ postsCount: sql`GREATEST(0, ${profiles.postsCount} - 1)` })
      .where(eq(profiles.userId, existing[0].authorId));
    return existing[0];
  } catch (err) {
    sanitizeDbError(err, 'deletePostRecord');
  }
}

export async function flagPostRecord(postId: string, isFlagged: boolean, reporterId?: string, reason?: string) {
  try {
    await db.update(posts).set({ isFlagged, updatedAt: new Date() }).where(eq(posts.id, postId));
    if (isFlagged && reporterId) {
      await db.insert(postReports).values({
        id: makeId('rep'),
        postId,
        reporterId,
        reason: reason || 'Signalement utilisateur',
      });
    }
    return await getSinglePost(postId);
  } catch (err) {
    sanitizeDbError(err, 'flagPostRecord');
  }
}

export async function sharePostRecord(authorId: string, originalPostId: string, captionText?: string) {
  try {
    const original = await getSinglePost(originalPostId);
    if (!original) throw new Error('Publication originale introuvable.');
    if (original.privacy === 'only_me' && original.authorId !== authorId) {
      throw new Error('Cette publication privée ne peut pas être partagée.');
    }

    const sharedMeta = {
      id: original.id,
      authorId: original.authorId,
      authorName: original.authorName,
      authorPhoto: original.authorPhoto,
      authorRole: original.authorRole,
      content: original.content,
      mediaUrl: original.mediaUrl,
      mediaType: original.mediaType,
      createdAt: original.createdAt,
    };

    const newPost = await createPostRecord({
      authorId,
      content: captionText?.trim() || `A partagé la publication de ${original.authorName}`,
      privacy: 'public',
      sharedPost: sharedMeta,
    });

    await db
      .update(posts)
      .set({ sharesCount: sql`${posts.sharesCount} + 1` })
      .where(eq(posts.id, originalPostId));

    return newPost;
  } catch (err) {
    sanitizeDbError(err, 'sharePostRecord');
  }
}

export async function togglePostReactionRecord(postId: string, userId: string, reactionType: string) {
  try {
    const postRows = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
    const post = postRows[0];
    if (!post) throw new Error('Publication introuvable.');

    const existing = await db
      .select()
      .from(reactions)
      .where(and(eq(reactions.postId, postId), eq(reactions.userId, userId)))
      .limit(1);

    let action: 'added' | 'changed' | 'removed' = 'added';
    if (existing[0]) {
      if (existing[0].type === reactionType) {
        await db.delete(reactions).where(eq(reactions.id, existing[0].id));
        await db
          .update(posts)
          .set({ likesCount: sql`GREATEST(0, ${posts.likesCount} - 1)` })
          .where(eq(posts.id, postId));
        action = 'removed';
      } else {
        await db.update(reactions).set({ type: reactionType }).where(eq(reactions.id, existing[0].id));
        action = 'changed';
      }
    } else {
      await db.insert(reactions).values({ postId, userId, type: reactionType });
      await db
        .update(posts)
        .set({ likesCount: sql`${posts.likesCount} + 1` })
        .where(eq(posts.id, postId));
      action = 'added';
    }

    if (action !== 'removed' && post.authorId !== userId) {
      const actor = await getUserProfileByUid(userId);
      if (actor) {
        await createNotificationRecord({
          targetUserId: post.authorId,
          type: 'reaction',
          title: 'Nouvelle réaction à votre publication',
          message: `${actor.displayName} a réagi à votre publication.`,
          senderId: actor.uid,
          senderName: actor.displayName,
          senderPhoto: actor.photoURL,
          targetLink: 'Accueil',
        });
      }
    }

    return await getSinglePost(postId);
  } catch (err) {
    sanitizeDbError(err, 'togglePostReactionRecord');
  }
}

export async function getCommentsForTarget(targetId: string) {
  try {
    const rows = await db
      .select({ comment: comments, profile: profiles })
      .from(comments)
      .leftJoin(profiles, eq(comments.authorId, profiles.userId))
      .where(eq(comments.targetId, targetId))
      .orderBy(asc(comments.createdAt));

    return rows.map((r) => ({
      id: r.comment.id,
      targetId: r.comment.targetId,
      parentCommentId: r.comment.parentCommentId || undefined,
      authorId: r.comment.authorId,
      authorName: r.profile?.displayName || 'Membre AgoraLink',
      authorPhoto: r.profile?.photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${r.comment.authorId}`,
      content: r.comment.content,
      likesCount: r.comment.likesCount,
      likedBy: r.comment.likedBy || [],
      createdAt: r.comment.createdAt.toISOString(),
    }));
  } catch (err) {
    sanitizeDbError(err, 'getCommentsForTarget');
  }
}

export async function addCommentRecord(data: {
  targetId: string;
  targetType: 'post' | 'reel';
  parentCommentId?: string;
  authorId: string;
  content: string;
}) {
  try {
    const commentId = makeId('comm');
    await db.insert(comments).values({
      id: commentId,
      postId: data.targetType === 'post' ? data.targetId : null,
      targetType: data.targetType,
      targetId: data.targetId,
      parentCommentId: data.parentCommentId || null,
      authorId: data.authorId,
      content: data.content,
    });

    if (data.targetType === 'post') {
      await db
        .update(posts)
        .set({ commentsCount: sql`${posts.commentsCount} + 1` })
        .where(eq(posts.id, data.targetId));

      const pRows = await db.select().from(posts).where(eq(posts.id, data.targetId)).limit(1);
      const actor = await getUserProfileByUid(data.authorId);

      if (data.parentCommentId) {
        const parentRows = await db
          .select()
          .from(comments)
          .where(eq(comments.id, data.parentCommentId))
          .limit(1);
        if (parentRows[0] && parentRows[0].authorId !== data.authorId && actor) {
          await createNotificationRecord({
            targetUserId: parentRows[0].authorId,
            type: 'reply',
            title: 'Nouvelle réponse à votre commentaire',
            message: `${actor.displayName} a répondu : "${data.content.slice(0, 70)}"`,
            senderId: actor.uid,
            senderName: actor.displayName,
            senderPhoto: actor.photoURL,
            targetLink: 'Accueil',
          });
        }
      } else if (pRows[0] && pRows[0].authorId !== data.authorId && actor) {
        await createNotificationRecord({
          targetUserId: pRows[0].authorId,
          type: 'comment',
          title: 'Nouveau commentaire',
          message: `${actor.displayName} a commenté : "${data.content.slice(0, 70)}"`,
          senderId: actor.uid,
          senderName: actor.displayName,
          senderPhoto: actor.photoURL,
          targetLink: 'Accueil',
        });
      }
    } else {
      await db
        .update(reels)
        .set({ commentsCount: sql`${reels.commentsCount} + 1` })
        .where(eq(reels.id, data.targetId));
    }

    const author = await getUserProfileByUid(data.authorId);
    return {
      id: commentId,
      targetId: data.targetId,
      parentCommentId: data.parentCommentId,
      authorId: data.authorId,
      authorName: author?.displayName || 'Membre AgoraLink',
      authorPhoto: author?.photoURL || '',
      content: data.content,
      likesCount: 0,
      likedBy: [],
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    sanitizeDbError(err, 'addCommentRecord');
  }
}

export async function toggleLikeCommentRecord(commentId: string, userId: string) {
  try {
    const rows = await db.select().from(comments).where(eq(comments.id, commentId)).limit(1);
    const comm = rows[0];
    if (!comm) return null;
    const likedBy = new Set<string>(comm.likedBy || []);
    if (likedBy.has(userId)) {
      likedBy.delete(userId);
    } else {
      likedBy.add(userId);
    }
    const nextArr = Array.from(likedBy);
    await db
      .update(comments)
      .set({ likedBy: nextArr, likesCount: nextArr.length })
      .where(eq(comments.id, commentId));
    return { id: commentId, likesCount: nextArr.length, likedBy: nextArr };
  } catch (err) {
    sanitizeDbError(err, 'toggleLikeCommentRecord');
  }
}

// ================= STORIES =================

export async function getActiveStories() {
  try {
    const now = new Date();
    const rows = await db
      .select({ story: stories, profile: profiles })
      .from(stories)
      .leftJoin(profiles, eq(stories.authorId, profiles.userId))
      .where(gt(stories.expiresAt, now))
      .orderBy(desc(stories.createdAt));

    return rows.map((r) => ({
      id: r.story.id,
      authorId: r.story.authorId,
      authorName: r.profile?.displayName || 'Membre AgoraLink',
      authorPhoto: r.profile?.photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${r.story.authorId}`,
      type: r.story.type as 'text' | 'image' | 'video',
      content: r.story.content || undefined,
      mediaUrl: r.story.mediaUrl || undefined,
      gradient: r.story.gradient || undefined,
      viewsCount: r.story.viewsCount,
      viewers: r.story.viewers || [],
      reactions: r.story.reactions || {},
      createdAt: r.story.createdAt.toISOString(),
      expiresAt: r.story.expiresAt.toISOString(),
    }));
  } catch (err) {
    sanitizeDbError(err, 'getActiveStories');
  }
}

export async function createStoryRecord(data: {
  authorId: string;
  type: 'text' | 'image' | 'video';
  content?: string;
  mediaUrl?: string;
  gradient?: string;
}) {
  try {
    const storyId = makeId('story');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);

    await db.insert(stories).values({
      id: storyId,
      authorId: data.authorId,
      type: data.type,
      content: data.content || null,
      mediaUrl: data.mediaUrl || null,
      gradient: data.gradient || null,
      createdAt: now,
      expiresAt,
    });

    const author = await getUserProfileByUid(data.authorId);
    return {
      id: storyId,
      authorId: data.authorId,
      authorName: author?.displayName || 'Membre AgoraLink',
      authorPhoto: author?.photoURL || '',
      type: data.type,
      content: data.content,
      mediaUrl: data.mediaUrl,
      gradient: data.gradient,
      viewsCount: 0,
      viewers: [],
      reactions: {},
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
    };
  } catch (err) {
    sanitizeDbError(err, 'createStoryRecord');
  }
}

export async function recordStoryViewRecord(storyId: string, viewer: ApiUserProfile) {
  try {
    const rows = await db.select().from(stories).where(eq(stories.id, storyId)).limit(1);
    const s = rows[0];
    if (!s || s.authorId === viewer.uid) return;
    const viewers = s.viewers || [];
    if (viewers.some((v) => v.uid === viewer.uid)) return;
    const updated = [
      ...viewers,
      {
        uid: viewer.uid,
        displayName: viewer.displayName,
        photoURL: viewer.photoURL,
        viewedAt: new Date().toISOString(),
      },
    ];
    await db
      .update(stories)
      .set({ viewers: updated, viewsCount: updated.length })
      .where(eq(stories.id, storyId));
  } catch (err) {
    sanitizeDbError(err, 'recordStoryViewRecord');
  }
}

export async function reactToStoryRecord(storyId: string, userId: string, emoji: string) {
  try {
    const rows = await db.select().from(stories).where(eq(stories.id, storyId)).limit(1);
    const s = rows[0];
    if (!s) return;
    const updated = { ...(s.reactions || {}), [userId]: emoji };
    await db.update(stories).set({ reactions: updated }).where(eq(stories.id, storyId));
  } catch (err) {
    sanitizeDbError(err, 'reactToStoryRecord');
  }
}

export async function deleteStoryRecord(storyId: string, actingUid: string, isAdmin: boolean) {
  try {
    const rows = await db.select().from(stories).where(eq(stories.id, storyId)).limit(1);
    if (!rows[0]) return;
    if (rows[0].authorId !== actingUid && !isAdmin) throw new Error('Non autorisé.');
    await db.delete(stories).where(eq(stories.id, storyId));
  } catch (err) {
    sanitizeDbError(err, 'deleteStoryRecord');
  }
}

// ================= REELS =================

export async function getAllReels() {
  try {
    const rows = await db
      .select({ reel: reels, user: users, profile: profiles })
      .from(reels)
      .leftJoin(users, eq(reels.authorId, users.uid))
      .leftJoin(profiles, eq(reels.authorId, profiles.userId))
      .orderBy(desc(reels.createdAt));

    return rows.map((r) => ({
      id: r.reel.id,
      authorId: r.reel.authorId,
      authorName: r.profile?.displayName || 'Membre AgoraLink',
      authorPhoto: r.profile?.photoUrl || `https://api.dicebear.com/7.x/avataaars/svg?seed=${r.reel.authorId}`,
      authorRole: (r.user?.role as 'admin' | 'member') || 'member',
      videoUrl: r.reel.videoUrl,
      title: r.reel.title,
      caption: r.reel.caption || undefined,
      soundTitle: r.reel.soundTitle || undefined,
      likesCount: r.reel.likesCount,
      commentsCount: r.reel.commentsCount,
      sharesCount: r.reel.sharesCount,
      isFlagged: r.reel.isFlagged,
      createdAt: r.reel.createdAt.toISOString(),
    }));
  } catch (err) {
    sanitizeDbError(err, 'getAllReels');
  }
}

export async function createReelRecord(data: {
  authorId: string;
  videoUrl: string;
  title: string;
  caption?: string;
  soundTitle?: string;
}) {
  try {
    const reelId = makeId('reel');
    await db.insert(reels).values({
      id: reelId,
      authorId: data.authorId,
      videoUrl: data.videoUrl,
      title: data.title,
      caption: data.caption || null,
      soundTitle: data.soundTitle || 'Son original - AgoraLink',
    });

    await db
      .update(profiles)
      .set({ reelsCount: sql`${profiles.reelsCount} + 1` })
      .where(eq(profiles.userId, data.authorId));

    const author = await getUserProfileByUid(data.authorId);
    return {
      id: reelId,
      authorId: data.authorId,
      authorName: author?.displayName || 'Membre AgoraLink',
      authorPhoto: author?.photoURL || '',
      authorRole: author?.role || 'member',
      videoUrl: data.videoUrl,
      title: data.title,
      caption: data.caption,
      soundTitle: data.soundTitle || 'Son original - AgoraLink',
      likesCount: 0,
      commentsCount: 0,
      sharesCount: 0,
      isFlagged: false,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    sanitizeDbError(err, 'createReelRecord');
  }
}

export async function deleteReelRecord(reelId: string, actingUid: string, isAdmin: boolean) {
  try {
    const rows = await db.select().from(reels).where(eq(reels.id, reelId)).limit(1);
    if (!rows[0]) return;
    if (rows[0].authorId !== actingUid && !isAdmin) throw new Error('Non autorisé.');
    await db.delete(reels).where(eq(reels.id, reelId));
    await db
      .update(profiles)
      .set({ reelsCount: sql`GREATEST(0, ${profiles.reelsCount} - 1)` })
      .where(eq(profiles.userId, rows[0].authorId));
  } catch (err) {
    sanitizeDbError(err, 'deleteReelRecord');
  }
}

export async function toggleLikeReelRecord(reelId: string, userId: string) {
  try {
    const rows = await db.select().from(reels).where(eq(reels.id, reelId)).limit(1);
    const reel = rows[0];
    if (!reel) return false;
    const likedSet = new Set<string>(reel.likedBy || []);
    let liked = false;
    if (likedSet.has(userId)) {
      likedSet.delete(userId);
      liked = false;
    } else {
      likedSet.add(userId);
      liked = true;
    }
    const nextArr = Array.from(likedSet);
    await db
      .update(reels)
      .set({ likedBy: nextArr, likesCount: nextArr.length })
      .where(eq(reels.id, reelId));
    return liked;
  } catch (err) {
    sanitizeDbError(err, 'toggleLikeReelRecord');
  }
}

export async function isReelLikedByUser(reelId: string, userId: string): Promise<boolean> {
  try {
    const rows = await db.select().from(reels).where(eq(reels.id, reelId)).limit(1);
    const reel = rows[0];
    return Boolean(reel?.likedBy?.includes(userId));
  } catch (err) {
    sanitizeDbError(err, 'isReelLikedByUser');
  }
}

// ================= ANNOUNCEMENTS =================

export async function getAllAnnouncements() {
  try {
    const rows = await db
      .select({ annonce: announcements, profile: profiles })
      .from(announcements)
      .leftJoin(profiles, eq(announcements.authorId, profiles.userId))
      .orderBy(desc(announcements.createdAt));

    return rows.map((r) => ({
      id: r.annonce.id,
      authorId: r.annonce.authorId,
      authorName: r.profile?.displayName || 'Administration AgoraLink',
      authorPhoto: r.profile?.photoUrl || '/assets/aistudio/file_000000002f408208949abb63083d2ace_b4ebc3e9_b4ebc3e9.webp',
      title: r.annonce.title,
      content: r.annonce.content,
      mediaUrl: r.annonce.mediaUrl || undefined,
      mediaType: (r.annonce.mediaType as 'image' | 'video' | 'none') || 'none',
      priority: (r.annonce.priority as 'info' | 'nouveaute' | 'urgent') || 'info',
      pinned: r.annonce.pinned,
      createdAt: r.annonce.createdAt.toISOString(),
      updatedAt: r.annonce.updatedAt.toISOString(),
    }));
  } catch (err) {
    sanitizeDbError(err, 'getAllAnnouncements');
  }
}

export async function createAnnouncementRecord(
  admin: ApiUserProfile,
  data: {
    title: string;
    content: string;
    mediaUrl?: string;
    mediaType?: 'image' | 'video' | 'none';
    priority?: 'info' | 'nouveaute' | 'urgent';
    pinned?: boolean;
  }
) {
  try {
    const annonceId = makeId('annonce');
    await db.insert(announcements).values({
      id: annonceId,
      authorId: admin.uid,
      title: data.title,
      content: data.content,
      mediaUrl: data.mediaUrl || null,
      mediaType: data.mediaType || (data.mediaUrl ? 'image' : 'none'),
      priority: data.priority || 'info',
      pinned: data.pinned ?? true,
    });

    const post = await createPostRecord({
      authorId: admin.uid,
      content: `📢 [ANNONCE OFFICIELLE : ${data.title}]\n\n${data.content}`,
      mediaUrl: data.mediaUrl,
      mediaType: data.mediaType || (data.mediaUrl ? 'image' : 'none'),
      isAnnouncement: true,
      announcementPriority: data.priority || 'info',
      privacy: 'public',
      tags: ['AnnonceOfficielle', 'AgoraLink', data.priority || 'Info'],
    });

    const notif = await createNotificationRecord({
      targetUserId: 'all',
      type: 'admin',
      title: `📢 Annonce : ${data.title}`,
      message: data.content.slice(0, 150) + (data.content.length > 150 ? '...' : ''),
      senderId: admin.uid,
      senderName: admin.displayName,
      senderPhoto: admin.photoURL,
      targetLink: 'Accueil',
    });

    return { annonceId, post, notif };
  } catch (err) {
    sanitizeDbError(err, 'createAnnouncementRecord');
  }
}

export async function editAnnouncementRecord(
  annonceId: string,
  updates: Partial<{ title: string; content: string; priority: string; pinned: boolean }>
) {
  try {
    await db
      .update(announcements)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(announcements.id, annonceId));
  } catch (err) {
    sanitizeDbError(err, 'editAnnouncementRecord');
  }
}

export async function deleteAnnouncementRecord(annonceId: string) {
  try {
    await db.delete(announcements).where(eq(announcements.id, annonceId));
  } catch (err) {
    sanitizeDbError(err, 'deleteAnnouncementRecord');
  }
}

// ================= FAVORITES =================

export async function getFavoritePostIds(userId: string): Promise<string[]> {
  try {
    const rows = await db.select().from(favorites).where(eq(favorites.userId, userId));
    return rows.map((r) => r.postId);
  } catch (err) {
    sanitizeDbError(err, 'getFavoritePostIds');
  }
}

export async function toggleFavoriteRecord(userId: string, postId: string): Promise<boolean> {
  try {
    const favId = `${userId}_${postId}`;
    const existing = await db.select().from(favorites).where(eq(favorites.id, favId)).limit(1);
    if (existing[0]) {
      await db.delete(favorites).where(eq(favorites.id, favId));
      return false;
    } else {
      await db.insert(favorites).values({ id: favId, userId, postId });
      return true;
    }
  } catch (err) {
    sanitizeDbError(err, 'toggleFavoriteRecord');
  }
}

// ================= MESSENGER (CONVERSATIONS, MESSAGES, RECEIPTS, ATTACHMENTS) =================

export async function getConversationMemberIds(conversationId: string): Promise<string[]> {
  try {
    const rows = await db
      .select()
      .from(conversationMembers)
      .where(eq(conversationMembers.conversationId, conversationId));
    return rows.map((r) => r.userId);
  } catch (err) {
    sanitizeDbError(err, 'getConversationMemberIds');
  }
}

export async function getConversationsForUser(userId: string, includeArchived = false) {
  try {
    const myMemberships = await db
      .select()
      .from(conversationMembers)
      .where(eq(conversationMembers.userId, userId));

    if (myMemberships.length === 0) return [];
    const convIds = myMemberships.map((m) => m.conversationId);

    const [convRows, allMembers, blockData] = await Promise.all([
      db
        .select()
        .from(conversations)
        .where(inArray(conversations.id, convIds))
        .orderBy(desc(conversations.updatedAt)),
      db.select().from(conversationMembers).where(inArray(conversationMembers.conversationId, convIds)),
      getBlockedRelationIds(userId),
    ]);

    const blockedSet = new Set([...blockData.blockedByMe, ...blockData.blockedMe]);
    const participantUids = Array.from(new Set(allMembers.map((m) => m.userId)));
    const profileMap = new Map<string, ApiUserProfile>();

    if (participantUids.length > 0) {
      const profRows = await db
        .select({ user: users, profile: profiles })
        .from(users)
        .leftJoin(profiles, eq(users.uid, profiles.userId))
        .where(inArray(users.uid, participantUids));
      for (const r of profRows) {
        profileMap.set(r.user.uid, mapRowToUserProfile(r.user, r.profile));
      }
    }

    const myMembershipMap = new Map(myMemberships.map((m) => [m.conversationId, m]));

    return convRows
      .filter((conv) => {
        const myMem = myMembershipMap.get(conv.id);
        if (!includeArchived && myMem?.isArchived) return false;
        return true;
      })
      .map((conv) => {
        const convMems = allMembers.filter((m) => m.conversationId === conv.id);
        const participants = convMems.map((m) => m.userId);
        const participantDetails: Record<string, { displayName: string; photoURL: string; email: string; isOnline?: boolean; lastSeenAt?: string }> = {};
        for (const uid of participants) {
          const p = profileMap.get(uid);
          participantDetails[uid] = {
            displayName: p?.displayName || 'Membre AgoraLink',
            photoURL: p?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${uid}`,
            email: p?.email || '',
            isOnline: p?.isOnline ?? false,
            lastSeenAt: p?.lastSeenAt,
          };
        }
        const myMem = myMembershipMap.get(conv.id);
        const otherUid = participants.find((p) => p !== userId);
        return {
          id: conv.id,
          participants,
          participantDetails,
          lastMessage: conv.lastMessage || 'Nouvelle discussion',
          lastMessageTime: conv.lastMessageAt.toISOString(),
          unreadCount: myMem?.unreadCount ?? 0,
          isArchived: myMem?.isArchived ?? false,
          isBlocked: otherUid ? blockedSet.has(otherUid) : false,
          unreadBy: (myMem?.unreadCount ?? 0) > 0 ? [userId] : [],
          updatedAt: conv.updatedAt.toISOString(),
        };
      });
  } catch (err) {
    sanitizeDbError(err, 'getConversationsForUser');
  }
}

export async function getOrCreateConversationRecord(currentUid: string, targetUid: string) {
  try {
    if (currentUid === targetUid) throw new Error('Impossible de démarrer une conversation avec vous-même.');
    const blocked = await isBlockedBetween(currentUid, targetUid);
    if (blocked) {
      throw new Error('Communication bloquée entre ces deux utilisateurs.');
    }

    const convId = [currentUid, targetUid].sort().join('_');
    const existing = await db.select().from(conversations).where(eq(conversations.id, convId)).limit(1);

    if (!existing[0]) {
      await db.insert(conversations).values({
        id: convId,
        lastMessage: 'Début de votre conversation',
        lastMessageAt: new Date(),
        createdAt: new Date(),
        updatedAt: new Date(),
      });

      await db
        .insert(conversationMembers)
        .values([
          { conversationId: convId, userId: currentUid },
          { conversationId: convId, userId: targetUid },
        ])
        .onConflictDoNothing();

      const starter = await getUserProfileByUid(currentUid);
      if (starter) {
        await createNotificationRecord({
          targetUserId: targetUid,
          type: 'conversation',
          title: 'Nouvelle demande de discussion',
          message: `${starter.displayName} a démarré une conversation avec vous.`,
          senderId: starter.uid,
          senderName: starter.displayName,
          senderPhoto: starter.photoURL,
          targetLink: 'Messages',
        });
      }
    } else {
      // Unarchive for current user if they explicitly reopen it
      await db
        .update(conversationMembers)
        .set({ isArchived: false })
        .where(and(eq(conversationMembers.conversationId, convId), eq(conversationMembers.userId, currentUid)));
    }

    return convId;
  } catch (err) {
    sanitizeDbError(err, 'getOrCreateConversationRecord');
  }
}

export async function getMessagesForConversation(conversationId: string, viewerUid: string) {
  try {
    const members = await getConversationMemberIds(conversationId);
    if (!members.includes(viewerUid)) {
      throw new Error('Accès refusé à cette conversation.');
    }

    const msgRows = await db
      .select()
      .from(messages)
      .where(eq(messages.conversationId, conversationId))
      .orderBy(asc(messages.createdAt))
      .limit(150);

    if (msgRows.length === 0) return [];

    const msgIds = msgRows.map((m) => m.id);
    const senderIds = Array.from(new Set(msgRows.map((m) => m.senderId)));

    const [attachments, receipts, profRows] = await Promise.all([
      db.select().from(messageAttachments).where(inArray(messageAttachments.messageId, msgIds)),
      db.select().from(messageReceipts).where(inArray(messageReceipts.messageId, msgIds)),
      db
        .select({ user: users, profile: profiles })
        .from(users)
        .leftJoin(profiles, eq(users.uid, profiles.userId))
        .where(inArray(users.uid, senderIds)),
    ]);

    const profMap = new Map<string, ApiUserProfile>();
    for (const r of profRows) profMap.set(r.user.uid, mapRowToUserProfile(r.user, r.profile));

    const attachMap = new Map<string, Array<typeof messageAttachments.$inferSelect>>();
    for (const a of attachments) {
      const list = attachMap.get(a.messageId) || [];
      list.push(a);
      attachMap.set(a.messageId, list);
    }

    const receiptMap = new Map<string, Array<typeof messageReceipts.$inferSelect>>();
    for (const r of receipts) {
      const list = receiptMap.get(r.messageId) || [];
      list.push(r);
      receiptMap.set(r.messageId, list);
    }

    const msgById = new Map(msgRows.map((m) => [m.id, m]));

    return msgRows.map((m) => {
      const sender = profMap.get(m.senderId);
      const msgAtts = attachMap.get(m.id) || [];
      const firstAtt = msgAtts[0];
      const msgRecs = receiptMap.get(m.id) || [];

      // Determine aggregate delivery status for sender
      let receiptStatus: 'sent' | 'delivered' | 'read' = 'sent';
      if (msgRecs.some((r) => r.status === 'read')) receiptStatus = 'read';
      else if (msgRecs.some((r) => r.status === 'delivered')) receiptStatus = 'delivered';

      const replyParent = m.replyToMessageId ? msgById.get(m.replyToMessageId) : undefined;
      const replyParentAuthor = replyParent ? profMap.get(replyParent.senderId) : undefined;

      return {
        id: m.id,
        conversationId: m.conversationId,
        senderId: m.senderId,
        senderName: sender?.displayName || 'Membre AgoraLink',
        senderPhoto: sender?.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${m.senderId}`,
        text: m.isDeleted ? 'Ce message a été supprimé' : m.text,
        isDeleted: m.isDeleted,
        replyToMessageId: m.replyToMessageId || undefined,
        replyPreview: replyParent
          ? {
              id: replyParent.id,
              senderName: replyParentAuthor?.displayName || 'Membre',
              text: replyParent.isDeleted ? 'Message supprimé' : replyParent.text,
            }
          : undefined,
        mediaUrl: m.isDeleted ? undefined : firstAtt?.url,
        mediaType: m.isDeleted ? undefined : (firstAtt?.mediaType as 'image' | 'video' | undefined),
        attachments: m.isDeleted
          ? []
          : msgAtts.map((a) => ({
              id: a.id,
              url: a.url,
              mediaType: a.mediaType as 'image' | 'video',
              fileName: a.fileName || undefined,
            })),
        receiptStatus,
        isRead: receiptStatus === 'read',
        createdAt: m.createdAt.toISOString(),
      };
    });
  } catch (err) {
    sanitizeDbError(err, 'getMessagesForConversation');
  }
}

export async function sendMessageRecord(
  conversationId: string,
  senderId: string,
  data: {
    text: string;
    replyToMessageId?: string;
    mediaUrl?: string;
    mediaType?: 'image' | 'video';
    fileName?: string;
  },
  isRecipientOnlineFn: (uid: string) => boolean
) {
  try {
    const memberIds = await getConversationMemberIds(conversationId);
    if (!memberIds.includes(senderId)) {
      throw new Error('Vous n’appartenez pas à cette conversation.');
    }

    const otherIds = memberIds.filter((id) => id !== senderId);
    for (const otherId of otherIds) {
      if (await isBlockedBetween(senderId, otherId)) {
        throw new Error('Impossible d’envoyer un message : un utilisateur a bloqué l’autre.');
      }
    }

    const msgId = makeId('msg');
    const now = new Date();

    await db.insert(messages).values({
      id: msgId,
      conversationId,
      senderId,
      replyToMessageId: data.replyToMessageId || null,
      text: data.text || '',
      createdAt: now,
      updatedAt: now,
    });

    if (data.mediaUrl && data.mediaType) {
      await db.insert(messageAttachments).values({
        id: makeId('matt'),
        messageId: msgId,
        url: data.mediaUrl,
        mediaType: data.mediaType,
        fileName: data.fileName || null,
      });
    }

    // Create receipts for all recipients
    let aggregateStatus: 'sent' | 'delivered' | 'read' = 'sent';
    for (const recipientId of otherIds) {
      const online = isRecipientOnlineFn(recipientId);
      const status = online ? 'delivered' : 'sent';
      if (online) aggregateStatus = 'delivered';
      await db.insert(messageReceipts).values({
        messageId: msgId,
        userId: recipientId,
        status,
        deliveredAt: online ? now : null,
      });

      // Increment unread count & unarchive for recipient
      await db
        .update(conversationMembers)
        .set({
          unreadCount: sql`${conversationMembers.unreadCount} + 1`,
          isArchived: false,
        })
        .where(
          and(
            eq(conversationMembers.conversationId, conversationId),
            eq(conversationMembers.userId, recipientId)
          )
        );
    }

    const previewText =
      data.text.trim() ||
      (data.mediaType === 'video' ? '🎥 Vidéo partagée' : data.mediaType === 'image' ? '📷 Photo partagée' : 'Message');

    await db
      .update(conversations)
      .set({
        lastMessage: previewText,
        lastMessageAt: now,
        updatedAt: now,
      })
      .where(eq(conversations.id, conversationId));

    const sender = await getUserProfileByUid(senderId);

    // Persistent notification for recipients
    for (const recipientId of otherIds) {
      if (sender) {
        await createNotificationRecord({
          targetUserId: recipientId,
          type: 'message',
          title: `Nouveau message de ${sender.displayName}`,
          message: previewText.slice(0, 120),
          senderId: sender.uid,
          senderName: sender.displayName,
          senderPhoto: sender.photoURL,
          targetLink: 'Messages',
        });
      }
    }

    let replyPreview: { id: string; senderName: string; text: string } | undefined;
    if (data.replyToMessageId) {
      const parentRows = await db
        .select()
        .from(messages)
        .where(eq(messages.id, data.replyToMessageId))
        .limit(1);
      if (parentRows[0]) {
        const parentAuthor = await getUserProfileByUid(parentRows[0].senderId);
        replyPreview = {
          id: parentRows[0].id,
          senderName: parentAuthor?.displayName || 'Membre',
          text: parentRows[0].isDeleted ? 'Message supprimé' : parentRows[0].text,
        };
      }
    }

    return {
      memberIds,
      message: {
        id: msgId,
        conversationId,
        senderId,
        senderName: sender?.displayName || 'Membre AgoraLink',
        senderPhoto: sender?.photoURL || '',
        text: data.text,
        isDeleted: false,
        replyToMessageId: data.replyToMessageId,
        replyPreview,
        mediaUrl: data.mediaUrl,
        mediaType: data.mediaType,
        receiptStatus: aggregateStatus,
        isRead: false,
        createdAt: now.toISOString(),
      },
    };
  } catch (err) {
    sanitizeDbError(err, 'sendMessageRecord');
  }
}

export async function markConversationAsReadRecord(conversationId: string, userId: string) {
  try {
    const memberIds = await getConversationMemberIds(conversationId);
    if (!memberIds.includes(userId)) throw new Error('Accès refusé.');

    const now = new Date();
    await db
      .update(conversationMembers)
      .set({ unreadCount: 0, lastReadAt: now })
      .where(and(eq(conversationMembers.conversationId, conversationId), eq(conversationMembers.userId, userId)));

    const convMsgRows = await db
      .select({ id: messages.id, senderId: messages.senderId })
      .from(messages)
      .where(eq(messages.conversationId, conversationId));

    const otherMsgIds = convMsgRows.filter((m) => m.senderId !== userId).map((m) => m.id);
    if (otherMsgIds.length > 0) {
      await db
        .update(messageReceipts)
        .set({ status: 'read', readAt: now, deliveredAt: now })
        .where(and(inArray(messageReceipts.messageId, otherMsgIds), eq(messageReceipts.userId, userId)));
    }

    return { memberIds, readMessageIds: otherMsgIds, readAt: now.toISOString() };
  } catch (err) {
    sanitizeDbError(err, 'markConversationAsReadRecord');
  }
}

export async function deleteMessageRecord(messageId: string, actingUid: string, isAdmin: boolean) {
  try {
    const rows = await db.select().from(messages).where(eq(messages.id, messageId)).limit(1);
    const msg = rows[0];
    if (!msg) throw new Error('Message introuvable.');
    if (msg.senderId !== actingUid && !isAdmin) {
      throw new Error('Vous ne pouvez supprimer que vos propres messages.');
    }

    await db
      .update(messages)
      .set({ isDeleted: true, text: 'Ce message a été supprimé', updatedAt: new Date() })
      .where(eq(messages.id, messageId));
    await db.delete(messageAttachments).where(eq(messageAttachments.messageId, messageId));

    const memberIds = await getConversationMemberIds(msg.conversationId);
    return { conversationId: msg.conversationId, memberIds };
  } catch (err) {
    sanitizeDbError(err, 'deleteMessageRecord');
  }
}

export async function archiveConversationRecord(conversationId: string, userId: string, isArchived: boolean) {
  try {
    await db
      .update(conversationMembers)
      .set({ isArchived })
      .where(and(eq(conversationMembers.conversationId, conversationId), eq(conversationMembers.userId, userId)));
  } catch (err) {
    sanitizeDbError(err, 'archiveConversationRecord');
  }
}

export async function deleteConversationRecord(conversationId: string, actingUid: string, isAdmin: boolean) {
  try {
    const memberIds = await getConversationMemberIds(conversationId);
    if (!memberIds.includes(actingUid) && !isAdmin) {
      throw new Error('Non autorisé à supprimer cette conversation.');
    }
    await db.delete(conversations).where(eq(conversations.id, conversationId));
    return memberIds;
  } catch (err) {
    sanitizeDbError(err, 'deleteConversationRecord');
  }
}

// ================= NOTIFICATIONS =================

export async function getNotificationsForUser(userId: string) {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(or(eq(notifications.targetUserId, userId), eq(notifications.targetUserId, 'all')))
      .orderBy(desc(notifications.createdAt))
      .limit(60);

    return rows.map((n) => {
      const readByArr = n.readBy || [];
      const isRead = n.targetUserId === 'all' ? readByArr.includes(userId) : n.read;
      return {
        id: n.id,
        targetUserId: n.targetUserId,
        type: n.type,
        title: n.title,
        message: n.message,
        senderId: n.senderId || undefined,
        senderName: n.senderName || undefined,
        senderPhoto: n.senderPhoto || undefined,
        targetLink: n.targetLink || undefined,
        read: isRead,
        createdAt: n.createdAt.toISOString(),
      };
    });
  } catch (err) {
    sanitizeDbError(err, 'getNotificationsForUser');
  }
}

export async function createNotificationRecord(data: {
  targetUserId: string;
  type: string;
  title: string;
  message: string;
  senderId?: string;
  senderName?: string;
  senderPhoto?: string;
  targetLink?: string;
}) {
  try {
    const id = makeId('notif');
    const now = new Date();
    await db.insert(notifications).values({
      id,
      targetUserId: data.targetUserId,
      type: data.type,
      title: data.title,
      message: data.message,
      senderId: data.senderId || null,
      senderName: data.senderName || null,
      senderPhoto: data.senderPhoto || null,
      targetLink: data.targetLink || null,
      readBy: [],
      read: false,
      createdAt: now,
    });
    return {
      id,
      ...data,
      read: false,
      createdAt: now.toISOString(),
    };
  } catch (err) {
    sanitizeDbError(err, 'createNotificationRecord');
  }
}

export async function markNotificationReadRecord(notifId: string, userId: string) {
  try {
    const rows = await db.select().from(notifications).where(eq(notifications.id, notifId)).limit(1);
    const n = rows[0];
    if (!n) return;
    if (n.targetUserId === 'all') {
      const nextReadBy = Array.from(new Set([...(n.readBy || []), userId]));
      await db.update(notifications).set({ readBy: nextReadBy }).where(eq(notifications.id, notifId));
    } else if (n.targetUserId === userId) {
      await db.update(notifications).set({ read: true }).where(eq(notifications.id, notifId));
    }
  } catch (err) {
    sanitizeDbError(err, 'markNotificationReadRecord');
  }
}

export async function markAllNotificationsReadRecord(userId: string) {
  try {
    await db
      .update(notifications)
      .set({ read: true })
      .where(and(eq(notifications.targetUserId, userId), eq(notifications.read, false)));

    const broadcastRows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.targetUserId, 'all'));

    for (const b of broadcastRows) {
      const readBy = b.readBy || [];
      if (!readBy.includes(userId)) {
        await db
          .update(notifications)
          .set({ readBy: [...readBy, userId] })
          .where(eq(notifications.id, b.id));
      }
    }
  } catch (err) {
    sanitizeDbError(err, 'markAllNotificationsReadRecord');
  }
}

// ================= INCREMENTAL DELTA SYNC (VERCEL POLLING & RECONNECT) =================

export async function getRealtimeDelta(viewerUid: string | undefined, viewerIsAdmin: boolean, activeConversationId?: string) {
  try {
    const [postsList, storiesList, announcementsList, usersList] = await Promise.all([
      getFeedPosts(viewerUid, viewerIsAdmin),
      getActiveStories(),
      getAllAnnouncements(),
      getAllUserProfiles(),
    ]);

    let conversationsList: Awaited<ReturnType<typeof getConversationsForUser>> = [];
    let messagesList: Awaited<ReturnType<typeof getMessagesForConversation>> = [];
    let notificationsList: Awaited<ReturnType<typeof getNotificationsForUser>> = [];
    let favoritesList: string[] = [];

    if (viewerUid) {
      [conversationsList, notificationsList, favoritesList] = await Promise.all([
        getConversationsForUser(viewerUid, true),
        getNotificationsForUser(viewerUid),
        getFavoritePostIds(viewerUid),
      ]);
      if (activeConversationId) {
        const mems = await getConversationMemberIds(activeConversationId);
        if (mems.includes(viewerUid)) {
          messagesList = await getMessagesForConversation(activeConversationId, viewerUid);
        }
      }
    }

    return {
      serverTime: new Date().toISOString(),
      posts: postsList,
      stories: storiesList,
      announcements: announcementsList,
      users: usersList,
      conversations: conversationsList,
      activeMessages: messagesList,
      notifications: notificationsList,
      favorites: favoritesList,
    };
  } catch (err) {
    sanitizeDbError(err, 'getRealtimeDelta');
  }
}

// ================= DATABASE SEEDING (6 REALISTIC PROFILES + POSTS + STORIES + ANNOUNCEMENT) =================

export async function seedCommunityIfEmpty(force = false): Promise<void> {
  try {
    if (!force) {
      const existing = await db.select({ id: posts.id }).from(posts).limit(1);
      if (existing.length > 0) return;
    }

    const seedUsers = [
      {
        uid: 'admin_globalopportunity287',
        email: ADMIN_EMAIL,
        displayName: 'Administration AgoraLink',
        photoURL: '/assets/aistudio/file_000000002f408208949abb63083d2ace_b4ebc3e9_b4ebc3e9.webp',
        coverURL: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1200&q=80',
        bio: 'Compte Administrateur Officiel AgoraLink 🛡️ | Annonces communautaires, modération et support.',
        city: 'Kinshasa / Paris',
        profession: 'Direction Générale AgoraLink',
        role: 'admin' as const,
      },
      {
        uid: 'user_sarah_kabila',
        email: 'sarah.kabila@agoralink.cd',
        displayName: 'Sarah Kabila',
        photoURL: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=350&q=80',
        coverURL: 'https://images.unsplash.com/photo-1558769132-cb1aea458c5e?auto=format&fit=crop&w=1200&q=80',
        city: 'Kinshasa, RDC',
        profession: 'Entrepreneure & Designer de Mode',
        bio: 'Fondatrice de Kabila Couture Kinshasa. Créativité, wax contemporain et élégance africaine ✨',
        role: 'member' as const,
      },
      {
        uid: 'user_david_mukendi',
        email: 'david.mukendi@agoralink.cd',
        displayName: 'David Mukendi',
        photoURL: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=350&q=80',
        coverURL: 'https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=1200&q=80',
        city: 'Lubumbashi, RDC',
        profession: 'Développeur Full-Stack & Cloud',
        bio: 'Bâtir des solutions numériques d’impact. React, PostgreSQL, WebSockets & Architecture temps réel 💻⚡',
        role: 'member' as const,
      },
      {
        uid: 'user_claire_ndiaye',
        email: 'claire.ndiaye@agoralink.sn',
        displayName: 'Claire Ndiaye',
        photoURL: 'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&w=350&q=80',
        coverURL: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80',
        city: 'Dakar, Sénégal',
        profession: 'Coach Marketing Digital & Stratégie',
        bio: 'J’aide les marques et créateurs africains à monétiser leur audience et structurer leur présence en ligne 🎯',
        role: 'member' as const,
      },
      {
        uid: 'user_marc_mbemba',
        email: 'marc.mbemba@agoralink.cg',
        displayName: 'Marc-Antoine Mbemba',
        photoURL: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=350&q=80',
        coverURL: 'https://images.unsplash.com/photo-1477959858617-67f30bc75b82?auto=format&fit=crop&w=1200&q=80',
        city: 'Brazzaville, Congo',
        profession: 'Photographe Urbain & Réalisateur Vidéo',
        bio: 'Raconter l’Afrique à travers la lumière et le mouvement 📸🎬 Brazzaville vue d’en haut.',
        role: 'member' as const,
      },
      {
        uid: 'user_amina_diallo',
        email: 'amina.diallo@agoralink.ci',
        displayName: 'Amina Diallo',
        photoURL: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=350&q=80',
        coverURL: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80',
        city: 'Abidjan, Côte d’Ivoire',
        profession: 'Consultante Finance & Éducation',
        bio: 'Démocratiser l’intelligence financière et l’investissement productif pour les jeunes et PME 📊💡',
        role: 'member' as const,
      },
      {
        uid: 'user_junior_tshibangu',
        email: 'junior.tshibangu@agoralink.cd',
        displayName: 'Junior Tshibangu',
        photoURL: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?auto=format&fit=crop&w=350&q=80',
        coverURL: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1200&q=80',
        city: 'Goma, RDC',
        profession: 'Étudiant en Informatique & Créateur',
        bio: 'Créateur de contenu, étudiant curieux et passionné de tech. Fier ambassadeur de la jeunesse de Goma 🇨🇩✨',
        role: 'member' as const,
      },
    ];

    const resolvedUidBySeedUid: Record<string, string> = {};
    for (const u of seedUsers) {
      const saved = await upsertUserAndProfile({ ...u, isOnline: u.uid !== 'user_claire_ndiaye' });
      resolvedUidBySeedUid[u.uid] = saved.uid;
    }

    const resolveAuthorId = (seedUid: string) => resolvedUidBySeedUid[seedUid] || seedUid;

    const seedPosts = [
      {
        id: 'post_welcome_official',
        authorId: resolveAuthorId('admin_globalopportunity287'),
        content:
          '📢 [ANNONCE OFFICIELLE : Bienvenue sur AgoraLink Temps Réel !]\n\nToute l’équipe AgoraLink est ravie de vous accueillir ! Le nouveau fil d’actualité public PostgreSQL et la messagerie instantanée en temps réel (WebSockets) sont désormais actifs pour l’ensemble des membres.',
        mediaUrl: 'https://images.unsplash.com/photo-1522071820081-009f0129c71c?auto=format&fit=crop&w=1200&q=80',
        mediaType: 'image' as const,
        isAnnouncement: true,
        announcementPriority: 'nouveaute' as const,
        tags: ['AnnonceOfficielle', 'AgoraLink', 'TempsReel'],
        createdAt: new Date(Date.now() - 3600000 * 1),
      },
      {
        id: 'post_sarah_1',
        authorId: resolveAuthorId('user_sarah_kabila'),
        content:
          "🎉 Grande annonce ! La nouvelle collection capsule « Élégance du Fleuve » de Kabila Couture est disponible dans notre showroom de Gombe à Kinshasa ! Un immense merci à tous ceux qui soutiennent l'artisanat local ❤️",
        mediaUrl: 'https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1200&q=80',
        mediaType: 'image' as const,
        isAnnouncement: false,
        tags: ['ModeAfricaine', 'Kinshasa', 'Entrepreneuriat'],
        createdAt: new Date(Date.now() - 3600000 * 3),
      },
      {
        id: 'post_david_1',
        authorId: resolveAuthorId('user_david_mukendi'),
        content:
          '💡 Conseil Architecture Temps Réel :\nAvec PostgreSQL + WebSockets + delta sync, chaque message envoyé et chaque publication publique apparaît instantanément sur tous les appareils connectés, sans recharger la page !',
        mediaUrl: 'https://images.unsplash.com/photo-1555066931-4365d14bab8c?auto=format&fit=crop&w=1200&q=80',
        mediaType: 'image' as const,
        isAnnouncement: false,
        tags: ['DevWeb', 'PostgreSQL', 'WebSockets'],
        createdAt: new Date(Date.now() - 3600000 * 5),
      },
      {
        id: 'post_claire_1',
        authorId: resolveAuthorId('user_claire_ndiaye'),
        content:
          "🚀 La clarté et la régularité battent toujours la complexité sur les réseaux sociaux. Créez de la valeur, répondez à votre communauté en direct et testez de nouveaux formats vidéo chaque semaine !",
        mediaType: 'none' as const,
        bgGradient: 'from-blue-600 via-indigo-600 to-purple-700',
        isAnnouncement: false,
        tags: ['MarketingDigital', 'Dakar'],
        createdAt: new Date(Date.now() - 3600000 * 8),
      },
      {
        id: 'post_marc_1',
        authorId: resolveAuthorId('user_marc_mbemba'),
        content:
          "📸 Série photo urbaine : Brazzaville au coucher du soleil. Quand la lumière dorée se pose sur le fleuve Congo, la magie opère. 🌅🇨🇬",
        mediaUrl: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1200&q=80',
        mediaType: 'image' as const,
        isAnnouncement: false,
        tags: ['Photographie', 'Brazzaville'],
        createdAt: new Date(Date.now() - 3600000 * 10),
      },
    ];

    for (const p of seedPosts) {
      await db
        .insert(posts)
        .values({
          id: p.id,
          authorId: p.authorId,
          content: p.content,
          bgGradient: p.bgGradient || null,
          privacy: 'public',
          isAnnouncement: p.isAnnouncement,
          announcementPriority: p.announcementPriority || null,
          tags: p.tags,
          createdAt: p.createdAt,
          updatedAt: p.createdAt,
        })
        .onConflictDoNothing();

      if (p.mediaUrl && p.mediaType === 'image') {
        await db
          .insert(postMedia)
          .values({
            id: `pmedia_${p.id}`,
            postId: p.id,
            url: p.mediaUrl,
            mediaType: 'image',
          })
          .onConflictDoNothing();
      }
    }

    await db
      .insert(announcements)
      .values({
        id: 'annonce_welcome_1',
        authorId: resolveAuthorId('admin_globalopportunity287'),
        title: 'Bienvenue sur AgoraLink Temps Réel !',
        content:
          'La messagerie instantanée PostgreSQL & WebSockets ainsi que le fil d’actualité public sont désormais activés pour tous les utilisateurs.',
        priority: 'nouveaute',
        pinned: true,
      })
      .onConflictDoNothing();

    const now = new Date();
    const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const seedStories = [
      {
        id: 'story_sarah',
        authorId: resolveAuthorId('user_sarah_kabila'),
        type: 'image',
        mediaUrl: 'https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&w=800&q=80',
        content: 'En plein fitting pour le défilé de demain à Gombe ! ✂️👗',
        gradient: 'from-amber-600 via-rose-600 to-indigo-700',
      },
      {
        id: 'story_david',
        authorId: resolveAuthorId('user_david_mukendi'),
        type: 'text',
        content: 'Session de code nocturne sur AgoraLink ☕🚀 WebSockets + PostgreSQL en direct !',
        gradient: 'from-blue-600 via-indigo-700 to-slate-900',
      },
      {
        id: 'story_claire',
        authorId: resolveAuthorId('user_claire_ndiaye'),
        type: 'image',
        mediaUrl: 'https://images.unsplash.com/photo-1517245386807-bb43f82c33c4?auto=format&fit=crop&w=800&q=80',
        content: 'Atelier stratégie digitale en direct de Dakar ! 🎙️',
        gradient: 'from-rose-500 via-purple-600 to-indigo-700',
      },
    ];

    for (const s of seedStories) {
      await db
        .insert(stories)
        .values({
          id: s.id,
          authorId: s.authorId,
          type: s.type,
          content: s.content,
          mediaUrl: s.mediaUrl || null,
          gradient: s.gradient,
          createdAt: now,
          expiresAt: expires,
        })
        .onConflictDoNothing();
    }
  } catch (err) {
    console.warn('Seed warning:', err);
  }
}
