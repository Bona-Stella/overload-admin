# OVERLOAD Admin

관리자 전용 React·TypeScript·Vite 앱. 관리자 앱 버전과 사용자 PWA 릴리스 정책은 독립적이다.

## 로컬 검수

- 관리자 URL [http://127.0.0.1:4180/](http://127.0.0.1:4180/)
- Spring 15190, PostgreSQL 18.7 전용 컨테이너 `overload-admin-review` / DB `overload_admin_review` / 호스트 15490.
- 기존 사용자 PWA 검수 환경 및 DB와 분리된다. 테스트 클래스패스의 메일 대역은 `@example.invalid` 주소만 허용한다.
- 검수 관리자 이메일 `admin-review@example.invalid`, 일반 회원 `member-review@example.invalid`.
- 최초 실행 시 격리 DB에서만 합성 계정을 준비하고 비웹 bootstrap 명령을 호출한다. 운영 애플리케이션의 기동 경로에는 픽스처가 포함되지 않는다.

PowerShell 터미널에서 Java 25 및 Docker Desktop이 준비된 상태로 다음을 실행한다.

```powershell
npm ci
npm run build
.\scripts\review.ps1 -Server <검수할 overload-server 경로>
```

`-Server`는 필수다. 여러 작업이 서버 저장소를 나눠 쓰므로 검수할 체크아웃을 직접 지정한다. 2차 배포 관리자 작업의 경로는 `..\overload-admin-work\overload-server`다.

Spring 준비 후 별도 터미널에서 DEMO 비웹 워커를 실행하고 ADMIN_REVIEW_DEMO 결과를 확인한다.
```powershell
.\scripts\review.ps1 -Server <검수할 overload-server 경로> -Worker
```

또 다른 터미널에서 관리자 앱을 실행한다.

```powershell
npm run preview
```

처음 실행하는 경우 `ADMIN_REVIEW_READY` 메시지까지 기다린다. 관리자 URL을 열고 화면 아래의 **검수 계정으로 로그인**을 누른다. 인증번호 요청과 입력이 자동으로 끝나고 발급 제한에 걸리지 않는다. 이 버튼은 `npm run preview`가 로컬 API(15190)를 쓸 때만 화면에 붙으며 `dist/`에는 들어가지 않는다([scripts/review-login.ts](scripts/review-login.ts)).

인증번호 입력을 직접 검수하려면 검수 관리자 이메일로 인증번호를 요청한다. 세 번째 터미널에서 테스트 메일함의 마지막 관리자 메시지를 확인한다.

```powershell
Get-Content .review/mailbox.txt | Where-Object { $_ -like 'admin-review@example.invalid *' } | Select-Object -Last 1
```

발급된 6자리 인증번호를 로그인 화면에 입력한다. 이 과정은 로그인 자체를 검수할 때만 필요하다. 메일함은 로컬 파일이며 실제 메일은 전송되지 않는다. 서버의 OTP 발급 제한이 적용된다. 일반 회원과 공지 테스트는 `node scripts/smoke-review.mjs`로 실행할 수 있다. 합성 데이터의 변경 이력과 작성한 검수 공지는 보존된다. `node scripts/browser-review.mjs --demo`는 PC·390px 브라우저와 실제 DEMO 요청 처리까지 검사한다. 자동 검사는 OTP 발급 제한을 적용하므로 연속 실행은 잠시 간격을 두고 수행한다.

종료할 때 각각의 실행 터미널에서 Ctrl+C로 관리자 프론트, Spring, DEMO 워커를 중지한다. DB 보존 상태에서 중지하려면 `docker stop overload-admin-review`를 실행한다. 이후 동일한 실행 명령으로 기존 DB·키를 사용해 다시 시작한다. `.review/`의 설정·메일함은 비공개 로컬 상태이며 Git에 포함하지 않는다.

## 배포 구성

`npm run build` 결과는 `dist/`다. Vite 개발·검수 프록시의 API 대상은 `OVERLOAD_ADMIN_API_TARGET`으로 지정하며 기본은 127.0.0.1:15190이다. 운영에서는 관리자 전용 HTTPS 호스트가 정적 파일과 `/api/v1/admin/*`만 동일 출처로 전달하도록 한다. 사용자 호스트의 프록시에서 관리자 경로를 차단한다. 원 요청 Host와 Origin을 보존하고 기존 신뢰 프록시의 IP 헤더 정책을 적용한다.

서버의 `OVERLOAD_ADMIN_ORIGIN`은 정확한 관리자 외부 출처다. 비어 있으면 관리 경로가 닫힌다. 가입 안내 링크는 `OVERLOAD_ADMIN_SIGNUP_URL`에 기존 사용자 가입 화면의 주소를 지정한다. Google을 활성화하려면 기존 OIDC 설정과 별도로 `OVERLOAD_ADMIN_GOOGLE_ENABLED=true`를 지정하고 관리자 호스트의 `/api/v1/admin/auth/google/callback`을 공급자에 등록한다. 관리자 DEMO 실행은 별도 워커와 웹 서버에서 `OVERLOAD_ADMIN_DEMO_RESET_ENABLED=true`를 사용하며 워커 상태가 확인되어야 한다.

쿠키 `OVERLOAD_ADMIN_SESSION`은 관리자 API 경로를 사용하고 일반 사용자 `SESSION`과 구별된다. 세션 멤버십에도 관리자 인증 범위를 기록하며 쿠키 이름만 바꾸어 관리 API를 호출할 수 없다. 관리자 세션은 로그인 후 12시간 또는 30분 미사용 시 끝난다. 화면에서 입력하는 동안에는 최대 5분에 한 번 `/me`를 호출해 작성 중인 내용이 미사용으로 끊기지 않게 한다. 문의 관리는 회원이 앱에서 보낸 문의를 유형별로 보여 준다. 답변은 운영자의 메일 앱에서 보낸다. 관리 UI에 Service Worker 또는 브라우저 영구 사용자 데이터 저장소를 사용하지 않는다.

최초 운영자 준비는 서버의 [관리 API 문서](../overload-server/docs/api/admin.md)를 적용한다. 운영 계정을 준비하거나 운영 환경에 배포하기 전에는 데이터·권한·감사 보관과 프록시 경계를 확인한다.


## 관리자 화면 이동과 회원 목록 조작

각 메뉴 및 회원·공지 상세는 자체 URL을 사용한다. 브라우저 뒤로/앞으로와 직접 접근·새로고침은 같은 화면 경로를 복원한다. 정적 호스트의 비API 경로에는 SPA index.html fallback을 설정한다. 회원 목록에서 등급 드롭다운의 FREE·PLUS를 고르면 기존 버전 확인과 감사 기록을 적용해 바로 저장한다. 오른쪽 계정 작업에서 허용·정지·삭제를 선택한다. 상태 변경에는 사유 확인, 영구 삭제에는 최고 관리자 권한과 대상 UUID·대표 이메일 재인증이 적용된다. 회원 이름을 누르면 상세가 열린다. 데스크톱 사이드바 접기는 아이콘 메뉴를 유지한다. 로그인과 사이드바에 사용자 PWA 승인 워드마크와 O 심벌을 적용하며 원본 자산은 관리자 앱에 포함한다.
