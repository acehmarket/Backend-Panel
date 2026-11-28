import React, { useState } from 'react';
import { LogIn, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface AuthGateCardProps {
  title?: string;
  subtitle?: string;
  onSuccess?: () => void;
}

export function AuthGateCard({
  title = 'Autentikasi Firebase & Firestore',
  subtitle = 'Masuk dengan Google atau Email & Kata Sandi untuk membaca dan menyimpan data redaksi langsung ke Cloud Firestore.',
  onSuccess,
}: AuthGateCardProps) {
  const { login, register, signInWithGoogle, firebaseUser } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('Technology & Policy');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register({ name, email, password, department, phone });
        setNotice(
          'Akun dibuat di Firebase Auth! Silakan cek kotak masuk email Anda untuk tautan verifikasi sebelum menulis ke Firestore.',
        );
      }
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Autentikasi gagal.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleLogin() {
    setError('');
    setNotice('');
    setSubmitting(true);
    try {
      await signInWithGoogle();
      onSuccess?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk dengan Google.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 max-w-lg w-full mx-auto">
      <div className="flex items-start gap-3 mb-5">
        <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
        </div>
      </div>

      <button
        type="button"
        disabled={submitting}
        onClick={() => void handleGoogleLogin()}
        className="w-full py-2.5 px-4 mb-4 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors flex items-center justify-center gap-2.5"
      >
        <span className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] font-bold flex items-center justify-center">
          G
        </span>
        <span>Masuk dengan Google (Terverifikasi Otomatis)</span>
      </button>

      <div className="relative flex items-center justify-center my-4">
        <span className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
        <span className="px-3 text-[11px] font-medium text-slate-400 uppercase tracking-wider">
          atau gunakan email & kata sandi
        </span>
        <span className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
      </div>

      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/70 rounded-lg mb-4">
        <button
          type="button"
          onClick={() => {
            setMode('login');
            setError('');
          }}
          className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            mode === 'login'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          Masuk Email
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('register');
            setError('');
          }}
          className={`flex-1 py-1.5 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            mode === 'register'
              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
          }`}
        >
          Daftar Akun Baru
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 px-3.5 py-2.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {notice && (
        <div className="mb-4 px-3.5 py-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        {mode === 'register' && (
          <div>
            <label htmlFor="auth-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Nama Lengkap
            </label>
            <input
              id="auth-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Nadia Kusuma"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        )}

        <div>
          <label htmlFor="auth-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Email Redaksi
          </label>
          <input
            id="auth-email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="editor@haze.press"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div>
          <label htmlFor="auth-password" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Kata Sandi (min. 8 karakter, huruf besar/kecil & angka)
          </label>
          <input
            id="auth-password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Editorial#2026"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        {mode === 'register' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="auth-dept" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Desk / Divisi
              </label>
              <input
                id="auth-dept"
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
            <div>
              <label htmlFor="auth-reg-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Telepon (Terenkripsi AES-256)
              </label>
              <input
                id="auth-reg-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+62 812 ..."
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full py-2.5 px-4 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors flex items-center justify-center gap-2"
        >
          {mode === 'login' ? (
            <>
              <LogIn className="w-4 h-4" />
              <span>{submitting ? 'Memverifikasi...' : 'Masuk dengan Email'}</span>
            </>
          ) : (
            <>
              <UserPlus className="w-4 h-4" />
              <span>{submitting ? 'Mendaftarkan...' : 'Daftar Akun Firebase'}</span>
            </>
          )}
        </button>
      </form>

      <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
        <span className="text-xs text-slate-500 dark:text-slate-400">
          {firebaseUser ? `Sesi aktif: ${firebaseUser.email}` : 'Database utama: Cloud Firestore'}
        </span>
        <span className="text-[11px] font-mono text-emerald-600 dark:text-emerald-400">
          Firebase Auth
        </span>
      </div>
    </div>
  );
}
