import { useEffect, useState } from 'react';
import { plansApi } from '../api/client';
import {
  Package,
  Plus,
  Check,
  X,
  Sparkles,
  Users,
  Inbox,
  MessageSquare,
  PhoneCall,
  Shield,
  Layers,
  Pencil,
  Trash2,
  AlertTriangle,
  CheckCircle2,
  Clock,
} from 'lucide-react';

function money(n) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(n || 0));
}

const empty = {
  name: '',
  slug: '',
  description: '',
  price_monthly: '',
  price_yearly: '',
  gst_rate: 18,
  duration_months: 1,
  max_salespersons: 5,
  max_leads: 1000,
  whatsapp_messages: 1000,
  call_minutes: 500,
  features: '',
};

export default function PlansPage() {
  const [plans, setPlans] = useState([]);
  const [form, setForm] = useState(empty);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);

  // Edit State
  const [editingPlan, setEditingPlan] = useState(null);
  const [editForm, setEditForm] = useState(empty);
  const [editBusy, setEditBusy] = useState(false);

  // Delete Confirmation State
  const [deletingPlan, setDeletingPlan] = useState(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  async function load() {
    const data = await plansApi.list();
    setPlans(data.plans || []);
  }

  useEffect(() => {
    load().catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    if (!successMsg) return;
    const t = setTimeout(() => {
      setSuccessMsg('');
    }, 4000);
    return () => clearTimeout(t);
  }, [successMsg]);

  function calcDynamicYearly(priceVal, durVal) {
    const p = Number(priceVal);
    const d = Number(durVal);
    if (!p || p <= 0 || !d || d <= 0) return '';
    return String(Math.round((12 / d) * p));
  }

  function update(key, value) {
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (key === 'name' && !f.slug) {
        next.slug = value
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '');
      }
      if (key === 'price_monthly' || key === 'duration_months') {
        const p = key === 'price_monthly' ? value : f.price_monthly;
        const d = key === 'duration_months' ? value : f.duration_months;
        next.price_yearly = calcDynamicYearly(p, d);
      }
      return next;
    });
  }

  function updateEdit(key, value) {
    setEditForm((f) => {
      const next = { ...f, [key]: value };
      if (key === 'price_monthly' || key === 'duration_months') {
        const p = key === 'price_monthly' ? value : f.price_monthly;
        const d = key === 'duration_months' ? value : f.duration_months;
        next.price_yearly = calcDynamicYearly(p, d);
      }
      return next;
    });
  }

  function openEdit(p) {
    const parsedFeatures = Array.isArray(p.features)
      ? p.features.join(', ')
      : typeof p.features === 'string'
      ? (() => {
          try {
            const arr = JSON.parse(p.features);
            return Array.isArray(arr) ? arr.join(', ') : p.features;
          } catch {
            return p.features;
          }
        })()
      : '';

    setEditingPlan(p);
    setEditForm({
      name: p.name || '',
      slug: p.slug || '',
      description: p.description || '',
      price_monthly: p.price_monthly != null ? Number(p.price_monthly) : '',
      price_yearly: p.price_yearly != null ? Number(p.price_yearly) : '',
      gst_rate: p.gst_rate != null ? Number(p.gst_rate) : 18,
      duration_months: p.duration_months || 1,
      max_salespersons: p.max_salespersons ?? 5,
      max_leads: p.max_leads ?? 1000,
      whatsapp_messages: p.whatsapp_messages ?? 1000,
      call_minutes: p.call_minutes ?? 500,
      features: parsedFeatures,
    });
    setError('');
    setSuccessMsg('');
  }

  async function handleCreate(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    setSuccessMsg('');
    try {
      await plansApi.create({
        ...form,
        price_monthly: Number(form.price_monthly || 0),
        price_yearly: Number(form.price_yearly || 0),
        gst_rate: Number(form.gst_rate || 18),
        duration_months: Number(form.duration_months || 1),
        max_salespersons: Number(form.max_salespersons),
        max_leads: Number(form.max_leads),
        whatsapp_messages: Number(form.whatsapp_messages),
        call_minutes: Number(form.call_minutes),
        features: form.features
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setForm(empty);
      setShowForm(false);
      setSuccessMsg(`Plan "${form.name}" created successfully!`);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdate(e) {
    e.preventDefault();
    if (!editingPlan) return;
    setEditBusy(true);
    setError('');
    setSuccessMsg('');
    try {
      await plansApi.update(editingPlan.id, {
        ...editForm,
        price_monthly: Number(editForm.price_monthly || 0),
        price_yearly: Number(editForm.price_yearly || 0),
        gst_rate: Number(editForm.gst_rate || 18),
        duration_months: Number(editForm.duration_months || 1),
        max_salespersons: Number(editForm.max_salespersons),
        max_leads: Number(editForm.max_leads),
        whatsapp_messages: Number(editForm.whatsapp_messages),
        call_minutes: Number(editForm.call_minutes),
        features: editForm.features
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setSuccessMsg(`Plan "${editForm.name}" updated successfully!`);
      setEditingPlan(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setEditBusy(false);
    }
  }

  async function confirmDelete() {
    if (!deletingPlan) return;
    setDeleteBusy(true);
    setError('');
    setSuccessMsg('');
    try {
      await plansApi.delete(deletingPlan.id);
      setSuccessMsg(`Plan "${deletingPlan.name}" has been permanently deleted.`);
      setDeletingPlan(null);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="sa-plans-page" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <style>{`
        .sa-plans-page,
        .sa-plans-page * {
          font-family: 'Manrope', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
          box-sizing: border-box;
        }
        .sa-field-label {
          display: block;
          font-size: 13px;
          font-weight: 700;
          color: #374151;
          margin-bottom: 6px;
        }
        .sa-form-input {
          width: 100%;
          height: 38px;
          padding: 0 12px;
          border-radius: 10px;
          border: 1px solid #D0D5DD;
          background-color: #FFFFFF;
          font-size: 13.5px;
          color: #111827;
          outline: none;
          transition: border-color 0.15s ease;
        }
        .sa-form-input:focus {
          border-color: #07A96A;
          box-shadow: 0 0 0 4px rgba(7, 169, 106, 0.15);
        }
        .plan-action-btn {
          border: 1px solid #E5E7EB;
          background: #FFFFFF;
          border-radius: 8px;
          padding: 6px 10px;
          font-size: 12px;
          font-weight: 700;
          color: #4B5563;
          display: inline-flex;
          align-items: center;
          gap: 5px;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .plan-action-btn:hover {
          background: #F9FAFB;
          border-color: #D1D5DB;
          color: #111827;
        }
        .plan-action-btn.delete:hover {
          background: #FEE2E2;
          border-color: #FCA5A5;
          color: #DC2626;
        }
      `}</style>

      {/* 1. Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '11px',
              fontWeight: 800,
              textTransform: 'uppercase',
              letterSpacing: '0.08em',
              color: '#07A96A',
              marginBottom: '4px',
            }}
          >
            <span>Subscription Plans</span>
            <span style={{ color: '#D1D5DB' }}>/</span>
            <span>Plan Pricing</span>
          </div>
          <h1 style={{ fontSize: '26px', fontWeight: 800, color: '#111827', margin: 0, letterSpacing: '-0.025em' }}>
            Subscription Plans
          </h1>
          <p style={{ margin: '4px 0 0 0', color: '#6B7280', fontSize: '13.5px' }}>
            Set plan prices, custom billing durations (e.g. 4 months), user quotas, and message limits.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowForm((v) => !v);
            setError('');
            setSuccessMsg('');
          }}
          style={{
            height: '40px',
            padding: '0 18px',
            borderRadius: '12px',
            background: showForm ? '#FFFFFF' : 'linear-gradient(180deg, #07A96A 0%, #036F45 100%)',
            border: showForm ? '1px solid #D0D5DD' : 'none',
            color: showForm ? '#374151' : '#FFFFFF',
            fontSize: '13.5px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: showForm ? 'none' : '0 1px 2px rgba(3, 111, 69, 0.35)',
          }}
        >
          {showForm ? <X size={16} /> : <Plus size={16} />}
          <span>{showForm ? 'Close form' : 'Add Plan'}</span>
        </button>
      </div>

      {/* Success Notification */}
      {successMsg && (
        <div style={{ padding: '12px 16px', borderRadius: '12px', backgroundColor: '#ECFDF5', color: '#065F46', border: '1px solid #A7F3D0', fontSize: '13.5px', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <CheckCircle2 size={18} color="#059669" />
            <span>{successMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMsg('')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#065F46', display: 'flex', alignItems: 'center', borderRadius: '6px' }}
            title="Close"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Error Notification */}
      {error && (
        <div style={{ padding: '12px 16px', borderRadius: '12px', backgroundColor: '#FEECEC', color: '#DC2626', border: '1px solid #FECACA', fontSize: '13.5px', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangle size={18} color="#DC2626" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError('')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', color: '#DC2626', display: 'flex', alignItems: 'center', borderRadius: '6px' }}
            title="Close"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* 2. Create Plan Form */}
      {showForm && (
        <div style={{ backgroundColor: '#FFFFFF', border: '1px solid #E6E9EE', borderRadius: '18px', padding: '24px', boxShadow: '0 1px 3px rgba(16,24,40,0.04)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '20px', borderBottom: '1px solid #F3F4F6', paddingBottom: '14px' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '10px', backgroundColor: '#E8F8F0', color: '#07A96A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Package size={18} />
            </div>
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#111827', margin: 0 }}>Configure New Plan Tier</h3>
              <p style={{ fontSize: '12.5px', color: '#6B7280', margin: '2px 0 0 0' }}>Set plan identity, billing duration (e.g. 4 months), pricing, and quotas.</p>
            </div>
          </div>

          <form onSubmit={handleCreate}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', marginBottom: '20px' }}>
              <div>
                <label className="sa-field-label">Plan Name *</label>
                <input value={form.name} onChange={(e) => update('name', e.target.value)} required placeholder="e.g. Custom 4-Months" className="sa-form-input" />
              </div>
              <div>
                <label className="sa-field-label">Slug identifier *</label>
                <input value={form.slug} onChange={(e) => update('slug', e.target.value)} required placeholder="custom-4-months" className="sa-form-input" />
              </div>
              <div>
                <label className="sa-field-label">Billing Duration (Months) *</label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    value={form.duration_months}
                    onChange={(e) => update('duration_months', e.target.value)}
                    required
                    placeholder="e.g. 4"
                    className="sa-form-input"
                    style={{ flex: 1 }}
                  />
                  <select
                    onChange={(e) => {
                      if (e.target.value) update('duration_months', Number(e.target.value));
                    }}
                    value={[1, 3, 4, 6, 12].includes(Number(form.duration_months)) ? Number(form.duration_months) : ''}
                    className="sa-form-input"
                    style={{ width: '130px', cursor: 'pointer', fontWeight: 600 }}
                  >
                    <option value="" disabled>Presets</option>
                    <option value="1">1 Month</option>
                    <option value="3">3 Months</option>
                    <option value="4">4 Months</option>
                    <option value="6">6 Months</option>
                    <option value="12">12 Months</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="sa-field-label">Plan Price (INR) *</label>
                <input type="number" value={form.price_monthly} onChange={(e) => update('price_monthly', e.target.value)} required placeholder="e.g. 11999" className="sa-form-input" />
              </div>
              <div>
                <label className="sa-field-label">GST Rate (%) *</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={form.gst_rate}
                  onChange={(e) => update('gst_rate', e.target.value)}
                  required
                  placeholder="18"
                  className="sa-form-input"
                />
              </div>
              <div>
                <label className="sa-field-label">
                  Yearly Price (INR){' '}
                  {Number(form.duration_months) > 0 && Number(form.price_monthly) > 0 && (
                    <span style={{ fontSize: '11px', color: '#07A96A', fontWeight: 600 }}>
                      (Auto: 12/{form.duration_months} × ₹{Number(form.price_monthly).toLocaleString()} = ₹{Number(form.price_yearly || 0).toLocaleString()})
                    </span>
                  )}
                </label>
                <input type="number" value={form.price_yearly} onChange={(e) => update('price_yearly', e.target.value)} placeholder="Auto-calculated (editable)" className="sa-form-input" />
              </div>
              <div>
                <label className="sa-field-label">Max Sales Users</label>
                <input type="number" value={form.max_salespersons} onChange={(e) => update('max_salespersons', e.target.value)} className="sa-form-input" />
              </div>
              <div>
                <label className="sa-field-label">Max Monthly Leads</label>
                <input type="number" value={form.max_leads} onChange={(e) => update('max_leads', e.target.value)} className="sa-form-input" />
              </div>
              <div>
                <label className="sa-field-label">WhatsApp Messages Quota</label>
                <input type="number" value={form.whatsapp_messages} onChange={(e) => update('whatsapp_messages', e.target.value)} className="sa-form-input" />
              </div>
              <div>
                <label className="sa-field-label">Call Minutes Quota</label>
                <input type="number" value={form.call_minutes} onChange={(e) => update('call_minutes', e.target.value)} className="sa-form-input" />
              </div>
            </div>

            {/* Live Dynamic Tax Breakdown Box */}
            {Number(form.price_monthly) > 0 && (
              <div
                style={{
                  backgroundColor: '#F0FDF4',
                  border: '1.5px dashed #07A96A',
                  borderRadius: '12px',
                  padding: '14px 18px',
                  marginBottom: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '10px',
                      backgroundColor: '#07A96A',
                      color: '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      fontSize: '15px',
                    }}
                  >
                    ₹
                  </div>
                  <div>
                    <div style={{ fontSize: '11px', fontWeight: 800, color: '#065F46', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Dynamic Tax Calculation (Real-Time Invoicing Preview)
                    </div>
                    <div style={{ fontSize: '13.5px', color: '#1F2937', marginTop: '3px' }}>
                      Base Plan Price: <strong>₹{Number(form.price_monthly).toLocaleString('en-IN')}</strong>
                      <span style={{ color: '#6B7280', margin: '0 8px' }}>+</span>
                      GST ({form.gst_rate ?? 18}%):{' '}
                      <strong style={{ color: '#07A96A' }}>
                        + ₹{(Number(form.price_monthly) * (Number(form.gst_rate ?? 18) / 100)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </strong>
                    </div>
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase' }}>
                    Final Total Payable Amount
                  </div>
                  <div style={{ fontSize: '22px', fontWeight: 900, color: '#111827' }}>
                    ₹{(Number(form.price_monthly) * (1 + Number(form.gst_rate ?? 18) / 100)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '20px' }}>
              <div>
                <label className="sa-field-label">Description</label>
                <textarea value={form.description} onChange={(e) => update('description', e.target.value)} rows={2} placeholder="Plan details or summary for customers..." className="sa-form-input" style={{ height: 'auto', padding: '10px 12px' }} />
              </div>
              <div>
                <label className="sa-field-label">Feature Highlights (Comma separated)</label>
                <input value={form.features} onChange={(e) => update('features', e.target.value)} placeholder="Official WABA, Automated Follow-ups, Call Assistant, Instant PDF Invoices" className="sa-form-input" />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                style={{
                  height: '38px',
                  padding: '0 16px',
                  borderRadius: '10px',
                  border: '1px solid #D0D5DD',
                  backgroundColor: '#FFFFFF',
                  color: '#374151',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                style={{
                  height: '38px',
                  padding: '0 20px',
                  borderRadius: '10px',
                  border: 'none',
                  background: 'linear-gradient(180deg, #07A96A 0%, #036F45 100%)',
                  color: '#FFFFFF',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: busy ? 'not-allowed' : 'pointer',
                  boxShadow: '0 1px 2px rgba(3, 111, 69, 0.35)',
                }}
              >
                {busy ? 'Saving Plan…' : 'Add Plan'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 3. Plans Grid Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '20px' }}>
        {plans.map((p) => {
          const features = Array.isArray(p.features)
            ? p.features
            : typeof p.features === 'string'
            ? (() => {
                try {
                  const arr = JSON.parse(p.features);
                  return Array.isArray(arr) ? arr : [];
                } catch {
                  return [];
                }
              })()
            : [];

          const duration = Number(p.duration_months || 1);
          const hasCompanies = (p.company_count || 0) > 0;

          return (
            <div
              key={p.id}
              style={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #E6E9EE',
                borderRadius: '18px',
                padding: '24px',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                boxShadow: '0 1px 3px rgba(16,24,40,0.04)',
                position: 'relative',
              }}
            >
              <div>
                {/* Card Header */}
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '14px' }}>
                  <div>
                    <h2 style={{ fontSize: '18px', fontWeight: 800, color: '#111827', margin: 0 }}>{p.name}</h2>
                    <span style={{ fontSize: '11px', color: '#6B7280', textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.04em' }}>
                      {p.slug}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    {/* Duration Badge */}
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        color: duration > 1 ? '#D97706' : '#2563EB',
                        backgroundColor: duration > 1 ? '#FEF3C7' : '#EFF6FF',
                        padding: '3px 8px',
                        borderRadius: '9999px',
                        border: duration > 1 ? '1px solid #FDE68A' : '1px solid #BFDBFE',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <Clock size={11} />
                      <span>{duration === 1 ? 'Monthly' : duration === 12 ? '1 Year' : `${duration} Months`}</span>
                    </span>

                    {/* Companies count */}
                    <span
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        color: '#07A96A',
                        backgroundColor: '#E8F8F0',
                        padding: '3px 9px',
                        borderRadius: '9999px',
                        border: '1px solid #B7E8D2',
                      }}
                    >
                      {p.company_count || 0} companies
                    </span>
                  </div>
                </div>

                {/* Pricing Block */}
                <div style={{ marginBottom: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                    <span style={{ fontSize: '28px', fontWeight: 800, color: '#111827', fontVariantNumeric: 'tabular-nums' }}>
                      {money(p.price_monthly)}
                    </span>
                    <span style={{ fontSize: '13px', color: '#6B7280' }}>
                      {duration > 1 ? `/ ${duration} mos` : '/ month'}
                    </span>
                  </div>

                  {Number(p.price_monthly) > 0 && (
                    <div style={{ fontSize: '12px', color: '#4B5563', marginTop: '3px', fontWeight: 600 }}>
                      + {p.gst_rate != null ? Number(p.gst_rate) : 18}% GST ({money(Math.round(Number(p.price_monthly) * ((p.gst_rate != null ? Number(p.gst_rate) : 18) / 100)))}) · Total:{' '}
                      <strong style={{ color: '#07A96A' }}>
                        {money(Math.round(Number(p.price_monthly) * (1 + (p.gst_rate != null ? Number(p.gst_rate) : 18) / 100)))}
                      </strong>
                    </div>
                  )}

                  {duration > 1 && p.price_monthly > 0 && (
                    <div style={{ fontSize: '12px', color: '#6B7280', marginTop: '2px' }}>
                      Effective: <strong style={{ color: '#07A96A' }}>{money(Math.round(p.price_monthly / duration))}/mo</strong>
                    </div>
                  )}

                  {p.price_yearly > 0 && (
                    <div style={{ fontSize: '12px', color: '#6B7280', marginTop: '2px' }}>
                      Yearly billing: <strong style={{ color: '#111827', fontVariantNumeric: 'tabular-nums' }}>{money(p.price_yearly)}</strong>
                    </div>
                  )}
                </div>

                {p.description && (
                  <p style={{ fontSize: '13px', color: '#4B5563', lineHeight: 1.5, margin: '0 0 16px 0' }}>
                    {p.description}
                  </p>
                )}

                {/* Quota Specs List */}
                <div style={{ borderTop: '1px solid #F3F4F6', paddingTop: '14px', marginBottom: '16px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: '#374151' }}>
                    <Check size={14} color="#07A96A" />
                    <span><strong style={{ fontVariantNumeric: 'tabular-nums' }}>{p.max_salespersons}</strong> Sales Representative Seats</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: '#374151' }}>
                    <Check size={14} color="#07A96A" />
                    <span><strong style={{ fontVariantNumeric: 'tabular-nums' }}>{Number(p.max_leads || 0).toLocaleString()}</strong> Lead Storage Capacity</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: '#374151' }}>
                    <Check size={14} color="#07A96A" />
                    <span><strong style={{ fontVariantNumeric: 'tabular-nums' }}>{Number(p.whatsapp_messages || 0).toLocaleString()}</strong> WhatsApp Messages / mo</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: '#374151' }}>
                    <Check size={14} color="#07A96A" />
                    <span><strong style={{ fontVariantNumeric: 'tabular-nums' }}>{Number(p.call_minutes || 0).toLocaleString()}</strong> Call Minutes / mo</span>
                  </div>

                  {features.map((f, i) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: '#374151' }}>
                      <Check size={14} color="#07A96A" />
                      <span>{f}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Action Buttons: Edit & Delete */}
              <div
                style={{
                  borderTop: '1px solid #F3F4F6',
                  paddingTop: '14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginTop: '10px',
                }}
              >
                <button
                  type="button"
                  className="plan-action-btn"
                  onClick={() => openEdit(p)}
                  title="Edit Plan Configuration"
                >
                  <Pencil size={13} color="#4B5563" />
                  <span>Edit Plan</span>
                </button>

                <button
                  type="button"
                  className="plan-action-btn delete"
                  onClick={() => {
                    if (hasCompanies) {
                      setError(`Cannot delete plan "${p.name}": ${p.company_count} active company/companies are currently using it. Please change their plan first.`);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    } else {
                      setDeletingPlan(p);
                    }
                  }}
                  title={hasCompanies ? 'Plan is currently in use' : 'Delete this plan'}
                  style={{
                    opacity: hasCompanies ? 0.6 : 1,
                    cursor: hasCompanies ? 'not-allowed' : 'pointer',
                  }}
                >
                  <Trash2 size={13} color={hasCompanies ? '#9CA3AF' : '#DC2626'} />
                  <span style={{ color: hasCompanies ? '#9CA3AF' : '#DC2626' }}>Delete</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* 4. Edit Plan Modal */}
      {editingPlan && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(3px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            overflowY: 'auto',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setEditingPlan(null);
          }}
        >
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '20px',
              maxWidth: '680px',
              width: '100%',
              padding: '24px 28px',
              boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
              position: 'relative',
              maxHeight: '90vh',
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px', borderBottom: '1px solid #F3F4F6', paddingBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{ width: '38px', height: '38px', borderRadius: '10px', backgroundColor: '#E8F8F0', color: '#07A96A', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Pencil size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: '17px', fontWeight: 800, color: '#111827', margin: 0 }}>
                    Edit Plan: {editingPlan.name}
                  </h3>
                  <p style={{ fontSize: '12px', color: '#6B7280', margin: '2px 0 0 0' }}>
                    Slug: <code>{editingPlan.slug}</code> • {editingPlan.company_count || 0} companies linked
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingPlan(null)}
                style={{
                  background: '#F3F4F6',
                  border: 'none',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#4B5563',
                }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleUpdate}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '18px' }}>
                <div>
                  <label className="sa-field-label">Plan Name *</label>
                  <input
                    value={editForm.name}
                    onChange={(e) => updateEdit('name', e.target.value)}
                    required
                    className="sa-form-input"
                  />
                </div>
                <div>
                  <label className="sa-field-label">Slug Identifier *</label>
                  <input
                    value={editForm.slug}
                    onChange={(e) => updateEdit('slug', e.target.value)}
                    required
                    className="sa-form-input"
                  />
                </div>
                <div>
                  <label className="sa-field-label">Billing Duration (Months) *</label>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={editForm.duration_months}
                      onChange={(e) => updateEdit('duration_months', e.target.value)}
                      required
                      className="sa-form-input"
                      style={{ flex: 1 }}
                    />
                    <select
                      onChange={(e) => {
                        if (e.target.value) updateEdit('duration_months', Number(e.target.value));
                      }}
                      value={[1, 3, 4, 6, 12].includes(Number(editForm.duration_months)) ? Number(editForm.duration_months) : ''}
                      className="sa-form-input"
                      style={{ width: '120px', cursor: 'pointer', fontWeight: 600 }}
                    >
                      <option value="" disabled>Presets</option>
                      <option value="1">1 Month</option>
                      <option value="3">3 Months</option>
                      <option value="4">4 Months</option>
                      <option value="6">6 Months</option>
                      <option value="12">12 Months</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="sa-field-label">Price for Duration (INR) *</label>
                  <input
                    type="number"
                    value={editForm.price_monthly}
                    onChange={(e) => updateEdit('price_monthly', e.target.value)}
                    required
                    className="sa-form-input"
                  />
                </div>
                <div>
                  <label className="sa-field-label">GST Rate (%) *</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={editForm.gst_rate}
                    onChange={(e) => updateEdit('gst_rate', e.target.value)}
                    required
                    placeholder="18"
                    className="sa-form-input"
                  />
                </div>
                <div>
                  <label className="sa-field-label">
                    Yearly Price (INR){' '}
                    {Number(editForm.duration_months) > 0 && Number(editForm.price_monthly) > 0 && (
                      <span style={{ fontSize: '11px', color: '#07A96A', fontWeight: 600 }}>
                        (Auto: 12/{editForm.duration_months} × ₹{Number(editForm.price_monthly).toLocaleString()} = ₹{Number(editForm.price_yearly || 0).toLocaleString()})
                      </span>
                    )}
                  </label>
                  <input
                    type="number"
                    value={editForm.price_yearly}
                    onChange={(e) => updateEdit('price_yearly', e.target.value)}
                    placeholder="Auto-calculated (editable)"
                    className="sa-form-input"
                  />
                </div>
                <div>
                  <label className="sa-field-label">Max Sales Users</label>
                  <input
                    type="number"
                    value={editForm.max_salespersons}
                    onChange={(e) => updateEdit('max_salespersons', e.target.value)}
                    className="sa-form-input"
                  />
                </div>
                <div>
                  <label className="sa-field-label">Max Monthly Leads</label>
                  <input
                    type="number"
                    value={editForm.max_leads}
                    onChange={(e) => updateEdit('max_leads', e.target.value)}
                    className="sa-form-input"
                  />
                </div>
                <div>
                  <label className="sa-field-label">WhatsApp Messages Quota</label>
                  <input
                    type="number"
                    value={editForm.whatsapp_messages}
                    onChange={(e) => updateEdit('whatsapp_messages', e.target.value)}
                    className="sa-form-input"
                  />
                </div>
                <div>
                  <label className="sa-field-label">Call Minutes Quota</label>
                  <input
                    type="number"
                    value={editForm.call_minutes}
                    onChange={(e) => updateEdit('call_minutes', e.target.value)}
                    className="sa-form-input"
                  />
                </div>
              </div>

              {/* Live Dynamic Tax Breakdown Box (Edit) */}
              {Number(editForm.price_monthly) > 0 && (
                <div
                  style={{
                    backgroundColor: '#F0FDF4',
                    border: '1.5px dashed #07A96A',
                    borderRadius: '12px',
                    padding: '14px 18px',
                    marginBottom: '20px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '10px',
                        backgroundColor: '#07A96A',
                        color: '#FFFFFF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 800,
                        fontSize: '15px',
                      }}
                    >
                      ₹
                    </div>
                    <div>
                      <div style={{ fontSize: '11px', fontWeight: 800, color: '#065F46', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Dynamic Tax Calculation (Real-Time Invoicing Preview)
                      </div>
                      <div style={{ fontSize: '13.5px', color: '#1F2937', marginTop: '3px' }}>
                        Base Plan Price: <strong>₹{Number(editForm.price_monthly).toLocaleString('en-IN')}</strong>
                        <span style={{ color: '#6B7280', margin: '0 8px' }}>+</span>
                        GST ({editForm.gst_rate ?? 18}%):{' '}
                        <strong style={{ color: '#07A96A' }}>
                          + ₹{(Number(editForm.price_monthly) * (Number(editForm.gst_rate ?? 18) / 100)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </strong>
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, color: '#6B7280', textTransform: 'uppercase' }}>
                      Final Total Payable Amount
                    </div>
                    <div style={{ fontSize: '22px', fontWeight: 900, color: '#111827' }}>
                      ₹{(Number(editForm.price_monthly) * (1 + Number(editForm.gst_rate ?? 18) / 100)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </div>
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '20px' }}>
                <div>
                  <label className="sa-field-label">Description</label>
                  <textarea
                    value={editForm.description}
                    onChange={(e) => updateEdit('description', e.target.value)}
                    rows={2}
                    className="sa-form-input"
                    style={{ height: 'auto', padding: '10px 12px' }}
                  />
                </div>
                <div>
                  <label className="sa-field-label">Feature Highlights (Comma separated)</label>
                  <input
                    value={editForm.features}
                    onChange={(e) => updateEdit('features', e.target.value)}
                    placeholder="Official WABA, Automated Follow-ups, Call Assistant..."
                    className="sa-form-input"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid #F3F4F6', paddingTop: '16px' }}>
                <button
                  type="button"
                  onClick={() => setEditingPlan(null)}
                  style={{
                    height: '38px',
                    padding: '0 16px',
                    borderRadius: '10px',
                    border: '1px solid #D0D5DD',
                    backgroundColor: '#FFFFFF',
                    color: '#374151',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editBusy}
                  style={{
                    height: '38px',
                    padding: '0 20px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'linear-gradient(180deg, #07A96A 0%, #036F45 100%)',
                    color: '#FFFFFF',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: editBusy ? 'not-allowed' : 'pointer',
                    boxShadow: '0 1px 2px rgba(3, 111, 69, 0.35)',
                  }}
                >
                  {editBusy ? 'Saving Changes…' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. Delete Confirmation Modal */}
      {deletingPlan && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.6)',
            backdropFilter: 'blur(3px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setDeletingPlan(null);
          }}
        >
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '18px',
              maxWidth: '460px',
              width: '100%',
              padding: '24px',
              boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '50%',
                backgroundColor: '#FEE2E2',
                color: '#DC2626',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 16px',
              }}
            >
              <AlertTriangle size={24} />
            </div>

            <h3 style={{ fontSize: '18px', fontWeight: 800, color: '#111827', margin: '0 0 8px 0' }}>
              Delete Plan: {deletingPlan.name}?
            </h3>
            <p style={{ fontSize: '13.5px', color: '#6B7280', margin: '0 0 24px 0', lineHeight: 1.5 }}>
              Are you sure you want to permanently delete this plan tier? This action cannot be undone.
            </p>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={() => setDeletingPlan(null)}
                disabled={deleteBusy}
                style={{
                  height: '40px',
                  padding: '0 18px',
                  borderRadius: '10px',
                  border: '1px solid #D0D5DD',
                  backgroundColor: '#FFFFFF',
                  color: '#374151',
                  fontSize: '13.5px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  flex: 1,
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={deleteBusy}
                style={{
                  height: '40px',
                  padding: '0 18px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#DC2626',
                  color: '#FFFFFF',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  cursor: deleteBusy ? 'not-allowed' : 'pointer',
                  flex: 1,
                  boxShadow: '0 1px 2px rgba(220, 38, 38, 0.35)',
                }}
              >
                {deleteBusy ? 'Deleting…' : 'Yes, Delete Plan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
