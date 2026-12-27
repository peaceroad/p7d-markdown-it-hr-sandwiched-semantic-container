import assert from 'assert'
import fs from 'fs'
import path from 'path'
import mdit from 'markdown-it'
import upstreamAttrs from 'markdown-it-attrs'
import peaceroadAttrs from '@peaceroad/markdown-it-attrs'
import mditFrontMatter from 'markdown-it-front-matter'
import mditSemanticContainer from '../index.js'
import mditCjkBreaks from '@peaceroad/markdown-it-cjk-breaks-mod'
import mditFootnoteHere from '@peaceroad/markdown-it-footnote-here'
import mditStrongJa from '@peaceroad/markdown-it-strong-ja'
import mditFigureWithPCaption from '@peaceroad/markdown-it-figure-with-p-caption'
import { resolveLabelControl } from '../src/label-control.js'
import { buildSemanticLeadCandidates } from '../src/semantic-lead.js'
import { buildSemantics } from '../src/semantics.js'
import { runSemanticCatalogTests } from './semantic-catalog.test.js'
import { runAttrsIntegration } from './attrs-integration.test.js'
import { runRendererFenceIntegration } from './renderer-fence.test.js'


const attrsHost = process.argv[2] ?? 'upstream'
assert.ok(['upstream', 'peaceroad'].includes(attrsHost), 'Unknown attrs host: ' + attrsHost)
const mditAttrs = attrsHost === 'peaceroad' ? peaceroadAttrs : upstreamAttrs
console.log('Testing attrs host:', attrsHost)

const md = mdit().use(mditSemanticContainer).use(mditFootnoteHere)
const mdJa = mdit().use(mditStrongJa).use(mditFootnoteHere).use(mditSemanticContainer)
const mdJaWithFigure = mdit()
  .use(mditStrongJa)
  .use(mditFootnoteHere)
  .use(mditFigureWithPCaption)
  .use(mditSemanticContainer)

const mdRequireHrAtOneParagraph = mdit().use(mditSemanticContainer, {requireHrAtOneParagraph: true})
const mdRequireHrAtOneParagraphJa = mdit().use(mditStrongJa).use(mditSemanticContainer, {requireHrAtOneParagraph: true})
const mdRequireHeadingLabelJoint = mdit().use(mditSemanticContainer, { requireHeadingLabelJoint: true })
const mdHeadingLabelWithoutJointDenyRequirements = mdit().use(mditSemanticContainer, {
  headingLabelWithoutJointDenySemantics: ['requirements'],
})
const mdHeadingLabelWithoutJointDenyUpdatesString = mdit().use(mditSemanticContainer, {
  headingLabelWithoutJointDenySemantics: 'updates',
})
const mdRequireHrBracket = mdit().use(mditSemanticContainer, {
  requireHrAtOneParagraph: true,
  allowBracketJoint: true,
})
const mdHeadingSection = mdit().use(mditSemanticContainer, { headingSectionContainer: true })
const mdHeadingSectionRequireHr = mdit().use(mditSemanticContainer, {
  headingSectionContainer: true,
  requireHrAtOneParagraph: true,
})
const mdHeadingSectionBracket = mdit().use(mditSemanticContainer, {
  headingSectionContainer: true,
  allowBracketJoint: true,
})
const mdRequireHrAllFeatures = mdit().use(mditSemanticContainer, {
  requireHrAtOneParagraph: true,
  allowBracketJoint: true,
  githubTypeContainer: true,
})

const mdRemoveJointAtLineEnd = mdit().use(mditSemanticContainer, {removeJointAtLineEnd: true})
const mdRemoveJointAtLineEndJa = mdit().use(mditStrongJa).use(mditSemanticContainer, {removeJointAtLineEnd: true})

const mdGitHubAlerts = mdit().use(mditSemanticContainer, {
  githubTypeContainer: true,
}).use(mditStrongJa)
const mdGitHubAlertsInlineTitle = mdit().use(mditSemanticContainer, {
  githubTypeContainer: true,
  githubTypeInlineLabel: true,
})
const mdGitHubAlertsInlineTitleMixin = mdit().use(mditSemanticContainer, {
  githubTypeContainer: true,
  githubTypeInlineLabel: true,
  githubTypeInlineLabelHeadingMixin: true,
})

const mdBracketFormat = mdit().use(mditSemanticContainer, {allowBracketJoint: true})
const mdBracketJointModeRemove = mdit().use(mditSemanticContainer, {
  allowBracketJoint: true,
  bracketLabelJointMode: 'remove',
})
const mdBracketJointModeAuto = mdit().use(mditSemanticContainer, {
  allowBracketJoint: true,
  bracketLabelJointMode: 'auto',
})
const mdBracketJointModeRemoveLabelControl = mdit().use(mditAttrs).use(mditSemanticContainer, {
  allowBracketJoint: true,
  bracketLabelJointMode: 'remove',
  labelControl: true,
})
const mdBracketJointModeAutoLabelControl = mdit().use(mditAttrs).use(mditSemanticContainer, {
  allowBracketJoint: true,
  bracketLabelJointMode: 'auto',
  labelControl: true,
})
const mdAllFeatures = mdit().use(mditSemanticContainer, {
  allowBracketJoint: true,
  githubTypeContainer: true,
})
const mdLanguagesEnOnly = mdit().use(mditSemanticContainer, {languages: []})
const mdLanguagesString = mdit().use(mditSemanticContainer, {languages: 'ja'})
const mdLanguagesDuplicate = mdit().use(mditSemanticContainer, {languages: ['ja', 'ja']})
const mdLabelControl = mdit().use(mditAttrs).use(mditSemanticContainer, {labelControl: true})
const mdLabelControlOff = mdit().use(mditAttrs).use(mditSemanticContainer, {labelControl: false})
const mdLabelControlNoAttrs = mdit().use(mditSemanticContainer, { labelControl: true, labelControlInlineFallback: true })
const mdLabelControlNoAttrsFallbackOff = mdit().use(mditSemanticContainer, { labelControl: true, labelControlInlineFallback: false })
const mdLabelControlBracket = mdit().use(mditAttrs).use(mditSemanticContainer, {allowBracketJoint: true, labelControl: true})
const mdLabelControlBracketOff = mdit().use(mditAttrs).use(mditSemanticContainer, {allowBracketJoint: true, labelControl: false})
const mdLabelControlBracketNoAttrs = mdit().use(mditSemanticContainer, { allowBracketJoint: true, labelControl: true, labelControlInlineFallback: true })
const mdLabelControlHeadingSection = mdit().use(mditAttrs).use(mditSemanticContainer, {
  headingSectionContainer: true,
  labelControl: true,
})
const mdLabelControlGitHub = mdit().use(mditAttrs).use(mditSemanticContainer, {
  githubTypeContainer: true,
  labelControl: true
})
const mdLabelControlGitHubNoAttrs = mdit().use(mditSemanticContainer, {
  githubTypeContainer: true,
  labelControl: true,
  labelControlInlineFallback: true
})
const mdLabelControlGitHubOff = mdit().use(mditAttrs).use(mditSemanticContainer, {
  githubTypeContainer: true,
  labelControl: false
})
const mdLabelControlGitHubInlineTitle = mdit().use(mditAttrs).use(mditSemanticContainer, {
  githubTypeContainer: true,
  githubTypeInlineLabel: true,
  labelControl: true
})
const mdLabelControlGitHubInlineTitleMixin = mdit().use(mditAttrs).use(mditSemanticContainer, {
  githubTypeContainer: true,
  githubTypeInlineLabel: true,
  githubTypeInlineLabelHeadingMixin: true,
  labelControl: true
})
const mdLabelControlGitHubInlineTitleAuto = mdit().use(mditAttrs).use(mditSemanticContainer, {
  githubTypeContainer: true,
  githubTypeInlineLabel: true,
  githubTypeInlineLabelJoint: 'auto',
  labelControl: true
})
const mdLabelControlGitHubInlineTitleMixinAuto = mdit().use(mditAttrs).use(mditSemanticContainer, {
  githubTypeContainer: true,
  githubTypeInlineLabel: true,
  githubTypeInlineLabelHeadingMixin: true,
  githubTypeInlineLabelJoint: 'auto',
  labelControl: true
})
const mdLabelControlGitHubInlineTitleOff = mdit().use(mditAttrs).use(mditSemanticContainer, {
  githubTypeContainer: true,
  githubTypeInlineLabel: true,
  labelControl: false
})
const parseFrontMatterNotice = (raw) => {
  const source = String(raw || '')
  const noticeMatch = source.match(/(?:^|\n)\s*notice\s*:\s*["']?([^"'\n]+)["']?\s*$/m)
  const result = {}
  const sc = {}
  if (noticeMatch) {
    sc.notice = noticeMatch[1].trim()
  }
  if (/(?:^|\n)\s*sc\s*:\s*\n(?:[ \t]+[^\n]*\n)*?[ \t]+titlepage\s*:\s*true\s*$/m.test(source)) {
    sc.titlepage = true
  }
  if (Object.keys(sc).length > 0) {
    result.sc = sc
  }
  if (/(?:^|\n)\s*sc\.titlepage\s*:\s*true\s*$/m.test(source)) {
    result['sc.titlepage'] = true
  }
  return result
}
const mdFrontMatterSc = mdit()
mdFrontMatterSc.use(mditFrontMatter, (fm) => {
  mdFrontMatterSc.frontmatter = parseFrontMatterNotice(fm)
})
mdFrontMatterSc.use(mditSemanticContainer)
const mdFrontMatterMetaSc = mdit()
mdFrontMatterMetaSc.meta = {}
mdFrontMatterMetaSc.use(mditFrontMatter, (fm) => {
  const parsed = parseFrontMatterNotice(fm)
  mdFrontMatterMetaSc.meta.sc = parsed.sc
})
mdFrontMatterMetaSc.use(mditSemanticContainer)

