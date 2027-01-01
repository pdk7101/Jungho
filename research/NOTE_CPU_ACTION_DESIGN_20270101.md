# IEUM INVEST — 작업별 CPU 측정 설계
박정호 / AI 보조 이음. 2027-01-01 KST.
기준 60ec1ae0cdc58f9471544d0083d6721a0fb0aba7. 기존 성공 one-shot 재실행 및 marker 초기화 금지.

## 실제 소스 분석
research/note-staging-dashboard.mjs 모듈 9/10/11/12: provision은 별도 함수이며 일반 open은 원장 복호화 및 검증을 수행한다. 통합 시험은 claim, provision, open, save, 독립 open, list, meter를 포함한다. 30ms는 이 전체 요청의 CPU이며 각 단계 비용은 미확정. wallTime 1076ms를 CPU로 사용하지 않는다.

## 신규 측정 계약 (설계, 미구현)
- 기존 fixture 보존. 별도 승인 전 실제 요청/새 리소스/기존 marker 변경 없음.
- 초기화와 일반 save/list를 분리하여 각 요청의 provider cpuTimeMs, outcome, HTTP status, script version, action, D1 meta를 대응시킨다. 사전진단 및 기존 로그는 참고용이며 일반 action 비용으로 전용하지 않는다.
- 일반 action은 실제 요청 경계에서 인증, open, action, 응답 비용 모두 포함. 인증/원장 검증/암호화/격리 생략 금지. 측정값 누락은 WAIT. 클라이언트 wall time 또는 performance.now를 provider CPU로 대체 금지.
- 기존 확인 Free 10ms 기준을 보수적 승인 경계로 사용. 단일 성공 또는 평균만으로 상한을 보장하지 않는다. 초과/미확인 action은 운영 활성화 금지. 청구 및 계정 잔여량 별도 확인.
- 독립 모듈 우선, 기존 crypto/storage/controller/meter 재사용. 운영 main/실데이터/키/시세 API/PDF 무변경. 실제 검증 전 추가 비용 발생 가능 작업 금지.

## 신규 판정 모듈 구현 및 CI 완료
- note-cpu-action-evidence.mjs b481eae, 전용 테스트 9158391, CI 구성 및 복구 기준 5185724de9aa09c6eadb3d81e3ee151d5d6803e1. CI 53141408995 completed/success 확인. 기존 자동 Analytics CI 53141408866 success, 별도 재실행 없음.
- 작업별 최소 3개 표본은 잠정 연구 기준. provider 출처 표시는 입력 계약이며 실제 출처 인증이 아님. 10ms 초과/불완전 자료 차단, 통과도 운영 승인 아님. 실제 action별 요청 측정 및 CPU 절감 미검증. 기존 시험 재실행, marker 초기화, 운영 배포 금지 유지. PDF 보류.

## 오프라인 로그 변환 연계 검증
- 신규 adapter 07b78e8, 테스트 9667edb, 복구 기준 0a1ee2077b4f9dd13286185453dfd79a6478381c. CI 53141626430 completed/success, 자동 Analytics 53141626334 success. 합성 로그 검증이며 실제 Cloudflare schema/export 및 출처 인증 미확인. 기존 once 통합 관측을 개별 action으로 전용하지 않음. 실제 action route 미배포, CPU 절감 미검증. 기존 fixture 재실행 및 운영 변경 금지.

## 독립 목록 조회 경로 안전성
- 구현 317ae8b, 테스트 6a89996, 복구 기준 1ce82b33f283fddeef698b3458d1aa7fc759e19c. CI 53141869352 completed/success, 자동 Analytics 53141869267 success. 비정상 요청 차단 및 D1 호출 0회 검증. 정상 조회 성공, 실제 D1 무쓰기 및 provider CPU 실측은 미검증. 기존 fixture 및 marker 보존, 배포 잠금 유지.

