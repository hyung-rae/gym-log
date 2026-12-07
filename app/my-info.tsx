import type { ReactNode } from "react";
import { Avatar } from "@/app/avatar";
import { PageHeader } from "@/app/page-header";
import { SubmitButton } from "@/app/submit-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

// 내 정보 (계정 구조 #shell): 대표·직원(/admin/me)과 회원(/m/me)이 같은 순서·같은 카드로 쓴다.
// 프로필(+ 로그아웃) → 섹션들(로그인·보안 → 소속 → 계정별 추가).
// 대표·직원 틀은 본문이 넓어(max-w-6xl) 회원 틀(max-w-3xl)과 같은 가운데 한 열로 맞춘다
export function MyInfo({
  avatar,
  name,
  kind,
  detail,
  error,
  signOut,
  children,
}: {
  avatar?: string;
  name: string;
  kind: string; // 대표 · 직원 · 회원
  detail: ReactNode; // 로그인 수단 한 줄 (이메일 · 아이디 · 카카오)
  error?: ReactNode;
  signOut: () => Promise<void>;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-3xl">
      <div className="max-w-2xl space-y-4">
        <PageHeader title="내 정보" />
        {error}
        <Card>
          <CardContent className="flex flex-row items-center gap-4">
            <Avatar src={avatar} name={name} className="size-14 bg-accent text-lg text-accent-foreground" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="flex items-center gap-2">
                <span className="truncate text-lg font-semibold">{name}</span>
                <Badge variant="secondary">{kind}</Badge>
              </p>
              <p className="truncate text-sm text-muted-foreground tabular-nums">{detail}</p>
            </div>
            <form action={signOut} className="shrink-0">
              <SubmitButton variant="outline" size="sm">
                로그아웃
              </SubmitButton>
            </form>
          </CardContent>
        </Card>
        {children}
      </div>
    </div>
  );
}

// 내 정보의 한 묶음 (로그인·보안, 체육관, 내 회원 코드 …). action = 제목 줄 오른쪽 버튼
export function InfoSection({ title, description, action, children }: { title: string; description?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

// 섹션 안 읽기 전용 칸: 입력 폼과 같은 모양(라벨 위, 값은 칸 안)으로 두되 bg-muted로 고칠 수 없음을 보인다. 구분선 없이 grid로 쌓는다
export function InfoField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-2 text-sm">
      <span className="leading-none font-medium">{label}</span>
      <span className="flex min-h-9 min-w-0 items-center rounded-md bg-muted px-2.5 py-1.5 break-all tabular-nums">{children}</span>
    </div>
  );
}
