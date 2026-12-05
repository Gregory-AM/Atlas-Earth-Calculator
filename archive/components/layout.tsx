import { Menu, X, Zap } from "lucide-react";
import type { ReactNode } from "react";
import { useLive } from "../lib/live";
import { formatAtto, formatMultiplier } from "../lib/money";
import { NAV_ITEMS, hrefFor, type RouteId } from "../lib/routes";
import { useApp } from "../lib/store";
import { cx } from "./ui";

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  eyebrow?: string;
}) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-subtle">{eyebrow}</p>
        ) : null}
        <h1 className="mt-1 text-[22px] font-normal leading-tight tracking-tight text-fg sm:text-[26px]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1.5 max-w-2xl text-[12.5px] leading-relaxed text-muted">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">{actions}</div>
      ) : null}
    </header>
  );
}

export function Brand() {
  return (
    <a href={hrefFor("dashboard")} className="flex items-center gap-3 px-5 py-5">
      <div className="grid size-8 place-items-center rounded-md bg-fg text-[10px] font-bold tracking-tight text-canvas">
        AE
      </div>
      <div className="leading-tight">
        <p className="text-[13px] font-semibold tracking-tight text-fg">Atlas Earth</p>
        <p className="font-mono text-[8.5px] uppercase tracking-[0.18em] text-subtle">
          Earnings desk
        </p>
      </div>
    </a>
  );
}

function NavLinks({ route, onNavigate }: { route: RouteId; onNavigate?: () => void }) {
  return (
    <nav className="flex flex-col gap-0.5">
      {NAV_ITEMS.map((item) => {
        const active = item.id === route;
        const Icon = item.icon;
        return (
          <a
            key={item.id}
            href={hrefFor(item.id)}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cx(
              "group relative flex items-center gap-2.5 rounded-md px-2.5 py-[7px] text-[12.5px] transition-colors duration-150",
              active
                ? "bg-elevated text-fg"
                : "text-muted hover:bg-elevated/60 hover:text-fg",
            )}
          >
            {active ? (
              <span className="absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-accent" />
            ) : null}
            <Icon
              className={cx("size-4 shrink-0", active ? "text-accent" : "text-subtle group-hover:text-muted")}
              strokeWidth={1.7}
            />
            <span className="truncate">{item.label}</span>
          </a>
        );
      })}
    </nav>
  );
}

export function Sidebar({ route }: { route: RouteId }) {
  const { state, storageError } = useApp();
  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[236px] flex-col border-r border-line bg-surface lg:flex">
      <Brand />
      <div className="flex-1 overflow-y-auto px-3 pb-6 pt-2">
        <p className="px-2.5 pb-2 font-mono text-[9px] uppercase tracking-[0.18em] text-subtle">
          Workspace
        </p>
        <NavLinks route={route} />
      </div>
      <div className="border-t border-line px-5 py-4">
        <div className="flex items-center justify-between">
          <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-subtle">
            {state.settings.currency.code}
          </span>
          <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-subtle">
            <span
              className={cx(
                "size-1.5 rounded-full",
                storageError ? "bg-warn" : "bg-accent",
              )}
            />
            {storageError ? "memory only" : "saved locally"}
          </span>
        </div>
        <p className="mt-2 text-[10px] leading-relaxed text-subtle">
          Estimates based on your saved rates. Not affiliated with Atlas Reality.
        </p>
      </div>
    </aside>
  );
}

export function MobileNav({
  open,
  route,
  onClose,
}: {
  open: boolean;
  route: RouteId;
  onClose: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 lg:hidden">
      <button
        type="button"
        aria-label="Close navigation"
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />
      <div className="absolute inset-y-0 left-0 flex w-[268px] flex-col border-r border-line bg-surface shadow-2xl">
        <div className="flex items-center justify-between">
          <Brand />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
            className="mr-4 grid size-8 place-items-center rounded-md border border-line text-muted"
          >
            <X className="size-4" strokeWidth={1.8} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-3 pb-6">
          <NavLinks route={route} onNavigate={onClose} />
        </div>
      </div>
    </div>
  );
}

export function TopBar({ route, onOpenNav }: { route: RouteId; onOpenNav: () => void }) {
  const { state, earnings } = useApp();
  const { schedule, estimatedBalance } = useLive();
  const current = NAV_ITEMS.find((item) => item.id === route);

  return (
    <div className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenNav}
            aria-label="Open navigation"
            className="grid size-8 place-items-center rounded-md border border-line text-muted transition-colors hover:text-fg lg:hidden"
          >
            <Menu className="size-4" strokeWidth={1.8} />
          </button>
          <span className="truncate text-[12.5px] text-muted">{current?.label}</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden items-baseline gap-2 pr-1 sm:flex">
            <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-subtle">Est. balance</span>
            <span className="font-mono text-[11.5px] tabular-nums text-fg">
              {estimatedBalance !== null ? formatAtto(estimatedBalance, { max: 8 }) : "—"}
            </span>
          </div>
          <a
            href={hrefFor("boost")}
            className="flex items-center gap-2 rounded-md border border-line bg-elevated px-2.5 py-1.5 transition-colors hover:border-line-strong"
          >
            <Zap
              className={cx("size-3.5", state.boost.enabled ? "text-accent" : "text-subtle")}
              strokeWidth={1.8}
            />
            <span className="font-mono text-[11px] tabular-nums text-fg">
              {state.boost.enabled ? formatMultiplier(earnings.multiplier) : "1×"}
            </span>
            <span className="hidden font-mono text-[9px] uppercase tracking-[0.12em] text-subtle sm:inline">
              {state.boost.enabled
                ? schedule.active
                  ? "boost on"
                  : "timer idle"
                : "boost off"}
            </span>
          </a>
        </div>
      </div>
    </div>
  );
}
