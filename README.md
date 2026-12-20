# 최저가당 — 오늘 진짜 최저가만 골라왔습니다

오늘의 쿠팡 골드박스 **기록 최저가 TOP 10**, **생필품 -20% 급락 알림**, **테마별 핫딜(자취·육아·캠핑·헬스)**, **전체 인기템 50종 탐색**을 한 화면에 담은 소비자용 최저가·핫딜 커머스 웹사이트이자 Pickle 미니앱입니다.

- **외부 요청 0**: CSS·JS·아이콘·데이터가 모두 `index.html` 안에 있고, 상품 사진은 `assets/*.jpg`(로컬 상대 경로)로 들어 있어 네트워크가 막힌 미니앱 환경에서도 그대로 동작합니다.
- **PC·모바일 반응형** (`max-width: 1200px` 웹 레이아웃, 모바일 2열 그리드) + **라이트 모드 강제**(다크 모드 없음, `color-scheme: only light` · `color-scheme` 메타 `light only` · `forced-color-adjust: none`) + `Pretendard`.
- **진짜 쇼핑몰 기능**: 실시간 상품 검색, 테마 4탭, 카테고리 필터, 정렬(할인순·가격순·리뷰순), **상품 상세 모달**(큰 사진·가격·별점·상품 포인트·핵심 정보·가격 변동 안내·쿠팡 CTA).
- 공개 주소: **https://cheojeogadang.kr/** (저장소 `abcabc751-bit/coupang-radar`)
- 데이터 기준: **골드박스 스냅샷 2026-12-19 15:57 KST** · **니치·생필품 산출물 2026-12-20 07:56 KST 집계**. 가격·재고는 변동될 수 있습니다.

---

## 1. 화면 구성

| 섹션 | 내용 | 데이터 |
|---|---|---|
| Sticky 헤더 | 로고(최저가당) · 실시간 상품 검색 · 빠른 메뉴(골드박스/생필품 급락/테마별 특가/자주 묻는 질문) | — |
| 히어로 | "쿠팡 최저가, 매번 찾기 귀찮으셨죠? 오늘 진짜 최저가만 골라왔습니다" + 신뢰 지표 3칸(추적 상품 113종 · 기록 최저 44종 · 생필품 급락 2건) | `top10_summary.json`, `essentials_alerts_*.json` |
| 카테고리 퀵 그리드 | 8개 타일(골드박스/생필품 -20%/자취·원룸/육아·살림/캠핑·차량/헬스·프로틴/겨울가전/주방살림) — 탭 시 해당 섹션·탭·필터로 이동 | — |
| 오늘의 특가 TOP 10 | 실제 쿠팡 상품 사진 + 할인 배지 + 별점·리뷰 + 정가 취소선 + 특가 + `쿠팡에서 확인` / `자세히 보기` | `goldbox_briefing_20261219/top10_summary.json` |
| 생필품 -20% 급락 | 평소 중앙값 → 오늘 가격 비교 바 + 하락률 배지(페리오 치약칫솔 세트 -36.8%, 레드루트 세탁세제 -36.4% 등 2건) | `niche_deal_bots/output/essentials_alerts_20261220.json` |
| 왜 여기서 최저가를 확인해야 할까요? | 3가지 신뢰 포인트(가격 기록 기준 · -20% 급락만 선별 · 매일 자동 검증) | 실제 추적 수치 |
| 취향별 테마 핫딜 | 4탭(자취·원룸 / 육아·살림 / 캠핑·차박·차량 / 헬스·프로틴) × 5개 = 20개 | `niche_deal_bots/output/niche_deals_20261220.json` |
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
| `assets/prod_*.jpg` | 실제 쿠팡 상품 대표 이미지 68장(현재 표시 상품 전체), 640×640 JPEG | ✅ |
| `assets/image_manifest.json` | 상품ID → 이미지 파일·원본 쿠팡 CDN URL·출처 기록(실제 이미지 증빙, AI·대체 이미지 차단) | ✅ |
| `404.html` | GitHub Pages 404 페이지 | ✅ |
| `robots.txt` | 전체 크롤링 허용 + 사이트맵 위치 | ✅ |
| `sitemap.xml` | 사이트맵(`SITE_URL` 기준) | ✅ |
| `.nojekyll` | GitHub Pages의 Jekyll 처리 건너뛰기 | ✅ |
| `README.md` | 이 문서 | ✅ (선택) |
| `build.py` | 데이터 JSON → `index.html`·정적 파일 재생성 빌더 | 선택 |
| `sync_real_images.py` | 신규 상품의 실제 쿠팡 이미지를 내려받아 `assets/`·매니페스트에 반영 | 선택 |
| `_template.html` | 마크업·CSS·JS 템플릿 (빌더 입력) | 선택 |

---

## 3. 데이터 갱신 · 재빌드

원본 데이터는 상위 폴더에 있습니다.

