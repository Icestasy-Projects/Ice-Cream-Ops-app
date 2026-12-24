'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase';
import { useUser } from '@/hooks/useUser';
import { useRole } from '@/hooks/useRole';
import { getNavItemsForRole, ROLE_LABELS } from '@/lib/roles';
import { Home, Package, Beaker, ArrowRight, Box, Truck, LogOut, KeyRound, Menu, X, ChevronDown, Plus, Users, FlaskConical, IceCream, ClipboardList, Link2, GitMerge, Trash2, DollarSign, AlertTriangle, QrCode, Warehouse, Layers, ChevronsLeft } from 'lucide-react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import UserMenu from '@/components/UserMenu';
import ThemeToggle from '@/components/ThemeToggle';

const ICON_MAP: Record<string, React.ElementType> = {
  '/receive': Package,
  '/make-prep': Beaker,
  '/transfer': ArrowRight,
  '/make-tubs': Box,
  '/dispatch': Truck,
  '/dashboards/raw-materials': Warehouse,
  '/dashboards/prep': Layers,
  '/dashboards/finished-goods': IceCream,
  '/admin/flavours': FlaskConical,
  '/admin/rm-items': Package,
  '/admin/users': Users,
  '/dashboards/weekly-audit': ClipboardList,
  '/admin/sku-alignment': Link2,
  '/admin/flavour-alignment': GitMerge,
  '/admin/cleanup': Trash2,
  '/admin/opening-stock': Package,
  '/admin/cost-sheet': DollarSign,
  '/kitchen/daily-rm': ClipboardList,
  '/admin/rm-variances': AlertTriangle,
  '/formulations': FlaskConical,
  '/scan': QrCode,
};

// Phone bottom bar: Home, the first three of these the role can open, and Menu.
const BAR_PRIORITY = ['/make-tubs', '/dispatch', '/dashboards/finished-goods', '/receive', '/make-prep', '/transfer', '/dashboards/raw-materials'];
const BAR_LABEL: Record<string, string> = {
  '/make-tubs': 'Production', '/dispatch': 'Dispatch', '/dashboards/finished-goods': 'FG Stock',
  '/receive': 'Receive', '/make-prep': 'Make Mix', '/transfer': 'Transfer', '/dashboards/raw-materials': 'RM Stock',
};

