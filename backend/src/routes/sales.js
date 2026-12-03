const express = require('express');
const XLSX = require('xlsx');
const pool = require('../config/db');
const { authRequired, requireCompanyUser } = require('../middleware/auth');
const notif = require('../services/notificationService');

const router = express.Router();

router.use(authRequired, requireCompanyUser);

// Middleware to ensure user belongs to company
function salespersonOrAdmin(req, res, next) {
  if (!req.user?.company_id) {
    return res.status(403).json({ message: 'Access denied: Company users only' });
  }
  next();
}

router.use(salespersonOrAdmin);

/**
 * GET /api/sales/stats
 * Personal performance counters & pipeline summaries
 */
router.get('/stats', async (req, res) => {
  try {
    const companyId = req.user.company_id;
    const userId = req.user.id;

    // Unclaimed pool leads
    const [[poolRow]] = await pool.query(
      'SELECT COUNT(*) AS count FROM leads WHERE company_id = ? AND (claimed_by IS NULL OR claimed_by = 0)',
      [companyId]
    );

    // My total leads (all claimed by me)
    const [[myTotalRow]] = await pool.query(
      'SELECT COUNT(*) AS count FROM leads WHERE company_id = ? AND claimed_by = ?',
      [companyId, userId]
    );

    // All company leads
    const [[totalCompanyRow]] = await pool.query(
      'SELECT COUNT(*) AS count FROM leads WHERE company_id = ?',
      [companyId]
    );

    // Contacted today by this rep (real touchpoints today: feedback logged today or claimed & contacted today)
    const [[contactedTodayRow]] = await pool.query(
      `SELECT COUNT(DISTINCT l.id) AS count 
       FROM leads l
       WHERE l.company_id = ? 
         AND (l.claimed_by = ? OR l.assigned_to = ?)
         AND (
           (DATE(l.claimed_at) = CURDATE() AND l.status = 'contacted' AND (l.is_transferred = 0 OR l.is_transferred IS NULL OR DATE(l.transferred_at) != CURDATE()))
           OR EXISTS (
             SELECT 1 FROM lead_feedbacks lf 
             WHERE lf.lead_id = l.id AND lf.user_id = ? AND DATE(lf.created_at) = CURDATE()
           )
         )`,
      [companyId, userId, userId, userId]
    );

    // My active leads
    const [[myLeadsRow]] = await pool.query(
      "SELECT COUNT(*) AS count FROM leads WHERE company_id = ? AND claimed_by = ? AND status NOT IN ('won', 'lost', 'not_interested')",
      [companyId, userId]
    );

    // Quotation requested / pending admin
    const [[pendingQuotesRow]] = await pool.query(
      "SELECT COUNT(*) AS count FROM leads WHERE company_id = ? AND claimed_by = ? AND status = 'quotation_requested'",
      [companyId, userId]
    );

    // Won
    const [[wonRow]] = await pool.query(
      "SELECT COUNT(*) AS count FROM leads WHERE company_id = ? AND claimed_by = ? AND status = 'won'",
      [companyId, userId]
    );

    // Lost
    const [[lostRow]] = await pool.query(
      "SELECT COUNT(*) AS count FROM leads WHERE company_id = ? AND claimed_by = ? AND status = 'lost'",
      [companyId, userId]
    );

    // Not Interested
    const [[notInterestedRow]] = await pool.query(
      "SELECT COUNT(*) AS count FROM leads WHERE company_id = ? AND claimed_by = ? AND status = 'not_interested'",
      [companyId, userId]
    );

    // Company-wide Not Interested
    const [[companyNotInterestedRow]] = await pool.query(
      "SELECT COUNT(*) AS count FROM leads WHERE company_id = ? AND status = 'not_interested'",
      [companyId]
    );

    // Reminders due today or pending
    const [[remindersRow]] = await pool.query(
      "SELECT COUNT(*) AS count FROM lead_reminders WHERE company_id = ? AND (salesperson_id = ? OR salesperson_id IS NULL) AND status = 'pending' AND scheduled_for <= NOW()",
      [companyId, userId]
    );

    // Recent feedbacks on rep leads (past 24 hours)
    const [[feedbackRow]] = await pool.query(
      `SELECT COUNT(*) AS count FROM lead_feedbacks lf
       JOIN leads l ON l.id = lf.lead_id
       WHERE lf.company_id = ? AND (l.claimed_by = ? OR l.assigned_to = ?) AND lf.created_at >= DATE_SUB(NOW(), INTERVAL 24 HOUR)`,
      [companyId, userId, userId]
    );

    res.json({
      available_leads: Number(poolRow.count || 0),
      pool_leads: Number(poolRow.count || 0),
      my_leads: Number(myLeadsRow.count || 0),
      my_total_leads: Number(myTotalRow.count || 0),
      all_leads: Number(totalCompanyRow.count || 0),
      total_company_leads: Number(totalCompanyRow.count || 0),
      contacted_today: Number(contactedTodayRow.count || 0),
      pending_quotes: Number(pendingQuotesRow.count || 0),
      won: Number(wonRow.count || 0),
      lost: Number(lostRow.count || 0),
      not_interested: Number(notInterestedRow.count || 0),
      company_not_interested: Number(companyNotInterestedRow.count || 0),
      due_reminders: Number(remindersRow.count || 0),
      feedbacks: Number(feedbackRow?.count || 0),
    });
  } catch (err) {
    console.error('Error fetching sales stats:', err);
    res.status(500).json({ message: 'Failed to fetch sales stats' });
  }
});

/**
 * GET /api/sales/activity
 * Real recent lead activities from DB
 */
