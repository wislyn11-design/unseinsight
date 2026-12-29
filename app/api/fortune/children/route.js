import { recordUnifiedChatTurn } from "@/app/lib/fortune/unified-chat-db.js";
import { GoogleGenAI } from "@google/genai";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { createClient } from "@/app/lib/supabase/server";
import {
  createNdjsonStreamResponse,
  FORTUNE_AI_LOCATION,
  FORTUNE_AI_MODEL,
  isWithin30DayCache,
  parseGeminiJsonText,
} from "@/app/lib/fortune/gemini-stream";
import {
  buildChildrenAnalysisContext,
  buildFamilyCompatibilityContext,
  normalizeGender,
} from "@/app/lib/fortune/children-analysis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT || "906229574147";
const PROMPT_VERSION = "children-v2.0-all-age-myeongri";
const FAMILY_COMPAT_PROMPT_VERSION = "children-family-compat-v4.0-story";
const VALID_MODES = new Set(["nature", "direction", "timing", "relation", "family_compat", "family_compat_history", "followup"]);

function configureGoogleCredentials() {
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) return;
  const serviceAccountJson = process.env.GCP_SERVICE_ACCOUNT_KEY;
  if (serviceAccountJson) {
    try {
      JSON.parse(serviceAccountJson);
    } catch {
      throw new Error("GCP_SERVICE_ACCOUNT_KEY가 올바른 JSON 형식이 아닙니다.");
    }
    const tmpPath = path.join("/tmp", "service-account-key.json");
    fs.writeFileSync(tmpPath, serviceAccountJson, { encoding: "utf8", mode: 0o600 });
    process.env.GOOGLE_APPLICATION_CREDENTIALS = tmpPath;
    return;
  }
  const localKeyPath = path.join(process.cwd(), "config", "service-account-key.json");
  if (!fs.existsSync(localKeyPath)) {
    throw new Error("Google Cloud 서비스 계정 키 파일을 찾을 수 없습니다.");
  }
  process.env.GOOGLE_APPLICATION_CREDENTIALS = localKeyPath;
}

function getAiClient() {
  configureGoogleCredentials();
  return new GoogleGenAI({
    vertexai: true,
    project: PROJECT_ID,
    location: FORTUNE_AI_LOCATION,
  });
}

function objSchema(properties) {
  return {
    type: "OBJECT",
    properties,
    required: Object.keys(properties),
    propertyOrdering: Object.keys(properties),
  };
}

function arrSchema(items) {
  return { type: "ARRAY", items };
}

const STR = { type: "STRING" };
const INT = { type: "INTEGER" };
const BOOL = { type: "BOOLEAN" };

function buildResponseSchema(mode) {
  const myeongriReason = objSchema({
    summary: STR,
    evidenceLabels: arrSchema(STR),
  });

  if (mode === "nature") {
    return objSchema({
      coreSentence: STR,
      archetypeTitle: STR,
      archetypeSub: STR,
      traits: arrSchema(STR),
      narrative: arrSchema(STR),
      strengthBox: objSchema({
        tag: STR,
        title: STR,
        points: arrSchema(STR),
        tip: STR,
      }),
      cautionBox: objSchema({
        tag: STR,
        title: STR,
        points: arrSchema(STR),
        tip: STR,
      }),
      myeongriReason,
    });
  }

  if (mode === "direction") {
    return objSchema({
      coreSentence: STR,
      stageSummary: STR,
      spectrumTitle: STR,
      spectrums: arrSchema(
        objSchema({
          label: STR,
          percent: INT,
          level: STR,
          desc: STR,
        }),
      ),
      environmentTitle: STR,
      environments: arrSchema(STR),
      narrative: arrSchema(STR),
      parentSolutions: arrSchema(
        objSchema({
          question: STR,
          answer: STR,
        }),
      ),
      myeongriReason,
    });
  }

  if (mode === "timing") {
    return objSchema({
      coreSentence: STR,
      timingSummary: STR,
      favorableFlowNote: STR,
      periods: arrSchema(
        objSchema({
          periodLabel: STR,
          subLabel: STR,
          score: INT,
          tag: STR,
          title: STR,
          detail: STR,
          actionTip: STR,
        }),
      ),
      yearlyHighlights: arrSchema(
        objSchema({
          year: INT,
          signal: STR,
          keyword: STR,
          summary: STR,
          focusTip: STR,
        }),
      ),
      narrative: arrSchema(STR),
      myeongriReason,
    });
  }

  if (mode === "relation") {
    return objSchema({
      coreSentence: STR,
      relationType: STR,
      relationSummary: STR,
      harmonyNote: STR,
      doList: arrSchema(
        objSchema({
          title: STR,
          detail: STR,
        }),
      ),
      avoidList: arrSchema(
        objSchema({
          title: STR,
          detail: STR,
        }),
      ),
      sampleDialogues: arrSchema(
        objSchema({
          situation: STR,
          avoidSay: STR,
          goodSay: STR,
        }),
      ),
      checklist: arrSchema(
        objSchema({
          title: STR,
          detail: STR,
        }),
      ),
      myeongriReason,
    });
  }

  if (mode === "family_compat") {
    return objSchema({
      selectionSummary: STR,
      overallScore: INT,
      overallGrade: STR,
      coreSentence: STR,
      overallNarrative: arrSchema(STR),
      pairCards: arrSchema(
        objSchema({
          pairLabel: STR,
          score: INT,
          badge: STR,
          roleTitle: STR,
          story: STR,
          childVoice: STR,
          oneLineTip: STR,
        }),
      ),
      storyChapters: arrSchema(
        objSchema({
          tag: STR,
          title: STR,
          body: arrSchema(STR),
          keyAdvice: STR,
        }),
      ),
      roleSplit: arrSchema(
        objSchema({
          personLabel: STR,
          recommendedRole: STR,
          avoidRole: STR,
        }),
      ),
      multiChildInsight: objSchema({
        enabled: BOOL,
        biasWarning: STR,
        siblingChemistry: STR,
        childCompareTable: arrSchema(
          objSchema({
            childName: STR,
            praiseStyle: STR,
            avoidStyle: STR,
            keyNeed: STR,
          }),
        ),
      }),
      familyBalance: objSchema({
        summary: STR,
        dominantElementNote: STR,
        lackingElementNote: STR,
        homeAtmosphereTip: STR,
      }),
      familyTimingNotes: arrSchema(
        objSchema({
          yearLabel: STR,
          headline: STR,
          detail: STR,
          actionTip: STR,
        }),
      ),
      myeongriReason,
    });
  }

  // followup
  return objSchema({
    answer: STR,
    reason: STR,
    followups: arrSchema(STR),
  });
}

