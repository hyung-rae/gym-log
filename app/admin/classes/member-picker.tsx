"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fmtPhone } from "@/lib/form";
import { findMembers } from "./actions";

type Found = { id: string; name: string; phone: string | null };

// 개인 수업(PT) 등록 팝업 안의 회원 고르기. MemberSearch는 ?q= 로 페이지를 다시 그려 팝업이 닫히므로
// 팝업 안에서는 서버 액션으로 찾고 라디오(member_id)로 고른다
export function MemberPicker() {
  const [term, setTerm] = useState("");
  const [found, setFound] = useState<Found[] | null>(null);
  const [pending, start] = useTransition();
  const search = () => term.trim() && start(async () => setFound(await findMembers(term)));
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm">회원 <span className="text-xs text-muted-foreground">이 회원의 예약이 모든 회차에 함께 들어갑니다</span></legend>
      <div className="flex gap-2">
        <Input
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault(); // 팝업 폼 제출 대신 검색
              search();
            }
          }}
          placeholder="이름 또는 전화번호 뒷자리"
          aria-label="회원 검색"
          autoComplete="off"
        />
        <Button type="button" variant="outline" className="shrink-0" onClick={search} disabled={pending}>
          검색
        </Button>
      </div>
      {found && (
        <ul className="divide-y text-sm">
          {found.map((m) => (
            <li key={m.id}>
              <label className="flex items-center gap-2 py-1.5 pointer-coarse:min-h-11">
                <input type="radio" name="member_id" value={m.id} className="accent-primary" />
                <span className="font-medium">{m.name}</span>
                <span className="text-muted-foreground tabular-nums">{fmtPhone(m.phone)}</span>
              </label>
            </li>
          ))}
          {!found.length && <li className="py-2 text-muted-foreground">‘{term}’에 맞는 활성 회원이 없습니다.</li>}
        </ul>
      )}
    </fieldset>
  );
}
