"use client";

export default function CollapsibleSection({
  id,
  title,
  description = "",
  badges = [],
  open = false,
  onToggle,
  children,
}) {
  return (
    <section
      id={id}
      style={{
        borderRadius: "18px",
        border: open ? "1.5px solid #bdd1f4" : "1px solid #dce5f3",
        backgroundColor: "#ffffff",
        overflow: "hidden",
        boxShadow: open ? "0 8px 24px rgba(19, 34, 64, 0.06)" : "0 2px 8px rgba(19, 34, 64, 0.03)",
        transition: "border-color 0.16s ease, box-shadow 0.16s ease",
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        style={{
          width: "100%",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px 18px",
          padding: "20px 24px",
          border: 0,
          borderBottom: open ? "1px solid #e4ecf8" : "none",
          backgroundColor: open ? "#f4f8ff" : "#ffffff",
          color: "#132240",
          textAlign: "left",
          cursor: "pointer",
          transition: "background-color 0.15s ease",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap", minWidth: 0, flex: "1 1 260px" }}>
          <span
            aria-hidden="true"
            style={{
              width: "5px",
              height: "24px",
              borderRadius: "999px",
              backgroundColor: open ? "#2158dc" : "#7d98c9",
              flexShrink: 0,
            }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <span style={{ fontSize: "22px", fontWeight: 800, color: "#132240", letterSpacing: "-0.02em" }}>
                {title}
              </span>
              {badges.map((b, idx) => {
                const tone = b.tone || "blue";
                const palette =
                  tone === "danger"
                    ? { bg: "#fef2f2", color: "#b42318", border: "#fecaca" }
                    : tone === "warn"
                      ? { bg: "#fff7ed", color: "#c2410c", border: "#fed7aa" }
                      : tone === "green"
                        ? { bg: "#ecfdf3", color: "#067647", border: "#abefc6" }
                        : tone === "muted"
                          ? { bg: "#f2f4f7", color: "#475467", border: "#d8e0ec" }
                          : { bg: "#edf3ff", color: "#1843ad", border: "#c7dafc" };
                return (
                  <span
                    key={`${b.text}-${idx}`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      padding: "4px 12px",
                      borderRadius: "999px",
                      backgroundColor: palette.bg,
                      color: palette.color,
                      border: `1px solid ${palette.border}`,
                      fontSize: "15.5px",
                      fontWeight: 800,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {b.text}
                  </span>
                );
              })}
            </div>
            {description && (
              <div style={{ marginTop: "5px", fontSize: "16.5px", color: "#52607a", fontWeight: 500, lineHeight: 1.5 }}>
                {description}
              </div>
            )}
          </div>
        </div>

        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "6px",
            minWidth: "96px",
            padding: "9px 16px",
            borderRadius: "10px",
            border: open ? "1px solid #2158dc" : "1px solid #cbd6e8",
            backgroundColor: open ? "#2158dc" : "#f7f9fd",
            color: open ? "#ffffff" : "#1e355e",
            fontSize: "16.5px",
            fontWeight: 800,
            whiteSpace: "nowrap",
            flexShrink: 0,
          }}
        >
          {open ? "접기 ▴" : "펼치기 ▾"}
        </span>
      </button>

      {open && (
        <div style={{ padding: "24px", backgroundColor: "#ffffff" }}>
          {children}
        </div>
      )}
    </section>
  );
}
