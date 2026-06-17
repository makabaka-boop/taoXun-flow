const express = require('express');
const db = require('../utils/database');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticateToken, (req, res) => {
  db.all('SELECT * FROM instrument_types ORDER BY created_at DESC', (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

router.get('/:id', authenticateToken, (req, res) => {
  db.get('SELECT * FROM instrument_types WHERE id = ?', [req.params.id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    if (!row) {
      return res.status(404).json({ error: '器型不存在' });
    }
    res.json(row);
  });
});

router.post('/', authenticateToken, requireAdmin, (req, res) => {
  const { name, description, hole_count } = req.body;

  db.run(
    'INSERT INTO instrument_types (name, description, hole_count) VALUES (?, ?, ?)',
    [name, description, hole_count],
    function(err) {
      if (err) {
        return res.status(500).json({ error: '创建失败' });
      }
      db.get('SELECT * FROM instrument_types WHERE id = ?', [this.lastID], (err, row) => {
        res.status(201).json(row);
      });
    }
  );
});

router.put('/:id', authenticateToken, requireAdmin, (req, res) => {
  const { name, description, hole_count } = req.body;

  db.run(
    'UPDATE instrument_types SET name = ?, description = ?, hole_count = ? WHERE id = ?',
    [name, description, hole_count, req.params.id],
    function(err) {
      if (err) {
        return res.status(500).json({ error: '更新失败' });
      }
      if (this.changes === 0) {
        return res.status(404).json({ error: '器型不存在' });
      }
      db.get('SELECT * FROM instrument_types WHERE id = ?', [req.params.id], (err, row) => {
        res.json(row);
      });
    }
  );
});

router.delete('/:id', authenticateToken, requireAdmin, (req, res) => {
  db.run('DELETE FROM instrument_types WHERE id = ?', [req.params.id], function(err) {
    if (err) {
      return res.status(500).json({ error: '删除失败' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: '器型不存在' });
    }
    res.json({ message: '删除成功' });
  });
});

module.exports = router;
