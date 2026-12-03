# 국내 종가 대체 수집 후보 (KIS) — 2026-12-02

**현재 사용자 운영 조건에서 채택 제외.** 2026-11-27에 KIS 계좌 없음 및 신규 증권계좌 개설 제외가 확인되었다. 아래 내용은 비활성 개발 참고자료로만 보존한다. 사용자 조건 변경 없이는 추가 신청·키 발급·운영 연결하지 않는다.
- 기존 토스/키움 허용 IP 제한 때문에 일반 무료 Worker의 고정 출구 IP를 가정하지 않는다. 토스는 TOSS_READONLY_SETUP.md와 기존 후보 파서 보존.
- 공식 KIS 예제: https://github.com/koreainvestment/open-trading-api/tree/main/examples_llm/domestic_stock/inquire_daily_itemchartprice
- 서비스 신청: https://apiportal.koreainvestment.com/about-howto
- 정규 KRX 시장 J, 원주가 1, 일봉 D, 종목당 최대 100개. 조회 전용 GET. KIS 계좌 및 API 신청 필요. 사용자의 기존 KIS 계좌/키 보유 여부 미확인. 기존 키 재발급/신규 계좌 개설 요청하지 않음.
- kis-kr-daily-candidate-v17.mjs는 네트워크 주입 가능한 읽기 전용 후보 모듈. 토큰 발급/보관, 실행 환경, 라이브 호출, 비용 및 IP 정책은 별도 확인. 현재 운영에 연결하지 않음. 모든 결과 signalEligible/officialConfirmed/regularSessionConfirmed false. 공급원 제공 시점 및 ETF 8종목(문자 포함 코드), KOSPI/KOSDAQ 각 1종목 실측 필요. 정규장 확정 종가 및 수정주가/원주가 대조, 40 실제 거래일 캘린더 일치, 기존 KRX 원본과 가격 비교 및 차이 처리, 이용약관 확인 후 승인 필요. 실제 가격/키/계좌 값 공개 금지.
- 운영 DB, Worker, 예약, main, 기존 시세 판단 수정 없음. 새 CI 모의 테스트만 추가.