router.get('/activity', async (req, res) => {
  try {
    const companyId = req.user.company_id;
    const [rows] = await pool.query(
      `SELECT l.id, l.name, l.phone, l.lead_company, l.status, l.claimed_by, l.updated_at, u.name AS claimed_by_name
       FROM leads l
       LEFT JOIN users u ON u.id = l.claimed_by
       WHERE l.company_id = ?
       ORDER BY l.updated_at DESC
       LIMIT 10`,
      [companyId]
    );

    const activities = rows.map((r) => {
      let title = `Lead status: ${r.status}`;
      if (r.status === 'won') title = 'Deal marked as Won';
      else if (r.status === 'lost') title = 'Deal marked as Lost';
      else if (r.status === 'quotation_requested') title = 'Quote request submitted';
      else if (r.status === 'quotation_sent') title = 'Quotation sent to client';
      else if (r.status === 'demo_requested') title = 'Demo website / details requested';
      else if (r.status === 'interested') title = 'Stage updated to Interested';
      else if (r.claimed_by) title = `Lead claimed by ${r.claimed_by_name || 'rep'}`;
      else title = 'New lead arrived in pool';

      return {
        id: r.id,
        title,
        subtitle: `${r.name || 'Inquiry'}${r.lead_company ? ' • ' + r.lead_company : ''}`,
        status: r.status,
        time: r.updated_at,
      };
    });

    res.json({ activities });
  } catch (err) {
    console.error('Activity error:', err);
    res.status(500).json({ message: 'Failed to fetch activity' });
  }
});

/**
 * GET /api/sales/followups
 * Real tasks/leads requiring follow-up from DB
 */
router.get('/followups', async (req, res) => {
  try {
    const companyId = req.user.company_id;
    const userId = req.user.id;

    const [rows] = await pool.query(
      `SELECT l.id, l.name, l.phone, l.lead_company, l.status, l.updated_at,
              r.day_number, r.scheduled_for, r.status AS reminder_status
       FROM leads l
       LEFT JOIN lead_reminders r ON r.lead_id = l.id AND r.status = 'pending'
       WHERE l.company_id = ? 
         AND (l.claimed_by = ? OR l.assigned_to = ?)
         AND l.status IN ('followup', 'interested', 'quotation_sent', 'contacted')
       ORDER BY COALESCE(r.scheduled_for, l.updated_at) DESC
       LIMIT 10`,
      [companyId, userId, userId]
    );

    res.json({ followups: rows });
  } catch (err) {
    console.error('Followups error:', err);
    res.status(500).json({ message: 'Failed to fetch followups' });
  }
});

/**
 * GET /api/sales/feedbacks
 * Fetch all stage feedbacks for leads with search & pagination
 */
