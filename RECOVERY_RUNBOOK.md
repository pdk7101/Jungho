# V17 복구 절차 — 2026-12-02 14:14 KST
이 문서와 [복구 설정 명세](RECOVERY_CHECKPOINT_2026-12-02.json)는 비밀값·개인 투자기록 없이 복구 기준을 보존한다. 자동 배포 파일이 아니다. 복구 브랜치 recovery/v17-2026-12-02-1414는 보존용으로만 사용하며 이후 수정하지 않는다(브랜치 보호 설정은 별도 미확인). 변경 후에는 새 날짜의 복구 명세를 추가하고 기존 것을 덮어쓰지 않는다.

## 1. 복구 전 읽기 전용 확인
- 현재 활성 Worker 버전, 실제 코드 Git SHA/Blob, 일반 변수, Secret 이름, 바인딩, 예약 목록을 기록하고 명세와 대조한다. 실제 Secret 값은 기록하지 않는다. 원본 코드와 설정의 정상 기준을 따로 검증한다.
- 기존 9e558d6c는 실제 연결 및 자료 표시가 확인된 기준이지만 최신 자동 수집 성공은 아직 미검증. 오류 시 미국 fallback만 문제가 되면 accb78bf, 미국 코드 전으로 되돌릴 필요가 있으면 f413ad7c, 더 이전 기준은 명세에 따른다. 배포 버전 복구가 기존 변수/바인딩에 미치는 영향을 먼저 확인한다. d1e0f05d 금지. Worker 롤백과 D1 복구는 별개이며 자동 실행하지 않는다.
- 미리보기 배포 장애는 해당 Pages의 정상 배포 이력과 고정 Git 커밋을 대조하여 별도로 처리한다. 검증 artifact 합성 가격을 실자료로 사용 금지.

## 2. 실제 데이터 별도 백업
- 운영 sync Worker 및 미국 일봉 Worker의 현재 DB 바인딩 이름과 실제 D1 데이터베이스 이름을 확인한다. 임의 추정으로 복구 대상 지정 금지. D1 production 스토리지의 Time Travel은 공식 문서상 기본 활성, 무료 7일(legacy alpha는 다름). 현재 DB 유형/복구 가능한 시점은 직접 확인해야 한다. 공식: https://developers.cloudflare.com/d1/reference/time-travel/
- 장기 보존은 실제 DB 식별 후 별도 승인된 로컬 비공개 SQL export로 한다. 공식: https://developers.cloudflare.com/d1/best-practices/import-export-data/ . 사용자 PC의 암호화된 보관소에 날짜별 저장, 파일 크기 및 SHA-256 확인, 실제 원본 D1에 import/restore 하지 않는다. 허가되지 않은 시세 재배포 금지. GitHub, 채팅, 공개 Pages에는 내보낸 자료나 토큰을 올리지 않는다. 현재 export 미실행.
- 브라우저의 기존 가져오기 전 백업 키는 보조 복구 자료일 뿐이다. 캐시 삭제·브라우저 초기화 금지. 정상 휴대폰에서 기존 운영 키, PC 미리보기는 읽기 전용 키 사용. 401이면 키 재발급보다 정상 연결 확인 우선.
- 장기 자동 백업은 무료 한도/저장소/권한/암호화 및 사용자 승인 확인 후 별도 설계. 현재 신규 예약이나 유료 서비스 추가하지 않는다.

## 3. 복구 실행 승인 기준
- 현재 상태 및 데이터 백업 확인 후 별도 사용자 승인. 한 번에 한 대상만 변경. 코드/일반 변수 복구 시 Secret, DB, Cron 그대로 유지하고 기존 읽기/동기화 테스트부터 수행한다.
- D1 Time Travel은 전체 DB를 덮어쓰는 파괴적 작업이다. 최신 투자기록 손실 가능성 검토, 복구 직전 북마크와 별도 백업 확보, 복구 대상과 시점 명시, 별도 승인 필수. 현재는 복구 실행 금지.
- 실제 검증: PC/휴대폰 원금·평가·분배금·수량·평단 대조(공개 저장 금지), 연결 인증, 최근 종가 기준일, 기존 487개 판단 회귀, 국내 240개 필수 일봉/6종목, 미국 원시종가/환율/자동 평가. 미완료 항목을 실제 성공으로 기록하지 않는다.

## 4. 변경 후 의무 기록
- 정상 소스 SHA와 CI run, 실제 활성 배포 버전, 일반 설정값, Secret 이름(값 제외), 실제 확인 결과, 미검증 사항, 직전 복구 기준을 새 체크포인트에 저장한다. 기존 복구 브랜치 및 체크포인트 유지.
- 무료 클라우드, 컴퓨터 OFF, 기존 자동 실행 예약 유지. 실제 최신 자료 검증 전 매수 판단 안전 제한 유지. main 및 운영 설정 변경은 별도 승인.

