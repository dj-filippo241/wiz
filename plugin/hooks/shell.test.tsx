import { expect, test } from 'claude-code/testing'

import { fileOutput, leggiCoda, notifiche } from './register'

const PANNELLO = {
  plugin: 'wiz',
  component: 'Pane',
  requestId: 'wiz-shell',
  props: {
    title: 'Shell',
    isFocused: false,
    bodyColumns: 50,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
} as const

const TESTO = 'Command running in background with ID: b1. Output is being written to: /tmp/x/tasks/b1.output. You will be notified when it completes'

test('legge ultima riga e progresso', () => {
  expect(leggiCoda('avvio\ngiro 3/10\nsto calcolando\n')).toEqual({ ultima: 'sto calcolando', fatti: 3, totale: 10 })
  expect(leggiCoda('scarico\r 10%\r 42%')).toEqual({ ultima: '42%', fatti: 42, totale: 100 })
  expect(leggiCoda('\x1b[32mpronto\x1b[0m\n')).toEqual({ ultima: 'pronto' })
  expect(leggiCoda('giro 4 di 12')).toEqual({ ultima: 'giro 4 di 12', fatti: 4, totale: 12 })
  expect(leggiCoda('data 2026/11 ok')).toEqual({ ultima: 'data 2026/11 ok' })
  expect(fileOutput(TESTO)).toBe('/tmp/x/tasks/b1.output')
  expect(notifiche('<task-notification><task-id>b1</task-id><status>failed</status></task-notification>'))
    .toEqual([{ id: 'b1', stato: 'fallita' }])
})

test('una shell in background compare nel pannello e si chiude con la notifica', async ($, on) => {
  on('command.register', () => ({ value: { command: 'shell' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.surfaces', () => ({ value: ['terminal'] }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
  on('tool.call', () => ({ result: { stdout: '', stderr: '', interrupted: false, backgroundTaskId: 'b1' }, text: TESTO }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('clock.now', () => ({ value: 1000 }))
  on('clock.every', () => ({ value: undefined }))

  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'python sim.py', description: 'Simulazione lunga', run_in_background: true })

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...PANNELLO, surface })
    expect((await ui.find({ type: 'Text', text: /Simulazione lunga/ }))?.text).toContain('●')
    await ui.unmount()
  }

  await $.prompt.submit({
    text: '<task-notification><task-id>b1</task-id><status>completed</status></task-notification>',
    wait: false,
    origin: { kind: 'task-notification' },
  })
  const ui = await $.ui.mount({ ...PANNELLO, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /Simulazione lunga/ }))?.text).toContain('✓')
  await ui.unmount()
})
