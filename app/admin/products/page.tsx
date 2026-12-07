import { Suspense } from "react";
import { PageSkeleton as Loading } from "@/app/skeletons";
import { ErrorNote } from "@/app/error-note";
import { PageHeader } from "@/app/page-header";
import { SubmitButton } from "@/app/submit-button";
import { FormDialog } from "@/app/form-dialog";
import { Hint } from "@/app/hint";
import { MultiSelect } from "@/app/multi-select";
import { Select } from "@/app/select";
import { ViewSwitch } from "@/app/view-switch";
import { InlineName } from "@/app/admin/inline-name";
import { CARD_ACTIONS } from "@/app/admin/people";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireGym } from "@/lib/gym";
import { passTerms } from "@/lib/membership";
import { fmt } from "@/lib/time";
import { createProduct, deleteProduct, renameProduct, setArchived, updateProduct } from "./actions";

const WEEKDAY = ["", "월", "화", "수", "목", "금", "토", "일"];

// 이용권 상품 관리 (owner 전용). 회원 이용권은 여기 상품에서만 발급한다. 어떤 수업에 쓰는지는 수업 쪽에서 고르고,
// 상품을 만들 때 반복 수업을 골라 한꺼번에 연결할 수도 있다 (기획안 #plan-link 2)
async function Products({ searchParams }: PageProps<"/admin/products">) {
  const { supabase, gymId, role } = await requireGym();
  if (role !== "owner")
    return (
      <div className="space-y-4">
        <PageHeader title="이용권 상품" />
        <Card><CardContent className="text-sm text-muted-foreground">체육관 대표만 볼 수 있습니다.</CardContent></Card>
      </div>
    );

  const [{ data: products, error }, { data: upcoming, error: e2 }] = await Promise.all([
    supabase
      .from("pass_products")
      .select("id, name, duration_months, duration_days, total_count, weekly_limit, archived_at, created_at, memberships(count), class_pass_products(count)")
      .eq("gym_id", gymId)
      .order("archived_at", { nullsFirst: true })
      .order("created_at"),
    // 앞으로 회차가 남은 반복 수업 (상품을 만들며 연결할 후보)
    supabase.from("classes").select("series_id, title, instructor, starts_at").eq("gym_id", gymId).not("series_id", "is", null).gte("starts_at", new Date().toISOString()).order("starts_at").limit(1000),
  ]);
  if (error) throw error;
  if (e2) throw e2;
  const series = [...Map.groupBy(upcoming, (c) => c.series_id!).entries()].map(([id, cs]) => {
    const days = [...new Set(cs.map((c) => isoDow(c.starts_at)))].sort();
    return { id, label: `${cs[0].title} · ${days.map((d) => WEEKDAY[d]).join("·")} ${fmt(cs[0].starts_at, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })}${cs[0].instructor ? ` · ${cs[0].instructor}` : ""} (${cs.length}회 남음)` };
  });
  const issued = (p: (typeof products)[number]) => p.memberships[0]?.count ?? 0;
  const classCount = (p: (typeof products)[number]) => p.class_pass_products[0]?.count ?? 0;

  const actions = (p: (typeof products)[number]) => (
    <div className="flex justify-end gap-1">
      <FormDialog label="수정" variant="ghost" title={`‘${p.name}’ 수정`} submitLabel="저장" action={updateProduct.bind(null, p.id)} error={<ErrorNote searchParams={searchParams} />}>
        {issued(p) > 0 && <p className="text-sm text-muted-foreground">이미 발급한 이용권 {issued(p)}건은 그대로입니다. 새로 발급하는 이용권부터 바뀝니다.</p>}
        <TermFields p={p} />
      </FormDialog>
      <form action={setArchived.bind(null, p.id, !p.archived_at)}>
        <SubmitButton variant="ghost">{p.archived_at ? "다시 판매" : "판매 중지"}</SubmitButton>
      </form>
      {/* 발급한 적 있는 상품은 DB도 삭제를 거부한다(23503) */}
      {!issued(p) && (
        <form action={deleteProduct.bind(null, p.id)}>
          <SubmitButton variant="ghost" className="hover:text-destructive" confirm={`‘${p.name}’ 상품을 삭제할까요? 이 상품을 쓰도록 한 수업 연결도 함께 사라집니다.`}>
            삭제
          </SubmitButton>
        </form>
      )}
    </div>
  );
  const state = (p: (typeof products)[number]) =>
    p.archived_at ? <Badge variant="secondary">판매 중지</Badge> : <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">판매 중</Badge>;

  return (
    <div className="space-y-4">
      <PageHeader title="이용권 상품" description="회원 이용권은 여기 상품에서 발급합니다. 어떤 수업에 쓰는지는 수업에서 고릅니다">
        <FormDialog label="상품 추가" title="이용권 상품 추가" submitLabel="추가" action={createProduct} error={<ErrorNote searchParams={searchParams} />}>
          <label className="label">
            이름
            <Input name="name" required maxLength={40} placeholder="예: 그룹 PT 3개월 주 2회" />
          </label>
          <TermFields />
          {series.length > 0 && (
            <div className="label">
              <span className="flex items-center gap-1">
                예약할 수 있는 반복 수업 <Hint label="예약할 수 있는 반복 수업">고른 반복 수업의 앞으로 회차에 이 상품을 연결합니다. 나중에 수업의 ‘이후 모두’ 수정으로도 바꿀 수 있습니다</Hint>
              </span>
              <MultiSelect name="series" aria-label="예약할 수 있는 반복 수업" options={series.map((s) => ({ value: s.id, label: s.label }))} />
            </div>
          )}
        </FormDialog>
      </PageHeader>
      <ErrorNote searchParams={searchParams} />

      {products.length ? (
        <ViewSwitch
          id="products"
          toolbar={<h2 className="font-semibold">상품 {products.length}개</h2>}
          cards={
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((p) => (
                <li key={p.id}>
                  <Card size="sm" className="h-full">
                    <CardContent className="flex h-full flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <InlineName action={renameProduct.bind(null, p.id)} name={p.name} label={p.name} />
                        <span className="ml-auto shrink-0">{state(p)}</span>
                      </div>
                      <p className="text-sm">{passTerms(p)}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">발급 {issued(p)}건 · 쓰는 수업 {classCount(p)}개</p>
                      <div className={`${CARD_ACTIONS} col-start-auto mt-auto`}>{actions(p)}</div>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          }
          table={
            <div className="rounded-xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>이름</TableHead>
                    <TableHead>조건</TableHead>
                    <TableHead className="hidden sm:table-cell">발급 · 쓰는 수업</TableHead>
                    <TableHead>상태</TableHead>
                    <TableHead><span className="sr-only">관리</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="min-w-40"><InlineName action={renameProduct.bind(null, p.id)} name={p.name} label={p.name} /></TableCell>
                      <TableCell className="whitespace-nowrap">{passTerms(p)}</TableCell>
                      <TableCell className="hidden whitespace-nowrap text-muted-foreground tabular-nums sm:table-cell">{issued(p)}건 · {classCount(p)}개</TableCell>
                      <TableCell>{state(p)}</TableCell>
                      <TableCell className="w-0">{actions(p)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          }
        />
      ) : (
        <p className="grid min-h-[50vh] place-items-center px-4 text-center text-sm text-muted-foreground">
          이용권 상품이 없습니다. 오른쪽 위 ‘상품 추가’로 헬스 이용권 · 수업 이용권을 만들어 주세요.
        </p>
      )}
    </div>
  );
}

// 기간 · 횟수 칸 (추가 · 수정 같음)
type Terms = { duration_months: number | null; duration_days: number | null; total_count: number | null; weekly_limit: number | null };
function TermFields({ p }: { p?: Terms }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <label className="label">
          기간
          <Input name="duration" type="number" min={1} max={3650} required defaultValue={p ? (p.duration_months ?? p.duration_days ?? 1) : 1} />
        </label>
        <label className="label">
          단위
          <Select name="unit" defaultValue={p?.duration_days ? "days" : "months"} options={[{ value: "months", label: "개월" }, { value: "days", label: "일" }]} />
        </label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {/* 도움말 버튼이 label 안에 있으면 버튼이 라벨 대상이 되므로 div + aria-label */}
        <div className="label">
          <span className="flex items-center gap-1">
            총 횟수 <Hint label="총 횟수">비우면 제한 없음</Hint>
          </span>
          <Input name="total_count" aria-label="총 횟수" type="number" min={1} max={1000} placeholder="제한 없음" defaultValue={p?.total_count ?? undefined} />
        </div>
        <div className="label">
          <span className="flex items-center gap-1">
            주 횟수 <Hint label="주 횟수">월~일 예약 수. 비우면 제한 없음</Hint>
          </span>
          <Input name="weekly_limit" aria-label="주 횟수" type="number" min={1} max={50} placeholder="제한 없음" defaultValue={p?.weekly_limit ?? undefined} />
        </div>
      </div>
    </>
  );
}

// KST 기준 ISO 요일(1=월 … 7=일)
const isoDow = (iso: string) => ({ 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6, 일: 7 })[fmt(iso, { weekday: "short" })] ?? 0;

export default function ProductsPage(props: PageProps<"/admin/products">) {
  return (
    <Suspense fallback={<Loading />}>
      <Products {...props} />
    </Suspense>
  );
}
