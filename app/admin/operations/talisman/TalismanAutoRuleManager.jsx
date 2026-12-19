"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "../Operations.module.css";

const SERVICES = [
  { key: "tojeong", label: "토정비결" },
  { key: "wealth", label: "재물운" },
  { key: "children", label: "자녀운" },
  { key: "saju", label: "사주총평" },
  { key: "compatibility", label: "궁합" },
  { key: "today", label: "오늘의 나침반" },
  { key: "face", label: "관상" },
];

const SEAL_POS_PRESETS = [
  { label: "하단 중앙", x: 50, y: 84 },
  { label: "우측 하단", x: 76, y: 84 },
  { label: "좌측 하단", x: 24, y: 84 },
  { label: "한자 우하단", x: 73, y: 63 },
];

const SERVICE_DEFAULTS = {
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
};

function buildDefaultRule(serviceKey) {
  const copy = SERVICE_DEFAULTS[serviceKey] || SERVICE_DEFAULTS.tojeong;
  return {
    service_key: serviceKey,
    bg_mode: "random",
    bg_asset_ids: [],
    use_builtin_bg: true,
    hanja_mode: "saju_auto",
    fixed_hanja_asset_id: "",
    seal_enabled: false,
    seal_asset_id: "",
    seal_x: 50,
    seal_y: 84,
    seal_size: 110,
    regular_price: 5000,
    sale_price: 2900,
    duration_days: 30,
    modal_headline: copy.headline,
    subtitle: copy.subtitle,
    description: copy.description,
    ai_theme_prompt: copy.aiPrompt,
    is_active: true,
  };
}

