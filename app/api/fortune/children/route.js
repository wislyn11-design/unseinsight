import { GoogleGenAI } from "@google/genai";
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
import { buildChildrenAnalysisContext } from "@/app/lib/fortune/children-analysis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT || "906229574147";
const PROMPT_VERSION = "children-v2.0-all-age-myeongri";
const VALID_MODES = new Set(["nature", "direction", "timing", "relation", "followup"]);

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

[이번 탭: 4. 부모 관계 · 소통 상담 (${ctx.lifeStage.label} 맞춤)]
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
  const history = Array.isArray(extra.history) ? extra.history.slice(-4) : [];

  return `${base}

[1:1 자녀 고민 질문 상담]
${pinnedSection ? `- 선택된 문맥: ${pinnedSection}` : ""}
${history.length ? `- 이전 대화 요약: ${JSON.stringify(history)}` : ""}
- 부모님의 질문: "${question}"

[답변 작성 규칙]
1. answer: 질문에 정면으로 답하세요. 첫 문장에 핵심 결론을 분명히 말하고, 3~5문장(2~3문단, 줄바꿈으로 구분)으로 사주 특성에 맞춘 구체적 이유와 지금 바로 실천할 현실 조언을 해요체 일상어로 작성하세요. 한자·명리 용어는 쓰지 마세요.
2. reason: '이렇게 풀이했어요' 영역에 들어갈 정통 명리·한자 근거 2~3문장 (관성/식상, 시주 자녀궁, 조후, 대운/세운 근거 포함).
3. followups: 부모님이 이어서 물어보면 좋을 맞춤 후속 질문 3개 (각 15~36자).`;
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
    if (!chartId) {
      return NextResponse.json({ success: false, error: "사주 정보를 먼저 선택하거나 등록해 주세요." }, { status: 400 });
    }
    if (mode === "followup") {
      const q = String(body?.question || "").trim();
      if (q.length < 2 || q.length > 400) {
        return NextResponse.json({ success: false, error: "질문은 2자 이상 400자 이내로 입력해 주세요." }, { status: 400 });
      }
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ success: false, error: "로그인 후 자녀운을 확인해 주세요." }, { status: 401 });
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
