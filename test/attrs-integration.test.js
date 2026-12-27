import assert from 'node:assert/strict'
import MarkdownIt from 'markdown-it'
import cjk from '@peaceroad/markdown-it-cjk-breaks-mod'
import figure from '@peaceroad/markdown-it-figure-with-p-caption'
import footnote from '@peaceroad/markdown-it-footnote-here'
import strong from '@peaceroad/markdown-it-strong-ja'
import semantic from '../index.js'

const options = {
  allowBracketJoint: true,
  githubTypeContainer: true,
  githubTypeInlineLabel: true,
  githubTypeInlineLabelHeadingMixin: true,
  labelControl: true,
}

const stackSource = [
  '---', '## Note: Head {#h .hd label=New}',
  '本文**「強調」**です\n続き  \n末尾[^1] {#body}',
  '![Cat](a.png)', 'Figure. Cat {#fig}',
  'Table. Data', '| A | B |\n|---|---|\n| 1 | 2 |',
  'Code. Example', '~~~js {#code .demo}\nhi\n~~~',
  '---', 'Next', '[^1]: Footnote.',
].join('\n\n')

function checkStack(md, control) {
  const html = md.render(stackSource)
  const baseline = control.render(stackSource)
  assert.match(html, /^<section class="sc-note">\n<h2 id="h" class="hd"><span class="sc-note-label">New/)
  assert.match(html, /<p id="body">本文<strong>「強調」<\/strong>です続き<br>\n末尾<a href="#fn1" id="fn-ref1"/)
  assert.match(html, /<\/section>\n<p>Next<\/p>\n<aside id="fn1"/)
  assert.match(html, /href="#fn-ref1" class="fn-backlink".*Footnote\./)
  assert.equal(html.match(/<figure /g)?.length, 3)
  assert.equal(html.match(/<figcaption[ >]/g)?.length, 3)
  assert.match(html, /<img src="a.png" alt="Cat">\n<figcaption id="fig">/)
  assert.match(html, /<figure class="f-table">\n<figcaption>.* Data<\/figcaption>\n<table>/)
  assert.match(html, /<figure class="f-pre-code">\n<figcaption>.* Example<\/figcaption>\n<pre/)
  assert.match(html, /<pre[^>]*><code[^>]*>hi\n<\/code><\/pre>/)
  assert.equal(html.match(/id="code"/g)?.length, 1)
  // Compare the actual fence owner and all other body markup with this host.
  assert.equal(html.slice(html.indexOf('<p id="body">')), baseline.slice(baseline.indexOf('<p id="body">')).replace('\n<hr>\n', '\n</section>\n'))
}

