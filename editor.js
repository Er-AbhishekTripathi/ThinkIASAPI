/* Server side of the editor: image upload, and cleaning HTML before it is saved.
   npm install multer sanitize-html */
const express = require('express');
const multer = require('multer');
const sanitizeHtml = require('sanitize-html');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

const UPLOAD_DIR = path.join(__dirname, 'uploads', 'editor');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

// The type is read from the file's own bytes, never from the name or header the browser sends.
function imageType(b) {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (/^GIF8[79]a$/.test(b.toString('latin1', 0, 6))) return 'gif';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  return null;
}

/* On a live site set PUBLIC_API_URL, e.g. https://api.example.com, so image links use https.
   requireAdmin: your own login middleware. Required, so strangers cannot upload files. */
function editorRouter(requireAdmin) {
  if (typeof requireAdmin !== 'function') throw new Error('editorRouter needs your login middleware');
  const router = express.Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } }).single('image');
  router.post('/images', requireAdmin, (req, res) => upload(req, res, async err => {
    if (err) return res.status(400).json({ message: err.code === 'LIMIT_FILE_SIZE' ? 'Image must be under 5 MB' : 'Upload failed' });
    const ext = req.file && imageType(req.file.buffer);
    if (!ext) return res.status(400).json({ message: 'Use a JPG, PNG, GIF or WebP image' });
    try {
      const name = crypto.randomUUID() + '.' + ext;
      await fs.promises.writeFile(path.join(UPLOAD_DIR, name), req.file.buffer);
      res.status(201).json({ url: `${process.env.PUBLIC_API_URL || req.protocol + '://' + req.get('host')}/uploads/editor/${name}` });
    } catch (e) { console.error(e); res.status(500).json({ message: 'Could not save the image' }); }
  }));
  return router;
}

const color = [/^#[0-9a-f]{3,8}$/i, /^rgba?\([\d\s.,%]+\)$/i, /^[a-z]+$/i];
const size = [/^\d+(\.\d+)?(px|em|rem|%|pt)?$/];
const cleanHtml = html => sanitizeHtml(String(html ?? ''), {
  allowedTags: ['p','h1','h2','h3','h4','h5','h6','ul','ol','li','blockquote','pre','code','hr','br','div','span','strong','b','em','i','u','s','sub','sup','a','img','figure','figcaption','table','thead','tbody','tr','th','td'],
  allowedAttributes: { '*': ['style'], a: ['href','target','rel'], img: ['src','alt','title'], td: ['colspan','rowspan'], th: ['colspan','rowspan'], ol: ['start'], li: ['data-done'] },
  allowedClasses: { '*': ['re-todo','re-box','re-tip','re-warn','re-alert','re-break','re-left','re-right','re-wrapl','re-wrapr'] },
  allowedStyles: { '*': {
    'color': color, 'background-color': color, 'font-size': size, 'line-height': size, 'margin-left': size, 'width': size,
    'font-family': [/^[\w\s"',-]+$/], 'font-weight': [/^(bold|normal|[1-9]00)$/], 'font-style': [/^(italic|normal)$/],
    'text-align': [/^(left|right|center|justify)$/], 'text-decoration': [/^[a-z\s-]+$/], 'text-decoration-line': [/^[a-z\s-]+$/],
    'vertical-align': [/^[a-z-]+$/], 'list-style-type': [/^[a-z-]+$/] } },
  allowedSchemes: ['http','https','mailto','tel'],
  allowedSchemesByTag: { img: ['http','https','data'] },
});

module.exports = { editorRouter, cleanHtml, UPLOAD_DIR };
