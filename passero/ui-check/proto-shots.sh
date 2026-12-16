#!/bin/zsh
# Screenshot each state of the Router/Projects prototype (option C) at 1440x900.
# Usage: proto-shots.sh <out dir> [<text scan dir>]: with a scan dir, also writes each screen's raw text scan
# (score/page-probe.js) as <name>.json there, for check 2's reference count.
set -e
OUT=${1:-$HOME/passero-redesign-shots/proto}
SCAN=${2:-}
PROBE=${0:A:h}/score/page-probe.js
mkdir -p "$OUT"
[[ -n "$SCAN" ]] && mkdir -p "$SCAN"
URL="file://$HOME/workspace/super-agent/docs/html/passero-home-1216/index.html"
# The agent-browser daemon now and then drops a reply (EAGAIN); each step gets three tries.
ab() {
  local i
  for i in 1 2 3; do
    agent-browser --session proto "$@" && return 0
    sleep 1
  done
  return 1
}
# A session left over from an earlier run can hang; start from a fresh browser.
agent-browser --session proto close >/dev/null 2>&1 || true
ab set viewport 1440 900 >/dev/null 2>&1 || true
shot() { # name, js
  ab open "$URL" >/dev/null
  ab wait 300 >/dev/null
  [[ -n "$2" ]] && ab eval "$2" >/dev/null
  ab wait 250 >/dev/null
  ab screenshot "$OUT/$1.png" >/dev/null
  [[ -n "$SCAN" ]] && ab eval "$(cat "$PROBE"); JSON.stringify(__audit.textScan())" > "$SCAN/$1.json"
  echo "$1"
}
EV='const e={stopPropagation(){},target:document.body};'
shot 01-router-items ''
shot 02-router-chats 'ACT.rtab("chats")'
shot 03-router-conn 'ACT.rtab("conn")'
shot 04-router-files 'ACT.rtab("files")'
shot 05-router-report 'ACT.rtab("v:report")'
shot 06-project-chat-lead 'ACT.go("p:p1")'
shot 07-project-term-lead 'ACT.go("p:p2")'
shot 08-worker-decide 'ACT.go("p:p1");ACT.openW(Object.values(W).find(w=>w.title==="选评估用哪个数据集").id)'
shot 09-worker-review 'ACT.go("p:p1");ACT.openW(Object.values(W).find(w=>w.title==="语音评估报告 v1").id)'
shot 10-worker-terminal 'ACT.go("p:p2");ACT.openW(Object.values(W).find(w=>w.title==="修 Windows 打包签名").id)'
shot 11-projects-page 'ACT.go("projects")'
shot 12-new-project 'ACT.dlg("newProject")'
shot 13-settings-general 'ACT.go("p:p1");ACT.settings("general:p1")'
for s in $(cd ~/workspace/super-agent/docs/html/passero-home-1216 && grep -o "setSec\" data-arg=\"[a-z]*" core.js | sed 's/.*"//' | sort -u); do
  shot 14-settings-$s "ACT.go(\"p:p1\");ACT.settings(\"general:p1\");ACT.setSec(\"$s\")"
done
shot 15-pmenu "ACT.pop('pmenu:p1',{stopPropagation(){},target:document.querySelector('.p-row')})"
shot 16-tplus "ACT.pop('tplus',{stopPropagation(){},target:document.querySelector('[data-arg=tplus]')})"
shot 17-tmenu 'ACT.go("p:p1");ACT.pop("tmenu:p1",{stopPropagation(){},target:document.querySelector("[data-arg=\"tmenu:p1\"]")})'
shot 18-more "ACT.pop('more',{stopPropagation(){},target:document.querySelector('[data-arg=more]')})"
shot 19-sbtree 'ACT.sbTree()'
shot 20-repos-open 'ACT.repo("passero");ACT.repo("cst-ros")'
shot 21-router-ask-open 'ACT.openW(Object.values(W).find(w=>w.title==="要不要开成 Project").id)'
shot 22-rplus "ACT.pop('rplus',{stopPropagation(){},target:document.querySelector('[data-arg=rplus]')})"
shot 23-project-rsb-files 'ACT.go("p:p1");ACT.rtab("files")'
shot 24-project-rsb-conn 'ACT.go("p:p1");ACT.rtab("conn")'
shot 25-ws-page 'ACT.go("p:p1");ACT.openWs("cst-ros")'
ab close >/dev/null 2>&1 || true
