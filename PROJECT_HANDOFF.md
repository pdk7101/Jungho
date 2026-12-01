# 프로젝트 지속 개발 기준 및 인수인계
기준일: 2026-11-30 21:21 KST. 다음 작업 전 이 문서와 V17_DEPLOYMENT_CHECKLIST.md, 관련 최신 커밋을 읽는다. 이 문서는 기존 요구사항을 대체하지 않는다.
## 사용자 확정 원칙
- 기존 지시와 정상 기능을 보존한다. 변경 충돌, 운영 배포, main 병합, 비용, 보안 설정, 실제 데이터 변경은 별도 승인.
- 무료 운영, 노트북 OFF 자동 실행, 모바일 우선, 최소 클릭. 기존 인증정보 안전하게 유지하며 비밀값은 문서에 기록하지 않는다.
- 완료된 검사와 수집 데이터를 재사용한다. 변경 영향이나 신규 증거가 있을 때만 재검증한다. 캐시 기준일과 출처를 유지하고 오래된 가격을 최신으로 표시하지 않는다.
- 승인된 개발 범위에서 분석, 수정, 회귀 검증, 기록을 연속 수행한다. 사용자에게 직접 확인을 요청하는 것은 권한/접근 제한 또는 승인 필요 시만.
- 국내 최신 종가를 다음 장 시작 전 확보; KRX 실패 시 허용된 토스 종가 대체 경로 검토. 미확인 가격으로 매수 판단 금지. 미국 별도 수집. 신규 종목 확장 및 중복 제거.
## 현재 상태 (이전 대화 및 화면 보고 기준, 실시간 재조회 아님)
- 개발 브랜치 architecture-v17, preview jungho-v17-preview.pages.dev, 개발 Worker jungho-v17. 기존 main 유지.
- preview 읽기 전용 인증 및 캐시 조회, 국내/미국 공통 평가, registry 조회 연결 확인. 관련 검증 커밋 f072f4b, 7be3072, f661993. 기존 운영 Worker의 승인된 코드 반영은 완료 보고됨. 이후 변경은 별도 승인.
- 국내 예약 실행 및 HTTP 200 확인. 11/30 18:00 및 20:00 KST KR_SCHEDULED_DATE_CHECK 20261130 0 10, KR_SCHEDULED_FETCH 200 10. 이는 최신 종가 0/10과 저장 평가 10개를 구분해야 함을 뜻한다. 22:00 및 다음날 07:00, 08:30 예약 유지. 재실행 요구하지 않는다.
- 미국 11/27 저장 종가 5개 확인 보고. 11/30 미국 종가는 아직 장 시작 전 기준 미검증.
- UI 간소화 진행: 중복 인증/진단 패널 숨김, 분석 메뉴 통합. 최근 UI 커밋의 전체 CI 결과는 미확인.
## 미해결 및 다음 작업
1. 국내 최신 종가: private-portfolio-sync-worker.js scheduled 코드 확인 완료. fresh 집계는 body.rows 및 extraQuotes의 날짜/종목/양수 가격 검증. HTTP 200 자체는 최신 자료를 증명하지 않음. 공급원 원본 응답과 날짜 변환 경로를 구분 분석할 것. 실제 응답 미확보로 원인 미확정. 기존 예약 및 데이터 보존.
2. 국내 40거래일 자료 및 판단 신뢰도, 허용된 대체 공급원 검증.
3. V16/V17 평가 차이 13,362원(11/27 화면 기준) 원인 대조, 양방향 실기기 동기화 및 실제 증권사 잔고 연동 제약 별도 관리.
4. 최근 UI 변경 CI 확인 및 회귀 검증. 확인 불가 시 미확인으로 기록.
## 기록 규칙
작업마다 날짜, 파일/커밋, 변경 이유, 검증 증거, 미해결 사항을 갱신한다. 모의 검증과 실제 서버 검증을 구분한다. 이 문서에 계좌 세부정보, 토큰, 비밀번호를 넣지 않는다.

