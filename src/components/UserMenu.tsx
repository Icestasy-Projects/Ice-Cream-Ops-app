'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, KeyRound, LogOut } from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';
import { cn } from '@/lib/utils';

interface UserMenuProps {
  initials: string;
  displayName: string;
  roleLabel: string;
  onSignOut: () => void;
  // Phones show only the avatar; the name returns from sm up.
  compact?: boolean;
}

// Name chip in the top-right corner. Tapping it opens Change password,
// theme and Sign out.
export default function UserMenu({ initials, displayName, roleLabel, onSignOut, compact }: UserMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="user-chip"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <span className="avatar">{initials}</span>
        <span className={cn('min-w-0 text-left leading-tight', compact && 'hidden sm:block')}>
          <span className="block truncate text-sm font-bold text-gray-900 max-w-[160px]">{displayName}</span>
          <span className="block text-[11.5px] text-gray-500 font-semibold">{roleLabel}</span>
        </span>
        <ChevronDown size={16} className={cn('text-gray-500 transition-transform', open && 'rotate-180', compact && 'hidden sm:block')} />
      </button>

      {open && (
        <div className="user-dropdown" role="menu">
          <div className="px-3 py-2.5 border-b border-gray-200 mb-1 sm:hidden">
            <p className="text-sm font-bold text-gray-900 truncate">{displayName}</p>
            <p className="text-xs text-gray-500">{roleLabel}</p>
          </div>
          <Link href="/change-password" className="menu-item" role="menuitem" onClick={() => setOpen(false)}>
            <KeyRound size={18} /> Change password
          </Link>
          <ThemeToggle className="menu-item w-full" label />
          <button type="button" className="menu-item w-full text-red-600" role="menuitem" onClick={onSignOut}>
            <LogOut size={18} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
