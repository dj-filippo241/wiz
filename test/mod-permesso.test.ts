// Segue l'ordine del motore: tool.call, richiesta di permesso, tool.run, comando.
import { expect, mock, test } from 'bun:test'

mock.module('claude-code', () => ({ atom: () => ({}), read: async () => [], update: async () => {} }))
const jsx = () => ({ jsx: () => null, jsxs: () => null, jsxDEV: () => null, Fragment: 'f' })
mock.module('react/jsx-runtime', jsx)
mock.module('react/jsx-dev-runtime', jsx)
const { register } = await import(process.env.MOD ?? '../plugin/hooks/register.tsx')

type Hook = ($: unknown, e: any, next: (e: any) => Promise<any>) => Promise<any>
const hooks: { evento: string; tool?: string; hook: Hook }[] = []
register((evento: string, a: any, b?: any) => {
  hooks.push(typeof a === 'function' ? { evento, hook: a } : { evento, tool: a.tool, hook: b })
})

const segnali: string[] = []
const $ = {
  process: { run: async (argv: string[]) => { segnali.push(argv[4]!); return { exitCode: 0 } } },
  session: { id: async () => 'S' },
  ui: { log: () => {} },
}
const lancia = (evento: string, e: any, fondo: () => Promise<any>) =>
  hooks.filter(h => h.evento === evento && (h.tool === undefined || h.tool === e.tool))
    .reduceRight<(e: any) => Promise<any>>((next, h) => e => h.hook($, e, next), fondo)(e)

const comando = async (agentId?: string) => {
  segnali.length = 0
  let durante: string | undefined
  const e = { tool: 'Bash', command: 'sleep 3600', agentId }
  await lancia('tool.call', e, async () => {
    await lancia('classic.Notification', { notification_type: 'permission_prompt' }, async () => ({}))
    return lancia('tool.run', e, async () => { durante = segnali.at(-1); return { result: {}, text: '' } })
  })
  return durante
}

test('dopo il permesso, il comando in corso conta come lavoro', async () => {
  expect(await comando()).toBe('_lavora')
})

test('il comando di un subagente non segna la sessione principale', async () => {
  expect(await comando('a1')).toBe('_tocca')
})
