import 'dotenv/config';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import http from 'http';
import { Readable } from 'stream';
import express, { type Request, type Response, type NextFunction } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  requireAuth,
  optionalAuth,
  requireAdmin,
  verifyAnyBearerToken,
  signSessionToken,
  hashPassword,
  verifyPassword,
  ADMIN_EMAIL,
  type AuthRequest,
} from './src/middleware/auth.ts';
import { wsHub } from './src/realtime/wsHub.ts';
import * as queries from './src/db/queries.ts';
import {
  ALLOWED_MEDIA_MIME,
  MAX_UPLOAD_BYTES,
  MAX_DIRECT_BLOB_BYTES,
  getBlobStatus,
  uploadBufferToStorage,
  retrieveMediaFromStorage,
  listStoredMedia,
  getStoredMediaMetadata,
  handleClientBlobUpload,
} from './src/lib/vercelBlob.ts';

const PORT = Number(process.env.PORT || 3000);
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function isSafeMediaUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (
    (trimmed.startsWith('/uploads/') || trimmed.startsWith('/assets/') || trimmed.startsWith('/api/media/file/')) &&
    !trimmed.includes('..') &&
    !trimmed.includes('\\')
  ) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    // invalid URL
  }
  const err = new Error('URL média invalide ou non autorisée.');
  (err as any).status = 400;
  throw err;
}

function makeUidFromEmail(email: string): string {
  const hash = crypto.createHash('sha256').update(email.toLowerCase().trim()).digest('hex').slice(0, 16);
  return `usr_${hash}`;
}

function asyncHandler(fn: (req: AuthRequest, res: Response, next: NextFunction) => Promise<unknown>) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

