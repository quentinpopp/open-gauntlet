import fs from 'fs';
import path from 'path';
import { LANGUAGES, extensionOf } from './languages';
import { localizeMarkdown } from './localize';
import type { Problem, ProblemLevel, TestSuite, TestCase } from '@/types';

const PROBLEMS_DIR = path.join(process.cwd(), 'problems');
const isDev = process.env.NODE_ENV === 'development';

let cachedProblems: Problem[] | null = null;

interface MetaJson {
  title: string;
  difficulty: 'easy' | 'medium' | 'hard';
  tags: string[];
  time_limit_minutes: number;
  languages: string[];
  class_name: string;
}

/**
 * Validate a test case has the correct shape.
 */
function validateTestCase(tc: unknown, problemId: string, level: number, index: number): TestCase {
  const t = tc as Record<string, unknown>;
  if (!t.name || typeof t.name !== 'string') {
    throw new Error(`Problem ${problemId} L${level} test ${index}: missing or invalid 'name'`);
  }
  if (t.code && typeof t.code === 'object') {
    return { ...(t as unknown as TestCase), operations: [], expected: [] };
  }
  if (!Array.isArray(t.operations) || t.operations.length === 0) {
    throw new Error(`Problem ${problemId} L${level} test "${t.name}": missing or empty 'operations'`);
  }
  if (!Array.isArray(t.expected)) {
    throw new Error(`Problem ${problemId} L${level} test "${t.name}": missing 'expected' array`);
  }
  if (t.operations.length !== t.expected.length) {
    throw new Error(
      `Problem ${problemId} L${level} test "${t.name}": operations (${t.operations.length}) and expected (${(t.expected as unknown[]).length}) length mismatch`
    );
  }
  return t as unknown as TestCase;
}

/**
 * Validate a test suite has visible and hidden arrays.
 */
function validateTestSuite(data: unknown, problemId: string, level: number): TestSuite {
  const d = data as Record<string, unknown>;
  if (!Array.isArray(d.visible)) {
    throw new Error(`Problem ${problemId} L${level}: test file missing 'visible' array`);
  }
  if (!Array.isArray(d.hidden)) {
    throw new Error(`Problem ${problemId} L${level}: test file missing 'hidden' array`);
  }
  return {
    visible: d.visible.map((tc, i) => validateTestCase(tc, problemId, level, i)),
    hidden: d.hidden.map((tc, i) => validateTestCase(tc, problemId, level, i)),
  };
}

function loadStarterCode(dir: string, languages: string[]): Record<string, string> {
  const starterCode: Record<string, string> = {};
  for (const lang of languages) {
    const ext = LANGUAGES[lang]?.extension ?? lang;
    const starterPath = path.join(dir, `starter.${ext}`);
    if (fs.existsSync(starterPath)) {
      starterCode[lang] = fs.readFileSync(starterPath, 'utf-8');
    }
  }
  return starterCode;
}

