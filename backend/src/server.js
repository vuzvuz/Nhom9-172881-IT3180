const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const app = require("./app");
const pool = require("./config/database");
const sessionStore = app.locals.sessionStore;
const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await pool.query("SELECT 1");
    console.log("MySQL connected successfully!");
  } catch (error) {
    console.error("Cannot connect to MySQL:", error.message);
    process.exit(1);
  }

  const server = app.listen(PORT);
  server.on("listening", () => {
    console.log(`Server running at http://localhost:${PORT}`);
  });
  server.on("error", (error) => {
    console.error("Không mở được server:", error.message);
    process.exit(1);
  });

  let isShuttingDown = false;

  async function shutdown() {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log("\nĐang tắt server...");
    server.close(async () => {
      try {
        await new Promise((resolve, reject) => {
          sessionStore.close((error) => {
            if (error) return reject(error);
            resolve();
          });
        });
        console.log("MySQL session store đã đóng.");
        await pool.end();
        console.log("MySQL connection pool đã đóng.");
        process.exit(0);
      } catch (error) {
        console.error("Lỗi khi tắt server:", error.message);
        process.exit(1);
      }
    });
  }
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

startServer();
