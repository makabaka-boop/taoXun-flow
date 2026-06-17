const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'taoxun_jwt_secret_key_2024';

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: '未提供认证令牌' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: '认证令牌无效' });
    }
    req.user = user;
    next();
  });
}

function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: '需要管理员权限' });
  }
  next();
}

function requireCraftsman(req, res, next) {
  if (req.user.role !== 'craftsman' && req.user.role !== 'admin') {
    return res.status(403).json({ error: '需要工匠权限' });
  }
  next();
}

module.exports = {
  authenticateToken,
  requireAdmin,
  requireCraftsman
};
