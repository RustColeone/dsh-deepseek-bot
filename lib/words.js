// What the hub says itself, in the language of the person it says it to: errors, notices in a chat, approval cards.
// The code writes them in English; this turns each into the person's language at the edge (server.js for answers to
// the page, hub.js for what it puts in a chat). A sentence is matched whole, or by a pattern for one with names in it.
// Anything not listed stays English, which is also every language but these.
//
// The page's own words are static/i18n.js's.

export const LANGUAGES = ['en', 'zh']

/** A language as the hub speaks it: 'zh' for any Chinese, else 'en' (DSH's other languages: English, for now). */
export function languageOf (value) {
  const text = String(value ?? '').trim().toLowerCase()
  if (!text) return null
  return text.startsWith('zh') ? 'zh' : 'en'
}

const ZH = new Map(Object.entries({
  'That is not JSON.': '这不是 JSON。',
  'Send JSON.': '请发送 JSON。',
  'Too large.': '太大了。',
  'Sign in first.': '请先登录。',
  'Only the owner can do that.': '只有主人可以这样做。',
  'No such file.': '没有这个文件。',
  'No such picture.': '没有这张图片。',
  'Nothing here.': '这里什么也没有。',
  'That file is gone from the hub.': '这个文件已经不在集会上了。',
  'That file is gone.': '这个文件已经不在了。',
  'This computer is not joined to the hub.': '这台电脑没有加入集会。',
  'That ticket is wrong, spent or expired.': '这张凭证不对、已用过或已过期。',
  'Bad id.': '编号不对。',
  'No such account.': '没有这个账户。',
  'No such chat.': '没有这个聊天。',
  'No such computer.': '没有这台电脑。',
  'No such bot.': '没有这个小机器人。',
  'No such preset.': '没有这个预设。',
  'That pairing code is wrong, used or expired. Ask the hub for a new one.': '配对码不对、已用过或已过期。请在集会上取一个新的。',
  'The policy is ask, always or never.': '策略只能是：询问、总是允许或从不。',
  'There is an account with that name already.': '已经有同名的账户了。',
  'This hub already has its owner. Sign in instead.': '这个集会已经有主人了，请直接登录。',
  'Too many tries. Wait a while.': '尝试次数太多，请稍等一会儿。',
  'Too many wrong tries. Wait a while and try again.': '错误次数太多，请稍等一会儿再试。',
  'Too many wrong tries. Wait a while.': '错误次数太多，请稍等一会儿。',
  'Wrong name or password.': '用户名或密码错误。',
  'Your current password is wrong.': '当前密码不对。',
  'the computer restarted and no longer knows this job': '这台电脑重启过，已经不记得这项任务了',
  'A bot\'s name is 1 to 32 letters, digits, spaces, dots or dashes.': '小机器人的名字是 1 到 32 个字母、数字、空格、点或横线。',
  'The line about it is at most 200 characters.': '简介最多 200 个字符。',
  'The personality is at most 8000 characters.': '性格设定最多 8000 个字符。',
  'Pick a model from the list, or DSH\'s default.': '请从列表中选一个模型，或用 DSH 的默认模型。',
  'That picture is not a file on this hub.': '这张图片不是这个集会上的文件。',
  'A bot is for everyone on the hub, or only for the owner.': '小机器人要么给集会上的每个人用，要么只给主人用。',
  'A bot\'s picture is a PNG, JPEG, GIF, WebP or AVIF image.': '小机器人的头像必须是 PNG、JPEG、GIF、WebP 或 AVIF 图片。',
  'First chat': '第一个聊天',
  'Something went wrong.': '出错了。',
  'A note needs its text.': '笔记不能是空的。',
  // the presets a new bot's personality starts from (presets.js)
  'Assistant': '助手',
  'Helpful with anything, short answers': '什么都能帮，回答简短',
  'Coder': '程序员',
  'Programming help, careful and exact': '编程帮手，仔细准确',
  'Study buddy': '学习伙伴',
  'Explains step by step, quizzes you': '一步步讲解，还会考考你',
  'Video helper': '视频助手',
  'Converts, upscales and fixes media on your computers': '在你的电脑上转换、放大和修复音视频',
  'Translator': '翻译',
  'Translates naturally, keeps the tone': '翻译自然，保留语气',
  'Blank': '空白',
  'Write the personality yourself': '自己写性格设定',
}))

/** Sentences with names in them: [pattern, the Chinese with $1, $2…]. */
const ZH_PATTERNS = [
  [/^(.+) stopped\.$/s, '$1 停下了。'],
  [/^⚠️ (.+?) couldn't answer: (.+)$/s, '⚠️ $1 没能回答：$2'],
  [/^May (.+?) use (.+?) on (.+)\?$/s, '允许 $1 在 $3 上使用 $2 吗？'],
  [/^May the agent on (.+?) use (.+)\?$/s, '允许 $1 上的 AI 代理使用 $2 吗？'],
  [/^May (.+?) use (.+)\?$/s, '允许 $1 使用 $2 吗？'],
  [/^Always allow on (.+)$/s, '在 $1 上总是允许'],
  [/^Run on (.+)\?$/s, '在 $1 上运行？'],
  [/^Send a file to (.+)\?$/s, '把文件发到 $1？'],
  [/^Bring a file from (.+)\?$/s, '从 $1 取回文件？'],
  [/^Hand a task to (.+)\?$/s, '把任务交给 $1？'],
  [/^(.+) is offline\.$/s, '$1 离线了。'],
  [/^(.+) went offline$/s, '$1 离线了'],
  [/^(.+) is offline: its bots can be changed while it is on\.$/s, '$1 离线了：它开着的时候才能修改它上面的小机器人。'],
  [/^(.+) is offline, and (.+) lives there$/s, '$1 离线了，而 $2 住在那里'],
  [/^(.+)'s computer is no longer joined to the hub$/s, '$1 所在的电脑已经不在集会里了'],
  [/^(.+) lives on the owner's computer$/s, '$1 住在主人的电脑上'],
  [/^couldn't copy (.+?) to (.+?): (.+)$/s, '没能把 $1 复制到 $2：$3'],
  [/^A computer is already called (.+)\.$/s, '已经有一台电脑叫 $1 了。'],
  [/^No account is called (.+)\.$/s, '没有叫 $1 的账户。'],
  [/^Refused \((.+)\)\.$/s, '被拒绝了（$1）。'],
  [/^There is already a bot called (.+)\.$/s, '已经有一个叫 $1 的小机器人了。'],
  [/^(.+) is set in the hub's config: change it there\.$/s, '$1 是在集会的配置里设的：请在那里修改。'],
  [/^(.+) is set in the hub's config: remove it there\.$/s, '$1 是在集会的配置里设的：请在那里删除。'],
  [/^You have no note (.+) about (.+)\.$/s, '你没有关于 $2 的笔记 $1。'],
]

/** A sentence of the hub's in `language` ('en' or 'zh'; anything else: as written). */
export function say (text, language) {
  if (language !== 'zh' || typeof text !== 'string' || !text) return text
  const whole = ZH.get(text)
  if (whole) return whole
  for (const [pattern, replacement] of ZH_PATTERNS) if (pattern.test(text)) return text.replace(pattern, replacement)
  return text
}
