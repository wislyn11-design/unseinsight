"use client";

import { useEffect, useState } from "react";
import OperationsShell, { useOperator } from "../operations/OperationsShell";
import styles from "../operations/Operations.module.css";
import {
  DailyFortuneWaitCard, DEFAULT_STORY, WAIT_BUCKET, WAIT_TABLE, waitImage,
} from "../../components/fortune/DailyFortuneWait";

const extensions = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
const inputClass = "mt-2 w-full rounded-lg border border-[#30425a] bg-[#0a1120] px-4 py-3 text-slate-100";

export default function FortuneWaitAdminPage() {
  const access = useOperator();
  const { db, status } = access;
  const [loadState, setLoadState] = useState("loading");
  const [published, setPublished] = useState(DEFAULT_STORY);
  const [draft, setDraft] = useState(DEFAULT_STORY);
  const [file, setFile] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (status !== "ready") return;
    const controller = new AbortController();
    async function load() {
      try {
        const { data, error } = await db.from(WAIT_TABLE).select("title,body,image_path,published_at")
          .eq("section", "today").abortSignal(controller.signal).maybeSingle();
        if (controller.signal.aborted) return;
        if (error) throw error;
        setDraft(data || DEFAULT_STORY);
        setPublished(data || DEFAULT_STORY);
        setLoadState("ready");
      } catch {
        if (!controller.signal.aborted) setLoadState("error");
      }
    }
    void load();
    return () => controller.abort();
  }, [db, status]);

  useEffect(() => {
    if (!file) { setPreviewUrl(""); return; }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function selectImage(event) {
    const next = event.target.files?.[0];
    if (!next) return;
    event.target.value = "";
    if (!extensions[next.type] || next.size < 1 || next.size > 5 * 1024 * 1024) {
      setFailed(true);
      setMessage("5MB 이하의 JPG, PNG, WebP 또는 GIF 이미지를 선택해 주세요.");
      return;
    }
    setFile(next);
    setMessage("");
  }

  async function publish(event) {
    event.preventDefault();
    if (busy || !draft.title.trim() || !draft.body.trim()) return;
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      let imagePath = draft.image_path;
      if (file) {
        imagePath = `${crypto.randomUUID()}.${extensions[file.type]}`;
        const { error } = await db.storage.from(WAIT_BUCKET).upload(imagePath, file, {
          contentType: file.type, cacheControl: "31536000",
        });
        if (error) throw error;
      }
      const entry = {
        section: "today",
        title: draft.title.trim(),
        body: draft.body.trim(),
        image_path: imagePath,
        published_at: new Date().toISOString(),
      };
      const { error } = await db.from(WAIT_TABLE).upsert(entry, { onConflict: "section" });
      if (error) throw error;
      setPublished(entry);
      setDraft(entry);
      setFile(null);
      setMessage("오늘의 운세 대기 화면을 게시했습니다.");
    } catch {
      setFailed(true);
      setMessage("게시하지 못했습니다. 운영자 권한과 Supabase 설정을 확인해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <OperationsShell section="fortune" title="오늘의 운세 페이지 관리" access={access}>
      {loadState !== "ready" ? <p className={styles.panel} role="status">
        {loadState === "error" ? "대기 화면 설정을 불러오지 못했습니다. 잠시 후 다시 열어 주세요." : "대기 화면 설정을 불러오는 중입니다."}
      </p> : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
          <form onSubmit={publish} className={styles.panel}>
            <fieldset disabled={busy} className="space-y-5">
              <label className="block font-semibold">배경 이미지
                <input type="file" accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={selectImage} className={inputClass} />
              </label>
              <div className="flex flex-wrap items-center gap-3 text-sm">
                {file && <span className="break-all text-slate-300">{file.name}</span>}
                <button type="button" className="text-emerald-300 underline underline-offset-4"
                  onClick={() => { setFile(null); setDraft({ ...draft, image_path: null }); }}>
                  기본 이미지 사용
                </button>
              </div>
              <label className="block font-semibold">제목
                <input required maxLength={60} value={draft.title} className={inputClass}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
              </label>
              <label className="block font-semibold">이야기
                <textarea required maxLength={420} rows={6} value={draft.body} className={inputClass}
                  onChange={(event) => setDraft({ ...draft, body: event.target.value })} />
                <span className="mt-1 block text-right text-xs text-slate-400">{draft.body.length}/420</span>
              </label>
              <div className="flex flex-wrap gap-3">
                <button type="submit" disabled={!draft.title.trim() || !draft.body.trim()}
                  className="rounded-lg bg-emerald-300 px-5 py-2.5 font-semibold text-slate-950 disabled:opacity-50">
                  {busy ? "게시 중…" : "게시하기"}
                </button>
                <button type="button" className={styles.button}
                  onClick={() => { setDraft(published); setFile(null); setMessage(""); }}>
                  게시본 불러오기
                </button>
              </div>
            </fieldset>
            {message && <p className={failed ? "mt-4 text-red-300" : "mt-4 text-emerald-300"}
              role={failed ? "alert" : "status"}>{message}</p>}
          </form>
          <section>
            <h2 className="mb-3 text-base font-semibold">방문자 화면 미리보기</h2>
            <DailyFortuneWaitCard title={draft.title} body={draft.body}
              image={file && previewUrl ? previewUrl : waitImage(db, draft.image_path)} preview />
          </section>
        </div>
      )}
    </OperationsShell>
  );
}
