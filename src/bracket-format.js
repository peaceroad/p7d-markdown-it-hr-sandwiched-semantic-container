import { wrapContainer } from './container-token.js'
import { createCachedLabelMatcher } from './semantic-alias.js'
import { resolveAutoJointLabelStyle } from './label-style.js'
import { createTextToken, createWrappedLabelTokens, createBracketWrappedLabelTokens } from './label-token-builder.js'

const createBracketFormat = (semantics, semanticLeadCandidates) => {
  const CODE_SPACE = 32
  const CODE_LEFT_BRACKET = 91
  const BRACKET_LABEL_JOINT_REMOVE = 'remove'
  const BRACKET_LABEL_JOINT_AUTO = 'auto'
  const removeLiteralPrefix = (value, prefix) => {
    if (!value || !prefix) return value
    return value.startsWith(prefix) ? value.slice(prefix.length) : value
  }
  const trimLeadingAsciiSpaces = (value) => {
    if (!value) return value
    let index = 0
    while (index < value.length && value.charCodeAt(index) === CODE_SPACE) {
      index++
    }
    return index === 0 ? value : value.slice(index)
  }
  const stripBracketLabelPrefix = (inlineToken, children, sc) => {
    inlineToken.content = trimLeadingAsciiSpaces(removeLiteralPrefix(inlineToken.content, sc.actualCont))
    let i = 0
    while (children[i]?.type === 'text' && !children[i].content) i++
    const label = sc.openBracket + sc.actualName + sc.closeBracket
    if (sc.isStrongBracket && children[i]?.type === 'strong_open'
      && children[i + 1]?.type === 'text' && children[i + 1].content === label
      && children[i + 2]?.type === 'strong_close') {
      children.splice(i, 3)
    } else if (children[i]?.type === 'text') {
      const text = children[i].content
      children[i].content = removeLiteralPrefix(text, text.startsWith(sc.actualCont) ? sc.actualCont : label)
    }
    if (children[i]?.type === 'text') {
      children[i].content = trimLeadingAsciiSpaces(children[i].content)
    }
    while (children[i]?.type === 'text' && !children[i].content) i++
    return children[i]
  }

  const parseBracketMatchedSemantic = (sn, match) => {
    // The two alternatives use the same five captures.
    const offset = match[2] ? 0 : 5
    return {
      sn,
      isBracketFormat: true,
      actualCont: match[0],
      actualName: match[offset + 3],
      isStrongBracket: !!match[offset + 1],
      openBracket: match[offset + 2],
      closeBracket: match[offset + 4],
    }
  }
  const match = createCachedLabelMatcher(semantics.map(sem => sem.bracketReg), semanticLeadCandidates, parseBracketMatchedSemantic)
  const findBracketSemanticMatch = (nextToken, startIndex) => {
    // A shortcut reference can have the same raw spelling as a label.
    // Check the live tokens on cache hits too, since references vary per render.
    if (nextToken.content.charCodeAt(startIndex) === CODE_LEFT_BRACKET && nextToken.children?.length) {
      const first = nextToken.children.find(child =>
        child.type !== 'strong_open' && (child.type !== 'text' || child.content))
      if (first?.type === 'link_open') return null
    }

    return match(nextToken.content, startIndex + 1)
  }

  // Bracket format semantic container setup function
  const setBracketSemanticContainer = (state, hrType, sc, sci, opt, edits) => {
    const sem = semantics[sc.sn]
    const { inline: nt, hideLabel, labelText } = wrapContainer(state, sem, sc, hrType, sci, opt, edits)
    const ntChildren = nt.children
    const bracketLabelJointMode = opt?.bracketLabelJointMode
    const bodyStart = stripBracketLabelPrefix(nt, ntChildren, sc)
    if (hideLabel) return

    const keepBrackets = bracketLabelJointMode !== BRACKET_LABEL_JOINT_REMOVE && bracketLabelJointMode !== BRACKET_LABEL_JOINT_AUTO
    const { joint, spacer } = keepBrackets
      ? { joint: '', spacer: sc.openBracket === '[' ? ' ' : '' }
      : resolveAutoJointLabelStyle(labelText, bracketLabelJointMode === BRACKET_LABEL_JOINT_AUTO)
    const labelTokens = keepBrackets
      ? createBracketWrappedLabelTokens(state, sc.isStrongBracket, sem.labelClass, sem.labelJointClass,
        sc.openBracket, labelText, sc.closeBracket)
      : createWrappedLabelTokens(state, sc.isStrongBracket, sem.labelClass, labelText, sem.labelJointClass, joint)
    if (spacer && bodyStart && bodyStart.type !== 'softbreak' && bodyStart.type !== 'hardbreak') {
      labelTokens.push(createTextToken(state, spacer))
    }
    ntChildren.splice(0, 0, ...labelTokens)
  }

  return { setBracketSemanticContainer, findBracketSemanticMatch }
}

export { createBracketFormat }
