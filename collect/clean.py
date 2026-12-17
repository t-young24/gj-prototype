"""정제: 모든 스테이지 공통 규칙. 결과 표는 data/latest/정제_기록.csv 에 남김.
1) 글자 정리: HTML 태그·기호(&amp; 등)·줄바꿈·연속 공백
2) 지역: 광주광역시 5개 구만 — 옛 전남 시군, 경기도 광주시(오포·곤지암 등) 제외
3) 날짜: YYYY-MM-DD 통일, 종료일 < 시작일이면 종료일 비움
4) 중복: 같은 id → 마지막 것, 같은 출처·제목·기관·마감일 → 하나만
5) 빈 제목 제거
"""
import re, html
import pandas as pd
from common import is_jeonnam, is_other_gwangju, ymd
from config import GU

TEXT = ['title', 'org', 'target', 'category']


def _txt(s):
    s = html.unescape(str(s))
    s = re.sub(r'<[^>]+>', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def clean(df, stage):
    n0 = len(df)
    rec = {'스테이지': stage, '원본': n0}
    df = df.copy()
    for c in TEXT:
        if c in df:
            df[c] = df[c].fillna('').map(_txt)
    df = df[df['title'] != '']
    rec['빈 제목 제외'] = n0 - len(df)
    where = (df['title'] + ' ' + df['org']).astype(str)
    sure = df['region_gu'].isin(GU)          # 구까지 확인된 것(지역 코드로 받은 것)은 이름에 '나주' 등이 있어도 남김
    bad = (where.map(is_other_gwangju) & ~sure) | (where.map(is_jeonnam) & ~sure & ~df['region_gu'].isin(['전국']))
    rec['지역 제외(경기 광주·옛 전남)'] = int(bad.sum())
    df = df[~bad]
    for c in ('period_start', 'period_end'):
        d = ymd(df[c].fillna(''))
        df[c] = d.dt.strftime('%Y-%m-%d').fillna('')
    flip = (df['period_start'] != '') & (df['period_end'] != '') & (df['period_end'] < df['period_start'])
    df.loc[flip, 'period_end'] = ''
    rec['종료일 오류 비움'] = int(flip.sum())
    n1 = len(df)
    df = df.drop_duplicates('id', keep='last')
    df = df.drop_duplicates(['source', 'title', 'org', 'period_end'], keep='last')
    rec['중복 제외'] = n1 - len(df)
    rec['정제 후'] = len(df)
    for c in ('org', 'period_end', 'url', 'category'):
        if c in df:
            rec[f'빈칸%_{c}'] = round((df[c] == '').mean() * 100, 1) if len(df) else 0
    return df.reset_index(drop=True), rec