export default function TalismanAutoRuleManager() {
  const canvasRef = useRef(null);

  const [selectedService, setSelectedService] = useState("tojeong");
  const [savedRulesMap, setSavedRulesMap] = useState({});
  const [assets, setAssets] = useState([]);
  const [form, setForm] = useState(() => buildDefaultRule("tojeong"));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const [previewImg, setPreviewImg] = useState("");
  const [previewLoading, setPreviewLoading] = useState(false);
  const [draggingSeal, setDraggingSeal] = useState(false);

  const bgAssets = useMemo(() => assets.filter((a) => a.asset_type === "background"), [assets]);
  const hanjaAssets = useMemo(() => assets.filter((a) => a.asset_type === "hanja"), [assets]);
  const sealAssets = useMemo(() => assets.filter((a) => a.asset_type === "seal"), [assets]);

  const assetById = useMemo(
    () => Object.fromEntries(assets.map((a) => [a.id, a])),
    [assets],
  );

  // 오행별 보관함 한자 개수 요약 (사주 자동 배정 시 연결 상태 표시)
  const elementSummary = useMemo(() => {
    const counts = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 };
    for (const h of hanjaAssets) {
      if (h.element in counts) counts[h.element] += 1;
    }
    return counts;
  }, [hanjaAssets]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [rulesRes, assetsRes] = await Promise.all([
        fetch("/api/admin/talisman/auto-rules", { cache: "no-store" }),
        fetch("/api/admin/talisman/assets", { cache: "no-store" }),
      ]);
      const rulesJson = await rulesRes.json().catch(() => null);
      const assetsJson = await assetsRes.json().catch(() => null);

      if (!rulesRes.ok || rulesJson?.success !== true) {
        throw new Error(rulesJson?.error || "자동 부적 규칙을 불러오지 못했습니다.");
      }

      const map = {};
      for (const r of rulesJson.rules || []) {
        map[r.service_key] = r;
      }
      setSavedRulesMap(map);
      if (assetsRes.ok && assetsJson?.success === true) {
        setAssets(assetsJson.assets || []);
      }

      const currentRule = map[selectedService];
      setForm(currentRule ? { ...buildDefaultRule(selectedService), ...currentRule } : buildDefaultRule(selectedService));
    } catch (err) {
      setError(err instanceof Error ? err.message : "데이터 조회 중 오류 발생");
    } finally {
      setLoading(false);
    }
  }, [selectedService]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectService = (key) => {
    setSelectedService(key);
    setNotice("");
    setError("");
    const existing = savedRulesMap[key];
    setForm(existing ? { ...buildDefaultRule(key), ...existing } : buildDefaultRule(key));
  };

  // 왼쪽 미리보기용 배경/한자/인장 계산
  const firstSelectedBgUrl = useMemo(() => {
    for (const id of form.bg_asset_ids || []) {
      if (assetById[id]?.image_url) return assetById[id].image_url;
    }
    return "";
  }, [form.bg_asset_ids, assetById]);

  const fixedHanjaAsset = form.fixed_hanja_asset_id ? assetById[form.fixed_hanja_asset_id] : null;
  const selectedSealAsset = form.seal_asset_id ? assetById[form.seal_asset_id] : null;

  useEffect(() => {
    let cancelled = false;
    let objectUrl = "";

    const renderPreview = async () => {
      setPreviewLoading(true);
      try {
        const res = await fetch("/api/fortune/talisman", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            monthId: "2027-01",
            hanja: fixedHanjaAsset?.hanja_char || "榮",
            allowTextGlyph: true,
            variant: "download",
            ...(firstSelectedBgUrl
              ? { backgroundUrl: firstSelectedBgUrl, theme: "custom" }
              : { theme: "bg-talisman1" }),
            ...(form.hanja_mode === "fixed" && fixedHanjaAsset?.image_url
              ? { hanjaImageUrl: fixedHanjaAsset.image_url }
              : {}),
          }),
        });
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setPreviewImg(objectUrl);
      } catch {
        if (!cancelled) setPreviewImg(firstSelectedBgUrl || "");
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    };

    void renderPreview();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [firstSelectedBgUrl, form.hanja_mode, fixedHanjaAsset]);

  const updateSealPointer = (clientX, clientY) => {
    if (!canvasRef.current || !form.seal_enabled || !selectedSealAsset) return;
    const rect = canvasRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    setForm((p) => ({
      ...p,
      seal_x: Math.max(8, Math.min(92, Math.round(((clientX - rect.left) / rect.width) * 100))),
      seal_y: Math.max(8, Math.min(92, Math.round(((clientY - rect.top) / rect.height) * 100))),
    }));
  };

  const toggleBgAsset = (assetId) => {
    setForm((prev) => {
      if (prev.bg_mode === "fixed") {
        return { ...prev, bg_asset_ids: [assetId] };
      }
      const list = prev.bg_asset_ids || [];
      const exists = list.includes(assetId);
      return {
        ...prev,
        bg_asset_ids: exists ? list.filter((id) => id !== assetId) : [...list, assetId],
      };
    });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/admin/talisman/auto-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.success !== true) {
        throw new Error(data?.error || "자동 부적 규칙 저장에 실패했습니다.");
      }
      setSavedRulesMap((prev) => ({ ...prev, [selectedService]: data.rule }));
      const label = SERVICES.find((s) => s.key === selectedService)?.label || selectedService;
      setNotice(`‘${label}’ 자동 부적 설정이 저장되었습니다. 이제 해당 운세 페이지에 자동 반영됩니다.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장 중 오류가 발생했습니다.");
    } finally {
      setSaving(false);
    }
  };

  const currentServiceLabel = SERVICES.find((s) => s.key === selectedService)?.label || selectedService;

  return (
    <div style={{ display: "grid", gap: "1.2em" }}>
      {error && <p className={styles.alertErr}>{error}</p>}
      {notice && <p className={styles.alertOk}>{notice}</p>}

      {/* 상단: 운세 서비스 선택 탭 */}
      <section className={styles.panel}>
        <div className={styles.panelHeading}>
          <div>
            <h2>운세 서비스 선택</h2>
            <p className={styles.opsHelp}>
              각 운세 풀이 결과에서 고객 사주에 맞춰 자동으로 생성·노출될 부적 규칙을 서비스별로 따로 설정합니다.
            </p>
          </div>
        </div>

        <div className={styles.range}>
          {SERVICES.map((svc) => {
            const hasSaved = Boolean(savedRulesMap[svc.key]);
            return (
              <button
                key={svc.key}
                type="button"
                aria-pressed={selectedService === svc.key}
                onClick={() => selectService(svc.key)}
              >
                {svc.label} {hasSaved ? "✓" : ""}
              </button>
            );
          })}
        </div>
      </section>

      {/* 본문: 왼쪽 실시간 미리보기 + 오른쪽 자동 생성 규칙 설정 */}
      <section className={styles.panel}>
        <div className={styles.panelHeading}>
          <div>
            <h2>{currentServiceLabel} · 자동 부적 생성 규칙</h2>
            <p className={styles.opsHelp}>
              배경·한자·인장 소재는 왼쪽 메뉴 ‘부적 제작 · 발송’에서 추가하면 여기에 자동으로 나타납니다.
            </p>
          </div>
          <label className={`${styles.checkCard} ${form.is_active ? styles.checkCardActive : ""}`}>
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => setForm((p) => ({ ...p, is_active: e.target.checked }))}
            />
            이 운세에서 자동 부적 노출 사용
          </label>
        </div>

        {loading ? (
          <div className={styles.placeholder}>자동 부적 설정을 불러오는 중입니다.</div>
        ) : (
          <form onSubmit={handleSave}>
            <div className={styles.talismanEditorLayout}>
              {/* 왼쪽: 실시간 미리보기 박스 */}
              <div className={styles.talismanPreviewBox}>
                <p className={styles.opsLabel} style={{ margin: 0, width: "100%", textAlign: "center" }}>
                  {currentServiceLabel} 자동 부적 미리보기
                </p>

                <div
                  ref={canvasRef}
                  className={styles.talismanPreviewStage}
                  style={{
                    cursor: form.seal_enabled && selectedSealAsset ? "crosshair" : "default",
                    userSelect: "none",
                    touchAction: "none",
                  }}
                  onPointerDown={(e) => {
                    if (!form.seal_enabled || !selectedSealAsset) return;
                    setDraggingSeal(true);
                    updateSealPointer(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (draggingSeal) updateSealPointer(e.clientX, e.clientY);
                  }}
                  onPointerUp={() => setDraggingSeal(false)}
                  onPointerLeave={() => setDraggingSeal(false)}
                >
                  {previewLoading && !previewImg ? (
                    <div className={styles.placeholder} style={{ height: "100%" }}>불러오는 중…</div>
                  ) : previewImg ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={previewImg}
                      alt={`${currentServiceLabel} 부적 예시`}
                      draggable={false}
                      style={{ width: "100%", height: "100%", objectFit: "cover", pointerEvents: "none" }}
                    />
                  ) : null}

                  {form.seal_enabled && selectedSealAsset?.image_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={selectedSealAsset.image_url}
                      alt="인장"
                      draggable={false}
                      style={{
                        position: "absolute",
                        left: `${form.seal_x}%`,
                        top: `${form.seal_y}%`,
                        width: `${(form.seal_size / 1080) * 100}%`,
                        transform: "translate(-50%, -50%)",
                        pointerEvents: "none",
                      }}
                    />
                  )}
                </div>

                <p className={styles.opsHelp} style={{ margin: 0, textAlign: "center", width: "100%" }}>
                  {form.bg_mode === "random"
                    ? `랜덤 배경 (${(form.bg_asset_ids || []).length}개 선택${form.use_builtin_bg ? " + 기본 5종" : ""})`
                    : "선택한 배경 1종 고정"}
                </p>

                <button
                  type="submit"
                  disabled={saving}
                  className={`${styles.button} ${styles.buttonPrimary} ${styles.talismanWrapBtn}`}
                >
                  {saving ? "저장 중…" : `${currentServiceLabel} 규칙 저장`}
                </button>
              </div>

              {/* 오른쪽: 배경 풀 / 한자 규칙 / 인장 / 가격·문구 */}
              <div className={styles.talismanControlsCol}>
                {/* 1. 배경화면 규칙 */}
                <div className={styles.dayCard}>
                  <p className={styles.opsLabel} style={{ margin: 0 }}>
                    1. 배경화면 배정 방식
                  </p>
                  <div className={styles.range}>
                    <button
                      type="button"
                      aria-pressed={form.bg_mode === "random"}
                      onClick={() => setForm((p) => ({ ...p, bg_mode: "random" }))}
                    >
                      선택한 배경들 중 랜덤 배정
                    </button>
                    <button
                      type="button"
                      aria-pressed={form.bg_mode === "fixed"}
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          bg_mode: "fixed",
                          bg_asset_ids: p.bg_asset_ids?.length ? [p.bg_asset_ids[0]] : [],
                        }))
                      }
                    >
                      배경 1개 고정 사용
                    </button>
                  </div>

                  {bgAssets.length > 0 ? (
                    <div className={styles.assetGrid}>
                      {bgAssets.map((asset) => {
                        const checked = (form.bg_asset_ids || []).includes(asset.id);
                        return (
                          <div
                            key={asset.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => toggleBgAsset(asset.id)}
                            onKeyDown={(e) => e.key === "Enter" && toggleBgAsset(asset.id)}
                            className={`${styles.assetCard} ${checked ? styles.assetCardActive : ""}`}
                          >
                            <div className={styles.assetThumbBg}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={asset.image_url} alt={asset.label} />
                            </div>
                            <span className={styles.assetCaption}>
                              {checked ? "✓ " : ""}{asset.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className={styles.opsHelp}>
                      보관함에 등록된 배경이 아직 없습니다. ‘부적 제작 · 발송’에서 배경을 올리면 여기서 바로 선택할 수 있습니다.
                    </p>
                  )}

                  {form.bg_mode === "random" && (
                    <label className={`${styles.checkCard} ${form.use_builtin_bg ? styles.checkCardActive : ""}`}>
                      <input
                        type="checkbox"
                        checked={form.use_builtin_bg}
                        onChange={(e) => setForm((p) => ({ ...p, use_builtin_bg: e.target.checked }))}
                      />
                      기본 내장 금박 시안(1~5번)도 랜덤 후보에 포함
                    </label>
                  )}
                </div>

                {/* 2. 한자 배정 규칙 */}
                <div className={styles.dayCard}>
                  <p className={styles.opsLabel} style={{ margin: 0 }}>
                    2. 한자 배정 방식
                  </p>
                  <div className={styles.range}>
                    <button
                      type="button"
                      aria-pressed={form.hanja_mode === "saju_auto"}
                      onClick={() => setForm((p) => ({ ...p, hanja_mode: "saju_auto" }))}
                    >
                      고객 사주 부족 오행에 맞춰 자동 배정
                    </button>
                    <button
                      type="button"
                      aria-pressed={form.hanja_mode === "fixed"}
                      onClick={() => setForm((p) => ({ ...p, hanja_mode: "fixed" }))}
                    >
                      특정 붓글씨 한자 1개 고정
                    </button>
                  </div>

                  {form.hanja_mode === "saju_auto" ? (
                    <div style={{ display: "grid", gap: "0.5em" }}>
                      <p className={styles.opsHelp} style={{ margin: 0 }}>
                        고객 사주의 부족한 오행(목·화·토·금·수)에 맞춰 보관함에 오행 태그로 등록된 한자가 우선 적용되며, 비어 있는 오행은 기본 내장 한자가 자동 연결됩니다.
                      </p>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.45em" }}>
                        {Object.entries(elementSummary).map(([el, count]) => (
                          <span
                            key={el}
                            className={`${styles.badge} ${count > 0 ? styles.badgeMint : styles.badgeMuted}`}
                          >
                            {el} 오행 한자: {count > 0 ? `${count}개 등록됨` : "기본 내장 사용"}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : hanjaAssets.length > 0 ? (
                    <div className={styles.assetGrid}>
                      {hanjaAssets.map((asset) => {
                        const active = form.fixed_hanja_asset_id === asset.id;
                        return (
                          <div
                            key={asset.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => setForm((p) => ({ ...p, fixed_hanja_asset_id: asset.id }))}
                            onKeyDown={(e) =>
                              e.key === "Enter" && setForm((p) => ({ ...p, fixed_hanja_asset_id: asset.id }))
                            }
                            className={`${styles.assetCard} ${active ? styles.assetCardActive : ""}`}
                          >
                            <div className={styles.assetThumbSquare}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={asset.image_url} alt={asset.label} />
                            </div>
                            <span className={styles.assetCaption}>{asset.label}</span>
                            <span className={styles.assetSubCaption}>오행: {asset.element}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className={styles.opsHelp}>
                      보관함에 등록된 붓글씨 한자가 없습니다. ‘부적 제작 · 발송’에서 먼저 등록해 주세요.
                    </p>
                  )}
                </div>

                {/* 3. 기본 인장 설정 */}
                <div className={styles.dayCard}>
                  <div className={styles.toolbar}>
                    <p className={styles.opsLabel} style={{ margin: 0 }}>
                      3. 자동 부적 인장(낙관) 찍기
                    </p>
                    <label className={`${styles.checkCard} ${form.seal_enabled ? styles.checkCardActive : ""}`}>
                      <input
                        type="checkbox"
                        checked={form.seal_enabled}
                        onChange={(e) => setForm((p) => ({ ...p, seal_enabled: e.target.checked }))}
                      />
                      인장 적용
                    </label>
                  </div>

                  {sealAssets.length > 0 ? (
                    <div className={styles.assetGrid}>
                      {sealAssets.map((asset) => {
                        const active = form.seal_enabled && form.seal_asset_id === asset.id;
                        return (
                          <div
                            key={asset.id}
                            role="button"
                            tabIndex={0}
                            onClick={() =>
                              setForm((p) => ({ ...p, seal_asset_id: asset.id, seal_enabled: true }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                setForm((p) => ({ ...p, seal_asset_id: asset.id, seal_enabled: true }));
                              }
                            }}
                            className={`${styles.assetCard} ${active ? styles.assetCardActive : ""}`}
                          >
                            <div className={styles.assetThumbSquare} style={{ background: "#23201b" }}>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img src={asset.image_url} alt={asset.label} />
                            </div>
                            <span className={styles.assetCaption}>{asset.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className={styles.opsHelp}>
                      보관함에 등록된 인장이 없습니다. ‘부적 제작 · 발송’에서 인장을 1회 등록해 두세요.
                    </p>
                  )}

                  {form.seal_enabled && selectedSealAsset && (
                    <div style={{ display: "grid", gap: "0.7em", paddingTop: "0.4em", borderTop: "1px solid var(--ops-border)" }}>
                      <div className={styles.range}>
                        {SEAL_POS_PRESETS.map((pos) => (
                          <button
                            key={pos.label}
                            type="button"
                            aria-pressed={form.seal_x === pos.x && form.seal_y === pos.y}
                            onClick={() => setForm((p) => ({ ...p, seal_x: pos.x, seal_y: pos.y }))}
                          >
                            {pos.label}
                          </button>
                        ))}
                      </div>
                      <div className={styles.formGridThree}>
                        <div>
                          <label className={styles.opsLabel}>가로 ({form.seal_x}%)</label>
                          <input type="range" min={8} max={92} value={form.seal_x} onChange={(e) => setForm((p) => ({ ...p, seal_x: Number(e.target.value) }))} style={{ width: "100%", accentColor: "var(--ops-accent)" }} />
                        </div>
                        <div>
                          <label className={styles.opsLabel}>세로 ({form.seal_y}%)</label>
                          <input type="range" min={8} max={92} value={form.seal_y} onChange={(e) => setForm((p) => ({ ...p, seal_y: Number(e.target.value) }))} style={{ width: "100%", accentColor: "var(--ops-accent)" }} />
                        </div>
                        <div>
                          <label className={styles.opsLabel}>크기 ({form.seal_size}px)</label>
                          <input type="range" min={60} max={240} step={5} value={form.seal_size} onChange={(e) => setForm((p) => ({ ...p, seal_size: Number(e.target.value) }))} style={{ width: "100%", accentColor: "var(--ops-accent)" }} />
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* 4. 가격 · 기간 · 맞춤 문구 */}
                <div className={styles.dayCard}>
                  <div className={styles.toolbar}>
                    <p className={styles.opsLabel} style={{ margin: 0 }}>
                      4. 판매 가격 및 고객 결제창 맞춤 문구
                    </p>
                    <button
                      type="button"
                      className={styles.button}
                      onClick={() => {
                        const d = SERVICE_DEFAULTS[selectedService] || SERVICE_DEFAULTS.tojeong;
                        setForm((p) => ({
                          ...p,
                          modal_headline: d.headline,
                          subtitle: d.subtitle,
                          description: d.description,
                          ai_theme_prompt: d.aiPrompt,
                        }));
                        setNotice(`${currentServiceLabel} 추천 맞춤 문구로 채워졌습니다.`);
                      }}
                    >
                      추천 문구 자동 채우기
                    </button>
                  </div>

                  <div className={styles.formGridThree}>
                    <div>
                      <label className={styles.opsLabel}>정가 (원)</label>
                      <input type="number" min={0} step={100} value={form.regular_price} onChange={(e) => setForm((p) => ({ ...p, regular_price: Number(e.target.value) || 0 }))} className={styles.opsInput} />
                    </div>
                    <div>
                      <label className={styles.opsLabel}>실제 판매가 (원)</label>
                      <input type="number" min={0} step={100} value={form.sale_price} onChange={(e) => setForm((p) => ({ ...p, sale_price: Number(e.target.value) || 0 }))} className={styles.opsInput} />
                    </div>
                    <div>
                      <label className={styles.opsLabel}>이용 기간 (일)</label>
                      <input type="number" min={1} max={3650} value={form.duration_days} onChange={(e) => setForm((p) => ({ ...p, duration_days: Number(e.target.value) || 30 }))} className={styles.opsInput} />
                    </div>
                  </div>

                  <div>
                    <label className={styles.opsLabel}>결제창 큰 제목 ({"{name}"}, {"{days}"} 자동 치환)</label>
                    <textarea rows={2} value={form.modal_headline} onChange={(e) => setForm((p) => ({ ...p, modal_headline: e.target.value }))} className={styles.opsTextarea} />
                  </div>

                  <div>
                    <label className={styles.opsLabel}>한 줄 소개 문구</label>
                    <input type="text" value={form.subtitle} onChange={(e) => setForm((p) => ({ ...p, subtitle: e.target.value }))} className={styles.opsInput} />
                  </div>

                  <div className={styles.formGrid}>
                    <div>
                      <label className={styles.opsLabel}>결제창 상세 설명 ({"{name}"}, {"{month}"}, {"{element}"}, {"{hanja}"})</label>
                      <textarea rows={3} value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} className={styles.opsTextarea} />
                    </div>
                    <div>
                      <label className={styles.opsLabel}>매일 바뀌는 AI 처방 글귀 방향</label>
                      <textarea rows={3} value={form.ai_theme_prompt} onChange={(e) => setForm((p) => ({ ...p, ai_theme_prompt: e.target.value }))} className={styles.opsTextarea} />
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button type="submit" disabled={saving} className={`${styles.button} ${styles.buttonPrimary}`}>
                    {saving ? "저장 중…" : `${currentServiceLabel} 자동 부적 설정 저장`}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}