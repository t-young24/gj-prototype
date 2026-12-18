"""S3 창업 (공공데이터)
1) K-Startup 사업공고: 광주·전국 대상 창업 지원사업 (결과 화면의 '창업 공고 안내')
2) 인허가 휴게음식점(카페=업태 '커피숍'): 광주 5개 구 영업 중 카페 위치 + 연도별 개업·폐업 (경쟁 가게·성장성)
출처: K-Startup 사업공고 API · 행정안전부 휴게음식점 인허가 API (둘 다 DATA_GO_KR_KEY)
"""
import os, html, time
import pandas as pd
import requests
from pyproj import Transformer
from common import TODAY, get, need, ymd, set_status, frame, is_jeonnam, is_other_gwangju

URL = 'https://apis.data.go.kr/B552735/kisedKstartupService02/getAnnouncementInformation02'


def kstartup(full=True):
    key, rows, page = need('DATA_GO_KR_KEY'), [], 1
    while True:
        p = {'serviceKey': key, 'page': page, 'perPage': 500, 'returnType': 'json'}
        if not full:
            p['cond[rcrt_prgs_yn::EQ]'] = 'Y'                        # 보관 파일이 있으면 모집 중인 공고만
        js = get(URL, p)
        items = js.get('data') or []
        if isinstance(items, dict):
            items = items.get('item') or []
        rows += items
        total = js.get('matchCount') or js.get('totalCount') or 0          # 조건 걸면 matchCount가 실제 건수
        if not items or len(rows) >= total:
            break
        page += 1
        time.sleep(0.3)
    if not rows:                                                       # 12/18 Actions에서 빈 응답 → 빈 표로 KeyError
        raise RuntimeError('K-Startup 0건 (API 일시 빈 응답 추정)')
    d = pd.DataFrame(rows).drop_duplicates('pbanc_sn')
    print(f'  K-Startup 전국 {"전체" if full else "모집중"}: {len(d)}건')
    d = d.apply(lambda c: c.map(lambda v: html.unescape(v) if isinstance(v, str) else v))
    d = d[d['supt_regin'].isin(['광주', '전남광주', '전국'])]
    txt = d[['biz_pbanc_nm', 'pbanc_ntrp_nm', 'sprv_inst']].fillna('').agg(' '.join, axis=1)
    d = d[~txt.map(is_jeonnam) & ~txt.map(is_other_gwangju)]
    d = d.assign(s=ymd(d['pbanc_rcpt_bgng_dt']), e=ymd(d['pbanc_rcpt_end_dt']))
    d = set_status(d, 's', 'e')
    return frame(id='kstartup_' + d['pbanc_sn'].astype(str), source='K-Startup', title=d['biz_pbanc_nm'],
                 org=d['pbanc_ntrp_nm'], category=d['supt_biz_clsfc'],
                 region_gu=d['supt_regin'].map(lambda r: '전국' if r == '전국' else '광주'),
                 period_start=d['s'], period_end=d['e'], status=d['status'],
                 target=d['aply_trgt'].fillna('') + ' / ' + d['biz_trgt_age'].fillna(''), url=d['detl_pg_url'],
                 광주한정=d['supt_regin'].ne('전국'), 창업업력=d['biz_enyy'])


LIC = 'https://apis.data.go.kr/1741000/rest_cafes/info'
TM5174 = '+proj=tmerc +lat_0=38 +lon_0=127.0028902777778 +k=1 +x_0=200000 +y_0=500000 +ellps=bessel +units=m +no_defs +towgs84=-115.80,474.99,674.11,1.16,-2.31,-1.63,6.43'


SESSION = requests.Session()                                   # 연결 재사용 → 해외 서버에서 매번 새 암호화 연결 맺지 않음


def _lic(cond, page, n=100):                                   # API가 한 번에 최대 100건만 줌
    js = get(LIC, {'serviceKey': need('DATA_GO_KR_KEY'), 'pageNo': page, 'numOfRows': n, 'returnType': 'json', **cond},
             tries=6, timeout=(20, 120), session=SESSION, wait=10)   # 해외 서버(Actions)에서 연결 끊김 → 재시도 간격 10·20·30…초
    b = js['response']['body']
    return b.get('totalCount', 0), (b.get('items') or {}).get('item') or []


def license_cafes(out_dir):
    """광주 5개 구 휴게음식점 전체 → 카페(커피숍)만: 영업 중 목록 + 연도별 개업·폐업."""
    import config
    frames = []
    for gu in config.GU:
        _, sample = _lic({'cond[LOTNO_ADDR::LIKE]': f'전남광주통합특별시 {gu} '}, 1, 300)   # 출범 후 새 자치단체코드 찾기
        code = pd.Series([i.get('OPN_ATMY_GRP_CD') for i in sample]).value_counts().index[0]
        rows, page = [], 1
        while True:
            total, items = _lic({'cond[OPN_ATMY_GRP_CD::EQ]': code}, page)
            rows += items
            if not items or len(rows) >= total:
                break
            page += 1
            time.sleep(0.3)
        frames.append(pd.DataFrame(rows).assign(구=gu))
    d = pd.concat(frames, ignore_index=True).drop_duplicates('MNG_NO')
    d = d[d['BZSTAT_SE_NM'].eq('커피숍')].copy()
    d['open'], d['close'] = ymd(d['LCPMT_YMD']), ymd(d['CLSBIZ_YMD'])
    d = d[d['open'].notna() & ~(d['close'].notna() & (d['close'] < d['open']))]
    x, y = pd.to_numeric(d['CRD_INFO_X'], errors='coerce'), pd.to_numeric(d['CRD_INFO_Y'], errors='coerce')
    d['경도'], d['위도'] = Transformer.from_crs(TM5174, 'EPSG:4326', always_xy=True).transform(x.values, y.values)
    live = d[d['close'].isna() & d['SALS_STTS_NM'].str.contains('영업', na=False)]
    live = live.rename(columns={'MNG_NO': '관리번호', 'BPLC_NM': '상호', 'LOTNO_ADDR': '주소'})
    live = live.assign(인허가일=live['open'].dt.strftime('%Y-%m-%d'))[['관리번호', '구', '상호', '주소', '인허가일', '위도', '경도']]
    live.to_csv(os.path.join(out_dir, 'S3_카페_영업중_인허가.csv'), index=False, encoding='utf-8-sig')
    y0, y1 = int(config.PERIODS['s3'][0][:4]), int(config.PERIODS['s3'][1][:4])
    rows = []
    for yr in range(y0, y1 + 1):
        end = min(pd.Timestamp(yr, 12, 31), TODAY)
        alive = (d['open'] <= end) & (d['close'].isna() | (d['close'] > end))
        for gu in ['광주 전체'] + config.GU:
            m = alive if gu == '광주 전체' else alive & d['구'].eq(gu)
            g = d if gu == '광주 전체' else d[d['구'].eq(gu)]
            rows.append({'연도': yr, '구': gu, '연말(또는 오늘) 영업 중': int(m.sum()),
                         '개업': int((g['open'].dt.year == yr).sum()), '폐업': int((g['close'].dt.year == yr).sum())})
    pd.DataFrame(rows).to_csv(os.path.join(out_dir, 'S3_카페_연도별_개업폐업.csv'), index=False, encoding='utf-8-sig')
    print(f'  인허가 카페: 영업 중 {len(live)}곳, 연도표 {y0}~{y1}')


def collect(first=False):
    return kstartup(full=first)


def extras(out_dir):
    license_cafes(out_dir)
