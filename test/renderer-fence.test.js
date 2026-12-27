import assert from 'node:assert/strict'
import MarkdownIt from 'markdown-it'
import figure from '@peaceroad/markdown-it-figure-with-p-caption'
import rendererFence from '@peaceroad/markdown-it-renderer-fence'
import semantic from '../index.js'

const options = { allowBracketJoint: true, githubTypeContainer: true, labelControl: true }
const listings = [
  'Code. Run {#cap .listing}',
  '~~~js {#source .demo title="Sample" start=7 em-lines=2}\na < b\n---\n\nlast\n~~~',
  'Terminal. Result {#result .response}',
  '~~~console {#output .log}\n$ pwd\n\n/work\n~~~',
].join('\n\n')

const examples = [
  ['--- {#box .panel}', '## Note: Title {#heading label=Memo}', 'Body {#body}', listings, '---'].join('\n\n'),
  ['*** {#box .panel}', '[Note] Body {#body label=Memo}', listings, '***'].join('\n\n'),
  '> [!NOTE]\n> Body {#body label=Memo}\n>\n> ' + listings.replaceAll('\n', '\n> ') + '\n>\n> After\n> {#box .panel}',
]

function checkPlacement(md, control, onPre) {
  // Compare with exactly the same caption and renderer stack outside a container.
  const expected = control.render(listings)
  assert.match(expected, /<figure class="f-pre-code">\n<figcaption id="cap" class="listing">/)
  assert.match(expected, /<figure class="f-pre-samp">\n<figcaption id="result" class="response">/)
  const blocks = [...expected.matchAll(/<pre([^>]*)><(code|samp)([^>]*)>/g)]
  assert.deepEqual(blocks.map(match => match[2]), ['code', 'samp'])
  for (const [, pre, tag, inner] of blocks) {
    const code = tag === 'code'
    const general = onPre ? pre : inner
    assert.ok(general.includes(code ? 'id="source"' : 'id="output"'))
    assert.match(general, code ? /class="[^"]*\bdemo\b/ : /class="[^"]*\blog\b/)
    assert.doesNotMatch(onPre ? inner : pre, / id=|\bdemo\b|\blog\b| title=/)
    assert.doesNotMatch(pre, /language-|data-pre-start|data-pre-emphasis/)
    assert.ok(inner.includes(code ? 'language-js' : 'language-console'))
    if (code) {
      assert.match(general, /title="Sample"/)
      assert.match(inner, /data-pre-start="7"/)
      assert.match(inner, /data-pre-emphasis="2"/)
    }
  }

  for (const example of examples) {
    const source = example + '\n\nNext {#next}'
    const env = {}
    const tokens = md.parse(source, env)
    const fences = tokens.filter(t => t.type === 'fence')
    assert.deepEqual(fences.map(t => [t.info, t.attrGet('id'), t.content]), [
      ['js', 'source', 'a < b\n---\n\nlast\n'],
      ['console', 'output', '$ pwd\n\n/work\n'],
    ])
    const snapshot = JSON.stringify(fences)
    const html = md.renderer.render(tokens, md.options, env)
    assert.equal(md.renderer.render(tokens, md.options, {}), html)
    assert.equal(JSON.stringify(fences), snapshot)
    assert.match(html, /^<section class="sc-note panel" id="box">\n/)
    assert.match(html, />Memo</)
    assert.match(html, /<p id="body">/)
    if (example.includes('#heading')) assert.match(html, /<h2 id="heading">/)
    assert.ok(html.includes(expected))
    assert.equal(html.match(/<figure /g)?.length, 2)
    assert.match(html, /<\/section>\n<p id="next">Next<\/p>\n$/)
    const ids = [...html.matchAll(/ id="([^"]+)"/g)].map(match => match[1])
    assert.equal(new Set(ids).size, ids.length)
  }
}

function checkNotes(md) {
  for (const [lang, label, tag] of [['js', 'Code', 'code'], ['samp', 'Terminal', 'samp']]) {
    const source = ['---', 'Note: title', label + '. Example {#cap}',
      '~~~' + lang + ' {#sample}\nx\n\ny\n~~~\n~~~notes\n1: explanation\n~~~', '---', 'Next'].join('\n\n')
    const env = {}
    const tokens = md.parse(source, env)
    assert.deepEqual(tokens.filter(t => t.type === 'fence').map(t => t.map), [[6, 14]])
    const html = md.renderer.render(tokens, md.options, env)
    assert.ok(html.includes('<figure class="f-pre-' + tag + '">\n<figcaption id="cap">'))
    assert.match(html, /<\/figcaption>\n<div class="pre-wrapper-line-notes"[^>]*><pre id="sample">/)
    assert.ok(html.includes('</' + tag + '></pre><ol class="pre-line-note-layer"'))
    assert.equal(html.match(/>explanation</g)?.length, 1)
    assert.match(html, /<\/ol><\/div>\n<\/figure>\n<\/section>\n<p>Next<\/p>\n$/)
  }
}

export function runRendererFenceIntegration(attrs) {
  for (const attrsFirst of [true, false]) {
    const make = (attrsOptions, rendererOptions, withContainer = true) => {
      const md = MarkdownIt()
      if (!attrsFirst && withContainer) md.use(semantic, options)
      if (attrsFirst) md.use(attrs, attrsOptions)
      md.use(rendererFence, rendererOptions).use(figure)
      if (!attrsFirst) md.use(attrs, attrsOptions)
      if (attrsFirst && withContainer) md.use(semantic, options)
      return md
    }
    // Give the two plugins opposite settings. The active renderer owns placement.
    for (const rendererOptions of [{}, { fenceAttrsOnPre: false }]) {
      const onPre = rendererOptions.fenceAttrsOnPre !== false
      const attrsOptions = { fenceAttrsOnPre: !onPre }
      const md = make(attrsOptions, rendererOptions)
      checkPlacement(md, make(attrsOptions, rendererOptions, false), onPre)
      if (onPre) checkNotes(md)
    }

    const filtered = make({ allowedAttributes: ['id'], leftDelimiter: '[[', rightDelimiter: ']]' }, {})
    const html = filtered.render('--- [[#box .panel]]\n\nNote: title [[label=Bad]]\n\n'
      + '~~~js {start=7} [[.discard]]\nx\n~~~\n\n---')
    assert.match(html, /^<section class="sc-note" id="box">/)
    assert.match(html, /<pre><code class="language-js">x\n<\/code><\/pre>\n<\/section>/)
    assert.doesNotMatch(html, /Bad|panel|discard|data-pre-start/)
  }

  const bare = MarkdownIt().use(semantic, options).use(rendererFence)
  const fence = '~~~js {#code .demo}\nNote: literal\n---\n~~~'
  assert.equal(bare.render(fence), '<pre class="demo" id="code"><code class="language-js">Note: literal\n---\n</code></pre>\n')
}
