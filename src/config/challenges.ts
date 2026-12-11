/** Monthly challenge tickets: every challenge level, its tickets, and the reward track. Tickets expire at month end. */

/** Tickets needed for the Badge (free track) / LPU (premium track). */
export const TICKET_GOAL = 1600;

/** [goal, tickets] for each level; a missing level means the challenge stops earlier. */
export type Level = readonly [goal: number, tickets: number];

export interface Challenge {
  id: string;
  name: string;
  levels: readonly Level[];
}

const play = (name: string): Challenge => ({
  id: `play-${name.toLowerCase()}`,
  name: `Play ${name}`,
  levels: [[9, 25], [15, 30], [15, 30], [15, 30], [15, 30], [24, 35]],
});

/** Levels 1–4 are the regular challenges; levels 5–8 are the "Extra" ones, kept as one row each. */
export const CHALLENGES: readonly Challenge[] = [
  play("Fishing"),
  play("Golf"),
  play("Warship"),
  play("Bowling"),
  play("Racer"),
  play("Tournaments"),
  { id: "win-tournaments", name: "Win Tournaments", levels: [[3, 20], [3, 25], [3, 25], [3, 25], [3, 25], [5, 25]] },
  { id: "practice", name: "Play Practice Minigames", levels: [[15, 40], [30, 50], [30, 50], [30, 60]] },
  { id: "arcade", name: "Arcade Goals", levels: [[1, 50], [2, 70], [2, 80], [3, 90], [3, 100], [5, 150]] },
  { id: "boost", name: "Boost", levels: [[10, 20], [15, 25], [20, 30], [25, 35], [25, 40], [30, 45], [30, 50], [35, 55]] },
  { id: "boost-srb", name: "Boost SRB", levels: [[10, 15], [20, 25]] },
  { id: "convert-vr", name: "Convert VR", levels: [[1, 40], [2, 50], [4, 65], [6, 75]] },
  { id: "parcels", name: "Buy Parcels", levels: [[1, 40], [3, 50], [3, 50], [3, 60], [5, 70], [7, 80], [10, 90], [12, 100]] },
  { id: "surveys", name: "Surveys", levels: [[1, 75], [2, 75], [2, 75], [3, 75], [3, 85], [4, 85]] },
  { id: "badge", name: "Buy Badge", levels: [[1, 10], [1, 20], [1, 30], [1, 40]] },
  { id: "travel", name: "Book Travel", levels: [[1, 150]] },
  { id: "amp", name: "AMP (USA)", levels: [[1, 75], [1, 80], [1, 85], [1, 90], [1, 95], [1, 100]] },
];

export const LEVEL_COUNT = 8;

export interface Reward {
  tickets: number;
  free: string;
  premium: string;
}

export const REWARDS: readonly Reward[] = [
  { tickets: 20, free: "5 AB", premium: "20 AB" },
  { tickets: 40, free: "15 Bid Tokens", premium: "20 Diamonds" },
  { tickets: 65, free: "10 AB", premium: "30 AB" },
  { tickets: 100, free: "12 AB", premium: "35 AB" },
  { tickets: 150, free: "12 AB", premium: "35 AB" },
  { tickets: 220, free: "15 AB", premium: "40 AB" },
  { tickets: 300, free: "15 AB", premium: "50 AB" },
  { tickets: 380, free: "15 AB", premium: "55 AB" },
  { tickets: 500, free: "15 AB", premium: "60 AB" },
  { tickets: 620, free: "20 AB", premium: "75 AB" },
  { tickets: 750, free: "25 AB", premium: "100 AB" },
  { tickets: 925, free: "40 AB", premium: "150 AB" },
  { tickets: 1125, free: "50 AB", premium: "180 AB" },
  { tickets: 1350, free: "60 AB", premium: "200 AB" },
  { tickets: 1600, free: "1 Badge", premium: "1 LPU" },
];

/** 0 = blank (not doing), 1 = planned (yellow), 2 = completed (green). */
export type Mark = 0 | 1 | 2;
