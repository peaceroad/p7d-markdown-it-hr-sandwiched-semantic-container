import { buildSemantics } from './src/semantics.js'
import { createBracketFormat } from './src/bracket-format.js'
import { createGitHubTypeContainer } from './src/github-type-container.js'
import { compileSemantic, buildExactSemanticLabelRegexes, createCachedLabelMatcher } from './src/semantic-alias.js'
import { buildSemanticLeadCandidates } from './src/semantic-lead.js'
import { createHrBlockCandidateCollector } from './src/semantic-hr-candidates.js'
import { applyBlockEdits } from './src/container-token.js'
import { createStandardContainerApplier } from './src/standard-applier.js'
import { resolveContainerRangeEnd, resolveHeadingSectionRangeEnd } from './src/container-range.js'
import { createFrontmatterTitlepageFinder, createHeadingTitlepageMatcher, setHeadingTitlepageContainer } from './src/heading-titlepage.js'

const STRONG_MARK_GLOBAL_REG = /[*_]{2}/g
const MATCH_CACHE_MAX = 256
const SC_ENGINE_CACHE_MAX = 32
const BASE_ALIAS_OWNER_CACHE_MAX = 256
const INSTALL_SENTINEL = Symbol.for('@peaceroad/markdown-it-hr-sandwiched-semantic-container:installed')
const CODE_STAR = 42
const CODE_MINUS = 45
const CODE_UNDERSCORE = 95
const CODE_DOT = 46
const CODE_COLON = 58
const CODE_LEFT_BRACKET = 91
const CODE_LF = 10
const CODE_CR = 13
const CODE_FULLWIDTH_SPACE = 12288
const CODE_FULLWIDTH_LEFT_BRACKET = 65339
const CODE_FULLWIDTH_COLON = 65306
const CODE_IDEOGRAPHIC_FULL_STOP = 12290
const CODE_FULLWIDTH_DOT = 65294
const SEMANTIC_PREFIX_SCAN_MAX = 96
const HR_CANDIDATE_KEY_SEP = ':'
const EMPTY_RUNTIME_PLAN = Object.freeze({
  hrStartLineKeySet: null,
  hrCandidates: null,
  githubCandidateLineSet: null,
})
const isAsciiAlnum = (code) => (code >= 48 && code <= 57) || (code >= 65 && code <= 90) || (code >= 97 && code <= 122)
const isPotentialLabelLeadCode = (code) => code === CODE_STAR || code === CODE_UNDERSCORE || code >= 128 || isAsciiAlnum(code)
const hasOwn = (obj, key) => !!obj && Object.prototype.hasOwnProperty.call(obj, key)
const isStandardContainerLeadToken = (tokenType) => tokenType === 'paragraph_open' || tokenType === 'heading_open'
const hasSemanticJointInPrefix = (content, startIndex) => {
  const end = Math.min(content.length, startIndex + SEMANTIC_PREFIX_SCAN_MAX)
  for (let i = startIndex; i < end; i++) {
    const code = content.charCodeAt(i)
    if (
      code === CODE_COLON
      || code === CODE_DOT
      || code === CODE_FULLWIDTH_SPACE
      || code === CODE_FULLWIDTH_COLON
      || code === CODE_IDEOGRAPHIC_FULL_STOP
      || code === CODE_FULLWIDTH_DOT
    ) {
      return true
    }
    if (code === CODE_LF || code === CODE_CR) break
  }
  return false
}

const parseBooleanFlag = (value) => (
  value === true
  || value === 1
  || value === '1'
  || (typeof value === 'string' && value.trim().toLowerCase() === 'true')
)

const buildSemanticNameMap = (semantics) => {
  const semanticNameByLower = new Map()
  for (let i = 0; i < semantics.length; i++) {
    const name = semantics[i]?.name
    if (!name) continue
    semanticNameByLower.set(name.toLowerCase(), name)
  }
  return semanticNameByLower
}

const createBaseAliasOwnerResolver = (semantics, semanticNameByLower) => {
  const resolvedOwnerCache = new Map()
  let exactSemanticLabelRegexes

  return (value, token) => {
    const canonicalOwner = semanticNameByLower.get(token)
    if (canonicalOwner) return canonicalOwner
    const cachedOwner = resolvedOwnerCache.get(token)
    if (cachedOwner !== undefined) return cachedOwner

    exactSemanticLabelRegexes ??= buildExactSemanticLabelRegexes(semantics)

    let owner = ''
    for (let i = 0; i < exactSemanticLabelRegexes.length; i++) {
      if (!exactSemanticLabelRegexes[i].test(value)) continue
      owner = semantics[i].name
      break
    }

    if (resolvedOwnerCache.size >= BASE_ALIAS_OWNER_CACHE_MAX) {
      const firstKey = resolvedOwnerCache.keys().next().value
      resolvedOwnerCache.delete(firstKey)
    }
    resolvedOwnerCache.set(token, owner)
    return owner
  }
}

