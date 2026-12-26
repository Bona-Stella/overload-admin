import { useEffect, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  api,
  clearAuth,
  message,
  ApiError,
  roleText,
  type Operator,
} from "./api";
import { ErrorLine } from "./components";
import { Dashboard, Operations } from "./features/Operations";
import { Members } from "./features/Members";
import { Notices } from "./features/Notices";
import { Inquiries } from "./features/Inquiries";
import { Audit } from "./features/Audit";
import "./style.css";
import wordmark from "./assets/overload-wordmark.png";
import symbol from "./assets/overload-symbol.png";
import { useAdminNavigation, type Menu } from "./navigation";
declare const __ADMIN_VERSION__: string;
declare const __ADMIN_ENVIRONMENT__: string;
const menus: { key: Menu; name: string }[] = [
  { key: "dashboard", name: "대시보드" },
  { key: "users", name: "회원 관리" },
  { key: "notices", name: "공지사항" },
  { key: "inquiries", name: "문의 관리" },
  { key: "operations", name: "운영 관리" },
  { key: "audit", name: "관리자 활동 기록" },
  { key: "admins", name: "관리자 관리" },
];
function Brand() {
  return (
    <div className="brand">
      <img className="brand-wordmark" src={wordmark} alt="OVERLOAD" />
      <img
        className="brand-symbol"
        src={symbol}
        alt="OVERLOAD"
        width="32"
        height="32"
      />
      <span>관리자</span>
    </div>
  );
}

