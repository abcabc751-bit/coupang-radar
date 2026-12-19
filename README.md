# 쿠팡 최저가 레이더 🔥

오늘의 쿠팡 골드박스 **기록 최저가 TOP 10**, 고단가 **소재 50종 풀**, **니치·생필품 알림(준비 중)**, **15만 원 최종 승인 계산기**를 한 화면에 담은 정적 웹사이트이자 Pickle 미니앱입니다.

- **외부 요청 0**: CSS·JS·아이콘·데이터가 모두 `index.html` 한 파일 안에 들어 있어 네트워크가 막힌 미니앱 환경에서도 그대로 동작합니다.
- **PC·모바일 반응형** + 라이트/다크 자동(`prefers-color-scheme`) + `Pretendard`.
- **GitHub Pages / Cloudflare Pages** 등 정적 호스팅에 폴더째 올리면 바로 공개 운영할 수 있습니다.
- 데이터 기준: **2026-12-19 15:57 KST** (랭킹박스 골드박스 스냅샷). 가격·재고는 변동될 수 있습니다.

---

## 1. 파일 구성

| 파일 | 역할 | 배포 포함 |
|---|---|---|
| `index.html` | **배포 대상**. 빌드 결과물(단일 HTML, 데이터 임베드) | ✅ |
| `404.html` | GitHub Pages 404 페이지 (상대 경로 `./`로 홈 이동) | ✅ |
| `robots.txt` | 전체 크롤링 허용 + 사이트맵 위치 | ✅ |
| `sitemap.xml` | 사이트맵(`SITE_URL` 기준) | ✅ |
| `.nojekyll` | GitHub Pages의 Jekyll 처리 건너뛰기 | ✅ |
| `README.md` | 이 문서 | ✅ (선택) |
| `build.py` | 데이터 JSON → `index.html`·정적 파일 재생성 빌더 | 선택 |
| `_template.html` | 마크업·CSS·JS 템플릿 (빌더 입력) | 선택 |

> `build.py`·`_template.html`은 소스입니다. 공개 저장소에 함께 올려도 동작에는 영향이 없고, 나중에 갱신할 때 편합니다.

---

## 2. 화면 구성 (하단 탭 4개)

1. **골드박스** — `goldbox_briefing_20261219/top10_summary.json`의 실제 TOP 10.
   할인율 배지 · 정가/특가/와우가 · 평점 · 리뷰 · 기록 최저 판정 · 예상 수수료(3%) · **15만 원 돌파 조합 계산기**(예시 조합 4종 탭해서 담기).
2. **소재 풀** — `coupang_50_candidates_20261219.json`의 50종.
   카테고리 필터(전체 / 주방 / 데스크 / 욕실·청소 / 차량·캠핑 / 겨울·가습·뷰티), 각 상품의 **1.5초 훅 아이디어**와 **예상 3% 수수료**.
3. **니치 알림** — `../niche_deal_bots/output/`의 실제 산출물이 있으면 그대로 읽어 보여줍니다: 4개 채널(**자취·원룸 / 육아·살림 / 캠핑·차박·차량 / 헬스·다이어트·프로틴**)의 오늘 잡힌 핫딜(채널별 상위 5건, 가격·딜 시그널·평점/리뷰)과 생필품 ‘살 타이밍’ 알림(가격 이력 중앙값 대비 하락률·사유·쿠팡 링크). 산출물이 아직 없으면 **“엔진 구축 중”** 안내 + `niches.json` 4개 채널 규칙 미리보기 + `essentials_watchlist.json` 12종 추적으로 자동 대체됩니다.
   - 현재 스냅샷: 2026-12-19 16:13 첫 테스트 실행(dry-run) — 상품 104종 스캔, 니치 자격 51건 중 20건 표시, 생필품 알림 7건.
   - 갱신: 봇이 `niche_deals_YYYYMMDD.json` · `essentials_alerts_YYYYMMDD.json`을 새로 내면 `python3 build.py`만 다시 돌리면 됩니다.
4. **승인 계산기** — 상품을 담으면 누적 판매금액·예상 3% 수수료·15만 원 달성률 게이지가 실시간 갱신됩니다.
   담은 내역은 **상품 1개 = `localStorage` 키 1개**(`radar.pick.<상품ID>`)로 저장됩니다.

**하단 고정 고지**(모든 탭 공통): `이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.`
→ `top10_summary.json > briefing.disclosure`와 100% 일치해야 하며, `build.py`가 불일치 시 빌드를 중단합니다.

---

## 3. 데이터 갱신 · 재빌드

원본 데이터는 상위 폴더에 있습니다.

- `../coupang_pipeline/goldbox_briefing_20261219/top10_summary.json`
- `../coupang_pipeline/coupang_50_candidates_20261219.json`
- `../niche_deal_bots/config/niches.json`
- `../niche_deal_bots/config/essentials_watchlist.json`
- `../niche_deal_bots/state/raw_public_*.json` (최신 파일 자동 선택)
- `../niche_deal_bots/output/niche_deals_*.json`, `essentials_alerts_*.json`, `run_all_*.json` (최신 파일 자동 선택, 있으면 TAB 3에 실제 표시)

```bash
cd side_hustle_bot/coupang_radar_app
python3 build.py
```

