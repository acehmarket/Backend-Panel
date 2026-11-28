import React, { useEffect, useMemo, useState } from 'react';
import { Hash, Send } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  sendChatMessageToFirestore,
  subscribeChatMessagesFromFirestore,
} from '../lib/firestoreStore';
import type { ChatMessageDto } from '../types/editorial';

const CHANNELS = [
  { id: 'breaking-news', name: 'breaking-news', desc: 'Koordinasi liputan utama & rilis cepat' },
  { id: 'investigative', name: 'investigative', desc: 'Desk data & verifikasi sumber rahasia' },
  { id: 'tech-desk', name: 'tech-desk', desc: 'Liputan teknologi, AI, dan keamanan siber' },
  { id: 'culture', name: 'culture', desc: 'Budaya, media independen, & podcast' },
];

export function ChatPage() {
  const { firebaseUser, user, setAuthModalOpen } = useAuth();
  const [channel, setChannel] = useState('breaking-news');
  const [messages, setMessages] = useState<ChatMessageDto[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const unsub = subscribeChatMessagesFromFirestore((items) => {
      setMessages(items);
    });
    return () => unsub();
  }, [firebaseUser]);

  const channelMessages = useMemo(
    () => messages.filter((m) => m.channel === channel),
    [messages, channel],
  );

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    if (!firebaseUser) {
      setAuthModalOpen(true);
      return;
    }
    if (!firebaseUser.emailVerified) {
      setError('Verifikasi email Anda terlebih dahulu sebelum mengirim pesan ke Firestore.');
      return;
    }
    setSending(true);
    setError('');
    try {
      await sendChatMessageToFirestore({
        channel,
        content: draft,
        senderName: user?.name || firebaseUser.displayName || firebaseUser.email || 'Redaksi',
        senderRole: user?.roleName || 'Reporter',
      });
      setDraft('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pesan ke Firestore.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-slate-100">
            Chat Ruang Redaksi
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Komunikasi lintas desk secara real-time melalui Cloud Firestore Snapshot.
          </p>
        </div>
        <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
          {firebaseUser?.emailVerified ? 'Firestore Realtime Aktif' : 'Masuk untuk Sinkronisasi'}
        </span>
      </div>

      <div className="bg-white dark:bg-[#111E21] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-4 min-h-[540px]">
        {/* Channels Column */}
        <div className="border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 p-3 space-y-1">
          <p className="px-2 py-1.5 text-xs font-medium text-slate-400">Kanal Redaksi</p>
          {CHANNELS.map((ch) => {
            const active = channel === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setChannel(ch.id)}
                className={`w-full text-left px-3 py-2 rounded-lg transition-colors ${
                  active
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                    : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <div className="flex items-center gap-1.5 text-sm font-medium">
                  <Hash className="w-3.5 h-3.5" />
                  <span>{ch.name}</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {ch.desc}
                </p>
              </button>
            );
          })}
        </div>

        {/* Message Stream */}
        <div className="md:col-span-3 flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2 font-display font-semibold text-slate-900 dark:text-slate-100">
              <Hash className="w-4 h-4 text-emerald-600" />
              <span>{channel}</span>
            </div>
            <span className="text-xs text-slate-400 tabular-nums">
              {channelMessages.length} pesan
            </span>
          </div>

          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[400px]">
            {channelMessages.length === 0 ? (
              <p className="text-sm text-slate-500 text-center py-12">
                {firebaseUser
                  ? `Belum ada percakapan di #${channel}. Mulai diskusi redaksi di bawah.`
                  : 'Masuk dengan Firebase Auth terverifikasi untuk membaca & mengirim pesan kanal.'}
              </p>
            ) : (
              channelMessages.map((msg) => (
                <div key={msg.id} className="flex items-start gap-3">
                  <span className="w-8 h-8 rounded-full bg-emerald-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                    {msg.senderName.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {msg.senderName}
                      </span>
                      <span className="text-xs text-slate-400">
                        {msg.senderRole} ·{' '}
                        {new Date(msg.createdAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300 mt-1 break-words">
                      {msg.content}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>

          {error && (
            <div className="px-5 py-2 text-xs text-red-600 dark:text-red-400">{error}</div>
          )}

          <form
            onSubmit={handleSend}
            className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                firebaseUser
                  ? `Kirim pesan ke #${channel}...`
                  : 'Masuk dengan Firebase Auth untuk mengirim pesan ke kanal...'
              }
              className="flex-1 px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              <span>Kirim</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
