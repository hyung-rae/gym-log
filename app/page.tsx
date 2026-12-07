import { Suspense } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { KakaoButton } from "@/app/m/kakao-button";
import { SubmitButton } from "@/app/submit-button";
import { signOutHome } from "@/app/login/actions";
import { createClient } from "@/lib/supabase/server";
import { fmtPhone } from "@/lib/form";
import { isAnonymousAccount, isMemberAccount, kakaoProfile, staffId } from "@/lib/gym";

// 첫 화면 (계정 구조 #landing). 로그인 안 했으면 체육관 vs 개인 회원 두 갈래,
// 로그인했으면 두 갈래 대신 지금 계정 카드 하나(이동 · 로그아웃). 키오스크 기기(익명)는 로그인 안 한 것과 같다.
type Account = {
  kind: string; // 배지: 대표 · 직원 · 회원 · 체육관 만들기 전
  title: string;
  detail: string;
  avatar?: string;
  go: { href: string; label: string };
};

async function account(): Promise<Account | null> {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims || isAnonymousAccount(claims)) return null;

  if (isMemberAccount(claims)) {
    const { nickname, avatar } = kakaoProfile(claims);
    const phone = claims.phone ? fmtPhone(String(claims.phone).replace(/^82/, "0")) : null;
    if (!phone) return { kind: "회원", title: nickname ?? "카카오 계정", detail: "휴대폰 번호를 아직 입력하지 않았습니다", avatar, go: { href: "/m/phone", label: "휴대폰 번호 입력" } };
    const { data: links } = await supabase.rpc("my_member_links");
    const gyms = links?.length ?? 0;
    return { kind: "회원", title: nickname ?? "카카오 계정", detail: `${phone} · ${gyms ? `체육관 ${gyms}곳` : "등록된 체육관 없음"}`, avatar, go: { href: gyms ? "/m" : "/m/me", label: "내 체육관으로" } };
  }

  // requireGym과 같은 행(첫 소속)을 고른다
  const { data: staff } = await supabase.from("gym_staff").select("role, name, gyms(name)").order("created_at").order("gym_id").limit(1).maybeSingle();
  const email = (claims.email as string | undefined) ?? "";
  if (!staff) return { kind: "체육관 만들기 전", title: email, detail: "체육관을 아직 만들지 않았습니다", go: { href: "/onboarding", label: "체육관 만들기" } };
  if (staff.role === "kiosk") return null; // 이메일 계정이 키오스크인 경우는 없지만, 관리 화면 카드를 보이지 않게
  const gym = (staff.gyms as unknown as { name: string } | null)?.name ?? "";
  const login = staffId(email);
  return staff.role === "owner"
    ? { kind: "대표", title: gym, detail: email, go: { href: "/admin", label: "관리 화면으로" } }
    : { kind: "직원", title: gym, detail: [staff.name, login && `(${login})`].filter(Boolean).join(" "), go: { href: "/admin", label: "관리 화면으로" } };
}

async function Entry() {
  const me = await account();
  return me ? <AccountCard me={me} /> : <Entrances />;
}

function AccountCard({ me }: { me: Account }) {
  return (
    <div className="max-w-md space-y-2">
      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-3">
            {me.avatar ? (
              // eslint-disable-next-line @next/next/no-img-element -- 카카오 CDN 사진 한 장, next/image 원격 설정을 두지 않는다
              <img src={me.avatar} alt="" className="size-10 shrink-0 rounded-full bg-muted object-cover" referrerPolicy="no-referrer" />
            ) : (
              <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-accent-foreground">
                {(me.title || "?")[0]}
              </span>
            )}
            <div className="min-w-0 space-y-0.5">
              <Badge variant="secondary">{me.kind}</Badge>
              <p className="truncate text-sm font-medium">{me.title}</p>
              <p className="truncate text-xs text-muted-foreground tabular-nums">{me.detail}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild><Link href={me.go.href}>{me.go.label}</Link></Button>
            <form action={signOutHome}>
              <SubmitButton variant="outline">로그아웃</SubmitButton>
            </form>
          </div>
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">다른 계정으로 들어가려면 먼저 로그아웃하세요.</p>
    </div>
  );
}

function Entrances() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Card className="h-full">
        <CardContent className="flex h-full flex-col gap-3">
          <Badge variant="secondary" className="w-fit">체육관</Badge>
          <div className="space-y-1">
            <h2 className="text-base font-semibold">체육관을 운영하시나요?</h2>
            <p className="text-sm text-muted-foreground">회원·이용권·출석·수업을 관리합니다. 직원은 대표에게 받은 아이디로 로그인합니다.</p>
          </div>
          <div className="mt-auto flex flex-wrap gap-2">
            <Button asChild><Link href="/signup">체육관 시작하기</Link></Button>
            <Button asChild variant="outline"><Link href="/login">관리자 로그인</Link></Button>
          </div>
        </CardContent>
      </Card>

      <Card className="h-full">
        <CardContent className="flex h-full flex-col gap-3">
          <Badge variant="outline" className="w-fit">개인 회원</Badge>
          <div className="space-y-1">
            <h2 className="text-base font-semibold">체육관 회원이신가요?</h2>
            <p className="text-sm text-muted-foreground">카카오로 로그인해 시간표 예약과 내 기록을 확인합니다. 처음이면 그대로 가입됩니다.</p>
          </div>
          <div className="mt-auto">
            <KakaoButton className="w-fit" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-5xl items-center px-4 py-4 lg:px-12">
        <span className="font-bold">Gym Log</span>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 pt-16 pb-20 lg:px-12">
        <div className="space-y-4">
          <h1 className="text-3xl font-semibold tracking-tight">체육관 운영을 한 곳에서</h1>
          <p className="max-w-xl text-sm text-muted-foreground">체육관은 회원·출석·수업을 관리하고, 회원은 카카오로 시간표와 내 기록을 봅니다.</p>
        </div>
        {/* 계정을 읽는 동안 두 갈래를 잠깐 보였다가 계정 카드로 바뀌지 않게 자리만 잡는다 */}
        <Suspense fallback={<Skeleton className="h-40 w-full" />}>
          <Entry />
        </Suspense>
      </main>
    </div>
  );
}
