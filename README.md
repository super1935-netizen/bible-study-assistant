# 성경 공부 도우미

개역한글 본문을 읽다가 구절을 고르면 **출처가 있는 자료**를 함께 보여 주는 개인 공부용 앱입니다.
해설은 출판된 주석(매튜 헨리)을 출처와 함께 보여 주며, 앱이 스스로 성경을 해석하지 않습니다.

| 탭 | 보여 주는 것 | 근거 |
|---|---|---|
| 해설 | 그 절을 다루는 주석 단락, 그 절을 직접 언급한 문단 강조. 선택하면 AI가 우리말로 옮겨 요약(문단 번호 표시) | Matthew Henry 성경 주석 (1706–1721) |
| 대조 | 개역한글 · KJV · 히브리어/헬라어 원문 · 라틴어 불가타를 절 단위로 짝지어 표시. 읽기 화면에서도 장 전체를 대조해 볼 수 있음 | KJV, STEPBible TAHOT/TAGNT, 클레멘스 불가타, STEPBible TVTMS |
| 관주 | 교차 참조 구절 최대 10개(개역한글 본문 포함) | Treasury of Scripture Knowledge, OpenBible.info 투표 |
| 배경 | 그 절에 나오는 인물·지명(시대, 관계, 위치 지도), 책 개관 | STEPBible TIPNR, Easton 성경 사전 |
| 원어 | 히브리어·헬라어 단어, 음역, 직역, 문법 형태(한국어), 사전 뜻 | STEPBible TAHOT/TAGNT, TBESH/TBESG |
| AI 정리 (선택) | 위 자료만 근거로 한 우리말 요약. 문장마다 근거 번호가 붙고, 번호 없는 문장은 경고로 표시 | 위 자료 + 본인 Anthropic API 키 |

AI 정리를 빼면 모든 기능이 서버나 API 키 없이 동작합니다. 정적 파일만으로 돌아가고, 한 번 열어 본 장은 오프라인에서도 열립니다.

## 절 짝짓기와 검증

번역마다 절 번호가 조금씩 다르므로 다음처럼 짝지었습니다.

- **개역한글 ↔ KJV·원문**: 절 수가 다른 장은 아 6, 고후 13, 요삼 1, 삼상 30 네 곳이며, 본문을 읽고 직접 짝을 정했습니다(`SPECIAL_MAP`). 개역한글이 앞 절과 한 문장으로 옮긴 22개 절(신 6:18-19 등)은 "합쳐 번역됨"으로 표시하고, 앞 절에 KJV 두 절을 함께 보여 줍니다.
- **KJV ↔ 라틴어 불가타**: 시편 장 번호, 시편 표제, 다니엘·에스더 추가 본문 때문에 책 전체를 길이 비율과 고유명사로 정렬했습니다(`scripts/vulgate_align.py`). STEPBible TVTMS 대조표와 5,081개 절 가운데 5,072개가 일치하며, 다른 9개는 본문을 읽어 정렬 결과가 맞는 것을 확인했습니다.
- **개역한글 본문 교정**: 서로 다른 개역한글 데이터 세 개를 절마다 대조해 오탈자 3곳(왕상 19:16, 대상 15:17, 행 19:27)을 고쳤습니다.

`python3 scripts/validate.py source-data public/data` 로 전체를 다시 검사할 수 있습니다. 마지막 결과:

| 검사 | 결과 |
|---|---|
| 검사한 절 | 31,103 |
| KJV·원문 대조가 없는 절 | 0 |
| 라틴어가 없는 절 | 4 (창 49:32, 출 39:17·19, 40:15 — 불가타에 해당 본문이 없음) |
| 관주 링크·인물·사전 항목 깨짐 | 0 |
| 주석 단락이 없는 절 | 0 |
| 원문에 태깅된 인물·지명의 영어 이름이 짝지은 KJV 절에 있음 | 99.1% (나머지는 KJV가 "river", "grave"처럼 일반 명사로 번역한 경우) |
| 인물·지명의 한글 표기가 그 절 본문에 그대로 있음 | 90.8% (나머지는 대명사, "유대인" 같은 파생어, 아브람/아브라함 같은 다른 이름 — 앱에 안내 문구 표시) |

브라우저 자동 검사(무작위 120절 + 까다로운 18절, 탭 6개씩)에서도 오류가 없었습니다.

## 실행

