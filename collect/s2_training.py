"""S2 부트캠프: 광주 5개 구 국민내일배움카드 훈련과정 (보관 기간 config.PERIODS['s2']) + 미로 분야 연결.
- WORK24_TRAIN_KEY 있으면 고용24 OPEN-API(310L01): NCS 코드·과정 ID·정확한 링크·정원 포함
- 없거나 실패하면 고용24 웹 '목록다운로드' 엑셀로 대신 받음
처음 실행(보관 파일 없음)은 기간 전체, 이후엔 최근 config.DAILY_LOOKBACK_DAYS일 이후 시작분만 다시 받음.
출처: 고용24 훈련과정 검색 '목록다운로드'(웹 엑셀, 페이지당 10건)
"""
import io, re, time, hashlib
import requests
import pandas as pd
from common import TODAY, UA, KEYS, ymd, frame, set_status
import config

BASE = 'https://www.work24.go.kr/hr/a/a/1100/'
GU_CODE = {'12210': '동구', '12240': '서구', '12270': '남구', '12300': '북구', '12330': '광산구'}
COURSE_KW = {  # 미로 도착 분야 8개 (12/16 초안) ← 과정명 키워드, 위에서부터 먼저 맞는 것
    '미용': r'헤어|미용|네일|메이크업|피부|두피|속눈썹|왁싱|반영구',
    '바리스타': r'바리스타|커피|라떼|음료',
    '요양보호': r'요양보호|간병|돌봄|사회복지|보육',
    '회계': r'회계|세무|ERP|재경|FAT|TAT|경리|더존',
    '디자인': r'^(?!.*(헤어|네일|메이크업|미용|피부|두피)).*(디자인|포토샵|일러스트|그래픽|영상편집|프리미어|피그마|Figma|캔바|웹툰|3D)',
    '컴퓨터·디지털 IT': r'컴활|컴퓨터|ITQ|엑셀|파이썬|Python|AI|인공지능|코딩|프로그래밍|정보처리|빅데이터|데이터|자바|JAVA|웹개발|앱|클라우드|노코드|SW|소프트웨어|정보보안|네트워크',
    '조리·제과제빵': r'조리|한식|양식|중식|일식|제과|제빵|베이커리|디저트|요리|떡',
    '전기·용접·기계': r'^(?!.*(지게차|굴착기|조종사|운전)).*(전기|용접|기계|CNC|PLC|설비|배관|냉동|공조|자동차정비|자동차 정비|승강기|기계정비)',
}


API = 'https://www.work24.go.kr/cm/openApi/call/hr/callOpenApiSvcInfo310L01.do'
NCS_FIELD = [  # NCS 코드 앞자리 → 미로 분야 (과정명 키워드로 못 정한 과정만)
    ('120101', '미용'), ('130102', '바리스타'), ('1301', '조리·제과제빵'), ('0701', '요양보호'), ('0203', '회계'),
    ('0802', '디자인'), ('2001', '컴퓨터·디지털 IT'), ('1901', '전기·용접·기계'), ('15', '전기·용접·기계')]


def field_of(title, ncs=''):
    f = next((f for f, p in COURSE_KW.items() if re.search(p, str(title), re.I)), '')
    if not f:
        f = next((f for pre, f in NCS_FIELD if str(ncs).startswith(pre)), '기타 분야')
    return f