let __dirname = path.dirname(new URL(import.meta.url).pathname)
const isWindows = (process.platform === 'win32')
if (isWindows) {
  __dirname = __dirname.replace(/^\/+/, '').replace(/\//g, '\\')
}

const testData = {
  noOption: __dirname + path.sep +  'examples.txt',
  htmlLabels: __dirname + path.sep + 'examples-html-labels.txt',
  requireHrAtOneParagraph: __dirname + path.sep +  'examples-require-hr-at-one-paragraph.txt',
  requireHrMixedOptions: __dirname + path.sep + 'examples-require-hr-mixed-options.txt',
  removeJointAtLineEnd: __dirname + path.sep + 'examples-remove-joint-at-line-end.txt',
  complex: __dirname + path.sep + 'examples-complex.txt',
  githubAlerts: __dirname + path.sep + 'examples-github-type-container.txt',
  githubAlertsInlineTitle: __dirname + path.sep + 'examples-github-type-container-inline-title.txt',
  bracketFormat: __dirname + path.sep + 'examples-bracket-format.txt',
  mixedFeatures: __dirname + path.sep + 'examples-mixed-types.txt',
  languagesEnOnly: __dirname + path.sep + 'examples-languages-en-only.txt',
  languagesNonArrayOrDuplicate: __dirname + path.sep + 'examples-languages-nonarray-and-duplicate.txt',
  strongJaWithFigure: __dirname + path.sep + 'examples-strong-ja-figure-with-p-caption.txt',
  labelControl: __dirname + path.sep + 'examples-label-control.txt',
  labelControlBracket: __dirname + path.sep + 'examples-label-control-bracket.txt',
  bracketJointMode: __dirname + path.sep + 'examples-bracket-label-joint-mode.txt',
  bracketJointModeLabelControl: __dirname + path.sep + 'examples-bracket-label-joint-mode-label-control.txt',
  labelControlGitHub: __dirname + path.sep + 'examples-label-control-github.txt',
  labelControlGitHubInlineTitle: __dirname + path.sep + 'examples-label-control-github-inline-title.txt',
  headingSection: __dirname + path.sep + 'examples-heading-section-container.txt',
  headingSectionBracket: __dirname + path.sep + 'examples-heading-section-container-bracket.txt',
  headingSectionLabelControl: __dirname + path.sep + 'examples-heading-section-container-label-control.txt',
}

const getTestData = (pat) => {
  let ms = [];
  if(!fs.existsSync(pat)) {
    console.log('No exist: ' + pat)
    return ms
  }
  const exampleCont = fs.readFileSync(pat, 'utf-8').trim();

  let ms0 = exampleCont.split(/\n*\[Markdown\]\n/);
  let n = 1;
  while(n < ms0.length) {
    const entry = ms0[n]
    const htmlByLabel = {}
    const htmlHeaders = Array.from(entry.matchAll(/\n+\[HTML(?:\:([^\]]+))?\]\n/g))
    let markdown = ''

    if (htmlHeaders.length === 0) {
      markdown = entry
      htmlByLabel.default = ''
    } else {
      markdown = entry.slice(0, htmlHeaders[0].index)
      for (let hi = 0; hi < htmlHeaders.length; hi++) {
        const header = htmlHeaders[hi]
        const label = header[1] ? header[1].trim() : 'default'
        const start = header.index + header[0].length
        const end = hi + 1 < htmlHeaders.length ? htmlHeaders[hi + 1].index : entry.length
        const labelKey = label || 'default'
        // Keep the first block for a label to preserve legacy behavior.
        if (htmlByLabel[labelKey] === undefined) {
          htmlByLabel[labelKey] = entry.slice(start, end).replace(/$/, '\n')
        }
      }
    }

    const firstHtmlLabel = Object.keys(htmlByLabel)[0]
    const htmlDefault = htmlByLabel.default !== undefined
      ? htmlByLabel.default
      : (firstHtmlLabel ? htmlByLabel[firstHtmlLabel] : '')

    ms[n] = {
      "markdown": markdown,
      "html": htmlDefault,
      "htmlByLabel": htmlByLabel,
    };
    n++;
  }
  return ms
}

const runTest = (process, pat, pass, testId, htmlLabel = 'default') => {
  console.log('===========================================================')
  console.log(pat)
  let ms = getTestData(pat)
  if (ms.length === 0) return
  let n = 1;
  let end = ms.length - 1
  if(testId) {
    if (testId[0]) n = testId[0]
    if (testId[1]) {
      if (ms.length >= testId[1]) {
        end = testId[1]
      }
    }
  }
  //console.log(n, end)

  while(n <= end) {

    if (!ms[n]
       //|| n != 1
       //|| n != 7
    ) {
      n++
      continue
    }

    const m = ms[n].markdown;
    const h = process.render(m)
    const expectedHtml = ms[n].htmlByLabel?.[htmlLabel] ?? ms[n].html
    console.log('Test: ' + n + ' >>>');
    try {
      assert.strictEqual(h, expectedHtml);
    } catch(e) {
      pass = false
      //console.log('Test: ' + n + ' >>>');
      //console.log(opt);
      console.log(ms[n].markdown);
      console.log('incorrect:');
      console.log('H: ' + h +'C: ' + expectedHtml);
    }
    n++;
  }
  return pass
}

const runDirectTest = (title, pass, fn) => {
  console.log('Direct Test: ' + title + ' >>>')
  try {
    fn()
  } catch (e) {
    pass = false
    console.log(e?.stack || e)
  }
  return pass
}

let pass = true
pass = runTest(md, testData.noOption, pass)
pass = runTest(md, testData.htmlLabels, pass)
pass = runTest(mdRequireHrAtOneParagraph, testData.htmlLabels, pass, undefined, 'requireHrAtOneParagraph')
pass = runTest(mdRequireHrAtOneParagraph, testData.requireHrAtOneParagraph, pass)
pass = runTest(mdRequireHrAllFeatures, testData.requireHrMixedOptions, pass)
pass = runTest(mdRemoveJointAtLineEnd, testData.removeJointAtLineEnd, pass)
pass = runTest(md, testData.complex, pass)
pass = runTest(mdLanguagesEnOnly, testData.languagesEnOnly, pass)
pass = runTest(mdLanguagesString, testData.languagesNonArrayOrDuplicate, pass)
pass = runTest(mdLanguagesDuplicate, testData.languagesNonArrayOrDuplicate, pass)
pass = runTest(mdLabelControl, testData.labelControl, pass)
pass = runTest(mdLabelControlOff, testData.labelControl, pass, undefined, 'labelControlOff')
pass = runTest(mdLabelControlBracket, testData.labelControlBracket, pass)
pass = runTest(mdLabelControlBracketOff, testData.labelControlBracket, pass, undefined, 'labelControlOff')
pass = runTest(mdBracketJointModeRemove, testData.bracketJointMode, pass, undefined, 'remove')
pass = runTest(mdBracketJointModeAuto, testData.bracketJointMode, pass, undefined, 'auto')
pass = runTest(mdBracketJointModeRemoveLabelControl, testData.bracketJointModeLabelControl, pass, undefined, 'remove')
pass = runTest(mdBracketJointModeAutoLabelControl, testData.bracketJointModeLabelControl, pass, undefined, 'auto')
pass = runTest(mdLabelControlGitHub, testData.labelControlGitHub, pass)
pass = runTest(mdLabelControlGitHubOff, testData.labelControlGitHub, pass, undefined, 'labelControlOff')
pass = runTest(mdLabelControlGitHubInlineTitle, testData.labelControlGitHubInlineTitle, pass)
pass = runTest(mdLabelControlGitHubInlineTitleMixin, testData.labelControlGitHubInlineTitle, pass, undefined, 'mixin')
pass = runTest(mdLabelControlGitHubInlineTitleAuto, testData.labelControlGitHubInlineTitle, pass, undefined, 'autoJoint')
pass = runTest(mdLabelControlGitHubInlineTitleMixinAuto, testData.labelControlGitHubInlineTitle, pass, undefined, 'mixinAutoJoint')
pass = runTest(mdLabelControlGitHubInlineTitleOff, testData.labelControlGitHubInlineTitle, pass, undefined, 'labelControlOff')
console.log('\nstrongJa: true ::::::::::::::::::::::::::::::::::::::::::::')
pass = runTest(mdJa, testData.noOption, pass)
pass = runTest(mdRequireHrAtOneParagraphJa, testData.requireHrAtOneParagraph, pass)
pass = runTest(mdRemoveJointAtLineEndJa, testData.removeJointAtLineEnd, pass)
pass = runTest(mdJa, testData.complex, pass)
console.log('\nstrongJa + figure-with-p-caption :::::::::::::::::::::::::::::::::')
pass = runTest(mdJaWithFigure, testData.strongJaWithFigure, pass)

pass = runTest(mdGitHubAlerts, testData.githubAlerts, pass)
pass = runTest(mdGitHubAlertsInlineTitle, testData.githubAlertsInlineTitle, pass)
pass = runTest(mdGitHubAlertsInlineTitleMixin, testData.githubAlertsInlineTitle, pass, undefined, 'mixin')
pass = runTest(mdBracketFormat, testData.bracketFormat, pass)
pass = runTest(mdAllFeatures, testData.mixedFeatures, pass)
pass = runTest(mdHeadingSection, testData.headingSection, pass)
pass = runTest(mdHeadingSectionRequireHr, testData.headingSection, pass, undefined, 'requireHrAtOneParagraph')
pass = runTest(mdHeadingSectionBracket, testData.headingSectionBracket, pass)
pass = runTest(mdLabelControlHeadingSection, testData.headingSectionLabelControl, pass)

pass = runDirectTest('legacy headingTitlepageContainer option is ignored by built-in titlepage inference', pass, () => {
  const markdown = '---\n\n# Chapter 1. A Title\n\n---\n'
  const mdRemovedOption = mdit().use(mditSemanticContainer, { headingTitlepageContainer: false })
  assert.strictEqual(md.render(markdown).includes('<div class="sc-chapter-titlepage">'), true)
  assert.strictEqual(mdRemovedOption.render(markdown).includes('<div class="sc-chapter-titlepage">'), true)
})

