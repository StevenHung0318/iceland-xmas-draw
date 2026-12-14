import assert from "node:assert/strict";
import test from "node:test";

import {
  applyGearEdit,
  canDeleteGear,
  claimActionLabel,
  claimedQty,
  numericDraft,
  parseQtyDraft,
  GEAR_CATEGORIES,
  gearBadgeLabel,
  gearStatus,
  maxMineQty,
  mySyncedGear,
  normalizeGearCategory,
  packingProgress,
  seedGear,
  seedPacking,
  setMyClaim,
  setMyPacked,
  summarizeGear,
  unifiedPackingProgress,
  type GearItem,
} from "./gear";

test("claimed quantity is the sum of every claim, not the number of people", () => {
  assert.equal(claimedQty([{ qty: 2 }, { qty: 1 }]), 3);
  assert.equal(claimedQty([]), 0);
});

test("status shows missing, short, and full once the target is met", () => {
  assert.deepEqual(gearStatus(10, []), { status: "empty", claimedQty: 0, shortfall: 10 });
  assert.equal(gearBadgeLabel(10, []), "缺認領");

  const partial = [{ qty: 4 }];
  assert.deepEqual(gearStatus(10, partial), { status: "short", claimedQty: 4, shortfall: 6 });
  assert.equal(gearBadgeLabel(10, partial), "還差 6");

  const exact = [{ qty: 1 }, { qty: 1 }];
  assert.equal(gearStatus(2, exact).status, "full");
  assert.equal(gearBadgeLabel(2, exact), "已湊齊 ✓");

  const over = [{ qty: 5 }];
  assert.equal(gearStatus(3, over).status, "full");
  assert.equal(gearStatus(3, over).shortfall, 0);
});

test("one person bringing the whole target counts as ready", () => {
  const summary = summarizeGear(
    [
      { targetQty: 2, claims: [{ participantId: "a", qty: 2 }] },
      { targetQty: 10, claims: [{ participantId: "b", qty: 4 }] },
      { targetQty: 1, claims: [] },
    ],
    "a",
  );
  assert.deepEqual(summary, { total: 3, ready: 1, short: 2, mine: 1, consensus: false });
  const done = summarizeGear([{ targetQty: 1, claims: [{ participantId: "a", qty: 1 }] }], "b");
  assert.equal(done.consensus, true);
  assert.equal(done.mine, 0);
});

function sampleGear(overrides: Partial<GearItem> = {}): GearItem {
  return {
    id: "gear:sample",
    name: "樣品",
    category: "其他",
    targetQty: 3,
    unit: "個",
    note: null,
    proposedBy: null,
    claims: [],
    ...overrides,
  };
}

test("a fresh trip does not invent packing items", () => {
  assert.deepEqual(seedGear(), []);
  assert.deepEqual(seedPacking(), []);
});

test("a claim cannot push the group past the target", () => {
  const item: GearItem = {
    ...sampleGear(),
    claims: [{ participantId: "b", qty: 2, packed: false }],
  };
  assert.equal(maxMineQty(item.targetQty, item.claims, "a"), 1);
  const next = setMyClaim(item, "a", 5);
  assert.deepEqual(
    next.claims.find((claim) => claim.participantId === "a"),
    { participantId: "a", qty: 1, packed: false },
  );
  assert.equal(gearStatus(next.targetQty, next.claims).status, "full");
});

test("stepping your own claim keeps the packed flag and zero removes it", () => {
  const item: GearItem = {
    ...sampleGear({ targetQty: 10 }),
    claims: [{ participantId: "a", qty: 4, packed: true }],
  };
  const less = setMyClaim(item, "a", 3);
  assert.equal(less.claims.find((claim) => claim.participantId === "a")?.packed, true);
  assert.equal(less.claims.find((claim) => claim.participantId === "a")?.qty, 3);
  const cleared = setMyClaim(less, "a", 0);
  assert.equal(cleared.claims.some((claim) => claim.participantId === "a"), false);
});

test("personal suitcase syncs the viewer's quantity and packed toggle", () => {
  const gear = [
    sampleGear({ id: "gear:adapter", name: "歐規圓孔轉接頭", category: "電子＆充電", unit: "個" }),
    sampleGear({ id: "gear:noodle", name: "台灣泡麵", category: "飲食＆生活", targetQty: 10, unit: "碗" }),
    sampleGear({ id: "gear:heat", name: "暖暖包（貼式＋手握）", category: "保暖＆衣物", targetQty: 30, unit: "片" }),
  ];
  gear[0] = setMyClaim(gear[0], "a", 2);
  gear[0] = setMyPacked(gear[0], "a", true)!;
  gear[1] = setMyClaim(gear[1], "b", 4);
  gear[2] = setMyClaim(gear[2], "a", 10);

  const synced = mySyncedGear(gear, "a");
  assert.deepEqual(synced, [
    { id: "gear:adapter", name: "歐規圓孔轉接頭", qty: 2, unit: "個", packed: true },
    { id: "gear:heat", name: "暖暖包（貼式＋手握）", qty: 10, unit: "片", packed: false },
  ]);
  assert.equal(synced.some((item) => item.name === "台灣泡麵"), false);

  const personal = [
    { checked: true },
    { checked: false },
  ];
  assert.deepEqual(packingProgress(personal), { done: 1, total: 2 });
  assert.deepEqual(unifiedPackingProgress(synced, personal), { done: 2, total: 4 });

  const unpacked = setMyPacked(gear[0]!, "a", false)!;
  const again = mySyncedGear([unpacked], "a");
  assert.equal(again[0]?.packed, false);
  assert.deepEqual(unifiedPackingProgress(again, personal), { done: 1, total: 3 });
});

