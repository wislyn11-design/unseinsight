import assert from "node:assert/strict";
import { test } from "node:test";
import { analyzeCompatibility } from "../app/lib/fortune/compatibility.js";
import { withCompatibilityParticle as particle } from "../app/lib/fortune/compatibility-particles.js";
import { calculateManseryeok } from "../app/lib/saju/calculateManseryeok.js";

const defaults = { calType: "양력", isLeap: false, hour: 12, hourInput: "", yajasi: false };
const a = calculateManseryeok({ ...defaults, year: 1990, month: 5, day: 15, gender: "여" });
const b = calculateManseryeok({ ...defaults, year: 1992, month: 11, day: 3, gender: "남" });
const names = ["서윤", "민재"];
const relationTypes = ["배우자", "연인", "자녀", "부모", "형제·자매", "친구", "기타"];
const results = relationTypes.map(relationType => analyzeCompatibility(a, b, { relationType, names }));

test("같은 만세력의 점수는 유지하며 7개 관계에서 4부 구성과 문장을 생성한다", () => {
  for (const [index, result] of results.entries()) {
    assert.ok(Number.isInteger(result.score) && result.score >= 55 && result.score <= 98);
    assert.equal(result.score, results[0].score);
    assert.equal(result.relationBadge, `${relationTypes[index]} 궁합`);
    for (const key of ["headline", "summary", "goodPoint", "adjustPoint", "togetherAction"]) assert.ok(result[key]);
    assert.deepEqual(result.sections.map(section => section.id), ["temperament", "communication", "daily-life", "synergy"]);
    for (const section of result.sections) assert.equal(section.sentences.length, 4);
    assert.match(result.sections[0].sentences.join(" "), /0~1개인 오행.*서윤.*민재/);
    assert.match(result.sections[2].sentences[0], /일지는/);
    assert.doesNotMatch(result.sections.flatMap(section => section.sentences).join(" "), /상극이다|최악|반드시 부딪힌다/);
  }
  assert.equal(new Set(results.map(result => result.sections[1].title)).size, 7);
  assert.match(results[0].sections[2].sentences[2], /가사.*지출/);
  assert.match(results[2].sections[2].sentences[2], /어른.*아이가 선택/);
  assert.match(results[5].sections[3].sentences[0], /산책, 전시, 운동/);
});

test("받침과 한자 병기를 고려해 이름과 오행 조사 및 일반 배지를 연결한다", () => {
  assert.equal(particle("서윤", "와/과"), "서윤과");
  assert.equal(particle("지우", "와/과"), "지우와");
  assert.equal(particle("금(金)", "이/가"), "금(金)이");
  assert.equal(particle("목(木), 화(火)", "이/가"), "목(木), 화(火)가");
  assert.equal(analyzeCompatibility(a, b).relationBadge, "두 사람 궁합");
});

if (process.argv.includes("--samples")) {
  for (const index of [0, 2, 5]) {
    const result = results[index];
    console.log(`\n## ${result.relationBadge} · ${result.score}점\n\n**${result.headline}**\n\n${result.summary}\n\n- 잘 맞는 점 · ${result.goodPoint}\n- 맞춰갈 점 · ${result.adjustPoint}\n- 함께 해볼 일 · ${result.togetherAction}`);
    for (const section of result.sections) console.log(`\n### ${section.title}\n\n${section.sentences.join(" ")}`);
  }
}
