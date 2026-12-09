/**
 * 서버에서 호출하는 월별 개운 카드 생성기.
 * 전달받은 일곱 기둥의 겉글자만 각각 1표로 집계한다.
 * 달력·간지 계산, 지장간·계절 가중치, 용신 판정은 호출 범위 밖이다.
 */

import { withParticle } from "./korean-particle.js";

const ELEMENTS = ["목", "화", "토", "금", "수"];
const ELEMENT_LABELS = { 목: "목(木)", 화: "화(火)", 토: "토(土)", 금: "금(金)", 수: "수(水)" };
const STEMS = ["갑을甲乙", "병정丙丁", "무기戊己", "경신庚辛", "임계壬癸"];
const BRANCHES = ["인묘寅卯", "사오巳午", "축진미술丑辰未戌", "신유申酉", "해자亥子"];
const GENERATES = { 목: "화", 화: "토", 토: "금", 금: "수", 수: "목" };
const CONTROLS = { 목: "토", 화: "금", 토: "수", 금: "목", 수: "화" };

const PALETTES = {
  목: { bg: "#0F2922", accent: "#34D399", text: "#F8FAFC" },
  화: { bg: "#381917", accent: "#FB923C", text: "#FFF7ED" },
  토: { bg: "#332614", accent: "#FBBF24", text: "#FFFBEB" },
  금: { bg: "#202A36", accent: "#CBD5E1", text: "#F8FAFC" },
  수: { bg: "#102542", accent: "#7DD3FC", text: "#F0F9FF" },
};

const SEASON_BY_MONTH = {
  1: "winter", 2: "spring", 3: "spring", 4: "spring",
  5: "summer", 6: "summer", 7: "summer",
  8: "autumn", 9: "autumn", 10: "autumn",
  11: "winter", 12: "winter",
};

// 오행 기운이 부족할 때 현실과 운의 흐름에서 약해지는 부분.
const LACKING_ELEMENT_INSIGHTS = {
  목: "새로운 일을 기획하고 밀고 나가는 추진력, 막힌 상황을 뚫고 뻗어나가는 성장 에너지가 약해져 공들인 노력에 비해 결과가 더디게 느껴지기 쉽습니다.",
  화: "열정과 표현력, 주변과 에너지를 나누며 상황을 밝게 전환하는 추진력이 가라앉아 의욕이 쉽게 식거나 기회를 앞에 두고 망설이게 될 수 있습니다.",
  토: "흔들리는 마음을 잡아주는 중심축과 현실적인 기반, 크고 작은 일들을 차분히 매듭짓는 안정감이 약해져 일상의 리듬이 흐트러지기 쉽습니다.",
  금: "불필요한 것을 정리하고 핵심을 결단하는 판단력, 시작과 끝을 분명히 맺는 단단한 실행력이 약해져 선택의 순간마다 에너지가 분산될 수 있습니다.",
  수: "상황을 한발 물러서서 살피는 지혜와 유연한 대처력, 내면의 에너지를 깊게 갈무리하는 회복력이 약해져 쉽게 지치거나 흐름을 놓치기 쉽습니다.",
};

/**
 * @param {string} hanja 부적 한자.
 * @param {string} reading 음훈.
 * @param {string} shortMeaning 한 줄 요약.
 * @param {string} phrase 개운 문구.
 * @param {string} detailDescription 한자의 상징과 수호 풀이(2~3문장).
 */
const card = (hanja, reading, shortMeaning, phrase, detailDescription) =>
  ({ hanja, reading, shortMeaning, phrase, detailDescription });

