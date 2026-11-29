import http from 'node:http';
import fs from 'node:fs';
import crypto from 'node:crypto';
import path from 'node:path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import { WebSocketServer, WebSocket } from 'ws';
import swaggerUi from 'swagger-ui-express';
import dotenv from 'dotenv';
import {
  decryptSensitive,
  encryptSensitive,
  hashPassword,
  signJwt,
  verifyJwt,
  verifyPassword,
} from './server/services/cryptoService.ts';
import type { JwtClaims } from './server/services/cryptoService.ts';
import {
  ALL_PERMISSIONS,
  hasPermission,
  isSafeAssetUrl,
  slugifyTitle,
  validatePasswordStrength,
} from './server/services/rbacService.ts';
import type { Permission } from './server/services/rbacService.ts';
import { dataStore } from './server/services/dataStore.ts';
import { swaggerDocument } from './server/services/swaggerSpec.ts';
import {
  parseAndValidateHeaderSettings,
  validateAdSlotInput,
} from './server/services/headerAdService.ts';
import {
  normalizeArticleTags,
  normalizeCustomSlug,
  sanitizeEditorialHtml,
  stripHtmlToText,
  validateUploadedImageBuffer,
} from './server/services/editorialContentService.ts';
import { parseAndValidateSiteProfile } from './server/services/siteProfileService.ts';
import { verifyFirebaseIdToken } from './server/services/firebaseTokenVerifier.ts';
import { cacheService } from './server/services/cacheService.ts';

dotenv.config();

interface AuthenticatedRequest extends Request {
  auth?: JwtClaims;
}

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const UPLOADS_DIR = path.resolve(process.cwd(), '.data', 'uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

app.use(
  '/uploads',
  (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=604800');
    res.setHeader('X-Cache-Epoch', String(cacheService.getEpoch()));
    next();
  },
  express.static(UPLOADS_DIR, { dotfiles: 'deny', fallthrough: false }),
);

app.use(express.json({ limit: '1mb' }));

function broadcastWs(event: string, payload: unknown): void {
  const frame = JSON.stringify({
    event,
    payload,
    timestamp: new Date().toISOString(),
  });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(frame);
    }
  }
}

function emitNotification(
  type: 'article' | 'user' | 'security' | 'chat' | 'mail',
  title: string,
  message: string,
  actorName: string,
) {
  const notification = dataStore.addNotification({
    id: `not_${crypto.randomUUID().slice(0, 8)}`,
    type,
    title,
    message,
    actorName,
    read: false,
    createdAt: new Date().toISOString(),
  });
  broadcastWs('notification:new', notification);
  return notification;
}

wss.on('connection', (socket) => {
  socket.send(
    JSON.stringify({
      event: 'ws:connected',
      payload: {
        connectedClients: wss.clients.size,
        notifications: dataStore.getNotifications(),
      },
      timestamp: new Date().toISOString(),
    }),
  );
});

// Auth Middleware (Accepts both internal JWT and Firebase ID Token)
async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const claims = verifyJwt(token);
  if (claims) {
    const user = dataStore.getUserById(claims.sub);
    const role = dataStore.getRoleById(user?.roleId ?? claims.roleId);
    req.auth = {
      ...claims,
      roleId: user?.roleId ?? claims.roleId,
      permissions: role?.permissions ?? claims.permissions,
    };
    next();
    return;
  }

  try {
    const fbToken = await verifyFirebaseIdToken(token);
    if (!fbToken.emailVerified) {
      res.status(403).json({ error: 'Email akun Firebase belum terverifikasi.' });
      return;
    }
    const isBootAdmin = fbToken.email.toLowerCase() === 'acehmarket.kontak@gmail.com';
    const existingUser = dataStore.getUserByEmail(fbToken.email);
    const resolvedRoleId = isBootAdmin
      ? 'super_admin'
      : existingUser?.roleId || 'contributor';
    const role = dataStore.getRoleById(resolvedRoleId);
    req.auth = {
      sub: fbToken.uid,
      email: fbToken.email,
      name: fbToken.name,
      roleId: resolvedRoleId,
      permissions: role?.permissions ?? (isBootAdmin ? [...ALL_PERMISSIONS] : ['articles:read', 'articles:write', 'gallery:manage']),
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

function requirePermission(permission: Permission) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.auth) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!hasPermission(req.auth.permissions, permission)) {
      res.status(403).json({
        error: `Forbidden: requires '${permission}' permission.`,
      });
      return;
    }
    next();
  };
}

// Swagger UI & OpenAPI JSON
app.get('/api/v1/openapi.json', (_req, res) => {
  res.json(swaggerDocument);
});
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// Health Microservice
app.get('/api/v1/health', (_req, res) => {
  res.json({
    status: 'healthy',
    services: {
      authGateway: 'up',
      userService: 'up',
      encryptionEngine: 'AES-256-GCM',
      editorialCms: 'up',
      websocketHub: `up (${wss.clients.size} connected)`,
    },
    timestamp: new Date().toISOString(),
  });
});

// ==========================================
// 1. Auth Microservice (/api/v1/auth)
// ==========================================
app.get('/api/v1/auth/status', (_req, res) => {
  res.json({
    adminClaimed: dataStore.isAdminClaimed(),
    envPasscodeConfigured: Boolean(process.env.ADMIN_PASSCODE?.trim()),
  });
});