function buildCommonSystemContext(ctx) {
  const isParent = ctx.viewMode === "parent_view";
  const c = ctx.core;
  return `당신은 대한민국 최고 수준의 정통 명리학 자녀운·가족 상담가입니다.
독자는 부모(보호자)입니다. 사주 원국과 대운·세운의 실제 명리 구조를 정확히 읽되, 부모가 한눈에 이해하고 일상에서 바로 써먹을 수 있도록 따뜻하고 명료하게 풀어 주세요.

[해석 대상 정보]
- 조회 방식: ${isParent ? "부모 본인의 사주로 보는 자녀운 (남: 관성(자녀별)+시주(자녀궁)+식상 / 여: 식상(자녀별)+시주(자녀궁)+관성)" : `선택된 자녀(${ctx.profileName}) 본인의 사주 + 현재 연령대 맞춤 풀이`}
- 이름: ${ctx.profileName} (${ctx.gender || "성별 미지정"})
- 생년월일: ${ctx.birthDate || "미상"} / 현재 연령 단계: ${ctx.lifeStage.label} (${ctx.lifeStage.badge})
- 원국 명식: ${c.pillarsLabel}
- 기둥별 십성:
${c.pillarLines.map((l) => `  * ${l}`).join("\n")}
- 일주 및 중심 기운: ${c.dayPillar} (${c.dayElement}, ${c.strengthTendency})
- ★ 본인 일간 절대 고정: 위 일주(${c.dayPillar})의 첫 글자 천간만 본인 일간으로 표기하세요. 같은 오행의 다른 음양 천간(예: 임수↔계수, 갑목↔을목, 병화↔정화, 무토↔기토, 경금↔신금)으로 절대 혼동해 쓰지 마세요.
- 오행 분포: ${JSON.stringify(c.elementCounts)} / 십성 분포: ${JSON.stringify(c.sipseongCounts)}
- 계절·조후 상태: ${c.climate}
- 부족 오행(0자): ${c.missingElements.length ? c.missingElements.join(", ") : "없음"}
- 과다 오행(3자+): ${c.excessElements.length ? c.excessElements.map((e) => `${e.label} ${e.count}자`).join(", ") : "없음"}
- 원국 특이 구조: ${c.specialPatterns.length ? c.specialPatterns.join(" / ") : "균형 흐름"}
- 자녀운 핵심 요소(정통 명리):
  * 자녀별(주): ${c.childrenMyeongri.primaryStar} → 위치: ${c.childrenMyeongri.primaryStarLocations.join(", ")}
  * 보조 기운: ${c.childrenMyeongri.secondaryStar} → 위치: ${c.childrenMyeongri.secondaryStarLocations.join(", ")}
  * 자녀궁(시주): ${c.childrenMyeongri.childrenPalace} (${c.childrenMyeongri.palaceHint})
  * 보완·발복 오행: ${c.childrenMyeongri.favorableElements.join(", ")}
- 대운(${c.daeunSu ?? "-"}대운 ${c.daeunDirection}): ${JSON.stringify(c.daeunList)}
- 향후 5년 세운(2026~2030): ${JSON.stringify(c.saeunHighlights)}
${ctx.parentChildHarmony ? `- 부모(${ctx.parentChildHarmony.parentName})·자녀(${ctx.parentChildHarmony.childName}) 궁합 분석: ${JSON.stringify(ctx.parentChildHarmony)}` : ""}

[절대 원칙 — 정확성·어휘 분리·품격]
1. 서버가 계산해 준 원국·십성·오행·조후·대운·세운만 사용하세요. 없는 글자·합충·시주를 절대 지어내지 마세요.
2. ${isParent ? "부모 사주 기준이므로, 남자는 관성(자녀별)·시주(자녀궁)·식상(양육/표현), 여자는 식상(자녀별)·시주(자녀궁)·관성(뒷받침)을 정확히 교차 해석하세요. 원국이 한습·무화이거나 특정 오행이 강할 경우(예: 수다토류 등), 그 기운을 녹이고 보완해 주는 대운·세운 시기를 득자·자녀 발복 시기로 짚어 주세요." : `현재 연령 단계가 '${ctx.lifeStage.label}(${ctx.lifeStage.badge})'입니다. 반드시 이 나이에 딱 맞는 현실 주제(${ctx.lifeStage.directionFocus})로 쓰세요! 성인·청년·장년 자녀에게 '초등학생·사춘기·입시' 이야기를 쓰거나, 반대로 어린아이에게 '직장·결혼·노후' 이야기를 쓰지 마세요.`}
3. 어휘 분리 (매우 중요):
   - 본문 필드(coreSentence, archetypeTitle, traits, narrative, strengthBox, cautionBox, spectrums, parentSolutions, periods, yearlyHighlights, doList, avoidList, sampleDialogues, checklist 등)에는 한자(漢字)와 어려운 명리 전문 용어(일간·원국·명식·십성·천간·지지·지장간·정관·편관·식신·상관·비견·겁재·정인·편인·정재·편재·관성·식상·비겁·시주·대운·세운·조후·수다토류·무화 등)를 쓰지 말고, 부모가 단번에 고개를 끄덕일 수 있는 따뜻하고 생생한 일상어 해요체로 쓰세요.
   - 반대로 myeongriReason.summary(화면의 '이렇게 풀이했어요')와 evidenceLabels(3~5개 태그)에는 위 서버 계산 결과에 실제로 존재하는 본인 일간·일주·자녀별(관성/식상)·시주(자녀궁)·오행 조후·대운·세운 간지와 한자만 전문가 수준으로 명쾌하고 깊이 있게 정리하세요! (없는 간지나 다른 일간을 지어내지 마세요.)
4. 출산 수·성별·합격·질병·이혼 등을 단정 예언하거나 낙인찍지 말고, 가능성과 부모가 해줄 수 있는 현실적 방향을 제시하세요.`;
}

