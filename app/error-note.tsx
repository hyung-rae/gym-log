import { Suspense } from "react";

// Postgres SQLSTATE / Supabase Auth 에러 코드 → 사용자 문구
const MESSAGES: Record<string, string> = {
  "23502": "필수 항목을 입력해 주세요.",
  "23505": "이미 등록되어 있습니다.",
  "23514": "입력값이 올바르지 않습니다.",
  "23503": "연결된 데이터를 찾을 수 없습니다.",
  "22P02": "숫자나 날짜 형식이 올바르지 않습니다.",
  "22007": "날짜 형식이 올바르지 않습니다.",
  "22008": "존재하지 않는 날짜입니다.",
  "42501": "권한이 없습니다.",
  STF01: "아이디는 영문 소문자·숫자·_로 4~20자여야 합니다.", // 직원 추가
  STF02: "이미 사용 중인 아이디입니다. 다른 아이디를 정해 주세요.", // 직원 추가 (Gym Log 전체에서 하나)
  CLS01: "정원이 가득 찼습니다.", // check_class_capacity 트리거
  CLS02: "정원을 현재 예약 인원보다 적게 줄일 수 없습니다.", // check_class_capacity_update 트리거
  CLS03: "휴강한 수업은 예약 추가·취소나 참석 체크를 할 수 없습니다.", // check_class_capacity, check_attend_not_canceled, check_unbook_not_canceled 트리거
  CLS04: "예약이 있는 수업은 삭제할 수 없습니다. 휴강으로 처리해 주세요.", // check_class_deletable 트리거
  CLS05: "반복 조건이 올바르지 않습니다. 요일과, 종료일 또는 횟수 중 하나를 확인해 주세요.", // create_class_series 등
  CLS06: "반복 수업은 한 번에 최대 100개까지 만들 수 있습니다. 기간이나 요일을 줄여 주세요.", // create_class_series
  CLS07: "‘이후 수업 모두’ 수정에서는 날짜를 바꿀 수 없습니다. 시각만 바꿀 수 있습니다.", // update_class_series
  CLS08: "반복 수업이 아닙니다. 이 수업만 수정해 주세요.", // update_class_series, set_class_series_canceled
  CLS09: "이미 시작한 수업은 예약하거나 취소할 수 없습니다.", // member_book, member_cancel
  CLS10: "수업은 2주 앞까지만 예약할 수 있습니다.", // member_book
  MEM01: "활성 회원만 출석·예약할 수 있습니다. 회원 상태를 확인해 주세요.", // check_member_active 트리거, member_book
  MEM02: "출석·이용권·예약 기록이 있는 회원은 삭제할 수 없습니다. 상태를 ‘탈퇴’로 바꿔 주세요.", // check_member_deletable 트리거
  MEM03: "유효한 이용권이 없습니다. 데스크에 문의해 주세요.", // 셀프 채널(회원 앱) 이용권 검사
  HLD01: "홀딩 시작일에 유효한 이용권이 없습니다.", // start_hold
  HLD02: "이미 홀딩 중입니다.", // start_hold
  HLD03: "활성 회원만 홀딩할 수 있습니다.", // start_hold
  HLD04: "홀딩 시작일은 오늘이나 지난 날짜여야 합니다.", // start_hold
  HLD05: "홀딩 중이 아닙니다.", // end_hold
  HLD06: "해제일은 홀딩 시작일부터 오늘 사이여야 합니다.", // end_hold
  HLD07: "홀딩 중인 회원은 상태를 바꿀 수 없습니다. 이용권의 ‘홀딩 해제’를 먼저 눌러 주세요.", // guard_hold_status 트리거
  INV01: "초대 코드가 없거나 만료·사용되었습니다. 대표에게 새 코드를 받아 주세요.", // redeem_invite
  INV02: "이미 체육관에 속한 계정입니다.", // redeem_invite
  INV03: "코드를 너무 많이 틀렸습니다. 1시간 뒤에 다시 시도해 주세요.", // redeem_invite
  INV04: "직원 초대 코드입니다. 키오스크 기기에는 ‘키오스크 코드’를 입력해 주세요.", // redeem_invite (익명 기기)
  KSK03: "기기 연결을 시작하지 못했습니다. 잠시 후 다시 시도하거나 대표에게 문의해 주세요.", // /kiosk/setup 익명 로그인 실패
  KSK04: "기기 연결 시도가 너무 많습니다. 1시간 뒤에 다시 시도해 주세요.", // /kiosk/setup 익명 로그인 429
  KSK05: "익명 로그인이 꺼져 있습니다. Supabase에서 Anonymous sign-ins를 켜 주세요.", // /kiosk/setup anonymous_provider_disabled
  KSK07: "연결 코드가 없거나 만료되었습니다. 태블릿 화면에 지금 보이는 코드를 입력해 주세요.", // approve_kiosk
  KSK08: "코드를 너무 많이 틀렸습니다. 1시간 뒤에 다시 시도해 주세요.", // approve_kiosk
  LNK01: "연결 코드가 없거나 만료·사용되었습니다. 데스크에서 새 코드를 받아 주세요.", // redeem_link_code
  LNK02: "이미 연결된 회원입니다.", // redeem_link_code, create_link_code
  LNK03: "코드를 너무 많이 틀렸습니다. 1시간 뒤에 다시 시도해 주세요.", // redeem_link_code
  LNK04: "회원 계정(카카오 로그인)으로만 연결할 수 있습니다. 직원 계정은 연결할 수 없습니다.", // redeem_link_code
  login_failed: "카카오 로그인에 실패했습니다. 다시 시도해 주세요.",
  invalid_credentials: "이메일(아이디) 또는 비밀번호가 올바르지 않습니다.",
  email_not_confirmed: "이메일 인증을 먼저 완료해 주세요.",
  user_already_exists: "이미 가입된 이메일입니다.",
  weak_password: "비밀번호가 너무 약합니다.",
  same_password: "지금 비밀번호와 같습니다. 다른 비밀번호를 정해 주세요.",
  over_email_send_rate_limit: "잠시 후 다시 시도해 주세요.",
  otp_expired: "인증 코드가 틀렸거나 만료되었습니다. 다시 확인하거나 새 코드를 받아 주세요.",
  over_request_rate_limit: "잠시 후 다시 시도해 주세요.",
  email_registered: "이미 가입된 이메일입니다. 비밀번호로 로그인해 주세요.",
  password_mismatch: "비밀번호가 서로 다릅니다. 다시 입력해 주세요.",
  email_address_invalid: "이메일 주소가 올바르지 않습니다.",
  signup_disabled: "지금은 가입을 받지 않습니다.",
  bad_link: "인증 링크가 만료되었거나 잘못되었습니다. 이미 인증했다면 로그인해 보세요.",
};

type Props = { searchParams: Promise<{ error?: string | string[] }> };

// searchParams는 URL마다 다른 값이라 Suspense 밖에서 읽으면 즉시 내비게이션(App Shell 공유)이 깨진다
export function ErrorNote(props: Props) {
  return (
    <Suspense fallback={null}>
      <Note {...props} />
    </Suspense>
  );
}

async function Note({ searchParams }: Props) {
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
      {MESSAGES[String(error)] ?? "처리 중 오류가 발생했습니다."}
    </p>
  );
}
