#!/bin/bash
# Caso vero del 24/12 (#660): un comando in background lanciato con «exec» perde lo shell-snapshot dal nome.
. "$(dirname "$0")/finti.sh"
# Un Claude finto: ogni comando in background nasce col suo gruppo di processi (set -m), come fa Claude Code.
cat > "$T/lavoro.sh" <<'FINE'
sleep $1
:
FINE
cat > "$T/claude-finto.sh" <<'FINE'
set -m
bash "$1" $2 &
wait
FINE
# Quello che Claude tiene acceso da solo: la spia di git (gruppo suo) e un servizio (gruppo di Claude).
cat > "$T/spia-finta.sh" <<'FINE'
set -m
/bin/sh -c 'exec 3<&0; "$@" & watcher=$!; wait $watcher' sh /bin/sleep 6 &
set +m
/bin/sleep 6 &
wait
FINE

echo "== 1. comando con exec, turno chiuso"
nuova 0 Yes; echo speedball > "$W/modo"
bash "$T/claude-finto.sh" "$T/lavoro.sh" 5 & C=$!
sleep 1; echo "$C" > "$W/claude/S"
"$WIZ" > "$T/uscita"
verifica "resta sveglio" '[ "$(sonno)" = 1 ]'
verifica "wiz dice la shell" 'grep -q "ha una shell in background" "$T/uscita"'
wait $C; for i in 1 2 3 4 5; do grep -q sleepnow $T/registro && break; sleep 1; done
verifica "finito il comando dorme" '[ "$(sonno)" = 0 ] && grep -q sleepnow $T/registro'

echo "== 2. comando con exec già in corso all'accensione"
nuova 1 Yes
bash "$T/claude-finto.sh" "$T/lavoro.sh" 9 & C=$!
echo "$C claude" > $T/processi
"$WIZ" speedball >/dev/null; sleep 6
verifica "passata l'attesa resta sveglio" '[ "$(sonno)" = 1 ] && ! grep -q sleepnow $T/registro'
wait $C

echo "== 3. la spia di git e i servizi di Claude non contano"
nuova 1 No; echo speedball > "$W/modo"
bash "$T/spia-finta.sh" & C=$!
sleep 1; echo "$C" > "$W/claude/S"
"$WIZ" > "$T/uscita"
verifica "sonno normale" '[ "$(sonno)" = 0 ] && grep -q "sonno normale" "$T/uscita"'
wait $C
esito
