/**
 * 앞 단어의 마지막 한글 음절 받침에 맞춰 조사를 붙인다.
 * 한자 뒤 괄호 표기는 괄호 안 마지막 한글을 기준으로 판단한다.
 *   withParticle("목(木)", "은/는")       → "목(木)은"
 *   withParticle("화(火)", "은/는")       → "화(火)는"
 *   withParticle("榮(영화 영)", "을/를")  → "榮(영화 영)을"
 *   withParticle("물", "으로/로")         → "물로" (ㄹ 받침은 "로")
 */

const HANGUL_FIRST = 0xac00;
const HANGUL_LAST = 0xd7a3;
const RIEUL_INDEX = 8;

const PAIRS = {
  "은/는": ["은", "는"],
  "이/가": ["이", "가"],
  "을/를": ["을", "를"],
  "과/와": ["과", "와"],
  "으로/로": ["으로", "로"],
};

function finalConsonantIndex(word) {
  for (let index = word.length - 1; index >= 0; index--) {
    const code = word.charCodeAt(index);
    if (code >= HANGUL_FIRST && code <= HANGUL_LAST) return (code - HANGUL_FIRST) % 28;
  }
  return null;
}

/**
 * @param {string} word 조사를 붙일 단어.
 * @param {keyof typeof PAIRS} pair 받침이 있을 때/없을 때 조사 쌍.
 * @returns {string} 조사가 붙은 단어. 한글이 없으면 "을(를)"처럼 병기한다.
 */
export function withParticle(word, pair) {
  const forms = PAIRS[pair];
  if (!forms) throw new TypeError(`지원하지 않는 조사입니다: ${pair}`);
  const [withFinal, withoutFinal] = forms;
  const final = finalConsonantIndex(String(word));
  if (final === null) return `${word}${withFinal}(${withoutFinal})`;
  const hasFinal = final !== 0 && !(pair === "으로/로" && final === RIEUL_INDEX);
  return `${word}${hasFinal ? withFinal : withoutFinal}`;
}
