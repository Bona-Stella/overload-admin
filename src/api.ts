type Csrf = { headerName: string; token: string };
let csrf: Csrf | undefined;
const prefix = "/api/v1/admin";
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}
export function clearAuth() {
  csrf = undefined;
}
export async function api<T>(
  path: string,
  method = "GET",
  body?: unknown,
): Promise<T> {
  if (method !== "GET" && !csrf) csrf = await api<Csrf>("/auth/csrf");
  const headers: Record<string, string> = { Accept: "application/json" };
  if (method !== "GET" && csrf) headers[csrf.headerName] = csrf.token;
  if (body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(prefix + path, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  if (!res.ok) {
    let code = "REQUEST_FAILED";
    try {
      code = (await res.json()).code || code;
    } catch {
      /* HTTP status remains authoritative */
    }
    if (code === "CSRF_INVALID" || res.status === 401) clearAuth();
    if (res.status === 401 && !path.startsWith("/auth/"))
      window.dispatchEvent(new Event("admin-session-expired"));
    throw new ApiError(res.status, code);
  }
  if (path.endsWith("/verify") || path.endsWith("/logout")) clearAuth();
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}
export function message(error: unknown) {
  if (error instanceof ApiError)
    return (
      (
        {
          AUTHENTICATION_REQUIRED: "로그인이 필요합니다.",
          ACCESS_DENIED: "관리 권한이 없거나 변경되었습니다.",
          CSRF_INVALID: "보안 확인이 만료되었습니다. 다시 시도해 주세요.",
          STATE_CHANGED:
            "최신 상태가 변경되었습니다. 다시 조회 후 확인해 주세요.",
          LAST_SUPER_ADMIN: "마지막 활성 최고 관리자는 변경할 수 없습니다.",
          RECENT_REAUTHENTICATION_REQUIRED:
            "관리자 본인의 최근 이메일 인증이 필요합니다.",
          REAUTH_EMAIL_REQUIRED: "대표 이메일을 등록해야 합니다.",
          OTP_INVALID: "인증번호를 확인해 주세요.",
          OTP_RATE_LIMITED:
            "인증 요청이 많습니다. 잠시 후 다시 시도해 주세요.",
          OTP_UNAVAILABLE:
            "인증번호를 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.",
          ALREADY_REGISTERED: "이미 가입한 이메일입니다.",
          INVITATION_LIMIT: "초대 발송 제한에 도달했습니다.",
          INVITATION_UNCONFIRMED:
            "발송 결과 미확인. 같은 요청으로 상태를 확인하세요.",
          INVITATION_UNAVAILABLE: "가입 안내 발송 설정을 확인해 주세요.",
          INVALID_REQUEST: "입력값을 확인해 주세요.",
          NOT_FOUND: "대상을 찾을 수 없습니다. 이미 삭제되었을 수 있습니다.",
          CONTACT_UNAVAILABLE: "답변할 수 있는 이메일이 없는 계정입니다.",
        } as Record<string, string>
      )[error.code] || `요청 실패 (${error.status} · ${error.code})`
    );
  return "요청 결과를 확인하지 못했습니다. 연결 상태를 확인해 주세요.";
}
export type Role = "USER" | "ADMIN" | "SUPER_ADMIN";
export type Operator = { id: string; role: Role };
export type User = {
  id: string;
  nickname: string | null;
  maskedEmail: string | null;
  hasContact: boolean;
  tier: string;
  role: Role;
  suspended: boolean;
  recoveryLocked: boolean;
  version: number;
  generation: number;
  createdAt: string;
  sessionCount: number;
  lastAuthenticatedAt: string | null;
  providers: string;
};
export type Page<T> = { items: T[]; total: number; page: number; size: number };
export type Notice = {
  id: string;
  key: string;
  title: string;
  body: string;
  type: string;
  importance: string;
  status: string;
  revision: number;
  updatedAt: string;
  publishedAt: string | null;
  effectiveOn: string | null;
  termsVersion: string | null;
  privacyVersion: string | null;
  everPublished: boolean;
};
export type InquiryStatus = "RECEIVED" | "IN_PROGRESS" | "DONE";
export type InquiryItem = {
  id: string;
  userId: string;
  kind: string;
  excerpt: string;
  hasError: boolean;
  appVersion: string | null;
  status: InquiryStatus;
  createdAt: string;
};
export type Inquiry = {
  id: string;
  userId: string;
  kind: string;
  body: string;
  appVersion: string | null;
  execution: string | null;
  error: Record<string, string | number> | null;
  status: InquiryStatus;
  createdAt: string;
  completedAt: string | null;
};
export const roleText = {
  USER: "일반 회원",
  ADMIN: "관리자",
  SUPER_ADMIN: "최고 관리자",
};
export const formatTime = (
  value: string | null | undefined,
  timeStyle: "short" | "medium" = "short",
) =>
  value
    ? new Intl.DateTimeFormat("ko-KR", {
        dateStyle: "medium",
        timeStyle,
        timeZone: "Asia/Seoul",
      }).format(new Date(value))
    : "확인 불가";