router.get('/feedbacks', async (req, res) => {
  try {
    const companyId = req.user.company_id;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.max(1, Math.min(100, parseInt(req.query.limit) || 15));
    const offset = (page - 1) * limit;
    const { q, stage, lead_id, campaign } = req.query;

    let whereClause = 'WHERE lf.company_id = ?';
    const params = [companyId];

    if (lead_id) {
      whereClause += ' AND lf.lead_id = ?';
      params.push(Number(lead_id));
    }

    if (stage && stage !== 'all') {
      whereClause += ' AND (lf.to_status = ? OR lf.from_status = ?)';
      params.push(stage, stage);
    }

    if (campaign && campaign !== 'all') {
      if (campaign === 'Direct WhatsApp' || campaign === 'unassigned') {
        whereClause += ' AND (l.campaign IS NULL OR TRIM(l.campaign) = "" OR l.campaign = "Direct WhatsApp")';
      } else {
        whereClause += ' AND l.campaign = ?';
        params.push(campaign);
      }
    }

    if (q && q.trim()) {
      whereClause += ' AND (l.name LIKE ? OR l.phone LIKE ? OR l.lead_company LIKE ? OR lf.feedback LIKE ?)';
      const term = `%${q.trim()}%`;
      params.push(term, term, term, term);
    }

    // Count total
    const [countRows] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM lead_feedbacks lf
       JOIN leads l ON l.id = lf.lead_id
       ${whereClause}`,
      params
    );
    const total = Number(countRows[0]?.total || 0);

    // Fetch paginated rows
    const [rows] = await pool.query(
      `SELECT 
         lf.id,
         lf.lead_id,
         lf.company_id,
         lf.user_id,
         lf.from_status,
         lf.to_status,
         lf.feedback,
         lf.created_at,
         l.name AS lead_name,
         l.phone AS lead_phone,
         l.email AS lead_email,
         l.lead_company,
         l.campaign,
         l.status AS current_lead_status,
         l.is_transferred,
         l.transferred_from_name,
         l.transferred_at,
         l.claimed_by,
         u.name AS salesperson_name
       FROM lead_feedbacks lf
       JOIN leads l ON l.id = lf.lead_id
       LEFT JOIN users u ON u.id = lf.user_id
       ${whereClause}
       ORDER BY lf.created_at DESC, lf.id DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      feedbacks: rows,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (err) {
    console.error('Feedbacks error:', err);
    res.status(500).json({ message: 'Failed to fetch feedbacks' });
  }
});

/**
 * GET /api/sales/leads
 * Get leads with conflict / claim status
 */
router.get('/leads', async (req, res) => {
  try {
    const companyId = req.user.company_id;
    const userId = req.user.id;
    const { view = 'all' } = req.query; // 'all', 'available', 'my'

    let whereClause = 'l.company_id = ?';
    const params = [companyId];

    if (view === 'my') {
      whereClause += ' AND l.claimed_by = ?';
      params.push(userId);
    } else if (view === 'available' || view === 'pool') {
      whereClause += ' AND (l.claimed_by IS NULL OR l.claimed_by = 0)';
    }

    const [rows] = await pool.query(
      `SELECT 
         l.*,
         u.name AS claimed_by_name,
         u.email AS claimed_by_email,
         (CASE 
           WHEN l.claimed_by IS NOT NULL AND l.claimed_by != 0 AND l.claimed_by != ? THEN 1 
           ELSE 0 
          END) AS is_locked_by_other,
         (SELECT COUNT(*) FROM whatsapp_messages wm WHERE wm.lead_id = l.id AND wm.direction = 'in' AND wm.status = 'received') AS unread_wa_count,
         (SELECT wm.body FROM whatsapp_messages wm WHERE wm.lead_id = l.id AND wm.direction = 'in' ORDER BY wm.id DESC LIMIT 1) AS latest_wa_reply,
         (SELECT wm.created_at FROM whatsapp_messages wm WHERE wm.lead_id = l.id AND wm.direction = 'in' ORDER BY wm.id DESC LIMIT 1) AS latest_wa_reply_at
       FROM leads l
       LEFT JOIN users u ON u.id = l.claimed_by
       WHERE ${whereClause}
       ORDER BY l.created_at DESC LIMIT 500`,
      [userId, ...params]
    );

    res.json({ leads: rows });
  } catch (err) {
    console.error('Error fetching sales leads:', err);
    res.status(500).json({ message: 'Failed to fetch sales leads' });
  }
});

/**
 * POST /api/sales/leads
 * Sales rep directly adds a new lead
 */
router.post('/leads', async (req, res) => {
  try {
    const companyId = req.user.company_id;
    const userId = req.user.id;
    const { name, phone, email, lead_company, notes, source_name = 'Direct Entry' } = req.body;

    if (!name || !phone) {
      return res.status(400).json({ message: 'Name and Phone are required' });
    }

    // Backend Plan Enforcement: Check maximum Lead Storage Capacity allowed by plan
    const [coPlanRows] = await pool.query(
      `SELECT c.id, c.status, p.name AS plan_name, p.max_leads
       FROM companies c
       LEFT JOIN subscription_plans p ON p.id = c.plan_id
       WHERE c.id = ?`,
      [companyId]
    );
    const companyRecord = coPlanRows[0];
    const maxLeads = companyRecord?.max_leads ?? (companyRecord?.status === 'trial' ? 1000 : 5000);
    const [leadCountRows] = await pool.query(
      'SELECT COUNT(*) AS total FROM leads WHERE company_id = ?',
      [companyId]
    );
    const currentLeads = leadCountRows[0]?.total || 0;
    if (currentLeads >= maxLeads) {
      return res.status(400).json({
        message: `Lead storage capacity reached: Your plan allows a maximum of ${maxLeads.toLocaleString()} leads (currently storing ${currentLeads.toLocaleString()} leads). Please upgrade your plan.`,
      });
    }

    const leadCode = 'L-' + Date.now().toString().slice(-6);

    const [result] = await pool.query(
      `INSERT INTO leads (company_id, lead_code, name, phone, email, lead_company, source_name, status, notes, claimed_by, claimed_at, assigned_to, created_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'contacted', ?, ?, NOW(), ?, ?, NOW(), NOW())`,
      [companyId, leadCode, name, phone, email || null, lead_company || null, source_name, notes || null, userId, userId, userId]
    );

    const [[newLead]] = await pool.query(
      `SELECT l.*, u.name AS claimed_by_name FROM leads l LEFT JOIN users u ON u.id = l.claimed_by WHERE l.id = ?`,
      [result.insertId]
    );

    res.status(201).json({ lead: newLead, message: 'Lead added successfully' });
  } catch (err) {
    console.error('Error creating sales lead:', err);
    res.status(500).json({ message: 'Failed to create lead' });
  }
});

/**
 * GET /api/sales/pipeline
 * Fetch all leads grouped into pipeline columns
 */
/**
 * GET /api/sales/pipeline/export
 * Export pipeline leads to Excel (.xlsx) file
 */
router.get('/pipeline/export', async (req, res) => {
  try {
    const companyId = req.user.company_id;
    const userId = req.user.id;
    const { campaign } = req.query;
    const isAdmin =
      req.user.role === 'company_admin' ||
      req.user.role === 'superadmin' ||
      String(req.user?.custom_role || '').trim().toLowerCase() === 'manager';

    const whereClauses = ['l.company_id = ?'];
    const params = [companyId];

    if (!isAdmin) {
      whereClauses.push('(l.claimed_by IS NULL OR l.claimed_by = 0 OR l.claimed_by = ? OR l.assigned_to = ?)');
      params.push(userId, userId);
    }

    if (campaign && campaign !== 'all') {
      if (campaign === 'Direct WhatsApp' || campaign === 'unassigned') {
        whereClauses.push('(l.campaign IS NULL OR TRIM(l.campaign) = "")');
      } else {
        whereClauses.push('l.campaign = ?');
        params.push(campaign);
      }
    }

    const [rows] = await pool.query(
      `SELECT 
         l.id,
         l.lead_code,
         l.name,
         l.phone,
         l.email,
         l.lead_company,
         l.status,
         l.deal_value,
         l.campaign,
         l.notes,
         l.lead_date,
         l.created_at,
         u.name AS claimed_by_name,
         u.email AS claimed_by_email,
         (SELECT r.day_number FROM lead_reminders r WHERE r.lead_id = l.id AND r.status = 'pending' ORDER BY r.scheduled_for ASC LIMIT 1) AS next_reminder_day
       FROM leads l
       LEFT JOIN users u ON u.id = l.claimed_by
       WHERE ${whereClauses.join(' AND ')}
       ORDER BY COALESCE(l.lead_date, l.created_at) DESC, l.id DESC LIMIT 3000`,
      params
    );

    const STAGE_LABELS = {
      new_pool: 'New Pool',
      new: 'New Pool',
      claimed: 'Claimed Leads',
      contacted: 'Contacted Leads',
      demo_requested: 'Demo Requested',
      interested: 'Interested / Qualified',
      qualified: 'Interested / Qualified',
      followup: 'Follow-up Cadence',
      quotation_requested: 'Quotation Requested',
      quotation_sent: 'Quotation Sent',
      won: 'Deals Won',
      lost: 'Lost Deals',
      not_interested: 'Not Interested',
    };

    const exportData = rows.map((r, idx) => {
      let stageKey = r.status;
      if (!r.claimed_by_name) {
        stageKey = 'new_pool';
      } else if (stageKey === 'new' || stageKey === 'claimed') {
        stageKey = 'claimed';
      }
      const stageName = STAGE_LABELS[stageKey] || (stageKey ? stageKey.toUpperCase() : 'NEW POOL');

      return {
        'S.No': idx + 1,
        'Lead Code': r.lead_code || `LEAD-${r.id}`,
        'Client / Lead Name': r.name || 'Unnamed Lead',
        'Phone Number': r.phone ? (String(r.phone).startsWith('+') ? r.phone : `+${r.phone}`) : '',
        'Email Address': r.email || '',
        'Company / Organization': r.lead_company || '',
        'Pipeline Stage': stageName,
        'Deal Value (INR)': r.deal_value ? Number(r.deal_value) : 0,
        'Assigned Sales Rep': r.claimed_by_name || 'Unclaimed / Open Pool',
        'Sales Rep Email': r.claimed_by_email || '',
        'Next Reminder Day': r.next_reminder_day ? `Day ${r.next_reminder_day}` : 'None',
        'Campaign': r.campaign || '',
        'Lead Date': r.lead_date ? new Date(r.lead_date).toLocaleDateString('en-IN') : (r.created_at ? new Date(r.created_at).toLocaleDateString('en-IN') : ''),
        'Created At': r.created_at ? new Date(r.created_at).toLocaleString('en-IN') : '',
        'Notes': r.notes || '',
      };
    });

    const worksheet = XLSX.utils.json_to_sheet(exportData);
    worksheet['!cols'] = [
      { wch: 6 },  // S.No
      { wch: 14 }, // Lead Code
      { wch: 24 }, // Client Name
      { wch: 18 }, // Phone
      { wch: 24 }, // Email
      { wch: 24 }, // Company
      { wch: 22 }, // Pipeline Stage
      { wch: 16 }, // Deal Value
      { wch: 22 }, // Sales Rep
      { wch: 24 }, // Rep Email
      { wch: 18 }, // Next Reminder
      { wch: 20 }, // Campaign
      { wch: 14 }, // Lead Date
      { wch: 20 }, // Created At
      { wch: 30 }, // Notes
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Pipeline Leads');

    const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });
    const filename = `Pipeline_Export_${new Date().toISOString().slice(0, 10)}.xlsx`;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(buffer);
  } catch (err) {
    console.error('Error exporting pipeline leads:', err);
    res.status(500).json({ message: 'Failed to export pipeline' });
  }
});

