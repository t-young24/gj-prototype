# 팀 서버에서 매일 자동 수집 (고정 IP 54.66.43.238)

서버 담당자가 **한 번만** 아래 순서대로 하면, 매일 06:00(한국 시간)에 수집 → 정제 → GitHub 업로드까지 자동으로 돌아갑니다.
코드·데이터는 **gj-prototype 저장소의 `data` 브랜치**에만 있습니다. 웹사이트(`main` 브랜치)는 건드리지 않습니다.
(Ubuntu 기준. Amazon Linux면 `apt-get` 대신 `dnf`로 python3·git 설치)

## 1. 서버가 GitHub에 올릴 수 있게 열쇠 만들기 (Deploy key)
```bash
ssh-keygen -t ed25519 -C "gathero-server" -f ~/.ssh/gathero_deploy -N ""
cat ~/.ssh/gathero_deploy.pub
```
출력된 한 줄을 복사 → GitHub **gj-prototype** 저장소 **Settings → Deploy keys → Add deploy key**
→ Title `gathero-server`, Key에 붙여 넣기, **Allow write access 체크** → Add key

```bash
cat >> ~/.ssh/config <<'CFG'
Host github-gathero
  HostName github.com
  User git
  IdentityFile ~/.ssh/gathero_deploy
CFG
```

## 2. 저장소 받기 + 설치
```bash
cd ~
git clone -b data --single-branch git@github-gathero:t-young24/gj-prototype.git gathero-data
cd gathero-data
git branch --show-current     # data 로 나와야 함
bash server/setup_server.sh
nano .env          # DATA_GO_KR_KEY= / YOUTH_KEY= / WORK24_KEY= / WORK24_TRAIN_KEY= 뒤에 키 붙여 넣고 저장 (Ctrl+O, Enter, Ctrl+X)
```

## 3. 시험 실행 (처음엔 10~20분)
```bash
server/run_daily.sh
tail -20 data/run_log.csv
```
5개 스테이지가 모두 '성공'이고 GitHub에서 브랜치를 **data**로 바꿨을 때 "데이터 갱신 … (서버)" 커밋이 생기면 끝. (main에는 아무것도 안 생겨야 정상)

## 4. 확인·관리
| 할 일 | 명령 |
|---|---|
| 예약 확인 | `crontab -l` |
| 실행 기록 | `tail -50 server/cron.log` |
| 날짜별 건수 | `tail data/run_log.csv` |
| 기간·일수 바꾸기 | GitHub에서 브랜치 **data** 선택 → `config.py` 수정 → 다음 실행 때 자동 반영 (`git pull`) |
| 자동 실행 멈추기 | `crontab -e` 에서 run_daily 줄 앞에 `#` |

## 주의
- `.env`(키)는 서버에만 둠. GitHub에 올라가지 않음 (`.gitignore`)
- 서버가 해외(AWS)라 고용24 웹·광산구 누리집이 막히면 `run_log.csv`에 '실패'로 남음 → 소현에게 로그 전달
- Deploy key는 저장소 전체에 쓰기 권한이 있음. 스크립트는 `data` 브랜치에만 올리도록 되어 있음 (main이면 실행 중단). Deploy key 개인키(`~/.ssh/gathero_deploy`)는 서버 밖으로 복사하지 않기
- 서버가 멈췄을 때: 학원 PC나 Colab(`colab/`)에서 한 번 돌리고 결과 `data/`를 data 브랜치에 올림
- 고용24 OPEN-API 신청 시 IP 칸: `54.66.43.238`
