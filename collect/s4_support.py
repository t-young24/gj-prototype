"""S4 지원사업: 광주 대상 공공서비스(정부24 혜택) + 온통청년 청년정책 중 상시·접수 중·예정 (마감 제외) + 지원조건 코드.
출처: 행정안전부 공공서비스(혜택) API (api.odcloud.kr gov24/v3, DATA_GO_KR_KEY) · 온통청년 청년정책 API (YOUTH_KEY)
"""
import re, time, json
import pandas as pd
from common import TODAY, KEYS, get, need, ymd, frame, gu_of, is_other_gwangju
import config

GOV = 'https://api.odcloud.kr/api/gov24/v3/'
GU = config.GU
COND = {  # 지원조건 코드 (gov24 명세)
    '중위소득': {'JA0201': '0~50%', 'JA0202': '51~75%', 'JA0203': '76~100%', 'JA0204': '101~200%', 'JA0205': '200% 초과'},
    '대상 특성': {'JA0320': '대학생/대학원생', 'JA0326': '근로자/직장인', 'JA0327': '구직자/실업자', 'JA0328': '장애인'},
    '가구': {'JA0403': '한부모/조손', 'JA0404': '1인가구', 'JA0411': '다자녀가구', 'JA0412': '무주택세대', 'JA0413': '신규전입'},
    '창업·업종': {'JA1101': '예비창업자', 'JA1102': '영업중', 'JA1103': '생계곤란/폐업예정'},
}


def region_tag(org):
    org = re.sub(r'\s+', ' ', str(org)).strip()
    if '광주' not in org or is_other_gwangju(org):
        return ''
    m = re.match(r'(전남광주통합특별시|광주광역시) (\S+)', org)
    if m:
        return m.group(2) if m.group(2) in GU else ''          # 옛 전남 시군 제외
    gu = [g for g in GU if g in org.replace('광주광역시', '').replace('통합특별시', '')]
    return gu[-1] if gu else '광주'


def deadline(text):
    """신청기한 글 → (상태, 마감일). 상시·불필요=상시, 날짜 못 찾으면 미상, 지난 날짜=마감."""
    t = str(text)
    if re.search(r'상시|신청\s*불필요|연중', t):
        return '상시', pd.NaT
    full = list(re.finditer(r'(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})', t))
    if full:
        y = int(full[-1].group(1))
        tail = t[full[-1].end():]
        part = re.search(r'~\s*(\d{1,2})\s*[.\-/월]\s*(\d{1,2})', tail)          # '2026. 3. 3. ~ 12. 11.' 처럼 연도 생략
        mth, day = (int(part.group(1)), int(part.group(2))) if part else (int(full[-1].group(2)), int(full[-1].group(3)))
        try:
            e = pd.Timestamp(y, mth, day)
        except ValueError:
            return '미상', pd.NaT
        return ('마감' if e < TODAY else '접수중'), e
    ym = re.search(r'(20\d{2})\s*[.\-/년]\s*(\d{1,2})\s*월', t)
    if ym:
        e = pd.Timestamp(int(ym.group(1)), int(ym.group(2)), 1) + pd.offsets.MonthEnd(0)
        return ('마감' if e < TODAY else '접수중'), e
    return '미상', pd.NaT


def gov24(op):
    key, rows, page = need('DATA_GO_KR_KEY'), [], 1
    while True:
        js = get(GOV + op, {'serviceKey': key, 'page': page, 'perPage': 1000, 'returnType': 'JSON'})
        rows += js.get('data', [])
        if not js.get('data') or len(rows) >= (js.get('totalCount') or 0):
            return pd.DataFrame(rows)
        page += 1


