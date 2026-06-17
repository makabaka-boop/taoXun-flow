const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../utils/database');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticateToken, (req, res) => {
  db.all('SELECT id, username, name, role, created_at FROM users ORDER BY created_at DESC', (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

router.get('/craftsmen', authenticateToken, (req, res) => {
  db.all("SELECT id, username, name, role FROM users WHERE role = 'craftsman' ORDER BY name", (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

router.post('/', authenticateToken, requireAdmin, (req, res) => {
  const { username, password, role, name } = req.body;

  const hashedPassword = bcrypt.hashSync(password, 10);

  db.run(
    'INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)',
    [username, hashedPassword, role, name],
    function(err) {
      if (err) {
        return res.status(500).json({ error: '创建失败' });
      }
      db.get('SELECT id, username, name, role, created_at FROM users WHERE id = ?', [this.lastID], (err, row) => {
        res.status(201).json(row);
      });
    }
  );
});

router.put('/:id', authenticateToken, requireAdmin, (req, res) => {
  const { username, role, name, password } = req.body;

  let sql, params;
  if (password) {
    const hashedPassword = bcrypt.hashSync(password, 10);
    sql = 'UPDATE users SET username = ?, role = ?, name = ?, password = ? WHERE id = ?';
    params = [username, role, name, hashedPassword, req.params.id];
  } else {
    sql = 'UPDATE users SET username = ?, role = ?, name = ? WHERE id = ?';
    params = [username, role, name, req.params.id];
  }

  db.run(sql, params, function(err) {
    if (err) {
      return res.status(500).json({ error: '更新失败' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: '用户不存在' });
    }
    db.get('SELECT id, username, name, role, created_at FROM users WHERE id = ?', [req.params.id], (err, row) => {
      res.json(row);
    });
  });
});

router.delete('/:id', authenticateToken, requireAdmin, (req, res) => {
  db.run('DELETE FROM users WHERE id = ?', [req.params.id], function(err) {
    if (err) {
      return res.status(500).json({ error: '删除失败' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: '用户不存在' });
    }
    res.json({ message: '删除成功' });
  });
});

module.exports = router;
