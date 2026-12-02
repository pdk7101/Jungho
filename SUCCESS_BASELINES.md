# 정상 기능 보존 및 재사용 기준
기록일: 2026-12-01 KST. 이 문서는 성공했던 기능을 이후 개발에 재사용하기 위한 색인이다. 세부 이력은 [PROJECT_HANDOFF.md](PROJECT_HANDOFF.md), 배포 조건은 [V17_DEPLOYMENT_CHECKLIST.md](V17_DEPLOYMENT_CHECKLIST.md) 참고. 기존 정상 기록을 삭제하지 않고 후속 증거를 추가한다.

## 확인된 기준
| 기능 | 재사용 기준 | 확인 증거 및 범위 | 미확인 / 제한 |
|---|---|---|---|
| 기존 V16 국내 투자 판단 | main 스냅샷 [4ca7d37 index.html](https://github.com/pdk7101/Jungho/blob/4ca7d378a11fd5ae7093cda33f4ff160639b4965/index.html)의 verdict, nextSessionPlan, completedClose, effectiveCap | 이전 정상 판단은 사용자 보고. 해당 함수가 현재 개발 index에도 남아 있는 것을 소스 대조로 확인 | 과거 실제 종가·판단 결과의 정확한 성공 시점 및 커밋은 추가 복원 필요. 현재 main SHA는 소스 참조 기준이지 과거 운영 성공 SHA 확정 아님 |
| 정상 운영 동기화 및 계좌 읽기 | f072f4b / Cloudflare 591691cc | 사용자 제공 전체 소스 정규화 후 Git blob 9ec941ad931f06e0d81158a77e5e812acf10f557 일치, 11/30 모바일 계좌 복구 | 그 시점 최신 국내 종가 성공을 의미하지 않음 |
| 기존 UI 세 항목 및 합계 계산 | 3600a3d, 8027855, 8702bfd | [#408](https://github.com/pdk7101/Jungho/actions/runs/46430195502) 회귀 성공, 사용자 모바일 표시 확인 | 이후 수정은 동일 회귀 유지 |
| KRX 진단 | 2637ce1, 5fd5afb / Cloudflare 19dfc338 | 12/1 18시와 20시 실제 진단 로그 확인, KOSPI 원본 0건. 18시 10종목 유효 가격 확보, 목표 거래일 0/10 | 당일 종가 확보 실패, 원인 및 제공 시각 미확정 |
| 기존 미국 공개 일봉 | 운영 실행 45969878082, [#716](https://github.com/pdk7101/Jungho/actions/runs/46528001774) | 11/25 및 11/30 완료 일봉 5종목 수집 확인 보고 | V17 공통 평가 갱신 성공과 별개 |
| 미국 전용 자동 평가 | [941272f](https://github.com/pdk7101/Jungho/commit/941272f3de6b13fdff7372de793ff19559243a46), [#422](https://github.com/pdk7101/Jungho/actions/runs/46582583966), 4d45d9af / 활성 설정 7c337135 | 합성 회귀 통과, 모바일 기존 표시 확인, 활성 설정 화면 확인 | 실제 12/2 오전 예약 갱신 미확인 |
| 상단 투자기록 관리 | [9e3c2bb](https://github.com/pdk7101/Jungho/commit/9e3c2bb4e6beab080c0e0a1a37f311191135695f), [#426](https://github.com/pdk7101/Jungho/actions/runs/46592164599) | 모바일 실제 레이아웃 확인, 합성 수량·평단·국내외 지급금 저장/중복 검사 성공 | 미리보기 읽기 전용, 실제 양방향 입력 동기화 미완료 |
| 읽기 전용 충돌 대응 | 436cf72, 115dd27, [73c9d0f](https://github.com/pdk7101/Jungho/commit/73c9d0f0486d1d77a63cd535ac8cf9fecbb86692), [#432](https://github.com/pdk7101/Jungho/actions/runs/46620447393) | 사용자 클라우드 기록 가져오기 후 계좌 표시 복구; 신규 충돌 대응은 합성 CI 성공 | 신규 기능 실기기 미확인, 마지막 정상 참고평가는 탭 메모리 한정 |

## 반드시 해결해야 하는 회귀·미완성 항목
- V17 통합 국내 판단: dashboard-unified-v17.mjs에서 resolveKRCalendar(new Date(),null), krUnifiedClosePlan({calendar:null,...}) 호출을 확인했다. 공식 거래일 입력이 연결되지 않아 통합 판단 보류가 구조적으로 발생한다. 기존 index의 판단 함수가 그대로 존재한다는 사실과 실제 새 경로의 동작 성공을 구분한다.
- 국내 종가: 12/1 18시·20시 KR_SCHEDULED_DATE_CHECK 20261201 0 10. HTTP 200 10은 이전 가격 포함 캐시 건수이지 최신 가격이 아니다. 다음 기존 22시 및 12/2 오전 결과 확인, 공급원 실제 자료 제공 시각 검증. KRX 빈 응답을 날짜 검증 완화로 해결하지 않는다.
- 다음 개발 우선순위: 과거 정상 판단 기준 복원 → 공식 거래일 및 실제 일봉 연결 → 동일 합성 입력에서 기존/V17 매수·중지·보류 및 수량·판단 근거 비교 → 실제 최신 종가와 모바일 결과 확인. 신규 기능 확장보다 우선한다.
- 장애 기록: d1e0f05d는 동기화 Worker에 다른 종류의 KRX 원본 코드가 잘못 들어간 비활성 버전. 재배포 금지. 확인된 정상 591691cc 또는 이후 검증된 적합한 버전 기준으로 복구 검토. 사용자의 별도 승인 없이 운영 변경하지 않는다.

## 후속 기록 양식
기능명 / 성공 일시(KST) / 소스 커밋·파일 / 운영 배포 버전(해당 시) / 테스트 ID·결과 / 실측 근거(기준일 포함) / 검증 범위와 미해결 / 재사용 및 복구 절차 / 후속 변경과 기존 기능 비교 결과.
실계좌 세부 금액, 비밀키, 토큰, 원본 비공개 시세 자료를 저장소에 넣지 않는다. 증거 부족은 미확인으로 표기한다.

## 2026-12-01 후속 개발 — 국내 판단 연결
- main 4ca7d37과 개발 3e7f9e0의 effectiveCap, verdict, nextSessionPlan, completedClose, pairPlan 함수 소스가 정확히 동일함을 대조했다. 해당 기존 함수는 이번 변경에서 수정하지 않는다.
- 공식 공지 근거: [KRX 2026 올빼미공시 안내](https://kind.krx.co.kr/external/dst/notice/11637/%5B%ED%95%9C%EA%B5%AD%EA%B1%B0%EB%9E%98%EC%86%8C%5D%202026%EB%85%84%20%EC%98%AC%EB%B9%BC%EB%AF%B8%EA%B3%B5%EC%8B%9C%20%EC%95%88%EB%82%B4.pdf), [유가증권시장 11/19 변경 공지](https://kind.krx.co.kr/external/2026/11/05/000141/20261105000216/99303.htm), [코스닥 11/19 변경 공지](https://kind.krx.co.kr/external/2026/11/05/000145/20261104001218/70780.htm). 9/28~12/31 한정 공지 기반 예정 일정 재구성(주말, 10/5, 10/9, 12/25, 12/31 제외). 실제 개장이나 공급원 제공 시각 보장 아님. 일정 외 및 실제 일봉/종가 미확인 시 보류 유지.
- dashboardKRPlan 실제 화면 경로에서 동일 일정 연결. 종가/40거래일/동기화 투자설정 검증 유지. 합성 BUY/STOP/WAIT 및 기존 대표 판단 패턴 검사 추가. 전체 기존/V17 동일 입력 비교는 후속 과제. 실제 최신 종가와 운영 판단 미확인, CI 미확인.

## 2026-12-01 21:05 KST 이후 기존 판단 동등성 회귀 추가
- #435 (46642321528) 전체 성공 확인. 실제 종가/휴대폰 검증과는 별개.
- 기존 index 판단 엔진을 실제 실행하고 V17 dashboardKRPlan에 동일 합성 일봉/수량/평단/설정 적용: 두 날짜(월요일 정기적립 포함), 세 상한 모드, 로봇/우주/SOL 27개 조합, 세 예산 조건, 상승 사례. 판단 type·수량·예상비용·예산초과·TR 감시값 비교. 기존 코드 수정 없음.
- 거래량 비교 불가 및 보유정보 누락 시 V17의 의도된 더 엄격한 보류를 별도 명시하여 검사. 데이터 부족을 해결하기 위해 안전조건을 제거하지 않는다.
- 신규 비교 테스트 CI 미확인. 실제 투자 판단 성공은 최신 종가 및 40거래일 일봉과 실제 화면 확인 후 별도 기록. 이번 변경은 테스트 및 문서만.

## 2026-12-01 21:15 KST 기존 판단 동등성 확인 및 실제 자료 준비 진단
- #436 (46642983399) completed/success, 모든 job step 성공 확인. 동일 합성 입력 487가지 판단·수량·비용 비교 및 더 엄격한 안전성 2가지 통과. 기존 V16/V17 판단 코드 수정 없음. 실제 최신 종가/실기기 판단 미확인.
- 기존 국내 일봉 상태는 날짜 개수만 표시하므로 공식 일정 연결 이후 실제 필요한 40거래일과 일치 여부를 구분하도록 dashboard-unified-v17.mjs 진단 보완. 기존 읽기 전용 캐시 사용, 동일 validateKRBar/krHistorySessions 재사용, 중복/충돌/누락/미래 일봉 및 종가 불일치 검사. 240개 필수 일봉, 최신 종가 6종목, 일봉·종가 일치 6종목을 각각 집계. 투자 판단·운영 Worker·예약·비밀키·데이터 변경 없음. 추가 CI 및 실기기 확인 미완료.

## 2026-12-01 21:21 KST 일봉 진단 성공 및 운영 수집 연결 점검
- #437 (46644592501) completed/success 확인. 68bdd74b의 필수 거래일 수, 최신 종가, 종가·일봉 일치 진단과 기존 #436의 판단 동등성 회귀를 정상 개발 기준에 추가. 실제 Pages/휴대폰 반영 및 실거래일 자료 확보는 아직 확인되지 않음.
- 실제 승인 배포 후보 941272f의 private-portfolio-sync-us-only-candidate-v17.js 및 KRX 원본 소스 점검: page=0은 20일 달력 범위, 별도 backfill은 부족 시 page 1~4 중 한 페이지를 조회한다. 기존 D1 일봉 저장은 중복 삽입 방지. KR_HISTORY_LATEST_DIAG 로그가 18시에 관찰되었으므로 해당 실행에서 history 저장 경로는 작동했으나 필수 40거래일 완전성 및 backfill 활성 설정은 미확인. KR_HISTORY_BACKFILL_AUTHORIZED 값을 추정하거나 변경하지 않는다. 기존 backfill은 최근 100일의 개수 기준으로 충분하다고 볼 수 있으므로 최신 필수 날짜의 누락은 #437 진단으로 별도 확인한다.
- 남은 실제 검증은 22시 기존 실행의 KR_SCHEDULED_DATE_CHECK, KR_HISTORY_LATEST_DIAG 및 존재하는 경우 KR_HISTORY_BACKFILL_DIAG, 12/2 07:00/08:30 US_VALUATION_SCHEDULED 또는 _ERROR, 08:30 국내 12/1 종가·필수 40거래일 및 휴대폰 화면이다. 10종목 공통 평가 확보와 키움 6종목 240일봉 판단 준비를 별개로 판단한다. 이미 확보한 18·20시 로그 재요청 금지. 원본 0건 재현 시 새 코드 배포보다 공급원 제공 시각 확인 우선.
- 현재 단계는 문서 기록 및 읽기 전용 점검만. 운영 Worker/비밀키/예약/실제 기록/main 수정 없음. 추가 개발은 실제 미충족 자료 또는 기능 증거에 맞춰 진행한다.

## 2026-12-01 종료 시점 확인
- #438 전체 성공 및 검증용 artifact 생성 확인. 최신 확인된 개발 기준 b81ef8d. 실기기/가격 검증은 미완료. 12/2 재개 순서와 PC 401 복구 제한은 PROJECT_HANDOFF.md 마지막 절 참고. 기존 성공을 재사용하며 휴대폰 정상 연결 및 기존 데이터 보존.

## 2026-12-02 11:56 KST 실제 오전 장애 및 개발 후보 개선
- #439 completed/success 확인. 사용자 제공 sync 로그 07:00 KR_HISTORY_SCHEDULED 20261201 78 0, KR_HISTORY_LATEST_DIAG 20261201 0 0, KR_SCHEDULED_FETCH 200 10. 08:30 KR_SCHEDULED_FETCH 502 및 US_VALUATION_SCHEDULED_ERROR. 해당 미국 오류의 정확한 원인은 미확인(운영 #719 공개 일봉은 11/30 기준 확인).
- my-private-krx 19dfc338 실제 GET /api/krx-history?page=0 HTTP 502, wallTimeMs 60000, KRX_HISTORY_UPSTREAM_FAILURE 20261112 timeout 직접 확인. KRX 과거 조회 시간 초과 확정; 다른 종목·일자의 원인은 별도. 추가 동일 화면 요구 불필요.
- 기존 개발 private-portfolio-sync-worker.js의 통합 수집 기능(기본 비활성)을 재사용하고 최신 평가 쓰기를 과거 일봉/보충 작업보다 먼저 실행하도록 개선. 통합 모드에서도 기존 page0 일봉 수집 유지하되 최신 평가 저장 후 진행, 실패 상태 별도 기록. 과거 조회 502에도 검증된 가격 및 이전 캐시 보존하는 합성 회귀 추가. 실제 공급원 응답 성공 보장은 아님.
- 941272f의 실제 운영 후보 파일 및 Cloudflare 7c337135, KRX 19dfc338 유지. 개발 CI 및 실제 운영 검증 미확인. 배포 및 플래그 활성화는 별도 승인. 기존 예약, 비밀키, 실제 투자기록, main 변경 없음.
- 다음: 신규 CI 확인, 미국 공개 일봉 발행 및 실패 사유 별도 분석, 실제 배포 전 정상 읽기·동기화 계약 및 후보 파일 대조. PC 인증은 사무실 기존 자료에서 복구, preview 전용 인증과 운영 인증 혼동 방지.

## 2026-12-02 통합 수집 회귀 #440 수정
- #440 (46799153792) 실패: 기존 verify-sync-races-v17.mjs 통합 단일 호출 계약에서 추가 page0 호출이 발견됨. 기존 V16 및 487가지 비교는 통과. 기존 단일 호출 테스트를 수정·삭제하지 않음.
- 통합 모드의 최신 평가 선저장은 유지하되 별도 KR_HISTORY_BACKFILL_AUTHORIZED=true일 때만 이후 page0 보충. 승인 없으면 기존 단일 호출 유지. 새 502 회귀에는 해당 승인 및 기존 보충 중단 조건(40개 확보) 모의 설정을 추가. 운영 플래그 실제 값 추정/변경 없음. 새 CI 미확인.
- 미국 오류 원인은 여전히 미확정. 운영 #719의 공개 일봉이 11/30 기준임은 확인했지만 12/2 08:30 실제 오류 종류는 일반 ERROR 로그만으로 판별 불가. 가격 검증 완화 금지.

## 2026-12-02 12:02 KST 국내 회귀 성공 및 미국 오류 진단
- #441 (46799408492) completed/success 확인. 기존 통합 단일 호출 및 신규 502 후 가격 보존 성공. 1ea33e5를 개발 기준으로 기록, 실제 운영 성공 아님.
- main 운영 Actions 최근 #719 (46692474484), 12/2 01:32 KST 시작, build/publish 성공. build 원문 미국 5종목 일봉 모두 20261130. 조회 시점 main에 12/2 오전 최신 일봉 발행 실행은 확인되지 않음. 공개 us-quotes.json 본문 직접 열기 실패로 현재 실제 파일 발행 시각 미확인. 운영 08:30 일반 US_VALUATION_SCHEDULED_ERROR의 정확한 원인은 아직 미확정. 발행 지연 가능성이 유력하나 단정 금지.
- 기존 미국 가격 검증 함수/운영 최소 후보는 그대로 유지. 개발 Worker에 한정해 기존 오류 로그에 고정 사유(published_http/schema/date/fx/empty, timeout, network_or_storage) 및 목표 거래일을 추가. 실제 응답/비밀키/임의 오류 메시지 미기록. 기존 실패 테스트에 사유 일치 검증 추가. 신규 CI 미확인.
- 기존 무료 GitHub Pages 발행 작업과 Cloudflare 수집 시각 불일치 여부 및 기존 private /daily Alpaca 원시 종가 캐시 재사용 가능성은 후속 실제 자료 확인 필요. 자동 일정 또는 운영 Worker/main 수정 및 수동 운영 workflow 실행 없음. 필요 시 사용자 별도 승인 후 진행.

## 2026-12-02 12:29 KST 운영 적용 준비 — 승인 전 정지
- #442 (46799742545) completed/success, 모든 job step 성공. 개발 후보 1b5a24ec5a43db91073fa8e1c5e7cff9d7f1fa56/private-portfolio-sync-worker.js, Git blob 8d7a0eb8174cd1c0dd53393bc1c32ea738a20c1e 고정. #441 국내 수집 회귀와 #442 미국 오류 분류 회귀 통과는 개발 검증이며 실제 공급원 성공 아님.
- 이전 승인된 운영 소스 941272f3de6b13fdff7372de793ff19559243a46/private-portfolio-sync-us-only-candidate-v17.js (blob e6639445ed6abe1447e8a9bdde1db7da9c0d50fe)와 개발 후보 전체 소스 대조. fetch 라우트 이후 문자열 완전 동일, 차이는 KRX 통합 요청/최신 단독 옵션/예약 평가 선저장·보충 순서 및 미국 고정 오류 진단으로 한정. 기존 정상 소스와 Cloudflare 7c337135 보존, 직전 실제 버전은 배포 직전 화면 재확인.
- 승인 전 확인: jungho-portfolio-sync의 활성 버전 및 변수 이름/일반 텍스트 플래그 상태(특히 KR_SCHEDULED_AUTHORIZED, KR_DYNAMIC_SCHEDULED_AUTHORIZED, KR_HISTORY_SCHEDULED_AUTHORIZED, KR_HISTORY_BACKFILL_AUTHORIZED, KR_UNIFIED_SCHEDULED_AUTHORIZED, KR_LATEST_ONLY_AUTHORIZED, US_VALUATION_SCHEDULED_AUTHORIZED), 기존 KRX_SERVICE/US_SERVICE/DB 바인딩과 예약 유지 여부. Secret 값 확인/노출/변경 금지. 실제 backfill 플래그 미확인인 상태에서 통합 모드 활성화하면 기존 page0 과거 조회가 중단될 수 있어 활성화 여부를 별도로 검토한다.
- 별도 승인 후에만 고정 SHA의 코드 적용. 코드 배포와 신규 플래그 활성화는 구분. 기존 예약/비밀키/바인딩/투자기록/main 변경 없음. 실제 my-private-krx 19dfc338은 수정하지 않는다. 통합 모드가 비활성이면 기존 과거 조회 실패로 인한 최신 수집 실패 가능성은 남는다. 운영 확인 실패 시 승인된 이전 버전 복구 검토, 사용자 승인 없이 변경 금지.
- PC 401 진단 정정: 양 후보에서 preview origin은 V17_PREVIEW_READ_TOKEN을 검증하며 운영 PORTFOLIO_SYNC_TOKEN과 달라야 한다(같으면 서버 503). 미리보기에 운영 키를 입력했다면 401 원인이 될 수 있다. 정확한 기존 키를 사용자 개인 보관자료에서만 확인하고, 운영용/미리보기용 구분하여 재사용. 키를 채팅 또는 저장소에 기록하거나 재발급하지 않는다. 기존 휴대폰 정상 연결 유지.
- main 최신 확인 실행은 #719(11/30 미국 일봉)로 오전 이후 발행 확인되지 않음. 실제 공개 파일/Cloudflare 미국 오류 종류 미확인. 자료 발행 지연 확정 아님. 실제 사용자 개입 또는 운영 승인 필요 지점이므로 여기서 정지.

## 2026-12-02 12:50 KST 미국 기존 일봉 재사용 개발 후보
- f413ad7c 운영 활성 유지. 사용자 상세 화면의 미국 저장 일봉 20261201 5개는 가격 표시 증거이고 raw/split provenance 및 40거래일 완전성 증거는 아님. 기존 private /daily 계약 확인: analysisVersion 2 Alpaca SIP raw daily, 또는 3 split 분석 + valuationSource raw. 기존 공개 일봉 수집 함수 그대로 보존.
- 개발 Worker에만 US_PRIVATE_DAILY_VALUATION_AUTHORIZED 별도 opt-in 후보 추가. 기존 공개 수집 실패 시 고정 US_SERVICE /daily GET 캐시 재사용. 동일 거래일, 40개 연속 일봉, 종목·통화·원시 종가 provenance, 기존 공통 평가에 저장된 3일 이내 환율 검증, 동일 거래일 종가 충돌 거부. 미검증/오래된 FX는 보류. 새로운 외부 시세 공급원 요청/예약/실제 투자기록 쓰기 없음. 기존 시장 평가 캐시만 사용. 기존 공개 수집 성공 시 fallback 미실행. 실제 FX/원시 종가 적격 여부 미확인, 새 CI 미확인. 실제 배포/플래그는 별도 승인, 현재 운영은 변경하지 않음.

## 2026-12-02 12:53 KST 미국 일봉 재사용 검증 완료 및 운영 적용 준비
- #446 (46805767678) completed/success, 전체 job step 및 로그 확인. 487개 기존/V17 판단 비교, 국내 502 시 가격 보존, 미국 오류 분류 및 private daily fallback, 모바일 브라우저 성공. 실제 운영 자료 적격 및 가격 갱신 미검증.
- 신규 후보 09fea9341add8336aebface4ee1b33722823339c/private-portfolio-sync-worker.js, blob 30839a65d976022dadb073b9e536433239cb8c09, 580행 및 마지막 개행. 이전 배포 소스 1b5a24e와 전체 비교: 미국 캐시 보충 함수 및 기존 미국 예약 호출 래퍼 변경만 제거하면 이전 소스와 완전 동일. fetch 라우트도 완전 동일. 국내 통합 수집 코드 변경 없음.
- 운영 f413ad7c(국내 통합 활성) 유지. 미국 신규 기능은 별도 승인 후 이 고정 후보 배포 및 일반 텍스트 US_PRIVATE_DAILY_VALUATION_AUTHORIZED=true 추가로 활성화. 기존 비밀키/변수/바인딩/예약/데이터 그대로 유지. 실제 화면 기존 계좌 읽기 확인 후 플래그 활성화. 장애 복구 기준 f413ad7c. 다른 Worker 변경 금지.
- 기존 공개 일봉 조회 실패 시에만 fallback. 공개 조회가 성공하고 일부 종목만 적격인 경우 나머지 캐시 보충은 이번 범위 아님. 기존 오전 07:00/08:30 예약에서만 실행. 현재 시간 12:53이므로 오늘 즉시 공통 평가 갱신을 약속하지 않는다. 국내 18시 실제 통합 수집 및 다음 오전 미국 실제 갱신 검증 남음. 새 일정 또는 수동 운영 데이터 쓰기 금지.
