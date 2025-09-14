/**
 * Main application entry point
 * Sets up Express server with all middleware and routes
 */

const express = require("express")
const helmet = require("helmet")
const cors = require("cors")
const compression = require("compression")
const morgan = require("morgan")
const mongoose = require("mongoose")

const config = require("./config")
const { logger } = require("./logger/logger")
const errorHandler = require("./middlewares/errorHandler")
const rateLimiter = require("./middlewares/rateLimiter")

// Import routes
const healthRoutes = require("./routes/health")
const authRoutes = require("./routes/auth")
const candidatesRoutes = require("./routes/candidates")
const internshipsRoutes = require("./routes/internships")
const recommendationsRoutes = require("./routes/recommendations")
const applicationsRoutes = require("./routes/applications")
const adminRoutes = require("./routes/admin")
const webhooksRoutes = require("./routes/webhooks")
const notificationsRoutes = require("./routes/notifications")
const mlRoutes = require("./routes/ml")

// Create Express app
const app = express()
let server // Declare server variable

// Trust proxy for rate limiting
app.set("trust proxy", 1)

// Security middleware
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https:"],
      },
    },
  }),
)

// CORS configuration
app.use(
  cors({
    origin: [config.FRONTEND_URL, "http://localhost:3000"],
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-dev-user", "x-correlation-id"],
  }),
)

// Compression middleware
app.use(compression())

// Body parsing middleware
app.use(express.json({ limit: "10mb" }))
app.use(express.urlencoded({ extended: true, limit: "10mb" }))

// Request logging
app.use(
  morgan("combined", {
    stream: {
      write: (message) => logger.info(message.trim(), { type: "http" }),
    },
  }),
)

// Rate limiting
app.use("/api/", rateLimiter)

// Add correlation ID to requests
app.use((req, res, next) => {
  req.correlationId = req.headers["x-correlation-id"] || `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
  res.setHeader("x-correlation-id", req.correlationId)
  next()
})

// API Routes
app.use("/api/health", healthRoutes)
app.use("/api/auth", authRoutes)
app.use("/api/candidates", candidatesRoutes)
app.use("/api/internships", internshipsRoutes)
app.use("/api/recommendations", recommendationsRoutes)
app.use("/api/applications", applicationsRoutes)
app.use("/api/admin", adminRoutes)
app.use("/api/webhooks", webhooksRoutes)
app.use("/api/notifications", notificationsRoutes)
app.use("/api/ml", mlRoutes)

// 404 handler
app.use("*", (req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
    path: req.originalUrl,
  })
})

// Global error handler
app.use(errorHandler)

// Database connection
const connectDatabase = async () => {
  try {
    await mongoose.connect(config.mongodb.uri, config.mongodb.options)
    logger.info("✅ Connected to MongoDB")
  } catch (error) {
    logger.error("❌ MongoDB connection failed", error)
    process.exit(1)
  }
}

// Graceful shutdown
const gracefulShutdown = (signal) => {
  logger.info(`Received ${signal}. Starting graceful shutdown...`)

  server.close(() => {
    logger.info("HTTP server closed")

    mongoose.connection.close(false, () => {
      logger.info("MongoDB connection closed")
      process.exit(0)
    })
  })

  // Force close after 10 seconds
  setTimeout(() => {
    logger.error("Could not close connections in time, forcefully shutting down")
    process.exit(1)
  }, 10000)
}

// Start server
const startServer = async () => {
  try {
    await connectDatabase()

    const NotificationScheduler = require("./jobs/notificationScheduler")
    const MLScheduler = require("./jobs/mlScheduler")

    const notificationScheduler = new NotificationScheduler()
    const mlScheduler = new MLScheduler()

    notificationScheduler.start()
    mlScheduler.start()

    server = app.listen(config.PORT, () => {
      logger.info(`🚀 Server running on port ${config.PORT} in ${config.NODE_ENV} mode`)
      logger.info(`📚 API Documentation: http://localhost:${config.PORT}/api/health`)
    })

    // Handle graceful shutdown
    process.on("SIGTERM", () => gracefulShutdown("SIGTERM"))
    process.on("SIGINT", () => gracefulShutdown("SIGINT"))

    return server
  } catch (error) {
    logger.error("❌ Failed to start server", error)
    process.exit(1)
  }
}

// Start the application
if (require.main === module) {
  startServer()
}

module.exports = app
