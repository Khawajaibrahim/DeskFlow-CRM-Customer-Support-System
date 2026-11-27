const path = require("path");
const fs = require("fs");
const express = require("express");
const helmet = require("helmet");
const bcrypt = require("bcryptjs");
const { initDatabase, all, get, run, createActivity } = require("./db");
const { createToken, requireAuth, allowRoles } = require("./security");

const app = express();
const PORT = Number(process.env.PORT || 5050);
const CLIENT_DIST = path.join(__dirname, "..", "client", "dist");

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));

const now = () => new Date().toISOString();
const clean = value => String(value ?? "").trim();
const validEmail = value => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const publicUser = user => ({
  id: user.id, name: user.name, email: user.email, role: user.role,
  active: Boolean(user.active), created_at: user.created_at
});

function apiError(res, status, message) {
  return res.status(status).json({ error: message });
}

function ticketQueryBase() {
  return `SELECT t.*, c.name AS customer_name, c.email AS customer_email,
    c.company AS customer_company, c.user_id AS customer_user_id,
    u.name AS assignee_name, creator.name AS creator_name
    FROM tickets t
    JOIN customers c ON c.id = t.customer_id
    LEFT JOIN users u ON u.id = t.assigned_to
    LEFT JOIN users creator ON creator.id = t.created_by`;
}

function ticketForUser(ticketId, user) {
  const ticket = get(`${ticketQueryBase()} WHERE t.id = ?`, [ticketId]);
  if (!ticket) return { error: "Ticket not found.", status: 404 };
  if (user.role === "customer" && Number(ticket.customer_user_id) !== Number(user.id)) {
    return { error: "You do not have access to this ticket.", status: 403 };
  }
  return { ticket };
}

app.get("/api/health", (req, res) => res.json({ status: "ok", app: "DeskFlow CRM", time: now() }));

app.post("/api/auth/login", async (req, res) => {
  const email = clean(req.body.email).toLowerCase();
  const password = String(req.body.password || "");
  if (!validEmail(email) || !password) return apiError(res, 400, "Enter a valid email address and password.");

  const user = get("SELECT * FROM users WHERE email = ? COLLATE NOCASE AND active = 1", [email]);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return apiError(res, 401, "Email or password is incorrect.");
  }
  const safe = publicUser(user);
  return res.json({ token: createToken(safe), user: safe });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
  const user = get("SELECT * FROM users WHERE id = ? AND active = 1", [req.user.id]);
  if (!user) return apiError(res, 401, "This account is no longer active.");
  return res.json({ user: publicUser(user) });
});

app.use("/api", (req, res, next) => {
  if (req.path.startsWith("/auth/login") || req.path.startsWith("/health")) return next();
  return requireAuth(req, res, next);
});

app.get("/api/dashboard/stats", (req, res) => {
  const user = req.user;
  const where = user.role === "customer" ? "WHERE c.user_id = ?" : "";
  const params = user.role === "customer" ? [user.id] : [];
  const base = `FROM tickets t JOIN customers c ON c.id = t.customer_id ${where}`;
  const tickets = get(`SELECT COUNT(*) AS total ${base}`, params).total;
  const open = get(`SELECT COUNT(*) AS total ${base} ${where ? "AND" : "WHERE"} t.status = 'Open'`, params).total;
  const inProgress = get(`SELECT COUNT(*) AS total ${base} ${where ? "AND" : "WHERE"} t.status = 'In Progress'`, params).total;
  const resolved = get(`SELECT COUNT(*) AS total ${base} ${where ? "AND" : "WHERE"} t.status = 'Resolved'`, params).total;
  const urgent = get(`SELECT COUNT(*) AS total ${base} ${where ? "AND" : "WHERE"} t.priority IN ('High','Urgent') AND t.status != 'Resolved'`, params).total;
  const customers = user.role === "customer" ? 1 : get("SELECT COUNT(*) AS total FROM customers").total;
  const team = user.role === "customer" ? 0 : get("SELECT COUNT(*) AS total FROM users WHERE role = 'agent' AND active = 1").total;
  const recent = all(`${ticketQueryBase()} ${where} ORDER BY t.updated_at DESC LIMIT 6`, params);
  return res.json({ stats: { tickets, open, inProgress, resolved, urgent, customers, team }, recent });
});

