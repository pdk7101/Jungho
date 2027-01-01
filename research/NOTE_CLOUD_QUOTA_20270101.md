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
