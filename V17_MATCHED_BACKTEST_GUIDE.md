# v0.18 — 동일 조건 적립 비율 연구 (오프라인)

비교 실행은 과거 데이터를 검토한 JSON 파일에 한정된다. 현재 투자 종목의 위험 등급, 오늘의 환율 또는 최근 40일 종가만으로 과거 성과를 생성하지 않는다. 실제 원장, API, 주문, 외부 저장소에 접근하지 않는다.

## 파일 스키마: v17-matched-backtest (선택한 종목 1개, 최대 4MB)
- instrumentId: 등록 시장:거래소:종목 전체 ID, currency: KRW 또는 USD. 신규 종목은 assetType 명시.
- calendar: market, verified=true, complete=true, source(HTTPS 원문), sessions(실제 거래일 YYYYMMDD 오름차순 22~2500개). 기존 앱의 알려진 일정과 일치해야 하며 범위 밖 달력은 검토자 확인에 의존한다. 종목/시장별 정규장 일봉 사용. 누락된 거래일을 건너뛰지 않는다.
- priceSource, rawPrices=true, splitFree=true, bars: 각 거래일의 instrumentId/date/verified=true/open/high/low/close, 원시 가격(native currency). 가격 및 현금 분배와 관련된 분할·합병·권리 등의 기간 중 자본 변경이 없는 경우만 허용한다.
- corporateReview: instrumentId/verified=true/complete=true/noCapitalActions=true/distributionsComplete=true/source/from/to/reviewedAt (UTC Unix 밀리초, 종료일 이후 현재 이전). 전체 기간 공시·분배 이력 확인. 빈 분배 배열은 실제 분배 없음이 확인되었을 때만.
- distributions: 각 실제 현금분배의 instrumentId/currency/verified=true/source/exDate/payDate/perShare (세전 원시 주당 금액)/declaredAt (배당락일 UTC 00시 이전 공개되었다는 근거). 지급일과 금액은 사후 실현 기록을 검토한다. exDate는 확인된 거래일, payDate는 현재 이전 날짜. 지급 시점은 지급일 또는 다음 거래일 종가 이후 가용한 모의 현금으로만 처리.
- riskSnapshots: signal-date별 instrumentId/date/reviewed=true/reviewedAt/evidence. 검토일은 해당 날짜 UTC 00시 이전, 최대 30일 유효. 각 종목 유형별 위험 항목: instrumentId/verified=true/source/observedAt/availableAt/validUntil/status(clear 또는 high). 관측 <= 실제 공개 <= 당시 검토 시각, 유효기간은 신호일 UTC 00시 이상. 오늘 만든 과거 등급을 소급 적용하지 않는다. 없는 날은 unknown, 고위험 또는 미확인일의 신호는 다음 시가 모의 매수 보류. 과거 충분한 검토 이력이 없으면 전체 비교 보류.
- fx: USD 종목만, date/rate/verified=true/vintageVerified=true/source/availableAt. 당시에 공개된 원본 관측 및 공개 시각 확인. 기존 2일 지연/7일 최대 경과 참고환율 선택 엔진 재사용, 선택된 관측의 실제 공개 시점이 해당 거래일 UTC 00시 이후이면 비교 보류. 실제 체결 환율 아님.

## 비교 방식
사용자가 거래일별 가상 납입액, 매수비용 비율, 분배 원천징수율, 정수주/가상 소수점, 하락폭/회복률 가설을 직접 입력한다. 100:0/80:20/70:30/60:40 비율은 같은 기간과 총 납입금. 최초 20세션 납입금 이월 후 현재 종가와 앞선 20개 종가(직전 고점/전일 대비 회복)를 평가하고 다음 거래일 시가에서만 모의 매수한다. 검토가 부족하거나 고위험인 다음 날의 모의 매수는 보류. 분배금과 비용, 원화 환산, 미사용 기본현금/예비금 및 수익 대비 납입/납입 조정 지수 최대낙폭을 기록한다. 기존 integrated 엔진의 비율 비용 가설이며 실제 거래 수수료, 고정/최소 비용, 세금, 소수점 지원, 슬리피지, 주문가능 잔고와 다르다.
검토자 확인 플래그는 공식 원문 자동 인증이 아니다. 일부 위험 자료가 없을 때의 결과는 보류 기간을 포함한 제한적 연구로 표시한다. 자동으로 우수 전략을 선택하지 않으며 과거 성과는 미래 성과를 보장하지 않는다. 실제 과거 검토자료 확보·검증 및 다양한 기간의 독립 검증은 별도 단계이다.
