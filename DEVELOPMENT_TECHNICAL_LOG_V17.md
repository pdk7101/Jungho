# 내 투자 V17 개발 기술 기록 | v0.1

작성 기준: 2026-12-23 (KST) · 개발 후보 · 기준 커밋 `7a30f902b0f51ee3d6e20e22d4d7d4b11fb9b4c1`

## 01  프로그램 정의와 개발 목적

프로젝트명: 내 투자 V17 (Jungho) | 프로젝트 기획 및 운영 기준: 박정호 | 개발 협업: 이음(ChatGPT)

국내·미국 주식의 보유 현황과 시장 자료를 기반으로 장기 투자 의사결정을 지원하는 개인용 투자 관리 및 연구 프로그램이다. 거래 주문을 실행하는 자동매매 시스템이 아니라, 검증된 자료에 근거하여 투자 분석과 적립 계획 검토를 지원하는 도구를 지향한다.

개발 배경: 장기적으로 자산과 배당 현금흐름을 관리할 필요가 있었고, 반복적인 자료 수집과 수작업 분석을 줄이면서 기존 투자 기록을 보존하는 것이 핵심 요구였다.

핵심 요구: 국내·미국 및 신규 종목을 모두 관리하고, 추가 자료 수집 비용을 피하며, 제한 발생 시 사용자에게 알려 판단할 수 있게 한다. 불필요한 자료만 정리하고 데이터 부족으로 전체 분석이 중단되지 않도록 한다.

구현 범위: 연구용 적립·위험·백테스트 모듈, 종목 등록 및 시장별 자료 검증, 무료 예산 및 저장 용량 관리, 누락 복구 계획과 알림. 2026-12-23 현재 개발 후보이며 운영 전체 적용을 증명한 자료는 아니다.

## 02  구조와 기술적 설계

기술 구성: JavaScript ES Modules (.mjs), 기존 Cloudflare Workers 기반 운영 프로젝트 및 KRX·미국 자료 공급처, GitHub 버전 관리와 Actions의 Node.js 자동 테스트. 실제 신규 운영 연결은 별도 검증 대상이다.

입력: 종목 식별자(시장·거래소·종목코드), 검증된 확정 거래일, 원시 일봉 OHLCV, 상장일 근거, 저장 용량 측정값, 공급처별 무료 잔여량. 국내 원화와 미국 달러의 계정을 구분한다.

처리 순서: 종목 등록 → 검증된 캐시 확인 → 누락 후보 생성 및 우선순위 정렬 → 공급처별 무료 한도 및 저장 확인 → 수집 계획 또는 정리 후보/알림 → 실제 연동 전 재측정과 검증.

원본 일봉, 배당·기업행위 근거, 보유·거래 기록은 자동 삭제 대상에서 제외한다. 재생성 가능 파생 자료·중복·임시 캐시만 명시적인 보호 상태와 의존성 검증에 따라 오래된 순으로 선택한다.

예측 임계값(초기 설계값): 사용량 80% 경고, 90% 이상 또는 예상 2일 이내 한도 도달 시 긴급 경고, 7일 이내 예상 시 사전 안내. 정리 후보는 최근 30일 이상 미사용. 운영 서비스의 실제 공식 한도와는 별개인 설정값이다.

## 03  개발 과정과 구현 선택

연구 기반: 적립금·현금 보존, 다음 거래일 시점의 실행 가정, 배당 권리·지급 시차, 기업행위 및 환율 검증을 분리했다. 동일 자료를 이용한 전략 비교와 시장별 벤치마크를 검토했다. 결과는 투자 성과 보장이나 매수 권유가 아니다.

시장 확대: 국내 및 미국 종목을 등록형 구조로 확대하고, 국내 자료의 상장 전 날짜와 실제 누락을 구분했다. 국내 배당·기업행위 및 실제 거래일 검토가 미완료된 경우 총수익률 백테스트를 보류한다.

비용 차단: 연구용 수집은 기본적으로 오프라인으로 유지했고, 명시적으로 무료 사용이 확인된 경우에만 제한된 요청 계획을 생성한다. 429는 저장 용량 부족과 다른 요청 제한이다. 자료를 삭제해도 API 잔여량이 늘지 않는다.

자료 관리: 저장 부족에만 정리 후보 선정, 예측과 실제 용량을 분리, 무료 한도와 최근 측정값을 독립적으로 확인한다. 보유·위험 감시 종목 최신 자료, 신규 종목 최신 자료, 관심 종목 최신 자료, 과거 누락 자료 순서로 우선한다.

통합 및 검증: 각각의 모듈을 통합하고 동일 공급처 요청 제한과 다른 공급처 정상 처리의 독립성을 테스트했다. 사용자가 확인 버튼을 눌러도 유료 전환·삭제 승인으로 간주하지 않는다.

## 04  주요 개발 이력과 근거

2026-12-23 (한국 시간) GitHub 커밋을 기준으로 정리한 개발 이력이다. 더 이전의 운영 배포·화면 및 개인 작업 기록은 확보된 근거에 따라 이후 증보한다.

| 커밋 | 변경 내용 |
|---|---|
| 8ede7ff92d / b9dd1138d6 | 거래일·환율·원시 데이터 검증, 실행 시점과 현금 보존 백테스트 |
| 54fe803baf / 817feb4353 / b1ed1def86 | 분할·배당·환율 및 지급 시차 검증 |
| 72372ea6fc / 5ad7a148d5 | 등록형 국내·미국 종목과 연구 실험 확대 |
| c6b9ab7ce5 / e852f82189 / fc527410a7 / 0a51f3733f | KRX 연결 검증, 배당 근거, 시장별 실험, 상장일 구분 |
| 8f380db09f / d1fa9759e9 | 무료 연구 요청 가드 및 사용자 제한 알림 |
| 0ebbbaca63 / a03ab84c77 | 안전한 자료 정리와 저장 공간 사전 예측 |
| b027314dc3 | 시장별 자료 우선순위 및 누락 복구 계획 |
| 89e677d7b6 | 개별 기능 통합 및 정상 파일 트리 복원 |
| 7a30f902b0 | 종합 모의 운영 검증 및 429 경고 유지 수정 |

## 05  검증 결과, 효과 및 한계

개발 브랜치의 최종 기준 커밋: 7a30f902b0f51ee3d6e20e22d4d7d4b11fb9b4c1. GitHub Actions 연구 테스트 실행 번호 51312722441: 성공. 종합 모의 운영 테스트는 합성 자료만 사용했다.

검증된 효과: 자료의 중복 수집 방지, 국내·미국 요청 예산 분리, 최신 자료의 우선순위 지정, 보호 자료 제외, 429 경고 유지, 잘못된 종목·누락 응답 및 추가 페이지의 안전한 처리, 정리 후 재측정 전 재개 차단을 합성 입력으로 확인했다.

예상 효과: 불필요한 수집과 저장 사용량을 줄이고 관리 작업을 최소화하며, 문제 발생 시 원인과 영향을 사용자에게 알려 운영 의사결정을 지원할 수 있다. 실제 절감률·수익률·운영 안정성 수치는 측정되지 않았다.

문제 해결 기록: 통합 커밋에서 기존 파일 누락을 발견해 직전 정상 트리 기준으로 복원했고 삭제 파일이 없음을 확인했다. 마지막 요청 시도 후 429 경고가 일반 누락 경고로 바뀌는 결함도 수정했다.

한계: 실제 Cloudflare 계량·무료 비용 확인, 미국 시세 응답의 시간대·페이지 검증, 원자적 작업 예약 및 감사 기록, 운영 알림 연결, 실제 자동 삭제·자동 복구·배포는 아직 미완료다. 모의 테스트의 가상 자료나 성공 코드를 실제 운영 성과로 기술해서는 안 된다.

## 06  경력기술서·이력서·교재 활용

경력기술서 초안: 개인 투자 관리 프로그램 V17의 요구사항 정의 및 개선 방향 수립, 국내·미국 종목 공통 데이터 관리 구조 설계, 무료 수집 한도와 저장 용량 관리 정책 수립, AI 협업 기반 JavaScript 모듈 개발 및 GitHub Actions 검증을 진행했다.

이력서 요약: 개인 프로젝트 | 투자 데이터 관리·분석 시스템 개선 | JavaScript, GitHub, CI, Cloudflare 기반 운영 구조 | 데이터 검증, 비용 방지, 캐시 보관 정책, 장애 대응 및 테스트.

교재 구성 제안: 1. 문제 정의와 요구사항  2. 데이터 구조와 식별자  3. 검증과 결측 처리  4. 무료 예산 및 저장 정책  5. 통합 제어와 예외 처리  6. 합성 테스트 및 실제 배포 준비  7. 프로젝트 회고.

출판 전 확인: 실사용 성과와 개발 후보 기능을 구분하고, 금융 API 이용·재배포 조건 및 소스 공개 범위를 검토한다. 계정 ID, API 키, 비밀 변수와 실제 보유·금액 정보는 공개하지 않는다. AI 협업 사실과 기획·구현 역할을 실제 기여에 맞춰 표현한다.

향후 기록 규칙: 기능마다 날짜, 요구사항, 구현 전 상태, 설계 선택과 대안, 수정 파일·함수, Git 커밋, 검증 입력·결과, 문제 및 수정, 운영 반영 여부, 남은 과제와 효과(실측/예상)를 누적한다. PDF는 버전과 기준 커밋을 명시하여 증보한다.

## 07  소스 코드와 재현 방법

별도 소스 부록 PDF에 비용 가드, 저장 정리, 저장 예측, 우선 복구, 통합 관리, 알림 모델, 종합 모의 운영 테스트의 기준 커밋 전체 소스를 수록했다. PDF 줄바꿈은 인쇄용으로만 삽입한 것으로, 실행은 GitHub의 원본 파일을 사용해야 한다.

재현 명령(저장소 루트): node scripts/verify-long-term-operational-rehearsal-candidate-v17.mjs. 전체 연구 시험은 .github/workflows/long-term-research-test.yml 참조. 새로운 시장 자료 요청과 운영 데이터 쓰기 없이 합성 시험을 수행한다.

원본 저장소: https://github.com/pdk7101/Jungho | 개발 브랜치: dev/v17-long-term-allocation. 본 문서의 소스 기준은 상기 커밋으로 고정한다. 실제 배포 시 별도 버전 및 운영 상태를 기록한다.