def from_gov24():
    L = gov24('serviceList')
    L['gu'] = L['소관기관명'].map(region_tag)
    G = L[L['gu'] != ''].copy()
    st = G['신청기한'].map(deadline)
    G['status'], G['e'] = st.str[0], st.str[1]
    try:
        C = gov24('supportConditions').drop_duplicates('서비스ID').set_index('서비스ID')
        def cond(sid):
            r = C.loc[sid].to_dict() if sid in C.index else {}
            out = {g: ', '.join(l for c, l in codes.items() if r.get(c) == 'Y') for g, codes in COND.items()}
            num = lambda v, dflt: int(float(v)) if str(v).replace('.', '', 1).isdigit() else dflt
            a, b = num(r.get('JA0110'), 0), num(r.get('JA0111'), 120)
            out['나이'] = '' if (a, b) == (0, 120) else f'{a}~{b}세'
            return json.dumps({k: v for k, v in out.items() if v}, ensure_ascii=False)
        conds = G['서비스ID'].map(cond)
    except Exception as e:
        print(f'  지원조건 실패 {type(e).__name__} → 조건 칸 비움')
        conds = '{}'
    print(f'  정부24 혜택 광주: {len(G)}건 {G.status.value_counts().to_dict()}')
    return frame(id='gov24_' + G['서비스ID'], source='정부24 혜택', title=G['서비스명'], org=G['소관기관명'],
                 category=G['서비스분야'], region_gu=G['gu'], period_start='', period_end=G['e'], status=G['status'],
                 target=G['지원대상'].fillna('').str[:300], url=G['상세조회URL'], conditions=conds,
                 신청기한=G['신청기한'], 신청방법=G['신청방법'].fillna('').str[:200], 조회수=G['조회수'])


def from_youth():
    if 'YOUTH_KEY' not in KEYS:
        print('  온통청년: YOUTH_KEY 없음 → 건너뜀')
        return pd.DataFrame()
    rows, page = [], 1
    while True:
        js = get('https://www.youthcenter.go.kr/go/ythip/getPlcy',
                 {'apiKeyNm': KEYS['YOUTH_KEY'], 'pageNum': page, 'pageSize': 100, 'rtnType': 'json'})
        res = js.get('result') or {}
        items = res.get('youthPolicyList') or []
        rows += items
        if not items or len(rows) >= (res.get('pagging') or {}).get('totCount', 0):
            break
        page += 1
        time.sleep(0.2)
    Y = pd.DataFrame(rows).fillna('')
    org = Y['rgtrInstCdNm'].where(Y['rgtrInstCdNm'].str.contains('광주'),
                                  Y['sprvsnInstCdNm'] + ' ' + Y['operInstCdNm'] + ' ' + Y['rgtrInstCdNm'])
    Y['gu'] = org.map(lambda o: region_tag(o) if '광주' in o else '')
    Y = Y[Y['gu'] != ''].copy()
    term = Y['aplyYmd'].str.split('~', expand=True).reindex(columns=[0, 1])
    Y['s'], Y['e'] = ymd(term[0].fillna('')), ymd(term[1].fillna(''))
    Y['status'] = '미상'
    Y.loc[Y['aplyPrdSeCd'] == '0057002', 'status'] = '상시'
    Y.loc[Y['e'].notna() & (Y['e'] >= TODAY), 'status'] = '접수중'
    Y.loc[Y['s'].notna() & (Y['s'] > TODAY), 'status'] = '접수예정'
    Y.loc[(Y['e'].notna() & (Y['e'] < TODAY)) | (Y['aplyPrdSeCd'] == '0057003'), 'status'] = '마감'
    print(f'  온통청년 광주: {len(Y)}건 {Y.status.value_counts().to_dict()}')
    cond = Y.apply(lambda r: json.dumps({k: v for k, v in {
        '나이': f"{r['sprtTrgtMinAge']}~{r['sprtTrgtMaxAge']}세" if r['sprtTrgtAgeLmtYn'] == 'Y' else '',
        '소득': (f"{r['earnMinAmt']}~{r['earnMaxAmt']}" if str(r['earnMaxAmt']).strip('0') else r['earnEtcCn'])[:100]}.items() if v},
        ensure_ascii=False), axis=1)
    return frame(id='youth_' + Y['plcyNo'], source='온통청년', title=Y['plcyNm'], org=Y['operInstCdNm'],
                 category=Y['lclsfNm'] + ' > ' + Y['mclsfNm'], region_gu=Y['gu'], period_start=Y['s'], period_end=Y['e'],
                 status=Y['status'], target=Y['addAplyQlfcCndCn'].str[:300],
                 url=Y['aplyUrlAddr'].where(Y['aplyUrlAddr'] != '', 'https://www.youthcenter.go.kr/youthPolicy/ythPlcyTotalSearch'),
                 conditions=cond, 필요서류=Y['sbmsnDcmntCn'].str[:300], 조회수=Y['inqCnt'])


def collect(first=False):
    parts = []
    for name, fn in [('정부24 혜택', from_gov24), ('온통청년', from_youth)]:
        try:
            parts.append(fn())
        except Exception as e:
            print(f'  {name}: 실패 {type(e).__name__} {str(e)[:150]}')
    if not parts:
        raise RuntimeError('S4 출처 모두 실패')
    return pd.concat(parts, ignore_index=True)
