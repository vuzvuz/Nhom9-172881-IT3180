const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "../.env") });
const app = require("./app");
const pool = require("./config/database");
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
}

startServer();