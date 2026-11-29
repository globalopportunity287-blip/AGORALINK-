import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response } from 'express';
import { put, get, list, head, issueSignedToken } from '@vercel/blob';
import { handleUploadPresigned, type HandleUploadPresignedBody } from '@vercel/blob/client';
import { getVercelOidcToken } from '@vercel/oidc';
import type { AuthUser } from '../middleware/auth.ts';

export const VERCEL_BLOB_STORE_NAME = 'agoralink01-blob';

export const ALLOWED_MEDIA_MIME: Record<string, { mediaType: 'image' | 'video'; ext: string }> = {
  'image/jpeg': { mediaType: 'image', ext: 'jpg' },
  'image/jpg': { mediaType: 'image', ext: 'jpg' },
  'image/png': { mediaType: 'image', ext: 'png' },
  'image/webp': { mediaType: 'image', ext: 'webp' },
  'image/gif': { mediaType: 'image', ext: 'gif' },
  'video/mp4': { mediaType: 'video', ext: 'mp4' },
  'video/webm': { mediaType: 'video', ext: 'webm' },
  'video/quicktime': { mediaType: 'video', ext: 'mov' },
};

export const ALLOWED_CONTENT_TYPES = Object.keys(ALLOWED_MEDIA_MIME);
export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB for JSON/base64 endpoint
export const MAX_DIRECT_BLOB_BYTES = 50 * 1024 * 1024; // 50 MB for binary/direct Blob uploads

function readServerEnv(name: string): string | undefined {
  const val = process.env[name];
  return typeof val === 'string' && val.trim() !== '' ? val.trim() : undefined;
}

export async function resolveOidcToken(req?: Request): Promise<string | undefined> {
  const headerToken = req?.headers?.['x-vercel-oidc-token'];
  if (typeof headerToken === 'string' && headerToken.trim() !== '') {
    return headerToken.trim();
  }
  if (Array.isArray(headerToken) && typeof headerToken[0] === 'string' && headerToken[0].trim() !== '') {
    return headerToken[0].trim();
  }

  try {
    const sdkOidc = await getVercelOidcToken();
    if (typeof sdkOidc === 'string' && sdkOidc.trim() !== '') {
      return sdkOidc.trim();
    }
  } catch {
    // OIDC context unavailable outside Vercel runtime
  }

  return readServerEnv('VERCEL_OIDC_TOKEN');
}

export async function getBlobStatus(req?: Request): Promise<{
  configured: boolean;
  mode: 'oidc' | 'token' | 'local';
  directUpload: boolean;
  backendUpload: boolean;
  maxUploadBytes: number;
  storeName?: string;
}> {
  const storeId = readServerEnv('BLOB_STORE_ID');
  const webhookPublicKey = readServerEnv('BLOB_WEBHOOK_PUBLIC_KEY');
  const readWriteToken = readServerEnv('BLOB_READ_WRITE_TOKEN');
  const oidcToken = await resolveOidcToken(req);

  if (oidcToken && storeId) {
    return {
      configured: true,
      mode: 'oidc',
      directUpload: Boolean(webhookPublicKey),
      backendUpload: true,
      maxUploadBytes: MAX_DIRECT_BLOB_BYTES,
      storeName: VERCEL_BLOB_STORE_NAME,
    };
  }

  // Server-side BLOB_READ_WRITE_TOKEN: uploads and retrievals stay strictly on the backend
  // so no token or derived client token is ever exposed to the browser.
  if (readWriteToken) {
    return {
      configured: true,
      mode: 'token',
      directUpload: false,
      backendUpload: true,
      maxUploadBytes: MAX_DIRECT_BLOB_BYTES,
      storeName: VERCEL_BLOB_STORE_NAME,
    };
  }

  return {
    configured: false,
    mode: 'local',
    directUpload: false,
    backendUpload: true,
    maxUploadBytes: MAX_DIRECT_BLOB_BYTES,
  };
}

function sanitizeOwnerSegment(ownerUid?: string): string {
  const clean = (ownerUid || 'shared').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return clean || 'shared';
}

function isPrivateStoreAccessError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message.toLowerCase() : String(err || '').toLowerCase();
  return msg.includes('private') && (msg.includes('access') || msg.includes('store'));
}