pass = runDirectTest('titlepage inference wraps English chapter h1 parts without extra inline newlines', pass, () => {
  const markdown = '---\n\n# Chapter 1. A Title\n\nOpening text.\n\n---\n'
  const html = md.render(markdown)
  const expected = '<div class="sc-chapter-titlepage">\n'
    + '<h1><span class="sc-chapter-titlepage-label">Chapter</span> <span class="sc-chapter-titlepage-number">1</span><span class="sc-chapter-titlepage-label-joint">.</span> <span class="sc-chapter-titlepage-title">A Title</span></h1>\n'
    + '<p>Opening text.</p>\n'
    + '</div>\n'
  assert.strictEqual(html, expected)

  const letterHtml = md.render('---\n\n# Chapter A. A Lettered Chapter\n\n---\n')
  const letterExpected = '<div class="sc-chapter-titlepage">\n'
    + '<h1><span class="sc-chapter-titlepage-label">Chapter</span> <span class="sc-chapter-titlepage-number">A</span><span class="sc-chapter-titlepage-label-joint">.</span> <span class="sc-chapter-titlepage-title">A Lettered Chapter</span></h1>\n'
    + '</div>\n'
  assert.strictEqual(letterHtml, letterExpected)

  const bareLetterHtml = md.render('---\n\n# Chapter A.\n\n---\n')
  const bareLetterExpected = '<div class="sc-chapter-titlepage">\n'
    + '<h1><span class="sc-chapter-titlepage-label">Chapter</span> <span class="sc-chapter-titlepage-number">A</span><span class="sc-chapter-titlepage-label-joint">.</span></h1>\n'
    + '</div>\n'
  assert.strictEqual(bareLetterHtml, bareLetterExpected)
})

pass = runDirectTest('titlepage inference wraps Japanese chapter h1 parts', pass, () => {
  const markdown = '---\n\n# 第1章 はじめに\n\n---\n'
  const html = md.render(markdown)
  const expected = '<div class="sc-chapter-titlepage">\n'
    + '<h1><span class="sc-chapter-titlepage-label-prefix">第</span><span class="sc-chapter-titlepage-number">1</span><span class="sc-chapter-titlepage-label">章</span> <span class="sc-chapter-titlepage-title">はじめに</span></h1>\n'
    + '</div>\n'
  assert.strictEqual(html, expected)

  const prefixlessHtml = md.render('---\n\n# 2章 続き\n\n---\n')
  const prefixlessExpected = '<div class="sc-chapter-titlepage">\n'
    + '<h1><span class="sc-chapter-titlepage-number">2</span><span class="sc-chapter-titlepage-label">章</span> <span class="sc-chapter-titlepage-title">続き</span></h1>\n'
    + '</div>\n'
  assert.strictEqual(prefixlessHtml, prefixlessExpected)

  const romanHtml = md.render('---\n\n# 第II章 ローマ数字\n\n---\n')
  const romanExpected = '<div class="sc-chapter-titlepage">\n'
    + '<h1><span class="sc-chapter-titlepage-label-prefix">第</span><span class="sc-chapter-titlepage-number">II</span><span class="sc-chapter-titlepage-label">章</span> <span class="sc-chapter-titlepage-title">ローマ数字</span></h1>\n'
    + '</div>\n'
  assert.strictEqual(romanHtml, romanExpected)

  const unicodeRomanHtml = md.render('---\n\n# 第Ⅱ章 ローマ数字\n\n---\n')
  const unicodeRomanExpected = '<div class="sc-chapter-titlepage">\n'
    + '<h1><span class="sc-chapter-titlepage-label-prefix">第</span><span class="sc-chapter-titlepage-number">Ⅱ</span><span class="sc-chapter-titlepage-label">章</span> <span class="sc-chapter-titlepage-title">ローマ数字</span></h1>\n'
    + '</div>\n'
  assert.strictEqual(unicodeRomanHtml, unicodeRomanExpected)
})

pass = runDirectTest('titlepage inference wraps English and Japanese part h1 parts', pass, () => {
  const englishHtml = md.render('---\n\n# Part 2. A Part\n\n---\n')
  const japaneseHtml = md.render('---\n\n# 第2部 扉タイトル\n\n---\n')
  assert.strictEqual(
    englishHtml,
    '<div class="sc-part-titlepage">\n'
      + '<h1><span class="sc-part-titlepage-label">Part</span> <span class="sc-part-titlepage-number">2</span><span class="sc-part-titlepage-label-joint">.</span> <span class="sc-part-titlepage-title">A Part</span></h1>\n'
      + '</div>\n'
  )
  assert.strictEqual(
    japaneseHtml,
    '<div class="sc-part-titlepage">\n'
      + '<h1><span class="sc-part-titlepage-label-prefix">第</span><span class="sc-part-titlepage-number">2</span><span class="sc-part-titlepage-label">部</span> <span class="sc-part-titlepage-title">扉タイトル</span></h1>\n'
      + '</div>\n'
  )
})

pass = runDirectTest('titlepage inference wraps English and Japanese appendix h1 parts', pass, () => {
  const englishHtml = md.render('---\n\n# Appendix A. Reference Data\n\n---\n')
  const japaneseHtml = md.render('---\n\n# 付録A 参考データ\n\n---\n')
  const japaneseAttachedHtml = md.render('---\n\n# 付属A 参考データ\n\n---\n')
  const japaneseHistoricAttachedHtml = md.render('---\n\n# 附属A 参考データ\n\n---\n')
  assert.strictEqual(
    englishHtml,
    '<div class="sc-appendix-titlepage">\n'
      + '<h1><span class="sc-appendix-titlepage-label">Appendix</span> <span class="sc-appendix-titlepage-number">A</span><span class="sc-appendix-titlepage-label-joint">.</span> <span class="sc-appendix-titlepage-title">Reference Data</span></h1>\n'
      + '</div>\n'
  )
  assert.strictEqual(
    japaneseHtml,
    '<div class="sc-appendix-titlepage">\n'
      + '<h1><span class="sc-appendix-titlepage-label">付録</span><span class="sc-appendix-titlepage-number">A</span> <span class="sc-appendix-titlepage-title">参考データ</span></h1>\n'
      + '</div>\n'
  )
  assert.strictEqual(
    japaneseAttachedHtml,
    '<div class="sc-appendix-titlepage">\n'
      + '<h1><span class="sc-appendix-titlepage-label">付属</span><span class="sc-appendix-titlepage-number">A</span> <span class="sc-appendix-titlepage-title">参考データ</span></h1>\n'
      + '</div>\n'
  )
  assert.strictEqual(
    japaneseHistoricAttachedHtml,
    '<div class="sc-appendix-titlepage">\n'
      + '<h1><span class="sc-appendix-titlepage-label">附属</span><span class="sc-appendix-titlepage-number">A</span> <span class="sc-appendix-titlepage-title">参考データ</span></h1>\n'
      + '</div>\n'
  )
})

pass = runDirectTest('titlepage inference does not infer non-h1 or non-hr titlepages', pass, () => {
  const h3Markdown = '---\n\n### Column: Side story\n\n---\n'
  const noHrMarkdown = '# Chapter 2. Not a titlepage\n\nBody.\n'
  const noNumberTitleMarkdown = '---\n\n# Chapter Opening\n\n---\n'
  const noNumberChapterMarkdown = '---\n\n# Chapter\n\n---\n'
  const noNumberPartMarkdown = '---\n\n# Part\n\n---\n'
  const noNumberAppendixMarkdown = '---\n\n# Appendix\n\n---\n'
  const englishPrologueMarkdown = '---\n\n# Prologue\n\n---\n'
  const englishEpilogueMarkdown = '---\n\n# Epilogue\n\n---\n'
  const namedPrologueMarkdown = '---\n\n# プロローグ\n\n---\n'
  const namedEpilogueMarkdown = '---\n\n# エピローグ\n\n---\n'
  assert.strictEqual(md.render(h3Markdown).includes('titlepage'), false)
  assert.strictEqual(md.render(noHrMarkdown).includes('sc-chapter-titlepage'), false)
  assert.strictEqual(md.render(noNumberTitleMarkdown).includes('sc-chapter-titlepage'), false)
  assert.strictEqual(md.render(noNumberChapterMarkdown).includes('sc-chapter-titlepage'), false)
  assert.strictEqual(md.render(noNumberPartMarkdown).includes('sc-part-titlepage'), false)
  assert.strictEqual(md.render(noNumberAppendixMarkdown).includes('sc-appendix-titlepage'), false)
  assert.strictEqual(md.render(englishPrologueMarkdown).includes('sc-chapter-titlepage'), false)
  assert.strictEqual(md.render(englishEpilogueMarkdown).includes('sc-chapter-titlepage'), false)
  assert.strictEqual(md.render(namedPrologueMarkdown).includes('sc-chapter-titlepage'), false)
  assert.strictEqual(md.render(namedEpilogueMarkdown).includes('sc-chapter-titlepage'), false)
})

pass = runDirectTest('frontmatter sc.titlepage wraps first h1 to next h2 without hr', pass, () => {
  const markdown = '# Chapter 1. A Title\n\nOpening text.\n\n## 1.1 A Heading\n\nBody.\n'
  const env = { frontmatter: { 'sc.titlepage': true } }
  const html = md.render(markdown, env)
  const expected = '<div class="sc-chapter-titlepage">\n'
    + '<h1><span class="sc-chapter-titlepage-label">Chapter</span> <span class="sc-chapter-titlepage-number">1</span><span class="sc-chapter-titlepage-label-joint">.</span> <span class="sc-chapter-titlepage-title">A Title</span></h1>\n'
    + '<p>Opening text.</p>\n'
    + '</div>\n'
    + '<h2>1.1 A Heading</h2>\n'
    + '<p>Body.</p>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('frontmatter titlepage skips headings owned by nested containers', pass, () => {
  for (const headingSectionContainer of [false, true]) {
    const parser = mdit().use(mditSemanticContainer, { headingSectionContainer, githubTypeContainer: true })
    const env = { frontmatter: { 'sc.titlepage': true } }
    const render = body => {
      const markdown = '# Chapter 1. Title\n\n' + body + '\n\nMore\n\n## End'
      const tokens = parser.parse(markdown, env)
      const html = parser.renderer.render(tokens, parser.options, env)
      assert.ok(html.startsWith('<div class="sc-chapter-titlepage">\n'))
      assert.ok(html.endsWith('<p>More</p>\n</div>\n<h2>End</h2>\n'))
      return tokens.filter(t => t.type === 'html_block').map(t => t.map)
    }
    assert.deepStrictEqual(render('---\n\n## Note: nested\n\ninside\n\n---'),
      [[0, 1], [2, 3], [8, 9], [10, 11]])
    assert.deepStrictEqual(render('> [!TIP]\n> ## Inside\n> text'),
      [[0, 1], [2, 5], [4, 5], [6, 7]])
  }
})