export default function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const { displayName } = useUser();
  const { role } = useRole();
  const supabase = createClient();
  const [sheetOpen, setSheetOpen] = useState(false);
  // Groups start folded; the ones a person opens are remembered in this browser.
  const [openGroups, setOpenGroups] = useState<string[]>([]);
  useEffect(() => {
    try { setOpenGroups(JSON.parse(localStorage.getItem('ops_nav_open') || '[]')); } catch { /* ignore */ }
  }, []);
  // The whole rail can shrink to icons; the choice is remembered in this browser.
  const [railCollapsed, setRailCollapsed] = useState(false);
  useEffect(() => { setRailCollapsed(document.documentElement.classList.contains('nav-collapsed')); }, []);
  const toggleRail = () => {
    const next = document.documentElement.classList.toggle('nav-collapsed');
    setRailCollapsed(next);
    try { localStorage.setItem('ops_nav', next ? 'collapsed' : 'open'); } catch { /* ignore */ }
  };
  const isCollapsed = (g: string) => !openGroups.includes(g);
  const toggleGroup = (g: string) => {
    setOpenGroups(prev => {
      const next = prev.includes(g) ? prev.filter(x => x !== g) : [...prev, g];
      try { localStorage.setItem('ops_nav_open', JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const navItems = getNavItemsForRole(role);

  const groups: Record<string, typeof navItems> = {};
  for (const item of navItems) {
    if (!groups[item.group]) groups[item.group] = [];
    groups[item.group].push(item);
  }

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.push('/login');
  };

  const initials = displayName
    ? displayName.split(' ').map((n: string) => n[0]).join('').slice(0, 2).toUpperCase()
    : '?';

  // Close the phone menu whenever the page changes.
  useEffect(() => { setSheetOpen(false); }, [pathname]);

  const barItems = BAR_PRIORITY
    .map(href => navItems.find(i => i.href === href))
    .filter((i): i is (typeof navItems)[number] => !!i)
    .slice(0, 3);

  // The one action people reach for most, shown as a white pill under Home.
  const mainAction = ['/make-tubs', '/receive'].find(h => navItems.some(i => i.href === h));

  return (
    <>
      {/* Desktop: left rail */}
      <aside className="rail" aria-label="Main navigation">
        <Link href="/dashboard" className="rail-brand" aria-label="Icestasy Ops home">
          <span className="rail-logo"><img src="/logo1.png" alt="Icestasy Projects" /></span>
          <span className="rail-brand-label">Ops portal</span>
        </Link>

        <nav className="flex flex-col gap-1">
          <Link href="/dashboard" title="Home" className={cn('rail-link', pathname === '/dashboard' && 'active')}>
            <Home size={20} /> Home
          </Link>
          {mainAction && (
            <Link href={mainAction} title={BAR_LABEL[mainAction]} className="rail-cta">
              <Plus size={18} strokeWidth={2.6} /> {BAR_LABEL[mainAction]}
            </Link>
          )}
          {Object.entries(groups).map(([group, items]) => (
            <div key={group}>
              <button
                type="button"
                className={cn('rail-group', isCollapsed(group) && items.some(i => i.href === pathname) && 'has-active')}
                onClick={() => toggleGroup(group)}
                aria-expanded={!isCollapsed(group)}
              >
                {group}
                <ChevronDown size={14} className={cn('chev', isCollapsed(group) && 'closed')} />
              </button>
              <div className={cn('fold', isCollapsed(group) && 'closed')}>
                <div className="fold-inner">
                  {items.map(({ href, label }) => {
                    const Icon = ICON_MAP[href] || Box;
                    return (
                      <Link key={href} href={href} title={label} className={cn('rail-link', pathname === href && 'active')} tabIndex={isCollapsed(group) && !railCollapsed ? -1 : undefined}>
                        <Icon size={20} /> {label}
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </nav>

        <button type="button" className="rail-toggle" onClick={toggleRail} title={railCollapsed ? 'Expand the menu' : 'Collapse the menu'} aria-label={railCollapsed ? 'Expand the menu' : 'Collapse the menu'} aria-expanded={!railCollapsed}>
          <ChevronsLeft size={19} /> Collapse
        </button>
      </aside>

      {/* Desktop: top bar with theme switch and account menu */}
      <div className="deskbar">
        <ThemeToggle />
        <UserMenu initials={initials} displayName={displayName} roleLabel={role ? ROLE_LABELS[role] : ''} onSignOut={handleSignOut} />
      </div>

      {/* Phone: slim top bar + bottom tab bar */}
      <header className="topbar">
        <Link href="/dashboard" className="topbar-brand">
          <img src="/logo1.jpeg" alt="" />
          <strong>Icestasy Ops</strong>
        </Link>
        <ThemeToggle />
        <UserMenu initials={initials} displayName={displayName} roleLabel={role ? ROLE_LABELS[role] : ''} onSignOut={handleSignOut} />
      </header>

      <nav className="tabbar" aria-label="Quick navigation">
        <Link href="/dashboard" className={cn('tab', pathname === '/dashboard' && 'active')}>
          <Home size={21} /><span>Home</span>
        </Link>
        {barItems.map(({ href }) => {
          const Icon = ICON_MAP[href] || Box;
          return (
            <Link key={href} href={href} className={cn('tab', pathname === href && 'active')}>
              <Icon size={21} /><span>{BAR_LABEL[href]}</span>
            </Link>
          );
        })}
        <button type="button" className={cn('tab', sheetOpen && 'active')} onClick={() => setSheetOpen(true)}>
          <Menu size={21} /><span>Menu</span>
        </button>
      </nav>

      {sheetOpen && (
        <>
          <div className="sheet-backdrop" onClick={() => setSheetOpen(false)} />
          <div className="sheet" role="dialog" aria-label="Menu">
            <div className="sheet-grip" />
            <div className="flex items-center gap-3 px-2 pb-2">
              <span className="avatar">{initials}</span>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-gray-900 truncate">{displayName}</p>
                <p className="text-xs text-gray-500">{role ? ROLE_LABELS[role] : ''}</p>
              </div>
              <button type="button" className="round-btn" onClick={() => setSheetOpen(false)} aria-label="Close menu"><X size={18} /></button>
            </div>

            <Link href="/dashboard" className={cn('sheet-link', pathname === '/dashboard' && 'active')}>
              <Home size={20} /> Home
            </Link>
            {Object.entries(groups).map(([group, items]) => (
              <div key={group}>
                <button
                  type="button"
                  className={cn('sheet-group', isCollapsed(group) && items.some(i => i.href === pathname) && 'has-active')}
                  onClick={() => toggleGroup(group)}
                  aria-expanded={!isCollapsed(group)}
                >
                  {group}
                  <ChevronDown size={14} className={cn('chev', isCollapsed(group) && 'closed')} />
                </button>
                <div className={cn('fold', isCollapsed(group) && 'closed')}>
                  <div className="fold-inner">
                    {items.map(({ href, label }) => {
                      const Icon = ICON_MAP[href] || Box;
                      return (
                        <Link key={href} href={href} className={cn('sheet-link', pathname === href && 'active')} tabIndex={isCollapsed(group) ? -1 : undefined}>
                          <Icon size={20} /> {label}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
            <Link href="/change-password" className="sheet-link mt-3">
              <KeyRound size={20} /> Change password
            </Link>
            <button type="button" onClick={handleSignOut} className="sheet-link w-full text-red-600">
              <LogOut size={20} /> Sign out
            </button>
          </div>
        </>
      )}
    </>
  );
}
