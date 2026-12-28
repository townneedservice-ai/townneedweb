const path = require("path");
const fs = require("fs");
const crypto = require("crypto");
const express = require("express");
const cors = require("cors");
const multer = require("multer");
const { bookingSlots, buildStats, toBoardCard, toVendorRow } = require("./data");
const { sendBookingTelegramNotification } = require("./telegram");
const {
  authenticateAdmin,
  getAuthSession,
  signJwt,
  verifyJwt,
  upsertCustomerAccount,
  attachBookingToCustomer,
} = require("./auth");

const app = express();

const uploadDir = path.join(__dirname, "..", "public", "uploads");
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

app.use("/uploads", express.static(uploadDir));

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || ".png";
    const name = `${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`;
    cb(null, name);
  },
});

const uploadMiddleware = multer({
  storage: uploadStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
});

const configuredCorsOrigins = String(process.env.CORS_ORIGIN || "")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

const allowedCorsOrigins = new Set([
  ...configuredCorsOrigins,
  "http://localhost",
  "https://localhost",
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:3002",
  "http://127.0.0.1",
  "https://127.0.0.1",
  "http://127.0.0.1:3000",
  "http://127.0.0.1:3001",
  "http://127.0.0.1:3002",
]);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedCorsOrigins.has(origin)) {
        callback(null, true);
        return;
      }

      callback(null, false);
    },
    credentials: true,
  })
);
app.use(express.json());

const cloudinary = require("cloudinary").v2;

function getCloudinaryConfig() {
  const cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = String(process.env.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = String(process.env.CLOUDINARY_API_SECRET || "").trim();
  const cloudinaryUrl = String(process.env.CLOUDINARY_URL || "").trim();

  const isDummy = (str) => !str || str.startsWith("your_") || str === '""' || str === "''";

  if (!isDummy(cloudName) && !isDummy(apiKey) && !isDummy(apiSecret)) {
    return { cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true };
  }

  if (!isDummy(cloudinaryUrl) && cloudinaryUrl.startsWith("cloudinary://")) {
    return { cloudinary_url: cloudinaryUrl, secure: true };
  }

  return null;
}

function isCloudinaryConfigured() {
  return getCloudinaryConfig() !== null;
}

function uploadToCloudinaryFilePath(filePath, options = {}) {
  return new Promise((resolve, reject) => {
    const config = getCloudinaryConfig();
    if (config) {
      if (config.cloudinary_url) {
        process.env.CLOUDINARY_URL = config.cloudinary_url;
      } else {
        cloudinary.config(config);
      }
    }

    cloudinary.uploader.upload(
      filePath,
      {
        folder: options.folder || "townneed",
        resource_type: "auto",
      },
      (error, result) => {
        if (error) {
          return reject(error);
        }
        resolve(result);
      }
    );
  });
}

function getBaseUrl(req) {
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/+$/, "");
  }
  if (process.env.BACKEND_URL) {
    return process.env.BACKEND_URL.replace(/\/+$/, "");
  }
  if (req) {
    const protocol = req.headers["x-forwarded-proto"] || req.protocol || "http";
    const host = req.headers["x-forwarded-host"] || req.headers.host || "localhost:4000";
    return `${protocol}://${host}`;
  }
  const port = process.env.PORT || 4000;
  return `http://localhost:${port}`;
}

