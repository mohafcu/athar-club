
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const cfg = window.ATHAR_CONFIG || {};
  const PHOTO_BUCKET = 'member-photos';

  const db = window.supabase?.createClient(
    cfg.SUPABASE_URL,
    cfg.SUPABASE_PUBLISHABLE_KEY,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    }
  );

  const authPanel = $('authPanel');
  const dashboard = $('dashboard');
  let activeMemberId = null;

  const showMessage = (node, message, error = false) => {
    if (!node) return;
    node.textContent = message;
    node.className = 'message show' + (error ? ' error' : '');
  };

  const clearMessage = node => {
    if (!node) return;
    node.textContent = '';
    node.className = 'message';
  };

  const setBusy = (button, busy, label) => {
    if (!button) return;

    button.disabled = busy;

    if (busy) {
      button.dataset.oldText = button.textContent;
      button.textContent = label;
    } else {
      button.textContent = button.dataset.oldText || button.textContent;
    }
  };

  const formatDate = value =>
    value
      ? new Date(value).toLocaleDateString('ar-DZ', {
          year: 'numeric',
          month: 'long',
          day: 'numeric'
        })
      : '—';

  // التنقل بين وجهي البطاقة
  function showCardFace(face) {
    const front = $('cardFront');
    const back = $('cardBack');
    const frontBtn = $('showFrontBtn');
    const backBtn = $('showBackBtn');

    if (!front || !back) return;

    const showFront = face === 'front';

    front.classList.toggle('active', showFront);
    back.classList.toggle('active', !showFront);

    frontBtn?.classList.toggle('active', showFront);
    backBtn?.classList.toggle('active', !showFront);
  }

  $('showFrontBtn')?.addEventListener('click', () => showCardFace('front'));
  $('showBackBtn')?.addEventListener('click', () => showCardFace('back'));

  // مسار صورة العضو في Supabase Storage
  function getMemberPhotoPath(userId) {
    return `${userId}/profile`;
  }

  // تحميل صورة العضو من Supabase
  async function loadMemberPhoto(userId) {
    const photo = $('memberPhoto');
    if (!photo) return;

    photo.src = 'assets/logo.jpg';

    try {
      const path = getMemberPhotoPath(userId);

      const { data, error } = await db.storage
        .from(PHOTO_BUCKET)
        .createSignedUrl(path, 60 * 60);

      if (error) {
        // عدم وجود صورة بعد أمر طبيعي للعضو الجديد
        console.info('لا توجد صورة محفوظة لهذا العضو بعد.');
        return;
      }

      if (data?.signedUrl) {
        photo.src = data.signedUrl;
      }
    } catch (error) {
      console.error('تعذر تحميل صورة العضو:', error);
    }
  }

  // رفع صورة العضو إلى Supabase Storage
  $('memberPhotoInput')?.addEventListener('change', async event => {
    const file = event.target.files?.[0];

    if (!file || !activeMemberId) return;

    clearMessage($('dashboardMessage'));

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp'
    ];

    if (!allowedTypes.includes(file.type)) {
      showMessage(
        $('dashboardMessage'),
        'يرجى اختيار صورة بصيغة JPG أو PNG أو WEBP.',
        true
      );
      event.target.value = '';
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      showMessage(
        $('dashboardMessage'),
        'حجم الصورة يجب ألا يتجاوز 2 ميغابايت.',
        true
      );
      event.target.value = '';
      return;
    }

    const input = event.target;

    try {
      input.disabled = true;

      showMessage(
        $('dashboardMessage'),
        'جارٍ رفع الصورة وحفظها...'
      );

      const path = getMemberPhotoPath(activeMemberId);

      const { error: uploadError } = await db.storage
        .from(PHOTO_BUCKET)
        .upload(path, file, {
          cacheControl: '3600',
          contentType: file.type,
          upsert: true
        });

      if (uploadError) throw uploadError;

      await loadMemberPhoto(activeMemberId);

      showMessage(
        $('dashboardMessage'),
        'تم رفع صورة العضو وحفظها بنجاح في قاعدة التخزين.'
      );

    } catch (error) {
      console.error('Photo upload error:', error);

      showMessage(
        $('dashboardMessage'),
        'تعذر رفع الصورة. تحقق من إعدادات Storage والسياسات في Supabase. ' +
          (error.message || ''),
        true
      );
    } finally {
      input.disabled = false;
      input.value = '';
    }
  });

  // إنشاء رمز QR ورقم العضوية
  function renderMembershipQr(token, memberNo) {
    const qrBox = $('memberQr');
    if (!qrBox) return;

    qrBox.replaceChildren();

    if (!token) {
      qrBox.textContent = 'تعذر إنشاء رمز التحقق';
      return;
    }

    const tokenString = String(token);

    const displayedNumber = memberNo || 'ATH-غير متاح';

    if ($('memberNumber')) {
      $('memberNumber').textContent = displayedNumber;
    }

    if ($('backMemberNumber')) {
      $('backMemberNumber').textContent = displayedNumber;
    }

    const verifyUrl = new URL('verify.html', window.location.href);
    verifyUrl.searchParams.set('token', tokenString);

    if (window.QRCode) {
      new QRCode(qrBox, {
        text: verifyUrl.href,
        width: 98,
        height: 98,
        colorDark: '#260811',
        colorLight: '#ffffff',
        correctLevel: QRCode.CorrectLevel.M
      });
    } else {
      qrBox.textContent = 'تعذر تحميل مولّد QR';
    }
  }

  // تجهيز البطاقة بوجهيها
  async function renderCard(app, user, name) {
    activeMemberId = user.id;

    if ($('cardMemberName')) {
      $('cardMemberName').textContent = name;
    }

    if ($('backMemberName')) {
      $('backMemberName').textContent = name;
    }

    const acceptedDate =
      app.accepted_at || app.reviewed_at || app.created_at;

    if ($('cardAcceptedDate')) {
      $('cardAcceptedDate').textContent = formatDate(acceptedDate);
    }

    if ($('memberNumber')) {
      $('memberNumber').textContent = 'ATH-غير متاح';
    }

    if ($('backMemberNumber')) {
      $('backMemberNumber').textContent = 'ATH-غير متاح';
    }

    // تحميل صورة العضو من التخزين السحابي
    await loadMemberPhoto(user.id);

    const qrBox = $('memberQr');

    if (qrBox) {
      qrBox.replaceChildren();
    }

    const {
      data: verificationToken,
      error: tokenError
    } = await db.rpc('get_my_membership_verification_token');

    if (tokenError) {
      console.error('Membership verification token:', tokenError);

      if (qrBox) {
        qrBox.textContent = 'تعذر تحميل رمز التحقق';
      }

      return;
    }

    const {
      data: membershipNumber,
      error: numberError
    } = await db.rpc('get_my_membership_number');

    if (numberError) {
      console.error('Membership number:', numberError);
      if ($('memberNumber')) $('memberNumber').textContent = 'ATH-غير متاح';
      if ($('backMemberNumber')) $('backMemberNumber').textContent = 'ATH-غير متاح';
    }

    renderMembershipQr(verificationToken, membershipNumber);
  }

  if (!db) {
    showMessage(
      $('authMessage'),
      'تعذر تحميل Supabase. تحقق من js/config.js واتصال الإنترنت.',
      true
    );
    return;
  }

  // التبديل بين تسجيل الدخول وإنشاء الحساب
  function switchTab(tab) {
    const login = tab === 'login';

    $('loginView').style.display = login ? 'block' : 'none';
    $('registerView').style.display = login ? 'none' : 'block';

    $('loginTab').classList.toggle('active', login);
    $('registerTab').classList.toggle('active', !login);

    clearMessage($('authMessage'));
  }

  $('loginTab').addEventListener('click', () => switchTab('login'));
  $('registerTab').addEventListener('click', () => switchTab('register'));

  // دخول العضو وعرض بياناته
  async function enterMember(user) {
    const {
      data: membership,
      error: memberError
    } = await db.rpc('get_my_membership');

    if (memberError) {
      throw new Error(
        'تعذر التحقق من العضوية. تأكد من تشغيل ملف SQL الخاص ببوابة الأعضاء: ' +
        memberError.message
      );
    }

    if (!membership || !membership.length) {
      await db.auth.signOut();

      throw new Error(
        'هذا البريد لا يملك طلب انضمام مقبولاً. لا يمكن الدخول إلى بوابة الأعضاء.'
      );
    }

    const {
      data: profile,
      error: profileError
    } = await db
      .from('profiles')
      .select('full_name,email,role')
      .eq('id', user.id)
      .single();

    if (profileError) throw profileError;

    // السماح للمشرف الذي لديه طلب عضوية مقبول باستخدام بوابة العضو
    // مع الإبقاء على دوره admin دون تغييره إلى member.
    if (!['member', 'admin'].includes(profile.role)) {
      throw new Error('هذا الحساب لا يملك صلاحية الوصول إلى بوابة العضوية.');
    }

    // سياسة تحديث الملف الشخصي الحالية تسمح للأعضاء فقط بتعديل الاسم.
    // نخفي هذا الجزء للمشرف حتى لا يفشل التحديث أو يتطلب تغيير دوره.
    const profileEditor = document.querySelector('.editbox');
    if (profileEditor) {
      profileEditor.style.display = profile.role === 'admin' ? 'none' : '';
    }

    const app = membership[0];
    const name = profile.full_name || app.full_name || 'عضو أثر الريادة';

    $('welcomeName').textContent = 'أهلاً بك، ' + name;
    $('memberName').textContent = name;
    $('memberEmail').textContent = user.email || app.email || '—';
    $('memberPhone').textContent = app.phone || '—';
    $('memberMajor').textContent = app.major || '—';
    $('memberLevel').textContent = app.study_level || '—';
    $('memberInterest').textContent = app.interest || '—';

    $('memberAcceptedAt').textContent = formatDate(
      app.accepted_at || app.reviewed_at || app.created_at
    );

    $('profileName').value = name;

    await renderCard(app, user, name);
    showCardFace('front');

    authPanel.style.display = 'none';
    dashboard.style.display = 'block';
  }

  // إنشاء حساب عضو
  $('registerForm').addEventListener('submit', async event => {
    event.preventDefault();

    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');

    clearMessage($('authMessage'));
    setBusy(button, true, 'جارٍ التحقق وإنشاء الحساب...');

    const data = new FormData(form);

    const full_name = String(data.get('full_name') || '').trim();
    const email = String(data.get('email') || '').trim().toLowerCase();
    const password = String(data.get('password') || '');

    try {
      const {
        data: eligible,
        error: checkError
      } = await db.rpc(
        'can_register_member',
        { p_email: email }
      );

      if (checkError) {
        throw new Error(
          'تعذر التحقق من قبول الطلب. شغّل ملف إعداد بوابة الأعضاء SQL أولاً. ' +
          checkError.message
        );
      }

      if (!eligible) {
        throw new Error(
          'لم نجد طلباً مقبولاً بهذا البريد الإلكتروني. تأكد من البريد أو انتظر قرار الإدارة.'
        );
      }

      const {
        data: result,
        error
      } = await db.auth.signUp({
        email,
        password,
        options: {
          data: { full_name }
        }
      });

      if (error) throw error;

      if (result.session && result.user) {
        await enterMember(result.user);
      } else {
        form.reset();
        switchTab('login');

        showMessage(
          $('authMessage'),
          'تم إنشاء الحساب. افتح رسالة التأكيد التي أرسلناها إلى بريدك الإلكتروني، ثم ارجع إلى صفحة بوابة الأعضاء وسجّل الدخول.'
        );
      }

    } catch (error) {
      console.error(error);

      showMessage(
        $('authMessage'),
        error.message || 'حدث خطأ أثناء إنشاء الحساب.',
        true
      );
    } finally {
      setBusy(button, false);
    }
  });

  // تسجيل الدخول
  $('loginForm').addEventListener('submit', async event => {
    event.preventDefault();

    const form = event.currentTarget;
    const button = form.querySelector('button[type="submit"]');

    clearMessage($('authMessage'));
    setBusy(button, true, 'جارٍ تسجيل الدخول...');

    const data = new FormData(form);

    try {
      const {
        data: result,
        error
      } = await db.auth.signInWithPassword({
        email: String(data.get('email') || '').trim().toLowerCase(),
        password: String(data.get('password') || '')
      });

      if (error) throw error;

      await enterMember(result.user);

    } catch (error) {
      console.error(error);

      showMessage(
        $('authMessage'),
        error.message || 'تعذر تسجيل الدخول.',
        true
      );
    } finally {
      setBusy(button, false);
    }
  });

  // تعديل اسم العضو
  $('profileForm').addEventListener('submit', async event => {
    event.preventDefault();

    const button = event.currentTarget.querySelector('button[type="submit"]');

    setBusy(button, true, 'جارٍ الحفظ...');
    clearMessage($('dashboardMessage'));

    try {
      const {
        data: { user },
        error: authError
      } = await db.auth.getUser();

      if (authError || !user) {
        throw authError || new Error('انتهت الجلسة. سجّل الدخول مجدداً.');
      }

      const full_name = $('profileName').value.trim();

      const { error } = await db
        .from('profiles')
        .update({ full_name })
        .eq('id', user.id);

      if (error) throw error;

      $('memberName').textContent = full_name;
      $('welcomeName').textContent = 'أهلاً بك، ' + full_name;
      $('cardMemberName').textContent = full_name;
      $('backMemberName').textContent = full_name;

      showMessage($('dashboardMessage'), 'تم حفظ اسمك بنجاح.');

    } catch (error) {
      showMessage(
        $('dashboardMessage'),
        error.message || 'تعذر حفظ التعديلات.',
        true
      );
    } finally {
      setBusy(button, false);
    }
  });

  // طباعة الوجهين أو حفظهما PDF
  $('printCardBtn')?.addEventListener('click', () => {
    window.print();
  });

  // تسجيل الخروج
  $('logoutBtn').addEventListener('click', async () => {
    await db.auth.signOut();

    activeMemberId = null;
    dashboard.style.display = 'none';
    authPanel.style.display = 'block';

    switchTab('login');

    showMessage($('authMessage'), 'تم تسجيل الخروج بنجاح.');
  });

  // استعادة جلسة العضو
  (async () => {
    const {
      data: { session }
    } = await db.auth.getSession();

    if (session) {
      try {
        await enterMember(session.user);
      } catch (error) {
        console.error(error);

        showMessage(
          $('authMessage'),
          error.message || 'تعذر استعادة الجلسة.',
          true
        );
      }
    }
  })();

})();
