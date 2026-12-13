export const GEAR_CATEGORIES = ["電子＆充電", "保暖＆衣物", "飲食＆生活", "藥品＆應急", "其他"] as const;
export type GearCategory = (typeof GEAR_CATEGORIES)[number];

export const PACK_CATEGORIES = ["洋蔥保暖穿搭", "雪地與極光裝備", "證件與金融", "個人用品"] as const;
export type PackCategory = (typeof PACK_CATEGORIES)[number];

export type GearStatus = "empty" | "short" | "full";

export type GearClaim = {
  participantId: string;
  qty: number;
  packed: boolean;
};

export type GearItem = {
  id: string;
  name: string;
  category: GearCategory;
  targetQty: number;
  unit: string | null;
  note: string | null;
  proposedBy: string | null;
  claims: GearClaim[];
};

export type PackItem = {
  id: string;
  title: string;
  category: PackCategory;
  checked: boolean;
  custom: boolean;
};

export type GearSummary = {
  total: number;
  ready: number;
  short: number;
  mine: number;
  consensus: boolean;
};

export type SyncedGear = {
  id: string;
  name: string;
  qty: number;
  unit: string | null;
  packed: boolean;
};

type Seed = Omit<GearItem, "claims">;

export const GEAR_SEEDS: Seed[] = [
  { id: "gear:adapter", name: "歐規圓孔轉接頭", category: "電子＆充電", targetQty: 3, unit: "個", note: "三孔多孔佳", proposedBy: null },
  { id: "gear:strip", name: "多孔延長線", category: "電子＆充電", targetQty: 2, unit: "條", note: null, proposedBy: null },
  { id: "gear:car", name: "車用快充＋充電線", category: "電子＆充電", targetQty: 2, unit: "組", note: null, proposedBy: null },
  { id: "gear:noodle", name: "台灣泡麵", category: "飲食＆生活", targetQty: 10, unit: "碗", note: null, proposedBy: null },
  { id: "gear:bottle", name: "保溫瓶 / 悶燒罐", category: "飲食＆生活", targetQty: 2, unit: "個", note: null, proposedBy: null },
  { id: "gear:bags", name: "夾鏈袋與環保購物袋", category: "飲食＆生活", targetQty: 2, unit: "組", note: null, proposedBy: null },
  { id: "gear:meds", name: "綜合感冒與腸胃常備藥", category: "藥品＆應急", targetQty: 1, unit: "組", note: null, proposedBy: null },
  { id: "gear:heat", name: "暖暖包（貼式＋手握）", category: "保暖＆衣物", targetQty: 30, unit: "片", note: null, proposedBy: null },
  { id: "gear:motion", name: "暈車藥", category: "藥品＆應急", targetQty: 1, unit: "盒", note: null, proposedBy: null },
  { id: "gear:tripod", name: "雪地腳架（拍極光用）", category: "其他", targetQty: 1, unit: "支", note: null, proposedBy: null },
  { id: "gear:power", name: "高容量行動電源", category: "電子＆充電", targetQty: 2, unit: "顆", note: null, proposedBy: null },
];

export const PACKING_SEEDS: Omit<PackItem, "checked" | "custom">[] = [
  { id: "pack:base", title: "發熱衣褲", category: "洋蔥保暖穿搭" },
  { id: "pack:shell", title: "防風防水外套", category: "洋蔥保暖穿搭" },
  { id: "pack:wool", title: "毛帽手套圍巾", category: "洋蔥保暖穿搭" },
  { id: "pack:boots", title: "防水雪靴", category: "雪地與極光裝備" },
  { id: "pack:spikes", title: "冰爪", category: "雪地與極光裝備" },
  { id: "pack:glare", title: "墨鏡與護唇膏", category: "雪地與極光裝備" },
  { id: "pack:docs", title: "護照與國際駕照", category: "證件與金融" },
  { id: "pack:swim", title: "泳衣（泡溫泉用）", category: "個人用品" },
];

export function seedGear(): GearItem[] {
  return GEAR_SEEDS.map((seed) => ({ ...seed, claims: [] }));
}

export function seedPacking(): PackItem[] {
  return PACKING_SEEDS.map((seed) => ({ ...seed, checked: false, custom: false }));
}

export function isGearCategory(value: string): value is GearCategory {
  return (GEAR_CATEGORIES as readonly string[]).includes(value);
}

const LEGACY_GEAR: Record<string, GearCategory> = {
  "充電＆轉接": "電子＆充電",
  "車用＆導航": "電子＆充電",
  "車用充電": "電子＆充電",
  "飲食＆自煮": "飲食＆生活",
  "飲食煮飯": "飲食＆生活",
  "藥品＆保暖": "藥品＆應急",
  "藥品保暖": "藥品＆應急",
  "攝影＆其他": "其他",
  "攝影其他": "其他",
};

