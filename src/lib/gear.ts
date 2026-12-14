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

/** Empty on purpose. Stored lists are shown as saved; nothing is inserted when a list is missing. */
export const GEAR_SEEDS: Seed[] = [];

export const PACKING_SEEDS: Omit<PackItem, "checked" | "custom">[] = [];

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

/** Lowest target that still covers every existing claim. Empty claims stay at 1. */
export function gearTargetFloor(claims: { qty: number }[]): number {
  return Math.max(1, claimedQty(claims));
}

export function gearTargetFloorMessage(claimed: number): string {
  return `已有人認領 ${claimed} 個，目標數量不能少於 ${claimed}`;
}

/**
 * Update only the editable fields. Claims, ids and packed flags stay as they are.
 * Returns an error message, or null when the item was updated.
 */
export function applyGearEdit(
  item: GearItem,
  patch: { name: string; category: string; targetQty: number; unit: string | null },
): string | null {
  const name = patch.name.trim().replace(/\s+/g, " ");
  if (!name || name.length > 24) return "請填物品名稱";
  if (!isGearCategory(patch.category)) return "請選分類";
  if (!Number.isInteger(patch.targetQty) || patch.targetQty < 1 || patch.targetQty > 9999) return "請填目標數量";
  const claimed = claimedQty(item.claims);
  if (patch.targetQty < claimed) return gearTargetFloorMessage(claimed);
  item.name = name;
  item.category = patch.category;
  item.targetQty = patch.targetQty;
  item.unit = patch.unit;
  return null;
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

/** Keep only digits while a quantity is being typed, including a fully cleared field. */
export function numericDraft(text: string, maxDigits = 4): string {
  return text.replace(/\D/g, "").slice(0, maxDigits);
}

/** Whole number in range, or null when the draft is empty or out of range. */
export function parseQtyDraft(text: string, min = 1, max = 9999): number | null {
  if (!/^\d+$/.test(text)) return null;
  const value = Number(text);
  if (!Number.isInteger(value) || value < min || value > max) return null;
  return value;
}

/** Compact claim control: claim, show my count, or undo a single-item claim. */
export function claimActionLabel(mineQty: number | null, targetQty: number): string {
  if (mineQty === null || mineQty <= 0) return "我來帶";
  if (mineQty === 1 && targetQty === 1) return "取消";
  return `我帶 ${mineQty}`;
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
