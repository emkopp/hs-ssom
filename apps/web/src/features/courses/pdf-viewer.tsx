// Shows the pages of a PDF in the page (research R5). Phone browsers do not show a PDF inside
// a page, so PDF.js draws each page on a canvas. Loaded only on a PDF's page.
import { getDocument, GlobalWorkerOptions, type PDFDocumentLoadingTask } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useEffect, useRef } from 'react';
import { PDF_SCALE, PDF_SETTINGS } from './pdf-settings.ts';

interface Props {
  /** A short-lived signed link to the file. */
  url: string;
  /** Called when the file cannot be fetched or read. */
  onFailure(): void;
}

export default function PdfViewer({ url, onFailure }: Props) {
  const holder = useRef<HTMLDivElement>(null);
  const failed = useRef(onFailure);
  failed.current = onFailure;

  useEffect(() => {
    let cancelled = false;
    let task: PDFDocumentLoadingTask | undefined;
    const pages = holder.current;

    async function show() {
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Not fetched.');
        const data = new Uint8Array(await response.arrayBuffer());
        GlobalWorkerOptions.workerSrc = workerUrl;
        task = getDocument({ data, ...PDF_SETTINGS });
        const pdf = await task.promise;
        for (let number = 1; number <= pdf.numPages; number += 1) {
          const page = await pdf.getPage(number);
          if (cancelled) return;
          const viewport = page.getViewport({ scale: PDF_SCALE });
          const canvas = window.document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.className = 'pdf-page';
          canvas.setAttribute('role', 'img');
          canvas.setAttribute('aria-label', `Page ${number} of ${pdf.numPages}`);
          pages?.append(canvas);
          await page.render({ canvas, viewport }).promise;
        }
      } catch {
        if (!cancelled) failed.current();
      }
    }
    void show();

    return () => {
      cancelled = true;
      pages?.replaceChildren();
      // Stops the work and frees the worker.
      void task?.destroy();
    };
  }, [url]);

  return <div ref={holder} className="pdf-pages" />;
}
