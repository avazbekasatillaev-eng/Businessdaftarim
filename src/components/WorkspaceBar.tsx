import { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Copy,
  Link2,
  LogOut,
  Plus,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { isSyntheticEmail, isWorkerEmail } from '../lib/bizAuth';
import {
  acceptInvite,
  createInvite,
  deleteInvite,
  removeMember,
  renameWorkspace,
} from '../lib/firestore';
import type {
  JoinedWorkspace,
  WorkspaceInvite,
  WorkspaceMember,
} from '../lib/types';

interface WorkspaceBarProps {
  user: User | null;
  workerName?: string;
  workspaceId: string;
  workspaceName: string;
  role: 'owner' | 'editor';
  workspaces: JoinedWorkspace[];
  members: WorkspaceMember[];
  invites: WorkspaceInvite[];
  onSwitchWorkspace: (wsId: string) => void;
  onSignOut: () => void;
  onNotify: (msg: string) => void;
}

export function WorkspaceBar({
  user,
  workerName,
  workspaceId,
  workspaceName,
  role,
  workspaces,
  members,
  invites,
  onSwitchWorkspace,
  onSignOut,
  onNotify,
}: WorkspaceBarProps) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [wsNameInput, setWsNameInput] = useState(workspaceName);
  const [inviteEmail, setInviteEmail] = useState('');
  const [joinWsId, setJoinWsId] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [copiedId, setCopiedId] = useState('');

  const synthetic = !user || isSyntheticEmail(user.email);
  const workerAccount = !user || isWorkerEmail(user.email);
  const displayAccount = workerName
    ? workerName
    : !user
      ? 'Xodim'
      : synthetic
        ? user.displayName || workspaceName || (workerAccount ? 'Xodim' : 'Business egasi')
        : user.email || 'Foydalanuvchi';

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      setError('Nusxalab bo‘lmadi.');
    }
  };

  const makeInviteLink = (invId: string) => {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('inviteWs', workspaceId);
    url.searchParams.set('inviteId', invId);
    return url.toString();
  };

  const handleOpen = () => {
    setWsNameInput(workspaceName);
    setError('');
    setNotice('');
    setOpen(true);
  };

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await renameWorkspace(workspaceId, wsNameInput);
      setNotice('Nomi saqlandi.');
      onNotify('Guruh nomi yangilandi');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saqlanmadi.');
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await createInvite(workspaceId, workspaceName, inviteEmail);
      setInviteEmail('');
      setNotice('Taklif yaratildi. Havolani hamkoringizga yuboring.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Taklif yaratilmadi.');
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const joined = await acceptInvite(joinWsId.trim(), joinCode.trim());
      setJoinWsId('');
      setJoinCode('');
      setOpen(false);
      onSwitchWorkspace(joined.workspaceId);
      onNotify(`“${joined.workspaceName}” daftariga qo‘shildingiz`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Qo‘shilib bo‘lmadi.');
    }
  };

  return (
    <>
      <header
        id="ws-bar"
        className="sticky top-0 z-20 w-full border-b border-[var(--line)] bg-[var(--card)]/95 backdrop-blur-sm"
      >
        <div className="max-w-[520px] mx-auto px-3 py-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={handleOpen}
            className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)] bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3 py-1.5 min-w-0 cursor-pointer"
          >
            <Users className="w-4 h-4 shrink-0 text-[var(--main)]" aria-hidden="true" />
            <span className="truncate max-w-[180px] sm:max-w-[260px]">{workspaceName}</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="flex items-center gap-1.5 text-xs font-medium text-[var(--mute)] border border-[var(--line)] bg-transparent rounded-xl px-2.5 py-1.5 shrink-0 cursor-pointer hover:text-[var(--ink)]"
            title={displayAccount}
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Chiqish</span>
          </button>
        </div>
      </header>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="w-full max-w-[480px] max-h-[88vh] overflow-y-auto bg-[var(--card)] text-[var(--ink)] rounded-t-3xl sm:rounded-3xl border border-[var(--line)] p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="min-w-0">
                <h2 className="text-lg font-bold text-[var(--main)] m-0">
                  Qurilmalar va jamoa
                </h2>
                <p className="text-xs text-[var(--mute)] m-0 mt-0.5 truncate">
                  {displayAccount} · {workerAccount ? 'Xodim' : role === 'owner' ? 'Egasi' : 'Hamkor'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-9 h-9 rounded-full border border-[var(--line)] bg-[var(--bg)] flex items-center justify-center p-0 shrink-0 cursor-pointer"
                aria-label="Yopish"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <div className="rounded-2xl border border-[var(--line)] bg-[var(--bg)] p-3 mb-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] text-[var(--mute)]">Guruh ID</div>
                <div className="text-xs font-mono font-semibold truncate">{workspaceId}</div>
              </div>
              <button
                type="button"
                onClick={() => void copyText(workspaceId, 'wsid')}
                className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs flex items-center gap-1 shrink-0 cursor-pointer"
              >
                {copiedId === 'wsid' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>Nusxa</span>
              </button>
            </div>

            {error && (
              <div className="rounded-xl border border-red-300 bg-red-500/10 text-[var(--debt)] text-xs p-2.5 mb-3">
                {error}
              </div>
            )}
            {notice && (
              <div className="rounded-xl border border-emerald-400/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs p-2.5 mb-3">
                {notice}
              </div>
            )}

            {role === 'owner' && (
              <form onSubmit={handleRename} className="mb-4">
                <label className="text-xs text-[var(--mute)] font-medium block mb-1">
                  Guruh nomi
                </label>
                <div className="flex gap-2">
                  <input
                    value={wsNameInput}
                    onChange={(e) => setWsNameInput(e.target.value)}
                    placeholder="Masalan, Daftarim Business"
                    className="flex-1 min-w-0 m-0 border border-[var(--line)] bg-[var(--bg)] rounded-xl px-3 py-2 text-sm focus:border-[var(--main)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-sm font-semibold bg-[var(--main)] text-white border-0 shrink-0 cursor-pointer"
                  >
                    Saqlash
                  </button>
                </div>
              </form>
            )}

            {!workerAccount && workspaces.length > 0 && (
              <div className="mb-4">
                <span className="text-xs font-semibold text-[var(--mute)] block mb-1.5">
                  Daftarlarim
                </span>
                <div className="flex flex-col gap-1.5">
                  {workspaces.map((ws) => {
                    const active = ws.workspaceId === workspaceId;
                    return (
                      <button
                        key={ws.workspaceId}
                        type="button"
                        onClick={() => {
                          onSwitchWorkspace(ws.workspaceId);
                          setOpen(false);
                        }}
                        className={`w-full text-left flex items-center justify-between rounded-xl px-3 py-2.5 text-sm border cursor-pointer ${
                          active
                            ? 'border-[var(--main)] bg-[var(--main)]/10 font-semibold'
                            : 'border-[var(--line)] bg-[var(--card)]'
                        }`}
                      >
                        <span className="truncate">{ws.workspaceName}</span>
                        <span className="text-xs text-[var(--mute)] shrink-0 ml-2">
                          {active ? 'Faol' : ws.role === 'owner' ? 'Egasi' : 'Hamkor'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {role === 'owner' && !synthetic && (
              <div className="mb-4 pt-3 border-t border-[var(--line)]">
                <span className="text-xs font-semibold text-[var(--mute)] block mb-1.5">
                  Hamkor qo‘shish (boshqa Google akkaunt)
                </span>
                <form onSubmit={handleInvite} className="flex gap-2 mb-2.5">
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="hamkor@gmail.com"
                    className="flex-1 min-w-0 m-0 border border-[var(--line)] bg-[var(--bg)] rounded-xl px-3 py-2 text-sm focus:border-[var(--main)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-xl text-sm font-semibold bg-[var(--main)] text-white border-0 flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                    Taklif
                  </button>
                </form>

                {invites.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    {invites.map((inv) => (
                      <div
                        key={inv.id}
                        className="rounded-xl border border-[var(--line)] bg-[var(--bg)] p-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{inv.email}</div>
                          <div className="text-[11px] text-[var(--mute)]">
                            Kod: <span className="font-mono font-bold">{inv.id}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => void copyText(makeInviteLink(inv.id), inv.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs flex items-center gap-1 cursor-pointer"
                          >
                            {copiedId === inv.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>Havola</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteInvite(workspaceId, inv.id)}
                            className="p-1.5 rounded-lg border border-red-300/60 bg-red-500/10 text-[var(--debt)] cursor-pointer"
                            aria-label="Bekor qilish"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="mb-4 pt-3 border-t border-[var(--line)]">
              <span className="text-xs font-semibold text-[var(--mute)] block mb-1.5">
                Ulangan qurilmalar va xodimlar ({members.length})
              </span>
              <div className="flex flex-col gap-1.5">
                {members.map((m) => (
                  <div
                    key={m.uid}
                    className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{m.displayName}</div>
                      <div className="text-[11px] text-[var(--mute)] truncate">
                        {isSyntheticEmail(m.email)
                          ? isWorkerEmail(m.email)
                            ? 'Xodim kodi orqali'
                            : 'Login/parol orqali'
                          : m.email}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[11px] text-[var(--mute)]">
                        {m.role === 'owner' ? 'Egasi' : 'Xodim'}
                      </span>
                      {role === 'owner' && user && m.uid !== user.uid && (
                        <button
                          type="button"
                          onClick={() => void removeMember(workspaceId, m.uid)}
                          className="p-1.5 rounded-lg border border-red-300/60 bg-red-500/10 text-[var(--debt)] cursor-pointer"
                          aria-label="Olib tashlash"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {!synthetic && (
              <div className="pt-3 border-t border-[var(--line)]">
                <span className="text-xs font-semibold text-[var(--mute)] block mb-1.5">
                  <Link2 className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
                  Boshqa guruhga qo‘shilish
                </span>
                <form onSubmit={handleJoin} className="flex flex-col gap-2">
                  <input
                    value={joinWsId}
                    onChange={(e) => setJoinWsId(e.target.value)}
                    placeholder="Guruh ID"
                    className="m-0 border border-[var(--line)] bg-[var(--bg)] rounded-xl px-3 py-2 text-sm focus:border-[var(--main)] focus:outline-none"
                  />
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="Taklif kodi"
                    className="m-0 border border-[var(--line)] bg-[var(--bg)] rounded-xl px-3 py-2 text-sm focus:border-[var(--main)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl text-sm font-semibold border border-[var(--main)] text-[var(--main)] bg-transparent cursor-pointer"
                  >
                    Qo‘shilish
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
