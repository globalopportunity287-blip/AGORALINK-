import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request, Response } from 'express';
import { put, issueSignedToken } from '@vercel/blob';
import { handleUpload, handleUploadPresigned, type HandleUploadBody, type HandleUploadPresignedBody } from '@vercel/blob/client';
import { getVercelOidcToken } from '@vercel/oidc';
import type { AuthUser } from '../middleware/auth.ts';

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
export const MAX_DIRECT_BLOB_BYTES = 50 * 1024 * 1024; // 50 MB for direct presigned Blob uploads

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
    };
  }

  if (readWriteToken) {
    return {
      configured: true,
      mode: 'token',
      directUpload: true,
    };
  }

  return {
    configured: false,
    mode: 'local',
    directUpload: false,
  };
}

export async function uploadBufferToStorage(params: {
  buffer: Buffer;
  mime: string;
  originalFileName?: string;
  req: Request;
  uploadsDir: string;
}): Promise<{ url: string; mediaType: 'image' | 'video'; fileName: string; storage: 'vercel-blob-oidc' | 'vercel-blob-token' | 'local' }> {
  const { buffer, mime, originalFileName, req, uploadsDir } = params;
  const spec = ALLOWED_MEDIA_MIME[mime];
  if (!spec) {
    throw new Error('Type de fichier non supporté. Utilisez une image ou une vidéo valide.');
  }

  const safeFileName = `${crypto.randomUUID()}.${spec.ext}`;
  const blobPathname = `agoralink/${safeFileName}`;
  const displayFileName = typeof originalFileName === 'string' && originalFileName.trim()
    ? path.basename(originalFileName.trim()).slice(0, 120)
    : safeFileName;

  const storeId = readServerEnv('BLOB_STORE_ID');
  const oidcToken = await resolveOidcToken(req);

  // 1. Prefer Vercel OIDC authentication when available (no static BLOB_READ_WRITE_TOKEN required)
  if (oidcToken && storeId) {
    const result = await put(blobPathname, buffer, {
      access: 'public',
      addRandomSuffix: true,
      contentType: mime,
      oidcToken,
      storeId,
    });
    return {
      url: result.url,
      mediaType: spec.mediaType,
      fileName: displayFileName,
      storage: 'vercel-blob-oidc',
    };
  }

  // 2. Optional static BLOB_READ_WRITE_TOKEN fallback when OIDC is not available
  const readWriteToken = readServerEnv('BLOB_READ_WRITE_TOKEN');
  if (readWriteToken) {
    const result = await put(blobPathname, buffer, {
      access: 'public',
      addRandomSuffix: true,
      contentType: mime,
      token: readWriteToken,
    });
    return {
      url: result.url,
      mediaType: spec.mediaType,
      fileName: displayFileName,
      storage: 'vercel-blob-token',
    };
  }

  // 3. Confined local filesystem storage for local development
  const targetPath = path.resolve(uploadsDir, safeFileName);
  if (!targetPath.startsWith(uploadsDir + path.sep)) {
    throw new Error('Chemin de fichier refusé.');
  }
  await fs.promises.writeFile(targetPath, buffer);
  return {
    url: `/uploads/${safeFileName}`,
    mediaType: spec.mediaType,
    fileName: displayFileName,
    storage: 'local',
  };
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
  const readWriteToken = readServerEnv('BLOB_READ_WRITE_TOKEN');
  const oidcToken = await resolveOidcToken(req);

  const isCallback = body.type === 'blob.upload-completed';
  let authedUser: AuthUser | null = null;

  if (!isCallback) {
    authedUser = await authenticateRequest(req);
    if (!authedUser) {
      return res.status(401).json({ error: 'Authentification requise pour téléverser.' });
    }
  }

  // Prefer OIDC + BLOB_WEBHOOK_PUBLIC_KEY presigned upload flow when available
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

  // Fallback to handleUpload only if static BLOB_READ_WRITE_TOKEN is configured
  if (readWriteToken) {
    try {
      const jsonResponse = await handleUpload({
        token: readWriteToken,
        body: req.body as HandleUploadBody,
        request: req,
        onBeforeGenerateToken: async () => {
          return {
            allowedContentTypes: ALLOWED_CONTENT_TYPES,
            maximumSizeInBytes: MAX_DIRECT_BLOB_BYTES,
            addRandomSuffix: true,
            tokenPayload: JSON.stringify({ uid: authedUser!.uid }),
          };
        },
        onUploadCompleted: async () => {
          // Completion verified via HMAC callback signature
        },
      });
      return res.json(jsonResponse);
    } catch (err: any) {
      const status = isCallback ? 401 : 400;
      return res.status(status).json({ error: err?.message || 'Erreur lors de la signature Vercel Blob.' });
    }
  }

  return res.status(503).json({
    error: 'Téléversement direct Vercel Blob non configuré dans cet environnement.',
  });
}
