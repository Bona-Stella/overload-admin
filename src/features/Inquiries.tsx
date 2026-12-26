import { useEffect, useState } from "react";
import {
  api,
  ApiError,
  message,
  formatTime,
  type Inquiry,
  type InquiryItem,
  type InquiryStatus,
  type Page,
} from "../api";
import {
  Badge,
  ErrorLine,
  Empty,
  Pager,
  PageHeading,
  Select,
} from "../components";
const kinds: Record<string, string> = {
  BUG: "버그 신고",
  FEATURE: "기능 건의",
  GENERAL: "일반 문의",
};
const errorLabels: Record<string, string> = {
  title: "오류 내용",
  errorCode: "오류 코드",
  event: "이벤트",
  occurredAt: "발생 시각",
  feature: "기능",
  status: "HTTP 상태",
  releaseId: "릴리스",
  requestId: "요청 번호",
  proxyRequestId: "연결 추적 번호",
  diagnosticId: "진단 번호",
};
export function Inquiries({
  initialStatus,
  detailId,
  navigate,
  returnToList,
}: {
  initialStatus: string;
  detailId: string | null;
  navigate: (path: string) => void;
  returnToList: (path: string) => void;
}) {
  const [filter, setFilter] = useState({
    kind: "",
    status: initialStatus,
    page: 0,
  });
  const [page, setPage] = useState<Page<InquiryItem> | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (detailId) return;
    let active = true;
    setBusy(true);
    api<Page<InquiryItem>>(
      "/inquiries?" +
        new URLSearchParams({
          kind: filter.kind,
          status: filter.status,
          page: String(filter.page),
          size: "20",
        }),
    )
      .then((result) => {
        if (!active) return;
        setPage(result);
        setError("");
      })
      .catch((e) => {
        if (!active) return;
        setPage(null);
        setError(message(e));
      })
      .finally(() => {
        if (active) setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [detailId, filter]);

  if (detailId)
    return (
      <InquiryDetail
        key={detailId}
        id={detailId}
        navigate={navigate}
        close={() => returnToList("/inquiries")}
      />
    );
  return (
    <>
      <PageHeading
        title="문의 관리"
        description="회원이 앱에서 보낸 문의를 확인하고 처리합니다."
      />
      <ErrorLine value={error} />
      <div className="tabs" role="group" aria-label="문의 유형">
        {[["", "전체"], ...Object.entries(kinds)].map(([kind, name]) => (
          <button
            key={kind}
            aria-pressed={filter.kind === kind}
            onClick={() => {
              setPage(null);
              setFilter({ ...filter, kind, page: 0 });
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="panel table-panel">
        <div className="table-heading">
          <h2>문의 목록</h2>
          <span className="result-count">
            {page ? page.total.toLocaleString() + "건" : "—"}
          </span>
          <div className="inquiry-status">
            <Select
              label="상태"
              value={filter.status}
              onChange={(status) => setFilter({ ...filter, status, page: 0 })}
              options={{
                "": "전체",
                OPEN: "미완료",
                RECEIVED: "접수",
                IN_PROGRESS: "처리 중",
                DONE: "완료",
              }}
            />
          </div>
        </div>
        <div className="table-scroll" aria-busy={busy}>
          <table className="responsive-table">
            <thead>
              <tr>
                <th>내용</th>
                <th>유형</th>
                <th>상태</th>
                <th>오류 첨부</th>
                <th>앱 버전</th>
                <th>접수 시각</th>
              </tr>
            </thead>
            <tbody>
              {page?.items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <button
                      className="member-link"
                      onClick={() => navigate("/inquiries/" + item.id)}
                    >
                      <span className="inquiry-excerpt">{item.excerpt}</span>
                    </button>
                  </td>
                  <td data-label="유형">{kinds[item.kind]}</td>
                  <td data-label="상태">
                    <Badge value={item.status} />
                  </td>
                  <td data-label="오류 첨부">
                    {item.hasError ? "있음" : "—"}
                  </td>
                  <td data-label="앱 버전">
                    {item.appVersion ? "v" + item.appVersion : "—"}
                  </td>
                  <td data-label="접수 시각" className="table-date">
                    {formatTime(item.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!page?.items.length && (
          <Empty text={busy ? "조회 중…" : "해당하는 문의가 없습니다."} />
        )}
        {page && (
          <Pager
            page={page}
            change={(next) => setFilter({ ...filter, page: next })}
          />
        )}
      </div>
    </>
  );
}
function InquiryDetail({
  id,
  navigate,
  close,
}: {
  id: string;
  navigate: (path: string) => void;
  close: () => void;
}) {
  const path = "/inquiries/" + id;
  const [inquiry, setInquiry] = useState<Inquiry | null>(null);
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    api<Inquiry>(path)
      .then((result) => {
        if (active) setInquiry(result);
      })
      .catch((e) => {
        if (active) setError(message(e));
      });
    return () => {
      active = false;
    };
  }, [path]);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(message(e));
      // Another operator changed it first: show the current state next to the message.
      if (e instanceof ApiError && e.code === "STATE_CHANGED")
        await api<Inquiry>(path)
          .then(setInquiry)
          .catch(() => {});
    } finally {
      setBusy(false);
    }
  }
  const change = (value: InquiryStatus) =>
    run(async () =>
      setInquiry(
        await api<Inquiry>(path + "/status", "PUT", {
          expected: inquiry?.status,
          value,
        }),
      ),
    );
  return (
    <>
      <PageHeading title="문의 상세" />
      <button className="back" onClick={close}>
        ← 목록으로
      </button>
      <ErrorLine value={error} />
      {!inquiry && !error && <Empty text="조회 중…" />}
      {inquiry && (
        <>
          <div className="panel">
            <div className="panel-head">
              <h2>{kinds[inquiry.kind]}</h2>
              <Badge value={inquiry.status} />
            </div>
            <div className="body-text inquiry-body">{inquiry.body}</div>
            <dl className="details">
              <dt>회원</dt>
              <dd>
                {inquiry.userId}
                <button onClick={() => navigate("/users/" + inquiry.userId)}>
                  회원 보기
                </button>
              </dd>
              <dt>접수 시각</dt>
              <dd>{formatTime(inquiry.createdAt)}</dd>
              <dt>앱 버전</dt>
              <dd>
                {inquiry.appVersion ? "v" + inquiry.appVersion : "—"}
                {inquiry.execution &&
                  (inquiry.execution === "standalone"
                    ? " · 설치 앱"
                    : " · 브라우저")}
              </dd>
              {inquiry.completedAt && (
                <>
                  <dt>완료 시각</dt>
                  <dd>{formatTime(inquiry.completedAt)}</dd>
                </>
              )}
            </dl>
            {inquiry.status === "DONE" && (
              <p className="notice">완료 30일 후 문의 내용이 삭제됩니다.</p>
            )}
            <div className="actions">
              {inquiry.status === "RECEIVED" && (
                <button disabled={busy} onClick={() => change("IN_PROGRESS")}>
                  처리 시작
                </button>
              )}
              {inquiry.status === "DONE" ? (
                <button disabled={busy} onClick={() => change("IN_PROGRESS")}>
                  다시 처리
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => change("DONE")}
                >
                  완료 처리
                </button>
              )}
            </div>
          </div>
          {inquiry.error && (
            <div className="panel">
              <h2>첨부된 오류</h2>
              <dl className="details">
                {Object.entries(errorLabels)
                  .filter(([key]) => inquiry.error?.[key] !== undefined)
                  .flatMap(([key, name]) => [
                    <dt key={key}>{name}</dt>,
                    <dd key={key + "-value"}>
                      {key === "occurredAt"
                        ? formatTime(String(inquiry.error?.[key]))
                        : inquiry.error?.[key]}
                    </dd>,
                  ])}
              </dl>
            </div>
          )}
          <div className="panel">
            <h2>이메일 답변</h2>
            {email ? (
              <>
                <p>{email}</p>
                <p>
                  <a
                    className="link"
                    href={
                      "mailto:" +
                      encodeURIComponent(email) +
                      "?subject=" +
                      encodeURIComponent(
                        "[OVERLOAD] " + kinds[inquiry.kind] + " 답변",
                      )
                    }
                  >
                    메일 쓰기
                  </a>
                </p>
              </>
            ) : (
              <>
                <p className="muted">
                  회원의 이메일 주소를 조회하면 활동 기록에 남습니다.
                </p>
                <div className="actions">
                  <button
                    disabled={busy}
                    onClick={() =>
                      run(async () =>
                        setEmail(
                          (await api<{ email: string }>(path + "/contact"))
                            .email,
                        ),
                      )
                    }
                  >
                    답변 주소 보기
                  </button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}
