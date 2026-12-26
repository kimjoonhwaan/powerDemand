# 전력수급 대시보드

한국전력거래소(공공데이터포털 B552115) API로 수급현황과 원별 발전량을 보여준다.

## 로컬 실행
1. `npm install`
2. `.env.example`을 `.env`로 복사하고 `SERVICE_KEY` 입력
3. `npm run check` (API 4개 연결 확인)
4. `npm run dev` → http://localhost:3000

## Railway
- 리전: Southeast Asia (Singapore)
- Volume을 `/data`에 마운트
- 환경변수: `SERVICE_KEY`, `DB_PATH=/data/power.db`
- 빌드 `npm run build`, 시작 `npm start`
- 배포 후 `/api/health`에서 4개 API의 `error`가 모두 `null`인지 확인 (해외 IP 차단 여부)

## 알아둘 점
- 새로고침 버튼은 로컬(localhost)에서만 보인다.
- API는 화면을 열 때와 새로고침 버튼을 누를 때만 호출한다(성공 후 10초 안의 재요청은 저장값 사용).
- `sumperfuel5m`은 최신 1건만 주므로, 조회한 시점의 값만 저장된다.
- `PwrAmountByGen`은 `baseDate`(KST 오늘)를 붙여 조회한다. 추이에서 풍력은 신재생에 포함된다.
- API가 간헐적으로 `01` 오류를 내서 최대 3회 재시도한다.
- 발전량은 최근 24시간 기준이다(5분 MW 값의 합 ÷ 12). 어제 데이터도 함께 받는다.
- 발전량 분석 화면은 정산 데이터(`PvAmountByPwrGen`)를 날짜별로 받아 DB에 캐시한다(최대 92일). 정산 데이터는 약 두 달 늦고, 나중에 수정 정산으로 바뀔 수 있다.
- 과거 비교의 수요는 `PwrAmountByGen` 합계를 쓴다(현재수요와 일치).
- 기온(서울): 오늘은 기상청 초단기실황, 과거는 ASOS 시간자료(`AsosHourlyInfoService`, 별도 활용신청 필요).