function formatImageUrl(url, req) {
  if (!url || typeof url !== "string") {
    return null;
  }
  const trimmed = url.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  const baseUrl = getBaseUrl(req);
  const cleanPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${baseUrl}${cleanPath}`;
}

function handleFileUpload(req, res) {
  uploadMiddleware.any()(req, res, async (err) => {
    if (err) {
      return res.status(400).json({ error: err.message || "Upload failed" });
    }
    const files = req.files || [];
    if (files.length === 0 && req.file) {
      files.push(req.file);
    }
    if (files.length === 0) {
      return res.status(400).json({ error: "No file uploaded" });
    }

    try {
      const useCloudinary = isCloudinaryConfigured();
      const fileList = [];

      for (const file of files) {
        if (useCloudinary) {
          try {
            const cloudResult = await uploadToCloudinaryFilePath(file.path, { folder: "townneed" });
            if (fs.existsSync(file.path)) {
              try {
                fs.unlinkSync(file.path);
              } catch (_) {}
            }

            fileList.push({
              provider: "cloudinary",
              url: cloudResult.secure_url,
              filename: cloudResult.public_id,
              originalname: file.originalname,
              mimetype: file.mimetype,
              size: cloudResult.bytes || file.size,
              cloudinary: {
                public_id: cloudResult.public_id,
                secure_url: cloudResult.secure_url,
                format: cloudResult.format,
              },
            });
          } catch (cloudErr) {
            console.warn("Cloudinary upload failed, using local storage fallback:", cloudErr.message);
            fileList.push({
              provider: "local_fallback",
              url: formatImageUrl(`/uploads/${file.filename}`, req),
              relativeUrl: `/uploads/${file.filename}`,
              filename: file.filename,
              originalname: file.originalname,
              mimetype: file.mimetype,
              size: file.size,
              warning: cloudErr.message,
            });
          }
        } else {
          fileList.push({
            provider: "local",
            url: formatImageUrl(`/uploads/${file.filename}`, req),
            relativeUrl: `/uploads/${file.filename}`,
            filename: file.filename,
            originalname: file.originalname,
            mimetype: file.mimetype,
            size: file.size,
          });
        }
      }

      const primary = fileList[0];

      return res.json({
        success: true,
        provider: useCloudinary ? "cloudinary" : "local",
        url: primary.url,
        filename: primary.filename,
        originalname: primary.originalname,
        mimetype: primary.mimetype,
        size: primary.size,
        urls: fileList.map((f) => f.url),
        data: {
          url: primary.url,
          filename: primary.filename,
          files: fileList,
        },
      });
    } catch (uploadErr) {
      console.error("Upload handler error:", uploadErr);
      return res.status(500).json({ error: uploadErr.message || "File upload failed" });
    }
  });
}

function handleListUploads(_req, res) {
  try {
    if (!fs.existsSync(uploadDir)) {
      return res.json({ success: true, data: [], total: 0 });
    }
    const fileNames = fs.readdirSync(uploadDir);
    const files = fileNames
      .filter((name) => !name.startsWith("."))
      .map((name) => {
        const filePath = path.join(uploadDir, name);
        const stats = fs.statSync(filePath);
        return {
          filename: name,
          url: `/uploads/${name}`,
          size: stats.size,
          createdAt: stats.birthtime,
        };
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return res.json({
      success: true,
      data: files,
      total: files.length,
    });
  } catch (error) {
    return res.status(500).json({ error: error.message || "Failed to read upload directory" });
  }
}

async function handleDeleteUpload(req, res) {
  try {
    const rawParam = req.params.filename || req.params.public_id || "";
    if (!rawParam) {
      return res.status(400).json({ error: "Filename is required" });
    }

    if (isCloudinaryConfigured()) {
      try {
        const config = getCloudinaryConfig();
        if (config) {
          if (config.cloudinary_url) {
            process.env.CLOUDINARY_URL = config.cloudinary_url;
          } else {
            cloudinary.config(config);
          }
        }
        await cloudinary.uploader.destroy(rawParam);
      } catch (cloudErr) {
        console.warn("Cloudinary delete warning:", cloudErr.message);
      }
    }

    const filename = path.basename(rawParam);
    const filePath = path.join(uploadDir, filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }

    return res.json({ success: true, data: { deleted: true, identifier: rawParam } });
  } catch (error) {
    return res.status(500).json({ error: error.message || "Failed to delete file" });
  }
}

const uploadRoutePaths = [
  "/api/v1/admin/uploads",
  "/api/v1/admin/upload",
  "/api/v1/uploads",
  "/api/v1/upload",
];

uploadRoutePaths.forEach((routePath) => {
  app.post(routePath, handleFileUpload);
  app.get(routePath, handleListUploads);
});

app.get("/api/v1/admin/uploads/:filename", (req, res) => {
  const filename = path.basename(req.params.filename || "");
  const filePath = path.join(uploadDir, filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: "File not found" });
  }
  return res.sendFile(filePath);
});

app.get("/api/v1/uploads/:filename", (req, res) => {
  const filename = path.basename(req.params.filename || "");
  const filePath = path.join(uploadDir, filename);
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: "File not found" });
  }
  return res.sendFile(filePath);
});

app.delete("/api/v1/admin/uploads/:filename", handleDeleteUpload);
app.delete("/api/v1/uploads/:filename", handleDeleteUpload);


function parsePositiveInteger(value) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function parseNonNegativeInteger(value) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function parseFiniteNumber(value) {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeId(value) {
  return String(value || "").trim();
}

function normalizeContactNumber(value) {
  return String(value || "").trim().replace(/\s+/g, "");
}

function toNumericId(value) {
  const parsed = Number.parseInt(String(value || ""), 10);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalizeBookingStatus(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
}

function normalizeVendorStatus(value) {
  const normalized = String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

  if (normalized === "busy" || normalized === "offline" || normalized === "online") {
    return normalized;
  }

  return "online";
}

function createInputError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function buildVendorBadge(name) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  if (parts.length === 0) {
    return "VN";
  }

  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("")
    .slice(0, 2) || "VN";
}

function normalizeVendorRecord(vendor, req) {
  return {
    ...vendor,
    status: normalizeVendorStatus(vendor.status),
    rating: Number(vendor.rating),
    jobs: Number(vendor.jobs),
    distanceKm: Number(vendor.distanceKm),
    price: Number(vendor.price),
    subcategories: Array.isArray(vendor.subcategories)
      ? vendor.subcategories.map((item) => String(item).trim()).filter(Boolean)
      : [],
    image: formatImageUrl(vendor.image, req),
  };
}

function parseStringArray(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }

  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  return [];
}

function normalizeCategoryRecord(category, req) {
  return {
    ...category,
    image: formatImageUrl(category.image, req),
    parentId: category.parentId ?? null,
  };
}

function buildCategoryTree(rows = [], req) {
  const nodes = rows.map((row) => ({
    ...normalizeCategoryRecord(row, req),
    subcategories: [],
  }));
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const roots = [];

  for (const node of nodes) {
    if (node.parentId == null) {
      roots.push(node);
      continue;
    }

    const parent = byId.get(node.parentId);
    if (parent) {
      parent.subcategories.push(node);
    }
  }

  return roots;
}

async function loadCategoryRows(prisma) {
  return prisma.category.findMany({
    orderBy: [{ parentId: "asc" }, { id: "asc" }],
  });
}

async function buildCatalogSnapshot(prisma, req) {
  const rows = await loadCategoryRows(prisma);
  const tree = buildCategoryTree(rows, req);

  return {
    categories: tree.map(({ subcategories, ...category }) => category),
    categoryTree: tree,
    subcategories: rows.filter((row) => row.parentId != null).map((row) => normalizeCategoryRecord(row, req)),
  };
}

function serviceBookingConfig(service, catalog) {
  const category = catalog.find(({ id }) => id === service.categoryId) ||
    catalog.find((item) => item.parentId == null && item.label === service.categoryLabel);
  const parent = catalog.find(({ id }) => id === category?.parentId);
  const selected = category?.parentId ? category : catalog.find((item) =>
    item.parentId === category?.id && service.subcategoryLabels?.includes(item.label));
  const bookingType = [category, parent, selected].some((item) => item?.bookingType === "transport") ? "transport" : "service";
  return {
    bookingType,
    transportSubcategoryId: bookingType === "transport" ? selected?.id ?? null : null,
  };
}

function parseCategoryInput(body = {}, { partial = false } = {}) {
  const input = body || {};
  const data = {};

  const readString = (key) => {
    if (!(key in input)) {
      return undefined;
    }

    return String(input[key] ?? "").trim();
  };

  if ("label" in input) {
    const label = readString("label");
    if (!label) {
      throw createInputError("label is required");
    }
    data.label = label;
  } else if (!partial) {
    throw createInputError("label is required");
  }

  if ("meta" in input) {
    const meta = readString("meta");
    if (!meta) {
      throw createInputError("meta is required");
    }
    data.meta = meta;
  } else if (!partial) {
    throw createInputError("meta is required");
  }

  if ("icon" in input) {
    const icon = readString("icon");
    if (!icon) {
      throw createInputError("icon is required");
    }
    data.icon = icon;
  } else if (!partial) {
    throw createInputError("icon is required");
  }

  if ("image" in input) {
    const image = readString("image");
    data.image = image || null;
  } else if (!partial) {
    data.image = null;
  }

  if ("parentId" in input) {
    const rawParentId = input.parentId;
    if (rawParentId == null || String(rawParentId).trim() === "") {
      data.parentId = null;
    } else {
      const parentId = parsePositiveInteger(rawParentId);
      if (!parentId) {
        throw createInputError("parentId must be a valid category id");
      }
      data.parentId = parentId;
    }
  } else if (!partial) {
    data.parentId = null;
  }

  return data;
}

async function findCategory(prisma, id) {
  const categoryId = parsePositiveInteger(id);
  if (!categoryId) {
    return null;
  }

  return prisma.category.findUnique({
    where: { id: categoryId },
  });
}

async function ensureCategoryParent(prisma, parentId, currentId = null) {
  if (parentId == null) {
    return null;
  }

  const parent = await findCategory(prisma, parentId);
  if (!parent) {
    throw createInputError("parentId must point to an existing category");
  }

  if (parent.parentId != null) {
    throw createInputError("parentId must point to a top-level category");
  }

  if (currentId != null && parent.id === currentId) {
    throw createInputError("A category cannot be its own parent");
  }

  return parent;
}

async function assertCategoryLabelAvailable(prisma, { label, parentId, ignoreId = null }) {
  const existing = await prisma.category.findFirst({
    where: {
      label,
      parentId,
      ...(ignoreId ? { id: { not: ignoreId } } : {}),
    },
  });

  if (existing) {
    throw createInputError("A category with this name already exists at this level");
  }
}

async function ensureCategoryUniqueness(prisma, category, updateData) {
  const nextLabel = Object.prototype.hasOwnProperty.call(updateData, "label") ? updateData.label : category.label;
  const nextParentId = Object.prototype.hasOwnProperty.call(updateData, "parentId") ? updateData.parentId : category.parentId;

  await assertCategoryLabelAvailable(prisma, {
    label: nextLabel,
    parentId: nextParentId,
    ignoreId: category.id,
  });
}

async function validateVendorSubcategories(prisma, categoryLabel, selectedSubcategories = []) {
  const category = await prisma.category.findFirst({
    where: {
      label: String(categoryLabel || "").trim(),
      parentId: null,
    },
  });

  if (!category) {
    throw createInputError("category must be a valid top-level category");
  }

  const requested = Array.from(new Set(parseStringArray(selectedSubcategories)));
  if (requested.length === 0) {
    return [];
  }

  const matchingSubcategories = await prisma.category.findMany({
    where: {
      parentId: category.id,
      label: { in: requested },
    },
    select: { label: true },
  });

  const allowed = new Set(matchingSubcategories.map((row) => row.label));
  const invalid = requested.filter((label) => !allowed.has(label));

  if (invalid.length > 0) {
    throw createInputError("subcategories must belong to the selected category");
  }

  return requested;
}

async function validateVendorSubcategories(prisma, categoryLabel, selectedSubcategories = []) {
  const category = await prisma.category.findFirst({
    where: {
      label: String(categoryLabel || "").trim(),
      parentId: null,
    },
  });

  if (!category) {
    throw createInputError("category must be a valid top-level category");
  }

  const requested = Array.from(new Set(parseStringArray(selectedSubcategories)));
  if (requested.length === 0) {
    return [];
  }

  const matchingSubcategories = await prisma.category.findMany({
    where: {
      parentId: category.id,
      label: { in: requested },
    },
    select: { label: true },
  });

  const allowed = new Set(matchingSubcategories.map((row) => row.label));
  const invalid = requested.filter((label) => !allowed.has(label));

  if (invalid.length > 0) {
    throw createInputError("subcategories must belong to the selected category");
  }

  return requested;
}

function parseVendorInput(body = {}, { partial = false } = {}) {
  const input = body || {};
  const data = {};

  const readString = (key) => {
    if (!(key in input)) {
      return undefined;
    }

    const value = String(input[key] ?? "").trim();
    return value;
  };

  const requiredStringFields = ["name", "category", "zone"];
  for (const key of requiredStringFields) {
    const value = readString(key);
    if (value === undefined) {
      if (!partial) {
        throw createInputError(`${key} is required`);
      }
      continue;
    }

    if (!value) {
      throw createInputError(`${key} is required`);
    }

    data[key] = value;
  }

  if ("rating" in input) {
    const rating = parseFiniteNumber(input.rating);
    if (rating == null || rating < 0 || rating > 5) {
      throw createInputError("rating must be between 0 and 5");
    }
    data.rating = rating;
  } else if (!partial) {
    throw new Error("rating is required");
  }

  if ("jobs" in input) {
    const jobs = parseNonNegativeInteger(input.jobs);
    if (jobs == null) {
      throw createInputError("jobs must be 0 or greater");
    }
    data.jobs = jobs;
  } else if (!partial) {
    throw new Error("jobs is required");
  }

  if ("status" in input) {
    data.status = normalizeVendorStatus(input.status);
  } else if (!partial) {
    data.status = "online";
  }

  if ("distanceKm" in input) {
    const distanceKm = parseFiniteNumber(input.distanceKm);
    if (distanceKm == null || distanceKm < 0) {
      throw createInputError("distanceKm must be 0 or greater");
    }
    data.distanceKm = distanceKm;
  } else if (!partial) {
    throw new Error("distanceKm is required");
  }

  if ("price" in input) {
    const price = parseNonNegativeInteger(input.price);
    if (price == null) {
      throw createInputError("price must be 0 or greater");
    }
    data.price = price;
  } else if (!partial) {
    throw new Error("price is required");
  }

  if ("badge" in input) {
    const badge = readString("badge");
    data.badge = badge || (data.name ? buildVendorBadge(data.name) : undefined);
  } else if (!partial) {
    data.badge = data.name ? buildVendorBadge(data.name) : "VN";
  }

  if ("subcategories" in input) {
    data.subcategories = parseStringArray(input.subcategories);
  } else if (!partial) {
    data.subcategories = [];
  }

  if ("image" in input) {
    const image = readString("image");
    data.image = image || null;
  } else if (!partial) {
    data.image = null;
  }

  if ("image" in input || "avatar" in input || "photo" in input || "imageUrl" in input) {
    const imageVal = readString("image") || readString("avatar") || readString("photo") || readString("imageUrl");
    data.image = imageVal || null;
  } else if (!partial) {
    data.image = null;
  }

  if ("mobileNumber" in input) {
    const mobileNumber = readString("mobileNumber");
    if (mobileNumber) {
      const digitsOnly = mobileNumber.replace(/[^\d]/g, "");
      if (digitsOnly.length < 10) {
        throw createInputError("mobileNumber must be a valid mobile number");
      }
    }
    data.mobileNumber = mobileNumber || null;
  } else if (!partial) {
    data.mobileNumber = null;
  }

  if ("whatsappNumber" in input) {
    data.whatsappNumber = readString("whatsappNumber") || null;
  } else if (!partial) {
    data.whatsappNumber = null;
  }

  if ("email" in input) {
    data.email = readString("email") || null;
  } else if (!partial) {
    data.email = null;
  }

  if ("address" in input) {
    data.address = readString("address") || null;
  } else if (!partial) {
    data.address = null;
  }

  if ("city" in input) {
    const city = readCity(input.city);
    if (city.length > 80) throw createInputError("City must be 80 characters or fewer");
    data.city = city || null;
  }

  if ("serviceArea" in input) {
    data.serviceArea = readString("serviceArea") || null;
  } else if (!partial) {
    data.serviceArea = null;
  }

  if ("availabilityStatus" in input) {
    const availabilityStatus = readString("availabilityStatus");
    if (!["available", "unavailable"].includes(availabilityStatus)) {
      throw createInputError("availabilityStatus must be available or unavailable");
    }
    data.availabilityStatus = availabilityStatus;
  } else if (!partial) {
    data.availabilityStatus = "available";
  }

  return data;
}

function isAdminSession(session) {
  return Boolean(session && session.role === "admin");
}

function buildBookingAccessFilter(session) {
  if (!session || session.role === "admin") {
    return {};
  }

  const userId = toNumericId(session.userId);
  const contactNumber = String(session.contactNumber || "").trim();

  if (userId) {
    return {
      OR: [{ userId }, ...(contactNumber ? [{ contactNumber }] : [])],
    };
  }

  if (contactNumber) {
    return { contactNumber };
  }

  return { id: -1 };
}

function getAllowedStatusTransitions(currentStatus) {
  const normalized = normalizeBookingStatus(currentStatus);
  const transitions = {
    unassigned: new Set(["in_progress"]),
    assigned: new Set(["in_progress"]),
    in_progress: new Set(["completed", "canceled"]),
    completed: new Set([]),
    canceled: new Set([]),
  };

  return transitions[normalized] || new Set();
}

async function requireAdminSession(req, res) {
  const session = getAuthSession(req);

  if (!session) {
    res.status(401).json({ error: "Unauthorized" });
    return null;
  }

  if (!isAdminSession(session)) {
    res.status(403).json({ error: "Forbidden" });
    return null;
  }

  return session;
}

async function findBooking(prisma, id) {
  const value = normalizeId(id);
  if (!value) {
    return null;
  }

  return prisma.booking.findFirst({
    where: {
      OR: [{ bookingId: value }, { reference: value }],
    },
  });
}

async function listBookings(prisma, filters = {}) {
  const where = {};

  if (filters.status) {
    where.status = {
      equals: String(filters.status).toLowerCase(),
      mode: "insensitive",
    };
  }

  if (filters.locality) {
    where.locality = {
      equals: String(filters.locality),
      mode: "insensitive",
    };
  }

  Object.assign(where, buildBookingAccessFilter(filters.session));

  return prisma.booking.findMany({
    where,
    orderBy: { createdAt: "desc" },
  });
}

async function updateBookingStatus(prisma, bookingId, nextStatus, options = {}) {
  const booking = await findBooking(prisma, bookingId);
  if (!booking) {
    return {
      error: { status: 404, message: "Booking not found" },
    };
  }

  const currentStatus = normalizeBookingStatus(booking.status);
  const normalizedNextStatus = normalizeBookingStatus(nextStatus);
  const allowedTransitions = getAllowedStatusTransitions(currentStatus);

  if (!allowedTransitions.has(normalizedNextStatus)) {
    return {
      error: {
        status: 409,
        message: `Invalid status transition from ${currentStatus} to ${normalizedNextStatus}`,
      },
    };
  }

  const data = {
    status: normalizedNextStatus,
  };

  const vendorId = parsePositiveInteger(options.vendorId);
  if (vendorId) {
    const vendor = await prisma.vendor.findUnique({
      where: { id: vendorId },
    });

    if (!vendor) {
      return {
        error: { status: 404, message: "Vendor not found" },
      };
    }

    data.vendorId = String(vendor.id);
    data.vendorName = vendor.name;
  }

  const updated = await prisma.booking.update({
    where: { id: booking.id },
    data,
  });

  return { booking: updated };
}

async function assignVendorToBooking(prisma, bookingId, vendorId, assignedBy) {
  const booking = await findBooking(prisma, bookingId);
  if (!booking) {
    return {
      error: { status: 404, message: "Booking not found" },
    };
  }

  const currentStatus = normalizeBookingStatus(booking.status);
  if (currentStatus === "completed" || currentStatus === "canceled") {
    return {
      error: { status: 409, message: `Cannot assign a vendor to a booking that is ${currentStatus}` },
    };
  }

  const numericVendorId = parsePositiveInteger(vendorId);
  if (!numericVendorId) {
    return {
      error: { status: 400, message: "vendorId is required" },
    };
  }

  const vendor = await prisma.vendor.findUnique({
    where: { id: numericVendorId },
  });

  if (!vendor) {
    return {
      error: { status: 404, message: "Vendor not found" },
    };
  }

  if (booking.city && vendor.city?.toLowerCase() !== booking.city.toLowerCase()) {
    return { error: { status: 409, message: "This vendor does not serve the booking city" } };
  }

  const previousVendorId = parsePositiveInteger(booking.vendorId);
  const previousVendorName = booking.vendorName || null;

  const updated = await prisma.booking.update({
    where: { id: booking.id },
    data: {
      vendorId: String(vendor.id),
      vendorName: vendor.name,
      status: "assigned",
      whatsappStatus: "NOT_SENT",
    },
  });

  const assignment = await prisma.bookingAssignment.create({
    data: {
      bookingId: booking.id,
      vendorId: vendor.id,
      vendorName: vendor.name,
      previousVendorId: previousVendorId || null,
      previousVendorName,
      assignedBy: assignedBy || null,
    },
  });

  return { booking: updated, assignment };
}

async function listVendors(prisma, filters = {}) {
  const where = {};

  if (filters.zone) {
    where.zone = {
      equals: String(filters.zone),
      mode: "insensitive",
    };
  }

  if (filters.status) {
    where.status = {
      equals: String(filters.status).toLowerCase(),
      mode: "insensitive",
    };
  }

  return prisma.vendor.findMany({
    where,
    orderBy: [{ jobs: "desc" }, { createdAt: "desc" }],
  });
}

async function findVendor(prisma, id) {
  const vendorId = parsePositiveInteger(id);
  if (!vendorId) {
    return null;
  }

  return prisma.vendor.findUnique({
    where: { id: vendorId },
  });
}

async function buildDashboardPayload(prisma) {
  const [bookings, vendors] = await Promise.all([listBookings(prisma), listVendors(prisma)]);
  const normalizedBookings = bookings.map((booking) => ({
    ...booking,
    status: normalizeBookingStatus(booking.status),
  }));
  const { counts, stats } = buildStats(normalizedBookings, vendors);

  return {
    counts,
    stats,
    recentBookings: normalizedBookings.slice(0, 8),
    topVendors: vendors.slice(0, 5),
    unassigned: normalizedBookings.filter((booking) => booking.status === "unassigned").map(toBoardCard),
    assigned: normalizedBookings.filter((booking) => booking.status === "assigned").map(toBoardCard),
    inProgress: normalizedBookings.filter((booking) => booking.status === "in_progress").map(toBoardCard),
    completed: normalizedBookings.filter((booking) => booking.status === "completed").map(toBoardCard),
    canceled: normalizedBookings.filter((booking) => booking.status === "canceled").map(toBoardCard),
  };
}

app.get(["/", "/health"], (_req, res) => {
  res.json({
    ok: true,
    service: "townneed-backend",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/v1/meta", async (req, res, next) => {
  try {
    const catalog = await buildCatalogSnapshot(req.app.locals.prisma, req);

    res.json({
      categories: catalog.categories,
      subcategories: catalog.subcategories,
      bookingSlots,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/category-priorities", async (req, res, next) => {
  try {
    const cityKey = String(req.query.city || "").trim().toLowerCase();
    if (!cityKey) return res.json({ data: [] });
    const rows = await req.app.locals.prisma.categoryCityPriority.findMany({
      where: { cityKey },
      select: { categoryId: true, priority: true },
      orderBy: { priority: "asc" },
    });
    return res.json({ data: rows });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/admin/category-priorities", async (req, res, next) => {
  try {
    if (!await requireAdminSession(req, res)) return;
    const prisma = req.app.locals.prisma;
    const [cities, categories, priorities] = await Promise.all([
      prisma.city.findMany({ orderBy: { name: "asc" }, select: { key: true, name: true } }),
      prisma.category.findMany({ where: { parentId: null, bookingType: "service", NOT: { label: { in: ["Transport", "Transport Services"] } } }, orderBy: { id: "asc" }, select: { id: true, label: true, image: true } }),
      req.query.cityKey ? prisma.categoryCityPriority.findMany({ where: { cityKey: String(req.query.cityKey).trim().toLowerCase() }, orderBy: { priority: "asc" }, select: { categoryId: true, priority: true } }) : Promise.resolve([]),
    ]);
    return res.json({ data: { cities, categories, priorities } });
  } catch (error) {
    next(error);
  }
});

app.put("/api/v1/admin/category-priorities/:cityKey", async (req, res, next) => {
  try {
    if (!await requireAdminSession(req, res)) return;
    const cityKey = String(req.params.cityKey || "").trim().toLowerCase();
    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const prisma = req.app.locals.prisma;
    const city = await prisma.city.findUnique({ where: { key: cityKey }, select: { key: true } });
    if (!city) return res.status(404).json({ error: "City not found" });
    const categoryIds = items.map((item) => Number(item.categoryId));
    if (categoryIds.some((item) => !Number.isInteger(item) || item < 1) || new Set(categoryIds).size !== categoryIds.length) {
      return res.status(400).json({ error: "Send each category only once with a valid category ID." });
    }
    const validCategories = await prisma.category.findMany({ where: { id: { in: categoryIds }, parentId: null, bookingType: "service" }, select: { id: true } });
    if (validCategories.length !== categoryIds.length) return res.status(400).json({ error: "Only active service categories can be ordered." });
    await prisma.$transaction([
      prisma.categoryCityPriority.deleteMany({ where: { cityKey } }),
      prisma.categoryCityPriority.createMany({ data: categoryIds.map((categoryId, index) => ({ cityKey, categoryId, priority: index + 1 })) }),
    ]);
    return res.json({ data: { cityKey, count: categoryIds.length } });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/admin/categories", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const catalog = await buildCatalogSnapshot(req.app.locals.prisma, req);
    res.json({
      data: {
        categories: catalog.categoryTree,
        summary: {
          categories: catalog.categories.length,
          subcategories: catalog.subcategories.length,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/v1/admin/categories", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const data = parseCategoryInput(req.body || {});
    const parent = await ensureCategoryParent(prisma, data.parentId);

    await assertCategoryLabelAvailable(prisma, {
      label: data.label,
      parentId: parent ? parent.id : null,
    });

    const created = await prisma.category.create({
      data: {
        label: data.label,
        meta: data.meta,
        icon: data.icon,
        image: data.image || null,
        parentId: parent ? parent.id : null,
      },
    });

    return res.status(201).json({ data: normalizeCategoryRecord(created, req) });
  } catch (error) {
    if (error && error.status === 400) {
      return res.status(400).json({ error: error.message });
    }

    next(error);
  }
});

app.patch("/api/v1/admin/categories/:id", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const category = await findCategory(prisma, req.params.id);

    if (!category) {
      return res.status(404).json({ error: "Category not found" });
    }

    const updateData = parseCategoryInput(req.body || {}, { partial: true });

    if (Object.prototype.hasOwnProperty.call(updateData, "parentId")) {
      const parent = await ensureCategoryParent(prisma, updateData.parentId, category.id);
      updateData.parentId = parent ? parent.id : null;
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ error: "No category fields provided" });
    }

    await ensureCategoryUniqueness(prisma, category, updateData);

    const updated = await prisma.category.update({
      where: { id: category.id },
      data: updateData,
    });

    return res.json({ data: normalizeCategoryRecord(updated, req) });
  } catch (error) {
    if (error && error.status === 400) {
      return res.status(400).json({ error: error.message });
    }

    next(error);
  }
});

app.delete("/api/v1/admin/categories/:id", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const category = await findCategory(prisma, req.params.id);

    if (!category) {
      return res.status(404).json({ error: "Category not found" });
    }

    await prisma.category.delete({
      where: { id: category.id },
    });

    return res.json({ data: { deleted: true } });
  } catch (error) {
    next(error);
  }
});

app.post("/api/v1/admin/login", async (req, res, next) => {
  try {
    const email = req.body?.email;
    const password = req.body?.password;
    const admin = authenticateAdmin(email, password);

    if (!admin) {
      return res.status(401).json({ error: "Invalid admin email or password" });
    }

    const token = signJwt({
      sub: admin.email,
      role: admin.role,
      email: admin.email,
      name: admin.name,
    });

    return res.json({
      data: admin,
      token,
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/v1/auth/login", async (req, res, next) => {
  try {
    const contactNumber = normalizeContactNumber(req.body?.contactNumber);

    if (!contactNumber || !/^\d{10}$/.test(contactNumber)) {
      return res.status(400).json({ error: "Enter a valid 10-digit phone number" });
    }

    const prisma = req.app.locals.prisma;

    const users = await prisma.$queryRaw`
      SELECT "id", "fullName", "contactNumber", "address", "locality", "createdAt", "updatedAt"
      FROM "UserAccount"
      WHERE "contactNumber" = ${contactNumber}
      LIMIT 1
    `;

    let user = Array.isArray(users) && users.length > 0 ? users[0] : null;

    if (!user) {
      const latestBooking = await prisma.booking.findFirst({
        where: { contactNumber },
        orderBy: { createdAt: "desc" },
      });

      user = await upsertCustomerAccount(prisma, {
        fullName: latestBooking?.customerName || "Customer",
        contactNumber,
        address: latestBooking?.address || "",
        locality: latestBooking?.locality || "",
      });
    }

    const token = signJwt({
      sub: String(user.id),
      userId: user.id,
      fullName: user.fullName,
      contactNumber: user.contactNumber,
      locality: user.locality,
    });

    return res.json({
      data: user,
      token,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/vendors", async (req, res, next) => {
  try {
    const { zone, status, q, search, category, subcategory } = req.query;
    const vendors = await listVendors(req.app.locals.prisma, { zone, status });
    const query = String(q || search || "").trim().toLowerCase();
    const categoryFilter = String(category || "").trim().toLowerCase();
    const subcategoryFilter = String(subcategory || "").trim().toLowerCase();

    const filtered = vendors.filter((vendor) => {
      const matchesQuery =
        !query ||
        vendor.name.toLowerCase().includes(query) ||
        vendor.category.toLowerCase().includes(query) ||
        vendor.zone.toLowerCase().includes(query);

      const matchesCategory = !categoryFilter || vendor.category.toLowerCase() === categoryFilter;

      const vendorSubcategories = Array.isArray(vendor.subcategories) ? vendor.subcategories : [];
      const matchesSubcategory =
        !subcategoryFilter || vendorSubcategories.some((item) => String(item).toLowerCase() === subcategoryFilter);

      return matchesQuery && matchesCategory && matchesSubcategory;
    });

    const data = filtered.map((v) => ({
      ...toVendorRow(v),
      image: formatImageUrl(v.image, req),
    }));
    res.json({ data, total: data.length });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/vendors/table", async (req, res, next) => {
  try {
    const vendors = await listVendors(req.app.locals.prisma);
    res.json({
      data: vendors.map((v) => ({
        ...toVendorRow(v),
        image: formatImageUrl(v.image, req),
      })),
      total: vendors.length,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/bookings", async (req, res, next) => {
  try {
    const session = getAuthSession(req);

    if (!session) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const bookings = await listBookings(req.app.locals.prisma, { ...req.query, session });
    const latestBooking = bookings[0] || null;
    const token = latestBooking
      ? signJwt({
          sub: String(latestBooking.contactNumber || latestBooking.bookingId || latestBooking.reference || latestBooking.id),
          type: "booking-list",
          bookingId: latestBooking.bookingId,
          reference: latestBooking.reference,
          customerName: latestBooking.customerName,
          contactNumber: latestBooking.contactNumber,
          locality: latestBooking.locality,
        })
      : null;

    res.json({ data: bookings, total: bookings.length, token });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/bookings/:id", async (req, res, next) => {
  try {
    const session = getAuthSession(req);
    const booking = await findBooking(req.app.locals.prisma, req.params.id);

    if (!session) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const isAdmin = session.role === "admin";
    const sessionUserId = toNumericId(session.userId);
    const sessionContactNumber = String(session.contactNumber || "").trim();
    const bookingUserId = toNumericId(booking?.userId);
    const bookingContactNumber = String(booking?.contactNumber || "").trim();
    const canUseUserId = sessionUserId != null && bookingUserId != null;

    if (
      !booking ||
      (!isAdmin &&
        (canUseUserId
          ? sessionUserId !== bookingUserId
          : bookingContactNumber && bookingContactNumber !== sessionContactNumber))
    ) {
      return res.status(404).json({ error: "Booking not found" });
    }

    return res.json({ data: booking });
  } catch (error) {
    next(error);
  }
});

app.post("/api/v1/bookings", async (req, res, next) => {
  try {
    const {
      service,
      serviceName = "",
      serviceId,
      city,
      customerName,
      address,
      locality,
      contactNumber,
      description = "",
      date,
      slot,
      urgency = "normal",
    } = req.body || {};

    const normalizedContactNumber = normalizeContactNumber(contactNumber);

    if (!service || !customerName || !address || !locality || !normalizedContactNumber || !date || !slot) {
      return res.status(400).json({
        error: "service, customerName, address, locality, contactNumber, date and slot are required",
      });
    }

    if (!bookingSlots.includes(slot)) {
      return res.status(400).json({ error: "slot must be one of the available booking slots" });
    }

    const prisma = req.app.locals.prisma;
    const requestedCity = readCity(city);
    if (!requestedCity) return res.status(400).json({ error: "Select a service city" });

    const requestedServiceId = parsePositiveInteger(serviceId);
    if (serviceId != null && !requestedServiceId) {
      return res.status(400).json({ error: "Invalid service" });
    }
    const vendors = await findCityVendors(prisma, requestedCity);
    const selectedService = await prisma.service.findFirst({
      where: {
        status: "active",
        vendorId: { in: vendors.map(({ id }) => id) },
        categoryLabel: { equals: String(service).trim(), mode: "insensitive" },
        ...(requestedServiceId ? { id: requestedServiceId } : {}),
        ...(serviceName ? { name: { equals: String(serviceName).trim(), mode: "insensitive" } } : {}),
      },
    });
    if (!selectedService) {
      return res.status(409).json({ error: "This service is unavailable in the selected city" });
    }
    if (serviceBookingConfig(selectedService, await loadCategoryRows(prisma)).bookingType === "transport") {
      return res.status(409).json({ error: "Use Transport Booking to book this service." });
    }
    const bookingCity = vendors.find(({ id }) => id === selectedService.vendorId).city;

    const existingBookings = await prisma.booking.findMany({
      select: { bookingId: true, reference: true },
      orderBy: { createdAt: "desc" },
    });
    const highest = existingBookings.reduce((max, booking) => {
      const candidate = Number.parseInt(String(booking.bookingId || booking.reference || "").replace(/\D/g, ""), 10);
      return Number.isFinite(candidate) && candidate > max ? candidate : max;
    }, 0);

    const next = highest + 1;

    const user = await upsertCustomerAccount(prisma, {
      fullName: customerName,
      contactNumber: normalizedContactNumber,
      address,
      locality,
    });

    const booking = await prisma.booking.create({
      data: {
        bookingId: `BK-${next}`,
        reference: `#TN-${next}`,
        service: selectedService.categoryLabel,
        serviceName: selectedService.name,
        city: bookingCity,
        customerName,
        address,
        locality,
        contactNumber: normalizedContactNumber,
        description,
        slot,
        date,
        status: "unassigned",
        urgency: String(urgency).toLowerCase() === "urgent" ? "urgent" : "normal",
        vendorId: null,
        vendorName: null,
      },
    });

    await attachBookingToCustomer(prisma, booking.id, user.id);

    const token = signJwt({
      sub: String(user.id),
      userId: user.id,
      fullName: user.fullName,
      contactNumber: user.contactNumber,
      locality: user.locality,
    });

    const notifyResult = await sendBookingTelegramNotification(prisma, booking);

    return res.status(201).json({
      data: { ...booking, telegramStatus: notifyResult.status },
      user,
      token,
    });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/v1/bookings/:id/assign", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const vendorId = parsePositiveInteger(req.body?.vendorId);

    if (!vendorId) {
      return res.status(400).json({ error: "vendorId is required" });
    }

    const result = await assignVendorToBooking(prisma, req.params.id, vendorId, session.email || null);

    if (result.error) {
      return res.status(result.error.status).json({ error: result.error.message });
    }

    return res.json({ data: result.booking, assignment: result.assignment });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/v1/admin/bookings/:id/whatsapp-status", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const status = String(req.body?.status || "").trim().toUpperCase();

    if (!["NOT_SENT", "SENT"].includes(status)) {
      return res.status(400).json({ error: "status must be NOT_SENT or SENT" });
    }

    const booking = await findBooking(prisma, req.params.id);
    if (!booking) {
      return res.status(404).json({ error: "Booking not found" });
    }

    const updated = await prisma.booking.update({
      where: { id: booking.id },
      data: { whatsappStatus: status },
    });

    return res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

