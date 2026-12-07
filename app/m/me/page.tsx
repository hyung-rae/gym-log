import { Suspense } from "react";
import Link from "next/link";
import { PageSkeleton as Loading } from "@/app/skeletons";
import { ErrorNote } from "@/app/error-note";
import { Toaster } from "@/app/toaster";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { kakaoProfile, requireMember } from "@/lib/gym";
import { fmtPhone } from "@/lib/form";
import { STATUS, STATUS_TONE } from "@/app/admin/members/status";
import { memberSignOut } from "../actions";
import { MemberCode } from "./member-code";
import { memberHref } from "../path";

// 회원 내 정보: 카카오 프로필 · 연결된 체육관 · 내 회원 코드(대표가 이 코드로 회원 추가). 연결된 체육관이 없으면 로그인 후 여기로 온다 (/m → /m/me)
async function Me({ searchParams }: PageProps<"/m/me">) {
  const { claims, memberships } = await requireMember();
  const { nickname, avatar } = kakaoProfile(claims);

  return (
    <main className="mx-auto max-w-sm space-y-4 p-4">
      <div className="flex items-center gap-3">
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element -- 카카오 CDN 사진 한 장, next/image 원격 설정을 두지 않는다
          <img src={avatar} alt="" className="size-12 shrink-0 rounded-full bg-muted object-cover" referrerPolicy="no-referrer" />
        ) : (
          <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-full bg-accent text-base font-bold text-accent-foreground">
            {(nickname ?? "회")[0]}
          </span>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-base font-semibold">{nickname ? `${nickname} 님` : "내 정보"}</h1>
          <p className="text-xs text-muted-foreground tabular-nums">카카오 계정 · {fmtPhone(String(claims.phone).replace(/^82/, "0"))}</p>
        </div>
      </div>

      <ErrorNote searchParams={searchParams} />

      <section className="space-y-2">
        <h2 className="text-base font-semibold">내 체육관</h2>
        <Card size="sm">
          <CardContent>
            {memberships.length ? (
              <ul className="divide-y">
                {memberships.map((m) => {
                  // 홀딩하면 상태가 정지(paused): 회원에게는 홀딩으로 (회원 홈과 같게)
                  const hold = m.status === "paused" && m.hold_since;
                  return (
                    <li key={m.gym_id}>
                      <Link href={memberHref({ gym: m.gym_id, tab: "week", week: null })} className="flex items-center gap-3 py-2.5 pointer-coarse:min-h-11">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{m.gym_name}</p>
                          <p className="truncate text-xs text-muted-foreground">{m.name} 님</p>
                        </div>
                        <Badge variant="secondary" className={STATUS_TONE[m.status]}>{hold ? "홀딩 중" : STATUS[m.status]}</Badge>
                        <span aria-hidden className="text-muted-foreground">›</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">아직 등록된 체육관이 없습니다. 체육관 데스크에 아래 회원 코드를 보여 주세요.</p>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold">내 회원 코드</h2>
        <MemberCode gyms={memberships.length} />
      </section>

      <form action={memberSignOut}>
        <Button variant="outline" className="w-full">로그아웃</Button>
      </form>
    </main>
  );
}

export default function MemberMePage(props: PageProps<"/m/me">) {
  return (
    <div className="min-h-dvh">
      <Suspense fallback={<Loading />}>
        <Me {...props} />
      </Suspense>
      <Suspense fallback={null}>
        <Toaster />
      </Suspense>
    </div>
  );
}