## 2026-11-30 21:27 KST 검증 갱신
- 사용자 제공 Actions 화면에서 #379 (4335eca), #380 (98e364a), #381 (a2b61ae), #382 (724a209) 성공 확인. 동일 SHA 재확인 불필요. 개별 테스트 로그는 미열람.
- KRX 원본 private-krx-etf-worker.js 확인: 기존 pageRows는 20일 달력 범위 평일 반복 조회, dynamicCloses는 별도 최근 3일 후보 조회. 당일 데이터 미확보 원인은 실제 응답 없이 확정 불가.
- a2b61ae: page=0&latestOnly=1 선택 기능 추가, 기존 기본 조회 유지. 724a209: 모의 공급원 회귀 테스트 추가. 아직 예약 수집 연결 및 실제 운영 배포 없음.
- 다음: 기존 D1 자료를 보존하는 예약 수집 연결 설계, 과거 보충 및 dynamic 경로 중복 최소화. 원본 Worker와 sync Worker 호환성 검증 후 별도 운영 승인. 기존 예약 변경 금지.

## 2026-11-30 21:31 KST 사용자 재확정
- 결과물 완성 속도 우선. 단계마다 사용자에게 다음 진행을 요청하지 않는다. 승인된 범위에서 개발·수정·테스트·오류 해결·기록을 연속 수행하고 실제 승인/접근 제한에만 확인 요청한다. 기존 무료 운영, 노트북 OFF, 데이터 및 비밀키 보존, 운영 변경 별도 승인 원칙 유지.
- cf65c05 예약 latest-only 연결(기본 비활성), 16082c2 모의 테스트, 08dabf0 dynamic 응답에서 당일 historyRows 추출 추가. 세 커밋 CI 미확인. 통합 저장 및 중복 호출 제거 미완료. 운영 변경 없음.

## 21:39 KST 통합 수집 개발 기록
- a8fa362 통합 예약 수집 연결, bca5ba8 모의 통합 테스트, 49b6d63 과거 수집 errors 필드 복구, a1ca664 기존 경로 복구 추가. 통합 DB 저장 성공 후에만 통합 결과 채택하도록 추가 보완. CI 실제 성공 미확인. KR_UNIFIED_SCHEDULED_AUTHORIZED 기본 비활성. 운영 배포 및 예약 변경 없음.

## 2026-11-30 21:40 KST 배포 준비
- 사용자 Actions 화면 #390 49b6d63, #391 a1ca664, #392 415bf22, #393 7e9602f 성공 확인. 동일 SHA 재검증 요청 금지. 개별 로그 미열람.
- 운영 반영 후보: private-krx-etf-worker.js 및 private-portfolio-sync-worker.js, 검증 기준 7e9602f. 먼저 KRX Worker 호환 코드, 다음 sync Worker 코드, 신규 플래그는 기본 비활성 유지. 두 Worker 호환성 확인 후 KR_UNIFIED_SCHEDULED_AUTHORIZED=true 별도 승인으로 활성화. 기존 토큰, D1, 바인딩, 예약 유지. main 병합 금지. 실패 시 신규 플래그 비활성화, 기존 경로 유지. 실제 최신 종가 및 호출량은 다음 예약 로그로 검증.

## 21:41 KST 운영 승인
- 사용자 명시 승인: 기존 데이터, 비밀키, 자동 실행 예약 유지 조건으로 두 Worker 검증 코드 운영 반영 및 호환성 확인 후 통합 수집 활성화. 기준 SHA 7e9602f. 직접 Cloudflare 배포 권한 없음. 실제 배포 미실행.

## 21:42 KST 배포 보고
- 사용자 두 Worker 배포 완료 보고. 실제 배포 버전 및 호환성은 독립 확인되지 않음. 통합 플래그 활성화 전 기존 preview 읽기 및 예약 로그 확인 필요. 기존 예약 22:00 유지.

## 21:48 KST 운영 회귀 장애
- 배포 후 모바일 통합 조회 중단(종목 목록 또는 연결 확인 실패), 키움 평가 미확인, 토스 과거 사진 평가. 기존 투자금/분배금 표시 유지. 새로고침으로 복구되지 않음. f072f4b와 7e9602f preview GET 처리 동일 확인. 원인 미확정. 신규 플래그 활성화 금지. 기존 정상 배포 버전 및 연결 설정 재사용 우선, 데이터/토큰 초기화 금지. 롤백 실행 여부 미확인.