app.get("/api/tickets", (req, res) => {
  const { status = "", priority = "", search = "" } = req.query;
  const clauses = [];
  const params = [];
  if (req.user.role === "customer") {
    clauses.push("c.user_id = ?");
    params.push(req.user.id);
  }
  if (status && status !== "All") { clauses.push("t.status = ?"); params.push(status); }
  if (priority && priority !== "All") { clauses.push("t.priority = ?"); params.push(priority); }
  if (search) {
    clauses.push("(t.ticket_number LIKE ? OR t.subject LIKE ? OR c.name LIKE ?)");
    const term = `%${clean(search)}%`;
    params.push(term, term, term);
  }
  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const tickets = all(`${ticketQueryBase()} ${where} ORDER BY t.updated_at DESC LIMIT 200`, params);
  res.json({ tickets });
});

app.post("/api/tickets", (req, res) => {
  const subject = clean(req.body.subject);
  const description = clean(req.body.description);
  const category = clean(req.body.category) || "General";
  const priority = clean(req.body.priority) || "Normal";
  const allowedPriorities = ["Low", "Normal", "High", "Urgent"];
  const allowedCategories = ["Account", "Billing", "Orders", "Technical", "Product", "General"];
  if (subject.length < 4 || description.length < 10) return apiError(res, 400, "Subject must be at least 4 characters and description at least 10 characters.");
  if (!allowedPriorities.includes(priority) || !allowedCategories.includes(category)) return apiError(res, 400, "Choose a valid category and priority.");

  let customer;
  if (req.user.role === "customer") {
    customer = get("SELECT * FROM customers WHERE user_id = ?", [req.user.id]);
    if (!customer) return apiError(res, 400, "Your customer profile is not linked. Contact an administrator.");
  } else {
    customer = get("SELECT * FROM customers WHERE id = ?", [Number(req.body.customer_id)]);
    if (!customer) return apiError(res, 400, "Select a valid customer.");
  }

  let assignedTo = null;
  if (req.user.role === "agent") assignedTo = req.user.id;
  if (req.user.role === "admin" && req.body.assigned_to) {
    const agent = get("SELECT id FROM users WHERE id = ? AND role = 'agent' AND active = 1", [Number(req.body.assigned_to)]);
    if (agent) assignedTo = agent.id;
  }

  const createdAt = now();
  const insert = run(
    `INSERT INTO tickets (ticket_number, subject, description, status, priority, category, customer_id, created_by, assigned_to, created_at, updated_at)
     VALUES (?, ?, ?, 'Open', ?, ?, ?, ?, ?, ?, ?)`,
    ["PENDING", subject, description, priority, category, customer.id, req.user.id, assignedTo, createdAt, createdAt]
  );
  const ticketId = insert.lastID;
  const ticketNumber = `DF-${String(ticketId).padStart(5, "0")}`;
  run("UPDATE tickets SET ticket_number = ? WHERE id = ?", [ticketNumber, ticketId]);
  createActivity(ticketId, req.user.id, "Ticket created", `${ticketNumber} was created.`);
  const ticket = get(`${ticketQueryBase()} WHERE t.id = ?`, [ticketId]);
  res.status(201).json({ ticket });
});

app.get("/api/tickets/:id", (req, res) => {
  const result = ticketForUser(Number(req.params.id), req.user);
  if (result.error) return apiError(res, result.status, result.error);
  const comments = all(
    `SELECT cm.*, u.name AS author_name, u.role AS author_role
     FROM comments cm JOIN users u ON u.id = cm.user_id
     WHERE cm.ticket_id = ? ORDER BY cm.created_at ASC`, [req.params.id]
  );
  const activities = all(
    `SELECT a.*, u.name AS user_name FROM activities a
     JOIN users u ON u.id = a.user_id WHERE a.ticket_id = ?
     ORDER BY a.created_at DESC LIMIT 30`, [req.params.id]
  );
  res.json({ ticket: result.ticket, comments, activities });
});

