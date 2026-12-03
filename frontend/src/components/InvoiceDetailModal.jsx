import React, { useRef } from 'react';
import { X, Printer, CheckCircle2, Clock, AlertTriangle, ShieldCheck, Download } from 'lucide-react';

function money(n) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(Number(n || 0));
}

function formatDate(val) {
  if (!val) return '—';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return String(val).slice(0, 10);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function InvoiceDetailModal({ invoice, onClose, onMarkPaid, isSuperadmin = false, busy = false }) {
  const printRef = useRef(null);

  if (!invoice) return null;

  const isPaid = invoice.status === 'paid';
  const isOverdue = !isPaid && invoice.due_date && new Date(invoice.due_date) < new Date();
  const statusType = isPaid ? 'paid' : isOverdue ? 'overdue' : 'awaiting';

  const gstRate = Number(invoice.gst_rate ?? 18);
  const subtotal = Number(invoice.subtotal || (Number(invoice.amount || 0) / (1 + gstRate / 100)).toFixed(2));
  const gstAmount = Number(invoice.gst_amount || (Number(invoice.amount || 0) - subtotal).toFixed(2));
  const totalAmount = Number(invoice.amount || (subtotal + gstAmount).toFixed(2));
  const durationMonths = invoice.plan_duration_months || (invoice.billing_cycle === 'yearly' ? 12 : 1);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(4px)',
        zIndex: 99999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        overflowY: 'auto',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '820px',
          backgroundColor: '#FFFFFF',
          borderRadius: '16px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '92vh',
        }}
      >
        {/* Top Actions Bar (Non-printing) */}
        <div
          className="no-print"
          style={{
            padding: '14px 24px',
            backgroundColor: '#0F172A',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.05em', textTransform: 'uppercase', color: '#94A3B8' }}>
              Tax Invoice Preview
            </span>
            <span style={{ fontSize: '12px', color: '#64748B' }}>•</span>
            <span style={{ fontSize: '13px', fontWeight: 700, color: '#38BDF8' }}>{invoice.invoice_number}</span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            {isSuperadmin && !isPaid && onMarkPaid && (
              <button
                type="button"
                onClick={() => onMarkPaid(invoice.id)}
                disabled={busy}
                style={{
                  height: '32px',
                  padding: '0 12px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#10B981',
                  color: '#FFFFFF',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: busy ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <CheckCircle2 size={14} />
                Mark as Paid
              </button>
            )}

            <button
              type="button"
              onClick={handlePrint}
              style={{
                height: '32px',
                padding: '0 12px',
                borderRadius: '8px',
                border: '1px solid #334155',
                backgroundColor: '#1E293B',
                color: '#E2E8F0',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Printer size={14} />
              Print / Save PDF
            </button>

            <button
              type="button"
              onClick={onClose}
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#1E293B',
                color: '#94A3B8',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Printable Invoice Sheet */}
        <div
          ref={printRef}
          style={{
            padding: '36px 40px',
            overflowY: 'auto',
            fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
            color: '#1E293B',
            backgroundColor: '#FFFFFF',
          }}
        >
          {/* Header Row */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <img
                  src="/patronping-logo.png"
                  alt="PatronPing"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                  style={{ height: '32px', width: 'auto' }}
                />
                <span style={{ fontSize: '22px', fontWeight: 900, color: '#0F172A', letterSpacing: '-0.02em' }}>
                  PatronPing
                </span>
              </div>
              <div style={{ fontSize: '12px', color: '#64748B', fontWeight: 600 }}>
                Enterprise Sales CRM & Official Meta WhatsApp Hub
              </div>
              <div style={{ fontSize: '11px', color: '#94A3B8', marginTop: '2px' }}>
                Operated by SurfSync Infotech Pvt. Ltd. · GSTIN: 27AATCS9824L1ZK
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '20px', fontWeight: 900, letterSpacing: '0.05em', color: '#0F172A' }}>
                TAX INVOICE
              </div>
              <div style={{ fontSize: '13px', fontWeight: 700, color: '#07A96A', marginTop: '2px' }}>
                {invoice.invoice_number}
              </div>
              <div style={{ marginTop: '8px' }}>
                {statusType === 'paid' && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 12px',
                      borderRadius: '9999px',
                      backgroundColor: '#ECFDF5',
                      color: '#059669',
                      border: '1px solid #A7F3D0',
                      fontSize: '12px',
                      fontWeight: 800,
                      letterSpacing: '0.03em',
                      textTransform: 'uppercase',
                    }}
                  >
                    <CheckCircle2 size={13} /> PAID
                  </span>
                )}
                {statusType === 'awaiting' && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 12px',
                      borderRadius: '9999px',
                      backgroundColor: '#FFFBEB',
                      color: '#D97706',
                      border: '1px solid #FDE68A',
                      fontSize: '12px',
                      fontWeight: 800,
                      letterSpacing: '0.03em',
                      textTransform: 'uppercase',
                    }}
                  >
                    <Clock size={13} /> Awaiting Payment
                  </span>
                )}
                {statusType === 'overdue' && (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 12px',
                      borderRadius: '9999px',
                      backgroundColor: '#FEF2F2',
                      color: '#DC2626',
                      border: '1px solid #FECACA',
                      fontSize: '12px',
                      fontWeight: 800,
                      letterSpacing: '0.03em',
                      textTransform: 'uppercase',
                    }}
                  >
                    <AlertTriangle size={13} /> Overdue
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Amount Due Box */}
          <div
            style={{
              padding: '18px 24px',
              borderRadius: '12px',
              marginBottom: '24px',
              backgroundColor: statusType === 'paid' ? '#F0FDF4' : statusType === 'overdue' ? '#FEF2F2' : '#FFFDF5',
              border: statusType === 'paid' ? '1px solid #BBF7D0' : statusType === 'overdue' ? '1px solid #FECACA' : '1px solid #FDE68A',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div style={{ fontSize: '11.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: statusType === 'paid' ? '#166534' : statusType === 'overdue' ? '#991B1B' : '#92400E' }}>
                {statusType === 'paid' ? 'Total Amount Paid' : 'Total Amount Due'}
              </div>
              <div style={{ fontSize: '26px', fontWeight: 900, color: statusType === 'paid' ? '#15803D' : statusType === 'overdue' ? '#B91C1C' : '#B45309', marginTop: '2px' }}>
                {money(totalAmount)}
              </div>
            </div>

            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: '12px', color: '#64748B', fontWeight: 600 }}>
                {statusType === 'paid' ? 'Payment Date' : 'Due Date'}
              </div>
              <div style={{ fontSize: '14px', fontWeight: 800, color: '#1E293B', marginTop: '2px' }}>
                {formatDate(statusType === 'paid' ? (invoice.paid_at || invoice.created_at) : invoice.due_date)}
              </div>
            </div>
          </div>

          {/* 4 Metadata Cards Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '12px', marginBottom: '28px' }}>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: '10.5px', color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>Invoice Date</div>
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#1E293B', marginTop: '4px' }}>
                {formatDate(invoice.created_at)}
              </div>
            </div>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: '10.5px', color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>Due Date</div>
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#1E293B', marginTop: '4px' }}>
                {formatDate(invoice.due_date)}
              </div>
            </div>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: '10.5px', color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>Plan · Duration</div>
              <div style={{ fontSize: '13px', fontWeight: 800, color: '#1E293B', marginTop: '4px', textTransform: 'capitalize' }}>
                {invoice.plan_name || 'CRM Plan'} ({durationMonths} {durationMonths === 1 ? 'Month' : 'Months'})
              </div>
            </div>
            <div style={{ padding: '12px', borderRadius: '10px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
              <div style={{ fontSize: '10.5px', color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>Billing Period</div>
              <div style={{ fontSize: '12px', fontWeight: 700, color: '#1E293B', marginTop: '4px' }}>
                {formatDate(invoice.billing_period_start || invoice.created_at)} - {formatDate(invoice.billing_period_end || invoice.due_date)}
              </div>
            </div>
          </div>

          {/* Billed By & Billed To */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '28px', paddingBottom: '20px', borderBottom: '1px solid #E2E8F0' }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748B', marginBottom: '6px' }}>
                Billed By (Provider)
              </div>
              <div style={{ fontWeight: 800, fontSize: '14px', color: '#0F172A' }}>SurfSync Infotech Pvt. Ltd.</div>
              <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>Product: PatronPing AI Sales Hub</div>
              <div style={{ fontSize: '12px', color: '#475569' }}>GSTIN: 27AATCS9824L1ZK · SAC: 998313</div>
              <div style={{ fontSize: '12px', color: '#475569' }}>Email: billing@patronping.com / aditi@surfsyncinfotech.in</div>
              <div style={{ fontSize: '12px', color: '#475569' }}>Pune, Maharashtra, India - 411045</div>
            </div>

            <div>
              <div style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: '#64748B', marginBottom: '6px' }}>
                Billed To (Customer)
              </div>
              <div style={{ fontWeight: 800, fontSize: '14px', color: '#0F172A' }}>
                {invoice.company_name || 'Customer Organization'}
              </div>
              {invoice.company_email && (
                <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                  Email: {invoice.company_email}
                </div>
              )}
              {invoice.company_phone && (
                <div style={{ fontSize: '12px', color: '#475569' }}>Phone: {invoice.company_phone}</div>
              )}
              <div style={{ fontSize: '12px', color: '#475569' }}>
                Location: {[invoice.company_city, invoice.company_state].filter(Boolean).join(', ') || 'India'}
              </div>
              <div style={{ fontSize: '12px', color: '#475569' }}>
                Status: <strong style={{ textTransform: 'capitalize' }}>{invoice.company_status || 'Active'}</strong>
              </div>
            </div>
          </div>

          {/* Itemized SAC Table */}
          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '24px' }}>
            <thead>
              <tr style={{ backgroundColor: '#0F172A', color: '#FFFFFF', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                <th style={{ padding: '10px 12px', textAlign: 'left', width: '30px', borderRadius: '6px 0 0 6px' }}>#</th>
                <th style={{ padding: '10px 12px', textAlign: 'left' }}>Item & Description</th>
                <th style={{ padding: '10px 12px', textAlign: 'center', width: '80px' }}>SAC</th>
                <th style={{ padding: '10px 12px', textAlign: 'center', width: '90px' }}>Duration</th>
                <th style={{ padding: '10px 12px', textAlign: 'right', width: '100px' }}>Rate</th>
                <th style={{ padding: '10px 12px', textAlign: 'center', width: '70px' }}>GST</th>
                <th style={{ padding: '10px 12px', textAlign: 'right', width: '110px', borderRadius: '0 6px 6px 0' }}>Amount (INR)</th>
              </tr>
            </thead>
            <tbody>
              <tr style={{ borderBottom: '1px solid #E2E8F0', fontSize: '12.5px' }}>
                <td style={{ padding: '14px 12px', color: '#64748B' }}>1</td>
                <td style={{ padding: '14px 12px' }}>
                  <div style={{ fontWeight: 800, color: '#0F172A' }}>
                    PatronPing Subscription ({invoice.plan_name || 'Standard'} Plan)
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748B', marginTop: '2px' }}>
                    Sales Management, Pipeline Automation, AI Voice Agent & Official Meta WhatsApp API
                  </div>
                </td>
                <td style={{ padding: '14px 12px', textAlign: 'center', color: '#475569', fontWeight: 600 }}>998313</td>
                <td style={{ padding: '14px 12px', textAlign: 'center', color: '#475569', fontWeight: 700 }}>
                  {durationMonths} {durationMonths === 1 ? 'Month' : 'Months'}
                </td>
                <td style={{ padding: '14px 12px', textAlign: 'right', color: '#0F172A', fontWeight: 700 }}>
                  {money(subtotal)}
                </td>
                <td style={{ padding: '14px 12px', textAlign: 'center', color: '#475569' }}>{gstRate}%</td>
                <td style={{ padding: '14px 12px', textAlign: 'right', color: '#0F172A', fontWeight: 800 }}>
                  {money(subtotal)}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Breakdown / Calculation Box */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '28px' }}>
            <div style={{ width: '280px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#475569' }}>
                <span>Subtotal (Net):</span>
                <span style={{ fontWeight: 700, color: '#0F172A' }}>{money(subtotal)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#475569' }}>
                <span>GST ({gstRate}% IGST / CGST+SGST):</span>
                <span style={{ fontWeight: 700, color: '#0F172A' }}>{money(gstAmount)}</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '15px',
                  fontWeight: 900,
                  color: '#0F172A',
                  paddingTop: '8px',
                  borderTop: '2px solid #0F172A',
                  marginTop: '4px',
                }}
              >
                <span>Total Payable:</span>
                <span style={{ color: '#07A96A' }}>{money(totalAmount)}</span>
              </div>
            </div>
          </div>

          {/* Bank / UPI / Payment Info Footer */}
          <div
            style={{
              padding: '16px 20px',
              borderRadius: '10px',
              backgroundColor: '#F8FAFC',
              border: '1px solid #E2E8F0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '11.5px',
              color: '#475569',
            }}
          >
            <div>
              <div style={{ fontWeight: 800, color: '#0F172A', marginBottom: '3px' }}>Banking & UPI Remittance Details</div>
              <div>Bank: HDFC Bank Ltd. · A/C Name: SurfSync Infotech Pvt. Ltd.</div>
              <div>A/C No: 50200084920194 · IFSC: HDFC0001811 · UPI ID: surfsync@hdfcbank</div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldCheck size={28} color="#07A96A" />
              <div style={{ fontSize: '10.5px', color: '#64748B', maxWidth: '170px' }}>
                Digitally generated Tax Invoice under Section 31 of CGST Act.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
