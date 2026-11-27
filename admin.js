(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const cfg = window.ATHAR_CONFIG || {};
  const client = window.supabase?.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  const login = $('adminLogin'), dashboard = $('adminDashboard'), loginMsg = $('adminLoginMsg');
  let all = [], currentUser = null;
  const statusLabel = { pending: 'قيد المراجعة', accepted: 'مقبول', rejected: 'مرفوض' };
  const setMessage = msg => { const n = $('adminStatus'); if (n) n.textContent = msg || ''; };
  if (!client) { loginMsg.textContent = 'تعذر تحميل Supabase. تحقق من إعدادات js/config.js.'; return; }

  $('adminLoginForm')?.addEventListener('submit', async e => {
    e.preventDefault(); loginMsg.textContent = 'جارٍ تسجيل الدخول...';
    const f = new FormData(e.currentTarget), button = e.currentTarget.querySelector('button');
    button.disabled = true;
    try {
      const { data, error } = await client.auth.signInWithPassword({ email: String(f.get('email')).trim(), password: String(f.get('password')) });
      if (error) throw error;
      await verifyAdmin(data.user);
    } catch (err) { loginMsg.textContent = 'تعذر تسجيل الدخول: ' + (err.message || 'خطأ غير متوقع'); }
    finally { button.disabled = false; }
  });

  async function verifyAdmin(user) {
    const { data: profile, error } = await client.from('profiles').select('role').eq('id', user.id).maybeSingle();
    if (error) throw error;
    if (!profile || profile.role !== 'admin') { await client.auth.signOut(); throw new Error('هذا الحساب لا يملك صلاحية المشرف. تحقق من role في profiles.'); }
    currentUser = user; login.style.display = 'none'; dashboard.style.display = 'block';
    $('logoutBtn').style.display = 'inline-block'; await loadApplications();
  }

  async function restore() {
    const { data: { session } } = await client.auth.getSession();
    if (!session) return;
    try { await verifyAdmin(session.user); } catch (err) { loginMsg.textContent = err.message; await client.auth.signOut(); }
  }

  async function loadApplications() {
    setMessage('جارٍ تحميل الطلبات...');
    const { data, error } = await client.from('membership_applications')
      .select('id,full_name,email,phone,major,study_level,interest,motivation,status,member_number,created_at,reviewed_at')
      .order('created_at', { ascending: false });
    if (error) { setMessage('تعذر تحميل الطلبات: ' + error.message); return; }
    all = data || [];
    $('total').textContent = all.length;
    $('pend').textContent = all.filter(x => x.status === 'pending').length;
    $('acc').textContent = all.filter(x => x.status === 'accepted').length;
    $('rej').textContent = all.filter(x => x.status === 'rejected').length;
    render(); setMessage('تم تحديث البيانات بنجاح.');
  }

  function render() {
    const q = ($('searchInput')?.value || '').trim().toLocaleLowerCase('ar');
    const filter = $('statusFilter')?.value || 'all';
    const rows = all.filter(x => (filter === 'all' || x.status === filter) &&
      [x.full_name, x.email, x.phone, x.major, x.study_level, x.interest].some(v => String(v || '').toLocaleLowerCase('ar').includes(q)));
    const body = $('rows'); body.replaceChildren(); $('empty').style.display = rows.length ? 'none' : 'block';
    rows.forEach(item => {
      const tr = document.createElement('tr');
      const name = document.createElement('td'); name.textContent = item.full_name || '—';
      const date = document.createElement('small'); date.textContent = item.created_at ? new Date(item.created_at).toLocaleDateString('ar-DZ') : ''; name.appendChild(date); tr.appendChild(name);
      const memberNo = document.createElement('td'); memberNo.textContent = item.member_number || '—'; tr.appendChild(memberNo);
      const contact = document.createElement('td'); contact.textContent = item.email || '—'; const phone = document.createElement('small'); phone.textContent = item.phone || '—'; contact.appendChild(phone); tr.appendChild(contact);
      const study = document.createElement('td'); study.textContent = item.major || '—'; const level = document.createElement('small'); level.textContent = item.study_level || '—'; study.appendChild(level); tr.appendChild(study);
      const interest = document.createElement('td'); interest.textContent = item.interest || '—'; tr.appendChild(interest);
      const status = document.createElement('td'); const badge = document.createElement('span'); badge.className = 'status ' + (item.status || 'pending'); badge.textContent = statusLabel[item.status] || '—'; status.appendChild(badge); tr.appendChild(status);
      const actions = document.createElement('td'), wrap = document.createElement('div'); wrap.className = 'actions';
      const details = document.createElement('button'); details.className = 'details'; details.textContent = 'التفاصيل'; details.onclick = () => alert('الاسم: ' + (item.full_name || '—') + '\nالبريد: ' + (item.email || '—') + '\nالهاتف: ' + (item.phone || '—') + '\nالتخصص: ' + (item.major || '—') + '\nالمستوى: ' + (item.study_level || '—') + '\nالاهتمام: ' + (item.interest || '—') + '\n\nالدافع:\n' + (item.motivation || 'لم يذكر')); wrap.appendChild(details);
      if (item.status !== 'accepted') { const b = document.createElement('button'); b.className = 'accept'; b.textContent = 'قبول'; b.onclick = () => changeStatus(item.id, 'accepted'); wrap.appendChild(b); }
      if (item.status !== 'rejected') { const b = document.createElement('button'); b.className = 'reject'; b.textContent = 'رفض'; b.onclick = () => changeStatus(item.id, 'rejected'); wrap.appendChild(b); }
      actions.appendChild(wrap); tr.appendChild(actions); body.appendChild(tr);
    });
  }

  async function changeStatus(id, status) {
    if (!currentUser) return;
    if (!confirm(status === 'accepted' ? 'هل تريد قبول هذا الطلب؟' : 'هل تريد رفض هذا الطلب؟')) return;
    setMessage('جارٍ تحديث حالة الطلب...');
    const { error } = await client.from('membership_applications').update({ status, reviewed_by: currentUser.id, reviewed_at: new Date().toISOString() }).eq('id', id);
    if (error) { setMessage('تعذر تحديث الطلب: ' + error.message); return; }
    await loadApplications();
  }

  function exportCSV() {
    const headers = ['الاسم الكامل','البريد الإلكتروني','الهاتف','التخصص','المستوى','الاهتمام','الدافع','الحالة','تاريخ التسجيل'];
    const values = all.map(x => [x.full_name,x.email,x.phone,x.major,x.study_level,x.interest,x.motivation,statusLabel[x.status] || x.status,x.created_at]);
    const csv = '\uFEFF' + [headers, ...values].map(row => row.map(v => '"' + String(v ?? '').replaceAll('"','""') + '"').join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a'); a.href = url; a.download = 'athar-membership-applications.csv'; a.click(); URL.revokeObjectURL(url);
  }

  $('statusFilter')?.addEventListener('change', render);
  $('searchInput')?.addEventListener('input', render);
  $('refreshBtn')?.addEventListener('click', loadApplications);
  $('exportBtn')?.addEventListener('click', exportCSV);
  window.adminLogout = async () => { await client.auth.signOut(); currentUser = null; dashboard.style.display = 'none'; login.style.display = 'block'; $('logoutBtn').style.display = 'none'; loginMsg.textContent = 'تم تسجيل الخروج.'; };
  $('logoutBtn')?.addEventListener('click', window.adminLogout);
  window.showPublic = () => { location.href = 'index.html'; };
  restore();
})();