function buildFamilyCompatPrompt(familyCtx) {
  const siblingGuide = familyCtx.siblingTerm
    ? `등록된 자녀들의 성별 조합은 반드시 **'${familyCtx.siblingTerm}'** 호칭을 사용하세요. (절대 다른 호칭으로 잘못 쓰지 마세요!)`
    : "";

  return `당신은 대한민국 최상위 정통 자평명리학 가족·자녀운 상담가입니다.
독자는 **부모**입니다.
이번 풀이는 장단점을 기계적으로 반으로 가르는 체크리스트가 아니라, **네 사람(또는 선택된 가족)의 만세력이 한 지붕 아래에서 만났을 때 실제로 어떤 관계와 마음이 오가는지 — 자식과 가족의 입장에서 깊이 공감되게 풀어내는 이야기형 사주 풀이**입니다.

[선택된 가족 구성원 (${familyCtx.memberCount}명) 정밀 만세력 팩트]
- 선택 조합: ${familyCtx.selectionSummary}
- 구성 요약: 부모 ${familyCtx.parentCount}명 · 자녀 ${familyCtx.childCount}명 (다자녀 포함 여부: ${familyCtx.isMultiChild ? `예 (${familyCtx.siblingTerm || "자녀들"})` : "아니오"})
${siblingGuide ? `- ★ 호칭 필수 준수: ${siblingGuide}` : ""}
- ★ 핵심 가족 퍼즐 구조 (서버 자동 탐지):
${familyCtx.familyPuzzleSignals?.length ? familyCtx.familyPuzzleSignals.map((s) => `  * ${s}`).join("\n") : "  * 구성원별 오행 균형과 개별 교차 작용을 중심으로 해석하세요."}

- 구성원별 원국·십성·기질 팩트:
${JSON.stringify(familyCtx.members, null, 2)}

[구성원 간 1:1 교차 궁합 계산 결과 (서버 확정)]
${JSON.stringify(familyCtx.pairs, null, 2)}

[가족 합산 오행 분포]
- 오행 합계: ${JSON.stringify(familyCtx.familyElementTotals)}
- 강한(과다) 기운: ${familyCtx.dominantElements.length ? familyCtx.dominantElements.join(", ") : "특정 편중 없음"}
- 부족(보완) 기운: ${familyCtx.lackingElements.length ? familyCtx.lackingElements.join(", ") : "특정 결핍 없음"}

[2026~2028년 가족 연도별 운세 흐름 팩트 (서버 확정)]
${JSON.stringify(familyCtx.familyTransits, null, 2)}

============================================================
[가장 중요한 6가지 글쓰기 원칙]
============================================================

1. **장단점 이분법 금지 → '자식과 가족의 입장'에서 하나의 호흡으로 풀기**:
   - "좋은 점은 ~이고, 안 좋은 점은 ~입니다"처럼 억지로 둘로 쪼개지 마세요!
   - 대신 두 사람의 사주가 만나서 만들어 내는 **자연스러운 관계의 흐름**을 하나의 이야기로 서술하세요: 서로 끌리고 의지하는 이유 → 가까워질수록 자식이 속으로 느끼는 부담이나 어긋나는 순간 → 그 마음을 이해했을 때 관계가 한 단계 깊어지는 지점을 부드럽고 솔직하게 연결하세요.
   - 부딪히거나 서운해지는 지점도 절대 숨기지 않고 솔직하게 짚되, 비난이나 단정이 아니라 **"아, 우리 아이가 그래서 그랬구나!" 하고 무릎을 치게 만드는 따뜻한 통찰**로 풀어내세요.

2. **핵심 문장(coreSentence) 어순 규칙**:
   - 단점을 마지막에 단정 짓듯이 끝내지 마세요.
   - 반드시 **[각자의 개성·긴장 지점을 먼저 부드럽게 언급 → 서로의 빈자리를 채우며 함께 성장하는 우리 가족의 강점으로 든든하게 마무리]**하는 어순으로 쓰세요.

3. **"기운 번역체" 금지 → 살아있는 사람·관계·감정 묘사**:
   - "엄마의 강한 흙 기운이~", "아빠의 쇠 기운이~", "나무 기운이 현실 감각을~"처럼 오행 단어를 문장 주어로 기계처럼 반복하지 마세요!
   - 그 사주 구조가 실제 일상에서 만들어 내는 **말투, 반응 속도, 속마음, 애정 표현 방식, 집안 분위기**로 번역해 쓰세요.
   - *(단, 'familyBalance' 섹션에서만 집안 전체의 오행 구성을 쉬운 자연 비유로 1~2회 설명할 수 있습니다.)*

4. **맞춤 조언(oneLineTip)은 반드시 이 사주 조합에서만 나오는 고유한 행동 처방으로**:
   - 교과서식 도덕 조언("서로 존중하세요", "가족 회의를 하세요", "솔직히 대화해 보세요", "아이가 먼저 이해하려 노력해 보세요")을 절대 쓰지 마세요.
   - 독자는 부모이므로 아이에게 숙제를 주지 말고, **이 두 사람의 구체적인 성향 차이(예: 말 속도, 완벽주의, 과묵함, 독립심, 고집)에 딱 맞는 부모의 현실 행동·대화법**을 조합마다 전혀 다르게 새롭게 작성하세요.

5. **주어 방향·호칭·고유성 엄수**:
   - 부모×자녀 조합에서는 항상 **부모의 태도가 자녀 마음에 어떻게 닿는지** 주어를 정확히 잡으세요.
   - pairCards의 모든 badge와 roleTitle은 **카드마다 100% 중복 없는 고유 표현**을 쓰세요.
   - 자녀 간 호칭은 서버가 지정한 '${familyCtx.siblingTerm || "자녀들"}'을 정확히 지키세요.

6. **명리 전문어 완전 분리 (본문 0건 / myeongriReason에만 전문가 수준 수록)**:
   - myeongriReason(summary, evidenceLabels) 외의 모든 본문 필드에는 한자(漢字)와 명리 전문 용어(일지·월지·년지·시지·일간·원국·명식·십성·천간·지지·충·정충·일지 충·원진·육합·삼합·비견·겁재·식상·식신·상관·재성·정재·편재·관성·관살·정관·편관·인성·정인·편인·조후·무목·수다 등)를 단 한 글자도 쓰지 마세요.
   - 반대로 myeongriReason.summary와 evidenceLabels에는 구성원별 일주, 실제 계산된 천간합·육합·삼합·충·원진, 부모 결핍 오행 보완, 2026~2028 세운 근거와 한자를 전문가 수준으로 빠짐없이 명시하세요.

============================================================
[필드별 작성 가이드]
============================================================
- selectionSummary: "${familyCtx.selectionSummary}" 중심의 조합 이름.
- overallScore: 서버 평균 점수(${familyCtx.avgPairScore})를 기준으로 55~96 사이 정수.
- overallGrade: 조합 성격을 한눈에 보여 주는 5~14자 등급명.
- coreSentence: [긴장/개성 먼저 → 보완/강점 마무리] 어순의 40~72자 한 문장 (따옴표 없이).
- overallNarrative: **2~3개의 풍부하고 따뜻한 도입 문단** (각 3문장, 160~260자). 우리 집 네 사람(또는 선택 가족)이 한 식구로 묶였을 때 가장 먼저 눈에 띄는 가족만의 색깔과 정서적 흐름을 이야기하듯 풀어 주세요.
- pairCards: 서버 pairs 목록의 모든 핵심 조합(최대 6개, 부모×자녀 전체 + 자녀×자녀 + 부모×부모 포함)을 각각 작성.
  * score: 서버 계산 score와 ±2 이내 일치.
  * badge: 3~8자, **카드마다 100% 중복 없는 고유 별칭**.
  * roleTitle: 두 사람의 관계를 단번에 공감하게 만드는 인상적인 핵심 표현 (10~24자).
  * story: **좋은 점·안 좋은 점을 나누지 않고 하나의 호흡으로 쓰는 3~4문장 (180~290자)**. 두 사람의 만세력이 만났을 때 서로 어떤 든든한 힘이 되어 주는지, 그리고 일상의 어떤 순간에 자식(또는 상대)의 마음이 움츠러들거나 오해가 생기는지 자연스럽게 이어서 풀어 주세요.
  * childVoice: 이 관계에서 **자녀(부부 조합일 경우 서로)가 속으로 품고 있을 법한 진심 어린 속마음 한 문장** (큰따옴표 없이, 1인칭 자연스러운 구어체).
  * oneLineTip: 부모가 일상에서 바로 써먹을 수 있는 이 조합만의 구체적 행동·말투 조언 1문장.
- storyChapters: **우리 가족 만세력 심층 이야기 3개 챕터** (장단점 이분법 대신 가족 스토리 3장 구성!). 각 항목은 { tag(짧은 분류 태그), title(소름 돋는 핵심 소제목), body(2~3개의 풍부한 문단 배열, 각 150~260자), keyAdvice(이 챕터의 핵심 현실 포인트 1문장) }:
  * 1장: 이 집안의 가장 놀라운 '가족 퍼즐' (부모의 빈자리를 채우는 자녀, 가족 전체의 기운이 어떻게 맞물려 돌아가는지)
  * 2장: 자식 입장에서 들여다본 우리 아이들의 겉과 속 (겉모습과 속마음의 반전, 사랑이 때로 부담으로 바뀌는 미묘한 순간)
  * 3장: 가족이 부딪힐 때 숨통을 틔워 주는 관계의 스위치 (부모 축의 영향력, 한 부모가 막힐 때 다른 부모가 통역·중재해 주는 크로스 케어 해법)
- roleSplit: 선택된 부모 전원별로 { personLabel, recommendedRole: 맡으면 자녀와 가장 잘 통하는 구체적 역할 2가지, avoidRole: 맡으면 갈등이 커지기 쉬운 역할 2가지 }.
- multiChildInsight:
  * ${familyCtx.isMultiChild ? `자녀가 2명 이상(${familyCtx.siblingTerm || "자녀들"}) 선택되었으므로 반드시 enabled: true로 작성하세요! biasWarning(부모의 관심과 기대가 자연스럽게 쏠리기 쉬운 구조와 각 자녀가 속으로 느낄 수 있는 서운함을 따뜻하고 솔직하게 3~4문장), siblingChemistry(${familyCtx.siblingTerm || "자녀들"} 사이의 진짜 속정과 다툴 때 부모가 중립을 지키는 현실 기준 3~4문장), childCompareTable(선택된 각 자녀마다 { childName, praiseStyle: 실제 칭찬 말 예시 포함, avoidStyle: 피해야 할 훈육 방식, keyNeed: 아이가 부모에게 가장 바라는 마음 한 문장 })을 충실히 채우세요.` : "선택된 자녀가 2명 미만입니다. enabled: false, biasWarning: '', siblingChemistry: '', childCompareTable: [] 로 반환하세요."}
- familyBalance: 선택된 가족 전체 오행 구성을 쉬운 비유로 풀어 { summary: 2~3문장, dominantElementNote: 집안에 강한 기질이 주는 든든함과 무거워지기 쉬운 면, lackingElementNote: 가족에게 숨통을 틔워 줄 보완 분위기, homeAtmosphereTip: 주말·일상에서 온 가족이 함께 즐기기 좋은 분위기 환기 처방 }.
- familyTimingNotes: 서버의 familyTransits(2026~2028년) 팩트를 바탕으로 **3개 항목(2026년, 2027년, 2028년)** 작성. 각 항목은 { yearLabel, headline, detail(구성원 이름을 직접 넣어 누구에게 기회가 열리고 누가 체력·감정 여유를 챙겨야 하는지 2~3문장, 명리 용어 금지), actionTip }.
- myeongriReason: { summary: 4~6문장의 전문가급 정통 명리·한자 근거, evidenceLabels: 4~6개 핵심 명리 한자 태그 }.`;
}

