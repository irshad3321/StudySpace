import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';

const maxPreviewCharacters = 250_000;
const maxArchiveBytes = 24 * 1024 * 1024;
export const assistantDocumentLimit = 18_000;
const assistantPageLimit = 24;

// Bound the unpacked size before the Word reader opens any document entries.
async function checkArchiveSize(bytes) {
  const { fromBufferPromise } = await import('yauzl');
  const archive = await fromBufferPromise(bytes);
  try {
    if (archive.entryCount > 2000) throw new Error('Word archive is too large to preview.');
    let total = 0;
    for await (const entry of archive.eachEntry()) {
      total += entry.uncompressedSize;
      if (total > maxArchiveBytes) throw new Error('Word archive is too large to preview.');
    }
  } finally {
    archive.close();
  }
}

async function extractPdfExcerpt(bytes) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const packageUrl = import.meta.resolve('pdfjs-dist/package.json');
  const resourcePath = (folder) => fileURLToPath(new URL(folder + '/', packageUrl)).replaceAll('\\', '/');
  const task = getDocument({
    data: new Uint8Array(bytes),
    cMapUrl: resourcePath('cmaps'),
    standardFontDataUrl: resourcePath('standard_fonts'),
    verbosity: 0
  });
  try {
    const document = await task.promise;
    const pages = Math.min(document.numPages, assistantPageLimit);
    let text = '';
    for (let pageNumber = 1; pageNumber <= pages; pageNumber++) {
      const page = await document.getPage(pageNumber);
      const { items } = await page.getTextContent();
      const pageText = items.map((item) => (item.str || '') + (item.hasEOL ? '\n' : ' ')).join('').trim();
      page.cleanup();
      if (!pageText) continue;
      text = text ? text + '\n\n' + pageText : pageText;
      if (text.length > assistantDocumentLimit) return { text: text.slice(0, assistantDocumentLimit), truncated: true };
    }
    return { text, truncated: document.numPages > pages };
  } finally {
    await task.destroy();
  }
}

function readInWorker(data, format, timeout) {
  return new Promise((resolve, reject) => {
    // Isolate document parsing so a damaged file cannot stall the API.
    const worker = new Worker(new URL('./documentText.js', import.meta.url), {
      workerData: { data, format },
      execArgv: [],
      resourceLimits: { maxOldGenerationSizeMb: 96, maxYoungGenerationSizeMb: 16 }
    });
    const timer = setTimeout(() => {
      reject(new Error('Document reading timed out.'));
      void worker.terminate();
    }, timeout);

    worker.once('message', (preview) => {
      clearTimeout(timer);
      if (preview) resolve(preview);
      else reject(new Error('Document could not be read.'));
    });
    worker.once('error', reject);
    worker.once('exit', () => {
      clearTimeout(timer);
      reject(new Error('Document reading ended before the file was read.'));
    });
  });
}

export const readPdfExcerpt = (data) => readInWorker(data, 'pdf', 8000);
export const readWordPreview = (data, docx) => readInWorker(data, docx ? 'docx' : 'doc', 5000);

if (!isMainThread && parentPort && workerData?.data) {
  try {
    const bytes = Buffer.from(workerData.data);
    if (workerData.format === 'pdf') {
      parentPort.postMessage(await extractPdfExcerpt(bytes));
    } else {
      if (workerData.format === 'docx') await checkArchiveSize(bytes);
      const { default: WordExtractor } = await import('word-extractor');
      const document = await new WordExtractor().extract(bytes);
      const body = document.getBody().replaceAll('\0', '').trim();
      parentPort.postMessage({
        text: body.slice(0, maxPreviewCharacters),
        truncated: body.length > maxPreviewCharacters
      });
    }
  } catch {
    parentPort.postMessage(null);
  }
}
