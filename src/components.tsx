import { useEffect, useRef, type ReactNode } from "react";
import { roleText, type Page } from "./api";
export const reasons: Record<string, string> = {
  ACCOUNT_SUPPORT: "회원 지원",
  ACCESS_APPROVAL: "이용 권한 승인",
  OPERATIONS: "운영 업무",
  POLICY_VIOLATION: "정책 위반",
  USER_REQUEST: "회원 요청",
  CORRECTION: "정보 정정",
};
const states: Record<string, string> = {
  UP: "정상",
  SUCCESS: "성공",
  FAILED: "실패",
  DENIED: "거부",
  ACCEPTED: "접수",
  PENDING: "대기",
  STALE: "만료",
  NORMAL: "일반",
  IMPORTANT: "중요",
  ACTIVE: "정상",
  SUSPENDED: "이용 정지",
  DRAFT: "초안",
  SCHEDULED: "게시 예정",
  PUBLISHED: "게시 중",
  STOPPED: "게시 중단",
  RECEIVED: "접수",
  IN_PROGRESS: "처리 중",
  DONE: "완료",
};
export function PageHeading({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <div className="page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  );
}

export function Badge({ value }: { value: string }) {
  return (
    <span className={"badge " + value.toLowerCase()}>
      {states[value] || (roleText as Record<string, string>)[value] || value}
    </span>
  );
}
export function Select({
  value,
  onChange,
  options,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  options: Record<string, string>;
  label: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {Object.entries(options).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Dialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className="dialog"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section>
        <div className="panel-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={close} aria-label="닫기">
            ×
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}
export function ErrorLine({ value }: { value: string }) {
  return value ? (
    <div role="alert" className="error">
      {value}
    </div>
  ) : null;
}
export function Empty({
  text = "조회된 데이터가 없습니다.",
}: {
  text?: string;
}) {
  return <div className="empty">{text}</div>;
}
export function Pager({
  page,
  change,
}: {
  page: Page<unknown>;
  change: (n: number) => void;
}) {
  return (
    <div className="pager">
      <span>
        {page.page + 1} / {Math.max(1, Math.ceil(page.total / page.size))}{" "}
        페이지
      </span>
      <button disabled={page.page === 0} onClick={() => change(page.page - 1)}>
        이전
      </button>
      <button
        disabled={(page.page + 1) * page.size >= page.total}
        onClick={() => change(page.page + 1)}
      >
        다음
      </button>
    </div>
  );
}