app.post('/api/v1/auth/bootstrap-admin', (req, res) => {
  if (dataStore.isAdminClaimed()) {
    res.status(409).json({
      error: 'Workspace administrator has already been claimed. Please sign in.',
    });
    return;
  }

  const { name, email, password, phone, address, nationalId } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }
  if (typeof email !== 'string' || !email.includes('@')) {
    res.status(400).json({ error: 'Valid email address is required.' });
    return;
  }
  const pwdCheck = validatePasswordStrength(password);
  if (!pwdCheck.valid) {
    res.status(400).json({ error: pwdCheck.error });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (dataStore.getUserByEmail(normalizedEmail)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const now = new Date().toISOString();
  const role = dataStore.getRoleById('super_admin');
  const newUser = dataStore.addUser({
    id: `usr_${crypto.randomUUID().slice(0, 8)}`,
    name: name.trim(),
    email: normalizedEmail,
    roleId: 'super_admin',
    department: 'Editorial Leadership',
    bio: 'Workspace Super Administrator overseeing editorial governance and data security.',
    avatarUrl: '/src/assets/images/avatar_editor_chief_1795834434021.jpg',
    status: 'active',
    passwordHash: hashPassword(password),
    encryptedPhone: encryptSensitive(typeof phone === 'string' ? phone.trim() : '+62 811 0000 0001'),
    encryptedAddress: encryptSensitive(typeof address === 'string' ? address.trim() : 'Jakarta Editorial HQ'),
    encryptedNationalId: encryptSensitive(
      typeof nationalId === 'string' && nationalId.trim() ? nationalId.trim() : 'PRESS-ADMIN-2026',
    ),
    articlesCount: 0,
    lastActiveAt: now,
    createdAt: now,
    updatedAt: now,
  });

  dataStore.markAdminClaimed();

  const permissions = role?.permissions ?? [...ALL_PERMISSIONS];
  const token = signJwt({
    sub: newUser.id,
    email: newUser.email,
    name: newUser.name,
    roleId: newUser.roleId,
    permissions,
  });

  emitNotification(
    'security',
    'Super Admin Claimed',
    `${newUser.name} claimed workspace administrator privileges with AES-256-GCM encryption.`,
    newUser.name,
  );

  res.status(201).json({
    token,
    user: dataStore.toPublicUserDto(newUser),
    permissions,
  });
});

app.post('/api/v1/auth/register', (req, res) => {
  const { name, email, password, department, phone, address, nationalId } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }
  if (typeof email !== 'string' || !email.includes('@')) {
    res.status(400).json({ error: 'Valid email address is required.' });
    return;
  }
  const pwdCheck = validatePasswordStrength(password);
  if (!pwdCheck.valid) {
    res.status(400).json({ error: pwdCheck.error });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (dataStore.getUserByEmail(normalizedEmail)) {
    res.status(409).json({ error: 'Email is already registered.' });
    return;
  }

  const now = new Date().toISOString();
  const roleId = 'contributor';
  const role = dataStore.getRoleById(roleId);
  const newUser = dataStore.addUser({
    id: `usr_${crypto.randomUUID().slice(0, 8)}`,
    name: name.trim(),
    email: normalizedEmail,
    roleId,
    department: typeof department === 'string' && department.trim() ? department.trim() : 'Editorial Desk',
    bio: 'Contributing journalist and writer.',
    avatarUrl: '',
    status: 'active',
    passwordHash: hashPassword(password),
    encryptedPhone: encryptSensitive(typeof phone === 'string' ? phone.trim() : ''),
    encryptedAddress: encryptSensitive(typeof address === 'string' ? address.trim() : ''),
    encryptedNationalId: encryptSensitive(typeof nationalId === 'string' ? nationalId.trim() : ''),
    articlesCount: 0,
    lastActiveAt: now,
    createdAt: now,
    updatedAt: now,
  });

  const permissions = role?.permissions ?? [];
  const token = signJwt({
    sub: newUser.id,
    email: newUser.email,
    name: newUser.name,
    roleId: newUser.roleId,
    permissions,
  });

  emitNotification(
    'user',
    'Anggota Baru Terdaftar',
    `${newUser.name} bergabung sebagai Contributor.`,
    newUser.name,
  );

  res.status(201).json({
    token,
    user: dataStore.toPublicUserDto(newUser),
    permissions,
  });
});

app.post('/api/v1/auth/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const envAdminPasscode = process.env.ADMIN_PASSCODE?.trim();

  let user = dataStore.getUserByEmail(normalizedEmail);
  if (envAdminPasscode && password === envAdminPasscode) {
    // Environment admin passcode override
    if (!user) {
      const now = new Date().toISOString();
      user = dataStore.addUser({
        id: `usr_${crypto.randomUUID().slice(0, 8)}`,
        name: 'Workspace Admin',
        email: normalizedEmail,
        roleId: 'super_admin',
        department: 'Editorial Leadership',
        bio: 'Configured via server ADMIN_PASSCODE.',
        avatarUrl: '/src/assets/images/avatar_editor_chief_1795834434021.jpg',
        status: 'active',
        passwordHash: hashPassword(password),
        encryptedPhone: '',
        encryptedAddress: '',
        encryptedNationalId: '',
        articlesCount: 0,
        lastActiveAt: now,
        createdAt: now,
        updatedAt: now,
      });
    }
  } else {
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
  }

  if (user.status === 'suspended') {
    res.status(403).json({ error: 'This account is suspended. Contact an administrator.' });
    return;
  }

  const role = dataStore.getRoleById(user.roleId);
  const permissions = role?.permissions ?? [];
  const token = signJwt({
    sub: user.id,
    email: user.email,
    name: user.name,
    roleId: user.roleId,
    permissions,
  });

  dataStore.updateUser(user.id, (prev) => ({
    ...prev,
    lastActiveAt: new Date().toISOString(),
  }));

  res.json({
    token,
    user: dataStore.toPublicUserDto(user),
    permissions,
  });
});

app.get('/api/v1/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = dataStore.getUserById(req.auth!.sub);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({
    user: dataStore.toPublicUserDto(user),
    claims: req.auth,
  });
});

// ==========================================
// 2. Users Microservice (/api/v1/users)
// ==========================================
app.get('/api/v1/users', requireAuth, requirePermission('users:read'), (_req, res) => {
  const users = dataStore.getRawUsers().map((u) => dataStore.toPublicUserDto(u));
  res.json({ users });
});

app.post('/api/v1/users', requireAuth, requirePermission('users:write'), (req: AuthenticatedRequest, res) => {
  const { name, email, roleId, department, bio, phone, address, nationalId } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'User name must be at least 2 characters.' });
    return;
  }
  if (typeof email !== 'string' || !email.includes('@')) {
    res.status(400).json({ error: 'Valid email is required.' });
    return;
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (dataStore.getUserByEmail(normalizedEmail)) {
    res.status(409).json({ error: 'A user with this email already exists.' });
    return;
  }
  const validRole = dataStore.getRoleById(typeof roleId === 'string' ? roleId : 'contributor');
  if (!validRole) {
    res.status(400).json({ error: 'Invalid roleId specified.' });
    return;
  }

  const now = new Date().toISOString();
  const created = dataStore.addUser({
    id: `usr_${crypto.randomUUID().slice(0, 8)}`,
    name: name.trim(),
    email: normalizedEmail,
    roleId: validRole.id,
    department: typeof department === 'string' && department.trim() ? department.trim() : 'Editorial Desk',
    bio: typeof bio === 'string' ? bio.trim().slice(0, 500) : '',
    avatarUrl: '',
    status: 'active',
    passwordHash: '',
    encryptedPhone: encryptSensitive(typeof phone === 'string' ? phone.trim() : ''),
    encryptedAddress: encryptSensitive(typeof address === 'string' ? address.trim() : ''),
    encryptedNationalId: encryptSensitive(typeof nationalId === 'string' ? nationalId.trim() : ''),
    articlesCount: 0,
    lastActiveAt: now,
    createdAt: now,
    updatedAt: now,
  });

  emitNotification(
    'user',
    'Pengguna Baru Ditambahkan',
    `${req.auth!.name} menambahkan ${created.name} (${validRole.name}) dengan enkripsi PII AES-256-GCM.`,
    req.auth!.name,
  );

  res.status(201).json({ user: dataStore.toPublicUserDto(created) });
});

app.patch('/api/v1/users/:id', requireAuth, requirePermission('users:write'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const existing = dataStore.getUserById(id);
  if (!existing) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  const { name, roleId, department, bio, status, phone, address, nationalId } = req.body ?? {};
  if (roleId && !dataStore.getRoleById(roleId)) {
    res.status(400).json({ error: 'Invalid roleId.' });
    return;
  }

  const updated = dataStore.updateUser(id, (prev) => ({
    ...prev,
    name: typeof name === 'string' && name.trim().length >= 2 ? name.trim() : prev.name,
    roleId: typeof roleId === 'string' ? roleId : prev.roleId,
    department: typeof department === 'string' ? department.trim() : prev.department,
    bio: typeof bio === 'string' ? bio.trim().slice(0, 500) : prev.bio,
    status: status === 'active' || status === 'invited' || status === 'suspended' ? status : prev.status,
    encryptedPhone: typeof phone === 'string' ? encryptSensitive(phone.trim()) : prev.encryptedPhone,
    encryptedAddress: typeof address === 'string' ? encryptSensitive(address.trim()) : prev.encryptedAddress,
    encryptedNationalId:
      typeof nationalId === 'string' ? encryptSensitive(nationalId.trim()) : prev.encryptedNationalId,
    updatedAt: new Date().toISOString(),
  }));

  if (!updated) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }

  emitNotification(
    'user',
    'Profil Pengguna Diperbarui',
    `Data pengguna ${updated.name} diperbarui oleh ${req.auth!.name}.`,
    req.auth!.name,
  );

  res.json({ user: dataStore.toPublicUserDto(updated) });
});

