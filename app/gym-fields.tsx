import { AddressField } from "@/app/address-field";
import { Input } from "@/components/ui/input";
import { fmtPhone } from "@/lib/form";
import type { GymInfo } from "@/lib/gym-info";

// 체육관 이름 · 대표 번호 · 위치 입력. 가입 ③과 내 정보(/admin/me)가 같이 쓴다. 검사는 서버 readGymForm
export function GymFields({ gym, autoFocus }: { gym?: Partial<GymInfo> | null; autoFocus?: boolean }) {
  return (
    <>
      <label className="label">
        체육관 이름
        <Input name="gym_name" defaultValue={gym?.name} autoComplete="organization" maxLength={50} placeholder="예: 강남 피트니스" autoFocus={autoFocus} required />
      </label>
      <label className="label">
        대표 번호
        <Input name="gym_phone" defaultValue={fmtPhone(gym?.phone ?? null)} type="tel" inputMode="tel" autoComplete="tel" pattern="[0-9 \-]{8,14}" maxLength={14} placeholder="예: 02-123-4567" aria-describedby="phone-hint" required />
        <span id="phone-hint" className="font-normal text-muted-foreground">매장 전화나 대표 휴대폰 번호</span>
      </label>
      <AddressField address={gym?.address} detail={gym?.detail} />
    </>
  );
}
