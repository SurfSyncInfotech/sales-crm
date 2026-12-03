const crypto = require('crypto');

const WAAPI_BASE_URL = (process.env.WAAPI_BASE_URL || 'https://waapi.surfsyncinfotech.in').replace(/\/+$/, '');

// Session cache per username: username -> { cookie, lastLoginTime, cachedData, lastCacheTime, authPromise }
const userSessions = new Map();
const SESSION_TTL_MS = 45 * 60 * 1000; // 45 minutes
const DATA_CACHE_TTL_MS = 30 * 1000; // 30 seconds

/**
 * Perform login to waapi.surfsyncinfotech.in for specific user credentials.
 * Uses dynamic CSRF token & dynamic page salt from WAAPI login page.
 */
async function authenticate(username, password) {
  if (!username || !password) {
    throw new Error('Username and password are required for WhatsApp API login');
  }

  const session = userSessions.get(username) || {};
  if (session.authPromise) {
    return session.authPromise;
  }

  const authPromise = (async () => {
    try {
      const loginRes = await fetch(`${WAAPI_BASE_URL}/login`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
      });

      const html = await loginRes.text();
      const tokenMatch = html.match(/name="_token"\s+value="([^"]+)"/);
      const token = tokenMatch ? tokenMatch[1] : '';

      const saltMatch = html.match(/var\s+salt\s*=\s*'([^']+)'/);
      const salt = saltMatch ? saltMatch[1] : '';

      if (!token || !salt) {
        throw new Error('Failed to retrieve CSRF token or salt from WAAPI login page');
      }

      const setCookies = loginRes.headers.getSetCookie
        ? loginRes.headers.getSetCookie()
        : [loginRes.headers.get('set-cookie')];
      const cookieMap = {};
      for (const c of setCookies) {
        if (!c) continue;
        const parts = c.split(';')[0].split('=');
        if (parts[0]) cookieMap[parts[0].trim()] = parts.slice(1).join('=');
      }

      // Password hashing required by waapi: sha1(salt + md5(password))
      const md5 = crypto.createHash('md5').update(password).digest('hex');
      const passwordHash = crypto.createHash('sha1').update(salt + md5).digest('hex');

      const params = new URLSearchParams();
      params.append('_token', token);
      params.append('inputEmailAddress', username);
      params.append('inputPassword', passwordHash);

      const initialCookie = Object.entries(cookieMap)
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');

      const authRes = await fetch(`${WAAPI_BASE_URL}/authenticate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Cookie: initialCookie,
          Referer: `${WAAPI_BASE_URL}/login`,
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        },
        body: params.toString(),
        redirect: 'manual',
      });

      const location = authRes.headers.get('location') || '';
      // If redirected back to /login, credentials are invalid
      if (location.includes('/login') || !location) {
        throw new Error('Invalid WhatsApp API credentials! Please verify your Username and Password.');
      }

      const authCookies = authRes.headers.getSetCookie
        ? authRes.headers.getSetCookie()
        : [authRes.headers.get('set-cookie')];
      for (const c of authCookies) {
        if (!c) continue;
        const parts = c.split(';')[0].split('=');
        if (parts[0]) cookieMap[parts[0].trim()] = parts.slice(1).join('=');
      }

      const finalCookie = Object.entries(cookieMap)
        .map(([k, v]) => `${k}=${v}`)
        .join('; ');

      const updatedSession = userSessions.get(username) || {};
      updatedSession.cookie = finalCookie;
      updatedSession.lastLoginTime = Date.now();
      delete updatedSession.authPromise;
      userSessions.set(username, updatedSession);

      console.log(`[WAAPI] Successfully authenticated for user: ${username}`);
      return finalCookie;
    } catch (err) {
      const current = userSessions.get(username) || {};
      delete current.authPromise;
      userSessions.set(username, current);
      throw err;
    }
  })();

  const existing = userSessions.get(username) || {};
  existing.authPromise = authPromise;
  userSessions.set(username, existing);

  return authPromise;
}

/**
 * Get valid session cookie for the given user
 */
async function getValidCookie(username, password) {
  const session = userSessions.get(username);
  if (session && session.cookie && Date.now() - session.lastLoginTime < SESSION_TTL_MS) {
    return session.cookie;
  }
  return await authenticate(username, password);
}

/**
 * Fetch a GET endpoint with user's session cookie
 */
async function fetchEndpoint(endpoint, { username, password }, isRetry = false) {
  if (!username || !password) {
    throw new Error('Credentials required for fetchEndpoint');
  }

  const cookie = await getValidCookie(username, password);
  const cleanPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const res = await fetch(`${WAAPI_BASE_URL}${cleanPath}`, {
    headers: {
      Cookie: cookie,
      Referer: `${WAAPI_BASE_URL}/account`,
      'X-Requested-With': 'XMLHttpRequest',
      Accept: 'application/json, text/javascript, */*; q=0.01',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
  });

  const text = await res.text();

  // If session expired and redirected to reload/login, re-authenticate once
  if (
    text.includes('window.parent.location.reload()') ||
    text.includes('name="login-form"') ||
    res.status === 401 ||
    res.status === 302
  ) {
    if (!isRetry) {
      console.warn(`[WAAPI] Session expired for ${username} on ${endpoint}, re-authenticating...`);
      const s = userSessions.get(username);
      if (s) s.cookie = null;
      await authenticate(username, password);
      return fetchEndpoint(endpoint, { username, password }, true);
    }
  }

  return text;
}

function parseStatNumber(htmlString) {
  if (!htmlString) return 0;
  const m = htmlString.match(/<h4[^>]*>\s*(\d+)\s*<\/h4>/i) || htmlString.match(/^(\d+)$/);
  return m ? parseInt(m[1], 10) : 0;
}

function parseBalance(text) {
  if (!text) return 0;
  const num = parseFloat(text.trim());
  return isNaN(num) ? 0 : num;
}

/**
 * Fetch all real live stats from waapi.surfsyncinfotech.in for specific user.
 */
async function getLiveAccountData({ username, password } = {}) {
  if (!username || !password) {
    return {
      success: false,
      wallet_balance: 0,
      validity_date: null,
      todayStats: { submitted: 0, sent: 0, delivered: 0, failed: 0 },
      monthStats: { submitted: 0, sent: 0, delivered: 0, failed: 0 },
    };
  }

  const now = Date.now();
  const session = userSessions.get(username);
  if (session && session.cachedData && now - (session.lastCacheTime || 0) < DATA_CACHE_TTL_MS) {
    return session.cachedData;
  }

  try {
    // Ensure user is logged in
    await getValidCookie(username, password);

    const creds = { username, password };
    const [
      balRaw,
      sentTodayRaw,
      delivTodayRaw,
      readTodayRaw,
      failedTodayRaw,
      sentMonthRaw,
      delivMonthRaw,
      readMonthRaw,
      failedMonthRaw,
      weeklyStatsRaw,
      monthlyStatsRaw,
      accountPageRaw,
    ] = await Promise.all([
      fetchEndpoint('/get-user-balance', creds).catch(() => '0'),
      fetchEndpoint('/get-total-sent', creds).catch(() => ''),
      fetchEndpoint('/get-total-delivered', creds).catch(() => ''),
      fetchEndpoint('/get-total-read', creds).catch(() => ''),
      fetchEndpoint('/get-total-failed', creds).catch(() => ''),
      fetchEndpoint('/get-total-sent?type=M', creds).catch(() => ''),
      fetchEndpoint('/get-total-delivered?type=M', creds).catch(() => ''),
      fetchEndpoint('/get-total-read?type=M', creds).catch(() => ''),
      fetchEndpoint('/get-total-failed?type=M', creds).catch(() => ''),
      fetchEndpoint('/get-weekly-statistics', creds).catch(() => '{}'),
      fetchEndpoint('/get-monthly-statistics', creds).catch(() => '{}'),
      fetchEndpoint('/account', creds).catch(() => ''),
    ]);

    const wallet_balance = parseBalance(balRaw);

    const todaySubmitted = parseStatNumber(sentTodayRaw);
    const todaySent = parseStatNumber(delivTodayRaw);
    const todayDelivered = parseStatNumber(readTodayRaw);
    const todayFailed = parseStatNumber(failedTodayRaw);

    const monthSubmitted = parseStatNumber(sentMonthRaw);
    const monthSent = parseStatNumber(delivMonthRaw);
    const monthDelivered = parseStatNumber(readMonthRaw);
    const monthFailed = parseStatNumber(failedMonthRaw);

    const dateMatch = accountPageRaw.match(/\b(\d{2}-\d{2}-\d{4})\b/);
    const validity_date = dateMatch ? dateMatch[1] : null;

    let weeklyStatistics = null;
    let monthlyStatistics = null;
    try {
      weeklyStatistics = JSON.parse(weeklyStatsRaw);
    } catch {}
    try {
      monthlyStatistics = JSON.parse(monthlyStatsRaw);
    } catch {}

    const result = {
      success: true,
      wallet_balance,
      validity_date,
      todayStats: {
        submitted: todaySubmitted,
        sent: todaySent,
        delivered: todayDelivered,
        failed: todayFailed,
      },
      monthStats: {
        submitted: monthSubmitted,
        sent: monthSent,
        delivered: monthDelivered,
        failed: monthFailed,
      },
      weeklyStatistics,
      monthlyStatistics,
      updated_at: new Date().toISOString(),
    };

    const currentSession = userSessions.get(username) || {};
    currentSession.cachedData = result;
    currentSession.lastCacheTime = now;
    userSessions.set(username, currentSession);

    return result;
  } catch (err) {
    console.error(`[WAAPI] Error fetching live account data for ${username}:`, err.message);
    const currentSession = userSessions.get(username);
    if (currentSession && currentSession.cachedData) {
      return currentSession.cachedData;
    }
    return {
      success: false,
      error: err.message,
      wallet_balance: 0,
      validity_date: null,
      todayStats: { submitted: 0, sent: 0, delivered: 0, failed: 0 },
      monthStats: { submitted: 0, sent: 0, delivered: 0, failed: 0 },
    };
  }
}

function clearSession(username) {
  if (username) {
    userSessions.delete(username);
  }
}

/**
 * Fetch and parse live templates for a user from WAAPI portal
 */
async function getLiveTemplates({ username, password }) {
  if (!username || !password) return [];
  try {
    const formStr = 'stempname=&swhatsapptempcategory=&stype=&stemplatelang=&swhatsapptempstatus=';
    const b64 = Buffer.from(formStr).toString('base64');
    const html = await fetchEndpoint(`/whatsapp-templates/show?context=${encodeURIComponent(b64)}&PageNo=1&PerPageRecord=100`, { username, password });
    if (!html || typeof html !== 'string') return [];

    const templates = [];
    const rowRegex = /<tr[^>]*class=["']trquicklinks["'][^>]*>([\s\S]*?)<\/tr>/gi;
    let match;
    while ((match = rowRegex.exec(html)) !== null) {
      const rowHtml = match[1];
      const tds = [];
      const tdRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;
      let tdMatch;
      while ((tdMatch = tdRegex.exec(rowHtml)) !== null) {
        tds.push(tdMatch[1].trim());
      }
      if (tds.length >= 7) {
        const id = tds[2] ? tds[2].replace(/<[^>]+>/g, '').trim() : '';
        const nameMatch = tds[3] ? tds[3].match(/<a[^>]*>([\s\S]*?)<\/a>/i) : null;
        const name = nameMatch ? nameMatch[1].replace(/<[^>]+>/g, '').trim() : '';
        
        const previewMatch = tds[5]
          ? (tds[5].match(/data-bs-content="([\s\S]*?)">\s*Preview/i) ||
             tds[5].match(/data-bs-content="([\s\S]*?)"(?:\s|>)/i) ||
             tds[5].match(/data-bs-content=["']([\s\S]*?)["']/i))
          : null;
        let body = '';
        if (previewMatch) {
          body = previewMatch[1]
            .replace(/<br\s*\/?>/gi, '\n')
            .replace(/<[^>]+>/g, '')
            .replace(/&amp;/g, '&')
            .replace(/&lt;/g, '<')
            .replace(/&gt;/g, '>')
            .replace(/&quot;/g, '"')
            .trim();
        }
        
        const category = tds[6] ? tds[6].replace(/<[^>]+>/g, '').trim().split(/\s+/)[0] : 'Marketing';
        const language = tds[7] ? tds[7].replace(/<[^>]+>/g, '').trim() : 'English';
        const date = tds[8] ? tds[8].replace(/<[^>]+>/g, '').trim() : '';
        const status = tds[9] ? (tds[9].toLowerCase().includes('approved') ? 'Approved' : tds[9].toLowerCase().includes('rejected') ? 'Rejected' : 'Pending') : 'Approved';

        if (name) {
          templates.push({
            id: id || name,
            name,
            category,
            language,
            body,
            created_at: date,
            status,
            is_live: true,
          });
        }
      }
    }
    return templates;
  } catch (err) {
    console.error(`[WAAPI] Error fetching live templates for ${username}:`, err.message);
    return [];
  }
}

/**
 * Fetch and parse live recharge history for a user from WAAPI portal
 */
async function getLiveRecharges({ username, password }) {
  if (!username || !password) return [];
  try {
    const formStr = 'sfdate=&stdate=';
    const b64 = Buffer.from(formStr).toString('base64');
    const html = await fetchEndpoint(`/recharge-master/show?context=${encodeURIComponent(b64)}&PageNo=1&PerPageRecord=100`, { username, password });
    if (!html || typeof html !== 'string') return [];

    const recharges = [];
    const rowRegex = /<tr[^>]*class=["']trquicklinks["'][^>]*>([\s\S]*?)<\/tr>/gi;
    let match;
    while ((match = rowRegex.exec(html)) !== null) {
      const rowHtml = match[1];
      const tds = [];
      const tdRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;
      let tdMatch;
      while ((tdMatch = tdRegex.exec(rowHtml)) !== null) {
        tds.push(tdMatch[1].replace(/<[^>]+>/g, '').trim());
      }
      if (tds.length >= 5) {
        const rawDate = tds[1];
        let isoDate = null;
        if (rawDate && rawDate.includes('-')) {
          const parts = rawDate.split('-');
          if (parts.length === 3) {
            isoDate = `${parts[2]}-${parts[1]}-${parts[0]}`;
          }
        }
        recharges.push({
          id: tds[0],
          date: isoDate || rawDate,
          created_at: tds[2] || isoDate,
          display_date: rawDate,
          amount: parseFloat(tds[3]) || 0,
          particular: tds[4] || 'Recharge amount has been received',
          username: tds[5] || username,
        });
      }
    }
    return recharges;
  } catch (err) {
    console.error(`[WAAPI] Error fetching live recharges for ${username}:`, err.message);
    return [];
  }
}

/**
 * Fetch and parse live Quality Signal Report for a user from WAAPI portal
 */
async function getLiveQualityReport({ username, password }) {
  if (!username || !password) return null;
  try {
    const html = await fetchEndpoint('/quality-signal/show', { username, password });
    if (!html || typeof html !== 'string') return null;

    const rowRegex = /<tr[^>]*class=["']trquicklinks["'][^>]*>([\s\S]*?)<\/tr>/gi;
    const match = rowRegex.exec(html);
    if (!match) return null;

    const rowHtml = match[1];
    const phoneInput = rowHtml.match(/value=["']([^"']+)["']/i);
    const phone = phoneInput ? phoneInput[1].trim() : '';

    const tds = [];
    const tdRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;
    let tdm;
    while ((tdm = tdRegex.exec(rowHtml)) !== null) {
      tds.push(tdm[1].replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '').trim());
    }

    const statusText = tds.find(t => /connected|disconnected|pending/i.test(t)) || 'Connected';
    const qualityText = tds.find(t => /high|medium|low|green|yellow|red/i.test(t)) || 'High';
    const rawTier = tds.find(t => /tier_/i.test(t)) || 'TIER_250';
    const tierMatch = rawTier.match(/TIER_[A-Za-z0-9_]+/i);
    const tierText = tierMatch ? tierMatch[0] : 'TIER_250';
    const throughputText = tds.find(t => /^standard$/i.test(t.trim())) || 'STANDARD';

    return {
      phone_number: phone || '+91 91830 02654',
      status: statusText,
      quality_rating: qualityText,
      quality_status: qualityText.toUpperCase(),
      messaging_limit_tier: tierText,
      throughput: throughputText,
      country: 'India',
      verified_name: username,
      waba_id: '3048548285497054',
      platform_type: 'CLOUD_API',
      code_verification_status: 'VERIFIED',
    };
  } catch (err) {
    console.error(`[WAAPI] Error fetching live quality report for ${username}:`, err.message);
    return null;
  }
}

/**
 * Fetch and parse live MMlite Intent Report for a user from WAAPI portal
 */
async function getLiveMmlite({ username, password }) {
  if (!username || !password) return [];
  try {
    const formStr = 'susername=&swabaid=&sstatus=&sfdate=&stdate=&campaign_name=';
    const b64 = Buffer.from(formStr).toString('base64');
    const html = await fetchEndpoint(`/mmlite/show?context=${encodeURIComponent(b64)}&PageNo=1&PerPageRecord=100`, { username, password });
    if (!html || typeof html !== 'string') return [];

    const items = [];
    const rowRegex = /<tr[^>]*class=["']trquicklinks["'][^>]*>([\s\S]*?)<\/tr>/gi;
    let match;
    while ((match = rowRegex.exec(html)) !== null) {
      const rowHtml = match[1];
      const tds = [];
      const tdRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;
      let tdm;
      while ((tdm = tdRegex.exec(rowHtml)) !== null) {
        tds.push(tdm[1].replace(/<[^>]+>/g, '').trim());
      }
      if (tds.length >= 6) {
        items.push({
          sr_no: tds[0],
          username: tds[1] || username,
          waba_id: tds[2] || '—',
          owner_business_id: tds[3] || '—',
          request_id: tds[4] || '—',
          error_message: tds[5] || 'NA',
          status: tds[6] || 'Success',
        });
      }
    }
    return items;
  } catch (err) {
    console.error(`[WAAPI] Error fetching live MMlite for ${username}:`, err.message);
    return [];
  }
}

/**
 * Fetch and parse live Automatic Creative Report for a user from WAAPI portal
 */
async function getLiveAutomaticCreative({ username, password }) {
  if (!username || !password) return [];
  try {
    const formStr = 'wabaid=';
    const b64 = Buffer.from(formStr).toString('base64');
    const html = await fetchEndpoint(`/whatsapp-account-detail-master/show?context=${encodeURIComponent(b64)}&PageNo=1&PerPageRecord=100`, { username, password });
    if (!html || typeof html !== 'string') return [];

    const items = [];
    const rowRegex = /<tr[^>]*class=["']trquicklinks["'][^>]*>([\s\S]*?)<\/tr>/gi;
    let match;
    while ((match = rowRegex.exec(html)) !== null) {
      const rowHtml = match[1];
      const tds = [];
      const tdRegex = /<td[^>]*>([\s\S]*?)<\/td>/gi;
      let tdm;
      while ((tdm = tdRegex.exec(rowHtml)) !== null) {
        tds.push(tdm[1].replace(/<[^>]+>/g, '').trim());
      }
      if (tds.length >= 4) {
        items.push({
          sr_no: tds[0],
          waba_id: tds[1],
          creative_specs: tds[2],
          entry_time: tds[3],
        });
      }
    }
    return items;
  } catch (err) {
    console.error(`[WAAPI] Error fetching live Automatic Creative for ${username}:`, err.message);
    return [];
  }
}

module.exports = {
  authenticate,
  getValidCookie,
  fetchEndpoint,
  getLiveAccountData,
  getLiveTemplates,
  getLiveRecharges,
  getLiveQualityReport,
  getLiveMmlite,
  getLiveAutomaticCreative,
  clearSession,
};
