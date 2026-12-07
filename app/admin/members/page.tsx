import { DatePicker } from "@/app/date-picker";
import { Select } from "@/app/select";
import { Suspense } from "react";
import { PageSkeleton as Loading } from "@/app/skeletons";
import Link from "next/link";
import { ErrorNote } from "@/app/error-note";
import { Hint } from "@/app/hint";
import { FormDialog } from "@/app/form-dialog";
import { SelectAll, SelectCheck, ViewSwitch } from "@/app/view-switch";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { fmtPhone, memberFilter, searchTerm } from "@/lib/form";
import { requireGym } from "@/lib/gym";
import { addMemberByCode, deleteMembers } from "./actions";
import { MemberCodeCheck } from "./member-code-check";
import { PageHeader } from "@/app/page-header";
import { addDays, fmt, kstDay } from "@/lib/time";
import { passState, SOON_DAYS, type Pass } from "@/lib/membership";
import { GENDER, PASS_TONE, passLabel, STATUS, STATUS_TONE } from "./status";

// 목록 필터·정렬 (회원 PRD L-2·L-3). URL 값은 이 목록에 있을 때만 쓴다
const FILTERS = {
  all: "전체",
  using: "이용 중",
  soon: `${SOON_DAYS}일 내 만료`,
  nopass: "이용권 없음·만료",
  idle: "30일 미방문",
  paused: "정지",
  left: "탈퇴",
} as const;
const SORTS = { name: "이름순", ends: "이용 종료일 빠른 순", visit: "오래 안 온 순" } as const;
type Filter = keyof typeof FILTERS;
type Sort = keyof typeof SORTS;
const pick = <T extends string>(v: unknown, keys: Record<T, string>, fallback: T) =>
  typeof v === "string" && v in keys ? (v as T) : fallback;

