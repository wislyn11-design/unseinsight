"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useRef } from "react";
import type { User } from "@supabase/supabase-js";
import * as chartStorage from "@/app/lib/saju/chart-storage";
import SeolhwaVideoStage, { SeolhwaIdleBanner } from "./SeolhwaVideoStage";
import SajuTable from "@/app/components/saju/SajuTable";
import { enrichDaeunSinsal } from "@/app/lib/saju/transit-sinsal-adapter";

type ConcernKey = "tojeong" | "wealth" | "career" | "love" | "saju";

type ConcernOption = {
  key: ConcernKey;
  label: string;
  sub: string;
  targetName: string;
  href: string;
  teaserTitle: string;
  teaserLockedLines: string[];
};

const CONCERNS: ConcernOption[] = [
  {
    key: "tojeong",
    label: "2027년 한 해 흐름이 고민이에요",
    sub: "다가올 새해의 기회 시기와 조심할 흐름",
    targetName: "2027 토정비결",
    href: "/fortune/tojeong/2027",
    teaserTitle: "2027년 상·하반기 핵심 갈림길",
    teaserLockedLines: [
      "상반기에는 새로운 제안이 들어오지만 속도 조절이 중요한 구간이 보입니다.",
      "하반기 특정 시기에 그동안 쌓아온 흐름이 결실로 이어질 가능성이 큽니다.",
    ],
  },
  {
    key: "wealth",
    label: "재물·돈 흐름이 고민이에요",
    sub: "돈이 모이는 구조와 새는 구멍 점검",
    targetName: "재물운",
    href: "/fortune/wealth",
    teaserTitle: "타고난 재물 그릇과 돈이 붙는 타이밍",
    teaserLockedLines: [
      "지출 패턴을 점검하면 의외의 곳에서 현금 흐름이 안정되는 구간이 열립니다.",
      "다가오는 분기에는 무리한 확장보다 지키며 키우는 전략이 유리하게 작용합니다.",
    ],
  },
  {
    key: "career",
    label: "직업·이직·앞날이 고민이에요",
    sub: "나에게 맞는 일의 방향과 변화 시기",
    targetName: "직업운",
    href: "/fortune/career",
    teaserTitle: "커리어 전환점과 강점이 빛나는 역할",
    teaserLockedLines: [
      "지금 자리에서 버틸지 움직일지 가르는 핵심 시그널이 사주 흐름에 나타나 있습니다.",
      "혼자 짊어지기보다 역할 분담이 명확한 환경에서 성과가 크게 올라갑니다.",
    ],
  },
  {
    key: "love",
    label: "연애·인연·관계가 고민이에요",
    sub: "사람 복과 나와 잘 맞는 인연의 결",
    targetName: "궁합·인연운",
    href: "/fortune/compatibility",
    teaserTitle: "인연이 깊어지는 시기와 관계의 핵심 열쇠",
    teaserLockedLines: [
      "마음을 열기까지 시간이 걸리지만 한 번 신뢰가 쌓이면 오래 이어지는 흐름입니다.",
      "가까운 시기에 관계의 온도를 바꾸는 대화의 계기가 자연스럽게 찾아옵니다.",
    ],
  },
  {
    key: "saju",
    label: "내 사주 전체를 편하게 보고 싶어요",
    sub: "타고난 성향·강점·대운 흐름 종합 풀이",
    targetName: "사주총평",
    href: "/fortune/saju",
    teaserTitle: "타고난 사주 구조와 10년 대운의 큰 흐름",
    teaserLockedLines: [
      "오행의 균형 속에서 나만의 무기가 되는 기운과 보완할 지점이 뚜렷하게 보입니다.",
      "지금 지나고 있는 대운의 성격을 알면 불필요한 불안을 크게 줄일 수 있습니다.",
    ],
  },
];

type DayGanProfile = {
  hanja: string;
  element: "목" | "화" | "토" | "금" | "수";
  elementColor: string;
  elementBg: string;
  metaphor: string;
  summary: string;
  concerns: Record<ConcernKey, string>;
};

