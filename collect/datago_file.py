"""공공데이터포털 파일데이터 다운로드 (키 불필요).
사용: python -I datago_file.py <데이터ID> <저장폴더>
"""
import os, re, sys, json, time
import requests

BASE = 'https://www.data.go.kr'
UA = {'User-Agent': 'Mozilla/5.0 (finallab data collection)'}


def hist_versions(pk):
    """주기성 과거 데이터 목록: {파일명: detail_pk}."""
    s = requests.Session(); s.headers.update(UA)
    page = s.get(f'{BASE}/data/{pk}/fileData.do', timeout=30).text
    detail_pk = re.search(r"fn_fileDataDown\('\d+',\s*'([^']+)'", page).group(1)
    h = s.post(f'{BASE}/tcs/dss/selectHistAndCsvData.do', timeout=30,
               data={'publicDataPk': pk, 'publicDataDetailPk': detail_pk}).text
    return {name.strip(): dpk for dpk, name in
            re.findall(r'data-public-pk="([^"]+)"[^>]*>\s*([^<]+?)\s*</a>', h)}


def download(pk, out_dir, detail_pk=None):
    """detail_pk를 주면 그 과거 버전을 받음 (hist_versions 참고)."""
    s = requests.Session(); s.headers.update(UA)
    page = s.get(f'{BASE}/data/{pk}/fileData.do', timeout=30).text
    title = re.search(r'<title>([^|<]+)', page).group(1).strip()
    m = re.search(r"fn_fileDataDown\('(\d+)',\s*'([^']+)',\s*'([^']*)','(\d+)',\s*'(\d+)'\)", page)
    if not m and not detail_pk:
        print(f'[{pk}] 다운로드 버튼 없음: {title}'); return None
    atch, sn = (m.group(3), m.group(4)) if m else ('', '1')
    if detail_pk:
        title, atch = f'{title} (과거 버전)', ''
    else:
        detail_pk = m.group(2)
    r = s.post(f'{BASE}/tcs/dss/selectFileDataDownload.do', timeout=30, data={
        'publicDataDetailPk': detail_pk, 'publicDataPk': pk, 'atchFileId': atch,
        'fileDetailSn': sn, 'publicDataTyCode': 'PR0051'})
    js = json.loads(r.text)
    if not js.get('status'):
        print(f'[{pk}] 다운로드 정보 실패: {js}'); return None
    info = js['dataSetFileDetailInfo']
    name = info.get('publicDataSj') or info.get('dataNm') or title
    if js.get('fileDetailSn') is None:
        print(f'[{pk}] 링크형(외부 사이트): {info.get("dataUrl") or info}'); return None
    lim = s.post(f'{BASE}/cmm/cmm/check-limit.json', timeout=30,
                 data={'atchFileId': js['atchFileId'], 'fileDetailSn': js['fileDetailSn']}).json()
    if lim.get('needCaptcha'):
        print(f'[{pk}] 캡차 필요 → 브라우저에서 직접 받아야 함'); return None
    with s.get(f'{BASE}/cmm/cmm/fileDownload.do', stream=True, timeout=600, params={
            'atchFileId': js['atchFileId'], 'fileDetailSn': js['fileDetailSn'], 'dataNm': name}) as d:
        d.raise_for_status()
        cd = d.headers.get('Content-Disposition', '')
        fn = re.search(r"filename\*?=(?:UTF-8'')?\"?([^\";]+)", cd)
        fn = requests.utils.unquote(fn.group(1)) if fn else f'{pk}.bin'
        try:
            fn = fn.encode('latin-1').decode('utf-8')
        except (UnicodeEncodeError, UnicodeDecodeError):
            pass
        path = os.path.join(out_dir, f'{pk}_{os.path.basename(fn)}')
        n = 0
        with open(path, 'wb') as f:
            for chunk in d.iter_content(1 << 20):
                f.write(chunk); n += len(chunk)
    print(f'[{pk}] {title} → {path} ({n/1e6:.1f}MB)')
    return path


if __name__ == '__main__':
    os.makedirs(sys.argv[2], exist_ok=True)
    download(sys.argv[1], sys.argv[2])
