import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  api,
  ApiError,
  message,
  formatTime,
  roleText,
  type Operator,
  type User,
  type Page,
} from "../api";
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
export function Members({
  operator,
  managers,
  detailId,
  navigate,
  returnToList,
}: {
  operator: Operator;
  managers: boolean;
  detailId: string | null;
  navigate: (path: string, replace?: boolean) => void;
  returnToList: (path: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [tier, setTier] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [sort, setSort] = useState("DESC");
  const [only, setOnly] = useState(managers);
  const [page, setPage] = useState<Page<User> | null>(null);
  const [selected, setSelected] = useState<User | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState(false);
  const [quick, setQuick] = useState<{
    user: User;
    kind: "status" | "delete";
    statusTarget?: "ACTIVE" | "SUSPENDED";
  } | null>(null);
  const [feedback, setFeedback] = useState("");
  const listPath = managers ? "/admins" : "/users";
  const loadSequence = useRef(0);
  const activeFilters = useRef({
    query,
    tier,
    role,
    status,
    sort,
    operatorsOnly: only,
  });
  async function load(
    n = 0,
    filters = { query, tier, role, status, sort, operatorsOnly: only },
  ) {
    activeFilters.current = filters;
    const sequence = ++loadSequence.current;
    setBusy(true);
    setError("");
    try {
      const result = await api<Page<User>>("/users/search", "POST", {
        ...filters,
        page: n,
        size: 20,
      });
      if (sequence === loadSequence.current) setPage(result);
    } catch (e) {
      if (sequence === loadSequence.current) setError(message(e));
    } finally {
      if (sequence === loadSequence.current) setBusy(false);
    }
  }
  useEffect(() => {
    void load();
  }, [only]);
  useEffect(() => {
    setQuick(null);
    setInvite(false);
    if (!detailId) {
      setSelected(null);
      return;
    }
    let active = true;
    setError("");
    api<User>("/users/" + detailId)
      .then((user) => {
        if (active) setSelected(user);
      })
      .catch((e) => {
        if (active) setError(message(e));
      });
    return () => {
      active = false;
    };
  }, [detailId]);

  function refreshMember(user: User) {
    setPage(
      (previous) =>
        previous && {
          ...previous,
          items: previous.items.map((item) =>
            item.id === user.id ? user : item,
          ),
        },
    );
    setQuick(null);
    void load(page?.page, activeFilters.current);
  }

  function removeMember(id: string) {
    setQuick(null);
    const nextPage =
      page && page.items.length === 1 ? Math.max(0, page.page - 1) : page?.page;
    setPage(
      (previous) =>
        previous && {
          ...previous,
          items: previous.items.filter((item) => item.id !== id),
          total: Math.max(0, previous.total - 1),
        },
    );
    void load(nextPage, activeFilters.current);
  }
  return (
    <>
      {detailId && selected?.id === detailId ? (
        <UserDetail
          key={selected.id}
          user={selected}
          operator={operator}
          onBack={() => {
            returnToList(listPath);
          }}
          onUpdate={(user) => {
            setSelected(user);
            refreshMember(user);
          }}
          onDeleted={() => {
            removeMember(selected.id);
            if (location.pathname === listPath + "/" + selected.id)
              returnToList(listPath);
          }}
        />
      ) : (
        <>
          <PageHeading
            title={managers ? "관리자 관리" : "회원 관리"}
            description={
              managers
                ? "운영 계정과 관리자 권한을 관리합니다."
                : "회원의 등급과 계정 상태를 관리합니다."
            }
          >
            {managers ? (
              <button className="primary" onClick={() => setOnly(!only)}>
                {only ? "기존 회원 검색" : "관리자 목록"}
              </button>
            ) : (
              <button className="primary" onClick={() => setInvite(true)}>
                ＋ 회원 생성
              </button>
            )}
          </PageHeading>
          <ErrorLine value={error} />
          <form
            className="panel filters members-filters"
            onSubmit={(e) => {
              e.preventDefault();
              void load();
            }}
          >
            <label className="field search">
              <span>회원 검색</span>
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="이메일 또는 UUID"
              />
            </label>
            <Select
              label="서비스 등급"
              value={tier}
              onChange={setTier}
              options={{ "": "전체", FREE: "FREE", PLUS: "PLUS", TEST: "TEST" }}
            />
            <Select
              label="권한"
              value={role}
              onChange={setRole}
              options={
                operator.role === "SUPER_ADMIN"
                  ? { "": "전체", ...roleText }
                  : { "": "전체", USER: "일반 회원" }
              }
            />
            <Select
              label="이용 상태"
              value={status}
              onChange={setStatus}
              options={{ "": "전체", ACTIVE: "정상", SUSPENDED: "정지" }}
            />
            <Select
              label="가입일"
              value={sort}
              onChange={setSort}
              options={{ DESC: "최신순", ASC: "오래된순" }}
            />
            <button className="primary" disabled={busy}>
              검색
            </button>
          </form>
          <div className="panel table-panel">
            <div className="table-heading">
              <h2>{managers && only ? "관리자 목록" : "회원 목록"}</h2>
              <span className="result-count">
                {page ? page.total.toLocaleString() + "명" : "—"}
              </span>
              <span className="table-feedback" role="status">
                {feedback}
              </span>
            </div>
            <div className="table-scroll" aria-busy={busy}>
              <table className="members-table">
                <thead>
                  <tr>
                    <th>회원</th>
                    <th>대표 이메일</th>
                    <th>등급</th>
                    <th>관리자 권한</th>
                    <th>이용 상태</th>
                    <th>가입일</th>
                    {managers && <th>최근 인증 요청</th>}
                    {!managers && (
                      <th scope="col" className="table-end">
                        계정 작업
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {page?.items.map((u) => {
                    const permissions = memberPermissions(u, operator);
                    const accountActions =
                      !managers &&
                      permissions.allowed &&
                      !permissions.otherAdmin;
                    const name = u.nickname || "닉네임 없음";
                    return (
                      <tr key={u.id}>
                        <td>
                          <button
                            className="member-link"
                            onClick={() => navigate(listPath + "/" + u.id)}
                            title={name + " 상세"}
                          >
                            <span className="member-avatar" aria-hidden>
                              {name.trim().slice(0, 1)}
                            </span>
                            <span className="member-identity">
                              <strong>
                                {name}{" "}
                                <span className="member-arrow" aria-hidden>
                                  ›
                                </span>
                              </strong>
                              <small className="id" title={u.id}>
                                {u.id}
                              </small>
                            </span>
                          </button>
                        </td>
                        <td data-label="대표 이메일">
                          {u.maskedEmail || (
                            <span className="muted">미등록</span>
                          )}
                        </td>
                        <td data-label="등급">
                          {!managers && permissions.tier ? (
                            <MemberTier
                              user={u}
                              onUpdate={(member) => {
                                refreshMember(member);
                                setFeedback(
                                  name +
                                    " 등급을 " +
                                    member.tier +
                                    "로 변경했습니다.",
                                );
                              }}
                              onError={(failure) => {
                                if (
                                  failure instanceof ApiError &&
                                  failure.code === "STATE_CHANGED"
                                )
                                  void load(page?.page, activeFilters.current);
                                setError(message(failure));
                                setFeedback("");
                              }}
                            />
                          ) : (
                            <Badge value={u.tier} />
                          )}
                        </td>
                        <td data-label="권한">{roleText[u.role]}</td>
                        <td data-label="이용 상태">
                          <Badge value={u.suspended ? "SUSPENDED" : "ACTIVE"} />
                          {u.recoveryLocked && <small>복원 잠금</small>}
                        </td>
                        <td data-label="가입일" className="table-date">
                          {formatTime(u.createdAt)}
                        </td>
                        {managers && (
                          <td data-label="최근 인증" className="table-date">
                            {formatTime(u.lastAuthenticatedAt)}
                          </td>
                        )}
                        {!managers && (
                          <td className="table-end" data-label="계정 작업">
                            {accountActions ? (
                              <select
                                className="row-select account-select"
                                aria-label={name + " 계정 작업"}
                                value=""
                                onChange={(e) => {
                                  const action = e.currentTarget.value;
                                  setFeedback("");
                                  if (action === "delete")
                                    setQuick({ user: u, kind: "delete" });
                                  else if (
                                    action === "ACTIVE" ||
                                    action === "SUSPENDED"
                                  )
                                    setQuick({
                                      user: u,
                                      kind: "status",
                                      statusTarget: action,
                                    });
                                }}
                              >
                                <option value="" disabled>
                                  작업 선택
                                </option>
                                <option value="ACTIVE" disabled={!u.suspended}>
                                  허용
                                </option>
                                <option
                                  value="SUSPENDED"
                                  disabled={u.suspended}
                                >
                                  정지
                                </option>
                                {permissions.superAdmin && (
                                  <option value="delete">삭제</option>
                                )}
                              </select>
                            ) : (
                              <span
                                className="muted"
                                aria-label="가능한 작업 없음"
                              >
                                —
                              </span>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!page?.items.length && (
              <Empty
                text={busy ? "회원 조회 중…" : "조건에 맞는 회원이 없습니다."}
              />
            )}
            {page && (
              <Pager
                page={page}
                change={(n) => void load(n, activeFilters.current)}
              />
            )}
          </div>
        </>
      )}
      {invite && <Invite close={() => setInvite(false)} />}
      {quick && (
        <MemberActionDialog
          key={quick.user.id + quick.kind}
          user={quick.user}
          kind={quick.kind}
          statusTarget={quick.statusTarget}
          close={() => setQuick(null)}
          onUpdate={(member) => {
            refreshMember(member);
            setFeedback(
              member.suspended
                ? "계정 이용을 정지했습니다."
                : "계정 이용을 허용했습니다.",
            );
          }}
          onDeleted={() => {
            removeMember(quick.user.id);
            setFeedback("계정을 삭제했습니다.");
          }}
        />
      )}
    </>
  );
}
function Invite({ close }: { close: () => void }) {
  const [email, setEmail] = useState("");
  const [id, setId] = useState(() => crypto.randomUUID());
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog title="회원 가입 초대" close={close}>
      <p className="muted">
        가입 안내만 발송합니다. 회원 본인의 인증과 동의가 완료된 후 계정이
        생성됩니다.
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          try {
            const r = await api<{ result: string }>(
              "/users/invitations",
              "POST",
              { requestId: id, email },
            );
            setResult(
              r.result === "ACCEPTED" ? "발송 접수 완료" : "발송 결과 확인 중",
            );
          } catch (e) {
            setError(message(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="field">
          <span>초대 이메일</span>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => {
              setId(crypto.randomUUID());
              setEmail(e.target.value);
              setResult("");
            }}
          />
        </label>
        <ErrorLine value={error} />
        {result && <p className="notice">{result}</p>}
        <button
          className="primary"
          disabled={busy || result === "발송 접수 완료"}
        >
          가입 안내 발송
        </button>
      </form>
    </Dialog>
  );
}
function UserDetail({
  user,
  operator,
  onBack,
  onUpdate,
  onDeleted,
}: {
  user: User;
  operator: Operator;
  onBack: () => void;
  onUpdate: (u: User) => void;
  onDeleted: () => void;
}) {
  const [kind, setKind] = useState("");
  const [error, setError] = useState("");
  const { reserved, superAdmin, otherAdmin, general, allowed, tier } =
    memberPermissions(user, operator);
  function open(action: string) {
    setKind(action);
  }
  return (
    <>
      <PageHeading title="회원 상세" />
      <button className="back" onClick={onBack}>
        ← 목록으로
      </button>
      <div className="panel">
        <div className="panel-head">
          <h2>{user.nickname || "회원 상세"}</h2>
          <button
            onClick={async () => {
              try {
                onUpdate(await api<User>("/users/" + user.id));
              } catch (e) {
                setError(message(e));
              }
            }}
          >
            새로고침
          </button>
        </div>
        <dl className="details">
          <dt>회원 UUID</dt>
          <dd>{user.id}</dd>
          <dt>닉네임</dt>
          <dd>
            {user.nickname || "미설정"}{" "}
            {general && <button onClick={() => open("nickname")}>수정</button>}
          </dd>
          <dt>대표 이메일</dt>
          <dd>{user.maskedEmail || "미등록"}</dd>
          <dt>로그인 수단</dt>
          <dd>
            {user.providers
              .replace(/[{}]/g, "")
              .split(",")
              .map((p) =>
                p === "email" ? "이메일 OTP" : p === "google" ? "Google" : p,
              )
              .join(", ") || "확인 불가"}
          </dd>
          <dt>가입일</dt>
          <dd>{formatTime(user.createdAt)}</dd>
          <dt>회원 등급</dt>
          <dd>
            {tier ? (
              <MemberTier
                user={user}
                onUpdate={onUpdate}
                onError={(failure) => setError(message(failure))}
              />
            ) : (
              <Badge value={user.tier} />
            )}
          </dd>
          <dt>관리자 권한</dt>
          <dd>
            <Badge value={user.role} />{" "}
            {allowed && superAdmin && (
              <button onClick={() => open("role")}>변경</button>
            )}
          </dd>
          <dt>이용 상태</dt>
          <dd>
            <Badge value={user.suspended ? "SUSPENDED" : "ACTIVE"} />{" "}
            {user.recoveryLocked && " · 복원 잠금"}{" "}
            {allowed && !otherAdmin && (
              <button onClick={() => open("status")}>변경</button>
            )}
          </dd>
          <dt>유효 세션</dt>
          <dd>
            {user.sessionCount}개{" "}
            {allowed && !otherAdmin && (
              <button onClick={() => open("sessions")}>전체 종료</button>
            )}
          </dd>
          <dt>최근 인증 요청</dt>
          <dd>{formatTime(user.lastAuthenticatedAt)}</dd>
          <dt>운동 데이터 세대</dt>
          <dd>{user.generation}</dd>
        </dl>
        {reserved && <p className="notice">예약 계정은 조회 전용입니다.</p>}
      </div>
      {allowed && superAdmin && !otherAdmin && (
        <div className="panel danger-zone">
          <h2>위험 작업</h2>
          <p>
            계정과 운동 데이터, 인증 정보 및 공지 읽음 기록이 영구 삭제됩니다.
          </p>
          <button className="danger" onClick={() => open("delete")}>
            회원 영구 삭제
          </button>
        </div>
      )}
      {kind && (
        <MemberActionDialog
          key={kind}
          user={user}
          kind={kind}
          close={() => setKind("")}
          onUpdate={onUpdate}
          onDeleted={onDeleted}
        />
      )}
      <ErrorLine value={error} />
    </>
  );
}

function memberPermissions(user: User, operator: Operator) {
  const reserved = user.tier === "TEST";
  const superAdmin = operator.role === "SUPER_ADMIN";
  const otherAdmin = user.role !== "USER";
  const general = !reserved && (!otherAdmin || superAdmin);
  const allowed = general && user.id !== operator.id;
  return {
    reserved,
    superAdmin,
    otherAdmin,
    general,
    allowed,
    tier: allowed && superAdmin,
  };
}

function MemberTier({
  user,
  onUpdate,
  onError,
}: {
  user: User;
  onUpdate: (user: User) => void;
  onError: (failure: unknown) => void;
}) {
  const [pending, setPending] = useState(false);
  async function change(tier: string) {
    if (pending || tier === user.tier) return;
    setPending(true);
    try {
      const member = await api<User>("/users/" + user.id + "/tier", "PUT", {
        value: tier,
        expected: user.tier,
        expectedVersion: user.version,
        reason: "OPERATIONS",
      });
      onUpdate(member);
    } catch (failure) {
      onError(failure);
    } finally {
      setPending(false);
    }
  }
  return (
    <select
      className={"row-select tier-select " + user.tier.toLowerCase()}
      aria-label={(user.nickname || user.id) + " 등급 변경"}
      value={user.tier}
      disabled={pending}
      aria-busy={pending}
      onChange={(e) => void change(e.currentTarget.value)}
    >
      <option value="FREE">FREE</option>
      <option value="PLUS">PLUS</option>
    </select>
  );
}

// The server sends these two reasons as they are and every other one as OPERATIONS.
const suspensionText: Record<string, string> = {
  POLICY_VIOLATION: "이용약관 위반",
  USER_REQUEST: "회원 요청",
};
function MemberActionDialog({
  user,
  kind,
  statusTarget,
  close,
  onUpdate,
  onDeleted,
}: {
  user: User;
  kind: string;
  statusTarget?: "ACTIVE" | "SUSPENDED";
  close: () => void;
  onUpdate: (user: User) => void;
  onDeleted: () => void;
}) {
  const [value, setValue] = useState(() => {
    if (kind === "status")
      return statusTarget ?? (user.suspended ? "ACTIVE" : "SUSPENDED");
    if (kind === "role") return user.role;
    if (kind === "nickname") return user.nickname || "";
    return "";
  });
  const [reason, setReason] = useState("OPERATIONS");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [challenge, setChallenge] = useState("");
  const [code, setCode] = useState("");
  const current: Record<string, string | null> = {
    nickname: user.nickname,
    role: user.role,
    status: user.suspended ? "SUSPENDED" : "ACTIVE",
    sessions: null,
  };
  const label: Record<string, string> = {
    nickname: "닉네임 수정",
    role: "관리자 권한 변경",
    status:
      statusTarget === "ACTIVE"
        ? "계정 이용 허용"
        : statusTarget === "SUSPENDED"
          ? "계정 이용 정지"
          : "이용 상태 변경",
    sessions: "전체 세션 종료",
    delete: "회원 영구 삭제",
  };
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (kind === "delete") {
        await api("/users/" + user.id, "DELETE", {
          requestId,
          confirmId: confirm,
          expectedGeneration: user.generation,
          expectedVersion: user.version,
          reason,
        });
        onDeleted();
        return;
      }
      const path =
        "/users/" +
        user.id +
        (kind === "nickname"
          ? ""
          : kind === "sessions"
            ? "/revoke-sessions"
            : "/" + kind);
      const method =
        kind === "nickname" ? "PATCH" : kind === "sessions" ? "POST" : "PUT";
      onUpdate(
        await api<User>(path, method, {
          value:
            kind === "sessions"
              ? null
              : kind === "nickname" && !value
                ? null
                : value,
          expected: current[kind],
          expectedVersion: user.version,
          reason,
        }),
      );
      close();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function reauthenticate() {
    setBusy(true);
    setError("");
    try {
      if (!challenge) {
        const res = await api<{ challengeId: string }>(
          "/auth/reauth/email/request",
          "POST",
          {},
        );
        setChallenge(res.challengeId);
      } else {
        await api("/auth/reauth/email/verify", "POST", {
          challengeId: challenge,
          code,
        });
        setChallenge("");
        setCode("");
        setError("");
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      title={label[kind]}
      close={() => {
        if (!busy) close();
      }}
    >
      <div className="dialog-subject">
        <strong>{user.nickname || "닉네임 없음"}</strong>
        <span>{user.maskedEmail || "대표 이메일 미등록"}</span>
        <span className="id">{user.id}</span>
      </div>
      <form onSubmit={submit}>
        {kind === "nickname" && (
          <label className="field">
            <span>닉네임</span>
            <input
              maxLength={80}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
        )}
        {kind === "role" && (
          <Select
            label={"현재 " + roleText[user.role] + " → 변경할 권한"}
            options={roleText}
            value={value}
            onChange={setValue}
          />
        )}
        {kind === "status" && !statusTarget && (
          <Select
            label={
              "현재 " +
              (user.suspended ? "이용 정지" : "정상") +
              " → 변경할 이용 상태"
            }
            options={{ ACTIVE: "정상", SUSPENDED: "이용 정지" }}
            value={value}
            onChange={setValue}
          />
        )}
        {((kind === "status" && value === "SUSPENDED") ||
          kind === "sessions") && (
          <p className="notice">
            세션이 종료되면 회원은 다시 인증해야 합니다. 진행 중 운동과 미전송
            데이터는 기기별 상태에 따라 보호됩니다.
          </p>
        )}
        {kind === "delete" && (
          <>
            <p className="error">
              삭제 후 복구할 수 없습니다. 아래에 대상 UUID를 입력하세요.
            </p>
            <label className="field">
              <span>대상 UUID 확인</span>
              <input
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </label>
          </>
        )}
        <Select
          label="변경 사유"
          options={reasons}
          value={reason}
          onChange={setReason}
        />
        {kind === "status" && value === "SUSPENDED" && (
          <p className="notice">
            회원이 로그인하면 이용 정지 사유로 “
            {suspensionText[reason] || "서비스 운영상 필요한 조치"}”가
            안내됩니다.
          </p>
        )}
        {(kind === "role" || kind === "delete") && (
          <div className="reauth">
            <strong>관리자 본인 재인증</strong>
            {challenge && (
              <label className="field">
                <span>인증번호</span>
                <input
                  inputMode="numeric"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  maxLength={6}
                />
              </label>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => void reauthenticate()}
            >
              {challenge ? "인증 확인" : "대표 이메일 인증번호 요청"}
            </button>
          </div>
        )}
        <ErrorLine value={error} />
        <div className="actions">
          <button type="button" disabled={busy} onClick={close}>
            취소
          </button>
          <button
            className={kind === "delete" ? "danger" : "primary"}
            disabled={busy || (kind === "delete" && confirm !== user.id)}
          >
            확정
          </button>
        </div>
      </form>
    </Dialog>
  );
}
