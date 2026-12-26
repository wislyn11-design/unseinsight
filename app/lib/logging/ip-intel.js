/**
 * IP 출처(국가·도시·통신사/클라우드·VPN 여부) 조회 및
 * 관리자용 "어떤 IP로 보이는지 + 왜 이상감지인지" 한눈에 판정 요약 생성 유틸
 */

const IP_CACHE = new Map(); // ip -> { expiresAt, info }
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24시간 캐시
const MAX_CACHE_SIZE = 500;

const CLOUD_ORG_RE =
  /(amazon|aws|google\s*cloud|google\s*llc|microsoft|azure|digitalocean|ovh|vultr|linode|akamai|alibaba|aliyun|tencent|hetzner|oracle|cloudflare|leaseweb|contabo|fastly|choopa|scaleway|upcloud|hostinger|vercel|heroku|fly\.io|render|naver\s*cloud|nhn\s*cloud|kt\s*cloud|cafe24|gabia)/i;

const VPN_ORG_RE =
  /(vpn|proxy|tor\s*exit|mullvad|nordvpn|expressvpn|surfshark|proton|private\s*internet|windscribe|cyberghost|hide\.me|tunnelbear)/i;

const KR_MOBILE_RE =
  /(sk\s*telecom|skt|kt\s*corp|korea\s*telecom|lg\s*uplus|lg\s*telecom|ktf|lgu\+)/i;

function isPrivateOrLocalIp(ip) {
  const s = String(ip || "").trim().toLowerCase();
  if (!s || s === "unknown" || s === "::1" || s === "localhost") return true;
  if (s.startsWith("127.") || s.startsWith("10.") || s.startsWith("192.168.")) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(s)) return true;
  if (s.startsWith("fc") || s.startsWith("fd") || s.startsWith("fe80:")) return true;
  return false;
}

function classifyNetworkInfo(raw) {
  const country = String(raw.country || "").trim();
  const countryCode = String(raw.countryCode || "").trim().toUpperCase();
  const region = String(raw.region || "").trim();
  const city = String(raw.city || "").trim();
  const isp = String(raw.isp || "").trim();
  const org = String(raw.org || "").trim();
  const provider = org && isp && org.toLowerCase() !== isp.toLowerCase()
    ? `${isp} (${org})`
    : isp || org || "미확인 사업자";
  const combinedOrg = `${isp} ${org}`;

  const isProxy = Boolean(raw.proxy) || VPN_ORG_RE.test(combinedOrg);
  const isCloud = Boolean(raw.hosting) || CLOUD_ORG_RE.test(combinedOrg);
  const isMobile = Boolean(raw.mobile) || (countryCode === "KR" && KR_MOBILE_RE.test(combinedOrg));

  let networkType = "unknown";
  let networkLabel = "미확인 네트워크";
  let networkSummary = "출처를 확인하지 못한 외부 IP";

  if (isProxy) {
    networkType = "vpn_proxy";
    networkLabel = "VPN · 프록시 우회 IP";
    networkSummary = `${country || "해외"} VPN·프록시 우회 서버 (${isp || org || "우회망"})`;
  } else if (isCloud) {
    networkType = "cloud_server";
    networkLabel = countryCode === "KR" ? "국내 클라우드·호스팅 서버 IP" : "해외 클라우드·데이터센터 서버 IP";
    networkSummary = `${country || "해외"} 클라우드·호스팅 서버 (${isp || org || "데이터센터"})`;
  } else if (countryCode === "KR") {
    if (isMobile) {
      networkType = "kr_mobile";
      networkLabel = "국내 이동통신사 (모바일 LTE/5G·핫스팟)";
      networkSummary = `국내 모바일 통신사 (${isp || org || "국내 통신사"})`;
    } else {
      networkType = "kr_isp";
      networkLabel = "국내 일반 인터넷 (가정·사무실 Wi-Fi)";
      networkSummary = `국내 일반 인터넷 망 (${isp || org || "국내 통신사"})`;
    }
  } else if (country) {
    networkType = "foreign_isp";
    networkLabel = `해외 일반 인터넷 (${country})`;
    networkSummary = `${country} 해외 인터넷 망 (${isp || org || "해외 통신사"})`;
  }

  const locParts = [country, city && city !== country ? city : region].filter(Boolean);
  const locationText = locParts.length > 0 ? locParts.join(" · ") : "위치 미확인";

  return {
    ip: raw.ip,
    resolved: true,
    country,
    countryCode,
    region,
    city,
    locationText,
    isp,
    org,
    provider,
    isProxy,
    isCloud,
    isMobile,
    networkType,
    networkLabel,
    networkSummary,
  };
}

