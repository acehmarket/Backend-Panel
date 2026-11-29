import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { auth, db } from './firebase';
import { handleFirestoreError, OperationType } from './firestoreError';
import {
  decryptPiiField,
  encryptPiiField,
  maskAddress,
  maskEmail,
  maskNationalId,
  maskPhone,
} from './clientCrypto';
import { normalizeTagInput, sanitizeClientHtml } from './sanitizeClientHtml';
import { apiRequest } from './apiClient';
import { DEFAULT_GUIDES } from './databaseCatalog';
import type {
  AdSlotDto,
  AnalyticsSummaryDto,
  ArticleDto,
  CategoryDto,
  ChatMessageDto,
  DecryptedPiiDto,
  GalleryItemDto,
  GuideDto,
  MailMessageDto,
  NotificationDto,
  RoleDto,
  SiteHeaderSettingsDto,
  SiteProfileSettingsDto,
  StaticPageDto,
  UserDto,
} from '../types/editorial';

export const BOOTSTRAP_ADMIN_EMAIL = 'acehmarket.kontak@gmail.com';

export const ALL_PERMISSIONS = [
  'users:read',
  'users:write',
  'users:delete',
  'users:decrypt_pii',
  'roles:read',
  'roles:manage',
  'articles:read',
  'articles:write',
  'articles:publish',
  'gallery:manage',
  'analytics:read',
  'chat:send',
  'mail:send',
  'settings:manage',
  'seo:manage',
  'ads:manage',
] as const;

export const DEFAULT_ROLE_IDS = [
  'super_admin',
  'managing_editor',
  'senior_journalist',
  'contributor',
  'subscriber',
] as const;

export const DEFAULT_ROLES: RoleDto[] = [
  {
    id: 'super_admin',
    name: 'Super Admin',
    description: 'Full platform governance, security rules alignment, and RBAC policy control.',
    permissions: [...ALL_PERMISSIONS],
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'managing_editor',
    name: 'Managing Editor',
    description: 'Approves editorial drafts, publishes stories, and manages newsroom contributors.',
    permissions: [
      'users:read',
      'users:write',
      'users:decrypt_pii',
      'roles:read',
      'articles:read',
      'articles:write',
      'articles:publish',
      'gallery:manage',
      'analytics:read',
      'chat:send',
      'mail:send',
      'settings:manage',
      'seo:manage',
      'ads:manage',
    ],
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'senior_journalist',
    name: 'Senior Journalist',
    description: 'Authors investigative pieces, uploads newsroom media, and collaborates in channels.',
    permissions: [
      'users:read',
      'articles:read',
      'articles:write',
      'articles:publish',
      'gallery:manage',
      'analytics:read',
      'chat:send',
      'mail:send',
      'settings:manage',
    ],
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'contributor',
    name: 'Contributor',
    description: 'Submits article drafts for editorial review and participates in desk chat.',
    permissions: ['articles:read', 'articles:write', 'chat:send', 'mail:send', 'settings:manage'],
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'subscriber',
    name: 'Subscriber',
    description: 'Authenticated reader profile with access to published stories and personal settings.',
    permissions: ['articles:read', 'settings:manage'],
    updatedAt: new Date().toISOString(),
  },
];

export const DEFAULT_HEADER_SETTINGS: SiteHeaderSettingsDto = {
  enabled: true,
  gscVerificationToken: '',
  gaMeasurementId: '',
  adsenseClientId: '',
  customMetaTags: [],
  updatedAt: new Date().toISOString(),
  updatedBy: 'System Default',
};

export const DEFAULT_SITE_PROFILE: SiteProfileSettingsDto = {
  branding: {
    mediaName: 'Haze Editorial',
    tagline: 'Jurnalisme Data, Kebijakan Publik & Teknologi Terpercaya',
    logoUrl: '/src/assets/images/gallery_newsroom_desk_1795834434436.jpg',
    iconUrl: '/src/assets/images/avatar_editor_chief_1795834434021.jpg',
  },
  headerMenu: [
    { id: 'hmenu_home', label: 'Beranda', url: '/', openInNewTab: false, active: true },
    { id: 'hmenu_breaking', label: 'Breaking News', url: '/rubrik/breaking-news', openInNewTab: false, active: true },
    { id: 'hmenu_tech', label: 'Technology', url: '/rubrik/technology', openInNewTab: false, active: true },
    { id: 'hmenu_investigative', label: 'Investigative', url: '/rubrik/investigative', openInNewTab: false, active: true },
    { id: 'hmenu_policy', label: 'Policy', url: '/rubrik/policy', openInNewTab: false, active: true },
  ],
  pageMenu: [
    { id: 'pmenu_about', label: 'Tentang Redaksi', url: '/halaman/tentang-redaksi', openInNewTab: false, active: true },
    { id: 'pmenu_guidelines', label: 'Pedoman Media Siber', url: '/halaman/pedoman-media-siber', openInNewTab: false, active: true },
    { id: 'pmenu_contact', label: 'Hubungi Redaksi', url: '/halaman/hubungi-kami', openInNewTab: false, active: true },
  ],
  contact: {
    address: 'Jl. Jend. Sudirman Kav. 45, Gedung Pers Lantai 6',
    city: 'Jakarta Selatan',
    postalCode: '12930',
    phone: '+62 21 5550 8820',
    whatsapp: '+62 811 9000 4421',
    email: 'kontak@haze.press',
    editorialEmail: 'redaksi@haze.press',
    workingHours: 'Senin - Jumat, 08:00 - 18:00 WIB',
  },
  socialMedia: [
    { id: 'soc_ig', platform: 'Instagram', handle: '@haze.editorial', url: 'https://instagram.com/haze.editorial', active: true },
    { id: 'soc_x', platform: 'X (Twitter)', handle: '@hazeeditorial', url: 'https://x.com/hazeeditorial', active: true },
    { id: 'soc_yt', platform: 'YouTube', handle: 'Haze Editorial TV', url: 'https://youtube.com/@hazeeditorial', active: true },
    { id: 'soc_li', platform: 'LinkedIn', handle: 'Haze Media Network', url: 'https://linkedin.com/company/haze-editorial', active: true },
  ],
  updatedAt: new Date().toISOString(),
  updatedBy: 'System Default',
};

function tsToIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

export function slugifyText(input: string, fallback = 'item'): string {
  const clean = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);
  return clean.length >= 3 ? clean : `${fallback}-${Date.now().toString(36).slice(-4)}`;
}

export function isBootstrapAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === BOOTSTRAP_ADMIN_EMAIL);
}

export async function isFirebaseAdminUser(fbUser: FirebaseUser | null): Promise<boolean> {
  if (!fbUser || !fbUser.emailVerified) return false;
  if (isBootstrapAdminEmail(fbUser.email)) return true;
  try {
    const snap = await getDoc(doc(db, 'admins', fbUser.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchRolesFromFirestore(): Promise<RoleDto[]> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) {
    return DEFAULT_ROLES;
  }
  try {
    if (isBootstrapAdminEmail(fbUser.email)) {
      const snap = await getDocs(collection(db, 'roles'));
      if (!snap.empty) {
        return snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            name: String(data.name ?? d.id),
            description: String(data.description ?? ''),
            permissions: Array.isArray(data.permissions) ? data.permissions.map(String) : [],
            updatedAt: tsToIso(data.updatedAt),
          };
        });
      }
    } else {
      const snaps = await Promise.all(
        DEFAULT_ROLE_IDS.map((id) => getDoc(doc(db, 'roles', id)).catch(() => null)),
      );
      const found = snaps
        .filter((s): s is NonNullable<typeof s> => Boolean(s && s.exists()))
        .map((s) => {
          const data = s.data()!;
          return {
            id: s.id,
            name: String(data.name ?? s.id),
            description: String(data.description ?? ''),
            permissions: Array.isArray(data.permissions) ? data.permissions.map(String) : [],
            updatedAt: tsToIso(data.updatedAt),
          };
        });
      if (found.length > 0) return found;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'roles', auth);
  }
  return DEFAULT_ROLES;
}

