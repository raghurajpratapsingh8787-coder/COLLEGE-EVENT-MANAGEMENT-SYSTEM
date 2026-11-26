import { Router } from 'express';
import path from 'path';
import fs from 'fs';
import { env } from '../config/env';

const router = Router();

const SAFE_FILENAME_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/i;

router.get('/:filename', (req, res) => {
  const filename = String(req.params.filename || '');
  if (!SAFE_FILENAME_REGEX.test(filename)) {
    res.status(400).json({ error: 'Invalid file identifier' });
    return;
  }

  const resolvedPath = path.resolve(env.paths.uploadDir, filename);
  if (!resolvedPath.startsWith(env.paths.uploadDir + path.sep)) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  if (!fs.existsSync(resolvedPath)) {
    res.status(404).json({ error: 'File not found' });
    return;
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(resolvedPath);
});

export default router;
