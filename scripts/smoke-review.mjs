import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
const adminUrl = "http://127.0.0.1:4180/api/v1/admin";
const userUrl = "http://127.0.0.1:15190/api/v1";
const mailbox = new URL("../.review/mailbox.txt", import.meta.url);
class Client {
  cookies = new Map();
  csrf = undefined;
  constructor(base, admin = false) {
    this.base = base;
    this.admin = admin;
  }
  async call(path, method = "GET", body, expected = 200, csrf = true) {
    if (method !== "GET" && csrf && !this.csrf)
      this.csrf = await this.call("/auth/csrf");
    const headers = {
      Accept: "application/json",
      Cookie: [...this.cookies].map(([k, v]) => k + "=" + v).join("; "),
    };
    if (this.admin && method !== "GET")
      headers.Origin = "http://127.0.0.1:4180";
    if (method !== "GET" && csrf)
      headers[this.csrf.headerName] = this.csrf.token;
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(this.base + path, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    for (const cookie of response.headers.getSetCookie()) {
      const [name, ...value] = cookie.split(";")[0].split("=");
      if (value.join("=")) this.cookies.set(name, value.join("="));
      else this.cookies.delete(name);
    }
    const text = await response.text();
    const result = text ? JSON.parse(text) : null;
    assert(
      [expected].flat().includes(response.status),
      method +
        " " +
        path +
        " " +
        response.status +
        " " +
        JSON.stringify(result?.code || ""),
    );
    if (path.endsWith("/verify") || path.endsWith("/logout"))
      this.csrf = undefined;
    return result;
  }
}
async function login(client, email, signup = false) {
  const challenge = await client.call(
    "/auth/email-otp/request",
    "POST",
    {
      email,
      ...(signup
        ? {
            signupDocuments: {
              termsVersion: "1.0",
              privacyNoticeVersion: "1.0",
            },
          }
        : {}),
    },
    202,
  );
  const lines = (await readFile(mailbox, "utf8")).trim().split(/\r?\n/);
  const line = lines.reverse().find((v) => v.startsWith(email + " "));
  assert(line, "Synthetic mailbox must receive OTP");
  await client.call(
    "/auth/email-otp/verify",
    "POST",
    {
      email,
      challengeId: challenge.challengeId,
      code: line.split(" ")[1],
      deviceId: randomUUID(),
    },
    204,
  );
}
const admin = new Client(adminUrl, true);
await admin.call("/me", "GET", undefined, 401);
await admin.call(
  "/auth/email-otp/request",
  "POST",
  { email: "member-review@example.invalid" },
  401,
  false,
);
// A non-operator address receives the ordinary answer, but no mail is sent.
const outsider = "outsider-" + randomUUID().slice(0, 8) + "@example.invalid";
const decoy = await admin.call(
  "/auth/email-otp/request",
  "POST",
  { email: outsider },
  202,
);
assert(!(await readFile(mailbox, "utf8")).includes(outsider));
await admin.call(
  "/auth/email-otp/verify",
  "POST",
  {
    email: outsider,
    challengeId: decoy.challengeId,
    code: "000000",
    deviceId: randomUUID(),
  },
  401,
);
await login(admin, "admin-review@example.invalid");
const me = await admin.call("/me");
assert.equal(me.role, "SUPER_ADMIN");
assert(admin.cookies.has("OVERLOAD_ADMIN_SESSION"));
const dashboard = await admin.call("/dashboard");
assert(dashboard.totalUsers >= 2);
assert(Number.isInteger(dashboard.plusUsers));
assert(Number.isInteger(dashboard.openInquiries));
console.log("PASS admin OTP / separate session / dashboard");
const user = new Client(userUrl);
await login(user, "member-review@example.invalid");
assert(user.cookies.has("SESSION"));
const ordinary = await user.call("/auth/session");
assert.equal(ordinary.tier, "FREE");
// Kept for the browser review. Repeated runs stop at the open inquiry limit.
await user.call(
  "/support/inquiries",
  "POST",
  {
    requestId: randomUUID(),
    expectedUserId: ordinary.userId,
    kind: "BUG",
    body: "검수용 문의입니다.\n세트를 저장하면 오류 안내가 나타납니다.",
    appVersion: "0.15.76",
    execution: "standalone",
    error: {
      title: "서비스가 요청을 처리하지 못했어요.",
      errorCode: "HTTP",
      event: "client.http.failed",
      occurredAt: new Date().toISOString(),
      feature: "운동",
      status: 500,
      requestId: randomUUID(),
    },
  },
  [201, 429],
);
const forged = new Client(adminUrl, true);
forged.cookies.set("OVERLOAD_ADMIN_SESSION", user.cookies.get("SESSION"));
await forged.call("/me", "GET", undefined, 401);
let search = await admin.call("/users/search", "POST", {
  query: "member-review@example.invalid",
  page: 0,
  size: 20,
});
assert.equal(search.total, 1);
let member = await admin.call("/users/" + search.items[0].id);
const target = "/users/" + member.id;
const change = async (field, value, expected) => {
  member = await admin.call(
    target + (field === "nickname" ? "" : "/" + field),
    field === "nickname" ? "PATCH" : "PUT",
    { value, expected, expectedVersion: member.version, reason: "OPERATIONS" },
  );
};
await change("tier", "PLUS", "FREE");
assert.equal((await user.call("/auth/session")).tier, "PLUS");
await change("tier", "FREE", "PLUS");
assert.equal((await user.call("/auth/session")).tier, "FREE");
await change("nickname", "검수 회원 수정", member.nickname);
await change("role", "ADMIN", "USER");
await change("role", "SUPER_ADMIN", "ADMIN");
await change("role", "ADMIN", "SUPER_ADMIN");
await change("role", "USER", "ADMIN");
assert.equal(member.tier, "FREE");
await change("nickname", "검수 회원", member.nickname);
console.log(
  "PASS tier / role / nickname round trip (user session grade reflects database)",
);
const old = member.version;
await change("status", "SUSPENDED", "ACTIVE");
await user.call("/auth/session", "GET", undefined, 401);
await change("status", "ACTIVE", "SUSPENDED");
await admin.call(
  target + "/status",
  "PUT",
  {
    value: "SUSPENDED",
    expected: "ACTIVE",
    expectedVersion: old,
    reason: "OPERATIONS",
  },
  409,
);
console.log("PASS suspension / existing session revocation / stale version");
const invitedEmail = "invite-" + randomUUID().slice(0, 8) + "@example.invalid";
const invite = await admin.call("/users/invitations", "POST", {
  requestId: randomUUID(),
  email: invitedEmail,
});
assert.equal(invite.result, "ACCEPTED");
assert.equal(
  (await admin.call("/users/search", "POST", { query: invitedEmail })).total,
  0,
);
const reader = new Client(userUrl);
await login(reader, invitedEmail, true);
const readerSession = await reader.call("/auth/session");
assert.equal(readerSession.tier, "FREE");
console.log("PASS invitation accepted / actual OTP signup");
const question = {
  requestId: randomUUID(),
  expectedUserId: readerSession.userId,
  kind: "GENERAL",
  body: "문의 접수 확인",
};
const receipt = await reader.call("/support/inquiries", "POST", question, 201);
assert.deepEqual(
  await reader.call("/support/inquiries", "POST", question, 201),
  receipt,
);
await reader.call(
  "/support/inquiries",
  "POST",
  { ...question, requestId: randomUUID() },
  429,
);
const inquiryPath = "/inquiries/" + question.requestId;
const waiting = await admin.call("/inquiries?kind=GENERAL&status=OPEN");
assert(waiting.items.some((item) => item.id === question.requestId));
assert.equal((await admin.call(inquiryPath)).body, question.body);
assert.equal((await admin.call(inquiryPath + "/contact")).email, invitedEmail);
const answered = await admin.call(inquiryPath + "/status", "PUT", {
  expected: "RECEIVED",
  value: "DONE",
});
assert(answered.completedAt);
await admin.call(
  inquiryPath + "/status",
  "PUT",
  { expected: "RECEIVED", value: "DONE" },
  409,
);
console.log("PASS inquiry submit / repeat / limit / read / contact / complete");
const draft = {
  requestId: randomUUID(),
  title: "관리자 검수 공지",
  body: "첫 줄\n둘째 줄",
  type: "GENERAL",
  importance: "NORMAL",
  effectiveOn: null,
  termsVersion: null,
  privacyVersion: null,
  revisionChange: "KEEP",
};
let notice = await admin.call("/notices", "POST", draft);
assert.equal(notice.status, "DRAFT");
notice = await admin.call("/notices/" + notice.id + "/publish", "POST", {
  expectedUpdatedAt: notice.updatedAt,
  publishedAt: null,
});
assert.equal(notice.status, "PUBLISHED");
let visible = await reader.call("/notices/" + notice.id);
assert.equal(visible.notice.revision, 1);
await reader.call(
  "/notices/" + notice.id + "/read",
  "PUT",
  { expectedUserId: readerSession.userId, revision: 1 },
  204,
);
notice = await admin.call("/notices/" + notice.id, "PATCH", {
  ...draft,
  body: "KEEP edit",
  expectedUpdatedAt: notice.updatedAt,
  revisionChange: "KEEP",
});
assert.equal((await reader.call("/notices/" + notice.id)).notice.read, true);
notice = await admin.call("/notices/" + notice.id, "PATCH", {
  ...draft,
  body: "첫 줄\n변경",
  expectedUpdatedAt: notice.updatedAt,
  revisionChange: "INCREASE",
});
assert.equal(notice.revision, 2);
assert.equal((await reader.call("/notices/" + notice.id)).notice.read, false);
notice = await admin.call("/notices/" + notice.id + "/unpublish", "POST", {
  expectedUpdatedAt: notice.updatedAt,
});
assert.equal(notice.status, "STOPPED");
await admin.call(
  "/notices/" + notice.id,
  "DELETE",
  { expectedUpdatedAt: notice.updatedAt },
  409,
);
await reader.call("/notices/" + notice.id, "GET", undefined, 404);
let future = await admin.call("/notices", "POST", {
  ...draft,
  requestId: randomUUID(),
  title: "예약 검수 공지",
});
future = await admin.call("/notices/" + future.id + "/publish", "POST", {
  expectedUpdatedAt: future.updatedAt,
  publishedAt: new Date(Date.now() + 3600000).toISOString(),
});
assert.equal(future.status, "SCHEDULED");
await reader.call("/notices/" + future.id, "GET", undefined, 404);
future = await admin.call("/notices/" + future.id + "/unpublish", "POST", {
  expectedUpdatedAt: future.updatedAt,
});
assert.equal(future.status, "DRAFT");
await admin.call(
  "/notices/" + future.id,
  "DELETE",
  { expectedUpdatedAt: future.updatedAt },
  204,
);
console.log(
  "PASS notice create / publish / edit revision / stop / history protection",
);
const account = (
  await admin.call("/users/search", "POST", { query: invitedEmail })
).items[0];
const deletion = {
  requestId: randomUUID(),
  confirmId: account.id,
  expectedVersion: account.version,
  expectedGeneration: account.generation,
  reason: "USER_REQUEST",
};
assert.equal(
  (await admin.call("/users/" + account.id, "DELETE", deletion)).result,
  "DELETED",
);
assert.equal(
  (await admin.call("/users/" + account.id, "DELETE", deletion)).result,
  "DELETED",
);
assert.equal(
  (await admin.call("/users/search", "POST", { query: invitedEmail })).total,
  0,
);
await reader.call("/auth/session", "GET", undefined, 401);
await admin.call(inquiryPath, "GET", undefined, 404);
console.log(
  "PASS isolated account deletion / same request result / session revocation",
);
const audit = await admin.call("/audit-logs?size=100");
assert(
  audit.items.some((x) => x.action === "USER_ROLE" && x.result === "SUCCESS"),
);
assert(audit.items.some((x) => x.action === "NOTICE_PUBLISH"));
const operations = await admin.call("/operations");
assert.equal(operations.flywayVersion, "88");
assert(
  audit.items.some((x) => x.action === "ADMIN_LOGIN" && x.result === "SUCCESS"),
);
await admin.call("/auth/logout", "POST", undefined, 204);
await admin.call("/me", "GET", undefined, 401);
console.log("PASS invitation accepted / audit / operation summary / logout");
