// Range-end contract:
// - hr path: return the closing hr token index
// - standalone paragraph path: return the index after paragraph_close
// Standard/bracket appliers rely on that offset when they insert wrappers.
const resolveContainerRangeEnd = (tokens, startIndex, hrType) => {
  if (!hrType) {
    for (let i = startIndex; i < tokens.length; i++) {
      if (tokens[i].type === 'paragraph_close') return i + 1
    }
    return tokens.length
  }

  const level = tokens[startIndex]?.level
  for (let i = startIndex; i < tokens.length; i++) {
    const token = tokens[i]
    if (token.level < level) return -1
    if (token.level === level && token.type === 'hr' && token.markup.startsWith(hrType)) return i
  }
  return -1
}

const parseHeadingRank = (token) => {
  const tag = token?.tag
  if (!tag || tag.length !== 2 || tag.charCodeAt(0) !== 104) return 0
  const rank = tag.charCodeAt(1) - 48
  return rank >= 1 && rank <= 6 ? rank : 0
}

// Heading-section contract:
// - standalone heading path returns the exclusive token index where the section ends
// - the section closes before a same-level or higher-level heading at the same nesting level
// - the section also closes before leaving the parent structure (token.level drop)
const resolveHeadingSectionRangeEnd = (tokens, startIndex, boundaries, stopRank = parseHeadingRank(tokens?.[startIndex])) => {
  const startToken = tokens?.[startIndex]
  const startLevel = startToken?.level
  if (!stopRank || !Number.isInteger(startLevel)) return -1

  // Generated html_block wrappers have no native nesting level. Ignore
  // headings in child containers and stop at our own parent's close.
  let depth = 0
  for (let i = startIndex + 1; i < tokens.length; i++) {
    const token = tokens[i]
    if (token.type === 'html_block') {
      const boundary = boundaries?.get(token)
      if (boundary) {
        depth += boundary
        if (depth < 0) return i
        continue
      }
    }
    if (depth) continue
    if (token.level < startLevel) {
      return i
    }

    if (token.type === 'heading_open' && token.level === startLevel) {
      const rank = parseHeadingRank(token)
      if (rank && rank <= stopRank) {
        return i
      }
    }
  }

  return tokens.length
}

export { parseHeadingRank, resolveContainerRangeEnd, resolveHeadingSectionRangeEnd }
