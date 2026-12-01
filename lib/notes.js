// A bot's notes about a person: what it should keep however long their chats get. Its session with them (hub.js) is
// compacted as it grows, and a summary loses details; notes are not part of it. They are kept here on the hub, per bot
// and person, for a bot on the hub and one living on a computer alike, and they are in the bot's system prompt on
// every model call (the `dsh_hub_notes` prompt variable: plugin/brain.js, plugin/node-brain.js), which no compaction
// reaches. The bot writes them itself (note_write, note_remove); the person can read and change them on the page.

export const NOTES_VARIABLE = 'dsh_hub_notes'
export const MAX_NOTES = 100
export const NOTE_CHARS = 500
const PROMPT_CHARS = 8000

/** The notes as the bot's system prompt has them. `list`: [{ id, text }]; `person`: whose they are. */
export function notesText (person, list = []) {
  const who = person || 'this person'
  if (!list.length) {
    return `You have no notes about ${who} yet. Your chats with them are summarized as they grow, and a summary loses ` +
      'details: when they tell you something worth keeping (a fact about them, a preference, a plan with its date, a ' +
      'promise you made), write it down with note_write. Notes stay with you in all your chats with them.'
  }
  const lines = []
  let total = 0
  for (const note of [...list].reverse()) { // the newest first, when there is too much
    total += note.text.length + 10
    if (total > PROMPT_CHARS) break
    lines.unshift(`- [${note.id}] ${note.text}`)
  }
  return `Your notes about ${who}, kept across all your chats with them however long they get (note_write adds one, or ` +
    'rewrites one by its id; note_remove drops one that is no longer true). Keep them short and current, and write ' +
    `down what is worth keeping as it comes up:\n${lines.join('\n')}`
}

/** A persona as a prompt's text: DSH reads {{name}} as a prompt variable, which a personality never means. */
export const literal = text => String(text).replace(/\{\{/g, '{ {').replace(/\}\}/g, '} }')

/**
 * The notes tools for one bot in a turn with one person. `changed(list)` hears every change (the page shows them).
 * Same shape as tools.js's tools (name, description, JSON-Schema parameters, run).
 */
export function noteTools (hub, { user, bot, changed = () => {} } = {}) {
  const store = hub?.store
  const list = () => store.notes(bot, user.id).map(({ id, text }) => ({ id, text }))
  const done = () => { const notes = list(); changed(notes); return { notes } }
  const clean = text => {
    const said = String(text ?? '').split(/\s+/).join(' ').trim()
    if (!said) throw new Error('A note needs its text.')
    if (said.length > NOTE_CHARS) throw new Error(`A note is at most ${NOTE_CHARS} characters: keep it to one thing.`)
    return said
  }
  return [
    {
      name: 'note_write',
      description: 'Write down something to keep about the person you are talking with: a fact about them, a ' +
        'preference, a plan with its date, a promise you made. Your notes are in front of you in every chat with them, ' +
        'however long the chats get. With an id, rewrites that note instead (when it changed). Returns all your notes ' +
        'about them.',
      parameters: {
        type: 'object',
        properties: {
          text: { type: 'string', description: `The note: one thing, in a sentence (at most ${NOTE_CHARS} characters)` },
          id: { type: 'number', description: 'A note to rewrite, by its id (leave out for a new note)' },
        },
        required: ['text'],
      },
      run: async ({ text, id }) => {
        const said = clean(text)
        if (id != null && id !== '') {
          if (!store.setNote(Math.floor(Number(id)), bot, user.id, said)) throw new Error(`You have no note ${id} about ${user.name}.`)
        } else {
          if (list().length >= MAX_NOTES) throw new Error(`You keep at most ${MAX_NOTES} notes about someone: rewrite or remove one first.`)
          store.addNote(bot, user.id, said)
        }
        return done()
      },
    },
    {
      name: 'note_remove',
      description: 'Drop one of your notes about the person you are talking with, by its id: when it is no longer true ' +
        'or they ask you to forget it. Returns the notes left.',
      parameters: {
        type: 'object',
        properties: { id: { type: 'number', description: 'The note\'s id' } },
        required: ['id'],
      },
      run: async ({ id }) => {
        if (!store.removeNote(Math.floor(Number(id)), bot, user.id)) throw new Error(`You have no note ${id} about ${user.name}.`)
        return done()
      },
    },
  ]
}

/** The tools' shapes alone, for a DSH agent's setup (each turn runs them through the hub). */
export const NOTE_TOOL_DEFINITIONS = noteTools(null).map(({ name, description, parameters }) => ({ name, description, parameters }))