function buildModePrompt(ctx, mode, extra = {}) {
  const base = buildCommonSystemContext(ctx);
  const isParent = ctx.viewMode === "parent_view";

  if (mode === "nature") {
    return `${base}

[이번 탭: 1. 자녀 인연 · 타고난 기질]
${isParent ? "부모 본인의 사주 속에 나타난 자녀 인연의 깊이, 자녀가 가질 핵심 기질, 부모가 자녀를 대할 때 자연스럽게 나타나는 모습과 유의점을 깊이 있게 풀어 주세요." : `${ctx.profileName}(${ctx.lifeStage.badge}) 본인의 타고난 기질과 내면 에너지, 강점이 빛나는 순간과 부담이 쌓일 때의 모습을 깊이 있게 풀어 주세요.`}
- coreSentence: 한눈에 들어오는 핵심 한 문장 (30~60자, 따옴표 없이).
- archetypeTitle: 기질을 상징하는 인상적인 별칭 (예: "스스로 길을 개척하는 독립 탐구형", "깊은 속정으로 단단히 성장하는 대기만성형").
- archetypeSub: 별칭을 풀어 주는 1~2문장 설명.
- traits: 핵심 기질 특징 3개 (각 15~32자).
- narrative: 2~3개의 풍부한 문단 (각 2~3문장, 120~240자).
- strengthBox: { tag: "강점·인연의 빛", title: 소제목, points: 구체적 특징 3개, tip: 부모가 살려 줄 한 줄 팁 }.
- cautionBox: { tag: "유의할 점", title: 소제목, points: 주의할 패턴 3개, tip: 균형을 잡아 줄 한 줄 팁 }.
- myeongriReason: { summary: 정통 명리·한자 근거 3~4문장 (관성/식상, 시주 자녀궁, 오행·조후 근거 필수 포함), evidenceLabels: ["명리 태그 3~5개"] }.`;
  }

  if (mode === "direction") {
    return `${base}

[이번 탭: 2. 성장 · 삶의 방향 (${ctx.lifeStage.label} 맞춤)]
핵심 초점: ${ctx.lifeStage.directionFocus}
- coreSentence: 지금 단계에서 가장 중요한 성장·삶의 방향 한 문장 (30~60자).
- stageSummary: ${ctx.lifeStage.label} 기준에서 왜 이 방향이 중요한지 1~2문장.
- spectrumTitle: 역량·기질 스펙트럼 섹션 제목 (예: "${ctx.lifeStage.label} 핵심 역량 스펙트럼").
- spectrums: 이 사주에 맞는 핵심 역량·성향 4개. 각 항목은 { label(항목명), percent(55~95 정수, 사주 특성에 맞게 차등), level("매우 높음"|"높음"|"보통"|"보완 필요"), desc(1~2문장 설명) }.
- environmentTitle: 잘 맞는 환경·활동 섹션 제목.
- environments: 이 기질이 가장 잘 살아나는 활동·환경·분야 키워드 4~5개 (짧은 태그).
- narrative: 2개의 깊이 있는 문단 (각 2~3문장).
- parentSolutions: 부모님이 이 시기에 가장 궁금해하는 핵심 고민 Q&A 3개 ({ question: "Q1. ...", answer: 구체적 2~3문장 해법 }). 반드시 '${ctx.lifeStage.label}' 나이에 딱 맞는 질문 3개로 구성하세요!
- myeongriReason: { summary: 정통 명리·한자 근거 2~4문장, evidenceLabels: ["명리 태그 3~5개"] }.`;
  }

  if (mode === "timing") {
    return `${base}

[이번 탭: 3. 앞으로의 운 · 타이밍]
핵심 초점: ${ctx.lifeStage.timingFocus}
- coreSentence: 앞으로의 큰 운의 흐름과 핵심 타이밍을 짚는 한 문장 (30~60자).
- timingSummary: 대운의 큰 방향과 앞으로 2~3년의 전환 포인트를 1~2문장으로 요약.
- favorableFlowNote: 어떤 기운·계절·시기가 들어올 때 ${isParent ? "자녀 인연(득자)이나 자녀의 큰 경사·발복" : `${ctx.profileName}의 성장과 좋은 결실`}이 강해지는지 일상어로 2문장 설명.
- periods: 저장된 대운 목록(daeunList)을 바탕으로 주요 5개 시기(가능하면 과거 기반 1개 + 현재 + 앞으로 다가올 핵심 대운들 순서대로 5개)를 작성하세요. 각 항목은 { periodLabel(예: "10~19세" 또는 실제 대운 나이구간), subLabel(예: "2020~2029년" 실제 연도), score(58~96 정수, 보완·발복 대운은 높게), tag(3~5자 예: "기반"|"상승"|"전성기"|"전환기"|"결실"), title(한 줄 제목), detail(2~3문장 구체적 풀이), actionTip(부모가 이 시기에 해줄 한 가지) }.
- yearlyHighlights: 2026~2030년 5개년 흐름을 순서대로 5개 작성하세요. 각 항목은 { year(2026~2030), signal("기회"|"안정"|"주의"), keyword(3~6자), summary(1~2문장), focusTip(한 줄 조언) }.
- narrative: 대운과 향후 세운을 연결한 종합 조언 2문단.
- myeongriReason: { summary: 대운수·대운 간지·보완 오행·2026~2030 세운 간지를 포함한 정통 명리 근거 3~4문장, evidenceLabels: ["명리 태그 3~5개"] }.`;
  }

  if (mode === "relation") {
    return `${base}

[이번 탭: 5. 자녀운 상담 · 소통 가이드 (${ctx.lifeStage.label} 맞춤)]
핵심 초점: ${ctx.lifeStage.relationFocus}
${ctx.parentChildHarmony ? `부모(${ctx.parentChildHarmony.parentName})와 자녀(${ctx.parentChildHarmony.childName})의 실제 교차 사주 궁합 데이터를 적극 반영하세요.` : "선택된 사주의 자녀궁·오행·조후 특성을 바탕으로 부모와 자녀의 관계 결 및 소통 처방을 작성하세요."}
- coreSentence: 부모와 자녀 관계의 핵심 열쇠를 짚는 한 문장 (30~60자).
- relationType: 두 사람의 관계 유형 이름 (예: "서로를 존중할 때 빛나는 수평 파트너형", "따뜻한 격려로 잠재력이 열리는 보완형").
- relationSummary: 관계 유형 설명 2문장.
- harmonyNote: 부모의 기운과 자녀의 기운이 어떻게 맞물리고 어떤 온기를 채워 주면 좋은지 2~3문장.
- doList: 관계가 깊어지는 부모의 행동 3개 ({ title, detail }).
- avoidList: 역효과가 나기 쉬운 행동 3개 ({ title, detail }).
- sampleDialogues: 실제 생활에서 바로 써먹을 수 있는 대화 비교 2개 ({ situation: 상황, avoidSay: 피할 말투, goodSay: 통하는 자연스러운 말투 }). 절대 어색한 상담원 말투를 쓰지 말고 진짜 부모·자녀 대화처럼 쓰세요.
- checklist: 이번 주부터 바로 실천할 부모 체크리스트 3개 ({ title, detail }).
- myeongriReason: { summary: 시주(자녀궁)·오행 조후·부모자녀 교차 작용을 담은 정통 명리 근거 3~4문장, evidenceLabels: ["명리 태그 3~5개"] }.`;
  }

  // followup
  const question = String(extra.question || "").trim();
  const pinnedSection = String(extra.pinnedSection || "").trim();
  const extraContext = String(extra.extraContext || "").trim();
  const history = Array.isArray(extra.history) ? extra.history.slice(-4) : [];

  return `${base}

[1:1 자녀 고민 질문 상담]
${pinnedSection ? `- 선택된 문맥: ${pinnedSection}` : ""}
${extraContext ? `- 방금 확인한 부모·자식 궁합 요약: ${extraContext}` : ""}
${history.length ? `- 이전 대화 요약: ${JSON.stringify(history)}` : ""}
- 부모님의 질문: "${question}"

[답변 작성 규칙]
1. answer: 질문에 정면으로 답하세요. 첫 문장에 핵심 결론을 분명히 말하고, 3~5문장(2~3문단, 줄바꿈으로 구분)으로 사주 특성에 맞춘 구체적 이유와 지금 바로 실천할 현실 조언을 해요체 일상어로 작성하세요. 한자·명리 용어는 쓰지 마세요.
2. reason: '이렇게 풀이했어요' 영역에 들어갈 정통 명리·한자 근거 2~3문장 (관성/식상, 시주 자녀궁, 조후, 대운/세운 근거 포함).
3. followups: 부모님이 이어서 물어보면 좋을 맞춤 후속 질문 3개 (각 15~36자).`;
}


