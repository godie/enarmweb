/**
 * Safely renders plain text or lightweight Markdown clinical guide content
 * as React elements without dangerouslySetInnerHTML, preventing XSS injection.
 */

const INLINE_PATTERN = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g;

function renderInline(text, keyPrefix) {
  const parts = text.split(INLINE_PATTERN);
  return parts.map((part, index) => {
    const key = `${keyPrefix}-in-${index}`;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return <code key={key} className="v2-kb-inline-code">{part.slice(1, -1)}</code>;
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return <em key={key}>{part.slice(1, -1)}</em>;
    }
    return part;
  });
}

export function renderArticleContent(rawContent) {
  if (typeof rawContent !== 'string' || !rawContent.trim()) {
    return null;
  }

  const lines = rawContent.replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingText = headingMatch[2].trim();
      const key = `block-${blocks.length}`;
      if (level === 1) {
        blocks.push(
          <h3 key={key} className="v2-kb-section-heading">
            {renderInline(headingText, key)}
          </h3>
        );
      } else if (level === 2) {
        blocks.push(
          <h3 key={key} className="v2-kb-section-heading">
            {renderInline(headingText, key)}
          </h3>
        );
      } else {
        blocks.push(
          <h4 key={key} className="v2-kb-subsection-heading">
            {renderInline(headingText, key)}
          </h4>
        );
      }
      i += 1;
      continue;
    }

    // Unordered list (-, *, •)
    if (/^([-*•])\s+/.test(trimmed)) {
      const items = [];
      const listKey = `block-${blocks.length}`;
      while (i < lines.length && /^([-*•])\s+/.test(lines[i].trim())) {
        const itemText = lines[i].trim().replace(/^([-*•])\s+/, '');
        items.push(
          <li key={`${listKey}-li-${items.length}`}>
            {renderInline(itemText, `${listKey}-li-${items.length}`)}
          </li>
        );
        i += 1;
      }
      blocks.push(
        <ul key={listKey} className="v2-kb-list">
          {items}
        </ul>
      );
      continue;
    }

    // Ordered list (1. , 2. )
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      const listKey = `block-${blocks.length}`;
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        const itemText = lines[i].trim().replace(/^\d+\.\s+/, '');
        items.push(
          <li key={`${listKey}-ol-${items.length}`}>
            {renderInline(itemText, `${listKey}-ol-${items.length}`)}
          </li>
        );
        i += 1;
      }
      blocks.push(
        <ol key={listKey} className="v2-kb-list v2-kb-list-ordered">
          {items}
        </ol>
      );
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^#{1,3}\s+/.test(lines[i].trim()) &&
      !/^([-*•])\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i += 1;
    }
    const paraKey = `block-${blocks.length}`;
    blocks.push(
      <p key={paraKey} className="v2-kb-paragraph">
        {renderInline(paraLines.join(' '), paraKey)}
      </p>
    );
  }

  return blocks;
}