const parseScEntry = (rawValue, warnings, semanticName) => {
  if (rawValue === null || rawValue === undefined) {
    return { hide: true, aliases: [] }
  }
  if (typeof rawValue === 'string') {
    const alias = rawValue.trim()
    if (!alias) {
      return { hide: true, aliases: [] }
    }
    return { hide: false, aliases: [alias] }
  }
  if (Array.isArray(rawValue)) {
    const aliases = []
    for (let i = 0; i < rawValue.length; i++) {
      const item = rawValue[i]
      if (item === null || item === undefined) continue
      const alias = String(item).trim()
      if (!alias) continue
      aliases.push(alias)
    }
    return { hide: false, aliases }
  }
  warnings.push('semanticContainerSc: invalid value type for "' + semanticName + '" is ignored')
  return { hide: false, aliases: [] }
}

const resolveSemanticContainerSc = (rawSc, semanticNameByLower, resolveBaseAliasOwner) => {
  if (!rawSc || typeof rawSc !== 'object' || Array.isArray(rawSc)) return null

  const warnings = []
  const hideSet = new Set()
  const aliasBySemantic = new Map()
  let scAliasOwnerMap = null
  const keys = Object.keys(rawSc)

  for (let i = 0; i < keys.length; i++) {
    const rawKey = keys[i]
    const key = String(rawKey).trim().toLowerCase()
    if (!key) continue
    if (key === 'titlepage') continue

    const semanticName = semanticNameByLower.get(key)
    if (!semanticName) {
      warnings.push('semanticContainerSc: unknown semantic "' + rawKey + '" is ignored')
      continue
    }

    const { hide, aliases } = parseScEntry(rawSc[rawKey], warnings, semanticName)
    if (hide) {
      hideSet.add(semanticName)
    }
    if (!aliases.length) continue
    if (!scAliasOwnerMap) scAliasOwnerMap = new Map()
    let semanticAliases = aliasBySemantic.get(semanticName)

    for (let ai = 0; ai < aliases.length; ai++) {
      const alias = aliases[ai]
      const aliasToken = alias.toLowerCase()

      const owner = scAliasOwnerMap.get(aliasToken) || resolveBaseAliasOwner(alias, aliasToken)
      if (owner) {
        if (owner !== semanticName) {
          warnings.push('semanticContainerSc: alias "' + alias + '" conflicts with "' + owner + '" and is ignored for "' + semanticName + '"')
        }
        continue
      }

      if (!semanticAliases) {
        semanticAliases = []
        aliasBySemantic.set(semanticName, semanticAliases)
      }
      scAliasOwnerMap.set(aliasToken, semanticName)
      semanticAliases.push(alias)
    }
  }

  if (aliasBySemantic.size === 0 && hideSet.size === 0 && warnings.length === 0) {
    return null
  }

  // Alternative order affects overlapping labels. Sort only the semantic
  // names, and encode the structure so literal control characters are safe.
  const aliasKey = aliasBySemantic.size
    ? JSON.stringify([...aliasBySemantic.keys()].sort().map(name => [name, aliasBySemantic.get(name)]))
    : ''
  return { aliasBySemantic, aliasKey, hideSet, warnings }
}

const pushScWarnings = (state, warnings) => {
  if (!warnings || warnings.length === 0) return
  const env = state.env || (state.env = {})
  const list = Array.isArray(env.semanticContainerWarnings)
    ? env.semanticContainerWarnings
    : (env.semanticContainerWarnings = [])
  for (let i = 0; i < warnings.length; i++) {
    list.push(warnings[i])
  }
}

const createRenderOptions = (md, opt, hideSet, frontmatterTitlepage) => {
  const hasHideSet = !!hideSet && hideSet.size > 0
  // A surviving literal suffix is not evidence that attrs accepted it.
  const attrsActive = opt.labelControlInlineFallback && hasCoreRule(md, 'curly_attributes')
  if (!hasHideSet && !frontmatterTitlepage && !attrsActive && !opt.headingSectionContainer) return opt

  const renderOpt = Object.create(opt)
  if (opt.headingSectionContainer || frontmatterTitlepage) renderOpt.headingBoundaries = new Map()
  if (hasHideSet) renderOpt.scHideSet = hideSet
  if (frontmatterTitlepage) renderOpt.frontmatterTitlepage = true
  if (attrsActive) renderOpt.labelControlInlineFallback = false
  return renderOpt
}

const getHrTypeFromMarkup = (markup) => {
  if (!markup) return ''
  const code = markup.charCodeAt(0)
  if (code === CODE_STAR) return '*'
  if (code === CODE_MINUS) return '-'
  if (code === CODE_UNDERSCORE) return '_'
  return ''
}

const createHrCandidateKey = (line, hrType) => String(line) + HR_CANDIDATE_KEY_SEP + hrType

const toNonEmptySetOrNull = (value) => (
  value instanceof Set && value.size > 0
    ? value
    : null
)