pass = runDirectTest('frontmatter sc.titlepage and nested sc.titlepage are accepted', pass, () => {
  const markdown = '# 第1章 はじめに\n\nLead.\n\n## 1.1\n'
  assert.strictEqual(md.render(markdown, { frontmatter: { 'sc.titlepage': true } }).startsWith('<div class="sc-chapter-titlepage">'), true)
  assert.strictEqual(md.render(markdown, { frontmatter: { sc: { titlepage: true } } }).startsWith('<div class="sc-chapter-titlepage">'), true)
  assert.strictEqual(md.render(markdown, { semanticContainerSc: { titlepage: true } }).startsWith('<div class="sc-chapter-titlepage">'), true)
})

pass = runDirectTest('frontmatter titlepage false does not wrap no-hr h1', pass, () => {
  const markdown = '# Chapter 2. Not a titlepage\n\nBody.\n'
  assert.strictEqual(md.render(markdown, { frontmatter: { 'sc.titlepage': false } }).includes('sc-chapter-titlepage'), false)
})

pass = runDirectTest('legacy headingTitlepageContainer option does not disable frontmatter titlepage control', pass, () => {
  const markdown = '# Chapter 2. A Title\n\nLead.\n\n## 2.1\n'
  const mdRemovedOption = mdit().use(mditSemanticContainer, { headingTitlepageContainer: false })
  assert.strictEqual(mdRemovedOption.render(markdown, { frontmatter: { 'sc.titlepage': true } }).startsWith('<div class="sc-chapter-titlepage">'), true)
})

pass = runDirectTest('frontmatter sc-titlepage is not a supported titlepage control', pass, () => {
  const markdown = '# Chapter 1. A Title\n\nLead.\n\n## 1.1\n'
  assert.strictEqual(md.render(markdown, { frontmatter: { 'sc-titlepage': true } }).includes('sc-chapter-titlepage'), false)
})

pass = runDirectTest('frontmatter sc.titlepage does not warn as unknown semantic', pass, () => {
  const env = { frontmatter: { sc: { titlepage: true, notice: '特別通知' } } }
  md.render('# Chapter 1. A Title\n\n---\n\n特別通知：本文。\n\n---\n', env)
  assert.strictEqual(Array.isArray(env.semanticContainerWarnings), false)
})

pass = runDirectTest('sc alias standard', pass, () => {
  const env = { semanticContainerSc: { notice: '特別通知' } }
  const markdown = '---\n\n特別通知：本文。\n\n---\n'
  const html = md.render(markdown, env)
  const expected = '<section class="sc-notice" role="doc-notice">\n'
    + '<p><span class="sc-notice-label">特別通知<span class="sc-notice-label-joint">：</span></span>本文。</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
  assert.strictEqual(Array.isArray(env.semanticContainerWarnings), false)
})

pass = runDirectTest('sc hide standard', pass, () => {
  const env = { semanticContainerSc: { notice: '' } }
  const markdown = '---\n\nNotice. Body.\n\n---\n'
  const html = md.render(markdown, env)
  const expected = '<section class="sc-notice" role="doc-notice" aria-label="Notice">\n'
    + '<p>Body.</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('hidden labels do not add aria-label fallback to roleless div containers', pass, () => {
  const markdown = '---\n\n章扉： {label=""}\n\n---\n'
  const html = mdLabelControl.render(markdown)
  const expected = '<div class="sc-chapter-titlepage">\n'
    + '<p></p>\n'
    + '</div>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('lead default label hiding is explicit and consistent across input flows', pass, () => {
  const semantics = buildSemantics([])
  assert.deepStrictEqual(
    semantics.filter((semantic) => semantic.hideLabel).map((semantic) => semantic.name),
    ['lead']
  )

  const expectedStandard = '<div class="sc-lead">\n'
    + '<p>Intro.</p>\n'
    + '</div>\n'
  assert.strictEqual(md.render('Lead. Intro.'), expectedStandard)
  assert.strictEqual(mdBracketFormat.render('[Lead] Intro.'), expectedStandard)
  assert.strictEqual(
    mdGitHubAlerts.render('> [!LEAD]\n> Intro.\n'),
    '<div class="sc-lead">\n<p>Intro.</p>\n</div>\n'
  )
})

pass = runDirectTest('non-empty labelControl overrides the lead hidden-label default', pass, () => {
  const expectedStandard = '<div class="sc-lead">\n'
    + '<p><span class="sc-lead-label">Opening<span class="sc-lead-label-joint">.</span></span> Intro.</p>\n'
    + '</div>\n'
  const expectedBracket = '<div class="sc-lead">\n'
    + '<p><span class="sc-lead-label"><span class="sc-lead-label-joint">[</span>Opening<span class="sc-lead-label-joint">]</span></span> Intro.</p>\n'
    + '</div>\n'
  const expectedGitHub = '<div class="sc-lead">\n'
    + '<p><strong class="sc-lead-label">Opening</strong></p>\n'
    + '<p>Intro.</p>\n'
    + '</div>\n'
  assert.strictEqual(mdLabelControl.render('Lead. Intro. {label="Opening"}'), expectedStandard)
  assert.strictEqual(mdLabelControlBracket.render('[Lead] Intro. {label="Opening"}'), expectedBracket)
  assert.strictEqual(mdLabelControlGitHub.render('> [!LEAD]\n> Intro. {label="Opening"}\n'), expectedGitHub)
})

pass = runDirectTest('inline label overrides sc hide', pass, () => {
  const env = { semanticContainerSc: { notice: '' } }
  const markdown = '---\n\nNotice. Body. {label="Custom"}\n\n---\n'
  const html = mdLabelControl.render(markdown, env)
  const expected = '<section class="sc-notice" role="doc-notice">\n'
    + '<p><span class="sc-notice-label">Custom<span class="sc-notice-label-joint">.</span></span> Body.</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('labelControl works without markdown-it-attrs (standard)', pass, () => {
  const markdown = '---\n\nNotice. Body. {label="Custom"}\n\n---\n'
  const html = mdLabelControlNoAttrs.render(markdown)
  const expected = '<section class="sc-notice" role="doc-notice">\n'
    + '<p><span class="sc-notice-label">Custom<span class="sc-notice-label-joint">.</span></span> Body.</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('labelControl fallback can be disabled without markdown-it-attrs', pass, () => {
  const markdown = '---\n\nNotice. Body. {label="Custom"}\n\n---\n'
  const html = mdLabelControlNoAttrsFallbackOff.render(markdown)
  const expected = '<section class="sc-notice" role="doc-notice">\n'
    + '<p><span class="sc-notice-label">Notice<span class="sc-notice-label-joint">.</span></span> Body. {label=&quot;Custom&quot;}</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('labelControl works without markdown-it-attrs (bracket)', pass, () => {
  const markdown = '---\n\n[Notice] Body. {label="通知"}\n\n---\n'
  const html = mdLabelControlBracketNoAttrs.render(markdown)
  const expected = '<section class="sc-notice" role="doc-notice">\n'
    + '<p><span class="sc-notice-label"><span class="sc-notice-label-joint">[</span>通知<span class="sc-notice-label-joint">]</span></span> Body.</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('labelControl works without markdown-it-attrs (github)', pass, () => {
  const markdown = '> [!NOTE] {label="通知"}\n>\n> Body.\n'
  const html = mdLabelControlGitHubNoAttrs.render(markdown)
  const expected = '<section class="sc-note">\n'
    + '<p><strong class="sc-note-label">通知</strong></p>\n'
    + '<p>Body.</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('labelControl fallback supports partial inline tokens without inline content', pass, () => {
  const inlineToken = {
    children: [
      { type: 'text', content: 'Body. {label="Custom"}' }
    ]
  }
  const resolved = resolveLabelControl(null, inlineToken, undefined, true)
  assert.deepStrictEqual(resolved, { hide: false, value: 'Custom' })
  assert.strictEqual(inlineToken.children[0].content, 'Body.')
})

pass = runDirectTest('runtime sc alias treats regex metacharacters literally (standard)', pass, () => {
  const exactHtml = md.render('---\n\nNo+tice. Body.\n\n---\n', {
    semanticContainerSc: { notice: 'No+tice' }
  })
  assert.strictEqual(exactHtml.includes('<section class="sc-notice"'), true)

  const overmatchHtml = md.render('---\n\nNootice. Body.\n\n---\n', {
    semanticContainerSc: { notice: 'No+tice' }
  })
  assert.strictEqual(overmatchHtml.includes('<section class="sc-notice"'), false)
})

pass = runDirectTest('runtime sc alias treats regex metacharacters literally (bracket)', pass, () => {
  const exactHtml = mdBracketFormat.render('---\n\n[A|B] Body.\n\n---\n', {
    semanticContainerSc: { notice: 'A|B' }
  })
  assert.strictEqual(exactHtml.includes('<section class="sc-notice"'), true)

  const overmatchHtml = mdBracketFormat.render('---\n\n[A] Body.\n\n---\n', {
    semanticContainerSc: { notice: 'A|B' }
  })
  assert.strictEqual(overmatchHtml.includes('<section class="sc-notice"'), false)
})

pass = runDirectTest('runtime sc alias treats regex metacharacters literally (github)', pass, () => {
  const exactHtml = mdGitHubAlerts.render('> [!No+tice]\n> Body.\n', {
    semanticContainerSc: { notice: 'No+tice' }
  })
  assert.strictEqual(exactHtml.includes('<section class="sc-notice"'), true)

  const overmatchHtml = mdGitHubAlerts.render('> [!Nootice]\n> Body.\n', {
    semanticContainerSc: { notice: 'No+tice' }
  })
  assert.strictEqual(overmatchHtml.includes('<section class="sc-notice"'), false)
})

