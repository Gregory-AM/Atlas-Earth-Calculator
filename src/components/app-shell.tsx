/**
 * The app shell shared by every tool page: a side navigation on desktop and a bottom tab bar on phones, so the site
 * moves like an installed app instead of a set of web pages. On phones the page's own header names the page, so
 * there is no top bar. The page itself fills the space beside the navigation.
 */
import { Calculator, Coins, Hash, House, Layers, Map as MapIcon, Moon, Sun, Target, Ticket, Trophy } from "lucide-react";
import type { ReactNode } from "react";
import { BUCKS_URL, CALCULATOR_URL, CHALLENGES_URL, KOFI_URL, LADDER_URL, MAP_URL, PLANNER_URL, RATES_URL, SEASON_URL, type Page } from "./home";
import { cx } from "./ui";

type Item = { page: Page; href: string; label: string; short: string; icon: ReactNode; gold?: boolean; tab?: boolean };

const ICON = "size-5 shrink-0";
const HOME: Item = { page: "home", href: "/home/", label: "Home", short: "Home", icon: <House className={ICON} strokeWidth={1.7} />, tab: true };
const ITEMS: Item[] = [
  { page: "calculator", href: CALCULATOR_URL, label: "Rent calculator", short: "Rent", icon: <Calculator className={ICON} strokeWidth={1.7} />, tab: true },
  { page: "bucks", href: BUCKS_URL, label: "Atlas Bucks", short: "Bucks", icon: <Coins className={ICON} strokeWidth={1.7} />, gold: true, tab: true },
  { page: "season", href: SEASON_URL, label: "Season pass", short: "Season", icon: <Trophy className={ICON} strokeWidth={1.7} />, gold: true, tab: true },
  { page: "rates", href: RATES_URL, label: "Rates & tiers", short: "Rates", icon: <Hash className={ICON} strokeWidth={1.7} /> },
  { page: "map", href: MAP_URL, label: "Parcel map", short: "Map", icon: <MapIcon className={ICON} strokeWidth={1.7} />, tab: true },
];

const activeTone = (item: Item) =>
  item.gold
    ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_32%,transparent)]"
    : "bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_32%,transparent)]";

/** The bottom tab bar's active tile: a soft tone square with a thin tone ring, matching the side navigation. */
const navActive = (item: Item) =>
  item.gold
    ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_32%,transparent)] [&>svg]:stroke-[2.1]"
    : "bg-accent-soft text-accent shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-accent)_32%,transparent)] [&>svg]:stroke-[2.1]";

/** The light / dark switch. The side navigation shows it on desktop; each page puts it in its header on phones. */
export function ThemeButton({ dark, onToggleTheme, className }: { dark: boolean; onToggleTheme: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onToggleTheme}
      aria-label="Toggle light or dark theme"
      className={cx(
        "grid size-9 shrink-0 place-items-center rounded-[6px] bg-inset text-muted shadow-[inset_0_0_0_1px_var(--c-line)] transition-colors hover:text-fg hover:shadow-[inset_0_0_0_1px_var(--c-line-strong)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        className,
      )}
    >
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </button>
  );
}

/**
 * The Atlas Bucks calculator and the Goal planner share one navigation entry (Atlas Bucks).
 * This switch sits at the top of both pages and links the two tools together.
 */
export function BucksToolsNav({ current, className }: { current: "bucks" | "planner"; className?: string }) {
  const items = [
    { page: "bucks" as const, href: BUCKS_URL, label: "Atlas Bucks calculator", short: "AB calculator", icon: <Coins className="size-3.5" strokeWidth={1.9} /> },
    { page: "planner" as const, href: PLANNER_URL, label: "Goal planner", short: "Goal planner", icon: <Target className="size-3.5" strokeWidth={1.9} /> },
  ];
  return (
    <nav aria-label="Atlas Bucks tools" className={cx("inline-flex max-w-full rounded-[6px] bg-inset p-1 shadow-[inset_0_0_0_1px_var(--c-line)]", className)}>
      {items.map((item) => {
        const active = item.page === current;
        return (
          <a
            key={item.page}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "inline-flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-[4px] px-3 text-[12px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
              active ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_40%,transparent)]" : "text-muted hover:text-fg",
            )}
          >
            {item.icon}
            <span className="sm:hidden">{item.short}</span>
            <span className="hidden sm:inline">{item.label}</span>
          </a>
        );
      })}
    </nav>
  );
}

