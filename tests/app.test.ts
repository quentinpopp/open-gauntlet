import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { NextRequest } from 'next/server';
import { extensionOf, LANGUAGES } from '@/lib/languages';
import { localizeProblem, stripHiddenTests } from '@/lib/problems';
import Description from '@/components/Description';
import { reducer } from '@/hooks/useSession';
import { proxy } from '@/proxy';
import { problems } from './helpers';

const translated = Object.keys(LANGUAGES).filter((l) => l !== 'python' && l !== 'javascript');

describe.each(problems)('$id', (problem) => {
  test('has starter code and tests for every language', () => {
    for (const language of problem.languages) {
      expect(problem.starterCode[language], extensionOf(language)).toBeTruthy();
      for (const level of problem.levels) {
        for (const tc of [...level.testCases.visible, ...level.testCases.hidden]) {
          if (tc.code) expect(tc.code[language], `${tc.name}, ${language}`).toBeTruthy();
          else expect(tc.expected, tc.name).toHaveLength(tc.operations.length);
        }
      }
    }
  });

  test('withholds the hidden tests, but not how many there are', () => {
    stripHiddenTests(problem).levels.forEach((level, i) => {
      expect(level.testCases.hidden).toEqual([]);
      expect(level.testCases.hiddenCount).toBe(problem.levels[i].testCases.hidden.length);
    });
  });

  test('summaries are plain text', () => {
    for (const level of localizeProblem(problem).levels) {
      for (const { summary } of [level, ...Object.values(level.localized!)]) {
        expect(summary).toBeTruthy();
        expect(summary).not.toMatch(/\*\*|`/);
      }
    }
  });

  test.each(problem.languages)('the %s descriptions show every heading and code block', (language) => {
    for (const level of localizeProblem(problem).levels) {
      const markdown = level.localized![language]?.description ?? level.description;
      const html = renderToStaticMarkup(createElement(Description, { title: level.title, markdown, language }));
      const prose = level.description.replace(/^```[\s\S]*?^```/gm, '');
      // The title replaces the first heading
      expect(html.match(/<h\d/g), `level ${level.level}`).toHaveLength(prose.match(/^#+ /gm)!.length);
      const blocks = level.description.match(/^```/gm)?.length ?? 0;
      expect(html.match(/<pre>/g) ?? []).toHaveLength(blocks / 2);
      expect(html.match(new RegExp(`language-${language}\\b`, 'g')) ?? []).toHaveLength(blocks / 2);
      expect(html).not.toContain('```');
    }
  });

  test.each(translated)('the %s description has no Python left', (language) => {
    for (const level of localizeProblem(problem).levels) {
      const { description } = level.localized![language];
      expect(description).not.toMatch(/\b(True|False|RuntimeError)\b/);
      if (language !== 'rust') expect(description).not.toMatch(/\bNone\b/);
    }
  });
});

describe('API access', () => {
  const status = (host: string, origin?: string) =>
    proxy(new NextRequest('http://localhost:3000/api/run', { headers: { host, ...(origin && { origin }) } })).status;

  test('the app itself is let in', () => {
    expect(status('localhost:3000')).toBe(200);
    expect(status('127.0.0.1:3000', 'http://127.0.0.1:3000')).toBe(200);
  });

  test('other sites and host names are not', () => {
    expect(status('localhost:3000', 'https://example.com')).toBe(403);
    expect(status('example.com')).toBe(403);
    expect(status('localhost:3000', 'null')).toBe(403);
  });
});

test('test results survive a pause', () => {
  const running = {
    session: { startedAt: 1000 }, paused: false, leftTab: 'settings',
    testResults: [{ name: 'a test', passed: true }], testResultsPassed: true, runOutput: { stdout: 'printed', stderr: '' },
  } as unknown as Parameters<typeof reducer>[0];
  const paused = reducer(running, { type: 'PAUSE' });
  expect(reducer(paused, { type: 'RESUME', startedAt: 5000 })).toEqual({ ...running, session: { startedAt: 5000 } });
});
