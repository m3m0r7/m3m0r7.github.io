import test from "node:test";
import assert from "node:assert/strict";
import { STAGES, MAX_CUT_BONUS, judgeCut, MAX_COINS, creditCoins, recordAttempt, HOLE, COOL_SECONDS, remainingWarmth, HEAT_RADIUS, surroundingWarmth, expose, normalizeProgress, scorePaper } from "../rules.mjs";

test("目標を十分に抜いた時だけ報酬を与える", () => {
  const target = Uint8Array.from([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0]);
  const near = target;
  const good = scorePaper(Float32Array.from([1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0]), target, near, 40, 0);
  assert.equal(good.coverage, .8);
  assert.equal(good.cleared, true);
  assert.equal(good.coins, good.base + good.shapeBonus + good.cleanBonus + good.timeBonus);
  const incomplete = scorePaper(Float32Array.from([1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0]), target, near, 40, 0);
  assert.equal(incomplete.cleared, false);
  assert.equal(incomplete.coins, 0);
});

test("線の外を焼きすぎると一致度と焦げなし加点が下がる", () => {
  const target = Uint8Array.from([1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0]);
  const near = target;
  const clean = scorePaper(Float32Array.from([1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0]), target, near, 0, 0);
  const scorched = scorePaper(Float32Array.from([1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]), target, near, 0, 0);
  assert.ok(scorched.match < clean.match);
  assert.ok(scorched.clean < clean.clean);
});

test("壊れた保存値を安全な進行状態へ戻す", () => {
  assert.deepEqual(normalizeProgress({ coins: -1, unlocked: 100, owned: ["invalid", "fine", "fine"], equipped: "invalid" }), {
    coins: 0, unlocked: STAGES.length - 1, selected: STAGES.length - 1, owned: ["starter", "fine"], equipped: "starter",
  });
});

test("選んだお題は再開でき、未解放のお題は選べない", () => {
  assert.equal(normalizeProgress({ unlocked: 3, selected: 1 }).selected, 1);
  assert.equal(normalizeProgress({ unlocked: 2, selected: 4 }).selected, 2);
});

test("従来の5面の選択・装備・残高を保持し，次のお題は未解放", () => {
  const saved = { selected: 4, unlocked: 4, owned: ["starter", "fine"], equipped: "fine", coins: 23 };
  assert.deepEqual(normalizeProgress(saved), saved);
  assert.deepEqual(STAGES.slice(0, 5).map(stage => stage.shape), ["circle", "triangle", "star", "heart", "flower"]);
  assert.equal(normalizeProgress({...saved, selected: 5}).selected, 4);
});

test("顔は目と口の各線を30%以上切り抜く必要がある", () => {
  const target = new Uint8Array(100).fill(1);
  const heat = new Float32Array(100).fill(1, 0, 70);
  const parts = [70, 80, 90].map(offset => Array.from({length:10}, (_, i) => offset + i));
  const score = () => scorePaper(heat, target, target, 10, 7, parts);
  assert.equal(score().cleared, false);
  assert.equal(score().missingParts, 3);
  assert.equal(score().coins, 0);
  for (const part of parts) heat.fill(1, part[0], part[0] + 3);
  assert.equal(score().cleared, true);
  heat[92] = 0;
  assert.equal(score().cleared, false);
});

test("光を外した場所は損傷を保ち，余熱だけ冷める", () => {
  const first = expose(0, 0, .38);
  const residual = remainingWarmth(first.warmth, .7);
  assert.ok(first.damage < HOLE && residual > 0 && residual < first.warmth);
  const off = expose(first.damage, residual, 0);
  assert.equal(off.damage, first.damage);
  assert.equal(remainingWarmth(first.warmth, COOL_SECONDS), 0);
  const warm = expose(first.damage, residual, .1);
  const cold = expose(first.damage, 0, .1);
  assert.ok(warm.damage > cold.damage);
  const hole = expose(warm.damage, warm.warmth, .55);
  assert.ok(hole.damage >= HOLE);
  assert.equal(expose(hole.damage, remainingWarmth(hole.warmth, COOL_SECONDS), 0).damage, hole.damage);
});

