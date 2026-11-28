import express from "express";
import cookieParser from "cookie-parser";
import cors from "cors";

import { env } from "./config/env.js";
import { loadUser } from "./middleware/auth.js";
import { sameOriginGuard } from "./middleware/originCheck.js";

import authRoutes from "./routes/auth.js";
import logsRoutes from "./routes/logs.js";
import projectsRoutes from "./routes/projects.js";
import adminRoutes from "./routes/admin.js";
import preferencesRoutes from "./routes/preferences.js";
import usersRoutes from "./routes/users.js";
import rolesRoutes from "./routes/roles.js";
import profileRoutes from "./routes/profile.js";
import postsRoutes from "./routes/posts.js";
import publicRoutes from "./routes/public.js";
import jobsRoutes from "./routes/jobs.js";
import applicationsRoutes from "./routes/applications.js";
import servicePagesRoutes from "./routes/servicePages.js";
import redirectsRoutes from "./routes/redirects.js";
import {
  authorsRouter,
  ctasRouter,
  categoriesRouter,
} from "./routes/library.js";

export function createApp() {
  const app = express();

  app.set("trust proxy", 1);

  app.use(
    cors({
      origin: env.clientOrigins,
      credentials: true,
    }),
  );

  // Post and service page bodies are whole documents; everything else stays small.
  app.use("/api/posts", express.json({ limit: "2mb" }));
  app.use("/api/service-pages", express.json({ limit: "1mb" }));
  // An application carries its résumé (up to 5 MB) as base64.
  app.use("/api/public/applications", express.json({ limit: "8mb" }));
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.use(loadUser);
  app.use(sameOriginGuard);

  app.get("/health", (_req, res) => res.json({ ok: true }));

  app.use("/api/auth", authRoutes);
  app.use("/api/logs", logsRoutes);
  app.use("/api/projects", projectsRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/preferences", preferencesRoutes);
  app.use("/api/users", usersRoutes);
  app.use("/api/roles", rolesRoutes);
  app.use("/api/profile", profileRoutes);
  app.use("/api/posts", postsRoutes);
  app.use("/api/authors", authorsRouter);
  app.use("/api/ctas", ctasRouter);
  app.use("/api/categories", categoriesRouter);
  app.use("/api/jobs", jobsRoutes);
  app.use("/api/applications", applicationsRoutes);
  app.use("/api/service-pages", servicePagesRoutes);
  app.use("/api/redirects", redirectsRoutes);
  app.use("/api/public", publicRoutes);

  app.use((_req, res) => res.status(404).json({ error: "not_found" }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    console.error("[unhandled]", err);
    res.status(500).json({ error: "server_error" });
  });

  return app;
}
