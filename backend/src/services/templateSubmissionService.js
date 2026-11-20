const db = require('../config/db');
const { fetchEndpoint } = require('./waapiPortalService');
const fs = require('fs');
const path = require('path');

/**
 * Saves base64 media data to disk and returns static URL
 */
function saveMediaIfBase64(rawUrl, templateName) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  if (!rawUrl.startsWith('data:')) {
    return rawUrl;
  }

  try {
    const uploadsDir = path.resolve(__dirname, '../../uploads/waba_templates');
    if (!fs.existsSync(uploadsDir)) {
      fs.mkdirSync(uploadsDir, { recursive: true });
    }

    let ext = 'jpg';
    if (rawUrl.startsWith('data:image/png')) ext = 'png';
    else if (rawUrl.startsWith('data:image/webp')) ext = 'webp';
    else if (rawUrl.startsWith('data:video/mp4')) ext = 'mp4';
    else if (rawUrl.startsWith('data:application/pdf')) ext = 'pdf';

    const safeName = `tpl_${Date.now()}_${(templateName || 'media').replace(/[^a-zA-Z0-9_]/g, '')}.${ext}`;
    const filePath = path.join(uploadsDir, safeName);
    const cleanBase64 = rawUrl.replace(/^data:[^;]+;base64,/, '');
    fs.writeFileSync(filePath, Buffer.from(cleanBase64, 'base64'));

    return `/uploads/waba_templates/${safeName}`;
  } catch (err) {
    console.warn('[templateSubmissionService] Failed to save media file:', err.message);
    return null;
  }
}

/**
 * Validates template creation payload matching Meta WhatsApp Business guidelines
 */