// 오행별 [봄, 여름, 가을, 겨울, 추가 1~4] 순서.
const ELEMENT_CARDS = {
  목: [
    card("生", "날 생", "작은 시작에서 새 흐름을 틔움", "작은 씨앗에 오늘의 첫걸음을 심는다",
      "生은 단단한 땅을 뚫고 돋아나는 새싹의 형상을 담은 글자로, 멈춰 있던 자리에서 새로운 생명력이 움트는 시작의 기운을 상징합니다. 이 부적을 곁에 두면 비어 있던 목(木)의 추진력이 조용히 차올라, 미뤄 두었던 계획에 첫 싹이 트고 작은 시작이 뚜렷한 흐름으로 자라나는 변화를 만나게 될 것입니다."),
    card("根", "뿌리 근", "흔들림 없이 중심과 기반을 단단히 붙듦", "가지가 뻗을수록 뿌리를 살핀다",
      "根은 보이지 않는 땅속에서 나무 전체를 떠받치는 뿌리를 뜻하며, 겉이 흔들려도 무너지지 않는 근본의 힘을 상징합니다. 곁에 두는 동안 부족했던 목(木)의 기운이 뿌리부터 단단히 자리를 잡아, 조급함 대신 깊이 있는 성장이 이어지고 오래 지속되는 결실의 바탕이 마련될 것입니다."),
    card("和", "화할 화", "날 선 기운을 부드럽게 감싸 조화를 이룸", "다른 마음을 살피고 서로의 결을 맞춘다",
      "和는 서로 다른 소리와 결이 어울려 하나의 조화를 이루는 모습을 담은 글자로, 부딪히는 기운을 부드럽게 감싸 안는 포용의 힘을 상징합니다. 이 부적은 메말랐던 목(木)의 생기를 사람과 관계 속에서 되살려, 막혔던 협력이 풀리고 주변의 도움 속에서 일이 자연스럽게 뻗어 나가도록 이끌어 줄 것입니다."),
    card("松", "소나무 송", "추위 속에서도 푸름을 잃지 않고 꿋꿋이 버팀", "찬바람 속에서도 내 푸름을 지킨다",
      "松은 모든 잎이 지는 한겨울에도 홀로 푸르름을 지키는 소나무로, 예부터 변치 않는 절개와 장수의 상징으로 여겨져 왔습니다. 곁에 두면 움츠러들었던 목(木)의 기운이 꺼지지 않는 생명력으로 버텨 주어, 어려운 시기에도 의지를 잃지 않고 다가올 봄을 차곡차곡 준비해 나가게 될 것입니다."),
    card("芽", "싹 아", "막 돋아난 여린 기운을 조심스레 보호함", "작은 싹에게 자랄 시간을 준다",
      "芽는 겨우내 웅크렸던 씨앗이 처음 내미는 여린 싹으로, 작지만 가장 큰 가능성을 품은 시작점을 상징합니다. 이 부적은 아직 약한 목(木)의 기운을 다치지 않게 감싸 주어, 막 시작한 일과 새로운 인연이 서두름 없이 자라나 머지않아 눈에 보이는 성과로 이어지도록 도와줄 것입니다."),
    card("林", "수풀 림", "혼자 버티지 않고 주변과 어우러져 숲을 이룸", "혼자 선 나무들이 모여 숲을 이룬다",
      "林은 나무 두 그루가 나란히 선 모습으로, 홀로 선 나무들이 모여 비바람을 함께 견디는 숲의 힘을 상징합니다. 곁에 두면 부족한 목(木)의 기운이 사람과 인연을 통해 채워져, 혼자 애쓰던 일에 든든한 조력자가 생기고 함께 키운 노력이 더 큰 결실로 돌아오게 될 것입니다."),
    card("茂", "무성할 무", "기운이 밖으로 흩어지지 않고 실속 있게 자람", "서두르지 않고 한 잎씩 무성해진다",
      "茂는 풀과 나무가 빈틈없이 우거진 모습을 담아, 기운이 한곳에 모여 알차게 무르익는 성장을 상징합니다. 이 부적은 흩어지기 쉬운 목(木)의 기운을 실속 있게 모아 주어, 들인 노력만큼 가지와 잎이 풍성해지고 일상 곳곳에서 성장의 보람을 느끼게 해 줄 것입니다."),
    card("榮", "영화 영", "공들인 노력이 빛을 보고 결실로 이어짐", "공들인 나날이 마침내 빛을 낸다",
      "榮은 나무 위에 꽃이 활짝 피어 빛나는 모습을 담은 글자로, 오랜 시간 쌓아 온 노력이 마침내 영광과 번영으로 꽃피는 순간을 상징합니다. 이 부적을 곁에 두면 비어 있던 목(木)의 성장 에너지가 다시 차올라, 더디게만 느껴지던 일들이 하나둘 결실을 맺고 공들인 만큼 인정받는 기쁨을 누리게 될 것입니다."),
  ],
  화: [
    card("明", "밝을 명", "앞길을 환하게 비추고 시야를 틔움", "작은 불빛으로 첫걸음을 비춘다",
      "明은 해와 달이 함께 어우러진 글자로, 낮과 밤을 가리지 않고 세상을 환히 밝히는 지혜와 통찰을 상징합니다. 곁에 두면 가라앉았던 화(火)의 기운이 다시 불을 밝혀, 흐릿했던 방향이 또렷해지고 망설이던 일 앞에서 자신 있게 첫발을 내딛게 될 것입니다."),
    card("光", "빛 광", "나의 존재감과 긍정적인 기운을 바르게 드러냄", "내가 가진 빛을 필요한 곳에 비춘다",
      "光은 사람이 불을 높이 들어 사방을 비추는 모습에서 비롯된 글자로, 숨어 있던 존재감과 재능이 밖으로 드러나는 빛을 상징합니다. 이 부적은 부족한 화(火)의 표현력을 채워 주어, 나의 진가가 주변에 자연스럽게 전해지고 좋은 기회와 사람들이 그 빛을 따라 모여들게 할 것입니다."),
    card("溫", "따뜻할 온", "차가워지는 흐름에 온기를 불어넣어 마음을 녹임", "서늘한 하루에 온기를 한 줌 더한다",
      "溫은 물이 데워져 온기를 머금은 모습을 담아, 차갑게 식은 것을 서서히 녹이는 따뜻한 마음을 상징합니다. 곁에 두면 식어 있던 화(火)의 기운에 은근한 열기가 더해져, 쉽게 꺼지던 의욕이 오래 유지되고 관계 속에서도 온기 어린 교류가 이어지게 될 것입니다."),
    card("陽", "볕 양", "얼어붙은 기운을 녹이고 다시 일어설 힘을 줌", "짧은 볕을 모아 긴 밤을 건넌다",
      "陽은 언덕 위로 해가 떠올라 볕이 드는 모습을 그린 글자로, 어둠과 추위를 물리치는 생명의 근원적인 힘을 상징합니다. 이 부적은 얼어붙은 화(火)의 기운을 녹여 주어, 지쳐 있던 몸과 마음에 다시 일어설 힘이 차오르고 움츠렸던 일들이 활기를 되찾게 될 것입니다."),
    card("昇", "오를 승", "가라앉은 기운을 끌어올려 활력을 되찾음", "작은 계단 하나부터 다시 오른다",
      "昇은 해가 지평선 위로 떠오르는 모습을 담아, 낮은 곳에서 높은 곳으로 꾸준히 올라가는 상승의 기운을 상징합니다. 곁에 두면 가라앉았던 화(火)의 열정이 다시 끓어올라, 정체되었던 일에 탄력이 붙고 한 단계씩 위로 올라서는 성취의 흐름을 만나게 될 것입니다."),
    card("照", "비출 조", "흐린 판단을 걷어내고 핵심을 또렷이 비춤", "흐린 곳을 비추어 중요한 것을 본다",
      "照는 불빛이 구석구석을 환하게 비추는 모습을 담은 글자로, 가려져 있던 진실과 핵심을 밝게 드러내는 통찰을 상징합니다. 이 부적은 부족한 화(火)의 밝은 기운을 더해 주어, 복잡하게 얽힌 상황 속에서도 중요한 것을 정확히 알아보고 현명한 판단으로 기회를 붙잡게 도와줄 것입니다."),
    card("煥", "빛날 환", "막혀 있던 흐름을 환하게 뚫어 전환점을 만듦", "한 줄기 빛으로 막힌 곳에 길을 낸다",
      "煥은 불꽃이 크게 일어 사방이 환하게 빛나는 모습을 담아, 낡은 흐름을 걷어내고 새롭게 거듭나는 전환을 상징합니다. 곁에 두면 꺼져 가던 화(火)의 기운이 힘차게 타올라, 오래 막혀 있던 일에 돌파구가 열리고 분위기를 단숨에 바꾸는 반가운 변화가 찾아올 것입니다."),
    card("暖", "따뜻할 난", "사람과의 관계에 포근한 여유와 신뢰를 더함", "따뜻한 한마디로 여유를 건넨다",
      "暖은 햇볕이 스며들어 공간을 포근하게 데우는 모습을 담은 글자로, 사람 사이에 흐르는 다정함과 여유를 상징합니다. 이 부적은 식어 있던 화(火)의 기운을 관계 속에서 채워 주어, 주변과 마음을 나누는 일이 한결 편안해지고 따뜻한 신뢰가 좋은 기회로 돌아오게 할 것입니다."),
  ],
  토: [
    card("基", "터 기", "새로운 계획의 터전을 흔들림 없이 다짐", "새 일을 올리기 전에 바탕부터 다진다",
      "基는 흙을 다져 그 위에 집을 세우는 터를 뜻하는 글자로, 모든 일이 시작되고 오래 이어지는 근본 바탕을 상징합니다. 곁에 두면 비어 있던 토(土)의 기운이 든든한 지반이 되어, 흔들리던 계획이 제자리를 찾고 차근차근 쌓아 올린 일들이 무너지지 않는 성과로 남게 될 것입니다."),
    card("安", "편안할 안", "불필요한 불안을 잠재우고 일상의 평안을 지킴", "분주한 하루에 쉬어 갈 자리를 만든다",
      "安은 지붕 아래 사람이 편히 머무는 모습을 담아, 바깥의 소란에도 흔들리지 않는 평안과 안식을 상징합니다. 이 부적은 부족한 토(土)의 안정감을 채워 주어, 막연한 불안이 잦아들고 일상의 리듬이 회복되면서 하루하루를 차분히 꾸려 갈 힘을 얻게 할 것입니다."),
    card("厚", "두터울 후", "결실을 넉넉히 담아내고 사람과의 신뢰를 쌓음", "작은 믿음을 차곡차곡 쌓는다",
      "厚는 두텁게 쌓인 언덕처럼 넉넉하고 깊은 것을 뜻하는 글자로, 너그러운 덕과 오래 쌓인 신뢰를 상징합니다. 곁에 두면 얇아졌던 토(土)의 기운이 두터워져, 사람들과의 믿음이 탄탄해지고 그동안 베푼 마음과 노력이 넉넉한 결실로 돌아오게 될 것입니다."),
    card("巖", "바위 암", "거센 바람에도 밀리지 않는 묵직한 중심을 잡음", "바위처럼 지킬 한 자리를 정한다",
      "巖은 산 위에 우뚝 솟은 큰 바위를 뜻하며, 거센 비바람에도 자리를 지키는 묵직한 중심과 인내를 상징합니다. 이 부적은 흔들리던 토(土)의 기운을 단단히 붙잡아 주어, 주변의 말과 상황에 쉽게 휘둘리지 않고 내가 지켜야 할 것을 끝까지 지켜 내는 힘을 줄 것입니다."),
    card("穩", "평온할 온", "들뜬 마음을 가라앉히고 차분한 균형을 지킴", "한결 느린 호흡으로 균형을 찾는다",
      "穩은 거둔 곡식을 차곡차곡 쌓아 둔 모습에서 비롯된 글자로, 들뜨지 않고 평온하게 유지되는 안정을 상징합니다. 곁에 두면 부족한 토(土)의 기운이 마음의 중심을 잡아 주어, 조급함이 가라앉고 크고 작은 일들을 차분하게 매듭지으며 안정된 흐름을 되찾게 될 것입니다."),
    card("堅", "굳을 견", "외부 변수에도 흔들리지 않는 단단한 중심을 세움", "흔들릴수록 지킬 기준을 단단히 세운다",
      "堅은 흙을 단단히 다져 굳힌 모습을 담아, 어떤 변수에도 쉽게 무너지지 않는 굳건한 의지를 상징합니다. 이 부적은 비어 있던 토(土)의 기운으로 중심축을 세워 주어, 외부의 흔들림 속에서도 계획을 꿋꿋이 이어 가고 끝내 원하는 자리에 단단히 서게 해 줄 것입니다."),
    card("豊", "풍년 풍", "흩어지는 복을 모아 넉넉하고 안정된 흐름을 만듦", "작은 결실을 모아 넉넉한 자리를 만든다",
      "豊은 그릇 위에 곡식이 가득 담긴 모습을 그린 글자로, 한 해의 수고가 넉넉한 풍요로 돌아오는 결실을 상징합니다. 곁에 두면 흩어져 있던 토(土)의 기운이 한데 모여, 새어 나가던 복이 곳간에 차곡차곡 쌓이고 생활 전반에 여유와 풍족함이 깃들게 될 것입니다."),
    card("實", "열매 실", "겉치레를 덜어내고 알찬 실속과 결과를 챙김", "겉을 덜어 내고 알찬 열매를 남긴다",
      "實은 집 안에 재물이 가득 찬 모습을 담아, 겉모습이 아닌 알찬 속을 갖춘 진짜 결실을 상징합니다. 이 부적은 부족한 토(土)의 현실 감각을 채워 주어, 겉치레에 쏟던 에너지를 실속 있는 일에 모으고 손에 잡히는 확실한 성과를 거두게 해 줄 것입니다."),
  ],
  금: [
    card("正", "바를 정", "흩어진 기준을 바로 세우고 흔들림을 막음", "첫걸음부터 나의 기준을 바르게 세운다",
      "正은 목표를 향해 곧게 나아가는 발걸음을 담은 글자로, 흔들림 없는 바른 기준과 올곧은 마음을 상징합니다. 곁에 두면 흐트러졌던 금(金)의 판단력이 다시 날을 세워, 갈림길마다 망설이지 않고 옳은 방향을 찾아 시작한 일을 바르게 완성해 나가게 될 것입니다."),
    card("淸", "맑을 청", "복잡한 잡음을 걷어내고 맑고 냉정하게 바라봄", "복잡한 소리를 덜고 중요한 것을 본다",
      "淸은 맑은 물이 바닥까지 비치는 모습을 담아, 잡념과 혼탁함을 걷어낸 투명하고 냉철한 마음을 상징합니다. 이 부적은 부족한 금(金)의 기운을 채워 불필요한 것들을 말끔히 정리하게 해 주어, 복잡했던 머릿속이 맑아지고 정말 중요한 일에 힘을 집중하게 될 것입니다."),
    card("成", "이룰 성", "공들인 일을 깔끔히 매듭짓고 결실을 거둠", "마무리할 한 가지를 끝까지 해낸다",
      "成은 무기를 들고 끝까지 일을 이루어 내는 모습에서 비롯된 글자로, 시작한 일을 마침내 완성하는 성취를 상징합니다. 곁에 두면 흐릿했던 금(金)의 실행력이 단단해져, 미뤄 두었던 일들이 하나씩 매듭지어지고 공들인 만큼의 결실을 손에 쥐게 될 것입니다."),
    card("守", "지킬 수", "불필요한 소모를 막고 내 몫을 단단히 지킴", "줄일 것은 줄이고 소중한 몫을 지킨다",
      "守는 지붕 아래에서 법도를 지키는 손의 모습을 담아, 소중한 것을 흔들림 없이 지켜 내는 수호의 힘을 상징합니다. 이 부적은 약해진 금(金)의 기운으로 단단한 울타리를 세워 주어, 새어 나가던 재물과 에너지를 막고 내가 일군 몫을 온전히 지켜 내게 할 것입니다."),
    card("決", "결단할 결", "망설임을 줄이고 필요한 순간에 명쾌하게 판단함", "기준을 살핀 뒤 한 가지를 결정한다",
      "決은 막힌 물길을 터서 흐름을 정하는 모습에서 비롯된 글자로, 망설임을 끊어 내고 나아갈 길을 정하는 결단을 상징합니다. 곁에 두면 부족했던 금(金)의 결단력이 살아나, 오래 미뤄 둔 문제 앞에서 명쾌하게 판단하고 그 결정이 좋은 흐름으로 이어지는 경험을 하게 될 것입니다."),
    card("剛", "굳셀 강", "외부 압박에 휘둘리지 않는 단단한 기준을 지킴", "거센 말에도 내가 세운 선을 지킨다",
      "剛은 쇠를 벼려 만든 칼처럼 굳세고 꺾이지 않는 성질을 뜻하며, 외부의 압박에도 무너지지 않는 강인함을 상징합니다. 이 부적은 비어 있던 금(金)의 기운을 단단하게 채워 주어, 휘둘리던 상황에서 내 기준을 분명히 지키고 당당하게 목소리를 내는 힘을 길러 줄 것입니다."),
    card("節", "마디 절", "무리한 지출과 과욕을 조절해 적정선을 지킴", "욕심에 마디를 두고 필요한 몫을 남긴다",
      "節은 대나무의 마디를 뜻하는 글자로, 끊을 때와 이을 때를 아는 절제와 적절한 균형을 상징합니다. 곁에 두면 흐트러진 금(金)의 기운이 분명한 선을 그어 주어, 과한 욕심과 지출을 조절하고 시작과 끝을 깔끔하게 맺으며 안정된 흐름을 지켜 가게 될 것입니다."),
    card("固", "굳을 고", "세워둔 원칙과 자산을 빈틈없이 굳건히 잠금", "이미 세운 원칙과 소중한 몫을 다진다",
      "固는 사방을 굳게 둘러싼 성곽의 모습을 담아, 한번 세운 것은 쉽게 흔들리지 않는 견고함을 상징합니다. 이 부적은 부족한 금(金)의 기운으로 원칙과 자산을 단단히 지켜 주어, 쌓아 온 것을 잃지 않고 그 위에 더 큰 성과를 차곡차곡 더해 가게 할 것입니다."),
  ],
  수: [
    card("潤", "윤택할 윤", "메마른 흐름을 적시고 막힌 일을 부드럽게 풂", "마른 흙을 적시듯 새 시작에 여유를 준다",
      "潤은 물이 스며들어 메마른 것을 촉촉하게 적시는 모습을 담아, 삶 곳곳에 여유와 윤택함을 더하는 기운을 상징합니다. 곁에 두면 말라 있던 수(水)의 기운이 서서히 차올라, 뻣뻣하게 막혀 있던 일들이 부드럽게 풀리고 재물과 관계에도 넉넉한 윤기가 돌게 될 것입니다."),
    card("靜", "고요할 정", "조급함과 열기를 식히고 평정심을 지킴", "한 호흡 멈추어 달아오른 마음을 식힌다",
      "靜은 다툼이 그쳐 고요해진 상태를 뜻하는 글자로, 소란 속에서도 흔들리지 않는 깊은 평정을 상징합니다. 이 부적은 부족한 수(水)의 기운으로 달아오른 마음을 식혀 주어, 조급함 대신 차분한 시선으로 상황을 바라보고 지친 몸과 마음을 회복하게 도와줄 것입니다."),
    card("慧", "지혜 혜", "감정에 휩쓸리지 않고 현명한 선택을 도움", "지난 경험을 돌아보고 다음 걸음을 살핀다",
      "慧는 마음을 비로 쓸어 맑게 한다는 뜻을 담아, 사물의 이치를 꿰뚫어 보는 밝은 지혜를 상징합니다. 곁에 두면 비어 있던 수(水)의 지혜가 채워져, 감정에 휩쓸리지 않고 한발 물러서서 흐름을 읽으며 더 현명한 판단으로 좋은 결과를 이끌어 내게 될 것입니다."),
    card("深", "깊을 심", "내면의 힘을 고요히 축적해 다음 도약을 준비함", "고요한 물처럼 깊은 곳에 힘을 모은다",
      "深은 물이 깊이 고여 바닥이 보이지 않는 모습을 담아, 겉으로 드러나지 않는 깊은 내공과 저력을 상징합니다. 이 부적은 부족한 수(水)의 기운을 고요히 채워 주어, 흩어졌던 에너지를 안으로 갈무리하고 다가올 도약을 위한 힘을 든든하게 쌓아 가게 해 줄 것입니다."),
    card("流", "흐를 류", "고여 있는 기운을 자연스럽게 흘려보내 막힘을 풂", "머무른 마음에 작은 물길을 낸다",
      "流는 물이 막힘없이 흘러가는 모습을 담은 글자로, 고이지 않고 끊임없이 순환하며 새로워지는 생명력을 상징합니다. 곁에 두면 정체되어 있던 수(水)의 흐름이 다시 살아나, 막혀 있던 일과 인연에 물길이 트이고 기회가 자연스럽게 흘러들어 오게 될 것입니다."),
    card("澄", "맑을 징", "혼란스러운 감정을 가라앉혀 맑은 시야를 회복함", "물결이 잦아든 뒤 다시 바라본다",
      "澄은 흙탕물이 가라앉아 맑게 갠 모습을 담아, 혼란이 지나간 뒤 찾아오는 투명한 시야와 명료함을 상징합니다. 이 부적은 부족한 수(水)의 기운으로 흐려진 마음을 가라앉혀 주어, 복잡한 감정이 정리되고 상황의 본질을 또렷하게 바라보는 힘을 되찾게 할 것입니다."),
    card("涵", "젖을 함", "급하게 서두르지 않고 깊은 여유로 상황을 품음", "서두르지 않고 마음에 여유를 담는다",
      "涵은 물이 넉넉히 스며들어 모든 것을 품어 주는 모습을 뜻하며, 서두르지 않고 너그럽게 감싸 안는 깊은 포용력을 상징합니다. 곁에 두면 메말랐던 수(水)의 기운이 마음에 여유를 채워 주어, 쉽게 지치던 일상에 회복의 틈이 생기고 사람과 상황을 더 너그럽게 품게 될 것입니다."),
    card("淵", "못 연", "겉의 파도에 흔들리지 않는 깊은 안정감을 지킴", "겉물이 흔들려도 깊은 마음을 지킨다",
      "淵은 물이 깊게 고여 고요히 머무는 못을 뜻하는 글자로, 겉의 파도에도 흔들리지 않는 깊고 단단한 내면을 상징합니다. 이 부적은 부족한 수(水)의 기운을 깊이 채워 주어, 바깥 상황이 요동쳐도 마음의 중심을 지키고 쌓아 둔 지혜로 흐름을 슬기롭게 넘기게 해 줄 것입니다."),
  ],
};

