# IEUM INVEST — 투자일지 무료 사용량 예약 경계
박정호 / AI 보조 이음. 2027-01-01 KST.
- 복구 기준 개발 7fb6ba638ace0d7e1ea7f76cbfc88d34e61012e3 (CI 53125794079 성공), 운영 c077ed4412af9f2946864c3000b812fb6289ef6a.
- 기존 note-owner-vault-budget 및 free-quota-plan 정책 재사용. 신규 D1 binding 모의 예약 경계: journal action별 증거 일치, 무료 플랜 검증, CPU/저장/Worker/읽기·쓰기 예산, 원자적 다차원 예약, 비용 근거 및 동일 계정·기간 확인. 기존 예약과 계정 사용량 증거는 중복 제외 전제. 예약 비용 자체도 근거에 포함해야 함.
- 로컬 SQLite D1 계약 모의 2/2 신규 검증 성공: 동시 예약에서 한도 초과 방지, 요금제 미확인/비용 불명/증거 겹침/액션 불일치/오래된 증거/기간 변경/중복 요청 차단. 실제 D1 계정 또는 사용량 실측이 아님. 예약은 연구용이며 실제 실행/스토리지 승인 반환 없음. 1000개 모의 상한 및 자동 reset/settlement 금지; 실제 reconcile/settlement, provider adapter 비용, provider quota, runtime 연결은 후속 조건.
- 사용자 제공 화면은 Observability Free (0.5 GB/일, 7일 보관), Workers/D1 구독 증거 아님. 브라우저 Cloudflare 로그인 화면 확인, account subscriptions 읽기 권한 부족 기존 증거 유지. 실제 운영 플랜 확인 전 운영 적용/새 인프라/비용 가능 호출 금지.
- 운영 및 실제 데이터/인증키/시세 API/PDF 무변경. 신규 단독 CI만 추가, 기존 모듈 tests 의도적 재실행 없음.

## Workers Free 상한 증거 반영
- 직전 복구 기준 89e17b6203a18aebd88f371ee87f3f488a2d722c / CI 53126978835 성공. 사용자 제공 현재 요금제 화면에서 Workers Free 확인: USD 0, 100,000 요청/일, 10ms CPU/요청, 하위 요청 50, Worker 100개, 계정 Cron 5개. D1 5GB 총계, 읽기 5,000,000행/일, 쓰기 100,000행/일, 최대 DB 10개. Observability Free 0.5GB/일, 보존 7일.
- 기존 예약 경계에 상한 초과 설정과 하위 요청 비용 누락/초과 차단 추가. 저장 상한은 보수적 5,000,000,000바이트. 화면은 최대 상한 근거일 뿐 실제 잔여 사용량, 비용, 권한, 검증 시각의 근거로 승격하지 않음. 기존 증거·예약 정책 그대로 유지.
- Cloudflare 연결 읽기 시도: D1 목록 HTTP 401(메타데이터 읽기 권한 부족), Workers 목록 HTTP 403(메타데이터 읽기 권한 부족). 실제 데이터 조회/쓰기 없음. 실제 잔여 사용량 및 adapter 비용 근거, 재조정·정산, 실제 기기 동기화 검증과 운영 반영은 미완료. 결제 전환 불필요, 운영/시세 API/키/PDF 변경 없음.

## 계정 사용량 화면 증거 및 다음 운영 연결 조건 (2027-01-01 KST)
- 직전 복구 기준 e7b823ca5fcf9f3522c2f8abd2e8364cb48563a5; CI 53127743206 성공. 사용자가 제공한 Cloudflare 계정 화면의 일일 수치: Workers 1,371/100,000 요청(1.371%), Observability 1,400/200,000 이벤트(0.70%), 월간 빌드 0/3,000분. 월간 CPU 합계 약 9.05k ms로 요청별 최대 CPU 근거는 아님.
- D1 계정: 3/10 DB, 약 16.98k/5M 읽기 행(약 0.3396%), 27/100k 쓰기 행(0.027%), 270.34kB/5GB 저장(십진 단위 약 0.0054%). 기존 DB 세 개 유지, 실제 자료 조회·변경 없음. 계정 화면상 여유 확인; 수치는 표시 당시의 스냅샷이며 관측 시각 초 단위·미반영 사용량·동시 실행량·개별 요청 비용은 입증하지 않음. 런타임 verified 증거로 주입 금지.
- 무료 플랜 및 화면상 사용량 확인 단계를 종료. 기존 연구 모듈과 독립 Chromium 검증 재사용. 실제 D1 격리 시험을 위해 기존 세 DB에 쓰지 않는 별도 시험 binding, 안전한 별도 시험 키, 접근 권한과 실제 비용 측정 경계 필요. 현 연결의 D1/Workers 메타데이터 읽기 권한 오류가 해결되기 전 리소스 변경·배포 금지. 운영 main, 실제 데이터/키, 시세 API, PDF 무변경. 기존 진단 연구의 Analytics 결과 또한 추정치이며 실행 승인이 아님. 추가 요금제 확인이나 기존 검증 재실행을 요청하지 않음.

