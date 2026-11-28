import React, { useMemo, useState } from 'react';
import {
  EmailAuthProvider,
  linkWithCredential,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  updatePassword,
} from 'firebase/auth';
import { KeyRound, Mail, ShieldCheck } from 'lucide-react';
import { AuthGateCard } from '../components/AuthGateCard';
import { useAuth } from '../context/AuthContext';
import { validatePasswordStrength } from '../lib/clientCrypto';
import { auth } from '../lib/firebase';
import { pushNotificationToFirestore } from '../lib/firestoreStore';

export function PasswordSettingsPage() {
  const { firebaseUser, user, permissions } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const hasPasswordProvider = useMemo(
    () => Boolean(firebaseUser?.providerData.some((p) => p.providerId === 'password')),
    [firebaseUser],
  );

  if (!firebaseUser) {
    return (
      <div className="py-6">
        <AuthGateCard
          title="Keamanan & Kata Sandi Firebase"
          subtitle="Masuk dengan Firebase Auth untuk memperbarui kata sandi akun dan memeriksa klaim sesi aktif."
        />
      </div>
    );
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser || !firebaseUser.email) return;
    setError('');
    setNotice('');

    if (newPassword !== confirmPassword) {
      setError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    const strength = validatePasswordStrength(newPassword);
    if (!strength.ok) {
      setError(strength.reason ?? 'Kata sandi baru tidak memenuhi kriteria keamanan.');
      return;
    }

    setSaving(true);
    try {
      if (hasPasswordProvider) {
        const cred = EmailAuthProvider.credential(firebaseUser.email, currentPassword);
        await reauthenticateWithCredential(firebaseUser, cred);
        await updatePassword(firebaseUser, newPassword);
        setNotice('Kata sandi Firebase Auth berhasil diperbarui setelah re-autentikasi.');
      } else {
        const cred = EmailAuthProvider.credential(firebaseUser.email, newPassword);
        await linkWithCredential(firebaseUser, cred);
        setNotice('Kata sandi login email berhasil ditautkan ke akun Google Firebase Anda.');
      }

      await pushNotificationToFirestore({
        type: 'security',
        title: 'Kata Sandi Diperbarui',
        message: `Kata sandi akun ${firebaseUser.email} diperbarui melalui Firebase Auth.`,
      });

      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memperbarui kata sandi Firebase Auth.';
      if (msg.includes('wrong-password') || msg.includes('invalid-credential')) {
        setError('Kata sandi saat ini tidak cocok.');
      } else if (msg.includes('requires-recent-login')) {
        setError('Sesi terlalu lama. Silakan keluar lalu masuk kembali sebelum mengganti kata sandi.');
      } else {
        setError(msg);
      }
    } finally {
      setSaving(false);
    }
  }

  async function handleSendResetEmail() {
    if (!firebaseUser?.email) return;
    setError('');
    setNotice('');
    setSendingReset(true);
    try {
      await sendPasswordResetEmail(auth, firebaseUser.email);
      setNotice(`Tautan reset kata sandi telah dikirim ke ${firebaseUser.email}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim email reset kata sandi.');
    } finally {
      setSendingReset(false);
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
          Keamanan & Kata Sandi
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Kelola kata sandi melalui Firebase Authentication serta periksa status verifikasi dan izin RBAC Firestore.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="px-4 py-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={handleChangePassword}
          className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-emerald-600" />
            <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
              {hasPasswordProvider ? 'Ubah Kata Sandi Firebase' : 'Buat Kata Sandi Login Email'}
            </h2>
          </div>

          {!hasPasswordProvider && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Anda masuk via Google. Menambahkan kata sandi memungkinkan login via email di lain waktu.
            </p>
          )}

          {hasPasswordProvider && (
            <div>
              <label htmlFor="pw-curr" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Kata Sandi Saat Ini
              </label>
              <input
                id="pw-curr"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          )}

          <div>
            <label htmlFor="pw-new" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Kata Sandi Baru (min. 8 karakter, huruf besar/kecil & angka)
            </label>
            <input
              id="pw-new"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>

          <div>
            <label htmlFor="pw-conf" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Konfirmasi Kata Sandi Baru
            </label>
            <input
              id="pw-conf"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>

          <div className="space-y-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="w-full py-2.5 px-4 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
            >
              {saving ? 'Memperbarui...' : hasPasswordProvider ? 'Perbarui Kata Sandi' : 'Simpan Kata Sandi Email'}
            </button>

            <button
              type="button"
              disabled={sendingReset}
              onClick={() => void handleSendResetEmail()}
              className="w-full py-2 px-4 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
            >
              <Mail className="w-3.5 h-3.5" />
              <span>{sendingReset ? 'Mengirim Email...' : 'Kirim Email Reset Kata Sandi'}</span>
            </button>
          </div>
        </form>

        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <h2 className="text-base font-display font-semibold text-slate-900 dark:text-slate-100">
              Inspeksi Sesi Firebase Auth
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sesi diautentikasi langsung oleh Firebase Authentication dengan aturan akses Firestore per UID dan verifikasi email.
          </p>
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs font-mono space-y-1.5 overflow-x-auto">
            <div>uid: {firebaseUser.uid}</div>
            <div>email: {firebaseUser.email || '—'}</div>
            <div>emailVerified: {String(firebaseUser.emailVerified)}</div>
            <div>
              providers:{' '}
              {firebaseUser.providerData.map((p) => p.providerId).join(', ') || 'firebase'}
            </div>
            <div>roleId: {user?.roleId || 'contributor'}</div>
            <div className="pt-1 text-emerald-600 dark:text-emerald-400">
              permissions ({permissions.length}): {permissions.join(', ')}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
