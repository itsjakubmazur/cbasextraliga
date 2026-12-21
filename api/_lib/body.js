// Čtení těla požadavku, které může přijít zkomprimované gzipem.
//
// Vercel bere u serverless funkcí požadavek (i odpověď) nejvýš do 4,5 MB.
// badminton-data.json je s historickými ročníky větší, takže admin posílá data
// zkomprimovaná (Content-Type: application/octet-stream, X-Body-Encoding: gzip)
// a tady se rozbalí. Nekomprimovaný JSON funguje dál.
const zlib = require('zlib');

const MAX_DECOMPRESSED = 64 * 1024 * 1024;

function readStream(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJsonBody(req) {
  const gzipped = String(req.headers['x-body-encoding'] || '').toLowerCase() === 'gzip';
  let body = req.body;
  if (body === undefined || body === null) body = await readStream(req);

  if (Buffer.isBuffer(body) || body instanceof Uint8Array) {
    const buf = gzipped
      ? zlib.gunzipSync(body, { maxOutputLength: MAX_DECOMPRESSED })
      : Buffer.from(body);
    return buf.length ? JSON.parse(buf.toString('utf8')) : {};
  }
  if (typeof body === 'string') return body ? JSON.parse(body) : {};
  return body;
}

// Pošle JSON odpověď, a když ji klient umí přijmout, zkomprimovanou gzipem,
// aby velká data nenarazila na limit velikosti odpovědi.
function sendJson(req, res, status, obj) {
  const json = Buffer.from(JSON.stringify(obj), 'utf8');
  const accepts = String(req.headers['accept-encoding'] || '');
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (/\bgzip\b/.test(accepts)) {
    const gz = zlib.gzipSync(json);
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.setHeader('Content-Length', gz.length);
    res.end(gz);
  } else {
    res.setHeader('Content-Length', json.length);
    res.end(json);
  }
}

module.exports = { readJsonBody, sendJson };
