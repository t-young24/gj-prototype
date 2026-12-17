"""올리기 전 검사: data/ 안에 키 값(주소용 모양 포함)이 있으면 파일 이름만 찍고 실패(1)로 끝냄. 키 값은 찍지 않음."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT, KEYS, key_forms

forms = key_forms()
if not forms:
    print('키 없음 → 검사할 것 없음')
    sys.exit(0)
bad = []
for d, _, files in os.walk(os.path.join(ROOT, 'data')):
    for fn in files:
        p = os.path.join(d, fn)
        with open(p, 'rb') as f:
            body = f.read().decode('utf-8', 'ignore')
        if any(x in body for x in forms):
            bad.append(os.path.relpath(p, ROOT))
if bad:
    print('키가 들어간 파일 발견 → 업로드 중단:', ', '.join(bad))
    sys.exit(1)
print(f'키 검사 통과 (키 {len(KEYS)}개, data/ 파일 전체)')
