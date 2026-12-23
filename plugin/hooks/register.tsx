import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Shell } from '../types'

// exec sostituisce sh: così il genitore di wiz è il processo di Claude, che wiz usa per ritrovare la sessione.
const WIZ = 'exec "$HOME/.local/bin/wiz" "$1" "$2" "$3"'

// Le notifiche in cui Claude si ferma ad aspettare la persona.
const ASPETTA = ['permission_prompt', 'idle_prompt', 'elicitation_dialog', 'agent_needs_input']

// $.session.id() è asincrona: va aspettata con await. Senza, l'argomento è una Promise e
// process.run rifiuta la chiamata («arguments are not plain data»): fino alla 0.2.0 wiz non partiva mai.
// Un errore va nel registro di debug (claude --debug) con la parola «wiz:», così un guasto non resta muto.
// Le chiamate restano dentro ogni hook: claude plugin validate rifiuta $ passato a una funzione d'appoggio.

// --- Il pannello delle shell (0.3.0) ---
// Le shell sono quelle che Claude lancia in background. Il mod le prende dal risultato di Bash,
// legge la coda del loro file di output ogni due secondi e le chiude con la notifica di fine.
const PANNELLO = 'wiz-shell'
const TITOLO = 'Shell'
// Il tag cambia quando cambiano i campi di Shell: un valore salvato da una versione vecchia si scarta.
const shell = atom({ plugin: 'wiz', key: 'shell' } as const, [], { shape: 'shell-1' })
// Le shell finite restano nel pannello, attenuate: al massimo queste, le più recenti.
const FINITE_TENUTE = 4
// Quanti byte di coda leggere per trovare l'ultima riga e il progresso.
const CODA = 4096

