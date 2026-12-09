'use client';

import React, { useMemo, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ListTree,
  Plus,
  Settings2,
  Loader2,
  ExternalLink,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Search,
  Pencil,
  X,
  ChevronsDownUp,
  ChevronsUpDown,
  Archive,
  RotateCcw,
} from 'lucide-react';
import {
  createCoaAccount,
  toggleCoaAccountActive,
  updateAccountMapping,
  updateCoaAccount,
} from '@/app/actions/pro-accounting';
import { AccountMapping, AccountType, ChartOfAccount } from '@/types/database';
import { SearchableAccountSelect } from '@/components/pro/SearchableAccountSelect';
import { ConfirmModal } from '@/components/ui/ConfirmModal';
import { formatRupiah } from '@/lib/utils';

interface CoaMappingClientProps {
  accounts: ChartOfAccount[];
  mappings: AccountMapping[];
  balanceByCode: Record<string, number>;
  canManageFinance: boolean;
}

const TYPE_BADGE: Record<string, string> = {
  Asset: 'bg-blue-50 text-blue-700',
  Liability: 'bg-rose-50 text-rose-700',
  Equity: 'bg-purple-50 text-purple-700',
  Revenue: 'bg-emerald-50 text-emerald-700',
  COGS: 'bg-amber-50 text-amber-800',
  Expense: 'bg-orange-50 text-orange-800',
};