/**
 * The Season pass, Reward ladder and Challenges pages share one navigation entry (Season pass).
 * This switch sits at the top of all three pages and links them together.
 */
export function SeasonToolsNav({ current, className }: { current: "season" | "ladder" | "challenges"; className?: string }) {
  const items = [
    { page: "season" as const, href: SEASON_URL, label: "Season pass", short: "Season", icon: <Trophy className="size-3.5" strokeWidth={1.9} /> },
    { page: "ladder" as const, href: LADDER_URL, label: "Reward ladder", short: "Ladder", icon: <Layers className="size-3.5" strokeWidth={1.9} /> },
    { page: "challenges" as const, href: CHALLENGES_URL, label: "Challenges", short: "Challenges", icon: <Ticket className="size-3.5" strokeWidth={1.9} /> },
  ];
  return (
    <nav aria-label="Season pass tools" className={cx("inline-flex max-w-full rounded-[6px] bg-inset p-1 shadow-[inset_0_0_0_1px_var(--c-line)]", className)}>
      {items.map((item) => {
        const active = item.page === current;
        return (
          <a
            key={item.page}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cx(
              "inline-flex h-9 min-w-0 items-center justify-center gap-1.5 rounded-[4px] px-3 text-[12px] font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
              active ? "bg-gold-soft text-gold shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--c-gold)_40%,transparent)]" : "text-muted hover:text-fg",
            )}
          >
            {item.icon}
            <span className="sm:hidden">{item.short}</span>
            <span className="hidden sm:inline">{item.label}</span>
          </a>
        );
      })}
    </nav>
  );
}

/** The profile link is hidden until the profile page is released. */
export function ProfileButton(_props: { active?: boolean; className?: string }) {
  return null;
}

