import { wrapContainer } from './container-token.js'
import { createTextToken, createJointSpanTokens, createWrappedLabelTokens } from './label-token-builder.js'

const semanticsHalfJoint = '[:.]'
const semanticsFullJoint = '[　：。．]'
const CODE_STAR = 42
const CODE_UNDERSCORE = 95
const CODE_SPACE = 32

const escapeRegExp = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const isSemanticJointChar = (char) => char === ':' || char === '.' || char === '　' || char === '：' || char === '。' || char === '．'
const removeLiteralPrefix = (value, prefix) => {
  if (!value || !prefix) return value
  return value.startsWith(prefix) ? value.slice(prefix.length) : value
}
const removeLiteralPrefixAndFollowingSpaces = (value, prefix) => {
  if (!value || !prefix || !value.startsWith(prefix)) return value
  let index = prefix.length
  while (index < value.length && value.charCodeAt(index) === CODE_SPACE) {
    index++
  }
  return value.slice(index)
}
const trimLeadingAsciiSpaces = (value) => {
  if (!value) return value
  let index = 0
  while (index < value.length && value.charCodeAt(index) === CODE_SPACE) {
    index++
  }
  return index === 0 ? value : value.slice(index)
}
const isAsciiSpacesOnly = (value) => {
  if (!value) return true
  for (let i = 0; i < value.length; i++) {
    if (value.charCodeAt(i) !== CODE_SPACE) return false
  }
  return true
}
const parseStrongLabelContent = (strongContent, actualName) => {
  if (!strongContent || !actualName || !strongContent.startsWith(actualName)) return null

  let index = actualName.length
  let joint = ''
  const jointChar = strongContent[index]
  if (isSemanticJointChar(jointChar)) {
    joint = jointChar
    index++
  }

  for (let i = index; i < strongContent.length; i++) {
    if (strongContent.charCodeAt(i) !== CODE_SPACE) return null
  }

  return {
    joint,
    trailingSpaces: strongContent.slice(index),
  }
}
const stripLeadingLabelFromChildren = (children, sc) => {
  if (!Array.isArray(children) || children.length === 0) return

  const first = children[0]
  if (first?.type === 'text' && first.content) {
    first.content = removeLiteralPrefixAndFollowingSpaces(first.content, sc.actualContNoStrong)
    if (sc.hasLastJoint && first.content) {
      first.content = removeLiteralPrefixAndFollowingSpaces(first.content, sc.actualNameJoint)
    }
    return
  }

  for (let i = 0; i < children.length - 2; i++) {
    const open = children[i]
    const text = children[i + 1]
    const close = children[i + 2]
    if (open?.type !== 'strong_open' || text?.type !== 'text' || close?.type !== 'strong_close') {
      continue
    }
    const strongLabel = parseStrongLabelContent(text.content, sc.actualName)
    if (!strongLabel) continue

    children.splice(i, 3)

    if (sc.hasLastJoint) {
      for (let j = i; j < children.length; j++) {
        const token = children[j]
        if (token?.type !== 'text' || !token.content) continue
        token.content = removeLiteralPrefix(token.content, sc.actualNameJoint)
        break
      }
    }

    for (let j = i; j < children.length; j++) {
      const token = children[j]
      if (token?.type !== 'text' || !token.content) continue
      token.content = trimLeadingAsciiSpaces(token.content)
      break
    }
    return
  }

  for (let i = 0; i < children.length; i++) {
    const token = children[i]
    if (token?.type !== 'text' || !token.content) continue
    const original = token.content
    token.content = removeLiteralPrefixAndFollowingSpaces(token.content, sc.actualContNoStrong)
    if (token.content === original && sc.hasLastJoint) {
      token.content = removeLiteralPrefixAndFollowingSpaces(token.content, sc.actualNameJoint)
    }
    if (token.content !== original) {
      return
    }
  }
}

