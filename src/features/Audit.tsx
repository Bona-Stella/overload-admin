import { useEffect, useState } from "react";
import { api, message, formatTime, type Page } from "../api";
import {
  Badge,
  Dialog,
  ErrorLine,
  Empty,
  Pager,
  PageHeading,
  Select,
  reasons,
} from "../components";
const actionLabels: Record<string, string> = {
  ADMIN_ACCESS: "관리자 접근",
  ADMIN_BOOTSTRAP: "최초 관리자 지정",
  ADMIN_LIST: "관리자 목록 조회",
  ADMIN_LOGIN: "관리자 로그인",
  ADMIN_LOGOUT: "관리자 로그아웃",
  AUDIT_READ: "활동 기록 조회",
  DASHBOARD_READ: "대시보드 조회",
  DEMO_RESET: "DEMO 초기화",
  INQUIRY_CONTACT_READ: "문의 답변 주소 조회",
  INQUIRY_DELETE: "문의 삭제",
  INQUIRY_LIST: "문의 목록 조회",
  INQUIRY_LIST_ACCESS: "문의 목록 열람",
  INQUIRY_READ: "문의 상세 조회",
  INQUIRY_STATUS: "문의 상태 변경",
  NOTICE_CREATE: "공지 작성",
  NOTICE_DELETE: "공지 삭제",
  NOTICE_EDIT: "공지 수정",
  NOTICE_LIST: "공지 목록 조회",
  NOTICE_PUBLISH: "공지 게시",
  NOTICE_READ: "공지 상세 조회",
  NOTICE_STOP: "공지 게시 중단",
  OPERATIONS_READ: "운영 상태 조회",
  USER_DELETE: "회원 삭제",
  USER_INVITE: "회원 초대",
  USER_LIST_ACCESS: "회원 목록 열람",
  USER_NICKNAME: "닉네임 수정",
  USER_READ: "회원 상세 조회",
  USER_ROLE: "관리자 권한 변경",
  USER_SEARCH: "회원 검색",
  USER_SESSIONS: "세션 종료",
  USER_STATUS: "이용 상태 변경",
  USER_TIER: "회원 등급 변경",
};

const valueLabels: Record<string, string> = {
  EMAIL_OTP: "이메일 인증번호",
  GOOGLE: "Google",
  BUG: "버그 신고",
  FEATURE: "기능 건의",
  GENERAL: "일반 문의",
  RECEIVED: "접수",
  IN_PROGRESS: "처리 중",
  DONE: "완료",
};

function formatId(id: string | null) {
  return id ? id.slice(0, 8) + "…" + id.slice(-4) : "—";
}