export async function saveRoleToFirestore(role: {
  id: string;
  name: string;
  description: string;
  permissions: string[];
}): Promise<RoleDto> {
  const roleId = slugifyText(role.id, 'role').replace(/-/g, '_').slice(0, 60);
  const path = `roles/${roleId}`;
  const cleanPerms = role.permissions.slice(0, 20);
  try {
    await setDoc(doc(db, 'roles', roleId), {
      name: role.name.trim().slice(0, 60),
      description: role.description.trim().slice(0, 300),
      permissions: cleanPerms,
      updatedAt: serverTimestamp(),
    });
    return {
      id: roleId,
      name: role.name.trim().slice(0, 60),
      description: role.description.trim().slice(0, 300),
      permissions: cleanPerms,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path, auth);
  }
}

export async function resolveRolePermissions(roleId: string): Promise<string[]> {
  try {
    const snap = await getDoc(doc(db, 'roles', roleId));
    if (snap.exists()) {
      const perms = snap.data().permissions;
      if (Array.isArray(perms)) return perms.map(String);
    }
  } catch {
    // Fallback to static role map if rules disallow read before verification
  }
  return DEFAULT_ROLES.find((r) => r.id === roleId)?.permissions ?? ['articles:read', 'settings:manage'];
}

export async function buildUserDtoFromFirestore(
  uid: string,
  publicData: Record<string, unknown>,
  privateData?: Record<string, unknown> | null,
  fallbackEmail = '',
): Promise<UserDto> {
  const roleId = String(publicData.roleId ?? 'contributor');
  const roleMeta = DEFAULT_ROLES.find((r) => r.id === roleId);

  let plainEmail = fallbackEmail;
  let plainPhone = '';
  let plainAddress = '';
  let plainNationalId = '';

  if (privateData) {
    try {
      if (typeof privateData.encryptedEmail === 'string') {
        plainEmail = await decryptPiiField(privateData.encryptedEmail, uid);
      }
      if (typeof privateData.encryptedPhone === 'string') {
        plainPhone = await decryptPiiField(privateData.encryptedPhone, uid);
      }
      if (typeof privateData.encryptedAddress === 'string') {
        plainAddress = await decryptPiiField(privateData.encryptedAddress, uid);
      }
      if (typeof privateData.encryptedNationalId === 'string') {
        plainNationalId = await decryptPiiField(privateData.encryptedNationalId, uid);
      }
    } catch {
      // Keep masked fallback if encrypted by another key
    }
  }

  return {
    id: uid,
    name: String(publicData.displayName ?? 'Editorial Member'),
    email: plainEmail || 'protected@haze.press',
    maskedEmail: maskEmail(plainEmail || 'protected@haze.press'),
    roleId,
    roleName: roleMeta?.name ?? roleId,
    department: String(publicData.department ?? 'Editorial Desk'),
    bio: String(publicData.bio ?? ''),
    avatarUrl: String(publicData.avatarUrl ?? ''),
    status: 'active',
    maskedPhone: maskPhone(plainPhone),
    maskedAddress: maskAddress(plainAddress),
    maskedNationalId: maskNationalId(plainNationalId),
    isEncryptedAtRest: Boolean(privateData),
    articlesCount: 0,
    lastActiveAt: tsToIso(publicData.updatedAt),
    createdAt: tsToIso(publicData.createdAt),
  };
}

