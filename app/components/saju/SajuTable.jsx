import PillarCell, { GILSIN, HYUNGSIN } from './PillarCard.jsx';
import { JI_HAN } from './Tiles.jsx';
import OhaengInfo from './OhaengInfo.jsx';
import React, { useState } from 'react'; // 💡 useState가 꼭 있어야 버튼이 작동합니다!


const ROW_BORDER = { borderTop: '1px solid #e5ebf4' };
const GRID = { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)' };

function Row({ children, style }) {
  return <div style={{ ...GRID, ...ROW_BORDER, ...style }}>{children}</div>;
}

const ROW_TARGET = ['day', 'month', 'hour', 'year'];

// 서머타임(일광절약시간제) 적용 기간 (상단 시간 보정 표기용)
const DST_PERIODS = [
  { start: new Date(1948, 5, 1, 0, 0).getTime(),  end: new Date(1948, 8, 13, 0, 0).getTime() },
  { start: new Date(1949, 3, 3, 0, 0).getTime(),  end: new Date(1949, 8, 11, 0, 0).getTime() },
  { start: new Date(1950, 3, 1, 0, 0).getTime(),  end: new Date(1950, 8, 10, 0, 0).getTime() },
  { start: new Date(1951, 4, 6, 0, 0).getTime(),  end: new Date(1951, 8, 9, 0, 0).getTime() },
  { start: new Date(1955, 4, 5, 0, 0).getTime(),  end: new Date(1955, 8, 9, 0, 0).getTime() },
  { start: new Date(1956, 4, 20, 0, 0).getTime(), end: new Date(1956, 8, 30, 0, 0).getTime() },
  { start: new Date(1957, 4, 5, 0, 0).getTime(),  end: new Date(1957, 8, 22, 0, 0).getTime() },
  { start: new Date(1958, 4, 4, 0, 0).getTime(),  end: new Date(1958, 8, 21, 0, 0).getTime() },
  { start: new Date(1959, 4, 3, 0, 0).getTime(),  end: new Date(1959, 8, 20, 0, 0).getTime() },
  { start: new Date(1960, 4, 1, 0, 0).getTime(),  end: new Date(1960, 8, 18, 0, 0).getTime() },
  { start: new Date(1987, 4, 10, 2, 0).getTime(), end: new Date(1987, 9, 11, 3, 0).getTime() },
  { start: new Date(1988, 4, 8, 2, 0).getTime(),  end: new Date(1988, 9, 9, 3, 0).getTime() },
];

function isDSTPeriod(year, month, day, hour, minute) {
  const t = new Date(year, month - 1, day, hour, minute).getTime();
  return DST_PERIODS.some(p => t >= p.start && t < p.end);
}

function parseDateParts(value) {
  if (!value) return null;
  const parts = String(value).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;
  return { year: parts[0], month: parts[1], day: parts[2] };
}

function addDays(parts, delta) {
  if (!parts) return null;
  const d = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + delta));
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
  };
}

function formatKoreanDate(parts) {
  if (!parts) return '';
  return `${parts.year}년 ${String(parts.month).padStart(2, '0')}월 ${String(parts.day).padStart(2, '0')}일`;
}