async function putWithAdaptiveAccess(
  blobPathname: string,
  buffer: Buffer,
  mime: string,
  auth: { oidcToken: string; storeId: string } | { token: string }
): Promise<{ url: string; pathname: string; access: 'public' | 'private' }> {
  try {
    const result = await put(blobPathname, buffer, {
      access: 'public',
      addRandomSuffix: true,
      contentType: mime,
      ...auth,
    });
    return {
      url: result.url,
      pathname: result.pathname,
      access: 'public',
    };
  } catch (err) {
    if (!isPrivateStoreAccessError(err)) {
      throw err;
    }
    const result = await put(blobPathname, buffer, {
      access: 'private',
      addRandomSuffix: true,
      contentType: mime,
      ...auth,
    });
    return {
      url: `/api/media/file/${result.pathname}`,
      pathname: result.pathname,
      access: 'private',
    };
  }
}

export async function uploadBufferToStorage(params: {
  buffer: Buffer;
  mime: string;
  originalFileName?: string;
  ownerUid?: string;
  req: Request;
  uploadsDir: string;
}): Promise<{
  url: string;
  proxyUrl: string;
  pathname: string;
  mediaType: 'image' | 'video';
  fileName: string;
  storage: 'vercel-blob-oidc' | 'vercel-blob-token' | 'local';
}> {
  const { buffer, mime, originalFileName, ownerUid, req, uploadsDir } = params;
  const spec = ALLOWED_MEDIA_MIME[mime];
  if (!spec) {
    throw new Error('Type de fichier non supporté. Utilisez une image ou une vidéo valide.');
  }

  const safeFileName = `${crypto.randomUUID()}.${spec.ext}`;
  const safeOwner = sanitizeOwnerSegment(ownerUid);
  const blobPathname = `agoralink/${safeOwner}/${safeFileName}`;
  const displayFileName =
    typeof originalFileName === 'string' && originalFileName.trim()
      ? path.basename(originalFileName.trim()).slice(0, 120)
      : safeFileName;

  const storeId = readServerEnv('BLOB_STORE_ID');
  const oidcToken = await resolveOidcToken(req);

  // 1. Prefer Vercel OIDC authentication when available
  if (oidcToken && storeId) {
    const result = await putWithAdaptiveAccess(blobPathname, buffer, mime, { oidcToken, storeId });
    return {
      url: result.url,
      proxyUrl: `/api/media/file/${result.pathname}`,
      pathname: result.pathname,
      mediaType: spec.mediaType,
      fileName: displayFileName,
      storage: 'vercel-blob-oidc',
    };
  }

  // 2. Server-side BLOB_READ_WRITE_TOKEN (e.g. Google AI Studio Secrets for agoralink01-blob)
  const readWriteToken = readServerEnv('BLOB_READ_WRITE_TOKEN');
  if (readWriteToken) {
    const result = await putWithAdaptiveAccess(blobPathname, buffer, mime, { token: readWriteToken });
    return {
      url: result.url,
      proxyUrl: `/api/media/file/${result.pathname}`,
      pathname: result.pathname,
      mediaType: spec.mediaType,
      fileName: displayFileName,
      storage: 'vercel-blob-token',
    };
  }

  // 3. Confined local filesystem fallback for unconfigured local development
  const targetPath = path.resolve(uploadsDir, safeFileName);
  if (!targetPath.startsWith(uploadsDir + path.sep)) {
    throw new Error('Chemin de fichier refusé.');
  }
  await fs.promises.writeFile(targetPath, buffer);
  return {
    url: `/uploads/${safeFileName}`,
    proxyUrl: `/api/media/file/${safeFileName}`,
    pathname: safeFileName,
    mediaType: spec.mediaType,
    fileName: displayFileName,
    storage: 'local',
  };
}

export function assertSafeStoragePathname(rawPathname: string): string {
  let decoded = (rawPathname || '').trim();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    throw new Error('Chemin de fichier invalide.');
  }
  const normalized = decoded.trim().replace(/^\/+/, '');
  if (
    !normalized ||
    normalized.length > 240 ||
    normalized.includes('..') ||
    normalized.includes('\\') ||
    normalized.includes('//') ||
    !/^[a-zA-Z0-9._/-]+$/.test(normalized)
  ) {
    throw new Error('Nom de fichier ou chemin invalide.');
  }
  const isScopedBlob = normalized.startsWith('agoralink/');
  const isSingleLocalFile = !normalized.includes('/');
  if (!isScopedBlob && !isSingleLocalFile) {
    throw new Error('Chemin média non autorisé.');
  }
  return normalized;
}

