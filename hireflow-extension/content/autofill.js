/**
 * autofill.js
 * Detects and fills job application form fields on any page.
 * Handles India-specific fields: CTC, notice period, 10th/12th %.
 * Flashes filled fields green.
 */

/* global chrome */

'use strict';

(function () {
  'use strict';

  /**
   * Field map: patterns to match labels/names/placeholders → profile field key.
   * Order matters — more specific patterns first.
   */
  const FIELD_MAP = [
    { patterns: [/full.?name/i, /your name/i, /applicant.?name/i, /first.*last/i], key: 'name' },
    { patterns: [/first.?name/i, /given.?name/i], key: 'firstName' },
    { patterns: [/last.?name/i, /surname/i, /family.?name/i], key: 'lastName' },
    { patterns: [/email/i, /e-mail/i], key: 'email' },
    { patterns: [/phone/i, /mobile/i, /contact.?number/i, /cell/i], key: 'phone' },
    { patterns: [/city/i, /location/i, /current.?city/i], key: 'city' },
    { patterns: [/notice.?period/i, /availability/i, /join/i], key: 'notice_period' },
    { patterns: [/experience/i, /years.?of.?exp/i], key: 'experienceText' },
    { patterns: [/current.?ctc/i, /current.?salary/i, /ctc/i], key: 'current_ctc' },
    { patterns: [/expected.?ctc/i, /expected.?salary/i, /desired.?salary/i], key: 'expected_ctc' },
    { patterns: [/10th|ssc|matriculation|class.?10/i], key: 'tenth_percent' },
    { patterns: [/12th|hsc|class.?12|intermediate/i], key: 'twelfth_percent' },
    { patterns: [/graduation|degree|cgpa|gpa|percentage/i], key: 'graduation_percent' },
    { patterns: [/college|university|institute/i], key: 'college' },
    { patterns: [/skills/i], key: 'skillsText' },
    { patterns: [/linkedin/i], key: 'linkedin' },
    { patterns: [/github/i, /portfolio/i], key: 'github' },
  ];

  /**
   * Checks if a field element matches any pattern for a given label context.
   * @param {Element} el
   * @param {RegExp[]} patterns
   * @returns {boolean}
   */
  function matchesPatterns(el, patterns) {
    const name = (el.name || '').toLowerCase();
    const id = (el.id || '').toLowerCase();
    const placeholder = (el.placeholder || '').toLowerCase();
    const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();

    // Find associated label text
    let labelText = '';
    if (el.id) {
      const label = document.querySelector(`label[for="${el.id}"]`);
      if (label) labelText = label.innerText.toLowerCase();
    }
    const parent = el.closest('label, .form-group, .field-wrap, [class*="form"]');
    if (parent) labelText += ' ' + (parent.innerText || '').toLowerCase().slice(0, 60);

    const textToCheck = `${name} ${id} ${placeholder} ${ariaLabel} ${labelText}`;
    return patterns.some((p) => p.test(textToCheck));
  }

  /**
   * Flashes an element green briefly.
   * @param {Element} el
   */
  function flashGreen(el) {
    el.classList.add('hf-filled');
    setTimeout(() => el.classList.remove('hf-filled'), 2000);
  }

  /**
   * Sets the value of a field and dispatches input/change events
   * (needed for React/Vue controlled inputs).
   * @param {Element} el
   * @param {string}  value
   */
  function setFieldValue(el, value) {
    if (!value) return;

    const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
      window.HTMLInputElement.prototype, 'value'
    )?.set;
    const nativeTextAreaSetter = Object.getOwnPropertyDescriptor(
      window.HTMLTextAreaElement.prototype, 'value'
    )?.set;

    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
      const setter = el.tagName === 'INPUT' ? nativeInputValueSetter : nativeTextAreaSetter;
      if (setter) setter.call(el, value);
      else el.value = value;

      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      flashGreen(el);
    } else if (el.tagName === 'SELECT') {
      // Try to match option by value or text
      const option = [...el.options].find(
        (o) => o.value.toLowerCase().includes(value.toLowerCase()) ||
               o.text.toLowerCase().includes(value.toLowerCase())
      );
      if (option) {
        el.value = option.value;
        el.dispatchEvent(new Event('change', { bubbles: true }));
        flashGreen(el);
      }
    }
  }

  /**
   * Builds derived fields from the profile.
   * @param {Object} profile
   * @returns {Object} flat key → value map
   */
  function buildFieldValues(profile) {
    const skills = Array.isArray(profile.skills) ? profile.skills : [];
    const fullName = profile.name || '';
    const parts = fullName.split(' ');

    return {
      name:               fullName,
      firstName:          parts[0] || '',
      lastName:           parts.slice(1).join(' ') || '',
      email:              profile.email || '',
      phone:              profile.phone || '',
      city:               profile.city || '',
      notice_period:      profile.notice_period || 'Immediate',
      experienceText:     `${profile.experience_years || 0} years`,
      current_ctc:        profile.current_ctc || '0',
      expected_ctc:       profile.expected_ctc || '',
      tenth_percent:      profile.tenth_percent || '',
      twelfth_percent:    profile.twelfth_percent || '',
      graduation_percent: profile.graduation_percent || '',
      college:            profile.college || '',
      skillsText:         skills.join(', '),
      linkedin:           profile.linkedin || '',
      github:             profile.github || '',
    };
  }

  /**
   * Main autofill function.
   * Scans all form fields on the page and fills matching ones.
   */
  async function autofill() {
    let profile = {};
    try {
      const result = await chrome.storage.local.get('hireflow_profile');
      profile = result.hireflow_profile || {};
    } catch (_) {
      return;
    }

    if (!profile.name && !profile.email) return; // nothing to fill

    const values = buildFieldValues(profile);
    const fields = document.querySelectorAll('input, textarea, select');
    let filledCount = 0;

    fields.forEach((el) => {
      // Skip hidden, submit, checkbox, radio
      if (['hidden', 'submit', 'button', 'checkbox', 'radio', 'file'].includes(el.type)) return;
      // Skip already filled
      if (el.value && el.value.trim()) return;

      for (const { patterns, key } of FIELD_MAP) {
        if (matchesPatterns(el, patterns) && values[key]) {
          setFieldValue(el, values[key]);
          filledCount++;
          break;
        }
      }
    });

    return filledCount;
  }

  // Listen for messages from popup
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message.action === 'AUTOFILL') {
      autofill()
        .then((count) => sendResponse({ success: true, filled: count }))
        .catch((err) => sendResponse({ success: false, error: err.message }));
      return true; // keep channel open for async response
    }
  });
})();
