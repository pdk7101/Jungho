# V17 Cloudflare 저장·비용 측정 연결 후보
- Cloudflare 공식 문서(2026-12-23 확인): https://developers.cloudflare.com/d1/platform/pricing/ , https://developers.cloudflare.com/d1/platform/limits/ , https://developers.cloudflare.com/d1/reference/faq/ , https://developers.cloudflare.com/workers/platform/pricing/ . 계정 합산 저장량 및 DB별 상한, D1 읽기/쓰기 행 수, Workers 실행 예산은 서로 독립적이다. DELETE 및 인덱스 변경도 쓰기 사용량에 포함된다. 기존 D1 응답의 meta.size_after/rows_read/rows_written은 DB 크기/해당 쿼리 사용량이지 계정 전체 잔여량이 아니다.
- 새 측정 호출 없이 기존 결과 메타데이터 및 확인된 대시보드/계정 전체 상한을 입력받는다. 실제 계정 플랜 및 한도를 하드코딩하지 않으며, 30일 내 검토한 무료 플랜 한도, 15분 내 계정 합산 사용량 보수적 상한(예약량 포함)과 DB 실측, 동일 UTC 일자, 요청/저장 작업 비용 상한을 모두 확인한다. 사용자 계정의 실제 사용량이나 무료 권한은 확인하지 않았다.
- DB별 및 계정 전체 잔여 공간 중 작은 쪽을 적용한다. 읽기/쓰기/Workers 요청 및 예상 1회 CPU/쿼리 한도 중 하나라도 부족하면 추가 작업 차단. 정리 비용은 수집 비용과 독립적으로 검증하고, 예상 삭제량을 실측 확보 공간으로 간주하지 않는다.
- 통합 후보는 확인된 단일 최신 샘플만 넘긴다. 이 단계에서 과거 추세 측정 이력 자동 연결은 하지 않는다. 별도 COST 알림은 공급처 알림과 구분한다. 이 판단은 실행 승인이나 비용 보장이 아니며 실제 동시 작업 예약·사용량 보수적 상한 증명, 직접 계정 확인 및 운영 어댑터가 후속 필요하다.
- 실제 SQL, 분석 API, 저장 삭제, 유료 전환, 운영 배포 없음. 합성 값은 공식 계정 한도를 나타내지 않는다.
