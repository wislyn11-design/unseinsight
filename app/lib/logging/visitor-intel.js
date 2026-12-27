/**
 * 운세인사이트 방문자 정체 판별 & 실전 해킹·이상 접속 탐지 엔진 (v3)
 * - 일반 비회원 방문이나 로그아웃 직후 단발 /admin 열람 같은 오탐을 줄이고,
 *   실제 해커(취약점 스캔·SQLi/XSS·공격 툴·무차별 대입·반복 침입·스크래핑·장난 폭주) 패턴을 정밀 탐지합니다.
 */

export const EXPLOIT_PATH_RE =
  /(\/\.env($|[/.])|\/\.git($|\/)|\/wp-admin(\/|$)|\/wp-login\.php|\/wp-content\/|\/xmlrpc\.php|\/phpmyadmin|\/etc\/passwd|\/cgi-bin\/|\.php$|\.asp$|\.aspx$|\.jsp$|\.sql$|\.bak$)/i;

export const INJECTION_PAYLOAD_RE =
  /(\bunion\s+(all\s+)?select\b|\bor\s+1\s*=\s*1\b|\band\s+1\s*=\s*1\b|\bsleep\s*\(\s*\d|\bbenchmark\s*\(|<\s*script\b|javascript:|(\.\.\/){2,}|%2e%2e%2f)/i;

export const HACK_TOOL_UA_RE =
  /(sqlmap|nikto|nmap|nuclei|masscan|dirbuster|gobuster|ffuf|wfuzz|acunetix|netsparker|burpsuite|zgrab|wpscan|hydra|metasploit)/i;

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

  if (HACK_TOOL_UA_RE.test(joinedUa)) {
    return {
      kind: "attack_tool",
      isBot: true,
      isSafeBot: false,
      label: "해킹 스캐너 툴",
      shortLabel: "공격 툴",
      tone: "warn_bot",
      note: "공격·취약점 스캔 전용 도구 서명 감지 (즉시 차단 권장)",
    };
  }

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

  // 1) User-Agent 기반 정상 봇 판별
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
  hasMemberEmail = false,
  isAllowlisted = false,
  pageViews = 0,
  totalDwellSec = 0,
  rawEventCount = 0,
  warnCount = 0,
  criticalCount = 0,
  attackProbeCount = 0,
  loginFailCount = 0,
  unauthorizedCount = 0,
  guestAdminHitCount = 0,
  guestAdminUniquePaths = 0,
  paths = [],
  userAgents = [],
  emptyUaCount = 0,
  distinctPageCount = 0,
  ipAccountCount = 0,
  apiGenerationCount = 0,
  maxBurstPerMin = 0,
  shortHitCount = 0,
} = {}) {
  // 관리자가 '이상감지 해제(정상 허용)'한 대상은 즉시 정상 처리
  if (isAllowlisted) {
    return {
      level: "normal",
      score: 0,
      tags: [],
      reasons: [],
      exemptReason: "관리자 정상 허용(이상감지 해제)",
    };
  }

  // 등록된 회원 이메일 주소로 로그인한 접속은 이상감지 대상에서 제외
  if (hasMemberEmail) {
    return {
      level: "normal",
      score: 0,
      tags: [],
      reasons: [],
      exemptReason: "등록 회원 이메일 제외",
    };
  }

  const reasons = [];
  const tags = [];
  let score = 0;

  const safePaths = Array.isArray(paths) ? paths : [];
  const safeUas = Array.isArray(userAgents) ? userAgents : [];
  const joinedUa = safeUas.join(" ");

  // [규칙 1] 해킹 전문 스캐너 도구 감지 (sqlmap, nikto, nuclei 등)
  if (HACK_TOOL_UA_RE.test(joinedUa)) {
    score += 90;
    tags.push("공격 툴");
    reasons.push("해킹·취약점 스캔 전용 도구(User-Agent) 감지");
  }

  // [규칙 2] 서버 방화벽(proxy) 실시간 공격 프로브 포착 (SQLi·XSS·.env·wp-admin 등)
  if (attackProbeCount > 0) {
    score += 90;
    tags.push("해킹 스캔");
    reasons.push(`실시간 해킹·취약점 공격 시도 ${attackProbeCount}건 차단됨`);
  } else {
    const probedPath = safePaths.find((p) => EXPLOIT_PATH_RE.test(String(p || "")));
    const injectedPath = safePaths.find((p) => INJECTION_PAYLOAD_RE.test(String(p || "")));
    if (injectedPath) {
      score += 90;
      tags.push("인젝션 공격");
      reasons.push(`SQL 인젝션·XSS 의심 구문 감지 (${String(injectedPath).slice(0, 60)})`);
    } else if (probedPath) {
      score += 85;
      tags.push("취약점 스캔");
      reasons.push(`해킹 취약점 파일 스캔 의심 (${String(probedPath).slice(0, 60)})`);
    }
  }

  // [규칙 3] 과다 요청 차단(rate_limit) 등 위험 보안 이벤트 / 비인가 API 접근
  if (criticalCount > 0 && attackProbeCount === 0) {
    score += 75;
    tags.push("보안 차단");
    reasons.push(`위험 보안 이벤트 ${criticalCount}건 발생 (과다 요청 차단 등)`);
  } else if (warnCount >= 3) {
    score += 35;
    tags.push("경고 누적");
    reasons.push(`보안 주의 경고 ${warnCount}건 누적`);
  }

  if (unauthorizedCount >= 3) {
    score += 70;
    tags.push("권한 침입");
    reasons.push(`비인가 API·타인 데이터 접근 시도 ${unauthorizedCount}회`);
  }

  // [규칙 4] 로그인 무차별 대입(Brute-Force) 시도
  if (loginFailCount >= 5) {
    score += 75;
    tags.push("비밀번호 대입");
    reasons.push(`로그인 실패 ${loginFailCount}회 반복 (무차별 비밀번호 대입 의심)`);
  } else if (loginFailCount >= 3) {
    score += 35;
    tags.push("로그인 실패");
    reasons.push(`로그인 실패 ${loginFailCount}회 누적`);
  }

  // [규칙 5] 비회원의 관리자(/admin) 반복 무단 탐색 (단발 1~2회 실수/북마크 접속은 오탐 방지로 제외)
  if (!isMember) {
    if (guestAdminHitCount >= 5 || guestAdminUniquePaths >= 3) {
      score += 70;
      tags.push("관리자 침입");
      reasons.push(
        `비회원의 관리자(/admin) 반복 침입 시도 (${guestAdminHitCount}회 · 경로 ${guestAdminUniquePaths}곳)`,
      );
    } else if (guestAdminHitCount >= 3 || guestAdminUniquePaths >= 2) {
      score += 40;
      tags.push("관리자 탐색");
      reasons.push(
        `비회원의 관리자(/admin) 다중 경로 탐색 (${guestAdminHitCount}회 · 경로 ${guestAdminUniquePaths}곳)`,
      );
    }
  }

  // [규칙 6] 단시간 폭주·장난 새로고침(DDoS/DoS 의심)
  if (!identity?.isSafeBot && maxBurstPerMin >= 35) {
    score += 65;
    tags.push("초고속 폭주");
    reasons.push(`1분 내 ${maxBurstPerMin}회 초고속 폭주 요청 (공격·장난 의심)`);
  } else if (!identity?.isSafeBot && maxBurstPerMin >= 20) {
    score += 35;
    tags.push("반복 폭주");
    reasons.push(`1분 내 ${maxBurstPerMin}회 반복 요청 (새로고침 장난 의심)`);
  }

  if (!identity?.isSafeBot && shortHitCount >= 15) {
    score += 40;
    tags.push("초단기 반복");
    reasons.push(`1초 미만 초단기 반복 이탈 ${shortHitCount}회 (장난·자동화 의심)`);
  }

  // [규칙 7] 자동 스크래핑(콘텐츠 긁어가기) 의심
  if (!identity?.isSafeBot && pageViews >= 30 && totalDwellSec < Math.max(15, pageViews * 0.8)) {
    score += 55;
    tags.push("스크래핑");
    reasons.push(`체류시간 없이 ${pageViews}회 대량 순회 (자동 스크래핑 의심)`);
  } else if (!identity?.isSafeBot && distinctPageCount >= 8 && totalDwellSec === 0) {
    score += 45;
    tags.push("고속 탐색");
    reasons.push(`체류 0초로 서로 다른 페이지 ${distinctPageCount}곳 고속 탐색`);
  } else if (!identity?.isSafeBot && rawEventCount >= 120) {
    score += 40;
    tags.push("과다 요청");
    reasons.push(`단기간 과도한 요청 누적 (${rawEventCount}회)`);
  }

  // [규칙 8] 브라우저 위장(UA 변조) 또는 User-Agent 없는 비정상 스크립트 반복
  if (!identity?.isSafeBot && safeUas.length >= 4) {
    score += 40;
    tags.push("UA 위장");
    reasons.push(`동일 IP에서 서로 다른 브라우저/기기 서명 ${safeUas.length}종 변조 의심`);
  } else if (!identity?.isSafeBot && emptyUaCount >= 3) {
    score += 40;
    tags.push("비정상 요청");
    reasons.push(`브라우저 정보(User-Agent) 없는 자동 스크립트 요청 ${emptyUaCount}회`);
  }

  // [규칙 9] 동일 IP 다중 계정(4개 이상 — 가족 공용 Wi-Fi 2~3명 오탐 방지)
  if (ipAccountCount >= 4) {
    score += 40;
    tags.push("다중 계정");
    reasons.push(`동일 IP에서 서로 다른 로그인 계정 ${ipAccountCount}개 접속 (계정 탈취·어뷰징 의심)`);
  }

  // [규칙 10] 미확인 외부 자동화 봇의 다중 탐색 / AI 풀이 비용 폭탄
  if (identity?.isBot && !identity?.isSafeBot && pageViews >= 8) {
    score += 35;
    tags.push("미확인 봇");
    reasons.push(`미확인 외부 자동화 봇의 다중 페이지 수집 (${pageViews}회)`);
  }
  if (isMember && apiGenerationCount >= 30) {
    score += 45;
    tags.push("API 과다");
    reasons.push(`AI 풀이 단시간 과다 생성 (${apiGenerationCount}건 · API 비용 폭탄 주의)`);
  }

  let level = "normal";
  if (score >= 60) level = "danger";
  else if (score >= 30) level = "watch";

  return {
    level, // normal | watch | danger
    score,
    tags,
    reasons,
  };
}
