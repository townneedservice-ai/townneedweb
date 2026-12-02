const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname);
const rootNorm = root + path.sep;
const ports = [Number(process.env.PORT || 0), 3000, 3001, 8080, 4173].filter(
  (port, index, arr) => Number.isFinite(port) && port > 0 && arr.indexOf(port) === index
);

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function send(res, code, body, headers = {}) {
  res.writeHead(code, headers);
  res.end(body);
}

const server = http.createServer((req, res) => {
    try {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const relPath = urlPath === '/' ? '/index.html' : urlPath;
      let filePath = path.resolve(root, '.' + relPath);

      if (!filePath.startsWith(rootNorm)) {
        send(res, 403, 'Forbidden');
        return;
      }

      fs.stat(filePath, (statErr, stat) => {
        if (!statErr && stat.isDirectory()) {
          filePath = path.join(filePath, 'index.html');
        }

        fs.readFile(filePath, (readErr, data) => {
          if (readErr) {
            send(res, 404, 'Not found');
            return;
          }

          send(res, 200, data, {
            'Content-Type': mime[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
          });
        });
      });
    } catch (error) {
      send(res, 500, String(error && error.stack ? error.stack : error));
    }
});

function listenNext(index) {
  if (index >= ports.length) {
    throw new Error('No available local port found for Prizma Studio');
  }

  const port = ports[index];
  server.once('error', (error) => {
    if (error && (error.code === 'EACCES' || error.code === 'EADDRINUSE')) {
      server.removeAllListeners('error');
      listenNext(index + 1);
      return;
    }
    throw error;
  });

  server.listen(port, '127.0.0.1', () => {
    console.log(`Prizma Studio serving at http://127.0.0.1:${port}`);
  });
}

listenNext(0);

setInterval(() => {}, 1 << 30);
