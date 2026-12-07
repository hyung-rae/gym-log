"use client";

import { useEffect, useRef, useState } from "react";
import { Select } from "@/app/select";
import { Input } from "@/components/ui/input";
import { passSentence, type PassTerms } from "@/lib/membership";

// 유효기간 · 이용 횟수 칸 (추가 · 수정 같음). 아래 요약 문장이 입력을 따라 바뀌어, 저장 전에 어떤 상품인지 읽힌다
export function TermFields({ p }: { p?: PassTerms }) {
  const first = { duration: String(p ? (p.duration_months ?? p.duration_days ?? 1) : 1), unit: p?.duration_days ? "days" : "months", count: String(p?.total_count ?? "") };
  const [v, setV] = useState(first);
  const box = useRef<HTMLDivElement>(null);
  // 추가에 성공하면 FormDialog가 form.reset()을 부른다: 요약도 처음 값으로
  useEffect(() => {
    const form = box.current?.closest("form");
    const reset = () => setV(first);
    form?.addEventListener("reset", reset);
    return () => form?.removeEventListener("reset", reset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const duration = Number(v.duration);
  const count = Number(v.count);
  const ok = Number.isInteger(duration) && duration > 0 && (v.count === "" || (Number.isInteger(count) && count > 0));
  return (
    <>
      <div ref={box} className="grid grid-cols-2 gap-3">
        <label className="label">
          유효기간
          <Input name="duration" type="number" min={1} max={3650} required defaultValue={first.duration} onChange={(e) => setV({ ...v, duration: e.currentTarget.value })} />
        </label>
        <div className="label">
          단위
          <Select name="unit" aria-label="단위" defaultValue={first.unit} options={[{ value: "months", label: "개월" }, { value: "days", label: "일" }]} onChange={(unit) => setV((x) => ({ ...x, unit }))} />
        </div>
      </div>
      <label className="label">
        이용 횟수
        <Input name="total_count" type="number" min={1} max={1000} placeholder="제한 없음" defaultValue={first.count || undefined} onChange={(e) => setV({ ...v, count: e.currentTarget.value })} />
      </label>
      {ok && (
        <p aria-live="polite" className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
          {passSentence({ duration_months: v.unit === "days" ? null : duration, duration_days: v.unit === "days" ? duration : null, total_count: count || null })}
        </p>
      )}
    </>
  );
}