app.patch("/api/tickets/:id", allowRoles("admin", "agent"), (req, res) => {
  const result = ticketForUser(Number(req.params.id), req.user);
  if (result.error) return apiError(res, result.status, result.error);
  const ticket = result.ticket;
  const status = req.body.status !== undefined ? clean(req.body.status) : ticket.status;
  const priority = req.body.priority !== undefined ? clean(req.body.priority) : ticket.priority;
  const allowedStatuses = ["Open", "In Progress", "Waiting on Customer", "Resolved", "Closed"];
  const allowedPriorities = ["Low", "Normal", "High", "Urgent"];
  if (!allowedStatuses.includes(status) || !allowedPriorities.includes(priority)) return apiError(res, 400, "Choose a valid status and priority.");

  let assignedTo = ticket.assigned_to;
  if (req.body.assigned_to !== undefined && req.user.role === "admin") {
    if (req.body.assigned_to === "" || req.body.assigned_to === null) assignedTo = null;
    else {
      const agent = get("SELECT id FROM users WHERE id = ? AND role = 'agent' AND active = 1", [Number(req.body.assigned_to)]);
      if (!agent) return apiError(res, 400, "Choose a valid active team member.");
      assignedTo = agent.id;
    }
  }
  const updates = [];
  const details = [];
  if (status !== ticket.status) { updates.push(status); details.push(`Status changed from ${ticket.status} to ${status}.`); }
  if (priority !== ticket.priority) { updates.push(priority); details.push(`Priority changed from ${ticket.priority} to ${priority}.`); }
  if (Number(assignedTo || 0) !== Number(ticket.assigned_to || 0)) {
    details.push(assignedTo ? "Ticket assignment was updated." : "Ticket was unassigned.");
  }
  run("UPDATE tickets SET status = ?, priority = ?, assigned_to = ?, updated_at = ? WHERE id = ?",
    [status, priority, assignedTo, now(), ticket.id]);
  if (details.length) createActivity(ticket.id, req.user.id, "Ticket updated", details.join(" "));
  const updated = get(`${ticketQueryBase()} WHERE t.id = ?`, [ticket.id]);
  res.json({ ticket: updated });
});

app.post("/api/tickets/:id/comments", (req, res) => {
  const result = ticketForUser(Number(req.params.id), req.user);
  if (result.error) return apiError(res, result.status, result.error);
  const body = clean(req.body.body);
  if (body.length < 2 || body.length > 2000) return apiError(res, 400, "Comment must contain 2 to 2,000 characters.");
  run("INSERT INTO comments (ticket_id, user_id, body, created_at) VALUES (?, ?, ?, ?)",
    [result.ticket.id, req.user.id, body, now()]);
  createActivity(result.ticket.id, req.user.id, "Comment added", `${req.user.name} added a comment.`);
  run("UPDATE tickets SET updated_at = ? WHERE id = ?", [now(), result.ticket.id]);
  const comment = get(
    `SELECT cm.*, u.name AS author_name, u.role AS author_role FROM comments cm
     JOIN users u ON u.id = cm.user_id WHERE cm.id = (SELECT last_insert_rowid())`
  );
  res.status(201).json({ comment });
});

app.get("/api/customers", allowRoles("admin", "agent"), (req, res) => {
  const customers = all(
    `SELECT c.*, COUNT(t.id) AS ticket_count FROM customers c
     LEFT JOIN tickets t ON t.customer_id = c.id
     GROUP BY c.id ORDER BY c.created_at DESC`
  );
  res.json({ customers });
});

app.post("/api/customers", allowRoles("admin", "agent"), (req, res) => {
  const name = clean(req.body.name);
  const email = clean(req.body.email).toLowerCase();
  if (name.length < 2 || !validEmail(email)) return apiError(res, 400, "Enter a customer name and valid email address.");
  const created = run(
    "INSERT INTO customers (name, email, phone, company, status, user_id, created_by, created_at) VALUES (?, ?, ?, ?, 'Active', NULL, ?, ?)",
    [name, email, clean(req.body.phone), clean(req.body.company), req.user.id, now()]
  );
  res.status(201).json({ customer: get("SELECT * FROM customers WHERE id = ?", [created.lastID]) });
});

