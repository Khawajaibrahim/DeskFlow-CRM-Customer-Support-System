import React, { useCallback, useEffect, useMemo, useState } from "react";
import { api, clearToken, getToken, setToken } from "./api";

const NAV = [
  { id: "dashboard", label: "Overview", icon: "▦" },
  { id: "tickets", label: "Support tickets", icon: "▤" },
  { id: "customers", label: "Customers", icon: "♙", roles: ["admin", "agent"] },
  { id: "team", label: "Team members", icon: "♧", roles: ["admin"] },
  { id: "reports", label: "Reports", icon: "▥", roles: ["admin", "agent"] }
];

const statusClass = value => String(value || "").toLowerCase().replaceAll(" ", "-");
const dateLabel = value => value ? new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";
const timeLabel = value => value ? new Date(value).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
const initials = name => String(name || "D").split(" ").map(part => part[0]).slice(0, 2).join("").toUpperCase();

function Toast({ message, type = "success", onClose }) {
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [message, onClose]);
  if (!message) return null;
  return <div className={`toast toast-${type}`}><span>{type === "error" ? "!" : "✓"}</span>{message}</div>;
}

function Modal({ title, subtitle, onClose, children, wide = false }) {
  useEffect(() => {
    const handler = event => event.key === "Escape" && onClose();
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);
  return <div className="modal-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}>
    <section className={`modal-card ${wide ? "modal-wide" : ""}`} role="dialog" aria-modal="true">
      <button className="modal-x" onClick={onClose} aria-label="Close">×</button>
      {subtitle && <div className="eyebrow">{subtitle}</div>}
      <h2>{title}</h2>
      {children}
    </section>
  </div>;
}

function Login({ onLogin }) {
  const [email, setEmail] = useState("admin@deskflow.demo");
  const [password, setPassword] = useState("Admin123!");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError("");
    try { await onLogin(email, password); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  const demos = [
    ["Admin", "admin@deskflow.demo", "Admin123!"],
    ["Support agent", "agent@deskflow.demo", "Agent123!"],
    ["Customer", "customer@deskflow.demo", "Customer123!"]
  ];

  return <main className="login-page">
    <div className="login-visual">
      <div className="login-visual-top"><div className="brand brand-light"><span className="brand-symbol">D</span>DESKFLOW<span className="brand-muted">CRM</span></div><span className="visual-label">CUSTOMER EXPERIENCE / 01</span></div>
      <div className="login-message"><div className="visual-kicker"><span></span> A CALMER WAY TO SUPPORT</div><h1>Every conversation<br />has a <em>better next step.</em></h1><p>Bring customer details, support requests and team activity together in one thoughtful workspace.</p></div>
      <div className="login-visual-bottom"><div className="visual-orbit"><span>✳</span></div><div><strong>People first. Process clear.</strong><small>Customer support, thoughtfully organised.</small></div><span className="visual-version">DESKFLOW / 2026</span></div>
    </div>
    <div className="login-panel">
      <div className="login-form-wrap">
        <div className="mobile-brand brand"><span className="brand-symbol">D</span>DESKFLOW<span className="brand-muted">CRM</span></div>
        <div className="eyebrow">WELCOME BACK</div>
        <h2>Sign in to your<br /><em>workspace.</em></h2>
        <p className="login-intro">Use one of the demo accounts to explore the customer, agent and admin experiences.</p>
        <form onSubmit={submit} className="login-form">
          <label>Email address<input type="email" value={email} onChange={event => setEmail(event.target.value)} placeholder="name@company.com" required /></label>
          <label>Password<input type="password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Enter your password" required /></label>
          {error && <div className="form-error">{error}</div>}
          <button className="btn btn-primary btn-block" disabled={busy}>{busy ? "Signing in..." : "Sign in to DESKFLOW"} <span>→</span></button>
        </form>
        <div className="demo-accounts"><div className="demo-heading"><span>DEMO ACCESS</span><span>CLICK TO FILL</span></div>
          {demos.map(([label, userEmail, userPassword]) => <button className="demo-account" key={label} onClick={() => { setEmail(userEmail); setPassword(userPassword); setError(""); }}><span className="demo-avatar">{initials(label)}</span><span><strong>{label}</strong><small>{userEmail}</small></span><b>↗</b></button>)}
        </div>
        <p className="login-footnote">Portfolio demonstration · Local database · No external account required</p>
      </div>
    </div>
  </main>;
}

function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState("dashboard");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState({ message: "", type: "success" });
  const [refreshKey, setRefreshKey] = useState(0);
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [modal, setModal] = useState("");
  const [globalSearch, setGlobalSearch] = useState("");

  useEffect(() => {
    const navigate = event => setPage(event.detail || "dashboard");
    window.addEventListener("deskflow:navigate", navigate);
    return () => window.removeEventListener("deskflow:navigate", navigate);
  }, []);

  const notify = useCallback((message, type = "success") => setToast({ message, type }), []);
  const refresh = useCallback(() => setRefreshKey(value => value + 1), []);

  useEffect(() => {
    const token = getToken();
    if (!token) { setLoading(false); return; }
    api("/auth/me").then(data => setUser(data.user)).catch(() => { clearToken(); setUser(null); }).finally(() => setLoading(false));
  }, []);

  async function handleLogin(email, password) {
    const data = await api("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
    setToken(data.token);
    setUser(data.user);
    setPage("dashboard");
  }

  function logout() {
    clearToken(); setUser(null); setPage("dashboard"); setSelectedTicket(null);
    notify("You have signed out.");
  }

  const navItems = NAV.filter(item => !item.roles || item.roles.includes(user?.role));
  const pageTitle = navItems.find(item => item.id === page)?.label || "Overview";

  if (loading) return <div className="loading-screen"><div className="loading-mark">D</div><span>Preparing your workspace...</span></div>;
  if (!user) return <><Login onLogin={handleLogin} /><Toast message={toast.message} type={toast.type} onClose={() => setToast({ message: "", type: "success" })} /></>;

  return <div className="app-shell">
    <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
      <div className="sidebar-brand"><div className="brand"><span className="brand-symbol">D</span>DESKFLOW<span className="brand-muted">CRM</span></div><button className="sidebar-close" onClick={() => setSidebarOpen(false)}>×</button></div>
      <div className="workspace-switch"><div className="workspace-avatar">D</div><span><strong>DeskFlow Workspace</strong><small>Support operations</small></span><b>⌄</b></div>
      <div className="side-label">WORKSPACE</div>
      <nav className="side-nav">
        {navItems.map(item => <button key={item.id} className={`nav-item ${page === item.id ? "active" : ""}`} onClick={() => { setPage(item.id); setSidebarOpen(false); }}><span className="nav-icon">{item.icon}</span>{item.label}{item.id === "tickets" && <span className="nav-arrow">↗</span>}</button>)}
      </nav>
      <div className="sidebar-bottom"><div className="help-card"><span className="help-star">✳</span><strong>Need a hand?</strong><p>Keep every customer conversation moving.</p><button onClick={() => { setPage("tickets"); setModal("ticket"); }}>Create a ticket ↗</button></div><div className="sidebar-user"><div className="user-avatar">{initials(user.name)}</div><span><strong>{user.name}</strong><small>{user.role === "admin" ? "Administrator" : user.role === "agent" ? "Support agent" : "Customer"}</small></span><button onClick={logout} title="Sign out">↗</button></div></div>
    </aside>
    {sidebarOpen && <button className="mobile-scrim" onClick={() => setSidebarOpen(false)} aria-label="Close menu" />}
    <main className="main-area">
      <header className="topbar">
        <div className="topbar-left"><button className="mobile-menu" onClick={() => setSidebarOpen(true)}>☰</button><div className="breadcrumb">Workspace <span>/</span> <strong>{pageTitle}</strong></div></div>
        <div className="topbar-right"><div className="top-date"><span className="online-dot"></span> Workspace active</div><div className="top-divider"></div><button className="top-user" onClick={logout}><span className="user-avatar small-avatar">{initials(user.name)}</span><span>{user.name.split(" ")[0]}</span><b>⌄</b></button></div>
      </header>
      <div className="page-content">
        {page === "dashboard" && <Dashboard user={user} onOpenTicket={setSelectedTicket} onCreateTicket={() => setModal("ticket")} refreshKey={refreshKey} />}
        {page === "tickets" && <Tickets user={user} onOpenTicket={setSelectedTicket} onCreateTicket={() => setModal("ticket")} refreshKey={refreshKey} globalSearch={globalSearch} />}
        {page === "customers" && <Customers onNotify={notify} refreshKey={refreshKey} />}
        {page === "team" && <Team onNotify={notify} refreshKey={refreshKey} />}
        {page === "reports" && <Reports refreshKey={refreshKey} />}
      </div>
      <footer className="app-footer"><span>© 2026 DeskFlow CRM · Portfolio demonstration</span><span>Customer support, thoughtfully organised <b>✳</b></span></footer>
    </main>
    {selectedTicket && <TicketDetail ticket={selectedTicket} user={user} onClose={() => setSelectedTicket(null)} onNotify={notify} onRefresh={refresh} />}
    {modal === "ticket" && <TicketForm user={user} onClose={() => setModal("")} onNotify={notify} onCreated={ticket => { setModal(""); refresh(); setSelectedTicket(ticket); }} />}
    <Toast message={toast.message} type={toast.type} onClose={() => setToast({ message: "", type: "success" })} />
  </div>;
}

function Dashboard({ user, onOpenTicket, onCreateTicket, refreshKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api("/dashboard/stats").then(setData).catch(err => setError(err.message)); }, [refreshKey]);
  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingBlock />;
  const { stats, recent } = data;
  const cards = [
    { label: "Total tickets", value: stats.tickets, note: "Across your workspace", icon: "▤", tone: "sage" },
    { label: "Open tickets", value: stats.open, note: "Waiting for a response", icon: "◷", tone: "sand" },
    { label: "In progress", value: stats.inProgress, note: "Currently being handled", icon: "↗", tone: "blue" },
    { label: user.role === "customer" ? "Resolved" : "High priority", value: user.role === "customer" ? stats.resolved : stats.urgent, note: user.role === "customer" ? "Successfully resolved" : "Needs closer attention", icon: "✳", tone: "rose" }
  ];
  return <div className="content-stack">
    <section className="welcome-row"><div><div className="eyebrow">YOUR SUPPORT OVERVIEW / {new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric" }).toUpperCase()}</div><h1>Good {new Date().getHours() < 12 ? "morning" : new Date().getHours() < 18 ? "afternoon" : "evening"}, <em>{user.name.split(" ")[0]}.</em></h1><p>{user.role === "customer" ? "Here is an overview of your support requests and recent updates." : "A clear view of your customer conversations and what needs attention."}</p></div><button className="btn btn-primary" onClick={onCreateTicket}>＋ Create ticket</button></section>
    <section className="metric-grid">{cards.map(card => <article className="metric-card" key={card.label}><div className="metric-top"><span>{card.label}</span><span className={`metric-icon ${card.tone}`}>{card.icon}</span></div><strong>{card.value}</strong><small>{card.note}</small></article>)}</section>
    <section className="dashboard-grid">
      <article className="panel recent-panel"><div className="panel-head"><div><h2>Recent tickets</h2><p>Latest customer support activity</p></div><button className="subtle-link" onClick={() => window.dispatchEvent(new CustomEvent("deskflow:navigate", { detail: "tickets" }))}>View all →</button></div><TicketTable tickets={recent} onOpen={onOpenTicket} compact /></article>
      <article className="panel focus-panel"><div className="panel-head"><div><h2>Workspace snapshot</h2><p>A quick look at your support desk</p></div><span className="panel-spark">✳</span></div><div className="snapshot-row"><span className="snapshot-icon sage">♙</span><span><strong>{stats.customers}</strong><small>{user.role === "customer" ? "Your customer profile" : "Customer records"}</small></span></div><div className="snapshot-row"><span className="snapshot-icon sand">♧</span><span><strong>{stats.team}</strong><small>Active support agents</small></span></div><div className="snapshot-note"><span>✳</span><p>Small steps make better support. Keep each request moving with clear updates and helpful notes.</p></div></article>
    </section>
    <section className="bottom-note"><span className="bottom-note-mark">D</span><div><strong>Good support is a team effort.</strong><p>Keep customer details, ticket ownership and updates together so everyone knows the next step.</p></div><span className="bottom-note-right">DESKFLOW / CUSTOMER CARE</span></section>
  </div>;
}

function Tickets({ user, onOpenTicket, onCreateTicket, refreshKey, globalSearch }) {
  const [tickets, setTickets] = useState([]);
  const [status, setStatus] = useState("All");
  const [priority, setPriority] = useState("All");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ status, priority, search: search || globalSearch || "" });
    api(`/tickets?${params}`).then(data => setTickets(data.tickets)).catch(() => setTickets([])).finally(() => setLoading(false));
  }, [status, priority, search, refreshKey, globalSearch]);
  return <div className="content-stack">
    <section className="welcome-row"><div><div className="eyebrow">CUSTOMER CARE / REQUESTS</div><h1>Support <em>tickets.</em></h1><p>Keep every request visible, owned and moving forward.</p></div><button className="btn btn-primary" onClick={onCreateTicket}>＋ New ticket</button></section>
    <section className="panel ticket-list-panel"><div className="ticket-toolbar"><div className="toolbar-search"><span>⌕</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search tickets, customers or IDs..." /></div><div className="toolbar-filters"><select value={status} onChange={event => setStatus(event.target.value)}><option>All</option><option>Open</option><option>In Progress</option><option>Waiting on Customer</option><option>Resolved</option><option>Closed</option></select><select value={priority} onChange={event => setPriority(event.target.value)}><option>All</option><option>Urgent</option><option>High</option><option>Normal</option><option>Low</option></select></div></div>
      {loading ? <LoadingBlock /> : tickets.length ? <TicketTable tickets={tickets} onOpen={onOpenTicket} /> : <EmptyState title="No tickets found" message="Try adjusting your filters, or create a new support request." action={<button className="btn btn-primary" onClick={onCreateTicket}>＋ Create ticket</button>} />}
    </section>
  </div>;
}

