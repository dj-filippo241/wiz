// Una shell che Claude ha lanciato in background (Bash con run_in_background).
export type Shell = {
  id: string
  // Cosa fa, nelle parole di Claude (la description del comando), o il comando stesso.
  titolo: string
  file: string
  inizio: number
  // 'corre' finché arriva la notifica di fine; poi 'finita', 'fallita' o 'fermata'.
  stato: 'corre' | 'finita' | 'fallita' | 'fermata'
  fine?: number
  ultima: string
  // Il progresso letto nell'output, come «giro 3/10» o «42%».
  fatti?: number
  totale?: number
}

declare module 'claude-code' {
  interface PluginState {
    wiz: { shell: Shaped<Shell[]> }
  }
}
