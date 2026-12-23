#!/bin/bash
# Punti 4 e 5 della revisione del 23/12: accensione di speedball col coperchio chiuso, riavvio del Mac.
. "$(dirname "$0")/finti.sh"

echo "== 1. da bender a speedball, coperchio chiuso"
nuova 1 Yes
"$WIZ" speedball >/dev/null
verifica "resta sveglio" '[ "$(sonno)" = 1 ]'
verifica "nessun sleepnow" '! grep -q sleepnow $T/registro'
verifica "wiz dice che è acceso da poco" '"$WIZ" | grep -q "Acceso da poco"'
for i in 1 2 3 4 5 6 7 8 9 10; do grep -q sleepnow $T/registro && break; sleep 1; done
verifica "finita l'attesa senza lavori: dorme" '[ "$(sonno)" = 0 ] && grep -q sleepnow $T/registro'

echo "== 2. un comando di Claude già in corso all'accensione"
nuova 1 Yes
cat > $T/claude-finto.sh <<X
bash -c 'sleep 8; : shell-snapshots/snapshot'
:
X
bash $T/claude-finto.sh & C=$!
echo "$C bash -c shell-snapshots/snapshot" > $T/processi
"$WIZ" speedball >/dev/null; sleep 6
verifica "passata l'attesa resta sveglio" '[ "$(sonno)" = 1 ] && ! grep -q sleepnow $T/registro'
wait $C; for i in 1 2 3 4 5; do grep -q sleepnow $T/registro && break; sleep 1; done
verifica "finito il comando dorme" '[ "$(sonno)" = 0 ] && grep -q sleepnow $T/registro'

echo "== 3. riavvio in speedball: disablesleep rimasto a 1, processi morti"
for comando in "" _avvio; do
  nuova 1 Yes; echo speedball > "$W/modo"; echo 999999 > "$W/sessioni/S"; echo 999998 > "$W/guardia.pid"
  "$WIZ" $comando > $T/uscita
  verifica "wiz $comando: sonno riattivato" '[ "$(sonno)" = 0 ]'
  verifica "wiz $comando: nessun sleepnow" '! grep -q sleepnow $T/registro'
done
nuova 1 No; "$WIZ" _avvio >/dev/null
verifica "bender dopo un riavvio non cambia" '[ "$(sonno)" = 1 ]'
nuova 1 No; echo speedball > "$W/modo"; touch $T/rifiuta
verifica "se non riesce non dice «sonno normale»" '! "$WIZ" | grep -q "sonno normale"'
esito