function TicketTable({ tickets, onOpen, compact = false }) {
  if (!tickets?.length) return <div className="table-empty">No ticket activity to show yet.</div>;
  return <div className="table-wrap"><table className="data-table"><thead><tr><th>TICKET</th><th>SUBJECT / CUSTOMER</th><th>PRIORITY</th><th>STATUS</th><th>UPDATED</th><th></th></tr></thead><tbody>{tickets.map(ticket => <tr key={ticket.id} onClick={() => onOpen(ticket)} className="click-row"><td><span className="ticket-id">{ticket.ticket_number}</span></td><td><strong className="table-subject">{ticket.subject}</strong><small className="table-secondary">{ticket.customer_name}</small></td><td><Priority value={ticket.priority} /></td><td><Status value={ticket.status} /></td><td className="date-cell">{dateLabel(ticket.updated_at)}</td><td><span className="row-arrow">↗</span></td></tr>)}</tbody></table></div>;
}

function Status({ value }) { return <span className={`status-badge ${statusClass(value)}`}><i></i>{value}</span>; }
function Priority({ value }) { return <span className={`priority-label ${statusClass(value)}`}><i></i>{value}</span>; }

function TicketForm({ user, onClose, onNotify, onCreated }) {
  const [customers, setCustomers] = useState([]);
  const [form, setForm] = useState({ subject: "", description: "", category: "General", priority: "Normal", customer_id: "" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { if (user.role !== "customer") api("/customers").then(data => setCustomers(data.customers)).catch(() => {}); }, [user.role]);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const data = await api("/tickets", { method: "POST", body: JSON.stringify(form) });
      onNotify("Support ticket created successfully.");
      onCreated(data.ticket);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <Modal title="Create a support ticket" subtitle="NEW REQUEST / DESKFLOW SUPPORT" onClose={onClose}>
    <p className="modal-intro">{user.role === "customer" ? "Tell us what you need help with. Your request will be linked to your customer profile." : "Log a customer request and give the team a clear starting point."}</p>
    <form className="form-stack" onSubmit={submit}>
      {user.role !== "customer" && <label>Customer<select required value={form.customer_id} onChange={event => setForm({ ...form, customer_id: event.target.value })}><option value="">Select a customer</option>{customers.map(customer => <option value={customer.id} key={customer.id}>{customer.name} — {customer.email}</option>)}</select></label>}
      <label>Subject<input required minLength="4" value={form.subject} onChange={event => setForm({ ...form, subject: event.target.value })} placeholder="What do you need help with?" /></label>
      <div className="form-two"><label>Category<select value={form.category} onChange={event => setForm({ ...form, category: event.target.value })}>{["General", "Account", "Billing", "Orders", "Technical", "Product"].map(item => <option key={item}>{item}</option>)}</select></label><label>Priority<select value={form.priority} onChange={event => setForm({ ...form, priority: event.target.value })}>{["Low", "Normal", "High", "Urgent"].map(item => <option key={item}>{item}</option>)}</select></label></div>
      <label>Description<textarea required minLength="10" rows="4" value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} placeholder="Share the details that will help us understand the request..." /></label>
      {error && <div className="form-error">{error}</div>}
      <div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? "Creating..." : "Create ticket →"}</button></div>
    </form>
  </Modal>;
}

