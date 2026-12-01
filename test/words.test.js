// The hub's own sentences in the person's language (lib/words.js).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { languageOf, say } from '../lib/words.js'

test('a language as the hub speaks it: any Chinese is zh, anything else English', () => {
  assert.equal(languageOf('zh-CN'), 'zh')
  assert.equal(languageOf('zh-Hant-TW'), 'zh')
  assert.equal(languageOf('ja'), 'en')
  assert.equal(languageOf(''), null)
  assert.equal(languageOf(null), null)
})

test('a sentence whole, or by its pattern with the names kept', () => {
  assert.equal(say('Wrong name or password.', 'zh'), '用户名或密码错误。')
  assert.equal(say('Wrong name or password.', 'en'), 'Wrong name or password.')
  assert.equal(say('May Mochi use computer_run?', 'zh'), '允许 Mochi 使用 computer_run 吗？')
  assert.equal(say('May the agent on ROG use pwsh?', 'zh'), '允许 ROG 上的 AI 代理使用 pwsh 吗？')
  assert.equal(say('May ROG use pwsh on Test PC?', 'zh'), '允许 ROG 在 Test PC 上使用 pwsh 吗？')
  assert.equal(say('⚠️ Echo couldn\'t answer: the model call failed', 'zh'), '⚠️ Echo 没能回答：the model call failed')
  assert.equal(say('Something new the table has not heard of.', 'zh'), 'Something new the table has not heard of.')
})
