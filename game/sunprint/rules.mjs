// 紙と選択ボタンで同じ 256 × 256 の輪郭を使い，絵文字フォントには依存しない。
function radialPath(steps, radius) {
  const points = Array.from({ length: steps }, (_, i) => {
    const angle = i * 2 * Math.PI / steps - Math.PI / 2;
    const r = radius(i, angle);
    return `${128 + Math.cos(angle) * r} ${128 + Math.sin(angle) * r}`;
  });
  return "M" + points.join("L") + "Z";
}

const roundFace = "M128 32a96 96 0 1 1 0 192a96 96 0 1 1 0-192Z";
const eyeLabels = ["左目", "右目", "口"];
const browLabels = [...eyeLabels, "左眉", "右眉"];

export const STAGES = Object.freeze([
  { name: "まるを切り抜く", shape: "circle", seconds: 90,
    outline: "M128 56a72 72 0 1 1 0 144a72 72 0 1 1 0-144Z" },
  { name: "さんかくを切り抜く", shape: "triangle", seconds: 95,
    outline: "M128 48L51 197H205Z" },
  { name: "ほしを切り抜く", shape: "star", seconds: 105,
    outline: radialPath(10, i => i % 2 ? 38 : 80) },
  { name: "ハートを切り抜く", shape: "heart", seconds: 110,
    outline: "M128 201C99 173 51 132 55 91C59 45 107 42 128 84C149 42 197 45 201 91C205 132 157 173 128 201Z" },
  { name: "花を切り抜く", shape: "flower", seconds: 120,
    outline: radialPath(240, (_, angle) => 61 + 18 * Math.cos(6 * angle)) },
  { name: "三日月を切り抜く", shape: "moon", seconds: 105,
    outline: "M138 43C20 44 22 211 139 211Q191 209 213 161C111 183 78 99 138 43Z" },
  { name: "稲妻を切り抜く", shape: "bolt", seconds: 110,
    outline: "M131 39H190L146 106H204L92 219L112 145H57Z" },
  { name: "おばけを切り抜く", shape: "ghost", seconds: 120,
    outline: "M55 201V111A73 73 0 0 1 201 111V201Q182 175 164 201T128 201T92 201T55 201Z",
    face: ["M98 91V116", "M158 91V116", "M112 152a16 16 0 1 1 32 0a16 16 0 1 1-32 0Z"] },
  { name: "ねこを切り抜く", shape: "cat", seconds: 130,
    outline: "M49 122L53 47L100 79Q128 72 156 79L203 47L207 122C221 234 35 234 49 122Z",
    face: ["M84 127Q96 107 108 127", "M148 127Q160 107 172 127", "M102 154Q115 174 128 154Q141 174 154 154"] },
  { name: "スマイルを切り抜く", shape: "smile", seconds: 135,
    outline: "M128 40a88 88 0 1 1 0 176a88 88 0 1 1 0-176Z",
    face: ["M80 110Q97 82 114 110", "M142 110Q159 82 176 110", "M79 140C96 197 160 197 177 140Z"] },
  { name: "ウインクを切り抜く", shape: "wink", seconds: 145, partPercent: 35, outline: roundFace,
    face: ["M84 83a15 23 0 1 1 0 46a15 23 0 1 1 0-46Z", "M183 87L149 110L186 120", "M79 148C102 200 167 191 184 143"] },
  { name: "サングラスの顔", shape: "shades", seconds: 155, partPercent: 40, outline: roundFace,
    labels: ["左レンズ", "右レンズ", "口", "ブリッジ"],
    face: ["M58 95H116Q116 140 87 140Q58 140 58 95Z", "M140 95H198Q198 140 169 140Q140 140 140 95Z", "M92 171Q137 197 169 159", "M116 103Q128 96 140 103"] },
  { name: "ハートの目を切る", shape: "love", seconds: 165, partPercent: 45, outline: roundFace,
    face: ["M88 133C45 104 61 70 88 94C115 70 131 104 88 133Z", "M168 133C125 104 141 70 168 94C195 70 211 104 168 133Z", "M85 156C102 206 154 206 171 156Q128 166 85 156Z"] },
  { name: "ぴえんを切り抜く", shape: "pleading", seconds: 185, partPercent: 55,
    outline: "M128 25a103 103 0 1 1 0 206a103 103 0 1 1 0-206Z",
    labels: [...browLabels, "左目の光", "右目の光"],
    face: [
      "M85 95a30 32 0 1 1 0 64a30 32 0 1 1 0-64Z",
      "M171 95a30 32 0 1 1 0 64a30 32 0 1 1 0-64Z",
      "M107 188Q128 169 149 188",
      "M66 77Q91 78 105 58", "M151 58Q165 78 190 77",
      "M81 115a7 7 0 1 1 0 14a7 7 0 1 1 0-14Z",
      "M167 115a7 7 0 1 1 0 14a7 7 0 1 1 0-14Z",
    ] },
  // 字画の細い最終面では，ガイド・熱源・判定を同じ縮尺に合わせる。
  { name: "「曦」を切り抜く", shape: "kanji", seconds: 285, partPercent: 60, lineScale: .48,
    labels: ["日へん", "上の二点", "王", "左下の禾", "中央の横線", "左下の弓", "右のはね", "右の払い", "右の点"],
    sections: [
      "M25 42V218 M25 42H63V213 M25 112H63 M25 194H63",
      "M112 18L127 42 M184 17Q179 32 170 42",
      "M83 44H227 M93 67H217 M79 90H232 M151 44V90",
      "M149 104Q128 112 85 114 M117 112V165 M117 134Q101 153 78 163 M117 134Q136 154 155 162",
      "M79 133H231",
      "M84 177H153 M107 177L94 201H145Q143 223 136 230Q127 234 107 230",
      "M169 103C170 158 190 219 215 230Q229 238 235 204",
      "M214 151Q200 200 153 232",
      "M191 104L214 120",
    ] },
]);

