// The editor for written texts: TipTap, with only what a stored text may hold. It is loaded
// only when someone writes (ADR 0020). Pasted content goes through the editor's own
// document model, so whatever it has no shape for is dropped.
//
// "injectCSS" is off because the editor would otherwise add a style element to the page, which the
// Content Security Policy blocks. Its styles are in courses.css instead.
import { isLinkAddress, type TextBody } from '@hs-ssom/shared';
import { Table, TableCell, TableHeader, TableRow } from '@tiptap/extension-table';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useState } from 'react';
import { storable } from './text.ts';
import './courses.css';

interface Props {
  initial: TextBody;
  /** Called with the text as it would be stored, after every change. */
  onChange: (body: TextBody) => void;
}

/** "example.com" is taken to mean a web address. Others are left to be refused. */
const withScheme = (address: string) =>
  /^[a-z][a-z0-9+.-]*:/i.test(address) ? address : `https://${address}`;

export default function TextEditor({ initial, onChange }: Props) {
  const [linking, setLinking] = useState(false);
  const [address, setAddress] = useState('');
  const editor = useEditor({
    injectCSS: false,
    content: initial,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3, 4] },
        link: { openOnClick: false, autolink: false, linkOnPaste: false },
        blockquote: false,
        code: false,
        codeBlock: false,
        horizontalRule: false,
        strike: false,
        underline: false,
        trailingNode: false,
      }),
      // Column resizing would add styles of its own.
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
    ],
    editorProps: {
      attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Text' },
    },
    onCreate: ({ editor: created }) => onChange(storable(created.getJSON())),
    onUpdate: ({ editor: changed }) => onChange(storable(changed.getJSON())),
  });
  const state = useEditorState({
    editor,
    selector: ({ editor: current }) => ({
      heading: current?.isActive('heading') ?? false,
      bold: current?.isActive('bold') ?? false,
      italic: current?.isActive('italic') ?? false,
      bullets: current?.isActive('bulletList') ?? false,
      numbers: current?.isActive('orderedList') ?? false,
      link: current?.isActive('link') ?? false,
      table: current?.isActive('table') ?? false,
    }),
  });
  if (!editor) return null;
  const run = () => editor.chain().focus();

  function applyLink() {
    const href = withScheme(address.trim());
    if (!isLinkAddress(href)) return;
    editor?.chain().focus().extendMarkRange('link').setLink({ href }).run();
    setLinking(false);
    setAddress('');
  }

  const tool = (label: string, active: boolean, action: () => void) => (
    <button type="button" aria-pressed={active} onClick={action}>
      {label}
    </button>
  );

  return (
    <div className="text-editor">
      <div className="text-tools" role="toolbar" aria-label="Formatting">
        {tool(
          'Heading',
          state?.heading ?? false,
          () => void run().toggleHeading({ level: 2 }).run(),
        )}
        {tool('Bold', state?.bold ?? false, () => void run().toggleBold().run())}
        {tool('Italic', state?.italic ?? false, () => void run().toggleItalic().run())}
        {tool('Bulleted list', state?.bullets ?? false, () => void run().toggleBulletList().run())}
        {tool('Numbered list', state?.numbers ?? false, () => void run().toggleOrderedList().run())}
        {tool('Link', state?.link ?? false, () => {
          if (state?.link) void run().extendMarkRange('link').unsetLink().run();
          else setLinking(true);
        })}
        {tool('Table', state?.table ?? false, () => {
          if (!state?.table) {
            void run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
          }
        })}
        {state?.table && (
          <>
            <button type="button" onClick={() => void run().addRowAfter().run()}>
              Add row
            </button>
            <button type="button" onClick={() => void run().addColumnAfter().run()}>
              Add column
            </button>
            <button type="button" onClick={() => void run().deleteTable().run()}>
              Delete table
            </button>
          </>
        )}
      </div>
      {linking && (
        <div className="text-link">
          <input
            aria-label="Link address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                applyLink();
              }
            }}
          />
          <button type="button" onClick={applyLink}>
            Save
          </button>
          <button type="button" onClick={() => setLinking(false)}>
            Cancel
          </button>
        </div>
      )}
      <EditorContent editor={editor} className="text-field" />
    </div>
  );
}
