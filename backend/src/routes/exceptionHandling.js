const express = require('express');
const db = require('../utils/database');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/order/:orderId', authenticateToken, (req, res) => {
  const sql = `
    SELECT eh.*, u.name as responsible_person_name, cb.name as created_by_name
    FROM exception_handling eh
    LEFT JOIN users u ON eh.responsible_person_id = u.id
    LEFT JOIN users cb ON eh.created_by = cb.id
    WHERE eh.order_id = ?
    ORDER BY eh.created_at DESC
  `;
  db.all(sql, [req.params.orderId], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

router.post('/', authenticateToken, requireAdmin, (req, res) => {
  const { order_id, handling_opinion, responsible_person_id, expected_completion_time, handling_status } = req.body;

  if (!order_id || !handling_opinion) {
    return res.status(400).json({ error: '工单ID和处理意见不能为空' });
  }

  const status = handling_status || 'pending';

  db.run(
    `INSERT INTO exception_handling (order_id, handling_opinion, responsible_person_id, expected_completion_time, handling_status, created_by)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [order_id, handling_opinion, responsible_person_id || null, expected_completion_time || null, status, req.user.id],
    function(err) {
      if (err) {
        return res.status(500).json({ error: '创建失败' });
      }

      const handlingId = this.lastID;

      db.run(
        `UPDATE orders SET exception_handling_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [status, order_id],
        (updateErr) => {
          if (updateErr) {
            return res.status(500).json({ error: '更新工单异常处理状态失败' });
          }

          db.get(
            `SELECT eh.*, u.name as responsible_person_name, cb.name as created_by_name
             FROM exception_handling eh
             LEFT JOIN users u ON eh.responsible_person_id = u.id
             LEFT JOIN users cb ON eh.created_by = cb.id
             WHERE eh.id = ?`,
            [handlingId],
            (selectErr, row) => {
              if (selectErr) {
                return res.status(500).json({ error: '查询失败' });
              }
              res.status(201).json(row);
            }
          );
        }
      );
    }
  );
});

router.put('/:id', authenticateToken, requireAdmin, (req, res) => {
  const { handling_opinion, responsible_person_id, expected_completion_time, handling_status } = req.body;

  db.get('SELECT * FROM exception_handling WHERE id = ?', [req.params.id], (err, handling) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    if (!handling) {
      return res.status(404).json({ error: '异常处理记录不存在' });
    }

    const newStatus = handling_status || handling.handling_status;

    db.run(
      `UPDATE exception_handling
       SET handling_opinion = ?, responsible_person_id = ?, expected_completion_time = ?, handling_status = ?, updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        handling_opinion || handling.handling_opinion,
        responsible_person_id !== undefined ? responsible_person_id : handling.responsible_person_id,
        expected_completion_time !== undefined ? expected_completion_time : handling.expected_completion_time,
        newStatus,
        req.params.id
      ],
      function(updateErr) {
        if (updateErr) {
          return res.status(500).json({ error: '更新失败' });
        }

        db.run(
          `UPDATE orders SET exception_handling_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          [newStatus, handling.order_id],
          (orderUpdateErr) => {
            if (orderUpdateErr) {
              return res.status(500).json({ error: '更新工单状态失败' });
            }

            db.get(
              `SELECT eh.*, u.name as responsible_person_name, cb.name as created_by_name
               FROM exception_handling eh
               LEFT JOIN users u ON eh.responsible_person_id = u.id
               LEFT JOIN users cb ON eh.created_by = cb.id
               WHERE eh.id = ?`,
              [req.params.id],
              (selectErr, row) => {
                if (selectErr) {
                  return res.status(500).json({ error: '查询失败' });
                }
                res.json(row);
              }
            );
          }
        );
      }
    );
  });
});

router.put('/:id/status', authenticateToken, requireAdmin, (req, res) => {
  const { handling_status } = req.body;

  if (!['pending', 'processing', 'resolved'].includes(handling_status)) {
    return res.status(400).json({ error: '无效的处理状态' });
  }

  db.get('SELECT * FROM exception_handling WHERE id = ?', [req.params.id], (err, handling) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    if (!handling) {
      return res.status(404).json({ error: '异常处理记录不存在' });
    }

    db.run(
      `UPDATE exception_handling SET handling_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [handling_status, req.params.id],
      function(updateErr) {
        if (updateErr) {
          return res.status(500).json({ error: '更新失败' });
        }

        db.run(
          `UPDATE orders SET exception_handling_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
          [handling_status, handling.order_id],
          (orderUpdateErr) => {
            if (orderUpdateErr) {
              return res.status(500).json({ error: '更新工单状态失败' });
            }
            res.json({ message: '状态更新成功', handling_status });
          }
        );
      }
    );
  });
});

router.get('/my-pending', authenticateToken, (req, res) => {
  const sql = `
    SELECT eh.*, o.order_no, o.status as order_status, it.name as instrument_type_name,
           u.name as responsible_person_name
    FROM exception_handling eh
    JOIN orders o ON eh.order_id = o.id
    LEFT JOIN instrument_types it ON o.instrument_type_id = it.id
    LEFT JOIN users u ON eh.responsible_person_id = u.id
    WHERE eh.responsible_person_id = ?
    AND eh.handling_status IN ('pending', 'processing')
    AND o.status NOT IN ('completed', 'scrapped')
    ORDER BY eh.expected_completion_time ASC, eh.created_at DESC
  `;
  db.all(sql, [req.user.id], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

router.get('/statistics', authenticateToken, (req, res) => {
  const results = {};

  db.serialize(() => {
    db.get(`
      SELECT
        COUNT(*) as total,
        COALESCE(SUM(CASE WHEN handling_status = 'pending' THEN 1 ELSE 0 END), 0) as pending_count,
        COALESCE(SUM(CASE WHEN handling_status = 'processing' THEN 1 ELSE 0 END), 0) as processing_count,
        COALESCE(SUM(CASE WHEN handling_status = 'resolved' THEN 1 ELSE 0 END), 0) as resolved_count
      FROM exception_handling eh
      JOIN orders o ON eh.order_id = o.id
      WHERE o.status NOT IN ('completed', 'scrapped')
    `, (err, row) => {
      results.summary = row || { total: 0, pending_count: 0, processing_count: 0, resolved_count: 0 };
    });

    db.all(`
      SELECT eh.handling_status, COUNT(*) as count
      FROM exception_handling eh
      JOIN orders o ON eh.order_id = o.id
      WHERE o.status NOT IN ('completed', 'scrapped')
      GROUP BY eh.handling_status
    `, (err, rows) => {
      results.byStatus = rows || [];
      res.json(results);
    });
  });
});

module.exports = router;
