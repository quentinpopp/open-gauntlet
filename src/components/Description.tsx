'use client';

import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';

interface DescriptionProps {
  title: string;
  markdown: string;
  /** The language of the code blocks */
  language: string;
}

export default function Description({ title, markdown, language }: DescriptionProps) {
  const body = markdown
    // The title is shown above
    .replace(/^\s*#\s+Level\s+\d+.*(\r?\n|$)/, '')
    // Name the language of the blocks that don't. Those that do have to match too,
    // or their end would be taken for the start of a block
    .replace(/^```([^\r\n]*)(\r?\n[\s\S]*?^```)/gm, (_, name, rest) => '```' + (name.trim() || language) + rest);
  return (
    <div className="prose-pad max-w-none">
      <h2>{title}</h2>
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
        {body}
      </ReactMarkdown>
    </div>
  );
}