pass = runDirectTest('runtime sc alias with regex syntax characters does not throw', pass, () => {
  const html = md.render('---\n\nBad). Body.\n\n---\n', {
    semanticContainerSc: { notice: 'Bad)' }
  })
  assert.strictEqual(html.includes('<section class="sc-notice"'), true)
})

pass = runDirectTest('sc alias bracket', pass, () => {
  const env = { semanticContainerSc: { notice: '特別通知' } }
  const markdown = '---\n\n[特別通知] 本文。\n\n---\n'
  const html = mdBracketFormat.render(markdown, env)
  const expected = '<section class="sc-notice" role="doc-notice">\n'
    + '<p><span class="sc-notice-label"><span class="sc-notice-label-joint">[</span>特別通知<span class="sc-notice-label-joint">]</span></span> 本文。</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('sc alias github', pass, () => {
  const env = { semanticContainerSc: { notice: '特別通知' } }
  const markdown = '> [!特別通知]\n> 本文。\n'
  const html = mdGitHubAlerts.render(markdown, env)
  const expected = '<section class="sc-notice" role="doc-notice">\n'
    + '<p><strong class="sc-notice-label"><span class="sc-notice-label-joint">[</span>特別通知<span class="sc-notice-label-joint">]</span></strong></p>\n'
    + '<p>本文。</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('runtime and built-in GitHub labels work together in either order', pass, () => {
  for (const requireHrAtOneParagraph of [false, true]) {
    const parser = mdit().use(mditSemanticContainer, { githubTypeContainer: true, requireHrAtOneParagraph })
    const env = { semanticContainerSc: { note: 'Board' } }
    const builtin = '> [!TIP]\n> Other'
    const custom = '> [!Board]\n> Body'
    const unknown = '> [!Unregistered]\n> Plain'
    const tip = parser.render(builtin)
    const note = parser.render(custom, env)
    const plain = mdit().render(unknown)
    assert.ok(note.startsWith('<section class="sc-note">\n'))
    assert.strictEqual(parser.render([builtin, custom, unknown].join('\n\n'), env), tip + note + plain)
    assert.deepStrictEqual([...env.semanticContainerGitHubCandidateLineSet], [0, 3])
    assert.strictEqual(parser.render([custom, builtin].join('\n\n'), env), note + tip)
    assert.strictEqual(parser.render('> > [!Board]\n> > Body', env),
      '<blockquote>\n' + note + '</blockquote>\n')
    assert.strictEqual(parser.render(custom), mdit().render(custom))
  }
})

pass = runDirectTest('GitHub markers must be intact, paired and on the first quote line', pass, () => {
  const parser = mdit().use(mditSemanticContainer, { githubTypeContainer: true })
  const plain = mdit()
  const valid = '> [!TIP]\n> body'
  const alert = parser.render(valid)
  for (const source of [
    '> [!TIP］\n> body', '> ［！TIP]\n> body',
    '> ## Heading\n> [!TIP]\n> body',
    '> [!REF]: /url\n> [!TIP]\n> body',
    '> [!NOTE]\n> ===\n> [!TIP]\n> body',
    valid + '\n\n[!TIP]: /link',
  ]) {
    const env = {}
    assert.strictEqual(parser.render(source, env), plain.render(source))
    assert.strictEqual(env.semanticContainerGitHubCandidateLineSet.size, 0)
  }
  assert.strictEqual(parser.render(valid), alert)
  assert.ok(parser.render('> [!TIP] [!TIP]\n> body').includes('<p>[!TIP]\nbody</p>'))
})

pass = runDirectTest('runtime alias cache preserves alternative order and literal separators', pass, () => {
  const parser = mdit().use(mditSemanticContainer)
  const render = (src, aliases) => parser.render(src, { semanticContainerSc: { note: aliases } })
  const source = 'Outer: Inner: body'
  const aliases = ['Outer', 'Outer: Inner']
  const first = render(source, aliases)
  assert.ok(first.includes('class="sc-note-label">Outer<span'))
  assert.ok(render(source, aliases.toReversed()).includes('class="sc-note-label">Outer: Inner<span'))
  assert.strictEqual(render(source, aliases), first)
  assert.ok(render('A: message', ['A', 'BBB']).includes('sc-note'))
  assert.strictEqual(render('A: message', ['A\u0001BBB']), '<p>A: message</p>\n')
})

pass = runDirectTest('sc hide bracket', pass, () => {
  const env = { semanticContainerSc: { notice: '' } }
  const markdown = '---\n\n[Notice] Body.\n\n---\n'
  const html = mdBracketFormat.render(markdown, env)
  const expected = '<section class="sc-notice" role="doc-notice" aria-label="Notice">\n'
    + '<p>Body.</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('sc hide github', pass, () => {
  const env = { semanticContainerSc: { notice: '' } }
  const markdown = '> [!NOTICE]\n> Body.\n'
  const html = mdGitHubAlerts.render(markdown, env)
  const expected = '<section class="sc-notice" role="doc-notice" aria-label="NOTICE">\n'
    + '<p>Body.</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('sc alias conflict warning', pass, () => {
  const env = { semanticContainerSc: { note: 'Notice' } }
  const markdown = '---\n\nNotice. Body.\n\n---\n'
  const html = md.render(markdown, env)
  const expected = '<section class="sc-notice" role="doc-notice">\n'
    + '<p><span class="sc-notice-label">Notice<span class="sc-notice-label-joint">.</span></span> Body.</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
  assert.strictEqual(Array.isArray(env.semanticContainerWarnings), true)
  assert.strictEqual(env.semanticContainerWarnings.length > 0, true)
})

pass = runDirectTest('generic announcement aliases stay roleless when SC tries to rebind them', pass, () => {
  const env = { semanticContainerSc: { notice: 'お知らせ' } }
  const html = md.render('お知らせ：本文。', env)
  const expected = '<section class="sc-information">\n'
    + '<p><span class="sc-information-label">お知らせ<span class="sc-information-label-joint">：</span></span>本文。</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
  assert.deepStrictEqual(env.semanticContainerWarnings, [
    'semanticContainerSc: alias "お知らせ" conflicts with "information" and is ignored for "notice"',
  ])
})

pass = runDirectTest('sc aliases share one same-render conflict owner map', pass, () => {
  const env = { semanticContainerSc: { note: 'Special', warning: 'Special' } }
  const html = md.render('Special. Body.', env)
  const expected = '<section class="sc-note">\n'
    + '<p><span class="sc-note-label">Special<span class="sc-note-label-joint">.</span></span> Body.</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
  assert.deepStrictEqual(env.semanticContainerWarnings, [
    'semanticContainerSc: alias "Special" conflicts with "note" and is ignored for "warning"',
  ])
})

pass = runDirectTest('sc aliases cannot override regex-capable built-in labels', pass, () => {
  const env = {
    semanticContainerSc: {
      note: ['重要情報', '問題1', '関連刊行物'],
      important: '重要事項',
    },
  }
  const html = md.render('重要情報. A.\n\n問題1. B.\n\n関連刊行物. C.\n\n重要事項. D.', env)
  assert.ok(html.includes('class="sc-important"'))
  assert.ok(html.includes('class="sc-problem"'))
  assert.ok(html.includes('class="sc-related-book"'))
  assert.strictEqual(html.includes('class="sc-note"'), false)
  assert.deepStrictEqual(env.semanticContainerWarnings, [
    'semanticContainerSc: alias "重要情報" conflicts with "important" and is ignored for "note"',
    'semanticContainerSc: alias "問題1" conflicts with "problem" and is ignored for "note"',
    'semanticContainerSc: alias "関連刊行物" conflicts with "related-book" and is ignored for "note"',
  ])
})

pass = runDirectTest('pullquote canonical SC key replaces former pull-quote key', pass, () => {
  const env = {
    semanticContainerSc: {
      pullquote: 'Featured quote',
      'pull-quote': 'Legacy custom quote',
    },
  }
  const html = md.render('Featured quote. Body.\n\nLegacy custom quote. Body.\n', env)
  assert.ok(html.includes('<aside class="sc-pullquote" role="doc-pullquote">'))
  assert.ok(html.includes('<span class="sc-pullquote-label">Featured quote'))
  assert.ok(html.includes('<p>Legacy custom quote. Body.</p>'))
  assert.deepStrictEqual(env.semanticContainerWarnings, [
    'semanticContainerSc: unknown semantic "pull-quote" is ignored',
  ])
})

pass = runDirectTest('semanticContainerWarnings reset on env reuse', pass, () => {
  const env = { semanticContainerSc: { note: 'Notice' } }
  md.render('---\n\nNotice. Body.\n\n---\n', env)
  assert.strictEqual(Array.isArray(env.semanticContainerWarnings), true)
  assert.strictEqual(env.semanticContainerWarnings.length > 0, true)

  env.semanticContainerSc = { notice: '特別通知' }
  md.render('---\n\n特別通知：本文。\n\n---\n', env)
  assert.strictEqual(Array.isArray(env.semanticContainerWarnings), true)
  assert.strictEqual(env.semanticContainerWarnings.length, 0)
})

pass = runDirectTest('sc alias via env.meta.sc', pass, () => {
  const env = { meta: { sc: { notice: '特別通知' } } }
  const markdown = '---\n\n特別通知：本文。\n\n---\n'
  const html = md.render(markdown, env)
  assert.strictEqual(html.includes('<section class="sc-notice"'), true)
  assert.strictEqual(html.includes('特別通知'), true)
})

