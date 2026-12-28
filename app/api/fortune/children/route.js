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
const FAMILY_COMPAT_PROMPT_VERSION = "children-family-compat-v3.0-vivid";
const VALID_MODES = new Set(["nature", "direction", "timing", "relation", "family_compat", "followup"]);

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
          goodSummary: STR,
          hardTruthSummary: STR,
          oneLineTip: STR,
        }),
      ),
      goodBox: objSchema({
        tag: STR,
        title: STR,
        points: arrSchema(STR),
        tip: STR,
      }),
      hardTruthBox: objSchema({
        tag: STR,
        title: STR,
        points: arrSchema(STR),
        triggerSituation: STR,
        tip: STR,
      }),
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
   - 반대로 myeongriReason.summary(화면의 '이렇게 풀이했어요')와 evidenceLabels(3~5개 태그)에는 위 정통 명리 근거와 한자(예: 관성(土·편관), 시주(壬子·자녀궁), 무화(無火), 수다토류(水多土流), 대운·세운 간지 등)를 전문가 수준으로 명쾌하고 깊이 있게 정리하세요!
4. 출산 수·성별·합격·질병·이혼 등을 단정 예언하거나 낙인찍지 말고, 가능성과 부모가 해줄 수 있는 현실적 방향을 제시하세요.`;
}

function buildFamilyCompatPrompt(familyCtx) {
  const siblingGuide = familyCtx.siblingTerm
    ? `등록된 자녀들의 성별 조합은 반드시 **'${familyCtx.siblingTerm}'** 호칭을 사용하세요. (절대 다른 호칭으로 잘못 쓰지 마세요!)`
    : "";

  return `당신은 대한민국 최상위 정통 자평명리학 가족·부모자녀 궁합 상담가입니다.
독자는 **부모**입니다.
부모가 이 글을 읽는 순간 "AI가 사주 단어만 번역해 놓은 것 같다"가 아니라, **"어머, 우리 집 거실을 CCTV로 보고 쓴 것처럼 소름 돋는다"**고 느끼게 써야 합니다.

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
[가장 중요한 6가지 글쓰기 철칙 — 반드시 지키세요!]
============================================================

1. **핵심 문장(coreSentence) 어순·톤 규칙 (최우선)**:
   - 단점을 마지막에 단정 짓듯이 끝내지 마세요! (금지 예: "~부딪혀 오해가 쌓이기 쉬운 가족입니다", "~정면충돌할 위험이 큰 가족입니다")
   - 반드시 **[주의·긴장 요소를 먼저 부드럽게 언급 → 우리 가족만의 핵심 강점과 보완의 힘으로 든든하게 마무리]**하는 구조로 쓰세요.
   - 좋은 예: "각자의 뚜렷한 기준과 예민함이 부딪힐 때도 있지만, 서로의 빈자리를 기가 막히게 채워 주며 함께 단단해지는 가족궁합입니다."

2. **"기운 번역체" 금지 → "살아있는 집안 장면·성격·속마음 대사"로 쓰기**:
   - 금지 문체: "엄마의 강한 흙 기운이 첫째의 깊은 생각을 현실로 만들고...", "아빠의 쇠 기운은 둘째의 압박을 지혜로 바꾸고...", "나무 기운이 현실 감각을 채워줍니다"처럼 **'흙 기운·나무 기운·쇠 기운·물 기운·불 기운'을 문장 주어로 기계처럼 반복하지 마세요!**
   - 대신 그 오행·십성이 실제 집안에서 만들어 내는 **말투, 반응 속도, 표정, 행동 패턴, 속마음 대사**로 풀어쓰세요.
   - 좋은 문체 예:
     * "가까울수록 감정이 예민하게 얽혀, 엄마의 애정 어린 잔소리가 첫째에겐 숨 막히는 간섭으로 꽂히며 말 한마디에 크게 서운해지기 쉽습니다."
     * "아빠는 직설적으로 핵심만 빨리 말하고 둘째는 충분히 납득될 때까지 속으로 삭이는 편이라, 오해가 쌓여도 서로 묻지 않고 어색한 거리감이 생기기 쉽습니다."
     * "겉으로는 순하고 조용해 보여도 속에는 자기만의 기준과 고집이 단단한 아이라, 재촉할수록 입을 다물고 버팁니다."
   - *(단, 'familyBalance(우리 집 기운 밸런스)' 섹션에서만 집안 전체의 물·흙·나무·불·쇠 비율을 일상 비유와 함께 1~2회 자연스럽게 언급할 수 있습니다.)*

