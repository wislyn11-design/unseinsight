const hanja: Record<string, string> = {
  일간: "日干",
  갑목: "甲木",
  을목: "乙木",
  병화: "丙火",
  정화: "丁火",
  무토: "戊土",
  기토: "己土",
  경금: "庚金",
  신금: "辛金",
  임수: "壬水",
  계수: "癸水",
  비견: "比肩",
  겁재: "劫財",
  식신: "食神",
  상관: "傷官",
  편재: "偏財",
  정재: "正財",
  편관: "偏官",
  정관: "正官",
  편인: "偏印",
  정인: "正印",
  대운: "大運",
  세운: "歲運",
  월운: "月運",
};

const terms = Object.keys(hanja).join("|");
const termPattern = new RegExp(
  `['‘"“](${terms})['’"”]|(?<![\\p{L}\\p{N}])(${terms})(?![ \t]*[（(]\\p{Script=Han})(?=(?:에게서|으로는|으로|에게|에서|부터|에는|처럼|은|는|이|가|을|를|과|와|의|도|에|만|로)?(?![\\p{L}\\p{N}]))`,
  "gu",
);

export function annotateTojeongTerms(text: string) {
  const seen = new Set<string>(Object.keys(hanja).filter(term => text.includes(`${term}(${hanja[term]})`)));
  return text.replace(termPattern, (_match, quoted: string | undefined, bare: string | undefined) => {
    const term = quoted ?? bare ?? "";
    if (seen.has(term)) return term;
    seen.add(term);
    return `${term}(${hanja[term]})`;
  });
}
