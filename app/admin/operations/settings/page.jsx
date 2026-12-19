"use client";

import { useEffect, useState } from "react";
import OperationsShell, { useOperator } from "../OperationsShell";
import {
  DEFAULT_ADMIN_UI_PREFS,
  FONT_SIZE_PRESETS,
  THEME_PRESETS,
  readLocalAdminUiPrefs,
  writeLocalAdminUiPrefs,
} from "../admin-ui-prefs";
import styles from "../Operations.module.css";

export default function AdminDisplaySettingsPage() {
  const access = useOperator();
  const [prefs, setPrefs] = useState(DEFAULT_ADMIN_UI_PREFS);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setPrefs(readLocalAdminUiPrefs());
  }, []);

  // 버튼·슬라이더 조작 즉시 현재 관리자 화면에 실시간 반영
  // 버튼·슬라이더 조작 즉시 현재 관리자 화면에 실시간 반영
  const applyLive = (updater) => {
    setNotice("");
    setError("");
    const next = typeof updater === "function" ? updater(prefs) : updater;
    const saved = writeLocalAdminUiPrefs({ ...next, updatedAt: Date.now() });
    setPrefs(saved);
  };

  const handleSaveToAccount = async () => {
    if (saving) return;
    setSaving(true);
    setNotice("");
    setError("");
    try {
      const stamped = writeLocalAdminUiPrefs({ ...prefs, updatedAt: Date.now() });
      const { error: authErr } = await access.db.auth.updateUser({
        data: { admin_ui_prefs: stamped },
      });
      if (authErr) throw new Error(authErr.message);
      setNotice(
        `화면 설정(글씨 ${stamped.fontSize}px)이 내 관리자 계정에 저장되었습니다. 다른 PC에서도 동일하게 적용됩니다.`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? `계정 동기화 중 오류가 발생했습니다 (현재 브라우저에는 적용됨): ${err.message}`
          : "계정 저장 중 오류가 발생했습니다.",
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    const resetPrefs = { ...DEFAULT_ADMIN_UI_PREFS, updatedAt: Date.now() };
    applyLive(resetPrefs);
    try {
      await access.db.auth.updateUser({ data: { admin_ui_prefs: resetPrefs } });
    } catch {
      // 로컬 초기화는 완료됨
    }
    setNotice("화면 설정이 기본값(다크 네이비 · 18px)으로 초기화되었습니다.");
  };

  const updateCustomColor = (key, value) => {
    applyLive((prev) => ({
      ...prev,
      themeId: "custom",
      customColors: { ...prev.customColors, [key]: value },
    }));
  };

  return (
    <OperationsShell
      section="settings"
      subSection="display"
      title="설정 · 관리자 화면 설정"
      access={access}
    >
      {error && <p className={styles.alertErr}>{error}</p>}
      {notice && <p className={styles.alertOk}>{notice}</p>}

      {/* 1. 글씨 크기 · 굵기 · 행간 설정 */}
      <section className={styles.panel}>
        <div className={styles.panelHeading}>
          <div>
            <h2>1. 글씨 크기 및 가독성</h2>
            <p className={styles.opsHelp}>
              누르는 즉시 왼쪽 메뉴·입력창·버튼 크기가 실시간으로 바뀝니다. 각 관리자 계정마다 따로 저장됩니다.
            </p>
          </div>
          <span className={`${styles.badge} ${styles.badgeMint}`}>
            현재 글씨 크기: {prefs.fontSize}px
          </span>
        </div>

        {/* 원클릭 글씨 크기 프리셋 (28px 특대 포함) */}
        <div className={styles.range} role="group" aria-label="글씨 크기 단계 선택">
          {FONT_SIZE_PRESETS.map((preset) => (
            <button
              key={preset.size}
              type="button"
              aria-pressed={prefs.fontSize === preset.size}
              onClick={() => applyLive((prev) => ({ ...prev, fontSize: preset.size }))}
            >
              {preset.label} ({preset.desc})
            </button>
          ))}
        </div>

        {/* 1px 단위 미세 조절 슬라이더 */}
        <div
          style={{
            marginTop: "1em",
            display: "flex",
            alignItems: "center",
            gap: "0.75em",
            flexWrap: "wrap",
          }}
        >
          <button
            type="button"
            className={styles.button}
            onClick={() =>
              applyLive((prev) => ({ ...prev, fontSize: Math.max(14, prev.fontSize - 2) }))
            }
          >
            가 - 작게
          </button>
          <input
            type="range"
            min={14}
            max={34}
            step={1}
            value={prefs.fontSize}
            aria-label="글씨 크기 조절"
            onChange={(e) =>
              applyLive((prev) => ({ ...prev, fontSize: Number(e.target.value) || 18 }))
            }
            style={{ flex: "1 1 220px", accentColor: "var(--ops-accent)", height: 28, cursor: "pointer" }}
          />
          <button
            type="button"
            className={styles.button}
            onClick={() =>
              applyLive((prev) => ({ ...prev, fontSize: Math.min(34, prev.fontSize + 2) }))
            }
          >
            가 + 크게
          </button>
        </div>

        {/* 글씨 굵기 및 줄 간격 */}
        <div className={styles.formGrid} style={{ marginTop: "1.2em" }}>
          <div>
            <p className={styles.opsLabel}>글씨 굵기</p>
            <div className={styles.range}>
              <button
                type="button"
                aria-pressed={prefs.fontWeight === "normal"}
                onClick={() => applyLive((prev) => ({ ...prev, fontWeight: "normal" }))}
              >
                표준 굵기
              </button>
              <button
                type="button"
                aria-pressed={prefs.fontWeight === "bold"}
                onClick={() => applyLive((prev) => ({ ...prev, fontWeight: "bold" }))}
              >
                진하고 굵게
              </button>
            </div>
          </div>

          <div>
            <p className={styles.opsLabel}>줄 간격 (행간)</p>
            <div className={styles.range}>
              <button
                type="button"
                aria-pressed={prefs.lineHeight === "normal"}
                onClick={() => applyLive((prev) => ({ ...prev, lineHeight: "normal" }))}
              >
                보통 간격
              </button>
              <button
                type="button"
                aria-pressed={prefs.lineHeight === "relaxed"}
                onClick={() => applyLive((prev) => ({ ...prev, lineHeight: "relaxed" }))}
              >
                여유 있게 넓게
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. 배경 및 화면 테마 선택 */}
      <section className={styles.panel}>
        <div className={styles.panelHeading}>
          <div>
            <h2>2. 배경 및 색상 테마</h2>
            <p className={styles.opsHelp}>
              눈이 편한 밝은 화면이나 어두운 화면을 한 번의 클릭으로 바꿀 수 있습니다.
            </p>
          </div>
        </div>

        <div className={styles.themeCardGrid}>
          {Object.values(THEME_PRESETS).map((theme) => {
            const active = prefs.themeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() =>
                  applyLive((prev) => ({
                    ...prev,
                    themeId: theme.id,
                    customColors: {
                      bg: theme.bg,
                      panel: theme.panel,
                      text: theme.text,
                      accent: theme.accent,
                    },
                  }))
                }
                className={`${styles.themeCard} ${active ? styles.themeCardActive : ""}`}
              >
                <div className={styles.colorSwatchRow}>
                  <span className={styles.colorDot} style={{ background: theme.bg }} title="배경색" />
                  <span className={styles.colorDot} style={{ background: theme.panel }} title="카드색" />
                  <span className={styles.colorDot} style={{ background: theme.text }} title="글자색" />
                  <span className={styles.colorDot} style={{ background: theme.accent }} title="강조색" />
                </div>
                <strong style={{ fontSize: "1em" }}>{theme.label}</strong>
                <span className={styles.opsHelp} style={{ margin: 0 }}>{theme.desc}</span>
              </button>
            );
          })}
        </div>

        {/* 3. 원하는 색상 직접 지정 */}
        <div style={{ marginTop: "1.4em", paddingTop: "1.2em", borderTop: "1px solid var(--ops-border)" }}>
          <p className={styles.opsLabel}>직접 색상 고르기 (원하는 색상을 선택하면 자동 적용됩니다)</p>
          <div className={styles.formGrid}>
            {[
              ["bg", "전체 배경 색상"],
              ["panel", "카드 · 패널 배경 색상"],
              ["text", "글자 색상"],
              ["accent", "선택 · 강조 색상"],
            ].map(([key, label]) => (
              <div key={key} className={styles.dayCard}>
                <label htmlFor={`color-${key}`} className={styles.opsLabel} style={{ margin: 0 }}>
                  {label}
                </label>
                <div className={styles.colorPickerRow}>
                  <input
                    id={`color-${key}`}
                    type="color"
                    value={prefs.customColors[key]}
                    onChange={(e) => updateCustomColor(key, e.target.value)}
                    className={styles.colorInput}
                  />
                  <input
                    type="text"
                    value={prefs.customColors[key]}
                    onChange={(e) => {
                      const val = e.target.value.trim();
                      if (/^#[0-9a-fA-F]{6}$/.test(val)) updateCustomColor(key, val);
                    }}
                    className={styles.opsInput}
                    style={{ maxWidth: 160 }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. 실시간 미리보기 및 저장 버튼 */}
      <section className={styles.panel}>
        <div className={styles.panelHeading}>
          <h2>3. 화면 미리보기 및 계정 저장</h2>
        </div>

        <div className={styles.dayCard}>
          <p className={styles.opsLabel}>부적 상품명 예시</p>
          <input
            type="text"
            readOnly
            value="토정비결 월별 액운 방어 부적 · 판매가 2,900원"
            className={styles.opsInput}
          />
          <p className={styles.opsHelp}>
            이 글씨 크기({prefs.fontSize}px)와 색상이 편하게 읽히시면 아래 저장 버튼을 눌러 계정에 고정해 주세요.
          </p>
        </div>

        <div style={{ marginTop: "1.1em", display: "flex", flexWrap: "wrap", gap: "0.7em", justifyContent: "flex-end" }}>
          <button type="button" className={styles.button} onClick={() => void handleReset()}>
            기본값으로 되돌리기
          </button>
          <button
            type="button"
            disabled={saving}
            className={`${styles.button} ${styles.buttonPrimary}`}
            onClick={() => void handleSaveToAccount()}
          >
            {saving ? "계정에 저장 중…" : "내 관리자 계정에 설정 저장"}
          </button>
        </div>
      </section>
    </OperationsShell>
  );
}