function buildFallbackIpInfo(ip) {
  if (isPrivateOrLocalIp(ip)) {
    return {
      ip,
      resolved: true,
      country: "로컬",
      countryCode: "LOCAL",
      region: "",
      city: "",
      locationText: "내부/로컬 네트워크",
      isp: "Localhost",
      org: "",
      provider: "내부/로컬 망",
      isProxy: false,
      isCloud: false,
      isMobile: false,
      networkType: "private",
      networkLabel: "내부 · 로컬 테스트 IP",
      networkSummary: "서버 내부 또는 로컬 개발 환경 IP",
    };
  }

  const s = String(ip || "");
  if (s.startsWith("13.57.") || s.startsWith("54.183.")) {
    return classifyNetworkInfo({
      ip,
      country: "미국",
      countryCode: "US",
      region: "캘리포니아",
      city: "San Jose",
      isp: "Amazon.com, Inc.",
      org: "AWS us-west-1 (Vercel 점검 대역)",
      hosting: true,
    });
  }

  return {
    ip,
    resolved: false,
    country: "",
    countryCode: "",
    region: "",
    city: "",
    locationText: "조회 지연",
    isp: "",
    org: "",
    provider: "외부 IP (통신사 정보 미조회)",
    isProxy: false,
    isCloud: false,
    isMobile: false,
    networkType: "unknown",
    networkLabel: "외부 IP",
    networkSummary: "외부 네트워크 IP",
  };
}

async function fetchWithTimeout(url, timeoutMs = 2400) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupIpInfo(rawIp) {
  const ip = String(rawIp || "").trim();
  if (!ip || isPrivateOrLocalIp(ip)) {
    return buildFallbackIpInfo(ip);
  }

  const now = Date.now();
  const cached = IP_CACHE.get(ip);
  if (cached && cached.expiresAt > now) {
    return cached.info;
  }

  let result = null;

  // 1순위: ip-api.com (한국어 지역명 + mobile/proxy/hosting 플래그 제공)
  const ipApi = await fetchWithTimeout(
    `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,country,countryCode,regionName,city,isp,org,mobile,proxy,hosting&lang=ko`,
    2200,
  );
  if (ipApi && ipApi.status === "success") {
    result = classifyNetworkInfo({
      ip,
      country: ipApi.country,
      countryCode: ipApi.countryCode,
      region: ipApi.regionName,
      city: ipApi.city,
      isp: ipApi.isp,
      org: ipApi.org,
      mobile: ipApi.mobile,
      proxy: ipApi.proxy,
      hosting: ipApi.hosting,
    });
  }

  // 2순위 백업: ipwho.is (HTTPS)
  if (!result) {
    const who = await fetchWithTimeout(
      `https://ipwho.is/${encodeURIComponent(ip)}`,
      2200,
    );
    if (who && who.success === true) {
      result = classifyNetworkInfo({
        ip,
        country: who.country,
        countryCode: who.country_code,
        region: who.region,
        city: who.city,
        isp: who.connection?.isp,
        org: who.connection?.org,
        mobile: false,
        proxy: false,
        hosting: false,
      });
    }
  }

  const finalInfo = result || buildFallbackIpInfo(ip);

  if (IP_CACHE.size >= MAX_CACHE_SIZE) {
    const oldestKey = IP_CACHE.keys().next().value;
    if (oldestKey) IP_CACHE.delete(oldestKey);
  }
  IP_CACHE.set(ip, {
    expiresAt: now + (result ? CACHE_TTL_MS : 10 * 60 * 1000),
    info: finalInfo,
  });

  return finalInfo;
}

export async function lookupIpInfoBatch(ips, limit = 15) {
  const unique = Array.from(
    new Set(
      (Array.isArray(ips) ? ips : [])
        .map((ip) => String(ip || "").trim())
        .filter((ip) => ip && ip !== "unknown"),
    ),
  ).slice(0, limit);

  const map = new Map();
  if (unique.length === 0) return map;

  const results = await Promise.all(unique.map((ip) => lookupIpInfo(ip)));
  for (let i = 0; i < unique.length; i += 1) {
    map.set(unique[i], results[i]);
  }
  return map;
}

/**
 * IP 출처 정보(ipInfo) + 감지된 행동 규칙(risk)을 합쳐
 * 관리자가 3초 만에 "어떤 IP로 보이는지 / 왜 이상한지 / 차단할지" 판단할 수 있는 한국어 진단을 생성합니다.
 */