- [long-term-research-cost-guard-candidate-v17.mjs](https://github.com/pdk7101/Jungho/blob/7a30f902b0f51ee3d6e20e22d4d7d4b11fb9b4c1/long-term-research-cost-guard-candidate-v17.mjs)
- [long-term-storage-retention-candidate-v17.mjs](https://github.com/pdk7101/Jungho/blob/7a30f902b0f51ee3d6e20e22d4d7d4b11fb9b4c1/long-term-storage-retention-candidate-v17.mjs)
- [long-term-storage-forecast-candidate-v17.mjs](https://github.com/pdk7101/Jungho/blob/7a30f902b0f51ee3d6e20e22d4d7d4b11fb9b4c1/long-term-storage-forecast-candidate-v17.mjs)
- [long-term-priority-recovery-candidate-v17.mjs](https://github.com/pdk7101/Jungho/blob/7a30f902b0f51ee3d6e20e22d4d7d4b11fb9b4c1/long-term-priority-recovery-candidate-v17.mjs)
- [long-term-collection-management-candidate-v17.mjs](https://github.com/pdk7101/Jungho/blob/7a30f902b0f51ee3d6e20e22d4d7d4b11fb9b4c1/long-term-collection-management-candidate-v17.mjs)
- [long-term-collection-alert-candidate-v17.mjs](https://github.com/pdk7101/Jungho/blob/7a30f902b0f51ee3d6e20e22d4d7d4b11fb9b4c1/long-term-collection-alert-candidate-v17.mjs)
- [scripts/verify-long-term-operational-rehearsal-candidate-v17.mjs](https://github.com/pdk7101/Jungho/blob/7a30f902b0f51ee3d6e20e22d4d7d4b11fb9b4c1/scripts/verify-long-term-operational-rehearsal-candidate-v17.mjs)


# v0.2 증보: 최초 개발부터 V17까지의 확인된 연혁

기준: 2026-12-23 KST. `a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc`에서 도달 가능한 커밋 메타데이터 1452건(초기 저장소 2026-10-29부터)을 확인해 주요 단계별 대표 커밋과 당시 기록을 선별했다. 커밋 수는 개발 시간이나 독립 기능 수를 의미하지 않는다. 별도 브랜치 및 저장소 생성 이전 작업은 이번 범위 밖이다. 실제 배포 상태는 당시 문서 기록의 범위이며 현재 실측 결과가 아니다.

## 01  출발점과 개발 요구사항

2026년 10월 29일 초기 저장소를 만든 뒤 키움 ISA의 국내 ETF 6종목을 관리하는 웹 대시보드를 개발했다. 투자자가 보유한 종목별 가격과 신호를 한 곳에서 비교하고, 무료 공개 자료로 주기적으로 갱신하며, 미확인 가격은 임의로 만들지 않는 것이 출발점이었다.

초기 구현: 반응형 대시보드, 갱신 버튼, 색상별 신호, 20거래일 수집기, GitHub Pages 배포 및 예약 갱신. 40개 일봉 기반 20일 이동평균, 5일 이동평균·골든/데드크로스·거래량을 추가했다.

다음 확장: ETF 순자산·시장가치·괴리율·유동성·위험 표시 및 과거 기록, 가격 밴드와 종목별 판단 조건. 이는 당시 구현 및 연구 기능이며 투자 수익이나 성과를 보장하지 않는다.

설계의 교훈: 원본 가격의 시각/거래일을 보관하고, 일부 부가 지표의 수집 실패가 전체 화면을 멈추지 않도록 분리한다. 장중 참고 가격과 확정 종가를 혼동하지 않는다.

근거 커밋: [f7b02c88](https://github.com/pdk7101/Jungho/commit/f7b02c8897099e5a4e2ddcfb0f578c0dfbda28a1), [adbeae73](https://github.com/pdk7101/Jungho/commit/adbeae731274d03b9cb03e0a0c3059d442ecd072), [3a5989d0](https://github.com/pdk7101/Jungho/commit/3a5989d0e32c6ad88781a1fae0e379c22ea31fba), [05c64dbe](https://github.com/pdk7101/Jungho/commit/05c64dbeaf0e8199a92f53bef38ef46b3b7fe6d1), [fc712e81](https://github.com/pdk7101/Jungho/commit/fc712e81f362b5a24f5b177e19dd2b95e05811f7), [bb9f1e27](https://github.com/pdk7101/Jungho/commit/bb9f1e2728255c7e1070fe0c34caa479a09b9462), [011c2bce](https://github.com/pdk7101/Jungho/commit/011c2bce732663caef190c3494be8ca3a33b4853), [06c97055](https://github.com/pdk7101/Jungho/commit/06c970551555be7dfa521b01bf45060488fafe30), [f3684683](https://github.com/pdk7101/Jungho/commit/f36846836220cc189b93ab82f8f2bec38090dfe1)

## 02  미국 주식·원화·배당 기록 확대

2026년 10월 30일~11월 중순: 미국 관심 종목을 국내 ISA 대시보드와 나란히 구성하고, 미국 확정 일봉·배당·분할 자료의 수집 및 별도 갱신을 개발했다. 환율 관측값의 검증과 원화 우선 화면을 도입했다.

개인별 수량, 원화 평단, 매입원금 등은 공개 자료와 분리하고 확인된 기록만 사용하도록 했다. 증권사별·시장별 총액과 손익률, 세후 수령 분배금/누적 배당 기록을 보강했다. 동일 배당을 두 번 합산하지 않도록 기록의 기준과 집계를 분리하는 방향으로 발전했다.

초기 매수 준비 기능은 자동 주문과 별개로 시세 및 예산에 따른 체크리스트와 참고 신호를 제공한다. 감시·중단·보류 상태를 실제 증권사 체결 여부로 표시하지 않는다.

핵심 효과: 국내·미국 포트폴리오 정보를 원화 중심으로 비교할 수 있는 기반을 마련했다. 개인 보유 세부값, 증권사 인증정보와 실제 배당금은 출판용 문서에서 제외한다.

근거 커밋: [3e03aab2](https://github.com/pdk7101/Jungho/commit/3e03aab24d33f41d8dd6561e70191d088d4b8684), [50389fcf](https://github.com/pdk7101/Jungho/commit/50389fcf10c92c315f581855b8ab8efae56615ff), [dca73a28](https://github.com/pdk7101/Jungho/commit/dca73a2838dada004a4df69b37c3334626dbb8ef), [843233d3](https://github.com/pdk7101/Jungho/commit/843233d3f55d088d826738b91159de8dbc339101), [aabee083](https://github.com/pdk7101/Jungho/commit/aabee083d6d2e595d9e4fc69f7d640f326d64ef1), [91796128](https://github.com/pdk7101/Jungho/commit/9179612808584bbb825a1b0824e75dc413bfbc35), [6af40835](https://github.com/pdk7101/Jungho/commit/6af4083522cbcb12b35731bb92524f0862b191fd), [f060cfd8](https://github.com/pdk7101/Jungho/commit/f060cfd82fbbf7a7715fee654c1f226aa0335a34), [b582b3b4](https://github.com/pdk7101/Jungho/commit/b582b3b49853a4ba3c8bc422143e2eabcd877662), [866432a6](https://github.com/pdk7101/Jungho/commit/866432a62444bccf1c25419b9870699c6f2a6a33)

## 03  공급처 검증과 기기 간 동기화

2026년 11월 중순~26일: 공식 국내 시세와 미국 시세를 검증하고 공급처 장애, 가격 시각 불일치, 시세 누락 등을 구분하는 방향으로 개선했다. 국내 일봉은 KRX 공식 자료 활용, 당일 종가 및 대체 공급처는 별도 검증 대상을 유지했다.

증권사 읽기 전용 조회는 실제 계좌 기록의 자동 복사와 구분했다. 기기별 인증·접근 제한을 고려하고, 읽기용 계정과 기록 수정 권한을 분리하는 방향을 채택했다.

Cloudflare D1 기반 개인 투자기록의 독립적인 인증 동기화 Worker와 선택적 양방향 동기화를 구성했다. 최초 기기 선택, 기록 버전, 동시 수정 및 충돌 보호가 핵심이다. 공통 평가값과 기기별 공식 증권사 잔고를 다른 정보로 보존한다.

의의: 모바일·노트북에서 동일 기준으로 볼 수 있는 기반을 마련하고, 연결이 끊겨도 기존 투자기록이나 정상 참고값을 삭제하지 않도록 설계했다. 모든 환경의 공식 증권사 연결 성공을 의미하지 않는다.

근거 커밋: [d2cfce68](https://github.com/pdk7101/Jungho/commit/d2cfce68bef6b08fed99ff361e3daac3e6395a27), [faac4e9e](https://github.com/pdk7101/Jungho/commit/faac4e9eed74e91419d5dafcad207795449e83cb), [3961605b](https://github.com/pdk7101/Jungho/commit/3961605b29bc5bba59865aa2c1db68eef88f8410), [601d2f7a](https://github.com/pdk7101/Jungho/commit/601d2f7a50d4b2317d9e9f030a304c2cd8f5774d), [296258f6](https://github.com/pdk7101/Jungho/commit/296258f68d4ecaec1f9ef7c937fb2e679ae1d87b), [751998b1](https://github.com/pdk7101/Jungho/commit/751998b18db838068777433fdbc3b61645575c6d), [7fd060ae](https://github.com/pdk7101/Jungho/commit/7fd060ae3b89d706703f1b6eecc4868ff95201a6), [47f9d0c5](https://github.com/pdk7101/Jungho/commit/47f9d0c5a88142835bd37105e53e1e049375b532), [a2eecb4f](https://github.com/pdk7101/Jungho/commit/a2eecb4f58f33b33a2e01fece3fb193dbd728750)

## 04  V17 등록형 구조와 자동 수집

2026년 11월 26~29일: 고정 종목 목록의 한계를 개선하기 위해 시장:거래소:종목코드의 공통 종목 식별자와 계좌별 보유 식별자를 도입했다. 같은 종목을 두 계좌에 보유하더라도 보유기록은 분리하고 시세 수집은 중복하지 않는 구조다.

미국 예약 수집기와 D1 공유 캐시를 분리하고, 실제 거래 달력, 공급처 제한, 오래된 시세 보존, 읽기 전용 조회를 설계했다. 노트북을 꺼도 클라우드에서 자동 수집하도록 하는 것이 사용자 요구사항이며 실제 무료 한도·운영 성공 확인은 별도다.

신규 종목 등록 및 조회, 수량/평단 미확인(null), 모바일 등록 미리보기, 충돌 안전 저장 및 복구 후보를 개발했다. 검증되지 않은 신규 종목의 투자 판단을 자동으로 만들어 내지 않는다.

국내 자료 보관은 일봉 OHLCV의 날짜·가격·거래량을 검증한 D1 저장과 거래일 기반 이동평균·거래량 분석을 도입했다. 장중 참고 자료와 확정 종가 기반 판단을 분리한다.

근거 커밋: [97075705](https://github.com/pdk7101/Jungho/commit/9707570507b46930357b2c603b47c65185453b03), [1776d470](https://github.com/pdk7101/Jungho/commit/1776d47007e33a3168e56201fe8805028ade8a2f), [37bfccbe](https://github.com/pdk7101/Jungho/commit/37bfccbe7c40712fa7fc0bdf563983dd927d2485), [98736e6b](https://github.com/pdk7101/Jungho/commit/98736e6b9c28c5f519ad5e08ac8f97b2e6e7a240), [c7af4239](https://github.com/pdk7101/Jungho/commit/c7af4239f77d3d74599e964ebfce9c969e35283d), [698bd27d](https://github.com/pdk7101/Jungho/commit/698bd27d34fbfc9edd0f67d88f3dfdc133cfb803), [f0f868c6](https://github.com/pdk7101/Jungho/commit/f0f868c6b837cb9b75efaf77c659c34794727045), [dee59f52](https://github.com/pdk7101/Jungho/commit/dee59f525bbfd12a3e146ec2b1f8f2e74f18af87), [8c04ea89](https://github.com/pdk7101/Jungho/commit/8c04ea899966d9743c1fa32ef1a5cc07db0835f6), [d7bb05ad](https://github.com/pdk7101/Jungho/commit/d7bb05ad86b25807bdf8a67fffede591432c3ad8), [1d405a95](https://github.com/pdk7101/Jungho/commit/1d405a95f7f4a8db40d302480c3f5177aa75bd04)

## 05  안정화·백업·회귀 복구

2026년 11월 27일~12월 3일: 기존 투자 기록을 보호하기 위해 원본 저장 키 보존, 백업 체크섬, 복구 준비, 서버 버전 충돌 검증을 개발했다. 체크섬은 손상 검출 수단이며 암호화나 인증을 대신하지 않는다.

11월 30일 운영 회귀 사례: 통합 수집과 운영 반영 과정에서 장애가 발견되어 정상 기준으로 롤백했다. 이후 정상 기능의 커밋·검증 기록을 보존하고, 변경 영향 범위와 기존 결과의 동등성을 회귀 시험으로 확인하는 기준을 강화했다.

12월 2~3일: 기존 미국 일봉 재사용, 누락된 국내 일봉의 선별 수집, 백업 및 로컬 복원 검증, PC·휴대폰 간 기록 확인, 실제 국내 일봉 복구와 임시 복구 기능 제거 등 단계적 검증 기록이 남아 있다. 이는 당시 프로젝트 문서에 기록된 결과이며 현재 운영 상태를 다시 실측한 것은 아니다.

교훈: 단순 HTTP 성공 또는 CI 통과와 실제 최신 시세 확인·사용자 화면 확인을 별개로 기록한다. 장애가 나면 직전 정상 버전으로 복구하는 것을 우선하고, 실제 자료 및 인증정보에는 최소 변경 원칙을 적용한다.

근거 커밋: [b72c6f9f](https://github.com/pdk7101/Jungho/commit/b72c6f9febd722e11c785d70ddf8bd22ebb923a5), [665d91b9](https://github.com/pdk7101/Jungho/commit/665d91b977ea426360b2c9be1a88f64f98c6f274), [103f38b9](https://github.com/pdk7101/Jungho/commit/103f38b9b794a8f8e2dbbb884343f03f1e2bfc74), [09fea934](https://github.com/pdk7101/Jungho/commit/09fea9341add8336aebface4ee1b33722823339c), [7935ed50](https://github.com/pdk7101/Jungho/commit/7935ed5037de4061ba86057184c5b6d1f133b9d9), [095d4c01](https://github.com/pdk7101/Jungho/commit/095d4c011c47a50b038bfc8db706cf544eda8848), [ab905a93](https://github.com/pdk7101/Jungho/commit/ab905a93633d38af3ade89664f284ac3cdb648a7), [7e4e2f2b](https://github.com/pdk7101/Jungho/commit/7e4e2f2b041e84d35f3e364c2b2c6c5c6808b9d3)

## 06  모바일·PC 통합과 사용성 개선

2026년 12월 3~13일: 국내·미국 카드의 평가와 판단 표시를 정리하고, 데이터와 기준일이 확인되지 않을 때 이전 자료를 명확하게 구분해 표시했다. 주말·거래일 누락의 보충은 기존 일정·정상 데이터의 재사용을 우선하였다.

PC와 모바일의 화면 구성과 아이콘 문제를 분리하여 접근했다. GitHub Pages 배포 및 버전 지정된 manifest·PNG 아이콘을 사용한 모바일 홈 화면 표시 개선을 진행했다. 새 기능이 기존 차트와 카드의 가독성을 떨어뜨리지 않도록 회귀 검증을 추가했다.

신규 종목을 기존 대시보드에 편입하고 계좌 합산, 증권사별/시장별 관리, 배당 영수 이력, 반응형 차트와 통합 종목 선택을 개선했다. 공통 날짜별 배당 기록을 기존 원장과 정합하도록 연결하고 중복 입력창을 줄였다.

가격 밴드와 데이터 기준일, 차트 너비 및 모바일 상태 표시를 정리했다. 표시 기능 변경은 투자 판단 규칙이나 기존 기초기록 변경과 구분한다.

근거 커밋: [f7df21cb](https://github.com/pdk7101/Jungho/commit/f7df21cbc766870354fe490a9ee90dc4457a1fbc), [900fa5e9](https://github.com/pdk7101/Jungho/commit/900fa5e9e7231c717ac1b63ed021d0c222b015ca), [40633238](https://github.com/pdk7101/Jungho/commit/406332388d8f21f97cbe871df857bafe8dd45cf0), [0dbba63e](https://github.com/pdk7101/Jungho/commit/0dbba63e8cab58eae89a37cde595c9684221fbc0), [65b0983a](https://github.com/pdk7101/Jungho/commit/65b0983a7fde9b8420f31cb6a365dce40768c5a7), [96c3538f](https://github.com/pdk7101/Jungho/commit/96c3538f8374c6844ba5f7fa8de79a9e4ca69e21), [fac3a57f](https://github.com/pdk7101/Jungho/commit/fac3a57f9a9c476fe4f9db263e219de39ac6e55e), [36afe3ed](https://github.com/pdk7101/Jungho/commit/36afe3ed7be96e8fe40f17aced68cbfef728db97), [a34b0aa9](https://github.com/pdk7101/Jungho/commit/a34b0aa9e961145d405cec83ccb3f7b00b77aedd), [ce5a5665](https://github.com/pdk7101/Jungho/commit/ce5a56656ee3268b7dad84928be9eb56140e7bff)

## 07  일봉·거래일·기존 연결 개선

2026년 12월 11~22일: KRX의 기존 시장별 조회 응답에서 검증된 OHLCV를 재사용하여 불필요한 재조회 없이 자료를 보관하고, 누락된 날짜·종목 위주로 복구 계획을 세웠다. 공식 자료와 이전 정상값의 기준일이 다른 경우 신호를 분리했다.

국내 시장별 거래일 기준, 이전 거래일 종가 연속성, 미국 일봉 상태 및 공통 환율을 맞추는 릴리스 기록이 있다. 종목 목록의 제거는 기록을 파기하는 방식이 아닌 복원 가능한 방향으로 개선했다.

12월 18일 국내 누락 날짜 읽기 전용 조회와 실제 화면 검증 후 임시 진단을 제거했다. 12월 19일 기기별 기존 연결 복구 개선을 배포했고, 12월 22일 축적 전략 후보 표시 방식 및 2027년 1월 거래 달력 검토가 기록돼 있다.

주의: 2027년 이후 모든 일정 자동 갱신이나 모든 실제 공급처의 무료 호출 가능성을 입증한 단계는 아니다. 거래일 새로 검증, 시세 권한, 공급처 장애 및 기기 연결은 계속 관리한다.

근거 커밋: [4fcfb326](https://github.com/pdk7101/Jungho/commit/4fcfb326d5c8fea00238755fbfb122e97d8dc7e7), [069d9bcf](https://github.com/pdk7101/Jungho/commit/069d9bcf297a38027d7125b10860a243a310924c), [9c9d3c2e](https://github.com/pdk7101/Jungho/commit/9c9d3c2e21db89603577e2d728aee4e8b744bcb0), [4d283445](https://github.com/pdk7101/Jungho/commit/4d283445eb80feb357b68c3ae5dc9a63988c9be5), [7aba5986](https://github.com/pdk7101/Jungho/commit/7aba59866efe1d4f6d9eb62a888ad0e216017dcf), [66c530f7](https://github.com/pdk7101/Jungho/commit/66c530f7c83bac031d867abdaad6b656e7e7e817), [0072155c](https://github.com/pdk7101/Jungho/commit/0072155cb6858353cd01994498f4770ea3c906c9), [e59b86ab](https://github.com/pdk7101/Jungho/commit/e59b86ab3b230ee11fc643fb0d9c84289337a6e3), [188a7ef2](https://github.com/pdk7101/Jungho/commit/188a7ef2cf022a123b1f72fbb8b95beea825114c), [d9b857c0](https://github.com/pdk7101/Jungho/commit/d9b857c0df860fb17f4cb797877a5c87c3717725), [3d602b9c](https://github.com/pdk7101/Jungho/commit/3d602b9c7af046a54724d0368e7010d1ebecd30a), [4deb068e](https://github.com/pdk7101/Jungho/commit/4deb068e1aeec747f944218ba3e63a2222681c2d), [b6ad8f18](https://github.com/pdk7101/Jungho/commit/b6ad8f18545465129aa87e1ce221f2f1fc52b780)

## 08  장기투자 연구와 자료 관리 통합

2026년 12월 23일: 장기 적립금 배분·종목별 위험 근거·기회매수 연구, 현금흐름과 다음 거래일 시점 백테스트를 개발 후보로 분리했다. 기업행위·배당 지급 시차·환율·시장 달력, 국내·미국 및 등록 종목 실험을 확장했다.

비용 보호 정책을 추가한 이후 저장 공간과 API 호출 한도를 구별하고, 안전한 캐시 정리 후보 선정·저장 용량 예상·누락 자료 우선순위·통합 판단 및 사용자 알림까지 연결했다. 합성 종합 운영 테스트에서 알려진 429 경고가 사라지는 결함을 발견하고 수정했다.

이 기능들은 개발 브랜치의 연구/계획 후보로 검증된 것이며 기존 운영 앱 전체에 배포된 상태가 아니다. 실제 자동 정리/수집을 위해서는 운영 저장소 측정과 비용, 공급처 응답·페이지, 예약/감사, 실제 기기 알림 검증이 남아 있다.

이번 연혁은 과거 근거를 보충하는 문서 단계로 프로그램 로직·운영 환경·실제 투자 기록에는 변경을 가하지 않는다.

근거 커밋: [4adc3d95](https://github.com/pdk7101/Jungho/commit/4adc3d95fc5d3318066b7a0a2f5e5af074ea0130), [659bde96](https://github.com/pdk7101/Jungho/commit/659bde96e3110cd248fbf646f66250a3ee7705a0), [b9dd1138](https://github.com/pdk7101/Jungho/commit/b9dd1138d69ced689daaa2a0da9e0ec3191caacd), [5ad7a148](https://github.com/pdk7101/Jungho/commit/5ad7a148d58811d00c937f2401c7d3e08a6f5f67), [fc527410](https://github.com/pdk7101/Jungho/commit/fc527410a70af5e22aee5af5667627c611062b21), [8f380db0](https://github.com/pdk7101/Jungho/commit/8f380db09ff098da8ece45aa54cc060d436069c8), [d1fa9759](https://github.com/pdk7101/Jungho/commit/d1fa9759e9b481b56d0d2c4ffe5f6125d833264d), [0ebbbaca](https://github.com/pdk7101/Jungho/commit/0ebbbaca634879ec09770969896931149167e099), [a03ab84c](https://github.com/pdk7101/Jungho/commit/a03ab84c776189282d62977d7081b851c772d6d3), [b027314d](https://github.com/pdk7101/Jungho/commit/b027314dc3ccfe0f1c49bb73693699a16d523fc7), [89e677d7](https://github.com/pdk7101/Jungho/commit/89e677d7b6b777a5ffe58dc5ba2fb976d788253b), [7a30f902](https://github.com/pdk7101/Jungho/commit/7a30f902b0f51ee3d6e20e22d4d7d4b11fb9b4c1)

## 역사적 소스 인덱스

### 초기 화면·자료 수집
- [index.html](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/index.html)
- [scripts/update-quotes.js](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/scripts/update-quotes.js)
- [scripts/update-metrics.js](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/scripts/update-metrics.js)
- [scripts/update-us.js](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/scripts/update-us.js)
- [live-prices.js](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/live-prices.js)

### 원화·계좌·배당
- [us-krw.js](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/us-krw.js)
- [account-summary.js](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/account-summary.js)
- [portfolio-totals.js](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/portfolio-totals.js)
- [kr-dividends.js](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/kr-dividends.js)
- [payout-unified-v17.mjs](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/payout-unified-v17.mjs)

### 동기화·복구
- [portfolio-sync.js](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/portfolio-sync.js)
- [private-portfolio-sync-worker.js](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/private-portfolio-sync-worker.js)
- [portfolio-recovery-v17.mjs](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/portfolio-recovery-v17.mjs)
- [portfolio-recovery-sandbox-v17.mjs](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/portfolio-recovery-sandbox-v17.mjs)

### 종목 등록·계좌 통합
- [instrument-registry.mjs](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/instrument-registry.mjs)
- [legacy-registry-preview.mjs](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/legacy-registry-preview.mjs)
- [registry-cloud-client-v17.mjs](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/registry-cloud-client-v17.mjs)
- [registry-consolidated-v17.mjs](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/registry-consolidated-v17.mjs)
- [dashboard-unified-v17.mjs](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/dashboard-unified-v17.mjs)

### 공급처·거래일·일봉
- [private-us-collector-v17.mjs](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/private-us-collector-v17.mjs)
- [private-us-scheduled-worker-v17.js](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/private-us-scheduled-worker-v17.js)
- [private-krx-etf-worker.js](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/private-krx-etf-worker.js)
- [kr-calendar-v17.mjs](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/kr-calendar-v17.mjs)
- [kr-history-store-v17.mjs](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/kr-history-store-v17.mjs)
- [kr-history-backfill-v17.mjs](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/kr-history-backfill-v17.mjs)

### 검증 및 운영 기록
- [ARCHITECTURE_V17.md](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/ARCHITECTURE_V17.md)
- [SUCCESS_BASELINES.md](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/SUCCESS_BASELINES.md)
- [PROJECT_HANDOFF.md](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/PROJECT_HANDOFF.md)
- [RECOVERY_RUNBOOK.md](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/RECOVERY_RUNBOOK.md)
- [V17_DEPLOYMENT_CHECKLIST.md](https://github.com/pdk7101/Jungho/blob/a3d25f590b6435e7f6ef1ff2a7a8e2da264081dc/V17_DEPLOYMENT_CHECKLIST.md)


## 운영 연결 준비: 국내·미국 자료 응답 검증 (2026-12-23)

# V17 운영 연결 준비: 응답 검증 후보
- 기존 KRX 날짜·거래소 응답 검증기 재사용. 미국은 기존 운영 Worker의 단일 종목 Alpaca 일봉 응답 형식에 맞춘 읽기 전용 검증기를 추가했다. 새로운 공급처, 네트워크 호출, 인증키 및 기존 운영 Worker 변경은 없다.
- 실제 거래일 확인 입력, 요청 키와 종목/기간/거래소, 요청 메타데이터의 원시 가격 기준을 검증한다. 미국 일봉 타임스탬프는 뉴욕 자정 UTC 04/05시를 합성 DST 전후 자료로 검증했다. 이는 기존 코드에 근거한 보수적 후보 규칙이며 실제 공급처 최신 응답 검증은 아직 수행하지 않았다.
- 미국 단일 페이지의 명시적 null 종료 토큰만 허용한다. 토큰 부재/추가 페이지, 잘못된 종목·기간, 비정상 OHLCV, 중복 날짜는 응답 거부. 확인된 일부 일봉만 남으면 누락을 별도 반환한다. 실제 장마감 완료 확인은 호출자 달력 계약에 의존하며 원시 일봉 검증이 배당/분할 근거를 검증하지 않는다.
- HTTP 429는 제한 알림, 기타 실패는 조회 실패로 구분한다. 자동 재요청, 페이지 요청, 쓰기는 없다. 다음 단계: 현재 호출 제한/무료 저장 비용과 원자적 예약, 정확한 응답 증거 및 현재 거래일 확인을 연동한 격리 어댑터 검증.

- 구현 파일: long-term-recovery-response-candidate-v17.mjs, 확인: scripts/verify-long-term-recovery-response-candidate-v17.mjs. 실제 서비스 연결 전 합성 응답 단계. PDF v0.3은 운영 연결 준비의 주요 기능 묶음 검증 시 증보한다.

- 종합 모의 운영 테스트도 새 검증기로 교체해 기존 시나리오와 함께 회귀 검증한다.


## 운영 연결 준비: Cloudflare 저장 및 무료 예산 측정 계약 (2026-12-23)

# V17 Cloudflare 저장·비용 측정 연결 후보
- Cloudflare 공식 문서(2026-12-23 확인): https://developers.cloudflare.com/d1/platform/pricing/ , https://developers.cloudflare.com/d1/platform/limits/ , https://developers.cloudflare.com/d1/reference/faq/ , https://developers.cloudflare.com/workers/platform/pricing/ . 계정 합산 저장량 및 DB별 상한, D1 읽기/쓰기 행 수, Workers 실행 예산은 서로 독립적이다. DELETE 및 인덱스 변경도 쓰기 사용량에 포함된다. 기존 D1 응답의 meta.size_after/rows_read/rows_written은 DB 크기/해당 쿼리 사용량이지 계정 전체 잔여량이 아니다.
- 새 측정 호출 없이 기존 결과 메타데이터 및 확인된 대시보드/계정 전체 상한을 입력받는다. 실제 계정 플랜 및 한도를 하드코딩하지 않으며, 30일 내 검토한 무료 플랜 한도, 15분 내 계정 합산 사용량 보수적 상한(예약량 포함)과 DB 실측, 동일 UTC 일자, 요청/저장 작업 비용 상한을 모두 확인한다. 사용자 계정의 실제 사용량이나 무료 권한은 확인하지 않았다.
- DB별 및 계정 전체 잔여 공간 중 작은 쪽을 적용한다. 읽기/쓰기/Workers 요청 및 예상 1회 CPU/쿼리 한도 중 하나라도 부족하면 추가 작업 차단. 정리 비용은 수집 비용과 독립적으로 검증하고, 예상 삭제량을 실측 확보 공간으로 간주하지 않는다.
- 통합 후보는 확인된 단일 최신 샘플만 넘긴다. 이 단계에서 과거 추세 측정 이력 자동 연결은 하지 않는다. 별도 COST 알림은 공급처 알림과 구분한다. 이 판단은 실행 승인이나 비용 보장이 아니며 실제 동시 작업 예약·사용량 보수적 상한 증명, 직접 계정 확인 및 운영 어댑터가 후속 필요하다.
- 실제 SQL, 분석 API, 저장 삭제, 유료 전환, 운영 배포 없음. 합성 값은 공식 계정 한도를 나타내지 않는다.

- 구현: long-term-cloudflare-metering-candidate-v17.mjs / 검증: scripts/verify-long-term-cloudflare-metering-candidate-v17.mjs. 실제 계정·운영 검증 전 후보 단계.


## 운영 연결 준비: 예약 및 감사 모의 시험 (2026-12-23)

- 기존 계정 전체/DB별 저장 한도와 읽기·쓰기·Workers 예산 검증을 재사용한다. 고정된 최근 측정값과 수집 계획을 기준으로 단일 계정/DB의 짧은 모의 예약 세션을 구성한다.
- 동일 revision으로 경쟁하는 요청 중 첫 예약만 성공한다. 예약된 작업의 요청 수와 최대 저장·읽기·쓰기·실행량을 다음 계획에 반영하고 이미 예약한 키는 제외한다. 실패/미확인 결과도 예약량을 반환하지 않으며 429는 해당 공급처만 차단한다.
- 감사 기록에는 작업 키, 공급처, 예약 순번/시각, 비용 상한 및 결과만 보존한다. 실제 승인이나 실행이 아닌 메모리 내 동기 CAS 모의 모델이다. 새 세션 재생성·다중 인스턴스·운영 재시작을 방어하는 영속 저장소는 아직 없다. 실제 작업에서는 계정 전체 원자적 예약, 외부 작업 계량, 감사 보존, 중단 후 대사 및 비용 검증이 필요하다.
- 구현: long-term-reservation-audit-candidate-v17.mjs / 검증: scripts/verify-long-term-reservation-audit-candidate-v17.mjs. 로컬에서 기존 CI 전체 21개 스크립트와 신규 1개 스크립트를 통과했다. 실제 API 요청·운영 쓰기·삭제·유료 전환·main 변경 없음.
- CI 연동 기준 커밋: 22d0be97b9ccba43296ecb61508988d0fde2320c.


## 운영 연결 준비: 영속 예약 및 장애 복구 검증 (2026-12-23)
- 기존 모의 예약 모델을 변경하지 않고 Node.js SQLite의 별도 테스트 파일에 연결했다. 신규 초기화와 기존 열기를 구분하며 기존 파일 재초기화 및 다른 기준 측정값으로의 변경을 거부한다.
- BEGIN IMMEDIATE로 동일 파일에 접근하는 별도 프로세스를 직렬화한다. 감사 이벤트와 revision/head 갱신은 같은 트랜잭션에서 수행하며, 재시작 시 고정 기준의 해시와 이벤트 연결을 재검증·재생한다. 해시는 비밀키 기반 인증이 아니며 악의적 변경에 대한 보안 보장이 아니다.
- 강제 종료 후 커밋된 예약을 유지하고, 미커밋 변경 및 이벤트 삽입 이후 발생한 오류는 롤백한다. 결과 미확인 예약은 비용 환급/자동 재요청 없이 유지한다. 429 제한도 재시작 이후 유지한다.
- 수집 비용 상한과 별도 예약·감사 비용 상한(예약/결과 기록 포함)을 합산하고 누락·만료·초과된 근거를 차단한다. 합성 비용은 실제 Cloudflare 사용량이 아니다. 로컬 파일 크기 및 이벤트 수만 실측했으며 저장소 재생 비용을 포함한 실제 운영 계량은 별도 필요하다.
- 검증: 기존 22개 + 신규 1개 스크립트 로컬 통과. 신규 파일 long-term-durable-reservation-candidate-v17.mjs, scripts/verify-long-term-durable-reservation-candidate-v17.mjs. CI 기준 3c983cbf1a638821e4b2b13e9bcc85d31b3998dd.
- 한계: 단일 로컬 파일과 고정 계정/DB 기준의 격리 시험. 파일 분실/복제, 여러 서버·DB, 기간 전환, 실제 비용 대사 및 Cloudflare 예약 어댑터는 미검증. 운영 저장소·시장 API·배포·유료 전환 없음. 다음은 계정 전체의 여러 DB 및 예약 만료·대사 계약을 설계하고 운영 계량과 함께 검증.


## 운영 연결 준비: 계정 전체 예산 공유와 예약 대사 (2026-12-23)
- 동일 계정의 여러 등록 DB가 하나의 로컬 SQLite 원장을 공유한다. 이전 수집 계획·Cloudflare 검증·수집/감사 비용 합산 모듈은 그대로 재사용했다. 계정 전체 저장량/일일 행·실행량과 개별 DB 저장량, 공급처별 요청 잔여량을 함께 검증한다.
- 독립 프로세스가 서로 다른 DB를 대상으로 경쟁해도 같은 revision으로 첫 작업만 예약된다. 계정 전체 작업 키를 중복 방지 대상으로 유지한다. 중복 자료의 실제 DB 간 전달/재사용은 아직 구현하지 않았다.
- UTC 날짜가 변경되면 새 계정 전체·등록 DB별·공급처 측정값과 명시적 검토 근거를 요구한다. 결과가 검증되었고 측정 기준 시각 이후 집계 근거가 확보된 예약만 대사하여 추가 예약 부담을 제거한다. 미완료·실패·미확인·429 예약은 날짜가 바뀌어도 보수적으로 유지하고 자동 재수집이나 자동 제한 해제를 하지 않는다.
- 상태와 revision을 단일 트랜잭션에 저장하며 체크섬으로 우발적 손상을 검사한다. 고정 등록 목록과 로컬 파일에 한정되고 512개 예약/2048개 이벤트 상한에 도달하면 차단한다. 측정 근거는 호출자 확인 계약이며 실제 회계/요금 검증은 아니다. 운영용 영속 감사 로그, 외부 측정/대사 자체의 비용, 장기 보관·규모 확장 및 미확인 예약의 수동 대사, 실제 Cloudflare 분산 예약 어댑터가 남아 있다.
- 새 모듈 long-term-account-reservation-candidate-v17.mjs, 검증 scripts/verify-long-term-account-reservation-candidate-v17.mjs. 기존 23개 + 신규 1개 로컬 테스트 통과. CI 기준 77804f9f72b794cf58c7ca400898196ca4110db2. 시장 API 호출·운영 DB 변경·삭제·유료 전환·main 배포 없음.
- 다음 단계: 실제 운영 서비스의 읽기 전용 측정/한도 확인 경로와 예약 원장의 운영 후보 어댑터 설계 및 격리 통합 검증.


## 운영 연결 준비: Cloudflare 읽기 전용 관측 계약 (2026-12-23)
- 공식 D1 API의 계정별 DB 목록 GET과 GraphQL Analytics의 D1 일일 행 및 Workers 요청량 조회를 고정 요청 2개로 구성했다. GraphQL POST는 query만 포함하며 실제 SQL/변경 mutation이 아니다. 읽기 권한 및 추가 비용 미발생 확인 없이는 요청 계획을 실행하지 않는다. 주입형 transport만 사용하며 기본 fetch, 인증정보 저장, 자동 재시도는 없다.
- 목록의 전체 페이지 완료, 모든 DB 파일 크기, 중복/누락·등록 DB 일치, 계정 범위 지문, GraphQL 오류·빈 그룹, UTC 및 측정 시각을 검증한다. 공개 분석 통계는 표본 추정 또는 지연 가능성이 있어 자체적으로 정확한 계정 상한을 입증하지 않는다.
- 별도의 검토된 계정 전체 보수적 상한(예약 포함), DB별 최신 측정, 무료 플랜 및 공급처별 잔여량 근거가 없으면 예약 원장 입력을 생성하지 않는다. 확인값이 관측값보다 낮거나 범위가 다르면 차단한다. 계정 ID나 토큰을 결과에 기록하지 않으며 별도 로컬 원장과 합성 자료로 통합 검증했다.
- 참고 공식 문서: https://developers.cloudflare.com/api/d1/methods/list/ ; https://developers.cloudflare.com/d1/observability/metrics-analytics/ ; https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/ ; https://developers.cloudflare.com/analytics/graphql-api/sampling/ ; https://developers.cloudflare.com/d1/platform/pricing/ ; https://developers.cloudflare.com/workers/platform/pricing/ .
- 구현 long-term-cloudflare-observation-candidate-v17.mjs, 검증 scripts/verify-long-term-cloudflare-observation-candidate-v17.mjs. 기존 24개 + 신규 1개 로컬 통과. CI 기준 94349a028ec105dda1cc9b210785db8d51e49bd4.
- 실제 대시보드 접속은 로그인 화면까지 확인했다. 사용자 계정의 플랜·사용량·잔여량 실측, 실제 GraphQL 스키마/권한·응답 및 운영용 transport·분산 저장 구조는 검증하지 않았다. 실제 시장/Cloudflare API 호출, 운영 DB 변경·삭제·유료 전환·main 배포 없음. 다음 단계는 보안 로그인 후 대시보드 읽기 전용 실측 범위를 확인하고 실제 측정 자료와 보수적 상한의 차이를 검증하는 것이다.


## 운영 연결 준비: 대시보드 근거의 오프라인 점검 (2026-12-23)
- 사용자가 제공한 배포 탭의 순간 요청수 및 오류율은 계정 일일 사용량이나 저장 용량의 근거가 되지 않는다. 신규 모듈은 무료 Workers 플랜, UTC 당일 계정 전체 누적 읽기/쓰기/요청 수, 전체 D1 DB의 개별 바이트 및 합계 세 항목을 분리하여 표시한다. 누락, 다른 계정, 만료(15분), 유료 플랜, 일부 DB, 합계 불일치 및 잘못된 기간은 미확인 처리한다.
- 자료는 호출자가 명시적으로 검토했다고 입력하는 오프라인 계약이며 검토자의 진위와 대시보드 자료의 정확성을 인증하지 않는다. 모든 항목이 있어도 별도로 검토된 보수적 상한과 실제 사용량 관측 계약이 없으면 원장 준비를 승인하지 않는다. 상한이 대시보드보다 작으면 차단하며, 기존 prepareReviewedMetering 재사용으로 모의 검증 준비 여부만 보고한다. 실제 수집 승인 플래그는 항상 false이다.
- 오프라인 CLI: node scripts/review-cloudflare-dashboard-v17.mjs < reviewed.json . JSON 최상위는 accountScope(별칭), targetScopes(등록 DB 별칭 배열), evidence(plan, usage, inventory). 입력은 비밀정보를 제외한 로컬 파일만 사용한다. plan/usage/inventory 공통 accountScope, reviewed:true, observedAt(Unix ms), 각각 source=workers_plan_dashboard/account_usage_dashboard/d1_inventory_dashboard. plan.plan=workers_free; usage.scopeKind=entire_account, utcDay=YYYY-MM-DD, usageThrough(Unix ms), rowsRead/rowsWritten/workerRequests; inventory.complete=true, storageBytes, databases 배열의 databaseScope와 usedBytes. 실제 시간 기준 검증. JSON 출력에는 원본 값/토큰을 기록하지 않는다. exit 0은 대시보드 항목이 형식상 완료됐으나 독립 상한 검토 대기라는 뜻이며 실행 허용이 아니다. exit 2는 불완전 또는 입력 오류.
- 구현 long-term-cloudflare-dashboard-review-v17.mjs, scripts/review-cloudflare-dashboard-v17.mjs, scripts/verify-long-term-cloudflare-dashboard-review-v17.mjs. 기존 25개 + 신규 1개 로컬 통과. CI 기준 746a2c60429f0e7bb9c90e70ce16865f8c6a6bed. 실제 Cloudflare 계정 실측 및 공급처 제한, 운영 transport·분산 원장, 배포 검증은 여전히 미완료. 실제 API 호출/운영 DB 변경/삭제/유료 전환/main 배포 없음.


## 핵심 분석 화면 연결: 장기 적립 4종목 (2026-12-24 KST)
- 사용자 확인 화면에서 Workers 무료 플랜, 오늘 요청 3,081/100,000, 관찰 이벤트 3,112/200,000, 12월 23일 D1 읽기 약 44.9k/5M, 쓰기 140/100k, 저장 249.86 kB/5 GB, DB 3/10을 확인했다. 시점별 표시값이며 정확한 실시간 상한은 아니다. 사용자와 협의하여 추가 비용 관리 고도화는 보류하고 기존 기능 및 분석 화면에 집중한다.
- 기존 통합 참고 평가 화면의 인증된 /daily 응답을 그대로 사용한다. SCHD, AGNC, JEPQ, SPYM 각각 최신 40개의 검증된 분할 보정 일봉에 대해 20거래일 전 종가 대비 가격 변화, 최근 20개 종가 고점 대비 변화, 최근 20개 종가 평균 대비 변화율을 계산한다. 달러 표시가격의 변화율이며 분배금 및 환율이 반영된 실제 투자수익률이나 매수 신호는 아니다.
- 기존 auditSavedUS와 closeContext로 검증하고 종목별 누락·지연·불일치는 수치 대신 상태를 표시한다. 다른 종목의 정상 표시를 막지 않는다. 기존 통합 화면에 작은 읽기 전용 비교 영역을 추가하고 index.html의 기존 모듈 캐시 버전을 변경했다. 보유기록·주문 기준·자동수집 Worker·운영 DB 및 main은 수정하지 않았다. 새 시장 API 요청도 추가하지 않았다.
- 기능 구현: long-term-core-price-view-v17.mjs, dashboard-unified-v17.mjs, index.html. 시험 scripts/verify-long-term-core-price-view-candidate-v17.mjs. 기존 26개 + 신규 1개 로컬 검증 통과. 실제 기존 일봉 감사 함수를 사용한 합성 상승/하락/보합 및 결측, 불일치, 지연, DOM 표시 시험을 수행했다. CI 기준 a6750db9d9f16ec36e7003a7a494cc2b92f6e71f. 별도 실제 브라우저 화면 시각 검증은 로컬 Chromium 실행 파일 누락으로 미완료이며 인증된 운영 자료와 preview 실제 표시도 미검증이다. 개발 브랜치 단계.
- 다음 단계는 실제 캐시 자료 확인과 국내 보유종목 비교, 적립 비율 실험의 입력 자료 연결이다. 추가 비용 관리 기능은 삭제하지 않고 유지한다.


## 등록 종목 기반 국내·미국 공통 가격 비교 (2026-12-24 KST)
- 사용자 요구: 기존 미국·국내 종목뿐 아니라 향후 추가할 종목도 공통 가격 비교에 포함한다. v0.8에서 미국 4종목으로 고정했던 실제 화면 대상을 등록 목록으로 일반화했다. 미국 핵심 4종목은 등록되어 있는 경우 위에 표시하고 나머지 등록 미국 종목을 이어서 표시한다.
- 정상 확인된 등록 목록의 시장/거래소/종목 식별자를 사용하고 토스·키움의 동일 종목은 한 번만 계산한다. 보관 및 표시 제외 종목은 제외하며, 등록 정보가 미확인일 때는 자료 대기 상태를 유지한다. 국내 캐시가 종목코드 기준이므로 서로 다른 거래소에 같은 코드가 등록되어 모호한 경우 분석하지 않는다.
- 미국은 기존 인증된 /daily와 분할 보정 감사 함수, 국내는 기존 /kr-history와 공식 종가의 일치 및 검토된 40거래일 일정, OHLCV 유효성, 거래일 누락/충돌 검사를 사용한다. 국내는 원시 종가로 분할·배당 미보정이며 미국은 분할 보정 달러 가격, 배당·환율 제외다. 양 시장 모두 20거래일 전 대비 가격 변화율, 최근 20개 종가 고점 대비, 20일 평균 종가 대비 변화율만 표시한다. 실제 총수익률·매수 신호·주문은 아니다.
- 구현: long-term-core-price-view-v17.mjs, dashboard-unified-v17.mjs, index.html 모듈 버전. 기존 시험 scripts/verify-long-term-core-price-view-candidate-v17.mjs 수정, 신규 scripts/verify-long-term-registered-price-view-candidate-v17.mjs 추가. 기존 27개 + 신규 1개 로컬 통과. 합성 신규 국내·미국 등록, 정상·누락·지연, 중복 계좌, 보관·표시 제외, 거래소 모호성, 종가 충돌 및 기존 DOM 통합 시험. CI 기준 494a8ffdbbf94df0bf2a4765ea19f513dfb27930.
- 이 단계는 등록 종목 분석 화면 연결이며 신규 국내·미국 종목의 실제 공급처 수집 성공이나 과거 40개 일봉 확보를 보장하지 않는다. 실제 계정 및 브라우저 화면 미검증. 자동수집 Worker, 기존 데이터 및 거래 기준, 운영 DB, main 변경이나 추가 시세 요청 없음. 다음 단계는 기존/신규 종목의 실제 수집 확보 상태 및 정기 적립·기회매수 시나리오 연결.


## 다음 작업 재개 체크포인트 (v0.9 종료 / 다음 v0.10)
- 확인된 개발 브랜치 기준 f1eb38dec8487497cb48783a9690d521ecf3c45f 및 Actions 65번 성공(28개 시험). 사용자의 휴식 요청에 따라 신규 운영 변경 없이 작업을 종료한다. 기존 기록·자동수집과 무료 플랜을 유지한다.
- 다음 단계 사전 소스 점검: private-us-scheduled-worker-v17.js의 activeUS가 등록 목록의 활성 미국 종목을 동적으로 수집 대상으로 선택하며, daily 예약 수집기는 승인 설정과 공급처 제한을 전제로 기존 저장 자료를 재사용한다. 실제 배포와 새 종목 수집 성공은 아직 미확인이다.
- 구체적인 국내 연결 차이 발견: private-portfolio-sync-worker.js의 readKRCache('/quote/kr-history')는 현재 개발 브랜치 원본에서 기존 국내 6종목의 고정 코드만 조회한다. 같은 파일의 예약 최신 종가 계획은 등록 목록을 사용하지만 역사 저장은 기존 KR_CODES 필터를 통과한 자료만 대상으로 한다. private-krx-etf-worker.js에서도 동적 종가와 역사 복구 경로를 분리하고 있다. 따라서 v0.9의 등록형 분석 화면만으로 신규 국내 종목의 40개 일봉 확보를 보장할 수 없다. 운영 Worker 코드와 이 원본이 일치하는지는 확인 전이다.
- 내일 1단계: 현재 성공했던 국내 수집 경로 및 실제 배포 버전을 기준으로 고정 목록과 동적 등록의 차이를 확인한다. 기존 일봉을 보존하면서 등록 종목별 읽기/저장 경로를 확장하는 최소 변경을 구현하고 기존 6개/신규 국내·미국/누락·제한을 검증한다. 공급처 제한·유료 전환·실제 주문은 변경하지 않는다.
- 내일 2단계: 기존 long-term-allocation / opportunity / risk 모듈을 화면 입력과 연결한다. 사용자 입력 예산·실험 비중(100:0, 80:20, 70:30, 60:40 등)을 비교할 뿐 고정 매수 비율을 확정하지 않는다. 증거가 부족하면 보류로 표시하고 CONY 신규 적립 중단 원칙을 유지한다.
- 내일 3단계: 분배금·환율·기업행위·실제 거래일을 검증한 자료로 백테스트를 연결한다. 신규 등록 종목 유형과 근거 입력은 공통 구조로 확장하고 실제 자료가 부족할 때 가상 값을 실제 성과로 표시하지 않는다. 이후 종목 발굴 및 산업 선택 단계로 이동한다.
- 오늘의 사전 점검은 저장소 소스 읽기만 수행했다. 이 체크포인트 문서는 추가 PDF를 생성하지 않고 다음 개발 버전의 누적 기록에 포함할 예정이다.


## v0.10 — registered KR daily history (2026-12-24)

- Development branch only: reuse the existing authenticated KRX daily-close response for registered KRX-ETF, KOSPI, and KOSDAQ OHLCV; no additional provider calls. Keep the legacy history and repair response unchanged.
- Validate requested venue/code, source date, OHLCV and conflicts. Store in separate ID/date-keyed `kr_registered_history_v17`; insert-only, no overwrite of existing bars. Older upstream responses still support existing valuation. History write failures do not interrupt existing close storage.
- Owner-only history cache adds `byId`, capped to recent 100 calendar days, 8,000 rows and 60 bars per ID. Preserve old six ETF histories and use ID-specific history for newly registered KR price comparisons; preserve `byId` when merging legacy history. No production changes, paid plan, orders or historical data deletion.
- Verification: 29 local scripts and GitHub Actions run 51488367993 completed successfully (commit d3b35b5c9722e9db5c68eb596c673aaeb5b1999e). Offline fixtures cover all three venues, same upstream call count, 429 stop, invalid/conflicting data, SQLite preservation, and venue identity.
- Pending before deployment: bounded targeted 40-session historical backfill, retention/cost monitoring for the new store, actual KRX approval/service binding and private operational verification. Not a live-data or real-deployment confirmation.


## v0.11 — bounded registered KR historical gap repair (2026-12-24)

- Reuse reviewed 40-session KR calendar; compare separate venue-keyed store to active registered instruments, exclude legacy six ETFs (original exact-date repair continues unchanged). Select newest missing date and one market; skip market/date attempts for at least seven days. A single explicit KRX private POST route fetches only one exact date/venue (up to 100 requested symbols), no retry, no fallback, no price logging. Strict source date, identity, OHLCV, duplicate and response validation; append only, no legacy row changes.
- No new cron. The existing weekday 22:00 KST slot may run registered repair only after latest valuation and old repair complete with safe outcomes, and only if all existing authorizations plus `KR_REGISTERED_BACKFILL_AUTHORIZED=true` and KRX bridge `KRX_REGISTERED_BACKFILL_ENABLED=true` are explicitly enabled. Claim one KST day atomically before service call; failures consume that day's allowance. No live API access or production changes in this stage.
- Inventory bounded at 4,000 rows; verified calendar outside its existing through-2027-01-31 scope is held, not guessed. Historical storage accepts only the selected reviewed date within the bounded 100-day lookback; ordinary daily history retains its 14-day check. Rows never overwritten. Historical coverage grows gradually; no real 40-session data completion claimed. New history retention, metering and alert integration are pending before activation.
- Verification: 30 local scripts, GitHub Actions run 51490245333 successful at commit acda9e87f9c5c7035548f72bba751ad1b059324c. Tests exercise exact missing historical day, preserved legacy data, authentication and opt-in, invalid/duplicate source rows, atomic concurrent claim, 401/403/429 no retries, cooldown, and 40-session completion in SQLite fixtures.


## v0.12 — shared history-operation budget guard (2026-12-24)

- Reuse the reviewed Cloudflare metering decision contract with a single-use operation attestation, explicit account and DB scope, entire-account upper-bound including reservations, current UTC-day 15-minute measurements and reviewed operation cost. Conservative 90% project margin on storage/rows/requests, not a provider quota claim. KR backfill requests require verified KRX free capacity and one call; US daily batch reserves up to six Alpaca calls. Provider rate restriction checked before cleanup considerations. No actual billing or provider measurement requests, plan upgrade, or production data access.
- `KR_BACKFILL` now requires a current proof before inventory/requests. `V17_HISTORY_BUDGET_GUARD=true` optionally enables gate for new registered KR daily storage and dedicated US daily scheduled collection; existing legacy flows and intraday collection unchanged. Private environment variables `V17_HISTORY_BUDGETS`, `V17_HISTORY_ACCOUNT_SCOPE`, `V17_HISTORY_DATABASE_SCOPE` are required when guarded; real authoritative measurement feed and provider-capacity attestation not yet connected. Reservation ledger claims one operation ID atomically; no reusing approval, no automatic paid request.
- Separate explicitly authorized cleanup applies solely to KR recovery-attempt metadata older than 100 days, 30 oldest records maximum, only following actual storage-capacity block and independent cleanup cost proof. Never delete investment entries, registry, position records or immutable source OHLCV. Do not claim bytes reclaimed; require remeasurement and new permission before collection. No cleanup executed on real data. Existing private cache responses optionally return sanitized budget-status envelopes; dashboard existing status line shows scoped collection holds, no extra fetch. Popup/actual provider outcome integration and automated account measurement remain pending.
- Verification: 31 local scripts, GitHub Actions run 51491683381 succeeded at commit 016a893e9a5a8c174fb5578cb8745ebdc9ba6314. Tests cover parity of standalone Workers and common evaluator, stale/paid/usage/provider blocking, atomic approval, cleanup cap and protected source, US schedule guard and KR/US cache-status notices. No main or live Worker deployment.


## v0.13 — read-only measurement bridge and rate restriction recovery UI (2026-12-24)

- Owner-run CLI `scripts/cloudflare-history-bridge-v17.mjs --observe` connects the previously reviewed observation contract to bounded HTTPS transport: exact approved account inventory GET and read-only GraphQL query POST, max two attempts in one run, no redirect, retry, mutation, production SQL or deployment; private read-only token via environment only. Explicit recent read/no-incremental-cost permission required. Actual API account/token verification not performed. Sampling and delay remain unknown, not a verified account upper bound.
- Offline `--prepare` prepares one scoped private operation-settings candidate only after existing independently reviewed account upper-bound and operation-specific estimate, explicit provider free-capacity review (KRX/Alpaca), reservation identifier and rate-status-ledger cost. Current runtime requires that cost inclusion for provider operations; old proofs without it are blocked. No automatic authorization, secret publication or Worker enablement. Real independent metering input and recurring review remain pending.
- Persist most recent actual 429 in separate bounded operation-keyed table for guarded KR_BACKFILL / US_DAILY. Resume requires fresh reviewed unrestricted provider timestamp strictly newer than last observed restriction, fresh budget proof, unused reservation and existing scheduling gates; user acknowledgement never authorizes requests. Cache responses expose only sanitized reason. New dashboard uses existing alert UI for market-scoped warnings; preserves last confirmed restriction on failed cache reads; still preserves previously stored analysis references. Existing legacy workflows unchanged; no new cron or actual live requests.
- Verification: 32 local test scripts; GitHub Actions run 51492931279 succeeded at commit 17a808e817ad0e707955f77dce3cf355bf4361cf. Tests exercise exact bounded transport, invalid permission/429, token non-exposure, independent review, recent proof, 429 persistence and later proof, acknowledgement and cached error retention. Actual live dashboard popup, provider token, account quota and D1 operation remain unverified. No production deployment, paid change or order. Next: integrate verified history into long-term accumulation analysis; separately complete operational metering checks before any guarded collection is enabled.


## v0.14 — registered instruments accumulation research view (2026-12-24)

- Reuse the existing audited registered KR/US price view results with opt-in validated series (40 consecutive dated closes). Avoid a duplicate audit/fetch; keep the original price views and existing order/valuation rules. KR new symbols must have ID-keyed history (legacy six ETFs retain old history); legacy symbol-only fallback for other symbols cannot feed this new research. Confirm market calendar and series dates, preserve account dedup and archived/excluded handling. US split-adjusted series must pass existing audit. No new external data or storage writes.
- Read-only research panel with explicit selected instrument and user-entered hypothetical KRW amount. Descriptive recent 20 closing-price zone = minimum of last 20 closes through lower of latest close and 20-close mean, next reviewed scheduled session, close/mean and percentage drawdown/recovery. Native KRW/USD, optional valid reference FX conversion for US. Not a support estimate, predicted range, validated limit price, usable tick, or buy recommendation. No historical corporate action evidence certified by KR raw bars. CONY paused and SPCX existing non-core strategy excluded from accumulation calculations.
- Compare 100:0, 80:20, 70:30, 60:40 hypotheses, no default selected ratio or assigned actual funding. Integer arithmetic keeps exact budget complement; unspent reserve remains hypothetical. Risk gate reuses existing evidence policy but no fundamental evidence/capital authorization assumed. Actual allocation and order fields remain null/false. User selection only in page memory; no new storage or trade routing. Actual per-symbol risk evidence, opportunity calibration, funding/fees/tick/FX and next-session reservation price remain unverified, for next stage.
- Verification: 33 local scripts, GitHub Actions run 51493914996 succeeded at commit 9d1e4344353dd7ad6140c498909d081d2f958bbe. Tests include registered new KR/US, verified 40-session identity, missing/invalid/ambiguous data, excluded instruments, exact hypothetical budget, reference FX freshness, mock DOM and retained selection. Actual private data and live browser not verified. No production deployment or paid change. Next: evidence-based opportunity comparison and explicit budget/price conditions, not automatic orders.


## v0.15 — 등록 종목별 위험과 기회매수 가설 연결 (2026-12-24)

- Added `long-term-registered-opportunity-view-v17.mjs`; the registered accumulation panel now exposes explicit drawdown/recovery thresholds, hypothetical KRW budget ratio and native-currency reference ceiling, with per-instrument condition state. Risk review JSON is loaded only into the current session; no upload, persistence, provider call or order. Full market/venue/symbol scope, asset type, reviewer attestation, source URL, observation/expiry and corporate-action coverage gates are required. URLs are not automatically independently verified.
- Review bundle schema `v17-risk-review-bundle`, `reviews[]`: each `v17-instrument-risk-review` needs instrumentId, reviewed=true, reviewedAt (Unix ms), assetType for non-core/non-KRX-ETF and evidence by required key (instrumentId, verified=true, HTTPS source, observedAt, validUntil, status clear/high); corporateActionReview needs instrumentId, verified=true, noPriceDistortingEvent=true, source, from/through (YYYYMMDD), checkedNextSession and reviewedAt. No actual market evidence accompanies the fixture.
- Unknown/high risk, action uncertainty, invalid price evidence or missing conditions hold/stop. All amounts are hypothesis-only; actual price and quantity null, no order. CONY/SPCX remain excluded. No ledger, existing collector settings, production deploy or paid provider changes.
- Local 34 verification scripts passed. CI workflow 51503498232 succeeded on 0c57af5e621da7ca3c651db26c4faf29a04ca7f7. Fixture verifies scoped identity, risk priority, missing/stale review, corporate action gating, explicit hypothesis, cap, budget conservation, newly registered asset and no orders.
- Next: official evidence acquisition/review workflow, practical review-file preparation, backtests, actual tick/fees/FX/balance and reservation validation. No production activation yet.


## v0.16 — Official evidence review guide and reservation-price/cost rehearsal (2026-12-24)

- Added `long-term-order-price-candidate-v17.mjs` and UI in the existing registration-based accumulation research section. Re-evaluates the v0.15 risk/corporate-action/price gates, requiring an explicit user quantity (positive integer shares), account alias, broker, exact instrument ID and next-session evidence. No auto-selected quantity or account.
- Reviewed contiguous tick-band table represented by integer units of 1/10000 native currency, rounds cap downward without extrapolation and holds if below observation lower bound. Requires session-scoped, fresh reviewed fee all-in conservative upper bound and for USD, conservative KRW/USD conversion bound. All amounts calculated in integer arithmetic with conversion and fee rounding upwards. If cost exceeds hypothetical allocated budget, holds. Actual order price/quantity null; no execution, storage, provider calls or portfolio edits.
- `V17_EXECUTION_REVIEW_GUIDE.md` describes official DART, KRX, SEC EDGAR, SEC tick rules/latest exemption order 34-105656, fund and broker-specific review sources and executionReviews input format. No live account-specific fee or FX, tick band, independent proof of official source or actual reservation eligibility was attested. This is a conservative research simulation only; actual cash, limit restrictions, order cost/settlement, fractional orders and partial fills remain unverified.
- Local 35 verification scripts passed, including KR/US/new instrument, precise rounding, risk stop, stale or duplicate review, mismatched account/session, budget bounds, overflow, and UI mock. GitHub Actions run 51505612661 succeeded on e017277f6db5a8b7be0008c53b3e87bea8acd5ea. Existing collector and ledger unchanged; no production deployment or added provider requests.
- Next: reviewer-friendly evidence-file preparation/renewal, actual official evidence collection/verification, backtest and live read-only broker eligibility/cash checks before any actual reservation workflow.


## v0.17 — Review management and expiry/renewal overview (2026-12-24)

- Added `long-term-review-management-candidate-v17.mjs` and the review management details within the existing accumulation panel. Uses registered full market/venue/symbol identity and existing asset-type risk keys, with exclusions maintained. Overview deduplicates registered symbols and shows current, due soon, missing/unconfirmed, expired, high and excluded. The existing opportunity gate is consulted; no new investment approval is inferred.
- Existing 30-day risk review and evidence-specific expiry and 24-hour corporate-action/execution metadata windows are reused; UI warning horizons of three days and two hours respectively are provisional development defaults. Execution overview assesses scope and freshness only, not tick-band/fee/FX semantic validity or broker execution eligibility; the v0.16 simulator remains authoritative for its own gates. Screen status is rechecked on render/interaction or manual refresh, not in the background.
- User can generate a single-instrument unverified JSON skeleton (all verification flags false, missing values blank/null), optionally including broker and account alias execution review; open existing record, edit text, explicitly replace only selected instrument, or export full current bundle as copyable JSON. Imported/merged bundle retains 100-record/65536-character limit, mismatched ID and duplicate keys rejected; failed replacement preserves other records. No automatic trust, data sourcing, persistent storage, credentials, portfolio edits, network, order or production deployment.
- Official review routes remain documented in V17_EXECUTION_REVIEW_GUIDE.md. Review sources and actual account conditions still need manual evidence collection and verification. User can manually retain a JSON file; no automatic sync/alerts. Local 36 verification scripts passed; CI run 51507618290 succeeded on 97c79f01971265dd425256c1b88912681c32d893. Fixtures test draft unverified, KR/US/new types, expiry/due/high, scope, duplicate aliases, no unintended replacement, UI editing, no orders.
- Next: point-in-time verified data and risk-evidence alignment for accumulation/backtest hypotheses, without future-data leakage or added paid providers. Actual operations remain blocked pending account and evidence verification.


## v0.18 — Matched registered accumulation backtest (2026-12-24)

- Added `long-term-matched-backtest-view-candidate-v17.mjs` plus explicit compare action and result table in existing accumulation panel. Uses existing `simulateIntegrated` for 100:0, 80:20, 70:30, 60:40 matched per-instrument contributions, period, user-defined cost/withholding, whole/fractional share model, and drawdown/recovery thresholds. First 20 sessions accumulate idle contributions; evaluate closing signal with prior 20 closes and simulate next open only. Results include contribution return, unit-index maximum drawdown, cash and reserve, dividends and fees, not automatic ranking or order.
- Requires full instrument ID, reviewed complete market calendar and raw OHLC/split-free complete corporate/distribution coverage, checks all dates within existing reviewed calendar bounds. Outside known calendar windows relies on user-supplied review. Cash distributions require confirmed payment and amount with contemporaneous declaration before ex-date. US uses the existing lagged reference FX resolver plus reviewed source/vintage/availability no later than conservative UTC-day-start cutoff; this is not executable FX. Risk snapshots reviewed before the same cutoff (<=30d; individual source/observed/available/expiry and full ID) required for eligibility, no current evidence retrospectively substituted. Missing or high risk blocks next-session simulated buy; no eligible signal at all blocks comparison. Partial missing history labeled as coverage incomplete. Actual risk source accuracy is not independently authenticated.
- Input file guide `V17_MATCHED_BACKTEST_GUIDE.md`: bounded 4 MB, 22–2500 dates single instrument; user selects explicit assumptions; no network/persistence. Explicit compare caches only in UI memory and changed assumptions require rerun. No cross-market aggregate, live trades, additional provider calls, collection or portfolio changes, production deployment. No actual dataset or real performance claimed.
- Local 37 verification scripts passed, including same cash, first 20 sessions warmup, prior close only, future bar mutation invariance, missing/late risk and FX, reviewed calendar gaps, distributions and UI explicit run. GitHub Actions run 51508780702 succeeded on 1fd5a3a51c1818f2a7d602ec98011fc74c576509.
- Next: obtain independently reviewed actual historical data (prioritize registered long-term holdings), assess availability of historical point-in-time risk and FX, use separate read-only dataset and zero-cost gates, and report actual matched results only after validation. Account-specific cost/eligibility, split normalization, wider periods, actual brokerage operations remain unresolved.


## v0.19 — All registered domestic/US/new-instrument historical data intake (2026-12-24)

- Added `long-term-backtest-data-intake-candidate-v17.mjs`. Existing audited registered US and KR price rows now expose separate 40-bar OHLC reference previews to the accumulation panel (KR raw cache, US split-adjusted cache); previous close series and price decisions are unchanged. New KOSPI/KOSDAQ/ETF and US instruments use dynamic registered full ID, account duplicates removed and existing exclusions preserved, even where no history yet exists. Cache reference draft explicitly leaves all verification flags false; split-adjusted US OHLC is not raw execution data.
- Per-instrument dataset intake supports multiple selected JSON files, atomic format/identity/currency/duplicate/size gate, 4 MiB per file, 16 MiB combined, up to 100 registered instruments. Valid replacement affects only supplied instruments; failed import preserves existing dataset state. Overview groups markets and displays registration, cache, imported count and selected risk snapshot counts. In-memory comparison results are per instrument and do not retain full history arrays. UI copy draft contains no evidence verification; v0.18 validation still controls whether comparison can run. No automatic data sourcing, orders, ledger writes or persistent storage.
- `V17_DYNAMIC_DATA_INTAKE_GUIDE.md` documents existing cache provenance, KRX ETF/KOSPI/KOSDAQ official APIs, Alpaca Basic historical data coverage and raw/adjustment parameter, SEC EDGAR submissions/XBRL, other official review paths. Prior KR distribution notices are partial (not full actual payments/corporate coverage). Actual personal-account access, quotas and original historical prices/risk/FX/payment evidence still not confirmed; no extra provider API requests or paid subscription changes made. No actual backtest results claimed.
- Local 38 verification scripts passed, including domestic ETF/KOSPI/KOSDAQ, US core and new symbols, account dedup, excluded/missing, full OHLC preview data basis, unverified draft, multi-file atomic import, registered selection and UI. GitHub Actions run 51510515536 succeeded on fda1074992031180f23656381465375bbb502473. Existing collection and ledger, scheduled jobs, main branch and production deployment unchanged.
- Next: read-only actual data acquisition with existing cache reuse and account/operation-specific quota checks, identify missing official historical evidence without future leakage, test real datasets only when validated. No production activation yet.

## v0.20 — 2026-12-24: saved raw history intake and audit-only gate

- Dynamic registered US / KR ETF, KOSPI and KOSDAQ / newly registered instrument coverage; same identity and exclusions. Read-only saved KRX and Alpaca raw native response normalization. Source/scope/price/duplicate/size/pagination validation; malformed import preserves prior data. No network or order in import.
- Session-only review draft preserves unverified flags, separates US split-adjusted cache from raw saved prices; KR cache overlap conflicts stop draft. Audit-only button uses selected instrument's existing historical validation gates without simulation, fee or order assumptions.
- 39 local verification scripts passed, including simulated all-market inputs and negative cases. GitHub Actions run 51512692241 succeeded at 2809c8f4df35708673c7507e748354a4d0d7759f. Guide: V17_RAW_HISTORY_INTAKE_GUIDE.md.
- Actual raw provider exports not found in the current workspace or title search; no live provider/account calls or confirmed historical-price verification. No production deploy, ledger/collector writes, paid plan or actual order. Next: secure read-only existing exports and verify actual account entitlements and data completeness before further collection.

## v0.21 — 2026-12-24: export existing collected price-cache evidence

- Reuse authenticated in-memory domestic history and US daily cache payloads already read by the dashboard. No additional D1/Worker/provider request, writes, credential handling, or order routing. Registered US/KR/New instruments are scoped by full ID, deduplicated and existing exclusions retained.
- Existing domestic registered and scoped legacy ETF caches export validated OHLCV, conflicts stop the affected symbol, and missing confirmed-window dates are listed. US export requires matching audited 40-bar split-adjusted preview and cached source/valuation metadata. Export does not attest raw trade prices, source authenticity, verified calendar, distribution/corporate history or FX.
- Long-term accumulation > four-ratio backtest > current collected daily price export: one button creates a sanitized JSON download with selectable text fallback. Only instrument identity, currency, price/volume, coverage and explicit unverified flags; no account, balance, basis, quantity, ledger or secrets. Existing candidate/verified backtest inputs unchanged.
- 40 local scripts passed. GitHub Actions 51543911021 succeeded at dacde658bfb7c5e6d628b925d0d5777184a9efc2. Synthetic tests cover all markets, newly registered, paused/missing/conflicting, no secret leakage, export UI. No production deploy or actual authenticated export confirmed yet. Next: use the existing preview login after confirming deployment and export a JSON snapshot, then audit real instrument coverage before budgeted retrieval.
