/**
 * 방문자 정체(Vercel 자동봇 · 검색엔진 봇 · 해외 클라우드 봇 · 일반 방문자) 판별 및
 * 이상 접속 행동(해킹 스캔 · 과다 요청 · 장난/반복 광클 · 스크래핑 · 다중 계정 IP 등) 자동 분석 유틸
 */

const SUSPICIOUS_PATH_RE =
  /(\.env|wp-admin|wp-login|wp-content|xmlrpc|phpmyadmin|\.git|\/etc\/passwd|\.php$|cgi-bin|actuator|graphql)/i;

const VERCEL_SCREENSHOT_IP_PREFIXES = [
  "13.57.",    // AWS us-west-1 (Vercel 배포 미리보기·점검 봇 다수 사용)
  "54.183.",   // AWS us-west-1 (Vercel 배포 미리보기·점검 봇 다수 사용)
  "76.76.21.", // Vercel Edge
  "64.252.",
];

const AWS_CLOUD_IP_PREFIXES = [
  "3.", "13.", "15.", "18.", "34.", "35.", "44.", "52.", "54.", "99.",
];

export function identifyVisitorSource({
  isMember = false,
  ipAddresses = [],
  userAgents = [],
  services = [],
  totalDwellSec = 0,
  pageViews = 0,
} = {}) {
  const joinedUa = (Array.isArray(userAgents) ? userAgents : []).join(" ");
  const ips = (Array.isArray(ipAddresses) ? ipAddresses : []).filter(Boolean);

  if (isMember) {
    return {
      kind: "member",
      isBot: false,
      isSafeBot: false,
      label: "로그인 회원",
      shortLabel: "회원",
      tone: "member",
      note: "정상 로그인 회원",
    };
  }

  // 1) User-Agent 기반 명시적 봇 판별
  if (/vercel|vercel-screenshot|vercel-favicon/i.test(joinedUa)) {
    return {
      kind: "vercel_bot",
      isBot: true,
      isSafeBot: true,
      label: "Vercel 자동봇",
      shortLabel: "Vercel 자동봇",
      tone: "safe_bot",
      note: "배포 직후 화면 점검·미리보기 생성 봇 (정상)",
    };
  }
  if (/Googlebot|AdsBot-Google|Google-InspectionTool|Mediapartners-Google/i.test(joinedUa)) {
    return {
      kind: "search_bot",
      isBot: true,
      isSafeBot: true,
      label: "구글 검색봇",
      shortLabel: "구글 봇",
      tone: "safe_bot",
      note: "구글 검색 색인 수집 봇 (정상)",
    };
  }
  if (/Yeti|NaverBot/i.test(joinedUa)) {
    return {
      kind: "search_bot",
      isBot: true,
      isSafeBot: true,
      label: "네이버 검색봇",
      shortLabel: "네이버 봇",
      tone: "safe_bot",
      note: "네이버 검색 수집 봇 (정상)",
    };
  }
  if (/kakaotalk-scrap|Daum|KakaoBot/i.test(joinedUa)) {
    return {
      kind: "preview_bot",
      isBot: true,
      isSafeBot: true,
      label: "카카오·다음 봇",
      shortLabel: "카카오 봇",
      tone: "safe_bot",
      note: "링크 공유 미리보기 수집 봇 (정상)",
    };
  }
  if (/bingbot|BingPreview|DuckDuckBot|Applebot|Slackbot|facebookexternalhit|Twitterbot/i.test(joinedUa)) {
    return {
      kind: "search_bot",
      isBot: true,
      isSafeBot: true,
      label: "검색·미리보기 봇",
      shortLabel: "검색·공유 봇",
      tone: "safe_bot",
      note: "외부 검색엔진 또는 링크 미리보기 봇 (정상)",
    };
  }

  // 2) Vercel 배포 시 자주 잡히는 AWS us-west-1 (13.57.* / 54.183.*) 패턴
  const isVercelAwsIp = ips.some((ip) =>
    VERCEL_SCREENSHOT_IP_PREFIXES.some((prefix) => String(ip).startsWith(prefix)),
  );
  const onlyLandingOrHome =
    services.length > 0 &&
    services.every((s) => ["홈", "메인(랜딩)"].includes(s.service));
  const isHeadlessUa = /HeadlessChrome|Puppeteer|Playwright|Lighthouse/i.test(joinedUa);

  if (isVercelAwsIp && (isHeadlessUa || (totalDwellSec === 0 && onlyLandingOrHome))) {
    return {
      kind: "vercel_bot",
      isBot: true,
      isSafeBot: true,
      label: "Vercel 자동봇 (AWS)",
      shortLabel: "Vercel 자동봇",
      tone: "safe_bot",
      note: "Vercel 배포·상태 점검용 AWS 자동 접속 (정상)",
    };
  }

  // 3) 일반 자동화·스크래핑 도구 UA
  if (
    /HeadlessChrome|Puppeteer|Playwright|Selenium|PhantomJS|python-requests|curl\/|wget\/|Go-http-client|Scrapy|axios\/|node-fetch|bot|crawler|spider/i.test(
      joinedUa,
    )
  ) {
    return {
      kind: "crawler_bot",
      isBot: true,
      isSafeBot: false,
      label: "외부 자동화 봇",
      shortLabel: "외부 자동봇",
      tone: "warn_bot",
      note: "자동화 브라우저·크롤러 접속 (반복 요청 시 확인 권장)",
    };
  }

  // 4) 기타 해외 클라우드(AWS/GCP) IP에서 체류 0초 반복 접속
  const isCloudIp = ips.some((ip) =>
    AWS_CLOUD_IP_PREFIXES.some((prefix) => String(ip).startsWith(prefix)),
  );
  if (isCloudIp && totalDwellSec === 0 && pageViews >= 1) {
    return {
      kind: "cloud_bot",
      isBot: true,
      isSafeBot: false,
      label: "해외 클라우드 봇",
      shortLabel: "클라우드 봇",
      tone: "warn_bot",
      note: "해외 클라우드(AWS/GCP 등) 서버 자동 접속",
    };
  }

  return {
    kind: "guest",
    isBot: false,
    isSafeBot: false,
    label: "일반 비회원",
    shortLabel: "비회원",
    tone: "guest",
    note: "일반 방문자",
  };
}

