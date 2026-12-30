import { useState } from 'react';
import { Copy, Plus, Trash2, UserPlus } from 'lucide-react';
import {
  acceptInvite,
  createInvite,
  createWorkspace,
  deleteInvite,
  removeMember,
} from '../lib/firestore';
import type {
  JoinedWorkspace,
  WorkspaceInvite,
  WorkspaceMember,
} from '../lib/types';

interface TeamViewProps {
  currentUid: string;
  activeWorkspace: JoinedWorkspace;
  workspaces: JoinedWorkspace[];
  members: WorkspaceMember[];
  invites: WorkspaceInvite[];
  onSwitchWorkspace: (wsId: string) => void;
  onWorkspaceCreated: (ws: JoinedWorkspace) => void;
  onNotify: (msg: string) => void;
}

export function TeamView({
  currentUid,
  activeWorkspace,
  workspaces,
  members,
  invites,
  onSwitchWorkspace,
  onWorkspaceCreated,
  onNotify,
}: TeamViewProps) {
  const [newWsName, setNewWsName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [joinWsId, setJoinWsId] = useState('');
  const [joinInviteId, setJoinInviteId] = useState('');
  const [busy, setBusy] = useState(false);

  const isOwner = activeWorkspace.role === 'owner';

  async function handleCreateWs(e: React.FormEvent) {
    e.preventDefault();
    if (!newWsName.trim()) return;
    setBusy(true);
    try {
      const ws = await createWorkspace(newWsName);
      setNewWsName('');
      onWorkspaceCreated(ws);
      onNotify('Yangi daftar yaratildi');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Xatolik');
    } finally {
      setBusy(false);
    }
  }

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    setBusy(true);
    try {
      const inv = await createInvite(
        activeWorkspace.workspaceId,
        activeWorkspace.workspaceName,
        inviteEmail,
      );
      setInviteEmail('');
      const url = `${window.location.origin}${window.location.pathname}?inviteWs=${inv.workspaceId}&inviteId=${inv.id}`;
      navigator.clipboard?.writeText(url).catch(() => {});
      onNotify('Taklifnoma yaratildi va havola nusxalandi');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Taklifnoma yaratishda xatolik');
    } finally {
      setBusy(false);
    }
  }

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!joinWsId.trim() || !joinInviteId.trim()) return;
    setBusy(true);
    try {
      const joined = await acceptInvite(joinWsId.trim(), joinInviteId.trim());
      setJoinWsId('');
      setJoinInviteId('');
      onWorkspaceCreated(joined);
      onNotify('Jamoaviy daftarga qo‘shildingiz');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Qo‘shilishda xatolik');
    } finally {
      setBusy(false);
    }
  }

  function copyInviteLink(inv: WorkspaceInvite) {
    const url = `${window.location.origin}${window.location.pathname}?inviteWs=${inv.workspaceId}&inviteId=${inv.id}`;
    navigator.clipboard
      ?.writeText(url)
      .then(() => onNotify('Taklifnoma havolasi nusxalandi'))
      .catch(() => onNotify('Nusxalab bo‘lmadi'));
  }

  async function handleRemoveMember(m: WorkspaceMember) {
    try {
      await removeMember(activeWorkspace.workspaceId, m.uid);
      onNotify(m.uid === currentUid ? 'Daftardan chiqdingiz' : 'A’zo olib tashlandi');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Xatolik');
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Jamoa va ish joylari
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Bir nechta do‘kon daftarlarini yuriting yoki xodimlarni Gmail orqali taklif qiling.
        </p>
      </div>

      {/* Workspaces list */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">Sizning daftarlaringiz</h2>
        </div>
        <ul className="divide-y divide-slate-100">
          {workspaces.map((ws) => {
            const active = ws.workspaceId === activeWorkspace.workspaceId;
            return (
              <li key={ws.workspaceId} className="flex items-center justify-between gap-4 px-5 py-3.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">{ws.workspaceName}</p>
                  <p className="text-xs text-slate-500">
                    {ws.role === 'owner' ? 'Egasi' : 'Hamkor (tahrirlovchi)'} ·{' '}
                    <span className="font-mono">{ws.workspaceId}</span>
                  </p>
                </div>
                {active ? (
                  <span className="text-xs font-semibold text-teal-700 whitespace-nowrap">
                    Faol
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => onSwitchWorkspace(ws.workspaceId)}
                    className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
                  >
                    O‘tish
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <form onSubmit={handleCreateWs} className="flex flex-wrap gap-2 border-t border-slate-200 p-5">
          <input
            type="text"
            value={newWsName}
            onChange={(e) => setNewWsName(e.target.value)}
            placeholder="Yangi daftar nomi (masalan: Filial 2)"
            className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !newWsName.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Daftar yaratish
          </button>
        </form>
      </section>

      {/* Members */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-sm font-semibold text-slate-900">
            “{activeWorkspace.workspaceName}” a’zolari ({members.length})
          </h2>
        </div>
        <ul className="divide-y divide-slate-100">
          {members.map((m) => (
            <li key={m.uid} className="flex items-center justify-between gap-4 px-5 py-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-900">
                  {m.displayName || m.email}
                </p>
                <p className="truncate text-xs text-slate-500">
                  {m.email} · {m.role === 'owner' ? 'Egasi' : 'Hamkor'}
                </p>
              </div>
              {((isOwner && m.uid !== currentUid) || (!isOwner && m.uid === currentUid)) && (
                <button
                  type="button"
                  onClick={() => handleRemoveMember(m)}
                  className="text-xs font-medium text-red-700 hover:underline cursor-pointer whitespace-nowrap"
                >
                  {m.uid === currentUid ? 'Chiqish' : 'Olib tashlash'}
                </button>
              )}
            </li>
          ))}
        </ul>

        {isOwner && (
          <div className="border-t border-slate-200 p-5 space-y-4">
            <form onSubmit={handleInvite} className="flex flex-wrap gap-2">
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="Xodim Gmail manzili"
                className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
              />
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Taklif qilish
              </button>
            </form>

            {invites.length > 0 && (
              <div className="space-y-2 pt-2">
                <p className="text-xs font-medium text-slate-500">Faol taklifnomalar</p>
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {invites.map((inv) => (
                    <li
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">{inv.email}</p>
                        <p className="font-mono text-xs text-slate-500">ID: {inv.id}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => copyInviteLink(inv)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 cursor-pointer"
                        >
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          Havola
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            deleteInvite(activeWorkspace.workspaceId, inv.id).then(() =>
                              onNotify('Taklifnoma bekor qilindi'),
                            )
                          }
                          className="p-1 text-slate-400 hover:text-red-700 cursor-pointer"
                          aria-label="Bekor qilish"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Accept invite manually */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900">Taklifnoma orqali qo‘shilish</h2>
        <p className="text-xs text-slate-500">
          Sizga yuborilgan ish joyi ID va taklifnoma ID raqamini kiriting.
        </p>
        <form onSubmit={handleJoin} className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <input
            type="text"
            value={joinWsId}
            onChange={(e) => setJoinWsId(e.target.value)}
            placeholder="Ish joyi ID"
            className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
          />
          <input
            type="text"
            value={joinInviteId}
            onChange={(e) => setJoinInviteId(e.target.value)}
            placeholder="Taklifnoma ID"
            className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={busy || !joinWsId.trim() || !joinInviteId.trim()}
            className="rounded-lg border border-teal-700 bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
          >
            Qo‘shilish
          </button>
        </form>
      </section>
    </div>
  );
}