const createRuntimePlan = (hrStartLineKeySet, hrCandidates, githubCandidateLineSet) => ({
  hrStartLineKeySet,
  hrCandidates,
  githubCandidateLineSet,
})

const normalizeHrRuntimePlan = (tokens, rawStartKeySet) => {
  if (!rawStartKeySet || rawStartKeySet.size === 0 || !Array.isArray(tokens) || tokens.length === 0) {
    return EMPTY_RUNTIME_PLAN
  }

  // A rule in a nested list or quote cannot close a parent's container.
  const pendingByLevel = []
  const hrStartLineKeySet = new Set()
  const hrCandidates = []

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    const level = token?.level ?? 0
    if (token?.nesting === -1 && pendingByLevel.length > level + 1) {
      pendingByLevel.length = level + 1
    }
    if (token?.type === 'hr' && token?.map && Number.isInteger(token.map[0])) {
      const hrType = getHrTypeFromMarkup(token.markup || '')
      if (!hrType) continue

      const pending = pendingByLevel[level]?.[hrType]
      if (!pending) continue

      hrStartLineKeySet.add(createHrCandidateKey(pending.startLine, hrType))
      pending.endHrLine = token.map[0]
      pending.endTokenIndex = i
      pendingByLevel[level][hrType] = null
      continue
    }

    if (!token?.map || !Number.isInteger(token.map[0]) || i === 0) continue
    const prev = tokens[i - 1]
    if (prev?.type !== 'hr' || prev.level !== token.level) continue

    const hrType = getHrTypeFromMarkup(prev.markup || '')
    if (!hrType) continue

    const startLine = token.map[0]
    const startKey = createHrCandidateKey(startLine, hrType)
    if (!rawStartKeySet.has(startKey)) continue

    const pending = (pendingByLevel[level] ??= {})
    const candidate = {
      openHrLine: Number.isInteger(prev?.map?.[0]) ? prev.map[0] : null,
      startLine,
      hrType,
      startTokenIndex: i,
    }
    pending[hrType] = candidate
    hrCandidates.push(candidate)
  }

  // Keep opening order even when nested ranges close in the opposite order.
  let count = 0
  for (const candidate of hrCandidates) {
    if (candidate.endTokenIndex !== undefined) hrCandidates[count++] = candidate
  }
  hrCandidates.length = count

  return createRuntimePlan(
    hrStartLineKeySet.size > 0 ? hrStartLineKeySet : null,
    hrCandidates.length > 0 ? hrCandidates : null,
    null
  )
}

const buildRuntimePlan = ({ tokens, env }) => {
  const keySet = toNonEmptySetOrNull(env?.semanticContainerHrCandidateKeySet)
  const githubLines = toNonEmptySetOrNull(env?.semanticContainerGitHubCandidateLineSet)
  if (!keySet) return githubLines ? createRuntimePlan(null, null, githubLines) : EMPTY_RUNTIME_PLAN

  const { hrStartLineKeySet, hrCandidates } = normalizeHrRuntimePlan(tokens, keySet)
  // Keep the env Set stable across renders and separate from walker exclusions.
  env.semanticContainerHrCandidates = hrCandidates || []
  keySet.clear()
  if (hrStartLineKeySet) {
    for (const key of hrStartLineKeySet) keySet.add(key)
  }
  return createRuntimePlan(hrStartLineKeySet, hrCandidates, githubLines)
}

const readTitlepageFlag = (source) => {
  if (!source || typeof source !== 'object') return undefined
  if (hasOwn(source, 'sc.titlepage')) return parseBooleanFlag(source['sc.titlepage'])
  const sc = source.sc
  if (hasOwn(sc, 'titlepage')) return parseBooleanFlag(sc.titlepage)
  return undefined
}

const readScTitlepageFlag = (sc) => (
  hasOwn(sc, 'titlepage')
    ? parseBooleanFlag(sc.titlepage)
    : undefined
)

const resolveRawScInputFromSources = (sources) => {
  if (hasOwn(sources.env, 'semanticContainerSc')) {
    return sources.env.semanticContainerSc
  }

  if (hasOwn(sources.envFrontmatter, 'sc')) {
    return sources.envFrontmatter.sc
  }

  if (hasOwn(sources.envMeta, 'sc')) {
    return sources.envMeta.sc
  }

  if (hasOwn(sources.mdFrontmatter, 'sc')) return sources.mdFrontmatter.sc
  if (hasOwn(sources.mdMeta, 'sc')) return sources.mdMeta.sc

  return null
}

const resolveTitlepageInputFromSources = (sources) => {
  let value = readScTitlepageFlag(sources.envSemanticContainerSc)
  if (value !== undefined) return value

  value = readTitlepageFlag(sources.envFrontmatter)
  if (value !== undefined) return value

  value = readTitlepageFlag(sources.envMeta)
  if (value !== undefined) return value

  value = readTitlepageFlag(sources.mdFrontmatter)
  if (value !== undefined) return value

  value = readTitlepageFlag(sources.mdMeta)
  if (value !== undefined) return value

  return false
}