export function analyzeVisitorRisk({
  identity,
  isMember = false,
  pageViews = 0,
  totalDwellSec = 0,
  rawEventCount = 0,
  warnCount = 0,
  criticalCount = 0,
  paths = [],
  ipAccountCount = 0,
  apiGenerationCount = 0,
  maxBurstPerMin = 0,
  shortHitCount = 0,
} = {}) {
  const reasons = [];
  let score = 0;

  // 1) 과다 요청 차단 또는 위험(critical) 보안 이벤트 발생
  if (criticalCount > 0) {
    score += 75;
    reasons.push(`위험 보안 이벤트 ${criticalCount}건 감지 (과다 요청 차단 등)`);
  } else if (warnCount >= 2) {
    score += 35;
    reasons.push(`주의 보안 경고 ${warnCount}건 누적`);
  }

  // 2) 해킹 취약점 스캔 경로 탐색 (.env, wp-admin 등)
  const probedPaths = (Array.isArray(paths) ? paths : []).filter((p) =>
    SUSPICIOUS_PATH_RE.test(String(p || "")),
  );
  if (probedPaths.length > 0) {
    score += 85;
    reasons.push(`해킹 취약점 스캔 의심 (${probedPaths[0]})`);
  }

  // 3) 비회원이 /admin 경로 직접 탐색
  if (!isMember && (Array.isArray(paths) ? paths : []).some((p) => String(p || "").startsWith("/admin"))) {
    score += 65;
    reasons.push("비회원의 관리자(/admin) 무단 접근 시도");
  }

  // 4) 장난·광클·새로고침 반복 의심 (1분 내 20회 이상 폭주 또는 1초 미만 초단기 이탈 10회 이상)
  if (!identity?.isSafeBot && maxBurstPerMin >= 30) {
    score += 65;
    reasons.push(`1분 내 ${maxBurstPerMin}회 초고속 폭주 요청 (장난·공격 의심)`);
  } else if (!identity?.isSafeBot && maxBurstPerMin >= 18) {
    score += 35;
    reasons.push(`1분 내 ${maxBurstPerMin}회 반복 요청 (새로고침·장난 의심)`);
  }

  if (!identity?.isSafeBot && shortHitCount >= 12) {
    score += 40;
    reasons.push(`1초 미만 초단기 반복 이탈 ${shortHitCount}회 (장난·봇 의심)`);
  }

  // 5) 초고속 자동 스크래핑 의심 (체류시간 거의 없이 25회 이상 대량 조회)
  if (!identity?.isSafeBot && pageViews >= 25 && totalDwellSec < Math.max(15, pageViews * 0.8)) {
    score += 55;
    reasons.push(`체류시간 없이 ${pageViews}회 대량 조회 (스크래핑 의심)`);
  } else if (!identity?.isSafeBot && rawEventCount >= 100) {
    score += 40;
    reasons.push(`단기간 과도한 요청 (${rawEventCount}회)`);
  }

  // 6) 동일 IP에서 로그인 계정 3개 이상 접속
  if (ipAccountCount >= 3) {
    score += 35;
    reasons.push(`동일 IP에서 서로 다른 계정 ${ipAccountCount}개 접속`);
  }

  // 7) 미확인 외부 자동화 봇(안전 봇 제외)이 여러 페이지를 탐색
  if (identity?.isBot && !identity?.isSafeBot && pageViews >= 5) {
    score += 35;
    reasons.push(`미확인 자동화 봇의 다중 페이지 탐색 (${pageViews}회)`);
  }

  // 8) 회원 1명이 단기간 AI 풀이 과다 생성 (비용 폭탄 방지)
  if (isMember && apiGenerationCount >= 25) {
    score += 40;
    reasons.push(`AI 풀이 단시간 과다 생성 (${apiGenerationCount}건)`);
  }

  let level = "normal";
  if (score >= 60) level = "danger";
  else if (score >= 30) level = "watch";

  return {
    level, // normal | watch | danger
    score,
    reasons,
  };
}
