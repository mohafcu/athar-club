(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const menuToggle = $('menuToggle');
  const navLinks = $('navLinks');
  menuToggle?.addEventListener('click', () => navLinks?.classList.toggle('open'));
  navLinks?.querySelectorAll('a').forEach(a => a.addEventListener('click', () => navLinks.classList.remove('open')));
  const form = $('joinForm');
  if (!form) return;
  const success = $('success') || $('successMessage');
  const errorBox = $('errorMessage');
  const submit = form.querySelector('button[type="submit"],button');
  const show = (node, message) => { if (node) { node.textContent = message; node.classList.add('show'); node.style.display = 'block'; } };
  const hide = node => { if (node) { node.textContent = ''; node.classList.remove('show'); } };
  form.addEventListener('submit', async event => {
    event.preventDefault(); hide(success); hide(errorBox);
    const cfg = window.ATHAR_CONFIG || {};
    if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_PUBLISHABLE_KEY) {
      show(errorBox, 'تعذر الاتصال بالخدمة. تحقق من إعدادات Supabase في js/config.js.'); return;
    }
    const original = submit?.innerHTML || 'إرسال الطلب';
    if (submit) { submit.disabled = true; submit.textContent = 'جارٍ إرسال الطلب...'; }
    const data = new FormData(form);
    const payload = {
      full_name: String(data.get('full_name') || data.get('name') || '').trim(),
      email: String(data.get('email') || '').trim().toLowerCase(),
      phone: String(data.get('phone') || '').trim(),
      major: String(data.get('major') || '').trim(),
      study_level: String(data.get('study_level') || data.get('level') || '').trim(),
      interest: String(data.get('interest') || '').trim(),
      motivation: String(data.get('motivation') || '').trim(),
      status: 'pending'
    };
    try {
      const db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_PUBLISHABLE_KEY);
      const { error } = await db.from('membership_applications').insert(payload);
      if (error) throw error;
      form.reset(); show(success, 'تم استلام طلبك بنجاح! ستقوم إدارة النادي بمراجعته والتواصل معك.');
      success?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) {
      console.error(err); show(errorBox, 'لم نتمكن من إرسال الطلب: ' + (err.message || 'تحقق من الاتصال وإعدادات قاعدة البيانات.'));
    } finally { if (submit) { submit.disabled = false; submit.innerHTML = original; } }
  });
})();
