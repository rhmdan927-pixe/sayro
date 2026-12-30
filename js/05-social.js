
    const FREE_EPISODES_LIMIT = 10;
    function getDynamicFreeEpisodesLimit() {
      return (window.state && typeof state.freeEpisodesLimit === 'number') ? state.freeEpisodesLimit : FREE_EPISODES_LIMIT;
    }
    function getDynamicSubPlans() {
      const src = (window.state && Array.isArray(state.subPlansConfig) && state.subPlansConfig.length) ? state.subPlansConfig : SUB_PLANS;
      return src.map(p => {
        const price = Number(p.priceSar || 15.99);
        const orig = Math.max(price, Number(p.originalSar || price));
        const months = Math.max(1, Number(p.months || Math.round((p.days || 30) / 30)));
        const discountPct = orig > price ? Math.round(((orig - price) / orig) * 100) : 0;
        const perMonthSar = +(price / months).toFixed(2);
        return Object.assign({}, p, { priceSar: price, originalSar: orig, months, discountPct, perMonthSar });
      });
    }
    const SUB_PLANS = [
      {
        id: '1m', days: 30, months: 1,
        priceSar: 15.99, originalSar: 19.99, discountPct: 20, perMonthSar: 15.99,
        ar: 'شهر واحد', en: '1 Month',
        badgeAr: 'عرض الإطلاق', badgeEn: 'Launch Offer',
        compareAr: 'السعر الشهري الأساسي', compareEn: 'Standard monthly rate'
      },
      {
        id: '3m', days: 90, months: 3,
        priceSar: 39.99, originalSar: 59.99, discountPct: 33, perMonthSar: 13.33,
        ar: '3 أشهر', en: '3 Months',
        badgeAr: 'الأكثر مبيعاً 🔥', badgeEn: 'Most Popular 🔥',
        compareAr: 'أوفر بـ 2.66 ر.س كل شهر', compareEn: 'Save 2.66 SAR / mo',
        popular: true
      },
      {
        id: '6m', days: 180, months: 6,
        priceSar: 69.99, originalSar: 119.99, discountPct: 42, perMonthSar: 11.66,
        ar: '6 أشهر', en: '6 Months',
        badgeAr: 'أفضل قيمة 👑', badgeEn: 'Best Value 👑',
        compareAr: 'أوفر بـ 4.33 ر.س كل شهر', compareEn: 'Save 4.33 SAR / mo'
      }
    ];
    let sayroPlusSelectedPlanId = '3m';

    function selectSayroPlusPlan(planId) {
      if (!getDynamicSubPlans().some(p => p.id === planId)) return;
      sayroPlusSelectedPlanId = planId;
      sayroHaptic(6);
      renderSayroPlusModal();
    }

    function normalizeWhatsappInputUrl(raw) {
      const s = String(raw || '').trim();
      if (!s) return '';
      if (/^https?:\/\//i.test(s)) return sanitizeStrictHttpsUrl(s);
      const digits = s.replace(/[^\d]/g, '');
      if (digits.length >= 9 && digits.length <= 15) {
        const intl = digits.startsWith('05') ? ('966' + digits.slice(1)) : (digits.startsWith('5') && digits.length === 9 ? ('966' + digits) : digits);
        return `https://wa.me/${intl}`;
      }
      return '';
    }

    function normalizeTelegramInputUrl(raw) {
      const s = String(raw || '').trim();
      if (!s) return '';
      if (/^https?:\/\//i.test(s)) return sanitizeStrictHttpsUrl(s);
      const handle = s.replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '');
      if (handle.length >= 3) return `https://t.me/${handle}`;
      return '';
    }

    function buildWhatsappCheckoutUrl(baseWaUrl, planObj) {
      const clean = sanitizeStrictHttpsUrl(baseWaUrl || '');
      if (!clean) return '';
      try {
        const u = new URL(clean);
        const isAr = state.lang === 'ar';
        const me = getActiveUser();
        const uname = (state.userProfile && state.userProfile.username) ? `@${state.userProfile.username}` : (me ? me.name : '');
        const msg = isAr
          ? `السلام عليكم، أرغب بالاشتراك في سايرو+ 💎
• الباقة: ${planObj.ar} (${planObj.priceSar.toFixed(2)} ر.س — خصم ${planObj.discountPct}%)${uname ? `
• حسابي في سايرو: ${uname}` : ''}`
          : `Hi, I'd like to subscribe to SAYRØ+ 💎
• Plan: ${planObj.en} (${planObj.priceSar.toFixed(2)} SAR — ${planObj.discountPct}% OFF)${uname ? `
• SAYRØ Account: ${uname}` : ''}`;
        if (/(?:^|\.)wa\.me$|whatsapp\.com$/i.test(u.hostname)) {
          u.searchParams.set('text', msg);
          return u.href;
        }
        return clean;
      } catch {
        return clean;
      }
    }

    function buildTelegramCheckoutUrl(baseTgUrl, planObj) {
      const clean = sanitizeStrictHttpsUrl(baseTgUrl || '');
      if (!clean) return '';
      try {
        const u = new URL(clean);
        if (/(?:^|\.)t\.me$/i.test(u.hostname) && /bot$/i.test(u.pathname.replace(/\/+$/, ''))) {
          u.searchParams.set('start', 'plan_' + planObj.id);
          return u.href;
        }
        return clean;
      } catch {
        return clean;
      }
    }

    const mySubState = {
      loaded: false,
      uid: '',
      plan: 'free',
      activatedAtMs: 0,
      durationDays: 0,
      expiresAtMs: 0,
      activeCode: '',
      freeEpisodes: []
    };

    const ownerSubsAdminState = {
      loading: false,
      loadedAt: 0,
      error: '',
      codes: [],
      subs: [],
      filter: 'unused',
      lastGenerated: []
    };

    let sayroPlusPromptReason = '';
    let sayroPlusRedeemBusy = false;

    function resetMySubState() {
      mySubState.loaded = false;
      mySubState.uid = '';
      mySubState.plan = 'free';
      mySubState.activatedAtMs = 0;
      mySubState.durationDays = 0;
      mySubState.expiresAtMs = 0;
      mySubState.activeCode = '';
      mySubState.freeEpisodes = [];
    }

    function applySubDocToLocal(uid, data) {
      mySubState.loaded = true;
      mySubState.uid = uid || '';
      if (!data || typeof data !== 'object') {
        mySubState.plan = 'free';
        mySubState.activatedAtMs = 0;
        mySubState.durationDays = 0;
        mySubState.expiresAtMs = 0;
        mySubState.activeCode = '';
        mySubState.freeEpisodes = [];
        return;
      }
      let actMs = 0;
      if (data.activatedAtTs && typeof data.activatedAtTs.toMillis === 'function') {
        actMs = data.activatedAtTs.toMillis();
      } else if (data.activatedAtTs && typeof data.activatedAtTs.seconds === 'number') {
        actMs = data.activatedAtTs.seconds * 1000;
      } else if (typeof data.activatedAtMs === 'number') {
        actMs = data.activatedAtMs;
      }
      const dDays = Math.max(0, Math.floor(Number(data.durationDays || 0)));
      const expMs = (actMs > 0 && dDays > 0) ? (actMs + dDays * 86400000) : 0;
      mySubState.plan = (data.plan === 'plus' && expMs > Date.now()) ? 'plus' : 'free';
      mySubState.activatedAtMs = actMs;
      mySubState.durationDays = dDays;
      mySubState.expiresAtMs = expMs;
      mySubState.activeCode = String(data.activeCode || '');
      mySubState.freeEpisodes = Array.isArray(data.freeEpisodes) ? data.freeEpisodes.filter(Boolean).slice(0, Math.max(10, getDynamicFreeEpisodesLimit())) : [];
    }

    function isSubscriptionPaywallActive() {
      return state.subscriptionsEnabled !== false;
    }

    function isPlusSubscriber() {
      if (isCloudOwner()) return true;
      return Boolean(mySubState.plan === 'plus' && mySubState.expiresAtMs > Date.now());
    }

    function getPlusDaysLeft() {
      if (isCloudOwner()) return 9999;
      if (!isPlusSubscriber()) return 0;
      return Math.max(1, Math.ceil((mySubState.expiresAtMs - Date.now()) / 86400000));
    }

    function getFreeEpisodesUsed() {
      return Array.isArray(mySubState.freeEpisodes) ? mySubState.freeEpisodes.length : 0;
    }

    function getFreeEpisodesRemaining() {
      return Math.max(0, getDynamicFreeEpisodesLimit() - getFreeEpisodesUsed());
    }

    function buildFreeEpisodeKey(animeId, ep) {
      const epNum = ep && (ep.number !== undefined && ep.number !== null ? ep.number : ep.id);
      return `${String(animeId || '').slice(0, 64)}::${String(epNum || '1').slice(0, 24)}`;
    }

    function hasEpisodeFreeUnlock(epKey) {
      return Array.isArray(mySubState.freeEpisodes) && mySubState.freeEpisodes.includes(epKey);
    }

    function plusBadgeHTML() {
      return `<span class="plus-vip-badge font-latin">💎 SAYRØ+</span>`;
    }

    async function ensureMySubLoadedFromCloud() {
      if (!fb.ready || !fb.db || !fb.fsMod || !fb.user || fb.user.isAnonymous) return;
      if (mySubState.loaded && mySubState.uid === fb.user.uid) return;
      try {
        const snap = await withCloudTimeout(fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'subscriptions', fb.user.uid)), 6500);
        applySubDocToLocal(fb.user.uid, snap.exists() ? snap.data() : null);
      } catch {}
    }

    async function consumeFreeEpisodeSlot(epKey) {
      if (!epKey || isPlusSubscriber()) return true;
      if (hasEpisodeFreeUnlock(epKey)) return true;
      if (getFreeEpisodesUsed() >= getDynamicFreeEpisodesLimit()) return false;
      if (!fb.ready || !fb.db || !fb.fsMod || !fb.user || fb.user.isAnonymous) return false;

      const subRef = fb.fsMod.doc(fb.db, 'subscriptions', fb.user.uid);
      try {
        const snap = await withCloudTimeout(fb.fsMod.getDoc(subRef), 6500);
        const existingData = snap.exists() ? snap.data() : null;
        applySubDocToLocal(fb.user.uid, existingData);
        if (isPlusSubscriber() || hasEpisodeFreeUnlock(epKey)) return true;
        if (getFreeEpisodesUsed() >= getDynamicFreeEpisodesLimit()) return false;

        if (!snap.exists()) {
          await fb.fsMod.setDoc(subRef, {
            uid: fb.user.uid,
            freeEpisodes: [epKey],
            updatedAt: Date.now()
          });
        } else {
          await fb.fsMod.updateDoc(subRef, {
            freeEpisodes: fb.fsMod.arrayUnion(epKey),
            updatedAt: Date.now()
          });
        }
        if (!mySubState.freeEpisodes.includes(epKey)) mySubState.freeEpisodes.push(epKey);
        return true;
      } catch (err) {
        if (err && err.code === 'permission-denied') {
          logSiteError('Free Episode Quota', 'subscriptions rule not published yet');
          return true;
        }
        return false;
      }
    }

    function checkSubRenewalReminder() {
      if (!isPlusSubscriber() || isCloudOwner()) return;
      const daysLeft = getPlusDaysLeft();
      if (daysLeft > 3 || daysLeft <= 0) return;
      const today = new Date().toISOString().slice(0, 10);
      const key = 'sayro_renew_rem_' + today;
      try {
        if (localStorage.getItem(key)) return;
        localStorage.setItem(key, '1');
      } catch {}
      const isAr = state.lang === 'ar';
      pushNotification({
        id: 'notif_sub_renew_' + today,
        kind: 'system',
        icon: '💎',
        titleAr: `باقي ${daysLeft} ${daysLeft === 1 ? 'يوم' : 'أيام'} على انتهاء اشتراك سايرو+`,
        titleEn: `${daysLeft} day(s) left in your SAYRØ+ membership`,
        bodyAr: 'جدّد اشتراكك الآن بكود جديد وستُضاف الأيام مباشرة فوق رصيدك الحالي بدون خسارة أي يوم.',
        bodyEn: 'Renew now with a new code — remaining days stack automatically without losing a single day.'
      });
      showToast(isAr
        ? `💎 تنبيه: متبقي ${daysLeft} ${daysLeft === 1 ? 'يوم' : 'أيام'} على اشتراك سايرو+ — جدّده من حسابك`
        : `💎 Reminder: ${daysLeft} day(s) left in your SAYRØ+ plan`, undefined, 6000);
    }

    function openSayroPlusModal(reason = '') {
      sayroPlusPromptReason = String(reason || '');
      const modal = document.getElementById('sayro-plus-modal');
      if (!modal) return;
      modal.classList.remove('hidden');
      lockBodyScroll();
      renderSayroPlusModal();
    }

    function closeSayroPlusModal() {
      const modal = document.getElementById('sayro-plus-modal');
      if (modal && !modal.classList.contains('hidden')) {
        modal.classList.add('hidden');
        unlockBodyScrollIfNoneOpen();
      }
    }

    function renderSayroPlusModal() {
      const body = document.getElementById('sayro-plus-modal-body');
      if (!body) return;
      const isAr = state.lang === 'ar';
      const tEl = document.getElementById('sp-modal-title');
      const sEl = document.getElementById('sp-modal-sub');
      if (tEl) tEl.textContent = isAr ? '💎 عضوية سايرو+ (SAYRØ+)' : '💎 SAYRØ+ Membership';
      if (sEl) sEl.textContent = isAr ? 'مشاهدة أنمي مفتوحة بلا حدود + مزايا VIP حصرية' : 'Unlimited Anime Streaming + Exclusive VIP Perks';

      const isPlus = isPlusSubscriber();
      const daysLeft = getPlusDaysLeft();
      const usedFree = getFreeEpisodesUsed();
      const remFree = getFreeEpisodesRemaining();
      const expDateStr = (mySubState.expiresAtMs > 0 && !isCloudOwner())
        ? new Date(mySubState.expiresAtMs).toLocaleDateString(isAr ? 'ar-SA' : 'en-US', { year: 'numeric', month: 'short', day: 'numeric' })
        : '';

      const reasonMap = {
        anime_limit: isAr
          ? '🎟️ استمتعت بحلقاتك الـ 10 المجانية! اشترك في سايرو+ لفتح جميع الأنميات والحلقات بلا حدود.'
          : '🎟️ You’ve used all 10 free trial episodes! Upgrade to SAYRØ+ for unlimited anime.',
        party_host: isAr
          ? '🎬 إنشاء واستضافة غرف المشاهدة والقراءة الجماعية ميزة حصرية لأعضاء سايرو+ (يمكنك الانضمام لأي غرفة مجاناً).'
          : '🎬 Hosting Watch Parties & Read-Alongs is a SAYRØ+ perk (joining friends’ rooms is free).',
        offline_limit: isAr
          ? '⬇️ الحساب المجاني يتيح حفظ فصل واحد أوفلاين للتجربة — اشترك في سايرو+ لتحميل كل الفصول بلا حدود.'
          : '⬇️ Free accounts include 1 trial offline chapter — upgrade to SAYRØ+ for unlimited offline downloads.',
        ambient: isAr
          ? '🎧 الأجواء الصوتية الهادئة داخل القارئ ميزة حصرية لأعضاء سايرو+.'
          : '🎧 Ambient reading soundscapes are an exclusive SAYRØ+ perk.',
        vip_banner: isAr
          ? '✨ هذه الخلفية الحصرية متاحة لأعضاء سايرو+ فقط.'
          : '✨ This exclusive VIP wallpaper is available for SAYRØ+ members.'
      };
      const reasonBanner = sayroPlusPromptReason && reasonMap[sayroPlusPromptReason]
        ? `<div class="p-3 rounded-2xl bg-amber-500/12 border border-amber-400/35 text-xs font-bold text-amber-100 leading-relaxed">${reasonMap[sayroPlusPromptReason]}</div>`
        : '';

      const selectedPlan = getDynamicSubPlans().find(p => p.id === sayroPlusSelectedPlanId) || (getDynamicSubPlans()[1] || getDynamicSubPlans()[0]);
      const safeWaUrl = buildWhatsappCheckoutUrl(state.subscriptionWhatsappUrl || '', selectedPlan);
      const safeTgUrl = buildTelegramCheckoutUrl(state.subscriptionTelegramUrl || '', selectedPlan);
      const safeChannelUrl = sanitizeStrictHttpsUrl(state.subscriptionChannelUrl || '');
      const safeStoreUrl = sanitizeStrictHttpsUrl(state.subscriptionStoreUrl || '');
      const savedVsMonthly = +(Math.max(0, (getDynamicSubPlans()[0].priceSar * selectedPlan.months) - selectedPlan.priceSar)).toFixed(2);
      const savedVsOriginal = +(Math.max(0, selectedPlan.originalSar - selectedPlan.priceSar)).toFixed(2);

      body.innerHTML = `
        ${reasonBanner}

        <!-- Current Account Status Card -->
        <div class="p-4 rounded-2xl ${isPlus ? 'bg-gradient-to-br from-amber-500/20 via-[#12141c] to-rose-500/15 border border-amber-400/40' : 'bg-[#0a0b0f] border border-white/10'} space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-extrabold ${isPlus ? 'text-amber-200' : 'text-zinc-300'}">${isPlus ? (isAr ? '✨ اشتراكك في سايرو+ نشط' : '✨ Your SAYRØ+ Plan is Active') : (isAr ? '🎟️ الباقة المجانية' : '🎟️ Free Tier')}</span>
            ${isPlus ? plusBadgeHTML() : `<span class="px-2.5 py-0.5 rounded-full bg-white/[0.07] border border-white/10 text-[10.5px] font-bold text-zinc-300 font-latin">${usedFree} / ${getDynamicFreeEpisodesLimit()} ${isAr ? 'حلقات' : 'eps'}</span>`}
          </div>
          ${isPlus
            ? `<p class="text-xs text-zinc-200">${isCloudOwner()
                ? (isAr ? '👑 حساب المالك — وصول كامل ودائم لجميع المزايا.' : '👑 Owner Account — Permanent unlimited access.')
                : (isAr ? `متبقي <strong class="text-amber-300 font-latin">${daysLeft}</strong> يوم (ينتهي في <span class="font-latin">${escapeHTML(expDateStr)}</span>). أي كود تجديد يُضاف فوق رصيدك الحالي!` : `<strong class="text-amber-300 font-latin">${daysLeft}</strong> days left (expires <span class="font-latin">${escapeHTML(expDateStr)}</span>). Renewals stack automatically!`)}</p>`
            : `<div class="space-y-1.5">
                <div class="flex items-center justify-between text-[11px] text-zinc-400">
                  <span>${isAr ? 'رصيد التجربة المجانية للأنمي:' : 'Free Anime Trial Quota:'}</span>
                  <strong class="text-white font-latin">${isAr ? `متبقي ${remFree} حلقات` : `${remFree} episodes left`}</strong>
                </div>
                <div class="h-2 rounded-full bg-white/[0.07] overflow-hidden">
                  <div class="h-full accent-bg rounded-full transition-all" style="width:${Math.min(100, Math.round((usedFree / getDynamicFreeEpisodesLimit()) * 100))}%"></div>
                </div>
              </div>`}
        </div>

        <!-- Limited-Time Discount Header + Interactive Pricing Cards -->
        <div class="space-y-2.5">
          <div class="px-3 py-2 rounded-xl bg-gradient-to-r from-rose-500/20 via-amber-500/18 to-rose-500/20 border border-amber-400/35 flex items-center justify-between gap-2">
            <span class="text-[11px] font-black text-amber-200 flex items-center gap-1.5"><span>🔥</span><span>${isAr ? 'عرض الإطلاق لفترة محدودة — خصومات حتى 42%' : 'Limited-Time Launch Offer — Up to 42% OFF'}</span></span>
            <span class="px-2 py-0.5 rounded-full bg-rose-500 text-white text-[9.5px] font-black shrink-0">${isAr ? 'خصم نشط' : 'SALE'}</span>
          </div>

          <div class="grid grid-cols-3 gap-2">
            ${getDynamicSubPlans().map(p => {
              const isSel = p.id === selectedPlan.id;
              return `
                <button type="button" onclick="selectSayroPlusPlan('${p.id}')" class="relative p-2.5 sm:p-3 rounded-2xl border text-center space-y-1 transition active:scale-[0.97] ${isSel ? 'bg-gradient-to-b from-amber-500/25 via-[#171926] to-[#11131d] border-amber-400 ring-2 ring-amber-400/35 shadow-xl scale-[1.02]' : (p.popular ? 'bg-[#12141e] border-amber-400/35 hover:border-amber-400/60' : 'bg-[#0a0b0f] border-white/10 hover:border-white/25')}">
                  <span class="inline-block px-1.5 py-0.5 rounded-full text-[9px] font-black ${isSel || p.popular ? 'bg-amber-400 text-zinc-950' : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'}">${isAr ? `خصم ${p.discountPct}%` : `${p.discountPct}% OFF`}</span>
                  <p class="text-[10px] font-extrabold ${p.popular ? 'text-amber-300' : 'text-zinc-400'} truncate">${isAr ? p.badgeAr : p.badgeEn}</p>
                  <p class="text-xs font-black text-white">${isAr ? p.ar : p.en}</p>
                  <div class="space-y-0">
                    <span class="block text-[10px] text-zinc-500 line-through font-latin">${p.originalSar.toFixed(2)} ${isAr ? 'ر.س' : 'SAR'}</span>
                    <p class="text-base sm:text-lg font-black text-white font-latin leading-tight">${p.priceSar.toFixed(2)} <span class="text-[9.5px] font-bold text-amber-300">${isAr ? 'ر.س' : 'SAR'}</span></p>
                  </div>
                  <div class="pt-1 border-t border-white/[0.08]">
                    <span class="block text-[9.5px] font-extrabold ${p.months > 1 ? 'text-emerald-300' : 'text-zinc-300'} font-latin">${p.perMonthSar.toFixed(2)} ${isAr ? 'ر.س/شهر' : 'SAR/mo'}</span>
                  </div>
                </button>`;
            }).join('')}
          </div>

          <!-- Dynamic Selected Plan Comparison Strip -->
          <div class="px-3 py-2 rounded-xl bg-[#0e1017] border border-white/[0.08] flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
            <span class="text-zinc-300 font-bold">
              ${isAr
                ? `المختار: <strong class="text-white">${selectedPlan.ar}</strong> (<span class="text-amber-300 font-latin">${selectedPlan.perMonthSar.toFixed(2)} ر.س/شهر</span>)`
                : `Selected: <strong class="text-white">${selectedPlan.en}</strong> (<span class="text-amber-300 font-latin">${selectedPlan.perMonthSar.toFixed(2)} SAR/mo</span>)`}
            </span>
            <span class="text-emerald-300 font-extrabold">
              ${selectedPlan.months > 1
                ? (isAr ? `✨ توفر ${savedVsMonthly.toFixed(2)} ر.س عن الشهري (${savedVsOriginal.toFixed(2)} ر.س عن الأصلي)` : `✨ Save ${savedVsMonthly.toFixed(2)} SAR vs monthly`)
                : (isAr ? `✨ خصم ${savedVsOriginal.toFixed(2)} ر.س لفترة محدودة` : `✨ Save ${savedVsOriginal.toFixed(2)} SAR limited-time`)}
            </span>
          </div>
        </div>

        <!-- Perks List -->
        <div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-white/[0.08] space-y-2 text-[11.5px] text-zinc-200">
          <p class="font-extrabold text-white text-xs">🌟 ${isAr ? 'مزايا اشتراك سايرو+:' : 'Included in SAYRØ+:'}</p>
          <ul class="space-y-1.5">
            <li class="flex items-center gap-2"><span class="text-emerald-400">✓</span><span>${isAr ? 'مشاهدة مفتوحة بلا حدود لجميع الأنميات والحلقات على كل السيرفرات' : 'Unlimited anime episodes across all streaming servers'}</span></li>
            <li class="flex items-center gap-2"><span class="text-emerald-400">✓</span><span>${isAr ? 'إنشاء واستضافة غرف المشاهدة الجماعية (Watch Party) والقراءة الجماعية' : 'Host group Watch Parties & Manga Read-Along sessions'}</span></li>
            <li class="flex items-center gap-2"><span class="text-emerald-400">✓</span><span>${isAr ? 'تحميل كامل فصول المانجا أوفلاين بضغطة واحدة بدون حد' : 'Unlimited offline manga chapter downloads & batch save'}</span></li>
            <li class="flex items-center gap-2"><span class="text-emerald-400">✓</span><span>${isAr ? 'شارة 💎 SAYRØ+ الذهبية + خلفيات VIP حصرية + أجواء صوتية للقارئ' : 'Golden 💎 SAYRØ+ badge + VIP wallpapers + Reader ambient audio'}</span></li>
            <li class="flex items-center gap-2 text-zinc-400"><span>✨</span><span>${isAr ? 'قريباً: أداة ترجمة المانجا بالذكاء الاصطناعي بنموذج احترافي مدفوع' : 'Coming Soon: Pro AI Manga Translator upgrade'}</span></li>
          </ul>
        </div>

        <!-- Dual WhatsApp & Telegram + Optional Store Buttons -->
        ${(safeWaUrl || safeTgUrl || safeStoreUrl) ? `
          <div class="space-y-2">
            ${(safeWaUrl || safeTgUrl) ? `
              <div class="grid ${safeWaUrl && safeTgUrl ? 'grid-cols-2' : 'grid-cols-1'} gap-2">
                ${safeWaUrl ? `
                  <a href="${escapeHTML(safeWaUrl)}" target="_blank" rel="noopener noreferrer" class="py-3 px-3 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-500 hover:brightness-110 text-zinc-950 text-xs sm:text-sm font-black shadow-lg flex items-center justify-center gap-1.5 active:scale-[0.98] transition">
                    <span>💬</span>
                    <span class="truncate">${isAr ? 'اشتراك عبر واتساب' : 'WhatsApp'}</span>
                  </a>` : ''}
                ${safeTgUrl ? `
                  <a href="${escapeHTML(safeTgUrl)}" target="_blank" rel="noopener noreferrer" class="py-3 px-3 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-500 hover:brightness-110 text-white text-xs sm:text-sm font-black shadow-lg flex items-center justify-center gap-1.5 active:scale-[0.98] transition">
                    <span>✈️</span>
                    <span class="truncate">${isAr ? 'بوت تليجرام الفوري' : 'Telegram Bot'}</span>
                  </a>` : ''}
              </div>` : ''}
            ${safeStoreUrl ? `
              <a href="${escapeHTML(safeStoreUrl)}" target="_blank" rel="noopener noreferrer" class="w-full py-2.5 px-4 rounded-2xl bg-gradient-to-r from-amber-500 to-rose-500 hover:brightness-110 text-zinc-950 text-xs font-black shadow-lg flex items-center justify-center gap-2 active:scale-[0.98] transition">
                <span>🛒</span>
                <span>${isAr ? 'الشراء عبر المتجر الإلكتروني (مدى / Apple Pay)' : 'Buy via Online Store'}</span>
                <span>↗</span>
              </a>` : ''}
            ${safeChannelUrl ? `
              <a href="${escapeHTML(safeChannelUrl)}" target="_blank" rel="noopener noreferrer" class="w-full py-2 px-3 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-sky-300 text-[11px] font-bold flex items-center justify-center gap-1.5 transition">
                <span>📢</span>
                <span>${isAr ? 'انضم لقناة سايرو الرسمية على تليجرام للتحديثات والأخبار' : 'Join Official SAYRØ Telegram Channel'}</span>
                <span>↗</span>
              </a>` : ''}
          </div>` : ''}
        ${state.subscriptionStoreNote ? `<p class="text-[11px] text-center text-zinc-300 leading-relaxed">${escapeHTML(state.subscriptionStoreNote)}</p>` : ''}

        <!-- Trust & Refund Guarantee Badge -->
        <div class="px-3.5 py-2.5 rounded-xl bg-emerald-500/[0.08] border border-emerald-500/25 flex items-start gap-2 text-[11px] text-emerald-100/90 leading-relaxed">
          <span class="text-sm shrink-0 mt-0.5">🛡️</span>
          <span>${isAr ? '<strong>ضمان سايرو:</strong> رضاك أولويتنا — إذا واجهتك أي مشكلة تقنية في التشغيل ولم نتمكن من حلها لك، نُعيد لك مبلغ الاشتراك بالكامل.' : '<strong>SAYRØ Guarantee:</strong> Your satisfaction comes first — if you face an unresolved playback issue, we refund your payment in full.'}</span>
        </div>

        <!-- Redeem Code Form -->
        <form onsubmit="submitRedeemSayroCode(event)" class="p-4 rounded-2xl bg-[#0e1017] border border-amber-400/25 space-y-2.5">
          <label for="sp-redeem-inp" class="text-xs font-extrabold text-white block">🔑 ${isAr ? 'لديك كود تفعيل؟ أدخله هنا للتفعيل الفوري:' : 'Have an activation code? Redeem it instantly:'}</label>
          <div class="flex gap-2">
            <input id="sp-redeem-inp" type="text" dir="ltr" autocomplete="off" spellcheck="false" placeholder="SAYRO-XXXX-XXXX-XXXX" required class="flex-1 bg-[#07080c] border border-white/15 focus:border-amber-400/60 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white font-latin uppercase tracking-wider focus:outline-none" />
            <button type="submit" ${sayroPlusRedeemBusy ? 'disabled' : ''} class="px-4 py-2.5 rounded-xl accent-bg text-white text-xs sm:text-sm font-extrabold shrink-0 active:scale-95 disabled:opacity-50">${sayroPlusRedeemBusy ? '...' : (isAr ? 'تفعيل ✨' : 'Redeem ✨')}</button>
          </div>
          <p class="text-[10.5px] text-zinc-400">${isAr ? 'يتفعّل الاشتراك فورياً على السيرفر ويُربط بحسابك الموثّق في جميع أجهزتك.' : 'Activates immediately on the server and syncs across all your devices.'}</p>
        </form>`;
    }

    async function submitRedeemSayroCode(e) {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      const isAr = state.lang === 'ar';
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق أولاً لتفعيل كود سايرو+ وربطه بحسابك.', 'Sign in with a verified account first to redeem your SAYRØ+ code.')) {
        closeSayroPlusModal();
        return;
      }
      if (!sayroCheckRateLimit('redeem_code', 4, 30000)) return;
      if (sayroPlusRedeemBusy) return;
      if (!fb.ready || !fb.db || !fb.fsMod || !fb.user || fb.user.isAnonymous) {
        showToast(isAr ? 'تعذر الاتصال بالسحابة حالياً — تحقق من الإنترنت' : 'Cloud unavailable — check connection', 'danger');
        return;
      }
      const inp = document.getElementById('sp-redeem-inp');
      const code = String(inp?.value || '').trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
      if (code.length < 8) {
        showToast(isAr ? 'أدخل كود تفعيل صحيح' : 'Enter a valid activation code', 'danger');
        return;
      }
      sayroPlusRedeemBusy = true;
      renderSayroPlusModal();
      try {
        const codeRef = fb.fsMod.doc(fb.db, 'redeemCodes', code);
        const codeSnap = await withCloudTimeout(fb.fsMod.getDoc(codeRef), 7500);
        if (!codeSnap.exists()) {
          showToast(isAr ? '❌ كود التفعيل غير صحيح — تأكد من كتابته بدقة' : '❌ Invalid activation code', 'danger');
          return;
        }
        const cData = codeSnap.data() || {};
        if (cData.used === true) {
          showToast(isAr ? '⚠️ هذا الكود مستخدم مسبقاً' : '⚠️ This code has already been redeemed', 'danger');
          return;
        }
        const days = Math.max(1, Math.min(3650, Math.floor(Number(cData.days || 30))));
        const subRef = fb.fsMod.doc(fb.db, 'subscriptions', fb.user.uid);
        const subSnap = await withCloudTimeout(fb.fsMod.getDoc(subRef), 7500);
        const prev = subSnap.exists() ? (subSnap.data() || {}) : null;

        let prevActMs = 0;
        if (prev && prev.activatedAtTs && typeof prev.activatedAtTs.toMillis === 'function') prevActMs = prev.activatedAtTs.toMillis();
        else if (prev && prev.activatedAtTs && typeof prev.activatedAtTs.seconds === 'number') prevActMs = prev.activatedAtTs.seconds * 1000;
        const prevDays = prev ? Math.max(0, Math.floor(Number(prev.durationDays || 0))) : 0;
        const isStillActive = Boolean(prev && prev.plan === 'plus' && prevActMs > 0 && prevDays > 0 && (prevActMs + prevDays * 86400000) > Date.now());

        const batch = fb.fsMod.writeBatch(fb.db);
        const u = getActiveUser();
        batch.update(codeRef, {
          used: true,
          usedBy: fb.user.uid,
          usedByName: (u && u.name) ? String(u.name).slice(0, 60) : 'SAYRØ Member',
          usedAt: Date.now(),
          usedAtTs: fb.fsMod.serverTimestamp()
        });

        const nextSubPayload = {
          uid: fb.user.uid,
          plan: 'plus',
          activeCode: code,
          durationDays: isStillActive ? (prevDays + days) : days,
          activatedAtTs: isStillActive ? prev.activatedAtTs : fb.fsMod.serverTimestamp(),
          freeEpisodes: Array.isArray(prev && prev.freeEpisodes) ? prev.freeEpisodes : [],
          updatedAt: Date.now()
        };
        if (subSnap.exists()) batch.update(subRef, nextSubPayload);
        else batch.set(subRef, nextSubPayload);

        await withCloudTimeout(batch.commit(), 9000);
        const freshSnap = await withCloudTimeout(fb.fsMod.getDoc(subRef), 6500);
        applySubDocToLocal(fb.user.uid, freshSnap.exists() ? freshSnap.data() : null);
        sayroPlusPromptReason = '';
        showToast(isAr
          ? `🎉 مبروك! تم تفعيل عضوية سايرو+ لمدة ${days} يوماً بنجاح!`
          : `🎉 SAYRØ+ activated for ${days} days!`, undefined, 6500);
        renderSayroPlusModal();
        if (currentView === 'profile') renderProfileView();
        if (!document.getElementById('anime-player-overlay')?.classList.contains('hidden')) renderAnimePlayerChrome();
      } catch (err) {
        logSiteError('Redeem Code', (err && (err.code || err.message)) || 'Redeem failed');
        const isPerm = Boolean(err && err.code === 'permission-denied');
        showToast(isPerm
          ? (isAr ? '🛡️ تعذر التفعيل — تأكد من نشر قواعد Firestore v99 أو أن الكود لم يُستخدم' : '🛡️ Redemption rejected — verify Firestore v99 rules or code validity')
          : (isAr ? 'تعذر إتمام التفعيل حالياً — حاول مجدداً' : 'Redemption failed — please retry'), 'danger', 7500);
      } finally {
        sayroPlusRedeemBusy = false;
        if (!document.getElementById('sayro-plus-modal')?.classList.contains('hidden')) renderSayroPlusModal();
      }
    }

    // ---- OWNER SUBSCRIPTIONS & REDEEM CODES ADMIN ----
    function generateCryptoRedeemCode() {
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      const bytes = new Uint8Array(12);
      if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
      else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      let s = '';
      for (let i = 0; i < 12; i++) s += alphabet[bytes[i] % alphabet.length];
      return `SAYRO-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
    }

    async function loadOwnerSubscriptionsAdmin(force = false) {
      if (!requireOwnerAccess(true) || !fb.ready || !fb.db || !fb.fsMod) return;
      if (ownerSubsAdminState.loading) return;
      if (!force && ownerSubsAdminState.loadedAt && (Date.now() - ownerSubsAdminState.loadedAt) < 40000) return;
      ownerSubsAdminState.loading = true;
      ownerSubsAdminState.error = '';
      if (ownerTab === 'subscriptions' && !document.getElementById('owner-modal')?.classList.contains('hidden')) renderOwnerModal();
      try {
        const [codesRes, subsRes] = await Promise.allSettled([
          withCloudTimeout(fb.fsMod.getDocs(fb.fsMod.collection(fb.db, 'redeemCodes')), 10000),
          withCloudTimeout(fb.fsMod.getDocs(fb.fsMod.collection(fb.db, 'subscriptions')), 10000)
        ]);
        const codes = [];
        if (codesRes.status === 'fulfilled' && codesRes.value) {
          codesRes.value.forEach(d => codes.push(Object.assign({}, d.data(), { code: d.id })));
        } else if (codesRes.status === 'rejected') {
          ownerSubsAdminState.error = codesRes.reason?.code || codesRes.reason?.message || 'permission-denied';
        }
        codes.sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));

        const subs = [];
        if (subsRes.status === 'fulfilled' && subsRes.value) {
          subsRes.value.forEach(d => subs.push(Object.assign({}, d.data(), { uid: d.id })));
        }
        ownerSubsAdminState.codes = codes;
        ownerSubsAdminState.subs = subs;
        ownerSubsAdminState.loadedAt = Date.now();
      } catch (err) {
        ownerSubsAdminState.error = (err && (err.code || err.message)) || 'load_failed';
      } finally {
        ownerSubsAdminState.loading = false;
        if (ownerTab === 'subscriptions' && !document.getElementById('owner-modal')?.classList.contains('hidden')) renderOwnerModal();
      }
    }

    function ownerToggleSubscriptionsEnabled() {
      if (!requireOwnerAccess()) return;
      state.subscriptionsEnabled = state.subscriptionsEnabled === false ? true : false;
      saveState();
      scheduleOwnerCatalogSync();
      renderOwnerModal();
      showToast(state.subscriptionsEnabled
        ? (state.lang === 'ar' ? '💎 تم تفعيل نظام اشتراكات سايرو+ (10 حلقات مجانية ثم اشتراك)' : '💎 SAYRØ+ Subscription paywall enabled')
        : (state.lang === 'ar' ? '🔓 تم إيقاف نظام الاشتراكات مؤقتاً (المشاهدة مجانية للجميع)' : '🔓 Subscription paywall paused (free for all)'));
    }

    function ownerToggleMangaTranslatorEnabled() {
      if (!requireOwnerAccess()) return;
      state.mangaTranslatorEnabled = !state.mangaTranslatorEnabled;
      saveState();
      scheduleOwnerCatalogSync();
      renderOwnerModal();
      showToast(state.mangaTranslatorEnabled
        ? (state.lang === 'ar' ? '✨ تم تفعيل أداة ترجمة المانجا للقرّاء' : '✨ AI Manga Translator enabled for readers')
        : (state.lang === 'ar' ? '🔒 تم تحويل أداة ترجمة المانجا إلى وضع «قريباً»' : '🔒 AI Manga Translator set to Coming Soon'));
    }

    function ownerSaveSubscriptionSettings() {
      if (!requireOwnerAccess()) return;
      const isAr = state.lang === 'ar';
      const rawWa = (document.getElementById('osub-wa-url')?.value || '').trim();
      const safeWa = rawWa ? normalizeWhatsappInputUrl(rawWa) : '';
      if (rawWa && !safeWa) {
        showToast(isAr ? '🛡️ رقم أو رابط واتساب غير صالح — اكتب 05xxxxxxxx أو https://wa.me/...' : '🛡️ Invalid WhatsApp number or URL', 'danger');
        return;
      }
      const rawTg = (document.getElementById('osub-tg-url')?.value || '').trim();
      const safeTg = rawTg ? normalizeTelegramInputUrl(rawTg) : '';
      if (rawTg && !safeTg) {
        showToast(isAr ? '🛡️ رابط أو يوزر تليجرام غير صالح — اكتب @SayroPlusBot أو https://t.me/...' : '🛡️ Invalid Telegram handle or URL', 'danger');
        return;
      }
      const rawCh = (document.getElementById('osub-ch-url')?.value || '').trim();
      const safeCh = rawCh ? normalizeTelegramInputUrl(rawCh) : '';
      if (rawCh && !safeCh) {
        showToast(isAr ? '🛡️ رابط قناة تليجرام غير صالح' : '🛡️ Invalid Telegram channel URL', 'danger');
        return;
      }
      const rawStore = (document.getElementById('osub-store-url')?.value || '').trim();
      const safeStore = rawStore ? sanitizeStrictHttpsUrl(rawStore) : '';
      if (rawStore && !safeStore) {
        showToast(isAr ? '🛡️ رابط المتجر يجب أن يبدأ بـ https:// ويكون نطاقاً عاماً' : '🛡️ Store URL must be a valid public https:// URL', 'danger');
        return;
      }
      state.subscriptionWhatsappUrl = safeWa;
      state.subscriptionTelegramUrl = safeTg;
      state.subscriptionChannelUrl = safeCh;
      state.subscriptionStoreUrl = safeStore;
      state.subscriptionStoreNote = stripControlChars(document.getElementById('osub-store-note')?.value || '', 240);
      saveState();
      scheduleOwnerCatalogSync();
      renderOwnerModal();
      showToast(isAr ? '✅ تم حفظ ومزامنة روابط واتساب وتليجرام وإعدادات سايرو+ بنجاح!' : '✅ WhatsApp, Telegram & SAYRØ+ settings saved & synced!');
    }

    async function ownerGenerateRedeemCodes() {
      if (!requireOwnerAccess()) return;
      const isAr = state.lang === 'ar';
      if (!fb.ready || !fb.db || !fb.fsMod) return;
      const days = Math.max(1, Math.min(3650, parseInt(document.getElementById('osub-gen-days')?.value || '30', 10) || 30));
      const count = Math.max(1, Math.min(50, parseInt(document.getElementById('osub-gen-count')?.value || '5', 10) || 5));
      const note = stripControlChars(document.getElementById('osub-gen-note')?.value || '', 80);
      const now = Date.now();
      const generated = [];
      try {
        const batch = fb.fsMod.writeBatch(fb.db);
        for (let i = 0; i < count; i++) {
          const code = generateCryptoRedeemCode();
          generated.push(code);
          batch.set(fb.fsMod.doc(fb.db, 'redeemCodes', code), {
            code,
            days,
            note,
            used: false,
            usedBy: '',
            usedByName: '',
            createdAt: now,
            createdBy: fb.user.uid
          });
        }
        await withCloudTimeout(batch.commit(), 10000);
        ownerSubsAdminState.lastGenerated = generated;
        await loadOwnerSubscriptionsAdmin(true);
        showToast(isAr ? `✅ تم توليد ${generated.length} كود (${days} يوم) وحفظها بأمان!` : `✅ Generated ${generated.length} codes (${days}d)!`);
      } catch (err) {
        const isPerm = Boolean(err && err.code === 'permission-denied');
        showToast(isPerm
          ? (isAr ? '🛡️ انشر قواعد firestore.rules الجديدة لنسخة v99 في Firebase Console أولاً!' : '🛡️ Publish v99 firestore.rules in Firebase Console first!')
          : (isAr ? 'تعذر توليد الأكواد — حاول مجدداً' : 'Failed to generate codes'), 'danger', 8000);
      }
    }

    async function ownerDeleteRedeemCode(code) {
      if (!requireOwnerAccess() || !code || !fb.ready || !fb.db || !fb.fsMod) return;
      try {
        await fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, 'redeemCodes', String(code)));
        ownerSubsAdminState.codes = (ownerSubsAdminState.codes || []).filter(c => c.code !== code);
        renderOwnerModal();
        showToast(state.lang === 'ar' ? '🗑️ تم حذف الكود نهائياً' : '🗑️ Code deleted');
      } catch {}
    }

    function ownerSetCodesFilter(f) {
      ownerSubsAdminState.filter = f || 'unused';
      renderOwnerModal();
    }

    function ownerCopyCodeText(txt) {
      if (!txt) return;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(() => {
            showToast(state.lang === 'ar' ? '📋 تم النسخ بنجاح' : '📋 Copied!');
          }).catch(() => {});
          return;
        }
      } catch {}
      showToast(txt);
    }

    async function ownerManualGrantPlus() {
      if (!requireOwnerAccess()) return;
      const isAr = state.lang === 'ar';
      if (!fb.ready || !fb.db || !fb.fsMod) return;
      const rawUser = (document.getElementById('osub-grant-user')?.value || '').trim();
      const days = Math.max(0, Math.min(3650, parseInt(document.getElementById('osub-grant-days')?.value || '30', 10) || 0));
      if (!rawUser) {
        showToast(isAr ? 'أدخل @اليوزر أو UID العضو' : 'Enter member @username or UID', 'danger');
        return;
      }
      const resolved = await resolveUserFromCloud(rawUser);
      if (!resolved || !resolved.uid) {
        showToast(isAr ? 'لم يتم العثور على هذا المستخدم' : 'User not found', 'danger');
        return;
      }
      try {
        const subRef = fb.fsMod.doc(fb.db, 'subscriptions', resolved.uid);
        if (days === 0) {
          await fb.fsMod.setDoc(subRef, {
            uid: resolved.uid,
            plan: 'free',
            durationDays: 0,
            activeCode: '',
            updatedAt: Date.now()
          }, { merge: true });
          showToast(isAr ? 'تم إلغاء اشتراك العضو بنجاح' : 'Member subscription revoked');
        } else {
          await fb.fsMod.setDoc(subRef, {
            uid: resolved.uid,
            plan: 'plus',
            durationDays: days,
            activatedAtTs: fb.fsMod.serverTimestamp(),
            activeCode: 'OWNER_GRANT',
            updatedAt: Date.now()
          }, { merge: true });
          showToast(isAr ? `💎 تم تفعيل سايرو+ للعضو لمدة ${days} يوماً!` : `💎 Granted SAYRØ+ for ${days} days!`);
        }
        await loadOwnerSubscriptionsAdmin(true);
      } catch (err) {
        showToast(isAr ? 'تعذر تحديث اشتراك العضو — تأكد من نشر قواعد v99' : 'Failed updating member subscription', 'danger');
      }
    }

    function subscribeExtendedCloud() {
      if (!fb.ready || !fb.db || !fb.fsMod) return;
      // Scalable v99: Only bounded recent ratings on boot (max 40 docs); chapters, comments & publicUsers load ON-DEMAND!
      loadRecentRatingsFromCloud();
    }

    const notifiedIncomingMsgIds = new Set();
    let dmCloudInitialized = false;
    let grpCloudInitialized = false;
    let myFollowerUids = [];
    let myFollowersCloudInitialized = false;
    let publicFollowersCache = {};
    let followEdgesBackfilledUid = '';

    function playSoftMsgChime() {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = new AC();
        if (ctx.state === 'suspended') return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(740, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(988, ctx.currentTime + 0.09);
        gain.gain.setValueAtTime(0.001, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(); osc.stop(ctx.currentTime + 0.24);
        setTimeout(() => { try { ctx.close(); } catch {} }, 350);
      } catch {}
    }

    function showIncomingMessageBanner(type, roomId, senderName, senderRec, previewText) {
      const wrap = document.getElementById('live-msg-banner-wrap');
      if (!wrap) return;
      if (wrap.children.length >= 2) wrap.firstElementChild?.remove();
      const isAr = state.lang === 'ar';
      const el = document.createElement('div');
      el.className = 'live-msg-banner flex items-center gap-3 cursor-pointer';
      const avHTML = renderAvatarBadge('w-10 h-10', 'text-sm', senderRec?.avatarUrl, senderRec?.avatarEmoji, senderRec?.avatarBg, (senderName || 'U').charAt(0));
      el.innerHTML = `
        <div class="${senderRec && isVerifiedFounderUid(senderRec.uid) ? 'owner-avatar-ring rounded-full' : ''} shrink-0">${avHTML}</div>
        <div class="min-w-0 flex-1 text-start">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-extrabold text-white truncate">${escapeHTML(senderName)}</span>
            <span class="text-[10px] accent-text font-extrabold shrink-0">${isAr ? 'رسالة جديدة' : 'New message'}</span>
          </div>
          <p class="text-xs text-zinc-300 truncate mt-0.5">${escapeHTML(previewText || '')}</p>
        </div>
        <span class="px-2.5 py-1.5 rounded-xl accent-bg text-white text-[11px] font-extrabold shrink-0">${isAr ? 'فتح' : 'Open'}</span>`;
      el.addEventListener('click', () => {
        el.remove();
        openSocialHub(type === 'group' ? 'groups' : 'dms');
        openChatRoom(type, roomId);
      });
      wrap.appendChild(el);
      playSoftMsgChime();
      setTimeout(() => {
        el.style.opacity = '0';
        el.style.transform = 'translateY(-14px)';
        el.style.transition = 'all 0.25s ease';
        setTimeout(() => el.remove(), 260);
      }, 4500);
    }

    function applyIncomingDmDoc(c, user, allowBanner) {
      if (!c || !c.id) return;
      const peerUid = (c.participants || []).find(uid => uid !== user.uid) || (c.id.startsWith('dm_') ? c.id.slice(3).split('__').find(uid => uid !== user.uid) : '') || '';
      const peerRec = (state.publicUsers || {})[peerUid];
      const peerName = (peerRec && peerRec.name) || (c.participantNames && c.participantNames[peerUid]) || c.peerName || 'DM';
      const prevChat = state.chats[c.id];
      const prevMsgs = prevChat?.messages || [];
      const prevLastMsgId = prevChat?.lastMessageId || '';
      const prevLastTs = Number(prevChat?.lastMessageTs || 0);

      state.chats[c.id] = Object.assign({}, c, { peerUid, peerName, messages: prevMsgs });
      if (c.lastReadAt && c.lastReadAt[user.uid]) {
        state.chatLastRead[c.id] = Math.max(Number(state.chatLastRead[c.id] || 0), Number(c.lastReadAt[user.uid] || 0));
      }
      if (c.lastReadMsgId && c.lastReadMsgId[user.uid]) {
        state.chatLastReadMsgId[c.id] = c.lastReadMsgId[user.uid];
      }

      const incomingId = c.lastMessageId || (c.lastMessageTs ? `${c.id}_${c.lastMessageTs}` : '');
      const isNewFromOther = Boolean(
        incomingId &&
        c.lastSenderUid && c.lastSenderUid !== user.uid &&
        !isUserBlocked(c.lastSenderUid) &&
        incomingId !== prevLastMsgId &&
        incomingId !== (state.chatLastReadMsgId && state.chatLastReadMsgId[c.id]) &&
        Number(c.lastMessageTs || 0) >= prevLastTs
      );
      const isViewingThisRoom = isSocialHubOpen() && activeChatType === 'dm' && activeChatId === c.id;
      if (allowBanner && isNewFromOther && !isViewingThisRoom && !notifiedIncomingMsgIds.has(incomingId)) {
        notifiedIncomingMsgIds.add(incomingId);
        showIncomingMessageBanner('dm', c.id, c.lastSenderName || peerName, peerRec, c.lastMessage || '');
      } else if (incomingId) {
        notifiedIncomingMsgIds.add(incomingId);
      }
    }

    const groupMsgsMemCache = {};
    const GROUP_MSGS_SESS_KEY = 'sayro_grp_msgs_cache_v99';

    function getCachedGroupMsgs(groupId) {
      if (!groupId) return [];
      if (Array.isArray(groupMsgsMemCache[groupId]) && groupMsgsMemCache[groupId].length) {
        return groupMsgsMemCache[groupId];
      }
      try {
        const raw = sessionStorage.getItem(GROUP_MSGS_SESS_KEY);
        if (raw) {
          const all = JSON.parse(raw);
          if (all && Array.isArray(all[groupId])) {
            groupMsgsMemCache[groupId] = all[groupId];
            return all[groupId];
          }
        }
      } catch {}
      return [];
    }

    function setCachedGroupMsgs(groupId, msgs) {
      if (!groupId || !Array.isArray(msgs)) return;
      const trimmed = msgs.slice(-80);
      groupMsgsMemCache[groupId] = trimmed;
      try {
        const raw = sessionStorage.getItem(GROUP_MSGS_SESS_KEY);
        const all = raw ? (JSON.parse(raw) || {}) : {};
        all[groupId] = trimmed.slice(-50);
        sessionStorage.setItem(GROUP_MSGS_SESS_KEY, JSON.stringify(all));
      } catch {}
    }

    function clearGroupMsgsSessionCache() {
      Object.keys(groupMsgsMemCache).forEach(k => delete groupMsgsMemCache[k]);
      try { sessionStorage.removeItem(GROUP_MSGS_SESS_KEY); } catch {}
    }

    function applyIncomingGroupDoc(g, user, allowBanner) {
      if (!g || !g.id) return;
      const prevGrp = state.groups[g.id];
      const prevLastMsgId = prevGrp?.lastMessageId || '';
      const { messages: _dropLegacy, ...cleanMeta } = g;
      const preservedMsgs = (prevGrp && Array.isArray(prevGrp.messages) && prevGrp.messages.length)
        ? prevGrp.messages
        : getCachedGroupMsgs(g.id);
      state.groups[g.id] = Object.assign({}, cleanMeta, { messages: preservedMsgs });

      const incomingId = g.lastMessageId || (g.lastMessageTs ? `${g.id}_${g.lastMessageTs}` : '');
      const isMember = Array.isArray(g.members) && g.members.includes(user.uid);
      const isNewFromOther = Boolean(
        isMember && incomingId &&
        g.lastSenderUid && g.lastSenderUid !== user.uid &&
        !isUserBlocked(g.lastSenderUid) &&
        incomingId !== prevLastMsgId &&
        incomingId !== (state.chatLastReadMsgId && state.chatLastReadMsgId[g.id])
      );
      const isViewingThisRoom = isSocialHubOpen() && activeChatType === 'group' && activeChatId === g.id;
      if (allowBanner && isNewFromOther && !isViewingThisRoom && !notifiedIncomingMsgIds.has(incomingId)) {
        notifiedIncomingMsgIds.add(incomingId);
        const senderRec = (state.publicUsers || {})[g.lastSenderUid];
        const title = `${g.name}${g.lastSenderName ? ' • ' + g.lastSenderName : ''}`;
        showIncomingMessageBanner('group', g.id, title, senderRec, g.lastMessage || '');
      } else if (incomingId) {
        notifiedIncomingMsgIds.add(incomingId);
      }
    }

    async function refreshSocialInboxFromCloud() {
      const user = fb.user;
      if (!fb.ready || !fb.db || !fb.fsMod || !user || user.isAnonymous) return;
      try {
        const qDms = fb.fsMod.query(fb.fsMod.collection(fb.db, 'chats'), fb.fsMod.where('participants', 'array-contains', user.uid));
        const dmSnap = await fb.fsMod.getDocs(qDms);
        dmSnap.forEach(d => applyIncomingDmDoc(Object.assign({}, d.data(), { id: d.id }), user, dmCloudInitialized));
        const qMyGroups = fb.fsMod.query(fb.fsMod.collection(fb.db, 'groups'), fb.fsMod.where('members', 'array-contains', user.uid));
        const grpSnap = await fb.fsMod.getDocs(qMyGroups);
        grpSnap.forEach(d => applyIncomingGroupDoc(Object.assign({}, d.data(), { id: d.id }), user, grpCloudInitialized));
        saveState();
        renderNavMenus();
        if (isSocialHubOpen()) {
          updateSocialHubHeader();
          if (!activeChatId) renderSocialHubBody();
        }
      } catch {}
    }

    function subscribeAuthenticatedCloud(user) {
      clearAuthenticatedCloudSubs();
      dmCloudInitialized = false;
      grpCloudInitialized = false;
      if (!fb.ready || !fb.db || !fb.fsMod || !user || user.isAnonymous) return;
      try {
        const qDms = fb.fsMod.query(fb.fsMod.collection(fb.db, 'chats'), fb.fsMod.where('participants', 'array-contains', user.uid));
        authCloudUnsubs.push(fb.fsMod.onSnapshot(qDms, (snap) => {
          const allowBanner = dmCloudInitialized;
          snap.forEach(d => applyIncomingDmDoc(Object.assign({}, d.data(), { id: d.id }), user, allowBanner));
          dmCloudInitialized = true;
          const dmPeerUids = [];
          snap.forEach(d => {
            const p = d.data()?.participants;
            if (Array.isArray(p)) p.forEach(uid => { if (uid && uid !== user.uid) dmPeerUids.push(uid); });
          });
          if (dmPeerUids.length) fetchPublicUsersBatch(dmPeerUids).then(() => { if (isSocialHubOpen()) renderSocialHubBody(); });
          scheduleSaveState();
          renderNavMenus();
          if (isSocialHubOpen()) {
            updateSocialHubHeader();
            renderSocialHubBody();
          }
        }, (err) => {
          logSiteError('DM Sync', err?.message || 'DM snapshot error');
        }));
      } catch {}
      try {
        const qMyGroups = fb.fsMod.query(fb.fsMod.collection(fb.db, 'groups'), fb.fsMod.where('members', 'array-contains', user.uid));
        authCloudUnsubs.push(fb.fsMod.onSnapshot(qMyGroups, (snap) => {
          const allowBanner = grpCloudInitialized;
          snap.docChanges().forEach(chg => {
            if (chg.type === 'removed') {
              const cur = state.groups[chg.doc.id];
              if (cur && cur.privacy !== 'open') {
                delete state.groups[chg.doc.id];
                if (activeChatType === 'group' && activeChatId === chg.doc.id) exitSocialChatRoom();
              }
            }
          });
          snap.forEach(d => applyIncomingGroupDoc(Object.assign({}, d.data(), { id: d.id }), user, allowBanner));
          grpCloudInitialized = true;
          scheduleSaveState();
          renderNavMenus();
          if (isSocialHubOpen()) {
            updateSocialHubHeader();
            renderSocialHubBody();
          }
        }, (err) => {
          logSiteError('Group Sync', err?.message || 'Group snapshot error');
        }));
      } catch {}
      try {
        const qOpen = fb.fsMod.query(fb.fsMod.collection(fb.db, 'groups'), fb.fsMod.where('privacy', '==', 'open'));
        authCloudUnsubs.push(fb.fsMod.onSnapshot(qOpen, (snap) => {
          const meNow = getActiveUser();
          snap.docChanges().forEach(chg => {
            if (chg.type === 'removed') {
              const cur = state.groups[chg.doc.id];
              const stillMyPrivate = cur && cur.privacy === 'private' && meNow && Array.isArray(cur.members) && cur.members.includes(meNow.uid);
              if (!stillMyPrivate) {
                delete state.groups[chg.doc.id];
                if (activeChatType === 'group' && activeChatId === chg.doc.id) exitSocialChatRoom();
              }
            }
          });
          snap.forEach(d => {
            const { messages: _dropLegacy, ...cleanMeta } = Object.assign({}, d.data(), { id: d.id });
            if (cleanMeta && cleanMeta.id) {
              const prevM = state.groups[d.id]?.messages;
              const liveMsgs = (Array.isArray(prevM) && prevM.length) ? prevM : getCachedGroupMsgs(d.id);
              state.groups[d.id] = Object.assign({}, cleanMeta, { messages: liveMsgs });
            }
          });
          saveState();
          renderNavMenus();
          if (isSocialHubOpen()) {
            updateSocialHubHeader();
            renderSocialHubBody();
          }
        }, (err) => {
          logSiteError('Open Groups Sync', err?.message || 'Open groups snapshot error');
        }));
      } catch {}
      try {
        myFollowersCloudInitialized = false;
        const myFollowersCol = fb.fsMod.collection(fb.db, 'publicUsers', user.uid, 'followers');
        authCloudUnsubs.push(fb.fsMod.onSnapshot(myFollowersCol, (snap) => {
          const prevSet = new Set(myFollowerUids || []);
          const nextIds = [];
          snap.forEach(d => {
            const fUid = d.id;
            if (fUid && fUid !== user.uid) {
              nextIds.push(fUid);
              if (myFollowersCloudInitialized && !prevSet.has(fUid)) {
                const fProfile = (state.publicUsers || {})[fUid] || {};
                pushNotification({
                  id: 'notif_flw_' + fUid + '_' + Math.floor(Date.now() / 60000),
                  kind: 'follow',
                  icon: '👤',
                  titleAr: `متابِع جديد: ${fProfile.name || 'عضو سايرو'}`,
                  titleEn: `New follower: ${fProfile.name || 'SAYRØ Member'}`,
                  bodyAr: fProfile.username ? `@${fProfile.username} بدأ بمتابعتك الآن` : 'بدأ بمتابعة حسابك في سايرو',
                  bodyEn: fProfile.username ? `@${fProfile.username} started following you` : 'Started following your profile',
                  uid: fUid
                });
              }
            }
          });
          myFollowerUids = nextIds;
          if (nextIds.length) fetchPublicUsersBatch(nextIds);
          myFollowersCloudInitialized = true;
          if (currentView === 'profile') renderProfileView();
          if (currentPublicProfileUid && !document.getElementById('public-profile-overlay')?.classList.contains('hidden')) {
            openPublicProfile(currentPublicProfileUid);
          }
          if (!document.getElementById('follow-list-modal')?.classList.contains('hidden') && currentFollowModalState && currentFollowModalState.uid === user.uid && currentFollowModalState.listType === 'followers') {
            renderFollowListModalBody(user.uid, 'followers');
          }
        }, () => {}));
      } catch {}
      // Lightweight own-comments listener: instant reply notifications without reading all site comments!
      try {
        let myCommentsNotifInit = false;
        const myReplyCounts = new Map();
        const qMyCom = fb.fsMod.query(fb.fsMod.collection(fb.db, 'comments'), fb.fsMod.where('uid', '==', user.uid));
        authCloudUnsubs.push(fb.fsMod.onSnapshot(qMyCom, (snap) => {
          snap.forEach(d => {
            const c = d.data() || {};
            const reps = Array.isArray(c.replies) ? c.replies : [];
            const prevCnt = myReplyCounts.get(d.id) || 0;
            if (myCommentsNotifInit && reps.length > prevCnt) {
              const latestRep = reps[reps.length - 1];
              if (latestRep && !latestRep.deleted && latestRep.uid !== user.uid) {
                pushNotification({
                  id: 'notif_rep_' + (latestRep.id || Date.now()),
                  kind: 'reply',
                  icon: '💬',
                  titleAr: 'رد جديد على تعليقك',
                  titleEn: 'New reply on your comment',
                  bodyAr: `${latestRep.author || 'عضو سايرو'}: ${String(latestRep.text || '').slice(0, 70)}`,
                  bodyEn: `${latestRep.author || 'SAYRØ Member'}: ${String(latestRep.text || '').slice(0, 70)}`,
                  workId: c.scope === 'work' ? c.targetId : ''
                });
              }
            }
            myReplyCounts.set(d.id, reps.length);
          });
          myCommentsNotifInit = true;
        }, () => {}));
      } catch {}
      // Live tamper-proof listener on user's own server-enforced subscription document
      try {
        authCloudUnsubs.push(fb.fsMod.onSnapshot(fb.fsMod.doc(fb.db, 'subscriptions', user.uid), (snap) => {
          applySubDocToLocal(user.uid, snap.exists() ? snap.data() : null);
          checkSubRenewalReminder();
          if (currentView === 'profile') renderProfileView();
          if (!document.getElementById('sayro-plus-modal')?.classList.contains('hidden')) renderSayroPlusModal();
          if (!document.getElementById('anime-player-overlay')?.classList.contains('hidden')) renderAnimePlayerChrome();
        }, () => {}));
      } catch {}
      sendAnalyticsHeartbeat(true);
      if (isCloudOwner()) {
        try {
          authCloudUnsubs.push(fb.fsMod.onSnapshot(fb.fsMod.collection(fb.db, 'errorLogs'), (snap) => {
            const arr = [];
            snap.forEach(d => arr.push(Object.assign({}, d.data(), { id: d.id })));
            arr.sort((a, b) => (b.ts || 0) - (a.ts || 0));
            state.errorLogs = arr.slice(0, 60);
            saveState();
            updateOwnerErrorBadge();
          }));
        } catch {}
      }
    }

    function openCreatorWorks(enName, arName) {
      const targetEn = normalizeArabic(enName);
      const targetAr = normalizeArabic(arName);
      const all = getAllManga().filter(m => {
        const aEn = normalizeArabic(loc(m.author, 'en'));
        const aAr = normalizeArabic(loc(m.author, 'ar'));
        return (targetEn && (aEn === targetEn || aAr === targetEn)) || (targetAr && (aAr === targetAr || aEn === targetAr));
      });
      const displayName = state.lang === 'ar' ? (arName || enName) : (enName || arName);
      const isRtlDir = document.documentElement.dir === 'rtl';
      const arrow = isRtlDir ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7';
      const backBtn = document.getElementById('cw-back-btn');
      if (backBtn) backBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${arrow}"/></svg><span>${t('back')}</span>`;
      document.getElementById('cw-title').textContent = displayName;
      document.getElementById('cw-subtitle').textContent = state.lang === 'ar' ? 'جميع أعمال الاستوديو / المؤلف المتوفرة في سايرو' : 'All works by this Studio / Creator on SAYRØ';
      document.getElementById('cw-count').textContent = String(all.length);
      document.getElementById('creator-works-body').innerHTML = all.length
        ? `<div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-4">${all.map(m => mangaCardHTML(m, false)).join('')}</div>`
        : `<div class="surface-panel rounded-2xl p-10 text-center text-xs text-zinc-400">${t('noResults')}</div>`;
      document.getElementById('creator-works-overlay').classList.remove('hidden');
      lockBodyScroll();
    }

    function closeCreatorWorks() {
      document.getElementById('creator-works-overlay')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    let oauthInFlight = false;

    function setGoogleAuthBtnsBusy(busy) {
      const isAr = state.lang === 'ar';
      document.querySelectorAll('.sayro-google-auth-btn').forEach(btn => {
        btn.disabled = Boolean(busy);
        const lbl = btn.querySelector('.sayro-google-auth-lbl');
        if (lbl) {
          lbl.textContent = busy
            ? (isAr ? 'جاري المتابعة عبر Google...' : 'Signing in with Google...')
            : (isAr ? 'المتابعة عبر Google' : 'Continue with Google');
        }
      });
    }

    async function signInWithProvider(providerName) {
      if (oauthInFlight) return;
      if (!fb.ready || !fb.auth || !fb.authMod) {
        showToast(state.lang === 'ar' ? 'خدمة Firebase غير جاهزة بعد — حاول بعد لحظة' : 'Firebase Auth not ready yet', 'danger');
        return;
      }
      if (isEmbeddedWebView()) {
        showToast(state.lang === 'ar'
          ? '⚠️ Google تمنع تسجيل الدخول داخل متصفح التطبيقات (واتساب/سناب/إنستغرام) — افتح سايرو في Safari أو Chrome مباشرة.'
          : '⚠️ Google blocks sign-in inside in-app browsers — open SAYRØ in Safari or Chrome.', 'danger', 8500);
        return;
      }
      oauthInFlight = true;
      setGoogleAuthBtnsBusy(true);
      try {
        let provider = null;
        if (providerName === 'google') {
          provider = new fb.authMod.GoogleAuthProvider();
          provider.setCustomParameters({ prompt: 'select_account' });
        } else {
          provider = new fb.authMod.OAuthProvider('apple.com');
          provider.addScope('email');
          provider.addScope('name');
        }
        try {
          const cred = await fb.authMod.signInWithPopup(fb.auth, provider);
          if (cred && cred.user) fb.user = cred.user;
          await syncPublicUserRecord();
          await syncUserCloudProfile();
          closeWelcomeAuthModal(false);
          updateAccountHeaderUI();
          renderCurrentView();
          if (currentDetailId && !document.getElementById('detail-modal')?.classList.contains('hidden')) {
            const curM = getAllManga().find(x => x.id === currentDetailId);
            if (curM) renderDetailModal(curM);
          }
          showToast(state.lang === 'ar' ? 'تم تسجيل الدخول بنجاح ✨' : 'Signed in successfully ✨');
        } catch (popErr) {
          const code = popErr?.code || '';
          // On some mobile Safari builds, auth succeeds just as the popup closes
          if (fb.auth && fb.auth.currentUser && !fb.auth.currentUser.isAnonymous) {
            fb.user = fb.auth.currentUser;
            closeWelcomeAuthModal(false);
            updateAccountHeaderUI();
            renderCurrentView();
            showToast(state.lang === 'ar' ? 'تم تسجيل الدخول بنجاح ✨' : 'Signed in successfully ✨');
            return;
          }
          if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
            try { sessionStorage.setItem('sayro_oauth_pending_ts', String(Date.now())); } catch {}
            try { localStorage.setItem('sayro_oauth_pending_ts', String(Date.now())); } catch {}
            await fb.authMod.signInWithRedirect(fb.auth, provider);
            return;
          } else if (code === 'auth/operation-not-allowed') {
            showToast(state.lang === 'ar'
              ? `فعّل تسجيل الدخول عبر ${providerName === 'google' ? 'Google' : 'Apple'} من لوحة Firebase Authentication أولاً.`
              : `Please enable ${providerName} Sign-In in Firebase Console -> Authentication.`, 'danger');
          } else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
            logSiteError('Google Popup Auth', `${code}: ${popErr?.message || ''}`);
            showToast(formatAuthError(popErr), 'danger', 8000);
          }
        }
      } catch (err) {
        if (err?.code !== 'auth/cancelled-popup-request' && err?.code !== 'auth/popup-closed-by-user') {
          logSiteError('OAuth SignIn', `${err?.code || ''}: ${err?.message || ''}`);
          showToast(formatAuthError(err), 'danger', 8000);
        }
      } finally {
        oauthInFlight = false;
        setGoogleAuthBtnsBusy(false);
      }
    }

    function normalizeUsername(raw) {
      return String(raw || '').trim().toLowerCase().replace(/^@+/, '').replace(/[^a-z0-9_]/g, '');
    }

    function isUsernameTakenLocally(handle, myUid) {
      return Object.values(state.publicUsers || {}).some(u => u && u.username && u.username.toLowerCase() === handle && u.uid !== myUid);
    }

    async function isUsernameTaken(handle, myUid) {
      if (isUsernameTakenLocally(handle, myUid)) return true;
      if (fb.ready && fb.db && fb.fsMod) {
        try {
          const snap = await fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'usernames', handle));
          if (snap.exists() && snap.data().uid !== myUid) return true;
        } catch {}
      }
      return false;
    }

    function generateUsernameSuggestions(base, myUid) {
      const clean = base.length >= 2 ? base : (base + 'x');
      const cands = [
        clean + '_' + Math.floor(10 + Math.random() * 89),
        clean + '_sa',
        clean + '_' + (new Date().getFullYear() % 100),
        clean + 'x' + Math.floor(1 + Math.random() * 9)
      ].map(s => s.slice(0, 20));
      return cands.filter(c => !isUsernameTakenLocally(c, myUid)).slice(0, 3);
    }

    function pickSuggestedUsername(sug) {
      const inp = document.getElementById('prof-username-inp');
      if (inp) { inp.value = sug; checkUsernameLive(sug); }
    }

    let usernameCheckTimer = null;
    function checkUsernameLive(rawVal) {
      const fbEl = document.getElementById('prof-username-feedback');
      if (!fbEl) return;
      const handle = normalizeUsername(rawVal);
      const minLen = isOwnerUser() ? 1 : 3;
      if (!handle) { fbEl.innerHTML = ''; return; }
      if (handle.length < minLen) {
        fbEl.innerHTML = `<span class="text-amber-400">${state.lang === 'ar' ? `اليوزر يجب أن يكون ${minLen} أحرف على الأقل (إنجليزي/أرقام).` : `Username must be at least ${minLen} chars (a-z, 0-9, _).`}</span>`;
        return;
      }
      const u = getActiveUser();
      const myUid = u ? u.uid : 'local-me';
      clearTimeout(usernameCheckTimer);
      usernameCheckTimer = setTimeout(async () => {
        const taken = await isUsernameTaken(handle, myUid);
        if (taken) {
          const sugs = generateUsernameSuggestions(handle, myUid);
          fbEl.innerHTML = `<div class="space-y-1.5 text-rose-400 font-semibold">
            <p>✕ ${state.lang === 'ar' ? 'هذا اليوزر مستخدم بالفعل — جرّب يوزراً آخر أو اختر اقتراحاً:' : 'Username already taken — try one of these:'}</p>
            <div class="flex flex-wrap gap-1.5">${sugs.map(s => `<button type="button" data-arg="${escapeHTML(s)}" onclick="pickSuggestedUsername(this.dataset.arg)" class="px-2 py-0.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-latin text-[11px]">@${escapeHTML(s)}</button>`).join('')}</div>
          </div>`;
        } else {
          fbEl.innerHTML = `<span class="text-emerald-400 font-bold">✓ @${escapeHTML(handle)} ${state.lang === 'ar' ? 'متاح للاستخدام' : 'is available'}</span>`;
        }
      }, 260);
    }

    let isClaimingUsername = false;

    async function claimProfileUsername() {
      if (isClaimingUsername) return;
      const inp = document.getElementById('prof-username-inp');
      const handle = normalizeUsername(inp ? inp.value : '');
      const minLen = isOwnerUser() ? 1 : 3;
      if (!handle || handle.length < minLen || handle.length > 20) {
        showToast(state.lang === 'ar' ? `اليوزر نيم يجب أن يكون بين ${minLen} و20 حرفاً (أحرف إنجليزية وأرقام فقط)` : `Username must be ${minLen}-20 chars`, 'danger');
        return;
      }
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لحجز اسم مستخدم فريد (@).', 'Sign in with a verified account to reserve a unique @username.')) return;
      if (!fb.ready || !fb.db || !fb.fsMod || typeof fb.fsMod.runTransaction !== 'function') {
        showToast(state.lang === 'ar' ? 'تعذر الاتصال بالسحابة حالياً — تحقق من الإنترنت وحاول مجدداً' : 'Cloud unavailable — check your internet connection and retry', 'danger');
        return;
      }
      const prof = state.userProfile || {};
      const oldHandle = normalizeUsername(prof.username || '');
      const lastChanged = Number(prof.usernameChangedAt || 0);
      const cooldownMs = 30 * 86400000;
      if (!isOwnerUser() && oldHandle && oldHandle !== handle && lastChanged && (Date.now() - lastChanged) < cooldownMs) {
        const daysLeft = Math.ceil((cooldownMs - (Date.now() - lastChanged)) / 86400000);
        showToast(state.lang === 'ar' ? `لا يمكنك تغيير اليوزر نيم إلا بعد ${daysLeft} يوماً (الحد: كل 30 يوم)` : `You can change username again in ${daysLeft} days`, 'danger');
        return;
      }

      if (!fb.user || fb.user.isAnonymous || !fb.db || !fb.fsMod) {
        showToast(state.lang === 'ar' ? 'تحتاج اتصال إنترنت لتغيير اسم المستخدم' : 'Internet connection required to claim username', 'danger');
        return;
      }
      const myUid = fb.user.uid;
      const now = Date.now();
      isClaimingUsername = true;
      try {
        // Atomic Firestore transaction: serverTimestamp enables server-side 30-day cooldown in firestore.rules!
        const srvTs = (typeof fb.fsMod.serverTimestamp === 'function') ? fb.fsMod.serverTimestamp() : now;
        await fb.fsMod.runTransaction(fb.db, async (tx) => {
          const newRef = fb.fsMod.doc(fb.db, 'usernames', handle);
          const pubRef = fb.fsMod.doc(fb.db, 'publicUsers', myUid);
          const oldRef = (oldHandle && oldHandle !== handle) ? fb.fsMod.doc(fb.db, 'usernames', oldHandle) : null;
          const newSnap = await tx.get(newRef);
          const pubSnap = await tx.get(pubRef);
          const oldSnap = oldRef ? await tx.get(oldRef) : null;

          if (newSnap.exists() && newSnap.data()?.uid !== myUid) {
            throw new Error('USERNAME_TAKEN');
          }
          tx.set(newRef, { uid: myUid, username: handle, createdAt: srvTs, updatedAt: now });
          if (pubSnap.exists()) {
            const pubUpd = { username: handle, usernameChangedAt: now, usernameChangedAtTs: srvTs, updatedAt: now };
            if (typeof fb.fsMod.deleteField === 'function') pubUpd.isOwner = fb.fsMod.deleteField();
            tx.update(pubRef, pubUpd);
          } else {
            tx.set(pubRef, { uid: myUid, username: handle, usernameChangedAt: now, usernameChangedAtTs: srvTs, updatedAt: now }, { merge: true });
          }
          if (oldRef && oldSnap && oldSnap.exists() && oldSnap.data()?.uid === myUid) {
            tx.delete(oldRef);
          }
        });

        state.userProfile.username = handle;
        if (oldHandle !== handle || !state.userProfile.usernameChangedAt) {
          state.userProfile.usernameChangedAt = now;
        }
        saveState();
        await syncPublicUserRecord();
        await syncUserCloudProfile();
        renderProfileView();
        showToast(state.lang === 'ar' ? `تم حجز وتثبيت يوزرك @${handle} بنجاح ✨` : `Username @${handle} reserved ✨`);
      } catch (err) {
        const errMsg = String((err && err.message) || '');
        const errCode = String((err && err.code) || '');
        if (errMsg === 'USERNAME_TAKEN' || errCode === 'permission-denied') {
          checkUsernameLive(handle);
          showToast(state.lang === 'ar' ? 'هذا اليوزر محجوز بالفعل لشخص آخر، اختر اسماً مختلفاً' : 'Username is already taken — choose another one', 'danger');
        } else {
          logSiteError('Username Claim', errCode || errMsg || 'Transaction failed');
          showToast(state.lang === 'ar' ? 'تعذر حجز اليوزر نيم في السحابة — تحقق من اتصالك وحاول مجدداً' : 'Failed to reserve username in cloud — please retry', 'danger');
        }
      } finally {
        isClaimingUsername = false;
      }
    }

    let shCreateGroupOpen = false;
    let shJoinCodeOpen = false;
    let shGroupSearchQuery = '';
    let shDmSearchQuery = '';
    let lastMsgSentAt = 0;
    let lastGroupCreatedAt = 0;
    let currentPublicProfileUid = null;

    function isUserBlocked(uid) {
      return Boolean(uid && Array.isArray(state.userProfile?.blockedUsers) && state.userProfile.blockedUsers.includes(uid));
    }

    async function toggleBlockUser(targetUid) {
      const me = getActiveUser();
      if (!me || !targetUid || targetUid === me.uid) return;
      if (!Array.isArray(state.userProfile.blockedUsers)) state.userProfile.blockedUsers = [];
      const blocked = state.userProfile.blockedUsers.includes(targetUid);
      if (blocked) {
        state.userProfile.blockedUsers = state.userProfile.blockedUsers.filter(x => x !== targetUid);
        showToast(state.lang === 'ar' ? 'تم إلغاء حظر هذا الحساب' : 'User unblocked');
      } else {
        state.userProfile.blockedUsers.push(targetUid);
        state.following = (state.following || []).filter(x => x !== targetUid);
        await syncFollowEdgeCloud(targetUid, false);
        showToast(state.lang === 'ar' ? 'تم حظر هذا الحساب — لن تصلك رسائله' : 'User blocked');
      }
      saveState();
      await syncPublicUserRecord();
      await syncUserCloudProfile();
      renderNavMenus();
      if (currentPublicProfileUid === targetUid && !document.getElementById('public-profile-overlay')?.classList.contains('hidden')) {
        openPublicProfile(targetUid);
      }
      if (!document.getElementById('social-hub-overlay')?.classList.contains('hidden')) renderSocialHubBody();
    }

    async function syncPublicUserRecord() {
      const u = getActiveUser();
      if (!u || !u.uid) return;
      const prof = state.userProfile || {};
      const stats = getUserStats();
      const isPriv = Boolean(prof.isPrivate);
      // Real data-level privacy: wipe publicLibrary & ratings when Private Account is ON
      const publicLib = isPriv ? [] : Object.entries(state.library || {})
        .sort((a, b) => (b[1]?.addedAt || 0) - (a[1]?.addedAt || 0))
        .slice(0, 24)
        .map(([id, v]) => ({ id, status: v?.status || 'reading' }));
      const publicRatings = isPriv ? [] : Object.entries(state.sayroRatings || {})
        .filter(([, r]) => r && r.userScore)
        .slice(0, 20)
        .map(([id, r]) => ({ id, score: Number(r.userScore) }));

      const rec = {
        uid: u.uid,
        name: u.name || 'SAYRØ Reader',
        username: prof.username || '',
        bio: prof.bio || '',
        avatarUrl: sanitizeURL(prof.avatarUrl || ''),
        avatarEmoji: prof.avatarEmoji || '⚡',
        avatarBg: prof.avatarBg || '#e11d48',
        bannerUrl: sanitizeURL(prof.bannerUrl || ''),
        bannerPreset: prof.bannerPreset || 'crimson-moon',
        isPrivate: isPriv,
        dmPrivacy: prof.dmPrivacy || 'everyone',
        favoriteGenres: isPriv ? [] : (Array.isArray(prof.favoriteGenres) ? prof.favoriteGenres.slice(0, 10) : []),
        publicRatings,
        publicLibrary: publicLib,
        usernameChangedAt: Number(prof.usernameChangedAt || 0),
        xp: stats.xp,
        rank: stats.rank,
        unlockedBadges: computeUserBadges().filter(b => b.unlocked).map(b => b.id),
        dailyGuessStreak: Number((state.dailyGuess && state.dailyGuess.streak) || 0),
        dailyGuessBest: Number((state.dailyGuess && state.dailyGuess.bestStreak) || 0),
        dailyGuessWins: Number((state.dailyGuess && state.dailyGuess.wins) || 0),
        following: isPriv ? [] : (state.following || []),
        updatedAt: Date.now()
      };
      state.publicUsers[u.uid] = rec;
      saveState();
      if (fb.ready && fb.db && fb.fsMod && fb.user && !fb.user.isAnonymous && cloudProfileUid === fb.user.uid) {
        try {
          const cloudRec = Object.assign({}, rec);
          if (typeof fb.fsMod.deleteField === 'function') {
            cloudRec.isOwner = fb.fsMod.deleteField();
          }
          await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'publicUsers', u.uid), cloudRec, { merge: true });
        } catch (err) {
          logSiteError('Public Profile Sync', (err && (err.code || err.message)) || 'Failed to sync public profile');
          notifySaveFailure('user_cloud', err);
        }
      }
    }

    async function syncFollowEdgeCloud(targetUid, isFollowing) {
      if (!fb.user || fb.user.isAnonymous || !fb.db || !fb.fsMod || !targetUid || targetUid === fb.user.uid) return;
      const edgeRef = fb.fsMod.doc(fb.db, 'publicUsers', String(targetUid), 'followers', fb.user.uid);
      try {
        if (isFollowing) {
          await fb.fsMod.setDoc(edgeRef, { followerUid: fb.user.uid, targetUid: String(targetUid), createdAt: Date.now() }, { merge: true });
        } else {
          await fb.fsMod.deleteDoc(edgeRef);
        }
      } catch {}
    }

    async function backfillMyFollowEdgesCloud(force = false) {
      if (!fb.user || fb.user.isAnonymous || !fb.db || !fb.fsMod) return;
      const myUid = fb.user.uid;
      if (!force && followEdgesBackfilledUid === myUid) return;
      followEdgesBackfilledUid = myUid;
      const list = Array.isArray(state.following) ? state.following.slice(0, 120) : [];
      if (!list.length) return;
      try {
        await Promise.all(list.map(tid => syncFollowEdgeCloud(tid, true)));
      } catch {}
    }

    async function fetchPublicFollowersFor(targetUid) {
      if (!fb.ready || !fb.db || !fb.fsMod || !targetUid) return;
      const me = getActiveUser();
      if (me && me.uid === targetUid) return;
      if (!canViewFollowListsOf(targetUid).allowed) return;
      try {
        const snap = await fb.fsMod.getDocs(fb.fsMod.collection(fb.db, 'publicUsers', String(targetUid), 'followers'));
        const ids = [];
        snap.forEach(d => { if (d.id && d.id !== targetUid) ids.push(d.id); });
        publicFollowersCache[targetUid] = ids;
        fetchPublicUsersBatch(ids).then(() => {
          if (!document.getElementById('follow-list-modal')?.classList.contains('hidden') && currentFollowModalState && currentFollowModalState.uid === targetUid && currentFollowModalState.listType === 'followers') {
            renderFollowListModalBody(targetUid, 'followers');
          }
        });
        if (currentPublicProfileUid === targetUid && !document.getElementById('public-profile-overlay')?.classList.contains('hidden')) {
          const cntEl = document.getElementById('pp-followers-count-val');
          if (cntEl && canViewFollowListsOf(targetUid).allowed) {
            cntEl.textContent = String(getFollowersList(targetUid).length);
          }
        }
        if (!document.getElementById('follow-list-modal')?.classList.contains('hidden') && currentFollowModalState && currentFollowModalState.uid === targetUid && currentFollowModalState.listType === 'followers') {
          renderFollowListModalBody(targetUid, 'followers');
        }
      } catch {}
    }

    function doesTargetFollowMe(targetUid) {
      const me = getActiveUser();
      if (!me || !targetUid || targetUid === me.uid) return false;
      if (Array.isArray(myFollowerUids) && myFollowerUids.includes(targetUid)) return true;
      const target = (state.publicUsers || {})[targetUid];
      return Boolean(target && Array.isArray(target.following) && target.following.includes(me.uid));
    }

    function getFollowersList(uid) {
      if (!uid) return [];
      const me = getActiveUser();
      const idSet = new Set();
      if (me && me.uid === uid) {
        (myFollowerUids || []).forEach(id => { if (id && id !== uid) idSet.add(id); });
      } else {
        (publicFollowersCache[uid] || []).forEach(id => { if (id && id !== uid) idSet.add(id); });
      }
      Object.values(state.publicUsers || {}).forEach(p => {
        if (p && p.uid && p.uid !== uid && Array.isArray(p.following) && p.following.includes(uid)) {
          idSet.add(p.uid);
        }
      });
      return Array.from(idSet)
        .map(id => (state.publicUsers || {})[id] || { uid: id, name: 'SAYRØ User', username: '' })
        .sort((a, b) => (isVerifiedFounderUid(b.uid) ? 1 : 0) - (isVerifiedFounderUid(a.uid) ? 1 : 0) || (b.xp || 0) - (a.xp || 0));
    }

    function getFollowingList(uid) {
      if (!uid) return [];
      const me = getActiveUser();
      const ids = (me && me.uid === uid)
        ? (state.following || [])
        : ((state.publicUsers || {})[uid]?.following || []);
      return ids
        .filter(id => id && id !== uid)
        .map(id => (state.publicUsers || {})[id] || { uid: id, name: 'SAYRØ User', username: '' });
    }

    function getMyFollowersCount() {
      const u = getActiveUser();
      if (!u) return 0;
      return getFollowersList(u.uid).length;
    }

    function canViewFollowListsOf(targetUid) {
      const me = getActiveUser();
      if (me && me.uid === targetUid) return { allowed: true, reason: 'self' };
      // RECIPROCAL PRIVACY RULE: if MY account is private, I cannot view anyone else's followers/following!
      if (state.userProfile && state.userProfile.isPrivate) {
        return { allowed: false, reason: 'self_private' };
      }
      const target = (state.publicUsers || {})[targetUid];
      if (target && target.isPrivate) {
        return { allowed: false, reason: 'target_private' };
      }
      return { allowed: true, reason: 'public' };
    }

    function canStartDmWith(targetUid) {
      const me = getActiveUser();
      if (!me) return { allowed: false, reason: 'not_signed_in' };
      if (targetUid === me.uid) return { allowed: false, reason: 'self' };
      if (isUserBlocked(targetUid)) return { allowed: false, reason: 'blocked_by_me' };
      const existingChatId = makeDmChatId(me.uid, targetUid);
      if (state.chats && state.chats[existingChatId]) return { allowed: true };
      if (isCloudOwner()) return { allowed: true };
      const target = (state.publicUsers || {})[targetUid];
      if (!target) return { allowed: true };
      const mode = target.dmPrivacy || 'everyone';
      if (mode === 'everyone') return { allowed: true };
      const targetFollowsMe = doesTargetFollowMe(targetUid);
      const iFollowTarget = (state.following || []).includes(targetUid);
      if (mode === 'following' && !targetFollowsMe) return { allowed: false, reason: 'dm_following_only' };
      if (mode === 'mutual' && !(targetFollowsMe && iFollowTarget)) return { allowed: false, reason: 'dm_mutual_only' };
      return { allowed: true };
    }

    let currentFollowModalState = null;

    function renderFollowListModalBody(targetUid, listType) {
      const me = getActiveUser();
      const isAr = state.lang === 'ar';
      const bodyEl = document.getElementById('fl-modal-body');
      if (!bodyEl) return;
      const list = listType === 'followers' ? getFollowersList(targetUid) : getFollowingList(targetUid);
      if (!list.length) {
        bodyEl.innerHTML = `
          <div class="py-10 text-center space-y-2">
            <div class="text-2xl opacity-70">👥</div>
            <p class="text-xs text-zinc-400 font-semibold">${listType === 'followers'
              ? (isAr ? 'لا يوجد متابِعون بعد.' : 'No followers yet.')
              : (isAr ? 'لا يتابع أحداً بعد.' : 'Not following anyone yet.')}</p>
          </div>`;
        return;
      }
      bodyEl.innerHTML = list.map(person => {
        const isMe = me && person.uid === me.uid;
        const iFollow = (state.following || []).includes(person.uid);
        return `
          <div class="p-2.5 rounded-2xl bg-[#0e1017] hover:bg-[#181b25] border border-white/[0.07] flex items-center justify-between gap-2.5 transition">
            <button type="button" data-arg="${escapeHTML(person.uid)}" onclick="closeFollowListModal();openPublicProfile(this.dataset.arg)" class="flex items-center gap-3 min-w-0 flex-1 text-start">
              <div class="${isVerifiedFounderUid(person.uid) ? 'owner-avatar-ring rounded-full' : ''}">
                ${renderAvatarBadge('w-10 h-10', 'text-sm', person.avatarUrl, person.avatarEmoji, person.avatarBg, (person.name || 'U').charAt(0))}
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="text-xs sm:text-sm font-extrabold text-white truncate">${escapeHTML(person.name || 'SAYRØ User')}</span>
                  ${isVerifiedFounderUid(person.uid) ? ownerBadgeHTML() : ''}
                </div>
                ${person.username ? `<p class="text-[11px] font-latin font-bold accent-text truncate">@${escapeHTML(person.username)}</p>` : ''}
              </div>
            </button>
            ${!isMe ? `
              <button type="button" data-uid="${escapeHTML(person.uid)}" data-target-uid="${escapeHTML(targetUid)}" data-list-type="${escapeHTML(listType)}" onclick="toggleFollowFromList(this.dataset.uid, this.dataset.targetUid, this.dataset.listType)" class="px-3 py-1.5 rounded-xl text-[11px] font-extrabold shrink-0 active:scale-95 ${iFollow ? 'bg-[#181b25] border border-white/15 text-zinc-300' : 'accent-bg text-white'}">${iFollow ? (isAr ? '✓ تتابعه' : '✓ Following') : (isAr ? '+ متابعة' : '+ Follow')}</button>
            ` : `<span class="text-[10px] px-2 py-1 rounded-lg bg-white/[0.06] text-zinc-400 font-bold shrink-0">${isAr ? 'أنت' : 'You'}</span>`}
          </div>`;
      }).join('');
    }

    function openFollowListModal(targetUid, listType = 'followers') {
      const me = getActiveUser();
      if (!targetUid) {
        showToast(state.lang === 'ar' ? 'سجّل الدخول أولاً لعرض المتابِعين' : 'Sign in first to view lists', 'danger');
        return;
      }
      currentFollowModalState = { uid: targetUid, listType };
      const isAr = state.lang === 'ar';
      const target = (me && me.uid === targetUid)
        ? { uid: me.uid, name: me.name, username: state.userProfile?.username || '' }
        : ((state.publicUsers || {})[targetUid] || { uid: targetUid, name: 'SAYRØ User', username: '' });

      const modal = document.getElementById('follow-list-modal');
      const titleEl = document.getElementById('fl-modal-title');
      const subEl = document.getElementById('fl-modal-sub');
      const bodyEl = document.getElementById('fl-modal-body');
      if (!modal || !bodyEl) return;

      titleEl.textContent = listType === 'followers'
        ? (isAr ? 'المتابِعون' : 'Followers')
        : (isAr ? 'يتابع' : 'Following');
      subEl.textContent = target.username ? `${target.name} (@${target.username})` : target.name;

      const access = canViewFollowListsOf(targetUid);
      if (!access.allowed) {
        if (access.reason === 'self_private') {
          bodyEl.innerHTML = `
            <div class="p-6 text-center space-y-3.5">
              <div class="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-2xl">🔒</div>
              <h4 class="text-sm font-extrabold text-white">${isAr ? 'حسابك خاص حالياً' : 'Your Account Is Private'}</h4>
              <p class="text-xs text-zinc-400 leading-relaxed">${isAr
                ? 'بسبب تفعيل خاصية «الحساب الخاص» في حسابك، لا يمكنك عرض قائمة المتابِعين أو من يتابعهم الآخرون (حتى لو كانت حساباتهم عامة). ألغِ تفعيل الحساب الخاص للمشاهدة.'
                : 'Because Private Account is enabled on your profile, you cannot view other users’ followers or following lists (even on public accounts). Disable Private Account to view them.'}</p>
              <button type="button" onclick="closeFollowListModal();closePublicProfile();switchView('profile');setProfileTab('account');" class="px-4 py-2.5 rounded-xl accent-bg text-white text-xs font-extrabold active:scale-95">${isAr ? 'الانتقال لإعدادات الخصوصية' : 'Open Privacy Settings'}</button>
            </div>`;
        } else {
          bodyEl.innerHTML = `
            <div class="p-6 text-center space-y-3">
              <div class="w-14 h-14 mx-auto rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-2xl">🔒</div>
              <h4 class="text-sm font-extrabold text-white">${isAr ? 'هذا الحساب خاص' : 'This Account Is Private'}</h4>
              <p class="text-xs text-zinc-400 leading-relaxed">${isAr
                ? 'قام صاحب هذا الحساب بإخفاء قائمة متابعيه ومن يتابعهم حفاظاً على خصوصيته.'
                : 'This user has hidden their followers and following lists.'}</p>
            </div>`;
        }
        modal.classList.remove('hidden');
        lockBodyScroll();
        return;
      }

      renderFollowListModalBody(targetUid, listType);
      modal.classList.remove('hidden');
      lockBodyScroll();
      if (listType === 'followers') fetchPublicFollowersFor(targetUid);
      else {
        const flwIds = (me && me.uid === targetUid) ? (state.following || []) : ((state.publicUsers || {})[targetUid]?.following || []);
        fetchPublicUsersBatch(flwIds).then(() => {
          if (!document.getElementById('follow-list-modal')?.classList.contains('hidden') && currentFollowModalState && currentFollowModalState.uid === targetUid && currentFollowModalState.listType === 'following') {
            renderFollowListModalBody(targetUid, 'following');
          }
        });
      }
    }

    function closeFollowListModal() {
      currentFollowModalState = null;
      document.getElementById('follow-list-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    async function toggleFollowFromList(personUid, ownerListUid, listType) {
      await toggleFollowUser(personUid, true);
      openFollowListModal(ownerListUid, listType);
    }

    function openPublicProfile(uid) {
      if (!uid || uid === 'guest') {
        showToast(state.lang === 'ar' ? 'هذا الحساب زائر غير مسجّل' : 'This is a guest account');
        return;
      }
      const me = getActiveUser();
      if (me && me.uid === uid) {
        closeAllStandaloneOverlaysForNav();
        switchView('profile');
        return;
      }
      let target = (state.publicUsers || {})[uid];
      if (!target) {
        if (fb.ready && fb.db && fb.fsMod) {
          fetchPublicUserByUid(uid, true).then(fetched => {
            if (fetched) openPublicProfile(uid);
            else showToast(state.lang === 'ar' ? 'لم يتم العثور على بيانات هذا الحساب بعد' : 'User profile not found');
          });
          return;
        }
        showToast(state.lang === 'ar' ? 'لم يتم العثور على بيانات هذا الحساب بعد' : 'User profile not found');
        return;
      }
      fetchPublicUserByUid(uid, false).then(fresh => {
        if (fresh && currentPublicProfileUid === uid && !document.getElementById('public-profile-overlay')?.classList.contains('hidden')) {
          if (fresh.updatedAt !== target.updatedAt) openPublicProfile(uid);
        }
      });
      currentPublicProfileUid = uid;
      const handleSlug = target.username ? target.username : uid;
      setAppHash(`#user/${encodeURIComponent(handleSlug)}`);
      setDocTitle(target.username ? `@${target.username}` : target.name);
      const isAr = state.lang === 'ar';
      const isRtlDir = document.documentElement.dir === 'rtl';
      const arrow = isRtlDir ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7';
      const backBtn = document.getElementById('pp-back-btn');
      if (backBtn) backBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${arrow}"/></svg><span>${t('back')}</span>`;
      document.getElementById('pp-header-handle').textContent = target.username ? '@' + target.username : target.name;

      const blocked = isUserBlocked(uid);
      const actionsSlot = document.getElementById('pp-header-actions');
      if (actionsSlot) {
        actionsSlot.innerHTML = `${(ownerUnlocked || (typeof isCloudOwner === 'function' && isCloudOwner())) ? `<button type="button" data-arg="${escapeHTML(uid)}" data-name="${escapeHTML(target.name || '')}" onclick="openOwnerBanModal(this.dataset.arg, this.dataset.name)" class="px-2.5 py-1 rounded-lg bg-rose-600/25 border border-rose-500/45 text-rose-200 text-[11px] font-black active:scale-95">🚫 ${isAr ? 'حظر مالك' : 'Admin Ban'}</button>` : ''}` + `
          <button type="button" data-arg="${escapeHTML(uid)}" onclick="shareUserDirectLink(this.dataset.arg)" class="px-2.5 py-1 rounded-lg bg-[#181b25] hover:bg-white/15 border border-white/10 text-[11px] font-bold text-zinc-200 hover:text-white flex items-center gap-1 active:scale-95" title="${isAr ? 'نسخ رابط الحساب' : 'Copy profile link'}"><svg class="w-3.5 h-3.5 text-sky-400" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"/></svg><span class="hidden sm:inline">${isAr ? 'رابط' : 'Link'}</span></button>
          <button type="button" data-arg="${escapeHTML(uid)}" onclick="toggleBlockUser(this.dataset.arg)" class="px-2.5 py-1 rounded-lg text-[11px] font-bold border active:scale-95 ${blocked ? 'bg-rose-500/20 border-rose-500/40 text-rose-300' : 'bg-[#181b25] hover:bg-rose-500/15 border-white/10 text-zinc-400 hover:text-rose-300'}">${blocked ? (isAr ? 'إلغاء الحظر' : 'Unblock') : (isAr ? '🚫 حظر' : '🚫 Block')}</button>`;
      }

      const isFollowing = (state.following || []).includes(uid);
      const followsMe = doesTargetFollowMe(uid);
      const followersCnt = getFollowersList(uid).length;
      const followingCnt = Array.isArray(target.following) ? target.following.length : 0;
      const followAccess = canViewFollowListsOf(uid);
      const dmCheck = canStartDmWith(uid);
      const allWorks = getAllManga();
      const targetPubWorks = (!target.isPrivate && Array.isArray(target.publicLibrary))
        ? target.publicLibrary.map(entry => ({ entry, m: allWorks.find(w => w.id === entry.id) })).filter(x => x.m)
        : [];

      const countDisplay = (cnt) => followAccess.allowed ? String(cnt) : '🔒';

      document.getElementById('public-profile-body').innerHTML = `
        <div class="space-y-4">
          <div class="surface-panel rounded-2xl overflow-hidden shadow-2xl">
            <div class="h-32 sm:h-40 relative" style="${getBannerStyleCSS(target)}">
              <div class="absolute inset-0 bg-gradient-to-t from-[#12141c] via-[#12141c]/35 to-transparent"></div>
              ${target.isPrivate ? `<span class="absolute top-3 end-3 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-md border border-white/15 text-[11px] font-bold text-zinc-200">🔒 ${isAr ? 'حساب خاص' : 'Private Account'}</span>` : ''}
            </div>
            <div class="px-5 sm:px-7 pb-6 -mt-14 relative z-10 space-y-4">
              <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div class="flex items-end gap-4">
                  <div class="w-22 h-22 rounded-2xl overflow-hidden flex items-center justify-center text-3xl font-extrabold text-white border-4 border-[#12141c] shadow-2xl ${isVerifiedFounderUid(target.uid) ? 'owner-avatar-ring' : ''}" style="width:86px;height:86px;background:${escapeHTML(target.avatarBg || '#e11d48')}">
                    ${sanitizeURL(target.avatarUrl) ? `<img src="${safeAttrURL(target.avatarUrl)}" alt="" onclick="if(typeof openV100Lightbox==='function')openV100Lightbox(this.src)" class="w-full h-full object-cover cursor-zoom-in" />` : escapeHTML(target.avatarEmoji || (target.name || 'U').charAt(0).toUpperCase())}
                  </div>
                  <div class="pb-1">
                    <div class="flex flex-wrap items-center gap-2">
                      <h2 class="text-xl font-extrabold text-white">${escapeHTML(target.name)}</h2>
                      ${isVerifiedFounderUid(target.uid) ? ownerBadgeHTML() : ''}
                    </div>
                    <div class="flex flex-wrap items-center gap-2 mt-0.5">
                      ${target.username ? `<p class="text-xs font-latin font-bold accent-text">@${escapeHTML(target.username)}</p>` : ''}
                      ${followsMe ? `<span class="px-2 py-0.5 rounded-md bg-white/[0.07] text-[10px] font-bold text-zinc-300">${isAr ? 'يتابعك' : 'Follows you'}</span>` : ''}
                    </div>
                  </div>
                </div>
                <div class="flex items-center gap-2">
                  ${!blocked ? `<button type="button" data-arg="${escapeHTML(uid)}" onclick="toggleFollowUser(this.dataset.arg)" class="px-4 py-2 rounded-xl text-xs font-extrabold active:scale-95 ${isFollowing ? 'bg-[#181b25] border border-white/15 text-zinc-200' : 'accent-bg text-white shadow'}">${isFollowing ? (isAr ? '✓ تتابعه' : '✓ Following') : (isAr ? '+ متابعة' : '+ Follow')}</button>` : ''}
                  <button type="button" data-arg="${escapeHTML(uid)}" onclick="closePublicProfile();startPrivateChatWith(this.dataset.arg)" class="px-4 py-2 rounded-xl border text-xs font-extrabold active:scale-95 ${dmCheck.allowed ? 'bg-[#181b25] hover:bg-white/15 border-white/10 text-white' : 'bg-zinc-900 border-white/5 text-zinc-500'}">💬 ${isAr ? 'مراسلة' : 'Message'}</button>
                </div>
              </div>
              ${target.bio ? `<p class="text-xs sm:text-sm text-zinc-300 leading-relaxed">${escapeHTML(target.bio)}</p>` : ''}
              <div class="grid grid-cols-3 gap-2 pt-2">
                <button type="button" data-uid="${escapeHTML(uid)}" onclick="openFollowListModal(this.dataset.uid, 'followers')" class="p-3 rounded-xl bg-[#0a0b0f] hover:bg-[#181b25] border border-white/[0.07] hover:border-white/20 text-center transition active:scale-95">
                  <div id="pp-followers-count-val" class="text-base font-extrabold text-white font-latin">${countDisplay(followersCnt)}</div>
                  <div class="text-[11px] text-zinc-400">${isAr ? 'المتابِعون' : 'Followers'}</div>
                </button>
                <button type="button" data-uid="${escapeHTML(uid)}" onclick="openFollowListModal(this.dataset.uid, 'following')" class="p-3 rounded-xl bg-[#0a0b0f] hover:bg-[#181b25] border border-white/[0.07] hover:border-white/20 text-center transition active:scale-95">
                  <div class="text-base font-extrabold text-white font-latin">${countDisplay(followingCnt)}</div>
                  <div class="text-[11px] text-zinc-400">${isAr ? 'يتابع' : 'Following'}</div>
                </button>
                <div class="p-3 rounded-xl bg-[#0a0b0f] border border-white/[0.07] text-center">
                  <div class="text-base font-extrabold accent-text font-latin">${target.xp || 0}</div>
                  <div class="text-[11px] text-zinc-400">XP</div>
                </div>
              </div>
            </div>
          </div>

          ${renderPublicBadgesStripHTML(target.unlockedBadges, isVerifiedFounderUid(target.uid))}
          ${renderTasteMatchCardHTML(target, allWorks)}
          ${target.isPrivate ? `
            <div class="surface-panel rounded-2xl p-8 text-center space-y-2.5">
              <div class="w-12 h-12 mx-auto rounded-2xl bg-white/[0.05] border border-white/10 flex items-center justify-center text-2xl">🔒</div>
              <h3 class="text-sm font-extrabold text-white">${isAr ? 'هذا الحساب خاص' : 'This Account Is Private'}</h3>
              <p class="text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">${isAr
                ? 'أعماله ومكتبته وقوائم المتابِعين والمتابَعين مخفية حسب إعدادات خصوصية صاحب الحساب.'
                : 'Works, library, and follow lists are hidden by the account owner.'}</p>
            </div>` : `
            <div class="surface-panel rounded-2xl p-4 sm:p-5 space-y-3">
              <div class="flex items-center justify-between">
                <h3 class="text-sm font-extrabold text-white flex items-center gap-2"><span class="w-1 h-4 rounded-full accent-bg"></span>${isAr ? 'الأعمال التي يتابعها ويقرأها' : 'Works Watching & Reading'}</h3>
                <span class="text-[11px] text-zinc-400 font-latin">${targetPubWorks.length}</span>
              </div>
              ${targetPubWorks.length ? `
                <div class="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                  ${targetPubWorks.map(({ m }) => `
                    <div data-arg="${escapeHTML(m.id)}" onclick="closePublicProfile();openDetailModal(this.dataset.arg)" class="cursor-pointer group">
                      <div class="aspect-[5/7] rounded-xl overflow-hidden border border-white/10 bg-[#151722] group-hover:border-white/30 transition">${renderCoverMedia(m)}</div>
                      <p class="text-[11px] font-bold text-zinc-200 truncate mt-1.5 text-center">${escapeHTML(loc(m.title))}</p>
                    </div>`).join('')}
                </div>` : `<p class="text-xs text-zinc-500 text-center py-5">${isAr ? 'لم يضف هذا المستخدم أعمالاً إلى مكتبته العامة بعد.' : 'No public library items yet.'}</p>`}
            </div>`}
        </div>`;
      document.getElementById('public-profile-overlay').classList.remove('hidden');
      lockBodyScroll();
      if (followAccess.allowed) fetchPublicFollowersFor(uid);
    }

    function closePublicProfile() {
      currentPublicProfileUid = null;
      document.getElementById('public-profile-overlay')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
      if (isSocialHubOpen()) setAppHash(socialHubTab === 'groups' ? '#chat/groups' : '#chat');
      else syncTopLevelHash(currentView);
    }

    async function toggleFollowUser(targetUid, silent = false) {
      const me = getActiveUser();
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لمتابعة الأشخاص.', 'Sign in with a verified account to follow users.')) return;
      if (!targetUid || targetUid === me.uid) return;
      if (!Array.isArray(state.following)) state.following = [];
      let nowFollowing = false;
      if (state.following.includes(targetUid)) {
        state.following = state.following.filter(x => x !== targetUid);
        nowFollowing = false;
      } else {
        state.following.push(targetUid);
        nowFollowing = true;
      }
      saveState();
      await Promise.all([
        syncFollowEdgeCloud(targetUid, nowFollowing),
        syncPublicUserRecord(),
        syncUserCloudProfile()
      ]);
      if (!silent) {
        if (currentPublicProfileUid === targetUid && !document.getElementById('public-profile-overlay')?.classList.contains('hidden')) {
          openPublicProfile(targetUid);
        }
        if (!document.getElementById('social-hub-overlay')?.classList.contains('hidden')) renderSocialHubBody();
        if (currentView === 'profile') renderProfileView();
      }
    }

    // ---- ACCURATE UNREAD MESSAGE COUNTS & READ RECEIPTS ENGINE ----
    function isSocialHubOpen() {
      const el = document.getElementById('social-hub-overlay');
      return Boolean(el && !el.classList.contains('hidden'));
    }

    function getChatUnreadCount(chatId) {
      const me = getActiveUser();
      if (!me || !chatId) return 0;
      const c = (state.chats || {})[chatId];
      if (!c) return 0;
      const peerUid = c.peerUid || (c.participants || []).find(id => id !== me.uid) || '';
      if (isUserBlocked(peerUid)) return 0;
      if (isSocialHubOpen() && activeChatType === 'dm' && activeChatId === chatId) return 0;

      const myLastReadTs = Math.max(
        Number((state.chatLastRead && state.chatLastRead[chatId]) || 0),
        Number((c.lastReadAt && c.lastReadAt[me.uid]) || 0)
      );
      const myLastReadMsgId = (state.chatLastReadMsgId && state.chatLastReadMsgId[chatId]) || (c.lastReadMsgId && c.lastReadMsgId[me.uid]) || '';
      const serverUnread = Number((c.unreadCounts && c.unreadCounts[me.uid]) || 0);

      if (c.lastSenderUid && c.lastSenderUid !== me.uid) {
        if (c.lastMessageId && c.lastMessageId !== myLastReadMsgId) {
          return Math.max(1, serverUnread);
        }
        if (serverUnread > 0 && (!c.lastMessageId || c.lastMessageId !== myLastReadMsgId)) {
          return serverUnread;
        }
        const metaTs = Number(c.lastMessageTs || c.updatedAt || 0);
        if (metaTs > myLastReadTs) return Math.max(1, serverUnread);
      }
      const msgs = Array.isArray(c.messages) ? c.messages : [];
      if (msgs.length) {
        const unreadFromMsgs = msgs.filter(m => m && m.uid && m.uid !== me.uid && m.id !== myLastReadMsgId && Number(m.ts || 0) > myLastReadTs).length;
        if (unreadFromMsgs > 0) return Math.max(unreadFromMsgs, serverUnread);
      }
      return 0;
    }

    function getGroupUnreadCount(grpId) {
      const me = getActiveUser();
      if (!me || !grpId) return 0;
      const g = (state.groups || {})[grpId];
      if (!g || !Array.isArray(g.members) || !g.members.includes(me.uid)) return 0;
      if (isSocialHubOpen() && activeChatType === 'group' && activeChatId === grpId) return 0;
      const myLastReadTs = Number((state.chatLastRead && state.chatLastRead[grpId]) || 0);
      const myLastReadMsgId = (state.chatLastReadMsgId && state.chatLastReadMsgId[grpId]) || '';
      if (g.lastSenderUid && g.lastSenderUid !== me.uid) {
        if (g.lastMessageId && g.lastMessageId !== myLastReadMsgId) return 1;
        if (Number(g.lastMessageTs || 0) > myLastReadTs) return 1;
      }
      const msgs = Array.isArray(g.messages) ? g.messages : [];
      if (msgs.length) {
        return msgs.filter(m => m && m.uid && m.uid !== me.uid && m.id !== myLastReadMsgId && Number(m.ts || 0) > myLastReadTs).length;
      }
      return 0;
    }

    function getTotalDmUnreadCount() {
      return Object.keys(state.chats || {}).reduce((acc, id) => acc + getChatUnreadCount(id), 0);
    }

    function getTotalGroupUnreadCount() {
      return Object.keys(state.groups || {}).reduce((acc, id) => acc + getGroupUnreadCount(id), 0);
    }

    function getTotalUnreadMessagesCount() {
      return getTotalDmUnreadCount() + getTotalGroupUnreadCount();
    }

    async function markRoomAsRead(type, roomId) {
      const me = getActiveUser();
      if (!me || !roomId) return;
      const now = Date.now();
      if (!state.chatLastRead) state.chatLastRead = {};
      if (!state.chatLastReadMsgId) state.chatLastReadMsgId = {};
      const roomObj = type === 'group' ? state.groups[roomId] : state.chats[roomId];
      const latestMsg = roomObj && Array.isArray(roomObj.messages) && roomObj.messages.length ? roomObj.messages[roomObj.messages.length - 1] : null;
      const latestId = (latestMsg && latestMsg.id) || (roomObj && roomObj.lastMessageId) || '';
      const effectiveTs = Math.max(now, Number((latestMsg && latestMsg.ts) || (roomObj && roomObj.lastMessageTs) || 0));

      state.chatLastRead[roomId] = effectiveTs;
      if (latestId) state.chatLastReadMsgId[roomId] = latestId;

      if (type === 'dm' && state.chats[roomId]) {
        const c = state.chats[roomId];
        c.lastReadAt = Object.assign({}, c.lastReadAt, { [me.uid]: effectiveTs });
        if (latestId) c.lastReadMsgId = Object.assign({}, c.lastReadMsgId, { [me.uid]: latestId });
        c.unreadCounts = Object.assign({}, c.unreadCounts, { [me.uid]: 0 });
      }
      saveState();
      renderNavMenus();
      updateSocialHubHeader();
      if (fb.ready && fb.db && fb.fsMod && fb.user && !fb.user.isAnonymous) {
        if (type === 'dm') {
          try {
            const payload = {
              [`lastReadAt.${me.uid}`]: effectiveTs,
              [`unreadCounts.${me.uid}`]: 0
            };
            if (latestId) payload[`lastReadMsgId.${me.uid}`] = latestId;
            await fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'chats', roomId), payload);
          } catch {}
        }
        syncUserCloudProfile();
      }
    }

    // ---- iOS SAFARI VISUAL VIEWPORT KEYBOARD ENGINE ----
    function syncSocialHubViewport() {
      const overlay = document.getElementById('social-hub-overlay');
      if (!overlay || overlay.classList.contains('hidden')) return;
      const vv = window.visualViewport;
      overlay.style.setProperty('--sh-vvt', '0px');
      if (vv && (window.innerHeight - vv.height) > 95) {
        overlay.style.setProperty('--sh-vvh', Math.round(vv.height) + 'px');
        window.scrollTo(0, 0);
      } else {
        overlay.style.setProperty('--sh-vvh', '100dvh');
      }
      const sc = document.getElementById('sh-msgs-scroll');
      if (sc && document.activeElement && document.activeElement.id === 'sh-msg-inp') {
        requestAnimationFrame(() => { sc.scrollTop = sc.scrollHeight; });
      }
    }

    (() => {
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', syncSocialHubViewport);
        window.visualViewport.addEventListener('scroll', syncSocialHubViewport);
      }
      window.addEventListener('resize', syncSocialHubViewport);
    })();

    function openSocialHub(tab = 'dms') {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لاستخدام الشات الخاص والمجموعات والمشاهدة الجماعية.', 'Sign in with a verified account to use DMs, Groups, and Watch Parties.')) return;
      socialHubTab = tab;
      activeChatId = null;
      activeChatType = null;
      activeChatCloudSynced = false;
      activeChatLoadError = '';
      if (activeChatUnsub) { try { activeChatUnsub(); } catch {} activeChatUnsub = null; }
      document.getElementById('ios-floating-dock')?.classList.add('dock-hidden');
      document.getElementById('social-hub-overlay')?.classList.remove('hidden');
      lockBodyScroll();
      syncSocialHubViewport();
      updateSocialHubHeader();
      renderSocialHubBody();
      renderNavMenus();
      setAppHash(tab === 'groups' ? '#chat/groups' : '#chat');
      setDocTitle(state.lang === 'ar' ? 'الشات والمجموعات' : 'Chat & Groups');
    }

    function closeSocialHub() {
      destroyWatchPartyMedia();
      if (activeChatType === 'dm' && activeChatId) clearMyTypingStatus(activeChatId);
      chatReplyTarget = null;
      activeReactionPickerMsgId = null;
      shRoomSearchOpen = false; shRoomSearchQuery = ''; shComposerSpoiler = false; shEmojiTrayOpen = false;
      if (activeChatUnsub) { try { activeChatUnsub(); } catch {} activeChatUnsub = null; }
      if (activeChatType === 'group' && activeChatId && state.groups[activeChatId] && Array.isArray(state.groups[activeChatId].messages) && state.groups[activeChatId].messages.length) {
        setCachedGroupMsgs(activeChatId, state.groups[activeChatId].messages);
      }
      activeChatId = null; activeChatType = null;
      activeChatCloudSynced = false; activeChatLoadError = '';
      const overlay = document.getElementById('social-hub-overlay');
      if (overlay) {
        overlay.classList.add('hidden');
        overlay.style.removeProperty('--sh-vvh');
        overlay.style.removeProperty('--sh-vvt');
      }
      unlockBodyScrollIfNoneOpen();
      renderNavMenus();
      syncTopLevelHash(currentView);
    }

    function setSocialHubTab(tab) {
      socialHubTab = tab;
      if (activeChatType === 'group' && activeChatId && state.groups[activeChatId] && Array.isArray(state.groups[activeChatId].messages) && state.groups[activeChatId].messages.length) {
        setCachedGroupMsgs(activeChatId, state.groups[activeChatId].messages);
      }
      activeChatId = null; activeChatType = null;
      activeChatCloudSynced = false; activeChatLoadError = '';
      if (activeChatUnsub) { try { activeChatUnsub(); } catch {} activeChatUnsub = null; }
      updateSocialHubHeader();
      renderSocialHubBody();
    }

    function exitSocialChatRoom() {
      destroyWatchPartyMedia();
      if (activeChatType === 'dm' && activeChatId) clearMyTypingStatus(activeChatId);
      chatReplyTarget = null;
      activeReactionPickerMsgId = null;
      shRoomSearchOpen = false; shRoomSearchQuery = ''; shComposerSpoiler = false; shEmojiTrayOpen = false;
      if (activeChatUnsub) { try { activeChatUnsub(); } catch {} activeChatUnsub = null; }
      if (activeChatType === 'group' && activeChatId && state.groups[activeChatId] && Array.isArray(state.groups[activeChatId].messages) && state.groups[activeChatId].messages.length) {
        setCachedGroupMsgs(activeChatId, state.groups[activeChatId].messages);
      }
      activeChatId = null; activeChatType = null;
      activeChatCloudSynced = false; activeChatLoadError = '';
      updateSocialHubHeader();
      renderSocialHubBody();
      renderNavMenus();
    }

    function updateSocialHubHeader() {
      const topbar = document.getElementById('sh-main-topbar');
      if (topbar) topbar.classList.toggle('hidden', Boolean(activeChatId));
      const isAr = state.lang === 'ar';
      const isRtlDir = document.documentElement.dir === 'rtl';
      const arrow = isRtlDir ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7';
      const backBtn = document.getElementById('sh-back-btn');
      if (backBtn) backBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${arrow}"/></svg><span>${t('back')}</span>`;
      const titleEl = document.getElementById('sh-title');
      if (titleEl) titleEl.textContent = isAr ? 'الرسائل' : 'Messages';
      const dmUnread = getTotalDmUnreadCount();
      const grpUnread = getTotalGroupUnreadCount();
      const td = document.getElementById('sh-tab-dms');
      const tg = document.getElementById('sh-tab-groups');
      if (td) {
        td.innerHTML = `<span>${isAr ? 'الخاص' : 'DMs'}</span>${dmUnread > 0 ? `<span class="min-w-[16px] h-[16px] px-1 rounded-full ${socialHubTab === 'dms' ? 'bg-white text-black' : 'accent-bg text-white'} text-[9px] font-black font-latin flex items-center justify-center">${dmUnread > 99 ? '99+' : dmUnread}</span>` : ''}`;
        td.className = `px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition ${socialHubTab === 'dms' ? 'accent-bg text-white shadow' : 'text-zinc-400 hover:text-white'}`;
      }
      if (tg) {
        tg.innerHTML = `<span>${isAr ? 'المجموعات' : 'Groups'}</span>${grpUnread > 0 ? `<span class="min-w-[16px] h-[16px] px-1 rounded-full ${socialHubTab === 'groups' ? 'bg-white text-black' : 'accent-bg text-white'} text-[9px] font-black font-latin flex items-center justify-center">${grpUnread > 99 ? '99+' : grpUnread}</span>` : ''}`;
        tg.className = `px-3 py-1.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 transition ${socialHubTab === 'groups' ? 'accent-bg text-white shadow' : 'text-zinc-400 hover:text-white'}`;
      }
    }

    function makeDmChatId(uidA, uidB) {
      return 'dm_' + [uidA, uidB].sort().join('__');
    }

    async function startPrivateChatWith(targetUid) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لبدء محادثة خاصة.', 'Sign in with a verified account to start a private chat.')) return;
      const me = getActiveUser();
      if (!me) return;
      const perm = canStartDmWith(targetUid);
      if (!perm.allowed) {
        const msgs = {
          self: state.lang === 'ar' ? 'لا يمكنك مراسلة نفسك' : 'Cannot message yourself',
          blocked_by_me: state.lang === 'ar' ? 'قمت بحظر هذا المستخدم — ألغِ الحظر أولاً' : 'You blocked this user',
          dm_following_only: state.lang === 'ar' ? '🔒 هذا المستخدم يسمح بالمراسلة فقط للأشخاص الذين يتابعهم' : '🔒 This user only accepts DMs from people they follow',
          dm_mutual_only: state.lang === 'ar' ? '🔒 هذا المستخدم يسمح بالمراسلة بالمتابعة المتبادلة فقط' : '🔒 This user only accepts DMs from mutual followers'
        };
        showToast(msgs[perm.reason] || 'DM restricted', 'danger');
        return;
      }
      const chatId = makeDmChatId(me.uid, targetUid);
      const peer = (state.publicUsers || {})[targetUid] || { uid: targetUid, name: 'User' };
      const participants = [me.uid, targetUid].sort();
      const participantNames = { [me.uid]: me.name, [targetUid]: peer.name };

      // Clear DM search input & dropdown immediately so it doesn't linger
      shDmSearchQuery = '';
      const dmInp = document.getElementById('sh-dm-username-inp');
      if (dmInp) dmInp.value = '';
      const dmSug = document.getElementById('sh-dm-suggestions');
      if (dmSug) { dmSug.classList.add('hidden'); dmSug.innerHTML = ''; }

      const existingChat = state.chats[chatId];
      if (existingChat) {
        // Already exists: open instantly with ZERO network wait and WITHOUT touching updatedAt!
        openSocialHub('dms');
        openChatRoom('dm', chatId);
        return;
      }

      // Brand-new conversation: create locally & ensure parent doc exists in Firestore only if missing
      const now = Date.now();
      state.chats[chatId] = { id: chatId, type: 'dm', participants, participantNames, peerName: peer.name, peerUid: targetUid, messages: [], lastMessageTs: 0, lastReadAt: { [me.uid]: now }, unreadCounts: { [me.uid]: 0 }, updatedAt: now };
      saveState();
      if (fb.ready && fb.db && fb.fsMod && fb.user && !fb.user.isAnonymous) {
        const chatRef = fb.fsMod.doc(fb.db, 'chats', chatId);
        let existed = false;
        try {
          const snap = await fb.fsMod.getDoc(chatRef);
          if (snap.exists()) {
            existed = true;
            const d = snap.data() || {};
            state.chats[chatId] = Object.assign({}, state.chats[chatId], d, { id: chatId, peerUid: targetUid, peerName: peer.name, messages: state.chats[chatId].messages || [] });
            saveState();
          }
        } catch {}
        if (!existed) {
          try {
            await fb.fsMod.setDoc(chatRef, {
              id: chatId, type: 'dm', participants, participantNames, lastMessageTs: 0, updatedAt: now
            });
          } catch (err) {
            logSiteError('Start DM', (err && (err.code || err.message)) || 'Failed to create DM doc');
          }
        }
      }
      openSocialHub('dms');
      openChatRoom('dm', chatId);
    }

    function startDmByUsername() {
      const raw = (document.getElementById('sh-dm-username-inp')?.value || shDmSearchQuery || '').trim();
      const cleanRaw = raw.replace(/^@+/, '').trim();
      const handle = normalizeUsername(raw);
      const qAr = normalizeArabic(cleanRaw);
      if (!cleanRaw && !handle) return;
      const me = getActiveUser();
      const candidates = Object.values(state.publicUsers || {}).filter(u => u && u.uid && (!me || u.uid !== me.uid) && !isUserBlocked(u.uid));
      const found =
        (handle && candidates.find(u => (u.username || '').toLowerCase() === handle)) ||
        (qAr && candidates.find(u => normalizeArabic(u.name || '') === qAr)) ||
        (qAr && candidates.find(u => normalizeArabic(u.name || '').includes(qAr))) ||
        (handle && candidates.find(u => (u.username || '').toLowerCase().includes(handle)));
      if (!found) {
        showToast(state.lang === 'ar' ? `لم يُعثر على حساب مطابق لـ «${cleanRaw}»` : `User "${cleanRaw}" not found`, 'danger');
        return;
      }
      shDmSearchQuery = '';
      startPrivateChatWith(found.uid);
    }

    function onShDmSearchInput(val) {
      shDmSearchQuery = val;
      const box = document.getElementById('sh-dm-suggestions');
      if (!box) return;
      const rawQ = String(val || '').trim().replace(/^@+/, '').trim();
      const qAr = normalizeArabic(rawQ);
      const qHandle = normalizeUsername(val);
      const qLower = rawQ.toLowerCase();
      const me = getActiveUser();
      if (!rawQ && !qHandle) { box.classList.add('hidden'); box.innerHTML = ''; return; }
      const matches = Object.values(state.publicUsers || {})
        .filter(u => {
          if (!u || !u.uid || (me && u.uid === me.uid) || isUserBlocked(u.uid)) return false;
          const handleMatch = qHandle && (u.username || '').toLowerCase().includes(qHandle);
          const nameArMatch = qAr && normalizeArabic(u.name || '').includes(qAr);
          const nameRawMatch = qLower && (u.name || '').toLowerCase().includes(qLower);
          return Boolean(handleMatch || nameArMatch || nameRawMatch);
        })
        .slice(0, 6);
      if (!matches.length) { box.classList.add('hidden'); box.innerHTML = ''; return; }
      box.classList.remove('hidden');
      box.innerHTML = matches.map(u => `
        <button type="button" data-arg="${escapeHTML(u.uid)}" onclick="startPrivateChatWith(this.dataset.arg)" class="w-full px-3 py-2 rounded-xl hover:bg-white/[0.08] flex items-center justify-between gap-2.5 text-start transition">
          <div class="flex items-center gap-2.5 min-w-0">
            ${renderAvatarBadge('w-8 h-8', 'text-xs', u.avatarUrl, u.avatarEmoji, u.avatarBg, (u.name || 'U').charAt(0))}
            <div class="min-w-0">
              <div class="flex items-center gap-1"><span class="text-xs font-extrabold text-white truncate">${escapeHTML(u.name)}</span>${isVerifiedFounderUid(u.uid) ? ownerBadgeHTML() : ''}</div>
              ${u.username ? `<span class="text-[10px] accent-text font-latin font-bold">@${escapeHTML(u.username)}</span>` : ''}
            </div>
          </div>
          <span class="text-[11px] font-bold accent-text shrink-0">${state.lang === 'ar' ? 'مراسلة' : 'Chat'}</span>
        </button>`).join('');
    }

    function toggleShCreateGroup() { shCreateGroupOpen = !shCreateGroupOpen; if (shCreateGroupOpen) shJoinCodeOpen = false; renderSocialHubBody(); }
    function toggleShJoinCode() { shJoinCodeOpen = !shJoinCodeOpen; if (shJoinCodeOpen) shCreateGroupOpen = false; renderSocialHubBody(); }
    function onShGroupSearch(v) { shGroupSearchQuery = v; renderSocialHubBody(); }

    async function createSocialGroup() {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لإنشاء مجموعة أو جلسة مشاهدة جماعية.', 'Sign in with a verified account to create a group.')) return;
      const me = getActiveUser();
      if (!me) return;
      if (!fb.ready || !fb.db || !fb.fsMod || !fb.user || fb.user.isAnonymous) {
        showToast(state.lang === 'ar' ? 'تعذر الاتصال بالسحابة حالياً — تحقق من الإنترنت وحاول مجدداً' : 'Cloud unavailable — check your connection and retry', 'danger');
        return;
      }
      if (Date.now() - lastGroupCreatedAt < 5000) {
        showToast(state.lang === 'ar' ? 'انتظر لحظة قبل إنشاء مجموعة أخرى' : 'Please wait a moment before creating another group', 'danger');
        return;
      }
      const name = (document.getElementById('sh-grp-name')?.value || '').trim().slice(0, 60);
      const desc = (document.getElementById('sh-grp-desc')?.value || '').trim().slice(0, 160);
      const privacy = document.getElementById('sh-grp-privacy')?.value || 'open';
      if (!name) { showToast(state.lang === 'ar' ? 'أدخل اسم المجموعة' : 'Enter a group name', 'danger'); return; }
      lastGroupCreatedAt = Date.now();
      const id = 'grp_' + Date.now();
      const inviteCode = Math.random().toString(36).slice(2, 8).toUpperCase();
      const now = Date.now();
      const cloudGrp = {
        id, name, desc, privacy, inviteCode,
        ownerUid: fb.user.uid, ownerName: me.name,
        members: [fb.user.uid], createdAt: now, updatedAt: now
      };
      try {
        await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'groups', id), cloudGrp);
        if (privacy === 'private') {
          await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'groupInvites', inviteCode), { groupId: id, name, ownerUid: fb.user.uid, createdAt: now });
        }
      } catch (err) {
        lastGroupCreatedAt = 0;
        logSiteError('Create Group', (err && (err.code || err.message)) || 'Failed to create group');
        showToast(state.lang === 'ar' ? 'تعذر إنشاء المجموعة في السحابة — تحقق من الاتصال وحاول مجدداً' : 'Failed to create group in cloud', 'danger');
        return;
      }
      state.groups[id] = Object.assign({}, cloudGrp, { messages: [] });
      state.chatLastRead[id] = now;
      shCreateGroupOpen = false;
      saveState();
      showToast(privacy === 'private'
        ? (state.lang === 'ar' ? `تم إنشاء المجموعة الخاصة! كود الدعوة: ${inviteCode}` : `Private group created! Code: ${inviteCode}`)
        : (state.lang === 'ar' ? 'تم إنشاء المجموعة المفتوحة بنجاح ✨' : 'Open group created ✨'));
      openChatRoom('group', id);
    }

    async function joinGroupById(grpId) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق للانضمام إلى المجموعات.', 'Sign in with a verified account to join groups.')) return;
      const me = getActiveUser();
      if (!me) return;
      if (!fb.ready || !fb.db || !fb.fsMod || !fb.user || fb.user.isAnonymous) {
        showToast(state.lang === 'ar' ? 'تعذر الاتصال بالسحابة حالياً — تحقق من الإنترنت' : 'Cloud unavailable — check your connection', 'danger');
        return;
      }
      const g = state.groups[grpId];
      if (!g) return;
      if (!Array.isArray(g.members)) g.members = [];
      if (!g.members.includes(fb.user.uid)) {
        try {
          await fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'groups', grpId), {
            members: fb.fsMod.arrayUnion(fb.user.uid),
            updatedAt: Date.now()
          });
          g.members.push(fb.user.uid);
          saveState();
        } catch (err) {
          logSiteError('Join Group', (err && (err.code || err.message)) || 'Failed to join group');
          showToast(state.lang === 'ar' ? 'تعذر الانضمام للمجموعة في السحابة — حاول مجدداً' : 'Failed to join group in cloud', 'danger');
          return;
        }
      }
      openChatRoom('group', grpId);
    }

    async function joinPrivateGroupByCode() {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق للانضمام إلى المجموعات الخاصة.', 'Sign in with a verified account to join private groups.')) return;
      const me = getActiveUser();
      if (!me) return;
      if (!fb.ready || !fb.db || !fb.fsMod || !fb.user || fb.user.isAnonymous) {
        showToast(state.lang === 'ar' ? 'تعذر الاتصال بالسحابة حالياً — تحقق من الإنترنت' : 'Cloud unavailable — check your connection', 'danger');
        return;
      }
      const code = (document.getElementById('sh-join-code-inp')?.value || '').trim().toUpperCase();
      if (!code) return;
      try {
        const invSnap = await fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'groupInvites', code));
        if (!invSnap.exists()) {
          showToast(state.lang === 'ar' ? 'كود الدعوة غير صحيح' : 'Invalid invite code', 'danger');
          return;
        }
        const { groupId, name } = invSnap.data();
        const localGrp = state.groups[groupId];
        const alreadyMemberLocally = Boolean(localGrp && Array.isArray(localGrp.members) && localGrp.members.includes(fb.user.uid));
        if (!alreadyMemberLocally) {
          try {
            await fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'groups', groupId), {
              members: fb.fsMod.arrayUnion(fb.user.uid),
              updatedAt: Date.now()
            });
          } catch (joinErr) {
            // If user was already in members, arrayUnion keeps size unchanged -> rule rejects; verify via getDoc
            const checkSnap = await fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'groups', groupId)).catch(() => null);
            const alreadyInCloud = Boolean(checkSnap && checkSnap.exists() && Array.isArray(checkSnap.data()?.members) && checkSnap.data().members.includes(fb.user.uid));
            if (!alreadyInCloud) throw joinErr;
          }
        }
        const grpSnap = await fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'groups', groupId));
        const { messages: _dropLegacy, ...cleanMeta } = grpSnap.exists()
          ? Object.assign({}, grpSnap.data(), { id: groupId })
          : { id: groupId, name: name || 'Private Group', privacy: 'private', inviteCode: code, members: [fb.user.uid] };
        state.groups[groupId] = Object.assign({}, cleanMeta, { messages: [] });
        shJoinCodeOpen = false;
        saveState();
        openChatRoom('group', groupId);
      } catch (err) {
        logSiteError('Join Private Group', (err && (err.code || err.message)) || 'Failed to join via code');
        showToast(state.lang === 'ar' ? 'تعذر الانضمام بكود الدعوة — تأكد من صحة الكود واتصالك' : 'Could not join with invite code', 'danger');
      }
    }

    function openChatRoom(type, roomId) {
      if (activeChatType === 'group' && activeChatId && activeChatId !== roomId && state.groups[activeChatId] && Array.isArray(state.groups[activeChatId].messages) && state.groups[activeChatId].messages.length) {
        setCachedGroupMsgs(activeChatId, state.groups[activeChatId].messages);
      }
      activeChatType = type;
      activeChatId = roomId;
      activeChatCloudSynced = false;
      activeChatLoadError = '';
      if (activeChatUnsub) { try { activeChatUnsub(); } catch {} activeChatUnsub = null; }
      if (type === 'group' && state.groups[roomId]) {
        const cachedMsgs = getCachedGroupMsgs(roomId);
        if (cachedMsgs.length && (!Array.isArray(state.groups[roomId].messages) || !state.groups[roomId].messages.length)) {
          state.groups[roomId].messages = cachedMsgs.slice();
        }
      }
      updateSocialHubHeader();
      markRoomAsRead(type, roomId);

      const isOpenGroup = type === 'group' && state.groups[roomId] && state.groups[roomId].privacy === 'open';
      const canReadCloud = Boolean(fb.ready && fb.db && fb.fsMod && (isAuthenticatedMember() || isOpenGroup));
      if (canReadCloud) {
        try {
          const colRef = fb.fsMod.collection(fb.db, type === 'group' ? 'groups' : 'chats', roomId, 'messages');
          const msgQuery = (typeof fb.fsMod.query === 'function' && typeof fb.fsMod.orderBy === 'function' && typeof fb.fsMod.limit === 'function')
            ? fb.fsMod.query(colRef, fb.fsMod.orderBy('ts', 'desc'), fb.fsMod.limit(100))
            : colRef;
          activeChatUnsub = fb.fsMod.onSnapshot(msgQuery, (snap) => {
            if (activeChatType !== type || activeChatId !== roomId) return;
            const msgs = [];
            snap.forEach(d => msgs.push(Object.assign({}, d.data(), { id: d.id })));
            msgs.sort((a, b) => (a.ts || 0) - (b.ts || 0));
            activeChatCloudSynced = true;
            activeChatLoadError = '';
            if (type === 'group' && state.groups[roomId]) {
              state.groups[roomId].messages = msgs;
              setCachedGroupMsgs(roomId, msgs);
            } else if (type === 'dm' && state.chats[roomId]) {
              state.chats[roomId].messages = msgs;
            }
            if (type === 'dm') scheduleSaveState();
            if (isSocialHubOpen() && activeChatId === roomId) {
              const me = getActiveUser();
              const lastMsg = msgs[msgs.length - 1];
              if (lastMsg && me && lastMsg.uid !== me.uid) markRoomAsRead(type, roomId);
            }
            renderSocialHubBody();
          }, (err) => {
            if (activeChatType !== type || activeChatId !== roomId) return;
            activeChatCloudSynced = true;
            activeChatLoadError = (err && (err.code || err.message)) || 'cloud_error';
            logSiteError(type === 'group' ? 'Group Messages Sync' : 'DM Messages Sync', activeChatLoadError);
            renderSocialHubBody();
          });
        } catch (err) {
          activeChatCloudSynced = true;
          activeChatLoadError = (err && err.message) || 'cloud_error';
        }
      } else {
        activeChatCloudSynced = true;
        if (type === 'group') {
          activeChatLoadError = fb.ready ? 'auth_required' : 'offline';
        }
      }
      renderSocialHubBody();
      syncSocialHubViewport();
    }

    function buildWorkSharePayload(workId) {
      const w = getAllManga().find(x => x.id === workId);
      if (!w) return null;
      return {
        id: w.id,
        titleAr: loc(w.title, 'ar'),
        titleEn: loc(w.title, 'en'),
        format: w.format || 'manga',
        year: w.year || '',
        rating: w.sayroCount ? w.sayroAvg : (w.malScore || ''),
        coverUrl: sanitizeURL(w.coverUrl || '')
      };
    }

    async function sendSocialMessage(e, overridePayload = null) {
      if (e && e.preventDefault) e.preventDefault();
      const inp = document.getElementById('sh-msg-inp');
      const text = stripControlChars(overridePayload ? String(overridePayload.text || '') : (inp ? inp.value : ''), 1500);
      const sharedWork = overridePayload && overridePayload.sharedWork ? overridePayload.sharedWork : null;
      const targetRoomId = (overridePayload && overridePayload.roomId) || activeChatId;
      const targetRoomType = (overridePayload && overridePayload.roomType) || activeChatType;
      if ((!text && !sharedWork) || !targetRoomId) return;
      if (Date.now() - lastMsgSentAt < 350) return;
      if (!sayroCheckRateLimit('chat_msg', 12, 12000)) return;
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لإرسال الرسائل.', 'Sign in with a verified account to send messages.')) return;
      const me = getActiveUser();
      if (!me) return;
      if (!fb.ready || !fb.db || !fb.fsMod || !fb.user || fb.user.isAnonymous) {
        showToast(state.lang === 'ar' ? 'تعذر الاتصال بالسحابة لإرسال الرسالة — تحقق من الإنترنت' : 'Cloud unavailable — cannot send message offline', 'danger');
        return;
      }
      if (targetRoomType === 'group') {
        const gCheck = state.groups[targetRoomId];
        if (!gCheck || !Array.isArray(gCheck.members) || !gCheck.members.includes(fb.user.uid)) {
          showToast(state.lang === 'ar' ? 'انضم إلى المجموعة أولاً لتتمكن من إرسال الرسائل' : 'Join this group first to send messages', 'danger');
          return;
        }
      }
      lastMsgSentAt = Date.now();
      const prof = state.userProfile || {};
      const now = Date.now();
      const msg = {
        id: 'm_' + now + '_' + Math.random().toString(36).slice(2, 6),
        uid: fb.user.uid, author: me.name, username: prof.username || '',
        avatarUrl: sanitizeURL(prof.avatarUrl || ''),
        avatarEmoji: prof.avatarEmoji || '⚡', avatarBg: prof.avatarBg || '#e11d48',
        text, ts: now
      };
      if (sharedWork) msg.sharedWork = sharedWork;
      if (!overridePayload && shComposerSpoiler && text) {
        msg.spoiler = true;
        shComposerSpoiler = false;
        const spBtn = document.getElementById('sh-spoiler-btn');
        if (spBtn) spBtn.className = 'w-9 h-9 rounded-full border flex items-center justify-center shrink-0 active:scale-90 transition bg-[#181b25] hover:bg-white/15 border-white/12 text-zinc-300 hover:text-white';
      }
      const prevReplyTarget = (!overridePayload && chatReplyTarget && chatReplyTarget.roomId === targetRoomId) ? chatReplyTarget : null;
      if (prevReplyTarget) {
        msg.replyTo = {
          id: prevReplyTarget.id,
          author: prevReplyTarget.author,
          text: prevReplyTarget.text
        };
        chatReplyTarget = null;
      }
      if (targetRoomType === 'dm') clearMyTypingStatus(targetRoomId);

      const workLabel = sharedWork
        ? `${sharedWork.format === 'anime' ? '🎬' : '📖'} ${state.lang === 'ar' ? (sharedWork.titleAr || sharedWork.titleEn) : (sharedWork.titleEn || sharedWork.titleAr)}`
        : '';
      const preview = msg.spoiler
        ? (state.lang === 'ar' ? '🙈 رسالة حرق مخفية' : '🙈 Hidden spoiler message')
        : (sharedWork ? (text ? `${workLabel} — ${text}` : workLabel).slice(0, 140) : text.slice(0, 140));

      // Snapshot previous metadata for clean rollback if cloud write fails
      const targetRoomObj = targetRoomType === 'group' ? state.groups[targetRoomId] : state.chats[targetRoomId];
      const prevMeta = targetRoomObj ? {
        lastMessage: targetRoomObj.lastMessage,
        lastMessageId: targetRoomObj.lastMessageId,
        lastSenderUid: targetRoomObj.lastSenderUid,
        lastSenderName: targetRoomObj.lastSenderName,
        lastMessageTs: targetRoomObj.lastMessageTs,
        updatedAt: targetRoomObj.updatedAt
      } : null;

      state.chatLastRead[targetRoomId] = now;
      state.chatLastReadMsgId[targetRoomId] = msg.id;

      if (targetRoomType === 'group' && state.groups[targetRoomId]) {
        const g = state.groups[targetRoomId];
        g.messages = (g.messages || []).concat([msg]);
        g.lastMessage = preview;
        g.lastMessageId = msg.id;
        g.lastSenderUid = fb.user.uid;
        g.lastSenderName = me.name;
        g.lastMessageTs = now;
        g.updatedAt = now;
      } else if (state.chats[targetRoomId]) {
        const ch = state.chats[targetRoomId];
        const peerUid = ch.peerUid || (ch.participants || []).find(id => id !== fb.user.uid) || (targetRoomId.startsWith('dm_') ? targetRoomId.slice(3).split('__').find(id => id !== fb.user.uid) : '') || '';
        const prevPeerUnread = Number((ch.unreadCounts && ch.unreadCounts[peerUid]) || 0);
        ch.messages = (ch.messages || []).concat([msg]);
        ch.lastMessage = preview;
        ch.lastMessageId = msg.id;
        ch.lastSenderUid = fb.user.uid;
        ch.lastSenderName = me.name;
        ch.lastMessageTs = now;
        ch.updatedAt = now;
        ch.lastReadAt = Object.assign({}, ch.lastReadAt, { [fb.user.uid]: now });
        ch.lastReadMsgId = Object.assign({}, ch.lastReadMsgId, { [fb.user.uid]: msg.id });
        ch.unreadCounts = Object.assign({}, ch.unreadCounts, { [fb.user.uid]: 0, ...(peerUid ? { [peerUid]: prevPeerUnread + 1 } : {}) });
      }
      if (inp && !overridePayload) inp.value = '';
      if (targetRoomType === 'dm') saveState();
      if (isSocialHubOpen()) renderSocialHubBody();
      renderNavMenus();

      try {
        const colName = targetRoomType === 'group' ? 'groups' : 'chats';
        // Write message to Firestore first (source of truth!)
        await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, colName, targetRoomId, 'messages', msg.id), msg);

        if (targetRoomType === 'dm' && state.chats[targetRoomId]) {
          const ch = state.chats[targetRoomId];
          const peerUid = ch.peerUid || (ch.participants || []).find(id => id !== fb.user.uid) || (targetRoomId.startsWith('dm_') ? targetRoomId.slice(3).split('__').find(id => id !== fb.user.uid) : '') || '';
          const peerRec = (state.publicUsers || {})[peerUid];
          const incVal = typeof fb.fsMod.increment === 'function' ? fb.fsMod.increment(1) : Number((ch.unreadCounts && ch.unreadCounts[peerUid]) || 1);
          await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'chats', targetRoomId), {
            id: targetRoomId, type: 'dm',
            participants: [fb.user.uid, peerUid].filter(Boolean).sort(),
            participantNames: { [fb.user.uid]: me.name, ...(peerUid ? { [peerUid]: (peerRec && peerRec.name) || ch.peerName || 'User' } : {}) },
            lastMessage: preview,
            lastMessageId: msg.id,
            lastSenderUid: fb.user.uid,
            lastSenderName: me.name,
            lastMessageTs: now,
            lastReadAt: { [fb.user.uid]: now },
            lastReadMsgId: { [fb.user.uid]: msg.id },
            unreadCounts: { [fb.user.uid]: 0, ...(peerUid ? { [peerUid]: incVal } : {}) },
            updatedAt: now
          }, { merge: true });
        } else if (targetRoomType === 'group' && state.groups[targetRoomId]) {
          await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'groups', targetRoomId), {
            lastMessage: preview,
            lastMessageId: msg.id,
            lastSenderUid: fb.user.uid,
            lastSenderName: me.name,
            lastMessageTs: now,
            updatedAt: now
          }, { merge: true });
        }
      } catch (err) {
        // Roll back optimistic local copy if cloud write was rejected
        if (targetRoomObj) {
          targetRoomObj.messages = (targetRoomObj.messages || []).filter(m => m && m.id !== msg.id);
          if (prevMeta) Object.assign(targetRoomObj, prevMeta);
        }
        if (prevReplyTarget) chatReplyTarget = prevReplyTarget;
        if (inp && !overridePayload && !inp.value) inp.value = text;
        if (targetRoomType === 'dm') saveState();
        if (isSocialHubOpen()) renderSocialHubBody();
        renderNavMenus();
        logSiteError('Send Message', (err && (err.code || err.message)) || 'Failed to sync message');
        showToast(state.lang === 'ar' ? 'تعذر إرسال الرسالة إلى السحابة — تحقق من اتصالك وعضويتك بالمجموعة' : 'Failed to send message to cloud — please retry', 'danger');
      }
    }

    // ---- SHARE WORK IN CHAT PICKER & CARD RENDERER ----
    let swPickerQuery = '';
    let swPickerFilter = 'all';
    let swSelectedWorkId = null;
    let swQuickShareMode = false;

    function renderSharedWorkCardHTML(sw, mine) {
      if (!sw || !sw.id) return '';
      const liveWork = getAllManga().find(x => x.id === sw.id);
      const title = liveWork
        ? loc(liveWork.title)
        : (state.lang === 'ar' ? (sw.titleAr || sw.titleEn || '') : (sw.titleEn || sw.titleAr || ''));
      const fmt = (liveWork && liveWork.format) || sw.format || 'manga';
      const year = (liveWork && liveWork.year) || sw.year || '';
      const rating = liveWork ? (liveWork.sayroCount ? liveWork.sayroAvg : liveWork.malScore) : (sw.rating || '');
      const fmtLbl = fmt === 'anime'
        ? (state.lang === 'ar' ? 'أنمي' : 'Anime')
        : (fmt === 'manhwa' ? (state.lang === 'ar' ? 'مانهوا' : 'Manhwa') : (state.lang === 'ar' ? 'مانجا' : 'Manga'));
      const coverHTML = liveWork
        ? renderCoverMedia(liveWork)
        : (sanitizeURL(sw.coverUrl)
          ? `<img src="${safeAttrURL(sw.coverUrl)}" alt="${escapeHTML(title)}" class="w-full h-full object-cover" />`
          : `<div class="w-full h-full bg-[#151722] flex items-center justify-center text-lg">${fmt === 'anime' ? '🎬' : '📖'}</div>`);

      return `
        <button type="button" data-arg="${escapeHTML(sw.id)}" onclick="openSharedWorkFromChat(this.dataset.arg)" class="sh-work-card w-full flex items-stretch gap-3 p-2 text-start mb-1.5">
          <div class="w-16 sm:w-[70px] aspect-[5/7] rounded-xl overflow-hidden shrink-0 border border-white/15 bg-[#151722] shadow-md">
            ${coverHTML}
          </div>
          <div class="min-w-0 flex-1 flex flex-col justify-between py-0.5">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-1">
                <span class="px-1.5 py-0.5 rounded-md text-[9.5px] font-extrabold ${fmt === 'anime' ? 'bg-violet-500/30 text-violet-200' : 'bg-white/15 text-zinc-100'}">${fmtLbl}</span>
                ${rating ? `<span class="px-1.5 py-0.5 rounded-md bg-black/35 text-amber-300 text-[9.5px] font-extrabold font-latin">★ ${escapeHTML(rating)}</span>` : ''}
                ${year ? `<span class="text-[9.5px] ${mine ? 'text-white/75' : 'text-zinc-400'} font-latin">${escapeHTML(year)}</span>` : ''}
              </div>
              <h4 class="text-xs sm:text-[13px] font-extrabold text-white leading-snug line-clamp-2">${escapeHTML(title)}</h4>
            </div>
            <div class="pt-1 flex items-center justify-between gap-2">
              <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg ${mine ? 'bg-white/20 text-white' : 'accent-soft-bg accent-text'} text-[10px] font-extrabold">
                <span>${state.lang === 'ar' ? 'فتح صفحة العمل' : 'Open Work'}</span>
                <span>↗</span>
              </span>
            </div>
          </div>
        </button>`;
    }

    function openSharedWorkFromChat(workId) {
      const m = getAllManga().find(x => x.id === workId);
      if (!m) {
        showToast(state.lang === 'ar' ? 'هذا العمل غير متوفر حالياً في الكتالوج' : 'Work not available right now', 'danger');
        return;
      }
      if (isSocialHubOpen()) {
        detailReturnToChat = { type: activeChatType, id: activeChatId };
        document.getElementById('social-hub-overlay')?.classList.add('hidden');
      }
      openDetailModal(workId);
    }

    function openShareWorkPicker() {
      swPickerQuery = '';
      swPickerFilter = 'all';
      swSelectedWorkId = null;
      swQuickShareMode = false;
      document.getElementById('share-work-modal')?.classList.remove('hidden');
      lockBodyScroll();
      renderShareWorkPicker();
    }

    function openQuickShareToChat(workId) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لمشاركة الأعمال في الشات والمجموعات.', 'Sign in with a verified account to share works in chat.')) return;
      swPickerQuery = '';
      swPickerFilter = 'all';
      swSelectedWorkId = workId;
      swQuickShareMode = true;
      document.getElementById('share-work-modal')?.classList.remove('hidden');
      lockBodyScroll();
      renderShareWorkPicker();
    }

    function closeShareWorkPicker() {
      document.getElementById('share-work-modal')?.classList.add('hidden');
      swSelectedWorkId = null;
      swQuickShareMode = false;
      unlockBodyScrollIfNoneOpen();
    }

    function setShareWorkFilter(f) { swPickerFilter = f; renderShareWorkPicker(); }
    function onShareWorkSearch(val) { swPickerQuery = val; renderShareWorkPickerGrid(); }
    function selectWorkToShare(workId) { swSelectedWorkId = workId; renderShareWorkPicker(); }
    function clearSelectedShareWork() { swSelectedWorkId = null; renderShareWorkPicker(); }

    async function confirmSendSharedWork(overrideRoomType = null, overrideRoomId = null) {
      if (!swSelectedWorkId) return;
      const payloadWork = buildWorkSharePayload(swSelectedWorkId);
      if (!payloadWork) return;
      const note = (document.getElementById('sw-note-inp')?.value || '').trim().slice(0, 1000);
      const rType = overrideRoomType || activeChatType;
      const rId = overrideRoomId || activeChatId;
      if (!rId) return;
      closeShareWorkPicker();
      await sendSocialMessage(null, { text: note, sharedWork: payloadWork, roomType: rType, roomId: rId });
      showToast(state.lang === 'ar' ? 'تم إرسال العمل في المحادثة ✨' : 'Work shared in chat ✨');
    }

    function renderShareWorkPickerGrid() {
      const grid = document.getElementById('sw-picker-grid');
      if (!grid) return;
      const isAr = state.lang === 'ar';
      let items = getAllManga();
      if (swPickerFilter === 'library') items = items.filter(m => Boolean(state.library[m.id]));
      else if (swPickerFilter !== 'all') items = items.filter(m => m.format === swPickerFilter);
      if (swPickerQuery.trim()) items = items.filter(m => smartMatches(m, swPickerQuery));
      items = items.slice(0, 40);

      if (!items.length) {
        grid.innerHTML = `<div class="col-span-full py-10 text-center text-xs text-zinc-400">${t('noResults')}</div>`;
        return;
      }
      grid.innerHTML = items.map(m => {
        const badge = m.sayroCount ? `★ ${m.sayroAvg}` : `★ ${m.malScore}`;
        const fmtLbl = m.format === 'anime' ? (isAr ? 'أنمي' : 'Anime') : (m.format === 'manhwa' ? (isAr ? 'مانهوا' : 'Manhwa') : (isAr ? 'مانجا' : 'Manga'));
        return `
          <button type="button" data-arg="${escapeHTML(m.id)}" onclick="selectWorkToShare(this.dataset.arg)" class="group text-start rounded-xl overflow-hidden bg-[#0e1017] hover:bg-[#181b25] border border-white/[0.08] hover:border-white/25 transition active:scale-95 flex flex-col">
            <div class="relative aspect-[5/7] overflow-hidden bg-[#151722] w-full">
              ${renderCoverMedia(m)}
              <span class="absolute top-1.5 start-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-extrabold text-amber-400 font-latin">${escapeHTML(badge)}</span>
              <span class="absolute bottom-1.5 end-1.5 px-1.5 py-0.5 rounded text-[9px] font-bold ${m.format === 'anime' ? 'bg-violet-600/90 text-white' : 'bg-black/80 text-zinc-200'}">${fmtLbl}</span>
            </div>
            <div class="p-2">
              <p class="text-[11px] font-extrabold text-white truncate">${escapeHTML(loc(m.title))}</p>
              <p class="text-[9.5px] text-zinc-500 font-latin">${escapeHTML(m.year || '')}</p>
            </div>
          </button>`;
      }).join('');
    }

    function renderShareWorkPicker() {
      const isAr = state.lang === 'ar';
      const titleEl = document.getElementById('sw-modal-title');
      const subEl = document.getElementById('sw-modal-sub');
      const bodyEl = document.getElementById('sw-modal-body');
      if (!bodyEl) return;

      if (swSelectedWorkId) {
        const w = getAllManga().find(x => x.id === swSelectedWorkId);
        if (!w) { swSelectedWorkId = null; renderShareWorkPicker(); return; }
        const fmtLbl = w.format === 'anime' ? (isAr ? 'أنمي' : 'Anime') : (w.format === 'manhwa' ? (isAr ? 'مانهوا' : 'Manhwa') : (isAr ? 'مانجا' : 'Manga'));

        if (swQuickShareMode) {
          const me = getActiveUser();
          const dms = Object.values(state.chats || {}).filter(c => !isUserBlocked(c.peerUid)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          const grps = Object.values(state.groups || {}).filter(g => g && me && (g.members || []).includes(me.uid)).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
          if (titleEl) titleEl.textContent = isAr ? 'مشاركة العمل في محادثة' : 'Share Work to Chat';
          if (subEl) subEl.textContent = loc(w.title);
          bodyEl.innerHTML = `
            <div class="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4">
              <div class="p-3 rounded-2xl bg-[#0e1017] border border-white/10 flex items-center gap-3">
                <div class="w-14 aspect-[5/7] rounded-xl overflow-hidden shrink-0 border border-white/15">${renderCoverMedia(w)}</div>
                <div class="min-w-0 flex-1 space-y-1">
                  <span class="px-2 py-0.5 rounded-md accent-soft-bg accent-text text-[10px] font-extrabold">${fmtLbl} • ★ ${w.sayroCount ? w.sayroAvg : w.malScore}</span>
                  <h4 class="text-sm font-extrabold text-white truncate">${escapeHTML(loc(w.title))}</h4>
                  <p class="text-[11px] text-zinc-400 truncate">${escapeHTML(loc(w.author))}</p>
                </div>
              </div>
              <textarea id="sw-note-inp" rows="2" maxlength="1000" placeholder="${isAr ? 'أضف كلامك أو توصيتك عن العمل (اختياري)...' : 'Add a note about this work (optional)...'}" class="w-full bg-[#0a0b0f] border border-white/15 focus:border-white/35 rounded-2xl p-3 text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none"></textarea>
              <div class="space-y-2">
                <p class="text-[11px] font-bold text-zinc-400">${isAr ? 'اختر المحادثة أو المجموعة للإرسال الفوري:' : 'Tap a chat or group to send immediately:'}</p>
                ${dms.map(c => {
                  const pUid = c.peerUid || (c.participants || []).find(id => !me || id !== me.uid) || '';
                  const pRec = (state.publicUsers || {})[pUid];
                  const pName = (pRec && pRec.name) || c.peerName || 'DM';
                  return `<button type="button" data-room-id="${escapeHTML(c.id)}" onclick="confirmSendSharedWork('dm', this.dataset.roomId)" class="w-full p-2.5 rounded-xl bg-[#0e1017] hover:bg-[#181b25] border border-white/[0.08] flex items-center justify-between gap-2.5 active:scale-[0.98] transition">
                    <div class="flex items-center gap-2.5 min-w-0">
                      ${renderAvatarBadge('w-9 h-9', 'text-xs', pRec?.avatarUrl, pRec?.avatarEmoji, pRec?.avatarBg, pName.charAt(0))}
                      <span class="text-xs font-extrabold text-white truncate">${escapeHTML(pName)}</span>
                    </div>
                    <span class="px-3 py-1 rounded-lg accent-bg text-white text-[11px] font-extrabold shrink-0">${isAr ? 'إرسال' : 'Send'}</span>
                  </button>`;
                }).join('')}
                ${grps.map(g => `
                  <button type="button" data-room-id="${escapeHTML(g.id)}" onclick="confirmSendSharedWork('group', this.dataset.roomId)" class="w-full p-2.5 rounded-xl bg-[#0e1017] hover:bg-[#181b25] border border-white/[0.08] flex items-center justify-between gap-2.5 active:scale-[0.98] transition">
                    <div class="flex items-center gap-2.5 min-w-0">
                      <span class="w-9 h-9 rounded-xl accent-soft-bg border border-white/10 flex items-center justify-center text-sm shrink-0">${g.privacy === 'private' ? '🔒' : '🌐'}</span>
                      <span class="text-xs font-extrabold text-white truncate">${escapeHTML(g.name)}</span>
                    </div>
                    <span class="px-3 py-1 rounded-lg accent-bg text-white text-[11px] font-extrabold shrink-0">${isAr ? 'إرسال' : 'Send'}</span>
                  </button>`).join('')}
                ${(!dms.length && !grps.length) ? `<p class="text-xs text-zinc-500 text-center py-4">${isAr ? 'لا توجد محادثات أو مجموعات بعد — ابدأ محادثة من تبويب الشات أولاً.' : 'No chats or groups yet — start one in Chat first.'}</p>` : ''}
              </div>
            </div>`;
          return;
        }

        if (titleEl) titleEl.textContent = isAr ? 'إرسال العمل في المحادثة' : 'Send Work in Chat';
        if (subEl) subEl.textContent = isAr ? 'أضف تعليقك إن رغبت ثم اضغط إرسال' : 'Add an optional note and hit Send';
        bodyEl.innerHTML = `
          <div class="flex-1 overflow-y-auto overscroll-contain p-4 space-y-4">
            <div class="p-3.5 rounded-2xl bg-[#0e1017] border border-white/15 flex items-center gap-3.5 shadow-lg">
              <div class="w-16 sm:w-20 aspect-[5/7] rounded-xl overflow-hidden shrink-0 border border-white/15 shadow-md">${renderCoverMedia(w)}</div>
              <div class="min-w-0 flex-1 space-y-1.5">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="px-2 py-0.5 rounded-md ${w.format === 'anime' ? 'bg-violet-500/25 text-violet-200' : 'bg-white/10 text-zinc-200'} text-[10px] font-extrabold">${fmtLbl}</span>
                  <span class="px-2 py-0.5 rounded-md bg-white/[0.07] text-amber-400 text-[10px] font-extrabold font-latin">★ ${w.sayroCount ? w.sayroAvg : w.malScore}</span>
                  <span class="text-[10px] text-zinc-400 font-latin">${w.year || ''}</span>
                </div>
                <h4 class="text-sm sm:text-base font-extrabold text-white leading-snug">${escapeHTML(loc(w.title))}</h4>
                <button type="button" onclick="clearSelectedShareWork()" class="text-[11px] font-bold accent-text hover:underline">${isAr ? '↺ اختيار عمل آخر' : '↺ Pick another work'}</button>
              </div>
            </div>

            <div class="space-y-1.5">
              <label class="text-[11px] font-bold text-zinc-400 block">${isAr ? 'رسالتك مع العمل (اختياري):' : 'Your note (optional):'}</label>
              <textarea id="sw-note-inp" rows="3" maxlength="1000" placeholder="${isAr ? 'مثال: شوف هذا العمل رهيب جداً، أنصحك تبدأ فيه اليوم...' : 'e.g. You have to check this one out!'}" class="w-full bg-[#0a0b0f] border border-white/15 focus:border-white/35 rounded-2xl p-3.5 text-sm text-white placeholder-zinc-500 focus:outline-none"></textarea>
            </div>

            <div class="grid grid-cols-2 gap-2.5 pt-1">
              <button type="button" onclick="clearSelectedShareWork()" class="py-3 rounded-2xl bg-[#181b25] hover:bg-white/15 border border-white/10 text-zinc-200 text-xs sm:text-sm font-bold active:scale-95">${isAr ? 'تغيير العمل' : 'Change'}</button>
              <button type="button" onclick="confirmSendSharedWork()" class="py-3 rounded-2xl accent-bg text-white text-xs sm:text-sm font-extrabold shadow-lg active:scale-95 flex items-center justify-center gap-1.5"><span>✨</span><span>${isAr ? 'إرسال العمل' : 'Send Work'}</span></button>
            </div>
          </div>`;
        setTimeout(() => document.getElementById('sw-note-inp')?.focus(), 50);
        return;
      }

      if (titleEl) titleEl.textContent = isAr ? 'مشاركة عمل من سايرو' : 'Share a SAYRØ Work';
      if (subEl) subEl.textContent = isAr ? 'اختر أنمي أو مانجا أو مانهوا لإرساله كبطاقة تفاعلية' : 'Pick an anime, manga, or manhwa to share as an interactive card';
      bodyEl.innerHTML = `
        <div class="p-3.5 border-b border-white/[0.08] space-y-2.5 shrink-0 bg-[#0b0d14]">
          <div class="flex items-center gap-2 bg-[#12141c] border border-white/10 focus-within:border-white/30 rounded-xl px-3 py-2">
            <svg class="w-4 h-4 text-zinc-400 shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path stroke-linecap="round" d="M20 20l-3.5-3.5"/></svg>
            <input id="sw-search-inp" type="text" value="${escapeHTML(swPickerQuery)}" oninput="onShareWorkSearch(this.value)" placeholder="${isAr ? 'ابحث باسم العمل (عربي أو إنجليزي)...' : 'Search works...'}" class="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none" />
          </div>
          <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            ${[
              ['all', isAr ? 'الكل' : 'All'],
              ['anime', isAr ? 'أنمي' : 'Anime'],
              ['manga', isAr ? 'مانجا' : 'Manga'],
              ['manhwa', isAr ? 'مانهوا' : 'Manhwa'],
              ['library', isAr ? 'مكتبتي' : 'Library']
            ].map(([k, lbl]) => `
              <button type="button" onclick="setShareWorkFilter('${k}')" class="px-3 py-1 rounded-xl text-[11px] font-extrabold shrink-0 transition ${swPickerFilter === k ? 'accent-bg text-white shadow' : 'bg-[#12141c] border border-white/10 text-zinc-400 hover:text-white'}">${lbl}</button>`).join('')}
          </div>
        </div>
        <div id="sw-picker-grid" class="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 grid grid-cols-3 sm:grid-cols-4 gap-2.5"></div>`;
      renderShareWorkPickerGrid();
      setTimeout(() => document.getElementById('sw-search-inp')?.focus(), 50);
    }


    let shRoomSearchOpen = false;
    let shRoomSearchQuery = '';
    let shComposerSpoiler = false;
    let shEmojiTrayOpen = false;
    let shDmFilter = 'all';

    const SH_QUICK_CHIPS = [
      '🔥', '😂', '😱', '❤️', '💀', '👀', '👏', '⚡', '🫡', '🤯',
      '🔥 نار!', '🎬 يلا سهرة؟', '📖 فصل أسطوري', '😱 لا تحرق!'
    ];

    function toggleShRoomSearch() {
      shRoomSearchOpen = !shRoomSearchOpen;
      if (!shRoomSearchOpen) shRoomSearchQuery = '';
      renderSocialHubBody();
      if (shRoomSearchOpen) setTimeout(() => document.getElementById('sh-room-search-inp')?.focus(), 40);
    }

    function onShRoomSearch(val) {
      shRoomSearchQuery = val || '';
      renderSocialHubBody();
      const inp = document.getElementById('sh-room-search-inp');
      if (inp) { inp.focus(); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch {} }
    }

    function toggleShComposerSpoiler() {
      sayroHaptic(8);
      shComposerSpoiler = !shComposerSpoiler;
      const btn = document.getElementById('sh-spoiler-btn');
      if (btn) {
        btn.className = `w-9 h-9 rounded-full border flex items-center justify-center shrink-0 active:scale-90 transition ${shComposerSpoiler ? 'bg-amber-500 border-transparent text-zinc-950 shadow-lg' : 'bg-[#181b25] hover:bg-white/15 border-white/12 text-zinc-300 hover:text-white'}`;
      }
      if (shComposerSpoiler) {
        showToast(state.lang === 'ar' ? '🙈 وضع الحرق مفعّل — ستصل رسالتك مموّهة لحماية أصدقائك' : '🙈 Spoiler mode ON — your next message will be blurred', undefined, 2800);
      }
    }

    function toggleShEmojiTray() {
      sayroHaptic(6);
      shEmojiTrayOpen = !shEmojiTrayOpen;
      const tray = document.getElementById('sh-emoji-tray');
      if (tray) tray.classList.toggle('hidden', !shEmojiTrayOpen);
      const btn = document.getElementById('sh-emoji-btn');
      if (btn) btn.classList.toggle('accent-border', shEmojiTrayOpen);
    }

    function insertShQuickChip(chip) {
      sayroHaptic(6);
      const inp = document.getElementById('sh-msg-inp');
      if (!inp) return;
      const cur = inp.value || '';
      inp.value = cur ? (cur + (cur.endsWith(' ') ? '' : ' ') + chip) : chip;
      inp.focus();
      handleChatTypingInput();
    }

    function setShDmFilter(f) {
      shDmFilter = f === 'unread' ? 'unread' : 'all';
      renderSocialHubBody();
    }

    function handleShMsgsScroll() {
      const sc = document.getElementById('sh-msgs-scroll');
      const btn = document.getElementById('sh-jump-bottom-btn');
      if (!sc || !btn) return;
      const distFromBottom = sc.scrollHeight - sc.scrollTop - sc.clientHeight;
      btn.classList.toggle('is-visible', distFromBottom > 180);
    }

    function scrollShToBottom() {
      const sc = document.getElementById('sh-msgs-scroll');
      if (sc) sc.scrollTo({ top: sc.scrollHeight, behavior: 'smooth' });
    }

    function formatChatDayDivider(ts) {
      const d = new Date(Number(ts || Date.now()));
      const now = new Date();
      const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
      const startMsg = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
      const diffDays = Math.round((startToday - startMsg) / 86400000);
      const isAr = state.lang === 'ar';
      if (diffDays === 0) return isAr ? 'اليوم' : 'Today';
      if (diffDays === 1) return isAr ? 'أمس' : 'Yesterday';
      try {
        return d.toLocaleDateString(isAr ? 'ar-SA' : 'en-US', { month: 'short', day: 'numeric', year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined });
      } catch {
        return d.toISOString().slice(0, 10);
      }
    }

    function renderSocialHubBody() {
      const body = document.getElementById('social-hub-body');
      if (!body) return;
      const me = getActiveUser();
      const isAr = state.lang === 'ar';
      const isRtlDir = document.documentElement.dir === 'rtl';
      const backArrow = isRtlDir ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7';

      // ===================== ACTIVE CHAT ROOM (FULL HEIGHT, ZERO GAP, iOS KEYBOARD READY) =====================
      if (activeChatId) {
        const room = activeChatType === 'group' ? state.groups[activeChatId] : state.chats[activeChatId];
        if (!room) { activeChatId = null; updateSocialHubHeader(); renderSocialHubBody(); return; }
        const msgs = (Array.isArray(room.messages) ? room.messages : []).filter(m => !isUserBlocked(m.uid));
        const peerUid = activeChatType === 'dm' ? (room.peerUid || (room.participants || []).find(uid => !me || uid !== me.uid) || '') : '';
        const peerRec = peerUid ? (state.publicUsers || {})[peerUid] : null;
        const roomTitle = activeChatType === 'group' ? room.name : ((peerRec && peerRec.name) || room.peerName || 'DM');
        const peerHandle = peerRec && peerRec.username ? '@' + peerRec.username : '';
        const peerReadTs = (activeChatType === 'dm' && peerUid && room.lastReadAt) ? Number(room.lastReadAt[peerUid] || 0) : 0;
        const lastMyMsgId = [...msgs].reverse().find(m => me && m.uid === me.uid)?.id || '';
        const notFollowingPeer = Boolean(activeChatType === 'dm' && peerUid && me && peerUid !== me.uid && !(state.following || []).includes(peerUid));

        // Preserve input value, focus & scroll state during live snapshot updates
        const prevInp = document.getElementById('sh-msg-inp');
        const prevVal = prevInp ? prevInp.value : '';
        const wasFocused = Boolean(prevInp && document.activeElement === prevInp);
        const prevScrollEl = document.getElementById('sh-msgs-scroll');
        const wasNearBottom = !prevScrollEl || (prevScrollEl.scrollHeight - prevScrollEl.scrollTop - prevScrollEl.clientHeight) < 120;
        const savedScrollTop = prevScrollEl ? prevScrollEl.scrollTop : 0;

        // Peer typing status in DMs (active if updated within last 6.5s)
        const peerTypingTs = (activeChatType === 'dm' && peerUid && room.typing) ? Number(room.typing[peerUid] || 0) : 0;
        const isPeerTyping = Boolean(peerTypingTs && (Date.now() - peerTypingTs) < 6500);
        const hasActiveWp = Boolean(activeChatType === 'group' && room.watchParty && room.watchParty.active);
        const hasActiveRa = Boolean(activeChatType === 'group' && !hasActiveWp && room.readAlong && room.readAlong.active);
        const hasActivePoll = Boolean(activeChatType === 'group' && room.activePoll && room.activePoll.active);
        const replyBanner = (chatReplyTarget && chatReplyTarget.roomId === activeChatId) ? chatReplyTarget : null;

        // Preserve Watch Party OR Read-Along shell so chat/poll updates NEVER reload media!
        const existingWpMount = document.getElementById('wp-theater-shell');
        const existingWpKey = existingWpMount ? existingWpMount.dataset.wpKey : '';
        const nextWpKey = hasActiveWp ? `${activeChatId}:${room.watchParty.animeId}:${room.watchParty.episodeId}:${room.watchParty.serverIdx || 0}:${room.watchParty.qualityIdx || 0}:${room.watchParty.streamUrl || ''}` : '';
        const keepWpAlive = Boolean(hasActiveWp && existingWpMount && existingWpKey === nextWpKey);

        const existingRaMount = document.getElementById('ra-theater-shell');
        const existingRaKey = existingRaMount ? existingRaMount.dataset.raKey : '';
        const nextRaKey = hasActiveRa ? `${activeChatId}:${room.readAlong.mangaId}:${room.readAlong.chapterId}` : '';
        const keepRaAlive = Boolean(hasActiveRa && existingRaMount && existingRaKey === nextRaKey);

        const qRoomSearch = normalizeArabic((shRoomSearchQuery || '').trim());
        const displayMsgs = qRoomSearch
          ? msgs.filter(m => normalizeArabic(`${m.text || ''} ${m.author || ''}`).includes(qRoomSearch))
          : msgs;
        let _lastDayKey = '';
        const renderMessagesMarkup = () => displayMsgs.length ? displayMsgs.map((m, idx) => {
          const mine = Boolean(me && m.uid === me.uid);
          const prevM = idx > 0 ? displayMsgs[idx - 1] : null;
          const nextM = idx < displayMsgs.length - 1 ? displayMsgs[idx + 1] : null;
          const dObj = new Date(Number(m.ts || Date.now()));
          const dayKey = `${dObj.getFullYear()}-${dObj.getMonth()}-${dObj.getDate()}`;
          const showDayDivider = dayKey !== _lastDayKey;
          _lastDayKey = dayKey;
          const groupedWithPrev = Boolean(!showDayDivider && prevM && prevM.uid === m.uid && Math.abs(Number(m.ts || 0) - Number(prevM.ts || 0)) < 240000);
          const groupedWithNext = Boolean(nextM && nextM.uid === m.uid && Math.abs(Number(nextM.ts || 0) - Number(m.ts || 0)) < 240000);

          const senderRec = (state.publicUsers || {})[m.uid];
          const sName = (senderRec && senderRec.name) || m.author || 'User';
          const sAvatarUrl = (senderRec && senderRec.avatarUrl) || m.avatarUrl;
          const sEmoji = (senderRec && senderRec.avatarEmoji) || m.avatarEmoji;
          const sBg = (senderRec && senderRec.avatarBg) || m.avatarBg;
          const sOwner = isVerifiedFounderUid(m.uid);
          const peerReadMsgId = (activeChatType === 'dm' && peerUid && room.lastReadMsgId) ? room.lastReadMsgId[peerUid] : '';
          const peerUnreadForPeer = (activeChatType === 'dm' && peerUid && room.unreadCounts) ? Number(room.unreadCounts[peerUid] || 0) : -1;
          const isSeen = activeChatType === 'dm' && mine && (peerReadTs >= Number(m.ts || 0) || (peerReadMsgId && peerReadMsgId === m.id) || (peerUnreadForPeer === 0 && peerReadTs > 0));
          const isLastMine = mine && m.id === lastMyMsgId;
          const reactions = (m.reactions && typeof m.reactions === 'object') ? Object.entries(m.reactions).filter(([, arr]) => Array.isArray(arr) && arr.length > 0) : [];
          const pickerOpen = activeReactionPickerMsgId === m.id;
          return `
            ${showDayDivider ? `<div class="flex justify-center py-2"><span class="sh-date-pill">${escapeHTML(formatChatDayDivider(m.ts))}</span></div>` : ''}
            <div id="sh-msg-${escapeHTML(m.id)}" class="sh-msg-row flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'} ${groupedWithPrev ? '!mt-1' : 'mt-2.5'} group">
              ${!mine ? (!groupedWithNext ? `
                <button type="button" data-arg="${escapeHTML(m.uid)}" onclick="openPublicProfile(this.dataset.arg)" class="shrink-0 mb-0.5 active:scale-90 transition ${sOwner ? 'owner-avatar-ring rounded-full' : ''}">
                  ${renderAvatarBadge('w-7 h-7', 'text-[10px]', sAvatarUrl, sEmoji, sBg, sName.charAt(0))}
                </button>` : '<span class="w-7 shrink-0"></span>') : ''}
              <div class="max-w-[82%] sm:max-w-[72%] space-y-1">
                ${!mine && !groupedWithPrev ? `
                  <button type="button" data-arg="${escapeHTML(m.uid)}" onclick="openPublicProfile(this.dataset.arg)" class="flex items-center gap-1.5 px-1 text-[10px] text-zinc-400 hover:text-white transition">
                    <span class="font-extrabold">${escapeHTML(sName)}</span>
                    ${sOwner ? ownerBadgeHTML() : ''}
                  </button>` : ''}

                ${pickerOpen ? `
                  <div class="flex items-center ${mine ? 'justify-end' : 'justify-start'} animate-modal-in">
                    <div class="inline-flex items-center gap-1 px-2 py-1 rounded-full glass-sheet shadow-2xl border-white/20">
                      ${CHAT_REACTION_EMOJIS.map(em => `<button type="button" data-msg-id="${escapeHTML(m.id)}" data-emoji="${escapeHTML(em)}" onclick="sayroHaptic(6);toggleMessageReaction(this.dataset.msgId, this.dataset.emoji)" class="w-8 h-8 rounded-full hover:bg-white/15 active:scale-125 text-base flex items-center justify-center transition">${em}</button>`).join('')}
                      <span class="w-px h-4 bg-white/15 mx-0.5"></span>
                      <button type="button" data-arg="${escapeHTML(m.id)}" onclick="setChatReplyTarget(this.dataset.arg)" class="px-2 py-1 rounded-full hover:bg-white/15 text-[11px] font-extrabold text-zinc-200">↩ ${isAr ? 'رد' : 'Reply'}</button>
                    </div>
                  </div>` : ''}

                <div class="flex items-center gap-1.5 ${mine ? 'flex-row-reverse' : 'flex-row'}">
                  <div data-msg-id="${escapeHTML(m.id)}" ontouchstart="onChatBubbleTouchStart(this.dataset.msgId, event)" ontouchend="onChatBubbleTouchEnd(this.dataset.msgId, event)" ontouchmove="onChatBubbleTouchMove()" class="px-3.5 py-2.5 ${mine ? 'sh-bubble-mine' : 'sh-bubble-other'} min-w-[78px]">
                    ${m.replyTo ? `
                      <button type="button" data-arg="${escapeHTML(m.replyTo.id || '')}" onclick="scrollToChatMessage(this.dataset.arg)" class="w-full text-start mb-1.5 px-2.5 py-1.5 rounded-xl border-s-2 ${mine ? 'bg-black/25 border-white/75 text-white/90' : 'bg-white/[0.05] accent-border text-zinc-300'} text-[11px] block">
                        <span class="font-extrabold block truncate text-[10px] opacity-90">${escapeHTML(m.replyTo.author || '')}</span>
                        <span class="block truncate opacity-80">${escapeHTML(m.replyTo.text || '')}</span>
                      </button>` : ''}
                    ${m.sharedWork ? renderSharedWorkCardHTML(m.sharedWork, mine) : ''}
                    ${m.text ? (m.spoiler ? `
                      <div onclick="this.querySelector('.sh-spoiler-msg')?.classList.toggle('revealed');this.querySelector('.sh-sp-hint')?.classList.toggle('hidden')" class="cursor-pointer space-y-1">
                        <span class="sh-sp-hint inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/30 text-[10px] font-extrabold text-amber-200">🙈 ${isAr ? 'رسالة حرق — اضغط للكشف' : 'Spoiler — Tap to reveal'}</span>
                        <p class="sh-spoiler-msg text-[13px] sm:text-sm leading-relaxed break-words whitespace-pre-wrap px-0.5">${escapeHTML(m.text)}</p>
                      </div>` : `<p class="text-[13px] sm:text-sm leading-relaxed break-words whitespace-pre-wrap px-0.5">${escapeHTML(m.text)}</p>`) : ''}
                    <div class="flex items-center justify-end gap-1.5 mt-1 text-[10px] ${mine ? 'text-white/75' : 'text-zinc-500'}">
                      <span>${timeAgo(m.ts)}</span>
                      ${mine && activeChatType === 'dm' ? `
                        <span class="font-bold inline-flex items-center gap-0.5 ${isSeen ? 'text-sky-200' : 'text-white/65'}" title="${isSeen ? (isAr ? 'شوهدت' : 'Seen') : (isAr ? 'تم الإرسال' : 'Sent')}">
                          ${isSeen ? '✓✓' : '✓'}${isLastMine ? `<span class="ms-0.5">${isSeen ? (isAr ? 'شوهدت' : 'Seen') : (isAr ? 'أُرسلت' : 'Sent')}</span>` : ''}
                        </span>` : ''}
                    </div>
                  </div>
                  <div class="flex flex-col gap-1 opacity-75 sm:opacity-0 sm:group-hover:opacity-100 transition shrink-0">
                    <button type="button" data-arg="${escapeHTML(m.id)}" onclick="toggleReactionPicker(this.dataset.arg)" title="${isAr ? 'تفاعل' : 'React'}" class="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/[0.08] text-zinc-400 hover:text-white flex items-center justify-center active:scale-90 transition">
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path stroke-linecap="round" d="M8.5 14.5s1.3 2 3.5 2 3.5-2 3.5-2"/><circle cx="9" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="10" r="1" fill="currentColor" stroke="none"/></svg>
                    </button>
                    <button type="button" data-arg="${escapeHTML(m.id)}" onclick="setChatReplyTarget(this.dataset.arg)" title="${isAr ? 'رد' : 'Reply'}" class="w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/[0.08] text-zinc-400 hover:text-white flex items-center justify-center active:scale-90 transition">
                      <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.1" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 14L4 9l5-5"/><path stroke-linecap="round" stroke-linejoin="round" d="M4 9h10.5a5.5 5.5 0 015.5 5.5v1.5"/></svg>
                    </button>
                  </div>
                </div>

                ${reactions.length ? `
                  <div class="flex flex-wrap items-center gap-1 px-1 ${mine ? 'justify-end' : 'justify-start'}">
                    ${reactions.map(([em, uids]) => {
                      const iReacted = Boolean(me && uids.includes(me.uid));
                      return `<button type="button" data-msg-id="${escapeHTML(m.id)}" data-emoji="${escapeHTML(em)}" onclick="toggleMessageReaction(this.dataset.msgId, this.dataset.emoji)" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border active:scale-90 transition ${iReacted ? 'accent-soft-bg accent-border text-white' : 'bg-[#141722] border-white/10 text-zinc-300'}"><span>${em}</span><span class="font-latin text-[10px]">${uids.length}</span></button>`;
                    }).join('')}
                  </div>` : ''}
              </div>
            </div>`;
        }).join('') + (isPeerTyping ? `
          <div class="flex items-end gap-2 justify-start animate-modal-in">
            <div class="px-3.5 py-2.5 sh-bubble-other inline-flex items-center gap-1.5">
              <span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span>
            </div>
          </div>` : '') : (activeChatType === 'group' && !activeChatCloudSynced ? `
          <div class="h-full flex flex-col items-center justify-center text-center py-12 space-y-3 opacity-85">
            <div class="w-8 h-8 rounded-full border-2 border-white/20 border-t-white animate-spin"></div>
            <p class="text-xs font-bold text-zinc-300">${isAr ? 'جاري تحميل رسائل المجموعة من السحابة...' : 'Syncing group messages from cloud...'}</p>
          </div>` : (activeChatType === 'group' && activeChatLoadError ? `
          <div class="h-full flex flex-col items-center justify-center text-center py-12 space-y-3">
            <div class="w-14 h-14 rounded-3xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-2xl">☁️</div>
            <p class="text-sm font-extrabold text-white">${isAr ? 'تعذر جلب رسائل المجموعة من السحابة' : 'Could not load group messages from cloud'}</p>
            <button type="button" data-rid="${escapeHTML(activeChatId)}" onclick="openChatRoom('group', this.dataset.rid)" class="px-4 py-2 rounded-xl accent-bg text-white text-xs font-extrabold active:scale-95">${isAr ? 'إعادة المحاولة' : 'Retry'}</button>
          </div>` : `
          <div class="h-full flex flex-col items-center justify-center text-center py-12 space-y-2.5 opacity-80">
            <div class="w-14 h-14 rounded-3xl accent-soft-bg border border-white/10 flex items-center justify-center text-2xl">💬</div>
            <p class="text-sm font-extrabold text-white">${isAr ? 'ابدأ المحادثة الآن' : 'Start the conversation'}</p>
            <p class="text-xs text-zinc-400 max-w-xs">${isAr ? 'اضغط مطولاً أو على ☺ للتفاعل، واسحب أو اضغط ↩ للرد السريع.' : 'Tap ☺ to react or ↩ to reply to any message.'}</p>
          </div>`));

        if ((keepWpAlive || keepRaAlive) && document.getElementById('sh-msgs-scroll')) {
          const scrollBox = document.getElementById('sh-msgs-scroll');
          scrollBox.innerHTML = renderMessagesMarkup();
          const rbSlot = document.getElementById('sh-reply-banner-slot');
          if (rbSlot) rbSlot.innerHTML = renderChatReplyBannerHTML(replyBanner, isAr);
          const pollSlot = document.getElementById('sh-group-poll-slot');
          if (pollSlot) pollSlot.innerHTML = hasActivePoll ? renderGroupPollCardHTML(activeChatId, room.activePoll, isAr) : '';
          if (keepWpAlive) syncWatchPartyRemoteState(room.watchParty);
          if (keepRaAlive) syncReadAlongRemoteState(activeChatId, room.readAlong);
          requestAnimationFrame(() => {
            if (wasNearBottom) scrollBox.scrollTop = scrollBox.scrollHeight;
            else scrollBox.scrollTop = savedScrollTop;
          });
          return;
        }

        destroyWatchPartyMedia();

        body.innerHTML = `
          <div class="flex-1 min-h-0 flex flex-col bg-[#0a0b0f] sm:border-x sm:border-white/[0.07]">
            <!-- Dedicated Rich Chat Header -->
            <div id="sh-room-header" class="px-3 sm:px-4 py-2.5 border-b border-white/[0.08] bg-[#10121a]/95 backdrop-blur-xl flex items-center justify-between gap-2 shrink-0">
              <div class="flex items-center gap-2.5 min-w-0 flex-1">
                <button type="button" onclick="exitSocialChatRoom()" aria-label="${escapeHTML(t('back'))}" class="w-9 h-9 rounded-full bg-white/[0.07] hover:bg-white/15 border border-white/10 text-white flex items-center justify-center shrink-0 active:scale-90">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${backArrow}"/></svg>
                </button>
                ${activeChatType === 'dm' && peerUid ? `
                  <button type="button" data-arg="${escapeHTML(peerUid)}" onclick="openPublicProfile(this.dataset.arg)" class="flex items-center gap-2.5 min-w-0 flex-1 text-start group active:scale-[0.99] transition">
                    <div class="${isVerifiedFounderUid(peerUid) ? 'owner-avatar-ring rounded-full' : ''} shrink-0">
                      ${renderAvatarBadge('w-10 h-10', 'text-sm', peerRec?.avatarUrl, peerRec?.avatarEmoji, peerRec?.avatarBg, (roomTitle || 'U').charAt(0))}
                    </div>
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center gap-1.5">
                        <h3 class="text-sm font-extrabold text-white group-hover:underline truncate">${escapeHTML(roomTitle)}</h3>
                        ${isVerifiedFounderUid(peerUid) ? ownerBadgeHTML() : ''}
                      </div>
                      <p class="text-[11px] truncate flex items-center gap-1.5 ${isPeerTyping ? 'text-emerald-400 font-bold' : 'text-zinc-400'}">
                        ${isPeerTyping
                          ? `<span>${isAr ? 'يكتب الآن...' : 'typing...'}</span>`
                          : `${peerHandle ? `<span class="accent-text font-latin font-bold">${escapeHTML(peerHandle)}</span><span>•</span>` : ''}<span>${isAr ? 'اضغط لعرض الحساب' : 'Tap to view profile'}</span>`}
                      </p>
                    </div>
                  </button>` : `
                  <div class="flex items-center gap-2.5 min-w-0 flex-1">
                    <div class="w-10 h-10 rounded-2xl accent-soft-bg border border-white/10 flex items-center justify-center text-base shrink-0">${room.privacy === 'private' ? '🔒' : '🌐'}</div>
                    <div class="min-w-0 flex-1">
                      <h3 class="text-sm font-extrabold text-white truncate">${escapeHTML(roomTitle)}</h3>
                      <p class="text-[11px] text-zinc-400 truncate">${(room.members || []).length} ${isAr ? 'عضو' : 'members'}${hasActiveWp ? (isAr ? ' • 🔴 مشاهدة جماعية نشطة' : ' • 🔴 Watch Party Live') : (room.desc ? ' • ' + escapeHTML(room.desc) : '')}</p>
                    </div>
                  </div>`}
              </div>
              <div class="flex items-center gap-1.5 shrink-0">
                <button type="button" onclick="toggleShRoomSearch()" aria-label="${isAr ? 'بحث في المحادثة' : 'Search messages'}" title="${isAr ? 'بحث في المحادثة' : 'Search messages'}" class="rdr-icon-btn ${shRoomSearchOpen ? 'is-active' : ''}">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path stroke-linecap="round" d="M20 20l-3.5-3.5"/></svg>
                </button>
                ${activeChatType === 'dm' && peerUid ? `
                  <button type="button" data-arg="${escapeHTML(peerUid)}" onclick="openPublicProfile(this.dataset.arg)" class="px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-[11px] font-bold text-zinc-200 active:scale-95">${isAr ? 'الحساب' : 'Profile'}</button>` : ''}
              </div>
            </div>

            ${activeChatType === 'group' ? `
              <!-- Dedicated Obsidian Group Studio Action Strip -->
              <div class="sh-studio-strip no-scrollbar shrink-0">
                <button type="button" data-arg="${escapeHTML(activeChatId)}" onclick="sayroHaptic(8);openV100GroupArcade(this.dataset.arg)" class="sh-studio-pill !bg-gradient-to-r !from-rose-500/25 !to-violet-500/25 !border-rose-400/45 !text-white shadow"><span>🎮</span><span>${isAr ? 'ألعاب المجموعة' : 'Group Arcade'}</span></button>
                <button type="button" data-arg="${escapeHTML(activeChatId)}" onclick="sayroHaptic(8);openWatchPartyPicker(this.dataset.arg)" class="sh-studio-pill ${hasActiveWp ? '!bg-rose-600 !border-transparent !text-white shadow' : '!bg-violet-500/15 !border-violet-400/35 !text-violet-200'}">
                  <span>🎬</span><span>${isAr ? 'مشاهدة جماعية' : 'Watch Party'}</span>
                </button>
                <button type="button" data-arg="${escapeHTML(activeChatId)}" onclick="sayroHaptic(8);openReadAlongPicker(this.dataset.arg)" class="sh-studio-pill ${hasActiveRa ? '!bg-sky-500 !border-transparent !text-white shadow' : '!bg-sky-500/15 !border-sky-400/35 !text-sky-200'}">
                  <span>📖</span><span>${isAr ? 'قراءة جماعية' : 'Read-Along'}</span>
                </button>
                <button type="button" data-arg="${escapeHTML(activeChatId)}" onclick="sayroHaptic(6);openGroupPollModal(this.dataset.arg)" class="sh-studio-pill ${hasActivePoll ? '!bg-emerald-500/25 !border-emerald-400/45 !text-emerald-200' : ''}">
                  <span>📊</span><span>${isAr ? 'تصويت السهرة' : 'Poll'}</span>
                </button>
                <button type="button" data-arg="${escapeHTML(activeChatId)}" onclick="sayroHaptic(6);openGroupTasteModal(this.dataset.arg)" class="sh-studio-pill">
                  <span>🤝</span><span>${isAr ? 'توافق الذوق' : 'Taste Match'}</span>
                </button>
                ${room.inviteCode ? `
                  <button type="button" data-invite="${escapeHTML(room.inviteCode)}" onclick="sayroHaptic(6);copyGroupInviteCode(this.dataset.invite)" class="sh-studio-pill !bg-amber-500/15 !border-amber-400/35 !text-amber-300 font-latin">
                    <span>🔑</span><span>${escapeHTML(room.inviteCode)}</span>
                  </button>` : ''}
              </div>` : ''}

            ${shRoomSearchOpen ? `
              <div class="px-3 py-2 bg-[#0e1018] border-b border-white/[0.08] flex items-center gap-2 shrink-0 animate-modal-in">
                <input id="sh-room-search-inp" type="text" value="${escapeHTML(shRoomSearchQuery)}" oninput="onShRoomSearch(this.value)" placeholder="${isAr ? 'ابحث في رسائل هذه المحادثة...' : 'Search messages in this chat...'}" class="flex-1 bg-[#161925] border border-white/12 rounded-xl px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-white/30" />
                <span class="text-[11px] font-bold text-zinc-400 font-latin shrink-0">${displayMsgs.length}/${msgs.length}</span>
                <button type="button" onclick="toggleShRoomSearch()" class="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-zinc-200 text-xs flex items-center justify-center shrink-0">✕</button>
              </div>` : ''}

            ${hasActiveWp ? renderWatchPartyTheaterShellHTML(activeChatId, room.watchParty, nextWpKey, isAr) : ''}
            ${hasActiveRa ? renderReadAlongTheaterShellHTML(activeChatId, room.readAlong, nextRaKey, isAr) : ''}
            <div id="v100-arcade-slot" class="shrink-0">${activeChatType === 'group' && typeof renderV100GroupArcadeCardHTML === 'function' ? renderV100GroupArcadeCardHTML(activeChatId, room) : ''}</div>
            <div id="sh-group-poll-slot" class="shrink-0">${hasActivePoll ? renderGroupPollCardHTML(activeChatId, room.activePoll, isAr) : ''}</div>

            ${notFollowingPeer ? `
              <div class="px-3.5 py-2 bg-white/[0.03] border-b border-white/[0.06] flex items-center justify-between gap-2 text-[11px] shrink-0">
                <span class="text-zinc-400 truncate">${isAr ? 'لا تتابع هذا المستخدم بعد' : 'You don’t follow this user yet'}</span>
                <div class="flex items-center gap-1.5 shrink-0">
                  <button type="button" data-arg="${escapeHTML(peerUid)}" onclick="openPublicProfile(this.dataset.arg)" class="px-2.5 py-1 rounded-lg bg-white/[0.07] hover:bg-white/15 text-zinc-200 font-bold">${isAr ? 'عرض الحساب' : 'Profile'}</button>
                  <button type="button" data-arg="${escapeHTML(peerUid)}" onclick="toggleFollowUser(this.dataset.arg)" class="px-2.5 py-1 rounded-lg accent-bg text-white font-extrabold">+ ${isAr ? 'متابعة' : 'Follow'}</button>
                </div>
              </div>` : ''}

            <!-- Messages Scroll Canvas + Floating Jump-to-Latest Pill -->
            <div class="relative flex-1 min-h-0 flex flex-col overflow-hidden">
              <div id="sh-msgs-scroll" onscroll="handleShMsgsScroll()" class="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-5 py-4 space-y-1.5" style="background: radial-gradient(circle at 80% 10%, rgba(225,29,72,0.05) 0%, transparent 45%), #0a0b0f;">
                ${renderMessagesMarkup()}
              </div>
              <button type="button" id="sh-jump-bottom-btn" onclick="scrollShToBottom()">
                <span>↓</span><span>${isAr ? 'أحدث الرسائل' : 'Latest'}</span>
              </button>
            </div>

            <!-- Reply Preview Slot -->
            <div id="sh-reply-banner-slot" class="shrink-0">${renderChatReplyBannerHTML(replyBanner, isAr)}</div>

            <!-- Quick Anime & Reaction Emoji Drawer -->
            <div id="sh-emoji-tray" class="${shEmojiTrayOpen ? '' : 'hidden '}px-3 py-2 bg-[#0e1018]/95 border-t border-white/[0.07] flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0 animate-modal-in">
              ${SH_QUICK_CHIPS.map(ch => `<button type="button" data-chip="${escapeHTML(ch)}" onclick="insertShQuickChip(this.dataset.chip)" class="px-2.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.08] text-xs font-bold text-zinc-100 whitespace-nowrap shrink-0 active:scale-90 transition">${escapeHTML(ch)}</button>`).join('')}
            </div>

            <!-- Pinned Flush Obsidian Composer Bar (Emoji Tray + Spoiler Mode + Share Work + Send) -->
            <form onsubmit="sendSocialMessage(event)" class="sh-composer-bar shrink-0 flex items-center gap-1.5">
              <button type="button" id="sh-emoji-btn" onclick="toggleShEmojiTray()" title="${isAr ? 'تفاعلات وعبارات سريعة' : 'Quick emojis & phrases'}" aria-label="${isAr ? 'إيموجي سريع' : 'Quick emojis'}" class="w-9 h-9 rounded-full bg-[#181b25] hover:bg-white/15 border ${shEmojiTrayOpen ? 'accent-border' : 'border-white/12'} text-zinc-300 hover:text-white flex items-center justify-center shrink-0 active:scale-90 transition text-sm">😊</button>
              <button type="button" id="sh-spoiler-btn" onclick="toggleShComposerSpoiler()" title="${isAr ? 'إرسال رسالة حرق مموّهة' : 'Send blurred spoiler message'}" aria-label="${isAr ? 'رسالة حرق' : 'Spoiler message'}" class="w-9 h-9 rounded-full border flex items-center justify-center shrink-0 active:scale-90 transition text-sm ${shComposerSpoiler ? 'bg-amber-500 border-transparent text-zinc-950 shadow-lg' : 'bg-[#181b25] hover:bg-white/15 border-white/12 text-zinc-300 hover:text-white'}">🙈</button>
              <input id="sh-msg-inp" type="text" maxlength="1500" autocomplete="off" oninput="handleChatTypingInput()" onfocus="setTimeout(syncSocialHubViewport, 120)" placeholder="${isAr ? 'اكتب رسالتك...' : 'Message...'}" class="flex-1 min-w-0 bg-[#161924] border border-white/15 focus:border-white/35 rounded-full px-4 py-2.5 text-white placeholder-zinc-500 focus:outline-none transition" />
              <button type="button" onclick="openShareWorkPicker()" title="${isAr ? 'مشاركة عمل من الموقع' : 'Share a work'}" aria-label="${isAr ? 'مشاركة عمل' : 'Share work'}" class="w-10 h-10 rounded-full bg-[#181b25] hover:bg-white/15 border border-white/15 hover:border-white/30 text-zinc-200 hover:text-white flex items-center justify-center active:scale-90 shrink-0 transition">
                <svg class="w-[18px] h-[18px] accent-text" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6a2 2 0 012-2h5l2 2h5a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V6z"/><path stroke-linecap="round" stroke-linejoin="round" d="M12 11v4m-2-2h4"/></svg>
              </button>
              <button type="submit" aria-label="${isAr ? 'إرسال' : 'Send'}" class="w-10 h-10 rounded-full accent-bg text-white flex items-center justify-center shadow-lg active:scale-90 shrink-0 transition">
                <svg class="w-[18px] h-[18px] ${isRtlDir ? '-scale-x-100' : ''}" fill="currentColor" viewBox="0 0 24 24"><path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/></svg>
              </button>
            </form>
          </div>`;

        if (hasActiveWp) {
          mountWatchPartyVideo(activeChatId, room.watchParty);
        } else if (hasActiveRa) {
          mountReadAlongChapter(activeChatId, room.readAlong);
        }

        const newInp = document.getElementById('sh-msg-inp');
        if (newInp && prevVal) newInp.value = prevVal;
        if (newInp && wasFocused) newInp.focus({ preventScroll: true });
        const sc = document.getElementById('sh-msgs-scroll');
        if (sc) {
          if (wasNearBottom) sc.scrollTop = sc.scrollHeight;
          else sc.scrollTop = savedScrollTop;
        }
        return;
      }

      // ===================== DMs INBOX (MODERN PRO REDESIGN) =====================
      if (socialHubTab === 'dms') {
        const dms = Object.values(state.chats || {})
          .filter(c => {
            const pUid = c.peerUid || (c.participants || []).find(id => !me || id !== me.uid) || '';
            return !isUserBlocked(pUid);
          })
          .sort((a, b) => {
            const aLast = Number(((a.messages && a.messages.length) ? a.messages[a.messages.length - 1].ts : 0) || a.lastMessageTs || a.updatedAt || 0);
            const bLast = Number(((b.messages && b.messages.length) ? b.messages[b.messages.length - 1].ts : 0) || b.lastMessageTs || b.updatedAt || 0);
            return bLast - aLast;
          });
        const followingQuick = (state.following || [])
          .filter(uid => !isUserBlocked(uid))
          .map(uid => (state.publicUsers || {})[uid])
          .filter(Boolean)
          .slice(0, 12);

        body.innerHTML = `
          <div class="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-5 py-4 pb-10 space-y-4">
            <!-- Quick Search & Start DM Pill with Live Autocomplete -->
            <div class="relative">
              <div class="surface-panel rounded-2xl p-2 flex items-center gap-2 focus-within:border-white/25 transition">
                <span class="ps-2.5 text-zinc-400">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path stroke-linecap="round" d="M20 20l-3.5-3.5"/></svg>
                </span>
                <input id="sh-dm-username-inp" type="text" value="${escapeHTML(shDmSearchQuery)}" oninput="onShDmSearchInput(this.value)" onkeydown="if(event.key==='Enter'){event.preventDefault();startDmByUsername();}" placeholder="${isAr ? 'ابحث باليوزر نيم @username أو الاسم لبدء محادثة...' : 'Search @username or name to start a chat...'}" class="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none py-1.5" />
                <button type="button" onclick="startDmByUsername()" class="px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-extrabold active:scale-95 shrink-0">${isAr ? 'مراسلة' : 'Chat'}</button>
              </div>
              <div id="sh-dm-suggestions" class="hidden absolute top-full inset-x-0 mt-1.5 z-30 glass-sheet rounded-2xl p-1.5 shadow-2xl space-y-0.5"></div>
            </div>

            <!-- Quick Horizontal Strip of Followed Friends -->
            ${followingQuick.length ? `
              <div class="space-y-2">
                <p class="text-[11px] font-bold text-zinc-400 px-1">${isAr ? 'تواصل سريع مع من تتابعهم' : 'Quick chat with people you follow'}</p>
                <div class="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
                  ${followingQuick.map(u => `
                    <button type="button" data-arg="${escapeHTML(u.uid)}" onclick="startPrivateChatWith(this.dataset.arg)" class="flex flex-col items-center gap-1.5 shrink-0 w-16 group active:scale-95 transition">
                      <div class="p-0.5 rounded-full ${isVerifiedFounderUid(u.uid) ? 'owner-avatar-ring' : 'ring-1 ring-white/15 group-hover:ring-white/40'}">
                        ${renderAvatarBadge('w-12 h-12', 'text-base', u.avatarUrl, u.avatarEmoji, u.avatarBg, (u.name || 'U').charAt(0))}
                      </div>
                      <span class="text-[10px] font-bold text-zinc-300 group-hover:text-white truncate w-full text-center">${escapeHTML((u.name || 'User').split(' ')[0])}</span>
                    </button>`).join('')}
                </div>
              </div>` : ''}

            <!-- Conversations List with All / Unread Segmented Filter -->
            <div class="space-y-2.5">
              <div class="flex items-center justify-between gap-2 px-1">
                <div class="inline-flex items-center p-1 rounded-2xl bg-[#12141c] border border-white/[0.08] gap-1">
                  <button type="button" onclick="setShDmFilter('all')" class="px-3 py-1 rounded-xl text-[11px] font-extrabold transition ${shDmFilter === 'all' ? 'accent-bg text-white shadow' : 'text-zinc-400 hover:text-white'}">${isAr ? 'الكل' : 'All'} (${dms.length})</button>
                  <button type="button" onclick="setShDmFilter('unread')" class="px-3 py-1 rounded-xl text-[11px] font-extrabold transition ${shDmFilter === 'unread' ? 'accent-bg text-white shadow' : 'text-zinc-400 hover:text-white'}">${isAr ? 'غير مقروءة' : 'Unread'} (${dms.filter(x => getChatUnreadCount(x.id) > 0).length})</button>
                </div>
                <span class="text-[10.5px] text-zinc-500 font-semibold">${isAr ? 'مشفّر ومزامن سحابياً' : 'Cloud Synced'}</span>
              </div>
              ${(() => {
                const shownDms = shDmFilter === 'unread' ? dms.filter(x => getChatUnreadCount(x.id) > 0) : dms;
                return shownDms.length ? shownDms.map(c => {
                const peerUid = c.peerUid || (c.participants || []).find(id => !me || id !== me.uid) || '';
                const peerRec = (state.publicUsers || {})[peerUid];
                const peerName = (peerRec && peerRec.name) || c.peerName || 'DM';
                const peerHandle = peerRec && peerRec.username ? '@' + peerRec.username : '';
                const lastMsgObj = (c.messages || []).slice(-1)[0];
                const lastText = lastMsgObj ? lastMsgObj.text : (c.lastMessage || '');
                const lastSenderIsMe = me && ((lastMsgObj && lastMsgObj.uid === me.uid) || (!lastMsgObj && c.lastSenderUid === me.uid));
                const peerReadTs = (peerUid && c.lastReadAt) ? Number(c.lastReadAt[peerUid] || 0) : 0;
                const lastTs = Number((lastMsgObj && lastMsgObj.ts) || c.lastMessageTs || c.updatedAt || 0);
                const lastSeen = Boolean(lastSenderIsMe && lastTs > 0 && peerReadTs >= lastTs);
                const unread = getChatUnreadCount(c.id);
                return `
                  <div data-room-id="${escapeHTML(c.id)}" onclick="openChatRoom('dm', this.dataset.roomId)" class="w-full surface-panel ${unread > 0 ? 'border-white/25 bg-[#161926]' : 'hover:border-white/20'} rounded-2xl p-3 sm:p-3.5 flex items-center gap-3 cursor-pointer active:scale-[0.99] transition">
                    <button type="button" data-arg="${escapeHTML(peerUid)}" onclick="event.stopPropagation();openPublicProfile(this.dataset.arg)" class="shrink-0 relative ${isVerifiedFounderUid(peerUid) ? 'owner-avatar-ring rounded-full' : ''}">
                      ${renderAvatarBadge('w-12 h-12', 'text-base', peerRec?.avatarUrl, peerRec?.avatarEmoji, peerRec?.avatarBg, peerName.charAt(0))}
                    </button>
                    <div class="min-w-0 flex-1">
                      <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-1.5 min-w-0">
                          <h4 class="text-sm font-extrabold text-white truncate">${escapeHTML(peerName)}</h4>
                          ${isVerifiedFounderUid(peerUid) ? ownerBadgeHTML() : ''}
                        </div>
                        <span class="text-[10px] ${unread > 0 ? 'accent-text font-extrabold' : 'text-zinc-500'} shrink-0">${lastTs ? timeAgo(lastTs) : ''}</span>
                      </div>
                      <div class="flex items-center justify-between gap-2 mt-1">
                        <p class="text-xs ${unread > 0 ? 'text-white font-bold' : 'text-zinc-400'} truncate flex items-center gap-1">
                          ${lastSenderIsMe ? `<span class="${lastSeen ? 'text-sky-400' : 'text-zinc-500'} font-bold shrink-0">${lastSeen ? '✓✓' : '✓'}</span>` : ''}
                          <span class="truncate">${lastText ? escapeHTML(lastText) : (peerHandle ? escapeHTML(peerHandle) : (isAr ? 'ابدأ المحادثة...' : 'Start chatting...'))}</span>
                        </p>
                        ${unread > 0 ? `<span class="min-w-[20px] h-5 px-1.5 rounded-full accent-bg text-white text-[10px] font-black font-latin flex items-center justify-center shrink-0 shadow">${unread > 99 ? '99+' : unread}</span>` : ''}
                      </div>
                    </div>
                  </div>`;
              }).join('') : `
                <div class="surface-panel rounded-3xl p-10 text-center space-y-3">
                  <div class="w-14 h-14 mx-auto rounded-2xl accent-soft-bg border border-white/10 flex items-center justify-center text-2xl">💬</div>
                  <h4 class="text-sm font-extrabold text-white">${shDmFilter === 'unread' ? (isAr ? 'لا توجد رسائل غير مقروءة ✓' : 'All caught up ✓') : (isAr ? 'صندوق الرسائل فارغ' : 'No Direct Messages Yet')}</h4>
                  <p class="text-xs text-zinc-400 max-w-xs mx-auto leading-relaxed">${isAr ? 'ابحث عن أي صديق باليوزر نيم @ بالأعلى أو اضغط «مراسلة» من صفحة حسابه.' : 'Search for any member by @username above or tap Message on their profile.'}</p>
                </div>`; })()}
            </div>
          </div>`;
        return;
      }

      // ===================== GROUPS HUB (MODERN PRO REDESIGN) =====================
      const myUid = me ? me.uid : '';
      const qGrp = normalizeArabic(shGroupSearchQuery);
      const visibleGroups = Object.values(state.groups || {})
        .filter(g => g && (g.privacy === 'open' || (g.members || []).includes(myUid) || g.ownerUid === myUid))
        .filter(g => !qGrp || normalizeArabic(g.name + ' ' + (g.desc || '')).includes(qGrp))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      const myGroups = visibleGroups.filter(g => (g.members || []).includes(myUid) || g.ownerUid === myUid);
      const discoverGroups = visibleGroups.filter(g => !(g.members || []).includes(myUid) && g.ownerUid !== myUid);

      const groupCard = (g, joined) => {
        const unread = joined ? getGroupUnreadCount(g.id) : 0;
        const grad = g.privacy === 'private'
          ? 'from-amber-500/25 to-rose-500/20 border-amber-500/30 text-amber-300'
          : 'from-sky-500/25 to-violet-500/20 border-sky-500/25 text-sky-300';
        return `
          <div data-arg="${escapeHTML(g.id)}" onclick="joinGroupById(this.dataset.arg)" class="surface-panel ${unread > 0 ? 'border-white/25 bg-[#161926]' : 'hover:border-white/25'} rounded-2xl p-3.5 flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition">
            <div class="flex items-center gap-3 min-w-0 flex-1">
              <div class="w-12 h-12 rounded-2xl bg-gradient-to-br ${grad} border flex items-center justify-center text-lg font-black shrink-0">${g.privacy === 'private' ? '🔒' : '🌐'}</div>
              <div class="min-w-0 flex-1">
                <div class="flex flex-wrap items-center gap-1.5">
                  <h4 class="text-sm font-extrabold text-white truncate">${escapeHTML(g.name)}</h4>
                  <span class="px-1.5 py-0.5 rounded-md bg-white/[0.06] text-[10px] font-bold text-zinc-400 font-latin shrink-0">${(g.members || []).length} 👤</span>
                  ${g.watchParty && g.watchParty.active ? `<span class="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-rose-300 text-[9.5px] font-extrabold inline-flex items-center gap-1 shrink-0"><span class="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></span>${isAr ? 'مشاهدة مباشرة' : 'Live Watch'}</span>` : ''}
                  ${g.readAlong && g.readAlong.active ? `<span class="px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-500/40 text-sky-300 text-[9.5px] font-extrabold inline-flex items-center gap-1 shrink-0"><span class="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse"></span>${isAr ? 'قراءة جماعية' : 'Read-Along'}</span>` : ''}
                </div>
                <p class="text-xs text-zinc-400 truncate mt-0.5">${g.lastMessage ? escapeHTML(g.lastMessage) : (g.desc ? escapeHTML(g.desc) : (isAr ? 'مجموعة نقاش في سايرو' : 'SAYRØ discussion group'))}</p>
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              ${unread > 0 ? `<span class="min-w-[20px] h-5 px-1.5 rounded-full accent-bg text-white text-[10px] font-black font-latin flex items-center justify-center">${unread > 99 ? '99+' : unread}</span>` : ''}
              <span class="px-3.5 py-2 rounded-xl text-xs font-extrabold ${joined ? 'bg-white/[0.08] text-white' : 'accent-bg text-white shadow'}">${joined ? (isAr ? 'فتح' : 'Open') : (isAr ? 'انضمام' : 'Join')}</span>
            </div>
          </div>`;
      };

      body.innerHTML = `
        <div class="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 sm:px-5 py-4 pb-10 space-y-4">
          <!-- Sleek Top Action Strip -->
          <div class="grid grid-cols-2 gap-2.5">
            <button type="button" onclick="toggleShCreateGroup()" class="p-3.5 rounded-2xl border text-start flex items-center gap-3 active:scale-[0.98] transition ${shCreateGroupOpen ? 'accent-bg border-transparent text-white shadow-lg' : 'surface-panel hover:border-white/25 text-white'}">
              <span class="w-9 h-9 rounded-xl ${shCreateGroupOpen ? 'bg-white/20' : 'accent-soft-bg accent-text'} flex items-center justify-center text-base font-black shrink-0">+</span>
              <div class="min-w-0">
                <span class="text-xs sm:text-sm font-extrabold block truncate">${isAr ? 'إنشاء مجموعة' : 'Create Group'}</span>
                <span class="text-[10px] ${shCreateGroupOpen ? 'text-white/80' : 'text-zinc-400'} block truncate">${isAr ? 'مفتوحة أو خاصة' : 'Open or Private'}</span>
              </div>
            </button>
            <button type="button" onclick="toggleShJoinCode()" class="p-3.5 rounded-2xl border text-start flex items-center gap-3 active:scale-[0.98] transition ${shJoinCodeOpen ? 'bg-amber-500/20 border-amber-400/50 text-white shadow-lg' : 'surface-panel hover:border-white/25 text-white'}">
              <span class="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/25 text-amber-300 flex items-center justify-center text-base shrink-0">🔑</span>
              <div class="min-w-0">
                <span class="text-xs sm:text-sm font-extrabold block truncate">${isAr ? 'انضمام بكود' : 'Join by Code'}</span>
                <span class="text-[10px] text-zinc-400 block truncate">${isAr ? 'للمجموعات الخاصة' : 'Private invite'}</span>
              </div>
            </button>
          </div>

          ${shCreateGroupOpen ? `
            <div class="surface-panel rounded-2xl p-4 space-y-3 border-white/15 animate-modal-in">
              <div class="flex items-center justify-between">
                <h3 class="text-xs sm:text-sm font-extrabold text-white">✨ ${isAr ? 'تفاصيل المجموعة الجديدة' : 'New Group Details'}</h3>
                <button type="button" onclick="toggleShCreateGroup()" class="text-zinc-400 hover:text-white text-xs px-1.5">✕</button>
              </div>
              <input id="sh-grp-name" type="text" maxlength="60" placeholder="${isAr ? 'اسم المجموعة (مثال: نقاش ون بيس)...' : 'Group name...'}" class="w-full bg-[#0a0b0f] border border-white/15 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white focus:outline-none focus:border-white/35" />
              <input id="sh-grp-desc" type="text" maxlength="160" placeholder="${isAr ? 'وصف قصير عن موضوع المجموعة...' : 'Short description...'}" class="w-full bg-[#0a0b0f] border border-white/15 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white focus:outline-none focus:border-white/35" />
              <div class="flex flex-col sm:flex-row gap-2">
                <select id="sh-grp-privacy" class="flex-1 bg-[#0a0b0f] border border-white/15 rounded-xl px-3 py-2.5 text-xs font-bold text-white">
                  <option value="open">🌐 ${isAr ? 'مجموعة مفتوحة (يستطيع الجميع الانضمام)' : 'Open Group (Public)'}</option>
                  <option value="private">🔒 ${isAr ? 'مجموعة خاصة (بكود دعوة سري)' : 'Private Group (Invite Code)'}</option>
                </select>
                <button type="button" onclick="createSocialGroup()" class="px-5 py-2.5 rounded-xl accent-bg text-white text-xs font-extrabold active:scale-95 shrink-0">${isAr ? 'إنشاء المجموعة' : 'Create'}</button>
              </div>
            </div>` : ''}

          ${shJoinCodeOpen ? `
            <div class="surface-panel rounded-2xl p-4 space-y-2.5 border-amber-500/25 animate-modal-in">
              <div class="flex items-center justify-between">
                <h3 class="text-xs sm:text-sm font-extrabold text-white">🔑 ${isAr ? 'أدخل كود الدعوة للمجموعة الخاصة' : 'Enter Private Group Invite Code'}</h3>
                <button type="button" onclick="toggleShJoinCode()" class="text-zinc-400 hover:text-white text-xs px-1.5">✕</button>
              </div>
              <div class="flex gap-2">
                <input id="sh-join-code-inp" type="text" placeholder="ABC123" class="flex-1 bg-[#0a0b0f] border border-white/15 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white uppercase font-latin tracking-widest focus:outline-none" />
                <button type="button" onclick="joinPrivateGroupByCode()" class="px-5 py-2.5 rounded-xl accent-bg text-white text-xs font-extrabold active:scale-95 shrink-0">${isAr ? 'انضمام' : 'Join'}</button>
              </div>
            </div>` : ''}

          <!-- Group Search Filter -->
          <div class="surface-panel rounded-2xl px-3.5 py-2 flex items-center gap-2">
            <svg class="w-4 h-4 text-zinc-500 shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path stroke-linecap="round" d="M20 20l-3.5-3.5"/></svg>
            <input type="text" value="${escapeHTML(shGroupSearchQuery)}" oninput="onShGroupSearch(this.value)" placeholder="${isAr ? 'ابحث في المجموعات...' : 'Filter groups...'}" class="flex-1 bg-transparent text-xs text-white placeholder-zinc-500 focus:outline-none py-1" />
          </div>

          ${myGroups.length ? `
            <div class="space-y-2">
              <h3 class="text-xs font-extrabold text-zinc-400 px-1">${isAr ? 'مجموعاتي' : 'My Groups'} (${myGroups.length})</h3>
              <div class="space-y-2">${myGroups.map(g => groupCard(g, true)).join('')}</div>
            </div>` : ''}

          <div class="space-y-2">
            <h3 class="text-xs font-extrabold text-zinc-400 px-1">${isAr ? 'اكتشف المجموعات المفتوحة' : 'Discover Open Groups'} (${discoverGroups.length})</h3>
            ${discoverGroups.length ? `<div class="space-y-2">${discoverGroups.map(g => groupCard(g, false)).join('')}</div>` : `
              <div class="surface-panel rounded-3xl p-8 text-center space-y-2.5">
                <div class="w-12 h-12 mx-auto rounded-2xl bg-white/[0.05] border border-white/10 flex items-center justify-center text-xl">👥</div>
                <p class="text-xs text-zinc-400">${myGroups.length ? (isAr ? 'لا توجد مجموعات أخرى مفتوحة حالياً.' : 'No other open groups right now.') : (isAr ? 'لا توجد مجموعات مفتوحة بعد — اضغط «إنشاء مجموعة» لتكون الأول!' : 'No open groups yet — tap Create Group to start one!')}</p>
              </div>`}
          </div>
        </div>`;
    }

    function updateOwnerErrorBadge() {
      const dot = document.getElementById('hdr-owner-err-dot');
      if (!dot) return;
      const cnt = (state.errorLogs || []).length;
      if (isOwnerUser() && cnt > 0) {
        dot.textContent = cnt > 9 ? '9+' : String(cnt);
        dot.classList.remove('hidden');
      } else {
        dot.classList.add('hidden');
      }
    }

    const recentErrorDedupeMap = new Map();
    let lastErrorToastAt = 0;

    async function logSiteError(type, message, source = '', line = 0) {
      const msgStr = String(message || '').trim();
      if (!msgStr) return;
      // Ignore transient third-party/SDK internal assertions & cross-origin script noise
      if (/INTERNAL ASSERTION FAILED|Unexpected state \(ID:\s*ca9\)|ResizeObserver|Script error\.?$|AbortError|operation was aborted|aborted|request was interrupted|Load failed|Loading chunk/i.test(msgStr)) {
        return;
      }
      // Deduplicate identical errors within 60 seconds so one hiccup never floods logs
      const dedupeKey = `${type}:${msgStr.slice(0, 100)}`;
      const now = Date.now();
      if (recentErrorDedupeMap.has(dedupeKey) && (now - recentErrorDedupeMap.get(dedupeKey)) < 60000) {
        return;
      }
      recentErrorDedupeMap.set(dedupeKey, now);

      const entry = {
        id: 'err_' + now + '_' + Math.random().toString(36).slice(2, 5),
        type: String(type || 'Error'),
        message: msgStr.slice(0, 300),
        source: String(source || '').slice(0, 160),
        line: Number(line) || 0,
        view: currentView || 'home',
        ua: (navigator.userAgent || '').slice(0, 100),
        ts: now
      };
      if (!Array.isArray(state.errorLogs)) state.errorLogs = [];
      state.errorLogs.unshift(entry);
      state.errorLogs = state.errorLogs.slice(0, 40);
      saveState();
      updateOwnerErrorBadge();

      if (isOwnerUser() && (now - lastErrorToastAt) > 12000) {
        lastErrorToastAt = now;
        showToast(`🚨 ${state.lang === 'ar' ? 'تنبيه خطأ بالموقع:' : 'Site Error:'} ${entry.message.slice(0, 60)}`, 'danger');
      }
      // Never recursively write Firestore SDK errors back into Firestore
      const isFirestoreErr = /firestore|firebase|snapshot/i.test(type + ' ' + msgStr);
      if (!isFirestoreErr && fb.ready && fb.db && fb.fsMod && isCloudOwner()) {
        try { await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'errorLogs', entry.id), entry); } catch {}
      }
      const safeHook = sanitizeStrictHttpsUrl(state.ownerAlertWebhook || '');
      if (safeHook && isCloudOwner()) {
        try {
          fetch(safeHook, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ to: OWNER_EMAIL, subject: 'SAYRØ Site Error Alert', ...entry })
          }).catch(() => {});
        } catch {}
      }
    }

    function saveOwnerAlertWebhook() {
      if (!requireOwnerAccess()) return;
      const raw = (document.getElementById('owner-webhook-inp')?.value || '').trim();
      if (!raw) {
        state.ownerAlertWebhook = '';
        saveState();
        showToast(state.lang === 'ar' ? 'تم إزالة رابط التنبيهات' : 'Alert webhook cleared');
        return;
      }
      const safe = sanitizeStrictHttpsUrl(raw);
      if (!safe) {
        showToast(state.lang === 'ar' ? '🛡️ رابط Webhook يجب أن يكون https:// عاماً وآمناً' : '🛡️ Webhook URL must be a valid public https:// URL', 'danger');
        return;
      }
      state.ownerAlertWebhook = safe;
      saveState();
      showToast(state.lang === 'ar' ? '🛡️ تم حفظ رابط التنبيهات الآمن' : '🛡️ Secure alert webhook saved');
    }

    async function clearOwnerErrorLogs() {
      const idsToDelete = (state.errorLogs || []).map(e => e && e.id).filter(Boolean);
      state.errorLogs = [];
      saveState();
      updateOwnerErrorBadge();
      renderOwnerModal();
      // Also permanently wipe old logs from Firestore so onSnapshot never restores them!
      if (fb.ready && fb.db && fb.fsMod && isCloudOwner()) {
        try {
          const snap = await fb.fsMod.getDocs(fb.fsMod.collection(fb.db, 'errorLogs'));
          const deletes = [];
          snap.forEach(d => deletes.push(fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, 'errorLogs', d.id)).catch(() => {})));
          await Promise.all(deletes);
        } catch {
          for (const eid of idsToDelete) {
            try { await fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, 'errorLogs', eid)); } catch {}
          }
        }
      }
      showToast(state.lang === 'ar' ? 'تم مسح سجل الأخطاء نهائياً ✅' : 'Error logs permanently cleared ✅');
    }

    function emailOwnerErrorReport() {
      const logs = (state.errorLogs || []).slice(0, 15);
      const body = logs.length
        ? logs.map((e, i) => `${i + 1}. [${new Date(e.ts).toISOString()}] ${e.type}: ${e.message} (${e.source}:${e.line}) view=${e.view}`).join('\n')
        : 'No errors recorded.';
      const subject = encodeURIComponent('SAYRØ Error Monitor Report');
      window.location.href = `mailto:${OWNER_EMAIL}?subject=${subject}&body=${encodeURIComponent(body)}`;
    }

    window.addEventListener('error', (ev) => {
      if (ev && ev.message && !ev.message.includes('ResizeObserver')) {
        logSiteError('JS Error', ev.message, ev.filename || '', ev.lineno || 0);
      }
    });
    window.addEventListener('unhandledrejection', (ev) => {
      const name = String(ev?.reason?.name || '');
      const msg = ev?.reason?.message || String(ev?.reason || '');
      if (name === 'AbortError' || /AbortError|operation was aborted|request was interrupted|aborted/i.test(msg)) return;
      if (msg) logSiteError('Promise Rejection', msg);
    });


    // --- 8. ACCOUNT HAMBURGER SETTINGS & TOOLS MENU (☰) ---
    function openProfileSettingsMenu() {
      document.getElementById('ios-floating-dock')?.classList.add('dock-hidden');
      document.getElementById('profile-settings-overlay')?.classList.remove('hidden');
      lockBodyScroll();
      renderProfileSettingsMenu();
    }

    function closeProfileSettingsMenu() {
      document.getElementById('profile-settings-overlay')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    function renderProfileSettingsMenu() {
      const isAr = state.lang === 'ar';
      const isRtlDir = document.documentElement.dir === 'rtl';
      const arrow = isRtlDir ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7';
      const backBtn = document.getElementById('ps-back-btn');
      if (backBtn) backBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${arrow}"/></svg><span>${t('back')}</span>`;
      const titleEl = document.getElementById('ps-title');
      if (titleEl) titleEl.textContent = isAr ? 'الإعدادات والأدوات' : 'Settings & Tools';

      const themeMeta = [
        { k: 'crimson', hex: '#e11d48', ar: 'قرمزي', en: 'Crimson' },
        { k: 'violet', hex: '#8b5cf6', ar: 'بنفسجي', en: 'Violet' },
        { k: 'amber', hex: '#f59e0b', ar: 'ذهبي', en: 'Amber' },
        { k: 'emerald', hex: '#10b981', ar: 'زمردي', en: 'Emerald' },
        { k: 'cyan', hex: '#06b6d4', ar: 'سماوي', en: 'Cyan' }
      ];
      const chev = isRtlDir ? '‹' : '›';

      const body = document.getElementById('profile-settings-body');
      if (!body) return;
      body.innerHTML = `
        <p class="text-[11px] font-bold text-zinc-400 px-1 pb-1">${isAr ? 'تخصيص المنصة وأدوات القراءة السريعة' : 'Platform Preferences & Quick Tools'}</p>

        <!-- SAYRØ+ Membership & Redeem Code Card -->
        ${isSubscriptionPaywallActive() ? `
          <button type="button" onclick="closeProfileSettingsMenu();openSayroPlusModal()" class="w-full rounded-2xl p-4 flex items-center justify-between gap-3 text-start active:scale-[0.99] transition bg-gradient-to-r from-amber-500/18 via-[#141724] to-rose-500/16 border border-amber-400/40 hover:border-amber-300/65 shadow-lg">
            <div class="flex items-center gap-3 min-w-0">
              <span class="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 flex items-center justify-center text-lg shrink-0">💎</span>
              <div class="min-w-0">
                <p class="text-sm font-black text-white truncate">${isPlusSubscriber() ? (isAr ? 'عضوية سايرو+ نشطة ✨' : 'SAYRØ+ Active ✨') : (isAr ? 'اشترك في سايرو+ أو فعّل كود' : 'Upgrade to SAYRØ+ / Redeem Code')}</p>
                <p class="text-[11px] text-amber-200/85 truncate">${isPlusSubscriber()
                  ? (isCloudOwner() ? (isAr ? 'وصول المالك الدائم' : 'Owner Unlimited') : (isAr ? `متبقي ${getPlusDaysLeft()} يوم — اضغط للتجديد` : `${getPlusDaysLeft()} days left — tap to renew`))
                  : (isAr ? `متبقي ${getFreeEpisodesRemaining()} / ${getDynamicFreeEpisodesLimit()} حلقات مجانية • تبدأ من 11.66 ر.س/شهر` : `${getFreeEpisodesRemaining()}/ ${getDynamicFreeEpisodesLimit()} free eps left • from 11.66 SAR/mo`)}</p>
              </div>
            </div>
            <span class="text-amber-300 text-lg font-bold">${chev}</span>
          </button>` : ''}

        <!-- Daily Guess Challenge -->
        <button type="button" onclick="closeProfileSettingsMenu();openDailyGuessModal()" class="w-full surface-panel hover:border-white/25 rounded-2xl p-4 flex items-center justify-between gap-3 text-start active:scale-[0.99] transition">
          <div class="flex items-center gap-3 min-w-0">
            <span class="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center justify-center text-lg shrink-0">🎯</span>
            <div class="min-w-0">
              <p class="text-sm font-extrabold text-white truncate">${isAr ? 'تحدي اليوم: خمّن العمل' : 'Daily Challenge: Guess the Title'}</p>
              <p class="text-[11px] text-zinc-400 truncate">${isAr ? `سلسلتك: ${(state.dailyGuess && state.dailyGuess.streak) || 0} 🔥 • اربح +30 XP يومياً` : `Streak: ${(state.dailyGuess && state.dailyGuess.streak) || 0} 🔥 • Win +30 XP daily`}</p>
            </div>
          </div>
          <span class="text-zinc-400 text-lg font-bold">${chev}</span>
        </button>

        <!-- Weekly Airing Schedule & Sleep Timer & Leaderboard -->
        <div class="grid grid-cols-2 gap-2.5">
          <button type="button" onclick="closeProfileSettingsMenu();openScheduleModal()" class="surface-panel hover:border-white/25 rounded-2xl p-3.5 flex items-center gap-2.5 text-start active:scale-[0.98] transition">
            <span class="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-300 flex items-center justify-center text-base shrink-0">📅</span>
            <div class="min-w-0">
              <p class="text-xs font-extrabold text-white truncate">${isAr ? 'جدول الإصدارات' : 'Airing Schedule'}</p>
              <p class="text-[10px] text-zinc-400 truncate">${isAr ? 'مواعيد وتذكير' : 'Weekly & Alerts'}</p>
            </div>
          </button>
          <button type="button" onclick="closeProfileSettingsMenu();openLeaderboardModal()" class="surface-panel hover:border-white/25 rounded-2xl p-3.5 flex items-center gap-2.5 text-start active:scale-[0.98] transition">
            <span class="w-9 h-9 rounded-xl bg-violet-500/15 border border-violet-500/30 text-violet-300 flex items-center justify-center text-base shrink-0">🏆</span>
            <div class="min-w-0">
              <p class="text-xs font-extrabold text-white truncate">${isAr ? 'المتصدرون' : 'Leaderboard'}</p>
              <p class="text-[10px] text-zinc-400 truncate">${isAr ? 'XP وتحدي اليوم' : 'Top XP & Streaks'}</p>
            </div>
          </button>
        </div>

        <!-- Sleep Timer Control -->
        <div class="surface-panel rounded-2xl p-4 space-y-2.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 flex items-center justify-center text-base shrink-0">🌙</span>
              <div class="min-w-0">
                <p class="text-xs sm:text-sm font-extrabold text-white truncate">${isAr ? 'مؤقّت النوم الذكي (Sleep Timer)' : 'Smart Sleep Timer'}</p>
                <p id="ps-sleep-status" class="text-[11px] text-zinc-400 truncate">${getSleepTimerStatusLabel(isAr)}</p>
              </div>
            </div>
            ${sleepTimerEndsAt > Date.now() ? `<button type="button" onclick="setSleepTimer(0)" class="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-300 text-[11px] font-bold shrink-0">${isAr ? 'إلغاء' : 'Off'}</button>` : ''}
          </div>
          <div class="flex flex-wrap gap-1.5">
            ${[15, 30, 45, 60, 90].map(m => `<button type="button" onclick="setSleepTimer(${m})" class="px-3 py-1.5 rounded-xl bg-[#0a0b0f] hover:bg-white/10 border border-white/10 text-xs font-bold font-latin text-zinc-200 active:scale-95">${m}m</button>`).join('')}
          </div>
        </div>

        <!-- Replay Interactive Guided Tour -->
        <button type="button" onclick="replayAllSayroTours()" class="w-full surface-panel hover:border-white/25 rounded-2xl p-4 flex items-center justify-between gap-3 text-start active:scale-[0.99] transition">
          <div class="flex items-center gap-3 min-w-0">
            <span class="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 flex items-center justify-center text-lg shrink-0">🎓</span>
            <div class="min-w-0">
              <p class="text-sm font-extrabold text-white truncate">${isAr ? 'إعادة الجولة الإرشادية التفاعلية' : 'Replay Interactive Tour'}</p>
              <p class="text-[11px] text-zinc-400 truncate">${isAr ? 'استعرض شرح كل شاشات ومميزات سايرو خطوة بخطوة' : 'Walk through SAYRØ features screen by screen'}</p>
            </div>
          </div>
          <span class="text-zinc-400 text-lg font-bold">${chev}</span>
        </button>

        <!-- Share SAYRØ App / Website with Friends -->
        <div class="w-full surface-panel border-rose-500/25 rounded-2xl p-4 flex items-center justify-between gap-3">
          <button type="button" onclick="shareSayroApp()" class="flex items-center gap-3.5 min-w-0 flex-1 text-start active:scale-[0.99] transition">
            <span class="w-10 h-10 rounded-xl accent-soft-bg border accent-border/40 accent-text flex items-center justify-center text-lg shrink-0">📤</span>
            <div class="min-w-0">
              <h3 class="text-sm font-extrabold text-white">${isAr ? 'مشاركة سايرو مع أصدقائك' : 'Share SAYRØ with Friends'}</h3>
              <p class="text-[11px] text-zinc-400 mt-0.5 truncate">${isAr ? 'أرسل رابط الموقع والتطبيق بضغطة واحدة عبر واتساب أو سناب أو أي تطبيق' : 'Send the official SAYRØ app link with one tap'}</p>
            </div>
          </button>
          <button type="button" onclick="copySayroAppUrl()" class="px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/15 border border-white/12 text-[11px] font-extrabold text-white shrink-0 active:scale-95">📋 ${isAr ? 'نسخ' : 'Copy'}</button>
        </div>

        <!-- About SAYRØ, What's New & Cache Cleaner -->
        <div class="grid grid-cols-2 gap-2.5">
          <button type="button" onclick="openAboutSayroModal()" class="surface-panel hover:border-white/25 rounded-2xl p-3.5 flex items-center gap-2.5 text-start active:scale-[0.98] transition">
            <span class="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 flex items-center justify-center text-base shrink-0">✨</span>
            <div class="min-w-0">
              <p class="text-xs font-extrabold text-white truncate">${isAr ? 'ما الجديد (v99)' : 'What’s New (v99)'}</p>
              <p class="text-[10px] text-zinc-400 truncate">${isAr ? 'حول التطبيق والكاش' : 'About & Cache'}</p>
            </div>
          </button>
          <button type="button" onclick="closeProfileSettingsMenu();openReportIssueModal()" class="surface-panel hover:border-white/25 rounded-2xl p-3.5 flex items-center gap-2.5 text-start active:scale-[0.98] transition">
            <span class="w-9 h-9 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 flex items-center justify-center text-base shrink-0">🚩</span>
            <div class="min-w-0">
              <p class="text-xs font-extrabold text-white truncate">${isAr ? 'إبلاغ أو اقتراح' : 'Report / Feedback'}</p>
              <p class="text-[10px] text-zinc-400 truncate">${isAr ? 'تواصل مع إدارة سايرو' : 'Send to SAYRØ team'}</p>
            </div>
          </button>
        </div>

        <!-- Install SAYRØ as Mobile/Desktop App (PWA) -->
        <button type="button" onclick="openPwaInstallModal()" class="w-full surface-panel hover:border-white/25 rounded-2xl p-4 flex items-center justify-between gap-3 text-start active:scale-[0.99] transition">
          <div class="flex items-center gap-3.5 min-w-0">
            <span class="w-10 h-10 rounded-xl accent-soft-bg border accent-border/35 accent-text flex items-center justify-center text-base shrink-0">📲</span>
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <h3 class="text-sm font-extrabold text-white">${isAr ? 'تثبيت تطبيق سايرو (PWA)' : 'Install SAYRØ App (PWA)'}</h3>
                ${isStandalonePWA() ? `<span class="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold">${isAr ? 'مثبّت ✓' : 'Installed ✓'}</span>` : ''}
              </div>
              <p class="text-[11px] text-zinc-400 mt-0.5">${isStandalonePWA()
                ? (isAr ? 'أنت تستخدم سايرو حالياً بوضع التطبيق الكامل' : 'You are running SAYRØ in full standalone app mode')
                : (isAr ? 'أضف سايرو لشاشتك الرئيسية لتجربة تطبيق كاملة بدون شريط المتصفح' : 'Add SAYRØ to your home screen for a fullscreen native-like app experience')}</p>
            </div>
          </div>
          <span class="text-lg text-zinc-500 shrink-0">${chev}</span>
        </button>

        <!-- Account Privacy & DM Safety Card -->
        <div class="w-full surface-panel rounded-2xl p-4 space-y-3">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-start gap-3.5 min-w-0">
              <span class="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/25 text-rose-300 flex items-center justify-center text-base shrink-0">🔒</span>
              <div class="min-w-0">
                <h3 class="text-sm font-extrabold text-white">${isAr ? 'الحساب الخاص (الخصوصية المتبادلة)' : 'Private Account'}</h3>
                <p class="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">${isAr ? 'إخفاء متابعيك ومن تتابعهم وأعمالك عن الآخرين (ومنعك أيضاً من رؤية قوائم الآخرين أثناء التفعيل).' : 'Hide your followers, following & works (reciprocally hides others’ lists from you).'}</p>
              </div>
            </div>
            <button type="button" role="switch" aria-checked="${state.userProfile?.isPrivate ? 'true' : 'false'}" onclick="togglePrivateAccount()" class="sayro-switch mt-1 ${state.userProfile?.isPrivate ? 'is-on' : ''}"></button>
          </div>
          <div class="pt-2.5 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
            <span class="text-xs font-bold text-zinc-300">${isAr ? 'من يراسلك في الخاص:' : 'Who can DM you:'}</span>
            <select onchange="setDmPrivacy(this.value)" class="bg-[#0a0b0f] border border-white/15 rounded-xl px-3 py-1.5 text-xs font-bold text-white">
              <option value="everyone"${(state.userProfile?.dmPrivacy || 'everyone') === 'everyone' ? ' selected' : ''}>${isAr ? '🌐 الجميع' : '🌐 Everyone'}</option>
              <option value="following"${state.userProfile?.dmPrivacy === 'following' ? ' selected' : ''}>${isAr ? '👤 من أتابعهم فقط' : '👤 People I follow'}</option>
              <option value="mutual"${state.userProfile?.dmPrivacy === 'mutual' ? ' selected' : ''}>${isAr ? '🤝 المتابعة المتبادلة' : '🤝 Mutuals only'}</option>
            </select>
          </div>
          ${(state.userProfile?.blockedUsers || []).length ? `
            <div class="pt-2.5 border-t border-white/[0.07] space-y-1.5">
              <span class="text-[11px] font-bold text-rose-300 block">${isAr ? 'الحسابات المحظورة' : 'Blocked Users'} (${state.userProfile.blockedUsers.length})</span>
              <div class="flex flex-wrap gap-1.5">
                ${state.userProfile.blockedUsers.map(buid => {
                  const bu = (state.publicUsers || {})[buid];
                  return `<button type="button" data-arg="${escapeHTML(buid)}" onclick="toggleBlockUser(this.dataset.arg)" class="px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25">✕ ${escapeHTML(bu?.name || buid.slice(0, 8))}</button>`;
                }).join('')}
              </div>
            </div>` : ''}
        </div>

        <button type="button" onclick="toggleSiteLang()" class="w-full surface-panel hover:border-white/25 rounded-2xl p-4 flex items-center justify-between gap-3 text-start active:scale-[0.99] transition">
          <div class="flex items-center gap-3.5 min-w-0">
            <span class="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-500/25 text-sky-300 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 5h12M9 3v2m1.048 9.5A18.022 18.022 0 016.412 9m6.088 9h7M11 21l5-10 5 10M12.751 5C11.783 10.77 8.07 15.61 3 18.129"/></svg>
            </span>
            <div class="min-w-0">
              <h3 class="text-sm font-extrabold text-white">${isAr ? 'لغة المنصة' : 'Platform Language'}</h3>
              <p class="text-[11px] text-zinc-400 mt-0.5">${isAr ? 'التبديل الفوري بين العربية والإنجليزية' : 'Switch instantly between Arabic & English'}</p>
            </div>
          </div>
          <span class="px-3 py-1 rounded-xl accent-soft-bg accent-text text-xs font-extrabold font-latin shrink-0">${isAr ? 'العربية → EN' : 'EN → عربي'}</span>
        </button>

        <div class="w-full surface-panel rounded-2xl p-4 space-y-3">
          <div class="flex items-center gap-3.5 min-w-0">
            <span class="w-10 h-10 rounded-xl accent-soft-bg border border-white/10 flex items-center justify-center shrink-0">
              <span class="w-4 h-4 rounded-full accent-bg ring-2 ring-white/25"></span>
            </span>
            <div class="min-w-0">
              <h3 class="text-sm font-extrabold text-white">${isAr ? 'لون وثيم المنصة' : 'Accent Theme'}</h3>
              <p class="text-[11px] text-zinc-400 mt-0.5">${isAr ? 'اختر اللون المميز للواجهات والأزرار' : 'Pick your signature accent color'}</p>
            </div>
          </div>
          <div class="grid grid-cols-5 gap-2">
            ${themeMeta.map(tm => `
              <button type="button" onclick="setSiteTheme('${tm.k}')" class="py-2 rounded-xl border flex flex-col items-center gap-1.5 transition active:scale-95 ${state.theme === tm.k ? 'border-white bg-white/10 text-white' : 'border-white/10 bg-[#0a0b0f] text-zinc-400 hover:text-white'}">
                <span class="w-4 h-4 rounded-full" style="background:${tm.hex}"></span>
                <span class="text-[10px] font-bold">${isAr ? tm.ar : tm.en}</span>
              </button>`).join('')}
          </div>
        </div>

        <button type="button" onclick="closeProfileSettingsMenu();openQuickUploadModal();" class="w-full surface-panel hover:border-white/25 rounded-2xl p-4 flex items-center justify-between gap-3 text-start active:scale-[0.99] transition">
          <div class="flex items-center gap-3.5 min-w-0">
            <span class="w-10 h-10 rounded-xl accent-soft-bg border border-white/10 accent-text flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M12 12V4m0 0l-4 4m4-4l4 4"/></svg>
            </span>
            <div class="min-w-0">
              <h3 class="text-sm font-extrabold text-white">${isAr ? 'رفع فصل محلي / PDF للترجمة' : 'Upload Local Chapter / PDF'}</h3>
              <p class="text-[11px] text-zinc-400 mt-0.5">${isAr ? 'افتح ملف PDF أو صور فصل مباشرة في القارئ مع المترجم الذكي' : 'Open PDF or chapter images directly in the AI reader'}</p>
            </div>
          </div>
          <span class="text-lg text-zinc-400 font-bold shrink-0">${chev}</span>
        </button>

        <button type="button" onclick="closeProfileSettingsMenu();openRandomManga();" class="w-full surface-panel hover:border-white/25 rounded-2xl p-4 flex items-center justify-between gap-3 text-start active:scale-[0.99] transition">
          <div class="flex items-center gap-3.5 min-w-0">
            <span class="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-500/25 text-violet-300 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>
            </span>
            <div class="min-w-0">
              <h3 class="text-sm font-extrabold text-white">${isAr ? 'الاختيار العشوائي (اقترح لي)' : 'Random Title Picker'}</h3>
              <p class="text-[11px] text-zinc-400 mt-0.5">${isAr ? 'محتار وش تتابع؟ نختار لك عملاً مميزاً بضغطة زر' : 'Let SAYRØ pick a great title for you instantly'}</p>
            </div>
          </div>
          <span class="text-lg text-zinc-400 font-bold shrink-0">${chev}</span>
        </button>

        <button type="button" onclick="closeProfileSettingsMenu();openSearchModal('works');" class="w-full surface-panel hover:border-white/25 rounded-2xl p-4 flex items-center justify-between gap-3 text-start active:scale-[0.99] transition">
          <div class="flex items-center gap-3.5 min-w-0">
            <span class="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/25 text-emerald-300 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path stroke-linecap="round" d="M20 20l-3.5-3.5"/></svg>
            </span>
            <div class="min-w-0">
              <h3 class="text-sm font-extrabold text-white">${isAr ? 'البحث الشامل (أعمال وأشخاص)' : 'Universal Search (Works & @People)'}</h3>
              <p class="text-[11px] text-zinc-400 mt-0.5">${isAr ? 'ابحث في الكتالوج أو عن الأعضاء باليوزر نيم' : 'Search works or find members by @username'}</p>
            </div>
          </div>
          <span class="text-lg text-zinc-400 font-bold shrink-0">${chev}</span>
        </button>

        <button type="button" onclick="closeProfileSettingsMenu();openSocialHub('dms');" class="w-full surface-panel hover:border-white/25 rounded-2xl p-4 flex items-center justify-between gap-3 text-start active:scale-[0.99] transition">
          <div class="flex items-center gap-3.5 min-w-0">
            <span class="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/25 text-amber-300 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/></svg>
            </span>
            <div class="min-w-0">
              <h3 class="text-sm font-extrabold text-white">${isAr ? 'المحادثات الخاصة والمجموعات' : 'Direct Messages & Groups'}</h3>
              <p class="text-[11px] text-zinc-400 mt-0.5">${isAr ? 'تواصل مع أصدقائك أو أنشئ مجموعة نقاش مفتوحة أو خاصة' : 'Chat privately or join open & private discussion groups'}</p>
            </div>
          </div>
          <span class="text-lg text-zinc-400 font-bold shrink-0">${chev}</span>
        </button>

        ${isCloudOwner() ? `
        <button type="button" onclick="closeProfileSettingsMenu();openOwnerModal();" class="w-full surface-panel border-amber-500/35 hover:border-amber-400/60 rounded-2xl p-4 flex items-center justify-between gap-3 text-start active:scale-[0.99] transition">
          <div class="flex items-center gap-3.5 min-w-0">
            <span class="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 text-amber-300 flex items-center justify-center text-lg shrink-0">👑</span>
            <div class="min-w-0">
              <h3 class="text-sm font-extrabold text-amber-300">${isAr ? 'لوحة تحكم المالك — SAYRØ CMS' : 'Owner CMS Panel'}</h3>
              <p class="text-[11px] text-zinc-400 mt-0.5">${isAr ? 'إدارة الأعمال، الفصول، الحلقات، وتنبيهات الأخطاء' : 'Manage works, chapters, episodes, and error logs'}</p>
            </div>
          </div>
          <span class="text-lg text-amber-300 font-bold shrink-0">${chev}</span>
        </button>` : ''}
      `;
    }


    // =========================================================================
    // 26. SAYRØ v99 SIGNATURE SUITE:
    //     • Dedicated Franchise-Grouped Search Results Page
    //     • Panel Snap Studio + Profile Panel Wall (IndexedDB)
    //     • Anime -> Manga Continuation Bridge
    //     • Cast & Seiyuu Explorer (AniList Cached)
    //     • Ambient Reading Soundscapes (Zero-Data Web Audio)
    //     • SAYRØ Arena 1v1 Tournaments + Bracket Poster
    //     • Theory & Moment Vault (Page & Timestamp Bookmarks)
    //     • Mood & Time Concierge (3-Tap Recommender)
    //     • SAYRØ Wrapped (5-Slide Story + Shareable Poster)
    // =========================================================================

    // ---- A. DEDICATED FRANCHISE-GROUPED SEARCH RESULTS PAGE ----
    const searchResultsState = { query: '', format: 'all' };

    function submitFullSearchPage(e) {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      const inp = document.getElementById('instant-search-input');
      const q = ((inp && inp.value) || '').trim();
      if (inp) inp.blur();
      if (searchModalTab === 'people') {
        renderInstantSearch();
        return;
      }
      if (!q) {
        showToast(state.lang === 'ar' ? 'اكتب اسم أنمي أو مانجا للبحث أولاً' : 'Type a title to search first');
        return;
      }
      recordRecentSearch(q);
      closeSearchModal();
      openSearchResultsPage(q, 'all');
    }

    function openSearchResultsPage(query, fmt = 'all') {
      searchResultsState.query = String(query || '').trim();
      searchResultsState.format = fmt || 'all';
      const ov = document.getElementById('search-results-overlay');
      if (!ov) return;
      const isAr = state.lang === 'ar';
      const isRtlDir = document.documentElement.dir === 'rtl';
      const arrow = isRtlDir ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7';
      const backBtn = document.getElementById('sr-back-btn');
      if (backBtn) backBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${arrow}"/></svg><span>${t('back')}</span>`;
      const goBtn = document.getElementById('sr-go-btn');
      if (goBtn) goBtn.textContent = isAr ? 'بحث' : 'Search';
      const qInp = document.getElementById('sr-query-input');
      if (qInp) {
        qInp.value = searchResultsState.query;
        qInp.placeholder = t('searchPlaceholder');
      }
      ov.classList.remove('hidden');
      ov.scrollTop = 0;
      lockBodyScroll();
      renderSearchResultsPage();
    }

    function closeSearchResultsPage() {
      const ov = document.getElementById('search-results-overlay');
      if (ov) ov.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    function submitSearchResultsInline(e) {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      const qInp = document.getElementById('sr-query-input');
      if (qInp) {
        searchResultsState.query = (qInp.value || '').trim();
        if (searchResultsState.query) recordRecentSearch(searchResultsState.query);
        qInp.blur();
      }
      renderSearchResultsPage();
    }

    function onSearchResultsInput(val) {
      searchResultsState.query = String(val || '');
      renderSearchResultsPage();
    }

    function setSearchResultsFormat(fmt) {
      searchResultsState.format = fmt || 'all';
      renderSearchResultsPage();
    }

    function renderSearchResultsPage() {
      const body = document.getElementById('search-results-body');
      if (!body) return;
      const isAr = state.lang === 'ar';
      const q = (searchResultsState.query || '').trim();
      const fmt = searchResultsState.format || 'all';
      const all = getAllManga();
      const rawMatches = q ? sortSearchMatchesSmart(all.filter(m => smartMatches(m, q)), q) : all.slice(0, 40);

      const cntAll = rawMatches.length;
      const cntAnime = rawMatches.filter(m => m.format === 'anime').length;
      const cntManga = rawMatches.filter(m => m.format === 'manga').length;
      const cntManhwa = rawMatches.filter(m => m.format === 'manhwa').length;

      const pillsEl = document.getElementById('sr-format-pills');
      if (pillsEl) {
        const tabs = [
          ['all', `${t('all')} (${cntAll})`],
          ['anime', `${isAr ? '🎬 أنمي' : '🎬 Anime'} (${cntAnime})`],
          ['manga', `${isAr ? '📖 مانجا' : '📖 Manga'} (${cntManga})`],
          ['manhwa', `${isAr ? '📱 مانهوا' : '📱 Manhwa'} (${cntManhwa})`]
        ];
        pillsEl.innerHTML = tabs.map(([k, lbl]) => `
          <button type="button" onclick="setSearchResultsFormat('${k}')" class="px-3 py-1 rounded-full text-[11px] font-extrabold border transition active:scale-95 ${fmt === k ? 'accent-bg border-transparent text-white shadow' : 'bg-[#12141c] border-white/10 text-zinc-300 hover:text-white'}">${lbl}</button>`).join('');
      }

      const filtered = fmt === 'all' ? rawMatches : rawMatches.filter(m => m.format === fmt);
      const badge = document.getElementById('sr-count-badge');
      if (badge) badge.textContent = `${filtered.length} ${t('works')}`;

      if (!filtered.length) {
        body.innerHTML = `
          <div class="surface-panel rounded-3xl p-10 text-center space-y-3">
            <div class="w-14 h-14 mx-auto rounded-2xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-2xl">🔍</div>
            <p class="text-sm font-extrabold text-white">${t('noResults')}</p>
            <p class="text-xs text-zinc-400">${isAr ? 'جرّب البحث بالاسم الإنجليزي أو جزء أقصر من الاسم.' : 'Try searching by English title or a shorter keyword.'}</p>
          </div>`;
        return;
      }

      const clrBtn = document.getElementById('sr-clear-btn');
      if (clrBtn) clrBtn.classList.toggle('hidden', !q);

      // Build ONE relevance-ordered stream of blocks so exact matches ALWAYS appear FIRST at the very top!
      const blocks = [];
      const visitedIds = new Set();

      for (const m of filtered) {
        if (visitedIds.has(m.id)) continue;
        const fullChain = getFranchiseWatchOrder(m);
        const chainFiltered = fullChain.filter(x => fmt === 'all' || x.format === fmt);
        if (chainFiltered.length >= 2) {
          chainFiltered.forEach(x => visitedIds.add(x.id));
          blocks.push({ type: 'chain', lead: chainFiltered[0], items: chainFiltered });
        } else {
          visitedIds.add(m.id);
          const lastBlock = blocks[blocks.length - 1];
          if (lastBlock && lastBlock.type === 'grid') lastBlock.items.push(m);
          else blocks.push({ type: 'grid', items: [m] });
        }
      }

      body.innerHTML = blocks.map(blk => {
        if (blk.type === 'chain') {
          const yrs = blk.items.map(x => Number(x.year || 0)).filter(y => y > 1900);
          const ySpan = yrs.length >= 2 && Math.min(...yrs) !== Math.max(...yrs) ? `${Math.min(...yrs)} – ${Math.max(...yrs)}` : (yrs[0] || '');
          return `
            <section class="obsidian-capsule rounded-3xl p-4 sm:p-5 space-y-3.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="min-w-0">
                  <h3 class="text-sm sm:text-base font-extrabold text-white flex items-center gap-2 truncate">
                    <span class="w-1.5 h-5 rounded-full accent-bg shrink-0"></span>
                    <span class="truncate">${escapeHTML(loc(blk.lead.title))}</span>
                  </h3>
                  <p class="text-[11px] text-zinc-400 font-semibold mt-0.5">${isAr ? `سلسلة مرتّبة زمنياً حسب ترتيب المشاهدة (${blk.items.length} أجزاء)${ySpan ? ' • ' + ySpan : ''}` : `Chronological Watch Order (${blk.items.length} parts)${ySpan ? ' • ' + ySpan : ''}`}</p>
                </div>
                <span class="px-2.5 py-1 rounded-full accent-soft-bg border accent-border/35 text-[10.5px] font-black accent-text font-latin shrink-0">${blk.items.length} ${isAr ? 'أجزاء' : 'Parts'}</span>
              </div>
              <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                ${blk.items.map((item, idx) => {
                  const role = classifyFranchiseRole(item);
                  const roleTxt = isAr ? role.badgeAr : role.badgeEn;
                  return `
                    <div class="relative">
                      <span class="absolute -top-2 start-2 z-20 px-2 py-0.5 rounded-full accent-bg text-white text-[10px] font-black font-latin shadow-lg ring-2 ring-[#0a0b0f]">#${idx + 1} • ${escapeHTML(roleTxt)}</span>
                      ${mangaCardHTML(item, false)}
                    </div>`;
                }).join('')}
              </div>
            </section>`;
        }
        return `<section class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">${blk.items.map(m => mangaCardHTML(m, false)).join('')}</section>`;
      }).join('');
    }

    // ---- B. PANEL SNAP STUDIO + PROFILE PANEL WALL (IndexedDB) ----
    let cachedPanelSnapsCount = 0;
    const panelSnapState = {
      mangaId: '', chapterId: '', chapterNum: '', pageNum: 1,
      workTitle: '', srcUrl: '', imgObj: null, tainted: false,
      crop: 'center', panY: 50, style: 'obsidian', quote: ''
    };

    async function refreshPanelSnapsCount() {
      try {
        const list = await idbGetAll('panelSnaps');
        cachedPanelSnapsCount = Array.isArray(list) ? list.length : 0;
        const el = document.getElementById('prof-panels-cnt');
        if (el) el.textContent = String(cachedPanelSnapsCount);
      } catch {}
    }

    function openPanelSnapStudio() {
      const src = readerState.pages && readerState.pages[readerState.page - 1];
      if (!src) {
        showToast(state.lang === 'ar' ? 'لا توجد صفحة مفتوحة لالتقاطها حالياً' : 'No active page to capture', 'danger');
        return;
      }
      stopReaderAutoScroll();
      const work = getAllManga().find(w => w.id === readerState.mangaId);
      Object.assign(panelSnapState, {
        mangaId: readerState.mangaId || '',
        chapterId: readerState.chapterId || '',
        chapterNum: String(readerState.chapterNumber || ''),
        pageNum: Number(readerState.page || 1),
        workTitle: work ? loc(work.title) : (document.getElementById('reader-manga-title')?.textContent || 'SAYRØ'),
        srcUrl: src,
        imgObj: null,
        tainted: false,
        crop: 'center',
        panY: 50,
        style: 'obsidian',
        quote: ''
      });
      document.getElementById('panel-snap-modal')?.classList.remove('hidden');
      renderPanelSnapModalUI();
      loadPanelSnapImage();
    }

    function closePanelSnapStudio() {
      document.getElementById('panel-snap-modal')?.classList.add('hidden');
    }

    async function loadPanelSnapImage() {
      const url = sanitizeURL(panelSnapState.srcUrl);
      panelSnapState.loading = true;
      renderPanelSnapCanvas();
      if (!url) {
        panelSnapState.loading = false;
        panelSnapState.imgObj = null;
        panelSnapState.tainted = true;
        renderPanelSnapCanvas();
        return;
      }
      const loaded = await loadCanvasImageSafe(url, 6500);
      panelSnapState.loading = false;
      if (loaded) {
        panelSnapState.imgObj = loaded;
        panelSnapState.tainted = false;
      } else {
        panelSnapState.imgObj = null;
        panelSnapState.tainted = true;
      }
      renderPanelSnapCanvas();
    }

    function setPanelSnapCrop(mode) { panelSnapState.crop = mode; renderPanelSnapModalUI(); renderPanelSnapCanvas(); }
    function setPanelSnapPan(val) { panelSnapState.panY = Number(val) || 50; renderPanelSnapCanvas(); }
    function setPanelSnapStyle(st) { panelSnapState.style = st; renderPanelSnapModalUI(); renderPanelSnapCanvas(); }
    function setPanelSnapQuote(val) { panelSnapState.quote = String(val || '').slice(0, 140); renderPanelSnapCanvas(); }

    function renderPanelSnapModalUI() {
      const body = document.getElementById('panel-snap-body');
      if (!body) return;
      const isAr = state.lang === 'ar';
      const tEl = document.getElementById('psnap-title');
      const sEl = document.getElementById('psnap-sub');
      if (tEl) tEl.textContent = isAr ? '📸 استوديو لقطة البانل' : '📸 Panel Snap Studio';
      if (sEl) sEl.textContent = isAr ? `الفصل ${panelSnapState.chapterNum} • الصفحة ${panelSnapState.pageNum}` : `Ch. ${panelSnapState.chapterNum} • Page ${panelSnapState.pageNum}`;

      const crops = [
        ['full', isAr ? 'الصفحة كاملة' : 'Full'],
        ['top', isAr ? 'أعلى البانل' : 'Top'],
        ['center', isAr ? 'المنتصف' : 'Center'],
        ['bottom', isAr ? 'أسفل البانل' : 'Bottom']
      ];
      const styles = [
        ['obsidian', isAr ? 'أوبسيديان داكن' : 'Obsidian Ink'],
        ['crimson', isAr ? 'ضربة سايرو' : 'Crimson Slash'],
        ['gallery', isAr ? 'معرض تحريري' : 'Editorial']
      ];
      body.innerHTML = `
        <div class="relative rounded-2xl overflow-hidden border border-white/10 bg-[#07080c] flex items-center justify-center min-h-[260px]">
          <div id="psnap-loading" class="hidden absolute inset-0 bg-black/70 backdrop-blur-sm flex flex-col items-center justify-center gap-2 z-20">
            <div class="w-7 h-7 rounded-full border-2 border-white/20 border-t-white animate-spin"></div>
            <span class="text-xs font-bold text-zinc-200">${isAr ? 'جاري تجهيز صورة البانل...' : 'Preparing manga panel...'}</span>
          </div>
          <canvas id="panel-snap-canvas" class="max-w-full max-h-[46vh] w-auto h-auto block shadow-2xl"></canvas>
          <div id="psnap-live-fallback" class="hidden w-full p-3 space-y-2.5"></div>
        </div>
        <div id="psnap-cors-note" class="hidden p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-[11px] text-amber-200 font-semibold leading-relaxed"></div>
        <div class="space-y-3 text-xs">
          <div class="space-y-1.5">
            <span class="text-[11px] font-bold text-zinc-400 block">${isAr ? 'تركيز اللقطة:' : 'Crop Focus:'}</span>
            <div class="grid grid-cols-4 gap-1.5">
              ${crops.map(([k, lbl]) => `<button type="button" onclick="setPanelSnapCrop('${k}')" class="py-1.5 px-2 rounded-xl text-[11px] font-extrabold border transition active:scale-95 ${panelSnapState.crop === k ? 'accent-bg border-transparent text-white' : 'bg-[#0a0b0f] border-white/10 text-zinc-300'}">${lbl}</button>`).join('')}
            </div>
          </div>
          ${panelSnapState.crop !== 'full' ? `
            <div class="space-y-1">
              <div class="flex items-center justify-between text-[11px] text-zinc-400 font-bold"><span>${isAr ? 'تحريك الإطار عمودياً' : 'Vertical Pan'}</span><span class="font-latin">${panelSnapState.panY}%</span></div>
              <input type="range" min="0" max="100" value="${panelSnapState.panY}" oninput="setPanelSnapPan(this.value)" class="w-full rdr-scrubber" />
            </div>` : ''}
          <div class="space-y-1.5">
            <span class="text-[11px] font-bold text-zinc-400 block">${isAr ? 'نمط البطاقة:' : 'Card Frame:'}</span>
            <div class="grid grid-cols-3 gap-1.5">
              ${styles.map(([k, lbl]) => `<button type="button" onclick="setPanelSnapStyle('${k}')" class="py-1.5 px-2 rounded-xl text-[11px] font-extrabold border transition active:scale-95 ${panelSnapState.style === k ? 'accent-bg border-transparent text-white' : 'bg-[#0a0b0f] border-white/10 text-zinc-300'}">${lbl}</button>`).join('')}
            </div>
          </div>
          <input type="text" value="${escapeHTML(panelSnapState.quote)}" oninput="setPanelSnapQuote(this.value)" maxlength="140" placeholder="${escapeHTML(isAr ? 'اقتباس أو تعليق اختياري يظهر على البطاقة...' : 'Optional quote or caption on the card...')}" class="w-full bg-[#0a0b0f] border border-white/12 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-white/30" />
          <div class="grid grid-cols-3 gap-2 pt-1">
            <button type="button" onclick="savePanelSnapToWall()" class="py-2.5 px-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-xs font-extrabold active:scale-95">🖼️ ${isAr ? 'لجداري' : 'Panel Wall'}</button>
            <button type="button" onclick="downloadPanelSnap()" class="py-2.5 px-2 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/15 text-white text-xs font-extrabold active:scale-95">⬇️ ${isAr ? 'حفظ PNG' : 'Save PNG'}</button>
            <button type="button" onclick="sharePanelSnap()" class="py-2.5 px-2 rounded-xl accent-bg text-white text-xs font-extrabold active:scale-95 shadow">🚀 ${isAr ? 'مشاركة' : 'Share'}</button>
          </div>
        </div>`;
    }

    function renderPanelSnapCanvas() {
      const canvas = document.getElementById('panel-snap-canvas');
      const loader = document.getElementById('psnap-loading');
      const liveFb = document.getElementById('psnap-live-fallback');
      if (!canvas) return;
      if (loader) loader.classList.toggle('hidden', !panelSnapState.loading);
      const corsNote = document.getElementById('psnap-cors-note');

      // If remote CDN blocked both CORS & proxy, show REAL live <img> editorial card (NEVER blank box!)
      if (!panelSnapState.loading && !panelSnapState.imgObj && panelSnapState.tainted && sanitizeURL(panelSnapState.srcUrl) && liveFb) {
        canvas.classList.add('hidden');
        liveFb.classList.remove('hidden');
        const posY = panelSnapState.crop === 'top' ? '10%' : (panelSnapState.crop === 'bottom' ? '90%' : `${panelSnapState.panY}%`);
        const objFit = panelSnapState.crop === 'full' ? 'object-contain' : 'object-cover';
        const frameBorder = panelSnapState.style === 'crimson' ? 'border-rose-500/55 bg-gradient-to-b from-[#1a0810] to-[#090a10]' : 'border-white/15 bg-[#0a0b10]';
        const handle = (state.userProfile && state.userProfile.username) ? '@' + state.userProfile.username : (getActiveUser()?.name || 'SAYRØ');
        liveFb.innerHTML = `
          <div class="rounded-2xl border ${frameBorder} p-3 space-y-2.5 shadow-2xl">
            <div class="flex items-center justify-between text-[10px] font-latin text-zinc-400">
              <span class="font-extrabold text-white tracking-widest">SAYR<span class="accent-text">Ø</span></span>
              <span>Ch. ${escapeHTML(panelSnapState.chapterNum)} • P.${escapeHTML(panelSnapState.pageNum)}</span>
            </div>
            <div class="w-full h-[270px] rounded-xl overflow-hidden bg-black border border-white/10">
              <img src="${safeAttrURL(panelSnapState.srcUrl)}" alt="" referrerpolicy="no-referrer" class="w-full h-full ${objFit}" style="object-position:50% ${posY}" />
            </div>
            ${panelSnapState.quote.trim() ? `<p class="text-xs sm:text-sm font-extrabold text-white text-center px-2 leading-relaxed">"${escapeHTML(panelSnapState.quote.trim())}"</p>` : ''}
            <div class="flex items-center justify-between pt-2 border-t border-white/10 text-[11px]">
              <span class="font-extrabold text-white truncate">${escapeHTML(panelSnapState.workTitle)}</span>
              <span class="font-latin font-bold accent-text shrink-0">${escapeHTML(handle)}</span>
            </div>
          </div>`;
        if (corsNote) {
          corsNote.textContent = state.lang === 'ar'
            ? 'ℹ️ خادم الفصل يمنع تصدير البيكسلات برمجياً، لكن اللقطة ظاهرة أمامك بجودتها الكاملة — يمكنك التقاطها (Screenshot) أو حفظ بطاقة الاقتباس.'
            : 'ℹ️ The image host restricts programmatic pixel export, so we rendered the live panel above for instant screenshot.';
          corsNote.classList.remove('hidden');
        }
        return;
      }

      canvas.classList.remove('hidden');
      if (liveFb) liveFb.classList.add('hidden');
      const W = 900;
      const H = panelSnapState.quote.trim() ? 1140 : 1040;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const isCrimson = panelSnapState.style === 'crimson';
      const isGallery = panelSnapState.style === 'gallery';

      // Backdrop
      const bg = ctx.createLinearGradient(0, 0, W, H);
      if (isCrimson) { bg.addColorStop(0, '#1a0810'); bg.addColorStop(0.5, '#0b0c12'); bg.addColorStop(1, '#12070d'); }
      else if (isGallery) { bg.addColorStop(0, '#141620'); bg.addColorStop(1, '#090a0f'); }
      else { bg.addColorStop(0, '#0a0b10'); bg.addColorStop(1, '#050609'); }
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      // Frame border
      ctx.strokeStyle = isCrimson ? 'rgba(244,63,94,0.55)' : 'rgba(255,255,255,0.14)';
      ctx.lineWidth = 3;
      ctx.strokeRect(22, 22, W - 44, H - 44);

      // Top editorial brand strip
      ctx.fillStyle = '#f4f4f5';
      ctx.font = '700 24px "Space Grotesk", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('SAYRØ', 52, 68);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(148, 56, 28, 3);
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '700 20px "Cairo", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`Ch. ${panelSnapState.chapterNum} • P.${panelSnapState.pageNum}`, W - 52, 68);

      // Panel viewport rectangle
      const padX = 48, topY = 96;
      const panelW = W - padX * 2;
      const panelH = panelSnapState.quote.trim() ? 760 : 790;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(padX, topY, panelW, panelH, 20);
      ctx.clip();
      ctx.fillStyle = '#11131c';
      ctx.fillRect(padX, topY, panelW, panelH);

      if (panelSnapState.imgObj && panelSnapState.imgObj.naturalWidth > 0) {
        if (corsNote) corsNote.classList.add('hidden');
        const img = panelSnapState.imgObj;
        const iw = img.naturalWidth, ih = img.naturalHeight;
        if (panelSnapState.crop === 'full') {
          const sc = Math.min(panelW / iw, panelH / ih);
          const dw = iw * sc, dh = ih * sc;
          ctx.drawImage(img, padX + (panelW - dw) / 2, topY + (panelH - dh) / 2, dw, dh);
        } else {
          const sc = panelW / iw;
          const dh = ih * sc;
          let frac = panelSnapState.panY / 100;
          if (panelSnapState.crop === 'top' && panelSnapState.panY === 50) frac = 0.08;
          else if (panelSnapState.crop === 'bottom' && panelSnapState.panY === 50) frac = 0.92;
          const maxShift = Math.max(0, dh - panelH);
          const dy = topY - maxShift * frac;
          ctx.drawImage(img, padX, dy, panelW, dh);
        }
      } else {
        if (corsNote) {
          corsNote.textContent = state.lang === 'ar'
            ? 'ℹ️ مصدر الصورة الخارجي يمنع قص البيكسلات (CORS) — يمكنك كتابة اقتباس لتصميم بطاقة اقتباس تحريرية أنيقة.'
            : 'ℹ️ External image host blocks canvas pixels (CORS) — add a quote to create a clean editorial quote card.';
          corsNote.classList.remove('hidden');
        }
        ctx.fillStyle = 'rgba(244,63,94,0.12)';
        ctx.fillRect(padX, topY, panelW, panelH);
        ctx.fillStyle = '#e4e4e7';
        ctx.font = '800 38px "Cairo", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(panelSnapState.workTitle, W / 2, topY + panelH / 2 - 14);
        ctx.fillStyle = '#a1a1aa';
        ctx.font = '700 24px "Cairo", sans-serif';
        ctx.fillText(`Ch. ${panelSnapState.chapterNum} • Page ${panelSnapState.pageNum}`, W / 2, topY + panelH / 2 + 34);
      }
      ctx.restore();

      // Quote block if provided
      let footerTop = topY + panelH + 46;
      if (panelSnapState.quote.trim()) {
        ctx.fillStyle = '#ffffff';
        ctx.font = '700 28px "Cairo", "Tajawal", sans-serif';
        ctx.textAlign = 'center';
        const qText = `"${panelSnapState.quote.trim()}"`;
        const words = qText.split(/\s+/);
        let line = '', lines = [];
        for (const w of words) {
          const test = line ? `${line} ${w}` : w;
          if (ctx.measureText(test).width > panelW - 40 && line) { lines.push(line); line = w; }
          else line = test;
        }
        if (line) lines.push(line);
        lines.slice(0, 2).forEach((ln, i) => ctx.fillText(ln, W / 2, topY + panelH + 54 + i * 40));
        footerTop = topY + panelH + 150;
      }

      // Editorial bottom footer
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(padX, footerTop - 16); ctx.lineTo(W - padX, footerTop - 16); ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 26px "Cairo", sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(panelSnapState.workTitle.slice(0, 38), W - padX, footerTop + 26);

      const handle = (state.userProfile && state.userProfile.username) ? '@' + state.userProfile.username : (getActiveUser()?.name || 'SAYRØ');
      ctx.fillStyle = '#f43f5e';
      ctx.font = '700 22px "Space Grotesk", "Cairo", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(handle, padX, footerTop + 26);
    }

    function exportPanelSnapDataUrl(mime = 'image/png', quality = 0.92) {
      const c = document.getElementById('panel-snap-canvas');
      if (!c) return '';
      try { return c.toDataURL(mime, quality); } catch { return ''; }
    }

    function downloadPanelSnap() {
      const url = exportPanelSnapDataUrl('image/png', 0.95);
      if (!url) { showToast(state.lang === 'ar' ? 'تعذر تصدير الصورة بسبب حماية المصدر' : 'Export blocked by image CORS', 'danger'); return; }
      const a = document.createElement('a');
      a.href = url;
      a.download = `sayro-panel-${panelSnapState.mangaId || 'snap'}-ch${panelSnapState.chapterNum}-p${panelSnapState.pageNum}.png`;
      a.click();
      showToast(state.lang === 'ar' ? '✓ تم حفظ لقطة البانل في جهازك!' : '✓ Panel snap saved!');
    }

    async function sharePanelSnap() {
      const url = exportPanelSnapDataUrl('image/png', 0.92);
      if (!url) { downloadPanelSnap(); return; }
      try {
        const res = await fetch(url);
        const blob = await res.blob();
        const file = new File([blob], `sayro-panel-ch${panelSnapState.chapterNum}.png`, { type: 'image/png' });
        if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
          await navigator.share({ title: `${panelSnapState.workTitle} — SAYRØ`, files: [file] });
          return;
        }
      } catch {}
      downloadPanelSnap();
    }

    async function savePanelSnapToWall() {
      const dataUrl = exportPanelSnapDataUrl('image/jpeg', 0.84);
      if (!dataUrl) {
        showToast(state.lang === 'ar' ? 'تعذر حفظ اللقطة بسبب قيود المصدر' : 'Could not save panel snap', 'danger');
        return;
      }
      try {
        await idbPut('panelSnaps', {
          id: 'snap_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
          mangaId: panelSnapState.mangaId,
          chapterId: panelSnapState.chapterId,
          chapterNum: panelSnapState.chapterNum,
          pageNum: panelSnapState.pageNum,
          workTitle: panelSnapState.workTitle,
          quote: panelSnapState.quote.trim(),
          dataUrl,
          ts: Date.now()
        });
        await refreshPanelSnapsCount();
        showToast(state.lang === 'ar' ? '🖼️ تم تثبيت اللقطة في جدار اللقطات بحسابك!' : '🖼️ Saved to your Profile Panel Wall!');
        closePanelSnapStudio();
      } catch {
        showToast(state.lang === 'ar' ? 'تعذر الحفظ في جدار اللقطات' : 'Failed to save to Panel Wall', 'danger');
      }
    }

    async function renderProfilePanelWall() {
      const host = document.getElementById('profile-panel-wall-host');
      if (!host) return;
      const isAr = state.lang === 'ar';
      let snaps = [];
      try { snaps = (await idbGetAll('panelSnaps')).sort((a, b) => (b.ts || 0) - (a.ts || 0)); } catch {}
      cachedPanelSnapsCount = snaps.length;
      const cntEl = document.getElementById('prof-panels-cnt');
      if (cntEl) cntEl.textContent = String(snaps.length);

      if (!snaps.length) {
        host.innerHTML = `
          <div class="text-center py-10 space-y-3">
            <div class="w-14 h-14 mx-auto rounded-2xl accent-soft-bg border accent-border/35 flex items-center justify-center text-2xl">📸</div>
            <h3 class="text-sm font-extrabold text-white">${isAr ? 'جدار اللقطات فارغ حالياً' : 'Your Panel Wall is Empty'}</h3>
            <p class="text-xs text-zinc-400 max-w-sm mx-auto leading-relaxed">${isAr ? 'أثناء قراءة أي فصل مانجا أو مانهوا، اضغط أيقونة الكاميرا 📸 في أعلى القارئ لتصميم بطاقة بانل فخمة وتثبيتها هنا.' : 'While reading any manga chapter, tap the 📸 camera icon in the reader bar to capture & frame your favorite panels here.'}</p>
          </div>`;
        return;
      }
      host.innerHTML = `
        <div class="space-y-4">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm sm:text-base font-extrabold text-white">📸 ${isAr ? 'جدار اللقطات المحفوظة' : 'Saved Panel Wall'} <span class="text-zinc-400 font-latin">(${snaps.length})</span></h3>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            ${snaps.map(s => `
              <div class="rounded-2xl overflow-hidden bg-[#0a0b0f] border border-white/10 flex flex-col">
                <img src="${safeAttrURL(s.dataUrl)}" alt="${escapeHTML(s.workTitle)}" class="w-full h-auto block" />
                <div class="p-3 flex items-center justify-between gap-2 border-t border-white/[0.08]">
                  <div class="min-w-0">
                    <p class="text-xs font-extrabold text-white truncate">${escapeHTML(s.workTitle)}</p>
                    <p class="text-[10px] text-zinc-400 font-latin">Ch. ${escapeHTML(s.chapterNum)} • P.${escapeHTML(s.pageNum)}</p>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" data-arg="${escapeHTML(s.id)}" onclick="downloadSavedPanelSnap(this.dataset.arg)" class="px-2.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/15 text-white text-[11px] font-bold">⬇️</button>
                    <button type="button" data-arg="${escapeHTML(s.id)}" onclick="deletePanelSnapFromWall(this.dataset.arg)" class="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[11px] font-bold">🗑️</button>
                  </div>
                </div>
              </div>`).join('')}
          </div>
        </div>`;
    }

    async function downloadSavedPanelSnap(id) {
      try {
        const list = await idbGetAll('panelSnaps');
        const snap = list.find(x => x.id === id);
        if (!snap || !snap.dataUrl) return;
        const a = document.createElement('a');
        a.href = snap.dataUrl;
        a.download = `sayro-panel-${snap.chapterNum || '1'}.jpg`;
        a.click();
      } catch {}
    }

    async function deletePanelSnapFromWall(id) {
      try {
        await idbDelete('panelSnaps', id);
        await refreshPanelSnapsCount();
        renderProfilePanelWall();
        showToast(state.lang === 'ar' ? 'تم حذف اللقطة من الجدار' : 'Removed from Panel Wall');
      } catch {}
    }

    // ---- C. ANIME -> MANGA CONTINUATION BRIDGE ----
    const CURATED_MANGA_BRIDGES = {
      // By AniList Anime ID -> { ch, vol, noteAr, noteEn }
      16498: { ch: 34, noteAr: 'ينتهي الموسم 1 عند الفصل 33 — ابدأ من 34', noteEn: 'S1 ends at Ch. 33 — start Ch. 34' },
      20958: { ch: 51, noteAr: 'ينتهي الموسم 2 عند الفصل 50 — ابدأ من 51', noteEn: 'S2 ends at Ch. 50 — start Ch. 51' },
      99147: { ch: 91, noteAr: 'ينتهي الموسم 3 عند الفصل 90 — ابدأ من 91', noteEn: 'S3 ends at Ch. 90 — start Ch. 91' },
      113415: { ch: 64, noteAr: 'ينتهي الموسم 1 من جوجوتسو عند الفصل 63', noteEn: 'JJK S1 ends at Ch. 63' },
      145064: { ch: 138, noteAr: 'بعد آرك شيبويا — أكمل من الفصل 138', noteEn: 'After Shibuya — continue at Ch. 138' },
      151807: { ch: 46, noteAr: 'ينتهي الموسم 1 من سولو ليفلينغ عند الفصل 45', noteEn: 'Solo Leveling S1 ends at Ch. 45' },
      176496: { ch: 111, noteAr: 'بعد جزيرة جيجو — أكمل المانهوا من الفصل 111', noteEn: 'After Jeju Island — continue at Ch. 111' },
      101348: { ch: 55, noteAr: 'ينتهي الموسم 1 من فينلاند عند الفصل 54', noteEn: 'Vinland S1 ends at Ch. 54' },
      136430: { ch: 101, noteAr: 'بعد آرك المزرعة — أكمل المانجا من الفصل 101', noteEn: 'After Farmland — continue at Ch. 101' },
      127230: { ch: 39, noteAr: 'ينتهي الموسم 1 من رجل المنشار عند الفصل 38', noteEn: 'Chainsaw Man S1 ends at Ch. 38' },
      11061: { ch: 340, noteAr: 'بعد نهاية أنمي القناص 2011 — أكمل من الفصل 340 (القارة المظلمة)', noteEn: 'After HxH 2011 — continue at Ch. 340' },
      101921: { ch: 46, noteAr: 'كاغويا-ساما الموسم 1 — أكمل من الفصل 46', noteEn: 'Kaguya-sama S1 — continue at Ch. 46' },
      112641: { ch: 92, noteAr: 'كاغويا-ساما الموسم 2 — أكمل من الفصل 92', noteEn: 'Kaguya-sama S2 — continue at Ch. 92' },
      125367: { ch: 138, noteAr: 'كاغويا-ساما الموسم 3 — أكمل من الفصل 138', noteEn: 'Kaguya-sama S3 — continue at Ch. 138' },
      105333: { ch: 61, noteAr: 'دكتور ستون الموسم 1 — أكمل من الفصل 61', noteEn: 'Dr. Stone S1 — continue at Ch. 61' },
      113936: { ch: 84, noteAr: 'دكتور ستون: ستون وارز — أكمل من الفصل 84', noteEn: 'Stone Wars — continue at Ch. 84' },
      101922: { ch: 54, noteAr: 'قاتل الشياطين الموسم 1 — أكمل من الفصل 54', noteEn: 'Demon Slayer S1 — continue at Ch. 54' },
      142329: { ch: 98, noteAr: 'بعد حي الترفيه — أكمل من الفصل 98', noteEn: 'After Entertainment District — Ch. 98' },
      145139: { ch: 128, noteAr: 'بعد قرية السيافين — أكمل من الفصل 128', noteEn: 'After Swordsmith Village — Ch. 128' },
      166240: { ch: 140, noteAr: 'بعد تدريب الهاشيرا — أكمل القلعة اللانهائية من الفصل 140', noteEn: 'After Hashira Training — Ch. 140' },
      137822: { ch: 95, noteAr: 'بلو لوك الموسم 1 — أكمل من الفصل 95', noteEn: 'Blue Lock S1 — continue at Ch. 95' },
      154587: { ch: 61, noteAr: 'فريرين الموسم 1 — أكمل المانجا من الفصل 61', noteEn: 'Frieren S1 — continue at Ch. 61' },
      171018: { ch: 34, noteAr: 'داندادان الموسم 1 — أكمل المانجا من الفصل 34', noteEn: 'Dandadan S1 — continue at Ch. 34' },
      153518: { ch: 40, noteAr: 'طعام الزنزانة الموسم 1 — أكمل المانجا من الفصل 53', noteEn: 'Dungeon Meshi S1 — continue at Ch. 53' },
      128893: { ch: 40, noteAr: 'ماي دريس أب دارلينغ الموسم 1 — أكمل من الفصل 40', noteEn: 'Dress-Up Darling S1 — Ch. 40' },
      20605: { ch: 67, noteAr: 'طوكيو غول الموسم 1 — يُنصح بالقراءة من الفصل 67 (أو البداية)', noteEn: 'Tokyo Ghoul S1 — Ch. 67' }
    };

    function getAnimeMangaBridge(anime) {
      if (!anime || anime.format !== 'anime') return null;
      const customCh = Number((state.customMangaBridges && state.customMangaBridges[anime.id]) || anime.mangaBridgeChapter || 0);
      const curated = anime.anilistId ? CURATED_MANGA_BRIDGES[Number(anime.anilistId)] : null;
      const adaptations = getRelatedAdaptations(anime).filter(x => x && x.format !== 'anime');
      const targetManga = adaptations[0] || null;
      if (!customCh && !curated && !targetManga) return null;
      const ch = customCh || (curated ? curated.ch : 1);
      return {
        ch,
        isCustom: Boolean(customCh),
        noteAr: customCh ? `نقطة الانتقال المحفوظة: ابدأ القراءة من الفصل ${customCh}` : (curated ? curated.noteAr : `أكمل الأحداث في المانجا من الفصل ${ch}`),
        noteEn: customCh ? `Saved continuation point: start reading at Chapter ${customCh}` : (curated ? curated.noteEn : `Continue the story in the manga at Chapter ${ch}`),
        targetManga
      };
    }

    function renderAnimeMangaBridgeHTML(anime, compact = false) {
      if (!anime || anime.format !== 'anime') return '';
      const info = getAnimeMangaBridge(anime);
      const isAr = state.lang === 'ar';
      if (!info) return '';
      const hasTarget = Boolean(info.targetManga);
      return `
        <div class="${compact ? 'mt-3 p-3.5' : 'px-5 sm:px-8 py-4 border-t border-white/[0.08]'}">
          <div class="rounded-2xl p-3.5 sm:p-4 bg-gradient-to-br from-emerald-500/[0.11] via-[#111520] to-sky-500/[0.08] border border-emerald-400/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <span class="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 flex items-center justify-center text-lg shrink-0">📖</span>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-xs sm:text-sm font-extrabold text-white">${isAr ? 'أين أكمّل القصة في المانجا؟' : 'Where to Continue in the Manga?'}</span>
                  <span class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10.5px] font-black font-latin">${isAr ? `الفصل ${info.ch}` : `Ch. ${info.ch}`}</span>
                </div>
                <p class="text-[11px] text-zinc-300 mt-0.5 leading-snug">${escapeHTML(isAr ? info.noteAr : info.noteEn)}</p>
              </div>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              ${hasTarget ? `<button type="button" data-a="${escapeHTML(anime.id)}" data-ch="${info.ch}" onclick="jumpFromAnimeToMangaBridge(this.dataset.a, Number(this.dataset.ch))" class="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 text-xs font-black active:scale-95 transition">${isAr ? `اقرأ الفصل ${info.ch} →` : `Read Ch. ${info.ch} →`}</button>` : ''}
              <button type="button" data-arg="${escapeHTML(anime.id)}" onclick="toggleMangaBridgeEditor(this.dataset.arg)" class="px-2.5 py-2 rounded-xl bg-white/[0.07] hover:bg-white/15 border border-white/12 text-zinc-200 text-[11px] font-bold active:scale-95" title="${isAr ? 'تعديل رقم الفصل' : 'Edit chapter'}">✎</button>
            </div>
          </div>
          <div id="bridge-edit-${escapeHTML(anime.id)}" class="hidden mt-2 p-3 rounded-xl bg-[#0a0b0f] border border-white/10 flex flex-wrap items-center gap-2 text-xs">
            <span class="text-zinc-300 font-bold">${isAr ? 'رقم الفصل الصحيح:' : 'Exact chapter #:'}</span>
            <input id="bridge-inp-${escapeHTML(anime.id)}" type="number" min="1" max="3000" value="${info.ch}" class="w-24 bg-[#12141c] border border-white/15 rounded-lg px-2.5 py-1 text-white font-latin text-xs" />
            <button type="button" data-arg="${escapeHTML(anime.id)}" onclick="saveCustomMangaBridge(this.dataset.arg)" class="px-3 py-1 rounded-lg accent-bg text-white font-extrabold">${isAr ? 'حفظ' : 'Save'}</button>
          </div>
        </div>`;
    }

    function updateDetailMangaBridgeBox(workId) {
      const slot = document.getElementById('detail-manga-bridge-slot');
      if (!slot) return;
      const w = getAllManga().find(x => x.id === workId);
      slot.innerHTML = w ? renderAnimeMangaBridgeHTML(w, false) : '';
    }

    function toggleMangaBridgeEditor(animeId) {
      const el = document.getElementById('bridge-edit-' + animeId);
      if (el) el.classList.toggle('hidden');
    }

    function saveCustomMangaBridge(animeId) {
      const inp = document.getElementById('bridge-inp-' + animeId);
      const val = Math.max(1, Math.min(3000, Math.round(Number(inp && inp.value) || 0)));
      if (!val) return;
      if (!state.customMangaBridges) state.customMangaBridges = {};
      state.customMangaBridges[animeId] = val;
      saveState(); syncUserCloudProfile();
      updateDetailMangaBridgeBox(animeId);
      if (animePlayer.animeId === animeId) renderAnimePlayerChrome();
      showToast(state.lang === 'ar' ? `✓ تم حفظ نقطة الانتقال عند الفصل ${val}` : `✓ Saved continuation at Chapter ${val}`);
    }

    async function jumpFromAnimeToMangaBridge(animeId, chNum) {
      const anime = getAllManga().find(x => x.id === animeId);
      const info = anime ? getAnimeMangaBridge(anime) : null;
      if (!info || !info.targetManga) return;
      const manga = info.targetManga;
      closeAnimePlayer(true);
      const chs = await idbGetChaptersByManga(manga.id);
      const exact = chs.find(c => Number(c.number) === Number(chNum)) || chs.find(c => Number(c.number) >= Number(chNum));
      if (exact) {
        openRealChapter(manga.id, exact.id);
        return;
      }
      openDetailModal(manga.id);
      showToast(state.lang === 'ar'
        ? `📖 فُتحت صفحة «${loc(manga.title)}» — ابدأ القراءة من الفصل ${chNum}`
        : `📖 Opened "${loc(manga.title)}" — continue from Chapter ${chNum}`, undefined, 5200);
    }

    // ---- D. CAST & SEIYUU EXPLORER (ANILIST AUTO-HYDRATED) ----
    const CAST_CACHE_KEY = 'sayro_v99_cast';
    let castCache = (() => { try { return JSON.parse(localStorage.getItem(CAST_CACHE_KEY) || '{}'); } catch { return {}; } })();
    const _castInFlight = new Set();

    async function hydrateWorkCast(work) {
      if (!work || !work.anilistId) return null;
      const alId = Number(work.anilistId);
      if (castCache[alId]) return castCache[alId];
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
      if (_castInFlight.has(alId)) return null;
      _castInFlight.add(alId);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7500);
      try {
        const query = `query ($id: Int) { Media(id: $id) { characters(sort: [ROLE, RELEVANCE], perPage: 12) { edges { role node { id name { full } image { medium } } voiceActors(language: JAPANESE, sort: RELEVANCE) { id name { full native } image { medium } } } } } }`;
        const res = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({ query, variables: { id: alId } }),
          signal: controller.signal
        });
        if (!res.ok) return null;
        const json = await res.json();
        const edges = json?.data?.Media?.characters?.edges || [];
        const clean = edges.filter(e => e && e.node).map(e => {
          const va = Array.isArray(e.voiceActors) && e.voiceActors[0] ? e.voiceActors[0] : null;
          return {
            role: e.role === 'MAIN' ? 'MAIN' : 'SUPPORTING',
            name: String(e.node.name?.full || ''),
            img: sanitizeURL(e.node.image?.medium || ''),
            va: va ? { id: Number(va.id), name: String(va.name?.full || ''), img: sanitizeURL(va.image?.medium || '') } : null
          };
        });
        castCache[alId] = clean;
        // Trim cache to keep localStorage lightweight
        const keys = Object.keys(castCache);
        if (keys.length > 55) {
          keys.slice(0, keys.length - 45).forEach(k => delete castCache[k]);
        }
        try { localStorage.setItem(CAST_CACHE_KEY, JSON.stringify(castCache)); } catch {}
        return clean;
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
        _castInFlight.delete(alId);
      }
    }

    function renderCastStripIntoBox(box, list) {
      if (!box) return;
      if (!Array.isArray(list) || !list.length) { box.innerHTML = ''; return; }
      const isAr = state.lang === 'ar';
      box.innerHTML = `
        <div class="p-5 sm:p-8 border-t border-white/[0.08] space-y-3">
          <div class="flex items-center justify-between gap-2">
            <h3 class="text-sm sm:text-base font-extrabold text-white flex items-center gap-2"><span>🎭</span><span>${isAr ? 'الشخصيات ومؤدو الأصوات' : 'Characters & Voice Cast'}</span></h3>
            <span class="text-[10.5px] text-zinc-400 font-semibold">${isAr ? 'اضغط على أي مؤدي صوت لاكتشاف أعماله' : 'Tap any Seiyuu to explore roles'}</span>
          </div>
          <div class="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
            ${list.map(ch => `
              <div class="flex-none w-[156px] sm:w-[172px] p-2.5 rounded-2xl bg-[#0e1017] border border-white/[0.08] flex flex-col justify-between gap-2">
                <div class="flex items-center gap-2.5 min-w-0">
                  <div class="w-11 h-14 rounded-xl overflow-hidden bg-[#181b25] border border-white/10 shrink-0">
                    ${ch.img ? `<img src="${safeAttrURL(ch.img)}" alt="${escapeHTML(ch.name)}" loading="lazy" referrerpolicy="no-referrer" class="w-full h-full object-cover" />` : '<div class="w-full h-full flex items-center justify-center text-sm">🎭</div>'}
                  </div>
                  <div class="min-w-0 flex-1">
                    <span class="px-1.5 py-0.5 rounded text-[9px] font-extrabold ${ch.role === 'MAIN' ? 'accent-soft-bg accent-text' : 'bg-white/[0.06] text-zinc-400'}">${ch.role === 'MAIN' ? (isAr ? 'رئيسي' : 'Main') : (isAr ? 'مساعد' : 'Support')}</span>
                    <p class="text-[11.5px] font-extrabold text-white line-clamp-2 leading-tight mt-1">${escapeHTML(ch.name)}</p>
                  </div>
                </div>
                ${ch.va ? `
                  <button type="button" data-va-id="${ch.va.id}" data-va-name="${escapeHTML(ch.va.name)}" data-va-img="${safeAttrURL(ch.va.img)}" onclick="openSeiyuuExplorer(Number(this.dataset.vaId), this.dataset.vaName, this.dataset.vaImg)" class="w-full p-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.11] border border-white/[0.08] flex items-center gap-2 text-start active:scale-95 transition">
                    <div class="w-6 h-6 rounded-full overflow-hidden bg-[#181b25] shrink-0">
                      ${ch.va.img ? `<img src="${safeAttrURL(ch.va.img)}" alt="" loading="lazy" referrerpolicy="no-referrer" class="w-full h-full object-cover" />` : '<span class="w-full h-full flex items-center justify-center text-[10px]">🎙️</span>'}
                    </div>
                    <div class="min-w-0 flex-1">
                      <span class="text-[9px] text-zinc-500 block leading-none">${isAr ? 'مؤدي الصوت' : 'VA'}</span>
                      <span class="text-[10.5px] font-bold text-zinc-200 truncate block">${escapeHTML(ch.va.name)}</span>
                    </div>
                  </button>` : ''}
              </div>`).join('')}
          </div>
        </div>`;
    }

    async function updateDetailCastBox(workId) {
      const box = document.getElementById('detail-cast-box');
      if (!box) return;
      const work = getAllManga().find(x => x.id === workId);
      if (!work || !work.anilistId) { box.innerHTML = ''; return; }
      const cached = castCache[Number(work.anilistId)];
      if (cached) {
        renderCastStripIntoBox(box, cached);
        return;
      }
      box.innerHTML = '';
      const fetched = await hydrateWorkCast(work);
      if (fetched && currentDetailId === workId && !document.getElementById('detail-modal')?.classList.contains('hidden')) {
        renderCastStripIntoBox(document.getElementById('detail-cast-box'), fetched);
      }
    }

    async function openSeiyuuExplorer(staffId, staffName, staffImg) {
      if (!staffId) return;
      const modal = document.getElementById('seiyuu-modal');
      const body = document.getElementById('seiyuu-modal-body');
      if (!modal || !body) return;
      const isAr = state.lang === 'ar';
      document.getElementById('seiyuu-modal-title').textContent = `🎙️ ${staffName || (isAr ? 'مؤدي الصوت' : 'Voice Actor')}`;
      document.getElementById('seiyuu-modal-sub').textContent = isAr ? 'أشهر الشخصيات والأعمال المتوفرة في سايرو' : 'Notable roles & titles available on SAYRØ';
      modal.classList.remove('hidden');
      lockBodyScroll();
      body.innerHTML = `<div class="py-10 text-center space-y-2"><div class="w-7 h-7 mx-auto rounded-full border-2 border-white/20 border-t-white animate-spin"></div><p class="text-xs text-zinc-400">${isAr ? 'جاري جلب أعمال مؤدي الصوت...' : 'Loading voice roles...'}</p></div>`;

      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        body.innerHTML = `<p class="text-xs text-zinc-400 text-center py-8">${isAr ? 'يتطلب عرض سجل مؤدي الصوت اتصالاً بالإنترنت.' : 'Internet connection required to explore voice actor roles.'}</p>`;
        return;
      }
      try {
        const query = `query ($id: Int) { Staff(id: $id) { id name { full native } image { large } characterMedia(sort: POPULARITY_DESC, perPage: 24) { edges { characters { name { full } image { medium } } node { id type title { romaji english } coverImage { medium } } } } } }`;
        const res = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({ query, variables: { id: Number(staffId) } })
        });
        const json = await res.json();
        const st = json?.data?.Staff;
        const edges = st?.characterMedia?.edges || [];
        const allWorks = getAllManga();
        const byAlId = new Map();
        allWorks.forEach(w => { if (w.anilistId) byAlId.set(Number(w.anilistId), w); });

        const roles = edges.filter(e => e && e.node).map(e => {
          const ch = Array.isArray(e.characters) && e.characters[0] ? e.characters[0] : null;
          const localMatch = byAlId.get(Number(e.node.id)) || null;
          return {
            mediaTitle: e.node.title?.english || e.node.title?.romaji || '',
            mediaCover: sanitizeURL(e.node.coverImage?.medium || ''),
            charName: ch ? String(ch.name?.full || '') : '',
            charImg: ch ? sanitizeURL(ch.image?.medium || '') : '',
            localWork: localMatch
          };
        });
        roles.sort((a, b) => (b.localWork ? 1 : 0) - (a.localWork ? 1 : 0));

        const vaImg = sanitizeURL(st?.image?.large || staffImg || '');
        const inSayroCount = roles.filter(r => r.localWork).length;
        body.innerHTML = `
          <div class="flex items-center gap-3.5 p-3.5 rounded-2xl bg-[#0a0b0f] border border-white/10">
            <div class="w-16 h-20 rounded-xl overflow-hidden bg-[#181b25] border border-white/10 shrink-0">
              ${vaImg ? `<img src="${safeAttrURL(vaImg)}" alt="" referrerpolicy="no-referrer" class="w-full h-full object-cover" />` : '<div class="w-full h-full flex items-center justify-center text-2xl">🎙️</div>'}
            </div>
            <div class="min-w-0">
              <h4 class="text-sm sm:text-base font-extrabold text-white truncate">${escapeHTML(st?.name?.full || staffName)}</h4>
              ${st?.name?.native ? `<p class="text-xs text-zinc-400 mt-0.5">${escapeHTML(st.name.native)}</p>` : ''}
              <span class="inline-flex mt-1.5 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[10.5px] font-extrabold">${isAr ? `${inSayroCount} عمل متوفر في سايرو` : `${inSayroCount} available on SAYRØ`}</span>
            </div>
          </div>
          <div class="space-y-2">
            ${roles.slice(0, 20).map(r => `
              <div ${r.localWork ? `data-arg="${escapeHTML(r.localWork.id)}" onclick="closeSeiyuuModal();openDetailModal(this.dataset.arg)"` : ''} class="p-2.5 rounded-xl bg-[#121520] border ${r.localWork ? 'border-emerald-400/35 hover:border-emerald-400 cursor-pointer' : 'border-white/[0.07] opacity-75'} flex items-center justify-between gap-2.5 transition">
                <div class="flex items-center gap-2.5 min-w-0 flex-1">
                  <div class="w-10 h-14 rounded-lg overflow-hidden bg-[#181b25] shrink-0">
                    ${(r.localWork ? renderCoverMedia(r.localWork) : (r.mediaCover ? `<img src="${safeAttrURL(r.mediaCover)}" alt="" referrerpolicy="no-referrer" class="w-full h-full object-cover" />` : ''))}
                  </div>
                  <div class="min-w-0">
                    <p class="text-xs font-extrabold text-white truncate">${escapeHTML(r.localWork ? loc(r.localWork.title) : r.mediaTitle)}</p>
                    <p class="text-[11px] accent-text font-bold truncate mt-0.5">${escapeHTML(r.charName)}</p>
                  </div>
                </div>
                ${r.localWork ? `<span class="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-extrabold shrink-0">▶ ${isAr ? 'فتح' : 'Open'}</span>` : ''}
              </div>`).join('')}
          </div>`;
      } catch {
        body.innerHTML = `<p class="text-xs text-zinc-400 text-center py-8">${isAr ? 'تعذر جلب بيانات مؤدي الصوت حالياً.' : 'Failed to load voice actor details.'}</p>`;
      }
    }

    function closeSeiyuuModal() {
      document.getElementById('seiyuu-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    // ---- E. AMBIENT READING SOUNDSCAPES (PURE WEB AUDIO API — ZERO BANDWIDTH) ----
    const AMBIENT_MODES = [
      { id: 'off', icon: '🔇', ar: 'صامت', en: 'Off' },
      { id: 'rain', icon: '🌧️', ar: 'مطر', en: 'Rain' },
      { id: 'fireplace', icon: '🔥', ar: 'موقد', en: 'Fire' },
      { id: 'mystery', icon: '🌌', ar: 'غموض', en: 'Dark' },
      { id: 'lofi', icon: '🎧', ar: 'لوفاي', en: 'Lo-Fi' }
    ];
    const ambientAudio = { ctx: null, master: null, nodes: [], timers: [], mode: 'off' };

    function stopReaderAmbientAudio(immediate = false) {
      ambientAudio.timers.forEach(t => clearInterval(t));
      ambientAudio.timers = [];
      const nodesToStop = ambientAudio.nodes.slice();
      ambientAudio.nodes = [];
      if (ambientAudio.master && ambientAudio.ctx) {
        try {
          const now = ambientAudio.ctx.currentTime;
          ambientAudio.master.gain.cancelScheduledValues(now);
          ambientAudio.master.gain.setValueAtTime(ambientAudio.master.gain.value, now);
          ambientAudio.master.gain.linearRampToValueAtTime(0.0001, now + (immediate ? 0.08 : 0.35));
        } catch {}
      }
      setTimeout(() => {
        nodesToStop.forEach(n => { try { if (n.stop) n.stop(); if (n.disconnect) n.disconnect(); } catch {} });
      }, immediate ? 100 : 380);
      ambientAudio.mode = 'off';
    }

    function createPinkNoiseBuffer(ctx, sec = 4) {
      const len = ctx.sampleRate * sec;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const out = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.04;
        b6 = w * 0.115926;
      }
      return buf;
    }

    function startReaderAmbientAudio(mode) {
      stopReaderAmbientAudio(true);
      if (!mode || mode === 'off') return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      try {
        if (!ambientAudio.ctx) ambientAudio.ctx = new AudioCtx();
        const ctx = ambientAudio.ctx;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});

        const master = ctx.createGain();
        const targetVol = Math.max(0.05, Math.min(0.8, Number(state.readerAmbientVol) || 0.28)) * 0.45;
        master.gain.setValueAtTime(0.0001, ctx.currentTime);
        master.gain.linearRampToValueAtTime(targetVol, ctx.currentTime + 0.6);
        master.connect(ctx.destination);
        ambientAudio.master = master;
        ambientAudio.mode = mode;

        if (mode === 'rain') {
          const src = ctx.createBufferSource();
          src.buffer = createPinkNoiseBuffer(ctx, 4);
          src.loop = true;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass'; bp.frequency.value = 1150; bp.Q.value = 0.65;
          src.connect(bp); bp.connect(master);
          src.start();
          ambientAudio.nodes.push(src, bp, master);
        } else if (mode === 'fireplace') {
          const src = ctx.createBufferSource();
          src.buffer = createPinkNoiseBuffer(ctx, 4);
          src.loop = true;
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass'; lp.frequency.value = 260;
          src.connect(lp); lp.connect(master);
          src.start();
          ambientAudio.nodes.push(src, lp, master);
          const crackleTimer = setInterval(() => {
            if (ambientAudio.mode !== 'fireplace' || !ambientAudio.ctx) return;
            try {
              const osc = ctx.createOscillator();
              const g = ctx.createGain();
              osc.type = 'triangle';
              osc.frequency.value = 800 + Math.random() * 1400;
              g.gain.setValueAtTime(0.08 * Math.random(), ctx.currentTime);
              g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.035);
              osc.connect(g); g.connect(master);
              osc.start(); osc.stop(ctx.currentTime + 0.04);
            } catch {}
          }, 420);
          ambientAudio.timers.push(crackleTimer);
        } else if (mode === 'mystery') {
          [55, 82.41, 110.2].forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = idx === 0 ? 'sine' : 'triangle';
            osc.frequency.value = freq;
            g.gain.value = idx === 0 ? 0.42 : 0.14;
            const lp = ctx.createBiquadFilter();
            lp.type = 'lowpass'; lp.frequency.value = 220;
            osc.connect(lp); lp.connect(g); g.connect(master);
            osc.start();
            ambientAudio.nodes.push(osc, lp, g);
          });
          ambientAudio.nodes.push(master);
        } else if (mode === 'lofi') {
          const chords = [[220, 261.63, 329.63, 392], [174.61, 220, 261.63, 329.63], [196, 246.94, 293.66, 392], [164.81, 196, 246.94, 329.63]];
          let step = 0;
          const playChord = () => {
            if (ambientAudio.mode !== 'lofi' || !ambientAudio.ctx) return;
            const freqs = chords[step++ % chords.length];
            const now = ctx.currentTime;
            freqs.forEach(f => {
              try {
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                const lp = ctx.createBiquadFilter();
                osc.type = 'sine'; osc.frequency.value = f;
                lp.type = 'lowpass'; lp.frequency.value = 720;
                g.gain.setValueAtTime(0.0001, now);
                g.gain.linearRampToValueAtTime(0.11, now + 0.35);
                g.gain.exponentialRampToValueAtTime(0.0001, now + 2.5);
                osc.connect(lp); lp.connect(g); g.connect(master);
                osc.start(now); osc.stop(now + 2.6);
              } catch {}
            });
          };
          playChord();
          ambientAudio.timers.push(setInterval(playChord, 2650));
          ambientAudio.nodes.push(master);
        }
      } catch {}
    }

    function setReaderAmbientMode(mode) {
      const targetMode = mode || 'off';
      if (targetMode !== 'off' && isSubscriptionPaywallActive() && !isPlusSubscriber()) {
        openSayroPlusModal('ambient');
        return;
      }
      state.readerAmbient = targetMode;
      saveState();
      if (state.readerAmbient === 'off') stopReaderAmbientAudio(false);
      else startReaderAmbientAudio(state.readerAmbient);
      renderReaderAmbientUI();
    }

    function updateReaderAmbientVolume(pct) {
      const v = Math.max(5, Math.min(80, Number(pct) || 28));
      state.readerAmbientVol = v / 100;
      const valEl = document.getElementById('rdr-ambient-vol-val');
      if (valEl) valEl.textContent = v + '%';
      if (ambientAudio.master && ambientAudio.ctx) {
        try { ambientAudio.master.gain.setTargetAtTime(state.readerAmbientVol * 0.45, ambientAudio.ctx.currentTime, 0.08); } catch {}
      }
      scheduleSaveState(350);
    }

    function renderReaderAmbientUI() {
      const pills = document.getElementById('rdr-ambient-pills');
      const actLbl = document.getElementById('rdr-ambient-active-lbl');
      const volWrap = document.getElementById('rdr-ambient-vol-wrap');
      const volSlider = document.getElementById('rdr-ambient-vol-slider');
      const volVal = document.getElementById('rdr-ambient-vol-val');
      const cur = ambientAudio.mode !== 'off' ? ambientAudio.mode : 'off';
      const isAr = state.lang === 'ar';
      if (actLbl) {
        const mObj = AMBIENT_MODES.find(x => x.id === cur) || AMBIENT_MODES[0];
        actLbl.textContent = `${mObj.icon} ${isAr ? mObj.ar : mObj.en}`;
      }
      if (pills) {
        pills.innerHTML = AMBIENT_MODES.map(m => `
          <button type="button" onclick="setReaderAmbientMode('${m.id}')" class="py-2 px-1 rounded-xl border font-extrabold flex flex-col items-center gap-0.5 active:scale-95 transition ${cur === m.id ? 'accent-bg border-transparent text-white shadow' : 'bg-[#0a0b0f] border-white/10 text-zinc-300 hover:border-white/25'}">
            <span class="text-sm leading-none">${m.icon}</span>
            <span class="truncate max-w-full">${isAr ? m.ar : m.en}</span>
          </button>`).join('');
      }
      if (volWrap) volWrap.classList.toggle('hidden', cur === 'off');
      const pct = Math.round((Number(state.readerAmbientVol) || 0.28) * 100);
      if (volSlider) volSlider.value = pct;
      if (volVal) volVal.textContent = pct + '%';
    }
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && ambientAudio.mode !== 'off') stopReaderAmbientAudio(true);
    });

    // ---- F. SAYRØ ARENA 1v1 TOURNAMENTS + SHAREABLE BRACKET POSTER ----
    const arenaState = {
      phase: 'setup', // setup | battle | done
      size: 8,
      category: 'all',
      roundName: '',
      currentRound: [],
      nextRound: [],
      matchIdx: 0,
      historyRounds: [],
      champion: null,
      runnerUp: null,
      semis: []
    };

    function openArenaModal() {
      const m = document.getElementById('arena-modal');
      if (!m) return;
      arenaState.phase = 'setup';
      m.classList.remove('hidden');
      lockBodyScroll();
      renderArenaModal();
    }
    function closeArenaModal() {
      document.getElementById('arena-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }
    function setArenaConfig(key, val) {
      arenaState[key] = key === 'size' ? Number(val) : val;
      renderArenaModal();
    }

    function startArenaTournament() {
      const all = getAllManga();
      let pool = all.slice();
      if (arenaState.category === 'anime') pool = pool.filter(w => w.format === 'anime');
      else if (arenaState.category === 'manga') pool = pool.filter(w => w.format !== 'anime');
      else if (arenaState.category === 'mystery') pool = pool.filter(w => (w.genres || []).some(g => ['mystery', 'psychological', 'thriller'].includes(g)));
      else if (arenaState.category === 'action') pool = pool.filter(w => (w.genres || []).some(g => ['action', 'dark_fantasy', 'fantasy'].includes(g)));
      else if (arenaState.category === 'library') {
        const libIds = new Set(Object.keys(state.library || {}));
        pool = pool.filter(w => libIds.has(w.id));
      }

      // Deduplicate by franchise so Season 1 never battles Season 2 of the same anime!
      const seenFr = new Set();
      const deduped = [];
      pool.sort((a, b) => (b.globalPop || b.pop || 0) - (a.globalPop || a.pop || 0)).forEach(w => {
        const rep = getFranchiseWatchOrder(w)[0] || w;
        const fk = extractWorkFranchiseKey(rep) || rep.id;
        if (seenFr.has(fk)) return;
        seenFr.add(fk);
        deduped.push(rep);
      });

      const targetSize = deduped.length >= arenaState.size ? arenaState.size : (deduped.length >= 8 ? 8 : (deduped.length >= 4 ? 4 : 0));
      if (!targetSize) {
        showToast(state.lang === 'ar' ? 'تحتاج 4 أعمال مختلفة على الأقل في هذا التصنيف لبدء البطولة' : 'Need at least 4 unique titles in this category', 'danger');
        return;
      }
      // Take top 36 candidates & shuffle fairly
      const topPool = deduped.slice(0, Math.max(targetSize * 2, 24));
      for (let i = topPool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [topPool[i], topPool[j]] = [topPool[j], topPool[i]];
      }
      const picked = topPool.slice(0, targetSize);
      Object.assign(arenaState, {
        phase: 'battle',
        currentRound: picked,
        nextRound: [],
        matchIdx: 0,
        historyRounds: [],
        champion: null,
        runnerUp: null,
        semis: []
      });
      renderArenaModal();
    }

    function pickArenaWinner(side) {
      const a = arenaState.currentRound[arenaState.matchIdx * 2];
      const b = arenaState.currentRound[arenaState.matchIdx * 2 + 1];
      if (!a || !b) return;
      sayroHaptic(10);
      const winner = side === 0 ? a : b;
      const loser = side === 0 ? b : a;
      arenaState.nextRound.push(winner);
      if (arenaState.currentRound.length === 4) arenaState.semis.push(loser);
      if (arenaState.currentRound.length === 2) {
        arenaState.champion = winner;
        arenaState.runnerUp = loser;
        arenaState.phase = 'done';
        if (!state.arenaWins) state.arenaWins = {};
        state.arenaWins[winner.id] = Number(state.arenaWins[winner.id] || 0) + 1;
        saveState(); syncUserCloudProfile();
        renderArenaModal();
        setTimeout(() => renderArenaChampionCard(), 40);
        return;
      }
      arenaState.matchIdx += 1;
      if (arenaState.matchIdx * 2 >= arenaState.currentRound.length) {
        arenaState.historyRounds.push(arenaState.currentRound.slice());
        arenaState.currentRound = arenaState.nextRound.slice();
        arenaState.nextRound = [];
        arenaState.matchIdx = 0;
      }
      renderArenaModal();
    }

    function renderArenaModal() {
      const body = document.getElementById('arena-modal-body');
      if (!body) return;
      const isAr = state.lang === 'ar';
      document.getElementById('arena-modal-title').textContent = isAr ? '⚔️ حلبة سايرو — بطولة المواجهات 1v1' : '⚔️ SAYRØ Arena — 1v1 Bracket';
      document.getElementById('arena-modal-sub').textContent = isAr ? 'اختر الفائز في كل مواجهة حتى يتوّج بطل واحد' : 'Pick the winner in each round until 1 champion remains';

      if (arenaState.phase === 'setup') {
        const cats = [
          ['all', isAr ? '🌌 شامل (كل الأعمال)' : '🌌 All Works'],
          ['anime', isAr ? '🎬 أنميات فقط' : '🎬 Anime Only'],
          ['manga', isAr ? '📖 مانجا ومانهوا' : '📖 Manga & Manhwa'],
          ['mystery', isAr ? '🕵️ غموض ونفسي' : '🕵️ Mystery & Psych'],
          ['action', isAr ? '⚔️ أكشن وفانتازيا' : '⚔️ Action & Fantasy'],
          ['library', isAr ? '📚 من مكتبتي' : '📚 My Library']
        ];
        const topWinners = Object.entries(state.arenaWins || {})
          .sort((a, b) => Number(b[1]) - Number(a[1]))
          .slice(0, 3)
          .map(([id, wins]) => ({ w: getAllManga().find(x => x.id === id), wins }))
          .filter(x => x.w);

        body.innerHTML = `
          <div class="space-y-4">
            <div class="space-y-2">
              <p class="text-xs font-extrabold text-zinc-300">${isAr ? '1. اختر ميدان البطولة:' : '1. Choose Category:'}</p>
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                ${cats.map(([k, lbl]) => `<button type="button" onclick="setArenaConfig('category', '${k}')" class="p-2.5 rounded-xl border text-xs font-extrabold transition active:scale-95 ${arenaState.category === k ? 'accent-bg border-transparent text-white shadow' : 'bg-[#0a0b0f] border-white/10 text-zinc-300 hover:border-white/25'}">${lbl}</button>`).join('')}
              </div>
            </div>
            <div class="space-y-2">
              <p class="text-xs font-extrabold text-zinc-300">${isAr ? '2. عدد المتنافسين:' : '2. Bracket Size:'}</p>
              <div class="grid grid-cols-2 gap-2">
                ${[8, 16].map(n => `<button type="button" onclick="setArenaConfig('size', ${n})" class="py-2.5 rounded-xl border text-xs font-extrabold font-latin transition active:scale-95 ${arenaState.size === n ? 'accent-bg border-transparent text-white shadow' : 'bg-[#0a0b0f] border-white/10 text-zinc-300'}">${n} ${isAr ? 'أعمال' : 'Contenders'}</button>`).join('')}
              </div>
            </div>
            <button type="button" onclick="startArenaTournament()" class="w-full py-3.5 rounded-2xl accent-bg text-white text-sm font-black shadow-xl active:scale-[0.98] transition">⚔️ ${isAr ? 'ابدأ البطولة الآن!' : 'Start 1v1 Tournament!'}</button>
            ${topWinners.length ? `
              <div class="pt-3 border-t border-white/[0.08] space-y-2">
                <p class="text-[11px] font-bold text-zinc-400">👑 ${isAr ? 'أكثر الأعمال تتويجاً في حلباتك:' : 'Your Most-Crowned Champions:'}</p>
                <div class="grid grid-cols-3 gap-2">
                  ${topWinners.map(x => `
                    <div data-arg="${escapeHTML(x.w.id)}" onclick="closeArenaModal();openDetailModal(this.dataset.arg)" class="p-2 rounded-xl bg-[#0a0b0f] border border-amber-400/25 flex items-center gap-2 cursor-pointer">
                      <div class="w-8 h-11 rounded overflow-hidden shrink-0">${renderCoverMedia(x.w)}</div>
                      <div class="min-w-0"><p class="text-[10.5px] font-extrabold text-white truncate">${escapeHTML(loc(x.w.title))}</p><span class="text-[10px] font-black text-amber-300 font-latin">🏆 ${x.wins}</span></div>
                    </div>`).join('')}
                </div>
              </div>` : ''}
          </div>`;
        return;
      }

      if (arenaState.phase === 'battle') {
        const a = arenaState.currentRound[arenaState.matchIdx * 2];
        const b = arenaState.currentRound[arenaState.matchIdx * 2 + 1];
        const totalInRound = arenaState.currentRound.length / 2;
        const roundLbl = arenaState.currentRound.length === 2
          ? (isAr ? '🏆 النهائي الكبير' : '🏆 Grand Final')
          : (arenaState.currentRound.length === 4 ? (isAr ? '🔥 نصف النهائي' : '🔥 Semi-Finals')
            : (arenaState.currentRound.length === 8 ? (isAr ? '⚔️ ربع النهائي' : '⚔️ Quarter-Finals') : (isAr ? '⚔️ دور الـ16' : '⚔️ Round of 16')));
        const card = (w, idx) => `
          <button type="button" onclick="pickArenaWinner(${idx})" class="group surface-panel hover:border-rose-400/60 rounded-2xl p-3 flex flex-col items-center text-center gap-2.5 active:scale-[0.97] transition">
            <div class="w-full max-w-[170px] aspect-[5/7] rounded-xl overflow-hidden border border-white/15 shadow-2xl group-hover:scale-[1.03] transition">${renderCoverMedia(w)}</div>
            <div class="w-full space-y-1">
              <h4 class="text-xs sm:text-sm font-black text-white line-clamp-2 leading-snug">${escapeHTML(loc(w.title))}</h4>
              <p class="text-[10.5px] text-amber-400 font-bold font-latin">★ ${w.sayroCount ? w.sayroAvg : w.malScore} • ${w.year || ''}</p>
            </div>
            <span class="w-full py-2 rounded-xl accent-soft-bg group-hover:accent-bg border accent-border/40 text-[11px] font-black text-white transition">${isAr ? 'اختيار الفائز ⚔️' : 'Pick Winner ⚔️'}</span>
          </button>`;
        body.innerHTML = `
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="px-3 py-1 rounded-full accent-soft-bg border accent-border/40 accent-text font-black">${roundLbl}</span>
            <span class="text-zinc-400 font-bold font-latin">${isAr ? `مواجهة ${arenaState.matchIdx + 1} من ${totalInRound}` : `Match ${arenaState.matchIdx + 1} / ${totalInRound}`}</span>
          </div>
          <div class="grid grid-cols-2 gap-3 items-stretch">
            ${card(a, 0)}
            ${card(b, 1)}
          </div>`;
        return;
      }

      // Phase === 'done'
      const champ = arenaState.champion;
      body.innerHTML = `
        <div class="space-y-4 text-center">
          <div class="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-black">🏆 ${isAr ? 'تُوّج بطل الحلبة!' : 'Arena Champion Crowned!'}</div>
          <h4 class="text-lg sm:text-xl font-black text-white">${escapeHTML(loc(champ.title))}</h4>
          <div class="relative rounded-2xl overflow-hidden border border-white/12 bg-[#07080c] flex items-center justify-center min-h-[260px]">
            <div id="arena-card-loader" class="hidden absolute inset-0 bg-black/65 backdrop-blur-sm flex flex-col items-center justify-center gap-2 z-20">
              <div class="w-7 h-7 rounded-full border-2 border-amber-400/30 border-t-amber-400 animate-spin"></div>
              <span class="text-xs font-bold text-amber-100">${isAr ? 'جاري تصميم بطاقة البطل...' : 'Rendering Champion Card...'}</span>
            </div>
            <canvas id="arena-poster-canvas" class="max-w-full max-h-[46vh] w-auto h-auto block"></canvas>
          </div>
          <div class="grid grid-cols-3 gap-2">
            <button type="button" onclick="downloadArenaCard()" class="py-2.5 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/15 text-white text-xs font-extrabold active:scale-95">⬇️ ${isAr ? 'حفظ البطاقة' : 'Save Card'}</button>
            <button type="button" onclick="shareArenaCard()" class="py-2.5 rounded-xl accent-bg text-white text-xs font-extrabold active:scale-95 shadow">🚀 ${isAr ? 'مشاركة' : 'Share'}</button>
            <button type="button" onclick="openArenaModal()" class="py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-zinc-200 text-xs font-extrabold active:scale-95">🔄 ${isAr ? 'بطولة جديدة' : 'Play Again'}</button>
          </div>
        </div>`;
    }

    async function renderArenaChampionCard() {
      const c = document.getElementById('arena-poster-canvas');
      const loader = document.getElementById('arena-card-loader');
      if (!c || !arenaState.champion) return;
      if (loader) loader.classList.remove('hidden');

      const W = 900, H = 1050;
      c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      if (!ctx) return;

      const champ = arenaState.champion;
      const img = await loadCanvasImageSafe(champ.coverUrl || champ.bannerUrl || '', 6000);
      if (loader) loader.classList.add('hidden');

      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#190a16'); bg.addColorStop(0.5, '#090b12'); bg.addColorStop(1, '#160d05');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

      // Subtle ambient golden radial glow behind cover
      const glow = ctx.createRadialGradient(W / 2, 360, 40, W / 2, 360, 340);
      glow.addColorStop(0, 'rgba(251,191,36,0.22)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = 'rgba(251,191,36,0.5)'; ctx.lineWidth = 3; ctx.strokeRect(24, 24, W - 48, H - 48);

      ctx.fillStyle = '#fbbf24'; ctx.font = '800 26px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('SAYRØ ARENA • 1v1 CHAMPION', W / 2, 84);

      const cx = W / 2 - 170, cy = 125, cw = 340, ch = 476;
      ctx.save();
      drawRoundedRectPath(ctx, cx, cy, cw, ch, 22);
      ctx.clip();
      const coverBg = ctx.createLinearGradient(cx, cy, cx + cw, cy + ch);
      coverBg.addColorStop(0, '#1e2235'); coverBg.addColorStop(1, '#0e1018');
      ctx.fillStyle = coverBg; ctx.fillRect(cx, cy, cw, ch);
      if (img) {
        drawCoverImageCropped(ctx, img, cx, cy, cw, ch);
      } else {
        // Rich editorial fallback crest if completely offline
        ctx.fillStyle = 'rgba(251,191,36,0.12)';
        ctx.beginPath(); ctx.arc(W / 2, cy + ch / 2 - 26, 72, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fbbf24'; ctx.font = '900 72px "Cairo", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText('🏆', W / 2, cy + ch / 2);
        ctx.fillStyle = '#f4f4f5'; ctx.font = '800 28px "Cairo", sans-serif';
        ctx.fillText(loc(champ.title).slice(0, 22), W / 2, cy + ch / 2 + 74);
        ctx.fillStyle = '#a1a1aa'; ctx.font = '700 20px "Space Grotesk", sans-serif';
        ctx.fillText(`★ ${champ.sayroCount ? champ.sayroAvg : champ.malScore}  •  ${champ.year || ''}`, W / 2, cy + ch / 2 + 114);
      }
      ctx.restore();
      ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 4;
      drawRoundedRectPath(ctx, cx, cy, cw, ch, 22); ctx.stroke();

      ctx.fillStyle = '#ffffff'; ctx.font = '900 40px "Cairo", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('🏆 ' + loc(champ.title).slice(0, 32), W / 2, 668);

      if (arenaState.runnerUp) {
        ctx.fillStyle = '#a1a1aa'; ctx.font = '700 24px "Cairo", sans-serif';
        ctx.fillText((state.lang === 'ar' ? 'الوصيف: ' : 'Runner-up: ') + loc(arenaState.runnerUp.title).slice(0, 36), W / 2, 728);
      }
      if (arenaState.semis.length) {
        ctx.fillStyle = '#71717a'; ctx.font = '600 20px "Cairo", sans-serif';
        ctx.fillText((state.lang === 'ar' ? 'نصف النهائي: ' : 'Semi-finalists: ') + arenaState.semis.map(x => loc(x.title)).join('  •  ').slice(0, 56), W / 2, 780);
      }
      const handle = (state.userProfile && state.userProfile.username) ? '@' + state.userProfile.username : (getActiveUser()?.name || 'SAYRØ');
      ctx.fillStyle = '#f43f5e'; ctx.font = '800 24px "Space Grotesk", "Cairo", sans-serif';
      ctx.fillText(handle === 'SAYRØ' ? 'SAYRØ  |  سايرو' : `SAYRØ  |  ${handle}`, W / 2, H - 64);
    }

    function downloadArenaCard() {
      const c = document.getElementById('arena-poster-canvas');
      if (!c) return;
      try {
        const a = document.createElement('a');
        a.href = c.toDataURL('image/png');
        a.download = `sayro-arena-champion.png`;
        a.click();
        showToast(state.lang === 'ar' ? '✓ تم حفظ بطاقة البطل!' : '✓ Champion card saved!');
      } catch {
        showToast(state.lang === 'ar' ? 'تعذر تصدير الصورة' : 'Export failed', 'danger');
      }
    }

    async function shareArenaCard() {
      const c = document.getElementById('arena-poster-canvas');
      if (!c) return;
      try {
        const blob = await new Promise(res => c.toBlob(res, 'image/png'));
        const file = new File([blob], 'sayro-arena.png', { type: 'image/png' });
        if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
          await navigator.share({ title: 'SAYRØ Arena Champion', files: [file] });
          return;
        }
      } catch {}
      downloadArenaCard();
    }

    // ---- G. THEORY & MOMENT VAULT (PAGE & TIMESTAMP BOOKMARKS) ----
    const theoryModalState = { mode: 'list', filterWorkId: '', draft: null };

    function fmtSecMMSS(sec) {
      const s = Math.max(0, Math.floor(Number(sec) || 0));
      const m = Math.floor(s / 60);
      const r = s % 60;
      return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
    }

    function openTheoriesModal(filterWorkId = '') {
      theoryModalState.mode = 'list';
      theoryModalState.filterWorkId = filterWorkId || '';
      theoryModalState.draft = null;
      document.getElementById('theories-modal')?.classList.remove('hidden');
      lockBodyScroll();
      renderTheoriesModal();
    }

    function showTheoriesListTab() {
      theoryModalState.mode = 'list';
      renderTheoriesModal();
    }
    function closeTheoriesModal() {
      document.getElementById('theories-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    function openTheoryComposeFromReader() {
      stopReaderAutoScroll();
      const work = getAllManga().find(w => w.id === readerState.mangaId);
      theoryModalState.mode = 'compose';
      theoryModalState.draft = {
        kind: 'manga',
        workId: readerState.mangaId || '',
        workTitle: work ? loc(work.title) : (document.getElementById('reader-manga-title')?.textContent || ''),
        chapterId: readerState.chapterId || '',
        chapterNum: String(readerState.chapterNumber || ''),
        page: Number(readerState.page || 1)
      };
      document.getElementById('theories-modal')?.classList.remove('hidden');
      renderTheoriesModal();
    }

    function openTheoryComposeFromPlayer() {
      const { anime, ep } = getCurrentAnimeAndEp();
      if (!anime || !ep) return;
      const vid = document.querySelector('#ap-video-host video');
      const curSec = vid && isFinite(vid.currentTime) ? Math.floor(vid.currentTime) : 0;
      theoryModalState.mode = 'compose';
      theoryModalState.draft = {
        kind: 'anime',
        workId: anime.id,
        workTitle: loc(anime.title),
        episodeId: ep.id,
        episodeNum: String(ep.number || ''),
        timeSec: curSec
      };
      document.getElementById('theories-modal')?.classList.remove('hidden');
      renderTheoriesModal();
    }

    function openTheoryComposeForWork(workId) {
      const w = getAllManga().find(x => x.id === workId);
      if (!w) return;
      theoryModalState.mode = 'compose';
      theoryModalState.draft = { kind: w.format === 'anime' ? 'anime' : 'manga', workId: w.id, workTitle: loc(w.title) };
      document.getElementById('theories-modal')?.classList.remove('hidden');
      lockBodyScroll();
      renderTheoriesModal();
    }

    function submitNewTheory(e) {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      const txt = stripControlChars(document.getElementById('theory-text-inp')?.value || '', 600);
      const isSpoiler = Boolean(document.getElementById('theory-spoiler-chk')?.checked);
      if (!txt) return;
      const d = theoryModalState.draft || {};
      const item = {
        id: 'th_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        kind: d.kind || 'manga',
        workId: d.workId || '',
        workTitle: d.workTitle || '',
        chapterId: d.chapterId || '',
        chapterNum: d.chapterNum || '',
        page: Number(d.page || 0),
        episodeId: d.episodeId || '',
        episodeNum: d.episodeNum || '',
        timeSec: Number(d.timeSec || 0),
        text: txt,
        spoiler: isSpoiler,
        verdict: 'pending', // pending | right | wrong
        ts: Date.now()
      };
      if (!Array.isArray(state.theories)) state.theories = [];
      state.theories.unshift(item);
      state.theories = state.theories.slice(0, 120);
      saveState(); syncUserCloudProfile();
      if (d.workId && currentDetailId === d.workId) updateDetailTheoriesBox(d.workId);
      if (currentView === 'profile') renderProfileView();
      showToast(state.lang === 'ar' ? '📌 تم حفظ نظريتك وعلامة اللحظة في الدفتر!' : '📌 Theory & moment saved to Vault!');
      theoryModalState.mode = 'list';
      theoryModalState.filterWorkId = d.workId || '';
      renderTheoriesModal();
    }

    function cycleTheoryStatus(id) {
      const item = (state.theories || []).find(x => x.id === id);
      if (!item) return;
      const order = ['pending', 'right', 'wrong'];
      item.verdict = order[(order.indexOf(item.verdict || 'pending') + 1) % order.length];
      saveState(); syncUserCloudProfile();
      renderTheoriesModal();
      if (currentDetailId && item.workId === currentDetailId) updateDetailTheoriesBox(currentDetailId);
    }

    function deleteTheoryItem(id) {
      const removed = (state.theories || []).find(x => x.id === id);
      state.theories = (state.theories || []).filter(x => x.id !== id);
      saveState(); syncUserCloudProfile();
      renderTheoriesModal();
      if (removed && currentDetailId === removed.workId) updateDetailTheoriesBox(removed.workId);
      if (currentView === 'profile') renderProfileView();
    }

    async function jumpToTheoryMoment(id) {
      const item = (state.theories || []).find(x => x.id === id);
      if (!item || !item.workId) return;
      closeTheoriesModal();
      if (item.kind === 'anime' && item.episodeId) {
        await openAnimePlayer(item.workId, item.episodeId);
        if (item.timeSec > 0) {
          setTimeout(() => {
            const vid = document.querySelector('#ap-video-host video');
            if (vid && isFinite(item.timeSec)) { try { vid.currentTime = item.timeSec; } catch {} }
          }, 900);
        }
      } else if (item.kind === 'manga' && item.chapterId) {
        await openRealChapter(item.workId, item.chapterId);
        if (item.page > 1) {
          setTimeout(() => {
            if (typeof onReaderScrubCommit === 'function') onReaderScrubCommit(item.page);
          }, 350);
        }
      } else {
        openDetailModal(item.workId);
      }
    }

    function getTheoryVerdictMeta(v) {
      const isAr = state.lang === 'ar';
      if (v === 'right') return { lbl: isAr ? '✅ تحقّقت!' : '✅ Came True!', cls: 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300' };
      if (v === 'wrong') return { lbl: isAr ? '❌ طلع غير كذا' : '❌ Plot Twist!', cls: 'bg-rose-500/15 border-rose-400/35 text-rose-300' };
      return { lbl: isAr ? '⏳ قيد الانتظار' : '⏳ Pending', cls: 'bg-amber-500/15 border-amber-400/35 text-amber-200' };
    }

    function renderTheoriesModal() {
      const body = document.getElementById('theories-modal-body');
      if (!body) return;
      const isAr = state.lang === 'ar';
      document.getElementById('theories-modal-title').textContent = isAr ? '📌 دفتر النظريات والعلامات' : '📌 Theory & Moment Vault';
      document.getElementById('theories-modal-sub').textContent = isAr ? 'توقعاتك وعلامات الصفحات والدقائق المهمة' : 'Your bookmarked moments & plot predictions';

      if (theoryModalState.mode === 'compose' && theoryModalState.draft) {
        const d = theoryModalState.draft;
        const locBadge = d.chapterNum
          ? (isAr ? `📖 الفصل ${d.chapterNum} • الصفحة ${d.page}` : `📖 Ch. ${d.chapterNum} • P.${d.page}`)
          : (d.episodeNum ? (isAr ? `🎬 الحلقة ${d.episodeNum}${d.timeSec ? ' • ' + fmtSecMMSS(d.timeSec) : ''}` : `🎬 Ep. ${d.episodeNum}${d.timeSec ? ' • ' + fmtSecMMSS(d.timeSec) : ''}`) : d.workTitle);
        body.innerHTML = `
          <form onsubmit="submitNewTheory(event)" class="space-y-3.5">
            <div class="p-3 rounded-xl bg-[#0a0b0f] border border-white/10 flex items-center justify-between gap-2 text-xs">
              <span class="font-extrabold text-white truncate">${escapeHTML(d.workTitle)}</span>
              <span class="px-2 py-0.5 rounded-full accent-soft-bg accent-text font-bold font-latin shrink-0">${escapeHTML(locBadge)}</span>
            </div>
            <textarea id="theory-text-inp" rows="4" required maxlength="600" placeholder="${escapeHTML(isAr ? 'اكتب نظريتك أو توقعك للأحداث القادمة أو ملاحظتك على هذه اللحظة...' : 'Write your plot theory or note about this exact moment...')}" class="w-full bg-[#0a0b0f] border border-white/15 focus:border-white/30 rounded-2xl p-3.5 text-sm text-white placeholder-zinc-500 focus:outline-none"></textarea>
            <label class="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input id="theory-spoiler-chk" type="checkbox" checked class="w-4 h-4 accent-rose-600 rounded" />
              <span>⚠️ ${isAr ? 'إخفاء النص بغطاء حرق (Spoiler)' : 'Blur text behind Spoiler shield'}</span>
            </label>
            <div class="grid grid-cols-2 gap-2">
              <button type="submit" class="py-2.5 rounded-xl accent-bg text-white text-xs font-extrabold active:scale-95">📌 ${isAr ? 'حفظ في الدفتر' : 'Save to Vault'}</button>
              <button type="button" onclick="showTheoriesListTab()" class="py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/15 text-zinc-300 text-xs font-bold">${isAr ? 'عرض الدفتر' : 'View Vault'}</button>
            </div>
          </form>`;
        setTimeout(() => document.getElementById('theory-text-inp')?.focus(), 50);
        return;
      }

      const list = (state.theories || []).filter(x => !theoryModalState.filterWorkId || x.workId === theoryModalState.filterWorkId);
      body.innerHTML = `
        ${theoryModalState.filterWorkId ? `
          <div class="flex items-center justify-between gap-2 text-xs">
            <button type="button" onclick="openTheoryComposeForWork('${escapeHTML(theoryModalState.filterWorkId)}')" class="px-3.5 py-1.5 rounded-xl accent-bg text-white font-extrabold active:scale-95">+ ${isAr ? 'إضافة نظرية جديدة' : 'New Theory'}</button>
            <button type="button" onclick="openTheoriesModal('')" class="text-zinc-400 hover:text-white font-bold">${isAr ? 'عرض كل الأعمال' : 'Show all works'}</button>
          </div>` : ''}
        ${list.length ? `<div class="space-y-2.5">${list.map(item => {
          const vm = getTheoryVerdictMeta(item.verdict);
          const pinMeta = item.chapterNum
            ? `${t('chapter')} ${item.chapterNum}${item.page ? ` • ${t('page')} ${item.page}` : ''}`
            : (item.episodeNum ? `${t('episode')} ${item.episodeNum}${item.timeSec ? ` • ${fmtSecMMSS(item.timeSec)}` : ''}` : '');
          return `
            <div class="p-3.5 rounded-2xl bg-[#0e1017] border border-white/[0.09] space-y-2.5">
              <div class="flex items-center justify-between gap-2 text-xs">
                <div class="min-w-0">
                  <h4 class="font-extrabold text-white truncate">${escapeHTML(item.workTitle)}</h4>
                  ${pinMeta ? `<span class="text-[10.5px] accent-text font-bold font-latin">${escapeHTML(pinMeta)}</span>` : ''}
                </div>
                <button type="button" data-arg="${escapeHTML(item.id)}" onclick="cycleTheoryStatus(this.dataset.arg)" class="px-2.5 py-1 rounded-full border text-[10px] font-extrabold shrink-0 active:scale-95 ${vm.cls}" title="${isAr ? 'اضغط لتغيير حالة النظرية' : 'Tap to cycle status'}">${vm.lbl}</button>
              </div>
              <p onclick="this.classList.add('revealed')" class="text-xs text-zinc-200 leading-relaxed whitespace-pre-wrap ${item.spoiler ? 'spoiler-blur' : ''}">${escapeHTML(item.text)}</p>
              <div class="flex items-center justify-between gap-2 pt-1.5 border-t border-white/[0.06] text-[11px]">
                <span class="text-zinc-500">${timeAgo(item.ts)}</span>
                <div class="flex items-center gap-1.5">
                  <button type="button" data-arg="${escapeHTML(item.id)}" onclick="jumpToTheoryMoment(this.dataset.arg)" class="px-2.5 py-1 rounded-lg accent-soft-bg accent-text font-extrabold active:scale-95">↗ ${isAr ? 'انتقال للّحظة' : 'Jump'}</button>
                  <button type="button" data-arg="${escapeHTML(item.id)}" onclick="deleteTheoryItem(this.dataset.arg)" class="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-300 font-bold">🗑️</button>
                </div>
              </div>
            </div>`;
        }).join('')}</div>` : `
          <div class="py-10 text-center space-y-2.5">
            <div class="w-14 h-14 mx-auto rounded-2xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center text-2xl">📌</div>
            <p class="text-sm font-extrabold text-white">${isAr ? 'دفتر نظرياتك فارغ حالياً' : 'No theories saved yet'}</p>
            <p class="text-xs text-zinc-400 max-w-xs mx-auto leading-relaxed">${isAr ? 'اضغط أيقونة 📌 داخل القارئ أو مشغّل الأنمي لحفظ نظريتك على أي صفحة أو دقيقة بالضبط.' : 'Tap 📌 inside the manga reader or anime player to pin your predictions to any exact page or timestamp.'}</p>
          </div>`}`;
    }

    function updateDetailTheoriesBox(workId) {
      const slot = document.getElementById('detail-theories-slot');
      if (!slot) return;
      const isAr = state.lang === 'ar';
      const mine = (state.theories || []).filter(x => x.workId === workId);
      slot.innerHTML = `
        <div class="px-5 sm:px-8 py-4 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2.5 bg-[#0c0e15]">
          <div class="flex items-center gap-2.5 min-w-0">
            <span class="w-8 h-8 rounded-xl bg-violet-500/15 border border-violet-400/30 text-violet-300 flex items-center justify-center text-sm shrink-0">📌</span>
            <div class="min-w-0">
              <p class="text-xs sm:text-sm font-extrabold text-white truncate">${isAr ? 'دفتر نظرياتك وعلاماتك لهذا العمل' : 'Your Theories & Moments for this Title'} <span class="text-zinc-400 font-latin">(${mine.length})</span></p>
              <p class="text-[10.5px] text-zinc-400 truncate">${mine.length ? (isAr ? 'اضغط لعرض توقعاتك أو الانتقال للحظات المحفوظة' : 'View your saved predictions & jump to moments') : (isAr ? 'دوّن توقعك قبل النهاية وارجع شوف هل أصاب!' : 'Record your prediction before the ending!')}</p>
            </div>
          </div>
          <div class="flex items-center gap-1.5 shrink-0">
            <button type="button" data-arg="${escapeHTML(workId)}" onclick="openTheoryComposeForWork(this.dataset.arg)" class="px-3 py-1.5 rounded-xl accent-bg text-white text-xs font-extrabold active:scale-95">+ ${isAr ? 'نظرية' : 'Add'}</button>
            ${mine.length ? `<button type="button" data-arg="${escapeHTML(workId)}" onclick="openTheoriesModal(this.dataset.arg)" class="px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/15 border border-white/10 text-zinc-200 text-xs font-bold active:scale-95">${isAr ? 'عرض' : 'View'}</button>` : ''}
          </div>
        </div>`;
    }

    // ---- H. MOOD & TIME CONCIERGE (3-TAP GUIDED RECOMMENDER) ----
    const moodState = { step: 1, mood: '', length: '', format: 'all', excludeCompleted: true, offset: 0 };

    function openMoodModal() {
      Object.assign(moodState, { step: 1, mood: '', length: '', format: 'all', offset: 0 });
      document.getElementById('mood-modal')?.classList.remove('hidden');
      lockBodyScroll();
      renderMoodModal();
    }
    function closeMoodModal() {
      document.getElementById('mood-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }
    function setMoodStepChoice(key, val) {
      moodState[key] = val;
      moodState.offset = 0;
      if (key === 'mood') moodState.step = 2;
      else if (key === 'length') moodState.step = 3;
      else if (key === 'format') moodState.step = 4;
      renderMoodModal();
    }
    function toggleMoodExcludeCompleted() {
      moodState.excludeCompleted = !moodState.excludeCompleted;
      moodState.offset = 0;
      renderMoodModal();
    }
    function shuffleMoodPicks() {
      moodState.offset += 3;
      renderMoodModal();
    }

    function computeMoodPicks() {
      const moodGenreMap = {
        mystery: ['mystery', 'psychological', 'thriller', 'horror', 'scifi'],
        action: ['action', 'dark_fantasy', 'fantasy', 'adventure', 'shonen', 'supernatural'],
        drama: ['drama', 'historical', 'seinen', 'psychological', 'sports'],
        chill: ['comedy', 'romance', 'slice_of_life', 'adventure', 'fantasy']
      };
      const wanted = new Set(moodGenreMap[moodState.mood] || moodGenreMap.mystery);
      const completedSet = new Set(Object.entries(state.library || {}).filter(([, e]) => e && e.status === 'completed').map(([id]) => id));
      const all = getAllManga();
      const seenFr = new Set();
      const scored = [];

      all.forEach(w => {
        if (moodState.format !== 'all' && w.format !== moodState.format) return;
        const rep = getFranchiseWatchOrder(w)[0] || w;
        if (moodState.excludeCompleted && completedSet.has(rep.id)) return;
        const fk = extractWorkFranchiseKey(rep) || rep.id;
        if (seenFr.has(fk)) return;
        seenFr.add(fk);

        const gMatches = (rep.genres || []).filter(g => wanted.has(g));
        let score = gMatches.length * 24 + Number(rep.sayroAvg || rep.malScore || 7.5) * 4.5 + (Number(rep.globalPop || 0) > 0 ? Math.log10(rep.globalPop) * 3.5 : Number(rep.pop || 75) * 0.15);
        const cnt = Number(rep.realChaptersCount || 0);
        const chainLen = getFranchiseWatchOrder(rep).length;
        if (moodState.length === 'short') {
          if (chainLen === 1 && (cnt === 0 || cnt <= 26)) score += 18;
          else if (chainLen >= 3 || cnt > 60) score -= 18;
        } else if (moodState.length === 'medium') {
          if (chainLen <= 2 && cnt <= 80) score += 12;
        } else if (moodState.length === 'epic') {
          if (chainLen >= 2 || cnt >= 40 || rep.status === 'ongoing') score += 20;
        }
        const pct = Math.min(99, Math.max(72, Math.round(62 + gMatches.length * 10 + Number(rep.malScore || 8) * 1.4)));
        scored.push({ w: rep, score, pct, gMatches });
      });
      scored.sort((a, b) => b.score - a.score);
      if (!scored.length) return [];
      const start = moodState.offset % Math.max(1, scored.length);
      const out = [];
      for (let i = 0; i < Math.min(3, scored.length); i++) out.push(scored[(start + i) % scored.length]);
      return out;
    }

    function renderMoodModal() {
      const body = document.getElementById('mood-modal-body');
      if (!body) return;
      const isAr = state.lang === 'ar';
      document.getElementById('mood-modal-title').textContent = isAr ? '✨ مرشد مزاج الليلة' : '✨ Tonight’s Mood Concierge';
      document.getElementById('mood-modal-sub').textContent = isAr ? '3 نقرات سريعة ونختار لك أفضل 3 أعمال على مقاسك' : '3 quick taps for 3 tailored picks';

      const stepDots = `<div class="flex items-center gap-1.5">${[1, 2, 3].map(n => `<span class="h-1.5 flex-1 rounded-full ${moodState.step >= n ? 'accent-bg' : 'bg-white/10'}"></span>`).join('')}</div>`;

      if (moodState.step === 1) {
        const moods = [
          ['mystery', '🕵️', isAr ? 'شد أعصاب وغموض' : 'Mystery & Mind Games', isAr ? 'تحقيق، تويستات، وإثارة نفسية' : 'Twists, thrillers & psychology'],
          ['action', '⚔️', isAr ? 'حماس وقتالات أسطورية' : 'Epic Action & Battles', isAr ? 'أدرينالين، فانتازيا مظلمة، وقوى خارقة' : 'Adrenaline, dark fantasy & hype'],
          ['drama', '🎭', isAr ? 'دراما وعمق إنساني' : 'Deep Drama & Story', isAr ? 'قصص مؤثرة، تاريخية، وفلسفية' : 'Moving, historical & seinen stories'],
          ['chill', '✨', isAr ? 'خفيف وممتع للروقان' : 'Light, Fun & Chill', isAr ? 'كوميديا، رومانسية، وأجواء مريحة' : 'Comedy, romance & feel-good']
        ];
        body.innerHTML = `${stepDots}<h4 class="text-sm font-extrabold text-white">${isAr ? '1 / 3 — وش مزاجك الليلة؟' : '1 / 3 — What’s your mood tonight?'}</h4>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">${moods.map(([k, ic, title, desc]) => `
            <button type="button" onclick="setMoodStepChoice('mood','${k}')" class="p-4 rounded-2xl bg-[#0e1017] hover:bg-[#171b28] border border-white/10 hover:border-white/25 text-start space-y-1 active:scale-[0.98] transition">
              <span class="text-2xl block">${ic}</span>
              <p class="text-xs sm:text-sm font-extrabold text-white">${title}</p>
              <p class="text-[11px] text-zinc-400">${desc}</p>
            </button>`).join('')}</div>`;
        return;
      }

      if (moodState.step === 2) {
        const lens = [
          ['short', '⚡', isAr ? 'سهرة قصيرة وسريعة' : 'Short Binge', isAr ? 'عمل بموسم واحد أو حلقات قليلة تخلصه بسرعة' : 'Single season / crisp short read'],
          ['medium', '🧭', isAr ? 'رحلة متوسطة متوازنة' : 'Balanced Journey', isAr ? 'موسمان أو قصة متماسكة بدون مطّ' : '1–2 seasons, tight pacing'],
          ['epic', '🏔️', isAr ? 'ملحمة طويلة أعيش فيها' : 'Long Epic Saga', isAr ? 'سلسلة متعددة المواسم أو فصول غنية' : 'Multi-season epic or long manga']
        ];
        body.innerHTML = `${stepDots}<h4 class="text-sm font-extrabold text-white">${isAr ? '2 / 3 — كم وقتك المتاح؟' : '2 / 3 — How much time do you have?'}</h4>
          <div class="space-y-2.5">${lens.map(([k, ic, title, desc]) => `
            <button type="button" onclick="setMoodStepChoice('length','${k}')" class="w-full p-3.5 rounded-2xl bg-[#0e1017] hover:bg-[#171b28] border border-white/10 hover:border-white/25 flex items-center gap-3 text-start active:scale-[0.98] transition">
              <span class="w-11 h-11 rounded-xl accent-soft-bg border accent-border/35 flex items-center justify-center text-xl shrink-0">${ic}</span>
              <div><p class="text-xs sm:text-sm font-extrabold text-white">${title}</p><p class="text-[11px] text-zinc-400 mt-0.5">${desc}</p></div>
            </button>`).join('')}</div>`;
        return;
      }

      if (moodState.step === 3) {
        const fmts = [
          ['anime', '🎬', isAr ? 'أنمي للمشاهدة' : 'Anime'],
          ['manga', '📖', isAr ? 'مانجا يابانية' : 'Manga'],
          ['manhwa', '📱', isAr ? 'مانهوا كورية' : 'Manhwa'],
          ['all', '🌌', isAr ? 'فاجئني (الكل)' : 'Surprise Me (All)']
        ];
        body.innerHTML = `${stepDots}<h4 class="text-sm font-extrabold text-white">${isAr ? '3 / 3 — تفضل تشاهد أو تقرأ؟' : '3 / 3 — Watch or Read?'}</h4>
          <div class="grid grid-cols-2 gap-2.5">${fmts.map(([k, ic, title]) => `
            <button type="button" onclick="setMoodStepChoice('format','${k}')" class="p-4 rounded-2xl bg-[#0e1017] hover:bg-[#171b28] border border-white/10 hover:border-white/25 text-center space-y-1.5 active:scale-[0.97] transition">
              <span class="text-2xl block">${ic}</span>
              <p class="text-xs sm:text-sm font-extrabold text-white">${title}</p>
            </button>`).join('')}</div>`;
        return;
      }

      const picks = computeMoodPicks();
      body.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h4 class="text-sm font-extrabold text-white">🎯 ${isAr ? 'أفضل 3 ترشيحات لمزاجك الآن:' : 'Top 3 Tailored Picks for You:'}</h4>
          <label class="inline-flex items-center gap-1.5 text-[11px] text-zinc-300 cursor-pointer">
            <input type="checkbox" ${moodState.excludeCompleted ? 'checked' : ''} onchange="toggleMoodExcludeCompleted()" class="accent-rose-600" />
            <span>${isAr ? 'استبعاد المكتمل' : 'Hide completed'}</span>
          </label>
        </div>
        ${picks.length ? `<div class="space-y-2.5">${picks.map((p, idx) => `
          <div data-arg="${escapeHTML(p.w.id)}" onclick="closeMoodModal();openDetailModal(this.dataset.arg)" class="p-3 rounded-2xl bg-[#0e1017] hover:bg-[#161a26] border ${idx === 0 ? 'accent-border/60' : 'border-white/10'} flex items-center gap-3 cursor-pointer active:scale-[0.99] transition">
            <div class="w-14 h-20 rounded-xl overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(p.w)}</div>
            <div class="min-w-0 flex-1 space-y-1">
              <div class="flex items-center gap-1.5 flex-wrap">
                <span class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 text-[10px] font-black font-latin">${p.pct}% ${isAr ? 'تطابق' : 'Match'}</span>
                <span class="text-[10.5px] font-bold text-amber-400 font-latin">★ ${p.w.sayroCount ? p.w.sayroAvg : p.w.malScore}</span>
              </div>
              <h5 class="text-xs sm:text-sm font-extrabold text-white truncate">${escapeHTML(loc(p.w.title))}</h5>
              <p class="text-[11px] text-zinc-400 line-clamp-2">${escapeHTML(loc(p.w.synopsis))}</p>
            </div>
          </div>`).join('')}</div>` : `<p class="text-xs text-zinc-400 text-center py-6">${t('noResults')}</p>`}
        <div class="grid grid-cols-2 gap-2 pt-1">
          <button type="button" onclick="shuffleMoodPicks()" class="py-2.5 rounded-xl accent-bg text-white text-xs font-extrabold active:scale-95">🎲 ${isAr ? '3 اقتراحات أخرى' : 'Shuffle Next 3'}</button>
          <button type="button" onclick="openMoodModal()" class="py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-zinc-200 text-xs font-bold active:scale-95">↺ ${isAr ? 'تغيير المزاج' : 'Change Mood'}</button>
        </div>`;
    }

    // ---- I. SAYRØ WRAPPED (5-SLIDE INTERACTIVE STORY + SHAREABLE POSTER) ----
    const wrappedState = { slide: 0, data: null };

    function computeWrappedData() {
      const all = getAllManga();
      const stats = getUserStats();
      const libEntries = Object.entries(state.library || {}).map(([id, e]) => ({ w: all.find(x => x.id === id), e })).filter(x => x.w);
      const genreCounts = {};
      const creatorCounts = {};
      libEntries.forEach(({ w }) => {
        (w.genres || []).forEach(g => { genreCounts[g] = (genreCounts[g] || 0) + 2; });
        const cr = loc(w.author);
        if (cr) creatorCounts[cr] = (creatorCounts[cr] || 0) + 1;
      });
      ((state.userProfile && state.userProfile.favoriteGenres) || []).forEach(g => { genreCounts[g] = (genreCounts[g] || 0) + 1; });

      const topGenres = Object.entries(genreCounts).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
      const topCreator = Object.entries(creatorCounts).sort((a, b) => b[1] - a[1])[0]?.[0] || (state.lang === 'ar' ? 'مستكشف متنوع' : 'Eclectic Explorer');
      const topRated = Object.entries(state.sayroRatings || {})
        .filter(([, r]) => r && r.userScore)
        .sort((a, b) => b[1].userScore - a[1].userScore)
        .slice(0, 3)
        .map(([id, r]) => ({ w: all.find(x => x.id === id), score: r.userScore }))
        .filter(x => x.w);
      const topArenaEntry = Object.entries(state.arenaWins || {}).sort((a, b) => Number(b[1]) - Number(a[1]))[0];
      const arenaChamp = topArenaEntry ? all.find(x => x.id === topArenaEntry[0]) : null;

      // Persona assignment
      const g0 = topGenres[0] || 'action';
      let persona = { icon: '⚡', ar: 'مستكشف سايرو النخبة', en: 'Elite SAYRØ Explorer', subAr: 'ذوقك يجمع بين الإثارة والجودة التحريرية العالية', subEn: 'You balance high-craft storytelling with pure adrenaline' };
      if (state.nightOwlUnlocked && ['mystery', 'psychological', 'thriller'].includes(g0)) {
        persona = { icon: '🦉', ar: 'محقق منتصف الليل', en: 'Midnight Detective', subAr: 'تعشق الغموض والتويستات النفسية في هدوء الليل', subEn: 'Thrives on psychological thrillers & late-night twists' };
      } else if (['mystery', 'psychological', 'thriller'].includes(g0)) {
        persona = { icon: '🕵️', ar: 'العقل التحليلي', en: 'Mastermind Analyst', subAr: 'تجذبك القصص الذكية والصراعات النفسية المعقدة', subEn: 'Drawn to mind games, mysteries & layered narratives' };
      } else if (['dark_fantasy', 'horror'].includes(g0)) {
        persona = { icon: '🗡️', ar: 'سيد الفانتازيا المظلمة', en: 'Dark Fantasy Sovereign', subAr: 'تنجذب للعوالم القاسية والملحمية ذات العمق الفلسفي', subEn: 'Captivated by brutal worlds & philosophical epics' };
      } else if (['action', 'adventure', 'shonen'].includes(g0)) {
        persona = { icon: '🔥', ar: 'صياد الملاحم', en: 'Shonen & Action Hunter', subAr: 'تعيش اللحظات الحماسية والمعارك التي لا تُنسى', subEn: 'Lives for iconic battles & unstoppable momentum' };
      } else if (['drama', 'historical', 'seinen'].includes(g0)) {
        persona = { icon: '🎞️', ar: 'متذوق الدراما الرفيعة', en: 'Prestige Drama Connoisseur', subAr: 'تختار القصص العميقة وبناء الشخصيات الخالدة', subEn: 'Appreciates deep character arcs & timeless craft' };
      }

      return {
        stats,
        animeWatchCnt: (state.animeHistory || []).length,
        mangaReadCnt: (state.history || []).length,
        theoriesCnt: (state.theories || []).length,
        guessWins: Number((state.dailyGuess && state.dailyGuess.wins) || 0),
        topGenres,
        topCreator,
        topRated,
        arenaChamp,
        persona
      };
    }

    function openWrappedModal() {
      wrappedState.slide = 0;
      wrappedState.data = computeWrappedData();
      document.getElementById('wrapped-modal')?.classList.remove('hidden');
      lockBodyScroll();
      renderWrappedModal();
    }
    function closeWrappedModal() {
      document.getElementById('wrapped-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }
    function nextWrappedSlide() {
      if (wrappedState.slide < 4) { wrappedState.slide++; renderWrappedModal(); }
    }
    function prevWrappedSlide() {
      if (wrappedState.slide > 0) { wrappedState.slide--; renderWrappedModal(); }
    }
    function goWrappedSlide(i) {
      wrappedState.slide = Math.max(0, Math.min(4, Number(i) || 0));
      renderWrappedModal();
    }

    function renderWrappedModal() {
      const body = document.getElementById('wrapped-modal-body');
      if (!body || !wrappedState.data) return;
      const d = wrappedState.data;
      const isAr = state.lang === 'ar';
      const u = getActiveUser();
      const name = u ? u.name : (isAr ? 'بطل سايرو' : 'SAYRØ Fan');
      const s = wrappedState.slide;

      const bars = `<div class="flex items-center gap-1.5">
        ${[0,1,2,3,4].map(i => `<button type="button" onclick="goWrappedSlide(${i})" class="h-1.5 flex-1 rounded-full transition ${i <= s ? 'accent-bg' : 'bg-white/15'}"></button>`).join('')}
        <button type="button" onclick="closeWrappedModal()" aria-label="إغلاق" class="w-7 h-7 ms-1 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs flex items-center justify-center shrink-0">✕</button>
      </div>`;

      let content = '';
      if (s === 0) {
        content = `
          <div class="wrapped-slide-in py-6 text-center space-y-4">
            <span class="px-3 py-1 rounded-full accent-soft-bg border accent-border/40 text-xs font-black accent-text font-latin">SAYRØ WRAPPED</span>
            <h2 class="font-display text-3xl sm:text-4xl text-white leading-tight">${isAr ? `حصادك في سايرو يا ${escapeHTML(name)}` : `${escapeHTML(name)}’s SAYRØ Wrapped`}</h2>
            <p class="text-xs sm:text-sm text-zinc-300 leading-relaxed">${isAr ? 'نظرة سريعة على رحلتك بين الأنمي والمانجا، ذوقك الحقيقي، وشخصيتك كمتابع.' : 'A look back at your anime & manga journey, taste DNA, and viewer persona.'}</p>
            <div class="grid grid-cols-3 gap-2.5 pt-2">
              <div class="p-3 rounded-2xl bg-[#0a0b0f] border border-white/10"><strong class="text-2xl font-black text-white font-latin block">${d.stats.totalLib}</strong><span class="text-[10.5px] text-zinc-400">${isAr ? 'في مكتبتك' : 'In Library'}</span></div>
              <div class="p-3 rounded-2xl bg-[#0a0b0f] border border-white/10"><strong class="text-2xl font-black accent-text font-latin block">${d.stats.xp}</strong><span class="text-[10.5px] text-zinc-400">XP</span></div>
              <div class="p-3 rounded-2xl bg-[#0a0b0f] border border-white/10"><strong class="text-2xl font-black text-emerald-400 font-latin block">${d.stats.completedCnt}</strong><span class="text-[10.5px] text-zinc-400">${isAr ? 'مكتمل' : 'Completed'}</span></div>
            </div>
          </div>`;
      } else if (s === 1) {
        content = `
          <div class="wrapped-slide-in py-4 space-y-4">
            <span class="text-xs font-black text-sky-300">🧬 ${isAr ? 'بصمة ذوقك' : 'Your Taste DNA'}</span>
            <h3 class="text-xl font-black text-white">${isAr ? 'التصنيفات التي سيطرت على شاشتك' : 'Genres That Ruled Your Screen'}</h3>
            <div class="space-y-2.5">
              ${(d.topGenres.length ? d.topGenres : ['mystery', 'action', 'drama']).map((g, idx) => `
                <div class="p-3.5 rounded-2xl bg-[#0a0b0f] border ${idx === 0 ? 'accent-border/60' : 'border-white/10'} flex items-center justify-between">
                  <div class="flex items-center gap-3"><span class="w-8 h-8 rounded-xl ${idx === 0 ? 'accent-bg text-white' : 'bg-white/10 text-zinc-300'} font-black font-latin flex items-center justify-center">#${idx + 1}</span><span class="text-sm font-extrabold text-white">${escapeHTML(genreLabel(g))}</span></div>
                  ${idx === 0 ? `<span class="text-xs font-black accent-text">👑 Top</span>` : ''}
                </div>`).join('')}
            </div>
            <div class="p-3.5 rounded-2xl bg-gradient-to-r from-violet-500/15 to-transparent border border-violet-400/25">
              <span class="text-[11px] text-zinc-400 block">${isAr ? 'أكثر استوديو / مؤلف تابعته:' : 'Most Followed Studio / Author:'}</span>
              <strong class="text-sm font-black text-white mt-0.5 block">🎬 ${escapeHTML(d.topCreator)}</strong>
            </div>
          </div>`;
      } else if (s === 2) {
        content = `
          <div class="wrapped-slide-in py-6 text-center space-y-4">
            <span class="text-xs font-black text-amber-300">✨ ${isAr ? 'شخصيتك في سايرو' : 'Your SAYRØ Persona'}</span>
            <div class="w-24 h-24 mx-auto rounded-3xl accent-soft-bg border accent-border/50 flex items-center justify-center text-5xl shadow-2xl">${d.persona.icon}</div>
            <h3 class="font-display text-3xl text-white">${escapeHTML(isAr ? d.persona.ar : d.persona.en)}</h3>
            <p class="text-xs sm:text-sm text-zinc-300 leading-relaxed max-w-xs mx-auto">${escapeHTML(isAr ? d.persona.subAr : d.persona.subEn)}</p>
            <div class="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/[0.06] border border-white/10 text-xs font-bold text-zinc-200">${d.stats.rank.icon} ${d.stats.rank[state.lang]} • ${d.theoriesCnt} ${isAr ? 'نظريات' : 'Theories'} • ${d.guessWins} ${isAr ? 'انتصارات يومية' : 'Daily Wins'}</div>
          </div>`;
      } else if (s === 3) {
        content = `
          <div class="wrapped-slide-in py-4 space-y-4">
            <span class="text-xs font-black text-emerald-300">🏆 ${isAr ? 'قمة اختياراتك' : 'Your Peak Picks'}</span>
            <h3 class="text-xl font-black text-white">${isAr ? 'الأعمال الأعلى تقييماً لديك' : 'Your Highest-Rated Masterpieces'}</h3>
            ${d.topRated.length ? `<div class="space-y-2.5">${d.topRated.map(r => `
              <div class="p-2.5 rounded-2xl bg-[#0a0b0f] border border-white/10 flex items-center gap-3">
                <div class="w-11 h-16 rounded-xl overflow-hidden shrink-0">${renderCoverMedia(r.w)}</div>
                <div class="min-w-0 flex-1"><h4 class="text-xs sm:text-sm font-extrabold text-white truncate">${escapeHTML(loc(r.w.title))}</h4><p class="text-xs font-black text-amber-400 font-latin mt-0.5">★ ${r.score} / 10</p></div>
              </div>`).join('')}</div>` : `<p class="text-xs text-zinc-400 py-4 text-center">${isAr ? 'قيّم أعمالك المفضلة لتظهر في قائمة قمتك!' : 'Rate your favorites to highlight them here!'}</p>`}
            ${d.arenaChamp ? `
              <div class="p-3 rounded-2xl bg-amber-500/10 border border-amber-400/35 flex items-center gap-3">
                <span class="text-2xl shrink-0">⚔️</span>
                <div class="min-w-0"><span class="text-[10.5px] font-bold text-amber-200 block">${isAr ? 'بطل حلبة 1v1 الخاص بك:' : 'Your 1v1 Arena Champion:'}</span><strong class="text-xs sm:text-sm font-black text-white truncate block">${escapeHTML(loc(d.arenaChamp.title))}</strong></div>
              </div>` : ''}
          </div>`;
      } else {
        content = `
          <div class="wrapped-slide-in space-y-3 text-center">
            <h3 class="text-sm font-extrabold text-white">🎁 ${isAr ? 'بطاقة ملخّصك جاهزة للمشاركة!' : 'Your Wrapped Card is Ready!'}</h3>
            <div class="rounded-2xl overflow-hidden border border-white/12 bg-[#07080c] flex items-center justify-center">
              <canvas id="wrapped-poster-canvas" class="max-w-full max-h-[50vh] w-auto h-auto block"></canvas>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <button type="button" onclick="downloadWrappedCard()" class="py-2.5 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/15 text-white text-xs font-extrabold active:scale-95">⬇️ ${isAr ? 'حفظ PNG' : 'Save PNG'}</button>
              <button type="button" onclick="shareWrappedCard()" class="py-2.5 rounded-xl accent-bg text-white text-xs font-extrabold active:scale-95 shadow">🚀 ${isAr ? 'مشاركة' : 'Share'}</button>
            </div>
          </div>`;
      }

      body.innerHTML = `
        ${bars}
        <div class="min-h-[340px] flex flex-col justify-center">${content}</div>
        <div class="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.08]">
          <button type="button" onclick="prevWrappedSlide()" ${s === 0 ? 'disabled' : ''} class="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/15 text-xs font-bold text-zinc-200 disabled:opacity-30">${isAr ? 'السابق' : 'Back'}</button>
          <span class="text-[11px] font-bold text-zinc-500 font-latin">${s + 1} / 5</span>
          ${s < 4 ? `<button type="button" onclick="nextWrappedSlide()" class="px-4 py-2 rounded-xl accent-bg text-xs font-extrabold text-white active:scale-95">${isAr ? 'التالي' : 'Next'}</button>` : `<button type="button" onclick="closeWrappedModal()" class="px-4 py-2 rounded-xl bg-white/10 text-xs font-extrabold text-white">${isAr ? 'إغلاق' : 'Done'}</button>`}
        </div>`;

      if (s === 4) setTimeout(() => renderWrappedCanvasCard(), 30);
    }

    function renderWrappedCanvasCard() {
      const c = document.getElementById('wrapped-poster-canvas');
      if (!c || !wrappedState.data) return;
      const d = wrappedState.data;
      const isAr = state.lang === 'ar';
      const W = 900, H = 1280;
      c.width = W; c.height = H;
      const ctx = c.getContext('2d');
      if (!ctx) return;

      const bg = ctx.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#180915'); bg.addColorStop(0.5, '#090b12'); bg.addColorStop(1, '#0c1122');
      ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(244,63,94,0.45)'; ctx.lineWidth = 3; ctx.strokeRect(26, 26, W - 52, H - 52);

      ctx.fillStyle = '#f43f5e'; ctx.font = '800 26px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('SAYRØ WRAPPED • 2026', W / 2, 92);

      const u = getActiveUser();
      const handle = (state.userProfile && state.userProfile.username) ? '@' + state.userProfile.username : (u ? u.name : 'SAYRØ');
      ctx.fillStyle = '#ffffff'; ctx.font = '900 44px "Cairo", sans-serif';
      ctx.fillText(d.persona.icon + ' ' + (isAr ? d.persona.ar : d.persona.en), W / 2, 185);
      ctx.fillStyle = '#a1a1aa'; ctx.font = '700 24px "Space Grotesk", "Cairo", sans-serif';
      ctx.fillText(handle, W / 2, 236);

      // 3 Stat Tiles
      const tiles = [
        [String(d.stats.totalLib), isAr ? 'عمل بالمكتبة' : 'Library'],
        [String(d.stats.xp), 'XP'],
        [String(d.stats.completedCnt), isAr ? 'مكتمل' : 'Completed']
      ];
      tiles.forEach(([num, lbl], i) => {
        const bx = 66 + i * 264, by = 290;
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.beginPath(); ctx.roundRect(bx, by, 240, 150, 22); ctx.fill();
        ctx.fillStyle = i === 1 ? '#f43f5e' : '#ffffff';
        ctx.font = '900 50px "Space Grotesk", sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(num, bx + 120, by + 78);
        ctx.fillStyle = '#a1a1aa'; ctx.font = '700 22px "Cairo", sans-serif';
        ctx.fillText(lbl, bx + 120, by + 122);
      });

      // Top Genres
      ctx.fillStyle = '#71717a'; ctx.font = '700 22px "Cairo", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(isAr ? 'أبرز تصنيفاتك' : 'TOP GENRES', W / 2, 520);
      ctx.fillStyle = '#ffffff'; ctx.font = '800 32px "Cairo", sans-serif';
      ctx.fillText((d.topGenres.length ? d.topGenres : ['mystery', 'action']).map(genreLabel).join('  •  '), W / 2, 574);

      // Favorite Creator & Top Work
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      ctx.beginPath(); ctx.roundRect(66, 636, W - 132, 160, 24); ctx.fill();
      ctx.fillStyle = '#a1a1aa'; ctx.font = '700 22px "Cairo", sans-serif';
      ctx.fillText(isAr ? 'الاستوديو / المؤلف المفضل' : 'FAVORITE STUDIO / AUTHOR', W / 2, 692);
      ctx.fillStyle = '#fbbf24'; ctx.font = '900 34px "Cairo", sans-serif';
      ctx.fillText(d.topCreator.slice(0, 34), W / 2, 750);

      if (d.topRated.length) {
        ctx.fillStyle = '#a1a1aa'; ctx.font = '700 22px "Cairo", sans-serif';
        ctx.fillText(isAr ? 'أعلى أعمالك تقييماً' : 'TOP RATED PICKS', W / 2, 868);
        d.topRated.slice(0, 3).forEach((r, i) => {
          ctx.fillStyle = '#ffffff'; ctx.font = '800 28px "Cairo", sans-serif';
          ctx.fillText(`★ ${r.score}/10  —  ${loc(r.w.title).slice(0, 32)}`, W / 2, 926 + i * 54);
        });
      }

      ctx.fillStyle = '#f43f5e'; ctx.font = '800 26px "Space Grotesk", sans-serif';
      ctx.fillText('SAYRØ | سايرو', W / 2, H - 68);
    }

    function downloadWrappedCard() {
      const c = document.getElementById('wrapped-poster-canvas');
      if (!c) return;
      try {
        const a = document.createElement('a');
        a.href = c.toDataURL('image/png');
        a.download = 'sayro-wrapped.png';
        a.click();
        showToast(state.lang === 'ar' ? '✓ تم حفظ بطاقة Wrapped!' : '✓ Wrapped card saved!');
      } catch {}
    }

    async function shareWrappedCard() {
      const c = document.getElementById('wrapped-poster-canvas');
      if (!c) return;
      try {
        const blob = await new Promise(res => c.toBlob(res, 'image/png'));
        const file = new File([blob], 'sayro-wrapped.png', { type: 'image/png' });
        if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
          await navigator.share({ title: 'My SAYRØ Wrapped', files: [file] });
          return;
        }
      } catch {}
      downloadWrappedCard();
    }


    // =========================================================================
    // 27. SAYRØ v99 INTUITIVE ESSENTIALS:
    //     • Share SAYRØ App/Website + One-Tap Copy URL
    //     • Recent Search History + Clear Search Controls
    //     • Copy Work Title
    //     • Report Broken Link / Missing Chapter / Feedback Modal
    //     • About SAYRØ v99 + Storage & Cover Cache Cleaner
    // =========================================================================
    const SAYRO_PUBLIC_URL = 'https://rhmdan927-pixe.github.io/sayro/';

    function recordRecentSearch(q) {
      const clean = stripControlChars(q || '', 80);
      if (clean.length < 2) return;
      const list = (state.recentSearches || []).filter(x => normalizeArabic(x) !== normalizeArabic(clean));
      list.unshift(clean);
      state.recentSearches = list.slice(0, 8);
      scheduleSaveState(250);
    }

    function applyRecentSearch(q) {
      const inp = document.getElementById('instant-search-input');
      if (inp) {
        inp.value = q || '';
        renderInstantSearch();
        inp.focus();
      }
    }

    function clearRecentSearches() {
      state.recentSearches = [];
      saveState();
      renderInstantSearch();
    }

    function clearInstantSearchInput() {
      const inp = document.getElementById('instant-search-input');
      if (inp) { inp.value = ''; inp.focus(); }
      renderInstantSearch();
    }

    function clearSearchResultsInput() {
      const inp = document.getElementById('sr-query-input');
      searchResultsState.query = '';
      if (inp) { inp.value = ''; inp.focus(); }
      renderSearchResultsPage();
    }

    async function copyTextRobust(text) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch {}
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus(); ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
      } catch { return false; }
    }

    async function shareSayroApp() {
      const isAr = state.lang === 'ar';
      const title = isAr ? 'سايرو / SAYRØ — منصة الأنمي والمانجا والمانهوا' : 'SAYRØ — Anime, Manga & Manhwa Platform';
      const text = isAr
        ? 'جرّب سايرو (SAYRØ) — منصة أنمي ومانجا ومانهوا بتصميم داكن فخم، قراءة أوفلاين، مشاهدة جماعية، ومجتمع متكامل!'
        : 'Check out SAYRØ — a dark-editorial anime, manga & manhwa app with offline chapters, Watch Parties & community!';
      if (navigator.share) {
        try {
          await navigator.share({ title, text, url: SAYRO_PUBLIC_URL });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      await copySayroAppUrl();
    }

    async function copySayroAppUrl() {
      const ok = await copyTextRobust(SAYRO_PUBLIC_URL);
      showToast(ok
        ? (state.lang === 'ar' ? '🔗 تم نسخ رابط سايرو — شاركه مع أصدقائك الآن!' : '🔗 SAYRØ link copied — share it with your friends!')
        : SAYRO_PUBLIC_URL);
    }

    async function copyWorkTitle(workId) {
      const w = getAllManga().find(x => x.id === workId);
      if (!w) return;
      const ar = loc(w.title, 'ar');
      const en = loc(w.title, 'en');
      const txt = (ar && en && ar !== en) ? `${ar} (${en})` : (ar || en);
      const ok = await copyTextRobust(txt);
      showToast(ok ? (state.lang === 'ar' ? `📋 تم نسخ: ${txt}` : `📋 Copied: ${txt}`) : txt);
    }

    // ---- REPORT BROKEN LINK / ISSUE MODAL ----
    const reportIssueState = { workId: '', workTitle: '', contextLabel: '', reason: 'broken_link' };

    function openReportIssueModal(workId = '', contextLabel = '') {
      const w = workId ? getAllManga().find(x => x.id === workId) : null;
      reportIssueState.workId = w ? w.id : '';
      reportIssueState.workTitle = w ? loc(w.title) : '';
      reportIssueState.contextLabel = contextLabel || '';
      reportIssueState.reason = 'broken_link';
      const modal = document.getElementById('report-issue-modal');
      if (!modal) return;
      modal.classList.remove('hidden');
      lockBodyScroll();
      renderReportIssueModal();
    }

    function openReportIssueFromPlayer() {
      const { anime, ep } = getCurrentAnimeAndEp();
      if (!anime) { openReportIssueModal(); return; }
      const ctx = ep ? `${t('episode')} ${ep.number}` : '';
      openReportIssueModal(anime.id, ctx);
    }

    function closeReportIssueModal() {
      document.getElementById('report-issue-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    function setReportReason(r) {
      reportIssueState.reason = r;
      renderReportIssueModal();
    }

    function renderReportIssueModal() {
      const body = document.getElementById('report-issue-body');
      if (!body) return;
      const isAr = state.lang === 'ar';
      document.getElementById('rep-modal-title').textContent = isAr ? '🚩 الإبلاغ عن مشكلة أو اقتراح' : '🚩 Report an Issue / Feedback';
      document.getElementById('rep-modal-sub').textContent = reportIssueState.workTitle
        ? `${reportIssueState.workTitle}${reportIssueState.contextLabel ? ' • ' + reportIssueState.contextLabel : ''}`
        : (isAr ? 'يصل بلاغك مباشرة لإدارة سايرو' : 'Sent directly to the SAYRØ team');

      const reasons = [
        ['broken_link', isAr ? '🔗 رابط الحلقة/الفصل لا يعمل' : '🔗 Broken stream / link'],
        ['missing_sub', isAr ? '💬 لا توجد ترجمة عربية' : '💬 Missing Arabic subtitles'],
        ['wrong_order', isAr ? '🔢 خطأ في ترتيب المواسم/الفصول' : '🔢 Wrong season/chapter order'],
        ['missing_ep', isAr ? '📭 حلقة أو فصل ناقص' : '📭 Missing episode / chapter'],
        ['suggestion', isAr ? '💡 اقتراح أو فكرة جديدة' : '💡 Feature suggestion']
      ];
      body.innerHTML = `
        <form onsubmit="submitReportIssue(event)" class="space-y-3.5">
          <div class="space-y-1.5">
            <span class="text-xs font-extrabold text-zinc-300 block">${isAr ? 'نوع البلاغ:' : 'Issue Type:'}</span>
            <div class="grid grid-cols-1 gap-1.5">
              ${reasons.map(([k, lbl]) => `
                <button type="button" onclick="setReportReason('${k}')" class="px-3.5 py-2.5 rounded-xl border text-xs font-extrabold text-start transition active:scale-[0.99] ${reportIssueState.reason === k ? 'accent-bg border-transparent text-white shadow' : 'bg-[#0a0b0f] border-white/10 text-zinc-300 hover:border-white/25'}">${lbl}</button>`).join('')}
            </div>
          </div>
          <textarea id="rep-note-inp" rows="3" maxlength="400" placeholder="${escapeHTML(isAr ? 'تفاصيل إضافية اختيارية (مثلاً رقم السيرفر أو الحلقة)...' : 'Optional details (e.g. server name or episode #)...')}" class="w-full bg-[#0a0b0f] border border-white/12 focus:border-white/30 rounded-xl p-3 text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none"></textarea>
          <button type="submit" class="w-full py-3 rounded-xl accent-bg text-white text-xs sm:text-sm font-black shadow active:scale-[0.98]">🚀 ${isAr ? 'إرسال البلاغ الآن' : 'Submit Report'}</button>
        </form>`;
    }

    async function submitReportIssue(e) {
      if (e && typeof e.preventDefault === 'function') e.preventDefault();
      if (!sayroCheckRateLimit('report_issue', 3, 60000)) return;
      const note = stripControlChars(document.getElementById('rep-note-inp')?.value || '', 320);
      const u = getActiveUser();
      const summary = `[${reportIssueState.reason}] ${reportIssueState.workTitle || 'General'}${reportIssueState.contextLabel ? ' (' + reportIssueState.contextLabel + ')' : ''}${note ? ' — ' + note : ''}${u ? ' [by ' + u.name + ']' : ''}`.slice(0, 440);
      logSiteError('User Report', summary);
      // Deliver user reports directly to Firestore errorLogs (strictly validated by firestore.rules)
      if (fb.ready && fb.db && fb.fsMod && fb.user && !fb.user.isAnonymous && !isCloudOwner()) {
        try {
          const now = Date.now();
          const repId = 'rep_' + now + '_' + Math.random().toString(36).slice(2, 7);
          await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'errorLogs', repId), {
            id: repId,
            type: 'User Report',
            message: summary,
            source: String(reportIssueState.workId || '').slice(0, 120),
            line: 0,
            view: String(currentView || 'home').slice(0, 40),
            ua: String(navigator.userAgent || '').slice(0, 100),
            ts: now,
            reporterUid: fb.user.uid
          });
        } catch {}
      }
      closeReportIssueModal();
      showToast(state.lang === 'ar' ? '✅ تم إرسال بلاغك مباشرة لفريق سايرو — شكراً لمساعدتك!' : '✅ Report delivered to SAYRØ team — thank you!');
    }

    // ---- ABOUT SAYRØ v99 + CACHE CLEANER ----
    async function openAboutSayroModal() {
      const modal = document.getElementById('about-sayro-modal');
      const body = document.getElementById('about-sayro-body');
      if (!modal || !body) return;
      modal.classList.remove('hidden');
      lockBodyScroll();
      const isAr = state.lang === 'ar';
      document.getElementById('about-modal-title').textContent = isAr ? '✨ حول سايرو — الإصدار v99' : '✨ About SAYRØ — v99';
      document.getElementById('about-modal-sub').textContent = isAr ? 'آخر التحديثات وإدارة الذاكرة السريعة' : 'Latest highlights & quick cache manager';

      const offCnt = Object.keys(state.offlineChapters || {}).length;
      const coversCnt = Object.keys(coverCache || {}).length;
      let estTxt = isAr ? 'غير متاح' : 'N/A';
      try {
        if (navigator.storage && navigator.storage.estimate) {
          const est = await navigator.storage.estimate();
          if (est && typeof est.usage === 'number') {
            estTxt = `${(est.usage / (1024 * 1024)).toFixed(1)} MB`;
          }
        }
      } catch {}

      body.innerHTML = `
        <div class="p-4 rounded-2xl bg-gradient-to-br from-rose-500/15 via-[#10131e] to-violet-500/10 border border-white/12 space-y-2">
          <div class="flex items-center justify-between">
            <span class="font-latin font-black text-base tracking-[0.14em] text-white">SAYR<span class="accent-text">Ø</span> <span class="text-xs font-bold text-zinc-400">v99</span></span>
            <span class="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 text-[10px] font-extrabold">${isAr ? 'محدّث ✓' : 'Latest ✓'}</span>
          </div>
          <p class="text-xs text-zinc-300 leading-relaxed">${t('footerDesc')}</p>
        </div>

        <div class="space-y-1.5 text-xs">
          <p class="font-extrabold text-zinc-300">🆕 ${isAr ? 'أبرز مزايا v99:' : 'Highlights in v99:'}</p>
          <ul class="space-y-1.5 text-[11.5px] text-zinc-300 list-disc ps-5 leading-relaxed">
            <li>${isAr ? 'محرك بحث فائق الدقة (عربي/إنجليزي/نطقي) مع سجل بحث أخير وترتيب ذكي للسلاسل' : 'Ultra-precise Arabic/English/phonetic search with recent searches & ordered franchises'}</li>
            <li>${isAr ? 'استوديو لقطات البانل + حلبة 1v1 بصور عالية الدقة متوافقة مع جميع الأجهزة' : 'Panel Snap Studio & 1v1 Arena with full CORS-safe poster rendering'}</li>
            <li>${isAr ? 'جسر الأنمي→المانجا، موسوعة مؤدي الأصوات، دفتر النظريات، مزاج الليلة، وSAYRØ Wrapped' : 'Anime→Manga Bridge, Seiyuu Explorer, Theory Vault, Mood Concierge & Wrapped'}</li>
            <li>${isAr ? 'مشاركة سايرو بضغطة، نسخ أسماء الأعمال، والإبلاغ السريع عن الروابط المعطّلة' : 'One-tap Share SAYRØ, Copy Title & Broken Link Reporting'}</li>
            <li>${isAr ? 'تحصين أمني شامل + تحميل ذكي عند الطلب لقواعد البيانات لسرعة فائقة وتحمّل آلاف الزوار' : 'Full security hardening + scalable on-demand cloud queries built for thousands of visitors'}</li>
            <li>${isAr ? 'نظام عضوية سايرو+ (10 حلقات مجانية + أكواد تفعيل محمية على السيرفر + مزايا VIP حصرية)' : 'SAYRØ+ Membership (10 free trial episodes + server-verified redeem codes + VIP perks)'}</li>
          </ul>
        </div>

        <div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-white/[0.08] space-y-2.5 text-xs">
          <div class="flex items-center justify-between"><span class="text-zinc-400 font-bold">${isAr ? 'المساحة المستخدمة:' : 'Storage Used:'}</span><strong class="text-white font-latin">${escapeHTML(estTxt)}</strong></div>
          <div class="flex items-center justify-between"><span class="text-zinc-400 font-bold">${isAr ? 'فصول أوفلاين / أغلفة مخبّأة:' : 'Offline Ch. / Cached Covers:'}</span><strong class="text-emerald-300 font-latin">${offCnt} / ${coversCnt}</strong></div>
          <div class="grid grid-cols-2 gap-2 pt-1">
            <button type="button" onclick="clearSayroCoversCache()" class="py-2 px-3 rounded-xl bg-white/[0.07] hover:bg-white/15 border border-white/10 text-zinc-200 text-[11px] font-extrabold active:scale-95">🧹 ${isAr ? 'تحديث كاش الأغلفة' : 'Refresh Cover Cache'}</button>
            <button type="button" onclick="shareSayroApp()" class="py-2 px-3 rounded-xl accent-bg text-white text-[11px] font-extrabold active:scale-95">📤 ${isAr ? 'مشاركة سايرو' : 'Share SAYRØ'}</button>
          </div>
        </div>`;
    }

    function closeAboutSayroModal() {
      document.getElementById('about-sayro-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    async function clearSayroCoversCache() {
      try {
        coverCache = {};
        localStorage.removeItem(COVER_CACHE_KEY);
        if (window.caches) {
          await caches.delete('sayro-covers-v1').catch(() => {});
          await caches.delete('sayro-covers-v2').catch(() => {});
        }
        invalidateMangaCache();
        hydrateOfficialCovers().catch(() => {});
        showToast(state.lang === 'ar' ? '🧹 تم تنظيف وتحديث كاش الأغلفة بنجاح (مكتبتك وفصولك الأوفلاين محفوظة بأمان)' : '🧹 Cover cache refreshed safely (library & offline chapters untouched)');
        openAboutSayroModal();
      } catch {}
    }

    // -----------------------------------------------------------------------
    // 18. EXPOSE TO WINDOW & IMMEDIATE SYNCHRONOUS BOOT
    // -----------------------------------------------------------------------
    Object.assign(window, {
      handleBrandTap, switchView, cycleTheme, toggleSiteLang, openSearchModal, closeSearchModal, renderInstantSearch,
      openRandomManga, openQuickUploadModal, closeQuickUploadModal, handleQuickFileChange, launchQuickUpload,
      openAccountModal, closeAccountModal, handleAuthSubmit, handleSignOut,
      setProfileTab, toggleFavGenre, setProfileAvatar, saveProfileDetails, renderProfileView,
      scrollShelf, setSmartShelfSeed, nextHero, prevHero, goHero, toggleLibraryQuick,
      onBrowseQuery, onBrowseFilter, cycleGenre, resetFilters, setLibraryFilter, clearHistory, createCustomList, deleteCustomList,
      openDetailModal, closeDetailModal, toggleDetailDescLang, setDetailChTab, setLibraryStatus, rateWorkSayro,
      submitRecommendation, onRecPickerSearchInput, selectRecPickerWork, clearRecPickerSelection, runOwnerPullMangaForExistingAnime, ownerToggleAllTitleFix, upvoteRec, postWorkComment, likeWorkComment, deleteWorkComment,
      openListPicker, closeListPicker, toggleInCustomList,
      openRealChapter, closeReader, toggleTranslatorMode, toggleReaderMode, toggleReaderSettings,
      updateReaderWidth, updateReaderBrightness, updateBubbleFontScale, stepBubbleFontScale, updateBubbleFontFamily,
      updateWhiteningPad, toggleTranslateSfx, toggleAutoTranslate, toggleOriginalView, handleReaderScroll,
      translateActivePage, translatePageByNumber, drawOverlayCanvas,
      onPagePointerDown, onPagePointerUp, onPagePointerCancel, nextPage, prevPage, jumpToChapterById, nextChapter, prevChapter,
      toggleChapterCommentsDrawer, postChapterComment, likeChapterComment,
      openOwnerModal, closeOwnerModal, setOwnerTab, verifyOwnerPin, ownerQuickEditWork, lockOwnerPanelNow, ownerRefreshAnalytics, openSayroPlusModal, closeSayroPlusModal, selectSayroPlusPlan, submitRedeemSayroCode, ownerToggleAllAnimeArabicSub, ownerToggleSubscriptionsEnabled, ownerToggleMangaTranslatorEnabled, ownerSaveSubscriptionSettings, ownerGenerateRedeemCodes, ownerDeleteRedeemCode, ownerSetCodesFilter, ownerCopyCodeText, ownerManualGrantPlus, loadOwnerSubscriptionsAdmin,
      ownerSetWorksQuery, ownerSetWorksFilter, ownerStartEditWork, ownerQuickChangeStatus, ownerToggleHideWork,
      ownerDeleteWork, ownerRestoreWork, ownerRestoreAllDeleted, ownerSaveWorkEdit,
      ownerToggleHeroVisible, ownerAddHeroWork, ownerRemoveHeroWork, ownerToggleSmartBecause,
      ownerToggleShelfVisible, ownerMoveShelf, ownerSelectShelfToEdit, ownerRenameShelf,
      ownerAddWorkToShelf, ownerRemoveWorkFromShelf, ownerDeleteShelf, ownerCreateCustomShelf,
      ownerToggleRecsSection, ownerToggleRecHidden, ownerToggleRecPinned, ownerDeleteRec, ownerAddOfficialRec,
      saveOwnerGeminiSettings, saveOwnerAniSrcSettings, ownerMoveAutoServer, ownerResetAutoServerOrder, ownerRefreshAniSrcIndex,
      autoFetchManga, saveOwnerWork, handleOwnerChFiles, saveOwnerChapter, deleteOwnerChapter,
      setupOwnerPin, changeOwnerPin, exportBackupJSON, importBackupJSON,
      renderAnimeView, setCommentSort, toggleCommentLike, toggleReplyForm, submitCommentReply, deleteScopedComment, togglePinComment,
      setProfileBannerPreset, handleProfilePhotoUpload, clearProfilePhoto,
      toggleTranslatorStyleDrawer, dismissAiNotice,
      openAnimePlayer, closeAnimePlayer, setAnimeSpeed, toggleAnimeAutoNextPref, toggleAnimePlayerSettings,
      switchAnimeServer, switchAnimeQuality, prevAnimeEpisode, nextAnimeEpisode,
      reloadAnimeSource, switchAnimeToFastStream, switchAnimeToArchiveEmbed, tryNextAnimeServerOrQuality, openCurrentAnimeDirect,
      enterAnimeCinemaMode, exitAnimeCinemaMode, toggleAnimeCinemaFit, toggleAnimeCinemaRotate, pulseCinemaExitButton, requestCinemaTrueFullscreen, enterWatchPartyCinemaMode, exitWatchPartyCinemaMode, toggleWatchPartyCinemaFit, toggleWatchPartyCinemaRotate, pulseWatchPartyCinemaBar, toggleAnimeViewerGuide, togglePlayerAdShield, onWatchPartySearchInput, onGroupPollSearchInput, ownerCycleArabicSubFlag, ownerRunDuplicateScan, ownerDismissDuplicateScan, ownerCleanAllDetectedDuplicates, ownerRunTitleFixScan, ownerToggleTitleFixItem, ownerEditTitleFixValue, ownerDismissTitleFixScan, ownerApplyTitleFixes, ownerToggleMangaBmGuide, ownerCopyMangaBookmarklet, ownerPasteMangaBridgeFromClipboard, ownerLoadMangaBridgeFromText, ownerSetMangaBridgeTarget, ownerSetMangaBridgeLang, ownerToggleMangaBridgeSkipExisting, ownerToggleMangaBridgeChapter, ownerSelectAllMangaBridgeChapters, ownerDismissMangaBridge, ownerSetChFilterManga, ownerDeleteAllChaptersForManga, ownerPublishMangaBridgeQueue, toggleReaderAutoScroll, setReaderAutoScrollSpeed, toggleReaderPageGap, setReaderModeExplicit, onReaderScrubInput, onReaderScrubCommit, hideReaderScrubBubble, toggleReaderChaptersSheet, closeReaderChaptersSheet, toggleReaderChaptersSort, toggleDetailChSort, toggleDetailChLayout, setDetailChSearch, loadMoreDetailChapters, renderReaderChaptersSheetList, jumpToBrowseGenre, toggleApEpisodesSort, onApEpisodesSearch, setLibrarySearchQuery, sayroHaptic, openOfflineVaultNow, toggleShRoomSearch, onShRoomSearch, toggleShComposerSpoiler, toggleShEmojiTray, insertShQuickChip, setShDmFilter, handleShMsgsScroll, scrollShToBottom, cancelOfflineBatchDownload, toggleOfflineMangaExpand, setOfflineClearAllConfirm, requestRemoveOfflineManga, cancelRemoveOfflineManga, removeOfflineManga, submitFullSearchPage, openSearchResultsPage, closeSearchResultsPage, submitSearchResultsInline, onSearchResultsInput, setSearchResultsFormat, openPanelSnapStudio, closePanelSnapStudio, setPanelSnapCrop, setPanelSnapPan, setPanelSnapStyle, setPanelSnapQuote, downloadPanelSnap, sharePanelSnap, savePanelSnapToWall, downloadSavedPanelSnap, deletePanelSnapFromWall, jumpFromAnimeToMangaBridge, toggleMangaBridgeEditor, saveCustomMangaBridge, openSeiyuuExplorer, closeSeiyuuModal, setReaderAmbientMode, updateReaderAmbientVolume, openArenaModal, closeArenaModal, setArenaConfig, startArenaTournament, pickArenaWinner, downloadArenaCard, shareArenaCard, openTheoriesModal, closeTheoriesModal, showTheoriesListTab, openTheoryComposeFromReader, openTheoryComposeFromPlayer, openTheoryComposeForWork, submitNewTheory, cycleTheoryStatus, deleteTheoryItem, jumpToTheoryMoment, renderTheoriesModal, openMoodModal, closeMoodModal, setMoodStepChoice, toggleMoodExcludeCompleted, shuffleMoodPicks, openWrappedModal, closeWrappedModal, shareSayroApp, copySayroAppUrl, copyWorkTitle, applyRecentSearch, clearRecentSearches, clearInstantSearchInput, clearSearchResultsInput, openReportIssueModal, openReportIssueFromPlayer, closeReportIssueModal, setReportReason, submitReportIssue, openAboutSayroModal, closeAboutSayroModal, clearSayroCoversCache, nextWrappedSlide, prevWrappedSlide, goWrappedSlide, downloadWrappedCard, shareWrappedCard, openShelfExplorer, closeShelfExplorer, setShelfExplorerQuery, setShelfExplorerSort, toggleShelfExplorerArOnly, loadMoreShelfExplorer, ownerHandleSubFileUpload, ownerParseSubTextArea, ownerDownloadDirectVtt, ownerCopySubPromptForAI, ownerAssembleTranslatedVtt, ownerApplyBulkSubtitlePattern, ownerShiftSubTiming, runOwnerScanMissingSeasons, skipDailyGuessForHint, startSayroTour, nextSayroTourStep, prevSayroTourStep, skipSayroTour, finishSayroTour, replayAllSayroTours, dismissSayroSplash,
      toggleEpisodeCommentsDrawer, postEpisodeComment,
      ownerSelectAnimeForEps, ownerAddAnimeServerRow, ownerRemoveAnimeServerRow, ownerAddAnimeQualityRow, ownerRemoveAnimeQualityRow,
      ownerAutoFetchEpisodeTitle, ownerSaveAnimeEpisode, ownerEditAnimeEpisode, ownerDeleteAnimeEpisode,
      ownerSetAnimePanelMode, ownerSetBatchSubMode, ownerFetchArchiveFolder, ownerAutoConvertPatternFromUrl,
      ownerGeneratePatternBatch, ownerParseBulkPasteBatch, ownerBatchUpdateItem, ownerBatchRemoveItem,
      ownerBatchClearQueue, ownerBatchFetchMalTitles, ownerCommitBatchEpisodes,
      ownerRequestClearAllAnimeEps, ownerConfirmClearAllAnimeEps,
      showToast, renderOwnerModal, syncUserCloudProfile,
      setHomeFormatFilter, openFullCommentsPage, closeFullCommentsPage,
      startNextEpisodeCountdown, cancelNextEpisodeCountdown, playNextEpisodeNow,
      setSearchTab, openCreatorWorks, closeCreatorWorks, signInWithProvider,
      checkUsernameLive, pickSuggestedUsername, claimProfileUsername,
      openPublicProfile, closePublicProfile, toggleFollowUser,
      openSocialHub, closeSocialHub, setSocialHubTab, exitSocialChatRoom, renderSocialHubBody,
      startPrivateChatWith, startDmByUsername, createSocialGroup, joinGroupById, joinPrivateGroupByCode,
      openChatRoom, sendSocialMessage, saveOwnerAlertWebhook, clearOwnerErrorLogs, emailOwnerErrorReport,
      dismissHomeGreeting, openProfileSettingsMenu, closeProfileSettingsMenu, renderProfileSettingsMenu,
      openOwnerAnimeEpisodes, ownerCancelAnimeEpEdit,
      saveDisplayNameQuick, togglePrivateAccount, setDmPrivacy, toggleBlockUser,
      openFollowListModal, closeFollowListModal, toggleFollowFromList,
      syncSocialHubViewport, onShDmSearchInput, toggleShCreateGroup, toggleShJoinCode, onShGroupSearch,
      setSiteTheme, clearAnimeHistory, clearReadingHistory, ownerForceSyncCloud,
      openShareWorkPicker, openQuickShareToChat, closeShareWorkPicker, setShareWorkFilter,
      onShareWorkSearch, selectWorkToShare, clearSelectedShareWork, confirmSendSharedWork, openSharedWorkFromChat,
      openPwaInstallModal, closePwaInstallModal, triggerNativePwaInstall, applyPwaUpdate,
      shareWorkDirectLink, shareUserDirectLink, shareMyProfileLink,
      setReaderTint,
      openTasteCardModal, closeTasteCardModal, setTasteCardFormat, setTasteCardAccent, downloadTasteCard, shareTasteCard,
      setChatReplyTarget, cancelChatReply, toggleReactionPicker, toggleMessageReaction, scrollToChatMessage,
      onChatBubbleTouchStart, onChatBubbleTouchMove, onChatBubbleTouchEnd, handleChatTypingInput,
      openNotificationsCenter, closeNotificationsCenter, setNotificationFilter, markAllNotificationsRead, clearAllNotifications, openNotificationTarget,
      openWatchPartyPicker, closeWatchPartyPicker, selectWatchPartyAnime, launchGroupWatchParty, endGroupWatchParty, toggleWatchPartyCollapse, manualResyncWatchParty, retryMountWatchParty,
      sendWatchPartyReaction, toggleWatchPartyHostOnly, watchPartyNextEpisode, watchPartyCycleServer, wpStartIframeCountdown, wpToggleIframeClock, wpNudgeIframeClock, wpResetIframeClock,
      toggleChapterOffline, saveAllChaptersOffline, removeOfflineChapter, clearAllOfflineChapters,
      openDailyGuessModal, closeDailyGuessModal, startPracticeGuessRound, onDailyGuessSearch, submitDailyGuess, shareDailyGuessResult,
      openReadAlongPicker, closeReadAlongPicker, selectReadAlongManga, launchGroupReadAlong, endGroupReadAlong, toggleReadAlongCollapse, toggleReadAlongTall, toggleReadAlongHostOnly, stepReadAlongPage, sendReadAlongReaction,
      openGroupPollModal, closeGroupPollModal, togglePollCandidate, launchGroupPoll, voteGroupPoll, closeGroupPoll, toggleGroupPollCollapse, launchWinningPollAnime,
      setSleepTimer, cycleQuickSleepTimer,
      openScheduleModal, closeScheduleModal, setScheduleDayTab, toggleAiringReminder, ownerAddScheduleItem, ownerRemoveScheduleItem,
      openLeaderboardModal, closeLeaderboardModal, setLeaderboardTab, openGroupTasteModal, closeGroupTasteModal, testOwnerProxyUrl, copyGroupInviteCode, handleForgotPassword, sendAccountVerificationEmail, refreshEmailVerificationStatus, requestDeleteComment, cancelDeleteComment, scrollToCommentNode, resyncOwnerChapter, openDeleteAccountModal, closeDeleteAccountModal, onDeleteAccountInput, confirmDeleteAccount, openWelcomeAuthModal, closeWelcomeAuthModal, toggleModalEmailForm, toggleProfileEmailForm, loadMoreBrowseResults, setBulkImpOption, runOwnerBulkImport, cancelBulkImport, toggleBulkPreviewItem, clearBulkPreviewQueue, commitBulkImportQueue, undoLastBulkImportBatch, ownerToggleArchPreferArabic, ownerAutoSearchArchiveForAnime, cancelOwnerArchiveSearch, ownerToggleArchivePreview, ownerSeekArchivePreview, ownerImportArchiveSearchResult, ownerOnAnimeSearchInput, ownerClearAnimeSearch, ownerCloseAnimeSuggestions, ownerCopySafariBookmarklet, ownerToggleBookmarkletGuide, ownerPasteClipboardIntoBulk, ownerClearBatchPasteInput, ownerSetShelvesTargetFilter, ownerToggleBatchItemPreview, ownerQuickTrustHost, ownerAddCustomTrustedHostFromInput, ownerRemoveTrustedHost, ownerBridgeCommitAndSync, ownerBridgeCreateAnimeFromAniList, ownerBridgeSelectAnime, ownerBridgeDismiss, ownerBridgePasteClipboard, ownerExploreArchiveUploader, ownerImportFromUploaderItem, ownerBridgeRemoveServer, ownerMigrateEpisodesToSeparateDocs, ownerRenumberBatchFromStart
    });

    // --- UNIFIED OWNER EXPORT SECURITY GUARD (Protects ALL 90+ Owner Functions Against Unauthorized Console/Script Calls) ---
    (() => {
      const PUBLIC_OWNER_ENTRY_ALLOWLIST = new Set([
        'openOwnerModal', 'closeOwnerModal', 'verifyOwnerPin', 'setupOwnerPin',
        'ownerQuickEditWork', 'openOwnerAnimeEpisodes', 'lockOwnerPanelNow'
      ]);
      const OWNER_EXPORT_RX = /^(?:owner|saveOwner|loadOwner|commitBulk|runOwner|undoLastBulk|exportBackup|importBackup|changeOwnerPin|clearOwnerErrorLogs|emailOwnerErrorReport|testOwnerProxyUrl|resyncOwnerChapter|deleteOwnerChapter|autoFetchManga|setBulkImpOption|cancelBulkImport|toggleBulkPreviewItem|clearBulkPreviewQueue)/;
      Object.keys(window).forEach((k) => {
        if (!OWNER_EXPORT_RX.test(k) || PUBLIC_OWNER_ENTRY_ALLOWLIST.has(k)) return;
        const orig = window[k];
        if (typeof orig !== 'function') return;
        window[k] = function sayroGuardedOwnerAction(...args) {
          if (!requireOwnerAccess()) return undefined;
          return orig.apply(this, args);
        };
      });
    })();

    // --- UNIVERSAL RIGHT-EDGE SWIPE-BACK GESTURE (Chat, Work Detail, Anime Player, Profiles, Settings) ---
    (() => {
      let gSwipeActive = false;
      let gStartX = 0, gStartY = 0, gSide = 'right', gReady = false, gTarget = null;
      let gHapticFired = false;

      function getTopmostSwipeTarget() {
        const isOpen = (id) => {
          const el = document.getElementById(id);
          return Boolean(el && !el.classList.contains('hidden'));
        };
        const isAr = state.lang === 'ar';
        if (isOpen('delete-account-modal')) return { label: isAr ? 'إغلاق' : 'Close', fn: closeDeleteAccountModal };
        if (isOpen('welcome-auth-modal')) return { label: isAr ? 'إغلاق' : 'Close', fn: () => closeWelcomeAuthModal(true) };
        if (isOpen('chapter-comments-drawer')) return { label: isAr ? 'رجوع' : 'Back', fn: toggleChapterCommentsDrawer };
        if (isOpen('reader-overlay')) return null;
        if (isOpen('episode-comments-drawer')) return { label: isAr ? 'رجوع' : 'Back', fn: toggleEpisodeCommentsDrawer };
        if (isOpen('read-along-picker-modal')) return { label: isAr ? 'إغلاق' : 'Close', fn: closeReadAlongPicker };
        if (isOpen('group-poll-modal')) return { label: isAr ? 'إغلاق' : 'Close', fn: closeGroupPollModal };
        if (isOpen('group-taste-modal')) return { label: isAr ? 'إغلاق' : 'Close', fn: closeGroupTasteModal };
        if (isOpen('schedule-modal')) return { label: isAr ? 'إغلاق' : 'Close', fn: closeScheduleModal };
        if (isOpen('leaderboard-modal')) return { label: isAr ? 'إغلاق' : 'Close', fn: closeLeaderboardModal };
        if (isOpen('daily-guess-modal')) return { label: isAr ? 'إغلاق' : 'Close', fn: closeDailyGuessModal };
        if (isOpen('watch-party-picker-modal')) return { label: isAr ? 'إغلاق' : 'Close', fn: closeWatchPartyPicker };
        if (isOpen('taste-card-modal')) return { label: isAr ? 'إغلاق' : 'Close', fn: closeTasteCardModal };
        if (isOpen('pwa-install-modal')) return { label: isAr ? 'إغلاق' : 'Close', fn: closePwaInstallModal };
        if (isOpen('share-work-modal')) return { label: isAr ? 'إغلاق' : 'Close', fn: closeShareWorkPicker };
        if (isOpen('follow-list-modal')) return { label: isAr ? 'إغلاق' : 'Close', fn: closeFollowListModal };
        if (isOpen('public-profile-overlay')) return { label: isAr ? 'رجوع' : 'Back', fn: closePublicProfile };
        if (isOpen('notifications-overlay')) return { label: isAr ? 'رجوع' : 'Back', fn: closeNotificationsCenter };
        if (isOpen('profile-settings-overlay')) return { label: isAr ? 'رجوع' : 'Back', fn: closeProfileSettingsMenu };
        if (isOpen('social-hub-overlay')) {
          if (wpCinemaFull) return { label: isAr ? 'تصغير' : 'Exit Full', fn: () => exitWatchPartyCinemaMode(true) };
          if (activeChatId) return { label: isAr ? 'المحادثات' : 'Chats', fn: exitSocialChatRoom };
          return { label: isAr ? 'خروج' : 'Exit', fn: closeSocialHub };
        }
        if (isOpen('full-comments-overlay')) return { label: isAr ? 'رجوع' : 'Back', fn: closeFullCommentsPage };
        if (isOpen('creator-works-overlay')) return { label: isAr ? 'رجوع' : 'Back', fn: closeCreatorWorks };
        if (isOpen('anime-player-overlay') && !animePlayer.locked) {
          if (animePlayer.cinemaFull) return { label: isAr ? 'تصغير' : 'Exit Full', fn: () => exitAnimeCinemaMode(true) };
          return { label: isAr ? 'خروج' : 'Exit', fn: closeAnimePlayer };
        }
        if (isOpen('detail-modal')) return { label: isAr ? 'رجوع' : 'Back', fn: closeDetailModal };
        if (isOpen('search-results-overlay')) return { label: isAr ? 'رجوع' : 'Back', fn: closeSearchResultsPage };
        if (isOpen('shelf-explorer-overlay')) return { label: isAr ? 'رجوع' : 'Back', fn: closeShelfExplorer };
        return null;
      }

      function resetGlobalSwipePill() {
        const pill = document.getElementById('global-edge-exit-pill');
        if (pill) {
          pill.style.opacity = '0';
          pill.style.transform = 'translateY(-50%) scale(0.85)';
          pill.classList.remove('ready');
        }
        gSwipeActive = false; gReady = false; gTarget = null; gHapticFired = false;
      }

      document.addEventListener('touchstart', (e) => {
        if (!e.touches || e.touches.length !== 1) return;
        const targetInfo = getTopmostSwipeTarget();
        if (!targetInfo) return;
        const tNode = e.target;
        if (tNode && tNode.closest('input[type="range"], #ap-progress-wrap, .shelf-track, .hero-viewport')) return;
        const pt = e.touches[0];
        const vw = window.innerWidth || 375;
        const isRtl = document.documentElement.dir === 'rtl';
        if (pt.clientX >= vw - 34) {
          gSwipeActive = true; gSide = 'right'; gStartX = pt.clientX; gStartY = pt.clientY; gReady = false; gTarget = targetInfo; gHapticFired = false;
        } else if (!isRtl && pt.clientX <= 34) {
          gSwipeActive = true; gSide = 'left'; gStartX = pt.clientX; gStartY = pt.clientY; gReady = false; gTarget = targetInfo; gHapticFired = false;
        }
      }, { passive: true });

      document.addEventListener('touchmove', (e) => {
        if (!gSwipeActive || !gTarget || !e.touches || !e.touches[0]) return;
        const pt = e.touches[0];
        const dx = pt.clientX - gStartX;
        const dy = Math.abs(pt.clientY - gStartY);
        const pull = gSide === 'right' ? -dx : dx;
        if (dy > 75 && pull < 45) { resetGlobalSwipePill(); return; }
        if (pull > 14) {
          const pill = document.getElementById('global-edge-exit-pill');
          const icon = document.getElementById('global-edge-exit-icon');
          const lbl = document.getElementById('global-edge-exit-lbl');
          if (pill) {
            const prog = Math.min(1, pull / 82);
            pill.style.right = gSide === 'right' ? `${Math.min(26, pull * 0.32)}px` : 'auto';
            pill.style.left = gSide === 'left' ? `${Math.min(26, pull * 0.32)}px` : 'auto';
            pill.style.opacity = String(0.32 + prog * 0.68);
            pill.style.transform = `translateY(-50%) scale(${0.88 + prog * 0.14})`;
            const nowReady = pull >= 78;
            pill.classList.toggle('ready', nowReady);
            if (nowReady && !gHapticFired) {
              gHapticFired = true;
              try { if (navigator.vibrate) navigator.vibrate(12); } catch {}
            }
            gReady = nowReady;
          }
          if (icon) {
            icon.innerHTML = gSide === 'right'
              ? '<path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/>'
              : '<path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/>';
          }
          if (lbl) lbl.textContent = gTarget.label;
        }
      }, { passive: true });

      document.addEventListener('touchend', () => {
        if (gSwipeActive && gReady && gTarget) {
          const action = gTarget.fn;
          resetGlobalSwipePill();
          action();
          return;
        }
        if (gSwipeActive) resetGlobalSwipePill();
      }, { passive: true });

      document.addEventListener('touchcancel', () => { if (gSwipeActive) resetGlobalSwipePill(); }, { passive: true });

      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') refreshSocialInboxFromCloud();
      });
      window.addEventListener('focus', () => refreshSocialInboxFromCloud());
      window.addEventListener('online', () => refreshSocialInboxFromCloud());
    })();

    document.addEventListener('keydown', e => {
      const readerOpen = !document.getElementById('reader-overlay').classList.contains('hidden');
      if (readerOpen && readerState.mode === 'page') {
        const isRtl = document.documentElement.dir === 'rtl';
        if (e.key === 'ArrowLeft') { e.preventDefault(); isRtl ? nextPage() : prevPage(); return; }
        if (e.key === 'ArrowRight') { e.preventDefault(); isRtl ? prevPage() : nextPage(); return; }
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearchModal(); }
      else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'l') { e.preventDefault(); openOwnerModal(); }
      else if (e.key === 'Escape') {
        if (sayroTourState.active) { skipSayroTour(); return; }
        const isVis = (id) => { const el = document.getElementById(id); return el && !el.classList.contains('hidden'); };
        if (isVis('delete-account-modal')) { closeDeleteAccountModal(); return; }
        if (isVis('welcome-auth-modal')) { closeWelcomeAuthModal(true); return; }
        if (isVis('search-modal')) { closeSearchModal(); return; }
        if (isVis('list-picker-modal')) { closeListPicker(); return; }
        if (isVis('quick-upload-modal')) { closeQuickUploadModal(); return; }
        if (isVis('account-modal')) { closeAccountModal(); return; }
        if (isVis('chapter-comments-drawer')) { toggleChapterCommentsDrawer(); return; }
        if (isVis('episode-comments-drawer')) { toggleEpisodeCommentsDrawer(); return; }
        if (isVis('read-along-picker-modal')) { closeReadAlongPicker(); return; }
        if (isVis('group-poll-modal')) { closeGroupPollModal(); return; }
        if (isVis('group-taste-modal')) { closeGroupTasteModal(); return; }
        if (isVis('schedule-modal')) { closeScheduleModal(); return; }
        if (isVis('leaderboard-modal')) { closeLeaderboardModal(); return; }
        if (isVis('daily-guess-modal')) { closeDailyGuessModal(); return; }
        if (isVis('watch-party-picker-modal')) { closeWatchPartyPicker(); return; }
        if (isVis('report-issue-modal')) { closeReportIssueModal(); return; }
        if (isVis('sayro-plus-modal')) { closeSayroPlusModal(); return; }
        if (isVis('about-sayro-modal')) { closeAboutSayroModal(); return; }
        if (isVis('wrapped-modal')) { closeWrappedModal(); return; }
        if (isVis('panel-snap-modal')) { closePanelSnapStudio(); return; }
        if (isVis('theories-modal')) { closeTheoriesModal(); return; }
        if (isVis('seiyuu-modal')) { closeSeiyuuModal(); return; }
        if (isVis('arena-modal')) { closeArenaModal(); return; }
        if (isVis('mood-modal')) { closeMoodModal(); return; }
        if (isVis('taste-card-modal')) { closeTasteCardModal(); return; }
        if (isVis('search-results-overlay')) { closeSearchResultsPage(); return; }
        if (isVis('pwa-install-modal')) { closePwaInstallModal(); return; }
        if (isVis('share-work-modal')) { closeShareWorkPicker(); return; }
        if (isVis('follow-list-modal')) { closeFollowListModal(); return; }
        if (isVis('owner-modal')) { closeOwnerModal(); return; }
        if (isVis('public-profile-overlay')) { closePublicProfile(); return; }
        if (isVis('notifications-overlay')) { closeNotificationsCenter(); return; }
        if (isVis('profile-settings-overlay')) { closeProfileSettingsMenu(); return; }
        if (isVis('social-hub-overlay')) { if (wpCinemaFull) exitWatchPartyCinemaMode(true); else if (activeChatId) exitSocialChatRoom(); else closeSocialHub(); return; }
        if (isVis('creator-works-overlay')) { closeCreatorWorks(); return; }
        if (isVis('full-comments-overlay')) { closeFullCommentsPage(); return; }
        if (isVis('anime-player-overlay')) { if (animePlayer.cinemaFull) exitAnimeCinemaMode(true); else closeAnimePlayer(); return; }
        if (readerOpen) { closeReader(); return; }
        if (isVis('detail-modal')) { closeDetailModal(); return; }
        if (isVis('shelf-explorer-overlay')) { closeShelfExplorer(); return; }
      } else if (e.key === 'Tab') {
        const topDlg = getTopmostVisibleDialog();
        if (topDlg) {
          const focusables = getDialogFocusables(topDlg);
          if (focusables.length) {
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (e.shiftKey && (document.activeElement === first || !topDlg.contains(document.activeElement))) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && (document.activeElement === last || !topDlg.contains(document.activeElement))) {
              e.preventDefault();
              first.focus();
            }
          }
        }
      }
    });

    // Accessibility: Focus Management, Focus Trap & Focus Restore across all Dialogs
    const a11yDialogStack = [];
    const a11yDialogPrevHidden = new WeakMap();

    function getDialogFocusables(root) {
      if (!root) return [];
      const sel = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
      return Array.from(root.querySelectorAll(sel)).filter(el => {
        if (el.closest('.hidden')) return false;
        const st = window.getComputedStyle(el);
        return st.display !== 'none' && st.visibility !== 'hidden';
      });
    }

    function getTopmostVisibleDialog() {
      for (let i = a11yDialogStack.length - 1; i >= 0; i--) {
        const entry = a11yDialogStack[i];
        if (entry && entry.el && !entry.el.classList.contains('hidden')) return entry.el;
      }
      return null;
    }

    function initAccessibilityDialogManager() {
      const dialogs = Array.from(document.querySelectorAll('[role="dialog"]'));
      if (!dialogs.length || typeof MutationObserver === 'undefined') return;
      const obs = new MutationObserver((mutations) => {
        mutations.forEach(m => {
          const el = m.target;
          if (!el || !el.classList) return;
          const nowHidden = el.classList.contains('hidden');
          const wasHidden = a11yDialogPrevHidden.has(el) ? a11yDialogPrevHidden.get(el) : true;
          if (nowHidden === wasHidden) return;
          a11yDialogPrevHidden.set(el, nowHidden);

          if (!nowHidden) {
            const opener = (document.activeElement && document.activeElement !== document.body && !el.contains(document.activeElement))
              ? document.activeElement
              : null;
            a11yDialogStack.push({ el, opener });
            requestAnimationFrame(() => {
              if (el.classList.contains('hidden')) return;
              if (el.contains(document.activeElement)) return;
              const focusables = getDialogFocusables(el);
              if (focusables.length) {
                try { focusables[0].focus({ preventScroll: true }); } catch {}
              } else {
                try { el.focus({ preventScroll: true }); } catch {}
              }
            });
          } else {
            let openerToRestore = null;
            for (let i = a11yDialogStack.length - 1; i >= 0; i--) {
              if (a11yDialogStack[i].el === el) {
                openerToRestore = a11yDialogStack[i].opener;
                a11yDialogStack.splice(i, 1);
                break;
              }
            }
            if (openerToRestore && document.contains(openerToRestore) && !openerToRestore.closest('.hidden')) {
              requestAnimationFrame(() => {
                try { openerToRestore.focus({ preventScroll: true }); } catch {}
              });
            }
          }
        });
      });
      dialogs.forEach(d => {
        a11yDialogPrevHidden.set(d, d.classList.contains('hidden'));
        obs.observe(d, { attributes: true, attributeFilter: ['class'] });
      });
    }
    initAccessibilityDialogManager();

    // -----------------------------------------------------------------------
    // 22. CHAT UPGRADES (REPLY / REACTIONS / TYPING), NOTIFICATIONS & WATCH PARTY
    // -----------------------------------------------------------------------
    const CHAT_REACTION_EMOJIS = ['❤️', '🔥', '😂', '👍', '😮'];
    var chatReplyTarget = null;
    var activeReactionPickerMsgId = null;
    let _chatTypingLastSent = 0;
    let _chatTypingIdleTimer = null;
    let _chatBubbleHoldTimer = null;
    let _chatSwipeStartX = 0;
    let _chatSwipeStartY = 0;
    let notifFilter = 'all';

    function renderChatReplyBannerHTML(replyObj, isAr) {
      if (!replyObj) return '';
      return `
        <div class="px-3.5 py-2 bg-[#121520] border-t border-white/[0.08] flex items-center justify-between gap-2.5 text-xs animate-modal-in">
          <div class="min-w-0 border-s-2 accent-border ps-2.5">
            <span class="text-[10px] font-extrabold accent-text block truncate">↩ ${isAr ? 'الرد على' : 'Replying to'} ${escapeHTML(replyObj.author || '')}</span>
            <p class="text-[11px] text-zinc-300 truncate">${escapeHTML(replyObj.text || '')}</p>
          </div>
          <button type="button" onclick="cancelChatReply()" class="w-7 h-7 rounded-full bg-white/[0.07] hover:bg-white/15 text-zinc-300 hover:text-white flex items-center justify-center text-xs shrink-0">✕</button>
        </div>`;
    }

    function setChatReplyTarget(msgId) {
      if (!activeChatId) return;
      const room = activeChatType === 'group' ? state.groups[activeChatId] : state.chats[activeChatId];
      const msg = room && Array.isArray(room.messages) ? room.messages.find(m => m.id === msgId) : null;
      if (!msg) return;
      const senderRec = (state.publicUsers || {})[msg.uid];
      const sName = (senderRec && senderRec.name) || msg.author || 'User';
      const previewText = msg.text || (msg.sharedWork ? (msg.sharedWork.titleAr || msg.sharedWork.titleEn || 'Work') : '...');
      chatReplyTarget = { roomId: activeChatId, id: msg.id, author: sName, text: previewText.slice(0, 90) };
      activeReactionPickerMsgId = null;
      renderSocialHubBody();
      setTimeout(() => document.getElementById('sh-msg-inp')?.focus(), 50);
    }

    function cancelChatReply() {
      chatReplyTarget = null;
      const slot = document.getElementById('sh-reply-banner-slot');
      if (slot) slot.innerHTML = '';
    }

    function toggleReactionPicker(msgId) {
      activeReactionPickerMsgId = (activeReactionPickerMsgId === msgId) ? null : msgId;
      renderSocialHubBody();
    }

    async function toggleMessageReaction(msgId, emoji) {
      const me = getActiveUser();
      if (!me || !activeChatId || !msgId || !emoji) return;
      const roomId = activeChatId;
      const roomType = activeChatType;
      const room = roomType === 'group' ? state.groups[roomId] : state.chats[roomId];
      const msg = room && Array.isArray(room.messages) ? room.messages.find(m => m.id === msgId) : null;
      if (!msg) return;

      const prevReactions = {};
      if (msg.reactions && typeof msg.reactions === 'object') {
        Object.entries(msg.reactions).forEach(([k, v]) => {
          if (Array.isArray(v) && v.length) prevReactions[k] = v.slice();
        });
      }
      const nextReactions = {};
      Object.entries(prevReactions).forEach(([k, v]) => { nextReactions[k] = v.slice(); });

      const curList = Array.isArray(nextReactions[emoji]) ? nextReactions[emoji].slice() : [];
      if (curList.includes(me.uid)) {
        const filtered = curList.filter(x => x !== me.uid);
        if (filtered.length) nextReactions[emoji] = filtered;
        else delete nextReactions[emoji];
      } else {
        curList.push(me.uid);
        nextReactions[emoji] = curList;
      }

      msg.reactions = nextReactions;
      activeReactionPickerMsgId = null;
      saveState();
      renderSocialHubBody();

      if (fb.ready && fb.db && fb.fsMod && fb.user && !fb.user.isAnonymous) {
        const colName = roomType === 'group' ? 'groups' : 'chats';
        const msgRef = fb.fsMod.doc(fb.db, colName, roomId, 'messages', msgId);
        try {
          let syncedReactions = null;
          if (typeof fb.fsMod.runTransaction === 'function') {
            await fb.fsMod.runTransaction(fb.db, async (tx) => {
              const snap = await tx.get(msgRef);
              if (!snap.exists()) throw new Error('MSG_DELETED');
              const data = snap.data() || {};
              const remoteReact = {};
              if (data.reactions && typeof data.reactions === 'object') {
                Object.entries(data.reactions).forEach(([k, v]) => {
                  if (Array.isArray(v) && v.length) remoteReact[k] = v.slice();
                });
              }
              const list = Array.isArray(remoteReact[emoji]) ? remoteReact[emoji].slice() : [];
              if (list.includes(me.uid)) {
                const kept = list.filter(x => x !== me.uid);
                if (kept.length) remoteReact[emoji] = kept;
                else delete remoteReact[emoji];
              } else {
                list.push(me.uid);
                remoteReact[emoji] = list;
              }
              syncedReactions = remoteReact;
              tx.update(msgRef, { reactions: remoteReact });
            });
          } else {
            await fb.fsMod.updateDoc(msgRef, { reactions: nextReactions });
            syncedReactions = nextReactions;
          }
          if (syncedReactions) {
            msg.reactions = syncedReactions;
            saveState();
            renderSocialHubBody();
          }
        } catch (err) {
          const isDeleted = Boolean(err && (err.message === 'MSG_DELETED' || err.code === 'not-found'));
          if (isDeleted) {
            if (room && Array.isArray(room.messages)) {
              room.messages = room.messages.filter(m => m && m.id !== msgId);
            }
            saveState();
            renderSocialHubBody();
            showToast(state.lang === 'ar' ? 'تم حذف هذه الرسالة بالفعل' : 'This message was already deleted', 'danger');
          } else {
            msg.reactions = prevReactions;
            saveState();
            renderSocialHubBody();
            logSiteError('Chat Reaction', (err && (err.code || err.message)) || 'Failed to save reaction');
            showToast(
              state.lang === 'ar'
                ? 'تعذر حفظ التفاعل في السحابة — حاول مجدداً'
                : 'Failed to save reaction to cloud',
              'danger'
            );
          }
        }
      }
    }

    function scrollToChatMessage(msgId) {
      if (!msgId) return;
      const el = document.getElementById('sh-msg-' + msgId);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('sh-msg-highlight');
      void el.offsetWidth;
      el.classList.add('sh-msg-highlight');
    }

    function onChatBubbleTouchStart(msgId, e) {
      const tPt = e && e.touches && e.touches[0];
      if (!tPt) return;
      _chatSwipeStartX = tPt.clientX;
      _chatSwipeStartY = tPt.clientY;
      clearTimeout(_chatBubbleHoldTimer);
      _chatBubbleHoldTimer = setTimeout(() => {
        try { if (navigator.vibrate) navigator.vibrate(14); } catch {}
        toggleReactionPicker(msgId);
      }, 420);
    }

    function onChatBubbleTouchMove() {
      clearTimeout(_chatBubbleHoldTimer);
    }

    function onChatBubbleTouchEnd(msgId, e) {
      clearTimeout(_chatBubbleHoldTimer);
      const tPt = e && e.changedTouches && e.changedTouches[0];
      if (!tPt) return;
      const dx = tPt.clientX - _chatSwipeStartX;
      const dy = Math.abs(tPt.clientY - _chatSwipeStartY);
      if (Math.abs(dx) > 58 && dy < 44) {
        try { if (navigator.vibrate) navigator.vibrate(10); } catch {}
        setChatReplyTarget(msgId);
      }
    }

    function handleChatTypingInput() {
      if (activeChatType !== 'dm' || !activeChatId) return;
      const me = getActiveUser();
      if (!me || !fb.ready || !fb.db || !fb.fsMod || !fb.user || fb.user.isAnonymous) return;
      const roomId = activeChatId;
      const now = Date.now();
      clearTimeout(_chatTypingIdleTimer);
      _chatTypingIdleTimer = setTimeout(() => clearMyTypingStatus(roomId), 4200);
      if (now - _chatTypingLastSent < 2400) return;
      _chatTypingLastSent = now;
      try {
        fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'chats', roomId), { [`typing.${me.uid}`]: now }).catch(() => {});
      } catch {}
    }

    function clearMyTypingStatus(roomId) {
      clearTimeout(_chatTypingIdleTimer);
      const me = getActiveUser();
      if (!me || !roomId || !fb.ready || !fb.db || !fb.fsMod || !fb.user || fb.user.isAnonymous) return;
      try {
        fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'chats', roomId), { [`typing.${me.uid}`]: 0 }).catch(() => {});
      } catch {}
    }

    // ---- UNIFIED NOTIFICATIONS ENGINE ----
    function pushNotification(item) {
      if (!item || !item.id) return;
      if (!Array.isArray(state.notifications)) state.notifications = [];
      if (state.notifications.some(n => n.id === item.id)) return;
      const entry = {
        id: item.id,
        kind: item.kind || 'info',
        icon: item.icon || '🔔',
        titleAr: item.titleAr || '',
        titleEn: item.titleEn || '',
        bodyAr: item.bodyAr || '',
        bodyEn: item.bodyEn || '',
        workId: item.workId || '',
        uid: item.uid || '',
        groupId: item.groupId || '',
        read: false,
        ts: Date.now()
      };
      state.notifications.unshift(entry);
      state.notifications = state.notifications.slice(0, 60);
      saveState();
      updateNotificationBadge();
      if (!document.getElementById('notifications-overlay')?.classList.contains('hidden')) {
        renderNotificationsCenter();
      }
    }

    function getUnreadNotificationsCount() {
      if (!isVerifiedMember()) return 0;
      return (state.notifications || []).filter(n => n && !n.read).length;
    }

    function updateNotificationBadge() {
      const badge = document.getElementById('hdr-notif-badge');
      if (!badge) return;
      const cnt = getUnreadNotificationsCount();
      if (cnt > 0) {
        badge.textContent = cnt > 99 ? '99+' : String(cnt);
        badge.classList.remove('hidden');
        badge.classList.add('flex');
      } else {
        badge.classList.add('hidden');
        badge.classList.remove('flex');
      }
    }

    function openNotificationsCenter() {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لعرض إشعاراتك وتنبيهات أعمالك.', 'Sign in with a verified account to view your notifications.')) return;
      document.getElementById('ios-floating-dock')?.classList.add('dock-hidden');
      document.getElementById('notifications-overlay')?.classList.remove('hidden');
      lockBodyScroll();
      renderNotificationsCenter();
    }

    function closeNotificationsCenter() {
      document.getElementById('notifications-overlay')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    function setNotificationFilter(f) {
      notifFilter = f === 'unread' ? 'unread' : 'all';
      renderNotificationsCenter();
    }

    function markAllNotificationsRead() {
      (state.notifications || []).forEach(n => { if (n) n.read = true; });
      saveState(); syncUserCloudProfile();
      updateNotificationBadge();
      renderNotificationsCenter();
    }

    function clearAllNotifications() {
      state.notifications = [];
      saveState(); syncUserCloudProfile();
      updateNotificationBadge();
      renderNotificationsCenter();
      showToast(state.lang === 'ar' ? 'تم مسح الإشعارات' : 'Notifications cleared');
    }

    function openNotificationTarget(notifId) {
      const n = (state.notifications || []).find(x => x && x.id === notifId);
      if (!n) return;
      n.read = true;
      saveState(); syncUserCloudProfile();
      updateNotificationBadge();
      closeNotificationsCenter();
      if (n.workId) openDetailModal(n.workId);
      else if (n.uid) openPublicProfile(n.uid);
      else if (n.groupId) { openSocialHub('groups'); openChatRoom('group', n.groupId); }
    }

    function renderNotificationsCenter() {
      const isAr = state.lang === 'ar';
      const isRtlDir = document.documentElement.dir === 'rtl';
      const arrow = isRtlDir ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7';
      const backBtn = document.getElementById('notif-back-btn');
      if (backBtn) backBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${arrow}"/></svg><span>${t('back')}</span>`;
      const tEl = document.getElementById('notif-title');
      if (tEl) tEl.textContent = isAr ? 'مركز الإشعارات' : 'Notifications';
      const mBtn = document.getElementById('notif-markall-btn');
      if (mBtn) mBtn.textContent = isAr ? 'قراءة الكل ✓' : 'Mark all read';
      const cBtn = document.getElementById('notif-clear-btn');
      if (cBtn) cBtn.textContent = isAr ? 'مسح' : 'Clear';

      const body = document.getElementById('notifications-body');
      if (!body) return;
      const all = state.notifications || [];
      const unreadCnt = all.filter(n => !n.read).length;
      const list = notifFilter === 'unread' ? all.filter(n => !n.read) : all;

      body.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <div class="inline-flex items-center p-1 rounded-xl bg-[#12141c] border border-white/[0.08] gap-1">
            <button type="button" onclick="setNotificationFilter('all')" class="px-3.5 py-1.5 rounded-lg text-xs font-extrabold ${notifFilter === 'all' ? 'accent-bg text-white' : 'text-zinc-400 hover:text-white'}">${isAr ? 'الكل' : 'All'} (${all.length})</button>
            <button type="button" onclick="setNotificationFilter('unread')" class="px-3.5 py-1.5 rounded-lg text-xs font-extrabold ${notifFilter === 'unread' ? 'accent-bg text-white' : 'text-zinc-400 hover:text-white'}">${isAr ? 'غير مقروءة' : 'Unread'} (${unreadCnt})</button>
          </div>
          <span class="text-[11px] text-zinc-500">${isAr ? 'فصول جديدة، متابعون، وردود' : 'Releases, followers & replies'}</span>
        </div>

        ${list.length ? `
          <div class="space-y-2">
            ${list.map(n => `
              <button type="button" data-arg="${escapeHTML(n.id)}" onclick="openNotificationTarget(this.dataset.arg)" class="w-full text-start p-3.5 rounded-2xl border transition active:scale-[0.99] flex items-start gap-3 ${n.read ? 'bg-[#12141c]/65 border-white/[0.06] opacity-80' : 'surface-panel accent-border/40 shadow-lg'}">
                <span class="w-10 h-10 rounded-2xl ${n.read ? 'bg-white/[0.05]' : 'accent-soft-bg'} border border-white/10 flex items-center justify-center text-lg shrink-0">${escapeHTML(n.icon || '🔔')}</span>
                <div class="min-w-0 flex-1 space-y-0.5">
                  <div class="flex items-center justify-between gap-2">
                    <h4 class="text-xs sm:text-sm font-extrabold text-white truncate">${escapeHTML(isAr ? (n.titleAr || n.titleEn) : (n.titleEn || n.titleAr))}</h4>
                    <span class="text-[10px] text-zinc-500 shrink-0">${timeAgo(n.ts)}</span>
                  </div>
                  <p class="text-xs text-zinc-300 leading-relaxed line-clamp-2">${escapeHTML(isAr ? (n.bodyAr || n.bodyEn) : (n.bodyEn || n.bodyAr))}</p>
                </div>
                ${!n.read ? '<span class="w-2.5 h-2.5 rounded-full accent-bg shrink-0 mt-1.5"></span>' : ''}
              </button>`).join('')}
          </div>` : `
          <div class="surface-panel rounded-2xl p-10 text-center space-y-2.5">
            <div class="w-14 h-14 mx-auto rounded-3xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-2xl">🔔</div>
            <h3 class="text-sm font-extrabold text-white">${isAr ? 'لا توجد إشعارات حالياً' : 'No notifications yet'}</h3>
            <p class="text-xs text-zinc-400 max-w-xs mx-auto leading-relaxed">${isAr ? 'ستصلك هنا تنبيهات المتابعين الجدد، الردود على تعليقاتك، وأي فصل أو حلقة جديدة لأعمال مكتبتك.' : 'You will get alerts here for new followers, replies, and new chapters or episodes for works in your library.'}</p>
          </div>`}`;
    }

    // ---- GROUP WATCH PARTY ENGINE (SYNCED PLAY / PAUSE / SEEK + LIVE GROUP CHAT) ----
    let wpHlsInstance = null;
    let wpVideoEl = null;
    let wpCollapsed = false;
    let wpSuppressLocalPush = false;
    let wpPickerGroupId = null;
    let wpPickerAnimeId = '';
    let wpClockInterval = null;
    let wpActiveGroupId = '';
    let wpIsIframeMode = false;
    let wpIsAniSrcMode = false;
    let wpAniSrcBaseUrl = '';
    let wpAniSrcSubUrl = '';
    let wpCinemaFull = false;
    let wpCinemaManualExit = false;
    let wpCinemaManualPortrait = false;
    let wpCinemaDimTimer = null;

    function formatWpClock(sec) {
      const s = Math.max(0, Math.floor(Number(sec) || 0));
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const r = s % 60;
      const mm = String(m).padStart(2, '0');
      const rr = String(r).padStart(2, '0');
      return h > 0 ? `${h}:${mm}:${rr}` : `${mm}:${rr}`;
    }

    function findBestDirectServerIdxForWp(ep) {
      const servers = (ep && Array.isArray(ep.servers)) ? ep.servers : [];
      for (let i = 0; i < servers.length; i++) {
        const quals = (servers[i] && Array.isArray(servers[i].qualities)) ? servers[i].qualities.filter(q => sanitizeURL(q && q.url)) : [];
        if (quals.length) {
          const info = classifyVideoUrl(quals[0].url);
          if (info.kind === 'video' || info.kind === 'hls') return i;
        }
      }
      return 0;
    }

    function episodeHasDirectWpServer(ep) {
      const servers = (ep && Array.isArray(ep.servers)) ? ep.servers : [];
      return servers.some(s => {
        const quals = (s && Array.isArray(s.qualities)) ? s.qualities.filter(q => sanitizeURL(q && q.url)) : [];
        if (!quals.length) return false;
        const info = classifyVideoUrl(quals[0].url);
        return info.kind === 'video' || info.kind === 'hls';
      });
    }

    function getWpCurrentClockSeconds(wp) {
      if (!wp || !wp.active) return 0;
      const now = Date.now();
      const base = Math.max(0, Number(wp.currentTime || 0));
      if (!wp.isPlaying) return base;
      const refTs = Number(wp.updatedAt || now);
      if (wp.countdownUntil && now < Number(wp.countdownUntil)) return base;
      return Math.max(0, base + Math.max(0, (now - refTs) / 1000));
    }

    function stopWpIframeClockTicker() {
      if (wpClockInterval) { clearInterval(wpClockInterval); wpClockInterval = null; }
    }

    function updateWatchPartyCinemaRotateBtn() {
      const stage = document.getElementById('wp-video-stage');
      const rotBtn = document.getElementById('wp-cinema-rot-btn');
      const rotLbl = document.getElementById('wp-cinema-rot-lbl');
      if (!stage || !rotBtn) return;
      const isPortraitMobile = isMobilePhone && !isPhoneLandscapeViewport();
      rotBtn.classList.toggle('hidden', !isPortraitMobile);
      if (!isPortraitMobile) stage.classList.remove('wp-cinema-rot90');
      const isRot = stage.classList.contains('wp-cinema-rot90');
      const isPortraitUncropped = Boolean(wpCinemaFull && isPortraitMobile && !isRot);
      stage.classList.toggle('wp-cinema-portrait', isPortraitUncropped);
      if (rotLbl) rotLbl.textContent = isRot
        ? (state.lang === 'ar' ? 'عمودي' : 'Portrait')
        : (state.lang === 'ar' ? 'تدوير' : 'Rotate');
    }

    function updateWatchPartyCinemaFitLabel() {
      const stage = document.getElementById('wp-video-stage');
      const lbl = document.getElementById('wp-cinema-fit-lbl');
      if (!stage || !lbl) return;
      const isCover = stage.classList.contains('wp-cinema-cover');
      if (!wpIsIframeMode) {
        lbl.textContent = isCover
          ? (state.lang === 'ar' ? 'أصلي' : 'Fit')
          : (state.lang === 'ar' ? 'تعبئة' : 'Fill');
      } else {
        lbl.textContent = isCover
          ? (state.lang === 'ar' ? 'حواف آمنة' : 'Safe Area')
          : (state.lang === 'ar' ? 'تمديد' : 'Full Bleed');
      }
    }

    function pulseWatchPartyCinemaBar() {
      const bar = document.getElementById('wp-cinema-bar');
      if (!bar) return;
      bar.classList.remove('is-dim');
      clearTimeout(wpCinemaDimTimer);
      wpCinemaDimTimer = setTimeout(() => {
        if (wpCinemaFull) bar.classList.add('is-dim');
      }, 2800);
    }

    function enterWatchPartyCinemaMode(fromManualTap = true) {
      const stage = document.getElementById('wp-video-stage');
      const overlay = document.getElementById('social-hub-overlay');
      if (!stage) return;
      if (wpCollapsed) toggleWatchPartyCollapse();
      if (getFullscreenEl() && getFullscreenEl() !== stage) exitAnyNativeFullscreen();
      wpCinemaFull = true;
      wpCinemaManualExit = false;
      wpCinemaManualPortrait = Boolean(fromManualTap && !isPhoneLandscapeViewport());
      stage.classList.add('wp-cinema-full');
      if (overlay) overlay.classList.add('wp-cinema-active');
      updateWatchPartyCinemaFitLabel();
      updateWatchPartyCinemaRotateBtn();
      if (fromManualTap && !isIOSPhone) {
        requestStageNativeFullscreen(stage);
      }
      if (fromManualTap && isAndroidBrowser && !isPhoneLandscapeViewport() && screen.orientation && screen.orientation.lock) {
        try { screen.orientation.lock('landscape').catch(() => {}); } catch {}
      }
      updateCinemaTrueFsButtons();
      pulseWatchPartyCinemaBar();
    }

    function exitWatchPartyCinemaMode(isManual = false) {
      const stage = document.getElementById('wp-video-stage');
      const overlay = document.getElementById('social-hub-overlay');
      wpCinemaFull = false;
      wpCinemaManualPortrait = false;
      if (isManual && isPhoneLandscapeViewport()) {
        wpCinemaManualExit = true;
      }
      clearTimeout(wpCinemaDimTimer);
      if (getFullscreenEl() === stage) exitAnyNativeFullscreen();
      if (stage) stage.classList.remove('wp-cinema-full', 'wp-cinema-cover', 'wp-cinema-rot90', 'wp-cinema-portrait');
      if (overlay) overlay.classList.remove('wp-cinema-active');
      document.getElementById('wp-cinema-bar')?.classList.remove('is-dim');
      updateCinemaTrueFsButtons();
      if (isAndroidBrowser && screen.orientation && screen.orientation.unlock) {
        try { screen.orientation.unlock(); } catch {}
      }
    }

    function toggleWatchPartyCinemaFit() {
      const stage = document.getElementById('wp-video-stage');
      if (!stage) return;
      stage.classList.toggle('wp-cinema-cover');
      updateWatchPartyCinemaFitLabel();
      pulseWatchPartyCinemaBar();
    }

    function toggleWatchPartyCinemaRotate() {
      const stage = document.getElementById('wp-video-stage');
      if (!stage || !wpCinemaFull) return;
      stage.classList.toggle('wp-cinema-rot90');
      updateWatchPartyCinemaRotateBtn();
      pulseWatchPartyCinemaBar();
    }

    function destroyWatchPartyMedia() {
      exitWatchPartyCinemaMode(false);
      stopWpIframeClockTicker();
      wpIsIframeMode = false;
      wpIsAniSrcMode = false;
      wpAniSrcBaseUrl = '';
      wpAniSrcSubUrl = '';
      wpActiveGroupId = '';
      if (wpHlsInstance) { try { wpHlsInstance.destroy(); } catch {} wpHlsInstance = null; }
      if (wpVideoEl) { try { wpVideoEl.muted = true; wpVideoEl.pause(); wpVideoEl.removeAttribute('src'); wpVideoEl.load(); } catch {} wpVideoEl = null; }
      killMediaContainer('wp-video-mount');
      const cd = document.getElementById('wp-countdown-badge');
      if (cd) cd.classList.add('hidden');
    }

    let wpPickerSearchQuery = '';

    function extractWpStreamSnapshot(ep, serverIdx = 0, qualityIdx = 0) {
      if (!ep || !Array.isArray(ep.servers) || !ep.servers.length) {
        return { streamUrl: '', subUrl: '', serverName: '' };
      }
      const srv = ep.servers[serverIdx] || ep.servers[0];
      const quals = (srv && Array.isArray(srv.qualities)) ? srv.qualities.filter(q => sanitizeURL(q && q.url)) : [];
      const qObj = quals[qualityIdx] || quals[0];
      return {
        streamUrl: qObj ? sanitizeURL(qObj.url) : '',
        subUrl: sanitizeURL(ep.subUrl || ''),
        serverName: (srv && srv.name) ? String(srv.name) : ''
      };
    }

    function openWatchPartyPicker(groupId) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لبدء جلسة مشاهدة جماعية.', 'Sign in with a verified account to start a Watch Party.')) return;
      if (isSubscriptionPaywallActive() && !isPlusSubscriber()) { openSayroPlusModal('party_host'); return; }
      wpPickerGroupId = groupId || activeChatId;
      wpPickerSearchQuery = '';
      const modal = document.getElementById('watch-party-picker-modal');
      if (!modal || !wpPickerGroupId) return;
      const isAr = state.lang === 'ar';
      const tEl = document.getElementById('wp-picker-title');
      const sEl = document.getElementById('wp-picker-sub');
      if (tEl) tEl.textContent = isAr ? '🎬 مشاهدة جماعية (Watch Party)' : '🎬 Group Watch Party';
      if (sEl) sEl.textContent = isAr ? 'ابحث باسم الأنمي واختر الحلقة للمشاهدة لحظياً مع المجموعة' : 'Search any anime and pick an episode to watch together live';
      modal.classList.remove('hidden');
      renderWatchPartyPickerBody();
      // Background refresh only (zero UI blocking!)
      Promise.all([ensureAllAnimeEpisodesLoaded(), ensureAniSrcIndexLoaded()]).then(() => {
        if (!modal.classList.contains('hidden')) {
          renderWatchPartyPickerListOnly();
          renderWatchPartyEpisodeBox();
        }
      });
    }

    function closeWatchPartyPicker() {
      document.getElementById('watch-party-picker-modal')?.classList.add('hidden');
    }

    function onWatchPartySearchInput(val) {
      wpPickerSearchQuery = val || '';
      renderWatchPartyPickerListOnly();
    }

    function selectWatchPartyAnime(animeId) {
      wpPickerAnimeId = animeId;
      renderWatchPartyPickerListOnly();
      renderWatchPartyEpisodeBox();
      if (animeId && !loadedCloudEpisodeIds.has(animeId)) {
        loadAnimeEpisodesFromCloud(animeId).then(() => {
          if (wpPickerAnimeId === animeId) renderWatchPartyEpisodeBox();
        });
      }
    }

    function getWatchPartyAvailableAnime() {
      // O(1) per anime using cached realChaptersCount (ZERO 20,000-object allocation lag!)
      return getAllManga()
        .filter(w => w.format === 'anime' && Number(w.realChaptersCount || 0) > 0)
        .sort((a, b) => (b.globalPop || 0) - (a.globalPop || 0) || (b.pop || 0) - (a.pop || 0));
    }

    function renderWatchPartyPickerListOnly(preloadedList = null) {
      const listBox = document.getElementById('wp-anime-results');
      if (!listBox) return;
      const isAr = state.lang === 'ar';
      const allAnime = Array.isArray(preloadedList) ? preloadedList : getWatchPartyAvailableAnime();
      const q = (wpPickerSearchQuery || '').trim();
      const filtered = q ? sortSearchMatchesSmart(allAnime.filter(a => smartMatches(a, q)), q) : allAnime;
      const shown = filtered.slice(0, 36);
      if (!shown.length) {
        listBox.innerHTML = `<p class="text-center text-[11px] text-zinc-400 py-5">${isAr ? 'لم يُعثر على أنمي بهذا الاسم' : 'No matching anime found'}</p>`;
        return;
      }
      if (!wpPickerAnimeId || !allAnime.some(a => a.id === wpPickerAnimeId)) {
        wpPickerAnimeId = shown[0].id;
        renderWatchPartyEpisodeBox();
      }
      listBox.innerHTML = shown.map(a => {
        const active = a.id === wpPickerAnimeId;
        const epCnt = Number(a.realChaptersCount || 0);
        const arSub = getAnimeArabicSubState(a) === 'verified';
        return `
          <button type="button" data-arg="${escapeHTML(a.id)}" onclick="selectWatchPartyAnime(this.dataset.arg)" class="w-full p-2 rounded-xl border text-start flex items-center gap-2.5 transition active:scale-[0.99] ${active ? 'accent-soft-bg accent-border text-white shadow' : 'bg-[#0a0b0f] border-white/10 text-zinc-300 hover:border-white/25'}">
            <div class="w-9 h-12 rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(a)}</div>
            <div class="min-w-0 flex-1">
              <p class="text-xs font-extrabold truncate">${escapeHTML(loc(a.title))}</p>
              <p class="text-[10px] text-zinc-400 truncate font-latin">${escapeHTML(loc(a.title, isAr ? 'en' : 'ar'))}</p>
              <div class="flex items-center gap-1.5 mt-0.5 text-[10px] font-latin">
                <span class="text-emerald-400 font-bold">${epCnt} ${t('episodes')}</span>
                ${arSub ? `<span class="px-1.5 py-0.2 rounded bg-emerald-600/80 text-white font-bold">${isAr ? 'عربي ✓' : 'AR ✓'}</span>` : ''}
              </div>
            </div>
            <span class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${active ? 'accent-bg text-white' : 'bg-white/[0.06] text-zinc-500'}">${active ? '✓' : '›'}</span>
          </button>`;
      }).join('') + (filtered.length > 36 ? `<p class="text-center text-[10px] text-zinc-500 pt-1">${isAr ? `عرض أول 36 نتيجة من ${filtered.length} — اكتب اسم الأنمي للتحديد السريع` : `Showing top 36 of ${filtered.length} — type to narrow down`}</p>` : '');
    }

    function renderWatchPartyEpisodeBox() {
      const epWrap = document.getElementById('wp-ep-box');
      if (!epWrap) return;
      const isAr = state.lang === 'ar';
      const selAnime = getAllManga().find(a => a.id === wpPickerAnimeId);
      const eps = selAnime ? getEffectiveAnimeEpisodes(selAnime) : [];
      if (!selAnime) { epWrap.innerHTML = ''; return; }
      if (!eps.length) {
        if (!loadedCloudEpisodeIds.has(selAnime.id)) {
          epWrap.innerHTML = `<div class="p-3 rounded-xl bg-[#0d1018] border border-white/10 flex items-center justify-center gap-2 text-[11px] text-zinc-300"><span class="w-3.5 h-3.5 rounded-full border-2 border-white/25 border-t-white animate-spin"></span><span>${isAr ? 'جاري جلب حلقات العمل...' : 'Loading episodes...'}</span></div>`;
          loadAnimeEpisodesFromCloud(selAnime.id).then(() => {
            if (wpPickerAnimeId === selAnime.id) renderWatchPartyEpisodeBox();
          });
        } else {
          epWrap.innerHTML = '';
        }
        return;
      }
      epWrap.innerHTML = `
        <div class="p-3 rounded-xl bg-[#0d1018] border border-white/10 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <span class="text-[11px] font-extrabold text-white truncate">🎬 ${escapeHTML(loc(selAnime.title))}</span>
            <span class="text-[10px] text-emerald-400 font-latin font-bold shrink-0">${eps.length} ${t('episodes')}</span>
          </div>
          <div class="space-y-1">
            <label class="text-[11px] font-bold text-zinc-400 block">${isAr ? 'اختر الحلقة:' : 'Select Episode:'}</label>
            <select id="wp-ep-sel" class="w-full bg-[#0a0b0f] border border-white/15 rounded-xl px-3 py-2 text-xs font-bold text-white">
              ${eps.map(ep => `<option value="${escapeHTML(ep.id)}">${episodeHasDirectWpServer(ep) ? '⚡ ' : '🌐 '}${t('episode')} ${escapeHTML(ep.number)}${ep.title ? ' — ' + escapeHTML(ep.title) : ''}</option>`).join('')}
            </select>
          </div>
        </div>`;
    }

    function renderWatchPartyPickerBody() {
      const body = document.getElementById('wp-picker-body');
      if (!body) return;
      const isAr = state.lang === 'ar';
      const allAnime = getWatchPartyAvailableAnime();
      const room = state.groups[wpPickerGroupId];
      const hasLive = Boolean(room && room.watchParty && room.watchParty.active);
      const canEndLive = Boolean(hasLive && canManageGroupSession(wpPickerGroupId, room.watchParty, false));

      if (!allAnime.length) {
        body.innerHTML = `
          <div class="space-y-3">
            ${canEndLive ? `<button type="button" data-group-id="${escapeHTML(wpPickerGroupId)}" onclick="endGroupWatchParty(this.dataset.groupId);closeWatchPartyPicker();" class="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-lg active:scale-95">✕ ${isAr ? 'إنهاء جلسة المشاهدة الحالية' : 'End Active Watch Party'}</button>` : ''}
            <div class="p-6 rounded-2xl bg-[#0a0b0f] border border-white/10 text-center space-y-2">
              <span class="text-3xl block">🎬</span>
              <p class="text-xs font-bold text-white">${isAr ? 'جاري تحميل قائمة الأنميات...' : 'Loading anime list...'}</p>
            </div>
          </div>`;
        return;
      }
      if (!wpPickerAnimeId || !allAnime.some(a => a.id === wpPickerAnimeId)) wpPickerAnimeId = allAnime[0].id;

      body.innerHTML = `
        <div class="space-y-3 text-xs">
          ${canEndLive ? `<button type="button" data-group-id="${escapeHTML(wpPickerGroupId)}" onclick="endGroupWatchParty(this.dataset.groupId);closeWatchPartyPicker();" class="w-full py-2.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-extrabold shadow active:scale-95">✕ ${isAr ? 'إنهاء جلسة المشاهدة الحالية للجميع' : 'End Active Watch Party for Everyone'}</button>` : ''}
          <div class="space-y-2">
            <div class="relative">
              <input id="wp-anime-search" type="text" value="${escapeHTML(wpPickerSearchQuery)}" oninput="onWatchPartySearchInput(this.value)" placeholder="${escapeHTML(isAr ? '🔍 اكتب اسم الأنمي للبحث الفوري (عربي أو إنجليزي)...' : '🔍 Type anime name to search instantly...')}" class="w-full bg-[#0a0b0f] border border-white/15 focus:border-white/35 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none" />
            </div>
            <div id="wp-anime-results" class="space-y-1.5 max-h-52 overflow-y-auto pe-1"></div>
          </div>
          <div id="wp-ep-box"></div>
          <button type="button" onclick="launchGroupWatchParty()" class="w-full py-3 rounded-xl accent-bg text-white text-xs sm:text-sm font-extrabold shadow-lg active:scale-95">🎬 ${isAr ? 'بدء المشاهدة الجماعية الآن' : 'Start Watch Party Now'}</button>
        </div>`;
      renderWatchPartyPickerListOnly(allAnime);
      renderWatchPartyEpisodeBox();
    }

    async function launchGroupWatchParty(optGroupId = '', optAnimeId = '', optEpisodeId = '') {
      const groupId = optGroupId || wpPickerGroupId || activeChatId;
      const animeId = optAnimeId || wpPickerAnimeId || document.getElementById('wp-anime-sel')?.value;
      const episodeId = optEpisodeId || document.getElementById('wp-ep-sel')?.value;
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لبدء جلسة مشاهدة جماعية.', 'Sign in with a verified account to start a Watch Party.')) return;
      const me = getActiveUser();
      if (!groupId || !animeId || !episodeId || !me) return;
      let anime = getAllManga().find(w => w.id === animeId);
      if (anime && !anime.malId && anime.anilistId) {
        await ensureAnimeMalId(anime);
        anime = getAllManga().find(w => w.id === animeId) || anime;
      }
      if (anime && !loadedCloudEpisodeIds.has(anime.id) && !(state.animeEpisodes && state.animeEpisodes[anime.id]?.length)) {
        await loadAnimeEpisodesFromCloud(anime.id);
      }
      const ep = anime ? getEffectiveAnimeEpisodes(anime).find(e => e.id === episodeId) : null;
      if (!anime || !ep) return;
      const bestServerIdx = findBestDirectServerIdxForWp(ep);
      const snap = extractWpStreamSnapshot(ep, bestServerIdx, 0);

      const wpObj = {
        active: true,
        animeId,
        episodeId,
        animeTitle: loc(anime.title),
        episodeNumber: ep.number,
        serverIdx: bestServerIdx,
        qualityIdx: 0,
        streamUrl: snap.streamUrl,
        subUrl: snap.subUrl,
        serverName: snap.serverName,
        isPlaying: false,
        currentTime: 0,
        countdownUntil: 0,
        hostUid: me.uid,
        hostName: me.name,
        hostOnly: false,
        updatedAt: Date.now()
      };
      state.watchPartiesHosted = Number(state.watchPartiesHosted || 0) + 1;
      wpCollapsed = false;
      const hadActiveRa = Boolean(state.groups[groupId] && state.groups[groupId].readAlong && state.groups[groupId].readAlong.active);
      if (state.groups[groupId]) {
        if (hadActiveRa) state.groups[groupId].readAlong = { active: false, updatedAt: Date.now() };
        state.groups[groupId].watchParty = wpObj;
      }
      // Instant 0ms Optimistic UI render BEFORE Firestore round-trips!
      closeWatchPartyPicker();
      renderSocialHubBody();
      scheduleSaveState(250);

      // Sync to Firestore & post announcement asynchronously in background
      (async () => {
        if (hadActiveRa) {
          await pushReadAlongState(groupId, { active: false, updatedAt: Date.now() });
        }
        const ok = await pushWatchPartyState(groupId, wpObj);
        if (!ok) return;
        sendSocialMessage(null, {
          roomType: 'group',
          roomId: groupId,
          text: state.lang === 'ar'
            ? `🎬 بدأ ${me.name} جلسة مشاهدة جماعية: ${loc(anime.title)} — الحلقة ${ep.number}`
            : `🎬 ${me.name} started a Watch Party: ${loc(anime.title)} — Episode ${ep.number}`
        });
      })();
    }

    function canManageGroupSession(groupId, sessionObj, allowUnlockedMember = false) {
      const uid = getCurrentUid();
      if (!uid) return false;
      if (isCloudOwner()) return true;
      const g = state.groups && state.groups[groupId];
      if (!g) return false;
      const isMember = Array.isArray(g.members) ? g.members.includes(uid) : (g.privacy === 'open');
      if (!isMember) return false;
      const isCreator = Boolean((g.ownerUid && g.ownerUid === uid) || (g.creatorUid && g.creatorUid === uid));
      if (!sessionObj || !sessionObj.active) return true;
      const isHost = Boolean(sessionObj.hostUid && sessionObj.hostUid === uid);
      if (isHost || isCreator) return true;
      if (allowUnlockedMember && !sessionObj.hostOnly) return true;
      return false;
    }

    async function pushWatchPartyState(groupId, wpObj) {
      if (!groupId) return false;
      const prevWp = state.groups[groupId] ? state.groups[groupId].watchParty : null;
      const isEnding = wpObj && wpObj.active === false;
      if (!canManageGroupSession(groupId, prevWp, !isEnding)) {
        showToast(state.lang === 'ar' ? 'التحكم في الجلسة محصور بالمضيف أو مشرف المجموعة فقط' : 'Only the host or group admin can control this session', 'danger');
        return false;
      }
      if (state.groups[groupId]) state.groups[groupId].watchParty = wpObj;
      scheduleSaveState(250);
      if (fb.ready && fb.db && fb.fsMod && fb.user && !fb.user.isAnonymous) {
        try {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('OFFLINE');
          await withCloudTimeout(
            fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'groups', groupId), { watchParty: wpObj, updatedAt: Date.now() }, { merge: true }),
            7000
          );
        } catch (err) {
          if (state.groups[groupId]) state.groups[groupId].watchParty = prevWp;
          saveState();
          if (isSocialHubOpen()) renderSocialHubBody();
          const isOffline = Boolean(err && (err.message === 'OFFLINE' || err.message === 'CLOUD_TIMEOUT'));
          if (!isOffline) logSiteError('WatchParty Sync', (err && (err.code || err.message)) || 'Failed to sync Watch Party');
          showToast(
            isOffline
              ? (state.lang === 'ar' ? 'لا يوجد اتصال بالإنترنت — تعذرت مزامنة المشاهدة الجماعية' : 'No internet connection — Watch Party sync failed')
              : (state.lang === 'ar' ? 'تعذرت مزامنة المشاهدة الجماعية مع السحابة — تحقق من اتصالك أو صلاحيتك' : 'Failed to sync Watch Party to cloud'),
            'danger'
          );
          return false;
        }
      }
      return true;
    }

    async function endGroupWatchParty(groupId) {
      const curWp = state.groups[groupId] && state.groups[groupId].watchParty;
      if (!canManageGroupSession(groupId, curWp, false)) {
        showToast(state.lang === 'ar' ? 'فقط المضيف أو منشئ المجموعة يمكنه إنهاء المشاهدة الجماعية' : 'Only the Watch Party host or group creator can end it', 'danger');
        return;
      }
      const closedWp = { active: false, updatedAt: Date.now() };
      // Instant 0ms local close & cleanup!
      destroyWatchPartyMedia();
      if (state.groups[groupId]) state.groups[groupId].watchParty = closedWp;
      if (isSocialHubOpen()) renderSocialHubBody();
      showToast(state.lang === 'ar' ? 'تم إنهاء جلسة المشاهدة الجماعية ✓' : 'Watch Party ended ✓');
      await pushWatchPartyState(groupId, closedWp);
    }

    function toggleWatchPartyCollapse() {
      wpCollapsed = !wpCollapsed;
      const stage = document.getElementById('wp-video-stage');
      if (stage) stage.classList.toggle('hidden', wpCollapsed);
      const btn = document.getElementById('wp-collapse-btn');
      if (btn) btn.textContent = wpCollapsed ? (state.lang === 'ar' ? 'إظهار' : 'Show') : (state.lang === 'ar' ? 'طيّ' : 'Hide');
      const topBtn = document.getElementById('wp-collapse-top-btn');
      if (topBtn) topBtn.textContent = wpCollapsed ? (state.lang === 'ar' ? '▾ إظهار الفيديو' : '▾ Show Video') : (state.lang === 'ar' ? '✕ إخفاء العرض' : '✕ Hide Player');
    }

    const WP_LIVE_REACTIONS = ['🔥', '😂', '😱', '❤️', '👏'];
    let wpLastShownReactionId = '';

    function renderWatchPartyTheaterShellHTML(groupId, wp, wpKey, isAr) {
      const me = getActiveUser();
      const isHost = Boolean(me && wp && wp.hostUid === me.uid);
      const canEnd = canManageGroupSession(groupId, wp, false);
      const wpAnimeObj = getAllManga().find(w => w.id === wp.animeId);
      const eps = wpAnimeObj ? getEffectiveAnimeEpisodes(wpAnimeObj) : ((state.animeEpisodes && state.animeEpisodes[wp.animeId]) || []).slice().sort((a, b) => Number(a.number) - Number(b.number));
      let curEpIdx = eps.findIndex(e => e.id === wp.episodeId);
      if (curEpIdx < 0 && wp.episodeNumber != null) curEpIdx = eps.findIndex(e => Number(e.number) === Number(wp.episodeNumber));
      const hasNextEp = curEpIdx >= 0 && curEpIdx < eps.length - 1;
      const curEpObj = curEpIdx >= 0 ? eps[curEpIdx] : null;
      const srvList = (curEpObj && Array.isArray(curEpObj.servers)) ? curEpObj.servers : [];
      const activeSrvLabel = wp.serverName || (srvList[wp.serverIdx || 0] && srvList[wp.serverIdx || 0].name) || ('S' + ((wp.serverIdx || 0) + 1));
      const hostOnly = Boolean(wp.hostOnly);
      return `
        <div id="wp-theater-shell" data-wp-key="${escapeHTML(wpKey)}" class="shrink-0 border-b border-white/15 bg-[#07080d]">
          <div id="wp-theater-header" class="px-3 py-2 space-y-2 bg-gradient-to-r from-violet-600/20 via-[#12141c] to-rose-600/20 border-b border-white/[0.08]">
            <!-- Row 1: Title + Unmissable Pinned End/Close Session Button (NEVER clips on mobile!) -->
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0 flex-1">
                <span class="w-2 h-2 rounded-full bg-rose-500 animate-pulse shrink-0"></span>
                <div class="min-w-0">
                  <p class="text-[11.5px] font-extrabold text-white truncate">🎬 ${escapeHTML(wp.animeTitle || 'Watch Party')} — ${t('episode')} ${escapeHTML(wp.episodeNumber || 1)}</p>
                  <p id="wp-sync-status" class="text-[10px] text-zinc-400 truncate">${isAr ? `بواسطة ${escapeHTML(wp.hostName || '')} • ${hostOnly ? '🔒 تحكم المضيف فقط' : '⚡ متزامن'}` : `Hosted by ${escapeHTML(wp.hostName || '')} • ${hostOnly ? '🔒 Host Control' : '⚡ Synced'}`}</p>
                </div>
              </div>
              ${canEnd ? `
                <button type="button" data-arg="${escapeHTML(groupId)}" onclick="sayroHaptic(10);endGroupWatchParty(this.dataset.arg)" class="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[10.5px] font-extrabold shadow shrink-0 flex items-center gap-1 active:scale-95 transition">
                  <span>✕</span><span>${isAr ? 'إنهاء الجلسة' : 'End Party'}</span>
                </button>` : `
                <button type="button" id="wp-collapse-top-btn" onclick="toggleWatchPartyCollapse()" class="px-2.5 py-1.5 rounded-xl bg-white/12 hover:bg-white/20 text-zinc-100 text-[10.5px] font-extrabold shrink-0 active:scale-95 transition">
                  ${wpCollapsed ? (isAr ? '▾ إظهار الفيديو' : '▾ Show Video') : (isAr ? '✕ إخفاء العرض' : '✕ Hide Player')}
                </button>`}
            </div>
            <!-- Row 2: Clean Horizontally Scrollable Controls Strip (Zero overflow/clipping!) -->
            <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 text-[10px]">
              ${hasNextEp && (!hostOnly || isHost) ? `<button type="button" data-arg="${escapeHTML(groupId)}" onclick="watchPartyNextEpisode(this.dataset.arg)" class="px-2.5 py-1 rounded-lg accent-bg text-white font-extrabold shrink-0 active:scale-95">⏭️ ${isAr ? 'التالية' : 'Next'}</button>` : ''}
              ${srvList.length > 1 && (!hostOnly || isHost) ? `<button type="button" data-arg="${escapeHTML(groupId)}" onclick="watchPartyCycleServer(this.dataset.arg)" class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-100 font-bold shrink-0 active:scale-95">🖥️ ${escapeHTML(activeSrvLabel)}</button>` : ''}
              <button type="button" onclick="enterWatchPartyCinemaMode(true)" title="${isAr ? 'ملء الشاشة السينمائي' : 'Cinema Fullscreen'}" class="px-2.5 py-1 rounded-lg accent-soft-bg hover:bg-white/20 border accent-border/40 text-white font-extrabold shrink-0 active:scale-95">⛶ ${isAr ? 'ملء' : 'Full'}</button>
              <button type="button" data-arg="${escapeHTML(groupId)}" onclick="manualResyncWatchParty(this.dataset.arg)" class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-bold shrink-0 active:scale-95">🔄 ${isAr ? 'مزامنة' : 'Sync'}</button>
              <button type="button" id="wp-collapse-btn" onclick="toggleWatchPartyCollapse()" class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 font-bold shrink-0 active:scale-95">${wpCollapsed ? (isAr ? 'إظهار' : 'Show') : (isAr ? 'طيّ' : 'Hide')}</button>
              ${isHost ? `<button type="button" id="wp-hostlock-btn" data-arg="${escapeHTML(groupId)}" onclick="toggleWatchPartyHostOnly(this.dataset.arg)" title="${isAr ? 'قفل التحكم للمضيف فقط' : 'Host-only control'}" class="px-2 py-1 rounded-lg border font-bold shrink-0 active:scale-95 ${hostOnly ? 'bg-amber-500/25 border-amber-400/50 text-amber-200' : 'bg-white/10 border-white/10 text-zinc-300'}">${hostOnly ? '🔒' : '🔓'}</button>` : ''}
              <button type="button" id="wp-adshield-btn" onclick="togglePlayerAdShield()" title="${isAr ? 'تفعيل أو إيقاف حظر الإعلانات (Sandbox)' : 'Toggle Ad Shield (Sandbox)'}" class="px-2 py-1 rounded-lg border font-bold shrink-0 active:scale-95 ${(!state.userProfile || state.userProfile.iframeAdShield !== false) ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200' : 'bg-white/10 border-white/10 text-zinc-400'}">${(!state.userProfile || state.userProfile.iframeAdShield !== false) ? '🛡️' : '🔓'}</button>
              <button type="button" onclick="cycleQuickSleepTimer()" title="${isAr ? 'مؤقّت النوم' : 'Sleep Timer'}" class="px-2 py-1 rounded-lg border font-bold shrink-0 active:scale-95 ${sleepTimerEndsAt > Date.now() ? 'bg-indigo-500/30 border-indigo-400/60 text-indigo-200' : 'bg-white/10 border-white/10 text-zinc-200'}">🌙${sleepTimerEndsAt > Date.now() ? ' ' + Math.max(1, Math.ceil((sleepTimerEndsAt - Date.now()) / 60000)) + 'm' : ''}</button>
            </div>
          </div>
          <div id="wp-video-stage" class="${wpCollapsed ? 'hidden' : ''}">
            <div id="wp-video-mount" class="w-full h-full"></div>
            <button type="button" id="wp-cinema-enter-btn" onclick="enterWatchPartyCinemaMode(true)" aria-label="${isAr ? 'ملء الشاشة السينمائي' : 'Cinema Fullscreen'}" title="${isAr ? 'ملء الشاشة' : 'Fullscreen'}">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 8V4h4M20 8V4h-4M4 16v4h4M20 16v4h-4"/></svg>
            </button>
            <div id="wp-cinema-bar" onpointerdown="pulseWatchPartyCinemaBar()">
              <button type="button" id="wp-cinema-truefs-btn" class="ap-cinema-pill hidden" style="background:rgba(225,29,72,0.52);border-color:rgba(255,255,255,0.24)" onclick="requestCinemaTrueFullscreen('wp', event)"><span>⬛</span><span id="wp-cinema-truefs-lbl">${isAr ? 'إخفاء الشريط' : 'Hide Bar'}</span></button>
              <div class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-black/45 border border-white/15 backdrop-blur-md">
                ${WP_LIVE_REACTIONS.slice(0, 4).map(em => `<button type="button" data-group-id="${escapeHTML(groupId)}" data-emoji="${escapeHTML(em)}" onclick="sendWatchPartyReaction(this.dataset.groupId, this.dataset.emoji);pulseWatchPartyCinemaBar();" class="w-6 h-6 rounded-full hover:bg-white/15 active:scale-125 text-xs flex items-center justify-center">${em}</button>`).join('')}
              </div>
              <button type="button" data-arg="${escapeHTML(groupId)}" onclick="manualResyncWatchParty(this.dataset.arg);pulseWatchPartyCinemaBar();" class="ap-cinema-pill">🔄 ${isAr ? 'مزامنة' : 'Sync'}</button>
              <button type="button" id="wp-cinema-rot-btn" class="ap-cinema-pill hidden" onclick="toggleWatchPartyCinemaRotate()"><span>↻</span><span id="wp-cinema-rot-lbl">${isAr ? 'تدوير' : 'Rotate'}</span></button>
              <button type="button" id="wp-cinema-fit-btn" class="ap-cinema-pill" onclick="toggleWatchPartyCinemaFit()"><span id="wp-cinema-fit-lbl">${isAr ? 'تمديد' : 'Full Bleed'}</span></button>
              <button type="button" id="wp-cinema-exit-btn" onclick="exitWatchPartyCinemaMode(true)" class="ap-cinema-pill">
                <span>✕</span>
                <span>${isAr ? 'خروج' : 'Exit'}</span>
              </button>
            </div>
            <div id="wp-countdown-badge" class="hidden pointer-events-none absolute top-2.5 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-full bg-black/85 backdrop-blur-md border border-emerald-400/60 text-white text-xs sm:text-sm font-black shadow-2xl whitespace-nowrap"></div>
            <div id="wp-reactions-layer"></div>
          </div>
          <!-- Smart Sync Bar for External Iframe Servers (Host Live Timer + 3-2-1 Countdown) -->
          <div id="wp-iframe-sync-bar" class="hidden px-3 py-2 bg-[#0d1018] border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
            <div class="flex items-center gap-2 min-w-0">
              <span class="px-2 py-0.5 rounded-md bg-sky-500/15 border border-sky-400/30 text-sky-300 font-extrabold shrink-0">🌐 ${isAr ? 'تزامن ذكي' : 'Smart Sync'}</span>
              <span class="text-zinc-300 font-bold truncate">${isAr ? 'توقيت المضيف:' : 'Host:'} <b id="wp-iframe-clock-val" class="text-white font-latin text-xs">00:00</b></span>
              <span id="wp-iframe-clock-state" class="text-[10px] font-bold text-zinc-400 shrink-0"></span>
            </div>
            ${(!hostOnly || isHost) ? `
            <div class="flex flex-wrap items-center gap-1 shrink-0">
              <button type="button" data-arg="${escapeHTML(groupId)}" onclick="wpStartIframeCountdown(this.dataset.arg)" class="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/45 text-emerald-200 font-extrabold active:scale-95">🚀 ${isAr ? 'عدّ 3-2-1' : '3-2-1 Go'}</button>
              <button type="button" id="wp-iframe-toggle-btn" data-arg="${escapeHTML(groupId)}" onclick="wpToggleIframeClock(this.dataset.arg)" class="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-extrabold active:scale-95">▶</button>
              <button type="button" data-arg="${escapeHTML(groupId)}" onclick="wpNudgeIframeClock(this.dataset.arg, -15)" class="px-2 py-1 rounded-lg bg-white/[0.07] hover:bg-white/15 text-zinc-200 font-bold font-latin active:scale-95">-15s</button>
              <button type="button" data-arg="${escapeHTML(groupId)}" onclick="wpNudgeIframeClock(this.dataset.arg, 15)" class="px-2 py-1 rounded-lg bg-white/[0.07] hover:bg-white/15 text-zinc-200 font-bold font-latin active:scale-95">+15s</button>
              <button type="button" data-arg="${escapeHTML(groupId)}" onclick="wpNudgeIframeClock(this.dataset.arg, 85)" title="${isAr ? 'تخطي الشارة (+85 ثانية)' : 'Skip Intro (+85s)'}" class="px-2 py-1 rounded-lg bg-violet-500/20 hover:bg-violet-500/35 text-violet-200 font-bold font-latin active:scale-95">+85s</button>
              <button type="button" data-arg="${escapeHTML(groupId)}" onclick="wpResetIframeClock(this.dataset.arg)" title="${isAr ? 'تصفير العداد' : 'Reset clock'}" class="px-1.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/15 text-zinc-400 font-bold active:scale-95">↺</button>
            </div>` : ''}
          </div>
          <!-- Live Floating Reaction Bar -->
          <div id="wp-reaction-footer" class="px-3 py-1.5 bg-[#0b0d14] border-t border-white/[0.06] flex items-center justify-between gap-2">
            <span class="text-[10px] font-bold text-zinc-500 truncate">${isAr ? 'تفاعل حي فوق الفيديو:' : 'Live reactions:'}</span>
            <div class="flex items-center gap-1 shrink-0">
              ${WP_LIVE_REACTIONS.map(em => `<button type="button" data-group-id="${escapeHTML(groupId)}" data-emoji="${escapeHTML(em)}" onclick="sendWatchPartyReaction(this.dataset.groupId, this.dataset.emoji)" class="w-8 h-7 rounded-full bg-white/[0.06] hover:bg-white/15 active:scale-125 text-sm flex items-center justify-center transition">${em}</button>`).join('')}
            </div>
          </div>
        </div>`;
    }

    function spawnFloatingWpReaction(emoji, senderName) {
      const layer = document.getElementById('wp-reactions-layer');
      if (!layer || !emoji) return;
      for (let i = 0; i < 2; i++) {
        const pill = document.createElement('div');
        pill.className = 'wp-float-pill';
        const leftPct = 12 + Math.floor(Math.random() * 72);
        pill.style.left = leftPct + '%';
        pill.style.animationDelay = (i * 0.16) + 's';
        pill.innerHTML = `<span class="text-base leading-none">${escapeHTML(emoji)}</span>${i === 0 && senderName ? `<span class="max-w-[76px] truncate opacity-90">${escapeHTML(senderName)}</span>` : ''}`;
        layer.appendChild(pill);
        setTimeout(() => pill.remove(), 2600);
      }
    }

    async function sendWatchPartyReaction(groupId, emoji) {
      const me = getActiveUser();
      const g = state.groups[groupId];
      const myUid = getCurrentUid();
      if (!g || !g.watchParty || !g.watchParty.active || !myUid) return;
      const sender = me ? me.name : 'SAYRØ';
      const rObj = { id: 'wpr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5), uid: myUid, emoji, sender, ts: Date.now() };
      wpLastShownReactionId = rObj.id;
      spawnFloatingWpReaction(emoji, sender);
      g.watchParty = Object.assign({}, g.watchParty, { lastReaction: rObj });
      if (fb.ready && fb.db && fb.fsMod) {
        try {
          await fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'groups', groupId), { 'watchParty.lastReaction': rObj });
        } catch (err) {
          logSiteError('WP Reaction', (err && (err.code || err.message)) || 'Reaction failed');
          showToast(state.lang === 'ar' ? 'تعذّر إرسال التفاعل في المشاهدة الجماعية' : 'Failed to send Watch Party reaction', 'danger');
        }
      }
    }

    async function toggleWatchPartyHostOnly(groupId) {
      const me = getActiveUser();
      const g = state.groups[groupId];
      if (!g || !g.watchParty || !g.watchParty.active || !me || g.watchParty.hostUid !== me.uid) return;
      const nextHostOnly = !g.watchParty.hostOnly;
      const nextWp = Object.assign({}, g.watchParty, { hostOnly: nextHostOnly, updatedAt: Date.now() });
      const ok = await pushWatchPartyState(groupId, nextWp);
      if (!ok) return;
      const statusEl = document.getElementById('wp-sync-status');
      if (statusEl) statusEl.textContent = state.lang === 'ar'
        ? `بواسطة ${nextWp.hostName || ''} • ${nextHostOnly ? '🔒 تحكم المضيف فقط' : 'متزامن'}`
        : `Hosted by ${nextWp.hostName || ''} • ${nextHostOnly ? '🔒 Host Control' : 'Synced'}`;
      const btn = document.getElementById('wp-hostlock-btn');
      if (btn) btn.textContent = nextHostOnly ? '🔒' : '🔓';
      showToast(nextHostOnly
        ? (state.lang === 'ar' ? '🔒 تحكم الفيديو محصور بالمضيف فقط الآن' : '🔒 Host-only control enabled')
        : (state.lang === 'ar' ? '🔓 يمكن لجميع الأعضاء التحكم بالفيديو الآن' : '🔓 Everyone can control playback'));
    }

    async function watchPartyNextEpisode(groupId) {
      const g = state.groups[groupId];
      const me = getActiveUser();
      if (!g || !g.watchParty || !g.watchParty.active) return;
      if (g.watchParty.hostOnly && (!me || g.watchParty.hostUid !== me.uid)) {
        showToast(state.lang === 'ar' ? '🔒 فقط مضيف الجلسة يمكنه تغيير الحلقة' : '🔒 Host-only mode is enabled', 'danger');
        return;
      }
      const wpNextAnimeObj = getAllManga().find(w => w.id === g.watchParty.animeId);
      const eps = wpNextAnimeObj ? getEffectiveAnimeEpisodes(wpNextAnimeObj) : ((state.animeEpisodes && state.animeEpisodes[g.watchParty.animeId]) || []).slice().sort((a, b) => Number(a.number) - Number(b.number));
      const idx = eps.findIndex(e => e.id === g.watchParty.episodeId);
      if (idx < 0 || idx >= eps.length - 1) return;
      const nextEp = eps[idx + 1];
      const nextSrvIdx = findBestDirectServerIdxForWp(nextEp);
      const snap = extractWpStreamSnapshot(nextEp, nextSrvIdx, 0);
      const nextWp = Object.assign({}, g.watchParty, {
        episodeId: nextEp.id,
        episodeNumber: nextEp.number,
        serverIdx: nextSrvIdx,
        qualityIdx: 0,
        streamUrl: snap.streamUrl,
        subUrl: snap.subUrl,
        serverName: snap.serverName,
        isPlaying: false,
        currentTime: 0,
        countdownUntil: 0,
        updatedAt: Date.now()
      });
      // Instant 0ms local switch
      g.watchParty = nextWp;
      renderSocialHubBody();
      const ok = await pushWatchPartyState(groupId, nextWp);
      if (!ok) return;
      sendSocialMessage(null, {
        roomType: 'group',
        roomId: groupId,
        text: state.lang === 'ar'
          ? `⏭️ تم الانتقال إلى الحلقة ${nextEp.number} من ${nextWp.animeTitle}`
          : `⏭️ Switched Watch Party to Episode ${nextEp.number} of ${nextWp.animeTitle}`
      });
    }

    async function watchPartyCycleServer(groupId) {
      const g = state.groups[groupId];
      const me = getActiveUser();
      if (!g || !g.watchParty || !g.watchParty.active) return;
      if (g.watchParty.hostOnly && (!me || g.watchParty.hostUid !== me.uid)) return;
      const wpCycleAnimeObj = getAllManga().find(w => w.id === g.watchParty.animeId);
      const eps = wpCycleAnimeObj ? getEffectiveAnimeEpisodes(wpCycleAnimeObj) : ((state.animeEpisodes && state.animeEpisodes[g.watchParty.animeId]) || []);
      const ep = eps.find(e => e.id === g.watchParty.episodeId);
      const srvCount = (ep && ep.servers) ? ep.servers.length : 0;
      if (srvCount < 2) return;
      const curTime = wpVideoEl ? (wpVideoEl.currentTime || 0) : (g.watchParty.currentTime || 0);
      const validServers = (ep && Array.isArray(ep.servers))
        ? ep.servers.map((s, idx) => ({ idx, snap: extractWpStreamSnapshot(ep, idx, 0) })).filter(x => Boolean(x.snap.streamUrl))
        : [];
      if (validServers.length < 2) {
        showToast(state.lang === 'ar' ? 'لا يوجد سيرفر بديل متاح لهذه الحلقة حالياً' : 'No alternate server available for this episode');
        return;
      }
      // Match current server by EXACT streamUrl FIRST (prevents off-by-one server drift between devices!)
      const curUrl = sanitizeURL(g.watchParty.streamUrl || '');
      let curPos = curUrl ? validServers.findIndex(x => x.snap.streamUrl === curUrl) : -1;
      if (curPos < 0) curPos = validServers.findIndex(x => x.idx === (g.watchParty.serverIdx || 0));
      const nextChoice = validServers[(curPos + 1) % validServers.length];
      const nextSrv = nextChoice.idx;
      const snap = nextChoice.snap;
      const nextWp = Object.assign({}, g.watchParty, {
        serverIdx: nextSrv,
        qualityIdx: 0,
        streamUrl: snap.streamUrl,
        subUrl: snap.subUrl,
        serverName: snap.serverName,
        currentTime: curTime,
        updatedAt: Date.now()
      });
      // Instant 0ms local server switch
      g.watchParty = nextWp;
      renderSocialHubBody();
      showToast(state.lang === 'ar' ? `تم التبديل إلى ${ep.servers[nextSrv]?.name || 'سيرفر ' + (nextSrv + 1)}` : `Switched to server ${nextSrv + 1}`);
      await pushWatchPartyState(groupId, nextWp);
    }

    let _wpMountRetryKey = '';

    function mountWatchPartyVideo(groupId, wp, isRetry = false) {
      destroyWatchPartyMedia();
      const mount = document.getElementById('wp-video-mount') || document.getElementById('wp-video-stage');
      if (!mount || !wp || !wp.active) return;
      const wpMountAnimeObj = getAllManga().find(w => w.id === wp.animeId);
      const eps = wpMountAnimeObj ? getEffectiveAnimeEpisodes(wpMountAnimeObj) : ((state.animeEpisodes && state.animeEpisodes[wp.animeId]) || []);
      let ep = eps.find(e => e.id === wp.episodeId);
      if (!ep && wp.episodeNumber != null) {
        ep = eps.find(e => Number(e.number) === Number(wp.episodeNumber));
      }

      // 1. STRICT SINGLE SOURCE OF TRUTH: Always play wp.streamUrl first so Host & Guest are 100% on the EXACT same server!
      const srv = ep && ep.servers ? (ep.servers[wp.serverIdx || 0] || ep.servers[0]) : null;
      const quals = srv && srv.qualities ? srv.qualities.filter(q => sanitizeURL(q.url)) : [];
      const qObj = quals[wp.qualityIdx || 0] || quals[0];
      const resolvedUrl = sanitizeURL(wp.streamUrl || (qObj && qObj.url) || '');

      // Background hydration so guest also gets Next Episode / Server Switcher metadata
      if (!ep && wp.animeId && !loadedCloudEpisodeIds.has(wp.animeId)) {
        loadAnimeEpisodesFromCloud(wp.animeId).then(() => {
          const curG = state.groups && state.groups[groupId];
          if (!resolvedUrl && curG && curG.watchParty && curG.watchParty.active && curG.watchParty.episodeId === wp.episodeId) {
            mountWatchPartyVideo(groupId, curG.watchParty, true);
          }
        });
      }

      const info = classifyVideoUrl(resolvedUrl);

      if (info.kind === 'invalid') {
        const retryKey = `${groupId}:${wp.animeId}:${wp.episodeId}`;
        if (!isRetry && _wpMountRetryKey !== retryKey) {
          _wpMountRetryKey = retryKey;
          mount.innerHTML = `<div class="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-xs text-zinc-300"><div class="w-6 h-6 rounded-full border-2 border-white/20 border-t-rose-500 animate-spin"></div><span>${state.lang === 'ar' ? 'جاري جلب رابط الحلقة للمشاهدة الجماعية...' : 'Loading Watch Party episode stream...'}</span></div>`;
          Promise.all([
            wp.animeId ? loadAnimeEpisodesFromCloud(wp.animeId, true) : Promise.resolve(),
            ensureAniSrcIndexLoaded()
          ]).then(() => {
            const curG = state.groups && state.groups[groupId];
            if (curG && curG.watchParty && curG.watchParty.active && curG.watchParty.episodeId === wp.episodeId) {
              mountWatchPartyVideo(groupId, curG.watchParty, true);
            }
          });
          return;
        }
        mount.innerHTML = `<div class="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-xs text-zinc-400 text-center"><span>${state.lang === 'ar' ? 'تعذر تحميل رابط الحلقة' : 'Invalid episode stream'}</span><button type="button" data-arg="${escapeHTML(groupId)}" onclick="retryMountWatchParty(this.dataset.arg)" class="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold active:scale-95">🔄 ${state.lang === 'ar' ? 'إعادة المحاولة' : 'Retry'}</button></div>`;
        return;
      }
      _wpMountRetryKey = '';
      if (info.kind === 'blocked_iframe') {
        mount.innerHTML = `<div class="w-full h-full flex flex-col items-center justify-center p-4 text-center space-y-1.5 text-zinc-300"><span class="text-xl">🛡️</span><p class="text-xs font-extrabold text-amber-300">${state.lang === 'ar' ? 'نطاق التضمين غير مسموح به أمنياً' : 'Embed domain blocked for security'}</p><p class="text-[10px] text-zinc-400">${escapeHTML(info.host || '')}</p></div>`;
        return;
      }
      wpActiveGroupId = groupId;
      const syncBarEl = document.getElementById('wp-iframe-sync-bar');
      if (info.kind === 'iframe') {
        wpIsIframeMode = true;
        wpIsAniSrcMode = isSmartAnimeEmbedUrl(info.src);
        wpAniSrcBaseUrl = wpIsAniSrcMode ? info.src : '';
        wpAniSrcSubUrl = (ep && ep.subUrl) || wp.subUrl || '';
        const startSec = wpIsAniSrcMode ? Math.floor(getWpCurrentClockSeconds(wp)) : 0;
        const finalWpSrc = wpIsAniSrcMode
          ? applyAniSrcDynamicParams(info.src, { startAt: startSec, subUrl: wpAniSrcSubUrl })
          : info.src;
        if (syncBarEl) syncBarEl.classList.remove('hidden');
        const wpAntiSandbox = isUnsandboxedSmartEmbed(info.src);
        const sbWp = wpIsAniSrcMode
          ? 'allow-scripts allow-same-origin allow-presentation allow-forms'
          : 'allow-scripts allow-same-origin allow-presentation';
        const wpFsAttrs = (((isIOSPhone && !is1337EmbedUrl(info.src)) || isAndroidBrowser) && wpIsAniSrcMode)
          ? 'allow="autoplay; encrypted-media"'
          : 'allowfullscreen allow="autoplay; encrypted-media; fullscreen"';
        const wpRefAttr = wpAntiSandbox ? 'referrerpolicy="origin"' : 'referrerpolicy="no-referrer"';
        const wpAdShieldOn = !state.userProfile || state.userProfile.iframeAdShield !== false;
        const wpApplySandbox = Boolean(!wpAntiSandbox || wpAdShieldOn);
        const wpSandboxPart = wpApplySandbox ? ` sandbox="${sbWp}"` : '';
        mount.innerHTML = `<iframe id="wp-iframe-el" src="${escapeHTML(finalWpSrc)}" title="Watch Party Player" ${wpFsAttrs} ${wpRefAttr}${wpSandboxPart}></iframe>`;
        startWpIframeClockTicker(groupId);
        updateWpIframeSyncUI(wp);
        syncMobileLandscapeCinema();
        return;
      }
      wpIsIframeMode = false;
      wpIsAniSrcMode = false;
      wpAniSrcBaseUrl = '';
      wpAniSrcSubUrl = '';
      if (syncBarEl) syncBarEl.classList.add('hidden');

      const wpSubUrl = sanitizeURL((ep && ep.subUrl) || wp.subUrl || '');
      const wpHasVtt = Boolean(wpSubUrl && /\.vtt(\?|#|$)/i.test(wpSubUrl));
      const wpTrackHtml = wpHasVtt ? `<track kind="subtitles" srclang="ar" label="العربية" src="${escapeHTML(wpSubUrl)}" default />` : '';
      const wpCtrlList = isAndroidBrowser ? 'nodownload nofullscreen' : 'nodownload';
      mount.innerHTML = `<video id="wp-video-el" controls playsinline webkit-playsinline preload="auto" controlsList="${wpCtrlList}"${wpHasVtt ? ' crossorigin="anonymous"' : ''}>${wpTrackHtml}</video>`;
      const vid = document.getElementById('wp-video-el');
      wpVideoEl = vid;
      vid.addEventListener('click', () => { if (wpCinemaFull) pulseWatchPartyCinemaBar(); });
      vid.addEventListener('touchstart', () => { if (wpCinemaFull) pulseWatchPartyCinemaBar(); }, { passive: true });
      syncMobileLandscapeCinema();

      const onReady = () => syncWatchPartyRemoteState(wp);
      const attachWpStream = (streamUrl) => {
        if (wpVideoEl !== vid) return;
        if (info.kind === 'hls') {
          if (vid.canPlayType('application/vnd.apple.mpegurl')) {
            vid.src = streamUrl;
            vid.addEventListener('loadedmetadata', onReady, { once: true });
          } else if (window.Hls && window.Hls.isSupported()) {
            wpHlsInstance = createTunedHlsInstance();
            wpHlsInstance.loadSource(streamUrl);
            wpHlsInstance.attachMedia(vid);
            wpHlsInstance.on(window.Hls.Events.MANIFEST_PARSED, onReady);
          } else {
            vid.src = streamUrl;
            vid.addEventListener('loadedmetadata', onReady, { once: true });
          }
        } else {
          vid.src = streamUrl;
          vid.addEventListener('loadedmetadata', onReady, { once: true });
        }
      };

      const wpAr = parseArchiveDownloadParts(info.src);
      if (wpAr && wpAr.id) {
        const cachedWp = archiveMirrorCache[wpAr.id];
        if (cachedWp && (Date.now() - cachedWp.ts) < 30 * 60 * 1000) {
          attachWpStream(buildArchiveCandidateUrlsFromMeta(info.src, cachedWp)[0]);
        } else {
          resolveArchiveMirrorMeta(wpAr.id, 1800).then((meta) => {
            attachWpStream(buildArchiveCandidateUrlsFromMeta(info.src, meta)[0]);
          });
        }
      } else {
        attachWpStream(info.src);
      }

      const broadcastSync = (playingState) => {
        if (wpSuppressLocalPush) return;
        const g = state.groups[groupId];
        if (!g || !g.watchParty || !g.watchParty.active) return;
        const me = getActiveUser();
        if (g.watchParty.hostOnly && (!me || g.watchParty.hostUid !== me.uid)) {
          syncWatchPartyRemoteState(g.watchParty);
          return;
        }
        const nextWp = Object.assign({}, g.watchParty, {
          isPlaying: playingState,
          currentTime: vid.currentTime || 0,
          updatedAt: Date.now()
        });
        pushWatchPartyState(groupId, nextWp);
      };

      vid.addEventListener('play', () => broadcastSync(true));
      vid.addEventListener('pause', () => broadcastSync(false));
      vid.addEventListener('seeked', () => broadcastSync(!vid.paused));
    }

    function updateWpIframeSyncUI(wp) {
      if (!wp || !wp.active) return;
      const isAr = state.lang === 'ar';
      const now = Date.now();
      const clockEl = document.getElementById('wp-iframe-clock-val');
      const stEl = document.getElementById('wp-iframe-clock-state');
      const togBtn = document.getElementById('wp-iframe-toggle-btn');
      const cdEl = document.getElementById('wp-countdown-badge');
      const curSec = getWpCurrentClockSeconds(wp);
      if (clockEl) clockEl.textContent = formatWpClock(curSec);
      if (togBtn) togBtn.textContent = wp.isPlaying ? '⏸' : '▶';
      const cdUntil = Number(wp.countdownUntil || 0);
      const diffMs = cdUntil - now;
      if (cdEl) {
        if (diffMs > 0) {
          const secsLeft = Math.ceil(diffMs / 1000);
          cdEl.classList.remove('hidden');
          cdEl.textContent = isAr ? `🚀 استعد للتشغيل معاً: ${secsLeft}...` : `🚀 Press Play together in ${secsLeft}...`;
        } else if (cdUntil > 0 && diffMs > -2400) {
          cdEl.classList.remove('hidden');
          cdEl.textContent = isAr ? '▶ اضغط تشغيل الآن! (بدأ التوقيت)' : '▶ Press Play NOW!';
        } else {
          cdEl.classList.add('hidden');
        }
      }
      if (stEl) {
        if (diffMs > 0) stEl.textContent = isAr ? '⏳ عدّ تنازلي...' : '⏳ Counting...';
        else stEl.textContent = wp.isPlaying ? (isAr ? '🟢 يعمل' : '🟢 Live') : (isAr ? '⏸ متوقف' : '⏸ Paused');
      }
    }

    function startWpIframeClockTicker(groupId) {
      stopWpIframeClockTicker();
      wpClockInterval = setInterval(() => {
        if (!wpIsIframeMode || !groupId) { stopWpIframeClockTicker(); return; }
        const g = state.groups[groupId];
        if (!g || !g.watchParty || !g.watchParty.active) { stopWpIframeClockTicker(); return; }
        updateWpIframeSyncUI(g.watchParty);
      }, 350);
    }

    async function wpStartIframeCountdown(groupId) {
      const g = state.groups[groupId];
      if (!g || !g.watchParty || !g.watchParty.active) return;
      const curSec = getWpCurrentClockSeconds(g.watchParty);
      const goAt = Date.now() + 3400;
      const nextWp = Object.assign({}, g.watchParty, {
        isPlaying: true,
        currentTime: curSec,
        countdownUntil: goAt,
        updatedAt: goAt
      });
      const ok = await pushWatchPartyState(groupId, nextWp);
      if (ok) updateWpIframeSyncUI(nextWp);
    }

    async function wpToggleIframeClock(groupId) {
      const g = state.groups[groupId];
      if (!g || !g.watchParty || !g.watchParty.active) return;
      const curSec = getWpCurrentClockSeconds(g.watchParty);
      const nextWp = Object.assign({}, g.watchParty, {
        isPlaying: !g.watchParty.isPlaying,
        currentTime: curSec,
        countdownUntil: 0,
        updatedAt: Date.now()
      });
      const ok = await pushWatchPartyState(groupId, nextWp);
      if (ok) updateWpIframeSyncUI(nextWp);
    }

    async function wpNudgeIframeClock(groupId, deltaSec) {
      const g = state.groups[groupId];
      if (!g || !g.watchParty || !g.watchParty.active) return;
      const curSec = Math.max(0, getWpCurrentClockSeconds(g.watchParty) + Number(deltaSec || 0));
      const nextWp = Object.assign({}, g.watchParty, {
        currentTime: curSec,
        countdownUntil: 0,
        updatedAt: Date.now()
      });
      const ok = await pushWatchPartyState(groupId, nextWp);
      if (ok) updateWpIframeSyncUI(nextWp);
    }

    async function wpResetIframeClock(groupId) {
      const g = state.groups[groupId];
      if (!g || !g.watchParty || !g.watchParty.active) return;
      const nextWp = Object.assign({}, g.watchParty, {
        isPlaying: false,
        currentTime: 0,
        countdownUntil: 0,
        updatedAt: Date.now()
      });
      const ok = await pushWatchPartyState(groupId, nextWp);
      if (ok) updateWpIframeSyncUI(nextWp);
    }

    async function retryMountWatchParty(groupId) {
      const g = state.groups && state.groups[groupId];
      if (!g || !g.watchParty || !g.watchParty.active) return;
      _wpMountRetryKey = '';
      if (g.watchParty.animeId) await loadAnimeEpisodesFromCloud(g.watchParty.animeId, true);
      await ensureAniSrcIndexLoaded();
      mountWatchPartyVideo(groupId, g.watchParty, true);
    }

    function syncWatchPartyRemoteState(wp) {
      if (!wp || !wp.active) return;
      if (wp.lastReaction && wp.lastReaction.id && wp.lastReaction.id !== wpLastShownReactionId && (Date.now() - Number(wp.lastReaction.ts || 0)) < 9000) {
        wpLastShownReactionId = wp.lastReaction.id;
        spawnFloatingWpReaction(wp.lastReaction.emoji, wp.lastReaction.sender || '');
      }
      const statusEl = document.getElementById('wp-sync-status');
      if (statusEl) {
        statusEl.textContent = state.lang === 'ar'
          ? `بواسطة ${wp.hostName || ''} • ${wp.hostOnly ? '🔒 تحكم المضيف فقط' : (wpIsIframeMode ? '🌐 تزامن ذكي' : '⚡ متزامن')}`
          : `Hosted by ${wp.hostName || ''} • ${wp.hostOnly ? '🔒 Host Control' : (wpIsIframeMode ? '🌐 Smart Sync' : '⚡ Synced')}`;
      }
      if (wpIsIframeMode) {
        updateWpIframeSyncUI(wp);
        return;
      }
      if (!wpVideoEl) return;
      const vid = wpVideoEl;
      const elapsed = wp.isPlaying ? Math.max(0, (Date.now() - Number(wp.updatedAt || Date.now())) / 1000) : 0;
      const targetTime = Math.max(0, Number(wp.currentTime || 0) + elapsed);
      wpSuppressLocalPush = true;
      try {
        if (isFinite(vid.duration) && Math.abs((vid.currentTime || 0) - targetTime) > 1.8) {
          vid.currentTime = Math.min(Math.max(0, vid.duration - 1), targetTime);
        }
        if (wp.isPlaying && vid.paused) vid.play().catch(() => {});
        else if (!wp.isPlaying && !vid.paused) vid.pause();
      } catch {}
      setTimeout(() => { wpSuppressLocalPush = false; }, 450);
    }

    function manualResyncWatchParty(groupId) {
      const g = state.groups[groupId];
      if (g && g.watchParty && g.watchParty.active) {
        syncWatchPartyRemoteState(g.watchParty);
        if (wpIsIframeMode) {
          const targetSec = Math.floor(getWpCurrentClockSeconds(g.watchParty));
          const tStr = formatWpClock(targetSec);
          const fr = document.getElementById('wp-iframe-el');
          if (wpIsAniSrcMode && wpAniSrcBaseUrl && fr) {
            const jumpedSrc = applyAniSrcDynamicParams(wpAniSrcBaseUrl, { startAt: targetSec, autoplay: true, subUrl: wpAniSrcSubUrl });
            fr.src = jumpedSrc;
            showToast(state.lang === 'ar' ? `⚡ تم القفز تلقائياً إلى ${tStr} في مشغّل AniSrc` : `⚡ Jumped to ${tStr} in AniSrc`);
          } else {
            showToast(state.lang === 'ar' ? `⏱️ قدّم المشغّل إلى ${tStr} لتتزامن مع المجموعة` : `⏱️ Seek player to ${tStr} to sync with group`);
          }
        } else {
          showToast(state.lang === 'ar' ? '🔄 تمت مزامنة التوقيت مع المجموعة' : '🔄 Synced with group');
        }
      }
    }

    // -----------------------------------------------------------------------
    // 23. OFFLINE CHAPTERS VAULT, ACHIEVEMENT BADGES & DAILY GUESS CHALLENGE
    // -----------------------------------------------------------------------
    const OFFLINE_MEDIA_CACHE_NAME = 'sayro-offline-pages-v1';
    const offlineBatchState = { active: false, mangaId: '', done: 0, total: 0, currentNum: '', aborted: false };

    function renderOfflineProgressBannerHTML(mangaId) {
      if (!offlineBatchState.active || (mangaId && offlineBatchState.mangaId !== mangaId)) return '';
      const isAr = state.lang === 'ar';
      const tot = Math.max(1, Number(offlineBatchState.total) || 1);
      const done = Math.min(tot, Number(offlineBatchState.done) || 0);
      const pct = Math.round((done / tot) * 100);
      const r = 18;
      const circ = 2 * Math.PI * r;
      const offset = (circ * (1 - pct / 100)).toFixed(2);
      return `
        <div class="obsidian-capsule rounded-2xl p-3 border-emerald-500/35 flex items-center justify-between gap-3 animate-modal-in">
          <div class="flex items-center gap-3 min-w-0">
            <div class="relative w-12 h-12 shrink-0 flex items-center justify-center">
              <svg class="w-12 h-12 -rotate-90" viewBox="0 0 44 44">
                <circle cx="22" cy="22" r="${r}" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="3.5" />
                <circle id="off-ring-circle" cx="22" cy="22" r="${r}" fill="none" stroke="#10b981" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${offset}" style="transition:stroke-dashoffset 0.28s ease" />
              </svg>
              <span id="off-ring-pct" class="absolute text-[10.5px] font-black text-emerald-300 font-latin">${pct}%</span>
            </div>
            <div class="min-w-0">
              <p class="text-xs font-extrabold text-white truncate">${isAr ? 'جاري تنزيل الفصول للقراءة أوفلاين' : 'Downloading chapters for offline'}</p>
              <p id="off-ring-sub" class="text-[11px] text-emerald-300 font-bold font-latin mt-0.5 truncate">${done} / ${tot}${offlineBatchState.currentNum ? (isAr ? ` • الفصل ${offlineBatchState.currentNum}` : ` • Ch. ${offlineBatchState.currentNum}`) : ''}</p>
            </div>
          </div>
          <button type="button" onclick="cancelOfflineBatchDownload()" class="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-[11px] font-extrabold shrink-0 active:scale-95 transition">${isAr ? 'إيقاف ⏹' : 'Stop ⏹'}</button>
        </div>`;
    }

    function updateOfflineProgressBannerDOM() {
      const slot = document.getElementById('detail-offline-progress-slot');
      if (!slot) return;
      if (!offlineBatchState.active || currentDetailId !== offlineBatchState.mangaId) {
        slot.innerHTML = '';
        return;
      }
      const circle = document.getElementById('off-ring-circle');
      const pctEl = document.getElementById('off-ring-pct');
      const subEl = document.getElementById('off-ring-sub');
      if (!circle || !pctEl || !subEl) {
        slot.innerHTML = renderOfflineProgressBannerHTML(currentDetailId);
        return;
      }
      const isAr = state.lang === 'ar';
      const tot = Math.max(1, Number(offlineBatchState.total) || 1);
      const done = Math.min(tot, Number(offlineBatchState.done) || 0);
      const pct = Math.round((done / tot) * 100);
      const circ = 2 * Math.PI * 18;
      circle.setAttribute('stroke-dashoffset', (circ * (1 - pct / 100)).toFixed(2));
      pctEl.textContent = `${pct}%`;
      subEl.textContent = `${done} / ${tot}${offlineBatchState.currentNum ? (isAr ? ` • الفصل ${offlineBatchState.currentNum}` : ` • Ch. ${offlineBatchState.currentNum}`) : ''}`;
    }

    function markChapterRowOfflineInPlace(chapterId, isSaved, isBusy = false) {
      const selId = CSS.escape(String(chapterId || ''));
      const btn = document.querySelector(`[data-off-btn="${selId}"]`);
      const row = document.querySelector(`[data-off-row="${selId}"]`);
      if (btn) {
        if (isBusy) {
          btn.innerHTML = '<span class="w-4 h-4 rounded-full border-2 border-emerald-400/30 border-t-emerald-400 animate-spin block"></span>';
          btn.className = 'w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 bg-emerald-500/15 border border-emerald-400/40';
        } else if (isSaved) {
          btn.textContent = '✓';
          btn.className = 'w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 active:scale-90 transition bg-emerald-500/20 text-emerald-300 border border-emerald-500/35';
        } else {
          btn.textContent = '⬇️';
          btn.className = 'w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 active:scale-90 transition bg-white/[0.05] hover:bg-white/15 text-zinc-400 hover:text-white';
        }
      }
      if (row && !row.classList.contains('accent-border')) {
        if (isSaved) {
          row.classList.remove('bg-[#0e1017]', 'border-white/[0.07]');
          row.classList.add('bg-[#12151f]', 'border-emerald-500/30');
        } else {
          row.classList.remove('bg-[#12151f]', 'border-emerald-500/30');
          row.classList.add('bg-[#0e1017]', 'border-white/[0.07]');
        }
      }
    }

    function cancelOfflineBatchDownload() {
      if (!offlineBatchState.active) return;
      offlineBatchState.aborted = true;
      showToast(state.lang === 'ar' ? '⏹️ جاري إيقاف التنزيل مع حفظ الفصول المكتملة...' : '⏹️ Stopping download — completed chapters remain saved...');
    }

    async function cacheOfflineMediaUrls(urls) {
      if (typeof caches === 'undefined' || !Array.isArray(urls) || !urls.length) {
        return { cached: 0, total: 0, estBytes: 0 };
      }
      const httpUrls = Array.from(new Set(urls.map(u => String(u || '').trim()).filter(u => /^https?:\/\//i.test(u))));
      if (!httpUrls.length) return { cached: 0, total: 0, estBytes: 0 };
      let cache = null;
      try { cache = await caches.open(OFFLINE_MEDIA_CACHE_NAME); } catch { return { cached: 0, total: httpUrls.length, estBytes: 0 }; }
      let cached = 0;
      let estBytes = 0;
      let idx = 0;
      const worker = async () => {
        while (idx < httpUrls.length) {
          const u = httpUrls[idx++];
          try {
            const existing = await cache.match(u);
            if (existing) { cached++; estBytes += 260000; continue; }
            const req = new Request(u, { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer' });
            const res = await fetch(req);
            if (res && (res.ok || res.type === 'opaque')) {
              await cache.put(u, res.clone());
              cached++;
              const cl = Number(res.headers && res.headers.get('content-length')) || 260000;
              estBytes += cl;
            }
          } catch {}
        }
      };
      const workers = [];
      for (let w = 0; w < Math.min(4, httpUrls.length); w++) workers.push(worker());
      await Promise.all(workers);
      return { cached, total: httpUrls.length, estBytes };
    }

    async function toggleChapterOffline(mangaId, chapterId, silent = false) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لحفظ الفصول للقراءة بدون إنترنت.', 'Sign in with a verified account to save chapters offline.')) return false;
      const isAr = state.lang === 'ar';
      if (!state.offlineChapters) state.offlineChapters = {};
      if (state.offlineChapters[chapterId]) {
        if (!silent) removeOfflineChapter(chapterId);
        return true;
      }
      if (isSubscriptionPaywallActive() && !isPlusSubscriber() && Object.keys(state.offlineChapters).length >= 1) {
        if (!silent) openSayroPlusModal('offline_limit');
        return false;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        if (!silent) showToast(isAr ? 'تحتاج اتصال إنترنت لتنزيل صور الفصل أول مرة للحفظ أوفلاين' : 'Internet connection is needed to download chapter images offline', 'danger');
        return false;
      }
      const chapters = await idbGetChaptersByManga(mangaId);
      let ch = chapters.find(c => c.id === chapterId);
      if (!ch) { if (!silent) showToast(isAr ? 'تعذر العثور على الفصل' : 'Chapter not found', 'danger'); return false; }
      try {
        markChapterRowOfflineInPlace(chapterId, false, true);
        if (!silent) showToast(isAr ? `⬇️ جاري تنزيل صور الفصل ${ch.number} للحفظ أوفلاين...` : `⬇️ Downloading Chapter ${ch.number} images for offline...`, undefined, 2600);
        if (ch.chunked && (!ch.pages || !ch.pages.length)) {
          const loaded = await fetchCloudChapterPages(ch.id);
          if (!loaded.length) {
            markChapterRowOfflineInPlace(chapterId, false, false);
            if (!silent) showToast(isAr ? 'تعذر تنزيل صفحات الفصل — تحقق من الاتصال' : 'Failed to download pages', 'danger');
            return false;
          }
          ch = Object.assign({}, ch, { pages: loaded, offlineCached: true });
          await idbPut('chapters', ch);
        } else if (ch.pages && ch.pages.length) {
          ch = Object.assign({}, ch, { offlineCached: true });
          await idbPut('chapters', ch);
        } else {
          markChapterRowOfflineInPlace(chapterId, false, false);
          if (!silent) showToast(isAr ? 'لا توجد صفحات في هذا الفصل' : 'Chapter has no pages', 'danger');
          return false;
        }
        const work = getAllManga().find(w => w.id === mangaId);
        const mediaToCache = (ch.pages || []).slice();
        if (work && work.coverUrl) mediaToCache.push(work.coverUrl);
        const cacheRes = await cacheOfflineMediaUrls(mediaToCache);
        const inlineDataBytes = (ch.pages || []).reduce((acc, p) => acc + (String(p || '').startsWith('data:') ? String(p).length : 0), 0);
        const totalEstBytes = inlineDataBytes + cacheRes.estBytes;
        const pageHttpCount = (ch.pages || []).filter(p => /^https?:\/\//i.test(String(p || ''))).length;
        state.offlineChapters[chapterId] = {
          mangaId,
          chapterId,
          number: ch.number,
          title: ch.title || '',
          lang: ch.lang || 'ar',
          pagesCount: (ch.pages || []).length,
          imagesCached: pageHttpCount === 0 || cacheRes.cached > 0,
          sizeKB: Math.max(48, Math.round(totalEstBytes / 1024)),
          savedAt: Date.now()
        };
        markChapterRowOfflineInPlace(chapterId, true, false);
        if (silent) {
          scheduleSaveState(900);
        } else {
          saveState();
          updateOfflineModeUI();
          if (currentView === 'library') renderLibraryView();
          showToast(isAr
            ? `✓ تم تنزيل وحفظ الفصل ${ch.number} (${ch.pages.length} صفحة) للقراءة بدون إنترنت ✈️`
            : `✓ Chapter ${ch.number} (${ch.pages.length} pages) downloaded for offline ✈️`);
        }
        return true;
      } catch {
        markChapterRowOfflineInPlace(chapterId, false, false);
        if (!silent) showToast(isAr ? 'تعذر الحفظ — تأكد من توفر مساحة كافية' : 'Failed to save offline', 'danger');
        return false;
      }
    }

    async function saveAllChaptersOffline(mangaId, langTab) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لحفظ الفصول للقراءة بدون إنترنت.', 'Sign in with a verified account to save chapters offline.')) return;
      if (isSubscriptionPaywallActive() && !isPlusSubscriber()) { openSayroPlusModal('offline_limit'); return; }
      const isAr = state.lang === 'ar';
      if (offlineBatchState.active) {
        updateOfflineProgressBannerDOM();
        showToast(isAr ? '⏳ يوجد تنزيل أوفلاين قيد التقدم حالياً — يمكنك متابعة النسبة أو إيقافه من الشريط أعلاه' : '⏳ An offline download is already running — check the progress bar above');
        return;
      }
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        showToast(isAr ? 'تحتاج اتصال إنترنت لتنزيل الفصول أوفلاين' : 'Internet needed to download chapters offline', 'danger');
        return;
      }
      const chapters = (await idbGetChaptersByManga(mangaId)).filter(c => (c.lang || 'ar') === langTab);
      if (!chapters.length) return;
      const toSave = chapters.filter(ch => !(state.offlineChapters && state.offlineChapters[ch.id]));
      if (!toSave.length) {
        showToast(isAr ? 'جميع هذه الفصول محفوظة أوفلاين بالفعل ✓' : 'All chapters are already saved offline ✓');
        return;
      }
      Object.assign(offlineBatchState, { active: true, mangaId, done: 0, total: toSave.length, currentNum: String(toSave[0].number || ''), aborted: false });
      updateOfflineProgressBannerDOM();
      let savedCount = 0;
      try {
        for (const ch of toSave) {
          if (offlineBatchState.aborted) break;
          offlineBatchState.currentNum = String(ch.number || '');
          updateOfflineProgressBannerDOM();
          const ok = await toggleChapterOffline(mangaId, ch.id, true);
          if (ok) savedCount++;
          offlineBatchState.done += 1;
          updateOfflineProgressBannerDOM();
        }
      } finally {
        const wasAborted = offlineBatchState.aborted;
        Object.assign(offlineBatchState, { active: false, mangaId: '', done: 0, total: 0, currentNum: '', aborted: false });
        saveState();
        updateOfflineModeUI();
        updateOfflineProgressBannerDOM();
        if (currentView === 'library') renderLibraryView();
        showToast(wasAborted
          ? (isAr ? `⏹️ تم الإيقاف — حُفظ ${savedCount} فصل للقراءة أوفلاين ✈️` : `⏹️ Stopped — ${savedCount} chapters saved offline ✈️`)
          : (isAr ? `✓ اكتمل تنزيل ${savedCount} فصل للقراءة بدون إنترنت ✈️` : `✓ Downloaded ${savedCount} chapters for offline reading ✈️`));
      }
    }

    async function removeOfflineChapter(chapterId) {
      const entry = state.offlineChapters && state.offlineChapters[chapterId];
      if (!entry) return;
      let urlsToDel = [];
      try {
        const chs = await idbGetChaptersByManga(entry.mangaId);
        const found = chs.find(c => c.id === chapterId);
        if (found && Array.isArray(found.pages)) {
          urlsToDel = found.pages.filter(u => /^https?:\/\//i.test(String(u || '')));
        }
      } catch {}
      delete state.offlineChapters[chapterId];
      saveState();
      updateOfflineModeUI();
      markChapterRowOfflineInPlace(chapterId, false, false);
      if (typeof caches !== 'undefined' && urlsToDel.length) {
        try {
          const cache = await caches.open(OFFLINE_MEDIA_CACHE_NAME);
          await Promise.all(urlsToDel.map(u => cache.delete(u).catch(() => {})));
        } catch {}
      }
      if (currentView === 'library') renderLibraryView();
      showToast(state.lang === 'ar' ? 'تمت إزالة الفصل من الحفظ أوفلاين' : 'Removed from offline vault');
    }

    async function clearAllOfflineChapters() {
      state.offlineChapters = {};
      pendingOfflineClearAll = false;
      pendingOfflineDelMangaId = '';
      saveState();
      updateOfflineModeUI();
      if (typeof caches !== 'undefined') {
        try { await caches.delete(OFFLINE_MEDIA_CACHE_NAME); } catch {}
      }
      if (currentView === 'library') renderLibraryView();
      showToast(state.lang === 'ar' ? 'تم تفريغ المحفوظات أوفلاين' : 'Offline vault cleared');
    }
    const expandedOfflineMangaIds = {};
    let pendingOfflineDelMangaId = '';
    let pendingOfflineClearAll = false;

    function toggleOfflineMangaExpand(mangaId) {
      if (!mangaId) return;
      expandedOfflineMangaIds[mangaId] = !expandedOfflineMangaIds[mangaId];
      renderLibraryView();
    }

    function setOfflineClearAllConfirm(flag) {
      pendingOfflineClearAll = Boolean(flag);
      renderLibraryView();
    }

    function requestRemoveOfflineManga(mangaId) {
      pendingOfflineDelMangaId = mangaId || '';
      renderLibraryView();
    }

    function cancelRemoveOfflineManga() {
      pendingOfflineDelMangaId = '';
      renderLibraryView();
    }

    async function removeOfflineManga(mangaId) {
      if (!mangaId || !state.offlineChapters) return;
      const toRemove = Object.values(state.offlineChapters).filter(oc => oc && oc.mangaId === mangaId);
      if (!toRemove.length) return;
      const urlsToDel = [];
      try {
        const chs = await idbGetChaptersByManga(mangaId);
        const remSet = new Set(toRemove.map(x => x.chapterId));
        chs.forEach(c => {
          if (c && remSet.has(c.id) && Array.isArray(c.pages)) {
            c.pages.forEach(u => { if (/^https?:\/\//i.test(String(u || ''))) urlsToDel.push(u); });
          }
        });
      } catch {}
      toRemove.forEach(oc => {
        delete state.offlineChapters[oc.chapterId];
        markChapterRowOfflineInPlace(oc.chapterId, false, false);
      });
      pendingOfflineDelMangaId = '';
      delete expandedOfflineMangaIds[mangaId];
      saveState();
      updateOfflineModeUI();
      if (typeof caches !== 'undefined' && urlsToDel.length) {
        try {
          const cache = await caches.open(OFFLINE_MEDIA_CACHE_NAME);
          await Promise.all(urlsToDel.map(u => cache.delete(u).catch(() => {})));
        } catch {}
      }
      if (currentView === 'library') renderLibraryView();
      showToast(state.lang === 'ar'
        ? `🗑️ تم حذف ${toRemove.length} فصل محفوظ لهذا العمل وتفريغ مساحته`
        : `🗑️ Deleted ${toRemove.length} offline chapters and freed storage`);
    }


    // ---- PROFILE BADGES & ACHIEVEMENTS ENGINE ----