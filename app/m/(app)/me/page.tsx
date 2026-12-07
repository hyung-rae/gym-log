import { Suspense } from "react";
import Link from "next/link";
import { PageSkeleton as Loading } from "@/app/skeletons";
import { ErrorNote } from "@/app/error-note";
import { ChevronRight } from "lucide-react";
import { InfoField, InfoSection, MyInfo } from "@/app/my-info";
import { Badge } from "@/components/ui/badge";
import { kakaoProfile, requireMember } from "@/lib/gym";
import { fmtPhone } from "@/lib/form";
import { STATUS, STATUS_TONE } from "@/app/admin/members/status";
import { memberSignOut } from "@/app/m/actions";
import { memberHref } from "@/app/m/path";
import { MemberCode } from "./member-code";

// 회원 내 정보 (대표·직원 /admin/me와 같은 틀): 프로필(+ 로그아웃) → 로그인·보안 → 소속(내 체육관) → 내 회원 코드.
// 연결된 체육관이 없으면 로그인 후 여기로 온다 (/m → /m/me)
async function Me({ searchParams }: PageProps<"/m/me">) {
  const { claims, memberships } = await requireMember();
  const { nickname, avatar } = kakaoProfile(claims);
  const phone = fmtPhone(String(claims.phone).replace(/^82/, "0"));

  return (
    <MyInfo name={nickname ?? "회원"} kind="회원" avatar={avatar} detail={`카카오 계정 · ${phone}`} error={<ErrorNote searchParams={searchParams} />} signOut={memberSignOut}>
      <InfoSection title="로그인 · 보안" description="카카오로 로그인합니다. 휴대폰 번호 변경은 아직 지원하지 않습니다.">
        <div className="grid gap-4 sm:grid-cols-2">
          <InfoField label="로그인">카카오 계정</InfoField>
          <InfoField label="휴대폰 번호">{phone}</InfoField>
        </div>
      </InfoSection>

      <InfoSection title="소속" description={memberships.length ? "체육관을 누르면 그 체육관 시간표로 갑니다." : "아직 등록된 체육관이 없습니다."}>
        {memberships.length ? (
          <ul className="grid gap-2">
            {memberships.map((m) => {
              // 홀딩하면 상태가 정지(paused): 회원에게는 홀딩으로 (회원 홈과 같게)
              const hold = m.status === "paused" && m.hold_since;
              return (
                <li key={m.gym_id}>
                  <Link href={memberHref({ gym: m.gym_id, tab: "week", week: null })} className="flex items-center gap-3 rounded-lg border px-3.5 py-3 transition-colors hover:bg-muted/50 pointer-coarse:min-h-11">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{m.gym_name}</p>
                      <p className="truncate text-xs text-muted-foreground">{m.name} 님</p>
                    </div>
                    <Badge variant="secondary" className={STATUS_TONE[m.status]}>{hold ? "홀딩 중" : STATUS[m.status]}</Badge>
                    <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="rounded-lg bg-muted/50 px-3.5 py-3 text-sm leading-normal text-muted-foreground">아래 ‘회원 코드 보기’를 눌러 체육관 데스크에 보여 주면 그 체육관 회원으로 등록됩니다.</p>
        )}
      </InfoSection>

      <InfoSection title="내 회원 코드" description="체육관 데스크에 보여 주면 그 체육관 회원으로 등록됩니다.">
        <MemberCode gyms={memberships.length} />
      </InfoSection>
    </MyInfo>
  );
}

export default function MemberMePage(props: PageProps<"/m/me">) {
  return (
    <Suspense fallback={<Loading />}>
      <Me {...props} />
    </Suspense>
  );
}
