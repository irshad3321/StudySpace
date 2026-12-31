import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

GlobalWorkerOptions.workerSrc = workerUrl;

const resourceFolders = { cMapUrl: 'cmaps', standardFontDataUrl: 'standard_fonts', wasmUrl: 'wasm' };
const resources = import.meta.glob([
  '/node_modules/pdfjs-dist/cmaps/*.bcmap',
  '/node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}',
  '/node_modules/pdfjs-dist/wasm/{jbig2,openjpeg,qcms_bg}.wasm'
], {
  eager: true, query: '?url&no-inline', import: 'default'
});

class PreviewResources {
  async fetch({ kind, filename }) {
    const url = resources['/node_modules/pdfjs-dist/' + resourceFolders[kind] + '/' + filename];
    if (!url) throw new Error('PDF preview resource unavailable.');
    const response = await fetch(url);
    if (!response.ok) throw new Error('PDF preview resource could not be loaded.');
    return new Uint8Array(await response.arrayBuffer());
  }
}

export function openPdf(data) {
  return getDocument({ data, useWorkerFetch: false, BinaryDataFactory: PreviewResources });
}
