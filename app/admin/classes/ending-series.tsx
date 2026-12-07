import Link from "next/link";
import { SERIES_SOON_DAYS } from "@/lib/calendar";
import { addDays, dayStartISO, fmt, kstDay, todayStartISO } from "@/lib/time";
import type { Supabase } from "@/lib/supabase/server";

// 곧 끝나는 반복 수업 알림 (대시보드 · 수업 화면). 반복 수업은 저절로 이어지지 않아서, 마지막 수업이 14일 안이면 다시 등록하라고 알린다.
// 같은 이름의 수업을 뒤에 이어서 등록하면 사라진다 (class_series_ending 뷰)
export async function EndingSeries({ supabase, gymId }: { supabase: Supabase; gymId: string }) {
  const { data, error } = await supabase
    .from("class_series_ending")
    .select("series_id, last_class_id, title, last_starts_at")
    .eq("gym_id", gymId)
    .gte("last_starts_at", todayStartISO())
    .lt("last_starts_at", dayStartISO(addDays(kstDay(), SERIES_SOON_DAYS + 1)))
    .order("last_starts_at")
    .limit(20);
  if (error) throw error;
  if (!data.length) return null;
  return (
    <p className="rounded-md bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">
      곧 끝나는 반복 수업 {data.length}개:{" "}
      {data.map((s, i) => (
        <span key={s.series_id}>
          {i > 0 && ", "}
          <Link href={`/admin/classes/${s.last_class_id}`} className="font-medium underline underline-offset-4">
            {s.title}
          </Link>{" "}
          ({fmt(s.last_starts_at, { month: "numeric", day: "numeric" })} 마지막)
        </span>
      ))}
      . 계속하려면 ‘수업 등록’에서 같은 이름으로 이어서 등록해 주세요.
    </p>
  );
}
