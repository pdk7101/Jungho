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

## 후속 실제 개발 — 저장·상세·휴지통 연결
- 첫 어댑터 커밋 9ffa6b85842b15b2633faea4b6b009299dffedd9, 신규 CI 53124359387 성공, 기존 자동 실행 53124359286 / 53124359414 성공.
- 기존 prepareNote와 transitionTrash를 재사용하여 D1 저장·상세·수정·휴지통·복원 컨트롤러 연결. 별도 암호화 알고리즘 개발 없음. 요청 경계 및 실제 인증/UI 연결은 여전히 미완료.
- 새로운 독립 세션 테스트 1/1 로컬 성공: A 작성 → B 조회·수정 → A 오래된 수정 차단 → A 휴지통 → B 복원 → A 재조회. 기존 암호화·D1 저장 테스트와 별개인 통합 테스트. 실제 PC/스마트폰이나 실제 D1 테스트 아님.
- readHeads는 신규 ID 생성 시 누락 head 수 검증 용도로만 사용. 검색·목록 페이지·purge/empty 및 접근 경계는 별도 연계 필요. 권한·무료 한도 및 키 복구 확인 전 운영 반영 금지. 기존 운영본 유지.

## 목록·검색·선택 영구삭제 연결
- 두 번째 커밋 a7911cff0999b9f1338544cb7e02de0b400fcec9, CI 53124500880 성공. 기존 자동 실행 53124500916 / 53124500873 성공.
- 기존 buildNoteList, transitionTrash 및 증분 vault의 head/ledger 검증을 재사용. 목록, 본문 검색, 휴지통 대상 목록, 명시적 단건 삭제를 연결; 삭제 전 기록 전체 인증·세대 확인, 원자적 삭제와 tombstone 보존.
- 신규 통합 로컬 시험 1/1 성공 (목록/본문 검색/휴지통/미확인 차단/확인 삭제/동일 ID 재사용 차단). Node SQLite 모의 D1, 실제 배포 아님. 기존 buildNoteList는 node:util 사용으로 실제 Worker compatibility/bundling 검증 필요.
- 다건 휴지통 비우기는 미완료. 계정 무료 한도·실환경 비용 근거 없이 다건 대량 요청이나 자동 반복 조회 실행 금지. HTTP 인증, UI, 실기기 검증 전 운영 변경 없음.

## 소유자 인증 경계 연결 및 실제 무료 운영 선결 조건
- 세 번째 커밋 33385db00df28f8ac1285741edefc8d9ac6d6cd0, CI 53124614251 성공. 기존 자동 실행 53124614327 / 53124614264 성공.
- 기존 note-trash-request 필드 검사 및 실제 portfolio Worker의 owner/capabilities 인증 경로 재사용. 별도 research boundary: 정확한 origin/POST/활성 플래그/소유자 토큰/본문 제한 검사, 잘못된 origin·preview 토큰·요청 owner 지정 거부. Worker 인증 호출은 in-process stripped env로 기존 DB나 upstream 서비스 미연결. 실제 운영 Worker 파일은 수정하지 않음.
- 신규 인증+저장 모의 통합 1/1 성공 및 변경 경로 전체 로컬 8/8 성공. 실제 기기, D1 런타임, 실제 인증/키, 데이터 및 운영 배포 증거 아님.
- Cloudflare 계정 구독 읽기 API가 권한 부족/재인증 요구. 재연결 요청 표시함. 실제 요금/여유 한도 미확인 상태에서 실제 DB·Worker 변경 금지 유지.
- 남은 범위: 다건 비우기 atomic 구현/제한, browser UI 연결 및 검증, 실제 계정 무료 한도/권한, key lifecycle/recovery, 실제 D1 isolated acceptance, 기존 운영 호환성 및 실기기 검증. 연구 boundary는 synthetic-only; 운영 activation 불가. 인증 변경 후 in-flight 쓰기 처리 정책과 D1 provider failure semantics 추가 확인 필요.

## 다건 휴지통 비우기 및 독립 브라우저 프로필 연결
- 복구/인계 기준 e6bc56c50694492c39060de940f222a609b6897e, CI 53124825137 성공. 기존 소유자 인증·UI 변환기와 browser session 재사용, 운영원본 파일 변경 없음.
- 신규 다건 휴지통 비우기: 대상/세대/전체 기록 무결성 검사 후 단일 D1 batch에서 삭제와 tombstone/ledger 갱신. 중간 삭제 실패 시 전체 rollback. 모의 후보 최대 5건/33 SQL statements, 초과 시 전체 대기; 실제 무료 한도 실측값 아님. 실제 사용자 설정으로 확정한 제한 아님.
- 신규 로컬 모의 시험 1/1 통과(누락·중복·stale 대상, 미확인, 상한, 중간 SQL 장애 rollback, 성공 및 tombstone). 변경 경로 전체 로컬 테스트 9/9. 이전 연구 자체를 반복 검증하지 않음.
- 기존 화면과 인증 session을 새 클라우드 controller에 연결하는 독립 Chromium 하네스 추가. A 프로필 작성 -> B 독립 프로필 조회 -> 잘못된 키인 C 프로필 잠금; 실제 기기 대신 서로 독립적인 모의 브라우저 프로필과 SQLite D1 binding 모의. 로컬 Chromium 실행 파일(/usr/lib/chromium/chromium) 누락으로 실행 실패; 소스 문법 및 화면 변환 확인. 공개 저장소 표준 GitHub Actions에서 브라우저 실행하도록 신규 job 추가. CI 통과 전 UI 검증 완료로 표시하지 않음.
- 2027-01-01 Cloudflare 플러그인 연결 화면과 별개로 account subscriptions GET 권한 부족이 다시 확인됨. 재인증 요청 표시. 실제 무료 플랜/잔여 한도, 운영 DB 및 key 복구, 실제 D1 acceptance, 실제 기기/운영 배포 미완료. 운영 main, 비밀키, 실제 자료 및 시세 API 변경/호출 없음.

## 독립 암호화 키 설정·복구 경계
- 직전 ed4a61cabaadfba50b41d1151f3168160bb8e098, CI 53125573826 두 job 성공. job 164510338416 로그: browser saved encrypted durable note, independent Chrome profiles recovered list/detail, wrong-key locked with no fallback, zero live fetch calls. 실제 기기나 실D1 검증은 아님.
- 신규 runtime factory: 신뢰된 별도 D1 binding, owner 및 독립 32-byte vault key 설정만 허용. 기존 token과 hex/base64 등 표현이 겹치면 차단. 명시적 synthetic 초기화와 일반 읽기/요청 분리; 일반 열기로 DB/owner 자동 생성 안 함. 로그인 토큰 변경과 암호화 키를 분리하며, 잘못된 키나 실행 중 binding/key 교체 차단. 기존 crypto 및 controller/owner gate 재사용.
- 신규 시험 1/1 로컬 성공. 초기화 확인 없으면 차단, 기존 DB alias·인증키 재사용 차단, 중복 초기화 차단, 토큰 변경 후 동일 암호화 ledger 읽기, 잘못된 키/실행 환경 변경 차단 및 원본 불변. 키는 합성 fixture이며 실제 키 생성/보관/변경 없음.
- 실제 무료 계정 확인 후 별도 권한 및 안전한 키 보관/백업 지점 마련 필요. 독립 rollback anchor, 키 회전/migration/복구 절차 실환경 검증, quota reservation, 실제 D1과 운영 기기 검증 미완료. 운영 main·Worker·데이터·인증 변경 없음.
