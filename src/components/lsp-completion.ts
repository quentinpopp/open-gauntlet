import type { Monaco } from '@monaco-editor/react';
import type { Suggestion } from '@/lib/lsp';

// The parts of Monaco's types used here (monaco-editor's typings are not installed)
type Position = { lineNumber: number; column: number };
type Model = {
  uri: { path: string };
  getValue(endOfLine: number): string;
  getWordUntilPosition(position: Position): { word: string; startColumn: number };
};

const registered = new Set<string>();

async function complete(body: object): Promise<Suggestion[]> {
  const res = await fetch('/api/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return (await res.json()).items ?? [];
}

/** Completion from a language server (Go, Rust, Java). Safe to call more than once. */
export function registerLspCompletion(monaco: Monaco, language: string) {
  if (registered.has(language)) return;
  registered.add(language);

  // Start the language server early; its first start takes a while
  void complete({ language }).catch(() => {});

  const kinds = monaco.languages.CompletionItemKind;
  // Language server protocol kind -> Monaco kind
  const kindMap: Record<number, number> = {
    2: kinds.Method, 3: kinds.Function, 4: kinds.Constructor, 5: kinds.Field, 6: kinds.Variable,
    7: kinds.Class, 8: kinds.Interface, 9: kinds.Module, 10: kinds.Property, 13: kinds.Enum,
    14: kinds.Keyword, 15: kinds.Snippet, 20: kinds.EnumMember, 21: kinds.Constant, 22: kinds.Struct,
    25: kinds.TypeParameter,
  };

  monaco.languages.registerCompletionItemProvider(language, {
    triggerCharacters: language === 'rust' ? ['.', ':'] : ['.'],
    async provideCompletionItems(model: Model, position: Position) {
      // The server only knows the solution, not the custom test
      if (!model.uri.path.includes('solution')) return { suggestions: [] };
      const items = await complete({
        language,
        // The language server counts lines with \n, whatever the editor uses
        code: model.getValue(monaco.editor.EndOfLinePreference.LF),
        line: position.lineNumber - 1,
        character: position.column - 1,
      });
      const word = model.getWordUntilPosition(position);
      const range = (start?: { line: number; character: number }) =>
        start
          ? new monaco.Range(start.line + 1, start.character + 1, position.lineNumber, position.column)
          : new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, position.column);

      return {
        incomplete: true, // ask again while the user keeps typing
        suggestions: items.map((item) => ({
          label: { label: item.label, description: item.detail },
          kind: kindMap[item.kind ?? 0] ?? kinds.Text,
          sortText: item.sortText,
          filterText: item.filterText,
          insertText: item.insertText,
          insertTextRules: item.isSnippet ? monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet : undefined,
          range: range(item.start),
          additionalTextEdits: item.extraEdits.map((e) => ({
            range: new monaco.Range(
              e.range.start.line + 1,
              e.range.start.character + 1,
              e.range.end.line + 1,
              e.range.end.character + 1
            ),
            text: e.newText,
          })),
        })),
      };
    },
  });
}
