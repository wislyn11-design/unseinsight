"use client";

import { useRef, useState, type FormEvent, type MutableRefObject } from "react";
import styles from "./SajuBirthForm.module.css";

export const DEFAULT_SAJU_RELATIONS = [
  "본인",
  "배우자",
  "연인",
  "자녀",
  "부모",
  "형제·자매",
  "친구",
  "동업자",
  "기타",
] as const;

export type SajuBirthInfo = {
  date: string;
  calType: "양력" | "음력";
  time: string;
  unknownTime: boolean;
  isLeap: boolean;
  yajasi: boolean;
};

export type SajuBirthInitialValue = {
  id?: string;
  name: string;
  relation: string;
  gender: "여" | "남";
  birth: SajuBirthInfo;
};

export type SajuBirthEntry = {
  id: string;
  name: string;
  gender: "여" | "남";
  relation: string;
  birth: SajuBirthInfo;
  chart: Record<string, unknown> & { unknownTime: boolean };
  rawSaju: Record<string, unknown>;
};

export type SajuBirthFormProps = {
  current?: SajuBirthInitialValue | null;
  onSave: (entry: SajuBirthEntry) => Promise<void> | void;
  onCancel?: () => void;
  selfExists?: boolean;
  busy?: boolean;
  setBusy?: (value: boolean) => void;
  accountEpoch?: MutableRefObject<number>;
  relations?: readonly string[];
  defaultRelation?: string;
};

export function parseSajuBirthDate(rawValue: unknown, calType: string) {
  const text = String(rawValue || "").trim();
  let year: number;
  let month: number;
  let day: number;

  if (/[-./\s]/.test(text)) {
    const parts = text.split(/[-./\s]+/).filter(Boolean);
    if (parts.length !== 3 || parts[0].length !== 4) {
      throw new Error("생년월일을 숫자 8자리로 입력해 주세요. (예: 19900520)");
    }
    [year, month, day] = parts.map(Number);
  } else {
    const digits = text.replace(/\D/g, "");
    if (digits.length !== 8) {
      throw new Error("생년월일을 숫자 8자리로 입력해 주세요. (예: 19900520)");
    }
    year = Number(digits.slice(0, 4));
    month = Number(digits.slice(4, 6));
    day = Number(digits.slice(6, 8));
  }

  if (
    !Number.isInteger(year) || year < 1900 || year > 2099 ||
    !Number.isInteger(month) || month < 1 || month > 12 ||
    !Number.isInteger(day) || day < 1 || day > 31
  ) {
    throw new Error("올바른 생년월일 8자리를 입력해 주세요. (예: 19900520)");
  }

  if (calType === "양력") {
    const date = new Date(Date.UTC(year, month - 1, day));
    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() + 1 !== month ||
      date.getUTCDate() !== day
    ) {
      throw new Error("달력에 있는 생년월일을 입력해 주세요.");
    }
  } else if (day > 30) {
    throw new Error("음력 날짜는 30일까지 입력할 수 있습니다.");
  }

  const formatted = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { year, month, day, formatted };
}

export function parseSajuBirthTime(rawValue: unknown) {
  const text = String(rawValue || "").trim();
  if (!text) {
    throw new Error(
      "태어난 시간을 24시간 숫자로 입력해 주세요. (예: 오후 7시 30분 → 1930, 오전 7시 30분 → 0730 또는 730)",
    );
  }

  let hour: number;
  let minute: number;

  if (text.includes(":")) {
    const parts = text.split(":");
    if (parts.length !== 2 || !/^\d{1,2}$/.test(parts[0]) || !/^\d{1,2}$/.test(parts[1])) {
      throw new Error("태어난 시간을 숫자로 입력해 주세요. (예: 1930 또는 730)");
    }
    hour = Number(parts[0]);
    minute = Number(parts[1]);
  } else {
    const digits = text.replace(/\D/g, "");
    if (digits.length === 4) {
      hour = Number(digits.slice(0, 2));
      minute = Number(digits.slice(2, 4));
    } else if (digits.length === 3) {
      hour = Number(digits.slice(0, 1));
      minute = Number(digits.slice(1, 3));
    } else {
      throw new Error("태어난 시간을 3~4자리 숫자로 입력해 주세요. (예: 1930, 0730 또는 730)");
    }
  }

  if (
    !Number.isInteger(hour) || hour < 0 || hour > 23 ||
    !Number.isInteger(minute) || minute < 0 || minute > 59
  ) {
    throw new Error("시간은 0000~2359 범위의 숫자로 입력해 주세요. (예: 오후 7시 30분 → 1930)");
  }

  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return { hour, minute, formatted: `${hh}:${mm}`, hourInput: `${hh}${mm}` };
}

