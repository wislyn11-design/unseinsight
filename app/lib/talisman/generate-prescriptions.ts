const STEMS = ["갑", "을", "병", "정", "무", "기", "경", "신", "임", "계"];
const BRANCHES = ["자", "축", "인", "묘", "진", "사", "오", "미", "신", "유", "술", "해"];
const STEMS_HANJA = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
const BRANCHES_HANJA = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];

export type GeneratedDayPrescription = {
  dayNumber: number;
  targetDate: string; // YYYY-MM-DD
  iljin: string;      // 예: 병술(丙戌)
  quote: string;      // 45~65자 절충형 잠언
  actionTip: string;  // 쉬운 오늘 실천 한마디
  metaphorTag: string;
};

export type GeneratePrescriptionInput = {
  recipientName: string;
  monthId: string;
  hanja: string;
  cautionTitle: string;
  cautionDetail?: string;
  sajuSummary?: string;
  startDate: string; // YYYY-MM-DD (KST)
  previousQuotes: string[];
  previousMetaphors: string[];
};

export function getTodayKstString(): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "12";
  const d = parts.find((p) => p.type === "day")?.value ?? "14";
  return `${y}-${m}-${d}`;
}

export function addDaysToDateString(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + offsetDays));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(utc.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

// 2024-01-01 = 갑자(甲子, index 0), epoch day = 19723 기준 정확한 60갑자 일진 계산
export function getIljinForDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const epochDays = Math.floor(Date.UTC(y, (m || 1) - 1, d || 1) / 86_400_000);
  const idx = (((epochDays - 19723) % 60) + 60) % 60;
  const stemIdx = idx % 10;
  const branchIdx = idx % 12;
  return `${STEMS[stemIdx]}${BRANCHES[branchIdx]}(${STEMS_HANJA[stemIdx]}${BRANCHES_HANJA[branchIdx]})`;
}

export function build30DaySchedule(startDate: string) {
  return Array.from({ length: 30 }, (_, i) => {
    const targetDate = addDaysToDateString(startDate, i);
    return {
      dayNumber: i + 1,
      targetDate,
      iljin: getIljinForDate(targetDate),
    };
  });
}