test("短い通過では予熱だけ進み，しきい値を超えた時間だけ焦げる", () => {
  const short = expose(0, 0, .2);
  assert.equal(short.damage, 0);
  assert.equal(expose(0, 0, .3).damage, 0);
  const warm = expose(0, short.warmth, .2);
  assert.ok(warm.damage > 0 && warm.damage < HOLE);
  assert.equal(warm.damage, expose(0, 0, .4).damage);
  assert.ok(expose(0, 0, .55).damage >= HOLE);
});

test("デバッグの全解禁と所持金上限は再読込・報酬加算で壊れない", () => {
  const debug = normalizeProgress({ debug: true, selected: 4, equipped: "fine" });
  assert.equal(debug.coins, MAX_COINS);
  assert.equal(debug.unlocked, STAGES.length - 1);
  assert.deepEqual(debug.owned, ["starter", "fine", "warm", "prism", "needle", "coral", "comet", "eclipse"]);
  assert.equal(debug.equipped, "fine");
  assert.equal(debug.selected, 4);
  assert.deepEqual(normalizeProgress(JSON.parse(JSON.stringify(debug))), debug);
  assert.equal(creditCoins(MAX_COINS, 200), MAX_COINS);
  assert.equal(creditCoins(MAX_COINS - 5, 200), MAX_COINS);
  assert.equal(creditCoins(15, 200), 215);
  assert.equal(normalizeProgress({ debug: "true" }).coins, 0);
});

test("従来の10面の解禁状態を保ち，追加5面では必要な割合が順に増える", () => {
  const saved = { selected: 9, unlocked: 9, owned: ["starter", "prism"], equipped: "prism", coins: 225 };
  assert.deepEqual(normalizeProgress(saved), saved);
  assert.equal(STAGES.length, 15);
  assert.deepEqual(STAGES.slice(10).map(stage => stage.shape), ["wink", "shades", "love", "pleading", "kanji"]);
  assert.deepEqual(STAGES.slice(10).map(stage => stage.partPercent), [35, 40, 45, 55, 60]);
  assert.equal(normalizeProgress({...saved, debug: true}).unlocked, 14);
});

test("ぴえんと曦は全体の70%を超えていても，個別の線が不足すると報酬を得られない", () => {
  for (const index of [13, 14]) {
    const stage = STAGES[index];
    const parts = (stage.sections ?? stage.face).map((_, j) =>
      Array.from({length: 20}, (_, i) => j * 20 + i));
    const target = new Uint8Array(256).fill(1);
    const damage = new Float32Array(256).fill(1);
    const score = () => scorePaper(damage, target, target, 30, index, parts);
    const threshold = stage.partPercent / 5;
    for (const [j, indices] of parts.entries()) {
      damage.fill(0, indices[threshold - 1], indices[19] + 1);
      assert.equal(score().nextPart, stage.labels[j]);
      assert.equal(score().coins, 0);
      damage[indices[threshold - 1]] = 1;
      assert.equal(score().cleared, true);
      damage.fill(1);
    }
  }
});

test("焦点の外は余熱だけが伝わり，距離と冷却時間で予熱の効果が消える", () => {
  const nearby = surroundingWarmth(1, 11 / 8.5);
  assert.ok(nearby > .6 && nearby < 1);
  assert.ok(surroundingWarmth(1, 1.8) < nearby);
  assert.equal(surroundingWarmth(1, HEAT_RADIUS), 0);
  assert.equal(surroundingWarmth(1, 80 / 8.5), 0);
  assert.equal(expose(0, nearby, 0, nearby).damage, 0);
  assert.ok(expose(0, nearby, .07, nearby).damage > 0);
  assert.equal(expose(0, remainingWarmth(nearby, COOL_SECONDS), .07).damage, 0);
});

test("隣接する紙には予熱が続き，飛び越えた先は冷たいまま", () => {
  let center = 0;
  for (let i = 0; i < 12; i++) {
    const heated = expose(0, 0, .05, center, .4);
    center = heated.warmth;
  }
  assert.equal(center, 1);
  assert.ok(expose(0, 0, .1, center, .4).damage >= HOLE);
  const far = surroundingWarmth(center, 6);
  assert.equal(expose(0, far, .1, far).damage, 0);
});

