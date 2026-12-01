// What a bot remembers is its DSH session with a person: one session for all their chats with it, their own chat and
// every group it is in with them (hub.js). That session is not the chats as the page shows them: a group's lines reach
// it only when it is its turn there, and DSH compacts it as it grows. The chats themselves are kept word for word in
// hub.db, so these tools let a bot look back at them: search its chats with this person, and read a stretch of one.
//
// A bot sees only the chats of the person it is talking with that it is in: never another account's, never a chat it
// is not a member of. Same shape as tools.js's tools (name, description, JSON-Schema parameters, run).

const SEARCH_LIMIT = 20
const READ_LIMIT = 30
const MAX_READ = 60
const LINE_CHARS = 1500
const AROUND = 160

const when = at => new Date(at * 1000).toISOString().replace(/\.\d+Z$/, 'Z')
const whoSaid = item => item.kind === 'user' ? (item.sender || 'someone') : (item.speaker || 'a bot')

/** The chats `bot` is in with `user`, and what the bot calls each. */
export function chatsOf (store, { user, bot }) {
  return store.chats(user.id).filter(chat => !chat.bots || chat.bots.includes(bot)).map(chat => ({
    chat, name: chat.bots?.length === 1 ? `your own chat with ${user.name}` : `the group chat "${chat.title}"`,
  }))
}

/** A line of a chat as a bot reads it. */
function line (item, characters = LINE_CHARS) {
  const text = item.kind === 'file' ? `(posted the file ${item.text})` : String(item.text)
  return { id: item.id, when: when(item.at), who: whoSaid(item), text: text.length > characters ? `${text.slice(0, characters)}…` : text }
}

/** The tools for one bot in a turn with one person. */
export function chatTools (hub, { user, bot } = {}) {
  const store = hub?.store
  const mine = () => chatsOf(store, { user, bot })
  /** A chat of the bot's by id, or by its title. */
  const pick = given => {
    const wanted = String(given ?? '').trim().toLowerCase()
    const chats = mine()
    const found = chats.find(item => item.chat.id === given) ||
      chats.find(item => item.chat.title.toLowerCase() === wanted || item.name.toLowerCase() === wanted)
    if (!found) {
      throw new Error(`You are in no chat "${given}" with ${user?.name}. Your chats with them: ` +
        chats.map(item => `${item.name} (${item.chat.id})`).join(', '))
    }
    return found
  }
  return [
    {
      name: 'chat_search',
      description: 'Search what was said in your chats with the person you are talking with (your own chat with them and ' +
        'the group chats you are both in), word for word as the chat page keeps it. Use it when they mention something ' +
        'you do not have in front of you: from another chat, from long ago, or said in a group while you were not ' +
        'asked. Returns the newest matches with the chat and the message id; chat_read shows the lines around one.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Words to find, as they would have been written' },
          chat: { type: 'string', description: 'Only this chat: its id or title (leave out for all of them)' },
        },
        required: ['query'],
      },
      run: async ({ query, chat }) => {
        const text = String(query ?? '').trim()
        if (!text) throw new Error('Say what to search for.')
        const chats = chat ? [pick(chat)] : mine()
        const names = new Map(chats.map(item => [item.chat.id, item]))
        const found = store.search([...names.keys()], text, SEARCH_LIMIT).map(item => {
          const at = item.text.toLowerCase().indexOf(text.toLowerCase())
          const start = Math.max(0, at - AROUND)
          const snippet = (start ? '…' : '') + item.text.slice(start, at + text.length + AROUND) +
            (at + text.length + AROUND < item.text.length ? '…' : '')
          return { chat: names.get(item.conversation).name, chat_id: item.conversation, ...line({ ...item, text: snippet }) }
        })
        return found.length ? { found } : { found: [], note: `Nothing in your chats with ${user.name} says "${text}".` }
      },
    },
    {
      name: 'chat_read',
      description: 'Read a stretch of one of your chats with the person you are talking with, as the chat page shows ' +
        'it: around a message (an id from chat_search), or its latest lines.',
      parameters: {
        type: 'object',
        properties: {
          chat: { type: 'string', description: 'The chat: its id or title' },
          around: { type: 'number', description: 'A message id to read around (leave out for the latest lines)' },
          limit: { type: 'number', description: `How many lines (${READ_LIMIT} by default, at most ${MAX_READ})` },
        },
        required: ['chat'],
      },
      run: async ({ chat, around, limit }) => {
        const found = pick(chat)
        const count = Math.max(1, Math.min(MAX_READ, Math.floor(Number(limit) || READ_LIMIT)))
        const id = around == null || around === '' ? null : Math.floor(Number(around))
        const lines = store.around(found.chat.id, Number.isFinite(id) ? id : null, count)
          .filter(item => ['user', 'text', 'file'].includes(item.kind)).map(item => line(item))
        return { chat: found.name, chat_id: found.chat.id, lines }
      },
    },
  ]
}

/** What a bot is told about its chats, wherever it runs (the hub, or a computer of its own). */
export const CHATS_PERSONA = 'You talk with each person in several chats: your own chat with them, and group chats with ' +
  'them and other bots. To you it is one conversation per person, so you know in one chat what you heard in another. A ' +
  'message from a group says which group it is in, and one in your own chat says so when the one before was elsewhere: ' +
  'answer for the chat the message comes from, and bring up what was said in another chat only when it helps them. In ' +
  'a group you hear what was said there only when it is your turn. To look back at any of these chats word for word ' +
  '(something from long ago, or said in a group while you were not asked), use chat_search and chat_read.'

/** The tools' shapes alone, for a DSH agent's setup (each turn runs them through the hub). */
export const CHAT_TOOL_DEFINITIONS = chatTools(null).map(({ name, description, parameters }) => ({ name, description, parameters }))