/** Seed rows whose old bucket should not follow the generic rename. */
const SEED_CATEGORY: Record<string, GearCategory> = {
  "gear:car": "電子＆充電",
  "gear:power": "電子＆充電",
  "gear:heat": "保暖＆衣物",
  "gear:tripod": "其他",
};

/**
 * Map a stored category onto the current buckets.
 * A value that is already current is kept. Known seed ids remap before the
 * generic legacy table, so 暖暖包 leaves 藥品 and 行動電源 leaves 攝影.
 */
export function normalizeGearCategory(value: string, id?: string): GearCategory {
  if (isGearCategory(value)) return value;
  if (id && SEED_CATEGORY[id]) return SEED_CATEGORY[id];
  return LEGACY_GEAR[value] ?? "其他";
}

export function isPackCategory(value: string): value is PackCategory {
  return (PACK_CATEGORIES as readonly string[]).includes(value);
}

export function claimedQty(claims: { qty: number }[]): number {
  return claims.reduce((sum, claim) => sum + claim.qty, 0);
}

export function gearStatus(targetQty: number, claims: { qty: number }[]): {
  status: GearStatus;
  claimedQty: number;
  shortfall: number;
} {
  const claimed = claimedQty(claims);
  if (claimed <= 0) return { status: "empty", claimedQty: 0, shortfall: targetQty };
  if (claimed < targetQty) return { status: "short", claimedQty: claimed, shortfall: targetQty - claimed };
  return { status: "full", claimedQty: claimed, shortfall: 0 };
}

export function gearBadgeLabel(targetQty: number, claims: { qty: number }[]): string {
  const result = gearStatus(targetQty, claims);
  if (result.status === "empty") return "缺認領";
  if (result.status === "short") return `還差 ${result.shortfall}`;
  return "已湊齊 ✓";
}

export function summarizeGear(
  items: { targetQty: number; claims: { participantId: string; qty: number }[] }[],
  viewerId: string,
): GearSummary {
  let ready = 0;
  let mine = 0;
  for (const item of items) {
    if (gearStatus(item.targetQty, item.claims).status === "full") ready += 1;
    if (item.claims.some((claim) => claim.participantId === viewerId && claim.qty > 0)) mine += 1;
  }
  const short = items.length - ready;
  return { total: items.length, ready, short, mine, consensus: short === 0 };
}

/** How many more the viewer may claim without going past the target. */
export function maxMineQty(targetQty: number, claims: GearClaim[], participantId: string): number {
  const others = claimedQty(claims.filter((claim) => claim.participantId !== participantId));
  return Math.max(0, targetQty - others);
}

export function setMyClaim<T extends { targetQty: number; claims: GearClaim[] }>(
  item: T,
  participantId: string,
  qty: number,
): T {
  const capped = Math.min(Math.max(0, Math.floor(qty)), maxMineQty(item.targetQty, item.claims, participantId));
  const previous = item.claims.find((claim) => claim.participantId === participantId);
  const claims = item.claims.filter((claim) => claim.participantId !== participantId);
  if (capped > 0) {
    claims.push({ participantId, qty: capped, packed: previous?.packed ?? false });
  }
  return { ...item, claims };
}

export function setMyPacked<T extends { claims: GearClaim[] }>(item: T, participantId: string, packed: boolean): T | null {
  let found = false;
  const claims = item.claims.map((claim) => {
    if (claim.participantId !== participantId || claim.qty <= 0) return claim;
    found = true;
    return { ...claim, packed };
  });
  if (!found) return null;
  return { ...item, claims };
}

export function canDeleteGear(item: { proposedBy: string | null; claims: GearClaim[] }, participantId: string): boolean {
  if (!item.proposedBy || item.proposedBy !== participantId) return false;
  return !item.claims.some((claim) => claim.participantId !== participantId && claim.qty > 0);
}

/** Shared items this person promised, in list order, for the personal suitcase. */
export function mySyncedGear(items: GearItem[], participantId: string): SyncedGear[] {
  const synced: SyncedGear[] = [];
  for (const item of items) {
    const claim = item.claims.find((entry) => entry.participantId === participantId && entry.qty > 0);
    if (!claim) continue;
    synced.push({ id: item.id, name: item.name, qty: claim.qty, unit: item.unit, packed: claim.packed });
  }
  return synced;
}

export function packingProgress(items: { checked: boolean }[]): { done: number; total: number } {
  return { done: items.filter((item) => item.checked).length, total: items.length };
}

/** One departure-night total: promised shared gear plus the personal list. */
export function unifiedPackingProgress(
  synced: { packed: boolean }[],
  personal: { checked: boolean }[],
): { done: number; total: number } {
  const done = synced.filter((item) => item.packed).length + personal.filter((item) => item.checked).length;
  return { done, total: synced.length + personal.length };
}
