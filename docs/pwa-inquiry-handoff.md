# PWA 문의 화면 전달 내용

피드백 채팅에서 `overload-pwa`에 반영할 내용이다. 서버와 관리자 앱은 `feature/release-2-admin`에 구현했다. 요청과 오류의 기준은 서버의 `docs/api/support-inquiries.md`다. PWA 반영이 끝나면 이 파일은 지운다.

## 바꿀 동작

1. 고객지원의 버그 신고, 기능 건의, 일반 문의를 누르면 메일 앱 대신 앱 안의 작성 화면을 연다.
2. 오류 상세의 주 버튼을 `문의 정보 복사`에서 `문의하기`로 바꾼다. 누르면 버그 신고 작성 화면이 열리고 오류 내용이 첨부된다.
3. 보내기 전에 첨부할 오류 내용을 보여 주고, 원하지 않으면 뺄 수 있게 한다.
4. 접수되면 `문의를 접수했어요. 답변은 가입한 이메일로 보내드려요.`라고 안내한다.
5. 고객지원 이메일 주소와 복사 기능은 남긴다. 로그인하지 못하거나 서버에 연결할 수 없으면 앱에서 접수할 수 없기 때문이다. 이때 오류 상세에는 기존 복사 버튼을 보여 준다.
6. 공개 체험 계정에서는 작성 화면을 열지 않고, 로그인한 회원만 문의할 수 있다고 안내한다.

## 요청

`POST /api/v1/support/inquiries` (세션, CSRF 필요)

| 화면 | `kind` |
| --- | --- |
| 버그 신고 | `BUG` |
| 기능 건의 | `FEATURE` |
| 일반 문의 | `GENERAL` |

- `requestId`는 작성 화면을 열 때 한 번 만든다. 응답을 받지 못하면 같은 값과 같은 내용으로 다시 보낸다. 내용을 고치면 새 값을 만든다.
- `expectedUserId`는 작성을 시작한 계정의 ID다.
- 본문은 2,000자까지다. 보내기에 실패해도 작성한 내용을 지우지 않는다.
- `appVersion`과 `execution`은 `diagnosticContext()`의 `buildVersion`과 `execution`을 쓴다.

`ErrorDetailsData`에서 `error`로 옮길 값은 다음과 같다. 값이 없는 필드는 보내지 않는다.

| `error` | PWA 값 |
| --- | --- |
| `title` | `title` |
| `occurredAt` | `occurredAt` |
| `feature` | `feature` |
| `status` | `status` |
| `releaseId` | `releaseId` |
| `requestId` | `requestId` |
| `proxyRequestId` | `proxyRequestId` |
| `errorCode` | `diagnostic.errorCode` |
| `event` | `diagnostic.event` |
| `diagnosticId` | 진단 접수가 확인된 `receivedId` |

## 오류 안내

| 코드 | 안내 |
| --- | --- |
| `INQUIRY_TOO_SOON` | 문의는 1분에 한 번 보낼 수 있어요. (`Retry-After` 사용) |
| `INQUIRY_DAILY_LIMIT` | 오늘 보낼 수 있는 문의 5건을 모두 보냈어요. 내일 다시 보내 주세요. |
| `INQUIRY_OPEN_LIMIT` | 처리 중인 문의가 3건 있어요. 답변을 받은 뒤 다시 보내 주세요. |
| `ACCOUNT_CHANGED` | 로그인한 계정이 바뀌었어요. 화면을 다시 열어 주세요. |
| `REQUEST_CONFLICT` | 새 `requestId`로 다시 보낸다. 별도 안내는 필요 없다. |
| 그 밖의 실패, 연결 끊김 | 문의를 보내지 못했어요. 작성한 내용은 그대로 있어요. (이메일 문의 안내) |

## 함께 고칠 문서

개인정보 처리방침 `OVERLOAD-PRIVACY-v1.0.md`는 문의를 이메일로만 받는 것으로 설명한다. 공개 전에 다음 내용을 검토해 반영한다.

- 제2조 문의 항목: 계정 ID, 문의 내용, 앱 버전, 실행 환경, 회원이 첨부한 오류 정보를 서비스 DB에 저장
- 제3조 일반 문의: 현재 문구는 `처리한 뒤 지체 없이 파기`다. 구현은 완료 30일 후 삭제이므로 기간을 명시하거나 구현을 바꾼다.
- 제7조 문의 Gmail: 앱 문의는 서비스 DB에 저장하고, 답변 이메일은 Gmail로 보냄

`docs/product/ui-ux.md`의 고객지원(WORK 12)과 `공통 오류 상세와 문의 정보`도 새 동작에 맞춘다.