const createStandardContainerApplier = (semantics) => (state, hrType, sc, sci, optLocal, edits) => {
  const sem = semantics[sc.sn]
  const { inline: nt, hideLabel, labelText } = wrapContainer(state, sem, sc, hrType, sci, optLocal, edits)
  const ntChildren = nt.children
  const labelJoint = hideLabel ? '' : sc.actualNameJoint

  // The space separating an attribute suffix can also be the label's
  // required separator. Either parser may have removed it already.
  const firstText = ntChildren?.[0]
  if (sc.hasHalfJoint && sc.actualContNoStrong.endsWith(' ') && firstText?.type === 'text'
    && firstText.content === sc.actualContNoStrong.slice(0, -1)) {
    firstText.content = ''
  }

  if (hideLabel) {
    nt.content = removeLiteralPrefix(nt.content, sc.actualCont)
    nt.content = removeLiteralPrefix(nt.content, sc.actualContNoStrong)
    if (sc.hasLastJoint) {
      nt.content = removeLiteralPrefix(nt.content, sc.actualNameJoint)
    }
    stripLeadingLabelFromChildren(ntChildren, sc)
    nt.content = trimLeadingAsciiSpaces(nt.content)
    return
  }

  if (nt.content && (
    (nt.content.charCodeAt(0) === CODE_STAR && nt.content.charCodeAt(1) === CODE_STAR)
    || (nt.content.charCodeAt(0) === CODE_UNDERSCORE && nt.content.charCodeAt(1) === CODE_UNDERSCORE)
  )) {
    let foundLabelStrong = false

    for (let i = 0; i < ntChildren.length - 2; i++) {
      if (ntChildren[i] && ntChildren[i].type === 'strong_open'
        && ntChildren[i + 2] && ntChildren[i + 2].type === 'strong_close'
        && ntChildren[i + 1] && ntChildren[i + 1].content) {

        const strongContent = ntChildren[i + 1].content
        const strongLabel = parseStrongLabelContent(strongContent, sc.actualName)

        if (strongLabel) {
          foundLabelStrong = true

          ntChildren[i].attrJoin('class', sem.labelClass)
          ntChildren[i + 1].content = labelText
          // Finish edits to the body before inserting the joint inside strong.
          if (strongLabel.joint && strongLabel.trailingSpaces) {
            for (let j = i + 3; j < ntChildren.length; j++) {
              if (ntChildren[j]?.type !== 'text') continue
              ntChildren[j].content = ' ' + trimLeadingAsciiSpaces(ntChildren[j].content)
              break
            }
          } else if (!strongLabel.joint && sc.hasLastJoint && ntChildren[i + 3]?.content) {
            ntChildren[i + 3].content = removeLiteralPrefix(ntChildren[i + 3].content, sc.actualNameJoint)
          }
          if (labelJoint && (strongLabel.joint || sc.hasLastJoint)) {
            ntChildren.splice(i + 2, 0, ...createJointSpanTokens(state, sem.labelJointClass, labelJoint))
          }
          break
        }
      }
    }

    if (!foundLabelStrong) {
      const firstChild = ntChildren?.[0]
      if (firstChild?.content) {
        const escapedActualName = escapeRegExp(sc.actualName)
        const regStrongPattern = new RegExp('\\*\\* *?' + escapedActualName + '(' + semanticsHalfJoint + '|' + semanticsFullJoint + ')? *\\*\\* *')
        const originalContent = firstChild.content
        const match = originalContent.match(regStrongPattern)

        if (match && match[0]) {
          const trailingSpaces = match[0].match(/ +$/)
          const replacement = trailingSpaces ? trailingSpaces[0] : ''
          firstChild.content = firstChild.content.replace(regStrongPattern, replacement)
        }
        firstChild.content = removeLiteralPrefix(firstChild.content, sc.actualCont)
      }
      nt.content = removeLiteralPrefix(nt.content, sc.actualCont)

      const labelTokens = [
        createTextToken(state, ''),
        ...createWrappedLabelTokens(
          state,
          true,
          sem.labelClass,
          labelText,
          sem.labelJointClass,
          labelJoint
        ),
      ]
      ntChildren.splice(0, 0, ...labelTokens)
    }
  } else {
    const firstChild = ntChildren?.[0]
    if (sc.hasHalfJoint && firstChild?.content) {
      firstChild.content = ' ' + removeLiteralPrefix(firstChild.content, sc.actualContNoStrong)
    } else if (firstChild?.content) {
      firstChild.content = removeLiteralPrefix(firstChild.content, sc.actualContNoStrong)
    }

    const labelTokens = [
      createTextToken(state, ''),
      ...createWrappedLabelTokens(
        state,
        false,
        sem.labelClass,
        labelText,
        sem.labelJointClass,
        labelJoint
      ),
    ]
    ntChildren.splice(0, 0, ...labelTokens)
  }

  if (optLocal.removeJointAtLineEnd && labelJoint) {
    // The three joint tokens are followed by the label wrapper's close.
    // A strong or span at the end of the body is unrelated.
    const joint = ntChildren.findIndex(child =>
      child.type === 'span_open' && child.attrGet('class') === sem.labelJointClass)
    if (joint !== -1) {
      for (let i = joint + 4; i < ntChildren.length; i++) {
        if (ntChildren[i].type !== 'text' || !isAsciiSpacesOnly(ntChildren[i].content)) return
      }
      ntChildren.length = joint + 4
      ntChildren.splice(joint, 3)
    }
  }
}

export { createStandardContainerApplier }
