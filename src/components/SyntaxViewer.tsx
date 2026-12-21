import React, { useMemo } from 'react';

interface SyntaxViewerProps {
  code: string;
  language: 'python' | 'typescript' | 'json' | 'markdown' | 'env' | 'text';
  showLineNumbers?: boolean;
  maxHeightClass?: string;
}

interface Token {
  text: string;
  className: string;
}

const PY_KEYWORDS = new Set([
  'from',
  'import',
  'async',
  'def',
  'return',
  'if',
  'elif',
  'else',
  'for',
  'in',
  'try',
  'except',
  'with',
  'as',
  'await',
  'raise',
  'pass',
  'not',
  'and',
  'or',
  'is',
  'None',
  'True',
  'False',
  'class',
]);

const TS_KEYWORDS = new Set([
  'import',
  'export',
  'from',
  'const',
  'let',
  'var',
  'function',
  'async',
  'await',
  'return',
  'if',
  'else',
  'for',
  'of',
  'try',
  'catch',
  'finally',
  'type',
  'interface',
  'new',
  'typeof',
  'true',
  'false',
  'null',
  'undefined',
  'void',
  'as',
]);

function tokenizeLine(
  line: string,
  language: SyntaxViewerProps['language']
): Token[] {
  if (!line) return [{ text: ' ', className: '' }];

  if (language === 'env') {
    if (line.trimStart().startsWith('#')) {
      return [{ text: line, className: 'text-slate-500 italic' }];
    }
    const eqIndex = line.indexOf('=');
    if (eqIndex > 0) {
      return [
        { text: line.slice(0, eqIndex), className: 'text-[#60A5FA]' },
        { text: '=', className: 'text-slate-400' },
        { text: line.slice(eqIndex + 1), className: 'text-emerald-300' },
      ];
    }
    return [{ text: line, className: 'text-slate-200' }];
  }

  if (language === 'markdown') {
    const trimmed = line.trimStart();
    if (trimmed.startsWith('#')) {
      return [{ text: line, className: 'text-[#60A5FA] font-semibold' }];
    }
    if (trimmed.startsWith('```')) {
      return [{ text: line, className: 'text-amber-300' }];
    }
    if (trimmed.startsWith('|')) {
      return [{ text: line, className: 'text-slate-300' }];
    }
    if (trimmed.startsWith('- ')) {
      return [
        { text: line.slice(0, line.indexOf('- ') + 2), className: 'text-emerald-400' },
        { text: line.slice(line.indexOf('- ') + 2), className: 'text-slate-200' },
      ];
    }
    return [{ text: line, className: 'text-slate-200' }];
  }

  if (language === 'text') {
    return [{ text: line, className: 'text-slate-200' }];
  }

  if (language === 'json') {
    const tokens: Token[] = [];
    const regex = /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d+)?/g;
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(line)) !== null) {
      if (match.index > lastIndex) {
        tokens.push({ text: line.slice(lastIndex, match.index), className: 'text-slate-400' });
      }
      if (match[1]) {
        if (match[2]) {
          tokens.push({ text: match[1], className: 'text-[#60A5FA]' });
          tokens.push({ text: match[2], className: 'text-slate-400' });
        } else {
          tokens.push({ text: match[1], className: 'text-emerald-300' });
        }
      } else if (match[3]) {
        tokens.push({ text: match[3], className: 'text-amber-300' });
      } else {
        tokens.push({ text: match[0], className: 'text-sky-200' });
      }
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < line.length) {
      tokens.push({ text: line.slice(lastIndex), className: 'text-slate-400' });
    }
    return tokens;
  }

  const trimmed = line.trimStart();
  if (language === 'python' && (trimmed.startsWith('#') || trimmed.startsWith('"""'))) {
    return [
      {
        text: line,
        className: trimmed.startsWith('#') ? 'text-slate-500 italic' : 'text-emerald-300/90',
      },
    ];
  }
  if (
    language === 'typescript' &&
    (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*'))
  ) {
    return [{ text: line, className: 'text-slate-500 italic' }];
  }

  const keywords = language === 'python' ? PY_KEYWORDS : TS_KEYWORDS;
  const tokens: Token[] = [];
  const regex =
    /(@[a-zA-Z_][a-zA-Z0-9_.]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\/\/.*$|#.*$)|\b([a-zA-Z_][a-zA-Z0-9_]*)\b|(\b\d+(?:\.\d+)?\b)/g;

  let lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      tokens.push({ text: line.slice(lastIndex, match.index), className: 'text-slate-300' });
    }
    if (match[1]) {
      tokens.push({ text: match[1], className: 'text-amber-300' });
    } else if (match[2]) {
      tokens.push({ text: match[2], className: 'text-emerald-300' });
    } else if (match[3]) {
      const isPyComment = language === 'python' && match[3].startsWith('#');
      const isTsComment = language === 'typescript' && match[3].startsWith('//');
      if (isPyComment || isTsComment) {
        tokens.push({ text: match[3], className: 'text-slate-500 italic' });
      } else {
        tokens.push({ text: match[3], className: 'text-slate-300' });
      }
    } else if (match[4]) {
      const word = match[4];
      if (keywords.has(word)) {
        tokens.push({ text: word, className: 'text-[#60A5FA] font-medium' });
      } else if (/^[A-Z][a-zA-Z0-9_]*$/.test(word)) {
        tokens.push({ text: word, className: 'text-sky-200' });
      } else {
        tokens.push({ text: word, className: 'text-slate-100' });
      }
    } else if (match[5]) {
      tokens.push({ text: match[5], className: 'text-amber-200' });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < line.length) {
    tokens.push({ text: line.slice(lastIndex), className: 'text-slate-300' });
  }

  return tokens;
}

export const SyntaxViewer: React.FC<SyntaxViewerProps> = ({
  code,
  language,
  showLineNumbers = true,
  maxHeightClass = '',
}) => {
  const tokenizedLines = useMemo(() => {
    const lines = code.replace(/\r\n/g, '\n').split('\n');
    return lines.map((line) => tokenizeLine(line, language));
  }, [code, language]);

  return (
    <div
      className={`overflow-auto bg-[#080D18] font-mono text-[12px] leading-[1.6] ${maxHeightClass}`}
    >
      <pre className="p-4 m-0 min-w-max">
        <code>
          {tokenizedLines.map((tokens, idx) => (
            <div key={idx} className="flex hover:bg-slate-800/35 px-1 -mx-1 rounded-sm">
              {showLineNumbers && (
                <span className="select-none w-9 pr-4 text-right text-slate-600 tabular-nums shrink-0">
                  {idx + 1}
                </span>
              )}
              <span className="whitespace-pre">
                {tokens.map((tok, tIdx) => (
                  <span key={tIdx} className={tok.className}>
                    {tok.text}
                  </span>
                ))}
              </span>
            </div>
          ))}
        </code>
      </pre>
    </div>
  );
};