// API 키 누락·일시 장애 시에도 결제가 중단되지 않도록 하는 절충형 예비 30일 처방
const FALLBACK_POOL: { quote: string; actionTip: string; metaphorTag: string }[] = [
  { quote: "깊은 물일수록 소리를 내지 않습니다. 오늘 삼킨 한마디가 내일의 나를 지키는 가장 단단한 방패가 됩니다.", actionTip: "중요한 답장을 보내기 전 10초만 숨 고르기", metaphorTag: "깊은 물" },
  { quote: "안개가 짙을 땐 빨리 걷는 것보다 잠시 멈추는 것이 빠릅니다. 하루 미룬 결정이 더 맑은 길을 열어줍니다.", actionTip: "오늘 급하게 들어온 제안은 내일 아침에 답하기", metaphorTag: "안개" },
  { quote: "빈 그릇이어야 새 복이 담깁니다. 잠깐의 망설임으로 지갑을 닫을 때 진짜 필요한 재물이 제자리를 찾습니다.", actionTip: "장바구니에 담은 물건 오늘 밤까지만 보류하기", metaphorTag: "빈 그릇" },
  { quote: "바람이 거셀수록 나무는 가지 대신 뿌리에 힘을 줍니다. 바깥의 소음을 끄고 내 마음의 온도를 먼저 챙기세요.", actionTip: "오후 중 10분간 스마트폰 없이 조용히 쉬기", metaphorTag: "나무 뿌리" },
  { quote: "돌부리에 걸려도 시선을 멀리 두면 다시 걸을 수 있습니다. 작은 서운함에 오늘의 좋은 흐름을 넘겨주지 마세요.", actionTip: "불편했던 대화는 곱씹지 말고 할 일 한 가지 끝내기", metaphorTag: "돌부리" },
  { quote: "달은 차고 기울어도 제 궤도를 잃지 않습니다. 남의 속도에 흔들리지 않고 내 걸음을 지킬 때 운이 단단해집니다.", actionTip: "오늘 꼭 끝낼 일 2가지만 적어 차분히 해내기", metaphorTag: "달의 궤도" },
  { quote: "잔잔한 수면에만 하늘이 온전히 비칩니다. 감정이 올라온 순간엔 결론을 미루고 마음이 가라앉기를 기다리세요.", actionTip: "화가 날 땐 메모장에 먼저 적고 바로 보내지 않기", metaphorTag: "수면" },
  { quote: "등불은 어두울수록 멀리 비춥니다. 막막해 보이는 오늘의 작은 성실함이 머지않아 큰 귀인을 부르는 빛이 됩니다.", actionTip: "미뤄뒀던 작은 정리나 연락 한 건 가볍게 마치기", metaphorTag: "등불" },
  { quote: "꽉 쥔 손에서는 모래가 새어나가지만 펼친 손에는 복이 머뭅니다. 지나친 욕심을 한 뼘 내려놓으면 길이 트입니다.", actionTip: "완벽하게 하려는 부담을 내려놓고 80점으로 만족하기", metaphorTag: "모래" },
  { quote: "오래된 우물도 물을 퍼내야 새 물이 고입니다. 묵은 걱정과 불필요한 인연을 비워내면 새로운 기운이 찾아옵니다.", actionTip: "지갑 속 오래된 영수증과 안 쓰는 메모 비우기", metaphorTag: "우물" },
  { quote: "겨울 땅속에서 씨앗은 조용히 봄을 준비합니다. 당장 눈에 보이는 성과가 없어도 오늘의 인내는 결코 헛되지 않습니다.", actionTip: "스스로에게 오늘도 잘 버텨냈다고 한마디 건네기", metaphorTag: "씨앗" },
  { quote: "높은 산을 오를 땐 정상보다 발밑의 한 걸음을 봅니다. 먼 미래의 불안을 접고 지금 눈앞의 한 시간에만 집중하세요.", actionTip: "지금 당장 할 수 있는 15분짜리 일 하나 시작하기", metaphorTag: "산길" },
  { quote: "맑은 종소리는 비어 있는 공간에서 울려 퍼집니다. 말을 줄이고 상대의 이야기에 귀를 열면 오해가 저절로 풀립니다.", actionTip: "대화할 때 상대 말이 완전히 끝난 뒤 2초 뒤 답하기", metaphorTag: "종소리" },
  { quote: "거센 강물도 바위를 만나면 돌아서 바다로 갑니다. 억지로 밀어붙이지 않고 한 걸음 물러설 때 더 좋은 수가 보입니다.", actionTip: "막히는 일은 잠시 덮고 산책 뒤 다시 들여다보기", metaphorTag: "강물" },
  { quote: "따뜻한 볕은 굳은 땅을 말없이 녹입니다. 날 선 지적보다 부드러운 안부 한마디가 오늘의 구설을 비켜가게 합니다.", actionTip: "가까운 사람에게 고맙다는 짧은 인사 먼저 보내기", metaphorTag: "햇볕" },
  { quote: "나침반 바늘이 잠시 떨려도 결국 북쪽을 가리킵니다. 마음이 흔들릴 땐 남의 말이 아니라 내 원칙을 다시 확인하세요.", actionTip: "결정 전 장점 두 가지와 주의점 두 가지 적어보기", metaphorTag: "나침반" },
  { quote: "이슬이 모여 큰 시내를 이룹니다. 오늘 아낀 작은 지출과 정돈된 습관이 이번 달의 재물 누수를 막아줍니다.", actionTip: "어제와 오늘 쓴 소비 내역 3줄만 차분히 훑어보기", metaphorTag: "이슬" },
  { quote: "처마 밑에 잠시 비를 피하는 것은 멈춤이 아니라 지혜입니다. 컨디션이 무거울 땐 무리하지 말고 기력을 아끼세요.", actionTip: "오늘 밤 평소보다 30분 일찍 잠자리에 들기", metaphorTag: "처마" },
  { quote: "거울을 닦아야 내 얼굴이 선명히 보입니다. 바쁜 하루 속에서도 잠깐 멈춰 내 마음을 들여다보면 실수가 줄어듭니다.", actionTip: "점심 식사 후 5분간 창밖을 보며 심호흡하기", metaphorTag: "거울" },
  { quote: "노를 급히 저으면 배가 제자리에서 돕니다. 조급함이 올라올수록 호흡을 길게 내쉬면 흐름이 다시 내 편이 됩니다.", actionTip: "4초 들이마시고 6초 내쉬는 호흡 다섯 번 하기", metaphorTag: "노와 배" },
  { quote: "향기로운 꽃은 제자리를 지켜도 벌과 나비가 찾아옵니다. 억지로 맞추려 애쓰지 않아도 진심은 결국 알아보는 이가 있습니다.", actionTip: "무리한 부탁은 정중하게 가능한 선만 말씀드리기", metaphorTag: "꽃향기" },
  { quote: "단단한 둑도 작은 개미구멍에서 무너집니다. 익숙한 일일수록 마지막 한 번 더 확인하는 습관이 큰 화를 막아줍니다.", actionTip: "오늘 보내는 문서·금액·일정을 한 번 더 점검하기", metaphorTag: "둑" },
  { quote: "구름이 해를 잠시 가려도 하늘의 빛은 사라지지 않습니다. 오늘의 답답함은 지나가는 구름일 뿐이니 마음을 놓으세요.", actionTip: "내가 바꿀 수 없는 걱정은 오늘 하루 내려놓기", metaphorTag: "구름과 해" },
  { quote: "잘 익은 벼일수록 고개를 낮춥니다. 일이 잘 풀릴수록 말투를 부드럽게 낮추면 시기하는 기운이 가까이 오지 못합니다.", actionTip: "요청할 때 부탁드린다는 한마디를 꼭 덧붙이기", metaphorTag: "벼이삭" },
  { quote: "돌다리를 두드려 건너는 걸음은 느려 보여도 가장 안전합니다. 확인되지 않은 소문과 급한 금전 약속은 오늘 피하세요.", actionTip: "돈과 계약 관련 약속은 반드시 글로 남겨두기", metaphorTag: "돌다리" },
  { quote: "밤이 깊어야 새벽별이 또렷이 빛납니다. 힘든 고비를 차분히 건너온 오늘의 인내가 다음 달의 든든한 복이 됩니다.", actionTip: "따뜻한 물이나 차 한 잔 마시며 몸의 긴장 풀기", metaphorTag: "새벽별" },
  { quote: "솔바람은 막힌 창을 열어야 방 안으로 들어옵니다. 고집을 조금만 접고 다른 시선을 받아들이면 막힌 일이 풀립니다.", actionTip: "상대 의견에 그럴 수도 있겠다고 한 번 공감하기", metaphorTag: "솔바람" },
  { quote: "단풍은 찬바람을 견딘 뒤에야 비로소 곱게 물듭니다. 이번 달의 작은 시련은 당신의 그릇을 넓혀주는 시간입니다.", actionTip: "오늘 감사했던 작은 일 두 가지만 떠올려 보기", metaphorTag: "단풍" },
  { quote: "긴 항해 끝에는 언제나 잔잔한 포구가 기다립니다. 흔들리지 않고 지켜온 하루하루가 어느새 단단한 운의 바탕이 되었습니다.", actionTip: "이번 달 잘 넘긴 선택 하나를 떠올리며 스스로 격려하기", metaphorTag: "포구" },
  { quote: "한 달을 맑게 건너온 마음에는 새 복이 머물 자리가 넓어집니다. 오늘의 평온을 안고 다가올 새 달의 문을 여세요.", actionTip: "다음 달 가장 집중하고 싶은 목표 한 줄 적어두기", metaphorTag: "새 문" },
];