## 독립 목록 정상 조회 통합 검증 완료
- 088ee45 SQLite 합성 암호화 fixture 통합 테스트, CI 53142125030 실패: SQLite ArrayBuffer bind 불가. 테스트 어댑터만 Uint8Array 변환 수정 9d9632dca41a1c16773b13dc3c71c889383f4b31. CI 53142210928 success, 자동 연계 53142210872/53142210965/53142210985 모두 success. 정상 조회 및 SELECT-only/rowsWritten=0 로컬 검증 완료. 복구 기준 9d9632d. 실제 Cloudflare D1 무쓰기/CPU 및 배포 미검증. 기존 fixture/marker/운영본 보존.

## 독립 저장 로컬 검증 완료
- 구현 704cdf3, 시험 b40daf0, 복구 기준 c425e8a1a96186d4ff31e1e1697d1c22777b8599. CI 53142422347 success, Analytics 53142421705 success. 별도 합성 SQLite vault 저장, 잠금, 기존 조회 DB alias 차단, 재요청 시 revision 1 유지, rowsWritten>0 검증. 실제 D1 신규 생성/배포/CPU 측정 없음. 별도 DB 바인딩은 후보 설계이며 실제 자원 생성 승인 아님. 기존 marker 및 운영본 보존.

## 실측 실행 전 자원 및 표본 정책 보류
기존 assessor는 provision/save/list 각각 동일 scriptVersion 3개 이상을 요구한다. 현재 provision은 일회성이고 save는 동일 ID expectedRevision=0이므로 재실행은 정상 표본이 아니다. 기존 fixture/marker 재설정 또는 새 D1 반복 생성으로 표본을 채우지 않는다. 먼저 기존 격리 DB의 별도 합성 owner 활용 가능성과 독립 route bundle을 검토한다. 초기화는 별도 단발 관측으로 표시하고 일상 작업 표본과 혼합하지 않는 정책 변경이 필요하다. 현재 30ms 통합 관측은 개별 작업 증거로 재사용 금지. 실제 실행/배포 승인 없음.

## CPU 표본 정책 구현 및 검증 완료
- d9ad1fb 정책 구현, 4b111247004ecd90a1df14870508890cd5e1ba40 테스트/복구 기준. CI 53142773220 success, 연계 53142773280/53142773241 success. 초기화 1회, 저장/조회 각 3회 최소 표본, 10ms 초과 차단 및 권한 비활성 검증. 9→7은 요구 표본 수 감소이며 실제 CPU 절감 아님. 초기화 단발 관측은 반복 안정성 보장 아님. 실제 provider 측정/배포 미완료.

## 통합 action router 안전성 완료
- 구현 84d7d13, 시험 b9e0c39, 복구 기준 ba442d54c7ef5af00758003ba433d76f016548a6. CI 53143387219 success, Analytics 53143387183 success. 기존 once 차단, 동시 활성화 차단, production alias 차단, preflight 성공 및 DB 호출 0 검증. 정상 save/list는 기존 독립 검증 재사용; router 경유 정상 저장/조회 및 provision route, bundle, 실제 provider CPU는 미검증. 배포 없음.

## 초기화 및 통합 모드 검증
- 초기화 구현 955dcab, 복구 b701313, CI 53143595246 success. 통합 연결 7dd5492, 복구 1832e24fd7c9fb40cd067d3f85f4d818917168fe, CI 53143790235 success. 인증 실패 및 상호 배타 모드 검증 완료. 정상 provider 실행 및 통합 정상 저장/조회 미검증. 저장 표본 3회와 고정 ID 1회 제한 충돌, 별도 DB 요구 해결 전 배포 금지. 기존 staging package CI 53143790226 확인 시 진행 중.

## 저장 표본 3개 확보 검증 완료
- 구현 d9e51ee, 복구 c3bcf1589b90fa3ff92ccc08687cc818ecbe16a4. CI 53144007985 success, 연계 53144008004/53144007990/53144008007 success. 고정 합성 ID 3개, 각 expectedRevision 0, 중복/범위 외 표본 거부 및 최종 revision 3개 로컬 검증. 실제 CPU 미측정. 별도 DB 요구 및 표본별 환경 설정 변경 부담 해결 전 배포 금지.

