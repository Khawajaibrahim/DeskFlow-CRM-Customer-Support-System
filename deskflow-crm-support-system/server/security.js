const jwt = require("jsonwebtoken");

const JWT_SECRET = process.env.JWT_SECRET || "deskflow-crm-local-demo-secret-change-before-production";

function createToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name },
    JWT_SECRET,
    { expiresIn: "8h", issuer: "deskflow-crm-demo" }
  );
}

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return res.status(401).json({ error: "Please sign in to continue." });

  try {
    req.user = jwt.verify(token, JWT_SECRET, { issuer: "deskflow-crm-demo" });
    next();
  } catch {
    return res.status(401).json({ error: "Your session has expired. Please sign in again." });
  }
}

function allowRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "You do not have permission to perform this action." });
    }
    next();
  };
}

module.exports = { createToken, requireAuth, allowRoles };