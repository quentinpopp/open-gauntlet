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
    // The blocks in the level files don't name a language
    .replace(/^```[ \t]*(\r?\n[\s\S]*?^```)/gm, `\`\`\`${language}$1`);
  return (
    <div className="prose-pad max-w-none">
      <h2>{title}</h2>
      <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
        {body}
      </ReactMarkdown>
    </div>
  );
}
