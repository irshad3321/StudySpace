import { ArrowLeft, Download, FileText } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { readDocumentText } from '../../services/workspaceService';
import PdfDocument from './PdfDocument';
import { Empty, Feedback } from './shared';

function WordDocument({ id, onRetry }) {
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    readDocumentText(id, controller.signal).then((result) => {
      if (!controller.signal.aborted) setPreview(result);
    }).catch((failure) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [id]);

  if (error) return <Feedback error={error} retry={onRetry} />;
  if (!preview) return <Feedback loading loadingLabel="Opening Word document…" />;
  if (!preview.text) return <Empty icon={FileText} title="No text to preview">This Word file may contain only images or embedded content.</Empty>;

  return <div className="life-word-preview">
    <div className="life-word-preview-label">Word text preview</div>
    <article className="life-word-sheet" aria-label="Document text">{preview.text}</article>
    {preview.truncated && <p className="life-word-preview-label">Preview shortened. Download the original file to read the rest.</p>}
  </div>;
}

export default function DocumentPreview({ item, onBack, onDownload, reportError }) {
  const heading = useRef(null);
  const [attempt, setAttempt] = useState(0);
  const Reader = item.mimeType === 'application/pdf' ? PdfDocument : WordDocument;
  useEffect(() => { heading.current?.focus(); }, [item.id]);

  return <section className="life-document-reader" aria-labelledby="document-reader-title">
    <button className="life-text-button life-reader-back" type="button" onClick={onBack}><ArrowLeft size={16} /> Back to documents</button>
    <div className="life-page-title">
      <div><h1 id="document-reader-title" ref={heading} tabIndex={-1}>{item.title}</h1><p>{item.filename}</p></div>
      <button className="btn-secondary" type="button" onClick={() => onDownload(item).catch((error) => reportError(error.message))}><Download size={17} /> Download</button>
    </div>
    <div className="life-card life-document-preview">
      <Reader key={item.id + ':' + attempt} id={item.id} onRetry={() => setAttempt((current) => current + 1)} />
    </div>
  </section>;
}
