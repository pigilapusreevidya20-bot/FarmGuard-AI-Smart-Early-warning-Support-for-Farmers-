// FarmerCare server: no npm packages needed. Run: node server.js
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const PORT = process.env.PORT || 3000, DBF = process.env.DB_FILE || path.join(__dirname, "db.json"), PUB = path.join(__dirname, "public");
let db = { users: {}, data: {}, sessions: {} };
try { db = Object.assign(db, JSON.parse(fs.readFileSync(DBF, "utf8"))); } catch {}
const persist = () => fs.writeFileSync(DBF, JSON.stringify(db));
const hash = (pin, salt) => crypto.scryptSync(pin, salt, 32).toString("hex");
const fails = {};
const locked = p => fails[p] && fails[p].until > Date.now();
const bad = p => { const f = fails[p] = fails[p] || { n: 0, until: 0 }; if (++f.n >= 5) { f.until = Date.now() + 15 * 60000; f.n = 0; } };
const send = (res, code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
const body = req => new Promise((ok, no) => { let b = "", n = 0; req.on("data", c => { n += c.length; if (n > 8e6) { no(new Error("big")); req.destroy(); } else b += c; }); req.on("end", () => { try { ok(JSON.parse(b || "{}")); } catch { ok({}); } }); });
const session = phone => { const t = crypto.randomBytes(24).toString("hex"); db.sessions[t] = phone; persist(); return t; };
const MIME = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".ico": "image/x-icon" };

http.createServer(async (req, res) => {
  try {
    const url = req.url.split("?")[0];
    if (url === "/api/ping") return send(res, 200, { app: "farmercare" });
    if (url === "/api/data") {
      const phone = db.sessions[(req.headers.authorization || "").replace("Bearer ", "")];
      if (!phone) return send(res, 401, { error: "Please login again." });
      if (req.method === "PUT") { db.data[phone] = await body(req); persist(); return send(res, 200, { ok: true }); }
      return send(res, 200, { data: db.data[phone] || null });
    }
    if (url.startsWith("/api/")) {
      if (req.method !== "POST") return send(res, 405, {});
      const { phone = "", pin = "", name = "" } = await body(req);
      if (!/^\d{10}$/.test(phone)) return send(res, 400, { error: "Enter a 10-digit mobile number." });
      if (!/^\d{4}$/.test(pin)) return send(res, 400, { error: "PIN must be 4 digits." });
      if (locked(phone)) return send(res, 429, { error: "Too many wrong tries. Try again after 15 minutes." });
      const u = db.users[phone];
      if (url === "/api/register") {
        if (u) return send(res, 409, { error: "This number is already registered. Login instead." });
        if (!name.trim()) return send(res, 400, { error: "Enter your full name." });
        const salt = crypto.randomBytes(8).toString("hex");
        db.users[phone] = { name: name.trim().slice(0, 60), salt, h: hash(pin, salt) };
        return send(res, 200, { token: session(phone), name: db.users[phone].name, data: null });
      }
      if (url === "/api/login") {
        if (!u || hash(pin, u.salt) !== u.h) { bad(phone); return send(res, 401, { error: "Wrong mobile number or PIN." }); }
        return send(res, 200, { token: session(phone), name: u.name, data: db.data[phone] || null });
      }
      if (url === "/api/reset") {
        if (!u || u.name.toLowerCase() !== name.trim().toLowerCase()) { bad(phone); return send(res, 401, { error: "Name and mobile number do not match." }); }
        u.salt = crypto.randomBytes(8).toString("hex"); u.h = hash(pin, u.salt);
        return send(res, 200, { token: session(phone), name: u.name, data: db.data[phone] || null });
      }
      return send(res, 404, {});
    }
    let f = path.join(PUB, url === "/" ? "index.html" : url);
    if (!f.startsWith(PUB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(PUB, "index.html");
    res.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" });
    fs.createReadStream(f).pipe(res);
  } catch (e) { send(res, 500, { error: "Server error" }); }
}).listen(PORT, () => console.log("FarmerCare running on http://localhost:" + PORT));