## 추가 DB 없는 격리 설계 결정
- runtime.mjs 및 d1-storage.mjs 실제 소스 확인: owner PK, head/revision 복합 PK, owner 조건 조회/갱신, 초기화 INSERT UNIQUE 및 원자 batch. 기존 격리 DB 안에서 고정 write owner를 분리하는 방식 채택 후보. 기존 list owner 및 once marker 변경 금지. 단순 binding 객체 동일성은 실제 DB identity 증명이 아니므로 배포 시 기존 격리 DB ID 확인 필수. 공통 stage binding만 허용하고 production alias 및 기존 별도 write binding 혼용 거부, 명시적 shared fixture mode 기본 잠금. guard 테이블은 공용이므로 동시 요청/원자 batch 검증 필요. 기존 암호화 및 storage 모듈 변경 금지. 구현/검증/실측 미완료.

## 공유 DB 순차 격리 검증 완료
- 구현 c47d144/378e151, 복구 21164a57ac4c7433c8063e08e6905e4f4cfb1ebf. CI 53144292188 success, 연계 53144292169/53144292248/53144292224 success. 단일 SQLite 합성 DB 내 기존 owner 암호화 행 전후 동일, 독립 owner 초기화 및 3개 저장, 기존 목록 조회, 혼용 거부 확인. 실제 D1 동시성/DB identity/CPU 미검증. 추가 DB 0은 설계 목표이며 실제 배포 없음.

## 공유 DB 로컬 동시 요청 검증 완료
- 복구 74387238126d5295276c5c0be455f35fb986b325, CI 53144450461 success, 연계 53144450451/53144450472/53144450460 success. Promise.all 동일 ID 저장 2건 중 1건 성공/1건 거부, 독립 owner 조회 성공, 기존 암호화 행 동일, 최종 3 revision. SQLite 동기 transaction adapter 기반이며 실제 D1 분산 동시성 증명 아님. 기존 DB 추가 생성 없는 로컬 구조 검증 종료. 표본별 설정 변경 최소화 및 실제 bundle/provider 측정 미완료.

## 요청별 표본 선택 검증 완료
- 구현 a160a7d, 복구 efa49cd20c57b661944788c0e729b8ae4fe316c5. CI 53144671314 success, 연계 53144671285/53144671295/53144671348 success. X-IEUM-Stage-Sample 1~3, 기존 환경 설정 호환, 충돌/인증 실패/범위 외/중복 차단, 동일 환경에서 2/3 표본 저장 확인. 표본 간 환경 변경 2→0 설계상 개선. 실제 배포 및 CPU 측정 없음. 통합 패키지 신규 entrypoint 필요.

## 통합 측정 패키지 생성 검증
- 생성기 9986f5c, 복구 41f42317f463803af326cb34792216d245b4ee24. CI 53144851043 success, 연계 53144850961 success. 기존 bundle check, 신규 --actions 생성 및 재현성 check, bundle import/once 503/executionAuthorized false, artifact upload 1일 보관 성공. 정상 action route 통합 및 동일 scriptVersion 측정 설정 미완료. 실제 배포 없음.

## 동일 환경 통합 실행 검증 완료
- router 1b69918, 복구 5ab28e257d0dca7f1fbef02d971f0975a48d3026. CI 53145031120 success, 연계 53145031088/53145031095/53145031101 success. 동일 env에서 provision 1/save 3/list 3 성공, 중복 저장 및 혼용 설정 거부, 기존 owner snapshot 동일. SQLite source router 검증이며 생성 bundle은 기본 잠금 검증만 완료. 실제 provider CPU, D1 identity, 배포 승인 미완료. 통합 모드의 실제 시험은 별도 승인 전 금지.

## 최종 생성 패키지 통합 검증 완료
- 복구 783940a0b72f41fcfc4e1c46275a07af2bc3fce4, CI 53145251564 success, 연계 53145251533 success. 생성 bundle에서 동일 env 1 provision/3 save/3 list, 중복 거부 및 기존 owner 보존 검증. artifact 1일 보관. 로컬 개발 종료. 실제 시험 Worker 배포 및 D1 물리 ID 확인, provider CPU 측정은 별도 승인 필요. 운영 배포 금지, 기존 once 잠금 유지. 30ms 복합 측정은 개별 CPU 증거 아님.