app.patch("/api/v1/bookings/:id/status", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const status = normalizeBookingStatus(req.body?.status);

    if (!status) {
      return res.status(400).json({ error: "status is required" });
    }

    const allowedTargets = new Set(["in_progress", "completed", "canceled"]);
    if (!allowedTargets.has(status)) {
      return res.status(400).json({
        error: "status must be in_progress, completed or canceled",
      });
    }

    const result = await updateBookingStatus(prisma, req.params.id, status, {
      vendorId: req.body?.vendorId,
    });

    if (result.error) {
      return res.status(result.error.status).json({ error: result.error.message });
    }

    return res.json({ data: result.booking });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/admin/dispatch-board", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const payload = await buildDashboardPayload(req.app.locals.prisma);
    res.json({
      data: {
        stats: payload.stats,
        counts: payload.counts,
        unassigned: payload.unassigned,
        assigned: payload.assigned,
        inProgress: payload.inProgress,
        completed: payload.completed,
        canceled: payload.canceled,
      },
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/admin/dashboard", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const payload = await buildDashboardPayload(req.app.locals.prisma);
    res.json({ data: payload });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/admin/vendors", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const vendors = await listVendors(req.app.locals.prisma);
    const normalizedVendors = vendors.map((v) => normalizeVendorRecord(v, req));
    const busy = normalizedVendors.filter((vendor) => vendor.status === "busy").length;
    const online = normalizedVendors.filter((vendor) => vendor.status === "online").length;

    res.json({
      data: normalizedVendors,
      summary: {
        online,
        busy,
        total: normalizedVendors.length,
        averageRating:
          normalizedVendors.length === 0
            ? "0.0"
            : (normalizedVendors.reduce((sum, vendor) => sum + vendor.rating, 0) / normalizedVendors.length).toFixed(1),
      },
      total: normalizedVendors.length,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/admin/vendors/:id", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const vendor = await findVendor(req.app.locals.prisma, req.params.id);
    if (!vendor) {
      return res.status(404).json({ error: "Vendor not found" });
    }

    return res.json({ data: normalizeVendorRecord(vendor, req) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/v1/admin/vendors", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const data = parseVendorInput(req.body || {});
    data.city = await getConfiguredCity(prisma, data.city);
    data.subcategories = await validateVendorSubcategories(prisma, data.category, data.subcategories);
    const nameExists = await prisma.vendor.findFirst({
      where: {
        name: {
          equals: data.name,
          mode: "insensitive",
        },
      },
    });

    if (nameExists) {
      return res.status(409).json({ error: "A vendor with this name already exists" });
    }

    if (data.mobileNumber) {
      const mobileExists = await prisma.vendor.findFirst({
        where: { mobileNumber: data.mobileNumber },
      });

      if (mobileExists) {
        return res.status(409).json({ error: "This mobile number is already assigned to another vendor" });
      }
    }

    const created = await prisma.vendor.create({
      data: {
        ...data,
        badge: data.badge || buildVendorBadge(data.name),
      },
    });

    return res.status(201).json({ data: normalizeVendorRecord(created, req) });
  } catch (error) {
    if (error && error.status === 400) {
      return res.status(400).json({ error: error.message });
    }

    next(error);
  }
});

app.patch("/api/v1/admin/vendors/:id", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const vendor = await findVendor(prisma, req.params.id);

    if (!vendor) {
      return res.status(404).json({ error: "Vendor not found" });
    }

    const updateData = parseVendorInput(req.body || {}, { partial: true });
    if ("city" in updateData) {
      updateData.city = await getConfiguredCity(prisma, updateData.city);
    }

    if (Object.prototype.hasOwnProperty.call(updateData, "subcategories") || Object.prototype.hasOwnProperty.call(updateData, "category")) {
      const categoryLabel = Object.prototype.hasOwnProperty.call(updateData, "category") ? updateData.category : vendor.category;
      const selectedSubcategories = Object.prototype.hasOwnProperty.call(updateData, "subcategories")
        ? updateData.subcategories
        : vendor.subcategories || [];
      updateData.subcategories = await validateVendorSubcategories(prisma, categoryLabel, selectedSubcategories);
    }

    if (Object.prototype.hasOwnProperty.call(updateData, "name")) {
      const duplicate = await prisma.vendor.findFirst({
        where: {
          id: { not: vendor.id },
          name: {
            equals: updateData.name,
            mode: "insensitive",
          },
        },
      });

      if (duplicate) {
        return res.status(409).json({ error: "A vendor with this name already exists" });
      }

      if (!Object.prototype.hasOwnProperty.call(updateData, "badge")) {
        updateData.badge = buildVendorBadge(updateData.name);
      }
    }

    if (Object.prototype.hasOwnProperty.call(updateData, "mobileNumber") && updateData.mobileNumber) {
      const mobileExists = await prisma.vendor.findFirst({
        where: { id: { not: vendor.id }, mobileNumber: updateData.mobileNumber },
      });

      if (mobileExists) {
        return res.status(409).json({ error: "This mobile number is already assigned to another vendor" });
      }
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ error: "No vendor fields provided" });
    }

    const updated = await prisma.vendor.update({
      where: { id: vendor.id },
      data: updateData,
    });

    return res.json({ data: normalizeVendorRecord(updated, req) });
  } catch (error) {
    if (error && error.status === 400) {
      return res.status(400).json({ error: error.message });
    }

    next(error);
  }
});

