# IEUM INVEST Android 업데이트 안전 절차
2026-12-24 / 박정호 / AI 지원 이음

현재 applicationId io.jungho.v17collector, versionCode 2, versionName 0.2.0-dev. 빌드 51586053896 성공. APK는 unsigned이며 설치 금지.

## 기존 APK 확인
기존 설치 APK 원본 또는 사용자 승인 하에 USB ADB로 adb shell pm path io.jungho.v17collector 실행 후 표시된 base.apk 경로를 adb pull로 복사한다. Android SDK apksigner verify --print-certs 기존.apk 로 서명 인증서 SHA-256을 확인한다. 인증서 지문은 비밀키가 아니다. 개인 서명키, 암호, API 인증키는 채팅이나 GitHub에 올리지 않는다.

## 업데이트 승인 조건
- 기존 서명키의 안전한 보유 여부 확인. 없으면 업데이트 중단.
- 기존 앱과 동일한 applicationId, 더 높은 versionCode, 호환 서명 인증서 확인.
- apksigner verify --print-certs 신규.apk 및 SHA-256 검증.
- 사용자 승인 후 기존 앱 위에 설치. 삭제, 데이터 초기화 금지.
- 기존 암호화 키, 설정, 자동 수집 및 중복 방지 동작 확인.
- 서명 불일치 시 강제 설치하지 않는다.

자동 업데이트 구현 및 서명 연속성 검증은 아직 미완료. 추가 유료 서비스 도입 없음. 운영 배포 없음.
