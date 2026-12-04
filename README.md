# 식단노트 (PWA)

칼로리·물 섭취를 날짜별로 기록하는 iPhone용 식단 관리 웹앱. 빌드 과정 없이 정적 파일만으로 동작합니다.

## 기능
- 음식 검색(초성 검색 지원, 내장 DB 약 190개) 또는 직접 입력(1회분 / 100g당) → 칼로리 자동 계산
- 날짜별 기록 (이전/다음 날, 날짜 선택, 최근 7·30일 차트)
- 키·몸무게·나이·성별·활동량·목표로 하루 권장 칼로리 계산 (Mifflin-St Jeor), 권장 칼로리 대비 섭취 현황
- 하루 권장 물 섭취량(체중×33ml) 대비 현황, 직접 목표 설정 가능
- 오프라인 동작(Service Worker), 다크 모드, 백업 파일 저장/불러오기

## iPhone에 설치하려면
PWA는 **HTTPS 주소**가 필요합니다. 이 폴더를 아래 중 하나에 올리세요.
- GitHub Pages / Netlify / Cloudflare Pages / Vercel (정적 호스팅, 무료)

그 뒤 iPhone **Safari**로 주소를 열고 공유 버튼 → **홈 화면에 추가**.

> 데이터는 기기의 localStorage에 저장됩니다. Safari 탭에서 쓰던 기록은 홈 화면 앱으로 넘어오지 않으니(저장 공간이 분리됨)
> 설치 후부터 사용하거나, 내 정보 → 백업 파일로 옮기세요.

## 로컬 확인
```
cd diet-app
python -m http.server 8765   # http://localhost:8765
```

## 파일
index.html · styles.css · app.js · foods.js(음식 DB) · sw.js · manifest.webmanifest · icons/
