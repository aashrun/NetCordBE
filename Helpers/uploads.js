import crypto from 'crypto';
import multer from 'multer';
import path from 'path';
import { VIDEOS_DIR } from '../Utils/paths.js';

export function assignMatchId(req, res, next) {
  req.matchId = crypto.randomUUID();
  next();
}

export const uploadMatchVideo = multer({
  storage: multer.diskStorage({
    destination: VIDEOS_DIR,
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname) || '.mp4';
      cb(null, `${req.matchId}${ext}`);
    },
  }),
  limits: { fileSize: 8 * 1024 * 1024 * 1024 },
});
