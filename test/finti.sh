# Da caricare con «source»: HOME finta e comandi di sistema finti. Il Mac vero non cambia stato.
WIZ=${WIZ:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/bin/wiz}
T=$(mktemp -d -t wiz-finto); T=$(cd "$T" && pwd -P)
export HOME=$T/home; W=$HOME/.local/state/wiz; mkdir -p "$W" "$T/bin"
echo 0 > $T/disablesleep; echo No > $T/coperchio; : > $T/registro; : > $T/processi
cat > $T/bin/pmset <<X
#!/bin/bash
case "\$*" in
  "-g") echo " SleepDisabled		\$(cat $T/disablesleep)" ;;
  "-g batt") echo "Now drawing from 'AC Power'"; echo " -InternalBattery-0	80%; charged" ;;
  "-a disablesleep "[01]) echo \$3 > $T/disablesleep; echo "disablesleep \$3" >> $T/registro ;;
  sleepnow) echo sleepnow >> $T/registro ;;
esac
X
cat > $T/bin/sudo <<X
#!/bin/bash
# Col file «rifiuta» il permesso senza password non funziona più.
[ -f $T/rifiuta ] && exit 1
while case "\$1" in -*) true ;; *) false ;; esac; do shift; done
shift; exec $T/bin/pmset "\$@"
X
printf '#!/bin/bash\necho "\\"AppleClamshellState\\" = $(cat %s)"\n' $T/coperchio > $T/bin/ioreg
printf '#!/bin/bash\necho osascript >> %s\n' $T/registro > $T/bin/osascript
printf '#!/bin/bash\nexit 0\n' > $T/bin/caffeinate
cp $T/bin/caffeinate $T/bin/claude; cp $T/bin/caffeinate $T/bin/launchctl
# L'elenco di tutti i processi è finto: le sessioni vere di Claude non entrano nella prova.
printf '#!/bin/bash\n[ "$1" = -axo ] && exec cat %s\nexec /bin/ps "$@"\n' $T/processi > $T/bin/ps
chmod +x $T/bin/*
export PATH=$T/bin:$PATH
for c in pmset sudo ioreg osascript caffeinate claude launchctl; do
  [ "$(command -v $c)" = "$T/bin/$c" ] || { echo "FERMO: $c non è quello finto"; exit 99; }
done
# Un percorso assoluto scavalca i finti: è ammesso solo come argomento di sudo, che è finto.
if grep -nE '/(usr/)?s?bin/(pmset|sudo|ioreg|osascript|caffeinate)\b' "$WIZ" | grep -vE '^[0-9]+: *#' \
  | sed -E 's#sudo (-[nk] )*/usr/bin/pmset##g; s#NOPASSWD: .*##' | grep -E '/(usr/)?s?bin/(pmset|sudo|ioreg|osascript|caffeinate)\b'; then
  echo "FERMO: wiz usa un percorso assoluto"; exit 99
fi
export WIZ_ATTESA=4 WIZ_GIRO=1
ok=0; ko=0
verifica() { if eval "$2"; then echo "OK  $1"; ok=$((ok+1)); else echo "NO  $1"; ko=$((ko+1)); fi; }
sonno() { cat $T/disablesleep; }
nuova() { # disablesleep, coperchio: stato pulito per ogni prova
  ferma_guardia; rm -rf "$W"; mkdir -p "$W/sessioni" "$W/claude" "$W/agenti" "$W/lavori"
  echo $1 > $T/disablesleep; echo $2 > $T/coperchio; : > $T/registro; : > $T/processi; rm -f $T/rifiuta
}
ferma_guardia() { # solo la guardia di questa prova
  local p; p=$(cat "$W/guardia.pid" 2>/dev/null); rm -f "$W/modo"
  [ -n "$p" ] && /bin/ps -p "$p" -o command= | grep -q "$WIZ _guardia" && kill "$p"
}
# I comandi finti restano sul disco: una guardia ancora viva non deve trovare quelli veri nel PATH.
esito() { ferma_guardia; echo "== esito: $ok OK, $ko NO"; rm -rf "$HOME"; [ "$ko" = 0 ]; }
