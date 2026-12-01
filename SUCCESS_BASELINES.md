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
