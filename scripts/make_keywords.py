"""핵심 단어 자료만 다시 만든다 (장별 데이터는 그대로 둔다).

public/data/keywords.json: 자세한 풀이 + 간추린 풀이(한 번에 불러옴)
public/data/kw/*.json: 나머지 모든 낱말의 짧은 풀이(Strong 번호 앞 세 자리별, 필요한 것만 불러옴)
사용법: python3 scripts/make_keywords.py public/data
"""
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from keywords_ko import build  # noqa: E402
from keywords_more import build_short  # noqa: E402


def make(data_dir):
    main = build(data_dir)
    with open(os.path.join(data_dir, "keywords.json"), "w", encoding="utf-8") as fh:
        json.dump(main, fh, ensure_ascii=False, separators=(",", ":"))
    n = build_short(data_dir, skip=set(main))
    print(f"keywords.json {len(main)}개, 짧은 풀이 {n}개")


if __name__ == "__main__":
    make(sys.argv[1] if len(sys.argv) > 1 else "public/data")
