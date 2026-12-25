import { gunzipSync, gzipSync } from "node:zlib";
import { SERVICE_LOG_BUCKET, rowsToCsv, toKstDateString } from "./service-logger";

/**
 * retentionDays(기본 90일) 이전 로그를 KST 날짜별 .jsonl.gz 파일로 압축해
 * 비공개 Supabase Storage 버킷(service-logs)에 안전 업로드한 뒤,
 * 업로드 성공이 확인된 레코드만 service_logs 테이블에서 삭제합니다.
 */
export async function archiveExpiredLogs(db, { retentionDays = 90, archivedBy = "cron" } = {}) {
  const safeDays = Math.max(0, Math.min(3650, Math.floor(Number(retentionDays) || 90)));
  const cutoffDate = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);
  const cutoffIso = cutoffDate.toISOString();

  // 한 번 실행당 최대 20,000건씩 안전하게 처리 (서버리스 타임아웃 방지)
  const batchLimit = 2000;
  const maxRowsPerRun = 20000;
  const collected = [];
  let lastId = 0;

  while (collected.length < maxRowsPerRun) {
    const { data, error } = await db
      .from("service_logs")
      .select(
        "id, created_at, category, severity, event, session_id, user_id, user_name, user_email, ip_address, device_type, path, prev_path, dwell_ms, user_agent, meta",
      )
      .lt("created_at", cutoffIso)
      .gt("id", lastId)
      .order("id", { ascending: true })
      .limit(batchLimit);

    if (error) {
      throw new Error(`만료 로그 조회 실패: ${error.message}`);
    }
    if (!data || data.length === 0) break;

    collected.push(...data);
    lastId = data[data.length - 1].id;
    if (data.length < batchLimit) break;
  }

  if (collected.length === 0) {
    return {
      cutoffIso,
      retentionDays: safeDays,
      archivedFiles: [],
      totalArchivedRows: 0,
      totalRawBytes: 0,
      totalGzipBytes: 0,
    };
  }

  // KST 날짜(YYYY-MM-DD)별로 그룹핑
  const byDate = new Map();
  for (const row of collected) {
    const dayKey = toKstDateString(row.created_at);
    if (!byDate.has(dayKey)) byDate.set(dayKey, []);
    byDate.get(dayKey).push(row);
  }

  const archivedFiles = [];
  let totalArchivedRows = 0;
  let totalRawBytes = 0;
  let totalGzipBytes = 0;

  for (const [dayKey, dayRows] of byDate.entries()) {
    const [yyyy = "0000", mm = "00"] = dayKey.split("-");
    const basePath = `logs/${yyyy}/${mm}/${dayKey}.jsonl.gz`;

    // 동일 날짜 파일이 이미 존재하면 덮어쓰지 않고 시분초 접미사로 안전 보존
    const { data: existingMeta } = await db
      .from("service_log_archives")
      .select("id")
      .eq("storage_path", basePath)
      .maybeSingle();

    const stamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(8, 14);
    const storagePath = existingMeta
      ? `logs/${yyyy}/${mm}/${dayKey}_${stamp}.jsonl.gz`
      : basePath;

    const jsonlText = dayRows.map((row) => JSON.stringify(row)).join("\n") + "\n";
    const rawBuf = Buffer.from(jsonlText, "utf8");
    const gzipBuf = gzipSync(rawBuf, { level: 6 });

    // 1) 비공개 Storage 버킷 업로드 (실패 시 DB 삭제 절대 금지)
    const { error: uploadError } = await db.storage
      .from(SERVICE_LOG_BUCKET)
      .upload(storagePath, gzipBuf, {
        contentType: "application/gzip",
        upsert: false,
      });

    if (uploadError) {
      throw new Error(`로그 파일 업로드 실패(${storagePath}): ${uploadError.message}`);
    }

    // 2) 아카이브 목록 테이블에 메타 기록
    const { error: metaError } = await db.from("service_log_archives").insert({
      log_date: dayKey,
      storage_path: storagePath,
      row_count: dayRows.length,
      raw_bytes: rawBuf.length,
      gzip_bytes: gzipBuf.length,
      archived_by: archivedBy,
    });

    if (metaError) {
      throw new Error(`아카이브 메타 기록 실패(${storagePath}): ${metaError.message}`);
    }

    // 3) 업로드와 메타 기록이 모두 완료된 ID만 500건 단위로 DB 삭제
    const ids = dayRows.map((r) => r.id);
    for (let i = 0; i < ids.length; i += 500) {
      const slice = ids.slice(i, i + 500);
      const { error: delError } = await db.from("service_logs").delete().in("id", slice);
      if (delError) {
        throw new Error(`보관 완료 로그 DB 삭제 실패(${dayKey}): ${delError.message}`);
      }
    }

    archivedFiles.push({
      logDate: dayKey,
      storagePath,
      rowCount: dayRows.length,
      rawBytes: rawBuf.length,
      gzipBytes: gzipBuf.length,
    });
    totalArchivedRows += dayRows.length;
    totalRawBytes += rawBuf.length;
    totalGzipBytes += gzipBuf.length;
  }

  return {
    cutoffIso,
    retentionDays: safeDays,
    archivedFiles,
    totalArchivedRows,
    totalRawBytes,
    totalGzipBytes,
  };
}

export function rowsToJsonlGzip(rows) {
  const jsonlText =
    rows.length > 0 ? rows.map((row) => JSON.stringify(row)).join("\n") + "\n" : "";
  return gzipSync(Buffer.from(jsonlText, "utf8"), { level: 6 });
}

export function gzipJsonlToCsv(gzipBuffer) {
  const text = gunzipSync(gzipBuffer).toString("utf8");
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      rows.push(JSON.parse(trimmed));
    } catch {
      // 손상 줄 방어
    }
  }
  return rowsToCsv(rows);
}