const resolveRenderInputs = (state, md, mdStateRef) => {
  const env = state?.env
  const mdMeta = md?.meta
  const mdFrontmatter = md?.frontmatter
  const metaChangedInThisRender = mdMeta !== mdStateRef.meta
  const frontmatterChangedInThisRender = mdFrontmatter !== mdStateRef.frontmatter
  mdStateRef.meta = mdMeta
  mdStateRef.frontmatter = mdFrontmatter

  const firstTokenType = state?.tokens?.[0]?.type
  const hasFrontMatterToken = firstTokenType === 'front_matter'
  const sources = {
    env,
    envSemanticContainerSc: env?.semanticContainerSc,
    envFrontmatter: env?.frontmatter,
    envMeta: env?.meta,
    mdFrontmatter: (hasFrontMatterToken || frontmatterChangedInThisRender) ? mdFrontmatter : null,
    mdMeta: (hasFrontMatterToken || metaChangedInThisRender) ? mdMeta : null,
  }

  return {
    rawScInput: resolveRawScInputFromSources(sources),
    frontmatterTitlepage: resolveTitlepageInputFromSources(sources),
  }
}

const normalizeSemanticDenySet = (value) => {
  const list = typeof value === 'string'
    ? [value]
    : value instanceof Set
      ? Array.from(value)
      : value
  if (!Array.isArray(list) || list.length === 0) return null
  const denySet = new Set()
  for (let i = 0; i < list.length; i++) {
    const item = list[i]
    if (item === null || item === undefined) continue
    const name = String(item).trim().toLowerCase()
    if (name) denySet.add(name)
  }
  return denySet.size > 0 ? denySet : null
}

const createLabelMatcher = (semantics, leads, findBracketSemanticMatch) => {
  const parseMatchedSemantic = (sn, actualMatch) => {
    let actualNameJoint = ''
    let hasLastJoint = false
    let hasHalfJoint = false

    if (actualMatch[3]) {
      hasHalfJoint = true
      actualNameJoint = actualMatch[3]
    } else if (actualMatch[4]) {
      hasHalfJoint = true
      hasLastJoint = true
      actualNameJoint = actualMatch[4]
    } else if (actualMatch[5]) {
      actualNameJoint = actualMatch[5]
    } else if (actualMatch[6]) {
      hasLastJoint = true
      actualNameJoint = actualMatch[6]
    }

    return {
      sn,
      actualCont: actualMatch[0],
      actualContNoStrong: actualMatch[1] ? actualMatch[0].replace(STRONG_MARK_GLOBAL_REG, '') : actualMatch[0],
      actualName: actualMatch[2],
      actualNameJoint,
      hasLastJoint,
      hasHalfJoint,
    }
  }
  const match = createCachedLabelMatcher(semantics.map(sem => sem.standardReg), leads, parseMatchedSemantic, MATCH_CACHE_MAX)
  return (state, n) => {
    const nextToken = state.tokens[n + 1]
    if (nextToken?.type !== 'inline') return null

    const content = nextToken.content
    if (!content) return null
    let leadIndex = 0
    const firstCode = content.charCodeAt(0)
    const secondCode = content.charCodeAt(1)
    if ((firstCode === CODE_STAR && secondCode === CODE_STAR) || (firstCode === CODE_UNDERSCORE && secondCode === CODE_UNDERSCORE)) {
      leadIndex = 2
    }
    const leadCode = content.charCodeAt(leadIndex)
    if (leadCode === CODE_LEFT_BRACKET || leadCode === CODE_FULLWIDTH_LEFT_BRACKET) {
      return findBracketSemanticMatch?.(nextToken, leadIndex) || null
    }
    if (!isPotentialLabelLeadCode(leadCode) || !hasSemanticJointInPrefix(content, leadIndex)) return null
    return match(content, leadIndex)
  }
}

const getPlainTextInlineContent = (token) => {
  const children = token?.children
  if (!Array.isArray(children) || children.length === 0) return token?.content || ''
  let content = ''
  for (let i = 0; i < children.length; i++) {
    const child = children[i]
    if (child?.type !== 'text') return token.content || ''
    content += child.content || ''
  }
  return content
}

const createHeadingNoJointMatcher = (semantics, denySet, leads) => {
  // A hidden label would leave an exact heading empty. Apply this and the
  // parser's fixed exclusions once, before searching any heading text.
  const regexes = semantics.map(sem =>
    sem.hideLabel || denySet?.has(sem.name.toLowerCase()) ? null : sem.exactReg)
  const match = createCachedLabelMatcher(regexes, leads, (sn, [actualName]) => ({
    sn,
    actualCont: actualName,
    actualContNoStrong: actualName,
    actualName,
    actualNameJoint: '',
    hasLastJoint: false,
    hasHalfJoint: false,
  }), MATCH_CACHE_MAX)

  return (state, n) => {
    const tokens = state.tokens
    const token = tokens[n]
    if (token?.type !== 'heading_open') return null

    const nextToken = tokens[n + 1]
    if (nextToken?.type !== 'inline') return null
    const content = getPlainTextInlineContent(nextToken)
    if (!content) return null

    const leadCode = content.charCodeAt(0)
    if (!leadCode || !isPotentialLabelLeadCode(leadCode)) return null
    if (leadCode === CODE_LEFT_BRACKET || leadCode === CODE_FULLWIDTH_LEFT_BRACKET) return null

    return match(content, 0)
  }
}

