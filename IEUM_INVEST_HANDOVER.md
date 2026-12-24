# IEUM INVEST 개발 인수인계 기록
기준일 2026-12-24 / 문서 v1.0
창안자·기획자·개발 책임자 박정호 (Park Jungho) / AI 지원 이음(ChatGPT)
Copyright © 2026 Park Jungho. All Rights Reserved. 자체 권리 범위에 한함.

## 공통 기준
IEUM_INVEST_DEVELOPMENT_STANDARD.md (436877dd72a3d0f944cab152325dbad53fce3e55). 모든 기기 동일 기준. 기존 투자기록과 인증키 보호, 추가 비용 방지, 검증 후 배포. 공식 RGB 로고와 프로젝트명 및 저작권을 PDF 표지에 사용.

## 개발 환경 및 브랜치
- 저장소 pdk7101/Jungho. 운영 브랜치와 개발 브랜치 분리.
- 브랜드: development/ieum-invest-brand-20261224 (a57ffb005ca0efe99acbbcdddfbbfd95dccbcfe1).
- Android 및 수집 서버: development/v17-android-collector-pilot.
- Cloudflare Workers 및 D1, Android Java/WorkManager, Kiwoom REST API, GitHub Actions. PC 상시 가동 불필요 목표.
- 운영 Worker 실제 버전은 아직 대조하지 못함. 덮어쓰기 금지.

## 완료된 소스 변경 (운영 배포와 구분)
- Android RGB 로고 e71e4242968ca721fba307690384d73798a8d2a4, manifest 732f5f2a350ee982ec41d06889eca7295efab151, UI 31e72f77dd778360c626b46b35fe8d39532438c2.
- versionCode 2 / versionName 0.2.0-dev: 9743ced98a4e7b7fbc51195459dd43fed6ad40d9.
- 날짜 처리 TradeDates ac73483787ee6494ab52c934bc376434afaeee42, CollectionWorker 95080b6bf892a706f598ae51b7af29bc20331a68, MainActivity 572d6cb3338931fdadb91e55b16a45af5223edfd.
- 서버 날짜 제한 d13fb45ee64abad8789a2f5d1bb9159979f7f402, 테스트 073db7dd6f744f99b3d4cdec64dcd50bbd43b7f1.
- 오후 18:00 KST 이후 평일 당일 후보 수집 허용. 실제 휴장일 및 확정 종가 검증 미완료. verified=false, signalEligible=false 유지.
- 기존 Android는 Wi-Fi 기반 WorkManager 1시간 주기, 6개 고정 종목. 신규 종목 자동 연동 미완료.
- 기존 앱 TOKEN_8050 오류 관찰. 원인 확정 전 인증키 변경 금지.

## 다음 작업 순서
1. Node 22 이상 환경에서 node --test kr-mobile-candidate-worker-v17.test.mjs 실행. Android TradeDates 경계 테스트 추가 및 빌드 검증.
2. 운영 후보 Worker 버전 대조, Kiwoom 인증 오류 원인 확인, 실제 거래일 및 종가 검증.
3. 국내/미국/신규 종목 동적 연동, 데이터 한도 및 오류 알림.
4. 기존 APK 서명 확인, 안전한 업데이트 경로 구현. 기존 앱 삭제 금지(키 보존).
5. 운영 배포 및 실제 수집 검증. 미검증 종가로 투자 신호 생성 금지.
6. 개발 PDF 갱신. 기존 문서: IEUM_INVEST_개발환경_기술기록_v1.0.pdf, IEUM_INVEST_개발기술기록_20261224_v0.2.0-dev.pdf (별도 보관 여부 확인 필요).

## 인수인계 한계
이 문서는 현재 확인 가능한 개발 상태 요약이며 과거 채팅 전문, 전체 소스 스냅샷, 운영 설정 백업이 아니다. 테스트 실행 및 배포 성공을 주장하지 않는다. 삭제 전 PDF 원본을 별도 저장하고 필요한 과거 대화 및 파일을 확인한다. 인증키는 문서에 포함하지 않는다.

## 후속 검증 기록
- 서버 수동 테스트 workflow 등록: 15a9b589a7f0142079c78612e4724fd15ecd4456. 실행 결과 미확인.
- Android 날짜 경계 테스트 추가: efc7210ad99fb0b63c7099bf3ed7efac8385caf4.
- Android Actions 실행 51586053896: 조회 시 in_progress. 성공 여부 미확정.
- 운영 배포 및 기존 앱 삭제 금지 유지.

- Android Actions 51586053896 최종 conclusion=success 확인. 운영 설치 및 서명 연속성은 미검증.
- 거래일 검증 설계 등록 df01d893d6c787ca301041108a5461798d56bd12. 구현 전.

## 문서 통합 v1.1
기존 v0.19(39쪽), v0.20(40쪽)의 모든 페이지가 v0.21(41쪽)에 동일하게 포함됨을 렌더 해시로 확인. 개발기술서 v1.1 53쪽, 교육용교재 v1.1 4쪽 생성. PDF는 사용자 다운로드용이며 GitHub에 PDF 원본을 업로드한 것은 아님. 개발기술서 내 기존 41쪽의 렌더 일치 확인. 거래일 모듈 26340cf71e0e2da9ad05d3c579ee906bca22118e, 테스트 989ddf73cf41c7fcdb1ab9138e021deef653e17b, 통합 workflow 9f0153c910980812182448cdefddb4ffa6adea51. 서버 테스트 실행 및 공식 일정 연동 미완료.

## 거래일 모듈 실제 단위 테스트
2026-12-24 Node.js v22.16.0 독립 환경에서 node --test ieum-trading-calendar-v17.test.mjs 실행: 10 pass, 0 fail. 로컬 git blob 해시와 GitHub 원본 일치: 모듈 d8dd67dffadc6ec368afa1390a08a36a2693329e, 테스트 b2c0628294cf7cb4a71b3ecdefb9e43670e0556d. 합성 일정 사용. 공식 일정 연동, 기존 후보 서버 9개 테스트 및 운영 배포는 미완료.