export const LENSES = Object.freeze([
  { id: "starter", name: "はじめての虫眼鏡", detail: "標準的な焦点 / 標準的な火力", price: 0, power: 1, radius: 8.5, color: 0xb98c56 },
  { id: "fine", name: "精密レンズ", detail: "細い焦点 / くっきりした輪郭", price: 120, power: 1.15, radius: 6.5, color: 0x9daeb7 },
  { id: "warm", name: "陽だまりレンズ", detail: "広い焦点 / やさしい火力", price: 320, power: 0.85, radius: 11, color: 0xd3a365 },
  { id: "prism", name: "プリズムレンズ", detail: "細い焦点 / 強い火力", price: 580, power: 1.55, radius: 7.5, color: 0x7d9b91 },
  { id: "needle", name: "針先レンズ", detail: "極細の焦点 / 細部の仕上げに", price: 740, power: 1.72, radius: 5.6, color: 0x488ccd },
  { id: "coral", name: "珊瑚レンズ", detail: "広めの焦点 / 太い線を一気に", price: 920, power: 1.32, radius: 10, color: 0xf06b63 },
  { id: "comet", name: "彗星レンズ", detail: "標準の焦点 / 速い動きに", price: 1240, power: 1.88, radius: 8.5, color: 0x44bfb2 },
  { id: "eclipse", name: "日食レンズ", detail: "細い焦点 / 最高の火力", price: 1580, power: 2.1, radius: 6.8, color: 0x735296 },
]);

export const STORAGE_KEY = "sunprint:progress:v1";

export const MAX_CUT_BONUS = 60;
export const COMBO_TIMEOUT = .85;

// 初めて貫通した線上だけを対象に，直前と同じ位置や短い間隔の重複を除く。
export function judgeCut(previous, {time, x, y, scale, fresh, onLine, centered, nearCenter, scorch}) {
  if (!fresh || !onLine) return null;
  const gap = time - previous.time;
  if (gap < .28 || Math.hypot(x - previous.x, y - previous.y) < 3 * scale) return null;
  const points = centered && scorch < .08 ? 2 : nearCenter && scorch < .28 ? 1 : 0;
  const earned = Math.min(MAX_CUT_BONUS - previous.bonus, points);
  return {
    time, x, y, grade: ["GOOD", "GREAT", "BEAUTIFUL"][points],
    combo: gap < COMBO_TIMEOUT ? previous.combo + 1 : 1,
    earned, bonus: previous.bonus + earned,
  };
}

export const MAX_COINS = 999_999_999;

export function creditCoins(balance, reward) {
  return Math.min(MAX_COINS, balance + reward);
}

function normalizeHistory(value) {
  const history = {};
  for (const [index, stage] of STAGES.entries()) {
    const rows = value?.[stage.shape];
    if (!Array.isArray(rows)) continue;
    const valid = [];
    const maxReward = 50 + index * 30 + 50 + 30 + Math.round(stage.seconds / 4) + MAX_CUT_BONUS;
    for (const row of rows) {
      if (typeof row?.cleared !== "boolean") continue;
      const { cleared, coverage, match, clean, coins } = row;
      if (![coverage, match, clean].every(n => Number.isInteger(n) && n >= 0 && n <= 100)) continue;
      if (!Number.isInteger(coins) || coins < 0 || coins > maxReward) continue;
      if (cleared ? coverage < 70 : coins !== 0) continue;
      valid.push({ cleared, coverage, match, clean, coins });
      if (valid.length === 2) break;
    }
    if (valid.length) history[stage.shape] = valid;
  }
  return history;
}

// 履歴と報酬を同じ判定結果から作り，一度の保存で確定する。
export function recordAttempt(progress, stageIndex, result) {
  const key = STAGES[stageIndex].shape;
  const history = progress.history ?? {};
  const coins = creditCoins(progress.coins, result.coins);
  const entry = {
    cleared: result.cleared, coverage: Math.floor(result.coverage * 100),
    match: result.match, clean: result.clean, coins: coins - progress.coins,
  };
  return {
    ...progress,
    coins,
    unlocked: result.cleared ? Math.max(progress.unlocked, Math.min(STAGES.length - 1, stageIndex + 1)) : progress.unlocked,
    history: {...history, [key]: [entry, ...(history[key] ?? []).slice(0, 1)]},
  };
}

