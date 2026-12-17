"""S1 취업공고: 광주 5개 구 현재 공고 (마감 지난 것 제외) + 분야 분류(키워드 규칙).
출처: 고용24 채용정보 상세검색(웹, robots.txt /wk/ 허용) · 고용24 채용행사 OPEN-API(210L11) · 광산구 채용공고
"""
import os, re, json, time, html
import xml.etree.ElementTree as ET
import requests
import pandas as pd
from common import ROOT, TODAY, UA, KEYS, get, gu_of, ymd, set_status, frame, is_jeonnam, is_other_gwangju
import config

W24 = 'https://www.work24.go.kr'
GU_CODE = {'12210': '동구', '12240': '서구', '12270': '남구', '12300': '북구', '12330': '광산구'}

# 분야 8개 (12/16 확정) — KECO 중분류 + 직무 키워드
FIELDS = {
    'IT': (['13'], r'IT|SW|S/W|소프트웨어|개발자?|전산|정보(?:시스템|보안|통신)|데이터|AI|인공지능|네트워크|클라우드|보안|솔루션|프로그래'),
    '법률': (['22'], r'법무|법률|변호사|송무|노무사|법률사무'),
    '건축·건설': (['14', '70'], r'건축|토목|건설|시공|설계|구조|조경|플랜트|시설(?:관리|직)'),
    '경영·사무·금융': (['01', '02', '03'], r'사무|행정|일반직|경영|HR|인사|회계|재무|총무|기획|마케팅|영업관리|금융|보험|증권|전략'),
    '보건·복지': (['23', '30', '55'], r'간호|의료|병원|약사|보건|복지|요양|돌봄|상담|치료|임상|의원|한방'),
    '교육·연구': (['11', '12', '21'], r'연구|교육|강사|교사|교수|조교|연구원'),
    '생산·기술': (['15'] + [str(i) for i in range(81, 90)], r'생산|제조|품질|공정|설비|기계|전기|전자|정비|용접|기술직|반도체|조립'),
    '서비스·판매·기타': (['24', '25', '41', '42', '51', '52', '53', '54', '56', '61', '62', '90'],
                   r'영업|판매|서비스|고객|디자인|미화|경비|운전|물류|조리|매장|콘텐츠|홍보'),
}
TAGS = {'취업박람회': r'박람회|수요데이|채용설명회|채용행사', '체험형 인턴': r'체험형|인턴',
        '기간제': r'기간제|계약직|한시|임시|단기', '신입': r'신입|청년', '경력': r'경력(?!무관)'}


def keco_keywords():
    k = pd.read_csv(os.path.join(ROOT, 'reference', '직업분류코드_매핑_15158873.csv'), dtype=str)
    k['중'] = k['한국고용직업분류코드'].str[:2]
    out = {}
    for f, (codes, _) in FIELDS.items():
        names = k[k['중'].isin(codes)]['직업명'].str.replace(r'\(.*?\)', '', regex=True)
        out[f] = sorted({n for n in names if 3 <= len(n) <= 10}, key=len, reverse=True)
    return out


def classify(texts):
    kw = keco_keywords()
    fields, tags = [], []
    for t in texts:
        hits = {f: 2 * len(re.findall(p, t)) + sum(n in t for n in kw[f]) for f, (_, p) in FIELDS.items()}
        best = sorted(hits.items(), key=lambda x: -x[1])
        if best[0][1] == 0:
            fields.append('분야 미기재')
        elif best[1][1] == best[0][1]:
            fields.append('미분류')            # 동점 → 사람이 확인 (클라우드에는 로컬 LLM 없음)
        else:
            fields.append(best[0][0])
        tags.append(json.dumps([k for k, p in TAGS.items() if re.search(p, t)], ensure_ascii=False))
    return fields, tags


def _clean(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s))).strip()


def work24_web(per=50):
    s = requests.Session(); s.headers.update(UA)
    rows, page, total = [], 1, None
    while True:
        t = s.get(f'{W24}/wk/a/b/1200/retriveDtlEmpSrchList.do', timeout=60, params={
            'region': ','.join(GU_CODE), 'resultCnt': per, 'currentPageNo': page, 'pageIndex': page,
            'sortField': 'DATE', 'sortOrderBy': 'DESC'}).text
        if total is None:
            total = int(re.search(r'txt_total">([\d,]+)', t).group(1).replace(',', ''))
        items = []
        for row in re.findall(r'<tr id="list\d+">(.*?)</tr>', t, re.S):
            a = re.search(r'wantedAuthNo=(\w+)&infoTypeCd=(\w+)[^>]*>(.*?)</a>', row, re.S)
            body = re.sub(r'<script.*?</script>|<button.*?</button>|<div class="box_help.*?</div>', ' ', row, flags=re.S)
            txt = ' | '.join(dict.fromkeys(c for c in (_clean(x) for x in re.split(r'<(?:li|p|span|div|td)[^>]*>', body)) if c))
            comp = re.search(r'class="cp_name[^>]*>(.*?)</a>', row, re.S) or re.search(r'<label>\s*<span>(.*?)<span', row, re.S)
            g = lambda p: (m.group(1).strip() if (m := re.search(p, txt)) else '')
            if a:
                items.append({'no': a.group(1), 'title': _clean(a.group(3)), 'org': _clean(comp.group(1)) if comp else '',
                              'place': g(r'\|\s*((?:전남광주통합특별시|광주광역시|광주)[^|]*)'),
                              'deadline': g(r'마감일\s*:\s*([\d-]+|채용시까지|상시)'), 'reg': g(r'등록일\s*:\s*([\d-]+)'),
                              'wage': g(r'((?:월급|시급|연봉|일급|주급)[^|]*)'),
                              'url': f'{W24}/wk/a/b/1500/empDetailAuthView.do?wantedAuthNo={a.group(1)}&infoTypeCd={a.group(2)}'})
        rows += items
        if not items or len(rows) >= total:
            break
        page += 1
        time.sleep(1)
    d = pd.DataFrame(rows).drop_duplicates('no')
    d['e'] = ymd(d['deadline'])
    d = set_status(d, end='e', unknown='상시')       # '채용시까지·상시'는 상시
    f, tg = classify((d['title'] + ' ' + d['org']).tolist())
    return frame(id='work24_' + d['no'], source='고용24 채용정보', title=d['title'], org=d['org'], category=f,
                 region_gu=gu_of(d['place']), period_start=ymd(d['reg']), period_end=d['e'], status=d['status'],
                 target=d['wage'], url=d['url'], tags=tg)


