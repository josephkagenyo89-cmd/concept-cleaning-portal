const { createClient } = require('@supabase/supabase-js');
const formidable = require('formidable');
const fs = require('fs');

const MAX_IMAGE_BYTES = 10 * 1024;

export const config = {
  api: {
    bodyParser: false,
  },
};

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end('Method not allowed');

  const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    return res.status(500).json({ error: 'Server not configured with Supabase credentials' });
  }

  const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  const form = new formidable.IncomingForm();

  form.parse(req, async (err, fields, files) => {
    try {
      if (err) throw err;
      const file = Array.isArray(files.file) ? files.file[0] : files.file;
      if (!file || !file.mimetype || !file.mimetype.startsWith('image/')) {
        return res.status(400).json({ error: 'An image file is required.' });
      }
      const buffer = fs.readFileSync(file.filepath || file.path);
      if (buffer.length > MAX_IMAGE_BYTES) {
        return res.status(413).json({ error: 'Image exceeds the 10 KB limit. Compress it before uploading.' });
      }

      const pathValue = Array.isArray(fields.path) ? fields.path[0] : fields.path;
      const path = pathValue || file.originalFilename || file.name;
      const { data, error: upErr } = await supabase.storage.from('assets').upload(path, buffer, {
        upsert: true,
        contentType: file.mimetype,
      });
      if (upErr) throw upErr;

      return res.status(200).json({ ok: true, data });
    } catch (error) {
      console.error('Upload error', error);
      return res.status(500).json({ error: error.message || String(error) });
    }
  });
};
