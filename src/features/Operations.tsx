import { useEffect, useState } from "react";
import { api, message, formatTime, type Operator } from "../api";
import {
  Badge,
  Dialog,
  ErrorLine,
  PageHeading,
  Select,
  reasons,
} from "../components";
declare const __ADMIN_VERSION__: string;
type Health = {
  server: string;
  latestVersion: string;
  minimumSupportedVersion: string;
  postgresVersion: string;
  flywayVersion: string;
  totalUsers: number;
  newUsers: number;
  plusUsers: number;
  openInquiries: number;
  suspended: number;
  publishedNotices: number;
  demo: null | {
    generation: number;
    baselineDate: string;
    seededGeneration: number;
    nextScheduledAt: string;
  };
  manualResetAvailable: boolean;
  worker: null | { checkedAt: string; result: string };
  lastReset: null | {
    requestId: string;
    result: string;
    requestedAt: string;
    completedAt: string | null;
    appliedGeneration: number | null;
  };
};
function HealthPanel({ data }: { data: Health }) {
  return (
    <section className="panel health-panel">
      <div className="panel-head">
        <h2>서비스 상태</h2>
        <Badge value={data.server} />
      </div>
      <dl className="health-grid">
        {[
          ["PWA 최신 버전", "v" + data.latestVersion],
          ["최소 지원 버전", "v" + data.minimumSupportedVersion],
          ["PostgreSQL", data.postgresVersion],
          ["Flyway", "V" + data.flywayVersion],
          ["관리자 빌드", "v" + __ADMIN_VERSION__],
        ].map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
export function Dashboard({
  showOpenInquiries,
}: {
  showOpenInquiries: () => void;
}) {
  const [data, setData] = useState<Health | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    api<Health>("/dashboard")
      .then(setData)
      .catch((e) => setError(message(e)));
  }, []);
  return (
    <>
      <PageHeading title="대시보드" />
      <ErrorLine value={error} />
      <div className="metric-grid">
        {[
          ["전체 회원", data?.totalUsers, "users"],
          ["오늘 신규 가입", data?.newUsers, "add"],
          ["PLUS 회원", data?.plusUsers, "plus"],
          ["이용 정지", data?.suspended, "pause"],
          ["미완료 문의", data?.openInquiries, "inquiries"],
          ["게시 중인 공지", data?.publishedNotices, "notices"],
        ].map(([label, value, icon]) => {
          const content = (
            <>
              <span className={"metric-icon icon-" + icon} aria-hidden />
              <span className="metric-label">{label}</span>
              <strong>
                {typeof value === "number" ? value.toLocaleString() : "—"}
              </strong>
            </>
          );
          return icon === "inquiries" ? (
            <button className="metric" key={label} onClick={showOpenInquiries}>
              {content}
            </button>
          ) : (
            <div className="metric" key={label}>
              {content}
            </div>
          );
        })}
      </div>
      {data && <HealthPanel data={data} />}
    </>
  );
}
export function Operations({ operator }: { operator: Operator }) {
  const [data, setData] = useState<Health | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("OPERATIONS");
  const [confirmed, setConfirmed] = useState(false);
  const [challenge, setChallenge] = useState("");
  const [code, setCode] = useState("");
  const [id, setId] = useState(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  function load() {
    api<Health>("/operations")
      .then(setData)
      .catch((e) => setError(message(e)));
  }
  useEffect(load, []);
  return (
    <>
      <PageHeading
        title="운영 관리"
        description="서비스 버전과 공개 체험 환경을 확인합니다."
      >
        <button onClick={load}>새로고침</button>
      </PageHeading>
      <ErrorLine value={error} />
      {data && (
        <>
          <HealthPanel data={data} />
          <div className="panel">
            <div className="panel-head">
              <h2>DEMO 초기화</h2>
              {data.worker && <Badge value={data.worker.result} />}
            </div>
            <dl className="details">
              <dt>계정 확인</dt>
              <dd>{data.demo ? "존재" : "확인 불가"}</dd>
              <dt>현재 운동 세대</dt>
              <dd>{data.demo?.generation ?? "—"}</dd>
              <dt>최근 성공 기준일</dt>
              <dd>{data.demo?.baselineDate ?? "확인 불가"}</dd>
              <dt>초기화 적용 세대</dt>
              <dd>{data.demo?.seededGeneration ?? "—"}</dd>
              <dt>다음 예정 시각</dt>
              <dd>{formatTime(data.demo?.nextScheduledAt)}</dd>
              <dt>워커 최근 확인</dt>
              <dd>{formatTime(data.worker?.checkedAt)}</dd>
              <dt>최근 수동 요청</dt>
              <dd>
                {data.lastReset ? (
                  <>
                    <Badge value={data.lastReset.result} />{" "}
                    {formatTime(data.lastReset.requestedAt)}
                  </>
                ) : (
                  "없음"
                )}
              </dd>
            </dl>
            {!data.manualResetAvailable && (
              <div className="notice">
                현재 워커의 정상 작동이 확인되지 않았습니다. 기존 승인된 운영
                명령으로 실행할 수 있습니다.
              </div>
            )}
            {operator.role === "SUPER_ADMIN" && (
              <button
                className="section-action"
                disabled={!data.manualResetAvailable}
                onClick={() => {
                  setOpen(true);
                  setConfirmed(false);
                  setId(crypto.randomUUID());
                  setError("");
                }}
              >
                DEMO 수동 초기화
              </button>
            )}
            {open && (
              <Dialog title="DEMO 초기화 요청" close={() => setOpen(false)}>
                <p>
                  현재 검수 환경의 예약 DEMO 계정 · 운동 세대{" "}
                  {data.demo?.generation}
                </p>
                <p className="notice">
                  별도 워커가 요청을 처리합니다. 요청 접수와 실제 완료는 운영
                  상태에서 확인합니다.
                </p>
                <Select
                  label="사유"
                  options={reasons}
                  value={reason}
                  onChange={setReason}
                />
                <label className="field">
                  <span>대상 확인</span>
                  <div>
                    <input
                      type="checkbox"
                      style={{ width: "auto", minHeight: 0 }}
                      checked={confirmed}
                      onChange={(e) => setConfirmed(e.target.checked)}
                    />{" "}
                    DEMO의 운동 데이터를 현재 기준 샘플로 교체합니다.
                  </div>
                </label>
                <div className="reauth">
                  <strong>관리자 본인 재인증</strong>
                  {challenge && (
                    <input
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      maxLength={6}
                      placeholder="인증번호"
                    />
                  )}
                  <button
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        if (!challenge)
                          setChallenge(
                            (
                              await api<{ challengeId: string }>(
                                "/auth/reauth/email/request",
                                "POST",
                                {},
                              )
                            ).challengeId,
                          );
                        else {
                          await api("/auth/reauth/email/verify", "POST", {
                            challengeId: challenge,
                            code,
                          });
                          setChallenge("");
                          setCode("");
                        }
                      } catch (e) {
                        setError(message(e));
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    {challenge ? "인증 확인" : "인증번호 요청"}
                  </button>
                </div>
                <ErrorLine value={error} />
                <button
                  className="primary"
                  disabled={!confirmed || busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await api("/operations/demo/reset", "POST", {
                        requestId: id,
                        expectedGeneration: data.demo?.generation,
                        reason,
                      });
                      setOpen(false);
                      load();
                    } catch (e) {
                      setError(message(e));
                    } finally {
                      setBusy(false);
                    }
                  }}
                >
                  초기화 요청
                </button>
              </Dialog>
            )}
          </div>
        </>
      )}
    </>
  );
}
