const express = require('express');
const { uploadPostImages } = require('../middlewares/uploadImages');
const { processImage, safeUnlink } = require('../utils/uploadService');
const { ok, badRequest } = require('../utils/http');
const { signMediaUrl } = require('../utils/mediaSign');

const router = express.Router();

router.post('/images', uploadPostImages, async (req, res) => {
  const files = req.files || [];
  if (!files.length) throw badRequest('请选择要上传的图片');
  const urls = [];
  const previews = [];
  try {
    for (const file of files) {
      const result = await processImage(file, 'cover', req.user.user_id);
      if (result) {
        urls.push(result.url);
        previews.push(signMediaUrl(result.url));
      }
    }
  } catch (err) {
    files.forEach((file) => safeUnlink(file.path));
    throw err;
  }
  return ok(res, { urls, previews }, '上传成功');
});

module.exports = router;