async function MemberList({ searchParams }: PageProps<"/admin/members">) {
  const { supabase, gymId, canWrite } = await requireGym();
  const sp = await searchParams;
  const term = searchTerm(sp.q);
  const filter = pick<Filter>(sp.filter, FILTERS, "all");
  const sort = pick<Sort>(sp.sort, SORTS, "name");
  const today = kstDay();

  const LIMIT = 200;
  let query = supabase
    .from("member_overview")
    .select("id, name, phone, status, last_visit_at, passes")
    .eq("gym_id", gymId)
    .limit(LIMIT);
  if (term) query = query.or(memberFilter(term));
  // 탈퇴 회원은 "탈퇴" 탭에서만 본다
  if (filter === "left") query = query.eq("status", "inactive");
  else if (filter === "paused") query = query.eq("status", "paused");
  else query = query.neq("status", "inactive");
  if (filter === "using") query = query.eq("has_valid_pass", true);
  if (filter === "soon") query = query.eq("has_valid_pass", true).lte("pass_ends_on", addDays(today, SOON_DAYS));
  if (filter === "nopass") query = query.eq("has_valid_pass", false);
  if (filter === "idle") query = query.eq("status", "active").eq("no_visit_30d", true);
  if (sort === "ends") query = query.order("pass_ends_on", { ascending: true, nullsFirst: false });
  if (sort === "visit") query = query.order("last_visit_at", { ascending: true, nullsFirst: true });
  const { data: members, error } = await query.order("name");
  if (error) throw error;
  // 출석·이용권 기록이 있으면 삭제 불가(DB MEM02). 예약만 있는 회원은 여기서 모르니 DB가 거부한다
  const locked = (m: (typeof members)[number]) => (!!(m.passes as Pass[]).length || !!m.last_visit_at) && "기록이 있어 삭제할 수 없습니다";

  // 필터 탭·정렬을 바꿔도 다른 조건은 유지
  const href = (next: { filter?: Filter; sort?: Sort }) => {
    const p = new URLSearchParams();
    if (term) p.set("q", term);
    const f = next.filter ?? filter;
    const so = next.sort ?? sort;
    if (f !== "all") p.set("filter", f);
    if (so !== "name") p.set("sort", so);
    return p.size ? `/admin/members?${p}` : "/admin/members";
  };

  return (
    <div className="space-y-4">
      <PageHeader title="회원" description={term || filter !== "all" ? `${term ? `‘${term}’ ` : ""}${FILTERS[filter]} ${members.length}명` : undefined}>
        {canWrite && (
        <FormDialog label="회원 추가" title="회원 추가" action={addMemberByCode} submitLabel="추가" openParam="new" error={<ErrorNote searchParams={searchParams} />}>
          <MemberCodeCheck />
          <div className="label">
            <span className="flex items-center gap-1">
              이름 <Hint label="이름">실명. 회원 코드를 넣으면 카카오 이름이 채워지니 실명과 다르면 고쳐 주세요. 휴대폰 번호는 회원이 앱에 입력한 번호가 들어갑니다.</Hint>
            </span>
            <Input name="name" aria-label="이름" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="label">
              생년월일
              <DatePicker name="birth_date" min="1900-01-01" max={today} placeholder="선택 안 함" />
            </label>
            <label className="label">
              성별
              <Select name="gender" options={[{ value: "", label: "선택 안 함" }, ...Object.entries(GENDER).map(([value, label]) => ({ value, label }))]} />
            </label>
          </div>
          <label className="label">
            메모
            <Textarea name="memo" rows={3} />
          </label>
        </FormDialog>
        )}
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      <form className="flex flex-wrap gap-2">
        {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
        <Input className="min-w-0 flex-1" name="q" defaultValue={term} placeholder="이름 또는 전화번호 검색" aria-label="회원 검색" />
        <Select name="sort" defaultValue={sort} aria-label="정렬" className="w-auto" options={Object.entries(SORTS).map(([value, label]) => ({ value, label }))} />
        <Button variant="outline" className="shrink-0">검색</Button>
      </form>

      <ViewSwitch
        id="members"
        select={canWrite ? { ids: members.filter((m) => !locked(m)).map((m) => m.id), action: deleteMembers, noun: "회원", unit: "명" } : undefined}
        toolbar={
          <nav aria-label="회원 필터" className="flex gap-1.5 overflow-x-auto">
            {(Object.keys(FILTERS) as Filter[]).map((f) => (
              <Button key={f} asChild variant={f === filter ? "outline" : "ghost"} className="shrink-0">
                <Link href={href({ filter: f })} aria-current={f === filter ? "page" : undefined}>
                  {FILTERS[f]}
                </Link>
              </Button>
            ))}
          </nav>
        }
        cards={
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {members.map((m) => {
              const pass = passState(m.passes as Pass[], today);
              return (
                <li key={m.id}>
                  <Card size="sm" className="relative transition-colors hover:bg-muted/50 has-checked:ring-2 has-checked:ring-primary">
                    <CardContent className="gap-4">
                  <div className="flex items-start gap-3">
                    <SelectCheck id={m.id} label={m.name} locked={locked(m)} />
                    <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-accent text-sm font-bold text-accent-foreground">
                      {m.name[0]}
                    </span>
                    <div className="min-w-0 flex-1">
                      <Link href={`/admin/members/${m.id}`} className="row-link block truncate">{m.name}</Link>
                      <div className="truncate text-xs text-muted-foreground tabular-nums">{fmtPhone(m.phone) || "전화번호 없음"}</div>
                    </div>
                    <Badge variant="secondary" className={STATUS_TONE[m.status as keyof typeof STATUS_TONE]}>{STATUS[m.status as keyof typeof STATUS]}</Badge>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <Badge variant="secondary" className={PASS_TONE[pass.state]}>{passLabel(pass)}</Badge>
                    <span className="truncate tabular-nums">{m.last_visit_at ? `${fmt(m.last_visit_at, { dateStyle: "medium" })} 방문` : "방문 없음"}</span>
                  </div>
                    </CardContent>
                  </Card>
                </li>
              );
            })}
          </ul>
        }
        table={
          <div className="rounded-xl border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  {canWrite && <TableHead className="w-0"><SelectAll /></TableHead>}
                  <TableHead>이름</TableHead>
                  <TableHead className="hidden sm:table-cell">전화번호</TableHead>
                  <TableHead>상태</TableHead>
                  <TableHead>이용권</TableHead>
                  <TableHead className="hidden sm:table-cell">마지막 방문</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((m) => {
                  const pass = passState(m.passes as Pass[], today);
                  return (
                    <TableRow key={m.id} className="relative has-checked:bg-muted">
                      {canWrite && <TableCell><SelectCheck id={m.id} label={m.name} locked={locked(m)} /></TableCell>}
                      <TableCell>
                        <Link href={`/admin/members/${m.id}`} className="row-link">{m.name}</Link>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">{fmtPhone(m.phone)}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className={STATUS_TONE[m.status as keyof typeof STATUS_TONE]}>{STATUS[m.status as keyof typeof STATUS]}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary" className={PASS_TONE[pass.state]}>{passLabel(pass)}</Badge>
                      </TableCell>
                      <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">
                        {m.last_visit_at ? fmt(m.last_visit_at, { dateStyle: "medium" }) : "방문 없음"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        }
      />
      {!members.length && (
        <p className="grid min-h-[50vh] place-items-center px-4 text-center text-sm text-muted-foreground">
          {term || filter !== "all" ? (
            <>
              조건에 맞는 회원이 없습니다.{" "}
              <Link href="/admin/members" className="font-medium underline underline-offset-4">전체 보기</Link>
            </>
          ) : (
            "아직 회원이 없습니다. 회원 앱 ‘내 정보’의 회원 코드를 받아 오른쪽 위 ‘회원 추가’로 추가하세요."
          )}
        </p>
      )}
      {members.length === LIMIT && (
        <p className="text-center text-xs text-muted-foreground">{LIMIT}명까지만 표시합니다. 검색으로 좁혀 주세요.</p>
      )}
    </div>
  );
}

// URL 데이터(params/searchParams)를 Suspense 안에서 읽어야 즉시 내비게이션 셸을 링크끼리 공유한다
export default function MembersPage(props: PageProps<"/admin/members">) {
  return (
    <Suspense fallback={<Loading />}>
      <MemberList {...props} />
    </Suspense>
  );
}