function sanitizeFamilyCompatPlainText(str) {
  if (typeof str !== "string" || !str) return str;
  return str
    .replace(/일지\s*정충\(?正沖?\)?/g, "생활 리듬과 자존심 충돌")
    .replace(/일지\s*충으로\s*인해/g, "서로 다른 생활 리듬과 굽히지 않는 기준이 부딪혀")
    .replace(/일지\s*충/g, "생활 리듬과 자존심의 부딪힘")
    .replace(/원진\s*작용/g, "미묘한 감정 엇갈림")
    .replace(/사해충|진술충|축미충|묘유충|자오충|인신충/g, "정면 충돌 흐름")
    .replace(/진해원진|자미원진/g, "예민한 감정 엇갈림");
}

function sanitizeFamilyCompatReport(report) {
  if (!report || typeof report !== "object") return report;
  const walk = (val, key) => {
    if (key === "myeongriReason") return val;
    if (typeof val === "string") return sanitizeFamilyCompatPlainText(val);
    if (Array.isArray(val)) return val.map((item) => walk(item, ""));
    if (val && typeof val === "object") {
      const out = {};
      for (const [k, v] of Object.entries(val)) {
        out[k] = walk(v, k);
      }
      return out;
    }
    return val;
  };
  return walk(report, "");
}

