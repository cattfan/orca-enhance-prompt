// testing.ts: the panel for tests. Its state, actions and wiring (state.ts, actions.ts, view.ts,
// setup.ts) run on Orca's panel runtime with nothing drawn: a test calls the actions and reads the
// atoms, which is the code the web panel (web/src) runs under its buttons. Orca never loads this file.
import { after } from 'node:test'
import { mount, type MockHost, type MountOptions, type TestPanel } from 'orca/testing'
import { closePanel, wirePanel } from './setup.ts'

/**
 * A refused request as the real Orca hands it to a panel: the thrown error's code and text, and no
 * other field of it (AGENTS.md). The test host passes on the error a handler threw as it is, fields
 * and all, so a handler that forgot `hostError` (its message a field, not inside the text) would
 * look right in every panel test and show its English sentence to everyone else.
 */
function asOrcaHandsIt(error: unknown): unknown {
  if (!(error instanceof Error)) return error
  const code = (error as { code?: unknown }).code
  return Object.assign(new Error(error.message), typeof code === 'string' ? { code } : {})
}

const handed = new WeakSet<object>()
/**
 * Puts that between the panel and the test host. The kit has no public place for it: a panel's
 * calls reach the host through its `bridge.call`, which is wrapped here, once for each host. Should
 * a later kit lose that name, nothing is wrapped, and the test of this in
 * src/history-send.test.tsx fails and says so.
 */
function handRefusalsAsOrca(host: MockHost): void {
  const bridge = (host as unknown as { bridge?: { call?: (method: string, params: unknown) => Promise<unknown> } }).bridge
  if (!bridge || typeof bridge.call !== 'function' || handed.has(bridge)) return
  const call = bridge.call.bind(bridge)
  try {
    bridge.call = (method, params) => {
      const answer = call(method, params)
      if (method !== 'plugin.request') return answer
      return answer.catch((error: unknown) => {
        throw asOrcaHandsIt(error)
      })
    }
    handed.add(bridge)
  } catch {
    // Not ours to change in this kit: see above.
  }
}

/**
 * Starts the panel on `host` the way the web panel starts, and waits for its first requests
 * (models, terminals, rules, settings). `unmount()` closes it, as closing the panel does. A request
 * the host refuses reaches the panel as it does in Orca: its code and its text only.
 */
export async function mountPanel(host: MockHost, options: Omit<MountOptions, 'host'> = {}): Promise<TestPanel> {
  handRefusalsAsOrca(host)
  const view = await mount(
    {
      setup: () => {
        const stop = wirePanel()
        return () => {
          closePanel()
          stop()
        }
      },
      default: () => null
    },
    { host, ...options }
  )
  // A test that fails before it closes its panel would leave a run's clock going, and the suite would
  // wait for it until it is stopped from outside instead of saying what failed.
  after(() => view.unmount())
  await view.settled()
  return view
}
