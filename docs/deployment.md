# 관리자 앱 배포 안내

관리자 앱은 `https://overload.vpn.comma.my`에서 VPN으로만 연다(2026-12-31 소유자 결정). 이 저장소는 정적 이미지와 설정 예시를 제공한다. DNS, 인증서, VPN 접근 제한과 실제 배포는 배포 서버에서 진행한다.

| 파일 | 역할 |
|---|---|
| [ADMIN CI](../.github/workflows/admin.yml) | PR과 `main`에서 빌드, 이미지, 취약점을 검사한다. 이미지 게시는 보호된 `main`에서 `publish`를 골라 수동으로 실행할 때만 한다 |
| [Dockerfile](../Dockerfile) | 해시를 확인한 Caddy와 `dist/`만 담은 이미지. UID/GID 65532, 내부 포트 8080 |
| [Caddyfile](../deploy/Caddyfile) | 정적 파일, 화면 주소, 보안 헤더, 캐시. `/api`는 404 |
| [VPN 프록시 예시](../deploy/Caddyfile.vpn.example) | VPN 전용 HTTPS 사이트에서 가져다 쓰는 설정. `/api/v1/admin/*`만 Spring으로, 나머지는 이 이미지로 보낸다 |
| [Compose 예시](../deploy/compose.example.yaml) | 읽기 전용 컨테이너. 포트를 호스트에 열지 않는다 |

## 배포 서버에서 할 일

1. `overload.vpn.comma.my`를 VPN 안에서만 접속되는 주소로 등록하고 HTTPS 인증서를 준비한다. 공인 인터넷에서는 접속되지 않아야 한다.
2. HTTPS 사이트에서 VPN 프록시 예시를 가져온다. 인자로 확인된 접속 IP를 넘기고 `SPRING_UPSTREAM`, `ADMIN_UPSTREAM`에 내부 주소를 지정한다. 요청의 Host와 Origin은 바꾸지 않는다.
3. 이 프록시가 Spring에 연결할 때 쓰는 IP를 서버의 `AUTH_TRUSTED_PROXY_IPS`에 넣는다. 빠지면 운영 서버가 모든 요청을 403으로 거절한다.
4. 서버의 `OVERLOAD_ADMIN_ORIGIN`을 `https://overload.vpn.comma.my`로 지정한다. 나머지 값과 최초 관리자 지정은 [서버 배포 계약](../../overload-server/deploy/production/CI-HANDOFF.md#관리자-앱)을 따른다.
5. 게시된 이미지를 `ghcr.io/...@sha256:...` 형식으로 고정해 실행한다.

처음에는 이메일 인증번호로만 로그인한다. Google 로그인은 `OVERLOAD_ADMIN_GOOGLE_ENABLED=true`로 켜고 `https://overload.vpn.comma.my/api/v1/admin/auth/google/callback`을 Google에 등록한 뒤 쓴다.

## 로컬 확인

화면 위쪽에 표시할 환경 이름을 정해서 빌드한다. CI는 `테스트 배포`를 쓴다.

```powershell
$env:OVERLOAD_ADMIN_ENVIRONMENT = '테스트 배포'
npm run build
node scripts/check-admin.mjs
docker build --platform linux/amd64 -t overload-admin:local .
docker run --rm --read-only --cap-drop ALL --security-opt no-new-privileges -p 127.0.0.1::8080 overload-admin:local
```

다른 터미널에서 같은 환경 이름을 지정하고, `docker ps`로 확인한 포트를 붙여 `node scripts/check-admin.mjs <포트번호>`를 실행한다. 검수용 로그인이나 `로컬 검수` 표시가 빌드에 남아 있으면 이 검사가 실패한다.

## 배포 뒤 확인

- VPN 밖에서 접속되지 않고, 회원용 주소의 `/api/v1/admin`은 404인지
- 관리자 로그인, 새로고침과 뒤로 가기, 화면 위쪽의 `테스트 배포` 표시
- 일반 관리자에게 등급 선택 상자가 보이지 않고, 최고 관리자는 PLUS를 부여하고 회수할 수 있는지
- 활동 기록의 접속 IP가 프록시 주소가 아니라 실제 VPN 기기의 주소인지

문제가 있으면 `OVERLOAD_ADMIN_ORIGIN`을 비우고 서버를 다시 시작한다. 관리자 요청만 거절되고 회원용 앱에는 영향이 없다.