pass = runDirectTest('sc alias via env.frontmatter.sc', pass, () => {
  const env = { frontmatter: { sc: { notice: '特別通知' } } }
  const markdown = '---\n\n特別通知：本文。\n\n---\n'
  const html = md.render(markdown, env)
  const expected = '<section class="sc-notice" role="doc-notice">\n'
    + '<p><span class="sc-notice-label">特別通知<span class="sc-notice-label-joint">：</span></span>本文。</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('semanticContainerSc precedence over env.frontmatter.sc', pass, () => {
  const env = {
    semanticContainerSc: { notice: '先頭入力' },
    frontmatter: { sc: { notice: '後続入力' } },
  }
  const markdown = '---\n\n先頭入力：本文。\n\n---\n'
  const html = md.render(markdown, env)
  assert.strictEqual(html.includes('<section class="sc-notice"'), true)
  assert.strictEqual(html.includes('先頭入力'), true)
})

pass = runDirectTest('sc alias via markdown-it-front-matter (md.frontmatter.sc)', pass, () => {
  const markdown = '---\nsc:\n  notice: "特別通知"\n---\n\n---\n\n特別通知：本文。\n\n---\n'
  const html = mdFrontMatterSc.render(markdown)
  assert.strictEqual(html.includes('<section class="sc-notice"'), true)
  assert.strictEqual(html.includes('特別通知'), true)
})

pass = runDirectTest('frontmatter titlepage via markdown-it-front-matter dotted one-line key', pass, () => {
  const dottedTitlepageHtml = mdFrontMatterSc.render('---\nsc.titlepage: true\n---\n\n# Part 1. A Part\n\nLead.\n\n## 1.1\n')
  assert.strictEqual(dottedTitlepageHtml.includes('<div class="sc-part-titlepage">'), true)
})

pass = runDirectTest('markdown-it-front-matter md.frontmatter.sc does not leak to next render', pass, () => {
  mdFrontMatterSc.render('---\nsc:\n  notice: "特別通知"\n---\n\n---\n\n特別通知：本文。\n\n---\n')
  const html = mdFrontMatterSc.render('---\n\n特別通知：本文。\n\n---\n')
  assert.strictEqual(html.includes('<section class="sc-notice"'), false)
})

pass = runDirectTest('markdown-it-front-matter titlepage control does not leak to next render', pass, () => {
  mdFrontMatterSc.render('---\nsc.titlepage: true\n---\n\n# Chapter 1. A Title\n\nLead.\n')
  const html = mdFrontMatterSc.render('# Chapter 2. Body Heading\n\nBody.\n')
  assert.strictEqual(html.includes('sc-chapter-titlepage'), false)
})

pass = runDirectTest('sc alias via markdown-it-front-matter (md.meta.sc)', pass, () => {
  const markdown = '---\nsc:\n  notice: "特別通知"\n---\n\n---\n\n特別通知：本文。\n\n---\n'
  const html = mdFrontMatterMetaSc.render(markdown)
  assert.strictEqual(html.includes('<section class="sc-notice"'), true)
  assert.strictEqual(html.includes('特別通知'), true)
})

pass = runDirectTest('markdown-it-front-matter md.meta.sc does not leak to next render', pass, () => {
  mdFrontMatterMetaSc.render('---\nsc:\n  notice: "特別通知"\n---\n\n---\n\n特別通知：本文。\n\n---\n')
  const html = mdFrontMatterMetaSc.render('---\n\n特別通知：本文。\n\n---\n')
  assert.strictEqual(html.includes('<section class="sc-notice"'), false)
})

pass = runDirectTest('block hr candidates are collected', pass, () => {
  const env = {}
  md.render('---\n\nNotice. Body.\n\n---\n', env)
  assert.strictEqual(Array.isArray(env.semanticContainerHrCandidates), true)
  assert.strictEqual(env.semanticContainerHrCandidates.length > 0, true)
  assert.strictEqual(env.semanticContainerHrCandidates[0].hrType, '-')
  assert.strictEqual(env.semanticContainerHrCandidates[0].openHrLine, 0)
  assert.strictEqual(env.semanticContainerHrCandidates[0].startLine, 2)
  assert.strictEqual(env.semanticContainerHrCandidates[0].endHrLine, 4)
  assert.strictEqual(env.semanticContainerHrCandidateKeySet instanceof Set, true)
  assert.strictEqual(env.semanticContainerHrCandidateKeySet.has('2:-'), true)
})

pass = runDirectTest('block hr candidates reset on env reuse', pass, () => {
  const env = {}
  md.render('---\n\nNotice. Body.\n\n---\n', env)
  assert.strictEqual(env.semanticContainerHrCandidates.length > 0, true)
  assert.strictEqual(env.semanticContainerHrCandidateKeySet.size > 0, true)
  md.render('A paragraph only.\n', env)
  assert.strictEqual(Array.isArray(env.semanticContainerHrCandidates), true)
  assert.strictEqual(env.semanticContainerHrCandidates.length, 0)
  assert.strictEqual(env.semanticContainerHrCandidateKeySet instanceof Set, true)
  assert.strictEqual(env.semanticContainerHrCandidateKeySet.size, 0)
})

pass = runDirectTest('block hr candidates normalize setext underline to the next actual hr', pass, () => {
  const env = {}
  mdRequireHrAtOneParagraph.render('---\n\nNotice. Body.\n\nSubhead\n---\n\n---\n', env)
  assert.strictEqual(Array.isArray(env.semanticContainerHrCandidates), true)
  assert.strictEqual(env.semanticContainerHrCandidates.length, 1)
  assert.strictEqual(env.semanticContainerHrCandidates[0].startLine, 2)
  assert.strictEqual(env.semanticContainerHrCandidates[0].endHrLine, 7)
  assert.strictEqual(env.semanticContainerHrCandidateKeySet instanceof Set, true)
  assert.strictEqual(env.semanticContainerHrCandidateKeySet.has('2:-'), true)
})

pass = runDirectTest('block hr candidates drop setext underline without an actual closing hr', pass, () => {
  const env = {}
  mdRequireHrAtOneParagraph.render('---\n\nNotice. Body.\n\nSubhead\n---\n', env)
  assert.strictEqual(Array.isArray(env.semanticContainerHrCandidates), true)
  assert.strictEqual(env.semanticContainerHrCandidates.length, 0)
  assert.strictEqual(env.semanticContainerHrCandidateKeySet instanceof Set, true)
  assert.strictEqual(env.semanticContainerHrCandidateKeySet.size, 0)
})

pass = runDirectTest('semantic lead buckets resolve supported regex FIRST sets without fallback scans', pass, () => {
  const semantics = [
    { name: 'bibliography', aliases: ['(参考)?文献'] },
    { name: 'errata', aliases: ['(([0-9]+年)?[0-9]+月[0-9]+日)?訂正'] },
    { name: 'reference', aliases: ['[レリ]ファレンス'] },
  ]
  const { candidatesByLead, fallback } = buildSemanticLeadCandidates(semantics)
  assert.deepStrictEqual(fallback, [])
  assert.strictEqual(candidatesByLead.get('参').includes(0), true)
  assert.strictEqual(candidatesByLead.get('文').includes(0), true)
  assert.strictEqual(candidatesByLead.get('7').includes(1), true)
  assert.strictEqual(candidatesByLead.get('訂').includes(1), true)
  assert.strictEqual(candidatesByLead.get('レ').includes(2), true)
  assert.strictEqual(candidatesByLead.get('リ').includes(2), true)

  const unsupported = buildSemanticLeadCandidates([{ name: 'unknown', aliases: ['.+dynamic'] }])
  assert.deepStrictEqual(unsupported.fallback, [0])
})