function getMimeFromFilename(filename: string): string {
  const ext = path.extname(filename).toLowerCase().replace(/^\./, '');
  for (const [mime, spec] of Object.entries(ALLOWED_MEDIA_MIME)) {
    if (spec.ext === ext) return mime;
  }
  return 'application/octet-stream';
}

export async function retrieveMediaFromStorage(params: {
  rawPathname: string;
  req: Request;
  uploadsDir: string;
  ifNoneMatch?: string;
}): Promise<
  | { kind: 'not-modified'; etag?: string; cacheControl?: string }
  | {
      kind: 'blob';
      stream: ReadableStream<Uint8Array>;
      contentType: string;
      contentLength?: number;
      etag?: string;
      cacheControl?: string;
      contentDisposition?: string;
    }
  | {
      kind: 'local';
      filePath: string;
      contentType: string;
    }
  | null
> {
  const { rawPathname, req, uploadsDir, ifNoneMatch } = params;
  const safePathname = assertSafeStoragePathname(rawPathname);

  const storeId = readServerEnv('BLOB_STORE_ID');
  const oidcToken = await resolveOidcToken(req);
  const readWriteToken = readServerEnv('BLOB_READ_WRITE_TOKEN');

  const blobAuth: { oidcToken: string; storeId: string } | { token: string } | null =
    oidcToken && storeId
      ? { oidcToken, storeId }
      : readWriteToken
      ? { token: readWriteToken }
      : null;

  if (blobAuth && safePathname.startsWith('agoralink/')) {
    for (const accessMode of ['public', 'private'] as const) {
      try {
        const res = await get(safePathname, {
          access: accessMode,
          ifNoneMatch,
          ...blobAuth,
        });
        if (!res) continue;
        if (res.statusCode === 304) {
          return {
            kind: 'not-modified',
            etag: res.blob.etag,
            cacheControl: res.blob.cacheControl,
          };
        }
        const safeContentType = ALLOWED_MEDIA_MIME[res.blob.contentType?.toLowerCase() || '']
          ? res.blob.contentType
          : getMimeFromFilename(safePathname);
        return {
          kind: 'blob',
          stream: res.stream,
          contentType: safeContentType,
          contentLength: res.blob.size,
          etag: res.blob.etag,
          cacheControl: res.blob.cacheControl || 'public, max-age=31536000, immutable',
          contentDisposition: res.blob.contentDisposition,
        };
      } catch (err) {
        if (!isPrivateStoreAccessError(err)) {
          throw err;
        }
      }
    }
  }

  // Fallback to local uploads directory (confined strictly inside uploadsDir)
  const localFileName = path.basename(safePathname);
  const localPath = path.resolve(uploadsDir, localFileName);
  if (localPath.startsWith(uploadsDir + path.sep) && fs.existsSync(localPath)) {
    return {
      kind: 'local',
      filePath: localPath,
      contentType: getMimeFromFilename(localFileName),
    };
  }

  return null;
}

export async function listStoredMedia(params: {
  req: Request;
  prefix: string;
  limit?: number;
  cursor?: string;
  uploadsDir: string;
}): Promise<{
  files: Array<{
    pathname: string;
    url: string;
    proxyUrl: string;
    size: number;
    uploadedAt: string;
  }>;
  cursor?: string;
  hasMore: boolean;
}> {
  const { req, prefix, limit = 50, cursor, uploadsDir } = params;
  const safePrefix = assertSafeStoragePathname(prefix.replace(/\/+$/, '')) + '/';
  const storeId = readServerEnv('BLOB_STORE_ID');
  const oidcToken = await resolveOidcToken(req);
  const readWriteToken = readServerEnv('BLOB_READ_WRITE_TOKEN');

  const blobAuth: { oidcToken: string; storeId: string } | { token: string } | null =
    oidcToken && storeId
      ? { oidcToken, storeId }
      : readWriteToken
      ? { token: readWriteToken }
      : null;

  if (blobAuth) {
    const result = await list({
      prefix: safePrefix,
      limit: Math.min(Math.max(1, limit), 100),
      ...(cursor ? { cursor } : {}),
      ...blobAuth,
    });
    return {
      files: result.blobs.map((b) => ({
        pathname: b.pathname,
        url: b.url,
        proxyUrl: `/api/media/file/${b.pathname}`,
        size: b.size,
        uploadedAt: b.uploadedAt.toISOString(),
      })),
      cursor: result.cursor,
      hasMore: result.hasMore,
    };
  }

  const entries = await fs.promises.readdir(uploadsDir, { withFileTypes: true });
  const files: Array<{
    pathname: string;
    url: string;
    proxyUrl: string;
    size: number;
    uploadedAt: string;
  }> = [];
  for (const entry of entries) {
    if (!entry.isFile()) continue;
    const full = path.resolve(uploadsDir, entry.name);
    if (!full.startsWith(uploadsDir + path.sep)) continue;
    const stat = await fs.promises.stat(full);
    files.push({
      pathname: entry.name,
      url: `/uploads/${entry.name}`,
      proxyUrl: `/api/media/file/${entry.name}`,
      size: stat.size,
      uploadedAt: stat.mtime.toISOString(),
    });
  }
  return {
    files: files.slice(0, Math.min(Math.max(1, limit), 100)),
    hasMore: false,
  };
}

