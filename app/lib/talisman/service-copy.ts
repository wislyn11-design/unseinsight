export type ServiceCopyTemplate = {
    headline: string;
    subtitle: string;
    description: string;
    aiPrompt: string;
  };
  
  export const SERVICE_COPY_TEMPLATES: Record<string, ServiceCopyTemplate> = {
    tojeong: {
      headline: "오직 {name}님만을 위해 빚은\n{days}일 살아있는 수호 부적",
      subtitle: "이달의 액운을 비켜가고 매일 아침 나만의 마음 처방이 바뀌는 맞춤 부적",
      description:
        "{name}님의 사주와 {month}월 흐름을 함께 읽어, 지금 가장 비어 있는 {element} 기운을 채우는 {hanja} 한 글자를 오직 당신을 위해 담았습니다. 발급하시면 {days}일간 매일 아침 그날의 일진에 맞춘 한 줄 처방이 부적에 새겨집니다.",
      aiPrompt: "이달의 구설·지출·성급함 액운을 다스리고 하루를 차분하게 여는 절충형 잠언",
    },
    wealth: {
      headline: "오직 {name}님의 재물 그릇을 지키는\n{days}일 재복 수호 부적",
      subtitle: "새어 나가는 지출을 막고 재물 흐름을 단단히 붙잡는 나만의 맞춤 부적",
      description:
        "{name}님의 사주 속 재물 흐름과 약한 기운을 세심하게 살펴, 들어온 복이 머물고 불어나도록 오직 당신을 위해 빚은 맞춤 부적입니다. {days}일간 매일 아침 현명한 재물 판단을 돕는 한 줄 처방이 함께합니다.",
      aiPrompt: "충동 소비와 재물 누수를 막고 단단한 재물 습관을 세우는 깊이 있는 잠언",
    },
    children: {
      headline: "우리 아이의 앞길을 환히 밝히는\n{days}일 학업 · 마음 수호 부적",
      subtitle: "집중력과 마음의 안정을 지켜주는 오직 아이만을 위한 맞춤 부적",
      description:
        "{name}의 타고난 기질과 부족한 오행을 살펴, 흔들림 없이 자기 길을 걸어가도록 응원하는 맞춤 부적입니다. {days}일간 매일 아침 자신감과 차분함을 길러주는 따뜻한 지혜의 한 줄이 새겨집니다.",
      aiPrompt: "아이의 자존감·집중력·정서 안정을 돕는 따뜻하고 이해하기 쉬운 격려 잠언",
    },
    saju: {
      headline: "{name}님의 평생 사주 균형을 맞추는\n오직 당신만의 개운 부적",
      subtitle: "타고난 사주의 빈 기운을 채워 삶의 중심을 잡아주는 나만의 부적",
      description:
        "{name}님의 사주 원국에서 가장 보완이 필요한 기운을 한 글자에 응축해 담았습니다. 한 번 저장하고 잊는 그림이 아니라, {days}일간 매일 아침 내 삶의 방향을 다잡아 주는 살아있는 맞춤 부적입니다.",
      aiPrompt: "타고난 사주의 약한 기운을 보완하고 삶의 중심을 지켜주는 철학적이고 쉬운 잠언",
    },
    compatibility: {
      headline: "두 사람의 인연을 부드럽게 잇는\n{days}일 화합 · 인연 부적",
      subtitle: "오해는 덜고 온기는 깊어지게 돕는 두 사람만의 맞춤 부적",
      description:
        "서로 다른 두 기운이 부딪히지 않고 조화롭게 어우러지도록 빚은 맞춤 부적입니다. {days}일간 매일 아침 관계를 따뜻하게 지키는 대화와 배려의 한 줄 처방이 부적에 새겨집니다.",
      aiPrompt: "관계 속 오해를 줄이고 서로의 온기를 지키는 부드럽고 지혜로운 잠언",
    },
    today: {
      headline: "흔들리는 하루의 중심을 잡아주는\n오직 {name}님만의 매일 나침반 부적",
      subtitle: "매일 바뀌는 일진에 맞춰 하루를 단단히 여는 나만의 수호 부적",
      description:
        "{name}님의 매일 운세 흐름에 맞춰 마음을 다스리고 좋은 기운을 끌어당기는 맞춤 부적입니다. {days}일간 매일 아침 나만을 위한 한 줄 나침반이 스마트폰 부적에 담깁니다.",
      aiPrompt: "매일의 일진 변화에 맞춰 하루의 중심을 잡아주는 맑고 담백한 잠언",
    },
    face: {
      headline: "복이 머무는 밝은 기운을 더하는\n오직 {name}님만의 개운 부적",
      subtitle: "좋은 인연과 귀인을 부르는 밝은 기운을 채우는 나만의 부적",
      description:
        "{name}님이 가진 본래의 좋은 기운을 더욱 또렷하게 밝혀 주는 맞춤 부적입니다. {days}일간 매일 아침 마음의 표정과 기운을 환하게 가꾸는 한 줄 처방이 새겨집니다.",
      aiPrompt: "마음의 여유와 밝은 기운으로 귀인과 좋은 인연을 부르는 따뜻한 잠언",
    },
    shop: {
      headline: "오직 {name}님의 소원을 담아 빚은\n{days}일 살아있는 맞춤 부적",
      subtitle: "내 사주와 소원에 맞춰 매일 새로운 처방 글귀가 바뀌는 디지털 부적",
      description:
        "누구에게나 똑같은 그림이 아니라, 오직 {name}님의 사주와 바람을 담아 완성하는 맞춤 부적입니다. {days}일간 매일 아침 마음을 지키는 한 줄 처방이 부적에 새겨집니다.",
      aiPrompt: "개인의 소원과 마음의 평온을 지키는 깊고 따뜻한 절충형 잠언",
    },
  };
  
  export function getServiceCopyTemplate(displayPages: string[] = []): ServiceCopyTemplate {
    const priority = ["tojeong", "wealth", "children", "saju", "compatibility", "today", "face", "shop"];
    const matched = priority.find((key) => displayPages.includes(key)) || "shop";
    return SERVICE_COPY_TEMPLATES[matched] || SERVICE_COPY_TEMPLATES.shop;
  }
  
  export function formatPersonalizedCopy(
    template: string,
    vars: {
      name?: string;
      month?: number | string;
      element?: string;
      hanja?: string;
      days?: number | string;
    },
  ): string {
    const safeName = vars.name?.trim() || "당신";
    return (template || "")
      .replaceAll("{name}", safeName)
      .replaceAll("{month}", String(vars.month ?? "이달"))
      .replaceAll("{element}", vars.element || "부족한 오행")
      .replaceAll("{hanja}", vars.hanja || "榮(영화 영)")
      .replaceAll("{days}", String(vars.days ?? 30));
  }