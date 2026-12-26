import { readFile } from "node:fs/promises";
import type { Plugin } from "vite";

// Local review only. `vite preview` adds the button while serving; the built files never contain it.
const EMAIL = "admin-review@example.invalid";
const ORIGIN = "http://127.0.0.1:4180";
const MAILBOX = ".review/mailbox.txt";

async function signIn(email: string) {
  const button = document.querySelector<HTMLButtonElement>(
    "#review-login button",
  )!;
  const status = document.querySelector("#review-login p")!;
  async function call(path: string, body?: object, headers = {}) {
    const response = await fetch(path, {
      method: body ? "POST" : "GET",
      cache: "no-store",
      headers: { "Content-Type": "application/json", ...headers },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!response.ok) throw new Error(String(response.status));
    return response.status === 204 ? null : response.json();
  }
  button.disabled = true;
  status.textContent = "로그인 중…";
  try {
    const api = "/api/v1/admin/auth/";
    const csrf = await call(api + "csrf");
    const headers = { [csrf.headerName]: csrf.token };
    const { challengeId } = await call(
      api + "email-otp/request",
      { email },
      { ...headers, "X-Overload-Review-Otp": "1" },
    );
    const { code } = await call("/__review/code", {});
    await call(
      api + "email-otp/verify",
      { email, challengeId, code, deviceId: crypto.randomUUID() },
      headers,
    );
    location.reload();
  } catch (error) {
    status.textContent = `검수 서버를 확인한 뒤 다시 시도해 주세요. (${(error as Error).message})`;
    button.disabled = false;
  }
}

const markup = `<style>
#review-login{display:none;position:fixed;inset:auto 0 20px;text-align:center;font-size:12px;color:#a1a5b0}
body:has(.login-card) #review-login{display:block}
#review-login p{min-height:18px;margin:8px 0 0}
</style>
<aside id="review-login" aria-label="검수용 로그인"><button type="button">검수 계정으로 로그인</button><p role="status">로컬 검수 전용</p></aside>
<script>document.querySelector("#review-login button").onclick=()=>(${signIn})(${JSON.stringify(EMAIL)})</script>
`;

export function reviewLogin(): Plugin {
  return {
    name: "review-login",
    apply: "serve",
    configurePreviewServer(server) {
      server.middlewares.use((request, response, next) => {
        const path = (request.url ?? "/").split("?")[0];
        const reply = (status: number, type: string, body: string) => {
          response.writeHead(status, {
            "Content-Type": type,
            "Cache-Control": "no-store",
          });
          response.end(body);
        };
        if (path === "/__review/code") {
          if (request.method !== "POST" || request.headers.origin !== ORIGIN)
            return reply(403, "text/plain", "");
          readFile(MAILBOX, "utf8")
            .then((mail) => {
              const line = mail
                .trimEnd()
                .split(/\r?\n/)
                .filter((entry) => entry.startsWith(EMAIL + " "))
                .at(-1);
              reply(
                line ? 200 : 404,
                "application/json",
                JSON.stringify({ code: line?.split(" ")[1] }),
              );
            })
            .catch(next);
          return;
        }
        if (
          request.method !== "GET" ||
          path.startsWith("/api/") ||
          /\.[^/]+$/.test(path)
        )
          return next();
        readFile("dist/index.html", "utf8")
          .then((page) =>
            reply(
              200,
              "text/html; charset=utf-8",
              page.replace("</body>", () => markup + "</body>"),
            ),
          )
          .catch(next);
      });
    },
  };
}