```bash
npm install
npm run dev        # http://localhost:5173 개발 서버
npm run build      # dist/ 에 배포용 파일 생성
npm run preview    # 배포용 파일 확인
```

## 웹 배포

`dist/` 폴더를 정적 호스팅(GitHub Pages, Netlify, Cloudflare Pages 등)에 올리면 됩니다. 장별 데이터 파일 1,189개와 주석 파일 1,189개(합계 약 240MB, gzip 전송 시 훨씬 작음)이므로 gzip/brotli 압축을 켜 두세요.
웹으로 열면 PWA라서 휴대폰에서 "홈 화면에 추가"로 앱처럼 쓸 수 있습니다.

## 모바일 앱 (Android / iOS)

같은 코드를 [Capacitor](https://capacitorjs.com)로 감싸 스토어용 앱을 만듭니다.

```bash
npx cap add android      # 처음 한 번 (Android Studio 필요)
npx cap add ios          # 처음 한 번 (macOS + Xcode 필요)
npm run cap:sync         # 빌드 후 네이티브 프로젝트에 반영
npx cap open android     # Android Studio에서 실행·서명·배포
```

데이터가 앱 안에 함께 들어가므로 완전히 오프라인으로 동작합니다(앱 용량 약 240MB).

## 데이터 다시 만들기

`public/data/`는 아래 원본에서 `scripts/build_data.py`로 만든 결과물입니다.

```bash
./scripts/fetch_sources.sh   # source-data/ 로 원본 내려받기
npm run data                 # public/data/ 다시 만들기
```

## 자료 출처와 라이선스

- 개역한글(1961), 대한성서공회 — 데이터: bluesaurel/Korean-Bible-1961-KRV. **배포 전에 대한성서공회에 사용 조건을 확인하세요.** 개역한글은 저작권 보호 기간이 끝났다고 보는 경우가 많지만 공식 확인을 받는 것이 안전합니다.
- STEPBible Data (TAHOT, TAGNT, TBESH, TBESG, TIPNR) — Tyndale House Cambridge, CC BY 4.0. 출처 표시 필수. 변환 과정에서 필드를 줄이고 형태 코드를 한국어로 풀어 썼습니다.
- OpenBible.info 교차참조 — CC BY.
- Treasury of Scripture Knowledge (R. A. Torrey, 1897) — 퍼블릭 도메인.
- King James Version — 퍼블릭 도메인(미국 기준; 영국에서는 왕실 특허). 데이터: thiagobodruk/bible.
- 클레멘스 불가타(1592) — 퍼블릭 도메인. 데이터: thiagobodruk/bible.
- Matthew Henry, Commentary on the Whole Bible (1706–1721) — 퍼블릭 도메인. 데이터: lyteword/mhenry-complete (CC0).
- 개역한글 대조 검증용: thiagobodruk/bible, yuhwan/Bible-krv.
- Easton's Bible Dictionary (1897) — 퍼블릭 도메인. 19세기 자료라 저자·연대 견해가 최신 연구와 다를 수 있음을 앱에 표시합니다.

TIPNR의 `@Article`(장문 해설)은 해석과 적용이 섞여 있어 넣지 않았고, 관계·언급 위치 같은 사실 정보와 짧은 요약만 씁니다.

## 알아 둘 점

- 인물·지명 설명, 사전 뜻, 책 개관은 원문이 영어라 영어로 보여 줍니다. 우리말 정리가 필요하면 "AI 정리" 탭을 쓰세요.
- 해설은 매튜 헨리 한 사람의 견해(17–18세기 개혁주의 개신교)입니다. 앱에도 이 점을 표시합니다. 주석 원문은 영어이고, "우리말로 요약하기"는 API 키가 있어야 합니다.
- 헬라어 원문은 KJV의 바탕인 공인 본문(TR) 순서로 보여 주고, 현대 비평 본문(NA)과 다른 단어는 원어 탭에 "TR만"/"NA만"으로 표시합니다.
- 인물·지명은 STEPBible의 절 단위 태깅을 따르므로, 예를 들어 "유다 베들레헴"의 "유다"가 지파 조상 유다 항목으로 연결될 수 있습니다(요약에 '지파·왕국·지역'으로 표시).
- AI 정리는 브라우저에서 본인 API 키로 Anthropic API를 직접 호출합니다(개인용 전제). 여러 사람에게 공개 서비스로 운영하려면 키를 서버에 두는 프록시를 따로 만들어야 합니다.
