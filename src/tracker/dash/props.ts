/** Shared props for every dashboard page. */
import type { Goal, PlayerEvent, Profile, Snapshot } from "../../backend/types";
import type { DashboardPrefs } from "../prefs";
import type { DashboardDerived } from "./derive";
import type { PageId } from "./nav";

export interface PageProps {
  uid: string;
  profile: Profile;
  snapshots: Snapshot[];
  events: PlayerEvent[];
  goals: Goal[];
  derived: DashboardDerived;
  pending: string | null;
  go: (page: PageId) => void;
  /** Runs a save action; resolves true when it succeeded. */
  run: (key: string, action: () => Promise<unknown>, okText: string) => Promise<boolean>;
  prefs: DashboardPrefs;
  updatePrefs: (patch: Partial<DashboardPrefs>) => void;
  markSeen: (ids: string[]) => void;
  dark: boolean;
  onToggleTheme: () => void;
  lastSyncAt: Date | null;
  syncError: string | null;
}
