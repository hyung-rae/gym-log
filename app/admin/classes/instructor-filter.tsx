"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Select } from "@/app/select";

// 시간표 · 목록을 강사별로 걸러 본다 (?instructor=). 보던 보기 · 날짜는 그대로, 페이지는 처음으로
export function InstructorFilter({ value, options }: { value: string; options: { value: string; label: string }[] }) {
  const router = useRouter();
  const path = usePathname();
  const sp = useSearchParams();
  return (
    <Select
      aria-label="강사"
      className="w-36"
      defaultValue={value}
      options={options}
      onChange={(v) => {
        const u = new URLSearchParams(sp);
        u.delete("page");
        if (v) u.set("instructor", v);
        else u.delete("instructor");
        router.push(`${path}${u.size ? `?${u}` : ""}`);
      }}
    />
  );
}
