import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeCompatibility } from "../app/lib/fortune/compatibility.js";

const pillar = (gan, ji) => ({ gan, ji });
const rawChart = (gan, ji, { monthJi = "유", hour } = {}) => ({
  year: pillar("경", "신"),
  month: pillar("을", monthJi),
  day: pillar(gan, ji),
  hour,
});

function assertContract(result) {
  assert.equal(Number.isInteger(result.score), true);
  assert.ok(55 <= result.score && result.score <= 98);
  assert.equal(result.highlights.length, 3);
  assert.deepEqual([result.grade, result.lineStyle],
    result.score >= 85 ? ["천생연분", "rose-glow"]
      : result.score >= 70 ? ["설레는 인연", "champagne-gold"] : ["신중한 관계", "slate-dotted"]);
}

test("기존 API 응답과 직접 원국 입력을 함께 지원하고 육합, 천간합, 양방향 십성을 찾는다", () => {
  const a = { success: true, saju: rawChart("갑", "자") };
  const b = rawChart("기", "축");
  const result = analyzeCompatibility(a, b);
  assertContract(result);
  assert.match(result.highlights[1], /육합/);
  assert.match(result.highlights[2], /천간합.*A가 B를 볼 때 정재.*B가 A를 볼 때 정관/);
  assert.equal(result.score, analyzeCompatibility(b, a).score);
});

test("충과 원진을 판별한다", () => {
  assert.match(analyzeCompatibility(rawChart("갑", "자"), rawChart("병", "오")).highlights[1], /충 ·/);
  assert.match(analyzeCompatibility(rawChart("갑", "자"), rawChart("정", "미")).highlights[1], /원진 ·/);
});

test("삼합과 방합에서 세 번째 지지가 있을 때에만 완성으로 분류한다", () => {
  const a = rawChart("갑", "자");
  assert.match(analyzeCompatibility(a, rawChart("병", "진")).highlights[1], /삼합 신자진/);
  assert.match(analyzeCompatibility(a, rawChart("기", "축")).highlights[1], /방합 후보 해자축/);
  assert.match(analyzeCompatibility(a, rawChart("기", "축", { monthJi: "해" })).highlights[1], /방합 해자축/);
});

test("시간 미상은 임시 시주와 시주 포함 오행 개수를 모두 제외한다", () => {
  const a = rawChart("갑", "자");
  const b = rawChart("기", "축");
  const atNoon = {
    saju: { ...a, hour: pillar("경", "오"), ohaengCount: { 목: 2, 화: 1, 토: 0, 금: 4, 수: 1 } },
    unknownTime: true,
  };
  assert.deepEqual(analyzeCompatibility(atNoon, b), analyzeCompatibility(a, b));
  assert.match(analyzeCompatibility(atNoon, b).detailPromptData, /시주 제외/);
  assert.throws(() => analyzeCompatibility({}, b), /년주·월주·일주/);
});

test("기존 API의 유효한 오행 분포로 보완 방향과 오행을 반환한다", () => {
  const a = { ...rawChart("갑", "자", { hour: pillar("갑", "인") }), ohaengCount: { 목: 5, 화: 0, 토: 1, 금: 1, 수: 1 } };
  const b = { ...rawChart("병", "오", { hour: pillar("병", "오") }), ohaengCount: { 목: 0, 화: 2, 토: 2, 금: 2, 수: 2 } };
  const result = analyzeCompatibility(a, b);
  assert.deepEqual(result.complementaryElements, ["목(木)", "화(火)", "토(土)", "금(金)", "수(水)"]);
  assert.match(result.detailPromptData, /B→A 화\(火\), 토\(土\), 금\(金\), 수\(水\),? A→B 목\(木\)/);
});

test("실제 기존 만세력 계산 함수로 예시 생년월일을 연동한다", async () => {
  const { calculateManseryeok } = await import("../app/lib/saju/calculateManseryeok.js");
  const defaults = { calType: "양력", isLeap: false, hour: 12, hourInput: "", yajasi: false };
  const a = calculateManseryeok({ ...defaults, year: 1990, month: 5, day: 15, gender: "여" });
  const b = calculateManseryeok({ ...defaults, year: 1992, month: 11, day: 3, gender: "남" });
  assert.equal(a.success && b.success, true);
  const result = analyzeCompatibility(a, { ...b, unknownTime: true });
  assertContract(result);
  assert.match(result.detailPromptData, /B 원국: .*시주 제외/);
  console.log(`예시 궁합: ${result.score}점 · ${result.grade}`);
});
