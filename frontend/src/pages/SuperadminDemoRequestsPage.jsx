import { useState, useEffect, useCallback } from 'react';
import { demoRequestsApi } from '../api/client';
import {
  Sparkles,
  Search,
  Phone,
  Mail,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  MessageSquare,
  RefreshCw,
  Trash2,
  ChevronRight,
  ExternalLink,
  Filter,
} from 'lucide-react';

export default function SuperadminDemoRequestsPage() {
  const [requests, setRequests] = useState([]);
  const [metrics, setMetrics] = useState({ total: 0, newRequests: 0, contacted: 0, converted: 0 });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [updatingId, setUpdatingId] = useState(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [pagination, setPagination] = useState({ page: 1, limit: 15, total: 0, totalPages: 1 });

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    try {
      const data = await demoRequestsApi.list({
        status: statusFilter,
        search: searchTerm.trim(),
        page,
        limit: pageSize,
      });
      if (data) {
        setRequests(data.requests || []);
        if (data.metrics) setMetrics(data.metrics);
        if (data.pagination) setPagination(data.pagination);
      }
    } catch (err) {
      console.error('Failed to load demo requests:', err);
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchTerm, page, pageSize]);

  useEffect(() => {
    fetchRequests();
  }, [fetchRequests]);

  const handleSearchChange = (e) => {
    setSearchTerm(e.target.value);
    setPage(1);
  };

  async function handleStatusChange(id, newStatus) {
    setUpdatingId(id);
    try {
      await demoRequestsApi.updateStatus(id, newStatus);
      setRequests((prev) =>
        prev.map((r) => (r.id === id ? { ...r, status: newStatus } : r))
      );
      fetchRequests();
    } catch (err) {
      console.error('Failed to update status:', err);
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDelete(id) {
    if (!window.confirm('Are you sure you want to delete this demo request?')) return;
    try {
      await demoRequestsApi.delete(id);
      setRequests((prev) => prev.filter((r) => r.id !== id));
      fetchRequests();
    } catch (err) {
      console.error('Failed to delete request:', err);
    }
  }

  function getStatusBadge(status) {
    switch (status) {
      case 'new':
        return {
          bg: '#FEF3C7',
          color: '#B45309',
          border: '#FDE68A',
          label: 'New Request',
        };
      case 'contacted':
        return {
          bg: '#EFF6FF',
          color: '#1D4ED8',
          border: '#BFDBFE',
          label: 'Contacted',
        };
      case 'converted':
        return {
          bg: '#DCFCE7',
          color: '#15803D',
          border: '#BBF7D0',
          label: 'Converted',
        };
      case 'closed':
        return {
          bg: '#F3F4F6',
          color: '#4B5563',
          border: '#E5E7EB',
          label: 'Closed',
        };
      default:
        return {
          bg: '#F3F4F6',
          color: '#374151',
          border: '#E5E7EB',
          label: status,
        };
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Top Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: '12px',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                backgroundColor: '#DCFCE7',
                color: '#16A34A',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Sparkles size={18} />
            </div>
            <h1
              style={{
                fontSize: '1.45rem',
                fontWeight: '800',
                color: '#111827',
                margin: 0,
              }}
            >
              Landing Page Demo Requests
            </h1>
          </div>
          <p
            style={{
              fontSize: '0.84rem',
              color: '#6B7280',
              margin: '4px 0 0 0',
            }}
          >
            Direct service inquiries and live demo bookings submitted by company owners from patronping.com.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchRequests}
          disabled={loading}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '8px 14px',
            borderRadius: '9px',
            backgroundColor: '#FFFFFF',
            border: '1px solid #E5E7EB',
            color: '#374151',
            fontSize: '0.82rem',
            fontWeight: '600',
            cursor: 'pointer',
            boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
          }}
        >
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* KPI Stats Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '14px',
        }}
      >
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid #E6E9EE',
            padding: '16px',
          }}
        >
          <span style={{ fontSize: '0.74rem', fontWeight: '700', color: '#6B7280', textTransform: 'uppercase' }}>
            Total Inquiries
          </span>
          <div style={{ fontSize: '1.75rem', fontWeight: '800', color: '#111827', marginTop: '4px' }}>
            {metrics.total}
          </div>
          <span style={{ fontSize: '0.74rem', color: '#9CA3AF' }}>All-time landing requests</span>
        </div>

        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid #FDE68A',
            padding: '16px',
          }}
        >
          <span style={{ fontSize: '0.74rem', fontWeight: '700', color: '#B45309', textTransform: 'uppercase' }}>
            New / Uncontacted
          </span>
          <div style={{ fontSize: '1.75rem', fontWeight: '800', color: '#D97706', marginTop: '4px' }}>
            {metrics.newRequests}
          </div>
          <span style={{ fontSize: '0.74rem', color: '#B45309' }}>Action required</span>
        </div>

        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid #BFDBFE',
            padding: '16px',
          }}
        >
          <span style={{ fontSize: '0.74rem', fontWeight: '700', color: '#1D4ED8', textTransform: 'uppercase' }}>
            Contacted
          </span>
          <div style={{ fontSize: '1.75rem', fontWeight: '800', color: '#2563EB', marginTop: '4px' }}>
            {metrics.contacted}
          </div>
          <span style={{ fontSize: '0.74rem', color: '#1D4ED8' }}>In discussion</span>
        </div>

        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '12px',
            border: '1px solid #BBF7D0',
            padding: '16px',
          }}
        >
          <span style={{ fontSize: '0.74rem', fontWeight: '700', color: '#15803D', textTransform: 'uppercase' }}>
            Converted Clients
          </span>
          <div style={{ fontSize: '1.75rem', fontWeight: '800', color: '#16A34A', marginTop: '4px' }}>
            {metrics.converted}
          </div>
          <span style={{ fontSize: '0.74rem', color: '#15803D' }}>Onboarded to PatronPing</span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          backgroundColor: '#FFFFFF',
          padding: '12px 16px',
          borderRadius: '12px',
          border: '1px solid #E6E9EE',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '240px' }}>
          <Search size={16} color="#9CA3AF" />
          <input
            type="text"
            value={searchTerm}
            onChange={handleSearchChange}
            placeholder="Search by name, company, email, or phone..."
            style={{
              width: '100%',
              border: 'none',
              outline: 'none',
              fontSize: '0.84rem',
              color: '#111827',
            }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: '600', color: '#6B7280' }}>Status:</span>
            {['all', 'new', 'contacted', 'converted', 'closed'].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  setStatusFilter(st);
                  setPage(1);
                }}
                style={{
                  border: 'none',
                  padding: '5px 12px',
                  borderRadius: '7px',
                  fontSize: '0.76rem',
                  fontWeight: statusFilter === st ? '700' : '500',
                  backgroundColor: statusFilter === st ? '#111827' : '#F3F4F6',
                  color: statusFilter === st ? '#FFFFFF' : '#4B5563',
                  cursor: 'pointer',
                  textTransform: 'capitalize',
                  transition: 'all 0.15s ease',
                }}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Per Page Selector in toolbar */}
          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            title="Results per page"
            style={{
              height: '31px',
              padding: '0 8px',
              borderRadius: '7px',
              border: '1px solid #E5E7EB',
              backgroundColor: '#FFFFFF',
              color: '#374151',
              fontSize: '0.78rem',
              fontWeight: '600',
              cursor: 'pointer',
              outline: 'none',
            }}
          >
            <option value={10}>10 per page</option>
            <option value={15}>15 per page</option>
            <option value={25}>25 per page</option>
            <option value={50}>50 per page</option>
            <option value={100}>100 per page</option>
          </select>
        </div>
      </div>

      {/* Main Table */}
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          border: '1px solid #E6E9EE',
          overflow: 'hidden',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        }}
      >
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E6E9EE', color: '#4B5563', fontWeight: '700' }}>
                <th style={{ padding: '12px 16px' }}>Prospect Name</th>
                <th style={{ padding: '12px 16px' }}>Company</th>
                <th style={{ padding: '12px 16px' }}>Contact Details</th>
                <th style={{ padding: '12px 16px' }}>Requirement</th>
                <th style={{ padding: '12px 16px' }}>Status</th>
                <th style={{ padding: '12px 16px' }}>Requested At</th>
                <th style={{ padding: '12px 16px', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ padding: '36px', textAlign: 'center', color: '#9CA3AF' }}>
                    Loading demo requests...
                  </td>
                </tr>
              ) : requests.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: '48px', textAlign: 'center', color: '#6B7280' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <Sparkles size={28} color="#D1D5DB" />
                      <div style={{ fontWeight: '700', fontSize: '0.94rem', color: '#374151' }}>
                        No demo requests found
                      </div>
                      <span style={{ fontSize: '0.8rem', color: '#9CA3AF' }}>
                        {statusFilter !== 'all' ? `No requests with status "${statusFilter}"` : 'When someone fills the form on patronping.com, their request appears here instantly.'}
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                requests.map((r) => {
                  const badge = getStatusBadge(r.status);
                  const cleanPhone = String(r.phone || '').replace(/[^0-9]/g, '');

                  return (
                    <tr
                      key={r.id}
                      style={{
                        borderBottom: '1px solid #F1F5F9',
                        transition: 'background-color 0.15s ease',
                      }}
                    >
                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ fontWeight: '700', color: '#111827' }}>{r.full_name}</div>
                        <span style={{ fontSize: '0.74rem', color: '#9CA3AF' }}>ID: #{r.id}</span>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <Building2 size={14} color="#6B7280" />
                          <span style={{ fontWeight: '600', color: '#374151' }}>{r.company_name}</span>
                        </div>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Mail size={13} color="#9CA3AF" />
                            <a
                              href={`mailto:${r.email}`}
                              style={{ color: '#2563EB', textDecoration: 'none', fontWeight: '500' }}
                            >
                              {r.email}
                            </a>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <span style={{ color: '#374151', fontWeight: '600' }}>{r.phone}</span>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                              <a
                                href={`tel:${r.phone}`}
                                title={`Call ${r.phone}`}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  width: '26px',
                                  height: '26px',
                                  backgroundColor: '#EFF6FF',
                                  border: '1px solid #BFDBFE',
                                  borderRadius: '6px',
                                  color: '#2563EB',
                                  textDecoration: 'none',
                                  transition: 'all 0.15s ease',
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.backgroundColor = '#DBEAFE';
                                  e.currentTarget.style.borderColor = '#93C5FD';
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.backgroundColor = '#EFF6FF';
                                  e.currentTarget.style.borderColor = '#BFDBFE';
                                }}
                              >
                                <Phone size={13} strokeWidth={2.2} />
                              </a>
                              <a
                                href={`https://wa.me/${cleanPhone}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={`WhatsApp ${r.phone}`}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  width: '26px',
                                  height: '26px',
                                  backgroundColor: '#DCFCE7',
                                  border: '1px solid #BBF7D0',
                                  borderRadius: '6px',
                                  color: '#16A34A',
                                  textDecoration: 'none',
                                  transition: 'all 0.15s ease',
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.backgroundColor = '#BBF7D0';
                                  e.currentTarget.style.borderColor = '#86EFAC';
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.backgroundColor = '#DCFCE7';
                                  e.currentTarget.style.borderColor = '#BBF7D0';
                                }}
                              >
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                                  <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z"/>
                                </svg>
                              </a>
                            </div>
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '14px 16px', maxWidth: '240px' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 9px',
                            backgroundColor: '#F8FAFC',
                            borderRadius: '6px',
                            border: '1px solid #E2E8F0',
                            fontSize: '0.76rem',
                            fontWeight: '600',
                            color: '#334155',
                          }}
                        >
                          {r.requirement || 'General PatronPing Service'}
                        </span>
                      </td>

                      <td style={{ padding: '14px 16px' }}>
                        <select
                          value={r.status}
                          disabled={updatingId === r.id}
                          onChange={(e) => handleStatusChange(r.id, e.target.value)}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '6px',
                            fontSize: '0.74rem',
                            fontWeight: '700',
                            backgroundColor: badge.bg,
                            color: badge.color,
                            border: `1px solid ${badge.border}`,
                            outline: 'none',
                            cursor: 'pointer',
                          }}
                        >
                          <option value="new">New Request</option>
                          <option value="contacted">Contacted</option>
                          <option value="converted">Converted</option>
                          <option value="closed">Closed</option>
                        </select>
                      </td>

                      <td style={{ padding: '14px 16px', color: '#6B7280', fontSize: '0.78rem' }}>
                        {new Date(r.created_at).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>

                      <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                        <button
                          type="button"
                          onClick={() => handleDelete(r.id)}
                          title="Delete Request"
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#9CA3AF',
                            cursor: 'pointer',
                            padding: '6px',
                            borderRadius: '6px',
                            transition: 'color 0.15s ease',
                          }}
                          onMouseEnter={(e) => { e.currentTarget.style.color = '#EF4444'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.color = '#9CA3AF'; }}
                        >
                          <Trash2 size={16} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 18px',
            backgroundColor: '#F9FAFB',
            borderTop: '1px solid #E6E9EE',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ fontSize: '12.5px', color: '#6B7280' }}>
            Showing{' '}
            <strong style={{ color: '#111827' }}>
              {pagination.total > 0 ? (page - 1) * pageSize + 1 : 0}
            </strong>{' '}
            to{' '}
            <strong style={{ color: '#111827' }}>
              {Math.min(page * pageSize, pagination.total)}
            </strong>{' '}
            of <strong style={{ color: '#111827' }}>{pagination.total}</strong> demo requests
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setPage(1);
              }}
              style={{
                height: '30px',
                padding: '0 8px',
                borderRadius: '6px',
                border: '1px solid #D0D5DD',
                backgroundColor: '#FFFFFF',
                color: '#374151',
                fontSize: '11.5px',
                fontWeight: 600,
                outline: 'none',
                cursor: 'pointer',
              }}
            >
              <option value={10}>10 per page</option>
              <option value={15}>15 per page</option>
              <option value={25}>25 per page</option>
              <option value={50}>50 per page</option>
              <option value={100}>100 per page</option>
            </select>

            <div style={{ display: 'inline-flex', gap: '4px' }}>
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage(1)}
                style={{
                  height: '30px',
                  padding: '0 8px',
                  borderRadius: '6px',
                  border: '1px solid #D0D5DD',
                  backgroundColor: '#FFFFFF',
                  color: page <= 1 ? '#D1D5DB' : '#374151',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: page <= 1 ? 'not-allowed' : 'pointer',
                }}
              >
                First
              </button>
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                style={{
                  height: '30px',
                  padding: '0 8px',
                  borderRadius: '6px',
                  border: '1px solid #D0D5DD',
                  backgroundColor: '#FFFFFF',
                  color: page <= 1 ? '#D1D5DB' : '#374151',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: page <= 1 ? 'not-allowed' : 'pointer',
                }}
              >
                Prev
              </button>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  padding: '0 10px',
                  fontSize: '12px',
                  fontWeight: 800,
                  color: '#111827',
                }}
              >
                {page} / {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= pagination.totalPages || loading}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                style={{
                  height: '30px',
                  padding: '0 8px',
                  borderRadius: '6px',
                  border: '1px solid #D0D5DD',
                  backgroundColor: '#FFFFFF',
                  color: page >= pagination.totalPages ? '#D1D5DB' : '#374151',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: page >= pagination.totalPages ? 'not-allowed' : 'pointer',
                }}
              >
                Next
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages || loading}
                onClick={() => setPage(pagination.totalPages)}
                style={{
                  height: '30px',
                  padding: '0 8px',
                  borderRadius: '6px',
                  border: '1px solid #D0D5DD',
                  backgroundColor: '#FFFFFF',
                  color: page >= pagination.totalPages ? '#D1D5DB' : '#374151',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: page >= pagination.totalPages ? 'not-allowed' : 'pointer',
                }}
              >
                Last
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