function TicketDetail({ ticket: initialTicket, user, onClose, onNotify, onRefresh }) {
  const [data, setData] = useState(null);
  const [comment, setComment] = useState("");
  const [agents, setAgents] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(() => api(`/tickets/${initialTicket.id}`).then(setData).catch(err => setError(err.message)), [initialTicket.id]);
  useEffect(() => { load(); if (user.role === "admin") api("/users").then(result => setAgents(result.users.filter(item => item.role === "agent" && item.active))).catch(() => {}); }, [load, user.role]);
  async function update(values) {
    try {
      const result = await api(`/tickets/${initialTicket.id}`, { method: "PATCH", body: JSON.stringify(values) });
      setData(current => ({ ...current, ticket: result.ticket }));
      await load();
      onNotify("Ticket details updated.");
      onRefresh();
    } catch (err) { onNotify(err.message, "error"); }
  }
  async function sendComment(event) {
    event.preventDefault();
    if (comment.trim().length < 2) return;
    setBusy(true);
    try { await api(`/tickets/${initialTicket.id}/comments`, { method: "POST", body: JSON.stringify({ body: comment }) }); setComment(""); await load(); onRefresh(); }
    catch (err) { onNotify(err.message, "error"); }
    finally { setBusy(false); }
  }
  const ticket = data?.ticket || initialTicket;
  return <div className="detail-backdrop" onMouseDown={event => event.target === event.currentTarget && onClose()}>
    <aside className="ticket-detail-panel">
      <div className="detail-header"><div><div className="eyebrow">{ticket.ticket_number} / SUPPORT REQUEST</div><h2>Ticket details</h2></div><button className="modal-x" onClick={onClose}>×</button></div>
      {error && <div className="inline-error">{error}</div>}
      <div className="detail-scroll">
        <div className="detail-title-block"><div className="detail-tag-row"><Status value={ticket.status} /><Priority value={ticket.priority} /></div><h3>{ticket.subject}</h3><p>{ticket.description}</p></div>
        <div className="detail-meta-grid"><div><small>CUSTOMER</small><strong>{ticket.customer_name}</strong><span>{ticket.customer_email}</span></div><div><small>CATEGORY</small><strong>{ticket.category}</strong><span>Created {dateLabel(ticket.created_at)}</span></div><div><small>ASSIGNED TO</small><strong>{ticket.assignee_name || "Unassigned"}</strong><span>Support owner</span></div><div><small>LAST UPDATED</small><strong>{dateLabel(ticket.updated_at)}</strong><span>{timeLabel(ticket.updated_at)}</span></div></div>
        {user.role !== "customer" && <div className="detail-controls"><div className="detail-section-head"><h4>Manage request</h4><span>TEAM CONTROLS</span></div><div className="form-two"><label>Status<select value={ticket.status} onChange={event => update({ status: event.target.value })}>{["Open", "In Progress", "Waiting on Customer", "Resolved", "Closed"].map(item => <option key={item}>{item}</option>)}</select></label><label>Priority<select value={ticket.priority} onChange={event => update({ priority: event.target.value })}>{["Low", "Normal", "High", "Urgent"].map(item => <option key={item}>{item}</option>)}</select></label></div>{user.role === "admin" && <label>Assigned agent<select value={ticket.assigned_to || ""} onChange={event => update({ assigned_to: event.target.value })}><option value="">Unassigned</option>{agents.map(agent => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></label>}</div>}
        <div className="conversation-section"><div className="detail-section-head"><h4>Conversation</h4><span>{data?.comments?.length || 0} UPDATES</span></div>
          {data?.comments?.length ? <div className="comment-list">{data.comments.map(item => <article className={`comment-item ${item.user_id === user.id ? "own-comment" : ""}`} key={item.id}><div className="comment-avatar">{initials(item.author_name)}</div><div className="comment-body"><div className="comment-head"><strong>{item.author_name}</strong><span>{item.author_role} · {timeLabel(item.created_at)}</span></div><p>{item.body}</p></div></article>)}</div> : <div className="empty-conversation">No comments yet. Start the conversation with a helpful update.</div>}
          <form className="comment-form" onSubmit={sendComment}><label htmlFor="ticketComment">Add a comment</label><textarea id="ticketComment" rows="3" value={comment} onChange={event => setComment(event.target.value)} placeholder="Write a clear update for this request..." required /><button className="btn btn-primary btn-small" disabled={busy || comment.trim().length < 2}>{busy ? "Sending..." : "Send update →"}</button></form>
        </div>
        <div className="activity-section"><div className="detail-section-head"><h4>Activity history</h4><span>AUDIT TRAIL</span></div><div className="activity-list">{(data?.activities || []).map(item => <div className="activity-item" key={item.id}><span className="activity-dot"></span><div><strong>{item.action}</strong><p>{item.details}</p><small>{item.user_name} · {timeLabel(item.created_at)}</small></div></div>)}</div></div>
      </div>
    </aside>
  </div>;
}

function Customers({ onNotify, refreshKey }) {
  const [customers, setCustomers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", phone: "", company: "", status: "Active" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(() => { setLoading(true); api("/customers").then(data => setCustomers(data.customers)).catch(err => onNotify(err.message, "error")).finally(() => setLoading(false)); }, [onNotify]);
  useEffect(() => { load(); }, [load, refreshKey]);
  const filtered = customers.filter(item => `${item.name} ${item.email} ${item.company}`.toLowerCase().includes(search.toLowerCase()));
  function openCreate() { setEditing(null); setForm({ name: "", email: "", phone: "", company: "", status: "Active" }); setError(""); setShowForm(true); }
  function openEdit(customer) { setEditing(customer); setForm({ name: customer.name, email: customer.email, phone: customer.phone || "", company: customer.company || "", status: customer.status }); setError(""); setShowForm(true); }
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      await api(editing ? `/customers/${editing.id}` : "/customers", { method: editing ? "PUT" : "POST", body: JSON.stringify(form) });
      setShowForm(false); onNotify(editing ? "Customer record updated." : "Customer added."); load();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  async function remove(customer) {
    if (!window.confirm(`Delete ${customer.name}? This action cannot be undone.`)) return;
    try { await api(`/customers/${customer.id}`, { method: "DELETE" }); onNotify("Customer deleted."); load(); }
    catch (err) { onNotify(err.message, "error"); }
  }
  return <div className="content-stack">
    <section className="welcome-row"><div><div className="eyebrow">RELATIONSHIPS / CUSTOMER DIRECTORY</div><h1>People <em>first.</em></h1><p>Keep customer information clear, current and easy to find.</p></div><button className="btn btn-primary" onClick={openCreate}>＋ Add customer</button></section>
    <section className="panel ticket-list-panel"><div className="directory-toolbar"><div><h2>Customer directory <span className="count-bubble">{customers.length}</span></h2><p>Customer records and linked support activity</p></div><div className="toolbar-search"><span>⌕</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search customers..." /></div></div>
      {loading ? <LoadingBlock /> : <div className="table-wrap"><table className="data-table"><thead><tr><th>CUSTOMER</th><th>COMPANY</th><th>PHONE</th><th>TICKETS</th><th>STATUS</th><th>ACTION</th></tr></thead><tbody>{filtered.map(customer => <tr key={customer.id}><td><div className="customer-cell"><span className="customer-avatar">{initials(customer.name)}</span><span><strong>{customer.name}</strong><small>{customer.email}</small></span></div></td><td>{customer.company || "—"}</td><td>{customer.phone || "—"}</td><td><span className="ticket-count">{customer.ticket_count}</span></td><td><span className={`customer-status ${customer.status.toLowerCase()}`}>{customer.status}</span></td><td><div className="table-actions"><button onClick={() => openEdit(customer)}>Edit</button><button className="danger-action" onClick={() => remove(customer)}>Delete</button></div></td></tr>)}</tbody></table>{!filtered.length && <div className="table-empty">No matching customer records.</div>}</div>}
    </section>
    {showForm && <Modal title={editing ? "Edit customer" : "Add a customer"} subtitle="CUSTOMER DIRECTORY" onClose={() => setShowForm(false)}><form className="form-stack" onSubmit={submit}><label>Full name<input required minLength="2" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label><label>Email address<input required type="email" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} /></label><div className="form-two"><label>Phone<input value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })} /></label><label>Company<input value={form.company} onChange={event => setForm({ ...form, company: event.target.value })} /></label></div>{editing && <label>Status<select value={form.status} onChange={event => setForm({ ...form, status: event.target.value })}><option>Active</option><option>Inactive</option></select></label>}{error && <div className="form-error">{error}</div>}<div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? "Saving..." : "Save customer →"}</button></div></form></Modal>}
  </div>;
}