app.delete('/api/v1/users/:id', requireAuth, requirePermission('users:delete'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  if (id === req.auth!.sub) {
    res.status(400).json({ error: 'Cannot delete the currently signed-in administrator account.' });
    return;
  }
  const target = dataStore.getUserById(id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  dataStore.deleteUser(id);
  emitNotification('user', 'Pengguna Dihapus', `${target.name} dihapus oleh ${req.auth!.name}.`, req.auth!.name);
  res.json({ deleted: true, id });
});

app.post(
  '/api/v1/users/:id/decrypt-pii',
  requireAuth,
  requirePermission('users:decrypt_pii'),
  (req: AuthenticatedRequest, res) => {
    const id = String(req.params.id);
    const target = dataStore.getUserById(id);
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const decrypted = dataStore.decryptUserPii(target);
    emitNotification(
      'security',
      'Audit Dekripsi PII',
      `${req.auth!.name} mendekripsi data PII milik ${target.name}.`,
      req.auth!.name,
    );
    res.json({ pii: decrypted });
  },
);

// ==========================================
// 3. Roles & RBAC Microservice (/api/v1/roles)
// ==========================================
app.get('/api/v1/roles', (_req, res) => {
  res.json({
    roles: dataStore.getRoles(),
    allPermissions: ALL_PERMISSIONS,
  });
});

app.post('/api/v1/roles', requireAuth, requirePermission('roles:manage'), (req: AuthenticatedRequest, res) => {
  const { id, name, description, permissions } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Role name must be at least 2 characters.' });
    return;
  }
  const validPerms = Array.isArray(permissions)
    ? permissions.filter((p) => (ALL_PERMISSIONS as readonly string[]).includes(p))
    : [];

  const roleId =
    typeof id === 'string' && id.trim()
      ? id.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_')
      : slugifyTitle(name).replace(/-/g, '_');

  const saved = dataStore.upsertRole({
    id: roleId,
    name: name.trim(),
    description: typeof description === 'string' ? description.trim().slice(0, 300) : '',
    permissions: validPerms,
    updatedAt: new Date().toISOString(),
  });

  emitNotification(
    'security',
    'Kebijakan RBAC Diperbarui',
    `${req.auth!.name} memperbarui hak akses peran ${saved.name}.`,
    req.auth!.name,
  );

  res.status(201).json({ role: saved });
});

// ==========================================
// 4. Articles & Blogposts Microservice (/api/v1/articles)
// ==========================================
app.get('/api/v1/articles', (_req, res) => {
  res.json({ articles: dataStore.getArticles() });
});

app.post('/api/v1/articles', requireAuth, requirePermission('articles:write'), (req: AuthenticatedRequest, res) => {
  const { title, category, excerpt, body, coverImage, tags, status } = req.body ?? {};
  if (typeof title !== 'string' || title.trim().length < 3) {
    res.status(400).json({ error: 'Article headline must be at least 3 characters.' });
    return;
  }
  const sanitizedBody = typeof body === 'string' ? sanitizeEditorialHtml(body) : '';
  const plainTextBody = stripHtmlToText(sanitizedBody);
  if (plainTextBody.length < 10) {
    res.status(400).json({ error: 'Konten artikel minimal harus terdiri dari 10 karakter teks.' });
    return;
  }
  const safeCover = typeof coverImage === 'string' ? coverImage.trim() : '';
  if (!isSafeAssetUrl(safeCover)) {
    res.status(400).json({ error: 'Invalid cover image URL.' });
    return;
  }

  const requestedCategory = typeof category === 'string' && category.trim().length >= 2
    ? category.trim().slice(0, 80)
    : 'Technology';
  const matchedCat = dataStore.getCategoryByName(requestedCategory);
  const finalCategory = matchedCat?.name ?? requestedCategory;
  const finalCategorySlug = matchedCat?.slug ?? slugifyTitle(finalCategory);
  const normalizedTags = normalizeArticleTags(tags);

  const requestedStatus = status === 'published' || status === 'review' || status === 'draft' ? status : 'draft';
  const finalStatus =
    requestedStatus === 'published' && !hasPermission(req.auth!.permissions, 'articles:publish')
      ? 'review'
      : requestedStatus;

  const now = new Date().toISOString();
  const wordCount = plainTextBody.split(/\s+/).filter(Boolean).length;
  const article = dataStore.addArticle({
    id: `art_${crypto.randomUUID().slice(0, 8)}`,
    title: title.trim(),
    slug: slugifyTitle(title),
    category: finalCategory,
    categorySlug: finalCategorySlug,
    excerpt:
      typeof excerpt === 'string' && excerpt.trim()
        ? excerpt.trim().slice(0, 400)
        : plainTextBody.slice(0, 160),
    body: sanitizedBody,
    coverImage: safeCover || '/src/assets/images/gallery_newsroom_desk_1795834434436.jpg',
    tags: normalizedTags,
    authorId: req.auth!.sub,
    authorName: req.auth!.name,
    status: finalStatus,
    views: finalStatus === 'published' ? 1 : 0,
    readTimeMin: Math.max(1, Math.ceil(wordCount / 180)),
    createdAt: now,
    updatedAt: now,
    publishedAt: finalStatus === 'published' ? now : null,
  });

  cacheService.invalidateBucket('analytics');
  broadcastWs('article:updated', article);
  emitNotification(
    'article',
    finalStatus === 'published' ? 'Artikel Baru Diterbitkan' : 'Draf Artikel Disimpan',
    `${req.auth!.name} ${finalStatus === 'published' ? 'menerbitkan' : 'menyimpan'} "${article.title}".`,
    req.auth!.name,
  );

  res.status(201).json({ article });
});

app.patch('/api/v1/articles/:id', requireAuth, requirePermission('articles:write'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const existing = dataStore.getArticleById(id);
  if (!existing) {
    res.status(404).json({ error: 'Article not found.' });
    return;
  }

  const { title, category, excerpt, body, coverImage, tags, status } = req.body ?? {};
  const safeCover = typeof coverImage === 'string' ? coverImage.trim() : existing.coverImage;
  if (!isSafeAssetUrl(safeCover)) {
    res.status(400).json({ error: 'Invalid cover image URL.' });
    return;
  }

  let nextBody = existing.body;
  let nextReadTimeMin = existing.readTimeMin;
  let nextPlainText = stripHtmlToText(existing.body);
  if (typeof body === 'string') {
    const sanitizedBody = sanitizeEditorialHtml(body);
    const plainTextBody = stripHtmlToText(sanitizedBody);
    if (plainTextBody.length < 10) {
      res.status(400).json({ error: 'Konten artikel minimal harus terdiri dari 10 karakter teks.' });
      return;
    }
    nextBody = sanitizedBody;
    nextPlainText = plainTextBody;
    const wordCount = plainTextBody.split(/\s+/).filter(Boolean).length;
    nextReadTimeMin = Math.max(1, Math.ceil(wordCount / 180));
  }

  let nextStatus = existing.status;
  if (status === 'draft' || status === 'review' || status === 'published' || status === 'archived') {
    if (status === 'published' && !hasPermission(req.auth!.permissions, 'articles:publish')) {
      nextStatus = 'review';
    } else {
      nextStatus = status;
    }
  }

  const requestedCat = typeof category === 'string' && category.trim().length >= 2
    ? category.trim().slice(0, 80)
    : existing.category;
  const matchedCat = dataStore.getCategoryByName(requestedCat);
  const nextCategory = matchedCat?.name ?? requestedCat;
  const nextCategorySlug = matchedCat?.slug ?? slugifyTitle(nextCategory);
  const nextTags = tags !== undefined ? normalizeArticleTags(tags) : (existing.tags ?? []);

  const now = new Date().toISOString();
  const updated = dataStore.updateArticle(id, (prev) => ({
    ...prev,
    title: typeof title === 'string' && title.trim().length >= 3 ? title.trim() : prev.title,
    slug: typeof title === 'string' && title.trim().length >= 3 ? slugifyTitle(title) : prev.slug,
    category: nextCategory,
    categorySlug: nextCategorySlug,
    excerpt:
      typeof excerpt === 'string'
        ? (excerpt.trim() ? excerpt.trim().slice(0, 400) : nextPlainText.slice(0, 160))
        : prev.excerpt,
    body: nextBody,
    coverImage: safeCover || prev.coverImage,
    tags: nextTags,
    readTimeMin: nextReadTimeMin,
    status: nextStatus,
    updatedAt: now,
    publishedAt: nextStatus === 'published' && !prev.publishedAt ? now : prev.publishedAt,
  }));

  if (updated) {
    cacheService.invalidateBucket('analytics');
    broadcastWs('article:updated', updated);
    emitNotification(
      'article',
      'Status Artikel Diperbarui',
      `"${updated.title}" kini berstatus ${updated.status}.`,
      req.auth!.name,
    );
  }

  res.json({ article: updated });
});