export async function POST(request) {
  const startedAt = performance.now();
  try {
    const body = await request.json().catch(() => null);
    const mode = String(body?.mode || "nature").trim();
    const chartId = String(body?.chartId || "").trim();
    const forceRefresh = Boolean(body?.forceRefresh);
    const wantStream = Boolean(body?.stream);
    const requestedViewMode = String(body?.viewMode || "").trim();

    if (!VALID_MODES.has(mode)) {
      return NextResponse.json({ success: false, error: "지원하지 않는 자녀운 조회 모드입니다." }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "로그인 후 자녀운을 확인해 주세요." }, { status: 401 });
    }

    /* =====================================================================
       MODE: family_compat_history (4번 탭 저장된 가족 궁합 DB 기록 조회)
    ===================================================================== */
    if (mode === "family_compat_history") {
      const { data: rows, error: histErr } = await supabase
        .from("saju_interpretations")
        .select("id, saju_chart_id, period_key, title, structured_result, input_snapshot, prompt_version, created_at, generation_status")
        .eq("user_id", user.id)
        .eq("interpretation_type", "overall")
        .like("period_key", "children:family_compat:%")
        .eq("generation_status", "completed")
        .order("created_at", { ascending: false })
        .limit(12);

      if (histErr) throw histErr;

      const items = (rows || [])
        .filter(
          (r) =>
            r?.structured_result &&
            r?.prompt_version === FAMILY_COMPAT_PROMPT_VERSION &&
            Array.isArray(r?.structured_result?.pairCards),
        )
        .map((r) => ({
          id: r.id,
          periodKey: r.period_key,
          selectedChartIds: Array.isArray(r?.input_snapshot?.selectedChartIds)
            ? r.input_snapshot.selectedChartIds
            : [],
          selectionSummary:
            r?.input_snapshot?.selectionSummary ||
            r?.structured_result?.selectionSummary ||
            r.title ||
            "저장된 가족 궁합",
          overallScore: Number(r?.structured_result?.overallScore) || 80,
          overallGrade: String(r?.structured_result?.overallGrade || ""),
          createdAt: r.created_at,
          report: sanitizeFamilyCompatReport(r.structured_result),
        }));

      return NextResponse.json({
        success: true,
        items,
      });
    }

    /* =====================================================================
       MODE: family_compat (4번 탭: 부모·자식 자유 선택 다인 궁합)
    ===================================================================== */
    if (mode === "family_compat") {
      const rawIds = Array.isArray(body?.selectedChartIds) ? body.selectedChartIds : [];
      const uniqueIds = Array.from(
        new Set(rawIds.map((id) => String(id || "").trim()).filter(Boolean)),
      ).slice(0, 8);

      if (uniqueIds.length < 2) {
        return NextResponse.json(
          { success: false, error: "궁합을 확인할 가족을 2명 이상 선택해 주세요." },
          { status: 400 },
        );
      }

      const roleHints =
        body?.memberRoles && typeof body.memberRoles === "object" ? body.memberRoles : {};

      const { data: rows, error: rowsErr } = await supabase
        .from("saju_charts")
        .select(
          "id, engine_version, chart_data, birth_profiles(id, profile_name, birth_date, birth_time, birth_time_unknown, calendar_type, is_leap_month, gender, is_primary, relationship, profile_kind)",
        )
        .eq("user_id", user.id)
        .in("id", uniqueIds);

      if (rowsErr) throw rowsErr;
      if (!rows || rows.length < 2) {
        return NextResponse.json(
          { success: false, error: "선택하신 가족 사주 정보를 2명 이상 확인하지 못했습니다." },
          { status: 404 },
        );
      }

      // 클라이언트 선택 순서대로 정렬
      const rowById = new Map(rows.map((r) => [r.id, r]));
      const orderedRows = uniqueIds.map((id) => rowById.get(id)).filter(Boolean);

      // 본인(대표) 출생연도 기준: 배우자·자녀 관계 라벨이 누락되어도 나이차로 정확히 판별
      const primaryRow = orderedRows.find((r) => {
        const bp = Array.isArray(r.birth_profiles) ? r.birth_profiles[0] : r.birth_profiles;
        return Boolean(bp?.is_primary || String(bp?.relationship || "").toLowerCase() === "self");
      });
      const primaryBp = primaryRow
        ? Array.isArray(primaryRow.birth_profiles)
          ? primaryRow.birth_profiles[0]
          : primaryRow.birth_profiles
        : null;
      const primaryBirthYear = Number(String(primaryBp?.birth_date || "").slice(0, 4)) || null;

      const members = orderedRows.map((row) => {
        const bp = Array.isArray(row.birth_profiles) ? row.birth_profiles[0] : row.birth_profiles;
        const hint = roleHints[row.id] || {};
        const gender = normalizeGender(bp?.gender);
        const rel = String(bp?.relationship || "").toLowerCase();
        const kind = String(bp?.profile_kind || "").toLowerCase();
        const hintRoleStr = String(hint.roleLabel || "").trim();
        const birthYear = Number(String(bp?.birth_date || "").slice(0, 4)) || null;

        const isPrimary = Boolean(bp?.is_primary || rel === "self" || kind === "self");
        const isExplicitSpouse =
          rel === "spouse" ||
          rel === "partner" ||
          ["배우자", "남편", "아내", "아빠", "엄마", "부", "모"].includes(hintRoleStr) ||
          Boolean(hint.isParent);
        const isExplicitChild =
          kind === "child" ||
          ["자녀", "아들", "딸", "첫째", "둘째", "셋째"].includes(hintRoleStr) ||
          Boolean(hint.isChild);

        // 라벨이 애매한 경우 대표(본인)와의 출생연도 차이로 부모(±15년) vs 자녀(15년+ 아래) 보정
        let isParent = isPrimary || isExplicitSpouse;
        let isChild = !isParent && isExplicitChild;
        if (!isParent && !isChild && primaryBirthYear && birthYear) {
          if (birthYear - primaryBirthYear >= 15) {
            isChild = true;
          } else if (Math.abs(birthYear - primaryBirthYear) <= 15) {
            isParent = true;
          }
        }

        const rawName = String(bp?.profile_name || "").trim();
        const defaultRole = isParent
          ? gender === "남"
            ? "아빠"
            : gender === "여"
              ? "엄마"
              : "부모"
          : isChild
            ? "자녀"
            : "가족";

        const roleLabel = (hintRoleStr && hintRoleStr !== "가족" ? hintRoleStr : defaultRole).trim();
        const displayLabel =
          String(hint.displayLabel || "").trim() ||
          (isParent
            ? rawName && rawName !== "내 사주" && rawName !== roleLabel
              ? `${roleLabel}(${rawName})`
              : roleLabel
            : rawName || roleLabel);

        return {
          chartId: row.id,
          profileName: rawName || roleLabel,
          roleLabel,
          displayLabel,
          isParent,
          isChild,
          gender,
          birthDate: bp?.birth_date || "",
          birthTimeUnknown: Boolean(bp?.birth_time_unknown),
          chartData: row.chart_data,
        };
      });

      const familyCtx = buildFamilyCompatibilityContext(members);
      const sortedIds = [...uniqueIds].sort();
      const comboHash = crypto
        .createHash("sha256")
        .update(sortedIds.join("|"))
        .digest("hex")
        .slice(0, 20);
      const periodKey = `children:family_compat:v1:${comboHash}`;
      const anchorChartId = sortedIds[0];

      const compatMeta = {
        mode: "family_compat",
        selectedChartIds: uniqueIds,
        selectionSummary: familyCtx.selectionSummary,
        memberCount: familyCtx.memberCount,
        isMultiChild: familyCtx.isMultiChild,
      };

      let existingCacheRow = null;
      const { data: cachedRow } = await supabase
        .from("saju_interpretations")
        .select("id, structured_result, prompt_version, model_name, created_at, generation_status")
        .eq("user_id", user.id)
        .eq("saju_chart_id", anchorChartId)
        .eq("interpretation_type", "overall")
        .eq("period_key", periodKey)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      existingCacheRow = cachedRow || null;

      if (
        !forceRefresh &&
        cachedRow?.generation_status === "completed" &&
        cachedRow?.prompt_version === FAMILY_COMPAT_PROMPT_VERSION &&
        cachedRow?.structured_result &&
        isWithin30DayCache(cachedRow.created_at)
      ) {
        return NextResponse.json({
          success: true,
          cached: true,
          ...compatMeta,
          report: cachedRow.structured_result,
        });
      }

      const dbMs = Math.round(performance.now() - startedAt);
      const ai = getAiClient();
      const prompt = buildFamilyCompatPrompt(familyCtx);
      const config = {
        thinkingConfig: { thinkingBudget: 2048 },
        temperature: 0.5,
        maxOutputTokens: 12288,
        responseMimeType: "application/json",
        responseSchema: buildResponseSchema("family_compat"),
      };

      const saveCompatCache = async (rawReport) => {
        const report = sanitizeFamilyCompatReport(rawReport);
        try {
          const payload = {
            user_id: user.id,
            saju_chart_id: anchorChartId,
            interpretation_type: "overall",
            period_key: periodKey,
            title: report?.coreSentence || `부모·자식 궁합 (${familyCtx.selectionSummary})`,
            content: JSON.stringify(report).slice(0, 12000),
            structured_result: report,
            model_name: FORTUNE_AI_MODEL,
            prompt_version: FAMILY_COMPAT_PROMPT_VERSION,
            engine_version: orderedRows[0]?.engine_version || "manseryeok-v1",
            input_snapshot: {
              mode: "family_compat",
              selectedChartIds: uniqueIds,
              sortedChartIds: sortedIds,
              selectionSummary: familyCtx.selectionSummary,
            },
            generation_status: "completed",
            quality_status: "validated",
            is_training_approved: false,
            user_consent_for_improvement: false,
          };

          if (existingCacheRow?.id) {
            const { error: updErr } = await supabase
              .from("saju_interpretations")
              .update({ ...payload, created_at: new Date().toISOString() })
              .eq("id", existingCacheRow.id)
              .eq("user_id", user.id);
            if (updErr) console.error("부모·자식 궁합 DB 업데이트 오류:", updErr.message, updErr.code);
          } else {
            const { error: insErr } = await supabase
              .from("saju_interpretations")
              .insert(payload);
            if (insErr) console.error("부모·자식 궁합 DB 저장 오류:", insErr.message, insErr.code);
          }
        } catch (saveErr) {
          console.error("부모·자식 궁합 DB 저장 예외:", saveErr?.message || saveErr);
        }
      };

      if (wantStream) {
        return createNdjsonStreamResponse({
          ai,
          model: FORTUNE_AI_MODEL,
          contents: prompt,
          config,
          meta: { ...compatMeta, savedToDb: true },
          startedAt,
          dbMs,
          transformReport: sanitizeFamilyCompatReport,
          onComplete: saveCompatCache,
          errorMessage: "부모·자식 궁합 풀이를 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.",
        });
      }

      const response = await ai.models.generateContent({
        model: FORTUNE_AI_MODEL,
        contents: prompt,
        config,
      });
      const report = sanitizeFamilyCompatReport(parseGeminiJsonText(response.text || "{}"));
      await saveCompatCache(report);

      return NextResponse.json({
        success: true,
        cached: false,
        ...compatMeta,
        report,
      });
    }

    /* =====================================================================
       EXISTING MODES: nature, direction, timing, relation, followup
    ===================================================================== */
    if (!chartId) {
      return NextResponse.json({ success: false, error: "사주 정보를 먼저 선택하거나 등록해 주세요." }, { status: 400 });
    }
    if (mode === "followup") {
      const q = String(body?.question || "").trim();
      if (q.length < 2 || q.length > 400) {
        return NextResponse.json({ success: false, error: "질문은 2자 이상 400자 이내로 입력해 주세요." }, { status: 400 });
      }
    }

    const { data: ownedChart, error: chartError } = await supabase
      .from("saju_charts")
      .select(
        "id, engine_version, chart_data, birth_profiles(id, profile_name, birth_date, birth_time, birth_time_unknown, calendar_type, is_leap_month, gender, is_primary, relationship, profile_kind)",
      )
      .eq("id", chartId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (chartError) throw chartError;
    if (!ownedChart) {
      return NextResponse.json({ success: false, error: "선택한 사주 정보를 찾을 수 없습니다." }, { status: 404 });
    }

    const targetProfile = Array.isArray(ownedChart.birth_profiles)
      ? ownedChart.birth_profiles[0]
      : ownedChart.birth_profiles;

    const isPrimarySelf = Boolean(
      targetProfile?.is_primary ||
        targetProfile?.relationship === "self" ||
        targetProfile?.profile_kind === "self",
    );

    const viewMode =
      requestedViewMode === "parent_view" || requestedViewMode === "child_view"
        ? requestedViewMode
        : isPrimarySelf
          ? "parent_view"
          : "child_view";

    // 자녀 사주 보기일 경우, 부모(본인) 대표 사주도 함께 조회해 관계 궁합에 활용
    let parentChartData = null;
    let parentProfile = null;
    if (viewMode === "child_view") {
      try {
        const { data: allCharts } = await supabase
          .from("saju_charts")
          .select(
            "id, chart_data, birth_profiles(id, profile_name, birth_date, birth_time_unknown, gender, is_primary, relationship, profile_kind)",
          )
          .eq("user_id", user.id)
          .order("updated_at", { ascending: false })
          .limit(20);

        const primaryRow = (allCharts || []).find((row) => {
          if (row.id === ownedChart.id) return false;
          const bp = Array.isArray(row.birth_profiles) ? row.birth_profiles[0] : row.birth_profiles;
          return Boolean(bp?.is_primary || bp?.relationship === "self" || bp?.profile_kind === "self");
        });
        if (primaryRow) {
          parentChartData = primaryRow.chart_data;
          parentProfile = Array.isArray(primaryRow.birth_profiles)
            ? primaryRow.birth_profiles[0]
            : primaryRow.birth_profiles;
        }
      } catch {
        // 부모 사주 미등록 시에도 자녀 사주 단독으로 정상 진행
      }
    }

    const ctx = buildChildrenAnalysisContext({
      targetChartData: ownedChart.chart_data,
      targetProfile,
      parentChartData,
      parentProfile,
      viewMode,
    });

    const periodKey = `children:v2:${ctx.viewMode}:${ctx.lifeStage.key}:${mode}`;
    const meta = {
      mode,
      viewMode: ctx.viewMode,
      profileName: ctx.profileName,
      gender: ctx.gender,
      birthDate: ctx.birthDate,
      ageInfo: ctx.ageInfo,
      lifeStage: ctx.lifeStage,
      pillarsLabel: ctx.core.pillarsLabel,
      dayPillar: ctx.core.dayPillar,
      hasParentHarmony: Boolean(ctx.parentChildHarmony),
      parentName: ctx.parentChildHarmony?.parentName || "",
    };

    // 1) followup 모드가 아닐 때는 30일 DB 캐시 확인
    let existingCacheRow = null;
    if (mode !== "followup") {
      const { data: cachedRow } = await supabase
        .from("saju_interpretations")
        .select("id, structured_result, prompt_version, model_name, created_at, generation_status")
        .eq("user_id", user.id)
        .eq("saju_chart_id", ownedChart.id)
        .eq("interpretation_type", "overall")
        .eq("period_key", periodKey)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      existingCacheRow = cachedRow || null;

      if (
        !forceRefresh &&
        cachedRow?.generation_status === "completed" &&
        cachedRow?.prompt_version === PROMPT_VERSION &&
        cachedRow?.structured_result &&
        isWithin30DayCache(cachedRow.created_at)
      ) {
        return NextResponse.json({
          success: true,
          cached: true,
          ...meta,
          report: cachedRow.structured_result,
        });
      }
    }

    const dbMs = Math.round(performance.now() - startedAt);
    const ai = getAiClient();
    const prompt = buildModePrompt(ctx, mode, {
      question: body?.question,
      pinnedSection: body?.pinnedSection,
      extraContext: body?.extraContext,
      history: body?.history,
    });

    const config = {
      thinkingConfig: { thinkingBudget: 0 },
      temperature: mode === "followup" ? 0.55 : 0.45,
      maxOutputTokens: mode === "followup" ? 4096 : 8192,
      responseMimeType: "application/json",
      responseSchema: buildResponseSchema(mode),
    };

    const saveCache = async (report) => {
      if (mode === "followup") return;
      try {
        const payload = {
          user_id: user.id,
          saju_chart_id: ownedChart.id,
          interpretation_type: "overall",
          period_key: periodKey,
          title: report?.coreSentence || `${ctx.profileName} 자녀운 (${mode})`,
          content: JSON.stringify(report).slice(0, 12000),
          structured_result: report,
          model_name: FORTUNE_AI_MODEL,
          prompt_version: PROMPT_VERSION,
          engine_version: ownedChart.engine_version || "manseryeok-v1",
          input_snapshot: {
            chartId: ownedChart.id,
            viewMode: ctx.viewMode,
            lifeStage: ctx.lifeStage.key,
            mode,
            pillarsLabel: ctx.core.pillarsLabel,
          },
          generation_status: "completed",
          quality_status: "validated",
          is_training_approved: false,
          user_consent_for_improvement: false,
        };

        if (existingCacheRow?.id) {
          const { error: updErr } = await supabase
            .from("saju_interpretations")
            .update({ ...payload, created_at: new Date().toISOString() })
            .eq("id", existingCacheRow.id)
            .eq("user_id", user.id);
          if (updErr) console.error("자녀운 DB 업데이트 오류:", updErr.message, updErr.code);
        } else {
          const { error: insErr } = await supabase
            .from("saju_interpretations")
            .insert(payload);
          if (insErr) console.error("자녀운 DB 저장 오류:", insErr.message, insErr.code);
        }
      } catch (saveErr) {
        console.warn("자녀운 캐시 저장 경고:", saveErr?.message || saveErr);
      }
    };

    if (wantStream && mode !== "followup") {
      return createNdjsonStreamResponse({
        ai,
        model: FORTUNE_AI_MODEL,
        contents: prompt,
        config,
        meta,
        startedAt,
        dbMs,
        onComplete: saveCache,
        errorMessage: "자녀운 풀이를 생성하지 못했습니다. 잠시 후 다시 시도해 주세요.",
      });
    }

    const response = await ai.models.generateContent({
      model: FORTUNE_AI_MODEL,
      contents: prompt,
      config,
    });
    const report = parseGeminiJsonText(response.text || "{}");
    await saveCache(report);
    if (mode === "followup" && report?.answer) {
      await recordUnifiedChatTurn({
        supabase,
        userId: user.id,
        chartId: ownedChart.id,
        serviceKey: "children",
        question: String(body?.question || "").trim(),
        headline: ctx?.profileName ? `${ctx.profileName} 자녀운 상담` : "자녀운 상담",
        answer: String(report.answer || ""),
        reason: String(report.reason || ""),
        followups: Array.isArray(report.followups) ? report.followups : [],
        dayPillar: ctx?.core?.dayPillar || "",
        gender: ctx?.gender || "",
        birthDate: ctx?.birthDate || "",
      });
    }

    return NextResponse.json({
      success: true,
      cached: false,
      ...meta,
      report,
    });
  } catch (err) {
    console.error("자녀운 API 오류:", err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : "자녀운 풀이를 불러오는 중 오류가 발생했습니다.",
      },
      { status: 500 },
    );
  }
}