3. **독자는 '부모'입니다 — 아이에게 숙제 주지 말고, 부모가 오늘 쓸 '구체적 행동·대사'를 주세요**:
   - 금지 팁: "첫째는 엄마의 진심을 헤아려보세요", "둘째는 아빠에게 솔직하게 의견을 말하는 연습을 해보세요", "가족 회의 시간을 정해 나누세요", "서로의 방식을 존중하며 한 발짝 물러서는 지혜가 필요해요", "서로의 의도를 먼저 물어보세요" 같은 **추상적 도덕 조언·양비론·교과서 문장 전면 금지!**
   - 좋은 팁 예 (구체적 시간·행동·실제 대사 포함):
     * "훈계 직후엔 30분만 떨어져 감정을 식힌 뒤 짧게 다독여 주세요."
     * "결과 지적보다 '네 생각은 어떠니?'로 선택권을 먼저 넘겨 주세요."
     * "'지금 당장 해' 대신 마감 시간만 정해 두고 과정은 믿고 맡겨 보세요."
     * "훈육보다 운동·체험·드라이브처럼 어깨를 나란히 하는 시간을 먼저 늘리세요."
     * "아이들 앞에서는 절대 이견을 보이지 말고, 두 분이 먼저 조율한 뒤 전달하세요."

4. **부모 × 자녀 주어 방향 엄수 (절대 뒤집지 마세요)**:
   - 부모×자녀 조합에서는 항상 **부모의 관심·기준·잔소리가 자녀에게 어떻게 닿는지**, 그리고 **자녀의 반응(예민함·침묵·순응)이 부모에게 어떻게 보이는지** 주어를 정확히 잡으세요. ("엄마가 아이의 생각을 간섭으로 느낀다"처럼 부모·자녀를 거꾸로 쓰면 안 됩니다!)

5. **카드별 뱃지·표현 중복 절대 금지**:
   - pairCards의 모든 카드 badge는 **전부 서로 다른 고유 별칭**을 쓰세요. (예: "애증의 단짝", "든든한 이끌림", "속정 깊은 조력", "신중한 거리감", "겉바속촉 남매", "온도 보완 부부" — 절대 같은 뱃지 2번 이상 쓰지 마세요!)
   - "속 깊은 압박을 뚫어 숨통을 틔워주는", "부족한 현실 감각을 채워주는" 같은 같은 구절을 여러 카드나 섹션에 복붙하지 마세요. 조합마다 전혀 다른 생활 장면과 표현을 쓰세요.

6. **명리 전문어 완전 분리 (본문 0건 / myeongriReason에만 전문가 수준 수록)**:
   - myeongriReason(summary, evidenceLabels) 외의 **모든 본문 필드**에는 한자(漢字)는 물론이고, **일지·월지·년지·시지·일간·원국·명식·십성·천간·지지·충·정충·일지 충·원진·육합·삼합·비견·겁재·식상·식신·상관·재성·정재·편재·관성·관살·정관·편관·인성·정인·편인·조후·무목·수다** 같은 명리 전문 용어를 **단 한 글자도 쓰지 마세요!**
   - 반대로 myeongriReason.summary와 evidenceLabels에는 구성원별 일주, 실제 계산된 천간합·육합·삼합·충·원진, 부모 무오행 보완, 2026~2028 세운 충·합 근거와 한자를 전문가 수준으로 빠짐없이 명시하세요.

============================================================
[필드별 작성 가이드]
============================================================
- selectionSummary: "${familyCtx.selectionSummary}" 중심의 조합 이름.
- overallScore: 서버 평균 점수(${familyCtx.avgPairScore})를 기준으로 55~96 사이 정수.
- overallGrade: 조합 성격을 한눈에 보여 주는 5~14자 등급명 (예: "든든한 보완형 (애정·고집 공존)").
- coreSentence: **[주의·긴장 먼저 → 강점·보완 마무리]** 어순의 40~72자 한 문장 (따옴표 없이, 단정적 부정 어미 금지).
- overallNarrative: **3~4개의 깊이 있고 생생한 문단** (각 3~4문장, 180~300자).
  * 1문단: 이 집안만의 가장 인상적인 '가족 퍼즐'(예: 부모 둘 다 없는 유연함을 특정 자녀가 채우는 구조, 그로 인해 그 자녀에게 본능적으로 기대가 몰리는 이유와 '다듬어 주는 부모 vs 박수 쳐 주는 관객' 같은 생생한 비유).
  * 2문단: 각 자녀의 '겉모습과 속마음의 반전'(예: 순해 보이지만 속은 단단한 아이, 눈치 빠르고 맞추려다 갑자기 문 닫는 아이)과 부모와의 반응 속도·감정선 차이.
  * 3문단: 부모(또는 부부)의 기질이 집안 분위기의 스위치가 되는 이유와 **크로스 케어**(한 부모가 특정 자녀와 감정선이 엉킬 때 다른 부모가 중재·통역해 주는 현실 해법).
- pairCards: 서버 pairs 목록의 모든 핵심 조합(최대 6개, 부모×자녀 전체 + 자녀×자녀 + 부모×부모 포함)을 각각 작성.
  * score: 서버 계산 score와 ±2 이내 일치.
  * badge: 3~8자, **카드마다 100% 중복 없는 고유 별칭**.
  * roleTitle: 두 사람의 실제 케미를 짚는 8~20자 소제목.
  * goodSummary: 오행 단어 나열 대신, 두 사람이 일상에서 실제로 어떻게 서로를 살리고 힘이 되는지 구체적 1~2문장.
  * hardTruthSummary: 돌려 말하지 말고 실제로 부딪히는 말투·감정선·오해 장면을 부모·자녀 주어가 정확히 맞게 1~2문장 직설 작성.
  * oneLineTip: 부모가 오늘 바로 실행할 구체적 행동·시간·대사 1문장 (아이 숙제형·교과서형 금지).
