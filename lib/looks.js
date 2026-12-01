// How models and bots look, from dsh-llm-roster when it is installed: its `agentAppearance` service says who a model
// is (a character, at a tier: her name and her face and card pictures, in the art pack in use). Without the roster,
// nothing here has a look and the page keeps its initials. Nothing has to tell the roster anything.
//
// The pictures are the roster's files; the page gets them from the hub (`api/looks/<id>`), and only those the roster
// named are served. A look is the same for everyone, so any signed-in page may see it.
import crypto from 'node:crypto'

const pictureId = file => crypto.createHash('sha256').update(String(file)).digest('hex').slice(0, 24)

/**
 * @param service () => the roster's agentAppearance service, or nothing (it may come and go as DSH runs)
 * @param log (event, fields)
 */
export function looks (service, log = () => {}) {
  const files = new Map() // picture id -> the roster's file
  const listeners = new Set()
  let heard = null // the roster instance we listen to (it may load after the hub, or again)
  const roster = () => {
    let found = null
    try { found = service?.() } catch { found = null }
    if (!found || typeof found.of !== 'function' || (found.version ?? 1) < 1) return null
    if (heard !== found) {
      heard = found
      try { found.subscribe?.(() => { for (const listener of [...listeners]) listener() }) } catch { /* no news, then */ }
    }
    return found
  }
  /** A picture of the roster's, as the page asks for it. */
  const address = (file, stamp) => {
    if (!file) return null
    const id = pictureId(file)
    files.set(id, file)
    return `api/looks/${id}${stamp ? `?v=${encodeURIComponent(stamp)}` : ''}`
  }

  return {
    get available () { return Boolean(roster()) },

    /** Who a model is: { character, name, names, tier, tierName, tierNames, rarity, face, art } (pictures as
     * addresses), or null. `facts`: { provider, model } (and preset, runtime). */
    of (facts) {
      const found = roster()
      if (!found || !facts?.model) return null
      let look = null
      try { look = found.of(facts) } catch (error) { log('look_failed', { error: String(error?.message || error) }) }
      if (!look) return null
      return {
        character: look.character, name: look.name ?? look.character, names: look.names ?? {},
        tier: look.tier, tierName: look.tierName ?? null, tierNames: look.tierNames ?? {}, rarity: look.rarity ?? null,
        face: address(look.face, look.stamp), art: address(look.art, look.stamp),
      }
    },

    /** A picture's file and type, for `api/looks/<id>`: only one the roster named. */
    picture (id) {
      const file = files.get(String(id))
      const found = roster()
      if (!file || !found) return null
      try { return found.picture(file) ?? null } catch { return null }
    },

    /** Be told when looks may have changed (another art pack, a picture chosen): returns the way to stop. */
    subscribe (listener) {
      listeners.add(listener)
      roster()
      return () => listeners.delete(listener)
    },
  }
}
