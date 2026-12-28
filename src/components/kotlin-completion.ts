import type { Monaco } from '@monaco-editor/react';
import type { Completion, TextEdit } from '@/lib/kotlin-lsp';

// The parts of Monaco's types used here (monaco-editor's typings are not installed)
type Position = { lineNumber: number; column: number };
type Model = {
  getValue(endOfLine: number): string;
  getEOL(): string;
  getOffsetAt(position: Position): number;
  getPositionAt(offset: number): Position;
  getWordUntilPosition(position: Position): { word: string; startColumn: number };
};

const APPLY_COMMAND = 'open-gauntlet.applyKotlinCompletion';
let registered = false;

async function post<T>(url: string, body: object): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
}

// The language server counts lines with \n, whatever the editor uses
const text = (monaco: Monaco, model: Model) => model.getValue(monaco.editor.EndOfLinePreference.LF);

/** Where the cursor belongs inside the text a completion inserted. */
function caretOffset(inserted: string, item: Completion): number {
  const lambda = inserted.indexOf('{  }');
  if (lambda >= 0) return lambda + 2;
  const takesArguments = item.detail.startsWith('(') && !item.detail.startsWith('()');
  return inserted.endsWith('()') && takesArguments ? inserted.length - 1 : inserted.length;
}

async function applyCompletion(monaco: Monaco, model: Model, item: Completion) {
  const code = text(monaco, model);
  const editor = monaco.editor.getEditors().find((e: { getModel(): unknown }) => e.getModel() === model);
  const cursor = editor?.getPosition();
  if (!editor || !cursor) return;

  const { edits } = await post<{ edits: TextEdit[] }>('/api/complete/apply', { code, id: item.id });
  if (!edits.length || text(monaco, model) !== code) return; // typed on in the meantime

  const offsetOf = (line: number, character: number) =>
    model.getOffsetAt({ lineNumber: line + 1, column: character + 1 });
  const cursorOffset = model.getOffsetAt(cursor);
  const eolExtra = model.getEOL().length - 1;

  // New cursor = old one, shifted by everything inserted before it (imports)
  let line = cursor.lineNumber;
  let shift = 0;
  for (const edit of edits) {
    const start = offsetOf(edit.range.start.line, edit.range.start.character);
    const end = offsetOf(edit.range.end.line, edit.range.end.character);
    if (start > cursorOffset) continue;
    const newLength = edit.newText.length + eolExtra * (edit.newText.split('\n').length - 1);
    shift += (end === cursorOffset ? caretOffset(edit.newText, item) : newLength) - (end - start);
    if (end < cursorOffset) line += edit.newText.split('\n').length - 1;
  }

  editor.executeEdits(
    'kotlin-completion',
    edits.map((e) => ({
      range: new monaco.Range(
        e.range.start.line + 1,
        e.range.start.character + 1,
        e.range.end.line + 1,
        e.range.end.character + 1
      ),
      text: e.newText,
    }))
  );
  const position = model.getPositionAt(cursorOffset + shift);
  editor.setPosition(position.lineNumber >= line ? position : { lineNumber: line, column: position.column });
  editor.focus();
}

/** Register IntelliJ-style completion for Kotlin. Safe to call more than once. */
export function registerKotlinCompletion(monaco: Monaco) {
  if (registered) return;
  registered = true;

  // Start the language server early; its first start takes a while
  void post('/api/complete', {}).catch(() => {});

  monaco.editor.registerCommand(APPLY_COMMAND, (_: unknown, model: Model, item: Completion) => {
    void applyCompletion(monaco, model, item);
  });

  const kinds = monaco.languages.CompletionItemKind;
  // Language server protocol kind -> Monaco kind
  const kindMap: Record<number, number> = {
    2: kinds.Method, 3: kinds.Function, 4: kinds.Constructor, 5: kinds.Field, 6: kinds.Variable,
    7: kinds.Class, 8: kinds.Interface, 9: kinds.Module, 10: kinds.Property, 13: kinds.Enum,
    14: kinds.Keyword, 20: kinds.EnumMember, 21: kinds.Constant, 22: kinds.Struct, 25: kinds.TypeParameter,
  };

  monaco.languages.registerCompletionItemProvider('kotlin', {
    triggerCharacters: ['.'],
    async provideCompletionItems(model: Model, position: Position) {
      const { items } = await post<{ items: Completion[] }>('/api/complete', {
        code: text(monaco, model),
        line: position.lineNumber - 1,
        character: position.column - 1,
      });
      const word = model.getWordUntilPosition(position);
      const range = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, position.column);

      return {
        incomplete: true, // ask again while the user keeps typing
        suggestions: items.map((item) => ({
          label: { label: item.label, detail: item.detail, description: item.description },
          kind: kindMap[item.kind ?? 0] ?? kinds.Text,
          sortText: item.sortText,
          // Leaves the text as it is; the command then applies the real edits
          insertText: word.word,
          range,
          command: { id: APPLY_COMMAND, title: 'Complete', arguments: [model, item] },
        })),
      };
    },
  });
}
