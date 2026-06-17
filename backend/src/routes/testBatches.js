const express = require('express');
const db = require('../utils/database');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/', authenticateToken, (req, res) => {
  const sql = `
    SELECT tb.*, 
           it.name as instrument_type_name,
           cb.batch_no as clay_batch_no,
           u.name as tester_name
    FROM test_batches tb
    LEFT JOIN instrument_types it ON tb.instrument_type_id = it.id
    LEFT JOIN clay_batches cb ON tb.clay_batch_id = cb.id
    LEFT JOIN users u ON tb.tester_id = u.id
    ORDER BY tb.created_at DESC
  `;
  db.all(sql, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

router.get('/:id', authenticateToken, (req, res) => {
  db.get('SELECT * FROM test_batches WHERE id = ?', [req.params.id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    if (!row) {
      return res.status(404).json({ error: '试吹批次不存在' });
    }
    res.json(row);
  });
});

router.post('/', authenticateToken, requireAdmin, (req, res) => {
  const { batch_no, instrument_type_id, clay_batch_id, test_date, tester_id, notes } = req.body;

  db.run(
    'INSERT INTO test_batches (batch_no, instrument_type_id, clay_batch_id, test_date, tester_id, notes) VALUES (?, ?, ?, ?, ?, ?)',
    [batch_no, instrument_type_id, clay_batch_id, test_date, tester_id, notes],
    function(err) {
      if (err) {
        return res.status(500).json({ error: '创建失败' });
      }
      db.get('SELECT * FROM test_batches WHERE id = ?', [this.lastID], (err, row) => {
        res.status(201).json(row);
      });
    }
  );
});

router.put('/:id', authenticateToken, requireAdmin, (req, res) => {
  const { batch_no, instrument_type_id, clay_batch_id, test_date, tester_id, notes } = req.body;

  db.run(
    'UPDATE test_batches SET batch_no = ?, instrument_type_id = ?, clay_batch_id = ?, test_date = ?, tester_id = ?, notes = ? WHERE id = ?',
    [batch_no, instrument_type_id, clay_batch_id, test_date, tester_id, notes, req.params.id],
    function(err) {
      if (err) {
        return res.status(500).json({ error: '更新失败' });
      }
      if (this.changes === 0) {
        return res.status(404).json({ error: '试吹批次不存在' });
      }
      db.get('SELECT * FROM test_batches WHERE id = ?', [req.params.id], (err, row) => {
        res.json(row);
      });
    }
  );
});

router.delete('/:id', authenticateToken, requireAdmin, (req, res) => {
  db.run('DELETE FROM test_batches WHERE id = ?', [req.params.id], function(err) {
    if (err) {
      return res.status(500).json({ error: '删除失败' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: '试吹批次不存在' });
    }
    res.json({ message: '删除成功' });
  });
});

module.exports = router;
