"use client";

import React, { useRef, useState } from "react";
import { ArrowRight, Clock, Check } from "lucide-react";

// 1. 공통 토글 버튼 컴포넌트 (디자인 유지)
function SegButton({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={[
        "flex-1 rounded-xl px-4 py-2.5 text-sm font-bold transition-all",
        active
          ? "bg-primary text-primary-foreground shadow-sm"
          : "bg-muted text-muted-foreground hover:bg-muted/70",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

// 2. 공통 라벨 필드 컴포넌트 (디자인 유지)
function Field({ label, children }) {
  return (
    <label className="block text-left">
      <span className="mb-1.5 block text-xs font-semibold text-muted-foreground">
        {label}
      </span>
      {children}
    </label>
  );
}

// 공통 인풋 스타일 클래스
const inputCls =
  "w-full rounded-xl border border-input bg-background px-3.5 py-2.5 text-sm font-medium text-foreground outline-none transition-colors placeholder:text-muted-foreground/60 focus:border-primary focus:ring-2 focus:ring-primary/15";

// 3. 메인 사주 폼 컴포넌트
export function SajuForm({ onSubmitData }) {
  const [profileName, setProfileName] = useState("");
  const [gender, setGender] = useState("male");
  const [calendar, setCalendar] = useState("solar");
  const [isLeap, setIsLeap] = useState(false);
  const [year, setYear] = useState("");
  const [month, setMonth] = useState("");
  const [day, setDay] = useState("");
  const [time, setTime] = useState("");
  const [applyYaja, setApplyYaja] = useState(false);

  const nameInputRef = useRef(null);
  const monthInputRef = useRef(null);
  const dayInputRef = useRef(null);
  const timeInputRef = useRef(null);

  const toggleLeapMonth = () => {
    if (isLeap) {
      setIsLeap(false);
    } else {
      setCalendar("lunar");
      setIsLeap(true);
    }
  };

  // 년(4자리) 입력 완료 시 월로 자동 이동
  const handleYearChange = (e) => {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
    setYear(digits);
    if (digits.length === 4) {
      monthInputRef.current?.focus();
    }
  };

  // 월(2자리 또는 2~9 한 자리) 입력 완료 시 일로 자동 이동
  const handleMonthChange = (e) => {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 2);
    setMonth(digits);
    if (digits.length === 2 || (digits.length === 1 && Number(digits) >= 2)) {
      dayInputRef.current?.focus();
    }
  };

  // 일(2자리 또는 4~9 한 자리) 입력 완료 시 태어난 시간으로 자동 이동
  const handleDayChange = (e) => {
    const digits = e.target.value.replace(/\D/g, "").slice(0, 2);
    setDay(digits);
    if (digits.length === 2 || (digits.length === 1 && Number(digits) >= 4)) {
      timeInputRef.current?.focus();
    }
  };

  const handleAdvanceOnEnter = (e, currentValue, nextRef) => {
    if (e.key === "Enter" && currentValue.trim()) {
      e.preventDefault();
      nextRef.current?.focus();
    }
  };

  // 폼 제출(사주 풀이 시작하기 버튼 클릭) 시 실행되는 함수
  const handleSubmit = (e) => {
    e.preventDefault();

    const trimmedName = profileName.trim();

    if (!trimmedName) {
      alert("이름 또는 닉네임을 입력해 주세요.");
      nameInputRef.current?.focus();
      return;
    }

    if (!year || !month || !day) {
      alert("생년월일 정보를 모두 입력해 주세요.");
      return;
    }

    const yearNumber = Number(year);
    const monthNumber = Number(month);
    const dayNumber = Number(day);

    if (
      !Number.isInteger(yearNumber) ||
      !Number.isInteger(monthNumber) ||
      !Number.isInteger(dayNumber) ||
      yearNumber < 1000 ||
      yearNumber > 9999 ||
      monthNumber < 1 ||
      monthNumber > 12 ||
      dayNumber < 1 ||
      dayNumber > (calendar === "lunar" ? 30 : 31)
    ) {
      alert("올바른 생년월일을 입력해 주세요.");
      return;
    }

    if (calendar === "solar") {
      const birthDate = new Date(yearNumber, monthNumber - 1, dayNumber);
      const isValidDate =
        birthDate.getFullYear() === yearNumber &&
        birthDate.getMonth() === monthNumber - 1 &&
        birthDate.getDate() === dayNumber;

      if (!isValidDate) {
        alert("실제로 존재하는 생년월일을 입력해 주세요.");
        return;
      }
    }

    if (!time) {
      alert("태어난 시간을 입력해 주세요. 예: 오전 12시 10분은 0010");
      return;
    }

    if (!/^\d{4}$/.test(time)) {
      alert("태어난 시간은 24시간 기준 숫자 4자리로 입력해 주세요. 예: 0930");
      return;
    }

    const hour = Number(time.slice(0, 2));
    const minute = Number(time.slice(2, 4));

    if (hour === 24 && minute >= 0 && minute <= 59) {
      const correctedTime = `00${time.slice(2, 4)}`;
      alert(
        `자정 이후 시간은 24시로 입력하지 않습니다.\n${time}은 ${correctedTime}으로 입력해 주세요.`,
      );
      return;
    }

    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
      alert("올바른 태어난 시간을 입력해 주세요. 예: 오전 12시 10분은 0010");
      return;
    }

    const leapValue = calendar === "lunar" ? isLeap : false;

    const sajuData = {
      profileName: trimmedName,
      relationship: "self",
      isSelf: true,
      year,
      month,
      day,
      calType: calendar === "lunar" ? "음력" : "양력",
      isLeap: leapValue,
      isLeapMonth: leapValue,
      gender: gender === "female" ? "여" : "남",
      yajasi: applyYaja,
      hourInput: time,
    };

    if (onSubmitData) {
      onSubmitData(sajuData);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="mx-auto mt-10 max-w-lg rounded-3xl border border-border bg-card p-6 text-left shadow-xl shadow-primary/5 sm:p-7"
    >
      <div>
        <Field label="사주를 볼 분의 이름 또는 닉네임 (필수)">
          <input
            ref={nameInputRef}
            type="text"
            className={inputCls}
            placeholder="이름 또는 닉네임을 입력해 주세요"
            aria-label="사주를 볼 분의 이름 또는 닉네임"
            autoComplete="off"
            maxLength={50}
            value={profileName}
            onChange={(e) => setProfileName(e.target.value)}
          />
        </Field>
        <p className="mt-2 px-1 text-xs leading-5 text-muted-foreground">
          실명이 부담스러우면 별명을 입력해도 괜찮아요.
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Field label="성별">
          <div className="flex gap-2">
            <SegButton
              active={gender === "male"}
              onClick={() => setGender("male")}
            >
              남
            </SegButton>
            <SegButton
              active={gender === "female"}
              onClick={() => setGender("female")}
            >
              여
            </SegButton>
          </div>
        </Field>

        <Field label="달력 기준">
          <div className="flex gap-2">
            <SegButton
              active={calendar === "solar"}
              onClick={() => {
                setCalendar("solar");
                setIsLeap(false);
              }}
            >
              양력
            </SegButton>
            <SegButton
              active={calendar === "lunar"}
              onClick={() => setCalendar("lunar")}
            >
              음력
            </SegButton>
          </div>
        </Field>
      </div>

      <div className="mt-4">
        <Field label="생년월일">
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              className={inputCls}
              placeholder="1978"
              aria-label="년"
              value={year}
              onChange={handleYearChange}
              onKeyDown={(e) => handleAdvanceOnEnter(e, year, monthInputRef)}
            />
            <input
              ref={monthInputRef}
              type="text"
              inputMode="numeric"
              maxLength={2}
              className={inputCls}
              placeholder="05"
              aria-label="월"
              value={month}
              onChange={handleMonthChange}
              onKeyDown={(e) => handleAdvanceOnEnter(e, month, dayInputRef)}
            />
            <input
              ref={dayInputRef}
              type="text"
              inputMode="numeric"
              maxLength={2}
              className={inputCls}
              placeholder="21"
              aria-label="일"
              value={day}
              onChange={handleDayChange}
              onKeyDown={(e) => handleAdvanceOnEnter(e, day, timeInputRef)}
            />
          </div>
        </Field>
      </div>

      <div className="mt-4">
        <Field label="태어난 시간 (필수)">
          <div className="relative">
            <Clock
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              ref={timeInputRef}
              type="text"
              maxLength={4}
              className={`${inputCls} pl-10`}
              placeholder="예: 1930 / 오전 12시 10분은 0010"
              value={time}
              inputMode="numeric"
              onChange={(e) =>
                setTime(e.target.value.replace(/\D/g, "").slice(0, 4))
              }
            />
          </div>
        </Field>
      </div>

      {/* 명리학 필수 로직: 윤달(음력) 및 야자시 적용 체크박스 */}
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 px-1">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLeapMonth}
            className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
              isLeap
                ? "bg-primary border-primary text-primary-foreground"
                : "border-input bg-background"
            }`}
          >
            {isLeap && <Check className="h-3.5 w-3.5" />}
          </button>
          <span
            className="text-sm font-medium text-muted-foreground cursor-pointer select-none"
            onClick={toggleLeapMonth}
          >
            윤달(음력)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setApplyYaja(!applyYaja)}
            className={`flex h-5 w-5 items-center justify-center rounded-md border transition-colors ${
              applyYaja
                ? "bg-primary border-primary text-primary-foreground"
                : "border-input bg-background"
            }`}
          >
            {applyYaja && <Check className="h-3.5 w-3.5" />}
          </button>
          <span
            className="text-sm font-medium text-muted-foreground cursor-pointer select-none"
            onClick={() => setApplyYaja(!applyYaja)}
          >
            야자시(夜子時) 적용하기
          </span>
        </div>
      </div>

      <button
        type="submit"
        className="mt-6 flex w-full items-center justify-center gap-2 rounded-2xl bg-primary py-3.5 text-base font-bold text-primary-foreground shadow-lg shadow-primary/25 transition-all hover:brightness-110 active:scale-[0.99]"
      >
        사주 풀이 시작하기
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </button>
    </form>
  );
}