## 2026-12-02 14:19 KST 운영 바인딩 실측 (추가 보존 기록)
- 사용자 Cloudflare 프로덕션 바인딩 화면 확인: DB(D1) → jungho-portfolio-sync, KRX_SERVICE → my-private-krx, US_SERVICE → jungho-v17. DB UUID 및 실제 백업 파일/복구 시점은 미확인.
- 관찰 가능성: Workers 로그 ON, 호출 로그 포함 ON, Workers 대시보드 로그 유지 ON, Workers Traces OFF, 이슈 OFF. 로그 내보내기 대상 없음(데이터베이스 백업과 별개).
- 기존 복구 브랜치 recovery/v17-2026-12-02-1414 및 체크포인트는 변경하지 않고 이 후속 증거를 추가 기록. 다음 단계는 연결된 D1 이름 링크를 열어 DB 상세 화면 확인, 실제 백업 전 DB UUID 및 복구 옵션 확인. 비밀값·개인 투자값 저장 금지. DB 복구/import/삭제, 운영 변경 없음.

## 2026-12-02 14:44 KST D1 실제 백업 및 로컬 복원 검증 (후속 기록)
- 생산 DB jungho-portfolio-sync, 운영 DB 바인딩 DB. 14:22 개요 6개 테이블, 94.21kB. 14:23 Time Travel 최근 7일 복구 창 확인. 책갈피 ID 발급/개인 저장 여부 미확인.
- 사용자 PC에서 Wrangler 4.170.0, 제한 OAuth account:read user:read d1:write 인증으로 14:38 실제 remote D1 export 성공. 파일 %USERPROFILE%\Jungho_Backup\jungho-portfolio-sync-20261202.sql, 61,853 bytes. SHA-256 f81ff17608a5d27934db8c0152f9b0104d56eea0badcc547a266af60e16b2de1. 동일 해시가 별도 jungho-portfolio-sync-20261202.sha256.txt에 저장됨을 사용자 화면으로 확인. 실제 SQL 파일 및 다운로드 URL, DB ID, OAuth 관련 값은 저장소에 넣지 않음.
- 14:42 사용자 PC의 Node 내장 SQLite :memory:에 SQL 실행 성공, PRAGMA integrity_check = ok, 테이블 6개(portfolio_sync, market_valuation, kr_daily_history_v17, kr_dynamic_close_v17, kr_history_backfill_v17, kr_history_attempt_v17) 확인. 행별 원본 대조 및 실제 Cloudflare 복원은 미실행. SQL 구조 및 로컬 복원 가능성 검증 완료, 독립 암호화 복사 및 Wrangler logout 결과 미확인.
- 기존 recovery/v17-2026-12-02-1414 보존. 실제 백업 증거를 별도 RECOVERY_DATA_BACKUP_2026-12-02.json 및 새 recovery/v17-2026-12-02-1444 브랜치로 보존. 실제 투자기록, 비밀값, 임시 다운로드 링크 미포함. 다른 Worker(jungho-v17)의 별도 저장소 백업은 미확인. 운영 9e558d6c, 기존 예약, DB 및 main 변경 없음. 다음 사용자 조작은 Wrangler logout 결과 확인 및 개인 암호화 저장장치에 복사. 정기 자동 백업은 미설정. 18시 국내 실측 및 다음날 오전 미국 실측 유지.

## 2026-12-02 14:48 KST 투자기록 백업 작업 인증 종료 확인
- 사용자 실제 터미널 화면에서 Wrangler 4.170.0 logout 'Successfully logged out.' 및 재실행 'Not logged in, exiting...' 확인. 로컬 CLI 로그인 종료 확인; Cloudflare Connected Applications 서버 측 권한 철회 여부는 별도 미확인. 기존 Worker 비밀키와 운영 예약 변경 없음.
- 14:38 SQL export 및 14:42 메모리 복원/무결성 검사 결과는 RECOVERY_DATA_BACKUP_2026-12-02.json과 recovery/v17-2026-12-02-1444에 보존. 기존 기록 수정하지 않고 이 종료 증거 추가. 독립 암호화 사본, 별도 미국 Worker DB 백업, 책갈피 개인 저장 및 정기 자동 백업은 미확인. 실제 운영 DB 복원은 실행하지 않음.
- 다음 단계는 오늘 18시 국내 자동 수집 검증 및 내일 오전 미국 자동 평가 실측. 기존 코드/데이터/설정 복구 기준을 먼저 활용. PC 상시 가동 또는 신규 예약 요구 없음.

