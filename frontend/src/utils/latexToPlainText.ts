const superscript = (value: string) => {
  const characters: Record<string, string> = {
    '+': '⁺',
    '-': '⁻',
    '0': '⁰',
    '1': '¹',
    '2': '²',
    '3': '³',
    '4': '⁴',
    '5': '⁵',
    '6': '⁶',
    '7': '⁷',
    '8': '⁸',
    '9': '⁹',
  };
  return value.replace(/[+\-0-9]/g, (character) => characters[character]);
};

export const latexToPlainText = (latex: string) =>
  latex
    .replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}?/g, '($1)/($2)')
    .replace(/\\sqrt\s*\{([^{}]*)\}/g, 'sqrt($1)')
    .replace(/\\(?:text|mathrm|mathbf|mathit)\s*\{([^{}]*)\}/g, '$1')
    .replace(/\\(?:times|cdot)\b/g, ' x ')
    .replace(/\\angle\b/g, 'angle ')
    .replace(/\\parallel\b/g, 'parallel')
    .replace(/\\implies\b/g, ' => ')
    .replace(/\\(?:leq|le)\b/g, ' <= ')
    .replace(/\\(?:geq|ge)\b/g, ' >= ')
    .replace(/\\(?:neq|ne)\b/g, ' != ')
    .replace(/\\(cos|sin|tan|log|ln|pi|theta|alpha|beta|gamma|infty)\b/g, (_command, name: string) =>
      name === 'infty' ? 'infinity' : name)
    .replace(/\\(?:left|right)\b/g, '')
    .replace(/\\(?:quad|qquad|[,;!])/g, ' ')
    .replace(/\\[a-zA-Z]+/g, '')
    .replace(/\\([{}%#$&_])/g, '$1')
    .replace(/\^\s*\{([^{}]+)\}/g, (_match, exponent: string) => superscript(exponent))
    .replace(/\^([+\-0-9]+)/g, (_match, exponent: string) => superscript(exponent))
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
