import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, Lock, Plus, Search, Trash2, UserCheck, X } from 'lucide-react';
import { AuthGateCard } from '../components/AuthGateCard';
import { useAuth } from '../context/AuthContext';
import {
  createTeamMemberInFirestore,
  deleteUserFromFirestore,
  fetchDecryptedPiiFromFirestore,
  fetchRolesFromFirestore,
  fetchUsersFromFirestore,
  pushNotificationToFirestore,
  updateUserRoleInFirestore,
} from '../lib/firestoreStore';
import type { DecryptedPiiDto, RoleDto, UserDto } from '../types/editorial';

export function UsersPage() {
  const { firebaseUser, user: currentUser, hasPermission } = useAuth();
  const [users, setUsers] = useState<UserDto[]>([]);
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [decryptedMap, setDecryptedMap] = useState<Record<string, DecryptedPiiDto>>({});

  // Create User Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formRoleId, setFormRoleId] = useState('contributor');
  const [formDept, setFormDept] = useState('National Desk');
  const [formPhone, setFormPhone] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formNationalId, setFormNationalId] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!firebaseUser) return;
    setLoading(true);
    setError('');
    try {
      const [usersList, rolesList] = await Promise.all([
        fetchUsersFromFirestore(),
        fetchRolesFromFirestore(),
      ]);
      setUsers(usersList);
      setRoles(rolesList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data pengguna dari Firestore.');
    } finally {
      setLoading(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const matchesRole = roleFilter === 'all' || u.roleId === roleFilter;
      const matchesSearch =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q);
      return matchesRole && matchesSearch;
    });
  }, [users, search, roleFilter]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser) return;
    setSaving(true);
    setError('');
    try {
      const created = await createTeamMemberInFirestore({
        name: formName,
        email: formEmail,
        roleId: formRoleId,
        department: formDept,
        phone: formPhone,
        address: formAddress,
        nationalId: formNationalId,
      });
      setUsers((prev) => [created, ...prev]);
      await pushNotificationToFirestore({
        type: 'user',
        title: 'Anggota Tim Ditambahkan',
        message: `${created.name} ditambahkan ke direktori Cloud Firestore dengan enkripsi PII.`,
      });
      setCreateOpen(false);
      setFormName('');
      setFormEmail('');
      setFormPhone('');
      setFormAddress('');
      setFormNationalId('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat anggota redaksi di Firestore.');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleDecrypt(targetId: string) {
    if (!firebaseUser) return;
    if (decryptedMap[targetId]) {
      setDecryptedMap((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      return;
    }
    try {
      const pii = await fetchDecryptedPiiFromFirestore(targetId);
      setDecryptedMap((prev) => ({ ...prev, [targetId]: pii }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Dekripsi PII gagal.');
    }
  }

  async function handleRoleChange(targetId: string, nextRoleId: string) {
    if (!firebaseUser) return;
    try {
      await updateUserRoleInFirestore(targetId, nextRoleId);
      const roleName = roles.find((r) => r.id === nextRoleId)?.name ?? nextRoleId;
      setUsers((prev) =>
        prev.map((u) => (u.id === targetId ? { ...u, roleId: nextRoleId, roleName } : u)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui peran di Firestore.');
    }
  }

  async function handleDeleteUser(targetId: string) {
    if (!firebaseUser) return;
    try {
      await deleteUserFromFirestore(targetId);
      setUsers((prev) => prev.filter((u) => u.id !== targetId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus pengguna dari Firestore.');
    }
  }

  if (!firebaseUser) {
    return (
      <div className="py-6">
        <AuthGateCard
          title="Manajemen Pengguna & Dekripsi PII"
          subtitle="Masuk dengan Firebase Auth untuk membaca direktori redaksi dan mendekripsi data sensitif AES-256-GCM dari Firestore."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
            Manajemen Pengguna
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Kelola tim redaksi, peran RBAC, dan data sensitif terenkripsi AES-256-GCM di Cloud Firestore.
          </p>
        </div>
        {hasPermission('users:write') && (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Pengguna</span>
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      {/* Search & Role Filter */}
      <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, email, atau desk..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="role-filter" className="text-xs font-medium text-slate-500">
            Filter Peran:
          </label>
          <select
            id="role-filter"
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          >
            <option value="all">Semua Peran</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3.5 px-4">Pengguna</th>
                <th className="py-3.5 px-4">Peran & Desk</th>
                <th className="py-3.5 px-4">PII Terenkripsi (AES-256-GCM)</th>
                <th className="py-3.5 px-4 text-right">Artikel</th>
                <th className="py-3.5 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Memuat data pengguna dari Firestore...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Tidak ada pengguna yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const revealed = decryptedMap[u.id];
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <span className="w-8 h-8 rounded-full bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center justify-center shrink-0">
                            {u.name.slice(0, 2).toUpperCase()}
                          </span>
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {u.name}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {revealed ? revealed.email : u.maskedEmail} · {u.status}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4">
                        {hasPermission('users:write') ? (
                          <select
                            aria-label={`Change role for ${u.name}`}
                            value={u.roleId}
                            onChange={(e) => void handleRoleChange(u.id, e.target.value)}
                            className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                          >
                            {roles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                            {u.roleName}
                          </span>
                        )}
                        <p className="text-xs text-slate-400 mt-1">{u.department}</p>
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="text-xs space-y-0.5 font-mono">
                          <p className="text-slate-700 dark:text-slate-300">
                            Tel: {revealed ? revealed.phone || '—' : u.maskedPhone}
                          </p>
                          <p className="text-slate-500 dark:text-slate-400">
                            ID: {revealed ? revealed.nationalId || '—' : u.maskedNationalId}
                          </p>
                          {revealed && (
                            <p className="text-emerald-600 dark:text-emerald-400">
                              Alamat: {revealed.address || '—'}
                            </p>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {u.articlesCount}
                      </td>

                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {(hasPermission('users:decrypt_pii') || u.id === currentUser?.id) && (
                            <button
                              type="button"
                              onClick={() => void handleToggleDecrypt(u.id)}
                              aria-label={
                                revealed
                                  ? `Hide decrypted PII for ${u.name}`
                                  : `Decrypt PII for ${u.name}`
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                            >
                              {revealed ? (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  <span>Tutup PII</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Dekripsi PII</span>
                                </>
                              )}
                            </button>
                          )}
                          {hasPermission('users:delete') && u.id !== currentUser?.id && (
                            <button
                              type="button"
                              onClick={() => void handleDeleteUser(u.id)}
                              aria-label={`Delete ${u.name}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create User Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-emerald-600" />
                <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100">
                  Tambah Anggota Redaksi
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="u-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Nama Lengkap
                  </label>
                  <input
                    id="u-name"
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="Bima Mahendra"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="u-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Email
                  </label>
                  <input
                    id="u-email"
                    type="email"
                    required
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="bima@haze.press"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="u-role" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Peran RBAC
                  </label>
                  <select
                    id="u-role"
                    value={formRoleId}
                    onChange={(e) => setFormRoleId(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="u-dept" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Desk / Divisi
                  </label>
                  <input
                    id="u-dept"
                    type="text"
                    value={formDept}
                    onChange={(e) => setFormDept(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 mb-2">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Kolom PII di bawah dienkripsi otomatis dengan AES-256-GCM</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="u-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Nomor Telepon
                    </label>
                    <input
                      id="u-phone"
                      type="text"
                      value={formPhone}
                      onChange={(e) => setFormPhone(e.target.value)}
                      placeholder="+62 812 3456 7890"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                  <div>
                    <label htmlFor="u-nid" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      ID Kartu Pers / NIK
                    </label>
                    <input
                      id="u-nid"
                      type="text"
                      value={formNationalId}
                      onChange={(e) => setFormNationalId(e.target.value)}
                      placeholder="PRESS-ID-2026-0991"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </div>
                </div>
                <div className="mt-3">
                  <label htmlFor="u-addr" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Alamat Domisili
                  </label>
                  <input
                    id="u-addr"
                    type="text"
                    value={formAddress}
                    onChange={(e) => setFormAddress(e.target.value)}
                    placeholder="Jl. Merdeka Selatan No. 10, Jakarta"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan & Enkripsi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
