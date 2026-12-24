# V17 v0.16 — 예약가격·비용 모의 계산 검토 지침

## 공식 자료를 직접 검토할 곳
- 국내 기업 공시: 금융감독원 DART https://dart.fss.or.kr/
- 국내 주식 호가: KRX https://global.krx.co.kr/contents/GLB/06/0602/0602010201/GLB0602010201T3.jsp
- 국내 ETF 호가 및 상품 특성: KRX https://global.krx.co.kr/contents/GLB/02/0201/0201030203/GLB0201030203T8.jsp ; ETF 운용사 공식 상품·분배·NAV 자료도 확인.
- 미국 기업·ETF 공시: SEC EDGAR https://www.sec.gov/search-filings ; 운용사 공식 투자설명서·NAV·분배 및 기초자산 자료.
- 미국 호가 규칙: SEC https://www.sec.gov/resources-small-businesses/small-business-compliance-guides/tick-sizes ; 개정 시행 유예 명령 https://www.sec.gov/files/rules/exorders/2026/34-105656.pdf ; 실제 적용 거래일 기준 상장 거래소 및 증권사 규정 다시 확인. 개정 가이드의 숫자를 현재 모든 종목에 적용하지 않는다.
- 계좌별 주문·환전·수수료: 증권사의 공식 안내 및 해당 계좌에 실제 적용되는 조건을 직접 검토. 키움 원화주문 안내 https://www3.kiwoom.com/h/foreign/fostock/VWonOrderInfoView ; 토스증권 공식 앱/홈페이지의 해당 계좌 조건. 계좌별 할인·최소 수수료·반올림·세금·환전 스프레드·추가 비용 및 예약주문/정수주 지원 여부 확인. 일반 안내가 실제 개인 계좌 조건을 증명하지 않는다.
- 기업행위: 분할·병합·권리락·합병 등의 공시, 기준 가격 자료와 다음 거래일 영향 확인. 확인할 수 없으면 보류.

## 검토 JSON의 v0.15 종목별 review에 추가할 executionReviews 배열
각 항목: schema "v17-execution-review", instrumentId (전체 ID), accountAlias (개인정보 없는 임의 별칭), broker ("KIWOOM" 또는 "TOSS"), currency ("KRW"/"USD"), session (YYYYMMDD, 다음 예정 거래일), wholeShareLimitReservationSupported (실제 지원 검토 후 true).
- tick: reviewed=true, source (직접 확인한 HTTPS 원문 주소), observedAt/validUntil (Unix 밀리초), session, bands 배열. 각 band: fromU 포함, toU 제외, tickU 단위; 1원 또는 1달러 = 10000U. 시작 0, 빈틈 없는 오름차순, 각 하단은 tick의 배수; 국내는 정수 원. 마지막 밴드는 상한까지 포함하도록 충분한 범위를 검토한다.
- fee: 같은 reviewed/source/observedAt/validUntil/session, conservativeAllInUpperBound=true, rateBps (1=0.01%), fixedKRW (원, 최소/고정 비용 등 모든 비용에 대한 보수적 상한 포함).
- fx: USD일 때만 같은 reviewed/source/observedAt/validUntil/session, conservativeUpperBound=true, krwPerUsdU (원/달러의 10000배; 환전 스프레드 포함 상한). KRW이면 null 또는 생략.
- 검토가 완료되지 않은 항목에 true를 넣지 말 것. 예제 테스트 값은 합성 자료이며 실제 주문 조건이 아니다. 계좌번호, 인증키, 잔액은 입력하지 않는다.
- 원화 환산액 및 수수료를 각각 올림, 가격을 호가 단위로 내림, 사용자 입력 정수 수량 및 가상 배분 합계 내에서만 결과 표시. 입력 자료가 공식 원문과 일치하는지 자동 인증하지 않는다. 실시간 주문 가능 잔액, 실제 주문 효력/시각·최소 주문액·가격 제한·부분체결·소수점 주문·환율 변동은 별도 검증 필요.
- 파일은 일시 메모리로 처리. 네트워크·주문·원장 변경 없음. 실제 매수가, 실제 수량 결정, 매수 추천 또는 자동주문 결과가 아니다.
