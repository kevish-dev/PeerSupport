import "dotenv/config";
import express from "express";
import { createServer } from "http";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import session from "express-session";
import passport from "./config/passport.js";

import { connectDatabase } from "./config/database.js";
import { initSocket } from "./config/socket.js";
import routes from "./routes/index.routes.js";
import cronScheduler from "./jobs/cronScheduler.js";
import { receiveCashfreeWebhook } from "./services/cashfree/worker.js";
import { countApiResponses, startMentorOnboardingMetrics } from "./observability/mentorOnboardingMetrics.js";
import { recordExperienceError } from "./observability/userExperienceMetrics.js";
import { recordWebNavigation, recordWebVital } from "./observability/posthogPerformance.js";
import { publicReplayConfig } from "./observability/posthogCapture.js";
import { recordBrowserException, recordJourneyAction } from "./observability/posthogErrorTracking.js";

export const app = express();
const httpServer = createServer(app);
const PORT = process.env.PORT || 8080;

// Middleware
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
    maxAge: 600,
    exposedHeaders: ["X-Request-Id"],
  }),
);
const webhookBody = express.raw({ type: "application/json", limit: "256kb" });
app.use("/api", countApiResponses);
app.post("/api/payments/cashfree/webhook", webhookBody, receiveCashfreeWebhook("pg"));
app.post("/api/payouts/cashfree/webhook", webhookBody, receiveCashfreeWebhook("payout"));
app.post("/api/telemetry/web-vitals", express.json({ type: ["application/json", "text/plain"], limit: "1kb" }), recordWebVital);
app.post("/api/telemetry/navigation", express.json({ type: "text/plain", limit: "1kb" }), recordWebNavigation);
app.get("/api/telemetry/replay-config", publicReplayConfig);
app.post("/api/telemetry/exceptions", express.json({ type: "text/plain", limit: "4kb" }), recordBrowserException);
app.post("/api/telemetry/journey", express.json({ type: "text/plain", limit: "2kb" }), recordJourneyAction);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(
  helmet({
    contentSecurityPolicy: false, // Disable CSP to allow inline scripts
  }),
);
app.use(compression());
app.use(cookieParser());

// HTTP request logging
app.use(morgan("dev"));

// Session configuration (required for Passport)
app.use(
  session({
    secret: process.env.SESSION_SECRET || "your-session-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      httpOnly: true,
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    },
  }),
);
app.use(passport.initialize());
app.use(passport.session());

app.use("/api", routes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

// Error handler
app.use((err, req, res, next) => {
  recordExperienceError(res, err);
  console.error("Error:", {
    message: err.message,
    stack: err.stack,
    status: err.status,
    timestamp: new Date().toISOString(),
  });
  res.status(err.statusCode || err.status || 500).json({
    success: false,
    message: err.message || "Internal server error",
  });
});

// Start server
const startServer = async () => {
  try {
    // Connect to database
    await connectDatabase();

    // Initialize Socket.io
    initSocket(httpServer);

    // Start HTTP server (Express + Socket.io)
    httpServer.listen(PORT, '127.0.0.1', () => {
      console.log(`🚀 Server running on port ${PORT}`);
      console.log(`📍 API available at http://localhost:${PORT}`);
      console.log(`🔌 Socket.io ready`);
      console.log(`🔐 Environment: ${process.env.NODE_ENV || "development"}`);

      // Start cron jobs
      cronScheduler.start();
      // Start the loopback-only metrics listener when enabled.
      startMentorOnboardingMetrics();
    });
  } catch (error) {
    console.error("Failed to start server:", {
      message: error.message,
      stack: error.stack,
      timestamp: new Date().toISOString(),
    });
    process.exit(1);
  }
};

startServer();
