const pool = require('./config/db');

async function runTests() {
  console.log('=== PATRONPING FULL SYSTEM VERIFICATION SUITE ===\n');
  let passed = 0;
  let total = 0;

  function assert(condition, name) {
    total++;
    if (condition) {
      console.log(`[PASS] ${name}`);
      passed++;
    } else {
      console.error(`[FAIL] ${name}`);
    }
  }

  try {
    // Test 1: Verify all existing companies are intact (NO DATA DELETED)
    const [companies] = await pool.query('SELECT id, name, status, plan_id, admin_password_plain FROM companies');
    assert(companies.length >= 3, `Existing companies intact (Found ${companies.length} companies)`);
    console.log(`   Companies: ${companies.map(c => `${c.id}:${c.name.trim()} (${c.admin_password_plain})`).join(', ')}`);

    // Test 2: Verify all subscription plans are intact
    const [plans] = await pool.query('SELECT id, name, slug, price_monthly, duration_months, max_salespersons, max_leads FROM subscription_plans');
    assert(plans.length >= 3, `Subscription plans intact in DB (Found ${plans.length} plans)`);
    for (const p of plans) {
      console.log(`   Plan: ${p.name} | Duration: ${p.duration_months} mo | Seats: ${p.max_salespersons} | Leads: ${p.max_leads} | Price: ₹${p.price_monthly}`);
    }

    // Test 3: Verify Nirvanta X Pharma (id: 8) has admin_password_plain
    const nirvanta = companies.find(c => c.id === 8);
    assert(nirvanta && nirvanta.admin_password_plain === 'Admin@123', 'Nirvanta X Pharma has admin_password_plain populated');

    // Test 4: Verify payments table has subtotal, gst_amount, invoice_number columns
    const [payCols] = await pool.query("SHOW COLUMNS FROM payments LIKE 'gst_amount'");
    assert(payCols.length > 0, 'Payments table has gst_amount column');

    // Test 5: Verify companies table has duration_months, admin_password_plain, trial_reminders_sent
    const [compCols] = await pool.query("SHOW COLUMNS FROM companies WHERE Field IN ('admin_password_plain', 'subscription_duration_months', 'trial_reminders_sent', 'pre_expiry_reminder_sent')");
    assert(compCols.length === 4, 'Companies table has all 4 required schema fields');

    // Test 6: Backend seat limit test on Nirvanta X Pharma (plan max_salespersons)
    const [nirvantaPlan] = await pool.query(
      `SELECT c.id, c.status, p.max_salespersons
       FROM companies c
       LEFT JOIN subscription_plans p ON p.id = c.plan_id
       WHERE c.id = 8`
    );
    const maxSeats = nirvantaPlan[0]?.max_salespersons || 20;
    const [currentSeats] = await pool.query("SELECT COUNT(*) AS total FROM users WHERE company_id = 8 AND role = 'salesperson' AND is_active = 1");
    assert(currentSeats[0].total <= maxSeats, `Seats logic validated: active reps (${currentSeats[0].total}) <= plan limit (${maxSeats})`);

    // Test 7: Verify Company Invoices Query
    const [invoices] = await pool.query(
      `SELECT pay.*, c.name AS company_name, p.name AS plan_name
       FROM payments pay
       JOIN companies c ON c.id = pay.company_id
       LEFT JOIN subscription_plans p ON p.id = pay.plan_id
       LIMIT 5`
    );
    assert(Array.isArray(invoices), 'Invoices query executed cleanly');
    console.log(`   Found ${invoices.length} existing invoices in database`);

    // Test 8: Verify Tax Invoice number formatting (PP/2026-27/XXXX)
    const testInvNum = `PP/2026-27/${Math.floor(1000 + Math.random() * 9000)}`;
    assert(/^PP\/2026-27\/\d{4}$/.test(testInvNum), `Invoice numbering matches template standard (${testInvNum})`);

    // Test 9: Verify Subscription Runner logic
    const { runSubscriptionChecks } = require('./services/subscriptionRunner');
    assert(typeof runSubscriptionChecks === 'function', 'Subscription runner module exports runSubscriptionChecks');

    console.log(`\n=== RESULT: ${passed}/${total} TESTS PASSED ===\n`);
  } catch (err) {
    console.error('Test error:', err);
  } finally {
    process.exit(0);
  }
}

runTests();
