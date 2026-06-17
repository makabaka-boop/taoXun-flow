const express = require('express');
const db = require('../utils/database');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

const ABNORMAL_SQL_CONDITION = `(
  (o.status IN ('pending_forming', 'forming', 'forming_done', 'pending_trimming', 'trimming', 'trimming_done', 'pending_testing', 'testing', 'testing_done', 'pending_reblowing', 'reblowing', 'reblowing_done', 'repairing')
   AND (julianday('now', 'localtime') - julianday(o.updated_at)) * 24 > CASE o.status
     WHEN 'pending_forming' THEN 24
     WHEN 'forming' THEN 12
     WHEN 'forming_done' THEN 24
     WHEN 'pending_trimming' THEN 24
     WHEN 'trimming' THEN 12
     WHEN 'trimming_done' THEN 24
     WHEN 'pending_testing' THEN 24
     WHEN 'testing' THEN 8
     WHEN 'testing_done' THEN 24
     WHEN 'pending_reblowing' THEN 8
     WHEN 'reblowing' THEN 8
     WHEN 'reblowing_done' THEN 24
     WHEN 'repairing' THEN 8
     ELSE 9999
   END)
  OR o.repair_count >= 2
  OR o.reblow_count >= 2
)`

router.get('/', authenticateToken, (req, res) => {
  const sql = `
    SELECT w.*,
           ao.order_no as current_order_no,
           ao.status as current_order_status,
           COALESCE(ac.cnt, 0) as active_orders,
           COALESCE(abn.cnt, 0) as abnormal_orders
    FROM workstations w
    LEFT JOIN orders ao ON w.id = ao.workstation_id
      AND ao.status NOT IN ('completed', 'scrapped')
      AND ao.status NOT IN ('forming_done', 'trimming_done', 'testing_done', 'reblowing_done')
    LEFT JOIN (
      SELECT workstation_id, COUNT(*) as cnt
      FROM orders
      WHERE workstation_id IS NOT NULL
      AND status IN ('forming', 'trimming', 'testing', 'reblowing', 'repairing')
      GROUP BY workstation_id
    ) ac ON w.id = ac.workstation_id
    LEFT JOIN (
      SELECT workstation_id, COUNT(*) as cnt
      FROM orders o
      WHERE workstation_id IS NOT NULL
      AND o.status NOT IN ('completed', 'scrapped')
      AND ${ABNORMAL_SQL_CONDITION}
      GROUP BY workstation_id
    ) abn ON w.id = abn.workstation_id
    GROUP BY w.id
    ORDER BY w.created_at DESC
  `;
  db.all(sql, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

router.get('/:id', authenticateToken, (req, res) => {
  db.get('SELECT * FROM workstations WHERE id = ?', [req.params.id], (err, row) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    if (!row) {
      return res.status(404).json({ error: '工位不存在' });
    }
    res.json(row);
  });
});

router.post('/', authenticateToken, requireAdmin, (req, res) => {
  const { name, type } = req.body;

  db.run(
    'INSERT INTO workstations (name, type, status) VALUES (?, ?, ?)',
    [name, type, 'idle'],
    function(err) {
      if (err) {
        return res.status(500).json({ error: '创建失败' });
      }
      db.get('SELECT * FROM workstations WHERE id = ?', [this.lastID], (err, row) => {
        res.status(201).json(row);
      });
    }
  );
});

router.put('/:id', authenticateToken, requireAdmin, (req, res) => {
  const { name, type, status } = req.body;

  db.run(
    'UPDATE workstations SET name = ?, type = ?, status = ? WHERE id = ?',
    [name, type, status, req.params.id],
    function(err) {
      if (err) {
        return res.status(500).json({ error: '更新失败' });
      }
      if (this.changes === 0) {
        return res.status(404).json({ error: '工位不存在' });
      }
      db.get('SELECT * FROM workstations WHERE id = ?', [req.params.id], (err, row) => {
        res.json(row);
      });
    }
  );
});

router.delete('/:id', authenticateToken, requireAdmin, (req, res) => {
  db.run('DELETE FROM workstations WHERE id = ?', [req.params.id], function(err) {
    if (err) {
      return res.status(500).json({ error: '删除失败' });
    }
    if (this.changes === 0) {
      return res.status(404).json({ error: '工位不存在' });
    }
    res.json({ message: '删除成功' });
  });
});

module.exports = router;