- 새 날짜 브리핑이 나오면 `build.py` 상단의 `TOP10_JSON` 경로만 새 폴더로 바꿔 실행하면 됩니다.
- **배포 URL을 정한 뒤에는** 반드시 `SITE_URL`을 넣어 재빌드하세요. `index.html`의 `og:url`·JSON-LD `url`, `robots.txt`, `sitemap.xml`이 한 번에 바뀝니다.

```bash
SITE_URL="https://<계정>.github.io/<저장소>/" python3 build.py
```

### 데이터/백엔드 교체 지점

`index.html`의 `<script id="radar-data" type="application/json">` 블록 하나가 페이지의 데이터 레이어입니다.
- 계산기 카탈로그·조합·필터 상태가 모두 이 JSON에서 파생됩니다.
- 추후 `app.py` 백엔드나 공식 쿠팡 파트너스 API(goldbox/deeplink)를 붙일 때는 이 블록을 `fetch('api/radar')` 결과로 바꾸면 됩니다(필드 구조 유지). 계약 메모는 `top10_summary.json > api_swap_contract` 참고.
- 제휴 단축 링크는 최종 승인 전이므로 모두 `[COUPANG_LINK_PLACEHOLDER]` 상태이며, 화면의 "쿠팡에서 보기" 링크는 `https://www.coupang.com/vp/products/{상품ID}`로 연결됩니다. 승인 후 deeplink API로 일괄 교체하세요. (알리·테무 등 타 도메인 링크는 0건)

---

## 4. 외부 공개 배포 — GitHub Pages (무료)

> ⚠️ **개인 부업용으로 완전히 분리된 정적 사이트입니다.** 기존 회사 프로젝트·저장소는 건드리지 말고, 새 공개 저장소를 하나 만드세요.

1. **새 공개 저장소 만들기** (예: `coupang-radar`). GitHub → New repository → Public → Create.
2. **정적 파일 올리기** (저장소 루트에 파일이 바로 오게):

   ```bash
   cd side_hustle_bot/coupang_radar_app
   SITE_URL="https://<깃허브계정>.github.io/coupang-radar/" python3 build.py
   git init
   git add index.html 404.html robots.txt sitemap.xml .nojekyll README.md
   git commit -m "쿠팡 최저가 레이더 공개"
   git branch -M main
   git remote add origin https://github.com/<깃허브계정>/coupang-radar.git
   git push -u origin main
   ```

3. **Pages 켜기**: 저장소 → **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
4. 1~3분 뒤 `https://<깃허브계정>.github.io/coupang-radar/` 공개 주소가 발급됩니다.
5. 위 주소가 정해지면 `SITE_URL="…/" python3 build.py`로 한 번 더 재빌드 → 커밋·푸시(메타 URL·사이트맵 반영).

### 대안: Cloudflare Pages

- Cloudflare 대시보드 → **Workers & Pages → Create → Pages**
- **GitHub 연동**: 방금 만든 저장소 선택 · Framework preset `None` · Build command 없음 · Output directory `/`
- 또는 **Direct Upload**로 폴더의 정적 파일을 그대로 업로드 → `https://<프로젝트>.pages.dev`

### 배포 후 체크리스트

- [ ] `SITE_URL` 반영 후 재빌드 (`og:url`·`robots.txt`·`sitemap.xml`에 placehold URL이 없는지 확인)
- [ ] 공개 주소에서 4개 탭·필터·담기·계산기 동작 확인 (라이트/다크 모두)
- [ ] 하단 공정위 고지 문구가 항상 보이는지 확인
- [ ] Google Search Console / 네이버 서치어드바이저에 사이트·사이트맵 제출
- [ ] (선택) `og:image`용 1200×630 이미지를 만들어 `_template.html` head에 `og:image` 절대 URL 추가 후 재빌드
- [ ] **쿠팡 파트너스 최종 승인 후**: deeplink API로 `[COUPANG_LINK_PLACEHOLDER]` 교체, `rel="sponsored"` 유지, 지급률 변경 시 "예상 수수료 3%" 문구 검토

### 매일 자동 갱신(선택)

골드박스 브리핑 JSON이 갱신되면 아래 한 줄이면 됩니다. GitHub Actions cron으로 매일 아침 `python3 build.py` → 변경 시 커밋·푸시하도록 구성할 수 있습니다.

```bash
python3 build.py && git add -A && git commit -m "daily update $(date +%F)" && git push
```

---

## 5. Pickle 미니앱 등록 (폰에서 바로 보기)

```bash
mini-app create side_hustle_bot/coupang_radar_app/index.html --icon "🔥"
```

반환된 `display.url`(`pickle://mini-app?id=...`)을 사용자에게 보내면 앱 카드가 뜹니다. 미니앱은 `index.html` 한 파일로 동작하며, 담기 상태는 앱의 `localStorage`와 동기화됩니다.

---

## 6. 주의사항

- 가격·할인율·리뷰·재고는 **2026-12-19 15:57 KST 수집 시점** 기준이며 변동될 수 있습니다. "최저가"는 랭킹박스 추적 가격 기록 범위 내 최저가로 절대적 역대 최저가가 아닙니다.
- 예상 수수료는 표시가×3% 가정 추정치이며 실제 지급률은 상품·카테고리별로 다를 수 있습니다(쿠팡 파트너스 최소 지급액 1만 원).
- 쿠팡 파트너스 최종 승인은 누적 판매금액 15만 원 + 심사 결과에 따릅니다.
