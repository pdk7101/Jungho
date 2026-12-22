# V17 — Cloudflare 접속 및 종가 공급 해결 후보 (2026-12-22 KST)

## 구분해야 하는 세 종류의 인증
- Cloudflare 대시보드/Wrangler 관리 권한: 사람이 관리하거나 제한된 API 토큰으로 관리 자원 조회. 브라우저 세션 만료와 API 인증은 별개.
- V17 사용자 동기화: 허용된 Origin과 PORTFOLIO_SYNC_TOKEN. Origin/권한 오류(403/401), 미등록 path(404)는 키움 오류와 구분.
- Worker에서 키움으로 나가는 연결: PC에서 토큰/ka11081 조회 성공, Worker에서 수정된 키로 HTTP 200/returnCode 3/detail 8050 확인. 키움 IP 등록 정책과 일치. 키움 고객문의 본인 답변 대기. 동기화 키·앱키를 무작정 재변경하지 않는다.

## A. 키움 공식 경로
- https://openapi.kiwoom.com/intro/serviceInfo : 인증에 IP 등록 필수(최대 10개), 실전/모의 키 별도. 등록된 IP만 허용.
- 실제 고정 egress IP가 보장되는지 먼저 평가. 임의 IP 대역 등록·IP 무작위 변경·인증 우회 금지.
- https://developers.cloudflare.com/workers-vpc/configuration/vpc-networks/ : 전용 egress는 Zero Trust Enterprise 추가 기능이며 Worker Network binding 경유 필요. 일반 Workers Paid 구독으로 해결된다고 가정하지 않는다.
- Oracle Always Free 고정 egress 후보: https://docs.oracle.com/en-us/iaas/Content/FreeTier/freetier_topic-Always_Free_Resources.htm 및 https://docs.oracle.com/en-us/iaas/Content/Network/Tasks/managingpublicIPs.htm . idle 회수·용량 부족·공인 IPv4 비용/리전 자격·증권사 허용 여부를 확인해야 함. 계정/VM은 생성하지 않음. 승인된다면 외부 공개 프록시 대신 서버 내부 수집 작업이 먼저 안전한 구조. 개인 NAS/기존 PC는 실제 등록된 IP 및 운영 가능 시간에 한해 대안.
- 무비용 임시 복구: 이미 성공한 집 PC에서 ka11081 일봉을 여러 종목 일괄 조회하여 파일 미리보기로 검증. 매일 캡처할 필요를 줄이며, PC가 꺼진 기간은 다음 실행 때 날짜별 보충 가능하나 개장 전 자동성 보장 불가. 기존 kiwoom candidate 모듈(dev/kiwoom-auth-probe) 재사용.

## B. 한국투자증권 (KIS) 대체 공급 후보
- https://apiportal.koreainvestment.com/apiservice 및 https://github.com/koreainvestment/open-trading-api/blob/main/examples_llm/domestic_stock/inquire_daily_itemchartprice/inquire_daily_itemchartprice.py
- 공식 국내 일봉: FHKST03010100, /uapi/domestic-stock/v1/quotations/inquire-daily-itemchartprice. J=KRX, D=일봉, FID_ORG_ADJ_PRC=1 원주가(키움의 값과 다른 점에 유의). 한 요청 최대 100개 날짜, 종목은 1개씩.
- 실전 REST : https://openapi.koreainvestment.com:9443 . 모의는 별도. 계좌 및 API 키 필요. KIS가 고정 IP 등록을 요구하지 않는다는 주장은 공식 문서에서 확정하지 못함. Cloudflare Workers에서 실제 9443 TLS 연결, 토큰 및 시세 조회, 자동수집 허용, 일봉 확정시각, ETF 종목 응답 확인을 실제 테스트해야 한다. 
- 네트워크만 검증하는 비밀정보 없는 진단 → 등록/허용 조건 확인 → 비밀은 적절한 보안 저장소 → 1종목 진단 → 국내 ETF 전체 → KRX 정규장 원주가 교차 확인 → 100종목 한도 검사 → 기존 V17 공급 어댑터 연결.
- Cloudflare Free: https://developers.cloudflare.com/workers/platform/limits/ 1 실행 하위요청 50개 등 해당 시점의 제한을 점검. 100종목은 실제 기존 예약 흐름/다중 호출 지원 여부를 검토하며, 새 운영 크론을 임의 추가하지 않음.
- KIS가 허용하지만 Worker 포트/환경만 문제가 있다면 GitHub Actions 일반 러너가 대안. https://docs.github.com/en/actions/concepts/billing-and-usage 및 https://docs.github.com/en/actions/reference/runners/github-hosted-runners . 기본 러너 IP는 고정 아님, 키움 8050 해법 아님. 무료 사용량/프라이빗 워크플로 비용 상한·예약 지연과 비활성화 조건·금융 데이터 저장 금지 및 API 이용약관을 확인. 시세만 수집하고 D1 기존 승인된 보안 통로로 전송하는 설계 후보. 실행하지 않음.
- DB/LS 등 다른 증권사도 계좌, IP·포트·ETF·약관 확인 후 후보. 새 계좌는 사용자 선택 전 생성하지 않음.

## C. 다른 공식 자료
- 공공데이터 주식/ETF: https://www.data.go.kr/data/15094808/openapi.do / https://www.data.go.kr/data/15094806/openapi.do . 현 안내는 익영업일 13시 이후라 개장 전 자동수집 기준 불충족. 과거 일봉/결손 검증용.
- 신규 종목 발굴 공시/재무: https://opendart.fss.or.kr/intro/main.do . 주가 공급 문제와 분리해 구현 가능. ETF는 운용사 공식 자료 별도.

## D. Cloudflare 관리 접속
- https://developers.cloudflare.com/fundamentals/account/account-security/manage-active-sessions/ : 기본 72시간 비활동 세션 종료. 기존 로그인 세션 또는 사용자 직접 공식 로그인/2FA.
- https://developers.cloudflare.com/fundamentals/api/get-started/create-token/ : 기존 운영 데이터를 확인하는 경우 계정 범위 최소 읽기 권한, 만료일 지정. 사용자 지정 토큰은 비밀이며 채팅/스크린샷/GitHub에 노출 금지. 자격증명이 승인된 환경에 안전하게 저장될 때만 관리 API 사용.
- https://developers.cloudflare.com/workers/wrangler/commands/general/ : 로컬 공식 CLI whoami로 인증 상태 확인. 비밀값 출력 명령 사용 금지.
- https://developers.cloudflare.com/workers/observability/logs/real-time-logs/ : 기존 Worker 로그로 경로, 상태 코드, 예약 호출 여부 확인. API 응답 데이터/인증 헤더는 기록 금지.
- 운영 배포 버전과 시크릿 변경 버전이 다르면 먼저 실제 활성 버전 확인. 현 사용자 화면에서 마지막 시크릿 갱신 버전 승격 후에는 8050 확인됨. 재배포·롤백은 필요 근거와 검증 후 진행.

현재 결론: 등록된 PC 직접 조회만 실측 성공. Cloudflare 직접 키움 해결, KIS 직결, 무료 VM 및 GitHub Actions는 검증 전 후보. 추가 비용·새 계좌·운영 수정 없이 아래 개발 문서만 기록함.