function Login({
  onLogin,
  initial,
}: {
  onLogin: (data: Operator) => void;
  initial: string;
}) {
  const [google, setGoogle] = useState(false);
  useEffect(() => {
    api<{ google: boolean }>("/auth/options")
      .then((r) => setGoogle(r.google))
      .catch(() => setGoogle(false));
  }, []);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [challenge, setChallenge] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    location.search.includes("login=failed")
      ? "Google 로그인에 실패했습니다. 등록된 관리자 계정을 확인해 주세요."
      : initial,
  );
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (!challenge) {
        const result = await api<{ challengeId: string }>(
          "/auth/email-otp/request",
          "POST",
          { email },
        );
        setChallenge(result.challengeId);
      } else {
        await api("/auth/email-otp/verify", "POST", {
          email,
          code,
          challengeId: challenge,
          deviceId: crypto.randomUUID(),
        });
        onLogin(await api<Operator>("/me"));
      }
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="login">
      <div className="login-card">
        <Brand />
        <h1>관리자 로그인</h1>
        <p className="muted">등록된 관리자 계정의 이메일로 인증합니다.</p>
        <form onSubmit={submit}>
          <label className="field">
            <span>이메일 주소</span>
            <input
              type="email"
              autoComplete="email"
              required
              value={email}
              disabled={!!challenge}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="operator@example.com"
            />
          </label>
          {challenge && (
            <p className="notice" role="status">
              등록된 관리자 이메일이면 인증번호를 보냈습니다.
            </p>
          )}
          {challenge && (
            <label className="field">
              <span>인증번호</span>
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="6자리 번호"
              />
            </label>
          )}
          <ErrorLine value={error} />
          <button className="primary full" disabled={busy}>
            {busy ? "확인 중…" : challenge ? "로그인" : "인증번호 요청"}
          </button>
          {challenge && (
            <button
              type="button"
              className="full"
              onClick={() => {
                setChallenge("");
                setCode("");
                setError("");
              }}
            >
              다른 이메일로 인증
            </button>
          )}
        </form>
        {google && !challenge && (
          <button
            className="full"
            onClick={() => {
              location.href =
                "/api/v1/admin/auth/google/admin-google?deviceId=" +
                crypto.randomUUID();
            }}
          >
            Google 계정으로 로그인
          </button>
        )}
        <footer>운영자 전용 · 관리자 앱 v{__ADMIN_VERSION__}</footer>
      </div>
    </main>
  );
}
function App() {
  const [operator, setOperator] = useState<Operator | null>(null);
  const [checking, setChecking] = useState(true);
  const [authError, setAuthError] = useState("");
  const [inquiryStatus, setInquiryStatus] = useState("");
  const signedIn = useRef(false);
  const { menu, detail, navigate, returnToList } = useAdminNavigation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobile, setMobile] = useState(false);
  useEffect(() => {
    let active = true;
    async function check() {
      try {
        const data = await api<Operator>("/me");
        if (active) {
          signedIn.current = true;
          setOperator(data);
        }
      } catch (e) {
        if (active) {
          signedIn.current = false;
          setOperator(null);
          if (e instanceof ApiError && e.status === 403)
            setAuthError(message(e));
        }
      } finally {
        if (active) setChecking(false);
      }
    }
    function expired() {
      if (!signedIn.current) return;
      signedIn.current = false;
      setOperator(null);
      clearAuth();
      setAuthError(
        "30분 동안 사용하지 않았거나 로그인 후 12시간이 지나 로그아웃되었습니다.",
      );
    }
    function recheck() {
      if (document.visibilityState === "visible") void check();
    }
    // Typing alone sends no request, so report it before the 30-minute server limit ends the session.
    let lastContact = Date.now();
    function keepAlive() {
      if (!signedIn.current || Date.now() - lastContact < 5 * 60_000) return;
      lastContact = Date.now();
      // A 401 is handled by the shared expiry event. A network failure must not discard the input.
      api("/me").catch(() => {});
    }
    window.addEventListener("input", keepAlive);
    window.addEventListener("pointerdown", keepAlive);
    window.addEventListener("admin-session-expired", expired);
    window.addEventListener("pageshow", recheck);
    document.addEventListener("visibilitychange", recheck);
    void check();
    return () => {
      active = false;
      window.removeEventListener("input", keepAlive);
      window.removeEventListener("pointerdown", keepAlive);
      window.removeEventListener("admin-session-expired", expired);
      window.removeEventListener("pageshow", recheck);
      document.removeEventListener("visibilitychange", recheck);
    };
  }, []);
  async function logout() {
    try {
      try {
        await api("/auth/logout", "POST");
      } catch (e) {
        // The session already ended on the server.
        if (!(e instanceof ApiError) || e.status !== 401) throw e;
      }
      clearAuth();
      signedIn.current = false;
      setOperator(null);
      navigate("/dashboard", true);
    } catch (e) {
      setAuthError(message(e));
    }
  }
  if (checking)
    return (
      <main className="login">
        <p>인증 상태 확인 중…</p>
      </main>
    );
  if (!operator)
    return (
      <Login
        initial={authError}
        onLogin={(o) => {
          signedIn.current = true;
          setOperator(o);
          setAuthError("");
        }}
      />
    );
  const visible = menus.filter(
    (m) => m.key !== "admins" || operator.role === "SUPER_ADMIN",
  );
  const selected = visible.find((m) => m.key === menu) || visible[0];
  return (
    <div className={collapsed ? "shell collapsed" : "shell"}>
      <aside id="admin-sidebar" className={mobile ? "sidebar open" : "sidebar"}>
        <Brand />
        <nav aria-label="관리자 메뉴">
          {visible.map((m) => (
            <button
              key={m.key}
              aria-label={m.name}
              aria-current={m.key === selected.key ? "page" : undefined}
              title={m.name}
              className={m.key === selected.key ? "nav active" : "nav"}
              onClick={() => {
                setInquiryStatus("");
                navigate("/" + m.key);
                setMobile(false);
              }}
            >
              <span className={"nav-icon icon-" + m.key} aria-hidden />
              <span className="nav-label">{m.name}</span>
            </button>
          ))}
        </nav>
        <footer>OVERLOAD · v{__ADMIN_VERSION__}</footer>
      </aside>
      {mobile && (
        <button
          className="mobile-scrim"
          aria-label="메뉴 닫기"
          onClick={() => setMobile(false)}
        />
      )}
      <div className="main">
        <header>
          <div className="header-start">
            <button
              className="sidebar-toggle"
              aria-label={collapsed ? "사이드바 펼치기" : "사이드바 접기"}
              aria-expanded={!collapsed}
              aria-controls="admin-sidebar"
              title={collapsed ? "사이드바 펼치기" : "사이드바 접기"}
              onClick={() => setCollapsed(!collapsed)}
            >
              <span
                className={"chevron " + (collapsed ? "right" : "left")}
                aria-hidden
              />
            </button>
            <button
              className="menu-toggle"
              onClick={() => setMobile(!mobile)}
              aria-label="메뉴"
              aria-expanded={mobile}
              aria-controls="admin-sidebar"
            >
              <span className="hamburger" aria-hidden />
            </button>
            <div>
              <span className="environment">
                <i /> {__ADMIN_ENVIRONMENT__}
              </span>
            </div>
          </div>
          <div className="who">
            <span className="avatar" aria-hidden>
              {operator.role === "SUPER_ADMIN" ? "S" : "A"}
            </span>
            <div>
              <strong>{roleText[operator.role]}</strong>
              <small>{operator.id.slice(0, 8)}</small>
            </div>
            <button onClick={logout}>로그아웃</button>
          </div>
        </header>
        <main className="content" key={selected.key}>
          <ErrorLine value={authError} />
          {selected.key === "dashboard" && (
            <Dashboard
              showOpenInquiries={() => {
                setInquiryStatus("OPEN");
                navigate("/inquiries");
              }}
            />
          )}
          {(selected.key === "users" || selected.key === "admins") && (
            <Members
              operator={operator}
              managers={selected.key === "admins"}
              detailId={detail}
              navigate={navigate}
              returnToList={returnToList}
            />
          )}
          {selected.key === "notices" && (
            <Notices
              detailId={detail}
              navigate={navigate}
              returnToList={returnToList}
            />
          )}
          {selected.key === "inquiries" && (
            <Inquiries
              initialStatus={inquiryStatus}
              detailId={detail}
              navigate={navigate}
              returnToList={returnToList}
            />
          )}
          {selected.key === "operations" && <Operations operator={operator} />}
          {selected.key === "audit" && <Audit />}
        </main>
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