function buildProfileHeaderInfo(saju, form) {
  const safeForm = form || {};
  const name = safeForm.profileName || saju?.profileName || '사주 정보';

  const rawGender = String(safeForm.gender || saju?.gender || '').trim().toLowerCase();
  const isFemale = ['여', '여자', '여성', 'female', 'f'].includes(rawGender);
  const isMale = ['남', '남자', '남성', 'male', 'm'].includes(rawGender);
  const genderLabel = isFemale ? '여' : isMale ? '남' : '';

  const rawCal = String(safeForm.calType || safeForm.calendarType || '').trim().toLowerCase();
  const isLunarInput = ['음력', 'lunar', 'l'].includes(rawCal);
  const isSolarInput = ['양력', 'solar', 's'].includes(rawCal);

  const formDate = (safeForm.year && safeForm.month && safeForm.day)
    ? { year: Number(safeForm.year), month: Number(safeForm.month), day: Number(safeForm.day) }
    : parseDateParts(safeForm.birthDate);

  const rawTimeDigits = String(safeForm.hourInput || safeForm.birthTime || saju?.birthTime || '').replace(/\D/g, '');
  const isHourUnknown = Number(safeForm.hour) === -1 || (!rawTimeDigits && (safeForm.hour === undefined || safeForm.hour === ''));

  let birthHour = null;
  let birthMinute = null;
  if (!isHourUnknown) {
    if (rawTimeDigits.length >= 3) {
      birthHour = parseInt(rawTimeDigits.slice(0, rawTimeDigits.length - 2), 10);
      birthMinute = parseInt(rawTimeDigits.slice(-2), 10);
    } else if (safeForm.hour !== undefined && safeForm.hour !== '' && Number(safeForm.hour) >= 0) {
      birthHour = Number(safeForm.hour);
      birthMinute = 0;
    }
  }

  const solarFromSaju = parseDateParts(saju?.solarDate);
  const refSolar = (isSolarInput && formDate) ? formDate : solarFromSaju;

  let correctionMin = 0;
  if (birthHour !== null && refSolar) {
    const { year: by, month: bm, day: bd } = refSolar;
    const noLongitudeCorrection =
      (by === 1954 && (bm > 3 || (bm === 3 && bd >= 21))) ||
      (by > 1954 && by < 1961) ||
      (by === 1961 && (bm < 8 || (bm === 8 && bd <= 9)));

    const longitudeMin = noLongitudeCorrection ? 0 : 30;
    const dstMin = isDSTPeriod(by, bm, bd, birthHour, birthMinute) ? 60 : 0;
    correctionMin = longitudeMin + dstMin;
  }

  // 자정 직후 보정(-30/-60/-90)으로 saju.solarDate가 하루 앞당겨진 경우 원래 양력 날짜 복원
  const wasShiftedPrevDay = birthHour !== null && (birthHour * 60 + birthMinute - correctionMin) < 0;

  let displaySolar = solarFromSaju;
  if (isSolarInput && formDate) {
    displaySolar = formDate;
  } else if (wasShiftedPrevDay && solarFromSaju) {
    displaySolar = addDays(solarFromSaju, 1);
  }

  const displayLunar = (isLunarInput && formDate) ? formDate : parseDateParts(saju?.lunarDate);
  const isLeap = isLunarInput
    ? Boolean(safeForm.isLeap || safeForm.isLeapMonth)
    : Boolean(saju?.lunarIsLeap);
  const isYajasi = Boolean(safeForm.yajasi || safeForm.usesEarlyRatHour);

  const birthYearForAge = displaySolar?.year || formDate?.year || null;
  const age = birthYearForAge ? (new Date().getFullYear() - birthYearForAge + 1) : null;

  let timeText = '';
  if (birthHour !== null) {
    const corrLabel = correctionMin > 0 ? `(-${correctionMin})` : '';
    timeText = `${String(birthHour).padStart(2, '0')}시 ${String(birthMinute).padStart(2, '0')}분${corrLabel}`;
  } else if (isHourUnknown) {
    timeText = '시간 미상';
  }

  return {
    name,
    age,
    genderLabel,
    isFemale,
    solarText: formatKoreanDate(displaySolar),
    lunarText: formatKoreanDate(displayLunar),
    timeText,
    isLeap,
    isYajasi,
  };
}