const createSemanticFinder = (matchers) => {
  const activeMatchers = []
  for (let i = 0; i < matchers.length; i++) {
    if (typeof matchers[i] === 'function') activeMatchers.push(matchers[i])
  }
  return (state, n) => {
    for (let i = 0; i < activeMatchers.length; i++) {
      const matched = activeMatchers[i](state, n)
      if (matched) return matched
    }
    return null
  }
}

const createHeadingSectionFinder = (findHeadingSectionSemantic) => (state, n, opt) => {
  if (opt.mixedHeadings?.has(state.tokens[n])) return null
  const matchedSemantic = findHeadingSectionSemantic(state, n)
  if (!matchedSemantic) return null

  const rangeEnd = resolveHeadingSectionRangeEnd(state.tokens, n, opt.headingBoundaries)
  if (rangeEnd < 0) return null

  return {
    range: [n, rangeEnd],
    continued: false,
    ...matchedSemantic,
  }
}

const createActiveCheck = (findLabel) => (state, n, hrType, matches, continued) => {
  if (!isStandardContainerLeadToken(state.tokens[n]?.type)) return false
  const label = findLabel(state, n)
  if (!label) return false
  const end = resolveContainerRangeEnd(state.tokens, n, hrType)
  if (end < 0) return false
  matches.push({ ...label, range: [n, end], continued })
  return true
}

const createContainerRangeChecker = (activeCheck) => (state, n, hrType, sc) => {
  if (!activeCheck(state, n, hrType, sc, false)) {
    return false
  }

  let cn = sc[sc.length - 1].range[1] + 1
  const tokensLength = state.tokens.length
  while (cn < tokensLength - 1) {
    if (!activeCheck(state, cn, hrType, sc, true)) {
      break
    }
    cn = sc[sc.length - 1].range[1] + 1
  }
  return true
}

const createContainerApplier = (semantics, featureHelpers) => {
  const applyStandardContainer = createStandardContainerApplier(semantics)
  const applyHeadingTitlepageContainer = setHeadingTitlepageContainer(semantics)
  return (state, hrType, sc, sci, optLocal, edits) => {
    if (sc.isGitHubAlert) {
      return featureHelpers.github.setGitHubAlertsSemanticContainer(state, sc, optLocal, edits)
    }
    if (sc.isBracketFormat) {
      return featureHelpers.bracket.setBracketSemanticContainer(state, hrType, sc, sci, optLocal, edits)
    }
    if (sc.isHeadingTitlepage) {
      return applyHeadingTitlepageContainer(state, hrType, sc, sci, optLocal, edits)
    }
    return applyStandardContainer(state, hrType, sc, sci, optLocal, edits)
  }
}

const createContainerWalker = (activeCheck, findHeadingSectionContainer, checkContainerRanges, applyContainer) => (
  state, opt, runtimePlan, appliedHrLines
) => {
  const { tokens } = state
  const { hrStartLineKeySet, githubCandidateLineSet } = runtimePlan
  const matches = []
  const edits = []
  let checkedEnds
  let pendingEnd

  for (let n = 0; n <= tokens.length; n++) {
    const token = tokens[n]
    let previous
    // Close inner sections first, before a sibling opener at the same
    // position. At EOF the anchor of every remaining section is undefined.
    while (pendingEnd && pendingEnd.before === token) {
      const { close, parent } = pendingEnd
      close.index = n
      edits.push(close)
      previous = close.insert[0]
      pendingEnd = parent
    }
    if (!token) break
    const type = token.type
    if (!isStandardContainerLeadToken(type)) continue

    const line = token.map?.[0]
    if (appliedHrLines?.has(line)) continue
    if (type === 'paragraph_open' && githubCandidateLineSet?.has(line)) continue

    previous ??= tokens[n - 1]
    if (previous?.type === 'hr') {
      const hrType = getHrTypeFromMarkup(previous.markup)
      if (hrStartLineKeySet && Number.isInteger(line) && !hrStartLineKeySet.has(createHrCandidateKey(line, hrType))) {
        continue
      }

      // Unplanned ranges are resolved against the live array, including
      // continued containers that share their separating rule.
      matches.length = 0
      if (!checkContainerRanges(state, n, hrType, matches)) continue
      for (const match of matches) match.openHr = tokens[match.range[0] - 1]
      const last = matches.at(-1)
      last.closeHr = tokens[last.range[1]]
      checkedEnds ??= new Set()
      for (let i = 0; i < matches.length; i++) {
        applyContainer(state, hrType, matches[i], i, opt)
        checkedEnds.add(matches[i].range[1] + i + 1)
      }
      continue
    }

    if (type === 'heading_open') {
      const heading = findHeadingSectionContainer?.(state, n, opt)
      if (heading) {
        applyContainer(state, '', heading, -1, opt, edits)
        // Keep the opening edit in place. Anchor its close to a token so
        // intervening fallback conversions cannot invalidate its index.
        const close = edits.pop()
        pendingEnd = { before: tokens[close.index], close, parent: pendingEnd }
      }
      continue
    }

    if (opt.requireHrAtOneParagraph || previous?.type === 'list_item_open' || checkedEnds?.has(n - 1)) continue
    matches.length = 0
    if (!activeCheck(state, n, '', matches, false)) continue
    applyContainer(state, '', matches[0], -1, opt, edits)
    // The paragraph has consumed its marker. Keep child blocks of other
    // containers available for nested conversions.
    n += 2
  }
  applyBlockEdits(tokens, edits)
}