router.get('/pipeline', async (req, res) => {
  try {
    const companyId = req.user.company_id;
    const userId = req.user.id;
    const { campaign } = req.query;
    const isAdmin =
      req.user.role === 'company_admin' ||
      req.user.role === 'superadmin' ||
      String(req.user?.custom_role || '').trim().toLowerCase() === 'manager';

    const whereClauses = ['l.company_id = ?'];
    // Note: userId is passed first because (CASE WHEN ... l.claimed_by != ?) is in the SELECT clause
    const params = [userId, companyId];

    if (!isAdmin) {
      whereClauses.push('(l.claimed_by IS NULL OR l.claimed_by = 0 OR l.claimed_by = ? OR l.assigned_to = ?)');
      params.push(userId, userId);
    }

    if (campaign && campaign !== 'all') {
      if (campaign === 'Direct WhatsApp' || campaign === 'unassigned') {
        whereClauses.push('(l.campaign IS NULL OR TRIM(l.campaign) = "")');
      } else {
        whereClauses.push('l.campaign = ?');
        params.push(campaign);
      }
    }

    // We fetch:
    // 1. All unclaimed leads (pool)
    // 2. All leads claimed by the current salesperson
    // 3. For company_admin, fetch all leads
    const [rows] = await pool.query(
      `SELECT 
         l.*,
         u.name AS claimed_by_name,
         u.email AS claimed_by_email,
         (CASE 
           WHEN l.claimed_by IS NOT NULL AND l.claimed_by != 0 AND l.claimed_by != ? THEN 1 
           ELSE 0 
          END) AS is_locked_by_other,
         (SELECT COUNT(*) FROM whatsapp_messages wm WHERE wm.lead_id = l.id AND wm.direction = 'in' AND wm.status = 'received') AS unread_wa_count,
         (SELECT wm.body FROM whatsapp_messages wm WHERE wm.lead_id = l.id AND wm.direction = 'in' ORDER BY wm.id DESC LIMIT 1) AS latest_wa_reply,
         (SELECT wm.created_at FROM whatsapp_messages wm WHERE wm.lead_id = l.id AND wm.direction = 'in' ORDER BY wm.id DESC LIMIT 1) AS latest_wa_reply_at,
         (SELECT r.day_number FROM lead_reminders r WHERE r.lead_id = l.id AND r.status = 'pending' ORDER BY r.scheduled_for ASC LIMIT 1) AS next_reminder_day,
         (SELECT COUNT(*) FROM whatsapp_messages wm WHERE wm.lead_id = l.id AND wm.direction = 'in' AND wm.status = 'received') AS unread_wa_count,
         (SELECT wm.body FROM whatsapp_messages wm WHERE wm.lead_id = l.id AND wm.direction = 'in' ORDER BY wm.id DESC LIMIT 1) AS latest_wa_reply,
         (SELECT wm.created_at FROM whatsapp_messages wm WHERE wm.lead_id = l.id AND wm.direction = 'in' ORDER BY wm.id DESC LIMIT 1) AS latest_wa_reply_at
       FROM leads l
       LEFT JOIN users u ON u.id = l.claimed_by
       WHERE ${whereClauses.join(' AND ')}
       ORDER BY COALESCE(l.lead_date, l.created_at) DESC, l.id DESC LIMIT 600`,
      params
    );

    const stages = {
      new_pool: [],
      claimed: [],
      contacted: [],
      demo_requested: [],
      interested: [],
      followup: [],
      quotation_requested: [],
      quotation_sent: [],
      won: [],
      lost: [],
      not_interested: [],
    };

    rows.forEach((lead) => {
      let stageKey = lead.status;
      const effectiveOwner = lead.claimed_by || lead.assigned_to;
      if (!effectiveOwner || effectiveOwner === 0) {
        stageKey = 'new_pool';
      } else if (stageKey === 'new' || stageKey === 'claimed') {
        stageKey = 'claimed';
      }

      if (stages[stageKey]) {
        stages[stageKey].push(lead);
      } else if (stageKey === 'qualified') {
        stages.interested.push(lead);
      } else {
        stages.followup.push(lead);
      }
    });

    res.json({ pipeline: stages });
  } catch (err) {
    console.error('Error fetching sales pipeline:', err);
    res.status(500).json({ message: 'Failed to fetch pipeline' });
  }
});