export async function getStoredMediaMetadata(params: {
  rawPathname: string;
  req: Request;
}) {
  const safePathname = assertSafeStoragePathname(params.rawPathname);
  const storeId = readServerEnv('BLOB_STORE_ID');
  const oidcToken = await resolveOidcToken(params.req);
  const readWriteToken = readServerEnv('BLOB_READ_WRITE_TOKEN');

  const blobAuth: { oidcToken: string; storeId: string } | { token: string } | null =
    oidcToken && storeId
      ? { oidcToken, storeId }
      : readWriteToken
      ? { token: readWriteToken }
      : null;

  if (!blobAuth) return null;
  return head(safePathname, blobAuth);
}

function assertSafeClientPathname(rawPathname: string): string {
  const normalized = (rawPathname || '').trim().replace(/^\/+/, '');
  if (!normalized || normalized.length > 180 || normalized.includes('..') || !/^[a-zA-Z0-9._/-]+$/.test(normalized)) {
    throw new Error('Nom de fichier ou chemin invalide.');
  }
  return normalized;
}

export async function handleClientBlobUpload(params: {
  req: Request;
  res: Response;
  authenticateRequest: (req: Request) => Promise<AuthUser | null>;
}): Promise<Response> {
  const { req, res, authenticateRequest } = params;
  const body = (req.body || {}) as { type?: string };

  const storeId = readServerEnv('BLOB_STORE_ID');
  const webhookPublicKey = readServerEnv('BLOB_WEBHOOK_PUBLIC_KEY');
  const oidcToken = await resolveOidcToken(req);

  const isCallback = body.type === 'blob.upload-completed';
  let authedUser: AuthUser | null = null;

  if (!isCallback) {
    authedUser = await authenticateRequest(req);
    if (!authedUser) {
      return res.status(401).json({ error: 'Authentification requise pour téléverser.' });
    }
  }

  // OIDC + BLOB_WEBHOOK_PUBLIC_KEY presigned direct upload flow (no static token exposed)
  if (oidcToken && storeId && webhookPublicKey) {
    try {
      const jsonResponse = await handleUploadPresigned({
        body: req.body as HandleUploadPresignedBody,
        request: req,
        webhookPublicKey,
        getSignedToken: async (pathname) => {
          const safePathname = assertSafeClientPathname(pathname);
          const token = await issueSignedToken({
            pathname: safePathname,
            operations: ['put'],
            allowedContentTypes: ALLOWED_CONTENT_TYPES,
            maximumSizeInBytes: MAX_DIRECT_BLOB_BYTES,
            oidcToken,
            storeId,
          });
          return {
            token,
            urlOptions: {
              addRandomSuffix: true,
              maximumSizeInBytes: MAX_DIRECT_BLOB_BYTES,
              allowedContentTypes: ALLOWED_CONTENT_TYPES,
              tokenPayload: JSON.stringify({ uid: authedUser!.uid }),
            },
          };
        },
        onUploadCompleted: async () => {
          // Completion verified via Ed25519 BLOB_WEBHOOK_PUBLIC_KEY
        },
      });
      return res.json(jsonResponse);
    } catch (err: any) {
      const status = isCallback ? 401 : 400;
      return res.status(status).json({ error: err?.message || 'Erreur lors de la signature Vercel Blob OIDC.' });
    }
  }

  // Never mint/expose client tokens from static BLOB_READ_WRITE_TOKEN; use backend /api/media/upload-file instead.
  return res.status(503).json({
    error: 'Utilisez les routes backend sécurisées (/api/media/upload-file ou /api/media/upload).',
  });
}
