import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import type { User as FirebaseUser } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';
import { validatePasswordStrength } from '../lib/clientCrypto';
import {
  ensureAuthenticatedUserInFirestore,
  fetchSitePublicConfigFromFirestore,
  isBootstrapAdminEmail,
  markNotificationReadInFirestore,
  seedInitialFirestoreIfEmpty,
  subscribeNotificationsFromFirestore,
} from '../lib/firestoreStore';
import { clearBrowserCaches, clearSystemCachesOnServer } from '../lib/cacheManager';
import type {
  AdSlotDto,
  CacheClearScope,
  ChatMessageDto,
  ClearCacheResultDto,
  NotificationDto,
  SiteHeaderSettingsDto,
  SiteProfileSettingsDto,
  UserDto,
} from '../types/editorial';

interface PendingProfileOverrides {
  name?: string;
  department?: string;
  phone?: string;
  nationalId?: string;
}

interface AuthContextValue {
  token: string | null;
  user: UserDto | null;
  firebaseUser: FirebaseUser | null;
  permissions: string[];
  adminClaimed: boolean;
  isLoadingStatus: boolean;
  wsConnected: boolean;
  notifications: NotificationDto[];
  unreadCount: number;
  liveChatMessages: ChatMessageDto[];
  articleRevision: number;
  headerSettings: SiteHeaderSettingsDto | null;
  siteProfile: SiteProfileSettingsDto | null;
  activeAdSlots: AdSlotDto[];
  siteConfigRevision: number;
  cacheEpoch: number;
  authModalOpen: boolean;
  setAuthModalOpen: (open: boolean) => void;
  hasPermission: (perm: string) => boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    name: string;
    email: string;
    password: string;
    department?: string;
    phone?: string;
    nationalId?: string;
  }) => Promise<void>;
  signInWithGoogle: () => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  reloadFirebaseAuthUser: () => Promise<void>;
  getAuthBearerToken: () => Promise<string | null>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshSiteConfig: () => Promise<void>;
  clearAllAppCache: (scopes?: CacheClearScope[]) => Promise<ClearCacheResultDto>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code: unknown }).code)
      : '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email atau kata sandi Firebase Auth tidak valid.';
    case 'auth/email-already-in-use':
      return 'Email tersebut sudah terdaftar. Silakan masuk menggunakan kata sandi Anda.';
    case 'auth/weak-password':
      return 'Kata sandi terlalu lemah. Gunakan minimal 8 karakter dengan kombinasi huruf besar, kecil, dan angka.';
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/operation-not-allowed':
      return 'Metode login Email/Password belum diaktifkan di Firebase Console (Authentication → Sign-in method). Anda dapat masuk dengan Google atau mengaktifkannya terlebih dahulu.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan masuk. Tunggu beberapa menit lalu coba lagi.';
    case 'auth/popup-closed-by-user':
      return 'Jendela masuk Google ditutup sebelum selesai.';
    default:
      return err instanceof Error ? err.message : 'Terjadi kesalahan autentikasi Firebase.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserDto | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [isLoadingStatus, setIsLoadingStatus] = useState<boolean>(true);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<NotificationDto[]>([]);
  const [liveChatMessages, setLiveChatMessages] = useState<ChatMessageDto[]>([]);
  const [articleRevision, setArticleRevision] = useState<number>(0);
  const [headerSettings, setHeaderSettings] = useState<SiteHeaderSettingsDto | null>(null);
  const [siteProfile, setSiteProfile] = useState<SiteProfileSettingsDto | null>(null);
  const [activeAdSlots, setActiveAdSlots] = useState<AdSlotDto[]>([]);
  const [siteConfigRevision, setSiteConfigRevision] = useState<number>(0);
  const [cacheEpoch, setCacheEpoch] = useState<number>(1);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<number | null>(null);
  const pendingOverridesRef = useRef<PendingProfileOverrides | null>(null);

  const refreshSiteConfig = useCallback(async () => {
    try {
      const publicRes = await fetchSitePublicConfigFromFirestore();
      setHeaderSettings(publicRes.headerSettings);
      setSiteProfile(publicRes.siteProfile);
      setActiveAdSlots(publicRes.adSlots);
      setSiteConfigRevision((r) => r + 1);
    } catch (err) {
      console.error('Failed to load site header/ads settings from Firestore:', err);
    }
  }, []);

  const syncSignedInUser = useCallback(
    async (fbUser: FirebaseUser | null) => {
      if (!fbUser) {
        setToken(null);
        setUser(null);
        setPermissions([]);
        setNotifications([]);
        return;
      }

      try {
        const idToken = await fbUser.getIdToken();
        setToken(idToken);
        const overrides = pendingOverridesRef.current ?? undefined;
        const { user: firestoreUser, permissions: rolePerms } =
          await ensureAuthenticatedUserInFirestore(fbUser, overrides);
        pendingOverridesRef.current = null;
        setUser(firestoreUser);
        setPermissions(rolePerms);

        if (fbUser.emailVerified && isBootstrapAdminEmail(fbUser.email)) {
          await seedInitialFirestoreIfEmpty(fbUser);
          await refreshSiteConfig();
        }
      } catch (err) {
        console.error('Failed to sync authenticated user with Firestore:', err);
      }
    },
    [refreshSiteConfig],
  );

  useEffect(() => {
    let active = true;
    let unsubNotifs: () => void = () => undefined;

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      if (!active) return;
      setFirebaseUser(fbUser);
      unsubNotifs();
      unsubNotifs = () => undefined;

      await syncSignedInUser(fbUser);
      if (!active) return;

      if (fbUser && fbUser.emailVerified) {
        unsubNotifs = subscribeNotificationsFromFirestore(fbUser, (items) => {
          if (active) setNotifications(items);
        });
      }
      setIsLoadingStatus(false);
    });

    void refreshSiteConfig();

    return () => {
      active = false;
      unsubNotifs();
      unsubAuth();
    };
  }, [refreshSiteConfig, syncSignedInUser]);

  useEffect(() => {
    let disposed = false;

    function connectWs() {
      if (disposed) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${protocol}//${window.location.host}/ws`);
      wsRef.current = socket;

      socket.onopen = () => {
        if (!disposed) setWsConnected(true);
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data)) as {
            event: string;
            payload: unknown;
          };
          if (data.event === 'chat:message') {
            const msg = data.payload as ChatMessageDto;
            setLiveChatMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              return [...prev, msg];
            });
          } else if (
            data.event === 'article:updated' ||
            data.event === 'category:updated' ||
            data.event === 'page:updated'
          ) {
            setArticleRevision((r) => r + 1);
          } else if (data.event === 'site:header_updated' || data.event === 'site:profile_updated' || data.event === 'ads:updated') {
            void refreshSiteConfig();
          } else if (data.event === 'system:cache_cleared') {
            const info = data.payload as Partial<ClearCacheResultDto> | undefined;
            void clearBrowserCaches(['all']);
            setCacheEpoch((prev) => info?.cacheEpoch ?? prev + 1);
            setArticleRevision((r) => r + 1);
            void refreshSiteConfig();
          }
        } catch (err) {
          console.error('WebSocket message parse error:', err);
        }
      };

      socket.onclose = () => {
        if (!disposed) {
          setWsConnected(false);
          reconnectTimerRef.current = window.setTimeout(connectWs, 4000);
        }
      };
    }

    connectWs();
    return () => {
      disposed = true;
      if (reconnectTimerRef.current !== null) {
        window.clearTimeout(reconnectTimerRef.current);
      }
      wsRef.current?.close();
    };
  }, [refreshSiteConfig]);

  const login = useCallback(async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setAuthModalOpen(false);
    } catch (err) {
      throw new Error(mapFirebaseAuthError(err));
    }
  }, []);

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      password: string;
      department?: string;
      phone?: string;
      nationalId?: string;
    }) => {
      const check = validatePasswordStrength(payload.password);
      if (!check.ok) {
        throw new Error(check.reason ?? 'Kata sandi tidak memenuhi standar keamanan.');
      }
      pendingOverridesRef.current = {
        name: payload.name.trim(),
        department: payload.department?.trim(),
        phone: payload.phone?.trim(),
        nationalId: payload.nationalId?.trim(),
      };
      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          payload.email.trim(),
          payload.password,
        );
        if (payload.name.trim()) {
          await updateProfile(cred.user, { displayName: payload.name.trim().slice(0, 100) });
        }
        await sendEmailVerification(cred.user).catch(() => undefined);
        await syncSignedInUser(cred.user);
        setAuthModalOpen(false);
      } catch (err) {
        pendingOverridesRef.current = null;
        throw new Error(mapFirebaseAuthError(err));
      }
    },
    [syncSignedInUser],
  );

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleAuthProvider);
      setAuthModalOpen(false);
    } catch (err) {
      throw new Error(mapFirebaseAuthError(err));
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) throw new Error('Tidak ada sesi pengguna aktif.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const reloadFirebaseAuthUser = useCallback(async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    const updatedUser = auth.currentUser;
    await updatedUser.getIdToken(true);
    setFirebaseUser({ ...updatedUser } as FirebaseUser);
    await syncSignedInUser(updatedUser);
  }, [syncSignedInUser]);

  const getAuthBearerToken = useCallback(async (): Promise<string | null> => {
    if (!auth.currentUser) return token;
    try {
      const fresh = await auth.currentUser.getIdToken();
      setToken(fresh);
      return fresh;
    } catch {
      return token;
    }
  }, [token]);

  const logout = useCallback(async () => {
    pendingOverridesRef.current = null;
    setToken(null);
    setUser(null);
    setPermissions([]);
    setNotifications([]);
    if (auth.currentUser) {
      await firebaseSignOut(auth);
    }
  }, []);

  const refreshUser = useCallback(async () => {
    if (!auth.currentUser) return;
    await syncSignedInUser(auth.currentUser);
  }, [syncSignedInUser]);

  const clearAllAppCache = useCallback(
    async (scopes: CacheClearScope[] = ['all']): Promise<ClearCacheResultDto> => {
      const browserScopes = scopes.filter(
        (s) => s === 'all' || s === 'browser_cache' || s === 'storage_cache',
      );
      if (browserScopes.length > 0) {
        await clearBrowserCaches(browserScopes);
      }

      const bearer = await getAuthBearerToken();
      let serverResult: ClearCacheResultDto = {
        clearedScopes: scopes,
        clearedEntries: 0,
        cacheEpoch: cacheEpoch + 1,
        clearedAt: new Date().toISOString(),
        clearedBy: user?.name || 'Browser Local',
      };

      const needsServerClear = scopes.some(
        (s) => s === 'all' || s === 'api_cache' || s === 'sql_cache',
      );
      if (needsServerClear && bearer) {
        serverResult = await clearSystemCachesOnServer(bearer, scopes);
      }

      setCacheEpoch(serverResult.cacheEpoch);
      setArticleRevision((r) => r + 1);
      await refreshSiteConfig();
      return serverResult;
    },
    [cacheEpoch, getAuthBearerToken, refreshSiteConfig, user?.name],
  );

  const markNotificationRead = useCallback(async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)));
    await markNotificationReadInFirestore(id).catch(() => undefined);
  }, []);

  const markAllNotificationsRead = useCallback(async () => {
    const unreadIds = notifications.filter((n) => !n.read).map((n) => n.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    await Promise.all(
      unreadIds.map((id) => markNotificationReadInFirestore(id).catch(() => undefined)),
    );
  }, [notifications]);

  const hasPermission = useCallback(
    (perm: string) => permissions.includes(perm),
    [permissions],
  );

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      token,
      user,
      firebaseUser,
      permissions,
      adminClaimed: true,
      isLoadingStatus,
      wsConnected,
      notifications,
      unreadCount,
      liveChatMessages,
      articleRevision,
      headerSettings,
      siteProfile,
      activeAdSlots,
      siteConfigRevision,
      cacheEpoch,
      authModalOpen,
      setAuthModalOpen,
      hasPermission,
      login,
      register,
      signInWithGoogle,
      resendVerificationEmail,
      reloadFirebaseAuthUser,
      getAuthBearerToken,
      logout,
      refreshUser,
      refreshSiteConfig,
      clearAllAppCache,
      markNotificationRead,
      markAllNotificationsRead,
    }),
    [
      token,
      user,
      firebaseUser,
      permissions,
      isLoadingStatus,
      wsConnected,
      notifications,
      unreadCount,
      liveChatMessages,
      articleRevision,
      headerSettings,
      siteProfile,
      activeAdSlots,
      siteConfigRevision,
      cacheEpoch,
      authModalOpen,
      hasPermission,
      login,
      register,
      signInWithGoogle,
      resendVerificationEmail,
      reloadFirebaseAuthUser,
      getAuthBearerToken,
      logout,
      refreshUser,
      refreshSiteConfig,
      clearAllAppCache,
      markNotificationRead,
      markAllNotificationsRead,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