function Team({ onNotify, refreshKey }) {
  const [users, setUsers] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "agent", phone: "", company: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api("/users").then(data => setUsers(data.users)).catch(err => onNotify(err.message, "error")), [onNotify]);
  useEffect(() => { load(); }, [load, refreshKey]);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError("");
    try { await api("/users", { method: "POST", body: JSON.stringify(form) }); setShowForm(false); setForm({ name: "", email: "", password: "", role: "agent", phone: "", company: "" }); onNotify("New account created."); load(); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <div className="content-stack">
    <section className="welcome-row"><div><div className="eyebrow">PEOPLE / ACCESS MANAGEMENT</div><h1>Meet the <em>team.</em></h1><p>Manage the people who keep customer conversations moving.</p></div><button className="btn btn-primary" onClick={() => { setError(""); setShowForm(true); }}>＋ Add member</button></section>
    <section className="team-grid">{users.map(item => <article className="team-card" key={item.id}><div className="team-card-top"><div className="team-avatar">{initials(item.name)}</div><span className={`role-chip ${item.role}`}>{item.role}</span></div><h3>{item.name}</h3><p>{item.email}</p><div className="team-card-bottom"><span className={`customer-status ${item.active ? "active" : "inactive"}`}>{item.active ? "Active account" : "Inactive"}</span><small>Joined {dateLabel(item.created_at)}</small></div></article>)}</section>
    {showForm && <Modal title="Add a team account" subtitle="WORKSPACE ACCESS" onClose={() => setShowForm(false)}><form className="form-stack" onSubmit={submit}><label>Full name<input required minLength="2" value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label><label>Email address<input required type="email" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} /></label><label>Temporary password<input required minLength="8" type="password" value={form.password} onChange={event => setForm({ ...form, password: event.target.value })} /><small className="field-help">At least 8 characters. Share securely with the new user.</small></label><label>Account role<select value={form.role} onChange={event => setForm({ ...form, role: event.target.value })}><option value="agent">Support agent</option><option value="customer">Customer login</option></select></label>{form.role === "customer" && <><label>Phone<input value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })} /></label><label>Company<input value={form.company} onChange={event => setForm({ ...form, company: event.target.value })} /></label></>}{error && <div className="form-error">{error}</div>}<div className="modal-actions"><button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>Cancel</button><button className="btn btn-primary" disabled={busy}>{busy ? "Creating..." : "Create account →"}</button></div></form></Modal>}
  </div>;
}

