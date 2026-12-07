import { createClient } from "../supabase/client";

export async function recordTodayFortuneView() {
  try {
    await createClient().rpc("operations_record_event", {
      p_kind: "today_fortune",
      p_event_id: crypto.randomUUID(),
    });
  } catch {
    // Analytics must never interrupt a reading.
  }
}

export function startVisitorMetrics() {
  const storageKey = "unseinsight:visit-browser";
  const formatter = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" });
  let recordedDay = "";
  let pending = false;

  async function recordVisibleVisit() {
    if (document.visibilityState !== "visible" || pending) return;
    pending = true;
    try {
      const day = formatter.format(new Date());
      if (day === recordedDay) return;

      let browserId = localStorage.getItem(storageKey);
      if (!browserId) {
        browserId = crypto.randomUUID();
        localStorage.setItem(storageKey, browserId);
      }
      const { error } = await createClient().rpc("operations_record_event", {
        p_kind: "visit",
        p_event_id: browserId,
      });
      if (!error) recordedDay = day;
    } catch {
      // The website remains usable when storage or the metrics service is unavailable.
    } finally {
      pending = false;
    }
  }

  document.addEventListener("visibilitychange", recordVisibleVisit);
  window.addEventListener("pageshow", recordVisibleVisit);
  void recordVisibleVisit();
}