- `../coupang_pipeline/goldbox_briefing_20261219/top10_summary.json`
- `../coupang_pipeline/coupang_50_candidates_20261219.json`
- `../niche_deal_bots/output/niche_deals_*.json`, `essentials_alerts_*.json` (최신 파일 자동 선택)

```bash
cd side_hustle_bot/coupang_radar_app
SITE_URL="https://cheojeogadang.kr/" python3 build.py
```

- 새 날짜 브리핑이 나오면 `build.py` 상단의 `TOP10_JSON` 경로만 새 폴더로 바꿔 실행하면 됩니다.
- `build.py`는 빌드 후 금지 문구(운영자용 용어·타 도메인), 공정위 고지, 누락된 이미지 파일, `assets/image_manifest.json`에 없는 이미지 파일(오래된 AI 이미지 등)을 자동 검증합니다.
- 신규 상품 이미지는 빌드 전에 `python3 sync_real_images.py`로 먼저 내려받습니다(아래 참고).
- 배포 폴더(`side_hustle_bot/_deploy_coupang_radar/`)에는 `index.html`·`assets/`·`404.html`·`robots.txt`·`sitemap.xml`·`.nojekyll`·`README.md`를 복사한 뒤 커밋·푸시하면 됩니다.

### 상품 사진(`assets/`) — 실제 쿠팡 상품 이미지

- 모든 상품 카드 이미지는 `prod_{쿠팡 상품ID}.jpg` (640×640 JPEG) 이며, **실제 쿠팡 상품 대표 이미지**입니다(2026-12-20 기준 68개 상품 82개 카드 전부).
- 출처: 쿠팡 CDN(`thumbnail.coupangcdn.com`) — 공개 소스 rankingbox.kr 상품 페이지의 대표 이미지(og:image)와 로그인된 브라우저로 확인한 쿠팡 상품 페이지의 대표 이미지에서 확보했습니다. 상품ID별 원본 URL은 `assets/image_manifest.json`에 기록됩니다.
- AI 생성 이미지·카테고리 대표 이미지로 대체하지 않습니다. 실제 이미지가 없는 신규 상품은 빌드 시 중립 "이미지 준비 중" 플레이스홀더만 표시됩니다.
- 신규 상품 이미지 확보:

```bash
cd side_hustle_bot/coupang_radar_app
python3 sync_real_images.py   # rankingbox.kr 1건씩 1.6초 간격, coupang.com 직접 요청 없음
python3 build.py
```

- `sync_real_images.py`가 확보하지 못한 상품은 `missing ids`로 출력되며, 해당 상품은 브라우저로 `https://www.coupang.com/vp/products/{상품ID}`의 대표 이미지를 확인해 같은 파일명으로 저장하면 됩니다.
- `build.py`는 `image_manifest.json`에 없는 jpg가 `assets/`에 남아 있으면 빌드를 중단하므로, AI 이미지가 다시 섞여 들어오지 않습니다.

### 데이터/백엔드 교체 지점

`index.html`의 `<script id="radar-data" type="application/json">` 블록 하나가 페이지의 데이터 레이어입니다.
- 검색·상세 모달·정렬·가격 비교 바가 모두 이 JSON에서 파생됩니다.
- 추후 `app.py` 백엔드나 공식 쿠팡 파트너스 API를 붙일 때는 이 블록을 `fetch('api/radar')` 결과로 바꾸면 됩니다(필드 구조 유지).
- 제휴 단축 링크는 최종 승인 전이므로 화면의 "쿠팡에서 확인" 링크는 모두 `https://www.coupang.com/vp/products/{상품ID}`로 연결됩니다. 승인 후 deeplink API로 일괄 교체합니다.

---

## v3 통합 (2026-12-20)