function getRelBetween(myPillar, targetPillar, allPillars) {
  const myJi = myPillar.ji;
  const targetJi = targetPillar.ji;
  if (!myJi || !targetJi) return null;
  if (myPillar.label === targetPillar.label) return null;
  if (myJi === targetJi && !['진','오','유','해'].includes(myJi)) return null;

  const jaHyungList = ['진', '오', '유', '해'];
  if (myJi === targetJi && jaHyungList.includes(myJi)) return '형';

  const relationMap = myPillar.relationMap || {};
  const rels = [];

  Object.entries(relationMap).forEach(([rel, partners]) => {
    if (['충', '형', '파', '해', '육합', '삼합', '방합', '원진', '귀문', '천라', '지망'].includes(rel)) return;
    if (partners.includes(targetJi) && !rels.includes(rel)) rels.push(rel);
  });

  const hyungPairList = [['인','사'], ['사','신'], ['인','신'], ['축','술'], ['술','미'], ['축','미'], ['자','묘']];
  if (hyungPairList.some(([a, b]) => (myJi === a && targetJi === b) || (myJi === b && targetJi === a)) && !rels.includes('형')) rels.push('형');

  const chungPairList = [['자','오'], ['축','미'], ['인','신'], ['묘','유'], ['진','술'], ['사','해']];
  if (chungPairList.some(([a, b]) => (myJi === a && targetJi === b) || (myJi === b && targetJi === a)) && !rels.includes('충')) rels.push('충');

  const yukHapPairList = [['자','축'], ['인','해'], ['묘','술'], ['진','유'], ['사','신'], ['오','미']];
  if (yukHapPairList.some(([a, b]) => (myJi === a && targetJi === b) || (myJi === b && targetJi === a)) && !rels.includes('육합')) rels.push('육합');

  const samhapGroups = [['해','묘','미'], ['인','오','술'], ['사','유','축'], ['신','자','진']];
  if (samhapGroups.some(g => g.includes(myJi) && g.includes(targetJi)) && !rels.includes('삼합')) rels.push('삼합');

  const banghapGroups = [['해','자','축'], ['인','묘','진'], ['사','오','미'], ['신','유','술']];
  if (banghapGroups.some(g => g.includes(myJi) && g.includes(targetJi)) && !rels.includes('방합')) rels.push('방합');

  const paPairList = [['자','유'], ['축','진'], ['인','해'], ['묘','오'], ['사','신'], ['술','미']];
  if (paPairList.some(([a, b]) => (myJi === a && targetJi === b) || (myJi === b && targetJi === a)) && !rels.includes('파')) rels.push('파');

  const haePairList = [['자','미'], ['축','오'], ['인','사'], ['묘','진'], ['신','해'], ['유','술']];
  if (haePairList.some(([a, b]) => (myJi === a && targetJi === b) || (myJi === b && targetJi === a)) && !rels.includes('해')) rels.push('해');

  // 정통 5대 암합 로직
  const amhapPairList = [['자','술'], ['축','인'], ['인','미'], ['묘','신'], ['오','해']];
  if (amhapPairList.some(([a, b]) => (myJi === a && targetJi === b) || (myJi === b && targetJi === a)) && !rels.includes('암합')) {
    rels.push('암합');
  }

  const wonjinPairList = [['자','미'], ['축','오'], ['인','유'], ['묘','신'], ['진','해'], ['사','술']];
  if (wonjinPairList.some(([a, b]) => (myJi === a && targetJi === b) || (myJi === b && targetJi === a)) && !rels.includes('원진')) rels.push('원진');

  const gwimunPairList = [['자','유'], ['축','오'], ['인','미'], ['묘','신'], ['진','해'], ['사','술']];
  if (gwimunPairList.some(([a, b]) => (myJi === a && targetJi === b) || (myJi === b && targetJi === a)) && !rels.includes('귀문')) rels.push('귀문');

  // 💡 [핵심 추가] 천라지망 로직
  if (((myJi === '술' && targetJi === '해') || (myJi === '해' && targetJi === '술')) && !rels.includes('천라')) {
    rels.push('천라');
  }
  if (((myJi === '진' && targetJi === '사') || (myJi === '사' && targetJi === '진')) && !rels.includes('지망')) {
    rels.push('지망');
  }

  if (rels.length === 0) return null;

  const groupA = ['방합','삼합','육합','암합'];
  rels.sort((a, b) => (groupA.indexOf(a) > -1 ? -1 : 1) - (groupA.indexOf(b) > -1 ? -1 : 1));

  let result = [...rels];
  const newResult = [];

  if (result.includes('암합') && result.includes('원진') && result.includes('귀문')) {
    result = result.filter(r => r !== '암합' && r !== '원진' && r !== '귀문');
    newResult.push('암합,원진,귀문');
  } else if (result.includes('원진') && result.includes('귀문')) {
    result = result.filter(r => r !== '원진' && r !== '귀문');
    newResult.push('원진,귀문');
  }
  if (result.includes('충') && result.includes('형')) {
    result = result.filter(r => r !== '충' && r !== '형');
    newResult.push('충,형');
  }
  if (result.includes('파') && result.includes('귀문')) {
    result = result.filter(r => r !== '파' && r !== '귀문');
    newResult.push('파,귀문');
  }

  const filteredResult = [...newResult, ...result];

  // 💡 [여기 추가!] 천을귀인 앱과 동일한 출력 순서를 강제하는 정렬 로직
  const SORT_ORDER = ['삼합', '방합', '육합', '충', '원진', '귀문', '형', '파', '해', '암합'];
  filteredResult.sort((a, b) => {
    const indexA = SORT_ORDER.indexOf(a) !== -1 ? SORT_ORDER.indexOf(a) : 99;
    const indexB = SORT_ORDER.indexOf(b) !== -1 ? SORT_ORDER.indexOf(b) : 99;
    return indexA - indexB;
  });

  const grouped = [];
  let i = 0;
  while (i < filteredResult.length) {
    if ((filteredResult[i] === '형' || filteredResult[i] === '파') && 
        (filteredResult[i+1] === '형' || filteredResult[i+1] === '파')) {
      grouped.push('형,파'); i += 2;
    } else {
      grouped.push(filteredResult[i]); i++;
    }
  }

  return grouped.join(',') || null;
}


