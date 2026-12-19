/** Page list for the player dashboard. */
import { Award, Coins, Gamepad2, Layers, LayoutDashboard, LineChart, Settings2, Sparkles, Table2, Target, TrendingUp, Zap, type LucideIcon } from "lucide-react";

export type PageId = "overview" | "portfolio" | "earnings" | "boost" | "passport" | "bucks" | "minigames" | "goals" | "insights" | "growth" | "sheet" | "settings";

export const PAGE_IDS: PageId[] = ["overview", "portfolio", "earnings", "boost", "passport", "bucks", "minigames", "goals", "insights", "growth", "sheet", "settings"];

export type PageGroup = "account" | "income" | "plan" | "manage";

export const PAGE_GROUPS: { id: PageGroup; label: string }[] = [
  { id: "account", label: "Account" },
  { id: "income", label: "Income" },
  { id: "plan", label: "Plan" },
  { id: "manage", label: "Manage" },
];

export interface PageMeta {
  id: PageId;
  label: string;
  subtitle: string;
  group: PageGroup;
  icon: LucideIcon;
}

export const PAGE_META: PageMeta[] = [
  { id: "overview", label: "Overview", subtitle: "Your rent, portfolio and progress at a glance.", group: "account", icon: LayoutDashboard },
  { id: "portfolio", label: "Portfolio", subtitle: "Parcels, rarity and the rent each rarity brings in.", group: "account", icon: Layers },
  { id: "earnings", label: "Earnings", subtitle: "Rent rates, history, projections and a what-if calculator.", group: "account", icon: LineChart },
  { id: "boost", label: "Boost", subtitle: "Boost multiplier, uptime, logged boost days and missed rent.", group: "income", icon: Zap },
  { id: "passport", label: "Passport", subtitle: "Badges, tiers and the rent bonus they add.", group: "income", icon: Award },
  { id: "bucks", label: "Atlas Bucks", subtitle: "Balance, transactions and where your Atlas Bucks come from.", group: "income", icon: Coins },
  { id: "minigames", label: "Minigames", subtitle: "Which games earn Atlas Bucks and which cost.", group: "income", icon: Gamepad2 },
  { id: "goals", label: "Goals & milestones", subtitle: "Targets you set and when you are on track to reach them.", group: "plan", icon: Target },
  { id: "insights", label: "Insights", subtitle: "Trends, alerts and the next milestone in each area.", group: "plan", icon: Sparkles },
  { id: "growth", label: "History & data", subtitle: "ROI, break-even, snapshots, exports and the event ledger.", group: "manage", icon: TrendingUp },
  { id: "sheet", label: "Daily sheet", subtitle: "Row-by-row check-ins, saved to your account.", group: "manage", icon: Table2 },
  { id: "settings", label: "Settings", subtitle: "Profile, appearance, notifications, privacy and account.", group: "manage", icon: Settings2 },
];

export function pageFromHash(hash: string): PageId {
  const clean = hash.replace(/^#\/?/, "");
  return (PAGE_IDS as string[]).includes(clean) ? (clean as PageId) : "overview";
}
