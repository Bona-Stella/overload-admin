import { useEffect, useState, type FormEvent } from "react";
import { api, message, formatTime, type Notice, type Page } from "../api";
import {
  Badge,
  Dialog,
  ErrorLine,
  Empty,
  Pager,
  PageHeading,
  Select,
} from "../components";
const types = {
  GENERAL: "일반",
  UPDATE: "업데이트",
  POLICY: "정책",
  GUIDE: "안내",
};
const importanceLabels = { NORMAL: "일반", IMPORTANT: "중요" };
type Draft = {
  title: string;
  body: string;
  type: string;
  importance: string;
  effectiveOn: string;
  termsVersion: string;
  privacyVersion: string;
};
const emptyDraft: Draft = {
  title: "",
  body: "",
  type: "GENERAL",
  importance: "NORMAL",
  effectiveOn: "",
  termsVersion: "",
  privacyVersion: "",
};
export function Notices({
  detailId,
  navigate,
  returnToList,
}: {
  detailId: string | null;
  navigate: (path: string, replace?: boolean) => void;
  returnToList: (path: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [importance, setImportance] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState<Page<Notice> | null>(null);
  const [editor, setEditor] = useState<Notice | "new" | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function load(n = 0) {
    setBusy(true);
    try {
      const params = new URLSearchParams({
        query,
        type,
        importance,
        status,
        page: String(n),
        size: "20",
      });
      setPage(await api<Page<Notice>>("/notices?" + params));
      setError("");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (!detailId) void load(page?.page);
  }, [detailId]);
  useEffect(() => {
    if (!detailId || detailId === "new") {
      setEditor(detailId === "new" ? "new" : null);
      return;
    }
    let active = true;
    setError("");
    api<Notice>("/notices/" + detailId)
      .then((notice) => {
        if (active) setEditor(notice);
      })
      .catch((e) => {
        if (active) setError(message(e));
      });
    return () => {
      active = false;
    };
  }, [detailId]);

  if (
    editor &&
    (editor === "new" ? detailId === "new" : editor.id === detailId)
  )
    return (
      <NoticeEditor
        notice={editor === "new" ? null : editor}
        close={() => {
          if (location.pathname === "/notices/" + detailId)
            returnToList("/notices");
        }}
        updated={(notice) => {
          setEditor(notice);
          if (detailId === "new" && location.pathname === "/notices/new")
            navigate("/notices/" + notice.id, true);
        }}
      />
    );
  return (
    <>
      <PageHeading
        title="공지사항"
        description="회원에게 표시되는 공지를 작성하고 게시합니다."
      >
        <button className="primary" onClick={() => navigate("/notices/new")}>
          ＋ 공지 작성
        </button>
      </PageHeading>
      <ErrorLine value={error} />
      <form
        className="panel filters"
        onSubmit={(e) => {
          e.preventDefault();
          void load();
        }}
      >
        <label className="field search">
          <span>제목 검색</span>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="공지 제목"
          />
        </label>
        <Select
          label="유형"
          value={type}
          onChange={setType}
          options={{ "": "전체", ...types }}
        />
        <Select
          label="중요도"
          value={importance}
          onChange={setImportance}
          options={{ "": "전체", ...importanceLabels }}
        />
        <Select
          label="상태"
          value={status}
          onChange={setStatus}
          options={{
            "": "전체",
            DRAFT: "초안",
            SCHEDULED: "게시 예정",
            PUBLISHED: "게시 중",
            STOPPED: "게시 중단",
          }}
        />
        <button className="primary" disabled={busy}>
          검색
        </button>
      </form>
      <div className="panel table-panel">
        <div className="table-heading">
          <h2>공지 목록</h2>
          <span className="result-count">
            {page ? page.total.toLocaleString() + "건" : "—"}
          </span>
        </div>
        <div className="table-scroll" aria-busy={busy}>
          <table className="responsive-table">
            <thead>
              <tr>
                <th>제목</th>
                <th>유형</th>
                <th>중요도</th>
                <th>상태</th>
                <th>게시 시각</th>
                <th>수정 시각</th>
                <th className="table-end">상세</th>
              </tr>
            </thead>
            <tbody>
              {page?.items.map((n) => (
                <tr key={n.id}>
                  <td>
                    <strong>{n.title}</strong>
                    <small className="id">{n.key}</small>
                  </td>
                  <td data-label="유형">
                    {types[n.type as keyof typeof types]}
                  </td>
                  <td data-label="중요도">
                    <Badge value={n.importance} />
                  </td>
                  <td data-label="상태">
                    <Badge value={n.status} />
                  </td>
                  <td data-label="게시 시각" className="table-date">
                    {formatTime(n.publishedAt)}
                  </td>
                  <td data-label="수정 시각" className="table-date">
                    {formatTime(n.updatedAt)}
                  </td>
                  <td className="table-end">
                    <button
                      className="compact"
                      onClick={() => navigate("/notices/" + n.id)}
                    >
                      상세
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!page?.items.length && <Empty text={busy ? "조회 중…" : undefined} />}
        {page && <Pager page={page} change={(n) => void load(n)} />}
      </div>
    </>
  );
}
function NoticeEditor({
  notice,
  close,
  updated,
}: {
  notice: Notice | null;
  close: () => void;
  updated: (n: Notice) => void;
}) {
  const [draft, setDraft] = useState<Draft>(() =>
    notice
      ? {
          ...notice,
          effectiveOn: notice.effectiveOn || "",
          termsVersion: notice.termsVersion || "",
          privacyVersion: notice.privacyVersion || "",
        }
      : emptyDraft,
  );
  const [revision, setRevision] = useState("KEEP");
  const [preview, setPreview] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [scheduled, setScheduled] = useState(false);
  const [date, setDate] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [requestId] = useState(() => crypto.randomUUID());
  function edit<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = {
        title: draft.title,
        body: draft.body,
        type: draft.type,
        importance: draft.importance,
        effectiveOn: draft.effectiveOn || null,
        termsVersion: draft.termsVersion || null,
        privacyVersion: draft.privacyVersion || null,
        expectedUpdatedAt: notice?.updatedAt,
        revisionChange: revision,
        requestId,
      };
      const n = await api<Notice>(
        "/notices" + (notice ? "/" + notice.id : ""),
        notice ? "PATCH" : "POST",
        data,
      );
      updated(n);
      setSuccess("저장되었습니다.");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function action(e: FormEvent) {
    e.preventDefault();
    if (!notice) return;
    setBusy(true);
    setError("");
    try {
      const base = "/notices/" + notice.id;
      const body = {
        expectedUpdatedAt: notice.updatedAt,
        publishedAt:
          confirm === "publish" && scheduled ? date + ":00+09:00" : null,
      };
      if (confirm === "delete") {
        await api(base, "DELETE", body);
        close();
        return;
      }
      updated(await api<Notice>(base + "/" + confirm, "POST", body));
      setSuccess("처리가 완료되었습니다.");
      setConfirm("");
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeading title={notice ? "공지 상세" : "공지 작성"} />
      <button className="back" onClick={close}>
        ← 목록으로
      </button>
      <div className="panel">
        <div className="panel-head">
          <h2>공지 내용</h2>
          {notice && <Badge value={notice.status} />}
        </div>
        <form onSubmit={save} className="editor">
          <label className="field">
            <span>제목</span>
            <input
              required
              maxLength={200}
              value={draft.title}
              onChange={(e) => edit("title", e.target.value)}
            />
          </label>
          <div className="form-grid">
            <Select
              label="유형"
              value={draft.type}
              onChange={(v) => edit("type", v)}
              options={types}
            />
            <Select
              label="중요도"
              value={draft.importance}
              onChange={(v) => edit("importance", v)}
              options={importanceLabels}
            />
            <label className="field">
              <span>시행일 (선택)</span>
              <input
                type="date"
                value={draft.effectiveOn}
                onChange={(e) => edit("effectiveOn", e.target.value)}
              />
            </label>
          </div>
          <label className="field">
            <span>본문</span>
            <textarea
              required
              maxLength={30000}
              rows={12}
              value={draft.body}
              onChange={(e) => edit("body", e.target.value)}
            />
          </label>
          <div className="form-grid">
            <label className="field">
              <span>이용약관 버전</span>
              <input
                value={draft.termsVersion}
                onChange={(e) => edit("termsVersion", e.target.value)}
                placeholder="1.0"
              />
            </label>
            <label className="field">
              <span>개인정보 처리방침 버전</span>
              <input
                value={draft.privacyVersion}
                onChange={(e) => edit("privacyVersion", e.target.value)}
                placeholder="1.0"
              />
            </label>
            {notice && (
              <Select
                label="수정 및 읽음 처리"
                value={revision}
                onChange={setRevision}
                options={{
                  KEEP: "오탈자 수정 · 읽음 유지",
                  INCREASE: "의미 변경 · 다시 알림",
                }}
              />
            )}
          </div>
          <div className="actions">
            <button type="button" onClick={() => setPreview(true)}>
              미리보기
            </button>
            <button className="primary" disabled={busy}>
              {notice ? "수정 저장" : "초안 저장"}
            </button>
          </div>
        </form>
      </div>
      <ErrorLine value={error} />
      {success && (
        <div className="notice" role="status">
          {success}
        </div>
      )}
      {notice && (
        <div className="panel">
          <h2>게시 관리</h2>
          <dl className="details">
            <dt>현재 게시 시각</dt>
            <dd>{formatTime(notice.publishedAt)}</dd>
            <dt>Revision</dt>
            <dd>{notice.revision}</dd>
            <dt>마지막 수정</dt>
            <dd>{formatTime(notice.updatedAt)}</dd>
          </dl>
          <div className="actions">
            <button className="primary" onClick={() => setConfirm("publish")}>
              {notice.status === "SCHEDULED" ? "예약 변경" : "게시 설정"}
            </button>
            {(notice.status === "SCHEDULED" ||
              notice.status === "PUBLISHED") && (
              <button onClick={() => setConfirm("unpublish")}>
                {notice.status === "SCHEDULED" ? "예약 취소" : "게시 중단"}
              </button>
            )}
            {notice.status === "DRAFT" && !notice.everPublished && (
              <button className="danger" onClick={() => setConfirm("delete")}>
                초안 삭제
              </button>
            )}
          </div>
        </div>
      )}
      {preview && (
        <Dialog title="공지 미리보기" close={() => setPreview(false)}>
          <div className="notice-preview">
            <Badge value={draft.importance} />
            <h2>{draft.title || "제목"}</h2>
            <p className="muted">
              {draft.effectiveOn && "시행일 " + draft.effectiveOn}
            </p>
            <div className="body-text">{draft.body}</div>
            {draft.termsVersion && (
              <p className="link">이용약관 v{draft.termsVersion}</p>
            )}
            {draft.privacyVersion && (
              <p className="link">개인정보 처리방침 v{draft.privacyVersion}</p>
            )}
          </div>
        </Dialog>
      )}
      {confirm && (
        <Dialog
          title={
            confirm === "publish"
              ? "공지 게시"
              : confirm === "delete"
                ? "초안 삭제"
                : "게시 중단 / 예약 취소"
          }
          close={() => setConfirm("")}
        >
          <p>{notice?.title}</p>
          <form onSubmit={action}>
            {confirm === "publish" && (
              <>
                <Select
                  label="공개 시점"
                  value={scheduled ? "scheduled" : "now"}
                  onChange={(v) => setScheduled(v === "scheduled")}
                  options={{ now: "즉시 게시", scheduled: "예약 게시 (KST)" }}
                />
                {scheduled && (
                  <label className="field">
                    <span>게시 날짜·시간 (KST)</span>
                    <input
                      type="datetime-local"
                      required
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                    />
                  </label>
                )}
                <p className="notice">
                  사용자 앱에서 전체 회원에게 공지가 노출됩니다.
                </p>
              </>
            )}
            {confirm === "delete" && (
              <p className="error">초안을 영구 삭제합니다.</p>
            )}
            <ErrorLine value={error} />
            <div className="actions">
              <button type="button" onClick={() => setConfirm("")}>
                취소
              </button>
              <button
                className={confirm === "delete" ? "danger" : "primary"}
                disabled={busy}
              >
                확정
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
