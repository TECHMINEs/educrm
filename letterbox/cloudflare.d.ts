/** The little of Cloudflare's own types that worker.ts uses, so that it is checked together with everything else. */
declare module 'cloudflare:workers' {
  export abstract class DurableObject<Env> {
    protected ctx: DurableObjectState
    protected env: Env
    constructor(ctx: DurableObjectState, env: Env)
  }
}
interface DurableObjectState {
  storage: {
    sql: { exec<T = Record<string, unknown>>(query: string, ...values: unknown[]): { toArray(): T[] } }
    getAlarm(): Promise<number | null>
    setAlarm(at: number): Promise<void>
  }
}
interface DurableObjectNamespace<T> {
  idFromName(name: string): unknown
  get(id: unknown): T
}
