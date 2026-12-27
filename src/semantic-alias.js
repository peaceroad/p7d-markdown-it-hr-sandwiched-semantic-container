import { collectSemanticLeads } from './semantic-lead.js'

const REGEX_META_REG = /[|\\{}()[\]^$+*?.]/g
const SEMANTIC_LABEL_NUMBER_SUFFIX_PATTERN = '(?:[ 　](?:[0-9]{1,6}|[A-Z]{1,2})(?:[.-](?:[0-9]{1,6}|[A-Z]{1,2})){0,6})?'

const escapeRegExp = (value) => String(value).replace(REGEX_META_REG, '\\$&')

const normalizePatternAlias = (value) => {
  const alias = String(value).trim()
  if (!alias) return ''
  return alias.replace(/\(/g, '(?:')
}

const buildNamePattern = (sem) => {
  const names = [sem.name]
  for (const raw of sem.aliases) {
    const pattern = normalizePatternAlias(raw)
    if (pattern) names.push(pattern)
  }
  for (const literal of sem.literalAliases || []) names.push(escapeRegExp(literal))
  return names.join('|')
}

const numberedLabel = (names) => '((?:' + names + ')' + SEMANTIC_LABEL_NUMBER_SUFFIX_PATTERN + ')'
const exactLabel = (label) => new RegExp('^' + label + '$', 'i')
const buildExactSemanticLabelRegexes = (semantics) => semantics.map(sem =>
  sem.exactReg || exactLabel(numberedLabel(buildNamePattern(sem))))

const strongMark = '[*_]{2}'
const halfJoint = '[:.]'
const fullJoint = '[　：。．]'
const standardLabel = (label) => new RegExp(
  '^(' + strongMark + ')?' + label
  + '(?:'
  + '(' + halfJoint + ') *?\\1(?: |$)'
  + '| *?\\1 *?(' + halfJoint + ') '
  + '|(' + fullJoint + ') *?\\1'
  + '| *?\\1 *?(' + fullJoint + ')'
  + ' *?)', 'i')

// Half-width brackets require a space. Full-width brackets allow it.
const bracketLabel = (label) => new RegExp(
  '^(?:(' + strongMark + ')?(\\[)' + label + '(\\])\\1?( +)'
  + '|(' + strongMark + ')?(［)' + label + '(］)\\6?( *))', 'i')

// Keep the stateless regexes and lead keys on the parser's catalog entries.
// A runtime alias set replaces only the entries it extends.
const compileSemantic = (sem, opt) => {
  const names = buildNamePattern(sem)
  const label = numberedLabel(names)
  sem.leads = collectSemanticLeads(sem)
  sem.standardReg = standardLabel(label)
  sem.exactReg = opt.requireHeadingLabelJoint ? null : exactLabel(label)
  sem.bracketReg = opt.allowBracketJoint ? bracketLabel(label) : null
  sem.githubReg = opt.githubTypeContainer ? new RegExp('^(?:\\[!|［[!！])(' + names + ')(?:\\]|］)', 'i') : null
  return sem
}

// Each syntax has its own bounded cache. Only cache matches on the string.
// Token-dependent decisions, such as shortcut references, belong to callers.
const createCachedLabelMatcher = (regexes, { candidatesByLead, fallback }, parse, limit = 128) => {
  const cache = new Map()
  return (content, leadIndex) => {
    const cached = cache.get(content)
    if (cached !== undefined) return cached

    const candidates = candidatesByLead.get(content[leadIndex]?.toLowerCase()) || fallback
    let result = null
    for (const sn of candidates) {
      const match = regexes[sn]?.exec(content)
      if (!match) continue
      result = parse(sn, match)
      break
    }
    if (cache.size >= limit) cache.delete(cache.keys().next().value)
    cache.set(content, result)
    return result
  }
}

export { compileSemantic, buildExactSemanticLabelRegexes, createCachedLabelMatcher }
