import { useState } from 'react';
import { Download, LogOut, Save } from 'lucide-react';
import { renameWorkspace, saveRecord, updateDisplayName } from '../lib/firestore';
import { downloadJson, todayISO } from '../lib/format';
import type { CurrencyCode, DaftarRecord, JoinedWorkspace, UserProfile } from '../lib/types';

interface SettingsViewProps {
  profile: UserProfile;
  activeWorkspace: JoinedWorkspace;
  records: DaftarRecord[];
  currency: CurrencyCode;
  onCurrencyChange: (c: CurrencyCode) => void;
  onSignOut: () => void;
  onNotify: (msg: string) => void;
}

export function SettingsView({
  profile,
  activeWorkspace,
  records,
  currency,
  onCurrencyChange,
  onSignOut,
  onNotify,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [wsName, setWsName] = useState(activeWorkspace.workspaceName);
  const [selectedCurrency, setSelectedCurrency] = useState<CurrencyCode>(currency);
  const [saving, setSaving] = useState(false);

  const isOwner = activeWorkspace.role === 'owner';

  async function handleSaveAll(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await updateDisplayName(displayName);
      if (isOwner && wsName.trim() && wsName.trim() !== activeWorkspace.workspaceName) {
        await renameWorkspace(activeWorkspace.workspaceId, wsName);
      }
      await saveRecord(activeWorkspace.workspaceId, 'sozlamalar', {
        k: 'cfg',
        n: wsName.trim() || activeWorkspace.workspaceName,
        ops: [],
        off: { currency: selectedCurrency },
        at: Date.now(),
      });
      onCurrencyChange(selectedCurrency);
      onNotify('Sozlamalar saqlandi');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Saqlashda xatolik');
    } finally {
      setSaving(false);
    }
  }

  function handleBackup() {
    downloadJson(
      {
        exportedAt: new Date().toISOString(),
        workspaceId: activeWorkspace.workspaceId,
        workspaceName: activeWorkspace.workspaceName,
        currency: selectedCurrency,
        records: records.map(({ id, k, n, ph, ops, biz, tg, adr, pas, info, off }) => ({
          id,
          k,
          n,
          ph,
          ops,
          biz,
          tg,
          adr,
          pas,
          info,
          off,
        })),
      },
      `daftarim-backup-${todayISO()}.json`,
    );
    onNotify('Zaxira nusxa yuklab olindi');
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Sozlamalar</h1>
        <p className="mt-1 text-sm text-slate-500">
          Profil, valyuta va zaxira nusxa boshqaruvi.
        </p>
      </div>

      <form
        onSubmit={handleSaveAll}
        className="rounded-xl border border-slate-200 bg-white p-6 space-y-5"
      >
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-700">Sizning ismingiz</span>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-700">Google email</span>
          <input
            type="email"
            disabled
            value={profile.email}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-700">Daftar nomi</span>
          <input
            type="text"
            disabled={!isOwner}
            value={wsName}
            onChange={(e) => setWsName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50 disabled:text-slate-500 focus:border-teal-600 focus:outline-none"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-slate-700">Asosiy valyuta</span>
          <select
            value={selectedCurrency}
            onChange={(e) => setSelectedCurrency(e.target.value as CurrencyCode)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
          >
            <option value="UZS">O‘zbek so‘mi (so‘m)</option>
            <option value="USD">AQSh dollari ($)</option>
          </select>
        </label>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-60 cursor-pointer"
          >
            <Save className="h-4 w-4" aria-hidden="true" />
            {saving ? 'Saqlanmoqda…' : 'Saqlash'}
          </button>
        </div>
      </form>

      <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Zaxira nusxa (JSON)</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Barcha {records.length} ta yozuvni kompyuteringizga saqlab qo‘ying.
          </p>
        </div>
        <button
          type="button"
          onClick={handleBackup}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          Yuklab olish
        </button>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Akkauntdan chiqish</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Barcha ma’lumotlar bulutda xavfsiz saqlanib qoladi.
          </p>
        </div>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-700 hover:bg-red-50 cursor-pointer"
        >
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Chiqish
        </button>
      </div>
    </div>
  );
}