- 21:50 사용자 재지시: 과거 해결 장애는 정상 버전/설정/검증 기록을 재사용하여 자율 복구 후 다음 작업 진행. 사용자 직접 조작이 불가피할 때만 요청. 운영 장애 시 기존 정상 배포 복구 우선, 새 기능 활성화 금지.

## 2026-11-30 21:57 KST 운영 복구 확인
- Sync Worker 장애 버전 d1e0f05d, 이전 정상 버전 591691cc 롤백 후 사용자 모바일 화면에서 11/27 공통 평가 복구 확인. 키움 평가 및 전체 합계 정상 표시, 누적 분배금 유지. KRX Worker는 신규 코드 배포 보고 상태. 통합 플래그 활성화 금지. 22시 기존 예약 유지. 동일 장애 재발 시 정상 버전 591691cc 우선 활용. 원인 미확정이므로 동일 신규 Sync 코드 재배포 금지. 사용자 직접 조작 요청 시 링크, 메뉴, 방법, 완료 기준 동시 제공.

## 21:57 KST 운영 복구 및 회귀 방지 기준
- 사용자 화면에서 sync Worker 591691cc 롤백 후 11/27 기준 토스/키움 평가 및 합계 정상 복구 확인. 장애 버전 d1e0f05d 재배포 금지. KRX Worker는 변경하지 않았다는 안내 기준이며 실제 버전 미확인. 원인 미확정, 통합 플래그 활성화 금지.
- 이후 배포 전 기존 정상 버전의 인증·서비스 바인딩·읽기 전용 registry/valuation/daily 경로를 실제 환경에서 검증하는 것을 필수 조건으로 한다. CI 성공만으로 운영 호환성 확정 금지. 정상 운영 기준 보존, 개발 환경 분리. 22시 기존 예약 유지. 사용자에게 이미 완료한 복구 확인 반복 요청 금지.

## 22:02 KST 모바일 UI 회귀 방지 요구
- 사용자 확인: 이전 해결된 세 항목 재발. 첫 화면 기존 KRX 실패 문구는 상세 진단으로 이동, 제목 한 줄 유지, 과거 참고 합계(토스 실계좌 미연결) 문구 간소화하되 가격 기준일 및 미연결 사실은 상세에 유지. 향후 UI 회귀 테스트 필수. 운영 Worker 591691cc 및 데이터/인증 변경 금지. UI 수정 자체는 아직 미완료.

## 22:10 KST UI recovery
- 8027855 and 8702bfd restore three labels. Source-level regression assertions appended to existing sync race suite; CI and actual mobile layout remain unverified. Do not claim fresh prices. Continue independent development steps without requesting next-step prompts; pause only for genuine access or approval blockers. No Worker deployment or data changes.

## 22:21 KST KRX evidence
- Production 22:00:53 KR_SCHEDULED_DATE_CHECK 20261130 0 10; 22:00:49 KR_DYNAMIC_SCHEDULED 20261130 10 10 0 (requested, validated, candidateMatched). Both routes lack current-date closes; actual upstream cause unknown. Added dev-only KRX_CANDIDATE_DIAGNOSTIC counts venue/date/total rows/date matches/requested/matched on incomplete candidate, no extra calls or secrets. Not deployed or CI verified. Existing schedules and production rollback unchanged.

## 2026-11-30 22:36 KST 이후 회귀 복구 및 KRX 진단 검증
- #407 (2e18e6e) V16 실패 원인: 기존 합계 제목 assertion이 사용자 승인 UI 간소화 이전 문구를 요구. 3600a3d에서 scripts/verify-investment-contract.js의 두 제목 기대값만 전체 평가 합계로 갱신. 손익 금액·수익률 검증 및 기존 UI 세 항목 유지. Actions #408 전체 success 확인 (46430195502).
- fc70223: scripts/verify-krx-dynamic-v17.mjs에 합성 응답의 원본/날짜/요청/일치 건수, 이전 거래일 fallback, 호출 횟수, 비밀값 미노출 검증 추가. #409 (46430294273) V16 및 V17 테스트 성공 확인; 전체 실행 상태 기록 시점 completed/success. 실제 KRX 원본 응답 원인 및 실제 모바일 화면은 미확인.
- 운영 Worker, 실제 데이터, 비밀키, 예약, main 변경 없음. 후속: 개발 진단 검증 결과와 실제 원본 증거 구분, 운영 배포·통합 플래그 활성화는 별도 승인 필요. 정상 운영 sync Worker 591691cc 유지.

