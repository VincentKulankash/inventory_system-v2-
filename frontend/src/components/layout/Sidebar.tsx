import {
  CalendarCheck,
  ChartBar,
  GearSix,
  House,
  Package,
  PlusCircle,
  ShoppingCartSimple,
  X,
} from '@phosphor-icons/react';
import type { Icon } from '@phosphor-icons/react';
import { NavLink } from 'react-router-dom';
import { LogoMark } from '../../assets/LogoMark';

interface NavItem {
  to: string;
  label: string;
  icon: Icon;
  end?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: House, end: true },
  { to: '/inventory', label: 'Inventory', icon: Package },
  { to: '/products/new', label: 'Add / Restock', icon: PlusCircle },
  { to: '/sales/new', label: 'Record Sale', icon: ShoppingCartSimple },
  { to: '/reports/daily', label: 'Daily Report', icon: CalendarCheck },
  { to: '/reports', label: 'Reports', icon: ChartBar, end: true },
  { to: '/settings', label: 'Settings', icon: GearSix },
];

interface SidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ mobileOpen, onCloseMobile }: SidebarProps) {
  const navContent = (
    <div className="flex h-full flex-col bg-card text-foreground">
      <div className="flex h-14 items-center justify-between border-b border-border px-4">
        <NavLink
          to="/"
          onClick={onCloseMobile}
          className="flex items-center gap-2.5 rounded-md py-1"
        >
          <LogoMark className="h-7 w-7 shrink-0" />
          <div className="leading-tight">
            <span className="block text-sm font-bold tracking-tight text-foreground">
              Mbogo Inventory
            </span>
            <span className="block text-[11px] font-medium text-muted-foreground">
              POS &amp; Stock Control
            </span>
          </div>
        </NavLink>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground lg:hidden"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Main navigation" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const IconComponent = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onCloseMobile}
              className={({ isActive }) =>
                `flex items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition-colors duration-150 ${
                  isActive
                    ? 'bg-primary text-on-primary'
                    : 'text-secondary hover:bg-muted hover:text-foreground'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <IconComponent
                    size={18}
                    weight={isActive ? 'fill' : 'regular'}
                    aria-hidden="true"
                    className="shrink-0"
                  />
                  <span>{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-border px-4 py-3 text-xs text-muted-foreground">
        <p className="font-medium text-foreground">Version 2 Prototype</p>
        <p className="mt-0.5">Frontend mock data mode</p>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-border bg-card lg:block">
        {navContent}
      </aside>

      {/* Mobile overlay drawer */}
      {mobileOpen ? (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] border-r border-border bg-card">
            {navContent}
          </aside>
        </div>
      ) : null}
    </>
  );
}