// 계절 첫 달에는 기존 글자를 넣고, 나머지 두 달에 서로 다른 추가 글자를 배정한다.
// 추가 4자는 반년 간격으로 재사용해 같은 계절과 인접한 달의 중복을 막는다.
const SEASON_CARD_INDEXES = {
  spring: [0, 4, 5],
  summer: [1, 6, 7],
  autumn: [2, 4, 5],
  winter: [3, 6, 7],
};

const SPECIAL_CARDS = [
  {
    kinds: ["loss", "move"],
    card: card("定", "정할 정", "흔들리고 새는 기운을 멈추고 중심을 고정함", "길을 나서기 전 지킬 기준을 먼저 정한다",
      "定은 지붕 아래 발을 바르게 디딘 모습을 담아, 흔들리던 것을 제자리에 고정하고 마음의 중심을 세우는 힘을 상징합니다. 이 부적을 곁에 두면 새어 나가던 재물과 들뜬 이동의 기운이 차분히 자리를 잡아, 부족했던 기운이 채워질 여유가 생기고 안정된 흐름 속에서 실속 있는 결실을 거두게 될 것입니다."),
  },
  {
    kinds: ["speech", "change"],
    card: card("鎭", "진압할 진", "거칠고 시끄러운 파동을 잠재움", "말과 상황이 요동칠수록 한 박자 멈춘다",
      "鎭은 무거운 쇠로 들썩이는 것을 눌러 안정시키는 모습을 뜻하며, 거친 파동을 잠재우고 질서를 되찾는 힘을 상징합니다. 이 부적을 곁에 두면 말과 상황이 요동치는 순간에도 한 박자 멈출 여유가 생겨, 부족했던 기운이 흔들림 없이 채워지고 어수선했던 흐름이 차분하게 정돈될 것입니다."),
  },
  {
    kinds: ["loss", "speech"],
    card: card("護", "지킬 호", "재물과 인간관계의 경계를 두루 보호함", "내 몫을 살피고 서로의 경계를 지킨다",
      "護는 말로 감싸고 손으로 지켜 준다는 뜻을 담아, 소중한 사람과 재물을 두루 보살피는 수호의 기운을 상징합니다. 이 부적을 곁에 두면 재물의 경계와 관계의 경계가 함께 단단해져, 부족했던 기운이 안전하게 채워지고 지켜 낸 것들이 다음 기회의 든든한 밑천이 될 것입니다."),
  },
];

