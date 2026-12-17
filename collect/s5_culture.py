"""S5 히든 퀘스트: 광주 문화·여가 행사 (보관 기간 config.PERIODS['s5'], 실시간). 게임 화면엔 진행 중·곧 시작만.
출처: 광산문화캘린더(광산구 누리집, 1.5초 간격) + 공공데이터포털 파일데이터(키 불필요, 기관이 올릴 때 갱신)
"""
import os, re, glob, time, tempfile
import requests
import numpy as np
import pandas as pd
from common import TODAY, UA, KEYS, get, ymd, frame, gu_of, is_other_gwangju
from datago_file import download
import config

FILES = {  # 데이터ID: (출처, 제목, 시작, 종료, 장소, 요금, 분류, 규모)
    '15134905': ('광주시립미술관', '제목 - 일문', '전시시작일', '전시종료일', '광주시립미술관', '관람요금', '전시', '대형'),
    '15071120': ('국립아시아문화전당', '공연명', '공연시작일', '공연종료일', '장소', '요금정보', '공연', '대형'),
    '15150379': ('국립아시아문화전당', '공연명', '공연시작일', '공연종료일', '장소', '요금정보', '공연', '대형'),
    '15124941': ('역사민속박물관', '행사명', '시작일', '종료일', '장소', None, '체험', '소규모'),
    '15135402': ('광주시립도서관', '제목', '시작일', '종료일', '도서관이용장소', None, '도서관', '소규모'),
    '15139804': ('남구 도서관', '행사명', '행사시작일자', '행사종료일자', '도서관명', '수강료(원)', '도서관', '소규모'),
}


def read_any(path):
    for enc in ['utf-8-sig', 'cp949']:
        try:
            d = pd.read_csv(path, dtype=str, encoding=enc)
            d.columns = d.columns.str.strip()
            return d
        except (UnicodeDecodeError, pd.errors.ParserError):
            continue
    return None


def gwangsan_calendar(first=False):
    base = 'https://www.gwangsan.go.kr'
    s = requests.Session(); s.headers.update({**UA, 'X-Requested-With': 'XMLHttpRequest'})
    tok = re.search(r'name="_csrf" content="([^"]+)"', s.get(base + '/pgHomeGsSchdlList.do?pageId=www9&ctgry=C', timeout=60).text).group(1)
    s.headers['X-CSRF-TOKEN'] = tok
    rows = []
    w0, w1 = config.PERIODS['s5']
    m0 = pd.Timestamp(w0) if first else max(pd.Timestamp(w0), TODAY - pd.Timedelta(days=31))
    for m in pd.period_range(m0, w1, freq='M'):
        d = s.post(base + '/getHomeGsSchdlList.do', timeout=60, data={'_csrf': tok, 'ctgry': 'C', 'schdulMonth': str(m)}).json()
        rows += d['dataMap'].get('list', [])
        time.sleep(1.5)
    g = pd.DataFrame(rows).drop_duplicates('sn')
    return pd.DataFrame({'source': '광산문화캘린더', 'title': g['ttl'], 's': ymd(g['evntDt']), 'e': ymd(g['evntDt']),
                         'place': g['plc'], 'fee': np.nan, 'category': '광산구 행사', '기관규모': '소규모',
                         'url': base + '/pgHomeGsSchdlList.do?pageId=www9&ctgry=C'})


