const express = require('express');
const db = require('../utils/database');
const { authenticateToken } = require('../middleware/auth');

const router = express.Router();

router.get('/workstation-load', authenticateToken, (req, res) => {
  const sql = `
    SELECT w.id, w.name, w.type, w.status,
           COUNT(o.id) as active_orders
    FROM workstations w
    LEFT JOIN orders o ON w.id = o.workstation_id AND o.status NOT IN ('completed', 'scrapped')
    GROUP BY w.id
    ORDER BY w.name
  `;
  db.all(sql, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

router.get('/instrument-distribution', authenticateToken, (req, res) => {
  const sql = `
    SELECT it.id, it.name, it.hole_count,
           COUNT(o.id) as order_count
    FROM instrument_types it
    LEFT JOIN orders o ON it.id = o.instrument_type_id
    GROUP BY it.id
    ORDER BY order_count DESC
  `;
  db.all(sql, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

router.get('/repair-reasons', authenticateToken, (req, res) => {
  const sql = `
    SELECT repair_notes as reason, COUNT(*) as count
    FROM orders
    WHERE repair_notes IS NOT NULL AND repair_notes != ''
    GROUP BY repair_notes
    ORDER BY count DESC
    LIMIT 10
  `;
  db.all(sql, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

router.get('/status-summary', authenticateToken, (req, res) => {
  const sql = `
    SELECT status, COUNT(*) as count
    FROM orders
    GROUP BY status
    ORDER BY count DESC
  `;
  db.all(sql, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

router.get('/high-scrap-batches', authenticateToken, (req, res) => {
  const sql = `
    SELECT cb.id, cb.batch_no, cb.material, cb.quantity,
           COUNT(o.id) as total_orders,
           SUM(CASE WHEN o.status = 'scrapped' THEN 1 ELSE 0 END) as scrapped_count,
           ROUND(SUM(CASE WHEN o.status = 'scrapped' THEN 1 ELSE 0 END) * 100.0 / COUNT(o.id), 2) as scrap_rate
    FROM clay_batches cb
    LEFT JOIN orders o ON cb.id = o.clay_batch_id
    GROUP BY cb.id
    HAVING scrap_rate > 20
    ORDER BY scrap_rate DESC
  `;
  db.all(sql, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

router.get('/reblow-backlog', authenticateToken, (req, res) => {
  const sql = `
    SELECT 
      COUNT(*) as pending_reblow_count,
      AVG(reblow_count) as avg_reblow_count
    FROM orders
    WHERE status IN ('pending_reblowing', 'reblowing')
  `;
  db.get(sql, (err, row) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(row);
  });
});

router.get('/repair-anomalies', authenticateToken, (req, res) => {
  const sql = `
    SELECT o.id, o.order_no, it.name as instrument_type_name,
           cb.batch_no as clay_batch_no,
           o.repair_count,
           u.name as craftsman_name
    FROM orders o
    LEFT JOIN instrument_types it ON o.instrument_type_id = it.id
    LEFT JOIN clay_batches cb ON o.clay_batch_id = cb.id
    LEFT JOIN users u ON o.craftsman_id = u.id
    WHERE o.repair_count >= 2
    AND o.status NOT IN ('completed', 'scrapped')
    ORDER BY o.repair_count DESC
  `;
  db.all(sql, (err, rows) => {
    if (err) {
      return res.status(500).json({ error: '数据库错误' });
    }
    res.json(rows);
  });
});

const ABNORMAL_THRESHOLDS = {
  pending_forming: 24,
  forming: 12,
  forming_done: 24,
  trimming: 12,
  trimming_done: 24,
  testing: 8,
  testing_done: 24,
  pending_reblowing: 8,
  reblowing: 8,
  reblowing_done: 24,
  repairing: 8
}

const REPAIR_COUNT_THRESHOLD = 2
const REBLOW_COUNT_THRESHOLD = 2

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
  OR o.repair_count >= ${REPAIR_COUNT_THRESHOLD}
  OR o.reblow_count >= ${REBLOW_COUNT_THRESHOLD}
)`

router.get('/abnormal-overview', authenticateToken, (req, res) => {
  const results = {};

  db.serialize(() => {
    db.get(`
      SELECT COUNT(*) as total_abnormal
      FROM orders o
      WHERE o.status NOT IN ('completed', 'scrapped')
      AND ${ABNORMAL_SQL_CONDITION}
    `, (err, row) => {
      results.totalAbnormal = row ? row.total_abnormal : 0;
    });

    db.get(`
      SELECT 
        SUM(CASE WHEN (julianday('now', 'localtime') - julianday(o.updated_at)) * 24 > CASE o.status
          WHEN 'pending_forming' THEN 24 WHEN 'forming' THEN 12 WHEN 'forming_done' THEN 24
          WHEN 'pending_trimming' THEN 24 WHEN 'trimming' THEN 12 WHEN 'trimming_done' THEN 24
          WHEN 'pending_testing' THEN 24 WHEN 'testing' THEN 8 WHEN 'testing_done' THEN 24
          WHEN 'pending_reblowing' THEN 8 WHEN 'reblowing' THEN 8 WHEN 'reblowing_done' THEN 24
          WHEN 'repairing' THEN 8 ELSE 9999 END
        AND o.status IN ('pending_forming', 'forming', 'forming_done', 'pending_trimming', 'trimming', 'trimming_done', 'pending_testing', 'testing', 'testing_done', 'pending_reblowing', 'reblowing', 'reblowing_done', 'repairing')
        THEN 1 ELSE 0 END) as timeout_count,
        SUM(CASE WHEN o.repair_count >= ${REPAIR_COUNT_THRESHOLD} THEN 1 ELSE 0 END) as repair_exceed_count,
        SUM(CASE WHEN o.reblow_count >= ${REBLOW_COUNT_THRESHOLD} THEN 1 ELSE 0 END) as reblow_exceed_count
      FROM orders o
      WHERE o.status NOT IN ('completed', 'scrapped')
      AND ${ABNORMAL_SQL_CONDITION}
    `, (err, row) => {
      results.breakdown = {
        timeout_count: row?.timeout_count || 0,
        repair_exceed_count: row?.repair_exceed_count || 0,
        reblow_exceed_count: row?.reblow_exceed_count || 0
      };
    });

    db.all(`
      SELECT o.status, COUNT(*) as count
      FROM orders o
      WHERE o.status NOT IN ('completed', 'scrapped')
      AND ${ABNORMAL_SQL_CONDITION}
      GROUP BY o.status
      ORDER BY count DESC
    `, (err, rows) => {
      results.byStatus = rows || [];
    });

    db.get(`
      SELECT 
        SUM(CASE WHEN ah.status = 'pending' THEN 1 ELSE 0 END) as pending_count,
        SUM(CASE WHEN ah.status = 'processing' THEN 1 ELSE 0 END) as processing_count,
        SUM(CASE WHEN ah.status = 'completed' THEN 1 ELSE 0 END) as completed_count,
        SUM(CASE WHEN ah.id IS NULL THEN 1 ELSE 0 END) as unhandled_count
      FROM orders o
      LEFT JOIN abnormal_handlings ah ON ah.id = (
        SELECT id FROM abnormal_handlings 
        WHERE order_id = o.id 
        ORDER BY created_at DESC 
        LIMIT 1
      )
      WHERE o.status NOT IN ('completed', 'scrapped')
      AND ${ABNORMAL_SQL_CONDITION}
    `, (err, row) => {
      results.handlingStatus = {
        pending_count: row?.pending_count || 0,
        processing_count: row?.processing_count || 0,
        completed_count: row?.completed_count || 0,
        unhandled_count: row?.unhandled_count || 0
      };
      res.json(results);
    });
  });
});

router.get('/abnormal-distribution', authenticateToken, (req, res) => {
  const { dimension } = req.query;
  const results = {};

  db.serialize(() => {
    if (!dimension || dimension === 'workstation') {
      db.all(`
        SELECT w.id, w.name, COUNT(o.id) as abnormal_count
        FROM workstations w
        LEFT JOIN orders o ON w.id = o.workstation_id
          AND o.status NOT IN ('completed', 'scrapped')
          AND ${ABNORMAL_SQL_CONDITION}
        GROUP BY w.id
        HAVING abnormal_count > 0
        ORDER BY abnormal_count DESC
      `, (err, rows) => {
        results.byWorkstation = rows || [];
      });
    }

    if (!dimension || dimension === 'craftsman') {
      db.all(`
        SELECT u.id, u.name, COUNT(o.id) as abnormal_count
        FROM users u
        LEFT JOIN orders o ON u.id = o.craftsman_id
          AND o.status NOT IN ('completed', 'scrapped')
          AND ${ABNORMAL_SQL_CONDITION}
        WHERE u.role = 'craftsman'
        GROUP BY u.id
        HAVING abnormal_count > 0
        ORDER BY abnormal_count DESC
      `, (err, rows) => {
        results.byCraftsman = rows || [];
      });
    }

    if (!dimension || dimension === 'instrument_type') {
      db.all(`
        SELECT it.id, it.name, COUNT(o.id) as abnormal_count
        FROM instrument_types it
        LEFT JOIN orders o ON it.id = o.instrument_type_id
          AND o.status NOT IN ('completed', 'scrapped')
          AND ${ABNORMAL_SQL_CONDITION}
        GROUP BY it.id
        HAVING abnormal_count > 0
        ORDER BY abnormal_count DESC
      `, (err, rows) => {
        results.byInstrumentType = rows || [];
        res.json(results);
      });
    }
  });
});

router.get('/dashboard', authenticateToken, (req, res) => {
  const results = {};
  
  db.serialize(() => {
    db.all(`
      SELECT w.id, w.name, w.type, w.status,
             COUNT(o.id) as active_orders
      FROM workstations w
      LEFT JOIN orders o ON w.id = o.workstation_id AND o.status NOT IN ('completed', 'scrapped')
      GROUP BY w.id
      ORDER BY w.name
    `, (err, rows) => {
      results.workstationLoad = rows || [];
    });
    
    db.all(`
      SELECT it.id, it.name, it.hole_count,
             COUNT(o.id) as order_count
      FROM instrument_types it
      LEFT JOIN orders o ON it.id = o.instrument_type_id
      GROUP BY it.id
      ORDER BY order_count DESC
    `, (err, rows) => {
      results.instrumentDistribution = rows || [];
    });
    
    db.all(`
      SELECT repair_notes as reason, COUNT(*) as count
      FROM orders
      WHERE repair_notes IS NOT NULL AND repair_notes != ''
      GROUP BY repair_notes
      ORDER BY count DESC
      LIMIT 10
    `, (err, rows) => {
      results.repairReasons = rows || [];
    });
    
    db.all(`
      SELECT status, COUNT(*) as count
      FROM orders
      GROUP BY status
      ORDER BY count DESC
    `, (err, rows) => {
      results.statusSummary = rows || [];
    });
    
    db.all(`
      SELECT cb.id, cb.batch_no, cb.material,
             COUNT(o.id) as total_orders,
             SUM(CASE WHEN o.status = 'scrapped' THEN 1 ELSE 0 END) as scrapped_count,
             ROUND(SUM(CASE WHEN o.status = 'scrapped' THEN 1 ELSE 0 END) * 100.0 / COUNT(o.id), 2) as scrap_rate
      FROM clay_batches cb
      LEFT JOIN orders o ON cb.id = o.clay_batch_id
      GROUP BY cb.id
      HAVING scrap_rate > 20
      ORDER BY scrap_rate DESC
    `, (err, rows) => {
      results.highScrapBatches = rows || [];
    });
    
    db.get(`
      SELECT 
        COUNT(*) as pending_reblow_count,
        AVG(reblow_count) as avg_reblow_count
      FROM orders
      WHERE status IN ('pending_reblowing', 'reblowing')
    `, (err, row) => {
      results.reblowBacklog = row || { pending_reblow_count: 0, avg_reblow_count: 0 };
    });
    
    db.all(`
      SELECT o.id, o.order_no, it.name as instrument_type_name,
             o.repair_count
      FROM orders o
      LEFT JOIN instrument_types it ON o.instrument_type_id = it.id
      WHERE o.repair_count >= 2
      AND o.status NOT IN ('completed', 'scrapped')
      ORDER BY o.repair_count DESC
    `, (err, rows) => {
      results.repairAnomalies = rows || [];
      res.json(results);
    });
  });
});

module.exports = router;
