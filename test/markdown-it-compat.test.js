import assert from 'node:assert/strict'
import MarkdownIt from 'markdown-it'
import MarkdownItBrowser from 'markdown-it/browser'
import mditSemanticContainer from '../index.js'

const run = (name, fn) => {
  try {
    fn()
    console.log(`ok - ${name}`)
  } catch (error) {
    console.error(`not ok - ${name}`)
    throw error
  }
}

run('markdown-it 15 public parser classes are available from the package root', () => {
  const md = MarkdownIt()
  const publicClasses = [
    'Token',
    'Ruler',
    'Renderer',
    'ParserCore',
    'StateCore',
    'ParserBlock',
    'StateBlock',
    'ParserInline',
    'StateInline',
  ]

  for (let i = 0; i < publicClasses.length; i++) {
    assert.equal(typeof MarkdownIt[publicClasses[i]], 'function')
  }
  assert.equal(md.core.State, MarkdownIt.StateCore)
  assert.equal(md.block.State, MarkdownIt.StateBlock)
  assert.equal(md.inline.State, MarkdownIt.StateInline)
})

run('markdown-it 15 browser export activates the plugin', () => {
  const html = MarkdownItBrowser().use(mditSemanticContainer).render('Notice. Body.\n')
  assert.match(html, /^<section class="sc-notice" role="doc-notice">/)
  assert.match(html, /<p><span class="sc-notice-label">Notice/)
})

run('markdown-it 15 built-in presets keep semantic rule anchors usable', () => {
  for (const preset of ['default', 'commonmark', 'zero']) {
    const html = MarkdownIt(preset).use(mditSemanticContainer).render('Notice. Body.\n')
    assert.match(html, /^<section class="sc-notice" role="doc-notice">/, preset)
    assert.match(html, /<p><span class="sc-notice-label">Notice/, preset)
  }
})

run('semantic transforms preserve markdown-it 15 reference metadata and image alt children', () => {
  const md = MarkdownIt().use(mditSemanticContainer)
  const source = '---\n\n'
    + 'Notice. [link][target] ![alt `code`][image]\n\n'
    + '---\n\n'
    + '[target]: https://example.com\n'
    + '[image]: https://example.com/image.png\n'
  const tokens = md.parse(source, {})
  const inline = tokens.find((token) => token.type === 'inline')

  assert.ok(inline)
  for (let i = 0; i < tokens.length; i++) {
    assert.ok(tokens[i] instanceof MarkdownIt.Token)
  }
  for (let i = 0; i < inline.children.length; i++) {
    assert.ok(inline.children[i] instanceof MarkdownIt.Token)
  }

  const linkOpen = inline.children.find((token) => token.type === 'link_open')
  const image = inline.children.find((token) => token.type === 'image')
  assert.equal(linkOpen?.meta?.label, 'TARGET')
  assert.equal(image?.meta?.label, 'IMAGE')
  assert.equal(image?.content, 'alt `code`')
  assert.equal(image?.children?.length, 2)
  assert.equal(image?.children?.[0]?.type, 'text')
  assert.equal(image?.children?.[0]?.content, 'alt ')
  assert.equal(image?.children?.[1]?.type, 'code_inline')
  assert.equal(image?.children?.[1]?.content, 'code')
  assert.match(md.renderer.render(tokens, md.options, {}), /alt="alt code"/)
})

console.log('Passed markdown-it compatibility tests.')
