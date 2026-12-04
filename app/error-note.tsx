// Postgres SQLSTATE / Supabase Auth 에러 코드 → 사용자 문구
const MESSAGES: Record<string, string> = {
  "23502": "필수 항목을 입력해 주세요.",
  "23505": "이미 등록되어 있습니다.",
  "23514": "입력값이 올바르지 않습니다.",
  "23503": "연결된 데이터를 찾을 수 없습니다.",
  "22P02": "숫자나 날짜 형식이 올바르지 않습니다.",
  "22007": "날짜 형식이 올바르지 않습니다.",
  "42501": "권한이 없습니다.",
  P0001: "정원이 가득 찼습니다.", // check_class_capacity 트리거
  invalid_credentials: "이메일 또는 비밀번호가 올바르지 않습니다.",
  email_not_confirmed: "이메일 인증을 먼저 완료해 주세요.",
  user_already_exists: "이미 가입된 이메일입니다.",
  weak_password: "비밀번호가 너무 약합니다.",
  over_email_send_rate_limit: "잠시 후 다시 시도해 주세요.",
  check_email: "인증 메일을 보냈습니다. 메일의 링크를 눌러 주세요.",
  bad_link: "인증 링크가 만료되었거나 잘못되었습니다. 이미 인증했다면 로그인해 보세요.",
};

export async function ErrorNote({ searchParams }: { searchParams: Promise<{ error?: string | string[] }> }) {
  const { error } = await searchParams;
  if (!error) return null;
  return (
    <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
      {MESSAGES[String(error)] ?? "처리 중 오류가 발생했습니다."}
    </p>
  );
}