export async function ensureAuthenticatedUserInFirestore(
  fbUser: FirebaseUser,
  overrides?: {
    name?: string;
    department?: string;
    phone?: string;
    nationalId?: string;
    address?: string;
  },
): Promise<{ user: UserDto; permissions: string[] }> {
  if (!fbUser.emailVerified) {
    const roleId = isBootstrapAdminEmail(fbUser.email) ? 'super_admin' : 'contributor';
    const permissions = await resolveRolePermissions(roleId);
    return {
      user: {
        id: fbUser.uid,
        name: overrides?.name?.trim() || fbUser.displayName || fbUser.email || 'Editorial User',
        email: fbUser.email || '',
        maskedEmail: maskEmail(fbUser.email || 'user@haze.press'),
        roleId,
        roleName: DEFAULT_ROLES.find((r) => r.id === roleId)?.name ?? roleId,
        department: overrides?.department || 'Editorial Desk',
        bio: '',
        avatarUrl: fbUser.photoURL || '',
        status: 'active',
        maskedPhone: maskPhone(overrides?.phone || ''),
        maskedAddress: maskAddress(overrides?.address || ''),
        maskedNationalId: maskNationalId(overrides?.nationalId || ''),
        isEncryptedAtRest: true,
        articlesCount: 0,
        lastActiveAt: new Date().toISOString(),
        createdAt: new Date().toISOString(),
      },
      permissions,
    };
  }

  const userPath = `users/${fbUser.uid}`;
  const privatePath = `users/${fbUser.uid}/private/pii`;
  const isBootAdmin = isBootstrapAdminEmail(fbUser.email);

  try {
    const userRef = doc(db, 'users', fbUser.uid);
    const privRef = doc(db, 'users', fbUser.uid, 'private', 'pii');
    const [userSnap, privSnap] = await Promise.all([getDoc(userRef), getDoc(privRef)]);

    let publicData: Record<string, unknown>;
    if (!userSnap.exists()) {
      const assignedRoleId = isBootAdmin ? 'super_admin' : 'contributor';
      const displayName = (overrides?.name?.trim() || fbUser.displayName || fbUser.email?.split('@')[0] || 'Jurnalis').slice(0, 100);
      await setDoc(userRef, {
        uid: fbUser.uid,
        displayName: displayName.length >= 2 ? displayName : `${displayName}_`,
        roleId: assignedRoleId,
        department: (overrides?.department || (isBootAdmin ? 'Editorial Governance' : 'Technology & Policy')).slice(0, 80),
        bio: isBootAdmin ? 'Administrator utama sistem redaksi Haze Editorial.' : '',
        avatarUrl: (fbUser.photoURL || '').slice(0, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (isBootAdmin) {
        await setDoc(doc(db, 'admins', fbUser.uid), {
          email: (fbUser.email || BOOTSTRAP_ADMIN_EMAIL).slice(0, 180),
          createdAt: serverTimestamp(),
        }).catch(() => undefined);
      }
      const createdSnap = await getDoc(userRef);
      publicData = createdSnap.data() ?? {
        uid: fbUser.uid,
        displayName,
        roleId: assignedRoleId,
        department: overrides?.department || 'Editorial Desk',
      };
    } else {
      publicData = userSnap.data();
    }

    let privateData: Record<string, unknown> | null = privSnap.exists() ? privSnap.data() : null;
    if (!privSnap.exists()) {
      const encryptedEmail = await encryptPiiField(fbUser.email || 'member@haze.press', fbUser.uid);
      const encryptedPhone = overrides?.phone ? await encryptPiiField(overrides.phone, fbUser.uid) : '';
      const encryptedAddress = overrides?.address ? await encryptPiiField(overrides.address, fbUser.uid) : '';
      const encryptedNationalId = overrides?.nationalId
        ? await encryptPiiField(overrides.nationalId, fbUser.uid)
        : '';

      await setDoc(privRef, {
        ownerId: fbUser.uid,
        encryptedEmail: encryptedEmail || (fbUser.email || 'member@haze.press'),
        ...(encryptedPhone ? { encryptedPhone } : {}),
        ...(encryptedAddress ? { encryptedAddress } : {}),
        ...(encryptedNationalId ? { encryptedNationalId } : {}),
        updatedAt: serverTimestamp(),
      });
      privateData = {
        ownerId: fbUser.uid,
        encryptedEmail,
        encryptedPhone,
        encryptedAddress,
        encryptedNationalId,
      };
    }

    const effectiveRoleId = isBootAdmin ? 'super_admin' : String(publicData.roleId ?? 'contributor');
    const permissions = await resolveRolePermissions(effectiveRoleId);
    const dto = await buildUserDtoFromFirestore(fbUser.uid, publicData, privateData, fbUser.email || '');
    return { user: { ...dto, roleId: effectiveRoleId }, permissions };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath, auth);
  }
}

export async function updateOwnProfileInFirestore(
  fbUser: FirebaseUser,
  currentRoleId: string,
  payload: {
    name: string;
    department: string;
    bio: string;
    avatarUrl: string;
    phone: string;
    address: string;
    nationalId: string;
  },
): Promise<UserDto> {
  const userPath = `users/${fbUser.uid}`;
  const privPath = `users/${fbUser.uid}/private/pii`;
  try {
    const userRef = doc(db, 'users', fbUser.uid);
    const cleanName = payload.name.trim().slice(0, 100);
    await updateDoc(userRef, {
      displayName: cleanName.length >= 2 ? cleanName : `${cleanName} User`,
      department: payload.department.trim().slice(0, 80),
      bio: payload.bio.trim().slice(0, 500),
      avatarUrl: payload.avatarUrl.trim().slice(0, 300),
      updatedAt: serverTimestamp(),
    });

    const encryptedEmail = await encryptPiiField(fbUser.email || 'member@haze.press', fbUser.uid);
    const encryptedPhone = payload.phone.trim() ? await encryptPiiField(payload.phone, fbUser.uid) : '';
    const encryptedAddress = payload.address.trim() ? await encryptPiiField(payload.address, fbUser.uid) : '';
    const encryptedNationalId = payload.nationalId.trim()
      ? await encryptPiiField(payload.nationalId, fbUser.uid)
      : '';

    const privRef = doc(db, 'users', fbUser.uid, 'private', 'pii');
    await setDoc(privRef, {
      ownerId: fbUser.uid,
      encryptedEmail,
      encryptedPhone,
      encryptedAddress,
      encryptedNationalId,
      updatedAt: serverTimestamp(),
    });

    const userSnap = await getDoc(userRef);
    const privSnap = await getDoc(privRef);
    return await buildUserDtoFromFirestore(
      fbUser.uid,
      userSnap.data() ?? { uid: fbUser.uid, displayName: cleanName, roleId: currentRoleId },
      privSnap.data() ?? null,
      fbUser.email || '',
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${userPath} / ${privPath}`, auth);
  }
}

export async function fetchDecryptedPiiFromFirestore(targetUid: string): Promise<DecryptedPiiDto> {
  const privPath = `users/${targetUid}/private/pii`;
  try {
    const snap = await getDoc(doc(db, 'users', targetUid, 'private', 'pii'));
    if (!snap.exists()) {
      return {
        id: targetUid,
        email: '',
        phone: '',
        address: '',
        nationalId: '',
        ciphertextSample: { phone: '', nationalId: '' },
      };
    }
    const data = snap.data();
    const rawEmail = typeof data.encryptedEmail === 'string' ? data.encryptedEmail : '';
    const rawPhone = typeof data.encryptedPhone === 'string' ? data.encryptedPhone : '';
    const rawAddress = typeof data.encryptedAddress === 'string' ? data.encryptedAddress : '';
    const rawNid = typeof data.encryptedNationalId === 'string' ? data.encryptedNationalId : '';

    return {
      id: targetUid,
      email: await decryptPiiField(rawEmail, targetUid).catch(() => rawEmail),
      phone: await decryptPiiField(rawPhone, targetUid).catch(() => ''),
      address: await decryptPiiField(rawAddress, targetUid).catch(() => ''),
      nationalId: await decryptPiiField(rawNid, targetUid).catch(() => ''),
      ciphertextSample: {
        phone: rawPhone ? `${rawPhone.slice(0, 34)}...` : '',
        nationalId: rawNid ? `${rawNid.slice(0, 34)}...` : '',
      },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, privPath, auth);
  }
}

export async function fetchUsersFromFirestore(): Promise<UserDto[]> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return [];
  const path = 'users';
  try {
    const q = isBootstrapAdminEmail(fbUser.email)
      ? collection(db, 'users')
      : query(collection(db, 'users'), where('uid', '==', fbUser.uid));
    const snap = await getDocs(q);
    const list = await Promise.all(
      snap.docs.map(async (d) => {
        const privSnap = await getDoc(doc(db, 'users', d.id, 'private', 'pii')).catch(() => null);
        return buildUserDtoFromFirestore(
          d.id,
          d.data(),
          privSnap && privSnap.exists() ? privSnap.data() : null,
          d.id === fbUser.uid ? fbUser.email || '' : '',
        );
      }),
    );
    return list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path, auth);
  }
}

export async function createTeamMemberInFirestore(input: {
  name: string;
  email: string;
  roleId: string;
  department: string;
  phone: string;
  address: string;
  nationalId: string;
}): Promise<UserDto> {
  const newUid = `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const userPath = `users/${newUid}`;
  try {
    await setDoc(doc(db, 'users', newUid), {
      uid: newUid,
      displayName: input.name.trim().slice(0, 100),
      roleId: input.roleId,
      department: input.department.trim().slice(0, 80),
      bio: '',
      avatarUrl: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const encryptedEmail = await encryptPiiField(input.email, newUid);
    const encryptedPhone = input.phone.trim() ? await encryptPiiField(input.phone, newUid) : '';
    const encryptedAddress = input.address.trim() ? await encryptPiiField(input.address, newUid) : '';
    const encryptedNationalId = input.nationalId.trim()
      ? await encryptPiiField(input.nationalId, newUid)
      : '';
    await setDoc(doc(db, 'users', newUid, 'private', 'pii'), {
      ownerId: newUid,
      encryptedEmail,
      ...(encryptedPhone ? { encryptedPhone } : {}),
      ...(encryptedAddress ? { encryptedAddress } : {}),
      ...(encryptedNationalId ? { encryptedNationalId } : {}),
      updatedAt: serverTimestamp(),
    });
    return await buildUserDtoFromFirestore(
      newUid,
      {
        uid: newUid,
        displayName: input.name.trim(),
        roleId: input.roleId,
        department: input.department.trim(),
        bio: '',
        avatarUrl: '',
      },
      {
        ownerId: newUid,
        encryptedEmail,
        encryptedPhone,
        encryptedAddress,
        encryptedNationalId,
      },
      input.email,
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, userPath, auth);
  }
}

export async function updateUserRoleInFirestore(targetUid: string, nextRoleId: string): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      roleId: nextRoleId,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path, auth);
  }
}

export async function deleteUserFromFirestore(targetUid: string): Promise<void> {
  const path = `users/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'users', targetUid, 'private', 'pii')).catch(() => undefined);
    await deleteDoc(doc(db, 'users', targetUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path, auth);
  }
}

// ==========================================
// CATEGORIES (RUBRICS)
// ==========================================

export async function fetchCategoriesFromFirestore(): Promise<CategoryDto[]> {
  const fbUser = auth.currentUser;
  const path = 'categories';
  try {
    const q = fbUser && isBootstrapAdminEmail(fbUser.email) && fbUser.emailVerified
      ? collection(db, 'categories')
      : query(collection(db, 'categories'), where('isActive', '==', true));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name ?? ''),
        slug: String(data.slug ?? d.id),
        description: String(data.description ?? ''),
        isActive: Boolean(data.isActive ?? true),
        createdAt: tsToIso(data.createdAt),
        updatedAt: tsToIso(data.updatedAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path, auth);
  }
}

export async function saveCategoryToFirestore(
  id: string | null,
  input: { name: string; slug: string; description: string; isActive?: boolean },
): Promise<CategoryDto> {
  const catId = id || `cat_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const cleanSlug = slugifyText(input.slug || input.name, 'rubrik').slice(0, 100);
  const cleanName = input.name.trim().slice(0, 80);
  const cleanDesc = input.description.trim().slice(0, 240);
  const path = `categories/${catId}`;

  try {
    if (id) {
      await updateDoc(doc(db, 'categories', catId), {
        name: cleanName,
        slug: cleanSlug,
        description: cleanDesc,
        isActive: input.isActive ?? true,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'categories', catId), {
        name: cleanName,
        slug: cleanSlug,
        description: cleanDesc,
        isActive: input.isActive ?? true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: catId,
      name: cleanName,
      slug: cleanSlug,
      description: cleanDesc,
      isActive: input.isActive ?? true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path, auth);
  }
}

export async function deleteCategoryFromFirestore(id: string): Promise<void> {
  const path = `categories/${id}`;
  try {
    await deleteDoc(doc(db, 'categories', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path, auth);
  }
}

// ==========================================
// ARTICLES (BLOGPOST / NEWS EDITOR)
// ==========================================

function mapArticleDoc(id: string, data: Record<string, unknown>): ArticleDto {
  const body = String(data.body ?? '');
  const words = body.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
  return {
    id,
    title: String(data.title ?? ''),
    slug: String(data.slug ?? id),
    category: String(data.category ?? 'General'),
    categorySlug: typeof data.categorySlug === 'string' ? data.categorySlug : slugifyText(String(data.category ?? 'general')),
    excerpt: String(data.excerpt ?? ''),
    body,
    coverImage: String(data.coverImage ?? ''),
    tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
    authorId: String(data.authorId ?? ''),
    authorName: String(data.authorName ?? 'Redaksi'),
    status: (data.status as ArticleDto['status']) ?? 'draft',
    views: typeof data.views === 'number' ? data.views : 0,
    readTimeMin: typeof data.readTimeMin === 'number' ? data.readTimeMin : Math.max(1, Math.ceil(words / 200)),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
    publishedAt: data.status === 'published' ? tsToIso(data.updatedAt) : null,
  };
}

export async function fetchArticlesFromFirestore(): Promise<ArticleDto[]> {
  const fbUser = auth.currentUser;
  const path = 'articles';
  try {
    if (fbUser && fbUser.emailVerified && isBootstrapAdminEmail(fbUser.email)) {
      const snap = await getDocs(collection(db, 'articles'));
      return snap.docs
        .map((d) => mapArticleDoc(d.id, d.data()))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }

    const publishedSnap = await getDocs(
      query(collection(db, 'articles'), where('status', '==', 'published')),
    );
    const byId = new Map<string, ArticleDto>();
    publishedSnap.docs.forEach((d) => byId.set(d.id, mapArticleDoc(d.id, d.data())));

    if (fbUser && fbUser.emailVerified) {
      const mineSnap = await getDocs(
        query(collection(db, 'articles'), where('authorId', '==', fbUser.uid)),
      );
      mineSnap.docs.forEach((d) => byId.set(d.id, mapArticleDoc(d.id, d.data())));
    }

    return Array.from(byId.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path, auth);
  }
}

export async function saveArticleToFirestore(
  editingId: string | null,
  input: {
    title: string;
    category: string;
    categorySlug?: string;
    excerpt: string;
    body: string;
    coverImage: string;
    tags: string[];
    status: ArticleDto['status'];
  },
): Promise<ArticleDto> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) {
    throw new Error('Autentikasi Firebase terverifikasi diperlukan untuk menyimpan artikel.');
  }
  const articleId = editingId || `art_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const path = `articles/${articleId}`;
  const cleanTitle = input.title.trim().slice(0, 200);
  const cleanSlug = slugifyText(cleanTitle, 'artikel').slice(0, 220);
  const cleanBody = sanitizeClientHtml(input.body).slice(0, 30000);
  if (cleanBody.length < 10) {
    throw new Error('Isi artikel minimal 10 karakter.');
  }
  const cleanTags = Array.from(
    new Set((input.tags ?? []).map((t) => normalizeTagInput(String(t))).filter(Boolean)),
  ).slice(0, 10);
  const words = cleanBody.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).filter(Boolean).length;
  const readTimeMin = Math.min(120, Math.max(1, Math.ceil(words / 200)));
  const cleanCat = input.category.trim().slice(0, 80) || 'Technology';
  const cleanCatSlug = slugifyText(input.categorySlug || cleanCat, 'rubrik').slice(0, 100);

  try {
    if (editingId) {
      await updateDoc(doc(db, 'articles', articleId), {
        title: cleanTitle,
        slug: cleanSlug,
        category: cleanCat,
        categorySlug: cleanCatSlug,
        excerpt: input.excerpt.trim().slice(0, 400),
        body: cleanBody,
        coverImage: input.coverImage.trim().slice(0, 300),
        tags: cleanTags,
        status: input.status,
        readTimeMin,
        updatedAt: serverTimestamp(),
      });
      const updated = await getDoc(doc(db, 'articles', articleId));
      return mapArticleDoc(articleId, updated.data() ?? {});
    }

    const authorName = (fbUser.displayName || fbUser.email?.split('@')[0] || 'Redaksi').slice(0, 100);
    await setDoc(doc(db, 'articles', articleId), {
      authorId: fbUser.uid,
      authorName: authorName.length >= 2 ? authorName : `${authorName} `,
      title: cleanTitle,
      slug: cleanSlug,
      category: cleanCat,
      categorySlug: cleanCatSlug,
      excerpt: input.excerpt.trim().slice(0, 400),
      body: cleanBody,
      coverImage: input.coverImage.trim().slice(0, 300),
      tags: cleanTags,
      status: input.status,
      views: 0,
      readTimeMin,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const created = await getDoc(doc(db, 'articles', articleId));
    return mapArticleDoc(articleId, created.data() ?? {});
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path, auth);
  }
}

export async function deleteArticleFromFirestore(id: string): Promise<void> {
  const path = `articles/${id}`;
  try {
    await deleteDoc(doc(db, 'articles', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path, auth);
  }
}

// ==========================================
// STATIC PAGES (PAGES CMS)
// ==========================================

function mapPageDoc(id: string, data: Record<string, unknown>): StaticPageDto {
  return {
    id,
    title: String(data.title ?? ''),
    slug: String(data.slug ?? id),
    metaDescription: String(data.metaDescription ?? ''),
    body: String(data.body ?? ''),
    template: (data.template as StaticPageDto['template']) ?? 'standard',
    showInMenu: Boolean(data.showInMenu ?? true),
    status: (data.status as StaticPageDto['status']) ?? 'draft',
    authorId: String(data.authorId ?? ''),
    authorName: String(data.authorName ?? 'Redaksi'),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
    publishedAt: data.status === 'published' ? tsToIso(data.updatedAt) : null,
  };
}

export async function fetchStaticPagesFromFirestore(): Promise<StaticPageDto[]> {
  const fbUser = auth.currentUser;
  const path = 'pages';
  try {
    if (fbUser && fbUser.emailVerified && isBootstrapAdminEmail(fbUser.email)) {
      const snap = await getDocs(collection(db, 'pages'));
      return snap.docs
        .map((d) => mapPageDoc(d.id, d.data()))
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }
    const pubSnap = await getDocs(query(collection(db, 'pages'), where('status', '==', 'published')));
    const byId = new Map<string, StaticPageDto>();
    pubSnap.docs.forEach((d) => byId.set(d.id, mapPageDoc(d.id, d.data())));
    if (fbUser && fbUser.emailVerified) {
      const mineSnap = await getDocs(query(collection(db, 'pages'), where('authorId', '==', fbUser.uid)));
      mineSnap.docs.forEach((d) => byId.set(d.id, mapPageDoc(d.id, d.data())));
    }
    return Array.from(byId.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path, auth);
  }
}

export async function saveStaticPageToFirestore(
  editingId: string | null,
  input: {
    title: string;
    slug: string;
    metaDescription: string;
    body: string;
    template: StaticPageDto['template'];
    showInMenu: boolean;
    status: StaticPageDto['status'];
  },
): Promise<StaticPageDto> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) {
    throw new Error('Autentikasi Firebase terverifikasi diperlukan untuk menyimpan halaman statis.');
  }
  const pageId = editingId || `page_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const path = `pages/${pageId}`;
  const cleanTitle = input.title.trim().slice(0, 160);
  const cleanSlug = slugifyText(input.slug || cleanTitle, 'laman').slice(0, 100);
  const cleanBody = sanitizeClientHtml(input.body).slice(0, 30000);
  if (cleanBody.length < 10) {
    throw new Error('Isi halaman statis minimal 10 karakter.');
  }

  try {
    if (editingId) {
      await updateDoc(doc(db, 'pages', pageId), {
        title: cleanTitle,
        slug: cleanSlug,
        metaDescription: input.metaDescription.trim().slice(0, 320),
        body: cleanBody,
        template: input.template,
        showInMenu: Boolean(input.showInMenu),
        status: input.status,
        updatedAt: serverTimestamp(),
      });
      const updated = await getDoc(doc(db, 'pages', pageId));
      return mapPageDoc(pageId, updated.data() ?? {});
    }

    const authorName = (fbUser.displayName || fbUser.email?.split('@')[0] || 'Redaksi').slice(0, 100);
    await setDoc(doc(db, 'pages', pageId), {
      authorId: fbUser.uid,
      authorName: authorName.length >= 2 ? authorName : `${authorName} `,
      title: cleanTitle,
      slug: cleanSlug,
      metaDescription: input.metaDescription.trim().slice(0, 320),
      body: cleanBody,
      template: input.template,
      showInMenu: Boolean(input.showInMenu),
      status: input.status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const created = await getDoc(doc(db, 'pages', pageId));
    return mapPageDoc(pageId, created.data() ?? {});
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path, auth);
  }
}

export async function deleteStaticPageFromFirestore(id: string): Promise<void> {
  const path = `pages/${id}`;
  try {
    await deleteDoc(doc(db, 'pages', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path, auth);
  }
}

// ==========================================
// GUIDES (LAMAN PANDUAN)
// ==========================================

function mapGuideDoc(id: string, data: Record<string, unknown>): GuideDto {
  const allowedCats: GuideDto['category'][] = ['editorial', 'database', 'security', 'seo_ads', 'api'];
  const rawCat = String(data.category ?? 'editorial') as GuideDto['category'];
  return {
    id,
    slug: String(data.slug ?? id),
    title: String(data.title ?? ''),
    category: allowedCats.includes(rawCat) ? rawCat : 'editorial',
    summary: String(data.summary ?? ''),
    body: String(data.body ?? ''),
    targetRole: String(data.targetRole ?? 'all'),
    sortOrder: typeof data.sortOrder === 'number' ? data.sortOrder : 99,
    isPublished: Boolean(data.isPublished ?? true),
    authorId: String(data.authorId ?? ''),
    authorName: String(data.authorName ?? 'Redaksi'),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export async function fetchGuidesFromFirestore(): Promise<GuideDto[]> {
  const fbUser = auth.currentUser;
  try {
    if (fbUser && fbUser.emailVerified && isBootstrapAdminEmail(fbUser.email)) {
      const snap = await getDocs(collection(db, 'guides'));
      if (!snap.empty) {
        return snap.docs
          .map((d) => mapGuideDoc(d.id, d.data()))
          .sort((a, b) => a.sortOrder - b.sortOrder);
      }
    } else {
      const pubSnap = await getDocs(query(collection(db, 'guides'), where('isPublished', '==', true)));
      const byId = new Map<string, GuideDto>();
      pubSnap.docs.forEach((d) => byId.set(d.id, mapGuideDoc(d.id, d.data())));
      if (fbUser && fbUser.emailVerified) {
        const mineSnap = await getDocs(
          query(collection(db, 'guides'), where('authorId', '==', fbUser.uid)),
        ).catch(() => null);
        mineSnap?.docs.forEach((d) => byId.set(d.id, mapGuideDoc(d.id, d.data())));
      }
      if (byId.size > 0) {
        return Array.from(byId.values()).sort((a, b) => a.sortOrder - b.sortOrder);
      }
    }
  } catch {
    // Fallback to backend guide store when remote Firestore /guides rules are not published yet
  }

  try {
    const res = await apiRequest<{ guides: GuideDto[] }>('/guides');
    if (Array.isArray(res.guides) && res.guides.length > 0) {
      return [...res.guides].sort((a, b) => a.sortOrder - b.sortOrder);
    }
  } catch {
    // Static catalog fallback
  }
  return DEFAULT_GUIDES;
}

export async function saveGuideToFirestore(
  editingId: string | null,
  input: {
    title: string;
    slug: string;
    category: GuideDto['category'];
    summary: string;
    body: string;
    targetRole: string;
    sortOrder: number;
    isPublished: boolean;
  },
): Promise<GuideDto> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) {
    throw new Error('Autentikasi Firebase terverifikasi diperlukan untuk menyimpan panduan.');
  }

  const guideId = editingId || `guide_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const cleanTitle = input.title.trim().slice(0, 160);
  const cleanSlug = slugifyText(input.slug || cleanTitle, 'panduan').slice(0, 120);
  const cleanBody = sanitizeClientHtml(input.body).slice(0, 30000);
  if (cleanBody.length < 10) {
    throw new Error('Isi panduan minimal 10 karakter.');
  }
  const cleanSummary = input.summary.trim().slice(0, 320);
  const cleanTargetRole = input.targetRole.trim().slice(0, 60) || 'all';
  const cleanSortOrder = Math.min(1000, Math.max(0, Math.round(Number(input.sortOrder) || 0)));

  try {
    if (editingId) {
      await updateDoc(doc(db, 'guides', guideId), {
        slug: cleanSlug,
        title: cleanTitle,
        category: input.category,
        summary: cleanSummary,
        body: cleanBody,
        targetRole: cleanTargetRole,
        sortOrder: cleanSortOrder,
        isPublished: Boolean(input.isPublished),
        updatedAt: serverTimestamp(),
      });
      const updated = await getDoc(doc(db, 'guides', guideId));
      return mapGuideDoc(guideId, updated.data() ?? {});
    }

    const authorName = (fbUser.displayName || fbUser.email?.split('@')[0] || 'Redaksi').slice(0, 100);
    await setDoc(doc(db, 'guides', guideId), {
      authorId: fbUser.uid,
      authorName: authorName.length >= 2 ? authorName : `${authorName} `,
      slug: cleanSlug,
      title: cleanTitle,
      category: input.category,
      summary: cleanSummary,
      body: cleanBody,
      targetRole: cleanTargetRole,
      sortOrder: cleanSortOrder,
      isPublished: Boolean(input.isPublished),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const created = await getDoc(doc(db, 'guides', guideId));
    return mapGuideDoc(guideId, created.data() ?? {});
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'permission-denied') {
      const token = await fbUser.getIdToken();
      const payload = {
        title: cleanTitle,
        slug: cleanSlug,
        category: input.category,
        summary: cleanSummary,
        body: cleanBody,
        targetRole: cleanTargetRole,
        sortOrder: cleanSortOrder,
        isPublished: Boolean(input.isPublished),
      };
      if (editingId) {
        const res = await apiRequest<{ guide: GuideDto }>(`/guides/${encodeURIComponent(editingId)}`, {
          method: 'PATCH',
          token,
          body: payload,
        });
        return res.guide;
      }
      const res = await apiRequest<{ guide: GuideDto }>('/guides', {
        method: 'POST',
        token,
        body: payload,
      });
      return res.guide;
    }
    handleFirestoreError(err, OperationType.WRITE, `guides/${guideId}`, auth);
  }
}

export async function deleteGuideFromFirestore(id: string): Promise<void> {
  const fbUser = auth.currentUser;
  const path = `guides/${id}`;
  try {
    await deleteDoc(doc(db, 'guides', id));
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (code === 'permission-denied' && fbUser) {
      const token = await fbUser.getIdToken();
      await apiRequest(`/guides/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        token,
      });
      return;
    }
    handleFirestoreError(err, OperationType.DELETE, path, auth);
  }
}

// ==========================================
// GALLERY ASSETS
// ==========================================

export async function fetchGalleryFromFirestore(): Promise<GalleryItemDto[]> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) {
    return [];
  }
  const path = 'gallery';
  try {
    const q = isBootstrapAdminEmail(fbUser.email)
      ? collection(db, 'gallery')
      : query(collection(db, 'gallery'), where('ownerId', '==', fbUser.uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title ?? ''),
        category: (data.category as GalleryItemDto['category']) ?? 'Editorial',
        imageUrl: String(data.imageUrl ?? ''),
        ownerId: String(data.ownerId ?? ''),
        ownerName: fbUser.displayName || 'Redaksi',
        dimensions: '1600 × 1200',
        createdAt: tsToIso(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path, auth);
  }
}

export async function addGalleryItemToFirestore(input: {
  title: string;
  category: GalleryItemDto['category'];
  imageUrl: string;
}): Promise<GalleryItemDto> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) {
    throw new Error('Autentikasi Firebase diperlukan untuk menambah aset galeri.');
  }
  const assetId = `gal_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const path = `gallery/${assetId}`;
  try {
    await setDoc(doc(db, 'gallery', assetId), {
      ownerId: fbUser.uid,
      title: input.title.trim().slice(0, 120),
      category: input.category,
      imageUrl: input.imageUrl.trim().slice(0, 300),
      createdAt: serverTimestamp(),
    });
    return {
      id: assetId,
      title: input.title.trim().slice(0, 120),
      category: input.category,
      imageUrl: input.imageUrl.trim().slice(0, 300),
      ownerId: fbUser.uid,
      ownerName: fbUser.displayName || fbUser.email || 'Redaksi',
      dimensions: '1600 × 1200',
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path, auth);
  }
}

export async function deleteGalleryItemFromFirestore(id: string): Promise<void> {
  const path = `gallery/${id}`;
  try {
    await deleteDoc(doc(db, 'gallery', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path, auth);
  }
}

// ==========================================
// SITE SETTINGS (HEADER SEO + GENERAL PROFILE) & ADS
// ==========================================

export async function fetchSitePublicConfigFromFirestore(): Promise<{
  headerSettings: SiteHeaderSettingsDto;
  siteProfile: SiteProfileSettingsDto;
  adSlots: AdSlotDto[];
}> {
  let headerSettings = DEFAULT_HEADER_SETTINGS;
  let siteProfile = DEFAULT_SITE_PROFILE;
  let adSlots: AdSlotDto[] = [];

  try {
    const headerSnap = await getDoc(doc(db, 'siteSettings', 'header_config')).catch(() => null);
    if (headerSnap && headerSnap.exists()) {
      const data = headerSnap.data();
      headerSettings = {
        enabled: Boolean(data.enabled),
        gscVerificationToken: String(data.gscVerificationToken ?? ''),
        gaMeasurementId: String(data.gaMeasurementId ?? ''),
        adsenseClientId: String(data.adsenseClientId ?? ''),
        customMetaTags: Array.isArray(data.customMetaTags) ? data.customMetaTags : [],
        updatedAt: tsToIso(data.updatedAt),
        updatedBy: String(data.updatedBy ?? 'Admin'),
      };
    }

    const profileSnap = await getDoc(doc(db, 'siteProfiles', 'default')).catch(() => null);
    if (profileSnap && profileSnap.exists()) {
      const data = profileSnap.data();
      siteProfile = {
        branding: (data.branding as SiteProfileSettingsDto['branding']) ?? DEFAULT_SITE_PROFILE.branding,
        headerMenu: Array.isArray(data.headerMenu) ? data.headerMenu : DEFAULT_SITE_PROFILE.headerMenu,
        pageMenu: Array.isArray(data.pageMenu) ? data.pageMenu : DEFAULT_SITE_PROFILE.pageMenu,
        contact: (data.contact as SiteProfileSettingsDto['contact']) ?? DEFAULT_SITE_PROFILE.contact,
        socialMedia: Array.isArray(data.socialMedia) ? data.socialMedia : DEFAULT_SITE_PROFILE.socialMedia,
        updatedAt: tsToIso(data.updatedAt),
        updatedBy: String(data.updatedBy ?? 'Admin'),
      };
    }

    const fbUser = auth.currentUser;
    const adsQuery = fbUser && fbUser.emailVerified && isBootstrapAdminEmail(fbUser.email)
      ? collection(db, 'adSlots')
      : query(collection(db, 'adSlots'), where('active', '==', true));
    const adsSnap = await getDocs(adsQuery).catch(() => null);
    if (adsSnap) {
      adSlots = adsSnap.docs.map((d) => mapAdSlotDoc(d.id, d.data()));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'siteProfiles/default', auth);
  }

  return { headerSettings, siteProfile, adSlots };
}

function mapAdSlotDoc(id: string, data: Record<string, unknown>): AdSlotDto {
  return {
    id,
    name: String(data.name ?? ''),
    formatType: (data.formatType as AdSlotDto['formatType']) ?? 'html_size',
    placement: (data.placement as AdSlotDto['placement']) ?? 'in_article',
    sizePreset: (data.sizePreset as AdSlotDto['sizePreset']) ?? '300x250',
    width: typeof data.width === 'number' ? data.width : 300,
    height: typeof data.height === 'number' ? data.height : 250,
    responsive: Boolean(data.responsive),
    active: Boolean(data.active),
    adsenseClientId: String(data.adsenseClientId ?? ''),
    adsenseSlotId: String(data.adsenseSlotId ?? ''),
    adsenseFormat: String(data.adsenseFormat ?? 'rectangle'),
    fullWidthResponsive: Boolean(data.fullWidthResponsive),
    sanitizedHtmlSnippet: String(data.sanitizedHtmlSnippet ?? ''),
    imageUrl: String(data.imageUrl ?? ''),
    targetUrl: String(data.targetUrl ?? ''),
    altText: String(data.altText ?? ''),
    sponsorLabel: String(data.sponsorLabel ?? 'Sponsored'),
    createdAt: tsToIso(data.createdAt),
    updatedAt: tsToIso(data.updatedAt),
  };
}

export async function fetchAllAdSlotsFromFirestore(): Promise<AdSlotDto[]> {
  const fbUser = auth.currentUser;
  const path = 'adSlots';
  try {
    const q = fbUser && fbUser.emailVerified && isBootstrapAdminEmail(fbUser.email)
      ? collection(db, 'adSlots')
      : query(collection(db, 'adSlots'), where('active', '==', true));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapAdSlotDoc(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path, auth);
  }
}

export async function saveAdSlotToFirestore(
  editingId: string | null,
  input: Omit<AdSlotDto, 'id' | 'createdAt' | 'updatedAt'>,
): Promise<AdSlotDto> {
  const slotId = editingId || `ad_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  const path = `adSlots/${slotId}`;
  const payload = {
    name: input.name.trim().slice(0, 80),
    formatType: input.formatType,
    placement: input.placement,
    sizePreset: input.sizePreset,
    width: Math.min(1200, Math.max(100, Math.round(input.width))),
    height: Math.min(900, Math.max(50, Math.round(input.height))),
    responsive: Boolean(input.responsive),
    active: Boolean(input.active),
    adsenseClientId: input.adsenseClientId.trim().slice(0, 32),
    adsenseSlotId: input.adsenseSlotId.trim().slice(0, 32),
    adsenseFormat: input.adsenseFormat.trim().slice(0, 20),
    fullWidthResponsive: Boolean(input.fullWidthResponsive),
    sanitizedHtmlSnippet: input.sanitizedHtmlSnippet.slice(0, 600),
    imageUrl: input.imageUrl.trim().slice(0, 300),
    targetUrl: input.targetUrl.trim().slice(0, 500),
    altText: input.altText.trim().slice(0, 140),
    sponsorLabel: input.sponsorLabel.trim().slice(0, 40),
    updatedAt: serverTimestamp(),
  };

  try {
    if (editingId) {
      await updateDoc(doc(db, 'adSlots', slotId), payload);
    } else {
      await setDoc(doc(db, 'adSlots', slotId), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    const snap = await getDoc(doc(db, 'adSlots', slotId));
    return mapAdSlotDoc(slotId, snap.data() ?? payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path, auth);
  }
}

export async function deleteAdSlotFromFirestore(id: string): Promise<void> {
  const path = `adSlots/${id}`;
  try {
    await deleteDoc(doc(db, 'adSlots', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path, auth);
  }
}

// ==========================================
// CHAT MESSAGES & MAIL MESSAGES & NOTIFICATIONS
// ==========================================

export function subscribeChatMessagesFromFirestore(
  onUpdate: (messages: ChatMessageDto[]) => void,
): () => void {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) {
    onUpdate([]);
    return () => undefined;
  }
  const q = query(
    collection(db, 'chatMessages'),
    where('channel', 'in', ['breaking-news', 'investigative', 'tech-desk', 'culture']),
  );
  return onSnapshot(
    q,
    (snap) => {
      const items: ChatMessageDto[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            channel: String(data.channel ?? 'breaking-news'),
            senderId: String(data.senderId ?? ''),
            senderName: String(data.senderName ?? 'Redaksi'),
            senderRole: String(data.senderRole ?? 'Reporter'),
            content: String(data.content ?? ''),
            createdAt: tsToIso(data.createdAt),
          };
        })
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      onUpdate(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, 'chatMessages', auth),
  );
}

