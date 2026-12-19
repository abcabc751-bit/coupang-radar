# 최저가당 — 오늘 진짜 최저가만 골라왔습니다

오늘의 쿠팡 골드박스 **기록 최저가 TOP 10**, **생필품 -20% 급락 알림**, **테마별 핫딜(자취·육아·캠핑·헬스)**, **전체 인기템 50종 탐색**을 한 화면에 담은 소비자용 최저가·핫딜 커머스 웹사이트이자 Pickle 미니앱입니다.

- **외부 요청 0**: CSS·JS·아이콘·데이터가 모두 `index.html` 안에 있고, 상품 사진은 `assets/*.jpg`(로컬 상대 경로)로 들어 있어 네트워크가 막힌 미니앱 환경에서도 그대로 동작합니다.
- **PC·모바일 반응형** (`max-width: 1200px` 웹 레이아웃, 모바일 2열 그리드) + 라이트/다크 자동(`prefers-color-scheme`) + `Pretendard`.
- **진짜 쇼핑몰 기능**: 실시간 상품 검색, 테마 4탭, 카테고리 필터, 정렬(할인순·가격순·리뷰순), **상품 상세 모달**(큰 사진·가격·별점·상품 포인트·핵심 정보·가격 변동 안내·쿠팡 CTA).
- 공개 주소: **https://abcabc751-bit.github.io/coupang-radar/** (저장소 `abcabc751-bit/coupang-radar`)
- 데이터 기준: **2026-12-19 15:57 KST** (골드박스 가격 스냅샷). 니치·생필품 산출물은 2026-12-19 16:13 집계. 가격·재고는 변동될 수 있습니다.

---

## 1. 화면 구성

| 섹션 | 내용 | 데이터 |
|---|---|---|
| Sticky 헤더 | 로고(최저가당) · 실시간 상품 검색 · 빠른 메뉴(골드박스/생필품 급락/테마별 특가/자주 묻는 질문) | — |
| 히어로 | "쿠팡 최저가, 매번 찾기 귀찮으셨죠? 오늘 진짜 최저가만 골라왔습니다" + 신뢰 지표 3칸(추적 상품 104종 · 기록 최저 44종 · 생필품 급락 7건) | `top10_summary.json`, `essentials_alerts_*.json` |
| 카테고리 퀵 그리드 | 8개 타일(골드박스/생필품 -20%/자취·원룸/육아·살림/캠핑·차량/헬스·프로틴/겨울가전/주방살림) — 탭 시 해당 섹션·탭·필터로 이동 | — |
| 오늘의 특가 TOP 10 | 고유 스튜디오 상품 사진 + 할인 배지 + 별점·리뷰 + 정가 취소선 + 특가 + `쿠팡에서 확인` / `자세히 보기` | `goldbox_briefing_20261219/top10_summary.json` |
| 생필품 -20% 급락 | 평소 중앙값 → 오늘 가격 비교 바 + 하락률 배지(카누 -63.9%, 프로틴 -59.9%, 주방세제 -51.1%, 진라면 -44.4% 등 7건) | `niche_deal_bots/output/essentials_alerts_20261219.json` |
| 왜 여기서 최저가를 확인해야 할까요? | 3가지 신뢰 포인트(가격 기록 기준 · -20% 급락만 선별 · 매일 자동 검증) | 실제 추적 수치 |
| 취향별 테마 핫딜 | 4탭(자취·원룸 / 육아·살림 / 캠핑·차박·차량 / 헬스·프로틴) × 5개 = 20개 | `niche_deal_bots/output/niche_deals_20261219.json` |
| 전체 인기템 50종 | 카테고리 필터(5종) + 정렬(할인순/낮은 가격순/높은 가격순/리뷰 많은순) + 검색 | `coupang_50_candidates_20261219.json` |
| 자주 묻는 질문 | 가격 차이·로켓배송·최저가 기준·제휴 링크 안내 4개 | — |
| 푸터 | 서비스 안내·가격 변동 유의사항·필수 공정위 고지 | `briefing.disclosure` |