def work24_events():
    if 'WORK24_KEY' not in KEYS:
        print('  채용행사: WORK24_KEY 없음 → 건너뜀')
        return pd.DataFrame()
    rows, page = [], 1
    while True:
        xml = get(f'{W24}/cm/openApi/call/wk/callOpenApiSvcInfo210L11.do', {
            'authKey': KEYS['WORK24_KEY'], 'callTp': 'L', 'returnType': 'XML', 'startPage': page, 'display': 100}, as_json=False)
        root = ET.fromstring(xml)
        items = [{c.tag: (c.text or '').strip() for c in it} for it in root.iter('empEvent')]
        rows += items
        if not items or len(rows) >= int(root.findtext('total') or 0):
            break
        page += 1
        time.sleep(0.3)
    e = pd.DataFrame(rows)
    if e.empty:
        return e
    e = e[e['area'].str.contains('광주') & e['eventNm'].str.contains('광주|광산') & ~e['eventNm'].map(is_jeonnam)
          & ~e['eventNm'].map(is_other_gwangju)]
    term = e['eventTerm'].str.split('~', expand=True)
    e = e.assign(s=ymd(term[0]), e=ymd(term[1]))
    e = set_status(e, 's', 'e')
    return frame(id='work24event_' + e['eventNo'], source='고용24 채용행사', title=e['eventNm'], org='고용24',
                 category='복수 분야', region_gu=gu_of(e['eventNm']), period_start=e['s'], period_end=e['e'],
                 status=e['status'], target='', url='https://www.work24.go.kr/wk/c/a/1100/selectEmpEventList.do',
                 tags=json.dumps(['취업박람회'], ensure_ascii=False))


def gwangsan():
    base = 'https://www.gwangsan.go.kr'      # robots.txt: /siiru/ /search/ 만 막음. 요청 간격 1.5초
    s = requests.Session(); s.headers.update({**UA, 'X-Requested-With': 'XMLHttpRequest'})
    tok = re.search(r'name="_csrf" content="([^"]+)"', s.get(base + '/notList.do?pageId=www13&searchNotSe=05', timeout=60).text).group(1)
    s.headers['X-CSRF-TOKEN'] = tok
    rows, page, since = [], 1, max(pd.Timestamp(config.PERIODS['s1'][0]), TODAY - pd.Timedelta(days=365))
    while True:
        d = s.post(base + '/getNotList.do', timeout=60, data={'_csrf': tok, 'pageId': 'www13', 'searchNotSe': '05',
                                                             'movePage': page, 'recordCnt': 100}).json()['dataMap']
        rows += d['list']
        if not d['list'] or len(rows) >= int(d['totalCnt']) or ymd(pd.Series([d['list'][-1]['regYmd']]))[0] < since:
            break
        page += 1
        time.sleep(1.5)
    g = pd.DataFrame(rows)
    g['reg'] = ymd(g['regYmd'])
    g = g[g['reg'] >= since]
    recent = g['reg'] >= TODAY - pd.Timedelta(days=config.GWANGSAN_RECENT_DAYS)
    f, tg = classify(g['ttl'].tolist())
    return frame(id='gwangsan_' + g['notSn'].astype(str), source='광산구 채용공고', title=g['ttl'], org='광산구 ' + g['tkcgDeptNm'],
                 category=f, region_gu='광산구', period_start=g['reg'], period_end='', status=recent.map({True: '미상', False: '마감(추정)'}),
                 target='', url=base + '/notView.do?pageId=www13&notSn=' + g['notSn'].astype(str), tags=tg)


def collect(first=False):
    parts = []
    for name, fn in [('고용24 채용정보', work24_web), ('고용24 채용행사', work24_events), ('광산구 채용', gwangsan)]:
        try:
            d = fn(); parts.append(d); print(f'  {name}: {len(d)}건')
        except Exception as e:
            print(f'  {name}: 실패 {type(e).__name__} {str(e)[:150]}')
    if not parts:
        raise RuntimeError('S1 출처 모두 실패')
    return pd.concat(parts, ignore_index=True)
