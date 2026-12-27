import { createCachedLabelMatcher } from './semantic-alias.js'
import { resolveLabelControl } from './label-control.js'
import { resolveContainerMaps, createContainerTokens } from './container-token.js'
import { resolveAutoJointLabelStyle } from './label-style.js'
import { createTextToken, createWrappedLabelTokens, createBracketWrappedLabelTokens } from './label-token-builder.js'

const createGitHubTypeContainer = (semantics, semanticLeadCandidates) => {
  const CODE_TAB = 9
  const CODE_LF = 10
  const CODE_VTAB = 11
  const CODE_FF = 12
  const CODE_CR = 13
  const CODE_SPACE = 32
  const CODE_LEFT_BRACKET = 91
  const CODE_BANG = 33
  const CODE_FULLWIDTH_SPACE = 12288
  const CODE_FULLWIDTH_LEFT_BRACKET = 65339
  const CODE_FULLWIDTH_BANG = 65281
  const isTrimWhitespaceCode = (code) => (
    code === CODE_SPACE
    || code === CODE_TAB
    || code === CODE_LF
    || code === CODE_VTAB
    || code === CODE_FF
    || code === CODE_CR
    || code === CODE_FULLWIDTH_SPACE
  )
  const trimLeadingWhitespace = (value) => {
    if (!value) return value
    let index = 0
    while (index < value.length && isTrimWhitespaceCode(value.charCodeAt(index))) {
      index++
    }
    return index === 0 ? value : value.slice(index)
  }
  const trimLeadingMarkerWhitespace = (value) => {
    if (!value) return value
    let index = 0
    while (index < value.length) {
      const code = value.charCodeAt(index)
      if (code !== CODE_SPACE && code !== CODE_TAB) break
      index++
    }
    return index === 0 ? value : value.slice(index)
  }
  const hasNonWhitespace = (value) => {
    if (!value) return false
    for (let i = 0; i < value.length; i++) {
      if (!isTrimWhitespaceCode(value.charCodeAt(i))) return true
    }
    return false
  }
  const stripMarker = (value, marker) => trimLeadingWhitespace(trimLeadingMarkerWhitespace(value).slice(marker.length))
  const hasAlertPrefix = (content) => {
    if (!content) return false
    const firstCode = content.charCodeAt(0)
    const secondCode = content.charCodeAt(1)
    if (firstCode === CODE_LEFT_BRACKET) return secondCode === CODE_BANG
    if (firstCode === CODE_FULLWIDTH_LEFT_BRACKET) {
      return secondCode === CODE_BANG || secondCode === CODE_FULLWIDTH_BANG
    }
    return false
  }
  const parseGitHubSemanticMatch = (sn, semanticMatch) => {
    const marker = semanticMatch[0]
    const isFullWidth = marker.charCodeAt(0) === CODE_FULLWIDTH_LEFT_BRACKET
    const closeBracket = isFullWidth ? '］' : ']'
    if (!marker.endsWith(closeBracket)) return null
    return {
      sn,
      marker,
      actualName: semanticMatch[1],
      openBracket: isFullWidth ? '［' : '[',
      closeBracket,
    }
  }
  const match = createCachedLabelMatcher(semantics.map(sem => sem.githubReg), semanticLeadCandidates, parseGitHubSemanticMatch)

  const trimLeadingBreaks = (children) => {
    if (!Array.isArray(children) || children.length === 0) return
    let trimCount = 0
    for (let i = 0; i < children.length; i++) {
      const token = children[i]
      if (!token) {
        trimCount++
        continue
      }
      if (token.type === 'text' && !hasNonWhitespace(token.content)) {
        trimCount++
        continue
      }
      if (token.type === 'softbreak' || token.type === 'hardbreak') {
        trimCount++
        continue
      }
      break
    }
    if (trimCount > 0) {
      children.splice(0, trimCount)
    }
  }
  const cloneMap = (map) => map ? [map[0], map[1]] : null
  const buildGitHubLabelChildren = (state, sem, sc, labelText, labelControl, inlineLabelJointMode) => {
    if (labelControl) {
      const { joint, spacer } = resolveAutoJointLabelStyle(labelText, inlineLabelJointMode === 'auto')
      return {
        children: createWrappedLabelTokens(
          state,
          true,
          sem.labelClass,
          labelText,
          sem.labelJointClass,
          joint
        ),
        spacer,
      }
    }

    return {
      children: createBracketWrappedLabelTokens(
        state,
        true,
        sem.labelClass,
        sem.labelJointClass,
        sc.openBracket,
        labelText,
        sc.closeBracket
      ),
      spacer: ' ',
    }
  }
  const prependInlineLabelWithSpacer = (state, children, labelChildren, spacerText) => {
    const firstContent = children[0]
    if (spacerText && firstContent) {
      if (firstContent.type === 'text') {
        const code = firstContent.content.charCodeAt(0)
        if (code !== CODE_SPACE && code !== CODE_FULLWIDTH_SPACE) {
          firstContent.content = spacerText + firstContent.content
        }
      } else {
        labelChildren.push(createTextToken(state, spacerText))
      }
    }
    children.splice(0, 0, ...labelChildren)
  }
  const matchMarkerParagraph = (inline) => {
    const first = inline.children?.[0]
    if (first?.type !== 'text') return null
    const content = trimLeadingMarkerWhitespace(inline.content)
    if (!hasAlertPrefix(content)) return null
    const semantic = match(content, 2)
    // Only strip a marker still present as text in this render. A shortcut
    // link or formatting can split the raw spelling into other tokens.
    return semantic && trimLeadingMarkerWhitespace(first.content).startsWith(semantic.marker) ? semantic : null
  }
  const checkGitHubAlertsCore = (state, n, sc) => {
    const tokens = state.tokens
    // Usually the marker is the first child. Never borrow a paragraph
    // from another quote while skipping non-paragraph tokens.
    let paragraphOpenIndex = n + 1
    while (paragraphOpenIndex < tokens.length && tokens[paragraphOpenIndex].type !== 'paragraph_open') {
      const type = tokens[paragraphOpenIndex].type
      if (type === 'blockquote_open' || type === 'blockquote_close') return false
      paragraphOpenIndex++
    }
    const inline = tokens[paragraphOpenIndex + 1]
    if (inline?.type !== 'inline' || tokens[paragraphOpenIndex + 2]?.type !== 'paragraph_close') return false
    // A reference definition can disappear, or a setext heading can take
    // the first line. A later paragraph cannot supply the quote's marker.
    const markerLine = tokens[paragraphOpenIndex].map?.[0] ?? inline.map?.[0]
    if (Number.isInteger(markerLine) && markerLine !== tokens[n].map[0]) return false
    const semantic = matchMarkerParagraph(inline)
    if (!semantic) return false

    let depth = 1
    for (let i = paragraphOpenIndex + 2; i < tokens.length; i++) {
      const type = tokens[i].type
      if (type === 'blockquote_open') depth++
      if (type === 'blockquote_close' && --depth === 0) {
        sc.push({
          ...semantic,
          range: [n, i],
          paragraphOpenIndex,
          isGitHubAlert: true,
        })
        return true
      }
    }
    return false
  }

  const setGitHubAlertsSemanticContainer = (state, sc, opt, edits) => {
    const tokens = state.tokens
    const [rs, re] = sc.range
    const sem = semantics[sc.sn]
    const paragraphOpenIndex = sc.paragraphOpenIndex
    const paragraphInlineIndex = paragraphOpenIndex + 1
    const paragraphCloseIndex = paragraphOpenIndex + 2
    const maps = resolveContainerMaps(tokens, rs, re, null)

    const paragraphOpenToken = tokens[paragraphOpenIndex]
    const paragraphInlineToken = tokens[paragraphInlineIndex]
    const paragraphCloseToken = tokens[paragraphCloseIndex]
    const paragraphChildren = paragraphInlineToken.children
    paragraphChildren[0].content = stripMarker(paragraphChildren[0].content, sc.marker)
    paragraphInlineToken.content = stripMarker(paragraphInlineToken.content, sc.marker)
    trimLeadingBreaks(paragraphChildren)

    // attrs can consume a suffix without updating inline.content. Only live
    // children tell us whether a body remains after removing the marker.
    const paragraphControl = opt.labelControl
      ? resolveLabelControl(paragraphOpenToken, paragraphInlineToken, undefined, opt.labelControlInlineFallback)
      : null
    const shouldDropOriginalParagraph = paragraphChildren.every(child => child.type === 'text' && !hasNonWhitespace(child.content))
    const headingIndex = paragraphCloseIndex + 1
    const headingFirst = shouldDropOriginalParagraph && headingIndex + 2 < re
      && tokens[headingIndex].type === 'heading_open'
      && tokens[headingIndex].level === paragraphOpenToken.level
      && tokens[headingIndex + 1].type === 'inline'
      && tokens[headingIndex + 2].type === 'heading_close'
    const mixIntoHeading = opt.githubTypeInlineLabelHeadingMixin && headingFirst
    const labelControl = opt.labelControl && headingFirst
      ? resolveLabelControl(tokens[headingIndex], tokens[headingIndex + 1], undefined, opt.labelControlInlineFallback)
      : paragraphControl
    const hideLabel = labelControl ? labelControl.hide : sem.hideLabel || !!opt.scHideSet?.has(sem.name)
    const { start, end } = createContainerTokens(state, sem, hideLabel, sc.actualName, maps, tokens[rs], opt.headingBoundaries)
    tokens[rs] = start
    tokens[re] = end

    if (!hideLabel) {
      const labelText = labelControl ? labelControl.value : sc.actualName
      const { children: labelChildren, spacer } = buildGitHubLabelChildren(
        state, sem, sc, labelText, labelControl, opt.githubTypeInlineLabelJoint)
      if (!opt.githubTypeInlineLabel) {
        const openMap = paragraphOpenToken?.map || null
        const inlineMap = paragraphInlineToken?.map || openMap
        const closeMap = paragraphCloseToken?.map || openMap
        const labelParagraphOpen = new state.Token('paragraph_open', 'p', 1)
        const labelParagraphInline = new state.Token('inline', '', 0)
        const labelParagraphClose = new state.Token('paragraph_close', 'p', -1)
        if (shouldDropOriginalParagraph) labelParagraphOpen.attrs = paragraphOpenToken.attrs
        labelParagraphOpen.level = paragraphOpenToken.level
        labelParagraphInline.level = paragraphInlineToken.level
        labelParagraphClose.level = paragraphCloseToken.level
        labelParagraphOpen.block = true
        labelParagraphInline.block = true
        labelParagraphClose.block = true
        if (openMap) labelParagraphOpen.map = cloneMap(openMap)
        if (inlineMap) labelParagraphInline.map = cloneMap(inlineMap)
        if (closeMap) labelParagraphClose.map = cloneMap(closeMap)

        labelParagraphInline.children = labelChildren
        labelParagraphInline.content = ''
        if (shouldDropOriginalParagraph) {
          tokens[paragraphOpenIndex] = labelParagraphOpen
          tokens[paragraphInlineIndex] = labelParagraphInline
          tokens[paragraphCloseIndex] = labelParagraphClose
        } else {
          edits.push({ index: paragraphOpenIndex, remove: 0, insert: [labelParagraphOpen, labelParagraphInline, labelParagraphClose] })
        }
      } else if (mixIntoHeading) {
        // The marker paragraph disappears in mixin mode. Its identity
        // belongs to the label, independently of the heading's own attrs.
        const markerId = paragraphOpenToken.attrGet('id')
        const markerClass = paragraphOpenToken.attrGet('class')
        if (markerId) labelChildren[0].attrSet('id', markerId)
        if (markerClass) labelChildren[0].attrJoin('class', markerClass)
        const headingInlineToken = tokens[headingIndex + 1]
        const headingChildren = Array.isArray(headingInlineToken.children)
          ? headingInlineToken.children
          : (headingInlineToken.children = [])
        prependInlineLabelWithSpacer(state, headingChildren, labelChildren, spacer)
        if (opt.headingSectionContainer) {
          opt.mixedHeadings ??= new Set()
          opt.mixedHeadings.add(tokens[headingIndex])
        }
      } else {
        prependInlineLabelWithSpacer(state, paragraphChildren, labelChildren, spacer)
      }
    }

    if (shouldDropOriginalParagraph && (hideLabel || mixIntoHeading)) {
      edits.push({ index: paragraphOpenIndex, remove: 3, insert: [] })
    }
  }

  const githubAlertsBlock = (state, start, _end, silent) => {
    if (silent) return false
    if (state.sCount[start] - state.blkIndent >= 4) return false

    const pos = state.bMarks[start] + state.tShift[start]
    if (pos >= state.eMarks[start]) return false

    if (state.src.charCodeAt(pos) !== 0x3E) return false

    const firstLineContent = state.src.slice(pos + 1, state.eMarks[start])
    // Runtime aliases are resolved in core, after front matter is available.
    if (!hasAlertPrefix(trimLeadingMarkerWhitespace(firstLineContent))) return false

    const env = state.env || (state.env = {})
    const lineSet = env.semanticContainerGitHubCandidateLineSet instanceof Set
      ? env.semanticContainerGitHubCandidateLineSet
      : (env.semanticContainerGitHubCandidateLineSet = new Set())
    lineSet.add(start)

    // Let the native blockquote rule parse tokens.
    return false
  }

  return { checkGitHubAlertsCore, setGitHubAlertsSemanticContainer, githubAlertsBlock }
}

export { createGitHubTypeContainer }
