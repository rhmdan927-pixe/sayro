
    const OWNER_LOCK_KEY = 'sayro_owner_lock_v2';
    function loadOwnerLock() {
      try {
        const d = JSON.parse(localStorage.getItem(OWNER_LOCK_KEY) || '{}');
        ownerFailed = Number(d.failed) || 0;
        ownerLockUntil = Number(d.until) || 0;
      } catch {}
    }
    function saveOwnerLock() {
      try { localStorage.setItem(OWNER_LOCK_KEY, JSON.stringify({ failed: ownerFailed, until: ownerLockUntil })); } catch {}
    }
    loadOwnerLock();

    function handleBrandTap() {
      brandTapCount++; clearTimeout(brandTapTimer);
      if (brandTapCount >= 5) {
        brandTapCount = 0;
        if (!isCloudOwner()) {
          showToast(state.lang === 'ar' ? 'لوحة المالك تتطلب تسجيل الدخول بحساب المالك الموثّق أولاً' : 'Owner Panel requires verified owner sign-in first', 'danger');
          switchView('profile');
          setProfileTab('account');
          return;
        }
        openOwnerModal();
        return;
      }
      brandTapTimer = setTimeout(() => { brandTapCount = 0; }, 2000);
      if (currentView !== 'home') switchView('home');
    }
    function openOwnerModal() {
      if (!isCloudOwner()) {
        ownerUnlocked = false;
        updateOwnerQuickBadge();
        const isUnverifiedOwner = Boolean(fb.user && fb.user.email && fb.user.email.toLowerCase() === OWNER_EMAIL.toLowerCase() && !fb.user.emailVerified);
        showToast(isUnverifiedOwner
          ? (state.lang === 'ar' ? 'أكّد بريد المالك أولاً من «حسابي ← الحساب والمزامنة» ثم اضغط تحقّق الآن' : 'Verify owner email first in Account tab, then tap Check Now')
          : (state.lang === 'ar' ? 'سجّل الدخول بحساب المالك الموثّق أولاً' : 'Sign in with verified owner account first'), 'danger');
        switchView('profile');
        setProfileTab('account');
        return;
      }
      if (!state.ownerPinHash) ownerUnlocked = false;
      document.getElementById('owner-modal').classList.remove('hidden');
      lockBodyScroll();
      renderOwnerModal();
    }
    function stopBatchPreviewPlayer() {
      ownerBatchPreviewIdx = -1;
      killMediaContainer('ob-live-preview-stage');
    }
    function closeOwnerModal() {
      stopArchivePreviewVideo();
      stopBatchPreviewPlayer();
      cancelOwnerArchiveSearch();
      document.getElementById('owner-modal').classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }
    function setOwnerTab(tab) {
      if (!requireOwnerAccess()) return;
      stopArchivePreviewVideo();
      stopBatchPreviewPlayer();
      ownerTab = tab;
      ownerEditingWorkId = null;
      if (tab === 'analytics') loadOwnerAnalyticsData(false);
      if (tab === 'subscriptions') loadOwnerSubscriptionsAdmin(false);
      if (tab === 'chapters') {
        loadAllChaptersForOwner(false).then(() => {
          if (ownerTab === 'chapters' && !document.getElementById('owner-modal')?.classList.contains('hidden')) renderOwnerModal();
        });
      }
      renderOwnerModal();
    }

    function ownerQuickEditWork(mangaId) {
      if (!isCloudOwner()) return;
      closeDetailModal();
      ownerTab = 'works';
      ownerEditingWorkId = mangaId;
      openOwnerModal();
    }
    function openOwnerAnimeEpisodes(animeId) {
      if (!isCloudOwner()) return;
      if (animeId) ownerSelectedAnimeId = animeId;
      ownerTab = 'anime_eps';
      ownerAnimeEditEp = null;
      openOwnerModal();
      if (ownerSelectedAnimeId) {
        loadAnimeEpisodesFromCloud(ownerSelectedAnimeId, true).then(() => {
          if (!document.getElementById('owner-modal')?.classList.contains('hidden')) renderOwnerModal();
        });
      }
    }
    function ownerCancelAnimeEpEdit() {
      ownerAnimeEditEp = null;
      renderOwnerModal();
    }

    async function verifyOwnerPin(e) {
      e.preventDefault();
      if (!isCloudOwner()) {
        ownerUnlocked = false;
        showToast(state.lang === 'ar' ? 'وصول غير مصرح — سجّل بحساب المالك أولاً' : 'Unauthorized — sign in as owner first', 'danger');
        closeOwnerModal();
        return;
      }
      loadOwnerLock();
      if (Date.now() < ownerLockUntil) { renderOwnerModal(); return; }
      const val = (document.getElementById('owner-pin-input')?.value || '').trim();
      if (!state.ownerPinHash) { renderOwnerModal(); return; }
      const hasSubtle = Boolean(window.crypto && window.crypto.subtle && window.TextEncoder);
      let valid = false;
      if (state.ownerPinSalt && state.ownerPinHash.startsWith('pbkdf2$')) {
        const h = await hashPin(val, state.ownerPinSalt);
        valid = hasSubtle ? safeTimingEqual(h, state.ownerPinHash) : safeTimingEqual(fallbackHashHex(state.ownerPinSalt + ':' + val), state.ownerPinFallback);
      } else {
        const legacy = await hashPinLegacySHA256(val);
        valid = hasSubtle ? safeTimingEqual(legacy, state.ownerPinHash) : safeTimingEqual(fallbackHashHex(val), state.ownerPinFallback);
        if (valid) {
          // Transparently upgrade legacy SHA-256 hash to salted PBKDF2
          const newSalt = generatePinSaltHex();
          state.ownerPinSalt = newSalt;
          state.ownerPinHash = await hashPin(val, newSalt);
          state.ownerPinFallback = fallbackHashHex(newSalt + ':' + val);
          saveState();
        }
      }
      if (valid) {
        ownerUnlocked = true;
        ownerLastActivityAt = Date.now();
        ownerFailed = 0;
        ownerLockUntil = 0;
        saveOwnerLock();
        updateOwnerQuickBadge();
        if (pendingBridgeImport) { applyPendingBridgeToOwner(); }
        else if (pendingMangaBridge) { ownerTab = 'chapters'; renderOwnerModal(); }
        else { renderOwnerModal(); }
      } else {
        ownerFailed++;
        if (ownerFailed >= 5) {
          const lockMs = ownerFailed >= 10 ? 300000 : 60000;
          ownerLockUntil = Date.now() + lockMs;
        }
        saveOwnerLock();
        showToast(t('pinWrong'), 'danger');
        renderOwnerModal();
      }
    }

    function ownerSetWorksQuery(q) { ownerWorksQuery = q; renderOwnerModal(); }
    function ownerSetWorksFilter(f) { ownerWorksFilter = f; renderOwnerModal(); }
    function ownerStartEditWork(id) { ownerEditingWorkId = (ownerEditingWorkId === id ? null : id); renderOwnerModal(); }

    function ownerQuickChangeStatus(mangaId, newStatus) {
      if (!state.catalogOverrides) state.catalogOverrides = {};
      state.catalogOverrides[mangaId] = Object.assign({}, state.catalogOverrides[mangaId] || {}, { status: newStatus });
      saveState(); scheduleOwnerCatalogSync();
      renderCurrentView();
      if (currentDetailId === mangaId && !document.getElementById('detail-modal').classList.contains('hidden')) {
        const m = getAllManga().find(x => x.id === mangaId);
        if (m) renderDetailModal(m);
      }
      showToast(`${state.lang === 'ar' ? 'تم تحديث الحالة إلى:' : 'Status updated:'} ${statusLabel(newStatus)}`);
    }

    function ownerToggleHideWork(mangaId) {
      if (!state.catalogOverrides) state.catalogOverrides = {};
      const cur = state.catalogOverrides[mangaId] || {};
      const nextHidden = !cur.hidden;
      state.catalogOverrides[mangaId] = Object.assign({}, cur, { hidden: nextHidden });
      saveState(); scheduleOwnerCatalogSync();
      renderOwnerModal();
      renderCurrentView();
      showToast(nextHidden ? (state.lang === 'ar' ? 'تم إخفاء العمل من الموقع' : 'Work hidden') : (state.lang === 'ar' ? 'تم إظهار العمل مجدداً' : 'Work visible'));
    }

    async function ownerDeleteWork(mangaId) {
      const isCustom = customWorks.some(w => w.id === mangaId);
      if (isCustom) {
        customWorks = customWorks.filter(w => w.id !== mangaId);
        try { await idbDelete('customWorks', mangaId); } catch {}
      } else {
        if (!Array.isArray(state.deletedWorkIds)) state.deletedWorkIds = [];
        if (!state.deletedWorkIds.includes(mangaId)) state.deletedWorkIds.push(mangaId);
      }
      if (state.heroConfig && Array.isArray(state.heroConfig.workIds)) {
        state.heroConfig.workIds = state.heroConfig.workIds.filter(x => x !== mangaId);
      }
      saveState(); scheduleOwnerCatalogSync();
      if (ownerEditingWorkId === mangaId) ownerEditingWorkId = null;
      renderOwnerModal();
      renderCurrentView();
      showToast(state.lang === 'ar' ? 'تم حذف العمل بالكامل' : 'Work deleted');
    }

    function ownerRestoreWork(mangaId) {
      state.deletedWorkIds = (state.deletedWorkIds || []).filter(id => id !== mangaId);
      saveState(); scheduleOwnerCatalogSync(); renderOwnerModal(); renderCurrentView();
      showToast(state.lang === 'ar' ? 'تم استعادة العمل' : 'Work restored');
    }

    function ownerRestoreAllDeleted() {
      state.deletedWorkIds = [];
      saveState(); scheduleOwnerCatalogSync(); renderOwnerModal(); renderCurrentView();
      showToast(state.lang === 'ar' ? 'تمت استعادة جميع الأعمال المحذوفة' : 'All deleted works restored');
    }

    function ownerSaveWorkEdit(e, mangaId) {
      e.preventDefault();
      const checkedGenres = Array.from(document.querySelectorAll('#owner-edit-genres input:checked')).map(el => el.value);
      const ov = Object.assign({}, (state.catalogOverrides && state.catalogOverrides[mangaId]) || {}, {
        title: { ar: document.getElementById('oe-title-ar').value.trim(), en: document.getElementById('oe-title-en').value.trim() },
        author: { ar: document.getElementById('oe-author-ar').value.trim(), en: document.getElementById('oe-author-en').value.trim() },
        status: document.getElementById('oe-status').value,
        format: document.getElementById('oe-format').value,
        year: Number(document.getElementById('oe-year').value) || 2024,
        malScore: Number(document.getElementById('oe-score').value) || 8.5,
        coverUrl: sanitizeURL(document.getElementById('oe-cover').value),
        bannerUrl: sanitizeURL(document.getElementById('oe-banner').value),
        synopsis: { ar: document.getElementById('oe-syn-ar').value.trim(), en: document.getElementById('oe-syn-en').value.trim() },
        prevSeasonId: document.getElementById('oe-prev-season')?.value || '',
        nextSeasonId: document.getElementById('oe-next-season')?.value || '',
        seasonLabel: { ar: (document.getElementById('oe-season-lbl')?.value || '').trim(), en: (document.getElementById('oe-season-lbl')?.value || '').trim() },
        genres: checkedGenres.length ? checkedGenres : ['action']
      });
      if (!state.catalogOverrides) state.catalogOverrides = {};
      state.catalogOverrides[mangaId] = ov;
      saveState(); scheduleOwnerCatalogSync();
      ownerEditingWorkId = null;
      renderOwnerModal(); renderCurrentView();
      showToast(state.lang === 'ar' ? 'تم حفظ تعديلات العمل بنجاح' : 'Work changes saved');
    }

    function ownerToggleHeroVisible() {
      if (!state.heroConfig) state.heroConfig = structuredClone(defaultState.heroConfig);
      state.heroConfig.visible = state.heroConfig.visible === false ? true : false;
      saveState(); scheduleOwnerCatalogSync(); renderOwnerModal(); renderCurrentView();
    }
    function ownerAddHeroWork() {
      const id = document.getElementById('owner-hero-add-sel')?.value;
      if (!id) return;
      if (!state.heroConfig) state.heroConfig = structuredClone(defaultState.heroConfig);
      if (!state.heroConfig.workIds.includes(id)) state.heroConfig.workIds.push(id);
      saveState(); scheduleOwnerCatalogSync(); renderOwnerModal(); renderCurrentView();
    }
    function ownerRemoveHeroWork(id) {
      if (!state.heroConfig) return;
      state.heroConfig.workIds = (state.heroConfig.workIds || []).filter(x => x !== id);
      saveState(); scheduleOwnerCatalogSync(); renderOwnerModal(); renderCurrentView();
    }
    function ownerToggleSmartBecause() {
      state.showSmartBecauseShelf = state.showSmartBecauseShelf === false ? true : false;
      saveState(); scheduleOwnerCatalogSync(); renderOwnerModal(); renderCurrentView();
    }
    function ownerToggleShelfVisible(shelfId) {
      const sh = (state.homeShelves || []).find(s => s.id === shelfId);
      if (!sh) return;
      sh.visible = sh.visible === false ? true : false;
      saveState(); scheduleOwnerCatalogSync(); renderOwnerModal(); renderCurrentView();
    }
    function ownerMoveShelf(shelfId, dir) {
      const arr = state.homeShelves || [];
      const i = arr.findIndex(s => s.id === shelfId);
      if (i < 0) return;
      const myTarget = arr[i].target || 'home';
      const step = dir < 0 ? -1 : 1;
      let j = i + step;
      while (j >= 0 && j < arr.length && (arr[j].target || 'home') !== myTarget) {
        j += step;
      }
      if (j < 0 || j >= arr.length) return;
      const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
      saveState(); scheduleOwnerCatalogSync(); renderOwnerModal(); renderCurrentView();
    }
    function ownerSelectShelfToEdit(shelfId) {
      ownerEditingShelfId = (ownerEditingShelfId === shelfId ? null : shelfId);
      renderOwnerModal();
    }
    function ownerRenameShelf(shelfId) {
      const sh = (state.homeShelves || []).find(s => s.id === shelfId);
      if (!sh) return;
      const ar = document.getElementById('os-title-ar-' + shelfId)?.value.trim();
      const en = document.getElementById('os-title-en-' + shelfId)?.value.trim();
      if (ar) sh.title.ar = ar;
      if (en) sh.title.en = en;
      saveState(); scheduleOwnerCatalogSync(); renderOwnerModal(); renderCurrentView();
      showToast(state.lang === 'ar' ? 'تم تحديث اسم الصف' : 'Shelf renamed');
    }
    function ownerAddWorkToShelf(shelfId) {
      const sh = (state.homeShelves || []).find(s => s.id === shelfId);
      const workId = document.getElementById('os-add-work-' + shelfId)?.value;
      if (!sh || !workId) return;
      sh.excludedIds = (sh.excludedIds || []).filter(x => x !== workId);
      sh.pinnedIds = sh.pinnedIds || [];
      if (!sh.pinnedIds.includes(workId)) sh.pinnedIds.unshift(workId);
      saveState(); scheduleOwnerCatalogSync(); renderOwnerModal(); renderCurrentView();
    }
    function ownerRemoveWorkFromShelf(shelfId, workId) {
      const sh = (state.homeShelves || []).find(s => s.id === shelfId);
      if (!sh) return;
      sh.pinnedIds = (sh.pinnedIds || []).filter(x => x !== workId);
      sh.excludedIds = sh.excludedIds || [];
      if (sh.type !== 'custom' && !sh.excludedIds.includes(workId)) sh.excludedIds.push(workId);
      saveState(); scheduleOwnerCatalogSync(); renderOwnerModal(); renderCurrentView();
    }
    function ownerDeleteShelf(shelfId) {
      state.homeShelves = (state.homeShelves || []).filter(s => s.id !== shelfId);
      if (ownerEditingShelfId === shelfId) ownerEditingShelfId = null;
      saveState(); scheduleOwnerCatalogSync(); renderOwnerModal(); renderCurrentView();
    }
    let ownerShelvesTargetFilter = 'home';

    function ownerSetShelvesTargetFilter(tgt) {
      ownerShelvesTargetFilter = (tgt === 'anime') ? 'anime' : 'home';
      ownerEditingShelfId = null;
      renderOwnerModal();
    }

    function ownerCreateCustomShelf() {
      const ar = (document.getElementById('os-new-ar')?.value || '').trim();
      const en = (document.getElementById('os-new-en')?.value || '').trim();
      const target = document.getElementById('os-new-target')?.value === 'anime' ? 'anime' : 'home';
      if (!ar && !en) return;
      const id = 'shelf-custom-' + Date.now();
      state.homeShelves.unshift({ id, target, type: 'custom', title: { ar: ar || en, en: en || ar }, visible: true, pinnedIds: [], excludedIds: [] });
      ownerShelvesTargetFilter = target;
      ownerEditingShelfId = id;
      saveState(); scheduleOwnerCatalogSync(); renderOwnerModal(); renderCurrentView();
      showToast(state.lang === 'ar'
        ? `تم إنشاء الصف في ${target === 'anime' ? '🎬 خانة الأنمي' : '🏠 الصفحة الرئيسية'} — أضف الأعمال داخله الآن`
        : `Custom shelf created in ${target === 'anime' ? 'Anime Tab' : 'Home Page'}`);
    }

    function ownerToggleRecsSection() {
      state.showCommunityRecs = state.showCommunityRecs === false ? true : false;
      saveState(); scheduleOwnerCatalogSync(); renderOwnerModal(); renderCurrentView();
    }
    function ownerToggleRecHidden(recId) {
      const r = (state.recommendations || []).find(x => x.id === recId);
      if (!r) return;
      r.hidden = !r.hidden;
      saveState(); syncRecommendationCloud(r); renderOwnerModal(); renderCurrentView();
    }
    function ownerToggleRecPinned(recId) {
      const r = (state.recommendations || []).find(x => x.id === recId);
      if (!r) return;
      r.pinned = !r.pinned;
      saveState(); syncRecommendationCloud(r); renderOwnerModal(); renderCurrentView();
    }
    function ownerDeleteRec(recId) {
      state.recommendations = (state.recommendations || []).filter(x => x.id !== recId);
      saveState(); deleteRecommendationCloud(recId); renderOwnerModal(); renderCurrentView();
    }
    function ownerAddOfficialRec() {
      const srcId = document.getElementById('orec-src')?.value;
      const tgtId = document.getElementById('orec-tgt')?.value;
      const reason = (document.getElementById('orec-reason')?.value || '').trim();
      if (!srcId || !tgtId || srcId === tgtId || !reason) {
        showToast(state.lang === 'ar' ? 'اختر عملين مختلفين واكتب سبب الترشيح' : 'Choose two different works and a reason', 'danger');
        return;
      }
      state.recommendations.unshift({
        id: 'rec-owner-' + Date.now(), sourceId: srcId, targetId: tgtId,
        uid: (fb.user && fb.user.uid) ? fb.user.uid : '',
        author: state.lang === 'ar' ? 'ترشيح المالك 👑' : 'Owner Pick 👑',
        reason, baseVotes: 99, votedBy: [], votes: 99, pinned: true, hidden: false, ts: Date.now()
      });
      saveState(); syncRecommendationCloud(state.recommendations[0]); renderOwnerModal(); renderCurrentView();
      showToast(state.lang === 'ar' ? 'تمت إضافة الترشيح وتثبيته' : 'Recommendation added & pinned');
    }

    function saveOwnerGeminiSettings() {
      if (!requireOwnerAccess()) return;
      const m = document.getElementById('owner-gemini-model')?.value || 'gemini-2.5-flash-lite';
      const rawUrl = (document.getElementById('owner-gemini-proxy')?.value || '').trim();
      const pUrl = rawUrl ? sanitizeStrictHttpsUrl(rawUrl) : '';
      if (rawUrl && !pUrl) {
        showToast(state.lang === 'ar' ? '🛡️ رابط وسيط Worker يجب أن يبدأ بـ https:// ويكون نطاقاً عاماً صالحاً' : '🛡️ Worker URL must be a valid public https:// URL', 'danger');
        return;
      }
      const cfStreamEl = document.getElementById('owner-cf-stream-toggle');
      state.geminiModel = m;
      state.geminiProxyUrl = pUrl || 'https://sayro-translator.rhmdan927.workers.dev';
      if (cfStreamEl) state.cfStreamProxyEnabled = Boolean(cfStreamEl.checked);
      saveState();
      scheduleOwnerCatalogSync();
      showToast(state.lang === 'ar' ? '🛡️ تم حفظ إعدادات وسيط Cloudflare Worker ومزامنتها' : '🛡️ Cloudflare Worker settings saved & synced');
    }

    function ownerMoveAutoServer(idx, delta) {
      const order = normalizeAutoServerOrder(state.autoServerOrder).slice();
      const target = idx + delta;
      if (idx < 0 || idx >= order.length || target < 0 || target >= order.length) return;
      const [item] = order.splice(idx, 1);
      order.splice(target, 0, item);
      state.autoServerOrder = order;
      saveState();
      scheduleOwnerCatalogSync();
      renderOwnerModal();
      showToast(state.lang === 'ar'
        ? `✅ تم تحديث ترتيب السيرفرات — السيرفر التلقائي الأول الآن: ${order[0]}`
        : `✅ Server order updated — #1 default is now: ${order[0]}`);
    }

    function ownerResetAutoServerOrder() {
      state.autoServerOrder = DEFAULT_AUTO_SERVER_ORDER.slice();
      saveState();
      scheduleOwnerCatalogSync();
      renderOwnerModal();
      showToast(state.lang === 'ar'
        ? '↺ تم ضبط الترتيب الافتراضي: 1337embed ← Vidora ← AniSrc ← MegaPlay ← Videasy'
        : '↺ Reset order to: 1337embed → Vidora → AniSrc → MegaPlay → Videasy');
    }

    function saveOwnerAniSrcSettings() {
      const vdEl = document.getElementById('owner-vidora-enabled');
      const enEl = document.getElementById('owner-anisrc-enabled');
      const e13El = document.getElementById('owner-embed1337-enabled');
      const veEl = document.getElementById('owner-videasy-enabled');
      const mpEl = document.getElementById('owner-megaplay-enabled');
      const baseEl = document.getElementById('owner-anisrc-base');
      state.vidoraEnabled = vdEl ? Boolean(vdEl.checked) : true;
      state.anisrcEnabled = enEl ? Boolean(enEl.checked) : true;
      state.embed1337Enabled = e13El ? Boolean(e13El.checked) : true;
      state.videasyEnabled = veEl ? Boolean(veEl.checked) : true;
      state.megaplayEnabled = mpEl ? Boolean(mpEl.checked) : true;
      const cleanBase = sanitizeURL((baseEl ? baseEl.value : '').trim());
      state.anisrcBase = (cleanBase || 'https://anisrc.ru').replace(/\/+$/, '');
      saveState();
      scheduleOwnerCatalogSync();
      if (hasAnyAutoAnimeServerEnabled()) {
        ensureAniSrcIndexLoaded(true).then(() => {
          if (ownerUnlocked && !document.getElementById('owner-modal')?.classList.contains('hidden')) renderOwnerModal();
          renderCurrentView();
        });
      } else {
        renderCurrentView();
      }
      showToast(state.lang === 'ar' ? '⚡ تم حفظ إعدادات السيرفرات التلقائية ومزامنتها للجميع' : '⚡ Auto-servers settings saved & synced');
    }

    async function ownerRefreshAniSrcIndex() {
      const out = document.getElementById('owner-anisrc-status');
      if (out) out.textContent = state.lang === 'ar' ? 'جاري تحديث الفهرس...' : 'Refreshing index...';
      await ensureAniSrcIndexLoaded(true);
      const cnt = anisrcCache.subEps ? anisrcCache.subEps.size : 0;
      const dubCnt = anisrcCache.dubEps ? anisrcCache.dubEps.size : 0;
      if (out) {
        out.textContent = cnt
          ? (state.lang === 'ar' ? `✅ متصل: ${cnt.toLocaleString()} حلقة SUB • ${dubCnt.toLocaleString()} حلقة DUB` : `✅ Loaded: ${cnt.toLocaleString()} SUB • ${dubCnt.toLocaleString()} DUB`)
          : (state.lang === 'ar' ? '⚠️ تعذّر سحب فهرس التوفر من النطاق المحدد' : '⚠️ Failed to fetch availability index');
      }
      renderCurrentView();
    }

    // ---- SMART BULK CATALOG DISCOVERY, ARABIC TRANSLATION & PHONETIC ALIAS ENGINE ----
    const FAMOUS_AR_TITLES = {
      'naruto': 'ناروتو', 'naruto shippuden': 'ناروتو شيبودن', 'naruto shippuuden': 'ناروتو شيبودن',
      'bleach': 'بليتش', 'bleach thousand year blood war': 'بليتش: حرب الألف عام الدموية',
      'demon slayer': 'قاتل الشياطين', 'demon slayer kimetsu no yaiba': 'قاتل الشياطين', 'kimetsu no yaiba': 'قاتل الشياطين',
      'one punch man': 'رجل اللكمة الواحدة', 'my hero academia': 'أكاديميتي للأبطال', 'boku no hero academia': 'أكاديميتي للأبطال',
      'spy x family': 'عائلة الجاسوس', 'frieren beyond journeys end': 'فريرين: ما وراء نهاية الرحلة', 'sousou no frieren': 'فريرين: ما وراء نهاية الرحلة',
      'blue lock': 'القفل الأزرق', 'dr stone': 'دكتور ستون', 'code geass': 'كود غياس', 'code geass lelouch of the rebellion': 'كود غياس: لولوش المتمرد',
      'tokyo revengers': 'منتقمو طوكيو', 'dandadan': 'داندادان', 'sakamoto days': 'أيام ساكاموتو', 'black clover': 'البرسيم الأسود',
      'haikyu': 'هايكيو!!', 'haikyuu': 'هايكيو!!', 'mob psycho 100': 'موب سايكو 100', 'cowboy bebop': 'كاوبوي بيبوب',
      'neon genesis evangelion': 'إيفانجيليون', 'dragon ball': 'دراغون بول', 'dragon ball z': 'دراغون بول زد', 'dragon ball super': 'دراغون بول سوبر',
      'gintama': 'غينتاما', 'violet evergarden': 'فيوليت إيفرغاردن', 'your name': 'اسمك', 'kimi no na wa': 'اسمك',
      'spirited away': 'المخطوفة', 're zero starting life in another world': 'ري: زيرو — بدء الحياة في عالم آخر',
      'mushoku tensei jobless reincarnation': 'موشوكو تينسي: التناسخ العاطل', 'sword art online': 'فن السيف أونلاين',
      'overlord': 'أوفرلورد', 'the apothecary diaries': 'مذكرات الصيدلانية', 'kusuriya no hitorigoto': 'مذكرات الصيدلانية',
      'oshi no ko': 'أوشي نو كو', 'kaguya sama love is war': 'كاغويا-ساما: الحب حرب', 'horimiya': 'هوريميا',
      'fruits basket': 'سلة الفواكه', 'cyberpunk edgerunners': 'سايبربانك: إيدج رانرز', 'parasyte the maxim': 'الطفيلي',
      'erased': 'الممحو', 'boku dake ga inai machi': 'الممحو', 'the promised neverland': 'نيفرلاند الموعودة',
      'dororo': 'دورورو', 'hells paradise': 'جنة الجحيم', 'jigokuraku': 'جنة الجحيم', 'mashle magic and muscles': 'ماشل: السحر والعضلات',
      'kaiju no 8': 'كايجو رقم 8', 'wind breaker': 'كاسر الرياح', 'lookism': 'لوكيزم', 'nano machine': 'نانو ماشين',
      'the greatest estate developer': 'أعظم مطوّر عقارات', 'mercenary enrollment': 'تجنيد المرتزقة', 'teenage mercenary': 'تجنيد المرتزقة',
      'return of the mount hua sect': 'عودة طائفة جبل هوا', 'return of the blossoming blade': 'عودة طائفة جبل هوا',
      'pick me up': 'اخترني!', 'sss class suicide hunter': 'صياد الانتحار من الرتبة SSS', 'sss class revival hunter': 'صياد الإحياء من الرتبة SSS',
      'legend of the northern blade': 'أسطورة النصل الشمالي', 'gantz': 'غانتز', 'homunculus': 'هومونكولوس',
      'grand blue': 'غراند بلو', 'grand blue dreaming': 'غراند بلو', 'slam dunk': 'سلام دانك', 'hajime no ippo': 'هاجيمي نو إيبو',
      'jojos bizarre adventure': 'مغامرات جوجو العجيبة', 'steel ball run': 'مغامرات جوجو: ستيل بول رن',
      'kagurabachi': 'كاغوراباتشي', 'blue box': 'الصندوق الأزرق', 'gachiakuta': 'غاتشياكوتا', 'choujin x': 'تشوجين إكس',
      'fire force': 'قوة النار', 'soul eater': 'آكل الأرواح', 'fairy tail': 'فيري تيل', 'the seven deadly sins': 'الخطايا السبع المميتة',
      'classroom of the elite': 'فصل النخبة', 'bungo stray dogs': 'كلاب الأدب الضالة', 'noragami': 'نوراغامي',
      'assassination classroom': 'فصل الاغتيال', 'made in abyss': 'صُنع في الهاوية', 'banana fish': 'سمكة الموز',
      'odd taxi': 'أود تاكسي', 'samurai champloo': 'ساموراي تشامبلو', 'trigun': 'ترايغن', 'hellsing ultimate': 'هيلسينغ ألتيميت',
      'devilman crybaby': 'ديفلمان كرايبيبي', 'perfect blue': 'الأزرق المثالي', 'akira': 'أكيرا', 'ghost in the shell': 'الشبح في القوقعة',
      'your lie in april': 'كذبتك في أبريل', 'clannad': 'كلاناد', 'toradora': 'تورادورا', 'a silent voice': 'صوت صامت',
      'grave of the fireflies': 'قبر اليراعات', 'howls moving castle': 'قلعة هاول المتحركة', 'princess mononoke': 'الأميرة مونونوكي',
      'my neighbor totoro': 'جاري توتورو', '86 eighty six': '86: ستة وثمانون', 'bocchi the rock': 'بوتشي ذا روك',
      'dorohedoro': 'دوروهيدورو', 'blame': 'بليم!', 'uzumaki': 'أوزوماكي', 'tomie': 'تومي', 'the climber': 'المتسلّق',
      'holyland': 'هولي لاند', 'blue period': 'الفترة الزرقاء', 'witch hat atelier': 'مشغل قبعات الساحرات',
      'land of the lustrous': 'أرض الأحجار الكريمة', 'delicious in dungeon': 'طعام الزنزانة', 'dungeon meshi': 'طعام الزنزانة',
      'solanin': 'سولانين', 'nana': 'نانا', 'ashita no joe': 'جو الغد', 'yu yu hakusho': 'يو يو هاكوشو',
      'inuyasha': 'إينوياشا', 'detective conan': 'المحقق كونان', 'case closed': 'المحقق كونان',
      'one outs': 'ون أوتس', 'kaiji ultimate survivor': 'كايجي', 'liar game': 'لعبة الكاذبين',
      'alice in borderland': 'أليس في بوردرلاند', 'usogui': 'أوسوغوي', 'billy bat': 'بيلي بات',
      'golden kamuy': 'غولدن كاموي', 'd gray man': 'دي غراي مان', 'food wars': 'حروب الطعام',
      'kurokos basketball': 'كرة سلة كوروكو', 'ao ashi': 'آو آشي', 'initial d': 'إنيشال دي',
      'baki': 'باكي', 'kengan ashura': 'كينغان أشورا', 'record of ragnarok': 'سجل راغناروك',
      'moriarty the patriot': 'موريارتي الوطني', 'black butler': 'الخادم الأسود', 'seraph of the end': 'سيراف النهاية',
      'blue exorcist': 'طارد الأرواح الأزرق', 'yona of the dawn': 'فجر يونا', 'akatsuki no yona': 'فجر يونا',
      'skip and loafer': 'سكيب ولوفر', 'that time i got reincarnated as a slime': 'تناسخي بهيئة سلايم',
      'the rising of the shield hero': 'نهوض بطل الدرع', 'konosuba': 'كونوسوبا', 'no game no life': 'لا لعبة لا حياة',
      'angel beats': 'نبضات الملاك', 'fate zero': 'فيت زيرو', 'fate stay night': 'فيت ستاي نايت',
      'psycho pass': 'سايكو باس', 'paranoia agent': 'وكيل البارانويا', 'summertime rendering': 'صيف التوقيت المتكرر',
      'link click': 'لينك كليك', 'shiguang dailiren': 'لينك كليك', 'heavenly delusion': 'الوهم السماوي', 'tengoku daimakyou': 'الوهم السماوي',
      'pluto': 'بلوتو', 'orb on the movements of the earth': 'حول حركة الأرض', 'rezero': 'ري زيرو',
      'my dress up darling': 'ماي دريس أب دارلينغ', 'sono bisque doll wa koi wo suru': 'ماي دريس أب دارلينغ',
      'is it wrong to try to pick up girls in a dungeon': 'دانماتشي', 'dungeon ni deai wo motomeru no wa machigatteiru darou ka': 'دانماتشي', 'danmachi': 'دانماتشي',
      'mushishi': 'موشيشي', 'mushi shi': 'موشيشي',
      'umamusume': 'أوماموسومي', 'umamusume pretty derby': 'أوماموسومي: بريتي ديربي', 'umamusume cinderella gray': 'أوماموسومي: سيندريلا غراي',
      'the eminence in shadow': 'ذا إيميننس إن شادو', 'kage no jitsuryokusha ni naritakute': 'ذا إيميننس إن شادو',
      'shangri la frontier': 'شانغريلا فرونتير', 'goblin slayer': 'قاتل الغوبلن',
      'darling in the franxx': 'دارلينغ إن ذا فرانكس', 'rent a girlfriend': 'رينت أ غيرلفريند', 'kanojo okarishimasu': 'رينت أ غيرلفريند',
      'rascal does not dream of bunny girl senpai': 'باني غيرل سينباي', 'seishun buta yarou wa bunny girl senpai no yume wo minai': 'باني غيرل سينباي',
      'komi cant communicate': 'كومي لا تستطيع التواصل', 'komi san wa comyushou desu': 'كومي لا تستطيع التواصل',
      'the disastrous life of saiki k': 'حياة سايكي كيه الكارثية', 'saiki kusuo no psi nan': 'حياة سايكي كيه الكارثية', 'saiki k': 'حياة سايكي كيه الكارثية',
      'kill la kill': 'كيل لا كيل', 'gurren lagann': 'غورين لاغان', 'tengen toppa gurren lagann': 'غورين لاغان',
      'black lagoon': 'بلاك لاغون', 'baccano': 'باكانو!', 'durarara': 'دورارارا!!', 'darker than black': 'أحلك من السواد',
      'elfen lied': 'إلفن ليد', 'another': 'أناذر', 'future diary': 'مذكرات المستقبل', 'mirai nikki': 'مذكرات المستقبل',
      'higurashi when they cry': 'هيغوراشي', 'anohana': 'أنوهانا', 'anohana the flower we saw that day': 'أنوهانا: الزهرة التي رأيناها ذلك اليوم',
      'charlotte': 'تشارلوت', 'relife': 'ري:لايف', 'toriko': 'توريكو', 'magi the labyrinth of magic': 'ماغي: متاهة السحر',
      'magi the kingdom of magic': 'ماغي: مملكة السحر', 'rurouni kenshin': 'روروني كينشين', 'samurai x': 'روروني كينشين',
      'kimi ni todoke': 'كيمي ني تودوكي', 'from me to you': 'كيمي ني تودوكي', 'ouran high school host club': 'نادي مضيفي ثانوية أوران',
      'maid sama': 'رئيسة مجلس الطلبة نادلة', 'kaichou wa maid sama': 'رئيسة مجلس الطلبة نادلة',
      'hyouka': 'هيوكا', 'march comes in like a lion': 'مارس يأتي كالأسد', '3 gatsu no lion': 'مارس يأتي كالأسد',
      'bakemonogatari': 'باكيمونوغاتاري', 'monogatari series': 'سلسلة مونوغاتاري', 'kizumonogatari': 'كيزومونوغاتاري',
      'nisemonogatari': 'نيسيمونوغاتاري', 'owarimonogatari': 'أواريمونوغاتاري',
      'puella magi madoka magica': 'مادوكا ماجيكا', 'mahou shoujo madoka magica': 'مادوكا ماجيكا',
      'fate stay night unlimited blade works': 'فيت ستاي نايت: أنليميتد بليد ووركس', 'fate stay night heavens feel': 'فيت ستاي نايت: هيفنز فيل',
      'weathering with you': 'تغيير الطقس معك', 'tenki no ko': 'تغيير الطقس معك', 'suzume': 'سوزومي', 'suzume no tojimari': 'سوزومي',
      'i want to eat your pancreas': 'أريد أن آكل بنكرياسك', 'kimi no suizou wo tabetai': 'أريد أن آكل بنكرياسك',
      'the boy and the heron': 'الصبي ومالك الحزين', 'kimitachi wa dou ikiru ka': 'الصبي ومالك الحزين',
      'terror in resonance': 'إرهاب في طوكيو', 'zankyou no terror': 'إرهاب في طوكيو',
      'death parade': 'موكب الموت', 'noragami aragoto': 'نوراغامي — الموسم 2',
      'bungou stray dogs': 'كلاب الأدب الضالة', 'drifters': 'دريفترز', 'akudama drive': 'أكوداما درايف',
      'vivy fluorite eyes song': 'فيفي: أغنية عيون الفلوريت', 'to your eternity': 'إلى أبديتك', 'fumetsu no anata e': 'إلى أبديتك',
      'ranking of kings': 'تصنيف الملوك', 'ousama ranking': 'تصنيف الملوك', 'call of the night': 'نداء الليل', 'yofukashi no uta': 'نداء الليل',
      'lycoris recoil': 'ليكوريس ريكويل', 'my teen romantic comedy snafu': 'أوريغايرو', 'oregairu': 'أوريغايرو',
      'the dangers in my heart': 'الأخطار في قلبي', 'boku no kokoro no yabai yatsu': 'الأخطار في قلبي',
      'the angel next door spoils me rotten': 'الملاك المجاور يدللني', 'alya sometimes hides her feelings in russian': 'آليا تخفي مشاعرها بالروسية',
      'the quintessential quintuplets': 'التوائم الخمسة', 'gotoubun no hanayome': 'التوائم الخمسة',
      'a sign of affection': 'علامة مودة', 'yubisaki to renren': 'علامة مودة', 'my happy marriage': 'زواجي السعيد',
      'loving yamada at lv999': 'يامادا في المستوى 999', 'tomo chan is a girl': 'تومو-تشان فتاة!',
      'spy classroom': 'فصل الجواسيس', 'undead unluck': 'أنديد أنلاك',
      'hellsing': 'هيلسينغ', 'trigun stampede': 'ترايغن ستامبيد', 'devil may cry': 'ديفل ماي كراي',
      'castlevania': 'كاسلفينيا', 'arcane': 'آركين', 'danganronpa': 'دانغانرونبا',
      'the god of high school': 'غود أوف هاي سكول', 'noblesse': 'نوبليس',
      'ranma 1 2': 'رانما ½', 'cardcaptor sakura': 'ساكورا آسرة البطاقات', 'sailor moon': 'سيلور مون',
      'yu gi oh': 'يوغي يو', 'pokemon': 'بوكيمون', 'digimon adventure': 'أبطال الديجيتال',
      'captain tsubasa': 'الكابتن ماجد', 'inazuma eleven': 'أبطال الكرة', 'beyblade': 'بي بليد',
      'lupin the third': 'لوبين الثالث', 'city hunter': 'سيتي هنتر',
      'fist of the north star': 'سيف النار', 'hokuto no ken': 'سيف النار', 'saint seiya': 'سانت سيا',
      'ergo proxy': 'إيرغو بروكسي', 'serial experiments lain': 'لاين: التجارب التسلسلية', 'texhnolyze': 'تكنولايز',
      'ping pong the animation': 'بينغ بونغ', 'tatami galaxy': 'مجرة التاتامي', 'flcl': 'فولي كولي',
      'great teacher onizuka': 'المعلم العظيم أونيزوكا', 'gto': 'المعلم العظيم أونيزوكا',
      'nichijou': 'نيتشيجو', 'daily lives of high school boys': 'يوميات فتيان الثانوية',
      'k on': 'كي-أون!', 'azumanga daioh': 'أزومانغا دايو', 'lucky star': 'لاكي ستار',
      'laid back camp': 'مخيم الاسترخاء', 'yuru camp': 'مخيم الاسترخاء', 'a place further than the universe': 'مكان أبعد من الكون',
      'barakamon': 'باراكامون', 'silver spoon': 'الملعقة الفضية', 'paradise kiss': 'قبلة الجنة',
      'chihayafuru': 'تشيهايافورو', 'run with the wind': 'اركض مع الريح', 'yuri on ice': 'يوري على الجليد',
      'free': 'فري!', 'diamond no ace': 'آيس أوف دايموند', 'ace of diamond': 'آيس أوف دايموند',
      'eyeshield 21': 'آيشيلد 21', 'major': 'ميجور', 'megalobox': 'ميغالو بوكس', 'sk8 the infinity': 'سكيت اللانهاية',
      'blue giant': 'العملاق الأزرق', 'beck': 'بيك', 'carole and tuesday': 'كارول وتيوزداي', 'given': 'غيفن',
      '91 days': '91 يوماً', 'phantom requiem for the phantom': 'فانتوم',
      'steins gate 0': 'شتاينز؛غيت 0', 're zero': 'ري: زيرو', 'mushoku tensei': 'موشوكو تينسي',
      'the irregular at magic high school': 'المتخلف في ثانوية السحر',
      'log horizon': 'لوغ هورايزون', 'grimgar of fantasy and ash': 'غريمغار', 're creators': 'ري:كرييتورز',
      'saga of tanya the evil': 'ملحمة تانيا الشريرة', 'youjo senki': 'ملحمة تانيا الشريرة',
      'the devil is a part timer': 'الشيطان يعمل بدوام جزئي', 'hataraku maou sama': 'الشيطان يعمل بدوام جزئي',
      'cautious hero': 'البطل الحذر', 'tsukimichi moonlit fantasy': 'تسوكيميتشي', 'arifureta': 'أريفوريتا',
      'no longer allowed in another world': 'غير مسموح به في عالم آخر', 'wistoria wand and sword': 'ويستوريا: العصا والسيف',
      'elusive samurai': 'الساموراي المراوغ', 'medalist': 'ميداليست', 'lazarus': 'لازاروس',
      'lord of the mysteries': 'سيد الغموض', 'lord of mysteries': 'سيد الغموض', 'to be hero x': 'تو بي هيرو إكس',
      'takopis original sin': 'خطيئة تاكوبي الأصلية', 'the fragrant flower blooms with dignity': 'الزهرة العطرة تتفتح بكرامة',
      'tougen anki': 'توغين أنكي', 'witch watch': 'ويتش ووتش', 'yaiba': 'يايبا',
      'evangelion': 'إيفانجيليون', 'neon genesis evangelion': 'إيفانجيليون',
      'evangelion 1 0 you are not alone': 'إيفانجيليون 1.0: أنت لست وحدك',
      'evangelion 2 0 you can not advance': 'إيفانجيليون 2.0: لا يمكنك التقدم',
      'evangelion 3 0 you can not redo': 'إيفانجيليون 3.0: لا يمكنك الإعادة',
      'evangelion 3 0 1 0 thrice upon a time': 'إيفانجيليون 3.0+1.0: ثلاث مرات في الزمان',
      'the end of evangelion': 'نهاية إيفانجيليون',
      'a certain magical index': 'فهرس سحري معين', 'toaru majutsu no index': 'فهرس سحري معين',
      'a certain scientific railgun': 'رايلغان العلمية', 'toaru kagaku no railgun': 'رايلغان العلمية',
      'a certain scientific accelerator': 'أكسيليريتور العلمي',
      'reincarnated as a sword': 'تجسدت كسيف', 'tensei shitara ken deshita': 'تجسدت كسيف',
      'rascal does not dream of a dreaming girl': 'الوغد لا يحلم بفتاة حالمة',
      'rascal does not dream of a sister venturing out': 'الوغد لا يحلم بأخت تغامر بالخارج',
      'rascal does not dream of a knapsack kid': 'الوغد لا يحلم بطفلة الحقيبة',
      'fate stay night heavens feel i presage flower': 'فيت ستاي نايت: هيفنز فيل 1 — زهرة النذير',
      'fate stay night heavens feel ii lost butterfly': 'فيت ستاي نايت: هيفنز فيل 2 — الفراشة الضائعة',
      'fate stay night heavens feel iii spring song': 'فيت ستاي نايت: هيفنز فيل 3 — أغنية الربيع',
      'bungo stray dogs dead apple': 'كلاب الأدب الضالة: التفاحة الميتة',
      'bungou stray dogs dead apple': 'كلاب الأدب الضالة: التفاحة الميتة',
      'dragon ball super broly': 'دراغون بول سوبر: برولي',
      'dragon ball super super hero': 'دراغون بول سوبر: البطل الخارق',
      'relife final arc': 'ري:لايف — الآرك الأخير',
      'kimi ni todoke from me to you': 'كيمي ني تودوكي',
      'link click bridon arc': 'لينك كليك — آرك بريدون',
      'frieren beyond journeys end': 'فريرين: ما وراء نهاية الرحلة', 'sousou no frieren': 'فريرين: ما وراء نهاية الرحلة',
      'the apothecary diaries': 'يوميات الصيدلانية', 'kusuriya no hitorigoto': 'يوميات الصيدلانية',
      'dandadan': 'داندادان', 'dan da dan': 'داندادان',
      'sakamoto days': 'أيام ساكاموتو', 'blue box': 'الصندوق الأزرق', 'ao no hako': 'الصندوق الأزرق',
      'kagurabachi': 'كاغوراباتشي', 'gachiakuta': 'غاتشياكوتا',
      'wind breaker': 'كاسر الرياح', 'kaiju no 8': 'كايجو رقم 8', 'mashle': 'ماشل',
      'hells paradise': 'جنة الجحيم', 'jigokuraku': 'جنة الجحيم',
      'classroom of the elite': 'فصل النخبة', 'youkoso jitsuryoku shijou shugi no kyoushitsu e': 'فصل النخبة',
      'kaguya sama love is war': 'كاغويا-ساما: الحب حرب',
      'oshi no ko': 'أوشي نو كو', 'cyberpunk edgerunners': 'سايبربانك: إيدج رانرز',
      'lookism': 'لوكيسم', 'nano machine': 'نانو ماشين',
      'return of the mount hua sect': 'عودة طائفة جبل هوا',
      'the greatest estate developer': 'أعظم مطور عقاري',
      'legend of the northern blade': 'أسطورة النصل الشمالي',
      'sss class suicide hunter': 'صياد الانتحار من رتبة SSS', 'sss class revival hunter': 'صياد الانتحار من رتبة SSS',
      'pick me up': 'بيك مي أب', 'pick me up infinite gacha': 'بيك مي أب: غاتشا لانهائية',
      'martial peak': 'قمة الفنون القتالية', 'magic emperor': 'الإمبراطور السحري', 'demonic emperor': 'الإمبراطور الشيطاني',
      'grand blue': 'غراند بلو', 'grand blue dreaming': 'غراند بلو',
      'slam dunk': 'سلام دانك', 'real': 'ريال', 'climber': 'المتسلق', 'kokou no hito': 'المتسلق',
      'homunculus': 'هومونكولوس', 'tokyo ghoul re': 'طوكيو غول: ري',
      'blue lock': 'بلو لوك', 'bocchi the rock': 'بوتشي ذا روك',
      'steins gate 0 23 divide by zero': 'شتاينز؛غيت 0 — الحلقة 23β'
    };

    function latinToArabicPhonetic(text) {
      const s = String(text || '').toLowerCase().replace(/['’`]/g, '').replace(/[^a-z0-9\s]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!s) return '';
      const wordMap = {
        the:'ذا', of:'أوف', no:'نو', wa:'وا', ga:'غا', wo:'و', ni:'ني', to:'تو', de:'دي', in:'إن', on:'أون', and:'آند',
        for:'فور', from:'فروم', with:'ويذ', by:'باي', at:'آت', as:'آز', is:'إز', it:'إت', a:'أ', an:'آن', all:'أول', not:'نوت',
        my:'ماي', your:'يور', our:'أور', up:'أب', down:'داون', out:'أوت', off:'أوف', over:'أوفر', under:'أندر', into:'إنتو',
        one:'ون', two:'تو', three:'ثري', four:'فور', five:'فايف', zero:'زيرو', first:'فيرست', second:'سيكند', third:'ثيرد',
        season:'سيزون', part:'الجزء', cour:'القسم', arc:'آرك', movie:'الفيلم', film:'الفيلم', final:'الأخير', special:'خاص', specials:'حلقات خاصة',
        ova:'أوفا', ona:'أونا', episode:'حلقة', episodes:'حلقات', chapter:'فصل', more:'مور', plus:'بلس', ultra:'ألترا', super:'سوبر',
        new:'نيو', next:'نيكست', semi:'سيمي', mini:'ميني', extra:'إكسترا', unlimited:'أنليميتد',
        dress:'دريس', darling:'دارلينغ', champion:'تشامبيون', road:'رود', gray:'غراي', grey:'غراي', cinderella:'سيندريلا',
        bell:'بيل', droplets:'دروبليتس', bridon:'بريدون', desert:'ديزرت', deserted:'ديزرتد', island:'آيلاند',
        herbs:'هيربس', dungeon:'دانجون', wrong:'رونغ', try:'تراي', pick:'بيك', girl:'غيرل', girls:'غيرلز', boy:'بوي', boys:'بويز',
        blue:'بلو', black:'بلاك', white:'وايت', red:'ريد', green:'غرين', gold:'غولد', golden:'غولدن', silver:'سيلفر', dark:'دارك', night:'نايت',
        light:'لايت', star:'ستار', stars:'ستارز', moon:'مون', sun:'صن', sky:'سكاي', sea:'سي', wind:'ويند', storm:'ستورم',
        king:'كينغ', kings:'كينغز', queen:'كوين', prince:'برينس', princess:'برنسيس', lord:'لورد', master:'ماستر',
        world:'ورلد', worlds:'ورلدز', life:'لايف', death:'ديث', note:'نوت', piece:'بيس', punch:'بانش',
        man:'مان', men:'مين', woman:'وومان', hero:'هيرو', heroes:'هيروز', academia:'أكاديميا', academy:'أكاديمي', school:'سكول', high:'هاي', club:'كلوب',
        slayer:'سلاير', demon:'ديمون', devil:'ديفل', angel:'أنجل', angels:'أنجلز', dragon:'دراغون', ball:'بول', soul:'سول',
        hunter:'هنتر', attack:'أتاك', titan:'تايتن', stone:'ستون', fire:'فاير', force:'فورس', spy:'سباي', family:'فاميلي',
        code:'كود', solo:'سولو', leveling:'ليفلينغ', tower:'تاور', god:'غود', blade:'بليد', sword:'سورد', art:'آرت', online:'أونلاين',
        ghost:'غوست', shell:'شيل', silent:'سايلنت', voice:'فويس', love:'لوف', war:'وار', wars:'وارز', lock:'لوك', box:'بوكس', days:'دايز',
        clover:'كلوفر', bleach:'بليتش', chainsaw:'تشينسو', revengers:'ريفينجرز', tokyo:'طوكيو', ghoul:'غول',
        fullmetal:'فولميتال', alchemist:'ألكيميست', brotherhood:'براذرهود', cowboy:'كاوبوي', bebop:'بيبوب',
        psycho:'سايكو', mob:'موب', re:'ري', dr:'دكتور', vs:'ضد', x:'إكس', studio:'استوديو', pictures:'بيكتشرز',
        magic:'ماجيك', shadow:'شادو', shadows:'شادوز', slime:'سلايم', shield:'شيلد', knight:'نايت', knights:'نايتس',
        legend:'ليجند', chronicles:'كرونيكلز', chronicle:'كرونيكل', story:'ستوري', tales:'تيلز', dream:'دريم', dreams:'دريمز',
        heart:'هارت', hearts:'هارتس', blood:'بلاد', wolf:'وولف', cat:'كات', dog:'دوغ', dogs:'دوغز',
        summer:'سمر', winter:'وينتر', spring:'سبرينغ', autumn:'أوتمن', crystal:'كريستال', iron:'آيرون', steel:'ستيل',
        fighting:'فايتنغ', rising:'رايزنغ', return:'ريتيرن', reborn:'ريبورن', awakening:'أويكينينغ', origins:'أوريجينز',
        click:'كليك', link:'لينك', rock:'روك', grand:'غراند', frontier:'فرونتير', paradise:'بارادايس',
        you:'يو', are:'آر', does:'داز', fate:'فيت', stay:'ستاي', heaven:'هيفن', heavens:'هيفنز', feel:'فيل',
        lost:'لوست', butterfly:'بترفلاي', certain:'سيرتن', magical:'ماجيكال', index:'إندكس',
        reincarnated:'ريإنكارنيتد', sister:'سيستر', people:'بيبل', ordinary:'أورديناري', divide:'ديفايد',
        alone:'ألون', dead:'ديد', apple:'آبل', venturing:'فينتشرينغ',
        ii:'2', iii:'3', iv:'4', v:'5'
      };
      const digraphs = [
        ['tion','شن'],['sion','جن'],['igh','اي'],['tch','تش'],['sch','ش'],['ch','تش'],['sh','ش'],['th','ث'],
        ['ph','ف'],['kh','خ'],['gh','غ'],['ts','تس'],['zh','ج'],['ck','ك'],['qu','كو'],['wh','و'],['ng','نغ'],
        ['oo','و'],['ee','ي'],['ea','ي'],['ou','او'],['ow','او'],['ai','اي'],['ay','اي'],['ei','اي'],
        ['ey','اي'],['oi','وي'],['oy','وي'],['au','او'],['aw','او'],['ue','و'],['ie','ي']
      ];
      const singles = {
        a:'ا',b:'ب',c:'ك',d:'د',e:'ي',f:'ف',g:'غ',h:'ه',i:'ي',j:'ج',k:'ك',l:'ل',m:'م',
        n:'ن',o:'و',p:'ب',q:'ك',r:'ر',s:'س',t:'ت',u:'و',v:'ف',w:'و',x:'كس',y:'ي',z:'ز'
      };
      return s.split(' ').map(w => {
        if (/^\d+$/.test(w)) return w;
        if (wordMap[w]) return wordMap[w];
        let ww = (w.length > 3 && w.endsWith('e') && !'aeiou'.includes(w[w.length - 2])) ? w.slice(0, -1) : w;
        let out = '';
        let i = 0;
        while (i < ww.length) {
          let matched = false;
          for (const [dg, ar] of digraphs) {
            if (ww.startsWith(dg, i)) {
              if (i === 0 && (dg === 'oo' || dg === 'ou' || dg === 'ow' || dg === 'au' || dg === 'aw')) out += 'أو';
              else if (i === 0 && (dg === 'ee' || dg === 'ea' || dg === 'ie')) out += 'إي';
              else out += ar;
              i += dg.length;
              matched = true;
              break;
            }
          }
          if (matched) continue;
          const ch = ww[i], nxt = ww[i + 1] || '';
          if (ch === nxt && !'aeiou'.includes(ch)) { i++; continue; }
          if (i === 0 && 'aeiou'.includes(ch)) out += ({ a:'أ', e:'إي', i:'إي', o:'أو', u:'أو' }[ch] || ch);
          else if (ch === 'c' && 'eiy'.includes(nxt)) out += 'س';
          else out += (singles[ch] || ch);
          i++;
        }
        return out;
      }).filter(Boolean).join(' ');
    }

    function splitTitleAndSeasonSuffix(rawTitle) {
      let base = String(rawTitle || '').trim();
      if (!base) return { base: '', suffixAr: '', seasonNum: 0 };
      const suffixes = [];
      let seasonNum = 0;

      if (/(?:\s*[:\-—–]?\s*(?:the\s+)?final\s+season(?:\s+part\s*(\d+))?)$/i.test(base)) {
        const m = base.match(/(?:\s*[:\-—–]?\s*(?:the\s+)?final\s+season(?:\s+part\s*(\d+))?)$/i);
        base = base.slice(0, m.index).trim();
        suffixes.push(m[1] ? `الموسم الأخير (الجزء ${m[1]})` : 'الموسم الأخير');
        seasonNum = 85;
      }
      if (/(?:\s*[:\-—–]?\s*(?:the\s+)?final\s+arc)$/i.test(base)) {
        const m = base.match(/(?:\s*[:\-—–]?\s*(?:the\s+)?final\s+arc)$/i);
        base = base.slice(0, m.index).trim();
        suffixes.push('الآرك الأخير');
        if (!seasonNum) seasonNum = 85;
      }
      let m = base.match(/(?:\s*[:\-—–]?\s*(?:season\s*(\d{1,2})|(\d{1,2})(?:st|nd|rd|th)\s+season|s(\d{1,2}))(?:\s+part\s*(\d{1,2}))?)$/i);
      if (m) {
        const n = Number(m[1] || m[2] || m[3]);
        base = base.slice(0, m.index).trim();
        suffixes.push(m[4] ? `الموسم ${n} (الجزء ${m[4]})` : `الموسم ${n}`);
        seasonNum = n;
      }
      m = base.match(/(?:\s*[:\-—–]?\s*(?:part|cour)\s*(\d{1,2}))$/i);
      if (m) {
        const n = Number(m[1]);
        base = base.slice(0, m.index).trim();
        suffixes.push(`الجزء ${n}`);
        if (!seasonNum) seasonNum = n;
      }
      m = base.match(/(?:\s*[:\-—–]?\s*(?:the\s+)?(movie|film|ova|ona|specials?|the\s+semi\s*-?\s*final))$/i);
      if (m) {
        const tag = m[1].toLowerCase();
        base = base.slice(0, m.index).trim();
        if (tag === 'movie' || tag === 'film') suffixes.push('الفيلم');
        else if (tag === 'ova') suffixes.push('أوفا');
        else if (tag === 'ona') suffixes.push('أونا');
        else if (/semi/.test(tag)) suffixes.push('نصف النهائي');
        else suffixes.push('حلقة خاصة');
      }
      m = base.match(/\s+(II|III|IV|V|VI)$/);
      if (m) {
        const rMap = { II: 2, III: 3, IV: 4, V: 5, VI: 6 };
        const n = rMap[m[1]];
        base = base.slice(0, m.index).trim();
        suffixes.push(`الموسم ${n}`);
        if (!seasonNum) seasonNum = n;
      }

      base = base.replace(/[:\-—–\s]+$/, '').trim();
      return { base, suffixAr: suffixes.length ? ` — ${suffixes.join(' — ')}` : '', seasonNum };
    }

    function lookupFamousArTitle(enTitle, romajiTitle) {
      const cleanKey = (s) => String(s || '').toLowerCase().replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
      const k1 = cleanKey(enTitle);
      const k2 = cleanKey(romajiTitle);
      if (k1 && FAMOUS_AR_TITLES[k1]) return FAMOUS_AR_TITLES[k1];
      if (k2 && FAMOUS_AR_TITLES[k2]) return FAMOUS_AR_TITLES[k2];

      const sp1 = splitTitleAndSeasonSuffix(enTitle);
      const bk1 = cleanKey(sp1.base);
      if (bk1 && FAMOUS_AR_TITLES[bk1]) return FAMOUS_AR_TITLES[bk1] + sp1.suffixAr;

      const sp2 = splitTitleAndSeasonSuffix(romajiTitle);
      const bk2 = cleanKey(sp2.base);
      if (bk2 && FAMOUS_AR_TITLES[bk2]) return FAMOUS_AR_TITLES[bk2] + (sp1.suffixAr || sp2.suffixAr);

      const colonIdx = String(enTitle || '').indexOf(':');
      if (colonIdx > 2) {
        const headRaw = String(enTitle).slice(0, colonIdx).trim();
        const tailRaw = String(enTitle).slice(colonIdx + 1).trim();
        const hk = cleanKey(headRaw);
        if (hk && FAMOUS_AR_TITLES[hk]) {
          const tailSp = splitTitleAndSeasonSuffix(tailRaw);
          const tk = cleanKey(tailSp.base);
          if (!tk || FAMOUS_AR_TITLES[tk] === FAMOUS_AR_TITLES[hk]) {
            return `${FAMOUS_AR_TITLES[hk]}${tailSp.suffixAr}`;
          }
          if (FAMOUS_AR_TITLES[tk]) {
            return `${FAMOUS_AR_TITLES[hk]}: ${FAMOUS_AR_TITLES[tk]}${tailSp.suffixAr}`;
          }
          if (!looksLikeEnglishSentenceTitle(tailSp.base)) {
            const tailPh = tailSp.base ? latinToArabicPhonetic(tailSp.base) : '';
            return tailPh ? `${FAMOUS_AR_TITLES[hk]}: ${tailPh}${tailSp.suffixAr}` : `${FAMOUS_AR_TITLES[hk]}${tailSp.suffixAr}`;
          }
        }
      }
      return '';
    }

    function looksLikeEnglishSentenceTitle(titleStr) {
      const s = String(titleStr || '').toLowerCase();
      if (!s || !/[a-z]/.test(s)) return false;
      const words = s.replace(/[^a-z\s']/g, ' ').split(/\s+/).filter(Boolean);
      if (words.length < 2) return false;
      const enMarkers = new Set([
        'the','a','an','of','in','on','at','to','for','from','with','without','by','as','is','are','was','were','be',
        'not','no','never','does','do','did','can','cant','will','would','my','your','our','his','her','their','its',
        'you','me','we','they','i','that','this','these','those','who','what','when','where','why','how','if','and',
        'or','but','about','into','out','over','under','after','before','between','through','beyond','again','another',
        'world','life','time','day','days','night','girl','boy','sister','brother','king','queen','hero','villain',
        'sword','magic','magical','index','dream','dreaming','alone','lost','butterfly','dead','apple','reincarnated',
        'dungeon','tower','slime','shield','shadow','love','war','heart','diary','diaries','chronicles','legend',
        'story','tales','school','club','academy','classroom','elite','ordinary','people','troubles','divide','zero'
      ]);
      let hits = 0;
      for (const w of words) { if (enMarkers.has(w)) hits++; }
      return hits >= 2 || (words.length >= 4 && hits >= 1);
    }

    function cleanTranslatedArTitle(rawAr, origEn) {
      let s = String(rawAr || '').trim()
        .replace(/^["'«»“”]+|["'«»“”]+$/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (!s) return '';
      s = s
        .replace(/فصل\s+(\d{1,2})/g, 'الموسم $1')
        .replace(/سيسون\s*(\d{1,2})/g, 'الموسم $1')
        .replace(/سيسون/g, 'سيزون')
        .replace(/الجزء\s+الأخير\s+آرك/g, 'الآرك الأخير')
        .replace(/الأخير\s+آرك/g, 'الآرك الأخير')
        .replace(/\s*:\s*—/g, ' —')
        .replace(/\s*—\s*—\s*/g, ' — ')
        .trim();
      if (/^my/i.test(origEn) && /^بلدي\s+/.test(s)) s = s.replace(/^بلدي\s+/, '');
      return s;
    }

    async function translateTitlesBatchSmart(items, onProgress, signal) {
      const results = new Array(items.length).fill('');
      const toTranslateIdx = [];
      const toTranslateSrc = [];
      const toTranslateMeta = [];

      for (let i = 0; i < items.length; i++) {
        const en = String(items[i]?.en || '').trim();
        const rom = String(items[i]?.romaji || '').trim();
        const curated = lookupFamousArTitle(en, rom);
        if (curated) {
          results[i] = curated;
          continue;
        }
        const sp = splitTitleAndSeasonSuffix(en || rom);
        const base = sp.base || en || rom;
        const colonIdx = base.indexOf(':');
        if (colonIdx > 2) {
          const head = base.slice(0, colonIdx).trim();
          const tail = base.slice(colonIdx + 1).trim();
          const famousHead = lookupFamousArTitle(head, '');
          if (famousHead && tail && looksLikeEnglishSentenceTitle(tail)) {
            toTranslateIdx.push(i);
            toTranslateSrc.push(tail);
            toTranslateMeta.push({ prefixAr: famousHead + ': ', suffixAr: sp.suffixAr, origEn: en });
            continue;
          }
        }
        if (looksLikeEnglishSentenceTitle(base)) {
          toTranslateIdx.push(i);
          toTranslateSrc.push(base);
          toTranslateMeta.push({ prefixAr: '', suffixAr: sp.suffixAr, origEn: en });
        } else {
          results[i] = smartArabicTitleForWork(en, rom) || en;
        }
      }

      if (toTranslateSrc.length) {
        const translated = await translateBatchEnToAr(toTranslateSrc, onProgress, signal);
        for (let k = 0; k < toTranslateIdx.length; k++) {
          const origI = toTranslateIdx[k];
          const meta = toTranslateMeta[k];
          const trClean = cleanTranslatedArTitle(translated[k], meta.origEn);
          if (trClean && /[؀-ۿ]/.test(trClean)) {
            results[origI] = `${meta.prefixAr}${trClean}${meta.suffixAr}`.trim();
          } else {
            results[origI] = smartArabicTitleForWork(items[origI]?.en || '', items[origI]?.romaji || '') || items[origI]?.en || '';
          }
        }
      } else if (typeof onProgress === 'function') {
        onProgress(items.length, items.length);
      }
      return results;
    }

    function smartArabicTitleForWork(enTitle, romajiTitle = '') {
      const curated = lookupFamousArTitle(enTitle, romajiTitle);
      if (curated) return curated;
      const src = String(enTitle || romajiTitle || '').trim();
      if (!src) return '';
      const sp = splitTitleAndSeasonSuffix(src);
      const colonIdx = sp.base.indexOf(':');
      if (colonIdx > 2) {
        const head = sp.base.slice(0, colonIdx).trim();
        const tail = sp.base.slice(colonIdx + 1).trim();
        const headAr = lookupFamousArTitle(head, '') || latinToArabicPhonetic(head);
        const tailAr = tail ? latinToArabicPhonetic(tail) : '';
        return (tailAr ? `${headAr}: ${tailAr}` : headAr) + sp.suffixAr;
      }
      const ph = latinToArabicPhonetic(sp.base || src);
      return (ph || src) + sp.suffixAr;
    }

    function cleanSynopsisText(raw, maxLen = 340) {
      let s = String(raw || '')
        .replace(/<br\s*\/?>/gi, ' ')
        .replace(/<[^>]*>/g, '')
        .replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&#039;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>')
        .replace(/\(Source:[^)]*\)/gi, '')
        .replace(/\[Written by[^\]]*\]/gi, '')
        .replace(/\bNote[s]?:[\s\S]*$/i, '')
        .replace(/\s+/g, ' ')
        .trim();
      if (s.length <= maxLen) return s;
      const cut = s.slice(0, maxLen);
      const lastDot = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
      if (lastDot > maxLen * 0.55) return cut.slice(0, lastDot + 1).trim();
      const lastSpace = cut.lastIndexOf(' ');
      return (lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim() + '...';
    }

    function mapAniListGenres(alGenres, alTags) {
      const map = {
        'action': 'action', 'adventure': 'adventure', 'comedy': 'comedy', 'drama': 'drama',
        'fantasy': 'fantasy', 'horror': 'horror', 'mecha': 'mecha', 'mystery': 'mystery',
        'psychological': 'psychological', 'romance': 'romance', 'sci-fi': 'scifi',
        'slice of life': 'slice_of_life', 'sports': 'sports', 'supernatural': 'supernatural',
        'thriller': 'thriller'
      };
      const out = new Set();
      (alGenres || []).forEach(g => {
        const k = map[String(g || '').toLowerCase().trim()];
        if (k) out.add(k);
      });
      (alTags || []).forEach(tg => {
        if (!tg || (tg.rank && tg.rank < 55)) return;
        const n = String(tg.name || '').toLowerCase();
        if (n === 'seinen') out.add('seinen');
        else if (n === 'shounen' || n === 'shonen') out.add('shonen');
        else if (n === 'historical') out.add('historical');
        else if (n.includes('dark fantasy')) out.add('dark_fantasy');
        else if (n.includes('martial arts')) out.add('action');
      });
      if (!out.size) out.add('action');
      return Array.from(out).slice(0, 6);
    }

    function mapAniListStatus(st) {
      const s = String(st || '').toUpperCase();
      if (s === 'FINISHED') return 'completed';
      if (s === 'HIATUS' || s === 'CANCELLED') return 'hiatus';
      return 'ongoing';
    }

    async function translateSingleEnToAr(text, signal) {
      const clean = String(text || '').trim();
      if (!clean) return '';
      try {
        const u = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ar&dt=t&q=${encodeURIComponent(clean)}`;
        const r = await fetch(u, { signal });
        if (r.ok) {
          const j = await r.json();
          if (Array.isArray(j) && Array.isArray(j[0])) {
            const joined = j[0].map(seg => (Array.isArray(seg) && seg[0]) ? String(seg[0]) : '').join('').trim();
            if (joined) return joined;
          }
        }
      } catch (e) { if (e && e.name === 'AbortError') throw e; }
      try {
        const u2 = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean.slice(0, 480))}&langpair=en|ar`;
        const r2 = await fetch(u2, { signal });
        if (r2.ok) {
          const j2 = await r2.json();
          const tr = j2 && j2.responseData && j2.responseData.translatedText;
          if (tr && !/MYMEMORY WARNING|QUERY LENGTH LIMIT/i.test(tr)) return String(tr).trim();
        }
      } catch (e) { if (e && e.name === 'AbortError') throw e; }
      return '';
    }

    async function translateBatchEnToAr(texts, onProgress, signal) {
      const results = new Array(texts.length).fill('');
      const SEP = '\n~~~SAYRO~~~\n';
      let i = 0;
      while (i < texts.length) {
        if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
        const batchIdx = [];
        let combined = '';
        while (i < texts.length && batchIdx.length < 5) {
          const item = String(texts[i] || '').trim().replace(/~~~SAYRO~~~/g, ' ');
          const candidate = combined ? (combined + SEP + item) : item;
          if (batchIdx.length > 0 && encodeURIComponent(candidate).length > 1650) break;
          batchIdx.push(i);
          combined = candidate;
          i++;
        }
        let batchOk = false;
        if (combined.trim()) {
          try {
            const u = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ar&dt=t&q=${encodeURIComponent(combined)}`;
            const r = await fetch(u, { signal });
            if (r.ok) {
              const j = await r.json();
              if (Array.isArray(j) && Array.isArray(j[0])) {
                const full = j[0].map(seg => (Array.isArray(seg) && seg[0]) ? String(seg[0]) : '').join('');
                const parts = full.split(/\s*~~~\s*SAYRO\s*~~~\s*/i);
                if (parts.length === batchIdx.length) {
                  batchIdx.forEach((origIdx, k) => { results[origIdx] = (parts[k] || '').trim(); });
                  batchOk = true;
                }
              }
            }
          } catch (e) { if (e && e.name === 'AbortError') throw e; }
        }
        if (!batchOk) {
          for (const origIdx of batchIdx) {
            if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
            results[origIdx] = await translateSingleEnToAr(texts[origIdx], signal);
            await new Promise(res => setTimeout(res, 110));
          }
        } else {
          await new Promise(res => setTimeout(res, 140));
        }
        if (typeof onProgress === 'function') onProgress(Math.min(texts.length, i), texts.length);
      }
      return results;
    }

    function buildSmartWorkAliases(titleAr, titleEn, titleRomaji, titleNative, synonyms, authorEn, authorAr) {
      const seen = new Set();
      const list = [];
      const push = (val) => {
        const s = String(val || '').trim();
        if (!s || s.length < 2 || s.length > 85) return;
        const norm = normalizeArabic(s);
        if (!norm || seen.has(norm)) return;
        seen.add(norm);
        list.push(s);
      };
      push(titleEn);
      push(titleRomaji);
      push(titleAr);
      if (titleEn) push(latinToArabicPhonetic(titleEn));
      if (titleRomaji && titleRomaji !== titleEn) push(latinToArabicPhonetic(titleRomaji));
      if (titleNative) push(titleNative);
      (Array.isArray(synonyms) ? synonyms : []).slice(0, 6).forEach(syn => {
        push(syn);
        if (/^[A-Za-z0-9\s:!?'"-]+$/.test(String(syn || '').trim())) {
          push(latinToArabicPhonetic(syn));
        }
      });
      if (authorEn && authorEn !== 'Unknown') push(authorEn);
      if (authorAr && authorAr !== authorEn) push(authorAr);
      return list.slice(0, 12);
    }

    // ---- BULK DISCOVERY RUNTIME STATE ----
    let bulkImpMode = 'discover'; // 'discover' | 'seasons'
    let bulkImpMedia = 'anime';
    let bulkImpCount = 50;
    let bulkImpSort = 'POPULARITY_DESC';
    let bulkImpStatus = 'all';
    let bulkImpGenre = 'all';
    let bulkImpTranslate = true;
    let bulkImpBusy = false;
    let bulkImpAbortCtrl = null;
    let bulkImpProgressText = '';
    let bulkImpProgressPct = 0;
    let bulkImpPreviewQueue = [];
    let bulkImpLastBatchIds = [];
    let bulkSeasonsScope = 'all'; // 'all' | 'single'
    let bulkSeasonsSingleId = '';
    let bulkSeasonsIncludeMovies = false;
    let bulkSeasonsOnlyAniSrc = false;
    let bulkSeasonsMaxPerRun = 60;
    let bulkSeasonsPendingLinks = []; // { fromWorkId, toWorkId, relType }

    function setBulkImpOption(key, val) {
      if (bulkImpBusy) return;
      if (key === 'mode') {
        bulkImpMode = (val === 'seasons' || val === 'manga_hub') ? val : 'discover';
        if (bulkImpMode === 'manga_hub' && !['manga', 'manhwa', 'manga_manhwa'].includes(bulkImpMedia)) {
          bulkImpMedia = 'manga_manhwa';
        } else if (bulkImpMode === 'discover' && ['manga', 'manhwa', 'manga_manhwa'].includes(bulkImpMedia)) {
          bulkImpMedia = 'anime';
        }
      }
      else if (key === 'media') bulkImpMedia = val;
      else if (key === 'count') bulkImpCount = Number(val) || 50;
      else if (key === 'sort') bulkImpSort = val;
      else if (key === 'status') bulkImpStatus = val;
      else if (key === 'genre') bulkImpGenre = val;
      else if (key === 'translate') bulkImpTranslate = Boolean(val);
      else if (key === 'seasonsScope') bulkSeasonsScope = val === 'single' ? 'single' : 'all';
      else if (key === 'seasonsSingleId') bulkSeasonsSingleId = String(val || '');
      else if (key === 'seasonsIncludeMovies') bulkSeasonsIncludeMovies = Boolean(val);
      else if (key === 'seasonsOnlyAniSrc') bulkSeasonsOnlyAniSrc = Boolean(val);
      else if (key === 'seasonsMax') bulkSeasonsMaxPerRun = Math.max(10, Math.min(120, Number(val) || 60));
      renderOwnerModal();
    }

    function updateBulkImpProgressUI(text, pct) {
      bulkImpProgressText = text;
      bulkImpProgressPct = Math.max(0, Math.min(100, Math.round(pct || 0)));
      const tEl = document.getElementById('bulk-imp-progress-txt');
      const pEl = document.getElementById('bulk-imp-progress-pct');
      const fEl = document.getElementById('bulk-imp-progress-fill');
      if (tEl) tEl.textContent = bulkImpProgressText;
      if (pEl) pEl.textContent = bulkImpProgressPct + '%';
      if (fEl) fEl.style.width = bulkImpProgressPct + '%';
    }

    function cancelBulkImport() {
      if (bulkImpAbortCtrl) {
        try { bulkImpAbortCtrl.abort(); } catch {}
      }
    }

    function buildExistingCatalogFingerprint() {
      const existing = getAllManga({ includeHidden: true, includeDeleted: true });
      const anilistIds = new Set();
      const malIds = new Set();
      const titleKeys = new Set();
      existing.forEach(w => {
        if (w.anilistId) anilistIds.add(Number(w.anilistId));
        if (w.malId) malIds.add(Number(w.malId));
        const fmt = w.format === 'anime' ? 'anime' : 'print';
        const tEn = normalizeArabic(loc(w.title, 'en'));
        const tAr = normalizeArabic(loc(w.title, 'ar'));
        if (tEn) titleKeys.add(fmt + ':' + tEn);
        if (tAr) titleKeys.add(fmt + ':' + tAr);
        (w.aliases || []).forEach(al => {
          const na = normalizeArabic(al);
          if (na && na.length >= 3) titleKeys.add(fmt + ':' + na);
        });
      });
      return { anilistIds, malIds, titleKeys };
    }

    const GENRE_TO_ANILIST = {
      action: 'Action', dark_fantasy: 'Fantasy', fantasy: 'Fantasy', mystery: 'Mystery',
      psychological: 'Psychological', thriller: 'Thriller', drama: 'Drama', adventure: 'Adventure',
      horror: 'Horror', supernatural: 'Supernatural', scifi: 'Sci-Fi', sports: 'Sports',
      romance: 'Romance', comedy: 'Comedy', slice_of_life: 'Slice of Life', mecha: 'Mecha'
    };

    async function fetchAniListDiscoveryStream(spec, targetCount, fp, signal, onFound) {
      const query = `query ($page: Int, $perPage: Int, $type: MediaType, $formats: [MediaFormat], $sort: [MediaSort], $country: CountryCode, $genre: String, $statusIn: [MediaStatus]) {
        Page(page: $page, perPage: $perPage) {
          pageInfo { hasNextPage currentPage }
          media(type: $type, format_in: $formats, sort: $sort, countryOfOrigin: $country, genre: $genre, status_in: $statusIn, isAdult: false, genre_not_in: ["Hentai"]) {
            id idMal type format countryOfOrigin status
            startDate { year }
            averageScore popularity
            title { romaji english native }
            synonyms genres
            tags { name rank }
            description(asHtml: false)
            coverImage { extraLarge large }
            bannerImage
            studios(isMain: true) { nodes { name } }
            staff(sort: RELEVANCE, perPage: 3) { edges { role node { name { full } } } }
          }
        }
      }`;

      const collected = [];
      let page = 1;
      const maxPages = 14;
      const statusMap = {
        all: ['FINISHED', 'RELEASING', 'HIATUS'],
        ongoing: ['RELEASING'],
        completed: ['FINISHED'],
        hiatus: ['HIATUS', 'CANCELLED']
      };
      const statusIn = statusMap[bulkImpStatus] || statusMap.all;
      const alGenre = bulkImpGenre !== 'all' ? (GENRE_TO_ANILIST[bulkImpGenre] || undefined) : undefined;
      const sortArr = bulkImpSort === 'START_DATE_DESC' ? ['START_DATE_DESC', 'POPULARITY_DESC'] : [bulkImpSort];

      while (collected.length < targetCount && page <= maxPages) {
        if (signal && signal.aborted) throw new DOMException('Aborted', 'AbortError');
        const vars = {
          page,
          perPage: 50,
          type: spec.type,
          formats: spec.formats,
          sort: sortArr,
          statusIn
        };
        if (spec.country) vars.country = spec.country;
        if (alGenre) vars.genre = alGenre;

        let res = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({ query, variables: vars }),
          signal
        });
        if (res.status === 429) {
          await new Promise(r => setTimeout(r, 2200));
          res = await fetch('https://graphql.anilist.co', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ query, variables: vars }),
            signal
          });
        }
        if (!res.ok) throw new Error('ANILIST_HTTP_' + res.status);
        const json = await res.json();
        const pageObj = json && json.data && json.data.Page;
        const items = (pageObj && Array.isArray(pageObj.media)) ? pageObj.media : [];
        if (!items.length) break;

        for (const item of items) {
          if (collected.length >= targetCount) break;
          if (!item || !item.id) continue;
          const fmt = item.type === 'ANIME' ? 'anime' : (item.countryOfOrigin === 'KR' ? 'manhwa' : 'manga');
          if (spec.excludeKR && item.countryOfOrigin === 'KR') continue;
          const fmtGroup = fmt === 'anime' ? 'anime' : 'print';
          const enTitle = (item.title && (item.title.english || item.title.romaji || item.title.native)) || '';
          const romajiTitle = (item.title && item.title.romaji) || enTitle;
          if (!enTitle) continue;
          const enKey = fmtGroup + ':' + normalizeArabic(enTitle);
          const romKey = fmtGroup + ':' + normalizeArabic(romajiTitle);
          if (fp.anilistIds.has(Number(item.id))) continue;
          if (item.idMal && fp.malIds.has(Number(item.idMal))) continue;
          if (fp.titleKeys.has(enKey) || fp.titleKeys.has(romKey)) continue;

          fp.anilistIds.add(Number(item.id));
          if (item.idMal) fp.malIds.add(Number(item.idMal));
          fp.titleKeys.add(enKey);
          fp.titleKeys.add(romKey);

          let authorEn = '';
          if (fmt === 'anime') {
            authorEn = (item.studios && item.studios.nodes && item.studios.nodes[0] && item.studios.nodes[0].name) || 'Anime Studio';
          } else {
            const edges = (item.staff && Array.isArray(item.staff.edges)) ? item.staff.edges : [];
            const storyEdge = edges.find(e => /story|original/i.test(String(e && e.role || ''))) || edges[0];
            authorEn = (storyEdge && storyEdge.node && storyEdge.node.name && storyEdge.node.name.full) || (fmt === 'manhwa' ? 'Manhwa Author' : 'Mangaka');
          }
          const authorAr = fmt === 'anime' ? `استوديو ${authorEn}` : (latinToArabicPhonetic(authorEn) || authorEn);
          const score = item.averageScore ? Number((item.averageScore / 10).toFixed(2)) : 7.8;
          const popVal = Math.max(70, Math.min(99, Math.round(70 + Math.min(29, Math.log10(Math.max(10, item.popularity || 1000)) * 5.2))));
          const year = (item.startDate && item.startDate.year) || new Date().getFullYear();
          const synEn = cleanSynopsisText(item.description || '', 340);
          const curatedAr = lookupFamousArTitle(item.title?.english || '', item.title?.romaji || '');
          const coverUrl = sanitizeURL((item.coverImage && (item.coverImage.extraLarge || item.coverImage.large)) || '');
          const bannerUrl = sanitizeURL(item.bannerImage || '');
          const genres = mapAniListGenres(item.genres, item.tags);
          if (bulkImpGenre !== 'all' && !genres.includes(bulkImpGenre)) genres.unshift(bulkImpGenre);

          collected.push({
            id: `al-${fmt}-${item.id}`,
            anilistId: Number(item.id),
            malId: item.idMal ? Number(item.idMal) : undefined,
            format: fmt,
            status: mapAniListStatus(item.status),
            year,
            malScore: score,
            pop: popVal,
            globalPop: Number(item.popularity || 0),
            title: { ar: curatedAr || '', en: enTitle },
            author: { ar: authorAr, en: authorEn },
            synopsis: { ar: '', en: synEn || `${enTitle} (${year})` },
            genres: genres.slice(0, 6),
            coverUrl,
            bannerUrl,
            _romaji: romajiTitle,
            _native: (item.title && item.title.native) || '',
            _synonyms: Array.isArray(item.synonyms) ? item.synonyms : [],
            _selected: true
          });
          if (typeof onFound === 'function') onFound(collected.length);
        }

        if (!pageObj || !pageObj.pageInfo || !pageObj.pageInfo.hasNextPage) break;
        page++;
        await new Promise(r => setTimeout(r, 320));
      }
      return collected;
    }

    async function runOwnerBulkImport(autoSaveNow = true) {
      if (bulkImpBusy) return;
      const isAr = state.lang === 'ar';
      const curBytes = estimateCatalogCloudBytes();
      if (!isCatalogShardingAvailable() && curBytes > CLOUD_CATALOG_SAFE_LIMIT) {
        showToast(isAr
          ? 'المساحة السحابية للمستند الواحد ممتلئة (920 KB) — فعّل قاعدة catalog/{docId} في Firebase أو احذف أعمالاً قديمة.'
          : 'Single-doc cloud cap reached (920 KB).', 'danger', 8000);
        return;
      }

      bulkImpBusy = true;
      bulkImpAbortCtrl = new AbortController();
      bulkImpPreviewQueue = [];
      bulkImpProgressPct = 2;
      bulkImpProgressText = isAr ? 'جاري الاتصال بـ AniList وفحص الأعمال غير الموجودة في سايرو...' : 'Connecting to AniList & scanning new titles...';
      renderOwnerModal();

      try {
        const fp = buildExistingCatalogFingerprint();
        const totalTarget = Math.max(5, Math.min(100, Number(bulkImpCount) || 50));
        let streams = [];
        if (bulkImpMedia === 'anime') {
          streams = [{ type: 'ANIME', formats: ['TV', 'TV_SHORT', 'MOVIE', 'ONA', 'OVA'], count: totalTarget }];
        } else if (bulkImpMedia === 'manga') {
          streams = [{ type: 'MANGA', formats: ['MANGA'], country: 'JP', count: totalTarget }];
        } else if (bulkImpMedia === 'manhwa') {
          streams = [{ type: 'MANGA', formats: ['MANGA'], country: 'KR', count: totalTarget }];
        } else if (bulkImpMedia === 'manga_manhwa') {
          const half = Math.ceil(totalTarget / 2);
          streams = [
            { type: 'MANGA', formats: ['MANGA'], country: 'JP', count: half },
            { type: 'MANGA', formats: ['MANGA'], country: 'KR', count: totalTarget - half }
          ];
        } else {
          const aCnt = Math.round(totalTarget * 0.4);
          const mCnt = Math.round(totalTarget * 0.35);
          const kwCnt = Math.max(1, totalTarget - aCnt - mCnt);
          streams = [
            { type: 'ANIME', formats: ['TV', 'TV_SHORT', 'MOVIE', 'ONA', 'OVA'], count: aCnt },
            { type: 'MANGA', formats: ['MANGA'], country: 'JP', count: mCnt },
            { type: 'MANGA', formats: ['MANGA'], country: 'KR', count: kwCnt }
          ];
        }

        const gathered = [];
        let baseDone = 0;
        for (const st of streams) {
          const found = await fetchAniListDiscoveryStream(st, st.count, fp, bulkImpAbortCtrl.signal, (n) => {
            const cur = baseDone + n;
            const pct = 5 + Math.round((cur / totalTarget) * 35);
            updateBulkImpProgressUI(
              isAr ? `جاري جلب الأعمال الجديدة وتصفية المكرّر... (${cur} / ${totalTarget})` : `Fetching unique works... (${cur} / ${totalTarget})`,
              pct
            );
          });
          gathered.push(...found);
          baseDone += found.length;
        }

        if (!gathered.length) {
          showToast(isAr ? 'لم يُعثر على أعمال جديدة مطابقة لهذه الفلاتر — جرّب تغيير الترتيب أو التصنيف.' : 'No new works matched these filters.', 'danger');
          return;
        }

        if (bulkImpTranslate) {
          const needTitleIdx = [];
          const needTitleItems = [];
          gathered.forEach((w, idx) => {
            if (!w.title.ar) {
              needTitleIdx.push(idx);
              needTitleItems.push({ en: w.title.en, romaji: w._romaji || '' });
            }
          });
          if (needTitleItems.length) {
            updateBulkImpProgressUI(isAr ? `جاري ترجمة أسماء الأعمال للعربية بدقة... (0 / ${needTitleItems.length})` : `Translating titles accurately...`, 42);
            const arTitles = await translateTitlesBatchSmart(needTitleItems, (done, tot) => {
              updateBulkImpProgressUI(
                isAr ? `جاري ترجمة أسماء الأعمال للعربية... (${done} / ${tot})` : `Translating titles... (${done}/${tot})`,
                42 + Math.round((done / Math.max(1, tot)) * 18)
              );
            }, bulkImpAbortCtrl.signal);
            needTitleIdx.forEach((wIdx, k) => {
              gathered[wIdx].title.ar = arTitles[k] || smartArabicTitleForWork(gathered[wIdx].title.en, gathered[wIdx]._romaji || '') || gathered[wIdx].title.en;
            });
          }

          const synTexts = gathered.map(w => w.synopsis.en || '');
          updateBulkImpProgressUI(isAr ? `جاري ترجمة الأوصاف للعربية... (0 / ${synTexts.length})` : `Translating synopses...`, 62);
          const arSyns = await translateBatchEnToAr(synTexts, (done, tot) => {
            updateBulkImpProgressUI(
              isAr ? `جاري ترجمة الأوصاف للعربية... (${done} / ${tot})` : `Translating synopses... (${done}/${tot})`,
              62 + Math.round((done / Math.max(1, tot)) * 32)
            );
          }, bulkImpAbortCtrl.signal);
          gathered.forEach((w, idx) => {
            w.synopsis.ar = (arSyns[idx] || '').trim() || w.synopsis.en;
          });
        } else {
          gathered.forEach(w => {
            if (!w.title.ar) w.title.ar = smartArabicTitleForWork(w.title.en, w._romaji || '') || w.title.en;
            w.synopsis.ar = w.synopsis.en;
          });
        }

        const prepared = gathered.map(w => {
          const aliases = buildSmartWorkAliases(
            w.title.ar, w.title.en, w._romaji, w._native, w._synonyms, w.author.en, w.author.ar
          );
          const clean = {
            id: w.id,
            anilistId: w.anilistId,
            format: w.format,
            status: w.status,
            year: w.year,
            malScore: w.malScore,
            pop: w.pop,
            globalPop: Number(w.globalPop || 0),
            title: { ar: w.title.ar || w.title.en, en: w.title.en },
            author: { ar: w.author.ar || w.author.en, en: w.author.en },
            aliases,
            genres: w.genres,
            coverUrl: w.coverUrl,
            synopsis: { ar: w.synopsis.ar || w.synopsis.en, en: w.synopsis.en }
          };
          if (w.malId) clean.malId = w.malId;
          if (w.bannerUrl) clean.bannerUrl = w.bannerUrl;
          return { work: clean, selected: true };
        });

        updateBulkImpProgressUI(isAr ? 'اكتمل التجهيز!' : 'Ready!', 98);
        bulkImpPreviewQueue = prepared;

        if (autoSaveNow) {
          bulkImpBusy = false;
          bulkImpAbortCtrl = null;
          await commitBulkImportQueue();
          return;
        }
        showToast(isAr ? `✨ تم تجهيز ${prepared.length} عمل جديد بالترجمة العربية وكلمات البحث — راجعها ثم اضغط اعتماد.` : `✨ Prepared ${prepared.length} new works for review.`);
      } catch (err) {
        if (err && err.name === 'AbortError') {
          showToast(isAr ? 'تم إيقاف عملية الاستيراد.' : 'Bulk import cancelled.');
        } else {
          logSiteError('Smart Bulk Import', (err && err.message) || 'Failed bulk discovery');
          showToast(isAr ? 'تعذّر إكمال الاستيراد — تحقق من الإنترنت وحاول مجدداً.' : 'Bulk import failed — check internet and retry.', 'danger');
        }
      } finally {
        bulkImpBusy = false;
        bulkImpAbortCtrl = null;
        renderOwnerModal();
      }
    }

    function toggleBulkPreviewItem(idx) {
      if (!bulkImpPreviewQueue[idx]) return;
      bulkImpPreviewQueue[idx].selected = !bulkImpPreviewQueue[idx].selected;
      renderOwnerModal();
    }

    function clearBulkPreviewQueue() {
      bulkImpPreviewQueue = [];
      renderOwnerModal();
    }

    function inferSeasonLabelFromTitle(titleEn, fmt, relType) {
      const s = String(titleEn || '');
      const mS = s.match(/(?:Season|Part|Cour)\s*(\d+)/i);
      if (mS) return { ar: `الموسم ${mS[1]}`, en: `Season ${mS[1]}` };
      if (/final\s+season/i.test(s)) return { ar: 'الموسم الأخير', en: 'Final Season' };
      if (fmt === 'MOVIE') return { ar: 'فيلم', en: 'Movie' };
      if (fmt === 'OVA' || fmt === 'ONA') return { ar: fmt, en: fmt };
      if (relType === 'SEQUEL') return { ar: 'جزء تالٍ', en: 'Sequel' };
      if (relType === 'PREQUEL') return { ar: 'جزء سابق', en: 'Prequel' };
      return { ar: 'جزء مرتبط', en: 'Related' };
    }

    async function runOwnerScanMissingSeasons(autoSaveNow = false) {
      if (bulkImpBusy) return;
      const isAr = state.lang === 'ar';
      const curBytes = estimateCatalogCloudBytes();
      if (!isCatalogShardingAvailable() && curBytes > CLOUD_CATALOG_SAFE_LIMIT) {
        showToast(isAr
          ? 'المساحة السحابية للمستند الواحد ممتلئة (920 KB) — فعّل قاعدة catalog/{docId} في Firebase أو احذف أعمالاً قديمة.'
          : 'Single-doc cloud cap reached (920 KB).', 'danger', 8000);
        return;
      }

      const allExistingAnime = getAllManga({ includeHidden: true })
        .filter(w => w && w.format === 'anime' && Number(w.anilistId || 0) > 0);
      if (!allExistingAnime.length) {
        showToast(isAr ? 'لا توجد أنميات بـ AniList ID في سايرو للفحص.' : 'No anime with AniList IDs found.', 'danger');
        return;
      }

      let seedWorks = allExistingAnime;
      if (bulkSeasonsScope === 'single') {
        const picked = allExistingAnime.find(w => w.id === bulkSeasonsSingleId) || allExistingAnime[0];
        if (!picked) return;
        seedWorks = [picked];
      }

      bulkImpBusy = true;
      bulkImpAbortCtrl = new AbortController();
      bulkImpPreviewQueue = [];
      bulkSeasonsPendingLinks = [];
      bulkImpProgressPct = 2;
      bulkImpProgressText = isAr ? 'جاري تحميل فهرس AniSrc وفحص علاقات الأنميات...' : 'Loading AniSrc index & scanning relations...';
      renderOwnerModal();

      try {
        await ensureAniSrcIndexLoaded();
        const fp = buildExistingCatalogFingerprint();
        const existingByAniListId = new Map();
        allExistingAnime.forEach(w => existingByAniListId.set(Number(w.anilistId), w));

        const allowedRelations = bulkSeasonsIncludeMovies
          ? new Set(['SEQUEL', 'PREQUEL', 'PARENT', 'SIDE_STORY'])
          : new Set(['SEQUEL', 'PREQUEL']);
        const allowedFormats = bulkSeasonsIncludeMovies
          ? new Set(['TV', 'TV_SHORT', 'ONA', 'MOVIE', 'OVA', 'SPECIAL'])
          : new Set(['TV', 'TV_SHORT', 'ONA']);

        const seedIds = Array.from(new Set(seedWorks.map(w => Number(w.anilistId))));
        const visitedScanIds = new Set(seedIds);
        const discoveredByAlId = new Map();
        const relationEdges = []; // { fromAlId, toAlId, relType }
        const maxFound = bulkSeasonsScope === 'single' ? 40 : Math.max(10, Math.min(120, Number(bulkSeasonsMaxPerRun) || 60));

        const query = `query ($ids: [Int]) {
          Page(perPage: 50) {
            media(id_in: $ids, type: ANIME) {
              id
              relations {
                edges {
                  relationType
                  node {
                    id idMal type format status episodes isAdult
                    startDate { year }
                    averageScore popularity
                    title { romaji english native }
                    synonyms genres
                    tags { name rank }
                    description(asHtml: false)
                    coverImage { extraLarge large }
                    bannerImage
                    studios(isMain: true) { nodes { name } }
                  }
                }
              }
            }
          }
        }`;

        // BFS 2 passes (Pass 1: direct seasons of SAYRØ works; Pass 2 for single-anime deep chain so S1->S2->S3->S4 all get discovered!)
        let frontierIds = seedIds.slice();
        const maxPasses = bulkSeasonsScope === 'single' ? 4 : 2;
        for (let pass = 0; pass < maxPasses && frontierIds.length && discoveredByAlId.size < maxFound; pass++) {
          const nextFrontier = [];
          const chunks = [];
          for (let i = 0; i < frontierIds.length; i += 30) chunks.push(frontierIds.slice(i, i + 30));

          for (let ci = 0; ci < chunks.length; ci++) {
            if (bulkImpAbortCtrl.signal.aborted || discoveredByAlId.size >= maxFound) break;
            const pct = 5 + Math.round(((pass * chunks.length + ci + 1) / Math.max(1, maxPasses * chunks.length)) * 42);
            updateBulkImpProgressUI(
              isAr
                ? `جاري فحص أجزاء ومواسم أنميات سايرو (دفعة ${ci + 1}/${chunks.length}) — وُجد ${discoveredByAlId.size} موسم ناقص...`
                : `Scanning anime seasons (${ci + 1}/${chunks.length}) — found ${discoveredByAlId.size} missing...`,
              pct
            );
            const res = await fetch('https://graphql.anilist.co', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
              body: JSON.stringify({ query, variables: { ids: chunks[ci] } }),
              signal: bulkImpAbortCtrl.signal
            });
            if (!res.ok) {
              if (res.status === 429) {
                await new Promise(r => setTimeout(r, 2600));
                continue;
              }
              continue;
            }
            const json = await res.json();
            const mediaList = json?.data?.Page?.media || [];

            for (const src of mediaList) {
              const srcAlId = Number(src && src.id);
              const edges = (src && src.relations && Array.isArray(src.relations.edges)) ? src.relations.edges : [];
              for (const ed of edges) {
                const relType = String(ed && ed.relationType || '');
                const node = ed && ed.node;
                if (!node || node.type !== 'ANIME' || node.isAdult) continue;
                if (!allowedRelations.has(relType) || !allowedFormats.has(String(node.format || ''))) continue;
                if (Array.isArray(node.genres) && node.genres.includes('Hentai')) continue;
                if (node.status === 'NOT_YET_RELEASED') continue;

                const nid = Number(node.id);
                if (!nid) continue;
                relationEdges.push({ fromAlId: srcAlId, toAlId: nid, relType });

                if (!visitedScanIds.has(nid)) {
                  visitedScanIds.add(nid);
                  nextFrontier.push(nid);
                }

                // Already exists in SAYRØ? Skip adding as new, we still keep relationEdges to link chains!
                if (existingByAniListId.has(nid) || fp.anilistIds.has(nid) || (node.idMal && fp.malIds.has(Number(node.idMal)))) {
                  continue;
                }
                if (discoveredByAlId.has(nid)) continue;

                const aniSrcEpCnt = (anisrcCache.byAnime && anisrcCache.byAnime.get(nid))
                  ? anisrcCache.byAnime.get(nid).length
                  : 0;
                if (bulkSeasonsOnlyAniSrc && aniSrcEpCnt === 0) continue;

                const enTitle = (node.title && (node.title.english || node.title.romaji || node.title.native)) || 'Untitled';
                const romajiTitle = (node.title && node.title.romaji) || enTitle;
                const studioEn = (node.studios && node.studios.nodes && node.studios.nodes[0] && node.studios.nodes[0].name) || 'Anime Studio';
                const score = node.averageScore ? Number((node.averageScore / 10).toFixed(2)) : 7.6;
                const popVal = Math.max(70, Math.min(99, Math.round(70 + Math.min(29, Math.log10(Math.max(10, node.popularity || 1000)) * 5.2))));
                const year = (node.startDate && node.startDate.year) || new Date().getFullYear();
                const synEn = cleanSynopsisText(node.description || '', 340);
                const curatedAr = lookupFamousArTitle(node.title?.english || '', node.title?.romaji || '');
                const coverUrl = sanitizeURL((node.coverImage && (node.coverImage.extraLarge || node.coverImage.large)) || '');
                const bannerUrl = sanitizeURL(node.bannerImage || '');
                const genres = mapAniListGenres(node.genres, node.tags);
                const parentWork = existingByAniListId.get(srcAlId);
                const parentName = parentWork ? loc(parentWork.title) : '';

                discoveredByAlId.set(nid, {
                  id: `al-anime-${nid}`,
                  anilistId: nid,
                  malId: node.idMal ? Number(node.idMal) : undefined,
                  format: 'anime',
                  status: mapAniListStatus(node.status),
                  year,
                  malScore: score,
                  pop: popVal,
                  globalPop: Number(node.popularity || 0),
                  seasonLabel: inferSeasonLabelFromTitle(enTitle, node.format, relType),
                  title: { ar: curatedAr || '', en: enTitle },
                  author: { ar: `استوديو ${studioEn}`, en: studioEn },
                  synopsis: { ar: '', en: synEn || `${enTitle} (${year})` },
                  genres: genres.slice(0, 6),
                  coverUrl,
                  bannerUrl,
                  _romaji: romajiTitle,
                  _native: (node.title && node.title.native) || '',
                  _synonyms: Array.isArray(node.synonyms) ? node.synonyms : [],
                  _relType: relType,
                  _parentName: parentName,
                  _aniSrcEps: aniSrcEpCnt
                });
                if (discoveredByAlId.size >= maxFound) break;
              }
            }
            if (ci < chunks.length - 1) await new Promise(r => setTimeout(r, 360));
          }
          frontierIds = nextFrontier.slice(0, 90);
        }

        const gathered = Array.from(discoveredByAlId.values())
          .sort((a, b) => (b._aniSrcEps > 0 ? 1 : 0) - (a._aniSrcEps > 0 ? 1 : 0) || (b.globalPop || 0) - (a.globalPop || 0));

        if (!gathered.length) {
          showToast(isAr
            ? '✅ رائع! لم يُعثر على مواسم ناقصة جديدة — مكتبتك مكتملة بالنسبة للفلاتر المختارة.'
            : '✅ No missing seasons found for the current filters.');
          return;
        }

        // Smart Logical Arabic Naming for Seasons + clean Arabic synopses
        if (bulkImpTranslate) {
          const needTitleIdx = [];
          const needTitleItems = [];
          gathered.forEach((w, idx) => {
            if (!w.title.ar) {
              needTitleIdx.push(idx);
              needTitleItems.push({ en: w.title.en, romaji: w._romaji || '' });
            }
          });
          if (needTitleItems.length) {
            updateBulkImpProgressUI(isAr ? `جاري ترجمة أسماء المواسم بدقة... (0 / ${needTitleItems.length})` : 'Translating season titles...', 58);
            const arTitles = await translateTitlesBatchSmart(needTitleItems, (done, tot) => {
              updateBulkImpProgressUI(
                isAr ? `جاري ترجمة أسماء المواسم... (${done} / ${tot})` : `Translating titles (${done}/${tot})`,
                58 + Math.round((done / Math.max(1, tot)) * 15)
              );
            }, bulkImpAbortCtrl.signal);
            needTitleIdx.forEach((wIdx, k) => {
              gathered[wIdx].title.ar = arTitles[k] || smartArabicTitleForWork(gathered[wIdx].title.en, gathered[wIdx]._romaji || '') || gathered[wIdx].title.en;
            });
          }

          const synTexts = gathered.map(w => w.synopsis.en || '');
          updateBulkImpProgressUI(isAr ? `جاري ترجمة الأوصاف (${synTexts.length})...` : 'Translating synopses...', 74);
          const arSyns = await translateBatchEnToAr(synTexts, (done, tot) => {
            updateBulkImpProgressUI(
              isAr ? `جاري ترجمة الأوصاف... (${done} / ${tot})` : `Translating synopses (${done}/${tot})`,
              74 + Math.round((done / Math.max(1, tot)) * 22)
            );
          }, bulkImpAbortCtrl.signal);
          gathered.forEach((w, idx) => {
            w.synopsis.ar = (arSyns[idx] || '').trim() || w.synopsis.en;
          });
        } else {
          gathered.forEach(w => {
            if (!w.title.ar) w.title.ar = smartArabicTitleForWork(w.title.en, w._romaji || '') || w.title.en;
            w.synopsis.ar = w.synopsis.en;
          });
        }

        // Build alId -> workId lookup for auto-chaining prevSeasonId / nextSeasonId
        const alToWorkId = new Map();
        allExistingAnime.forEach(w => alToWorkId.set(Number(w.anilistId), w.id));
        gathered.forEach(w => alToWorkId.set(Number(w.anilistId), w.id));

        const linksList = [];
        relationEdges.forEach(e => {
          if (e.relType !== 'SEQUEL' && e.relType !== 'PREQUEL') return;
          const fromId = alToWorkId.get(e.fromAlId);
          const toId = alToWorkId.get(e.toAlId);
          if (!fromId || !toId || fromId === toId) return;
          if (e.relType === 'SEQUEL') linksList.push({ prevId: fromId, nextId: toId });
          else if (e.relType === 'PREQUEL') linksList.push({ prevId: toId, nextId: fromId });
        });
        bulkSeasonsPendingLinks = linksList;

        const prepared = gathered.map(w => {
          const aliases = buildSmartWorkAliases(
            w.title.ar, w.title.en, w._romaji, w._native, w._synonyms, w.author.en, w.author.ar
          );
          const clean = {
            id: w.id,
            anilistId: w.anilistId,
            format: 'anime',
            status: w.status,
            year: w.year,
            malScore: w.malScore,
            pop: w.pop,
            globalPop: w.globalPop || 0,
            seasonLabel: w.seasonLabel,
            title: { ar: w.title.ar || w.title.en, en: w.title.en },
            author: { ar: w.author.ar || w.author.en, en: w.author.en },
            aliases,
            genres: w.genres,
            coverUrl: w.coverUrl,
            synopsis: { ar: w.synopsis.ar || w.synopsis.en, en: w.synopsis.en }
          };
          if (w.malId) clean.malId = w.malId;
          if (w.bannerUrl) clean.bannerUrl = w.bannerUrl;
          // Pre-fill prev/next links if available
          const prevLink = linksList.find(l => l.nextId === clean.id);
          const nextLink = linksList.find(l => l.prevId === clean.id);
          if (prevLink) clean.prevSeasonId = prevLink.prevId;
          if (nextLink) clean.nextSeasonId = nextLink.nextId;
          return {
            work: clean,
            selected: true,
            metaBadge: w._parentName
              ? `${w._relType === 'PREQUEL' ? (isAr ? 'سابق لـ' : 'Prequel to') : (isAr ? 'جزء من' : 'Season of')} ${w._parentName}`
              : (w.seasonLabel ? loc(w.seasonLabel) : ''),
            aniSrcEps: w._aniSrcEps || 0
          };
        });

        updateBulkImpProgressUI(isAr ? 'اكتمل فحص المواسم!' : 'Seasons ready!', 99);
        bulkImpPreviewQueue = prepared;

        if (autoSaveNow) {
          bulkImpBusy = false;
          bulkImpAbortCtrl = null;
          await commitBulkImportQueue();
          return;
        }
        showToast(isAr
          ? `🎞️ تم اكتشاف ${prepared.length} موسم/جزء ناقص جاهز للربط التلقائي! راجعها ثم اضغط اعتماد.`
          : `🎞️ Found ${prepared.length} missing seasons ready to link!`);
      } catch (err) {
        if (err && err.name === 'AbortError') {
          showToast(isAr ? 'تم إيقاف الفحص.' : 'Scan cancelled.');
        } else {
          logSiteError('Seasons Bulk Scan', (err && err.message) || 'Failed seasons scan');
          showToast(isAr ? 'تعذّر إكمال فحص المواسم — حاول مجدداً.' : 'Seasons scan failed — retry.', 'danger');
        }
      } finally {
        bulkImpBusy = false;
        bulkImpAbortCtrl = null;
        renderOwnerModal();
      }
    }


    // ---- DEDICATED MANGA & MANHWA IMPORTER: PULL SOURCE MANGA FOR EXISTING ANIME ----
    async function runOwnerPullMangaForExistingAnime(autoSaveNow = false) {
      if (bulkImpBusy) return;
      const isAr = state.lang === 'ar';
      const existingAnime = getAllManga({ includeHidden: true })
        .filter(w => w.format === 'anime' && Number(w.anilistId || 0) > 0)
        .sort((a, b) => (b.globalPop || b.pop || 0) - (a.globalPop || a.pop || 0));
      if (!existingAnime.length) {
        showToast(isAr ? 'لا توجد أنميات بـ AniList ID للفحص' : 'No anime with AniList IDs found', 'danger');
        return;
      }
      bulkImpBusy = true;
      bulkImpAbortCtrl = new AbortController();
      bulkImpPreviewQueue = [];
      bulkSeasonsPendingLinks = [];
      bulkImpProgressPct = 3;
      bulkImpProgressText = isAr ? `جاري فحص أصول المانجا والمانهوا لـ ${existingAnime.length} أنمي...` : `Scanning source manga/manhwa for ${existingAnime.length} anime...`;
      renderOwnerModal();

      try {
        const fp = buildExistingCatalogFingerprint();
        const maxPull = Math.max(10, Math.min(100, Number(bulkImpCount) || 50));
        const seedIds = existingAnime.slice(0, 120).map(a => Number(a.anilistId));
        const discovered = new Map();

        const query = `query ($ids: [Int]) {
          Page(perPage: 50) {
            media(id_in: $ids, type: ANIME) {
              id title { english romaji }
              relations {
                edges {
                  relationType
                  node {
                    id idMal type format countryOfOrigin status isAdult
                    startDate { year }
                    averageScore popularity
                    title { romaji english native }
                    synonyms genres
                    tags { name rank }
                    description(asHtml: false)
                    coverImage { extraLarge large }
                    bannerImage
                    staff(sort: RELEVANCE, perPage: 3) { edges { role node { name { full } } } }
                  }
                }
              }
            }
          }
        }`;

        const chunks = [];
        for (let i = 0; i < seedIds.length; i += 35) chunks.push(seedIds.slice(i, i + 35));

        for (let ci = 0; ci < chunks.length && discovered.size < maxPull; ci++) {
          if (bulkImpAbortCtrl.signal.aborted) throw new DOMException('Aborted', 'AbortError');
          updateBulkImpProgressUI(
            isAr ? `جاري استخراج أصول المانجا والمانهوا... (دفعة ${ci + 1}/${chunks.length} • عُثر على ${discovered.size})` : `Scanning source manga (${ci + 1}/${chunks.length} • found ${discovered.size})`,
            6 + Math.round(((ci + 1) / chunks.length) * 34)
          );
          let res = await fetch('https://graphql.anilist.co', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ query, variables: { ids: chunks[ci] } }),
            signal: bulkImpAbortCtrl.signal
          });
          if (res.status === 429) {
            await new Promise(r => setTimeout(r, 2200));
            res = await fetch('https://graphql.anilist.co', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
              body: JSON.stringify({ query, variables: { ids: chunks[ci] } }),
              signal: bulkImpAbortCtrl.signal
            });
          }
          if (!res.ok) continue;
          const json = await res.json();
          const list = json?.data?.Page?.media || [];
          for (const animeNode of list) {
            const parentName = animeNode?.title?.english || animeNode?.title?.romaji || '';
            const edges = animeNode?.relations?.edges || [];
            for (const ed of edges) {
              if (discovered.size >= maxPull) break;
              const node = ed?.node;
              if (!node || !node.id || node.isAdult || node.type !== 'MANGA' || node.format === 'NOVEL') continue;
              if (ed.relationType !== 'SOURCE' && ed.relationType !== 'ADAPTATION') continue;
              if (Array.isArray(node.genres) && node.genres.includes('Hentai')) continue;
              const fmt = node.countryOfOrigin === 'KR' ? 'manhwa' : 'manga';
              const enTitle = node.title?.english || node.title?.romaji || node.title?.native || '';
              const romTitle = node.title?.romaji || enTitle;
              if (!enTitle) continue;
              const enKey = 'print:' + normalizeArabic(enTitle);
              const romKey = 'print:' + normalizeArabic(romTitle);
              if (fp.anilistIds.has(Number(node.id)) || (node.idMal && fp.malIds.has(Number(node.idMal))) || fp.titleKeys.has(enKey) || fp.titleKeys.has(romKey) || discovered.has(Number(node.id))) continue;

              fp.anilistIds.add(Number(node.id));
              if (node.idMal) fp.malIds.add(Number(node.idMal));
              fp.titleKeys.add(enKey);
              fp.titleKeys.add(romKey);

              const staffEdges = Array.isArray(node.staff?.edges) ? node.staff.edges : [];
              const storyEdge = staffEdges.find(e => /story|original/i.test(String(e?.role || ''))) || staffEdges[0];
              const authorEn = storyEdge?.node?.name?.full || (fmt === 'manhwa' ? 'Manhwa Author' : 'Mangaka');
              const authorAr = latinToArabicPhonetic(authorEn) || authorEn;
              const year = node.startDate?.year || new Date().getFullYear();
              const score = node.averageScore ? Number((node.averageScore / 10).toFixed(2)) : 7.8;
              const popVal = Math.max(70, Math.min(99, Math.round(70 + Math.min(29, Math.log10(Math.max(10, node.popularity || 1000)) * 5.2))));

              discovered.set(Number(node.id), {
                id: `al-${fmt}-${node.id}`,
                anilistId: Number(node.id),
                malId: node.idMal ? Number(node.idMal) : undefined,
                format: fmt,
                status: mapAniListStatus(node.status),
                year,
                malScore: score,
                pop: popVal,
                globalPop: Number(node.popularity || 0),
                title: { ar: lookupFamousArTitle(node.title?.english || '', romTitle) || '', en: enTitle },
                author: { ar: authorAr, en: authorEn },
                synopsis: { ar: '', en: cleanSynopsisText(node.description || '', 340) || `${enTitle} (${year})` },
                genres: mapAniListGenres(node.genres, node.tags).slice(0, 6),
                coverUrl: sanitizeURL(node.coverImage?.extraLarge || node.coverImage?.large || ''),
                bannerUrl: sanitizeURL(node.bannerImage || ''),
                _romaji: romTitle,
                _native: node.title?.native || '',
                _synonyms: Array.isArray(node.synonyms) ? node.synonyms : [],
                _parentAnime: parentName
              });
            }
          }
          if (ci < chunks.length - 1) await new Promise(r => setTimeout(r, 340));
        }

        const gathered = Array.from(discovered.values()).sort((a, b) => (b.globalPop || 0) - (a.globalPop || 0));
        if (!gathered.length) {
          showToast(isAr ? '✅ جميع المانجا/المانهوا الأصلية للأنميات المفحوصة موجودة بالفعل في سايرو!' : '✅ All source manga/manhwa already exist!');
          return;
        }

        if (bulkImpTranslate) {
          const needTitleIdx = [];
          const needTitleItems = [];
          gathered.forEach((w, idx) => {
            if (!w.title.ar) { needTitleIdx.push(idx); needTitleItems.push({ en: w.title.en, romaji: w._romaji || '' }); }
          });
          if (needTitleItems.length) {
            updateBulkImpProgressUI(isAr ? `جاري ترجمة أسماء المانجا للعربية... (0/${needTitleItems.length})` : 'Translating manga titles...', 44);
            const arTitles = await translateTitlesBatchSmart(needTitleItems, (done, tot) => {
              updateBulkImpProgressUI(isAr ? `جاري ترجمة أسماء المانجا... (${done}/${tot})` : `Translating titles (${done}/${tot})`, 44 + Math.round((done / Math.max(1, tot)) * 18));
            }, bulkImpAbortCtrl.signal);
            needTitleIdx.forEach((wi, k) => { gathered[wi].title.ar = arTitles[k] || gathered[wi].title.en; });
          }
          const synTexts = gathered.map(w => w.synopsis.en || '');
          updateBulkImpProgressUI(isAr ? `جاري ترجمة الأوصاف للعربية... (0/${synTexts.length})` : 'Translating synopses...', 64);
          const arSyns = await translateBatchEnToAr(synTexts, (done, tot) => {
            updateBulkImpProgressUI(isAr ? `جاري ترجمة الأوصاف... (${done}/${tot})` : `Translating synopses (${done}/${tot})`, 64 + Math.round((done / Math.max(1, tot)) * 32));
          }, bulkImpAbortCtrl.signal);
          gathered.forEach((w, idx) => { w.synopsis.ar = (arSyns[idx] || '').trim() || w.synopsis.en; });
        } else {
          gathered.forEach(w => {
            if (!w.title.ar) w.title.ar = smartArabicTitleForWork(w.title.en, w._romaji || '') || w.title.en;
            w.synopsis.ar = w.synopsis.en;
          });
        }

        bulkImpPreviewQueue = gathered.map(w => {
          const aliases = buildSmartWorkAliases(w.title.ar, w.title.en, w._romaji, w._native, w._synonyms, w.author.en, w.author.ar);
          const clean = {
            id: w.id, anilistId: w.anilistId, format: w.format, status: w.status, year: w.year,
            malScore: w.malScore, pop: w.pop, globalPop: w.globalPop || 0,
            title: { ar: w.title.ar || w.title.en, en: w.title.en },
            author: { ar: w.author.ar || w.author.en, en: w.author.en },
            aliases, genres: w.genres, coverUrl: w.coverUrl, bannerUrl: w.bannerUrl,
            synopsis: { ar: w.synopsis.ar || w.synopsis.en, en: w.synopsis.en }
          };
          if (w.malId) clean.malId = w.malId;
          return {
            work: clean,
            selected: true,
            metaBadge: w._parentAnime ? (isAr ? `أصل أنمي ${w._parentAnime}` : `Source of ${w._parentAnime}`) : '',
            aniSrcEps: 0
          };
        });

        updateBulkImpProgressUI(isAr ? 'اكتمل فحص المانجا!' : 'Manga scan complete!', 99);
        if (autoSaveNow) {
          bulkImpBusy = false;
          bulkImpAbortCtrl = null;
          await commitBulkImportQueue();
          return;
        }
        showToast(isAr ? `📚 تم العثور على ${bulkImpPreviewQueue.length} مانجا/مانهوا أصلية لأنمياتك! راجعها واضغط اعتماد وحفظ.` : `📚 Found ${bulkImpPreviewQueue.length} source manga/manhwa!`);
      } catch (err) {
        if (err && err.name === 'AbortError') showToast(isAr ? 'تم إيقاف الفحص.' : 'Scan cancelled.');
        else {
          logSiteError('Pull Source Manga', (err && err.message) || 'Failed manga scan');
          showToast(isAr ? 'تعذّر إكمال جلب المانجا — حاول مجدداً.' : 'Manga scan failed — retry.', 'danger');
        }
      } finally {
        bulkImpBusy = false;
        bulkImpAbortCtrl = null;
        renderOwnerModal();
      }
    }

    let bulkImpCommitBusy = false;
    let bulkImpCommitPct = 0;
    let bulkImpCommitText = '';

    function updateBulkCommitProgressUI(text, pct) {
      bulkImpCommitText = text;
      bulkImpCommitPct = Math.max(0, Math.min(100, Math.round(pct || 0)));
      const tEl = document.getElementById('bulk-commit-progress-txt');
      const pEl = document.getElementById('bulk-commit-progress-pct');
      const fEl = document.getElementById('bulk-commit-progress-fill');
      if (tEl) tEl.textContent = bulkImpCommitText;
      if (pEl) pEl.textContent = bulkImpCommitPct + '%';
      if (fEl) fEl.style.width = bulkImpCommitPct + '%';
    }

    async function commitBulkImportQueue() {
      if (bulkImpCommitBusy) return;
      const isAr = state.lang === 'ar';
      const chosen = bulkImpPreviewQueue.filter(x => x && x.selected && x.work).map(x => x.work);
      if (!chosen.length) {
        showToast(isAr ? 'اختر عملاً واحداً على الأقل للحفظ' : 'Select at least one work to save', 'danger');
        return;
      }

      bulkImpCommitBusy = true;
      bulkImpCommitPct = 5;
      bulkImpCommitText = isAr ? 'جاري فحص التكرار وتجهيز الأعمال للحفظ...' : 'Checking duplicates & preparing works...';
      renderOwnerModal();
      try {
      const allCur = getAllManga({ includeHidden: true });
      const existingIds = new Set(allCur.map(w => w.id));
      const existingAlKeys = new Set(allCur.filter(w => Number(w.anilistId || 0) > 0).map(w => `${w.format === 'anime' ? 'anime' : 'print'}:${Number(w.anilistId)}`));
      const existingMalKeys = new Set(allCur.filter(w => Number(w.malId || 0) > 0).map(w => `${w.format === 'anime' ? 'anime' : 'print'}:${Number(w.malId)}`));
      const fresh = [];
      for (const w of chosen) {
        const fg = w.format === 'anime' ? 'anime' : 'print';
        const alK = Number(w.anilistId || 0) > 0 ? `${fg}:${Number(w.anilistId)}` : '';
        const malK = Number(w.malId || 0) > 0 ? `${fg}:${Number(w.malId)}` : '';
        if (existingIds.has(w.id) || (alK && existingAlKeys.has(alK)) || (malK && existingMalKeys.has(malK))) continue;
        existingIds.add(w.id);
        if (alK) existingAlKeys.add(alK);
        if (malK) existingMalKeys.add(malK);
        fresh.push(w);
      }
      if (!fresh.length) {
        bulkImpPreviewQueue = [];
        showToast(isAr ? 'جميع الأعمال المختارة موجودة بالفعل في سايرو.' : 'All selected works already exist.');
        return;
      }

      const accepted = [];
      if (isCatalogShardingAvailable()) {
        const maxTotal = CATALOG_SHARD_SIZE * CATALOG_MAX_SHARDS;
        const room = Math.max(0, maxTotal - customWorks.length);
        accepted.push(...fresh.slice(0, room));
      } else {
        let testList = customWorks.slice();
        for (const w of fresh) {
          const candidateList = [w].concat(testList);
          if (estimateCatalogCloudBytes(candidateList) > CLOUD_CATALOG_SAFE_LIMIT) break;
          testList = candidateList;
          accepted.push(w);
        }
      }
      if (!accepted.length) {
        showToast(isAr
          ? 'تجاوز الكتالوج السعة السحابية — احذف بعض الأعمال القديمة أولاً.'
          : 'Cloud catalog capacity reached — remove old works first.', 'danger', 8000);
        return;
      }

      const prevCustom = customWorks.slice();
      customWorks = accepted.concat(customWorks);
      invalidateMangaCache();
      // Auto-link prevSeasonId / nextSeasonId chains on existing catalog works too!
      if (Array.isArray(bulkSeasonsPendingLinks) && bulkSeasonsPendingLinks.length) {
        const acceptedIds = new Set(accepted.map(w => w.id));
        const allIds = new Set(getAllManga({ includeHidden: true }).map(w => w.id));
        if (!state.catalogOverrides) state.catalogOverrides = {};
        bulkSeasonsPendingLinks.forEach(lk => {
          if (!lk || !lk.prevId || !lk.nextId || !allIds.has(lk.prevId) || !allIds.has(lk.nextId)) return;
          if (!acceptedIds.has(lk.prevId) && !acceptedIds.has(lk.nextId)) return;
          const prevW = customWorks.find(w => w.id === lk.prevId);
          if (prevW) { if (!prevW.nextSeasonId) prevW.nextSeasonId = lk.nextId; }
          else {
            state.catalogOverrides[lk.prevId] = Object.assign({}, state.catalogOverrides[lk.prevId] || {}, { nextSeasonId: lk.nextId });
          }
          const nextW = customWorks.find(w => w.id === lk.nextId);
          if (nextW) { if (!nextW.prevSeasonId) nextW.prevSeasonId = lk.prevId; }
          else {
            state.catalogOverrides[lk.nextId] = Object.assign({}, state.catalogOverrides[lk.nextId] || {}, { prevSeasonId: lk.prevId });
          }
        });
        bulkSeasonsPendingLinks = [];
        saveState();
      }

      for (let wi = 0; wi < accepted.length; wi++) {
        const w = accepted[wi];
        try { await idbPut('customWorks', w); } catch {}
        if (w.anilistId && (w.coverUrl || w.globalPop)) {
          const prevC = coverCache[w.anilistId] || {};
          coverCache[w.anilistId] = { cover: w.coverUrl || prevC.cover || '', banner: w.bannerUrl || prevC.banner || '', popularity: w.globalPop || prevC.popularity || 0 };
        }
        if (wi % 4 === 0 || wi === accepted.length - 1) {
          updateBulkCommitProgressUI(
            isAr ? `جاري حفظ الأعمال محلياً... (${wi + 1} / ${accepted.length})` : `Saving locally... (${wi + 1}/${accepted.length})`,
            12 + Math.round(((wi + 1) / accepted.length) * 38)
          );
        }
      }
      try { localStorage.setItem(COVER_CACHE_KEY, JSON.stringify(coverCache)); } catch {}

      let cloudOk = true;
      if (isCloudOwner()) {
        updateBulkCommitProgressUI(isAr ? 'جاري المزامنة السحابية مع Firestore...' : 'Syncing shards to Firestore...', 54);
        cloudOk = await syncOwnerCatalogCloud((subPct, subMsg) => {
          updateBulkCommitProgressUI(subMsg, 54 + Math.round((subPct / 100) * 44));
        });
        if (!cloudOk) {
          customWorks = prevCustom;
          for (const w of accepted) { try { await idbDelete('customWorks', w.id); } catch {} }
          renderOwnerModal();
          return;
        }
      }

      bulkImpLastBatchIds = accepted.map(w => w.id);
      bulkImpPreviewQueue = [];
      renderCurrentView();
      renderOwnerModal();
      const skippedCap = fresh.length - accepted.length;
      showToast(skippedCap > 0
        ? (isAr ? `✅ تمت إضافة ${accepted.length} عمل بنجاح ومزامنتها سحابياً (توقفنا عند السعة القصوى وتخطينا ${skippedCap}).` : `✅ Added ${accepted.length} works (${skippedCap} skipped).`)
        : (isAr ? `✅ تمت إضافة ${accepted.length} عمل جديد بالعربي والإنجليزي والبحث الذكي ومزامنتها للجميع!` : `✅ Added & synced ${accepted.length} new works!`), undefined, 6000);
      } finally {
        bulkImpCommitBusy = false;
        renderOwnerModal();
      }
    }

    // ---- SMART DUPLICATE DETECTOR & SAFE MERGER (Zero False Positives on Seasons!) ----
    let ownerDupScanResults = null;

    function scoreWorkPriorityForKeep(w) {
      let s = 0;
      if (!w.isCustom) s += 1000;
      const manualEps = (state.animeEpisodes && Array.isArray(state.animeEpisodes[w.id])) ? state.animeEpisodes[w.id].length : 0;
      s += manualEps * 20;
      if (w.hasArabicSub === true) s += 50;
      if (w.malId) s += 15;
      if (w.anilistId) s += 15;
      if (w.prevSeasonId || w.nextSeasonId) s += 12;
      if (w.title && w.title.ar && /[\u0600-\u06FF]/.test(w.title.ar)) s += 8;
      if (w.synopsis && w.synopsis.ar && w.synopsis.ar.length > 30) s += 6;
      if (state.library && state.library[w.id]) s += 10;
      return s;
    }

    function scanCatalogDuplicates() {
      const all = getAllManga({ includeHidden: true });
      const groups = [];
      const visitedIdx = new Set();

      for (let i = 0; i < all.length; i++) {
        if (visitedIdx.has(i)) continue;
        const a = all[i];
        const fgA = a.format === 'anime' ? 'anime' : 'print';
        const alA = Number(a.anilistId || 0);
        const malA = Number(a.malId || 0);
        const titleEnA = normalizeArabic(loc(a.title, 'en'));
        const yearA = Number(a.year || 0);
        const matches = [{ work: a, idx: i, reasonAr: '', reasonEn: '' }];

        for (let j = i + 1; j < all.length; j++) {
          if (visitedIdx.has(j)) continue;
          const b = all[j];
          const fgB = b.format === 'anime' ? 'anime' : 'print';
          if (fgA !== fgB) continue;

          const alB = Number(b.anilistId || 0);
          const malB = Number(b.malId || 0);
          if (alA > 0 && alB > 0 && alA !== alB) continue;
          if (malA > 0 && malB > 0 && malA !== malB) continue;

          let reasonAr = '';
          let reasonEn = '';
          if (a.id === b.id) {
            reasonAr = 'تطابق تام في المعرّف (ID)';
            reasonEn = 'Exact same ID';
          } else if (alA > 0 && alA === alB) {
            reasonAr = `نفس معرّف AniList (#${alA})`;
            reasonEn = `Same AniList ID (#${alA})`;
          } else if (malA > 0 && malA === malB) {
            reasonAr = `نفس معرّف MAL (#${malA})`;
            reasonEn = `Same MAL ID (#${malA})`;
          } else {
            const titleEnB = normalizeArabic(loc(b.title, 'en'));
            const yearB = Number(b.year || 0);
            if (titleEnA.length >= 4 && titleEnA === titleEnB && yearA > 0 && yearA === yearB) {
              reasonAr = `نفس الاسم الإنجليزي وسنة الإصدار (${yearA})`;
              reasonEn = `Identical English title & year (${yearA})`;
            }
          }

          if (reasonAr) matches.push({ work: b, idx: j, reasonAr, reasonEn });
        }

        if (matches.length > 1) {
          matches.forEach(m => visitedIdx.add(m.idx));
          matches.sort((x, y) => scoreWorkPriorityForKeep(y.work) - scoreWorkPriorityForKeep(x.work));
          const keep = matches[0].work;
          const drops = matches.slice(1).filter(x => x.work.isCustom);
          if (drops.length) {
            groups.push({
              keep,
              drops: drops.map(d => ({
                work: d.work,
                reasonAr: d.reasonAr || 'تطابق كامل',
                reasonEn: d.reasonEn || 'Exact match'
              }))
            });
          }
        }
      }
      return groups;
    }

    function ownerRunDuplicateScan() {
      const isAr = state.lang === 'ar';
      ownerDupScanResults = scanCatalogDuplicates();
      renderOwnerModal();
      if (!ownerDupScanResults.length) {
        showToast(isAr ? '✅ فحص التكرار اكتمل: مكتبة سايرو نظيفة 100% ولا يوجد أي عمل مكرر!' : '✅ Scan complete: 0 duplicates found!', undefined, 5500);
      } else {
        const totalDrops = ownerDupScanResults.reduce((s, g) => s + g.drops.length, 0);
        showToast(isAr ? `🔍 تم العثور على ${totalDrops} نسخة مكررة مؤكدة — راجعها واضغط دمج وحذف.` : `🔍 Found ${totalDrops} duplicate(s) — review below.`, undefined, 6000);
      }
    }

    function ownerDismissDuplicateScan() {
      ownerDupScanResults = null;
      renderOwnerModal();
    }

    async function ownerCleanAllDetectedDuplicates() {
      const isAr = state.lang === 'ar';
      if (!Array.isArray(ownerDupScanResults) || !ownerDupScanResults.length) return;
      const customDropIds = new Set();
      const customExactIdxDrop = new Set();

      for (const grp of ownerDupScanResults) {
        const keepId = grp.keep.id;
        for (const d of grp.drops) {
          const dropId = d.work.id;
          if (dropId === keepId) {
            let seenKeep = false;
            customWorks.forEach((cw, ci) => {
              if (cw && cw.id === keepId) {
                if (!seenKeep) seenKeep = true;
                else customExactIdxDrop.add(ci);
              }
            });
          } else {
            const dropEps = (state.animeEpisodes && Array.isArray(state.animeEpisodes[dropId])) ? state.animeEpisodes[dropId] : [];
            if (dropEps.length) {
              if (!state.animeEpisodes) state.animeEpisodes = {};
              const keepEps = Array.isArray(state.animeEpisodes[keepId]) ? state.animeEpisodes[keepId].slice() : [];
              const keepNums = new Set(keepEps.map(e => Number(e.number)));
              dropEps.forEach(ep => { if (!keepNums.has(Number(ep.number))) keepEps.push(ep); });
              keepEps.sort((a, b) => Number(a.number) - Number(b.number));
              state.animeEpisodes[keepId] = keepEps;
              delete state.animeEpisodes[dropId];
              if (state.animeEpisodeCounts) {
                state.animeEpisodeCounts[keepId] = keepEps.length;
                delete state.animeEpisodeCounts[dropId];
              }
              await syncAnimeEpisodesCloud(keepId);
            }
            if (d.work.hasArabicSub === true && grp.keep.hasArabicSub !== true) {
              if (!state.catalogOverrides) state.catalogOverrides = {};
              state.catalogOverrides[keepId] = Object.assign({}, state.catalogOverrides[keepId] || {}, { hasArabicSub: true });
            }
            if (state.library && state.library[dropId]) {
              if (!state.library[keepId]) state.library[keepId] = state.library[dropId];
              delete state.library[dropId];
            }
            customDropIds.add(dropId);
          }
        }
      }

      const beforeLen = customWorks.length;
      customWorks = customWorks.filter((cw, idx) => cw && !customDropIds.has(cw.id) && !customExactIdxDrop.has(idx));
      const removedCount = beforeLen - customWorks.length;
      invalidateMangaCache();

      for (const did of customDropIds) {
        try { await idbDelete('customWorks', did); } catch {}
      }
      saveState();
      await syncOwnerCatalogCloud();
      ownerDupScanResults = [];
      renderCurrentView();
      renderOwnerModal();
      showToast(isAr
        ? `🧹 تم تنظيف ودمج ${removedCount} نسخة مكررة بأمان ومزامنة الكتالوج! (المواسم والأجزاء لم تُمسّ)`
        : `🧹 Safely merged & removed ${removedCount} duplicate(s)!`, undefined, 6500);
    }

    // ---- SMART ARABIC TITLE AUDITOR & FIXER (v99 — REAL TRANSLATION + GIBBERISH DETECTOR + PROGRESS) ----
    let ownerTitleFixResults = null;
    let ownerTitleFixBusy = false;
    let ownerTitleFixPct = 0;
    let ownerTitleFixText = '';

    function updateTitleFixProgressUI(text, pct) {
      ownerTitleFixText = text;
      ownerTitleFixPct = Math.max(0, Math.min(100, Math.round(pct || 0)));
      const tEl = document.getElementById('title-fix-progress-txt');
      const pEl = document.getElementById('title-fix-progress-pct');
      const fEl = document.getElementById('title-fix-progress-fill');
      if (tEl) tEl.textContent = ownerTitleFixText;
      if (pEl) pEl.textContent = ownerTitleFixPct + '%';
      if (fEl) fEl.style.width = ownerTitleFixPct + '%';
    }

    function isBadMachineTranslatedArTitle(curAr, enTitle) {
      const ar = String(curAr || '').trim();
      const en = String(enTitle || '').trim();
      if (!ar || !en) return false;
      if (/(?:^|\s)(?:ياو|أري|دويس|فات\s+ستاي|هيفينس\s+فيل|بوتيرفلي|فينتورينغ|راينكارناتيد|ماغيكال|إينديكس|تراوبليس|أورديناري|بيوبل|فروم\s+مي|ديفيد\s+باي|الأخير\s+آرك|سيسون|اوب|سبيسيال|دونجيون|سيرتشينج|هيربس|ديسيرتيد|ايسلاند|فايتينج|تشامبيون\s+رواد)(?:\s|$)/.test(ar)) return true;
      if (/\d+\.\d+/.test(en) && /\d+\s+\d+/.test(ar) && !/\d+\.\d+/.test(ar)) return true;
      if (/(?:^|\s)(?:أوف\s+أ|آز\s+أ|إن\s+أ|فور\s+أ|تو\s+أ|أ\s+سيرتاين|أ\s+سيستر|دريم\s+أوف)(?:\s|$)/.test(ar)) return true;
      const arWords = ar.split(/\s+/).filter(Boolean);
      const phoneticStopWords = new Set(['أوف','ذا','أون','إن','تو','فور','فروم','آند','أ','آن','آز','نوت','ماي','باي','أوت','ويذ','إت','إز','دويس','ياو','أري']);
      let stopHits = 0;
      for (const w of arWords) { if (phoneticStopWords.has(w)) stopHits++; }
      if (stopHits >= 2 && looksLikeEnglishSentenceTitle(en)) return true;
      if (/^my/i.test(en) && /بلدي/.test(ar)) return true;
      if (/up/i.test(en) && /متابعة/.test(ar)) return true;
      if (/darling/i.test(en) && /اللباس/.test(ar)) return true;
      if (/season/i.test(en) && !/الموسم|سيزون/.test(ar) && /سيسون|فصل/.test(ar)) return true;
      if (!/[؀-ۿ]/.test(ar) && /[a-zA-Z]{3,}/.test(ar)) return true;
      return false;
    }

    async function ownerRunTitleFixScan() {
      if (ownerTitleFixBusy) return;
      const isAr = state.lang === 'ar';
      ownerTitleFixBusy = true;
      ownerTitleFixPct = 6;
      ownerTitleFixText = isAr ? 'جاري فحص أسماء جميع الأعمال في الكتالوج...' : 'Auditing all catalog titles...';
      ownerTitleFixResults = null;
      renderOwnerModal();

      try {
        const all = getAllManga({ includeHidden: true });
        const franchiseCleanBase = new Map();
        all.forEach(w => {
          const en = loc(w.title, 'en');
          const fKey = extractWorkFranchiseKey(w);
          const curAr = loc(w.title, 'ar');
          const curated = lookupFamousArTitle(en, '');
          if (curated) {
            const baseClean = curated.replace(/\s*—\s*(?:الموسم|الجزء|الفيلم|أوفا|حلقة خاصة|الآرك).*$/, '').trim();
            if (fKey && baseClean) franchiseCleanBase.set(fKey, baseClean);
          } else if (fKey && !franchiseCleanBase.has(fKey) && extractWorkSeasonRank(w) === 1 && curAr && !isBadMachineTranslatedArTitle(curAr, en)) {
            if (!w.isCustom) {
              const baseClean = curAr.replace(/\s*—\s*(?:الموسم|الجزء).*$/, '').trim();
              if (baseClean) franchiseCleanBase.set(fKey, baseClean);
            }
          }
        });

        const directProposals = [];
        const needLiveTranslate = [];

        for (const w of all) {
          if (!w.isCustom) continue;
          const curAr = String(loc(w.title, 'ar') || '').trim();
          const en = String(loc(w.title, 'en') || '').trim();
          if (!en) continue;

          const curIsBad = isBadMachineTranslatedArTitle(curAr, en);
          const curated = lookupFamousArTitle(en, '');

          if (curated && normalizeArabic(curated) !== normalizeArabic(curAr)) {
            if (curIsBad || !curAr || curated.length <= curAr.length + 14) {
              directProposals.push({
                id: w.id, en, oldAr: curAr, newAr: curated.trim(),
                reasonAr: 'الاسم العربي المشهور المعتمد', reasonEn: 'Curated official Arabic title', selected: true
              });
            }
          } else if (curIsBad) {
            needLiveTranslate.push({ work: w, curAr, en });
          } else {
            let patched = curAr
              .replace(/\s*سيسون\s*(\d+)/g, ' — الموسم $1')
              .replace(/سيسون/g, 'سيزون')
              .replace(/الأخير\s+آرك/g, 'الآرك الأخير')
              .replace(/\s*اوب\s+/g, ' أب ');
            if (patched !== curAr) {
              directProposals.push({
                id: w.id, en, oldAr: curAr, newAr: patched.trim(),
                reasonAr: 'تصحيح صياغة عربية', reasonEn: 'Fixed Arabic phrasing', selected: true
              });
            }
          }
        }

        if (needLiveTranslate.length) {
          updateTitleFixProgressUI(
            isAr ? `تم رصد ${needLiveTranslate.length} اسماً غير منطقي — جاري ترجمتها للعربية بدقة...` : `Translating ${needLiveTranslate.length} awkward titles...`,
            20
          );
          const trTitles = await translateTitlesBatchSmart(
            needLiveTranslate.map(x => ({ en: x.en, romaji: '' })),
            (done, tot) => {
              updateTitleFixProgressUI(
                isAr ? `جاري تصحيح وترجمة الأسماء... (${done} / ${tot})` : `Translating titles (${done}/${tot})`,
                20 + Math.round((done / Math.max(1, tot)) * 75)
              );
            }
          );
          for (let i = 0; i < needLiveTranslate.length; i++) {
            const { work, curAr, en } = needLiveTranslate[i];
            let candidate = (trTitles[i] || '').trim();
            const fKey = extractWorkFranchiseKey(work);
            const sp = splitTitleAndSeasonSuffix(en);
            if (!candidate || isBadMachineTranslatedArTitle(candidate, en)) {
              if (fKey && franchiseCleanBase.has(fKey)) {
                candidate = franchiseCleanBase.get(fKey) + sp.suffixAr;
              }
            }
            if (candidate && candidate !== curAr) {
              directProposals.push({
                id: work.id, en, oldAr: curAr, newAr: candidate,
                reasonAr: 'ترجمة عربية طبيعية بدلاً من النطق المشوّه',
                reasonEn: 'Natural Arabic translation replacing garbled phonetic title',
                selected: true
              });
            }
          }
        }

        ownerTitleFixResults = directProposals;
        updateTitleFixProgressUI(isAr ? 'اكتمل الفحص!' : 'Audit complete!', 100);
        if (!ownerTitleFixResults.length) {
          showToast(isAr ? '✅ جميع أسماء الأعمال في سايرو سليمة ومنطقية ولا تحتاج تعديلاً!' : '✅ All titles look clean and accurate!', undefined, 5500);
        } else {
          showToast(isAr ? `✨ تم رصد ${ownerTitleFixResults.length} اسماً غير منطقي وتجهيز تصحيحها — راجعها واضغط تطبيق وحفظ.` : `✨ Found ${ownerTitleFixResults.length} titles to fix — review below.`, undefined, 6000);
        }
      } catch (err) {
        logSiteError('Title Fix Scan', (err && err.message) || 'Scan failed');
        showToast(isAr ? 'تعذّر إكمال فحص الأسماء — حاول مجدداً' : 'Title audit failed — retry', 'danger');
      } finally {
        ownerTitleFixBusy = false;
        renderOwnerModal();
      }
    }

    function ownerToggleAllTitleFix(selectAll) {
      if (!Array.isArray(ownerTitleFixResults)) return;
      ownerTitleFixResults.forEach(item => { if (item) item.selected = Boolean(selectAll); });
      renderOwnerModal();
    }

    function ownerToggleTitleFixItem(idx) {
      if (!Array.isArray(ownerTitleFixResults) || !ownerTitleFixResults[idx]) return;
      ownerTitleFixResults[idx].selected = !ownerTitleFixResults[idx].selected;
      renderOwnerModal();
    }

    function ownerEditTitleFixValue(idx, val) {
      if (!Array.isArray(ownerTitleFixResults) || !ownerTitleFixResults[idx]) return;
      ownerTitleFixResults[idx].newAr = String(val || '');
    }

    function ownerDismissTitleFixScan() {
      ownerTitleFixResults = null;
      renderOwnerModal();
    }

    async function ownerApplyTitleFixes() {
      if (ownerTitleFixBusy) return;
      const isAr = state.lang === 'ar';
      if (!Array.isArray(ownerTitleFixResults)) return;
      const chosen = ownerTitleFixResults.filter(x => x && x.selected && x.newAr && x.newAr.trim());
      if (!chosen.length) {
        showToast(isAr ? 'اختر اسماً واحداً على الأقل للتطبيق' : 'Select at least one title to apply', 'danger');
        return;
      }

      ownerTitleFixBusy = true;
      ownerTitleFixPct = 8;
      ownerTitleFixText = isAr ? `جاري تطبيق التعديلات على ${chosen.length} عمل...` : `Applying ${chosen.length} fixes...`;
      renderOwnerModal();

      try {
        let updatedCount = 0;
        for (let i = 0; i < chosen.length; i++) {
          const item = chosen[i];
          const cleanNewAr = item.newAr.trim();
          const cw = customWorks.find(w => w && w.id === item.id);
          if (cw) {
            cw.title = Object.assign({}, cw.title || {}, { ar: cleanNewAr });
            const existingAliases = Array.isArray(cw.aliases) ? cw.aliases : [];
            cw.aliases = buildSmartWorkAliases(
              cleanNewAr,
              cw.title.en || item.en,
              '',
              '',
              existingAliases,
              (cw.author && cw.author.en) || '',
              (cw.author && cw.author.ar) || ''
            );
            try { await idbPut('customWorks', cw); } catch {}
            updatedCount++;
          } else {
            if (!state.catalogOverrides) state.catalogOverrides = {};
            const prevOv = state.catalogOverrides[item.id] || {};
            state.catalogOverrides[item.id] = Object.assign({}, prevOv, {
              title: Object.assign({}, prevOv.title || {}, { ar: cleanNewAr })
            });
            updatedCount++;
          }
          if (i % 5 === 0 || i === chosen.length - 1) {
            updateTitleFixProgressUI(
              isAr ? `جاري حفظ الأسماء المعدّلة محلياً... (${i + 1} / ${chosen.length})` : `Saving fixes locally (${i + 1}/${chosen.length})`,
              10 + Math.round(((i + 1) / chosen.length) * 42)
            );
          }
        }

        invalidateMangaCache();
        saveState();
        updateTitleFixProgressUI(isAr ? 'جاري المزامنة السحابية مع Firestore...' : 'Syncing to cloud...', 56);
        await syncOwnerCatalogCloud((subPct, subMsg) => {
          updateTitleFixProgressUI(subMsg, 56 + Math.round((subPct / 100) * 42));
        });
        ownerTitleFixResults = [];
        renderCurrentView();
        showToast(isAr
          ? `✨ تم تصحيح ${updatedCount} اسماً وتحديث كلمات البحث ومزامنتها لجميع المستخدمين!`
          : `✨ Fixed ${updatedCount} titles & synced to cloud!`, undefined, 6500);
      } finally {
        ownerTitleFixBusy = false;
        renderOwnerModal();
      }
    }

    async function undoLastBulkImportBatch() {
      const isAr = state.lang === 'ar';
      if (!bulkImpLastBatchIds.length) return;
      const dropSet = new Set(bulkImpLastBatchIds);
      const removedCnt = customWorks.filter(w => dropSet.has(w.id)).length;
      customWorks = customWorks.filter(w => !dropSet.has(w.id));
      for (const id of bulkImpLastBatchIds) {
        try { await idbDelete('customWorks', id); } catch {}
      }
      bulkImpLastBatchIds = [];
      await syncOwnerCatalogCloud();
      renderCurrentView();
      renderOwnerModal();
      showToast(isAr ? `↩ تم التراجع وحذف آخر دفعة (${removedCnt} عمل) بنجاح.` : `↩ Undid last batch (${removedCnt} works removed).`);
    }

    let ownerSingleFetchedExtra = null;

    async function autoFetchManga() {
      const raw = document.getElementById('owner-fetch-input').value.trim();
      if (!raw) return;
      const btn = document.getElementById('owner-fetch-btn');
      btn.disabled = true; btn.textContent = t('fetching');
      const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 14000);
      try {
        let resObj = null;
        const mal = raw.match(/myanimelist\.net\/(anime|manga)\/(\d+)/i);
        if (mal) {
          try {
            const r = await fetch(`https://api.jikan.moe/v4/${mal[1].toLowerCase()}/${mal[2]}`, { signal: ctrl.signal });
            if (r.ok) {
              const d = (await r.json()).data;
              if (d) {
                const stLow = (d.status || '').toLowerCase();
                resObj = {
                  titleEn: d.title_english || d.title,
                  romaji: d.title || '',
                  native: d.title_japanese || '',
                  synonyms: Array.isArray(d.title_synonyms) ? d.title_synonyms : [],
                  cover: d.images?.jpg?.large_image_url || '',
                  banner: '',
                  author: d.authors?.[0]?.name || d.studios?.[0]?.name || 'Author',
                  score: d.score || 8.5,
                  year: d.year || (d.published?.prop?.from?.year) || (d.aired?.prop?.from?.year) || new Date().getFullYear(),
                  syn: cleanSynopsisText(d.synopsis || '', 340),
                  status: stLow.includes('finish') ? 'completed' : (stLow.includes('hiatus') ? 'hiatus' : 'ongoing'),
                  format: mal[1].toLowerCase() === 'anime' ? 'anime' : ((d.type || '').toLowerCase() === 'manhwa' ? 'manhwa' : 'manga'),
                  genres: mapAniListGenres((d.genres || []).map(g => g.name), []),
                  malId: Number(mal[2])
                };
              }
            }
          } catch {}
        }
        if (!resObj) {
          const wantAnime = (document.getElementById('om-format')?.value === 'anime');
          const q = `query ($s: String) { Media(search: $s, type: ${wantAnime ? 'ANIME' : 'MANGA'}) { id idMal countryOfOrigin startDate { year } title { english romaji native } synonyms genres tags { name rank } coverImage { extraLarge large } bannerImage averageScore status description(asHtml: false) studios(isMain: true) { nodes { name } } staff(sort: RELEVANCE, perPage: 2) { edges { role node { name { full } } } } } }`;
          const r2 = await fetch('https://graphql.anilist.co', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: q, variables: { s: raw } }), signal: ctrl.signal });
          if (r2.ok) {
            const d2 = (await r2.json())?.data?.Media;
            if (d2) {
              const fmt = wantAnime ? 'anime' : (d2.countryOfOrigin === 'KR' ? 'manhwa' : 'manga');
              const authorEn = wantAnime
                ? (d2.studios?.nodes?.[0]?.name || 'Anime Studio')
                : (d2.staff?.edges?.[0]?.node?.name?.full || 'Author');
              resObj = {
                anilistId: d2.id,
                malId: d2.idMal || undefined,
                titleEn: d2.title?.english || d2.title?.romaji || raw,
                romaji: d2.title?.romaji || '',
                native: d2.title?.native || '',
                synonyms: Array.isArray(d2.synonyms) ? d2.synonyms : [],
                cover: d2.coverImage?.extraLarge || d2.coverImage?.large || '',
                banner: d2.bannerImage || '',
                author: authorEn,
                score: d2.averageScore ? (d2.averageScore / 10).toFixed(2) : 8.5,
                year: d2.startDate?.year || new Date().getFullYear(),
                syn: cleanSynopsisText(d2.description || '', 340),
                status: mapAniListStatus(d2.status),
                format: fmt,
                genres: mapAniListGenres(d2.genres, d2.tags)
              };
            }
          }
        }
        if (!resObj) throw new Error('NF');

        let arTitle = smartArabicTitleForWork(resObj.titleEn, resObj.romaji) || resObj.titleEn;
        const arSyn = resObj.syn ? ((await translateSingleEnToAr(resObj.syn, ctrl.signal)) || resObj.syn) : '';

        ownerSingleFetchedExtra = {
          anilistId: resObj.anilistId,
          malId: resObj.malId,
          bannerUrl: sanitizeURL(resObj.banner || ''),
          genres: resObj.genres && resObj.genres.length ? resObj.genres : ['action', 'fantasy'],
          aliases: buildSmartWorkAliases(arTitle, resObj.titleEn, resObj.romaji, resObj.native, resObj.synonyms, resObj.author, latinToArabicPhonetic(resObj.author))
        };

        document.getElementById('om-title-ar').value = arTitle;
        document.getElementById('om-title-en').value = resObj.titleEn;
        document.getElementById('om-cover').value = sanitizeURL(resObj.cover);
        document.getElementById('om-author').value = resObj.author;
        document.getElementById('om-score').value = resObj.score;
        const yrEl = document.getElementById('om-year');
        if (yrEl && resObj.year) yrEl.value = resObj.year;
        const stEl = document.getElementById('om-status');
        if (stEl && resObj.status) stEl.value = resObj.status;
        const fmtEl = document.getElementById('om-format');
        if (fmtEl && resObj.format) fmtEl.value = resObj.format;
        document.getElementById('om-syn-ar').value = arSyn;
        document.getElementById('om-syn-en').value = resObj.syn;
        showToast(t('fetchSuccess'));
      } catch { showToast(t('fetchFail'), 'danger'); }
      finally { clearTimeout(timer); btn.disabled = false; btn.textContent = t('fetchBtn'); }
    }

    async function saveOwnerWork(e) {
      e.preventDefault();
      const titleAr = document.getElementById('om-title-ar').value.trim();
      const titleEn = document.getElementById('om-title-en').value.trim();
      const authorRaw = document.getElementById('om-author').value.trim() || 'Unknown';
      const fmt = document.getElementById('om-format').value;
      const ex = ownerSingleFetchedExtra || {};
      const authorAr = fmt === 'anime' ? `استوديو ${authorRaw}` : (latinToArabicPhonetic(authorRaw) || authorRaw);
      const aliases = (Array.isArray(ex.aliases) && ex.aliases.length)
        ? ex.aliases
        : buildSmartWorkAliases(titleAr, titleEn, '', '', [], authorRaw, authorAr);

      const w = {
        id: 'custom-' + Date.now(),
        format: fmt,
        status: document.getElementById('om-status')?.value || 'ongoing',
        year: Number(document.getElementById('om-year')?.value) || new Date().getFullYear(),
        malScore: Number(document.getElementById('om-score').value) || 8.5, pop: 90,
        title: { ar: titleAr, en: titleEn },
        author: { ar: authorAr, en: authorRaw },
        aliases,
        genres: (Array.isArray(ex.genres) && ex.genres.length) ? ex.genres : ['action', 'fantasy'],
        coverUrl: sanitizeURL(document.getElementById('om-cover').value),
        synopsis: { ar: document.getElementById('om-syn-ar').value.trim(), en: document.getElementById('om-syn-en').value.trim() }
      };
      if (ex.anilistId) w.anilistId = ex.anilistId;
      if (ex.malId) w.malId = ex.malId;
      if (ex.bannerUrl) w.bannerUrl = ex.bannerUrl;
      ownerSingleFetchedExtra = null;

      customWorks = [w].concat(customWorks.filter(x => x.id !== w.id));
      try { await idbPut('customWorks', w); } catch {}
      scheduleOwnerCatalogSync();
      showToast(t('saveWorkBtn')); renderOwnerModal(); renderCurrentView();
    }

    async function handleOwnerChFiles(e) {
      const files = Array.from(e.target.files || []);
      const pdf = files.find(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
      if (pdf && ensurePdfWorker()) {
        ownerPdfDoc = await window.pdfjsLib.getDocument({ data: await pdf.arrayBuffer() }).promise;
        ownerImgFiles = [];
        document.getElementById('och-pdf-range').classList.remove('hidden');
        document.getElementById('och-pdf-range').classList.add('grid');
        document.getElementById('och-to').value = Math.min(ownerPdfDoc.numPages, 25);
        document.getElementById('och-status').textContent = `PDF: ${ownerPdfDoc.numPages} ${t('page')}`;
      } else {
        ownerPdfDoc = null;
        ownerImgFiles = files.filter(f => f.type.startsWith('image/')).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        document.getElementById('och-status').textContent = `${ownerImgFiles.length} ${t('page')}`;
      }
    }

    let ownerChapterSaving = false;
    const cloudSyncedChapterIds = new Set();

    function encodeCanvasUnderLimit(canvas, maxChars = 340000) {
      let curCanvas = canvas;
      const qualities = [0.78, 0.66, 0.54, 0.42];
      for (const q of qualities) {
        const out = curCanvas.toDataURL('image/jpeg', q);
        if (out.length <= maxChars) return out;
      }
      const c2 = document.createElement('canvas');
      c2.width = Math.max(1, Math.round(curCanvas.width * 0.72));
      c2.height = Math.max(1, Math.round(curCanvas.height * 0.72));
      c2.getContext('2d').drawImage(curCanvas, 0, 0, c2.width, c2.height);
      return c2.toDataURL('image/jpeg', 0.58);
    }

    function compressChapterImageFile(file, maxW = 1080, maxChars = 340000) {
      return new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => {
          const img = new Image();
          img.onload = () => {
            const ratio = Math.min(1, maxW / Math.max(1, img.width));
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(img.width * ratio));
            c.height = Math.max(1, Math.round(img.height * ratio));
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            resolve(encodeCanvasUnderLimit(c, maxChars));
          };
          img.onerror = () => resolve(fr.result);
          img.src = fr.result;
        };
        fr.onerror = () => reject(new Error('READ_ERR'));
        fr.readAsDataURL(file);
      });
    }

    function setOwnerChUploadUI(busy, statusText, pct) {
      const btn = document.getElementById('och-save-btn');
      const st = document.getElementById('och-status');
      const pWrap = document.getElementById('och-progress-wrap');
      const pFill = document.getElementById('och-progress-fill');
      if (btn) {
        btn.disabled = busy;
        btn.classList.toggle('opacity-65', busy);
        btn.classList.toggle('cursor-wait', busy);
        btn.textContent = busy ? (statusText || (state.lang === 'ar' ? '⏳ جاري الحفظ والرفع...' : '⏳ Saving & uploading...')) : (state.lang === 'ar' ? 'حفظ الفصل ورفعه للسحابة ☁️' : 'Save & Publish Chapter ☁️');
      }
      if (st && statusText) st.textContent = statusText;
      if (pWrap && pFill) {
        if (busy && typeof pct === 'number') {
          pWrap.classList.remove('hidden');
          pFill.style.width = `${Math.max(4, Math.min(100, Math.round(pct)))}%`;
        } else if (!busy) {
          pWrap.classList.add('hidden');
          pFill.style.width = '0%';
        }
      }
    }

    async function saveOwnerChapter() {
      if (ownerChapterSaving) return;
      const isAr = state.lang === 'ar';
      const mangaId = document.getElementById('och-manga').value;
      const number = Number(document.getElementById('och-num').value) || 1;
      const title = document.getElementById('och-title').value.trim();
      const lang = document.getElementById('och-lang').value;
      const rawUrlsVal = (document.getElementById('och-urls')?.value || '').trim();
      if (rawUrlsVal.startsWith('SAYRO_MANGA_V1:') || (rawUrlsVal.startsWith('{') && rawUrlsVal.includes('"k":"mg"'))) {
        document.getElementById('och-urls').value = '';
        ownerLoadMangaBridgeFromText(rawUrlsVal);
        return;
      }
      const urlLines = rawUrlsVal.split('\n').map(sanitizeURL).filter(Boolean);

      ownerChapterSaving = true;
      setOwnerChUploadUI(true, isAr ? '⏳ جاري تجهيز الفصل...' : '⏳ Preparing chapter...', 5);
      try {
        let pages = [];
        if (ownerPdfDoc) {
          const s = Math.max(1, Number(document.getElementById('och-from').value) || 1);
          const e = Math.min(ownerPdfDoc.numPages, Math.max(s, Number(document.getElementById('och-to').value) || s), s + 60);
          const total = e - s + 1;
          for (let p = s; p <= e; p++) {
            const done = p - s + 1;
            setOwnerChUploadUI(true, isAr ? `⏳ جاري تحويل الصفحات (${done} / ${total})...` : `⏳ Converting pages (${done} / ${total})...`, 5 + (done / total) * 45);
            const pg = await ownerPdfDoc.getPage(p);
            const vp0 = pg.getViewport({ scale: 1 });
            const vp = pg.getViewport({ scale: Math.min(1.5, 1080 / vp0.width) });
            const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
            await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
            pages.push(encodeCanvasUnderLimit(c, 340000));
            await new Promise(r => setTimeout(r, 0));
          }
        } else if (ownerImgFiles.length) {
          const total = ownerImgFiles.length;
          for (let i = 0; i < total; i++) {
            setOwnerChUploadUI(true, isAr ? `⏳ جاري ضغط الصور (${i + 1} / ${total})...` : `⏳ Compressing images (${i + 1} / ${total})...`, 5 + ((i + 1) / total) * 45);
            pages.push(await compressChapterImageFile(ownerImgFiles[i], 1080, 340000));
          }
        } else if (urlLines.length) { pages = urlLines; }

        if (!pages.length) {
          showToast(isAr ? 'اختر ملف PDF أو صوراً أو أضف روابط صفحات أولاً' : 'Add PDF, images, or URLs first', 'danger');
          return;
        }

        const newChObj = {
          id: `${mangaId}_${lang}_${number}_${Date.now()}`,
          mangaId, number, title, lang, pages, pageCount: pages.length,
          cloudSynced: false, createdAt: Date.now()
        };
        setOwnerChUploadUI(true, isAr ? '💾 جاري الحفظ المحلي...' : '💾 Saving locally...', 55);
        await idbPut('chapters', newChObj);

        setOwnerChUploadUI(true, isAr ? '☁️ جاري رفع الفصل للسحابة للجميع...' : '☁️ Publishing to cloud...', 60);
        const cloudRes = await syncChapterCloud(newChObj, (step, total) => {
          setOwnerChUploadUI(true, isAr ? `☁️ جاري رفع الأجزاء للسحابة (${step} / ${total})...` : `☁️ Uploading chunks (${step} / ${total})...`, 60 + (step / Math.max(1, total)) * 38);
        });

        if (cloudRes && cloudRes.ok) {
          newChObj.cloudSynced = true;
          cloudSyncedChapterIds.add(newChObj.id);
          await idbPut('chapters', newChObj);
          ownerPdfDoc = null;
          ownerImgFiles = [];
          await refreshChapterCounts();
          showToast(isAr ? `✅ تم رفع الفصل ${number} بنجاح وسيظهر الآن لجميع المستخدمين!` : `✅ Chapter ${number} published to cloud for all users!`, undefined, 5500);
        } else {
          await refreshChapterCounts();
          const reason = (cloudRes && cloudRes.error) ? ` (${cloudRes.error})` : '';
          showToast(isAr
            ? `⚠️ حُفظ الفصل محلياً على جهازك فقط وتعذر رفعه للسحابة${reason} — اضغط زر ☁️ بجانبه لإعادة المحاولة.`
            : `⚠️ Saved locally only; cloud publish failed${reason} — tap ☁️ next to it to retry.`, 'danger', 8500);
        }
        renderOwnerModal(); renderCurrentView();
      } catch (err) {
        logSiteError('SaveChapter', (err && (err.code || err.message)) || 'Failed to save chapter');
        showToast(isAr ? 'حدث خطأ أثناء حفظ الفصل — حاول مجدداً' : 'Error saving chapter', 'danger');
      } finally {
        ownerChapterSaving = false;
        setOwnerChUploadUI(false, '', 0);
      }
    }

    async function resyncOwnerChapter(chId) {
      if (ownerChapterSaving) return;
      const isAr = state.lang === 'ar';
      const all = await idbGetAll('chapters');
      const ch = all.find(x => x && x.id === chId);
      if (!ch || !Array.isArray(ch.pages) || !ch.pages.length) {
        showToast(isAr ? 'لم يتم العثور على صفحات الفصل محلياً' : 'Chapter pages not found locally', 'danger');
        return;
      }
      ownerChapterSaving = true;
      showToast(isAr ? '☁️ جاري إعادة ضغط ورفع الفصل للسحابة...' : '☁️ Re-uploading chapter to cloud...');
      try {
        const cleanPages = [];
        for (const p of ch.pages) {
          if (typeof p === 'string' && p.startsWith('data:image/') && p.length > 360000) {
            const resized = await new Promise(resolve => {
              const img = new Image();
              img.onload = () => {
                const ratio = Math.min(1, 1080 / Math.max(1, img.width));
                const c = document.createElement('canvas');
                c.width = Math.max(1, Math.round(img.width * ratio));
                c.height = Math.max(1, Math.round(img.height * ratio));
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                resolve(encodeCanvasUnderLimit(c, 340000));
              };
              img.onerror = () => resolve(p);
              img.src = p;
            });
            cleanPages.push(resized);
          } else {
            cleanPages.push(p);
          }
        }
        ch.pages = cleanPages;
        ch.pageCount = cleanPages.length;
        const res = await syncChapterCloud(ch);
        if (res && res.ok) {
          ch.cloudSynced = true;
          cloudSyncedChapterIds.add(ch.id);
          await idbPut('chapters', ch);
          showToast(isAr ? `✅ تم رفع الفصل ${ch.number} للسحابة وسيظهر الآن للجميع!` : `✅ Chapter ${ch.number} synced to cloud!`);
          renderOwnerModal();
        } else {
          showToast(isAr ? `❌ تعذر الرفع للسحابة: ${(res && res.error) || 'خطأ غير معروف'}` : `❌ Cloud sync failed: ${(res && res.error) || 'Unknown error'}`, 'danger', 7500);
        }
      } finally {
        ownerChapterSaving = false;
      }
    }

    async function deleteOwnerChapter(chId) {
      await idbDelete('chapters', chId);
      await deleteChapterCloud(chId);
      await refreshChapterCounts();
      renderOwnerModal(); renderCurrentView();
    }

    async function setupOwnerPin(e) {
      e.preventDefault();
      if (!isCloudOwner()) { closeOwnerModal(); return; }
      const p1 = (document.getElementById('owner-setup-pin-1')?.value || '').trim();
      const p2 = (document.getElementById('owner-setup-pin-2')?.value || '').trim();
      if (p1.length < 4 || p1.length > 16) {
        showToast(state.lang === 'ar' ? 'اختر رمز PIN من 4 إلى 16 رقم/حرف' : 'Choose a 4-16 character PIN', 'danger');
        return;
      }
      if (p1 !== p2) {
        showToast(state.lang === 'ar' ? 'رمزا PIN غير متطابقين' : 'PIN confirmation does not match', 'danger');
        return;
      }
      const salt = generatePinSaltHex();
      state.ownerPinSalt = salt;
      state.ownerPinHash = await hashPin(p1, salt);
      state.ownerPinFallback = fallbackHashHex(salt + ':' + p1);
      ownerUnlocked = true;
      ownerLastActivityAt = Date.now();
      ownerFailed = 0;
      ownerLockUntil = 0;
      saveOwnerLock();
      saveState();
      updateOwnerQuickBadge();
      if (pendingBridgeImport) { applyPendingBridgeToOwner(); }
      else { renderOwnerModal(); }
      showToast(state.lang === 'ar' ? '🔐 تم إعداد رمز PIN المشفّر بنجاح' : '🔐 Encrypted Owner PIN set');
    }

    async function changeOwnerPin() {
      if (!isCloudOwner() || !ownerUnlocked) return;
      const v = (document.getElementById('owner-new-pin')?.value || '').trim();
      if (v.length < 4) {
        showToast(state.lang === 'ar' ? 'الرمز يجب أن يكون 4 خانات فأكثر' : 'PIN must be at least 4 characters', 'danger');
        return;
      }
      const salt = generatePinSaltHex();
      state.ownerPinSalt = salt;
      state.ownerPinHash = await hashPin(v, salt);
      state.ownerPinFallback = fallbackHashHex(salt + ':' + v);
      saveState(); showToast(t('pinUpdated'));
    }

    function exportBackupJSON() {
      if (!requireOwnerAccess()) return;
      const safeState = Object.assign({}, state);
      delete safeState.ownerPinHash;
      delete safeState.ownerPinSalt;
      delete safeState.ownerPinFallback;
      delete safeState.ownerAlertWebhook;
      delete safeState.cachedAuthUser;
      delete safeState.trustedOwnerUid;
      delete safeState.localUser;
      const blob = new Blob([JSON.stringify({ state: safeState, customWorks }, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sayro-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => { try { URL.revokeObjectURL(url); } catch {} }, 5000);
      showToast(state.lang === 'ar' ? '📦 تم تصدير النسخة الاحتياطية بأمان (بدون أي أسرار أو PIN)' : '📦 Safe backup exported (secrets & PIN stripped)');
    }

    async function importBackupJSON(e) {
      if (!isCloudOwner()) {
        showToast(state.lang === 'ar' ? '🛡️ استيراد النسخ الاحتياطية محصور بحساب المالك الموثّق فقط' : '🛡️ Backup import is restricted to the verified Owner', 'danger');
        return;
      }
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      if (file.size > 15 * 1024 * 1024) {
        showToast(state.lang === 'ar' ? '🛡️ حجم ملف النسخة الاحتياطية يتجاوز الحد الآمن (15MB)' : '🛡️ Backup file exceeds 15MB safety cap', 'danger');
        return;
      }
      try {
        const parsed = stripUnsafeKeys(JSON.parse(await file.text()));
        if (parsed && parsed.state && typeof parsed.state === 'object' && !Array.isArray(parsed.state)) {
          const forbidden = new Set(['__proto__', 'constructor', 'prototype', 'geminiApiKey', 'ownerPinHash', 'ownerPinSalt', 'ownerPinFallback', 'trustedOwnerUid', 'localUser']);
          Object.keys(parsed.state).forEach(k => {
            if (!forbidden.has(k) && Object.prototype.hasOwnProperty.call(defaultState, k)) {
              state[k] = parsed.state[k];
            }
          });
          state.geminiProxyUrl = sanitizeURL(state.geminiProxyUrl || '') || 'https://sayro-translator.rhmdan927.workers.dev';
          state.anisrcBase = (sanitizeURL(state.anisrcBase || '') || 'https://anisrc.ru').replace(/\/+$/, '');
          if (!Array.isArray(state.homeShelves) || !state.homeShelves.length) {
            state.homeShelves = structuredClone(DEFAULT_SHELVES);
          } else {
            state.homeShelves = state.homeShelves.map(s => Object.assign({ target: 'home' }, s));
            if (!state.homeShelves.some(s => s.target === 'anime')) {
              state.homeShelves = state.homeShelves.concat(structuredClone(DEFAULT_ANIME_SHELVES));
            }
          }
          state.customTrustedHosts = Array.isArray(state.customTrustedHosts) ? Array.from(new Set(state.customTrustedHosts.map(sanitizeTrustedHost).filter(Boolean))) : [];
          saveState();
        }
        if (Array.isArray(parsed.customWorks)) {
          for (const w of parsed.customWorks) {
            if (w && typeof w === 'object' && w.id) await idbPut('customWorks', w);
          }
          customWorks = await idbGetAll('customWorks');
        }
        if (isCloudOwner()) scheduleOwnerCatalogSync();
        applyLanguage();
        renderOwnerModal();
        showToast(state.lang === 'ar' ? 'تم استيراد النسخة الاحتياطية بأمان بنجاح' : 'Backup imported safely');
      } catch {
        showToast(state.lang === 'ar' ? 'ملف النسخة الاحتياطية غير صالح' : 'Invalid backup file', 'danger');
      }
    }

    // ---- OWNER ANIME EPISODES MANAGER (Multi-Server + Multi-Quality + Smart Auto-Fetch Title) ----
    let ownerAnimePickerQuery = '';

    function ownerSelectAnimeForEps(animeId) {
      stopArchivePreviewVideo();
      cancelOwnerArchiveSearch();
      ownerSelectedAnimeId = animeId;
      ownerAnimePickerQuery = '';
      ownerAnimeEditEp = null;
      ownerBatchConfirmClearAll = false;
      ownerArchSearchResults = [];
      ownerArchSearchForAnimeId = '';
      ownerArchSearchQuery = '';
      ownerArchSearchStatus = '';
      ownerBatchArchiveInput = '';
      ownerBatchPatternInput = '';
      if (pendingBridgeImport) {
        pendingBridgeImport.matchedAnimeId = animeId;
        pendingBridgeImport.matchConfidence = 'manual';
        savePendingBridgeToSession(pendingBridgeImport);
      }
      if (ownerBatchQueue.length > 0) {
        const targetObj = getAllManga({ includeHidden: true }).find(a => a.id === animeId);
        showToast(state.lang === 'ar'
          ? `✅ تم نقل الروابط الجاهزة (${ownerBatchQueue.length}) إلى «${targetObj ? loc(targetObj.title) : animeId}» بدون حذفها`
          : `✅ Kept ${ownerBatchQueue.length} ready links for "${targetObj ? loc(targetObj.title) : animeId}"`);
      }
      renderOwnerModal();
      loadAnimeEpisodesFromCloud(animeId, true).then(() => {
        if (ownerSelectedAnimeId === animeId && !document.getElementById('owner-modal')?.classList.contains('hidden')) renderOwnerModal();
      });
    }

    function ownerCloseAnimeSuggestions() {
      const box = document.getElementById('oa-anime-suggestions');
      if (box) {
        box.classList.add('hidden');
        box.innerHTML = '';
      }
    }

    function ownerClearAnimeSearch() {
      ownerAnimePickerQuery = '';
      const inp = document.getElementById('oa-anime-search-inp');
      if (inp) { inp.value = ''; inp.focus(); }
      const clr = document.getElementById('oa-anime-search-clear');
      if (clr) clr.classList.add('hidden');
      ownerCloseAnimeSuggestions();
    }

    function ownerOnAnimeSearchInput(val, showOnFocus = false) {
      ownerAnimePickerQuery = String(val || '');
      const q = ownerAnimePickerQuery.trim();
      const clr = document.getElementById('oa-anime-search-clear');
      if (clr) clr.classList.toggle('hidden', !q);
      const box = document.getElementById('oa-anime-suggestions');
      if (!box) return;
      if (!q && !showOnFocus) {
        box.classList.add('hidden');
        box.innerHTML = '';
        return;
      }

      const isAr = state.lang === 'ar';
      const allAnime = getAllManga({ includeHidden: true }).filter(w => w.format === 'anime');
      let matches = [];
      if (!q) {
        matches = allAnime.slice().sort((a, b) => (b.pop || 0) - (a.pop || 0)).slice(0, 8);
      } else {
        const qNorm = normalizeArabic(q);
        matches = allAnime
          .filter(a => smartMatches(a, q))
          .map(a => {
            const tAr = normalizeArabic(loc(a.title, 'ar'));
            const tEn = normalizeArabic(loc(a.title, 'en'));
            let rank = (a.pop || 70) * 0.01;
            if (tAr === qNorm || tEn === qNorm) rank += 100;
            else if (tAr.startsWith(qNorm) || tEn.startsWith(qNorm)) rank += 50;
            else if (tAr.includes(qNorm) || tEn.includes(qNorm)) rank += 25;
            return { a, rank };
          })
          .sort((x, y) => y.rank - x.rank)
          .slice(0, 12)
          .map(x => x.a);
      }

      box.classList.remove('hidden');
      if (!matches.length) {
        box.innerHTML = `
          <div class="p-3.5 text-center space-y-1">
            <p class="text-xs font-bold text-zinc-300">${isAr ? 'لا يوجد أنمي مطابق لهذا البحث' : 'No matching anime found'}</p>
            <p class="text-[10px] text-zinc-500">${isAr ? 'جرّب الاسم الإنجليزي أو الياباني الرومانجي أو استورده من «استيراد ذكي»' : 'Try English/Romaji title or import via Smart Bulk Import'}</p>
          </div>`;
        return;
      }

      box.innerHTML = `
        <div class="px-2.5 py-1.5 border-b border-white/[0.07] flex items-center justify-between text-[10px] text-zinc-400">
          <span class="font-bold">${q ? (isAr ? `اقتراحات مطابقة (${matches.length})` : `Matches (${matches.length})`) : (isAr ? 'أشهر الأنميات — اكتب للبحث الفوري' : 'Popular Anime — type to search')}</span>
          <button type="button" onclick="ownerCloseAnimeSuggestions()" class="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/15 text-zinc-300 font-bold">✕</button>
        </div>
        <div class="divide-y divide-white/[0.05]">
          ${matches.map(a => {
            const isSel = a.id === ownerSelectedAnimeId;
            const epCnt = ((state.animeEpisodes && state.animeEpisodes[a.id]) || []).length;
            const safeCov = sanitizeURL(a.coverUrl);
            return `
              <button type="button" data-arg="${escapeHTML(a.id)}" onclick="ownerSelectAnimeForEps(this.dataset.arg)" class="w-full p-2 hover:bg-white/[0.08] ${isSel ? 'accent-soft-bg' : ''} flex items-center justify-between gap-2.5 text-start transition active:scale-[0.99]">
                <div class="flex items-center gap-2.5 min-w-0 flex-1">
                  <div class="w-9 h-12 rounded-lg overflow-hidden shrink-0 border border-white/15 bg-[#181b25]">
                    ${safeCov ? `<img src="${escapeHTML(safeCov)}" alt="" class="w-full h-full object-cover" loading="lazy" />` : `<div class="w-full h-full flex items-center justify-center text-xs text-zinc-500">🎬</div>`}
                  </div>
                  <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5">
                      <span class="text-xs font-extrabold text-white truncate">${escapeHTML(loc(a.title, 'ar'))}</span>
                      ${isSel ? '<span class="text-[10px] accent-text font-black shrink-0">✓</span>' : ''}
                    </div>
                    <p class="text-[10px] text-zinc-400 font-latin truncate">${escapeHTML(loc(a.title, 'en'))}${a.year ? ' • ' + escapeHTML(a.year) : ''}</p>
                    <div class="flex items-center gap-1.5 mt-0.5 text-[9.5px]">
                      <span class="font-bold ${statusColorClass(a.status)}">${escapeHTML(statusLabel(a.status))}</span>
                      <span class="text-zinc-600">•</span>
                      <span class="font-latin font-bold ${epCnt > 0 ? 'text-emerald-400' : 'text-zinc-500'}">${epCnt} ${t('episodes')}</span>
                    </div>
                  </div>
                </div>
                <span class="px-2 py-1 rounded-lg bg-white/[0.06] text-[10px] font-bold text-zinc-200 shrink-0">${isSel ? (isAr ? 'مختار' : 'Active') : (isAr ? 'اختيار' : 'Pick')}</span>
              </button>`;
          }).join('')}
        </div>`;
    }

    function ownerSyncDraftServersFromDom() {
      ownerAnimeDraftServers.forEach((srv, si) => {
        const nameEl = document.getElementById(`oa-srv-name-${si}`);
        if (nameEl) srv.name = nameEl.value.trim() || `Server ${si + 1}`;
        (srv.qualities || []).forEach((q, qi) => {
          const lEl = document.getElementById(`oa-q-lbl-${si}-${qi}`);
          const uEl = document.getElementById(`oa-q-url-${si}-${qi}`);
          if (lEl) q.label = lEl.value;
          if (uEl) q.url = uEl.value.trim();
        });
      });
    }

    function ownerAddAnimeServerRow() {
      ownerSyncDraftServersFromDom();
      ownerAnimeDraftServers.push({ name: `سيرفر ${ownerAnimeDraftServers.length + 1}`, qualities: [{ label: '1080p', url: '' }, { label: '720p', url: '' }] });
      renderOwnerModal();
    }

    function ownerRemoveAnimeServerRow(si) {
      ownerSyncDraftServersFromDom();
      if (ownerAnimeDraftServers.length <= 1) return;
      ownerAnimeDraftServers.splice(si, 1);
      renderOwnerModal();
    }

    function ownerAddAnimeQualityRow(si) {
      ownerSyncDraftServersFromDom();
      const srv = ownerAnimeDraftServers[si];
      if (!srv) return;
      const presets = ['1080p', '720p', '480p', '360p', 'Auto'];
      const nextLbl = presets[srv.qualities.length % presets.length];
      srv.qualities.push({ label: nextLbl, url: '' });
      renderOwnerModal();
    }

    function ownerRemoveAnimeQualityRow(si, qi) {
      ownerSyncDraftServersFromDom();
      const srv = ownerAnimeDraftServers[si];
      if (!srv || srv.qualities.length <= 1) return;
      srv.qualities.splice(qi, 1);
      renderOwnerModal();
    }

    async function ownerAutoFetchEpisodeTitle() {
      ownerSyncDraftServersFromDom();
      const animeId = document.getElementById('oa-anime-sel')?.value || ownerSelectedAnimeId;
      const epNum = Number(document.getElementById('oa-ep-num')?.value) || 1;
      const titleInp = document.getElementById('oa-ep-title');
      const btn = document.getElementById('oa-fetch-ep-btn');
      const anime = getAllManga({ includeHidden: true }).find(x => x.id === animeId);
      const firstUrl = ownerAnimeDraftServers[0]?.qualities?.[0]?.url || '';
      if (btn) { btn.disabled = true; btn.textContent = '...'; }
      try {
        let fetchedTitle = '';
        // 1) Try oEmbed if YouTube / Vimeo / Dailymotion link
        if (/youtube\.com|youtu\.be|vimeo\.com|dailymotion\.com/i.test(firstUrl)) {
          try {
            const r = await fetch(`https://noembed.com/embed?url=${encodeURIComponent(firstUrl)}`);
            if (r.ok) { const j = await r.json(); if (j && j.title) fetchedTitle = j.title; }
          } catch {}
        }
        // 2) Try official episode name from Jikan / MyAnimeList API
        if (!fetchedTitle && anime) {
          let malId = anime.malId || 0;
          if (!malId) {
            try {
              const sRes = await fetch(`https://api.jikan.moe/v4/anime?q=${encodeURIComponent(loc(anime.title, 'en'))}&limit=1`);
              if (sRes.ok) { const sj = await sRes.json(); malId = sj?.data?.[0]?.mal_id || 0; }
            } catch {}
          }
          if (malId) {
            try {
              const eRes = await fetch(`https://api.jikan.moe/v4/anime/${malId}/episodes/${epNum}`);
              if (eRes.ok) { const ej = await eRes.json(); if (ej?.data?.title) fetchedTitle = ej.data.title; }
            } catch {}
          }
        }
        // 3) Fallback: clean filename from direct video URL
        if (!fetchedTitle && firstUrl) {
          try {
            const path = new URL(firstUrl).pathname.split('/').pop() || '';
            const clean = decodeURIComponent(path).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_.-]+/g, ' ').trim();
            if (clean && clean.length >= 2) fetchedTitle = clean;
          } catch {}
        }
        if (fetchedTitle && titleInp) {
          titleInp.value = fetchedTitle;
          showToast(state.lang === 'ar' ? `تم جلب اسم الحلقة: ${fetchedTitle}` : `Fetched: ${fetchedTitle}`);
        } else {
          showToast(state.lang === 'ar' ? 'لم يُعثر على اسم تلقائي — يمكنك كتابته يدوياً' : 'No title found — enter manually', 'danger');
        }
      } finally {
        if (btn) { btn.disabled = false; btn.textContent = '✨ ' + t('fetchEpTitle'); }
      }
    }

    function ownerSaveAnimeEpisode() {
      ownerSyncDraftServersFromDom();
      const animeId = document.getElementById('oa-anime-sel')?.value || ownerSelectedAnimeId;
      const number = parseNonNegNum(document.getElementById('oa-ep-num')?.value, 1);
      const title = (document.getElementById('oa-ep-title')?.value || '').trim();
      const subUrl = sanitizeSubUrl((document.getElementById('oa-ep-suburl')?.value || '').trim());
      const cleanServers = ownerAnimeDraftServers
        .map((s, idx) => ({
          name: (s.name || `سيرفر ${idx + 1}`).trim(),
          qualities: (s.qualities || [])
            .map(q => ({ label: q.label || 'HD', url: sanitizeURL(q.url) }))
            .filter(q => q.url)
        }))
        .filter(s => s.qualities.length > 0);

      if (!animeId || !cleanServers.length) {
        showToast(state.lang === 'ar' ? 'أضف رابطاً صحيحاً واحداً على الأقل في أحد السيرفرات' : 'Add at least one valid episode URL', 'danger');
        return;
      }
      const blockedHosts = [];
      cleanServers.forEach(s => {
        (s.qualities || []).forEach(q => {
          const info = classifyVideoUrl(q.url);
          if (info.kind === 'blocked_iframe') blockedHosts.push(info.host || q.url);
        });
      });
      if (blockedHosts.length) {
        showToast(state.lang === 'ar'
          ? `🛡️ تم رفض رابط تضمين غير موثوق (${blockedHosts[0]}). المسموح فقط: روابط .mp4 / .m3u8 المباشرة أو منصات YouTube وGoogle Drive وVimeo وDailymotion وArchive.org وStreamable وBunny/Cloudflare Stream.`
          : `🛡️ Blocked untrusted embed host (${blockedHosts[0]}). Only direct .mp4/.m3u8 URLs or allowlisted HTTPS video platforms are permitted.`, 'danger', 8500);
        return;
      }
      if (!state.animeEpisodes) state.animeEpisodes = {};
      if (!Array.isArray(state.animeEpisodes[animeId])) state.animeEpisodes[animeId] = [];

      const epObj = {
        id: ownerAnimeEditEp ? ownerAnimeEditEp.id : `ep_${animeId}_${number}_${Date.now()}`,
        number,
        title,
        servers: cleanServers,
        updatedAt: Date.now()
      };
      if (subUrl) epObj.subUrl = subUrl;

      const idx = state.animeEpisodes[animeId].findIndex(e => e.id === epObj.id);
      if (idx >= 0) state.animeEpisodes[animeId][idx] = epObj;
      else state.animeEpisodes[animeId].push(epObj);
      state.animeEpisodes[animeId].sort((a, b) => Number(a.number) - Number(b.number));

      ownerAnimeEditEp = null;
      ownerAnimeDraftServers = [{ name: 'سيرفر 1', qualities: [{ label: '1080p', url: '' }, { label: '720p', url: '' }] }];
      saveState(); syncAnimeEpisodesCloud(animeId);
      renderOwnerModal(); renderCurrentView();
      showToast(state.lang === 'ar' ? 'تم حفظ الحلقة ومزامنتها سحابياً بنجاح ☁️' : 'Episode saved & synced to cloud ☁️');
    }

    function ownerEditAnimeEpisode(animeId, epId) {
      const ep = ((state.animeEpisodes && state.animeEpisodes[animeId]) || []).find(e => e.id === epId);
      if (!ep) return;
      ownerSelectedAnimeId = animeId;
      ownerAnimeEditEp = ep;
      ownerAnimePanelMode = 'single';
      ownerAnimeDraftServers = structuredClone(ep.servers && ep.servers.length ? ep.servers : [{ name: 'سيرفر 1', qualities: [{ label: '1080p', url: '' }] }]);
      renderOwnerModal();
    }

    function ownerDeleteAnimeEpisode(animeId, epId) {
      if (!state.animeEpisodes || !Array.isArray(state.animeEpisodes[animeId])) return;
      state.animeEpisodes[animeId] = state.animeEpisodes[animeId].filter(e => e.id !== epId);
      saveState(); syncAnimeEpisodesCloud(animeId);
      renderOwnerModal(); renderCurrentView();
      showToast(state.lang === 'ar' ? 'تم حذف الحلقة' : 'Episode deleted');
    }

    // ---- OWNER BATCH ANIME EPISODE IMPORTER (Archive.org + Pattern + Bulk Paste + MAL Bulk Titles) ----
    function ownerSyncBatchInputsFromDom() {
      const sEl = document.getElementById('ob-srv-name');
      const qEl = document.getElementById('ob-quality');
      const mEl = document.getElementById('ob-merge-mode');
      const aEl = document.getElementById('ob-archive-url');
      const aqEl = document.getElementById('ob-arch-search-q');
      if (aqEl) ownerArchSearchQuery = aqEl.value;
      const pEl = document.getElementById('ob-pattern-url');
      const pfEl = document.getElementById('ob-pattern-from');
      const ptEl = document.getElementById('ob-pattern-to');
      const bEl = document.getElementById('ob-paste-text');
      const bsEl = document.getElementById('ob-paste-start');
      if (sEl) ownerBatchServerName = sEl.value;
      if (qEl) ownerBatchQuality = qEl.value;
      if (mEl) ownerBatchMergeMode = mEl.value;
      if (aEl) ownerBatchArchiveInput = aEl.value;
      if (pEl) ownerBatchPatternInput = pEl.value;
      if (pfEl) ownerBatchPatternFrom = Math.max(0, parseNonNegNum(pfEl.value, 1));
      if (ptEl) ownerBatchPatternTo = Math.max(1, Number(ptEl.value) || 12);
      if (bEl) ownerBatchPasteInput = bEl.value;
      if (bsEl) ownerBatchPasteStart = Math.max(0, parseNonNegNum(bsEl.value, 1));
    }

    let ownerSubRawText = '';
    let ownerSubCues = [];
    let ownerSubFileName = 'episode-1';
    let ownerSubTranslatedPaste = '';
    let ownerSubBulkPattern = '';
    let ownerSubBulkFrom = 1;
    let ownerSubBulkTo = 12;

    function ownerSetAnimePanelMode(mode) {
      stopArchivePreviewVideo();
      ownerSyncBatchInputsFromDom();
      ownerSyncDraftServersFromDom();
      ownerAnimePanelMode = ['batch', 'single', 'subs'].includes(mode) ? mode : 'batch';
      if (ownerAnimePanelMode !== 'single') ownerAnimeEditEp = null;
      renderOwnerModal();
    }

    function assTimeToVtt(rawTs) {
      const m = String(rawTs || '').trim().match(/^(\d+):(\d{1,2}):(\d{1,2})[.,](\d{1,3})$/);
      if (!m) return null;
      const hh = String(Number(m[1])).padStart(2, '0');
      const mm = String(Number(m[2])).padStart(2, '0');
      const ss = String(Number(m[3])).padStart(2, '0');
      const frac = m[4].length === 2 ? (m[4] + '0') : (m[4].length === 1 ? (m[4] + '00') : m[4].slice(0, 3));
      const sec = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(frac) / 1000;
      return { vtt: `${hh}:${mm}:${ss}.${frac}`, sec };
    }

    function parseAssSubtitleToCues(normalized) {
      const lines = normalized.split('\n');
      let inEvents = false;
      let startIdx = 1;
      let endIdx = 2;
      let textIdx = 9;
      let totalFields = 10;
      const parsed = [];

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        if (/^\[events\]$/i.test(line)) { inEvents = true; continue; }
        if (/^\[.+\]$/.test(line)) { if (inEvents) break; continue; }
        if (inEvents && /^Format\s*:/i.test(line)) {
          const cols = line.replace(/^Format\s*:/i, '').split(',').map(c => c.trim().toLowerCase());
          const si = cols.indexOf('start');
          const ei = cols.indexOf('end');
          const ti = cols.indexOf('text');
          if (si >= 0) startIdx = si;
          if (ei >= 0) endIdx = ei;
          if (ti >= 0) textIdx = ti;
          totalFields = Math.max(cols.length, textIdx + 1);
          continue;
        }
        if (/^Dialogue\s*:/i.test(line)) {
          const body = line.replace(/^Dialogue\s*:/i, '').trim();
          const parts = [];
          let cur = 0;
          for (let f = 0; f < totalFields - 1; f++) {
            const comma = body.indexOf(',', cur);
            if (comma < 0) break;
            parts.push(body.slice(cur, comma).trim());
            cur = comma + 1;
          }
          parts.push(body.slice(cur));
          if (parts.length <= Math.max(startIdx, endIdx, textIdx)) continue;
          const st = assTimeToVtt(parts[startIdx]);
          const en = assTimeToVtt(parts[endIdx]);
          if (!st || !en || en.sec <= st.sec) continue;
          let txt = String(parts[textIdx] || '');
          // Skip vector drawing commands ({\p1}...)
          if (/\{[^}]*\\p[1-9][^}]*\}/i.test(txt)) continue;
          txt = txt
            .replace(/\{[^}]*\}/g, '')
            .replace(/\\[Nn]/g, '\n')
            .replace(/\\h/g, ' ')
            .replace(/^[ \t]+|[ \t]+$/gm, '')
            .replace(/\n{2,}/g, '\n')
            .trim();
          if (!txt) continue;
          parsed.push({ ts: `${st.vtt} --> ${en.vtt}`, startSec: st.sec, text: txt });
        }
      }

      parsed.sort((a, b) => a.startSec - b.startSec);
      const deduped = [];
      for (let i = 0; i < parsed.length; i++) {
        const prev = deduped[deduped.length - 1];
        if (prev && prev.ts === parsed[i].ts && prev.text === parsed[i].text) continue;
        deduped.push({ id: deduped.length + 1, ts: parsed[i].ts, text: parsed[i].text });
      }
      return deduped;
    }

    function parseSubtitleTextToCues(rawText) {
      const normalized = String(rawText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
      if (!normalized) return [];
      if (/^Dialogue\s*:/im.test(normalized) || /^\[Events\]/im.test(normalized)) {
        return parseAssSubtitleToCues(normalized);
      }
      const blocks = normalized.split(/\n{2,}/);
      const cues = [];
      for (let i = 0; i < blocks.length; i++) {
        const lines = blocks[i].split('\n').map(l => l.trim()).filter(Boolean);
        if (!lines.length || /^WEBVTT/i.test(lines[0]) || /^NOTE\b/i.test(lines[0])) continue;
        const tsIdx = lines.findIndex(l => l.includes('-->'));
        if (tsIdx < 0) continue;
        const tsLine = lines[tsIdx]
          .replace(/\b(\d):(\d{2}:\d{2}[.,]\d{3})/g, '0$1:$2')
          .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2')
          .replace(/(\d{2}:\d{2}),(\d{3})/g, '00:$1.$2');
        const textLines = lines.slice(tsIdx + 1).map(l => l.replace(/<\/?(?:font|b|i|u)[^>]*>/gi, '').trim()).filter(Boolean);
        if (!textLines.length) continue;
        cues.push({ id: cues.length + 1, ts: tsLine, text: textLines.join('\n') });
      }
      return cues;
    }

    function decodeSubtitleArrayBuffer(buf) {
      const bytes = new Uint8Array(buf);
      if (bytes.length >= 2 && bytes[0] === 0xFF && bytes[1] === 0xFE) {
        return new TextDecoder('utf-16le').decode(bytes);
      }
      if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
        return new TextDecoder('utf-16be').decode(bytes);
      }
      try {
        return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      } catch {
        try { return new TextDecoder('windows-1256').decode(bytes); } catch {
          return new TextDecoder('utf-8').decode(bytes);
        }
      }
    }

    function buildWebVttFromCues(cues, applyRtl = true) {
      const out = ['WEBVTT', ''];
      (cues || []).forEach((c, idx) => {
        const txt = String(c.text || '').trim();
        if (!txt) return;
        const formatted = applyRtl
          ? txt.split('\n').map(l => (/[\u0600-\u06FF]/.test(l) && !l.startsWith('\u202B')) ? ('\u202B' + l + '\u202C') : l).join('\n')
          : txt;
        out.push(String(idx + 1));
        out.push(c.ts);
        out.push(formatted);
        out.push('');
      });
      return out.join('\n');
    }

    let ownerSubShiftSec = 0;

    function vttTsToSec(tsStr) {
      const m = String(tsStr || '').trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[.,](\d{3})$/);
      if (!m) return null;
      return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) + Number(m[4]) / 1000;
    }

    function secToVttTs(secVal) {
      const totalMs = Math.max(0, Math.round(Number(secVal || 0) * 1000));
      const hh = Math.floor(totalMs / 3600000);
      const mm = Math.floor((totalMs % 3600000) / 60000);
      const ss = Math.floor((totalMs % 60000) / 1000);
      const ms = totalMs % 1000;
      const p2 = n => String(n).padStart(2, '0');
      const p3 = n => String(n).padStart(3, '0');
      return `${p2(hh)}:${p2(mm)}:${p2(ss)}.${p3(ms)}`;
    }

    function ownerShiftSubTiming(deltaSec) {
      const inp = document.getElementById('osub-shift-sec');
      const shift = deltaSec !== undefined ? Number(deltaSec) : Number(inp ? inp.value : ownerSubShiftSec);
      if (!isFinite(shift) || shift === 0) {
        showToast(state.lang === 'ar' ? 'اكتب عدد الثواني (مثال: -3.5 للتقديم أو +2.5 للتأخير)' : 'Enter seconds to shift (e.g. -3.5 or +2.5)', 'danger');
        return;
      }
      if (!ownerSubCues.length) ownerParseSubTextArea();
      if (!ownerSubCues.length) return;
      let shiftedCount = 0;
      ownerSubCues = ownerSubCues.map(c => {
        const parts = String(c.ts || '').split('-->');
        if (parts.length !== 2) return c;
        const s0 = vttTsToSec(parts[0]);
        const e0 = vttTsToSec(parts[1]);
        if (s0 === null || e0 === null) return c;
        const ns = Math.max(0, s0 + shift);
        const ne = Math.max(ns + 0.15, e0 + shift);
        shiftedCount++;
        return Object.assign({}, c, { ts: `${secToVttTs(ns)} --> ${secToVttTs(ne)}` });
      });
      ownerSubShiftSec = +(Number(ownerSubShiftSec || 0) + shift).toFixed(2);
      renderOwnerModal();
      const dirLbl = shift > 0
        ? (state.lang === 'ar' ? `تأخير +${shift}ث` : `delayed +${shift}s`)
        : (state.lang === 'ar' ? `تقديم ${shift}ث` : `advanced ${shift}s`);
      showToast(state.lang === 'ar'
        ? `⏱️ تم ضبط توقيت ${shiftedCount} سطر (${dirLbl}) — اضغط تحميل .vtt الآن!`
        : `⏱️ Shifted ${shiftedCount} cues (${dirLbl}) — ready to download .vtt!`, undefined, 5000);
    }

    function downloadTextFile(filename, content, mime = 'text/vtt;charset=utf-8') {
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 400);
    }

    function sanitizeSubOutName(raw) {
      return String(raw || 'sub-1').replace(/\.(vtt|srt|ass|ssa|txt)$/i, '').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'sub-1';
    }

    async function ownerHandleSubFileUpload(e) {
      const file = e.target && e.target.files && e.target.files[0];
      if (!file) return;
      const isAr = state.lang === 'ar';
      if (/\.zip$/i.test(file.name || '')) {
        showToast(isAr
          ? '📦 هذا ملف مضغوط (.zip) — اضغط عليه ضغطة في تطبيق «الملفات» لفك الضغط أولاً، ثم اختر ملف .ass أو .srt'
          : '📦 This is a .zip archive — unzip it first, then pick the .ass or .srt file', 'danger', 6500);
        return;
      }
      if (file.size > 10 * 1024 * 1024) {
        showToast(isAr ? 'حجم الملف كبير جداً (الحد الأقصى 10MB)' : 'File exceeds 10MB limit', 'danger');
        return;
      }
      ownerSubShiftSec = 0;
      ownerSubFileName = sanitizeSubOutName(file.name || 'ep-1');
      try {
        const buf = await file.arrayBuffer();
        ownerSubRawText = decodeSubtitleArrayBuffer(buf);
      } catch {
        ownerSubRawText = await file.text();
      }
      ownerSubCues = parseSubtitleTextToCues(ownerSubRawText);
      renderOwnerModal();
      showToast(ownerSubCues.length
        ? (isAr ? `✅ تم قراءة ${ownerSubCues.length} سطر ترجمة بنجاح (${/\.(ass|ssa)$/i.test(file.name) ? 'ASS → VTT' : 'جاهز'})` : `✅ Parsed ${ownerSubCues.length} subtitle cues`)
        : (isAr ? '⚠️ لم يتم العثور على سطور ترجمة صالحة داخل هذا الملف' : '⚠️ No valid subtitle cues found in file'), ownerSubCues.length ? undefined : 'danger');
    }

    function ownerParseSubTextArea() {
      const el = document.getElementById('osub-raw-inp');
      if (el) ownerSubRawText = el.value;
      ownerSubCues = parseSubtitleTextToCues(ownerSubRawText);
      renderOwnerModal();
      showToast(ownerSubCues.length
        ? (state.lang === 'ar' ? `✅ تم تحليل ${ownerSubCues.length} سطر ترجمة` : `✅ Parsed ${ownerSubCues.length} cues`)
        : (state.lang === 'ar' ? '⚠️ لم يتم العثور على توقيتات ASS/SRT/VTT صالحة' : '⚠️ No valid ASS/SRT/VTT timestamps found'), ownerSubCues.length ? undefined : 'danger');
    }

    function ownerDownloadDirectVtt() {
      const nameEl = document.getElementById('osub-out-name');
      if (nameEl && nameEl.value.trim()) ownerSubFileName = sanitizeSubOutName(nameEl.value.trim());
      if (!ownerSubCues.length) ownerParseSubTextArea();
      if (!ownerSubCues.length) return;
      const vtt = buildWebVttFromCues(ownerSubCues, true);
      const outFile = `${sanitizeSubOutName(ownerSubFileName)}.vtt`;
      downloadTextFile(outFile, vtt);
      showToast(state.lang === 'ar' ? `⬇️ تم تحميل الملف (${outFile}) جاهزاً للرفع على GitHub` : `⬇️ Downloaded ${outFile}`);
    }

    async function ownerCopySubPromptForAI() {
      if (!ownerSubCues.length) ownerParseSubTextArea();
      if (!ownerSubCues.length) return;
      const lines = ownerSubCues.map(c => `[${c.id}] ${c.text.replace(/\n/g, ' / ')}`).join('\n');
      const prompt = `ترجم سطور الأنمي التالية إلى العربية الفصحى السلسة والطبيعية مع الحفاظ على رقم كل سطر [1] بنفس الترتيب بالضبط بدون شرح أو مقدمات:\n\n${lines}`;
      try {
        await navigator.clipboard.writeText(prompt);
        showToast(state.lang === 'ar'
          ? `📋 تم نسخ ${ownerSubCues.length} سطر مع أمر الترجمة — الصقه في Gemini ثم أعد لصق النتيجة هنا!`
          : `📋 Copied ${ownerSubCues.length} cues with prompt — paste into Gemini, then paste result back!`, undefined, 6500);
      } catch {
        showToast(state.lang === 'ar' ? 'تعذّر النسخ التلقائي للحافظة' : 'Clipboard copy failed', 'danger');
      }
    }

    function ownerAssembleTranslatedVtt() {
      const pasteEl = document.getElementById('osub-ar-paste');
      if (pasteEl) ownerSubTranslatedPaste = pasteEl.value;
      if (!ownerSubCues.length) {
        showToast(state.lang === 'ar' ? 'ارفع أو الصق ملف الترجمة الأصلي أولاً' : 'Load original subtitle first', 'danger');
        return;
      }
      const rawAr = String(ownerSubTranslatedPaste || '').trim();
      if (!rawAr) {
        showToast(state.lang === 'ar' ? 'الصق الترجمة العربية المرقّمة أولاً' : 'Paste numbered Arabic translation first', 'danger');
        return;
      }
      const map = new Map();
      rawAr.split(/\r?\n/).forEach(line => {
        const m = line.trim().match(/^\[(\d+)\]\s*(.+)$/);
        if (m) map.set(Number(m[1]), m[2].replace(/\s*\/\s*/g, '\n').trim());
      });
      if (!map.size) {
        showToast(state.lang === 'ar' ? '⚠️ تأكد أن السطور مرقّمة بصيغة [1] النص العربي' : '⚠️ Lines must be numbered like [1] Arabic text', 'danger');
        return;
      }
      const merged = ownerSubCues.map(c => ({
        id: c.id,
        ts: c.ts,
        text: map.get(c.id) || c.text
      }));
      const nameEl = document.getElementById('osub-out-name');
      if (nameEl && nameEl.value.trim()) ownerSubFileName = sanitizeSubOutName(nameEl.value.trim());
      const vtt = buildWebVttFromCues(merged, true);
      const outFile = `${sanitizeSubOutName(ownerSubFileName)}.vtt`;
      downloadTextFile(outFile, vtt);
      showToast(state.lang === 'ar'
        ? `🎉 تم تجميع وتحميل ملف الترجمة العربية (${map.size}/${ownerSubCues.length} سطر) بصيغة WebVTT!`
        : `🎉 Downloaded Arabic WebVTT (${map.size}/${ownerSubCues.length} cues)!`, undefined, 6500);
    }

    function ownerApplyBulkSubtitlePattern() {
      const patEl = document.getElementById('osub-bulk-pat');
      const fEl = document.getElementById('osub-bulk-from');
      const tEl = document.getElementById('osub-bulk-to');
      ownerSubBulkPattern = (patEl ? patEl.value : '').trim();
      ownerSubBulkFrom = Math.max(1, Math.floor(Number(fEl ? fEl.value : 1) || 1));
      ownerSubBulkTo = Math.max(ownerSubBulkFrom, Math.min(ownerSubBulkFrom + 200, Math.floor(Number(tEl ? tEl.value : 12) || 12)));
      const animeId = ownerSelectedAnimeId;
      if (!animeId || !ownerSubBulkPattern || !ownerSubBulkPattern.includes('{n}')) {
        showToast(state.lang === 'ar' ? 'أدخل رابط النمط بحيث يحتوي على {n} مكان رقم الحلقة (مثال: https://.../subs/ep-{n}.vtt)' : 'Pattern must include {n} for episode number', 'danger', 6500);
        return;
      }
      if (!ownerSubBulkPattern.startsWith('https://')) {
        showToast(state.lang === 'ar' ? '🛡️ يجب أن يبدأ رابط ملفات الترجمة بـ https://' : '🛡️ Subtitle URLs must use https://', 'danger');
        return;
      }
      if (!state.animeEpisodes) state.animeEpisodes = {};
      if (!Array.isArray(state.animeEpisodes[animeId])) state.animeEpisodes[animeId] = [];
      const eps = state.animeEpisodes[animeId];
      let linked = 0;
      for (let epNum = ownerSubBulkFrom; epNum <= ownerSubBulkTo; epNum++) {
        const subUrl = sanitizeSubUrl(ownerSubBulkPattern.replace(/\{n\}/g, String(epNum)));
        if (!subUrl) continue;
        const existing = eps.find(e => Number(e.number) === epNum);
        if (existing) {
          existing.subUrl = subUrl;
          existing.updatedAt = Date.now();
        } else {
          eps.push({
            id: `ep_${animeId}_${epNum}_${Date.now()}_${epNum}`,
            number: epNum,
            title: '',
            subUrl,
            servers: [],
            updatedAt: Date.now()
          });
        }
        linked++;
      }
      eps.sort((a, b) => Number(a.number) - Number(b.number));
      if (!state.catalogOverrides) state.catalogOverrides = {};
      state.catalogOverrides[animeId] = Object.assign({}, state.catalogOverrides[animeId] || {}, { hasArabicSub: true });
      saveState();
      syncAnimeEpisodesCloud(animeId);
      scheduleOwnerCatalogSync();
      renderOwnerModal();
      renderCurrentView();
      showToast(state.lang === 'ar'
        ? `✅ تم ربط الترجمة العربية لـ ${linked} حلقة وتفعيل شارة (عربي ✓) للجميع!`
        : `✅ Attached Arabic subtitles to ${linked} episodes & enabled AR ✓ badge!`, undefined, 6500);
    }

    function ownerSetBatchSubMode(sub) {
      stopArchivePreviewVideo();
      ownerSyncBatchInputsFromDom();
      ownerBatchSubMode = ['archive', 'pattern', 'paste'].includes(sub) ? sub : 'archive';
      renderOwnerModal();
    }

    function parseArchiveFolderIdentifier(raw) {
      const s = String(raw || '').trim();
      if (!s) return '';
      const m = s.match(/archive\.org\/(?:download|details|embed|metadata)\/([^/?#]+)/i);
      if (m && m[1]) {
        try { return decodeURIComponent(m[1]).trim(); } catch { return m[1].trim(); }
      }
      if (/^[A-Za-z0-9._-]{2,120}$/.test(s) && !/^https?$/i.test(s)) return s;
      return '';
    }

    function extractEpisodeNumberFromFilename(filename, fallbackNum) {
      const base = String(filename || '').split('/').pop().replace(/\.[a-z0-9]{2,5}$/i, '').trim();
      if (/^\d+(?:\.\d+)?$/.test(base)) return Number(base);
      const cleaned = base
        .replace(/\[[^\]]*\]/g, ' ')
        .replace(/\([^)]*(?:1080p|720p|480p|360p|2160p|4k|x264|x265|hevc|10bit|20\d{2})[^)]*\)/gi, ' ')
        .replace(/\b(?:1080p|720p|480p|360p|2160p|4k|x264|x265|h264|h265|hevc|10bit|8bit|aac|flac|webrip|bluray|bdrip|dvdrip|sub|dub)\b/gi, ' ')
        .trim();
      const explicit = cleaned.match(/(?:ep(?:isode)?|e|حلقة|الحلقة)\s*[-_.:#]?\s*(\d+(?:\.\d+)?)/i);
      if (explicit && explicit[1]) return Number(explicit[1]);
      const dashMatch = cleaned.match(/[-_]\s*(\d+(?:\.\d+)?)(?:\s|$)/);
      if (dashMatch && dashMatch[1] && Number(dashMatch[1]) <= 2000) return Number(dashMatch[1]);
      const allNums = cleaned.match(/\d+(?:\.\d+)?/g);
      if (allNums && allNums.length) {
        const nonYears = allNums.map(Number).filter(n => n < 1950 || n > 2099);
        if (nonYears.length) return nonYears[nonYears.length - 1];
      }
      return fallbackNum;
    }

    function parseNonNegNum(val, fallback = 1) {
      if (val === '' || val === null || val === undefined) return fallback;
      const n = Number(val);
      return (Number.isFinite(n) && n >= 0) ? n : fallback;
    }

    function detectCleanServerName(url, fallbackName = '') {
      const s = String(url || '').toLowerCase();
      if (/dropbox\.com|dropboxusercontent\.com/.test(s)) return 'Dropbox مباشر';
      if (/archive\.org/.test(s)) return 'Archive.org';
      if (/mp4upload/.test(s)) return 'Mp4upload';
      if (/uqload/.test(s)) return 'Uqload';
      if (/yourupload/.test(s)) return 'Yourupload';
      if (/michi/.test(s)) return 'Michi';
      if (/vidmoly/.test(s)) return 'Vidmoly';
      if (/sendvid/.test(s)) return 'Sendvid';
      if (/videa\.hu/.test(s)) return 'Videa';
      if (/sibnet/.test(s)) return 'Sibnet';
      if (/yon[ag]play/.test(s)) return 'YonaPlay';
      if (/soraplay/.test(s)) return 'SoraPlay';
      if (/hg(?:cloud|link|play)|haxloppd|davioad|dumbalag|gradehgplus/.test(s)) return 'HGCloud';
      if (/streamwish|wish/.test(s)) return 'StreamWish';
      if (/filemoon/.test(s)) return 'Filemoon';
      if (/vidhide|earnvids/.test(s)) return 'VidHide';
      if (/dood|ds2play/.test(s)) return 'DoodStream';
      if (/mixdrop/.test(s)) return 'Mixdrop';
      if (/lulu/.test(s)) return 'LuluStream';
      if (/drive\.google|docs\.google/.test(s)) return 'Google Drive';
      if (/mega\.nz/.test(s)) return 'Mega';
      if (/ok\.ru/.test(s)) return 'OK.ru';
      if (/vk\.com|vkvideo/.test(s)) return 'VK Video';
      if (/\.r2\.dev|\.(?:mp4|m3u8|webm)(?:$|\?)/.test(s)) return 'مباشر MP4';
      return String(fallbackName || '').trim() || 'سيرفر 1';
    }

    function buildBatchQueueEntry(num, url, title = '', serverName = '') {
      const cleanUrl = sanitizeURL(url);
      const info = classifyVideoUrl(cleanUrl);
      return {
        number: Number.isFinite(Number(num)) ? Number(num) : 1,
        title: String(title || '').trim(),
        serverName: String(serverName || '').trim(),
        url: cleanUrl || String(url || '').trim(),
        kind: info.kind,
        host: info.host || ''
      };
    }

    // ---- SMART ARCHIVE.ORG AUTO-DISCOVERY, RESOLUTION INSPECTOR & INLINE QUICK PREVIEW ----
    let ownerArchSearchBusy = false;
    let ownerArchSearchAbortCtrl = null;
    let ownerArchSearchPreferArabic = true;
    let ownerArchSearchQuery = '';
    let ownerArchSearchForAnimeId = '';
    let ownerArchSearchStatus = '';
    let ownerArchSearchResults = [];
    let ownerArchPreviewId = '';

    function stopArchivePreviewVideo() {
      const vid = document.getElementById('ob-arch-preview-video');
      if (vid) {
        try { vid.pause(); vid.removeAttribute('src'); vid.load(); } catch {}
      }
      ownerArchPreviewId = '';
    }

    function cancelOwnerArchiveSearch() {
      if (ownerArchSearchAbortCtrl) {
        try { ownerArchSearchAbortCtrl.abort(); } catch {}
        ownerArchSearchAbortCtrl = null;
      }
      ownerArchSearchBusy = false;
    }

    function ownerToggleArchPreferArabic(val) {
      ownerArchSearchPreferArabic = Boolean(val);
      renderOwnerModal();
    }

    function detectResolutionFromFileMeta(f) {
      const h = Number(f && f.height) || 0;
      const w = Number(f && f.width) || 0;
      const name = String((f && f.name) || '');
      if (h >= 1000 || w >= 1800 || /\b(?:1080p?|fhd|2160p?|4k)\b/i.test(name)) return { label: '1080p', rank: 4, height: h || 1080 };
      if (h >= 660 || w >= 1180 || /\b(?:720p?|hd)\b/i.test(name)) return { label: '720p', rank: 3, height: h || 720 };
      if (h >= 420 || w >= 720 || /\b(?:480p?|sd)\b/i.test(name)) return { label: '480p', rank: 2, height: h || 480 };
      if (h > 0 || /\b360p?\b/i.test(name)) return { label: '360p', rank: 1, height: h || 360 };
      return { label: 'Auto', rank: 0, height: 0 };
    }

    function extractArchivePlayableEpisodes(id, files) {
      const arr = Array.isArray(files) ? files : [];
      const isPlayable = (f) => {
        const name = String((f && f.name) || '');
        if (!/\.(mp4|m3u8|webm|mov|m4v|ogg|ogv)$/i.test(name)) return false;
        if (/\.thumbs\/|_ia_thumb|thumb\.mp4|__ia_thumb/i.test(name)) return false;
        return true;
      };
      const originals = arr.filter(f => isPlayable(f) && String(f.source || '').toLowerCase() === 'original');
      let candidates = originals.length ? originals : arr.filter(f => isPlayable(f));
      if (!candidates.length) return { items: [], resolution: 'Auto', resolutionRank: 0, avgSizeMB: 0, hasArabicInFiles: false };

      // Prefer .mp4 over .ogv/.webm when the same episode exists in multiple formats
      const mp4List = candidates.filter(f => /\.(mp4|m4v|mov)$/i.test(String(f.name || '')));
      if (mp4List.length) candidates = mp4List;

      const seenUrls = new Set();
      const items = [];
      let bestRes = { label: 'Auto', rank: 0, height: 0 };
      let totalBytes = 0;
      let sizedCount = 0;
      let hasArabicInFiles = false;

      candidates.forEach((f, idx) => {
        const rawName = String(f.name || '');
        if (/[\u0600-\u06FF]|arabic|مترجم|عربي|\b(?:ar|ara)\b/i.test(rawName)) hasArabicInFiles = true;
        const encodedPath = rawName.split('/').map(seg => encodeURIComponent(seg)).join('/');
        const fullUrl = `https://archive.org/download/${encodeURIComponent(id)}/${encodedPath}`;
        if (seenUrls.has(fullUrl)) return;
        seenUrls.add(fullUrl);
        const epNum = extractEpisodeNumberFromFilename(rawName, idx + 1);
        const resInfo = detectResolutionFromFileMeta(f);
        if (resInfo.rank > bestRes.rank) bestRes = resInfo;
        const sz = Number(f.size) || 0;
        if (sz > 0) { totalBytes += sz; sizedCount++; }
        items.push(Object.assign(buildBatchQueueEntry(epNum, fullUrl, ''), {
          fileName: rawName.split('/').pop() || rawName,
          sizeMB: sz > 0 ? Math.round(sz / (1024 * 1024)) : 0,
          resLabel: resInfo.label
        }));
      });

      items.sort((a, b) => a.number - b.number || a.url.localeCompare(b.url));
      const avgSizeMB = sizedCount ? Math.round((totalBytes / sizedCount) / (1024 * 1024)) : 0;
      if (bestRes.rank === 0 && avgSizeMB >= 280) bestRes = { label: '1080p', rank: 3, height: 1080 };
      else if (bestRes.rank === 0 && avgSizeMB >= 130) bestRes = { label: '720p', rank: 2, height: 720 };

      return { items, resolution: bestRes.label, resolutionRank: bestRes.rank, avgSizeMB, hasArabicInFiles };
    }

    function buildCleanAnimeSearchTerms(work) {
      if (!work) return { baseEn: '', baseAr: '', seasonNum: 0, romaji: '' };
      const rawEn = String(loc(work.title, 'en') || '').trim();
      const rawAr = String(loc(work.title, 'ar') || '').trim();
      const seasonMatch = (rawEn + ' ' + rawAr + ' ' + loc(work.seasonLabel, 'en')).match(/(?:season|s|part|الموسم)\s*0?(\d+)/i);
      const seasonNum = seasonMatch ? Number(seasonMatch[1]) : 0;
      const stripSeason = (s) => String(s || '')
        .replace(/\((?:anime|tv|ova|dub|sub|20\d{2}|19\d{2})\)/gi, '')
        .replace(/[—–-]\s*(?:season|الموسم|الجزء|part|final).*$/i, '')
        .replace(/\b(?:season\s*\d+|s\d+|part\s*\d+|final\s*season)\b/gi, '')
        .replace(/^أنمي\s+/i, '')
        .replace(/\s+/g, ' ')
        .trim();
      const baseEn = stripSeason(rawEn) || rawEn;
      const baseAr = stripSeason(rawAr) || rawAr;
      const romaji = (work.aliases || []).find(al => {
        const s = String(al || '').trim();
        return /^[A-Za-z0-9\s:'.-]{4,50}$/.test(s) && s.toLowerCase() !== baseEn.toLowerCase() && s.toLowerCase() !== rawEn.toLowerCase();
      }) || '';
      return { baseEn, baseAr, seasonNum, romaji: stripSeason(romaji) };
    }

    function escapeArchiveQueryStr(s) {
      return String(s || '').replace(/["\\()[\]{}:^~!]/g, ' ').replace(/\s+/g, ' ').trim();
    }

    function updateArchiveSearchStatusUI(txt) {
      ownerArchSearchStatus = txt;
      const el = document.getElementById('ob-arch-search-status');
      if (el) el.textContent = txt;
    }

    async function ownerAutoSearchArchiveForAnime() {
      ownerSyncBatchInputsFromDom();
      const isAr = state.lang === 'ar';
      const work = getAllManga({ includeHidden: true }).find(w => w.id === ownerSelectedAnimeId);
      if (!work) return;
      if (ownerArchSearchBusy) return;

      stopArchivePreviewVideo();
      ownerArchSearchBusy = true;
      ownerArchSearchForAnimeId = work.id;
      ownerArchSearchResults = [];
      ownerArchSearchAbortCtrl = new AbortController();
      const signal = ownerArchSearchAbortCtrl.signal;
      ownerArchSearchStatus = isAr ? '🔍 جاري البحث في Archive.org عن مجلدات الحلقات...' : '🔍 Searching Archive.org for episode folders...';
      renderOwnerModal();

      const terms = buildCleanAnimeSearchTerms(work);
      const customQ = escapeArchiveQueryStr(ownerArchSearchQuery);
      const cleanEn = escapeArchiveQueryStr(terms.baseEn);
      const cleanAr = escapeArchiveQueryStr(terms.baseAr);
      const cleanRom = escapeArchiveQueryStr(terms.romaji);

      const searchQueries = [];
      if (customQ) {
        if (ownerArchSearchPreferArabic) {
          searchQueries.push(`("${customQ}") AND (مترجم OR عربي OR arabic OR ar) AND mediatype:(movies)`);
        }
        searchQueries.push(`("${customQ}") AND mediatype:(movies)`);
      } else {
        if (cleanEn) {
          if (ownerArchSearchPreferArabic) {
            searchQueries.push(`("${cleanEn}") AND (مترجم OR عربي OR arabic OR sub) AND mediatype:(movies)`);
          }
          if (cleanAr && cleanAr !== cleanEn) {
            searchQueries.push(`("${cleanAr}") AND mediatype:(movies)`);
          }
          if (cleanRom && cleanRom !== cleanEn) {
            searchQueries.push(`("${cleanRom}") AND mediatype:(movies)`);
          }
          searchQueries.push(`("${cleanEn}") AND mediatype:(movies)`);
        } else if (cleanAr) {
          searchQueries.push(`("${cleanAr}") AND mediatype:(movies)`);
        }
      }

      try {
        const docMap = new Map();
        for (let qi = 0; qi < searchQueries.length && docMap.size < 14; qi++) {
          if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
          const url = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(searchQueries[qi])}&fl[]=identifier&fl[]=title&fl[]=description&fl[]=language&fl[]=downloads&sort[]=downloads+desc&rows=12&page=1&output=json`;
          try {
            const res = await fetch(url, { signal });
            if (!res.ok) continue;
            const j = await res.json();
            const docs = (j && j.response && Array.isArray(j.response.docs)) ? j.response.docs : [];
            docs.forEach(d => {
              if (d && d.identifier && !docMap.has(d.identifier)) {
                docMap.set(d.identifier, d);
              }
            });
          } catch (e) {
            if (e && e.name === 'AbortError') throw e;
          }
        }

        const rawDocs = Array.from(docMap.values()).slice(0, 10);
        if (!rawDocs.length) {
          ownerArchSearchStatus = isAr
            ? 'لم يُعثر على مجلدات مطابقة في Archive.org بهذا الاسم — جرّب كتابة الاسم الإنجليزي أو الياباني المختصر في خانة البحث بالأعلى.'
            : 'No matching Archive.org folders found — try a shorter English or Romaji query above.';
          showToast(isAr ? 'لم يُعثر على مجلدات في Archive.org — جرّب تعديل كلمة البحث' : 'No Archive.org folders found', 'danger');
          return;
        }

        updateArchiveSearchStatusUI(isAr
          ? `🔎 تم العثور على ${rawDocs.length} مرشّح — جاري فحص الدقة وعدد الحلقات... (0/${rawDocs.length})`
          : `🔎 Inspecting ${rawDocs.length} folders for quality & episodes... (0/${rawDocs.length})`);

        const inspected = [];
        let checked = 0;
        const tokenBag = normalizeArabic(`${cleanEn} ${cleanAr} ${cleanRom}`).split(' ').filter(tok => tok.length >= 3);

        for (let i = 0; i < rawDocs.length; i += 3) {
          if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
          const slice = rawDocs.slice(i, i + 3);
          const batchRes = await Promise.all(slice.map(async (doc) => {
            const id = String(doc.identifier || '').trim();
            const cCtrl = new AbortController();
            const cTimer = setTimeout(() => cCtrl.abort(), 9500);
            const onOuterAbort = () => cCtrl.abort();
            signal.addEventListener('abort', onOuterAbort, { once: true });
            try {
              const mr = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, { signal: cCtrl.signal });
              if (!mr.ok) return null;
              const md = await mr.json();
              const extracted = extractArchivePlayableEpisodes(id, md && md.files);
              if (!extracted.items.length) return null;

              const titleStr = Array.isArray(doc.title) ? doc.title.join(' ') : String(doc.title || (md && md.metadata && md.metadata.title) || id);
              const descStr = Array.isArray(doc.description) ? doc.description.join(' ') : String(doc.description || (md && md.metadata && md.metadata.description) || '');
              const langStr = Array.isArray(doc.language) ? doc.language.join(' ') : String(doc.language || (md && md.metadata && md.metadata.language) || '');
              const hay = `${titleStr} ${descStr} ${langStr} ${id}`;
              const hasArabic = extracted.hasArabicInFiles || /[\u0600-\u06FF]|\barabic\b|\bara\b|مترجم|عربي|مدبلج/i.test(hay);

              let score = 0;
              if (hasArabic) score += ownerArchSearchPreferArabic ? 48 : 15;
              if (extracted.resolutionRank === 4) score += 32;
              else if (extracted.resolutionRank === 3) score += 22;
              else if (extracted.resolutionRank === 2) score += 10;
              const epCnt = extracted.items.length;
              if (epCnt >= 6 && epCnt <= 200) score += 28;
              else if (epCnt >= 2) score += 16;
              else score += 4;

              const hayNorm = normalizeArabic(hay);
              tokenBag.forEach(tok => { if (hayNorm.includes(tok)) score += 9; });
              if (terms.seasonNum > 0) {
                const sRx = new RegExp(`(?:season|s|part|الموسم)\\s*0?${terms.seasonNum}\\b`, 'i');
                if (sRx.test(hay)) score += 18;
              }
              if (/dub(?:bed)?|english\s*dub/i.test(hay) && !hasArabic) score -= 18;

              return {
                identifier: id,
                title: titleStr.replace(/<[^>]*>/g, '').trim().slice(0, 120),
                epCount: epCnt,
                resolution: extracted.resolution,
                resolutionRank: extracted.resolutionRank,
                avgSizeMB: extracted.avgSizeMB,
                hasArabic,
                score,
                firstEp: extracted.items[0],
                items: extracted.items
              };
            } catch {
              return null;
            } finally {
              clearTimeout(cTimer);
              signal.removeEventListener('abort', onOuterAbort);
            }
          }));
          batchRes.forEach(r => { if (r) inspected.push(r); });
          checked += slice.length;
          updateArchiveSearchStatusUI(isAr
            ? `🔎 جاري فحص الدقة وعدد الحلقات... (${checked}/${rawDocs.length})`
            : `🔎 Inspecting quality & episodes... (${checked}/${rawDocs.length})`);
        }

        inspected.sort((a, b) => b.score - a.score || b.resolutionRank - a.resolutionRank || b.epCount - a.epCount);
        ownerArchSearchResults = inspected;
        if (inspected.length) {
          ownerArchSearchStatus = isAr
            ? `✅ تم العثور على ${inspected.length} مجلد جاهز للتشغيل — اضغط «▶ معاينة ح1» للتأكد من الترجمة العربية ثم «📦 استيراد».`
            : `✅ Found ${inspected.length} playable folders — tap Preview Ep1 to verify Arabic subs, then Import.`;
          showToast(isAr ? `🔍 تم العثور على ${inspected.length} مجلد في Archive.org!` : `🔍 Found ${inspected.length} Archive.org folders!`);
        } else {
          ownerArchSearchStatus = isAr
            ? 'المجلدات التي ظهرت لا تحتوي على ملفات MP4 قابلة للتشغيل — جرّب تعديل كلمة البحث (مثل الاسم الإنجليزي فقط).'
            : 'Matched folders contained no playable MP4 files — try adjusting the search query.';
        }
      } catch (err) {
        if (err && err.name === 'AbortError') {
          ownerArchSearchStatus = isAr ? 'تم إيقاف البحث.' : 'Search cancelled.';
        } else {
          logSiteError('Archive Auto Search', (err && err.message) || 'Failed Archive.org search');
          ownerArchSearchStatus = isAr ? 'تعذّر الاتصال بـ Archive.org حالياً — حاول مجدداً.' : 'Failed to connect to Archive.org — please retry.';
          showToast(ownerArchSearchStatus, 'danger');
        }
      } finally {
        ownerArchSearchBusy = false;
        ownerArchSearchAbortCtrl = null;
        renderOwnerModal();
      }
    }

    function ownerToggleArchivePreview(identifier) {
      if (ownerArchPreviewId === identifier) {
        stopArchivePreviewVideo();
        renderOwnerModal();
        return;
      }
      stopArchivePreviewVideo();
      ownerArchPreviewId = identifier;
      renderOwnerModal();
    }

    function ownerSeekArchivePreview(sec) {
      const vid = document.getElementById('ob-arch-preview-video');
      if (!vid) return;
      try {
        const target = Math.max(0, Number(sec) || 95);
        vid.currentTime = vid.duration ? Math.min(vid.duration - 2, target) : target;
        vid.play().catch(() => {});
      } catch {}
    }

    function ownerImportArchiveSearchResult(identifier) {
      const isAr = state.lang === 'ar';
      const found = ownerArchSearchResults.find(r => r && r.identifier === identifier);
      if (!found || !found.items || !found.items.length) return;
      ownerSyncBatchInputsFromDom();
      stopArchivePreviewVideo();
      if (found.resolution && ['1080p', '720p', '480p', '360p', 'Auto'].includes(found.resolution)) {
        ownerBatchQuality = found.resolution;
      }
      ownerBatchArchiveInput = `https://archive.org/details/${found.identifier}`;
      ownerBatchQueue = found.items.map(it => buildBatchQueueEntry(it.number, it.url, ''));
      renderOwnerModal();
      showToast(isAr
        ? `📦 تم استيراد ${ownerBatchQueue.length} حلقة بدقة ${ownerBatchQuality} إلى معاينة الدفعة — اضغط «حفظ ومزامنة» بالأسفل للاعتماد!`
        : `📦 Loaded ${ownerBatchQueue.length} episodes (${ownerBatchQuality}) into preview — tap Save & Sync below!`, undefined, 6000);
    }


    // ---- ARCHIVE.ORG UPLOADER LIBRARY EXPLORER (Discover all anime uploaded by the same user) ----
    let ownerArchUploaderBusy = false;
    let ownerArchUploaderName = '';
    let ownerArchUploaderStatus = '';
    let ownerArchUploaderItems = [];

    async function ownerExploreArchiveUploader() {
      ownerSyncBatchInputsFromDom();
      const isAr = state.lang === 'ar';
      const id = parseArchiveFolderIdentifier(ownerBatchArchiveInput);
      if (!id) {
        showToast(isAr ? 'الصق رابط حلقة أو مجلد من Archive.org أولاً لاكتشاف مكتبة صاحبه' : 'Paste an Archive.org link first to explore its uploader library', 'danger');
        return;
      }
      if (ownerArchUploaderBusy) return;
      ownerArchUploaderBusy = true;
      ownerArchUploaderName = '';
      ownerArchUploaderItems = [];
      ownerArchUploaderStatus = isAr ? '🔎 جاري معرفة حساب رافع هذا المجلد وجلب مكتبة أنمياته...' : '🔎 Fetching uploader account & library...';
      renderOwnerModal();

      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 16000);
      try {
        const metaRes = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, { signal: ctrl.signal });
        if (!metaRes.ok) throw new Error('META_HTTP_' + metaRes.status);
        const metaJson = await metaRes.json();
        const md = (metaJson && metaJson.metadata) || {};
        const uploaderRaw = Array.isArray(md.uploader) ? md.uploader[0] : (md.uploader || '');
        const creatorRaw = Array.isArray(md.creator) ? md.creator[0] : (md.creator || '');
        const uploader = String(uploaderRaw || '').trim();
        const creator = String(creatorRaw || '').trim();
        if (!uploader && !creator) {
          ownerArchUploaderStatus = isAr ? 'لم يُسجّل اسم رافع عام لهذا المجلد في Archive.org.' : 'No public uploader found for this folder.';
          return;
        }
        ownerArchUploaderName = uploader || creator;
        const field = uploader ? 'uploader' : 'creator';
        const qVal = escapeArchiveQueryStr(ownerArchUploaderName);
        const searchUrl = `https://archive.org/advancedsearch.php?q=${encodeURIComponent(`${field}:("${qVal}") AND mediatype:(movies)`)}&fl[]=identifier&fl[]=title&fl[]=downloads&fl[]=date&sort[]=downloads+desc&rows=40&page=1&output=json`;
        const sRes = await fetch(searchUrl, { signal: ctrl.signal });
        if (!sRes.ok) throw new Error('SEARCH_HTTP_' + sRes.status);
        const sJson = await sRes.json();
        const docs = (sJson && sJson.response && Array.isArray(sJson.response.docs)) ? sJson.response.docs : [];
        ownerArchUploaderItems = docs.filter(d => d && d.identifier).map(d => ({
          identifier: String(d.identifier).trim(),
          title: (Array.isArray(d.title) ? d.title.join(' ') : String(d.title || d.identifier)).replace(/<[^>]*>/g, '').trim().slice(0, 110),
          downloads: Number(d.downloads || 0)
        }));
        ownerArchUploaderStatus = ownerArchUploaderItems.length
          ? (isAr ? `✅ تم العثور على ${ownerArchUploaderItems.length} مجلد في مكتبة «${ownerArchUploaderName}» — اضغط «📦 سحب» لأي موسم!` : `✅ Found ${ownerArchUploaderItems.length} folders by "${ownerArchUploaderName}"!`)
          : (isAr ? `لم يُعثر على مجلدات فيديو أخرى في حساب «${ownerArchUploaderName}».` : `No other video folders found for "${ownerArchUploaderName}".`);
      } catch {
        ownerArchUploaderStatus = isAr ? 'تعذّر الاتصال بـ Archive.org حالياً — حاول مجدداً.' : 'Failed to reach Archive.org — please retry.';
        showToast(ownerArchUploaderStatus, 'danger');
      } finally {
        clearTimeout(timer);
        ownerArchUploaderBusy = false;
        renderOwnerModal();
      }
    }

    async function ownerImportFromUploaderItem(identifier) {
      if (!identifier) return;
      ownerBatchArchiveInput = `https://archive.org/details/${identifier}`;
      const inp = document.getElementById('ob-archive-url');
      if (inp) inp.value = ownerBatchArchiveInput;
      await ownerFetchArchiveFolder();
    }

    async function ownerFetchArchiveFolder() {
      ownerSyncBatchInputsFromDom();
      const isAr = state.lang === 'ar';
      const id = parseArchiveFolderIdentifier(ownerBatchArchiveInput);
      if (!id) {
        const rawUrl = String(ownerBatchArchiveInput || '').trim();
        const isDirectMedia = /^https?:\/\/.+\.(?:mp4|m3u8|webm|mov)(?:[?#].*)?$/i.test(rawUrl);
        if (isDirectMedia) {
          const hasExpiry = /[?&](?:e|exp|expires|t|token|sig|signature)=/i.test(rawUrl);
          showToast(isAr
            ? (hasExpiry
              ? 'هذا رابط فيديو مباشر لحلقة واحدة (وليس مجلد Archive.org) ويحمل توكن مؤقت قد تنتهي صلاحيته — أضفه في «لصق جماعي» أو «حلقة واحدة»، ويُفضل روابط دائمة.'
              : 'هذا رابط فيديو مباشر لحلقة واحدة وليس مجلد Archive.org — انتقل إلى تبويب «لصق جماعي» أو «حلقة واحدة» لإضافته.')
            : 'This is a single direct video link, not an Archive.org folder — use Bulk Paste or Single Episode mode instead.', 'danger', 8500);
        } else {
          showToast(isAr ? 'الصق رابط حلقة أو مجلد صالح من Archive.org' : 'Paste a valid Archive.org file or folder link', 'danger');
        }
        return;
      }
      if (ownerBatchBusy) return;
      stopArchivePreviewVideo();
      ownerBatchBusy = true;
      renderOwnerModal();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 16000);
      try {
        const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP_${res.status}`);
        const data = await res.json();
        const extracted = extractArchivePlayableEpisodes(id, data && data.files);
        if (!extracted.items.length) {
          showToast(isAr ? 'لم يُعثر على ملفات فيديو (.mp4) داخل هذا المجلد في Archive.org' : 'No playable video files found in this Archive.org folder', 'danger');
          return;
        }
        if (extracted.resolution && ['1080p', '720p', '480p', '360p', 'Auto'].includes(extracted.resolution)) {
          ownerBatchQuality = extracted.resolution;
        }
        ownerBatchQueue = extracted.items.map(it => buildBatchQueueEntry(it.number, it.url, ''));
        showToast(isAr
          ? `📦 تم سحب ${ownerBatchQueue.length} حلقة (${ownerBatchQuality}) من مجلد Archive.org! راجعها ثم اضغط حفظ الكل.`
          : `📦 Fetched ${ownerBatchQueue.length} episodes (${ownerBatchQuality}) from Archive.org!`);
      } catch (err) {
        logSiteError('Archive Batch Fetch', (err && err.message) || 'Failed to fetch archive.org metadata');
        showToast(isAr ? 'تعذّر قراءة مجلد Archive.org — تأكد من الرابط أو جرّب وضع النمط المتسلسل' : 'Failed to fetch Archive.org folder metadata', 'danger');
      } finally {
        clearTimeout(timer);
        ownerBatchBusy = false;
        renderOwnerModal();
      }
    }

    function ownerAutoConvertPatternFromUrl() {
      ownerSyncBatchInputsFromDom();
      const isAr = state.lang === 'ar';
      const raw = (ownerBatchPatternInput || '').trim();
      if (!raw) {
        showToast(isAr ? 'الصق رابط حلقة أولاً لتحويله إلى نمط' : 'Paste an episode URL first', 'danger');
        return;
      }
      if (/\{0*n\}/i.test(raw)) {
        showToast(isAr ? 'الرابط يحتوي بالفعل على {n}' : 'Pattern already contains {n}');
        return;
      }
      const converted = raw.replace(/(\d+)(\.[a-z0-9]{2,5}(?:[?#].*)?)$/i, (_, digits, ext) => {
        const token = (digits.length >= 2 && digits.startsWith('0')) ? (digits.length >= 3 ? '{00n}' : '{0n}') : '{n}';
        return token + ext;
      });
      if (converted === raw) {
        showToast(isAr ? 'لم يُعثر على رقم حلقة قبل الامتداد — اكتب {n} يدوياً مكان رقم الحلقة' : 'Could not detect episode number — place {n} manually', 'danger');
        return;
      }
      ownerBatchPatternInput = converted;
      renderOwnerModal();
      showToast(isAr ? 'تم تحويل الرابط إلى نمط متسلسل ✨' : 'Converted URL to pattern ✨');
    }

    function ownerGeneratePatternBatch() {
      ownerSyncBatchInputsFromDom();
      const isAr = state.lang === 'ar';
      let pattern = (ownerBatchPatternInput || '').trim();
      if (!pattern) {
        showToast(isAr ? 'أدخل رابط النمط أولاً (مثال: https://.../ep_{n}.mp4)' : 'Enter a URL pattern first', 'danger');
        return;
      }
      if (!/\{0*n\}/i.test(pattern)) {
        const auto = pattern.replace(/(\d+)(\.[a-z0-9]{2,5}(?:[?#].*)?)$/i, (_, digits, ext) => {
          const token = (digits.length >= 2 && digits.startsWith('0')) ? (digits.length >= 3 ? '{00n}' : '{0n}') : '{n}';
          return token + ext;
        });
        if (auto !== pattern) {
          pattern = auto;
          ownerBatchPatternInput = auto;
        } else {
          showToast(isAr ? 'ضع {n} مكان رقم الحلقة داخل الرابط (أو {0n} للترقيم 01، 02)' : 'Include {n} (or {0n}) where the episode number goes', 'danger');
          return;
        }
      }
      const from = Math.max(0, Math.floor(parseNonNegNum(ownerBatchPatternFrom, 1)));
      const to = Math.max(from, Math.floor(Number(ownerBatchPatternTo) || from));
      if (to - from + 1 > 200) {
        showToast(isAr ? 'الحد الأقصى للدفعة الواحدة هو 200 حلقة' : 'Maximum 200 episodes per batch', 'danger');
        return;
      }
      const items = [];
      for (let n = from; n <= to; n++) {
        const url = pattern
          .replace(/\{00n\}/gi, String(n).padStart(3, '0'))
          .replace(/\{0n\}/gi, String(n).padStart(2, '0'))
          .replace(/\{n\}/gi, String(n));
        items.push(buildBatchQueueEntry(n, url, ''));
      }
      ownerBatchQueue = items;
      renderOwnerModal();
      showToast(isAr ? `🔢 تم توليد ${items.length} حلقة بنجاح — راجعها ثم اضغط حفظ الكل` : `🔢 Generated ${items.length} episodes`);
    }

    function ownerParseBulkPasteBatch() {
      ownerSyncBatchInputsFromDom();
      const isAr = state.lang === 'ar';
      const lines = String(ownerBatchPasteInput || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      if (!lines.length) {
        showToast(isAr ? 'الصق رابطاً واحداً على الأقل في المربع' : 'Paste at least one URL line', 'danger');
        return;
      }
      let nextNum = parseNonNegNum(ownerBatchPasteStart, 1);
      const items = [];
      const knownSrvRx = /^(?:dropbox|archive\.org|mp4upload|uqload|yourupload|michi|vidmoly|sendvid|videa|sibnet|yon[ag]play|soraplay|hgcloud|streamwish|filemoon|vidhide|dood|mixdrop|lulu|voe|mega|google drive|ok\.ru|vk|مباشر|سيرفر)/i;
      lines.forEach(line => {
        let num = nextNum;
        let title = '';
        let srvName = '';
        let url = '';
        const pipeParts = line.split('|').map(p => p.trim()).filter(Boolean);
        if (pipeParts.length >= 2) {
          const urlPart = pipeParts.find(p => /^https?:\/\//i.test(p));
          if (urlPart) {
            url = urlPart;
            const others = pipeParts.filter(p => p !== urlPart);
            if (others.length && /^\d+(?:\.\d+)?$/.test(others[0])) {
              num = Number(others[0]);
              if (others[1] && others[2]) {
                srvName = others[1];
                title = others[2];
              } else if (others[1]) {
                if (knownSrvRx.test(others[1])) srvName = others[1];
                else title = others[1];
              }
            } else if (others.length) {
              if (knownSrvRx.test(others[0])) srvName = others[0];
              else title = others[0];
            }
          }
        }
        if (!url) {
          const pref = line.match(/^(\d+(?:\.\d+)?)\s*[-:,\s]+\s*(https?:\/\/\S+)/i);
          if (pref) {
            num = Number(pref[1]);
            url = pref[2];
          } else {
            const anyUrl = line.match(/(https?:\/\/\S+)/i);
            if (anyUrl) url = anyUrl[1];
          }
        }
        if (url) {
          items.push(buildBatchQueueEntry(num, url, title, srvName));
          nextNum = Math.floor(num) + 1;
        }
      });
      if (!items.length) {
        showToast(isAr ? 'لم يُعثر على روابط صالحة تبدأ بـ https://' : 'No valid https:// URLs found', 'danger');
        return;
      }
      items.sort((a, b) => a.number - b.number);
      ownerBatchQueue = items;
      renderOwnerModal();
      const tempWarnCnt = items.filter(it => it.kind === 'video' && /[?&](?:e|exp|expires|t|token|sig|signature|sbsr|bip)=/i.test(it.url)).length;
      showToast(tempWarnCnt > 0
        ? (isAr ? `📋 تم تجهيز ${items.length} حلقة — تنبيه: ${tempWarnCnt} منها يحمل توكن مؤقت أو مقفول على IP وقد يتوقف لاحقاً!` : `📋 Parsed ${items.length} episodes (Warning: ${tempWarnCnt} look temporary/IP-locked!)`)
        : (isAr ? `📋 تم تجهيز ${items.length} حلقة للمعاينة` : `📋 Parsed ${items.length} episodes for review`),
        tempWarnCnt > 0 ? 'danger' : undefined, tempWarnCnt > 0 ? 7500 : undefined);
    }

    // ---- SAFARI BOOKMARKLET HELPER (1-Tap Season Extractor for Animerco & WitAnime) ----
    const SAYRO_SAFARI_BOOKMARKLET = "javascript:(function(){var ex=document.getElementById('sayro-bm-root');if(ex){ex.remove();return;}var SAYRO_BASE='https://rhmdan927-pixe.github.io/sayro/';var stopFlag=false,cachedAjax='',pvEpIdx=0,pvSrvIdx=0;var BAD=/youtube\\.com\\/(?:@|channel|c|user)|facebook|twitter|x\\.com|instagram|t\\.me\\/|discord\\.|tiktok|whatsapp|doubleclick|googlesyndication|googleadservices|adservice|exoclick|popads|propeller|bc\\.game|1xbet|disqus|captcha|cdn-cgi|a-ads|renamereptiliantrance|cloudflareinsights\\.com|beacon\\.min\\.js|challenges\\.cloudflare|cdn\\.jsdelivr|cdnjs\\.cloudflare|unpkg\\.com|gravatar|wp-content\\/(?:themes|plugins|uploads)|fonts\\.googleapis|gstatic|analytics|googletagmanager|\\.(?:css|js|mjs|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot)(?:$|[?/#])/i;var KNOWN=/dropbox\\.com\\/(?:scl\\/fi|s)\\/|dropboxusercontent\\.com\\/|mp4upload\\.[a-z]{2,8}\\/|uqload\\.[a-z]{2,8}\\/|yourupload\\.[a-z]{2,8}\\/|michi(?:player)?\\.[a-z]{2,8}\\/|vidmoly\\.[a-z]{2,8}\\/|sendvid\\.com\\/|videa\\.hu\\/|sibnet\\.ru\\/|yon[ag]play\\.[a-z]{2,8}\\/|soraplay\\.[a-z]{2,8}\\/|hg(?:cloud|link|play|hub|stream)\\.[a-z]{2,8}\\/|(?:haxloppd|davioad|dumbalag|cybervynx|gradehgplus|taylorplayer|auvexiug|dhtpre|peytonepre|movearnpre|dingtezuni|smoothpre|minochinos|ds2play|d0000?d|luluvdo|videzz|megacloud|rabbitstream|streamable)\\.[a-z]{2,8}\\/|(?:streamwish|sfastwish|strwish|flaswish|awish|dwish|mwish|wishfast|wishonly|vidhide\\w*|earnvids|ryderjet|filemoon|moonplayer|voe|dood(?:stream)?|mixdrop|lulustream|streamtape|vidoza)\\.[a-z]{2,8}\\/|archive\\.org\\/(?:download|embed|details)\\/|google\\.com\\/file\\/d\\/|blogger\\.com\\/video\\.g\\?|mega\\.nz\\/|ok\\.ru\\/(?:video|videoembed)\\/\\d+|vk(?:video)?\\.(?:com|ru)\\/video_ext|dailymotion\\.com\\/|dai\\.ly\\/|vimeo\\.com\\/|(?:media|video)delivery\\.net\\/|cloudflarestream\\.com\\/|\\.r2\\.dev\\/|\\.(?:mp4|m3u8|webm|m4v)(?:$|\\?)/i;var SRV_NAME_RX=/^(?:mp4upload|uqload|yourupload|michi|vidmoly|hgcloud|hglink|hgplay|yon[ag]play|soraplay|streamwish|filemoon|vidhide|earnvids|voe|dood|mixdrop|lulustream|streamtape|vidoza|sibnet|sendvid|videa|archive|dropbox|mega|google|drive|ok\\.ru|vk|dailymotion|4shared|fembed|mediafire|mycloud|megacloud|rabbitstream|server|سيرفر|مشغل)/i;var SAFE_ORD=['dropbox','direct','archive','mp4upload','uqload','yourupload','michi','yonaplay','soraplay','hgcloud','clean','google','mega','stream','other'];function norm(raw){if(!raw)return '';var u=String(raw).trim().replace(/\\\\x2f/gi,'/').replace(/\\\\x3a/gi,':').replace(/\\\\u002F/gi,'/').replace(/\\\\u0026/gi,'&').replace(/\\\\\\\\\\//g,'/').replace(/\\\\\\//g,'/').replace(/&amp;/g,'&').replace(/&quot;/g,'').replace(/^[\"'`\\\\]+|[\"'`\\\\]+$/g,'');if(u.indexOf('//')===0)u='https:'+u;if(u.indexOf('/')===0)u=location.origin+u;if(!/^https?:\\/\\//i.test(u)||BAD.test(u))return '';if(/dropbox\\.com\\/(?:scl\\/fi|s)\\/|dropboxusercontent\\.com\\//i.test(u)){try{var du=new URL(u);du.searchParams.delete('dl');du.searchParams.set('raw','1');return du.href;}catch(e){}}var m;if((m=u.match(/mp4upload\\.[a-z]{2,8}\\/(?:embed-)?([A-Za-z0-9]{8,20})/i)))return 'https://www.mp4upload.com/embed-'+m[1]+'.html';if((m=u.match(/(uqload\\.[a-z]{2,8})\\/(?:embed-)?([A-Za-z0-9]{8,20})/i)))return 'https://'+m[1].toLowerCase()+'/embed-'+m[2]+'.html';if((m=u.match(/yourupload\\.[a-z]{2,8}\\/(?:watch|embed)\\/([A-Za-z0-9_-]+)/i)))return 'https://www.yourupload.com/embed/'+m[1];if((m=u.match(/(?:drive|docs)\\.google\\.com\\/file\\/d\\/([A-Za-z0-9_-]+)/i)))return 'https://drive.google.com/file/d/'+m[1]+'/preview';if((m=u.match(/mega\\.nz\\/(?:file|embed)\\/([A-Za-z0-9_-]+)[#!]([A-Za-z0-9_-]+)/i)))return 'https://mega.nz/embed/'+m[1]+'#'+m[2];if((m=u.match(/mega\\.nz\\/(?:embed)?#!([A-Za-z0-9_-]+)!([A-Za-z0-9_-]+)/i)))return 'https://mega.nz/embed/'+m[1]+'#'+m[2];if((m=u.match(/ok\\.ru\\/(?:video|videoembed)\\/(\\d+)/i)))return 'https://ok.ru/videoembed/'+m[1];if((m=u.match(/(?:dailymotion\\.com\\/(?:video|embed\\/video)\\/|dai\\.ly\\/)([A-Za-z0-9]+)/i)))return 'https://www.dailymotion.com/embed/video/'+m[1];return u;}function decUrl(val){var s=String(val||'').trim();if(s.length<8)return '';if(/^https?:\\/\\//i.test(s)||s.indexOf('//')===0)return norm(s);var arr=[s];if(/^[A-Za-z0-9+/=_-]{12,}$/.test(s))arr.push(s.split('').reverse().join(''));for(var i=0;i<arr.length;i++){try{var d1=atob(arr[i].replace(/-/g,'+').replace(/_/g,'/')),m1=d1.match(/https?:\\/\\/[^\\s\"'<>\\\\]+/i);if(m1)return norm(m1[0]);var d2=atob(d1.trim().replace(/-/g,'+').replace(/_/g,'/')),m2=d2.match(/https?:\\/\\/[^\\s\"'<>\\\\]+/i);if(m2)return norm(m2[0]);}catch(e){}}try{var ud=decodeURIComponent(s),m3=ud.match(/https?:\\/\\/[^\\s\"'<>\\\\]+/i);if(m3)return norm(m3[0]);}catch(e){}return '';}function cls(u,l){var s=(u+' '+(l||'')).toLowerCase();if(/dropbox/.test(s))return 'dropbox';if(/\\.(?:mp4|m3u8|webm|m4v)(?:$|\\?)|\\.r2\\.dev/.test(u))return 'direct';if(/archive\\.org/.test(s))return 'archive';if(/mp4upload/.test(s))return 'mp4upload';if(/uqload/.test(s))return 'uqload';if(/yourupload/.test(s))return 'yourupload';if(/michi|vidmoly|sendvid|videa\\.hu|sibnet/.test(s))return 'michi';if(/hg(?:cloud|link|play)|haxloppd|davioad|dumbalag|gradehgplus/.test(s))return 'hgcloud';if(/yon[ag]play/.test(s))return 'yonaplay';if(/soraplay/.test(s))return 'soraplay';if(/wish|vidhide|earnvids|filemoon|voe|dood|ds2play|mixdrop|lulu|streamtape|vidoza|dhtpre|peytonepre|movearnpre/.test(s))return 'stream';if(/mega\\.nz/.test(s))return 'mega';if(/drive\\.google|docs\\.google|blogger\\.com\\/video/.test(s))return 'google';if(/ok\\.ru|vk\\.com|vkvideo|dailymotion|streamable|vimeo/.test(s))return 'clean';return 'other';}function srvPretty(tp,u){var m={dropbox:'Dropbox مباشر',direct:'مباشر MP4',archive:'Archive.org',mp4upload:'Mp4upload',uqload:'Uqload',yourupload:'Yourupload',michi:'Michi',hgcloud:'HGCloud',yonaplay:'YonaPlay',soraplay:'SoraPlay',google:'Google Drive',mega:'Mega',clean:'سيرفر نظيف'};if(m[tp])return m[tp];try{var h=(new URL(u)).hostname.replace(/^www\\./,'');if(/vidmoly/i.test(h))return 'Vidmoly';if(/sendvid/i.test(h))return 'Sendvid';if(/videa/i.test(h))return 'Videa';if(/sibnet/i.test(h))return 'Sibnet';if(/filemoon/i.test(h))return 'Filemoon';if(/streamwish|wish/i.test(h))return 'StreamWish';if(/vidhide|earnvids/i.test(h))return 'VidHide';if(/dood|ds2play/i.test(h))return 'DoodStream';if(/mixdrop/i.test(h))return 'Mixdrop';if(/lulu/i.test(h))return 'LuluStream';if(/voe/i.test(h))return 'VOE';if(/ok\\.ru/i.test(h))return 'OK.ru';if(/vk/i.test(h))return 'VK Video';return h.split('.')[0].slice(0,18);}catch(e){}return 'سيرفر 1';}function cln(s){return String(s||'').replace(/\\s+/g,' ').trim().slice(0,38);}function isWrap(u){return u&&u.indexOf(location.origin)===0&&/\\/player\\/|\\/embed\\/|trembed|trid=|pnonce=|\\/watch-?player|\\/frame/i.test(u);}function hasActionAttrs(el){if(!el)return false;return !!(el.getAttribute('data-embed-url')||el.getAttribute('data-url')||el.getAttribute('data-embed')||el.getAttribute('data-iframe')||el.getAttribute('data-video')||el.getAttribute('data-src')||((el.getAttribute('data-post')||el.getAttribute('data-id'))&&(el.getAttribute('data-nume')||el.getAttribute('data-server')||el.getAttribute('data-index'))));}function findBtns(doc){var seen=new Set(),seenKey={},out=[];function addEl(el){if(!el||seen.has(el)||el.closest('#sayro-bm-root,header,footer,nav,.episodes-list,#DivEpisodeList')||/^(IMG|SCRIPT|STYLE|IFRAME|VIDEO|SVG|PATH)$/.test(el.tagName))return;if(!hasActionAttrs(el)){var par=el.parentElement&&el.parentElement.closest('[data-post],[data-embed-url],[data-url],[data-embed],[data-iframe],[data-video],[data-src],.dooplay_player_option,.option[data-post]');if(par&&par!==el)return;}var txt=cln(el.textContent||el.getAttribute('title')||el.getAttribute('data-name')||el.getAttribute('data-server'));if(!txt||/^\\d{1,4}$/.test(txt)||/^(?:FHD|HD|SD|1080p|720p|480p)$/i.test(txt))return;var dk=(el.getAttribute('data-post')||el.getAttribute('data-id')||'')+'|'+(el.getAttribute('data-nume')||el.getAttribute('data-server')||el.getAttribute('data-index')||'')+'|'+(el.getAttribute('data-embed-url')||el.getAttribute('data-url')||'');if(dk!=='||'&&seenKey[dk])return;if(dk!=='||')seenKey[dk]=1;seen.add(el);out.push({el:el,act:hasActionAttrs(el),label:txt,low:(txt+' '+(el.getAttribute('data-name')||'')+' '+(el.getAttribute('title')||'')).toLowerCase()});}var sel='[data-embed-url],[data-post][data-nume],[data-id][data-nume],[data-post][data-server],[data-post][data-index],[data-url],[data-embed],[data-video],[data-iframe],[data-src],.dooplay_player_option,.option[data-post],#episode-servers a,#episode-servers button,.server-list a,.server-list button,.servers-list a,.servers-list button,ul.servers li a,ul.servers li button,[class*=\"server\"] button,[class*=\"server\"] a';Array.from(doc.querySelectorAll(sel)).forEach(addEl);Array.from(doc.querySelectorAll('button,a,[role=\"button\"],li,span,div')).forEach(function(el){if(seen.has(el)||el.children.length>3)return;var txt=cln(el.textContent);if(txt.length>=2&&txt.length<=30&&SRV_NAME_RX.test(txt)&&!/^(?:السيرفر:?|السيرفرات:?|server:?)$/i.test(txt))addEl(el);});return out;}function rankList(cands,pref,fb){var seen={},list=[];cands.forEach(function(c){var u=norm(c.url);if(!u||seen[u]||(u.indexOf(location.origin)===0&&!KNOWN.test(u)))return;seen[u]=1;if(!KNOWN.test(u)&&!c.fi&&pref!=='all')return;var tp=cls(u,c.label);list.push({url:u,type:tp,name:srvPretty(tp,u),label:cln(c.label)||tp});});list.sort(function(a,b){var x=SAFE_ORD.indexOf(a.type),y=SAFE_ORD.indexOf(b.type);return (x<0?99:x)-(y<0?99:y);});return list;}function pick(cands,pref,fb){var list=rankList(cands,pref,fb);if(!list.length)return null;if(pref.indexOf('dyn:')===0){var k=pref.slice(4).toLowerCase(),ex=list.find(function(x){return (x.label+' '+x.url+' '+x.type).toLowerCase().indexOf(k)>-1;});if(ex)return ex;if(!fb)return null;}else if(pref!=='auto'&&pref!=='all'&&pref!=='multi4'&&pref!=='multi3'){var h=list.find(function(x){return x.type===pref;});if(h)return h;if(!fb)return null;}return list[0];}function pickMulti(cands,maxN){var list=rankList(cands,'auto',true),out=[],seenName={};list.forEach(function(it){if(out.length>=maxN)return;var nk=it.name.toLowerCase();if(seenName[nk])return;seenName[nk]=1;out.push(it);});return out;}function scanDoc(doc,html){var out=[],wraps=[];function add(u,l,fi){var nu=norm(u);if(!nu)return;if(isWrap(nu)){if(wraps.indexOf(nu)<0)wraps.push(nu);return;}if(KNOWN.test(nu))out.push({url:nu,label:l||'',fi:!!fi});else if(fi&&nu.indexOf(location.origin)!==0)out.push({url:nu,label:l||'iframe',fi:true});}doc.querySelectorAll('video,video source').forEach(function(v){if(v.closest&&v.closest('#sayro-bm-root'))return;[v.currentSrc,v.src,v.getAttribute('src'),v.getAttribute('data-src')].forEach(function(x){if(x&&x.indexOf('blob:')!==0)add(x,'video',true);});});doc.querySelectorAll('iframe').forEach(function(f){if(f.closest&&f.closest('#sayro-bm-root'))return;[f.src,f.getAttribute('src'),f.getAttribute('data-src'),f.getAttribute('data-lazy-src')].forEach(function(x){if(x&&x!=='about:blank')add(x,'iframe',true);});try{if(f.contentDocument&&f.contentDocument!==doc){f.contentDocument.querySelectorAll('iframe,video,video source').forEach(function(el){var s=el.currentSrc||el.src||el.getAttribute('src')||el.getAttribute('data-src')||'';if(s&&s!=='about:blank'&&s.indexOf('blob:')!==0)add(s,'iframe',true);});}}catch(e){}});doc.querySelectorAll('[data-embed-url],[data-url],[data-embed],[data-src],[data-link],[data-href],[data-video],[data-code],[data-file],[data-iframe],[onclick]').forEach(function(el){if(el.closest('#sayro-bm-root,header,footer,nav'))return;var l=cln(el.textContent||el.getAttribute('data-name'));['data-embed-url','data-url','data-embed','data-src','data-link','data-href','data-video','data-code','data-file','data-iframe'].forEach(function(a){var v=el.getAttribute(a);if(v){var d=decUrl(v);if(d)add(d,l,true);}});var oc=el.getAttribute('onclick')||'';if(oc){var om=oc.match(/['\"](https?:\\/\\/[^'\"]+)['\"]/i);if(om)add(om[1],l,true);var ob=oc.match(/['\"]([A-Za-z0-9+/=_-]{20,360})['\"]/);if(ob){var od=decUrl(ob[1]);if(od)add(od,l,true);}}});doc.querySelectorAll('a[href]').forEach(function(a){if(!a.closest('#sayro-bm-root,footer,header,nav,.footer,.social,.share,.menu')&&KNOWN.test(a.getAttribute('href')||''))add(a.getAttribute('href'),cln(a.textContent),false);});var raw=String(html||'').replace(/\\\\x2f/gi,'/').replace(/\\\\x3a/gi,':').replace(/\\\\u002F/gi,'/').replace(/\\\\u0026/gi,'&').replace(/\\\\\\\\\\//g,'/').replace(/\\\\\\//g,'/').replace(/\\\\\"/g,'\"'),m;var ur=/https?:\\/\\/[^\\s\"'<>\\\\`]+/gi;while((m=ur.exec(raw))!==null){var c=m[0].replace(/[),.;]+$/,'');if(KNOWN.test(c)||isWrap(c))add(c,'html',false);}var ir=/<iframe[^>]+(?:src|data-src)=[\"']([^\"']+)[\"']/gi;while((m=ir.exec(raw))!==null)add(m[1],'iframe',true);var br=/[\"']((?:aHR0cHM6|aHR0cDov|PT0|aHR0)[A-Za-z0-9+/=_-]{14,420})[\"']/g;while((m=br.exec(raw))!==null){var du=decUrl(m[1]);if(du&&(KNOWN.test(du)||isWrap(du)))add(du,'b64',true);}return {cands:out,wraps:wraps};}function ajaxMeta(h){var s=String(h||''),au=location.origin+'/wp-admin/admin-ajax.php',am=s.match(/[\"'](https?:\\\\?\\/\\\\?\\/[^\"']*admin-ajax\\.php)[\"']/i);if(am)au=am[1].replace(/\\\\\\//g,'/');var acts=[],ar=/action['\"]?\\s*[:=]\\s*['\"]([a-zA-Z0-9_-]*(?:player|server|embed|video|stream|watch|ep)[a-zA-Z0-9_-]*)['\"]/gi,m;while((m=ar.exec(s))!==null)if(acts.indexOf(m[1])<0)acts.push(m[1]);['player_ajax','doo_player_ajax','get_player','load_player'].forEach(function(a){if(acts.indexOf(a)<0)acts.push(a);});var nm=s.match(/(?:nonce|security)['\"]?\\s*[:=]\\s*['\"]([a-f0-9]{8,24})['\"]/i);return {au:au,acts:acts,nc:nm?nm[1]:''};}function parseAjax(t){var s=String(t||'').trim();if(!s||s==='0'||s==='-1')return '';var c='';try{var j=JSON.parse(s);c=typeof j==='string'?j:(j&&(j.embed_url||j.url||j.src||j.embed||j.html||(j.data&&(j.data.embed_url||j.data.url||j.data))))||'';}catch(e){c=s;}c=String(c||'').replace(/\\\\u002F/gi,'/').replace(/\\\\u0026/gi,'&').replace(/\\\\\\//g,'/').replace(/&amp;/g,'&').replace(/&quot;/g,'\"');var im=c.match(/<iframe[^>]+(?:src|data-src)=[\"']([^\"']+)[\"']/i)||c.match(/src=[\"']([^\"']+)[\"']/i);if(im){var nu=norm(im[1]);if(nu)return nu;}var um=c.match(/https?:\\/\\/[^\\s\"'<>\\\\]+/i);if(um){var nu2=norm(um[0]);if(nu2)return nu2;}return decUrl(c);}async function req(url,opts,n){n=n||2;for(var i=0;i<n;i++){try{var r=await fetch(url,opts||{credentials:'include'});if(r.status===403||r.status===429){var tx='';try{tx=await r.text();}catch(e){}if(/just a moment|cf-challenge|cloudflare/i.test(tx))return {ok:false,cf:true,rl:false,url:r.url||url,text:tx};if(r.status===429)return {ok:false,cf:false,rl:true,url:r.url||url,text:tx};if(i<n-1){await new Promise(function(rs){setTimeout(rs,400*(i+1));});continue;}return {ok:false,cf:false,rl:false,url:r.url||url,text:tx};}if(r.ok)return {ok:true,cf:false,rl:false,url:r.url||url,text:await r.text()};if(i<n-1)await new Promise(function(rs){setTimeout(rs,220*(i+1));});}catch(e){if(i<n-1)await new Promise(function(rs){setTimeout(rs,220*(i+1));});}}return {ok:false,cf:false,rl:false,url:url,text:''};}async function unwrap(u,d){if((d=d||0)>2||!u)return [];var r=await req(u,{credentials:'include'},1);if(!r.ok)return [];var all=[];if(r.url&&r.url!==u&&r.url.indexOf(location.origin)!==0){var rf=norm(r.url);if(rf)all.push({url:rf,label:'redir',fi:true});}var ext=scanDoc((new DOMParser()).parseFromString(r.text,'text/html'),r.text);all=all.concat(ext.cands);if(!all.length&&ext.wraps.length&&d<2)for(var i=0;i<Math.min(2,ext.wraps.length);i++)if(ext.wraps[i]!==u)all=all.concat(await unwrap(ext.wraps[i],d+1));return all;}function bScore(b,p){var s=b.low,bonus=b.act?25:0;if(p.indexOf('dyn:')===0)return (s.indexOf(p.slice(4).toLowerCase())>-1?120:5)+bonus;var map={dropbox:/dropbox/,archive:/archive/,mp4upload:/mp4upload/,uqload:/uqload/,yourupload:/yourupload/,michi:/michi|vidmoly|sendvid|videa|sibnet/,hgcloud:/hg(?:cloud|link|play)/,yonaplay:/yon[ag]play/,soraplay:/soraplay/,mega:/mega/,google:/google|drive/};if(map[p])return (map[p].test(s)?115:5)+bonus;if(/dropbox/.test(s))return 108+bonus;if(/archive/.test(s))return 105+bonus;if(/mp4upload/.test(s))return 100+bonus;if(/uqload/.test(s))return 96+bonus;if(/yourupload/.test(s))return 92+bonus;if(/michi|vidmoly|sendvid|videa|sibnet/.test(s))return 88+bonus;if(/yon[ag]play/.test(s))return 85+bonus;if(/soraplay/.test(s))return 82+bonus;if(/hg(?:cloud|link|play)/.test(s))return 78+bonus;if(/google|drive/.test(s))return 65+bonus;if(/mega/.test(s))return 55+bonus;if(/ok\\.ru|vk|dailymotion|streamable/.test(s))return 70+bonus;return 25+bonus;}function matched(b,p){if(!b)return false;if(p==='all')return true;if(p==='auto')return ['dropbox','direct','archive','mp4upload','uqload','yourupload','michi','hgcloud','yonaplay','soraplay','stream'].indexOf(b.type)>-1;if(p.indexOf('dyn:')===0)return (b.label+' '+b.url+' '+b.type).toLowerCase().indexOf(p.slice(4).toLowerCase())>-1;return b.type===p;}async function resolveOneBtn(btn,meta){var el=btn.el,lbl=btn.label,res=[];var de=decUrl(el.getAttribute('data-embed-url')||el.getAttribute('data-url')||el.getAttribute('data-embed')||el.getAttribute('data-iframe')||el.getAttribute('data-video')||el.getAttribute('data-src'));if(de){if(isWrap(de)){var uw=await unwrap(de,0);uw.forEach(function(u){if(!u.label)u.label=lbl;});res=res.concat(uw);}else res.push({url:de,label:lbl,fi:true});if(res.length)return {res:res,cf:false,rl:false};}var post=el.getAttribute('data-post')||el.getAttribute('data-id')||'',nume=el.getAttribute('data-nume')||el.getAttribute('data-server')||el.getAttribute('data-index')||'';if(post&&nume){var tp=el.getAttribute('data-type')||'tv',nc=el.getAttribute('data-nonce')||el.getAttribute('data-security')||meta.nc||'';var ms=cachedAjax?[cachedAjax]:meta.acts.map(function(a){return 'wp:'+a;}).concat(['rest2','rest1']);for(var mi=0;mi<ms.length;mi++){if(stopFlag)break;var md=ms[mi],fd='';if(md==='rest2'||md==='rest1'){var rr=await req(location.origin+(md==='rest2'?'/wp-json/dooplayer/v2/'+encodeURIComponent(post)+'/'+encodeURIComponent(tp)+'/'+encodeURIComponent(nume):'/wp-json/dooplayer/v1/post/'+encodeURIComponent(post)+'?type='+encodeURIComponent(tp)+'&source='+encodeURIComponent(nume)),{credentials:'include'},1);if(rr.cf||rr.rl)return {res:res,cf:rr.cf,rl:rr.rl};if(rr.ok)fd=parseAjax(rr.text);}else{var bd='action='+encodeURIComponent(md.slice(3))+'&post='+encodeURIComponent(post)+'&nume='+encodeURIComponent(nume)+'&type='+encodeURIComponent(tp)+(nc?'&nonce='+encodeURIComponent(nc)+'&security='+encodeURIComponent(nc)+'&_wpnonce='+encodeURIComponent(nc):'');var r=await req(meta.au,{method:'POST',credentials:'include',headers:{'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8','X-Requested-With':'XMLHttpRequest'},body:bd},1);if(r.cf||r.rl)return {res:res,cf:r.cf,rl:r.rl};if(r.ok)fd=parseAjax(r.text);}if(fd){if(isWrap(fd)){var inn=await unwrap(fd,0);if(inn.length){cachedAjax=md;inn.forEach(function(u){if(!u.label)u.label=lbl;});res=res.concat(inn);break;}}else{cachedAjax=md;res.push({url:fd,label:lbl,fi:true});break;}}}}return {res:res,cf:false,rl:false};}async function resolveBtns(doc,html,pref,fb){var btns=findBtns(doc);if(!btns.length)return {cands:[],cf:false,rl:false};var isMulti=(pref==='multi4'||pref==='multi3'),maxWant=(pref==='multi3'?3:4);var actBtns=btns.filter(function(b){return b.act;});var pool=actBtns.length?actBtns:btns;var rk=pool.map(function(b){return {b:b,sc:bScore(b,isMulti?'auto':pref)};}).sort(function(a,b){return b.sc-a.sc;});var tg=isMulti?rk.slice(0,Math.min(8,rk.length)).map(function(x){return x.b;}):rk.filter(function(x){return fb?x.sc>0:x.sc>=100;}).map(function(x){return x.b;});if(!tg.length)tg=rk.slice(0,5).map(function(x){return x.b;});var meta=ajaxMeta(html),res=[];if(isMulti&&tg.length){var firstR=await resolveOneBtn(tg[0],meta);if(firstR.cf||firstR.rl)return {cands:res,cf:firstR.cf,rl:firstR.rl};res=res.concat(firstR.res);var rest=tg.slice(1);for(var ri=0;ri<rest.length&&pickMulti(res,maxWant).length<maxWant;ri+=2){if(stopFlag)break;var chunk=rest.slice(ri,ri+2);var prs=await Promise.all(chunk.map(function(b){return resolveOneBtn(b,meta);}));for(var pi=0;pi<prs.length;pi++){if(prs[pi].cf||prs[pi].rl)return {cands:res,cf:prs[pi].cf,rl:prs[pi].rl};res=res.concat(prs[pi].res);}}return {cands:res,cf:false,rl:false};}for(var i=0;i<tg.length;i++){if(stopFlag)break;var rr=await resolveOneBtn(tg[i],meta);if(rr.cf||rr.rl)return {cands:res,cf:rr.cf,rl:rr.rl};res=res.concat(rr.res);if(matched(pick(res,pref,false),pref))break;}return {cands:res,cf:false,rl:false};}async function liveCap(pref){async function grab(){var out=[],ws=[];document.querySelectorAll('iframe').forEach(function(f){if(f.closest('#sayro-bm-root'))return;var s=norm(f.src||f.getAttribute('src')||f.getAttribute('data-src')||'');if(s){if(isWrap(s))ws.push(s);else if(s.indexOf(location.origin)!==0)out.push({url:s,label:'live',fi:true});}});document.querySelectorAll('video,video source').forEach(function(v){if(v.closest('#sayro-bm-root'))return;var vs=norm(v.currentSrc||v.src||v.getAttribute('src')||'');if(vs&&vs.indexOf('blob:')!==0)out.push({url:vs,label:'video',fi:true});});if(!out.length&&ws.length)for(var wi=0;wi<Math.min(2,ws.length);wi++)out=out.concat(await unwrap(ws[wi],0));return out;}var g0=await grab(),h0=pick(g0,pref,false);if(matched(h0,pref))return h0;var btns=findBtns(document),tb=null;if(btns.length){var rk=btns.map(function(b){return {b:b,sc:bScore(b,pref)};}).sort(function(a,b){return b.sc-a.sc;});if(rk[0]&&rk[0].sc>20)tb=rk[0].b.el;}if(tb){try{tb.click();}catch(e){}}for(var w=0;w<7;w++){await new Promise(function(rs){setTimeout(rs,220);});var hit=pick(await grab(),pref,true);if(hit)return hit;}return pick(g0,pref,true);}function epNum(u,t,fb){var s=String(t||'').trim();if(/^\\d{1,4}(?:\\.\\d+)?$/.test(s))return Number(s);var m=s.match(/(?:الحلقة|حلقة|ep(?:isode)?|e)\\s*[-_.:#]?\\s*(\\d+(?:\\.\\d+)?)/i)||String(u||'').match(/(?:episode|ep|الحلقة|حلقة)[-_/%]*(\\d+(?:\\.\\d+)?)(?:\\/|$|\\?)/i);if(m)return Number(m[1]);var ns=String(u||'').match(/\\d+/g);if(ns&&ns.length){var lv=Number(ns[ns.length-1]);if(lv>=0&&lv<2500)return lv;}return fb;}function epStem(u){try{var segs=decodeURIComponent((new URL(u)).pathname).split('/').filter(Boolean);var last=segs[segs.length-1]||'';if(/^\\d+$/.test(last)&&segs.length>=2)last=segs[segs.length-2];return last.toLowerCase().replace(/(?:[-_](?:episode|ep|الحلقة|حلقة)[-_]?\\d+.*)$/i,'').replace(/[-_]\\d+$/,'').replace(/[^a-z0-9\\u0600-\\u06FF]+/g,'');}catch(e){return '';}}function findEps(){var mp={},ls=[];function add(h,t){if(!h||h.indexOf(location.origin)!==0)return;var ch=h.split('#')[0],p='';try{p=(new URL(ch)).pathname.toLowerCase();}catch(e){return;}if(/^\\/(?:episodes?|watch|ep)\\/?$/i.test(p)||/\\/(?:anime-list|genres|season|category|tag|page|login|register|search|blog|user|profile|dmca|privacy)/i.test(p)||mp[ch])return;mp[ch]=1;ls.push({num:epNum(ch,t,ls.length+1),url:ch,stem:epStem(ch)});}Array.from(document.querySelectorAll('a[href]')).forEach(function(a){if(a.closest('#sayro-bm-root,footer,header,nav,aside,.sidebar,.widget,.related,.recommendations,[class*=\"sidebar\"],[class*=\"latest\"],[class*=\"recent\"]'))return;var h=a.href||'',t=cln(a.textContent),p='';if(h.indexOf('#')>-1&&h.split('#')[0]===location.href.split('#')[0])return;try{p=(new URL(h)).pathname.toLowerCase();}catch(e){return;}if(/\\/(?:episode|episodes|ep|watch|الحلقة|%d8%a7%d9%84%d8%ad%d9%84%d9%82%d8%a9)\\/.+/i.test(p)||/^\\d{1,4}$/.test(t)||/^(?:الحلقة|حلقة)\\s*\\d+/i.test(t))add(h,t);});if(!ls.length){var rh=document.documentElement.innerHTML.replace(/\\\\\\//g,'/'),er=new RegExp(location.origin.replace(/[.*+?^${}()|[\\]\\\\]/g,'\\\\$&')+'\\\\/(?:episode|episodes|ep|watch)\\\\/[^\"\\'<>\\\\s#]+','gi'),em;while((em=er.exec(rh))!==null)add(em[0],'');}var curStem=epStem(location.href);if(curStem&&curStem.length>=3&&ls.length>1){var sameStem=ls.filter(function(x){return x.stem&&(x.stem===curStem||x.stem.indexOf(curStem)===0||curStem.indexOf(x.stem)===0);});if(sameStem.length)ls=sameStem;}if(!ls.length)ls.push({num:epNum(location.href,document.title,1),url:location.href.split('#')[0],stem:curStem});ls.sort(function(a,b){return a.num-b.num;});var dd=[],sn={};ls.forEach(function(x){if(!sn[x.num]){sn[x.num]=1;dd.push(x);}});return dd;}function guessMeta(epGroups){var ogEl=document.querySelector('meta[property=\"og:title\"]');var ogT=(ogEl&&ogEl.getAttribute('content'))||'';var rawH1=(document.querySelector('h1.entry-title,h1,.entry-title,.anime-title,.series-title')||{}).textContent||'';var rawT=rawH1||ogT||document.title||'';var bc=Array.from(document.querySelectorAll('.breadcrumb a,.breadcrumbs a,[class*=\"bread\"] a,nav[aria-label*=\"bread\" i] a')).map(function(a){return {t:(a.textContent||'').trim(),h:a.getAttribute('href')||''};}).filter(function(x){return x.t.length>2&&x.t.length<85&&!/الرئيسية|home|الحلقة|episode|انمي|animes|المسلسلات/i.test(x.t);});var bcAnime=bc.filter(function(x){return /\\/(?:animes?|series|seasons?)\\//i.test(x.h);});if(bcAnime.length)rawT=bcAnime[bcAnime.length-1].t;else if(bc.length)rawT=bc[bc.length-1].t;var slug='';try{var segs=decodeURIComponent(location.pathname).split('/').filter(Boolean);for(var i=segs.length-1;i>=0;i--){var sg=segs[i];if(!/^(?:episodes?|watch|ep|series|animes?|seasons?|\\d+)$/i.test(sg)){slug=sg;break;}}slug=slug.replace(/(?:[-_](?:episode|ep|الحلقة|حلقة)[-_]?\\d+.*)$/i,'').replace(/[-_]+/g,' ').trim();}catch(e){}var comb=rawT+' '+slug;var sNum=0,sm=comb.match(/(?:season|s|part|الموسم|الجزء)\\s*[-_.:]?\\s*0?(\\d+)/i);if(sm)sNum=Number(sm[1])||0;else if(/الموسم الثاني|الجزء الثاني|2nd season/i.test(comb))sNum=2;else if(/الموسم الثالث|الجزء الثالث|3rd season/i.test(comb))sNum=3;else if(/الموسم الرابع|الجزء الرابع|4th season/i.test(comb))sNum=4;else if(/الموسم الاخير|الموسم الأخير|final season/i.test(comb))sNum=99;var cleanT=String(rawT||slug).replace(/[\\|\\-–—]\\s*(?:animerco|أنميركو|انميركو|witanime|ويت انمي|anime4up|okanime|xsanime).*$/i,'').replace(/(?:مشاهدة|وتحميل|تحميل|انمي|أنمي|مترجمة?|اون لاين|أون لاين|كاملة?|بجودة عالية|HD|FHD)/gi,' ').replace(/(?:الحلقة|حلقة|episode|ep)\\s*[-_.:#]?\\s*\\d+.*$/i,'').replace(/\\s+/g,' ').trim();if(cleanT.length<2)cleanT=slug;return {t:cleanT.slice(0,90),sl:slug.slice(0,90),s:sNum,h:location.hostname};}function toB64Url(obj){var b=btoa(unescape(encodeURIComponent(JSON.stringify(obj))));return b.replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'');}var eps=findEps(),pBtns=findBtns(document),dyn=[],sd={};pBtns.forEach(function(b){var n=b.label.replace(/\\s*(?:FHD|HD|SD|1080p|720p|480p)\\s*/ig,' ').trim()||b.label,k=n.toLowerCase();if(n&&n.length<=28&&!sd[k]){sd[k]=1;dyn.push(n);}});var fN=eps.length?eps[0].num:1,lN=eps.length?eps[eps.length-1].num:1;var dOpt=dyn.map(function(n){return '<option value=\"dyn:'+n.replace(/\"/g,'')+'\">⚡ '+n.replace(/</g,'')+' (مرصود)</option>';}).join('');var box=document.createElement('div');box.id='sayro-bm-root';box.dir='rtl';box.style.cssText='position:fixed;inset:0;z-index:2147483647;background:rgba(5,6,10,.88);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);display:flex;align-items:flex-end;justify-content:center;padding:10px;font-family:-apple-system,Tahoma,sans-serif;color:#f4f4f5;';box.innerHTML='<div style=\"width:100%;max-width:490px;max-height:93vh;overflow:auto;background:#12141c;border:1px solid rgba(255,255,255,.16);border-radius:20px;padding:14px;display:flex;flex-direction:column;gap:8px;\">'+'<div style=\"display:flex;align-items:center;justify-content:space-between;gap:6px;\">'+'<div><div style=\"font-weight:900;font-size:14px;color:#fff;\">⚡ سحب سايرو v15.1 Multi-Server 🚀</div>'+'<div style=\"font-size:11px;color:#a1a1aa;\">تم رصد <b style=\"color:#fbbf24;\">'+eps.length+'</b> حلقة و<b style=\"color:#38bdf8;\">'+dyn.length+'</b> سيرفر • '+location.hostname+'</div></div>'+'<div style=\"display:flex;gap:5px;\"><button id=\"sbm-grab\" type=\"button\" style=\"padding:6px 8px;border-radius:9px;border:1px solid rgba(16,185,129,.45);background:rgba(16,185,129,.16);color:#6ee7b7;font-weight:800;font-size:11px;\">📺 التقاط</button>'+'<button id=\"sbm-x\" type=\"button\" style=\"width:30px;height:30px;border-radius:99px;border:1px solid rgba(255,255,255,.15);background:#181b25;color:#fff;font-weight:800;\">✕</button></div></div>'+'<select id=\"sbm-p\" style=\"width:100%;background:#0a0b0f;color:#fff;border:1px solid rgba(255,255,255,.16);border-radius:11px;padding:8px;font-size:12.5px;font-weight:700;\">'+'<option value=\"multi4\">🚀 متعدد آمن — أفضل 4 سيرفرات معاً (الأفضل لسايرو)</option>'+'<option value=\"multi3\">⚡ متعدد خفيف — أفضل 3 سيرفرات معاً</option>'+'<option value=\"auto\">🛡️ سيرفر واحد فقط (الأفضل تلقائياً)</option>'+dOpt+'<option value=\"mp4upload\">Mp4upload فقط</option><option value=\"uqload\">Uqload فقط</option><option value=\"yourupload\">Yourupload فقط</option><option value=\"michi\">Michi / Vidmoly / Sendvid</option><option value=\"hgcloud\">HGCloud فقط</option><option value=\"archive\">Archive.org فقط</option><option value=\"dropbox\">Dropbox / MP4 مباشر</option></select>'+'<div style=\"display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;background:#0a0b0f;border:1px solid rgba(255,255,255,.1);border-radius:11px;padding:6px 9px;font-size:11px;\">'+'<div style=\"display:flex;align-items:center;gap:4px;\"><span style=\"color:#a1a1aa;\">من:</span><input id=\"sbm-f\" type=\"number\" min=\"0\" value=\"'+fN+'\" style=\"width:46px;background:#181b25;color:#fff;border:1px solid rgba(255,255,255,.14);border-radius:7px;padding:3px;text-align:center;font-weight:800;\"/>'+'<span style=\"color:#a1a1aa;\">إلى:</span><input id=\"sbm-t\" type=\"number\" min=\"0\" value=\"'+lN+'\" style=\"width:46px;background:#181b25;color:#fff;border:1px solid rgba(255,255,255,.14);border-radius:7px;padding:3px;text-align:center;font-weight:800;\"/></div>'+'<div style=\"display:flex;align-items:center;gap:8px;\"><label style=\"display:flex;align-items:center;gap:3px;font-weight:800;color:#38bdf8;\"><input id=\"sbm-turbo\" type=\"checkbox\" checked style=\"accent-color:#38bdf8;\"/><span>تيربو ×3</span></label>'+'<label style=\"display:flex;align-items:center;gap:3px;font-weight:700;\"><input id=\"sbm-fb\" type=\"checkbox\" checked style=\"accent-color:#e11d48;\"/><span>بديل</span></label></div></div>'+'<div style=\"display:grid;grid-template-columns:1fr 1fr;gap:7px;\"><button id=\"sbm-c\" type=\"button\" style=\"padding:10px;border-radius:11px;border:1px solid rgba(255,255,255,.16);background:#181b25;color:#fff;font-size:12px;font-weight:800;\">🎯 سحب هذه الحلقة</button>'+'<button id=\"sbm-a\" type=\"button\" style=\"padding:10px;border-radius:11px;border:0;background:#e11d48;color:#fff;font-size:12px;font-weight:900;\">⚡ سحب النطاق ('+eps.length+')</button></div>'+'<div id=\"sbm-st\" style=\"font-size:11.5px;font-weight:700;color:#fbbf24;\">جاهز — اسحب 3–4 سيرفرات معاً وعاينها وبدّل بينها قبل الإرسال لسايرو!</div>'+'<div id=\"sbm-pb\" style=\"display:none;flex-direction:column;gap:6px;background:#07080c;border:1px solid rgba(251,191,36,.38);border-radius:12px;padding:8px;\">'+'<div style=\"display:flex;align-items:center;justify-content:space-between;font-size:11px;gap:4px;\"><span id=\"sbm-pl\" style=\"color:#fde68a;font-weight:800;\"></span>'+'<div style=\"display:flex;gap:4px;\"><button id=\"sbm-pp\" type=\"button\" style=\"padding:3px 8px;border-radius:6px;border:1px solid rgba(255,255,255,.15);background:#181b25;color:#fff;\">◀</button><button id=\"sbm-pn\" type=\"button\" style=\"padding:3px 8px;border-radius:6px;border:1px solid rgba(255,255,255,.15);background:#181b25;color:#fff;\">▶</button><button id=\"sbm-px\" type=\"button\" style=\"padding:3px 8px;border-radius:6px;border:0;background:rgba(244,63,94,.25);color:#fda4af;\">✕</button></div></div>'+'<div id=\"sbm-ps\" style=\"display:flex;flex-wrap:wrap;gap:4px;\"></div>'+'<div id=\"sbm-pw\" style=\"width:100%;aspect-ratio:16/9;background:#000;border-radius:8px;overflow:hidden;\"></div>'+'<button id=\"sbm-drop\" type=\"button\" style=\"align-self:flex-start;padding:4px 9px;border-radius:7px;border:1px solid rgba(244,63,94,.4);background:rgba(244,63,94,.16);color:#fda4af;font-size:10.5px;font-weight:800;\">🗑️ استبعاد هذا السيرفر من جميع الحلقات</button></div>'+'<textarea id=\"sbm-o\" dir=\"ltr\" rows=\"5\" placeholder=\"ستظهر الروابط المرتبة بصيغة: رقم | اسم السيرفر | الرابط\" style=\"width:100%;box-sizing:border-box;background:#0a0b0f;color:#e4e4e7;border:1px solid rgba(255,255,255,.14);border-radius:11px;padding:8px;font-size:11px;font-family:monospace;\"></textarea>'+'<div style=\"display:flex;gap:6px;\"><button id=\"sbm-pv\" type=\"button\" style=\"padding:10px;border-radius:11px;border:1px solid rgba(251,191,36,.4);background:rgba(251,191,36,.15);color:#fde68a;font-size:12px;font-weight:800;\">▶ معاينة</button>'+'<button id=\"sbm-cp\" type=\"button\" style=\"padding:10px 11px;border-radius:11px;border:1px solid rgba(255,255,255,.18);background:#181b25;color:#fff;font-size:12px;font-weight:800;\">📋 نسخ</button>'+'<button id=\"sbm-send\" type=\"button\" style=\"flex:1;padding:10px;border-radius:11px;border:0;background:linear-gradient(135deg,#10b981,#059669);color:#03150e;font-size:13px;font-weight:900;\">🚀 إرسال لسايرو</button>'+'<button id=\"sbm-sp\" type=\"button\" style=\"display:none;padding:10px 11px;border-radius:11px;border:0;background:#be123c;color:#fff;font-size:12px;font-weight:800;\">⏹️</button></div></div>';document.body.appendChild(box);var st=document.getElementById('sbm-st'),out=document.getElementById('sbm-o'),pf=document.getElementById('sbm-p'),fb=document.getElementById('sbm-fb'),tb=document.getElementById('sbm-turbo'),fr=document.getElementById('sbm-f'),to=document.getElementById('sbm-t'),sp=document.getElementById('sbm-sp'),pb=document.getElementById('sbm-pb'),pw=document.getElementById('sbm-pw'),pl=document.getElementById('sbm-pl'),ps=document.getElementById('sbm-ps');function killPv(){try{pw.querySelectorAll('video').forEach(function(v){v.muted=true;v.pause();v.removeAttribute('src');v.load();});}catch(e){}try{pw.querySelectorAll('iframe').forEach(function(f){f.src='about:blank';f.remove();});}catch(e){}pw.innerHTML='';}function parseGroups(){var mp={};out.value.split(/\\r?\\n/).forEach(function(l,idx){var t=l.trim();if(!t)return;var parts=t.split('|').map(function(x){return x.trim();}).filter(Boolean);var num=0,srv='',u='';if(parts.length>=3&&/^\\d+(?:\\.\\d+)?$/.test(parts[0])&&/^https?:\\/\\//i.test(parts[2])){num=Number(parts[0]);srv=parts[1];u=parts[2];}else if(parts.length>=2&&/^\\d+(?:\\.\\d+)?$/.test(parts[0])&&/^https?:\\/\\//i.test(parts[1])){num=Number(parts[0]);u=parts[1];srv=srvPretty(cls(u,''),u);}else{var um=t.match(/(https?:\\/\\/\\S+)/i);if(um){u=um[1];num=idx+1;srv=srvPretty(cls(u,''),u);}}if(!u)return;if(!mp[num])mp[num]={n:num,srvs:[]};if(!mp[num].srvs.some(function(x){return x.u===u;}))mp[num].srvs.push({s:srv||srvPretty(cls(u,''),u),u:u});});return Object.keys(mp).map(Number).sort(function(a,b){return a-b;}).map(function(k){return mp[k];});}function writeGroups(gs){var lines=[];gs.forEach(function(g){g.srvs.forEach(function(sv){lines.push(g.n+' | '+sv.s+' | '+sv.u);});});out.value=lines.join('\\n');}function showPv(eIdx,sIdx){var gs=parseGroups();if(!gs.length){st.textContent='اسحب حلقة أولاً للمعاينة.';pb.style.display='none';killPv();return;}pvEpIdx=(eIdx+gs.length)%gs.length;var g=gs[pvEpIdx];pvSrvIdx=Math.max(0,Math.min(sIdx||0,g.srvs.length-1));var sv=g.srvs[pvSrvIdx];pb.style.display='flex';pl.textContent='🛡️ معاينة ح'+g.n+' ('+(pvEpIdx+1)+'/'+gs.length+') — '+sv.s;ps.innerHTML='';g.srvs.forEach(function(item,si){var b=document.createElement('button');b.type='button';b.textContent=(si===pvSrvIdx?'● ':'')+item.s;b.style.cssText='padding:4px 9px;border-radius:8px;font-size:11px;font-weight:800;cursor:pointer;border:1px solid '+(si===pvSrvIdx?'#10b981;background:#10b981;color:#03150e;':'rgba(255,255,255,.16);background:#181b25;color:#e4e4e7;');b.onclick=function(){showPv(pvEpIdx,si);};ps.appendChild(b);});killPv();pw.innerHTML=(/\\.(mp4|webm|m3u8)(\\?|$)|dropbox\\.com.*raw=1/i.test(sv.u))?'<video src=\"'+sv.u+'\" controls playsinline webkit-playsinline autoplay style=\"width:100%;height:100%;object-fit:contain;background:#000;\"></video>':'<iframe src=\"'+sv.u+'\" allowfullscreen allow=\"autoplay; fullscreen; encrypted-media; picture-in-picture\" referrerpolicy=\"no-referrer\" sandbox=\"allow-scripts allow-same-origin allow-presentation\" style=\"width:100%;height:100%;border:0;background:#000;\"></iframe>';}document.getElementById('sbm-x').onclick=function(){stopFlag=true;killPv();box.remove();};sp.onclick=function(){stopFlag=true;st.textContent='⏹️ تم الإيقاف — عاين الروابط أو اضغط «🚀 إرسال لسايرو».';sp.style.display='none';};document.getElementById('sbm-px').onclick=function(){pb.style.display='none';killPv();};document.getElementById('sbm-pp').onclick=function(){showPv(pvEpIdx-1,pvSrvIdx);};document.getElementById('sbm-pn').onclick=function(){showPv(pvEpIdx+1,pvSrvIdx);};document.getElementById('sbm-pv').onclick=function(){if(pb.style.display==='flex'){pb.style.display='none';killPv();return;}showPv(0,0);};document.getElementById('sbm-drop').onclick=function(){var gs=parseGroups();if(!gs.length||!gs[pvEpIdx])return;var sv=gs[pvEpIdx].srvs[pvSrvIdx];if(!sv)return;var targetName=sv.s.toLowerCase();var nextGs=[];gs.forEach(function(g){var kept=g.srvs.filter(function(x){return x.s.toLowerCase()!==targetName;});if(kept.length)nextGs.push({n:g.n,srvs:kept});});writeGroups(nextGs);st.textContent='🗑️ تم استبعاد سيرفر «'+sv.s+'» من جميع الحلقات!';if(nextGs.length)showPv(Math.min(pvEpIdx,nextGs.length-1),0);else{pb.style.display='none';killPv();}};document.getElementById('sbm-grab').onclick=async function(){st.textContent='📺 جاري التقاط رابط المشغّل النشط...';var lv=await liveCap(pf.value);if(lv&&lv.url){var n=epNum(location.href,document.title,1),ln=n+' | '+lv.name+' | '+lv.url,c=out.value.trim();if(c.indexOf(lv.url)<0)out.value=c?(c+'\\n'+ln):ln;st.textContent='✅ تم التقاط ('+lv.name+') — عاينها أو اضغط «🚀 إرسال لسايرو»!';}else st.textContent='⚠️ لم يُعثر على مشغّل نشط — شغّل الفيديو ثانية ثم اضغط «📺 التقاط».';};function copyRawText(txt){try{if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).catch(function(){});return true;}}catch(e){}try{out.focus();out.select();out.setSelectionRange(0,99999);document.execCommand('copy');return true;}catch(e){}return false;}document.getElementById('sbm-cp').onclick=function(){var v=out.value.trim();if(!v){st.textContent='لا توجد روابط لنسخها بعد.';return;}copyRawText(v);st.textContent='✅ تم نسخ الروابط!';};document.getElementById('sbm-send').onclick=function(){var gs=parseGroups();if(!gs.length){st.textContent='اسحب حلقة واحدة على الأقل قبل الإرسال لسايرو.';return;}writeGroups(gs);copyRawText(out.value);var meta=guessMeta(gs);var totalLinks=0;gs.forEach(function(g){totalLinks+=g.srvs.length;});var payload={v:15,t:meta.t,sl:meta.sl,s:meta.s,h:meta.h,e:gs.map(function(g){return [g.n,g.srvs.map(function(sv){return [sv.s,sv.u];})];})};var enc=toB64Url(payload),targetUrl='';if(enc.length<=28000){targetUrl=SAYRO_BASE+'#import='+enc;}else{var slim=toB64Url({v:15,t:meta.t,sl:meta.sl,s:meta.s,h:meta.h,cnt:totalLinks});targetUrl=SAYRO_BASE+'#import_clip='+slim;}killPv();st.textContent='🚀 جاري فتح سايرو وإرسال '+gs.length+' حلقة ('+totalLinks+' رابط)...';var w=null;try{w=window.open(targetUrl,'_blank');}catch(e){}if(!w){try{location.href=targetUrl;}catch(e){}}};async function scanEp(ep,isC,p,allowFb){var d=document,h=document.documentElement.innerHTML;if(!isC){var r=await req(ep.url,{credentials:'include'},2);if(r.cf)return {cf:true};if(r.rl)return {rl:true};if(!r.ok)return {srvs:[]};h=r.text;d=(new DOMParser()).parseFromString(h,'text/html');}var isMulti=(p==='multi4'||p==='multi3'),maxWant=(p==='multi3'?3:4);var br=await resolveBtns(d,h,p,allowFb);if(br.cf||br.rl)return {cf:br.cf,rl:br.rl};var ext=scanDoc(d,h),cs=br.cands.concat(ext.cands);if(isMulti){var multi=pickMulti(cs,maxWant);if(multi.length<maxWant&&ext.wraps.length){for(var w=0;w<Math.min(3,ext.wraps.length);w++){cs=cs.concat(await unwrap(ext.wraps[w],0));multi=pickMulti(cs,maxWant);if(multi.length>=maxWant)break;}}return {srvs:multi};}var best=pick(cs,p,false);if(!matched(best,p)&&ext.wraps.length){for(var w2=0;w2<Math.min(3,ext.wraps.length);w2++){cs=(await unwrap(ext.wraps[w2],0)).concat(cs);best=pick(cs,p,false);if(matched(best,p))break;}}if(!best&&allowFb)best=pick(cs,p,true);if(!best&&isC)best=await liveCap(p);return {srvs:best?[best]:[]};}document.getElementById('sbm-c').onclick=async function(){stopFlag=false;st.textContent='🔍 جاري سحب سيرفرات هذه الحلقة...';var n=epNum(location.href,document.title,1),res=await scanEp({num:n,url:location.href},true,pf.value,!!fb.checked);if(res&&res.srvs&&res.srvs.length){writeGroups([{n:n,srvs:res.srvs.map(function(x){return {s:x.name,u:x.url};})}]);st.textContent='✅ تم استخراج '+res.srvs.length+' سيرفر ('+res.srvs.map(function(x){return x.name;}).join(' • ')+') — اضغط ▶ معاينة أو 🚀 إرسال!';}else st.textContent='⚠️ لم يُستخرج رابط — اضغط «📺 التقاط» بعد تشغيل الفيديو.';};document.getElementById('sbm-a').onclick=async function(){stopFlag=false;sp.style.display='inline-block';var t0=Date.now(),p=pf.value,allowFb=!!fb.checked,conc=(tb&&tb.checked)?3:1;var fn=Number(fr.value),tn=Number(to.value);if(!isFinite(fn))fn=fN;if(!isFinite(tn))tn=lN;var tg=eps.filter(function(e){return e.num>=fn&&e.num<=tn;});if(!tg.length)tg=eps;var resMap={},okEps=0,totalLinks=0,done=0,ms=[],cfHit=false,rlHit=false,sc={};function flushOut(){var ks=Object.keys(resMap).map(Number).sort(function(a,b){return a-b;});var gs=ks.map(function(k){return {n:k,srvs:resMap[k]};});writeGroups(gs);}async function runOne(ep){if(stopFlag||cfHit||rlHit)return;try{var isC=ep.url.replace(/\\/+$/,'')===location.href.split('#')[0].replace(/\\/+$/,'');var res=await scanEp(ep,isC,p,allowFb);if(res&&res.cf){cfHit=true;return;}if(res&&res.rl){rlHit=true;return;}if(res&&res.srvs&&res.srvs.length){okEps++;resMap[ep.num]=res.srvs.map(function(x){totalLinks++;sc[x.name]=(sc[x.name]||0)+1;return {s:x.name,u:x.url};});flushOut();}else ms.push(ep.num);}catch(e){ms.push(ep.num);}done++;var elSec=((Date.now()-t0)/1000).toFixed(1);st.textContent='⚡ سحب متعدد ('+done+'/'+tg.length+') • حلقات: '+okEps+' • روابط: '+totalLinks+' • '+elSec+'ث';}if(tg.length){await runOne(tg[0]);}if(tg.length>1&&!stopFlag&&!cfHit&&!rlHit){var nextIdx=1;async function worker(){while(!stopFlag&&!cfHit&&!rlHit){var i=nextIdx++;if(i>=tg.length)break;await runOne(tg[i]);if(conc===1&&!stopFlag)await new Promise(function(rs){setTimeout(rs,120);});}}var ws=[];for(var w=0;w<Math.min(conc,tg.length-1);w++)ws.push(worker());await Promise.all(ws);}sp.style.display='none';flushOut();var totalSec=((Date.now()-t0)/1000).toFixed(1);if(cfHit||rlHit){var firstMiss=tg.find(function(e){return !resMap[e.num];});if(firstMiss)fr.value=firstMiss.num;st.textContent='🛡️ توقف مؤقت ('+(rlHit?'429':'Cloudflare')+') — عاين وأرسل ('+okEps+' حلقة) أو أطفئ تيربو وأكمل من '+(firstMiss?firstMiss.num:'');}else if(okEps){ms.sort(function(a,b){return a-b;});var bk=Object.keys(sc).map(function(k){return k+':'+sc[k];}).join(' • ');st.textContent='✅ اكتمل '+okEps+'/'+tg.length+' حلقة ('+totalLinks+' رابط) في '+totalSec+'ث | '+bk;}else{st.textContent='⚠️ لم يُستخرج رابط — جرّب «📺 التقاط» أو تأكد من الصفحة.';}};})();";
    let ownerBookmarkletGuideOpen = false;
    let ownerBookmarkletCodeVisible = false;

    function ownerToggleBookmarkletGuide() {
      ownerBookmarkletGuideOpen = !ownerBookmarkletGuideOpen;
      renderOwnerModal();
    }

    // ---- SAYRØ MANGA BULK SAFARI BOOKMARKLET & BRIDGE (v99) ----
    const SAYRO_MANGA_BOOKMARKLET = "javascript:(function(){var ex=document.getElementById('sayro-mg-bm');if(ex){ex.remove();return;}var SAYRO_BASE='https://rhmdan927-pixe.github.io/sayro/';var stopFlag=false;var BAD_IMG=/(?:^data:|\\/(?:logo|icon|favicon|avatar|emoji|smilies|spinner|loader|loading|banner|ads?|advert|promo|credit|patreon|kofi|paypal|discord|telegram|whatsapp|facebook|twitter|instagram|tiktok|badge|flag|star|rating|button|btn)[^\\/]*\\.(?:png|jpe?g|webp|gif)|wp-content\\/(?:themes|plugins)\\/|doubleclick|googlesyndication|googleadservices|gravatar\\.com|challenges\\.cloudflare|cdn-cgi|1x1|spacer|blank\\.gif|\\.(?:svg|ico)(?:$|\\?))/i;function cln(s){return String(s||'').replace(/\\s+/g,' ').trim();}function normImg(raw,base){if(!raw)return '';var u=String(raw).trim().replace(/\\\\u002F/gi,'/').replace(/\\\\u0026/gi,'&').replace(/\\\\\\//g,'/').replace(/&amp;/g,'&').replace(/^[\"'`]+|[\"'`]+$/g,'');if(!u||u.indexOf('data:')===0||u.indexOf('blob:')===0||u.indexOf('javascript:')===0)return '';try{u=new URL(u,base||location.href).href;}catch(e){return '';}if(!/^https?:\\/\\//i.test(u)||BAD_IMG.test(u))return '';return u;}function cleanAnchorText(el){if(!el)return '';try{var clone=el.cloneNode(true);clone.querySelectorAll('.chapter-release-date,.chapterdate,.chapter-date,.date,time,small,.badge,.new,.views,i,svg').forEach(function(n){n.remove();});var tx=cln(clone.textContent||'');if(tx)return tx;}catch(e){}return cln(el.textContent||el.getAttribute('title')||'');}function stripDatesFromText(s){return cln(s).replace(/\\b\\d{1,2}\\s+(?:\u064a\u0646\u0627\u064a\u0631|\u0641\u0628\u0631\u0627\u064a\u0631|\u0645\u0627\u0631\u0633|\u0623\u0628\u0631\u064a\u0644|\u0627\u0628\u0631\u064a\u0644|\u0645\u0627\u064a\u0648|\u064a\u0648\u0646\u064a\u0648|\u064a\u0648\u0644\u064a\u0648|\u0623\u063a\u0633\u0637\u0633|\u0627\u063a\u0633\u0637\u0633|\u0633\u0628\u062a\u0645\u0628\u0631|\u0623\u0643\u062a\u0648\u0628\u0631|\u0627\u0643\u062a\u0648\u0628\u0631|\u0646\u0648\u0641\u0645\u0628\u0631|\u062f\u064a\u0633\u0645\u0628\u0631)[\u060c,\\s]+\\d{4}\\b/gi,'').replace(/\\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\s+\\d{1,2},?\\s+\\d{4}\\b/gi,'').replace(/\\b\\d{4}[-/]\\d{1,2}[-/]\\d{1,2}\\b/g,'').replace(/(?:\u0645\u0646\u0630|\u0642\u0628\u0644)\\s+\\d+\\s*(?:\u062b\u0627\u0646\u064a\u0629|\u062f\u0642\u064a\u0642\u0629|\u062f\u0642\u0627\u0626\u0642|\u0633\u0627\u0639\u0629|\u0633\u0627\u0639\u0627\u062a|\u064a\u0648\u0645|\u0623\u064a\u0627\u0645|\u0627\u064a\u0627\u0645|\u0623\u0633\u0628\u0648\u0639|\u0627\u0633\u0628\u0648\u0639|\u0634\u0647\u0631|\u0623\u0634\u0647\u0631|\u0633\u0646\u0629).*/gi,'').replace(/\\b\\d+\\s+(?:secs?|mins?|hours?|days?|weeks?|months?|years?)\\s+ago\\b/gi,'').replace(/\\s+/g,' ').trim();}function extractChNum(u,t,fb){var s=stripDatesFromText(t);var m=s.match(/(?:\u0627\u0644\u0641\u0635\u0644|\u0641\u0635\u0644|\u0634\u0627\u0628\u062a\u0631|chapter|ch\\.?)\\s*[-_.:#]?\\s*(\\d+(?:\\.\\d+)?)/i);if(m)return Number(m[1]);m=s.match(/^(\\d{1,4}(?:\\.\\d+)?)(?:\\s*[-\u2013\u2014:|/\u2022]|\\s|$)/);if(m)return Number(m[1]);var p='';try{p=decodeURIComponent((new URL(u,location.href)).pathname);}catch(e){p=String(u||'');}m=p.match(/(?:chapter|ch|\u0627\u0644\u0641\u0635\u0644|\u0641\u0635\u0644)[-_./\\s]*(\\d+(?:\\.\\d+)?)(?:\\/|$|\\?|-|_)/i);if(m)return Number(m[1]);m=p.match(/\\/(\\d{1,4}(?:\\.\\d+)?)(?:\\/|$)/);if(m)return Number(m[1]);var ns=p.match(/\\d+(?:\\.\\d+)?/g);if(ns&&ns.length){var lv=Number(ns[ns.length-1]);if(lv>=0&&lv<4000)return lv;}return fb;}function extractChTitle(t){var s=stripDatesFromText(t);s=s.replace(/^(?:(?:\u0627\u0644\u0641\u0635\u0644|\u0641\u0635\u0644|\u0634\u0627\u0628\u062a\u0631|chapter|ch\\.?)\\s*[-_.:#]?\\s*)?\\d+(?:\\.\\d+)?\\s*(?:[-\u2013\u2014:|/\u2022]\\s*)?/i,'');s=s.replace(/^[-\u2013\u2014:|/\u2022\\s]+|[-\u2013\u2014:|/\u2022\\s]+$/g,'').trim();if(!s||/^\\d+(?:\\.\\d+)?$/.test(s)||s.length>75||/^(?:new|\u062c\u062f\u064a\u062f|hot|\u0645\u062a\u0631\u062c\u0645|\u0639\u0631\u0628\u064a|raw)$/i.test(s))return '';return s;}function isChapterUrlLike(u,curPath){var p='';try{var po=new URL(u,location.href);if(po.origin!==location.origin)return false;p=decodeURIComponent(po.pathname).toLowerCase();}catch(e){return false;}if(/\\/(?:wp-login|login|register|account|profile|genres?|genre|tags?|category|page\\/\\d+|search|blog|news|dmca|privacy|contact|about|manga-list|manhwa-list|az-list|bookmarks?)\\b/i.test(p))return false;if(/\\/(?:chapter|ch[-_\\/\\d]|\u0627\u0644\u0641\u0635\u0644|\u0641\u0635\u0644|read)\\b/i.test(p))return true;if(curPath&&curPath.length>4&&p.indexOf(curPath)===0&&p.length>curPath.length+1){var rest=p.slice(curPath.length).replace(/^\\/+|\\/+$/g,'');if(/^\\d+(?:[.-]\\d+)?(?:\\/|$)/.test(rest)||/^(?:ch|chapter|ep|\u0627\u0644\u0641\u0635\u0644|\u0641\u0635\u0644)/i.test(rest))return true;}return false;}function extractImagesFromHtml(doc,htmlText,baseUrl){var out=[],seen={};function add(raw){var u=normImg(raw,baseUrl);if(!u||seen[u])return;seen[u]=1;out.push(u);}var rawHtml=String(htmlText||'');var tsM=rawHtml.match(/ts_reader\\.run\\s*\\(\\s*(\\{[\\s\\S]*?\\})\\s*\\)/i);if(tsM){try{var tsObj=JSON.parse(tsM[1]);var srcs=tsObj&&Array.isArray(tsObj.sources)?tsObj.sources:[];for(var si=0;si<srcs.length;si++){if(srcs[si]&&Array.isArray(srcs[si].images)&&srcs[si].images.length){srcs[si].images.forEach(add);if(out.length>=2)return out;}}}catch(e){}}var jsonImgM=rawHtml.match(/\"images\"\\s*:\\s*(\\[\\s*\"https?:\\\\?\\/\\\\?\\/[\\s\\S]*?\\])/i);if(jsonImgM&&!out.length){try{var arr=JSON.parse(jsonImgM[1]);if(Array.isArray(arr)&&arr.length>=2){arr.forEach(add);if(out.length>=2)return out;}}catch(e){}}var sels='.reading-content img,#readerarea img,.page-break img,.chapter-content img,.container-chapter-reader img,.vung-doc img,.reader-area img,.manga-reader img,img.wp-manga-chapter-img,.read-container img,.chapter-images img,[class*=\"reader\"] img,[id*=\"reader\"] img';var imgs=Array.from(doc.querySelectorAll(sels));if(imgs.length<2){imgs=Array.from(doc.querySelectorAll('main img,article img,.entry-content img,.post-content img')).filter(function(im){return !im.closest('#sayro-mg-bm,header,footer,nav,aside,.sidebar,.related,.comments,.comment-list,.widget,.manga-excerpt,.summary_image,.thumb');});}imgs.forEach(function(im){if(im.closest&&im.closest('#sayro-mg-bm,header,footer,nav,aside,.sidebar,.related,.comments,.widget'))return;var w=Number(im.getAttribute('width')||0),h=Number(im.getAttribute('height')||0);if((w>0&&w<120)||(h>0&&h<120))return;var attrs=['data-src','data-lazy-src','data-original','data-full-url','data-url','data-cfsrc','src'];for(var ai=0;ai<attrs.length;ai++){var v=im.getAttribute(attrs[ai]);if(v&&v.trim()&&v.indexOf('data:')!==0){var nu=normImg(v,baseUrl);if(nu){add(nu);break;}}}});return out;}function parseChaptersFromDoc(doc,curPath){var mp={},ls=[];function addLink(href,txt){if(!href)return;var abs='';try{abs=new URL(href,location.href).href.split('#')[0];}catch(e){return;}if(!abs||abs.indexOf(location.origin)!==0||mp[abs])return;if(abs.replace(/\\/+$/,'')===location.href.split('#')[0].replace(/\\/+$/,''))return;mp[abs]=1;ls.push({num:extractChNum(abs,txt,ls.length+1),title:extractChTitle(txt),url:abs});}var strictSels='li.wp-manga-chapter a,.listing-chapters_wrap a,.version-chap a,#chapterlist li a,.eplister ul li a,.clstyle li a,.bxcl li a,.eph-num a,.chapters-list a,.chapter-list a,.list-chapter a';Array.from(doc.querySelectorAll(strictSels)).forEach(function(a){if(a.closest('#sayro-mg-bm,header,footer,nav,aside,.sidebar,.related,.widget'))return;addLink(a.getAttribute('href'),cleanAnchorText(a));});if(!ls.length){Array.from(doc.querySelectorAll('select.single-chapter-select option,select#chapter option,select[name*=\"chapter\" i] option')).forEach(function(op){var u=op.getAttribute('data-redirect')||op.getAttribute('data-url')||op.value||'';if(/^https?:\\/\\/|^\\//i.test(u))addLink(u,op.textContent||'');});}if(!ls.length){Array.from(doc.querySelectorAll('a[href]')).forEach(function(a){if(a.closest('#sayro-mg-bm,header,footer,nav,aside,.sidebar,.related,.recommendations,.widget,.comments,[class*=\"latest\"],[class*=\"recent\"]'))return;var h=a.getAttribute('href')||'',tx=cleanAnchorText(a);if(isChapterUrlLike(h,curPath)||/^(?:\u0627\u0644\u0641\u0635\u0644|\u0641\u0635\u0644|\u0634\u0627\u0628\u062a\u0631|chapter|ch\\.?)\\s*\\d+/i.test(tx))addLink(h,tx);});}ls.sort(function(a,b){return a.num-b.num;});var dd=[],seenN={};ls.forEach(function(x){var k=String(x.num);if(!seenN[k]){seenN[k]=1;dd.push(x);}});return dd;}async function tryMadaraAjaxChapters(curPath){try{var ajaxUrl=location.href.split('#')[0].split('?')[0].replace(/\\/+$/,'')+'/ajax/chapters/';var r=await fetch(ajaxUrl,{method:'POST',credentials:'include',headers:{'X-Requested-With':'XMLHttpRequest'}});if(r.ok){var tx=await r.text();if(tx&&tx.length>80){var d=(new DOMParser()).parseFromString(tx,'text/html');var found=parseChaptersFromDoc(d,curPath);if(found.length)return found;}}}catch(e){}try{var midEl=document.querySelector('[data-id][id*=\"manga\"],.rating-post-id,input[name=\"manga_id\"],#manga-chapters-holder');var mid=midEl&&(midEl.getAttribute('data-id')||midEl.value||'');if(mid){var r2=await fetch(location.origin+'/wp-admin/admin-ajax.php',{method:'POST',credentials:'include',headers:{'Content-Type':'application/x-www-form-urlencoded','X-Requested-With':'XMLHttpRequest'},body:'action=manga_get_chapters&manga='+encodeURIComponent(mid)});if(r2.ok){var tx2=await r2.text();if(tx2&&tx2.length>80){var d2=(new DOMParser()).parseFromString(tx2,'text/html');return parseChaptersFromDoc(d2,curPath);}}}}catch(e){}return [];}function guessMangaMeta(){var ogEl=document.querySelector('meta[property=\"og:title\"]');var ogT=(ogEl&&ogEl.getAttribute('content'))||'';var h1El=document.querySelector('.post-title h1,h1.entry-title,.entry-title h1,h1');var rawT=(h1El&&h1El.textContent)||ogT||document.title||'';var bc=Array.from(document.querySelectorAll('.breadcrumb a,.breadcrumbs a,[class*=\"bread\"] a')).map(function(a){return cln(a.textContent);}).filter(function(t){return t.length>2&&t.length<85&&!/^(?:\u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629|home|\u0645\u0627\u0646\u062c\u0627|\u0645\u0627\u0646\u0647\u0648\u0627|manga|manhwa|\u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0645\u0627\u0646\u062c\u0627)$/i.test(t);});if(/(?:\u0627\u0644\u0641\u0635\u0644|\u0641\u0635\u0644|chapter|ch\\.?)\\s*\\d+/i.test(rawT)&&bc.length)rawT=bc[bc.length-1];var slug='';try{var segs=decodeURIComponent(location.pathname).split('/').filter(Boolean);for(var i=segs.length-1;i>=0;i--){var sg=segs[i];if(!/^(?:manga|manhwa|series|comic|comics|read|chapter|chapters|ch|\u0627\u0644\u0641\u0635\u0644|\u0641\u0635\u0644|\\d+(?:[.-]\\d+)?)$/i.test(sg)&&!/^(?:chapter|ch)[-_]?\\d+/i.test(sg)){slug=sg;break;}}slug=slug.replace(/[-_]+/g,' ').trim();}catch(e){}var cleanT=cln(rawT||slug).replace(/[\\|\\-\u2013\u2014]\\s*(?:\u0645\u0627\u0646\u062c\u0627 \u0644\u064a\u0643|\u0645\u0627\u0646\u062c\u0627\u0644\u064a\u0643|\u0644\u064a\u0643\u0645\u0627|\u0631\u0648\u0643\u0633 \u0645\u0627\u0646\u062c\u0627|\u0645\u0627\u0646\u062c\u0627 \u0633\u062a\u0627\u0631\u0632|\u0627\u0632\u0648\u0631\u0627|\u0623\u0632\u0648\u0631\u0627|\u062a\u064a\u0645 \u0627\u0643\u0633|\u062a\u064a\u0645 \u0625\u0643\u0633|\u062f\u064a\u0644\u0627\u0631|\u0633\u0648\u0627\u062a \u0645\u0627\u0646\u062c\u0627|mangalek|lekmanga|rox|rocksmanga|mangastars|starzmanga|azora|teamx|swatmanga|dilar|olympus).*$/i,'').replace(/(?:\u0642\u0631\u0627\u0621\u0629|\u0645\u0634\u0627\u0647\u062f\u0629|\u062a\u062d\u0645\u064a\u0644|\u0645\u0627\u0646\u062c\u0627|\u0645\u0627\u0646\u0647\u0648\u0627|\u0645\u062a\u0631\u062c\u0645\u0629?|\u0627\u0648\u0646 \u0644\u0627\u064a\u0646|\u0623\u0648\u0646 \u0644\u0627\u064a\u0646|\u0628\u0627\u0644\u0639\u0631\u0628\u064a|\u0639\u0631\u0628\u064a)/gi,' ').replace(/(?:\u0627\u0644\u0641\u0635\u0644|\u0641\u0635\u0644|\u0634\u0627\u0628\u062a\u0631|chapter|ch\\.?)\\s*[-_.:#]?\\s*\\d+.*$/i,'').replace(/\\s+/g,' ').trim();if(cleanT.length<2)cleanT=slug;return {t:cleanT.slice(0,95),sl:slug.slice(0,95),h:location.hostname};}function commonPrefix(arr){if(!arr||arr.length<2)return '';var p=arr[0];for(var i=1;i<arr.length;i++){while(p&&arr[i].indexOf(p)!==0)p=p.slice(0,-1);if(!p)break;}var slash=p.lastIndexOf('/');return slash>8?p.slice(0,slash+1):'';}function packMangaPayload(meta,lang,chapters){var compact=chapters.map(function(ch){var ps=ch.pages||[];var base=commonPrefix(ps);var rel=base?ps.map(function(u){return u.slice(base.length);}):ps;return [ch.num,ch.title||'',base,rel];});return {v:1,k:'mg',t:meta.t,sl:meta.sl,h:meta.h,l:lang||'ar',c:compact};}function toB64Url(obj){var b=btoa(unescape(encodeURIComponent(JSON.stringify(obj))));return b.replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'');}async function reqHtml(url){for(var i=0;i<2;i++){try{var r=await fetch(url,{credentials:'include'});if(r.status===403||r.status===429){var tx='';try{tx=await r.text();}catch(e){}if(/just a moment|cf-challenge|cloudflare/i.test(tx))return {ok:false,cf:true,rl:false,text:''};if(r.status===429)return {ok:false,cf:false,rl:true,text:''};}if(r.ok)return {ok:true,cf:false,rl:false,text:await r.text()};}catch(e){}if(i===0)await new Promise(function(rs){setTimeout(rs,450);});}return {ok:false,cf:false,rl:false,text:''};}var curPath='';try{curPath=decodeURIComponent(location.pathname).toLowerCase().replace(/\\/+$/,'');}catch(e){}var curPageImgs=extractImagesFromHtml(document,document.documentElement.innerHTML,location.href);var chs=parseChaptersFromDoc(document,curPath);var meta=guessMangaMeta();var pulledChapters=[];var titledCnt=chs.filter(function(c){return !!c.title;}).length;var box=document.createElement('div');box.id='sayro-mg-bm';box.dir='rtl';box.style.cssText='position:fixed;inset:0;z-index:2147483647;background:rgba(5,6,10,.9);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);display:flex;align-items:flex-end;justify-content:center;padding:10px;font-family:-apple-system,Tahoma,sans-serif;color:#f4f4f5;';box.innerHTML='<div style=\"width:100%;max-width:490px;max-height:92vh;overflow:auto;background:#12141c;border:1px solid rgba(255,255,255,.16);border-radius:20px;padding:14px;display:flex;flex-direction:column;gap:9px;\">'+'<div style=\"display:flex;align-items:center;justify-content:space-between;gap:8px;\">'+'<div style=\"min-width:0;\"><div style=\"font-weight:900;font-size:14px;color:#fff;\">\ud83d\udcda \u0633\u062d\u0628 \u0641\u0635\u0648\u0644 \u0627\u0644\u0645\u0627\u0646\u062c\u0627 \u2014 \u0633\u0627\u064a\u0631\u0648 v1.2</div>'+'<div id=\"smg-sub\" style=\"font-size:11px;color:#a1a1aa;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;\">'+meta.t+' \u2022 <b style=\"color:#fbbf24;\">'+chs.length+'</b> \u0641\u0635\u0644'+(titledCnt?' ('+titledCnt+' \u0628\u0639\u0646\u0648\u0627\u0646)':'')+' \u2022 '+location.hostname+'</div></div>'+'<button id=\"smg-x\" type=\"button\" style=\"width:30px;height:30px;border-radius:99px;border:1px solid rgba(255,255,255,.15);background:#181b25;color:#fff;font-weight:800;flex-shrink:0;\">\u2715</button></div>'+'<div style=\"display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px;background:#0a0b0f;border:1px solid rgba(255,255,255,.1);border-radius:11px;padding:7px 9px;font-size:11px;\">'+'<div style=\"display:flex;align-items:center;gap:4px;\"><span style=\"color:#a1a1aa;\">\u0645\u0646:</span><input id=\"smg-f\" type=\"number\" step=\"0.5\" min=\"0\" value=\"'+(chs.length?chs[0].num:1)+'\" style=\"width:52px;background:#181b25;color:#fff;border:1px solid rgba(255,255,255,.14);border-radius:7px;padding:4px;text-align:center;font-weight:800;\"/>'+'<span style=\"color:#a1a1aa;\">\u0625\u0644\u0649:</span><input id=\"smg-t\" type=\"number\" step=\"0.5\" min=\"0\" value=\"'+(chs.length?chs[chs.length-1].num:1)+'\" style=\"width:52px;background:#181b25;color:#fff;border:1px solid rgba(255,255,255,.14);border-radius:7px;padding:4px;text-align:center;font-weight:800;\"/></div>'+'<div style=\"display:flex;align-items:center;gap:7px;\"><select id=\"smg-lang\" style=\"background:#181b25;color:#fff;border:1px solid rgba(255,255,255,.14);border-radius:7px;padding:4px 6px;font-size:11px;font-weight:700;\"><option value=\"ar\">\u0639\u0631\u0628\u064a (AR)</option><option value=\"en\">\u0625\u0646\u062c\u0644\u064a\u0632\u064a (EN)</option></select>'+'<label style=\"display:flex;align-items:center;gap:3px;font-weight:800;color:#38bdf8;\"><input id=\"smg-turbo\" type=\"checkbox\" style=\"accent-color:#38bdf8;\"/><span>\u0633\u0631\u064a\u0639 \u00d72</span></label></div></div>'+'<div style=\"display:grid;grid-template-columns:1fr 1fr;gap:7px;\">'+'<button id=\"smg-one\" type=\"button\" style=\"padding:10px;border-radius:11px;border:1px solid rgba(255,255,255,.16);background:#181b25;color:#fff;font-size:12px;font-weight:800;\">\ud83c\udfaf \u0647\u0630\u0627 \u0627\u0644\u0641\u0635\u0644 ('+curPageImgs.length+'\u0635)</button>'+'<button id=\"smg-all\" type=\"button\" style=\"padding:10px;border-radius:11px;border:0;background:#e11d48;color:#fff;font-size:12px;font-weight:900;\">\u26a1 \u0633\u062d\u0628 \u0643\u0644 \u0627\u0644\u0641\u0635\u0648\u0644 ('+chs.length+')</button></div>'+'<div style=\"width:100%;height:5px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden;\"><div id=\"smg-bar\" style=\"width:0%;height:100%;background:#10b981;transition:width .2s;\"></div></div>'+'<div id=\"smg-st\" style=\"font-size:11.5px;font-weight:700;color:#fbbf24;line-height:1.45;\">\u062c\u0627\u0647\u0632 \u2014 \u064a\u0633\u062d\u0628 \u0643\u0644 \u0627\u0644\u0641\u0635\u0648\u0644 \u0645\u0639 \u0639\u0646\u0627\u0648\u064a\u0646\u0647\u0627 \u062a\u0644\u0642\u0627\u0626\u064a\u0627\u064b \u0628\u0627\u0644\u062a\u0631\u062a\u064a\u0628!</div>'+'<div id=\"smg-pv\" style=\"display:none;align-items:center;gap:8px;background:#0a0b0f;border:1px solid rgba(16,185,129,.32);border-radius:11px;padding:7px;\">'+'<img id=\"smg-pv-img\" referrerpolicy=\"no-referrer\" style=\"width:42px;height:58px;object-fit:cover;border-radius:7px;background:#181b25;flex-shrink:0;\"/>'+'<div id=\"smg-pv-txt\" style=\"font-size:11px;color:#d4d4d8;line-height:1.4;\"></div></div>'+'<div style=\"display:flex;gap:6px;\">'+'<button id=\"smg-cp\" type=\"button\" style=\"padding:10px 12px;border-radius:11px;border:1px solid rgba(255,255,255,.18);background:#181b25;color:#fff;font-size:12px;font-weight:800;\">\ud83d\udccb \u0646\u0633\u062e \u0627\u0644\u062d\u0632\u0645\u0629</button>'+'<button id=\"smg-send\" type=\"button\" style=\"flex:1;padding:10px;border-radius:11px;border:0;background:linear-gradient(135deg,#10b981,#059669);color:#03150e;font-size:13px;font-weight:900;\">\ud83d\ude80 \u0625\u0631\u0633\u0627\u0644 \u0644\u0633\u0627\u064a\u0631\u0648 \u0648\u0646\u0634\u0631</button>'+'<button id=\"smg-sp\" type=\"button\" style=\"display:none;padding:10px 12px;border-radius:11px;border:0;background:#be123c;color:#fff;font-size:12px;font-weight:800;\">\u23f9\ufe0f</button></div></div>';document.body.appendChild(box);var st=document.getElementById('smg-st'),bar=document.getElementById('smg-bar'),fr=document.getElementById('smg-f'),to=document.getElementById('smg-t'),lg=document.getElementById('smg-lang'),tb=document.getElementById('smg-turbo'),sp=document.getElementById('smg-sp'),allBtn=document.getElementById('smg-all'),subEl=document.getElementById('smg-sub'),pvBox=document.getElementById('smg-pv'),pvImg=document.getElementById('smg-pv-img'),pvTxt=document.getElementById('smg-pv-txt');if(!chs.length){st.textContent='\ud83d\udd0d \u062c\u0627\u0631\u064a \u0641\u062d\u0635 \u0642\u0627\u0626\u0645\u0629 \u0627\u0644\u0641\u0635\u0648\u0644 \u0627\u0644\u0645\u062d\u0645\u0651\u0644\u0629 \u0628\u0627\u0644\u0640 AJAX...';tryMadaraAjaxChapters(curPath).then(function(ax){if(ax&&ax.length){chs=ax;titledCnt=chs.filter(function(c){return !!c.title;}).length;fr.value=chs[0].num;to.value=chs[chs.length-1].num;allBtn.textContent='\u26a1 \u0633\u062d\u0628 \u0643\u0644 \u0627\u0644\u0641\u0635\u0648\u0644 ('+chs.length+')';subEl.innerHTML=meta.t+' \u2022 <b style=\"color:#fbbf24;\">'+chs.length+'</b> \u0641\u0635\u0644'+(titledCnt?' ('+titledCnt+' \u0628\u0639\u0646\u0648\u0627\u0646)':'')+' \u2022 '+location.hostname;st.textContent='\u2705 \u062a\u0645 \u0627\u0643\u062a\u0634\u0627\u0641 '+chs.length+' \u0641\u0635\u0644'+(titledCnt?' (\u0645\u0646\u0647\u0627 '+titledCnt+' \u0628\u0639\u0646\u0648\u0627\u0646)':'')+' \u2014 \u0627\u0636\u063a\u0637 \u00ab\u26a1 \u0633\u062d\u0628 \u0643\u0644 \u0627\u0644\u0641\u0635\u0648\u0644\u00bb!';}else if(curPageImgs.length>=2){st.textContent='\ud83c\udfaf \u0623\u0646\u062a \u062f\u0627\u062e\u0644 \u0641\u0635\u0644 ('+curPageImgs.length+' \u0635\u0641\u062d\u0629) \u2014 \u0627\u0636\u063a\u0637 \u00ab\ud83c\udfaf \u0647\u0630\u0627 \u0627\u0644\u0641\u0635\u0644\u00bb \u0623\u0648 \u0627\u0641\u062a\u062d \u0635\u0641\u062d\u0629 \u0627\u0644\u0645\u0627\u0646\u062c\u0627 \u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629 \u0644\u0633\u062d\u0628 \u0643\u0644 \u0627\u0644\u0641\u0635\u0648\u0644.';}else{st.textContent='\u26a0\ufe0f \u0644\u0645 \u062a\u064f\u0631\u0635\u062f \u0642\u0627\u0626\u0645\u0629 \u0641\u0635\u0648\u0644 \u0647\u0646\u0627 \u2014 \u062a\u0623\u0643\u062f \u0623\u0646\u0643 \u062f\u0627\u062e\u0644 \u0635\u0641\u062d\u0629 \u0627\u0644\u0645\u0627\u0646\u062c\u0627 \u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629 \u0623\u0648 \u0635\u0641\u062d\u0629 \u0641\u0635\u0644.';}});}function updatePreviewCard(){if(!pulledChapters.length){pvBox.style.display='none';return;}var totalP=0,withT=0;pulledChapters.forEach(function(c){totalP+=(c.pages||[]).length;if(c.title)withT++;});var firstImg=(pulledChapters[0].pages&&pulledChapters[0].pages[0])||'';pvBox.style.display='flex';if(firstImg)pvImg.src=firstImg;pvTxt.innerHTML='<b style=\"color:#6ee7b7;\">\u062c\u0627\u0647\u0632: '+pulledChapters.length+' \u0641\u0635\u0644 ('+totalP+' \u0635\u0641\u062d\u0629)</b>'+(withT?' \u2022 '+withT+' \u0628\u0639\u0646\u0648\u0627\u0646':'')+'<br/>\u0645\u0646 \u0627\u0644\u0641\u0635\u0644 '+pulledChapters[0].num+' \u0625\u0644\u0649 \u0627\u0644\u0641\u0635\u0644 '+pulledChapters[pulledChapters.length-1].num;}function copyTextSafe(txt){try{if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(txt).catch(function(){});return true;}}catch(e){}try{var ta=document.createElement('textarea');ta.value=txt;ta.style.cssText='position:fixed;opacity:0;';document.body.appendChild(ta);ta.select();ta.setSelectionRange(0,999999);document.execCommand('copy');ta.remove();return true;}catch(e){}return false;}document.getElementById('smg-x').onclick=function(){stopFlag=true;box.remove();};sp.onclick=function(){stopFlag=true;sp.style.display='none';st.textContent='\u23f9\ufe0f \u062a\u0645 \u0627\u0644\u0625\u064a\u0642\u0627\u0641 \u2014 \u064a\u0645\u0643\u0646\u0643 \u0646\u0633\u062e \u0623\u0648 \u0625\u0631\u0633\u0627\u0644 \u0627\u0644\u0641\u0635\u0648\u0644 \u0627\u0644\u0645\u0633\u062d\u0648\u0628\u0629 \u0627\u0644\u0622\u0646 ('+pulledChapters.length+' \u0641\u0635\u0644)!';};document.getElementById('smg-one').onclick=function(){var imgs=extractImagesFromHtml(document,document.documentElement.innerHTML,location.href);if(imgs.length<1){st.textContent='\u26a0\ufe0f \u0644\u0645 \u064a\u064f\u0639\u062b\u0631 \u0639\u0644\u0649 \u0635\u0648\u0631 \u0641\u0635\u0644 \u0641\u064a \u0647\u0630\u0647 \u0627\u0644\u0635\u0641\u062d\u0629.';return;}var h1Tx=cleanAnchorText(document.querySelector('h1.entry-title,h1,#chapter-heading'));var n=extractChNum(location.href,h1Tx||document.title,1);var ti=extractChTitle(h1Tx||'');pulledChapters=[{num:n,title:ti,pages:imgs}];bar.style.width='100%';updatePreviewCard();st.textContent='\u2705 \u062a\u0645 \u0633\u062d\u0628 \u0627\u0644\u0641\u0635\u0644 '+n+(ti?' ('+ti+')':'')+' \u2014 '+imgs.length+' \u0635\u0641\u062d\u0629!';};document.getElementById('smg-all').onclick=async function(){if(!chs.length){st.textContent='\u26a0\ufe0f \u0644\u0627 \u062a\u0648\u062c\u062f \u0642\u0627\u0626\u0645\u0629 \u0641\u0635\u0648\u0644 \u0641\u064a \u0647\u0630\u0647 \u0627\u0644\u0635\u0641\u062d\u0629 \u2014 \u0627\u0641\u062a\u062d \u0635\u0641\u062d\u0629 \u0627\u0644\u0645\u0627\u0646\u062c\u0627 \u0627\u0644\u0631\u0626\u064a\u0633\u064a\u0629 \u0623\u0648\u0644\u0627\u064b.';return;}stopFlag=false;sp.style.display='inline-block';var fn=Number(fr.value),tn=Number(to.value);if(!isFinite(fn))fn=chs[0].num;if(!isFinite(tn))tn=chs[chs.length-1].num;var tg=chs.filter(function(c){return c.num>=fn&&c.num<=tn;});if(!tg.length)tg=chs.slice();var conc=(tb&&tb.checked)?2:1;var map={},done=0,okCnt=0,totPages=0,cfHit=false,rlHit=false,t0=Date.now();function syncArr(){pulledChapters=Object.keys(map).map(Number).sort(function(a,b){return a-b;}).map(function(k){return map[k];});updatePreviewCard();}async function grabCh(ch){if(stopFlag||cfHit||rlHit)return;var r=await reqHtml(ch.url);if(r.cf){cfHit=true;return;}if(r.rl){rlHit=true;return;}if(r.ok&&r.text){var d=(new DOMParser()).parseFromString(r.text,'text/html');var imgs=extractImagesFromHtml(d,r.text,ch.url);if(imgs.length>=1){var finalTitle=ch.title||'';if(!finalTitle){var chH=d.querySelector('#chapter-heading,h1.entry-title,.entry-title');if(chH)finalTitle=extractChTitle(cleanAnchorText(chH));}map[ch.num]={num:ch.num,title:finalTitle,pages:imgs};okCnt++;totPages+=imgs.length;}}done++;bar.style.width=Math.round((done/tg.length)*100)+'%';st.textContent='\u26a1 \u062c\u0627\u0631\u064a \u0627\u0644\u0633\u062d\u0628 ('+done+'/'+tg.length+') \u2022 \u0646\u062c\u062d: '+okCnt+' \u0641\u0635\u0644 ('+totPages+' \u0635\u0641\u062d\u0629) \u2022 '+((Date.now()-t0)/1000).toFixed(1)+'\u062b';if(done%3===0||done===tg.length)syncArr();}var idx=0;async function worker(){while(!stopFlag&&!cfHit&&!rlHit){var i=idx++;if(i>=tg.length)break;await grabCh(tg[i]);if(!stopFlag&&!cfHit&&!rlHit)await new Promise(function(rs){setTimeout(rs,conc===1?380:220);});}}var ws=[];for(var w=0;w<Math.min(conc,tg.length);w++)ws.push(worker());await Promise.all(ws);sp.style.display='none';syncArr();if(cfHit||rlHit){var miss=tg.find(function(c){return !map[c.num];});if(miss)fr.value=miss.num;st.textContent='\ud83d\udee1\ufe0f \u062a\u0648\u0642\u0641 \u0645\u0624\u0642\u062a ('+(rlHit?'429':'Cloudflare')+') \u2014 \u062a\u0645 \u0633\u062d\u0628 '+okCnt+' \u0641\u0635\u0644\u060c \u0627\u0646\u0633\u062e\u0647\u0627 \u0648\u0623\u0644\u0635\u0642\u0647\u0627 \u0641\u064a \u0633\u0627\u064a\u0631\u0648 \u062b\u0645 \u0623\u0643\u0645\u0644 \u0645\u0646 '+(miss?miss.num:'')+'!';}else if(okCnt){st.textContent='\u2705 \u0627\u0643\u062a\u0645\u0644 \u0633\u062d\u0628 '+okCnt+'/'+tg.length+' \u0641\u0635\u0644 ('+totPages+' \u0635\u0641\u062d\u0629) \u0645\u0639 \u0627\u0644\u0639\u0646\u0627\u0648\u064a\u0646 \u2014 \u0627\u0636\u063a\u0637 \u00ab\ud83d\udccb \u0646\u0633\u062e \u0627\u0644\u062d\u0632\u0645\u0629\u00bb \u0623\u0648 \u00ab\ud83d\ude80 \u0625\u0631\u0633\u0627\u0644\u00bb!';}else{st.textContent='\u26a0\ufe0f \u0644\u0645 \u064a\u062a\u0645 \u0627\u0644\u0639\u062b\u0648\u0631 \u0639\u0644\u0649 \u0635\u0648\u0631 \u0635\u0641\u062d\u0627\u062a.';}};document.getElementById('smg-cp').onclick=function(){if(!pulledChapters.length){st.textContent='\u0627\u0633\u062d\u0628 \u0641\u0635\u0644\u0627\u064b \u0648\u0627\u062d\u062f\u0627\u064b \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0623\u0648\u0644\u0627\u064b.';return;}var pkg=packMangaPayload(meta,lg.value,pulledChapters);copyTextSafe('SAYRO_MANGA_V1:'+JSON.stringify(pkg));st.textContent='\u2705 \u062a\u0645 \u0646\u0633\u062e \u062d\u0632\u0645\u0629 '+pulledChapters.length+' \u0641\u0635\u0644 \u0644\u0644\u062d\u0627\u0641\u0638\u0629 \u2014 \u0627\u0641\u062a\u062d \u062a\u0637\u0628\u064a\u0642 \u0633\u0627\u064a\u0631\u0648 \u0648\u0623\u0644\u0635\u0642\u0647\u0627 \u0641\u064a \u062e\u0627\u0646\u0629 \u0627\u0644\u0644\u0635\u0642!';};document.getElementById('smg-send').onclick=function(){if(!pulledChapters.length){st.textContent='\u0627\u0633\u062d\u0628 \u0641\u0635\u0644\u0627\u064b \u0648\u0627\u062d\u062f\u0627\u064b \u0639\u0644\u0649 \u0627\u0644\u0623\u0642\u0644 \u0642\u0628\u0644 \u0627\u0644\u0625\u0631\u0633\u0627\u0644.';return;}var pkg=packMangaPayload(meta,lg.value,pulledChapters);copyTextSafe('SAYRO_MANGA_V1:'+JSON.stringify(pkg));var enc=toB64Url(pkg),targetUrl='';if(enc.length<=42000){targetUrl=SAYRO_BASE+'#import_manga='+enc;}else{var slim=toB64Url({v:1,k:'mg',t:meta.t,sl:meta.sl,h:meta.h,l:lg.value,cnt:pulledChapters.length});targetUrl=SAYRO_BASE+'#import_manga_clip='+slim;}st.textContent='\ud83d\ude80 \u062c\u0627\u0631\u064a \u0641\u062a\u062d \u0633\u0627\u064a\u0631\u0648 \u0648\u0625\u0631\u0633\u0627\u0644 '+pulledChapters.length+' \u0641\u0635\u0644...';var w=null;try{w=window.open(targetUrl,'_blank');}catch(e){}if(!w){try{location.href=targetUrl;}catch(e){}}};})();";
    const SAYRO_MANGA_BRIDGE_KEY = 'sayro_pending_manga_bridge_v1';
    let ownerMangaBmGuideOpen = false;
    let ownerMangaBmCodeVisible = false;
    let pendingMangaBridge = null;
    let ownerMangaBridgeBusy = false;
    let ownerMangaSkipExisting = true;
    let ownerChFilterMangaId = 'all';

    function loadPendingMangaBridgeFromSession() {
      try {
        const raw = sessionStorage.getItem(SAYRO_MANGA_BRIDGE_KEY);
        if (!raw) return null;
        const p = JSON.parse(raw);
        if (p && typeof p === 'object' && (Array.isArray(p.chapters) || p.fromClip)) return p;
      } catch {}
      return null;
    }

    function savePendingMangaBridgeToSession(pkg) {
      try {
        if (pkg) sessionStorage.setItem(SAYRO_MANGA_BRIDGE_KEY, JSON.stringify(pkg));
        else sessionStorage.removeItem(SAYRO_MANGA_BRIDGE_KEY);
      } catch {}
    }

    function ownerToggleMangaBmGuide() {
      ownerMangaBmGuideOpen = !ownerMangaBmGuideOpen;
      renderOwnerModal();
    }

    function ownerCopyMangaBookmarklet() {
      const isAr = state.lang === 'ar';
      const doneMsg = isAr
        ? '✅ تم نسخ كود أداة سحب المانجا! افتح Safari ← الإشارات المرجعية ← تحرير ← الصق الكود في خانة العنوان.'
        : '✅ Copied Manga Bookmarklet! Paste into Safari Bookmark Address.';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(SAYRO_MANGA_BOOKMARKLET).then(() => {
          showToast(doneMsg, undefined, 6500);
        }).catch(() => {
          ownerMangaBmCodeVisible = true;
          renderOwnerModal();
          setTimeout(() => {
            const ta = document.getElementById('omgb-code-ta');
            if (ta) { ta.focus(); ta.select(); try { document.execCommand('copy'); } catch {} }
          }, 50);
          showToast(isAr ? 'تم إظهار الكود وتحديده — اضغط نسخ.' : 'Code selected — tap Copy.');
        });
      } else {
        ownerMangaBmCodeVisible = true;
        renderOwnerModal();
        setTimeout(() => {
          const ta = document.getElementById('omgb-code-ta');
          if (ta) { ta.focus(); ta.select(); try { document.execCommand('copy'); } catch {} }
        }, 50);
      }
    }

    function smartMatchBridgeManga(rawTitle, rawSlug) {
      const allPrint = getAllManga({ includeHidden: true }).filter(w => w && w.format !== 'anime');
      const qTitle = normalizeArabic(rawTitle || '');
      const qSlug = normalizeArabic(String(rawSlug || '').replace(/[-_]+/g, ' '));
      const qLatin = arToLatinPhonetic(qTitle || qSlug).replace(/\s+/g, '');
      const qTokens = Array.from(new Set((qTitle + ' ' + qSlug).split(' ').filter(t => t.length >= 2)));
      if (!qTitle && !qSlug) return { bestWork: null, confidence: 'none', topCandidates: [] };

      const scored = allPrint.map(w => {
        const tAr = normalizeArabic(loc(w.title, 'ar'));
        const tEn = normalizeArabic(loc(w.title, 'en'));
        const aliases = (w.aliases || []).map(normalizeArabic).join(' ');
        const hay = `${tAr} ${tEn} ${aliases}`;
        const hayLat = arToLatinPhonetic(hay).replace(/\s+/g, '');
        let sc = 0;
        if ((qTitle && (tAr === qTitle || tEn === qTitle)) || (qSlug && tEn === qSlug)) sc += 140;
        else if (qTitle && (tAr.includes(qTitle) || tEn.includes(qTitle) || (tEn.length >= 4 && qTitle.includes(tEn)))) sc += 82;
        else if (qSlug && qSlug.length >= 4 && (tEn.includes(qSlug) || hay.includes(qSlug))) sc += 78;
        if (qTitle && smartMatches(w, qTitle)) sc += 32;
        if (qSlug && smartMatches(w, qSlug)) sc += 28;
        let hits = 0;
        qTokens.forEach(tok => {
          if (hay.includes(tok)) { hits++; sc += 14; }
          else {
            const tl = arToLatinPhonetic(tok);
            if (tl.length >= 3 && hayLat.includes(tl)) { hits++; sc += 10; }
          }
        });
        if (qTokens.length && hits === qTokens.length) sc += 24;
        if (qLatin.length >= 4 && hayLat.includes(qLatin)) sc += 18;
        return { w, sc };
      }).sort((a, b) => b.sc - a.sc || (b.w.pop || 0) - (a.w.pop || 0));

      const top = scored[0];
      const topCandidates = scored.filter(x => x.sc >= 28).slice(0, 4).map(x => x.w);
      if (!top || top.sc < 48) return { bestWork: null, confidence: 'none', topCandidates };
      return { bestWork: top.w, confidence: top.sc >= 90 ? 'high' : 'medium', topCandidates };
    }

    function unpackMangaBridgePayload(data) {
      if (!data || typeof data !== 'object') return [];
      const rawChs = Array.isArray(data.c) ? data.c : (Array.isArray(data.chs) ? data.chs : []);
      const out = [];
      const seenNum = new Set();
      rawChs.slice(0, 600).forEach((entry, idx) => {
        let num = idx + 1, title = '', pages = [];
        if (Array.isArray(entry)) {
          num = parseNonNegNum(entry[0], idx + 1);
          title = String(entry[1] || '').trim().slice(0, 80);
          const base = String(entry[2] || '').trim();
          const rels = Array.isArray(entry[3]) ? entry[3] : [];
          pages = rels.map(r => sanitizeURL(base ? (base + String(r || '')) : String(r || ''))).filter(Boolean);
        } else if (entry && typeof entry === 'object') {
          num = parseNonNegNum(entry.n !== undefined ? entry.n : entry.number, idx + 1);
          title = String(entry.ti || entry.title || '').trim().slice(0, 80);
          const arr = Array.isArray(entry.p) ? entry.p : (Array.isArray(entry.pages) ? entry.pages : []);
          pages = arr.map(sanitizeURL).filter(Boolean);
        }
        if (!pages.length || seenNum.has(num)) return;
        seenNum.add(num);
        out.push({ number: num, title, pages, selected: true });
      });
      out.sort((a, b) => a.number - b.number);
      return out;
    }

    function buildMangaBridgeStateFromData(data, fromClip = false) {
      const chapters = fromClip ? [] : unpackMangaBridgePayload(data);
      const title = String((data && data.t) || '').trim().slice(0, 120);
      const slug = String((data && data.sl) || '').trim().slice(0, 120);
      const m = smartMatchBridgeManga(title, slug);
      return {
        receivedAt: Date.now(),
        title,
        slug,
        sourceHost: String((data && data.h) || '').trim().slice(0, 80),
        lang: (data && data.l === 'en') ? 'en' : 'ar',
        fromClip: Boolean(fromClip),
        expectedCount: Number((data && data.cnt) || chapters.length),
        chapters,
        matchedMangaId: m.bestWork ? m.bestWork.id : '',
        matchConfidence: m.confidence,
        candidateIds: (m.topCandidates || []).map(x => x.id)
      };
    }

    function receiveMangaBridgeHash(rawHash) {
      const h = String(rawHash || '').trim();
      const isFull = h.startsWith('#import_manga=');
      const isClip = h.startsWith('#import_manga_clip=');
      if (!isFull && !isClip) return false;

      if (h.length > 140000) {
        try { if (window.history && window.history.replaceState) window.history.replaceState(null, '', '#home'); } catch {}
        showToast(state.lang === 'ar' ? '🛡️ الحزمة كبيرة جداً على الرابط — استخدم زر «لصق حزمة من الحافظة» داخل تبويب الفصول.' : '🛡️ Payload too large for URL — paste from clipboard inside Chapters tab.', 'danger', 7500);
        return false;
      }

      dismissSayroSplash();
      try { if (window.history && window.history.replaceState) window.history.replaceState(null, '', '#owner'); } catch {}

      if (!isCloudOwner()) {
        if (!authStateResolved) {
          pendingRawBridgeHash = h;
          return true;
        }
        if (!isAuthenticatedMember()) {
          pendingRawBridgeHash = h;
          showToast(state.lang === 'ar' ? '🔒 سجّل الدخول بحساب المالك الموثّق لفتح حزمة فصول المانجا.' : '🔒 Sign in as verified Owner to open manga chapters batch.', undefined, 7500);
          switchView('profile');
          setProfileTab('account');
          return true;
        }
        pendingRawBridgeHash = '';
        showToast(state.lang === 'ar' ? '🛡️ استيراد الفصول مخصص لحساب المالك الموثّق فقط.' : '🛡️ Manga bridge is restricted to Owner.', 'danger', 6000);
        return false;
      }

      try {
        const token = h.slice(isFull ? '#import_manga='.length : '#import_manga_clip='.length).split('&')[0];
        const data = decodeB64UrlJson(token);
        if (!data || typeof data !== 'object') throw new Error('BAD_MANGA_PAYLOAD');
        pendingMangaBridge = buildMangaBridgeStateFromData(data, isClip);
        savePendingMangaBridgeToSession(pendingMangaBridge);
        routePendingMangaBridge();
        return true;
      } catch (err) {
        logSiteError('Manga Bridge Decode', (err && err.message) || 'Invalid manga bridge payload');
        showToast(state.lang === 'ar' ? 'تعذّر قراءة حزمة المانجا — افتح تبويب الفصول واضغط «لصق حزمة من الحافظة».' : 'Could not decode manga batch — paste from clipboard in Chapters tab.', 'danger', 7000);
        return false;
      }
    }

    function routePendingMangaBridge() {
      if (!pendingMangaBridge) return;
      const isAr = state.lang === 'ar';
      if (!isCloudOwner()) return;
      ownerTab = 'chapters';
      openOwnerModal();
      const cnt = pendingMangaBridge.chapters.length || pendingMangaBridge.expectedCount || 0;
      if (ownerUnlocked) {
        showToast(pendingMangaBridge.fromClip
          ? (isAr ? `📋 وصلت بيانات ${cnt} فصل — اضغط زر «لصق الحزمة من الحافظة» لإكمال الاستيراد!` : `📋 Received metadata for ${cnt} chapters — tap Paste from Clipboard!`)
          : (isAr ? `📚 تم استلام وترتيب ${cnt} فصل من ${pendingMangaBridge.sourceHost || 'أداة المانجا'} — راجعها واضغط اعتماد ونشر!` : `📚 Received ${cnt} chapters — review & publish!`), undefined, 6500);
      }
    }

    function focusMangaManualPasteBox() {
      const el = document.getElementById('omgb-direct-paste') || document.getElementById('omgb-manual-paste');
      if (el) {
        try { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch {}
        el.focus();
      }
    }

    async function ownerPasteMangaBridgeFromClipboard() {
      const isAr = state.lang === 'ar';
      try {
        if (!navigator.clipboard || !navigator.clipboard.readText) {
          focusMangaManualPasteBox();
          showToast(isAr ? 'اضغط داخل خانة اللصق بالأسفل واضغط «لصق» من الآيفون — ستتجهّز الفصول تلقائياً فوراً!' : 'Tap the paste box below and tap Paste — chapters will load automatically!', undefined, 6500);
          return;
        }
        const txt = (await navigator.clipboard.readText() || '').trim();
        if (!txt) {
          focusMangaManualPasteBox();
          showToast(isAr ? 'الحافظة فارغة — انسخ الحزمة من أداة سحب المانجا أو الصقها في الخانة بالأسفل.' : 'Clipboard is empty — copy batch first or paste below.', 'danger');
          return;
        }
        ownerLoadMangaBridgeFromText(txt);
      } catch {
        focusMangaManualPasteBox();
        showToast(isAr ? 'اضغط داخل خانة «الصق الحزمة هنا» بالأسفل ثم اختر «لصق» من الآيفون — وستتجهّز الفصول تلقائياً!' : 'Tap inside the paste box below and choose Paste — chapters load automatically!', undefined, 6500);
      }
    }

    function ownerLoadMangaBridgeFromText(rawTxt) {
      const isAr = state.lang === 'ar';
      let s = String(rawTxt || '').trim();
      if (!s) {
        showToast(isAr ? 'الصق نص حزمة المانجا أولاً.' : 'Paste manga batch text first.', 'danger');
        return;
      }
      if (s.startsWith('SAYRO_MANGA_V1:')) s = s.slice('SAYRO_MANGA_V1:'.length).trim();
      try {
        const data = JSON.parse(s);
        const parsed = buildMangaBridgeStateFromData(data, false);
        if (!parsed.chapters.length) {
          showToast(isAr ? 'الحزمة لا تحتوي على صفحات صالحة.' : 'No valid chapter pages found in batch.', 'danger');
          return;
        }
        if (pendingMangaBridge && pendingMangaBridge.matchedMangaId && !parsed.matchedMangaId) {
          parsed.matchedMangaId = pendingMangaBridge.matchedMangaId;
        }
        pendingMangaBridge = parsed;
        savePendingMangaBridgeToSession(parsed);
        renderOwnerModal();
        showToast(isAr ? `✅ تم تجهيز ${parsed.chapters.length} فصل مرتّبة وجاهزة للنشر!` : `✅ Loaded ${parsed.chapters.length} sorted chapters!`);
      } catch {
        showToast(isAr ? 'صيغة الحزمة غير صحيحة — تأكد من نسخها من أداة سحب المانجا في سايرو.' : 'Invalid manga batch format.', 'danger');
      }
    }

    function ownerSetMangaBridgeTarget(workId) {
      if (!pendingMangaBridge) return;
      pendingMangaBridge.matchedMangaId = String(workId || '');
      pendingMangaBridge.matchConfidence = 'manual';
      savePendingMangaBridgeToSession(pendingMangaBridge);
      renderOwnerModal();
    }

    function ownerSetMangaBridgeLang(lang) {
      if (!pendingMangaBridge) return;
      pendingMangaBridge.lang = (lang === 'en') ? 'en' : 'ar';
      savePendingMangaBridgeToSession(pendingMangaBridge);
      renderOwnerModal();
    }

    function ownerToggleMangaBridgeSkipExisting(checked) {
      ownerMangaSkipExisting = Boolean(checked);
      renderOwnerModal();
    }

    function ownerToggleMangaBridgeChapter(idx) {
      if (!pendingMangaBridge || !pendingMangaBridge.chapters[idx]) return;
      pendingMangaBridge.chapters[idx].selected = !pendingMangaBridge.chapters[idx].selected;
      renderOwnerModal();
    }

    function ownerSelectAllMangaBridgeChapters(val) {
      if (!pendingMangaBridge || !Array.isArray(pendingMangaBridge.chapters)) return;
      pendingMangaBridge.chapters.forEach(c => { c.selected = Boolean(val); });
      renderOwnerModal();
    }

    function ownerDismissMangaBridge() {
      pendingMangaBridge = null;
      savePendingMangaBridgeToSession(null);
      renderOwnerModal();
    }

    function ownerSetChFilterManga(id) {
      ownerChFilterMangaId = String(id || 'all');
      renderOwnerModal();
    }

    async function ownerDeleteAllChaptersForManga(mangaId) {
      const isAr = state.lang === 'ar';
      if (!mangaId || mangaId === 'all') return;
      const allCh = await idbGetChaptersByManga(mangaId);
      if (!allCh.length) return;
      if (!window.confirm(isAr ? `هل تريد حذف جميع فصول هذا العمل (${allCh.length} فصل) من الجهاز والسحابة؟` : `Delete all ${allCh.length} chapters for this work?`)) return;
      for (const c of allCh) {
        try { await idbDelete('chapters', c.id); } catch {}
        cloudSyncedChapterIds.delete(c.id);
        try { await deleteChapterCloud(c.id); } catch {}
      }
      await refreshChapterCounts();
      renderCurrentView();
      renderOwnerModal();
      showToast(isAr ? `🗑️ تم حذف ${allCh.length} فصل بنجاح.` : `🗑️ Deleted ${allCh.length} chapters.`);
    }

    async function ownerPublishMangaBridgeQueue() {
      if (ownerMangaBridgeBusy || !pendingMangaBridge) return;
      const isAr = state.lang === 'ar';
      const mangaId = pendingMangaBridge.matchedMangaId;
      if (!mangaId) {
        showToast(isAr ? 'اختر المانجا أو المانهوا المستهدفة أولاً من القائمة بالأعلى.' : 'Select target Manga/Manhwa first.', 'danger');
        return;
      }
      const lang = pendingMangaBridge.lang === 'en' ? 'en' : 'ar';
      const existingChs = await idbGetChaptersByManga(mangaId);
      const existingByNum = new Map(existingChs.filter(c => (c.lang || 'ar') === lang).map(c => [Number(c.number), c]));
      const chosen = (pendingMangaBridge.chapters || []).filter(c => {
        if (!c || !c.selected || !Array.isArray(c.pages) || !c.pages.length) return false;
        if (ownerMangaSkipExisting && existingByNum.has(Number(c.number))) return false;
        return true;
      });
      if (!chosen.length) {
        showToast(isAr ? 'لا توجد فصول جديدة للنشر (كل المحدد موجود مسبقاً أو غير محدد).' : 'No new chapters selected to publish.');
        return;
      }

      ownerMangaBridgeBusy = true;
      renderOwnerModal();
      const setProg = (done, tot, msg) => {
        const stEl = document.getElementById('omgb-pub-status');
        const fillEl = document.getElementById('omgb-pub-fill');
        const wrapEl = document.getElementById('omgb-pub-wrap');
        if (wrapEl) wrapEl.classList.remove('hidden');
        if (stEl) stEl.textContent = msg;
        if (fillEl) fillEl.style.width = Math.min(100, Math.round((done / Math.max(1, tot)) * 100)) + '%';
      };

      let okCloud = 0, okLocalOnly = 0, done = 0;
      const baseTs = Date.now();
      try {
        setProg(0, chosen.length, isAr ? `⏳ جاري نشر ${chosen.length} فصل...` : `⏳ Publishing ${chosen.length} chapters...`);
        const CONC = 3;
        let ptr = 0;
        const worker = async () => {
          while (ptr < chosen.length) {
            const idx = ptr++;
            const ch = chosen[idx];
            const cleanNum = Number(ch.number);
            const prevCh = existingByNum.get(cleanNum);
            const chId = prevCh ? prevCh.id : `${mangaId}_${lang}_${String(cleanNum).replace('.', 'p')}_${baseTs + idx}`;
            const chObj = {
              id: chId,
              mangaId,
              number: cleanNum,
              title: ch.title || (prevCh && prevCh.title) || '',
              lang,
              pages: ch.pages,
              pageCount: ch.pages.length,
              sourceHost: pendingMangaBridge.sourceHost || '',
              cloudSynced: false,
              createdAt: prevCh ? (prevCh.createdAt || baseTs + idx) : (baseTs + idx)
            };
            await idbPut('chapters', chObj);
            const res = await syncChapterCloud(chObj);
            if (res && res.ok) {
              chObj.cloudSynced = true;
              cloudSyncedChapterIds.add(chObj.id);
              await idbPut('chapters', chObj);
              okCloud++;
            } else {
              okLocalOnly++;
            }
            done++;
            setProg(done, chosen.length, isAr ? `☁️ جاري النشر (${done} / ${chosen.length}) — نجح سحابياً: ${okCloud}` : `☁️ Publishing (${done}/${chosen.length}) — Cloud: ${okCloud}`);
          }
        };
        await Promise.all(Array.from({ length: Math.min(CONC, chosen.length) }, () => worker()));
        await refreshChapterCounts();
        pendingMangaBridge = null;
        savePendingMangaBridgeToSession(null);
        ownerChFilterMangaId = mangaId;
        renderCurrentView();
        showToast(okLocalOnly > 0
          ? (isAr ? `✅ نُشر ${okCloud} فصل للجميع (و${okLocalOnly} محلي فقط — اضغط ☁️ لإعادة رفعه).` : `✅ Published ${okCloud} chapters (${okLocalOnly} local only).`)
          : (isAr ? `🎉 تم نشر ${okCloud} فصل بنجاح ومزامنتها لجميع قراء سايرو!` : `🎉 Published & synced ${okCloud} chapters!`), undefined, 7000);
      } catch (err) {
        logSiteError('Bulk Manga Publish', (err && (err.code || err.message)) || 'Failed bulk manga publish');
        showToast(isAr ? 'حدث خطأ أثناء نشر بعض الفصول — تحقق من القائمة.' : 'Error during bulk chapter publish.', 'danger');
      } finally {
        ownerMangaBridgeBusy = false;
        renderOwnerModal();
      }
    }



    // ---- SAYRØ SMART BRIDGE RECEIVER (v14 Turbo Bridge -> Auto-Sort, Match, Gap Check & 1-Tap Cloud Sync) ----
    const SAYRO_BRIDGE_STORAGE_KEY = 'sayro_pending_bridge_v1';
    const MAX_BRIDGE_HASH_BYTES = 102400;
    let pendingRawBridgeHash = '';
    let pendingBridgeImport = null;
    let ownerBridgeBusy = false;

    function loadPendingBridgeFromSession() {
      try {
        const raw = sessionStorage.getItem(SAYRO_BRIDGE_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && (Array.isArray(parsed.episodes) || parsed.fromClip)) {
          return parsed;
        }
      } catch {}
      return null;
    }

    function savePendingBridgeToSession(pkg) {
      try {
        if (pkg) sessionStorage.setItem(SAYRO_BRIDGE_STORAGE_KEY, JSON.stringify(pkg));
        else sessionStorage.removeItem(SAYRO_BRIDGE_STORAGE_KEY);
      } catch {}
    }

    function decodeB64UrlJson(b64url) {
      let s = String(b64url || '').trim().replace(/-/g, '+').replace(/_/g, '/');
      while (s.length % 4) s += '=';
      const bin = atob(s);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const jsonStr = (window.TextDecoder)
        ? new TextDecoder('utf-8').decode(bytes)
        : decodeURIComponent(escape(bin));
      return JSON.parse(jsonStr);
    }


    function ownerRenumberBatchFromStart() {
      ownerSyncBatchInputsFromDom();
      const startN = Math.max(0, Math.floor(parseNonNegNum(ownerBatchPasteStart, 0)));
      if (!ownerBatchQueue.length) {
        ownerParseBulkPasteBatch();
        return;
      }
      const oldNums = Array.from(new Set(ownerBatchQueue.map(it => Number(it.number)))).sort((a, b) => a - b);
      const numMap = new Map();
      oldNums.forEach((oldN, i) => numMap.set(oldN, startN + i));
      ownerBatchQueue.forEach(it => {
        const mapped = numMap.get(Number(it.number));
        if (mapped !== undefined) it.number = mapped;
      });
      ownerBatchPasteInput = ownerBatchQueue.map(it => it.serverName ? `${it.number} | ${it.serverName} | ${it.url}` : `${it.number} | ${it.url}`).join('\n');
      if (pendingBridgeImport) {
        pendingBridgeImport.episodes = ownerBatchQueue.map(it => ({ number: it.number, url: it.url, serverName: it.serverName || '' }));
        pendingBridgeImport.missingGaps = detectMissingEpisodes(ownerBatchQueue);
        savePendingBridgeToSession(pendingBridgeImport);
      }
      renderOwnerModal();
      showToast(state.lang === 'ar'
        ? `🔢 تم إعادة ترقيم الحلقات بدءاً من الحلقة ${startN}`
        : `🔢 Renumbered episodes starting from ${startN}`);
    }

    function detectMissingEpisodes(list) {
      const nums = Array.from(new Set(
        (list || []).map(x => Number(x && x.number)).filter(n => Number.isInteger(n) && n >= 0)
      )).sort((a, b) => a - b);
      if (nums.length < 2) return [];
      const minN = nums[0], maxN = nums[nums.length - 1];
      if (maxN - minN > 300) return [];
      const set = new Set(nums);
      const gaps = [];
      for (let i = minN; i <= maxN; i++) {
        if (!set.has(i)) gaps.push(i);
      }
      return gaps;
    }

    function smartMatchBridgeAnime(rawTitle, rawSlug, seasonNum) {
      const allAnime = getAllManga({ includeHidden: true }).filter(w => w.format === 'anime');
      if (!allAnime.length) return { bestWork: null, confidence: 'none', topCandidates: [] };

      const qTitle = String(rawTitle || '').trim();
      const qSlug = String(rawSlug || '').trim();
      const comb = `${qTitle} ${qSlug}`.trim();
      if (!comb) return { bestWork: null, confidence: 'none', topCandidates: allAnime.slice(0, 3) };

      const sNum = Number(seasonNum) || (() => {
        const sm = comb.match(/(?:season|s|part|الموسم|الجزء)\s*[-_.:]?\s*0?(\d+)/i);
        if (sm) return Number(sm[1]) || 0;
        if (/الموسم الثاني|الجزء الثاني|2nd season/i.test(comb)) return 2;
        if (/الموسم الثالث|الجزء الثالث|3rd season/i.test(comb)) return 3;
        if (/الموسم الاخير|الموسم الأخير|final season/i.test(comb)) return 99;
        return 0;
      })();

      const stripSeasonTokens = (s) => normalizeArabic(String(s || '')
        .replace(/[\u2013\u2014:\-!?'’".,_()\[\]]+/g, ' ')
        .replace(/(?:season|s|part|الموسم|الجزء)\s*[-_.:]?\s*\d+/gi, ' ')
        .replace(/(?:الموسم|الجزء)\s*(?:الاول|الأول|الثاني|الثالث|الرابع|الاخير|الأخير)/gi, ' ')
        .replace(/\bfinal\s*season\b/gi, ' ')
        .replace(/\b\d+(?:st|nd|rd|th)\s*season\b/gi, ' '));

      const qBase = stripSeasonTokens(qTitle);
      const qSlugBase = stripSeasonTokens(qSlug);
      const qTokens = Array.from(new Set(`${qBase} ${qSlugBase}`.split(' ').filter(tok => tok.length >= 2)));

      const scored = allAnime.map(a => {
        const tAr = stripSeasonTokens(loc(a.title, 'ar'));
        const tEn = stripSeasonTokens(loc(a.title, 'en'));
        const aliasesNorm = (a.aliases || []).map(x => stripSeasonTokens(x)).filter(Boolean);
        const hayAll = [tAr, tEn, ...aliasesNorm].filter(Boolean).join(' ');
        const hayLatin = arToLatinPhonetic(hayAll).replace(/\s+/g, '');

        let sc = 0;
        if (qBase && (tAr === qBase || tEn === qBase || aliasesNorm.includes(qBase))) sc += 120;
        else if (qSlugBase && (tEn === qSlugBase || aliasesNorm.includes(qSlugBase))) sc += 115;
        else if (qBase && (tAr.includes(qBase) || tEn.includes(qBase) || qBase.includes(tEn && tEn.length >= 4 ? tEn : '___'))) sc += 75;
        else if (qSlugBase && qSlugBase.length >= 4 && (tEn.includes(qSlugBase) || hayAll.includes(qSlugBase))) sc += 72;

        if (qTitle && smartMatches(a, qTitle)) sc += 32;
        if (qSlug && smartMatches(a, qSlug)) sc += 30;

        let tokHits = 0;
        qTokens.forEach(tok => {
          if (hayAll.includes(tok)) { tokHits++; sc += 14; }
          else {
            const tl = arToLatinPhonetic(tok);
            if (tl.length >= 3 && hayLatin.includes(tl)) { tokHits++; sc += 10; }
          }
        });
        if (qTokens.length && tokHits === qTokens.length) sc += 25;

        // Season accuracy weighting
        const candTerms = buildCleanAnimeSearchTerms(a);
        const candIsFinal = /final|الأخير|الاخير/i.test(`${loc(a.title, 'en')} ${loc(a.title, 'ar')} ${loc(a.seasonLabel, 'en')}`);
        const candSeason = candIsFinal ? 99 : (candTerms.seasonNum || (a.nextSeasonId && !a.prevSeasonId ? 1 : 0));
        if (sc >= 30) {
          if (sNum > 0) {
            if (candSeason === sNum) sc += 45;
            else if (candSeason > 0 && candSeason !== sNum) sc -= 35;
          } else if (candSeason === 1) {
            sc += 10;
          } else if (candSeason > 1) {
            sc -= 12;
          }
        }
        return { a, sc };
      }).sort((x, y) => y.sc - x.sc || (y.a.pop || 0) - (x.a.pop || 0));

      const top = scored[0];
      const topCandidates = scored.filter(x => x.sc >= 28).slice(0, 4).map(x => x.a);
      if (!top || top.sc < 52) {
        return { bestWork: null, confidence: 'none', topCandidates };
      }
      return {
        bestWork: top.a,
        confidence: top.sc >= 90 ? 'high' : 'medium',
        topCandidates
      };
    }

    function receiveBridgeImportHash(rawHash) {
      const h = String(rawHash || '').trim();
      const isFull = h.startsWith('#import=');
      const isClip = h.startsWith('#import_clip=');
      if (!isFull && !isClip) return false;

      if (h.length > MAX_BRIDGE_HASH_BYTES) {
        try { if (window.history && window.history.replaceState) window.history.replaceState(null, '', '#home'); } catch {}
        showToast(state.lang === 'ar' ? '🛡️ حزمة الروابط تجاوزت الحد الآمن (100KB) وتم رفضها.' : '🛡️ Import payload exceeded safe 100KB cap and was rejected.', 'danger', 7000);
        return false;
      }

      dismissSayroSplash();
      try { if (window.history && window.history.replaceState) window.history.replaceState(null, '', '#owner'); } catch {}

      if (!isCloudOwner()) {
        if (!authStateResolved) {
          pendingRawBridgeHash = h;
          return true;
        }
        if (!isAuthenticatedMember()) {
          pendingRawBridgeHash = h;
          showToast(state.lang === 'ar' ? '🔒 سجّل الدخول بحساب المالك الموثّق لفتح حزمة الروابط.' : '🔒 Sign in as verified Owner to open the import batch.', undefined, 7500);
          switchView('profile');
          setProfileTab('account');
          return true;
        }
        pendingRawBridgeHash = '';
        showToast(state.lang === 'ar' ? '🛡️ استيراد الروابط مخصص لحساب المالك الموثّق فقط.' : '🛡️ Bridge import is restricted to the verified Owner account.', 'danger', 6000);
        return false;
      }

      try {
        const token = h.slice(isFull ? '#import='.length : '#import_clip='.length).split('&')[0];
        const data = decodeB64UrlJson(token);
        if (!data || typeof data !== 'object') throw new Error('BAD_PAYLOAD');

        const seenEpUrl = new Set();
        const episodes = [];
        const serverStats = {};

        if (isFull && Array.isArray(data.e)) {
          data.e.slice(0, 500).forEach((entry, idx) => {
            if (Array.isArray(entry) && Array.isArray(entry[1])) {
              const epNum = parseNonNegNum(entry[0], idx + 1);
              entry[1].slice(0, 6).forEach(svPair => {
                const rawSrv = Array.isArray(svPair) ? svPair[0] : (svPair && svPair.s);
                const rawUrl = Array.isArray(svPair) ? svPair[1] : (svPair && svPair.u);
                const clean = sanitizeURL(rawUrl);
                if (!clean) return;
                const dedupKey = `${epNum}|${clean}`;
                if (seenEpUrl.has(dedupKey)) return;
                seenEpUrl.add(dedupKey);
                const sName = String(rawSrv || '').trim().slice(0, 36) || detectCleanServerName(clean);
                serverStats[sName] = (serverStats[sName] || 0) + 1;
                episodes.push({ number: epNum, url: clean, serverName: sName });
              });
            } else {
              const num = Number(Array.isArray(entry) ? entry[0] : (entry && entry.n));
              const rawUrl = Array.isArray(entry) ? entry[1] : (entry && entry.u);
              const clean = sanitizeURL(rawUrl);
              const epNum = parseNonNegNum(Array.isArray(entry) ? entry[0] : (entry && entry.n), idx + 1);
              if (!clean) return;
              const dedupKey = `${epNum}|${clean}`;
              if (seenEpUrl.has(dedupKey)) return;
              seenEpUrl.add(dedupKey);
              const sName = String(data.srv || '').trim().slice(0, 36) || detectCleanServerName(clean);
              serverStats[sName] = (serverStats[sName] || 0) + 1;
              episodes.push({ number: epNum, url: clean, serverName: sName });
            }
          });
          episodes.sort((a, b) => a.number - b.number);
        }

        const uniqueEpNums = Array.from(new Set(episodes.map(x => x.number)));
        const pkg = {
          receivedAt: Date.now(),
          version: Number(data.v) || 15,
          title: String(data.t || '').trim().slice(0, 120),
          slug: String(data.sl || '').trim().slice(0, 120),
          season: Number(data.s) || 0,
          serverName: String(data.srv || '').trim().slice(0, 40) || Object.keys(serverStats)[0] || 'سيرفر 1',
          serverStats,
          sourceHost: String(data.h || '').trim().slice(0, 80),
          fromClip: isClip,
          expectedCount: Number(data.cnt) || episodes.length,
          uniqueEpCount: uniqueEpNums.length,
          episodes,
          matchedAnimeId: '',
          matchConfidence: 'none',
          candidateIds: [],
          missingGaps: detectMissingEpisodes(episodes),
          appliedToQueue: false
        };

        pendingBridgeImport = pkg;
        savePendingBridgeToSession(pkg);
        routePendingBridgeImport();
        return true;
      } catch (err) {
        logSiteError('Bridge Import Decode', (err && err.message) || 'Invalid bridge payload');
        showToast(state.lang === 'ar' ? 'تعذّر قراءة حزمة الروابط من الأداة — الصق الروابط من الحافظة يدوياً.' : 'Could not decode bridge payload — paste from clipboard manually.', 'danger', 7000);
        return false;
      }
    }

    function refreshBridgeAutoMatch(keepManualSelection = false) {
      if (!pendingBridgeImport) return;
      const m = smartMatchBridgeAnime(pendingBridgeImport.title, pendingBridgeImport.slug, pendingBridgeImport.season);
      pendingBridgeImport.candidateIds = (m.topCandidates || []).map(x => x.id);
      if (!keepManualSelection || !pendingBridgeImport.matchedAnimeId) {
        pendingBridgeImport.matchedAnimeId = m.bestWork ? m.bestWork.id : '';
        pendingBridgeImport.matchConfidence = m.confidence;
      }
      if (pendingBridgeImport.matchedAnimeId) {
        ownerSelectedAnimeId = pendingBridgeImport.matchedAnimeId;
      }
      savePendingBridgeToSession(pendingBridgeImport);
    }

    function applyPendingBridgeToOwner() {
      if (!pendingBridgeImport) return;
      refreshBridgeAutoMatch(Boolean(pendingBridgeImport.appliedToQueue && pendingBridgeImport.matchedAnimeId));

      ownerTab = 'anime_eps';
      ownerAnimePanelMode = 'batch';
      ownerBatchSubMode = 'paste';
      ownerAnimeEditEp = null;
      ownerBatchMergeMode = 'merge';
      ownerBatchServerName = pendingBridgeImport.serverName || 'سيرفر 1';

      if (pendingBridgeImport.episodes && pendingBridgeImport.episodes.length) {
        ownerBatchQueue = pendingBridgeImport.episodes.map(ep => buildBatchQueueEntry(ep.number, ep.url, '', ep.serverName || pendingBridgeImport.serverName || ''));
        ownerBatchPasteInput = pendingBridgeImport.episodes.map(ep => ep.serverName ? `${ep.number} | ${ep.serverName} | ${ep.url}` : `${ep.number} | ${ep.url}`).join('\n');
        pendingBridgeImport.missingGaps = detectMissingEpisodes(ownerBatchQueue);
        pendingBridgeImport.appliedToQueue = true;
        savePendingBridgeToSession(pendingBridgeImport);
      }

      const modal = document.getElementById('owner-modal');
      if (modal && modal.classList.contains('hidden')) {
        modal.classList.remove('hidden');
        lockBodyScroll();
      }
      renderOwnerModal();
    }

    function routePendingBridgeImport() {
      if (!pendingBridgeImport) return;
      const isAr = state.lang === 'ar';
      if (!authStateResolved && fb.ready) {
        showToast(isAr ? `🚀 وصلت ${pendingBridgeImport.episodes.length || pendingBridgeImport.expectedCount} حلقة من الأداة — جاري التحقق من جلسة المالك...` : '🚀 Episodes received — verifying owner session...');
        return;
      }
      if (!isCloudOwner()) {
        showToast(isAr
          ? `🚀 تم حفظ ${pendingBridgeImport.episodes.length || pendingBridgeImport.expectedCount} حلقة مؤقتاً — سجّل الدخول بحساب المالك لإكمال المزامنة دون ضياع أي رابط.`
          : '🚀 Episodes saved temporarily — sign in with the Owner account to finish syncing.', undefined, 8000);
        switchView('profile');
        setProfileTab('account');
        return;
      }
      if (!ownerUnlocked) {
        ownerTab = 'anime_eps';
        openOwnerModal();
        return;
      }
      applyPendingBridgeToOwner();
      showToast(isAr
        ? `🚀 تم استلام وترتيب ${pendingBridgeImport.episodes.length || pendingBridgeImport.expectedCount} حلقة من ${pendingBridgeImport.sourceHost || 'الأداة'} — راجع الأنمي واضغط «اعتماد وحفظ ومزامنة»!`
        : `🚀 Received & sorted ${pendingBridgeImport.episodes.length || pendingBridgeImport.expectedCount} episodes — tap Approve & Sync!`, undefined, 6500);
    }

    function ownerBridgeSelectAnime(animeId) {
      if (!animeId) return;
      ownerSelectedAnimeId = animeId;
      if (pendingBridgeImport) {
        pendingBridgeImport.matchedAnimeId = animeId;
        pendingBridgeImport.matchConfidence = 'manual';
        savePendingBridgeToSession(pendingBridgeImport);
      }
      renderOwnerModal();
    }

    function ownerBridgeDismiss() {
      pendingBridgeImport = null;
      savePendingBridgeToSession(null);
      renderOwnerModal();
    }

    async function ownerBridgePasteClipboard() {
      await ownerPasteClipboardIntoBulk();
      if (pendingBridgeImport && ownerBatchQueue.length) {
        pendingBridgeImport.episodes = ownerBatchQueue.map(it => ({ number: it.number, url: it.url, serverName: it.serverName || '' }));
        pendingBridgeImport.fromClip = false;
        pendingBridgeImport.missingGaps = detectMissingEpisodes(ownerBatchQueue);
        savePendingBridgeToSession(pendingBridgeImport);
        renderOwnerModal();
      }
    }

    async function ensureCloudCatalogLoadedBeforeCommit() {
      if (cloudCatalogLoaded || !fb.ready || !fb.db || !fb.fsMod || !isCloudOwner()) return true;
      try {
        const snap = await withCloudTimeout(fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'catalog', 'main')), 8000);
        if (snap.exists()) applyCloudCatalogDoc(snap.data());
        else cloudCatalogLoaded = true;
        return true;
      } catch (err) {
        logSiteError('Bridge Pre-Sync Guard', (err && (err.code || err.message)) || 'Failed to load latest cloud catalog');
        return false;
      }
    }

    function ownerBridgeRemoveServer(serverNameToDrop) {
      if (!serverNameToDrop) return;
      const low = String(serverNameToDrop).trim().toLowerCase();
      ownerBatchQueue = ownerBatchQueue.filter(it => (it.serverName || '').trim().toLowerCase() !== low);
      if (pendingBridgeImport && Array.isArray(pendingBridgeImport.episodes)) {
        pendingBridgeImport.episodes = pendingBridgeImport.episodes.filter(ep => (ep.serverName || '').trim().toLowerCase() !== low);
        savePendingBridgeToSession(pendingBridgeImport);
      }
      ownerBatchPreviewIdx = -1;
      killMediaContainer('ob-live-preview-stage');
      renderOwnerModal();
      showToast(state.lang === 'ar' ? `🗑️ تمت إزالة سيرفر «${serverNameToDrop}» من الدفعة` : `🗑️ Removed "${serverNameToDrop}" from batch`);
    }

    async function ownerBridgeCommitAndSync() {
      if (ownerBridgeBusy) return;
      const isAr = state.lang === 'ar';
      const animeId = document.getElementById('oa-anime-sel')?.value || ownerSelectedAnimeId;
      if (!animeId) {
        showToast(isAr ? 'اختر الأنمي أو أنشئه أولاً من AniList قبل الحفظ' : 'Select or create the anime first', 'danger');
        return;
      }
      if (!ownerBatchQueue.length) {
        showToast(isAr ? 'لا توجد حلقات جاهزة للحفظ' : 'No episodes ready to save', 'danger');
        return;
      }

      ownerBridgeBusy = true;
      renderOwnerModal();
      try {
        const safeCloud = await ensureCloudCatalogLoadedBeforeCommit();
        if (!safeCloud) {
          showToast(isAr ? 'تعذّر التحقق من أحدث نسخة سحابية في Firestore — أعد المحاولة لحماية حلقاتك السابقة من الاستبدال.' : 'Could not verify latest Firestore catalog — please retry to avoid overwriting.', 'danger', 7500);
          return;
        }
        await loadAnimeEpisodesFromCloud(animeId, true);
        ownerSelectedAnimeId = animeId;
        const targetAnime = getAllManga({ includeHidden: true }).find(a => a.id === animeId);
        const commitRes = ownerCommitBatchEpisodes(true);
        if (!commitRes || !commitRes.ok) return;
        const synced = await syncAnimeEpisodesCloud(animeId);
        if (synced === false) return;
        pendingBridgeImport = null;
        savePendingBridgeToSession(null);
        renderOwnerModal();
        showToast(isAr
          ? `✅ تم حفظ ومزامنة الحلقات والسيرفرات لـ «${targetAnime ? loc(targetAnime.title) : animeId}» وأصبحت متوفرة للجميع الآن! ☁️`
          : `✅ Saved & synced episodes & servers for "${targetAnime ? loc(targetAnime.title) : animeId}"! ☁️`, undefined, 7000);
      } finally {
        ownerBridgeBusy = false;
        renderOwnerModal();
      }
    }

    async function ownerBridgeCreateAnimeFromAniList() {
      if (ownerBridgeBusy) return;
      const isAr = state.lang === 'ar';
      const queryInp = document.getElementById('ob-bridge-anilist-q');
      const rawQ = String((queryInp && queryInp.value) || (pendingBridgeImport && (pendingBridgeImport.title || pendingBridgeImport.slug)) || '').trim();
      if (!rawQ) {
        showToast(isAr ? 'اكتب اسم الأنمي الإنجليزي أو الرومانجي لجلبه من AniList' : 'Enter anime title to fetch from AniList', 'danger');
        return;
      }

      ownerBridgeBusy = true;
      renderOwnerModal();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 14000);
      try {
        await ensureCloudCatalogLoadedBeforeCommit();
        const q = `query ($s: String) { Media(search: $s, type: ANIME, sort: SEARCH_MATCH) { id idMal title { romaji english native } synonyms startDate { year } genres tags { name rank } coverImage { extraLarge large } bannerImage averageScore status description(asHtml: false) studios(isMain: true) { nodes { name } } } }`;
        const r = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({ query: q, variables: { s: rawQ } }),
          signal: ctrl.signal
        });
        if (!r.ok) throw new Error('HTTP_' + r.status);
        const d = (await r.json())?.data?.Media;
        if (!d) throw new Error('NOT_FOUND');

        const existingByAni = getAllManga({ includeHidden: true }).find(w => w.format === 'anime' && w.anilistId && Number(w.anilistId) === Number(d.id));
        if (existingByAni) {
          ownerBridgeSelectAnime(existingByAni.id);
          showToast(isAr ? `✨ الأنمي موجود بالفعل وتم ربطه تلقائياً: ${loc(existingByAni.title)}` : `✨ Matched existing anime: ${loc(existingByAni.title)}`);
          return;
        }

        const titleEn = d.title?.english || d.title?.romaji || rawQ;
        const romaji = d.title?.romaji || '';
        const nativeT = d.title?.native || '';
        const synonyms = Array.isArray(d.synonyms) ? d.synonyms : [];
        const studioEn = d.studios?.nodes?.[0]?.name || 'Anime Studio';
        const synEn = cleanSynopsisText(d.description || '', 340);

        let arTitle = smartArabicTitleForWork(titleEn, romaji) || titleEn;
        const arSyn = synEn ? ((await translateSingleEnToAr(synEn, ctrl.signal)) || synEn) : '';
        const coverUrl = sanitizeURL(d.coverImage?.extraLarge || d.coverImage?.large || '');
        const bannerUrl = sanitizeURL(d.bannerImage || '');
        const genres = mapAniListGenres(d.genres, d.tags);

        const newWork = {
          id: 'anime-bridge-' + d.id + '-' + Date.now().toString(36),
          anilistId: d.id,
          malId: d.idMal || undefined,
          format: 'anime',
          status: mapAniListStatus(d.status),
          year: d.startDate?.year || new Date().getFullYear(),
          malScore: d.averageScore ? Number((d.averageScore / 10).toFixed(2)) : 8.2,
          pop: 88,
          title: { ar: arTitle, en: titleEn },
          author: { ar: `استوديو ${studioEn}`, en: studioEn },
          aliases: buildSmartWorkAliases(arTitle, titleEn, romaji, nativeT, synonyms, studioEn, `استوديو ${studioEn}`),
          genres: genres.length ? genres : ['action', 'fantasy'],
          coverUrl,
          bannerUrl,
          synopsis: { ar: arSyn, en: synEn }
        };

        if (!isCatalogShardingAvailable() && estimateCatalogCloudBytes([newWork].concat(customWorks)) > CLOUD_CATALOG_SAFE_LIMIT) {
          showToast(isAr ? 'الكتالوج السحابي اقترب من الحد الآمن — فعّل قاعدة catalog/{docId} أو احذف عملاً.' : 'Cloud catalog near safe size limit.', 'danger');
          return;
        }

        customWorks = [newWork].concat(customWorks);
        try { await idbPut('customWorks', newWork); } catch {}
        if (newWork.anilistId && coverUrl) {
          coverCache[newWork.anilistId] = { cover: coverUrl, banner: bannerUrl };
          try { localStorage.setItem(COVER_CACHE_KEY, JSON.stringify(coverCache)); } catch {}
        }

        ownerSelectedAnimeId = newWork.id;
        if (pendingBridgeImport) {
          pendingBridgeImport.matchedAnimeId = newWork.id;
          pendingBridgeImport.matchConfidence = 'high';
          savePendingBridgeToSession(pendingBridgeImport);
        }
        await syncOwnerCatalogCloud();
        renderCurrentView();
        showToast(isAr
          ? `✅ تم إنشاء أنمي «${arTitle}» بالغلاف والقصة! اضغط الآن «🚀 اعتماد وحفظ ومزامنة الكل» لربط الحلقات.`
          : `✅ Created "${titleEn}" with cover & synopsis! Tap Approve & Sync to attach episodes.`, undefined, 6500);
      } catch (err) {
        showToast(isAr ? 'تعذّر العثور على الأنمي في AniList — جرّب كتابة اسمه الإنجليزي الصحيح.' : 'Could not find anime on AniList — try exact English title.', 'danger');
      } finally {
        clearTimeout(timer);
        ownerBridgeBusy = false;
        renderOwnerModal();
      }
    }

    function ownerCopySafariBookmarklet() {
      const isAr = state.lang === 'ar';
      const doneMsg = isAr
        ? '✅ تم نسخ كود أداة سفاري! افتح Safari ← الإشارات المرجعية ← تحرير ← الصق الكود في خانة العنوان.'
        : '✅ Copied Safari Bookmarklet! Open Safari → Bookmarks → Edit → Paste into Address.';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(SAYRO_SAFARI_BOOKMARKLET).then(() => {
          showToast(doneMsg, undefined, 6500);
        }).catch(() => {
          ownerBookmarkletCodeVisible = true;
          renderOwnerModal();
          setTimeout(() => {
            const ta = document.getElementById('ob-bm-code-ta');
            if (ta) { ta.focus(); ta.select(); try { document.execCommand('copy'); } catch {} }
          }, 50);
          showToast(isAr ? 'تم إظهار الكود وتحديده — اضغط نسخ إذا لم يُنسخ تلقائياً.' : 'Code selected — tap Copy if needed.');
        });
      } else {
        ownerBookmarkletCodeVisible = true;
        renderOwnerModal();
        setTimeout(() => {
          const ta = document.getElementById('ob-bm-code-ta');
          if (ta) { ta.focus(); ta.select(); try { document.execCommand('copy'); } catch {} }
        }, 50);
      }
    }

    async function ownerPasteClipboardIntoBulk() {
      const isAr = state.lang === 'ar';
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          const txt = (await navigator.clipboard.readText() || '').trim();
          if (txt) {
            ownerBatchPasteInput = txt;
            const ta = document.getElementById('ob-paste-text');
            if (ta) ta.value = txt;
            ownerParseBulkPasteBatch();
            return;
          }
        }
      } catch {}
      const ta = document.getElementById('ob-paste-text');
      if (ta) ta.focus();
      showToast(isAr ? 'الصق الروابط داخل المربع ثم اضغط «تجهيز للمعاينة»' : 'Paste links into the box then tap Parse Links');
    }

    function ownerBatchUpdateItem(idx, field, val) {
      const item = ownerBatchQueue[idx];
      if (!item) return;
      if (field === 'number') item.number = parseNonNegNum(val, 1);
      else if (field === 'title') item.title = String(val || '').trim();
      else if (field === 'url') {
        const updated = buildBatchQueueEntry(item.number, val, item.title, item.serverName || '');
        ownerBatchQueue[idx] = updated;
        renderOwnerModal();
      }
    }

    function ownerQuickTrustHost(rawHost, reloadPlayer = false) {
      if (!isCloudOwner()) return;
      const clean = sanitizeTrustedHost(rawHost);
      if (!clean) {
        showToast(state.lang === 'ar'
          ? '🛡️ نطاق غير صالح أو لاحقة عامة محظورة (مثل github.io وr2.dev وworkers.dev) — أدخل النطاق الكامل مثل player.example.to'
          : '🛡️ Invalid host or blocked public suffix — enter an exact full domain like player.example.to', 'danger', 7500);
        return;
      }
      if (!Array.isArray(state.customTrustedHosts)) state.customTrustedHosts = [];
      if (!state.customTrustedHosts.includes(clean)) {
        state.customTrustedHosts.push(clean);
      }
      if (Array.isArray(ownerBatchQueue) && ownerBatchQueue.length) {
        ownerBatchQueue = ownerBatchQueue.map(it => buildBatchQueueEntry(it.number, it.url, it.title, it.serverName));
      }
      saveState();
      scheduleOwnerCatalogSync();
      showToast(state.lang === 'ar' ? `🛡️ تم اعتماد النطاق الدقيق (${clean}) داخل قفص الحماية ومزامنته` : `🛡️ Trusted exact host (${clean}) inside strict sandbox & synced`);
      if (reloadPlayer && animePlayer && animePlayer.animeId && animePlayer.episodeId) {
        loadCurrentAnimeSource(0);
      } else if (!document.getElementById('owner-modal')?.classList.contains('hidden')) {
        renderOwnerModal();
      }
    }

    function ownerAddCustomTrustedHostFromInput() {
      const inp = document.getElementById('owner-trusted-host-inp');
      if (!inp) return;
      ownerQuickTrustHost(inp.value, false);
      inp.value = '';
    }

    function ownerRemoveTrustedHost(hostToRemove) {
      if (!isCloudOwner()) return;
      state.customTrustedHosts = (state.customTrustedHosts || []).filter(h => h !== hostToRemove);
      saveState();
      scheduleOwnerCatalogSync();
      renderOwnerModal();
      showToast(state.lang === 'ar' ? `تمت إزالة النطاق (${hostToRemove})` : `Removed domain (${hostToRemove})`);
    }

    function ownerBatchRemoveItem(idx) {
      ownerBatchQueue.splice(idx, 1);
      if (ownerBatchPreviewIdx === idx) ownerBatchPreviewIdx = -1;
      else if (ownerBatchPreviewIdx > idx) ownerBatchPreviewIdx--;
      renderOwnerModal();
    }

    let ownerBatchPreviewIdx = -1;

    function ownerToggleBatchItemPreview(idx) {
      ownerBatchPreviewIdx = (ownerBatchPreviewIdx === idx) ? -1 : idx;
      renderOwnerModal();
    }

    function ownerBatchClearQueue() {
      ownerBatchQueue = [];
      ownerBatchPreviewIdx = -1;
      renderOwnerModal();
    }

    function ownerClearBatchPasteInput() {
      ownerBatchPasteInput = '';
      ownerBatchPasteStart = 1;
      const ta = document.getElementById('ob-paste-text');
      if (ta) { ta.value = ''; ta.focus(); }
      const st = document.getElementById('ob-paste-start');
      if (st) st.value = '1';
      renderOwnerModal();
    }

    async function ownerBatchFetchMalTitles(applyToExisting = false) {
      ownerSyncBatchInputsFromDom();
      const isAr = state.lang === 'ar';
      const animeId = document.getElementById('oa-anime-sel')?.value || ownerSelectedAnimeId;
      const anime = getAllManga({ includeHidden: true }).find(x => x.id === animeId);
      const targetList = applyToExisting
        ? ((state.animeEpisodes && state.animeEpisodes[animeId]) || [])
        : ownerBatchQueue;
      if (!anime || !targetList.length) {
        showToast(isAr ? 'لا توجد حلقات لجلب أسمائها' : 'No episodes to fetch titles for', 'danger');
        return;
      }
      if (ownerBatchBusy) return;
      ownerBatchBusy = true;
      renderOwnerModal();
      try {
        let malId = anime.malId || 0;
        if (!malId) {
          const sRes = await fetch(`https://api.jikan.moe/v4/anime?q=${encodeURIComponent(loc(anime.title, 'en'))}&limit=1`);
          if (sRes.ok) {
            const sj = await sRes.json();
            malId = sj?.data?.[0]?.mal_id || 0;
          }
        }
        if (!malId) {
          showToast(isAr ? 'تعذّر إيجاد رقم الأنمي في MyAnimeList' : 'Could not find MAL ID for this anime', 'danger');
          return;
        }
        const maxEp = Math.max(...targetList.map(e => Number(e.number) || 1));
        const maxPages = Math.min(3, Math.max(1, Math.ceil(maxEp / 100)));
        const titleMap = {};
        for (let p = 1; p <= maxPages; p++) {
          const eRes = await fetch(`https://api.jikan.moe/v4/anime/${malId}/episodes?page=${p}`);
          if (!eRes.ok) break;
          const ej = await eRes.json();
          const list = Array.isArray(ej && ej.data) ? ej.data : [];
          list.forEach(item => {
            if (item && item.mal_id && item.title) titleMap[Number(item.mal_id)] = String(item.title).trim();
          });
          if (!ej?.pagination?.has_next_page) break;
          if (p < maxPages) await new Promise(r => setTimeout(r, 380));
        }
        let filled = 0;
        targetList.forEach(ep => {
          const tVal = titleMap[Number(ep.number)];
          if (tVal && !ep.title) {
            ep.title = tVal;
            filled++;
          }
        });
        if (applyToExisting && filled > 0) {
          saveState();
          syncAnimeEpisodesCloud(animeId);
        }
        showToast(filled > 0
          ? (isAr ? `✨ تم جلب أسماء ${filled} حلقة تلقائياً من MAL` : `✨ Fetched ${filled} episode titles from MAL`)
          : (isAr ? 'لم تُضاف أسماء جديدة (إما أنها ممتلئة بالفعل أو غير متوفرة على MAL)' : 'No new titles found on MAL'));
      } catch {
        showToast(isAr ? 'تعذّر الاتصال بـ MyAnimeList مؤقتاً — حاول بعد قليل' : 'Failed to reach MAL API', 'danger');
      } finally {
        ownerBatchBusy = false;
        renderOwnerModal();
      }
    }

    function ownerCommitBatchEpisodes(skipAutoCloudSync = false) {
      ownerSyncBatchInputsFromDom();
      const isAr = state.lang === 'ar';
      const animeId = document.getElementById('oa-anime-sel')?.value || ownerSelectedAnimeId;
      if (!animeId || !ownerBatchQueue.length) return { ok: false };
      const defaultSrvName = (ownerBatchServerName || '').trim() || 'سيرفر 1';
      const qualLbl = ownerBatchQuality || '1080p';
      const mergeMode = ownerBatchMergeMode || 'merge';

      if (!state.animeEpisodes) state.animeEpisodes = {};
      if (!Array.isArray(state.animeEpisodes[animeId])) state.animeEpisodes[animeId] = [];
      const list = state.animeEpisodes[animeId];

      let added = 0, merged = 0, replaced = 0, skipped = 0, blocked = 0;
      const now = Date.now();
      const replacedInThisBatch = new Set();

      ownerBatchQueue.forEach((item, idx) => {
        const cleanUrl = sanitizeURL(item.url);
        const info = classifyVideoUrl(cleanUrl);
        if (!cleanUrl || info.kind === 'invalid' || info.kind === 'blocked_iframe') {
          blocked++;
          return;
        }
        const epNum = parseNonNegNum(item.number, idx + 1);
        const itemSrvName = (item.serverName || '').trim() || detectCleanServerName(cleanUrl, defaultSrvName);
        const existingIdx = list.findIndex(e => Number(e.number) === epNum);
        const newServer = { name: itemSrvName, qualities: [{ label: qualLbl, url: cleanUrl }] };

        if (existingIdx >= 0) {
          const existing = list[existingIdx];
          if (mergeMode === 'skip' && !replacedInThisBatch.has(epNum)) {
            skipped++;
            return;
          }
          if (mergeMode === 'replace' && !replacedInThisBatch.has(epNum)) {
            list[existingIdx] = {
              id: existing.id,
              number: epNum,
              title: item.title || existing.title || '',
              servers: [newServer],
              updatedAt: now
            };
            replacedInThisBatch.add(epNum);
            replaced++;
            return;
          }
          if (!Array.isArray(existing.servers)) existing.servers = [];
          const sameSrv = existing.servers.find(s => (s.name || '').trim().toLowerCase() === itemSrvName.toLowerCase());
          if (sameSrv) {
            if (!Array.isArray(sameSrv.qualities)) sameSrv.qualities = [];
            const alreadyUrl = sameSrv.qualities.some(q => q.url === cleanUrl);
            if (!alreadyUrl) {
              const sameQual = sameSrv.qualities.find(q => q.label === qualLbl);
              if (sameQual) sameQual.url = cleanUrl;
              else sameSrv.qualities.push({ label: qualLbl, url: cleanUrl });
            }
          } else {
            existing.servers.push(newServer);
          }
          if (item.title && !existing.title) existing.title = item.title;
          existing.updatedAt = now;
          merged++;
        } else {
          list.push({
            id: `ep_${animeId}_${epNum}_${now}_${idx}`,
            number: epNum,
            title: item.title || '',
            servers: [newServer],
            updatedAt: now
          });
          replacedInThisBatch.add(epNum);
          added++;
        }
      });

      if (added + merged + replaced === 0) {
        showToast(isAr
          ? (blocked > 0 ? `🛡️ تم رفض ${blocked} رابط غير صالح أو غير معتمد — لم يُحفظ أي شيء` : 'لم تُضف أي حلقات جديدة (تخطّي الحلقات الموجودة)')
          : 'No episodes were saved', 'danger');
        return { ok: false, added, merged, replaced, skipped, blocked };
      }

      list.sort((a, b) => Number(a.number) - Number(b.number));
      ownerBatchQueue = [];
      ownerBatchPreviewIdx = -1;
      killMediaContainer('ob-live-preview-stage');
      ownerBatchPasteInput = '';
      ownerBatchPasteStart = 1;
      ownerBatchArchiveInput = '';
      ownerBatchPatternInput = '';
      saveState();
      if (!skipAutoCloudSync) syncAnimeEpisodesCloud(animeId);
      renderOwnerModal();
      renderCurrentView();

      if (!skipAutoCloudSync) {
        const parts = [];
        if (added) parts.push(isAr ? `أُضيفت ${added}` : `Added ${added}`);
        if (merged) parts.push(isAr ? `دُمجت ${merged}` : `Merged ${merged}`);
        if (replaced) parts.push(isAr ? `استُبدلت ${replaced}` : `Replaced ${replaced}`);
        if (skipped) parts.push(isAr ? `تُخطّيت ${skipped}` : `Skipped ${skipped}`);
        if (blocked) parts.push(isAr ? `رُفضت ${blocked}` : `Blocked ${blocked}`);
        showToast(`☁️ ${parts.join(' • ')}`);
      }
      return { ok: true, animeId, added, merged, replaced, skipped, blocked };
    }

    function ownerRequestClearAllAnimeEps() {
      ownerBatchConfirmClearAll = !ownerBatchConfirmClearAll;
      renderOwnerModal();
    }

    function ownerConfirmClearAllAnimeEps(animeId) {
      ownerBatchConfirmClearAll = false;
      if (!state.animeEpisodes || !Array.isArray(state.animeEpisodes[animeId])) return;
      state.animeEpisodes[animeId] = [];
      saveState();
      syncAnimeEpisodesCloud(animeId);
      renderOwnerModal();
      renderCurrentView();
      showToast(state.lang === 'ar' ? 'تم حذف جميع حلقات هذا الأنمي' : 'Cleared all episodes for this anime');
    }

    async function renderOwnerModal() {
      const body = document.getElementById('owner-modal-body');
      if (!isCloudOwner()) {
        ownerUnlocked = false;
        body.innerHTML = `
          <div class="p-6 sm:p-8 max-w-md mx-auto text-center space-y-4">
            <div class="text-3xl">🔒</div>
            <h2 class="text-lg font-extrabold text-white">${t('ownerTitle')}</h2>
            <p class="text-xs text-zinc-400 leading-relaxed">${state.lang === 'ar' ? 'الوصول للوحة التحكم محصور بحساب المالك الموثّق عبر Firebase فقط.' : 'Owner CMS is restricted to the verified Firebase owner account only.'}</p>
            <button type="button" onclick="closeOwnerModal();openAccountModal();" class="w-full py-2.5 rounded-xl accent-bg text-white text-xs font-bold">${state.lang === 'ar' ? 'الذهاب لتسجيل الدخول' : 'Go to Sign In'}</button>
          </div>`;
        return;
      }
      if (!state.ownerPinHash) {
        body.innerHTML = `
          <div class="p-6 sm:p-8 max-w-md mx-auto text-center space-y-5">
            <h2 class="text-lg font-extrabold text-white">🔐 ${state.lang === 'ar' ? 'إعداد رمز PIN للوحة المالك' : 'Set Up Owner Panel PIN'}</h2>
            <p class="text-xs text-zinc-400 leading-relaxed">${state.lang === 'ar' ? 'لحماية لوحة المالك على هذا الجهاز كطبقة إضافية بجانب حساب Firebase الموثّق، أنشئ رمز PIN خاصاً بك (4 أرقام أو أكثر):' : 'Create a personal PIN (4+ chars) as an extra lock layer alongside your verified Firebase owner account:'}</p>
            <form onsubmit="setupOwnerPin(event)" class="space-y-3">
              <input id="owner-setup-pin-1" type="password" inputmode="numeric" minlength="4" maxlength="16" placeholder="${state.lang === 'ar' ? 'رمز PIN الجديد (4+ أرقام)' : 'New PIN (4+ digits)'}" class="w-full text-center tracking-[0.3em] font-latin text-base bg-[#0a0b0f] border border-white/15 rounded-xl px-4 py-3 text-white" required />
              <input id="owner-setup-pin-2" type="password" inputmode="numeric" minlength="4" maxlength="16" placeholder="${state.lang === 'ar' ? 'تأكيد رمز PIN' : 'Confirm PIN'}" class="w-full text-center tracking-[0.3em] font-latin text-base bg-[#0a0b0f] border border-white/15 rounded-xl px-4 py-3 text-white" required />
              <button type="submit" class="w-full py-2.5 rounded-xl accent-bg text-white text-sm font-bold">${state.lang === 'ar' ? 'حفظ الرمز وفتح اللوحة' : 'Save PIN & Open Panel'}</button>
            </form>
            <button type="button" aria-label="إغلاق / Close" onclick="closeOwnerModal()" class="text-xs text-zinc-400 hover:text-white">✕</button>
          </div>`;
        return;
      }
      if (isOwnerSessionExpired()) {
        ownerUnlocked = false;
        ownerLastActivityAt = 0;
      }
      if (!ownerUnlocked) {
        loadOwnerLock();
        const lockSec = ownerLockUntil > Date.now() ? Math.ceil((ownerLockUntil - Date.now()) / 1000) : 0;
        body.innerHTML = `
          <div class="p-6 sm:p-8 max-w-md mx-auto text-center space-y-5">
            <h2 class="text-lg font-extrabold text-white">${t('ownerTitle')}</h2>
            ${pendingBridgeImport ? `<div class="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 text-xs font-extrabold leading-relaxed">🚀 ${state.lang === 'ar' ? `وصلت ${pendingBridgeImport.episodes.length || pendingBridgeImport.expectedCount} حلقة من ${escapeHTML(pendingBridgeImport.sourceHost || 'أداة سايرو')} — أدخل رمز PIN لإكمال الترتيب والمزامنة!` : `Received ${pendingBridgeImport.episodes.length || pendingBridgeImport.expectedCount} episodes — enter PIN to review & sync!`}</div>` : ''}
            ${pendingMangaBridge ? `<div class="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-200 text-xs font-extrabold leading-relaxed">📚 ${state.lang === 'ar' ? `وصلت ${pendingMangaBridge.chapters.length || pendingMangaBridge.expectedCount} فصل مانجا من ${escapeHTML(pendingMangaBridge.sourceHost || 'أداة المانجا')} — أدخل رمز PIN للمراجعة والنشر!` : `Received ${pendingMangaBridge.chapters.length || pendingMangaBridge.expectedCount} manga chapters — enter PIN to review & publish!`}</div>` : ''}
            <p class="text-xs text-zinc-400">${state.lang === 'ar' ? 'أدخل رمز PIN الخاص بك للمتابعة' : 'Enter your personal Owner PIN'}</p>
            ${lockSec > 0 ? `<div class="p-3 rounded-xl bg-rose-500/15 text-rose-300 text-xs font-bold">Locked (${lockSec}s)</div>` : `
              <form onsubmit="verifyOwnerPin(event)" class="space-y-3">
                <input id="owner-pin-input" type="password" inputmode="numeric" placeholder="PIN..." class="w-full text-center tracking-[0.4em] font-latin text-lg bg-[#0a0b0f] border border-white/15 rounded-xl px-4 py-3 text-white" required />
                <button type="submit" class="w-full py-2.5 rounded-xl accent-bg text-white text-sm font-bold">${t('unlock')}</button>
              </form>`}
            <button type="button" aria-label="إغلاق / Close" onclick="closeOwnerModal()" class="text-xs text-zinc-400 hover:text-white">✕</button>
          </div>`;
        return;
      }

      const allCh = await idbGetAll('chapters');
      const allVisible = getAllManga();
      const allIncludingHidden = getAllManga({ includeHidden: true });
      const allIncludingDeleted = getAllManga({ includeHidden: true, includeDeleted: true });
      let tabHTML = '';

      if (ownerTab === 'works') {
        let list = allIncludingDeleted.filter(w => {
          if (ownerWorksFilter === 'visible') return !w.hidden && !w.isDeleted;
          if (ownerWorksFilter === 'hidden') return w.hidden && !w.isDeleted;
          if (ownerWorksFilter === 'deleted') return w.isDeleted;
          return !w.isDeleted;
        });
        if (ownerWorksQuery.trim()) list = list.filter(w => smartMatches(w, ownerWorksQuery));
        const editTarget = ownerEditingWorkId ? allIncludingHidden.find(w => w.id === ownerEditingWorkId) : null;

        tabHTML = `
          <div class="space-y-3">
            <div class="flex flex-col sm:flex-row gap-2">
              <input type="text" value="${escapeHTML(ownerWorksQuery)}" oninput="ownerSetWorksQuery(this.value)" placeholder="${state.lang === 'ar' ? 'ابحث لتعديل أو إخفاء أو حذف أي عمل...' : 'Search any work to edit, hide, or delete...'}" class="flex-1 bg-[#0a0b0f] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white" />
              <div class="flex gap-1.5 flex-wrap">
                ${[['all', state.lang === 'ar' ? 'الكل' : 'All'], ['visible', state.lang === 'ar' ? 'الظاهرة' : 'Visible'], ['hidden', state.lang === 'ar' ? 'المخفية' : 'Hidden'], ['deleted', `${state.lang === 'ar' ? 'المحذوفة' : 'Deleted'} (${(state.deletedWorkIds || []).length})`]].map(([k, lbl]) =>
                  `<button type="button" onclick="ownerSetWorksFilter('${k}')" class="px-2.5 py-1.5 rounded-lg text-[11px] font-bold border ${ownerWorksFilter === k ? 'accent-bg border-transparent text-white' : 'bg-[#0a0b0f] border-white/10 text-zinc-400'}">${lbl}</button>`
                ).join('')}
                <button type="button" onclick="setOwnerTab('bulk_import');ownerRunDuplicateScan()" class="px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 active:scale-95">🧹 ${state.lang === 'ar' ? 'فحص التكرار' : 'Duplicates'}</button>
                <button type="button" onclick="setOwnerTab('bulk_import');ownerRunTitleFixScan()" class="px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold bg-violet-500/15 hover:bg-violet-500/25 border border-violet-400/35 text-violet-200 active:scale-95">✨ ${state.lang === 'ar' ? 'تصحيح الأسماء' : 'Fix Titles'}</button>
                <button type="button" onclick="ownerToggleAllAnimeArabicSub()" class="px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold ${state.allAnimeArabicSubDefault ? 'bg-emerald-500 text-zinc-950 shadow' : 'bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200'} active:scale-95">🇸🇦 ${state.lang === 'ar' ? (state.allAnimeArabicSubDefault ? 'وسم كل الأنميات عربي: مفعّل ✓' : 'وسم جميع الأنميات بالعربي') : (state.allAnimeArabicSubDefault ? 'All Anime AR: ON ✓' : 'Tag All Anime AR')}</button>
              </div>
            </div>

            ${editTarget ? `
              <form data-work-id="${escapeHTML(editTarget.id)}" onsubmit="ownerSaveWorkEdit(event, this.dataset.workId)" class="p-4 rounded-2xl bg-[#0a0b0f] border border-amber-500/35 space-y-3">
                <div class="flex items-center justify-between">
                  <h4 class="text-xs sm:text-sm font-extrabold text-amber-300">✏️ ${state.lang === 'ar' ? 'تعديل:' : 'Editing:'} ${escapeHTML(loc(editTarget.title))}</h4>
                  <button type="button" data-arg="${escapeHTML(editTarget.id)}" onclick="ownerStartEditWork(this.dataset.arg)" class="text-xs text-zinc-400 hover:text-white">✕</button>
                </div>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input id="oe-title-ar" type="text" value="${escapeHTML(loc(editTarget.title, 'ar'))}" placeholder="العنوان بالعربي" required class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
                  <input id="oe-title-en" type="text" value="${escapeHTML(loc(editTarget.title, 'en'))}" placeholder="English Title" required class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
                  <input id="oe-author-ar" type="text" value="${escapeHTML(loc(editTarget.author, 'ar'))}" placeholder="المؤلف (عربي)" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
                  <input id="oe-author-en" type="text" value="${escapeHTML(loc(editTarget.author, 'en'))}" placeholder="Author (EN)" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
                  <div class="grid grid-cols-2 gap-2">
                    <select id="oe-status" class="bg-[#12141c] border border-white/10 rounded-xl px-2.5 py-2 text-xs font-bold text-white">
                      <option value="ongoing"${editTarget.status === 'ongoing' ? ' selected' : ''}>${t('ongoing')}</option>
                      <option value="completed"${editTarget.status === 'completed' ? ' selected' : ''}>${t('completedStatus')}</option>
                      <option value="hiatus"${editTarget.status === 'hiatus' ? ' selected' : ''}>${t('hiatus')}</option>
                    </select>
                    <select id="oe-format" class="bg-[#12141c] border border-white/10 rounded-xl px-2.5 py-2 text-xs font-bold text-white">
                      <option value="manga"${editTarget.format === 'manga' ? ' selected' : ''}>Manga</option>
                      <option value="manhwa"${editTarget.format === 'manhwa' ? ' selected' : ''}>Manhwa</option>
                      <option value="anime"${editTarget.format === 'anime' ? ' selected' : ''}>Anime</option>
                    </select>
                  </div>
                  <div class="grid grid-cols-2 gap-2">
                    <input id="oe-year" type="number" value="${escapeHTML(editTarget.year || 2024)}" placeholder="Year" class="bg-[#12141c] border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white font-latin" />
                    <input id="oe-score" type="number" step="0.01" value="${escapeHTML(editTarget.malScore || 8.5)}" placeholder="MAL Score" class="bg-[#12141c] border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white font-latin" />
                  </div>
                  <input id="oe-cover" type="url" value="${escapeHTML(editTarget.coverUrl || '')}" placeholder="Cover URL" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                  <input id="oe-banner" type="url" value="${escapeHTML(editTarget.bannerUrl || '')}" placeholder="Banner URL (optional)" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                  <textarea id="oe-syn-ar" rows="2" placeholder="القصة بالعربي" class="bg-[#12141c] border border-white/10 rounded-xl p-2.5 text-xs text-white">${escapeHTML(loc(editTarget.synopsis, 'ar'))}</textarea>
                  <textarea id="oe-syn-en" rows="2" placeholder="English Synopsis" class="bg-[#12141c] border border-white/10 rounded-xl p-2.5 text-xs text-white">${escapeHTML(loc(editTarget.synopsis, 'en'))}</textarea>
                  <select id="oe-prev-season" class="bg-[#12141c] border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white">
                    <option value="">${state.lang === 'ar' ? 'الجزء السابق: لا يوجد' : 'Prev Season: None'}</option>
                    ${allIncludingHidden.filter(x => x.id !== editTarget.id).map(x => `<option value="${escapeHTML(x.id)}"${editTarget.prevSeasonId === x.id ? ' selected' : ''}>← ${escapeHTML(loc(x.title))}</option>`).join('')}
                  </select>
                  <select id="oe-next-season" class="bg-[#12141c] border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white">
                    <option value="">${state.lang === 'ar' ? 'الجزء التالي: لا يوجد' : 'Next Season: None'}</option>
                    ${allIncludingHidden.filter(x => x.id !== editTarget.id).map(x => `<option value="${escapeHTML(x.id)}"${editTarget.nextSeasonId === x.id ? ' selected' : ''}>→ ${escapeHTML(loc(x.title))}</option>`).join('')}
                  </select>
                  <input id="oe-season-lbl" type="text" value="${escapeHTML(loc(editTarget.seasonLabel))}" placeholder="${state.lang === 'ar' ? 'تسمية الموسم (مثال: الموسم 2)' : 'Season Label (e.g. Season 2)'}" class="sm:col-span-2 bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
                </div>
                <div id="owner-edit-genres" class="flex flex-wrap gap-1.5 pt-1">
                  ${GENRES.map(g => `<label class="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#12141c] border border-white/10 text-[11px] text-zinc-300 cursor-pointer"><input type="checkbox" value="${g.key}" ${(editTarget.genres || []).includes(g.key) ? 'checked' : ''} class="accent-rose-600" /><span>${escapeHTML(g[state.lang])}</span></label>`).join('')}
                </div>
                <button type="submit" class="w-full py-2.5 rounded-xl accent-bg text-white text-xs font-bold">${state.lang === 'ar' ? 'حفظ كافة التعديلات' : 'Save All Changes'}</button>
              </form>` : ''}

            ${list.length > 60 ? `<p class="text-[11px] text-zinc-400">${state.lang === 'ar' ? `عرض أحدث 60 عملاً من أصل ${list.length} — استخدم مربع البحث بالأعلى للوصول الفوري لأي عمل.` : `Showing first 60 of ${list.length} works — use search above to filter instantly.`}</p>` : ''}
            <div class="space-y-2 max-h-[46vh] overflow-y-auto pe-1">
              ${list.slice(0, 60).map(w => `
                <div class="p-2.5 rounded-xl bg-[#0a0b0f] border ${w.hidden ? 'border-amber-500/30 opacity-75' : 'border-white/[0.07]'} flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2.5 min-w-0 flex-1">
                    <div class="w-9 h-12 rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(w)}</div>
                    <div class="min-w-0">
                      <div class="flex items-center gap-1.5">
                        <h4 class="text-xs font-bold text-white truncate">${escapeHTML(loc(w.title))}</h4>
                        ${w.hidden ? `<span class="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">${t('hiddenBadge')}</span>` : ''}
                      </div>
                      <p class="text-[10px] text-zinc-500 truncate font-latin">${escapeHTML(loc(w.title, 'en'))} • ${w.year}</p>
                    </div>
                  </div>
                  ${w.isDeleted ? `
                    <button type="button" data-arg="${escapeHTML(w.id)}" onclick="ownerRestoreWork(this.dataset.arg)" class="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 text-xs font-bold">${t('restoreDeleted')}</button>
                  ` : `
                    <div class="flex flex-wrap items-center gap-1.5">
                      <select data-work-id="${escapeHTML(w.id)}" onchange="ownerQuickChangeStatus(this.dataset.workId, this.value)" class="bg-[#12141c] border border-white/10 rounded-lg px-2 py-1 text-[11px] font-bold ${statusColorClass(w.status)}">
                        <option value="ongoing"${w.status === 'ongoing' ? ' selected' : ''}>${t('ongoing')}</option>
                        <option value="completed"${w.status === 'completed' ? ' selected' : ''}>${t('completedStatus')}</option>
                        <option value="hiatus"${w.status === 'hiatus' ? ' selected' : ''}>${t('hiatus')}</option>
                      </select>
                      <button type="button" data-arg="${escapeHTML(w.id)}" onclick="ownerStartEditWork(this.dataset.arg)" class="px-2.5 py-1 rounded-lg bg-[#181b25] hover:bg-white/15 text-xs font-bold text-zinc-200">${t('editWork')}</button>
                      <button type="button" data-arg="${escapeHTML(w.id)}" onclick="ownerToggleHideWork(this.dataset.arg)" class="px-2.5 py-1 rounded-lg bg-[#181b25] hover:bg-white/15 text-xs font-bold ${w.hidden ? 'text-emerald-300' : 'text-amber-300'}">${w.hidden ? t('showWork') : t('hideWork')}</button>
                      <button type="button" data-arg="${escapeHTML(w.id)}" onclick="ownerDeleteWork(this.dataset.arg)" class="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-xs font-bold text-rose-300">🗑</button>
                    </div>`}
                </div>`).join('')}
            </div>
          </div>`;
      } else if (ownerTab === 'shelves') {
        const heroIds = (state.heroConfig && state.heroConfig.workIds) || [];
        tabHTML = `
          <div class="space-y-4 max-h-[58vh] overflow-y-auto pe-1">
            <div class="p-4 rounded-xl bg-[#0a0b0f] border border-white/[0.08] space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h4 class="text-xs sm:text-sm font-extrabold text-amber-300">🎬 ${state.lang === 'ar' ? 'البطاقة الترويجية الرئيسية (Hero)' : 'Hero Featured Carousel'}</h4>
                <div class="flex items-center gap-2">
                  <button type="button" onclick="ownerToggleHeroVisible()" class="px-3 py-1 rounded-lg text-xs font-bold ${(state.heroConfig?.visible !== false) ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-400'}">${(state.heroConfig?.visible !== false) ? (state.lang === 'ar' ? 'ظاهرة ✓' : 'Visible ✓') : (state.lang === 'ar' ? 'مخفية' : 'Hidden')}</button>
                  <button type="button" onclick="ownerToggleSmartBecause()" class="px-3 py-1 rounded-lg text-xs font-bold ${(state.showSmartBecauseShelf !== false) ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-400'}">${state.lang === 'ar' ? 'صف إذا أعجبك:' : 'Because You Liked:'} ${(state.showSmartBecauseShelf !== false) ? '✓' : '✕'}</button>
                </div>
              </div>
              <div class="flex gap-2">
                <select id="owner-hero-add-sel" class="flex-1 bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-white">
                  ${allVisible.map(m => `<option value="${escapeHTML(m.id)}">${escapeHTML(loc(m.title))}</option>`).join('')}
                </select>
                <button type="button" onclick="ownerAddHeroWork()" class="px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-bold">+ ${state.lang === 'ar' ? 'إضافة للبطاقة' : 'Add to Hero'}</button>
              </div>
              <div class="flex flex-wrap gap-1.5">
                ${heroIds.map(id => {
                  const m = allVisible.find(x => x.id === id);
                  if (!m) return '';
                  return `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#181b25] border border-white/10 text-xs font-bold text-white">${escapeHTML(loc(m.title))}<button type="button" data-arg="${escapeHTML(id)}" onclick="ownerRemoveHeroWork(this.dataset.arg)" class="text-rose-400 hover:text-rose-300">✕</button></span>`;
                }).join('')}
              </div>
            </div>

            <!-- Shelf Target Switcher (Home Page vs Anime Tab) -->
            <div class="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#0a0b0f] border border-white/[0.08]">
              <div class="inline-flex items-center p-1 rounded-xl bg-[#12141c] border border-white/10 gap-1">
                <button type="button" onclick="ownerSetShelvesTargetFilter('home')" class="px-3 py-1.5 rounded-lg text-xs font-extrabold ${ownerShelvesTargetFilter === 'home' ? 'accent-bg text-white' : 'text-zinc-400 hover:text-white'}">🏠 ${state.lang === 'ar' ? 'صفوف الرئيسية' : 'Home Shelves'} (${(state.homeShelves || []).filter(s => (s.target || 'home') === 'home').length})</button>
                <button type="button" onclick="ownerSetShelvesTargetFilter('anime')" class="px-3 py-1.5 rounded-lg text-xs font-extrabold ${ownerShelvesTargetFilter === 'anime' ? 'accent-bg text-white' : 'text-zinc-400 hover:text-white'}">🎬 ${state.lang === 'ar' ? 'صفوف خانة الأنمي' : 'Anime Tab Shelves'} (${(state.homeShelves || []).filter(s => s.target === 'anime').length})</button>
              </div>
            </div>

            <div class="p-4 rounded-xl bg-[#0a0b0f] border border-white/[0.08] space-y-2.5">
              <h4 class="text-xs font-extrabold text-white">+ ${t('addShelf')}</h4>
              <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input id="os-new-ar" type="text" placeholder="${state.lang === 'ar' ? 'اسم الصف بالعربي (مثال: اختياراتي)' : 'Shelf Title (AR)'}" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
                <input id="os-new-en" type="text" placeholder="Shelf Title (EN)" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
                <select id="os-new-target" class="bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-xs font-bold text-amber-300">
                  <option value="home"${ownerShelvesTargetFilter === 'home' ? ' selected' : ''}>🏠 ${state.lang === 'ar' ? 'الصفحة الرئيسية' : 'Home Page'}</option>
                  <option value="anime"${ownerShelvesTargetFilter === 'anime' ? ' selected' : ''}>🎬 ${state.lang === 'ar' ? 'خانة الأنمي' : 'Anime Tab'}</option>
                </select>
                <button type="button" onclick="ownerCreateCustomShelf()" class="py-2 rounded-xl accent-bg text-white text-xs font-bold">${t('create')}</button>
              </div>
            </div>

            <div class="space-y-2.5">
              ${(state.homeShelves || []).filter(sh => (sh.target || 'home') === ownerShelvesTargetFilter).map((sh, idx, arrFiltered) => {
                const pool = sh.target === 'anime' ? allVisible.filter(m => m.format === 'anime') : allVisible;
                const resolved = resolveShelfWorks(sh, pool);
                const isEditing = ownerEditingShelfId === sh.id;
                return `
                  <div class="p-3.5 rounded-xl bg-[#0a0b0f] border ${sh.visible === false ? 'border-white/5 opacity-60' : 'border-white/[0.09]'} space-y-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${sh.target === 'anime' ? 'bg-violet-500/20 text-violet-300' : 'bg-white/[0.06] text-zinc-300'}">${sh.target === 'anime' ? (state.lang === 'ar' ? '🎬 الأنمي' : '🎬 Anime') : (state.lang === 'ar' ? '🏠 الرئيسية' : '🏠 Home')}</span>
                        <h4 class="text-xs sm:text-sm font-extrabold text-white truncate">${escapeHTML(loc(sh.title))} <span class="text-[10px] text-zinc-500 font-latin">(${resolved.length})</span></h4>
                      </div>
                      <div class="flex items-center gap-1">
                        <button type="button" data-shelf-id="${escapeHTML(sh.id)}" onclick="ownerMoveShelf(this.dataset.shelfId, -1)" ${idx === 0 ? 'disabled' : ''} class="px-2 py-1 rounded bg-[#181b25] text-xs text-zinc-300 disabled:opacity-30">↑</button>
                        <button type="button" data-shelf-id="${escapeHTML(sh.id)}" onclick="ownerMoveShelf(this.dataset.shelfId, 1)" ${idx === arrFiltered.length - 1 ? 'disabled' : ''} class="px-2 py-1 rounded bg-[#181b25] text-xs text-zinc-300 disabled:opacity-30">↓</button>
                        <button type="button" data-arg="${escapeHTML(sh.id)}" onclick="ownerToggleShelfVisible(this.dataset.arg)" class="px-2.5 py-1 rounded text-[11px] font-bold ${sh.visible === false ? 'bg-zinc-800 text-zinc-400' : 'bg-emerald-500/20 text-emerald-300'}">${sh.visible === false ? t('showWork') : t('hideWork')}</button>
                        <button type="button" data-arg="${escapeHTML(sh.id)}" onclick="ownerSelectShelfToEdit(this.dataset.arg)" class="px-2.5 py-1 rounded bg-[#181b25] text-[11px] font-bold text-amber-300">${state.lang === 'ar' ? 'الأعمال / الاسم' : 'Edit Items'}</button>
                        ${sh.type === 'custom' ? `<button type="button" data-arg="${escapeHTML(sh.id)}" onclick="ownerDeleteShelf(this.dataset.arg)" class="px-2 py-1 rounded bg-rose-500/15 text-xs text-rose-300">🗑</button>` : ''}
                      </div>
                    </div>
                    ${isEditing ? `
                      <div class="pt-2 border-t border-white/[0.08] space-y-3">
                        <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input id="os-title-ar-${escapeHTML(sh.id)}" type="text" value="${escapeHTML(sh.title?.ar || '')}" class="bg-[#12141c] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white" />
                          <input id="os-title-en-${escapeHTML(sh.id)}" type="text" value="${escapeHTML(sh.title?.en || '')}" class="bg-[#12141c] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white" />
                          <button type="button" data-arg="${escapeHTML(sh.id)}" onclick="ownerRenameShelf(this.dataset.arg)" class="py-1.5 rounded-lg bg-[#181b25] hover:bg-white/15 text-xs font-bold text-white">${state.lang === 'ar' ? 'حفظ الاسم' : 'Save Name'}</button>
                        </div>
                        <div class="flex gap-2">
                          <select id="os-add-work-${escapeHTML(sh.id)}" class="flex-1 bg-[#12141c] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white">
                            ${pool.map(m => `<option value="${escapeHTML(m.id)}">${escapeHTML(loc(m.title))}</option>`).join('')}
                          </select>
                          <button type="button" data-arg="${escapeHTML(sh.id)}" onclick="ownerAddWorkToShelf(this.dataset.arg)" class="px-3 py-1.5 rounded-lg accent-bg text-white text-xs font-bold">+ ${state.lang === 'ar' ? 'إضافة للصف' : 'Add Work'}</button>
                        </div>
                        <div class="flex flex-wrap gap-1.5">
                          ${resolved.map(m => `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#181b25] border border-white/10 text-[11px] font-semibold text-zinc-200">${escapeHTML(loc(m.title))}<button type="button" data-shelf-id="${escapeHTML(sh.id)}" data-work-id="${escapeHTML(m.id)}" onclick="ownerRemoveWorkFromShelf(this.dataset.shelfId, this.dataset.workId)" class="text-rose-400 font-bold">✕</button></span>`).join('') || `<span class="text-xs text-zinc-500">—</span>`}
                        </div>
                      </div>` : ''}
                  </div>`;
              }).join('')}
            </div>
          </div>`;
      } else if (ownerTab === 'recs') {
        tabHTML = `
          <div class="space-y-4 max-h-[58vh] overflow-y-auto pe-1">
            <div class="p-3.5 rounded-xl bg-[#0a0b0f] border border-white/[0.08] flex items-center justify-between">
              <div>
                <h4 class="text-xs sm:text-sm font-extrabold text-white">${state.lang === 'ar' ? 'إظهار قسم الترشيحات في الموقع' : 'Show Recommendations Section'}</h4>
                <p class="text-[11px] text-zinc-400">${state.lang === 'ar' ? 'يتحكم بظهور شريط الترشيحات في الصفحة الرئيسية وصفحات الأعمال' : 'Controls visibility on Home & Work Detail pages'}</p>
              </div>
              <button type="button" onclick="ownerToggleRecsSection()" class="px-4 py-2 rounded-xl text-xs font-bold ${state.showCommunityRecs !== false ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-400'}">${state.showCommunityRecs !== false ? (state.lang === 'ar' ? 'ظاهر ✓' : 'Visible ✓') : (state.lang === 'ar' ? 'مخفي' : 'Hidden')}</button>
            </div>

            <div class="p-4 rounded-xl bg-[#0a0b0f] border border-white/[0.08] space-y-2.5">
              <h4 class="text-xs font-extrabold text-amber-300">👑 ${state.lang === 'ar' ? 'إضافة ترشيح رسمي مثبّت من المالك' : 'Add Pinned Owner Recommendation'}</h4>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select id="orec-src" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white">
                  <option value="">${state.lang === 'ar' ? 'إذا أعجبك...' : 'If you liked...'}</option>
                  ${allVisible.map(m => `<option value="${escapeHTML(m.id)}">${escapeHTML(loc(m.title))}</option>`).join('')}
                </select>
                <select id="orec-tgt" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white">
                  <option value="">${state.lang === 'ar' ? 'رشّح لهم...' : 'Recommend...'}</option>
                  ${allVisible.map(m => `<option value="${escapeHTML(m.id)}">${escapeHTML(loc(m.title))}</option>`).join('')}
                </select>
              </div>
              <div class="flex gap-2">
                <input id="orec-reason" type="text" placeholder="${escapeHTML(t('recReasonPh'))}" class="flex-1 bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
                <button type="button" onclick="ownerAddOfficialRec()" class="px-4 py-2 rounded-xl accent-bg text-white text-xs font-bold shrink-0">${t('submitRec')}</button>
              </div>
            </div>

            <div class="space-y-2">
              ${(state.recommendations || []).map(r => {
                const sM = allIncludingHidden.find(x => x.id === r.sourceId);
                const tM = allIncludingHidden.find(x => x.id === r.targetId);
                return `
                  <div class="p-3 rounded-xl bg-[#0a0b0f] border ${r.hidden ? 'border-amber-500/30 opacity-60' : 'border-white/[0.07]'} flex flex-wrap items-center justify-between gap-2">
                    <div class="min-w-0 flex-1">
                      <p class="text-xs font-bold text-white truncate">${sM ? escapeHTML(loc(sM.title)) : r.sourceId} → ${tM ? escapeHTML(loc(tM.title)) : r.targetId}</p>
                      <p class="text-[11px] text-zinc-400 truncate">"${escapeHTML(r.reason)}" — ${escapeHTML(r.author)} (▲ ${r.votes || 0})</p>
                    </div>
                    <div class="flex items-center gap-1.5">
                      <button type="button" data-arg="${escapeHTML(r.id)}" onclick="ownerToggleRecPinned(this.dataset.arg)" class="px-2.5 py-1 rounded-lg text-[11px] font-bold ${r.pinned ? 'bg-amber-500/20 text-amber-300' : 'bg-[#181b25] text-zinc-400'}">★</button>
                      <button type="button" data-arg="${escapeHTML(r.id)}" onclick="ownerToggleRecHidden(this.dataset.arg)" class="px-2.5 py-1 rounded-lg bg-[#181b25] text-[11px] font-bold ${r.hidden ? 'text-emerald-300' : 'text-amber-300'}">${r.hidden ? t('showWork') : t('hideWork')}</button>
                      <button type="button" data-arg="${escapeHTML(r.id)}" onclick="ownerDeleteRec(this.dataset.arg)" class="px-2 py-1 rounded-lg bg-rose-500/15 text-xs text-rose-300">🗑</button>
                    </div>
                  </div>`;
              }).join('')}
            </div>
          </div>`;
      } else if (ownerTab === 'bulk_import') {
        const isAr = state.lang === 'ar';
        const usedBytes = estimateCatalogCloudBytes();
        const usedKB = Math.round(usedBytes / 1024);
        const capKB = Math.round(CLOUD_CATALOG_SAFE_LIMIT / 1024);
        const capPct = Math.min(100, Math.round((usedBytes / CLOUD_CATALOG_SAFE_LIMIT) * 100));
        const estRemainingWorks = Math.max(0, Math.floor((CLOUD_CATALOG_SAFE_LIMIT - usedBytes) / 850));
        const selectedCnt = bulkImpPreviewQueue.filter(x => x && x.selected).length;

        tabHTML = `
          <div class="space-y-4">
            <!-- Header + Live Cloud Capacity Bar -->
            <div class="p-4 rounded-2xl bg-[#0a0b0f] border border-amber-500/25 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 class="text-sm sm:text-base font-extrabold text-white">⚡ ${isAr ? 'الاستيراد الذكي للأعمال (AniList + ترجمة عربية + بحث ذكي)' : 'Smart Bulk Catalog Importer'}</h3>
                  <p class="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">${isAr
                    ? 'يسحب أعمالاً غير موجودة مسبقاً في سايرو بحالتها الحقيقية (مستمر/مكتمل/متوقف) مع ترجمة الاسم والوصف للعربية وتوليد كلمات البحث بالعربي والإنجليزي والياباني الرومانجي والمعرّب تلقائياً.'
                    : 'Fetches brand-new titles from AniList with exact status, Arabic & English titles/synopses, and smart multilingual search aliases.'}</p>
                </div>
                ${bulkImpLastBatchIds.length ? `<button type="button" ${bulkImpBusy ? 'disabled' : ''} onclick="undoLastBulkImportBatch()" class="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-extrabold active:scale-95 shrink-0">↩ ${isAr ? `تراجع عن آخر دفعة (${bulkImpLastBatchIds.length})` : `Undo Last (${bulkImpLastBatchIds.length})`}</button>` : ''}
              </div>

              <!-- Cloud Capacity Meter (Auto-Sharded Unlimited Mode!) + Smart Maintenance Tools -->
              <div class="p-3 rounded-xl bg-[#12141c] border border-white/[0.08] space-y-2.5">
                ${isCatalogShardingAvailable() ? (() => {
                  const maxWorksCap = CATALOG_SHARD_SIZE * CATALOG_MAX_SHARDS;
                  const curWorksCnt = customWorks.length;
                  const estShards = Math.max(1, Math.ceil(curWorksCnt / CATALOG_SHARD_SIZE));
                  const pctSharded = Math.min(100, Math.round((curWorksCnt / maxWorksCap) * 100));
                  return `
                  <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span class="font-bold text-zinc-300">☁️ ${isAr ? 'نظام التقسيم السحابي الذكي (Sharded Catalog):' : 'Smart Sharded Cloud Capacity:'}</span>
                    <span class="font-extrabold text-emerald-400">${isAr ? `سعة مفتوحة • ${curWorksCnt} / ${maxWorksCap.toLocaleString()} عمل (${estShards} شرائح)` : `${curWorksCnt} / ${maxWorksCap.toLocaleString()} works (${estShards} shards)`}</span>
                  </div>
                  <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div class="h-full rounded-full transition-all bg-emerald-400" style="width:${Math.max(4, pctSharded)}%"></div>
                  </div>
                  <p class="text-[10px] text-zinc-400 leading-relaxed">${isAr ? 'يقسّم سايرو الأعمال تلقائياً على عدة مستندات سحابية (works_0, works_1...) لتجاوز حد 1 MB في Firestore واستيعاب آلاف الأنميات والمانجا بدون حدود ضيقة.' : 'SAYRØ automatically shards works across multiple cloud docs to bypass Firestore’s 1 MB single-doc limit.'}</p>`;
                })() : `
                  <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span class="font-bold text-zinc-300">☁️ ${isAr ? 'سعة المستند الواحد (Firestore):' : 'Single-Doc Cloud Capacity:'}</span>
                    <span class="font-latin font-extrabold ${capPct > 85 ? 'text-rose-400' : (capPct > 65 ? 'text-amber-300' : 'text-emerald-400')}">${usedKB} KB / ${capKB} KB (${isAr ? `يتسع لحوالي ~${estRemainingWorks} عمل` : `~${estRemainingWorks} works left`})</span>
                  </div>
                  <div class="h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div class="h-full rounded-full transition-all ${capPct > 85 ? 'bg-rose-500' : (capPct > 65 ? 'bg-amber-400' : 'bg-emerald-400')}" style="width:${capPct}%"></div>
                  </div>
                  <p class="text-[10px] text-amber-300 leading-relaxed">${isAr ? '💡 لتفعيل السعة المفتوحة (5,000+ عمل): تأكد أن قاعدة catalog في Firebase Rules هي match /catalog/{docId} بدل match /catalog/main.' : '💡 For 5,000+ works capacity, update Firestore Rules to match /catalog/{docId}.'}</p>`}

                <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
                  <button type="button" onclick="ownerRunDuplicateScan()" class="px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 text-[11px] font-extrabold active:scale-95">🧹 ${isAr ? 'فحص وتنظيف التكرار الذكي' : 'Smart Duplicate Scan'}</button>
                  <button type="button" ${ownerTitleFixBusy ? 'disabled' : ''} onclick="ownerRunTitleFixScan()" class="px-3 py-1.5 rounded-lg bg-violet-500/15 hover:bg-violet-500/25 disabled:opacity-50 border border-violet-400/35 text-violet-200 text-[11px] font-extrabold active:scale-95">✨ ${ownerTitleFixBusy ? (isAr ? '⏳ جاري فحص وترجمة الأسماء...' : '⏳ Auditing...') : (isAr ? 'تصحيح أسماء الأعمال الذكي (مطور)' : 'Smart Title Auditor (Pro)')}</button>
                </div>
                ${ownerTitleFixBusy ? `
                  <div class="p-3 rounded-xl bg-violet-500/10 border border-violet-400/35 space-y-1.5 animate-modal-in">
                    <div class="flex items-center justify-between gap-2 text-[11px]">
                      <span id="title-fix-progress-txt" class="font-bold text-violet-200 truncate">${escapeHTML(ownerTitleFixText)}</span>
                      <span id="title-fix-progress-pct" class="font-latin font-black text-violet-300 shrink-0">${ownerTitleFixPct}%</span>
                    </div>
                    <div class="h-2 rounded-full bg-black/50 overflow-hidden">
                      <div id="title-fix-progress-fill" class="h-full bg-violet-500 rounded-full transition-all duration-200" style="width:${ownerTitleFixPct}%"></div>
                    </div>
                  </div>` : ''}

                ${Array.isArray(ownerDupScanResults) ? `
                  <div class="p-3 rounded-xl bg-[#0a0b0f] border ${ownerDupScanResults.length ? 'border-amber-500/35' : 'border-emerald-500/30'} space-y-2.5 animate-modal-in">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="text-xs font-extrabold ${ownerDupScanResults.length ? 'text-amber-300' : 'text-emerald-300'}">${ownerDupScanResults.length
                        ? (isAr ? `🔍 تم العثور على ${ownerDupScanResults.reduce((s, g) => s + g.drops.length, 0)} نسخة مكررة مؤكدة (المواسم والأجزاء محمية 100%)` : `🔍 Found ${ownerDupScanResults.reduce((s, g) => s + g.drops.length, 0)} confirmed duplicate(s)`)
                        : (isAr ? '✅ لا توجد أي أعمال مكررة في سايرو — كل عمل فريد!' : '✅ Zero duplicates found!')}</span>
                      <div class="flex items-center gap-1.5">
                        ${ownerDupScanResults.length ? `<button type="button" onclick="ownerCleanAllDetectedDuplicates()" class="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-extrabold active:scale-95">🧹 ${isAr ? 'دمج وحذف المكررات بأمان' : 'Merge & Clean Safely'}</button>` : ''}
                        <button type="button" onclick="ownerDismissDuplicateScan()" class="px-2 py-1 rounded-lg bg-white/10 text-zinc-300 text-[11px] font-bold">✕</button>
                      </div>
                    </div>
                    ${ownerDupScanResults.length ? `
                      <div class="space-y-1.5 max-h-48 overflow-y-auto pe-1 text-[11px]">
                        ${ownerDupScanResults.map(g => g.drops.map(d => `
                          <div class="p-2 rounded-lg bg-[#12141c] border border-white/[0.07] flex flex-col gap-0.5">
                            <div class="flex items-center justify-between gap-2">
                              <span class="text-emerald-300 font-bold truncate">✓ ${isAr ? 'الإبقاء على:' : 'Keep:'} ${escapeHTML(loc(g.keep.title))} (${g.keep.year})</span>
                              <span class="text-[10px] text-amber-300 font-bold shrink-0">${escapeHTML(isAr ? d.reasonAr : d.reasonEn)}</span>
                            </div>
                            <span class="text-rose-300/90 truncate">✕ ${isAr ? 'حذف النسخة المكررة:' : 'Remove duplicate:'} ${escapeHTML(loc(d.work.title))} <span class="font-latin text-[10px] opacity-75">(${escapeHTML(d.work.id)})</span></span>
                          </div>`).join('')).join('')}
                      </div>` : ''}
                  </div>` : ''}

                ${Array.isArray(ownerTitleFixResults) ? (() => {
                  const selFixCnt = ownerTitleFixResults.filter(x => x && x.selected).length;
                  return `
                  <div class="p-3 rounded-xl bg-[#0a0b0f] border ${ownerTitleFixResults.length ? 'border-violet-500/40' : 'border-emerald-500/30'} space-y-2.5 animate-modal-in">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="text-xs font-extrabold ${ownerTitleFixResults.length ? 'text-violet-300' : 'text-emerald-300'}">${ownerTitleFixResults.length
                        ? (isAr ? `✨ تم رصد ${ownerTitleFixResults.length} اسماً للتصحيح (محدد: ${selFixCnt}) — يمكنك تعديل أي اسم مباشرة:` : `✨ Found ${ownerTitleFixResults.length} titles to improve (${selFixCnt} selected):`)
                        : (isAr ? '✅ جميع أسماء الأعمال الحالية نظيفة ومنطقية 100%!' : '✅ All existing titles look clean!')}</span>
                      <div class="flex flex-wrap items-center gap-1.5">
                        ${ownerTitleFixResults.length ? `
                          <button type="button" onclick="ownerToggleAllTitleFix(${selFixCnt < ownerTitleFixResults.length ? 'true' : 'false'})" class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 text-[10.5px] font-bold">${selFixCnt < ownerTitleFixResults.length ? (isAr ? 'تحديد الكل' : 'Select All') : (isAr ? 'إلغاء الكل' : 'Deselect')}</button>
                          <button type="button" ${ownerTitleFixBusy ? 'disabled' : ''} onclick="ownerApplyTitleFixes()" class="px-3 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-[11px] font-extrabold active:scale-95">☁️ ${isAr ? `تطبيق وحفظ (${selFixCnt})` : `Apply (${selFixCnt})`}</button>` : ''}
                        <button type="button" onclick="ownerDismissTitleFixScan()" class="px-2 py-1 rounded-lg bg-white/10 text-zinc-300 text-[11px] font-bold">✕</button>
                      </div>
                    </div>
                    ${ownerTitleFixResults.length ? `
                      <div class="space-y-2 max-h-64 overflow-y-auto pe-1 text-[11px]">
                        ${ownerTitleFixResults.map((item, idx) => `
                          <div class="p-2.5 rounded-lg bg-[#12141c] border ${item.selected ? 'border-violet-500/35' : 'border-white/[0.06] opacity-50'} space-y-1.5">
                            <div class="flex items-center justify-between gap-2">
                              <label class="flex items-center gap-2 min-w-0 cursor-pointer">
                                <input type="checkbox" ${item.selected ? 'checked' : ''} onchange="ownerToggleTitleFixItem(${idx})" class="accent-violet-500 w-3.5 h-3.5 shrink-0" />
                                <span class="text-zinc-400 font-latin truncate">${escapeHTML(item.en)}</span>
                              </label>
                              <span class="text-[10px] text-violet-300 font-bold shrink-0">${escapeHTML(isAr ? item.reasonAr : item.reasonEn)}</span>
                            </div>
                            <div class="flex flex-col sm:flex-row sm:items-center gap-1.5">
                              <span class="text-rose-300/85 line-through truncate sm:max-w-[42%]">${escapeHTML(item.oldAr)}</span>
                              <span class="hidden sm:inline text-zinc-500">←</span>
                              <input type="text" value="${escapeHTML(item.newAr)}" oninput="ownerEditTitleFixValue(${idx}, this.value)" class="flex-1 bg-[#0a0b0f] border border-violet-400/35 rounded-lg px-2.5 py-1 text-xs font-bold text-emerald-300 focus:outline-none focus:border-violet-400" />
                            </div>
                          </div>`).join('')}
                      </div>` : ''}
                  </div>`;
                })() : ''}
              </div>

              <!-- Smart Bulk Import 3-Mode Switcher: Anime / Dedicated Manga & Manhwa / Missing Seasons -->
              <div class="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#12141c] border border-white/10">
                <button type="button" ${bulkImpBusy ? 'disabled' : ''} onclick="setBulkImpOption('mode', 'discover')" class="py-2 px-2 rounded-lg text-[11px] sm:text-xs font-extrabold transition ${bulkImpMode === 'discover' ? 'accent-bg text-white shadow' : 'text-zinc-400 hover:text-white'}">🎬 ${isAr ? 'استيراد أنمي' : 'Import Anime'}</button>
                <button type="button" ${bulkImpBusy ? 'disabled' : ''} onclick="setBulkImpOption('mode', 'manga_hub')" class="py-2 px-2 rounded-lg text-[11px] sm:text-xs font-extrabold transition ${bulkImpMode === 'manga_hub' ? 'bg-emerald-600 text-white shadow' : 'text-emerald-300 hover:text-white'}">📚 ${isAr ? 'استيراد مانجا ومانهوا' : 'Import Manga'}</button>
                <button type="button" ${bulkImpBusy ? 'disabled' : ''} onclick="setBulkImpOption('mode', 'seasons')" class="py-2 px-2 rounded-lg text-[11px] sm:text-xs font-extrabold transition ${bulkImpMode === 'seasons' ? 'bg-violet-600 text-white shadow' : 'text-violet-300 hover:text-white'}">🎞️ ${isAr ? 'سحب المواسم' : 'Missing Seasons'}</button>
              </div>

              ${bulkImpMode === 'seasons' ? (() => {
                const existingAnimeForSeasons = allIncludingHidden.filter(w => w.format === 'anime' && Number(w.anilistId || 0) > 0);
                if (!bulkSeasonsSingleId && existingAnimeForSeasons.length) bulkSeasonsSingleId = existingAnimeForSeasons[0].id;
                return `
                <div class="space-y-3 p-3.5 rounded-xl bg-violet-500/[0.08] border border-violet-500/30">
                  <div class="space-y-1">
                    <h4 class="text-xs sm:text-sm font-extrabold text-violet-200">🎞️ ${isAr ? 'سحب الأجزاء والمواسم الناقصة لأعمال سايرو تلقائياً' : 'Auto-Scan Missing Seasons & Sequels'}</h4>
                    <p class="text-[11px] text-zinc-300 leading-relaxed">${isAr
                      ? `يفحص الأنميات الموجودة حالياً في سايرو (${existingAnimeForSeasons.length} أنمي) عبر AniList، ويكتشف كل المواسم التالية والسابقة والأجزاء غير المضافة، ثم يربطها تلقائياً في شريط «أجزاء ومواسم السلسلة» وتشتغل حلقاتها فوراً عبر AniSrc!`
                      : `Scans your existing anime (${existingAnimeForSeasons.length}) via AniList, pulls missing sequels/prequels, auto-links season chains, and checks AniSrc episode availability!`}</p>
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <div class="space-y-1">
                      <label class="text-[10px] font-bold text-zinc-400 block">${isAr ? 'نطاق الفحص' : 'Scan Scope'}</label>
                      <select ${bulkImpBusy ? 'disabled' : ''} onchange="setBulkImpOption('seasonsScope', this.value)" class="w-full bg-[#12141c] border border-white/12 rounded-xl px-2.5 py-2 font-bold text-white">
                        <option value="all"${bulkSeasonsScope === 'all' ? ' selected' : ''}>🌐 ${isAr ? `جميع الأنميات الموجودة في سايرو (${existingAnimeForSeasons.length})` : `All Existing Anime (${existingAnimeForSeasons.length})`}</option>
                        <option value="single"${bulkSeasonsScope === 'single' ? ' selected' : ''}>🎯 ${isAr ? 'أنمي محدد فقط (سلسلة كاملة)' : 'Single Anime Franchise'}</option>
                      </select>
                    </div>
                    ${bulkSeasonsScope === 'single' ? `
                      <div class="space-y-1">
                        <label class="text-[10px] font-bold text-zinc-400 block">${isAr ? 'اختر الأنمي' : 'Pick Anime'}</label>
                        <select ${bulkImpBusy ? 'disabled' : ''} onchange="setBulkImpOption('seasonsSingleId', this.value)" class="w-full bg-[#12141c] border border-white/12 rounded-xl px-2.5 py-2 font-bold text-white">
                          ${existingAnimeForSeasons.map(a => `<option value="${escapeHTML(a.id)}"${a.id === bulkSeasonsSingleId ? ' selected' : ''}>${escapeHTML(loc(a.title))}</option>`).join('')}
                        </select>
                      </div>` : `
                      <div class="space-y-1">
                        <label class="text-[10px] font-bold text-zinc-400 block">${isAr ? 'أقصى عدد مواسم في الفحص' : 'Max Seasons per Scan'}</label>
                        <select ${bulkImpBusy ? 'disabled' : ''} onchange="setBulkImpOption('seasonsMax', this.value)" class="w-full bg-[#12141c] border border-white/12 rounded-xl px-2.5 py-2 font-extrabold text-violet-300 font-latin">
                          ${[25, 60, 100].map(n => `<option value="${n}"${bulkSeasonsMaxPerRun === n ? ' selected' : ''}>${n} ${isAr ? 'موسم/جزء' : 'seasons'}</option>`).join('')}
                        </select>
                      </div>`}
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                    <label class="flex items-center gap-2 p-2.5 rounded-xl bg-[#12141c] border border-white/[0.08] cursor-pointer text-zinc-200 font-bold">
                      <input type="checkbox" ${bulkSeasonsIncludeMovies ? 'checked' : ''} ${bulkImpBusy ? 'disabled' : ''} onchange="setBulkImpOption('seasonsIncludeMovies', this.checked)" class="accent-rose-600" />
                      <span>${isAr ? 'شمل الأفلام والـ OVA والأجزاء الجانبية' : 'Include Movies, OVAs & Side Stories'}</span>
                    </label>
                    <label class="flex items-center gap-2 p-2.5 rounded-xl bg-[#12141c] border border-white/[0.08] cursor-pointer text-zinc-200 font-bold">
                      <input type="checkbox" ${bulkSeasonsOnlyAniSrc ? 'checked' : ''} ${bulkImpBusy ? 'disabled' : ''} onchange="setBulkImpOption('seasonsOnlyAniSrc', this.checked)" class="accent-rose-600" />
                      <span>⚡ ${isAr ? 'المواسم الجاهزة بحلقات على AniSrc فقط' : 'Only seasons playable on AniSrc'}</span>
                    </label>
                  </div>
                </div>`;
              })() : `
              ${bulkImpMode === 'manga_hub' ? `
                <div class="p-3.5 rounded-xl bg-emerald-500/[0.08] border border-emerald-500/30 space-y-2.5">
                  <div class="space-y-0.5">
                    <h4 class="text-xs sm:text-sm font-extrabold text-emerald-200">📚 ${isAr ? 'استيراد المانجا والمانهوا الذكي (ترجمة + أغلفة + بحث ذكي)' : 'Smart Manga & Manhwa Importer'}</h4>
                    <p class="text-[11px] text-zinc-300 leading-relaxed">${isAr ? 'اسحب أشهر المانجا اليابانية والمانهوا الكورية أو استخرج تلقائياً المانجا الأصلية لجميع الأنميات الموجودة في سايرو مع ترجمة عربية طبيعية للأسماء والأوصاف.' : 'Import top Manga/Manhwa or automatically pull source Manga for all anime in SAYRØ with natural Arabic titles & synopses.'}</p>
                  </div>
                  <div class="flex flex-wrap gap-1.5">
                    ${[
                      ['manga_manhwa', isAr ? '📚 مانجا + مانهوا' : '📚 Manga + Manhwa'],
                      ['manga', isAr ? '🇯🇵 مانجا يابانية فقط' : '🇯🇵 Japanese Manga'],
                      ['manhwa', isAr ? '🇰🇷 مانهوا كورية فقط' : '🇰🇷 Korean Manhwa']
                    ].map(([k, lbl]) => `<button type="button" ${bulkImpBusy ? 'disabled' : ''} onclick="setBulkImpOption('media', '${k}')" class="px-3 py-2 rounded-xl text-xs font-extrabold border transition active:scale-95 ${bulkImpMedia === k ? 'bg-emerald-600 border-transparent text-white shadow' : 'bg-[#12141c] border-white/10 text-zinc-300 hover:border-white/25'}">${lbl}</button>`).join('')}
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                    <button type="button" ${bulkImpBusy ? 'disabled' : ''} onclick="runOwnerPullMangaForExistingAnime(false)" class="py-2.5 px-3 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/40 text-emerald-200 text-xs font-extrabold active:scale-[0.98]">🔗 ${isAr ? 'فحص ومعاينة مانجا الأنميات الموجودة' : 'Preview Source Manga of Anime'}</button>
                    <button type="button" ${bulkImpBusy ? 'disabled' : ''} onclick="runOwnerPullMangaForExistingAnime(true)" class="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow active:scale-[0.98]">⚡ ${isAr ? 'سحب مانجا أنميات سايرو مباشرة' : 'Pull Source Manga Now'}</button>
                  </div>
                </div>
              ` : `
              <!-- Media Type Picker -->
              <div class="space-y-1.5">
                <label class="text-[11px] font-bold text-zinc-400 block">${isAr ? '1. اختر نوع الأعمال المطلوب سحبها:' : '1. Choose Media Type:'}</label>
                <div class="flex flex-wrap gap-1.5">
                  ${[
                    ['anime', isAr ? '🎬 أنميات' : '🎬 Anime'],
                    ['manga', isAr ? '🇯🇵 مانجا يابانية' : '🇯🇵 Japanese Manga'],
                    ['manhwa', isAr ? '🇰🇷 مانهوا كورية' : '🇰🇷 Korean Manhwa'],
                    ['manga_manhwa', isAr ? '📚 مانجا + مانهوا' : '📚 Manga + Manhwa'],
                    ['all', isAr ? '🌐 الكل (أنمي + مانجا + مانهوا)' : '🌐 All Mixed']
                  ].map(([k, lbl]) => `<button type="button" ${bulkImpBusy ? 'disabled' : ''} onclick="setBulkImpOption('media', '${k}')" class="px-3 py-2 rounded-xl text-xs font-extrabold border transition active:scale-95 ${bulkImpMedia === k ? 'accent-bg border-transparent text-white shadow' : 'bg-[#12141c] border-white/10 text-zinc-300 hover:border-white/25'}">${lbl}</button>`).join('')}
                </div>
              </div>`}

              <!-- Count + Sort + Status + Genre -->
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div class="space-y-1">
                  <label class="text-[10px] font-bold text-zinc-400 block">${isAr ? 'العدد في الضغطة' : 'Batch Count'}</label>
                  <select ${bulkImpBusy ? 'disabled' : ''} onchange="setBulkImpOption('count', this.value)" class="w-full bg-[#12141c] border border-white/12 rounded-xl px-2.5 py-2 font-extrabold text-amber-300 font-latin">
                    ${[25, 50, 100].map(n => `<option value="${n}"${bulkImpCount === n ? ' selected' : ''}>${n} ${isAr ? 'عمل جديد' : 'new works'}</option>`).join('')}
                  </select>
                </div>
                <div class="space-y-1">
                  <label class="text-[10px] font-bold text-zinc-400 block">${isAr ? 'ترتيب الاكتشاف' : 'Sort By'}</label>
                  <select ${bulkImpBusy ? 'disabled' : ''} onchange="setBulkImpOption('sort', this.value)" class="w-full bg-[#12141c] border border-white/12 rounded-xl px-2.5 py-2 font-bold text-white">
                    <option value="POPULARITY_DESC"${bulkImpSort === 'POPULARITY_DESC' ? ' selected' : ''}>🔥 ${isAr ? 'الأكثر شعبية' : 'Most Popular'}</option>
                    <option value="SCORE_DESC"${bulkImpSort === 'SCORE_DESC' ? ' selected' : ''}>⭐ ${isAr ? 'الأعلى تقييماً' : 'Top Rated'}</option>
                    <option value="TRENDING_DESC"${bulkImpSort === 'TRENDING_DESC' ? ' selected' : ''}>📈 ${isAr ? 'الرائج حالياً' : 'Trending Now'}</option>
                    <option value="START_DATE_DESC"${bulkImpSort === 'START_DATE_DESC' ? ' selected' : ''}>🆕 ${isAr ? 'أحدث الإصدارات' : 'Newest'}</option>
                  </select>
                </div>
                <div class="space-y-1">
                  <label class="text-[10px] font-bold text-zinc-400 block">${isAr ? 'الحالة' : 'Status'}</label>
                  <select ${bulkImpBusy ? 'disabled' : ''} onchange="setBulkImpOption('status', this.value)" class="w-full bg-[#12141c] border border-white/12 rounded-xl px-2.5 py-2 font-bold text-white">
                    <option value="all"${bulkImpStatus === 'all' ? ' selected' : ''}>${t('all')}</option>
                    <option value="ongoing"${bulkImpStatus === 'ongoing' ? ' selected' : ''}>${t('ongoing')}</option>
                    <option value="completed"${bulkImpStatus === 'completed' ? ' selected' : ''}>${t('completedStatus')}</option>
                    <option value="hiatus"${bulkImpStatus === 'hiatus' ? ' selected' : ''}>${t('hiatus')}</option>
                  </select>
                </div>
                <div class="space-y-1">
                  <label class="text-[10px] font-bold text-zinc-400 block">${isAr ? 'التصنيف' : 'Genre'}</label>
                  <select ${bulkImpBusy ? 'disabled' : ''} onchange="setBulkImpOption('genre', this.value)" class="w-full bg-[#12141c] border border-white/12 rounded-xl px-2.5 py-2 font-bold text-white">
                    <option value="all"${bulkImpGenre === 'all' ? ' selected' : ''}>${isAr ? 'كل التصنيفات' : 'All Genres'}</option>
                    ${Object.keys(GENRE_TO_ANILIST).map(gk => `<option value="${gk}"${bulkImpGenre === gk ? ' selected' : ''}>${escapeHTML(genreLabel(gk))}</option>`).join('')}
                  </select>
                </div>
              </div>`}

              <!-- Arabic Translation Switch -->
              <label class="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#12141c] border border-white/[0.08] cursor-pointer">
                <div class="min-w-0">
                  <span class="text-xs font-extrabold text-white block">🌐 ${isAr ? 'ترجمة تلقائية للأسماء والأوصاف للعربية + توليد المعرّب والياباني للبحث' : 'Auto-translate Titles & Synopses to Arabic + Phonetic Search'}</span>
                  <span class="text-[10px] text-zinc-400">${isAr ? 'يستخدم قاموس أسماء عربية شهيرة + ترجمة فورية للأوصاف ويدمج الرومانجي والمعرّب في محرك البحث.' : 'Uses curated Arabic titles + auto-translated synopses + Romaji & phonetic aliases.'}</span>
                </div>
                <input type="checkbox" ${bulkImpTranslate ? 'checked' : ''} ${bulkImpBusy ? 'disabled' : ''} onchange="setBulkImpOption('translate', this.checked)" class="w-4 h-4 accent-rose-600 shrink-0" />
              </label>

              <!-- Live Progress Bar (Visible while importing) -->
              ${bulkImpBusy ? `
                <div class="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2 animate-modal-in">
                  <div class="flex items-center justify-between gap-2 text-xs">
                    <span id="bulk-imp-progress-txt" class="font-bold text-amber-200 truncate">${escapeHTML(bulkImpProgressText)}</span>
                    <span id="bulk-imp-progress-pct" class="font-latin font-black text-amber-300 shrink-0">${bulkImpProgressPct}%</span>
                  </div>
                  <div class="h-2 rounded-full bg-black/50 overflow-hidden">
                    <div id="bulk-imp-progress-fill" class="h-full accent-bg rounded-full transition-all duration-200" style="width:${bulkImpProgressPct}%"></div>
                  </div>
                  <button type="button" onclick="cancelBulkImport()" class="px-3.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/35 text-rose-200 text-[11px] font-extrabold">⏹️ ${isAr ? 'إيقاف العملية' : 'Cancel'}</button>
                </div>` : `
                ${bulkImpMode === 'seasons' ? `
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <button type="button" onclick="runOwnerScanMissingSeasons(false)" class="py-3 px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs sm:text-sm font-extrabold shadow-lg active:scale-[0.98] flex items-center justify-center gap-2">
                    <span>🔍</span><span>${isAr ? 'فحص ومعاينة المواسم الناقصة' : 'Scan & Preview Missing Seasons'}</span>
                  </button>
                  <button type="button" onclick="runOwnerScanMissingSeasons(true)" class="py-3 px-4 rounded-xl accent-bg text-white text-xs sm:text-sm font-extrabold shadow-lg active:scale-[0.98] flex items-center justify-center gap-2">
                    <span>⚡</span><span>${isAr ? 'سحب وربط المواسم مباشرة الآن' : 'Pull & Auto-Link Seasons Now'}</span>
                  </button>
                </div>` : `
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <button type="button" onclick="runOwnerBulkImport(true)" class="py-3 px-4 rounded-xl accent-bg text-white text-xs sm:text-sm font-extrabold shadow-lg active:scale-[0.98] flex items-center justify-center gap-2">
                    <span>⚡</span><span>${isAr ? `سحب وإضافة ${bulkImpCount} عمل الآن` : `Import & Add ${bulkImpCount} Works Now`}</span>
                  </button>
                  <button type="button" onclick="runOwnerBulkImport(false)" class="py-3 px-4 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-extrabold active:scale-[0.98] flex items-center justify-center gap-2">
                    <span>👁️</span><span>${isAr ? 'معاينة وفلترة قبل الحفظ' : 'Preview Before Saving'}</span>
                  </button>
                </div>`}`}
            </div>

            <!-- Interactive Preview List (When user picks Preview Before Saving) -->
            ${bulkImpPreviewQueue.length ? `
              <div class="p-4 rounded-2xl bg-[#0a0b0f] border border-emerald-500/30 space-y-3 animate-modal-in">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 class="text-xs sm:text-sm font-extrabold text-emerald-300">✅ ${isAr ? `جاهز للإضافة (${selectedCnt} / ${bulkImpPreviewQueue.length} عمل جديد)` : `Ready to Add (${selectedCnt}/${bulkImpPreviewQueue.length})`}</h4>
                    <p class="text-[10px] text-zinc-400">${isAr ? 'يمكنك إلغاء تحديد أي عمل لا ترغب بإضافته قبل الاعتماد.' : 'Uncheck any work you wish to exclude before committing.'}</p>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <button type="button" onclick="clearBulkPreviewQueue()" class="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/15 text-zinc-300 text-xs font-bold">${isAr ? 'إلغاء' : 'Clear'}</button>
                    <button type="button" ${bulkImpCommitBusy ? 'disabled' : ''} onclick="commitBulkImportQueue()" class="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-extrabold shadow active:scale-95">${bulkImpCommitBusy ? (isAr ? '⏳ جاري الحفظ والمزامنة...' : '⏳ Saving...') : `☁️ ${isAr ? `اعتماد وحفظ (${selectedCnt})` : `Commit (${selectedCnt})`}`}</button>
                  </div>
                </div>
                ${bulkImpCommitBusy ? `
                  <div class="p-3 rounded-xl bg-emerald-500/12 border border-emerald-400/40 space-y-1.5 animate-modal-in">
                    <div class="flex items-center justify-between gap-2 text-xs">
                      <span id="bulk-commit-progress-txt" class="font-extrabold text-emerald-200 truncate">${escapeHTML(bulkImpCommitText || (isAr ? 'جاري الحفظ والمزامنة...' : 'Saving & syncing...'))}</span>
                      <span id="bulk-commit-progress-pct" class="font-latin font-black text-emerald-300 shrink-0">${bulkImpCommitPct}%</span>
                    </div>
                    <div class="h-2.5 rounded-full bg-black/55 overflow-hidden">
                      <div id="bulk-commit-progress-fill" class="h-full bg-emerald-400 rounded-full transition-all duration-200" style="width:${bulkImpCommitPct}%"></div>
                    </div>
                  </div>` : ''}
                <div class="space-y-2 max-h-80 overflow-y-auto pe-1">
                  ${bulkImpPreviewQueue.map((item, idx) => {
                    const w = item.work;
                    return `
                      <label class="p-2.5 rounded-xl bg-[#12141c] border ${item.selected ? 'border-emerald-500/30' : 'border-white/[0.06] opacity-50'} flex items-start gap-2.5 cursor-pointer transition">
                        <input type="checkbox" ${item.selected ? 'checked' : ''} onchange="toggleBulkPreviewItem(${idx})" class="mt-1 w-4 h-4 accent-emerald-500 shrink-0" />
                        <div class="w-10 h-14 rounded-lg overflow-hidden shrink-0 border border-white/10 bg-[#181b25]">${w.coverUrl ? `<img src="${safeAttrURL(w.coverUrl)}" alt="" class="w-full h-full object-cover" loading="lazy" />` : ''}</div>
                        <div class="min-w-0 flex-1 space-y-0.5 text-start">
                          <div class="flex flex-wrap items-center gap-1.5">
                            <span class="text-xs font-extrabold text-white truncate max-w-[200px]">${escapeHTML(w.title.ar)}</span>
                            <span class="text-[10px] text-zinc-400 font-latin truncate max-w-[180px]">${escapeHTML(w.title.en)}</span>
                          </div>
                          <div class="flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span class="px-1.5 py-0.5 rounded bg-white/[0.07] text-zinc-300 font-bold">${w.format === 'anime' ? (isAr ? 'أنمي' : 'Anime') : (w.format === 'manhwa' ? (isAr ? 'مانهوا' : 'Manhwa') : (isAr ? 'مانجا' : 'Manga'))}</span>
                            <span class="font-bold ${statusColorClass(w.status)}">${escapeHTML(statusLabel(w.status))}</span>
                            <span class="text-amber-400 font-latin font-bold">★ ${w.malScore}</span>
                            <span class="text-zinc-500 font-latin">${w.year}</span>
                            ${item.metaBadge ? `<span class="px-1.5 py-0.5 rounded bg-violet-500/20 border border-violet-400/30 text-violet-200 font-bold truncate max-w-[160px]">🎞️ ${escapeHTML(item.metaBadge)}</span>` : ''}
                            ${item.aniSrcEps > 0 ? `<span class="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-latin font-extrabold">⚡ ${item.aniSrcEps} eps</span>` : ''}
                            <span class="text-zinc-500 truncate">${escapeHTML((w.genres || []).slice(0, 3).map(genreLabel).join(' • '))}</span>
                          </div>
                          <p class="text-[11px] text-zinc-400 line-clamp-2 leading-snug">${escapeHTML(w.synopsis.ar)}</p>
                        </div>
                      </label>`;
                  }).join('')}
                </div>
              </div>` : ''}
          </div>`;
      } else if (ownerTab === 'add') {
        tabHTML = `
          <div class="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span class="text-amber-200 font-bold">⚡ ${state.lang === 'ar' ? 'تريد إضافة 50 أو 100 عمل تلقائياً بالترجمة العربية بضغطة زر؟' : 'Want to auto-import 50 or 100 works in one click?'}</span>
            <button type="button" onclick="setOwnerTab('bulk_import')" class="px-3.5 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold active:scale-95">${state.lang === 'ar' ? 'فتح الاستيراد الذكي ⚡' : 'Open Smart Importer ⚡'}</button>
          </div>
          <div class="p-4 rounded-xl bg-[#0a0b0f] border border-white/[0.08] space-y-2.5">
            <label class="text-xs font-bold text-amber-400 block">${t('fetchLabel')}</label>
            <div class="flex gap-2">
              <input id="owner-fetch-input" type="text" placeholder="https://myanimelist.net/manga/... or Title" class="flex-1 bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
              <button type="button" id="owner-fetch-btn" onclick="autoFetchManga()" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold">${t('fetchBtn')}</button>
            </div>
          </div>
          <form onsubmit="saveOwnerWork(event)" class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input id="om-title-ar" type="text" placeholder="العنوان بالعربي *" required class="bg-[#0a0b0f] border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
            <input id="om-title-en" type="text" placeholder="English Title *" required class="bg-[#0a0b0f] border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
            <input id="om-cover" type="url" placeholder="Cover URL (https://...)" class="bg-[#0a0b0f] border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
            <div class="grid grid-cols-2 gap-2">
              <select id="om-format" class="bg-[#0a0b0f] border border-white/10 rounded-xl px-2 py-2 text-xs text-white"><option value="manga">Manga</option><option value="manhwa">Manhwa</option><option value="anime">Anime / أنمي</option></select>
              <select id="om-status" class="bg-[#0a0b0f] border border-white/10 rounded-xl px-2 py-2 text-xs text-white">
                <option value="ongoing">${t('ongoing')}</option>
                <option value="completed">${t('completedStatus')}</option>
                <option value="hiatus">${t('hiatus')}</option>
              </select>
            </div>
            <div class="sm:col-span-2 grid grid-cols-3 gap-2">
              <input id="om-author" type="text" placeholder="Author" class="bg-[#0a0b0f] border border-white/10 rounded-xl px-2 py-2 text-xs text-white" />
              <input id="om-year" type="number" value="${new Date().getFullYear()}" placeholder="Year" class="bg-[#0a0b0f] border border-white/10 rounded-xl px-2 py-2 text-xs text-white font-latin" />
              <input id="om-score" type="number" step="0.01" value="8.6" class="bg-[#0a0b0f] border border-white/10 rounded-xl px-2 py-2 text-xs text-white font-latin" />
            </div>
            <textarea id="om-syn-ar" rows="2" placeholder="الوصف بالعربي..." class="bg-[#0a0b0f] border border-white/10 rounded-xl p-2.5 text-xs text-white"></textarea>
            <textarea id="om-syn-en" rows="2" placeholder="English Synopsis..." class="bg-[#0a0b0f] border border-white/10 rounded-xl p-2.5 text-xs text-white"></textarea>
            <button type="submit" class="sm:col-span-2 py-2.5 rounded-xl accent-bg text-white text-xs font-bold">${t('saveWorkBtn')}</button>
          </form>`;
      } else if (ownerTab === 'anime_eps') {
        const isAr = state.lang === 'ar';
        const allAnimeList = allIncludingHidden.filter(w => w.format === 'anime');
        if (!allAnimeList.some(a => a.id === ownerSelectedAnimeId) && allAnimeList.length) ownerSelectedAnimeId = allAnimeList[0].id;
        const curEps = ((state.animeEpisodes && state.animeEpisodes[ownerSelectedAnimeId]) || []).slice().sort((a, b) => Number(a.number) - Number(b.number));
        const nextEpNum = ownerAnimeEditEp ? ownerAnimeEditEp.number : (curEps.length ? Number(curEps[curEps.length - 1].number) + 1 : 1);
        const isBatchMode = ownerAnimePanelMode === 'batch' && !ownerAnimeEditEp;
        const isSubsMode = ownerAnimePanelMode === 'subs' && !ownerAnimeEditEp;
        const validQueueCount = ownerBatchQueue.filter(it => it.kind !== 'invalid' && it.kind !== 'blocked_iframe').length;
        const blockedQueueCount = ownerBatchQueue.length - validQueueCount;
        const selAnimeObj = allAnimeList.find(a => a.id === ownerSelectedAnimeId);
        const selAnimeLabel = selAnimeObj ? loc(selAnimeObj.title) : '';

        const archiveResultsHTML = ownerArchSearchResults.length ? `
          <div class="space-y-2 max-h-80 overflow-y-auto pe-1 pt-1">
            ${ownerArchSearchResults.map(resItem => {
              const isPreviewing = ownerArchPreviewId === resItem.identifier;
              const resBadgeCls = resItem.resolution === '1080p'
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35'
                : (resItem.resolution === '720p' ? 'bg-sky-500/20 text-sky-300 border-sky-500/35' : 'bg-white/[0.08] text-zinc-300 border-white/15');
              return `
                <div class="p-2.5 rounded-xl bg-[#0a0b0f] border ${isPreviewing ? 'accent-border' : 'border-white/10'} space-y-2">
                  <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div class="min-w-0 flex-1 space-y-1">
                      <div class="flex items-center gap-1.5">
                        <h5 class="text-xs font-extrabold text-white truncate">${escapeHTML(resItem.title)}</h5>
                        <a href="https://archive.org/details/${encodeURIComponent(resItem.identifier)}" target="_blank" rel="noopener noreferrer" title="Archive.org" class="text-[10px] text-zinc-400 hover:text-white shrink-0">↗</a>
                      </div>
                      <div class="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span class="px-2 py-0.5 rounded-md accent-soft-bg accent-text font-extrabold font-latin">🎬 ${resItem.epCount} ${t('episodes')}</span>
                        <span class="px-2 py-0.5 rounded-md border font-extrabold font-latin ${resBadgeCls}">${escapeHTML(resItem.resolution)}</span>
                        ${resItem.hasArabic
                          ? `<span class="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-extrabold">🇸🇦 ${isAr ? 'يُرجّح عربي' : 'Likely Arabic'}</span>`
                          : `<span class="px-2 py-0.5 rounded-md bg-white/[0.06] text-zinc-400 font-bold">🌐 ${isAr ? 'تحقّق بالمعاينة' : 'Verify via preview'}</span>`}
                        ${resItem.avgSizeMB ? `<span class="text-zinc-500 font-latin">~${resItem.avgSizeMB} MB/${isAr ? 'حلقة' : 'ep'}</span>` : ''}
                      </div>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                      <button type="button" data-arch-id="${escapeHTML(resItem.identifier)}" onclick="ownerToggleArchivePreview(this.dataset.archId)" class="px-2.5 py-1.5 rounded-lg ${isPreviewing ? 'bg-rose-500/20 border-rose-500/35 text-rose-200' : 'bg-[#181b25] hover:bg-white/15 border-white/12 text-zinc-200'} border text-[11px] font-extrabold active:scale-95">${isPreviewing ? (isAr ? '✕ إغلاق المعاينة' : '✕ Close') : (isAr ? '▶ معاينة ح1' : '▶ Preview Ep1')}</button>
                      <button type="button" data-arch-id="${escapeHTML(resItem.identifier)}" onclick="ownerImportArchiveSearchResult(this.dataset.archId)" class="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-extrabold active:scale-95">📦 ${isAr ? `استيراد (${resItem.epCount})` : `Import (${resItem.epCount})`}</button>
                    </div>
                  </div>
                  ${isPreviewing && resItem.firstEp ? `
                    <div class="pt-2 border-t border-white/[0.08] space-y-2 animate-modal-in">
                      <div class="flex flex-wrap items-center justify-between gap-2 text-[10px]">
                        <span class="text-zinc-300 font-bold truncate">🎬 ${isAr ? `معاينة الحلقة ${resItem.firstEp.number}:` : `Previewing Ep ${resItem.firstEp.number}:`} <span class="font-latin text-zinc-400">${escapeHTML(resItem.firstEp.fileName || '')}</span></span>
                        <div class="flex items-center gap-1.5 shrink-0">
                          <button type="button" onclick="ownerSeekArchivePreview(105)" class="px-2 py-1 rounded-md bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/35 text-sky-200 font-extrabold active:scale-95">⏩ ${isAr ? 'تخطي الشارة (+1:45) لفحص الترجمة' : 'Jump +1:45 to check subs'}</button>
                          <button type="button" onclick="ownerSeekArchivePreview(300)" class="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-zinc-200 font-bold active:scale-95">+5:00</button>
                        </div>
                      </div>
                      <div class="rounded-xl overflow-hidden bg-black border border-white/15 aspect-video">
                        <video id="ob-arch-preview-video" src="${safeAttrURL(resItem.firstEp.url)}" controls playsinline preload="metadata" class="w-full h-full object-contain bg-black"></video>
                      </div>
                    </div>` : ''}
                </div>`;
            }).join('')}
          </div>` : '';

        const archiveSubPanelHTML = `
          <div class="space-y-3">
            <!-- 1) Smart 1-Click Auto-Search on Archive.org -->
            <div class="space-y-2.5 p-3 rounded-xl bg-[#12141c] border border-amber-500/25">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <span class="text-xs font-extrabold text-amber-300">🔍 ${isAr ? 'البحث التلقائي الذكي في Archive.org' : 'Smart Archive.org Auto-Search'}</span>
                <label class="inline-flex items-center gap-1.5 text-[11px] font-bold text-zinc-300 cursor-pointer">
                  <input type="checkbox" ${ownerArchSearchPreferArabic ? 'checked' : ''} ${ownerArchSearchBusy ? 'disabled' : ''} onchange="ownerToggleArchPreferArabic(this.checked)" class="w-3.5 h-3.5 accent-rose-600" />
                  <span>${isAr ? 'ترجيح المترجم للعربية' : 'Prefer Arabic Sub'}</span>
                </label>
              </div>
              <p class="text-[11px] text-zinc-400 leading-relaxed">${isAr
                ? 'يبحث تلقائياً عن مجلدات الأنمي المختار ويفحص الدقة الفعلية (1080p/720p) وعدد الحلقات مع زر معاينة فورية للحلقة الأولى قبل الاستيراد.'
                : 'Searches Archive.org for the selected anime, inspects real resolution & episode counts, and lets you preview Episode 1 before importing.'}</p>
              <div class="flex flex-col sm:flex-row gap-2">
                <input id="ob-arch-search-q" type="text" value="${escapeHTML(ownerArchSearchQuery)}" placeholder="${escapeHTML(isAr ? `اتركه فارغاً للبحث التلقائي عن «${selAnimeLabel}» أو اكتب اسماً مخصصاً...` : `Leave blank to auto-search "${selAnimeLabel}" or enter custom query...`)}" class="flex-1 bg-[#0a0b0f] border border-white/15 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500" />
                ${ownerArchSearchBusy
                  ? `<button type="button" onclick="cancelOwnerArchiveSearch();renderOwnerModal();" class="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shrink-0 active:scale-95">⏹️ ${isAr ? 'إيقاف' : 'Stop'}</button>`
                  : `<button type="button" onclick="ownerAutoSearchArchiveForAnime()" class="px-4 py-2 rounded-xl accent-bg text-white text-xs font-extrabold shrink-0 active:scale-95 shadow">🔍 ${isAr ? 'بحث تلقائي عن الحلقات' : 'Auto-Search Episodes'}</button>`}
              </div>
              ${ownerArchSearchStatus ? `<p id="ob-arch-search-status" class="text-[11px] font-bold ${ownerArchSearchResults.length ? 'text-emerald-300' : 'text-amber-200'}">${escapeHTML(ownerArchSearchStatus)}</p>` : ''}
              ${archiveResultsHTML}
            </div>

            <!-- 2) Direct Archive.org Folder Link Import + Uploader Library Explorer -->
            <div class="space-y-2.5 p-3 rounded-xl bg-[#12141c] border border-white/[0.08]">
              <p class="text-[11px] text-zinc-300 leading-relaxed">${isAr ? 'أو الصق رابط حلقة/مجلد مباشر من Archive.org (مثل: https://archive.org/download/21_20261102_202611/1.mp4) لسحب كل حلقاته أو استكشاف مكتبة صاحب الحساب:' : 'Or paste any single Archive.org episode link to fetch all episodes or explore the uploader library:'}</p>
              <div class="flex flex-col sm:flex-row gap-2">
                <input id="ob-archive-url" type="url" dir="ltr" value="${escapeHTML(ownerBatchArchiveInput)}" placeholder="https://archive.org/download/FOLDER/1.mp4" class="flex-1 bg-[#0a0b0f] border border-white/15 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                <div class="flex items-center gap-1.5 shrink-0">
                  <button type="button" ${ownerBatchBusy ? 'disabled' : ''} onclick="ownerFetchArchiveFolder()" class="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold active:scale-95">${ownerBatchBusy ? '...' : (isAr ? '📦 سحب المجلد' : '📦 Fetch Folder')}</button>
                  <button type="button" ${ownerArchUploaderBusy ? 'disabled' : ''} onclick="ownerExploreArchiveUploader()" class="px-3 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-200 text-xs font-extrabold active:scale-95">${ownerArchUploaderBusy ? '...' : (isAr ? '👤 مكتبة الرافع' : '👤 Uploader')}</button>
                </div>
              </div>
              ${ownerArchUploaderStatus ? `<p class="text-[11px] font-bold ${ownerArchUploaderItems.length ? 'text-sky-300' : 'text-amber-200'}">${escapeHTML(ownerArchUploaderStatus)}</p>` : ''}
              ${ownerArchUploaderItems.length ? `
                <div class="space-y-1.5 max-h-64 overflow-y-auto pe-1 pt-1">
                  ${ownerArchUploaderItems.map(uItem => `
                    <div class="p-2 rounded-xl bg-[#0a0b0f] border border-white/[0.08] flex items-center justify-between gap-2 text-xs">
                      <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5">
                          <span class="font-extrabold text-white truncate">${escapeHTML(uItem.title)}</span>
                          <a href="https://archive.org/details/${encodeURIComponent(uItem.identifier)}" target="_blank" rel="noopener noreferrer" class="text-[10px] text-zinc-400 hover:text-white shrink-0">↗</a>
                        </div>
                        <span class="text-[10px] text-zinc-400 font-latin truncate block">${escapeHTML(uItem.identifier)}${uItem.downloads ? ' • ⬇ ' + uItem.downloads : ''}</span>
                      </div>
                      <button type="button" ${ownerBatchBusy ? 'disabled' : ''} data-arch-id="${escapeHTML(uItem.identifier)}" onclick="ownerImportFromUploaderItem(this.dataset.archId)" class="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-[11px] font-extrabold shrink-0 active:scale-95">📦 ${isAr ? 'سحب' : 'Fetch'}</button>
                    </div>`).join('')}
                </div>` : ''}
            </div>
          </div>`;

        const batchPanelHTML = `
          <div class="p-4 rounded-xl bg-[#0a0b0f] border border-amber-500/25 space-y-3.5">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <h4 class="text-xs sm:text-sm font-extrabold text-amber-300">⚡ ${isAr ? 'الاستيراد الدفعي السريع للحلقات' : 'Fast Batch Episode Importer'}</h4>
              <div class="inline-flex items-center p-0.5 rounded-xl bg-[#12141c] border border-white/10 gap-0.5 text-[11px]">
                <button type="button" onclick="ownerSetBatchSubMode('archive')" class="px-2.5 py-1 rounded-lg font-extrabold ${ownerBatchSubMode === 'archive' ? 'accent-bg text-white' : 'text-zinc-400 hover:text-white'}">📦 Archive.org</button>
                <button type="button" onclick="ownerSetBatchSubMode('pattern')" class="px-2.5 py-1 rounded-lg font-extrabold ${ownerBatchSubMode === 'pattern' ? 'accent-bg text-white' : 'text-zinc-400 hover:text-white'}">🔢 ${isAr ? 'نمط متسلسل' : 'Pattern'}</button>
                <button type="button" onclick="ownerSetBatchSubMode('paste')" class="px-2.5 py-1 rounded-lg font-extrabold ${ownerBatchSubMode === 'paste' ? 'accent-bg text-white' : 'text-zinc-400 hover:text-white'}">📋 ${isAr ? 'لصق جماعي' : 'Bulk Paste'}</button>
              </div>
            </div>

            <!-- Shared Batch Target Settings -->
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input id="ob-srv-name" type="text" value="${escapeHTML(ownerBatchServerName)}" placeholder="${isAr ? 'اسم السيرفر (مثال: سيرفر 1)' : 'Server name'}" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-white" />
              <select id="ob-quality" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-amber-300 font-latin">
                ${['1080p', '720p', '480p', '360p', 'Auto'].map(ql => `<option value="${ql}"${ownerBatchQuality === ql ? ' selected' : ''}>${ql}</option>`).join('')}
              </select>
              <select id="ob-merge-mode" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-zinc-200">
                <option value="merge"${ownerBatchMergeMode === 'merge' ? ' selected' : ''}>${isAr ? 'دمج كسيرفر إضافي للموجود' : 'Merge as backup server'}</option>
                <option value="skip"${ownerBatchMergeMode === 'skip' ? ' selected' : ''}>${isAr ? 'تخطّي الحلقات الموجودة' : 'Skip existing episodes'}</option>
                <option value="replace"${ownerBatchMergeMode === 'replace' ? ' selected' : ''}>${isAr ? 'استبدال الحلقات الموجودة' : 'Replace existing episodes'}</option>
              </select>
            </div>

            ${ownerBatchSubMode === 'archive' ? archiveSubPanelHTML : ownerBatchSubMode === 'pattern' ? `
              <div class="space-y-2 p-3 rounded-xl bg-[#12141c] border border-white/[0.08]">
                <p class="text-[11px] text-zinc-300 leading-relaxed">${isAr ? 'ضع {n} مكان رقم الحلقة (أو {0n} للترقيم 01، 02) — أو الصق رابط حلقة عادي واضغط «تحويل تلقائي».' : 'Put {n} (or {0n} for 01, 02) in place of the episode number.'}</p>
                <div class="flex gap-1.5">
                  <input id="ob-pattern-url" type="text" dir="ltr" value="${escapeHTML(ownerBatchPatternInput)}" placeholder="https://archive.org/download/FOLDER/{n}.mp4" class="flex-1 bg-[#0a0b0f] border border-white/15 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                  <button type="button" onclick="ownerAutoConvertPatternFromUrl()" class="px-3 py-2 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/10 text-amber-300 text-[11px] font-bold shrink-0">${isAr ? '✨ تحويل تلقائي' : '✨ Auto {n}'}</button>
                </div>
                <div class="grid grid-cols-3 gap-2">
                  <input id="ob-pattern-from" type="number" min="0" value="${escapeHTML(ownerBatchPatternFrom)}" placeholder="${isAr ? 'من' : 'From'}" class="bg-[#0a0b0f] border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                  <input id="ob-pattern-to" type="number" min="1" value="${escapeHTML(ownerBatchPatternTo)}" placeholder="${isAr ? 'إلى' : 'To'}" class="bg-[#0a0b0f] border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                  <button type="button" onclick="ownerGeneratePatternBatch()" class="px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold active:scale-95">${isAr ? '🔢 توليد القائمة' : '🔢 Generate'}</button>
                </div>
              </div>
            ` : `
              <div class="space-y-3">
                <!-- Safari Bookmarklet Season Extractor Card -->
                <div class="p-3 rounded-xl bg-[#12141c] border border-sky-500/25 space-y-2">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="min-w-0">
                      <span class="text-xs font-extrabold text-sky-300 block">🧭 ${isAr ? 'أداة سحب الموسم لسفاري (Bookmarklet)' : 'Safari Season Extractor (Bookmarklet)'}</span>
                      <span class="text-[10px] text-zinc-400">${isAr ? 'النسخة v15.1 Multi-Server Turbo: تسحب 3–4 من أفضل وأأمن السيرفرات معاً لكل حلقة + معاينة حية مع التبديل بين السيرفرات واستبعاد المعطّل منها + إرسال ومزامنة الكل بضغطة واحدة!' : 'v15.1 Multi-Server Turbo: Extracts top 3–4 safe servers per episode + live server-switching preview with 1-tap server exclusion + instant multi-server SAYRØ cloud sync!'}</span>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                      <button type="button" onclick="ownerCopySafariBookmarklet()" class="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-black text-[11px] font-extrabold active:scale-95">📋 ${isAr ? 'نسخ كود الأداة' : 'Copy Bookmarklet'}</button>
                      <button type="button" onclick="ownerToggleBookmarkletGuide()" class="px-2.5 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/15 border border-white/10 text-zinc-200 text-[11px] font-bold">${ownerBookmarkletGuideOpen ? (isAr ? 'إخفاء الشرح' : 'Hide Guide') : (isAr ? '📖 طريقة التثبيت' : '📖 Setup')}</button>
                    </div>
                  </div>
                  ${ownerBookmarkletCodeVisible ? `
                    <textarea id="ob-bm-code-ta" readonly dir="ltr" rows="3" onclick="this.select()" class="w-full bg-[#0a0b0f] border border-sky-500/30 rounded-xl p-2 text-[10px] text-sky-200 font-latin">${escapeHTML(SAYRO_SAFARI_BOOKMARKLET)}</textarea>
                  ` : ''}
                  ${ownerBookmarkletGuideOpen ? `
                    <ol class="text-[11px] text-zinc-300 space-y-1.5 pt-2 border-t border-white/[0.08] list-decimal list-inside leading-relaxed">
                      <li>${isAr ? 'اضغط زر <b>«📋 نسخ كود الأداة»</b> بالأعلى.' : 'Tap <b>Copy Bookmarklet</b> above.'}</li>
                      <li>${isAr ? 'افتح <b>Safari</b> على أي صفحة عادية ← اضغط زر المشاركة (مربع بسهم للأعلى) ← اختر <b>«إضافة إشارة مرجعية»</b> واحفظها باسم <b>⚡ سحب سايرو</b> في المفضلة.' : 'In Safari, tap Share → <b>Add Bookmark</b> and save it as <b>⚡ SAYRØ Grab</b>.'}</li>
                      <li>${isAr ? 'افتح المفضلة ← <b>اضغط مطوّلاً</b> على <b>⚡ سحب سايرو</b> واختر <b>«تحرير»</b>.' : 'Open Favorites → <b>long-press</b> <b>⚡ SAYRØ Grab</b> and tap <b>Edit</b>.'}</li>
                      <li>${isAr ? 'امسح الرابط الموجود في خانة <b>العنوان</b> بالكامل، والصق الكود المنسوخ (يبدأ بـ <span class="font-latin text-sky-300">javascript:</span>) ثم اضغط <b>تم</b>.' : 'Clear the Address field, paste the copied code (starts with <span class="font-latin text-sky-300">javascript:</span>), and tap <b>Done</b>.'}</li>
                      <li>${isAr ? 'افتح الحلقة 1 في <b>Animerco</b> أو <b>WitAnime</b> ← <b>اضغط على شريط العنوان بالأسفل</b> (بدون فتح تبويب جديد) ← اضغط <b>⚡ سحب سايرو</b> ← اختر السيرفر ← اضغط <b>سحب كل الحلقات</b> ← <b>نسخ</b>!' : 'Open Ep 1 on Animerco or WitAnime → tap the bottom address bar (stay in the same tab) → tap <b>⚡ SAYRØ Grab</b> → grab all episodes → Copy!'}</li>
                    </ol>
                  ` : ''}
                </div>

                <!-- Bulk Paste Area -->
                <div class="space-y-2 p-3 rounded-xl bg-[#12141c] border border-white/[0.08]">
                  <p class="text-[11px] text-zinc-300 leading-relaxed">${isAr ? 'الصق الروابط هنا (رابط في كل سطر أو بصيغة: رقم | الرابط) — يدعم YonaPlay وSoraPlay وHGCloud وDropbox (MP4 مباشر بدون إعلانات!) وUqload وMp4upload وYourupload وMichi وCloudflare R2 وArchive.org.' : 'Paste one URL per line (or: Number | URL). Supports Mp4upload, Uqload, Yourupload, Michi (sandbox-protected), Cloudflare R2 (.mp4/.m3u8) & Archive.org.'}</p>
                  <textarea id="ob-paste-text" rows="4" dir="ltr" placeholder="1 | https://drive.google.com/file/d/.../preview&#10;2 | https://mega.nz/embed/...&#10;3 | https://archive.org/download/.../3.mp4" class="w-full bg-[#0a0b0f] border border-white/15 rounded-xl p-2.5 text-xs text-white font-latin">${escapeHTML(ownerBatchPasteInput)}</textarea>
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5">
                      <label class="flex items-center gap-1.5 text-[11px] text-zinc-400">
                        <span>${isAr ? 'الترقيم يبدأ من:' : 'Start #:'}</span>
                        <input id="ob-paste-start" type="number" min="0" value="${escapeHTML(ownerBatchPasteStart)}" class="w-16 bg-[#0a0b0f] border border-white/10 rounded-lg px-2 py-1 text-xs text-white font-latin" />
                      </label>
                      <button type="button" onclick="ownerRenumberBatchFromStart()" class="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/15 border border-white/10 text-[10.5px] font-bold text-zinc-200 active:scale-95">🔢 ${isAr ? 'تطبيق الترقيم' : 'Renumber'}</button>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5">
                      <button type="button" onclick="ownerClearBatchPasteInput()" class="px-2.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-extrabold active:scale-95" title="${isAr ? 'مسح محتوى الخانة' : 'Clear box'}">🗑️ ${isAr ? 'مسح' : 'Clear'}</button>
                      <button type="button" onclick="ownerPasteClipboardIntoBulk()" class="px-3 py-2 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/12 text-zinc-200 text-xs font-extrabold active:scale-95">📥 ${isAr ? 'لصق وتجهيز' : 'Paste & Parse'}</button>
                      <button type="button" onclick="ownerParseBulkPasteBatch()" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold active:scale-95">${isAr ? '📋 تجهيز للمعاينة' : '📋 Parse Links'}</button>
                    </div>
                  </div>
                </div>
              </div>
            `}

            ${ownerBatchQueue.length ? `
              <div class="space-y-2.5 pt-2 border-t border-white/[0.08]">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2 text-xs">
                    <span class="font-extrabold text-white">${isAr ? 'معاينة الدفعة:' : 'Batch Preview:'}</span>
                    <span class="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-bold font-latin">${validQueueCount} ✓</span>
                    ${blockedQueueCount ? `<span class="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 font-bold font-latin">${blockedQueueCount} 🛡️</span>` : ''}
                  </div>
                  <div class="flex items-center gap-1.5">
                    <button type="button" ${ownerBatchBusy ? 'disabled' : ''} onclick="ownerBatchFetchMalTitles(false)" class="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 text-amber-200 text-[11px] font-extrabold">${ownerBatchBusy ? '...' : (isAr ? '✨ جلب أسماء كل الحلقات من MAL' : '✨ Fetch All MAL Titles')}</button>
                    <button type="button" onclick="ownerBatchClearQueue()" class="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/15 text-zinc-300 text-[11px] font-bold">${isAr ? 'تفريغ' : 'Clear'}</button>
                  </div>
                </div>
                ${(() => {
                  const pvItem = (ownerBatchPreviewIdx >= 0 && ownerBatchPreviewIdx < ownerBatchQueue.length) ? ownerBatchQueue[ownerBatchPreviewIdx] : null;
                  if (!pvItem) return '';
                  const pvInfo = classifyVideoUrl(pvItem.url);
                  if (pvInfo.kind === 'invalid' || pvInfo.kind === 'blocked_iframe') return '';
                  return `
                    <div class="rounded-xl overflow-hidden border border-amber-500/35 bg-black space-y-1.5 p-2">
                      <div class="flex items-center justify-between gap-2 text-[11px] px-1">
                        <span class="font-extrabold text-amber-300 truncate">▶ ${isAr ? `معاينة حية — الحلقة ${escapeHTML(pvItem.number)}` : `Live Preview — Ep ${escapeHTML(pvItem.number)}`}</span>
                        <div class="flex items-center gap-1.5 shrink-0">
                          <button type="button" onclick="ownerBatchRemoveItem(${ownerBatchPreviewIdx})" class="px-2 py-0.5 rounded-lg bg-rose-500/20 text-rose-300 font-bold">🗑️ ${isAr ? 'حذف الرابط المعطّل' : 'Remove'}</button>
                          <button type="button" onclick="ownerToggleBatchItemPreview(-1)" class="px-2 py-0.5 rounded-lg bg-white/10 text-zinc-200 font-bold">✕</button>
                        </div>
                      </div>
                      <div id="ob-live-preview-stage" class="relative w-full aspect-video bg-black rounded-lg overflow-hidden">
                        ${(pvInfo.kind === 'video' || pvInfo.kind === 'hls')
                          ? `<video src="${safeAttrURL(pvInfo.src)}" controls playsinline webkit-playsinline autoplay class="w-full h-full object-contain bg-black"></video>`
                          : `<iframe src="${safeAttrURL(pvInfo.src)}" allowfullscreen allow="autoplay; fullscreen; encrypted-media; picture-in-picture" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-presentation" class="w-full h-full border-0 bg-black"></iframe>`}
                      </div>
                    </div>`;
                })()}
                <div class="max-h-52 overflow-y-auto space-y-1.5 pe-1">
                  ${ownerBatchQueue.map((it, idx) => {
                    const isBad = it.kind === 'invalid' || it.kind === 'blocked_iframe';
                    const isPv = ownerBatchPreviewIdx === idx;
                    const badge = it.kind === 'video' ? 'MP4' : (it.kind === 'hls' ? 'HLS' : (it.kind === 'iframe' ? 'EMBED' : '🛡️ مرفوض'));
                    return `
                      <div class="p-2 rounded-xl bg-[#12141c] border ${isBad ? 'border-rose-500/45' : (isPv ? 'border-amber-500/50' : 'border-white/[0.08]')} flex flex-wrap sm:flex-nowrap items-center gap-1.5 text-[11px]">
                        <input type="number" step="0.5" value="${escapeHTML(it.number)}" onchange="ownerBatchUpdateItem(${idx}, 'number', this.value)" class="w-14 bg-[#0a0b0f] border border-white/10 rounded-lg px-2 py-1 text-white font-latin font-bold text-center shrink-0" />
                        <input type="text" value="${escapeHTML(it.title || '')}" onchange="ownerBatchUpdateItem(${idx}, 'title', this.value)" placeholder="${isAr ? 'عنوان الحلقة (اختياري)' : 'Title (optional)'}" class="w-32 sm:w-36 bg-[#0a0b0f] border border-white/10 rounded-lg px-2 py-1 text-white shrink-0" />
                        <input type="url" dir="ltr" value="${escapeHTML(it.url)}" onchange="ownerBatchUpdateItem(${idx}, 'url', this.value)" class="flex-1 min-w-[120px] bg-[#0a0b0f] border border-white/10 rounded-lg px-2 py-1 text-zinc-300 font-latin" />
                        ${it.serverName ? `<span class="px-1.5 py-0.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-200 text-[10px] font-bold shrink-0">${escapeHTML(it.serverName)}</span>` : ''}
                        <span class="px-1.5 py-0.5 rounded font-latin text-[10px] font-bold shrink-0 ${isBad ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/15 text-emerald-300'}">${badge}</span>
                        ${(it.kind === 'blocked_iframe' && it.host) ? `<button type="button" data-host="${escapeHTML(it.host)}" onclick="ownerQuickTrustHost(this.dataset.host, false)" title="${isAr ? 'اعتماد هذا النطاق داخل قفص الحماية' : 'Trust domain in strict sandbox'}" class="px-2 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-500/35 text-sky-200 text-[10px] font-extrabold shrink-0">+ ${isAr ? 'اعتماد' : 'Trust'}</button>` : ''}
                        ${!isBad ? `<button type="button" onclick="ownerToggleBatchItemPreview(${idx})" title="${isAr ? 'معاينة وتشغيل فوري قبل الحفظ' : 'Live preview before saving'}" class="px-2 py-1 rounded-lg ${isPv ? 'bg-amber-500 text-black' : 'bg-amber-500/15 hover:bg-amber-500/30 text-amber-300'} font-extrabold shrink-0">${isPv ? '⏹' : '▶'}</button>` : ''}
                        <button type="button" onclick="ownerBatchRemoveItem(${idx})" aria-label="${isAr ? 'حذف السطر' : 'Remove'}" class="text-rose-400 hover:bg-rose-500/15 rounded-lg px-1.5 py-1 font-bold shrink-0">✕</button>
                      </div>`;
                  }).join('')}
                </div>
                <button type="button" onclick="ownerCommitBatchEpisodes()" class="w-full py-2.5 rounded-xl accent-bg text-white text-xs sm:text-sm font-extrabold shadow-lg active:scale-[0.98]">☁️ ${isAr ? `حفظ ومزامنة ${validQueueCount} حلقة دفعة واحدة` : `Save & Sync ${validQueueCount} Episodes`}</button>
              </div>
            ` : ''}
          </div>`;

        const singlePanelHTML = `
          <div class="p-4 rounded-xl bg-[#0a0b0f] border border-white/[0.08] space-y-3">
            <div class="flex items-center justify-between">
              <h4 class="text-xs sm:text-sm font-extrabold text-amber-300">🎬 ${ownerAnimeEditEp ? (isAr ? 'تعديل الحلقة' : 'Edit Episode') : (isAr ? 'إضافة حلقة أنمي واحدة (متعدد السيرفرات والجودات)' : 'Add Single Anime Episode')}</h4>
              ${ownerAnimeEditEp ? `<button type="button" onclick="ownerCancelAnimeEpEdit();" class="text-xs text-zinc-400 hover:text-white">✕</button>` : ''}
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
              <input id="oa-ep-num" type="number" step="0.5" value="${escapeHTML(nextEpNum)}" placeholder="${isAr ? 'رقم الحلقة' : 'Ep #'}" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-latin" />
              <div class="sm:col-span-3 flex gap-2">
                <input id="oa-ep-title" type="text" value="${escapeHTML(ownerAnimeEditEp ? (ownerAnimeEditEp.title || '') : '')}" placeholder="${isAr ? 'اسم الحلقة (يدوي أو اضغط جلب تلقائي)' : 'Episode title (manual or auto-fetch)'}" class="flex-1 bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
                <button type="button" id="oa-fetch-ep-btn" onclick="ownerAutoFetchEpisodeTitle()" class="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold shrink-0">✨ ${t('fetchEpTitle')}</button>
              </div>
            </div>
            <div class="space-y-1">
              <input id="oa-ep-suburl" type="url" dir="ltr" value="${escapeHTML(ownerAnimeEditEp ? (ownerAnimeEditEp.subUrl || '') : '')}" placeholder="${isAr ? 'رابط ملف ترجمة عربية خارجي (.vtt / .srt) — اختياري لـ AniSrc والمشغّل المباشر' : 'External Arabic subtitle URL (.vtt / .srt) — optional for AniSrc & direct player'}" class="w-full bg-[#12141c] border border-violet-500/25 rounded-xl px-3 py-2 text-xs text-white font-latin" />
            </div>

            <p class="text-[11px] text-zinc-400 leading-relaxed bg-[#12141c] border border-white/[0.08] rounded-xl px-3 py-2">🛡️ ${isAr ? 'الروابط المدعومة: ملفات .mp4 / .m3u8 المباشرة، أو روابط HTTPS المضمّنة من النطاقات المعتمدة فقط (YouTube, Google Drive, Vimeo, Dailymotion, Archive.org, Streamable, Bunny/Cloudflare Stream, OK.ru, VK, Mega.nz — وتحوّل روابط المشاهدة تلقائياً لتضمين نظيف).' : 'Allowed URLs: direct .mp4/.m3u8 streams, or HTTPS embeds from allowlisted domains (YouTube, Google Drive, Vimeo, Dailymotion, Archive.org, Streamable, Bunny/Cloudflare Stream, OK.ru, VK, Mega.nz).'}</p>
            <!-- Dynamic Multi-Server & Multi-Quality Builder -->
            <div class="space-y-2.5 pt-1">
              ${ownerAnimeDraftServers.map((srv, si) => `
                <div class="p-3 rounded-xl bg-[#12141c] border border-white/10 space-y-2">
                  <div class="flex items-center gap-2">
                    <input id="oa-srv-name-${si}" type="text" value="${escapeHTML(srv.name || '')}" placeholder="${isAr ? 'اسم السيرفر (مثال: سيرفر 1)' : 'Server Name'}" class="flex-1 bg-[#0a0b0f] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs font-bold text-white" />
                    <button type="button" onclick="ownerAddAnimeQualityRow(${si})" class="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-bold text-emerald-300">+ ${t('qualitiesLbl')}</button>
                    ${ownerAnimeDraftServers.length > 1 ? `<button type="button" onclick="ownerRemoveAnimeServerRow(${si})" class="px-2 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 text-xs font-bold">✕</button>` : ''}
                  </div>
                  <div class="space-y-1.5">
                    ${(srv.qualities || []).map((q, qi) => `
                      <div class="flex items-center gap-1.5">
                        <select id="oa-q-lbl-${si}-${qi}" class="bg-[#0a0b0f] border border-white/10 rounded-lg px-2 py-1.5 text-[11px] font-bold text-amber-300 font-latin">
                          ${['1080p', '720p', '480p', '360p', 'Auto'].map(ql => `<option value="${ql}"${q.label === ql ? ' selected' : ''}>${ql}</option>`).join('')}
                        </select>
                        <input id="oa-q-url-${si}-${qi}" type="url" value="${escapeHTML(q.url || '')}" placeholder="https://... (.mp4 / .m3u8 / embed)" class="flex-1 bg-[#0a0b0f] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white font-latin" />
                        ${srv.qualities.length > 1 ? `<button type="button" onclick="ownerRemoveAnimeQualityRow(${si}, ${qi})" class="text-rose-400 text-xs px-1.5 font-bold">✕</button>` : ''}
                      </div>`).join('')}
                  </div>
                </div>`).join('')}
              <button type="button" onclick="ownerAddAnimeServerRow()" class="w-full py-2 rounded-xl bg-[#181b25] hover:bg-white/15 border border-dashed border-white/20 text-xs font-bold text-zinc-200">+ ${isAr ? 'إضافة سيرفر احتياطي آخر' : 'Add Backup Server'}</button>
            </div>
            <button type="button" onclick="ownerSaveAnimeEpisode()" class="w-full py-2.5 rounded-xl accent-bg text-white text-xs sm:text-sm font-bold">☁️ ${isAr ? 'حفظ الحلقة ومزامنتها للزوار' : 'Save & Sync Episode'}</button>
          </div>`;


        const bridgeCardHTML = pendingBridgeImport ? (() => {
          const b = pendingBridgeImport;
          const bEps = ownerBatchQueue.length ? ownerBatchQueue : (b.episodes || []);
          const bValid = ownerBatchQueue.filter(it => it.kind !== 'invalid' && it.kind !== 'blocked_iframe').length;
          const bMin = bEps.length ? bEps[0].number : 0;
          const bMax = bEps.length ? bEps[bEps.length - 1].number : 0;
          const gaps = detectMissingEpisodes(bEps);
          const candWorks = (b.candidateIds || []).map(id => allAnimeList.find(a => a.id === id)).filter(Boolean);
          const matchedObj = allAnimeList.find(a => a.id === ownerSelectedAnimeId);
          const matchBadge = b.matchConfidence === 'high'
            ? `<span class="px-2 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 text-[10px] font-extrabold">✅ ${isAr ? 'تطابق تلقائي دقيق' : 'High Confidence Match'}</span>`
            : (b.matchConfidence === 'medium'
              ? `<span class="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/35 text-amber-200 text-[10px] font-extrabold">🔍 ${isAr ? 'تطابق محتمل — تحقّق من الاسم' : 'Likely Match — Verify'}</span>`
              : (b.matchConfidence === 'manual'
                ? `<span class="px-2 py-0.5 rounded-full bg-sky-500/20 border border-sky-500/35 text-sky-200 text-[10px] font-extrabold">🎯 ${isAr ? 'تم اختيار الأنمي يدوياً' : 'Selected Manually'}</span>`
                : `<span class="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/35 text-rose-200 text-[10px] font-extrabold">⚠️ ${isAr ? 'لم يُطابق تلقائياً — اختر الأنمي أو أنشئه' : 'Not Matched — Pick or Create'}</span>`));

          return `
            <div class="p-3.5 sm:p-4 rounded-2xl bg-gradient-to-br from-emerald-500/[0.12] via-[#12141c] to-sky-500/[0.08] border border-emerald-500/40 shadow-xl space-y-3 animate-modal-in">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div class="space-y-1 min-w-0">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="text-xs sm:text-sm font-black text-emerald-300">🚀 ${isAr ? 'دفعة واردة مباشرة من أداة سايرو' : 'Direct Batch from SAYRØ Bridge'}</span>
                    ${matchBadge}
                  </div>
                  <p class="text-[11px] text-zinc-300 leading-relaxed">
                    ${b.title ? `<b class="text-white">${escapeHTML(b.title)}</b>${b.season ? ` <span class="text-amber-300 font-bold">(S${b.season === 99 ? 'Final' : b.season})</span>` : ''} • ` : ''}
                    <span class="font-latin text-sky-300">${escapeHTML(b.sourceHost || '')}</span>
                    ${bEps.length ? ` • <b class="text-emerald-300 font-latin">${bEps.length} ${t('episodes')} (${bMin} → ${bMax})</b>` : ''}
                    • <span class="text-zinc-200">${isAr ? 'وضع:' : 'Mode:'} <b>${isAr ? 'تسمية ودمج تلقائي لكل سيرفر' : 'Auto-Name & Merge per Server'}</b></span>
                  </p>
                  ${(() => {
                    const sCounts = {};
                    ownerBatchQueue.forEach(it => {
                      const sn = (it.serverName || '').trim() || detectCleanServerName(it.url, ownerBatchServerName);
                      sCounts[sn] = (sCounts[sn] || 0) + 1;
                    });
                    const sks = Object.keys(sCounts);
                    if (!sks.length) return '';
                    return `<div class="flex flex-wrap items-center gap-1.5 pt-1">${sks.map(sn => `
                      <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#0a0b0f]/90 border border-sky-500/35 text-[10.5px] font-bold text-sky-200">
                        <span>🖥️ ${escapeHTML(sn)} (${sCounts[sn]})</span>
                        <button type="button" data-srv="${escapeHTML(sn)}" onclick="ownerBridgeRemoveServer(this.dataset.srv)" title="${isAr ? 'استبعاد هذا السيرفر' : 'Exclude server'}" class="text-rose-400 hover:text-rose-200 font-black ps-0.5">✕</button>
                      </span>`).join('')}</div>`;
                  })()}
                </div>
                <button type="button" onclick="ownerBridgeDismiss()" class="px-2.5 py-1 rounded-lg bg-white/[0.08] hover:bg-white/15 text-zinc-300 text-[10px] font-bold shrink-0">✕ ${isAr ? 'تجاهل' : 'Dismiss'}</button>
              </div>

              ${b.fromClip && !ownerBatchQueue.length ? `
                <div class="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-100">
                  <span>📋 ${isAr ? `الدفعة كبيرة (${b.expectedCount} حلقة) وتم نسخها تلقائياً في الحافظة — اضغط للصقها وترتيبها:` : `Large batch (${b.expectedCount} eps) copied to clipboard — tap to load:`}</span>
                  <button type="button" onclick="ownerBridgePasteClipboard()" class="px-3 py-1.5 rounded-lg bg-amber-500 text-black font-extrabold text-[11px] active:scale-95">📋 ${isAr ? 'لصق الدفعة الآن' : 'Paste Now'}</button>
                </div>` : ''}

              ${gaps.length ? `
                <div class="p-2.5 rounded-xl bg-amber-500/12 border border-amber-500/30 text-[11px] text-amber-200 font-bold">
                  ⚠️ ${isAr ? `تنبيه: توجد حلقات ناقصة وسط النطاق (${gaps.slice(0, 12).join('، ')}${gaps.length > 12 ? '...' : ''}) — يمكنك الحفظ الآن وإكمالها لاحقاً بوضع الدمج.` : `Missing episodes detected in range: ${gaps.slice(0, 12).join(', ')}`}
                </div>` : ''}

              ${candWorks.length > 1 ? `
                <div class="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                  <span class="text-zinc-400 font-bold">${isAr ? 'اقتراحات مطابقة:' : 'Candidates:'}</span>
                  ${candWorks.map(cw => `
                    <button type="button" data-arg="${escapeHTML(cw.id)}" onclick="ownerBridgeSelectAnime(this.dataset.arg)" class="px-2.5 py-1 rounded-lg border font-bold transition ${cw.id === ownerSelectedAnimeId ? 'accent-bg border-transparent text-white' : 'bg-[#0a0b0f] border-white/12 text-zinc-300 hover:text-white'}">${escapeHTML(loc(cw.title))}</button>
                  `).join('')}
                </div>` : ''}

              <!-- Quick Create Anime from AniList if not in catalog yet -->
              <div class="p-2.5 rounded-xl bg-[#0a0b0f]/80 border border-white/[0.08] space-y-2">
                <span class="text-[10.5px] font-bold text-zinc-400 block">${isAr ? 'الأنمي غير موجود في الكتالوج؟ اجلبه من AniList بضغطة واحدة ثم اعتمد الحلقات:' : 'Anime not in catalog yet? Auto-create from AniList:'}</span>
                <div class="flex flex-col sm:flex-row gap-2">
                  <input id="ob-bridge-anilist-q" type="text" value="${escapeHTML(b.title || b.slug)}" placeholder="${isAr ? 'اسم الأنمي الإنجليزي أو الرومانجي...' : 'English or Romaji title...'}" class="flex-1 bg-[#12141c] border border-white/12 rounded-xl px-3 py-1.5 text-xs text-white" />
                  <button type="button" ${ownerBridgeBusy ? 'disabled' : ''} onclick="ownerBridgeCreateAnimeFromAniList()" class="px-3.5 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-500/40 text-sky-200 text-[11px] font-extrabold shrink-0 active:scale-95">${ownerBridgeBusy ? '...' : (isAr ? '⚡ جلب وإنشاء الأنمي من AniList' : '⚡ Create from AniList')}</button>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2 pt-0.5">
                <button type="button" ${ownerBridgeBusy || !bValid ? 'disabled' : ''} onclick="ownerBridgeCommitAndSync()" class="flex-1 min-w-[200px] py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-black text-xs sm:text-sm font-black shadow-lg active:scale-[0.99]">
                  ${ownerBridgeBusy ? (isAr ? '☁️ جاري الحفظ والمزامنة...' : '☁️ Syncing...') : (isAr ? `🚀 اعتماد وحفظ ومزامنة الكل (${bValid} حلقة) إلى «${matchedObj ? escapeHTML(loc(matchedObj.title)) : ''}»` : `🚀 Approve, Save & Sync All (${bValid} eps)`)}
                </button>
                <button type="button" ${ownerBatchBusy || !ownerBatchQueue.length ? 'disabled' : ''} onclick="ownerBatchFetchMalTitles(false)" class="py-2.5 px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 text-amber-200 text-xs font-extrabold shrink-0 active:scale-95">${ownerBatchBusy ? '...' : (isAr ? '✨ أسماء MAL' : '✨ MAL Titles')}</button>
              </div>
            </div>`;
        })() : '';

        tabHTML = `
          <div class="space-y-4 max-h-[60vh] overflow-y-auto pe-1">
            ${bridgeCardHTML}
            <!-- Smart Anime Picker: Search Input (Right) + Scrollable Dropdown (Left) + Live Suggestions w/ Thumbnails -->
            <div class="p-3 rounded-xl bg-[#0a0b0f] border border-white/[0.08] space-y-2.5">
              <div class="relative">
                <div class="flex items-center gap-2">
                  <!-- Typing Search Box (Right in RTL) -->
                  <div class="relative flex-1 min-w-0 flex items-center bg-[#12141c] border border-white/15 focus-within:border-white/35 rounded-xl px-2.5 transition">
                    <svg class="w-4 h-4 text-zinc-400 shrink-0" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path stroke-linecap="round" d="M20 20l-3.5-3.5" /></svg>
                    <input id="oa-anime-search-inp" type="text" autocomplete="off" value="${escapeHTML(ownerAnimePickerQuery)}" oninput="ownerOnAnimeSearchInput(this.value)" onfocus="ownerOnAnimeSearchInput(this.value, true)" onkeydown="if(event.key==='Escape'){event.stopPropagation();ownerCloseAnimeSuggestions();}" placeholder="${escapeHTML(isAr ? 'ابحث باسم الأنمي (عربي، إنجليزي، معرّب، رومانجي)...' : 'Search anime (AR, EN, Romaji)...')}" class="w-full min-w-0 bg-transparent px-2 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none" />
                    <button type="button" id="oa-anime-search-clear" onclick="ownerClearAnimeSearch()" aria-label="${isAr ? 'مسح البحث' : 'Clear'}" class="${ownerAnimePickerQuery ? '' : 'hidden'} w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-zinc-300 text-[10px] font-bold flex items-center justify-center shrink-0">✕</button>
                  </div>
                  <!-- Scrollable Anime Dropdown (Left of Search in RTL!) -->
                  <select id="oa-anime-sel" onchange="ownerSelectAnimeForEps(this.value)" aria-label="${isAr ? 'تصفح قائمة الأنميات' : 'Browse Anime List'}" class="w-[42%] sm:w-[215px] shrink-0 bg-[#12141c] border border-white/15 rounded-xl px-2.5 py-2 text-xs font-bold text-white truncate">
                    ${allAnimeList.map(a => {
                      const cnt = ((state.animeEpisodes && state.animeEpisodes[a.id]) || []).length;
                      return `<option value="${escapeHTML(a.id)}"${a.id === ownerSelectedAnimeId ? ' selected' : ''}>${escapeHTML(loc(a.title))}${cnt ? ` (${cnt})` : ''}</option>`;
                    }).join('')}
                  </select>
                </div>
                <!-- Live Autocomplete Dropdown with Thumbnails -->
                <div id="oa-anime-suggestions" class="hidden absolute top-full inset-x-0 mt-1.5 z-40 glass-sheet rounded-2xl max-h-72 overflow-y-auto overscroll-contain shadow-2xl border-white/15"></div>
              </div>

              <!-- Currently Selected Anime Mini Preview + Batch/Single Mode Switcher -->
              <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                ${selAnimeObj ? `
                  <div class="flex items-center gap-2.5 min-w-0 flex-1">
                    <div class="w-8 h-11 rounded-lg overflow-hidden shrink-0 border border-white/15 bg-[#181b25]">
                      ${sanitizeURL(selAnimeObj.coverUrl) ? `<img src="${safeAttrURL(selAnimeObj.coverUrl)}" alt="" class="w-full h-full object-cover" />` : `<div class="w-full h-full flex items-center justify-center text-xs">🎬</div>`}
                    </div>
                    <div class="min-w-0">
                      <p class="text-xs font-extrabold text-white truncate">${escapeHTML(loc(selAnimeObj.title, 'ar'))}</p>
                      <p class="text-[10px] text-zinc-400 font-latin truncate">${escapeHTML(loc(selAnimeObj.title, 'en'))} • <span class="${curEps.length ? 'text-emerald-400 font-bold' : ''}">${curEps.length} ${t('episodes')}</span></p>
                    </div>
                  </div>` : '<div class="flex-1"></div>'}
                <div class="inline-flex flex-wrap items-center p-1 rounded-xl bg-[#12141c] border border-white/10 gap-1 shrink-0">
                  <button type="button" onclick="ownerSetAnimePanelMode('batch')" class="px-2.5 py-1.5 rounded-lg text-xs font-extrabold ${isBatchMode ? 'accent-bg text-white' : 'text-zinc-400 hover:text-white'}">⚡ ${isAr ? 'استيراد دفعي' : 'Batch'}</button>
                  <button type="button" onclick="ownerSetAnimePanelMode('single')" class="px-2.5 py-1.5 rounded-lg text-xs font-extrabold ${(!isBatchMode && !isSubsMode) ? 'accent-bg text-white' : 'text-zinc-400 hover:text-white'}">➕ ${isAr ? 'حلقة واحدة' : 'Single'}</button>
                  <button type="button" onclick="ownerSetAnimePanelMode('subs')" class="px-2.5 py-1.5 rounded-lg text-xs font-extrabold ${isSubsMode ? 'bg-emerald-600 text-white' : 'text-emerald-300 hover:text-white'}">💬 ${isAr ? 'الترجمة العربية' : 'AR Subtitles'}</button>
                </div>
              </div>
            </div>

            ${isSubsMode ? `
              <div class="space-y-3.5">
                <div class="p-4 rounded-xl bg-[#0a0b0f] border border-emerald-500/30 space-y-3">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <h4 class="text-xs sm:text-sm font-extrabold text-emerald-300">💬 ${isAr ? 'استوديو الترجمة (.ass / .ssa / .srt / .vtt → WebVTT عربي)' : 'Subtitle Studio (.ass / .ssa / .srt / .vtt → Arabic WebVTT)'}</h4>
                    <span class="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-[10px] font-bold text-emerald-200 font-latin">${ownerSubCues.length} ${isAr ? 'سطر' : 'cues'}</span>
                  </div>
                  <p class="text-[11px] text-zinc-400 leading-relaxed">${isAr ? 'يدعم ملفات الأنمي الشهيرة (.ass و .ssa و .srt و .vtt) مع قراءة تلقائية للترميز العربي، ويحوّلها بضغطة زر إلى ملف .vtt نظيف وجاهز للرفع على GitHub.' : 'Supports .ass, .ssa, .srt, and .vtt with automatic Arabic encoding detection, converting cleanly to RTL WebVTT.'}</p>
                  <div class="flex flex-wrap items-center gap-2">
                    <label class="px-3.5 py-2 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/15 text-xs font-bold text-white cursor-pointer">
                      📂 ${isAr ? 'اختيار ملف (.ass / .srt / .vtt)' : 'Pick File (.ass / .srt / .vtt)'}
                      <input type="file" onchange="ownerHandleSubFileUpload(event)" class="hidden" />
                    </label>
                    <div class="flex items-center gap-1 bg-[#12141c] border border-white/12 rounded-xl px-2.5 py-1.5 text-xs">
                      <span class="text-[10px] text-zinc-400 shrink-0">${isAr ? 'الاسم:' : 'Name:'}</span>
                      <input id="osub-out-name" type="text" dir="ltr" value="${escapeHTML(ownerSubFileName)}" placeholder="reze-1" class="w-28 bg-transparent text-white font-latin font-bold focus:outline-none text-xs" />
                      <span class="text-[10px] text-emerald-400 font-latin font-bold">.vtt</span>
                    </div>
                    <button type="button" onclick="ownerParseSubTextArea()" class="px-3 py-2 rounded-xl bg-white/[0.07] hover:bg-white/15 text-xs font-bold text-zinc-200">🔍 ${isAr ? 'تحليل النص' : 'Parse Text'}</button>
                    <button type="button" onclick="ownerDownloadDirectVtt()" class="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-extrabold text-white">⬇️ ${isAr ? 'تحويل وتحميل .vtt مباشرة' : 'Convert & Download .vtt'}</button>
                    <button type="button" onclick="ownerCopySubPromptForAI()" class="px-3 py-2 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/35 text-xs font-extrabold text-violet-200">✨ ${isAr ? 'نسخ السطور للترجمة بـ Gemini' : 'Copy Cues for Gemini'}</button>
                  </div>
                  ${ownerSubCues.length ? `
                    <div class="p-2.5 rounded-xl bg-[#12141c] border border-amber-500/25 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div class="flex items-center gap-1.5 min-w-0">
                        <span class="font-extrabold text-amber-300">⏱️ ${isAr ? 'ضبط التوقيت (إزاحة بالثواني):' : 'Time-Shift Sync (sec):'}</span>
                        ${ownerSubShiftSec ? `<span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 font-latin font-bold">${ownerSubShiftSec > 0 ? '+' : ''}${ownerSubShiftSec}s</span>` : ''}
                      </div>
                      <div class="flex flex-wrap items-center gap-1">
                        <button type="button" onclick="ownerShiftSubTiming(-2)" class="px-2 py-1 rounded-lg bg-white/[0.07] hover:bg-white/15 font-latin font-bold text-zinc-200">-2s</button>
                        <button type="button" onclick="ownerShiftSubTiming(-0.5)" class="px-2 py-1 rounded-lg bg-white/[0.07] hover:bg-white/15 font-latin font-bold text-zinc-200">-0.5s</button>
                        <input id="osub-shift-sec" type="number" step="0.5" placeholder="±ثانية" dir="ltr" class="w-16 bg-[#0a0b0f] border border-white/15 rounded-lg px-2 py-1 text-center text-white font-latin text-xs" />
                        <button type="button" onclick="ownerShiftSubTiming()" class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-extrabold">${isAr ? 'تطبيق' : 'Apply'}</button>
                        <button type="button" onclick="ownerShiftSubTiming(0.5)" class="px-2 py-1 rounded-lg bg-white/[0.07] hover:bg-white/15 font-latin font-bold text-zinc-200">+0.5s</button>
                        <button type="button" onclick="ownerShiftSubTiming(2)" class="px-2 py-1 rounded-lg bg-white/[0.07] hover:bg-white/15 font-latin font-bold text-zinc-200">+2s</button>
                      </div>
                    </div>` : ''}
                  <textarea id="osub-raw-inp" rows="4" dir="ltr" placeholder="1\n00:00:05,000 --> 00:00:08,200\nHello world..." class="w-full bg-[#12141c] border border-white/10 rounded-xl p-2.5 text-[11px] text-zinc-200 font-latin">${escapeHTML(ownerSubRawText)}</textarea>
                  ${ownerSubCues.length ? `
                    <div class="pt-2 border-t border-white/[0.08] space-y-2">
                      <label class="text-[11px] font-bold text-violet-300 block">${isAr ? 'الصق السطور العربية المترجمة هنا (بصيغة [1] النص العربي) لتجميع ملف .vtt النهائي:' : 'Paste numbered Arabic cues here ([1] Arabic text) to assemble final .vtt:'}</label>
                      <textarea id="osub-ar-paste" rows="4" placeholder="[1] مرحباً بك...&#10;[2] لنبدأ..." class="w-full bg-[#12141c] border border-violet-500/25 rounded-xl p-2.5 text-xs text-white">${escapeHTML(ownerSubTranslatedPaste)}</textarea>
                      <button type="button" onclick="ownerAssembleTranslatedVtt()" class="w-full py-2.5 rounded-xl accent-bg text-white text-xs font-extrabold">🎉 ${isAr ? 'تجميع وتحميل ملف الترجمة العربية (.vtt)' : 'Assemble & Download Arabic .vtt'}</button>
                    </div>` : ''}
                </div>

                <div class="p-4 rounded-xl bg-[#0a0b0f] border border-sky-500/30 space-y-3">
                  <h4 class="text-xs sm:text-sm font-extrabold text-sky-300">🔗 ${isAr ? 'ربط ملفات الترجمة العربية لجميع حلقات هذا الأنمي دفعة واحدة (يعمل تلقائياً مع AniSrc!)' : 'Bulk Attach Arabic Subtitle URLs to All Episodes (Auto-Works with AniSrc!)'}</h4>
                  <p class="text-[11px] text-zinc-400 leading-relaxed">${isAr ? 'بعد رفع ملفاتك (مثلاً aot-1.vtt, aot-2.vtt...) في مجلد /subs على GitHub Pages، ضع الرابط هنا مع {n} مكان رقم الحلقة وسيعمل لكل زوار سايرو تلقائياً وتُفعّل شارة (عربي ✓).' : 'Host your .vtt files (e.g. GitHub Pages /subs/) and enter the pattern with {n} for the episode number.'}</p>
                  <input id="osub-bulk-pat" type="url" dir="ltr" value="${escapeHTML(ownerSubBulkPattern)}" placeholder="https://rhmdan927-pixe.github.io/sayro/subs/aot-{n}.vtt" class="w-full bg-[#12141c] border border-sky-500/25 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                  <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 items-center">
                    <div class="flex items-center gap-1.5 text-xs text-zinc-300"><span>${isAr ? 'من:' : 'From:'}</span><input id="osub-bulk-from" type="number" min="1" value="${ownerSubBulkFrom}" class="w-full bg-[#12141c] border border-white/10 rounded-lg px-2 py-1.5 text-white font-latin text-center" /></div>
                    <div class="flex items-center gap-1.5 text-xs text-zinc-300"><span>${isAr ? 'إلى:' : 'To:'}</span><input id="osub-bulk-to" type="number" min="1" value="${ownerSubBulkTo}" class="w-full bg-[#12141c] border border-white/10 rounded-lg px-2 py-1.5 text-white font-latin text-center" /></div>
                    <button type="button" onclick="ownerApplyBulkSubtitlePattern()" class="col-span-2 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-black text-xs font-extrabold active:scale-95">☁️ ${isAr ? 'ربط الترجمة للجميع + تفعيل (عربي ✓)' : 'Bind Subtitles & Tag AR ✓'}</button>
                  </div>
                </div>
              </div>
            ` : (isBatchMode ? batchPanelHTML : singlePanelHTML)}

            <div class="space-y-1.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h5 class="text-xs font-bold text-zinc-400">${isAr ? 'الحلقات المضافة لهذا الأنمي:' : 'Episodes for this anime:'} (${curEps.length})</h5>
                ${curEps.length ? `
                  <div class="flex items-center gap-1.5">
                    <button type="button" ${ownerBatchBusy ? 'disabled' : ''} onclick="ownerBatchFetchMalTitles(true)" class="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-200 text-[10px] font-extrabold">${ownerBatchBusy ? '...' : (isAr ? '✨ جلب أسماء الكل من MAL' : '✨ Fill MAL Titles')}</button>
                    ${ownerBatchConfirmClearAll ? `
                      <button type="button" data-arg="${escapeHTML(ownerSelectedAnimeId)}" onclick="ownerConfirmClearAllAnimeEps(this.dataset.arg)" class="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-extrabold">${isAr ? 'تأكيد حذف الكل' : 'Confirm Clear'}</button>
                      <button type="button" onclick="ownerRequestClearAllAnimeEps()" class="px-2 py-1 rounded-lg bg-white/10 text-zinc-300 text-[10px] font-bold">${isAr ? 'إلغاء' : 'Cancel'}</button>
                    ` : `
                      <button type="button" onclick="ownerRequestClearAllAnimeEps()" class="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[10px] font-bold">🗑 ${isAr ? 'حذف الكل' : 'Clear All'}</button>
                    `}
                  </div>` : ''}
              </div>
              ${curEps.length ? curEps.map(ep => `
                <div class="flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#0a0b0f] border border-white/[0.06] text-xs">
                  <div class="min-w-0">
                    <span class="font-bold text-white truncate block">${t('episode')} ${escapeHTML(ep.number)}${ep.title ? ' — ' + escapeHTML(ep.title) : ''}</span>
                    <span class="text-[10px] text-zinc-400 font-latin">${(ep.servers || []).length} ${t('serversLbl')} • ${Array.from(new Set((ep.servers || []).flatMap(s => (s.qualities || []).map(q => q.label)))).join(', ')}</span>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" data-anime-id="${escapeHTML(ownerSelectedAnimeId)}" data-ep-id="${escapeHTML(ep.id)}" onclick="ownerEditAnimeEpisode(this.dataset.animeId, this.dataset.epId)" class="px-2.5 py-1 rounded-lg bg-[#181b25] text-zinc-200 text-[11px] font-bold">${t('editWork')}</button>
                    <button type="button" data-anime-id="${escapeHTML(ownerSelectedAnimeId)}" data-ep-id="${escapeHTML(ep.id)}" onclick="ownerDeleteAnimeEpisode(this.dataset.animeId, this.dataset.epId)" class="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-300 text-xs font-bold">🗑</button>
                  </div>
                </div>`).join('') : `<p class="text-xs text-zinc-500 text-center py-3">—</p>`}
            </div>
          </div>`;
      } else if (ownerTab === 'chapters') {
        const isAr = state.lang === 'ar';
        const printWorks = allIncludingHidden.filter(m => m.format !== 'anime');
        const mb = pendingMangaBridge;
        const mbTargetId = (mb && mb.matchedMangaId) || '';
        const mbLang = (mb && mb.lang === 'en') ? 'en' : 'ar';
        const existingForTargetSet = new Set(
          mbTargetId ? allCh.filter(c => c.mangaId === mbTargetId && (c.lang || 'ar') === mbLang).map(c => Number(c.number)) : []
        );
        const mbChs = (mb && Array.isArray(mb.chapters)) ? mb.chapters : [];
        const mbReadyCount = mbChs.filter(c => c.selected && !(ownerMangaSkipExisting && existingForTargetSet.has(Number(c.number)))).length;
        const sampleThumb = (mbChs[0] && mbChs[0].pages && mbChs[0].pages[0]) || '';

        const mangaIdsWithCh = Array.from(new Set(allCh.map(c => c.mangaId)));
        const filteredAllCh = (ownerChFilterMangaId === 'all' ? allCh : allCh.filter(c => c.mangaId === ownerChFilterMangaId))
          .slice().sort((a, b) => (a.mangaId === b.mangaId ? Number(b.number) - Number(a.number) : String(a.mangaId).localeCompare(String(b.mangaId))));

        tabHTML = `
          <div class="space-y-4">
            <!-- 1. Bulk Arabic Manga Safari Bookmarklet Bridge Card -->
            <div class="p-4 rounded-2xl bg-[#0a0b0f] border border-emerald-500/30 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <div class="min-w-0">
                  <h3 class="text-xs sm:text-sm font-extrabold text-emerald-300">📚 ${isAr ? 'أداة سحب جميع فصول المانجا دفعة واحدة لسفاري (Bookmarklet)' : 'Bulk Manga Chapter Extractor (Safari Bookmarklet)'}</h3>
                  <p class="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">${isAr
                    ? 'افتح صفحة المانجا الرئيسية في مانجا ليك أو روكس مانجا أو مانجا ستارز أو أزورا ← اضغط الأداة في سفاري ← تسحب كل الفصول بالترتيب وتنقلها هنا للنشر بضغطة واحدة!'
                    : 'Open any manga main page in Safari → tap the bookmarklet → pulls all chapters sorted & sends them here for 1-tap cloud publish!'}</p>
                </div>
                <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button type="button" onclick="ownerCopyMangaBookmarklet()" class="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-[11px] font-extrabold active:scale-95">📋 ${isAr ? 'نسخ كود أداة المانجا' : 'Copy Manga Bookmarklet'}</button>
                  <button type="button" onclick="ownerPasteMangaBridgeFromClipboard()" class="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/35 text-sky-200 text-[11px] font-extrabold active:scale-95">📥 ${isAr ? 'لصق حزمة من الحافظة' : 'Paste Batch'}</button>
                  <button type="button" onclick="ownerToggleMangaBmGuide()" class="px-2.5 py-1.5 rounded-lg bg-white/[0.07] hover:bg-white/15 border border-white/10 text-zinc-200 text-[11px] font-bold">${ownerMangaBmGuideOpen ? (isAr ? 'إخفاء الشرح' : 'Hide') : (isAr ? '📖 التثبيت' : '📖 Setup')}</button>
                </div>
              </div>

              ${ownerMangaBmCodeVisible ? `<textarea id="omgb-code-ta" readonly dir="ltr" rows="3" onclick="this.select()" class="w-full bg-[#12141c] border border-emerald-500/30 rounded-xl p-2 text-[10px] text-emerald-200 font-latin">${escapeHTML(SAYRO_MANGA_BOOKMARKLET)}</textarea>` : ''}

              ${ownerMangaBmGuideOpen ? `
                <ol class="text-[11px] text-zinc-300 space-y-1.5 pt-2 border-t border-white/[0.08] list-decimal list-inside leading-relaxed">
                  <li>${isAr ? 'اضغط <b>«📋 نسخ كود أداة المانجا»</b> بالأعلى.' : 'Tap <b>Copy Manga Bookmarklet</b> above.'}</li>
                  <li>${isAr ? 'في <b>Safari</b> احفظ أي صفحة في المفضلة باسم <b>📚 سحب مانجا سايرو</b>.' : 'Bookmark any page in Safari as <b>📚 SAYRØ Manga</b>.'}</li>
                  <li>${isAr ? 'اضغط مطوّلاً على الإشارة ← <b>تحرير</b> ← امسح العنوان والصق الكود المنسوخ (يبدأ بـ <span class="font-latin text-emerald-300">javascript:</span>) ← <b>تم</b>.' : 'Edit bookmark → replace URL with copied code → Done.'}</li>
                  <li>${isAr ? 'افتح <b>صفحة المانجا الرئيسية</b> (التي فيها قائمة الفصول) في مانجا ليك أو روكس مانجا أو مانجا ستارز ← اضغط شريط العنوان ← اختر <b>📚 سحب مانجا سايرو</b> ← اضغط <b>«⚡ سحب كل الفصول»</b> ← ثم <b>«🚀 إرسال لسايرو»</b>!' : 'Open the manga main page → tap address bar → run <b>📚 SAYRØ Manga</b> → pull all chapters → Send to SAYRØ!'}</li>
                </ol>
              ` : ''}

              ${(!mb || !mbChs.length) ? `
                <div class="p-3 rounded-xl bg-[#12141c] border border-sky-500/30 space-y-2">
                  <div class="flex items-center justify-between gap-2 text-[11px]">
                    <span class="font-extrabold text-sky-300">📋 ${isAr ? 'لصق حزمة المانجا يدوياً (مثالي للآيفون — يتجهّز تلقائياً فور اللصق):' : 'Direct Paste Box (Auto-parses on iOS Paste):'}</span>
                    ${mb ? `<button type="button" onclick="ownerDismissMangaBridge()" class="text-rose-300 font-bold">✕</button>` : ''}
                  </div>
                  <div class="flex gap-2 items-stretch">
                    <textarea id="omgb-direct-paste" rows="2" dir="ltr" onpaste="var _el=this;setTimeout(function(){if(_el.value&&_el.value.trim().length>20)ownerLoadMangaBridgeFromText(_el.value);},80);" placeholder="${escapeHTML(isAr ? 'اضغط هنا ثم اختر «لصق» من الآيفون (SAYRO_MANGA_V1:...)' : 'Tap here and Paste (SAYRO_MANGA_V1:...)')}" class="flex-1 bg-[#0a0b0f] border border-sky-400/35 focus:border-emerald-400 rounded-xl p-2 text-xs text-white font-latin focus:outline-none"></textarea>
                    <button type="button" onclick="ownerLoadMangaBridgeFromText(document.getElementById('omgb-direct-paste')?.value)" class="px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shrink-0 active:scale-95">${isAr ? 'تجهيز' : 'Load'}</button>
                  </div>
                </div>
              ` : ''}

              ${(mb && mbChs.length) ? `
                <div class="p-3.5 rounded-xl bg-[#12141c] border border-emerald-500/40 space-y-3 animate-modal-in">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="min-w-0">
                      <h4 class="text-xs sm:text-sm font-extrabold text-white truncate">🚀 ${isAr ? `حزمة واردة: ${escapeHTML(mb.title || mb.slug || 'مانجا')}` : `Incoming Batch: ${escapeHTML(mb.title || mb.slug || 'Manga')}`}</h4>
                      <p class="text-[10.5px] text-zinc-400">${escapeHTML(mb.sourceHost || '')} • ${isAr ? `${mbChs.length} فصل جاهز` : `${mbChs.length} chapters`}</p>
                    </div>
                    <button type="button" onclick="ownerDismissMangaBridge()" class="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[11px] font-bold">✕ ${isAr ? 'إلغاء' : 'Clear'}</button>
                  </div>
                  ${`
                    <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <select onchange="ownerSetMangaBridgeTarget(this.value)" class="sm:col-span-2 bg-[#0a0b0f] border ${mbTargetId ? 'border-emerald-500/40' : 'border-amber-500/50'} rounded-xl px-3 py-2 text-xs font-bold text-white">
                        <option value="">${isAr ? '— اختر المانجا / المانهوا في سايرو —' : '— Select Target Manga/Manhwa —'}</option>
                        ${printWorks.map(m => `<option value="${escapeHTML(m.id)}"${m.id === mbTargetId ? ' selected' : ''}>${escapeHTML(loc(m.title))} (${escapeHTML(loc(m.title, 'en'))})</option>`).join('')}
                      </select>
                      <select onchange="ownerSetMangaBridgeLang(this.value)" class="bg-[#0a0b0f] border border-white/15 rounded-xl px-3 py-2 text-xs font-bold text-white">
                        <option value="ar"${mbLang === 'ar' ? ' selected' : ''}>${isAr ? '🇸🇦 عربي مترجم' : 'Arabic (AR)'}</option>
                        <option value="en"${mbLang === 'en' ? ' selected' : ''}>${isAr ? '🌐 إنجليزي Raw' : 'English Raw'}</option>
                      </select>
                    </div>

                    <div class="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <label class="inline-flex items-center gap-1.5 text-zinc-200 font-bold cursor-pointer">
                        <input type="checkbox" ${ownerMangaSkipExisting ? 'checked' : ''} onchange="ownerToggleMangaBridgeSkipExisting(this.checked)" class="accent-emerald-500" />
                        <span>${isAr ? 'تخطي الفصول الموجودة مسبقاً تلقائياً' : 'Auto-skip already existing chapters'}</span>
                      </label>
                      <div class="flex items-center gap-1.5">
                        <button type="button" onclick="ownerSelectAllMangaBridgeChapters(true)" class="px-2 py-1 rounded bg-white/[0.07] text-zinc-200 font-bold">${isAr ? 'تحديد الكل' : 'All'}</button>
                        <button type="button" onclick="ownerSelectAllMangaBridgeChapters(false)" class="px-2 py-1 rounded bg-white/[0.07] text-zinc-400 font-bold">${isAr ? 'إلغاء الكل' : 'None'}</button>
                      </div>
                    </div>

                    ${sampleThumb ? `
                      <div class="flex items-center gap-2.5 p-2 rounded-xl bg-[#0a0b0f] border border-white/[0.07]">
                        <img src="${safeAttrURL(sampleThumb)}" referrerpolicy="no-referrer" alt="" class="w-10 h-14 rounded-lg object-cover bg-[#181b25] shrink-0" />
                        <div class="text-[11px] text-zinc-300 leading-snug">
                          <span class="font-bold text-emerald-300 block">${isAr ? 'معاينة أول صفحة داخل سايرو (مع no-referrer):' : 'Sample page preview inside SAYRØ:'}</span>
                          <span class="text-zinc-400">${isAr ? 'إذا ظهرت الصورة بوضوح فستعمل جميع الصفحات بسلاسة لجميع القراء.' : 'If the thumbnail loads cleanly, readers will view all pages smoothly.'}</span>
                        </div>
                      </div>` : ''}

                    <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-48 overflow-y-auto pe-1">
                      ${mbChs.map((ch, idx) => {
                        const alreadyExists = ownerMangaSkipExisting && existingForTargetSet.has(Number(ch.number));
                        return `
                          <label class="flex items-center gap-2 p-2 rounded-lg bg-[#0a0b0f] border ${alreadyExists ? 'border-amber-500/25 opacity-50' : (ch.selected ? 'border-emerald-500/35' : 'border-white/[0.06] opacity-55')} text-[11px] cursor-pointer">
                            <input type="checkbox" ${ch.selected && !alreadyExists ? 'checked' : ''} ${alreadyExists ? 'disabled' : ''} onchange="ownerToggleMangaBridgeChapter(${idx})" class="accent-emerald-500 shrink-0" />
                            <span class="truncate font-bold text-white">${t('chapter')} ${escapeHTML(ch.number)}${ch.title ? ` — ${escapeHTML(ch.title)}` : ''}</span>
                            <span class="ms-auto text-[10px] ${alreadyExists ? 'text-amber-300' : 'text-emerald-400'} font-latin shrink-0">${alreadyExists ? (isAr ? 'موجود' : 'Exists') : `${ch.pages.length}p`}</span>
                          </label>`;
                      }).join('')}
                    </div>

                    <div id="omgb-pub-wrap" class="hidden w-full h-2 rounded-full bg-white/10 overflow-hidden">
                      <div id="omgb-pub-fill" class="h-full bg-emerald-500 transition-all duration-200" style="width:0%"></div>
                    </div>
                    <p id="omgb-pub-status" class="text-[11px] font-bold text-emerald-300"></p>

                    <button type="button" ${ownerMangaBridgeBusy || !mbReadyCount || !mbTargetId ? 'disabled' : ''} onclick="ownerPublishMangaBridgeQueue()" class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white text-xs sm:text-sm font-extrabold shadow active:scale-[0.98] transition">
                      ${ownerMangaBridgeBusy
                        ? (isAr ? '⏳ جاري النشر والمزامنة السحابية...' : '⏳ Publishing to Cloud...')
                        : `☁️ ${isAr ? `اعتماد ونشر الفصول المحددة للجميع (${mbReadyCount} فصل)` : `Publish Selected Chapters (${mbReadyCount})`}`}
                    </button>
                  `}
                </div>
              ` : ''}
            </div>

            <!-- 2. Manual Single Chapter Upload (PDF / Images / URLs) -->
            <div class="p-4 rounded-xl bg-[#0a0b0f] border border-white/[0.08] space-y-3">
              <h4 class="text-xs font-extrabold text-zinc-300">📤 ${isAr ? 'رفع فصل يدوي (PDF أو صور أو روابط)' : 'Manual Single Chapter Upload'}</h4>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select id="och-manga" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-white">${printWorks.map(m => `<option value="${escapeHTML(m.id)}">${escapeHTML(loc(m.title))}</option>`).join('')}</select>
                <input id="och-num" type="number" step="0.5" value="1" placeholder="Ch #" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                <select id="och-lang" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-white">
                  <option value="ar">${t('langArOpt')}</option>
                  <option value="en">${t('langEnOpt')}</option>
                </select>
              </div>
              <input id="och-title" type="text" placeholder="Chapter Title (optional)" class="w-full bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
              <input type="file" accept="application/pdf,.pdf,image/*" multiple onchange="handleOwnerChFiles(event)" class="w-full text-xs text-zinc-300 file:me-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#181b25] file:text-white" />
              <div id="och-pdf-range" class="hidden grid-cols-2 gap-2">
                <input id="och-from" type="number" min="1" value="1" class="bg-[#12141c] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white" />
                <input id="och-to" type="number" min="1" value="25" class="bg-[#12141c] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white" />
              </div>
              <textarea id="och-urls" rows="2" placeholder="Or paste image URLs (one per line)..." class="w-full bg-[#12141c] border border-white/10 rounded-xl p-2.5 text-xs text-white font-latin"></textarea>
              <p id="och-status" class="text-[11px] text-emerald-400 font-semibold"></p>
              <div id="och-progress-wrap" class="hidden w-full h-2 rounded-full bg-white/10 overflow-hidden">
                <div id="och-progress-fill" class="h-full accent-bg transition-all duration-200" style="width:0%"></div>
              </div>
              <button type="button" id="och-save-btn" onclick="saveOwnerChapter()" class="w-full py-2.5 rounded-xl accent-bg text-white text-xs font-extrabold active:scale-[0.98] transition">${isAr ? 'حفظ الفصل ورفعه للسحابة ☁️' : 'Save & Publish Chapter ☁️'}</button>
            </div>

            <!-- 3. Existing Chapters List with Per-Manga Filter -->
            <div class="space-y-2">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <select onchange="ownerSetChFilterManga(this.value)" class="bg-[#0a0b0f] border border-white/10 rounded-xl px-3 py-1.5 text-xs font-bold text-white">
                  <option value="all"${ownerChFilterMangaId === 'all' ? ' selected' : ''}>${isAr ? `كل الفصول (${allCh.length})` : `All Chapters (${allCh.length})`}</option>
                  ${mangaIdsWithCh.map(mid => {
                    const mw = allIncludingHidden.find(x => x.id === mid);
                    const cnt = allCh.filter(c => c.mangaId === mid).length;
                    return `<option value="${escapeHTML(mid)}"${ownerChFilterMangaId === mid ? ' selected' : ''}>${escapeHTML(mw ? loc(mw.title) : mid)} (${cnt})</option>`;
                  }).join('')}
                </select>
                ${ownerChFilterMangaId !== 'all' ? `<button type="button" data-arg="${escapeHTML(ownerChFilterMangaId)}" onclick="ownerDeleteAllChaptersForManga(this.dataset.arg)" class="px-2.5 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-[11px] font-bold">🗑️ ${isAr ? 'حذف كل فصول هذا العمل' : 'Delete All for Work'}</button>` : ''}
              </div>
              <div class="space-y-1.5 max-h-60 overflow-y-auto pe-1">
                ${filteredAllCh.slice(0, 120).map(c => {
                  const isCloud = Boolean(c.cloudSynced || cloudSyncedChapterIds.has(c.id));
                  const mw = allIncludingHidden.find(x => x.id === c.mangaId);
                  return `<div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0a0b0f] border ${isCloud ? 'border-emerald-500/20' : 'border-amber-500/35'} text-xs">
                    <div class="min-w-0 flex-1 flex items-center gap-2">
                      <span class="shrink-0 px-1.5 py-0.5 rounded text-[9px] font-extrabold ${isCloud ? 'bg-emerald-500/15 text-emerald-300' : 'bg-amber-500/15 text-amber-300'}">${isCloud ? '☁️ ' + (isAr ? 'متزامن' : 'Cloud') : '📱 ' + (isAr ? 'محلي فقط' : 'Local')}</span>
                      <span class="truncate">${escapeHTML(mw ? loc(mw.title) : c.mangaId)} — ${t('chapter')} ${c.number} (${(c.lang || 'ar').toUpperCase()}, ${c.pageCount || (c.pages && c.pages.length) || 0}p)</span>
                    </div>
                    <div class="flex items-center gap-1.5 shrink-0">
                      ${!isCloud ? `<button type="button" data-arg="${escapeHTML(c.id)}" onclick="resyncOwnerChapter(this.dataset.arg)" class="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 text-[10px] font-extrabold active:scale-95">☁️ ${isAr ? 'رفع' : 'Sync'}</button>` : ''}
                      <button type="button" data-arg="${escapeHTML(c.id)}" onclick="deleteOwnerChapter(this.dataset.arg)" class="text-rose-400 hover:bg-rose-500/15 rounded-lg font-bold px-2 py-1">✕</button>
                    </div>
                  </div>`;
                }).join('')}
              </div>
            </div>
          </div>`;
      } else if (ownerTab === 'subscriptions') {
        const isAr = state.lang === 'ar';
        const now = Date.now();
        const codes = ownerSubsAdminState.codes || [];
        const subs = ownerSubsAdminState.subs || [];
        const unusedCodes = codes.filter(c => !c.used);
        const usedCodes = codes.filter(c => c.used);
        const activeSubs = subs.filter(s => {
          if (!s || s.plan !== 'plus') return false;
          let actMs = 0;
          if (s.activatedAtTs && typeof s.activatedAtTs.toMillis === 'function') actMs = s.activatedAtTs.toMillis();
          else if (s.activatedAtTs && typeof s.activatedAtTs.seconds === 'number') actMs = s.activatedAtTs.seconds * 1000;
          const d = Number(s.durationDays || 0);
          return actMs > 0 && d > 0 && (actMs + d * 86400000) > now;
        });
        const shownCodes = ownerSubsAdminState.filter === 'used' ? usedCodes : (ownerSubsAdminState.filter === 'all' ? codes : unusedCodes);
        const needsRuleWarn = Boolean(ownerSubsAdminState.error && String(ownerSubsAdminState.error).includes('permission'));
        const lastGenTxt = (ownerSubsAdminState.lastGenerated || []).join('\n');

        tabHTML = `
          <div class="space-y-4 text-xs">
            <div class="p-4 rounded-2xl bg-gradient-to-br from-amber-500/15 via-[#0e1017] to-rose-500/15 border border-amber-400/35 flex flex-wrap items-center justify-between gap-3">
              <div class="space-y-0.5">
                <h3 class="text-sm sm:text-base font-black text-white">💎 ${isAr ? 'إدارة اشتراكات سايرو+ وأكواد التفعيل' : 'SAYRØ+ Subscriptions & Redeem Codes'}</h3>
                <p class="text-[11px] text-zinc-400">${isAr ? '10 حلقات مجانية لكل حساب موثّق • أكواد مشفّرة محمية على سيرفر Firestore' : '10 free episodes per verified account • Server-verified redeem codes'}</p>
              </div>
              <div class="flex flex-wrap gap-1.5">
                <button type="button" onclick="ownerToggleSubscriptionsEnabled()" class="px-3.5 py-2 rounded-xl text-xs font-black active:scale-95 ${state.subscriptionsEnabled !== false ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-800 border border-white/15 text-zinc-300'}">${state.subscriptionsEnabled !== false ? (isAr ? '🟢 نظام الاشتراك: مفعّل' : '🟢 Paywall: ON') : (isAr ? '⚪ نظام الاشتراك: متوقف' : '⚪ Paywall: OFF')}</button>
                <button type="button" onclick="loadOwnerSubscriptionsAdmin(true)" class="px-3 py-2 rounded-xl bg-white/[0.08] hover:bg-white/15 text-white font-bold active:scale-95">🔄</button>
              </div>
            </div>

            ${needsRuleWarn ? `
              <div class="p-3.5 rounded-xl bg-amber-500/12 border border-amber-400/35 text-amber-100 leading-relaxed">
                <p class="font-extrabold">⚠️ ${isAr ? 'انشر ملف firestore.rules الجديد لنسخة v99 في Firebase Console لتفعيل مجموعتي subscriptions وredeemCodes!' : 'Publish the new v99 firestore.rules in Firebase Console to activate subscriptions & redeemCodes!'}</p>
              </div>` : ''}

            <!-- KPIs -->
            <div class="grid grid-cols-3 gap-2.5">
              <div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-amber-400/25 text-center">
                <p class="text-xl font-black text-amber-300 font-latin">${activeSubs.length}</p>
                <p class="text-[10.5px] text-zinc-400 font-bold">${isAr ? 'مشترك نشط الآن' : 'Active Plus'}</p>
              </div>
              <div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-emerald-400/25 text-center">
                <p class="text-xl font-black text-emerald-300 font-latin">${unusedCodes.length}</p>
                <p class="text-[10.5px] text-zinc-400 font-bold">${isAr ? 'كود جاهز للبيع' : 'Unused Codes'}</p>
              </div>
              <div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-sky-400/25 text-center">
                <p class="text-xl font-black text-sky-300 font-latin">${usedCodes.length}</p>
                <p class="text-[10.5px] text-zinc-400 font-bold">${isAr ? 'كود تم تفعيله' : 'Redeemed'}</p>
              </div>
            </div>

            <!-- Dual WhatsApp & Telegram + Optional Store & Channel Links -->
            <div class="p-4 rounded-2xl bg-[#0a0b0f] border border-white/[0.08] space-y-3">
              <h4 class="font-extrabold text-white">💬 ${isAr ? 'روابط الاشتراك (واتساب بيزنس + بوت تليجرام + المتجر) ووضع المترجم' : 'Subscription Links (WhatsApp + Telegram Bot + Store)'}</h4>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div class="space-y-1">
                  <label for="osub-wa-url" class="text-[10.5px] font-bold text-emerald-300 block">💬 ${isAr ? 'واتساب بيزنس (اكتب الرقم 05xxxxxxxx أو رابط wa.me):' : 'WhatsApp Business (number or wa.me link):'}</label>
                  <input id="osub-wa-url" type="text" dir="ltr" value="${escapeHTML(state.subscriptionWhatsappUrl || '')}" placeholder="https://wa.me/9665xxxxxxxx" class="w-full bg-[#12141c] border border-emerald-500/25 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                </div>
                <div class="space-y-1">
                  <label for="osub-tg-url" class="text-[10.5px] font-bold text-sky-300 block">✈️ ${isAr ? 'بوت أو حساب تليجرام (اكتب @اليوزر أو رابط t.me):' : 'Telegram Bot / Account (@user or t.me link):'}</label>
                  <input id="osub-tg-url" type="text" dir="ltr" value="${escapeHTML(state.subscriptionTelegramUrl || '')}" placeholder="https://t.me/SayroPlusBot" class="w-full bg-[#12141c] border border-sky-500/25 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                </div>
                <div class="space-y-1">
                  <label for="osub-ch-url" class="text-[10.5px] font-bold text-zinc-400 block">📢 ${isAr ? 'رابط قناة تليجرام الرسمية (اختياري لبناء الثقة):' : 'Official Telegram Channel (optional):'}</label>
                  <input id="osub-ch-url" type="text" dir="ltr" value="${escapeHTML(state.subscriptionChannelUrl || '')}" placeholder="https://t.me/sayro_official" class="w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                </div>
                <div class="space-y-1">
                  <label for="osub-store-url" class="text-[10.5px] font-bold text-zinc-400 block">🛒 ${isAr ? 'رابط متجر سلة الإلكتروني (اختياري للمستقبل):' : 'Online Store URL e.g. Salla (optional):'}</label>
                  <input id="osub-store-url" type="url" dir="ltr" value="${escapeHTML(state.subscriptionStoreUrl || '')}" placeholder="https://salla.sa/sayro" class="w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                </div>
              </div>
              <div class="space-y-1">
                <label for="osub-store-note" class="text-[10.5px] font-bold text-zinc-400 block">📝 ${isAr ? 'ملاحظة قصيرة أسفل أزرار الاشتراك (اختياري):' : 'Short payment note under buttons (optional):'}</label>
                <input id="osub-store-note" type="text" value="${escapeHTML(state.subscriptionStoreNote || '')}" placeholder="${isAr ? 'مثال: الدفع متاح عبر STC Pay و Urpay وبرق — تسليم فوري للكود' : 'e.g. Pay via STC Pay / Urpay / Barq — instant code delivery'}" class="w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-xs text-white" />
              </div>
              <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button type="button" onclick="ownerToggleMangaTranslatorEnabled()" class="px-3 py-1.5 rounded-xl border text-[11px] font-bold active:scale-95 ${state.mangaTranslatorEnabled ? 'bg-violet-500/20 border-violet-400/40 text-violet-200' : 'bg-white/[0.05] border-white/10 text-zinc-300'}">${state.mangaTranslatorEnabled ? (isAr ? '✨ مترجم المانجا AI: مفتوح للقرّاء' : '✨ AI Translator: Enabled') : (isAr ? '⏳ مترجم المانجا AI: وضع «قريباً» (موصى به)' : '⏳ AI Translator: Coming Soon')}</button>
                <button type="button" onclick="ownerSaveSubscriptionSettings()" class="px-4 py-2 rounded-xl accent-bg text-white text-xs font-extrabold active:scale-95">${isAr ? 'حفظ ومزامنة الإعدادات' : 'Save & Sync'}</button>
              </div>
            </div>

            <!-- Bulk Redeem Code Generator (Clearly Labeled!) -->
            <div class="p-4 rounded-2xl bg-[#0a0b0f] border border-emerald-500/25 space-y-3">
              <h4 class="font-extrabold text-emerald-300">⚡ ${isAr ? 'توليد أكواد تفعيل جديدة' : 'Generate New Activation Codes'}</h4>
              <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 items-end">
                <div class="space-y-1">
                  <label for="osub-gen-days" class="text-[10px] font-bold text-zinc-400 block">${isAr ? 'الباقة والمدة:' : 'Plan & Duration:'}</label>
                  <select id="osub-gen-days" class="w-full bg-[#12141c] border border-white/15 rounded-xl px-2.5 py-2 text-xs font-bold text-white">
                    <option value="30">${isAr ? 'شهر — 30 يوم (15.99 ر.س)' : '1 Month — 30d (15.99)'}</option>
                    <option value="90">${isAr ? '3 أشهر — 90 يوم (39.99 ر.س)' : '3 Months — 90d (39.99)'}</option>
                    <option value="180">${isAr ? '6 أشهر — 180 يوم (69.99 ر.س)' : '6 Months — 180d (69.99)'}</option>
                    <option value="365">${isAr ? 'سنة — 365 يوم' : '1 Year — 365d'}</option>
                    <option value="7">${isAr ? 'أسبوع هدية — 7 أيام' : '7-Day Gift'}</option>
                  </select>
                </div>
                <div class="space-y-1">
                  <label for="osub-gen-count" class="text-[10px] font-bold text-zinc-400 block">${isAr ? 'عدد الأكواد (1–50):' : 'How many codes (1–50):'}</label>
                  <input id="osub-gen-count" type="number" min="1" max="50" value="10" class="w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                </div>
                <div class="col-span-2 sm:col-span-1 space-y-1">
                  <label for="osub-gen-note" class="text-[10px] font-bold text-zinc-400 block">${isAr ? 'وسم الدفعة (ملاحظة لك فقط):' : 'Batch note (for you):'}</label>
                  <input id="osub-gen-note" type="text" placeholder="${isAr ? 'مثال: مبيعات واتساب يناير' : 'e.g. WhatsApp Jan'}" class="w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-xs text-white" />
                </div>
                <button type="button" onclick="ownerGenerateRedeemCodes()" class="col-span-2 sm:col-span-1 py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-black active:scale-95">⚡ ${isAr ? 'توليد وحفظ' : 'Generate'}</button>
              </div>
              ${lastGenTxt ? `
                <div class="p-3 rounded-xl bg-emerald-500/10 border border-emerald-400/30 space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-extrabold text-emerald-200">✅ ${isAr ? `الأكواد المولّدة الآن (${ownerSubsAdminState.lastGenerated.length}):` : `Just Generated (${ownerSubsAdminState.lastGenerated.length}):`}</span>
                    <button type="button" data-copy="${escapeHTML(lastGenTxt)}" onclick="ownerCopyCodeText(this.dataset.copy)" class="px-3 py-1 rounded-lg bg-emerald-500 text-zinc-950 text-[11px] font-black active:scale-95">📋 ${isAr ? 'نسخ كل الأكواد' : 'Copy All'}</button>
                  </div>
                  <textarea readonly rows="3" dir="ltr" class="w-full bg-[#07080c] border border-white/10 rounded-lg p-2 text-[11px] font-latin text-emerald-100">${escapeHTML(lastGenTxt)}</textarea>
                </div>` : ''}
            </div>

            <!-- Manual Member Grant / Revoke -->
            <div class="p-4 rounded-2xl bg-[#0a0b0f] border border-white/[0.08] space-y-2.5">
              <h4 class="font-extrabold text-white">🎁 ${isAr ? 'تفعيل أو إلغاء اشتراك عضو مباشرة (باليوزر أو UID)' : 'Direct Grant / Revoke Subscription'}</h4>
              <div class="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <input id="osub-grant-user" type="text" dir="ltr" placeholder="@username أو UID" class="sm:col-span-2 bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                <select id="osub-grant-days" class="bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-xs font-bold text-white">
                  <option value="30">+30 ${isAr ? 'يوم' : 'days'}</option>
                  <option value="90">+90 ${isAr ? 'يوم' : 'days'}</option>
                  <option value="180">+180 ${isAr ? 'يوم' : 'days'}</option>
                  <option value="365">+365 ${isAr ? 'يوم' : 'days'}</option>
                  <option value="0">${isAr ? 'إلغاء الاشتراك (0)' : 'Revoke (0)'}</option>
                </select>
                <button type="button" onclick="ownerManualGrantPlus()" class="py-2 px-3 rounded-xl accent-bg text-white font-extrabold active:scale-95">${isAr ? 'تنفيذ ✓' : 'Apply ✓'}</button>
              </div>
            </div>

            <!-- Codes List -->
            <div class="p-4 rounded-2xl bg-[#0a0b0f] border border-white/[0.08] space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h4 class="font-extrabold text-white">🔑 ${isAr ? 'سجل الأكواد' : 'Codes Inventory'}</h4>
                <div class="flex gap-1.5">
                  ${[['unused', `${isAr ? 'متاحة' : 'Unused'} (${unusedCodes.length})`], ['used', `${isAr ? 'مستخدمة' : 'Used'} (${usedCodes.length})`], ['all', `${isAr ? 'الكل' : 'All'} (${codes.length})`]].map(([k, lbl]) =>
                    `<button type="button" onclick="ownerSetCodesFilter('${k}')" class="px-2.5 py-1 rounded-lg text-[11px] font-bold border ${ownerSubsAdminState.filter === k ? 'accent-bg border-transparent text-white' : 'bg-[#12141c] border-white/10 text-zinc-400'}">${lbl}</button>`
                  ).join('')}
                </div>
              </div>
              <div class="space-y-1.5 max-h-72 overflow-y-auto pe-1">
                ${shownCodes.length ? shownCodes.slice(0, 120).map(c => `
                  <div class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#12141c] border ${c.used ? 'border-white/[0.06] opacity-75' : 'border-emerald-500/25'}">
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-1.5">
                        <span class="font-latin font-black text-white select-all">${escapeHTML(c.code)}</span>
                        <span class="px-1.5 py-0.5 rounded text-[9.5px] font-extrabold ${c.used ? 'bg-zinc-700 text-zinc-300' : 'bg-emerald-500/20 text-emerald-300'} font-latin">${Number(c.days || 30)}d</span>
                        ${c.note ? `<span class="text-[10px] text-zinc-400 truncate">${escapeHTML(c.note)}</span>` : ''}
                      </div>
                      <p class="text-[10px] text-zinc-400 mt-0.5">${c.used ? (isAr ? `استخدمه: ${escapeHTML(c.usedByName || c.usedBy || '')} • ${c.usedAt ? timeAgo(c.usedAt) : ''}` : `Used by ${escapeHTML(c.usedByName || c.usedBy || '')}`) : (isAr ? `جاهز للاستخدام • أُنشئ ${c.createdAt ? timeAgo(c.createdAt) : ''}` : 'Ready to sell')}</p>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                      ${!c.used ? `<button type="button" data-copy="${escapeHTML(c.code)}" onclick="ownerCopyCodeText(this.dataset.copy)" class="px-2 py-1 rounded-lg bg-white/[0.08] hover:bg-white/15 text-zinc-200 text-[10px] font-bold">📋</button>` : ''}
                      <button type="button" data-arg="${escapeHTML(c.code)}" onclick="ownerDeleteRedeemCode(this.dataset.arg)" class="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-[10px] font-bold">✕</button>
                    </div>
                  </div>`).join('') : `<p class="text-center text-zinc-500 py-6">${isAr ? 'لا توجد أكواد في هذا القسم بعد — اضغط «توليد وحفظ» أعلاه.' : 'No codes here yet.'}</p>`}
              </div>
            </div>
          </div>`;
      } else if (ownerTab === 'analytics') {
        const isAr = state.lang === 'ar';
        const now = Date.now();
        const todayStr = new Date().toISOString().slice(0, 10);
        const devs = ownerAnalyticsState.devices || [];
        const accs = ownerAnalyticsState.accounts || [];

        const totalDevices = devs.length;
        const totalAccounts = Math.max(accs.length, Object.keys(state.publicUsers || {}).length);
        const guestDevices = devs.filter(d => !d.hasAccount).length;
        const signedDevices = devs.filter(d => d.hasAccount).length;

        const onlineNow = devs.filter(d => (now - Number(d.lastSeenAt || 0)) <= 20 * 60 * 1000).length;
        const dau = devs.filter(d => d.lastDay === todayStr || (now - Number(d.lastSeenAt || 0)) <= 24 * 3600 * 1000).length;
        const wau = devs.filter(d => (now - Number(d.lastSeenAt || 0)) <= 7 * 86400000).length;
        const mau = devs.filter(d => (now - Number(d.lastSeenAt || 0)) <= 30 * 86400000).length;

        const installedAll = devs.filter(d => d.installed === true);
        const installedTotal = installedAll.length;
        const installedActive7d = installedAll.filter(d => (now - Number(d.lastSeenAt || 0)) <= 7 * 86400000).length;
        const installedActive30d = installedAll.filter(d => (now - Number(d.lastSeenAt || 0)) <= 30 * 86400000).length;
        const instIos = installedAll.filter(d => d.platform === 'ios').length;
        const instAndroid = installedAll.filter(d => d.platform === 'android').length;
        const instDesktop = installedAll.filter(d => d.platform === 'desktop').length;

        const platIos = devs.filter(d => d.platform === 'ios').length;
        const platAndroid = devs.filter(d => d.platform === 'android').length;
        const platDesktop = devs.filter(d => d.platform === 'desktop').length;
        const pct = (n, tot) => tot > 0 ? Math.round((n / tot) * 100) : 0;

        const versionCounts = {};
        devs.forEach(d => {
          const v = String(d.appVersion || 'old');
          versionCounts[v] = (versionCounts[v] || 0) + 1;
        });
        const topVersions = Object.entries(versionCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);

        const activeAccountsSorted = (accs.length ? accs : Object.values(state.publicUsers || {}))
          .filter(u => u && u.uid)
          .slice()
          .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
          .slice(0, 20);
        const accountsActive7d = activeAccountsSorted.filter(u => (now - Number(u.updatedAt || 0)) <= 7 * 86400000).length;

        const needsRuleWarning = Boolean(ownerAnalyticsState.error && String(ownerAnalyticsState.error).includes('permission'));

        tabHTML = `
          <div class="space-y-4 text-xs">
            <div class="p-4 rounded-2xl bg-gradient-to-br from-emerald-500/12 via-[#0e1017] to-sky-500/12 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-3">
              <div class="space-y-0.5">
                <h3 class="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
                  <span>📊</span>
                  <span>${isAr ? 'إحصائيات سايرو الحية (المستخدمون، الحسابات، ومثبّتو التطبيق)' : 'SAYRØ Live Analytics (Users, Accounts & PWA Installs)'}</span>
                </h3>
                <p class="text-[11px] text-zinc-400">
                  ${ownerAnalyticsState.loading
                    ? (isAr ? '⏳ جاري تحديث البيانات من السحابة...' : '⏳ Refreshing cloud telemetry...')
                    : (ownerAnalyticsState.loadedAt
                      ? (isAr ? `آخر تحديث: ${timeAgo(ownerAnalyticsState.loadedAt)} • يبدأ العد تلقائياً لكل زائر ومثبّت منذ v99` : `Updated ${timeAgo(ownerAnalyticsState.loadedAt)} • Tracks every visitor & PWA install since v99`)
                      : (isAr ? 'اضغط تحديث لجلب أحدث الأرقام من Firestore' : 'Tap Refresh to load latest Firestore metrics'))}
                </p>
              </div>
              <button type="button" onclick="ownerRefreshAnalytics()" ${ownerAnalyticsState.loading ? 'disabled' : ''} class="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-zinc-950 text-xs font-black active:scale-95 shrink-0">
                🔄 ${ownerAnalyticsState.loading ? (isAr ? 'جاري التحديث...' : 'Loading...') : (isAr ? 'تحديث الآن' : 'Refresh Now')}
              </button>
            </div>

            ${needsRuleWarning ? `
              <div class="p-3.5 rounded-xl bg-amber-500/12 border border-amber-400/35 text-amber-100 leading-relaxed space-y-1">
                <p class="font-extrabold">⚠️ ${isAr ? 'مجموعة analyticsDevices بانتظار تفعيل قواعد Firestore الجديدة' : 'analyticsDevices awaits publishing the new Firestore Rules'}</p>
                <p class="text-[11px] text-amber-200/90">${isAr ? 'انسخ ملف firestore.rules المرفق في حزمة v99 والصقه في Firebase Console ← Firestore ← Rules ← Publish لتبدأ الأرقام بالظهور فوراً.' : 'Paste firestore.rules from the v99 zip into Firebase Console → Firestore → Rules → Publish to activate live metrics.'}</p>
              </div>` : ''}

            <!-- 4 Core KPI Cards -->
            <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-white/10 space-y-1">
                <div class="flex items-center justify-between text-[11px] text-zinc-400 font-bold">
                  <span>${isAr ? 'إجمالي المستخدمين' : 'Total Devices'}</span>
                  <span class="px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 text-[10px] font-extrabold font-latin">🟢 ${onlineNow} ${isAr ? 'الآن' : 'now'}</span>
                </div>
                <p class="text-2xl font-black text-white font-latin">${totalDevices.toLocaleString()}</p>
                <p class="text-[10px] text-zinc-400">${isAr ? `مسجّلون: ${signedDevices} • زوار: ${guestDevices}` : `Signed-in: ${signedDevices} • Guests: ${guestDevices}`}</p>
              </div>

              <div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-sky-500/25 space-y-1">
                <div class="flex items-center justify-between text-[11px] text-sky-300 font-bold">
                  <span>${isAr ? 'الحسابات المسجّلة' : 'Registered Accounts'}</span>
                  <span>👤</span>
                </div>
                <p class="text-2xl font-black text-white font-latin">${totalAccounts.toLocaleString()}</p>
                <p class="text-[10px] text-zinc-400">${isAr ? `نشطون آخر 7 أيام: ${accountsActive7d}` : `Active last 7d: ${accountsActive7d}`}</p>
              </div>

              <div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-violet-500/30 space-y-1">
                <div class="flex items-center justify-between text-[11px] text-violet-300 font-bold">
                  <span>${isAr ? 'مثبّتو التطبيق (PWA)' : 'Installed PWA'}</span>
                  <span>📲</span>
                </div>
                <p class="text-2xl font-black text-white font-latin">${installedTotal.toLocaleString()}</p>
                <p class="text-[10px] text-emerald-300/90 font-bold">${isAr ? `نشط 7ي: ${installedActive7d} • 30ي: ${installedActive30d}` : `Active 7d: ${installedActive7d} • 30d: ${installedActive30d}`}</p>
              </div>

              <div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-amber-500/25 space-y-1">
                <div class="flex items-center justify-between text-[11px] text-amber-300 font-bold">
                  <span>${isAr ? 'نشاط الزيارات' : 'Active Audience'}</span>
                  <span>🔥</span>
                </div>
                <p class="text-2xl font-black text-white font-latin">${dau.toLocaleString()} <span class="text-xs font-bold text-zinc-400">${isAr ? 'اليوم' : 'DAU'}</span></p>
                <p class="text-[10px] text-zinc-400 font-latin">WAU: ${wau} • MAU: ${mau}</p>
              </div>
            </div>

            <!-- Platform & PWA Breakdown -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div class="p-4 rounded-2xl bg-[#0a0b0f] border border-white/[0.08] space-y-3">
                <h4 class="text-xs font-extrabold text-white">📱 ${isAr ? 'توزيع الأجهزة والأنظمة' : 'Platform Breakdown'}</h4>
                ${[
                  { label: isAr ? 'آيفون / آيباد (iOS)' : 'iPhone / iPad (iOS)', all: platIos, inst: instIos, bar: 'bg-sky-500' },
                  { label: isAr ? 'أندرويد (Android)' : 'Android', all: platAndroid, inst: instAndroid, bar: 'bg-emerald-500' },
                  { label: isAr ? 'كمبيوتر (Desktop)' : 'Desktop', all: platDesktop, inst: instDesktop, bar: 'bg-violet-500' }
                ].map(row => `
                  <div class="space-y-1">
                    <div class="flex items-center justify-between text-[11px]">
                      <span class="font-bold text-zinc-200">${row.label}</span>
                      <span class="text-zinc-400 font-latin"><strong class="text-white">${row.all}</strong> (${pct(row.all, totalDevices)}%) • 📲 ${row.inst}</span>
                    </div>
                    <div class="h-2 rounded-full bg-white/[0.07] overflow-hidden">
                      <div class="h-full ${row.bar} rounded-full transition-all" style="width:${pct(row.all, totalDevices)}%"></div>
                    </div>
                  </div>`).join('')}
              </div>

              <div class="p-4 rounded-2xl bg-[#0a0b0f] border border-white/[0.08] space-y-3">
                <h4 class="text-xs font-extrabold text-white">🛡️ ${isAr ? 'حالة التحصين وإصدارات التطبيق' : 'Security & App Versions'}</h4>
                <div class="grid grid-cols-2 gap-2 text-[11px]">
                  <div class="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
                    <span class="text-emerald-300 font-extrabold block">✓ ${isAr ? 'قراءات محسّنة' : 'On-Demand DB'}</span>
                    <span class="text-[10px] text-zinc-400">${isAr ? 'جاهز لآلاف الزوار' : 'Scaled for 10K+'}</span>
                  </div>
                  <div class="p-2.5 rounded-xl bg-sky-500/10 border border-sky-500/25">
                    <span class="text-sky-300 font-extrabold block">🔒 ${isAr ? 'قفل تلقائي 30د' : '30m Auto-Lock'}</span>
                    <span class="text-[10px] text-zinc-400">${isAr ? 'حماية كل دوال المالك' : 'All owner ops guarded'}</span>
                  </div>
                </div>
                <div class="space-y-1.5 pt-1">
                  <span class="text-[10.5px] font-bold text-zinc-400 block">${isAr ? 'توزيع الإصدارات النشطة:' : 'Active App Versions:'}</span>
                  <div class="flex flex-wrap gap-1.5">
                    ${topVersions.length
                      ? topVersions.map(([ver, cnt]) => `<span class="px-2.5 py-1 rounded-lg bg-[#181b25] border border-white/10 text-[11px] font-bold text-zinc-200 font-latin">${escapeHTML(ver)}: <strong class="accent-text">${cnt}</strong></span>`).join('')
                      : `<span class="text-[11px] text-zinc-500">${isAr ? 'سيظهر التوزيع بمجرد أول زيارة بعد التحديث' : 'Appears on first visit after update'}</span>`}
                  </div>
                </div>
              </div>
            </div>

            <!-- Recent Active Accounts -->
            <div class="p-4 rounded-2xl bg-[#0a0b0f] border border-white/[0.08] space-y-2.5">
              <div class="flex items-center justify-between gap-2">
                <h4 class="text-xs font-extrabold text-white">👥 ${isAr ? `أحدث الحسابات النشطة (${activeAccountsSorted.length} من ${totalAccounts})` : `Recent Active Accounts (${activeAccountsSorted.length} of ${totalAccounts})`}</h4>
              </div>
              ${activeAccountsSorted.length ? `
                <div class="space-y-1.5 max-h-64 overflow-y-auto pe-1">
                  ${activeAccountsSorted.map(u => `
                    <div data-arg="${escapeHTML(u.uid)}" onclick="closeOwnerModal();openPublicProfile(this.dataset.arg)" class="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#12141c] hover:bg-[#181b25] border border-white/[0.06] cursor-pointer transition">
                      <div class="flex items-center gap-2.5 min-w-0">
                        ${renderAvatarBadge('w-8 h-8', 'text-xs', u.avatarUrl, u.avatarEmoji, u.avatarBg, (u.name || 'U').charAt(0))}
                        <div class="min-w-0">
                          <div class="flex items-center gap-1.5">
                            <span class="font-extrabold text-white truncate">${escapeHTML(u.name || 'SAYRØ User')}</span>
                            ${isVerifiedFounderUid(u.uid) ? ownerBadgeHTML() : ''}
                            ${u.isPrivate ? '<span class="text-[10px] text-amber-300" title="Private">🔒</span>' : ''}
                          </div>
                          <span class="text-[10px] text-zinc-400 font-latin block truncate">${u.username ? '@' + escapeHTML(u.username) + ' • ' : ''}${Number(u.xp || 0).toLocaleString()} XP</span>
                        </div>
                      </div>
                      <span class="text-[10px] text-zinc-400 shrink-0">${u.updatedAt ? timeAgo(u.updatedAt) : ''}</span>
                    </div>`).join('')}
                </div>` : `<p class="text-center text-zinc-500 py-4">${isAr ? 'لا توجد حسابات مسجّلة بعد' : 'No registered accounts yet'}</p>`}
            </div>
          </div>`;
      } else if (ownerTab === 'errors') {
        const logs = (state.errorLogs || []).slice(0, 40);
        tabHTML = `
          <div class="space-y-4 text-xs">
            <div class="p-4 rounded-xl bg-[#0a0b0f] border border-white/10 space-y-2.5">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h3 class="text-sm font-extrabold text-white">🚨 ${state.lang === 'ar' ? 'نظام مراقبة الأخطاء وإشعارات البريد للمالك' : 'Owner Error Monitoring & Email Alerts'}</h3>
                <div class="flex flex-wrap gap-1.5">
                  <button type="button" onclick="emailOwnerErrorReport()" class="px-3 py-1.5 rounded-lg accent-bg text-white font-bold">✉️ ${state.lang === 'ar' ? 'إرسال تقرير لبريد المالك' : 'Email Owner Report'}</button>
                  <button type="button" onclick="clearOwnerErrorLogs()" class="px-3 py-1.5 rounded-lg bg-rose-500/15 text-rose-300 font-bold">${state.lang === 'ar' ? 'مسح السجل' : 'Clear Logs'}</button>
                </div>
              </div>
              <div class="flex flex-col sm:flex-row gap-2 pt-1">
                <input id="owner-webhook-inp" type="url" value="${escapeHTML(state.ownerAlertWebhook || '')}" placeholder="${state.lang === 'ar' ? 'رابط Webhook/Formspree اختياري لإرسال البريد تلقائياً عند حدوث خطأ...' : 'Optional Formspree/Webhook URL for automatic email alerts...'}" class="flex-1 bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                <button type="button" onclick="saveOwnerAlertWebhook()" class="px-4 py-2 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/10 text-white font-bold shrink-0">${state.lang === 'ar' ? 'حفظ الرابط' : 'Save URL'}</button>
              </div>
            </div>
            ${logs.length ? `<div class="space-y-2 max-h-96 overflow-y-auto">${logs.map(err => `
              <div class="p-3 rounded-xl bg-rose-500/[0.06] border border-rose-500/25 space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <strong class="text-rose-300 font-latin truncate">${escapeHTML(err.type || 'Error')}: ${escapeHTML(err.message || '')}</strong>
                  <span class="text-[10px] text-zinc-400 shrink-0">${timeAgo(err.ts)}</span>
                </div>
                <p class="text-[10px] text-zinc-400 font-latin break-all">${escapeHTML(err.source || '')} ${err.line ? '(line ' + err.line + ')' : ''} • view: ${escapeHTML(err.view || 'home')}</p>
              </div>`).join('')}</div>` : `<div class="p-8 rounded-xl bg-[#0a0b0f] border border-emerald-500/20 text-center text-emerald-400 font-bold">✅ ${state.lang === 'ar' ? 'لا توجد أي أخطاء مسجلة في الموقع حالياً!' : 'Zero runtime errors logged!'}</div>`}
          </div>`;
      } else {
        tabHTML = `
          <div class="space-y-4">
            <div class="p-4 rounded-xl bg-[#0a0b0f] border ${fb.ready && isCloudOwner() ? 'border-emerald-500/35' : 'border-white/10'} flex flex-wrap items-center justify-between gap-2">
              <div class="space-y-0.5">
                <h4 class="text-xs sm:text-sm font-extrabold ${fb.ready && isCloudOwner() ? 'text-emerald-400' : 'text-amber-300'}">${fb.ready ? (isCloudOwner() ? '🟢 Firebase متصل — المزامنة السحابية للمالك مفعّلة (sayro-3b2ec)' : '🟡 Firebase متصل — سجّل دخولك بحساب المالك في «حسابي» لتفعيل المزامنة السحابية') : '⚪ جاري الاتصال بـ Firebase (sayro-3b2ec)...'}</h4>
                <p class="text-[11px] text-zinc-400 font-latin">${fb.user && fb.user.email ? escapeHTML(fb.user.email) : OWNER_EMAIL}</p>
              </div>
              ${fb.ready && isCloudOwner() ? `<button type="button" onclick="ownerForceSyncCloud()" class="px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 text-emerald-300 text-xs font-bold">${state.lang === 'ar' ? 'مزامنة الآن ☁️' : 'Sync Now ☁️'}</button>` : `<button type="button" onclick="closeOwnerModal();openAccountModal();" class="px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-bold">${state.lang === 'ar' ? 'تسجيل دخول المالك' : 'Owner Sign In'}</button>`}
            </div>
            <div class="p-4 rounded-xl bg-[#0a0b0f] border border-emerald-500/25 space-y-3">
              <div class="flex items-center justify-between gap-2">
                <h4 class="text-xs sm:text-sm font-extrabold text-emerald-300">🛡️ ${state.lang === 'ar' ? 'الترجمة الذكية عبر وسيط Cloudflare Worker الآمن' : 'Secure AI Translation via Cloudflare Worker'}</h4>
              </div>
              <p class="text-[11px] text-zinc-400 leading-relaxed">${state.lang === 'ar' ? 'مفتاح Gemini محفوظ ومشفّر داخل Cloudflare Secrets فقط ولا يُخزّن في المتصفح.' : 'Your Gemini API key is stored securely inside Cloudflare Secrets only and never exposed in the browser.'}</p>
              <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input id="owner-gemini-proxy" type="url" value="${escapeHTML(state.geminiProxyUrl || 'https://sayro-translator.rhmdan927.workers.dev')}" placeholder="https://sayro-translator.rhmdan927.workers.dev" class="sm:col-span-2 bg-[#12141c] border border-emerald-500/25 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                <select id="owner-gemini-model" class="bg-[#12141c] border border-white/10 rounded-xl px-2.5 py-2 text-xs font-bold text-white font-latin">
                  ${['gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3-flash-preview'].map(m => `<option value="${escapeHTML(m)}"${(state.geminiModel || 'gemini-2.5-flash-lite') === m ? ' selected' : ''}>${escapeHTML(m)}</option>`).join('')}
                </select>
              </div>
              <label class="flex items-start gap-2.5 p-2.5 rounded-xl bg-[#12141c] border border-white/[0.08] cursor-pointer text-[11px]">
                <input id="owner-cf-stream-toggle" type="checkbox" ${state.cfStreamProxyEnabled ? 'checked' : ''} class="mt-0.5 accent-rose-600" />
                <span class="text-zinc-200 leading-relaxed"><strong class="text-amber-300">⚡ ${state.lang === 'ar' ? 'تسريع بث Archive.org على الآيفون عبر Cloudflare (/stream):' : 'Accelerate Archive.org iOS Streaming via Cloudflare (/stream):'}</strong> ${state.lang === 'ar' ? 'فعّله فقط بعد إضافة مسار /stream داخل Cloudflare Worker لديك لتمرير حلقات Archive.org عبر خوادم السعودية بسرعة فائقة.' : 'Enable after adding the /stream route to your Cloudflare Worker for fast Saudi edge streaming.'}</span>
              </label>
              <div class="flex flex-wrap items-center gap-2">
                <button type="button" onclick="saveOwnerGeminiSettings()" class="px-4 py-2 rounded-xl accent-bg text-white text-xs font-bold">${state.lang === 'ar' ? 'حفظ ومزامنة' : 'Save & Sync'}</button>
                <button type="button" onclick="testOwnerProxyUrl()" class="px-4 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold">${state.lang === 'ar' ? 'اختبار Worker' : 'Test Worker'}</button>
                <span id="owner-gemini-test-out" class="text-[11px] font-bold text-zinc-300"></span>
              </div>
            </div>

            <div class="p-4 rounded-xl bg-[#0a0b0f] border border-violet-500/30 space-y-3">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h4 class="text-xs sm:text-sm font-extrabold text-violet-300">⚡ ${state.lang === 'ar' ? 'السيرفرات التلقائية وترتيب الأولوية' : 'Synced Auto-Servers & Priority Order'}</h4>
                <div class="flex items-center gap-1.5">
                  <span class="px-2 py-0.5 rounded-full bg-violet-500/15 border border-violet-400/30 text-[10px] font-bold text-violet-200 font-latin">${anisrcCache.subEps ? `${anisrcCache.subEps.size.toLocaleString()} eps` : (state.lang === 'ar' ? 'جاهز' : 'Ready')}</span>
                  <button type="button" onclick="ownerResetAutoServerOrder()" class="px-2.5 py-0.5 rounded-full bg-white/[0.06] hover:bg-white/15 border border-white/10 text-[10px] font-bold text-zinc-300 active:scale-95">↺ ${state.lang === 'ar' ? 'الافتراضي' : 'Reset'}</button>
                </div>
              </div>
              <p class="text-[11px] text-zinc-400 leading-relaxed">${state.lang === 'ar' ? 'تحكّم في تفعيل وترتيب السيرفرات بأسهم الصعود والنزول — السيرفر رقم #1 يعمل تلقائياً عند فتح أي حلقة ويُزامَن لجميع المستخدمين فوراً.' : 'Enable/disable and reorder servers with ↑/↓ arrows — #1 plays automatically for all users.'}</p>
              <div class="space-y-1.5">
                ${(() => {
                  const srvMeta = {
                    '1337embed': { id: 'owner-embed1337-enabled', label: '🎬 1337embed', checked: state.embed1337Enabled !== false, subAr: 'بدون إعلانات + حفظ التوقف', subEn: 'No ads + progress sync' },
                    'vidora':    { id: 'owner-vidora-enabled',    label: '🔥 Vidora',    checked: state.vidoraEnabled !== false,    subAr: 'ترجمات عربية متعددة + VTT', subEn: 'Multi Arabic subs + VTT' },
                    'anisrc':    { id: 'owner-anisrc-enabled',    label: '⚡ AniSrc',    checked: state.anisrcEnabled !== false,    subAr: 'سريع + دعم VTT', subEn: 'Fast + VTT support' },
                    'megaplay':  { id: 'owner-megaplay-enabled',  label: '🚀 MegaPlay',  checked: state.megaplayEnabled !== false,  subAr: 'مكتبة شاملة', subEn: 'Wide library' },
                    'videasy':   { id: 'owner-videasy-enabled',   label: '✨ Videasy',   checked: state.videasyEnabled !== false,   subAr: 'مشغّل نظيف عبر AniList', subEn: 'Clean AniList player' }
                  };
                  const ord = normalizeAutoServerOrder(state.autoServerOrder);
                  return ord.map((k, idx) => {
                    const m = srvMeta[k];
                    if (!m) return '';
                    return `
                      <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-[#12141c] border ${idx === 0 ? 'accent-border/50 bg-[#171321]' : 'border-white/[0.08]'}">
                        <label class="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                          <span class="w-6 h-6 rounded-lg ${idx === 0 ? 'accent-bg text-white' : 'bg-white/[0.07] text-zinc-400'} text-[11px] font-black font-latin flex items-center justify-center shrink-0">#${idx + 1}</span>
                          <input id="${m.id}" type="checkbox" ${m.checked ? 'checked' : ''} class="accent-rose-600 shrink-0" />
                          <div class="min-w-0">
                            <div class="flex items-center gap-1.5">
                              <span class="text-xs font-extrabold text-white">${m.label}</span>
                              ${idx === 0 ? `<span class="px-1.5 py-0.5 rounded-md accent-soft-bg accent-text text-[9.5px] font-extrabold">${state.lang === 'ar' ? 'التلقائي الأول' : 'Auto #1'}</span>` : ''}
                            </div>
                            <span class="text-[10px] text-zinc-400 block truncate">${state.lang === 'ar' ? m.subAr : m.subEn}</span>
                          </div>
                        </label>
                        <div class="flex items-center gap-1 shrink-0">
                          <button type="button" ${idx === 0 ? 'disabled' : ''} onclick="ownerMoveAutoServer(${idx}, -1)" aria-label="أعلى / Move up" class="w-7 h-7 rounded-lg bg-white/[0.07] hover:bg-white/15 disabled:opacity-25 text-white text-xs font-black flex items-center justify-center active:scale-90">↑</button>
                          <button type="button" ${idx === ord.length - 1 ? 'disabled' : ''} onclick="ownerMoveAutoServer(${idx}, 1)" aria-label="أسفل / Move down" class="w-7 h-7 rounded-lg bg-white/[0.07] hover:bg-white/15 disabled:opacity-25 text-white text-xs font-black flex items-center justify-center active:scale-90">↓</button>
                        </div>
                      </div>`;
                  }).join('');
                })()}
              </div>
              <div class="flex flex-col sm:flex-row gap-2">
                <input id="owner-anisrc-base" type="url" dir="ltr" value="${escapeHTML(state.anisrcBase || 'https://anisrc.ru')}" placeholder="https://anisrc.ru" class="flex-1 bg-[#12141c] border border-violet-500/25 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                <button type="button" onclick="saveOwnerAniSrcSettings()" class="px-4 py-2 rounded-xl accent-bg text-white text-xs font-bold shrink-0">${state.lang === 'ar' ? 'حفظ ومزامنة' : 'Save & Sync'}</button>
                <button type="button" onclick="ownerRefreshAniSrcIndex()" class="px-3.5 py-2 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-400/35 text-violet-200 text-xs font-bold shrink-0">🔄 ${state.lang === 'ar' ? 'تحديث الفهرس' : 'Refresh Index'}</button>
              </div>
              <p id="owner-anisrc-status" class="text-[11px] font-bold text-zinc-400">${anisrcCache.subEps ? (state.lang === 'ar' ? `✅ متصل: ${anisrcCache.subEps.size.toLocaleString()} حلقة SUB` : `✅ Connected: ${anisrcCache.subEps.size.toLocaleString()} SUB episodes`) : ''}</p>
              <div class="pt-2 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
                <div class="min-w-0">
                  <span class="text-xs font-extrabold text-emerald-300 block">🇸🇦 ${state.lang === 'ar' ? 'وسم جميع الأنميات بالترجمة العربية (عربي ✓)' : 'Auto-Tag All Anime as Arabic Subtitled'}</span>
                  <span class="text-[10.5px] text-zinc-400">${state.lang === 'ar' ? 'يُظهر شارة «عربي ✓» على كل الأنميات بضغطة واحدة (مع بقاء إمكانية تحويل أي عمل معيّن إلى EN يدوياً).' : 'Shows AR ✓ on every anime instantly while keeping manual per-anime EN exceptions.'}</span>
                </div>
                <button type="button" onclick="ownerToggleAllAnimeArabicSub()" class="px-3.5 py-2 rounded-xl text-xs font-extrabold shrink-0 active:scale-95 ${state.allAnimeArabicSubDefault ? 'bg-emerald-500 text-zinc-950' : 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'}">${state.allAnimeArabicSubDefault ? (state.lang === 'ar' ? 'مفعّل للجميع ✓' : 'Enabled ✓') : (state.lang === 'ar' ? 'تفعيل للجميع الآن' : 'Enable for All')}</button>
              </div>
            </div>

            <div class="p-4 rounded-xl bg-[#0a0b0f] border border-sky-500/25 space-y-3">
              <div>
                <h4 class="text-xs sm:text-sm font-extrabold text-sky-300">🛡️ ${state.lang === 'ar' ? 'نطاقات سيرفرات الفيديو الموثوقة (بقفص حماية الإعلانات)' : 'Custom Trusted Embed Domains (Strict Sandbox)'}</h4>
                <p class="text-[11px] text-zinc-400 mt-0.5 leading-relaxed">${state.lang === 'ar' ? 'سايرو يدعم تلقائياً: YonaPlay، SoraPlay، HGCloud، Dropbox، Uqload، Mp4upload، Yourupload، Michi، Vidmoly، StreamWish، Filemoon، Dood، Mixdrop، Archive.org وغيرها. إذا ظهر سيرفر جديد مستقبلاً أضف نطاقه هنا بضغطة زر:' : 'Auto-supports YonaPlay, SoraPlay, HGCloud, Dropbox, Uqload, Mp4upload, Yourupload, Michi, Vidmoly, StreamWish, Filemoon, Dood, Mixdrop, Archive.org. Add any future host here:'}</p>
              </div>
              <div class="flex gap-2">
                <input id="owner-trusted-host-inp" type="text" dir="ltr" placeholder="example-player.to" class="flex-1 bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-xs text-white font-latin" />
                <button type="button" onclick="ownerAddCustomTrustedHostFromInput()" class="px-4 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-black text-xs font-extrabold shrink-0">+ ${state.lang === 'ar' ? 'اعتماد النطاق' : 'Trust Host'}</button>
              </div>
              <div class="flex flex-wrap gap-1.5">
                ${(state.customTrustedHosts || []).length
                  ? (state.customTrustedHosts || []).map(h => `<span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#181b25] border border-sky-500/30 text-[11px] font-bold text-sky-200 font-latin">${escapeHTML(h)}<button type="button" data-host="${escapeHTML(h)}" onclick="ownerRemoveTrustedHost(this.dataset.host)" class="text-rose-400 hover:text-rose-300 font-bold">✕</button></span>`).join('')
                  : `<span class="text-[11px] text-zinc-500">${state.lang === 'ar' ? 'لا توجد نطاقات إضافية مخصصة حالياً (جميع السيرفرات الشهيرة مفعّلة تلقائياً).' : 'No custom domains added yet (all major anime hosts are pre-enabled).'}</span>`}
              </div>
            </div>

            <div class="p-4 rounded-xl bg-[#0a0b0f] border border-white/[0.08] space-y-3">
              <div class="flex gap-2">
                <input id="owner-new-pin" type="password" inputmode="numeric" placeholder="New PIN (4+ digits)" class="flex-1 bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white" />
                <button type="button" onclick="changeOwnerPin()" class="px-4 py-2 rounded-xl accent-bg text-white text-xs font-bold">${t('updatePin')}</button>
              </div>
              <div class="flex flex-wrap gap-2">
                <button type="button" onclick="ownerMigrateEpisodesToSeparateDocs()" class="px-4 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs font-extrabold active:scale-95">☁️ ${state.lang === 'ar' ? (state.episodesMigratedToDocs ? 'إعادة مزامنة مستندات الحلقات المنفصلة ✓' : 'ترحيل الحلقات إلى مستندات منفصلة (animeEpisodes)') : 'Migrate Episodes to Split Docs'}</button>
                <button type="button" onclick="exportBackupJSON()" class="px-4 py-2 rounded-xl bg-[#181b25] border border-white/10 text-xs font-bold text-white">${t('exportJson')}</button>
                <label class="px-4 py-2 rounded-xl bg-[#181b25] border border-white/10 text-xs font-bold text-white cursor-pointer">
                  ${t('importJson')}
                  <input type="file" accept="application/json,.json" onchange="importBackupJSON(event)" class="hidden" />
                </label>
                ${(state.deletedWorkIds || []).length ? `<button type="button" onclick="ownerRestoreAllDeleted()" class="px-4 py-2 rounded-xl bg-emerald-500/20 text-emerald-300 text-xs font-bold">${t('restoreDeleted')} (${state.deletedWorkIds.length})</button>` : ''}
              </div>
            </div>
          </div>`;
      }

      body.innerHTML = `
        <div class="p-4 sm:p-6 space-y-4">
          <div class="flex items-center justify-between border-b border-white/[0.08] pb-3 gap-2">
            <h2 class="text-base sm:text-lg font-extrabold text-white truncate">👑 ${t('ownerTitle')}</h2>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" onclick="lockOwnerPanelNow()" title="${state.lang === 'ar' ? 'قفل لوحة المالك فوراً' : 'Lock Owner Panel'}" class="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 text-xs font-extrabold active:scale-95">🔒 ${state.lang === 'ar' ? 'قفل' : 'Lock'}</button>
              <button type="button" aria-label="إغلاق / Close" onclick="closeOwnerModal()" class="px-3 py-1.5 rounded-lg bg-[#181b25] text-xs font-bold text-white">✕</button>
            </div>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <button type="button" onclick="setOwnerTab('analytics')" class="px-3 py-2 rounded-xl text-xs font-extrabold ${ownerTab === 'analytics' ? 'bg-emerald-500 text-zinc-950 shadow' : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'}">📊 ${state.lang === 'ar' ? 'الإحصائيات' : 'Analytics'}</button>
            <button type="button" onclick="setOwnerTab('subscriptions')" class="px-3 py-2 rounded-xl text-xs font-extrabold ${ownerTab === 'subscriptions' ? 'bg-gradient-to-r from-amber-400 to-rose-400 text-zinc-950 shadow' : 'bg-amber-500/15 text-amber-200 border border-amber-400/35'}">💎 ${state.lang === 'ar' ? 'الاشتراكات' : 'SAYRØ+'}</button>
            <button type="button" onclick="setOwnerTab('works')" class="px-3 py-2 rounded-xl text-xs font-bold ${ownerTab === 'works' ? 'accent-bg text-white' : 'bg-[#0a0b0f] text-zinc-400'}">${t('ownerTabWorks')} (${allIncludingHidden.length})</button>
            <button type="button" onclick="setOwnerTab('shelves')" class="px-3 py-2 rounded-xl text-xs font-bold ${ownerTab === 'shelves' ? 'accent-bg text-white' : 'bg-[#0a0b0f] text-zinc-400'}">${t('ownerTabShelves')}</button>
            <button type="button" onclick="setOwnerTab('recs')" class="px-3 py-2 rounded-xl text-xs font-bold ${ownerTab === 'recs' ? 'accent-bg text-white' : 'bg-[#0a0b0f] text-zinc-400'}">${t('ownerTabRecs')} (${(state.recommendations || []).length})</button>
            <button type="button" onclick="setOwnerTab('errors')" class="px-3 py-2 rounded-xl text-xs font-bold ${ownerTab === 'errors' ? 'bg-rose-600 text-white' : 'bg-[#0a0b0f] text-rose-300 border border-rose-500/25'}">🚨 ${state.lang === 'ar' ? 'تنبيهات الأخطاء' : 'Error Monitor'} (${(state.errorLogs || []).length})</button>
            <button type="button" onclick="setOwnerTab('bulk_import')" class="px-3 py-2 rounded-xl text-xs font-extrabold ${ownerTab === 'bulk_import' ? 'bg-amber-500 text-black shadow' : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'}">⚡ ${state.lang === 'ar' ? 'استيراد ذكي' : 'Bulk Import'}</button>
            <button type="button" onclick="setOwnerTab('add')" class="px-3 py-2 rounded-xl text-xs font-bold ${ownerTab === 'add' ? 'accent-bg text-white' : 'bg-[#0a0b0f] text-zinc-400'}">${t('ownerTabAdd')}</button>
            <button type="button" onclick="setOwnerTab('anime_eps')" class="px-3 py-2 rounded-xl text-xs font-bold ${ownerTab === 'anime_eps' ? 'accent-bg text-white' : 'bg-[#0a0b0f] text-zinc-400'}">🎬 ${t('ownerTabAnimeEps')}</button>
            <button type="button" onclick="setOwnerTab('chapters')" class="px-3 py-2 rounded-xl text-xs font-bold ${ownerTab === 'chapters' ? 'accent-bg text-white' : 'bg-[#0a0b0f] text-zinc-400'}">${t('ownerTabCh')} (${allCh.length})</button>
            <button type="button" onclick="setOwnerTab('security')" class="px-3 py-2 rounded-xl text-xs font-bold ${ownerTab === 'security' ? 'accent-bg text-white' : 'bg-[#0a0b0f] text-zinc-400'}">${t('ownerTabSecAI')}</button>
          </div>
          ${tabHTML}
        </div>`;
    }

    async function refreshChapterCounts() {
      const all = await idbGetAll('chapters');
      const counts = {};
      all.forEach(c => { counts[c.mangaId] = (counts[c.mangaId] || 0) + 1; });
      chapterCounts = counts;
      invalidateMangaCache();
    }


    // -----------------------------------------------------------------------
    // 17B. OWNER PERKS, MANGA CHAPTER CLOUD SYNC, CREATOR WORKS, GOOGLE/APPLE AUTH,
    //      UNIQUE USERNAMES (30-DAY COOLDOWN), SOCIAL DMs & GROUPS, ERROR MONITOR
    // -----------------------------------------------------------------------
    function isOwnerUser() {
      return Boolean(isCloudOwner());
    }

    function isVerifiedFounderUid(uid) {
      if (!uid || typeof uid !== 'string') return false;
      if (isCloudOwner() && fb.user && fb.user.uid === uid) return true;
      if (state.trustedOwnerUid && uid === state.trustedOwnerUid) return true;
      return false;
    }

    function ownerBadgeHTML() {
      return `<span class="owner-crown-badge">👑 ${state.lang === 'ar' ? 'المؤسس' : 'Founder'}</span>`;
    }

    function copyGroupInviteCode(code) {
      if (!code) return;
      navigator.clipboard?.writeText(code);
      showToast(state.lang === 'ar' ? 'تم نسخ كود الدعوة' : 'Invite code copied');
    }

    async function syncChapterCloud(ch, onProgress) {
      if (!fb.ready || !fb.db || !fb.fsMod) return { ok: false, error: 'Firebase غير متصل' };
      if (!fb.user || fb.user.isAnonymous) return { ok: false, error: 'غير مسجّل الدخول' };
      if (!isCloudOwner()) return { ok: false, error: 'بريد المالك غير موثّق — اضغط تحقّق الآن في حسابي' };
      if (!ch || !ch.id) return { ok: false, error: 'بيانات فصل غير صالحة' };
      try {
        try { await fb.user.getIdToken(true); } catch {}
        const pages = Array.isArray(ch.pages) ? ch.pages : [];
        const estBytes = pages.reduce((acc, p) => acc + (p ? p.length : 0), 0);
        if (estBytes < 450000) {
          if (typeof onProgress === 'function') onProgress(1, 1);
          await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'chapters', ch.id), {
            id: ch.id, mangaId: ch.mangaId, number: ch.number, title: ch.title || '',
            lang: ch.lang || 'ar', pages, chunked: false, pageCount: pages.length, createdAt: ch.createdAt || Date.now()
          });
        } else {
          const chunks = [];
          let cur = [], curSize = 0;
          for (const p of pages) {
            const pLen = p ? p.length : 0;
            if (cur.length && curSize + pLen > 420000) { chunks.push(cur); cur = []; curSize = 0; }
            cur.push(p); curSize += pLen;
          }
          if (cur.length) chunks.push(cur);
          const totalSteps = chunks.length + 1;
          for (let i = 0; i < chunks.length; i++) {
            if (typeof onProgress === 'function') onProgress(i + 1, totalSteps);
            await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'chapters', ch.id, 'chunks', String(i)), { index: i, pages: chunks[i] });
          }
          if (typeof onProgress === 'function') onProgress(totalSteps, totalSteps);
          await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'chapters', ch.id), {
            id: ch.id, mangaId: ch.mangaId, number: ch.number, title: ch.title || '',
            lang: ch.lang || 'ar', pages: [], chunked: true, chunkCount: chunks.length, pageCount: pages.length, createdAt: ch.createdAt || Date.now()
          });
        }
        return { ok: true };
      } catch (err) {
        const msg = (err && (err.code || err.message)) || 'Failed to sync chapter to cloud';
        logSiteError('ChapterCloudSync', msg);
        return { ok: false, error: msg };
      }
    }

    async function fetchCloudChapterPages(chId) {
      if (!fb.ready || !fb.db || !fb.fsMod) return [];
      try {
        const snap = await fb.fsMod.getDocs(fb.fsMod.collection(fb.db, 'chapters', chId, 'chunks'));
        const list = [];
        snap.forEach(d => list.push(d.data()));
        list.sort((a, b) => (a.index || 0) - (b.index || 0));
        return list.flatMap(x => Array.isArray(x.pages) ? x.pages : []);
      } catch { return []; }
    }

    async function deleteChapterCloud(chId) {
      if (!fb.ready || !fb.db || !fb.fsMod || !isCloudOwner()) return;
      try {
        const chunkSnap = await fb.fsMod.getDocs(fb.fsMod.collection(fb.db, 'chapters', chId, 'chunks'));
        const dels = [];
        chunkSnap.forEach(d => dels.push(fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, 'chapters', chId, 'chunks', d.id)).catch(() => {})));
        if (dels.length) await Promise.allSettled(dels);
      } catch {}
      try { await fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, 'chapters', chId)); } catch {}
    }

    function clearAuthenticatedCloudSubs() {
      authCloudUnsubs.forEach(fn => { try { fn(); } catch {} });
      authCloudUnsubs = [];
    }

    // =========================================================================
    // SCALABLE ON-DEMAND FIRESTORE ENGINE (v99 — Built for 10,000+ Visitors)
    // =========================================================================
    const loadedMangaChapterTs = new Map();
    const fetchedPublicUserTs = new Map();
    const activeScopedCommentUnsubs = {};
    let ownerAllChaptersLoadedAt = 0;
    let peopleSearchDebounceTimer = null;

    function mergeCloudRecsIntoState(cloudRecs) {
      if (!Array.isArray(cloudRecs) || !cloudRecs.length) return;
      isApplyingCloudSnapshot = true;
      try {
        const byId = new Map((state.recommendations || []).map(r => [r.id, r]));
        const myUid = getCurrentUid();
        if (!state.likedRecs) state.likedRecs = {};
        cloudRecs.forEach(r => {
          if (!r || !r.id) return;
          byId.set(r.id, r);
          if (myUid && Array.isArray(r.votedBy)) {
            if (r.votedBy.includes(myUid)) state.likedRecs[r.id] = true;
            else delete state.likedRecs[r.id];
          }
        });
        state.recommendations = Array.from(byId.values())
          .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.votes || 0) - (a.votes || 0) || (b.ts || 0) - (a.ts || 0));
        scheduleSaveState(250);
      } finally {
        isApplyingCloudSnapshot = false;
      }
    }

    async function loadRecentRecommendationsFromCloud() {
      if (!fb.ready || !fb.db || !fb.fsMod) return;
      try {
        const qRec = fb.fsMod.query(fb.fsMod.collection(fb.db, 'recommendations'), fb.fsMod.orderBy('updatedAt', 'desc'), fb.fsMod.limit(60));
        const snap = await withCloudTimeout(fb.fsMod.getDocs(qRec), 7500);
        const list = [];
        snap.forEach(d => list.push(Object.assign({}, d.data(), { id: d.id })));
        if (list.length) {
          mergeCloudRecsIntoState(list);
          if (currentDetailId && !document.getElementById('detail-modal')?.classList.contains('hidden')) updateDetailRecsBox(currentDetailId);
          else if (currentView === 'home') renderCurrentView();
        }
      } catch {}
    }

    async function loadWorkRecommendationsFromCloud(workId) {
      if (!workId || !fb.ready || !fb.db || !fb.fsMod) return;
      try {
        const qRec = fb.fsMod.query(fb.fsMod.collection(fb.db, 'recommendations'), fb.fsMod.where('sourceId', '==', String(workId)));
        const snap = await withCloudTimeout(fb.fsMod.getDocs(qRec), 7000);
        const list = [];
        snap.forEach(d => list.push(Object.assign({}, d.data(), { id: d.id })));
        if (list.length) {
          mergeCloudRecsIntoState(list);
          if (currentDetailId === workId && !document.getElementById('detail-modal')?.classList.contains('hidden')) {
            updateDetailRecsBox(workId);
          }
        }
      } catch {}
    }

    async function loadRecentRatingsFromCloud() {
      if (!fb.ready || !fb.db || !fb.fsMod) return;
      try {
        const qRat = fb.fsMod.query(fb.fsMod.collection(fb.db, 'ratings'), fb.fsMod.orderBy('updatedAt', 'desc'), fb.fsMod.limit(40));
        const snap = await withCloudTimeout(fb.fsMod.getDocs(qRat), 7500);
        let changed = false;
        snap.forEach(d => {
          const data = d.data();
          if (data && data.votes && typeof data.votes === 'object') {
            recomputeRatingFromVotes(d.id, data.votes);
            changed = true;
          }
        });
        if (changed) {
          scheduleSaveState(300);
          if (currentDetailId && !document.getElementById('detail-modal')?.classList.contains('hidden')) {
            updateDetailRatingBox(currentDetailId);
          }
        }
      } catch {}
    }

    async function loadWorkRatingFromCloud(workId) {
      if (!workId || !fb.ready || !fb.db || !fb.fsMod) return;
      try {
        const snap = await withCloudTimeout(fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'ratings', String(workId))), 6500);
        if (snap.exists()) {
          const data = snap.data();
          if (data && data.votes && typeof data.votes === 'object') {
            recomputeRatingFromVotes(workId, data.votes);
            scheduleSaveState(250);
            if (currentDetailId === workId && !document.getElementById('detail-modal')?.classList.contains('hidden')) {
              updateDetailRatingBox(workId);
            }
          }
        }
      } catch {}
    }

    async function loadMangaChaptersFromCloud(mangaId, force = false) {
      if (!mangaId || !fb.ready || !fb.db || !fb.fsMod) return;
      const last = Number(loadedMangaChapterTs.get(mangaId) || 0);
      if (!force && last && (Date.now() - last) < 180000) return;
      try {
        const qCh = fb.fsMod.query(fb.fsMod.collection(fb.db, 'chapters'), fb.fsMod.where('mangaId', '==', String(mangaId)));
        const snap = await withCloudTimeout(fb.fsMod.getDocs(qCh), 8000);
        const cloudIds = new Set();
        let changed = false;
        for (const d of snap.docs) {
          const c = Object.assign({}, d.data(), { id: d.id, cloudSynced: true });
          if (c && c.id) {
            cloudIds.add(c.id);
            cloudSyncedChapterIds.add(c.id);
            await idbPut('chapters', c);
            changed = true;
          }
        }
        const localList = await idbGetChaptersByManga(mangaId);
        for (const locCh of localList) {
          if (locCh && locCh.cloudSynced && !cloudIds.has(locCh.id)) {
            cloudSyncedChapterIds.delete(locCh.id);
            await idbDelete('chapters', locCh.id);
            changed = true;
          }
        }
        loadedMangaChapterTs.set(mangaId, Date.now());
        if (changed) {
          await refreshChapterCounts();
          if (currentDetailId === mangaId && !document.getElementById('detail-modal')?.classList.contains('hidden')) {
            updateDetailChaptersBox(mangaId);
          }
        }
      } catch {}
    }

    async function loadAllChaptersForOwner(force = false) {
      if (!fb.ready || !fb.db || !fb.fsMod || !isCloudOwner()) return;
      if (!force && ownerAllChaptersLoadedAt && (Date.now() - ownerAllChaptersLoadedAt) < 120000) return;
      try {
        const snap = await withCloudTimeout(fb.fsMod.getDocs(fb.fsMod.collection(fb.db, 'chapters')), 9500);
        const cloudIds = new Set();
        for (const d of snap.docs) {
          const c = Object.assign({}, d.data(), { id: d.id, cloudSynced: true });
          if (c && c.id) {
            cloudIds.add(c.id);
            cloudSyncedChapterIds.add(c.id);
            await idbPut('chapters', c);
          }
        }
        const allLocal = await idbGetAll('chapters');
        for (const lc of allLocal) {
          if (lc && lc.cloudSynced && !cloudIds.has(lc.id)) {
            cloudSyncedChapterIds.delete(lc.id);
            await idbDelete('chapters', lc.id);
          }
        }
        ownerAllChaptersLoadedAt = Date.now();
        await refreshChapterCounts();
      } catch {}
    }

    function stopScopedCommentsWatch(scope) {
      if (activeScopedCommentUnsubs[scope]) {
        try { activeScopedCommentUnsubs[scope](); } catch {}
        delete activeScopedCommentUnsubs[scope];
      }
    }

    function watchScopedCommentsCloud(scope, targetId) {
      stopScopedCommentsWatch(scope);
      if (!scope || !targetId || !fb.ready || !fb.db || !fb.fsMod) return;
      try {
        const qCom = fb.fsMod.query(fb.fsMod.collection(fb.db, 'comments'), fb.fsMod.where('targetId', '==', String(targetId)));
        activeScopedCommentUnsubs[scope] = fb.fsMod.onSnapshot(qCom, (snap) => {
          const arr = [];
          snap.forEach(d => {
            const c = Object.assign({}, d.data(), { id: d.id });
            if (c && c.scope === scope && String(c.targetId) === String(targetId)) arr.push(c);
          });
          arr.sort((a, b) => (b.ts || 0) - (a.ts || 0));
          const bucketMap = scope === 'chapter' ? state.chapterComments : (scope === 'episode' ? state.episodeComments : state.workComments);
          if (bucketMap) bucketMap[targetId] = arr;
          scheduleSaveState(350);
          if (scope === 'work') {
            if (currentDetailId === targetId && !document.getElementById('detail-modal')?.classList.contains('hidden')) updateDetailCommentsBox(targetId);
            if (fullCommentsWorkId === targetId && !document.getElementById('full-comments-overlay')?.classList.contains('hidden')) renderFullCommentsPage(targetId);
          } else if (scope === 'chapter' && readerState.chapterId === targetId && !document.getElementById('reader-overlay')?.classList.contains('hidden')) {
            updateReaderLabels();
            renderChapterComments();
          } else if (scope === 'episode' && animePlayer && animePlayer.episodeId === targetId && !document.getElementById('anime-player-overlay')?.classList.contains('hidden')) {
            updateAnimePlayerLabels();
            renderEpisodeComments();
          }
        }, () => {});
      } catch {}
    }

    async function fetchPublicUserByUid(uid, force = false) {
      if (!uid || uid === 'guest' || !fb.ready || !fb.db || !fb.fsMod) return (state.publicUsers || {})[uid] || null;
      const last = Number(fetchedPublicUserTs.get(uid) || 0);
      if (!force && last && (Date.now() - last) < 300000 && state.publicUsers && state.publicUsers[uid]) {
        return state.publicUsers[uid];
      }
      try {
        const snap = await withCloudTimeout(fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'publicUsers', String(uid))), 6000);
        if (snap.exists()) {
          const u = Object.assign({}, snap.data(), { uid: snap.id });
          if (!state.publicUsers) state.publicUsers = {};
          state.publicUsers[snap.id] = u;
          fetchedPublicUserTs.set(snap.id, Date.now());
          scheduleSaveState(400);
          return u;
        }
      } catch {}
      return (state.publicUsers || {})[uid] || null;
    }

    async function fetchPublicUsersBatch(uids) {
      if (!Array.isArray(uids) || !uids.length || !fb.ready || !fb.db || !fb.fsMod) return;
      const uniq = Array.from(new Set(uids.filter(id => id && id !== 'guest')));
      const toFetch = uniq.filter(id => {
        const last = Number(fetchedPublicUserTs.get(id) || 0);
        return !state.publicUsers[id] || !last || (Date.now() - last) >= 300000;
      }).slice(0, 30);
      if (!toFetch.length) return;
      await Promise.allSettled(toFetch.map(id => fetchPublicUserByUid(id, false)));
    }

    async function resolveUserFromCloud(rawKey) {
      const clean = safeDecodeURIComponent(String(rawKey || '')).replace(/^@/, '').trim();
      if (!clean || !fb.ready || !fb.db || !fb.fsMod) return null;
      const localMatch = resolveUserByHandleOrUid(clean);
      if (localMatch) return localMatch;
      const lower = clean.toLowerCase();
      if (/^[a-z0-9_]{1,20}$/.test(lower)) {
        try {
          const uSnap = await withCloudTimeout(fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'usernames', lower)), 6000);
          if (uSnap.exists() && uSnap.data()?.uid) {
            const targetUid = uSnap.data().uid;
            await fetchPublicUserByUid(targetUid, true);
            const me = getActiveUser();
            return { isSelf: Boolean(me && me.uid === targetUid), uid: targetUid };
          }
        } catch {}
      }
      const byUid = await fetchPublicUserByUid(clean, true);
      if (byUid && byUid.uid) {
        const me = getActiveUser();
        return { isSelf: Boolean(me && me.uid === byUid.uid), uid: byUid.uid };
      }
      return null;
    }

    async function searchPublicUsersInCloud(rawQuery) {
      if (!fb.ready || !fb.db || !fb.fsMod) return;
      const qHandle = normalizeUsername(rawQuery || '');
      if (qHandle.length < 2) return;
      try {
        const tasks = [];
        const qPrefix = fb.fsMod.query(
          fb.fsMod.collection(fb.db, 'publicUsers'),
          fb.fsMod.where('username', '>=', qHandle),
          fb.fsMod.where('username', '<=', qHandle + '\uf8ff'),
          fb.fsMod.limit(15)
        );
        tasks.push(withCloudTimeout(fb.fsMod.getDocs(qPrefix), 6000).then(snap => {
          snap.forEach(d => {
            const u = Object.assign({}, d.data(), { uid: d.id });
            if (u && u.uid) {
              state.publicUsers[d.id] = u;
              fetchedPublicUserTs.set(d.id, Date.now());
            }
          });
        }).catch(() => {}));
        if (/^[a-z0-9_]{2,20}$/.test(qHandle)) {
          tasks.push(withCloudTimeout(fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'usernames', qHandle)), 5000).then(async snap => {
            if (snap.exists() && snap.data()?.uid) await fetchPublicUserByUid(snap.data().uid, false);
          }).catch(() => {}));
        }
        await Promise.all(tasks);
        scheduleSaveState(350);
        if (searchModalTab === 'people' && !document.getElementById('search-modal')?.classList.contains('hidden')) {
          renderInstantSearch(true);
        }
      } catch {}
    }

    let leaderboardCloudLoadedAt = 0;
    async function loadLeaderboardUsersFromCloud(force = false) {
      if (!fb.ready || !fb.db || !fb.fsMod) return;
      if (!force && leaderboardCloudLoadedAt && (Date.now() - leaderboardCloudLoadedAt) < 120000) return;
      try {
        const qXp = fb.fsMod.query(fb.fsMod.collection(fb.db, 'publicUsers'), fb.fsMod.orderBy('xp', 'desc'), fb.fsMod.limit(25));
        const qDg = fb.fsMod.query(fb.fsMod.collection(fb.db, 'publicUsers'), fb.fsMod.orderBy('dailyGuessWins', 'desc'), fb.fsMod.limit(25));
        const [s1, s2] = await Promise.allSettled([
          withCloudTimeout(fb.fsMod.getDocs(qXp), 7500),
          withCloudTimeout(fb.fsMod.getDocs(qDg), 7500)
        ]);
        const applySnap = (res) => {
          if (res.status !== 'fulfilled' || !res.value) return;
          res.value.forEach(d => {
            const u = Object.assign({}, d.data(), { uid: d.id });
            if (u && u.uid) {
              state.publicUsers[d.id] = u;
              fetchedPublicUserTs.set(d.id, Date.now());
            }
          });
        };
        applySnap(s1);
        applySnap(s2);
        leaderboardCloudLoadedAt = Date.now();
        scheduleSaveState(350);
        if (!document.getElementById('leaderboard-modal')?.classList.contains('hidden')) renderLeaderboardModal();
      } catch {}
    }

    // ---- PRIVACY-FRIENDLY DEVICE & PWA INSTALL TELEMETRY (v99) ----
    const DEVICE_ID_KEY = 'sayro_device_id_v1';
    const DEVICE_FIRST_SEEN_KEY = 'sayro_device_first_seen_v1';
    const DEVICE_VISITS_KEY = 'sayro_device_visits_v1';
    const DEVICE_LAST_PING_KEY = 'sayro_device_last_ping_v1';
    const DEVICE_LAST_DAY_KEY = 'sayro_device_last_day_v1';
    const PWA_INSTALLED_AT_KEY = 'sayro_pwa_installed_at_v1';
    const SAYRO_APP_VERSION = 'v99';

    function getOrCreateSayroDeviceId() {
      try {
        const existing = localStorage.getItem(DEVICE_ID_KEY);
        if (existing && /^dev_[a-zA-Z0-9_-]{12,48}$/.test(existing)) return existing;
        const bytes = new Uint8Array(12);
        if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
        else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
        const fresh = 'dev_' + Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
        localStorage.setItem(DEVICE_ID_KEY, fresh);
        return fresh;
      } catch {
        return '';
      }
    }

    function detectDevicePlatform() {
      if (isIOSDevice()) return 'ios';
      const ua = (navigator.userAgent || '').toLowerCase();
      if (/android/i.test(ua)) return 'android';
      return 'desktop';
    }

    function markPwaInstalledLocally() {
      try {
        if (!localStorage.getItem(PWA_INSTALLED_AT_KEY)) {
          localStorage.setItem(PWA_INSTALLED_AT_KEY, String(Date.now()));
        }
      } catch {}
    }

    async function sendAnalyticsHeartbeat(force = false) {
      if (!fb.ready || !fb.db || !fb.fsMod) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const deviceId = getOrCreateSayroDeviceId();
      if (!deviceId) return;
      const now = Date.now();
      const today = new Date().toISOString().slice(0, 10);
      const standalone = isStandalonePWA();
      if (standalone) markPwaInstalledLocally();
      let installedAt = 0;
      let firstSeenAt = now;
      let visits = 1;
      let lastPing = 0;
      let lastDay = '';
      try {
        installedAt = Number(localStorage.getItem(PWA_INSTALLED_AT_KEY) || 0) || 0;
        firstSeenAt = Number(localStorage.getItem(DEVICE_FIRST_SEEN_KEY) || 0) || now;
        if (!localStorage.getItem(DEVICE_FIRST_SEEN_KEY)) localStorage.setItem(DEVICE_FIRST_SEEN_KEY, String(firstSeenAt));
        visits = Math.max(1, Number(localStorage.getItem(DEVICE_VISITS_KEY) || 0) || 1);
        lastPing = Number(localStorage.getItem(DEVICE_LAST_PING_KEY) || 0) || 0;
        lastDay = localStorage.getItem(DEVICE_LAST_DAY_KEY) || '';
      } catch {}

      const isNewDay = lastDay !== today;
      if (!force && !isNewDay && lastPing && (now - lastPing) < 15 * 60 * 1000) return;

      if (isNewDay && lastDay) visits = Math.min(100000, visits + 1);
      const signedUid = (fb.user && !fb.user.isAnonymous && fb.user.uid) ? String(fb.user.uid) : '';
      const payload = {
        deviceId,
        platform: detectDevicePlatform(),
        installed: Boolean(standalone || installedAt > 0),
        hasAccount: Boolean(signedUid),
        uid: signedUid,
        firstSeenAt: Math.floor(firstSeenAt),
        installedAt: Math.floor(installedAt || (standalone ? now : 0)),
        lastSeenAt: Math.floor(now),
        lastDay: today,
        appVersion: SAYRO_APP_VERSION,
        visits: Math.min(100000, Math.max(1, Math.floor(visits)))
      };
      try {
        await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'analyticsDevices', deviceId), payload, { merge: true });
        try {
          localStorage.setItem(DEVICE_LAST_PING_KEY, String(now));
          localStorage.setItem(DEVICE_LAST_DAY_KEY, today);
          localStorage.setItem(DEVICE_VISITS_KEY, String(payload.visits));
        } catch {}
      } catch {}
    }

    // ---- OWNER ANALYTICS DASHBOARD STATE & LOADER ----
    const ownerAnalyticsState = {
      loading: false,
      loadedAt: 0,
      error: '',
      devices: [],
      accounts: []
    };

    async function loadOwnerAnalyticsData(force = false) {
      if (!requireOwnerAccess(true) || !fb.ready || !fb.db || !fb.fsMod) return;
      if (ownerAnalyticsState.loading) return;
      if (!force && ownerAnalyticsState.loadedAt && (Date.now() - ownerAnalyticsState.loadedAt) < 45000) return;
      ownerAnalyticsState.loading = true;
      ownerAnalyticsState.error = '';
      if (ownerTab === 'analytics' && !document.getElementById('owner-modal')?.classList.contains('hidden')) renderOwnerModal();
      try {
        const [devRes, accRes] = await Promise.allSettled([
          withCloudTimeout(fb.fsMod.getDocs(fb.fsMod.collection(fb.db, 'analyticsDevices')), 10000),
          withCloudTimeout(fb.fsMod.getDocs(fb.fsMod.collection(fb.db, 'publicUsers')), 10000)
        ]);
        const devs = [];
        if (devRes.status === 'fulfilled' && devRes.value) {
          devRes.value.forEach(d => devs.push(Object.assign({}, d.data(), { deviceId: d.id })));
        } else if (devRes.status === 'rejected') {
          const code = devRes.reason?.code || devRes.reason?.message || 'permission-denied';
          ownerAnalyticsState.error = code;
        }
        const accs = [];
        if (accRes.status === 'fulfilled' && accRes.value) {
          accRes.value.forEach(d => {
            const u = Object.assign({}, d.data(), { uid: d.id });
            accs.push(u);
            state.publicUsers[d.id] = u;
            fetchedPublicUserTs.set(d.id, Date.now());
          });
        }
        ownerAnalyticsState.devices = devs;
        ownerAnalyticsState.accounts = accs;
        ownerAnalyticsState.loadedAt = Date.now();
      } catch (err) {
        ownerAnalyticsState.error = (err && (err.code || err.message)) || 'load_failed';
      } finally {
        ownerAnalyticsState.loading = false;
        if (ownerTab === 'analytics' && !document.getElementById('owner-modal')?.classList.contains('hidden')) renderOwnerModal();
      }
    }

    function ownerRefreshAnalytics() {
      if (!requireOwnerAccess()) return;
      sendAnalyticsHeartbeat(true).catch(() => {});
      loadOwnerAnalyticsData(true);
    }


    // =========================================================================
    // 17D. SAYRØ+ SUBSCRIPTION, 10 FREE EPISODES & TAMPER-PROOF REDEEM ENGINE (v99)
    // =========================================================================

/* === SAYRØ v101 Owner Hub Button Injector === */
(function () {
  'use strict';
  if (window.__sayroV101OwnerWrapped) return;
  window.__sayroV101OwnerWrapped = true;
  function injectV101HubBtn() {
    if (typeof ownerUnlocked === "undefined" || !ownerUnlocked) return;
    var body = document.getElementById("owner-modal-body");
    if (!body || document.getElementById("v101-owner-hub-btn")) return;
    var btn = document.createElement("button");
    btn.id = "v101-owner-hub-btn";
    btn.type = "button";
    btn.className = "w-full mb-3 py-3 px-4 rounded-2xl bg-gradient-to-r from-rose-600 via-pink-600 to-violet-600 text-white text-xs sm:text-sm font-black shadow-lg active:scale-[0.99]";
    btn.textContent = "⚡ لوحة تحكم v100 الشاملة (السيرفرات الجديدة • الباقات • البلاغات والحظر • الإعلانات)";
    btn.onclick = function () { if (typeof window.openV100OwnerHub === "function") window.openV100OwnerHub("servers"); };
    var inner = body.firstElementChild || body;
    inner.insertBefore(btn, inner.firstChild);
  }
  if (typeof window.renderOwnerModal === "function") {
    var origRenderOwner = window.renderOwnerModal;
    window.renderOwnerModal = async function () {
      var res = await origRenderOwner.apply(this, arguments);
      injectV101HubBtn();
      return res;
    };
  }
})();