## D1 실제 시험용 결과 메타데이터 수집 경계
- 복구 기준 43977f99517b471c7661505375beca8cb85f505f. 사용자 Cloudflare 대시보드 로그인 화면과 별개로 작업 브라우저는 로그인 전 상태. 기존 연결 권한 부족 유지. 실제 시험/배포 없음.
- 신규 독립 meter: 기존 D1 binding prepare/batch 전달, 반환 D1Result.meta.rows_read, rows_written, size_after, total_attempts 집계. 추가 DB 요청 없이 측정. 누락/재시도/실패는 불완전 표시, 성공한 저장을 측정 오류로 재시도시키지 않음. SQL/인자/결과 내용 미노출. 계정 저장 총량, CPU, 미래 요청 비용, 잔여 사용량, 실행 승인으로 해석 금지. 공식 계약: https://developers.cloudflare.com/d1/worker-api/return-object/ ; https://developers.cloudflare.com/d1/observability/metrics-analytics/ .
- 신규 로컬 fixture 2/2 통과, 실제 D1 실측 아님. 기존 D1 core/tests 미변경, 별도 신규 CI. 승인된 독립 시험 binding에 연결하고 provider 결과 확인 및 CPU 측정은 미완료. 운영 main/실데이터/키/시세 API/PDF 무변경.

## 기존 투자일지 런타임과 D1 측정기 연결
- 복구 기준 445f09f678cac8beb3cc1915135cbbee641882c7, CI 53129248541 성공. 신규 독립 metered runtime factory는 기존 storage/controller/owner auth/runtime 및 D1 meter를 변경 없이 조립. raw DB alias 및 교체 차단, 신뢰된 환경의 키/플래그 변경은 기존 런타임 검사를 통과해야 함. 측정값은 HTTP 응답에 노출하지 않음.
- 신규 통합 모의 시험 1/1 로컬 성공: 초기 개방 읽기 집계, 잘못된 인증은 추가 DB 호출 없이 거부, 목록 및 저장 반환 유지, 실제 호출 수와 집계 일치, DB alias 전환은 추가 호출 없이 차단. SQLite 및 합성 D1 meta fixture이며 실제 provider 비용 또는 기기 검증이 아님. 기존 테스트는 별도 재실행하지 않음.
- 실제 D1 binding/Workers 권한 확인 및 시험 리소스 생성, 계정 잔여량·CPU·요청별 비용 실측, 운영 배포 미완료. 기존 DB/인증키/실제 데이터/main/시세 API/PDF 무변경. 기존 권한 장애 미해결; 신규 무료 계정 확인 반복 없음.

## 독립 Cloudflare 실제 시험 배포 준비 패키지
- 복구 기준 dfc36011e585aade5930b16773946e24e3c0daa5, CI 53130198062 성공. 기존 Worker/런타임/미터/schema 재사용. 별도 후보 ieum-note-stage-20270101: 13개 모듈 경로, 기존 schema + 시험 marker, API multipart metadata, nodejs_compat, D1 database_id 자리표시자, 기본 비활성화. 공식 API schema로 deprecated id 대신 database_id 확인. 문서 https://developers.cloudflare.com/workers/configuration/multipart-upload-metadata/ .
- 별도 시험 키 및 인증만 허용, 운영 binding/PORTFOLIO_SYNC_TOKEN 있으면 차단. 기존 owner auth 재사용, DB 호출 전 인증, 시험 marker 원자적 1회 claim, 고정 합성 일지 저장/별도 런타임 목록 확인 및 누적 D1 meta. 임의 본문/실데이터 없음. 결과 불완전/부분 수행 시 자동 재실행 없음. 실제 DB id와 별도 키/토큰은 제공되지 않았으며 배포 자동화 없음. 신규 로컬 모의 통합 1/1 성공, 패키지 생성 및 문법 확인. 실제 Cloudflare CPU 10ms 및 D1 메타·런타임 동작은 미검증.
- 작업 브라우저 로그인 오류 지속, 기존 Cloudflare 권한 제한 유지. 새 시험 DB/Worker 생성, 비밀값 설정, 활성화/1회 실측은 권한 및 비용 안전조건 확인 필요. 기존 운영 main/실자료/인증키/시장 API/PDF 무변경.

