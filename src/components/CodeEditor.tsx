/**
 * A JavaScript code editor (Monaco, the editor of VS Code), bundled with the
 * app: no CDN, so the Content-Security-Policy stays same-origin. Lazy-load the
 * page that uses it; Monaco is large.
 */
import { useEffect, useRef } from 'react';
import Editor, { loader, type OnMount } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import TsWorker from 'monaco-editor/language/typescript/ts.worker?worker';
import { useTheme } from '@mui/material';

self.MonacoEnvironment = {
  getWorker: (_id: string, label: string) => (label === 'typescript' || label === 'javascript' ? new TsWorker() : new EditorWorker()),
};
loader.config({ monaco });

const js = monaco.typescript.javascriptDefaults;
js.setCompilerOptions({
  target: monaco.typescript.ScriptTarget.ESNext,
  allowNonTsExtensions: true,
  allowJs: true,
  checkJs: false,
  noLib: false,
  lib: ['es2022'],
});
// Syntax errors are marked; type errors are not (the code is JavaScript), but types still drive completion.
js.setDiagnosticsOptions({ noSemanticValidation: true, noSyntaxValidation: false });

let extraLib: monaco.IDisposable | null = null;

export interface CodeEditorProps {
  value: string;
  onChange: (value: string) => void;
  /** TypeScript declarations that drive autocomplete (the function context and the organization's modules). */
  types?: string;
  /** Lines to mark as errors, with their message. */
  errors?: { line: number; message: string }[];
  readOnly?: boolean;
  height?: number | string;
  ariaLabel?: string;
}

export default function CodeEditor({ value, onChange, types, errors, readOnly, height = 480, ariaLabel = 'Code' }: CodeEditorProps) {
  const theme = useTheme();
  const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);

  useEffect(() => {
    if (types === undefined) return;
    extraLib?.dispose();
    extraLib = js.addExtraLib(types, 'file:///rifcrm-functions.d.ts');
  }, [types]);

  useEffect(() => {
    const model = editorRef.current?.getModel();
    if (!model) return;
    monaco.editor.setModelMarkers(
      model,
      'rifcrm',
      (errors ?? []).map((e) => ({ severity: monaco.MarkerSeverity.Error, message: e.message, startLineNumber: e.line, endLineNumber: e.line, startColumn: 1, endColumn: model.getLineMaxColumn(Math.min(e.line, model.getLineCount())) })),
    );
  }, [errors, value]);

  const onMount: OnMount = (editor) => {
    editorRef.current = editor;
  };

  return (
    <Editor
      height={height}
      language="javascript"
      path="file:///function.js"
      value={value}
      onChange={(v) => onChange(v ?? '')}
      onMount={onMount}
      theme={theme.palette.mode === 'dark' ? 'vs-dark' : 'vs'}
      options={{
        readOnly,
        minimap: { enabled: false },
        fontSize: 13,
        tabSize: 2,
        scrollBeyondLastLine: false,
        automaticLayout: true,
        wordWrap: 'on',
        ariaLabel,
        fixedOverflowWidgets: true,
      }}
    />
  );
}
