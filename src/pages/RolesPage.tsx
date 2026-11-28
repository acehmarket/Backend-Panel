import React, { useCallback, useEffect, useState } from 'react';
import { Check, Plus, Shield, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  ALL_PERMISSIONS,
  fetchRolesFromFirestore,
  pushNotificationToFirestore,
  saveRoleToFirestore,
} from '../lib/firestoreStore';
import type { RoleDto } from '../types/editorial';

export function RolesPage() {
  const { firebaseUser, hasPermission, setAuthModalOpen, refreshUser } = useAuth();
  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('super_admin');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');

  const loadRoles = useCallback(async () => {
    try {
      const list = await fetchRolesFromFirestore();
      setRoles(list);
      if (list.length > 0 && !list.some((r) => r.id === selectedRoleId)) {
        setSelectedRoleId(list[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat peran dari Firestore.');
    }
  }, [selectedRoleId]);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);

  const activeRole = roles.find((r) => r.id === selectedRoleId) ?? roles[0];
  const canManage = Boolean(firebaseUser && firebaseUser.emailVerified && hasPermission('roles:manage'));

  async function togglePermission(perm: string) {
    if (!activeRole || !firebaseUser || !canManage) return;
    setError('');
    setSuccessMsg('');
    const nextPerms = activeRole.permissions.includes(perm)
      ? activeRole.permissions.filter((p) => p !== perm)
      : [...activeRole.permissions, perm];

    setSaving(true);
    try {
      const saved = await saveRoleToFirestore({
        id: activeRole.id,
        name: activeRole.name,
        description: activeRole.description,
        permissions: nextPerms,
      });
      setRoles((prev) =>
        prev.map((r) => (r.id === saved.id ? { ...saved, userCount: r.userCount } : r)),
      );
      await refreshUser();
      await pushNotificationToFirestore({
        type: 'security',
        title: 'Hak Akses RBAC Diperbarui',
        message: `Peran ${activeRole.name} diperbarui di Cloud Firestore.`,
      });
      setSuccessMsg(`Hak akses ${activeRole.name} disimpan ke Cloud Firestore.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memperbarui peran.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateRole(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser) return;
    setSaving(true);
    setError('');
    try {
      const created = await saveRoleToFirestore({
        id: newRoleName,
        name: newRoleName,
        description: newRoleDesc,
        permissions: ['articles:read', 'chat:send'],
      });
      setRoles((prev) => [...prev, { ...created, userCount: 0 }]);
      setSelectedRoleId(created.id);
      setCreateOpen(false);
      setNewRoleName('');
      setNewRoleDesc('');
      setSuccessMsg(`Peran ${created.name} berhasil ditambahkan ke Firestore.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membuat peran di Firestore.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
            Peran & Hak Akses (RBAC)
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Atur matriks izin granular untuk setiap tingkat peran redaksi dan administrator di Cloud Firestore.
          </p>
        </div>
        {canManage ? (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Peran Baru</span>
          </button>
        ) : (
          !firebaseUser && (
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap"
            >
              Masuk Admin untuk Mengubah RBAC
            </button>
          )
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
      {successMsg && (
        <div className="px-4 py-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-900 text-sm text-emerald-700 dark:text-emerald-300">
          {successMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Roles List */}
        <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
          {roles.map((role) => {
            const active = role.id === activeRole?.id;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => setSelectedRoleId(role.id)}
                className={`w-full text-left p-4 transition-colors ${
                  active
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <Shield className={`w-4 h-4 ${active ? 'text-emerald-600' : 'text-slate-400'}`} />
                    <span>{role.name}</span>
                  </span>
                  <span className="text-xs font-mono text-slate-500 tabular-nums">
                    {role.permissions.length} izin
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                  {role.description}
                </p>
              </button>
            );
          })}
        </div>

        {/* Permission Matrix */}
        <div className="lg:col-span-2 bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          {activeRole ? (
            <>
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100">
                    Matriks Izin: {activeRole.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {activeRole.description} · Kode Peran:{' '}
                    <span className="font-mono">{activeRole.id}</span>
                  </p>
                </div>
                <span className="text-xs text-slate-500 tabular-nums shrink-0">
                  {activeRole.permissions.length} aktif
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-5">
                {ALL_PERMISSIONS.map((perm) => {
                  const enabled = activeRole.permissions.includes(perm);
                  return (
                    <button
                      key={perm}
                      type="button"
                      disabled={!canManage || saving}
                      onClick={() => void togglePermission(perm)}
                      className={`flex items-center justify-between px-3.5 py-2.5 rounded-lg border text-left transition-colors ${
                        enabled
                          ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 text-slate-900 dark:text-slate-100'
                          : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
                      } ${canManage ? 'hover:border-emerald-400 cursor-pointer' : 'opacity-80 cursor-default'}`}
                    >
                      <span className="text-xs font-mono font-medium">{perm}</span>
                      <span
                        className={`w-5 h-5 rounded flex items-center justify-center ${
                          enabled
                            ? 'bg-emerald-600 text-white'
                            : 'border border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {enabled && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-500">Memuat daftar peran...</p>
          )}
        </div>
      </div>

      {createOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setCreateOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl max-w-md w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100">
                Tambah Peran RBAC
              </h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateRole} className="space-y-4">
              <div>
                <label htmlFor="r-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Nama Peran
                </label>
                <input
                  id="r-name"
                  type="text"
                  required
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="Fact Checker"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label htmlFor="r-desc" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Deskripsi
                </label>
                <textarea
                  id="r-desc"
                  rows={3}
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  placeholder="Memverifikasi sumber data dan kutipan sebelum terbit."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  Simpan Peran
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