pass = runDirectTest('requireHr hr-candidate runner handles standard + bracket mixed', pass, () => {
  const markdown = '---\n\nNotice. Standard body.\n\n---\n\n[Notice] Bracket body.\n\n---\n'
  const html = mdRequireHrBracket.render(markdown)
  const expected = '<section class="sc-notice" role="doc-notice">\n'
    + '<p><span class="sc-notice-label">Notice<span class="sc-notice-label-joint">.</span></span> Standard body.</p>\n'
    + '</section>\n'
    + '<section class="sc-notice" role="doc-notice">\n'
    + '<p><span class="sc-notice-label"><span class="sc-notice-label-joint">[</span>Notice<span class="sc-notice-label-joint">]</span></span> Bracket body.</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('non-requireHr hr candidates are applied once and skip re-apply', pass, () => {
  const mdDefault = mdit().use(mditSemanticContainer)
  const markdown = '---\n\nNotice. Hr body.\n\n---\n\nNotice. One body.\n'
  const html = mdDefault.render(markdown)
  const expected = '<section class="sc-notice" role="doc-notice">\n'
    + '<p><span class="sc-notice-label">Notice<span class="sc-notice-label-joint">.</span></span> Hr body.</p>\n'
    + '</section>\n'
    + '<section class="sc-notice" role="doc-notice">\n'
    + '<p><span class="sc-notice-label">Notice<span class="sc-notice-label-joint">.</span></span> One body.</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('default consecutive one-line containers render as siblings', pass, () => {
  const markdown = 'Notice. First.\n\nNotice. Second.\n'
  const html = md.render(markdown)
  const expected = '<section class="sc-notice" role="doc-notice">\n'
    + '<p><span class="sc-notice-label">Notice<span class="sc-notice-label-joint">.</span></span> First.</p>\n'
    + '</section>\n'
    + '<section class="sc-notice" role="doc-notice">\n'
    + '<p><span class="sc-notice-label">Notice<span class="sc-notice-label-joint">.</span></span> Second.</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runSemanticCatalogTests(pass, runDirectTest, md)

pass = runDirectTest('github candidate lines are collected and reset on env reuse', pass, () => {
  const env = {}
  mdGitHubAlerts.render('> [!NOTE]\n> body\n', env)
  assert.strictEqual(env.semanticContainerGitHubCandidateLineSet instanceof Set, true)
  assert.strictEqual(env.semanticContainerGitHubCandidateLineSet.has(0), true)

  mdGitHubAlerts.render('Paragraph only.\n', env)
  assert.strictEqual(env.semanticContainerGitHubCandidateLineSet instanceof Set, true)
  assert.strictEqual(env.semanticContainerGitHubCandidateLineSet.size, 0)
})

pass = runDirectTest('nested github alerts keep enclosing ranges after inner token growth', pass, () => {
  const markdown = '> [!NOTE]\n> Outer body.\n>\n> > [!WARNING]\n> > Inner body.\n> > More.\n>\n> Outer end.\n'
  const html = mdGitHubAlerts.render(markdown)
  const expected = '<section class="sc-note">\n'
    + '<p><strong class="sc-note-label"><span class="sc-note-label-joint">[</span>NOTE<span class="sc-note-label-joint">]</span></strong></p>\n'
    + '<p>Outer body.</p>\n'
    + '<section class="sc-warning" role="doc-notice">\n'
    + '<p><strong class="sc-warning-label"><span class="sc-warning-label-joint">[</span>WARNING<span class="sc-warning-label-joint">]</span></strong></p>\n'
    + '<p>Inner body.\nMore.</p>\n'
    + '</section>\n'
    + '<p>Outer end.</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('nested hr candidate groups keep enclosing github ranges after token growth', pass, () => {
  const markdown = '> [!NOTE]\n> Outer.\n>\n> * * *\n>\n> Notice. One.\n>\n> * * *\n>\n> Notice. Two.\n>\n> * * *\n>\n> End.\n'
  const html = mdGitHubAlerts.render(markdown)
  const expected = '<section class="sc-note">\n'
    + '<p><strong class="sc-note-label"><span class="sc-note-label-joint">[</span>NOTE<span class="sc-note-label-joint">]</span></strong></p>\n'
    + '<p>Outer.</p>\n'
    + '<section class="sc-notice" role="doc-notice">\n'
    + '<p><span class="sc-notice-label">Notice<span class="sc-notice-label-joint">.</span></span> One.</p>\n'
    + '</section>\n'
    + '<section class="sc-notice" role="doc-notice">\n'
    + '<p><span class="sc-notice-label">Notice<span class="sc-notice-label-joint">.</span></span> Two.</p>\n'
    + '</section>\n'
    + '<p>End.</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('hidden labels never reclassify the rest of the same paragraph or heading', pass, () => {
  const parser = mdit().use(mditAttrs).use(mditSemanticContainer, {
    allowBracketJoint: true, headingSectionContainer: true, labelControl: true,
  })
  for (const lead of ['Lead. ', '[Lead] ']) {
    assert.strictEqual(parser.render(lead + 'Note: hello\n\nNext'),
      '<div class="sc-lead">\n<p>Note: hello</p>\n</div>\n<p>Next</p>\n')
    assert.strictEqual(parser.render('## ' + lead + 'Note: title\n\nText\n\n## Next'),
      '<div class="sc-lead">\n<h2>Note: title</h2>\n<p>Text</p>\n</div>\n<h2>Next</h2>\n')
  }
  assert.strictEqual(parser.render('Note: [Tip] text {label=""}\n\nNext'),
    '<section class="sc-note" aria-label="Note">\n<p>[Tip] text</p>\n</section>\n<p>Next</p>\n')
})

pass = runDirectTest('semantic headings stay inside their parent and close from the inside out', pass, () => {
  const parser = mdit().use(mditAttrs).use(mditSemanticContainer, {
    headingSectionContainer: true, allowBracketJoint: true, githubTypeContainer: true,
    githubTypeInlineLabel: true, githubTypeInlineLabelHeadingMixin: true,
  })
  const nested = '## Note: outer\n\n### [Tip] sub\n\n#### Lead. child\n\nText'
  for (const tail of ['', '\n\n## Next']) {
    const html = parser.render(nested + tail)
    assert.ok(html.endsWith('<h4>child</h4>\n<p>Text</p>\n</div>\n</aside>\n</section>\n'
      + (tail ? '<h2>Next</h2>\n' : '')))
  }

  const wrapped = '---\n\n## Note: Outer\n\n### Tip: sub\n\nText\n\n---\n\nOutside'
  const tokens = parser.parse(wrapped, {})
  assert.ok(parser.renderer.render(tokens, parser.options, {}).endsWith(
    '<p>Text</p>\n</aside>\n</section>\n<p>Outside</p>\n'))
  assert.deepStrictEqual(tokens.filter(t => t.type === 'html_block').map(t => t.map),
    [[0, 1], [4, 5], [6, 7], [8, 9]])

  const child = parser.render('## Note: outer\n\n---\n\n## Tip: inner\n\n---\n\nMore\n\n## End')
  assert.ok(child.endsWith('</aside>\n<p>More</p>\n</section>\n<h2>End</h2>\n'))
  // A leaked close between an unmatched rule and its heading used to
  // turn the latter into an unrelated standalone section.
  const prefix = '___\n\n[Tip] inline\n\n## Warning: inner\n\n___\n\nNext\n\n'
  const tail = '---\n\n## Note: Head {label=""}\n\n***\n\nOther'
  assert.strictEqual(parser.render(prefix + tail), parser.render(prefix) + parser.render(tail))
  const mixed = parser.render('> [!NOTE]\n> ## Tip: title {#h}\n> text\n\nOutside')
  assert.match(mixed, /<h2 id="h"><strong class="sc-note-label">.*<\/strong> Tip: title<\/h2>/)
  assert.ok(!mixed.includes('sc-tip'))
})

pass = runDirectTest('mixed block edits keep source maps, siblings and the original token array', pass, () => {
  const parser = mdit().use(mditAttrs).use(mditSemanticContainer, {
    githubTypeContainer: true, allowBracketJoint: true, labelControl: true,
  })
  const markdown = [
    '---', 'Note: outer',
    '> [!TIP]\n> before\n>\n> > [!WARNING]\n> > ## Inside {.inner label=""}\n> > text\n>\n> after',
    '---', '[Note] second', '---', 'Separator',
    'Note: one', '[Note] two',
    '> [!TIP]\n> ## Last {label=""}\n> final',
    'Outside',
  ].join('\n\n') + '\n\n'
  let original
  parser.core.ruler.before('semantic_container', 'capture_blocks', state => {
    original = state.tokens
  })
  const tokens = parser.parse(markdown, {})
  assert.strictEqual(tokens, original)
  assert.deepStrictEqual(tokens.filter(t => t.type === 'html_block').map(t => t.map), [
    [0, 1], [4, 12], [7, 10], [9, 10], [11, 12], [13, 14],
    [13, 14], [17, 18], [21, 22], [21, 22], [23, 24], [23, 24], [25, 28], [27, 28],
  ])
  const html = parser.renderer.render(tokens, parser.options, {})
  assert.ok(html.includes('<p>before</p>\n<section class="sc-warning" role="doc-notice" aria-label="WARNING">\n'
    + '<h2 class="inner">Inside</h2>\n<p>text</p>\n</section>\n<p>after</p>\n</aside>\n</section>\n'))
  assert.ok(html.endsWith('<h2>Last</h2>\n<p>final</p>\n</aside>\n<p>Outside</p>\n'))
  assert.strictEqual(parser.render(markdown.repeat(32)), html.repeat(32))
})

pass = runDirectTest('dense containers avoid repeated splices of the document array', pass, () => {
  const parser = mdit().use(mditSemanticContainer, {
    githubTypeContainer: true, allowBracketJoint: true, headingSectionContainer: true,
  })
  const unit = '---\n\nNote: one\n\n---\n\n[Tip] two\n\n---\n\n'
    + '> [!NOTE]\n> body\n\nNote: three\n\n[Note] four\n\n> [!TIP]\n> ## Heading\n\nEnd\n\n'
    + '## Note: outer\n\n### [Tip] inner\n\nLead. child\n\n## Warning: next\n\nTail\n\n## End\n\n'
  const expected = parser.render(unit)
  assert.ok(expected.includes('<p>child</p>\n</div>\n</aside>\n</section>\n<section class="sc-warning"'))
  let splices = 0
  parser.core.ruler.before('semantic_container', 'count_block_splices', state => {
    // Instrument only this render's block array. Inline tokens are independent.
    Object.defineProperty(state.tokens, 'splice', {
      value(...args) {
        splices++
        return Array.prototype.splice.apply(this, args)
      },
    })
  })
  assert.strictEqual(parser.render(unit.repeat(64)), expected.repeat(64))
  assert.strictEqual(splices, 0)
})

pass = runDirectTest('semantic core rule is after text_join and after curly_attributes when attrs is used', pass, () => {
  const mdOrder = mdit().use(mditAttrs).use(mditSemanticContainer)
  const names = mdOrder.core.ruler.__rules__.map((rule) => rule.name)
  const semanticIndex = names.indexOf('semantic_container')
  const textJoinIndex = names.indexOf('text_join')
  const attrsIndex = names.indexOf('curly_attributes')
  assert.strictEqual(semanticIndex > -1, true)
  assert.strictEqual(textJoinIndex > -1, true)
  assert.strictEqual(attrsIndex > -1, true)
  assert.strictEqual(semanticIndex > textJoinIndex, true)
  assert.strictEqual(semanticIndex > attrsIndex, true)
})

pass = runDirectTest('semantic core rule falls back to inline anchor when text_join rule is absent', pass, () => {
  const mdOrder = mdit()
  mdOrder.core.ruler.__rules__ = mdOrder.core.ruler.__rules__.filter((rule) => rule.name !== 'text_join')
  mdOrder.use(mditSemanticContainer)
  const names = mdOrder.core.ruler.__rules__.map((rule) => rule.name)
  const semanticIndex = names.indexOf('semantic_container')
  const inlineIndex = names.indexOf('inline')
  assert.strictEqual(names.includes('text_join'), false)
  assert.strictEqual(semanticIndex > -1, true)
  assert.strictEqual(inlineIndex > -1, true)
  assert.strictEqual(semanticIndex > inlineIndex, true)
})

pass = runDirectTest('hr-sandwiched headings can match semantic labels without joints by default', pass, () => {
  const html = md.render('---\n\n## 動作環境\n\n本文\n\n---\n')
  const expected = '<section class="sc-requirements">\n'
    + '<h2><span class="sc-requirements-label">動作環境</span></h2>\n'
    + '<p>本文</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)

  const partialHtml = md.render('---\n\n## 動作環境について\n\n本文\n\n---\n')
  assert.strictEqual(partialHtml, '<hr>\n<h2>動作環境について</h2>\n<p>本文</p>\n<hr>\n')

  const hiddenLabelHtml = md.render('---\n\n## Lead\n\nBody\n\n---\n')
  assert.strictEqual(hiddenLabelHtml, '<hr>\n<h2>Lead</h2>\n<p>Body</p>\n<hr>\n')
})

pass = runDirectTest('requireHeadingLabelJoint and deny semantics keep jointless heading matching opt-out paths', pass, () => {
  const markdown = '---\n\n## 動作環境\n\n本文\n\n---\n'
  assert.strictEqual(
    mdRequireHeadingLabelJoint.render(markdown),
    '<hr>\n<h2>動作環境</h2>\n<p>本文</p>\n<hr>\n'
  )
  assert.strictEqual(
    mdHeadingLabelWithoutJointDenyRequirements.render(markdown),
    '<hr>\n<h2>動作環境</h2>\n<p>本文</p>\n<hr>\n'
  )
  assert.strictEqual(
    mdHeadingLabelWithoutJointDenyRequirements.render('---\n\n## 更新履歴\n\n本文\n\n---\n'),
    '<section class="sc-updates">\n'
      + '<h2><span class="sc-updates-label">更新履歴</span></h2>\n'
      + '<p>本文</p>\n'
      + '</section>\n'
  )
  assert.strictEqual(
    mdHeadingLabelWithoutJointDenyUpdatesString.render('---\n\n## 更新履歴\n\n本文\n\n---\n'),
    '<hr>\n<h2>更新履歴</h2>\n<p>本文</p>\n<hr>\n'
  )
  assert.strictEqual(
    mdRequireHrAtOneParagraph.render(markdown),
    '<section class="sc-requirements">\n'
      + '<h2><span class="sc-requirements-label">動作環境</span></h2>\n'
      + '<p>本文</p>\n'
      + '</section>\n'
  )
  assert.strictEqual(
    mdHeadingSection.render('## 動作環境\n\n本文\n'),
    '<h2>動作環境</h2>\n<p>本文</p>\n'
  )
  assert.strictEqual(
    mdLabelControl.render('---\n\n## 動作環境 {label="実行環境"}\n\n本文\n\n---\n'),
    '<section class="sc-requirements">\n'
      + '<h2><span class="sc-requirements-label">実行環境</span></h2>\n'
      + '<p>本文</p>\n'
      + '</section>\n'
  )
})

pass = runDirectTest('duplicate plugin use is ignored without duplicate transforms', pass, () => {
  const markdown = '---\n\nNotice. Body.\n\n---\n'
  const mdSingle = mdit().use(mditSemanticContainer)
  const mdDouble = mdit()
    .use(mditSemanticContainer)
    .use(mditSemanticContainer, { githubTypeContainer: true })

  assert.strictEqual(mdDouble.render(markdown), mdSingle.render(markdown))
  assert.strictEqual(
    mdDouble.core.ruler.__rules__.filter((rule) => rule.name === 'semantic_container').length,
    1
  )
  assert.strictEqual(
    mdDouble.block.ruler.__rules__.filter((rule) => rule.name === 'semantic_container_hr_candidates').length,
    1
  )
  assert.strictEqual(mdDouble.render('> [!NOTE]\n> Body.\n').includes('<section class="sc-note"'), false)
})

pass = runDirectTest('unknown and invalid options keep tolerant normalization', pass, () => {
  const mdTolerant = mdit().use(mditSemanticContainer, {
    allowBracketJoint: true,
    bracketLabelJointMode: 'strip',
    typoOption: true,
  })
  const html = mdTolerant.render('---\n\n[Notice] Body.\n\n---\n')
  assert.strictEqual(html.includes('<span class="sc-notice-label-joint">[</span>'), true)
})

pass = runDirectTest('invalid truthy boolean options fall back to disabled behavior', pass, () => {
  const invalid = {
    requireHrAtOneParagraph: 'false',
    requireHeadingLabelJoint: 'false',
    headingSectionContainer: 'false',
    removeJointAtLineEnd: 'false',
    allowBracketJoint: 'false',
    githubTypeContainer: 'false',
    labelControl: 'false',
  }
  const mdInvalid = mdit().use(mditSemanticContainer, invalid)
  assert.strictEqual(mdInvalid.render('Notice. Body.\n').includes('<section class="sc-notice"'), true)
  assert.strictEqual(mdInvalid.render('[Notice] Body.\n').includes('<section class="sc-notice"'), false)
  assert.strictEqual(mdInvalid.render('> [!NOTE]\n> Body.\n').includes('<section class="sc-note"'), false)
  assert.strictEqual(mdInvalid.render('## Notice.\n\nBody.\n').includes('<section class="sc-notice"'), false)
  assert.strictEqual(
    mdInvalid.render('---\n\n## 動作環境\n\n本文\n\n---\n').includes('<section class="sc-requirements"'),
    true
  )
})

pass = runDirectTest('invalid languages fall back to the default Japanese locale', pass, () => {
  const mdInvalidLanguages = mdit().use(mditSemanticContainer, { languages: { locale: 'ja' } })
  assert.strictEqual(mdInvalidLanguages.render('注意：本文。\n').includes('<section class="sc-caution"'), true)
})

pass = runDirectTest('semantic builds do not share mutable attribute arrays', pass, () => {
  const first = buildSemantics([])
  const abstract = first.find((sem) => sem.name === 'abstract')
  abstract.attrs[0][1] = 'mutated-role'
  const second = buildSemantics([])
  assert.strictEqual(second.find((sem) => sem.name === 'abstract').attrs[0][1], 'doc-abstract')
})

pass = runDirectTest('detection priority keeps github alerts deterministic over other modes', pass, () => {
  const mdPriority = mdit().use(mditSemanticContainer, {
    allowBracketJoint: true,
    githubTypeContainer: true,
  })
  const html = mdPriority.render('> [!NOTE]\n> Body.\n')
  const sectionCount = (html.match(/<section class=\"sc-note\"/g) || []).length
  assert.strictEqual(sectionCount, 1)
  assert.strictEqual(html.includes('<strong class="sc-note-label">'), true)
})

pass = runDirectTest('githubTypeInlineLabelJoint is ignored when githubTypeInlineLabel is false', pass, () => {
  const mdGitHubSeparateAutoJoint = mdit().use(mditAttrs).use(mditSemanticContainer, {
    githubTypeContainer: true,
    githubTypeInlineLabelJoint: 'auto',
    labelControl: true,
  })
  const html = mdGitHubSeparateAutoJoint.render('> [!NOTE]\n> Body text. {label="重要メモ"}\n')
  const expected = '<section class="sc-note">\n'
    + '<p><strong class="sc-note-label">重要メモ</strong></p>\n'
    + '<p>Body text.</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('githubTypeInlineLabelHeadingMixin is ignored when githubTypeInlineLabel is false', pass, () => {
  const mdGitHubSeparateHeadingMixin = mdit().use(mditSemanticContainer, {
    githubTypeContainer: true,
    githubTypeInlineLabelHeadingMixin: true,
  })
  const html = mdGitHubSeparateHeadingMixin.render('> [!NOTE]\n>\n> ## Heading\n> Body\n')
  const expected = '<section class="sc-note">\n'
    + '<p><strong class="sc-note-label"><span class="sc-note-label-joint">[</span>NOTE<span class="sc-note-label-joint">]</span></strong></p>\n'
    + '<h2>Heading</h2>\n'
    + '<p>Body</p>\n'
    + '</section>\n'
  assert.strictEqual(html, expected)
})

pass = runDirectTest('cjk/attrs plugin order keeps rendered output stable', pass, () => {
  const markdown = '---\n\nNotice. これは\nテストです。 {label="通知"}\n\n---\n'
  const mdA = mdit().use(mditAttrs).use(mditCjkBreaks).use(mditSemanticContainer, { labelControl: true })
  const mdB = mdit().use(mditSemanticContainer, { labelControl: true }).use(mditAttrs).use(mditCjkBreaks)
  const mdC = mdit().use(mditCjkBreaks).use(mditSemanticContainer, { labelControl: true }).use(mditAttrs)
  const htmlA = mdA.render(markdown)
  const htmlB = mdB.render(markdown)
  const htmlC = mdC.render(markdown)
  assert.strictEqual(htmlA, htmlB)
  assert.strictEqual(htmlA, htmlC)
})

pass = runDirectTest('standard container html_block maps are propagated from hr bounds', pass, () => {
  const tokens = md.parse('---\n\nNotice. Body.\n\n---\n', {})
  const htmlBlocks = tokens.filter((token) => token.type === 'html_block')
  const open = htmlBlocks.find((token) => token.content.startsWith('<section class="sc-notice"'))
  const close = htmlBlocks.find((token) => token.content.startsWith('</section>'))
  assert.strictEqual(!!open, true)
  assert.strictEqual(!!close, true)
  assert.deepStrictEqual(open.map, [0, 1])
  assert.deepStrictEqual(close.map, [4, 5])
})

pass = runDirectTest('github container html_block maps are present', pass, () => {
  const tokens = mdGitHubAlerts.parse('> [!NOTE]\n> body\n', {})
  const htmlBlocks = tokens.filter((token) => token.type === 'html_block')
  const open = htmlBlocks.find((token) => token.content.startsWith('<section class="sc-note"'))
  const close = htmlBlocks.find((token) => token.content.startsWith('</section>'))
  assert.strictEqual(!!open, true)
  assert.strictEqual(!!close, true)
  assert.strictEqual(Array.isArray(open.map), true)
  assert.strictEqual(Array.isArray(close.map), true)
  assert.strictEqual(open.map[0] <= open.map[1], true)
  assert.strictEqual(close.map[0] <= close.map[1], true)
})

pass = runDirectTest('attrs integration: ' + attrsHost, pass, () => runAttrsIntegration(mditAttrs))
pass = runDirectTest('renderer-fence integration: ' + attrsHost, pass, () => runRendererFenceIntegration(mditAttrs))

if (pass) {
  console.log('Passed all test.')
} else {
  process.exitCode = 1
}