## 2026-12-01 14:02 KST 국내 종가 실측 및 진단 보완
- #410 전체 성공 확인. 운영 Pages #716 (46528001774) 로그에 SCHD/AGNC/SPYM/CONY/SPCX 모두 20261130 Yahoo Finance 비공식 일봉 수집 확인. 실제 공통 평가 반영은 미확인. GitHub 공개 KRX 수집은 인증키 미설정 또는 승인 대기 안내 및 0/6; 운영 비공개 경로와 구분.
- 사용자 제공 Cloudflare 로그: 운영 sync 591691cc 유지. 07:00 KR_SCHEDULED_DATE_CHECK 20261130 0 10 및 FETCH 200 10; 08:31 KR_DYNAMIC_SCHEDULED 20261130 10 0 0, FETCH 502. 원본 my-private-krx 버전 60628ef9: POST dynamic HTTP 200 wall 30000ms, GET history?page=0 HTTP 502 wall 60000ms. 외부 지연/timeout 가능성 높지만 원본 응답 미확보로 확정 불가. 실제 최신 국내 종가 확보 실패, 판단 보류. 예약 실행 정상.
- 2637ce1: private-krx-etf-worker.js에 고정 분류 로그 KRX_UPSTREAM_FAILURE 및 KRX_HISTORY_UPSTREAM_FAILURE 추가. HTTP 상태, timeout, network_or_schema 구분; 비밀값·가격·원본 응답·임의 예외 메시지 기록 금지. 기존 응답 계약과 호출 횟수 유지. #411 전체 성공. 5fd5afb: 모의 HTTP403, timeout, 형식 오류 및 history 502/비밀값 미노출 테스트 추가. #412 V16/V17 및 안전성 테스트 성공 확인; 전체 실행 상태 기록 시점 completed/success.
- 다음 단계: 새 진단 코드 운영 원본 Worker 적용은 별도 승인 필요. 기존 sync Worker/예약/데이터/비밀키/main 유지, 통합 플래그 활성화 금지. 승인 전 실제 원본 장애 원인이나 국내 최신 종가 확보를 완료로 표시하지 않음. 동일 로그 재요청 금지.

## 2026-12-01 14:08 KST 원본 진단 배포 및 모바일 확인
- #413 전체 성공 확인. 사용자 승인 진행으로 검증 코드 (693b51d, Worker blob a922c2a)를 my-private-krx 편집기에 적용, 새 활성 버전 19dfc338 화면 확인. 이전 복구 기준 60628ef9. sync Worker 591691cc, 기존 예약/비밀키/데이터/main 변경 요청 없음. 실제 배포 소스 전체 바이트 및 비공개 설정 독립 검증은 불가.
- 사용자 모바일 화면에서 토스/키움 평가 및 합계·누적 분배금 표시, 제목 한 줄, 상세 진단 접힘, 간소화 합계 확인. 두 계좌 기준일 2026-11-27; 최신 국내 종가 및 미국 11/30 공통 평가 반영은 미확인. 계좌 금액은 문서에 기록하지 않음.
- 다음 기존 예약 18:00 KST 이후 my-private-krx의 KRX_UPSTREAM_FAILURE / KRX_HISTORY_UPSTREAM_FAILURE / KRX_CANDIDATE_DIAGNOSTIC 및 sync의 날짜 검증 결과 확인. 추가 수동 수집 또는 예약 변경 불필요. 미확인 가격 기반 매수 판단 금지. 미국 공개 일봉과 preview 읽기 전용 공통 캐시 갱신 경로 별도 검토.