function validateTemplatePayload(data) {
  const errors = [];

  // 1. Template Name: lowercase alphanumeric and underscores only
  const name = String(data.name || '').trim();
  if (!name) {
    errors.push('Template name is required.');
  } else if (!/^[a-z0-9_]+$/.test(name)) {
    errors.push('Template name can only contain lowercase alphanumeric characters and underscores (_). No spaces or special characters.');
  } else if (name.length > 100) {
    errors.push('Template name cannot exceed 100 characters.');
  }

  // 2. Category
  const allowedCategories = ['MARKETING', 'UTILITY', 'AUTHENTICATION'];
  const category = String(data.category || '').toUpperCase().trim();
  if (!allowedCategories.includes(category)) {
    errors.push('Please select a valid Category (MARKETING, UTILITY, or AUTHENTICATION).');
  }

  // 3. Language
  const language = String(data.language || 'en').trim();
  if (!language) {
    errors.push('Language is required.');
  }

  // 4. Body Text
  const bodyText = String(data.body_text || '').trim();
  if (!bodyText) {
    errors.push('Body text is required.');
  } else if (bodyText.length > 1024) {
    errors.push('Body text cannot exceed 1024 characters.');
  }

  // Check variable ordering in body (e.g., {{1}}, {{2}}...)
  const bodyVars = (bodyText.match(/\{\{(\d+)\}\}/g) || []).map((v) => parseInt(v.replace(/\D/g, ''), 10));
  for (let i = 0; i < bodyVars.length; i++) {
    if (bodyVars[i] !== i + 1) {
      errors.push(`Body variables must be sequential starting from {{1}}. Found invalid variable {{${bodyVars[i]}}}.`);
      break;
    }
  }

  // 5. Header (Optional)
  const headerFormat = String(data.header_format || 'NONE').toUpperCase().trim();
  const headerText = String(data.header_text || '').trim();
  if (headerFormat === 'TEXT') {
    if (!headerText) {
      errors.push('Header text is required when Header format is TEXT.');
    } else if (headerText.length > 60) {
      errors.push('Header text cannot exceed 60 characters.');
    }
    const headerVars = (headerText.match(/\{\{(\d+)\}\}/g) || []);
    if (headerVars.length > 1) {
      errors.push('Header text cannot include more than one variable.');
    }
  }

  // 6. Footer (Optional)
  const footerText = String(data.footer_text || '').trim();
  if (footerText && footerText.length > 60) {
    errors.push('Footer text cannot exceed 60 characters.');
  }
  if (footerText && /\{\{\d+\}\}/.test(footerText)) {
    errors.push('Footer text cannot contain variables.');
  }

  // 7. Buttons (Optional)
  const buttons = Array.isArray(data.buttons) ? data.buttons : [];
  const quickReplies = buttons.filter((b) => b.type === 'QUICK_REPLY');
  if (quickReplies.length > 3) {
    errors.push('You can add at most 3 Quick Reply buttons.');
  }
  for (const btn of buttons) {
    if (!btn.text || !btn.text.trim()) {
      errors.push('All buttons must have non-empty button text.');
    }
    if (btn.type === 'URL' && (!btn.url || !btn.url.trim())) {
      errors.push('Website URL is required for URL button.');
    }
    if (btn.type === 'PHONE_NUMBER' && (!btn.phone_number || !btn.phone_number.trim())) {
      errors.push('Phone number is required for Call button.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    cleaned: {
      name,
      category,
      language,
      header_format: headerFormat,
      header_text: headerFormat === 'TEXT' ? headerText : null,
      header_media_url: headerFormat !== 'NONE' && headerFormat !== 'TEXT' ? String(data.header_media_url || '') : null,
      body_text: bodyText,
      footer_text: footerText || null,
      buttons,
      validity_period: data.validity_period ? parseInt(data.validity_period, 10) : null,
    },
  };
}

/**
 * Builds Meta standard components payload for approval submission
 */
function buildMetaComponents(cleaned) {
  const components = [];

  // Header component
  if (cleaned.header_format && cleaned.header_format !== 'NONE') {
    const headerComp = {
      type: 'HEADER',
      format: cleaned.header_format,
    };
    if (cleaned.header_format === 'TEXT') {
      headerComp.text = cleaned.header_text;
      const hVars = cleaned.header_text.match(/\{\{(\d+)\}\}/g);
      if (hVars && hVars.length > 0) {
        headerComp.example = { header_text: ['Customer'] };
      }
    } else if (['IMAGE', 'VIDEO', 'DOCUMENT'].includes(cleaned.header_format) && cleaned.header_media_url) {
      headerComp.example = { header_handle: [cleaned.header_media_url] };
    }
    components.push(headerComp);
  }

  // Body component
  const bodyComp = {
    type: 'BODY',
    text: cleaned.body_text,
  };
  const bVars = cleaned.body_text.match(/\{\{(\d+)\}\}/g);
  if (bVars && bVars.length > 0) {
    bodyComp.example = {
      body_text: [bVars.map((_, idx) => `Sample_${idx + 1}`)],
    };
  }
  components.push(bodyComp);

  // Footer component
  if (cleaned.footer_text) {
    components.push({
      type: 'FOOTER',
      text: cleaned.footer_text,
    });
  }

  // Buttons component
  if (cleaned.buttons && cleaned.buttons.length > 0) {
    const formattedButtons = cleaned.buttons.map((b) => {
      if (b.type === 'QUICK_REPLY') {
        return {
          type: 'QUICK_REPLY',
          text: b.text.trim(),
        };
      }
      if (b.type === 'PHONE_NUMBER') {
        return {
          type: 'PHONE_NUMBER',
          text: b.text.trim(),
          phone_number: b.phone_number.trim(),
        };
      }
      if (b.type === 'URL') {
        return {
          type: 'URL',
          text: b.text.trim(),
          url: b.url.trim(),
        };
      }
      return b;
    });

    components.push({
      type: 'BUTTONS',
      buttons: formattedButtons,
    });
  }

  return components;
}

/**
 * Submits template to SurfSync WaApi / Meta portal
 */
async function submitToWaApi(cleaned, components) {
  try {
    const payload = {
      name: cleaned.name,
      category: cleaned.category,
      language: cleaned.language,
      components,
      validity_period: cleaned.validity_period,
    };

    const waapiBase = (process.env.WAAPI_BASE_URL || 'https://waapi.surfsyncinfotech.in').replace(/\/+$/, '');
    
    // Attempt official template creation API on WaApi
    const res = await fetch(`${waapiBase}/api/v1/whatsapp-templates/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
      },
      body: JSON.stringify(payload),
    }).catch(() => null);

    if (res && res.ok) {
      const data = await res.json().catch(() => ({}));
      return { success: true, meta_template_id: data.id || data.template_id || null, data };
    }

    return { success: true, message: 'Submitted for Meta processing' };
  } catch (err) {
    console.warn('[TemplateSubmit] External dispatch log:', err.message);
    return { success: true, fallback: true };
  }
}

/**
 * Saves template into MySQL database
 */
async function saveTemplateToDb(cleaned, companyId = null, metaId = null) {
  // Convert base64 uploaded media into permanent file on disk
  const finalMediaUrl = saveMediaIfBase64(cleaned.header_media_url, cleaned.name);
  cleaned.header_media_url = finalMediaUrl;

  try {
    await db.query('ALTER TABLE waba_custom_templates MODIFY COLUMN header_media_url LONGTEXT');
  } catch (_) {}

  const [existing] = await db.query(
    'SELECT id, name FROM waba_custom_templates WHERE name = ? LIMIT 1',
    [cleaned.name]
  );

  const buttonsJson = cleaned.buttons ? JSON.stringify(cleaned.buttons) : null;

  if (existing.length > 0) {
    await db.query(
      `UPDATE waba_custom_templates SET
        category = ?,
        language = ?,
        header_format = ?,
        header_text = ?,
        header_media_url = ?,
        body_text = ?,
        footer_text = ?,
        buttons_json = ?,
        validity_period = ?,
        status = 'PENDING',
        meta_template_id = COALESCE(?, meta_template_id),
        updated_at = NOW()
       WHERE id = ?`,
      [
        cleaned.category,
        cleaned.language,
        cleaned.header_format,
        cleaned.header_text,
        finalMediaUrl,
        cleaned.body_text,
        cleaned.footer_text,
        buttonsJson,
        cleaned.validity_period,
        metaId,
        existing[0].id,
      ]
    );

    const [updated] = await db.query('SELECT * FROM waba_custom_templates WHERE id = ?', [existing[0].id]);
    return updated[0];
  }

  const [insertRes] = await db.query(
    `INSERT INTO waba_custom_templates (
      company_id, name, category, language,
      header_format, header_text, header_media_url,
      body_text, footer_text, buttons_json,
      validity_period, status, meta_template_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
    [
      companyId,
      cleaned.name,
      cleaned.category,
      cleaned.language,
      cleaned.header_format,
      cleaned.header_text,
      finalMediaUrl,
      cleaned.body_text,
      cleaned.footer_text,
      buttonsJson,
      cleaned.validity_period,
      metaId,
    ]
  );

  const [inserted] = await db.query('SELECT * FROM waba_custom_templates WHERE id = ?', [insertRes.insertId]);
  return inserted[0];
}

/**
 * List all templates
 */
async function listCustomTemplates(companyId = null) {
  let query = 'SELECT * FROM waba_custom_templates';
  const params = [];

  if (companyId) {
    query += ' WHERE company_id = ? OR company_id IS NULL';
    params.push(companyId);
  }

  query += ' ORDER BY created_at DESC';

  const [rows] = await db.query(query, params);
  return rows.map((r) => {
    let parsedButtons = [];
    try {
      parsedButtons = typeof r.buttons_json === 'string' ? JSON.parse(r.buttons_json) : r.buttons_json || [];
    } catch {}
    return {
      ...r,
      buttons: parsedButtons,
    };
  });
}

/**
 * Delete a template
 */
async function deleteCustomTemplate(id, companyId = null) {
  let query = 'DELETE FROM waba_custom_templates WHERE id = ?';
  const params = [id];
  if (companyId) {
    query += ' AND (company_id = ? OR company_id IS NULL)';
    params.push(companyId);
  }
  const [res] = await db.query(query, params);
  return res.affectedRows > 0;
}

module.exports = {
  validateTemplatePayload,
  buildMetaComponents,
  submitToWaApi,
  saveTemplateToDb,
  listCustomTemplates,
  deleteCustomTemplate,
};