app.post(
  '/api/v1/uploads/feature-image',
  express.json({ limit: '8mb' }),
  requireAuth,
  requirePermission('articles:write'),
  (req: AuthenticatedRequest, res) => {
    const { filename, mimeType, dataBase64, compression } = req.body ?? {};
    if (typeof dataBase64 !== 'string' || !dataBase64.trim()) {
      res.status(400).json({ error: 'Payload gambar base64 wajib diisi.' });
      return;
    }

    const stripped = dataBase64.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '').trim();
    const buffer = Buffer.from(stripped, 'base64');
    const validation = validateUploadedImageBuffer(String(mimeType ?? ''), buffer);
    if (!validation.valid || !validation.ext) {
      res.status(400).json({ error: validation.error ?? 'File gambar tidak valid.' });
      return;
    }

    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    const safeFilename = `feat_${crypto.randomUUID().slice(0, 12)}.${validation.ext}`;
    const resolvedPath = path.resolve(UPLOADS_DIR, safeFilename);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Path penyimpanan file tidak valid.' });
      return;
    }

    fs.writeFileSync(resolvedPath, buffer);
    const imageUrl = `/uploads/${safeFilename}`;
    const rawName = typeof filename === 'string' && filename.trim() ? filename.trim() : 'Feature Image';
    const cleanTitle = path.basename(rawName, path.extname(rawName)).slice(0, 80) || 'Feature Image';

    const compObj =
      typeof compression === 'object' && compression !== null
        ? (compression as Record<string, unknown>)
        : null;
    const imgWidth = typeof compObj?.width === 'number' && compObj.width > 0 ? Math.round(compObj.width) : 0;
    const imgHeight = typeof compObj?.height === 'number' && compObj.height > 0 ? Math.round(compObj.height) : 0;
    const originalBytes =
      typeof compObj?.originalBytes === 'number' && compObj.originalBytes > 0
        ? Math.round(compObj.originalBytes)
        : buffer.length;
    const savedPercent =
      typeof compObj?.savedPercent === 'number' && compObj.savedPercent >= 0
        ? Math.min(99, Math.round(compObj.savedPercent))
        : 0;
    const sizeKb = Math.max(1, Math.round(buffer.length / 1024));
    const dimensionsLabel =
      imgWidth > 0 && imgHeight > 0
        ? `${imgWidth} × ${imgHeight} · ${sizeKb} KB`
        : `${sizeKb} KB`;

    const item = dataStore.addGalleryItem({
      id: `gal_${crypto.randomUUID().slice(0, 8)}`,
      title: cleanTitle,
      category: 'Editorial',
      imageUrl,
      ownerId: req.auth!.sub,
      ownerName: req.auth!.name,
      dimensions: dimensionsLabel,
      mimeType: String(mimeType ?? ''),
      createdAt: new Date().toISOString(),
    });

    cacheService.invalidateBucket('analytics');

    emitNotification(
      'article',
      'Feature Image Diunggah',
      `${req.auth!.name} mengunggah "${cleanTitle}" (${sizeKb} KB${savedPercent > 0 ? `, hemat ${savedPercent}%` : ''}).`,
      req.auth!.name,
    );

    res.status(201).json({
      url: imageUrl,
      item,
      compression: {
        originalBytes,
        compressedBytes: buffer.length,
        savedPercent,
        width: imgWidth,
        height: imgHeight,
        mimeType: String(mimeType ?? ''),
      },
    });
  },
);

app.delete('/api/v1/articles/:id', requireAuth, requirePermission('articles:delete'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const deleted = dataStore.deleteArticle(id);
  if (!deleted) {
    res.status(404).json({ error: 'Article not found.' });
    return;
  }
  cacheService.invalidateBucket('analytics');
  res.json({ deleted: true, id });
});

// ==========================================
// 4B. Rubric Categories Microservice (/api/v1/categories)
// ==========================================
app.get('/api/v1/categories', (_req, res) => {
  res.json({ categories: dataStore.getCategories() });
});

app.post('/api/v1/categories', requireAuth, requirePermission('articles:write'), (req: AuthenticatedRequest, res) => {
  const { name, slug, description, isActive } = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length < 2) {
    res.status(400).json({ error: 'Nama kategori/rubrik minimal 2 karakter.' });
    return;
  }
  const cleanName = name.trim().slice(0, 80);
  const slugCheck = normalizeCustomSlug(typeof slug === 'string' ? slug : undefined, cleanName);
  if (!slugCheck.valid) {
    res.status(400).json({ error: slugCheck.error });
    return;
  }

  if (dataStore.getCategoryByName(cleanName)) {
    res.status(409).json({ error: `Kategori "${cleanName}" sudah ada.` });
    return;
  }
  if (dataStore.getCategoryBySlug(slugCheck.slug)) {
    res.status(409).json({ error: `URL slug "/rubrik/${slugCheck.slug}" sudah digunakan.` });
    return;
  }

  const now = new Date().toISOString();
  const created = dataStore.addCategory({
    id: `cat_${crypto.randomUUID().slice(0, 8)}`,
    name: cleanName,
    slug: slugCheck.slug,
    description: typeof description === 'string' ? description.trim().slice(0, 240) : '',
    isActive: typeof isActive === 'boolean' ? isActive : true,
    createdAt: now,
    updatedAt: now,
  });

  broadcastWs('category:updated', created);
  emitNotification(
    'article',
    'Rubrik Baru Ditambahkan',
    `${req.auth!.name} menambahkan rubrik "${created.name}" (/rubrik/${created.slug}).`,
    req.auth!.name,
  );

  res.status(201).json({ category: created });
});

app.patch('/api/v1/categories/:id', requireAuth, requirePermission('articles:write'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const existing = dataStore.getCategoryById(id);
  if (!existing) {
    res.status(404).json({ error: 'Kategori/rubrik tidak ditemukan.' });
    return;
  }

  const { name, slug, description, isActive } = req.body ?? {};
  const nextName = typeof name === 'string' && name.trim().length >= 2 ? name.trim().slice(0, 80) : existing.name;
  const slugSource = typeof slug === 'string' && slug.trim() ? slug : existing.slug;
  const slugCheck = normalizeCustomSlug(slugSource, nextName);
  if (!slugCheck.valid) {
    res.status(400).json({ error: slugCheck.error });
    return;
  }

  const dupName = dataStore.getCategoryByName(nextName);
  if (dupName && dupName.id !== id) {
    res.status(409).json({ error: `Nama rubrik "${nextName}" sudah digunakan.` });
    return;
  }
  const dupSlug = dataStore.getCategoryBySlug(slugCheck.slug);
  if (dupSlug && dupSlug.id !== id) {
    res.status(409).json({ error: `URL slug "/rubrik/${slugCheck.slug}" sudah digunakan.` });
    return;
  }

  const updated = dataStore.updateCategory(id, (prev) => ({
    ...prev,
    name: nextName,
    slug: slugCheck.slug,
    description: typeof description === 'string' ? description.trim().slice(0, 240) : prev.description,
    isActive: typeof isActive === 'boolean' ? isActive : prev.isActive,
    updatedAt: new Date().toISOString(),
  }));

  if (updated) {
    broadcastWs('category:updated', updated);
    emitNotification(
      'article',
      'Rubrik & URL Slug Diperbarui',
      `${req.auth!.name} memperbarui rubrik "${updated.name}" (/rubrik/${updated.slug}).`,
      req.auth!.name,
    );
  }

  res.json({ category: updated });
});

