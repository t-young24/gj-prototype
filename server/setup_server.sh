#!/usr/bin/env bash
# GATHERO 수집 서버 설치 (Ubuntu 기준, 한 번만 실행). 저장소 폴더 안에서: bash server/setup_server.sh
set -e
cd "$(dirname "$0")/.."
REPO_DIR="$(pwd)"

sudo apt-get update -y
sudo apt-get install -y python3 python3-venv python3-pip git tzdata
sudo timedatectl set-timezone Asia/Seoul || true

python3 -m venv .venv
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r requirements.txt

if [ ! -f .env ]; then
  cp .env.example .env
  chmod 600 .env
  echo ">>> .env 파일을 만들었습니다. nano .env 로 열어 = 뒤에 키를 붙여 넣으세요."
fi
chmod +x server/run_daily.sh

# 매일 06:00 (한국 시간) 실행 — 이미 있으면 다시 넣지 않음
LINE="0 6 * * * $REPO_DIR/server/run_daily.sh >> $REPO_DIR/server/cron.log 2>&1"
( crontab -l 2>/dev/null | grep -v 'server/run_daily.sh' ; echo "$LINE" ) | crontab -
echo ">>> 예약 등록 완료:"; crontab -l | grep run_daily
echo ">>> 지금 한 번 시험 실행: $REPO_DIR/server/run_daily.sh"
