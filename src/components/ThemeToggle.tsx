'use client';
import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { themeWipe } from '@/lib/motion';

// Light/dark switch. The saved choice is applied before paint by the script in
// the root layout; this only flips it and remembers it.
export default function ThemeToggle({ className = 'round-btn', label = false }: { className?: string; label?: boolean }) {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.getAttribute('data-theme') === 'dark');
  }, []);

  function toggle(e: React.MouseEvent<HTMLButtonElement>) {
    const next = dark ? 'light' : 'dark';
    themeWipe(e.currentTarget, () => {
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('icestasy_theme', next); } catch { /* private mode */ }
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'dark' ? '#170F1A' : '#4F1964');
      setDark(next === 'dark');
    });
  }

  return (
    <button type="button" onClick={toggle} className={className} aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}>
      {dark ? <Sun size={18} /> : <Moon size={18} />}
      {label && <span>{dark ? 'Light theme' : 'Dark theme'}</span>}
    </button>
  );
}
