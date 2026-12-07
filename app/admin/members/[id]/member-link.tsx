import { CopyButton } from "@/app/copy-button";
import { SubmitButton } from "@/app/submit-button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Supabase } from "@/lib/supabase/server";
import { fmt } from "@/lib/time";
import { issueLinkCode, unlinkMember } from "./link-actions";

// 회원 앱(카카오 로그인) 연결. PRD: docs/wiki/prd-member-app.md M2. 회원 상세 구조와 떨어뜨려 한 줄로 끼운다
export async function MemberLink({ supabase, memberId, linked, canWrite }: { supabase: Supabase; memberId: string; linked: boolean; canWrite: boolean }) {
  const { data: codes, error } = linked
    ? { data: [], error: null }
    : await supabase
        .from("member_link_codes")
        .select("code, expires_at")
        .eq("member_id", memberId)
        .is("used_at", null)
        .gt("expires_at", new Date().toISOString())
        .limit(1);
  if (error) throw error;
  const code = codes?.[0];

  return (
    <Card>
      <CardHeader>
        <CardTitle>회원 앱</CardTitle>
        <CardAction>
        {!canWrite ? null : linked ? (
          <form action={unlinkMember.bind(null, memberId)}>
            <SubmitButton variant="ghost" className="hover:text-destructive" confirm="회원 앱 연결을 해제할까요? 회원은 연결 코드를 다시 받아야 앱을 쓸 수 있습니다.">
              연결 해제
            </SubmitButton>
          </form>
        ) : (
          <form action={issueLinkCode.bind(null, memberId)}>
            <SubmitButton variant="outline">{code ? "코드 다시 발급" : "연결 코드 발급"}</SubmitButton>
          </form>
        )}
        </CardAction>
      </CardHeader>
      <CardContent>
      {linked ? (
        <p className="text-sm text-emerald-700 dark:text-emerald-400">카카오 계정과 연결되어 있습니다.</p>
      ) : code ? (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-mono font-medium tracking-widest">{code.code}</span>
          <span className="text-xs text-muted-foreground">{fmt(code.expires_at, { dateStyle: "short", timeStyle: "short" })}까지 · 1회용</span>
          <CopyButton text={code.code} label="복사" variant="ghost" />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">연결되지 않았습니다.{canWrite && " 코드를 발급해 회원에게 알려 주면, 회원이 카카오로 로그인한 뒤 입력합니다."}</p>
      )}
      </CardContent>
    </Card>
  );
}