function buildFallbackPrescriptions(startDate: string): GeneratedDayPrescription[] {
  const schedule = build30DaySchedule(startDate);
  return schedule.map((day, idx) => {
    const item = FALLBACK_POOL[idx % FALLBACK_POOL.length];
    return {
      dayNumber: day.dayNumber,
      targetDate: day.targetDate,
      iljin: day.iljin,
      quote: item.quote,
      actionTip: item.actionTip,
      metaphorTag: item.metaphorTag,
    };
  });
}

function cleanQuote(raw: string): string {
  return raw
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export async function generate30DayTalismanPrescriptions(
  input: GeneratePrescriptionInput,
): Promise<{
  items: GeneratedDayPrescription[];
  aiStatus: "completed" | "fallback";
  aiModel: string;
  aiError?: string;
}> {
  const schedule = build30DaySchedule(input.startDate);
  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  const model = process.env.GEMINI_TALISMAN_MODEL || process.env.GEMINI_MODEL || "gemini-2.5-flash";

  if (!apiKey) {
    return {
      items: buildFallbackPrescriptions(input.startDate),
      aiStatus: "fallback",
      aiModel: model,
      aiError: "GEMINI_API_KEY 환경 변수가 설정되지 않아 기본 처방으로 저장되었습니다.",
    };
  }

  // 최근 12개월간 해당 고객이 받았던 문구·비유를 금지 목록으로 구성
  const bannedQuotes = input.previousQuotes.slice(0, 60);
  const bannedMetaphors = Array.from(
    new Set(input.previousMetaphors.map((m) => m.trim()).filter(Boolean)),
  ).slice(0, 40);

  const scheduleText = schedule
    .map((d) => `${d.dayNumber}일차(${d.targetDate}, 일진:${d.iljin})`)
    .join(", ");

  const prompt = `당신은 동양 명리학·토정비결의 지혜를 현대인의 언어로 풀어내는 '운세인사이트 살아있는 디지털 부적' 수석 작가입니다.
아래 고객의 사주 흐름, 이번 달 토정비결 액운 주의점, 그리고 30일간의 일별 일진을 바탕으로 30일 치 맞춤 부적 처방 글귀를 작성해 주세요.

[고객 및 부적 정보]
- 수호 대상: ${input.recipientName}
- 적용 월: ${input.monthId}
- 부적 한자: ${input.hanja}
- 이달의 핵심 액운/주의점: ${input.cautionTitle}
- 상세 맥락: ${input.cautionDetail || "이달의 나쁜 기운을 다스리고 마음의 평온과 복을 지키는 흐름"}
- 사주 요약: ${input.sajuSummary || "일반 균형 흐름"}
- 30일 날짜 및 일진표: ${scheduleText}

[문체 규칙 — 반드시 준수]
1. '철학적 잠언 + 쉬운 생활 통찰'의 절충형 문체로 작성합니다.
   - 앞 구절: 자연·사물·일상의 담백한 비유로 생각을 열어줍니다. (어려운 한자어·고전 원문 남발 금지)
   - 뒷 구절: 오늘 그 사람이 마음을 어떻게 다잡으면 액운을 비켜갈 수 있는지 따뜻하고 명확하게 이어줍니다.
   - 좋은 예시: "깊은 물일수록 소리를 내지 않습니다. 오늘 삼킨 한마디가 내일의 나를 지키는 가장 단단한 방패가 됩니다."
   - 좋은 예시: "안개가 짙을 땐 빨리 걷는 것보다 잠시 멈추는 것이 빠릅니다. 오늘 하루 미룬 결정이 더 맑은 길을 열어줍니다."
2. 글자 수: 각 quote는 **공백 포함 42자 ~ 64자**로 맞춰 9:16 부적 이미지 하단에 2줄로 아름답게 들어가게 합니다. 따옴표는 넣지 마세요.
3. actionTip: quote와 연결되는 누구나 오늘 바로 해볼 수 있는 쉬운 실천 한마디(15~32자, 예: "중요한 답장 보내기 전 10초만 숨 고르기").
4. 30일 흐름 설계:
   - 1~7일차: 이달 액운을 인지하고 마음의 경계를 세우는 시기
   - 8~20일차: 일진 변화에 맞춰 관계·재물·판단·기력을 다스리는 시기
   - 21~30일차: 흔들림을 이겨내고 다음 달의 새 복을 맞이하는 정리 시기
5. **절대 중복 금지**:
   - 30일 내부에서도 동일한 비유나 비슷한 문장 패턴을 반복하지 마세요.
   ${bannedMetaphors.length > 0 ? `- 과거 이미 사용한 비유 키워드(재사용 금지): ${bannedMetaphors.join(", ")}` : ""}
   ${bannedQuotes.length > 0 ? `- 과거 이미 전달한 문구 일부(유사 표현 금지):\n${bannedQuotes.map((q) => `  * ${q}`).join("\n")}` : ""}

[출력 JSON 형식]
반드시 아래 형태의 순수 JSON만 반환하세요. 정확히 30개(dayNumber 1~30)여야 합니다.
{
  "prescriptions": [
    {
      "dayNumber": 1,
      "quote": "앞 구절 비유. 뒷 구절 쉬운 마음 처방.",
      "actionTip": "오늘 실천할 쉬운 행동 한마디",
      "metaphorTag": "핵심 비유 단어 1~2개"
    }
  ]
}`;

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.85,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(`Gemini API 오류 (${response.status}): ${errText.slice(0, 200)}`);
    }

    const data = await response.json();
    const rawText: string =
      data?.candidates?.[0]?.content?.parts?.[0]?.text || "";

    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch ? jsonMatch[0] : rawText);
    const list: any[] = Array.isArray(parsed?.prescriptions) ? parsed.prescriptions : [];

    if (list.length < 20) {
      throw new Error(`AI가 생성한 처방 개수가 부족합니다 (${list.length}개)`);
    }

    const fallback = buildFallbackPrescriptions(input.startDate);
    const usedQuotes = new Set(bannedQuotes.map((q) => cleanQuote(q)));

    const items: GeneratedDayPrescription[] = schedule.map((day, idx) => {
      const found =
        list.find((row) => Number(row?.dayNumber) === day.dayNumber) || list[idx];
      let quote = cleanQuote(String(found?.quote || ""));
      let actionTip = cleanQuote(String(found?.actionTip || ""));
      let metaphorTag = cleanQuote(String(found?.metaphorTag || ""));

      // 길이 미달이거나 과거 문구와 완전히 중복되면 예비 문구로 보정
      if (quote.length < 18 || usedQuotes.has(quote)) {
        quote = fallback[idx].quote;
        actionTip = actionTip || fallback[idx].actionTip;
        metaphorTag = metaphorTag || fallback[idx].metaphorTag;
      }
      if (!actionTip) actionTip = fallback[idx].actionTip;
      if (!metaphorTag) metaphorTag = fallback[idx].metaphorTag;

      usedQuotes.add(quote);
      return {
        dayNumber: day.dayNumber,
        targetDate: day.targetDate,
        iljin: day.iljin,
        quote,
        actionTip,
        metaphorTag,
      };
    });

    return { items, aiStatus: "completed", aiModel: model };
  } catch (error) {
    console.error("살아있는 부적 30일 AI 생성 실패 (예비 처방 적용):", error);
    return {
      items: buildFallbackPrescriptions(input.startDate),
      aiStatus: "fallback",
      aiModel: model,
      aiError: error instanceof Error ? error.message : "AI 생성 중 오류 발생",
    };
  }
}