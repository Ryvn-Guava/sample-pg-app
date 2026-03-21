const http = require("http");
const { Pool } = require("pg");

const pool = new Pool({
  host: process.env.DB_HOST,
  port: parseInt(process.env.DB_PORT || "5432"),
  user: process.env.DB_USER || "postgres",
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || "appdb",
  ssl: { rejectUnauthorized: false },
});

const server = http.createServer(async (req, res) => {
  if (req.url === "/health") {
    try {
      const result = await pool.query("SELECT NOW() as time, current_database() as db");
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok", ...result.rows[0] }));
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "error", message: err.message }));
    }
  } else {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ app: "sample-pg-app", endpoints: ["/health"] }));
  }
});

const port = process.env.PORT || 8080;
server.listen(port, () => console.log(`Listening on :${port}`));