test("同じ余熱で日射が弱いと損傷も比例して小さくなり，貫通後の焦げは加速しない", () => {
  const bright = expose(0, 1, .06, 1);
  const shade = expose(0, 1, .015, 1);
  assert.equal(bright.damage, shade.damage * 4);
  assert.equal(expose(HOLE, 1, .06, 1).damage, expose(HOLE, 1, .06).damage);
});

test("お題ごとの履歴は最新順に2件まで保存し，失敗時も記録する", () => {
  const first = { cleared: false, coverage: 0, match: 0, clean: 100, coins: 0 };
  const second = { cleared: true, coverage: .78, match: 83, clean: 75, coins: 131 };
  const third = { ...first, coverage: .12, match: 38, clean: 88 };
  let saved = normalizeProgress({ coins: 23 });
  for (const row of [first, second, third]) saved = recordAttempt(saved, 0, row);
  saved = recordAttempt(saved, 1, first);
  assert.equal(saved.coins, 154);
  assert.equal(saved.unlocked, 1);
  assert.deepEqual(saved.history, {
    circle: [{ ...third, coverage: 12 }, { ...second, coverage: 78 }],
    triangle: [first],
  });
  assert.deepEqual(normalizeProgress(saved), saved);
  const debug = normalizeProgress({ ...saved, debug: true });
  assert.deepEqual(debug.history, saved.history);
  const capped = recordAttempt(debug, 1, second);
  assert.equal(capped.history.triangle[0].coins, 0);
  assert.equal(capped.coins, MAX_COINS);
});

test("壊れた履歴や未定義のお題は除外し，既存の残高・装備を保つ", () => {
  const old = normalizeProgress({ coins: 17, owned: ["starter", "fine"], equipped: "fine" });
  const row = { cleared: false, coverage: 8, match: 33, clean: 96, coins: 0 };
  const malformed = [null, {}, { ...row, match: "33" }, { ...row, clean: -1 }, { ...row, coverage: 101 }, { ...row, coins: 1 }, { ...row, cleared: true }];
  const history = { unknown: [row], circle: [...malformed, { ...row, extra: true }, row, row], star: "bad" };
  assert.deepEqual(normalizeProgress({ ...old, history }), { ...old, history: { circle: [row, row] } });
});

test("新しい貫通だけを判定し，中心からの距離と周囲の焦げで加点を変える", () => {
  const previous = { time: 1, x: 0, y: 0, bonus: 4, combo: 3 };
  const check = changes => judgeCut(previous, {
    time: 1.3, x: 4, y: 0, scale: 1, fresh: true, onLine: true, centered: true, nearCenter: true, scorch: 0,
    ...changes,
  });
  for (const condition of [{ fresh: false }, { onLine: false }, { time: 1.1 }, { x: 0 }, { x: 2 }]) {
    assert.equal(check(condition), null);
  }
  assert.deepEqual(check({}), { time: 1.3, x: 4, y: 0, grade: "BEAUTIFUL", combo: 4, earned: 2, bonus: 6 });
  assert.equal(check({ x: 2, scale: .48 }).grade, "BEAUTIFUL");
  assert.equal(check({ centered: false }).grade, "GREAT");
  assert.equal(check({ scorch: .1 }).bonus, 5);
  assert.equal(check({ centered: false, nearCenter: false }).grade, "GOOD");
  assert.equal(check({ scorch: .3 }).bonus, 4);
  assert.equal(check({ time: 2 }).combo, 1);
  previous.bonus = MAX_CUT_BONUS - 1;
  assert.equal(check({}).earned, 1);
  previous.bonus++;
  assert.equal(check({}).earned, 0);
});

test("判定ボーナスはクリア時に上限まで加算し，実際の獲得額を再読込後も保つ", () => {
  const score = damage => scorePaper([damage], [1], [1], STAGES[0].seconds, 0, [], 999);
  assert.equal(score(0).coins, 0);
  const perfect = score(HOLE);
  assert.equal(perfect.cutBonus, MAX_CUT_BONUS);
  const saved = recordAttempt(normalizeProgress({}), 0, perfect);
  assert.equal(saved.history.circle[0].coins, 130 + Math.round(STAGES[0].seconds / 4) + MAX_CUT_BONUS);
  assert.deepEqual(normalizeProgress(saved), saved);
  assert.equal(recordAttempt({ ...saved, coins: MAX_COINS - 3 }, 0, perfect).history.circle[0].coins, 3);
});
