import './vendor/jszip.min.js';

export async function createBatchZip(results) {
  const zip = new globalThis.JSZip();
  const used = new Set();
  for (const result of results) {
    const stem = (result.name.replace(/\.[^.]+$/, '').replace(/[\\/\x00-\x1f:*?"<>|]/g, '_').replace(/^\.+/, '').trim() || '图片').slice(0, 120);
    let name = stem + '-透明.png';
    let index = 2;
    while (used.has(name.toLowerCase())) name = `${stem}-透明-${index++}.png`;
    used.add(name.toLowerCase());
    zip.file(name, await result.blob.arrayBuffer());
  }
  return zip.generateAsync({type:'blob', compression:'STORE', mimeType:'application/zip'});
}
