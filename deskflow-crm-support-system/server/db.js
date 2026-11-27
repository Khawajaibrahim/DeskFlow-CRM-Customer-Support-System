const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");
const initSqlJs = require("sql.js");

const dataDir = path.join(__dirname, "..", "data");
const dbFile = path.join(dataDir, "deskflow-crm.sqlite");

let db;

function persist() {
  if (!db) return;
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(dbFile, Buffer.from(db.export()));
}

function all(sql, params = []) {
  const statement = db.prepare(sql);
  statement.bind(params);
  const rows = [];
  while (statement.step()) rows.push(statement.getAsObject());
  statement.free();
  return rows;
}

function get(sql, params = []) {
  return all(sql, params)[0] || null;
}

function run(sql, params = []) {
  db.run(sql, params);
  const result = {
    changes: db.getRowsModified(),
    lastID: get("SELECT last_insert_rowid() AS id")?.id || null
  };
  persist();
  return result;
}

function createActivity(ticketId, userId, action, details) {
  db.run(
    "INSERT INTO activities (ticket_id, user_id, action, details, created_at) VALUES (?, ?, ?, ?, ?)",
    [ticketId, userId, action, details || "", new Date().toISOString()]
  );
  persist();
}

async function seedDatabase() {
  const userCount = get("SELECT COUNT(*) AS count FROM users").count;
  if (userCount > 0) return;

  const now = new Date().toISOString();
  const accounts = [
    { name: "DESKFLOW Administrator", email: "admin@deskflow.demo", password: "Admin123!", role: "admin" },
    { name: "Alex Morgan", email: "agent@deskflow.demo", password: "Agent123!", role: "agent" },
    { name: "Jamie Taylor", email: "customer@deskflow.demo", password: "Customer123!", role: "customer" }
  ];

  const userIds = {};
  for (const account of accounts) {
    const passwordHash = await bcrypt.hash(account.password, 10);
    db.run(
      "INSERT INTO users (name, email, password_hash, role, active, created_at) VALUES (?, ?, ?, ?, 1, ?)",
      [account.name, account.email, passwordHash, account.role, now]
    );
    userIds[account.role] = get("SELECT last_insert_rowid() AS id").id;
  }

  db.run(
    "INSERT INTO customers (name, email, phone, company, status, user_id, created_at) VALUES (?, ?, ?, ?, 'Active', ?, ?)",
    ["Jamie Taylor", "customer@deskflow.demo", "+44 7700 900123", "Taylor Studio", userIds.customer, now]
  );
  const jamieId = get("SELECT last_insert_rowid() AS id").id;

  db.run(
    "INSERT INTO customers (name, email, phone, company, status, user_id, created_at) VALUES (?, ?, ?, ?, 'Active', NULL, ?)",
    ["Priya Shah", "priya@example.demo", "+44 7700 900456", "Shah & Co.", now]
  );
  const priyaId = get("SELECT last_insert_rowid() AS id").id;

  db.run(
    "INSERT INTO customers (name, email, phone, company, status, user_id, created_at) VALUES (?, ?, ?, ?, 'Active', NULL, ?)",
    ["Oliver Bennett", "oliver@example.demo", "+44 7700 900789", "Bennett Creative", now]
  );
  const oliverId = get("SELECT last_insert_rowid() AS id").id;

  const sampleTickets = [
    {
      number: "DF-00101", subject: "Unable to update billing details",
      description: "The billing address form saves, but the confirmation message does not appear. Please can you check this?",
      status: "In Progress", priority: "High", category: "Billing", customerId: jamieId, assignedTo: userIds.agent
    },
    {
      number: "DF-00102", subject: "Question about order confirmation",
      description: "I placed an order earlier today and would like to confirm that the order has been received.",
      status: "Open", priority: "Normal", category: "Orders", customerId: priyaId, assignedTo: userIds.agent
    },
    {
      number: "DF-00103", subject: "Cannot access my account",
      description: "I am receiving an error when I try to sign in from my laptop.",
      status: "Resolved", priority: "Urgent", category: "Account", customerId: oliverId, assignedTo: userIds.agent
    }
  ];

  for (const ticket of sampleTickets) {
    db.run(
      `INSERT INTO tickets
       (ticket_number, subject, description, status, priority, category, customer_id, created_by, assigned_to, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [ticket.number, ticket.subject, ticket.description, ticket.status, ticket.priority, ticket.category,
        ticket.customerId, userIds.admin, ticket.assignedTo, now, now]
    );
    const ticketId = get("SELECT last_insert_rowid() AS id").id;
    createActivity(ticketId, userIds.admin, "Ticket created", `Ticket ${ticket.number} was created.`);
    db.run(
      "INSERT INTO comments (ticket_id, user_id, body, created_at) VALUES (?, ?, ?, ?)",
      [ticketId, userIds.agent, "Thanks for contacting DeskFlow Support. I am reviewing this request and will update you shortly.", now]
    );
  }

  persist();
}

async function initDatabase() {
  fs.mkdirSync(dataDir, { recursive: true });
  const wasmPath = path.join(path.dirname(require.resolve("sql.js")), "sql-wasm.wasm");
  const SQL = await initSqlJs({ locateFile: () => wasmPath });

  if (fs.existsSync(dbFile)) {
    db = new SQL.Database(new Uint8Array(fs.readFileSync(dbFile)));
  } else {
    db = new SQL.Database();
  }

  db.run("PRAGMA foreign_keys = ON");
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'agent', 'customer')),
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT DEFAULT '',
      company TEXT DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Active',
      user_id INTEGER UNIQUE,
      created_by INTEGER,
      created_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY(created_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_number TEXT NOT NULL UNIQUE,
      subject TEXT NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      priority TEXT NOT NULL DEFAULT 'Normal',
      category TEXT NOT NULL DEFAULT 'General',
      customer_id INTEGER NOT NULL,
      created_by INTEGER NOT NULL,
      assigned_to INTEGER,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY(customer_id) REFERENCES customers(id),
      FOREIGN KEY(created_by) REFERENCES users(id),
      FOREIGN KEY(assigned_to) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      body TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS activities (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      details TEXT DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY(ticket_id) REFERENCES tickets(id) ON DELETE CASCADE,
      FOREIGN KEY(user_id) REFERENCES users(id)
    );
  `);
  persist();
  await seedDatabase();
}

module.exports = { initDatabase, all, get, run, persist, createActivity };