app.delete("/api/v1/admin/vendors/:id", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const vendor = await findVendor(prisma, req.params.id);

    if (!vendor) {
      return res.status(404).json({ error: "Vendor not found" });
    }

    const assignedBookings = await prisma.booking.count({
      where: {
        vendorId: String(vendor.id),
      },
    });

    if (assignedBookings > 0) {
      return res.status(409).json({
        error: "Vendor cannot be deleted while bookings are assigned to them",
      });
    }

    const transportVehicles = await prisma.transportVehicle.count({
      where: { vendorId: vendor.id },
    });

    if (transportVehicles > 0) {
      return res.status(409).json({
        error: "Transport drivers must be deleted from Transport Drivers management",
      });
    }

    await prisma.vendor.delete({
      where: { id: vendor.id },
    });

    return res.json({ data: { deleted: true } });
  } catch (error) {
    next(error);
  }
});

function parseServiceInput(body = {}, { partial = false } = {}) {
  const input = body || {};
  const data = {};

  const readString = (key) => {
    if (!(key in input)) {
      return undefined;
    }
    return String(input[key] ?? "").trim();
  };

  if ("serviceName" in input || "name" in input) {
    const name = readString("serviceName") || readString("name");
    if (!name) {
      throw createInputError("name is required");
    }
    data.name = name;
  } else if (!partial) {
    throw createInputError("name is required");
  }

  if ("categoryId" in input) {
    const categoryId = parsePositiveInteger(input.categoryId);
    if (!categoryId) {
      throw createInputError("categoryId must be a valid category id");
    }
    data.categoryId = categoryId;
  } else if (!partial) {
    throw createInputError("categoryId is required");
  }

  if ("categoryLabel" in input) {
    const categoryLabel = readString("categoryLabel");
    if (!categoryLabel) {
      throw createInputError("categoryLabel is required");
    }
    data.categoryLabel = categoryLabel;
  } else if (!partial) {
    throw createInputError("categoryLabel is required");
  }

  if ("subcategoryLabels" in input) {
    data.subcategoryLabels = parseStringArray(input.subcategoryLabels);
  } else if (!partial) {
    data.subcategoryLabels = [];
  }

  if ("vendorId" in input) {
    const vendorId = parsePositiveInteger(input.vendorId);
    if (!vendorId) {
      throw createInputError("vendorId must be a valid vendor id");
    }
    data.vendorId = vendorId;
  } else if (!partial) {
    throw createInputError("vendorId is required");
  }

  if ("vendorName" in input) {
    data.vendorName = readString("vendorName") || null;
  } else if (!partial) {
    data.vendorName = null;
  }

  if ("description" in input) {
    data.description = readString("description") || null;
  } else if (!partial) {
    data.description = null;
  }

  if ("image" in input) {
    data.image = readString("image") || null;
  } else if (!partial) {
    data.image = null;
  }

  if ("price" in input) {
    const rawPrice = input.price;
    if (rawPrice == null || rawPrice === "") {
      data.price = null;
    } else {
      const price = parseNonNegativeInteger(rawPrice);
      if (price == null) {
        throw createInputError("price must be 0 or greater");
      }
      data.price = price;
    }
  } else if (!partial) {
    data.price = null;
  }

  if ("mrp" in input) {
    const rawMrp = input.mrp;
    if (rawMrp == null || rawMrp === "") {
      data.mrp = null;
    } else {
      const mrp = parseNonNegativeInteger(rawMrp);
      if (mrp == null) {
        throw createInputError("mrp must be 0 or greater");
      }
      data.mrp = mrp;
    }
  } else if (!partial) {
    data.mrp = null;
  }

  if ("status" in input) {
    const status = readString("status");
    if (!["active", "inactive"].includes(status)) {
      throw createInputError("status must be active or inactive");
    }
    data.status = status;
  } else if (!partial) {
    data.status = "active";
  }

  return data;
}

