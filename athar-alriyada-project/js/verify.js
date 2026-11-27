(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const statusBox = $('verifyStatus');
  const cfg = window.ATHAR_CONFIG || {};
  const token = new URLSearchParams(window.location.search).get('token');
  const dateText = value => value ? new Date(value).toLocaleDateString('ar-DZ', {year:'numeric',month:'long',day:'numeric'}) : 'غير محدد';
  const showInvalid = message => { statusBox.className = 'status invalid'; statusBox.textContent = message; };

  if (!token || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) {
    showInvalid('رابط التحقق غير صالح أو غير مكتمل.');
    return;
  }
  if (!window.supabase || !cfg.SUPABASE_URL || !cfg.SUPABASE_PUBLISHABLE_KEY) {
    showInvalid('تعذر الاتصال بخدمة التحقق. يرجى المحاولة لاحقاً.');
    return;
  }

  const db = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_PUBLISHABLE_KEY, {auth:{persistSession:false,autoRefreshToken:false}});
  (async () => {
    try {
      const {data, error} = await db.rpc('verify_membership', {p_token:token});
      if (error) throw error;
      const member = Array.isArray(data) ? data[0] : data;
      if (!member) { showInvalid('لم يتم العثور على عضوية بهذا الرمز. قد تكون البطاقة غير صحيحة.'); return; }
      $('verifiedName').textContent = member.full_name || 'عضو أثر الريادة';
      $('verifiedNumber').textContent = 'ATH-' + token.replaceAll('-','').slice(0,8).toUpperCase();
      $('verifiedDate').textContent = dateText(member.accepted_at);
      $('memberDetails').hidden = false;
      if (member.membership_status === 'active') {
        statusBox.className = 'status active';
        statusBox.textContent = '✓ عضوية معتمدة وسارية';
      } else {
        statusBox.className = 'status inactive';
        statusBox.textContent = '⚠ هذه العضوية غير سارية حالياً';
      }
    } catch (error) {
      console.error(error);
      showInvalid('تعذر إتمام التحقق. تأكد من تشغيل ملف إعداد التحقق في Supabase ثم أعد المحاولة.');
    }
  })();
})();
