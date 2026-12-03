export interface FirewallStatus {
  supported: boolean
  rulePresent: boolean
  exePath: string
  autoPrompted: boolean
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeFirewallStatus(raw: any): FirewallStatus {
  const value = raw ?? {}
  return {
    supported: Boolean(value.supported),
    rulePresent: Boolean(value.rulePresent),
    exePath: typeof value.exePath === 'string' ? value.exePath : '',
    autoPrompted: Boolean(value.autoPrompted)
  }
}