## 실제 시험 DB 생성 증거 및 Dashboard용 단일 Worker 파일
- 복구 기준 fece8405c8a2ae23d53a0ff501d6adc63a4fff14, CI 53130752237 성공. 사용자가 Cloudflare 화면에서 ieum-note-stage-20270101 생성(0 tables/12.29kB), 기존 schema+marker SQL 실행 성공 화면 제공. 테이블 5개 및 claimed=0 실제 조회 결과는 별도 확인 필요. 기존 DB 세 개 변경 없음.
- 신규 단일 Worker 번들 생성기: 검증된 13개 모듈을 의존 순서로 격리 조립, node:util 외부 import 유지(실환경 nodejs_compat 필요), 실행/배포/secret 저장 없음. Dashboard에 한 파일로 적용 가능하도록 준비, 기본 disabled/별도 시험 인증/1회 marker 정책 유지. 로컬 생성 결과 101575 bytes, Node 구문 확인 및 번들 대상 신규 통합 모의 시험 1/1 성공. 실제 Worker runtime/CPU 및 D1 비용 확인 미완료.
- 플러그인 재연결 후에도 account:read 범위만 부여되는 권한 장애 지속. 사용자가 Dashboard에서 시험 DB를 생성/초기화; Worker는 별도 리소스만 구성하고 실제 활성화·비용 안전조건 확인 후에만 1회 수행. 운영 main/실제 자료/기존 인증키/시세 API/PDF 무변경.
- CI 53132002647의 STALE_BUNDLE 원인: 로컬 기존 Worker 소스 끝 개행 1개 차이. CRLF/끝 공백 정규화로 결정적 생성 재확인, 변경 대상은 bundle generator 및 생성 파일만. 로컬 --check 및 신규 bundle 통합 시험 1/1 성공. 재검증 전 배포 금지.
## 실환경 1회 시험 장애 및 사전진단 보완
- 복구 기준 7448d6b1fe8a7e3a621eb52b47760c4ea6a74302, CI 53132121759 성공. 사용자 Dashboard 시험 Worker와 D1 binding 구성 및 별도 Secrets 등록, 배포 화면 37bd1722. 실제 공개 GET WAIT 확인. 사용자가 1회 POST 실행 시 HTTP 503. 실제 시험 DB 읽기 결과 claimed=0, owners=0, heads=0, revisions=0. 저장 전 차단이며 정확 원인은 기존 응답만으로 확정 불가. 운영 자료 및 기존 키 무변경.
- 시험 진입점 한정 수정: null 및 빈 POST stream 허용, 본문 유입 거부; 비활성 상태에서 인증된 preflight 요청으로 config/auth/body 확인 (D1 0회, 쓰기 없음), one-shot 실패 phase의 제한된 코드만 반환. 이전 claim/save/read/meter/storage 및 운영 코드 유지. 신규 bundle 통합 시험 1/1 성공 (disabled, empty body, 인증 실패, preflight 0 DB, 본문 거부, 동일 one-shot 규칙). 실제 장애 원인 확정 및 실제 저장·조회 성공 미완료. 사용자 시험 Worker에만 새 번들 적용 필요. 추가 비용 및 운영 배포 금지 유지.


## 2027-01-01 KST 실제 격리 시험 관측 및 재잠금
- 사용자 PowerShell 인증 POST preflight 성공: STAGING_PREFLIGHT_READY, enabled=false, providerCalls=0, researchOnly=true, executionAuthorized=false. Dashboard HTTP 401의 정확한 원인은 미확정.
- 사용자 1회 합성 fixture 시험 응답 STAGING_FIXTURE_OBSERVED / D1_METADATA_OBSERVED: batches=8, statements=17, rowsRead=9, rowsWritten=12, maxObservedDatabaseBytes=49152, pending=0, retried=false, additionalProviderCalls=0. verified=false, executionAuthorized=false, storageAuthorized=false 유지. 전체 DB 크기이며 일지 단건 크기 아님. 실제 사용자 화면 증거 기반, 독립 API 재검증 아님.
- 사용자 Dashboard 설정 화면에서 IEUM_STAGE_ENABLED=false 복원 확인. 실제 재잠금 HTTP 검증은 미실행. 시험 재실행/marker 초기화 금지. 운영 배포 및 실제 데이터 변경 없음. 소스 복구 기준 8b771d332cb0a98b69bcd7937e8f67826d9d0465 (CI 53135334231). CPU/청구 및 실제 기기간 사용자 UI 검증 미완료. PDF 보류 유지.