function formatDatePreview(rawValue: string, calType: string) {
  try {
    const { year, month, day } = parseSajuBirthDate(rawValue, calType);
    return `${year}.${String(month).padStart(2, "0")}.${String(day).padStart(2, "0")}`;
  } catch {
    return "";
  }
}

function formatTimePreview(rawValue: string) {
  try {
    const { hour, minute } = parseSajuBirthTime(rawValue);
    const period = hour < 12 ? "오전" : "오후";
    const displayHour = hour % 12 === 0 ? 12 : hour % 12;
    return `${period} ${displayHour}시 ${String(minute).padStart(2, "0")}분`;
  } catch {
    return "";
  }
}

export default function SajuBirthForm({
  onSave,
  current = null,
  onCancel,
  selfExists = false,
  busy = false,
  setBusy,
  accountEpoch,
  relations = DEFAULT_SAJU_RELATIONS,
  defaultRelation = "",
}: SajuBirthFormProps) {
  const [name, setName] = useState(current?.name ?? "");
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const [relation, setRelation] = useState(current?.relation ?? defaultRelation);
  const [gender, setGender] = useState<"여" | "남">(
    current?.gender === "남" ? "남" : "여",
  );
  const [calendar, setCalendar] = useState<"양력" | "음력">(
    current?.birth.calType === "음력" ? "음력" : "양력",
  );
  const [date, setDate] = useState(() =>
    current?.birth.date ? current.birth.date.replaceAll("-", "") : "",
  );
  const [time, setTime] = useState(() =>
    current?.birth.unknownTime ? "" : (current?.birth.time ?? "").replace(":", ""),
  );
  const [unknown, setUnknown] = useState(Boolean(current?.birth.unknownTime));
  const [isLeap, setIsLeap] = useState(Boolean(current?.birth.isLeap));
  const [yajasi, setYajasi] = useState(Boolean(current?.birth.yajasi));
  const [internalBusy, setInternalBusy] = useState(false);
  const [error, setError] = useState("");

  const isBusy = busy || internalBusy;
  const datePreview = date ? formatDatePreview(date, calendar) : "";
  const timePreview = !unknown && time ? formatTimePreview(time) : "";

  const relationOptions =
    current?.relation && !relations.includes(current.relation)
      ? [...relations, current.relation]
      : relations;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy) return;

    const trimmedName = name.trim();
    if (!trimmedName) {
      const msg = "이름 또는 닉네임을 입력해 주세요.";
      setError(msg);
      window.alert(msg);
      nameInputRef.current?.focus();
      return;
    }
    if (!relation) {
      setError("나와의 관계를 선택해 주세요.");
      return;
    }
    if (relation === "본인" && selfExists) {
      setError(
        "본인은 한 명만 등록할 수 있습니다. 목록에서 기존 본인 사주의 수정 버튼을 눌러주세요.",
      );
      return;
    }

    const epoch = accountEpoch?.current;
    setInternalBusy(true);
    setBusy?.(true);
    setError("");

    try {
      const parsedDate = parseSajuBirthDate(date, calendar);
      const { year, month, day } = parsedDate;
      const parsedTime = unknown
        ? { hour: 12, formatted: "", hourInput: "" }
        : parseSajuBirthTime(time);

      const leapFlag = calendar === "음력" && isLeap;
      const yajasiFlag = !unknown && yajasi;

      const response = await fetch("/api/saju", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year,
          month,
          day,
          gender,
          calType: calendar,
          isLeap: leapFlag,
          isLeapMonth: leapFlag,
          hour: parsedTime.hour,
          hourInput: parsedTime.hourInput,
          yajasi: yajasiFlag,
        }),
      });

      const result = await response.json().catch(() => null);
      if (!response.ok || result?.success !== true || !result?.saju) {
        throw new Error(
          result?.error ||
            "만세력을 불러오지 못했습니다. 입력한 생년월일과 윤달 여부를 확인해 주세요.",
        );
      }

      const entry: SajuBirthEntry = {
        id: current?.id || crypto.randomUUID(),
        name: trimmedName,
        gender,
        relation,
        birth: {
          date: parsedDate.formatted,
          calType: calendar,
          time: parsedTime.formatted,
          unknownTime: unknown,
          isLeap: leapFlag,
          yajasi: yajasiFlag,
        },
        chart: { ...result, unknownTime: unknown },
        rawSaju: result.saju,
      };

      if (!accountEpoch || epoch === accountEpoch.current) {
        await onSave(entry);
      }
    } catch (cause) {
      if (!accountEpoch || epoch === accountEpoch.current) {
        const message =
          cause instanceof TypeError || cause instanceof SyntaxError
            ? "만세력 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요."
            : cause instanceof Error
              ? cause.message
              : "사주 저장 중 오류가 발생했습니다.";
        setError(message);
      }
    } finally {
      if (!accountEpoch || epoch === accountEpoch.current) {
        setInternalBusy(false);
        setBusy?.(false);
      }
    }
  }

  return (
    <form className={styles.form} onSubmit={submit} autoComplete="off" noValidate>
      <fieldset disabled={isBusy}>
        <div className={styles.fields}>
          <label className={styles.field}>
            <span>이름 또는 닉네임 (필수)</span>
            <input
              ref={nameInputRef}
              name="name"
              type="text"
              autoFocus={Boolean(current)}
              maxLength={24}
              required
              placeholder="예: 지우"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>

          <label className={styles.field}>
            <span>나와의 관계</span>
            <select
              name="relation"
              value={relation}
              onChange={(event) => setRelation(event.target.value)}
              required
            >
              <option value="" disabled>
                관계 선택
              </option>
              {relationOptions.map((item) => (
                <option key={item} value={item} disabled={item === "본인" && selfExists}>
                  {item}
                </option>
              ))}
            </select>
          </label>

          <label className={styles.field}>
            <span>성별</span>
            <select
              name="gender"
              value={gender}
              onChange={(event) => setGender(event.target.value as "여" | "남")}
            >
              <option value="여">여성</option>
              <option value="남">남성</option>
            </select>
          </label>

          <label className={styles.field}>
            <span>양력 · 음력</span>
            <select
              name="calType"
              value={calendar}
              onChange={(event) => {
                const next = event.target.value as "양력" | "음력";
                setCalendar(next);
                if (next === "양력") setIsLeap(false);
              }}
            >
              <option value="양력">양력</option>
              <option value="음력">음력</option>
            </select>
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabelRow}>
              <span>생년월일</span>
              {datePreview ? (
                <small className={styles.fieldPreview}>{datePreview}</small>
              ) : (
                <small className={styles.fieldHint}>숫자 8자리</small>
              )}
            </span>
            <input
              name="birthDate"
              type="text"
              inputMode="numeric"
              maxLength={10}
              placeholder="예: 19900520"
              value={date}
              onChange={(event) =>
                setDate(event.target.value.replace(/[^0-9-]/g, "").slice(0, 10))
              }
              required
            />
          </label>

          <label className={styles.field}>
            <span className={styles.fieldLabelRow}>
              <span>태어난 시간</span>
              {!unknown &&
                (timePreview ? (
                  <small className={styles.fieldPreview}>{timePreview}</small>
                ) : (
                  <small className={styles.fieldHint}>24시간 숫자</small>
                ))}
            </span>
            <input
              name="time"
              type="text"
              inputMode="numeric"
              maxLength={5}
              placeholder={unknown ? "시간 모름" : "예: 1930 또는 730"}
              value={unknown ? "" : time}
              onChange={(event) =>
                setTime(event.target.value.replace(/[^0-9:]/g, "").slice(0, 5))
              }
              disabled={unknown}
              required={!unknown}
            />
          </label>
        </div>

        <div className={styles.formFooter}>
          <div className={styles.options}>
            <label className={styles.checkPill}>
              <input
                name="unknownTime"
                type="checkbox"
                checked={unknown}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setUnknown(checked);
                  if (checked) setYajasi(false);
                }}
              />
              <span>태어난 시간 모름</span>
            </label>
            {calendar === "음력" && (
              <label className={styles.checkPill}>
                <input
                  name="isLeap"
                  type="checkbox"
                  checked={isLeap}
                  onChange={(event) => setIsLeap(event.target.checked)}
                />
                <span>윤달</span>
              </label>
            )}
            {!unknown && (
              <label className={styles.checkPill}>
                <input
                  name="yajasi"
                  type="checkbox"
                  checked={yajasi}
                  onChange={(event) => setYajasi(event.target.checked)}
                />
                <span>야자시 적용</span>
              </label>
            )}
          </div>

          <div className={styles.formButtons}>
            {onCancel && (
              <button
                className={styles.secondary}
                type="button"
                onClick={onCancel}
                disabled={isBusy}
              >
                수정 취소
              </button>
            )}
            <button className={styles.primary} type="submit" disabled={isBusy}>
              {isBusy ? "만세력 계산 중…" : current ? "수정 내용 저장" : "+ 사주 추가"}
            </button>
          </div>
        </div>
      </fieldset>
      {error && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </form>
  );
}
