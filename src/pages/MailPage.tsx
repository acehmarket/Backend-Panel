import React, { useCallback, useEffect, useState } from 'react';
import { Inbox, MailPlus, Send, X } from 'lucide-react';
import { AuthGateCard } from '../components/AuthGateCard';
import { useAuth } from '../context/AuthContext';
import {
  fetchMailFromFirestore,
  markMailReadInFirestore,
  pushNotificationToFirestore,
  sendMailToFirestore,
} from '../lib/firestoreStore';
import type { MailMessageDto } from '../types/editorial';

export function MailPage() {
  const { firebaseUser, user } = useAuth();
  const [mails, setMails] = useState<MailMessageDto[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [folderFilter, setFolderFilter] = useState<'all' | 'inbox' | 'sent'>('all');
  const [composeOpen, setComposeOpen] = useState(false);

  const [toEmail, setToEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [priority, setPriority] = useState<'normal' | 'urgent'>('normal');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);

  const loadMails = useCallback(async () => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    try {
      const list = await fetchMailFromFirestore();
      setMails(list);
      if (list.length > 0 && !selectedId) {
        setSelectedId(list[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat kotak surat dari Firestore.');
    }
  }, [firebaseUser, selectedId]);

  useEffect(() => {
    void loadMails();
  }, [loadMails]);

  if (!firebaseUser) {
    return (
      <div className="py-6">
        <AuthGateCard
          title="Kotak Surat Redaksi"
          subtitle="Masuk dengan Firebase Auth untuk membaca undangan pers, naskah kontributor, dan mengirim korespondensi redaksi di Cloud Firestore."
        />
      </div>
    );
  }

  const visibleMails = mails.filter(
    (m) => folderFilter === 'all' || m.folder === folderFilter,
  );
  const activeMail = visibleMails.find((m) => m.id === selectedId) ?? visibleMails[0];

  async function selectMail(mail: MailMessageDto) {
    setSelectedId(mail.id);
    if (mail.unread && firebaseUser) {
      try {
        await markMailReadInFirestore(mail.id);
        setMails((prev) =>
          prev.map((m) => (m.id === mail.id ? { ...m, unread: false } : m)),
        );
      } catch {
        // Ignore non-fatal read receipt error
      }
    }
  }

  async function handleSendMail(e: React.FormEvent) {
    e.preventDefault();
    if (!firebaseUser) return;
    if (!firebaseUser.emailVerified) {
      setError('Verifikasi email Anda terlebih dahulu sebelum mengirim surat.');
      return;
    }
    setSending(true);
    setError('');
    try {
      const created = await sendMailToFirestore({
        fromName: user?.name || firebaseUser.displayName || 'Redaksi Haze',
        fromEmail: firebaseUser.email || 'redaksi@haze.press',
        toEmail,
        subject,
        body,
        priority,
      });
      setMails((prev) => [created, ...prev]);
      setSelectedId(created.id);
      await pushNotificationToFirestore({
        type: 'mail',
        title: 'Surat Redaksi Terkirim',
        message: `Surat "${created.subject}" kepada ${created.toEmail} disimpan di Firestore.`,
      });
      setComposeOpen(false);
      setToEmail('');
      setSubject('');
      setBody('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim surat ke Firestore.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
            Surat & Pitch Redaksi
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Kelola korespondensi rilis pers, review naskah, dan undangan liputan di Cloud Firestore.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setComposeOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
        >
          <MailPlus className="w-4 h-4" />
          <span>Tulis Surat</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="px-4 py-3 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-3 min-h-[500px]">
        {/* List Column */}
        <div className="border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 flex flex-col">
          <div className="p-3 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1">
            {(['all', 'inbox', 'sent'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFolderFilter(f)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize ${
                  folderFilter === f
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                    : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {f === 'all' ? 'Semua' : f === 'inbox' ? 'Masuk' : 'Terkirim'}
              </button>
            ))}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto flex-1">
            {visibleMails.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                <Inbox className="w-6 h-6 mx-auto mb-2 text-slate-400" />
                Tidak ada pesan di folder ini.
              </div>
            ) : (
              visibleMails.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => void selectMail(m)}
                  className={`w-full text-left p-4 transition-colors ${
                    activeMail?.id === m.id
                      ? 'bg-emerald-50/50 dark:bg-emerald-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {m.fromName}
                    </span>
                    <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                      {m.priority === 'urgent' ? 'Penting · ' : ''}
                      {new Date(m.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-200 mt-1 truncate">
                    {m.subject}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">
                    {m.body}
                  </p>
                </button>
              ))
            )}
          </div>
        </div>

        {/* Reading Pane */}
        <div className="lg:col-span-2 p-6">
          {activeMail ? (
            <div className="space-y-4">
              <div className="pb-4 border-b border-slate-100 dark:border-slate-800">
                <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100">
                  {activeMail.subject}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Dari: {activeMail.fromName} ({activeMail.fromEmail}) · Kepada: {activeMail.toEmail}
                </p>
              </div>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {activeMail.body}
              </p>
            </div>
          ) : (
            <p className="text-sm text-slate-500">Pilih pesan untuk membacanya.</p>
          )}
        </div>
      </div>

      {composeOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setComposeOpen(false)}
        >
          <div
            className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-display font-semibold text-slate-900 dark:text-slate-100">
                Kirim Surat Redaksi
              </h2>
              <button
                type="button"
                onClick={() => setComposeOpen(false)}
                aria-label="Close compose"
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSendMail} className="space-y-3.5">
              <div>
                <label htmlFor="m-to" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Email Tujuan
                </label>
                <input
                  id="m-to"
                  type="email"
                  required
                  value={toEmail}
                  onChange={(e) => setToEmail(e.target.value)}
                  placeholder="nadia.kusuma@haze.press"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="m-subj" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Subjek
                  </label>
                  <input
                    id="m-subj"
                    type="text"
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="Konfirmasi Narasumber"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label htmlFor="m-prio" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Prioritas
                  </label>
                  <select
                    id="m-prio"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as 'normal' | 'urgent')}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="normal">Normal</option>
                    <option value="urgent">Penting</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="m-body" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Isi Pesan
                </label>
                <textarea
                  id="m-body"
                  rows={5}
                  required
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setComposeOpen(false)}
                  className="px-4 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={sending}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{sending ? 'Mengirim...' : 'Kirim Surat'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
