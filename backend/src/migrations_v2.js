const pool = require('./config/db');

async function run() {
  console.log('Running migrations_v2...');

  // 1. admin_password_plain in companies
  const [cPass] = await pool.query("SHOW COLUMNS FROM companies LIKE 'admin_password_plain'");
  if (cPass.length === 0) {
    await pool.query("ALTER TABLE companies ADD COLUMN admin_password_plain VARCHAR(255) NULL AFTER notes");
    console.log('✓ Added admin_password_plain to companies');
  }

  // 2. trial_reminders_sent & pre_expiry_reminder_sent in companies
  const [cTrialRem] = await pool.query("SHOW COLUMNS FROM companies LIKE 'trial_reminders_sent'");
  if (cTrialRem.length === 0) {
    await pool.query("ALTER TABLE companies ADD COLUMN trial_reminders_sent JSON NULL");
    console.log('✓ Added trial_reminders_sent to companies');
  }

  const [cExpRem] = await pool.query("SHOW COLUMNS FROM companies LIKE 'pre_expiry_reminder_sent'");
  if (cExpRem.length === 0) {
    await pool.query("ALTER TABLE companies ADD COLUMN pre_expiry_reminder_sent TINYINT(1) DEFAULT 0");
    console.log('✓ Added pre_expiry_reminder_sent to companies');
  }

  // 3. payments columns for invoice design template: subtotal, gst_amount, plan_duration_months, billing_period_start, billing_period_end, invoice_status
  const [pSub] = await pool.query("SHOW COLUMNS FROM payments LIKE 'subtotal'");
  if (pSub.length === 0) {
    await pool.query("ALTER TABLE payments ADD COLUMN subtotal DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER amount");
    console.log('✓ Added subtotal to payments');
  }

  const [pGst] = await pool.query("SHOW COLUMNS FROM payments LIKE 'gst_amount'");
  if (pGst.length === 0) {
    await pool.query("ALTER TABLE payments ADD COLUMN gst_amount DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER subtotal");
    console.log('✓ Added gst_amount to payments');
  }

  const [pDur] = await pool.query("SHOW COLUMNS FROM payments LIKE 'plan_duration_months'");
  if (pDur.length === 0) {
    await pool.query("ALTER TABLE payments ADD COLUMN plan_duration_months INT DEFAULT 1 AFTER billing_cycle");
    console.log('✓ Added plan_duration_months to payments');
  }

  const [pStart] = await pool.query("SHOW COLUMNS FROM payments LIKE 'billing_period_start'");
  if (pStart.length === 0) {
    await pool.query("ALTER TABLE payments ADD COLUMN billing_period_start DATE NULL AFTER due_date");
    console.log('✓ Added billing_period_start to payments');
  }

  const [pEnd] = await pool.query("SHOW COLUMNS FROM payments LIKE 'billing_period_end'");
  if (pEnd.length === 0) {
    await pool.query("ALTER TABLE payments ADD COLUMN billing_period_end DATE NULL AFTER billing_period_start");
    console.log('✓ Added billing_period_end to payments');
  }

  // Populate any existing company's admin_password_plain with a default if null so it displays nicely
  await pool.query("UPDATE companies SET admin_password_plain = 'Admin@123' WHERE admin_password_plain IS NULL");

  console.log('All migrations_v2 executed successfully!');
  process.exit(0);
}

run().catch(err => {
  console.error('Migration failed:', err);
  process.exit(1);
});