function checkFigures(attrs, semanticFirst) {
  const make = (settings = {}) => {
    const md = MarkdownIt()
    const notes = { notes: { enabled: true } }
    return semanticFirst
      ? md.use(semantic, options).use(figure, notes).use(footnote).use(attrs, settings)
      : md.use(attrs, settings).use(footnote).use(figure, notes).use(semantic, options)
  }
  const md = make()
  const source = [
    '--- {#box .panel}', '## Note: Title {#heading}', '![Cat](a.png){#photo .zoom} {#frame .wide}',
    'Figure. Cat {#cap .label}', '---', 'Next {#next}',
  ].join('\n\n')
  const html = md.render(source)
  assert.match(html, /^<section class="sc-note panel" id="box">\n<h2 id="heading">/)
  assert.ok(html.includes('<figure class="f-img wide" id="frame">\n'
    + '<img src="a.png" alt="Cat" id="photo" class="zoom">\n<figcaption id="cap" class="label">'))
  assert.ok(html.endsWith('</figure>\n</section>\n<p id="next">Next</p>\n'))

  const filtered = make({ allowedAttributes: ['id'] })
  assert.equal(filtered.render(source), md.render(source.replace(/ \.(panel|zoom|wide|label)/g, '')))
  const leftover = filtered.render(source.replace('{#photo .zoom} {#frame .wide}', ' {.denied} {#frame}'))
  assert.ok(leftover.includes('<p id="frame"><img src="a.png" alt="Cat"> {.denied}</p>'))
  assert.doesNotMatch(leftover, /<figure |class="[^"]*denied/)
  const custom = make({ leftDelimiter: '[[', rightDelimiter: ']]' })
  const converted = source.replaceAll('{', '[[').replaceAll('}', ']]')
  assert.equal(custom.render(converted), html)
  assert.ok(custom.render(converted.replace('[[#photo .zoom]]', '{#photo .zoom}'))
    .includes('<p id="frame" class="wide"><img src="a.png" alt="Cat">{#photo .zoom}</p>'))

  // Only the two ordinary cell references have backlinks. The document
  // footnote is independent of the local notes and outside the alert.
  const table = [
    '> [!NOTE]', '> Text[^1]', '>', '> Table. Data', '>', '> | A | B |', '> |---|---|',
    '> | [link[^tn-1]](/url) | ![cat[^tn-1]](cat.png) |', '> | A[^tn-1] | B[^tn-1] |',
    '>', '> [^tn-1]: Source.', '', 'Next', '', '[^1]: Footnote.',
  ].join('\n')
  const result = md.render(table)
  assert.ok(result.includes('<a href="/url">link[^tn-1]</a>'))
  assert.ok(result.includes('<img src="cat.png" alt="cat[^tn-1]">'))
  const refs = [...result.matchAll(/id="([^"]+)" class="f-local-note-ref"/g)].map(m => m[1])
  assert.equal(refs.length, 2)
  assert.equal(new Set(refs).size, 2)
  assert.deepEqual([...result.matchAll(/href="#([^"]+)" class="f-local-note-backlink"/g)].map(m => m[1]), refs)
  assert.ok(result.includes('</aside>\n</figure>\n</section>\n<p>Next</p>\n<aside id="fn1"'))
  assert.match(result, /href="#fn-ref1" class="fn-backlink".*Footnote\./)
}

function checkBoundaries(md) {
  const nested = md.render('---\n\nNote: outer\n\n> ---\n>\n> Tip: inner\n>\n> ---\n\nMore\n\n---\n\nNext')
  assert.match(nested, /^<section class="sc-note">[^]*<blockquote>\n<aside class="sc-tip"[^]*<\/aside>\n<\/blockquote>\n<p>More<\/p>\n<\/section>\n<p>Next<\/p>\n$/)
  assert.doesNotMatch(nested, /<hr>/)
  const crossing = md.render('---\n\nNote: outer\n\n***\n\nTip: sub\n\n---\n\nafter\n\n***')
  assert.match(crossing, /<hr>\n<p>Tip: sub<\/p>\n<\/section>\n<p>after<\/p>\n<hr>/)
  const continued = md.render('---\n\nNote: x\n\n***\n\nTip: y\n\n***\n\n---\n\nTip: z\n\n---')
  assert.match(continued, /<\/aside>\n<\/section>\n<aside class="sc-tip"/)
  assert.doesNotMatch(continued, /<hr>/)
  const later = md.render('> [!NOTE]\n>\n> body\n>\n> ## Later {label=LaterLabel}')
  assert.match(later, /<p><strong class="sc-note-label">.*NOTE.*<\/strong><\/p>\n<p>body<\/p>\n<h2 label="LaterLabel">Later<\/h2>/)
  const child = md.render('> [!NOTE]\n>\n> > [!TIP]\n> > ## Child {label=Nested}')
  assert.match(child, /<p><strong class="sc-note-label">.*NOTE.*<\/strong><\/p>\n<aside class="sc-tip"[^]*<h2><strong class="sc-tip-label">Nested<\/strong> Child<\/h2>/)
  assert.match(md.render('[Note] text **[Note]** more'), / text <strong>\[Note\]<\/strong> more/)
  assert.equal(md.render('[Note] text\n\n[Note]: /ref'), '<p><a href="/ref">Note</a> text</p>\n')
  assert.equal(md.render('> [!NOTE]\n> Body\n\n[!NOTE]: /ref'),
    '<blockquote>\n<p><a href="/ref">!NOTE</a>\nBody</p>\n</blockquote>\n')
  assert.match(md.render('> [!NOTE]\n> Note: body {#b}'), /<p id="b"><strong class="sc-note-label">.*<\/strong> Note: body<\/p>/)
  assert.match(md.render('> [!NOTE] {#m .tag}\n> ## Head {#h label=New}'),
    /<h2 id="h"><strong class="sc-note-label tag" id="m">New<\/strong> Head<\/h2>/)
  assert.match(md.render('---\n\n[Note] body\n\n--- {#last}'), /^<section class="sc-note" id="last">/)
  assert.match(md.render('---\n\n## Note {#h .hd label=New}\n\n---'),
    /<h2 id="h" class="hd"><span class="sc-note-label">New<\/span><\/h2>/)
  assert.equal(md.render('---\n\nPlain\n\n---\n\nNext {#p}'), '<hr>\n<p>Plain</p>\n<hr>\n<p id="p">Next</p>\n')
}

