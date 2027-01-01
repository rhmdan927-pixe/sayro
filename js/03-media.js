
    function toggleChapterCommentsDrawer() {
      readerState.commentsDrawerOpen = !readerState.commentsDrawerOpen;
      document.getElementById('chapter-comments-drawer').classList.toggle('hidden', !readerState.commentsDrawerOpen);
      if (readerState.commentsDrawerOpen) renderChapterComments();
    }

    function postChapterComment(inputId, spoilerId) {
      postScopedComment('chapter', readerState.chapterId, inputId, spoilerId);
    }

    function likeChapterComment(cid) {
      toggleCommentLike('chapter', readerState.chapterId, cid, null);
    }

    function renderChapterComments() {
      const chId = readerState.chapterId;
      const list = getCommentBucket('chapter', chId);
      const isRtlDir = document.documentElement.dir === 'rtl';
      const arrow = isRtlDir ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7';
      const backBtn = document.getElementById('ch-comments-back-btn');
      if (backBtn) backBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${arrow}"/></svg><span>${t('back')}</span>`;
      const titleEl = document.getElementById('ch-comments-drawer-title');
      if (titleEl) titleEl.textContent = `${t('chapterComments')} — ${t('chapter')} ${readerState.chapterNumber}`;
      const subEl = document.getElementById('ch-comments-drawer-sub');
      if (subEl) subEl.textContent = document.getElementById('reader-manga-title')?.textContent || '';
      const cntEl = document.getElementById('ch-comments-drawer-count');
      if (cntEl) cntEl.textContent = String(list.length);
      const threadFull = renderCommentThreadHTML('chapter', chId, false);

      const drawerBody = document.getElementById('ch-comments-drawer-body');
      if (drawerBody) {
        drawerBody.innerHTML = `
          <div class="surface-panel rounded-2xl p-4 space-y-3">
            <textarea id="ch-drawer-inp" rows="3" placeholder="${escapeHTML(t('writeCommentPh'))}" class="w-full bg-[#0a0b0f] border border-white/15 focus:border-white/30 rounded-xl p-3 text-xs sm:text-sm text-white focus:outline-none"></textarea>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <label class="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer"><input id="ch-drawer-sp" type="checkbox" class="accent-rose-600" /><span>${t('spoilerLbl')}</span></label>
              <button type="button" onclick="postChapterComment('ch-drawer-inp','ch-drawer-sp')" class="px-5 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-bold active:scale-95">${t('postComment')}</button>
            </div>
          </div>
          <div class="space-y-3">${threadFull}</div>`;
      }

      const endEl = document.getElementById('reader-end-comments');
      if (endEl) {
        endEl.innerHTML = `
          <div class="surface-panel rounded-2xl p-5 space-y-4">
            <h3 class="text-sm font-extrabold text-white">${t('chapterComments')} — ${t('chapter')} ${escapeHTML(readerState.chapterNumber)} (${list.length})</h3>
            <div class="space-y-2">
              <textarea id="ch-end-inp" rows="2" placeholder="${escapeHTML(t('writeCommentPh'))}" class="w-full bg-[#0a0b0f] border border-white/10 rounded-xl p-3 text-xs text-white"></textarea>
              <div class="flex items-center justify-between"><label class="flex items-center gap-1.5 text-xs text-zinc-400"><input id="ch-end-sp" type="checkbox" class="accent-rose-600" />${t('spoilerLbl')}</label><button type="button" onclick="postChapterComment('ch-end-inp','ch-end-sp')" class="px-4 py-2 rounded-xl accent-bg text-white text-xs font-bold">${t('postComment')}</button></div>
            </div>
            <div class="space-y-3">${threadFull}</div>
          </div>`;
      }
    }

    function closeReader(skipReturnDetail = false) {
      stopScopedCommentsWatch('chapter');
      stopReaderAutoScroll();
      stopReaderAmbientAudio(true);
      const returnId = !skipReturnDetail ? readerState.returnToDetailId : null;
      readerState.returnToDetailId = null;
      if (pageObserver) { pageObserver.disconnect(); pageObserver = null; }
      clearTimeout(peekTimer);
      resetEdgeExitPill();
      readerState.commentsDrawerOpen = false;
      document.getElementById('chapter-comments-drawer')?.classList.add('hidden');
      document.getElementById('reader-chapters-sheet')?.classList.add('hidden');
      document.getElementById('reader-settings-panel')?.classList.add('hidden');
      document.getElementById('reader-translator-bar')?.classList.add('hidden');
      readerState.zoom = 1;
      document.getElementById('reader-scroll-area')?.classList.remove('is-zoomed');
      document.getElementById('reader-overlay')?.classList.add('hidden');
      if (returnId && getAllManga().some(w => w.id === returnId)) {
        openDetailModal(returnId);
        return;
      }
      unlockBodyScrollIfNoneOpen();
    }
    function toggleReaderMode() {
      setReaderModeExplicit(readerState.mode === 'vertical' ? 'page' : 'vertical');
    }
    function toggleReaderSettings(forceState) {
      const el = document.getElementById('reader-settings-panel');
      if (!el) return;
      const shouldOpen = typeof forceState === 'boolean' ? forceState : el.classList.contains('hidden');
      if (shouldOpen) {
        stopReaderAutoScroll();
        document.getElementById('reader-chapters-sheet')?.classList.add('hidden');
        renderReaderStudioSettingsUI();
        renderReaderTintPills();
        el.classList.remove('hidden');
      } else {
        el.classList.add('hidden');
      }
      document.getElementById('rdr-settings-btn')?.classList.toggle('is-active', shouldOpen);
    }
    let _readerZoomRaf = null;
    let _suppressReaderScrollHud = false;

    function cancelReaderZoomAnim() {
      if (_readerZoomRaf) {
        cancelAnimationFrame(_readerZoomRaf);
        _readerZoomRaf = null;
      }
    }

    function applyReaderZoomLayout(focusClientX = null, focusClientY = null, fixedAnchor = null) {
      const area = document.getElementById('reader-scroll-area');
      const box = document.getElementById('reader-pages-container');
      if (!area || !box) return;

      const z = Math.max(1, Math.min(3.5, Number(readerState.zoom) || 1));
      readerState.zoom = z;

      const rect = area.getBoundingClientRect();
      const fx = focusClientX !== null ? (focusClientX - rect.left) : rect.width / 2;
      const fy = focusClientY !== null ? (focusClientY - rect.top) : rect.height / 2;

      let relX = 0.5, relY = 0;
      if (fixedAnchor) {
        relX = fixedAnchor.relX;
        relY = fixedAnchor.relY;
      } else {
        const boxTop = box.offsetTop || 0;
        const boxH = Math.max(1, box.offsetHeight || 1);
        const contentY = area.scrollTop + fy - boxTop;
        relY = Math.max(0, Math.min(1, contentY / boxH));
        relX = Math.max(0, Math.min(1, (area.scrollLeft + fx) / Math.max(1, area.scrollWidth)));
      }

      const basePct = readerState.width || 94;
      const effPct = Math.round(basePct * z * 100) / 100;
      _suppressReaderScrollHud = true;
      if (z > 1.01) {
        box.style.width = effPct + '%';
        box.style.maxWidth = 'none';
        box.style.marginLeft = '0';
        box.style.marginRight = '0';
        area.classList.add('is-zoomed');
      } else {
        box.style.width = basePct + '%';
        box.style.maxWidth = basePct + '%';
        box.style.marginLeft = 'auto';
        box.style.marginRight = 'auto';
        area.classList.remove('is-zoomed');
      }

      // ALWAYS restore exact vertical coordinate proportionally (BOTH zooming IN and zooming OUT -> ZERO page jump!)
      const newBoxTop = box.offsetTop || 0;
      const newBoxH = Math.max(1, box.offsetHeight || 1);
      area.scrollTop = Math.max(0, newBoxTop + relY * newBoxH - fy);
      area.scrollLeft = z > 1.01 ? Math.max(0, relX * area.scrollWidth - fx) : 0;
      lastReaderScrollTop = area.scrollTop;
      requestAnimationFrame(() => { _suppressReaderScrollHud = false; });
    }

    function animateReaderZoomTo(targetZoom, focusClientX, focusClientY) {
      cancelReaderZoomAnim();
      const area = document.getElementById('reader-scroll-area');
      const box = document.getElementById('reader-pages-container');
      if (!area || !box) return;

      const startZ = Number(readerState.zoom) || 1;
      const endZ = Math.max(1, Math.min(3.5, targetZoom));
      const rect = area.getBoundingClientRect();
      const fx = focusClientX !== null ? (focusClientX - rect.left) : rect.width / 2;
      const fy = focusClientY !== null ? (focusClientY - rect.top) : rect.height / 2;
      const boxTop = box.offsetTop || 0;
      const boxH = Math.max(1, box.offsetHeight || 1);
      const fixedAnchor = {
        relX: Math.max(0, Math.min(1, (area.scrollLeft + fx) / Math.max(1, area.scrollWidth))),
        relY: Math.max(0, Math.min(1, (area.scrollTop + fy - boxTop) / boxH))
      };

      const dur = 260;
      const t0 = performance.now();
      const step = (now) => {
        const rawT = Math.min(1, (now - t0) / dur);
        const eased = 1 - Math.pow(1 - rawT, 3);
        readerState.zoom = startZ + (endZ - startZ) * eased;
        applyReaderZoomLayout(focusClientX, focusClientY, fixedAnchor);
        if (rawT < 1) {
          _readerZoomRaf = requestAnimationFrame(step);
        } else {
          readerState.zoom = endZ;
          applyReaderZoomLayout(focusClientX, focusClientY, fixedAnchor);
          _readerZoomRaf = null;
        }
      };
      _readerZoomRaf = requestAnimationFrame(step);
    }

    function updateReaderWidth(v) {
      readerState.width = Number(v);
      document.getElementById('reader-width-val').textContent = v + '%';
      applyReaderZoomLayout();
    }
    const READER_TINTS = [
      { id: 'none', ar: 'قياسي', en: 'Normal', icon: '☀️', build: (b) => `brightness(${b}%)` },
      { id: 'warm', ar: 'دافئ', en: 'Warm', icon: '🌅', build: (b) => `brightness(${b}%) sepia(26%) saturate(112%)` },
      { id: 'sepia', ar: 'سيبيا', en: 'Sepia', icon: '📜', build: (b) => `brightness(${b}%) sepia(48%) contrast(96%)` },
      { id: 'night', ar: 'ليلي', en: 'Night', icon: '🌙', build: (b) => `brightness(${Math.min(b, 84)}%) sepia(32%) contrast(90%)` }
    ];

    function applyReaderVisualFilter() {
      const box = document.getElementById('reader-pages-container');
      const tintId = state.readerTint || 'none';
      const tint = READER_TINTS.find(x => x.id === tintId) || READER_TINTS[0];
      if (box) box.style.filter = tint.build(readerState.brightness || 100);
      renderReaderTintPills();
    }

    function renderReaderTintPills() {
      const wrap = document.getElementById('rdr-tint-pills');
      const lbl = document.getElementById('rdr-tint-lbl');
      const activeLbl = document.getElementById('rdr-tint-active-lbl');
      const isAr = state.lang === 'ar';
      if (lbl) lbl.textContent = isAr ? 'راحة العين (فلتر القراءة)' : 'Eye Comfort Filter';
      const curId = state.readerTint || 'none';
      const cur = READER_TINTS.find(x => x.id === curId) || READER_TINTS[0];
      if (activeLbl) activeLbl.textContent = `${cur.icon} ${cur[isAr ? 'ar' : 'en']}`;
      if (!wrap) return;
      wrap.innerHTML = READER_TINTS.map(opt => {
        const active = opt.id === curId;
        return `<button type="button" onclick="setReaderTint('${opt.id}')" class="py-1.5 px-1 rounded-xl border font-bold text-center transition active:scale-95 ${active ? 'accent-bg border-transparent text-white shadow' : 'bg-[#0a0b0f] border-white/10 text-zinc-300 hover:border-white/25'}"><span class="block text-xs">${opt.icon}</span><span class="block text-[10px] mt-0.5">${escapeHTML(opt[isAr ? 'ar' : 'en'])}</span></button>`;
      }).join('');
    }

    function setReaderTint(tintId) {
      if (!READER_TINTS.some(x => x.id === tintId)) return;
      state.readerTint = tintId;
      saveState();
      applyReaderVisualFilter();
    }

    function updateReaderBrightness(v) {
      readerState.brightness = Number(v);
      document.getElementById('reader-brightness-val').textContent = v + '%';
      applyReaderVisualFilter();
    }
    function updateBubbleFontScale(v) { state.bubbleFontScale = Math.max(65, Math.min(140, Number(v) || 100)); saveState(); document.getElementById('reader-fontscale-val').textContent = state.bubbleFontScale + '%'; redrawAllTranslatedCanvases(); }
    function stepBubbleFontScale(d) { updateBubbleFontScale((state.bubbleFontScale || 100) + d); }
    function updateBubbleFontFamily(f) { state.bubbleFontFamily = f; saveState(); redrawAllTranslatedCanvases(); }
    function updateWhiteningPad(v) { state.bubbleWhiteningPad = Math.max(0, Math.min(14, Number(v) || 0)); saveState(); const el = document.getElementById('reader-pad-val'); if (el) el.textContent = state.bubbleWhiteningPad + '%'; redrawAllTranslatedCanvases(); }
    function toggleTranslateSfx(c) { state.translateSfx = Boolean(c); saveState(); redrawAllTranslatedCanvases(); }
    function toggleAutoTranslate() {
      readerState.autoTranslate = !readerState.autoTranslate;
      document.getElementById('rdr-auto-btn').classList.toggle('is-on', readerState.autoTranslate);
      if (readerState.autoTranslate && !translationCache[getPageKey(readerState.page)]) translateActivePage();
    }
    function toggleOriginalView() {
      readerState.showOriginal = !readerState.showOriginal;
      document.getElementById('rdr-orig-lbl').textContent = readerState.showOriginal ? t('showOriginal') : t('showTranslated');
      document.querySelectorAll('canvas.overlay-canvas').forEach(c => c.classList.toggle('peeking', readerState.showOriginal));
    }
    function handleReaderScroll() {
      if (readerState.mode !== 'vertical' || _suppressReaderScrollHud) return;
      const el = document.getElementById('reader-scroll-area');
      const st = el.scrollTop;
      document.getElementById('reader-progress-bar').style.width = Math.min(100, Math.round((st / Math.max(1, el.scrollHeight - el.clientHeight)) * 100)) + '%';
      if (st > lastReaderScrollTop + 18 && st > 70) { if (readerState.hudVisible) setReaderHudVisible(false); }
      else if (st < lastReaderScrollTop - 22 || st < 35) { if (!readerState.hudVisible) setReaderHudVisible(true); }
      lastReaderScrollTop = st;
    }
    function nextPage() { if (readerState.page < readerState.totalPages) { readerState.page++; renderReaderPages(); } else nextChapter(); }
    function prevPage() { if (readerState.page > 1) { readerState.page--; renderReaderPages(); } else prevChapter(); }
    function jumpToChapterById(id) { if (readerState.mangaId !== 'local') openRealChapter(readerState.mangaId, id); }
    function nextChapter() { const i = readerState.chaptersList.findIndex(c => c.id === readerState.chapterId); if (i >= 0 && i < readerState.chaptersList.length - 1) openRealChapter(readerState.mangaId, readerState.chaptersList[i + 1].id); }
    function prevChapter() { const i = readerState.chaptersList.findIndex(c => c.id === readerState.chapterId); if (i > 0) openRealChapter(readerState.mangaId, readerState.chaptersList[i - 1].id); }


    // -----------------------------------------------------------------------
    // 16B. INTERNAL ANIME VIDEO PLAYER (2x Long-Press, Double-Tap Seek, Multi-Server, Multi-Quality, Episode Comments)
    // -----------------------------------------------------------------------
    const isAndroidBrowser = /Android/i.test(navigator.userAgent || '');
    const isIOSPhone = /iPhone|iPod/i.test(navigator.userAgent || '');
    const isIOSBrowser = isIOSPhone || /iPad/i.test(navigator.userAgent || '') || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isMobilePhone = isAndroidBrowser || isIOSPhone || (isIOSBrowser && Math.min(window.screen?.width || 999, window.screen?.height || 999) <= 540);

    const animePlayer = {
      animeId: null, episodeId: null, serverIdx: 0, qualityIdx: 0,
      speed: 1, commentsOpen: false,
      hls: null, videoEl: null,
      nextCdTimer: null, nextCdSec: 5,
      isDirect: true,
      loadGen: 0,
      stallTimer: null,
      mirrorUrls: [],
      mirrorIdx: 0,
      currentRawUrl: '',
      currentResolvedUrl: '',
      lastAniSrcTime: 0,
      usingArchiveEmbed: false,
      usingFastStream: false,
      fastStreamUrl: '',
      hasStartedPlaying: false,
      cinemaFull: false,
      cinemaManualExit: false,
      cinemaManualPortrait: false,
      cinemaDimTimer: null,
      returnToDetailId: null
    };

    // Fast Archive.org Direct Storage + Fast-Start Derivative Cache (fixes iOS Safari AVPlayer stall!)
    const archiveMirrorCache = {};
    const archiveMirrorInFlight = {};

    function parseArchiveDownloadParts(url) {
      const u = sanitizeURL(url);
      if (!u) return null;
      const m = u.match(/^https?:\/\/(?:www\.)?archive\.org\/download\/([^/?#]+)\/(.+)$/i);
      if (!m) return null;
      try {
        return { id: decodeURIComponent(m[1]).trim(), filePath: m[2] };
      } catch {
        return { id: m[1].trim(), filePath: m[2] };
      }
    }

    function buildArchiveEmbedUrl(url) {
      const parts = parseArchiveDownloadParts(url);
      if (!parts || !parts.id) return '';
      const cleanPath = String(parts.filePath || '').split(/[?#]/)[0];
      return cleanPath
        ? `https://archive.org/embed/${encodeURIComponent(parts.id)}/${cleanPath}?autoplay=1`
        : `https://archive.org/embed/${encodeURIComponent(parts.id)}?autoplay=1`;
    }

    function buildCloudflareStreamUrl(rawUrl) {
      if (!state.cfStreamProxyEnabled) return '';
      const base = sanitizeURL(state.geminiProxyUrl || '').replace(/\/+$/, '');
      if (!base || !parseArchiveDownloadParts(rawUrl)) return '';
      return `${base}/stream?url=${encodeURIComponent(rawUrl)}`;
    }

    async function resolveArchiveMirrorMeta(id, timeoutMs = 2600) {
      if (!id) return null;
      const cached = archiveMirrorCache[id];
      if (cached && (Date.now() - cached.ts) < 30 * 60 * 1000) return cached;
      if (archiveMirrorInFlight[id]) {
        return Promise.race([
          archiveMirrorInFlight[id],
          new Promise(res => setTimeout(() => res(null), timeoutMs))
        ]);
      }
      const p = (async () => {
        const controller = new AbortController();
        const tId = setTimeout(() => controller.abort(), Math.max(3000, timeoutMs + 900));
        try {
          const res = await fetch(`https://archive.org/metadata/${encodeURIComponent(id)}`, { signal: controller.signal });
          if (!res.ok) return null;
          const data = await res.json();
          const fastDerivatives = {};
          const hlsDerivatives = {};
          const files = Array.isArray(data?.files) ? data.files : [];
          files.forEach(f => {
            if (!f || !f.name) return;
            const name = String(f.name);
            const src = String(f.source || '').toLowerCase();
            const orig = String(f.original || '').trim();
            const fmt = String(f.format || '').toLowerCase();
            if (/\.m3u8$/i.test(name)) {
              if (orig) hlsDerivatives[orig.toLowerCase()] = name;
              const baseGuess = name.replace(/\.m3u8$/i, '.mp4').toLowerCase();
              if (!hlsDerivatives[baseGuess]) hlsDerivatives[baseGuess] = name;
            } else if (src === 'derivative' && /\.mp4$/i.test(name) && (fmt.includes('h.264') || fmt.includes('mpeg4') || /\.ia\.mp4$/i.test(name))) {
              if (orig) fastDerivatives[orig.toLowerCase()] = name;
              const baseGuess = name.replace(/\.ia\.mp4$/i, '.mp4').toLowerCase();
              if (!fastDerivatives[baseGuess]) fastDerivatives[baseGuess] = name;
            }
          });
          const entry = { id, fastDerivatives, hlsDerivatives, ts: Date.now() };
          archiveMirrorCache[id] = entry;
          return entry;
        } catch {
          return null;
        } finally {
          clearTimeout(tId);
          delete archiveMirrorInFlight[id];
        }
      })();
      archiveMirrorInFlight[id] = p;
      return Promise.race([
        p,
        new Promise(res => setTimeout(() => res(null), timeoutMs))
      ]);
    }

    function getArchiveFastDerivativeUrl(rawUrl, meta) {
      const parts = parseArchiveDownloadParts(rawUrl);
      if (!parts || !meta) return '';
      let decodedFile = parts.filePath.split(/[?#]/)[0];
      try { decodedFile = decodeURIComponent(decodedFile); } catch {}
      const key = decodedFile.toLowerCase();
      // Prefer HLS (.m3u8) first on iOS, then web-optimized .ia.mp4 — ALWAYS via archive.org/download so Archive routes to fast dn7xxx CDN!
      const hlsName = meta.hlsDerivatives && meta.hlsDerivatives[key];
      if (hlsName) {
        const enc = hlsName.split('/').map(s => encodeURIComponent(s)).join('/');
        return `https://archive.org/download/${encodeURIComponent(parts.id)}/${enc}`;
      }
      const matchName = meta.fastDerivatives && meta.fastDerivatives[key];
      if (!matchName || matchName.toLowerCase() === key) return '';
      const encPath = matchName.split('/').map(s => encodeURIComponent(s)).join('/');
      return `https://archive.org/download/${encodeURIComponent(parts.id)}/${encPath}`;
    }

    function buildArchiveCandidateUrlsFromMeta(rawUrl, meta, preferFastDerivative = false) {
      // NEVER substitute slow raw storage nodes (ia80xxxx.us.archive.org)!
      // Always route via Cloudflare /stream (if enabled) -> fast CDN archive.org/download derivative -> original archive.org/download CDN.
      const list = [];
      const cfUrl = buildCloudflareStreamUrl(rawUrl);
      if (cfUrl) list.push(cfUrl);
      const fastUrl = getArchiveFastDerivativeUrl(rawUrl, meta);
      if (preferFastDerivative && fastUrl && !list.includes(fastUrl)) list.push(fastUrl);
      if (rawUrl && !list.includes(rawUrl)) list.push(rawUrl);
      if (!preferFastDerivative && fastUrl && !list.includes(fastUrl)) list.push(fastUrl);
      return list;
    }

    function prefetchArchiveMirrorsForAnime(animeId) {
      const eps = (state.animeEpisodes && state.animeEpisodes[animeId]) || [];
      const seenIds = new Set();
      eps.slice(0, 24).forEach(ep => {
        (ep.servers || []).forEach(s => {
          (s.qualities || []).forEach(q => {
            const parts = parseArchiveDownloadParts(q && q.url);
            if (parts && parts.id && !seenIds.has(parts.id) && !archiveMirrorCache[parts.id]) {
              seenIds.add(parts.id);
              resolveArchiveMirrorMeta(parts.id, 3500);
            }
          });
        });
      });
    }

    function setAnimeLoadStatus(text) {
      const box = document.getElementById('ap-load-status');
      const txt = document.getElementById('ap-load-status-txt');
      if (!box) return;
      if (!text) {
        box.classList.add('hidden');
        return;
      }
      if (txt) txt.textContent = text;
      box.classList.remove('hidden');
    }

    function hideAnimeStallBar() {
      document.getElementById('ap-stall-bar')?.classList.add('hidden');
    }

    function showAnimeStallBar(msg) {
      const bar = document.getElementById('ap-stall-bar');
      const msgEl = document.getElementById('ap-stall-msg');
      const actEl = document.getElementById('ap-stall-actions');
      if (!bar || !actEl) return;
      const isAr = state.lang === 'ar';
      if (msgEl) msgEl.textContent = msg || (isAr ? 'التحميل بطيء من هذا السيرفر — جرّب خياراً أسرع:' : 'Slow response from this server — try a faster option:');
      const { ep } = getCurrentAnimeAndEp();
      const servers = (ep && ep.servers) || [];
      const curSrv = servers[animePlayer.serverIdx] || servers[0];
      const qualities = (curSrv && curSrv.qualities) ? curSrv.qualities.filter(q => sanitizeURL(q.url)) : [];
      const hasAltServerOrQual = servers.length > 1 || qualities.length > 1;
      const isArchive = Boolean(parseArchiveDownloadParts(animePlayer.currentRawUrl));
      const btns = [];
      if (animePlayer.fastStreamUrl && !animePlayer.usingFastStream) {
        btns.push(`<button type="button" onclick="switchAnimeToFastStream()" class="px-2.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-extrabold active:scale-95">⚡ ${isAr ? 'بث سريع (iOS)' : 'Fast Stream'}</button>`);
      }
      if (isArchive && !animePlayer.usingArchiveEmbed) {
        btns.push(`<button type="button" onclick="switchAnimeToArchiveEmbed()" class="px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-extrabold active:scale-95">📺 ${isAr ? 'مشغّل Archive' : 'Archive Player'}</button>`);
      }
      btns.push(`<button type="button" onclick="reloadAnimeSource()" class="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-extrabold active:scale-95">🔄 ${isAr ? 'إعادة المحاولة' : 'Retry'}</button>`);
      if (hasAltServerOrQual) {
        btns.push(`<button type="button" onclick="tryNextAnimeServerOrQuality()" class="px-2.5 py-1.5 rounded-xl accent-bg text-white font-extrabold active:scale-95">🖥️ ${isAr ? 'سيرفر آخر' : 'Switch Server'}</button>`);
      }
      if (animePlayer.currentRawUrl) {
        btns.push(`<button type="button" onclick="openCurrentAnimeDirect()" class="px-2.5 py-1.5 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/15 text-zinc-200 font-bold active:scale-95">↗ ${isAr ? 'فتح مباشر' : 'Open Direct'}</button>`);
      }
      actEl.innerHTML = btns.join('');
      bar.classList.remove('hidden');
    }

    // ---- Universal Edge-to-Edge Cinema Mode (iOS Safari/PWA + Android + Desktop) ----
    function isPhoneLandscapeViewport() {
      const vw = (window.visualViewport && window.visualViewport.width) || window.innerWidth || 0;
      const vh = (window.visualViewport && window.visualViewport.height) || window.innerHeight || 0;
      return vw > vh && vh <= 540;
    }

    function updateAnimeCinemaRotateBtn() {
      const stage = document.getElementById('anime-stage');
      const rotBtn = document.getElementById('ap-cinema-rot-btn');
      const rotLbl = document.getElementById('ap-cinema-rot-lbl');
      const exitLbl = document.getElementById('ap-cinema-exit-lbl');
      if (!stage || !rotBtn) return;
      const isPortraitMobile = isMobilePhone && !isPhoneLandscapeViewport();
      rotBtn.classList.toggle('hidden', !isPortraitMobile);
      if (!isPortraitMobile) stage.classList.remove('ap-cinema-rot90');
      const isRot = stage.classList.contains('ap-cinema-rot90');
      const isPortraitUncropped = Boolean(animePlayer.cinemaFull && isPortraitMobile && !isRot);
      stage.classList.toggle('ap-cinema-portrait', isPortraitUncropped);
      if (rotLbl) rotLbl.textContent = isRot
        ? (state.lang === 'ar' ? 'عمودي' : 'Portrait')
        : (state.lang === 'ar' ? 'تدوير' : 'Rotate');
      if (exitLbl) exitLbl.textContent = state.lang === 'ar' ? 'خروج' : 'Exit';
    }

    function toggleAnimeCinemaRotate() {
      const stage = document.getElementById('anime-stage');
      if (!stage || !animePlayer.cinemaFull) return;
      stage.classList.toggle('ap-cinema-rot90');
      updateAnimeCinemaRotateBtn();
      pulseCinemaExitButton();
    }

    function getFullscreenEl() {
      return document.fullscreenElement || document.webkitFullscreenElement || null;
    }

    function requestStageNativeFullscreen(el) {
      if (!el || isIOSPhone) return;
      const fn = el.requestFullscreen || el.webkitRequestFullscreen;
      if (!fn) return;
      try {
        const res = fn.call(el, { navigationUI: 'hide' });
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch {
        try {
          const res2 = fn.call(el);
          if (res2 && typeof res2.catch === 'function') res2.catch(() => {});
        } catch {}
      }
    }

    function exitAnyNativeFullscreen() {
      if (!getFullscreenEl()) return;
      const fn = document.exitFullscreen || document.webkitExitFullscreen;
      if (!fn) return;
      try {
        const res = fn.call(document);
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch {}
    }

    function updateCinemaTrueFsButtons() {
      const inFs = Boolean(getFullscreenEl());
      const apBtn = document.getElementById('ap-cinema-truefs-btn');
      const apLbl = document.getElementById('ap-cinema-truefs-lbl');
      if (apBtn) {
        const showAp = Boolean(isAndroidBrowser && animePlayer.cinemaFull && !inFs);
        apBtn.classList.toggle('hidden', !showAp);
        if (apLbl) apLbl.textContent = state.lang === 'ar' ? 'إخفاء الشريط' : 'Hide Bar';
      }
      const wpBtn = document.getElementById('wp-cinema-truefs-btn');
      const wpLbl = document.getElementById('wp-cinema-truefs-lbl');
      if (wpBtn) {
        const showWp = Boolean(isAndroidBrowser && wpCinemaFull && !inFs);
        wpBtn.classList.toggle('hidden', !showWp);
        if (wpLbl) wpLbl.textContent = state.lang === 'ar' ? 'إخفاء الشريط' : 'Hide Bar';
      }
    }

    function requestCinemaTrueFullscreen(which = 'ap', ev = null) {
      if (ev && typeof ev.stopPropagation === 'function') ev.stopPropagation();
      const stage = which === 'wp'
        ? document.getElementById('wp-video-stage')
        : document.getElementById('anime-stage');
      if (!stage) return;
      requestStageNativeFullscreen(stage);
      if (isAndroidBrowser && !isPhoneLandscapeViewport() && screen.orientation && screen.orientation.lock) {
        try { screen.orientation.lock('landscape').catch(() => {}); } catch {}
      }
      if (isAndroidBrowser) {
        let seenTip = false;
        try { seenTip = sessionStorage.getItem('sayro_android_fs_tip_v99') === '1'; } catch {}
        if (!seenTip) {
          try { sessionStorage.setItem('sayro_android_fs_tip_v99', '1'); } catch {}
          showToast(state.lang === 'ar'
            ? '💡 رسالة أندرويد تختفي تلقائياً خلال 3 ثوانٍ — لا تسحب من الحواف حتى يبقى شريط الإشعارات مخفياً'
            : '💡 Android’s banner disappears automatically in 3s — avoid swiping edges so the status bar stays hidden', undefined, 5200);
        }
      }
      setTimeout(updateCinemaTrueFsButtons, 220);
    }

    function enterAnimeCinemaMode(fromManualTap = true) {
      const stage = document.getElementById('anime-stage');
      const overlay = document.getElementById('anime-player-overlay');
      if (!stage) return;
      if (getFullscreenEl() && getFullscreenEl() !== stage) exitAnyNativeFullscreen();
      animePlayer.cinemaFull = true;
      animePlayer.cinemaManualExit = false;
      animePlayer.cinemaManualPortrait = Boolean(fromManualTap && !isPhoneLandscapeViewport());
      stage.classList.add('ap-cinema-full');
      if (overlay) overlay.classList.add('ap-cinema-active');
      const exitLbl = document.getElementById('ap-cinema-exit-lbl');
      if (exitLbl) exitLbl.textContent = state.lang === 'ar' ? 'خروج' : 'Exit';
      updateAnimeCinemaFitLabel();
      updateAnimeCinemaRotateBtn();
      if (fromManualTap && !isIOSPhone) {
        // True same-origin fullscreen on SAYRØ stage: hides Android status bar with ZERO cross-origin banner!
        requestStageNativeFullscreen(stage);
      }
      if (fromManualTap && isAndroidBrowser && !isPhoneLandscapeViewport() && screen.orientation && screen.orientation.lock) {
        try { screen.orientation.lock('landscape').catch(() => {}); } catch {}
      }
      updateCinemaTrueFsButtons();
      pulseCinemaExitButton();
    }

    function toggleAnimeCinemaFit() {
      const stage = document.getElementById('anime-stage');
      if (!stage) return;
      stage.classList.toggle('ap-cinema-cover');
      updateAnimeCinemaFitLabel();
      pulseCinemaExitButton();
    }

    function updateAnimeCinemaFitLabel() {
      const stage = document.getElementById('anime-stage');
      const btn = document.getElementById('ap-cinema-fit-btn');
      const lbl = document.getElementById('ap-cinema-fit-lbl');
      if (!stage || !lbl) return;
      const is1337 = !animePlayer.isDirect && is1337EmbedUrl(animePlayer.currentResolvedUrl);
      if (btn) btn.classList.toggle('hidden', is1337);
      if (is1337) stage.classList.remove('ap-cinema-cover');
      const isCover = stage.classList.contains('ap-cinema-cover');
      if (animePlayer.isDirect) {
        lbl.textContent = isCover
          ? (state.lang === 'ar' ? 'أصلي' : 'Fit')
          : (state.lang === 'ar' ? 'تعبئة' : 'Fill');
      } else {
        lbl.textContent = isCover
          ? (state.lang === 'ar' ? 'حواف آمنة' : 'Safe Area')
          : (state.lang === 'ar' ? 'تمديد' : 'Full Bleed');
      }
    }

    function exitAnimeCinemaMode(isManual = false) {
      const stage = document.getElementById('anime-stage');
      const overlay = document.getElementById('anime-player-overlay');
      animePlayer.cinemaFull = false;
      animePlayer.cinemaManualPortrait = false;
      if (isManual && isPhoneLandscapeViewport()) {
        animePlayer.cinemaManualExit = true;
      }
      clearTimeout(animePlayer.cinemaDimTimer);
      if (getFullscreenEl() === stage) exitAnyNativeFullscreen();
      if (stage) stage.classList.remove('ap-cinema-full', 'ap-cinema-cover', 'ap-cinema-rot90', 'ap-cinema-portrait');
      if (overlay) overlay.classList.remove('ap-cinema-active');
      document.getElementById('ap-cinema-bar')?.classList.remove('is-dim');
      updateCinemaTrueFsButtons();
      if (isAndroidBrowser && screen.orientation && screen.orientation.unlock) {
        try { screen.orientation.unlock(); } catch {}
      }
    }

    function pulseCinemaExitButton() {
      const bar = document.getElementById('ap-cinema-bar');
      if (!bar) return;
      bar.classList.remove('is-dim');
      clearTimeout(animePlayer.cinemaDimTimer);
      animePlayer.cinemaDimTimer = setTimeout(() => {
        if (animePlayer.cinemaFull) bar.classList.add('is-dim');
      }, 2800);
    }

    function syncMobileLandscapeCinema() {
      const isLand = isPhoneLandscapeViewport();

      // 1) Regular Anime Player
      const overlay = document.getElementById('anime-player-overlay');
      const stage = document.getElementById('anime-stage');
      if (overlay && !overlay.classList.contains('hidden') && stage) {
        if (!isLand) animePlayer.cinemaManualExit = false;
        if (isMobilePhone) {
          if (isLand && !animePlayer.cinemaFull && !animePlayer.cinemaManualExit) {
            enterAnimeCinemaMode(false);
          } else if (!isLand && animePlayer.cinemaFull && !animePlayer.cinemaManualPortrait) {
            exitAnimeCinemaMode(false);
          } else if (animePlayer.cinemaFull) {
            updateAnimeCinemaRotateBtn();
          }
        }
      }

      // 2) Watch Party inside Group Chat
      const shOverlay = document.getElementById('social-hub-overlay');
      const wpStage = document.getElementById('wp-video-stage');
      if (shOverlay && !shOverlay.classList.contains('hidden') && wpStage && !wpStage.classList.contains('hidden') && wpActiveGroupId) {
        const isTypingInChat = document.activeElement && document.activeElement.id === 'sh-msg-inp';
        if (!isLand) wpCinemaManualExit = false;
        if (isMobilePhone && !isTypingInChat) {
          if (isLand && !wpCinemaFull && !wpCinemaManualExit) {
            enterWatchPartyCinemaMode(false);
          } else if (!isLand && wpCinemaFull && !wpCinemaManualPortrait) {
            exitWatchPartyCinemaMode(false);
          } else if (wpCinemaFull) {
            updateWatchPartyCinemaRotateBtn();
          }
        }
      }
    }
    const syncAndroidLandscapeCinema = syncMobileLandscapeCinema;

    window.addEventListener('resize', () => { syncMobileLandscapeCinema(); });
    window.addEventListener('orientationchange', () => { setTimeout(syncMobileLandscapeCinema, 160); });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => { syncMobileLandscapeCinema(); });
    }
    if (screen.orientation && screen.orientation.addEventListener) {
      try { screen.orientation.addEventListener('change', () => { setTimeout(syncMobileLandscapeCinema, 160); }); } catch {}
    }
    function handleSayroFullscreenChange() {
      const fsEl = getFullscreenEl();
      if (isAndroidBrowser && fsEl) {
        if (fsEl.id === 'ap-video-el') {
          exitAnyNativeFullscreen();
          enterAnimeCinemaMode(false);
        } else if (fsEl.id === 'wp-video-el') {
          exitAnyNativeFullscreen();
          enterWatchPartyCinemaMode(false);
        }
      } else if (!fsEl) {
        // When user presses Android Back / Escape to leave native fullscreen in portrait, cleanly exit cinema mode too
        if (animePlayer.cinemaFull && (!isMobilePhone || !isPhoneLandscapeViewport())) {
          exitAnimeCinemaMode(false);
        }
        if (wpCinemaFull && (!isMobilePhone || !isPhoneLandscapeViewport())) {
          exitWatchPartyCinemaMode(false);
        }
      }
      updateCinemaTrueFsButtons();
    }
    document.addEventListener('fullscreenchange', handleSayroFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleSayroFullscreenChange);

    function fmtTime(sec) {
      if (!isFinite(sec) || sec < 0) return '00:00';
      const s = Math.floor(sec);
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      const r = s % 60;
      const pad = n => String(n).padStart(2, '0');
      return h > 0 ? `${h}:${pad(m)}:${pad(r)}` : `${pad(m)}:${pad(r)}`;
    }

    const ALLOWED_IFRAME_HOSTS = new Set([
      'www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com', 'youtube-nocookie.com',
      'drive.google.com', 'docs.google.com', 'www.blogger.com', 'blogger.com',
      'player.vimeo.com', 'vimeo.com',
      'www.dailymotion.com', 'geo.dailymotion.com', 'dailymotion.com',
      'ok.ru', 'www.ok.ru', 'm.ok.ru', 'mega.nz', 'vk.com', 'vkvideo.ru',
      'iframe.mediadelivery.net',
      'streamable.com',
      'archive.org',
      'player.twitch.tv', 'clips.twitch.tv',
      'iframe.videodelivery.net',
      'video.sibnet.ru',
      'anisrc.ru',
      'vidora.ac',
      '1337embed.wtf',
      'player.videasy.org',
      'videasy.org',
      'megaplay.buzz'
    ]);

    const STRICT_SANDBOX_BASE_DOMAINS = [
      'mp4upload.com',
      'yourupload.com',
      'animerco.org', 'animerco.com',
      'witanime.site', 'witanime.cyou', 'witanime.quest', 'witanime.pics', 'witanime.art',
      'sendvid.com', 'videa.hu', 'sibnet.ru', 'vidoza.net', 'videzz.net',
      'filemoon.sx', 'filemoon.to', 'filemoon.in', 'filemoon.wf',
      'streamtape.com', 'streamtape.to', 'streamtape.net',
      'mixdrop.co', 'mixdrop.to', 'mixdrop.ag', 'mixdrop.sx', 'mixdrop.ps',
      'dood.to', 'dood.so', 'dood.la', 'dood.wf', 'dood.yt', 'dood.li', 'dood.pm', 'ds2play.com', 'd0000d.com', 'd000d.com',
      'lulustream.com', 'luluvdo.com', 'lulu.st',
      'megacloud.tv', 'megacloud.blog', 'rabbitstream.net', 'dokicloud.one', 'rapid-cloud.co',
      'dhtpre.com', 'peytonepre.com', 'movearnpre.com', 'dingtezuni.com', 'smoothpre.com', 'minochinos.com',
      'haxloppd.com', 'davioad.com', 'dumbalag.com', 'cybervynx.com', 'gradehgplus.com', 'taylorplayer.com', 'auvexiug.com'
    ];

    const STRICT_SANDBOX_HOST_PATTERNS = [
      /^(?:[a-z0-9-]+\.)?uqload\.[a-z]{2,8}$/i,
      /^(?:[a-z0-9-]+\.)?vidmoly\.[a-z]{2,8}$/i,
      /^(?:[a-z0-9-]+\.)?michi(?:player)?\.[a-z]{2,8}$/i,
      /^(?:[a-z0-9-]+\.)?yon[ag]play\.[a-z]{2,8}$/i,
      /^(?:[a-z0-9-]+\.)?soraplay\.[a-z]{2,8}$/i,
      /^(?:[a-z0-9-]+\.)?hg(?:cloud|link|play|hub|stream)\.[a-z]{2,8}$/i,
      /^(?:[a-z0-9-]+\.)?(?:streamwish|sfastwish|strwish|flaswish|awish|dwish|mwish|wishfast|wishonly)\.[a-z]{2,8}$/i,
      /^(?:[a-z0-9-]+\.)?(?:vidhide|vidhidepro|vidhidevip|vidhidefast|vidhideplus|earnvids|ryderjet)\.[a-z]{2,8}$/i,
      /^(?:[a-z0-9-]+\.)?(?:filemoon|moonplayer)\.[a-z]{2,8}$/i,
      /^(?:[a-z0-9-]+\.)?(?:voe|voe-unblock)\.[a-z]{2,8}$/i,
      /^(?:[a-z0-9-]+\.)?dood(?:stream)?\.[a-z]{2,8}$/i,
      /^(?:[a-z0-9-]+\.)?mixdrop\.[a-z]{2,8}$/i,
      /^(?:[a-z0-9-]+\.)?lulustream\.[a-z]{2,8}$/i,
      /^(?:[a-z0-9-]+\.)?streamtape\.[a-z]{2,8}$/i,
      /^(?:[a-z0-9-]+\.)?vidoza\.[a-z]{2,8}$/i,
      /^(?:[a-z0-9-]+\.)?mp4upload\.[a-z]{2,8}$/i,
      /^(?:[a-z0-9-]+\.)?yourupload\.[a-z]{2,8}$/i
    ];

    function matchesBaseDomain(h, base) {
      return h === base || h.endsWith('.' + base);
    }

    function isCustomTrustedHost(hostname) {
      const h = sanitizeTrustedHost(hostname);
      if (!h) return false;
      const custom = Array.isArray(state.customTrustedHosts) ? state.customTrustedHosts : [];
      return custom.some(base => sanitizeTrustedHost(base) === h);
    }

    function isStrictSandboxedHost(hostname) {
      const h = String(hostname || '').toLowerCase().replace(/^\.+|\.+$/g, '');
      if (!h) return false;
      if (h === 'video.sibnet.ru') return true;
      if (STRICT_SANDBOX_HOST_PATTERNS.some(rx => rx.test(h))) return true;
      if (STRICT_SANDBOX_BASE_DOMAINS.some(base => matchesBaseDomain(h, base))) return true;
      if (isCustomTrustedHost(h)) return true;
      return false;
    }


    function getV100ServerDomain(key, fallbackDomain) {
      const ov = (state && state.serverDomainOverrides && state.serverDomainOverrides[key]) ? String(state.serverDomainOverrides[key]).trim() : '';
      return ov.replace(/^https?:\/\//i, '').replace(/\/+$/, '') || fallbackDomain;
    }
    function buildVidLinkEmbedUrl(anime, epNum, opts = {}) {
      const malId = Number((anime && anime.malId) || 0);
      if (!malId) return '';
      const dom = getV100ServerDomain('vidlink', 'vidlink.pro');
      const mode = opts.dub ? 'dub' : 'sub';
      let url;
      try { url = new URL('https://' + dom + '/anime/' + malId + '/' + epNum + '/' + mode); } catch { return ''; }
      url.searchParams.set('fallback', 'true');
      url.searchParams.set('primaryColor', getSayroAccentHexNoHash());
      const cleanSub = sanitizeSubUrl(opts.subUrl || '');
      if (cleanSub) { url.searchParams.set('sub_file', cleanSub); url.searchParams.set('sub_label', 'العربية'); }
      return url.href;
    }
    function buildVidPlusEmbedUrl(anime, epNum, opts = {}) {
      const aid = Number((anime && anime.anilistId) || 0);
      if (!aid) return '';
      const dom = getV100ServerDomain('vidplus', 'player.vidplus.to');
      return 'https://' + dom + '/embed/anime/' + aid + '/' + epNum + '?dub=' + (opts.dub ? 'true' : 'false');
    }
    function buildPlayApiEmbedUrl(anime, epNum, opts = {}) {
      const aid = Number((anime && anime.anilistId) || 0);
      if (!aid) return '';
      const dom = getV100ServerDomain('playapi', 'anime.playapi.cyou');
      return 'https://' + dom + '/embed?id=' + aid + '&ep=' + epNum + '&audio=' + (opts.dub ? 'dub' : 'sub');
    }
    function resolveCustomAnimeServerUrl(tpl, anime, epNum, opts = {}) {
      if (!tpl || !anime) return '';
      return String(tpl)
        .replace(/\{malId\}/g, String(anime.malId || ''))
        .replace(/\{anilistId\}/g, String(anime.anilistId || ''))
        .replace(/\{ep\}/g, String(epNum || 1))
        .replace(/\{mode\}/g, opts.dub ? 'dub' : 'sub')
        .replace(/\{dubBool\}/g, opts.dub ? 'true' : 'false')
        .replace(/\{accent\}/g, getSayroAccentHexNoHash())
        .replace(/\{subUrl\}/g, encodeURIComponent(sanitizeSubUrl(opts.subUrl || '') || ''));
    }

    function isAllowedIframeHost(hostname) {
      const h = String(hostname || '').toLowerCase().replace(/^\.+|\.+$/g, '');
      if (!h) return false;
      try {
        const selfHost = String(window.location && window.location.hostname || '').toLowerCase();
        if (selfHost && (h === selfHost || h.endsWith('.' + selfHost))) return false;
      } catch {}
      if (ALLOWED_IFRAME_HOSTS.has(h)) return true;
      if (isAniSrcHostname(h)) return true;
      if (h.endsWith('.cloudflarestream.com') && h.length > '.cloudflarestream.com'.length) return true;
      if (isStrictSandboxedHost(h)) return true;
      return false;
    }

    // -----------------------------------------------------------------------
    // ANISRC ENGINE (Auto-Server, In-Memory /ids/ Index, sub_url & PLAYER_EVENT)
    // -----------------------------------------------------------------------
    const anisrcCache = {
      subEps: null,
      dubEps: null,
      byAnime: null,
      loading: null,
      loadedAt: 0
    };

    function getAniSrcBase() {
      const raw = sanitizeURL((state && state.anisrcBase) || 'https://anisrc.ru');
      return (raw || 'https://anisrc.ru').replace(/\/+$/, '');
    }

    function getAniSrcOrigin() {
      try { return new URL(getAniSrcBase()).origin; } catch { return 'https://anisrc.ru'; }
    }

    function isAniSrcHostname(hostname) {
      const h = String(hostname || '').toLowerCase().replace(/^\.+|\.+$/g, '');
      if (!h) return false;
      try {
        const baseHost = new URL(getAniSrcBase()).hostname.toLowerCase();
        if (h === baseHost || h.endsWith('.' + baseHost)) return true;
      } catch {}
      return h === 'anisrc.ru' || h.endsWith('.anisrc.ru');
    }

    function isAniSrcUrl(url) {
      try {
        const parsed = new URL(url);
        return isAniSrcHostname(parsed.hostname) && /\/embed\/anime\//i.test(parsed.pathname);
      } catch { return false; }
    }

    function isVidoraUrl(url) {
      try {
        const parsed = new URL(url);
        const h = parsed.hostname.toLowerCase();
        return (h === 'vidora.ac' || h.endsWith('.vidora.ac')) && /\/anime\//i.test(parsed.pathname);
      } catch { return false; }
    }

    function is1337EmbedUrl(url) {
      try {
        const parsed = new URL(url);
        const h = parsed.hostname.toLowerCase();
        return (h === '1337embed.wtf' || h.endsWith('.1337embed.wtf')) && /\/embed\/anime\//i.test(parsed.pathname);
      } catch { return false; }
    }

    function isVideasyUrl(url) {
      try {
        const parsed = new URL(url);
        const h = parsed.hostname.toLowerCase();
        return (h === 'player.videasy.org' || h === 'videasy.org' || h.endsWith('.videasy.org')) && /\/anime\//i.test(parsed.pathname);
      } catch { return false; }
    }

    function isMegaPlayUrl(url) {
      try {
        const parsed = new URL(url);
        const h = parsed.hostname.toLowerCase();
        return (h === 'megaplay.buzz' || h.endsWith('.megaplay.buzz')) && /\/stream\//i.test(parsed.pathname);
      } catch { return false; }
    }

    function isUnsandboxedSmartEmbed(url) {
      return isVidoraUrl(url) || is1337EmbedUrl(url) || isVideasyUrl(url) || isMegaPlayUrl(url);
    }

    function isSmartAnimeEmbedUrl(url) {
      return isAniSrcUrl(url) || isUnsandboxedSmartEmbed(url);
    }

    function hasAnyAutoAnimeServerEnabled() {
      if (!state) return true;
      return state.vidoraEnabled !== false
        || state.anisrcEnabled !== false
        || state.embed1337Enabled !== false
        || state.videasyEnabled !== false
        || state.megaplayEnabled !== false;
    }

    async function ensureAnimeMalId(anime) {
      if (!anime || Number(anime.malId || 0) > 0) return Number((anime && anime.malId) || 0);
      const aid = Number(anime.anilistId || 0);
      if (!aid) return 0;
      if (coverCache[aid] && Number(coverCache[aid].malId || 0) > 0) {
        return Number(coverCache[aid].malId);
      }
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 3000) : null;
      try {
        const res = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({
            query: 'query ($id: Int) { Media(id: $id, type: ANIME) { id idMal popularity coverImage { extraLarge large } bannerImage } }',
            variables: { id: aid }
          }),
          signal: controller ? controller.signal : undefined
        });
        if (!res.ok) return 0;
        const json = await res.json();
        const media = json && json.data && json.data.Media;
        const malId = Number((media && media.idMal) || 0);
        if (malId > 0) {
          const prev = coverCache[aid] || {};
          coverCache[aid] = {
            cover: sanitizeURL((media.coverImage && (media.coverImage.extraLarge || media.coverImage.large)) || '') || prev.cover || '',
            banner: sanitizeURL(media.bannerImage || '') || prev.banner || '',
            popularity: Number(media.popularity || 0) || prev.popularity || 0,
            malId
          };
          try { localStorage.setItem(COVER_CACHE_KEY, JSON.stringify(coverCache)); } catch {}
          return malId;
        }
      } catch {} finally { if (timer) clearTimeout(timer); }
      return 0;
    }

    function getAniSrcThemeParam() {
      const map = { crimson: 'crimson', violet: 'royal', amber: 'gold', emerald: 'emerald', cyan: 'ocean' };
      return map[(state && state.theme) || 'crimson'] || 'crimson';
    }

    function getSayroAccentHexNoHash() {
      const map = { crimson: 'E11D48', violet: '8B5CF6', amber: 'F59E0B', emerald: '10B981', cyan: '06B6D4' };
      return map[(state && state.theme) || 'crimson'] || 'E11D48';
    }

    function getAniSrcEpisodeCountForAnime(anime) {
      if (!anime || !hasAnyAutoAnimeServerEnabled() || !anisrcCache.byAnime) return 0;
      const aid = Number(anime.anilistId || 0);
      if (!aid) return 0;
      const list = anisrcCache.byAnime.get(aid);
      return list ? list.length : 0;
    }

    async function ensureAniSrcIndexLoaded(force = false) {
      if (!hasAnyAutoAnimeServerEnabled()) return null;
      if (!force && anisrcCache.subEps && (Date.now() - anisrcCache.loadedAt) < 6 * 3600 * 1000) {
        return anisrcCache;
      }
      if (anisrcCache.loading) return anisrcCache.loading;

      anisrcCache.loading = (async () => {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 12000) : null;
        try {
          const base = getAniSrcBase();
          const fetchOpts = controller ? { signal: controller.signal } : {};
          const [subRes, dubRes] = await Promise.all([
            fetch(`${base}/ids/eps_anilist.txt`, fetchOpts),
            fetch(`${base}/ids/eps_anilist_dub.txt`, fetchOpts).catch(() => null)
          ]);
          if (subRes && subRes.ok) {
            const rawLines = (await subRes.text()).trim().split(/\r?\n/);
            const subSet = new Set();
            const byAnime = new Map();
            for (let i = 0; i < rawLines.length; i++) {
              const line = rawLines[i].trim();
              if (!line) continue;
              subSet.add(line);
              const sep = line.indexOf('_');
              if (sep > 0) {
                const aid = Number(line.slice(0, sep));
                const epNum = Number(line.slice(sep + 1));
                if (aid > 0 && epNum > 0) {
                  let arr = byAnime.get(aid);
                  if (!arr) { arr = []; byAnime.set(aid, arr); }
                  arr.push(epNum);
                }
              }
            }
            byAnime.forEach(arr => arr.sort((a, b) => a - b));
            anisrcCache.subEps = subSet;
            anisrcCache.byAnime = byAnime;
            anisrcCache.loadedAt = Date.now();
          }
          if (dubRes && dubRes.ok) {
            const dubLines = (await dubRes.text()).trim().split(/\r?\n/);
            const dubSet = new Set();
            for (let i = 0; i < dubLines.length; i++) {
              const l = dubLines[i].trim();
              if (l) dubSet.add(l);
            }
            anisrcCache.dubEps = dubSet;
          }
        } catch {} finally {
          if (timer) clearTimeout(timer);
          anisrcCache.loading = null;
        }
        return anisrcCache;
      })();

      return anisrcCache.loading;
    }

    function buildAniSrcEmbedUrl(anime, epNum, opts = {}) {
      if (!anime) return '';
      const base = getAniSrcBase();
      const idPart = anime.anilistId
        ? String(anime.anilistId)
        : (anime.malId ? `mal${anime.malId}` : '');
      if (!idPart) return '';
      const epPath = opts.dub ? `${epNum}-dub` : String(epNum);
      let url;
      try { url = new URL(`${base}/embed/anime/${idPart}/${epPath}`); } catch { return ''; }
      url.searchParams.set('theme', getAniSrcThemeParam());
      url.searchParams.set('autonext', '0');
      if (opts.autoplay) url.searchParams.set('autoplay', '1');
      if (opts.startAt && Number(opts.startAt) > 10) {
        url.searchParams.set('startAt', String(Math.floor(Number(opts.startAt))));
      }
      const cleanSub = sanitizeSubUrl(opts.subUrl || '');
      if (cleanSub) {
        url.searchParams.set('sub_url', cleanSub);
        url.searchParams.set('sub_label', 'العربية');
        url.searchParams.set('sub_lang', 'ar');
      }
      return url.href;
    }

    function buildVidoraEmbedUrl(anime, epNum, opts = {}) {
      if (!anime) return '';
      const malId = Number(anime.malId || 0);
      if (!malId) return '';
      const mode = opts.dub ? 'dub' : 'sub';
      let url;
      try { url = new URL(`https://vidora.ac/anime/${malId}/${epNum}/${mode}`); } catch { return ''; }
      url.searchParams.set('fallback', 'true');
      url.searchParams.set('primaryColor', getSayroAccentHexNoHash());
      url.searchParams.set('secondaryColor', '1a1d28');
      url.searchParams.set('iconColor', 'ffffff');
      url.searchParams.set('title', 'false');
      url.searchParams.set('poster', 'true');
      url.searchParams.set('nextbutton', 'false');
      url.searchParams.set('autoplay', opts.autoplay ? 'true' : 'false');
      if (opts.startAt && Number(opts.startAt) > 10) {
        url.searchParams.set('startAt', String(Math.floor(Number(opts.startAt))));
      }
      const cleanSub = sanitizeSubUrl(opts.subUrl || '');
      if (cleanSub) {
        url.searchParams.set('sub_file', cleanSub);
        url.searchParams.set('sub_label', 'العربية');
      }
      return url.href;
    }

    function build1337EmbedUrl(anime, epNum, opts = {}) {
      if (!anime) return '';
      const aid = Number(anime.anilistId || 0);
      if (!aid) return '';
      let url;
      try { url = new URL(`https://1337embed.wtf/embed/anime/${aid}/${epNum}`); } catch { return ''; }
      url.searchParams.set('audio', opts.dub ? 'dub' : 'sub');
      url.searchParams.set('accent', getSayroAccentHexNoHash());
      url.searchParams.set('watermark', 'SAYRO');
      url.searchParams.set('next', '0');
      if (opts.startAt && Number(opts.startAt) > 10) {
        url.searchParams.set('t', String(Math.floor(Number(opts.startAt))));
      }
      return url.href;
    }

    function buildVideasyEmbedUrl(anime, epNum, opts = {}) {
      if (!anime) return '';
      const aid = Number(anime.anilistId || 0);
      if (!aid) return '';
      let url;
      try { url = new URL(`https://player.videasy.org/anime/${aid}/${epNum}`); } catch { return ''; }
      if (opts.dub) url.searchParams.set('dub', 'true');
      url.searchParams.set('color', getSayroAccentHexNoHash());
      url.searchParams.set('episodeSelector', 'false');
      url.searchParams.set('nextEpisode', 'false');
      if (opts.startAt && Number(opts.startAt) > 10) {
        url.searchParams.set('progress', String(Math.floor(Number(opts.startAt))));
      }
      return url.href;
    }

    function buildMegaPlayEmbedUrl(anime, epNum, opts = {}) {
      if (!anime) return '';
      const aid = Number(anime.anilistId || 0);
      const malId = Number(anime.malId || 0);
      const mode = opts.dub ? 'dub' : 'sub';
      if (aid > 0) return `https://megaplay.buzz/stream/ani/${aid}/${epNum}/${mode}`;
      if (malId > 0) return `https://megaplay.buzz/stream/mal/${malId}/${epNum}/${mode}`;
      return '';
    }

    function applyAniSrcDynamicParams(rawSrc, opts = {}) {
      if (isAniSrcUrl(rawSrc)) {
        try {
          const u = new URL(rawSrc);
          u.searchParams.set('theme', getAniSrcThemeParam());
          u.searchParams.set('autonext', '0');
          if (opts.autoplay) u.searchParams.set('autoplay', '1');
          if (opts.startAt && Number(opts.startAt) > 5) {
            u.searchParams.set('startAt', String(Math.floor(Number(opts.startAt))));
          } else if (opts.clearStartAt) {
            u.searchParams.delete('startAt');
          }
          const cleanSub = sanitizeSubUrl(opts.subUrl || '');
          if (cleanSub && !u.searchParams.get('sub_url')) {
            u.searchParams.set('sub_url', cleanSub);
            u.searchParams.set('sub_label', 'العربية');
            u.searchParams.set('sub_lang', 'ar');
          }
          return u.href;
        } catch { return rawSrc; }
      }
      if (isVidoraUrl(rawSrc)) {
        try {
          const u = new URL(rawSrc);
          u.searchParams.set('fallback', 'true');
          u.searchParams.set('primaryColor', getSayroAccentHexNoHash());
          u.searchParams.set('secondaryColor', '1a1d28');
          u.searchParams.set('iconColor', 'ffffff');
          u.searchParams.set('title', 'false');
          u.searchParams.set('nextbutton', 'false');
          if (opts.autoplay) u.searchParams.set('autoplay', 'true');
          if (opts.startAt && Number(opts.startAt) > 5) {
            u.searchParams.set('startAt', String(Math.floor(Number(opts.startAt))));
          } else if (opts.clearStartAt) {
            u.searchParams.delete('startAt');
          }
          const cleanSub = sanitizeSubUrl(opts.subUrl || '');
          if (cleanSub && !u.searchParams.get('sub_file')) {
            u.searchParams.set('sub_file', cleanSub);
            u.searchParams.set('sub_label', 'العربية');
          }
          return u.href;
        } catch { return rawSrc; }
      }
      if (is1337EmbedUrl(rawSrc)) {
        try {
          const u = new URL(rawSrc);
          u.searchParams.set('accent', getSayroAccentHexNoHash());
          u.searchParams.set('watermark', 'SAYRO');
          u.searchParams.set('next', '0');
          if (opts.startAt && Number(opts.startAt) > 5) {
            u.searchParams.set('t', String(Math.floor(Number(opts.startAt))));
          } else if (opts.clearStartAt) {
            u.searchParams.delete('t');
          }
          return u.href;
        } catch { return rawSrc; }
      }
      if (isVideasyUrl(rawSrc)) {
        try {
          const u = new URL(rawSrc);
          u.searchParams.set('color', getSayroAccentHexNoHash());
          u.searchParams.set('episodeSelector', 'false');
          u.searchParams.set('nextEpisode', 'false');
          if (opts.startAt && Number(opts.startAt) > 5) {
            u.searchParams.set('progress', String(Math.floor(Number(opts.startAt))));
          } else if (opts.clearStartAt) {
            u.searchParams.delete('progress');
          }
          return u.href;
        } catch { return rawSrc; }
      }
      return rawSrc;
    }

    function attachVerifiedAutoServers(anime, ep) {
      if (!anime || !ep) return;
      const vidoraOn = !state || state.vidoraEnabled !== false;
      const anisrcOn = !state || state.anisrcEnabled !== false;
      const e1337On = !state || state.embed1337Enabled !== false;
      const videasyOn = !state || state.videasyEnabled !== false;
      const megaplayOn = !state || state.megaplayEnabled !== false;

      const subUrl = ep.subUrl || '';
      const aid = Number(anime.anilistId || 0);
      const malId = Number(anime.malId || 0);
      const key = `${aid}_${ep.number}`;
      const hasAniSrcSub = Boolean(aid && anisrcCache.subEps && anisrcCache.subEps.has(key));
      const hasAniSrcDub = Boolean(aid && anisrcCache.dubEps && anisrcCache.dubEps.has(key));

      const order = normalizeAutoServerOrder(state && state.autoServerOrder);
      const builders = {
        '1337embed': () => {
          // 1337embed (Zero Ads + SAYRO watermark + anigato-embed progress)
          if (e1337On && aid > 0 && !ep.servers.some(s => s && s.is1337Embed)) {
            const qList = [
              { label: 'SUB (1080p)', url: build1337EmbedUrl(anime, ep.number, { dub: false }) },
              { label: 'DUB (1080p)', url: build1337EmbedUrl(anime, ep.number, { dub: true }) }
            ].filter(x => x.url);
            if (qList.length) ep.servers.push({ name: '1337embed 🎬', is1337Embed: true, qualities: qList });
          }
        },
        'vidora': () => {
          // Vidora (39+ Arabic subs + custom VTT + PLAYER_EVENT)
          if (vidoraOn && malId > 0 && !ep.servers.some(s => s && s.isVidora)) {
            const qList = [
              { label: 'SUB (1080p)', url: buildVidoraEmbedUrl(anime, ep.number, { dub: false, subUrl }) },
              { label: 'DUB (1080p)', url: buildVidoraEmbedUrl(anime, ep.number, { dub: true, subUrl }) }
            ].filter(x => x.url);
            if (qList.length) ep.servers.push({ name: 'Vidora 🔥', isVidora: true, qualities: qList });
          }
        },
        'anisrc': () => {
          // AniSrc (Fast multi-sub + custom VTT + PLAYER_EVENT)
          if (anisrcOn && hasAniSrcSub && !ep.servers.some(s => s && s.isAniSrc)) {
            const qList = [{ label: 'SUB (1080p)', url: buildAniSrcEmbedUrl(anime, ep.number, { subUrl }) }];
            if (hasAniSrcDub) qList.push({ label: 'DUB (1080p)', url: buildAniSrcEmbedUrl(anime, ep.number, { dub: true, subUrl }) });
            ep.servers.push({ name: 'AniSrc ⚡', isAniSrc: true, qualities: qList });
          }
        },
        'megaplay': () => {
          // MegaPlay (HiAnime/Anikoto library + megacloud progress)
          if (megaplayOn && (aid > 0 || malId > 0) && !ep.servers.some(s => s && s.isMegaPlay)) {
            const qList = [
              { label: 'SUB (1080p)', url: buildMegaPlayEmbedUrl(anime, ep.number, { dub: false }) },
              { label: 'DUB (1080p)', url: buildMegaPlayEmbedUrl(anime, ep.number, { dub: true }) }
            ].filter(x => x.url);
            if (qList.length) ep.servers.push({ name: 'MegaPlay 🚀', isMegaPlay: true, qualities: qList });
          }
        },
        'videasy': () => {
          // Videasy (Clean multi-sub + AniList ID)
          if (videasyOn && aid > 0 && !ep.servers.some(s => s && s.isVideasy)) {
            const qList = [
              { label: 'SUB (1080p)', url: buildVideasyEmbedUrl(anime, ep.number, { dub: false }) },
              { label: 'DUB (1080p)', url: buildVideasyEmbedUrl(anime, ep.number, { dub: true }) }
            ].filter(x => x.url);
            if (qList.length) ep.servers.push({ name: 'Videasy ✨', isVideasy: true, qualities: qList });
          }
        }
      };
      order.forEach(k => { if (builders[k]) builders[k](); });
      if ((!state || state.vidlinkEnabled !== false) && malId > 0 && !ep.servers.some(s => s && s.isVidLink)) {
        const qList = [
          { label: 'SUB (1080p)', url: buildVidLinkEmbedUrl(anime, ep.number, { dub: false, subUrl }) },
          { label: 'DUB (1080p)', url: buildVidLinkEmbedUrl(anime, ep.number, { dub: true, subUrl }) }
        ].filter(x => x.url);
        if (qList.length) ep.servers.push({ name: 'VidLink 💎', isVidLink: true, qualities: qList });
      }
      if ((!state || state.vidplusEnabled !== false) && aid > 0 && !ep.servers.some(s => s && s.isVidPlus)) {
        const qList = [
          { label: 'SUB (1080p)', url: buildVidPlusEmbedUrl(anime, ep.number, { dub: false }) },
          { label: 'DUB (1080p)', url: buildVidPlusEmbedUrl(anime, ep.number, { dub: true }) }
        ].filter(x => x.url);
        if (qList.length) ep.servers.push({ name: 'VidPlus ⚡', isVidPlus: true, qualities: qList });
      }
      if ((!state || state.playapiEnabled !== false) && aid > 0 && !ep.servers.some(s => s && s.isPlayApi)) {
        const qList = [
          { label: 'SUB (1080p)', url: buildPlayApiEmbedUrl(anime, ep.number, { dub: false }) },
          { label: 'DUB (1080p)', url: buildPlayApiEmbedUrl(anime, ep.number, { dub: true }) }
        ].filter(x => x.url);
        if (qList.length) ep.servers.push({ name: 'PlayAPI 🎯', isPlayApi: true, qualities: qList });
      }
      if (state && Array.isArray(state.customAnimeServers)) {
        state.customAnimeServers.filter(cs => cs && cs.enabled !== false && cs.template).forEach(cs => {
          const uSub = resolveCustomAnimeServerUrl(cs.template, anime, ep.number, { dub: false, subUrl });
          if (uSub && !ep.servers.some(s => s && s.customId === cs.id)) {
            ep.servers.push({ name: cs.name || 'Custom', customId: cs.id, qualities: [{ label: 'SUB (1080p)', url: uSub }] });
          }
        });
      }
    }

    function getEffectiveAnimeEpisodes(anime) {
      if (!anime) return [];
      const manual = ((state.animeEpisodes && state.animeEpisodes[anime.id]) || [])
        .map(ep => Object.assign({}, ep, { servers: Array.isArray(ep.servers) ? ep.servers.slice() : [] }));
      const aid = Number(anime.anilistId || 0);

      if (hasAnyAutoAnimeServerEnabled() && aid && anisrcCache.subEps) {
        const byNum = new Map(manual.map(ep => [Number(ep.number), ep]));
        const availNums = (anisrcCache.byAnime && anisrcCache.byAnime.get(aid)) || [];

        availNums.forEach(epNum => {
          if (byNum.has(epNum)) return;
          manual.push({
            id: `anisrc_${anime.id}_${epNum}`,
            number: epNum,
            title: '',
            isAniSrcVirtual: true,
            servers: []
          });
        });
      }

      manual.forEach(ep => attachVerifiedAutoServers(anime, ep));

      return manual.filter(ep => Array.isArray(ep.servers) && ep.servers.length > 0).sort((a, b) => Number(a.number) - Number(b.number));
    }

    let lastAniSrcSaveTs = 0;
    let lastWpAniSrcPushTs = 0;
    window.addEventListener('message', (event) => {
      const fromAniSrcOrigin = event.origin === getAniSrcOrigin();
      const fromVidoraOrigin = event.origin === 'https://vidora.ac';
      const from1337Origin = event.origin === 'https://1337embed.wtf';
      const fromMegaPlayOrigin = event.origin === 'https://megaplay.buzz';
      if (!fromAniSrcOrigin && !fromVidoraOrigin && !from1337Origin && !fromMegaPlayOrigin) return;

      let payload = event.data;
      if (typeof payload === 'string') {
        try { payload = stripUnsafeKeys(JSON.parse(payload)); } catch { return; }
      }
      if (!payload || typeof payload !== 'object') return;

      const apIframeWin = document.querySelector('#ap-video-host iframe')?.contentWindow || null;
      const wpIframeWin = document.getElementById('wp-iframe-el')?.contentWindow || null;
      const fromAp = Boolean(apIframeWin && event.source === apIframeWin);
      const fromWp = Boolean(wpIframeWin && event.source === wpIframeWin);
      if (!fromAp && !fromWp) return;

      let status = '';
      let rawProg = 0;
      let rawDur = 0;

      if ((fromAniSrcOrigin || fromVidoraOrigin) && payload.type === 'PLAYER_EVENT' && payload.data && typeof payload.data === 'object') {
        const d = payload.data;
        status = String(d.player_status || d.event || '').toLowerCase();
        if (status === 'play' || status === 'timeupdate') status = 'playing';
        else if (status === 'pause') status = 'paused';
        else if (status === 'ended') status = 'completed';
        rawProg = Number(d.player_progress !== undefined ? d.player_progress : (d.currentTime || 0));
        rawDur = Number(d.player_duration !== undefined ? d.player_duration : (d.duration || 0));
      } else if (from1337Origin && payload.source === 'anigato-embed' && payload.type === 'time') {
        status = 'playing';
        rawProg = Number(payload.time || 0);
        rawDur = Number(payload.duration || 0);
        if (rawDur > 30 && rawProg >= rawDur - 2) status = 'completed';
      } else if (fromMegaPlayOrigin && (payload.channel === 'megacloud' || payload.type === 'watching-log')) {
        if (payload.event === 'complete') status = 'completed';
        else if (payload.event === 'time' || payload.type === 'watching-log') status = 'playing';
        else return;
        rawProg = Number(payload.time !== undefined ? payload.time : (payload.currentTime || 0));
        rawDur = Number(payload.duration || 0);
      } else {
        return;
      }

      const progress = (isFinite(rawProg) && rawProg >= 0 && rawProg <= 86400) ? rawProg : 0;
      const duration = (isFinite(rawDur) && rawDur >= 0 && rawDur <= 86400) ? rawDur : 0;
      const now = Date.now();

      if (fromAp && animePlayer.animeId && animePlayer.episodeId && !document.getElementById('anime-player-overlay')?.classList.contains('hidden')) {
        animePlayer.lastAniSrcTime = progress;
        const { ep } = getCurrentAnimeAndEp();
        if (ep) {
          if (status === 'paused' || status === 'seeked' || status === 'completed' || (now - lastAniSrcSaveTs) >= 5000) {
            lastAniSrcSaveTs = now;
            saveAnimeHistoryEntry(animePlayer.animeId, ep, progress, duration);
            syncUserCloudProfile();
          }
          if (status === 'completed' && (!state.userProfile || state.userProfile.playerAutoNext !== false)) {
            startNextEpisodeCountdown();
          }
        }
      }

      if (fromWp && wpActiveGroupId && wpIsIframeMode && wpIsAniSrcMode) {
        const g = state.groups && state.groups[wpActiveGroupId];
        const me = getActiveUser();
        if (g && g.watchParty && g.watchParty.active && me) {
          const canPush = (!g.watchParty.hostOnly || g.watchParty.hostUid === me.uid);
          if (canPush && (status === 'playing' || status === 'paused' || status === 'seeked') && (now - lastWpAniSrcPushTs) >= 1500) {
            lastWpAniSrcPushTs = now;
            const nextWp = Object.assign({}, g.watchParty, {
              isPlaying: status !== 'paused',
              currentTime: progress,
              countdownUntil: 0,
              updatedAt: now
            });
            pushWatchPartyState(wpActiveGroupId, nextWp);
            updateWpIframeSyncUI(nextWp);
          }
        }
      }
    });

    function normalizeDropboxVideoUrl(parsed) {
      const h = parsed.hostname.toLowerCase();
      if (!(h === 'dropbox.com' || h.endsWith('.dropbox.com') || h === 'dl.dropboxusercontent.com')) return '';
      if (!(/\.(mp4|webm|m4v|mov)(\?|#|$)/i.test(parsed.pathname) || /\/(?:scl\/fi|s)\//i.test(parsed.pathname))) return '';
      try {
        const clone = new URL(parsed.href);
        clone.searchParams.delete('dl');
        clone.searchParams.set('raw', '1');
        return clone.href;
      } catch {
        return parsed.href;
      }
    }

    function classifyVideoUrl(url) {
      const u = sanitizeURL(url);
      if (!u) return { kind: 'invalid', src: '' };
      let parsed;
      try { parsed = new URL(u); } catch { return { kind: 'invalid', src: '' }; }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return { kind: 'invalid', src: '' };

      const host = parsed.hostname.toLowerCase();
      const dbxDirect = normalizeDropboxVideoUrl(parsed);
      if (dbxDirect) return { kind: 'video', src: dbxDirect, host };

      if (/\.m3u8(\?|#|$)/i.test(u)) return { kind: 'hls', src: u, host };
      if (/\.(mp4|webm|ogg|ogv|mov|m4v)(\?|#|$)/i.test(u)) return { kind: 'video', src: u, host };
      const yt = u.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube-nocookie\.com\/embed\/)([A-Za-z0-9_-]{11})/);
      if (yt && (host === 'youtu.be' || host.endsWith('youtube.com') || host.endsWith('youtube-nocookie.com'))) {
        return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${yt[1]}?autoplay=1&rel=0` };
      }
      const gd = u.match(/(?:drive|docs)\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/);
      if (gd && (host === 'drive.google.com' || host === 'docs.google.com')) {
        return { kind: 'iframe', src: `https://drive.google.com/file/d/${gd[1]}/preview` };
      }
      const vm = u.match(/(?:player\.)?vimeo\.com\/(?:video\/)?([0-9]+)/);
      if (vm && (host === 'vimeo.com' || host === 'player.vimeo.com')) {
        return { kind: 'iframe', src: `https://player.vimeo.com/video/${vm[1]}` };
      }
      const ar = u.match(/archive\.org\/details\/([A-Za-z0-9._-]+)/);
      if (ar && host === 'archive.org') {
        return { kind: 'iframe', src: `https://archive.org/embed/${ar[1]}` };
      }
      const okm = u.match(/ok\.ru\/(?:video|videoembed)\/(\d+)/i);
      if (okm && (host === 'ok.ru' || host === 'www.ok.ru' || host === 'm.ok.ru')) {
        return { kind: 'iframe', src: `https://ok.ru/videoembed/${okm[1]}` };
      }
      const dmm = u.match(/(?:dailymotion\.com\/(?:video|embed\/video)\/|dai\.ly\/)([A-Za-z0-9]+)/i);
      if (dmm && (host === 'dailymotion.com' || host === 'www.dailymotion.com' || host === 'geo.dailymotion.com' || host === 'dai.ly')) {
        return { kind: 'iframe', src: `https://www.dailymotion.com/embed/video/${dmm[1]}` };
      }
      const meg1 = u.match(/mega\.nz\/(?:file|embed)\/([A-Za-z0-9_-]+)[#!]([A-Za-z0-9_-]+)/i);
      if (meg1 && host === 'mega.nz') {
        return { kind: 'iframe', src: `https://mega.nz/embed/${meg1[1]}#${meg1[2]}` };
      }
      const meg2 = u.match(/mega\.nz\/(?:embed)?#!([A-Za-z0-9_-]+)!([A-Za-z0-9_-]+)/i);
      if (meg2 && host === 'mega.nz') {
        return { kind: 'iframe', src: `https://mega.nz/embed/${meg2[1]}#${meg2[2]}` };
      }

      // Sandboxed mobile-friendly streaming hosts (Mp4upload, Uqload, Yourupload, Michi & mirrors)
      if (matchesBaseDomain(host, 'mp4upload.com')) {
        const m4 = parsed.pathname.match(/\/(?:embed-)?([A-Za-z0-9]{8,20})(?:\.html)?(?:\/|$)/i);
        const normSrc = m4 ? `https://www.mp4upload.com/embed-${m4[1]}.html` : `https://${host}${parsed.pathname}${parsed.search}`;
        return { kind: 'iframe', src: normSrc, strictSandbox: true, host };
      }
      if (/^(?:[a-z0-9-]+\.)?uqload\.[a-z]{2,8}$/i.test(host)) {
        const uq = parsed.pathname.match(/\/(?:embed-)?([A-Za-z0-9]{8,20})(?:\.html)?(?:\/|$)/i);
        const normSrc = uq ? `https://${host}/embed-${uq[1]}.html` : `https://${host}${parsed.pathname}${parsed.search}`;
        return { kind: 'iframe', src: normSrc, strictSandbox: true, isUqload: true, host };
      }
      if (matchesBaseDomain(host, 'yourupload.com')) {
        const yu = parsed.pathname.match(/\/(?:watch|embed)\/([A-Za-z0-9_-]+)/i);
        const normSrc = yu ? `https://www.yourupload.com/embed/${yu[1]}` : `https://${host}${parsed.pathname}${parsed.search}`;
        return { kind: 'iframe', src: normSrc, strictSandbox: true, host };
      }

      if (host === 'youtube.com' || host === 'www.youtube.com' || host === 'youtube-nocookie.com' || host === 'www.youtube-nocookie.com') {
        return { kind: 'invalid', src: '' };
      }

      // Only allow HTTPS embeds from explicitly allowlisted video platforms
      if (parsed.protocol === 'https:' && isAllowedIframeHost(host)) {
        return { kind: 'iframe', src: parsed.href, strictSandbox: isStrictSandboxedHost(host), host };
      }
      return { kind: 'blocked_iframe', src: '', host };
    }

    function killMediaContainer(containerOrId) {
      const box = (typeof containerOrId === 'string') ? document.getElementById(containerOrId) : containerOrId;
      if (!box) return;
      try {
        box.querySelectorAll('video, audio').forEach(el => {
          try {
            el.muted = true;
            el.pause();
            el.querySelectorAll('source').forEach(s => { try { s.removeAttribute('src'); s.remove(); } catch {} });
            el.removeAttribute('src');
            el.load();
          } catch {}
        });
      } catch {}
      try {
        box.querySelectorAll('iframe').forEach(fr => {
          try { fr.src = 'about:blank'; } catch {}
          try { fr.remove(); } catch {}
        });
      } catch {}
      try { box.innerHTML = ''; } catch {}
    }

    function destroyAnimeHls() {
      ++animePlayer.loadGen;
      clearTimeout(animePlayer.stallTimer);
      animePlayer.stallTimer = null;
      animePlayer.hasStartedPlaying = false;
      setAnimeLoadStatus('');
      hideAnimeStallBar();
      if (animePlayer.hls) { try { animePlayer.hls.destroy(); } catch {} animePlayer.hls = null; }
      if (animePlayer.videoEl) {
        try {
          animePlayer.videoEl.muted = true;
          animePlayer.videoEl.pause();
          animePlayer.videoEl.removeAttribute('src');
          animePlayer.videoEl.load();
        } catch {}
        animePlayer.videoEl = null;
      }
      killMediaContainer('ap-video-host');
    }

    async function openAnimePlayer(animeId, episodeId) {
      let anime = getAllManga().find(x => x.id === animeId);
      if (!anime) { showToast(t('noEpisodesYet'), 'danger'); return; }
      if (isSubscriptionPaywallActive() && !isCloudOwner()) {
        if (!requireVerifiedAccount(
          'سجّل الدخول بحساب موثّق للاستمتاع بـ 10 حلقات مجانية من أي أنمي، أو لتفعيل اشتراك سايرو+.',
          'Sign in with a verified account to enjoy 10 free trial episodes across any anime, or activate SAYRØ+.'
        )) return;
        await ensureMySubLoadedFromCloud();
      }
      const tasks = [];
      if (!loadedCloudEpisodeIds.has(animeId)) tasks.push(loadAnimeEpisodesFromCloud(animeId));
      if (hasAnyAutoAnimeServerEnabled() && !anisrcCache.subEps) tasks.push(ensureAniSrcIndexLoaded());
      if (!anime.malId && anime.anilistId && (!state || state.vidoraEnabled !== false)) tasks.push(ensureAnimeMalId(anime));
      if (tasks.length) await Promise.all(tasks);
      anime = getAllManga().find(x => x.id === animeId) || anime;
      const eps = getEffectiveAnimeEpisodes(anime);
      const ep = eps.find(e => e.id === episodeId) || eps[0];
      if (!ep) {
        showToast(t('noEpisodesYet'), 'danger');
        return;
      }
      if (isSubscriptionPaywallActive() && !isPlusSubscriber()) {
        const epKey = buildFreeEpisodeKey(animeId, ep);
        if (!hasEpisodeFreeUnlock(epKey)) {
          if (getFreeEpisodesRemaining() <= 0) {
            openSayroPlusModal('anime_limit');
            return;
          }
          const okSlot = await consumeFreeEpisodeSlot(epKey);
          if (!okSlot) {
            openSayroPlusModal('anime_limit');
            return;
          }
          const remAfter = getFreeEpisodesRemaining();
          showToast(state.lang === 'ar'
            ? (remAfter > 0 ? `🎟️ تم فتح الحلقة من رصيدك المجاني — متبقي ${remAfter} حلقات` : '🎟️ هذه آخر حلقة في تجربتك المجانية (10/10) — استمتع بها!')
            : (remAfter > 0 ? `🎟️ Free trial episode unlocked — ${remAfter} left` : '🎟️ Last free trial episode (10/10) — enjoy!'), undefined, 4200);
        }
      }
      const prevHist = (state.animeHistory || []).find(x => x.animeId === animeId && x.episodeId === ep.id);
      const resumeSec = (prevHist && prevHist.currentTime > 15 && (!prevHist.duration || prevHist.currentTime < prevHist.duration - 45))
        ? Math.floor(prevHist.currentTime)
        : 0;
      const wasPlayerClosed = document.getElementById('anime-player-overlay')?.classList.contains('hidden');
      if (wasPlayerClosed || !animePlayer.returnToDetailId) {
        animePlayer.returnToDetailId = animeId;
      }
      cancelNextEpisodeCountdown();
      detailReturnToChat = null;
      document.getElementById('detail-modal')?.classList.add('hidden');
      document.getElementById('ios-floating-dock')?.classList.add('dock-hidden');
      const overlay = document.getElementById('anime-player-overlay');
      if (overlay) {
        overlay.classList.remove('hidden');
        overlay.scrollTop = 0;
      }
      lockBodyScroll();

      animePlayer.animeId = animeId;
      animePlayer.episodeId = ep.id;
      animePlayer.serverIdx = 0;
      watchScopedCommentsCloud('episode', ep.id);
      animePlayer.qualityIdx = 0;
      animePlayer.lastAniSrcTime = resumeSec;
      animePlayer.speed = Number((state.userProfile && state.userProfile.playerDefaultSpeed) || 1);
      animePlayer.commentsOpen = false;
      document.getElementById('episode-comments-drawer')?.classList.add('hidden');
      document.getElementById('ap-settings-panel')?.classList.add('hidden');

      checkAndAwardNightOwl();
      saveAnimeHistoryEntry(animeId, ep, resumeSec, prevHist ? (prevHist.duration || 0) : 0);
      updateAnimePlayerLabels();
      loadCurrentAnimeSource(resumeSec);
      renderAnimePlayerChrome();
      renderEpisodeComments();
      requestAnimationFrame(() => {
        const ov = document.getElementById('anime-player-overlay');
        if (ov) ov.scrollTop = 0;
      });
      scheduleTourForScreen('player', 950);
    }

    function saveAnimeHistoryEntry(animeId, ep, curTime, dur) {
      const prev = (state.animeHistory || []).find(x => x.animeId === animeId && x.episodeId === ep.id);
      const entry = {
        animeId,
        episodeId: ep.id,
        episodeNumber: ep.number,
        episodeTitle: ep.title || '',
        currentTime: curTime || (prev ? prev.currentTime : 0),
        duration: dur || (prev ? prev.duration : 0),
        ts: Date.now()
      };
      state.animeHistory = [entry].concat((state.animeHistory || []).filter(x => x.animeId !== animeId)).slice(0, 25);
      dirtyMainViewRefresh = true;
      saveState();
    }

    function closeAnimePlayer(skipReturnDetail = false) {
      stopScopedCommentsWatch('episode');
      const returnId = !skipReturnDetail ? (animePlayer.returnToDetailId || animePlayer.animeId) : null;
      animePlayer.returnToDetailId = null;
      exitAnimeCinemaMode();
      cancelNextEpisodeCountdown();
      destroyAnimeHls();
      animePlayer.animeId = null;
      animePlayer.episodeId = null;
      if (document.fullscreenElement) { try { document.exitFullscreen(); } catch {} }
      document.getElementById('episode-comments-drawer')?.classList.add('hidden');
      document.getElementById('anime-player-overlay')?.classList.add('hidden');
      if (returnId && getAllManga().some(w => w.id === returnId)) {
        openDetailModal(returnId);
        return;
      }
      unlockBodyScrollIfNoneOpen();
    }

    function getCurrentAnimeAndEp() {
      const anime = getAllManga().find(x => x.id === animePlayer.animeId);
      const eps = anime ? getEffectiveAnimeEpisodes(anime) : [];
      const ep = eps.find(e => e.id === animePlayer.episodeId) || eps[0];
      return { anime, eps, ep };
    }

    function updateAnimePlayerLabels() {
      const { anime, ep } = getCurrentAnimeAndEp();
      const isRtlDir = document.documentElement.dir === 'rtl';
      const arrow = isRtlDir ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7';
      const exitBtn = document.getElementById('ap-exit-btn');
      if (exitBtn) exitBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${arrow}"/></svg><span>${t('exitChapter')}</span>`;
      const titleEl = document.getElementById('ap-anime-title');
      if (titleEl && anime) titleEl.textContent = loc(anime.title);
      const subEl = document.getElementById('ap-ep-subtitle');
      if (subEl && ep) subEl.textContent = `${t('episode')} ${ep.number}${ep.title ? ' — ' + ep.title : ''}`;
      const epComCnt = ep ? getCommentBucket('episode', ep.id).length : 0;
      const sideLbl = document.getElementById('ap-side-comments-lbl');
      if (sideLbl) sideLbl.textContent = `${t('episodeComments')} (${epComCnt})`;
    }

    function createTunedHlsInstance() {
      return new window.Hls({
        enableWorker: true,
        lowLatencyMode: false,
        startFragPrefetch: true,
        maxBufferLength: 20,
        maxMaxBufferLength: 60,
        fragLoadingTimeOut: 15000,
        manifestLoadingTimeOut: 12000,
        levelLoadingTimeOut: 12000
      });
    }

    function loadCurrentAnimeSource(resumeTime = 0, opts = {}) {
      destroyAnimeHls();
      cancelNextEpisodeCountdown();
      const gen = ++animePlayer.loadGen;
      const { anime, ep } = getCurrentAnimeAndEp();
      const host = document.getElementById('ap-video-host');
      const stage = document.getElementById('anime-stage');
      if (!host || !ep) return;
      if (stage) stage.classList.add('ap-cinema-ready');

      const servers = ep.servers || [];
      const srv = servers[animePlayer.serverIdx] || servers[0];
      const qualities = (srv && srv.qualities) ? srv.qualities.filter(q => sanitizeURL(q.url)) : [];
      const qObj = qualities[animePlayer.qualityIdx] || qualities[0];
      const rawUrl = qObj ? sanitizeURL(qObj.url) : '';
      animePlayer.currentRawUrl = rawUrl;
      animePlayer.currentResolvedUrl = rawUrl;
      animePlayer.usingArchiveEmbed = false;
      animePlayer.usingFastStream = false;
      animePlayer.fastStreamUrl = '';
      animePlayer.mirrorUrls = rawUrl ? [rawUrl] : [];
      animePlayer.mirrorIdx = 0;

      if (opts && opts.forceArchiveEmbed) {
        const embedUrl = buildArchiveEmbedUrl(rawUrl);
        if (embedUrl) {
          animePlayer.isDirect = false;
          animePlayer.usingArchiveEmbed = true;
          setAnimeLoadStatus('');
          hideAnimeStallBar();
          host.innerHTML = `<iframe src="${escapeHTML(embedUrl)}" title="${escapeHTML(anime ? loc(anime.title) : 'Archive Player')}" allowfullscreen allow="autoplay; fullscreen; encrypted-media; picture-in-picture" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-presentation allow-forms"></iframe>`;
          renderAnimePlayerChrome();
          syncAndroidLandscapeCinema();
          return;
        }
      }

      const info = classifyVideoUrl(rawUrl);

      if (info.kind === 'invalid') {
        animePlayer.isDirect = false;
        host.innerHTML = `<div class="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-2 text-zinc-400"><span class="text-3xl">⚠️</span><p class="text-xs font-bold text-white">${state.lang === 'ar' ? 'الرابط غير صالح أو السيرفر فارغ — جرّب سيرفراً آخر بالأسفل' : 'Invalid source — try another server below'}</p></div>`;
        return;
      }

      if (info.kind === 'blocked_iframe') {
        animePlayer.isDirect = false;
        const canOwnerTrust = Boolean(isCloudOwner() && info.host);
        host.innerHTML = `<div class="w-full h-full flex flex-col items-center justify-center p-6 text-center space-y-2.5 text-zinc-300"><span class="text-3xl">🛡️</span><p class="text-xs sm:text-sm font-extrabold text-amber-300">${state.lang === 'ar' ? 'تم حظر هذا الرابط المضمّن لحمايتك' : 'Blocked untrusted embed source'}</p><p class="text-[11px] text-zinc-400 max-w-md leading-relaxed">${state.lang === 'ar' ? `النطاق (${escapeHTML(info.host || 'غير معروف')}) غير مدرج ضمن نطاقات الفيديو الموثوقة في سايرو.` : `Domain (${escapeHTML(info.host || 'unknown')}) is not in SAYRØ’s trusted iframe allowlist.`}</p>${canOwnerTrust ? `<button type="button" data-host="${escapeHTML(info.host)}" onclick="ownerQuickTrustHost(this.dataset.host, true)" class="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-black text-xs font-extrabold active:scale-95">👑 + ${state.lang === 'ar' ? `اعتماد النطاق (${escapeHTML(info.host)}) داخل قفص الحماية` : `Trust (${escapeHTML(info.host)}) Sandboxed`}</button>` : ''}</div>`;
        return;
      }

      if (info.kind === 'iframe') {
        animePlayer.isDirect = false;
        const isSmart = isSmartAnimeEmbedUrl(info.src);
        const isAntiSandboxEmbed = isUnsandboxedSmartEmbed(info.src);
        const finalSrc = isSmart
          ? applyAniSrcDynamicParams(info.src, { startAt: resumeTime, subUrl: ep.subUrl || '' })
          : info.src;
        animePlayer.currentResolvedUrl = finalSrc;
        const sbAttr = info.strictSandbox
          ? 'allow-scripts allow-same-origin allow-presentation'
          : 'allow-scripts allow-same-origin allow-presentation allow-forms';
        const blockInnerCrossOriginFs = Boolean(((isIOSPhone && !is1337EmbedUrl(info.src)) || isAndroidBrowser) && isSmart);
        const fsAttrs = blockInnerCrossOriginFs
          ? 'allow="autoplay; encrypted-media"'
          : 'allowfullscreen allow="autoplay; fullscreen; encrypted-media; picture-in-picture"';
        const sbPref = (typeof window.v105ResolveServerSandbox === 'function')
          ? window.v105ResolveServerSandbox(srv, info.src)
          : { forceSandbox: null, isModern: isAntiSandboxEmbed, noSandboxDefault: false };
        const isModernEmbed = Boolean(isAntiSandboxEmbed || sbPref.isModern);
        const refAttr = isModernEmbed ? 'referrerpolicy="origin"' : 'referrerpolicy="no-referrer"';
        const adShieldOn = !state.userProfile || state.userProfile.iframeAdShield !== false;
        const applySandbox = sbPref.forceSandbox === false
          ? false
          : (sbPref.forceSandbox === true
            ? true
            : Boolean(info.strictSandbox || (!isModernEmbed && adShieldOn) || (isModernEmbed && !sbPref.noSandboxDefault && adShieldOn)));
        const sandboxPart = applySandbox ? ` sandbox="${sbAttr}"` : '';
        host.innerHTML = `<iframe src="${escapeHTML(finalSrc)}" title="${escapeHTML(anime ? loc(anime.title) : 'Episode Player')}" ${fsAttrs} ${refAttr}${sandboxPart}></iframe>`;
        if (info.isUqload) {
          showToast(state.lang === 'ar'
            ? '🛡️ سيرفر Uqload محمي: اضغط زر التشغيل 3–4 مرات لتجاوز طبقة الإعلان المحجوبة وسيعمل الفيديو بنظافة تامة'
            : '🛡️ Uqload protected: tap Play 3–4 times to bypass blocked ad overlay, then playback runs cleanly', undefined, 5500);
        } else if (blockInnerCrossOriginFs) {
          let tipShown = false;
          try { tipShown = sessionStorage.getItem('sayro_mobile_cinema_tip_v99') === '1'; } catch {}
          if (!tipShown) {
            try { sessionStorage.setItem('sayro_mobile_cinema_tip_v99', '1'); } catch {}
            showToast(state.lang === 'ar'
              ? '⛶ لملء الشاشة بالكامل بدون رسائل مزعجة ومع بقاء الترجمة العربية: اضغط زر «⛶ ملء الشاشة» في سايرو أو أدر الجوال أفقياً'
              : '⛶ For clean fullscreen with Arabic subtitles: tap SAYRØ’s "⛶ Fullscreen" button or rotate horizontally', undefined, 6200);
          }
        }
        syncMobileLandscapeCinema();
        return;
      }

      animePlayer.isDirect = true;
      const isAr = state.lang === 'ar';
      const posterUrl = !isIOSBrowser ? sanitizeURL((anime && (anime.bannerUrl || anime.coverUrl)) || '') : '';
      const posterAttr = posterUrl ? ` poster="${escapeHTML(posterUrl)}"` : '';
      // On Android: disable native Chrome fullscreen button (use our clean Cinema Fullscreen instead).
      // On iOS: use preload="metadata" so AVPlayer reads the MP4 moov header cleanly without flooding archive.org with throttled range bursts!
      const ctrlList = isAndroidBrowser ? 'nodownload nofullscreen' : 'nodownload';
      const preloadMode = isIOSBrowser ? 'metadata' : 'auto';
      const epSubUrl = sanitizeURL((ep && ep.subUrl) || '');
      const hasVttSub = Boolean(epSubUrl && /\.vtt(\?|#|$)/i.test(epSubUrl));
      const trackHtml = hasVttSub ? `<track kind="subtitles" srclang="ar" label="العربية" src="${escapeHTML(epSubUrl)}" default />` : '';
      host.innerHTML = `<video id="ap-video-el" controls playsinline webkit-playsinline preload="${preloadMode}" controlsList="${ctrlList}"${hasVttSub ? ' crossorigin="anonymous"' : ''}${posterAttr}>${trackHtml}</video>`;
      const vid = document.getElementById('ap-video-el');
      animePlayer.videoEl = vid;
      vid.playbackRate = animePlayer.speed || 1;
      setAnimeLoadStatus(isAr ? 'جاري تحميل الحلقة...' : 'Loading episode...');

      vid.addEventListener('click', () => { if (animePlayer.cinemaFull) pulseCinemaExitButton(); });
      vid.addEventListener('touchstart', () => { if (animePlayer.cinemaFull) pulseCinemaExitButton(); }, { passive: true });

      // Non-destructive Watchdog: NEVER kills an actively downloading buffer!
      const startWatchdog = (ms) => {
        clearTimeout(animePlayer.stallTimer);
        animePlayer.stallTimer = setTimeout(() => {
          if (animePlayer.loadGen !== gen || animePlayer.videoEl !== vid) return;
          if (animePlayer.hasStartedPlaying && vid.readyState >= 3) {
            setAnimeLoadStatus('');
            hideAnimeStallBar();
            return;
          }
          // Check if the browser is actively downloading data — keep downloading, just offer quick helper buttons
          setAnimeLoadStatus('');
          showAnimeStallBar(isAr
            ? (animePlayer.fastStreamUrl && !animePlayer.usingFastStream
                ? 'الملف الأصلي كبير على الآيفون — جرّب «⚡ بث سريع» ليشتغل فوراً:'
                : 'الاتصال بالخادم بطيء قليلاً — التحميل مستمر أو يمكنك التبديل لخيار أسرع:')
            : 'Server is responding slowly — still loading, or try a faster option:');
        }, ms);
      };

      const attachDirectUrl = (streamUrl, seekSec) => {
        if (animePlayer.loadGen !== gen || animePlayer.videoEl !== vid) return;
        if (animePlayer.hls) { try { animePlayer.hls.destroy(); } catch {} animePlayer.hls = null; }
        hideAnimeStallBar();

        const onMeta = () => {
          if (animePlayer.loadGen !== gen || animePlayer.videoEl !== vid) return;
          if (seekSec > 0 && isFinite(vid.duration) && seekSec < vid.duration - 2) {
            try { vid.currentTime = seekSec; } catch {}
          }
          vid.playbackRate = animePlayer.speed || 1;
        };

        const isStreamHls = /\.m3u8(\?|#|$)/i.test(streamUrl) || info.kind === 'hls';
        if (isStreamHls) {
          if (vid.canPlayType('application/vnd.apple.mpegurl')) {
            vid.src = streamUrl;
            vid.addEventListener('loadedmetadata', () => { onMeta(); vid.play().catch(() => {}); }, { once: true });
          } else if (window.Hls && window.Hls.isSupported()) {
            const hls = createTunedHlsInstance();
            animePlayer.hls = hls;
            hls.loadSource(streamUrl);
            hls.attachMedia(vid);
            hls.on(window.Hls.Events.MANIFEST_PARSED, () => {
              onMeta();
              vid.play().catch(() => {});
            });
            let hlsNetRetries = 0;
            hls.on(window.Hls.Events.ERROR, (_, errData) => {
              if (!errData || !errData.fatal || animePlayer.loadGen !== gen) return;
              if (errData.type === window.Hls.ErrorTypes.NETWORK_ERROR && hlsNetRetries < 2) {
                hlsNetRetries++;
                hls.startLoad();
              } else if (errData.type === window.Hls.ErrorTypes.MEDIA_ERROR) {
                hls.recoverMediaError();
              } else {
                setAnimeLoadStatus('');
                showAnimeStallBar(isAr ? 'توقف البث — جرّب إعادة المحاولة أو سيرفراً آخر:' : 'Stream interrupted — retry or switch server:');
              }
            });
          } else {
            vid.src = streamUrl;
            vid.addEventListener('loadedmetadata', () => { onMeta(); vid.play().catch(() => {}); }, { once: true });
          }
        } else {
          if (isIOSBrowser) {
            // iOS AVPlayer clean MP4 pipeline: use <source type="video/mp4"> + load() + play only after metadata is ready (prevents --:-- deadlock!)
            vid.innerHTML = `<source src="${escapeHTML(streamUrl)}" type="video/mp4" />`;
            vid.addEventListener('loadedmetadata', () => {
              onMeta();
              vid.play().catch(() => {});
            }, { once: true });
            vid.load();
          } else {
            vid.src = streamUrl;
            vid.addEventListener('loadedmetadata', onMeta, { once: true });
            vid.play().catch(() => {});
          }
        }
        startWatchdog(10000);
      };

      let lastSavedSec = 0;
      vid.addEventListener('loadeddata', () => {
        if (animePlayer.loadGen !== gen) return;
        setAnimeLoadStatus('');
        hideAnimeStallBar();
      });
      vid.addEventListener('canplay', () => {
        if (animePlayer.loadGen !== gen) return;
        clearTimeout(animePlayer.stallTimer);
        setAnimeLoadStatus('');
        hideAnimeStallBar();
      });
      vid.addEventListener('playing', () => {
        if (animePlayer.loadGen !== gen) return;
        animePlayer.hasStartedPlaying = true;
        clearTimeout(animePlayer.stallTimer);
        setAnimeLoadStatus('');
        hideAnimeStallBar();
      });
      vid.addEventListener('waiting', () => {
        if (animePlayer.loadGen !== gen) return;
        setAnimeLoadStatus(isAr ? 'جاري التحميل...' : 'Buffering...');
        startWatchdog(12000);
      });
      vid.addEventListener('timeupdate', () => {
        if (Math.abs((vid.currentTime || 0) - lastSavedSec) >= 6) {
          lastSavedSec = vid.currentTime || 0;
          saveAnimeHistoryEntry(animePlayer.animeId, ep, vid.currentTime, vid.duration);
        }
      });
      vid.addEventListener('ended', () => {
        if (!state.userProfile || state.userProfile.playerAutoNext !== false) {
          startNextEpisodeCountdown();
        }
      });
      vid.addEventListener('error', () => {
        if (animePlayer.loadGen !== gen || !animePlayer.videoEl) return;
        clearTimeout(animePlayer.stallTimer);
        // Only auto-switch mirror on actual error, never during active buffering!
        if (animePlayer.mirrorIdx + 1 < animePlayer.mirrorUrls.length) {
          const curSec = vid.currentTime || resumeTime || 0;
          animePlayer.mirrorIdx += 1;
          setAnimeLoadStatus(isAr ? 'جاري التبديل لخادم بديل...' : 'Trying backup mirror...');
          attachDirectUrl(animePlayer.mirrorUrls[animePlayer.mirrorIdx], curSec);
          return;
        }
        setAnimeLoadStatus('');
        showAnimeStallBar(isAr ? 'تعذر تشغيل هذا الرابط مباشرة — جرّب المشغّل البديل أو سيرفراً آخر:' : 'Direct playback failed — try alternate player or server:');
      });

      const arParts = parseArchiveDownloadParts(info.src);
      if (arParts && arParts.id) {
        const cachedMeta = archiveMirrorCache[arParts.id];
        const fastUrl = cachedMeta ? getArchiveFastDerivativeUrl(info.src, cachedMeta) : '';
        animePlayer.fastStreamUrl = fastUrl;
        const useFast = Boolean(fastUrl && (opts.forceFastStream || (isIOSBrowser && !opts.forceOriginalRaw)));
        animePlayer.usingFastStream = useFast;
        animePlayer.mirrorUrls = buildArchiveCandidateUrlsFromMeta(info.src, cachedMeta, useFast);
        animePlayer.mirrorIdx = 0;
        attachDirectUrl(animePlayer.mirrorUrls[0], resumeTime);
        if (!cachedMeta) {
          resolveArchiveMirrorMeta(arParts.id, 3000).then((meta) => {
            if (!meta || animePlayer.loadGen !== gen) return;
            const fUrl = getArchiveFastDerivativeUrl(info.src, meta);
            animePlayer.fastStreamUrl = fUrl;
            if (fUrl && !animePlayer.mirrorUrls.includes(fUrl)) animePlayer.mirrorUrls.push(fUrl);
            renderAnimePlayerChrome();
          });
        }
      } else {
        attachDirectUrl(info.src, resumeTime);
      }
      syncAndroidLandscapeCinema();
    }

    function reloadAnimeSource() {
      const resume = animePlayer.videoEl ? (animePlayer.videoEl.currentTime || 0) : (animePlayer.lastAniSrcTime || 0);
      loadCurrentAnimeSource(resume, { forceArchiveEmbed: false, forceOriginalRaw: true });
      renderAnimePlayerChrome();
    }

    function switchAnimeToFastStream() {
      if (!animePlayer.fastStreamUrl) return;
      const resume = animePlayer.videoEl ? (animePlayer.videoEl.currentTime || 0) : 0;
      loadCurrentAnimeSource(resume, { forceFastStream: true });
      renderAnimePlayerChrome();
    }

    function switchAnimeToArchiveEmbed() {
      if (!parseArchiveDownloadParts(animePlayer.currentRawUrl)) return;
      loadCurrentAnimeSource(0, { forceArchiveEmbed: true });
    }

    function tryNextAnimeServerOrQuality() {
      const { ep } = getCurrentAnimeAndEp();
      if (!ep) return;
      const servers = ep.servers || [];
      const curSrv = servers[animePlayer.serverIdx] || servers[0];
      const qualities = (curSrv && curSrv.qualities) ? curSrv.qualities.filter(q => sanitizeURL(q.url)) : [];
      if (qualities.length > 1) {
        switchAnimeQuality((animePlayer.qualityIdx + 1) % qualities.length);
      } else if (servers.length > 1) {
        switchAnimeServer((animePlayer.serverIdx + 1) % servers.length);
      } else {
        reloadAnimeSource();
      }
    }

    function openCurrentAnimeDirect() {
      let targetUrl = animePlayer.currentResolvedUrl || (animePlayer.mirrorUrls && animePlayer.mirrorUrls[animePlayer.mirrorIdx]) || animePlayer.currentRawUrl;
      if (isSmartAnimeEmbedUrl(targetUrl) && animePlayer.lastAniSrcTime > 10) {
        const { ep } = getCurrentAnimeAndEp();
        targetUrl = applyAniSrcDynamicParams(targetUrl, { startAt: animePlayer.lastAniSrcTime, subUrl: (ep && ep.subUrl) || '' });
      }
      const safe = sanitizeURL(targetUrl);
      if (safe) window.open(safe, '_blank', 'noopener,noreferrer');
    }

    function setAnimeSpeed(sp) {
      animePlayer.speed = Number(sp) || 1;
      if (animePlayer.videoEl) animePlayer.videoEl.playbackRate = animePlayer.speed;
      if (!state.userProfile) state.userProfile = structuredClone(defaultState.userProfile);
      state.userProfile.playerDefaultSpeed = animePlayer.speed;
      saveState(); syncUserCloudProfile();
      renderAnimePlayerSettingsPanel();
      renderAnimePlayerChrome();
      showToast(`${animePlayer.speed}x`);
    }

    function toggleAnimeAutoNextPref(checked) {
      if (!state.userProfile) state.userProfile = structuredClone(defaultState.userProfile);
      state.userProfile.playerAutoNext = Boolean(checked);
      saveState(); syncUserCloudProfile();
    }

    function toggleAnimeViewerGuide() {
      state.apGuideCollapsed = !state.apGuideCollapsed;
      saveState();
      renderAnimePlayerChrome();
    }

    function togglePlayerAdShield() {
      if (!state.userProfile) state.userProfile = structuredClone(defaultState.userProfile);
      const next = state.userProfile.iframeAdShield === false;
      state.userProfile.iframeAdShield = next;
      saveState();
      syncUserCloudProfile();
      const isAr = state.lang === 'ar';
      showToast(next
        ? (isAr ? '🛡️ تم تفعيل حظر الإعلانات (Sandbox) — يمنع النوافذ الإعلانية. إذا ظهرت شاشة سوداء أطفئه بضغطة واحدة.' : '🛡️ Ad Shield (Sandbox) ON — blocks popups/redirects. Turn off anytime if a server needs it.')
        : (isAr ? '🔓 تم إيقاف Sandbox — إذا ظهرت صفحات إعلانية فعّله مجدداً بضغطة واحدة.' : '🔓 Sandbox OFF — turn Ad Shield back on anytime to block popups.'), undefined, 5500);

      if (animePlayer.animeId && !document.getElementById('anime-player-overlay')?.classList.contains('hidden')) {
        loadCurrentAnimeSource(Math.floor(animePlayer.lastAniSrcTime || 0));
        renderAnimePlayerChrome();
      }
      if (wpActiveGroupId && state.groups && state.groups[wpActiveGroupId]?.watchParty?.active) {
        const g = state.groups[wpActiveGroupId];
        mountWatchPartyVideo(wpActiveGroupId, g.watchParty);
        const wpBtn = document.getElementById('wp-adshield-btn');
        if (wpBtn) {
          wpBtn.className = `px-2 py-1 rounded-lg border font-bold active:scale-95 ${next ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200' : 'bg-white/10 border-white/10 text-zinc-400'}`;
          wpBtn.textContent = next ? '🛡️' : '🔓';
        }
      }
    }

    function toggleAnimePlayerSettings(e) {
      if (e) e.stopPropagation();
      const panel = document.getElementById('ap-settings-panel');
      if (!panel) return;
      panel.classList.toggle('hidden');
      if (!panel.classList.contains('hidden')) renderAnimePlayerSettingsPanel();
    }

    function renderAnimePlayerSettingsPanel() {
      const panel = document.getElementById('ap-settings-panel');
      if (!panel) return;
      const autoNext = !state.userProfile || state.userProfile.playerAutoNext !== false;
      panel.innerHTML = `
        <div class="flex items-center justify-between">
          <h4 class="font-extrabold text-white">⚙️ ${state.lang === 'ar' ? 'إعدادات المشغل' : 'Player Settings'}</h4>
          <button type="button" onclick="toggleAnimePlayerSettings()" class="text-zinc-400 hover:text-white text-xs px-1.5">✕</button>
        </div>
        <div class="space-y-2">
          <span class="text-[11px] text-zinc-400 font-bold block">${state.lang === 'ar' ? 'سرعة التشغيل' : 'Playback Speed'}</span>
          <div class="flex flex-wrap gap-1.5">
            ${[0.5, 0.75, 1, 1.25, 1.5, 2].map(sp => `<button type="button" onclick="setAnimeSpeed(${sp})" class="px-3 py-1.5 rounded-xl font-bold font-latin border transition active:scale-95 ${animePlayer.speed === sp ? 'accent-bg border-transparent text-white shadow' : 'bg-[#0a0b0f] border-white/10 text-zinc-300'}">${sp}x</button>`).join('')}
          </div>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-white/[0.08]">
          <label class="inline-flex items-center gap-2 cursor-pointer text-zinc-200 font-bold">
            <input type="checkbox" ${autoNext ? 'checked' : ''} onchange="toggleAnimeAutoNextPref(this.checked)" class="accent-rose-600" />
            <span>${state.lang === 'ar' ? 'تشغيل الحلقة التالية تلقائياً بعد النهاية' : 'Auto-play next episode'}</span>
          </label>
        </div>
        <div class="pt-2.5 border-t border-white/[0.08] space-y-2">
          <div class="flex items-center justify-between">
            <span class="text-[11px] text-zinc-400 font-bold">🌙 ${state.lang === 'ar' ? 'مؤقّت النوم (إيقاف تلقائي)' : 'Sleep Timer'}</span>
            <span class="text-[11px] accent-text font-extrabold font-latin">${getSleepTimerStatusLabel(state.lang === 'ar')}</span>
          </div>
          <div class="flex flex-wrap gap-1.5">
            ${[0, 15, 30, 45, 60].map(m => `<button type="button" onclick="setSleepTimer(${m})" class="px-2.5 py-1 rounded-lg border font-bold font-latin active:scale-95 ${m === 0 && sleepTimerEndsAt <= Date.now() ? 'accent-bg border-transparent text-white' : 'bg-[#0a0b0f] border-white/10 text-zinc-300 hover:text-white'}">${m === 0 ? (state.lang === 'ar' ? 'إيقاف' : 'Off') : (m + 'm')}</button>`).join('')}
          </div>
        </div>`;
    }

    function switchAnimeServer(sIdx) {
      const resume = animePlayer.videoEl ? (animePlayer.videoEl.currentTime || 0) : (animePlayer.lastAniSrcTime || 0);
      animePlayer.serverIdx = sIdx;
      animePlayer.qualityIdx = 0;
      loadCurrentAnimeSource(resume);
      renderAnimePlayerChrome();
    }

    function switchAnimeQuality(qIdx) {
      const resume = animePlayer.videoEl ? (animePlayer.videoEl.currentTime || 0) : (animePlayer.lastAniSrcTime || 0);
      animePlayer.qualityIdx = qIdx;
      loadCurrentAnimeSource(resume);
      renderAnimePlayerChrome();
    }

    function startNextEpisodeCountdown() {
      const { eps } = getCurrentAnimeAndEp();
      const i = eps.findIndex(e => e.id === animePlayer.episodeId);
      if (i < 0 || i >= eps.length - 1) return;
      const nextEp = eps[i + 1];
      cancelNextEpisodeCountdown();
      animePlayer.nextCdSec = 5;
      const box = document.getElementById('ap-next-countdown');
      const sub = document.getElementById('ap-next-cd-sub');
      const ttl = document.getElementById('ap-next-cd-title');
      const num = document.getElementById('ap-next-cd-num');
      const playBtn = document.getElementById('ap-next-cd-play');
      const cancelBtn = document.getElementById('ap-next-cd-cancel');
      if (sub) sub.textContent = state.lang === 'ar' ? 'الحلقة التالية تبدأ خلال...' : 'Next episode starting in...';
      if (ttl) ttl.textContent = `${t('episode')} ${nextEp.number}${nextEp.title ? ' — ' + nextEp.title : ''}`;
      if (num) num.textContent = '5';
      if (playBtn) playBtn.textContent = state.lang === 'ar' ? '▶ تشغيل الآن' : '▶ Play Now';
      if (cancelBtn) cancelBtn.textContent = state.lang === 'ar' ? 'إلغاء' : 'Cancel';
      box?.classList.remove('hidden');

      animePlayer.nextCdTimer = setInterval(() => {
        animePlayer.nextCdSec -= 1;
        if (num) num.textContent = String(Math.max(0, animePlayer.nextCdSec));
        if (animePlayer.nextCdSec <= 0) {
          cancelNextEpisodeCountdown();
          openAnimePlayer(animePlayer.animeId, nextEp.id);
        }
      }, 1000);
    }

    function cancelNextEpisodeCountdown(e) {
      if (e) e.stopPropagation();
      clearInterval(animePlayer.nextCdTimer);
      animePlayer.nextCdTimer = null;
      document.getElementById('ap-next-countdown')?.classList.add('hidden');
    }

    function playNextEpisodeNow(e) {
      if (e) e.stopPropagation();
      cancelNextEpisodeCountdown();
      nextAnimeEpisode();
    }

    function prevAnimeEpisode() {
      const { eps } = getCurrentAnimeAndEp();
      const i = eps.findIndex(e => e.id === animePlayer.episodeId);
      if (i > 0) openAnimePlayer(animePlayer.animeId, eps[i - 1].id);
    }

    function nextAnimeEpisode() {
      const { eps } = getCurrentAnimeAndEp();
      const i = eps.findIndex(e => e.id === animePlayer.episodeId);
      if (i >= 0 && i < eps.length - 1) openAnimePlayer(animePlayer.animeId, eps[i + 1].id);
    }


    let apEpisodesSortDesc = false;
    let apEpisodesSearch = '';

    function toggleApEpisodesSort() {
      apEpisodesSortDesc = !apEpisodesSortDesc;
      const { anime, eps, ep } = getCurrentAnimeAndEp();
      if (anime && ep) renderAnimePlayerChrome();
    }

    function onApEpisodesSearch(val) {
      apEpisodesSearch = val || '';
      const { anime, eps, ep } = getCurrentAnimeAndEp();
      if (anime && ep) renderApEpisodesListItems(anime, eps, ep, false);
    }

    function renderApEpisodesListItems(anime, eps, ep, scrollToActive = false) {
      const box = document.getElementById('ap-eps-list-scroll');
      if (!box) return;
      const isAr = state.lang === 'ar';
      let items = (eps || []).slice();
      if (apEpisodesSortDesc) items.reverse();
      const q = normalizeArabic((apEpisodesSearch || '').trim());
      if (q) items = items.filter(e => normalizeArabic(`${e.number} ${e.title || ''}`).includes(q));
      if (!items.length) {
        box.innerHTML = `<p class="py-6 text-center text-xs text-zinc-500">${t('noResults')}</p>`;
        return;
      }
      box.innerHTML = items.map(e => {
        const isCur = e.id === ep.id;
        return `
          <button type="button" data-ep-id="${escapeHTML(e.id)}" data-a="${escapeHTML(anime.id)}" data-b="${escapeHTML(e.id)}" onclick="openAnimePlayer(this.dataset.a, this.dataset.b)" class="w-full p-2 rounded-2xl border text-start flex items-center gap-2.5 transition active:scale-[0.985] ${isCur ? 'bg-white/[0.08] accent-border text-white' : 'bg-[#0a0b0f] border-white/[0.06] text-zinc-300 hover:bg-[#161925]'}">
            <span class="min-w-[36px] h-8 px-1.5 rounded-xl flex items-center justify-center text-[11px] font-black font-latin shrink-0 ${isCur ? 'accent-bg text-white shadow' : 'bg-white/[0.06] text-zinc-200'}">${escapeHTML(e.number)}</span>
            <span class="text-xs font-bold truncate flex-1">${e.title ? escapeHTML(e.title) : `${t('episode')} ${escapeHTML(e.number)}`}</span>
            <span class="text-[10px] font-latin text-zinc-400 shrink-0">${isCur ? (isAr ? '▶ الآن' : '▶ Now') : `${(e.servers || []).length} srv`}</span>
          </button>`;
      }).join('');
      if (scrollToActive) {
        setTimeout(() => {
          const activeBtn = box.querySelector(`[data-ep-id="${CSS.escape(String(ep.id || ''))}"]`);
          if (activeBtn) {
            const topPos = Math.max(0, activeBtn.offsetTop - box.offsetTop - Math.floor(box.clientHeight / 2) + Math.floor(activeBtn.offsetHeight / 2));
            box.scrollTop = topPos;
          }
        }, 30);
      }
    }

    function renderAnimePlayerChrome() {
      const { anime, eps, ep } = getCurrentAnimeAndEp();
      if (!anime || !ep) return;
      const servers = ep.servers || [];
      const curSrv = servers[animePlayer.serverIdx] || servers[0];
      const qualities = (curSrv && curSrv.qualities) ? curSrv.qualities.filter(q => sanitizeURL(q.url)) : [];
      const epIdx = eps.findIndex(e => e.id === ep.id);

      const srvBar = document.getElementById('ap-servers-bar');
      if (srvBar) {
        srvBar.innerHTML = `
          <div class="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/[0.08]">
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" onclick="prevAnimeEpisode()" ${epIdx <= 0 ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl bg-[#181b25] hover:bg-white/15 text-xs font-bold text-white disabled:opacity-35">${t('prevCh')}</button>
              <button type="button" onclick="nextAnimeEpisode()" ${epIdx < 0 || epIdx >= eps.length - 1 ? 'disabled' : ''} class="px-3.5 py-2 rounded-xl accent-bg text-xs font-bold text-white disabled:opacity-35">${t('nextCh')}</button>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              ${isSubscriptionPaywallActive() ? (isPlusSubscriber()
                ? `<button type="button" onclick="openSayroPlusModal()" class="px-2.5 py-1 rounded-lg bg-gradient-to-r from-amber-500/25 to-rose-500/20 border border-amber-400/45 text-amber-200 text-[11px] font-black active:scale-95">💎 SAYRØ+</button>`
                : `<button type="button" onclick="openSayroPlusModal()" class="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-[11px] font-extrabold active:scale-95">🎟️ ${state.lang === 'ar' ? `مجاني: ${getFreeEpisodesRemaining()}/${typeof getDynamicFreeEpisodesLimit === "function" ? getDynamicFreeEpisodesLimit() : FREE_EPISODES_LIMIT}` : `Free: ${getFreeEpisodesRemaining()}/${typeof getDynamicFreeEpisodesLimit === "function" ? getDynamicFreeEpisodesLimit() : FREE_EPISODES_LIMIT}`}</button>`) : ''}
              <button type="button" onclick="enterAnimeCinemaMode(true)" class="px-2.5 py-1 rounded-lg accent-soft-bg hover:bg-white/15 border accent-border/40 text-white text-[11px] font-extrabold active:scale-95">⛶ ${state.lang === 'ar' ? 'ملء الشاشة' : 'Fullscreen'}</button>
              <button type="button" onclick="openTheoryComposeFromPlayer()" class="px-2.5 py-1 rounded-lg bg-violet-500/15 hover:bg-violet-500/25 border border-violet-400/35 text-violet-200 text-[11px] font-extrabold active:scale-95">📌 ${state.lang === 'ar' ? 'نظرية / لحظة' : 'Moment'}</button>
              <button type="button" onclick="openReportIssueFromPlayer()" class="px-2.5 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-[11px] font-extrabold active:scale-95">🚩 ${state.lang === 'ar' ? 'إبلاغ' : 'Report'}</button>
              ${!animePlayer.isDirect ? `<button type="button" onclick="togglePlayerAdShield()" class="px-2.5 py-1 rounded-lg ${(!state.userProfile || state.userProfile.iframeAdShield !== false) ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-200' : 'bg-white/[0.06] border-white/15 text-zinc-400'} border text-[11px] font-extrabold active:scale-95">${(!state.userProfile || state.userProfile.iframeAdShield !== false) ? (state.lang === 'ar' ? '🛡️ مانع الإعلانات: مفعّل' : '🛡️ Ad Shield: ON') : (state.lang === 'ar' ? '🔓 مانع الإعلانات: مطفأ' : '🔓 Ad Shield: OFF')}</button>` : ''}
              <button type="button" onclick="toggleAnimeViewerGuide()" class="px-2.5 py-1 rounded-lg ${state.apGuideCollapsed ? 'bg-sky-500/15 border-sky-400/35 text-sky-200' : 'bg-sky-500 text-black border-transparent'} border text-[11px] font-extrabold active:scale-95">💡 ${state.lang === 'ar' ? 'دليل الترجمة' : 'Sub Guide'}</button>
              ${(ownerUnlocked || isCloudOwner()) ? `<button type="button" data-arg="${escapeHTML(anime.id)}" onclick="ownerCycleArabicSubFlag(this.dataset.arg)" class="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-[11px] font-extrabold active:scale-95">👑 ${getAnimeArabicSubState(anime) === 'verified' ? (state.lang === 'ar' ? '🇸🇦 عربي ✓' : '🇸🇦 AR ✓') : (getAnimeArabicSubState(anime) === 'none' ? '🌐 EN' : (state.lang === 'ar' ? '+ وسم عربي' : '+ AR Tag'))}</button>` : ''}
              <button type="button" onclick="reloadAnimeSource()" class="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/15 border border-white/10 text-[11px] font-bold text-zinc-200 active:scale-95">🔄 ${state.lang === 'ar' ? 'تحديث' : 'Reload'}</button>
              ${animePlayer.fastStreamUrl ? `<button type="button" onclick="${animePlayer.usingFastStream ? 'reloadAnimeSource()' : 'switchAnimeToFastStream()'}" class="px-2.5 py-1 rounded-lg ${animePlayer.usingFastStream ? 'bg-emerald-500 text-black border-transparent' : 'bg-emerald-500/15 hover:bg-emerald-500/25 border-emerald-500/35 text-emerald-300'} border text-[11px] font-extrabold active:scale-95">⚡ ${animePlayer.usingFastStream ? (state.lang === 'ar' ? 'الجودة الأصلية' : 'Original Raw') : (state.lang === 'ar' ? 'بث سريع' : 'Fast Stream')}</button>` : ''}
              ${parseArchiveDownloadParts(animePlayer.currentRawUrl) ? `<button type="button" onclick="${animePlayer.usingArchiveEmbed ? 'reloadAnimeSource()' : 'switchAnimeToArchiveEmbed()'}" class="px-2.5 py-1 rounded-lg ${animePlayer.usingArchiveEmbed ? 'accent-bg text-white border-transparent' : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/35 text-amber-200'} border text-[11px] font-extrabold active:scale-95">📺 ${animePlayer.usingArchiveEmbed ? (state.lang === 'ar' ? 'المشغّل المباشر' : 'Direct Player') : (state.lang === 'ar' ? 'مشغّل Archive' : 'Archive Player')}</button>` : ''}
              ${isIOSBrowser && animePlayer.currentRawUrl ? `<button type="button" onclick="openCurrentAnimeDirect()" class="px-2.5 py-1 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/35 text-sky-200 text-[11px] font-extrabold active:scale-95">↗ ${state.lang === 'ar' ? 'فتح بسفاري' : 'Open Safari'}</button>` : ''}
              ${ep.subUrl ? `<span class="px-2 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-extrabold text-emerald-300">💬 ${state.lang === 'ar' ? 'ترجمة AR' : 'AR SUB'}</span>` : ''}
              <span class="px-2.5 py-1 rounded-lg bg-white/[0.06] border border-white/10 text-[11px] font-bold text-zinc-300 font-latin">${escapeHTML((qualities[animePlayer.qualityIdx] || qualities[0])?.label || 'HD')} • ${animePlayer.speed || 1}x</span>
            </div>
          </div>
          ${!state.apGuideCollapsed ? `
            <div class="rounded-xl bg-gradient-to-br from-sky-500/[0.09] via-[#0e111a] to-violet-500/[0.08] border border-sky-400/25 p-3 space-y-2 text-[11px] leading-relaxed animate-modal-in">
              <div class="flex items-center justify-between gap-2">
                <span class="font-extrabold text-sky-200 flex items-center gap-1.5"><span>💡</span><span>${state.lang === 'ar' ? 'دليل الترجمة والمشاهدة بملء الشاشة' : 'Subtitles & Fullscreen Guide'}</span></span>
                <button type="button" onclick="toggleAnimeViewerGuide()" class="px-2 py-0.5 rounded-lg bg-white/[0.07] hover:bg-white/15 text-[10px] font-bold text-zinc-300">${state.lang === 'ar' ? 'إخفاء ✕' : 'Hide ✕'}</button>
              </div>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-zinc-200/95">
                <div class="p-2 rounded-lg bg-black/30 border border-white/[0.06]">
                  <b class="text-emerald-300 block mb-0.5">💬 ${state.lang === 'ar' ? 'تفعيل الترجمة العربية (CC):' : 'Arabic Subtitles (CC):'}</b>
                  ${state.lang === 'ar' ? 'اضغط أيقونة الترجمة داخل المشغّل واختر <b>Arabic / العربية</b> إن توفّرت، أو ارفع ملف ترجمة من جهازك عبر <b>Load subtitle file</b>.' : 'Tap the CC icon inside the player and select <b>Arabic</b>, or load your own .srt/.vtt via <b>Load subtitle file</b>.'}
                </div>
                <div class="p-2 rounded-lg bg-black/30 border border-white/[0.06]">
                  <b class="text-violet-300 block mb-0.5">🎨 ${state.lang === 'ar' ? 'تعديل المظهر والخلفية (Style):' : 'Customize Look (Style):'}</b>
                  ${state.lang === 'ar' ? 'من داخل قائمة الترجمة انتقل إلى تبويب <b>Style</b> لتكبير الخط وتغيير لونه أو شفافية الخلفية السوداء بما يريح عينك.' : 'Inside the Subtitles menu, switch to the <b>Style</b> tab to adjust font size, color, and background opacity.'}
                </div>
                <div class="p-2 rounded-lg bg-black/30 border border-white/[0.06]">
                  <b class="text-amber-300 block mb-0.5">⛶ ${state.lang === 'ar' ? 'ملء الشاشة بالكامل بدون مشاكل:' : 'Clean Edge-to-Edge Fullscreen:'}</b>
                  ${state.lang === 'ar' ? 'اضغط زر <b>«⛶ ملء الشاشة»</b> أعلاه (أو أدر الجوال أفقياً) للاستمتاع بملء الشاشة مع بقاء الترجمة العربية وإخفاء شريط الإشعارات بدون أي رسائل عالقة.' : 'Tap SAYRØ’s <b>"⛶ Fullscreen"</b> button above (or rotate horizontally) for true fullscreen with Arabic subtitles and no stuck browser banners.'}
                </div>
                <div class="p-2 rounded-lg bg-black/30 border border-white/[0.06]">
                  <b class="text-sky-300 block mb-0.5">⚙️ ${state.lang === 'ar' ? 'الدبلجة والجودة والسرعة:' : 'SUB/DUB, Quality & Speed:'}</b>
                  ${state.lang === 'ar' ? 'بدّل بين <b>SUB</b> و<b>DUB</b> من أزرار الجودة بالأسفل، واضبط الدقة وسرعة التشغيل من أيقونة الترس داخل المشغّل.' : 'Switch between <b>SUB</b> and <b>DUB</b> below, and adjust resolution or playback speed from the gear icon inside the player.'}
                </div>
              </div>
            </div>` : ''}
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div class="space-y-1.5">
              <span class="text-[11px] text-zinc-400 font-bold block">🖥️ ${t('serversLbl')}</span>
              <div class="flex flex-wrap gap-1.5">
                ${servers.map((s, i) => `<button type="button" onclick="switchAnimeServer(${i})" class="px-3 py-1.5 rounded-xl font-bold border transition active:scale-95 ${i === animePlayer.serverIdx ? 'accent-bg border-transparent text-white shadow' : 'bg-[#0a0b0f] border-white/10 text-zinc-300 hover:text-white'}">${escapeHTML(s.name || (`Server ${i+1}`))}</button>`).join('')}
              </div>
            </div>
            <div class="space-y-1.5">
              <span class="text-[11px] text-zinc-400 font-bold block">🎞️ ${t('qualitiesLbl')}</span>
              <div class="flex flex-wrap gap-1.5">
                ${qualities.map((q, i) => `<button type="button" onclick="switchAnimeQuality(${i})" class="px-3 py-1.5 rounded-xl font-bold font-latin border transition active:scale-95 ${i === animePlayer.qualityIdx ? 'bg-amber-500 border-transparent text-black shadow' : 'bg-[#0a0b0f] border-white/10 text-zinc-300 hover:text-white'}">${escapeHTML(q.label || 'HD')}</button>`).join('')}
              </div>
            </div>
          </div>`;
      }

      const seasonEl = document.getElementById('ap-seasons-nav');
      if (seasonEl) seasonEl.innerHTML = renderSeasonNavCards(anime) + renderAnimeMangaBridgeHTML(anime, true);

      const epPanel = document.getElementById('ap-episodes-panel');
      if (epPanel) {
        const isAr = state.lang === 'ar';
        epPanel.innerHTML = `
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <h4 class="text-xs sm:text-sm font-extrabold text-white truncate">🎬 ${t('episodes')} <span class="text-zinc-400 font-latin">(${eps.length})</span></h4>
              ${anime.seasonLabel ? `<span class="text-[10px] px-2 py-0.5 rounded-full bg-white/[0.08] text-zinc-300 font-bold shrink-0">${escapeHTML(loc(anime.seasonLabel))}</span>` : ''}
            </div>
            ${eps.length > 1 ? `<button type="button" onclick="toggleApEpisodesSort()" class="px-2.5 py-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10.5px] font-bold text-zinc-200 shrink-0 active:scale-95">${apEpisodesSortDesc ? (isAr ? '↓ الأحدث' : '↓ Newest') : (isAr ? '↑ البداية' : '↑ First')}</button>` : ''}
          </div>
          ${eps.length > 10 ? `<input id="ap-eps-search" type="text" value="${escapeHTML(apEpisodesSearch)}" oninput="onApEpisodesSearch(this.value)" placeholder="${escapeHTML(isAr ? 'ابحث برقم أو اسم الحلقة...' : 'Search episode...')}" class="w-full bg-[#0a0b0f] border border-white/10 focus:border-white/25 rounded-xl px-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:outline-none" />` : ''}
          <div id="ap-eps-list-scroll" class="space-y-1.5 max-h-[360px] overflow-y-auto pe-1"></div>`;
        renderApEpisodesListItems(anime, eps, ep, true);
      }

      const simPanel = document.getElementById('ap-similar-panel');
      if (simPanel) {
        const sim = getSimilarWorks(anime, 6);
        simPanel.innerHTML = `
          <h4 class="text-xs sm:text-sm font-extrabold text-white">${t('similarAnime')}</h4>
          <div class="grid grid-cols-2 gap-2.5">
            ${sim.map(s => `
              <div data-arg="${escapeHTML(s.id)}" onclick="closeAnimePlayer(true);openDetailModal(this.dataset.arg)" class="cursor-pointer group space-y-1">
                <div class="aspect-[5/7] rounded-xl overflow-hidden border border-white/10">${renderCoverMedia(s)}</div>
                <p class="text-[11px] font-bold text-zinc-200 truncate group-hover:text-white">${escapeHTML(loc(s.title))}</p>
              </div>`).join('')}
          </div>`;
      }
    }

    function toggleEpisodeCommentsDrawer() {
      animePlayer.commentsOpen = !animePlayer.commentsOpen;
      document.getElementById('episode-comments-drawer')?.classList.toggle('hidden', !animePlayer.commentsOpen);
      if (animePlayer.commentsOpen) renderEpisodeComments();
    }

    function postEpisodeComment(inputId, spoilerId) {
      postScopedComment('episode', animePlayer.episodeId, inputId, spoilerId);
    }

    function renderEpisodeComments() {
      const epId = animePlayer.episodeId;
      if (!epId) return;
      const { anime, ep } = getCurrentAnimeAndEp();
      const list = getCommentBucket('episode', epId);
      const isRtlDir = document.documentElement.dir === 'rtl';
      const arrow = isRtlDir ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7';
      const backBtn = document.getElementById('ep-comments-back-btn');
      if (backBtn) backBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${arrow}"/></svg><span>${t('back')}</span>`;
      const tEl = document.getElementById('ep-comments-drawer-title');
      if (tEl) tEl.textContent = `${t('episodeComments')} — ${t('episode')} ${ep ? ep.number : ''}`;
      const subEl = document.getElementById('ep-comments-drawer-sub');
      if (subEl) subEl.textContent = anime ? loc(anime.title) : '';
      const cntEl = document.getElementById('ep-comments-drawer-count');
      if (cntEl) cntEl.textContent = String(list.length);
      const fullThread = renderCommentThreadHTML('episode', epId, false);

      const drBody = document.getElementById('ep-comments-drawer-body');
      if (drBody) {
        drBody.innerHTML = `
          <div class="surface-panel rounded-2xl p-4 space-y-3">
            <textarea id="ep-drawer-inp" rows="3" placeholder="${escapeHTML(t('writeCommentPh'))}" class="w-full bg-[#0a0b0f] border border-white/15 focus:border-white/30 rounded-xl p-3 text-xs sm:text-sm text-white focus:outline-none"></textarea>
            <div class="flex flex-wrap items-center justify-between gap-2">
              <label class="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer"><input id="ep-drawer-sp" type="checkbox" class="accent-rose-600" /><span>${t('spoilerLbl')}</span></label>
              <button type="button" onclick="postEpisodeComment('ep-drawer-inp','ep-drawer-sp')" class="px-5 py-2 rounded-xl accent-bg text-white text-xs sm:text-sm font-bold active:scale-95">${t('postComment')}</button>
            </div>
          </div>
          <div class="space-y-3">${fullThread}</div>`;
      }

      const endEl = document.getElementById('ap-end-comments');
      if (endEl) {
        endEl.innerHTML = `
          <div class="surface-panel rounded-2xl p-5 space-y-4">
            <h3 class="text-sm font-extrabold text-white">${t('episodeComments')} — ${t('episode')} ${ep ? escapeHTML(ep.number) : ''} (${list.length})</h3>
            <div class="space-y-2">
              <textarea id="ep-end-inp" rows="2" placeholder="${escapeHTML(t('writeCommentPh'))}" class="w-full bg-[#0a0b0f] border border-white/10 rounded-xl p-3 text-xs text-white"></textarea>
              <div class="flex items-center justify-between"><label class="flex items-center gap-1.5 text-xs text-zinc-400"><input id="ep-end-sp" type="checkbox" class="accent-rose-600" />${t('spoilerLbl')}</label><button type="button" onclick="postEpisodeComment('ep-end-inp','ep-end-sp')" class="px-4 py-2 rounded-xl accent-bg text-white text-xs font-bold">${t('postComment')}</button></div>
            </div>
            <div class="space-y-3">${fullThread}</div>
          </div>`;
      }
    }

    // -----------------------------------------------------------------------
    // 17. FULL NO-CODE OWNER CMS (Works, Status, Hide/Delete, Shelves, Hero, Recs, Chapters, Gemini API)
    // -----------------------------------------------------------------------


/* === SAYRØ v106.2 MEDIA ENGINE === */
(() => {
  'use strict';

  const V1062_ALL_KEYS = ['1337embed', 'playapi', 'vidnest', 'vidora', 'anisrc', 'megaplay', 'videasy', 'vidlink', 'vidplus'];
  const V1062_DEFAULTS = {
    '1337embed': '1337embed.wtf',
    'playapi':   'anime.playapi.cyou',
    'vidnest':   'vidnest.fun',
    'vidora':    'vidora.ac',
    'anisrc':    'anisrc.ru',
    'megaplay':  'megaplay.buzz',
    'videasy':   'player.videasy.org',
    'vidlink':   'vidlink.pro',
    'vidplus':   'player.vidplus.to'
  };

  const origAllowedHost = typeof window.isAllowedIframeHost === 'function' ? window.isAllowedIframeHost : (() => false);
  const origLoadAnimeSource = typeof window.loadCurrentAnimeSource === 'function' ? window.loadCurrentAnimeSource : null;

  function getSt() {
    if (typeof window.state !== 'undefined' && window.state) return window.state;
    if (typeof state !== 'undefined' && state) return state;
    return {};
  }

  function cleanDom(raw, fallback) {
    const s = String(raw || '').trim().replace(/^https?:\/\//i, '').replace(/\/.*$/, '').replace(/\s+/g, '');
    return s || String(fallback || '');
  }

  function getSrvDom(key, fallback) {
    const st = getSt();
    const ov = st && st.serverDomainOverrides && st.serverDomainOverrides[key];
    if (ov) return cleanDom(ov, fallback || V1062_DEFAULTS[key] || '');
    if (key === 'anisrc' && st && st.anisrcBase) {
      const cleaned = cleanDom(st.anisrcBase, 'anisrc.ru');
      return /anisrc\.org/i.test(cleaned) ? 'anisrc.ru' : cleaned;
    }
    return cleanDom(fallback || V1062_DEFAULTS[key] || '', '');
  }
  window.getV100ServerDomain = getSrvDom;

  function getAccent() {
    return typeof window.getSayroAccentHexNoHash === 'function' ? window.getSayroAccentHexNoHash() : 'E11D48';
  }

  function getTheme() {
    return typeof window.getAniSrcThemeParam === 'function' ? window.getAniSrcThemeParam() : 'crimson';
  }

  function getExtraHosts() {
    const hosts = new Set([
      '1337embed.wtf', 'anime.playapi.cyou', 'playapi.cyou', 'vidnest.fun',
      'vidora.ac', 'anisrc.ru', 'megaplay.buzz', 'player.videasy.org',
      'videasy.org', 'vidlink.pro', 'player.vidplus.to', 'vidplus.to'
    ]);
    const st = getSt();
    if (st && st.serverDomainOverrides && typeof st.serverDomainOverrides === 'object') {
      Object.values(st.serverDomainOverrides).forEach(v => {
        const d = cleanDom(v, '').toLowerCase();
        if (d) hosts.add(d);
      });
    }
    if (st && Array.isArray(st.customAnimeServers)) {
      st.customAnimeServers.forEach(cs => {
        if (!cs || !cs.template) return;
        try {
          const h = new URL(String(cs.template).replace(/\{[^}]+\}/g, '1')).hostname.toLowerCase();
          if (h) hosts.add(h);
        } catch {}
      });
    }
    return Array.from(hosts);
  }

  function isAllowedIframeHost(host) {
    const h = String(host || '').toLowerCase().replace(/^\.+|\.+$/g, '');
    if (!h) return false;
    try {
      const selfHost = String(window.location && window.location.hostname || '').toLowerCase();
      if (selfHost && (h === selfHost || h.endsWith('.' + selfHost))) return false;
    } catch {}
    const extras = getExtraHosts();
    if (extras.some(d => h === d || h.endsWith('.' + d))) return true;
    return origAllowedHost(h);
  }
  window.isAllowedIframeHost = isAllowedIframeHost;

  function isUnsandboxedSmartEmbed(url) {
    try {
      const parsed = new URL(String(url || '').trim());
      if (parsed.protocol !== 'https:') return false;
      const h = parsed.hostname.toLowerCase().replace(/^\.+|\.+$/g, '');
      if (!h) return false;
      const selfHost = String(window.location && window.location.hostname || '').toLowerCase();
      if (selfHost && (h === selfHost || h.endsWith('.' + selfHost))) return false;
      const extras = getExtraHosts();
      return extras.some(d => h === d || h.endsWith('.' + d));
    } catch { return false; }
  }
  window.isUnsandboxedSmartEmbed = isUnsandboxedSmartEmbed;
  window.isSmartAnimeEmbedUrl = function(url) { return isUnsandboxedSmartEmbed(url); };

  function isIosDeviceNow() {
    try {
      const ua = navigator.userAgent || '';
      return /iPhone|iPod|iPad/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    } catch { return false; }
  }

  function isServerHiddenOnIos(key, csObj) {
    if (!isIosDeviceNow()) return false;
    const st = getSt();
    if (csObj && csObj.hideOnIos === true) return true;
    return Boolean(st && st.serverIosHidden && st.serverIosHidden[key] === true);
  }

  function hasAnyAutoAnimeServerEnabled() {
    const st = getSt();
    const builtInFlags = [
      ['1337embed', 'embed1337Enabled'], ['playapi', 'playapiEnabled'], ['vidnest', 'vidnestEnabled'],
      ['vidora', 'vidoraEnabled'], ['anisrc', 'anisrcEnabled'], ['megaplay', 'megaplayEnabled'],
      ['videasy', 'videasyEnabled'], ['vidlink', 'vidlinkEnabled'], ['vidplus', 'vidplusEnabled']
    ];
    if (builtInFlags.some(([k, fl]) => st[fl] !== false && !isServerHiddenOnIos(k))) return true;
    return Boolean(Array.isArray(st.customAnimeServers) && st.customAnimeServers.some(cs => cs && cs.enabled !== false && cs.template && !isServerHiddenOnIos(cs.id, cs)));
  }
  window.hasAnyAutoAnimeServerEnabled = hasAnyAutoAnimeServerEnabled;

  function normalizeQualities(srv) {
    if (!srv || typeof srv !== 'object') return null;
    if (Array.isArray(srv.qualities) && srv.qualities.length > 0) {
      const qs = srv.qualities.filter(q => q && typeof q.url === 'string' && /^https:\/\//i.test(q.url.trim()));
      if (qs.length > 0) return Object.assign({}, srv, { qualities: qs });
    }
    if (typeof srv.url === 'string' && /^https:\/\//i.test(srv.url.trim())) {
      const copy = Object.assign({}, srv, { qualities: [{ label: '1080p', url: srv.url.trim() }] });
      delete copy.url;
      return copy;
    }
    return null;
  }

  function attachVerifiedAutoServers(anime, ep) {
    if (!ep) return ep;
    const st = getSt();
    const aid = Number((anime && anime.anilistId) || 0);
    const malId = Number((anime && anime.malId) || 0);
    const epNum = Math.max(1, Number(ep.number) || 1);
    const accent = getAccent();
    const theme = getTheme();
    const cleanSub = (typeof window.sanitizeURL === 'function' ? window.sanitizeURL(ep.subUrl || '') : String(ep.subUrl || '').trim());

    // Preserve manual non-auto servers and strip any previously attached auto/custom servers
    const manualOnly = (Array.isArray(ep.servers) ? ep.servers : [])
      .filter(s => s && !(
        s.is1337Embed || s.isPlayApi || s.isVidNest || s.isVidora || s.isAniSrc ||
        s.isMegaPlay || s.isVideasy || s.isVidLink || s.isVidPlus || s.isCustom ||
        s.customId || s.isAutoV106
      ))
      .map(normalizeQualities)
      .filter(Boolean);

    const makeQ = (label, url) => (url && /^https:\/\//i.test(url)) ? { label, url } : null;

    const builders = {
      '1337embed': () => {
        if (st.embed1337Enabled === false || !(aid > 0)) return null;
        const dom = getSrvDom('1337embed', '1337embed.wtf');
        const qs = [
          makeQ('SUB (1080p)', 'https://' + dom + '/embed/anime/' + aid + '/' + epNum + '?audio=sub&accent=' + accent + '&watermark=SAYRO&next=0'),
          makeQ('DUB (1080p)', 'https://' + dom + '/embed/anime/' + aid + '/' + epNum + '?audio=dub&accent=' + accent + '&watermark=SAYRO&next=0')
        ].filter(Boolean);
        return qs.length ? { name: '1337embed 🎬', serverKey: '1337embed', is1337Embed: true, isAutoV106: true, qualities: qs } : null;
      },
      'playapi': () => {
        if (st.playapiEnabled === false || !(aid > 0)) return null;
        const dom = getSrvDom('playapi', 'anime.playapi.cyou');
        const qs = [
          makeQ('SUB (1080p)', 'https://' + dom + '/embed?id=' + aid + '&ep=' + epNum + '&audio=sub'),
          makeQ('DUB (1080p)', 'https://' + dom + '/embed?id=' + aid + '&ep=' + epNum + '&audio=dub')
        ].filter(Boolean);
        return qs.length ? { name: 'PlayAPI 🎯', serverKey: 'playapi', isPlayApi: true, isAutoV106: true, qualities: qs } : null;
      },
      'vidnest': () => {
        if (st.vidnestEnabled === false || !(aid > 0)) return null;
        const dom = getSrvDom('vidnest', 'vidnest.fun');
        const qs = [
          makeQ('SUB (1080p)', 'https://' + dom + '/anime/' + aid + '/' + epNum + '/sub'),
          makeQ('DUB (1080p)', 'https://' + dom + '/anime/' + aid + '/' + epNum + '/dub')
        ].filter(Boolean);
        return qs.length ? { name: 'VidNest 🪺', serverKey: 'vidnest', isVidNest: true, isAutoV106: true, qualities: qs } : null;
      },
      'vidora': () => {
        if (st.vidoraEnabled === false || !(malId > 0)) return null;
        const dom = getSrvDom('vidora', 'vidora.ac');
        const subSuffix = cleanSub ? ('&sub_file=' + encodeURIComponent(cleanSub) + '&sub_label=' + encodeURIComponent('العربية')) : '';
        const buildV = (mode) => 'https://' + dom + '/anime/' + malId + '/' + epNum + '/' + mode + '?fallback=true&primaryColor=' + accent + '&secondaryColor=1a1d28&iconColor=ffffff&title=false&poster=true&nextbutton=false&autoplay=false' + subSuffix;
        const qs = [
          makeQ('SUB (1080p)', buildV('sub')),
          makeQ('DUB (1080p)', buildV('dub'))
        ].filter(Boolean);
        return qs.length ? { name: 'Vidora 🔥', serverKey: 'vidora', isVidora: true, isAutoV106: true, qualities: qs } : null;
      },
      'anisrc': () => {
        if (st.anisrcEnabled === false || !(aid > 0 || malId > 0)) return null;
        const dom = getSrvDom('anisrc', 'anisrc.ru');
        const idPart = aid > 0 ? String(aid) : ('mal' + malId);
        const subSuffix = cleanSub ? ('&sub_url=' + encodeURIComponent(cleanSub) + '&sub_label=' + encodeURIComponent('العربية') + '&sub_lang=ar') : '';
        const ac = typeof anisrcCache !== 'undefined' ? anisrcCache : (window.anisrcCache || null);
        const indexLoaded = Boolean(ac && ac.dubEps && typeof ac.dubEps.has === 'function' && ac.dubEps.size > 0);
        const hasDub = !indexLoaded || ac.dubEps.has(aid + '_' + epNum) || ac.dubEps.has(aid + ':' + epNum);
        const qs = [
          makeQ('SUB (1080p)', 'https://' + dom + '/embed/anime/' + idPart + '/' + epNum + '?theme=' + theme + '&autonext=0' + subSuffix)
        ];
        if (hasDub) {
          qs.push(makeQ('DUB (1080p)', 'https://' + dom + '/embed/anime/' + idPart + '/' + epNum + '-dub?theme=' + theme + '&autonext=0'));
        }
        const valid = qs.filter(Boolean);
        return valid.length ? { name: 'AniSrc ⚡', serverKey: 'anisrc', isAniSrc: true, isAutoV106: true, qualities: valid } : null;
      },
      'megaplay': () => {
        if (st.megaplayEnabled === false || !(aid > 0 || malId > 0)) return null;
        const dom = getSrvDom('megaplay', 'megaplay.buzz');
        const buildM = (mode) => aid > 0
          ? ('https://' + dom + '/stream/ani/' + aid + '/' + epNum + '/' + mode)
          : ('https://' + dom + '/stream/mal/' + malId + '/' + epNum + '/' + mode);
        const qs = [
          makeQ('SUB (1080p)', buildM('sub')),
          makeQ('DUB (1080p)', buildM('dub'))
        ].filter(Boolean);
        return qs.length ? { name: 'MegaPlay 🚀', serverKey: 'megaplay', isMegaPlay: true, isAutoV106: true, qualities: qs } : null;
      },
      'videasy': () => {
        if (st.videasyEnabled === false || !(aid > 0)) return null;
        const dom = getSrvDom('videasy', 'player.videasy.org');
        const qs = [
          makeQ('SUB (1080p)', 'https://' + dom + '/anime/' + aid + '/' + epNum + '?color=' + accent + '&episodeSelector=false&nextEpisode=false'),
          makeQ('DUB (1080p)', 'https://' + dom + '/anime/' + aid + '/' + epNum + '?dub=true&color=' + accent + '&episodeSelector=false&nextEpisode=false')
        ].filter(Boolean);
        return qs.length ? { name: 'Videasy ✨', serverKey: 'videasy', isVideasy: true, isAutoV106: true, qualities: qs } : null;
      },
      'vidlink': () => {
        if (st.vidlinkEnabled === false || !(malId > 0)) return null;
        const dom = getSrvDom('vidlink', 'vidlink.pro');
        const subSuffix = cleanSub ? ('&sub_file=' + encodeURIComponent(cleanSub)) : '';
        const qs = [
          makeQ('SUB (1080p)', 'https://' + dom + '/anime/' + malId + '/' + epNum + '/sub?fallback=true&primaryColor=' + accent + subSuffix),
          makeQ('DUB (1080p)', 'https://' + dom + '/anime/' + malId + '/' + epNum + '/dub?fallback=true&primaryColor=' + accent + subSuffix)
        ].filter(Boolean);
        return qs.length ? { name: 'VidLink 💎', serverKey: 'vidlink', isVidLink: true, isAutoV106: true, qualities: qs } : null;
      },
      'vidplus': () => {
        if (st.vidplusEnabled === false || !(aid > 0)) return null;
        const dom = getSrvDom('vidplus', 'player.vidplus.to');
        const qs = [
          makeQ('SUB (1080p)', 'https://' + dom + '/embed/anime/' + aid + '/' + epNum + '?dub=false'),
          makeQ('DUB (1080p)', 'https://' + dom + '/embed/anime/' + aid + '/' + epNum + '?dub=true')
        ].filter(Boolean);
        return qs.length ? { name: 'VidPlus ⚡', serverKey: 'vidplus', isVidPlus: true, isAutoV106: true, qualities: qs } : null;
      }
    };

    // Build custom server map so custom servers participate in unified autoServerOrder
    const customBuilders = {};
    const customIds = [];
    if (Array.isArray(st.customAnimeServers)) {
      st.customAnimeServers.forEach(cs => {
        if (!cs || !cs.id || cs.enabled === false || !cs.template) return;
        if (isServerHiddenOnIos(cs.id, cs)) return;
        customIds.push(cs.id);
        customBuilders[cs.id] = () => {
          const tpl = String(cs.template).trim();
          if (tpl.includes('{anilistId}') && !(aid > 0)) return null;
          if (tpl.includes('{malId}') && !(malId > 0)) return null;
          const resolveTpl = (isDub) => tpl
            .replace(/\{anilistId\}/g, String(aid || ''))
            .replace(/\{malId\}/g, String(malId || ''))
            .replace(/\{ep\}/g, String(epNum))
            .replace(/\{mode\}/g, isDub ? 'dub' : 'sub')
            .replace(/\{dubBool\}/g, isDub ? 'true' : 'false')
            .replace(/\{accent\}/g, accent)
            .replace(/\{subUrl\}/g, encodeURIComponent(cleanSub || ''));
          const qs = [];
          if (/\{mode\}|\{dubBool\}/.test(tpl)) {
            const uSub = resolveTpl(false);
            const uDub = resolveTpl(true);
            if (/^https:\/\//i.test(uSub)) qs.push({ label: 'SUB (1080p)', url: uSub });
            if (/^https:\/\//i.test(uDub)) qs.push({ label: 'DUB (1080p)', url: uDub });
          } else {
            const uSingle = resolveTpl(false);
            if (/^https:\/\//i.test(uSingle)) qs.push({ label: 'SUB (1080p)', url: uSingle });
          }
          if (!qs.length) return null;
          return {
            name: cs.name || 'Custom Server',
            serverKey: cs.id,
            customId: cs.id,
            isCustom: true,
            customSandbox: cs.sandbox,
            isAutoV106: true,
            qualities: qs
          };
        };
      });
    }

    const rawOrder = typeof window.normalizeAutoServerOrder === 'function'
      ? window.normalizeAutoServerOrder(st.autoServerOrder)
      : (Array.isArray(st.autoServerOrder) ? st.autoServerOrder.slice() : V1062_ALL_KEYS.slice());
    const validAll = new Set(V1062_ALL_KEYS.concat(customIds));
    const order = [];
    rawOrder.forEach(k => { if (validAll.has(k) && !order.includes(k)) order.push(k); });
    V1062_ALL_KEYS.forEach(k => { if (!order.includes(k)) order.push(k); });
    customIds.forEach(id => { if (!order.includes(id)) order.push(id); });

    const autoList = [];
    order.forEach(k => {
      if (builders[k]) {
        if (isServerHiddenOnIos(k)) return;
        const built = builders[k]();
        if (built) autoList.push(built);
      } else if (customBuilders[k]) {
        const built = customBuilders[k]();
        if (built) autoList.push(built);
      }
    });

    ep.servers = manualOnly.concat(autoList);
    return ep;
  }
  window.attachVerifiedAutoServers = attachVerifiedAutoServers;

  function getEffectiveAnimeEpisodes(anime) {
    if (!anime) return [];
    const st = getSt();
    const list = ((st && st.animeEpisodes && st.animeEpisodes[anime.id]) || []).map(ep =>
      Object.assign({}, ep, { servers: Array.isArray(ep.servers) ? ep.servers.slice() : [] })
    );
    const existingNums = new Set(list.map(ep => Number(ep.number)));
    const aid = Number(anime.anilistId || 0);
    const malId = Number(anime.malId || 0);

    if (hasAnyAutoAnimeServerEnabled() && (aid > 0 || malId > 0)) {
      const ac = typeof anisrcCache !== 'undefined' ? anisrcCache : (window.anisrcCache || null);
      const availNums = (ac && ac.byAnime && aid) ? ac.byAnime.get(aid) : null;
      if (Array.isArray(availNums) && availNums.length > 0) {
        availNums.forEach(num => {
          const n = Number(num);
          if (n > 0 && !existingNums.has(n)) {
            existingNums.add(n);
            list.push({ id: 'auto_' + anime.id + '_' + n, number: n, title: '', isAutoVirtual: true, servers: [] });
          }
        });
      }
      if (list.length === 0) {
        const fbCount = Math.max(1, Math.min(24, Number(anime.episodes || anime.totalEpisodes || 12)));
        for (let n = 1; n <= fbCount; n++) {
          if (!existingNums.has(n)) {
            existingNums.add(n);
            list.push({ id: 'auto_' + anime.id + '_' + n, number: n, title: '', isAutoVirtual: true, servers: [] });
          }
        }
      }
    }

    list.forEach(ep => {
      attachVerifiedAutoServers(anime, ep);
      ep.servers = (ep.servers || []).map(normalizeQualities).filter(Boolean);
    });
    return list.filter(ep => Array.isArray(ep.servers) && ep.servers.length > 0).sort((a, b) => Number(a.number) - Number(b.number));
  }
  window.getEffectiveAnimeEpisodes = getEffectiveAnimeEpisodes;

  window.__sayroV1062ResolveIframePolicy = function(srv, url) {
    const st = getSt();
    const sbMap = (st && st.serverSandboxOverrides) || {};
    const key = (srv && (srv.serverKey || srv.customId)) || '';
    const sbPref = key ? sbMap[key] : undefined;
    const adShieldOn = !st || !st.userProfile || st.userProfile.iframeAdShield !== false;
    const isVidNestOrCustom = Boolean(srv && (srv.isVidNest || srv.isCustom)) || /vidnest\.fun/i.test(url || '');

    let applySandbox;
    if (sbPref === true || sbPref === 'on') applySandbox = true;
    else if (sbPref === false || sbPref === 'off') applySandbox = false;
    else if (srv && srv.isCustom && srv.customSandbox === true) applySandbox = true;
    else if (isVidNestOrCustom) applySandbox = false;
    else applySandbox = adShieldOn;

    return { applySandbox, referrerPolicy: 'origin' };
  };

  if (origLoadAnimeSource) {
    window.loadCurrentAnimeSource = function() {
      const ret = origLoadAnimeSource.apply(this, arguments);
      try {
        const host = document.getElementById('ap-video-host');
        const iframe = host ? host.querySelector('iframe') : null;
        if (!iframe) return ret;
        const cur = typeof window.getCurrentAnimeAndEp === 'function' ? window.getCurrentAnimeAndEp() : null;
        const ap = typeof animePlayer !== 'undefined' ? animePlayer : (window.animePlayer || null);
        const srv = (cur && cur.ep && Array.isArray(cur.ep.servers) && ap) ? cur.ep.servers[ap.serverIdx || 0] : null;
        const policy = window.__sayroV1062ResolveIframePolicy(srv, iframe.src || '');
        const hasSb = iframe.hasAttribute('sandbox');
        const curRef = iframe.getAttribute('referrerpolicy') || '';

        if (hasSb !== policy.applySandbox || curRef !== policy.referrerPolicy) {
          const clone = iframe.cloneNode(false);
          if (policy.applySandbox) {
            clone.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation allow-forms');
          } else {
            clone.removeAttribute('sandbox');
          }
          clone.setAttribute('referrerpolicy', policy.referrerPolicy);
          iframe.replaceWith(clone);
        }
      } catch {}
      return ret;
    };
  }
})();
