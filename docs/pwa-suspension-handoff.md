# PWA 이용 정지 안내 전달 내용

피드백 채팅에서 `overload-pwa`에 반영할 내용이다. 서버는 `feature/release-2-admin`에 구현했다. 응답의 기준은 서버의 `docs/api/authentication.md` 중 `이용 정지 안내`다. PWA 반영이 끝나면 이 파일은 지운다.

## 지금의 문제

정지된 회원이 올바른 인증번호를 입력해도 `코드가 맞지 않거나 만료됐습니다`라고 나왔다. Google 로그인도 일반 실패로 보였다. 이용약관 제13조 4항은 제한 사유를 안내하고 이의를 제기할 수 있게 하는 것을 원칙으로 한다.

## 서버 응답

- 이메일 로그인 `POST /api/v1/auth/email-otp/verify`와 Google 추가 인증 `POST /api/v1/auth/google/signup/verify`: `403 {code:"ACCOUNT_SUSPENDED",reason}`
- Google 로그인: `/auth/failed?google=suspended&reason={reason}`으로 이동

| `reason` | 화면에 표시할 사유 |
| --- | --- |
| `POLICY_VIOLATION` | 이용약관 위반 |
| `USER_REQUEST` | 회원 요청 |
| `OPERATIONS`, 모르는 값 | 서비스 운영상 필요한 조치 |

## 바꿀 동작

1. 두 경우 모두 로그인 화면에 다음 내용을 보여 준다.
   - 제목: `이용이 정지된 계정이에요`
   - 사유: 위 표의 문구
   - 안내: `이의가 있거나 자세한 내용이 궁금하면 고객지원 이메일로 문의해 주세요.`
   - 고객지원 이메일 주소와 복사 버튼. 로그인할 수 없으므로 앱 안의 문의 화면으로 연결하지 않는다.
2. 이 안내에는 오류 상세와 인증번호 다시 받기를 붙이지 않는다. 다시 시도해도 결과가 같다.
3. `AuthError`는 지금 `code`만 보관하므로 `reason`도 읽는다. 주소의 `reason`은 위 세 값만 인정하고 그대로 출력하지 않는다.
4. 이용 중에 정지되면 기존과 같이 `401`로 로그아웃된다. 다음 로그인에서 위 안내가 나온다. 기기에 남은 미전송 운동은 기존 보호 규칙대로 유지한다.

`docs/engineering/authentication.md`와 `docs/product/ui-ux.md`도 새 동작에 맞춘다.
