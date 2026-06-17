const express = require('express');
const db = require('../utils/database');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticateToken, (req, res) => {
  db.all('SELECT * FROM clay_batches ORDER BY created_at DESC', (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

router.get('/:id', authenticateToken, (req, res) => {
  db.get('SELECT * FROM clay_batches WHERE id = ?', [req.params.id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    if (!row) {
      return res.status(404).json({ error: '泥料批次不存在' });
    }
    res.json(row);
  });
});

router.post('/', authenticateToken, requireAdmin, (req, res) => {
  const { batch_no, material, production_date, quantity, status } = req.body;

  db.run(
    'INSERT INTO clay_batches (batch_no, material, production_date, quantity, status) VALUES (?, ?, ?, ?, ?)',
    [batch_no, material, production_date, quantity, status || 'active'],
    function(err) {
      if (err) {
        return res.status(500).json({ error: '创建失败' });
      }
      db.get('SELECT * FROM clay_batches WHERE id = ?', [this.lastID], (err, row) => {
        res.status(201).json(row);
      });
    }
  );
});

router.put('/:id', authenticateToken, requireAdmin, (req, res) => {
  const { batch_no, material, production_date, quantity, status } = req.body;

  db.run(
    'UPDATE clay_batches SET batch_no = ?, material = ?, production_date = ?, quantity = ?, status = ? WHERE id = ?',
    [batch_no, material, production_date, quantity, status, req.params.id],
    function(err) {
      if (err) {
        return res.status(500).json({ error: '更新失败' });
      }
      if (this.changes === 0) {
        return res.status(404).json({ error: '泥料批次不存在' });
      }
      db.get('SELECT * FROM clay_batches WHERE id = ?', [req.params.id], (err, row) => {
        res.json(row);
      });
    }
  );
});

router.delete('/:id', authenticateToken, requireAdmin, (req, res) => {
  db.run('DELETE FROM clay_batches WHERE id = ?', [req.params.id], function(err) {
    if (err) {
      return res.status(500).json({ error: '删除失败' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: '泥料批次不存在' });
    }
    res.json({ message: '删除成功' });
  });
});

module.exports = router;