- **상품 상세 모달**: 상품 카드를 탭/클릭하면 큰 사진, 정가/특가/할인율, 별점·리뷰, 상품 포인트, 가격 판정 근거, 핵심 정보 표(실제 데이터·출처만), 가격 변동 주의 안내, 대형 `쿠팡에서 최저가 확인 →` 버튼이 열립니다.
- **별점**: 실제 데이터에 있는 값만 표시하며, 미확인 상품은 적절한 회색 별과 `평점 정보 준비중`으로 표기합니다.
- **공정위 고지**(푸터·모달): `이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.`
  → `top10_summary.json > briefing.disclosure`와 100% 일치해야 하며, `build.py`가 불일치·금지 문구·누락 시 빌드를 중단합니다.
- 모든 상품 링크는 `https://www.coupang.com/vp/products/{상품ID}` 만 사용합니다(알리·테무 등 타 도메인 0건).

---

## 2. 파일 구성

| 파일 | 역할 | 배포 포함 |
|---|---|---|
| `index.html` | **배포 대상**. 빌드 결과물(단일 HTML, 데이터 임베드) | ✅ |
| `assets/*.jpg` | 상품 사진 17장(TOP 10 + 생필품 7) + 카테고리 대표 이미지 7장, 640×640 JPEG | ✅ |
| `404.html` | GitHub Pages 404 페이지 | ✅ |
| `robots.txt` | 전체 크롤링 허용 + 사이트맵 위치 | ✅ |
| `sitemap.xml` | 사이트맵(`SITE_URL` 기준) | ✅ |
| `.nojekyll` | GitHub Pages의 Jekyll 처리 건너뛰기 | ✅ |
| `README.md` | 이 문서 | ✅ (선택) |
| `build.py` | 데이터 JSON → `index.html`·정적 파일 재생성 빌더 | 선택 |
| `_template.html` | 마크업·CSS·JS 템플릿 (빌더 입력) | 선택 |

---

## 3. 데이터 갱신 · 재빌드

원본 데이터는 상위 폴더에 있습니다.

- `../coupang_pipeline/goldbox_briefing_20261219/top10_summary.json`
- `../coupang_pipeline/coupang_50_candidates_20261219.json`
- `../niche_deal_bots/output/niche_deals_*.json`, `essentials_alerts_*.json` (최신 파일 자동 선택)

```bash
cd side_hustle_bot/coupang_radar_app
SITE_URL="https://abcabc751-bit.github.io/coupang-radar/" python3 build.py
```

- 새 날짜 브리핑이 나오면 `build.py` 상단의 `TOP10_JSON` 경로만 새 폴더로 바꿔 실행하면 됩니다.
- `build.py`는 빌드 후 금지 문구(운영자용 용어·타 도메인), 공정위 고지, 누락된 이미지 파일을 자동 검증합니다.
- 배포 폴더(`side_hustle_bot/_deploy_coupang_radar/`)에는 `index.html`·`assets/`·`404.html`·`robots.txt`·`sitemap.xml`·`.nojekyll`·`README.md`를 복사한 뒤 커밋·푸시하면 됩니다.

### 상품 사진(`assets/`) 재생성

- TOP 10·생필품 7종: `prod_{쿠팡 상품ID}.jpg` (640×640, JPEG q82)
- 카테고리 대표: `cat_kitchen.jpg` · `cat_desk.jpg` · `cat_bath.jpg` · `cat_car.jpg` · `cat_winter.jpg` · `cat_health.jpg` · `cat_family.jpg`
- 이미지는 `images` 명령으로 스튜디오 커머스 스타일 썸네일을 생성해 640×640 JPEG로 최적화한 것입니다.

### 데이터/백엔드 교체 지점

`index.html`의 `<script id="radar-data" type="application/json">` 블록 하나가 페이지의 데이터 레이어입니다.
- 검색·상세 모달·정렬·가격 비교 바가 모두 이 JSON에서 파생됩니다.
- 추후 `app.py` 백엔드나 공식 쿠팡 파트너스 API를 붙일 때는 이 블록을 `fetch('api/radar')` 결과로 바꾸면 됩니다(필드 구조 유지).
- 제휴 단축 링크는 최종 승인 전이므로 화면의 "쿠팡에서 확인" 링크는 모두 `https://www.coupang.com/vp/products/{상품ID}`로 연결됩니다. 승인 후 deeplink API로 일괄 교체합니다.
