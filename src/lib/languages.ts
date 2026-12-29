/** Everything that differs between languages in the UI and on disk. Safe to import on the client. */

export interface Language {
  label: string;
  extension: string;
  /** Monaco's language id */
  monaco: string;
}

export const LANGUAGES: Record<string, Language> = {
  python: { label: 'Python', extension: 'py', monaco: 'python' },
  kotlin: { label: 'Kotlin', extension: 'kt', monaco: 'kotlin' },
  java: { label: 'Java', extension: 'java', monaco: 'java' },
  typescript: { label: 'TypeScript', extension: 'ts', monaco: 'typescript' },
  go: { label: 'Go', extension: 'go', monaco: 'go' },
  rust: { label: 'Rust', extension: 'rs', monaco: 'rust' },
  javascript: { label: 'JavaScript', extension: 'js', monaco: 'javascript' },
};

export function extensionOf(language: string): string {
  if (!Object.hasOwn(LANGUAGES, language)) throw new Error(`Unsupported language: ${language}`);
  return LANGUAGES[language].extension;
}

export function camelCase(name: string): string {
  return name.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase());
}

export function pascalCase(name: string): string {
  const camel = camelCase(name);
  return camel.charAt(0).toUpperCase() + camel.slice(1);
}

/** The method name as written in the given language; test files use snake_case. */
export function methodName(name: string, language: string): string {
  if (language === 'python' || language === 'rust') return name;
  if (language === 'go') return pascalCase(name);
  return camelCase(name);
}