export function normalizeProgress(value) {
  const debug = value?.debug === true;
  const history = normalizeHistory(value?.history);
  const owned = debug ? LENSES.map(lens => lens.id) : Array.isArray(value?.owned) ? value.owned.filter((id) => LENSES.some((lens) => lens.id === id)) : [];
  if (!owned.includes("starter")) owned.unshift("starter");
  const equipped = owned.includes(value?.equipped) ? value.equipped : "starter";
  const unlocked = debug ? STAGES.length - 1 : Number.isInteger(value?.unlocked) ? Math.min(STAGES.length - 1, Math.max(0, value.unlocked)) : 0;
  return {
    ...(debug ? {debug: true} : {}),
    ...(Object.keys(history).length ? {history} : {}),
    coins: debug ? MAX_COINS : Number.isSafeInteger(value?.coins) && value.coins >= 0 ? Math.min(MAX_COINS, value.coins) : 0,
    unlocked,
    selected: Number.isInteger(value?.selected) ? Math.min(unlocked, Math.max(0, value.selected)) : unlocked,
    owned: [...new Set(owned)],
    equipped,
  };
}

export const HOLE = .75;
export const COOL_SECONDS = 3;

export function remainingWarmth(warmth, elapsed) {
  return Math.max(0, warmth - elapsed / COOL_SECONDS);
}

// 常温の紙は，標準レンズ・等倍の日差しで 0.3 秒予熱してから焦げ始める。
export const SCORCH_WARMTH = .6;
const WARMTH_RATE = 2;
// 中心の熱は焦点半径の外にも伝わる。直接光の届かない部分には損傷を加えない。
export const HEAT_RADIUS = 2.2;

export function surroundingWarmth(center, distance) {
  const falloff = Math.max(0, distance - .5) / (HEAT_RADIUS - .5);
  return center * Math.max(0, 1 - falloff * falloff);
}

export function expose(damage, warmth, energy, center = 0, distance = 0) {
  const start = Math.max(warmth, surroundingWarmth(center, distance));
  const preheat = Math.max(0, SCORCH_WARMTH - start) / WARMTH_RATE;
  const burning = Math.max(0, energy - preheat);
  // 十分に温まった光で貫通しやすくする。貫通後の焦げには倍率をかけない。
  const boost = 1 + Math.max(0, center - .9) * 14;
  const boosted = Math.min(burning, Math.max(0, HOLE - damage) / (3.4 * boost));
  return {
    warmth: Math.min(1, start + energy * WARMTH_RATE),
    damage: Math.min(2.5, damage + 3.4 * (burning + boosted * (boost - 1))),
  };
}

export function scorePaper(damage, targetMask, nearMask, secondsLeft, stageIndex, parts = [], bonus = 0) {
  let targets = 0, targetHoles = 0, strayHoles = 0, strayScorch = 0, overburn = 0;
  for (let i = 0; i < damage.length; i++) {
    const target = targetMask[i] > 0;
    const near = nearMask[i] > 0;
    const hole = damage[i] >= HOLE;
    if (target) { targets++; if (hole) targetHoles++; if (damage[i] > 1.75) overburn++; }
    if (!near && hole) strayHoles++;
    if (!near && damage[i] >= 0.2) strayScorch++;
  }
  const coverage = targets ? targetHoles / targets : 0;
  const precision = targetHoles ? targetHoles / (targetHoles + strayHoles * 1.5) : 0;
  const cleanliness = Math.max(0, 1 - (strayScorch + overburn * 0.5) / Math.max(1, targets * 1.5));
  const match = Math.round(100 * (coverage * 0.7 + precision * 0.3));
  const clean = Math.round(100 * cleanliness);
  // 輪郭だけでクリアできないよう，表情や漢字の各部分も個別に見る。
  const {partPercent = 30, labels = eyeLabels} = STAGES[stageIndex];
  const missing = [];
  parts.forEach((indices, index) => {
    let holes = 0;
    for (const i of indices) if (damage[i] >= HOLE) holes++;
    if (holes * 100 < indices.length * partPercent) missing.push(labels[index]);
  });
  const missingParts = missing.length;
  const cleared = coverage >= 0.7 && precision >= 0.55 && missingParts === 0;
  const base = cleared ? 50 + stageIndex * 30 : 0;
  const shapeBonus = cleared ? Math.round(match * 0.5) : 0;
  const cleanBonus = cleared ? Math.round(clean * 0.3) : 0;
  const timeBonus = cleared ? Math.round(Math.max(0, secondsLeft) * 0.25) : 0;
  const cutBonus = cleared && Number.isInteger(bonus) ? Math.min(MAX_CUT_BONUS, Math.max(0, bonus)) : 0;
  return { coverage, precision, match, clean, missingParts, nextPart: missing[0], partPercent, cleared, base, shapeBonus, cleanBonus, timeBonus, cutBonus, coins: base + shapeBonus + cleanBonus + timeBonus + cutBonus };
}
