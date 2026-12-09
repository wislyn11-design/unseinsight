import * as koreanParticles from "./korean-particle.js";

const pairs = {
  "와/과": ["와", "과"],
  "은/는": ["는", "은"],
  "이/가": ["가", "이"],
};

/** 기존 조사 유틸의 결과를 우선 쓰고, 지원하지 않는 입력은 한글 받침으로 처리한다. */
export function withCompatibilityParticle(value, pair) {
  const written = String(value);
  const spoken = written.replace(/\s*\([一-龯]+\)$/, "").trimEnd();
  const [withoutFinal, withFinal] = pairs[pair];
  for (const key of ["attachParticle", "withParticle", "getParticle", "selectParticle", "withJosa", "getJosa", "josa"]) {
    const format = koreanParticles[key];
    if (typeof format !== "function") continue;
    for (const pattern of [pair, `${withFinal}/${withoutFinal}`]) {
      let result;
      try {
        result = format(spoken, pattern);
      } catch {
        continue;
      }
      const suffix = typeof result === "string" && result.startsWith(spoken)
        ? result.slice(spoken.length) : result;
      if (suffix === withoutFinal || suffix === withFinal) {
        const code = spoken.charCodeAt(spoken.length - 1) - 0xac00;
        // 한글 이름은 받침에 맞는 결과만 사용한다. 유틸마다 조사 쌍의 순서가 다를 수 있다.
        if (code >= 0 && code <= 11171 && suffix !== (code % 28 ? withFinal : withoutFinal)) continue;
        return written + suffix;
      }
    }
  }
  const code = spoken.charCodeAt(spoken.length - 1) - 0xac00;
  return written + (code >= 0 && code <= 11171 && code % 28 ? withFinal : withoutFinal);
}