/** The first non-empty line after the heading, as plain text. */
function summaryOf(markdown: string): string {
  const lines = markdown.split('\n');
  const heading = lines.findIndex((l) => /^#\s+Level\s+\d+/.test(l));
  if (heading < 0) return '';
  const summary = lines.slice(heading + 1).map((l) => l.trim()).find((l) => l && !l.startsWith('#')) ?? '';
  return summary.replace(/\*\*|`/g, '');
}

/** Method name -> parameter names, from the Python reference solutions of all levels. */
function pythonMethods(problem: Problem): Map<string, string[]> {
  // A later level's solution may have dropped a method that an earlier level asks for
  const solutions = problem.levels.map((l) => getSolutionCode(problem.id, l.level, 'python') ?? '');
  return new Map(
    Array.from(solutions.join('\n').matchAll(/^\s+def ([a-z]\w*)\(self\b,?\s*([^)]*)\)/gm), (m) => [
      m[1],
      m[2].split(',').map((p) => p.split(/[=:]/)[0].trim()).filter(Boolean),
    ])
  );
}

/** Keys of the maps the specs show, such as "total_handled": the tests expect them as written. */
function dataKeys(problem: Problem, methods: Map<string, string[]>): Set<string> {
  const text = problem.levels.map((l) => l.description).join('\n');
  const parameters = new Set(Array.from(methods.values()).flat());
  return new Set(
    Array.from(text.matchAll(/"(\w+)"\s*:/g), (m) => m[1]).filter((key) => !parameters.has(key))
  );
}

/** Add the level descriptions rewritten for each language of the problem. */
export function localizeProblem(problem: Problem): Problem {
  const methods = pythonMethods(problem);
  const keys = dataKeys(problem, methods);
  return {
    ...problem,
    levels: problem.levels.map((level) => {
      const localized: NonNullable<ProblemLevel['localized']> = {};
      for (const language of problem.languages.filter((l) => l !== 'python')) {
        const solution = getSolutionCode(problem.id, level.level, language) ?? '';
        const description = localizeMarkdown(level.description, language, {
          className: problem.className,
          methods,
          keys,
          solution,
        });
        localized[language] = { description, summary: summaryOf(description) };
      }
      return { ...level, localized };
    }),
  };
}

function loadProblem(dir: string): Problem {
  const id = path.basename(dir);
  const meta: MetaJson = JSON.parse(
    fs.readFileSync(path.join(dir, 'meta.json'), 'utf-8')
  );

  const levels: ProblemLevel[] = [];
  // Stops at the first missing level
  for (let level = 1; level <= 10; level++) {
    const mdPath = path.join(dir, `level-${level}.md`);
    const testPath = path.join(dir, `level-${level}.test.json`);

    if (!fs.existsSync(mdPath) || !fs.existsSync(testPath)) break;

    const description = fs.readFileSync(mdPath, 'utf-8');
    const rawTestData = JSON.parse(fs.readFileSync(testPath, 'utf-8'));
    const testSuite = validateTestSuite(rawTestData, id, level);

    // Extract title from markdown heading (e.g. "# Level 1: Basic Routing" -> "Basic Routing")
    const headingMatch = description.match(/^#\s+Level\s+\d+:\s*(.+)/m);
    const levelTitle = headingMatch ? headingMatch[1].trim() : `Level ${level}`;

    const summary = summaryOf(description);

    levels.push({
      level,
      title: levelTitle,
      summary,
      description,
      testCases: testSuite,
    });
  }

  // Extract description from problem.md (first non-empty, non-heading line)
  let description = '';
  const problemMdPath = path.join(dir, 'problem.md');
  if (fs.existsSync(problemMdPath)) {
    const problemMd = fs.readFileSync(problemMdPath, 'utf-8');
    const mdLines = problemMd.split('\n');
    for (const line of mdLines) {
      const trimmed = line.trim();
      if (trimmed && !trimmed.startsWith('#')) {
        description = trimmed;
        break;
      }
    }
  }

  return {
    id,
    title: meta.title,
    description,
    difficulty: meta.difficulty,
    tags: meta.tags,
    className: meta.class_name,
    timeLimit: meta.time_limit_minutes,
    languages: meta.languages,
    starterCode: loadStarterCode(dir, meta.languages),
    levels,
  };
}

export function loadAllProblems(): Problem[] {
  // In development, skip cache so problem edits are picked up without restart
  if (cachedProblems && !isDev) return cachedProblems;

  const entries = fs.readdirSync(PROBLEMS_DIR, { withFileTypes: true });
  const problems: Problem[] = [];

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    if (entry.name.startsWith('_')) continue; // skip _template

    const problemDir = path.join(PROBLEMS_DIR, entry.name);
    const metaPath = path.join(problemDir, 'meta.json');
    if (!fs.existsSync(metaPath)) continue;

    try {
      problems.push(loadProblem(problemDir));
    } catch (err) {
      console.error(`Failed to load problem ${entry.name}:`, err);
    }
  }

  cachedProblems = problems;
  return problems;
}

export function getProblemById(id: string): Problem | undefined {
  return loadAllProblems().find((p) => p.id === id);
}

/**
 * Strip hidden test cases and test case details from problem list responses.
 */
export function stripTestCases(problem: Problem): Problem {
  return {
    ...problem,
    levels: problem.levels.map((level) => ({
      ...level,
      testCases: { visible: [], hidden: [] },
    })),
  };
}

/**
 * Strip hidden test cases but keep visible ones (for single problem view).
 */
export function stripHiddenTests(problem: Problem): Problem {
  return {
    ...problem,
    levels: problem.levels.map((level) => ({
      ...level,
      testCases: {
        visible: level.testCases.visible,
        hidden: [], // hide hidden tests from client
        hiddenCount: level.testCases.hidden.length,
      },
    })),
  };
}

export function getSolutionCode(problemId: string, level: number, language: string = 'python'): string | null {
  if (!Object.hasOwn(LANGUAGES, language)) return null;
  const solutionPath = path.join(PROBLEMS_DIR, problemId, 'solutions', `level-${level}.${extensionOf(language)}`);
  if (!fs.existsSync(solutionPath)) return null;
  return fs.readFileSync(solutionPath, 'utf-8');
}
