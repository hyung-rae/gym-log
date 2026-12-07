import { Suspense } from "react";
import { PageSkeleton as Loading } from "@/app/skeletons";
import { ErrorNote } from "@/app/error-note";
import { PageHeader } from "@/app/page-header";
import { FormDialog } from "@/app/form-dialog";
import { Hint } from "@/app/hint";
import { MoreMenu } from "@/app/more-menu";
import { MultiSelect } from "@/app/multi-select";
import { ViewSwitch } from "@/app/view-switch";
import { InlineName } from "@/app/admin/inline-name";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireGym } from "@/lib/gym";
import { passTerms } from "@/lib/membership";
import { icon, paths } from "@/app/icons";
import { CARD_LIST, ItemCard } from "@/app/admin/item-card";
import { fmt } from "@/lib/time";
import { createProduct, deleteProduct, renameProduct, setArchived, updateProduct } from "./actions";
import { TermFields } from "./term-fields";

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
      .select("id, name, duration_months, duration_days, total_count, archived_at, created_at, memberships(count), class_pass_products(count)")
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

  // 판매 상태는 배지, 바꾸기(판매 중지 · 다시 판매)와 수정 · 삭제는 "⋯" 메뉴. 수정 팝업은 메뉴가 보내는 이벤트로 열린다
  const sale = (p: (typeof products)[number]) =>
    p.archived_at ? <Badge variant="secondary">판매 중지</Badge> : <Badge variant="secondary" className="bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">판매 중</Badge>;
  const usedBy = (p: (typeof products)[number]) => (classCount(p) ? `수업 ${classCount(p)}개에서 사용` : "연결된 수업 없음");
  const menu = (p: (typeof products)[number]) => (
    <>
      <MoreMenu
        label={p.name}
        items={[
          { label: "수정", event: `product-edit:${p.id}` },
          // 판매 중지: 새로 발급만 막는다. 이미 준 이용권 · 수업 연결은 그대로
          { label: p.archived_at ? "다시 판매" : "판매 중지", action: setArchived.bind(null, p.id, !p.archived_at) },
          // 발급한 적 있는 상품은 DB도 삭제를 거부한다(23503): 메뉴에 두지 않는다
          ...(issued(p) ? [] : [{ label: "삭제", action: deleteProduct.bind(null, p.id), confirm: `‘${p.name}’ 상품을 삭제할까요? 이 상품을 쓰도록 한 수업 연결도 함께 사라집니다.`, danger: true }]),
        ]}
      />
      <FormDialog label="수정" openEvent={`product-edit:${p.id}`} title={`‘${p.name}’ 수정`} submitLabel="저장" action={updateProduct.bind(null, p.id)} error={<ErrorNote searchParams={searchParams} />}>
        {issued(p) > 0 && <p className="text-sm text-muted-foreground">이미 발급한 이용권 {issued(p)}건은 그대로입니다. 새로 발급하는 이용권부터 바뀝니다.</p>}
        <TermFields p={p} />
      </FormDialog>
    </>
  );

  // 카드(ItemCard): 티켓 + 이름 · 조건 + 판매 배지 + ⋯ / 쓰는 수업. 판매 중지 상품은 아래에 따로 모으고 바탕을 흐리게
  const cardList = (list: typeof products) => (
    <ul className={CARD_LIST}>
      {list.map((p) => (
        <li key={p.id}>
          <ItemCard
            avatar={icon(paths.pass, "size-5")}
            title={<InlineName action={renameProduct.bind(null, p.id)} name={p.name} label={p.name} />}
            subtitle={passTerms(p)}
            status={sale(p)}
            menu={menu(p)}
            muted={!!p.archived_at}
          >
            <span>{usedBy(p)}</span>
          </ItemCard>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="space-y-4">
      <PageHeader title="이용권 상품" description="회원 이용권은 여기 상품에서 발급합니다. 어떤 수업에 쓰는지는 수업에서 고릅니다">
        <FormDialog label="상품 추가" title="이용권 상품 추가" submitLabel="추가" action={createProduct} error={<ErrorNote searchParams={searchParams} />}>
          <label className="label">
            이름
            <Input name="name" required maxLength={40} placeholder="예: 그룹 PT 3개월" />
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
            <div className="space-y-3">
              {cardList(products.filter((p) => !p.archived_at))}
              {products.some((p) => p.archived_at) && (
                <>
                  <h3 className="pt-2 text-sm font-medium text-muted-foreground">판매 중지 {products.filter((p) => p.archived_at).length}개</h3>
                  {cardList(products.filter((p) => p.archived_at))}
                </>
              )}
            </div>
          }
          table={
            <div className="rounded-xl border bg-card">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>이름</TableHead>
                    <TableHead>조건</TableHead>
                    <TableHead className="hidden sm:table-cell">쓰는 수업</TableHead>
                    <TableHead>상태</TableHead>
                    <TableHead><span className="sr-only">관리</span></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((p) => (
                    <TableRow key={p.id} className={p.archived_at ? "bg-muted/60 text-muted-foreground" : undefined}>
                      <TableCell className="min-w-40"><InlineName action={renameProduct.bind(null, p.id)} name={p.name} label={p.name} /></TableCell>
                      <TableCell className="whitespace-nowrap text-muted-foreground tabular-nums">{passTerms(p)}</TableCell>
                      <TableCell className="hidden whitespace-nowrap text-muted-foreground tabular-nums sm:table-cell">{usedBy(p)}</TableCell>
                      <TableCell>{sale(p)}</TableCell>
                      <TableCell className="w-0">{menu(p)}</TableCell>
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

// KST 기준 ISO 요일(1=월 … 7=일)
const isoDow = (iso: string) => ({ 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6, 일: 7 })[fmt(iso, { weekday: "short" })] ?? 0;

export default function ProductsPage(props: PageProps<"/admin/products">) {
  return (
    <Suspense fallback={<Loading />}>
      <Products {...props} />
    </Suspense>
  );
}