const DEFAULT_SPECIAL_CARD = card(
  "泰", "편안할 태", "여러 변동이 몰릴 때 큰 흐름을 평안히 넘김", "겹친 일을 하나씩 풀고 마음의 평안을 지킨다",
  "泰는 큰물이 넉넉하게 흐르며 모든 것을 편안히 실어 나르는 모습을 담아, 여러 변화가 겹쳐도 크게 흔들리지 않는 태평함을 상징합니다. 이 부적을 곁에 두면 한꺼번에 몰려온 일들이 하나씩 풀려, 부족했던 기운이 조용히 채워지고 마음의 평안 속에서 이달의 흐름을 너그럽게 넘기게 될 것입니다.",
);

const GENERAL_MISSIONS = {
  목: "미뤄 둔 일 하나를 골라 오늘 10분만 시작해 보세요.",
  화: "오늘 가장 중요한 일 하나를 적고, 그 일을 시작할 시간을 정해 보세요.",
  토: "자주 쓰는 물건 하나의 자리를 정하고 사용한 뒤 그곳에 돌려놓아 보세요.",
  금: "이번 주 일정에서 중요도가 낮은 일 하나를 골라 정리해 보세요.",
  수: "바쁜 시간 사이에 5분을 비워 두고, 잠시 화면에서 눈을 떼어 보세요.",
};

