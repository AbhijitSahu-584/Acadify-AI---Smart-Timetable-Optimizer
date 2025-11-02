// Global handlers to surface uncaught errors during local development
process.on("uncaughtException", (err) => {
  console.error("uncaughtException:", err && err.stack ? err.stack : err);
});
process.on("unhandledRejection", (reason, promise) => {
  console.error("unhandledRejection at:", promise, "reason:", reason);
});

const app = require("./server");
const PORT = process.env.PORT || 8000;

// In development mode, start a local server
if (process.env.NODE_ENV === "development") {
  const server = app.listen(PORT, () => {
    console.log(`Development server running on port ${PORT}`);
  });

  server.on("error", (error) => {
    console.error("Server error:", error);
    if (error.code === "EADDRINUSE") {
      console.error(`Port ${PORT} is already in use`);
    }
  });
}

// For Vercel deployment - export the app
module.exports = app;
