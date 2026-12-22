/** The monthly challenge ladder (season pass): what each level pays on the free track and with the pass. */
export type RewardKind = "bucks" | "bidTokens" | "diamonds" | "badge" | "upgrade";
export type Reward = { kind: RewardKind; amount?: number };

export type Level = { level: number; free: Reward; premium: Reward };

const bucks = (amount: number): Reward => ({ kind: "bucks", amount });

export const LADDER: Level[] = [
  { level: 1, free: bucks(5), premium: bucks(20) },
  { level: 2, free: { kind: "bidTokens", amount: 15 }, premium: { kind: "diamonds", amount: 20 } },
  { level: 3, free: bucks(10), premium: bucks(30) },
  { level: 4, free: bucks(12), premium: bucks(35) },
  { level: 5, free: bucks(12), premium: bucks(35) },
  { level: 6, free: bucks(15), premium: bucks(40) },
  { level: 7, free: bucks(15), premium: bucks(50) },
  { level: 8, free: bucks(15), premium: bucks(55) },
  { level: 9, free: bucks(15), premium: bucks(60) },
  { level: 10, free: bucks(20), premium: bucks(75) },
  { level: 11, free: bucks(25), premium: bucks(100) },
  { level: 12, free: bucks(40), premium: bucks(150) },
  { level: 13, free: bucks(50), premium: bucks(180) },
  { level: 14, free: bucks(60), premium: bucks(200) },
  { level: 15, free: { kind: "badge" }, premium: { kind: "upgrade" } },
];

export const REWARD_LABEL: Record<RewardKind, string> = {
  bucks: "Atlas Bucks",
  bidTokens: "Bid Tokens",
  diamonds: "Diamonds",
  badge: "Explorer Badge",
  upgrade: "Legendary parcel upgrade",
};

export const rewardText = (r: Reward) => (r.amount === undefined ? REWARD_LABEL[r.kind] : `${r.amount} ${REWARD_LABEL[r.kind]}`);

export const SEASON_STORAGE_KEY = "atlas-earth-season:v1";