// 월운 v10의 코드(COST, SPEECH, CHANGE, MOVE)와 호출자가 사용하는 별칭을 지원한다.
const CAUTIONS = [
  {
    kind: "loss",
    codes: ["COST", "LOSS", "FINANCIAL_LOSS"],
    labels: ["손재수"],
    mission: "큰 지출이나 공동 결제 전에는 총액과 각자 부담할 금액을 적어 보세요. 급하지 않으면 하루 뒤 다시 결정하세요.",
  },
  {
    kind: "speech",
    codes: ["SPEECH", "GOSSIP"],
    labels: ["구설수"],
    mission: "민감한 메시지는 보내기 전에 한 번 소리 내 읽어 보세요. 상대에게 확인할 내용을 질문 한 문장으로 바꿔 보세요.",
  },
  {
    kind: "change",
    codes: ["CHANGE", "LEGAL", "DISPUTE"],
    labels: ["변동주의", "관재주의", "관재수", "관재·변동주의"],
    mission: "중요한 약속이나 일정이 바뀌면 변경된 조건과 날짜를 글로 정리하세요. 상대와 같은 내용을 확인한 뒤 다음 일을 정하세요.",
  },
  {
    kind: "move",
    codes: ["MOVE", "TRAVEL"],
    labels: ["이동수", "이동주의"],
    mission: "이동이 있는 날에는 출발 전 경로와 도착 시간을 확인하세요. 일정 앞뒤에 작은 여유 시간을 남겨 두세요.",
  },
];