async function emitPostToAuthorizedAudience(event: string, post: NonNullable<Awaited<ReturnType<typeof queries.getSinglePost>>>) {
  if (post.privacy === 'public') {
    wsHub.broadcastAll({ type: event, post });
    return;
  }
  if (post.privacy === 'only_me') {
    wsHub.emitToUser(post.authorId, { type: event, post });
    return;
  }
  // 'friends' privacy: emit only to author + accepted friends
  const { accepted } = await queries.getFriendshipsAndRequests(post.authorId);
  const friendIds = accepted.map((f) => (f.senderId === post.authorId ? f.receiverId : f.senderId));
  wsHub.emitToUsers([post.authorId, ...friendIds], { type: event, post });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '25mb' }));

  // Serve local uploads safely with path confinement
  app.get('/uploads/:filename', (req: Request, res: Response) => {
    const rawName = path.basename(req.params.filename || '');
    if (!rawName || !/^[a-zA-Z0-9._-]+$/.test(rawName)) {
      return res.status(400).json({ error: 'Nom de fichier invalide.' });
    }
    const targetPath = path.resolve(UPLOADS_DIR, rawName);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      return res.status(403).json({ error: 'Accès interdit.' });
    }
    if (!fs.existsSync(targetPath)) {
      return res.status(404).json({ error: 'Fichier introuvable.' });
    }
    return res.sendFile(targetPath);
  });

  // ================= HEALTH =================
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, database: 'postgresql', realtime: 'websocket+polling', timestamp: new Date().toISOString() });
  });

  // ================= AUTH =================
  app.post(
    '/api/auth/register',
    asyncHandler(async (req, res) => {
      const { email, password, displayName } = req.body || {};
      if (typeof email !== 'string' || !email.includes('@') || email.length > 180) {
        return res.status(400).json({ error: 'Adresse e-mail invalide.' });
      }
      if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
        return res.status(400).json({ error: 'Le mot de passe doit contenir au moins 6 caractères.' });
      }
      const cleanName = typeof displayName === 'string' && displayName.trim() ? displayName.trim().slice(0, 80) : email.split('@')[0];
      const existing = await queries.getUserByEmail(email);
      if (existing) {
        return res.status(409).json({ error: 'Cette adresse e-mail est déjà associée à un compte.' });
      }

      const emailLower = email.toLowerCase().trim();
      const uid = emailLower === ADMIN_EMAIL ? 'admin_globalopportunity287' : makeUidFromEmail(emailLower);
      const passwordHash = hashPassword(password);
      const profile = await queries.upsertUserAndProfile({
        uid,
        email: emailLower,
        passwordHash,
        displayName: cleanName,
        photoURL: `https://api.dicebear.com/7.x/avataaars/svg?seed=${uid}`,
        role: emailLower === ADMIN_EMAIL ? 'admin' : 'member',
        isOnline: true,
      });

      const token = signSessionToken({ uid: profile.uid, email: profile.email, role: profile.role });
      wsHub.broadcastAll({ type: 'user:updated', user: profile });
      return res.status(201).json({ token, profile });
    })
  );

  app.post(
    '/api/auth/login',
    asyncHandler(async (req, res) => {
      const { email, password } = req.body || {};
      if (typeof email !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ error: 'E-mail et mot de passe requis.' });
      }
      const existing = await queries.getUserByEmail(email);
      if (!existing || !existing.passwordHash) {
        return res.status(401).json({ error: 'Adresse e-mail ou mot de passe incorrect.' });
      }
      if (existing.status === 'suspended') {
        return res.status(403).json({ error: 'Ce compte a été suspendu par l’administration.' });
      }
      const valid = verifyPassword(password, existing.passwordHash);
      if (!valid) {
        return res.status(401).json({ error: 'Adresse e-mail ou mot de passe incorrect.' });
      }
      const profile = await queries.updateUserProfileData(existing.uid, { isOnline: true });
      if (!profile) {
        return res.status(404).json({ error: 'Profil introuvable.' });
      }
      const token = signSessionToken({ uid: profile.uid, email: profile.email, role: profile.role });
      return res.json({ token, profile });
    })
  );

  // Sync Firebase Auth (Google Sign-In) into PostgreSQL and return a server session token + profile
  app.post(
    '/api/auth/firebase-sync',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const u = req.user!;
      const bodyName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim() : '';
      const bodyPhoto = typeof req.body?.photoURL === 'string' ? req.body.photoURL.trim() : '';
      const profile = await queries.upsertUserAndProfile({
        uid: u.uid,
        email: u.email,
        displayName: bodyName || u.displayName || u.email.split('@')[0] || 'Membre AgoraLink',
        photoURL: bodyPhoto || u.photoURL || `https://api.dicebear.com/7.x/avataaars/svg?seed=${u.uid}`,
        role: u.email.toLowerCase().trim() === ADMIN_EMAIL ? 'admin' : u.role,
        isOnline: true,
      });
      const token = signSessionToken({ uid: profile.uid, email: profile.email, role: profile.role });
      wsHub.broadcastAll({ type: 'user:updated', user: profile });
      return res.json({ token, profile });
    })
  );

  // 1-click Demo / Test profile login
  app.post(
    '/api/auth/demo-login',
    asyncHandler(async (req, res) => {
      const { uid } = req.body || {};
      await queries.seedCommunityIfEmpty(false);

      let targetUid = typeof uid === 'string' ? uid.trim() : '';
      if (!targetUid) {
        return res.status(400).json({ error: 'Identifiant du profil requis.' });
      }

      if (targetUid === 'member_demo_lucas') {
        await queries.upsertUserAndProfile({
          uid: 'member_demo_lucas',
          email: 'lucas.dupont@agoralink.fr',
          displayName: 'Lucas Dupont',
          photoURL: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=256&q=80',
          coverURL: 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?auto=format&fit=crop&w=1200&q=80',
          city: 'Lyon, France',
          profession: 'Photographe & Créateur de contenu',
          bio: 'Photographe & créateur de contenu. Passionné de voyages, de vidéo et de nouvelles technologies 🚀',
          role: 'member',
          isOnline: true,
        });
      }

      let profile = await queries.getUserProfileByUid(targetUid);
      if (!profile && targetUid === 'admin_globalopportunity287') {
        const adminRow = await queries.getUserByEmail(ADMIN_EMAIL);
        if (adminRow) {
          profile = await queries.getUserProfileByUid(adminRow.uid);
        }
      }
      if (!profile) {
        return res.status(404).json({ error: 'Profil de démonstration introuvable.' });
      }
      if (profile.status === 'suspended') {
        return res.status(403).json({ error: 'Ce compte est suspendu.' });
      }

      const updated = await queries.updateUserProfileData(profile.uid, { isOnline: true });
      const finalProfile = updated || profile;
      const token = signSessionToken({ uid: finalProfile.uid, email: finalProfile.email, role: finalProfile.role });
      return res.json({ token, profile: finalProfile });
    })
  );

  app.get(
    '/api/auth/me',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const profile = await queries.getUserProfileByUid(req.user!.uid);
      if (!profile) return res.status(404).json({ error: 'Profil introuvable.' });
      return res.json({ profile });
    })
  );

  app.post(
    '/api/auth/logout',
    optionalAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      if (req.user) {
        await queries.updateUserProfileData(req.user.uid, { isOnline: false });
        wsHub.broadcastAll({ type: 'presence:update', userId: req.user.uid, isOnline: false, lastSeenAt: new Date().toISOString() });
      }
      return res.json({ ok: true });
    })
  );

  // ================= SEED =================
  app.post(
    '/api/seed',
    asyncHandler(async (req, res) => {
      const force = Boolean(req.body?.force);
      await queries.seedCommunityIfEmpty(force);
      return res.json({ ok: true });
    })
  );

  // ================= MEDIA UPLOAD & RETRIEVAL (Vercel Blob agoralink01-blob OR Confined /uploads) =================
  app.get(
    '/api/blob/status',
    asyncHandler(async (req, res) => {
      const status = await getBlobStatus(req);
      return res.json(status);
    })
  );

  app.post(
    '/api/blob/upload',
    asyncHandler(async (req, res) => {
      return handleClientBlobUpload({
        req,
        res,
        authenticateRequest: async (request) => {
          const authHeader = request.headers.authorization;
          if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
          const token = authHeader.slice('Bearer '.length).trim();
          try {
            return await verifyAnyBearerToken(token);
          } catch {
            return null;
          }
        },
      });
    })
  );

  app.post(
    '/api/media/upload-file',
    requireAuth,
    express.raw({ type: '*/*', limit: '50mb' }),
    asyncHandler(async (req: AuthRequest, res) => {
      const rawContentType = typeof req.headers['content-type'] === 'string' ? req.headers['content-type'] : '';
      const mime = rawContentType.split(';')[0].trim().toLowerCase();
      const spec = ALLOWED_MEDIA_MIME[mime];
      if (!spec) {
        return res.status(415).json({ error: 'Type de fichier non supporté. Utilisez une image ou une vidéo valide.' });
      }

      const buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buffer.length === 0) {
        return res.status(400).json({ error: 'Fichier vide ou invalide.' });
      }
      if (buffer.length > MAX_DIRECT_BLOB_BYTES) {
        return res.status(413).json({ error: 'La taille du fichier dépasse la limite autorisée (50 Mo).' });
      }

      const rawHeaderName = typeof req.headers['x-file-name'] === 'string' ? req.headers['x-file-name'] : undefined;
      let decodedName: string | undefined;
      if (rawHeaderName) {
        try {
          decodedName = decodeURIComponent(rawHeaderName);
        } catch {
          decodedName = rawHeaderName;
        }
      }

      const uploaded = await uploadBufferToStorage({
        buffer,
        mime,
        originalFileName: decodedName,
        ownerUid: req.user!.uid,
        req,
        uploadsDir: UPLOADS_DIR,
      });

      return res.json({
        url: uploaded.url,
        proxyUrl: uploaded.proxyUrl,
        pathname: uploaded.pathname,
        mediaType: uploaded.mediaType,
        fileName: uploaded.fileName,
        storage: uploaded.storage,
      });
    })
  );

  app.post(
    '/api/media/upload',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const { dataUrl, fileName } = req.body || {};
      if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
        return res.status(400).json({ error: 'Données média invalides.' });
      }
      const match = /^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/.exec(dataUrl);
      if (!match) {
        return res.status(400).json({ error: 'Format base64 invalide.' });
      }
      const mime = match[1].toLowerCase();
      const spec = ALLOWED_MEDIA_MIME[mime];
      if (!spec) {
        return res.status(415).json({ error: 'Type de fichier non supporté. Utilisez une image ou une vidéo valide.' });
      }

      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
        return res.status(413).json({ error: 'La taille du fichier dépasse la limite autorisée (15 Mo).' });
      }

      const uploaded = await uploadBufferToStorage({
        buffer,
        mime,
        originalFileName: typeof fileName === 'string' ? fileName : undefined,
        ownerUid: req.user!.uid,
        req,
        uploadsDir: UPLOADS_DIR,
      });
      return res.json({
        url: uploaded.url,
        proxyUrl: uploaded.proxyUrl,
        pathname: uploaded.pathname,
        mediaType: uploaded.mediaType,
        fileName: uploaded.fileName,
        storage: uploaded.storage,
      });
    })
  );

  const serveBackendMedia = asyncHandler(async (req: Request, res: Response) => {
    const rawFromParam = typeof req.params[0] === 'string' ? req.params[0] : '';
    const rawFromQuery = typeof req.query.pathname === 'string' ? req.query.pathname : '';
    const rawPathname = rawFromParam || rawFromQuery;

    if (!rawPathname) {
      return res.status(400).json({ error: 'Chemin du fichier requis.' });
    }

    const ifNoneMatch = typeof req.headers['if-none-match'] === 'string' ? req.headers['if-none-match'] : undefined;
    const mediaResult = await retrieveMediaFromStorage({
      rawPathname,
      req,
      uploadsDir: UPLOADS_DIR,
      ifNoneMatch,
    });

    if (!mediaResult) {
      return res.status(404).json({ error: 'Fichier introuvable.' });
    }

    if (mediaResult.kind === 'not-modified') {
      if (mediaResult.etag) res.setHeader('ETag', mediaResult.etag);
      if (mediaResult.cacheControl) res.setHeader('Cache-Control', mediaResult.cacheControl);
      return res.status(304).end();
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');

    if (mediaResult.kind === 'local') {
      res.setHeader('Content-Type', mediaResult.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      return res.sendFile(mediaResult.filePath);
    }

    res.setHeader('Content-Type', mediaResult.contentType);
    if (typeof mediaResult.contentLength === 'number' && mediaResult.contentLength > 0) {
      res.setHeader('Content-Length', String(mediaResult.contentLength));
    }
    if (mediaResult.etag) res.setHeader('ETag', mediaResult.etag);
    if (mediaResult.cacheControl) res.setHeader('Cache-Control', mediaResult.cacheControl);
    if (mediaResult.contentDisposition) res.setHeader('Content-Disposition', mediaResult.contentDisposition);

    const nodeStream = Readable.fromWeb(mediaResult.stream as any);
    nodeStream.on('error', () => {
      if (!res.headersSent) {
        res.status(502).json({ error: 'Erreur lors de la lecture du fichier.' });
      } else {
        res.end();
      }
    });
    return nodeStream.pipe(res);
  });

  app.get('/api/media/file/*', serveBackendMedia);
  app.get('/api/media/file', serveBackendMedia);

  app.get(
    '/api/media/files',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const safeUid = req.user!.uid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'shared';
      const prefix = req.user!.role === 'admin' && req.query.scope === 'all' ? 'agoralink' : `agoralink/${safeUid}`;
      const limit = typeof req.query.limit === 'string' ? Number(req.query.limit) || 50 : 50;
      const cursor = typeof req.query.cursor === 'string' && req.query.cursor ? req.query.cursor : undefined;
      const data = await listStoredMedia({
        req,
        prefix,
        limit,
        cursor,
        uploadsDir: UPLOADS_DIR,
      });
      return res.json(data);
    })
  );

  app.get(
    '/api/media/metadata',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const rawPathname = typeof req.query.pathname === 'string' ? req.query.pathname : '';
      if (!rawPathname) {
        return res.status(400).json({ error: 'Paramètre pathname requis.' });
      }
      const safeUid = req.user!.uid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'shared';
      if (req.user!.role !== 'admin' && !rawPathname.replace(/^\/+/, '').startsWith(`agoralink/${safeUid}/`)) {
        return res.status(403).json({ error: 'Accès refusé aux métadonnées de ce fichier.' });
      }
      const meta = await getStoredMediaMetadata({ rawPathname, req });
      if (!meta) {
        return res.status(404).json({ error: 'Métadonnées introuvables.' });
      }
      return res.json({
        pathname: meta.pathname,
        url: meta.url,
        proxyUrl: `/api/media/file/${meta.pathname}`,
        size: meta.size,
        contentType: meta.contentType,
        uploadedAt: meta.uploadedAt.toISOString(),
        etag: meta.etag,
      });
    })
  );

  // ================= USERS & PROFILES =================
  app.get(
    '/api/users',
    asyncHandler(async (_req, res) => {
      const list = await queries.getAllUserProfiles();
      return res.json({ users: list });
    })
  );

  app.get(
    '/api/users/:uid',
    asyncHandler(async (req, res) => {
      const profile = await queries.getUserProfileByUid(req.params.uid);
      if (!profile) return res.status(404).json({ error: 'Utilisateur introuvable.' });
      return res.json({ user: profile });
    })
  );

  app.patch(
    '/api/users/me',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const { displayName, photoURL, coverURL, bio, city, profession, mfaEnabled, phoneNumber } = req.body || {};
      const safePhotoUrl = photoURL !== undefined ? isSafeMediaUrl(photoURL) : undefined;
      const safeCoverUrl = coverURL !== undefined ? isSafeMediaUrl(coverURL) : undefined;
      const updated = await queries.updateUserProfileData(req.user!.uid, {
        ...(typeof displayName === 'string' ? { displayName: displayName.trim().slice(0, 80) } : {}),
        ...(safePhotoUrl !== undefined ? { photoURL: safePhotoUrl } : {}),
        ...(safeCoverUrl !== undefined ? { coverURL: safeCoverUrl } : {}),
        ...(typeof bio === 'string' ? { bio: bio.trim().slice(0, 500) } : {}),
        ...(typeof city === 'string' ? { city: city.trim().slice(0, 100) } : {}),
        ...(typeof profession === 'string' ? { profession: profession.trim().slice(0, 120) } : {}),
        ...(typeof mfaEnabled === 'boolean' ? { mfaEnabled } : {}),
        ...(typeof phoneNumber === 'string' ? { phoneNumber: phoneNumber.trim().slice(0, 32) } : {}),
      });
      if (updated) {
        wsHub.broadcastAll({ type: 'user:updated', user: updated });
      }
      return res.json({ user: updated });
    })
  );

  app.patch(
    '/api/admin/users/:uid/role',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const role = req.body?.role === 'admin' ? 'admin' : 'member';
      await queries.adminUpdateUserRole(req.params.uid, role);
      const updated = await queries.getUserProfileByUid(req.params.uid);
      if (updated) wsHub.broadcastAll({ type: 'user:updated', user: updated });
      return res.json({ ok: true, user: updated });
    })
  );

  app.patch(
    '/api/admin/users/:uid/status',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
      await queries.adminUpdateUserStatus(req.params.uid, status);
      const updated = await queries.getUserProfileByUid(req.params.uid);
      if (updated) wsHub.broadcastAll({ type: 'user:updated', user: updated });
      return res.json({ ok: true, user: updated });
    })
  );

  // ================= BLOCKED USERS =================
  app.get(
    '/api/blocks',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const data = await queries.getBlockedRelationIds(req.user!.uid);
      return res.json(data);
    })
  );

  app.post(
    '/api/blocks/:targetUid',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      await queries.blockUser(req.user!.uid, req.params.targetUid);
      wsHub.emitToUsers([req.user!.uid, req.params.targetUid], {
        type: 'block:updated',
        blockerId: req.user!.uid,
        blockedId: req.params.targetUid,
        blocked: true,
      });
      return res.json({ ok: true });
    })
  );

  app.delete(
    '/api/blocks/:targetUid',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      await queries.unblockUser(req.user!.uid, req.params.targetUid);
      wsHub.emitToUsers([req.user!.uid, req.params.targetUid], {
        type: 'block:updated',
        blockerId: req.user!.uid,
        blockedId: req.params.targetUid,
        blocked: false,
      });
      return res.json({ ok: true });
    })
  );

  // ================= FRIENDS & FOLLOWS =================
  app.get(
    '/api/friends',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const data = await queries.getFriendshipsAndRequests(req.user!.uid);
      return res.json(data);
    })
  );

  app.post(
    '/api/friends/request',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const receiverId = req.body?.receiverId;
      if (typeof receiverId !== 'string' || !receiverId) {
        return res.status(400).json({ error: 'Destinataire requis.' });
      }
      const reqId = await queries.sendFriendRequestRecord(req.user!.uid, receiverId);
      wsHub.emitToUsers([req.user!.uid, receiverId], { type: 'friends:updated' });
      wsHub.emitToUser(receiverId, { type: 'notification:new' });
      return res.status(201).json({ id: reqId });
    })
  );

  app.post(
    '/api/friends/accept/:id',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const accepted = await queries.acceptFriendRequestRecord(req.params.id, req.user!.uid);
      wsHub.emitToUsers([accepted.senderId, accepted.receiverId], { type: 'friends:updated' });
      wsHub.emitToUser(accepted.senderId, { type: 'notification:new' });
      return res.json({ ok: true });
    })
  );

  app.delete(
    '/api/friends/:id',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      await queries.deleteFriendRequestRecord(req.params.id, req.user!.uid);
      wsHub.broadcastAll({ type: 'friends:updated' });
      return res.json({ ok: true });
    })
  );

  app.get(
    '/api/follows',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const followingIds = await queries.getFollowingUserIds(req.user!.uid);
      return res.json({ followingIds });
    })
  );

  app.post(
    '/api/follows/:targetUid',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const following = await queries.toggleFollowUserRecord(req.user!.uid, req.params.targetUid);
      wsHub.broadcastAll({ type: 'friends:updated' });
      return res.json({ following });
    })
  );

  // ================= POSTS, REACTIONS, COMMENTS, SHARES =================
  app.get(
    '/api/posts',
    optionalAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const postsList = await queries.getFeedPosts(req.user?.uid, req.user?.role === 'admin');
      return res.json({ posts: postsList });
    })
  );

  app.post(
    '/api/posts',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const { content, mediaUrl, mediaType, bgGradient, privacy, isAnnouncement, announcementPriority, tags } = req.body || {};
      const cleanContent = typeof content === 'string' ? content.trim() : '';
      const cleanMediaUrl = isSafeMediaUrl(mediaUrl);
      if (!cleanContent && !cleanMediaUrl) {
        return res.status(400).json({ error: 'Le contenu ou un média est requis.' });
      }
      const validPrivacy = privacy === 'friends' || privacy === 'only_me' ? privacy : 'public';
      const validMediaType = mediaType === 'image' || mediaType === 'video' ? mediaType : cleanMediaUrl ? 'image' : 'none';
      const post = await queries.createPostRecord({
        authorId: req.user!.uid,
        content: cleanContent,
        mediaUrl: cleanMediaUrl,
        mediaType: validMediaType,
        bgGradient: typeof bgGradient === 'string' ? bgGradient : undefined,
        privacy: validPrivacy,
        isAnnouncement: req.user!.role === 'admin' ? Boolean(isAnnouncement) : false,
        announcementPriority: announcementPriority === 'urgent' || announcementPriority === 'nouveaute' ? announcementPriority : undefined,
        tags: Array.isArray(tags) ? tags.filter((t): t is string => typeof t === 'string').slice(0, 10) : [],
      });
      if (post) {
        await emitPostToAuthorizedAudience('post:created', post);
      }
      return res.status(201).json({ post });
    })
  );

  app.patch(
    '/api/posts/:id',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const { content, bgGradient, privacy } = req.body || {};
      const updated = await queries.editPostRecord(req.params.id, req.user!.uid, req.user!.role === 'admin', {
        ...(typeof content === 'string' ? { content: content.trim() } : {}),
        ...(bgGradient === null || typeof bgGradient === 'string' ? { bgGradient } : {}),
        ...(privacy === 'public' || privacy === 'friends' || privacy === 'only_me' ? { privacy } : {}),
      });
      if (updated) {
        await emitPostToAuthorizedAudience('post:updated', updated);
      }
      return res.json({ post: updated });
    })
  );

  app.delete(
    '/api/posts/:id',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const deleted = await queries.deletePostRecord(req.params.id, req.user!.uid, req.user!.role === 'admin');
      if (deleted) {
        wsHub.broadcastAll({ type: 'post:deleted', postId: req.params.id });
      }
      return res.json({ ok: true });
    })
  );

  app.post(
    '/api/posts/:id/flag',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const isFlagged = typeof req.body?.isFlagged === 'boolean' ? req.body.isFlagged : true;
      const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 200) : undefined;
      const updated = await queries.flagPostRecord(req.params.id, isFlagged, req.user!.uid, reason);
      if (updated) {
        await emitPostToAuthorizedAudience('post:updated', updated);
      }
      return res.json({ post: updated });
    })
  );

  app.post(
    '/api/posts/:id/react',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const validTypes = ['like', 'love', 'care', 'haha', 'wow', 'sad', 'angry'];
      const reactionType = validTypes.includes(req.body?.type) ? req.body.type : 'like';
      const updated = await queries.togglePostReactionRecord(req.params.id, req.user!.uid, reactionType);
      if (updated) {
        await emitPostToAuthorizedAudience('post:updated', updated);
        if (updated.authorId !== req.user!.uid) {
          wsHub.emitToUser(updated.authorId, { type: 'notification:new' });
        }
      }
      return res.json({ post: updated });
    })
  );

  app.post(
    '/api/posts/:id/share',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const captionText = typeof req.body?.captionText === 'string' ? req.body.captionText : undefined;
      const newPost = await queries.sharePostRecord(req.user!.uid, req.params.id, captionText);
      const original = await queries.getSinglePost(req.params.id);
      if (newPost) await emitPostToAuthorizedAudience('post:created', newPost);
      if (original) await emitPostToAuthorizedAudience('post:updated', original);
      return res.status(201).json({ post: newPost });
    })
  );

  app.get(
    '/api/comments/:targetId',
    asyncHandler(async (req, res) => {
      const list = await queries.getCommentsForTarget(req.params.targetId);
      return res.json({ comments: list });
    })
  );

  app.post(
    '/api/comments/:targetId',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const { content, targetType, parentCommentId } = req.body || {};
      if (typeof content !== 'string' || !content.trim()) {
        return res.status(400).json({ error: 'Le commentaire ne peut pas être vide.' });
      }
      const type = targetType === 'reel' ? 'reel' : 'post';
      const comment = await queries.addCommentRecord({
        targetId: req.params.targetId,
        targetType: type,
        parentCommentId: typeof parentCommentId === 'string' ? parentCommentId : undefined,
        authorId: req.user!.uid,
        content: content.trim().slice(0, 1000),
      });
      wsHub.broadcastAll({ type: 'comment:created', targetId: req.params.targetId, comment });
      if (type === 'post') {
        const post = await queries.getSinglePost(req.params.targetId);
        if (post) {
          await emitPostToAuthorizedAudience('post:updated', post);
          if (post.authorId !== req.user!.uid) {
            wsHub.emitToUser(post.authorId, { type: 'notification:new' });
          }
        }
      }
      return res.status(201).json({ comment });
    })
  );

  app.post(
    '/api/comments/item/:commentId/like',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const result = await queries.toggleLikeCommentRecord(req.params.commentId, req.user!.uid);
      wsHub.broadcastAll({ type: 'comment:updated', comment: result });
      return res.json({ comment: result });
    })
  );

  // ================= STORIES =================
  app.get(
    '/api/stories',
    asyncHandler(async (_req, res) => {
      const list = await queries.getActiveStories();
      return res.json({ stories: list });
    })
  );

  app.post(
    '/api/stories',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const { type, content, mediaUrl, gradient } = req.body || {};
      const storyType = type === 'image' || type === 'video' ? type : 'text';
      const cleanMediaUrl = isSafeMediaUrl(mediaUrl);
      const story = await queries.createStoryRecord({
        authorId: req.user!.uid,
        type: storyType,
        content: typeof content === 'string' ? content.trim().slice(0, 400) : undefined,
        mediaUrl: cleanMediaUrl,
        gradient: typeof gradient === 'string' ? gradient : undefined,
      });
      wsHub.broadcastAll({ type: 'story:created', story });
      return res.status(201).json({ story });
    })
  );

  app.post(
    '/api/stories/:id/view',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const profile = await queries.getUserProfileByUid(req.user!.uid);
      if (profile) {
        await queries.recordStoryViewRecord(req.params.id, profile);
        wsHub.broadcastAll({ type: 'story:updated', storyId: req.params.id });
      }
      return res.json({ ok: true });
    })
  );

  app.post(
    '/api/stories/:id/react',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const emoji = typeof req.body?.emoji === 'string' ? req.body.emoji.slice(0, 8) : '❤️';
      await queries.reactToStoryRecord(req.params.id, req.user!.uid, emoji);
      wsHub.broadcastAll({ type: 'story:updated', storyId: req.params.id });
      return res.json({ ok: true });
    })
  );

  app.delete(
    '/api/stories/:id',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      await queries.deleteStoryRecord(req.params.id, req.user!.uid, req.user!.role === 'admin');
      wsHub.broadcastAll({ type: 'story:updated', storyId: req.params.id });
      return res.json({ ok: true });
    })
  );

  // ================= REELS =================
  app.get(
    '/api/reels',
    asyncHandler(async (_req, res) => {
      const list = await queries.getAllReels();
      return res.json({ reels: list });
    })
  );

  app.post(
    '/api/reels',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const { videoUrl, title, caption, soundTitle } = req.body || {};
      const cleanVideoUrl = isSafeMediaUrl(videoUrl);
      if (!cleanVideoUrl || typeof title !== 'string' || !title.trim()) {
        return res.status(400).json({ error: 'Vidéo et titre requis.' });
      }
      const reel = await queries.createReelRecord({
        authorId: req.user!.uid,
        videoUrl: cleanVideoUrl,
        title: title.trim().slice(0, 160),
        caption: typeof caption === 'string' ? caption.trim().slice(0, 500) : undefined,
        soundTitle: typeof soundTitle === 'string' ? soundTitle.trim().slice(0, 120) : undefined,
      });
      wsHub.broadcastAll({ type: 'reel:updated', reel });
      return res.status(201).json({ reel });
    })
  );

  app.delete(
    '/api/reels/:id',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      await queries.deleteReelRecord(req.params.id, req.user!.uid, req.user!.role === 'admin');
      wsHub.broadcastAll({ type: 'reel:updated' });
      return res.json({ ok: true });
    })
  );

  app.get(
    '/api/reels/:id/liked',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const liked = await queries.isReelLikedByUser(req.params.id, req.user!.uid);
      return res.json({ liked });
    })
  );

  app.post(
    '/api/reels/:id/like',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const liked = await queries.toggleLikeReelRecord(req.params.id, req.user!.uid);
      wsHub.broadcastAll({ type: 'reel:updated' });
      return res.json({ liked });
    })
  );

  // ================= ANNOUNCEMENTS =================
  app.get(
    '/api/announcements',
    asyncHandler(async (_req, res) => {
      const list = await queries.getAllAnnouncements();
      return res.json({ announcements: list });
    })
  );

  app.post(
    '/api/announcements',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: AuthRequest, res) => {
      const { title, content, mediaUrl, mediaType, priority, pinned } = req.body || {};
      if (typeof title !== 'string' || !title.trim() || typeof content !== 'string' || !content.trim()) {
        return res.status(400).json({ error: 'Titre et contenu requis.' });
      }
      const adminProfile = await queries.getUserProfileByUid(req.user!.uid);
      if (!adminProfile) return res.status(404).json({ error: 'Profil administrateur introuvable.' });

      const cleanMediaUrl = isSafeMediaUrl(mediaUrl);
      const result = await queries.createAnnouncementRecord(adminProfile, {
        title: title.trim().slice(0, 160),
        content: content.trim(),
        mediaUrl: cleanMediaUrl,
        mediaType: mediaType === 'image' || mediaType === 'video' ? mediaType : 'none',
        priority: priority === 'urgent' || priority === 'nouveaute' ? priority : 'info',
        pinned: pinned ?? true,
      });
      if (result.post) wsHub.broadcastAll({ type: 'post:created', post: result.post });
      wsHub.broadcastAll({ type: 'announcement:created', announcementId: result.annonceId });
      wsHub.broadcastAll({ type: 'notification:new', notification: result.notif });
      return res.status(201).json(result);
    })
  );

  app.patch(
    '/api/announcements/:id',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      const { title, content, priority, pinned } = req.body || {};
      await queries.editAnnouncementRecord(req.params.id, {
        ...(typeof title === 'string' ? { title: title.trim() } : {}),
        ...(typeof content === 'string' ? { content: content.trim() } : {}),
        ...(typeof priority === 'string' ? { priority } : {}),
        ...(typeof pinned === 'boolean' ? { pinned } : {}),
      });
      wsHub.broadcastAll({ type: 'announcement:created' });
      return res.json({ ok: true });
    })
  );

  app.delete(
    '/api/announcements/:id',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req, res) => {
      await queries.deleteAnnouncementRecord(req.params.id);
      wsHub.broadcastAll({ type: 'announcement:created' });
      return res.json({ ok: true });
    })
  );

  // ================= FAVORITES =================
  app.get(
    '/api/favorites',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const postIds = await queries.getFavoritePostIds(req.user!.uid);
      return res.json({ favorites: postIds });
    })
  );

  app.post(
    '/api/favorites/:postId',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const favorited = await queries.toggleFavoriteRecord(req.user!.uid, req.params.postId);
      return res.json({ favorited });
    })
  );

  // ================= CONVERSATIONS & MESSENGER =================
  app.get(
    '/api/conversations',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const includeArchived = req.query.includeArchived === 'true';
      const list = await queries.getConversationsForUser(req.user!.uid, includeArchived);
      return res.json({ conversations: list });
    })
  );

  app.post(
    '/api/conversations',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const targetUserId = req.body?.targetUserId;
      if (typeof targetUserId !== 'string' || !targetUserId) {
        return res.status(400).json({ error: 'Identifiant du destinataire requis.' });
      }
      const target = await queries.getUserProfileByUid(targetUserId);
      if (!target) {
        return res.status(404).json({ error: 'Utilisateur introuvable.' });
      }
      const conversationId = await queries.getOrCreateConversationRecord(req.user!.uid, targetUserId);
      wsHub.emitToUsers([req.user!.uid, targetUserId], { type: 'conversation:updated', conversationId });
      wsHub.emitToUser(targetUserId, { type: 'notification:new' });
      return res.status(201).json({ conversationId });
    })
  );

  app.patch(
    '/api/conversations/:id/archive',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const isArchived = Boolean(req.body?.isArchived);
      await queries.archiveConversationRecord(req.params.id, req.user!.uid, isArchived);
      wsHub.emitToUser(req.user!.uid, { type: 'conversation:updated', conversationId: req.params.id });
      return res.json({ ok: true, isArchived });
    })
  );

  app.delete(
    '/api/conversations/:id',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const memberIds = await queries.deleteConversationRecord(req.params.id, req.user!.uid, req.user!.role === 'admin');
      wsHub.emitToUsers(memberIds, { type: 'conversation:updated', conversationId: req.params.id });
      return res.json({ ok: true });
    })
  );

  app.get(
    '/api/conversations/:id/messages',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const list = await queries.getMessagesForConversation(req.params.id, req.user!.uid);
      return res.json({ messages: list });
    })
  );

  app.post(
    '/api/conversations/:id/messages',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const { text, replyToMessageId, mediaUrl, mediaType, fileName } = req.body || {};
      const cleanText = typeof text === 'string' ? text.trim() : '';
      const cleanMediaUrl = isSafeMediaUrl(mediaUrl);
      if (!cleanText && !cleanMediaUrl) {
        return res.status(400).json({ error: 'Message ou média requis.' });
      }

      const result = await queries.sendMessageRecord(
        req.params.id,
        req.user!.uid,
        {
          text: cleanText,
          replyToMessageId: typeof replyToMessageId === 'string' ? replyToMessageId : undefined,
          mediaUrl: cleanMediaUrl,
          mediaType: mediaType === 'video' ? 'video' : cleanMediaUrl ? 'image' : undefined,
          fileName: typeof fileName === 'string' ? fileName : undefined,
        },
        (uid) => wsHub.isUserOnline(uid)
      );

      wsHub.emitToUsers(result.memberIds, {
        type: 'message:new',
        conversationId: req.params.id,
        message: result.message,
      });
      wsHub.emitToUsers(result.memberIds, {
        type: 'conversation:updated',
        conversationId: req.params.id,
      });
      const recipients = result.memberIds.filter((id) => id !== req.user!.uid);
      wsHub.emitToUsers(recipients, { type: 'notification:new' });

      return res.status(201).json({ message: result.message });
    })
  );

  app.post(
    '/api/conversations/:id/read',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const result = await queries.markConversationAsReadRecord(req.params.id, req.user!.uid);
      const others = result.memberIds.filter((id) => id !== req.user!.uid);
      wsHub.emitToUsers(others, {
        type: 'message:receipt',
        conversationId: req.params.id,
        readerId: req.user!.uid,
        status: 'read',
        readMessageIds: result.readMessageIds,
        readAt: result.readAt,
      });
      wsHub.emitToUser(req.user!.uid, {
        type: 'conversation:updated',
        conversationId: req.params.id,
      });
      return res.json({ ok: true, readMessageIds: result.readMessageIds });
    })
  );

  app.delete(
    '/api/messages/:id',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const result = await queries.deleteMessageRecord(req.params.id, req.user!.uid, req.user!.role === 'admin');
      wsHub.emitToUsers(result.memberIds, {
        type: 'message:deleted',
        conversationId: result.conversationId,
        messageId: req.params.id,
      });
      return res.json({ ok: true });
    })
  );

  // ================= NOTIFICATIONS =================
  app.get(
    '/api/notifications',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const list = await queries.getNotificationsForUser(req.user!.uid);
      return res.json({ notifications: list });
    })
  );

  app.post(
    '/api/notifications/broadcast',
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: AuthRequest, res) => {
      const { title, message } = req.body || {};
      if (typeof title !== 'string' || !title.trim() || typeof message !== 'string' || !message.trim()) {
        return res.status(400).json({ error: 'Titre et message requis.' });
      }
      const admin = await queries.getUserProfileByUid(req.user!.uid);
      const notif = await queries.createNotificationRecord({
        targetUserId: 'all',
        type: 'broadcast',
        title: title.trim(),
        message: message.trim(),
        senderId: admin?.uid,
        senderName: admin?.displayName || 'Administration AgoraLink',
        senderPhoto: admin?.photoURL,
        targetLink: 'Accueil',
      });
      wsHub.broadcastAll({ type: 'notification:new', notification: notif });
      return res.status(201).json({ notification: notif });
    })
  );

  app.post(
    '/api/notifications/:id/read',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      await queries.markNotificationReadRecord(req.params.id, req.user!.uid);
      return res.json({ ok: true });
    })
  );

  app.post(
    '/api/notifications/read-all',
    requireAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      await queries.markAllNotificationsReadRecord(req.user!.uid);
      return res.json({ ok: true });
    })
  );

  // ================= REAL-TIME DELTA SYNC (VERCEL POLLING & RECONNECT) =================
  app.get(
    '/api/realtime/sync',
    optionalAuth,
    asyncHandler(async (req: AuthRequest, res) => {
      const activeConversationId =
        typeof req.query.conversationId === 'string' && req.query.conversationId ? req.query.conversationId : undefined;
      const delta = await queries.getRealtimeDelta(
        req.user?.uid,
        req.user?.role === 'admin',
        activeConversationId
      );
      return res.json(delta);
    })
  );

  // Error handler (never leak raw stack/SQL internals)
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    const msg = err instanceof Error ? err.message : '';
    const status =
      err?.status ||
      (msg.includes('Non autorisé') ||
      msg.includes('Accès refusé') ||
      msg.includes('bloqué') ||
      msg.includes('suspendu') ||
      msg.includes('propres messages') ||
      msg.includes('n’appartenez pas')
        ? 403
        : msg.includes('introuvable')
        ? 404
        : 400);
    const safeMessage =
      msg && !msg.includes('SQL') && !msg.includes('syntax') && !msg.includes('ECONN')
        ? msg
        : 'Une erreur serveur est survenue.';
    res.status(status).json({ error: safeMessage });
  });

  // Mount Vite middleware in dev or serve built SPA in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  wsHub.init(httpServer);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`AgoraLink PostgreSQL & Real-Time WebSocket server listening on http://0.0.0.0:${PORT}`);
    // Non-blocking initial community seed on boot
    queries.seedCommunityIfEmpty(false).catch((err) => console.warn('Boot seed warning:', err));
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