test("stored gear categories stay readable after the bucket rename", () => {
  assert.deepEqual([...GEAR_CATEGORIES], ["電子＆充電", "保暖＆衣物", "飲食＆生活", "藥品＆應急", "其他"]);
  assert.equal(GEAR_CATEGORIES.includes("車用＆導航" as never), false);
  assert.equal(normalizeGearCategory("電子＆充電"), "電子＆充電");
  assert.equal(normalizeGearCategory("充電＆轉接"), "電子＆充電");
  assert.equal(normalizeGearCategory("車用＆導航"), "電子＆充電");
  assert.equal(normalizeGearCategory("車用充電"), "電子＆充電");
  assert.equal(normalizeGearCategory("飲食＆自煮"), "飲食＆生活");
  assert.equal(normalizeGearCategory("飲食煮飯"), "飲食＆生活");
  assert.equal(normalizeGearCategory("藥品＆保暖"), "藥品＆應急");
  assert.equal(normalizeGearCategory("藥品保暖"), "藥品＆應急");
  assert.equal(normalizeGearCategory("攝影＆其他"), "其他");
  assert.equal(normalizeGearCategory("攝影其他"), "其他");
  assert.equal(normalizeGearCategory("不存在的分類"), "其他");
  assert.equal(normalizeGearCategory("藥品＆保暖", "gear:heat"), "保暖＆衣物");
  assert.equal(normalizeGearCategory("攝影＆其他", "gear:power"), "電子＆充電");
  assert.equal(normalizeGearCategory("車用＆導航", "gear:car"), "電子＆充電");
  assert.equal(normalizeGearCategory("攝影＆其他", "gear:tripod"), "其他");
  assert.equal(normalizeGearCategory("保暖＆衣物", "gear:heat"), "保暖＆衣物");
});

test("only the proposer can delete, and not after someone else has claimed", () => {
  const item = { proposedBy: "a", claims: [] as GearItem["claims"] };
  assert.equal(canDeleteGear(item, "a"), true);
  assert.equal(canDeleteGear(item, "b"), false);
  assert.equal(canDeleteGear({ proposedBy: null, claims: [] }, "a"), false);
  assert.equal(canDeleteGear({ proposedBy: "a", claims: [{ participantId: "a", qty: 1, packed: false }] }, "a"), true);
  assert.equal(
    canDeleteGear({
      proposedBy: "a",
      claims: [
        { participantId: "a", qty: 1, packed: false },
        { participantId: "b", qty: 1, packed: false },
      ],
    }, "a"),
    false,
  );
});

test("a quantity draft can be cleared, and only whole numbers of at least 1 submit", () => {
  assert.equal(numericDraft("1"), "1");
  assert.equal(numericDraft(""), "");
  assert.equal(numericDraft("a1b"), "1");
  assert.equal(numericDraft("500"), "500");
  assert.equal(numericDraft("10000"), "1000");
  assert.equal(parseQtyDraft(""), null);
  assert.equal(parseQtyDraft("0"), null);
  assert.equal(parseQtyDraft("1"), 1);
  assert.equal(parseQtyDraft("12"), 12);
  assert.equal(parseQtyDraft("500"), 500);
  assert.equal(parseQtyDraft("9999"), 9999);
  assert.equal(parseQtyDraft("10000"), null);
  assert.equal(claimActionLabel(null, 3), "＋ 我帶");
  assert.equal(claimActionLabel(1, 1), "我帶 1");
  assert.equal(claimActionLabel(2, 3), "我帶 2");
});

test("editing a gear item keeps its id and claims, and cannot drop below what is claimed", () => {
  const claims = [
    { participantId: "a", qty: 1, packed: true },
    { participantId: "b", qty: 2, packed: false },
  ];
  const item: GearItem = {
    id: "gear-meds",
    name: "感冒藥",
    category: "藥品＆應急",
    targetQty: 4,
    unit: "盒",
    note: "退燒也行",
    proposedBy: "a",
    claims,
  };
  const tooSmall = applyGearEdit(item, { name: "感冒藥", category: "藥品＆應急", targetQty: 2, unit: "盒" });
  assert.match(tooSmall ?? "", /不能少於 3/);
  assert.equal(item.targetQty, 4);
  assert.equal(item.claims, claims);

  const message = applyGearEdit(item, { name: " 綜合感冒藥 ", category: "其他", targetQty: 3, unit: "份" });
  assert.equal(message, null);
  assert.equal(item.id, "gear-meds");
  assert.equal(item.name, "綜合感冒藥");
  assert.equal(item.category, "其他");
  assert.equal(item.targetQty, 3);
  assert.equal(item.unit, "份");
  assert.equal(item.note, "退燒也行");
  assert.equal(item.proposedBy, "a");
  assert.equal(item.claims, claims);
  assert.equal(item.claims[0]?.packed, true);
  assert.equal(item.claims[1]?.participantId, "b");
});