const OTHER_MISSION = "이번 달 신경 쓰이는 일 하나를 적고, 결정하기 전에 확인할 조건을 한 가지 정하세요.";

function elementOf(value, groups, field) {
  const character = typeof value === "string" ? value.trim().normalize("NFKC") : "";
  const index = character.length === 1 ? groups.findIndex(group => group.includes(character)) : -1;
  if (index === -1) throw new TypeError(`${field}에 올바른 간지 한 글자가 필요합니다.`);
  return ELEMENTS[index];
}

function countElements(chart, daeun, saeun, monthItem) {
  const counts = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
  const hour = chart?.hour;
  const pillars = [
    ["chart.year", chart?.year],
    ["chart.month", chart?.month],
    ["chart.day", chart?.day],
    ["daeun", daeun],
    ["saeun", saeun],
    ["monthItem", monthItem],
  ];
  if (hour?.gan && hour?.ji) {
    pillars.push(["chart.hour", hour]);
  }
  for (const [field, pillar] of pillars) {
    counts[elementOf(pillar?.gan, STEMS, `${field}.gan`)]++;
    counts[elementOf(pillar?.ji, BRANCHES, `${field}.ji`)]++;
  }
  return { counts, characterCount: pillars.length * 2 };
}

function selectElements(counts) {
  const values = Object.values(counts);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const excessElement = ELEMENTS.find(element => counts[element] === max);
  const minimumElements = ELEMENTS.filter(element => counts[element] === min);
  const drain = GENERATES[excessElement];
  const control = minimumElements.find(element => CONTROLS[element] === excessElement);
  // 동률 순서: 설기, 제어, 목·화·토·금·수. 과다 동률에도 같은 오행 순서를 사용한다.
  const lackingElement = minimumElements.includes(drain) ? drain : (control ?? minimumElements[0]);
  const usedTieRule = minimumElements.length > 1 && (lackingElement === drain || lackingElement === control);
  return { excessElement, lackingElement, usedTieRule };
}