function normalizeServiceRecord(service, req) {
  return {
    ...service,
    image: formatImageUrl(service.image, req),
  };
}

async function findService(prisma, id) {
  const serviceId = parsePositiveInteger(id);
  if (!serviceId) {
    return null;
  }
  return prisma.service.findUnique({ where: { id: serviceId } });
}

async function findDuplicateService(prisma, { vendorId, categoryId, name, excludeId }) {
  return prisma.service.findFirst({
    where: {
      vendorId,
      categoryId: categoryId ?? null,
      name: { equals: name, mode: "insensitive" },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
  });
}

function readCity(value) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "";
}

function findCityVendors(prisma, city) {
  return prisma.vendor.findMany({
    where: { city: { equals: city, mode: "insensitive" } },
    select: { id: true, city: true },
  });
}

async function getConfiguredCity(prisma, name) {
  if (!name) throw createInputError("Select a service city");
  const city = await prisma.city.findUnique({ where: { key: name.toLowerCase() } });
  if (!city) throw createInputError("Select a city from Admin Settings");
  return city.name;
}

async function resolveCustomerCityAvailability(prisma) {
  const [cities, activeServices, transportAreas] = await Promise.all([
    prisma.city.findMany({ select: { key: true, name: true }, orderBy: { key: "asc" } }),
    prisma.service.findMany({ where: { status: "active" }, select: { categoryId: true, categoryLabel: true, subcategoryLabels: true, vendorId: true } }),
    prisma.transportServiceArea.findMany({ where: { active: true }, select: { cityKey: true } }),
  ]);
  const catalog = await loadCategoryRows(prisma);
  const normalServices = activeServices.filter((service) => serviceBookingConfig(service, catalog).bookingType !== "transport");
  const vendorIds = [...new Set(normalServices.map((service) => service.vendorId).filter(Number.isInteger))];
  const vendors = vendorIds.length
    ? await prisma.vendor.findMany({ where: { id: { in: vendorIds } }, select: { id: true, city: true } })
    : [];
  const vendorCityById = new Map(vendors.map((vendor) => [vendor.id, readCity(vendor.city).toLowerCase()]));
  const serviceCountByCity = new Map();
  for (const service of normalServices) {
    const cityKey = vendorCityById.get(service.vendorId);
    if (cityKey) serviceCountByCity.set(cityKey, (serviceCountByCity.get(cityKey) || 0) + 1);
  }
  const transportCityKeys = new Set(transportAreas.map((area) => area.cityKey));
  return cities.map((city) => {
    const normalServiceCount = serviceCountByCity.get(city.name.toLowerCase()) || 0;
    const isTransportEnabled = transportCityKeys.has(city.key);
    return { key: city.key, name: city.name, hasAvailableServices: normalServiceCount > 0, normalServiceCount, isTransportEnabled, customerVisible: normalServiceCount > 0 || isTransportEnabled };
  });
}

app.get("/api/v1/cities", async (req, res, next) => {
  try {
    const cities = await req.app.locals.prisma.city.findMany({
      select: { name: true },
      orderBy: { key: "asc" },
    });
    res.json({ data: cities.map(({ name }) => name) });
  } catch (error) {
    next(error);
  }
});