## Provider trial interruption and bounded empty POST correction
- Dashboard evidence: isolated D1 7415d5b4-702a-4379-9e1b-e5476337bbc3, baseline 49152 bytes displayed 49.15 kB; prior version 6b57c09c, package deployment 98376b64. Provision attempt HTTP 503, outcome ok, CPU/wall 1ms, script version 0a4fa570-ef57-4aa0-ad72-2f77113129ba; content-length 0 and form content type. No successful sample; remaining six not sent. User restored both enable flags false. Empty stream mismatch is a hypothesis, not confirmed provider cause. Correction a2cd895 and recovery e073fa6395579c8656e4b06a202902d6f3cf4470, CI 53148731755/53148731922/53148731728/53148731917 all success. Before any retry, read-only check of fixed write-owner existence required. No reset, no production deployment, no provider calls by this development step.

- User dashboard read-only SQL evidence: SELECT COUNT(*) AS provisioned FROM ieum_note_sync_owner WHERE owner = 'ieum-stage-write-fixture' returned 0 (query 0.93ms). Fixed owner absent; no reset required. Corrected package may be deployed to isolated Worker with both enable flags false; actual provider cause remains unconfirmed. No request sent by this step.

## Corrected provider trial, 2027-01-01 KST
- User dashboard corrected deployment a3458f07; PowerShell ALL 7 REQUESTS COMPLETED (1 provision, 3 save, 3 list). Last list D1 metadata: batches 2, statements 3, rowsRead 4, rowsWritten 0, database bytes 49152, pending 0, retried false, additionalProviderCalls 0. Both enable flags restored false, shared fixture true; Free plan displayed. Seven info POST events at 23:09:35.247 through 23:09:38.114 KST. Last list provider sample: HTTP 200, outcome ok, CPU 3ms, scriptVersion 5f0c8cda-163d-4441-903c-a606cdb7a844, requestId e7ad68245cfae636393841c3dbf7e09e. Remaining six detailed CPU samples pending; no final free-operation authorization, no repeat requests, no production deployment. Corrected trial succeeded but exact original rejection mechanism not independently isolated.

## Final provider CPU evidence (2027-01-01 KST)
User dashboard table confirms same scriptVersion 5f0c8cda-163d-4441-903c-a606cdb7a844, all HTTP 200 and outcome ok. Chronological samples (action, CPU ms, wall ms, requestId):
- provision,14,226,82aa2f9f405dd886648a1df59a944b78
- save,10,452,fad60655823ac8c17cad50e5c93959c1
- save,6,436,adc9ea0b0f8bb9b9af4e199eec090486
- save,7,443,a523cee7227dce6cac91af4ba6f7ff29
- list,7,225,4c5455a9ec88d71962501155622c8849
- list,4,191,c7a2b612daeb3776f8dfc59c7c0aab97
- list,3,202,e7ad68245cfae636393841c3dbf7e09e
Conservative 10ms gate: CPU_LIMIT_EXCEEDED (provision 14ms); save mean 7.67ms, list mean 4.67ms, overall mean 7.29ms; six of seven within limit. Successful provider responses do not establish billing or future capacity. Preserve existing save/list implementation; investigate provision only, no repeat trial or fixture reset, both flags false, production locked, PDF deferred. Evidence transcribed from user dashboard, not independent API export.

## Provision-only crypto optimization recovery
Initial ledger sealing now derives only the encryption key, not the unused locator key. Runtime uses restricted sealOwner interface; ordinary save/list codec unchanged. Recovery ef3a86979e7ac448ec54988cc145df4dd3729db7; CI 53151656142, 53151656150, 53151656192 all successful. Compatibility, wrong owner/key/generation rejection and restricted interface verified locally. Key derivation count 2 to 1, not a measured CPU reduction. Provider baseline remains provision 14ms. Existing fixed fixture already provisioned: do not reset or replay. Actual provider CPU gate remains failed pending a separately approved safe measurement design. Both stage flags false, production locked, no paid resources or provider calls, PDF deferred.