function collectCautions(signals = [], cautionSignals = []) {
  if (!Array.isArray(signals)) throw new TypeError("monthItem.signals는 배열이어야 합니다.");
  if (!Array.isArray(cautionSignals)) throw new TypeError("monthItem.cautionSignals는 배열이어야 합니다.");
  const entries = [
    ...signals.filter(signal => signal?.tone === "caution"),
    ...cautionSignals.filter(signal => typeof signal === "string" || signal?.tone == null || signal.tone === "caution"),
  ];
  const selected = new Map();
  const usedCodes = new Set();
  const usedLabels = new Set();

  for (const signal of entries) {
    const code = typeof signal?.code === "string" ? signal.code.trim() : "";
    const label = typeof signal === "string" ? signal.trim()
      : typeof signal?.label === "string" ? signal.label.trim() : "";
    if (!code && !label) continue;

    const normalizedCode = code.toUpperCase();
    const normalizedLabel = label.replace(/\s+/gu, "");
    const rule = CAUTIONS.find(item => item.codes.includes(normalizedCode))
      ?? CAUTIONS.find(item => item.labels.includes(normalizedLabel));
    const key = rule?.kind ?? normalizedCode + ":" + normalizedLabel;
    if (selected.has(key) || (code && usedCodes.has(normalizedCode)) || (label && usedLabels.has(normalizedLabel))) continue;

    selected.set(key, {
      code: code || rule?.codes[0] || label,
      label: label || rule?.labels[0] || code,
      rule,
    });
    if (code) usedCodes.add(normalizedCode);
    if (label) usedLabels.add(normalizedLabel);
  }

  const priority = entry => entry.rule ? CAUTIONS.indexOf(entry.rule) : CAUTIONS.length;
  return [...selected.values()].sort((a, b) => priority(a) - priority(b));
}

