"""GATHERO 매일 수집 + 정제. S1~S5를 차례로 받아 두 가지로 저장.
- data/latest/{스테이지}.csv   : 게임 화면용. 마감·종료 제외 (매일 새로 씀) + GATHERO_스테이지별_데이터_최신.json
- data/archive/{스테이지}.csv  : 분석용. config.PERIODS 기간 안, 마감 포함 누적. 오늘 목록에서 빠진 공고는 날짜로 상태 갱신
- data/run_log.csv            : 날짜·스테이지·건수·신규·마감으로 빠짐·결과
한 스테이지가 실패해도 그 스테이지는 어제 파일을 그대로 두고 다음으로 넘어감.
사용: python run_all.py            (전체)
      python run_all.py s3 s4      (일부만)
"""
import os, sys, json, time, traceback
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'collect'))
import pandas as pd
from common import ROOT, TODAY, ymd
from clean import clean
import config
import s1_jobs, s2_training, s3_startup, s4_support, s5_culture

STAGES = {'s1': ('S1_취업공고', s1_jobs), 's2': ('S2_훈련과정', s2_training), 's3': ('S3_창업지원', s3_startup),
          's4': ('S4_지원사업', s4_support), 's5': ('S5_문화행사', s5_culture)}
LATEST, ARCHIVE = (os.path.join(ROOT, 'data', x) for x in ('latest', 'archive'))
CLOSED = {'마감', '종료', '마감(추정)'}


def in_period(df, key):
    w0, w1 = config.PERIODS[key]
    s, e = df['period_start'].fillna(''), df['period_end'].fillna('')
    return ((e == '') | (e >= w0)) & ((s == '') | (s <= w1))


def for_game(df, key):
    g = df[~df['status'].isin(CLOSED)]
    if key == 's2':     # 곧 시작하는 과정
        s = ymd(g['period_start'])
        g = g[(s >= TODAY) & (s <= TODAY + pd.Timedelta(days=config.S2_AHEAD_DAYS))]
    if key == 's5':     # 진행 중이거나 곧 시작
        g = g[ymd(g['period_start']) <= TODAY + pd.Timedelta(days=config.S5_AHEAD_DAYS)]
    if not config.KEEP_UNKNOWN:
        g = g[g['status'] != '미상']
    return g


def merge_archive(path, today_df, key):
    if os.path.exists(path):
        old = pd.read_csv(path, dtype=str).fillna('')
        gone = old[~old['id'].isin(today_df['id'])].copy()
        e = gone['period_end']
        gone.loc[(e != '') & (e < TODAY.strftime('%Y-%m-%d')), 'status'] = '마감'   # 목록에서 빠지고 날짜 지난 것
        both = pd.concat([gone, today_df], ignore_index=True)
    else:
        both = today_df
    return both[in_period(both, key)]


def run_extras(mod):
    """부가 자료 (S3 카페 인허가 등). 실패는 본 공고까지 실패로 치지 않음."""
    if not hasattr(mod, 'extras'):
        return ''
    try:
        mod.extras(LATEST)
        return ' (부가자료 성공)'
    except Exception as e:
        traceback.print_exc()
        return f' (부가자료 실패({type(e).__name__}) — 부가자료만 어제 파일 유지)'


def main(which):
    for d in (LATEST, ARCHIVE):
        os.makedirs(d, exist_ok=True)
    log, qa, ok_any = [], [], False
    for key in which:
        name, mod = STAGES[key]
        lp, ap = os.path.join(LATEST, f'{name}.csv'), os.path.join(ARCHIVE, f'{name}.csv')
        old_ids = set(pd.read_csv(lp, dtype=str)['id']) if os.path.exists(lp) else set()
        t0 = time.time()
        print(f'[{name}] 시작 (보관 기간 {config.PERIODS[key][0]} ~ {config.PERIODS[key][1]})', flush=True)
        try:
            raw = mod.collect(first=not os.path.exists(ap))
            df, rec = clean(raw, name)
            qa.append(rec)
            game = for_game(df, key)
            game.to_csv(lp, index=False, encoding='utf-8-sig')
            arc = merge_archive(ap, df, key)
            arc.to_csv(ap, index=False, encoding='utf-8-sig')
            note = run_extras(mod)
            new = set(game['id'])
            log.append({'날짜': TODAY.date(), '스테이지': name, '게임용': len(game), '보관': len(arc),
                        '신규': len(new - old_ids), '빠짐(마감 등)': len(old_ids - new), '결과': '성공' + note,
                        '초': round(time.time() - t0)})
            ok_any = True
            print(f'[{name}] 게임용 {len(game)} · 보관 {len(arc)} (신규 {log[-1]["신규"]}, 빠짐 {log[-1]["빠짐(마감 등)"]})', flush=True)
        except Exception as e:
            traceback.print_exc()
            note = run_extras(mod)                           # 본 공고가 실패해도 부가 자료는 따로 시도
            log.append({'날짜': TODAY.date(), '스테이지': name, '게임용': len(old_ids), '보관': '', '신규': 0,
                        '빠짐(마감 등)': 0, '결과': f'실패({type(e).__name__}) — 어제 파일 유지' + note, '초': round(time.time() - t0)})
    logp = os.path.join(ROOT, 'data', 'run_log.csv')
    pd.DataFrame(log).to_csv(logp, mode='a', header=not os.path.exists(logp), index=False, encoding='utf-8-sig')
    if qa:
        qp = os.path.join(LATEST, '정제_기록.csv')
        q = pd.DataFrame(qa)
        if os.path.exists(qp):
            prev = pd.read_csv(qp)
            q = pd.concat([prev[~prev['스테이지'].isin(q['스테이지'])], q])
        q.assign(날짜=TODAY.strftime('%Y-%m-%d')).to_csv(qp, index=False, encoding='utf-8-sig')
    build_json()
    print(pd.DataFrame(log).to_string(index=False))
    return 0 if ok_any else 1


def build_json():
    """게임 화면이 읽는 파일 하나."""
    game = {'기준': {'지역': '광주광역시 5개 구 (옛 전남 시군·경기도 광주시 제외)', '수집일': TODAY.strftime('%Y-%m-%d'),
                   '화면 기준': '오늘 기준 접수 중·예정 (마감 지난 공고·끝난 행사 제외)',
                   '보관 기간': {STAGES[k][0]: f'{a} ~ {b}' for k, (a, b) in config.PERIODS.items()},
                   '표기': '신청 전 원문 확인 · 자격 판정이 아닌 조건 확인 도움'}}
    for name, _ in STAGES.values():
        p = os.path.join(LATEST, f'{name}.csv')
        game[name] = pd.read_csv(p, dtype=str).fillna('').to_dict('records') if os.path.exists(p) else []
    for extra in ('S3_카페_연도별_개업폐업',):
        p = os.path.join(LATEST, f'{extra}.csv')
        if os.path.exists(p):
            game[extra] = pd.read_csv(p).to_dict('records')
    with open(os.path.join(LATEST, 'GATHERO_스테이지별_데이터_최신.json'), 'w', encoding='utf-8') as f:
        json.dump(game, f, ensure_ascii=False, indent=1)


if __name__ == '__main__':
    args = [a.lower() for a in sys.argv[1:]] or list(STAGES)
    sys.exit(main(args))
