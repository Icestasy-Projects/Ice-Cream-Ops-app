'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { KeyRound, LogOut } from 'lucide-react';

interface UserMenuProps {
  initials: string;
  displayName: string;
  roleLabel: string;
  onSignOut: () => void;
}

// Avatar in the top-right corner. Tapping it opens the person's name and role,
// Change password and Sign out.
export default function UserMenu({ initials, displayName, roleLabel, onSignOut }: UserMenuProps) {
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
        className="avatar avatar-btn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Account menu for ${displayName}`}
      >
        {initials}
      </button>

      {open && (
        <div className="user-dropdown" role="menu">
          <div className="px-3 py-2.5 border-b border-gray-200 mb-1">
            <p className="text-sm font-bold text-gray-900 truncate">{displayName}</p>
            <p className="text-xs text-gray-500">{roleLabel}</p>
          </div>
          <Link href="/change-password" className="menu-item" role="menuitem" onClick={() => setOpen(false)}>
            <KeyRound size={18} /> Change password
          </Link>
          <button type="button" className="menu-item w-full text-red-600" role="menuitem" onClick={onSignOut}>
            <LogOut size={18} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}