app.put("/api/customers/:id", allowRoles("admin", "agent"), (req, res) => {
  const customer = get("SELECT * FROM customers WHERE id = ?", [Number(req.params.id)]);
  if (!customer) return apiError(res, 404, "Customer not found.");
  const name = clean(req.body.name);
  const email = clean(req.body.email).toLowerCase();
  const status = clean(req.body.status) || customer.status;
  if (name.length < 2 || !validEmail(email) || !["Active", "Inactive"].includes(status)) return apiError(res, 400, "Check the customer details and try again.");
  run("UPDATE customers SET name = ?, email = ?, phone = ?, company = ?, status = ? WHERE id = ?",
    [name, email, clean(req.body.phone), clean(req.body.company), status, customer.id]);
  res.json({ customer: get("SELECT * FROM customers WHERE id = ?", [customer.id]) });
});

app.delete("/api/customers/:id", allowRoles("admin"), (req, res) => {
  const customer = get("SELECT * FROM customers WHERE id = ?", [Number(req.params.id)]);
  if (!customer) return apiError(res, 404, "Customer not found.");
  const linked = get("SELECT COUNT(*) AS count FROM tickets WHERE customer_id = ?", [customer.id]).count;
  if (linked > 0) return apiError(res, 409, "This customer has tickets linked to their record. Keep the record to preserve ticket history.");
  run("DELETE FROM customers WHERE id = ?", [customer.id]);
  res.json({ success: true });
});

app.get("/api/users", allowRoles("admin"), (req, res) => {
  const users = all("SELECT id, name, email, role, active, created_at FROM users ORDER BY created_at DESC");
  res.json({ users: users.map(publicUser) });
});

app.post("/api/users", allowRoles("admin"), async (req, res) => {
  const name = clean(req.body.name);
  const email = clean(req.body.email).toLowerCase();
  const password = String(req.body.password || "");
  const role = clean(req.body.role);
  if (name.length < 2 || !validEmail(email) || password.length < 8 || !["agent", "customer"].includes(role)) {
    return apiError(res, 400, "Enter a name, valid email, password of at least 8 characters and a valid role.");
  }
  if (get("SELECT id FROM users WHERE email = ? COLLATE NOCASE", [email])) return apiError(res, 409, "An account with this email already exists.");
  const passwordHash = await bcrypt.hash(password, 10);
  const created = run("INSERT INTO users (name, email, password_hash, role, active, created_at) VALUES (?, ?, ?, ?, 1, ?)",
    [name, email, passwordHash, role, now()]);
  if (role === "customer") {
    run("INSERT INTO customers (name, email, phone, company, status, user_id, created_by, created_at) VALUES (?, ?, ?, ?, 'Active', ?, ?, ?)",
      [name, email, clean(req.body.phone), clean(req.body.company), created.lastID, req.user.id, now()]);
  }
  res.status(201).json({ user: publicUser(get("SELECT * FROM users WHERE id = ?", [created.lastID])) });
});

app.get("/api/reports", allowRoles("admin", "agent"), (req, res) => {
  const byStatus = all("SELECT status AS label, COUNT(*) AS count FROM tickets GROUP BY status ORDER BY count DESC");
  const byCategory = all("SELECT category AS label, COUNT(*) AS count FROM tickets GROUP BY category ORDER BY count DESC");
  const byPriority = all("SELECT priority AS label, COUNT(*) AS count FROM tickets GROUP BY priority ORDER BY count DESC");
  const workload = all(
    `SELECT u.id, u.name, COUNT(t.id) AS count FROM users u
     LEFT JOIN tickets t ON t.assigned_to = u.id AND t.status NOT IN ('Resolved','Closed')
     WHERE u.role = 'agent' AND u.active = 1 GROUP BY u.id ORDER BY count DESC`
  );
  res.json({ byStatus, byCategory, byPriority, workload });
});

app.use("/api", (req, res) => apiError(res, 404, "API route not found."));

if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get("*", (req, res) => res.sendFile(path.join(CLIENT_DIST, "index.html")));
} else {
  app.get("/", (req, res) => res.type("text").send("DeskFlow CRM API is running. Run npm run build to build the React client."));
}

initDatabase().then(() => {
  app.listen(PORT, "127.0.0.1", () => {
    console.log("");
    console.log("  DeskFlow CRM is ready.");
    console.log(`  Local URL: http://localhost:${PORT}`);
    console.log("  Database:  data/deskflow-crm.sqlite");
    console.log("");
  });
}).catch(error => {
  console.error("Could not initialise DeskFlow CRM database:", error);
  process.exit(1);
});