import { Calculator, Coins, History, LayoutGrid, Landmark, Map, Settings2, TrendingUp, Zap } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";

export type RouteId =
  | "dashboard"
  | "portfolio"
  | "earnings"
  | "tracker"
  | "boost"
  | "history"
  | "projections"
  | "bucks"
  | "settings";

export interface NavItem {
  id: RouteId;
  label: string;
  description: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  {
    id: "dashboard",
    label: "Dashboard",
    description: "Portfolio overview, live rates and progress",
    icon: LayoutGrid,
  },
  {
    id: "portfolio",
    label: "My Portfolio",
    description: "Parcel counts by rarity and base rent",
    icon: Map,
  },
  {
    id: "earnings",
    label: "Earnings Calculator",
    description: "Earnings per second through to per year",
    icon: Calculator,
  },
  {
    id: "tracker",
    label: "Rent Tracker",
    description: "Estimated accumulation and payout progress",
    icon: Coins,
  },
  {
    id: "boost",
    label: "Boost Manager",
    description: "Boost state, timer and refresh schedule",
    icon: Zap,
  },
  {
    id: "history",
    label: "Earnings History",
    description: "Recorded collections and analytics",
    icon: History,
  },
  {
    id: "projections",
    label: "Projections",
    description: "Estimate future earnings by scenario",
    icon: TrendingUp,
  },
  {
    id: "bucks",
    label: "Atlas Bucks",
    description: "AB balance, pricing and parcel purchases",
    icon: Landmark,
  },
  {
    id: "settings",
    label: "Settings",
    description: "Rates, currency, calculations and data",
    icon: Settings2,
  },
];

const ROUTE_IDS = new Set<string>(NAV_ITEMS.map((item) => item.id));

export function normalizeRoute(hash: string): RouteId {
  const value = hash.replace(/^#\/?/, "").trim();
  return ROUTE_IDS.has(value) ? (value as RouteId) : "dashboard";
}

export function readRoute(): RouteId {
  if (typeof window === "undefined") return "dashboard";
  return normalizeRoute(window.location.hash);
}

export function useRoute(): [RouteId, (route: RouteId) => void] {
  const [route, setRoute] = useState<RouteId>(readRoute);

  useEffect(() => {
    const onChange = () => setRoute(readRoute());
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  const navigate = (next: RouteId) => {
    if (readRoute() === next) {
      setRoute(next);
      return;
    }
    window.location.hash = `/${next}`;
  };

  return [route, navigate];
}

export function hrefFor(route: RouteId): string {
  return `#/${route}`;
}
