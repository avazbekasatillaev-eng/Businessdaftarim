import { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Check,
  Copy,
  Link2,
  LogOut,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  acceptWorkspaceInvite,
  createWorkspaceInvite,
  JoinedWorkspace,
  listUserWorkspaces,
  listWorkspaceInvites,
  listWorkspaceMembers,
  removeWorkspaceMember,
  renameWorkspace,
  revokeWorkspaceInvite,
  switchActiveWorkspace,
  WorkspaceInvite,
  WorkspaceMember,
} from '../workspaceService';
import { isSyntheticEmail, isWorkerEmail } from '../bizAuth';

interface WorkspaceBarProps {
  user: User;
  workspaceId: string;
  workspaceName: string;
  role: 'owner' | 'editor';
  onSignOut: () => void;
  onWorkspaceChanged: () => void;
}

export function WorkspaceBar({
  user,
  workspaceId,
  workspaceName,
  role,
  onSignOut,
  onWorkspaceChanged,
}: WorkspaceBarProps) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [workspaces, setWorkspaces] = useState<JoinedWorkspace[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [invites, setInvites] = useState<WorkspaceInvite[]>([]);

  const [wsNameInput, setWsNameInput] = useState(workspaceName);
  const [inviteEmail, setInviteEmail] = useState('');
  const [joinWsId, setJoinWsId] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [copiedId, setCopiedId] = useState('');

  const synthetic = isSyntheticEmail(user.email);
  const workerAccount = isWorkerEmail(user.email);
  const displayAccount = synthetic
    ? user.displayName || workspaceName || (workerAccount ? 'Xodim' : 'Business egasi')
    : user.email || 'Foydalanuvchi';

  const loadDetails = async () => {
    setLoading(true);
    setError('');
    try {
      const [wsList, memList] = await Promise.all([
        listUserWorkspaces(user.uid),
        listWorkspaceMembers(workspaceId),
      ]);
      setWorkspaces(wsList);
      setMembers(memList);
      if (role === 'owner') {
        const invList = await listWorkspaceInvites(workspaceId);
        setInvites(invList);
      } else {
        setInvites([]);
      }
    } catch {
      setError('Ma’lumotlarni yuklab bo‘lmadi.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setWsNameInput(workspaceName);
      setNotice('');
      setError('');
      void loadDetails();
    }
  }, [open, workspaceId, workspaceName, role]);

  useEffect(() => {
    window.__daftarCloseWsModal = () => {
      if (!open) return false;
      setOpen(false);
      return true;
    };
    return () => {
      delete window.__daftarCloseWsModal;
    };
  }, [open]);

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
    url.searchParams.set('ws', workspaceId);
    url.searchParams.set('inv', invId);
    return url.toString();
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      const created = await createWorkspaceInvite(
        workspaceId,
        workspaceName,
        inviteEmail,
        user.uid
      );
      setInviteEmail('');
      setInvites((prev) => [created, ...prev]);
      setNotice('Taklif yaratildi. Havolani hamkoringizga yuboring.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Taklif yaratilmadi.');
    }
  };

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await renameWorkspace(user.uid, workspaceId, wsNameInput);
      setNotice('Nomi saqlandi.');
      onWorkspaceChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Saqlanmadi.');
    }
  };

  const clearDaftarSession = () => {
    try {
      localStorage.removeItem('sess');
      localStorage.removeItem('pendingWorker');
      sessionStorage.removeItem('sess');
      sessionStorage.removeItem('pendingWorker');
      localStorage.removeItem('ns');
    } catch {
      // ignore storage errors
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    try {
      await acceptWorkspaceInvite(joinWsId, joinCode, user);
      clearDaftarSession();
      onWorkspaceChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Qo‘shilib bo‘lmadi.');
    }
  };

  const handleSwitch = async (targetId: string) => {
    if (targetId === workspaceId) {
      setOpen(false);
      return;
    }
    setError('');
    try {
      await switchActiveWorkspace(user.uid, targetId);
      clearDaftarSession();
      onWorkspaceChanged();
    } catch {
      setError('Almashtirib bo‘lmadi.');
    }
  };

  return (
    <>
      <header
        id="ws-bar"
        className="w-full border-b border-[var(--line)] bg-[var(--card)]/95 backdrop-blur-sm"
      >
        <div className="max-w-[520px] mx-auto px-3 py-2 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)] bg-[var(--bg)] border border-[var(--line)] rounded-xl px-3 py-1.5 min-w-0"
          >
            <Users className="w-4 h-4 shrink-0 text-[var(--main)]" />
            <span className="truncate max-w-[180px]">{workspaceName}</span>
          </button>

          <button
            type="button"
            onClick={onSignOut}
            className="flex items-center gap-1.5 text-xs font-medium text-[var(--mute)] border border-[var(--line)] bg-transparent rounded-xl px-2.5 py-1.5 shrink-0"
            title={displayAccount}
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Chiqish</span>
          </button>
        </div>
      </header>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-[480px] max-h-[88vh] overflow-y-auto bg-[var(--card)] text-[var(--ink)] rounded-t-3xl sm:rounded-3xl border border-[var(--line)] p-5 shadow-2xl">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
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
                className="w-9 h-9 rounded-full border border-[var(--line)] bg-[var(--bg)] flex items-center justify-center p-0 shrink-0"
                aria-label="Yopish"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-2xl bg-[var(--bg)] border border-[var(--line)] p-3 mb-4 text-xs text-[var(--ink)] leading-relaxed">
              {synthetic ? (
                workerAccount ? (
                  <>
                    Siz <b>Xodim</b> sifatida ulangansiz. Barcha o‘zgarishlar real vaqtda
                    business egasining qurilmasida ham ko‘rinadi.
                  </>
                ) : (
                  <>
                    Boshqa telefon yoki kompyuterdan <b>Kirish</b> bo‘limida{' '}
                    <b>{user.displayName || workspaceName}</b> nomi va parolingiz bilan kirsangiz,
                    hamma hisob-kitoblar real vaqtda sinxron ishlaydi. Xodimlarga esa{' '}
                    <b>Sozlamalar → Xodimlar va kodlar</b> dan kod yarating.
                  </>
                )
              ) : (
                <>
                  Barcha qurilmalarda bir xil <b>Google akkaunt</b> ({user.email}) bilan kirsangiz,
                  hisob-kitoblar real vaqtda sinxron ishlaydi. Boshqa Google akkauntli
                  qurilmalarni quyida taklif qilib ulang.
                </>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--line)] bg-[var(--card)] p-3 mb-4 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-[var(--mute)]">Guruh ID</div>
                  <div className="text-xs font-mono font-semibold truncate">{workspaceId}</div>
                </div>
                <button
                  type="button"
                  onClick={() => void copyText(workspaceId, 'wsid')}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--bg)] text-xs flex items-center gap-1 shrink-0"
                >
                  {copiedId === 'wsid' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>Nusxa</span>
                </button>
              </div>
              <button
                type="button"
                onClick={async () => {
                  setError('');
                  setNotice('');
                  try {
                    const count = (await window.__daftarForceRefresh?.()) ?? 0;
                    setNotice(`Yangilandi: ${count} ta hujjat bazadan olindi.`);
                  } catch {
                    setError('Serverdan yangilab bo‘lmadi. Internetni tekshiring.');
                  }
                }}
                className="w-full py-2 rounded-xl border border-[var(--main)] text-[var(--main)] bg-transparent text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Hozir sinxronlash</span>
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

            {/* Active Workspace Rename (Owner) */}
            {role === 'owner' && (
              <form onSubmit={handleRename} className="mb-4">
                <label className="text-xs text-[var(--mute)] font-medium block mb-1">
                  Guruh nomi
                </label>
                <div className="flex gap-2">
                  <input
                    value={wsNameInput}
                    onChange={(e) => setWsNameInput(e.target.value)}
                    placeholder="Masalan, Mening do‘konim"
                    className="flex-1 min-w-0 m-0 border border-[var(--line)] bg-[var(--bg)] rounded-xl px-3 py-2 text-sm min-h-0"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl text-sm font-semibold bg-[var(--main)] text-white border-0 shrink-0"
                  >
                    Saqlash
                  </button>
                </div>
              </form>
            )}

            {/* Switch Workspaces */}
            {!workerAccount && workspaces.length > 0 && (
              <div className="mb-4">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-semibold text-[var(--mute)]">
                    Daftarlarim
                  </span>
                  <button
                    type="button"
                    onClick={() => void loadDetails()}
                    className="text-xs text-[var(--main)] bg-transparent border-0 p-1 flex items-center gap-1"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                    Yangilash
                  </button>
                </div>
                <div className="flex flex-col gap-1.5">
                  {workspaces.map((ws) => {
                    const active = ws.workspaceId === workspaceId;
                    return (
                      <button
                        key={ws.workspaceId}
                        type="button"
                        onClick={() => void handleSwitch(ws.workspaceId)}
                        className={`w-full text-left flex items-center justify-between rounded-xl px-3 py-2.5 text-sm border ${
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

            {/* Invite Teammate (Owner) */}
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
                    className="flex-1 min-w-0 m-0 border border-[var(--line)] bg-[var(--bg)] rounded-xl px-3 py-2 text-sm min-h-0"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-xl text-sm font-semibold bg-[var(--main)] text-white border-0 flex items-center gap-1 shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    Taklif
                  </button>
                </form>

                {invites.length > 0 && (
                  <div className="flex flex-col gap-1.5">
                    {invites.map((inv) => {
                      const link = makeInviteLink(inv.id);
                      return (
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
                              onClick={() => void copyText(link, inv.id)}
                              className="px-2.5 py-1.5 rounded-lg border border-[var(--line)] bg-[var(--card)] text-xs flex items-center gap-1"
                              title="Havolani nusxalash"
                            >
                              {copiedId === inv.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>Havola</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await revokeWorkspaceInvite(workspaceId, inv.id);
                                setInvites((prev) => prev.filter((x) => x.id !== inv.id));
                              }}
                              className="p-1.5 rounded-lg border border-red-300/60 bg-red-500/10 text-[var(--debt)]"
                              aria-label="Bekor qilish"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Members */}
            <div className="mb-4 pt-3 border-t border-[var(--line)]">
              <span className="text-xs font-semibold text-[var(--mute)] block mb-1.5">
                Ulangan qurilmalar va xodimlar ({members.length})
              </span>
              <div className="flex flex-col gap-1.5">
                {members.map((m) => {
                  const memberSub = isSyntheticEmail(m.email)
                    ? isWorkerEmail(m.email)
                      ? 'Xodim kodi orqali'
                      : 'Login/parol orqali'
                    : m.email;
                  return (
                    <div
                      key={m.uid}
                      className="rounded-xl border border-[var(--line)] bg-[var(--card)] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{m.displayName}</div>
                        <div className="text-[11px] text-[var(--mute)] truncate">{memberSub}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[11px] text-[var(--mute)]">
                          {m.role === 'owner' ? 'Egasi' : 'Xodim'}
                        </span>
                        {role === 'owner' && m.uid !== user.uid && (
                          <button
                            type="button"
                            onClick={async () => {
                              await removeWorkspaceMember(workspaceId, m.uid);
                              setMembers((prev) => prev.filter((x) => x.uid !== m.uid));
                            }}
                            className="p-1.5 rounded-lg border border-red-300/60 bg-red-500/10 text-[var(--debt)]"
                            aria-label="Olib tashlash"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Join another workspace (Google accounts only) */}
            {!synthetic && (
              <div className="pt-3 border-t border-[var(--line)]">
                <span className="text-xs font-semibold text-[var(--mute)] block mb-1.5">
                  <Link2 className="w-3.5 h-3.5 inline mr-1" />
                  Boshqa guruhga qo‘shilish
                </span>
                <form onSubmit={handleJoin} className="flex flex-col gap-2">
                  <input
                    value={joinWsId}
                    onChange={(e) => setJoinWsId(e.target.value)}
                    placeholder="Guruh ID"
                    className="m-0 border border-[var(--line)] bg-[var(--bg)] rounded-xl px-3 py-2 text-sm min-h-0"
                  />
                  <input
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value)}
                    placeholder="Taklif kodi (masalan, AB34CD56)"
                    className="m-0 border border-[var(--line)] bg-[var(--bg)] rounded-xl px-3 py-2 text-sm min-h-0"
                  />
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl text-sm font-semibold border border-[var(--main)] text-[var(--main)] bg-transparent"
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