app.delete('/api/v1/categories/:id', requireAuth, requirePermission('articles:delete'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const allCats = dataStore.getCategories();
  if (allCats.length <= 1) {
    res.status(400).json({ error: 'Minimal harus tersisa satu rubrik aktif.' });
    return;
  }
  const target = dataStore.getCategoryById(id);
  if (!target) {
    res.status(404).json({ error: 'Kategori tidak ditemukan.' });
    return;
  }
  dataStore.deleteCategory(id);
  broadcastWs('category:updated', { deleted: id });
  res.json({ deleted: true, id });
});

// ==========================================
// 4C. Static Pages Microservice (/api/v1/pages)
// ==========================================
app.get('/api/v1/pages', (_req, res) => {
  res.json({ pages: dataStore.getStaticPages() });
});

app.post('/api/v1/pages', requireAuth, requirePermission('articles:write'), (req: AuthenticatedRequest, res) => {
  const { title, slug, metaDescription, body, template, showInMenu, status } = req.body ?? {};
  if (typeof title !== 'string' || title.trim().length < 2) {
    res.status(400).json({ error: 'Judul halaman statis minimal 2 karakter.' });
    return;
  }
  const slugCheck = normalizeCustomSlug(typeof slug === 'string' ? slug : undefined, title.trim());
  if (!slugCheck.valid) {
    res.status(400).json({ error: slugCheck.error });
    return;
  }
  if (dataStore.getStaticPageBySlug(slugCheck.slug)) {
    res.status(409).json({ error: `URL slug "/halaman/${slugCheck.slug}" sudah dipakai halaman lain.` });
    return;
  }

  const sanitizedBody = typeof body === 'string' ? sanitizeEditorialHtml(body) : '';
  const plainText = stripHtmlToText(sanitizedBody);
  if (plainText.length < 10) {
    res.status(400).json({ error: 'Isi halaman statis minimal 10 karakter teks.' });
    return;
  }

  const allowedTemplates = ['standard', 'editorial_info', 'legal'] as const;
  const finalTemplate = allowedTemplates.includes(template) ? template : 'standard';
  const finalStatus = status === 'published' ? 'published' : 'draft';
  const now = new Date().toISOString();

  const created = dataStore.addStaticPage({
    id: `page_${crypto.randomUUID().slice(0, 8)}`,
    title: title.trim().slice(0, 160),
    slug: slugCheck.slug,
    metaDescription:
      typeof metaDescription === 'string' && metaDescription.trim()
        ? metaDescription.trim().slice(0, 320)
        : plainText.slice(0, 160),
    body: sanitizedBody,
    template: finalTemplate,
    showInMenu: typeof showInMenu === 'boolean' ? showInMenu : true,
    status: finalStatus,
    authorId: req.auth!.sub,
    authorName: req.auth!.name,
    createdAt: now,
    updatedAt: now,
    publishedAt: finalStatus === 'published' ? now : null,
  });

  broadcastWs('page:updated', created);
  emitNotification(
    'article',
    finalStatus === 'published' ? 'Halaman Statis Diterbitkan' : 'Draf Halaman Statis Disimpan',
    `${req.auth!.name} menyimpan halaman "/halaman/${created.slug}".`,
    req.auth!.name,
  );

  res.status(201).json({ page: created });
});

app.patch('/api/v1/pages/:id', requireAuth, requirePermission('articles:write'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const existing = dataStore.getStaticPageById(id);
  if (!existing) {
    res.status(404).json({ error: 'Halaman statis tidak ditemukan.' });
    return;
  }

  const { title, slug, metaDescription, body, template, showInMenu, status } = req.body ?? {};
  const nextTitle = typeof title === 'string' && title.trim().length >= 2 ? title.trim().slice(0, 160) : existing.title;
  const slugSource = typeof slug === 'string' && slug.trim() ? slug : existing.slug;
  const slugCheck = normalizeCustomSlug(slugSource, nextTitle);
  if (!slugCheck.valid) {
    res.status(400).json({ error: slugCheck.error });
    return;
  }
  const dupSlug = dataStore.getStaticPageBySlug(slugCheck.slug);
  if (dupSlug && dupSlug.id !== id) {
    res.status(409).json({ error: `URL slug "/halaman/${slugCheck.slug}" sudah dipakai halaman lain.` });
    return;
  }

  let nextBody = existing.body;
  let nextPlainText = stripHtmlToText(existing.body);
  if (typeof body === 'string') {
    const sanitizedBody = sanitizeEditorialHtml(body);
    const plainText = stripHtmlToText(sanitizedBody);
    if (plainText.length < 10) {
      res.status(400).json({ error: 'Isi halaman statis minimal 10 karakter teks.' });
      return;
    }
    nextBody = sanitizedBody;
    nextPlainText = plainText;
  }

  const allowedTemplates = ['standard', 'editorial_info', 'legal'] as const;
  const nextTemplate = allowedTemplates.includes(template) ? template : existing.template;
  const nextStatus = status === 'published' || status === 'draft' ? status : existing.status;
  const now = new Date().toISOString();

  const updated = dataStore.updateStaticPage(id, (prev) => ({
    ...prev,
    title: nextTitle,
    slug: slugCheck.slug,
    metaDescription:
      typeof metaDescription === 'string'
        ? (metaDescription.trim() ? metaDescription.trim().slice(0, 320) : nextPlainText.slice(0, 160))
        : prev.metaDescription,
    body: nextBody,
    template: nextTemplate,
    showInMenu: typeof showInMenu === 'boolean' ? showInMenu : prev.showInMenu,
    status: nextStatus,
    updatedAt: now,
    publishedAt: nextStatus === 'published' && !prev.publishedAt ? now : prev.publishedAt,
  }));

  if (updated) {
    broadcastWs('page:updated', updated);
    emitNotification(
      'article',
      'Halaman Statis Diperbarui',
      `${req.auth!.name} memperbarui halaman "${updated.title}" (/halaman/${updated.slug}).`,
      req.auth!.name,
    );
  }

  res.json({ page: updated });
});

app.delete('/api/v1/pages/:id', requireAuth, requirePermission('articles:delete'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const deleted = dataStore.deleteStaticPage(id);
  if (!deleted) {
    res.status(404).json({ error: 'Halaman statis tidak ditemukan.' });
    return;
  }
  broadcastWs('page:updated', { deleted: id });
  res.json({ deleted: true, id });
});

// ==========================================
// 4D. Laman Panduan & Database SQL Seed Microservice
// ==========================================
app.get('/api/v1/guides', (_req, res) => {
  const cached = cacheService.get<ReturnType<typeof dataStore.getGuides>>('guides', 'all');
  if (cached) {
    res.setHeader('X-Cache-Status', 'HIT');
    res.setHeader('X-Cache-Epoch', String(cacheService.getEpoch()));
    res.json({ guides: cached });
    return;
  }
  const guides = dataStore.getGuides();
  cacheService.set('guides', 'all', guides, 60_000);
  res.setHeader('X-Cache-Status', 'MISS');
  res.setHeader('X-Cache-Epoch', String(cacheService.getEpoch()));
  res.json({ guides });
});