## 2026-12-02 15:03 KST 미국 DB 백업 및 통합 보존 방침
- 실제 프로덕션 jungho-v17 Worker 바인딩 DB → D1 jungho-v17 확인. 사용자 터미널에서 15:00 remote SQL export 성공(jungho-v17-20261202.sql), 15:01 Node SQLite :memory: 복원 및 integrity_check ok, 9개 테이블(us_collect_registry_v17, us_collect_gate_v17, us_collect_quotes_v17, new_position_basis_v17, v17_test_registry, v17_test_basis, us_daily_v17, us_daily_gate_v17, us_split_upgrade_v17) 확인. 파일 크기 및 SHA-256 화면은 미확인. 15:03 Wrangler logout 성공 확인. 실제 운영 DB 복원/수정 없음.
- 사용자 요청: 국내/전체 투자기록 및 미국 시세 DB를 독립 SQL 파일로 유지하되 날짜별 단일 통합 백업으로 묶는다. 이미 검증한 국내 SQL 및 해시 재사용. 고정 소스 아카이브, 복구 명세와 절차, 각 DB 해시, 독립 암호화 보관 포함. 두 DB export 시각이 달라 원자적 동시 스냅샷 아님. SQL 및 비밀값은 GitHub에 올리지 않는다. 통합 파일 생성/암호화 및 미국 SHA-256 재대조는 아직 미완료. 운영 9e558d6c/예약/main 유지. 이전 복구 브랜치 유지.

## 2026-12-02 15:26 KST 통합 백업 생성 및 원본 일치 검증
- 사용자 PC %USERPROFILE%\Jungho_Backup에 Jungho_Full_Backup_20261202.zip (501476 bytes, 15:13 생성) 및 Jungho_Full_Backup_20261202.sha256.txt 저장 확인. 15:25 tar 목록에서 국내/전체 투자기록 SQL 및 SHA256 파일, 미국 SQL 및 SHA256 파일, Source_Code_20261202.zip 총 5개 확인. 소스 ZIP 다운로드 기준 471bccdafe01b896301dccb548737233e1a4007e (사용자 안내 기준, 내부 커밋 내용 별도 검증 미실행).
- 15:26 사용자 PowerShell 화면에서 ZIP 내 각 파일과 PC 원본의 SHA-256 비교 5개 PASS 및 ALL 5 FILES VERIFIED 확인. 양 DB는 이전에 각각 메모리 SQLite 복원/무결성 ok 확인(6개+9개 테이블). 압축 파일 자체의 원본 SQL과 일치 검증 완료. 운영 DB 직접 복원 및 행별 대조 미실행. 두 DB export 시각이 달라 동시 스냅샷 아님.
- 통합 ZIP은 아직 암호화되지 않음. 독립 암호화 저장장치 사본 및 별도 소스 내부 검증 미완료. SQL, 실제 개인 기록, 비밀값, .wrangler는 GitHub에 저장하지 않음. 기존 로컬 원본과 이전 복구 기준 유지. 이후 새 투자 입력은 본 백업에 포함되지 않으므로 날짜별 새 백업 필요. 정기 자동 백업 미설정. 기존 운영 Worker 9e558d6c, DB, 비밀키, 예약, main 변경 없음.

## 2026-12-02 21:08 KST 선별 일봉 수집 운영 반영 준비 (승인 전)
- #472 (46877701048) commit 87bf22bae2da97fd75a25979487c33abda45a45e 전체 job 및 개별 step success 확인: 기존 V16, V17, 국내 안전성, Targeted Korean history repair, browser smoke, artifact. #471 fallback OHLCV 재사용 성공도 유지. 합성 검사이지 실제 운영 수집 성공 증거 아님.
- 배포 후보 고정 SHA 87bf22bae2da97fd75a25979487c33abda45a45e: private-krx-etf-worker.js blob 269cfb4ff7e8e1558899c7f1ca888c4654cbb596 (266행), private-portfolio-sync-worker.js blob bf1e9279338e541c1c91293d64cb8e215e904b0b (625행). 기존 KRX 활성 19dfc338 (기존 소스 693b51dc48d18d7427e5599a6bd328cb07e50c20, blob a922c2acc84b8f630c470dcf31f9193bae0a9bcf); sync 활성 9e558d6c (09fea9341add8336aebface4ee1b33722823339c, blob 30839a65d976022dadb073b9e536433239cb8c09). 실제 전체 운영 소스 및 설정의 독립 해시 대조는 불가.
- 별도 사용자 승인 후 순서: 1) my-private-krx 기존 코드만 후보로 적용, 활성 버전/오류 확인; 2) jungho-portfolio-sync 기존 코드만 후보 적용, 활성 버전/오류 확인. 기존 KRX_DYNAMIC_ENABLED 및 KR_UNIFIED/HISTORY/BACKFILL 승인 사용, 새 변수/비밀값/바인딩/DB/예약/main 변경 없음. KRX 먼저 적용 시 구 sync는 새 capability를 무시, sync 먼저 적용 시 구 KRX에는 기존 조회 경로 유지. 실패 시 sync 먼저 9e558d6c, 필요 시 KRX 19dfc338 복구 검토, 각각 사용자 승인 및 설정 보존 확인. DB 전체 복원 금지. 기존 백업 이후 입력 보존.
- 다음 기존 예약 22:00 이후 TARGETED_PLAN/SAVED 로그(누락이 있으면), 12/3 08:30 이후 최신 날짜 및 240/240, 6/6 판단 실측. 최신 원본 미제공시 보류 유지. 후보는 기존 검토 달력 범위만 사용, 과거 누락 최대 2일, 반복 실패 날짜 우선순위 문제 및 달력 연장 남음. 실제 무료 한도/클라우드 응답 미검증. Cloudflare 직접 조작 도구 없음. 사용자 추가 조작은 승인 후 필요한 두 코드 배포만. 운영 변경 미실행.