def tour_festivals():
    """한국관광공사 TourAPI 행사정보 (실시간 축제·행사). data.go.kr '한국관광공사_국문 관광정보 서비스_GW' 활용신청 필요.
    통합특별시 출범 후 옛 areaCode 5(광주)는 0건 → 법정동 코드 lDongRegnCd 12(전남광주통합특별시)로 받고 광주 5개 구만 남김 (12/17 확인)."""
    if 'DATA_GO_KR_KEY' not in KEYS:
        return None
    rows, page = [], 1
    while True:
        js = get('https://apis.data.go.kr/B551011/KorService2/searchFestival2', {
            'serviceKey': KEYS['DATA_GO_KR_KEY'], 'MobileOS': 'ETC', 'MobileApp': 'GATHERO', '_type': 'json',
            'eventStartDate': config.PERIODS['s5'][0].replace('-', ''), 'lDongRegnCd': '12', 'numOfRows': 100, 'pageNo': page}, tries=1)
        body = js['response']['body']
        items = (body.get('items') or {}).get('item') or [] if isinstance(body.get('items'), dict) else []
        rows += items
        if not items or len(rows) >= int(body.get('totalCount', 0)):
            break
        page += 1
    t = pd.DataFrame(rows)
    if not t.empty:   # 주소 둘째 칸이 광주 5개 구인 것만 (전남 시·군 제외)
        t = t[t['addr1'].str.split().str[1].isin(['동구', '서구', '남구', '북구', '광산구'])]
    if t.empty:
        return None
    return pd.DataFrame({'source': '한국관광공사 축제', 'title': t['title'], 's': ymd(t['eventstartdate']), 'e': ymd(t['eventenddate']),
                         'place': t['addr1'], 'fee': np.nan, 'category': '축제·행사', '기관규모': '대형',
                         'url': 'https://korean.visitkorea.or.kr/detail/ms_detail.do?cotid=' + t['contentid'].astype(str)})


def file_events():
    out, tmp = [], tempfile.mkdtemp()
    for pk, (src, title, s, e, place, fee, cat, size) in FILES.items():
        try:
            p = download(pk, tmp)
            d = read_any(p) if p and p.endswith('.csv') else None
            if d is None or title not in d:
                print(f'  [{pk}] {src}: 열 이름이 바뀌었거나 받기 실패 → 건너뜀'); continue
            if pk == '15134905' and '전시언어' in d:
                d = d[d['전시언어'].eq('한국어')]
            out.append(pd.DataFrame({'source': src, 'title': d[title], 's': ymd(d[s]), 'e': ymd(d[e] if e in d else d[s]),
                                     'place': d[place] if place in d else place, 'fee': d[fee] if fee and fee in d else np.nan,
                                     'category': cat, '기관규모': size, 'url': f'https://www.data.go.kr/data/{pk}/fileData.do'}))
        except Exception as ex:
            print(f'  [{pk}] {src}: 실패 {type(ex).__name__}')
        time.sleep(1)
    return out


def collect(first=False):
    parts = file_events()
    try:
        t = tour_festivals()
        if t is not None:
            parts.append(t)
    except Exception as ex:
        print(f'  한국관광공사 축제: 실패 {type(ex).__name__} (data.go.kr 활용신청 필요할 수 있음)')
    try:
        parts.append(gwangsan_calendar(first))
    except Exception as ex:
        print(f'  광산문화캘린더: 실패 {type(ex).__name__}')
    if not parts:
        raise RuntimeError('S5 출처 모두 실패')
    e = pd.concat(parts, ignore_index=True).dropna(subset=['title'])
    e['e'] = e['e'].fillna(e['s'])
    w0, w1 = (pd.Timestamp(x) for x in config.PERIODS['s5'])
    e = e[(e['e'] >= w0) & (e['s'] <= w1) & ~e['place'].fillna('').astype(str).map(is_other_gwangju)]
    e = e.drop_duplicates(['title', 's'])
    free = e['fee'].fillna('').astype(str).str.contains('무료|^0$') | e['source'].str.contains('도서관')
    status = np.where(e['e'] < TODAY, '종료', np.where(e['s'] > TODAY, '예정', '진행중'))
    print('  출처별', e['source'].value_counts().to_dict())
    return frame(id='culture_' + pd.util.hash_pandas_object(e[['source', 'title', 's']].astype(str), index=False).astype(str).str[:12],
                 source=e['source'], title=e['title'], org=e['source'], category=e['category'],
                 region_gu=gu_of(e['place'].fillna('')), period_start=e['s'], period_end=e['e'], status=status,
                 target='', url=e['url'], 장소=e['place'], 무료=free, 기관규모=e['기관규모'])