## 실제 Worker CPU 관측 (2027-01-01 KST)
- 사용자 Observability 상세 화면 21:42:08.296: POST /ieum-note-stage/once, HTTP 200, outcome ok, cpuTimeMs=30, wallTimeMs=1076. 기존 확인 Free CPU 기준 10ms 대비 3배. 통합 초기 provision/open/save/independent open/list/meter 시험이며 일반 일지 단건 비용으로 환산 금지. HTTP 성공은 청구 없음 또는 무료 운영 적합성의 증거 아님.
- CPU 관측 단계 종료. 무료 운영 승인 보류. 기존 성공 시험 재실행 금지, marker 초기화 금지, disabled 유지. 초기화와 일반 action별 CPU 비용 분리 및 무료 경계 검토 필요. 실제 청구 미확인. 운영 main/실데이터/키/시세 API/PDF 무변경.

## Parent quota integration checkpoint
Reuse NOTE_CPU_ACTION_DESIGN_20270101.md recovery f57c673 and 7646157: optimized provision 5ms (old 14ms), prior save 6–10ms/list 3–7ms, all staging gates false. Cross-version history is not same-version approval. No further CPU optimization or repeat trial without new defect/approval. Parent blockers remain: current account usage evidence freshness, action cost reservation/settlement integration (including reservation overhead), same-version evidence, actual device acceptance, production approval. Prior account snapshots are not current quota. Prior D1/Workers connector permission failures remain; do not repeat. Prioritize offline reservation settlement contract inspection before any live trial; no new DB, no market API, no production changes, PDF deferred.

## Synthetic settlement hold recovery
Recovery 4d7c4656056a0c8fcfea3d1fb780d61bef22da4d; CI 53155037369, 53155037344, 53155037330 successful. Existing reservation module adds atomic settlement record and retains max(reserved, observed) per dimension; duplicate settlement rolls back, missing reservation and invalid synthetic evidence rejected. Local SQLite only; no actual provider settlement, quota release, migration or authorization. Settlement overhead must be included in future measured cost. Next reconciliation must prove provider inclusion and preserve replay protection; no automatic reset or release on stale evidence. Production locked, PDF deferred.

## Synthetic observation floor recovery
Recovery 68283e740b04eba7c88f3bdecffaec2a61d49d9c; CI 53155323616, 53155323742, 53155323643 successful. Atomic scope watermark rejects older snapshots across reservation instances. No release performed. Equal timestamp does not establish identical snapshot content; provider inclusion, snapshot identity, period and settlement overhead must be resolved before release. Synthetic evidence only, no actual provider authentication or migration. Production locked, PDF deferred.

## Snapshot consistency recovery
Recovery 686a5d0db072d0024a810e437cc98173a18d2e83; CI 53155556056, 53155556971, 53155556024 successful. Accepted reservation atomically binds normalized quota values to timestamp; conflicting same-time values rejected, equal floor replay preserves identity. Synthetic SQLite only. No provider inclusion evidence, no release, no actual migration. Close snapshot consistency subunit. Do not add further speculative checks without a concrete provider reconciliation contract; retain holds until inclusion can be established. Production locked, PDF deferred.

## Provider reconciliation boundary — paused, not approved
Existing ANALYTICS_RELEASE_AUDIT.md records bounded authenticated diagnostic candidate 5438d20 and CI 52339201563; live GraphQL response/permissions unverified in that record. Account aggregate screenshots and per-request staging observations do not establish inclusion of a particular settled reservation in all quota dimensions. No automatic release or reset, no further speculative ledger features. Preserve recovery 686a5d0/d5589d2 and existing holds. Resume only with authorized provider evidence and an explicit inclusion contract, including accounting overhead. Other independent development may proceed under DEVELOPMENT_BASELINE_20270101.md; allocation screen record confirms actual data wiring remains pending. No production, API, DB or PDF changes.