/**
 * POST /api/sales/leads/:id/claim
 * Atomically claim/lock a lead for the current salesperson
 */
router.post('/leads/:id/claim', async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const leadId = req.params.id;
    const userId = req.user.id;
    const companyId = req.user.company_id;

    const [rows] = await conn.query(
      `SELECT l.*, u.name AS claimed_by_name 
       FROM leads l
       LEFT JOIN users u ON u.id = l.claimed_by
       WHERE l.id = ? AND l.company_id = ? FOR UPDATE`,
      [leadId, companyId]
    );

    const lead = rows[0];
    if (!lead) {
      await conn.rollback();
      return res.status(404).json({ message: 'Lead not found' });
    }

    // Check if already claimed by someone else
    if (lead.claimed_by && lead.claimed_by !== userId) {
      await conn.rollback();
      return res.status(409).json({
        message: `Already connected by ${lead.claimed_by_name || 'another salesperson'}`,
        claimed_by_name: lead.claimed_by_name,
        claimed_by: lead.claimed_by,
      });
    }

    // Lock and claim lead
    await conn.query(
      `UPDATE leads 
       SET claimed_by = ?, 
           claimed_at = COALESCE(claimed_at, NOW()), 
           assigned_to = ?,
           status = CASE WHEN status = 'new' THEN 'claimed' ELSE status END,
           updated_at = NOW() 
       WHERE id = ?`,
      [userId, userId, leadId]
    );

    await conn.commit();

    // Fetch updated lead
    const [[updated]] = await pool.query(
      `SELECT l.*, u.name AS claimed_by_name 
       FROM leads l
       LEFT JOIN users u ON u.id = l.claimed_by
       WHERE l.id = ?`,
      [leadId]
    );

    res.json({
      message: 'Lead locked & claimed successfully',
      lead: updated,
    });
  } catch (err) {
    await conn.rollback();
    console.error('Claim error:', err);
    res.status(500).json({ message: 'Failed to claim lead' });
  } finally {
    conn.release();
  }
});

/**
 * PUT /api/sales/leads/:id/status
 * Update lead status, enforce notes on quotation requests, and manage reminder triggers
 */