// Customer city discovery is deliberately separate from the admin city catalog.
// A configured city is not automatically a customer-facing service city: normal
// services and transport availability are evaluated independently here.
app.get("/api/v1/customer/cities", async (req, res, next) => {
  try {
    const data = (await resolveCustomerCityAvailability(req.app.locals.prisma)).filter((city) => city.customerVisible);
    res.set("Cache-Control", "no-store").json({ data });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/admin/cities/availability", async (req, res, next) => {
  try {
    if (!await requireAdminSession(req, res)) return;
    res.json({ data: await resolveCustomerCityAvailability(req.app.locals.prisma) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/v1/admin/cities", async (req, res, next) => {
  try {
    if (!await requireAdminSession(req, res)) return;

    const name = readCity(req.body?.name);
    if (!name || name.length > 80) {
      return res.status(400).json({ error: "Enter a city name of up to 80 characters" });
    }

    const result = await req.app.locals.prisma.city.createMany({
      data: { key: name.toLowerCase(), name },
      skipDuplicates: true,
    });
    if (!result.count) return res.status(409).json({ error: "This city already exists" });
    return res.status(201).json({ data: name });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/v1/admin/cities/:key", async (req, res, next) => {
  try {
    if (!await requireAdminSession(req, res)) return;
    const key = String(req.params.key || "").trim().toLowerCase();
    if (!key || !/^[a-z0-9-]{1,80}$/.test(key)) return res.status(400).json({ error: "Invalid city" });
    const prisma = req.app.locals.prisma;
    const city = await prisma.city.findUnique({ where: { key }, select: { key: true, name: true } });
    if (!city) return res.status(404).json({ error: "City not found" });
    const [area, vendorCount] = await Promise.all([
      prisma.transportServiceArea.findUnique({ where: { cityKey: key }, select: { cityKey: true } }),
      prisma.vendor.count({ where: { city: { equals: city.name, mode: "insensitive" } } }),
    ]);
    if (area) return res.status(409).json({ error: "Disable or remove this city's transport service area before removing the city." });
    if (vendorCount > 0) return res.status(409).json({ error: "Move or remove the city's vendors before removing the city." });
    await prisma.city.delete({ where: { key } });
    return res.json({ data: city.name });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/services", async (req, res, next) => {
  try {
    const prisma = req.app.locals.prisma;
    const { category, subcategory, q, search, city } = req.query;
    const where = { status: "active" };
    if (city !== undefined) {
      const selectedCity = readCity(city);
      if (!selectedCity) return res.status(400).json({ error: "Select a service city" });
      const vendors = await findCityVendors(prisma, selectedCity);
      where.vendorId = { in: vendors.map(({ id }) => id) };
    }
    if (category) where.categoryLabel = { equals: String(category), mode: "insensitive" };

    const services = await prisma.service.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });

    const subcategoryFilter = String(subcategory || "").trim().toLowerCase();
    const bySubcategory = subcategoryFilter
      ? services.filter((service) => (service.subcategoryLabels || []).some((label) => label.toLowerCase() === subcategoryFilter))
      : services;

    const query = String(q || search || "").trim().toLowerCase();
    const filtered = query
      ? bySubcategory.filter(
          (service) =>
            service.name.toLowerCase().includes(query) ||
            service.categoryLabel.toLowerCase().includes(query) ||
            (service.subcategoryLabels || []).some((label) => label.toLowerCase().includes(query))
        )
      : bySubcategory;

    const catalog = filtered.length ? await loadCategoryRows(prisma) : [];
    const data = filtered.map((service) => ({
      ...serviceBookingConfig(service, catalog),
      id: service.id,
      categoryId: service.categoryId,
      categoryLabel: service.categoryLabel,
      subcategoryLabels: service.subcategoryLabels || [],
      name: service.name,
      description: service.description,
      image: formatImageUrl(service.image, req),
      price: service.price,
      mrp: service.mrp,
    })).filter((service) => service.bookingType !== "transport");

    res.json({ data, total: data.length });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/admin/services", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const { vendorId, categoryId, subcategory, status } = req.query;
    const where = {};
    if (vendorId) where.vendorId = parsePositiveInteger(vendorId) || undefined;
    if (categoryId) where.categoryId = parsePositiveInteger(categoryId) || undefined;
    if (subcategory) where.subcategoryLabels = { has: String(subcategory) };
    if (status) where.status = String(status).toLowerCase();

    const services = await prisma.service.findMany({
      where,
      orderBy: { createdAt: "desc" },
    });

    const vendors = await prisma.vendor.findMany({
      where: { id: { in: [...new Set(services.map(({ vendorId }) => vendorId))] } },
      select: { id: true, city: true },
    });
    const cityByVendor = new Map(vendors.map(({ id, city }) => [id, city]));
    res.json({
      data: services.map((service) => ({
        ...normalizeServiceRecord(service, req),
        city: cityByVendor.get(service.vendorId) || null,
      })),
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/admin/services/:id", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const service = await findService(req.app.locals.prisma, req.params.id);
    if (!service) {
      return res.status(404).json({ error: "Service not found" });
    }

    res.json({ data: normalizeServiceRecord(service, req) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/v1/admin/services", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const data = parseServiceInput(req.body || {});

    const vendor = await prisma.vendor.findUnique({ where: { id: data.vendorId } });
    if (!vendor) {
      return res.status(400).json({ error: "vendorId must be a valid vendor id" });
    }
    if (!vendor.city) {
      return res.status(400).json({ error: "Assign a service city to this vendor first" });
    }
    if (!data.vendorName) {
      data.vendorName = vendor.name;
    }
    if (serviceBookingConfig(data, await loadCategoryRows(prisma)).bookingType === "transport") {
      return res.status(400).json({ error: "Transport services must be managed from Transport Management." });
    }

    const duplicate = await findDuplicateService(prisma, data);
    if (duplicate) {
      return res.status(409).json({ error: "This vendor already has a service with the same name in this category" });
    }

    const created = await prisma.service.create({ data });
    return res.status(201).json({ data: normalizeServiceRecord(created, req) });
  } catch (error) {
    if (error && error.status === 400) {
      return res.status(400).json({ error: error.message });
    }
    next(error);
  }
});

app.patch("/api/v1/admin/services/:id", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const service = await findService(prisma, req.params.id);
    if (!service) {
      return res.status(404).json({ error: "Service not found" });
    }

    const updateData = parseServiceInput(req.body || {}, { partial: true });

    if (Object.prototype.hasOwnProperty.call(updateData, "vendorId")) {
      const vendor = await prisma.vendor.findUnique({ where: { id: updateData.vendorId } });
      if (!vendor) {
        return res.status(400).json({ error: "vendorId must be a valid vendor id" });
      }
      if (!vendor.city && vendor.id !== service.vendorId) {
        return res.status(400).json({ error: "Assign a service city to this vendor first" });
      }
      if (!Object.prototype.hasOwnProperty.call(updateData, "vendorName")) {
        updateData.vendorName = vendor.name;
      }
    }

    const nextVendorId = Object.prototype.hasOwnProperty.call(updateData, "vendorId") ? updateData.vendorId : service.vendorId;
    const nextCategoryId = Object.prototype.hasOwnProperty.call(updateData, "categoryId") ? updateData.categoryId : service.categoryId;
    const nextName = Object.prototype.hasOwnProperty.call(updateData, "name") ? updateData.name : service.name;
    const nextCategoryLabel = Object.prototype.hasOwnProperty.call(updateData, "categoryLabel") ? updateData.categoryLabel : service.categoryLabel;
    const nextSubcategoryLabels = Object.prototype.hasOwnProperty.call(updateData, "subcategoryLabels") ? updateData.subcategoryLabels : service.subcategoryLabels;
    if (serviceBookingConfig({ categoryId: nextCategoryId, categoryLabel: nextCategoryLabel, subcategoryLabels: nextSubcategoryLabels }, await loadCategoryRows(prisma)).bookingType === "transport") {
      return res.status(400).json({ error: "Transport services must be managed from Transport Management." });
    }

    const duplicate = await findDuplicateService(prisma, {
      vendorId: nextVendorId,
      categoryId: nextCategoryId,
      name: nextName,
      excludeId: service.id,
    });
    if (duplicate) {
      return res.status(409).json({ error: "This vendor already has a service with the same name in this category" });
    }

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ error: "No service fields provided" });
    }

    const updated = await prisma.service.update({ where: { id: service.id }, data: updateData });
    return res.json({ data: normalizeServiceRecord(updated, req) });
  } catch (error) {
    if (error && error.status === 400) {
      return res.status(400).json({ error: error.message });
    }
    next(error);
  }
});

app.delete("/api/v1/admin/services/:id", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const service = await findService(prisma, req.params.id);
    if (!service) {
      return res.status(404).json({ error: "Service not found" });
    }

    await prisma.service.delete({ where: { id: service.id } });
    return res.json({ data: { deleted: true } });
  } catch (error) {
    next(error);
  }
});

const support = require("./support");

const VALID_TICKET_CATEGORIES = [
  "Booking Issue",
  "Vendor Issue",
  "Payment Issue",
  "Cancellation",
  "Reschedule",
  "Technical Issue",
  "Complaint",
  "Suggestion",
  "Other",
];
const VALID_TICKET_PRIORITIES = ["Low", "Medium", "High", "Urgent"];
const VALID_TICKET_STATUSES = ["Open", "In Progress", "Waiting for Customer", "Resolved", "Closed"];

function viewerSenderType(role) {
  return role === "admin" ? "admin" : "customer";
}

function emitToTicket(req, ticketId, event, payload) {
  req.app.locals.io?.to(`ticket:${ticketId}`).emit(event, payload);
}

function emitToAdmins(req, event, payload) {
  req.app.locals.io?.to("admin:all").emit(event, payload);
}

const ticketUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

app.post("/api/support/auth/guest", (req, res) => {
  const body = req.body || {};
  const guestId = typeof body.guestId === "string" && body.guestId.trim() ? body.guestId.trim() : `guest_${crypto.randomUUID()}`;
  const token = signJwt({ role: "guest", guestId });
  res.json({ token, guestId });
});

app.post("/api/support/auth/admin", (req, res) => {
  const body = req.body || {};
  const adminToken = typeof body.adminToken === "string" ? body.adminToken : "";
  const payload = verifyJwt(adminToken);

  if (!payload || payload.role !== "admin") {
    return res.status(403).json({ error: "Not authorized as an admin." });
  }

  res.json({ token: adminToken, email: payload.email, name: payload.name });
});

app.get("/api/support/tickets", async (req, res, next) => {
  try {
    const prisma = req.app.locals.prisma;
    const session = getAuthSession(req);
    if (!session) return res.status(401).json({ error: "Unauthorized." });

    if (session.role === "admin") {
      const tickets = await support.listAllTickets(prisma, {
        search: req.query.search || "",
        status: req.query.status || "all",
        category: req.query.category || "all",
        priority: req.query.priority || "all",
      });
      return res.json({ data: tickets });
    }

    const tickets = await support.listTicketsForGuest(prisma, session.guestId);
    res.json({ data: tickets });
  } catch (error) {
    next(error);
  }
});

app.post("/api/support/tickets", async (req, res, next) => {
  try {
    const prisma = req.app.locals.prisma;
    const session = getAuthSession(req);
    if (!session || session.role !== "guest") return res.status(401).json({ error: "Unauthorized." });

    const body = req.body || {};
    const category = VALID_TICKET_CATEGORIES.includes(body.category) ? body.category : "Other";
    const priority = VALID_TICKET_PRIORITIES.includes(body.priority) ? body.priority : "Medium";
    const subject = String(body.subject || "").trim();
    const description = String(body.description || "").trim();

    if (!subject || !description) {
      return res.status(400).json({ error: "Subject and description are required." });
    }

    const ticket = await support.createTicket(prisma, {
      guestId: session.guestId,
      category,
      priority,
      subject,
      description,
      bookingId: body.bookingId ? String(body.bookingId) : null,
      customerName: body.customerName ? String(body.customerName) : null,
      contactNumber: body.contactNumber ? String(body.contactNumber) : null,
      vendorName: body.vendorName ? String(body.vendorName) : null,
      service: body.service ? String(body.service) : null,
    });

    emitToAdmins(req, "ticket:new", ticket);
    res.status(201).json({ data: ticket });
  } catch (error) {
    next(error);
  }
});

app.get("/api/support/tickets/:id", async (req, res, next) => {
  try {
    const prisma = req.app.locals.prisma;
    const session = getAuthSession(req);
    if (!session) return res.status(401).json({ error: "Unauthorized." });

    const ticket = await support.getTicketById(prisma, req.params.id);
    if (!ticket) return res.status(404).json({ error: "Ticket not found." });
    if (session.role === "guest" && ticket.guestId !== session.guestId) return res.status(404).json({ error: "Ticket not found." });

    const history = await support.getStatusHistory(prisma, req.params.id);
    res.json({ data: { ...ticket, history } });
  } catch (error) {
    next(error);
  }
});

app.put("/api/support/tickets/:id", async (req, res, next) => {
  try {
    const prisma = req.app.locals.prisma;
    const session = getAuthSession(req);
    if (!session || session.role !== "admin") return res.status(401).json({ error: "Unauthorized." });

    const existing = await support.getTicketById(prisma, req.params.id);
    if (!existing) return res.status(404).json({ error: "Ticket not found." });

    const body = req.body || {};
    const patch = {};

    if (body.status !== undefined) {
      if (!VALID_TICKET_STATUSES.includes(body.status)) return res.status(400).json({ error: "Invalid status." });
      patch.status = body.status;
    }
    if (body.priority !== undefined) {
      if (!VALID_TICKET_PRIORITIES.includes(body.priority)) return res.status(400).json({ error: "Invalid priority." });
      patch.priority = body.priority;
    }
    if (body.assignedAdmin !== undefined) {
      patch.assignedAdmin = body.assignedAdmin ? String(body.assignedAdmin) : null;
    }

    const updated = await support.updateTicket(prisma, req.params.id, patch, session.name || session.email);

    emitToTicket(req, req.params.id, "ticket:updated", updated);
    emitToAdmins(req, "ticket:updated", updated);

    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

app.get("/api/support/tickets/:id/messages", async (req, res, next) => {
  try {
    const prisma = req.app.locals.prisma;
    const session = getAuthSession(req);
    if (!session) return res.status(401).json({ error: "Unauthorized." });

    const ticket = await support.getTicketById(prisma, req.params.id);
    if (!ticket) return res.status(404).json({ error: "Ticket not found." });
    if (session.role === "guest" && ticket.guestId !== session.guestId) return res.status(404).json({ error: "Ticket not found." });

    res.json({ data: await support.listMessages(prisma, req.params.id) });
  } catch (error) {
    next(error);
  }
});

app.post("/api/support/tickets/:id/messages", async (req, res, next) => {
  try {
    const prisma = req.app.locals.prisma;
    const session = getAuthSession(req);
    if (!session) return res.status(401).json({ error: "Unauthorized." });

    const ticket = await support.getTicketById(prisma, req.params.id);
    if (!ticket) return res.status(404).json({ error: "Ticket not found." });
    if (session.role === "guest" && ticket.guestId !== session.guestId) return res.status(404).json({ error: "Ticket not found." });

    const text = String((req.body || {}).body || "").trim();
    if (!text) return res.status(400).json({ error: "Message body is required." });

    const senderType = viewerSenderType(session.role);
    const senderName = session.role === "admin" ? session.name || "TownNeed Support" : ticket.customerName || "Customer";
    const message = await support.createMessage(prisma, { ticketId: req.params.id, senderType, senderName, body: text });

    emitToTicket(req, req.params.id, "message:new", message);
    emitToAdmins(req, "ticket:activity", { ticketId: req.params.id, message });

    res.status(201).json({ data: message });
  } catch (error) {
    next(error);
  }
});

app.post("/api/support/tickets/:id/upload", ticketUpload.single("file"), async (req, res, next) => {
  try {
    const prisma = req.app.locals.prisma;
    const session = getAuthSession(req);
    if (!session) return res.status(401).json({ error: "Unauthorized." });

    const id = req.params.id;
    const ticket = await support.getTicketById(prisma, id);
    if (!ticket) return res.status(404).json({ error: "Ticket not found." });
    if (session.role === "guest" && ticket.guestId !== session.guestId) return res.status(404).json({ error: "Ticket not found." });

    const file = req.file;
    const caption = String((req.body || {}).body || "").trim();

    if (!file) return res.status(400).json({ error: "No file provided." });
    const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif", "application/pdf"];
    if (!allowedTypes.includes(file.mimetype)) {
      return res.status(400).json({ error: "Only JPG, PNG, WEBP, GIF images or PDF files are allowed." });
    }

    const senderType = viewerSenderType(session.role);
    const senderName = session.role === "admin" ? session.name || "TownNeed Support" : ticket.customerName || "Customer";
    const message = await support.createMessage(prisma, { ticketId: id, senderType, senderName, body: caption });

    let publicUrl;
    let fileName = file.originalname || "attachment";

    if (isCloudinaryConfigured()) {
      const tempPath = path.join(uploadDir, `tmp-${Date.now()}-${Math.random().toString(36).slice(2)}`);
      fs.writeFileSync(tempPath, file.buffer);
      try {
        const cloudResult = await uploadToCloudinaryFilePath(tempPath, { folder: "townneed/support" });
        publicUrl = cloudResult.secure_url;
      } finally {
        if (fs.existsSync(tempPath)) {
          try {
            fs.unlinkSync(tempPath);
          } catch (_) {}
        }
      }
    } else {
      const extension = path.extname(file.originalname || "") || "";
      const safeFileName = `${crypto.randomUUID()}${extension}`;
      fs.writeFileSync(path.join(uploadDir, safeFileName), file.buffer);
      publicUrl = formatImageUrl(`/uploads/${safeFileName}`, req);
    }

    const attachment = await support.createAttachment(prisma, {
      ticketId: id,
      messageId: message.id,
      fileName,
      filePath: publicUrl,
      mimeType: file.mimetype,
      size: file.size,
    });

    const fullMessage = await support.getMessageById(prisma, message.id);

    emitToTicket(req, id, "message:new", fullMessage);
    emitToAdmins(req, "ticket:activity", { ticketId: id, message: fullMessage });

    res.status(201).json({ data: { message: fullMessage, attachment } });
  } catch (error) {
    next(error);
  }
});

app.get("/api/support/admin/stats", async (req, res, next) => {
  try {
    const session = getAuthSession(req);
    if (!session || session.role !== "admin") return res.status(401).json({ error: "Unauthorized." });
    res.json({ data: await support.getStats(req.app.locals.prisma) });
  } catch (error) {
    next(error);
  }
});

const whatsapp = require("./whatsapp");

const policySlugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function policyInput(body = {}, current = {}) {
  const title = body.title === undefined ? current.title : String(body.title || "").trim();
  const content = body.content === undefined ? current.content : String(body.content || "").trim();
  if (!title || title.length > 120) throw new Error("Policy title is required and must be 120 characters or fewer.");
  if (!content || content.length > 200000) throw new Error("Policy content is required and must be 200,000 characters or fewer.");
  return { title, content, published: body.published === undefined ? Boolean(current.published) : Boolean(body.published) };
}

app.get("/api/v1/policies/:slug", async (req, res, next) => {
  try {
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!policySlugPattern.test(slug)) return res.status(404).json({ error: "Policy not found." });
    const policy = await req.app.locals.prisma.policyPage.findUnique({ where: { slug } });
    if (!policy || !policy.published) return res.status(404).json({ error: "Policy not found." });
    res.json({ data: policy });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/admin/policies", async (req, res, next) => {
  try {
    const session = getAuthSession(req);
    if (!session || session.role !== "admin") return res.status(401).json({ error: "Unauthorized." });
    const policies = await req.app.locals.prisma.policyPage.findMany({ orderBy: [{ published: "desc" }, { title: "asc" }] });
    res.json({ data: policies });
  } catch (error) {
    next(error);
  }
});

app.post("/api/v1/admin/policies", async (req, res, next) => {
  try {
    const session = getAuthSession(req);
    if (!session || session.role !== "admin") return res.status(401).json({ error: "Unauthorized." });
    const slug = String(req.body?.slug || "").trim().toLowerCase();
    if (!policySlugPattern.test(slug)) return res.status(400).json({ error: "Slug may contain lowercase letters, numbers, and hyphens only." });
    const input = policyInput(req.body);
    const policy = await req.app.locals.prisma.policyPage.create({ data: { slug, ...input, updatedBy: session.email || session.name || "admin" } });
    res.status(201).json({ data: policy });
  } catch (error) {
    if (error.code === "P2002") return res.status(409).json({ error: "A policy with this slug already exists." });
    if (error.message?.startsWith("Policy ")) return res.status(400).json({ error: error.message });
    next(error);
  }
});

app.put("/api/v1/admin/policies/:slug", async (req, res, next) => {
  try {
    const session = getAuthSession(req);
    if (!session || session.role !== "admin") return res.status(401).json({ error: "Unauthorized." });
    const slug = String(req.params.slug || "").trim().toLowerCase();
    if (!policySlugPattern.test(slug)) return res.status(400).json({ error: "Invalid policy slug." });
    const existing = await req.app.locals.prisma.policyPage.findUnique({ where: { slug } });
    if (!existing) return res.status(404).json({ error: "Policy not found." });
    const input = policyInput(req.body, existing);
    const policy = await req.app.locals.prisma.policyPage.update({ where: { slug }, data: { ...input, updatedBy: session.email || session.name || "admin" } });
    res.json({ data: policy });
  } catch (error) {
    if (error.message?.startsWith("Policy ")) return res.status(400).json({ error: error.message });
    next(error);
  }
});

app.get("/api/whatsapp/settings", async (req, res, next) => {
  try {
    const settings = await whatsapp.getSettings(req.app.locals.prisma);
    if (!settings.enabled || !settings.whatsappNumber) {
      return res.json({ data: { ...settings, enabled: false } });
    }
    res.json({ data: settings });
  } catch (error) {
    next(error);
  }
});

app.put("/api/whatsapp/settings", async (req, res, next) => {
  try {
    const session = getAuthSession(req);
    if (!session || session.role !== "admin") return res.status(401).json({ error: "Unauthorized." });

    const prisma = req.app.locals.prisma;
    const body = req.body || {};
    const patch = {};

    if (body.enabled !== undefined) patch.enabled = Boolean(body.enabled);
    if (body.whatsappNumber !== undefined) patch.whatsappNumber = String(body.whatsappNumber || "").trim();
    if (body.headerTitle !== undefined) patch.headerTitle = String(body.headerTitle || "").trim();
    if (body.headerSubtitle !== undefined) patch.headerSubtitle = String(body.headerSubtitle || "").trim();
    if (body.welcomeMessage !== undefined) patch.welcomeMessage = String(body.welcomeMessage || "").trim();
    if (body.messageTemplate !== undefined) patch.messageTemplate = String(body.messageTemplate || "").trim();
    if (body.position !== undefined) {
      if (!["bottom-right", "bottom-left"].includes(body.position)) {
        return res.status(400).json({ error: "Invalid widget position." });
      }
      patch.position = body.position;
    }
    if (body.bottomOffset !== undefined) {
      const value = Number(body.bottomOffset);
      if (!Number.isFinite(value) || value < 0 || value > 200) {
        return res.status(400).json({ error: "Bottom offset must be between 0 and 200." });
      }
      patch.bottomOffset = Math.round(value);
    }
    if (body.sideOffset !== undefined) {
      const value = Number(body.sideOffset);
      if (!Number.isFinite(value) || value < 0 || value > 200) {
        return res.status(400).json({ error: "Side offset must be between 0 and 200." });
      }
      patch.sideOffset = Math.round(value);
    }

    const updated = await whatsapp.updateSettings(prisma, patch);
    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

app.post("/api/whatsapp/quick-buttons", async (req, res, next) => {
  try {
    const session = getAuthSession(req);
    if (!session || session.role !== "admin") return res.status(401).json({ error: "Unauthorized." });

    const body = req.body || {};
    const label = String(body.label || "").trim();
    if (!label) return res.status(400).json({ error: "Label is required." });

    const button = await whatsapp.createQuickButton(req.app.locals.prisma, {
      emoji: String(body.emoji || "").trim(),
      label,
      serviceName: body.serviceName ? String(body.serviceName).trim() : null,
      customMessage: body.customMessage ? String(body.customMessage).trim() : null,
    });

    res.status(201).json({ data: button });
  } catch (error) {
    next(error);
  }
});

app.put("/api/whatsapp/quick-buttons/reorder", async (req, res, next) => {
  try {
    const session = getAuthSession(req);
    if (!session || session.role !== "admin") return res.status(401).json({ error: "Unauthorized." });

    const body = req.body || {};
    if (!Array.isArray(body.order) || body.order.some((id) => typeof id !== "string")) {
      return res.status(400).json({ error: "order must be an array of button ids." });
    }

    const updated = await whatsapp.reorderQuickButtons(req.app.locals.prisma, body.order);
    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

app.put("/api/whatsapp/quick-buttons/:id", async (req, res, next) => {
  try {
    const session = getAuthSession(req);
    if (!session || session.role !== "admin") return res.status(401).json({ error: "Unauthorized." });

    const body = req.body || {};
    const patch = {};
    if (body.emoji !== undefined) patch.emoji = String(body.emoji || "").trim();
    if (body.label !== undefined) {
      const label = String(body.label || "").trim();
      if (!label) return res.status(400).json({ error: "Label is required." });
      patch.label = label;
    }
    if (body.serviceName !== undefined) patch.serviceName = body.serviceName ? String(body.serviceName).trim() : null;
    if (body.customMessage !== undefined) patch.customMessage = body.customMessage ? String(body.customMessage).trim() : null;

    const updated = await whatsapp.updateQuickButton(req.app.locals.prisma, req.params.id, patch);
    if (!updated) return res.status(404).json({ error: "Quick button not found." });

    res.json({ data: updated });
  } catch (error) {
    next(error);
  }
});

app.delete("/api/whatsapp/quick-buttons/:id", async (req, res, next) => {
  try {
    const session = getAuthSession(req);
    if (!session || session.role !== "admin") return res.status(401).json({ error: "Unauthorized." });

    await whatsapp.deleteQuickButton(req.app.locals.prisma, req.params.id);
    res.json({ data: { id: req.params.id } });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/admin/bookings", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const limit = parsePositiveInteger(req.query.limit) || 20;
    const offset = parsePositiveInteger(req.query.offset) || 1;
    const bookings = await listBookings(prisma, req.query);
    const sliceStart = Math.max(offset - 1, 0);

    res.json({
      data: bookings.slice(sliceStart, sliceStart + limit),
      total: bookings.length,
    });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/admin/bookings/:id", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const booking = await findBooking(prisma, req.params.id);

    if (!booking) {
      return res.status(404).json({ error: "Booking not found" });
    }

    const vendorId = parsePositiveInteger(booking.vendorId);
    const vendor = vendorId
      ? await prisma.vendor.findUnique({
          where: { id: vendorId },
          select: { id: true, name: true, mobileNumber: true, whatsappNumber: true },
        })
      : null;

    const assignmentHistory = await prisma.bookingAssignment.findMany({
      where: { bookingId: booking.id },
      orderBy: { assignedAt: "desc" },
    });

    return res.json({ data: { ...booking, vendor: vendor || null, assignmentHistory } });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/admin/customers", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const customers = await prisma.userAccount.findMany({
      orderBy: { createdAt: "desc" },
      include: { _count: { select: { bookings: true } } },
    });

    const data = customers.map((customer) => ({
      id: customer.id,
      fullName: customer.fullName,
      contactNumber: customer.contactNumber,
      address: customer.address,
      locality: customer.locality,
      bookingsCount: customer._count.bookings,
      createdAt: customer.createdAt,
    }));

    return res.json({ data, total: data.length });
  } catch (error) {
    next(error);
  }
});

app.get("/api/v1/admin/customers/:id", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const customerId = parsePositiveInteger(req.params.id);
    if (!customerId) {
      return res.status(404).json({ error: "Customer not found" });
    }

    const prisma = req.app.locals.prisma;
    const customer = await prisma.userAccount.findUnique({
      where: { id: customerId },
      include: { bookings: { orderBy: { createdAt: "desc" } } },
    });

    if (!customer) {
      return res.status(404).json({ error: "Customer not found" });
    }

    return res.json({ data: customer });
  } catch (error) {
    next(error);
  }
});

function buildBookingReport(bookings) {
  const byStatus = { unassigned: 0, assigned: 0, in_progress: 0, completed: 0, canceled: 0 };
  const byUrgency = { normal: 0, urgent: 0 };
  const categoryCounts = new Map();
  const dailyCounts = new Map();

  for (const booking of bookings) {
    const status = normalizeBookingStatus(booking.status);
    if (status in byStatus) {
      byStatus[status] += 1;
    }

    const urgency = String(booking.urgency || "").toLowerCase() === "urgent" ? "urgent" : "normal";
    byUrgency[urgency] += 1;

    const category = booking.service || "Uncategorized";
    categoryCounts.set(category, (categoryCounts.get(category) || 0) + 1);

    const day = booking.createdAt.toISOString().slice(0, 10);
    dailyCounts.set(day, (dailyCounts.get(day) || 0) + 1);
  }

  const byCategory = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  const dailyTrend = Array.from(dailyCounts.entries())
    .map(([date, count]) => ({ date, count }))
    .sort((a, b) => (a.date < b.date ? -1 : 1));

  return {
    totalBookings: bookings.length,
    byStatus,
    byUrgency,
    byCategory,
    dailyTrend,
  };
}

app.get("/api/v1/admin/reports/bookings", async (req, res, next) => {
  try {
    const session = await requireAdminSession(req, res);
    if (!session) {
      return;
    }

    const prisma = req.app.locals.prisma;
    const { from, to } = req.query;
    const createdAt = {};

    if (from) {
      const fromDate = new Date(from);
      if (!Number.isNaN(fromDate.getTime())) {
        createdAt.gte = fromDate;
      }
    }

    if (to) {
      const toDate = new Date(to);
      if (!Number.isNaN(toDate.getTime())) {
        toDate.setHours(23, 59, 59, 999);
        createdAt.lte = toDate;
      }
    }

    const bookings = await prisma.booking.findMany({
      where: Object.keys(createdAt).length > 0 ? { createdAt } : {},
      select: { status: true, urgency: true, service: true, createdAt: true },
      orderBy: { createdAt: "asc" },
    });

    return res.json({ data: buildBookingReport(bookings) });
  } catch (error) {
    next(error);
  }
});

app.use("/api/v1/admin/transport", require("./transport/config-router").createTransportConfigRouter(requireAdminSession));
app.use("/api/v1/admin/transport", require("./transport/telegram-driver").createDriverTelegramRouter(requireAdminSession));
const transportLocations = require("./transport/location-router").createLocationRouter();
const transportBookings = require("./transport/booking-router");
app.use("/api/v1/transport", transportLocations, transportBookings.customerRouter(transportLocations.getRoadRoute));
app.use("/api/v1/admin/transport", transportBookings.adminRouter(requireAdminSession));
app.use("/api/v1/admin/transport/wallet", require("./transport/wallet-router").walletRouter(requireAdminSession));
app.use(require("./vendor-registration-router").createVendorRegistrationRouter(requireAdminSession));

app.use((req, res) => {
  res.status(404).json({
    error: "Route not found",
    path: req.originalUrl,
  });
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: "Internal server error" });
});

module.exports = app;
