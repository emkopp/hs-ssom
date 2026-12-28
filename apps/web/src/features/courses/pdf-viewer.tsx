// Shows the pages of a PDF in a box that scrolls on its own, with controls for moving and
// zooming (docs/specs/007-courses-cleanup/contracts/pages.md). Phone browsers do not show a PDF
// inside a page, so PDF.js draws each page on a canvas. Loaded only on a PDF's page.
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentLoadingTask,
  type PDFPageProxy,
} from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { useEffect, useId, useRef, useState } from 'react';
import { PDF_SCALE, PDF_SETTINGS, PDF_ZOOMS } from './pdf-settings.ts';

interface Props {
  /** A short-lived signed link to the file. */
  url: string;
  /** Called when the file cannot be fetched or read. */
  onFailure(): void;
}

const FIT = PDF_ZOOMS.indexOf(100);

export default function PdfViewer({ url, onFailure }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const failed = useRef(onFailure);
  failed.current = onFailure;
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  /** What is in the page number box, which may not be a page yet. */
  const [typed, setTyped] = useState('1');
  const [zoom, setZoom] = useState(FIT);
  const pageBox = useId();

  useEffect(() => {
    let cancelled = false;
    let task: PDFDocumentLoadingTask | undefined;
    let watcher: IntersectionObserver | undefined;
    const holder = box.current!;

    async function show() {
      try {
        const response = await fetch(url);
        if (!response.ok) throw new Error('Not fetched.');
        const data = new Uint8Array(await response.arrayBuffer());
        GlobalWorkerOptions.workerSrc = workerUrl;
        task = getDocument({ data, ...PDF_SETTINGS });
        const pdf = await task.promise;
        if (cancelled) return;

        const waiting = new Map<Element, PDFPageProxy>();
        async function draw(canvas: HTMLCanvasElement) {
          const one = waiting.get(canvas);
          if (!one || cancelled) return;
          waiting.delete(canvas);
          try {
            await one.render({ canvas, viewport: one.getViewport({ scale: PDF_SCALE }) }).promise;
          } catch {
            if (!cancelled) failed.current();
          }
        }
        // Tells when a page comes near the part of the box in view. Only those are drawn,
        // which keeps a long document light on a phone.
        watcher = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.isIntersecting) void draw(entry.target as HTMLCanvasElement);
            }
          },
          { root: holder, rootMargin: '100% 0px' },
        );

        // Every page gets its place at once, so that jumping to any of them works.
        for (let number = 1; number <= pdf.numPages; number += 1) {
          const one = await pdf.getPage(number);
          if (cancelled) return;
          const viewport = one.getViewport({ scale: PDF_SCALE });
          const canvas = window.document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.className = 'pdf-page';
          canvas.setAttribute('role', 'img');
          canvas.setAttribute('aria-label', `Page ${number} of ${pdf.numPages}`);
          holder.append(canvas);
          waiting.set(canvas, one);
          watcher.observe(canvas);
        }
        setCount(pdf.numPages);
      } catch {
        if (!cancelled) failed.current();
      }
    }
    void show();

    return () => {
      cancelled = true;
      watcher?.disconnect();
      holder.replaceChildren();
      setCount(0);
      setPage(1);
      setTyped('1');
      // Stops the work and frees the worker.
      void task?.destroy();
    };
  }, [url]);

  const canvasAt = (number: number) => box.current?.children[number - 1] as HTMLElement | undefined;

  function show(number: number) {
    setPage(number);
    setTyped(String(number));
  }

  function go(number: number) {
    const target = Math.min(Math.max(number, 1), count);
    const canvas = canvasAt(target);
    if (canvas && box.current) box.current.scrollTop = canvas.offsetTop;
    show(target);
  }

  /** The page number follows scrolling: the last page that starts in the top third. */
  function scrolled() {
    const holder = box.current;
    if (!holder || count === 0) return;
    const atEnd =
      holder.scrollHeight > holder.clientHeight &&
      holder.scrollTop + holder.clientHeight >= holder.scrollHeight - 1;
    let current = 1;
    for (let number = 2; number <= count; number += 1) {
      if (canvasAt(number)!.offsetTop > holder.scrollTop + holder.clientHeight / 3) break;
      current = number;
    }
    show(atEnd ? count : current);
  }

  // Pages change size with the zoom, so go back to the page that was being read.
  const reading = useRef(page);
  reading.current = page;
  useEffect(() => {
    const canvas = canvasAt(reading.current);
    if (canvas && box.current) box.current.scrollTop = canvas.offsetTop;
  }, [zoom]);

  const ready = count > 0;
  return (
    <div className="pdf-reader">
      <div className="pdf-controls" role="toolbar" aria-label="PDF controls">
        <button
          type="button"
          aria-label="Previous page"
          disabled={!ready || page <= 1}
          onClick={() => go(page - 1)}
        >
          ‹
        </button>
        <span className="pdf-page-number">
          <label htmlFor={pageBox}>Page</label>
          <input
            id={pageBox}
            inputMode="numeric"
            disabled={!ready}
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onBlur={() => setTyped(String(page))}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              const number = Number.parseInt(typed, 10);
              if (Number.isNaN(number)) setTyped(String(page));
              else go(number);
            }}
          />
          <span>of {ready ? count : '…'}</span>
        </span>
        <button
          type="button"
          aria-label="Next page"
          disabled={!ready || page >= count}
          onClick={() => go(page + 1)}
        >
          ›
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          disabled={!ready || zoom === 0}
          onClick={() => setZoom(zoom - 1)}
        >
          −
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          disabled={!ready || zoom === PDF_ZOOMS.length - 1}
          onClick={() => setZoom(zoom + 1)}
        >
          +
        </button>
        <button type="button" disabled={!ready} onClick={() => setZoom(FIT)}>
          Fit to width
        </button>
      </div>
      {/* Can be focused, so that the keyboard can scroll it. */}
      <div
        ref={box}
        className="pdf-pages"
        data-zoom={PDF_ZOOMS[zoom]}
        role="region"
        aria-label="Document pages"
        tabIndex={0}
        onScroll={scrolled}
      />
    </div>
  );
}