function selectSpecialCard(cautions) {
  if (cautions.length < 2) return null;
  const match = SPECIAL_CARDS.find(({ kinds }) =>
    kinds.every(kind => cautions.some(({ rule }) => rule?.kind === kind)));
  return match?.card ?? DEFAULT_SPECIAL_CARD;
}

/**
 * @param {object} input 원국(시주 선택), 대운, 세운, 선택한 월운.
 * @returns {object} JSON으로 직렬화할 수 있는 오행 집계와 개운 카드.
 * @throws {TypeError} 월 ID가 맞지 않거나 집계 대상 간지가 유효하지 않을 때.
 */
export function buildMonthlyRemedy({ chart, daeun, saeun, monthItem } = {}) {
  const { monthId, month, signals, cautionSignals } = monthItem ?? {};
  const validId = typeof monthId === "string" && /^\d{4}-(0[1-9]|1[0-2])$/u.test(monthId);
  if (!validId || month !== Number(monthId.slice(-2))) {
    throw new TypeError("monthItem.monthId는 YYYY-MM 형식이고 month와 일치해야 합니다.");
  }

  const { counts: elementCounts } = countElements(chart, daeun, saeun, monthItem);
  const { lackingElement, excessElement } = selectElements(elementCounts);
  const cautions = collectCautions(signals, cautionSignals);
  const caution = cautions[0];
  const season = SEASON_BY_MONTH[month];
  const monthInSeason = month === 1 ? 2 : (month - 2) % 3;
  const cardIndex = SEASON_CARD_INDEXES[season][monthInSeason];
  const specialCard = selectSpecialCard(cautions);
  const { hanja, reading, shortMeaning: meaning, phrase, detailDescription } =
    specialCard ?? ELEMENT_CARDS[lackingElement][cardIndex];
  const isSpecialCombo = specialCard !== null;

  // 1단계 진단 → 2단계 부족한 기운의 의미 → 3단계 처방 → 4단계 한자 상세 풀이.
  const lacking = ELEMENT_LABELS[lackingElement];
  const dominant = ELEMENT_LABELS[excessElement];
  const talisman = `${hanja}(${reading})`;
  const diagnosis = `당신의 사주와 ${month}월의 기운을 함께 살펴보면, 현재 ${lacking} 기운이 ${elementCounts[lackingElement]}개로 가장 부족하고 ${dominant} 기운이 ${elementCounts[excessElement]}개로 강하게 작용하고 있습니다.`;
  const insight = `${lacking} 기운이 부족하면 ${LACKING_ELEMENT_INSIGHTS[lackingElement]}`;
  const prescription = isSpecialCombo
    ? `특히 이달은 ${cautions.map(({ label }) => label).join("·")} 흐름이 함께 겹쳐 기운이 흔들리기 쉽습니다. 따라서 ${month}월의 흐름 속에서 비어 있는 ${lacking} 기운을 채우고 겹친 흐름까지 함께 잠재워 줄 특별 수호 한자로 ${withParticle(talisman, "을/를")} 처방합니다.`
    : `따라서 ${month}월의 흐름 속에서 비어 있는 ${lacking} 기운을 채우고 균형을 바로잡아 줄 수호 한자로 ${withParticle(talisman, "을/를")} 처방합니다.`;

  return {
    monthId,
    elementCounts,
    lackingElement,
    excessElement,
    primaryCaution: caution ? { code: caution.code, label: caution.label } : null,
    remedy: {
      element: lackingElement,
      hanja,
      reading,
      meaning,
      phrase,
      isSpecialCombo,
      hanjaReading: reading,
      hanjaMeaning: meaning,
      shortMeaning: meaning,
      detailDescription,
      palette: { ...PALETTES[lackingElement] },
      freeMission: caution ? (caution.rule?.mission ?? OTHER_MISSION) : GENERAL_MISSIONS[lackingElement],
      paidTalismanCopy: phrase,
      basisSummary: `${diagnosis} ${insight}\n\n${prescription} ${detailDescription}`,
    },
  };
}


// 검증 예시: 아래 코드를 Node.js ESM에서 실행하면 합성 입력으로 1~12월을 확인할 수 있다.
/*
import assert from "node:assert/strict";
import { buildMonthlyRemedy } from "./app/lib/fortune/monthly-remedy.js";

const fire = { gan: "丙", ji: "午" };
const earth = { gan: "戊", ji: "辰" };
const metal = { gan: "庚", ji: "申" };
const water = { gan: "壬", ji: "子" };
const chart = { year: fire, month: earth, day: metal };
const byMonth = Array.from({ length: 12 }, (_, index) => {
  const month = index + 1;
  const monthId = `2027-${String(month).padStart(2, "0")}`;
  const monthItem = { ...water, month, monthId };
  return buildMonthlyRemedy({ chart, daeun: earth, saeun: metal, monthItem }).remedy.hanja;
});
for (const season of [[2, 3, 4], [5, 6, 7], [8, 9, 10], [11, 12, 1]]) {
  assert.equal(new Set(season.map(month => byMonth[month - 1])).size, 3);
}
assert(byMonth.every((hanja, index) => hanja !== byMonth[(index + 1) % 12]));
assert.equal(new Set(byMonth).size, 8);
console.log(byMonth);
*/