app.post('/api/v1/guides', requireAuth, requirePermission('articles:write'), (req: AuthenticatedRequest, res) => {
  const { title, slug, category, summary, body, targetRole, sortOrder, isPublished } = req.body ?? {};
  if (typeof title !== 'string' || title.trim().length < 3) {
    res.status(400).json({ error: 'Judul panduan minimal 3 karakter.' });
    return;
  }
  const slugCheck = normalizeCustomSlug(typeof slug === 'string' ? slug : undefined, title.trim());
  if (!slugCheck.valid) {
    res.status(400).json({ error: slugCheck.error });
    return;
  }
  if (dataStore.getGuideBySlug(slugCheck.slug)) {
    res.status(409).json({ error: `Slug panduan "${slugCheck.slug}" sudah digunakan.` });
    return;
  }
  const sanitizedBody = typeof body === 'string' ? sanitizeEditorialHtml(body) : '';
  if (stripHtmlToText(sanitizedBody).length < 10) {
    res.status(400).json({ error: 'Konten panduan minimal 10 karakter teks.' });
    return;
  }

  const allowedCats = ['editorial', 'database', 'security', 'seo_ads', 'api'] as const;
  const finalCategory = allowedCats.includes(category) ? category : 'editorial';
  const now = new Date().toISOString();
  const created = dataStore.addGuide({
    id: `guide_${crypto.randomUUID().slice(0, 8)}`,
    slug: slugCheck.slug,
    title: title.trim().slice(0, 160),
    category: finalCategory,
    summary: typeof summary === 'string' ? summary.trim().slice(0, 320) : '',
    body: sanitizedBody,
    targetRole: typeof targetRole === 'string' && targetRole.trim() ? targetRole.trim().slice(0, 60) : 'all',
    sortOrder: typeof sortOrder === 'number' && Number.isFinite(sortOrder) ? Math.max(0, Math.round(sortOrder)) : 99,
    isPublished: typeof isPublished === 'boolean' ? isPublished : true,
    authorId: req.auth!.sub,
    authorName: req.auth!.name,
    createdAt: now,
    updatedAt: now,
  });

  cacheService.invalidateBucket('guides');
  emitNotification(
    'article',
    'Panduan Baru Ditambahkan',
    `${req.auth!.name} menambahkan panduan "${created.title}".`,
    req.auth!.name,
  );
  res.status(201).json({ guide: created });
});

app.patch('/api/v1/guides/:id', requireAuth, requirePermission('articles:write'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const existing = dataStore.getGuideById(id);
  if (!existing) {
    res.status(404).json({ error: 'Panduan tidak ditemukan.' });
    return;
  }

  const { title, slug, category, summary, body, targetRole, sortOrder, isPublished } = req.body ?? {};
  const nextTitle = typeof title === 'string' && title.trim().length >= 3 ? title.trim().slice(0, 160) : existing.title;
  const slugSource = typeof slug === 'string' && slug.trim() ? slug : existing.slug;
  const slugCheck = normalizeCustomSlug(slugSource, nextTitle);
  if (!slugCheck.valid) {
    res.status(400).json({ error: slugCheck.error });
    return;
  }
  const dupSlug = dataStore.getGuideBySlug(slugCheck.slug);
  if (dupSlug && dupSlug.id !== id) {
    res.status(409).json({ error: `Slug panduan "${slugCheck.slug}" sudah digunakan.` });
    return;
  }

  let nextBody = existing.body;
  if (typeof body === 'string') {
    const sanitizedBody = sanitizeEditorialHtml(body);
    if (stripHtmlToText(sanitizedBody).length < 10) {
      res.status(400).json({ error: 'Konten panduan minimal 10 karakter teks.' });
      return;
    }
    nextBody = sanitizedBody;
  }

  const allowedCats = ['editorial', 'database', 'security', 'seo_ads', 'api'] as const;
  const nextCategory = allowedCats.includes(category) ? category : existing.category;

  const updated = dataStore.updateGuide(id, (prev) => ({
    ...prev,
    title: nextTitle,
    slug: slugCheck.slug,
    category: nextCategory,
    summary: typeof summary === 'string' ? summary.trim().slice(0, 320) : prev.summary,
    body: nextBody,
    targetRole: typeof targetRole === 'string' && targetRole.trim() ? targetRole.trim().slice(0, 60) : prev.targetRole,
    sortOrder: typeof sortOrder === 'number' && Number.isFinite(sortOrder) ? Math.max(0, Math.round(sortOrder)) : prev.sortOrder,
    isPublished: typeof isPublished === 'boolean' ? isPublished : prev.isPublished,
    updatedAt: new Date().toISOString(),
  }));

  cacheService.invalidateBucket('guides');
  res.json({ guide: updated });
});

app.delete('/api/v1/guides/:id', requireAuth, requirePermission('articles:delete'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  if (!dataStore.deleteGuide(id)) {
    res.status(404).json({ error: 'Panduan tidak ditemukan.' });
    return;
  }
  cacheService.invalidateBucket('guides');
  res.json({ deleted: true, id });
});

app.get('/api/v1/database/schema.sql', (_req, res) => {
  const cached = cacheService.get<string>('database_sql', 'schema.sql');
  if (cached) {
    res.setHeader('X-Cache-Status', 'HIT');
    res.setHeader('X-Cache-Epoch', String(cacheService.getEpoch()));
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(cached);
    return;
  }
  const filePath = path.resolve(process.cwd(), 'database', 'schema.sql');
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'schema.sql not found' });
    return;
  }
  const content = fs.readFileSync(filePath, 'utf8');
  cacheService.set('database_sql', 'schema.sql', content, 300_000);
  res.setHeader('X-Cache-Status', 'MISS');
  res.setHeader('X-Cache-Epoch', String(cacheService.getEpoch()));
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(content);
});

app.get('/api/v1/database/seed.sql', (_req, res) => {
  const cached = cacheService.get<string>('database_sql', 'seed.sql');
  if (cached) {
    res.setHeader('X-Cache-Status', 'HIT');
    res.setHeader('X-Cache-Epoch', String(cacheService.getEpoch()));
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(cached);
    return;
  }
  const filePath = path.resolve(process.cwd(), 'database', 'seed.sql');
  if (!fs.existsSync(filePath)) {
    res.status(404).json({ error: 'seed.sql not found' });
    return;
  }
  const content = fs.readFileSync(filePath, 'utf8');
  cacheService.set('database_sql', 'seed.sql', content, 300_000);
  res.setHeader('X-Cache-Status', 'MISS');
  res.setHeader('X-Cache-Epoch', String(cacheService.getEpoch()));
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(content);
});

// ==========================================
// 5. Newsroom Chat & Mail Microservices
// ==========================================
app.get('/api/v1/messages', (req, res) => {
  const channel = typeof req.query.channel === 'string' ? req.query.channel : undefined;
  res.json({ messages: dataStore.getChatMessages(channel) });
});

app.post('/api/v1/messages', requireAuth, requirePermission('chat:send'), (req: AuthenticatedRequest, res) => {
  const { channel, content } = req.body ?? {};
  if (typeof content !== 'string' || !content.trim()) {
    res.status(400).json({ error: 'Message content cannot be empty.' });
    return;
  }
  const role = dataStore.getRoleById(req.auth!.roleId);
  const msg = dataStore.addChatMessage({
    id: `msg_${crypto.randomUUID().slice(0, 8)}`,
    channel: typeof channel === 'string' && channel.trim() ? channel.trim() : 'breaking-news',
    senderId: req.auth!.sub,
    senderName: req.auth!.name,
    senderRole: role?.name ?? req.auth!.roleId,
    content: content.trim().slice(0, 1500),
    createdAt: new Date().toISOString(),
  });

  broadcastWs('chat:message', msg);
  emitNotification(
    'chat',
    `Pesan baru di #${msg.channel}`,
    `${msg.senderName}: ${msg.content.slice(0, 80)}`,
    msg.senderName,
  );

  res.status(201).json({ message: msg });
});

app.get('/api/v1/mail', requireAuth, (_req, res) => {
  res.json({ mail: dataStore.getMailMessages() });
});