// Both planners emit matches in source order. Resolve inner labels first,
// keeping the document indexes stable until all wrappers have been placed.
const applyPlannedEdits = (state, opt, applyContainer, hr, github) => {
  let h = hr?.length ?? 0
  let g = github?.length ?? 0
  if (!h && !g) return

  const edits = []
  while (h || g) {
    // A plugin may have inserted blocks between a quote and its marker.
    // Compare the actual insertion positions to keep the edits ordered.
    if (!g || (h && hr[h - 1].range[0] >= github[g - 1].paragraphOpenIndex)) {
      const sc = hr[--h]
      applyContainer(state, sc.hrType, sc, 0, opt, edits)
    } else {
      const sc = github[--g]
      applyContainer(state, '', sc, -1, opt, edits)
    }
  }
  // Only shared hr openings and GitHub marker paragraphs change length.
  applyBlockEdits(state.tokens, edits.reverse())
}

const createFrontmatterTitlepageApplier = (findFrontmatterTitlepage, applyContainer) => (state, optLocal) => {
  const sc = findFrontmatterTitlepage(state, optLocal.headingBoundaries)
  if (!sc) return false

  applyContainer(state, '', sc, -1, optLocal)
  return true
}

const createHrCandidatePlanner = (findHrCandidateSemantic) => (state, runtimePlan) => {
  const plannedEdits = []
  const appliedStartLineSet = new Set()
  const openEdits = []

  // Only normalizeHrRuntimePlan produces these private candidates. It has
  // already paired actual hr tokens and recorded both live token indexes.
  for (const candidate of runtimePlan.hrCandidates) {
    const { startLine, hrType, startTokenIndex: n, endTokenIndex: re } = candidate
    const matchedSemantic = findHrCandidateSemantic(state, n)
    if (!matchedSemantic) {
      continue
    }

    // A shared hr closes the previous container and opens this one. Keep
    // it in place until the earlier edit runs, even across nested siblings.
    let continued = false
    while (openEdits.length && openEdits.at(-1).range[1] < n) {
      const previous = openEdits.pop()
      if (previous.range[1] === n - 1) {
        continued = true
        previous.closeHr = null
      }
    }
    if (openEdits.length && re > openEdits.at(-1).range[1]) {
      // Crossing boundaries cannot form nested HTML. Do not retry in the walker.
      runtimePlan.hrStartLineKeySet?.delete(createHrCandidateKey(startLine, hrType))
      continue
    }
    const sc = {
      ...matchedSemantic,
      range: [n, re],
      hrType,
      continued,
      openHr: state.tokens[n - 1],
      closeHr: state.tokens[re],
    }
    openEdits.push(sc)
    appliedStartLineSet.add(startLine)
    plannedEdits.push(sc)
  }

  return {
    appliedStartLineSet: appliedStartLineSet.size ? appliedStartLineSet : null,
    plannedEdits,
  }
}

const createGitHubCandidatePlanner = (githubCheck) => (state, candidateLineSet) => {
  const remaining = new Set(candidateLineSet)
  const plannedEdits = []
  const tokens = state.tokens
  for (let i = 0; i < tokens.length && remaining.size; i++) {
    const token = tokens[i]
    if (token.type !== 'blockquote_open') continue
    const line = token.map?.[0]
    // Nested quotes can start on the same line. Only consume a successful
    // match, so an outer quote cannot mask the inner alert.
    if (remaining.has(line) && githubCheck(state, i, plannedEdits)) {
      remaining.delete(line)
    }
  }
  // Preserve the env Set and expose only resolved alerts to later rules.
  for (const line of remaining) candidateLineSet.delete(line)
  return plannedEdits
}

