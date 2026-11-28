import React, { useEffect, useState } from 'react';
import { updateProfile } from 'firebase/auth';
import { Lock, Save } from 'lucide-react';
import { AuthGateCard } from '../components/AuthGateCard';
import { useAuth } from '../context/AuthContext';
import {
  fetchDecryptedPiiFromFirestore,
  pushNotificationToFirestore,
  updateOwnProfileInFirestore,
} from '../lib/firestoreStore';

export function ProfileSettingsPage() {
  const { user, firebaseUser, refreshUser } = useAuth();
  const [name, setName] = useState('');
  const [department, setDepartment] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [nationalId, setNationalId] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user || !firebaseUser) return;
    setName(user.name);
    setDepartment(user.department);
    setBio(user.bio);
    setAvatarUrl(user.avatarUrl);

    if (!firebaseUser.emailVerified) return;

    fetchDecryptedPiiFromFirestore(firebaseUser.uid)
      .then((pii) => {
        setPhone(pii.phone);
        setAddress(pii.address);
        setNationalId(pii.nationalId);
      })
      .catch(() => {
        // Leave editable fields blank if private doc does not exist yet
      });
  }, [user, firebaseUser]);

  if (!firebaseUser || !user) {
    return (
      <div className="py-6">
        <AuthGateCard
          title="Pengaturan Profil & Enkripsi PII"
          subtitle="Masuk dengan Firebase Auth untuk memperbarui profil dan data pribadi terenkripsi langsung di Cloud Firestore."
        />
      </div>
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser || !user) return;
    if (!firebaseUser.emailVerified) {
      setError('Verifikasi email Anda terlebih dahulu sebelum menulis perubahan ke Firestore.');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    try {
      await updateOwnProfileInFirestore(firebaseUser, user.roleId, {
        name,
        department,
        bio,
        avatarUrl,
        phone,
        address,
        nationalId,
      });

      if (name.trim() && name.trim() !== firebaseUser.displayName) {
        await updateProfile(firebaseUser, { displayName: name.trim().slice(0, 100) }).catch(
          () => undefined,
        );
      }

      await refreshUser();
      await pushNotificationToFirestore({
        type: 'security',
        title: 'Profil Firestore Diperbarui',
        message: `Data profil dan kolom PII terenkripsi untuk ${name.trim()} disimpan ke Cloud Firestore.`,
      });
      setNotice('Profil disimpan ke Cloud Firestore dengan seluruh kolom PII terenkripsi AES-256-GCM.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan profil ke Firestore.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
          Pengaturan Profil
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Perbarui identitas redaksi Anda di Cloud Firestore. Kolom sensitif dienkripsi di browser dengan AES-256-GCM sebelum disimpan.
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

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sp-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Nama Lengkap
            </label>
            <input
              id="sp-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
          <div>
            <label htmlFor="sp-dept" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Desk / Divisi
            </label>
            <input
              id="sp-dept"
              type="text"
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
        </div>

        <div>
          <label htmlFor="sp-avatar" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            URL Avatar Profil
          </label>
          <input
            id="sp-avatar"
            type="text"
            value={avatarUrl}
            onChange={(e) => setAvatarUrl(e.target.value)}
            placeholder="https://... atau /src/assets/images/..."
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>

        <div>
          <label htmlFor="sp-bio" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            Biografi Singkat
          </label>
          <textarea
            id="sp-bio"
            rows={3}
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
            <Lock className="w-3.5 h-3.5" />
            <span>Data Sensitif (AES-256-GCM Encrypted at Rest di Firestore)</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="sp-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Nomor Telepon
              </label>
              <input
                id="sp-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label htmlFor="sp-nid" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                ID Kartu Pers / NIK
              </label>
              <input
                id="sp-nid"
                type="text"
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          </div>
          <div>
            <label htmlFor="sp-addr" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Alamat Lengkap
            </label>
            <input
              id="sp-addr"
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{saving ? 'Menyimpan ke Firestore...' : 'Simpan Perubahan'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
