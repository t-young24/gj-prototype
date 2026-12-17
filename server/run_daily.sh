#!/usr/bin/env bash
# 매일 실행: 최신 코드 받기 → 수집·정제 → 결과를 GitHub에 올리기
cd "$(dirname "$0")/.."
# gj-prototype 저장소의 data 브랜치 전용 — 다른 브랜치(main = 웹사이트)에서는 실행하지 않음
if [ "$(git rev-parse --abbrev-ref HEAD)" != "data" ]; then
  echo "data 브랜치가 아님 → 중단 (git checkout data)"; exit 1
fi
export TZ=Asia/Seoul
echo "===== $(date '+%Y-%m-%d %H:%M') 시작"
git pull --rebase --autostash -q origin data || echo "git pull 실패 (계속 진행)"
.venv/bin/python run_all.py
status=$?
git add data
if ! git diff --cached --quiet; then
  git -c user.name="gathero-server" -c user.email="gathero-server@users.noreply.github.com" \
      commit -q -m "데이터 갱신 $(date +%Y-%m-%d) (서버)"
  git push -q origin HEAD:data && echo "GitHub 업로드 완료" || echo "GitHub 업로드 실패 — Deploy key 확인"
fi
echo "===== $(date '+%H:%M') 끝 (수집 결과 코드 $status)"
