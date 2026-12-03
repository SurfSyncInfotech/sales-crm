const pool = require('../config/db');
const {
  sendSubscriptionPreExpiryReminder,
  sendTrialFollowupEmail,
} = require('./mailer');

/**
 * Run subscription expiry checks and trial follow-up funnels
 */
async function runSubscriptionChecks() {
  try {
    const frontendBase = process.env.FRONTEND_URL || 'http://localhost:5173';

    // 1. Process 7-day Pre-Expiry Reminders for Active Companies
    const [activeToRemind] = await pool.query(
      `SELECT c.id, c.name, c.email, c.slug, c.subscription_end, p.name AS plan_name
       FROM companies c
       LEFT JOIN subscription_plans p ON p.id = c.plan_id
       WHERE c.status = 'active'
         AND c.pre_expiry_reminder_sent = 0
         AND c.subscription_end IS NOT NULL
         AND DATEDIFF(c.subscription_end, CURDATE()) <= 7
         AND DATEDIFF(c.subscription_end, CURDATE()) >= 0`
    );

    for (const comp of activeToRemind) {
      try {
        const invoicesUrl = `${frontendBase}/${comp.slug || 'company'}/invoices`;
        await sendSubscriptionPreExpiryReminder({
          to: comp.email,
          companyName: comp.name,
          planName: comp.plan_name || 'Standard Plan',
          expiryDate: new Date(comp.subscription_end).toLocaleDateString('en-IN'),
          invoicesUrl,
        });

        await pool.query('UPDATE companies SET pre_expiry_reminder_sent = 1 WHERE id = ?', [comp.id]);
        console.log(`[SubscriptionRunner] Sent 7-day pre-expiry email to ${comp.name} (${comp.email})`);
      } catch (err) {
        console.error(`[SubscriptionRunner] Error sending pre-expiry to ${comp.name}:`, err.message);
      }
    }

    // 2. Process Post-Trial Expiry Follow-ups: Day 5, 7, 15, 30
    const [expiredTrials] = await pool.query(
      `SELECT c.id, c.name, c.email, c.slug, c.status, c.plan_id, c.subscription_end, c.trial_reminders_sent,
              DATEDIFF(CURDATE(), c.subscription_end) AS days_since_expiry
       FROM companies c
       WHERE c.subscription_end IS NOT NULL
         AND DATEDIFF(CURDATE(), c.subscription_end) >= 5
         AND (c.status = 'trial' OR c.status = 'expired' OR c.status = 'suspended')`
    );

    for (const comp of expiredTrials) {
      // Mandatory Stop Condition: If company has purchased a plan or is active, stop reminders immediately!
      if (comp.status === 'active' || comp.plan_id) {
        continue;
      }

      let sentList = [];
      try {
        sentList = typeof comp.trial_reminders_sent === 'string'
          ? JSON.parse(comp.trial_reminders_sent)
          : (comp.trial_reminders_sent || []);
      } catch (_) {
        sentList = [];
      }
      if (!Array.isArray(sentList)) sentList = [];

      const days = Number(comp.days_since_expiry || 0);
      let reminderToSend = null;

      if (days >= 30 && !sentList.includes(4)) {
        reminderToSend = { num: 4, days: 30 };
      } else if (days >= 15 && !sentList.includes(3)) {
        reminderToSend = { num: 3, days: 15 };
      } else if (days >= 7 && !sentList.includes(2)) {
        reminderToSend = { num: 2, days: 7 };
      } else if (days >= 5 && !sentList.includes(1)) {
        reminderToSend = { num: 1, days: 5 };
      }

      if (reminderToSend) {
        try {
          const plansUrl = `${frontendBase}/${comp.slug || 'company'}/login`;
          await sendTrialFollowupEmail({
            to: comp.email,
            companyName: comp.name,
            reminderNumber: reminderToSend.num,
            daysAfterExpiry: reminderToSend.days,
            plansUrl,
          });

          sentList.push(reminderToSend.num);
          await pool.query(
            'UPDATE companies SET trial_reminders_sent = ? WHERE id = ?',
            [JSON.stringify(sentList), comp.id]
          );
          console.log(`[SubscriptionRunner] Sent trial reminder #${reminderToSend.num} (${reminderToSend.days}d) to ${comp.name} (${comp.email})`);
        } catch (err) {
          console.error(`[SubscriptionRunner] Error sending trial reminder to ${comp.name}:`, err.message);
        }
      }
    }
  } catch (err) {
    console.error('[SubscriptionRunner] Execution failure:', err.message);
  }
}

function startSubscriptionScheduler() {
  // Run once shortly after startup
  setTimeout(runSubscriptionChecks, 5000);
  // Recurring check every 6 hours
  setInterval(runSubscriptionChecks, 6 * 60 * 60 * 1000);
}

module.exports = {
  runSubscriptionChecks,
  startSubscriptionScheduler,
};
