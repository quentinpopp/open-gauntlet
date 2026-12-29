'use client';

import { useEffect, useRef } from 'react';
import dynamic from 'next/dynamic';
import type { SessionSettings } from '@/hooks/useSession';
import { registerKotlinCompletion } from '@/components/kotlin-completion';
import { registerLspCompletion } from '@/components/lsp-completion';
import { LANGUAGES } from '@/lib/languages';
import { useTheme } from '@/lib/theme';

const MonacoEditor = dynamic(() => import('@monaco-editor/react'), { ssr: false });

interface EditorProps {
  code: string;
  language: string;
  readOnly: boolean;
  settings: SessionSettings;
  onChange: (value: string) => void;
  /** Model name without extension; language server completion is for the solution only */
  file?: string;
  /** Ctrl/Cmd+Enter inside this editor */
  onRun?: () => void;
}

export default function Editor({ code, language, readOnly, settings, onChange, file = 'solution', onRun }: EditorProps) {
  // Monaco keeps the action registered on mount, so it has to read the latest handler
  const run = useRef(onRun);
  useEffect(() => {
    run.current = onRun;
  });
  const theme = useTheme();
  const { monaco: monacoLanguage, extension } = LANGUAGES[language] ?? LANGUAGES.javascript;

  return (
    <MonacoEditor
      height="100%"
      language={monacoLanguage}
      // The TypeScript service goes by the file extension
      path={`${file}.${extension}`}
      value={code}
      theme={theme === 'light' ? 'vs' : 'vs-dark'}
      onMount={(editor, monaco) => {
        if (run.current) {
          editor.addAction({
            id: 'open-gauntlet.run',
            label: 'Run',
            keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter],
            run: () => run.current?.(),
          });
        }
        if (language === 'kotlin') registerKotlinCompletion(monaco);
        if (language === 'go' || language === 'rust' || language === 'java') registerLspCompletion(monaco, language);
        if (language === 'typescript') {
          const service = monaco.languages.typescript ?? monaco.typescript;
          service.typescriptDefaults.setCompilerOptions({
            target: service.ScriptTarget.ESNext,
            strict: true,
            allowNonTsExtensions: true,
          });
        }
      }}
      onChange={(value) => onChange(value ?? '')}
      options={{
        readOnly,
        fontSize: settings.fontSize,
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        wordWrap: 'on',
        lineNumbers: 'on',
        renderLineHighlight: 'line',
        automaticLayout: true,
        quickSuggestions: settings.autocomplete,
        suggestOnTriggerCharacters: settings.autocomplete,
        acceptSuggestionOnCommitCharacter: settings.autocomplete,
        wordBasedSuggestions: language === 'kotlin' ? 'off' : 'matchingDocuments',
        tabSize: 4,
        insertSpaces: true,
        cursorBlinking: 'smooth',
        padding: { top: 12 },
      }}
    />
  );
}