export function runAttrsIntegration(attrs) {
  for (const semanticFirst of [false, true]) {
    const make = (attrsOptions = {}, overrides = {}, stack = false, baseline = false) => {
      const md = MarkdownIt()
      const install = () => md.use(semantic, { ...options, ...overrides })
      if (semanticFirst && !baseline) install()
      md.use(attrs, attrsOptions)
      if (stack) md.use(strong).use(cjk).use(footnote).use(figure)
      if (!semanticFirst && !baseline) install()
      return md
    }
    const errors = []
    const controlErrors = []
    const md = make({ errorHandler: (_, pattern) => errors.push(pattern) })
    const control = make({ errorHandler: (_, pattern) => controlErrors.push(pattern) }, {}, false, true)
    const names = md.core.ruler.__rules__.filter(r => r.enabled).map(r => r.name)
    assert.equal(names.filter(name => name === 'curly_attributes').length, 1)
    assert.ok(names.indexOf('curly_attributes') < names.indexOf('semantic_container'))
    for (const source of [
      'Plain {#id .c label=X}', 'Body {.one #first}\n{.two #last}', 'Body {.keep}\n*more*',
      '---\n\nOrdinary {#b}\n\n---\n\nNext *paragraph* {.note}',
      '1. Parent\n   1. Child\n2. Next\n{#steps start=8}', 'Body  \n{.note}',
      '---\n\nOrdinary\n\n---\n\n![alt](a.png) {.img}',
    ]) assert.equal(md.render(source), control.render(source), source)
    assert.deepEqual(errors, [])
    for (const source of ['Body\n{.note}', '**Body**{.note}', 'Note: body {label=X}']) {
      assert.equal(md.renderInline(source), control.renderInline(source))
    }
    assert.deepEqual(errors, controlErrors)
    checkBoundaries(md)
    checkStack(make({}, {}, true), make({}, {}, true, true))
    checkFigures(attrs, semanticFirst)
    const separate = make({}, { githubTypeInlineLabel: false })
    assert.match(separate.render('> [!NOTE] {#marker label=New}\n>\n> Body {#body}'),
      /<p id="marker"><strong class="sc-note-label">New<\/strong><\/p>\n<p id="body">Body<\/p>/)
    assert.match(separate.render('> [!NOTE]\n> Body {#body .text label=New}\n> {#box .extra}'),
      /^<section class="sc-note extra" id="box">\n<p><strong class="sc-note-label">New<\/strong><\/p>\n<p id="body" class="text">Body<\/p>/)
    assert.equal(make({ allowedAttributes: ['title'] }).render('--- {#box .extra}\n\nNote: body {label=New}\n\n---'),
      md.render('---\n\nNote: body\n\n---'))
    assert.match(make({ leftDelimiter: '[[', rightDelimiter: ']]' }, { labelControlInlineFallback: true })
      .render('Note: body {label=literal}'), /body \{label=literal\}<\/p>/)

    for (const [leftDelimiter, rightDelimiter] of [['{', '}'], ['[[', ']]']]) {
      const delimiters = { leftDelimiter, rightDelimiter }
      const group = text => leftDelimiter + text + rightDelimiter
      const active = make(delimiters, { requireHrAtOneParagraph: true })
      const source = '--- ' + group('#wrap .extra') + '\n\n## Note: Head ' + group('#h .hd label=New')
        + '\n\nBody ' + group('#b .bb') + '\n\n---\n\nNext ' + group('#next')
      assert.equal(active.render(source), '<section class="sc-note extra" id="wrap">\n'
        + '<h2 id="h" class="hd"><span class="sc-note-label">New<span class="sc-note-label-joint">:</span></span> Head</h2>\n'
        + '<p id="b" class="bb">Body</p>\n</section>\n<p id="next">Next</p>\n')
      const filtered = make({ ...delimiters, allowedAttributes: ['id'] })
      const html = filtered.render(source)
      assert.match(html, /^<section class="sc-note" id="wrap">\n<h2 id="h"><span class="sc-note-label">Note/)
      assert.doesNotMatch(html, /extra|New|\.hd|class="hd"|class="bb"/)
      const github = '> [!NOTE]\n> Body\n> ' + group('#box .outer')
      assert.match(active.render(github), /^<section class="sc-note outer" id="box">/)
      assert.match(filtered.render(github), /^<section class="sc-note" id="box">/)
      const heading = '> [!NOTE] ' + group('label=Wrong') + '\n> ## Head ' + group('#h label=New')
      assert.match(active.render(heading), /^<section class="sc-note">\n<h2 id="h"><strong class="sc-note-label">New<\/strong> Head<\/h2>/)
      const bracket = '[Note] **bold** ' + group('#p label=New')
      assert.match(make(delimiters).render(bracket), /<p id="p">.*New.*<\/span> <strong>bold<\/strong><\/p>/)
      const rejected = make({ ...delimiters, allowedAttributeValues: ['wrap', 'b', 'h', 'next'] })
      assert.equal(rejected.render(source), html)
      assert.doesNotMatch(rejected.render(bracket), /New|id="p"/)
    }

    for (const labelControlInlineFallback of ['auto', true, false]) {
      const filtered = make({ allowedAttributes: ['id'] }, { labelControlInlineFallback })
      for (const lead of ['Note: body', '[Note] body', '> [!NOTE]\n> body']) {
        assert.doesNotMatch(filtered.render(lead + ' {label=Bad}'), /Bad/)
        assert.match(filtered.render(lead + ' {label=Bad} {#ok}'), /<p id="ok">.*body \{label=Bad\}<\/p>/)
      }
      filtered.disable('curly_attributes')
      assert.equal(filtered.render('Note: text {label=New}').includes('>New<'), labelControlInlineFallback !== false)
      filtered.enable('curly_attributes')
      assert.doesNotMatch(filtered.render('Note: text {label=New}'), /New/)
    }

    assert.match(md.render('Note: {label=New}'), />New<span[^>]+>:<\/span><\/span><\/p>/)
    assert.match(md.render('---\n\nNote: body\n\n--- {#end}'), /^<section class="sc-note" id="end">/)
    assert.match(md.render('---\n\nNote: a\n\n--- {#second}\n\nTip: b\n\n---'), /^<section class="sc-note">[^]*<\/section>\n<aside class="sc-tip" id="second"/)
    assert.match(make({}, { removeJointAtLineEnd: true }).render('Note: **body** {label=X}'), />X<span[^>]+>:<\/span><\/span> <strong>body<\/strong>/)
    const fence = '~~~js {#code .demo}\nfirst\n\nlast\n~~~'
    const alert = '> [!NOTE]\n> ' + fence.replaceAll('\n', '\n> ')
    assert.ok(md.render(alert).includes(control.render(fence)))
  }

  const standalone = MarkdownIt().use(semantic, options)
  for (const lead of ['Note: body', '[Note] body', '> [!NOTE]\n> body']) {
    assert.equal(standalone.render(lead + '\r\n{label=New}'), standalone.render(lead + ' {label=New}'))
  }
  assert.match(standalone.render('Note: body  \n{label=New}'), /body<br>\n<\/p>/)

  const bare = MarkdownIt().use(semantic, options).use(figure)
  const image = '---\n\nNote: Title\n\n![Cat](a.png) {#frame .wide}\n\nFigure. Cat\n\n---'
  assert.match(bare.render(image), /<figure class="f-img wide" id="frame">/)
  const multiple = bare.render(image.replace(' {#frame', '{#photo} {#frame'))
  assert.ok(multiple.includes('<img src="a.png" alt="Cat">{#photo} {#frame .wide}</p>'))
  assert.doesNotMatch(multiple, /<figure |id="photo"|id="frame"/)
}
