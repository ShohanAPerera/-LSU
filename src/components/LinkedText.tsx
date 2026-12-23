import { Fragment } from 'react';

interface LinkedTextProps {
  text: string;
  linkClassName?: string;
}

const URL_TOKEN_REGEX = /((?:https?:\/\/|www\.)[^\s<>"']+)/gi;

function splitTrailingPunctuation(raw: string): { urlText: string; trailing: string } {
  let urlText = raw;
  let trailing = '';

  // Strip common trailing sentence punctuation (keeping balanced parentheses)
  while (urlText.length > 0) {
    const lastChar = urlText[urlText.length - 1];
    if ('.,;:!?\'"'.includes(lastChar)) {
      trailing = lastChar + trailing;
      urlText = urlText.slice(0, -1);
      continue;
    }
    if (lastChar === ')' || lastChar === ']') {
      const openChar = lastChar === ')' ? '(' : '[';
      const openCount = (urlText.match(new RegExp(`\\${openChar}`, 'g')) || []).length;
      const closeCount = (urlText.match(new RegExp(`\\${lastChar}`, 'g')) || []).length;
      if (closeCount > openCount) {
        trailing = lastChar + trailing;
        urlText = urlText.slice(0, -1);
        continue;
      }
    }
    break;
  }

  return { urlText, trailing };
}

function toSafeHttpHref(urlText: string): string | null {
  const candidate = urlText.toLowerCase().startsWith('www.') ? `https://${urlText}` : urlText;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function LinkedText({
  text,
  linkClassName = 'text-[#8B0000] underline decoration-[#8B0000]/45 hover:decoration-[#8B0000] font-medium break-all',
}: LinkedTextProps) {
  if (!text) return null;

  const parts = text.split(URL_TOKEN_REGEX);

  return (
    <>
      {parts.map((part, index) => {
        if (!part) return null;
        if (/^(?:https?:\/\/|www\.)/i.test(part)) {
          const { urlText, trailing } = splitTrailingPunctuation(part);
          const safeHref = toSafeHttpHref(urlText);
          if (safeHref) {
            return (
              <Fragment key={index}>
                <a
                  href={safeHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className={linkClassName}
                >
                  {urlText}
                </a>
                {trailing}
              </Fragment>
            );
          }
        }
        return <Fragment key={index}>{part}</Fragment>;
      })}
    </>
  );
}
