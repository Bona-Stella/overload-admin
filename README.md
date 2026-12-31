# OVERLOAD Admin

관리자 전용 React·TypeScript·Vite 앱. 관리자 앱 버전과 사용자 PWA 릴리스 정책은 독립적이다.

## 로컬 검수

| 구성 | 값 |
|---|---|
| 관리자 앱 | [http://127.0.0.1:4180/](http://127.0.0.1:4180/) |
| 서버 | Spring 15190, 체크아웃 `..\overload-admin-work\overload-server` |
| DB | PostgreSQL 18.7, 컨테이너 `overload-admin-review`, DB `overload_admin_review`, 호스트 포트 15490 |
| 검수 계정 | 관리자 `admin-review@example.invalid`, 회원 `member-review@example.invalid` |

사용자 PWA 검수 환경, DB와 분리되어 있다. 처음 실행하면 DB와 검수 계정을 만들고 최고 관리자를 지정한다. 메일은 보내지 않고 `.review/mailbox.txt`에 적으며 `@example.invalid` 주소만 받는다. 운영 서버의 기동 경로에는 검수 코드가 없다. 화면의 PWA 버전은 4175 검수 환경이 켜져 있으면 그 값을, 아니면 `..\overload-pwa`의 버전을 보여 준다.

Java 25(`JAVA_HOME`)와 Docker Desktop을 준비하고 PowerShell 7 터미널 세 개에서 차례로 실행한다. 첫 명령이 `ADMIN_REVIEW_READY`를 출력한 뒤 다음으로 넘어간다.

```powershell
.\scripts\review.ps1 -Server ..\overload-admin-work\overload-server
```

```powershell
.\scripts\review.ps1 -Server ..\overload-admin-work\overload-server -Worker
```

```powershell
npm ci && npm run build && npm run preview
```

두 번째 명령은 DEMO 초기화를 처리하는 워커이며 `ADMIN_REVIEW_DEMO`를 출력하면 준비된 것이다. `-Server`는 필수다. 여러 작업이 서버 저장소를 나눠 쓰므로 검수할 체크아웃을 직접 지정한다.

### 로그인

관리자 URL을 열고 화면 아래의 **검수 계정으로 로그인**을 누른다. 인증번호 요청과 입력이 자동으로 끝나고 발급 제한에 걸리지 않는다. 이 버튼은 `npm run preview`가 로컬 API(15190)를 쓸 때만 화면에 붙으며 `dist/`에는 들어가지 않는다([scripts/review-login.ts](scripts/review-login.ts)).

인증번호 입력 자체를 검수할 때는 검수 관리자 이메일로 인증번호를 요청하고 메일함의 마지막 줄을 확인한다. 이때는 서버의 발급 제한이 적용된다.

```powershell
Get-Content .review/mailbox.txt | Where-Object { $_ -like 'admin-review@example.invalid *' } | Select-Object -Last 1
```

### 자동 검사

```powershell
node scripts/smoke-review.mjs
```

```powershell
node scripts/browser-review.mjs --demo
```

첫 명령은 API를, 둘째는 1204px·390px 브라우저를 검사한다. `--demo`는 실제 DEMO 초기화까지 확인하며 워커가 필요하다. `--scopes`를 붙이면 같은 브라우저의 회원 로그인이 관리자 로그아웃 뒤에도 유지되는지 확인하고, 대신 회원 정지·허용 왕복은 건너뛴다. 브라우저 검사는 첫 명령이 남긴 문의를 사용하므로 이 순서로 실행한다. 두 검사 모두 인증번호 제한을 받으므로 60초 이상 간격을 둔다. [검증 현황](docs/verification.md)

### 종료와 초기화

각 터미널에서 Ctrl+C로 종료하고 `docker stop overload-admin-review`로 DB를 멈춘다. 같은 명령으로 다시 실행하면 기존 데이터를 이어 쓴다. DB를 새로 만들려면 프로그램을 모두 종료하고 라벨이 `admin-review`인지 확인한 뒤 컨테이너와 볼륨을 지운다. 다음 실행에서 다시 만들어진다.

```powershell
docker inspect --format '{{index .Config.Labels "com.overload.purpose"}}' overload-admin-review
```

```powershell
docker rm --force --volumes overload-admin-review
```

`.review/`의 설정과 메일함은 비공개 로컬 상태이며 Git에 포함하지 않는다.

## 배포 구성

관리자 앱은 2차 배포에 함께 나가며 VPN에서만 접속하는 `https://overload.vpn.comma.my`를 쓴다. 이미지, 프록시 설정과 확인 순서는 [배포 안내](docs/deployment.md)에 있다. 서버 설정은 서버 저장소의 `deploy/production/CI-HANDOFF.md` "관리자 앱" 절을 따른다.

- `npm run build` 결과는 `dist/`다. 화면 위쪽의 환경 이름은 빌드할 때 `OVERLOAD_ADMIN_ENVIRONMENT`로 정하며, 지정하지 않으면 운영 빌드에도 `로컬 검수`로 표시된다.
- 관리자 전용 HTTPS 호스트가 정적 파일과 `/api/v1/admin/*`만 같은 출처로 제공한다. API가 아닌 경로는 `index.html`로 응답한다. 사용자 호스트에서는 관리자 경로를 차단한다.
- 프록시는 원 요청의 Host와 Origin을 보존하고 확인한 접속지를 `X-Overload-Client-IP`로 전달한다. 서버의 `AUTH_TRUSTED_PROXY_IPS`에 이 프록시가 들어 있어야 한다.
- 서버의 `OVERLOAD_ADMIN_ORIGIN`은 정확한 관리자 HTTPS 주소다. 비어 있으면 관리자 요청을 모두 거절한다. `OVERLOAD_ADMIN_SIGNUP_URL`에는 회원 초대 메일에 넣을 사용자 가입 주소를 지정한다.
- Google 로그인은 `OVERLOAD_ADMIN_GOOGLE_ENABLED=true`와 함께 관리자 호스트의 `/api/v1/admin/auth/google/callback`을 Google에 등록해야 한다.
- DEMO 초기화는 웹 서버와 별도 워커 양쪽에 `OVERLOAD_ADMIN_DEMO_RESET_ENABLED=true`가 필요하며 워커 상태가 확인되어야 요청을 받는다.
- 최초 관리자는 [비웹 명령](../overload-server/docs/api/admin.md#최초-관리자와-이관)으로 지정한다.

Vite 개발·검수 프록시의 API 대상은 `OVERLOAD_ADMIN_API_TARGET`으로 바꾸며 기본은 `http://127.0.0.1:15190`이다.

## 동작 기준

- 쿠키 `OVERLOAD_ADMIN_SESSION`은 회원용 `SESSION`과 구별되며, 쿠키 이름만 바꾸어 관리 API를 호출할 수 없다. 세션은 로그인 후 12시간 또는 30분 미사용 시 끝난다. 입력하는 동안에는 최대 5분에 한 번 `/me`를 호출해 작성 중인 내용이 끊기지 않게 한다.
- 메뉴와 회원·공지·문의 상세는 각각 URL을 가지며 뒤로 가기, 새로고침, 직접 접근에서 같은 화면을 연다. Service Worker와 브라우저 영구 저장소는 쓰지 않는다.
- 회원 등급은 최고 관리자만 바꾼다. 목록과 상세에서 고르면 바로 저장하며, 일반 관리자에게는 현재 등급만 보여 준다. 상태 변경은 사유를, 영구 삭제는 최고 관리자 권한과 본인 재인증, 대상 UUID 확인을 요구한다.
- 문의는 유형과 상태로 거르고, 고른 문의를 한꺼번에 처리하거나 삭제한다. 답변은 운영자의 메일 앱에서 보낸다.

## 저작권

© 2026 Bona Stella. All rights reserved.

저장소를 공개했지만 코드의 복제, 수정, 배포를 허락하는 것은 아닙니다. 포함된 오픈소스에는 각자의 라이선스가 적용됩니다.
