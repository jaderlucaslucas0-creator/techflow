#!/usr/bin/env bash
# Abre o APK no emulador, percorre as telas e guarda imagens. Não cria nenhum serviço.
set -u
mkdir -p telas
shot() { adb exec-out screencap -p > "telas/$1.png"; }
size=$(adb shell wm size | grep -o '[0-9]*x[0-9]*' | tail -1); W=${size%x*}; H=${size#*x}
adb install TechFlow.apk
adb shell mkdir -p /sdcard/Pictures; adb shell screencap -p /sdcard/Pictures/fototeste.png
adb shell content call --uri content://media --method scan_volume --arg external_primary
adb logcat -c
adb shell am start -W -n br.techflow.app/.MainActivity
sleep 25; shot 1-inicio
# Toca no elemento cujo texto contém $1. A página demora a informar os textos na primeira leitura, por isso tenta de novo.
tapx() {
  local pos
  for _ in 1 2 3 4 5 6 7; do
    adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; adb pull /sdcard/u.xml /tmp/u.xml >/dev/null 2>&1
    pos=$(python3 - "$1" <<'P'
import re,sys
xml=open('/tmp/u.xml',encoding='utf-8').read()
# O lembrete do ponto aparece conforme a hora e cobre a tela: fecha antes de procurar o resto.
alvo='Agora não' if 'Agora não' in xml else sys.argv[1]
if alvo!=sys.argv[1]: print('ponto',end=' ')
for n in re.findall(r'<node [^>]*>',xml):
    if alvo in re.search(r' class="([^"]*)"',n)[1] or alvo in re.search(r' text="([^"]*)"',n)[1] + ' ' + (re.search(r' (?:hint|content-desc)="([^"]*)"',n) or ['',''])[1]:
        a=list(map(int,re.search(r'bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"',n).groups())); print((a[0]+a[2])//2,(a[1]+a[3])//2); break
P
)
    if [ "${pos#ponto }" != "$pos" ]; then adb shell input tap ${pos#ponto }; sleep 3; continue; fi
    if [ -n "$pos" ]; then adb shell input tap $pos; sleep 3; return; fi
    sleep 2
  done
  echo "Não encontrei o botão: $1"; falhas=1
}
falhas=0
# AnyDesk: primeiro sem ele instalado, depois com um aplicativo falso de mesmo nome.
top() { adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|ResumedActivity'; }
# Quantas vezes o Android aceitou abrir o AnyDesk. Pelo registro, porque o aplicativo falso às vezes fecha sozinho logo depois.
abriu() { adb logcat -d | grep -cE 'START u0 .*cmp=com.anydesk.anydeskandroid.* result code=[0-3]'; }
# Recém-ligado, o emulador atualiza os serviços do Google e pode fechar o app junto; se fechou, abre de novo.
adb shell am start -W -n br.techflow.app/.MainActivity; sleep 3
adb shell input swipe $((W/2)) $((H*6/10)) $((W/2)) $((H*4/10)) 800; sleep 2
tapx 'Abrir AnyDesk'; sleep 3; shot 1b-anydesk-ausente; echo "Sem AnyDesk: $(top)"
adb install AnyDeskFalso.apk; adb shell am start -W -n br.techflow.app/.MainActivity; sleep 3
tapx 'Abrir AnyDesk'; sleep 3; shot 1c-anydesk-aberto; echo "Com AnyDesk: $(top)"
n=$(abriu); [ "$n" -ge 1 ] || { echo 'O AnyDesk não abriu'; falhas=1; }
adb shell am start -W -n br.techflow.app/.MainActivity; sleep 2
tapx android.widget.EditText; adb shell input text 123456789; sleep 1; shot 1d-anydesk-digitado; adb shell input keyevent 66; sleep 3; shot 1d-anydesk-numero; echo "Com número: $(top)"
[ "$(abriu)" -gt "$n" ] || { echo 'O AnyDesk não abriu com o número'; falhas=1; }
adb shell am force-stop com.anydesk.anydeskandroid; adb shell am start -W -n br.techflow.app/.MainActivity; sleep 2
tapx Serviços; tapx Filtros; shot 1e-servicos
# Escolhe uma foto no formulário, sem salvar o serviço.
tapx 'Novo Serviço'; for _ in 1 2; do adb shell input swipe $((W/2)) $((H*7/10)) $((W/2)) $((H*4/10)) 800; sleep 2; done
tapx 'Escolher foto'; sleep 3; shot 1f-escolher; tapx 'Photo taken'; sleep 4; shot 1g-foto
adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; sleep 2; adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1
adb shell cat /sdcard/u.xml | grep -q 'Foto pronta' || { echo 'A foto não foi carregada'; falhas=1; }
# Câmera: toca no botão, tira a foto e confirma.
adb shell input swipe $((W/2)) $((H*7/10)) $((W/2)) $((H*4/10)) 800; sleep 2 # a foto escolhida empurra os botões para baixo
tapx 'Tirar foto'; sleep 8; shot 1h-camera; adb shell uiautomator dump /sdcard/c.xml >/dev/null 2>&1; adb pull /sdcard/c.xml telas/camera.xml >/dev/null 2>&1; echo "Câmera: $(top)"; tapx Shutter; sleep 4; shot 1i-tirada; tapx Done; sleep 5; shot 1j-foto-camera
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
# Só travamentos do TechFlow: a ferramenta que lê a tela também pode travar.
adb logcat -d -b crash > telas/travamentos.txt
if grep -qE 'Process: br\.techflow\.app|>>> br\.techflow\.app' telas/travamentos.txt; then echo 'O app travou'; exit 1; fi
exit $falhas