## 2026-12-01 14:09 KST 이후 미국 공통 평가 자동화 개발
- #414 전체 success 확인. 기존 sync sharedValuation은 운영 origin GET 요청 시 미국 공통 캐시 갱신, preview origin은 저장된 캐시만 읽음. 기존 scheduled는 국내 수집만 수행. 따라서 미국 공개 일봉 #716 성공과 preview 공통 평가 최신성은 별개.
- 7a5b072: 개발 sync Worker에 US_VALUATION_SCHEDULED_AUTHORIZED=true일 때만 기존 평일 07:00/08:30 슬롯에서 공개 완료 일봉 기반 미국 캐시 갱신 추가. 기본 비활성, 국내 인증 및 수집과 독립, 공개 JSON 1회 요청, 별도 예약/브로커/시세 공급원 호출 없음. 기존 가격 날짜·환율 검증 및 신규 값 없으면 쓰기 생략. 실제 운영 캐시 미변경. 날짜의 정확한 완료 거래일 검증과 실제 환경 갱신 여부는 후속 확인 필요.
- 0463e29: 합성 모의 테스트로 비활성/저녁 제외, 오전 성공, HTTP 실패, 일봉 부족, 이전 가격 보존 및 투자 기록 미변경 검사. #416 (46581121828) V16/V17 및 안전성 테스트 성공; 전체 상태 기록 시점 completed/success.
- 기존 sync 591691cc 유지, 장애 재발 방지 위해 운영 Worker 배포 및 신규 플래그 활성화 금지(별도 승인 및 실제 호환성 확인 필요). KRX 18시 기존 예약 진단 결과 확인 우선. 실제 최신 미국 평가 반영 및 국내 최신 종가 확보는 미완료.

## 2026-12-01 14:12 KST 이후 미국 평가 갱신 안전성 보완
- #417 전체 성공. 3fd1313: 기존 scripts/us-close-calendar.mjs 및 us-close-retention.mjs의 거래일/연속 일봉 기준을 단일 파일 배포용 sync Worker에 내장하고 2026~2028 달력 동등성 검사 추가. 새 오전 US 갱신에서 정확한 완료 거래일 및 current 표시, 40개 연속 정상 OHLC, 중복 종목 제외, SPCX 상장일, 3일 이내 비미래 환율을 요구. 이전 가격 및 기준일 보존, 기본 비활성 유지. 기존 운영 GET/인증 및 국내 예약 변경 없음.
- #418 (46581433303) 기존 V16/V17 및 신규 안전성 테스트 성공 확인; 전체 상태 기록 시점 completed/success. 실제 운영 적용 및 캐시 최신성 미검증. sync 591691cc 및 KRX 진단 버전 19dfc338 유지. 다음: 정상 운영 읽기 계약과 개발 후보 호환성 검증 및 배포 승인 전 점검, 18시 국내 진단 로그 확인. 실제 데이터·비밀키·예약 변경 없음.

## 2026-12-01 14:15 KST 이후 최소 변경 미국 평가 배포 후보
- #419 전체 성공. GitHub 기준 f072f4b Worker blob 9ec941a와 7e9602f 및 현 개발 Worker의 fetch handler와 sharedValuation 함수 동일 확인. 7e9602f 이후 국내 unified/latestOnly 변경은 실제 운영 장애와의 인과관계 미확정.
- aa8c33d: private-portfolio-sync-us-only-candidate-v17.js는 f072f4b에 검증된 미국 오전 갱신 helper와 스케줄 분기만 추가한 별도 후보. 국내 통합/latestOnly 분기 제외. 역패치 Git blob SHA 일치 및 현 개발 후보와 preview 6개 GET 경로/잘못된 토큰/POST 응답 동등성 테스트 추가. #420 (46581727540) V16/V17 및 안전성 테스트 성공 확인; 전체 상태 기록 시점 completed/success.
- 중요: f072f4b는 GitHub 기준 소스이며 Cloudflare 활성 591691cc의 전체 바이트와 동일하다는 독립 증거는 없음. 운영 코드 원본을 읽기 전용으로 확보·비교하고 비공개 설정 변경 없이 실제 호환성 검증 후 별도 배포 승인. 이전 장애 후보 전체 재배포 금지. 현재 운영 Worker/데이터/비밀키/예약 변경 없음. 18시 KRX 실제 로그 확인도 유지.

