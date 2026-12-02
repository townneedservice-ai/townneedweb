const express = require("express");
const multer = require("multer");
const path = require("node:path");
const crypto = require("node:crypto");
const fs = require("node:fs/promises");

const { requireUnverifiedAdmin } = require("../lib/support/auth");
const asyncHandler = require("../lib/asyncHandler");

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_FILE_BYTES } });

const router = express.Router();

router.post(
  "/",
  upload.single("file"),
  asyncHandler(async (req, res) => {
    if (!requireUnverifiedAdmin(req)) return res.status(401).json({ error: "Unauthorized." });

    const file = req.file;
    if (!file) return res.status(400).json({ error: "No file provided." });
    if (!ALLOWED_TYPES.includes(file.mimetype)) {
      return res.status(400).json({ error: "Only JPG, PNG or WEBP images are allowed." });
    }

    const uploadDir = path.join(__dirname, "..", "public", "uploads", "admin");
    await fs.mkdir(uploadDir, { recursive: true });

    const extension = path.extname(file.originalname || "") || "";
    const safeFileName = `${crypto.randomUUID()}${extension}`;
    await fs.writeFile(path.join(uploadDir, safeFileName), file.buffer);

    res.status(201).json({ url: `/uploads/admin/${safeFileName}` });
  })
);

module.exports = router;
