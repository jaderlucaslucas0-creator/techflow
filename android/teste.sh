#!/usr/bin/env bash
# Abre o APK no emulador, percorre as telas e guarda imagens. Não cria nenhum serviço.
set -u
mkdir -p telas
shot() { adb exec-out screencap -p > "telas/$1.png"; }
size=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1); W=${size%x*}; H=${size#*x}
adb install TechFlow.apk
adb logcat -c
adb shell am start -W -n br.techflow.app/.MainActivity
sleep 25; shot 1-inicio
# Toca no elemento cujo texto contém $1. A página demora a informar os textos na primeira leitura, por isso tenta de novo.
tapx() {
  local pos
  for _ in 1 2 3 4 5 6; do
    adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb pull /sdcard/u.xml /tmp/u.xml >/dev/null 2>&1
    pos=$(python3 - "$1" <<'P'
import re,sys
for n in re.findall(r'<node [^>]*>',open('/tmp/u.xml',encoding='utf-8').read()):
    if sys.argv[1] in re.search(r' text="([^"]*)"',n)[1]:
        a=list(map(int,re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n).groups())); print((a[0]+a[2])//2,(a[1]+a[3])//2); break
P
)
    if [ -n "$pos" ]; then adb shell input tap $pos; sleep 3; return; fi
    sleep 2
  done
  echo "Não encontrei o botão: $1"; falhas=1
}
falhas=0
tapx Ajustes; shot 2-ajustes
tapx Escuro; shot 3-escuro
adb shell input swipe $((W/2)) $((H*7/10)) $((W/2)) $((H/5)) 400; sleep 2; shot 4-ajustes-fim
tapx 'Baixar backup'; sleep 3; shot 5-backup
adb shell input keyevent BACK; sleep 2
tapx Relat; shot 6-relatorios
tapx 'imprimir PDF'; sleep 6; shot 7-imprimir
adb shell input keyevent BACK; sleep 3
adb shell input keyevent BACK; sleep 2; shot 8-voltar
adb shell input keyevent HOME; sleep 2; adb shell input swipe $((W/2)) $((H*8/10)) $((W/2)) $((H/5)) 200; sleep 3; shot 8b-icone
adb shell svc wifi disable; adb shell svc data disable
adb shell am force-stop br.techflow.app; adb shell am start -W -n br.techflow.app/.MainActivity
sleep 12; shot 9-sem-internet
adb logcat -d | grep -E 'FATAL|chromium.*(ERROR|CONSOLE)|br.techflow' > telas/log.txt
if grep -q FATAL telas/log.txt; then echo 'O app travou'; exit 1; fi
exit $falhas
