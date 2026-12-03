const path = require('path');
const fs = require('fs');
const pool = require('../config/db');
const pinbot = require('./pinbot');
const { logActivity } = require('./pipeline');
const notif = require('./notificationService');

const OPT_OUT_WORDS = new Set(['stop', 'unsubscribe', 'optout', 'opt out', 'cancel']);

function normalizePhone(phone, defaultCc = '91') {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return null;
  if (digits.length === 10) return `${defaultCc}${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `${defaultCc}${digits.slice(1)}`;
  return digits;
}

async function getSettings(companyId) {
  const [rows] = await pool.query('SELECT * FROM company_whatsapp_settings WHERE company_id = ? LIMIT 1', [companyId]);
  return rows[0] || null;
}

function publicSettings(row) {
  if (!row) return { configured: false };
  const { api_key: apiKey, ...rest } = row;
  return {
    ...rest,
    configured: Boolean(apiKey && row.phone_number_id),
    api_key_masked: apiKey ? `${'•'.repeat(8)}${String(apiKey).slice(-4)}` : null,
  };
}

async function saveSettings(companyId, input = {}) {
  const existing = await getSettings(companyId);
  const pick = (key, fallback = null) => (input[key] !== undefined ? input[key] : existing?.[key] ?? fallback);
  // An empty api_key in the form means "keep the stored one".
  const apiKey = input.api_key ? String(input.api_key).trim() : existing?.api_key || null;
  const params = input.welcome_params !== undefined ? input.welcome_params : existing?.welcome_params ?? null;

  await pool.query(
    `INSERT INTO company_whatsapp_settings
       (company_id, api_key, phone_number_id, waba_id, default_country_code, auto_welcome,
        welcome_template_name, welcome_template_lang, welcome_params, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE
       api_key = VALUES(api_key), phone_number_id = VALUES(phone_number_id), waba_id = VALUES(waba_id),
       default_country_code = VALUES(default_country_code), auto_welcome = VALUES(auto_welcome),
       welcome_template_name = VALUES(welcome_template_name), welcome_template_lang = VALUES(welcome_template_lang),
       welcome_params = VALUES(welcome_params), is_active = VALUES(is_active)`,
    [
      companyId,
      apiKey,
      pick('phone_number_id') ? String(pick('phone_number_id')).trim() : null,
      pick('waba_id') ? String(pick('waba_id')).trim() : null,
      String(pick('default_country_code', '91')).replace(/\D/g, '') || '91',
      pick('auto_welcome', 0) ? 1 : 0,
      pick('welcome_template_name') ? String(pick('welcome_template_name')).trim() : null,
      pick('welcome_template_lang', 'en') || 'en',
      params === null ? null : JSON.stringify(Array.isArray(params) ? params : []),
      pick('is_active', 1) ? 1 : 0,
    ]
  );
  return publicSettings(await getSettings(companyId));
}

async function loadLead(companyId, leadId) {
  const [rows] = await pool.query(
    `SELECT l.*, u.name AS assigned_name, c.name AS company_name
     FROM leads l
     LEFT JOIN users u ON u.id = l.assigned_to
     LEFT JOIN companies c ON c.id = l.company_id
     WHERE l.id = ? AND l.company_id = ? LIMIT 1`,
    [leadId, companyId]
  );
  return rows[0] || null;
}

/**
 * Send one WhatsApp message to a lead and record it. `payload` is the full Pinbot body
 * minus `to` (built by the caller via pinbot.build*), `summary` is what the timeline shows.
 */
async function sendToLead({ companyId, leadId, build, msgType, body, purpose = null, sentBy = null, toPhone = null }) {
  const isSurfSync = Number(companyId) === 1;
  const dbSettings = (await getSettings(companyId)) || {};

  let wabaAccount = null;
  try {
    const [[row]] = await pool.query(
      'SELECT apikey, user_api_key, waba_number, phone_number_id, status FROM company_waba_accounts WHERE company_id = ? AND status = "active" LIMIT 1',
      [companyId]
    );
    wabaAccount = row || null;
  } catch (_) {}

  const activeApiKey = dbSettings?.api_key || wabaAccount?.apikey || wabaAccount?.user_api_key || (isSurfSync ? process.env.PINBOT_API_KEY : null);
  const activePhoneNumberId = dbSettings?.phone_number_id || wabaAccount?.phone_number_id || (isSurfSync ? process.env.PINBOT_PHONE_NUMBER_ID : null);

  const settings = {
    ...dbSettings,
    api_key: activeApiKey,
    phone_number_id: activePhoneNumberId,
    waba_id: dbSettings?.waba_id || null,
    default_country_code: dbSettings?.default_country_code || '91',
    is_active: dbSettings?.is_active !== undefined ? dbSettings.is_active : 1,
  };

  if (!settings.is_active || !settings.api_key || !settings.phone_number_id) {
    const err = new Error('WhatsApp is not configured for this company');
    err.status = 400;
    throw err;
  }
  const lead = await loadLead(companyId, leadId);
  if (!lead) {
    const err = new Error('Lead not found');
    err.status = 404;
    throw err;
  }
  if (lead.opted_out) {
    const err = new Error('This lead has opted out of WhatsApp messages');
    err.status = 409;
    throw err;
  }
  const to = normalizePhone(toPhone || lead.phone, settings.default_country_code);
  if (!to) {
    const err = new Error('Lead has no phone number');
    err.status = 400;
    throw err;
  }

  const payload = build(to, { lead, settings });
  const [ins] = await pool.query(
    `INSERT INTO whatsapp_messages (company_id, lead_id, direction, purpose, phone, msg_type, body, payload, status, sent_by)
     VALUES (?, ?, 'out', ?, ?, ?, ?, ?, 'queued', ?)`,
    [companyId, leadId, purpose, to, msgType, body || null, JSON.stringify(payload), sentBy]
  );
  const messageRowId = ins.insertId;

  try {
    const { waMessageId } = await pinbot.sendMessage({
      apiKey: settings.api_key,
      phoneNumberId: settings.phone_number_id,
      payload,
    });
    await pool.query("UPDATE whatsapp_messages SET status = 'sent', wa_message_id = ? WHERE id = ?", [
      waMessageId,
      messageRowId,
    ]);
    await logActivity({
      companyId,
      leadId,
      type: 'whatsapp_out',
      summary: `WhatsApp ${msgType} sent${purpose ? ` (${purpose})` : ''}`,
      meta: { message_id: messageRowId, wa_message_id: waMessageId },
      actorId: sentBy,
    });
    return { id: messageRowId, wa_message_id: waMessageId, status: 'sent' };
  } catch (err) {
    await pool.query("UPDATE whatsapp_messages SET status = 'failed', error = ? WHERE id = ?", [
      err.message.slice(0, 1000),
      messageRowId,
    ]);
    await logActivity({
      companyId,
      leadId,
      type: 'whatsapp_failed',
      summary: `WhatsApp ${msgType} failed: ${err.message}`.slice(0, 255),
      meta: { message_id: messageRowId },
      actorId: sentBy,
    });
    throw err;
  }
}

function fillParams(templateParams, lead) {
  const values = {
    name: lead?.name || '',
    company: lead?.company_name || '',
    salesperson: lead?.assigned_name || '',
  };
  const list = typeof templateParams === 'string' ? JSON.parse(templateParams || '[]') : templateParams || [];
  return list.map((p) => String(p).replace(/\{\{\s*(name|company|salesperson)\s*\}\}/g, (_, k) => values[k]));
}

/**
 * Send the approved greeting/welcome template once per lead upon ingestion. Fire-and-forget safe: never throws.
 * Duplicate protection: skips when a welcome message was already queued/sent for the lead.
 */
async function sendWelcomeIfEnabled(lead) {
  try {
    const isSurfSync = Number(lead.company_id) === 1;
    const dbSettings = (await getSettings(lead.company_id)) || {};

    let wabaAccount = null;
    try {
      const [[row]] = await pool.query(
        'SELECT apikey, user_api_key, waba_number, phone_number_id, status FROM company_waba_accounts WHERE company_id = ? AND status = "active" LIMIT 1',
        [lead.company_id]
      );
      wabaAccount = row || null;
    } catch (_) {}

    const activeApiKey = dbSettings.api_key || wabaAccount?.apikey || wabaAccount?.user_api_key || (isSurfSync ? process.env.PINBOT_API_KEY : null);
    const activePhoneNumberId = dbSettings.phone_number_id || wabaAccount?.phone_number_id || (isSurfSync ? process.env.PINBOT_PHONE_NUMBER_ID : null);

    const settings = {
      ...dbSettings,
      api_key: activeApiKey,
      phone_number_id: activePhoneNumberId,
      auto_welcome: dbSettings.auto_welcome !== undefined ? Number(dbSettings.auto_welcome) : 1,
      welcome_template_name: dbSettings.welcome_template_name || (isSurfSync ? 'greetings' : null),
      welcome_template_lang: dbSettings.welcome_template_lang || 'en',
      is_active: dbSettings.is_active !== undefined ? dbSettings.is_active : (Boolean(activeApiKey && activePhoneNumberId) ? 1 : 0),
    };

    if (!settings.is_active || !settings.api_key || !settings.phone_number_id || !settings.auto_welcome || !settings.welcome_template_name || !lead.phone) {
      console.log(`[WhatsApp Welcome] Skipping greeting for lead #${lead.id} (Company #${lead.company_id}): active=${settings.is_active}, hasCreds=${Boolean(settings.api_key && settings.phone_number_id)}, template=${settings.welcome_template_name}`);
      return null;
    }

    const [dupe] = await pool.query(
      `SELECT id FROM whatsapp_messages
       WHERE lead_id = ? AND purpose = 'welcome' AND status <> 'failed' LIMIT 1`,
      [lead.id]
    );
    if (dupe[0]) {
      console.log(`[WhatsApp Welcome] Lead #${lead.id} already received greeting message.`);
      return null;
    }

    console.log(`[WhatsApp Welcome] Ingest greeting: sending template '${settings.welcome_template_name}' (${settings.welcome_template_lang}) to lead #${lead.id} (${lead.phone})...`);

    return await sendToLead({
      companyId: lead.company_id,
      leadId: lead.id,
      msgType: 'template',
      purpose: 'welcome',
      body: `Template: ${settings.welcome_template_name}`,
      build: (to, { lead: full }) =>
        pinbot.buildTemplate(
          to,
          settings.welcome_template_name,
          settings.welcome_template_lang,
          fillParams(settings.welcome_params, full)
        ),
    });
  } catch (err) {
    console.error(`[WhatsApp Welcome] Error sending greeting for lead #${lead.id}:`, err.message);
    return null;
  }
}

