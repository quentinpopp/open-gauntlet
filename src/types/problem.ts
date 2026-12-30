export interface Problem {
  id: string;
  title: string;
  description: string; // from problem.md first content line
  difficulty: 'easy' | 'medium' | 'hard';
  tags: string[];
  className: string;
  timeLimit: number; // minutes
  languages: string[];
  starterCode: Record<string, string>;
  levels: ProblemLevel[];
}

export interface ProblemLevel {
  level: number; // 1-based
  title: string;
  summary: string; // first line after heading
  description: string; // markdown
  testCases: TestSuite;
  /** summary and description rewritten for the other languages; Python's is the original */
  localized?: Record<string, { summary: string; description: string }>;
}

export interface TestSuite {
  visible: TestCase[];
  hidden: TestCase[];
  /** How many hidden tests there are, where the tests themselves are withheld. */
  hiddenCount?: number;
}

export interface TestCase {
  name: string;
  operations: (string | number | boolean | null)[][];
  expected: string[];
  /** Test written as code per language, for what operation lists can't express (errors, timing, threads). */
  code?: Record<string, string>;
}
