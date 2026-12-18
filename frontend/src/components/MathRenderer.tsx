import React from 'react';
import katex from 'katex';
import { InlineMath } from 'react-katex';
import { latexToPlainText } from '../utils/latexToPlainText';

interface MathRendererProps {
  latex?: string | null;
  displayMode?: boolean;
  className?: string;
}

const removeMathDelimiters = (value: string) =>
  value
    .replace(/^\s*\$\$?|\$\$?\s*$/g, '')
    .replace(/^\\\[|\\\]$/g, '')
    .replace(/^\\\(|\\\)$/g, '')
    .trim();

export const MathRenderer: React.FC<MathRendererProps> = ({
  latex,
  displayMode = false,
  className = '',
}) => {
  const source = typeof latex === 'string' ? removeMathDelimiters(latex) : '';

  if (!source) return null;

  try {
    katex.renderToString(source, { displayMode, throwOnError: true });
  } catch {
    const plainText = latexToPlainText(source);
    return (
      <span
        className={`math-renderer-fallback ${className}`}
        role="img"
        aria-label="Equation syntax was invalid; showing it as text"
        title="This equation could not be formatted, so it is shown as text."
      >
        {plainText || source}
      </span>
    );
  }

  return displayMode ? (
    <span className={`math-renderer math-renderer-block ${className}`}>
      <InlineMath math={source} />
    </span>
  ) : (
    <span className={`math-renderer math-renderer-inline ${className}`}>
      <InlineMath math={source} />
    </span>
  );
};

interface MathTextProps {
  children?: string | null;
  className?: string;
}

const MATH_TOKEN = /(\$\$[\s\S]+?\$\$|\$[^$]+\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\))/g;

/**
 * Renders prose containing conventional $...$, $$...$$, \(..\), or \[..\] math.
 * Plain text remains text, so user-facing explanations keep their existing layout.
 */
export const MathText: React.FC<MathTextProps> = ({ children, className = '' }) => {
  if (!children) return null;

  const parts = children.split(MATH_TOKEN);
  return (
    <span className={className}>
      {parts.map((part, index) => {
        if (!part) return null;
        const isBlock = part.startsWith('$$') || part.startsWith('\\[');
        const isMath = isBlock || part.startsWith('$') || part.startsWith('\\(');
        return isMath ? (
          <MathRenderer key={index} latex={part} displayMode={isBlock} />
        ) : (
          <React.Fragment key={index}>{part}</React.Fragment>
        );
      })}
    </span>
  );
};