/* Komponen UI Master COA 4-Level & Mapping Akun Otomatis (/pro/accounting/coa). Memanggil Server Actions: createCoaAccount, updateCoaAccount, toggleCoaAccountActive (soft delete), dan updateAccountMapping dari @/app/actions/pro-accounting. */
export function CoaMappingClient({
  accounts,
  mappings,
  balanceByCode,
  canManageFinance,
}: CoaMappingClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [activeTab, setActiveTab] = useState<'coa' | 'mapping'>('coa');
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Accordion expand state (default: Level 1, 2, 3 all expanded)
  const parentCodes = useMemo(
    () =>
      accounts
        .filter((a) => (a.level || 4) < 4 || a.is_postable === false)
        .map((a) => a.code),
    [accounts]
  );
  const [collapsedSet, setCollapsedSet] = useState<Set<string>>(new Set());

  // Modal state (Add or Edit) & Confirm Soft-Delete Modal
  const [modalMode, setModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingAccount, setEditingAccount] = useState<ChartOfAccount | null>(null);
  const [confirmTarget, setConfirmTarget] = useState<ChartOfAccount | null>(null);

  const level1Accounts = accounts.filter((a) => (a.level || a.code.length) === 1);
  const level2Accounts = accounts.filter((a) => (a.level || a.code.length) === 2);
  const level3Parents = accounts.filter(
    (a) => a.level === 3 || (a.code.length === 3 && a.is_postable === false)
  );
  const postableAccounts = accounts.filter(
    (a) => a.is_postable !== false && (a.level === 4 || a.code.length >= 4)
  );

  // Form fields
  const [accountLevel, setAccountLevel] = useState<number>(4);
  const [parentCode, setParentCode] = useState(level3Parents[0]?.code || '110');
  const [accountType, setAccountType] = useState<AccountType>('Asset');
  const [normalBalance, setNormalBalance] = useState<'Debit' | 'Credit'>('Debit');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [isCashBank, setIsCashBank] = useState(false);
  const [isActive, setIsActive] = useState(true);

  const parentOptionsForLevel =
    accountLevel === 2
      ? level1Accounts
      : accountLevel === 3
      ? level2Accounts
      : accountLevel === 4
      ? level3Parents
      : [];

  const handleLevelChange = (nextLv: number) => {
    setAccountLevel(nextLv);
    let nextParent: ChartOfAccount | undefined;
    if (nextLv === 2) nextParent = level1Accounts[0];
    else if (nextLv === 3) nextParent = level2Accounts[0];
    else if (nextLv === 4) nextParent = level3Parents[0];

    setParentCode(nextParent?.code || '');
    if (nextParent) {
      setAccountType(nextParent.account_type);
      setNormalBalance(nextParent.normal_balance);
    }
    if (nextLv < 4) setIsCashBank(false);
  };

  const handleParentSelect = (nextParentCode: string) => {
    setParentCode(nextParentCode);
    const match = accounts.find((a) => a.code === nextParentCode);
    if (match) {
      setAccountType(match.account_type);
      setNormalBalance(match.normal_balance);
    }
  };

  const toggleNode = (nodeCode: string) => {
    setCollapsedSet((prev) => {
      const next = new Set(prev);
      if (next.has(nodeCode)) next.delete(nodeCode);
      else next.add(nodeCode);
      return next;
    });
  };

  const expandAll = () => setCollapsedSet(new Set());
  const collapseAll = () => setCollapsedSet(new Set(parentCodes));

  const openAddModal = (defaultParent?: string, defaultLevel = 4) => {
    setErrorMsg(null);
    setModalMode('add');
    setEditingAccount(null);
    setAccountLevel(defaultLevel);
    let resolvedParent = defaultParent || '';
    if (!resolvedParent) {
      if (defaultLevel === 2) resolvedParent = level1Accounts[0]?.code || '';
      else if (defaultLevel === 3) resolvedParent = level2Accounts[0]?.code || '';
      else if (defaultLevel === 4) resolvedParent = level3Parents[0]?.code || '110';
    }
    setParentCode(resolvedParent);
    const parentObj = accounts.find((a) => a.code === resolvedParent);
    setAccountType(parentObj?.account_type || 'Asset');
    setNormalBalance(parentObj?.normal_balance || 'Debit');
    setCode('');
    setName('');
    setIsCashBank(defaultLevel === 4 && resolvedParent === '110');
    setIsActive(true);
  };

  const openEditModal = (acc: ChartOfAccount) => {
    setErrorMsg(null);
    setModalMode('edit');
    setEditingAccount(acc);
    setParentCode(acc.parent_code || '');
    setCode(acc.code);
    setName(acc.name);
    setAccountType(acc.account_type);
    setNormalBalance(acc.normal_balance);
    setIsCashBank(acc.is_cash_bank);
    setIsActive(acc.is_active);
  };

  const handleSoftDeleteToggle = (acc: ChartOfAccount) => {
    setConfirmTarget(acc);
  };

  const executeSoftDeleteToggle = () => {
    if (!confirmTarget) return;
    const acc = confirmTarget;
    const nextActive = !acc.is_active;
    setErrorMsg(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await toggleCoaAccountActive(acc.id, nextActive);
      setConfirmTarget(null);
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal mengubah status akun.');
        return;
      }
      setSuccessMsg(
        nextActive
          ? `Akun [${acc.code}] berhasil dipulihkan.`
          : `Akun [${acc.code}] berhasil diarsipkan (soft delete).`
      );
      router.refresh();
    });
  };

  const handleSaveModal = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    startTransition(async () => {
      if (modalMode === 'add') {
        const res = await createCoaAccount({
          level: accountLevel,
          parent_code: accountLevel === 1 ? null : parentCode,
          code,
          name,
          account_type: accountType,
          normal_balance: normalBalance,
          is_cash_bank: accountLevel === 4 ? isCashBank : false,
        });
        if (!res.ok) {
          setErrorMsg(res.error || 'Gagal menambah akun COA.');
          return;
        }
        setModalMode(null);
        setSuccessMsg(`Akun [${code}] ${name} berhasil ditambahkan ke Master COA.`);
        router.refresh();
      } else if (modalMode === 'edit' && editingAccount) {
        const res = await updateCoaAccount(editingAccount.id, {
          name,
          normal_balance: normalBalance,
          is_cash_bank: isCashBank,
          is_active: isActive,
        });
        if (!res.ok) {
          setErrorMsg(res.error || 'Gagal memperbarui akun COA.');
          return;
        }
        setModalMode(null);
        setSuccessMsg(`Akun [${editingAccount.code}] berhasil diperbarui.`);
        router.refresh();
      }
    });
  };

  const handleMappingChange = (mappingKey: string, nextAccountCode: string) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    startTransition(async () => {
      const res = await updateAccountMapping(mappingKey, nextAccountCode);
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal menyimpan mapping akun.');
        return;
      }
      setSuccessMsg(`Mapping "${mappingKey}" diperbarui ke akun ${nextAccountCode}.`);
      router.refresh();
    });
  };

  // Build parent map for ancestor visibility check
  const parentOf = useMemo(() => {
    const m: Record<string, string | null> = {};
    for (const a of accounts) m[a.code] = a.parent_code || null;
    return m;
  }, [accounts]);

  const hasChildren = useMemo(() => {
    const set = new Set<string>();
    for (const a of accounts) {
      if (a.parent_code) set.add(a.parent_code);
    }
    return set;
  }, [accounts]);

  const visibleAccounts = useMemo(() => {
    const base = showArchived ? accounts : accounts.filter((a) => a.is_active);
    const q = search.trim().toLowerCase();
    if (q) {
      return base.filter(
        (a) =>
          a.code.toLowerCase().includes(q) || a.name.toLowerCase().includes(q)
      );
    }
    return base.filter((a) => {
      let p = parentOf[a.code];
      let guard = 0;
      while (p && guard < 5) {
        if (collapsedSet.has(p)) return false;
        p = parentOf[p];
        guard++;
      }
      return true;
    });
  }, [accounts, search, collapsedSet, parentOf, showArchived]);

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <ListTree className="w-4 h-4 text-amber-600" />
            <h1 className="text-base font-extrabold text-gray-900">
              Master COA 4-Level &amp; Setting Mapping Akun
            </h1>
            <span className="px-2 py-0.5 rounded bg-slate-900 text-amber-400 text-[10px] font-extrabold">
              AKUNTANSI PRO
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Klik tanda panah per level untuk buka/tutup hierarki COA, lihat saldo berjalan tiap akun, atau tambah/edit akun lewat modal.
          </p>
        </div>

        {canManageFinance && activeTab === 'coa' && (
          <button
            type="button"
            onClick={() => openAddModal()}
            className="h-9 px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5 self-start shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Tambah Akun COA
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('coa')}
            className={`px-3 h-8 rounded-md text-xs font-bold inline-flex items-center gap-1.5 ${
              activeTab === 'coa'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <ListTree className="w-3.5 h-3.5" />
            Master COA 4-Level ({accounts.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mapping')}
            className={`px-3 h-8 rounded-md text-xs font-bold inline-flex items-center gap-1.5 ${
              activeTab === 'mapping'
                ? 'bg-slate-900 text-white'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            Mapping Akun Otomatis ({mappings.length})
          </button>
        </div>

        {activeTab === 'coa' && (
          <div className="flex items-center gap-2 flex-wrap">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode / nama akun..."
                className="h-8 pl-8 pr-3 text-xs border border-slate-300 rounded-md w-48 sm:w-56 bg-white"
              />
            </div>
            <button
              type="button"
              onClick={expandAll}
              className="h-8 px-2.5 rounded-md bg-white hover:bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1"
            >
              <ChevronsUpDown className="w-3.5 h-3.5" />
              Buka Semua
            </button>
            <button
              type="button"
              onClick={collapseAll}
              className="h-8 px-2.5 rounded-md bg-white hover:bg-slate-50 border border-slate-200 text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1"
            >
              <ChevronsDownUp className="w-3.5 h-3.5" />
              Tutup Semua
            </button>
            <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 px-2 h-8 rounded-md bg-white border border-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Arsip</span>
            </label>
          </div>
        )}
      </div>

      {errorMsg && !modalMode && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* TAB 1: FULL-WIDTH ACCORDION MASTER COA */}
      {activeTab === 'coa' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-900 text-white">
                <tr>
                  <th className="px-3 py-2.5 text-left font-bold w-32">Kode Akun</th>
                  <th className="px-3 py-2.5 text-left font-bold">Nama Akun (Hierarki 4-Level)</th>
                  <th className="px-3 py-2.5 text-center font-bold w-16">Level</th>
                  <th className="px-3 py-2.5 text-left font-bold w-24">Tipe</th>
                  <th className="px-3 py-2.5 text-center font-bold w-20">Status</th>
                  <th className="px-3 py-2.5 text-right font-bold w-40">Saldo Aktif</th>
                  <th className="px-3 py-2.5 text-right font-bold w-32">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleAccounts.map((a) => {
                  const lv = a.level || (a.code.length >= 4 ? 4 : a.code.length);
                  const isParent = hasChildren.has(a.code) || lv < 4;
                  const isCollapsed = collapsedSet.has(a.code);
                  const bal = balanceByCode[a.code] || 0;

                  const padLeft =
                    lv === 1
                      ? 'pl-0'
                      : lv === 2
                      ? 'pl-4'
                      : lv === 3
                      ? 'pl-8'
                      : 'pl-14';

                  return (
                    <tr
                      key={a.id}
                      className={
                        lv === 1
                          ? 'bg-slate-100/90 font-extrabold'
                          : lv === 2
                          ? 'bg-slate-50/80 font-bold'
                          : lv === 3
                          ? 'bg-white font-semibold hover:bg-slate-50'
                          : 'bg-white hover:bg-indigo-50/40'
                      }
                    >
                      <td className="px-3 py-2 font-mono font-bold text-slate-800 whitespace-nowrap">
                        {a.code}
                      </td>
                      <td className="px-3 py-2">
                        <div className={`flex items-center gap-1.5 ${padLeft}`}>
                          {isParent ? (
                            <button
                              type="button"
                              onClick={() => toggleNode(a.code)}
                              className="p-0.5 rounded hover:bg-slate-200 text-slate-600"
                              aria-label="Toggle sub-akun"
                            >
                              {isCollapsed ? (
                                <ChevronRight className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronDown className="w-3.5 h-3.5" />
                              )}
                            </button>
                          ) : (
                            <span className="w-4 inline-block" />
                          )}
                          <span
                            className={
                              lv === 1
                                ? 'text-gray-950 uppercase tracking-wide'
                                : lv <= 3
                                ? 'text-slate-800'
                                : 'text-slate-700 font-medium'
                            }
                          >
                            {a.name}
                          </span>
                          {a.is_cash_bank && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[9px] font-bold">
                              KAS/BANK
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2 text-center font-mono text-[10px] text-slate-500">
                        Lv {lv}
                      </td>
                      <td className="px-3 py-2">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            TYPE_BADGE[a.account_type] || 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {a.account_type}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            a.is_active
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-slate-200 text-slate-500'
                          }`}
                        >
                          {a.is_active ? 'Aktif' : 'Nonaktif'}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                        <span
                          className={
                            bal > 0
                              ? 'font-bold text-emerald-700'
                              : bal < 0
                              ? 'font-bold text-rose-700'
                              : 'text-slate-400'
                          }
                        >
                          {bal !== 0 ? formatRupiah(bal) : 'Rp 0'}
                        </span>
                        <span className="block text-[9px] text-slate-400 font-sans">
                          {a.normal_balance}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {lv < 4 && canManageFinance && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditModal(a)}
                                title="Edit Nama Akun"
                                className="p-1 rounded hover:bg-slate-200/70 text-slate-600"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openAddModal(a.code, lv + 1)}
                                title={`Tambah akun Level ${lv + 1} di bawah ${a.name}`}
                                className="px-1.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-bold inline-flex items-center gap-0.5"
                              >
                                <Plus className="w-3 h-3" />
                                Lv {lv + 1}
                              </button>
                            </>
                          )}
                          {lv === 4 && (
                            <>
                              {canManageFinance && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(a)}
                                    title="Edit Akun"
                                    className="p-1 rounded hover:bg-slate-100 text-slate-600"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleSoftDeleteToggle(a)}
                                    title={
                                      a.is_active
                                        ? 'Arsipkan (Soft Delete)'
                                        : 'Pulihkan Akun'
                                    }
                                    className={`p-1 rounded ${
                                      a.is_active
                                        ? 'hover:bg-rose-50 text-rose-600'
                                        : 'hover:bg-emerald-50 text-emerald-600'
                                    }`}
                                  >
                                    {a.is_active ? (
                                      <Archive className="w-3.5 h-3.5" />
                                    ) : (
                                      <RotateCcw className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </>
                              )}
                              <Link
                                href={`/pro/accounting/ledger?tab=ledger&account=${encodeURIComponent(a.code)}`}
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-[10px] font-bold text-indigo-700"
                              >
                                Mutasi
                                <ExternalLink className="w-3 h-3" />
                              </Link>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: MAPPING AKUN OTOMATIS */}
      {activeTab === 'mapping' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200">
            <div className="text-xs font-bold text-gray-900">
              Pemetaan Akun Otomatis (Auto-Posting Jurnal Operasional → GL)
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Saat staf membuat STT, mencatat pelunasan Invoice, atau Finance menyetujui HPP Manifest, sistem otomatis menjurnal ke akun Level 4 di bawah ini.
            </p>
          </div>
          <div className="divide-y divide-slate-100">
            {mappings.map((m) => {
              const isCreditSide =
                m.mapping_key.includes('credit') ||
                m.mapping_key.includes('revenue');
              return (
                <div
                  key={m.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase ${
                          isCreditSide
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {isCreditSide ? 'KREDIT' : 'DEBIT'}
                      </span>
                      <span className="text-xs font-bold text-gray-900">
                        {m.label}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                      key: {m.mapping_key}
                    </div>
                  </div>
                  <SearchableAccountSelect
                    accounts={postableAccounts.filter((a) => a.is_active)}
                    value={m.account_code}
                    disabled={!canManageFinance || isPending}
                    onChange={(nextCode) =>
                      handleMappingChange(m.mapping_key, nextCode)
                    }
                    compact
                    className="sm:w-80 flex-shrink-0"
                  />
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL POPUP CRUD COA (Portaled to document.body) */}
      {modalMode &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-[1px]"
            onClick={() => !isPending && setModalMode(null)}
          >
            <div
              className="w-full max-w-md bg-white border border-slate-200 rounded-lg shadow-xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-3.5 bg-slate-900 text-white flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <ListTree className="w-4 h-4 text-amber-400" />
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                    {modalMode === 'add'
                      ? `Tambah Akun COA (Level ${accountLevel})`
                      : `Edit Akun [${editingAccount?.code}]`}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  disabled={isPending}
                  className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSaveModal} className="p-5 space-y-3.5 text-xs">
                {modalMode === 'add' && (
                  <>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Pilih Level Akun *
                      </label>
                      <select
                        value={accountLevel}
                        onChange={(e) => handleLevelChange(Number(e.target.value))}
                        className="w-full h-9 px-2.5 text-xs bg-white border border-slate-300 rounded-md font-semibold"
                      >
                        <option value={1}>Level 1 — Kepala Akun (Header Utama)</option>
                        <option value={2}>Level 2 — Kelompok Akun (Sub-Header)</option>
                        <option value={3}>Level 3 — Sub-Kelompok Akun</option>
                        <option value={4}>Level 4 — Akun Transaksi (Posting Jurnal)</option>
                      </select>
                    </div>

                    {accountLevel === 1 ? (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Tipe Akun *
                          </label>
                          <select
                            value={accountType}
                            onChange={(e) => {
                              const t = e.target.value as AccountType;
                              setAccountType(t);
                              setNormalBalance(
                                t === 'Asset' || t === 'COGS' || t === 'Expense'
                                  ? 'Debit'
                                  : 'Credit'
                              );
                            }}
                            className="w-full h-9 px-2 text-xs bg-white border border-slate-300 rounded-md"
                          >
                            <option value="Asset">Asset</option>
                            <option value="Liability">Liability</option>
                            <option value="Equity">Equity</option>
                            <option value="Revenue">Revenue</option>
                            <option value="COGS">COGS (HPP)</option>
                            <option value="Expense">Expense (Beban)</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Saldo Normal
                          </label>
                          <select
                            value={normalBalance}
                            onChange={(e) =>
                              setNormalBalance(e.target.value as 'Debit' | 'Credit')
                            }
                            className="w-full h-9 px-2 text-xs bg-white border border-slate-300 rounded-md"
                          >
                            <option value="Debit">Debit</option>
                            <option value="Credit">Credit</option>
                          </select>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Induk Level {accountLevel - 1} *
                          </label>
                          <SearchableAccountSelect
                            accounts={parentOptionsForLevel}
                            value={parentCode}
                            onChange={handleParentSelect}
                            placeholder={`Pilih Induk Level ${accountLevel - 1}...`}
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Tipe Akun (Ikut Induk)
                            </label>
                            <input
                              type="text"
                              readOnly
                              value={accountType}
                              className="w-full h-9 px-2.5 text-xs bg-slate-100 border border-slate-200 rounded-md text-slate-600 font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                              Posisi Saldo Normal
                            </label>
                            <select
                              value={normalBalance}
                              onChange={(e) =>
                                setNormalBalance(
                                  e.target.value as 'Debit' | 'Credit'
                                )
                              }
                              className="w-full h-9 px-2 text-xs bg-white border border-slate-300 rounded-md font-semibold"
                            >
                              <option value="Debit">Debit</option>
                              <option value="Credit">Credit (Kredit)</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Kode Akun Baru *
                      </label>
                      <input
                        type="text"
                        required
                        value={code}
                        onChange={(e) => setCode(e.target.value)}
                        placeholder={
                          accountLevel === 1
                            ? 'Contoh: 7'
                            : accountLevel === 2
                            ? 'Contoh: 12 (Aset Tetap)'
                            : accountLevel === 3
                            ? 'Contoh: 121 (Kendaraan & Truk)'
                            : 'Contoh: 1103 atau 6106'
                        }
                        className="w-full h-9 px-2.5 text-xs font-mono border border-slate-300 rounded-md"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Nama Akun *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Misal: Bank BCA PT. DST"
                    className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-md"
                  />
                </div>

                {(modalMode === 'edit'
                  ? (editingAccount?.level || 4) === 4
                  : accountLevel === 4) && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={isCashBank}
                      onChange={(e) => setIsCashBank(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Termasuk Akun Kas / Bank (masuk Arus Kas)</span>
                  </label>
                )}

                {modalMode === 'edit' && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isActive}
                      onChange={(e) => setIsActive(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>Status Akun Aktif (dapat dipakai transaksi baru)</span>
                  </label>
                )}

                {errorMsg && (
                  <div className="p-2.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[11px]">
                    {errorMsg}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setModalMode(null)}
                    disabled={isPending}
                    className="h-8 px-3 rounded-md bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-bold"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={isPending}
                    className="h-8 px-4 rounded-md bg-slate-900 hover:bg-slate-800 text-amber-400 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    {isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    {modalMode === 'add' ? 'Simpan Akun Baru' : 'Simpan Perubahan'}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}

      <ConfirmModal
        open={Boolean(confirmTarget)}
        title={
          confirmTarget?.is_active
            ? `Arsipkan Akun [${confirmTarget.code}] ${confirmTarget.name}?`
            : `Pulihkan Akun [${confirmTarget?.code}] ${confirmTarget?.name}?`
        }
        description={
          confirmTarget?.is_active
            ? 'Akun akan disembunyikan dari daftar aktif (soft delete). Riwayat jurnal tetap aman dan akun dapat dipulihkan kapan saja melalui filter Arsip.'
            : 'Akun akan diaktifkan kembali dan dapat digunakan untuk pencatatan transaksi baru.'
        }
        confirmLabel={
          confirmTarget?.is_active ? 'Ya, Arsipkan (Soft Delete)' : 'Ya, Pulihkan Akun'
        }
        variant={confirmTarget?.is_active ? 'danger' : 'primary'}
        loading={isPending}
        onConfirm={executeSoftDeleteToggle}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  );
}