function Reports({ refreshKey }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api("/reports").then(setData).catch(err => setError(err.message)); }, [refreshKey]);
  if (error) return <ErrorState message={error} />;
  if (!data) return <LoadingBlock />;
  const maxStatus = Math.max(1, ...data.byStatus.map(item => item.count));
  const maxCategory = Math.max(1, ...data.byCategory.map(item => item.count));
  return <div className="content-stack">
    <section className="welcome-row"><div><div className="eyebrow">INSIGHTS / SUPPORT PERFORMANCE</div><h1>Clearer <em>picture.</em></h1><p>A simple view of ticket volume, request types and team workload.</p></div><span className="report-date">DEMO DATA / ALL TIME</span></section>
    <section className="reports-grid"><article className="panel report-panel"><div className="panel-head"><div><h2>Tickets by status</h2><p>Current distribution across the support desk</p></div><span className="panel-spark">▥</span></div>{data.byStatus.length ? data.byStatus.map(item => <div className="bar-row" key={item.label}><div className="bar-label"><span>{item.label}</span><strong>{item.count}</strong></div><div className="bar-track"><span style={{ width: `${item.count / maxStatus * 100}%` }} /></div></div>) : <div className="table-empty">No data yet.</div>}</article>
      <article className="panel report-panel"><div className="panel-head"><div><h2>Requests by category</h2><p>What customers are contacting us about</p></div><span className="panel-spark">✳</span></div>{data.byCategory.length ? data.byCategory.map(item => <div className="bar-row" key={item.label}><div className="bar-label"><span>{item.label}</span><strong>{item.count}</strong></div><div className="bar-track category-track"><span style={{ width: `${item.count / maxCategory * 100}%` }} /></div></div>) : <div className="table-empty">No data yet.</div>}</article></section>
    <section className="panel workload-panel"><div className="panel-head"><div><h2>Team workload</h2><p>Open and in-progress tickets assigned to each active agent</p></div></div>{data.workload.map(agent => <div className="workload-row" key={agent.id}><div className="customer-cell"><span className="customer-avatar">{initials(agent.name)}</span><strong>{agent.name}</strong></div><div className="workload-track"><span style={{ width: `${Math.min(100, agent.count * 18)}%` }} /></div><strong>{agent.count} active</strong></div>)}</section>
    <section className="bottom-note"><span className="bottom-note-mark">D</span><div><strong>Use the data to improve the experience.</strong><p>Review request patterns, keep ownership clear and follow up on work that is waiting.</p></div><span className="bottom-note-right">DESKFLOW / INSIGHTS</span></section>
  </div>;
}

function LoadingBlock() { return <div className="loading-block"><span className="spinner"></span>Loading workspace data...</div>; }
function ErrorState({ message }) { return <div className="error-state"><strong>We couldn't load this view.</strong><p>{message}</p><small>Check that the local DeskFlow CRM server is running, then refresh the page.</small></div>; }
function EmptyState({ title, message, action }) { return <div className="empty-state"><span>✳</span><h3>{title}</h3><p>{message}</p>{action}</div>; }

export default App;