const DAY_GAN_MAP: Record<string, DayGanProfile> = {
  갑: {
    hanja: "갑목(甲木)",
    element: "목",
    elementColor: "#1F6E52",
    elementBg: "#E6F5EE",
    metaphor: "하늘을 향해 곧게 뻗는 큰 나무",
    summary:
      "스스로 방향을 정하고 앞장설 때 가장 힘이 나는 기질이에요. 겉으로는 단단해 보여도 속마음은 여리고 책임감이 커서, 맡은 일을 끝까지 해내려는 마음이 깊습니다.",
    concerns: {
      tojeong:
        "2027년에는 새로운 판을 벌이기보다 이미 뿌리내린 일의 가지를 튼튼히 키울 때 흐름이 훨씬 안정돼요. 조급함만 내려놓으면 상반기보다 하반기가 더 단단해집니다.",
      wealth:
        "갑목 기운은 작은 이익에 흔들리기보다 장기적으로 쌓이는 자산 구조와 잘 맞아요. 남의 말보다 본인 기준으로 설계한 재무 계획이 결국 가장 큰 재물로 돌아옵니다.",
      career:
        "지시만 따르는 자리보다 주도권을 쥐고 기획하거나 이끄는 역할에서 역량이 살아나요. 지금 고민이 깊다면 '내가 성장할 수 있는 무대인가'를 첫 기준으로 삼아보세요.",
      love:
        "좋아하는 마음이 생기면 솔직하고 든든하게 곁을 지키는 편이에요. 다만 자존심 때문에 서운함을 숨기기 쉬우니, 부드러운 표현 한 마디가 관계를 크게 풀어줍니다.",
      saju:
        "큰 나무가 비바람을 견디며 자라듯, 초반보다 시간이 흐를수록 존재감이 커지는 사주예요. 나만의 중심축을 세울 때 주변의 귀인도 자연스럽게 모여듭니다.",
    },
  },
  을: {
    hanja: "을목(乙木)",
    element: "목",
    elementColor: "#267355",
    elementBg: "#E8F6EF",
    metaphor: "유연하게 뻗어 꽃을 피우는 생명력 강한 덩굴",
    summary:
      "부드러운 인상 뒤에 누구보다 질긴 회복력과 적응력을 품고 계세요. 상황과 사람의 마음을 빠르게 읽어내는 감각이 뛰어나, 어떤 환경에서도 결국 자기 자리를 만들어냅니다.",
    concerns: {
      tojeong:
        "2027년은 혼자 모든 걸 짊어지기보다 좋은 사람·팀과 손을 맞잡을 때 길이 열리는 해예요. 유연한 선택 하나가 생각보다 큰 전환점이 되어줄 수 있습니다.",
      wealth:
        "한 번에 크게 베팅하기보다 여러 갈래로 꾸준히 들어오는 흐름을 만들 때 재물이 편안하게 쌓여요. 인맥과 정보력이 곧 돈의 통로가 되는 기질입니다.",
      career:
        "사람과 사람을 잇거나 섬세한 감각·조율 능력이 필요한 일에서 빛이 나요. 환경 변화에 대한 두려움만 줄이면 새로운 자리에서도 금세 인정받을 수 있습니다.",
      love:
        "상대의 작은 변화도 잘 챙기는 다정한 매력이 있어요. 내 마음을 너무 뒤로 미루기보다 원하는 바를 편하게 이야기할수록 더 건강한 인연이 이어집니다.",
      saju:
        "겉은 부드럽지만 속은 쉽게 꺾이지 않는 외유내강의 전형이에요. 내 기운을 살려주는 환경과 사람을 고르는 안목이 인생의 만족도를 크게 좌우합니다.",
    },
  },
  병: {
    hanja: "병화(丙火)",
    element: "화",
    elementColor: "#B84A27",
    elementBg: "#FDF0EB",
    metaphor: "주변을 환하게 비추는 따뜻한 태양",
    summary:
      "숨김없이 밝고 에너지가 넘쳐 주변 사람들의 기분까지 끌어올리는 기질이에요. 한 번 마음이 움직이면 추진력이 대단하지만, 가끔 너무 빠르게 달려서 스스로 지칠 때도 있습니다.",
    concerns: {
      tojeong:
        "2027년에는 에너지를 여기저기 분산하기보다 정말 중요한 한두 가지에 집중할 때 성과가 또렷해져요. 열정의 속도를 조절하는 것이 한 해의 핵심 열쇠입니다.",
      wealth:
        "기분이나 순간의 판단으로 지출이 커지기 쉬운 편이라, 자동 저축처럼 미리 묶어두는 장치가 잘 맞아요. 사람이 모이는 일이나 드러나는 활동에서 수익 기회가 커집니다.",
      career:
        "눈에 띄는 성과가 보이거나 사람들과 소통·발표·기획하는 자리에서 존재감이 커져요. 답답하게 틀에 갇힌 일보다 자율성과 표현력이 살아나는 환경이 잘 맞습니다.",
      love:
        "애정을 아끼지 않고 진심을 솔직하게 표현하는 따뜻한 스타일이에요. 상대의 속도가 조금 느리더라도 기다려주는 여유를 더하면 인연이 한결 깊어집니다.",
      saju:
        "어디에 있어도 자연스럽게 중심이 되는 밝은 기운을 타고나셨어요. 내 열정을 식히지 않고 오래 유지할 수 있는 리듬을 찾는 것이 가장 큰 강점이 됩니다.",
    },
  },
  정: {
    hanja: "정화(丁火)",
    element: "화",
    elementColor: "#A63A4B",
    elementBg: "#FDEFF2",
    metaphor: "어둠을 조용히 밝히는 따뜻한 촛불",
    summary:
      "겉으로는 차분하고 섬세해 보이지만, 속에는 쉽게 꺼지지 않는 집중력과 단단한 승부욕을 품고 계세요. 한 번 마음을 준 일이나 사람에게는 끝까지 정성을 다하는 깊은 기질입니다.",
    concerns: {
      tojeong:
        "2027년은 겉으로 요란한 변화보다 조용히 실력을 다지고 핵심을 파고드는 흐름이 유리해요. 그동안 묵묵히 쌓아둔 정성이 빛을 보는 순간이 찾아옵니다.",
      wealth:
        "큰 한 방보다 전문성이나 꾸준한 신뢰를 바탕으로 차곡차곡 쌓이는 재물운이 강해요. 꼼꼼한 분석력을 살려 안정적인 자산을 불려가는 방식이 잘 맞습니다.",
      career:
        "깊이 파고드는 전문 분야, 분석, 상담, 콘텐츠처럼 섬세한 완성도가 요구되는 일에서 두각을 나타내요. 인정받지 못하는 자리라면 방향을 점검해볼 때입니다.",
      love:
        "가벼운 만남보다 마음이 통하는 깊은 인연을 소중히 여기세요. 속마음을 혼자 오래 삼키기보다 믿을 수 있는 사람에게는 조금씩 기대셔도 괜찮습니다.",
      saju:
        "은은하지만 가장 오래 타오르는 불빛처럼, 결정적인 순간에 남들이 못 보는 해답을 찾아내는 힘이 있어요. 감정 소모를 줄이고 나만의 몰입에 집중할 때 운이 열립니다.",
    },
  },
  무: {
    hanja: "무토(戊土)",
    element: "토",
    elementColor: "#9A6B16",
    elementBg: "#FBF4E4",
    metaphor: "흔들리지 않고 중심을 잡는 묵직한 큰 산",
    summary:
      "믿음직스럽고 포용력이 커서 주변 사람들이 자연스럽게 의지하는 기질이에요. 쉽게 흔들리지 않는 신중함이 강점이지만, 변화를 결심하기까지 고민이 길어지기도 합니다.",
    concerns: {
      tojeong:
        "2027년에는 지키고 싶은 것과 이제 비워야 할 것을 구분하는 정리가 필요해요. 무게중심을 가볍게 다듬고 나면 훨씬 편안한 흐름으로 넘어갈 수 있습니다.",
      wealth:
        "부동산이나 장기 저축처럼 눈에 보이고 단단한 자산 형태로 모을 때 재물이 잘 지켜져요. 주변 부탁으로 인한 지출만 단호히 선을 그으면 흐름이 안정됩니다.",
      career:
        "조직의 중심을 잡는 관리·운영·기획이나 신뢰가 핵심인 분야에서 오래 인정받아요. 변화가 필요하다면 완벽할 때까지 미루기보다 작은 실험부터 시작해보세요.",
      love:
        "한 번 맺은 인연을 묵직하게 지켜내는 든든한 편이에요. 마음속에 담아둔 따뜻한 감정을 말로 조금만 더 표현해 주면 상대가 훨씬 큰 안정감을 느낍니다.",
      saju:
        "큰 산처럼 시간이 쌓일수록 신뢰와 기반이 두터워지는 사주예요. 남의 짐까지 모두 떠안지 않고 내 영역을 지킬 때 본래의 복이 온전히 들어옵니다.",
    },
  },
  기: {
    hanja: "기토(己土)",
    element: "토",
    elementColor: "#8E6B23",
    elementBg: "#FAF4E6",
    metaphor: "씨앗을 품어 결실로 길러내는 비옥한 대지",
    summary:
      "세심하고 실속 있으며, 주어진 자원을 알뜰하게 키워내는 현실 감각이 뛰어나요. 겉으로 과시하지 않아도 묵묵히 결과를 만들어내어 주변의 신망을 얻는 기질입니다.",
    concerns: {
      tojeong:
        "2027년은 작은 습관과 일상의 정돈이 큰 결과로 이어지는 해예요. 걱정으로 미리 에너지를 쓰기보다 눈앞의 한 걸음을 챙길 때 예상 밖의 좋은 소식이 따릅니다.",
      wealth:
        "새는 돈을 막고 알차게 불리는 재능이 있어요. 무리한 투자보다 생활 밀착형 수익이나 꾸준한 적립 구조에서 안정적인 재물 흐름이 만들어집니다.",
      career:
        "디테일을 챙기고 실무를 완성도 있게 마무리하는 능력이 큰 무기예요. 교육·돌봄·기획·운영처럼 사람을 살피고 체계를 잡는 영역에서 오래 사랑받습니다.",
      love:
        "상대의 일상을 세심하게 챙겨주는 따뜻함이 큰 매력이에요. 상대에게 맞추느라 내 마음이 지치지 않도록 작은 서운함은 그때그때 부드럽게 나눠보세요.",
      saju:
        "무엇을 심어도 정성껏 키워내는 땅의 기운을 타고나셨어요. 내 마음을 먼저 돌보고 여유를 확보할수록 일과 관계 모두에서 풍성한 결실이 맺힙니다.",
    },
  },
  경: {
    hanja: "경금(庚金)",
    element: "금",
    elementColor: "#425674",
    elementBg: "#EDF2F8",
    metaphor: "단단하게 다듬어져 빛나는 원석과 강철",
    summary:
      "결단력과 의리가 뚜렷하고, 옳다고 믿는 방향은 끝까지 밀어붙이는 힘이 있어요. 불필요한 군더더기보다 핵심을 바로 짚어내는 명쾌함이 가장 큰 매력입니다.",
    concerns: {
      tojeong:
        "2027년은 망설이던 일에 매듭을 짓고 새 기준을 세우기에 좋은 흐름이에요. 단호함 속에 부드러운 대화 한 스푼을 더하면 원하던 결과를 훨씬 수월하게 얻습니다.",
      wealth:
        "결단력 있게 기회를 잡는 힘이 있지만, 확신이 들기 전까지는 충분히 검증하는 과정이 필요해요. 목표 금액과 기한을 숫자로 딱 정해둘 때 재물이 빠르게 모입니다.",
      career:
        "문제 해결, 의사결정, 구조 개편처럼 명확한 기준과 추진력이 필요한 일에서 빛이 나요. 애매한 환경에 오래 머물기보다 성과가 분명히 평가받는 무대가 잘 맞습니다.",
      love:
        "겉으로는 무뚝뚝해 보여도 내 사람이라고 정하면 누구보다 든든하게 지켜주는 편이에요. 솔직한 칭찬과 다정한 말투를 조금만 더하면 관계가 훨씬 부드러워집니다.",
      saju:
        "원석이 다듬어질수록 귀해지듯, 경험을 거칠수록 단단하고 대체 불가능한 실력이 쌓이는 사주예요. 나만의 원칙을 지키되 유연함만 보태면 큰 성취를 이룹니다.",
    },
  },
  신: {
    hanja: "신금(辛金)",
    element: "금",
    elementColor: "#53627C",
    elementBg: "#F1F3F8",
    metaphor: "섬세하게 세공되어 맑게 빛나는 보석",
    summary:
      "깔끔한 안목과 섬세한 감각, 그리고 스스로에 대한 기준이 높은 기질이에요. 겉으로는 단아하고 차분해 보여도 속에는 정확한 판단력과 예리한 통찰을 지니고 있습니다.",
    concerns: {
      tojeong:
        "2027년에는 남의 기준에 맞추느라 애쓰기보다 내 감각과 취향이 살아나는 선택이 운을 끌어올려요. 완벽주의로 스스로를 몰아붙이지 않는 여유가 중요합니다.",
      wealth:
        "가치를 알아보는 눈이 좋아 질 좋은 자산이나 실속 있는 기회를 잘 포착해요. 감정적인 소비만 줄이고 기준을 세워두면 깔끔하게 재물이 쌓이는 구조입니다.",
      career:
        "정밀함·미적 감각·품질 관리·전문 컨설팅처럼 디테일이 승부를 가르는 분야에서 높은 평가를 받아요. 나의 전문성을 브랜드화할수록 몸값이 올라갑니다.",
      love:
        "섬세하고 예의 바른 태도를 중요하게 여겨, 결이 맞는 사람과 깊은 교감을 나눠요. 상대의 작은 흠보다 함께 있을 때의 편안함에 집중하면 좋은 인연이 오래갑니다.",
      saju:
        "보석이 빛을 받으면 멀리서도 눈에 띄듯, 나를 알아주는 무대를 만날 때 가치가 크게 빛나는 사주예요. 스스로를 아끼고 단정히 가꿀수록 좋은 운이 따라옵니다.",
    },
  },
  임: {
    hanja: "임수(壬水)",
    element: "수",
    elementColor: "#23529C",
    elementBg: "#EBF2FC",
    metaphor: "넓고 깊게 흐르며 모든 것을 품는 큰 바다",
    summary:
      "생각의 스케일이 크고 지혜로우며, 상황을 한 발 물러서서 넓게 바라보는 통찰력이 있어요. 겉으로는 여유로워 보여도 속에는 깊은 고민과 큰 포부를 함께 품고 계십니다.",
    concerns: {
      tojeong:
        "2027년은 막혀 있던 생각이 트이고 새로운 시야가 열리는 흐름이에요. 머릿속 계획을 작은 실행으로 옮기기 시작할 때부터 운의 속도가 눈에 띄게 빨라집니다.",
      wealth:
        "돈의 흐름과 시장의 분위기를 읽는 감각이 좋아요. 다만 들어오는 만큼 크게 빠져나갈 수도 있으니, 큰 그림을 그리되 현금 관리 기준을 꼭 함께 두시는 게 좋습니다.",
      career:
        "전략 기획, 유통·플랫폼, 연구, 글로벌·확장형 프로젝트처럼 시야가 넓어야 하는 일에서 재능이 폭발해요. 답답한 반복 업무보다 변화와 배움이 있는 자리가 맞습니다.",
      love:
        "포용력이 크고 대화가 잘 통하는 사람에게 깊이 끌리는 편이에요. 속마음을 너무 깊게 숨기기보다 가끔은 솔직한 감정을 보여줄 때 관계가 한층 가까워집니다.",
      saju:
        "큰 강이 결국 바다로 모이듯, 다양한 경험이 나중에는 하나의 큰 자산으로 합쳐지는 사주예요. 방향을 정해 흐르기 시작하면 누구도 쉽게 막지 못하는 추진력이 생깁니다.",
    },
  },
  계: {
    hanja: "계수(癸水)",
    element: "수",
    elementColor: "#2A6B84",
    elementBg: "#E9F5F8",
    metaphor: "고요히 스며들어 생명을 깨우는 맑은 빗물",
    summary:
      "감수성과 직관이 뛰어나고, 남들이 놓치는 미세한 흐름까지 조용히 읽어내는 지혜로운 기질이에요. 부드럽고 사려 깊어서 함께 있으면 마음이 편안해지는 매력이 있습니다.",
    concerns: {
      tojeong:
        "2027년은 억지로 밀어붙이기보다 물 흐르듯 자연스러운 타이밍을 탈 때 좋은 일이 찾아와요. 내 직관이 불편하다고 느끼는 선택은 한 번 더 점검하고 넘어가세요.",
      wealth:
        "작은 물줄기가 모여 큰 저수지가 되듯, 꾸준하고 조용하게 모으는 방식이 가장 큰 복을 불러와요. 정보·지식·아이디어를 수익으로 연결하는 감각도 뛰어납니다.",
      career:
        "기획, 창작, 상담, 데이터·연구, 교육처럼 통찰력과 섬세한 공감이 필요한 일에서 빛이 나요. 감정 소모가 과한 환경만 피하면 오래도록 실력을 발휘할 수 있습니다.",
      love:
        "상대의 마음을 말없이도 잘 헤아려주는 다정한 인연이에요. 생각이 많아져 혼자 불안해지기 전에, 궁금한 점은 부드럽게 물어보는 편이 관계를 지켜줍니다.",
      saju:
        "맑은 물이 어디든 스며들어 길을 내듯, 조용하지만 결국 원하는 곳에 도달하는 저력이 있어요. 마음을 비우고 쉴 수 있는 나만의 시간을 챙길 때 직관이 더 선명해집니다.",
    },
  },
};