const createContainerRunner = (walkContainers, planHrCandidates, planGitHubCandidates, applyContainer, applyFrontmatterTitlepage) => (state, optLocal, runtimePlan = EMPTY_RUNTIME_PLAN) => {
  const hrCandidatePlan = runtimePlan.hrCandidates ? planHrCandidates(state, runtimePlan) : null
  const githubEdits = planGitHubCandidates && runtimePlan.githubCandidateLineSet
    ? planGitHubCandidates(state, runtimePlan.githubCandidateLineSet)
    : null
  applyPlannedEdits(state, optLocal, applyContainer, hrCandidatePlan?.plannedEdits, githubEdits)
  if (optLocal.frontmatterTitlepage && applyFrontmatterTitlepage) {
    applyFrontmatterTitlepage(state, optLocal)
  }

  if (optLocal.requireHrAtOneParagraph && !optLocal.headingSectionContainer) return true

  walkContainers(state, optLocal, runtimePlan, hrCandidatePlan?.appliedStartLineSet)
  return true
}

const createSemanticEngine = (semantics, opt) => {
  const leads = buildSemanticLeadCandidates(semantics)
  const bracket = opt.allowBracketJoint ? createBracketFormat(semantics, leads) : null
  const github = opt.githubTypeContainer ? createGitHubTypeContainer(semantics, leads) : null
  const findLabel = createLabelMatcher(semantics, leads, bracket?.findBracketSemanticMatch)
  const findHeadingNoJointSemantic = opt.requireHeadingLabelJoint
    ? null
    : createHeadingNoJointMatcher(semantics, opt.headingLabelWithoutJointDenySemanticSet, leads)
  const githubCheck = github?.checkGitHubAlertsCore
  const activeCheck = createActiveCheck(findLabel)
  const checkContainerRanges = createContainerRangeChecker(activeCheck)
  const applyContainer = createContainerApplier(semantics, { bracket, github })
  const findHeadingTitlepageSemantic = createHeadingTitlepageMatcher(semantics)
  const findHrSemantic = createSemanticFinder([
    findHeadingTitlepageSemantic,
    findHeadingNoJointSemantic,
    findLabel,
  ])
  const findFrontmatterTitlepage = createFrontmatterTitlepageFinder(semantics, findHeadingTitlepageSemantic)
  const applyFrontmatterTitlepage = findFrontmatterTitlepage
    ? createFrontmatterTitlepageApplier(findFrontmatterTitlepage, applyContainer)
    : null
  const findHeadingSectionContainer = opt.headingSectionContainer
    ? createHeadingSectionFinder(findLabel)
    : null
  const walkContainers = createContainerWalker(activeCheck, findHeadingSectionContainer, checkContainerRanges, applyContainer)
  const planHrCandidates = createHrCandidatePlanner(findHrSemantic)
  const planGitHubCandidates = githubCheck ? createGitHubCandidatePlanner(githubCheck) : null
  const semanticContainer = createContainerRunner(
    walkContainers,
    planHrCandidates,
    planGitHubCandidates,
    applyContainer,
    applyFrontmatterTitlepage
  )
  return { semanticContainer, githubAlertsBlock: github?.githubAlertsBlock }
}
const SAFE_CORE_ANCHOR_FALLBACK_ORDER = [
  'text_join',
  'inline',
]

const hasCoreRule = (md, name) => (
  !!name
  && Array.isArray(md?.core?.ruler?.__rules__)
  && md.core.ruler.__rules__.some((rule) => rule?.name === name && rule.enabled !== false)
)

const registerCoreRuleAfterSafeAnchor = (md, ruleName, handler) => {
  for (let i = 0; i < SAFE_CORE_ANCHOR_FALLBACK_ORDER.length; i++) {
    const anchor = SAFE_CORE_ANCHOR_FALLBACK_ORDER[i]
    try {
      md.core.ruler.after(anchor, ruleName, handler)
      return
    } catch {
      // Try the next known anchor.
    }
  }
  md.core.ruler.push(ruleName, handler)
}

const normalizeLanguagesOption = (value) => {
  if (value === undefined) return ['ja']
  const source = typeof value === 'string'
    ? [value]
    : (Array.isArray(value) ? value : null)
  if (!source) return ['ja']

  const languages = []
  for (let i = 0; i < source.length; i++) {
    if (typeof source[i] !== 'string') continue
    const language = source[i].trim().toLowerCase()
    if (language) languages.push(language)
  }
  return source.length > 0 && languages.length === 0 ? ['ja'] : languages
}

