#!/usr/bin/env bash
# 원본 데이터를 source-data/ 폴더로 내려받는다 (약 600MB, 데이터 다시 만들 때만 필요)
set -euo pipefail
cd "$(dirname "$0")/.." && mkdir -p source-data && cd source-data
clone() { [ -d "$2" ] || git clone -q --depth 1 "$1" "$2"; }
clone https://github.com/bluesaurel/Korean-Bible-1961-KRV.git Korean-Bible-1961-KRV
clone https://github.com/neuu-org/bible-crossrefs-dataset.git xref
clone https://github.com/garydavenport73/eastons-bible-dictionary-json.git easton
clone https://github.com/thiagobodruk/bible.git bible            # KJV, 클레멘스 불가타, 개역한글(대조 검증용)
clone https://github.com/yuhwan/Bible-krv.git Bible-krv          # 개역한글(대조 검증용)
clone https://github.com/lyteword/mhenry-complete.git mhenry-complete  # 매튜 헨리 주석(CC0)
clone https://github.com/IohannesArnold/lewis-short-json.git lewis-short-json  # Lewis & Short 라틴어 사전(CC BY-SA)
if [ ! -d step ]; then
  git clone -q --depth 1 --filter=blob:none --sparse https://github.com/STEPBible/STEPBible-Data.git step
  (cd step && git sparse-checkout set --no-cone "/Translators Amalgamated OT+NT/" "/Lexicons/TBES*" "/Proper Nouns/" "/Versification/")
fi
python3 -c "import simplemma" 2>/dev/null || echo "라틴어 기본형 변환에 필요: pip install simplemma"
echo "완료: npm run data 로 public/data 를 다시 만드세요"