## 2026-12-01 14:21 KST 운영 소스 대조 및 실제 발행 형식 호환
- 사용자 제공 활성 591691cc 전체 소스 381줄의 CRLF/마지막 개행 정규화 후 Git blob SHA-1 9ec941ad931f06e0d81158a77e5e812acf10f557 일치 확인. GitHub f072f4b와 동일. Cloudflare 편집기 최신 비활성 d1e0f05d는 KRX 원본 코드가 잘못 들어간 화면으로 확인; 운영에는 활성 591691cc 유지. 기존 활성 코드는 별도 변경 없음.
- #421 전체 성공. main의 scripts/update-us.js는 calendarKnown/expectedDate/closeStatus를 발행하지 않는 기존 형식임을 확인. 941272f: 신규/기존 발행 형식을 구분하고 발행 시각의 완료 거래일, 종가 기준일, 연속 40일봉 및 3일 이내 환율을 독립 검증하도록 양쪽 개발 Worker 보완. 실제 배포 후보 자체에 동일 예약 테스트 실행. #422 completed/success (46582583966). 실제 Pages 자료의 현재 환율 및 운영 캐시 갱신은 아직 미검증.
- 배포 후보는 private-portfolio-sync-us-only-candidate-v17.js (941272f), 기존 정상 국내 수집/읽기 인증 계약 보존 및 US_VALUATION_SCHEDULED_AUTHORIZED 기본 비활성. 운영 적용/플래그 활성화는 별도 승인 필요. 배포 시 파일 종류와 대상 Worker 재확인, 591691cc 롤백 기준 보존, 읽기 검증 후에만 활성화. 신규 예약/데이터/비밀키/main 변경 없음. 18시 KRX 진단 예정.

## 2026-12-01 14:36 KST 미국 자동 평가 운영 적용
- #423 전체 성공 확인. 사용자 승인 및 직접 조작으로 941272f의 private-portfolio-sync-us-only-candidate-v17.js (blob e6639445ed6abe1447e8a9bdde1db7da9c0d50fe)를 jungho-portfolio-sync에 적용. 화면에서 4d45d9af 활성 확인, 복구 기준 591691cc 유지. 이후 모바일 첫 화면의 기존 평가액·손익·분배금·UI 세 항목 유지 확인 (가격 기준일 11/27, 실제 조회 성공 여부 별도 확인 필요).
- 사용자 제공 변수 화면에서 US_VALUATION_SCHEDULED_AUTHORIZED=true 저장 확인 (프로덕션 일반 텍스트). 변수 추가 후 새 활성 버전 번호 및 전체 설정은 아직 미확인. 기존 예약/비밀키/투자 기록 변경 요청 없음. my-private-krx 19dfc338 유지. 새 예약 추가 없음.
- 다음: 배포 탭에서 변수 추가 후 활성 버전 확인. 12/1 18:00 이후 KRX 원본 진단 및 동기화 날짜 검증, 12/2 07:00 및 08:30 기존 예약에서 US_VALUATION_SCHEDULED / US_VALUATION_SCHEDULED_ERROR와 실제 미국 가격일 확인. 로그 성공만으로 최신 평가 반영 확정 금지. 컴퓨터 상시 가동 불필요. 자동 실행 실제 성공 및 국내 최신 종가 미검증; 추가 배포나 수동 수집 없이 확인 우선.

## 2026-12-01 14:37 KST 활성화 배포 확인
- 사용자 Cloudflare 배포 화면에서 jungho-portfolio-sync 활성 배포 7c337135 (US_VALUATION_SCHEDULED_AUTHORIZED 변수 추가) 확인. 이전 4d45d9af 및 591691cc 버전 목록 유지. 화면상 요청 0 req/sec, 오류율 0%는 실제 성공 증거 아님. KRX 원본 19dfc338은 앞서 확인한 버전.
- 다음 실측: 12/1 18:00 KST 기존 KRX 예약 진단, 12/2 07:00/08:30 기존 미국 평가 예약 및 가격 기준일 검증. 신규 수동 수집·예약·비밀키·데이터 변경 불필요. 추가 배포보다 실측 우선. 직전 문서 커밋 CI completed/success.

