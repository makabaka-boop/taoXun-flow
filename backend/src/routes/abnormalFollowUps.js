const express = require('express');
const db = require('../utils/database');
const { authenticateToken, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.get('/order/:orderId', authenticateToken, (req, res) => {
  const sql = `
    SELECT afu.*, 
           u.name as responsible_user_name,
           cu.name as created_by_name
    FROM abnormal_follow_ups afu
    LEFT JOIN users u ON afu.responsible_user_id = u.id
    LEFT JOIN users cu ON afu.created_by = cu.id
    WHERE afu.order_id = ?
    ORDER BY afu.created_at DESC
  `;
  db.all(sql, [req.params.orderId], (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

router.post('/order/:orderId', authenticateToken, requireAdmin, (req, res) => {
  const { handle_status, handler_opinion, responsible_user_id, expected_handle_time } = req.body;
  const orderId = req.params.orderId;

  if (!handle_status) {
    return res.status(400).json({ error: '请选择处理状态' });
  }

  db.get('SELECT id FROM orders WHERE id = ?', [orderId], (err, order) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    if (!order) {
      return res.status(404).json({ error: '订单不存在' });
    }

    db.serialize(() => {
      const stmt = db.prepare(`
        INSERT INTO abnormal_follow_ups 
        (order_id, handle_status, handler_opinion, responsible_user_id, expected_handle_time, created_by)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      stmt.run(
        [orderId, handle_status, handler_opinion || null, responsible_user_id || null, expected_handle_time || null, req.user.id],
        function(err) {
          if (err) {
            return res.status(500).json({ error: '创建失败' });
          }
          const followUpId = this.lastID;

          const actualHandleTime = handle_status === 'completed' ? new Date().toISOString() : null;
          
          db.run(`
            UPDATE orders 
            SET abnormal_handle_status = ?, 
                abnormal_responsible_user_id = ?, 
                abnormal_expected_time = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `, [handle_status, responsible_user_id || null, expected_handle_time || null, orderId], (err) => {
            if (err) {
              return res.status(500).json({ error: '更新订单异常状态失败' });
            }

            db.get(`
              SELECT afu.*, 
                     u.name as responsible_user_name,
                     cu.name as created_by_name
              FROM abnormal_follow_ups afu
              LEFT JOIN users u ON afu.responsible_user_id = u.id
              LEFT JOIN users cu ON afu.created_by = cu.id
              WHERE afu.id = ?
            `, [followUpId], (err, row) => {
              if (err) {
                return res.status(500).json({ error: '查询失败' });
              }
              res.status(201).json(row);
            });
          });
        }
      );
      stmt.finalize();
    });
  });
});

router.put('/:id', authenticateToken, requireAdmin, (req, res) => {
  const { handle_status, handler_opinion, responsible_user_id, expected_handle_time } = req.body;

  db.get('SELECT * FROM abnormal_follow_ups WHERE id = ?', [req.params.id], (err, followUp) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    if (!followUp) {
      return res.status(404).json({ error: '跟进记录不存在' });
    }

    const actualHandleTime = handle_status === 'completed' ? new Date().toISOString() : null;
    const wasCompleted = followUp.handle_status === 'completed';
    const newActualTime = handle_status === 'completed' 
      ? (wasCompleted ? followUp.actual_handle_time : actualHandleTime)
      : null;

    db.run(`
      UPDATE abnormal_follow_ups 
      SET handle_status = ?, 
          handler_opinion = ?, 
          responsible_user_id = ?, 
          expected_handle_time = ?,
          actual_handle_time = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `, [
      handle_status || followUp.handle_status,
      handler_opinion !== undefined ? handler_opinion : followUp.handler_opinion,
      responsible_user_id !== undefined ? responsible_user_id : followUp.responsible_user_id,
      expected_handle_time !== undefined ? expected_handle_time : followUp.expected_handle_time,
      newActualTime,
      req.params.id
    ], function(err) {
      if (err) {
        return res.status(500).json({ error: '更新失败' });
      }

      db.run(`
        UPDATE orders 
        SET abnormal_handle_status = ?, 
            abnormal_responsible_user_id = ?, 
            abnormal_expected_time = ?,
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `, [
        handle_status || followUp.handle_status,
        responsible_user_id !== undefined ? responsible_user_id : followUp.responsible_user_id,
        expected_handle_time !== undefined ? expected_handle_time : followUp.expected_handle_time,
        followUp.order_id
      ], (err) => {
        if (err) {
          return res.status(500).json({ error: '更新订单状态失败' });
        }

        db.get(`
          SELECT afu.*, 
                 u.name as responsible_user_name,
                 cu.name as created_by_name
          FROM abnormal_follow_ups afu
          LEFT JOIN users u ON afu.responsible_user_id = u.id
          LEFT JOIN users cu ON afu.created_by = cu.id
          WHERE afu.id = ?
        `, [req.params.id], (err, row) => {
          if (err) {
            return res.status(500).json({ error: '查询失败' });
          }
          res.json(row);
        });
      });
    });
  });
});

router.delete('/:id', authenticateToken, requireAdmin, (req, res) => {
  db.get('SELECT order_id FROM abnormal_follow_ups WHERE id = ?', [req.params.id], (err, followUp) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    if (!followUp) {
      return res.status(404).json({ error: '跟进记录不存在' });
    }

    db.run('DELETE FROM abnormal_follow_ups WHERE id = ?', [req.params.id], function(err) {
      if (err) {
        return res.status(500).json({ error: '删除失败' });
      }

      db.get(`
        SELECT handle_status, responsible_user_id, expected_handle_time
        FROM abnormal_follow_ups
        WHERE order_id = ?
        ORDER BY created_at DESC
        LIMIT 1
      `, [followUp.order_id], (err, latest) => {
        if (err) {
          return res.status(500).json({ error: '查询最新记录失败' });
        }

        if (latest) {
          db.run(`
            UPDATE orders 
            SET abnormal_handle_status = ?, 
                abnormal_responsible_user_id = ?, 
                abnormal_expected_time = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `, [latest.handle_status, latest.responsible_user_id, latest.expected_handle_time, followUp.order_id]);
        } else {
          db.run(`
            UPDATE orders 
            SET abnormal_handle_status = NULL, 
                abnormal_responsible_user_id = NULL, 
                abnormal_expected_time = NULL,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `, [followUp.order_id]);
        }

        res.json({ message: '删除成功' });
      });
    });
  });
});

module.exports = router;
