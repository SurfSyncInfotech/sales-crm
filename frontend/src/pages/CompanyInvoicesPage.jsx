import React, { useEffect, useState, useMemo } from 'react';
import {
  Receipt,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  Eye,
  RefreshCw,
  Printer,
  ShieldCheck,
  Building2,
} from 'lucide-react';
import { companyPortalApi } from '../api/client';
import InvoiceDetailModal from '../components/InvoiceDetailModal';

function money(n) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(n || 0));
}

function formatDate(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function CompanyInvoicesPage() {
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [planFilter, setPlanFilter] = useState('all');
  const [activeInvoice, setActiveInvoice] = useState(null);

  const loadInvoices = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await companyPortalApi.invoices();
      setInvoices(res.invoices || []);
    } catch (err) {
      console.error(err);
      setError(err.message || 'Failed to load company invoices');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadInvoices();
  }, []);

  const stats = useMemo(() => {
    let paidCount = 0;
    let pendingCount = 0;
    let overdueCount = 0;
    let totalPaid = 0;

    for (const inv of invoices) {
      const isPaid = inv.status === 'paid';
      const isOverdue = !isPaid && inv.due_date && new Date(inv.due_date) < new Date();
      if (isPaid) {
        paidCount++;
        totalPaid += Number(inv.amount || 0);
      } else if (isOverdue) {
        overdueCount++;
      } else {
        pendingCount++;
      }
    }
    return { paidCount, pendingCount, overdueCount, totalPaid };
  }, [invoices]);

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      const isPaid = inv.status === 'paid';
      const isOverdue = !isPaid && inv.due_date && new Date(inv.due_date) < new Date();

      if (statusFilter === 'paid' && !isPaid) return false;
      if (statusFilter === 'pending' && (isPaid || isOverdue)) return false;
      if (statusFilter === 'overdue' && !isOverdue) return false;

      if (planFilter !== 'all') {
        const plan = (inv.plan_name || '').toLowerCase();
        if (!plan.includes(planFilter.toLowerCase())) return false;
      }

      if (search.trim()) {
        const q = search.toLowerCase();
        const num = (inv.invoice_number || '').toLowerCase();
        const plan = (inv.plan_name || '').toLowerCase();
        if (!num.includes(q) && !plan.includes(q)) return false;
      }
      return true;
    });
  }, [invoices, statusFilter, search]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', padding: '4px 0' }}>
      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '12px' }}>
        <div>
          <h1 style={{ margin: 0, fontSize: '22px', fontWeight: 900, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Receipt size={24} color="#07A96A" /> Company Invoices & Billing
          </h1>
          <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#64748B' }}>
            Official Tax Invoices, payment records, GST receipts, and subscription billing history.
          </p>
        </div>

        <button
          type="button"
          onClick={loadInvoices}
          disabled={loading}
          style={{
            height: '36px',
            padding: '0 14px',
            borderRadius: '9px',
            border: '1px solid #E2E8F0',
            backgroundColor: '#FFFFFF',
            color: '#334155',
            fontSize: '12.5px',
            fontWeight: 700,
            cursor: loading ? 'not-allowed' : 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
          }}
        >
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          Refresh
        </button>
      </div>

      {/* KPI Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px' }}>
        <div style={{ padding: '16px 20px', backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Paid Invoices</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: '#ECFDF5', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669' }}>
              <CheckCircle2 size={16} />
            </div>
          </div>
          <div style={{ fontSize: '24px', fontWeight: 900, color: '#059669', marginTop: '6px' }}>{stats.paidCount}</div>
          <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>Total Settled: {money(stats.totalPaid)}</div>
        </div>

        <div style={{ padding: '16px 20px', backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Awaiting Payment</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: '#FFFBEB', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#D97706' }}>
              <Clock size={16} />
            </div>
          </div>
          <div style={{ fontSize: '24px', fontWeight: 900, color: '#D97706', marginTop: '6px' }}>{stats.pendingCount}</div>
          <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>Due within configured cycle</div>
        </div>

        <div style={{ padding: '16px 20px', backgroundColor: '#FFFFFF', borderRadius: '14px', border: '1px solid #E2E8F0', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Overdue Invoices</span>
            <div style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: '#FEF2F2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#DC2626' }}>
              <AlertTriangle size={16} />
            </div>
          </div>
          <div style={{ fontSize: '24px', fontWeight: 900, color: '#DC2626', marginTop: '6px' }}>{stats.overdueCount}</div>
          <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>Past payment due date</div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div
        style={{
          padding: '12px 18px',
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          border: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '13px', fontWeight: 700, color: '#475569' }}>Filter Status:</span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            style={{
              height: '34px',
              padding: '0 12px',
              borderRadius: '8px',
              border: '1px solid #CBD5E1',
              fontSize: '13px',
              fontWeight: 600,
              color: '#1E293B',
              backgroundColor: '#FFFFFF',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="all">All Invoices</option>
            <option value="paid">Paid</option>
            <option value="pending">Awaiting Payment</option>
            <option value="overdue">Overdue</option>
          </select>

          <select
            value={planFilter}
            onChange={(e) => setPlanFilter(e.target.value)}
            style={{
              height: '34px',
              padding: '0 12px',
              borderRadius: '8px',
              border: '1px solid #CBD5E1',
              fontSize: '13px',
              fontWeight: 600,
              color: '#1E293B',
              backgroundColor: '#FFFFFF',
              outline: 'none',
              cursor: 'pointer',
            }}
          >
            <option value="all">All Plans</option>
            <option value="starter">Starter Plan</option>
            <option value="growth">Growth Plan</option>
          </select>
        </div>

        <div style={{ position: 'relative', width: '260px' }}>
          <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94A3B8' }} />
          <input
            type="text"
            placeholder="Search invoice number or plan..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{
              width: '100%',
              height: '34px',
              padding: '0 10px 0 32px',
              borderRadius: '8px',
              border: '1px solid #CBD5E1',
              fontSize: '12.5px',
              outline: 'none',
            }}
          />
        </div>
      </div>

      {error && (
        <div style={{ padding: '12px 16px', borderRadius: '10px', backgroundColor: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', fontSize: '13px' }}>
          {error}
        </div>
      )}

      {/* Invoices Table */}
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '14px',
          border: '1px solid #E2E8F0',
          overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
        }}
      >
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#64748B', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                <th style={{ padding: '12px 16px' }}>Invoice Number</th>
                <th style={{ padding: '12px 16px' }}>Purchased Plan</th>
                <th style={{ padding: '12px 16px' }}>Duration</th>
                <th style={{ padding: '12px 16px' }}>Invoice Date</th>
                <th style={{ padding: '12px 16px' }}>Due Date</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>Plan Amount</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>18% GST</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>Total Payable</th>
                <th style={{ padding: '12px 16px', textAlign: 'center' }}>Status</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredInvoices.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ padding: '40px 16px', textAlign: 'center', color: '#94A3B8' }}>
                    {loading ? 'Loading invoices...' : 'No invoices found matching your filters.'}
                  </td>
                </tr>
              ) : (
                filteredInvoices.map((inv) => {
                  const isPaid = inv.status === 'paid';
                  const isOverdue = !isPaid && inv.due_date && new Date(inv.due_date) < new Date();
                  const subtotal = Number(inv.subtotal || (Number(inv.amount || 0) / 1.18).toFixed(2));
                  const gst = Number(inv.gst_amount || (Number(inv.amount || 0) - subtotal).toFixed(2));
                  const total = Number(inv.amount || 0);
                  const duration = inv.plan_duration_months || (inv.billing_cycle === 'yearly' ? 12 : 1);

                  return (
                    <tr
                      key={inv.id}
                      style={{
                        borderBottom: '1px solid #F1F5F9',
                        transition: 'background-color 0.15s ease',
                      }}
                    >
                      <td style={{ padding: '14px 16px', fontWeight: 800, color: '#0F172A', fontFamily: 'monospace', fontSize: '13px' }}>
                        {inv.invoice_number}
                      </td>

                      <td style={{ padding: '14px 16px', fontWeight: 700, color: '#1E293B' }}>
                        {inv.plan_name || 'Standard Plan'}
                      </td>

                      <td style={{ padding: '14px 16px', color: '#475569' }}>
                        {duration} {duration === 1 ? 'Month' : 'Months'} ({inv.billing_cycle || 'monthly'})
                      </td>

                      <td style={{ padding: '14px 16px', color: '#64748B', whiteSpace: 'nowrap' }}>
                        {formatDate(inv.created_at)}
                      </td>

                      <td style={{ padding: '14px 16px', color: isOverdue ? '#DC2626' : '#64748B', fontWeight: isOverdue ? 700 : 500, whiteSpace: 'nowrap' }}>
                        {formatDate(inv.due_date)}
                      </td>

                      <td style={{ padding: '14px 16px', textAlign: 'right', color: '#475569' }}>
                        {money(subtotal)}
                      </td>

                      <td style={{ padding: '14px 16px', textAlign: 'right', color: '#475569' }}>
                        {money(gst)}
                      </td>

                      <td style={{ padding: '14px 16px', textAlign: 'right', fontWeight: 900, color: '#0F172A' }}>
                        {money(total)}
                      </td>

                      <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                        {isPaid && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 10px', borderRadius: '999px', backgroundColor: '#ECFDF5', color: '#059669', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase' }}>
                            <CheckCircle2 size={12} /> Paid
                          </span>
                        )}
                        {!isPaid && !isOverdue && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 10px', borderRadius: '999px', backgroundColor: '#FFFBEB', color: '#D97706', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase' }}>
                            <Clock size={12} /> Awaiting
                          </span>
                        )}
                        {isOverdue && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '3px 10px', borderRadius: '999px', backgroundColor: '#FEF2F2', color: '#DC2626', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase' }}>
                            <AlertTriangle size={12} /> Overdue
                          </span>
                        )}
                      </td>

                      <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => setActiveInvoice(inv)}
                          style={{
                            height: '28px',
                            padding: '0 10px',
                            borderRadius: '6px',
                            border: '1px solid #CBD5E1',
                            backgroundColor: '#FFFFFF',
                            color: '#0F172A',
                            fontSize: '11.5px',
                            fontWeight: 700,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <Eye size={13} />
                          View Invoice
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Invoice Detail & Print Modal */}
      {activeInvoice && (
        <InvoiceDetailModal
          invoice={activeInvoice}
          onClose={() => setActiveInvoice(null)}
          isSuperadmin={false}
        />
      )}
    </div>
  );
}