// Toglie i colori del terminale e i caratteri di controllo.
const pulisci = (riga: string): string =>
  riga.replace(/\x1b\[[0-9;?]*[ -\/]*[@-~]/g, '').replace(/[\x00-\x08\x0b-\x1f\x7f]/g, '').trim()

// L'ultima riga non vuota e il progresso più recente: «3/10», «giro 3 di 10», «42%».
export const leggiCoda = (testo: string): { ultima: string; fatti?: number; totale?: number } => {
  // \r conta come fine riga: le barre di avanzamento riscrivono la stessa riga.
  const righe = testo.split(/\r\n|\r|\n/).map(pulisci).filter(r => r !== '')
  const ultima = righe[righe.length - 1] ?? ''
  for (const riga of righe.slice(-20).reverse()) {
    const frazione = riga.match(/(\d+)\s*(?:\/|di|of)\s*(\d+)/i)
    if (frazione) {
      const fatti = Number(frazione[1] ?? ''), totale = Number(frazione[2] ?? '')
      if (totale > 0 && fatti <= totale) return { ultima, fatti, totale }
    }
    const percento = riga.match(/(\d{1,3}(?:[.,]\d+)?)\s*%/)
    if (percento) {
      const p = Number((percento[1] ?? '').replace(',', '.'))
      if (p <= 100) return { ultima, fatti: Math.round(p), totale: 100 }
    }
  }
  return { ultima }
}

// Il file di output sta nel testo che Claude legge: «Output is being written to: <file>.»
export const fileOutput = (testo: string): string | undefined =>
  testo.match(/Output is being written to: (\S+?\.output)/)?.[1]

const statoDa = (s: string): Shell['stato'] => (s === 'completed' ? 'finita' : s === 'failed' ? 'fallita' : 'fermata')

// Le notifiche di fine: <task-id>…</task-id> … <status>completed|failed|killed</status>.
export const notifiche = (testo: string): { id: string; stato: Shell['stato'] }[] =>
  [...testo.matchAll(/<task-id>([^<]+)<\/task-id>[\s\S]*?<status>([^<]+)<\/status>/g)].map(m => ({
    id: (m[1] ?? '').trim(),
    stato: statoDa((m[2] ?? '').trim()),
  }))

// Tiene tutte le shell che corrono e solo le ultime finite.
const sfoltisci = (lista: Shell[]): Shell[] => {
  const finite = lista.filter(s => s.stato !== 'corre').slice(-FINITE_TENUTE)
  return lista.filter(s => s.stato === 'corre' || finite.includes(s))
}

const durata = (ms: number): string => {
  const s = Math.max(0, Math.round(ms / 1000))
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ${String(s % 60).padStart(2, '0')}s`
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`
}

const barra = (fatti: number, totale: number, larghezza: number): string => {
  const pieni = Math.round((fatti / totale) * larghezza)
  return '█'.repeat(pieni) + '░'.repeat(Math.max(0, larghezza - pieni))
}

const taglia = (testo: string, max: number): string =>
  testo.length <= max ? testo : testo.slice(0, Math.max(1, max - 1)) + '…'

export const register: Register = on => {
  // Claude lavora: all'inizio del turno e a ogni passo.
  on('turn.start', async ($, e, next) => {
    if (e.agentId === undefined) {
      await $.process.run(['/bin/sh', '-c', WIZ, 'wiz', '_lavora', await $.session.id()], { timeoutMs: 10000 })
        .catch(err => $.ui.log(`wiz: _lavora non riuscito: ${String(err)}`))
    }
    return next(e)
  })

  on('turn.step', async function* ($, e, next) {
    if (e.agentId === undefined) {
      await $.process.run(['/bin/sh', '-c', WIZ, 'wiz', '_lavora', await $.session.id()], { timeoutMs: 10000 })
        .catch(err => $.ui.log(`wiz: _lavora non riuscito: ${String(err)}`))
    }
    return yield* next(e)
  })

  // Un comando parte: dopo un permesso il passo nuovo arriva solo a comando finito, e fino ad allora
  // il Mac chiuso dormirebbe. tool.run scatta dopo il tuo sì; tool.call scatta prima della domanda,
  // quindi la notifica del permesso cancellerebbe il segnale. Solo Bash: un hook su ogni strumento
  // toglie a WebFetch e WebSearch il passaggio in background.
  on('tool.run', { tool: 'Bash' }, async ($, e, next) => {
    if (e.agentId === undefined) {
      await $.process.run(['/bin/sh', '-c', WIZ, 'wiz', '_lavora', await $.session.id()], { timeoutMs: 10000 })
        .catch(err => $.ui.log(`wiz: _lavora non riuscito: ${String(err)}`))
    }
    return next(e)
  })

  // Tocca alla persona: fine del turno (anche interrotto), una domanda o un permesso, la chiusura.
  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if (e.agentId === undefined) {
      await $.process.run(['/bin/sh', '-c', WIZ, 'wiz', '_tocca', await $.session.id()], { timeoutMs: 10000 })
        .catch(err => $.ui.log(`wiz: _tocca non riuscito: ${String(err)}`))
    }
    return r
  })

  on('classic.Notification', async ($, e, next) => {
    if (ASPETTA.includes(e.notification_type)) {
      await $.process.run(['/bin/sh', '-c', WIZ, 'wiz', '_tocca', await $.session.id()], { timeoutMs: 10000 })
        .catch(err => $.ui.log(`wiz: _tocca non riuscito: ${String(err)}`))
    }
    return next(e)
  })

  // Un subagente lavora anche dopo la fine del turno, se è in background: wiz lo conta a parte.
  on('classic.SubagentStart', async ($, e, next) => {
    await $.process.run(['/bin/sh', '-c', WIZ, 'wiz', '_agente', await $.session.id(), e.agent_id], { timeoutMs: 10000 })
      .catch(err => $.ui.log(`wiz: _agente non riuscito: ${String(err)}`))
    return next(e)
  })

  on('classic.SubagentStop', async ($, e, next) => {
    const r = await next(e)
    await $.process.run(['/bin/sh', '-c', WIZ, 'wiz', '_agente_fine', await $.session.id(), e.agent_id], { timeoutMs: 10000 })
      .catch(err => $.ui.log(`wiz: _agente_fine non riuscito: ${String(err)}`))
    return r
  })

  on('session.end', async ($, e, next) => {
    await $.process.run(['/bin/sh', '-c', WIZ, 'wiz', '_fine', await $.session.id()], { timeoutMs: 10000 })
      .catch(err => $.ui.log(`wiz: _fine non riuscito: ${String(err)}`))
    return next(e)
  })

  // --- Il pannello delle shell ---

  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'shell', description: 'Apre il pannello delle shell in background' })
    // Ogni due secondi rilegge la coda delle shell che corrono. Un giro alla volta.
    let occupato = false
    $.clock.every(2000, () => {
      if (occupato) return
      occupato = true
      void (async () => {
        const lista = await read($, shell)
        const correnti = lista.filter(s => s.stato === 'corre')
        if (correnti.length === 0) return
        const lette = new Map<string, ReturnType<typeof leggiCoda>>()
        for (const s of correnti) {
          // Il file non c'è ancora o è vuoto: si riprova al giro dopo.
          if (!(await $.fs.exists(s.file))) continue
          const info = await $.fs.stat(s.file)
          if (info.size === 0) continue
          const offset = Math.max(0, info.size - CODA)
          const testo = await $.fs.read(s.file, { offset, length: info.size - offset })
          lette.set(s.id, leggiCoda(testo))
        }
        if (lette.size > 0) {
          await update($, shell, l => l.map(s => {
            const c = lette.get(s.id)
            return c && s.stato === 'corre' ? { ...s, ultima: c.ultima, fatti: c.fatti, totale: c.totale } : s
          }))
        }
      })()
        .catch(err => $.ui.log(`wiz: lettura delle shell non riuscita: ${String(err)}`))
        .finally(() => { occupato = false })
    })
    return next(e)
  })

  on('command.run', { command: 'shell' }, async $ => {
    await $.ui.open({ id: PANNELLO, title: TITOLO })
    return { text: 'Pannello delle shell aperto.' }
  })

  // Una shell nasce: Bash in background risponde con l'ID e il file di output.
  on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
    const r = await next(e)
    if (e.agentId !== undefined || !('result' in r) || r.result === undefined || r.isError) return r
    const id = r.result.backgroundTaskId
    const file = fileOutput(r.text ?? '')
    if (id === undefined || file === undefined) return r
    const nuova: Shell = {
      id,
      titolo: e.description || e.command,
      file,
      inizio: await $.clock.now(),
      stato: 'corre',
      ultima: '',
    }
    await update($, shell, l => sfoltisci([...l.filter(s => s.id !== id), nuova]))
    // Aperto da solo, il pannello compare se il terminale è largo almeno 144 colonne; se no aspetta /shell.
    // Senza schermo (claude -p) non c'è dove aprirlo.
    if ((await $.session.surfaces()).length > 0) {
      void $.ui.open({ id: PANNELLO, title: TITOLO })
        .catch(err => $.ui.log(`wiz: pannello delle shell non aperto: ${String(err)}`))
    }
    return r
  })

  // Una shell fermata da Claude con TaskStop.
  on('tool.call', { tool: 'TaskStop' }, async ($, e, next) => {
    const r = await next(e)
    if ('result' in r && r.result !== undefined && !r.isError) {
      const id = r.result.task_id
      const ora = await $.clock.now()
      await update($, shell, l => sfoltisci(l.map(s => (s.id === id && s.stato === 'corre' ? { ...s, stato: 'fermata', fine: ora } : s))))
    }
    return r
  })

  // Una shell finisce: Claude Code lo dice con una notifica che entra come prompt.
  on('prompt.submit', async ($, e, next) => {
    const fini = notifiche(e.text)
    if (fini.length > 0) {
      const ora = await $.clock.now()
      await update($, shell, l => sfoltisci(l.map(s => {
        const f = fini.find(x => x.id === s.id)
        return f && s.stato === 'corre' ? { ...s, stato: f.stato, fine: ora } : s
      })))
    }
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANNELLO }, async ($, e) => {
    const { Box, Text } = $.ui.resolve(e)
    const lista = await read($, shell)
    const ora = await $.clock.now()
    const larghezza = Math.max(20, e.props.bodyColumns ?? 40)
    const correnti = lista.filter(s => s.stato === 'corre')
    const finite = lista.filter(s => s.stato !== 'corre').reverse()
    const ordinate = [...correnti, ...finite]

    return (
      <Box flexDirection="column">
        {ordinate.length === 0 && <Text dimColor>Nessuna shell in background.</Text>}
        {ordinate.map(s => {
          const corre = s.stato === 'corre'
          const tempo = durata((s.fine ?? ora) - s.inizio)
          const segno = corre ? '●' : s.stato === 'finita' ? '✓' : s.stato === 'fallita' ? '✗' : '■'
          const colore = corre ? 'success' : s.stato === 'fallita' ? 'error' : undefined
          const progresso = s.fatti !== undefined && s.totale !== undefined
          const etichetta = progresso ? (s.totale === 100 ? `${s.fatti}%` : `${s.fatti}/${s.totale}`) : ''
          return (
            <Box flexDirection="column" marginBottom={1}>
              <Text bold={corre} dimColor={!corre}>
                <Text color={colore}>{segno}</Text> {taglia(s.titolo, larghezza - tempo.length - 3)} <Text dimColor>{tempo}</Text>
              </Text>
              {progresso && (
                <Text dimColor={!corre}>
                  {'  '}{barra(s.fatti!, s.totale!, Math.max(5, larghezza - etichetta.length - 3))} {etichetta}
                </Text>
              )}
              <Text dimColor>{'  '}{taglia(s.ultima || (corre ? 'nessun output ancora' : 'nessun output'), larghezza - 2)}</Text>
            </Box>
          )
        })}
      </Box>
    )
  })
}