app.post('/api/v1/mail', requireAuth, requirePermission('mail:send'), (req: AuthenticatedRequest, res) => {
  const { toEmail, subject, body, priority } = req.body ?? {};
  if (typeof toEmail !== 'string' || !toEmail.includes('@')) {
    res.status(400).json({ error: 'Valid recipient email is required.' });
    return;
  }
  if (typeof subject !== 'string' || subject.trim().length < 2) {
    res.status(400).json({ error: 'Subject is required.' });
    return;
  }
  if (typeof body !== 'string' || body.trim().length < 2) {
    res.status(400).json({ error: 'Mail body is required.' });
    return;
  }

  const created = dataStore.addMailMessage({
    id: `mail_${crypto.randomUUID().slice(0, 8)}`,
    folder: 'sent',
    fromName: req.auth!.name,
    fromEmail: req.auth!.email,
    toEmail: toEmail.trim(),
    subject: subject.trim().slice(0, 200),
    body: body.trim().slice(0, 5000),
    unread: false,
    priority: priority === 'urgent' ? 'urgent' : 'normal',
    createdAt: new Date().toISOString(),
  });

  emitNotification(
    'mail',
    'Surat Redaksi Terkirim',
    `${req.auth!.name} mengirim "${created.subject}" ke ${created.toEmail}.`,
    req.auth!.name,
  );

  res.status(201).json({ mail: created });
});

app.patch('/api/v1/mail/:id/read', requireAuth, (req, res) => {
  const updated = dataStore.markMailRead(String(req.params.id));
  if (!updated) {
    res.status(404).json({ error: 'Mail not found.' });
    return;
  }
  res.json({ mail: updated });
});

// ==========================================
// 6. Gallery & Analytics & Notifications & Settings
// ==========================================
app.get('/api/v1/gallery', (_req, res) => {
  res.json({ items: dataStore.getGallery() });
});

app.post('/api/v1/gallery', requireAuth, requirePermission('gallery:manage'), (req: AuthenticatedRequest, res) => {
  const { title, category, imageUrl, dimensions } = req.body ?? {};
  if (typeof title !== 'string' || title.trim().length < 2) {
    res.status(400).json({ error: 'Asset title must be at least 2 characters.' });
    return;
  }
  if (typeof imageUrl !== 'string' || !imageUrl.trim() || !isSafeAssetUrl(imageUrl.trim())) {
    res.status(400).json({ error: 'A valid image URL is required.' });
    return;
  }
  const allowedCategories = ['Editorial', 'Newsroom', 'Portraits', 'Events'];
  const finalCategory = allowedCategories.includes(category) ? category : 'Editorial';

  const created = dataStore.addGalleryItem({
    id: `gal_${crypto.randomUUID().slice(0, 8)}`,
    title: title.trim(),
    category: finalCategory,
    imageUrl: imageUrl.trim(),
    ownerId: req.auth!.sub,
    ownerName: req.auth!.name,
    dimensions: typeof dimensions === 'string' && dimensions.trim() ? dimensions.trim() : '1600 × 1200',
    createdAt: new Date().toISOString(),
  });

  emitNotification(
    'article',
    'Aset Media Ditambahkan',
    `${req.auth!.name} menambahkan foto "${created.title}" ke Galeri.`,
    req.auth!.name,
  );

  res.status(201).json({ item: created });
});

app.delete('/api/v1/gallery/:id', requireAuth, requirePermission('gallery:manage'), (req, res) => {
  const id = String(req.params.id);
  const deleted = dataStore.deleteGalleryItem(id);
  if (!deleted) {
    res.status(404).json({ error: 'Gallery item not found.' });
    return;
  }
  res.json({ deleted: true, id });
});

app.get('/api/v1/analytics', (_req, res) => {
  const cached = cacheService.get<ReturnType<typeof dataStore.getAnalyticsSummary>>('analytics', 'summary');
  if (cached) {
    res.setHeader('X-Cache-Status', 'HIT');
    res.setHeader('X-Cache-Epoch', String(cacheService.getEpoch()));
    res.json({ analytics: cached });
    return;
  }
  const analytics = dataStore.getAnalyticsSummary();
  cacheService.set('analytics', 'summary', analytics, 30_000);
  res.setHeader('X-Cache-Status', 'MISS');
  res.setHeader('X-Cache-Epoch', String(cacheService.getEpoch()));
  res.json({ analytics });
});

app.get('/api/v1/notifications', (_req, res) => {
  res.json({ notifications: dataStore.getNotifications() });
});

app.patch('/api/v1/notifications/:id/read', (req, res) => {
  const updated = dataStore.markNotificationRead(String(req.params.id));
  if (!updated) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  res.json({ notification: updated });
});

app.post('/api/v1/notifications/read-all', (_req, res) => {
  dataStore.markAllNotificationsRead();
  res.json({ notifications: dataStore.getNotifications() });
});

app.put('/api/v1/settings/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const { name, department, bio, avatarUrl, phone, address, nationalId } = req.body ?? {};
  if (typeof avatarUrl === 'string' && avatarUrl.trim() && !isSafeAssetUrl(avatarUrl.trim())) {
    res.status(400).json({ error: 'Invalid avatar URL.' });
    return;
  }
  const updated = dataStore.updateUser(req.auth!.sub, (prev) => ({
    ...prev,
    name: typeof name === 'string' && name.trim().length >= 2 ? name.trim() : prev.name,
    department: typeof department === 'string' ? department.trim() : prev.department,
    bio: typeof bio === 'string' ? bio.trim().slice(0, 500) : prev.bio,
    avatarUrl: typeof avatarUrl === 'string' ? avatarUrl.trim() : prev.avatarUrl,
    encryptedPhone: typeof phone === 'string' ? encryptSensitive(phone.trim()) : prev.encryptedPhone,
    encryptedAddress: typeof address === 'string' ? encryptSensitive(address.trim()) : prev.encryptedAddress,
    encryptedNationalId:
      typeof nationalId === 'string' ? encryptSensitive(nationalId.trim()) : prev.encryptedNationalId,
    updatedAt: new Date().toISOString(),
  }));

  if (!updated) {
    res.status(404).json({ error: 'User profile not found.' });
    return;
  }

  emitNotification(
    'security',
    'Pengaturan Profil Disimpan',
    `${updated.name} memperbarui data profil dan mengenkripsi ulang PII.`,
    updated.name,
  );

  res.json({
    user: dataStore.toPublicUserDto(updated),
    pii: dataStore.decryptUserPii(updated),
  });
});