def collect_api(start, end):
    rows, page = [], 1
    while True:
        js = requests.get(API, timeout=60, headers=UA, params={
            'authKey': KEYS['WORK24_TRAIN_KEY'], 'returnType': 'JSON', 'outType': '1', 'pageNum': page, 'pageSize': 100,
            'srchTraStDt': start, 'srchTraEndDt': end, 'srchTraArea1': '12', 'sort': 'ASC', 'sortCol': 'TRNG_BGDE'}).json()
        lst = js.get('srchList') or []
        rows += lst
        if not lst or len(rows) >= int(js.get('scn_cnt') or 0):
            break
        page += 1
        time.sleep(0.3)
    t = pd.DataFrame(rows)
    t = t[t['trngAreaCd'].astype(str).isin(GU_CODE)]                # 광주 5개 구만 (옛 전남 시군 제외)
    t = t.drop_duplicates(['trprId', 'trprDegr'])
    t['s'], t['e'] = ymd(t['traStartDate']), ymd(t['traEndDate'])
    t = set_status(t, 's', 'e')
    t['status'] = t['status'].replace({'접수예정': '개강예정', '접수중': '진행중', '마감': '종료'})
    print(f'  API 광주 5개 구: {len(t)}개')
    return frame(id='work24train_' + t['trprId'] + '_' + t['trprDegr'].astype(str), source='고용24 훈련과정(API)',
                 title=t['title'], org=t['subTitle'], category=[field_of(a, b) for a, b in zip(t['title'], t['ncsCd'])],
                 region_gu=t['trngAreaCd'].astype(str).map(GU_CODE), period_start=t['s'], period_end=t['e'],
                 status=t['status'], target=t['trainTarget'], url=t['titleLink'],
                 NCS코드=t['ncsCd'], 훈련비=t['realMan'], 수강비=t['courseMan'], 정원=t['yardMan'], 신청인원=t['regCourseMan'],
                 취업률_3개월=t['eiEmplRate3'], 취업률_6개월=t['eiEmplRate6'], 만족도=t['stdgScor'], 회차=t['trprDegr'],
                 기관링크=t['subTitleLink'])


def collect(first=False):
    w0, w1 = (pd.Timestamp(x) for x in config.PERIODS['s2'])
    since = w0 if first else max(w0, TODAY - pd.Timedelta(days=config.DAILY_LOOKBACK_DAYS))
    if 'WORK24_TRAIN_KEY' in KEYS:
        try:
            return collect_api(since.strftime('%Y%m%d'), w1.strftime('%Y%m%d'))
        except Exception as ex:
            print(f'  API 실패 {type(ex).__name__} → 웹 엑셀로 대신 받음')
    return collect_web(since, w1)


def collect_web(since, w1):
    start, end = since.strftime('%Y%m%d'), w1.strftime('%Y%m%d')
    s = requests.Session(); s.headers.update(UA)
    s.get(BASE + 'trnnCrsInf.do', timeout=60)
    frames = []
    for code, name in GU_CODE.items():
        i = 1
        while True:
            r = s.post(BASE + 'trnnCrsInfExcelPost.do', timeout=120, data=[
                ('pageId', '2'), ('currentTab', '1'), ('pageIndex', str(i)), ('startDate', start), ('endDate', end),
                ('area', f'{code}|전남광주 {name}'), ('keywordType', '1'), ('remoteYn', 'N'), ('orderKey', '2'), ('orderBy', 'ASC')])
            if r.content[:2] != b'PK':
                break
            d = pd.read_excel(io.BytesIO(r.content), header=3, dtype=str).dropna(how='all')
            if d.empty:
                break
            frames.append(d.assign(구=name))
            if len(d) < 10:
                break
            i += 1
            time.sleep(0.7)
        print(f'  {name}: 누적 {sum(len(f) for f in frames)}개')
    t = pd.concat(frames, ignore_index=True).drop_duplicates(['훈련과정명', '훈련기관명', '훈련시작일자'])
    t['s'], t['e'] = ymd(t['훈련시작일자']), ymd(t['훈련종료일자'])
    t = set_status(t, 's', 'e')
    t['status'] = t['status'].replace({'접수예정': '개강예정', '접수중': '진행중', '마감': '종료'})
    field = t['훈련과정명'].map(field_of)
    url = 'https://www.work24.go.kr/hr/a/a/1100/trnnCrsInf.do?keyword=' + t['훈련과정명'].map(requests.utils.quote)
    return frame(id='work24train_' + (t['훈련기관명'] + '_' + t['훈련과정명'] + '_' + t['훈련시작일자']).map(lambda x: hashlib.md5(x.encode()).hexdigest()[:12]),
                 source='고용24 훈련과정(웹)', title=t['훈련과정명'], org=t['훈련기관명'], category=field, region_gu=t['구'],
                 period_start=t['s'], period_end=t['e'], status=t['status'], target='국민내일배움카드',
                 url=url, 취업률=t['훈련기관취업률'], 훈련비=t['훈련비'], 자비부담금=t['자비부담금'],
                 훈련일수=t['훈련일수'], 훈련시간=t['훈련시간'], 기관인증=t['기관인증'])
