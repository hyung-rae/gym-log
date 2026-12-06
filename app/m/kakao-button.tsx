import { SubmitButton } from "@/app/submit-button";
import { signInWithKakao } from "./actions";

// 카카오 로그인 버튼은 카카오 디자인 가이드 색(노랑 바탕·검정 심벌)을 따른다: 브랜드 규칙상 예외 (ui-guidelines 14절)
// 처음이면 가입, 다음부터 로그인이라 문구는 "카카오로 시작하기" 하나 (랜딩 · /m/login)
const KAKAO = { background: "#FEE500", color: "rgba(0,0,0,0.85)" };

export function KakaoButton({ className = "" }: { className?: string }) {
  return (
    <form action={signInWithKakao} className={className}>
      <SubmitButton className="btn w-full disabled:opacity-60" style={KAKAO}>
        <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
          <path fill="currentColor" d="M12 3C6.5 3 2 6.6 2 11c0 2.8 1.9 5.3 4.7 6.7l-1 3.6c-.1.3.3.6.6.4l4.2-2.8c.5.1 1 .1 1.5.1 5.5 0 10-3.6 10-8S17.5 3 12 3z" />
        </svg>
        카카오로 시작하기
      </SubmitButton>
    </form>
  );
}
