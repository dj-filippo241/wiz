#!/bin/bash
# Prova di wiz tieni (#530) con HOME finta e pmset/sudo/ioreg finti: il Mac vero non cambia stato.
WIZ=${WIZ:-$(cd "$(dirname "$0")/.." && pwd)/bin/wiz}
T=$(mktemp -d -t wiz-prova)
export HOME=$T/home; mkdir -p $HOME $T/bin
echo 0 > $T/disablesleep; echo No > $T/coperchio; : > $T/registro
cat > $T/bin/pmset <<EOF
#!/bin/bash
case "\$*" in
  "-g") echo " SleepDisabled		\$(cat $T/disablesleep)" ;;
  "-g batt") echo "Now drawing from 'AC Power'"; echo " -InternalBattery-0	80%; charged" ;;
  "-g assertions") : ;;
  "-a disablesleep 0") echo 0 > $T/disablesleep; echo "disablesleep 0" >> $T/registro ;;
  "-a disablesleep 1") echo 1 > $T/disablesleep; echo "disablesleep 1" >> $T/registro ;;
  sleepnow) echo sleepnow >> $T/registro ;;
esac
EOF
cat > $T/bin/sudo <<EOF
#!/bin/bash
[ "\$1" = -n ] && shift
[ "\$1" = /usr/bin/pmset ] && shift
exec $T/bin/pmset "\$@"
EOF
cat > $T/bin/ioreg <<EOF
#!/bin/bash
echo '"AppleClamshellState" = '\$(cat $T/coperchio)
EOF
chmod +x $T/bin/*
export PATH=$T/bin:$PATH
mkdir -p $HOME/.local/state/wiz; : > /dev/null
ok=0; ko=0
verifica() { if eval "$2"; then echo "OK  $1"; ok=$((ok+1)); else echo "NO  $1"; ko=$((ko+1)); fi; }

echo "== 1. sober, coperchio aperto"
bash -c "$WIZ tieni ricerca; sleep 4" & S=$!
sleep 1
F=$(ls $HOME/.local/state/wiz/lavori/)
verifica "file del lavoro ricerca.$S" '[ "$F" = "ricerca.$S" ]'
C=$(awk '{print $2}' $HOME/.local/state/wiz/lavori/$F)
verifica "caffeinate -i -w vivo" 'ps -p $C -o command= | grep -q "caffeinate -i -w $S"'
verifica "pmset non toccato" '[ ! -s $T/registro ]'
$WIZ | sed 's/\x1b\[[0-9;]*m//g' | grep -E 'Gira|SOBER'
verifica "wiz mostra il lavoro" '$WIZ | grep -q "Gira ricerca"'
wait $S; sleep 1
verifica "caffeinate finito con lo script" '! ps -p $C >/dev/null'
verifica "wiz non mostra più il lavoro" '! $WIZ | grep -q "Gira"'
verifica "file tolto" '[ -z "$(ls $HOME/.local/state/wiz/lavori/)" ]'

echo "== 2. errori"
verifica "nome vuoto rifiutato" '! $WIZ tieni >/dev/null'
verifica "nome con / rifiutato" '! $WIZ tieni "a/b" >/dev/null'
verifica "pid morto rifiutato" '! $WIZ tieni x 999999 >/dev/null'

echo "== 3. speedball, coperchio chiuso"
echo speedball > $HOME/.local/state/wiz/modo
echo Yes > $T/coperchio
bash -c "$WIZ tieni dopo_cerca; sleep 3" & S=$!
sleep 1
verifica "disablesleep 1 col lavoro" '[ "$(cat $T/disablesleep)" = 1 ]'
$WIZ | sed 's/\x1b\[[0-9;]*m//g' | grep -E 'Gira|SPEEDBALL'
verifica "riga di speedball" '$WIZ | grep -q "Gira dopo_cerca: non dorme"'
wait $S
# la guardia controlla ogni 30 s: aspetto che si accorga della fine
for i in $(seq 1 40); do [ "$(cat $T/disablesleep)" = 0 ] && break; sleep 1; done
sleep 1  # sleepnow arriva un attimo dopo disablesleep 0
verifica "a lavoro finito disablesleep 0" '[ "$(cat $T/disablesleep)" = 0 ]'
verifica "a lavoro finito e chiuso: sleepnow" 'grep -q sleepnow $T/registro'
cat $T/registro

echo "== 4. wiz sober non cancella i lavori"
bash -c "$WIZ tieni ricerca; sleep 3" & S=$!
sleep 1
$WIZ sober >/dev/null
verifica "lavoro resta dopo sober" '[ -f $HOME/.local/state/wiz/lavori/ricerca.$S ]'
wait $S
echo "== esito: $ok OK, $ko NO"
# I comandi finti restano sul disco: una guardia ancora viva non deve trovare quelli veri nel PATH.
pkill -f "$T" 2>/dev/null; rm -rf "$HOME"; [ "$ko" = 0 ]
