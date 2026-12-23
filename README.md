# wiz

Decide quando il Mac dorme. Serve a lasciare Claude Code al lavoro anche a coperchio chiuso.
Il nome viene da Mona Lisa Overdrive di William Gibson: la wiz è lo stimolante di Mona.

| Comando | Cosa fa |
|---|---|
| `wiz` | mostra lo stato attuale, letto dal sistema |
| `wiz sleep` | manda il Mac a dormire adesso |
| `wiz sober` | impostazioni normali: dorme da solo quando non lo usi |
| `wiz high` | non dorme finché il coperchio è aperto |
| `wiz bender` | non dorme neanche col coperchio chiuso |
| `wiz speedball` | come bender mentre Claude Code lavora; quando tocca a te, sonno normale |
| `wiz tieni <nome>` | dentro uno script lungo: non dorme finché lo script gira |

Attenzione: `bender` resta attivo anche dopo un riavvio. Chiuso nello zaino, il Mac scalda.

## Installazione

1. Copia il comando:

   ```
   mkdir -p ~/.local/bin && install -m 755 bin/wiz ~/.local/bin/wiz.nuovo && mv ~/.local/bin/wiz.nuovo ~/.local/bin/wiz
   ```

   `~/.local/bin` deve stare nel `PATH`. Il passaggio da `wiz.nuovo` serve se la guardia di speedball
   gira già: bash legge lo script mentre lo esegue, e un `cp` diretto glielo cambia sotto.

2. Per `speedball` installa il mod di Claude Code. Al prompt di una sessione:

   ```
   /plugin install wiz --marketplace dj-filippo241/wiz
   ```

   Da una shell: `claude plugin install wiz --marketplace dj-filippo241/wiz`.

Alla prima `wiz speedball` macOS chiede la password una volta. Crea `/etc/sudoers.d/wiz`, che
permette senza password solo `pmset -a disablesleep 0` e `pmset -a disablesleep 1`.
Per toglierlo: `sudo rm /etc/sudoers.d/wiz`.

3. Il controllo dopo un riavvio. macOS conserva il blocco del sonno anche dopo un riavvio, ma la
   guardia di speedball no. Un LaunchAgent (un comando che macOS lancia da solo quando entri nel tuo
   account) lancia `wiz _avvio`, che rimette a posto il sonno. Non addormenta mai il Mac.

   ```
   cp launchd/home.neuromancer.wiz.plist ~/Library/LaunchAgents/
   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/home.neuromancer.wiz.plist
   ```

   Per toglierlo: `launchctl bootout gui/$(id -u)/home.neuromancer.wiz`, poi sposta il file nel Cestino.
   Fra il riavvio e il tuo accesso il controllo non gira ancora. In `bender` non cambia niente.

## Come funziona speedball

Il mod avvisa `wiz` quando Claude lavora e quando si ferma (solo la sessione principale, non i
subagenti). Claude lavora all'inizio del turno, a ogni passo e quando parte un
comando, anche dopo un tuo permesso. Si ferma a fine turno, quando lo
interrompi, quando ti chiede un permesso o una risposta, e quando la sessione si chiude.

Il Mac resta sveglio anche quando Claude ha finito il turno ma ha una shell in background (una
simulazione, un server): finisce la shell, torna il sonno normale.

Lo stesso vale per i subagenti in background: il mod avvisa `wiz` quando un subagente parte e
quando finisce. Se il turno è chiuso ma un agente lavora ancora, il Mac resta sveglio.

Finché almeno una sessione lavora, il sonno è disattivato. Quando tutte si fermano, il sonno torna
normale e, se il coperchio è chiuso, il Mac dorme subito. Una guardia controlla ogni 30 secondi
che le sessioni al lavoro esistano ancora: un Claude chiuso male non tiene sveglio il Mac.

Se il permesso di sistema smette di funzionare, `wiz` scrive «NON è protetto»: chiuso, il Mac dorme.
Rilancia `wiz speedball` per ridare il permesso.

Quando accendi `speedball`, wiz non conosce ancora le sessioni già al lavoro. Per 5 minuti il Mac
resta sveglio lo stesso, anche chiuso, finché le sessioni si presentano. I comandi di Claude già in
corso si contano subito.

## I lavori lunghi: wiz tieni

Uno script lungo (una ricerca, uno scaricamento) scrive all'inizio una riga:

```
[ -x ~/.local/bin/wiz ] && ~/.local/bin/wiz tieni ricerca
```

Finché lo script gira, il Mac non dorme col coperchio aperto, in ogni stato. Col coperchio
chiuso dorme, salvo in `bender` e in `speedball`: lì il lavoro conta come una shell di Claude.
Finito lo script, torna il sonno di prima. `wiz` mostra i lavori in corso.

Per un processo già partito: `wiz tieni <nome> <pid>`.

## Il pannello delle shell

Il mod mostra accanto alla chat le shell che Claude tiene in background: una simulazione, un
server, uno scaricamento. Per ognuna mostra cosa fa, da quanto tempo gira e l'ultima riga che ha stampato.
Se la shell stampa un progresso («giro 3/10», «4 di 12», «42%»), compare una barra.

Il pannello si apre da solo alla prima shell, se il terminale è largo almeno 144 colonne.
Altrimenti scrivi `/shell`. Le shell finite restano attenuate: ✓ finita, ✗ fallita, ■ fermata.
Restano al massimo le ultime quattro.

## Prove

`test/prova-*.sh` usano una HOME finta e `pmset`, `sudo` finti: il Mac vero non cambia stato.
`test/prova-mod.sh` prova i segnali del mod con `bun` e un motore finto.
