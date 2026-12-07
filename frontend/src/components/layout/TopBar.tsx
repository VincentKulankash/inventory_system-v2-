import { List, ShoppingCartSimple, SignOut, UserCircle } from '@phosphor-icons/react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { Button } from '../ui/Button';

const ROUTE_TITLES: Array<{ match: (path: string) => boolean; title: string }> = [
  { match: (p) => p === '/', title: 'Dashboard' },
  { match: (p) => p === '/inventory', title: 'Product Inventory' },
  { match: (p) => p === '/products/new', title: 'Add or Restock Product' },
  { match: (p) => p.startsWith('/products/') && p.endsWith('/edit'), title: 'Edit Product & Variants' },
  { match: (p) => p === '/sales/new', title: 'Record Sale (POS)' },
  { match: (p) => p === '/reports/daily', title: 'Daily Report' },
  { match: (p) => p === '/reports', title: 'Reports & Exports' },
  { match: (p) => p === '/settings', title: 'Settings' },
];

interface TopBarProps {
  onOpenMobileMenu: () => void;
}

export function TopBar({ onOpenMobileMenu }: TopBarProps) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { session, logout } = useAuth();
  const { showToast } = useToast();

  const currentTitle =
    ROUTE_TITLES.find((entry) => entry.match(pathname))?.title ?? 'Inventory System';

  const handleLogout = async () => {
    await logout();
    showToast('Signed out of administrator session.', 'info');
    navigate('/login', { replace: true });
  };

  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-border bg-card px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="rounded-md border border-border p-1.5 text-secondary hover:bg-muted hover:text-foreground lg:hidden"
        >
          <List size={18} aria-hidden="true" />
        </button>
        <h1 className="truncate text-base font-semibold text-foreground sm:text-lg">
          {currentTitle}
        </h1>
      </div>

      <div className="flex items-center gap-2.5">
        {pathname !== '/sales/new' ? (
          <Link
            to="/sales/new"
            className="hidden items-center gap-1.5 rounded-md bg-accent-strong px-3 py-1.5 text-xs font-semibold text-on-accent transition-colors duration-150 hover:bg-emerald-800 sm:inline-flex"
          >
            <ShoppingCartSimple size={15} weight="bold" aria-hidden="true" />
            <span>Record Sale</span>
          </Link>
        ) : null}

        {session ? (
          <div className="hidden items-center gap-1.5 rounded-md border border-border bg-muted/60 px-2.5 py-1 text-xs text-secondary md:flex">
            <UserCircle size={16} aria-hidden="true" className="text-primary" />
            <span className="font-medium text-foreground">{session.displayName}</span>
            <span className="text-muted-foreground">(Simulated)</span>
          </div>
        ) : null}

        <Button
          variant="secondary"
          size="sm"
          onClick={handleLogout}
          aria-label="Sign out"
        >
          <SignOut size={15} aria-hidden="true" />
          <span className="hidden sm:inline">Logout</span>
        </Button>
      </div>
    </header>
  );
}