export default function SajuTable({ saju, form }) {

  const [showAllSinsal, setShowAllSinsal] = useState(false);
  const headerInfo = buildProfileHeaderInfo(saju, form);

  const pillars = {
    hour:  { label: '시주', ...saju.hour },
    day:   { label: '일주', ...saju.day },
    month: { label: '월주', ...saju.month },
    year:  { label: '연주', ...saju.year },

  };

  // 💡 지지(공망·천을귀인)와 천간(월령)의 '신(申/辛)' 충돌을 막기 위해 한자 변환 분리
  const toJiHanja = (data) => {
    if (!data) return '';
    const str = Array.isArray(data) ? data.join('') : String(data);
    const map = {
      '자':'子','축':'丑','인':'寅','묘':'卯','진':'辰','사':'巳','오':'午','미':'未','신':'申','유':'酉','술':'戌','해':'亥'
    };
    return str.split('').map(c => map[c] || c).join('');
  };

  const toGanHanja = (data) => {
    if (!data) return '';
    const str = Array.isArray(data) ? data.join('') : String(data);
    const map = {
      '갑':'甲','을':'乙','병':'丙','정':'丁','무':'戊','기':'己','경':'庚','신':'辛','임':'壬','계':'癸'
    };
    return str.split('').map(c => map[c] || c).join('');
  };


  const pillarOrder = ['hour', 'day', 'month', 'year'];
  const pillarList = pillarOrder.map(k => pillars[k]);
  const isHourUnknown = Number(form?.hour) === -1;
  const dayGan = saju.day.gan;

  const maxJJG = Math.max(...pillarList.map(p => (p.jijanggan || []).length));
  const maxSinsal = Math.max(...pillarList.map(p => (p.sinsal || []).filter(s => GILSIN.includes(s) || HYUNGSIN.includes(s)).length));

  // 👇 [이렇게 변경] 맨 끝에 allPillars={pillarList} 추가!
  const cell = (type, rowIndex = 0) => pillarList.map((p) => (
  <PillarCell key={p.label} type={type} pillar={p} dayGan={dayGan} isUnknown={isHourUnknown && p.label === '시주'} rowIndex={rowIndex} allPillars={pillarList} />
));

  const CHUNG_TYPES = ['충', '형', '파', '해', '원진', '귀문', '천라', '지망', '암합', '충,형', '형,파', '파,귀문', '해,원진', '해,원진,귀문', '원진,귀문', '육합,파', '암합,원진,귀문'];
  const arrowTypes = { hour: '→', day: '←→', month: '←→', year: '←' };

  const grid = {};
  pillarOrder.forEach(myKey => {
    grid[myKey] = ['', '', '', ''];
    ROW_TARGET.forEach((targetKey, rowIdx) => {
      if (myKey === targetKey) {
        const ji = pillars[myKey].ji;
        const jiHan = JI_HAN[ji] || ji; // 한자 표기 적용
        const arrow = arrowTypes[myKey];
        grid[myKey][rowIdx] = arrow === '→' ? `HAN:(${jiHan})→` : (arrow === '←' ? `HAN:←(${jiHan})` : `HAN:←(${jiHan})→`);
      } else {
        grid[myKey][rowIdx] = getRelBetween(pillars[targetKey], pillars[myKey], pillarList) || '-';
      }
    });
  });

  return (
    <div className="saju-original-table" style={{ 
      background: '#fff',
      borderRadius: 20, 
      padding: '0',
      marginBottom: 0, 
      border: '1px solid #dfe7f3',
      boxShadow: '0 12px 32px rgba(35, 61, 112, 0.06)', 
      width: '100%',      
      overflow: 'hidden'
      }}>
      {/* 상단 사주 기본 정보 배너 (이름·나이·성별·양력/음력·시간보정·윤달·야자시) */}
      <div
        className="saju-profile-header"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 18,
          padding: '22px 24px',
          background: 'linear-gradient(135deg, #1f3c88 0%, #2d55b8 100%)',
          color: '#ffffff',
        }}
      >
        <div
          className="saju-profile-header__avatar"
          aria-hidden="true"
          style={{
            width: 58,
            height: 58,
            borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.16)',
            border: '1.5px solid rgba(255, 255, 255, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 20c0-4 3.6-6 8-6s8 2 8 6" />
          </svg>
        </div>

        <div className="saju-profile-header__info" style={{ minWidth: 0, flex: 1 }}>
          <div
            className="saju-profile-header__name"
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 10,
              fontSize: 25,
              fontWeight: 800,
              lineHeight: 1.3,
              letterSpacing: '-0.01em',
            }}
          >
            <span>
              {headerInfo.name}
              {headerInfo.age !== null ? `(${headerInfo.age})` : ''}
            </span>
            {headerInfo.genderLabel && (
              <span
                className="saju-profile-header__badge"
                style={{
                  fontSize: 15,
                  fontWeight: 700,
                  padding: '3px 11px',
                  borderRadius: 999,
                  background: headerInfo.isFemale ? 'rgba(255, 196, 214, 0.25)' : 'rgba(255, 255, 255, 0.2)',
                  border: '1px solid rgba(255, 255, 255, 0.35)',
                  color: '#ffffff',
                }}
              >
                {headerInfo.genderLabel}
              </span>
            )}
          </div>

          {headerInfo.solarText && (
            <div
              className="saju-profile-header__line"
              style={{
                marginTop: 6,
                fontSize: 19,
                fontWeight: 600,
                color: '#ffffff',
                lineHeight: 1.45,
              }}
            >
              (양) {headerInfo.solarText}
              {headerInfo.timeText ? `, ${headerInfo.timeText}` : ''}
            </div>
          )}

          {headerInfo.lunarText && (
            <div
              className="saju-profile-header__line"
              style={{
                marginTop: 4,
                fontSize: 19,
                fontWeight: 600,
                color: 'rgba(255, 255, 255, 0.94)',
                lineHeight: 1.45,
              }}
            >
              (음) {headerInfo.lunarText}
              {headerInfo.isLeap ? ' 윤달' : ''}
              {headerInfo.isYajasi ? ' (야자시)' : ''}
            </div>
          )}
        </div>
      </div>

      <div style={{ width: '100%', overflowX: 'auto' }}>
      <div className="saju-original-table__pillars" style={{ 
        border: '0', 
        borderRadius: 0, 
        overflow: 'hidden', 
        width: '100%',
        minWidth: '720px'
        }}>




        <Row style={{ background: '#f4f7fc', borderTop: 'none' }}>{cell('label')}</Row>
        <Row>{cell('name')}</Row>
        <Row>{cell('chung')}</Row>
        <Row>{cell('sipseong')}</Row>
        <Row>{cell('ganTile')}</Row>
        <Row>{cell('jiTile')}</Row>
        <Row>{cell('jiSipseong')}</Row>
        {Array.from({ length: maxJJG }).map((_, i) => <Row key={'jjg'+i} style={{ background: '#fffaf0' }}>{cell('jijanggan', i)}</Row>)}
        <Row>{cell('un12')}</Row>
        <Row>{cell('naeum')}</Row>
        {Array.from({ length: 4 }).map((_, lineIdx) => (
          <div key={'rel'+lineIdx} style={{ ...GRID, ...ROW_BORDER, background: '#fffaf0' }}>
            {pillarOrder.map(pk => {
              const slot = grid[pk][lineIdx];
              // [수정 후: clamp 수치를 높이고, 일반 글씨도 14에서 16으로 키웠습니다]
                if (slot.startsWith('HAN:')) return <div key={pk} style={{ textAlign: 'center', padding: '9px 4px', fontSize: 18, color: '#1a56db', fontWeight: 700 }}>{slot.replace('HAN:', '')}</div>;
                return (
                  <div key={pk} style={{ textAlign: 'center', padding: '9px 4px', fontSize: 18, color: slot.split(',').some(r => CHUNG_TYPES.includes(r)) ? '#e74c3c' : '#2563eb', fontWeight: 600 }}>



                  {slot === '-' ? '-' : slot}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      </div>

{/* ======================================================= */}
      
      {/* 1. 오행 개수 출력 */}
      <div style={{ borderTop: '1px solid #e5ebf4', padding: '12px', textAlign: 'center', fontSize: 18, background: '#fff' }}>
        木 {saju?.ohaengCount?.['목'] || 0}, 火 {saju?.ohaengCount?.['화'] || 0}, 土 {saju?.ohaengCount?.['토'] || 0}, 金 {saju?.ohaengCount?.['금'] || 0}, 水 {saju?.ohaengCount?.['수'] || 0}
      </div>

      {/* 2. 공망 및 천을귀인/월령 출력 (안전한 한자 변환 필터 적용) */}
      <div style={{ borderTop: '1px solid #e5ebf4', padding: '12px', textAlign: 'center', fontSize: 18, background: '#fff', lineHeight: '1.8' }}>
        <div>
          空亡: [年]{toJiHanja(saju?.yearGongmang)} [日]{toJiHanja(saju?.dayGongmang)}
        </div>
        <div>
          天乙貴人: {toJiHanja(saju?.cheonEul)}, 月令: {toGanHanja(saju?.wolRyeong)}
        </div>
      </div>


      {/* 3. 신살 제목 및 [전체보기] 토글 버튼 UI (범례 추가) */}
      <div className="saju-original-table__sinsal-heading" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '15px 18px', background: '#f1f5fd', borderTop: '1px solid #dfe7f3' }}>
        <div>
          <span style={{ fontWeight: 800, color: '#243957', fontSize: 21 }}>신살(神殺)</span>
          <span style={{ fontSize: 15, color: '#7a879c', marginLeft: 10 }}>(파랑: 길신, 빨강: 흉살)</span>
        </div>
        <button 
          onClick={() => setShowAllSinsal(!showAllSinsal)}
          style={{ 
            padding: '7px 13px', fontSize: 16, borderRadius: 20, cursor: 'pointer', fontWeight: 'bold', transition: '0.2s',
            border: showAllSinsal ? '1px solid #3a5bbf' : '1px solid #aaa', 
            background: showAllSinsal ? '#3a5bbf' : '#fff', 
            color: showAllSinsal ? '#fff' : '#555' 
          }}
        >
          {showAllSinsal ? '핵심 신살' : '전체 신살 보기'}
        </button>
      </div>

      {/* 4. 신살 출력 영역 (기둥별 공망 표시 추가) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', background: '#fbfcfe', paddingBottom: 0 }}>

        {/* 💡 [새로 추가] 기둥별 공망 표시 (천을귀인 앱의 - - - [일]공망 역할) */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gridColumn: '1 / -1', borderBottom: '1px dashed #ccc', marginBottom: '4px' }}>
          {[pillars.hour, pillars.day, pillars.month, pillars.year].map((p, idx) => {
            let gmText = '-';
            if (p && p.ji) {
              const isYearGm = saju?.yearGongmang?.includes(p.ji);
              const isDayGm = saju?.dayGongmang?.includes(p.ji);
              if (isYearGm && isDayGm) gmText = '[年/日]공망';
              else if (isYearGm) gmText = '[年]공망';
              else if (isDayGm) gmText = '[日]공망';
            }
            return (
              <div key={idx} style={{ textAlign: 'center', padding: '10px 4px', fontSize: 16, color: gmText !== '-' ? '#33445f' : '#a3adbd', fontWeight: gmText !== '-' ? 'bold' : 'normal' }}>
                {gmText}
              </div>
            );
          })}
        </div>

        {/* 신살 데이터 출력 */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gridColumn: '1 / -1' }}>{cell('sinsal', 0)}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gridColumn: '1 / -1' }}>{cell('sinsal', 1)}</div>
        
        {/* 버튼을 눌렀을 때만 아래 줄들이 펼쳐집니다 */}
        {showAllSinsal && (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gridColumn: '1 / -1' }}>{cell('sinsal', 2)}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gridColumn: '1 / -1' }}>{cell('sinsal', 3)}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gridColumn: '1 / -1' }}>{cell('sinsal', 4)}</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gridColumn: '1 / -1' }}>{cell('sinsal', 5)}</div>
          </>
        )}
      </div>
      {/* ======================================================= */}


      <style>{`
        @media (max-width: 639px) {
          .saju-original-table {
            min-width: 0;
            max-width: 100%;
            border-radius: 14px !important;
          }
          .saju-profile-header {
            padding: 16px 14px !important;
            gap: 12px !important;
          }
          .saju-profile-header__avatar {
            width: 46px !important;
            height: 46px !important;
          }
          .saju-profile-header__name {
            font-size: 20px !important;
          }
          .saju-profile-header__badge {
            font-size: 13px !important;
          }
          .saju-profile-header__line {
            font-size: 16px !important;
          }
          .saju-original-table .saju-original-table__pillars {
            min-width: 0 !important;
            width: 100% !important;
            border-radius: 0 !important;
          }
          .saju-original-table [style*="grid-template-columns"] {
            grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
          }
          .saju-original-table [style*="grid-template-columns"] > div {
            min-width: 0;
            overflow-wrap: anywhere;
          }
          .saju-original-table__pillars [style*="font-size"],
          .saju-original-table > div:not(.saju-profile-header) [style*="font-size"] {
            font-size: 13px !important;
            line-height: 1.5 !important;
          }
          .saju-original-table__pillars > div > div {
            padding: 7px 2px !important;
          }
          .saju-original-table [style*="width: 84"],
          .saju-original-table [style*="width:84"] {
            box-sizing: border-box;
            width: 46px !important;
            max-width: 100% !important;
            height: 46px !important;
            font-size: 28px !important;
            border-radius: 8px !important;
          }
          .saju-original-table [style*="dashed"][style*="height"] {
            font-size: 12px !important;
          }
          .saju-original-table .saju-original-table__sinsal-heading {
            flex-wrap: wrap;
            gap: 8px !important;
            padding: 12px !important;
          }
          .saju-original-table__sinsal-heading > div {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 4px 8px;
          }
          .saju-original-table__sinsal-heading span {
            margin-left: 0 !important;
          }
          .saju-original-table button {
            min-height: 44px;
            flex-shrink: 0;
            font-size: 12px !important;
          }
        }
      `}</style>
    </div>
  );
}