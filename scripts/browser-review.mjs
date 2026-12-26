import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { access, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { resolve, relative } from "node:path";
import { randomUUID } from "node:crypto";
const path = "http://127.0.0.1:4180/";
const directory = resolve(".review");
const profile = resolve(directory, "browser-" + randomUUID());
await mkdir(profile, { recursive: true });
const programs = [
  process.env.CHROME_EXECUTABLE,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].filter(Boolean);
let executable;
for (const candidate of programs) {
  try {
    await access(candidate);
    executable = candidate;
    break;
  } catch {}
}
assert(executable, "Chrome or Edge is required");
const browser = spawn(
  executable,
  [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--remote-debugging-port=0",
    "--user-data-dir=" + profile,
    "about:blank",
  ],
  { stdio: "ignore", windowsHide: true },
);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, label) {
  for (let attempt = 0; attempt < 100; attempt++) {
    try {
      const result = await fn();
      if (result) return result;
    } catch {}
    await pause(100);
  }
  throw new Error("Timed out: " + label);
}
let ws;
try {
  const port = await waitFor(
    async () =>
      Number(
        (await readFile(resolve(profile, "DevToolsActivePort"), "utf8")).split(
          /\r?\n/,
        )[0],
      ),
    "headless browser",
  );
  const tabs = await (
    await fetch("http://127.0.0.1:" + port + "/json/list")
  ).json();
  ws = new WebSocket(tabs.find((t) => t.type === "page").webSocketDebuggerUrl);
  await new Promise((ok, fail) => {
    ws.onopen = ok;
    ws.onerror = fail;
  });
  let next = 0;
  const pending = new Map();
  ws.onmessage = (event) => {
    const m = JSON.parse(event.data);
    if (m.id && pending.has(m.id)) {
      const { ok, fail } = pending.get(m.id);
      pending.delete(m.id);
      m.error ? fail(Error(m.error.message)) : ok(m.result);
    }
  };
  function send(method, params = {}) {
    return new Promise((ok, fail) => {
      const id = ++next;
      pending.set(id, { ok, fail });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evalPage(expression) {
    const result = await send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (result.exceptionDetails) throw Error("Browser evaluation failed");
    return result.result.value;
  }
  async function click(text) {
    await waitFor(
      () =>
        evalPage(
          `(()=>{const el=[...document.querySelectorAll('button')].find(b=>(b.textContent.trim()===${JSON.stringify(text)}||b.getAttribute("aria-label")===${JSON.stringify(text)})&&!b.disabled&&b.getClientRects().length);if(!el)return false;el.click();return true})()`,
        ),
      text,
    );
  }
  async function input(selector, value) {
    await waitFor(
      () =>
        evalPage(
          `(()=>{const el=document.querySelector(${JSON.stringify(selector)});if(!el)return false;el.focus();return true})()`,
        ),
      selector,
    );
    await send("Input.insertText", { text: value });
  }
  async function body(text) {
    await waitFor(
      () =>
        evalPage(`document.body.innerText.includes(${JSON.stringify(text)})`),
      text,
    );
  }
  async function screenshot(name) {
    const data = await send("Page.captureScreenshot", { format: "png" });
    await writeFile(resolve(directory, name), Buffer.from(data.data, "base64"));
  }
  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 1204,
    height: 900,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send("Page.navigate", { url: path });
  await body("관리자 로그인");
  assert(
    !(await evalPage(
      "document.body.innerText.includes('세션이 만료되었습니다')",
    )),
  );
  await screenshot("login-desktop.png");
  await input("input[type=email]", "admin-review@example.invalid");
  await click("인증번호 요청");
  await body("등록된 관리자 이메일이면 인증번호를 보냈습니다.");
  await screenshot("login-code-desktop.png");
  const emails = (await readFile(resolve(directory, "mailbox.txt"), "utf8"))
    .trim()
    .split(/\r?\n/)
    .reverse();
  const line = emails.find((x) =>
    x.startsWith("admin-review@example.invalid "),
  );
  assert(line);
  await input("input[autocomplete=one-time-code]", line.split(" ")[1]);
  await click("로그인");
  await body("서비스 상태");
  await screenshot("dashboard-desktop.png");
  if (process.argv.includes("--scopes")) {
    await send("Page.navigate", {
      url: "http://127.0.0.1:15190/api/v1/health",
    });
    await body("UP");
    const issue = await evalPage(
      "(async()=>{const csrf=await (await fetch('/api/v1/auth/csrf')).json();const response=await fetch('/api/v1/auth/email-otp/request',{method:'POST',headers:{'Content-Type':'application/json',[csrf.headerName]:csrf.token},body:JSON.stringify({email:'member-review@example.invalid'})});return {status:response.status,body:await response.json(),csrf}})()",
    );
    assert.equal(issue.status, 202);
    const mails = (await readFile(resolve(directory, "mailbox.txt"), "utf8"))
      .trim()
      .split(/\r?\n/)
      .reverse();
    const memberMail = mails.find((line) =>
      line.startsWith("member-review@example.invalid "),
    );
    assert(memberMail);
    const verified = await evalPage(
      `(async()=>{const response=await fetch('/api/v1/auth/email-otp/verify',{method:'POST',headers:{'Content-Type':'application/json',[${JSON.stringify(issue.csrf.headerName)}]:${JSON.stringify(issue.csrf.token)}},body:JSON.stringify({email:'member-review@example.invalid',challengeId:${JSON.stringify(issue.body.challengeId)},code:${JSON.stringify(memberMail.split(" ")[1])},deviceId:crypto.randomUUID()})});return response.status})()`,
    );
    assert.equal(verified, 204);
    assert.equal(
      await evalPage("fetch('/api/v1/auth/session').then(r=>r.status)"),
      200,
    );
    await send("Page.navigate", { url: path });
    await body("서비스 상태");
  }
  async function expectPath(pathname) {
    await waitFor(
      () => evalPage("location.pathname===" + JSON.stringify(pathname)),
      pathname,
    );
  }
  const sampleRow =
    "[...document.querySelectorAll('tbody tr')].find(row => row.innerText.includes('검수 회원'))";
  async function choose(label, value) {
    const target = await waitFor(
      () =>
        evalPage(`(() => {
        const row = ${sampleRow};
        const control = row?.querySelector('select[aria-label="' + ${JSON.stringify(label)} + '"]');
        if (!control || control.disabled) return false;
        const option = [...control.options].find(item => item.value === ${JSON.stringify(value)});
        if (!option || option.disabled) return false;
        control.value = option.value;
        control.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      })()`),
      label + " " + value,
    );
    assert(target);
  }
  async function waitForValue(selector, value, label) {
    await waitFor(
      () =>
        evalPage(`(() => {
        const row = ${sampleRow};
        const control = row?.querySelector(${JSON.stringify(selector)});
        return control?.value === ${JSON.stringify(value)} && !control.disabled;
      })()`),
      label,
    );
  }
  await click("회원 관리");
  await expectPath("/users");
  await body("검수 회원");
  await screenshot("members-desktop.png");
  await click("사이드바 접기");
  assert(
    await evalPage(
      "document.querySelector('.shell').classList.contains('collapsed')",
    ),
  );
  assert(
    await evalPage(
      "document.querySelector('.sidebar .brand-symbol').getClientRects().length && document.querySelector('.sidebar .brand-symbol').naturalWidth > 0",
    ),
  );
  await screenshot("members-collapsed.png");
  await click("사이드바 펼치기");
  assert(
    !(await evalPage(
      "document.querySelector('.shell').classList.contains('collapsed')",
    )),
  );
  assert(
    await evalPage(
      "document.querySelector('.sidebar .brand-wordmark').naturalWidth > 0",
    ),
  );
  assert(
    await evalPage(`(() => {
    const rows = [...document.querySelectorAll('tbody tr')];
    return rows.filter(row => /공개 체험|검수 관리자/.test(row.innerText)).every(row => !row.querySelector("select"));
  })()`),
  );

  const originalTier = await evalPage(
    `(${sampleRow}).querySelector('.tier-select').value`,
  );
  const newTier = originalTier === "FREE" ? "PLUS" : "FREE";
  await choose("검수 회원 등급 변경", newTier);
  await waitForValue(".tier-select", newTier, "inline tier saved");
  assert(!(await evalPage("document.querySelector('dialog[open]')!==null")));
  await body("등급을 " + newTier);
  await choose("검수 회원 등급 변경", originalTier);
  await waitForValue(".tier-select", originalTier, "inline tier restored");

  const fixture = await evalPage(`(async () => {
    const row = ${sampleRow};
    return (await fetch('/api/v1/admin/users/' + row.querySelector('.id').textContent.trim())).json();
  })()`);
  const action = fixture.suspended ? "ACTIVE" : "SUSPENDED";
  const revert = fixture.suspended ? "SUSPENDED" : "ACTIVE";
  await choose("검수 회원 계정 작업", action);
  const statusTitle = action === "ACTIVE" ? "계정 이용 허용" : "계정 이용 정지";
  await body(statusTitle);
  if (action === "SUSPENDED") {
    await body("서비스 운영상 필요한 조치");
    await screenshot("member-suspend-dialog.png");
  }
  assert(
    await evalPage(
      "!document.querySelector('dialog select option[value=ACTIVE]')",
    ),
  );
  assert(
    await evalPage(
      `!(${sampleRow}).querySelector('td[data-label="이용 상태"] select')`,
    ),
  );
  await click("취소");
  if (fixture.sessionCount === 0) {
    await choose("검수 회원 계정 작업", action);
    await click("확정");
    await waitFor(
      () =>
        evalPage(
          `!document.querySelector('dialog[open]') && !(${sampleRow}).querySelector('.account-select option[value=${revert}]').disabled`,
        ),
      "account status updated",
    );
    await choose("검수 회원 계정 작업", revert);
    await click("확정");
    await waitFor(
      () =>
        evalPage(
          `!document.querySelector('dialog[open]') && !(${sampleRow}).querySelector('.account-select option[value=${action}]').disabled`,
        ),
      "account status restored",
    );
    console.log("PASS account menu suspension and activation round trip");
  }
  await choose("검수 회원 계정 작업", "delete");
  await body("회원 영구 삭제");
  assert(
    await evalPage(
      "[...document.querySelectorAll('dialog button')].find(b=>b.textContent.trim()==='확정').disabled",
    ),
  );
  await screenshot("member-delete-dialog.png");
  await click("취소");
  await evalPage(`(${sampleRow}).querySelector('.member-link').click()`);
  await body("회원 UUID");
  const memberPath = await evalPage("location.pathname");
  assert(memberPath.startsWith("/users/"));
  await screenshot("member-detail-desktop.png");
  await evalPage("history.back()");
  await expectPath("/users");
  await body("검수 회원");
  await evalPage("history.forward()");
  await expectPath(memberPath);
  await body("회원 UUID");
  await click("← 목록으로");
  await expectPath("/users");
  await click("공지사항");
  await expectPath("/notices");
  await body("공지 목록");
  await screenshot("notices-desktop.png");
  await click("＋ 공지 작성");
  await expectPath("/notices/new");
  await body("공지 작성");
  await evalPage("history.back()");
  await expectPath("/notices");
  await evalPage("history.forward()");
  await expectPath("/notices/new");
  await waitFor(
    () => evalPage("document.querySelector('.editor')!==null"),
    "notice editor restored",
  );
  const sessionReads =
    "performance.getEntriesByType('resource').filter(e=>e.name.endsWith('/api/v1/admin/me')).length";
  const readsBefore = await evalPage(sessionReads);
  await evalPage(`(() => {
    const field = document.querySelector('.editor input');
    field.dispatchEvent(new Event('input', { bubbles: true }));
    const real = Date.now;
    Date.now = () => real() + 6 * 60000;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    Date.now = real;
  })()`);
  await waitFor(
    async () => (await evalPage(sessionReads)) === readsBefore + 1,
    "typing keeps the session active",
  );
  await click("← 목록으로");
  await expectPath("/notices");
  await evalPage("history.back()");
  await expectPath("/users");
  await body("검수 회원");
  await evalPage("history.forward()");
  await expectPath("/notices");
  await body("공지 작성");
  // smoke-review.mjs leaves the sample inquiry.
  await click("대시보드");
  await body("미완료 문의");
  await body("PLUS 회원");
  await evalPage("document.querySelector('button.metric').click()");
  await expectPath("/inquiries");
  await waitFor(
    () =>
      evalPage(
        "document.querySelector('.inquiry-status select')?.value==='OPEN'",
      ),
    "open inquiries",
  );
  await body("검수용 문의입니다.");
  await click("대시보드");
  await body("미완료 문의");
  await click("문의 관리");
  await expectPath("/inquiries");
  await body("검수용 문의입니다.");
  await screenshot("inquiries-desktop.png");
  await click("기능 건의");
  await waitFor(
    () => evalPage("!document.body.innerText.includes('검수용 문의입니다.')"),
    "inquiry kinds are separate",
  );
  await click("전체");
  await body("검수용 문의입니다.");
  assert(
    await evalPage(
      "document.querySelector('.inquiry-status select').value===''&&![...document.querySelectorAll('td button')].some(b=>b.textContent.trim()==='상세')",
    ),
    "Every inquiry is listed by default and opens from its content",
  );
  await evalPage("document.querySelector('td .member-link').click()");
  await body("첨부된 오류");
  const inquiryPath = await evalPage("location.pathname");
  await click("답변 주소 보기");
  await body("member-review@example.invalid");
  const reopen = await evalPage(
    "[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='처리 시작')",
  );
  if (reopen) await click("처리 시작");
  await body("처리 중");
  await click("완료 처리");
  await body("완료 30일 후 문의 내용이 삭제됩니다.");
  await screenshot("inquiry-detail-desktop.png");
  await click("다시 처리");
  await body("처리 중");
  await click("← 목록으로");
  await expectPath("/inquiries");
  await body("검수용 문의입니다.");
  await click("운영 관리");
  await body("DEMO 초기화");
  await screenshot("operations-desktop.png");
  if (process.argv.includes("--demo")) {
    const readOperations = () =>
      evalPage(
        "fetch('/api/v1/admin/operations',{cache:'no-store'}).then(r=>r.json())",
      );
    const before = await readOperations();
    assert(
      before.manualResetAvailable && before.demo,
      "Isolated DEMO worker is ready",
    );
    await screenshot("operations-desktop.png");
    await click("DEMO 수동 초기화");
    await body("DEMO 초기화 요청");
    await evalPage(
      "document.querySelector('dialog input[type=checkbox]').click()",
    );
    await click("초기화 요청");
    let finished = false;
    for (let attempt = 0; attempt < 24; attempt++) {
      await pause(5000);
      const current = await readOperations();
      if (
        current.lastReset?.result === "SUCCESS" &&
        current.demo.generation === before.demo.generation + 1
      ) {
        finished = true;
        break;
      }
      if (
        current.lastReset?.result === "FAILED" ||
        current.lastReset?.result === "STALE"
      )
        break;
    }
    assert(
      finished,
      "DEMO request completed once on the non-web isolated worker",
    );
    await click("새로고침");
    await waitFor(
      () =>
        evalPage("document.querySelector('.details .badge.success') !== null"),
      "completed request visible",
    );
    await evalPage(
      "document.querySelector('.content .panel:last-child')?.scrollIntoView({block:'end'})",
    );
    await screenshot("operations-complete.png");
    console.log(
      "PASS browser DEMO request / non-web worker committed new generation",
    );
  }
  await click("관리자 활동 기록");
  await body("활동 목록");
  await waitFor(
    () => evalPage("document.querySelector('.audit-table tbody tr')!==null"),
    "audit rows loaded",
  );
  await screenshot("audit-desktop.png");
  await input("input[placeholder^='예: USER_TIER']", "ADMIN_LOGIN");
  await click("검색");
  await waitFor(
    () =>
      evalPage(
        "[...document.querySelectorAll('.audit-table tbody tr')].length>0 && [...document.querySelectorAll('.audit-table tbody tr')].every(row=>row.innerText.includes('관리자 로그인'))",
      ),
    "login records filtered",
  );
  await click("상세");
  await body("이메일 인증번호");
  await screenshot("audit-login-desktop.png");
  await click("닫기");
  await click("관리자 관리");
  await body("검수 관리자");
  await screenshot("admins-desktop.png");
  await send("Emulation.setDeviceMetricsOverride", {
    width: 390,
    height: 844,
    deviceScaleFactor: 1,
    mobile: true,
  });
  await send("Page.reload");
  await expectPath("/admins");
  await body("검수 관리자");
  await click("메뉴");
  await click("문의 관리");
  await body("검수용 문의입니다.");
  await screenshot("inquiries-mobile.png");
  await evalPage("document.querySelector('td .member-link').click()");
  await expectPath(inquiryPath);
  await body("첨부된 오류");
  await screenshot("inquiry-detail-mobile.png");
  assert(
    await evalPage("document.documentElement.scrollWidth<=innerWidth"),
    "Narrow inquiry detail does not overflow viewport",
  );
  await click("메뉴");
  await click("대시보드");
  await body("서비스 상태");
  const width = await evalPage(
    "({body:document.documentElement.scrollWidth,viewport:innerWidth})",
  );
  assert(
    width.body <= width.viewport,
    "Narrow layout does not overflow viewport",
  );
  await screenshot("dashboard-narrow.png");
  await click("메뉴");
  await click("회원 관리");
  await body("검수 회원");
  await screenshot("members-narrow.png");
  assert(await evalPage("document.documentElement.scrollWidth <= innerWidth"));
  await click("로그아웃");
  await body("관리자 로그인");
  if (process.argv.includes("--scopes")) {
    await send("Page.navigate", {
      url: "http://127.0.0.1:15190/api/v1/auth/session",
    });
    await body("FREE");
    assert.equal(
      await evalPage("fetch('/api/v1/auth/session').then(r=>r.status)"),
      200,
    );
    const result = await evalPage(
      "(async()=>{const csrf=await(await fetch('/api/v1/auth/csrf')).json();return (await fetch('/api/v1/auth/logout',{method:'POST',headers:{[csrf.headerName]:csrf.token}})).status})()",
    );
    assert.equal(result, 204);
    await send("Page.navigate", { url: path });
    await body("관리자 로그인");
    console.log(
      "PASS real same-browser user session survives admin logout on another port",
    );
  }
  console.log(
    "PASS 1204px and 390px browser / back-forward / direct member actions / sidebar / reload / logout",
  );
  await Promise.race([send("Browser.close").catch(() => {}), pause(1000)]);
} finally {
  ws?.close();
  if (browser.exitCode === null) browser.kill();
  await pause(500);
  const rel = relative(directory, profile);
  if (rel.startsWith("browser-") && !rel.includes(".."))
    await rm(profile, {
      recursive: true,
      force: true,
      maxRetries: 3,
      retryDelay: 250,
    }).catch(() => {});
}
