import dotenv from "dotenv";
// Load environment variables as early as possible
dotenv.config();

console.log('--- SERVER STARTING (RELOADED) ---');
console.log('RAZORPAY_KEY_ID exists:', !!process.env.RAZORPAY_KEY_ID);

import express, { Application, Request, Response } from "express";
import { createServer } from "http";
import cors from "cors";
import connectDB from "./config/db";
import routes from "./routes";
import { errorHandler } from "./middleware/errorHandler";
import { notFound } from "./middleware/notFound";
import { ensureDefaultAdmin } from "./utils/ensureDefaultAdmin";
import { seedHeaderCategories } from "./utils/seedHeaderCategories";
import { seedDefaultShifts } from "./utils/seedDefaultShifts";
import { initializeSocket } from "./socket/socketService";
import mongoose from "mongoose";
import { startScheduledOrderPromotionJob } from "./jobs/scheduledOrderPromotion";
import { startSubscriptionExpiryNotifierJob } from "./jobs/subscriptionExpiryNotifier";

const app: Application = express();
const httpServer = createServer(app);

// Simple CORS configuration - Standard and reliable
const defaultOrigins = [
  "https://healthydelightdairys.com",
  "https://www.healthydelightdairys.com",
  "http://healthydelightdairys.com",
  "http://www.healthydelightdairys.com",
  "https://www.kosil.com",
  "https://kosil.com",
  "https://kosil-frontend.onrender.com",
  "https://kosil.biz",
  "https://kosil.biz/",
];

const allowedOrigins = [
  ...defaultOrigins,
  // Add more origins from environment variable if needed
  ...(process.env.FRONTEND_URL
    ? process.env.FRONTEND_URL.split(",").map((url) => url.trim())
    : []),
];

const corsOptions = {
  origin: (
    origin: string | undefined,
    callback: (err: Error | null, allow?: boolean) => void
  ) => {
    // Allow requests with no origin (mobile apps, Postman, etc.)
    if (!origin) {
      return callback(null, true);
    }

    // In development, allow localhost
    if (process.env.NODE_ENV !== "production") {
      if (
        origin.startsWith("http://localhost:") ||
        origin.startsWith("http://127.0.0.1:")
      ) {
        return callback(null, true);
      }
    }

    // Normalize origin (remove trailing slash)
    const normalizedOrigin = origin.replace(/\/$/, "");

    // Allow all healthydelightdairys.com variants (including www and any subdomain)
    if (/^https?:\/\/([a-z0-9-]+\.)?healthydelightdairys\.com$/i.test(normalizedOrigin)) {
      return callback(null, true);
    }

    // Check if origin is in allowed list (exact match, normalized, or www variant)
    const isAllowed = allowedOrigins.some((allowed) => {
      const normalizedAllowed = allowed.replace(/\/$/, "");
      if (
        origin === allowed ||
        normalizedOrigin === normalizedAllowed ||
        origin === normalizedAllowed ||
        normalizedOrigin === allowed
      ) {
        return true;
      }
      // Auto-match www and non-www
      if (normalizedAllowed.includes("://www.")) {
        const nonWww = normalizedAllowed.replace("://www.", "://");
        if (normalizedOrigin === nonWww) return true;
      } else {
        const withWww = normalizedAllowed.replace("://", "://www.");
        if (normalizedOrigin === withWww) return true;
      }
      return false;
    });

    if (isAllowed) {
      return callback(null, true);
    }

    // Reject if not allowed - return false instead of error for better handling
    return callback(null, false);
  },
  credentials: true,
  methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "X-Requested-With",
    "Accept",
    "Origin",
  ],
  exposedHeaders: ["Content-Length", "Content-Type"],
  maxAge: 86400,
};

// Apply CORS middleware - This handles everything including preflight
app.use(cors(corsOptions));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Initialize Socket.io
const io = initializeSocket(httpServer);
app.set("io", io);

// Start scheduled order promotion job
startScheduledOrderPromotionJob(io);

// Start subscription expiry notifier job (daily at 8:00 AM)
startSubscriptionExpiryNotifierJob();

// Routes
app.get("/", (_req: Request, res: Response) => {
  res.json({
    message: "Healthy Delight API Server is running!",
    version: "1.0.0",
    socketIO: "Listening for WebSocket connections",
  });
});

// Debug middleware - log all incoming requests
app.use((req: Request, _res: Response, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// API Routes
app.use("/api/v1", routes);

// Error handling middleware (must be last)
app.use(notFound);
app.use(errorHandler);

const PORT = process.env.PORT || 5000;

async function startServer() {
  // Connect DB then ensure default admin exists
  // If DB is unavailable (e.g., no internet / Atlas blocked), start in degraded mode.
  try {
    await connectDB();
    await ensureDefaultAdmin();
    await seedHeaderCategories();
    await seedDefaultShifts();
  } catch (err) {
    console.warn(
      "\n\x1b[33m!\x1b[0m Starting server without DB connection (degraded mode)."
    );
    console.warn(
      `   \x1b[36mMongo readyState:\x1b[0m ${mongoose.connection.readyState}\n`
    );
  }

  httpServer.listen(PORT, () => {
    console.log("\n\x1b[32m✓\x1b[0m \x1b[1mHealthy Delight Server Started\x1b[0m");
    console.log(`   \x1b[36mPort:\x1b[0m http://localhost:${PORT}`);
    console.log(
      `   \x1b[36mEnvironment:\x1b[0m ${process.env.NODE_ENV || "development"}`
    );
    console.log(`   \x1b[36mSocket.IO:\x1b[0m ✓ Ready for connections\n`);
  });
}

startServer().catch((err) => {
  console.error("\n\x1b[31m✗ Failed to start server\x1b[0m");
  console.error(err);
  process.exit(1);
});
