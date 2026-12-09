'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { ChartOfAccount } from '@/types/database';

interface SearchableAccountSelectProps {
  accounts: ChartOfAccount[];
  value: string;
  onChange: (accountCode: string) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  compact?: boolean;
}

export function SearchableAccountSelect({
  accounts,
  value,
  onChange,
  disabled = false,
  placeholder = 'Pilih Akun COA...',
  className = '',
  compact = false,
}: SearchableAccountSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const selected = useMemo(
    () => accounts.find((a) => a.code === value) || null,
    [accounts, value]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.code.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.account_type.toLowerCase().includes(q)
    );
  }, [accounts, query]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
          setQuery('');
        }}
        className={`w-full ${
          compact ? 'h-8 px-2.5' : 'h-9 px-3'
        } text-left text-xs font-mono bg-white border border-slate-300 rounded-md flex items-center justify-between gap-2 hover:border-slate-400 disabled:bg-slate-100 disabled:text-slate-400`}
      >
        <span className="truncate font-semibold text-gray-900">
          {selected ? `[${selected.code}] ${selected.name}` : placeholder}
        </span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
      </button>

      {open && !disabled && (
        <div className="absolute left-0 right-0 mt-1 z-[110] bg-white border border-slate-300 rounded-lg shadow-xl overflow-hidden min-w-[260px]">
          <div className="p-2 border-b border-slate-100 bg-slate-50 relative">
            <Search className="w-3.5 h-3.5 absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ketik kode (4101) atau nama akun..."
              className="w-full h-8 pl-7 pr-2 text-xs bg-white border border-slate-300 rounded focus:outline-none focus:border-slate-900"
            />
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-50">
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-slate-400">
                Akun tidak ditemukan.
              </div>
            ) : (
              filtered.map((a) => {
                const isSelected = a.code === value;
                return (
                  <button
                    key={a.code}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onChange(a.code);
                    }}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-indigo-50 ${
                      isSelected
                        ? 'bg-indigo-50/80 font-bold text-indigo-800'
                        : 'text-slate-700'
                    }`}
                  >
                    <span className="truncate">
                      <span className="font-mono font-bold mr-1.5">
                        [{a.code}]
                      </span>
                      {a.name}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 flex-shrink-0">
                      {a.account_type}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