## 2026-12-02 21:23 KST 선별 일봉 수집 운영 코드 배포 실측
- #474 (46879493790) 15a0b9744dff7fd94dcd50c443705b6ed7681414 전체 개별 검사 success. 기존 #472 검증 후보의 KRX 204행 Date 산술을 getTime() 차로 변경. KRX blob b27078bd6d637911186b7157726a4775fada3004, 265 실제 코드행(마지막 빈 줄 제외), sync blob bf1e9279338e541c1c91293d64cb8e215e904b0b, 624 실제 코드행.
- 사용자 21:18 편집기 오류 없음 확인, 21:19 my-private-krx f25cdfa2 활성 배포 화면 확인. 21:20 두 번째 코드를 첫 번째 편집기에 잘못 붙여넣었으나 당시 활성 f25cdfa2 유지, 배포하지 않도록 안내하고 편집 화면 이탈. 21:22 정확한 jungho-portfolio-sync 편집기 624행 및 기존 9e558d6c 확인. 21:23 신규 21854245 활성 및 버전 저장됨 화면 확인. 전체 실제 배포 바이트 해시와 환경 설정 독립 대조 불가. 사용자 승인 범위 코드 교체만 안내; 별도 변수, 예약, 비밀키, DB 복구/수정, main 및 jungho-v17 변경 없음. KRX 이전 버전 19dfc338, sync 이전 버전 9e558d6c 복구 기준 보존.
- 다음 즉시 V17 기존 읽기 전용 페이지 새로고침으로 연결/투자기록/분배금 및 가격 기준일 유지 확인(값 저장소 기록 금지). 기존 22시 예약 이후 TARGETED_PLAN/SAVED 또는 HTTP/INVALID 로그 확인. 공급원 미제공 시 보류 유지. 실제 자동 수집 성공 및 240/240은 아직 미확인. 사용자 PC/휴대폰 상시 실행 불필요. 새 일정 없음. 독립 암호화 백업 및 이후 입력 포함 백업은 미완료.

## 2026-12-03 21:19 KST 최신 운영 DB 백업 및 배포 전 확인
- 사용자 화면 확인: 21:16:47 jungho-portfolio-sync-20261203.sql 64,498 bytes, 21:17:01 jungho-v17-20261203.sql 27,505 bytes. 사용자 PC의 Jungho_Backup 폴더에 저장. 이전 12/2 파일 보존. 두 export는 별도 시각으로 원자적 동시 스냅샷이 아님.
- 두 SQL 모두 로컬 SQLite 메모리 복원 및 integrity_check ok, 각각 6개/9개 테이블 확인. SHA-256 파일 저장 명령 실행 후 21:18 Wrangler 4.170.0 Successfully logged out 화면 확인. 해시 파일 내용 및 독립 암호화 사본은 아직 미확인. 실제 DB 복원/수정 없음. 비밀값 및 SQL 원문은 기록하지 않음.
- PR #2 검토용 초안, head 27884dea7e2ad012cdf1f6728937945e33fc22bc, #565 모든 step 성공 및 mergeable=true. 기존 main 7dba315337a9ea2c5ab9a00baf53c9405af8cb17 보존. 최신 실제 종가 자동수집·휴대폰 V17 쓰기 실측은 미완료. 사용자 별도 승인 전 운영 병합/배포/권한 변경 금지. 신규 데이터 입력 시 백업 기준 이후 변경분 주의.