- goodBox: { tag: "좋은 점 · 시너지", title: 소제목, points: 구체적 장점 3개(각 1~2문장, '소제목: 설명' 형식으로 생활 장면 중심, 오행 단어 나열 금지), tip: 가족이 함께 해볼 구체적 루틴 1문장 }.
- hardTruthBox: { tag: "안 좋은 점 · 직설 팩트", title: 소제목, points: 숨김없이 짚는 현실 갈등·지뢰밭 3개(각 1~2문장, '소제목: 설명' 형식, 속마음 대사 포함), triggerSituation: 시험·진로·생활 습관 등 실제 집안에서 갈등이 가장 크게 터지는 연쇄 장면 2문장, tip: 질문형 말투 전환이나 응원 비율 조정 등 즉각 적용할 구체적 처방 1~2문장 }.
- roleSplit: 선택된 부모 전원별로 { personLabel, recommendedRole: 맡으면 진짜 잘 통하는 구체적 역할 2~3가지(자녀별 크로스 케어 포함), avoidRole: 맡으면 역효과가 터지는 구체적 역할 2가지 }.
- multiChildInsight:
  * ${familyCtx.isMultiChild ? `자녀가 2명 이상(${familyCtx.siblingTerm || "자녀들"}) 선택되었으므로 반드시 enabled: true로 작성하세요! biasWarning(부모의 관심·기대·잔소리가 어느 쪽에 쏠리고 어느 쪽에 조용한 서운함이 쌓이는지 각 자녀의 속마음 대사를 넣어 3~4문장), siblingChemistry(${familyCtx.siblingTerm || "자녀들"} 사이의 속정과 다투는 패턴, 부모가 서열을 들이대지 않고 중재하는 구체적 1분 기준 3~4문장), childCompareTable(선택된 각 자녀마다 { childName, praiseStyle: 실제 칭찬 대사 예시 포함, avoidStyle: 절대 통하지 않는 훈육 방식, keyNeed: 큰따옴표로 된 자녀 속마음 한 문장 })을 풍부하게 채우세요.` : "선택된 자녀가 2명 미만입니다. enabled: false, biasWarning: '', siblingChemistry: '', childCompareTable: [] 로 반환하세요."}
- familyBalance: 선택된 구성원 합산 오행 비율을 일상어와 쉬운 비유로 풀어 { summary: 2~3문장, dominantElementNote: 집안에 강한 기질과 책임·성과 중심으로 무거워지기 쉬운 부작용, lackingElementNote: 부족해서 의식적으로 채워야 할 분위기, homeAtmosphereTip: 주말·일상에서 평가 없이 숨통을 틔우는 구체적 환기 처방 }.
- familyTimingNotes: 서버의 familyTransits(2026~2028년) 팩트를 바탕으로 **3개 항목(2026년, 2027년, 2028년)** 작성. 각 항목은 { yearLabel(예: "2026년 · 기회와 열기가 오르는 해"), headline(한 줄 핵심), detail(누구에게 일·진로·활동의 기회가 열리고 누가 체력 소진·예민함·과로를 조심해야 하는지 구성원 이름을 직접 넣어 2~3문장, 명리 용어 금지), actionTip(그 해 우리 가족이 챙길 핵심 1가지) }.
- myeongriReason: { summary: 4~6문장의 전문가급 정통 명리·한자 근거 (각 구성원 일주·오행, 실제 계산된 천간합·육합·삼합·충·원진, 부모 무오행 보완 및 2026~2028 세운 충·합 근거 포함), evidenceLabels: 4~6개 핵심 명리 한자 태그 }.`;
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
              selectedChartIds: sortedIds,
              selectionSummary: familyCtx.selectionSummary,
            },
            generation_status: "completed",
            quality_status: "validated",
            is_training_approved: false,
            user_consent_for_improvement: false,
          };

          if (existingCacheRow?.id) {
            await supabase
              .from("saju_interpretations")
              .update(payload)
              .eq("id", existingCacheRow.id)
              .eq("user_id", user.id);
          } else {
            await supabase.from("saju_interpretations").insert(payload);
          }
        } catch (saveErr) {
          console.warn("부모·자식 궁합 캐시 저장 경고:", saveErr?.message || saveErr);
        }
      };

      if (wantStream) {
        return createNdjsonStreamResponse({
          ai,
          model: FORTUNE_AI_MODEL,
          contents: prompt,
          config,
          meta: compatMeta,
          startedAt,
          dbMs,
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
          await supabase
            .from("saju_interpretations")
            .update(payload)
            .eq("id", existingCacheRow.id)
            .eq("user_id", user.id);
        } else {
          await supabase.from("saju_interpretations").insert(payload);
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
