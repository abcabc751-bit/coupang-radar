# 최저가당 가격 갱신 주기와 데이터 출처

기준 시각: 2026-12-21 15:23 KST · 원문 사이트: https://cheojeogadang.kr/

## 1. 갱신 주기

- **쿠팡**: 10분마다 일부 상품을 다시 확인합니다.
- **네이버·알리익스프레스·토스쇼핑·오늘의집**: 수집 시점의 가격입니다.
- 전체 데이터의 마지막 갱신 시각은 https://cheojeogadang.kr/data.json 의 `updated_at`에 기록됩니다. 2026-12-21 15:23 KST 기준 값은 `2026-12-21T15:23:54+09:00`입니다.

## 2. 데이터 출처

- 쿠팡 상품: 공개 가격 추적 기록(4UPrice, 랭킹박스 rankingbox.kr). 쿠팡 페이지를 직접 대량 수집하지 않습니다.
- 네이버: 네이버 쇼핑 커넥트 특가 상품의 확인 시점 판매가·참고가.
- 알리익스프레스: 알리익스프레스 어필리에이트 상품 정보.
- 토스쇼핑: 토스쇼핑 쉐어링크 상품 정보.
- 오늘의집: 오늘의집 큐레이터 제휴 상품 정보.

## 3. 데이터 파일

https://cheojeogadang.kr/data.json 구조(주요 키):

- `updated_at`, `generated_at`: 갱신 시각
- `summary`: 쿠팡 집계 — total, high_ticket, regular, recent_drops, recent_rises, record_lows, categories
- `categories`, `subcategories`: 카테고리 목록과 상품 수
- `items`: 쿠팡 상품 배열(가격·변동·기록 최저가·평점·리뷰·링크 등)
- `naver`, `ali`, `toss`, `ohou`: 판매처별 상품 배열

2026-12-21 15:23 KST 기준 `summary`: total 1,054 · recent_drops 114 · recent_rises 101 · record_lows 329 · high_ticket 59 · 카테고리 56.

## 4. 숫자를 읽을 때 주의

- 가격·할인율·평점·리뷰·재고는 수집 시점 기준이며 변동될 수 있습니다.
- 쿠폰·회원 혜택·옵션·배송비·품절 여부에 따라 결제 금액이 달라집니다.
- '기록 최저가'는 추적 상품·기간 범위 안의 최저가입니다.
- 직전 정상가 대비 +100% 이상 급등·-80% 이상 폭락 값은 이상 가격으로 제외합니다.