router.put('/leads/:id/status', async (req, res) => {
  try {
    const leadId = req.params.id;
    const userId = req.user.id;
    const companyId = req.user.company_id;
    const {
      status,
      notes,
      feedback,
      deal_value,
      quotation_services,
      quotation_scope,
      quotation_notes,
      lost_reason,
      demo_notes,
    } = req.body;

    if (!status) {
      return res.status(400).json({ message: 'Status is required' });
    }

    // Fetch lead with current claim details
    const [rows] = await pool.query(
      `SELECT l.*, u.name AS claimed_by_name 
       FROM leads l
       LEFT JOIN users u ON u.id = l.claimed_by
       WHERE l.id = ? AND l.company_id = ?`,
      [leadId, companyId]
    );

    const lead = rows[0];
    if (!lead) return res.status(404).json({ message: 'Lead not found' });

    // If status is identical and no extra data, ignore redundant change
    if (lead.status === status && deal_value === undefined && !notes && !quotation_services && !demo_notes) {
      return res.json({ lead, message: 'Status is already ' + status });
    }

    // Conflict check: if claimed by someone else and user is not admin
    if (lead.claimed_by && lead.claimed_by !== userId && req.user.role !== 'company_admin') {
      return res.status(409).json({
        message: `Already connected by ${lead.claimed_by_name || 'another salesperson'}`,
        claimed_by_name: lead.claimed_by_name,
      });
    }

    // If quotation_requested, validate mandatory fields
    if (status === 'quotation_requested') {
      if (!quotation_services || !quotation_notes) {
        return res.status(400).json({
          message: 'Quotation request requires services requested and notes for admin',
        });
      }
    }

    // If moving to contacted, require notes/feedback
    if (status === 'contacted') {
      const fb = (feedback || notes || '').trim();
      if (!fb) {
        return res.status(400).json({
          message: 'Notes/Feedback are mandatory when moving a lead to Contacted stage',
        });
      }
    }

    // Auto-claim if not claimed yet
    const claimAssignId = lead.claimed_by || userId;
    const finalDemoNotes = demo_notes || (status === 'demo_requested' ? feedback : null);

    await pool.query(
      `UPDATE leads 
       SET status = ?,
           claimed_by = ?,
           claimed_at = COALESCE(claimed_at, NOW()),
           assigned_to = COALESCE(assigned_to, ?),
           deal_value = CASE WHEN ? = 'won' AND ? IS NOT NULL THEN ? ELSE deal_value END,
           notes = COALESCE(?, notes),
           quotation_services = COALESCE(?, quotation_services),
           quotation_scope = COALESCE(?, quotation_scope),
           quotation_notes = COALESCE(?, quotation_notes),
           quotation_requested_at = CASE WHEN ? = 'quotation_requested' THEN NOW() ELSE quotation_requested_at END,
           demo_notes = COALESCE(?, demo_notes),
           demo_requested_at = CASE WHEN ? = 'demo_requested' THEN NOW() ELSE demo_requested_at END,
           lost_reason = CASE WHEN ? = 'lost' THEN ? ELSE lost_reason END,
           updated_at = NOW()
       WHERE id = ?`,
      [
        status,
        claimAssignId,
        claimAssignId,
        status,
        deal_value !== undefined ? deal_value : null,
        deal_value !== undefined ? deal_value : null,
        notes || null,
        quotation_services ? (typeof quotation_services === 'object' ? JSON.stringify(quotation_services) : quotation_services) : null,
        quotation_scope || null,
        quotation_notes || null,
        status,
        finalDemoNotes || null,
        status,
        status,
        lost_reason || notes || null,
        leadId,
      ]
    );

    // Record stage feedback into lead_feedbacks
    const feedbackText = (feedback || demo_notes || notes || lost_reason || quotation_notes || '').trim();
    if (feedbackText) {
      await pool.query(
        `INSERT INTO lead_feedbacks (company_id, lead_id, user_id, from_status, to_status, feedback)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [companyId, leadId, userId, lead.status || null, status, feedbackText]
      );
    }

    // If deal is closed or waiting for quotation/revision, cancel any pending reminders
    if (['won', 'lost', 'not_interested', 'quotation_requested'].includes(status)) {
      await pool.query(
        "UPDATE lead_reminders SET status = 'cancelled' WHERE lead_id = ? AND status = 'pending'",
        [leadId]
      );
    }

    // TRIGGER AUTO-REMINDERS ON "interested" or "followup" (Production Cadence: Day 2, 5, 10, 21)
    // Only schedule if this lead has never had phase_1 reminders before to avoid duplicates
    if (status === 'interested' || status === 'followup') {
      const [[existingP1]] = await pool.query(
        "SELECT COUNT(*) AS count FROM lead_reminders WHERE lead_id = ? AND phase = 'phase_1_interested'",
        [leadId]
      );

      if (Number(existingP1.count || 0) === 0) {
        const scheduleDays = [2, 5, 10, 21];
        for (const d of scheduleDays) {
          await pool.query(
            `INSERT INTO lead_reminders (company_id, lead_id, salesperson_id, phase, day_number, scheduled_for, status)
             VALUES (?, ?, ?, 'phase_1_interested', ?, DATE_ADD(NOW(), INTERVAL ? DAY), 'pending')`,
            [companyId, leadId, claimAssignId, d, d]
          );
        }
      }
    }

    // TRIGGER PHASE 2 REMINDERS ON "quotation_sent" (Production Cadence: Day 2, 5, 10, 21)
    if (status === 'quotation_sent') {
      await pool.query(
        "UPDATE leads SET quotation_sent_at = NOW() WHERE id = ?",
        [leadId]
      );

      // Phase 2 reminders on 2, 5, 10, 21 days post-quote
      const quoteFollowupDays = [2, 5, 10, 21];
      for (const d of quoteFollowupDays) {
        await pool.query(
          `INSERT INTO lead_reminders (company_id, lead_id, salesperson_id, phase, day_number, scheduled_for, status)
           VALUES (?, ?, ?, 'phase_2_post_quote', ?, DATE_ADD(NOW(), INTERVAL ? DAY), 'pending')`,
          [companyId, leadId, claimAssignId, d, d]
        );
      }
    }

    // Return updated lead
    const [[updated]] = await pool.query(
      `SELECT l.*, u.name AS claimed_by_name 
       FROM leads l
       LEFT JOIN users u ON u.id = l.claimed_by
       WHERE l.id = ?`,
      [leadId]
    );

    // Trigger Notification Events
    if (status === 'quotation_requested') {
      notif.notifyQuotationRequested(updated, req.user, { estimated_budget: deal_value || quotation_notes }).catch(console.error);
    } else if (status === 'won') {
      notif.notifyDealWon(updated, req.user, deal_value).catch(console.error);
    } else if (status === 'lost') {
      notif.notifyDealLost(updated, req.user, lost_reason || notes).catch(console.error);
    } else if (status === 'quotation_sent') {
      notif.notifyQuotationSent(updated, updated.claimed_by || updated.assigned_to).catch(console.error);
    }

    res.json({
      message: 'Status updated successfully',
      lead: updated,
    });
  } catch (err) {
    console.error('Status update error:', err);
    res.status(500).json({ message: 'Failed to update status' });
  }
});

/**
 * GET /api/sales/reminders
 * Fetch scheduled WhatsApp reminders for this salesperson
 */
router.get('/reminders', async (req, res) => {
  try {
    const companyId = req.user.company_id;
    const userId = req.user.id;

    const [rows] = await pool.query(
      `SELECT r.*, l.name AS lead_name, l.phone AS lead_phone, l.email AS lead_email, l.status AS lead_status, l.lead_company, l.is_transferred, l.transferred_from_name, l.transferred_at
       FROM lead_reminders r
       JOIN leads l ON l.id = r.lead_id
       WHERE r.company_id = ? AND (r.salesperson_id = ? OR ? = 'company_admin')
       ORDER BY r.scheduled_for ASC LIMIT 100`,
      [companyId, userId, req.user.role]
    );

    res.json({ reminders: rows });
  } catch (err) {
    console.error('Reminders fetch error:', err);
    res.status(500).json({ message: 'Failed to fetch reminders' });
  }
});

// ==========================================
// INVOICES & WON LEADS (SURFSYNC SALES CRM)
// ==========================================

async function ensureInvoicesTable() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS invoices (
        id INT AUTO_INCREMENT PRIMARY KEY,
        company_id INT NOT NULL,
        lead_id INT NOT NULL,
        created_by INT NULL,
        invoice_no VARCHAR(60) NOT NULL,
        invoice_date DATE NOT NULL,
        due_date DATE NOT NULL,
        client_name VARCHAR(150) NOT NULL,
        client_phone VARCHAR(50) NULL,
        client_email VARCHAR(150) NULL,
        place_of_supply VARCHAR(100) NULL,
        service_name VARCHAR(255) NOT NULL,
        sac_code VARCHAR(30) NULL DEFAULT '8965',
        rate DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        tax_percent DECIMAL(5, 2) NOT NULL DEFAULT 18.00,
        tax_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        cgst_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        sgst_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        igst_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        is_interstate TINYINT(1) NOT NULL DEFAULT 0,
        total_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        received_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        balance_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
        amount_in_words VARCHAR(255) NULL,
        bank_name VARCHAR(100) NULL DEFAULT 'State Bank of India',
        bank_account_name VARCHAR(150) NULL DEFAULT 'SURFSYNC INFOTECH PVT. LTD',
        bank_account_no VARCHAR(60) NULL DEFAULT '45182936194',
        bank_ifsc VARCHAR(40) NULL DEFAULT 'SBIN0001483',
        bank_branch VARCHAR(100) NULL DEFAULT 'LAL GANJ',
        terms TEXT NULL,
        status ENUM('draft', 'sent', 'paid', 'partially_paid', 'cancelled') NOT NULL DEFAULT 'sent',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_inv_company (company_id),
        INDEX idx_inv_lead (lead_id),
        INDEX idx_inv_created_by (created_by)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);
  } catch (err) {
    console.error('ensureInvoicesTable error:', err.message);
  }
}

// Convert numbers into Indian Rupees in words
function numberToIndianWords(num) {
  const nVal = Math.round(Number(num) || 0);
  if (nVal === 0) return 'Zero Rupees';
  const a = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const b = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const n = ('000000000' + nVal).substr(-9).match(/^(\d{2})(\d{2})(\d{2})(\d{1})(\d{2})$/);
  if (!n) return `${nVal} Rupees`;
  let str = '';
  str += Number(n[1]) !== 0 ? (a[Number(n[1])] || b[n[1][0]] + ' ' + a[n[1][1]]) + ' Crore ' : '';
  str += Number(n[2]) !== 0 ? (a[Number(n[2])] || b[n[2][0]] + ' ' + a[n[2][1]]) + ' Lakh ' : '';
  str += Number(n[3]) !== 0 ? (a[Number(n[3])] || b[n[3][0]] + ' ' + a[n[3][1]]) + ' Thousand ' : '';
  str += Number(n[4]) !== 0 ? (a[Number(n[4])] || b[n[4][0]] + ' ' + a[n[4][1]]) + ' Hundred ' : '';
  str += Number(n[5]) !== 0 ? ((str !== '') ? 'and ' : '') + (a[Number(n[5])] || b[n[5][0]] + ' ' + a[n[5][1]]) : '';
  return str.trim() + ' Rupees';
}

// 1. Get won leads ready for invoice
router.get('/won-leads', async (req, res) => {
  try {
    await ensureInvoicesTable();
    const companyId = req.companyId;

    const [rows] = await pool.query(
      `SELECT l.id, l.name, l.phone, l.email, l.lead_company, l.deal_value, l.notes,
              l.quotation_services, l.status, l.created_at, l.updated_at,
              COALESCE((SELECT COUNT(*) FROM invoices inv WHERE inv.lead_id = l.id), 0) AS invoice_count,
              (SELECT inv.invoice_no FROM invoices inv WHERE inv.lead_id = l.id ORDER BY inv.id DESC LIMIT 1) AS last_invoice_no
       FROM leads l
       WHERE l.company_id = ? AND l.status = 'won'
       ORDER BY l.updated_at DESC`,
      [companyId]
    );

    res.json({ won_leads: rows });
  } catch (err) {
    console.error('Fetch won leads error:', err);
    res.status(500).json({ message: 'Failed to fetch won leads' });
  }
});

// 2. Get list of generated invoices
router.get('/invoices', async (req, res) => {
  try {
    await ensureInvoicesTable();
    const companyId = req.companyId;

    const [rows] = await pool.query(
      `SELECT inv.*, l.name AS original_lead_name, l.lead_company
       FROM invoices inv
       LEFT JOIN leads l ON l.id = inv.lead_id
       WHERE inv.company_id = ?
       ORDER BY inv.id DESC`,
      [companyId]
    );

    res.json({ invoices: rows });
  } catch (err) {
    console.error('Fetch invoices error:', err);
    res.status(500).json({ message: 'Failed to fetch invoices' });
  }
});

// 3. Create a new invoice (STRICTLY for won leads)
router.post('/invoices', async (req, res) => {
  try {
    await ensureInvoicesTable();
    const companyId = req.companyId;
    const userId = req.user?.id || null;

    const {
      lead_id,
      service_name,
      sac_code = '8965',
      rate = 0,
      tax_percent = 18,
      is_interstate = false,
      received_amount = 0,
      invoice_date,
      due_date,
      place_of_supply = 'Bihar',
      client_name,
      client_phone,
      client_email,
      terms,
    } = req.body;

    if (!lead_id) {
      return res.status(400).json({ message: 'Lead ID is required' });
    }

    // Verify lead exists and IS WON
    const [[lead]] = await pool.query(
      `SELECT * FROM leads WHERE id = ? AND company_id = ? LIMIT 1`,
      [lead_id, companyId]
    );

    if (!lead) {
      return res.status(404).json({ message: 'Lead not found in this company' });
    }

    if (lead.status !== 'won') {
      return res.status(400).json({ message: 'Invoices can ONLY be created for leads with status "won"' });
    }

    // Generate sequential Invoice No (e.g., INV-541 or 541)
    const [[lastInv]] = await pool.query(
      `SELECT invoice_no FROM invoices WHERE company_id = ? ORDER BY id DESC LIMIT 1`,
      [companyId]
    );

    let nextNumber = 541; // Default initial number matching sample template
    if (lastInv && lastInv.invoice_no) {
      const match = String(lastInv.invoice_no).match(/(\d+)/);
      if (match) {
        nextNumber = parseInt(match[1], 10) + 1;
      }
    }
    const invoiceNo = String(nextNumber);

    const baseRate = parseFloat(rate) || 0;
    const taxPct = parseFloat(tax_percent) || 18;
    const taxAmt = Math.round((baseRate * (taxPct / 100)) * 100) / 100;
    const totalAmt = Math.round((baseRate + taxAmt) * 100) / 100;
    const recAmt = parseFloat(received_amount) || 0;
    const balAmt = Math.max(0, Math.round((totalAmt - recAmt) * 100) / 100);

    let cgst = 0;
    let sgst = 0;
    let igst = 0;
    if (is_interstate) {
      igst = taxAmt;
    } else {
      cgst = Math.round((taxAmt / 2) * 100) / 100;
      sgst = Math.round((taxAmt - cgst) * 100) / 100;
    }

    const words = numberToIndianWords(totalAmt);

    const invDate = invoice_date || new Date().toISOString().slice(0, 10);
    // Due date defaults to 7 days from invoice date
    let dDate = due_date;
    if (!dDate) {
      const d = new Date(invDate);
      d.setDate(d.getDate() + 7);
      dDate = d.toISOString().slice(0, 10);
    }

    const cName = client_name || lead.name;
    const cPhone = client_phone || lead.phone;
    const cEmail = client_email || lead.email;

    const defaultTerms = `1. Payment must be made within the due date mentioned on the invoice.\n2. Deliverables, source code, and ownership rights will be transferred only after full payment is received.\n3. Any work beyond the agreed scope shall be charged additionally.\n4. Payments once made are non-refundable.\n5. All disputes shall be subject to the jurisdiction of Patna, Bihar.`;

    const [result] = await pool.query(
      `INSERT INTO invoices 
       (company_id, lead_id, created_by, invoice_no, invoice_date, due_date, client_name, client_phone, client_email,
        place_of_supply, service_name, sac_code, rate, tax_percent, tax_amount, cgst_amount, sgst_amount, igst_amount,
        is_interstate, total_amount, received_amount, balance_amount, amount_in_words, terms, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sent')`,
      [
        companyId,
        lead_id,
        userId,
        invoiceNo,
        invDate,
        dDate,
        cName,
        cPhone,
        cEmail,
        place_of_supply || 'Bihar',
        service_name || lead.quotation_services || 'Software & Digital Services',
        sac_code || '8965',
        baseRate,
        taxPct,
        taxAmt,
        cgst,
        sgst,
        igst,
        is_interstate ? 1 : 0,
        totalAmt,
        recAmt,
        balAmt,
        words,
        terms || defaultTerms,
      ]
    );

    const [[createdInvoice]] = await pool.query(
      `SELECT * FROM invoices WHERE id = ?`,
      [result.insertId]
    );

    res.status(201).json({
      success: true,
      message: `Invoice #${invoiceNo} created successfully!`,
      invoice: createdInvoice,
    });
  } catch (err) {
    console.error('Create invoice error:', err);
    res.status(500).json({ message: err.message || 'Failed to create invoice' });
  }
});

// 4. Get invoice details by ID
router.get('/invoices/:id', async (req, res) => {
  try {
    const companyId = req.companyId;
    const [[invoice]] = await pool.query(
      `SELECT inv.*, l.name AS lead_name, l.phone AS lead_phone, l.lead_company,
              c.name AS company_name, c.email AS company_email, c.phone AS company_phone
       FROM invoices inv
       LEFT JOIN leads l ON l.id = inv.lead_id
       LEFT JOIN companies c ON c.id = inv.company_id
       WHERE inv.id = ? AND inv.company_id = ?
       LIMIT 1`,
      [req.params.id, companyId]
    );

    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    res.json({ invoice });
  } catch (err) {
    console.error('Fetch invoice by id error:', err);
    res.status(500).json({ message: 'Failed to fetch invoice details' });
  }
});

// 5. Delete invoice
router.delete('/invoices/:id', async (req, res) => {
  try {
    const companyId = req.companyId;
    await pool.query(
      `DELETE FROM invoices WHERE id = ? AND company_id = ?`,
      [req.params.id, companyId]
    );
    res.json({ success: true, message: 'Invoice deleted successfully' });
  } catch (err) {
    console.error('Delete invoice error:', err);
    res.status(500).json({ message: 'Failed to delete invoice' });
  }
});

module.exports = router;
