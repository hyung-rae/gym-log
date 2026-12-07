"use client";

import { Tip } from "@/app/tip";
import { useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { DIALOG } from "@/app/form-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

// 다음(카카오) 우편번호 서비스: 키 없이 쓰는 무료 스크립트. 처음 열 때 한 번만 불러온다
const SCRIPT = "https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js";
type Postcode = { embed(el: HTMLElement): void };
declare global {
  interface Window {
    daum?: { Postcode: new (o: { oncomplete(d: { roadAddress: string; jibunAddress: string }): void; width: string; height: string }) => Postcode };
  }
}
let loading: Promise<void> | undefined;
function loadPostcode() {
  loading ??= new Promise<void>((resolve, reject) => {
    const s = Object.assign(document.createElement("script"), { src: SCRIPT, async: true, onload: () => resolve(), onerror: reject });
    document.head.append(s);
  }).catch((e) => {
    loading = undefined; // 다음에 다시 시도
    throw e;
  });
  return loading;
}

// 체육관 위치: 도로명 주소는 검색으로만 고르고(name="address"), 상세 주소는 직접 쓴다(name="address_detail")
export function AddressField({ address = "", detail = "" }: { address?: string; detail?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const detailInput = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(address);
  const [failed, setFailed] = useState(false);

  async function open() {
    setFailed(false);
    dialog.current?.showModal();
    try {
      await loadPostcode();
    } catch {
      return setFailed(true);
    }
    if (!box.current || !window.daum) return setFailed(true);
    box.current.replaceChildren();
    new window.daum.Postcode({
      oncomplete: (d) => {
        setValue(d.roadAddress || d.jibunAddress);
        dialog.current?.close();
        detailInput.current?.focus();
      },
      width: "100%",
      height: "100%",
    }).embed(box.current);
  }

  return (
    <div className="label sm:col-span-2">
      위치
      <div className="flex gap-2">
        <Input value={value} readOnly onClick={open} placeholder="주소를 검색해 주세요" aria-label="주소" className="cursor-pointer" />
        {/* readOnly 입력은 required 검사를 건너뛰어서, 값을 싣는 숨은 입력으로 막고 비었으면 검색 창을 연다 (서버 setGymInfo도 한 번 더 막는다) */}
        <input
          name="address"
          value={value}
          onChange={() => {}}
          required
          tabIndex={-1}
          aria-hidden
          className="sr-only"
          onInvalid={(e) => {
            e.preventDefault();
            // 앞 칸(이름·번호)이 먼저 틀렸으면 그 안내를 가리지 않게 둔다
            if (e.currentTarget.form?.querySelector(":invalid") === e.currentTarget) open();
          }}
        />
        <Button type="button" variant="outline" onClick={open} className="shrink-0">
          <Search aria-hidden />
          주소 검색
        </Button>
      </div>
      <Input ref={detailInput} name="address_detail" defaultValue={detail} maxLength={100} autoComplete="address-line2" placeholder="상세 주소 (선택) 예: 3층" aria-label="상세 주소" />
      <dialog
        ref={dialog}
        aria-label="주소 검색"
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        className={`${DIALOG} font-normal`}
      >
        <div className="flex items-center justify-between border-b py-2 pr-2 pl-4">
          <h2 className="text-base font-semibold">주소 검색</h2>
          <Tip label="닫기" inline>
            <Button type="button" variant="ghost" size="icon" onClick={() => dialog.current?.close()} aria-label="닫기">
              <X aria-hidden />
            </Button>
          </Tip>
        </div>
        {failed ? (
          <p className="p-6 text-sm leading-normal text-muted-foreground">주소 검색을 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.</p>
        ) : (
          <div ref={box} className="h-[min(470px,calc(100dvh-8rem))]" />
        )}
      </dialog>
    </div>
  );
}
