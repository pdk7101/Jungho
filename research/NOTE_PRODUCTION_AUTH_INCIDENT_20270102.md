# IEUM INVEST — 운영 인증 장애 (2027-01-02)
박정호 / AI 보조 이음

- 사용자 화면: 활성 Worker bbd7e907, production/storage true, provision false. 트래픽 통계는 아직 미확인.
- 이전 DISABLED 이후 49f6a9ae에서 초기화 요청 AUTH, storageAuthorized false. 초기화 성공 근거 없음. 재시도 금지.
- 최신 개발 브랜치 production-owner-auth.mjs는 길이/다른 비밀과 동일 여부/기존 capability 응답을 검사한다. 실제 실패 조건 미확정.
- 다음 진단은 기존 GET /owner/capabilities에 동일한 기존 동기화 인증키와 허용 Origin을 사용하여 HTTP 상태 및 schema/enabled만 확인한다. DB 접근, 시세 API, 초기화, 키 변경 없음. 실제 요청은 사용자 실행 전 미완료.
- 기존 인증 성공 시 추가 조건을 조사하고 실패 시 입력 및 활성 환경의 기존 인증을 조사한다. 보안 조건 완화 금지. 운영 배포 및 소스 변경 없음.