export async function sendChatMessageToFirestore(input: {
  channel: string;
  content: string;
  senderName: string;
  senderRole: string;
}): Promise<ChatMessageDto> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) {
    throw new Error('Autentikasi Firebase terverifikasi diperlukan untuk mengirim pesan.');
  }
  const msgId = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `chatMessages/${msgId}`;
  try {
    await setDoc(doc(db, 'chatMessages', msgId), {
      channel: input.channel,
      senderId: fbUser.uid,
      senderName: input.senderName.trim().slice(0, 100) || 'Redaksi',
      senderRole: input.senderRole.trim().slice(0, 60) || 'Reporter',
      content: input.content.trim().slice(0, 1000),
      createdAt: serverTimestamp(),
    });
    return {
      id: msgId,
      channel: input.channel,
      senderId: fbUser.uid,
      senderName: input.senderName,
      senderRole: input.senderRole,
      content: input.content.trim(),
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path, auth);
  }
}

export async function fetchMailFromFirestore(): Promise<MailMessageDto[]> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return [];
  const path = 'mailMessages';
  try {
    const q = isBootstrapAdminEmail(fbUser.email)
      ? collection(db, 'mailMessages')
      : query(collection(db, 'mailMessages'), where('ownerId', '==', fbUser.uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          folder: (data.folder as MailMessageDto['folder']) ?? 'inbox',
          fromName: String(data.fromName ?? ''),
          fromEmail: String(data.fromEmail ?? ''),
          toEmail: String(data.toEmail ?? ''),
          subject: String(data.subject ?? ''),
          body: String(data.body ?? ''),
          unread: Boolean(data.unread),
          priority: (data.priority as MailMessageDto['priority']) ?? 'normal',
          createdAt: tsToIso(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path, auth);
  }
}

export async function sendMailToFirestore(input: {
  fromName: string;
  fromEmail: string;
  toEmail: string;
  subject: string;
  body: string;
  priority: 'normal' | 'urgent';
}): Promise<MailMessageDto> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) {
    throw new Error('Autentikasi Firebase terverifikasi diperlukan untuk mengirim surat.');
  }
  const mailId = `mail_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `mailMessages/${mailId}`;
  try {
    await setDoc(doc(db, 'mailMessages', mailId), {
      ownerId: fbUser.uid,
      folder: 'sent',
      fromName: input.fromName.trim().slice(0, 100),
      fromEmail: input.fromEmail.trim().slice(0, 180),
      toEmail: input.toEmail.trim().slice(0, 180),
      subject: input.subject.trim().slice(0, 200),
      body: input.body.trim().slice(0, 5000),
      unread: false,
      priority: input.priority,
      createdAt: serverTimestamp(),
    });
    return {
      id: mailId,
      folder: 'sent',
      fromName: input.fromName,
      fromEmail: input.fromEmail,
      toEmail: input.toEmail,
      subject: input.subject,
      body: input.body,
      unread: false,
      priority: input.priority,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path, auth);
  }
}

export async function markMailReadInFirestore(mailId: string): Promise<void> {
  const path = `mailMessages/${mailId}`;
  try {
    await updateDoc(doc(db, 'mailMessages', mailId), { unread: false });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path, auth);
  }
}

export function subscribeNotificationsFromFirestore(
  fbUser: FirebaseUser | null,
  onUpdate: (items: NotificationDto[]) => void,
): () => void {
  if (!fbUser || !fbUser.emailVerified) {
    onUpdate([]);
    return () => undefined;
  }
  const q = isBootstrapAdminEmail(fbUser.email)
    ? collection(db, 'notifications')
    : query(collection(db, 'notifications'), where('recipientId', '==', fbUser.uid));
  return onSnapshot(
    q,
    (snap) => {
      const list: NotificationDto[] = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            type: (data.type as NotificationDto['type']) ?? 'article',
            title: String(data.title ?? ''),
            message: String(data.message ?? ''),
            actorName: 'Firestore Realtime',
            read: Boolean(data.read),
            createdAt: tsToIso(data.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onUpdate(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'notifications', auth),
  );
}

export async function pushNotificationToFirestore(input: {
  type: NotificationDto['type'];
  title: string;
  message: string;
}): Promise<void> {
  const fbUser = auth.currentUser;
  if (!fbUser || !fbUser.emailVerified) return;
  const notifId = `not_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
  try {
    await setDoc(doc(db, 'notifications', notifId), {
      recipientId: fbUser.uid,
      type: input.type,
      title: input.title.trim().slice(0, 120),
      message: input.message.trim().slice(0, 300),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal notification write
  }
}

export async function markNotificationReadInFirestore(id: string): Promise<void> {
  const path = `notifications/${id}`;
  try {
    await updateDoc(doc(db, 'notifications', id), { read: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path, auth);
  }
}

export async function computeAnalyticsFromFirestore(): Promise<AnalyticsSummaryDto> {
  const [articles, categories, users] = await Promise.all([
    fetchArticlesFromFirestore().catch(() => []),
    fetchCategoriesFromFirestore().catch(() => []),
    fetchUsersFromFirestore().catch(() => []),
  ]);

  const totalArticles = articles.length;
  const publishedArticles = articles.filter((a) => a.status === 'published').length;
  const reviewArticles = articles.filter((a) => a.status === 'review').length;
  const draftArticles = articles.filter((a) => a.status === 'draft').length;
  const archivedArticles = articles.filter((a) => a.status === 'archived').length;
  const totalViews = articles.reduce((sum, a) => sum + (a.views || 0), 0);

  const catNames = Array.from(
    new Set([...categories.map((c) => c.name), ...articles.map((a) => a.category)]),
  );
  const categoryBreakdown = catNames.map((cat) => {
    const items = articles.filter((a) => a.category === cat);
    return {
      category: cat,
      count: items.length,
      views: items.reduce((s, a) => s + (a.views || 0), 0),
    };
  });

  return {
    totalReaders: 48250 + totalViews,
    monthlyTargetPercent: Math.min(100, Math.max(15, publishedArticles * 20)),
    totalArticles,
    publishedArticles,
    reviewArticles,
    draftArticles,
    archivedArticles,
    totalUsers: users.length || 1,
    activeUsers: users.length || 1,
    encryptedFieldsCount: (users.length || 1) * 4,
    weeklyTraffic: [
      { day: 'Mon', views: 5200, published: 4 },
      { day: 'Tue', views: 7400, published: 6 },
      { day: 'Wed', views: 6800, published: 5 },
      { day: 'Thu', views: 9200, published: 8 },
      { day: 'Fri', views: 8700, published: 7 },
      { day: 'Sat', views: 4900, published: 3 },
      { day: 'Sun', views: 6100, published: 5 },
    ],
    readerGrowth: [
      { month: 'Jan', readers: 24500 },
      { month: 'Mar', readers: 29800 },
      { month: 'May', readers: 34200 },
      { month: 'Jul', readers: 39600 },
      { month: 'Sep', readers: 44100 },
      { month: 'Nov', readers: 48250 + Math.floor(totalViews / 100) },
    ],
    funnel: [
      { stage: 'Visitors', count: 10000, pct: 100 },
      { stage: 'Article Readers', count: 6420, pct: 64 },
      { stage: 'Registered Members', count: 1840, pct: 18 },
      { stage: 'Active Subscribers', count: 892, pct: 9 },
    ],
    categoryBreakdown,
    topArticles: [...articles]
      .sort((a, b) => (b.views || 0) - (a.views || 0))
      .slice(0, 5)
      .map((a, idx) => ({
        rank: idx + 1,
        id: a.id,
        title: a.title,
        category: a.category,
        authorName: a.authorName,
        views: a.views || 0,
        status: a.status,
      })),
  };
}

// ==========================================
// IDEMPOTENT INITIAL FIRESTORE SEED (ADMIN ONLY)
// ==========================================

export async function seedInitialFirestoreIfEmpty(fbUser: FirebaseUser): Promise<void> {
  if (!fbUser.emailVerified || !isBootstrapAdminEmail(fbUser.email)) return;

  try {
    const profileSnap = await getDoc(doc(db, 'siteProfiles', 'default'));
    if (!profileSnap.exists()) {
      await setDoc(doc(db, 'siteProfiles', 'default'), {
        branding: DEFAULT_SITE_PROFILE.branding,
        headerMenu: DEFAULT_SITE_PROFILE.headerMenu,
        pageMenu: DEFAULT_SITE_PROFILE.pageMenu,
        contact: DEFAULT_SITE_PROFILE.contact,
        socialMedia: DEFAULT_SITE_PROFILE.socialMedia,
        updatedBy: fbUser.displayName || 'Super Admin',
        updatedAt: serverTimestamp(),
      });
    }

    const headerSnap = await getDoc(doc(db, 'siteSettings', 'header_config'));
    if (!headerSnap.exists()) {
      await setDoc(doc(db, 'siteSettings', 'header_config'), {
        enabled: true,
        gscVerificationToken: '',
        gaMeasurementId: '',
        adsenseClientId: '',
        customMetaTags: [],
        updatedBy: fbUser.displayName || 'Super Admin',
        updatedAt: serverTimestamp(),
      });
    }

    const rolesSnap = await getDocs(collection(db, 'roles'));
    if (rolesSnap.empty) {
      await Promise.all(
        DEFAULT_ROLES.map((r) =>
          setDoc(doc(db, 'roles', r.id), {
            name: r.name,
            description: r.description,
            permissions: r.permissions.slice(0, 20),
            updatedAt: serverTimestamp(),
          }),
        ),
      );
    }

    const catsSnap = await getDocs(collection(db, 'categories'));
    if (catsSnap.empty) {
      const seedCats = [
        { id: 'cat_breaking', name: 'Breaking News', slug: 'breaking-news', description: 'Laporan cepat peristiwa terkini.' },
        { id: 'cat_tech', name: 'Technology', slug: 'technology', description: 'Infrastruktur digital, AI, dan keamanan siber.' },
        { id: 'cat_investigative', name: 'Investigative', slug: 'investigative', description: 'Jurnalisme data mendalam dan transparansi publik.' },
        { id: 'cat_policy', name: 'Policy', slug: 'policy', description: 'Analisis regulasi media dan tata kelola digital.' },
      ];
      await Promise.all(
        seedCats.map((c) =>
          setDoc(doc(db, 'categories', c.id), {
            name: c.name,
            slug: c.slug,
            description: c.description,
            isActive: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }),
        ),
      );
    }

    const pagesSnap = await getDocs(collection(db, 'pages'));
    if (pagesSnap.empty) {
      await setDoc(doc(db, 'pages', 'page_about'), {
        authorId: fbUser.uid,
        authorName: fbUser.displayName || 'Redaksi Haze',
        title: 'Tentang Redaksi Haze Editorial',
        slug: 'tentang-redaksi',
        metaDescription: 'Profil ruang redaksi, standar verifikasi berita, dan keamanan data.',
        body: '<h2>Tentang Kami</h2><p>Haze Editorial adalah platform pemberitaan independen dengan database Firestore real-time dan perlindungan PII terenkripsi.</p>',
        template: 'editorial_info',
        showInMenu: true,
        status: 'published',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'pages', 'page_guide_editorial'), {
        authorId: fbUser.uid,
        authorName: fbUser.displayName || 'Redaksi Haze',
        title: 'Panduan Redaksi & Tata Kelola Sistem',
        slug: 'panduan-redaksi',
        metaDescription: 'Dokumentasi ringkas penggunaan CMS, keamanan RBAC, serta skema database Haze Editorial.',
        body: '<h2>Pusat Panduan Haze Editorial</h2><p>Buka menu <strong>Developer → Panduan &amp; SQL</strong> di panel admin untuk membaca panduan lengkap, menjelajahi struktur field database, dan menyalin skrip <code>seed.sql</code>.</p>',
        template: 'editorial_info',
        showInMenu: true,
        status: 'published',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    try {
      const guidesSnap = await getDocs(collection(db, 'guides'));
      if (guidesSnap.empty) {
        await Promise.all(
          DEFAULT_GUIDES.map((g) =>
            setDoc(doc(db, 'guides', g.id), {
              authorId: fbUser.uid,
              authorName: g.authorName || fbUser.displayName || 'Redaksi Haze',
              slug: g.slug,
              title: g.title,
              category: g.category,
              summary: g.summary,
              body: g.body,
              targetRole: g.targetRole,
              sortOrder: g.sortOrder,
              isPublished: g.isPublished,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            }),
          ),
        );
      }
    } catch {
      // Non-fatal if /guides rules are not deployed in Firebase Console yet
    }

    const articlesSnap = await getDocs(collection(db, 'articles'));
    if (articlesSnap.empty) {
      await setDoc(doc(db, 'articles', 'art_101'), {
        authorId: fbUser.uid,
        authorName: fbUser.displayName || 'Redaksi Haze',
        title: 'Arsitektur Cloud Editorial Berbasis Firestore Real-Time',
        slug: 'arsitektur-cloud-editorial-berbasis-firestore',
        category: 'Technology',
        categorySlug: 'technology',
        excerpt: 'Sinkronisasi langsung seluruh naskah, profil redaksi, dan konfigurasi portal ke Cloud Firestore.',
        body: '<p>Seluruh artikel, rubrik, laman statis, dan pengaturan situs kini tersimpan dan dibaca langsung dari <strong>Cloud Firestore</strong> dengan aturan keamanan tervalidasi.</p>',
        coverImage: '/src/assets/images/gallery_newsroom_desk_1795834434436.jpg',
        tags: ['firestore', 'arsitektur', 'keamanan-data'],
        status: 'published',
        views: 12450,
        readTimeMin: 4,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const gallerySnap = await getDocs(collection(db, 'gallery'));
    if (gallerySnap.empty) {
      await setDoc(doc(db, 'gallery', 'gal_1'), {
        ownerId: fbUser.uid,
        title: 'Morning Newsroom Briefing Desk',
        category: 'Newsroom',
        imageUrl: '/src/assets/images/gallery_newsroom_desk_1795834434436.jpg',
        createdAt: serverTimestamp(),
      });
    }

    const adsSnap = await getDocs(collection(db, 'adSlots'));
    if (adsSnap.empty) {
      await setDoc(doc(db, 'adSlots', 'ad_slot_sidebar_300x250'), {
        name: 'Sidebar Newsroom Summit 300x250',
        formatType: 'manual_image',
        placement: 'sidebar_rect',
        sizePreset: '300x250',
        width: 300,
        height: 250,
        responsive: false,
        active: true,
        adsenseClientId: '',
        adsenseSlotId: '',
        adsenseFormat: 'display',
        fullWidthResponsive: false,
        sanitizedHtmlSnippet: '',
        imageUrl: '/src/assets/images/gallery_press_summit_1795834434700.jpg',
        targetUrl: 'https://haze.press/events/journalism-summit',
        altText: 'Global Journalism & Trust Summit 2026',
        sponsorLabel: 'Editorial Partner',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Seed failure is non-fatal
  }
}