const OHAENG_META: Array<{ key: string; label: string; color: string; bg: string }> = [
  { key: "목", label: "목(木)", color: "#2D8A65", bg: "#E6F5EE" },
  { key: "화", label: "화(火)", color: "#D2573B", bg: "#FDEEE9" },
  { key: "토", label: "토(土)", color: "#C59023", bg: "#FCF4E1" },
  { key: "금", label: "금(金)", color: "#64748B", bg: "#EFF3F8" },
  { key: "수", label: "수(水)", color: "#2E63C6", bg: "#EBF2FD" },
];

type Props = {
  currentUser: User | null;
  onRequireLogin: (concernHref: string) => void;
  onShowFullManseryeok?: (formData: any) => void;
};

type Step = 1 | 2 | 3 | 4 | 5;

export default function SeolhwaMobileFunnel({
  currentUser,
  onRequireLogin,
  onShowFullManseryeok: _onShowFullManseryeok,
}: Props) {
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);
  const [selectedConcern, setSelectedConcern] = useState<ConcernOption>(CONCERNS[0]);

  const [name, setName] = useState("");
  const [gender, setGender] = useState<"여" | "남">("여");
  const [calType, setCalType] = useState<"양력" | "음력">("양력");
  const [isLeap, setIsLeap] = useState(false);
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [day, setDay] = useState("");
  const [hour, setHour] = useState("");
  const [minute, setMinute] = useState("");
  const [unknownTime, setUnknownTime] = useState(false);

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const yearInputRef = useRef<HTMLInputElement | null>(null);
  const monthInputRef = useRef<HTMLInputElement | null>(null);
  const dayInputRef = useRef<HTMLInputElement | null>(null);
  const hourInputRef = useRef<HTMLInputElement | null>(null);
  const minuteInputRef = useRef<HTMLInputElement | null>(null);

  const [formError, setFormError] = useState("");
  const [calculating, setCalculating] = useState(false);
  const [sajuData, setSajuData] = useState<any>(null);
  const [submittedForm, setSubmittedForm] = useState<any>(null);
  const [autoSavedForMember, setAutoSavedForMember] = useState(false);

  const dayGan = String(sajuData?.day?.gan || "").trim();
  const profile = DAY_GAN_MAP[dayGan] || DAY_GAN_MAP["정"];
  const displayName = name.trim() || "방문자";

  const ohaengItems = useMemo(() => {
    const raw = sajuData?.ohaengCount || {};
    const total = OHAENG_META.reduce((acc, item) => acc + (Number(raw[item.key]) || 0), 0) || 1;
    return OHAENG_META.map((item) => {
      const count = Number(raw[item.key]) || 0;
      return {
        ...item,
        count,
        pct: Math.round((count / total) * 100),
      };
    });
  }, [sajuData]);

  const enrichedSajuForTable = useMemo(() => {
    if (!sajuData) return null;
    try {
      return enrichDaeunSinsal(sajuData, submittedForm?.gender || gender);
    } catch {
      return sajuData;
    }
  }, [sajuData, submittedForm, gender]);

  const tableForm = useMemo(() => {
    if (!submittedForm) return null;
    const isUnknownHour =
      submittedForm.hour === "" ||
      submittedForm.hour === undefined ||
      Number(submittedForm.hour) === -1;
    return {
      ...submittedForm,
      hour: isUnknownHour ? -1 : submittedForm.hour,
    };
  }, [submittedForm]);

  const handleSelectConcern = (option: ConcernOption) => {
    setSelectedConcern(option);
    setStep(3);
  };

  const handleNextToBirth = () => {
    if (!name.trim()) {
      const msg = "이름 또는 닉네임을 입력해 주세요.";
      setFormError(msg);
      window.alert(msg);
      nameInputRef.current?.focus();
      return;
    }
    setFormError("");
    setStep(4);
  };

  const handleCalculateSaju = async () => {
    setFormError("");
    if (!name.trim()) {
      const msg = "이름 또는 닉네임을 입력해 주세요.";
      setFormError(msg);
      window.alert(msg);
      setStep(3);
      return;
    }
    const y = Number(year);
    const m = Number(month);
    const d = Number(day);

    if (!Number.isInteger(y) || y < 1920 || y > 2026) {
      setFormError("출생 연도를 4자리(1920~2026)로 정확히 입력해 주세요.");
      return;
    }
    if (!Number.isInteger(m) || m < 1 || m > 12) {
      setFormError("태어난 월을 1~12 사이로 입력해 주세요.");
      return;
    }
    if (!Number.isInteger(d) || d < 1 || d > 31) {
      setFormError("태어난 일을 1~31 사이로 입력해 주세요.");
      return;
    }

    let hourNum: number | string = "";
    let hourInputStr = "";
    if (!unknownTime && hour.trim() !== "") {
      const h = Number(hour);
      const min = minute.trim() === "" ? 0 : Number(minute);
      if (!Number.isInteger(h) || h < 0 || h > 23) {
        setFormError("태어난 시는 0~23 사이로 입력해 주세요.");
        return;
      }
      if (!Number.isInteger(min) || min < 0 || min > 59) {
        setFormError("태어난 분은 0~59 사이로 입력해 주세요.");
        return;
      }
      hourNum = h;
      hourInputStr = String(h).padStart(2, "0") + String(min).padStart(2, "0");
    }

    const payload = {
      profileName: name.trim(),
      gender,
      calType,
      isLeap: calType === "음력" ? isLeap : false,
      year: String(y),
      month: String(m),
      day: String(d),
      hour: hourNum,
      hourInput: hourInputStr,
      yajasi: false,
      isSelf: true,
      relationship: "본인",
    };

    try {
      setCalculating(true);
      const res = await fetch("/api/saju", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await res.json().catch(() => null);

      if (!res.ok || !result?.success || !result?.saju) {
        throw new Error(result?.error || "사주 만세력을 계산하지 못했습니다. 생년월일을 다시 확인해 주세요.");
      }

      setSajuData(result.saju);
      setSubmittedForm(payload);

      try {
        const entry = chartStorage.createStoredSajuChart(result.saju, payload);
        chartStorage.saveActiveSajuChart(entry);
        const savePendingFn = (chartStorage as Record<string, unknown>).savePendingSajuChart;
        if (typeof savePendingFn === "function") {
          (savePendingFn as (e: unknown) => void)(entry);
        }

        if (currentUser) {
          const saved = await chartStorage.persistActiveSajuChart(entry);
          if (saved?.saved) {
            setAutoSavedForMember(true);
          }
        }
      } catch {
        // 보조 저장 오류 시에도 무료 풀이 화면은 정상 표시
      }

      setStep(5);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "잠시 후 다시 시도해 주세요.");
    } finally {
      setCalculating(false);
    }
  };

  const handleContinueAfterResult = () => {
    if (currentUser) {
      router.push(selectedConcern.href);
      return;
    }
    try {
      chartStorage.savePendingFortunePath(selectedConcern.href);
    } catch {
      // 무시
    }
    onRequireLogin(selectedConcern.href);
  };

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-hidden bg-[#0E1B33] text-white">
      <style>{`
        @keyframes seolhwaBreathe {
          0% { transform: scale(1) translateY(0px); }
          100% { transform: scale(1.045) translateY(-4px); }
        }
        @keyframes seolhwaFadeUp {
          0% { opacity: 0; transform: translateY(10px); }
          100% { opacity: 1; transform: translateY(0px); }
        }
        @keyframes seolhwaSnow {
          0% { transform: translateY(-10px) translateX(0px); opacity: 0; }
          15% { opacity: 0.7; }
          85% { opacity: 0.5; }
          100% { transform: translateY(220px) translateX(16px); opacity: 0; }
        }
        .seolhwa-breathe { animation: seolhwaBreathe 11s ease-in-out infinite alternate; }
        .seolhwa-fade-up { animation: seolhwaFadeUp 0.42s ease-out both; }
        .seolhwa-snow { animation: seolhwaSnow 7s linear infinite; }
        .seolhwa-inline-manseryeok .saju-original-table {
          min-width: 0 !important;
          max-width: 100% !important;
          border-radius: 16px !important;
          color: #141D2F;
        }
        .seolhwa-inline-manseryeok .saju-profile-header {
          padding: 16px 14px !important;
          gap: 12px !important;
        }
        .seolhwa-inline-manseryeok .saju-profile-header__avatar {
          width: 46px !important;
          height: 46px !important;
        }
        .seolhwa-inline-manseryeok .saju-profile-header__name {
          font-size: 19px !important;
        }
        .seolhwa-inline-manseryeok .saju-profile-header__badge {
          font-size: 12.5px !important;
        }
        .seolhwa-inline-manseryeok .saju-profile-header__line {
          font-size: 14.5px !important;
        }
        .seolhwa-inline-manseryeok .saju-original-table .saju-original-table__pillars {
          min-width: 0 !important;
          width: 100% !important;
          border-radius: 0 !important;
        }
        .seolhwa-inline-manseryeok .saju-original-table [style*="grid-template-columns"] {
          grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
        }
        .seolhwa-inline-manseryeok .saju-original-table [style*="grid-template-columns"] > div {
          min-width: 0;
          overflow-wrap: anywhere;
        }
        .seolhwa-inline-manseryeok .saju-original-table__pillars [style*="font-size"],
        .seolhwa-inline-manseryeok .saju-original-table > div:not(.saju-profile-header) [style*="font-size"] {
          font-size: 13px !important;
          line-height: 1.48 !important;
        }
        .seolhwa-inline-manseryeok .saju-original-table__pillars > div > div {
          padding: 7px 2px !important;
        }
        .seolhwa-inline-manseryeok .saju-original-table [style*="width: 84"],
        .seolhwa-inline-manseryeok .saju-original-table [style*="width:84"] {
          box-sizing: border-box;
          width: 46px !important;
          max-width: 100% !important;
          height: 46px !important;
          font-size: 27px !important;
          border-radius: 8px !important;
        }
        .seolhwa-inline-manseryeok .saju-original-table [style*="dashed"][style*="height"] {
          font-size: 12px !important;
        }
        .seolhwa-inline-manseryeok .saju-original-table .saju-original-table__sinsal-heading {
          flex-wrap: wrap;
          gap: 8px !important;
          padding: 12px !important;
        }
        .seolhwa-inline-manseryeok .saju-original-table button {
          min-height: 40px;
          flex-shrink: 0;
          font-size: 12px !important;
        }
      `}</style>

      {step === 1 && (
        <SeolhwaVideoStage
          isLoggedIn={Boolean(currentUser)}
          onStartFunnel={() => setStep(2)}
          onRequireLogin={() => onRequireLogin("/home")}
        />
      )}

      {step >= 2 && (
        <div className="flex min-h-[100dvh] w-full flex-col bg-[#F7F8FC] text-[#141D2F]">
          <div className="relative h-[220px] w-full shrink-0 overflow-hidden bg-[#132340]">
            <SeolhwaIdleBanner />
            <div
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(14,27,51,0.52) 0%, rgba(14,27,51,0.12) 45%, rgba(14,27,51,0.82) 100%)",
              }}
            />

            <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-4 pt-3.5">
              <button
                type="button"
                onClick={() => {
                  setFormError("");
                  if (step === 2) setStep(1);
                  else if (step === 3) setStep(2);
                  else if (step === 4) setStep(3);
                  else setStep(4);
                }}
                className="inline-flex items-center gap-1 rounded-full bg-black/35 px-3 py-1.5 text-[13px] font-semibold text-white backdrop-blur-md"
              >
                <span aria-hidden="true">←</span>
                <span>이전</span>
              </button>

              <div className="flex items-center gap-1.5 rounded-full bg-black/35 px-3 py-1 text-[12px] font-bold text-[#F6DFA2] backdrop-blur-md">
                <span>설화 무료 사주</span>
                <span className="text-white/60">·</span>
                <span className="text-white">{step - 1}/4</span>
              </div>

              <Link
                href="/home"
                className="rounded-full bg-black/35 px-3 py-1.5 text-[13px] font-semibold text-white backdrop-blur-md"
              >
                닫기
              </Link>
            </div>

            <div className="absolute bottom-7 left-5 z-10 flex items-center gap-2">
              <span className="rounded-full bg-[#F6C84C] px-2.5 py-0.5 text-[11.5px] font-extrabold text-[#10203D]">
                설화
              </span>
              <span className="text-[13px] font-semibold text-white/95 drop-shadow">
                {step === 2 && "가장 큰 고민을 들려주세요"}
                {step === 3 && `${selectedConcern.targetName} 준비 · 1단계`}
                {step === 4 && `${selectedConcern.targetName} 준비 · 2단계`}
                {step === 5 && `${displayName}님의 무료 사주 첫풀이`}
              </span>
            </div>
          </div>

          <main className="seolhwa-fade-up relative z-10 -mt-5 mx-auto w-full max-w-[520px] flex-1 rounded-t-[24px] bg-[#F7F8FC] px-4 pt-5 pb-[calc(28px+env(safe-area-inset-bottom))]">
            {step === 2 && (
              <div>
                <div className="rounded-2xl border border-[#E4E9F4] bg-white p-4 shadow-[0_4px_14px_rgba(20,35,62,0.05)]">
                  <p className="text-[16px] font-bold leading-[1.55] text-[#141D2F]">
                    요즘 마음속에 가장 크게 자리한 <span className="text-[#245BC3]">고민</span>이 무엇인가요?
                  </p>
                  <p className="mt-1 text-[13.5px] text-[#667085]">
                    편하게 하나만 골라주시면 그 흐름부터 짚어드릴게요.
                  </p>
                </div>

                <div className="mt-4 flex flex-col gap-2.5">
                  {CONCERNS.map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => handleSelectConcern(opt)}
                      className="flex w-full items-center justify-between rounded-2xl border border-[#E1E7F2] bg-white px-4 py-4 text-left shadow-[0_2px_8px_rgba(20,35,62,0.03)] transition active:scale-[0.99] active:border-[#245BC3] active:bg-[#F3F7FF]"
                    >
                      <div className="min-w-0 pr-3">
                        <div className="text-[16px] font-extrabold text-[#141D2F]">{opt.label}</div>
                        <div className="mt-0.5 text-[13px] text-[#667085]">{opt.sub}</div>
                      </div>
                      <span className="shrink-0 text-[18px] font-bold text-[#245BC3]" aria-hidden="true">
                        ›
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step === 3 && (
              <div>
                <div className="rounded-2xl border border-[#E4E9F4] bg-white p-4 shadow-[0_4px_14px_rgba(20,35,62,0.05)]">
                  <p className="text-[16px] font-bold leading-[1.55] text-[#141D2F]">
                    좋아요, <span className="text-[#245BC3]">{selectedConcern.targetName}</span> 흐름으로 함께 볼게요.
                    <br />
                    먼저 성함과 성별을 알려주시겠어요?
                  </p>
                </div>

                <div className="mt-4 rounded-2xl border border-[#E4E9F4] bg-white p-5 shadow-sm">
                  <label htmlFor="seolhwa-name" className="block text-[14.5px] font-bold text-[#344054]">
                    이름 (또는 닉네임) <span className="text-[#D92D20]">*</span>
                  </label>
                  <input
                    ref={nameInputRef}
                    id="seolhwa-name"
                    type="text"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (formError) setFormError("");
                    }}
                    placeholder="이름을 입력해 주세요"
                    required
                    maxLength={20}
                    className="mt-2 w-full rounded-xl border border-[#D0D8E8] bg-[#FAFBFD] px-4 py-3.5 text-[16px] font-semibold text-[#141D2F] outline-none focus:border-[#245BC3] focus:bg-white"
                  />

                  <div className="mt-5">
                    <span className="block text-[14.5px] font-bold text-[#344054]">성별</span>
                    <div className="mt-2 grid grid-cols-2 gap-2.5">
                      {(["여", "남"] as const).map((g) => {
                        const active = gender === g;
                        return (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setGender(g)}
                            className={`rounded-xl border py-3.5 text-[16px] font-extrabold transition ${
                              active
                                ? "border-[#245BC3] bg-[#EDF3FF] text-[#1D4ED8]"
                                : "border-[#D5DDEA] bg-white text-[#475467]"
                            }`}
                          >
                            {g === "여" ? "여성" : "남성"}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {formError && (
                    <p role="alert" className="mt-3.5 rounded-xl bg-[#FEF2F2] px-3.5 py-2.5 text-[13.5px] font-bold text-[#B91C1C]">
                      {formError}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleNextToBirth}
                  className="mt-5 flex w-full items-center justify-center rounded-2xl bg-[#14233E] py-4 text-[17px] font-extrabold text-white shadow-md transition active:scale-[0.98]"
                >
                  다음으로 (생년월일 입력) →
                </button>
              </div>
            )}

            {step === 4 && (
              <div>
                <div className="rounded-2xl border border-[#E4E9F4] bg-white p-4 shadow-[0_4px_14px_rgba(20,35,62,0.05)]">
                  <p className="text-[16px] font-bold leading-[1.55] text-[#141D2F]">
                    이제 생년월일을 알려주세요.
                    <br />
                    <span className="text-[#245BC3]">태어난 시간까지 적어주시면 훨씬 정확하게</span> 볼 수 있어요.
                  </p>
                </div>

                <div className="mt-4 rounded-2xl border border-[#E4E9F4] bg-white p-5 shadow-sm">
                  <span className="block text-[14.5px] font-bold text-[#344054]">양력 · 음력</span>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {[
                      { label: "양력", cal: "양력" as const, leap: false },
                      { label: "음력 (평달)", cal: "음력" as const, leap: false },
                      { label: "음력 (윤달)", cal: "음력" as const, leap: true },
                    ].map((item) => {
                      const active = calType === item.cal && isLeap === item.leap;
                      return (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => {
                            setCalType(item.cal);
                            setIsLeap(item.leap);
                          }}
                          className={`rounded-xl border py-2.5 text-[14px] font-bold transition ${
                            active
                              ? "border-[#245BC3] bg-[#EDF3FF] text-[#1D4ED8]"
                              : "border-[#D5DDEA] bg-white text-[#475467]"
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  <span className="mt-5 block text-[14.5px] font-bold text-[#344054]">생년월일</span>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    <div>
                      <input
                        ref={yearInputRef}
                        type="text"
                        inputMode="numeric"
                        maxLength={4}
                        value={year}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, "").slice(0, 4);
                          setYear(val);
                          if (val.length === 4) {
                            monthInputRef.current?.focus();
                          }
                        }}
                        placeholder="1985"
                        aria-label="출생 연도"
                        className="w-full rounded-xl border border-[#D0D8E8] bg-[#FAFBFD] px-3 py-3 text-center text-[16px] font-bold text-[#141D2F] outline-none focus:border-[#245BC3] focus:bg-white"
                      />
                      <span className="mt-1 block text-center text-[12px] text-[#667085]">년 (4자리)</span>
                    </div>
                    <div>
                      <input
                        ref={monthInputRef}
                        type="text"
                        inputMode="numeric"
                        maxLength={2}
                        value={month}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, "").slice(0, 2);
                          setMonth(val);
                          if (val.length === 2) {
                            dayInputRef.current?.focus();
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Backspace" && !month) {
                            yearInputRef.current?.focus();
                          }
                        }}
                        placeholder="05"
                        aria-label="출생 월"
                        className="w-full rounded-xl border border-[#D0D8E8] bg-[#FAFBFD] px-3 py-3 text-center text-[16px] font-bold text-[#141D2F] outline-none focus:border-[#245BC3] focus:bg-white"
                      />
                      <span className="mt-1 block text-center text-[12px] text-[#667085]">월</span>
                    </div>
                    <div>
                      <input
                        ref={dayInputRef}
                        type="text"
                        inputMode="numeric"
                        maxLength={2}
                        value={day}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, "").slice(0, 2);
                          setDay(val);
                          if (val.length === 2 && !unknownTime) {
                            hourInputRef.current?.focus();
                          }
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Backspace" && !day) {
                            monthInputRef.current?.focus();
                          }
                        }}
                        placeholder="20"
                        aria-label="출생 일"
                        className="w-full rounded-xl border border-[#D0D8E8] bg-[#FAFBFD] px-3 py-3 text-center text-[16px] font-bold text-[#141D2F] outline-none focus:border-[#245BC3] focus:bg-white"
                      />
                      <span className="mt-1 block text-center text-[12px] text-[#667085]">일</span>
                    </div>
                  </div>

                  <div className="mt-5">
                    <div className="flex items-center justify-between">
                      <span className="text-[14.5px] font-bold text-[#344054]">태어난 시간 (24시간 기준)</span>
                      <span className="text-[12px] font-medium text-[#667085]">예: 오후 2시 15분 → 14 : 15</span>
                    </div>
                    {!unknownTime && (
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <div className="relative">
                          <input
                            ref={hourInputRef}
                            type="text"
                            inputMode="numeric"
                            maxLength={2}
                            value={hour}
                            onChange={(e) => {
                              const val = e.target.value.replace(/\D/g, "").slice(0, 2);
                              setHour(val);
                              if (val.length === 2) {
                                minuteInputRef.current?.focus();
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Backspace" && !hour) {
                                dayInputRef.current?.focus();
                              }
                            }}
                            placeholder="14"
                            aria-label="태어난 시"
                            className="w-full rounded-xl border border-[#D0D8E8] bg-[#FAFBFD] px-3 py-3 pr-9 text-center text-[16px] font-bold text-[#141D2F] outline-none focus:border-[#245BC3] focus:bg-white"
                          />
                          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[14px] font-bold text-[#667085]">
                            시
                          </span>
                        </div>
                        <div className="relative">
                          <input
                            ref={minuteInputRef}
                            type="text"
                            inputMode="numeric"
                            maxLength={2}
                            value={minute}
                            onChange={(e) => {
                              const val = e.target.value.replace(/\D/g, "").slice(0, 2);
                              setMinute(val);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Backspace" && !minute) {
                                hourInputRef.current?.focus();
                              }
                            }}
                            placeholder="00"
                            aria-label="태어난 분"
                            className="w-full rounded-xl border border-[#D0D8E8] bg-[#FAFBFD] px-3 py-3 pr-9 text-center text-[16px] font-bold text-[#141D2F] outline-none focus:border-[#245BC3] focus:bg-white"
                          />
                          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[14px] font-bold text-[#667085]">
                            분
                          </span>
                        </div>
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => setUnknownTime((prev) => !prev)}
                      className={`mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border py-3 text-[14px] font-bold transition ${
                        unknownTime
                          ? "border-[#245BC3] bg-[#EDF3FF] text-[#1D4ED8]"
                          : "border-[#DCE3F0] bg-[#F8FAFD] text-[#52607A]"
                      }`}
                    >
                      <span>{unknownTime ? "✓ 태어난 시간 모름으로 진행합니다" : "태어난 시간을 몰라요 (모르셔도 괜찮아요)"}</span>
                    </button>
                  </div>

                  {formError && (
                    <p role="alert" className="mt-3.5 rounded-xl bg-[#FEF2F2] px-3.5 py-2.5 text-[13.5px] font-bold text-[#B91C1C]">
                      {formError}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={calculating}
                  onClick={() => void handleCalculateSaju()}
                  className="mt-5 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#F6C84C] py-4 text-[17px] font-extrabold text-[#10203D] shadow-[0_8px_22px_rgba(246,200,76,0.34)] transition active:scale-[0.98] disabled:opacity-70"
                >
                  {calculating ? "설화가 만세력을 펼치고 있어요..." : "무료 사주 결과 보기 →"}
                </button>
              </div>
            )}

            {step === 5 && sajuData && (
              <div className="flex flex-col gap-4">
                <section className="rounded-2xl border border-[#E2E8F4] bg-white p-5 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center rounded-full px-3 py-1 text-[13px] font-extrabold"
                      style={{ backgroundColor: profile.elementBg, color: profile.elementColor }}
                    >
                      타고난 기운 · {profile.hanja}
                    </span>
                    <span className="text-[12.5px] font-semibold text-[#667085]">
                      만세력 원국 기반 즉시 풀이
                    </span>
                  </div>

                  <h2 className="mt-3 text-[20px] font-extrabold leading-[1.38] tracking-[-0.02em] text-[#141D2F]">
                    {displayName}님은{" "}
                    <span style={{ color: profile.elementColor }}>‘{profile.metaphor}’</span>의 기운을
                    타고나셨어요.
                  </h2>
                  <p className="mt-2.5 text-[15.5px] leading-[1.68] text-[#344054]">
                    {profile.summary}
                  </p>

                  <div className="mt-4 grid grid-cols-4 gap-2 rounded-xl bg-[#F6F8FC] p-3 text-center">
                    {[
                      { label: "시주", p: sajuData.hour },
                      { label: "일주(나)", p: sajuData.day, highlight: true },
                      { label: "월주", p: sajuData.month },
                      { label: "년주", p: sajuData.year },
                    ].map((col) => (
                      <div
                        key={col.label}
                        className={`rounded-lg py-2 ${
                          col.highlight ? "bg-white shadow-sm ring-1 ring-[#D4E0F7]" : ""
                        }`}
                      >
                        <div className="text-[11px] font-bold text-[#667085]">{col.label}</div>
                        <div className="mt-1 text-[17px] font-extrabold text-[#141D2F]">
                          {col.p?.gan ? `${col.p.gan}${col.p.ji}` : "모름"}
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3.5 grid grid-cols-5 gap-1.5">
                    {ohaengItems.map((el) => (
                      <div
                        key={el.key}
                        className="rounded-lg py-1.5 text-center"
                        style={{ backgroundColor: el.bg, color: el.color }}
                      >
                        <div className="text-[11px] font-bold">{el.label}</div>
                        <div className="text-[14px] font-extrabold">{el.count}</div>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-2xl border border-[#DCE5F7] bg-[#F5F8FF] p-5">
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-[#245BC3] px-2.5 py-0.5 text-[12px] font-bold text-white">
                      설화의 1차 조언
                    </span>
                    <span className="text-[14px] font-extrabold text-[#1D3B7A]">
                      {selectedConcern.targetName} 흐름
                    </span>
                  </div>
                  <p className="mt-2.5 text-[15.5px] leading-[1.7] text-[#1F2D49]">
                    {profile.concerns[selectedConcern.key]}
                  </p>
                </section>

                <section className="relative overflow-hidden rounded-2xl border border-[#1E335A] bg-[#11213D] p-5 text-white shadow-[0_10px_28px_rgba(17,33,61,0.22)]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13px] font-bold text-[#F6D273]">
                      🔒 이어서 볼 수 있는 심층 풀이
                    </span>
                    {autoSavedForMember && (
                      <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[12px] font-bold text-emerald-300">
                        내 사주 자동 저장됨 ✓
                      </span>
                    )}
                  </div>

                  <h3 className="mt-2 text-[18px] font-extrabold text-white">
                    {selectedConcern.teaserTitle}
                  </h3>

                  <div className="relative mt-3 rounded-xl bg-white/8 p-3.5">
                    <div className="select-none space-y-2 text-[14.5px] leading-[1.6] text-white/90 blur-[4.5px]">
                      {selectedConcern.teaserLockedLines.map((line, i) => (
                        <p key={i}>{line}</p>
                      ))}
                    </div>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="rounded-full border border-[#F6C84C]/50 bg-[#0E1B33]/85 px-3.5 py-1.5 text-[12.5px] font-bold text-[#F6DFA2]">
                        {currentUser ? "지금 바로 전체 풀이 열람 가능" : "로그인 후 무료로 바로 열람"}
                      </span>
                    </div>
                  </div>

                  <p className="mt-3.5 text-[14px] leading-[1.62] text-white/90">
                    {currentUser ? (
                      <>
                        입력하신 사주가 계정에 <strong>자동으로 저장</strong>되었어요.
                        언제든 다시 오셔서 이어서 보실 수 있어요.
                      </>
                    ) : (
                      <>
                        여기까지는 사주의 첫인상이에요. <strong>로그인해 두시면 입력하신 사주가 자동으로 저장</strong>되어
                        언제든 다시 오셔도 편하게 <strong>무료 풀이를 이어서</strong> 보실 수 있어요.
                      </>
                    )}
                  </p>

                  <button
                    type="button"
                    onClick={handleContinueAfterResult}
                    className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#F6C84C] px-4 py-4 text-[16.5px] font-extrabold text-[#10203D] shadow-[0_6px_18px_rgba(246,200,76,0.34)] transition active:scale-[0.98]"
                  >
                    <span>
                      {currentUser
                        ? `${selectedConcern.targetName} 무료 풀이 바로 보기 →`
                        : "3초 로그인하고 무료 풀이 이어보기 →"}
                    </span>
                  </button>

                </section>

                {enrichedSajuForTable && tableForm && (
                  <section
                    aria-label="입력한 사주 만세력 원국표"
                    className="seolhwa-inline-manseryeok mt-1"
                  >
                    <div className="mb-2.5 flex items-center justify-between px-1">
                      <h3 className="text-[16.5px] font-extrabold tracking-[-0.02em] text-[#141D2F]">
                        {displayName}님의 만세력 원국표
                      </h3>
                      <span className="text-[12px] font-semibold text-[#667085]">
                        정통 사주팔자 원국
                      </span>
                    </div>
                    <SajuTable saju={enrichedSajuForTable} form={tableForm} />
                  </section>
                )}
              </div>
            )}
          </main>
        </div>
      )}
    </div>
  );
}