app.put('/api/v1/settings/password', requireAuth, (req: AuthenticatedRequest, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  const user = dataStore.getUserById(req.auth!.sub);
  if (!user) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (user.passwordHash) {
    if (typeof currentPassword !== 'string' || !verifyPassword(currentPassword, user.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
  }
  const pwdCheck = validatePasswordStrength(newPassword);
  if (!pwdCheck.valid) {
    res.status(400).json({ error: pwdCheck.error });
    return;
  }

  dataStore.updateUser(user.id, (prev) => ({
    ...prev,
    passwordHash: hashPassword(newPassword),
    updatedAt: new Date().toISOString(),
  }));

  emitNotification(
    'security',
    'Kata Sandi Diperbarui',
    `${user.name} melakukan rotasi kata sandi dengan hash scrypt.`,
    user.name,
  );

  res.json({ updated: true });
});

// ==========================================
// 7. Header SEO / Tracking & AdSense / Display Ads Microservice
// ==========================================
app.get('/api/v1/site-settings/public', (_req, res) => {
  const cached = cacheService.get<{
    headerSettings: ReturnType<typeof dataStore.getHeaderSettings>;
    siteProfile: ReturnType<typeof dataStore.getSiteProfile>;
    adSlots: ReturnType<typeof dataStore.getAdSlots>;
  }>('site_config', 'public');
  if (cached) {
    res.setHeader('X-Cache-Status', 'HIT');
    res.setHeader('X-Cache-Epoch', String(cacheService.getEpoch()));
    res.json(cached);
    return;
  }
  const payload = {
    headerSettings: dataStore.getHeaderSettings(),
    siteProfile: dataStore.getSiteProfile(),
    adSlots: dataStore.getAdSlots(true),
  };
  cacheService.set('site_config', 'public', payload, 60_000);
  res.setHeader('X-Cache-Status', 'MISS');
  res.setHeader('X-Cache-Epoch', String(cacheService.getEpoch()));
  res.json(payload);
});

app.get('/api/v1/site-settings/general', (_req, res) => {
  res.json({ siteProfile: dataStore.getSiteProfile() });
});

app.put('/api/v1/site-settings/general', requireAuth, requirePermission('seo:manage'), (req: AuthenticatedRequest, res) => {
  const parsed = parseAndValidateSiteProfile((req.body ?? {}) as Record<string, unknown>, req.auth!.name);
  if (parsed.error || !parsed.value) {
    res.status(400).json({ error: parsed.error ?? 'Pengaturan identitas & menu tidak valid.' });
    return;
  }

  const saved = dataStore.saveSiteProfile(parsed.value);
  cacheService.invalidateBucket('site_config');
  broadcastWs('site:profile_updated', saved);
  emitNotification(
    'security',
    'Identitas, Menu & Kontak Diperbarui',
    `${req.auth!.name} memperbarui pengaturan media, menu header/laman, kontak, dan media sosial.`,
    req.auth!.name,
  );

  res.json({ siteProfile: saved });
});

app.get('/api/v1/site-settings/header', requireAuth, requirePermission('seo:manage'), (_req, res) => {
  res.json({ headerSettings: dataStore.getHeaderSettings() });
});

app.put('/api/v1/site-settings/header', requireAuth, requirePermission('seo:manage'), (req: AuthenticatedRequest, res) => {
  const parsed = parseAndValidateHeaderSettings(req.body ?? {}, req.auth!.name);
  if (parsed.error || !parsed.value) {
    res.status(400).json({ error: parsed.error ?? 'Invalid header configuration.' });
    return;
  }

  const saved = dataStore.saveHeaderSettings(parsed.value);
  cacheService.invalidateBucket('site_config');
  broadcastWs('site:header_updated', saved);
  emitNotification(
    'security',
    'Header SEO & Tracking Diperbarui',
    `${req.auth!.name} memperbarui koneksi GSC/GA/AdSense di <head> frontend.`,
    req.auth!.name,
  );

  res.json({ headerSettings: saved });
});

app.get('/api/v1/ads', (_req, res) => {
  res.json({ adSlots: dataStore.getAdSlots(false) });
});

app.post('/api/v1/ads', requireAuth, requirePermission('ads:manage'), (req: AuthenticatedRequest, res) => {
  const defaultClientId = dataStore.getHeaderSettings().adsenseClientId;
  const validated = validateAdSlotInput((req.body ?? {}) as Record<string, unknown>, defaultClientId);
  if (validated.error || !validated.data) {
    res.status(400).json({ error: validated.error ?? 'Invalid ad slot configuration.' });
    return;
  }

  const now = new Date().toISOString();
  const created = dataStore.addAdSlot({
    id: `ad_${crypto.randomUUID().slice(0, 8)}`,
    ...validated.data,
    createdAt: now,
    updatedAt: now,
  });

  cacheService.invalidateBucket('site_config');
  broadcastWs('ads:updated', { action: 'created', slot: created });
  emitNotification(
    'article',
    'Slot Iklan Baru Ditambahkan',
    `${req.auth!.name} menambahkan iklan "${created.name}" (${created.formatType === 'html_size' ? 'HTML AdSense' : 'Display Image'}).`,
    req.auth!.name,
  );

  res.status(201).json({ adSlot: created });
});

app.patch('/api/v1/ads/:id', requireAuth, requirePermission('ads:manage'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const existing = dataStore.getAdSlotById(id);
  if (!existing) {
    res.status(404).json({ error: 'Ad slot not found.' });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  // Fast active toggle without requiring full re-entry if only active is sent
  const keys = Object.keys(body);
  if (keys.length === 1 && typeof body.active === 'boolean') {
    const toggled = dataStore.updateAdSlot(id, (prev) => ({
      ...prev,
      active: Boolean(body.active),
      updatedAt: new Date().toISOString(),
    }));
    if (toggled) {
      cacheService.invalidateBucket('site_config');
      broadcastWs('ads:updated', { action: 'updated', slot: toggled });
    }
    res.json({ adSlot: toggled });
    return;
  }

  const mergedInput: Record<string, unknown> = {
    name: body.name ?? existing.name,
    formatType: body.formatType ?? existing.formatType,
    placement: body.placement ?? existing.placement,
    sizePreset: body.sizePreset ?? existing.sizePreset,
    width: body.width ?? existing.width,
    height: body.height ?? existing.height,
    active: body.active ?? existing.active,
    rawHtml: body.rawHtml ?? existing.sanitizedHtmlSnippet,
    adsenseClientId: body.adsenseClientId ?? existing.adsenseClientId,
    adsenseSlotId: body.adsenseSlotId ?? existing.adsenseSlotId,
    imageUrl: body.imageUrl ?? existing.imageUrl,
    targetUrl: body.targetUrl ?? existing.targetUrl,
    altText: body.altText ?? existing.altText,
    sponsorLabel: body.sponsorLabel ?? existing.sponsorLabel,
  };

  const defaultClientId = dataStore.getHeaderSettings().adsenseClientId;
  const validated = validateAdSlotInput(mergedInput, defaultClientId);
  if (validated.error || !validated.data) {
    res.status(400).json({ error: validated.error ?? 'Invalid ad slot payload.' });
    return;
  }

  const updated = dataStore.updateAdSlot(id, (prev) => ({
    ...prev,
    ...validated.data!,
    updatedAt: new Date().toISOString(),
  }));

  if (updated) {
    cacheService.invalidateBucket('site_config');
    broadcastWs('ads:updated', { action: 'updated', slot: updated });
    emitNotification(
      'article',
      'Slot Iklan Diperbarui',
      `${req.auth!.name} memperbarui slot iklan "${updated.name}".`,
      req.auth!.name,
    );
  }

  res.json({ adSlot: updated });
});

app.delete('/api/v1/ads/:id', requireAuth, requirePermission('ads:manage'), (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const existing = dataStore.getAdSlotById(id);
  if (!existing) {
    res.status(404).json({ error: 'Ad slot not found.' });
    return;
  }
  dataStore.deleteAdSlot(id);
  cacheService.invalidateBucket('site_config');
  broadcastWs('ads:updated', { action: 'deleted', id });
  emitNotification(
    'article',
    'Slot Iklan Dihapus',
    `${req.auth!.name} menghapus slot iklan "${existing.name}".`,
    req.auth!.name,
  );
  res.json({ deleted: true, id });
});

// ==========================================
// 8. System Cache Management (/api/v1/system/*)
// ==========================================
app.get('/api/v1/system/cache-stats', (_req, res) => {
  res.json(cacheService.getStats(UPLOADS_DIR));
});

app.post(
  '/api/v1/system/clear-cache',
  requireAuth,
  requirePermission('settings:manage'),
  (req: AuthenticatedRequest, res) => {
    const rawScopes = (req.body as { scopes?: unknown })?.scopes;
    const allowedScopes = new Set(['all', 'api_cache', 'sql_cache', 'browser_cache', 'storage_cache']);
    const scopes = Array.isArray(rawScopes)
      ? rawScopes.filter((s): s is string => typeof s === 'string' && allowedScopes.has(s))
      : ['all'];

    const result = cacheService.clearScopes(scopes.length > 0 ? scopes : ['all'], req.auth!.name);

    broadcastWs('system:cache_cleared', result);
    emitNotification(
      'security',
      'Cache Sistem Dibersihkan',
      `${req.auth!.name} membersihkan cache (${result.clearedEntries} entri server dihapus, epoch #${result.cacheEpoch}).`,
      req.auth!.name,
    );

    res.json(result);
  },
);

async function startServer() {
  const port = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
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

  server.listen(port, '0.0.0.0', () => {
    console.log(`Haze Editorial server listening on http://localhost:${port}`);
  });
}

startServer();
