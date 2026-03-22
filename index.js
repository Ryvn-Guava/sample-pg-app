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

async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS posts (
      id SERIAL PRIMARY KEY,
      author VARCHAR(100) NOT NULL,
      title VARCHAR(200) NOT NULL,
      body TEXT NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )
  `);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderPage(posts) {
  const cards = posts
    .map(
      (p) => `
      <article>
        <h2>${esc(p.title)}</h2>
        <p class="meta">by <strong>${esc(p.author)}</strong> &middot; ${new Date(p.created_at).toLocaleString()}</p>
        <p>${esc(p.body)}</p>
      </article>`
    )
    .join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Bulletin Board</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: system-ui, sans-serif; background: #f5f5f5; color: #222; padding: 2rem; max-width: 720px; margin: 0 auto; }
    h1 { margin-bottom: 1.5rem; }
    form { background: #fff; padding: 1.5rem; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,.1); margin-bottom: 2rem; display: flex; flex-direction: column; gap: .75rem; }
    input, textarea { padding: .5rem; border: 1px solid #ccc; border-radius: 4px; font: inherit; }
    textarea { min-height: 80px; resize: vertical; }
    button { padding: .6rem 1.2rem; background: #2563eb; color: #fff; border: none; border-radius: 4px; cursor: pointer; font: inherit; align-self: flex-start; }
    button:hover { background: #1d4ed8; }
    article { background: #fff; padding: 1.25rem; border-radius: 8px; box-shadow: 0 1px 3px rgba(0,0,0,.1); margin-bottom: 1rem; }
    article h2 { font-size: 1.15rem; margin-bottom: .25rem; }
    .meta { font-size: .85rem; color: #666; margin-bottom: .5rem; }
    .empty { color: #888; font-style: italic; }
  </style>
</head>
<body>
  <h1>Bulletin Board</h1>
  <form method="POST" action="/posts">
    <input name="author" placeholder="Your name" required>
    <input name="title" placeholder="Title" required>
    <textarea name="body" placeholder="What's on your mind?" required></textarea>
    <button type="submit">Post</button>
  </form>
  ${cards.length ? cards : '<p class="empty">No posts yet. Be the first!</p>'}
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.url === "/health") {
      const result = await pool.query("SELECT NOW() as time, current_database() as db");
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ status: "ok", ...result.rows[0] }));
    }

    if (req.url === "/" && req.method === "GET") {
      const { rows } = await pool.query("SELECT * FROM posts ORDER BY created_at DESC LIMIT 50");
      res.writeHead(200, { "Content-Type": "text/html" });
      return res.end(renderPage(rows));
    }

    if (req.url === "/posts" && req.method === "POST") {
      const raw = await parseBody(req);
      const contentType = req.headers["content-type"] || "";
      let data;
      if (contentType.includes("application/json")) {
        data = JSON.parse(raw);
      } else {
        const params = new URLSearchParams(raw);
        data = Object.fromEntries(params.entries());
      }

      const { author, title, body } = data;
      if (!author || !title || !body) {
        res.writeHead(400, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ error: "author, title, and body are required" }));
      }

      await pool.query("INSERT INTO posts (author, title, body) VALUES ($1, $2, $3)", [author, title, body]);

      if (contentType.includes("application/json")) {
        res.writeHead(201, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({ ok: true }));
      }
      res.writeHead(303, { Location: "/" });
      return res.end();
    }

    if (req.url === "/posts" && req.method === "GET") {
      const { rows } = await pool.query("SELECT * FROM posts ORDER BY created_at DESC LIMIT 50");
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify(rows));
    }

    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  } catch (err) {
    console.error(err);
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: err.message }));
  }
});

const port = process.env.PORT || 8080;
initDb()
  .then(() => server.listen(port, () => console.log(`Bulletin board listening on :${port}`)))
  .catch((err) => {
    console.error("Failed to initialize database:", err);
    process.exit(1);
  });
