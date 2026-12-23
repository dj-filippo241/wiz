#!/bin/bash
# Punto 11 della revisione del 23/12: il permesso di sistema smette di funzionare.
. "$(dirname "$0")/finti.sh"

echo "== 1. Claude lavora, il permesso non funziona"
nuova 0 No; echo speedball > "$W/modo"; touch $T/rifiuta
"$WIZ" _lavora S1
verifica "wiz dice NON protetto" '"$WIZ" | grep -q "NON è protetto"'
verifica "wiz non promette «non dorme»" '! "$WIZ" | grep -q "non dorme, neanche"'
rm $T/rifiuta
verifica "tornato il permesso, wiz ripara" '"$WIZ" | grep -q "non dorme, neanche" && [ "$(sonno)" = 1 ]'

echo "== 2. speedball non parte senza un permesso che funziona"
nuova 0 No; touch $T/rifiuta
verifica "uscita diversa da 0" '! "$WIZ" speedball >/dev/null'
verifica "chiede il permesso di nuovo" 'grep -q osascript $T/registro'
verifica "speedball resta spento" '[ ! -f "$W/modo" ]'

echo "== 3. la prova del permesso non cambia il sonno"
nuova 1 No; "$WIZ" speedball >/dev/null
verifica "mai a 0" '! grep -q "disablesleep 0" $T/registro'
esito