export function AppShell({ page, dark, onToggleTheme, full = false, children }: { page: Page | "legal"; dark: boolean; onToggleTheme: () => void; /** A full-screen page (the map) fills the space between the chrome with no page scroll. */ full?: boolean; children: ReactNode }) {

  return (
    <div className="min-h-screen">
      {/* Desktop: the side navigation. */}
      <aside aria-label="App" className="app-chrome fixed inset-y-0 left-0 z-40 hidden w-[72px] flex-col xl:w-[236px] border-r border-line bg-[color-mix(in_oklab,var(--c-canvas)_55%,var(--c-surface-solid))] lg:flex">
        <a href="/" className="flex h-16 shrink-0 items-center justify-center gap-3 border-b border-line px-0 xl:justify-start xl:px-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40">
          <img src="/favicon.svg" alt="" width={28} height={28} className="size-7" />
          <span className="hidden leading-none xl:block">
            <span className="block text-[13.5px] font-semibold tracking-[-0.025em] text-fg">Atlas Earth</span>
            <span className="mt-1 block font-mono text-[9px] uppercase tracking-[0.2em] text-subtle">Calculator</span>
          </span>
        </a>

        <nav aria-label="Pages" className="flex-1 overflow-y-auto px-3 py-4">
          <p className="hidden px-3 pb-2 font-mono text-[9px] uppercase tracking-[0.18em] text-subtle xl:block">Tools</p>
          <ul className="space-y-1">
            {[HOME, ...ITEMS.slice(0, 3)].map((item) => (
              <NavLink key={item.page} item={item} active={item.page === page} />
            ))}
          </ul>
          <p className="hidden px-3 pb-2 pt-6 font-mono text-[9px] uppercase tracking-[0.18em] text-subtle xl:block">Reference</p>
          <hr aria-hidden className="my-3 border-line xl:hidden" />
          <ul className="space-y-1">
            {ITEMS.slice(3).map((item) => (
              <NavLink key={item.page} item={item} active={item.page === page} />
            ))}
          </ul>
        </nav>

        <div className="shrink-0 space-y-3 border-t border-line p-4">
          <div className="flex items-center justify-center gap-3 xl:justify-between">
            <div className="hidden min-w-0 text-[11.5px] xl:block leading-snug text-subtle">
                            <a href={KOFI_URL} target="_blank" rel="noopener noreferrer" className="transition-colors hover:text-accent">Support</a>
            </div>
            <ThemeButton dark={dark} onToggleTheme={onToggleTheme} />
          </div>
          <p className="hidden text-[10.5px] leading-snug text-subtle xl:block">
            <a href="/privacy/" className="transition-colors hover:text-fg">Privacy</a>
            <span aria-hidden> · </span>
            <a href="/terms/" className="transition-colors hover:text-fg">Terms</a>
            <span className="mt-1 block">Independent. Not affiliated with Atlas Reality.</span>
          </p>
        </div>
      </aside>

      <div
        className={cx(
          full
            ? "relative h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom))] overflow-hidden lg:h-dvh lg:pl-[72px] xl:pl-[236px]"
            : "min-h-screen pb-[calc(90px+env(safe-area-inset-bottom))] pt-[env(safe-area-inset-top)] lg:pb-0 lg:pt-0 lg:pl-[72px] xl:pl-[236px]",
        )}
      >
        {children}
      </div>

      {/* Phones: a floating bottom dock with five tabs. Sits above the safe area and matches the page surfaces. */}
      <nav
        aria-label="Pages"
        className="app-chrome fixed inset-x-3 bottom-[calc(10px+env(safe-area-inset-bottom))] z-50 mx-auto max-w-[440px] lg:hidden"
      >
        <ul
          className={cx(
            "grid h-[64px] grid-cols-5 gap-1 rounded-[12px] border px-2 shadow-[0_18px_40px_-16px_rgba(0,0,0,0.6),inset_0_1px_0_var(--c-edge-top)] backdrop-blur-xl",
            // Over the map the dock needs a firmer surface to read against the tiles.
            page === "map"
              ? "border-line-strong bg-[color-mix(in_oklab,var(--c-surface-solid)_92%,transparent)]"
              : "border-line bg-[color-mix(in_oklab,var(--c-surface-solid)_82%,transparent)]",
          )}
        >
          {[HOME, ...ITEMS].filter((item) => item.tab).map((item) => {
            const active = item.page === page;
            return (
              <li key={item.page} className="min-w-0">
                <a
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className="group flex h-full select-none flex-col items-center justify-center gap-[5px] outline-none transition-transform duration-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/40 active:scale-[0.94]"
                >
                  <span
                    className={cx(
                      "grid h-[30px] w-[46px] place-items-center transition-colors duration-200 [&>svg]:size-[19px]",
                      "rounded-[6px]",
                      active ? navActive(item) : "text-subtle group-hover:text-muted group-active:bg-elevated",
                    )}
                  >
                    {item.icon}
                  </span>
                  <span
                    className={cx(
                      "text-[10.5px] leading-none tracking-[-0.005em] transition-colors duration-200",
                      active ? cx("font-semibold", item.gold ? "text-gold" : "text-accent") : "font-medium text-subtle group-hover:text-muted",
                    )}
                  >
                    {item.short}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}

function NavLink({ item, active }: { item: Item; active: boolean }) {
  return (
    <li>
      <a
        href={item.href}
        title={item.label}
        aria-label={item.label}
        aria-current={active ? "page" : undefined}
        className={cx(
          "flex h-10 items-center justify-center gap-3 rounded-[6px] px-0 text-[13px] xl:justify-start xl:px-3 font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
          active ? activeTone(item) : "text-muted hover:bg-elevated hover:text-fg",
        )}
      >
        {item.icon}
        <span className="hidden xl:inline">{item.label}</span>
      </a>
    </li>
  );
}
