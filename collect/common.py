"""수집 공통: 키 읽기, 요청, 날짜, 지역 필터, 공통 열."""
import os, re, sys, time
from datetime import datetime, timedelta, timezone
import requests
import pandas as pd

sys.stdout.reconfigure(encoding='utf-8')
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import config  # noqa: E402

KST = timezone(timedelta(hours=9))
TODAY = pd.Timestamp(datetime.now(KST).date())
UA = {'User-Agent': 'Mozilla/5.0 (GATHERO public data collection)'}
COLS = ['id', 'source', 'title', 'org', 'category', 'region_gu', 'period_start', 'period_end', 'status',
        'target', 'url', 'collected_at']


def load_keys():
    """환경변수(Colab 보안 비밀 등) 또는 저장소 폴더의 .env 파일 (KEY=VALUE, 서버·PC)."""
    names = ['DATA_GO_KR_KEY', 'YOUTH_KEY',
             # 고용24는 서비스마다 키가 다름 (12/17 신청 10개)
             'WORK24_KEY',             # 1 채용정보 (채용행사·공채속보·공채기업)
             'WORK24_BIZTRAIN_KEY',    # 2 사업주훈련 훈련과정
             'WORK24_CONSORT_KEY',     # 3 국가인적자원개발 컨소시엄 훈련과정
             'WORK24_JOBSKILL_KEY',    # 4 구직자취업역량 강화프로그램
             'WORK24_SMALLGIANT_KEY',  # 5 청년일자리강소기업
             'WORK24_JOBINFO_KEY',     # 6 직업정보
             'WORK24_CODE_KEY',        # 7 공통코드
             'WORK24_DUTY_KEY',        # 8 직무정보
             'WORK24_TRAIN_KEY',       # 9 국민내일배움카드 훈련과정
             'WORK24_WORKLEARN_KEY']   # 10 일학습병행 훈련과정
    keys = {n: os.environ[n] for n in names if os.environ.get(n)}
    env_dir = os.environ.get('GATHERO_ENV_DIR', ROOT)
    for fn in os.listdir(env_dir):
        if '.env' in fn and not fn.endswith('.example'):
            with open(os.path.join(env_dir, fn), encoding='utf-8-sig') as f:
                for line in f:
                    k, sep, v = line.strip().partition('=')
                    if sep and k in names and v and k not in keys:
                        keys[k] = v.strip()
    return keys


KEYS = load_keys()


def key_forms():
    """키 값과 주소에 들어갈 때 바뀌는 모양(%2B 등). 공개 기록에 찍히지 않게 가리는 데 씀."""
    from urllib.parse import quote, quote_plus
    forms = set()
    for v in KEYS.values():
        if len(v) >= 8:
            forms |= {v, quote(v, safe=''), quote(v), quote_plus(v), quote(quote(v, safe=''), safe='')}
    return sorted(forms, key=len, reverse=True)


def mask(text):
    for f in key_forms():
        text = text.replace(f, '***')
    return text


class _Masked:
    """print·오류 추적 출력에서 키를 *** 로 바꿈 (GitHub Actions 실행 기록은 공개)."""
    def __init__(self, stream):
        self._s = stream

    def write(self, text):
        return self._s.write(mask(text))

    def __getattr__(self, name):
        return getattr(self._s, name)


sys.stderr.reconfigure(encoding='utf-8')
sys.stdout, sys.stderr = _Masked(sys.stdout), _Masked(sys.stderr)


def need(name):
    if name not in KEYS:
        raise RuntimeError(f'키 없음: {name} (.env에 등록)')
    return KEYS[name]


def get(url, params=None, tries=3, timeout=60, as_json=True, session=None, wait=3):
    s = session or requests
    for i in range(tries):
        try:
            r = s.get(url, params=params, timeout=timeout, headers=UA)
            r.raise_for_status()
            return r.json() if as_json else r.text
        except Exception:
            if i == tries - 1:
                raise
            time.sleep(wait * (i + 1))


JEONNAM = r'전남|도내|목포|여수|순천|나주|광양|담양|곡성|구례|고흥|보성|화순|장흥|강진|해남|영암|무안|함평|영광|장성|완도|진도|신안'


def is_jeonnam(text):
    """옛 전남(도·시군) 대상이면 True. '광주'를 함께 적은 것은 광주 포함으로 보고 남김."""
    t = str(text).replace('전남광주통합특별시', '').replace('전남광주', '')
    return bool(re.search(JEONNAM, t)) and '광주' not in t


def gu_of(s):
    return s.astype(str).str.extract(r'(동구|서구|남구|북구|광산구)')[0].fillna('광주')


def ymd(s):
    """'20261231', '2026-12-31', '2026.12.31' → Timestamp (아니면 NaT)."""
    x = s.astype(str).str.extract(r'(\d{4})\D?(\d{1,2})\D?(\d{1,2})')
    return pd.to_datetime(x[0] + '-' + x[1].str.zfill(2) + '-' + x[2].str.zfill(2), errors='coerce')


def set_status(df, start=None, end=None, unknown='미상'):
    """날짜로 상태 표시 (지우지 않음): 마감 · 접수중 · 접수예정 · unknown(마감일 없음).
    게임 화면용(마감 제외)과 기간 보관용(마감 포함)은 run_all.py 에서 나눔."""
    e = df[end] if end else pd.Series(pd.NaT, index=df.index)
    s = df[start] if start else pd.Series(pd.NaT, index=df.index)
    st = pd.Series(unknown, index=df.index)
    st = st.mask(e.notna() & (e >= TODAY), '접수중').mask(s.notna() & (s > TODAY), '접수예정')
    st = st.mask(e.notna() & (e < TODAY), '마감')
    return df.assign(status=st)


# 경기도 광주시(오포·곤지암 등)는 제외 — 기준은 광주광역시(현 전남광주통합특별시) 5개 구
GYEONGGI_GWANGJU = r'경기도|경기\s*광주|광주시\s*(?:오포|초월|곤지암|도척|퇴촌|남종|남한산성|경안|송정동|광남|쌍령|탄벌|목현|역동)'


def is_other_gwangju(text):
    return bool(re.search(GYEONGGI_GWANGJU, str(text)))


def frame(**cols):
    d = pd.DataFrame(cols)
    for c in ('period_start', 'period_end'):
        if c in d and pd.api.types.is_datetime64_any_dtype(d[c]):
            d[c] = d[c].dt.strftime('%Y-%m-%d')
    d['collected_at'] = TODAY.strftime('%Y-%m-%d')
    front = [c for c in COLS if c in d]
    return d[front + [c for c in d.columns if c not in COLS]].fillna('')