export function buildAnomalyDiagnosis({ item, ipInfo }) {
  const tags = Array.isArray(item?.risk?.tags) ? item.risk.tags : [];
  const reasons = Array.isArray(item?.risk?.reasons) ? item.risk.reasons : [];
  const isDanger = item?.risk?.level === "danger";
  const hasTag = (t) => tags.includes(t);

  const originText = ipInfo?.resolved
    ? `${ipInfo.locationText} · ${ipInfo.isp || ipInfo.org || ipInfo.networkLabel}`
    : item?.identity?.label || "외부 IP";

  let looksLike = "이상 패턴이 감지된 외부 IP로 보입니다";
  let action = isDanger ? "즉시 차단 권장" : "상세 기록 확인 후 차단 검토";
  let actionTone = isDanger ? "danger" : "warn";

  if (hasTag("공격 툴") || hasTag("해킹 스캔") || hasTag("인젝션 공격") || hasTag("취약점 스캔")) {
    if (ipInfo?.isCloud) {
      looksLike = `해외/클라우드 서버(${ipInfo.country || "서버"})에서 돌리는 자동 해킹 스캐너로 보입니다`;
    } else if (ipInfo?.isProxy) {
      looksLike = "VPN·프록시로 신원을 숨긴 해킹 시도 IP로 보입니다";
    } else {
      looksLike = "사이트 취약점·시스템 파일을 노리는 해킹 시도 IP로 보입니다";
    }
    action = "정상 이용자가 아니므로 즉시 차단 권장";
    actionTone = "danger";
  } else if (hasTag("비밀번호 대입") || hasTag("로그인 실패")) {
    looksLike = ipInfo?.isProxy || ipInfo?.isCloud
      ? "자동화 서버·VPN을 이용한 계정 탈취(비밀번호 무차별 대입) 시도로 보입니다"
      : "특정 계정 비밀번호를 반복 입력하는 무차별 로그인 시도로 보입니다";
    action = isDanger ? "즉시 차단 권장" : "로그인 실패 대상 확인 후 차단 검토";
    actionTone = isDanger ? "danger" : "warn";
  } else if (hasTag("관리자 침입") || hasTag("관리자 탐색") || hasTag("권한 침입")) {
    if (ipInfo?.countryCode === "KR" && !ipInfo?.isCloud && !ipInfo?.isProxy) {
      looksLike = "국내 통신사 망에서 비로그인 상태로 관리자(/admin) 메뉴를 반복 탐색하는 접속으로 보입니다";
      action = "본인·관계자 기기가 아니라면 즉시 차단 권장";
      actionTone = isDanger ? "danger" : "warn";
    } else {
      looksLike = "외부·서버 망에서 관리자 페이지 침입을 시도하는 의심 IP로 보입니다";
      action = "즉시 차단 권장";
      actionTone = "danger";
    }
  } else if (hasTag("초고속 폭주") || hasTag("반복 폭주") || hasTag("초단기 반복") || hasTag("보안 차단")) {
    if (ipInfo?.isCloud || ipInfo?.isProxy) {
      looksLike = "클라우드·우회 서버를 이용한 과다 트래픽(DoS/공격) 봇으로 보입니다";
      action = "즉시 차단 권장";
      actionTone = "danger";
    } else if (ipInfo?.countryCode === "KR") {
      looksLike = "국내 일반·모바일 망에서 새로고침·광클을 반복하는 장난 또는 오류 접속으로 보입니다";
      action = isDanger ? "반복 폭주 지속 시 즉시 차단 권장" : "3번 실시간 로그 확인 후 차단 결정";
      actionTone = isDanger ? "danger" : "warn";
    } else {
      looksLike = "단시간에 요청을 쏟아붓는 공격·장난성 반복 접속 IP로 보입니다";
      action = "즉시 차단 권장";
      actionTone = "danger";
    }
  } else if (hasTag("스크래핑") || hasTag("고속 탐색") || hasTag("미확인 봇") || hasTag("UA 위장") || hasTag("비정상 요청")) {
    looksLike = ipInfo?.isCloud
      ? `클라우드 서버(${ipInfo.isp || ipInfo.org || "서버"})에서 운세 콘텐츠를 자동 수집하는 스크래핑 봇으로 보입니다`
      : "체류 없이 여러 페이지를 빠르게 긁어가는 자동화 크롤러로 보입니다";
    action = "허가된 검색봇이 아니므로 차단 권장";
    actionTone = isDanger ? "danger" : "warn";
  } else if (hasTag("다중 계정")) {
    looksLike = ipInfo?.countryCode === "KR"
      ? "국내 공용 Wi-Fi(카페·회사·가족) 또는 무료 혜택 노린 다중 계정 어뷰징 IP로 보입니다"
      : "동일 IP로 여러 계정을 돌리는 어뷰징 의심 IP로 보입니다";
    action = "공용 Wi-Fi 여부 확인 후 어뷰징이면 차단";
    actionTone = "warn";
  } else if (hasTag("API 과다")) {
    looksLike = "짧은 시간에 AI 풀이를 과도하게 생성해 API 비용을 급증시키는 계정·IP로 보입니다";
    action = "회원 이용 내역 확인 후 제한·차단 검토";
    actionTone = "warn";
  }

  const mainReason = reasons.length > 0 ? reasons.join(", ") : "비정상 접속 패턴 감지";
  const explanation = `${originText}(${ipInfo?.networkLabel || "외부망"})에서 접속했으며, ${mainReason} 때문에 이상 IP로 분류되었습니다.`;

  return {
    looksLike,
    explanation,
    action,
    actionTone,
    originText,
  };
}