const normalizePluginOptions = (option) => {
  const input = option && typeof option === 'object' && !Array.isArray(option)
    ? option
    : {}
  const enabled = (value) => value === true
  const requireHeadingLabelJoint = enabled(input.requireHeadingLabelJoint)
  const allowBracketJoint = enabled(input.allowBracketJoint)
  const githubTypeContainer = enabled(input.githubTypeContainer)
  const githubTypeInlineLabel = githubTypeContainer && enabled(input.githubTypeInlineLabel)
  const labelControl = enabled(input.labelControl)

  // Both true and "auto" defer to an active attrs rule at render time.
  const labelControlInlineFallback = labelControl && input.labelControlInlineFallback !== false

  return {
    requireHrAtOneParagraph: enabled(input.requireHrAtOneParagraph),
    requireHeadingLabelJoint,
    headingLabelWithoutJointDenySemanticSet: requireHeadingLabelJoint
      ? null
      : normalizeSemanticDenySet(input.headingLabelWithoutJointDenySemantics),
    headingSectionContainer: enabled(input.headingSectionContainer),
    removeJointAtLineEnd: enabled(input.removeJointAtLineEnd),
    allowBracketJoint,
    bracketLabelJointMode: allowBracketJoint
      && (input.bracketLabelJointMode === 'remove' || input.bracketLabelJointMode === 'auto')
      ? input.bracketLabelJointMode
      : 'keep',
    githubTypeContainer,
    githubTypeInlineLabel,
    githubTypeInlineLabelHeadingMixin: githubTypeInlineLabel
      && enabled(input.githubTypeInlineLabelHeadingMixin),
    githubTypeInlineLabelJoint: githubTypeInlineLabel && input.githubTypeInlineLabelJoint === 'auto'
      ? 'auto'
      : 'none',
    labelControl,
    labelControlInlineFallback,
    languages: normalizeLanguagesOption(input.languages),
  }
}

const mditSemanticContainer = (md, option) => {
  if (md[INSTALL_SENTINEL]) return
  Object.defineProperty(md, INSTALL_SENTINEL, {
    value: true,
  })

  const opt = normalizePluginOptions(option)
  const baseSemantics = buildSemantics(opt.languages).map(sem => compileSemantic(sem, opt))
  const { semanticContainer: baseSemanticContainer, githubAlertsBlock } = createSemanticEngine(baseSemantics, opt)
  const semanticNameByLower = buildSemanticNameMap(baseSemantics)
  const resolveBaseAliasOwner = createBaseAliasOwnerResolver(baseSemantics, semanticNameByLower)
  const scEngineCache = new Map()
  const mdStateRef = { meta: md?.meta, frontmatter: md?.frontmatter }

  const getSemanticContainerWithSc = (scConfig) => {
    const cacheKey = scConfig?.aliasKey
    if (!cacheKey) return baseSemanticContainer
    const cached = scEngineCache.get(cacheKey)
    if (cached) return cached

    const semantics = baseSemantics.map(sem => {
      const additions = scConfig.aliasBySemantic.get(sem.name)
      if (!additions) return sem
      const literalAliases = additions.filter(alias => !sem.aliases.includes(alias))
      return literalAliases.length ? compileSemantic({ ...sem, literalAliases }, opt) : sem
    })
    const { semanticContainer } = createSemanticEngine(semantics, opt)

    if (scEngineCache.size >= SC_ENGINE_CACHE_MAX) {
      const firstKey = scEngineCache.keys().next().value
      scEngineCache.delete(firstKey)
    }
    scEngineCache.set(cacheKey, semanticContainer)
    return semanticContainer
  }

  md.core.ruler.before('block', 'semantic_container_prepare_env', (state) => {
    const env = state.env || (state.env = {})

    const hrCandidates = Array.isArray(env.semanticContainerHrCandidates)
      ? env.semanticContainerHrCandidates
      : (env.semanticContainerHrCandidates = [])
    hrCandidates.length = 0

    const hrCandidateKeySet = env.semanticContainerHrCandidateKeySet instanceof Set
      ? env.semanticContainerHrCandidateKeySet
      : (env.semanticContainerHrCandidateKeySet = new Set())
    hrCandidateKeySet.clear()

    const githubCandidateLineSet = env.semanticContainerGitHubCandidateLineSet
    if (githubCandidateLineSet instanceof Set) {
      githubCandidateLineSet.clear()
    } else if (opt.githubTypeContainer) {
      env.semanticContainerGitHubCandidateLineSet = new Set()
    }

    if (Array.isArray(env.semanticContainerWarnings)) {
      env.semanticContainerWarnings.length = 0
    }
  })

  if (githubAlertsBlock) {
    md.block.ruler.before('blockquote', 'github_alerts', githubAlertsBlock)
  }
  md.block.ruler.before('hr', 'semantic_container_hr_candidates', createHrBlockCandidateCollector())

  // Run late in core (after text_join when available).
  // Running too early can shift token positions for later core transforms.
  registerCoreRuleAfterSafeAnchor(md, 'semantic_container', (state) => {
    const renderInputs = resolveRenderInputs(state, md, mdStateRef)
    const scConfig = resolveSemanticContainerSc(
      renderInputs.rawScInput,
      semanticNameByLower,
      resolveBaseAliasOwner
    )
    if (scConfig?.warnings?.length) {
      pushScWarnings(state, scConfig.warnings)
    }
    const semanticContainer = getSemanticContainerWithSc(scConfig)
    const renderOpt = createRenderOptions(
      md,
      opt,
      scConfig?.hideSet,
      renderInputs.frontmatterTitlepage
    )
    const runtimePlan = buildRuntimePlan(state)
    semanticContainer(state, renderOpt, runtimePlan)
  })
}

export default mditSemanticContainer
