import { Lunar } from 'lunar-typescript';

const cheongan = ['갑', '을', '병', '정', '무', '기', '경', '신', '임', '계'];
const jiji = ['자', '축', '인', '묘', '진', '사', '오', '미', '신', '유', '술', '해'];

const ganMap = {'甲':'갑','乙':'을','丙':'병','丁':'정','戊':'무','己':'기','庚':'경','辛':'신','壬':'임','癸':'계'};

// 12절기 (한국어 + 중국어 간체/번체 모두 포함)
const MAJOR_JIEQI = [
  '입춘', '경칩', '청명', '입하', '망종', '소서', '입추', '백로', '한로', '입동', '대설', '소한',
  '立春', '惊蛰', '驚蟄', '清明', '立夏', '芒种', '芒種', '小暑', '立秋', '白露', '寒露', '立冬', '大雪', '小寒'
];

function isFemaleGender(gender) {
  const value = String(gender || '').trim().toLowerCase();
  return ['여', '여자', '여성', 'female', 'f'].includes(value);
}

export function getDaeun(lunar, solar, gender, monthGan, monthJi) {
  try {
    const yearGanIdx = cheongan.indexOf(
      ganMap[lunar.getEightChar().getYearGan()] || lunar.getEightChar().getYearGan()
    );
    const isYangYear = yearGanIdx % 2 === 0;
    const isFemale = isFemaleGender(gender);
    // 양남음녀 순행, 음남양녀 역행
    const isForward = (!isFemale && isYangYear) || (isFemale && !isYangYear);

    let jieqiDays = 0;

    // 시·분까지 반영한 정밀 절기 거리 계산 (UTC 기준으로 타임존 오차 방지)
    const targetJie = isForward ? lunar.getNextJie() : lunar.getPrevJie();
    if (targetJie) {
      const jieSolar = targetJie.getSolar();
      const birthTime = Date.UTC(
        solar.getYear(),
        solar.getMonth() - 1,
        solar.getDay(),
        solar.getHour(),
        solar.getMinute()
      );
      const jieTime = Date.UTC(
        jieSolar.getYear(),
        jieSolar.getMonth() - 1,
        jieSolar.getDay(),
        jieSolar.getHour(),
        jieSolar.getMinute()
      );
      jieqiDays = Math.abs(jieTime - birthTime) / (1000 * 60 * 60 * 24);
    } else if (isForward) {
      let nextSolar = solar;
      for (let i = 1; i <= 60; i++) {
        nextSolar = nextSolar.next(1);
        const nextLunar = Lunar.fromSolar(nextSolar);
        const jieqi = nextLunar.getJieQi();
        if (jieqi && MAJOR_JIEQI.includes(jieqi)) {
          jieqiDays = i;
          break;
        }
      }
    } else {
      let prevSolar = solar;
      for (let i = 1; i <= 60; i++) {
        prevSolar = prevSolar.next(-1);
        const prevLunar = Lunar.fromSolar(prevSolar);
        const jieqi = prevLunar.getJieQi();
        if (jieqi && MAJOR_JIEQI.includes(jieqi)) {
          jieqiDays = i;
          break;
        }
      }
    }

    // 3으로 나누고 반올림 (계산값이 0이면 1세로 보정)
    let daeunSu = Math.round(jieqiDays / 3);
    if (daeunSu === 0) daeunSu = 1;

    const monthGanIdx = cheongan.indexOf(monthGan);
    const monthJiIdx = jiji.indexOf(monthJi);

    const daeuns = [];
    for (let i = 1; i <= 11; i++) {
      let ganIdx, jiIdx;
      if (isForward) {
        ganIdx = (monthGanIdx + i) % 10;
        jiIdx = (monthJiIdx + i) % 12;
      } else {
        ganIdx = (monthGanIdx - i + 100) % 10;
        jiIdx = (monthJiIdx - i + 120) % 12;
      }
      daeuns.push({
        startAge: daeunSu + (i - 1) * 10,
        gan: cheongan[ganIdx],
        ji: jiji[jiIdx],
      });
    }

    return { daeunSu, isForward, daeuns };
  } catch (e) {
    console.log('getDaeun 오류:', e.message);
    return { daeunSu: 1, isForward: true, daeuns: [] };
  }
}