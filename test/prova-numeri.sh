#!/bin/bash
# Punto 13 della revisione del 23/12: file vecchi col numero di processo riusato da un altro programma.
. "$(dirname "$0")/finti.sh"
sleep 60 & P=$!
vecchio() { echo "$1" > "$2"; touch -t 202612010000 "$2"; }

echo "== 1. file di prima, numero riusato"
for d in lavori/ricerca.$P sessioni/S claude/S agenti/S.a; do
  nuova 1 No; echo speedball > "$W/modo"; vecchio "$P 1" "$W/$d"
  [ "${d%%/*}" = lavori ] || vecchio "$P" "$W/$d"
  "$WIZ" > $T/uscita
  verifica "$d: file tolto" '[ ! -f "$W/$d" ]'
  verifica "$d: sonno normale" '[ "$(sonno)" = 0 ]'
done

echo "== 2. file buoni: restano"
for tz in Europe/Rome America/New_York; do
  nuova 0 No; echo speedball > "$W/modo"; echo "$P 1" > "$W/lavori/ricerca.$P"
  verifica "lavoro vivo tiene sveglio ($tz)" 'TZ=$tz LC_ALL=it_IT.UTF-8 "$WIZ" | grep -q "Gira ricerca: non dorme" && [ "$(sonno)" = 1 ]'
done

echo "== 3. sessione ripresa: il file prende il processo nuovo"
nuova 1 No; echo speedball > "$W/modo"; echo 999999 > "$W/sessioni/S"
"$WIZ" _lavora S 2>/dev/null
verifica "numero aggiornato" '[ "$(cat "$W/sessioni/S" 2>/dev/null)" = $$ ]'

echo "== 4. wiz tieni con un file vecchio dello stesso numero"
nuova 0 No; vecchio "$P 1" "$W/lavori/ricerca.$P"
"$WIZ" tieni ricerca $P
verifica "lavoro registrato di nuovo" '"$WIZ" | grep -q "Gira ricerca" && [ "$(cat "$W/lavori/ricerca.$P")" != "$P 1" ]'
kill $P
esito