## Optimized package recovery and next measurement gate
Package workflow e0093dfacabea02bbd640828b34546eae95a648d now rebuilds on cloud source changes; CI 53151908025 and 53151908037 successful. Historical checked-in bundle retained. Existing write owner already exists; current provision route cannot safely produce a new successful sample. Proposed next measurement: one explicitly approved fixed new synthetic owner in same verified staging DB, separate default-off gate, existing unique insert and authentication, no deletion/reset, no ordinary save/list replay. Compare new successful provision CPU with 14ms baseline, acknowledging single-sample variability. No new DB, deployment or provider request authorized by this record. Production and PDF gates remain locked.

## Independent optimized provision measurement recovery
Recovery 24b78e166bd4c0bdec1f930ae251fb22fc713069; CI 53152171196, 53152171223, 53152171193, 53152171123 all successful. Fixed synthetic owner ieum-stage-provision-opt-v1, default-off IEUM_STAGE_OPTIMIZED_PROVISION_ENABLED, shared staging DB only, ordinary actions and legacy once disabled, unique insert prevents overwrite. Local SQLite test confirms original owner unchanged, replay rejected, wrong auth and conflicting modes blocked. Actual deployment and one successful provider CPU measurement require explicit approval; verify new owner absent before request, restore gate false immediately, no retries, no save/list replay. No provider calls or production changes in this step. Baseline 14ms remains until measured; PDF deferred.

## Actual optimized provision observation (2027-01-01 KST)
User-approved isolated trial, package recovery 24b78e166bd4c0bdec1f930ae251fb22fc713069, artifact 18407171479. Screenshot confirms absent fixed owner before trial (count 0). One successful POST /ieum-note-stage/provision at 23:41:37.715 KST, HTTP 200, outcome ok, scriptVersion 301376ec-7427-4d02-bdfc-1ce8037a05f9, CPU 5ms, wall 214ms. Response STAGING_PROVISION_OBSERVED, batches 1, statements 1, rowsRead 0, rowsWritten 2, database bytes 49152, pending 0, retried false, additionalProviderCalls 0. Baseline CPU 14ms/wall 226ms; observed reduction 64.29% CPU, 5.31% wall. Single sample per version, not causal proof or capacity guarantee. Earlier save/list samples remain within 10ms but different script version; do not combine as same-version assessor pass. No replay or fixture reset. Latest editor screenshot d8cde9dc and GET WAIT do not independently establish gate false; explicit variable screenshot pending. Production locked, PDF deferred. Evidence transcribed from user screenshots, not provider API export.

## Optimized provision subunit closure
User settings screenshot confirms IEUM_STAGE_ENABLED=false, IEUM_STAGE_ACTIONS_ENABLED=false, IEUM_STAGE_OPTIMIZED_PROVISION_ENABLED=false, shared fixture=true, only existing IEUM_STAGE_DB binding, secrets masked, Workers logs enabled. Close initialization optimization subunit: observed 14ms to 5ms, one approved successful optimized request, no replay. Preserve recovery 24b78e1 and evidence 11f0e53. Cross-version save/list evidence is not a same-version full gate pass; production authorization remains false. No further initialization optimization or repeat measurement required absent new defect. PDF deferred until parent unit completion.

## Version-separated CPU history closure
Recovery 5f8153f9e826083907b0da33d00d3c2139b9414e; CI 53154691362, 53154691180, 53154691201 successful. Historical summary groups observations by exact script version, rejects duplicate request IDs and invalid evidence, never grants authorization. Original same-version gate unchanged. Old version remains CPU_LIMIT_EXCEEDED; optimized version provision 5ms alone remains WAIT for full gate. No repeat provider trial authorized. Close historical evidence management subunit; parent free-operation approval remains pending. Staging locked, production locked, PDF deferred.
