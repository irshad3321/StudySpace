import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { readDocument } from '../../services/workspaceService';
import { Feedback } from './shared';

export default function PdfDocument({ id, onRetry }) {
  const [pdf, setPdf] = useState(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [width, setWidth] = useState(0);
  const [rendered, setRendered] = useState('');
  const [error, setError] = useState('');
  const viewer = useRef(null);
  const canvas = useRef(null);
  const renderId = [pageNumber, zoom, width].join(':');

  useEffect(() => {
    const controller = new AbortController();
    let loadingTask;
    async function load() {
      const [blob, { openPdf }] = await Promise.all([
        readDocument(id, { preview: true, signal: controller.signal }), import('../../lib/pdfPreview')
      ]);
      const data = await blob.arrayBuffer();
      if (controller.signal.aborted) return;
      loadingTask = openPdf(new Uint8Array(data));
      const document = await loadingTask.promise;
      if (!controller.signal.aborted) setPdf(document);
    }
    load().catch((failure) => {
      if (controller.signal.aborted) return;
      setError(failure.name === 'PasswordException' ? 'This PDF is password-protected.' :
        failure.status ? failure.message : 'This PDF could not be opened. The file may be damaged or unsupported.');
    });
    return () => {
      controller.abort();
      if (loadingTask) void loadingTask.destroy().catch(() => {});
    };
  }, [id]);

  useEffect(() => {
    const area = viewer.current;
    if (!area) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(area);
    return () => observer.disconnect();
  }, [pdf]);

  useEffect(() => {
    if (!pdf || !width) return;
    const target = canvas.current;
    let cancelled = false;
    let renderTask;
    async function render() {
      const page = await pdf.getPage(pageNumber);
      if (cancelled) return;

      const natural = page.getViewport({ scale: 1 });
      const scale = Math.min(width / natural.width, 1.6) * zoom / 100;
      const viewport = page.getViewport({ scale });
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(12_000_000 / (viewport.width * viewport.height)));
      target.width = Math.max(1, Math.floor(viewport.width * pixelRatio));
      target.height = Math.max(1, Math.floor(viewport.height * pixelRatio));
      target.style.width = viewport.width + 'px';
      target.style.height = viewport.height + 'px';

      renderTask = page.render({ canvas: target, viewport, transform: [pixelRatio, 0, 0, pixelRatio, 0, 0] });
      await renderTask.promise;
      if (!cancelled) setRendered(renderId);
      page.cleanup();
    }
    render().catch(() => {
      if (!cancelled) setError('This page could not be displayed.');
    });
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdf, width, pageNumber, zoom, renderId]);

  const move = (step) => {
    setError('');
    setPageNumber((current) => Math.min(pdf.numPages, Math.max(1, current + step)));
    viewer.current?.scrollTo({ top: 0, left: 0 });
  };

  if (!pdf) return error ? <Feedback error={error} retry={onRetry} /> : <Feedback loading loadingLabel="Opening PDF…" />;

  return <div className="life-pdf-reader">
    <div className="life-pdf-toolbar">
      <div className="life-pdf-controls" aria-label="Page controls" role="group">
        <button type="button" className="life-icon-button" onClick={() => move(-1)} disabled={pageNumber === 1} aria-label="Previous page"><ChevronLeft size={19} /></button>
        <span className="life-pdf-page-number" role="status">Page {pageNumber} of {pdf.numPages}</span>
        <button type="button" className="life-icon-button" onClick={() => move(1)} disabled={pageNumber === pdf.numPages} aria-label="Next page"><ChevronRight size={19} /></button>
      </div>
      <div className="life-pdf-controls" aria-label="Zoom controls" role="group">
        <button type="button" className="life-icon-button" onClick={() => { setError(''); setZoom((value) => value - 25); }} disabled={zoom <= 50} aria-label="Zoom out"><Minus size={17} /></button>
        <button type="button" className="life-pdf-zoom" onClick={() => { setError(''); setZoom(100); }} disabled={zoom === 100} aria-label="Fit page to width">{zoom}%</button>
        <button type="button" className="life-icon-button" onClick={() => { setError(''); setZoom((value) => value + 25); }} disabled={zoom >= 200} aria-label="Zoom in"><Plus size={17} /></button>
      </div>
    </div>
    <div ref={viewer} className="life-pdf-viewport" tabIndex={0} aria-label="PDF page viewport">
      {error ? <Feedback error={error} retry={onRetry} /> : rendered !== renderId && <Feedback loading loadingLabel="Rendering page…" />}
      <div className="life-pdf-sheet">
        <canvas ref={canvas} key={renderId} hidden={Boolean(error) || rendered !== renderId} role="img" aria-label={'PDF page ' + pageNumber} />
      </div>
    </div>
  </div>;
}