## 2026-12-01 15:36 KST 이후 상단 투자기록 관리 레이아웃
- 9e3c2bb: 개발 화면의 기존 편집 DOM을 복제하지 않고 상단 투자기록 관리 허브로 이동. 수량·원화 평단, 국내/미국 지급일별 세후 분배금 및 국내 누적 보정, 신규 종목 관리 링크를 한 영역에 배치. 기존 입력 이벤트/저장 키/중복 검사 유지; 불필요한 기존 신규 종목 머리말·중복 링크 제거(화면상 숨김), 세부 설정은 접힘. 실제 투자기록 삭제 없음.
- preview의 기존 클라우드 읽기 전용 정책 유지; 입력은 기기 로컬에만 저장될 수 있고 운영 입력 화면 링크 제공. 운영 쓰기 권한 활성화, Worker/main/예약/비밀키 변경 없음.
- #426 (46592164599) 전체 성공 확인. 390px 합성 브라우저에서 상단 배치, 편집 요소 유일성, 기존 수량·평단 저장, 국내·미국 분배금 저장 및 중복 방지, 펼친 관리 영역 가로 넘침 검사 추가. 실제 휴대폰/Cloudflare Pages 배포 반영 여부는 별도 확인 필요.
- 이전 18시 KRX 진단 및 12/2 오전 미국 자동 평가 실측 일정 그대로 유지. 새 UI는 시세 신선도 또는 실제 예약 수집 성공을 의미하지 않음.

## 2026-12-01 18:38 KST 국내 예약 실측 및 모바일 계좌 복구
- 사용자 화면에서 상단 관리 허브 반영 확인. preview 읽기 전용 로컬/클라우드 차이로 동기화 선택 대기, 공통 평가 미조회 및 계좌 표시 불완전. 사용자 클라우드 기록 가져오기 후 기존 투자원금·누적 분배금 표시 복구. 키움 평가 11/30, 토스 11/27~11/30 혼합. 휴대폰 이전 로컬 기록은 기존 백업 기능 대상이며 실제 백업 내용 미검증. 추가 기록 덮어쓰기 금지. 충돌 시 마지막 정상 표시 보존 개선은 후속 개발 대상.
- 18:00 sync 로그 KR_DYNAMIC_SCHEDULED 20261201 10 10 0, KR_SCHEDULED_FETCH 200 10, KR_SCHEDULED_DATE_CHECK 20261201 0 10, KR_HISTORY_LATEST_DIAG 20261201 0 0. 유효 가격 10종목이나 목표 거래일 일치 0. 원본 my-private-krx 19dfc338 상세에서 KRX_CANDIDATE_DIAGNOSTIC KOSDAQ 20261201 0 0 1 0 확인; KOSPI도 원본 및 날짜 일치 0. ETF 상세는 화면 밖으로 미확인. 5 success/0 errors는 이벤트 집계이며 시세 최신성 증거 아님. 자료 제공 지연 가능성, 확정 불가.
- 다음 기존 20:00/22:00 예약의 KR_SCHEDULED_DATE_CHECK 및 KR_DYNAMIC_SCHEDULED 확인. 12/2 오전 미국 자동 평가 실측 유지. Worker 재배포·예약·비밀키·투자기록 변경 불필요. 최신 종가 미확인 시 투자 판단 보류.

## 2026-12-01 18:40 KST 이후 읽기 전용 기록 충돌 개선
- #428 전체 성공. 436cf72: 인증된 읽기 전용 /sync 응답에서 기록 선택 대기 중에도 공통 평가가격 GET 허용, 기존 BASE/보유기록/지급기록 유지, 최초 저장 버튼 숨김, 현재 기기 기록 기준 경고 추가. 세션의 인증 설정 변경 시 해당 가격 조회 권한 차단. 실제 클라우드 쓰기 권한 추가 없음. 마지막 정상 계좌 합계 별도 보존 표시는 미구현.
- #429 실패는 VM 테스트의 AbortSignal 누락으로 평가 GET 미실행; 115dd27 테스트 환경 보완. #430 (46619141773) completed/success, 모든 job step 성공 확인. 운영 Worker 및 실제 투자기록/비밀키/예약 변경 없음. 실제 Pages 반영 및 휴대폰 재검증 미확인. 다음 20시 국내 종가 실측 및 내일 오전 미국 자동 평가 확인 유지.
