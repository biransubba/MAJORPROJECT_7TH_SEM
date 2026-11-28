import path from "path";
import { fileURLToPath } from "url";
import cors from "cors";
import express from "express";
import config from "./config/env.js";
import { connectDB, disconnectDB } from "./config/db.js";
import { errorHandler, notFound } from "./middleware/errorMiddleware.js";
import academicRoutes from "./routes/academicRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import healthRoutes from "./routes/healthRoutes.js";
import riasecRoutes from "./routes/riasecRoutes.js";
import studentRoutes from "./routes/studentRoutes.js";
import careerRoutes from "./routes/careerRoutes.js";
import recommendationRoutes from "./routes/recommendationRoutes.js";

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || config.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        const corsError = new Error(`CORS policy: Origin ${origin} is not allowed.`);
        corsError.statusCode = 403;
        return callback(corsError);
      },
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
      credentials: true
    })
  );

  app.use(express.json({ limit: "1mb" }));

  app.use("/api/health", healthRoutes);
  app.use("/api/auth", authRoutes);
  app.use("/api/students", studentRoutes);
  app.use("/api/academic", academicRoutes);
  app.use("/api/riasec", riasecRoutes);
  app.use("/api/careers", careerRoutes);
  app.use("/api/recommendations", recommendationRoutes);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}

const app = createApp();

export async function startServer() {
  await connectDB(config.mongodbUri);

  const server = app.listen(config.port, () => {
    console.log(`[server] Backend running on http://localhost:${config.port} (${config.nodeEnv})`);
  });

  const shutdown = async (signal) => {
    console.log(`[server] ${signal} received. Closing server and database connection...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  return server;
}

const isDirectExecution =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  startServer();
}

export default app;