type AuditRow = {
  id: string;
  actorId: string;
  targetId: string | null;
  occurredAt: string;
  clientAddress: string;
  action: string;
  result: string;
  requestId: string;
  reason: string | null;
  beforeValue: string | null;
  afterValue: string | null;
};
export function Audit() {
  const [filters, setFilters] = useState({
    actor: "",
    target: "",
    action: "",
    result: "",
    from: "",
    to: "",
  });
  const [page, setPage] = useState<Page<AuditRow> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [row, setRow] = useState<AuditRow | null>(null);
  function field(k: keyof typeof filters, v: string) {
    setFilters((f) => ({ ...f, [k]: v }));
  }
  async function load(n = 0) {
    setBusy(true);
    try {
      const p = new URLSearchParams({ page: String(n), size: "20" });
      for (const [k, v] of Object.entries(filters))
        if (v) p.set(k, k === "from" || k === "to" ? v + "T00:00:00+09:00" : v);
      setPage(await api<Page<AuditRow>>("/audit-logs?" + p));
      setError("");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  return (
    <>
      <PageHeading
        title="관리자 활동 기록"
        description="관리 작업과 처리 결과를 확인합니다."
      />
      <ErrorLine value={error} />
      <form
        className="panel filters audit-filters"
        onSubmit={(e) => {
          e.preventDefault();
          void load();
        }}
      >
        {(["actor", "target", "action"] as const).map((k, i) => (
          <label className="field" key={k}>
            <span>{["작업자 UUID", "대상 UUID", "행위"][i]}</span>
            <input
              value={filters[k]}
              placeholder={k === "action" ? "예: USER_TIER" : undefined}
              onChange={(e) => field(k, e.target.value)}
            />
          </label>
        ))}
        <Select
          label="결과"
          value={filters.result}
          onChange={(v) => field("result", v)}
          options={{
            "": "전체",
            SUCCESS: "성공",
            FAILED: "실패",
            DENIED: "거부",
            ACCEPTED: "접수",
          }}
        />
        <label className="field">
          <span>시작일 (KST)</span>
          <input
            type="date"
            value={filters.from}
            onChange={(e) => field("from", e.target.value)}
          />
        </label>
        <label className="field">
          <span>종료일 (KST, 미포함)</span>
          <input
            type="date"
            value={filters.to}
            onChange={(e) => field("to", e.target.value)}
          />
        </label>
        <button className="primary" disabled={busy}>
          검색
        </button>
      </form>
      <div className="panel table-panel">
        <div className="table-heading">
          <h2>활동 목록</h2>
          <span className="result-count">
            {page ? page.total.toLocaleString() + "건" : "—"}
          </span>
        </div>
        <div className="table-scroll" aria-busy={busy}>
          <table className="responsive-table audit-table">
            <thead>
              <tr>
                <th>발생 시각</th>
                <th>작업자</th>
                <th>행위</th>
                <th>대상</th>
                <th>결과</th>
                <th className="table-end">상세</th>
              </tr>
            </thead>
            <tbody>
              {page?.items.map((r) => (
                <tr key={r.id}>
                  <td className="table-date">{formatTime(r.occurredAt)}</td>
                  <td
                    data-label="작업자"
                    className="code-cell"
                    title={r.actorId}
                  >
                    {formatId(r.actorId)}
                  </td>
                  <td data-label="행위" title={r.action}>
                    {actionLabels[r.action] || r.action}
                  </td>
                  <td
                    data-label="대상"
                    className="code-cell"
                    title={r.targetId ?? undefined}
                  >
                    {formatId(r.targetId)}
                  </td>
                  <td data-label="결과">
                    <Badge value={r.result} />
                  </td>
                  <td className="table-end">
                    <button className="compact" onClick={() => setRow(r)}>
                      상세
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!page?.items.length && (
          <Empty
            text={busy ? "활동 조회 중…" : "조건에 맞는 활동이 없습니다."}
          />
        )}
        {page && <Pager page={page} change={(n) => void load(n)} />}
      </div>
      {row && (
        <Dialog title="활동 상세" close={() => setRow(null)}>
          <dl className="details">
            <dt>서버 시각</dt>
            <dd>{row.occurredAt}</dd>
            <dt>행위</dt>
            <dd>
              {actionLabels[row.action] || row.action}
              {actionLabels[row.action] && (
                <span className="code-cell muted">{row.action}</span>
              )}
            </dd>
            <dt>결과</dt>
            <dd>{row.result}</dd>
            <dt>작업자</dt>
            <dd>{row.actorId}</dd>
            <dt>대상</dt>
            <dd>{row.targetId || "—"}</dd>
            <dt>접속지</dt>
            <dd>{row.clientAddress || "—"}</dd>
            <dt>요청 ID</dt>
            <dd>{row.requestId}</dd>
            <dt>사유</dt>
            <dd>{row.reason ? reasons[row.reason] || row.reason : "—"}</dd>
            <dt>이전 값</dt>
            <dd>
              {row.beforeValue
                ? valueLabels[row.beforeValue] || row.beforeValue
                : "—"}
            </dd>
            <dt>{row.action === "ADMIN_LOGIN" ? "로그인 방법" : "변경 값"}</dt>
            <dd>
              {row.afterValue
                ? valueLabels[row.afterValue] || row.afterValue
                : "—"}
            </dd>
          </dl>
        </Dialog>
      )}
    </>
  );
}