async function findLeadByPhone(companyId, waPhone, defaultCc) {
  const digits = String(waPhone || '').replace(/\D/g, '');
  if (!digits) return null;
  const tail = digits.slice(-10);
  const [rows] = await pool.query(
    `SELECT * FROM leads WHERE company_id = ? AND phone IS NOT NULL
       AND RIGHT(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(phone, ' ', ''), '-', ''), '+', ''), '(', ''), ')', ''), 10) = ?
     ORDER BY id DESC LIMIT 1`,
    [companyId, tail]
  );
  return rows[0] || null;
}

function inboundBody(message) {
  return (
    message.text?.body ||
    message.button?.text ||
    message.interactive?.button_reply?.title ||
    message.interactive?.list_reply?.title ||
    message.type ||
    ''
  );
}

async function downloadMetaMedia(mediaId) {
  const token = process.env.META_SYSTEM_ACCESS_TOKEN;
  if (!token || !mediaId) return null;
  try {
    const metaRes = await fetch(`https://graph.facebook.com/v21.0/${mediaId}`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    if (!metaRes.ok) return null;
    const metaData = await metaRes.json();
    const fileUrl = metaData.url;
    const mimeType = metaData.mime_type || '';

    const binRes = await fetch(fileUrl, {
      headers: { Authorization: `Bearer ${token}`, 'User-Agent': 'curl/7.64.1' }
    });
    if (!binRes.ok) return null;

    let ext = 'ogg';
    if (mimeType.includes('mpeg') || mimeType.includes('mp3')) ext = 'mp3';
    else if (mimeType.includes('wav')) ext = 'wav';
    else if (mimeType.includes('m4a') || mimeType.includes('mp4') || mimeType.includes('aac')) ext = 'm4a';
    else if (mimeType.includes('jpeg') || mimeType.includes('jpg')) ext = 'jpg';
    else if (mimeType.includes('png')) ext = 'png';
    else if (mimeType.includes('webp')) ext = 'webp';
    else if (mimeType.includes('pdf')) ext = 'pdf';

    const uploadsInboundDir = path.resolve(__dirname, '../../uploads/inbound');
    if (!fs.existsSync(uploadsInboundDir)) fs.mkdirSync(uploadsInboundDir, { recursive: true });

    const filename = `wa_${mediaId}.${ext}`;
    const filePath = path.join(uploadsInboundDir, filename);
    const buf = Buffer.from(await binRes.arrayBuffer());
    fs.writeFileSync(filePath, buf);

    return {
      filename,
      filePath,
      relativeUrl: `/uploads/inbound/${filename}`,
      mimeType,
      fileSize: buf.length
    };
  } catch (err) {
    console.error('[Download Meta Media Error]', err.message);
    return null;
  }
}

/** Process a Meta-format webhook body (inbound messages + delivery statuses) for one company. */
async function handleWebhook(companyId, body) {
  const settings = await getSettings(companyId);
  const defaultCc = settings?.default_country_code || '91';
  const result = { inbound: [], statuses: 0 };

  for (const entry of body?.entry || []) {
    for (const change of entry.changes || []) {
      const value = change.value || {};

      for (const st of value.statuses || []) {
        const mapped = { sent: 'sent', delivered: 'delivered', read: 'read', failed: 'failed' }[st.status];
        if (!mapped || !st.id) continue;
        const error = st.errors?.[0] ? `${st.errors[0].code || ''} ${st.errors[0].title || st.errors[0].message || ''}`.trim() : null;
        // Never move a message backwards (e.g. late "sent" after "read").
        await pool.query(
          `UPDATE whatsapp_messages SET status = ?, error = COALESCE(?, error)
           WHERE company_id = ? AND wa_message_id = ?
             AND (? = 'failed' OR FIELD(status, 'queued', 'sent', 'delivered', 'read')
                                  < FIELD(?, 'queued', 'sent', 'delivered', 'read'))`,
          [mapped, error, companyId, st.id, mapped, mapped]
        );
        result.statuses += 1;
      }

      for (const message of value.messages || []) {
        const [dupe] = await pool.query('SELECT id FROM whatsapp_messages WHERE wa_message_id = ? LIMIT 1', [message.id]);
        if (dupe[0]) continue;

        const lead = await findLeadByPhone(companyId, message.from, defaultCc);
        let text = inboundBody(message);
        let msgType = message.type || 'text';
        let payload = { ...message };

        const mediaId = message.image?.id || message.audio?.id || message.voice?.id || message.document?.id;
        if (mediaId) {
          const downloaded = await downloadMetaMedia(mediaId);
          if (downloaded) {
            payload.link = downloaded.relativeUrl;
            payload.media_url = downloaded.relativeUrl;
            payload.mime_type = downloaded.mimeType;
          }
          if (msgType === 'audio' || msgType === 'voice') {
            text = text || '🎙️ Voice note';
          } else if (msgType === 'image') {
            text = text || '[Photo]';
          }
        }

        await pool.query(
          `INSERT INTO whatsapp_messages
             (company_id, lead_id, direction, wa_message_id, phone, msg_type, body, payload, status)
           VALUES (?, ?, 'in', ?, ?, ?, ?, ?, 'received')`,
          [companyId, lead?.id || null, message.id, message.from, msgType, text, JSON.stringify(payload)]
        );

        if (lead) {
          // Auto-cancel future pending reminders because lead has actively replied
          try {
            await pool.query(
              "UPDATE lead_reminders SET status = 'cancelled', notes = 'Auto-cancelled: Lead replied on WhatsApp' WHERE lead_id = ? AND status = 'pending'",
              [lead.id]
            );
          } catch (remErr) {
            console.error('[WhatsApp] Error cancelling reminders on reply:', remErr.message);
          }

          await logActivity({
            companyId,
            leadId: lead.id,
            type: 'whatsapp_in',
            summary: `Reply: ${text}`.slice(0, 255),
            meta: { wa_message_id: message.id },
          });
          if (OPT_OUT_WORDS.has(text.trim().toLowerCase())) {
            await pool.query('UPDATE leads SET opted_out = 1 WHERE id = ?', [lead.id]);
            await logActivity({ companyId, leadId: lead.id, type: 'opt_out', summary: 'Lead opted out of WhatsApp' });
          }
          notif.notifyWhatsAppReply(lead, text).catch(console.error);
          result.inbound.push({ lead_id: lead.id, wa_message_id: message.id });
        }
      }
    }
  }
  return result;
}

module.exports = {
  normalizePhone,
  getSettings,
  publicSettings,
  saveSettings,
  sendToLead,
  sendWelcomeIfEnabled,
  findLeadByPhone,
  downloadMetaMedia,
  handleWebhook,
};
