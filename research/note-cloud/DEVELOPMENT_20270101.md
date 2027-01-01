# IEUM INVEST 투자일지 — 클라우드 동기화 저장 경계 (2027-01-01 KST)
기획·개발 책임 박정호 / AI 보조 이음.

- 상위 단원: 투자일지 실사용 및 기기간 동기화. 신규 단계: D1 binding 저장 어댑터 및 Web Crypto 호환 계층.
- 복구 기준: 개발 38591c1eae504cc16e3022b1b29c16289c28fcbe, 운영 c077ed4412af9f2946864c3000b812fb6289ef6a. 운영 코드는 변경하지 않음.
- 재사용: 연구 브랜치 d4afe9eda8992862539ff812159012021325babc, 증분 암호화 기준 4387e8a18e0b6ca6b89f0a2b0f496238f8ed4a2f (CI 52888904923). 기존 HKDF/AES-GCM/HMAC locator/owner·head·revision 구조 유지. 기존 연구 검증 반복 없음.
- 신규: D1 batch 원자적 저장 인터페이스, 예상 owner/head 세대 확인 및 제약조건 실패 시 일괄 rollback. 독립 테이블만 대상으로 하며 요청에서 DB/key/owner를 선택하는 HTTP 인터페이스 없음. 기본 syntheticOnly 차단. 일반 조회 시 schema 자동 생성 금지.
- 로컬 Node v24.24.0: 5/5 신규 테스트 성공. Node Crypto → Web Crypto 호환, 독립 세션 stale 저장 충돌, 중복 revision 실패 시 rollback, 다른 owner 및 미준비 저장소 차단, purge 원자성. SQLite로 D1 API 계약 모의; 실제 D1 제공자 동작/요금 실측이 아님.
- 공식 D1 문서: https://developers.cloudflare.com/d1/sql-api/sql-statements/ (batch transaction), https://developers.cloudflare.com/d1/platform/pricing/ (free/paid distinct). 실제 계정 플랜과 잔여 한도 확인 전 live 호출 및 배포 금지. guard 행 삽입/삭제에 따른 추가 쓰기 비용 또한 실측 필요.
- 미완료: 전체 증분 vault 컨트롤러와 D1 인터페이스 연결(목록/search/detail/save/휴지통/복구, 다건 purge), 인증·UI 전송 연결, quota/reservation, 실제 D1 격리 검증, 실기기 acceptance, 독립 key provisioning/recovery. 현재 모듈은 저수준 신뢰된 서버 저장 경계로 직접 사용자 동작을 허용하지 않음.
- 기존 운영 main, Worker, 실제 자료, 인증키, 예약, PDF 무변경. 시세 API 및 실제 D1 호출 없음. 무료 표준 GitHub 공개 저장소 CI만 신규 범위에서 실행.