- **고단가 프리미엄 59종**: `../niche_deal_bots/output/high_ticket_catalog.json` + `assets_high_ticket/`(실제 쿠팡 사진 59장, `image_manifest.json` 검증 — `coupangcdn.com`·`ads-partners.coupang.com` 허용). 섹션 `#high-ticket`, 퀵 카테고리, 검색, 상세 모달에 통합. `prod_img()`가 `assets_high_ticket/`을 우선 조회한다.
- **실시간 가격 레이어**: `../price_watcher/output/data.json`(134종)을 내부 운영 문구를 제거한 소비자용 사본으로 `data.json`에 저장·배포. 모든 상품 카드에 `data-product-id`·`data-price`·`data-badge`, 로드 후 `fetch('./data.json?t=...')`로 가격·`▼/▲` 배지·`역대 최저` 서브배지·`[data-updated-at]`을 덮어쓴다(실패 시 빌드 스냅샷 유지).
- **방문자·클릭 트래커**: `../visitor_tracker/tracker_snippet.js` → `assets/visitor_tracker.js`, `</body>` 앞에 defer 스크립트. 본인 검증 시 `?noself=1` 필수.
- **SEO/GEO**: title·H1·desc·OG에 "최저가" 최상단, JSON-LD 5블록(WebSite·Organization·FAQPage·Dataset·ItemList — `build.py`가 파싱·중복 검증), `robots.txt`(`../free_promo/geo_pack/robots_geo.txt`), `llms.txt`·`llms-full.txt`, `guides/` 3편, `sitemap.xml`(4 URL), GSC 확인 파일(`googled1276d75cf5a2986.html`)·IndexNow 키(`7064ff1e72d5036469406d3af898e201.txt`), `google-site-verification` 메타.
- **Pickle 미니앱 패키지**: `python3 build_miniapp.py` → `../coupang_radar_app_miniapp/`(index.html + `cr_imgs_1.js`·`cr_imgs_2.js`; 사진 127장을 data URL 맵으로 묶어 미니앱 80파일 한도 회피). `mini-app update 732dcf6e-72cf-4563-9982-290fac836cc5 --file side_hustle_bot/coupang_radar_app_miniapp/index.html --seen <marker>` (현재 source_path도 이 파일). 미니앱은 링크 100개 한도가 있어 뒤쪽 카드 일부 링크는 탭이 제한될 수 있다.

## v4 확장 (2026-12-20)

- **정예 카테고리 확장 155종**: `../niche_deal_bots/output/expanded_catalog.json` + `assets_expanded/`(실제 쿠팡 사진 155장, 640×640 JPEG, `image_manifest.json` 검증 — coupangcdn.com·ads-partners.coupang.com). 5대 카테고리(반려동물 28·건강기능식품 27·육아·출산 24·겨울 시즌·생필품 대용량 34·주방·대형가전·디지털 42), 섹션 `#expanded`(카테고리 필터), 검색·상세 모달 통합. 가격 감시 추적 상품 134 → **289종**으로 확대(`watch_prices.py` `collect_tracked`에 `expanded_catalog` 태그 추가, 추적 DB·`data.json` 반영).
  - 품질 필터: 8,000원 미만 단품 잡화 제외, 확인 가능한 리뷰 50개 미만·평점 4.0 미만 제외, 두 소스 가격 차 25% 초과(옵션 불일치 의심) 제외. 정가·할인율·확인일은 확인된 값만 기록하고 없으면 `null`.
- **알리익스프레스 핫딜 9종**: `../aliexpress_deals/aliexpress_catalog.json` + `assets_aliexpress/`(실제 AliExpress 상품 이미지 9장, `image_manifest.json` — aliexpress-media.com). `source_platform: "aliexpress"`로 쿠팡 상품과 분리, 링크는 실제 어필리에이트 추적 링크(`s.click.aliexpress.com`) — 기존 발급 3종 + 2026-12-20 Affiliate SiteStripe 링크받기로 신규 발급 6종. 섹션 `#aliexpress`, 플랫폼 배지(알리익스프레스), 공정위 문구에 알리익스프레스 제휴 고지 추가.
- **가격 이상 급등/폭락 자동 필터**: `watch_prices.py`가 직전 정상가 대비 **+100% 이상 급등 / -80% 이상 폭락**을 `suspect_price_change`로 기록(`price_snapshots`·`price_events`·`price_changes_latest.json`의 `suspect_changes`)하고, 상품의 공개 최신가·최저가·최고가·변동 배지는 기존 정상가를 유지. `build_data_json.py`의 공개 `data.json` ▼/▲ 배지·최근 상승/하락 집계에서 자동 제외(이중 안전장치 포함). `build.py`는 생필품 급락 알림에서 `drop_vs_median_pct >= 80` 의심 건을 제외.
  - 단위 테스트: `../price_watcher/test_suspect_filter.py` (+264.21% 테이프 클리너·+587.5% 방향제 스파이크 차단 검증).
  - 기존 DB 백필: `../price_watcher/migrate_suspect_filter.py` (2026-12-20 적용: 이벤트 3건 suspect 처리, 상품 3건 정상가 복원).
- **방문자 트래커 우리 IP 제외**: `../visitor_tracker/tracker_snippet.js`가 hit(방문·클릭) 전송 전 `https://api.ipify.org?format=json`(타임아웃 2초, sessionStorage 캐시, 실패 시 기존 동작 유지)로 접속 IP를 확인해 제외 목록 `34.216.77.246`·`54.245.185.117`·`44.249.152.228`이면 절대 hit를 보내지 않음. `?noself=1` 영구 제외 유지. 알리 링크 클릭(`*.aliexpress.com`)도 클릭 카운트. 테스트 `../visitor_tracker/test_snippet.mjs` 38/38 통과.
- **llms.txt / llms-full.txt**: 빌드 시 추적 수치(`추적 상품 289종`·`기록 최저 85종`·`289종 스캔`)를 최신 `data.json` 기준으로 자동 치환. `naver-site-verification` 메타 유지 검증 추가.
