import { escapeHtmlForAttr, resolveLabelControl } from './label-control.js'

const resolveContainerMaps = (tokens, rs, re, hrType) => {
  const start = hrType && tokens[rs - 1]?.type === 'hr' ? tokens[rs - 1] : tokens[rs]
  const startMap = start?.map || null
  if (hrType && tokens[re]?.type === 'hr') return { startMap, endMap: tokens[re].map }
  for (let i = re - 1; i >= rs; i--) {
    if (tokens[i]?.map) return { startMap, endMap: tokens[i].map }
  }
  return { startMap, endMap: null }
}

const createContainerStartToken = (state, sem, hideLabel, fallbackAriaLabel, map, source) => {
  const sToken = new state.Token('html_block', '', 0)
  let content = '<' + sem.tag
  // Keep identity and styling on the block being replaced. Never parse
  // markup here or let source attributes override catalog roles.
  const extraClass = source?.attrGet('class')
  const id = source?.attrGet('id')
  content += ' class="' + sem.className + (extraClass ? ' ' + escapeHtmlForAttr(state, extraClass) : '') + '"'
  if (id) content += ' id="' + escapeHtmlForAttr(state, id) + '"'

  for (let i = 0; i < sem.attrs.length; i++) {
    const [key, value] = sem.attrs[i]
    content += ' ' + key + '="' + escapeHtmlForAttr(state, value) + '"'
  }

  if (hideLabel && !sem.hasAriaLabel && sem.tag !== 'div') {
    content += ' aria-label="' + escapeHtmlForAttr(state, fallbackAriaLabel) + '"'
  }

  sToken.content = content + '>\n'
  sToken.block = true
  if (map) {
    sToken.map = [map[0], map[1]]
  }
  return sToken
}

const createContainerEndToken = (state, sem, map) => {
  const eToken = new state.Token('html_block', '', 0)
  eToken.content = '</' + sem.tag + '>\n'
  eToken.block = true
  if (map) {
    eToken.map = [map[0], map[1]]
  }
  return eToken
}

const createContainerTokens = (state, sem, hideLabel, name, maps, source, boundaries) => {
  const start = createContainerStartToken(state, sem, hideLabel, name, maps.startMap, source)
  const end = createContainerEndToken(state, sem, maps.endMap)
  // Track only our own wrappers, without annotating user tokens or matching raw HTML.
  if (boundaries) {
    boundaries.set(start, 1)
    boundaries.set(end, -1)
  }
  return { start, end }
}

// Edits are disjoint and in source order. Keep the original token array:
// compact deletions to the left, then make room for insertions from the right.
// This also preserves the order of adjacent wrappers at a shared boundary.
const applyBlockEdits = (tokens, edits) => {
  if (!edits.length) return
  if (edits.length === 1) {
    const { index, remove, insert } = edits[0]
    tokens.splice(index, remove, ...insert)
    return
  }

  let removed = 0
  let added = 0
  let read = 0
  for (const edit of edits) {
    if (edit.remove) {
      if (removed) {
        for (; read < edit.index; read++) tokens[read - removed] = tokens[read]
      }
      read = edit.index + edit.remove
      removed += edit.remove
    } else {
      edit.index -= removed
      added += edit.insert.length
    }
  }
  if (removed) {
    for (; read < tokens.length; read++) tokens[read - removed] = tokens[read]
  }

  read = tokens.length - removed
  let write = read + added
  tokens.length = write
  for (let i = edits.length - 1; i >= 0 && write > read; i--) {
    const { index, insert } = edits[i]
    if (!insert.length) continue
    while (read > index) tokens[--write] = tokens[--read]
    for (let j = insert.length - 1; j >= 0; j--) tokens[--write] = insert[j]
  }
}

// Standard, bracket and titlepage ranges share the same block boundaries.
// Only the legacy forward walk has offsets from earlier shared rules.
const wrapContainer = (state, sem, sc, hrType, sci, opt, edits) => {
  const tokens = state.tokens
  const offset = sci > 1 ? sci - 1 : 0
  const rs = sc.range[0] + offset
  const re = sc.range[1] + offset
  const inline = tokens[rs + 1]
  const control = !sc.isHeadingTitlepage && opt.labelControl
    ? resolveLabelControl(tokens[rs], inline, undefined, opt.labelControlInlineFallback)
    : null
  const hideLabel = !sc.isHeadingTitlepage && (control ? control.hide : sem.hideLabel || !!opt.scHideSet?.has(sem.name))
  const labelText = control && !control.hide ? control.value : sc.actualName
  const maps = resolveContainerMaps(tokens, rs, re, hrType)
  const source = sc.openHr?.attrs?.length ? sc.openHr : sc.closeHr
  // Deferred wrappers are invisible to subsequent range scans in this walk.
  const deferred = sci === -1 && edits && (tokens[rs].type === 'heading_open'
    || (re === rs + 3 && tokens[rs + 2]?.type === 'paragraph_close'))
  const { start, end } = createContainerTokens(state, sem, hideLabel, sc.actualName, maps, source,
    deferred ? null : opt.headingBoundaries)

  if (sci !== -1) {
    tokens[re] = end
    if (!sc.continued) {
      tokens[rs - 1] = start
    } else if (edits) {
      edits.push({ index: rs, remove: 0, insert: [start] })
    } else {
      tokens.splice(rs, 0, start)
    }
  } else if (deferred) {
    edits.push({ index: rs, remove: 0, insert: [start] }, { index: re, remove: 0, insert: [end] })
  } else {
    // Frontmatter titlepages must be visible to the subsequent walker.
    tokens.splice(re, 0, end)
    tokens.splice(rs, 0, start)
  }
  return { inline, hideLabel, labelText }
}

export { resolveContainerMaps, createContainerTokens, wrapContainer, applyBlockEdits }
