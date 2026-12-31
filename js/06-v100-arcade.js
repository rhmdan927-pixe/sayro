
    function checkAndAwardNightOwl() {
      const hr = new Date().getHours();
      if (hr >= 0 && hr < 5 && !state.nightOwlUnlocked) {
        state.nightOwlUnlocked = true;
        saveState(); syncUserCloudProfile(); syncPublicUserRecord();
      }
    }

    const BADGE_CATALOG = [
      { id: 'founder', icon: '👑', tone: 'from-amber-500/25 to-yellow-500/10 border-amber-400/45 text-amber-200', ar: 'مؤسس سايرو', en: 'SAYRØ Founder', descAr: 'وسام ذهبي حصري لمالك المنصة', descEn: 'Exclusive golden badge for the founder' },
      { id: 'watch_host', icon: '🎬', tone: 'from-violet-500/25 to-fuchsia-500/10 border-violet-400/45 text-violet-200', ar: 'نجم السهرة', en: 'Watch Party Host', descAr: 'ابدأ جلسة مشاهدة جماعية في مجموعة', descEn: 'Host a group Watch Party session' },
      { id: 'guess_champ', icon: '🎯', tone: 'from-rose-500/25 to-orange-500/10 border-rose-400/45 text-rose-200', ar: 'خبير سايرو', en: 'Guess Champion', descAr: 'افز في تحدي «خمّن العمل» اليومي', descEn: 'Win the Daily Guess Challenge' },
      { id: 'collector', icon: '📚', tone: 'from-sky-500/25 to-cyan-500/10 border-sky-400/45 text-sky-200', ar: 'جامع الأساطير', en: 'Legend Collector', descAr: 'أضف 5 أعمال أو أكثر إلى مكتبتك', descEn: 'Save 5+ works to your library' },
      { id: 'critic', icon: '⭐', tone: 'from-amber-400/25 to-orange-500/10 border-amber-400/40 text-amber-200', ar: 'ناقد سايرو', en: 'SAYRØ Critic', descAr: 'قيّم 5 أعمال أو أكثر بتقييم سايرو', descEn: 'Rate 5+ works on SAYRØ' },
      { id: 'binge', icon: '🔥', tone: 'from-orange-500/25 to-red-500/10 border-orange-400/45 text-orange-200', ar: 'متابع نهم', en: 'Binge Watcher', descAr: 'اقرأ أو شاهد 3 فصول أو حلقات', descEn: 'Read or watch 3+ chapters/episodes' },
      { id: 'night_owl', icon: '🌙', tone: 'from-indigo-500/25 to-blue-500/10 border-indigo-400/45 text-indigo-200', ar: 'ساهر الليل', en: 'Night Owl', descAr: 'اقرأ أو شاهد بعد منتصف الليل', descEn: 'Read or watch between 12 AM – 5 AM' },
      { id: 'social', icon: '💬', tone: 'from-emerald-500/25 to-teal-500/10 border-emerald-400/45 text-emerald-200', ar: 'صوت المجتمع', en: 'Community Spark', descAr: 'شارك بـ 3 تعليقات أو ردود في سايرو', descEn: 'Post 3+ comments or replies' }
    ];

    function computeUserBadges() {
      const stats = getUserStats();
      const totalWatchedRead = (state.history || []).length + (state.animeHistory || []).length;
      const unlockedMap = {
        founder: isOwnerUser(),
        watch_host: Number(state.watchPartiesHosted || 0) >= 1,
        guess_champ: Number((state.dailyGuess && state.dailyGuess.wins) || 0) >= 1,
        collector: stats.totalLib >= 5,
        critic: stats.ratedCnt >= 5,
        binge: totalWatchedRead >= 3,
        night_owl: Boolean(state.nightOwlUnlocked),
        social: stats.commentsCnt >= 3
      };
      return BADGE_CATALOG.filter(b => b.id !== 'founder' || unlockedMap.founder).map(b => Object.assign({}, b, { unlocked: Boolean(unlockedMap[b.id]) }));
    }

    function renderProfileBadgesShowcaseHTML() {
      const badges = computeUserBadges();
      const unlockedCnt = badges.filter(b => b.unlocked).length;
      const isAr = state.lang === 'ar';
      return `
        <section class="surface-panel rounded-2xl p-5 space-y-3.5">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h3 class="text-sm sm:text-base font-extrabold text-white">🏅 ${isAr ? 'أوسمة وإنجازات سايرو' : 'SAYRØ Badges & Achievements'}</h3>
              <p class="text-[11px] text-zinc-400 mt-0.5">${isAr ? 'تُفتح تلقائياً بنشاطك وتظهر في حسابك العام للآخرين' : 'Unlocked automatically and showcased on your public profile'}</p>
            </div>
            <span class="px-2.5 py-1 rounded-full accent-soft-bg accent-text text-xs font-extrabold font-latin shrink-0">${unlockedCnt} / ${badges.length}</span>
          </div>
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            ${badges.map(b => `
              <div class="sayro-badge-card rounded-2xl p-3 border bg-gradient-to-br ${b.unlocked ? b.tone : 'from-zinc-900/80 to-zinc-950 border-white/[0.06] text-zinc-400 is-locked'} space-y-1">
                <div class="flex items-center justify-between">
                  <span class="text-xl">${b.icon}</span>
                  <span class="text-[9.5px] font-extrabold px-1.5 py-0.5 rounded-full ${b.unlocked ? 'bg-black/30 text-white' : 'bg-white/[0.05] text-zinc-500'}">${b.unlocked ? (isAr ? 'مفتوح ✓' : 'Unlocked') : '🔒'}</span>
                </div>
                <h4 class="text-xs font-extrabold text-white truncate pt-0.5">${escapeHTML(isAr ? b.ar : b.en)}</h4>
                <p class="text-[10px] opacity-80 leading-snug line-clamp-2">${escapeHTML(isAr ? b.descAr : b.descEn)}</p>
              </div>`).join('')}
          </div>
        </section>`;
    }

    function renderPublicBadgesStripHTML(badgeIds, isOwnerFlag) {
      const ids = Array.isArray(badgeIds) ? badgeIds.slice() : [];
      if (isOwnerFlag && !ids.includes('founder')) ids.unshift('founder');
      const items = BADGE_CATALOG.filter(b => ids.includes(b.id));
      if (!items.length) return '';
      const isAr = state.lang === 'ar';
      return `
        <div class="surface-panel rounded-2xl p-4 space-y-2.5">
          <h3 class="text-xs font-extrabold text-zinc-300">🏅 ${isAr ? 'أوسمة الحساب' : 'Profile Badges'} (${items.length})</h3>
          <div class="flex flex-wrap gap-2">
            ${items.map(b => `<span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border bg-gradient-to-r ${b.tone} text-[11px] font-extrabold"><span>${b.icon}</span><span>${escapeHTML(isAr ? b.ar : b.en)}</span></span>`).join('')}
          </div>
        </div>`;
    }

    // ---- DAILY GUESS CHALLENGE ENGINE (SAYRØ DAILY #YYYY-MM-DD) ----
    let dgMode = 'daily';
    let dgPracticeSession = null;
    let dgSearchQuery = '';

    function getTodayKey() {
      const d = new Date();
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function getDailyTargetWork(dateKey) {
      const pool = getAllManga().filter(w => w && w.id && loc(w.title));
      if (!pool.length) return null;
      let h = 2166136261;
      const seed = 'SAYRO_DAILY_' + dateKey;
      for (let i = 0; i < seed.length; i++) {
        h ^= seed.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      const idx = (h >>> 0) % pool.length;
      return pool[idx];
    }

    function getActiveGuessSession() {
      if (dgMode === 'practice') {
        if (!dgPracticeSession) startPracticeGuessRound(true);
        return dgPracticeSession;
      }
      const key = getTodayKey();
      if (!state.dailyGuess) state.dailyGuess = { streak: 0, bestStreak: 0, wins: 0, history: {} };
      if (!state.dailyGuess.history) state.dailyGuess.history = {};
      if (!state.dailyGuess.history[key]) {
        const tgt = getDailyTargetWork(key);
        state.dailyGuess.history[key] = { dateKey: key, targetId: tgt ? tgt.id : '', guesses: [], status: 'playing' };
      }
      return state.dailyGuess.history[key];
    }

    function renderDailyGuessHomeCardHTML() {
      const isAr = state.lang === 'ar';
      const key = getTodayKey();
      const rec = state.dailyGuess && state.dailyGuess.history && state.dailyGuess.history[key];
      const streak = Number((state.dailyGuess && state.dailyGuess.streak) || 0);
      const wonToday = rec && rec.status === 'won';
      const lostToday = rec && rec.status === 'lost';
      const pillTxt = wonToday
        ? (isAr ? '✓ فزت اليوم!' : '✓ Solved Today')
        : (lostToday ? (isAr ? 'شاهد النتيجة' : 'View Result') : (isAr ? 'العب الآن (+30 XP)' : 'Play Now (+30 XP)'));
      return `
        <section onclick="openDailyGuessModal('daily')" class="surface-panel hover:border-white/25 rounded-2xl px-4 py-3 flex items-center justify-between gap-3 cursor-pointer active:scale-[0.99] transition" style="background:linear-gradient(135deg, rgba(225,29,72,0.12) 0%, rgba(18,20,28,0.85) 55%, rgba(139,92,246,0.12) 100%)">
          <div class="flex items-center gap-3 min-w-0">
            <span class="w-10 h-10 rounded-2xl accent-soft-bg border border-white/15 flex items-center justify-center text-xl shrink-0">🎯</span>
            <div class="min-w-0">
              <div class="flex items-center gap-2">
                <h3 class="text-xs sm:text-sm font-extrabold text-white truncate">${isAr ? 'تحدي سايرو اليومي: خمّن العمل' : 'SAYRØ Daily: Guess the Title'}</h3>
                ${streak > 0 ? `<span class="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 text-[10px] font-extrabold font-latin shrink-0">🔥 ${streak}</span>` : ''}
              </div>
              <p class="text-[11px] text-zinc-400 truncate mt-0.5">${isAr ? 'اكشف الغلاف المموّه وتلميحات القصة في 5 محاولات' : 'Unblur the cover & crack the clues in 5 tries'}</p>
            </div>
          </div>
          <span class="px-3.5 py-1.5 rounded-xl ${wonToday ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35' : 'accent-bg text-white shadow'} text-[11px] font-extrabold shrink-0">${pillTxt}</span>
        </section>`;
    }

    function openDailyGuessModal(mode = 'daily') {
      dgMode = mode === 'practice' ? 'practice' : 'daily';
      dgSearchQuery = '';
      if (dgMode === 'practice' && !dgPracticeSession) startPracticeGuessRound(true);
      document.getElementById('daily-guess-modal')?.classList.remove('hidden');
      lockBodyScroll();
      renderDailyGuessModal();
    }

    function closeDailyGuessModal() {
      document.getElementById('daily-guess-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    function startPracticeGuessRound(silent = false) {
      const pool = getAllManga().filter(w => w && w.id);
      if (!pool.length) return;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      dgMode = 'practice';
      dgSearchQuery = '';
      dgPracticeSession = { dateKey: 'practice', targetId: pick.id, guesses: [], status: 'playing' };
      if (!silent) renderDailyGuessModal();
    }

    function onDailyGuessSearch(val) {
      dgSearchQuery = val || '';
      const box = document.getElementById('dg-autocomplete');
      if (!box) return;
      const q = dgSearchQuery.trim();
      if (!q) { box.innerHTML = ''; box.classList.add('hidden'); return; }
      const sess = getActiveGuessSession();
      const tried = new Set(sess.guesses || []);
      const matches = getAllManga().filter(w => !tried.has(w.id) && smartMatches(w, q)).slice(0, 7);
      if (!matches.length) {
        box.innerHTML = `<p class="px-3 py-2 text-xs text-zinc-500">${t('noResults')}</p>`;
        box.classList.remove('hidden');
        return;
      }
      // ANTI-CHEAT: Display ONLY the work title (NO year, NO format, NO genre, NO score!)
      box.classList.remove('hidden');
      box.innerHTML = matches.map(w => {
        const primaryT = loc(w.title);
        const altT = loc(w.title, state.lang === 'ar' ? 'en' : 'ar');
        const showAlt = altT && altT.toLowerCase() !== primaryT.toLowerCase();
        return `
        <button type="button" data-arg="${escapeHTML(w.id)}" onclick="submitDailyGuess(this.dataset.arg)" class="w-full px-3.5 py-2.5 hover:bg-white/[0.08] flex flex-col items-start gap-0.5 text-start transition">
          <span class="text-xs font-bold text-white truncate max-w-full">${escapeHTML(primaryT)}</span>
          ${showAlt ? `<span class="text-[10px] text-zinc-400 font-latin truncate max-w-full">${escapeHTML(altT)}</span>` : ''}
        </button>`;
      }).join('');
    }

    function skipDailyGuessForHint() {
      const sess = getActiveGuessSession();
      if (!sess || sess.status !== 'playing') return;
      sess.guesses.push('__skip_' + sess.guesses.length);
      dgSearchQuery = '';
      if (sess.guesses.length >= 5) {
        sess.status = 'lost';
        if (dgMode === 'daily') {
          state.dailyGuess.streak = 0;
          saveState(); syncUserCloudProfile();
          if (currentView === 'home') renderHomeView();
        }
      } else if (dgMode === 'daily') {
        saveState();
      }
      renderDailyGuessModal();
    }

    function submitDailyGuess(workId) {
      const sess = getActiveGuessSession();
      if (!sess || sess.status !== 'playing') return;
      if ((sess.guesses || []).includes(workId)) return;
      sess.guesses.push(workId);
      dgSearchQuery = '';
      const isWin = workId === sess.targetId;
      if (isWin) {
        sess.status = 'won';
        if (dgMode === 'daily') {
          state.dailyGuess.wins = Number(state.dailyGuess.wins || 0) + 1;
          state.dailyGuess.streak = Number(state.dailyGuess.streak || 0) + 1;
          state.dailyGuess.bestStreak = Math.max(Number(state.dailyGuess.bestStreak || 0), state.dailyGuess.streak);
          saveState(); syncUserCloudProfile(); syncPublicUserRecord();
          showToast(state.lang === 'ar' ? '🎉 إجابة صحيحة! ربحت +30 XP 🔥' : '🎉 Correct! +30 XP earned 🔥');
          if (currentView === 'home') renderHomeView();
        } else {
          showToast(state.lang === 'ar' ? '🎉 إجابة صحيحة!' : '🎉 Correct!');
        }
      } else if (sess.guesses.length >= 5) {
        sess.status = 'lost';
        if (dgMode === 'daily') {
          state.dailyGuess.streak = 0;
          saveState(); syncUserCloudProfile();
          if (currentView === 'home') renderHomeView();
        }
      } else if (dgMode === 'daily') {
        saveState();
      }
      renderDailyGuessModal();
    }

    function shareDailyGuessResult() {
      const sess = getActiveGuessSession();
      if (!sess) return;
      const squares = (sess.guesses || []).map(id => id === sess.targetId ? '🟩' : (String(id).startsWith('__skip_') ? '🟨' : '🟥')).join('');
      const streak = Number((state.dailyGuess && state.dailyGuess.streak) || 0);
      const score = sess.status === 'won' ? `${sess.guesses.length}/5` : 'X/5';
      const txt = dgMode === 'daily'
        ? `SAYRØ Daily #${sess.dateKey} 🎯 ${score}
${squares}${streak > 0 ? `
🔥 Streak: ${streak}` : ''}
https://rhmdan927-pixe.github.io/sayro/`
        : `SAYRØ Guess Challenge 🎯 ${score}
${squares}`;
      if (navigator.share) {
        navigator.share({ title: 'SAYRØ Daily Guess', text: txt }).catch(() => {
          navigator.clipboard?.writeText(txt);
          showToast(state.lang === 'ar' ? 'تم نسخ نتيجتك للحافظة 📋' : 'Result copied 📋');
        });
      } else {
        navigator.clipboard?.writeText(txt);
        showToast(state.lang === 'ar' ? 'تم نسخ نتيجتك للحافظة 📋' : 'Result copied 📋');
      }
    }

    function renderDailyGuessModal() {
      const body = document.getElementById('daily-guess-body');
      if (!body) return;
      const isAr = state.lang === 'ar';
      const tEl = document.getElementById('dg-modal-title');
      const sEl = document.getElementById('dg-modal-sub');
      if (tEl) tEl.textContent = dgMode === 'daily'
        ? (isAr ? `🎯 تحدي سايرو اليومي (${getTodayKey()})` : `🎯 SAYRØ Daily (${getTodayKey()})`)
        : (isAr ? '🎮 جولة تدريبية عشوائية' : '🎮 Practice Round');
      if (sEl) sEl.textContent = isAr
        ? `السلسلة: ${(state.dailyGuess && state.dailyGuess.streak) || 0} 🔥 • أفضل سلسلة: ${(state.dailyGuess && state.dailyGuess.bestStreak) || 0}`
        : `Streak: ${(state.dailyGuess && state.dailyGuess.streak) || 0} 🔥 • Best: ${(state.dailyGuess && state.dailyGuess.bestStreak) || 0}`;

      const sess = getActiveGuessSession();
      const all = getAllManga();
      const target = all.find(w => w.id === sess.targetId) || all[0];
      if (!target) return;

      const tries = (sess.guesses || []).length;
      const finished = sess.status !== 'playing';
      const blurPx = finished ? 0 : [15, 10, 6, 2.5, 0.8][Math.min(4, tries)];
      const safeCover = sanitizeURL(target.coverUrl);
      const fmtLbl = target.format === 'anime' ? (isAr ? 'أنمي 🎬' : 'Anime 🎬') : (target.format === 'manhwa' ? (isAr ? 'مانهوا 🇰🇷' : 'Manhwa 🇰🇷') : (isAr ? 'مانجا 🇯🇵' : 'Manga 🇯🇵'));
      const escapeRegExpStr = (str) => String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const arT = loc(target.title, 'ar').trim();
      const enT = loc(target.title, 'en').trim();
      let redactedSynopsis = loc(target.synopsis) || '';
      const maskTokens = Array.from(new Set(
        [arT, enT]
          .concat(arT.split(/[\s:—–-]+/))
          .concat(enT.split(/[\s:—–-]+/))
          .map(x => x.trim())
          .filter(x => x.length >= 3 && !/^(the|and|for|season|part|من|في|على|إلى|الموسم|الجزء)$/i.test(x))
      )).sort((a, b) => b.length - a.length);
      maskTokens.forEach(tok => {
        redactedSynopsis = redactedSynopsis.replace(new RegExp(escapeRegExpStr(tok), 'gi'), '••••');
      });
      if (redactedSynopsis.length > 175) redactedSynopsis = redactedSynopsis.slice(0, 172).trim() + '...';

      const wordCnt = (isAr ? arT : enT).split(/\s+/).filter(Boolean).length;
      const wordCntStr = isAr
        ? (wordCnt === 1 ? 'كلمة واحدة' : (wordCnt === 2 ? 'كلمتان' : `${wordCnt} كلمات`))
        : `${wordCnt} words`;
      const targetGenresStr = (target.genres || []).slice(0, 4).map(genreLabel).join(' • ');
      const popBadgeStr = target.globalPop ? ` • 👥 ${formatCompactCount(target.globalPop)}` : '';

      // Logical progressive clues: players start with Format + Genres + Score (solvable & fair!), then Story, Creator, Year, First Letter
      const clues = [
        { unlocked: true, label: isAr ? 'النوع والتصنيفات والتقييم' : 'Format, Genres & Score', val: `${fmtLbl} • ${targetGenresStr} • ★ ${target.malScore}` },
        { unlocked: finished || tries >= 1, label: isAr ? 'تلميح من القصة' : 'Story Clue', val: redactedSynopsis || (isAr ? 'عمل شهير في هذا التصنيف' : 'Popular work in this genre') },
        { unlocked: finished || tries >= 2, label: isAr ? 'المؤلف / الاستوديو والحالة' : 'Creator, Status & Length', val: `${loc(target.author)} • ${statusLabel(target.status)} • ${wordCntStr}` },
        { unlocked: finished || tries >= 3, label: isAr ? 'سنة الإصدار والشعبية' : 'Release Year & Reach', val: `${target.year}${popBadgeStr}` },
        { unlocked: finished || tries >= 4, label: isAr ? 'الحرف الأول' : 'First Letter', val: `${arT.charAt(0)}... / ${enT.charAt(0)}...` }
      ];

      const targetGenreSet = new Set(target.genres || []);

      body.innerHTML = `
        <div class="flex items-start gap-3.5">
          <div class="w-24 sm:w-28 aspect-[5/7] rounded-2xl overflow-hidden border border-white/15 bg-[#12141c] shrink-0 shadow-2xl relative">
            ${safeCover
              ? `<img src="${safeCover}" alt="" class="dg-cover-img w-full h-full object-cover" style="filter:blur(${blurPx}px);transform:scale(${finished ? 1 : 1.08})" />`
              : `<div class="w-full h-full flex items-center justify-center text-3xl font-black text-zinc-600">?</div>`}
            <span dir="ltr" class="absolute bottom-1.5 inset-x-1.5 text-center px-1.5 py-0.5 rounded-lg bg-black/80 text-[10px] font-extrabold font-latin text-white">${tries} / 5</span>
          </div>
          <div class="flex-1 min-w-0 space-y-1.5">
            ${clues.map(cl => `
              <div class="px-2.5 py-1.5 rounded-xl border text-[11px] leading-relaxed ${cl.unlocked ? 'bg-[#141722] border-white/10 text-zinc-200' : 'bg-[#0b0d14] border-white/[0.05] text-zinc-600'}">
                <span class="font-extrabold ${cl.unlocked ? 'accent-text' : 'text-zinc-600'}">${cl.unlocked ? '🔓' : '🔒'} ${cl.label}: </span>
                <span class="${cl.unlocked ? '' : 'italic'}">${cl.unlocked ? escapeHTML(cl.val) : (isAr ? 'يفتح مع المحاولة التالية' : 'Unlocks on next try')}</span>
              </div>`).join('')}
          </div>
        </div>

        ${finished ? `
          <div class="p-4 rounded-2xl border text-center space-y-2.5 ${sess.status === 'won' ? 'bg-emerald-500/10 border-emerald-500/35' : 'bg-rose-500/10 border-rose-500/35'}">
            <h4 class="text-sm sm:text-base font-extrabold text-white">${sess.status === 'won' ? (isAr ? `🎉 رائع! الإجابة الصحيحة: ${escapeHTML(loc(target.title))}` : `🎉 Nailed it! ${escapeHTML(loc(target.title))}`) : (isAr ? `الإجابة الصحيحة كانت: ${escapeHTML(loc(target.title))}` : `The answer was: ${escapeHTML(loc(target.title))}`)}</h4>
            <div class="flex items-center justify-center gap-1.5 text-lg">${(sess.guesses || []).map(id => id === sess.targetId ? '🟩' : (String(id).startsWith('__skip_') ? '🟨' : '🟥')).join('')}</div>
            <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button type="button" onclick="shareDailyGuessResult()" class="px-4 py-2 rounded-xl accent-bg text-white text-xs font-extrabold active:scale-95">📋 ${isAr ? 'مشاركة نتيجتي' : 'Share Result'}</button>
              <button type="button" data-arg="${escapeHTML(target.id)}" onclick="closeDailyGuessModal();openDetailModal(this.dataset.arg)" class="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold active:scale-95">${isAr ? 'فتح صفحة العمل' : 'Open Work'}</button>
              <button type="button" onclick="startPracticeGuessRound(false)" class="px-4 py-2 rounded-xl bg-violet-500/20 hover:bg-violet-500/30 border border-violet-500/35 text-violet-200 text-xs font-extrabold active:scale-95">🎮 ${isAr ? 'جولة عشوائية' : 'Practice Round'}</button>
            </div>
          </div>` : `
          <div class="relative space-y-2">
            <div class="flex items-center gap-2">
              <input id="dg-search-inp" type="text" value="${escapeHTML(dgSearchQuery)}" oninput="onDailyGuessSearch(this.value)" autocomplete="off" placeholder="${isAr ? 'اكتب اسم العمل لتخمينه (بدون غش!)...' : 'Type a title to guess...'}" class="flex-1 min-w-0 bg-[#0a0b0f] border border-white/15 focus:border-white/35 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white focus:outline-none" />
              ${tries < 4 ? `<button type="button" onclick="skipDailyGuessForHint()" title="${isAr ? 'استخدم محاولة لكشف التلميح التالي' : 'Spend 1 try for next clue'}" class="px-3 py-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 text-amber-200 text-[11px] font-extrabold shrink-0 active:scale-95">💡 ${isAr ? 'تلميح' : 'Hint'}</button>` : ''}
            </div>
            <div id="dg-autocomplete" class="hidden rounded-xl bg-[#12141c] border border-white/15 divide-y divide-white/[0.06] overflow-hidden shadow-2xl max-h-56 overflow-y-auto"></div>
          </div>`}

        ${(sess.guesses || []).length ? `
          <div class="space-y-2">
            <span class="text-[11px] font-bold text-zinc-400 block">${isAr ? 'محاولاتك والمقارنة الذكية:' : 'Your guesses & smart feedback:'}</span>
            ${sess.guesses.map((gid, i) => {
              if (String(gid).startsWith('__skip_')) {
                return `<div class="px-3 py-2 rounded-xl border bg-amber-500/10 border-amber-500/25 text-amber-200 text-xs font-bold flex items-center justify-between">
                  <span>${i + 1}. 💡 ${isAr ? 'تخطّي لكشف التلميح التالي' : 'Skipped for next clue'}</span>
                  <span>🟨</span>
                </div>`;
              }
              const gWork = all.find(w => w.id === gid);
              const ok = gid === sess.targetId;
              if (!gWork || ok) {
                return `<div class="px-3 py-2 rounded-xl border text-xs font-bold flex items-center justify-between ${ok ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-200' : 'bg-rose-500/10 border-rose-500/25 text-rose-200'}">
                  <span class="truncate">${i + 1}. ${escapeHTML(gWork ? loc(gWork.title) : gid)}</span>
                  <span>${ok ? '✓' : '✕'}</span>
                </div>`;
              }
              const sameFmt = gWork.format === target.format;
              const yDiff = Number(target.year || 0) - Number(gWork.year || 0);
              const yearChip = yDiff === 0
                ? `<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">📅 ${isAr ? 'نفس السنة ✓' : 'Same Year ✓'}</span>`
                : (yDiff > 0
                  ? `<span class="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-200 font-bold">📅 ${isAr ? 'الهدف أحدث ⬆️' : 'Newer ⬆️'}</span>`
                  : `<span class="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-200 font-bold">📅 ${isAr ? 'الهدف أقدم ⬇️' : 'Older ⬇️'}</span>`);
              const sDiff = Number(target.malScore || 0) - Number(gWork.malScore || 0);
              const scoreChip = Math.abs(sDiff) <= 0.3
                ? `<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">★ ${isAr ? 'تقييم قريب ✓' : 'Close Score ✓'}</span>`
                : (sDiff > 0
                  ? `<span class="px-1.5 py-0.5 rounded bg-white/[0.07] text-zinc-200 font-bold">★ ${isAr ? 'أعلى ⬆️' : 'Higher ⬆️'}</span>`
                  : `<span class="px-1.5 py-0.5 rounded bg-white/[0.07] text-zinc-200 font-bold">★ ${isAr ? 'أقل ⬇️' : 'Lower ⬇️'}</span>`);
              const sharedGenres = (gWork.genres || []).filter(g => targetGenreSet.has(g)).slice(0, 3);
              const genreChip = sharedGenres.length
                ? `<span class="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 font-bold">🏷️ ${escapeHTML(sharedGenres.map(genreLabel).join('، '))}</span>`
                : `<span class="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 font-bold">🏷️ ${isAr ? 'تصنيف مختلف' : 'No genre match'}</span>`;
              return `
                <div class="p-2.5 rounded-xl border bg-[#12141c] border-rose-500/25 space-y-1.5">
                  <div class="flex items-center justify-between gap-2 text-xs font-bold text-rose-200">
                    <span class="truncate">${i + 1}. ${escapeHTML(loc(gWork.title))}</span>
                    <span class="shrink-0">✕</span>
                  </div>
                  <div class="flex flex-wrap items-center gap-1 text-[10px]">
                    <span class="px-1.5 py-0.5 rounded font-bold ${sameFmt ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/15 text-rose-300'}">${sameFmt ? (isAr ? 'النوع ✓' : 'Format ✓') : (isAr ? 'النوع ✕' : 'Format ✕')}</span>
                    ${yearChip}
                    ${scoreChip}
                    ${genreChip}
                  </div>
                </div>`;
            }).join('')}
          </div>` : ''}`;
    }

    // -----------------------------------------------------------------------
    // 24. MANGA READ-ALONG PARTY, GROUP POLLS, SLEEP TIMER, AIRING SCHEDULE & LEADERBOARD
    // -----------------------------------------------------------------------

    // ---- A. MANGA READ-ALONG PARTY (Anti-Spam Throttled, Host-Locked by Default, Zero-Reload) ----
    let raPickerGroupId = null;
    let raPickerSelectedMangaId = '';
    let raCollapsed = false;
    let raTallMode = false;
    let raLoadedChapterKey = '';
    let raLoadedPages = [];
    let raLastPushTs = 0;
    let raLastShownReactionId = '';

    async function openReadAlongPicker(groupId) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لبدء قراءة جماعية.', 'Sign in with a verified account to start a Read-Along.')) return;
      if (isSubscriptionPaywallActive() && !isPlusSubscriber()) { openSayroPlusModal('party_host'); return; }
      raPickerGroupId = groupId;
      raPickerSelectedMangaId = '';
      document.getElementById('read-along-picker-modal')?.classList.remove('hidden');
      lockBodyScroll();
      await renderReadAlongPickerBody();
    }

    function closeReadAlongPicker() {
      document.getElementById('read-along-picker-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    async function selectReadAlongManga(mangaId) {
      raPickerSelectedMangaId = mangaId;
      await renderReadAlongPickerBody();
    }

    async function renderReadAlongPickerBody() {
      const body = document.getElementById('ra-picker-body');
      if (!body) return;
      const isAr = state.lang === 'ar';
      const tEl = document.getElementById('ra-picker-title');
      const sEl = document.getElementById('ra-picker-sub');
      if (tEl) tEl.textContent = isAr ? '📖 قراءة جماعية (Read-Along)' : '📖 Manga Read-Along Party';
      if (sEl) sEl.textContent = isAr ? 'اختر العمل والفصل لقراءته وتقليب صفحاته مع المجموعة لحظياً' : 'Pick a manga & chapter to flip pages together live';

      const worksWithCh = getAllManga().filter(w => w.format !== 'anime' && Number(w.realChaptersCount || 0) > 0);
      if (!worksWithCh.length) {
        body.innerHTML = `
          <div class="py-10 text-center space-y-2.5">
            <div class="w-14 h-14 mx-auto rounded-3xl bg-sky-500/10 border border-sky-500/25 flex items-center justify-center text-2xl">📖</div>
            <p class="text-sm font-extrabold text-white">${isAr ? 'لا توجد فصول مرفوعة متاحة بعد' : 'No chapters uploaded yet'}</p>
            <p class="text-xs text-zinc-400 max-w-xs mx-auto leading-relaxed">${isAr ? 'ارفع فصلاً لأي مانجا أو مانهوا من لوحة المالك لتبدأ قراءة جماعية مع أصدقائك.' : 'Upload a chapter from Owner CMS to start a group Read-Along.'}</p>
          </div>`;
        return;
      }

      if (!raPickerSelectedMangaId || !worksWithCh.some(w => w.id === raPickerSelectedMangaId)) {
        raPickerSelectedMangaId = worksWithCh[0].id;
      }
      const chapters = await idbGetChaptersByManga(raPickerSelectedMangaId);
      const selWork = worksWithCh.find(w => w.id === raPickerSelectedMangaId);

      body.innerHTML = `
        <div class="space-y-2">
          <label class="text-[11px] font-extrabold text-zinc-400 block">${isAr ? '1. اختر المانجا أو المانهوا:' : '1. Choose Manga / Manhwa:'}</label>
          <div class="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto pe-1">
            ${worksWithCh.map(w => {
              const active = w.id === raPickerSelectedMangaId;
              return `
                <button type="button" data-arg="${escapeHTML(w.id)}" onclick="selectReadAlongManga(this.dataset.arg)" class="p-2 rounded-xl border text-start flex items-center gap-2 transition active:scale-[0.98] ${active ? 'bg-sky-500/20 border-sky-400/60 text-white' : 'bg-[#0a0b0f] border-white/10 text-zinc-300 hover:border-white/25'}">
                  <div class="w-8 h-11 rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(w)}</div>
                  <div class="min-w-0 flex-1">
                    <p class="text-[11px] font-extrabold truncate">${escapeHTML(loc(w.title))}</p>
                    <p class="text-[10px] text-zinc-400 font-latin">${w.realChaptersCount} ${t('chapters')}</p>
                  </div>
                </button>`;
            }).join('')}
          </div>
        </div>
        <div class="space-y-2 pt-2 border-t border-white/[0.08]">
          <label class="text-[11px] font-extrabold text-zinc-400 block">${isAr ? `2. اختر الفصل (${selWork ? escapeHTML(loc(selWork.title)) : ''}):` : '2. Choose Chapter:'}</label>
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pe-1">
            ${chapters.map(ch => `
              <button type="button" data-group-id="${escapeHTML(raPickerGroupId)}" data-manga-id="${escapeHTML(raPickerSelectedMangaId)}" data-chapter-id="${escapeHTML(ch.id)}" onclick="launchGroupReadAlong(this.dataset.groupId, this.dataset.mangaId, this.dataset.chapterId)" class="px-3 py-2.5 rounded-xl bg-[#181b25] hover:bg-sky-600 border border-white/10 hover:border-transparent text-xs font-extrabold text-white text-start flex items-center justify-between gap-1 active:scale-95 transition">
                <span class="truncate">📖 ${t('chapter')} ${escapeHTML(ch.number)}</span>
                <span class="text-[9.5px] opacity-80 font-latin">${ch.lang === 'en' ? 'EN' : 'AR'}</span>
              </button>`).join('')}
          </div>
        </div>`;
    }

    async function pushReadAlongState(groupId, raObj) {
      if (!groupId) return false;
      const prevRa = state.groups[groupId] ? state.groups[groupId].readAlong : null;
      const isEnding = raObj && raObj.active === false;
      if (!canManageGroupSession(groupId, prevRa, !isEnding)) {
        showToast(state.lang === 'ar' ? 'التحكم في القراءة الجماعية محصور بالمضيف أو مشرف المجموعة فقط' : 'Only the host or group admin can control this Read-Along', 'danger');
        return false;
      }
      if (state.groups[groupId]) state.groups[groupId].readAlong = raObj;
      saveState();
      if (fb.ready && fb.db && fb.fsMod && fb.user && !fb.user.isAnonymous) {
        try {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('OFFLINE');
          await withCloudTimeout(
            fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'groups', groupId), { readAlong: raObj, updatedAt: Date.now() }, { merge: true }),
            7000
          );
        } catch (err) {
          if (state.groups[groupId]) state.groups[groupId].readAlong = prevRa;
          saveState();
          if (isSocialHubOpen()) renderSocialHubBody();
          const isOffline = Boolean(err && (err.message === 'OFFLINE' || err.message === 'CLOUD_TIMEOUT'));
          if (!isOffline) logSiteError('ReadAlong Sync', (err && (err.code || err.message)) || 'Failed to sync Read-Along');
          showToast(
            isOffline
              ? (state.lang === 'ar' ? 'لا يوجد اتصال بالإنترنت — تعذرت مزامنة القراءة الجماعية' : 'No internet connection — Read-Along sync failed')
              : (state.lang === 'ar' ? 'تعذرت مزامنة القراءة الجماعية مع السحابة — تحقق من اتصالك أو صلاحيتك' : 'Failed to sync Read-Along to cloud'),
            'danger'
          );
          return false;
        }
      }
      return true;
    }

    async function launchGroupReadAlong(groupId, mangaId, chapterId) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لبدء قراءة جماعية.', 'Sign in with a verified account to start a Read-Along.')) return;
      const me = getActiveUser();
      if (!me) return;
      const work = getAllManga().find(w => w.id === mangaId);
      const chapters = await idbGetChaptersByManga(mangaId);
      const ch = chapters.find(c => c.id === chapterId);
      if (!work || !ch) return;

      // Mutually exclusive: close any active video Watch Party first so mobile layout stays clean
      if (state.groups[groupId] && state.groups[groupId].watchParty && state.groups[groupId].watchParty.active) {
        destroyWatchPartyMedia();
        await pushWatchPartyState(groupId, { active: false, updatedAt: Date.now() });
      }

      const totalPages = (ch.pages && ch.pages.length) ? ch.pages.length : Number(ch.pagesCount || 1);
      const raObj = {
        active: true,
        mangaId,
        mangaTitle: loc(work.title),
        chapterId: ch.id,
        chapterNumber: ch.number,
        page: 1,
        totalPages,
        hostUid: me.uid,
        hostName: me.name,
        hostOnly: true, // Default ON to prevent multi-user page race conditions!
        updatedAt: Date.now()
      };
      raCollapsed = false;
      closeReadAlongPicker();
      const ok = await pushReadAlongState(groupId, raObj);
      if (!ok) return;
      await sendSocialMessage(null, {
        roomType: 'group',
        roomId: groupId,
        text: state.lang === 'ar'
          ? `📖 بدأ قراءة جماعية: ${loc(work.title)} — الفصل ${ch.number}`
          : `📖 Started Read-Along: ${loc(work.title)} — Chapter ${ch.number}`
      });
      renderSocialHubBody();
    }

    async function endGroupReadAlong(groupId) {
      const curRa = state.groups[groupId] && state.groups[groupId].readAlong;
      if (!canManageGroupSession(groupId, curRa, false)) {
        showToast(state.lang === 'ar' ? 'فقط المضيف أو منشئ المجموعة يمكنه إنهاء القراءة الجماعية' : 'Only the Read-Along host or group creator can end it', 'danger');
        return;
      }
      raLoadedChapterKey = '';
      raLoadedPages = [];
      const ok = await pushReadAlongState(groupId, { active: false, updatedAt: Date.now() });
      if (!ok) return;
      if (isSocialHubOpen()) renderSocialHubBody();
      showToast(state.lang === 'ar' ? 'تم إنهاء جلسة القراءة الجماعية' : 'Read-Along ended');
    }

    function toggleReadAlongCollapse() {
      raCollapsed = !raCollapsed;
      document.getElementById('ra-page-stage')?.classList.toggle('hidden', raCollapsed);
      const btn = document.getElementById('ra-collapse-btn');
      if (btn) btn.textContent = raCollapsed ? (state.lang === 'ar' ? 'إظهار' : 'Show') : (state.lang === 'ar' ? 'طيّ' : 'Hide');
    }

    function toggleReadAlongTall() {
      raTallMode = !raTallMode;
      document.getElementById('ra-page-stage')?.classList.toggle('is-tall', raTallMode);
    }

    async function toggleReadAlongHostOnly(groupId) {
      const me = getActiveUser();
      const g = state.groups[groupId];
      if (!g || !g.readAlong || !g.readAlong.active || !me || g.readAlong.hostUid !== me.uid) return;
      const nextLock = !g.readAlong.hostOnly;
      const nextRa = Object.assign({}, g.readAlong, { hostOnly: nextLock, updatedAt: Date.now() });
      const ok = await pushReadAlongState(groupId, nextRa);
      if (!ok) return;
      syncReadAlongRemoteState(groupId, nextRa);
      showToast(nextLock
        ? (state.lang === 'ar' ? '🔒 تقليب الصفحات محصور بالمضيف فقط' : '🔒 Host-only page control enabled')
        : (state.lang === 'ar' ? '🔓 يمكن لجميع الأعضاء تقليب الصفحات' : '🔓 Everyone can flip pages'));
    }

    async function stepReadAlongPage(groupId, delta) {
      const g = state.groups[groupId];
      const me = getActiveUser();
      if (!g || !g.readAlong || !g.readAlong.active) return;
      if (g.readAlong.hostOnly && (!me || g.readAlong.hostUid !== me.uid)) {
        showToast(state.lang === 'ar' ? '🔒 المضيف فقط يقلب الصفحات حالياً' : '🔒 Host-only page control is ON', 'danger');
        return;
      }
      const now = Date.now();
      if (now - raLastPushTs < 350) return; // Anti-spam Firestore throttle
      raLastPushTs = now;
      const total = Math.max(1, raLoadedPages.length || Number(g.readAlong.totalPages || 1));
      const nextPg = Math.max(1, Math.min(total, Number(g.readAlong.page || 1) + delta));
      if (nextPg === Number(g.readAlong.page || 1)) return;
      const nextRa = Object.assign({}, g.readAlong, { page: nextPg, totalPages: total, updatedAt: now });
      syncReadAlongRemoteState(groupId, nextRa);
      await pushReadAlongState(groupId, nextRa);
    }

    function spawnFloatingRaReaction(emoji, senderName) {
      const layer = document.getElementById('ra-reactions-layer');
      if (!layer || !emoji) return;
      for (let i = 0; i < 2; i++) {
        const pill = document.createElement('div');
        pill.className = 'wp-float-pill';
        pill.style.left = (12 + Math.floor(Math.random() * 72)) + '%';
        pill.style.animationDelay = (i * 0.16) + 's';
        pill.innerHTML = `<span class="text-base leading-none">${escapeHTML(emoji)}</span>${i === 0 && senderName ? `<span class="max-w-[76px] truncate opacity-90">${escapeHTML(senderName)}</span>` : ''}`;
        layer.appendChild(pill);
        setTimeout(() => pill.remove(), 2600);
      }
    }

    async function sendReadAlongReaction(groupId, emoji) {
      const me = getActiveUser();
      const g = state.groups[groupId];
      const myUid = getCurrentUid();
      if (!g || !g.readAlong || !g.readAlong.active || !myUid) return;
      const sender = me ? me.name : 'SAYRØ';
      const rObj = { id: 'rar_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5), uid: myUid, emoji, sender, ts: Date.now() };
      raLastShownReactionId = rObj.id;
      spawnFloatingRaReaction(emoji, sender);
      g.readAlong = Object.assign({}, g.readAlong, { lastReaction: rObj });
      if (fb.ready && fb.db && fb.fsMod) {
        try {
          await fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'groups', groupId), { 'readAlong.lastReaction': rObj });
        } catch (err) {
          logSiteError('RA Reaction', (err && (err.code || err.message)) || 'Reaction failed');
        }
      }
    }

    function renderReadAlongTheaterShellHTML(groupId, ra, raKey, isAr) {
      const me = getActiveUser();
      const isHost = Boolean(me && ra && ra.hostUid === me.uid);
      const canEnd = canManageGroupSession(groupId, ra, false);
      const hostOnly = Boolean(ra.hostOnly);
      return `
        <div id="ra-theater-shell" data-ra-key="${escapeHTML(raKey)}" class="shrink-0 border-b border-white/15 bg-[#07080d]">
          <div class="px-3 py-2 space-y-2 bg-gradient-to-r from-sky-600/20 via-[#12141c] to-violet-600/20 border-b border-white/[0.08]">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0 flex-1">
                <span class="w-2 h-2 rounded-full bg-sky-400 animate-pulse shrink-0"></span>
                <div class="min-w-0">
                  <p class="text-[11.5px] font-extrabold text-white truncate">📖 ${escapeHTML(ra.mangaTitle || 'Read-Along')} — ${t('chapter')} ${escapeHTML(ra.chapterNumber || 1)}</p>
                  <p id="ra-sync-status" class="text-[10px] text-zinc-400 truncate">${isAr ? `بواسطة ${escapeHTML(ra.hostName || '')} • ${hostOnly ? '🔒 تحكم المضيف' : 'متزامن'}` : `Hosted by ${escapeHTML(ra.hostName || '')} • ${hostOnly ? '🔒 Host Control' : 'Synced'}`}</p>
                </div>
              </div>
              ${canEnd ? `
                <button type="button" data-arg="${escapeHTML(groupId)}" onclick="sayroHaptic(10);endGroupReadAlong(this.dataset.arg)" class="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-[10.5px] font-extrabold shadow shrink-0 flex items-center gap-1 active:scale-95 transition">
                  <span>✕</span><span>${isAr ? 'إنهاء القراءة' : 'End Session'}</span>
                </button>` : ''}
            </div>
            <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5 text-[10px]">
              <button type="button" data-group-id="${escapeHTML(groupId)}" onclick="stepReadAlongPage(this.dataset.groupId, -1)" class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white font-extrabold shrink-0 active:scale-95">‹</button>
              <span id="ra-page-badge" class="px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-200 font-extrabold font-latin shrink-0">${Number(ra.page || 1)} / ${Number(ra.totalPages || 1)}</span>
              <button type="button" data-group-id="${escapeHTML(groupId)}" onclick="stepReadAlongPage(this.dataset.groupId, 1)" class="px-2.5 py-1 rounded-lg accent-bg text-white font-extrabold shrink-0 active:scale-95">›</button>
              ${isHost ? `<button type="button" id="ra-hostlock-btn" data-arg="${escapeHTML(groupId)}" onclick="toggleReadAlongHostOnly(this.dataset.arg)" class="px-2 py-1 rounded-lg border font-bold shrink-0 active:scale-95 ${hostOnly ? 'bg-amber-500/25 border-amber-400/50 text-amber-200' : 'bg-white/10 border-white/10 text-zinc-300'}">${hostOnly ? '🔒' : '🔓'}</button>` : ''}
              <button type="button" onclick="toggleReadAlongTall()" title="${isAr ? 'تكبير / تصغير' : 'Resize'}" class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 font-bold shrink-0 active:scale-95">↕</button>
              <button type="button" id="ra-collapse-btn" onclick="toggleReadAlongCollapse()" class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 font-bold shrink-0 active:scale-95">${raCollapsed ? (isAr ? 'إظهار' : 'Show') : (isAr ? 'طيّ' : 'Hide')}</button>
            </div>
          </div>
          <div id="ra-page-stage" class="${raCollapsed ? 'hidden' : ''} ${raTallMode ? 'is-tall' : ''}">
            <div id="ra-page-mount" class="w-full min-h-[170px] flex items-center justify-center p-2"></div>
            <div id="ra-reactions-layer"></div>
          </div>
          <div class="px-3 py-1.5 bg-[#0b0d14] border-t border-white/[0.06] flex items-center justify-between gap-2">
            <span class="text-[10px] font-bold text-zinc-500 truncate">${isAr ? 'تفاعل حي فوق الصفحة:' : 'Live panel reactions:'}</span>
            <div class="flex items-center gap-1 shrink-0">
              ${WP_LIVE_REACTIONS.map(em => `<button type="button" data-group-id="${escapeHTML(groupId)}" data-emoji="${escapeHTML(em)}" onclick="sendReadAlongReaction(this.dataset.groupId, this.dataset.emoji)" class="w-8 h-7 rounded-full bg-white/[0.06] hover:bg-white/15 active:scale-125 text-sm flex items-center justify-center transition">${em}</button>`).join('')}
            </div>
          </div>
        </div>`;
    }

    async function mountReadAlongChapter(groupId, ra) {
      const mount = document.getElementById('ra-page-mount');
      if (!mount || !ra || !ra.active) return;
      const key = `${ra.mangaId}:${ra.chapterId}`;
      if (raLoadedChapterKey !== key || !raLoadedPages.length) {
        mount.innerHTML = `<div class="py-8 flex flex-col items-center gap-2 text-xs text-zinc-400"><div class="w-6 h-6 rounded-full border-2 border-white/20 border-t-sky-400 animate-spin"></div><span>${state.lang === 'ar' ? 'جاري تحميل صفحات الفصل...' : 'Loading chapter pages...'}</span></div>`;
        const chapters = await idbGetChaptersByManga(ra.mangaId);
        let ch = chapters.find(c => c.id === ra.chapterId);
        if (ch && ch.chunked && (!ch.pages || !ch.pages.length)) {
          const loaded = await fetchCloudChapterPages(ch.id);
          if (loaded.length) {
            ch = Object.assign({}, ch, { pages: loaded });
            await idbPut('chapters', ch);
          }
        } else if (!ch) {
          const loaded = await fetchCloudChapterPages(ra.chapterId);
          if (loaded.length) ch = { id: ra.chapterId, mangaId: ra.mangaId, number: ra.chapterNumber, pages: loaded };
        }
        raLoadedPages = (ch && Array.isArray(ch.pages)) ? ch.pages : [];
        raLoadedChapterKey = key;
      }
      renderReadAlongCurrentPage(ra);
    }

    function renderReadAlongCurrentPage(ra) {
      const mount = document.getElementById('ra-page-mount');
      if (!mount) return;
      if (!raLoadedPages.length) {
        mount.innerHTML = `<div class="py-8 px-4 text-center text-xs text-zinc-400">${state.lang === 'ar' ? 'تعذر تحميل صفحات هذا الفصل — تأكد من رفعه سحابياً' : 'Chapter pages unavailable locally or in cloud'}</div>`;
        return;
      }
      const pg = Math.max(1, Math.min(raLoadedPages.length, Number(ra.page || 1)));
      const src = sanitizeURL(raLoadedPages[pg - 1]);
      const existingImg = document.getElementById('ra-active-img');
      if (existingImg && existingImg.dataset.pg === String(pg)) return; // Zero flicker!
      mount.innerHTML = src
        ? `<img id="ra-active-img" data-pg="${pg}" src="${src}" alt="Page ${pg}" referrerpolicy="no-referrer" decoding="async" onerror="if(!this.dataset.retried){this.dataset.retried='1';this.referrerPolicy='origin';this.src=this.src;}" class="rounded-lg shadow-2xl" />`
        : `<div class="py-8 text-xs text-zinc-500">Page ${pg}</div>`;
      const stage = document.getElementById('ra-page-stage');
      if (stage) stage.scrollTop = 0;
      const badge = document.getElementById('ra-page-badge');
      if (badge) badge.textContent = `${pg} / ${raLoadedPages.length}`;
    }

    function syncReadAlongRemoteState(groupId, ra) {
      if (!ra || !ra.active) return;
      if (ra.lastReaction && ra.lastReaction.id && ra.lastReaction.id !== raLastShownReactionId && (Date.now() - Number(ra.lastReaction.ts || 0)) < 9000) {
        raLastShownReactionId = ra.lastReaction.id;
        spawnFloatingRaReaction(ra.lastReaction.emoji, ra.lastReaction.sender || '');
      }
      const statusEl = document.getElementById('ra-sync-status');
      if (statusEl) {
        statusEl.textContent = state.lang === 'ar'
          ? `بواسطة ${ra.hostName || ''} • ${ra.hostOnly ? '🔒 تحكم المضيف' : 'متزامن'}`
          : `Hosted by ${ra.hostName || ''} • ${ra.hostOnly ? '🔒 Host Control' : 'Synced'}`;
      }
      const lockBtn = document.getElementById('ra-hostlock-btn');
      if (lockBtn) lockBtn.textContent = ra.hostOnly ? '🔒' : '🔓';
      renderReadAlongCurrentPage(ra);
    }

    // ---- B. GROUP WATCH PARTY POLL (1-Vote-Per-UID Anti-Stuffing + 1-Click Launch Winner) ----
    let gpModalGroupId = null;
    let gpSelectedIds = [];
    let gpCollapsed = false;

    let gpSearchQuery = '';

    function onGroupPollSearchInput(val) {
      gpSearchQuery = val || '';
      renderGroupPollListOnly();
    }

    function openGroupPollModal(groupId) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لإنشاء تصويت جماعي.', 'Sign in with a verified account to create a group poll.')) return;
      gpModalGroupId = groupId;
      gpSelectedIds = [];
      gpSearchQuery = '';
      document.getElementById('group-poll-modal')?.classList.remove('hidden');
      lockBodyScroll();
      renderGroupPollModal();
    }

    function closeGroupPollModal() {
      document.getElementById('group-poll-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    function togglePollCandidate(animeId) {
      if (gpSelectedIds.includes(animeId)) {
        gpSelectedIds = gpSelectedIds.filter(x => x !== animeId);
      } else {
        if (gpSelectedIds.length >= 4) {
          showToast(state.lang === 'ar' ? 'الحد الأقصى 4 خيارات للتصويت' : 'Max 4 poll options', 'danger');
          return;
        }
        gpSelectedIds.push(animeId);
      }
      renderGroupPollListOnly();
    }

    function renderGroupPollListOnly() {
      const listEl = document.getElementById('gp-anime-list');
      const cntEl = document.getElementById('gp-selected-cnt');
      const launchBtn = document.getElementById('gp-launch-btn');
      if (cntEl) cntEl.textContent = `${gpSelectedIds.length} / 4`;
      if (launchBtn) launchBtn.disabled = gpSelectedIds.length < 2;
      if (!listEl) return;
      const isAr = state.lang === 'ar';
      const q = (gpSearchQuery || '').trim();
      const allAnimes = getAllManga()
        .filter(w => w.format === 'anime')
        .sort((a, b) => (gpSelectedIds.includes(b.id) ? 1 : 0) - (gpSelectedIds.includes(a.id) ? 1 : 0) || (b.realChaptersCount > 0 ? 1 : 0) - (a.realChaptersCount > 0 ? 1 : 0) || (b.pop || 0) - (a.pop || 0));
      const animes = (q ? sortSearchMatchesSmart(allAnimes.filter(a => smartMatches(a, q)), q) : allAnimes).slice(0, 40);
      if (!animes.length) {
        listEl.innerHTML = `<p class="text-center text-[11px] text-zinc-400 py-5">${isAr ? 'لا يوجد أنمي مطابق' : 'No matching anime'}</p>`;
        return;
      }
      listEl.innerHTML = animes.map(a => {
        const sel = gpSelectedIds.includes(a.id);
        const epCnt = Number(a.realChaptersCount || 0);
        return `
          <button type="button" data-arg="${escapeHTML(a.id)}" onclick="togglePollCandidate(this.dataset.arg)" class="p-2 rounded-xl border text-start flex items-center justify-between gap-2.5 transition active:scale-[0.99] ${sel ? 'accent-soft-bg accent-border text-white' : 'bg-[#0a0b0f] border-white/10 text-zinc-300 hover:border-white/25'}">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-8 h-11 rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(a)}</div>
              <div class="min-w-0">
                <p class="text-xs font-extrabold truncate">${escapeHTML(loc(a.title))}</p>
                <p class="text-[10px] ${epCnt > 0 ? 'text-emerald-400 font-bold' : 'text-zinc-500'} font-latin">${epCnt > 0 ? `✓ ${epCnt} ${t('episodes')}` : (isAr ? 'بدون حلقات' : 'No episodes')}</p>
              </div>
            </div>
            <span class="w-6 h-6 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${sel ? 'accent-bg text-white' : 'bg-white/[0.06] text-zinc-500'}">${sel ? '✓' : '+'}</span>
          </button>`;
      }).join('');
    }

    function renderGroupPollModal() {
      const body = document.getElementById('gp-modal-body');
      if (!body) return;
      const isAr = state.lang === 'ar';
      body.innerHTML = `
        <div class="space-y-2">
          <label class="text-[11px] font-extrabold text-zinc-400 block">${isAr ? 'عنوان التصويت:' : 'Poll Question:'}</label>
          <input id="gp-question-inp" type="text" maxlength="90" value="${isAr ? 'وش نتابع الليلة في المشاهدة الجماعية؟ 🍿' : 'What should we watch tonight? 🍿'}" class="w-full bg-[#0a0b0f] border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none" />
        </div>
        <div class="space-y-2">
          <div class="flex items-center justify-between text-[11px]">
            <span class="font-extrabold text-zinc-400">${isAr ? 'اختر 2 إلى 4 أنميات:' : 'Pick 2–4 Anime:'}</span>
            <span id="gp-selected-cnt" class="accent-text font-extrabold font-latin">${gpSelectedIds.length} / 4</span>
          </div>
          <input id="gp-anime-search" type="text" value="${escapeHTML(gpSearchQuery)}" oninput="onGroupPollSearchInput(this.value)" placeholder="${escapeHTML(isAr ? '🔍 ابحث باسم الأنمي...' : '🔍 Search anime name...')}" class="w-full bg-[#0a0b0f] border border-white/15 focus:border-white/35 rounded-xl px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none" />
          <div id="gp-anime-list" class="grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto pe-1"></div>
        </div>
        <button type="button" id="gp-launch-btn" onclick="launchGroupPoll()" ${gpSelectedIds.length < 2 ? 'disabled' : ''} class="w-full py-2.5 rounded-xl accent-bg text-white text-xs sm:text-sm font-extrabold active:scale-95 disabled:opacity-40">📊 ${isAr ? 'نشر التصويت في المجموعة' : 'Post Poll in Group'}</button>`;
      renderGroupPollListOnly();
    }

    async function pushGroupPollState(groupId, pollObj) {
      if (!groupId) return false;
      const prevPoll = state.groups[groupId] ? state.groups[groupId].activePoll : null;
      if (state.groups[groupId]) state.groups[groupId].activePoll = pollObj;
      saveState();
      if (fb.ready && fb.db && fb.fsMod && fb.user && !fb.user.isAnonymous) {
        try {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('OFFLINE');
          await withCloudTimeout(
            fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'groups', groupId), { activePoll: pollObj, updatedAt: Date.now() }, { merge: true }),
            7000
          );
        } catch (err) {
          if (state.groups[groupId]) state.groups[groupId].activePoll = prevPoll;
          saveState();
          if (isSocialHubOpen()) renderSocialHubBody();
          const isOffline = Boolean(err && (err.message === 'OFFLINE' || err.message === 'CLOUD_TIMEOUT'));
          if (!isOffline) logSiteError('Group Poll Sync', (err && (err.code || err.message)) || 'Failed to sync poll');
          showToast(
            isOffline
              ? (state.lang === 'ar' ? 'لا يوجد اتصال بالإنترنت — تعذرت مزامنة التصويت' : 'No internet connection — poll sync failed')
              : (state.lang === 'ar' ? 'تعذرت مزامنة التصويت مع السحابة — حاول مجدداً' : 'Failed to sync group poll'),
            'danger'
          );
          return false;
        }
      }
      return true;
    }

    async function launchGroupPoll() {
      const me = getActiveUser();
      if (!me || !gpModalGroupId || gpSelectedIds.length < 2) return;
      const qTxt = (document.getElementById('gp-question-inp')?.value || '').trim() || (state.lang === 'ar' ? 'تصويت السهرة 🍿' : 'Watch Party Poll 🍿');
      const all = getAllManga();
      const options = gpSelectedIds.map(id => {
        const w = all.find(x => x.id === id);
        return { animeId: id, title: w ? loc(w.title) : id };
      });
      const pollObj = {
        active: true,
        id: 'poll_' + Date.now(),
        question: qTxt,
        options,
        votes: {},
        creatorUid: me.uid,
        creatorName: me.name,
        createdAt: Date.now()
      };
      gpCollapsed = false;
      const gId = gpModalGroupId;
      closeGroupPollModal();
      await pushGroupPollState(gId, pollObj);
      await sendSocialMessage(null, {
        roomType: 'group',
        roomId: gId,
        text: `📊 ${qTxt}`
      });
      if (isSocialHubOpen()) renderSocialHubBody();
    }

    async function voteGroupPoll(groupId, optionIdx) {
      const me = getActiveUser();
      const g = state.groups[groupId];
      if (!me || !g || !g.activePoll || !g.activePoll.active) return;
      const prevPoll = Object.assign({}, g.activePoll, { votes: Object.assign({}, g.activePoll.votes || {}) });
      const optNum = Number(optionIdx);
      const localVotes = Object.assign({}, prevPoll.votes, { [me.uid]: optNum });
      const nextPoll = Object.assign({}, prevPoll, { votes: localVotes });
      g.activePoll = nextPoll;
      saveState();
      const slot = document.getElementById('sh-group-poll-slot');
      if (slot) slot.innerHTML = renderGroupPollCardHTML(groupId, nextPoll, state.lang === 'ar');

      if (fb.ready && fb.db && fb.fsMod && fb.user && !fb.user.isAnonymous && typeof fb.fsMod.runTransaction === 'function') {
        try {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('OFFLINE');
          const grpRef = fb.fsMod.doc(fb.db, 'groups', groupId);
          let syncedPoll = null;
          await withCloudTimeout(
            fb.fsMod.runTransaction(fb.db, async (tx) => {
              const snap = await tx.get(grpRef);
              if (!snap.exists()) throw new Error('GROUP_NOT_FOUND');
              const data = snap.data() || {};
              const remotePoll = data.activePoll;
              if (!remotePoll || !remotePoll.active) throw new Error('POLL_CLOSED');
              const mergedVotes = Object.assign({}, remotePoll.votes || {}, { [getCurrentUid()]: optNum });
              syncedPoll = Object.assign({}, remotePoll, { votes: mergedVotes });
              tx.update(grpRef, { activePoll: syncedPoll, updatedAt: Date.now() });
            }),
            7000
          );
          if (syncedPoll) {
            g.activePoll = syncedPoll;
            saveState();
            const slotAfter = document.getElementById('sh-group-poll-slot');
            if (slotAfter) slotAfter.innerHTML = renderGroupPollCardHTML(groupId, syncedPoll, state.lang === 'ar');
          }
        } catch (err) {
          g.activePoll = prevPoll;
          saveState();
          const slotRollback = document.getElementById('sh-group-poll-slot');
          if (slotRollback) slotRollback.innerHTML = prevPoll.active ? renderGroupPollCardHTML(groupId, prevPoll, state.lang === 'ar') : '';
          const isOffline = Boolean(err && (err.message === 'OFFLINE' || err.message === 'CLOUD_TIMEOUT'));
          if (!isOffline) logSiteError('Group Poll Vote', (err && (err.code || err.message)) || 'Failed to save poll vote');
          showToast(
            isOffline
              ? (state.lang === 'ar' ? 'لا يوجد اتصال بالإنترنت — لم يُحفظ صوتك' : 'No internet — vote not saved')
              : (state.lang === 'ar' ? 'تعذر حفظ صوتك في التصويت — حاول مجدداً' : 'Failed to save your vote'),
            'danger'
          );
        }
      }
    }

    async function closeGroupPoll(groupId) {
      await pushGroupPollState(groupId, { active: false, updatedAt: Date.now() });
      const slot = document.getElementById('sh-group-poll-slot');
      if (slot) slot.innerHTML = '';
    }

    function toggleGroupPollCollapse(groupId) {
      gpCollapsed = !gpCollapsed;
      const g = state.groups[groupId];
      const slot = document.getElementById('sh-group-poll-slot');
      if (slot && g && g.activePoll) slot.innerHTML = renderGroupPollCardHTML(groupId, g.activePoll, state.lang === 'ar');
    }

    async function launchWinningPollAnime(groupId) {
      const g = state.groups[groupId];
      if (!g || !g.activePoll || !g.activePoll.active) return;
      const opts = g.activePoll.options || [];
      const votes = g.activePoll.votes || {};
      const counts = opts.map((_, i) => Object.values(votes).filter(v => Number(v) === i).length);
      let winIdx = 0;
      for (let i = 1; i < counts.length; i++) { if (counts[i] > counts[winIdx]) winIdx = i; }
      const winner = opts[winIdx];
      if (!winner) return;
      await loadAnimeEpisodesFromCloud(winner.animeId);
      const eps = ((state.animeEpisodes && state.animeEpisodes[winner.animeId]) || []).slice().sort((a, b) => Number(a.number) - Number(b.number));
      if (!eps.length) {
        showToast(state.lang === 'ar' ? `الفائز «${winner.title}» لا يحتوي على حلقات مرفوعة بعد` : `Winner "${winner.title}" has no episodes uploaded yet`, 'danger');
        return;
      }
      await closeGroupPoll(groupId);
      if (eps.length === 1) {
        await launchGroupWatchParty(groupId, winner.animeId, eps[0].id);
      } else {
        openWatchPartyPicker(groupId);
        selectWatchPartyAnime(winner.animeId);
      }
    }

    function renderGroupPollCardHTML(groupId, poll, isAr) {
      if (!poll || !poll.active) return '';
      const me = getActiveUser();
      const myVote = (me && poll.votes && poll.votes[me.uid] !== undefined) ? Number(poll.votes[me.uid]) : -1;
      const opts = Array.isArray(poll.options) ? poll.options : [];
      const allVotes = Object.values(poll.votes || {});
      const totalVotes = allVotes.length;
      const counts = opts.map((_, i) => allVotes.filter(v => Number(v) === i).length);
      const maxVotes = Math.max(0, ...counts);

      return `
        <div class="px-3 py-2.5 bg-[#0e111b] border-b border-white/10 space-y-2">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-sm shrink-0">📊</span>
              <div class="min-w-0">
                <p class="text-[11.5px] font-extrabold text-white truncate">${escapeHTML(poll.question || '')}</p>
                <p class="text-[10px] text-zinc-400 font-latin">${totalVotes} ${isAr ? 'صوت' : 'votes'} • ${escapeHTML(poll.creatorName || '')}</p>
              </div>
            </div>
            <div class="flex items-center gap-1 shrink-0 text-[10px]">
              ${totalVotes > 0 ? `<button type="button" data-arg="${escapeHTML(groupId)}" onclick="launchWinningPollAnime(this.dataset.arg)" class="px-2.5 py-1 rounded-lg accent-bg text-white font-extrabold active:scale-95">🎬 ${isAr ? 'تشغيل الفائز' : 'Play Winner'}</button>` : ''}
              <button type="button" data-arg="${escapeHTML(groupId)}" onclick="toggleGroupPollCollapse(this.dataset.arg)" class="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 font-bold">${gpCollapsed ? (isAr ? 'فتح' : 'Open') : (isAr ? 'طيّ' : 'Hide')}</button>
              <button type="button" data-arg="${escapeHTML(groupId)}" onclick="closeGroupPoll(this.dataset.arg)" class="px-2 py-1 rounded-lg bg-rose-500/20 text-rose-300 font-bold">✕</button>
            </div>
          </div>
          ${gpCollapsed ? '' : `
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              ${opts.map((opt, idx) => {
                const c = counts[idx] || 0;
                const pct = totalVotes ? Math.round((c / totalVotes) * 100) : 0;
                const picked = myVote === idx;
                const leading = maxVotes > 0 && c === maxVotes;
                return `
                  <button type="button" data-group-id="${escapeHTML(groupId)}" data-idx="${idx}" onclick="voteGroupPoll(this.dataset.groupId, Number(this.dataset.idx))" class="poll-opt-btn w-full px-3 py-2 rounded-xl border text-start flex items-center justify-between gap-2 active:scale-[0.99] ${picked ? 'border-white/40 bg-[#181c2b]' : 'border-white/10 bg-[#121521] hover:border-white/25'}">
                    <div class="poll-opt-fill ${leading ? 'accent-soft-bg' : 'bg-white/[0.06]'}" style="width:${pct}%"></div>
                    <span class="relative z-10 text-[11px] font-extrabold text-white truncate">${picked ? '✓ ' : ''}${escapeHTML(opt.title)}</span>
                    <span class="relative z-10 text-[10px] font-extrabold font-latin ${leading ? 'accent-text' : 'text-zinc-400'} shrink-0">${pct}% (${c})</span>
                  </button>`;
              }).join('')}
            </div>`}
        </div>`;
    }

    // ---- C. SMART SLEEP TIMER (Drift-Free Timestamp, Pauses Both Anime & Watch Party) ----
    let sleepTimerEndsAt = 0;
    let sleepTimerInterval = null;

    function getSleepTimerStatusLabel(isAr) {
      if (sleepTimerEndsAt <= Date.now()) return isAr ? 'غير مفعّل' : 'Off';
      const remSec = Math.max(0, Math.ceil((sleepTimerEndsAt - Date.now()) / 1000));
      const m = Math.floor(remSec / 60);
      const s = remSec % 60;
      const clock = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      return isAr ? `سيتوقف التشغيل خلال ${clock}` : `Pausing playback in ${clock}`;
    }

    function setSleepTimer(minutes) {
      clearInterval(sleepTimerInterval);
      sleepTimerInterval = null;
      const mins = Number(minutes) || 0;
      if (mins <= 0) {
        sleepTimerEndsAt = 0;
        showToast(state.lang === 'ar' ? 'تم إلغاء مؤقّت النوم' : 'Sleep timer cancelled');
      } else {
        sleepTimerEndsAt = Date.now() + mins * 60 * 1000;
        showToast(state.lang === 'ar' ? `🌙 تم ضبط مؤقّت النوم على ${mins} دقيقة` : `🌙 Sleep timer set for ${mins} min`);
        sleepTimerInterval = setInterval(checkSleepTimerTick, 1000);
      }
      const psEl = document.getElementById('ps-sleep-status');
      if (psEl) psEl.textContent = getSleepTimerStatusLabel(state.lang === 'ar');
      if (!document.getElementById('ap-settings-panel')?.classList.contains('hidden')) renderAnimePlayerSettingsPanel();
      if (!document.getElementById('profile-settings-overlay')?.classList.contains('hidden')) renderProfileSettingsMenu();
    }

    function cycleQuickSleepTimer() {
      const remMin = sleepTimerEndsAt > Date.now() ? Math.ceil((sleepTimerEndsAt - Date.now()) / 60000) : 0;
      if (remMin <= 0) setSleepTimer(30);
      else if (remMin <= 30) setSleepTimer(60);
      else setSleepTimer(0);
      if (isSocialHubOpen() && activeChatType === 'group') renderSocialHubBody();
    }

    function checkSleepTimerTick() {
      if (sleepTimerEndsAt <= 0) { clearInterval(sleepTimerInterval); sleepTimerInterval = null; return; }
      const psEl = document.getElementById('ps-sleep-status');
      if (psEl) psEl.textContent = getSleepTimerStatusLabel(state.lang === 'ar');
      if (Date.now() >= sleepTimerEndsAt) {
        sleepTimerEndsAt = 0;
        clearInterval(sleepTimerInterval);
        sleepTimerInterval = null;
        try { if (animePlayer.videoEl && !animePlayer.videoEl.paused) animePlayer.videoEl.pause(); } catch {}
        try { if (wpVideoEl && !wpVideoEl.paused) wpVideoEl.pause(); } catch {}
        cancelNextEpisodeCountdown();
        showToast(state.lang === 'ar' ? '🌙 انتهى مؤقّت النوم — تم إيقاف التشغيل تلقائياً. تصبح على خير!' : '🌙 Sleep timer finished — playback paused.');
        if (!document.getElementById('ap-settings-panel')?.classList.contains('hidden')) renderAnimePlayerSettingsPanel();
        if (!document.getElementById('profile-settings-overlay')?.classList.contains('hidden')) renderProfileSettingsMenu();
      }
    }

    // ---- D. WEEKLY AIRING SCHEDULE & RELEASE REMINDERS ----
    const DEFAULT_AIRING_SCHEDULE = [
      { workId: 'one-piece', day: 0, time: '09:00', noteAr: 'فصل جديد أسبوعياً', noteEn: 'Weekly new chapter' },
      { workId: 'chainsaw-man', day: 2, time: '18:00', noteAr: 'فصل جديد الثلاثاء', noteEn: 'Tuesday release' },
      { workId: 'omniscient-reader', day: 3, time: '17:00', noteAr: 'فصل مانهوا أسبوعي', noteEn: 'Weekly Manhwa update' },
      { workId: 'anime-solo-s2', day: 6, time: '19:30', noteAr: 'حلقة السبت', noteEn: 'Saturday episode' },
      { workId: 'tower-of-god', day: 1, time: '16:00', noteAr: 'فصل الاثنين', noteEn: 'Monday update' },
      { workId: 'eleceed', day: 2, time: '16:00', noteAr: 'فصل الثلاثاء', noteEn: 'Tuesday update' },
      { workId: 'tbate', day: 5, time: '20:00', noteAr: 'فصل الجمعة', noteEn: 'Friday release' },
      { workId: 'kingdom', day: 4, time: '15:00', noteAr: 'فصل الخميس', noteEn: 'Thursday chapter' }
    ];

    const WEEK_DAYS_META = [
      { d: 6, ar: 'السبت', en: 'Sat' },
      { d: 0, ar: 'الأحد', en: 'Sun' },
      { d: 1, ar: 'الاثنين', en: 'Mon' },
      { d: 2, ar: 'الثلاثاء', en: 'Tue' },
      { d: 3, ar: 'الأربعاء', en: 'Wed' },
      { d: 4, ar: 'الخميس', en: 'Thu' },
      { d: 5, ar: 'الجمعة', en: 'Fri' }
    ];

    let selectedScheduleDay = new Date().getDay();

    function getActiveAiringSchedule() {
      return (Array.isArray(state.airingSchedule) && state.airingSchedule.length)
        ? state.airingSchedule
        : DEFAULT_AIRING_SCHEDULE;
    }

    function computeReleaseCountdownLabel(dayNum, timeStr, isAr) {
      const now = new Date();
      const [hh, mm] = String(timeStr || '18:00').split(':').map(n => Number(n) || 0);
      const target = new Date(now);
      let diffDays = (Number(dayNum) - now.getDay() + 7) % 7;
      target.setDate(now.getDate() + diffDays);
      target.setHours(hh, mm, 0, 0);
      if (target.getTime() <= now.getTime()) {
        if (diffDays === 0) return isAr ? '🔥 صدر اليوم!' : '🔥 Out Today!';
        target.setDate(target.getDate() + 7);
      }
      const diffMs = target.getTime() - now.getTime();
      const d = Math.floor(diffMs / 86400000);
      const h = Math.floor((diffMs % 86400000) / 3600000);
      const m = Math.floor((diffMs % 3600000) / 60000);
      if (d === 0 && h === 0) return isAr ? `بعد ${m} د` : `in ${m}m`;
      if (d === 0) return isAr ? `بعد ${h} س ${m} د` : `in ${h}h ${m}m`;
      return isAr ? `بعد ${d} ي ${h} س` : `in ${d}d ${h}h`;
    }

    function openScheduleModal() {
      selectedScheduleDay = new Date().getDay();
      document.getElementById('schedule-modal')?.classList.remove('hidden');
      lockBodyScroll();
      renderScheduleModal();
    }

    function closeScheduleModal() {
      document.getElementById('schedule-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    function setScheduleDayTab(dayNum) {
      selectedScheduleDay = Number(dayNum);
      renderScheduleModal();
    }

    function toggleAiringReminder(workId) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لتفعيل تذكيرات مواعيد الإصدار.', 'Sign in with a verified account to enable release reminders.')) return;
      if (!state.airingReminders) state.airingReminders = {};
      if (state.airingReminders[workId]) {
        delete state.airingReminders[workId];
        showToast(state.lang === 'ar' ? 'تم إلغاء التذكير' : 'Reminder removed');
      } else {
        state.airingReminders[workId] = true;
        showToast(state.lang === 'ar' ? '🔔 سيتم تذكيرك فور يوم صدور الحلقة/الفصل' : '🔔 Release reminder enabled');
      }
      saveState(); syncUserCloudProfile();
      renderScheduleModal();
    }

    function checkDailyAiringReminders() {
      const todayKey = getTodayKey();
      const todayDay = new Date().getDay();
      const list = getActiveAiringSchedule().filter(item => Number(item.day) === todayDay);
      const all = getAllManga();
      if (!state.airingRemindedToday) state.airingRemindedToday = {};
      list.forEach(item => {
        if (!state.airingReminders || !state.airingReminders[item.workId]) return;
        const dedupeKey = `${todayKey}_${item.workId}`;
        if (state.airingRemindedToday[dedupeKey]) return;
        const w = all.find(x => x.id === item.workId);
        if (!w) return;
        state.airingRemindedToday[dedupeKey] = true;
        pushNotification({
          id: 'notif_rem_' + dedupeKey,
          kind: 'release',
          icon: '🔔',
          titleAr: `موعد صدور اليوم: ${loc(w.title, 'ar')}`,
          titleEn: `Releasing Today: ${loc(w.title, 'en')}`,
          bodyAr: `${item.noteAr || 'إصدار أسبوعي جديد'} • الساعة ${item.time || '18:00'}`,
          bodyEn: `${item.noteEn || 'Weekly release'} • at ${item.time || '18:00'}`,
          workId: w.id
        });
      });
    }

    function ownerAddScheduleItem() {
      if (!isCloudOwner()) return;
      const wId = document.getElementById('sch-owner-work')?.value;
      const day = Number(document.getElementById('sch-owner-day')?.value);
      const time = (document.getElementById('sch-owner-time')?.value || '18:00').trim();
      if (!wId) return;
      const cur = getActiveAiringSchedule().filter(x => x.workId !== wId);
      cur.push({ workId: wId, day, time, noteAr: 'تحديث أسبوعي', noteEn: 'Weekly update' });
      state.airingSchedule = cur;
      saveState(); scheduleOwnerCatalogSync();
      renderScheduleModal();
      showToast(state.lang === 'ar' ? '✓ تمت الإضافة لجدول الإصدارات ومزامنتها' : '✓ Added to schedule & synced');
    }

    function ownerRemoveScheduleItem(workId) {
      if (!isCloudOwner()) return;
      state.airingSchedule = getActiveAiringSchedule().filter(x => x.workId !== workId);
      saveState(); scheduleOwnerCatalogSync();
      renderScheduleModal();
    }

    function renderScheduleModal() {
      const body = document.getElementById('schedule-modal-body');
      if (!body) return;
      const isAr = state.lang === 'ar';
      const todayDay = new Date().getDay();
      const all = getAllManga();
      const schedule = getActiveAiringSchedule();
      const dayItems = schedule.filter(x => Number(x.day) === selectedScheduleDay);

      body.innerHTML = `
        <div class="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          ${WEEK_DAYS_META.map(dm => {
            const active = dm.d === selectedScheduleDay;
            const isToday = dm.d === todayDay;
            const cnt = schedule.filter(x => Number(x.day) === dm.d).length;
            return `
              <button type="button" onclick="setScheduleDayTab(${dm.d})" class="px-3 py-2 rounded-xl text-xs font-extrabold border shrink-0 transition active:scale-95 ${active ? 'accent-bg border-transparent text-white shadow' : 'bg-[#0a0b0f] border-white/10 text-zinc-300 hover:border-white/25'}">
                <span>${isAr ? dm.ar : dm.en}</span>
                ${isToday ? '<span class="ms-1 text-[9px] px-1 rounded bg-white/20">•</span>' : ''}
                ${cnt ? `<span class="ms-1 text-[10px] opacity-80 font-latin">(${cnt})</span>` : ''}
              </button>`;
          }).join('')}
        </div>

        ${dayItems.length ? `
          <div class="space-y-2.5">
            ${dayItems.map(item => {
              const w = all.find(x => x.id === item.workId);
              if (!w) return '';
              const remOn = Boolean(state.airingReminders && state.airingReminders[w.id]);
              const cd = computeReleaseCountdownLabel(item.day, item.time, isAr);
              return `
                <div class="manga-card rounded-2xl p-3 flex items-center justify-between gap-3">
                  <div data-arg="${escapeHTML(w.id)}" onclick="closeScheduleModal();openDetailModal(this.dataset.arg)" class="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                    <div class="w-11 h-16 rounded-xl overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(w)}</div>
                    <div class="min-w-0">
                      <h4 class="text-xs sm:text-sm font-extrabold text-white truncate">${escapeHTML(loc(w.title))}</h4>
                      <p class="text-[11px] text-zinc-400 truncate mt-0.5">${escapeHTML(isAr ? (item.noteAr || 'إصدار أسبوعي') : (item.noteEn || 'Weekly release'))} • <span class="font-latin text-zinc-300">${escapeHTML(item.time || '18:00')}</span></p>
                      <span class="inline-block mt-1 px-2 py-0.5 rounded-md accent-soft-bg accent-text text-[10px] font-extrabold">${escapeHTML(cd)}</span>
                    </div>
                  </div>
                  <div class="flex items-center gap-1.5 shrink-0">
                    <button type="button" data-arg="${escapeHTML(w.id)}" onclick="toggleAiringReminder(this.dataset.arg)" class="px-3 py-1.5 rounded-xl border text-[11px] font-extrabold active:scale-95 transition ${remOn ? 'bg-amber-500/20 border-amber-400/50 text-amber-200' : 'bg-[#0a0b0f] border-white/15 text-zinc-300 hover:text-white'}">${remOn ? (isAr ? '🔔 مُذكَّر' : '🔔 On') : (isAr ? '🔔 ذكّرني' : '🔔 Remind')}</button>
                    ${isCloudOwner() ? `<button type="button" data-arg="${escapeHTML(w.id)}" onclick="ownerRemoveScheduleItem(this.dataset.arg)" class="w-7 h-7 rounded-lg bg-rose-500/15 text-rose-300 text-xs font-bold">✕</button>` : ''}
                  </div>
                </div>`;
            }).join('')}
          </div>` : `
          <div class="surface-panel rounded-2xl p-10 text-center space-y-2">
            <p class="text-2xl">🌙</p>
            <p class="text-xs font-bold text-zinc-300">${isAr ? 'لا توجد إصدارات مجدولة في هذا اليوم حالياً' : 'No scheduled releases on this day'}</p>
          </div>`}

        ${isCloudOwner() ? `
          <div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-amber-500/25 space-y-2.5">
            <p class="text-[11px] font-extrabold text-amber-300">👑 ${isAr ? 'إضافة عمل إلى جدول الإصدارات (يتزامن للجميع):' : 'Owner: Add work to schedule:'}</p>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select id="sch-owner-work" class="bg-[#12141c] border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white">
                ${all.map(w => `<option value="${escapeHTML(w.id)}">${escapeHTML(loc(w.title))}</option>`).join('')}
              </select>
              <select id="sch-owner-day" class="bg-[#12141c] border border-white/10 rounded-xl px-2.5 py-2 text-xs text-white">
                ${WEEK_DAYS_META.map(dm => `<option value="${dm.d}"${dm.d === selectedScheduleDay ? ' selected' : ''}>${isAr ? dm.ar : dm.en}</option>`).join('')}
              </select>
              <div class="flex gap-1.5">
                <input id="sch-owner-time" type="time" value="19:00" class="flex-1 bg-[#12141c] border border-white/10 rounded-xl px-2 py-2 text-xs text-white font-latin" />
                <button type="button" onclick="ownerAddScheduleItem()" class="px-3 py-2 rounded-xl accent-bg text-white text-xs font-extrabold shrink-0">+</button>
              </div>
            </div>
          </div>` : ''}`;
    }

    // ---- E. SAYRØ LEADERBOARD & GROUP TASTE COMPARISON ----
    let lbActiveTab = 'xp'; // 'xp' | 'streak' | 'works'

    function openLeaderboardModal(tab = 'xp') {
      lbActiveTab = tab;
      document.getElementById('leaderboard-modal')?.classList.remove('hidden');
      lockBodyScroll();
      renderLeaderboardModal();
      loadLeaderboardUsersFromCloud(false);
    }

    function closeLeaderboardModal() {
      document.getElementById('leaderboard-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    function setLeaderboardTab(tab) {
      lbActiveTab = tab;
      renderLeaderboardModal();
    }

    function renderLeaderboardModal() {
      const body = document.getElementById('leaderboard-modal-body');
      if (!body) return;
      const isAr = state.lang === 'ar';
      const me = getActiveUser();
      const myStats = getUserStats();
      const myProf = state.userProfile || {};

      // Merge synced publicUsers with active user's fresh local stats
      const usersMap = new Map(Object.entries(state.publicUsers || {}).map(([k, v]) => [k, Object.assign({}, v)]));
      if (me && me.uid) {
        usersMap.set(me.uid, Object.assign({}, usersMap.get(me.uid) || {}, {
          uid: me.uid,
          name: me.name,
          username: myProf.username || '',
          avatarUrl: sanitizeURL(myProf.avatarUrl || ''),
          avatarEmoji: myProf.avatarEmoji || '⚡',
          avatarBg: myProf.avatarBg || '#e11d48',
          xp: myStats.xp,
          rank: myStats.rank,
          dailyGuessStreak: Number((state.dailyGuess && state.dailyGuess.streak) || 0),
          dailyGuessBest: Number((state.dailyGuess && state.dailyGuess.bestStreak) || 0),
          dailyGuessWins: Number((state.dailyGuess && state.dailyGuess.wins) || 0)
        }));
      }
      const allUsers = Array.from(usersMap.values());
      const medals = ['🥇', '🥈', '🥉'];

      let listHTML = '';
      if (lbActiveTab === 'works') {
        const topWorks = getAllManga()
          .slice()
          .sort((a, b) => (b.sayroAvg || b.malScore || 0) - (a.sayroAvg || a.malScore || 0) || (b.sayroCount || 0) - (a.sayroCount || 0))
          .slice(0, 15);
        listHTML = topWorks.map((w, i) => `
          <div data-arg="${escapeHTML(w.id)}" onclick="closeLeaderboardModal();openDetailModal(this.dataset.arg)" class="p-2.5 rounded-2xl bg-[#0e1017] hover:bg-[#161925] border border-white/[0.07] flex items-center justify-between gap-3 cursor-pointer transition">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-7 text-center text-sm font-black font-latin shrink-0 ${i < 3 ? 'text-amber-300' : 'text-zinc-500'}">${medals[i] || (i + 1)}</span>
              <div class="w-9 h-12 rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(w)}</div>
              <div class="min-w-0">
                <h4 class="text-xs sm:text-sm font-extrabold text-white truncate">${escapeHTML(loc(w.title))}</h4>
                <p class="text-[10px] text-zinc-400 truncate">${w.format === 'anime' ? (isAr ? 'أنمي' : 'Anime') : (w.format === 'manhwa' ? (isAr ? 'مانهوا' : 'Manhwa') : (isAr ? 'مانجا' : 'Manga'))} • ${w.sayroCount ? `${w.sayroCount} ${t('voters')}` : 'MAL'}</p>
              </div>
            </div>
            <span class="px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-black font-latin shrink-0">★ ${w.sayroCount ? w.sayroAvg : w.malScore}</span>
          </div>`).join('');
      } else if (lbActiveTab === 'streak') {
        const ranked = allUsers.slice().sort((a, b) => Number(b.dailyGuessBest || 0) - Number(a.dailyGuessBest || 0) || Number(b.dailyGuessWins || 0) - Number(a.dailyGuessWins || 0)).slice(0, 20);
        listHTML = ranked.length ? ranked.map((u, i) => `
          <div data-arg="${escapeHTML(u.uid)}" onclick="closeLeaderboardModal();openPublicProfile(this.dataset.arg)" class="p-3 rounded-2xl bg-[#0e1017] hover:bg-[#161925] border ${me && u.uid === me.uid ? 'accent-border' : 'border-white/[0.07]'} flex items-center justify-between gap-3 cursor-pointer transition">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-7 text-center text-sm font-black font-latin shrink-0">${medals[i] || (i + 1)}</span>
              ${renderAvatarBadge('w-9 h-9', 'text-xs', u.avatarUrl, u.avatarEmoji, u.avatarBg, (u.name || 'U').charAt(0))}
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <h4 class="text-xs sm:text-sm font-extrabold text-white truncate">${escapeHTML(u.name || 'SAYRØ Reader')}</h4>
                  ${isVerifiedFounderUid(u.uid) ? ownerBadgeHTML() : ''}
                </div>
                <p class="text-[10px] text-zinc-400 font-latin">${u.username ? '@' + escapeHTML(u.username) + ' • ' : ''}${Number(u.dailyGuessWins || 0)} ${isAr ? 'فوز' : 'wins'}</p>
              </div>
            </div>
            <span class="px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs font-black font-latin shrink-0">🔥 ${Number(u.dailyGuessBest || 0)}</span>
          </div>`).join('') : `<p class="text-xs text-zinc-500 text-center py-8">${isAr ? 'العب تحدي اليوم لتتصدر القائمة!' : 'Play Daily Guess to claim #1!'}</p>`;
      } else {
        const ranked = allUsers.slice().sort((a, b) => Number(b.xp || 0) - Number(a.xp || 0)).slice(0, 20);
        listHTML = ranked.map((u, i) => `
          <div data-arg="${escapeHTML(u.uid)}" onclick="closeLeaderboardModal();openPublicProfile(this.dataset.arg)" class="p-3 rounded-2xl bg-[#0e1017] hover:bg-[#161925] border ${me && u.uid === me.uid ? 'accent-border' : 'border-white/[0.07]'} flex items-center justify-between gap-3 cursor-pointer transition">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-7 text-center text-sm font-black font-latin shrink-0">${medals[i] || (i + 1)}</span>
              ${renderAvatarBadge('w-9 h-9', 'text-xs', u.avatarUrl, u.avatarEmoji, u.avatarBg, (u.name || 'U').charAt(0))}
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <h4 class="text-xs sm:text-sm font-extrabold text-white truncate">${escapeHTML(u.name || 'SAYRØ Reader')}</h4>
                  ${isVerifiedFounderUid(u.uid) ? ownerBadgeHTML() : ''}
                </div>
                <p class="text-[10px] text-zinc-400 truncate">${u.rank ? `${u.rank.icon || '⚡'} ${escapeHTML(u.rank[state.lang] || '')}` : ''}${u.username ? ` • @${escapeHTML(u.username)}` : ''}</p>
              </div>
            </div>
            <span class="px-2.5 py-1 rounded-xl accent-soft-bg accent-text text-xs font-black font-latin shrink-0">${Number(u.xp || 0)} XP</span>
          </div>`).join('');
      }

      body.innerHTML = `
        <div class="grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#0a0b0f] border border-white/10">
          <button type="button" onclick="setLeaderboardTab('xp')" class="py-2 rounded-xl text-[11px] font-extrabold transition ${lbActiveTab === 'xp' ? 'accent-bg text-white shadow' : 'text-zinc-400 hover:text-white'}">⚡ ${isAr ? 'أعلى XP' : 'Top XP'}</button>
          <button type="button" onclick="setLeaderboardTab('streak')" class="py-2 rounded-xl text-[11px] font-extrabold transition ${lbActiveTab === 'streak' ? 'accent-bg text-white shadow' : 'text-zinc-400 hover:text-white'}">🎯 ${isAr ? 'تحدي اليوم' : 'Streaks'}</button>
          <button type="button" onclick="setLeaderboardTab('works')" class="py-2 rounded-xl text-[11px] font-extrabold transition ${lbActiveTab === 'works' ? 'accent-bg text-white shadow' : 'text-zinc-400 hover:text-white'}">⭐ ${isAr ? 'الأعمال' : 'Top Works'}</button>
        </div>
        <div class="space-y-2">${listHTML}</div>`;
    }

    function openGroupTasteModal(groupId) {
      const g = state.groups[groupId];
      if (!g) return;
      document.getElementById('group-taste-modal')?.classList.remove('hidden');
      lockBodyScroll();
      const body = document.getElementById('gt-modal-body');
      if (!body) return;
      const isAr = state.lang === 'ar';
      const allWorks = getAllManga();
      const members = Array.from(new Set((g.members || []).concat(g.ownerUid ? [g.ownerUid] : [])));
      const missingTasteUids = members.filter(uid => !state.publicUsers[uid]);
      if (missingTasteUids.length) {
        fetchPublicUsersBatch(missingTasteUids).then(() => {
          if (!document.getElementById('group-taste-modal')?.classList.contains('hidden')) openGroupTasteModal(groupId);
        });
      }
      const genreCounts = {};
      const workCounts = {};
      let publicMembersCount = 0;

      members.forEach(uid => {
        const rec = (state.publicUsers || {})[uid];
        if (!rec || rec.isPrivate) return; // Strictly respect Private Accounts!
        publicMembersCount++;
        (rec.favoriteGenres || []).forEach(gk => { genreCounts[gk] = (genreCounts[gk] || 0) + 1; });
        (rec.publicLibrary || []).forEach(ent => {
          if (ent && ent.id) workCounts[ent.id] = (workCounts[ent.id] || 0) + 1;
        });
      });

      const topGenres = Object.entries(genreCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
      const sharedWorks = Object.entries(workCounts)
        .filter(([, cnt]) => cnt >= Math.min(2, Math.max(1, publicMembersCount)))
        .sort((a, b) => b[1] - a[1])
        .slice(0, 6)
        .map(([id, cnt]) => ({ w: allWorks.find(x => x.id === id), cnt }))
        .filter(x => x.w);

      const harmonyPct = publicMembersCount < 2
        ? (publicMembersCount === 1 ? 100 : 0)
        : Math.min(99, Math.round(52 + (topGenres[0] ? (topGenres[0][1] / publicMembersCount) * 32 : 0) + Math.min(15, sharedWorks.length * 4)));

      body.innerHTML = `
        <div class="p-4 rounded-2xl bg-gradient-to-br from-rose-500/15 via-[#12141c] to-violet-500/15 border border-white/10 flex items-center justify-between gap-3">
          <div>
            <p class="text-[11px] font-bold text-zinc-400">${escapeHTML(g.name)} (${members.length} 👤)</p>
            <h4 class="text-base font-extrabold text-white mt-0.5">${isAr ? 'انسجام ذوق المجموعة' : 'Group Taste Harmony'}</h4>
            <p class="text-[10px] text-zinc-400 mt-0.5">${isAr ? 'يُحسب فقط من الحسابات العامة احتراماً للخصوصية' : 'Computed from public profiles only'}</p>
          </div>
          <div class="w-16 h-16 rounded-2xl accent-soft-bg border accent-border/40 flex flex-col items-center justify-center shrink-0">
            <span class="text-xl font-black accent-text font-latin">${harmonyPct}%</span>
          </div>
        </div>

        <div class="space-y-2">
          <h5 class="text-xs font-extrabold text-zinc-300">🔥 ${isAr ? 'التصنيفات المفضلة للمجموعة:' : 'Group Top Genres:'}</h5>
          ${topGenres.length ? `<div class="flex flex-wrap gap-1.5">${topGenres.map(([gk, cnt]) => `<span class="px-3 py-1 rounded-full bg-white/[0.06] border border-white/10 text-xs font-bold text-white">${escapeHTML(genreLabel(gk))} <span class="accent-text font-latin ms-1">(${cnt})</span></span>`).join('')}</div>` : `<p class="text-xs text-zinc-500">${isAr ? 'لا توجد تصنيفات عامة كافية بعد.' : 'Not enough public genre data yet.'}</p>`}
        </div>

        <div class="space-y-2">
          <h5 class="text-xs font-extrabold text-zinc-300">📚 ${isAr ? 'أعمال مشتركة بين الأعضاء:' : 'Shared Works Among Members:'}</h5>
          ${sharedWorks.length ? `
            <div class="grid grid-cols-3 gap-2">
              ${sharedWorks.map(({ w, cnt }) => `
                <div data-arg="${escapeHTML(w.id)}" onclick="closeGroupTasteModal();closeSocialHub();openDetailModal(this.dataset.arg)" class="cursor-pointer group space-y-1">
                  <div class="relative aspect-[5/7] rounded-xl overflow-hidden border border-white/10">
                    ${renderCoverMedia(w)}
                    <span class="absolute top-1 end-1 px-1.5 py-0.5 rounded bg-black/80 text-[9.5px] font-extrabold text-amber-300 font-latin">${cnt} 👤</span>
                  </div>
                  <p class="text-[10px] font-bold text-zinc-200 truncate text-center">${escapeHTML(loc(w.title))}</p>
                </div>`).join('')}
            </div>` : `<p class="text-xs text-zinc-500">${isAr ? 'أضيفوا أعمالكم المفضلة لمكتباتكم لتظهر المشتركات هنا!' : 'Add works to your libraries to discover shared picks!'}</p>`}
        </div>`;
    }

    function closeGroupTasteModal() {
      document.getElementById('group-taste-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    function renderHomeQuickCommunityStripHTML() {
      const isAr = state.lang === 'ar';
      const todayCount = getActiveAiringSchedule().filter(x => Number(x.day) === new Date().getDay()).length;
      return `
        <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          <button type="button" onclick="openMoodModal()" class="surface-panel hover:border-white/25 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-start active:scale-[0.98] transition">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-8 h-8 rounded-xl accent-soft-bg border accent-border/35 accent-text flex items-center justify-center text-sm shrink-0">✨</span>
              <div class="min-w-0">
                <p class="text-xs font-extrabold text-white truncate">${isAr ? 'مزاج الليلة' : 'Mood Guide'}</p>
                <p class="text-[10px] text-zinc-400 truncate">${isAr ? 'اختر عملك في 3 نقرات' : '3-tap smart pick'}</p>
              </div>
            </div>
            <span class="text-zinc-500 text-xs shrink-0">↗</span>
          </button>
          <button type="button" onclick="openArenaModal()" class="surface-panel hover:border-white/25 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-start active:scale-[0.98] transition">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center justify-center text-sm shrink-0">⚔️</span>
              <div class="min-w-0">
                <p class="text-xs font-extrabold text-white truncate">${isAr ? 'حلبة سايرو 1v1' : 'SAYRØ Arena'}</p>
                <p class="text-[10px] text-zinc-400 truncate">${isAr ? 'بطولة خروج مغلوب' : '1v1 Bracket Battle'}</p>
              </div>
            </div>
            <span class="text-zinc-500 text-xs shrink-0">↗</span>
          </button>
          <button type="button" onclick="openScheduleModal()" class="surface-panel hover:border-white/25 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-start active:scale-[0.98] transition">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-500/30 text-sky-300 flex items-center justify-center text-sm shrink-0">📅</span>
              <div class="min-w-0">
                <p class="text-xs font-extrabold text-white truncate">${isAr ? 'جدول الإصدارات' : 'Airing Schedule'}</p>
                <p class="text-[10px] text-zinc-400 truncate">${todayCount ? (isAr ? `${todayCount} إصدار اليوم` : `${todayCount} out today`) : (isAr ? 'المواعيد الأسبوعية' : 'Weekly calendar')}</p>
              </div>
            </div>
            <span class="text-zinc-500 text-xs shrink-0">↗</span>
          </button>
          <button type="button" onclick="openLeaderboardModal('xp')" class="surface-panel hover:border-white/25 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-start active:scale-[0.98] transition">
            <div class="flex items-center gap-2.5 min-w-0">
              <span class="w-8 h-8 rounded-xl bg-violet-500/15 border border-violet-500/30 text-violet-300 flex items-center justify-center text-sm shrink-0">🏆</span>
              <div class="min-w-0">
                <p class="text-xs font-extrabold text-white truncate">${isAr ? 'لوحة المتصدرين' : 'Leaderboard'}</p>
                <p class="text-[10px] text-zinc-400 truncate">${isAr ? 'نجوم XP والتحدي' : 'Top XP & Streaks'}</p>
              </div>
            </div>
            <span class="text-zinc-500 text-xs shrink-0">↗</span>
          </button>
        </div>`;
    }

    async function testOwnerProxyUrl() {
      saveOwnerGeminiSettings();
      const pUrl = sanitizeURL((state.geminiProxyUrl || '').trim());
      const out = document.getElementById('owner-gemini-test-out');
      if (!pUrl) {
        if (out) out.textContent = state.lang === 'ar' ? '❌ أدخل رابط Cloudflare Worker أولاً' : '❌ Enter Worker URL first';
        return;
      }
      if (out) out.textContent = state.lang === 'ar' ? '⏳ جاري اختبار اتصال Worker...' : '⏳ Testing Worker...';
      try {
        const res = await fetch(pUrl, { method: 'GET' });
        if (res.ok) {
          let info = null;
          try { info = await res.json(); } catch {}
          if (info && info.secured === false) {
            if (out) out.textContent = state.lang === 'ar' ? '⚠️ الوسيط متصل لكن مفتاح GEMINI_API_KEY غير مضاف في Secrets بـ Cloudflare' : '⚠️ Worker online, but GEMINI_API_KEY secret is missing in Cloudflare';
          } else {
            if (out) out.textContent = state.lang === 'ar' ? '✅ الوسيط متصل ومفتاحك السري مفعّل ومحمي بالكامل 🛡️' : '✅ Worker online & API key secured! 🛡️';
          }
        } else {
          if (out) out.textContent = `⚠️ HTTP ${res.status}`;
        }
      } catch {
        if (out) out.textContent = state.lang === 'ar' ? '❌ تعذر الاتصال بالوسيط — تحقق من الرابط و CORS' : '❌ Failed to reach Worker — check URL & CORS';
      }
    }

    // -----------------------------------------------------------------------
    // 21. SAYRØ TASTE FLEX CARD (CANVAS GENERATOR) & TASTE MATCH % ENGINE
    // -----------------------------------------------------------------------
    let tasteCardFormat = 'post'; // 'post' (1080x1350) | 'story' (1080x1920)
    let tasteCardTheme = null;

    const CARD_PALETTES = {
      crimson: { main: '#e11d48', bright: '#fb7185', glow: 'rgba(225,29,72,0.34)', soft: 'rgba(225,29,72,0.16)' },
      violet:  { main: '#8b5cf6', bright: '#a78bfa', glow: 'rgba(139,92,246,0.34)', soft: 'rgba(139,92,246,0.16)' },
      amber:   { main: '#f59e0b', bright: '#fbbf24', glow: 'rgba(245,158,11,0.34)', soft: 'rgba(245,158,11,0.16)' },
      emerald: { main: '#10b981', bright: '#34d399', glow: 'rgba(16,185,129,0.34)', soft: 'rgba(16,185,129,0.16)' },
      cyan:    { main: '#06b6d4', bright: '#22d3ee', glow: 'rgba(6,182,212,0.34)', soft: 'rgba(6,182,212,0.16)' }
    };

    function getTop4TasteWorks() {
      const all = getAllManga();
      const lib = state.library || {};
      const ratings = state.sayroRatings || {};
      const scored = Object.entries(lib).map(([id, entry]) => {
        const m = all.find(w => w.id === id);
        if (!m) return null;
        const stW = entry.status === 'favorite' ? 120 : (entry.status === 'completed' ? 80 : (entry.status === 'reading' ? 60 : 40));
        const rW = (ratings[id] && ratings[id].userScore) ? ratings[id].userScore * 8 : 0;
        return { m, score: stW + rW + (m.pop || 0) * 0.1 };
      }).filter(Boolean).sort((a, b) => b.score - a.score).map(x => x.m);

      // Also include highly rated works not in library
      Object.entries(ratings).forEach(([id, r]) => {
        if (!r || !r.userScore || scored.some(x => x.id === id)) return;
        const m = all.find(w => w.id === id);
        if (m) scored.push(m);
      });

      // Fallback to personalized top works so the card is ALWAYS visually stunning
      if (scored.length < 4) {
        const recs = getPersonalizedForYouWorks(all, 10);
        for (const r of recs) {
          if (scored.length >= 4) break;
          if (!scored.some(x => x.id === r.id)) scored.push(r);
        }
      }
      return scored.slice(0, 4);
    }

    function decodeBlobToImage(blob, timeoutMs = 4500) {
      return new Promise((resolve) => {
        const objUrl = URL.createObjectURL(blob);
        const img = new Image();
        let done = false;
        const t = setTimeout(() => { if (!done) { done = true; URL.revokeObjectURL(objUrl); resolve(null); } }, timeoutMs);
        img.onload = () => {
          if (done) return;
          done = true; clearTimeout(t);
          setTimeout(() => { try { URL.revokeObjectURL(objUrl); } catch {} }, 1500);
          resolve(img);
        };
        img.onerror = () => { if (!done) { done = true; clearTimeout(t); URL.revokeObjectURL(objUrl); resolve(null); } };
        img.src = objUrl;
      });
    }

    async function fetchCorsImageBlob(fetchUrl, timeoutMs = 4500) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(fetchUrl, { mode: 'cors', credentials: 'omit', cache: 'no-store', signal: controller.signal });
        if (!res || !res.ok || res.type === 'opaque') return null;
        const blob = await res.blob();
        if (!blob || blob.size < 64) return null;
        return await decodeBlobToImage(blob, timeoutMs);
      } catch {
        return null;
      } finally {
        clearTimeout(timer);
      }
    }

    async function loadCanvasImageSafe(url, timeoutMs = 5000) {
      const safe = sanitizeURL(url);
      if (!safe) return null;
      // 1. Local data: or blob: URLs load immediately & untainted
      if (/^data:|^blob:/i.test(safe)) {
        return await new Promise((resolve) => {
          const img = new Image();
          const t = setTimeout(() => resolve(null), timeoutMs);
          img.onload = () => { clearTimeout(t); resolve(img); };
          img.onerror = () => { clearTimeout(t); resolve(null); };
          img.src = safe;
        });
      }
      // 2. Direct CORS fetch (cache:'no-store' bypasses iOS Safari & SW opaque cache!)
      const directImg = await fetchCorsImageBlob(safe, Math.min(3600, timeoutMs));
      if (directImg) return directImg;

      // 3. Automatic global CORS-safe image proxy fallback (wsrv.nl -> Access-Control-Allow-Origin: *)
      const stripped = safe.replace(/^https?:\/\//i, '');
      const proxyUrl = `https://wsrv.nl/?url=${encodeURIComponent(stripped)}&w=1200&we`;
      const proxiedImg = await fetchCorsImageBlob(proxyUrl, timeoutMs);
      if (proxiedImg) return proxiedImg;

      return null;
    }

    function drawRoundedRectPath(ctx, x, y, w, h, r) {
      const rad = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
      ctx.closePath();
    }

    function drawCoverImageCropped(ctx, img, x, y, w, h) {
      const iw = img.naturalWidth || img.width || 1;
      const ih = img.naturalHeight || img.height || 1;
      const scale = Math.max(w / iw, h / ih);
      const sw = w / scale;
      const sh = h / scale;
      const sx = (iw - sw) / 2;
      const sy = (ih - sh) / 2;
      ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    }

    function truncateCanvasText(ctx, text, maxW) {
      let s = String(text || '');
      if (ctx.measureText(s).width <= maxW) return s;
      while (s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
      return s + '…';
    }

    function openTasteCardModal() {
      const modal = document.getElementById('taste-card-modal');
      if (!modal) return;
      tasteCardTheme = state.theme || 'crimson';
      const isAr = state.lang === 'ar';
      const tEl = document.getElementById('tc-modal-title');
      const sEl = document.getElementById('tc-modal-sub');
      const rp = document.getElementById('tc-ratio-post');
      const rs = document.getElementById('tc-ratio-story');
      const dl = document.getElementById('tc-download-lbl');
      const sh = document.getElementById('tc-share-lbl');
      const ld = document.getElementById('tc-loading-lbl');
      if (tEl) tEl.textContent = isAr ? '✨ بطاقة ذوقي في سايرو' : '✨ My SAYRØ Taste Card';
      if (sEl) sEl.textContent = isAr ? 'جاهزة للحفظ والمشاركة في الستوري وتيك توك' : 'Ready to save & share on Stories or TikTok';
      if (rp) rp.textContent = isAr ? 'بوست (4:5)' : 'Post (4:5)';
      if (rs) rs.textContent = isAr ? 'ستوري (9:16)' : 'Story (9:16)';
      if (dl) dl.textContent = isAr ? 'حفظ الصورة' : 'Save PNG';
      if (sh) sh.textContent = isAr ? 'مشاركة الآن' : 'Share Now';
      if (ld) ld.textContent = isAr ? 'جاري تصميم بطاقتك...' : 'Rendering your card...';
      renderTasteCardControls();
      modal.classList.remove('hidden');
      lockBodyScroll();
      renderTasteFlexCard();
    }

    function closeTasteCardModal() {
      document.getElementById('taste-card-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    function setTasteCardFormat(fmt) {
      tasteCardFormat = fmt === 'story' ? 'story' : 'post';
      renderTasteCardControls();
      renderTasteFlexCard();
    }

    function setTasteCardAccent(th) {
      if (!CARD_PALETTES[th]) return;
      tasteCardTheme = th;
      renderTasteCardControls();
      renderTasteFlexCard();
    }

    function renderTasteCardControls() {
      const rp = document.getElementById('tc-ratio-post');
      const rs = document.getElementById('tc-ratio-story');
      if (rp) rp.className = `px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition ${tasteCardFormat === 'post' ? 'accent-bg text-white' : 'text-zinc-400 hover:text-white'}`;
      if (rs) rs.className = `px-3 py-1.5 rounded-lg text-[11px] font-extrabold transition ${tasteCardFormat === 'story' ? 'accent-bg text-white' : 'text-zinc-400 hover:text-white'}`;
      const dots = document.getElementById('tc-accent-dots');
      if (dots) {
        dots.innerHTML = Object.entries(CARD_PALETTES).map(([k, p]) =>
          `<button type="button" onclick="setTasteCardAccent('${k}')" class="w-5 h-5 rounded-full transition ${tasteCardTheme === k ? 'ring-2 ring-white scale-110' : 'opacity-65 hover:opacity-100'}" style="background:${p.main}" title="${k}"></button>`
        ).join('');
      }
    }

    async function renderTasteFlexCard() {
      const canvas = document.getElementById('taste-card-canvas');
      const loader = document.getElementById('tc-loading');
      if (!canvas) return;
      loader?.classList.remove('hidden');

      const isAr = state.lang === 'ar';
      const isStory = tasteCardFormat === 'story';
      const W = 1080;
      const H = isStory ? 1920 : 1350;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');

      const pal = CARD_PALETTES[tasteCardTheme || state.theme || 'crimson'] || CARD_PALETTES.crimson;
      const u = getActiveUser();
      const prof = state.userProfile || {};
      const stats = getUserStats();
      const top4 = getTop4TasteWorks();
      const animeWatchCnt = (state.animeHistory || []).length;

      // Load avatar + 4 covers in parallel safely
      const [avatarImg, ...coverImgs] = await Promise.all([
        prof.avatarUrl ? loadCanvasImageSafe(prof.avatarUrl, 2500) : Promise.resolve(null),
        ...top4.map(w => loadCanvasImageSafe(w.coverUrl, 3600))
      ]);

      // 1. Background obsidian + ambient glows + subtle grid
      ctx.fillStyle = '#0a0b0f';
      ctx.fillRect(0, 0, W, H);

      const gTop = ctx.createRadialGradient(W * 0.85, H * 0.08, 20, W * 0.85, H * 0.08, W * 0.72);
      gTop.addColorStop(0, pal.glow);
      gTop.addColorStop(1, 'rgba(10,11,15,0)');
      ctx.fillStyle = gTop;
      ctx.fillRect(0, 0, W, H);

      const gBot = ctx.createRadialGradient(W * 0.14, H * 0.92, 20, W * 0.14, H * 0.92, W * 0.65);
      gBot.addColorStop(0, pal.soft);
      gBot.addColorStop(1, 'rgba(10,11,15,0)');
      ctx.fillStyle = gBot;
      ctx.fillRect(0, 0, W, H);

      // Subtle architectural dot grid
      ctx.fillStyle = 'rgba(255,255,255,0.035)';
      for (let gx = 40; gx < W; gx += 44) {
        for (let gy = 40; gy < H; gy += 44) {
          ctx.fillRect(gx, gy, 2, 2);
        }
      }

      // Outer subtle editorial frame
      drawRoundedRectPath(ctx, 28, 28, W - 56, H - 56, 36);
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.lineWidth = 2;
      ctx.stroke();

      const padX = 64;
      let cursorY = isStory ? 96 : 68;

      // 2. Top Brand Header: SAYRØ | سايرو + Badge
      // Left: Brand Icon + SAYRØ
      ctx.save();
      drawRoundedRectPath(ctx, padX, cursorY, 64, 64, 18);
      ctx.fillStyle = '#151824';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(padX + 32, cursorY + 32, 16, 0, Math.PI * 2);
      ctx.strokeStyle = '#f4f4f5';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(padX + 14, cursorY + 50);
      ctx.lineTo(padX + 50, cursorY + 14);
      ctx.strokeStyle = pal.bright;
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '700 32px "Space Grotesk", sans-serif';
      ctx.fillStyle = '#f4f4f5';
      ctx.fillText('SAYRØ', padX + 82, cursorY + 33);

      // Right: Tag Pill
      const tagText = isAr ? 'ذوقي في سايرو ✨' : 'MY SAYRØ TASTE ✨';
      ctx.direction = isAr ? 'rtl' : 'ltr';
      ctx.font = '800 24px "Cairo", "Tajawal", sans-serif';
      const tagW = Math.min(340, ctx.measureText(tagText).width + 48);
      drawRoundedRectPath(ctx, W - padX - tagW, cursorY + 8, tagW, 48, 24);
      ctx.fillStyle = pal.soft;
      ctx.fill();
      ctx.strokeStyle = pal.main;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(tagText, W - padX - tagW / 2, cursorY + 33);
      ctx.restore();

      cursorY += isStory ? 116 : 92;

      // 3. Profile Identity Glass Panel
      const profH = isStory ? 248 : 206;
      drawRoundedRectPath(ctx, padX, cursorY, W - padX * 2, profH, 28);
      ctx.fillStyle = 'rgba(20, 23, 33, 0.86)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.11)';
      ctx.lineWidth = 2;
      ctx.stroke();

      const avSize = isStory ? 128 : 110;
      const avX = isAr ? (W - padX - 32 - avSize) : (padX + 32);
      const avY = cursorY + (profH - avSize) / 2;

      ctx.save();
      drawRoundedRectPath(ctx, avX, avY, avSize, avSize, 28);
      ctx.clip();
      if (avatarImg) {
        drawCoverImageCropped(ctx, avatarImg, avX, avY, avSize, avSize);
      } else {
        ctx.fillStyle = prof.avatarBg || pal.main;
        ctx.fillRect(avX, avY, avSize, avSize);
        ctx.font = `700 ${Math.round(avSize * 0.48)}px "Cairo", sans-serif`;
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(prof.avatarEmoji || (u ? (u.name || 'S').charAt(0).toUpperCase() : '⚡'), avX + avSize / 2, avY + avSize / 2 + 4);
      }
      ctx.restore();
      drawRoundedRectPath(ctx, avX, avY, avSize, avSize, 28);
      ctx.strokeStyle = isOwnerUser() ? '#f59e0b' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 3;
      ctx.stroke();

      const textStartX = isAr ? (avX - 28) : (avX + avSize + 28);
      const textMaxW = W - padX * 2 - avSize - 92;
      const displayName = u ? u.name : (isAr ? 'قارئ سايرو' : 'SAYRØ Reader');
      const handleStr = prof.username ? `@${prof.username}` : 'SAYRØ Member';

      ctx.save();
      ctx.direction = isAr ? 'rtl' : 'ltr';
      ctx.textAlign = isAr ? 'right' : 'left';
      ctx.textBaseline = 'middle';
      ctx.font = `900 ${isStory ? 44 : 38}px "Cairo", "Tajawal", sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText(truncateCanvasText(ctx, displayName, textMaxW), textStartX, avY + 28);

      ctx.direction = 'ltr';
      ctx.font = '700 22px "Space Grotesk", sans-serif';
      ctx.fillStyle = pal.bright;
      ctx.fillText(truncateCanvasText(ctx, handleStr, textMaxW), textStartX, avY + (isStory ? 74 : 66));

      ctx.direction = isAr ? 'rtl' : 'ltr';
      const rankLine = `${stats.rank.icon} ${stats.rank[state.lang]}  •  ${stats.xp} XP`;
      ctx.font = '700 22px "Cairo", sans-serif';
      ctx.fillStyle = '#d4d4d8';
      ctx.fillText(rankLine, textStartX, avY + (isStory ? 114 : 102));
      ctx.restore();

      cursorY += profH + (isStory ? 28 : 20);

      // 4. Compact 3-Column Stats Strip
      const statH = isStory ? 96 : 82;
      const statGap = 16;
      const statW = (W - padX * 2 - statGap * 2) / 3;
      const statCards = [
        { val: String(stats.totalLib), lbl: isAr ? 'في مكتبتي' : 'In Library', col: '#ffffff' },
        { val: String(stats.histCnt + animeWatchCnt), lbl: isAr ? 'فصول وحلقات' : 'Read & Watched', col: pal.bright },
        { val: String(stats.ratedCnt), lbl: isAr ? 'تقييماتي' : 'Rated Works', col: '#fbbf24' }
      ];
      statCards.forEach((sc, idx) => {
        const sx = padX + idx * (statW + statGap);
        drawRoundedRectPath(ctx, sx, cursorY, statW, statH, 20);
        ctx.fillStyle = 'rgba(18, 20, 28, 0.82)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 32px "Space Grotesk", sans-serif';
        ctx.fillStyle = sc.col;
        ctx.fillText(sc.val, sx + statW / 2, cursorY + statH * 0.38);

        ctx.direction = isAr ? 'rtl' : 'ltr';
        ctx.font = '700 18px "Cairo", sans-serif';
        ctx.fillStyle = '#a1a1aa';
        ctx.fillText(sc.lbl, sx + statW / 2, cursorY + statH * 0.74);
      });

      cursorY += statH + (isStory ? 44 : 28);

      // 5. Section Title: Top 4 Works
      ctx.save();
      ctx.direction = isAr ? 'rtl' : 'ltr';
      ctx.textAlign = isAr ? 'right' : 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '800 28px "Cairo", "Tajawal", sans-serif';
      ctx.fillStyle = '#ffffff';
      const secTitle = isAr ? 'أفضل 4 أعمال في مكتبتي' : 'TOP 4 WORKS IN MY LIBRARY';
      ctx.fillText(secTitle, isAr ? W - padX : padX, cursorY + 14);
      ctx.restore();
      cursorY += isStory ? 54 : 44;

      // 6. 2x2 Poster Showcase Grid
      const gridGap = 24;
      const gridW = W - padX * 2;
      const cellW = (gridW - gridGap) / 2;
      const cellH = isStory ? 430 : 286;

      for (let i = 0; i < 4; i++) {
        const work = top4[i];
        if (!work) continue;
        const col = i % 2;
        const row = Math.floor(i / 2);
        const cx = padX + col * (cellW + gridGap);
        const cy = cursorY + row * (cellH + gridGap);
        const img = coverImgs[i];

        ctx.save();
        drawRoundedRectPath(ctx, cx, cy, cellW, cellH, 24);
        ctx.clip();

        if (img) {
          drawCoverImageCropped(ctx, img, cx, cy, cellW, cellH);
        } else {
          // Editorial Fallback Poster (zero blank / CORS safe)
          const fg = ctx.createLinearGradient(cx, cy, cx + cellW, cy + cellH);
          fg.addColorStop(0, '#1d2233');
          fg.addColorStop(1, '#0e1018');
          ctx.fillStyle = fg;
          ctx.fillRect(cx, cy, cellW, cellH);
          ctx.fillStyle = pal.main;
          ctx.fillRect(cx + 26, cy + 28, 42, 6);
          ctx.font = '700 18px "Space Grotesk", sans-serif';
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.textAlign = 'left';
          ctx.fillText(String(work.year || 'SAYRØ'), cx + 26, cy + 62);
        }

        // Rich bottom readability scrim
        const scrim = ctx.createLinearGradient(cx, cy + cellH * 0.35, cx, cy + cellH);
        scrim.addColorStop(0, 'rgba(10,11,15,0)');
        scrim.addColorStop(0.6, 'rgba(10,11,15,0.74)');
        scrim.addColorStop(1, 'rgba(10,11,15,0.96)');
        ctx.fillStyle = scrim;
        ctx.fillRect(cx, cy, cellW, cellH);

        // Top Rank # Badge
        drawRoundedRectPath(ctx, cx + 16, cy + 16, 48, 36, 12);
        ctx.fillStyle = 'rgba(10,11,15,0.82)';
        ctx.fill();
        ctx.font = '800 20px "Space Grotesk", sans-serif';
        ctx.fillStyle = pal.bright;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('#' + (i + 1), cx + 40, cy + 35);

        // Score Pill (User score if rated, else SAYRØ/MAL)
        const uScore = state.sayroRatings && state.sayroRatings[work.id] && state.sayroRatings[work.id].userScore;
        const scoreStr = '★ ' + (uScore || work.sayroAvg || work.malScore || '9.0');
        ctx.font = '700 19px "Space Grotesk", sans-serif';
        const sw = ctx.measureText(scoreStr).width + 26;
        drawRoundedRectPath(ctx, cx + cellW - sw - 16, cy + 16, sw, 36, 12);
        ctx.fillStyle = 'rgba(10,11,15,0.82)';
        ctx.fill();
        ctx.fillStyle = '#fbbf24';
        ctx.fillText(scoreStr, cx + cellW - sw / 2 - 16, cy + 35);

        // Work Title & Format at bottom
        const fmtLbl = work.format === 'anime' ? (isAr ? 'أنمي' : 'ANIME') : (work.format === 'manhwa' ? (isAr ? 'مانهوا' : 'MANHWA') : (isAr ? 'مانجا' : 'MANGA'));
        ctx.direction = isAr ? 'rtl' : 'ltr';
        ctx.textAlign = isAr ? 'right' : 'left';
        ctx.font = '800 26px "Cairo", "Tajawal", sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(truncateCanvasText(ctx, loc(work.title), cellW - 40), isAr ? cx + cellW - 20 : cx + 20, cy + cellH - 52);

        ctx.font = '700 18px "Cairo", sans-serif';
        ctx.fillStyle = '#a1a1aa';
        ctx.fillText(`${fmtLbl} • ${work.year || ''}`, isAr ? cx + cellW - 20 : cx + 20, cy + cellH - 22);
        ctx.restore();

        // Card crisp border
        drawRoundedRectPath(ctx, cx, cy, cellW, cellH, 24);
        ctx.strokeStyle = 'rgba(255,255,255,0.16)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      cursorY += cellH * 2 + gridGap + (isStory ? 44 : 26);

      // 7. Favorite Genres Pills Row
      const genres = (prof.favoriteGenres && prof.favoriteGenres.length ? prof.favoriteGenres : ['mystery', 'action', 'psychological']).slice(0, 5);
      ctx.save();
      ctx.direction = isAr ? 'rtl' : 'ltr';
      ctx.font = '700 21px "Cairo", sans-serif';
      const pillData = genres.map(g => {
        const lbl = genreLabel(g);
        return { lbl, w: ctx.measureText(lbl).width + 38 };
      });
      const pGap = 12;
      const totalPW = pillData.reduce((a, b) => a + b.w, 0) + pGap * Math.max(0, pillData.length - 1);
      let px = (W - Math.min(totalPW, W - padX * 2)) / 2;
      for (const p of pillData) {
        if (px + p.w > W - padX + 10) break;
        drawRoundedRectPath(ctx, px, cursorY, p.w, 44, 22);
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.14)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = '#e4e4e7';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.lbl, px + p.w / 2, cursorY + 23);
        px += p.w + pGap;
      }
      ctx.restore();

      // 8. Bottom Watermark Footer
      const footY = H - 64;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(padX, footY - 28);
      ctx.lineTo(W - padX, footY - 28);
      ctx.stroke();

      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.font = '700 20px "Space Grotesk", sans-serif';
      ctx.fillStyle = '#71717a';
      ctx.fillText('ANIME • MANGA • MANHWA', padX, footY);

      ctx.textAlign = 'right';
      ctx.fillStyle = pal.bright;
      ctx.fillText('rhmdan927-pixe.github.io/sayro', W - padX, footY);
      ctx.restore();

      loader?.classList.add('hidden');
    }

    function downloadTasteCard() {
      const canvas = document.getElementById('taste-card-canvas');
      if (!canvas) return;
      try {
        const link = document.createElement('a');
        link.download = `sayro-taste-${tasteCardFormat}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
        showToast(state.lang === 'ar' ? 'تم حفظ بطاقة ذوقك بجودة عالية ✨' : 'Taste Card saved ✨');
      } catch {
        showToast(state.lang === 'ar' ? 'تعذر حفظ الصورة — حاول مجدداً' : 'Failed to save image', 'danger');
      }
    }

    async function shareTasteCard() {
      const canvas = document.getElementById('taste-card-canvas');
      if (!canvas) return;
      const isAr = state.lang === 'ar';
      try {
        const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
        if (blob && navigator.canShare && navigator.share) {
          const file = new File([blob], `sayro-taste-${tasteCardFormat}.png`, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: isAr ? 'ذوقي في سايرو / SAYRØ' : 'My SAYRØ Taste Card',
              text: isAr ? 'هذا ذوقي في الأنمي والمانجا على منصة سايرو! 🔥' : 'Check out my anime & manga taste on SAYRØ! 🔥'
            });
            return;
          }
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
      downloadTasteCard();
    }

    // ---- TASTE MATCH % ENGINE (PUBLIC PROFILE) ----
    function computeTasteMatch(target, allWorks) {
      if (!target || target.isPrivate) return { isPrivate: true };
      const myLibIds = Object.keys(state.library || {});
      const targetLibIds = Array.isArray(target.publicLibrary) ? target.publicLibrary.map(x => x.id).filter(Boolean) : [];
      const myFavGenres = new Set((state.userProfile && state.userProfile.favoriteGenres) || []);
      const tgtFavGenres = new Set(Array.isArray(target.favoriteGenres) ? target.favoriteGenres : []);

      // Infer genres from libraries too for richer matching
      const myAllGenres = new Set(myFavGenres);
      const tgtAllGenres = new Set(tgtFavGenres);
      const workById = new Map(allWorks.map(w => [w.id, w]));

      myLibIds.forEach(id => { const w = workById.get(id); if (w && w.genres) w.genres.forEach(g => myAllGenres.add(g)); });
      targetLibIds.forEach(id => { const w = workById.get(id); if (w && w.genres) w.genres.forEach(g => tgtAllGenres.add(g)); });

      if (!myAllGenres.size && !myLibIds.length) return { insufficient: true };
      if (!tgtAllGenres.size && !targetLibIds.length) return { insufficient: true };

      const targetLibSet = new Set(targetLibIds);
      const sharedWorkIds = myLibIds.filter(id => targetLibSet.has(id));
      const sharedWorks = sharedWorkIds.map(id => workById.get(id)).filter(Boolean);

      const sharedGenres = Array.from(myAllGenres).filter(g => tgtAllGenres.has(g));
      const genreUnion = new Set([...myAllGenres, ...tgtAllGenres]).size || 1;
      const genreRatio = sharedGenres.length / genreUnion;

      const libUnion = new Set([...myLibIds, ...targetLibIds]).size;
      const libRatio = libUnion > 0 ? (sharedWorkIds.length / Math.min(Math.max(1, myLibIds.length), Math.max(1, targetLibIds.length))) : 0;

      // Rating proximity bonus on shared rated works
      let ratingBonus = 0;
      const tgtRatingsMap = new Map((Array.isArray(target.publicRatings) ? target.publicRatings : []).map(r => [r.id, r.score]));
      let sharedRatedCount = 0;
      let ratingSimSum = 0;
      Object.entries(state.sayroRatings || {}).forEach(([id, r]) => {
        if (r && r.userScore && tgtRatingsMap.has(id)) {
          sharedRatedCount++;
          const diff = Math.abs(Number(r.userScore) - Number(tgtRatingsMap.get(id)));
          ratingSimSum += Math.max(0, 1 - diff / 9);
        }
      });
      if (sharedRatedCount > 0) ratingBonus = (ratingSimSum / sharedRatedCount) * 14;

      // Blend: genre harmony + shared library overlap + rating closeness
      let rawPct = 18 + genreRatio * 54 + Math.min(1, libRatio) * 28 + ratingBonus;
      if (sharedWorks.length >= 3) rawPct += 6;
      const pct = Math.max(12, Math.min(99, Math.round(rawPct)));

      return { pct, sharedWorks, sharedGenres };
    }

    function renderTasteMatchCardHTML(target, allWorks) {
      const isAr = state.lang === 'ar';
      const match = computeTasteMatch(target, allWorks);
      if (match.isPrivate || match.insufficient) return '';

      let tierLbl = isAr ? 'أذواق متنوعة 🎭' : 'Different Vibes 🎭';
      let barGrad = 'from-zinc-500 to-slate-400';
      let pctCls = 'text-zinc-300';
      if (match.pct >= 82) {
        tierLbl = isAr ? 'توأم ذوق 🔥' : 'Taste Twin 🔥';
        barGrad = 'from-rose-500 via-pink-500 to-amber-400';
        pctCls = 'text-rose-400';
      } else if (match.pct >= 62) {
        tierLbl = isAr ? 'توافق عالي ✨' : 'High Match ✨';
        barGrad = 'from-emerald-400 to-cyan-400';
        pctCls = 'text-emerald-400';
      } else if (match.pct >= 40) {
        tierLbl = isAr ? 'ذوق متقارب 👍' : 'Similar Taste 👍';
        barGrad = 'from-violet-500 to-sky-400';
        pctCls = 'text-sky-400';
      }

      return `
        <div class="surface-panel rounded-2xl p-4 sm:p-5 space-y-3.5">
          <div class="flex items-center justify-between gap-3">
            <div class="space-y-0.5 min-w-0">
              <div class="flex items-center gap-2">
                <h3 class="text-sm font-extrabold text-white">${isAr ? 'توافق الذوق بينكما' : 'Taste Compatibility'}</h3>
                <span class="px-2 py-0.5 rounded-full bg-white/[0.07] border border-white/10 text-[10px] font-extrabold text-zinc-200">${tierLbl}</span>
              </div>
              <p class="text-[11px] text-zinc-400">${match.sharedWorks.length
                ? (isAr ? `تشتركان في ${match.sharedWorks.length} عمل و${match.sharedGenres.length} تصنيفات` : `${match.sharedWorks.length} shared works & ${match.sharedGenres.length} shared genres`)
                : (isAr ? `توافق محسوب من تصنيفاتكما المفضلة (${match.sharedGenres.length} تصنيفات مشتركة)` : `Based on ${match.sharedGenres.length} shared favorite genres`)}</p>
            </div>
            <div class="text-2xl sm:text-3xl font-black font-latin ${pctCls} shrink-0">${match.pct}%</div>
          </div>

          <div class="h-2.5 rounded-full bg-[#0a0b0f] border border-white/10 overflow-hidden">
            <div class="h-full rounded-full bg-gradient-to-r ${barGrad} transition-all duration-500" style="width:${match.pct}%"></div>
          </div>

          ${match.sharedGenres.length ? `
            <div class="flex flex-wrap gap-1.5">
              ${match.sharedGenres.slice(0, 6).map(g => `<span class="px-2.5 py-0.5 rounded-full bg-white/[0.05] border border-white/10 text-[10px] font-bold text-zinc-300">${escapeHTML(genreLabel(g))}</span>`).join('')}
            </div>` : ''}

          ${match.sharedWorks.length ? `
            <div class="pt-2 border-t border-white/[0.07] space-y-2">
              <span class="text-[11px] font-bold text-zinc-400 block">${isAr ? 'أعمال مشتركة بينكما:' : 'Shared Works:'}</span>
              <div class="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                ${match.sharedWorks.slice(0, 6).map(w => `
                  <button type="button" data-arg="${escapeHTML(w.id)}" onclick="closePublicProfile();openDetailModal(this.dataset.arg)" class="flex-none w-14 text-center group active:scale-95 transition">
                    <div class="aspect-[5/7] rounded-lg overflow-hidden border border-white/15 bg-[#151722] group-hover:border-white/40">${renderCoverMedia(w)}</div>
                    <span class="block text-[9px] font-bold text-zinc-300 truncate mt-1">${escapeHTML(loc(w.title))}</span>
                  </button>`).join('')}
              </div>
            </div>` : ''}
        </div>`;
    }

    // -----------------------------------------------------------------------
    // 20. PWA INSTALLER, SERVICE WORKER UPDATER & DEEP LINKING ENGINE
    // -----------------------------------------------------------------------
    const BASE_DOC_TITLE = 'سايرو / SAYRØ — منصة المانجا والمانهوا والأنمي';
    let deferredInstallPrompt = null;
    let swWaitingWorker = null;
    let pendingDeepLink = null;
    let isHandlingHashRoute = false;

    function isStandalonePWA() {
      try {
        return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
      } catch {
        return false;
      }
    }

    function isIOSDevice() {
      const ua = navigator.userAgent || '';
      return /iPad|iPhone|iPod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    }

    function setDocTitle(prefix) {
      document.title = prefix ? `${prefix} — سايرو / SAYRØ` : BASE_DOC_TITLE;
    }

    function setAppHash(hashStr) {
      if (isHandlingHashRoute) return;
      try {
        const clean = hashStr ? (hashStr.startsWith('#') ? hashStr : '#' + hashStr) : '';
        if (location.hash === clean) return;
        const base = location.pathname + location.search;
        history.replaceState(null, '', clean ? base + clean : base);
      } catch {}
    }

    function syncTopLevelHash(view) {
      if (view === 'home') {
        setAppHash('');
        setDocTitle('');
      } else {
        setAppHash('#' + view);
        setDocTitle(t(view));
      }
    }

    function buildDirectLink(hashPath) {
      const cleanHash = hashPath ? (hashPath.startsWith('#') ? hashPath : '#' + hashPath) : '';
      try {
        if (/^https?:/i.test(location.protocol)) {
          return `${location.origin}${location.pathname}${cleanHash}`;
        }
      } catch {}
      return `https://rhmdan927-pixe.github.io/sayro/${cleanHash}`;
    }

    async function copyOrShareLink(url, titleText, descText) {
      const isAr = state.lang === 'ar';
      if (navigator.share) {
        try {
          await navigator.share({ title: titleText || 'SAYRØ | سايرو', text: descText || '', url });
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(url);
          showToast(isAr ? 'تم نسخ الرابط المباشر 🔗' : 'Direct link copied 🔗');
          return;
        }
      } catch {}
      try {
        const ta = document.createElement('textarea');
        ta.value = url;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
        showToast(isAr ? 'تم نسخ الرابط المباشر 🔗' : 'Direct link copied 🔗');
      } catch {
        window.prompt(isAr ? 'انسخ الرابط المباشر:' : 'Copy direct link:', url);
      }
    }

    function shareWorkDirectLink(workId) {
      const w = getAllManga().find(x => x.id === workId);
      if (!w) return;
      const url = buildDirectLink(`#work/${encodeURIComponent(w.id)}`);
      const title = `${loc(w.title)} — سايرو / SAYRØ`;
      const desc = state.lang === 'ar' ? `شاهد تفاصيل «${loc(w.title)}» على منصة سايرو:` : `Check out "${loc(w.title)}" on SAYRØ:`;
      copyOrShareLink(url, title, desc);
    }

    function shareUserDirectLink(uid) {
      const u = (state.publicUsers || {})[uid];
      const slug = (u && u.username) ? u.username : uid;
      if (!slug) return;
      const url = buildDirectLink(`#user/${encodeURIComponent(slug)}`);
      const display = (u && u.username) ? `@${u.username}` : (u?.name || 'SAYRØ');
      const title = `${display} — سايرو / SAYRØ`;
      const desc = state.lang === 'ar' ? `حساب ${display} على منصة سايرو:` : `${display}'s profile on SAYRØ:`;
      copyOrShareLink(url, title, desc);
    }

    function shareMyProfileLink() {
      const me = getActiveUser();
      if (!me) {
        showToast(state.lang === 'ar' ? 'سجّل الدخول أولاً لمشاركة رابط حسابك' : 'Sign in first to share your profile link', 'danger');
        return;
      }
      const uname = (state.userProfile && state.userProfile.username || '').trim();
      const slug = uname || me.uid;
      const url = buildDirectLink(`#user/${encodeURIComponent(slug)}`);
      const display = uname ? `@${uname}` : me.name;
      const title = `${display} — سايرو / SAYRØ`;
      const desc = state.lang === 'ar' ? `تابعني على منصة سايرو (${display}):` : `Follow me on SAYRØ (${display}):`;
      copyOrShareLink(url, title, desc);
    }

    function resolveUserByHandleOrUid(rawKey) {
      const clean = safeDecodeURIComponent(String(rawKey || '')).replace(/^@/, '').trim();
      if (!clean) return null;
      const lower = clean.toLowerCase();
      const me = getActiveUser();
      const myUname = (state.userProfile && state.userProfile.username || '').toLowerCase();
      if (me && (me.uid === clean || (myUname && myUname === lower))) {
        return { isSelf: true, uid: me.uid };
      }
      const allUsers = Object.values(state.publicUsers || {});
      const exactUid = (state.publicUsers || {})[clean];
      if (exactUid) return { isSelf: false, uid: exactUid.uid };
      const byHandle = allUsers.find(u => u && (u.username || '').toLowerCase() === lower);
      if (byHandle) return { isSelf: false, uid: byHandle.uid };
      return null;
    }

    function handleDeepLinkHash(rawHash = location.hash) {
      const h = String(rawHash || '').trim();
      if (!h || h === '#') return false;
      if (!document.getElementById('anime-player-overlay')?.classList.contains('hidden')) {
        closeAnimePlayer(true);
      }
      isHandlingHashRoute = true;
      try {
        if (h.startsWith('#import=') || h.startsWith('#import_clip=')) {
          return receiveBridgeImportHash(h);
        }
        if (h.startsWith('#import_manga=') || h.startsWith('#import_manga_clip=')) {
          return receiveMangaBridgeHash(h);
        }
        if (h === '#owner') {
          openOwnerModal();
          return true;
        }
        if (h.startsWith('#work/')) {
          const workId = safeDecodeURIComponent(h.slice('#work/'.length)).split(/[?&#]/)[0];
          const found = getAllManga().find(x => x.id === workId);
          if (found) {
            pendingDeepLink = null;
            openDetailModal(found.id);
          } else {
            pendingDeepLink = { type: 'work', key: workId };
          }
          return true;
        }
        if (h.startsWith('#user/')) {
          const key = safeDecodeURIComponent(h.slice('#user/'.length)).split(/[?&#]/)[0];
          const match = resolveUserByHandleOrUid(key);
          if (match) {
            pendingDeepLink = null;
            if (match.isSelf) switchView('profile');
            else openPublicProfile(match.uid);
          } else {
            pendingDeepLink = { type: 'user', key };
            resolveUserFromCloud(key).then((cloudMatch) => {
              if (cloudMatch && pendingDeepLink && pendingDeepLink.type === 'user' && pendingDeepLink.key === key) {
                pendingDeepLink = null;
                isHandlingHashRoute = true;
                try {
                  if (cloudMatch.isSelf) switchView('profile');
                  else openPublicProfile(cloudMatch.uid);
                } finally { isHandlingHashRoute = false; }
              }
            });
          }
          return true;
        }
        if (h === '#chat' || h === '#chat/dms') {
          openSocialHub('dms');
          return true;
        }
        if (h === '#chat/groups') {
          openSocialHub('groups');
          return true;
        }
        const simpleViews = ['home', 'anime', 'browse', 'library', 'history', 'lists', 'profile'];
        const cleanView = h.replace(/^#/, '');
        if (simpleViews.includes(cleanView)) {
          closeAllStandaloneOverlaysForNav();
          switchView(cleanView);
          return true;
        }
      } finally {
        isHandlingHashRoute = false;
      }
      return false;
    }

    function tryResolvePendingDeepLink() {
      if (!pendingDeepLink) return;
      if (pendingDeepLink.type === 'work') {
        const found = getAllManga().find(x => x.id === pendingDeepLink.key);
        if (found) {
          pendingDeepLink = null;
          isHandlingHashRoute = true;
          try { openDetailModal(found.id); } finally { isHandlingHashRoute = false; }
        }
      } else if (pendingDeepLink.type === 'user') {
        const match = resolveUserByHandleOrUid(pendingDeepLink.key);
        if (match) {
          pendingDeepLink = null;
          isHandlingHashRoute = true;
          try {
            if (match.isSelf) switchView('profile');
            else openPublicProfile(match.uid);
          } finally { isHandlingHashRoute = false; }
        }
      }
    }

    function updatePwaInstallUI() {
      const btn = document.getElementById('hdr-pwa-install-btn');
      const lbl = document.getElementById('hdr-pwa-install-lbl');
      const isAr = state.lang === 'ar';
      if (lbl) lbl.textContent = isAr ? 'تثبيت التطبيق' : 'Install App';
      if (btn) {
        if (isStandalonePWA()) {
          btn.classList.add('hidden');
          btn.classList.remove('inline-flex');
        } else {
          btn.classList.remove('hidden');
          btn.classList.add('inline-flex');
        }
      }
      const upLbl = document.getElementById('pwa-update-lbl');
      const upBtn = document.getElementById('pwa-update-btn');
      if (upLbl) upLbl.textContent = isAr ? 'تحديث جديد متوفر لسايرو' : 'New SAYRØ update ready';
      if (upBtn) upBtn.textContent = isAr ? 'تحديث الآن' : 'Update Now';
    }

    function openPwaInstallModal() {
      const modal = document.getElementById('pwa-install-modal');
      const body = document.getElementById('pwa-install-modal-body');
      if (!modal || !body) return;
      const isAr = state.lang === 'ar';
      const installed = isStandalonePWA();
      const ios = isIOSDevice();

      let actionBlock = '';
      if (installed) {
        actionBlock = `
          <div class="p-4 rounded-2xl bg-emerald-500/12 border border-emerald-500/30 text-center space-y-1.5">
            <p class="text-sm font-extrabold text-emerald-300">✅ ${isAr ? 'تطبيق سايرو مثبّت ويعمل بكامل الشاشة!' : 'SAYRØ is already installed!'}</p>
            <p class="text-xs text-zinc-300">${isAr ? 'استمتع بسرعة التصفح والوصول الفوري من شاشتك الرئيسية.' : 'Enjoy fast full-screen access right from your home screen.'}</p>
          </div>`;
      } else if (deferredInstallPrompt) {
        actionBlock = `
          <button type="button" onclick="triggerNativePwaInstall()" class="w-full py-3.5 rounded-2xl accent-bg text-white text-sm font-extrabold shadow-xl active:scale-95 flex items-center justify-center gap-2">
            <span>📲</span>
            <span>${isAr ? 'تثبيت تطبيق سايرو الآن' : 'Install SAYRØ App Now'}</span>
          </button>`;
      } else if (ios) {
        actionBlock = `
          <div class="p-4 rounded-2xl bg-[#0a0b0f] border border-white/10 space-y-3 text-xs">
            <p class="font-extrabold text-white">${isAr ? 'خطوات التثبيت على الآيفون والآيباد (سفاري):' : 'How to install on iPhone / iPad (Safari):'}</p>
            <div class="flex items-start gap-2.5">
              <span class="w-6 h-6 rounded-full accent-bg text-white font-extrabold flex items-center justify-center shrink-0 font-latin">1</span>
              <p class="text-zinc-200 leading-relaxed pt-0.5">${isAr ? 'اضغط على زر <strong>المشاركة</strong> أسفل الشاشة (المربع الذي يخرج منه سهم للأعلى ⬆️).' : 'Tap the <strong>Share</strong> button at the bottom of Safari (square with up arrow ⬆️).'}</p>
            </div>
            <div class="flex items-start gap-2.5">
              <span class="w-6 h-6 rounded-full accent-bg text-white font-extrabold flex items-center justify-center shrink-0 font-latin">2</span>
              <p class="text-zinc-200 leading-relaxed pt-0.5">${isAr ? 'اسحب للأعلى واختر <strong>«إضافة إلى الشاشة الرئيسية»</strong> (Add to Home Screen ➕).' : 'Scroll down and tap <strong>"Add to Home Screen"</strong> ➕.'}</p>
            </div>
            <div class="flex items-start gap-2.5">
              <span class="w-6 h-6 rounded-full accent-bg text-white font-extrabold flex items-center justify-center shrink-0 font-latin">3</span>
              <p class="text-zinc-200 leading-relaxed pt-0.5">${isAr ? 'اضغط <strong>«إضافة»</strong> أعلى الشاشة — سيظهر أيقونة <strong>SAYRØ</strong> كتطبيق مستقل!' : 'Tap <strong>"Add"</strong> — SAYRØ will appear as a standalone app!'}</p>
            </div>
          </div>`;
      } else {
        actionBlock = `
          <div class="p-4 rounded-2xl bg-[#0a0b0f] border border-white/10 space-y-2.5 text-xs">
            <p class="font-extrabold text-white">${isAr ? 'خطوات التثبيت على المتصفح:' : 'How to install on your browser:'}</p>
            <p class="text-zinc-300 leading-relaxed">${isAr
              ? 'افتح قائمة المتصفح (⋮ أو أيقونة التثبيت في شريط العنوان) ثم اختر <strong>«تثبيت التطبيق»</strong> أو <strong>«إضافة إلى الشاشة الرئيسية»</strong>.'
              : 'Open your browser menu (⋮ or install icon in the address bar) and select <strong>"Install App"</strong> or <strong>"Add to Home Screen"</strong>.'}</p>
          </div>`;
      }

      body.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-3">
            <img src="./icon-192.png" alt="SAYRØ" class="w-12 h-12 rounded-2xl border border-white/15 shadow-lg" onerror="this.style.display='none'" />
            <div>
              <h3 class="text-base font-extrabold text-white">${isAr ? 'تطبيق سايرو / SAYRØ' : 'SAYRØ App'}</h3>
              <p class="text-[11px] text-zinc-400">${isAr ? 'تطبيق ويب مستقل وسريع (PWA)' : 'Fast Standalone Web App (PWA)'}</p>
            </div>
          </div>
          <button type="button" aria-label="إغلاق / Close" onclick="closePwaInstallModal()" class="w-8 h-8 rounded-full bg-white/[0.08] hover:bg-white/15 text-zinc-300 hover:text-white flex items-center justify-center text-xs">✕</button>
        </div>
        <div class="grid grid-cols-3 gap-2 text-center text-[11px]">
          <div class="p-2.5 rounded-xl bg-[#0a0b0f] border border-white/[0.07]"><span class="text-base block mb-0.5">📱</span><span class="font-bold text-zinc-200">${isAr ? 'ملء الشاشة' : 'Fullscreen'}</span></div>
          <div class="p-2.5 rounded-xl bg-[#0a0b0f] border border-white/[0.07]"><span class="text-base block mb-0.5">⚡</span><span class="font-bold text-zinc-200">${isAr ? 'فتح فوري' : 'Instant Load'}</span></div>
          <div class="p-2.5 rounded-xl bg-[#0a0b0f] border border-white/[0.07]"><span class="text-base block mb-0.5">🔗</span><span class="font-bold text-zinc-200">${isAr ? 'روابط مباشرة' : 'Deep Links'}</span></div>
        </div>
        ${actionBlock}`;
      modal.classList.remove('hidden');
      lockBodyScroll();
    }

    function closePwaInstallModal() {
      document.getElementById('pwa-install-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    async function triggerNativePwaInstall() {
      if (!deferredInstallPrompt) return;
      try {
        deferredInstallPrompt.prompt();
        const res = await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        if (res && res.outcome === 'accepted') {
          closePwaInstallModal();
          updatePwaInstallUI();
          showToast(state.lang === 'ar' ? 'جاري تثبيت تطبيق سايرو ✨' : 'Installing SAYRØ App ✨');
        }
      } catch {}
    }

    function applyPwaUpdate() {
      document.getElementById('pwa-update-banner')?.classList.add('hidden');
      let reloaded = false;
      const doReload = () => {
        if (reloaded) return;
        reloaded = true;
        location.reload();
      };
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener('controllerchange', doReload, { once: true });
      }
      if (swWaitingWorker) {
        try { swWaitingWorker.postMessage({ type: 'SKIP_WAITING' }); } catch {}
      }
      // Safety fallback if controllerchange does not fire
      setTimeout(doReload, 1500);
    }

    function initPwaAndDeepLinks() {
      updatePwaInstallUI();

      window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredInstallPrompt = e;
        updatePwaInstallUI();
      });

      window.addEventListener('appinstalled', () => {
        deferredInstallPrompt = null;
        markPwaInstalledLocally();
        sendAnalyticsHeartbeat(true);
        updatePwaInstallUI();
        closePwaInstallModal();
        showToast(state.lang === 'ar' ? 'تم تثبيت تطبيق سايرو بنجاح 🎉' : 'SAYRØ App installed 🎉');
      });

      window.addEventListener('hashchange', () => {
        handleDeepLinkHash(location.hash);
      });
      setTimeout(checkDailyAiringReminders, 1200);

      if ('serviceWorker' in navigator && /^https?:/i.test(location.protocol)) {
        navigator.serviceWorker.register('./sw.js', { scope: './' }).then((reg) => {
          if (reg.waiting) {
            swWaitingWorker = reg.waiting;
            document.getElementById('pwa-update-banner')?.classList.remove('hidden');
          }
          reg.addEventListener('updatefound', () => {
            const nw = reg.installing;
            if (!nw) return;
            nw.addEventListener('statechange', () => {
              if (nw.state === 'installed' && navigator.serviceWorker.controller) {
                swWaitingWorker = nw;
                document.getElementById('pwa-update-banner')?.classList.remove('hidden');
              }
            });
          });
        }).catch(() => {});
      }
    }

    // ---- MARVEL-STYLE MANGA & ANIME FLIP-REEL CINEMATIC INTRO (5.5s, SILENT, BESPOKE EMBLEM) ----
    let sayroSplashDismissed = false;
    let sayroSplashRaf = null;
    const introArtworkDeck = [];

    function buildProceduralMangaPanel(variant) {
      const c = document.createElement('canvas');
      c.width = 480;
      c.height = 680;
      const g = c.getContext('2d');

      // Deep monochrome manga paper base
      g.fillStyle = variant % 2 === 0 ? '#11131a' : '#e6e4df';
      g.fillRect(0, 0, c.width, c.height);

      // Subtle Ben-Day halftone screentone texture
      g.fillStyle = variant % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(10,12,18,0.09)';
      for (let y = 6; y < c.height; y += 12) {
        for (let x = (y % 24 === 0 ? 6 : 12); x < c.width; x += 12) {
          g.beginPath();
          g.arc(x, y, 2.2, 0, Math.PI * 2);
          g.fill();
        }
      }

      // Authentic asymmetrical Japanese manga page panel layout with bold gutters
      const gutter = 12;
      const splitY1 = 190 + (variant * 37) % 110;
      const splitY2 = 430 + (variant * 29) % 90;
      const slant = (variant % 2 === 0 ? 1 : -1) * 34;

      const panels = [
        [[14, 14], [466, 14], [466, splitY1 - slant], [14, splitY1 + slant]],
        [[14, splitY1 + slant + gutter], [230, splitY1 + gutter], [208, splitY2], [14, splitY2 - 18]],
        [[244, splitY1 + gutter], [466, splitY1 - slant + gutter], [466, splitY2 + 18], [222, splitY2]],
        [[14, splitY2 - 18 + gutter], [466, splitY2 + 18 + gutter], [466, 666], [14, 666]]
      ];

      panels.forEach((poly, pi) => {
        g.save();
        g.beginPath();
        g.moveTo(poly[0][0], poly[0][1]);
        for (let k = 1; k < poly.length; k++) g.lineTo(poly[k][0], poly[k][1]);
        g.closePath();
        g.clip();

        // Dramatic panel fill (ink-wash / anime twilight / crimson impact)
        const darkPanel = (variant + pi) % 2 === 0;
        const grad = g.createLinearGradient(poly[0][0], poly[0][1], poly[2][0], poly[2][1]);
        if (pi === (variant % 4)) {
          grad.addColorStop(0, '#2a0712');
          grad.addColorStop(0.55, '#9f1239');
          grad.addColorStop(1, '#0c0d13');
        } else if (darkPanel) {
          grad.addColorStop(0, '#0a0c12');
          grad.addColorStop(0.6, '#232836');
          grad.addColorStop(1, '#090a0f');
        } else {
          grad.addColorStop(0, '#f4f4f2');
          grad.addColorStop(0.65, '#c8ccd6');
          grad.addColorStop(1, '#8b92a4');
        }
        g.fillStyle = grad;
        g.fillRect(0, 0, c.width, c.height);

        // Center of panel
        const cx = (poly[0][0] + poly[2][0]) * 0.5;
        const cy = (poly[0][1] + poly[2][1]) * 0.5;

        // Manga action speed-lines / impact focus burst
        g.strokeStyle = darkPanel ? 'rgba(255,255,255,0.22)' : 'rgba(10,12,18,0.26)';
        for (let s = 0; s < 36; s++) {
          const ang = (s / 36) * Math.PI * 2 + variant * 0.25;
          const r1 = 36 + ((s * 17) % 55);
          const r2 = 280;
          g.lineWidth = s % 4 === 0 ? 2.4 : 1;
          g.beginPath();
          g.moveTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
          g.lineTo(cx + Math.cos(ang) * r2, cy + Math.sin(ang) * r2);
          g.stroke();
        }

        // Stylized anime/manga silhouette motif inside each panel
        if (pi === 0) {
          // Dramatic slash arc across sky + eclipse moon
          g.fillStyle = 'rgba(244,244,245,0.85)';
          g.beginPath();
          g.arc(cx + 65, cy - 10, 42, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = '#f43f5e';
          g.lineWidth = 7;
          g.beginPath();
          g.moveTo(cx - 190, cy + 75);
          g.quadraticCurveTo(cx, cy - 35, cx + 210, cy - 65);
          g.stroke();
        } else if (pi === 1 || pi === 2) {
          // Dramatic manga character eye / close-up framing + ink shadows
          g.fillStyle = darkPanel ? '#f4f4f5' : '#0b0c12';
          g.beginPath();
          g.moveTo(cx - 80, cy);
          g.quadraticCurveTo(cx, cy - 38, cx + 80, cy - 6);
          g.quadraticCurveTo(cx, cy + 28, cx - 80, cy);
          g.fill();
          g.fillStyle = pi === 1 ? '#e11d48' : '#090b10';
          g.beginPath();
          g.arc(cx + 4, cy - 3, 15, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = '#ffffff';
          g.beginPath();
          g.arc(cx + 9, cy - 8, 4.5, 0, Math.PI * 2);
          g.fill();
        } else {
          // Dramatic skyline / horizon silhouettes
          g.fillStyle = '#07080d';
          for (let b = 0; b < 11; b++) {
            const bw = 28 + ((b * 19 + variant * 11) % 34);
            const bh = 45 + ((b * 37 + variant * 23) % 95);
            g.fillRect(14 + b * 42, 666 - bh, bw, bh);
          }
          // Vertical manga rain / speed streaks
          g.strokeStyle = 'rgba(255,255,255,0.24)';
          g.lineWidth = 1.4;
          for (let r = 0; r < 18; r++) {
            const rx = 24 + ((r * 53 + variant * 19) % 440);
            const ry = 480 + ((r * 29) % 140);
            g.beginPath();
            g.moveTo(rx, ry);
            g.lineTo(rx - 12, ry + 54);
            g.stroke();
          }
        }

        // Bold manga panel ink border
        g.restore();
        g.strokeStyle = '#050609';
        g.lineWidth = 4.5;
        g.beginPath();
        g.moveTo(poly[0][0], poly[0][1]);
        for (let k = 1; k < poly.length; k++) g.lineTo(poly[k][0], poly[k][1]);
        g.closePath();
        g.stroke();
      });

      return c;
    }

    function seedIntroArtworkDeck() {
      // 1) Instant 0ms procedural manga page panels (6 varied comic sheets)
      for (let i = 0; i < 6; i++) {
        introArtworkDeck.push({ src: buildProceduralMangaPanel(i), isManga: true });
      }
      // 2) Weave in real cached anime & manga artwork from AniList cache!
      const seen = new Set();
      Object.values(coverCache || {}).forEach((entry) => {
        if (seen.size >= 16) return;
        const url = sanitizeURL((entry && (entry.banner || entry.cover)) || '');
        if (!url || seen.has(url)) return;
        seen.add(url);
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          if (img.naturalWidth > 40) {
            // Interleave real anime/manga frames between manga pages
            const insertAt = Math.min(introArtworkDeck.length, 1 + (seen.size * 2) % (introArtworkDeck.length + 1));
            introArtworkDeck.splice(insertAt, 0, { src: img, isManga: false });
          }
        };
        img.src = url;
      });
    }

    function dismissSayroSplash(forceImmediate = false) {
      const el = document.getElementById('sayro-splash');
      if (sayroSplashDismissed) {
        if (el) {
          el.classList.add('is-leaving');
          if (forceImmediate) el.classList.add('is-gone');
        }
        return;
      }
      sayroSplashDismissed = true;
      if (sayroSplashRaf) { cancelAnimationFrame(sayroSplashRaf); sayroSplashRaf = null; }
      try {
        if (deferredRenderAfterSplash) {
          deferredRenderAfterSplash = false;
          renderCurrentView(true);
        }
      } catch (e) {
        logSiteError('Splash Dismiss Render', (e && e.message) || 'Render failed');
      } finally {
        if (el) {
          el.classList.add('is-leaving');
          setTimeout(() => el.classList.add('is-gone'), forceImmediate ? 260 : 680);
        }
        setTimeout(() => {
          try { maybeShowWelcomeAuthPrompt(); } catch {}
          try { scheduleTourForScreen(currentView || 'home', 820); } catch {}
        }, 420);
      }
    }

    function startSayroMarvelIntro() {
      const overlay = document.getElementById('sayro-splash');
      const canvas = document.getElementById('sayro-intro-canvas');
      if (!overlay || !canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) { dismissSayroSplash(); return; }

      seedIntroArtworkDeck();

      const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const TOTAL_MS = prefersReduced ? 1200 : 5500;
      let startTime = 0;

      // Offscreen mask canvas for crisp Marvel-style cutout & seamless masked metallic sheen
      const maskCanvas = document.createElement('canvas');
      const mCtx = maskCanvas.getContext('2d');

      const resize = () => {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        const maskDpr = Math.min(dpr, 1.25);
        const w = Math.max(320, window.innerWidth);
        const h = Math.max(320, window.innerHeight);
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        maskCanvas.width = Math.round(w * maskDpr);
        maskCanvas.height = Math.round(h * maskDpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        mCtx.setTransform(maskDpr, 0, 0, maskDpr, 0, 0);
      };
      resize();
      window.addEventListener('resize', resize);

      const clamp01 = (v) => Math.max(0, Math.min(1, v));
      const easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3);
      const easeInOutQuart = (x) => {
        const t = clamp01(x);
        return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
      };
      const easeOutExpo = (x) => {
        const t = clamp01(x);
        return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
      };

      function drawCoverFit(targetCtx, imgEl, x, y, w, h, zoom = 1, offsetX = 0, offsetY = 0) {
        const iw = imgEl.naturalWidth || imgEl.width || 480;
        const ih = imgEl.naturalHeight || imgEl.height || 680;
        const scale = Math.max(w / iw, h / ih) * zoom;
        const dw = iw * scale;
        const dh = ih * scale;
        const dx = x + (w - dw) * 0.5 + offsetX;
        const dy = y + (h - dh) * 0.5 + offsetY;
        targetCtx.drawImage(imgEl, dx, dy, dw, dh);
      }

      // Draw the redesigned bespoke SAYRØ Split-Eclipse Ring + Tapered Katana Slash geometry
      function traceSplitRingArcs(targetCtx, cx, cy, r, lineW, drawProgress = 1) {
        // Upper-left crescent arc (from 142deg to 308deg)
        const gapRad = 0.24;
        const a1Start = Math.PI * 0.75 + gapRad;
        const a1End = Math.PI * 1.75 - gapRad;
        const a2Start = -Math.PI * 0.25 + gapRad;
        const a2End = Math.PI * 0.75 - gapRad;
        const p = clamp01(drawProgress);
        targetCtx.lineWidth = lineW;
        targetCtx.lineCap = 'butt';
        targetCtx.beginPath();
        targetCtx.arc(cx, cy, r, a1Start, a1Start + (a1End - a1Start) * p);
        targetCtx.stroke();
        targetCtx.beginPath();
        targetCtx.arc(cx, cy, r, a2Start, a2Start + (a2End - a2Start) * p);
        targetCtx.stroke();
      }

      function traceTaperedBlade(targetCtx, cx, cy, len, thickness, progress = 1) {
        const p = clamp01(progress);
        if (p <= 0.001) return;
        // Diagonal bottom-left to top-right
        const x0 = cx - len * 0.72;
        const y0 = cy + len * 0.72;
        const x1 = cx + len * 0.72;
        const y1 = cy - len * 0.72;
        const curX = x0 + (x1 - x0) * p;
        const curY = y0 + (y1 - y0) * p;
        const midX = x0 + (curX - x0) * 0.52;
        const midY = y0 + (curY - y0) * 0.52;
        // Perpendicular unit vector
        const nx = -0.7071;
        const ny = -0.7071;
        const hw = thickness * (0.55 + 0.45 * p);
        targetCtx.beginPath();
        targetCtx.moveTo(x0, y0);
        targetCtx.lineTo(midX + nx * hw, midY + ny * hw);
        targetCtx.lineTo(curX, curY);
        targetCtx.lineTo(midX - nx * hw, midY - ny * hw);
        targetCtx.closePath();
      }

      const renderFrame = (now) => {
        if (sayroSplashDismissed) {
          window.removeEventListener('resize', resize);
          return;
        }
        if (!startTime) startTime = now;
        const elapsed = Math.max(0, now - startTime);
        const tSec = elapsed / 1000;
        const w = window.innerWidth;
        const h = window.innerHeight;
        const cx = w * 0.5;
        const cy = h * 0.455;
        const baseUnit = Math.min(w, h);
        const ringR = Math.max(46, Math.min(72, baseUnit * 0.14));

        // 1) Pure obsidian backdrop
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#040508';
        ctx.fillRect(0, 0, w, h);

        // Rising Marvel-style illumination curve: starts very dim (0.08), swells smoothly to full radiance by 3.45s
        const lumRamp = 0.08 + 0.92 * easeInOutQuart(tSec / 3.45);
        // Background manga reel fades out as final emblem forges (3.15s -> 4.3s)
        const bgReelFade = tSec < 3.15 ? 1 : (1 - easeOutCubic((tSec - 3.15) / 1.15));
        const deckLen = Math.max(1, introArtworkDeck.length);

        // Rapid Marvel flip tempo (smoothly paced, GPU-friendly)
        const flipIdx = Math.floor(
          tSec < 1.0 ? (tSec * 4.2) :
          tSec < 3.2 ? (4.2 + (tSec - 1.0) * 7.6) :
          (21 + (tSec - 3.2) * 3.5)
        );
        const curArt = introArtworkDeck[flipIdx % deckLen];
        const nextArt = introArtworkDeck[(flipIdx + 3) % deckLen];

        // 2) Full-bleed dim manga/anime background stage (ZERO ctx.filter -> buttery 60fps on iOS!)
        if (bgReelFade > 0.005 && curArt && curArt.src) {
          const bgScale = 1.24 - 0.16 * easeOutCubic(tSec / 3.8);
          ctx.save();
          ctx.globalAlpha = (0.04 + 0.24 * lumRamp) * bgReelFade;
          drawCoverFit(ctx, curArt.src, 0, 0, w, h, bgScale, Math.sin(tSec * 1.4) * 14, Math.cos(tSec * 1.1) * 10);
          ctx.restore();

          // Dark cinematic vignette + crimson cinema atmosphere
          const vig = ctx.createRadialGradient(cx, cy, ringR * 0.6, cx, cy, Math.max(w, h) * 0.72);
          vig.addColorStop(0, `rgba(225, 29, 72, ${(0.04 + 0.16 * lumRamp) * bgReelFade})`);
          vig.addColorStop(0.42, `rgba(6, 7, 12, ${(0.62 + 0.25 * (1 - lumRamp))})`);
          vig.addColorStop(1, 'rgba(3, 4, 7, 0.96)');
          ctx.fillStyle = vig;
          ctx.fillRect(0, 0, w, h);
        } else {
          // Subtle sculptural studio lighting behind the finished mark
          const finGlow = ctx.createRadialGradient(cx, cy, ringR * 0.15, cx, cy, Math.max(w, h) * 0.52);
          finGlow.addColorStop(0, 'rgba(225, 29, 72, 0.16)');
          finGlow.addColorStop(0.45, 'rgba(18, 20, 30, 0.22)');
          finGlow.addColorStop(1, 'rgba(4, 5, 8, 0)');
          ctx.fillStyle = finGlow;
          ctx.fillRect(0, 0, w, h);
        }

        // Camera pull-back scale for the centerpiece emblem + title
        const camScale = 1.42 - 0.42 * easeOutExpo(tSec / 3.6);
        // Solidification factor (0 = live manga/anime shots inside logo, 1 = crisp solid sculpted logo)
        const solidMix = easeInOutQuart((tSec - 2.95) / 1.05);
        // Slash cut progress (3.05s -> 3.65s)
        const slashProg = easeOutExpo((tSec - 3.05) / 0.62);

        // 3) MARVEL-STYLE MASKED CUTOUT LAYER: Live Manga Panels & Anime Scenes INSIDE the SAYRØ Emblem + Giant Typography!
        const reelInsideAlpha = (1 - solidMix) * clamp01(tSec / 0.55);
        if (reelInsideAlpha > 0.01 && nextArt && nextArt.src) {
          mCtx.save();
          mCtx.clearRect(0, 0, w, h);

          // Step A: Draw mask shapes (the bold Ø ring + giant SAYRØ wordmark silhouette)
          mCtx.save();
          mCtx.translate(cx, cy);
          mCtx.scale(camScale, camScale);
          mCtx.translate(-cx, -cy);

          mCtx.fillStyle = '#ffffff';
          mCtx.strokeStyle = '#ffffff';
          // Bold thick ring silhouette for maximum visual window into manga/anime scenes
          traceSplitRingArcs(mCtx, cx, cy, ringR, ringR * 0.28, easeOutCubic(tSec / 1.05));
          // Inner filled aperture window during peak flip reel (fades out cleanly as ring hollows out!)
          const apertureAlpha = clamp01(tSec / 0.7) * (1 - easeInOutQuart((tSec - 2.55) / 0.75));
          if (apertureAlpha > 0.02) {
            mCtx.globalAlpha = apertureAlpha;
            mCtx.beginPath();
            mCtx.arc(cx, cy, ringR * 0.86, 0, Math.PI * 2);
            mCtx.fill();
            mCtx.globalAlpha = 1;
          }

          // Giant editorial SAYRØ typography masked window underneath
          const wordY = cy + ringR + Math.max(44, ringR * 0.78);
          const enSize = Math.max(28, Math.min(54, w * 0.11));
          mCtx.font = `800 ${enSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
          mCtx.textAlign = 'center';
          mCtx.textBaseline = 'middle';
          const spacedEn = 'S A Y R Ø';
          mCtx.fillText(spacedEn, cx, wordY);
          mCtx.restore();

          // Step B: Composite bright flipping manga/anime shots STRICTLY INSIDE the mask
          mCtx.globalCompositeOperation = 'source-in';
          const panelZoom = 1.12 + 0.16 * ((flipIdx % 5) / 5);
          const panX = ((flipIdx % 3) - 1) * 28;
          const panY = (((flipIdx + 1) % 3) - 1) * 22;
          drawCoverFit(mCtx, nextArt.src, 0, 0, w, h, panelZoom, panX, panY);

          // Dim-to-bright Marvel illumination curve + crimson studio tint (100% GPU, zero CPU filter lag!)
          const dimVeil = Math.max(0, 0.72 * (1 - lumRamp));
          if (dimVeil > 0.01) {
            mCtx.fillStyle = `rgba(4, 5, 8, ${dimVeil.toFixed(3)})`;
            mCtx.fillRect(0, 0, w, h);
          }
          const tintGrad = mCtx.createLinearGradient(cx - ringR * 2, cy - ringR, cx + ringR * 2, cy + ringR * 2);
          tintGrad.addColorStop(0, `rgba(255, 255, 255, ${(0.04 + 0.16 * lumRamp).toFixed(2)})`);
          tintGrad.addColorStop(0.5, `rgba(225, 29, 72, ${(0.16 + 0.14 * (1 - lumRamp)).toFixed(2)})`);
          tintGrad.addColorStop(1, 'rgba(12, 14, 22, 0.22)');
          mCtx.fillStyle = tintGrad;
          mCtx.fillRect(0, 0, w, h);
          mCtx.restore();

          // Paint masked reel onto main canvas
          ctx.save();
          ctx.globalAlpha = reelInsideAlpha;
          ctx.drawImage(maskCanvas, 0, 0, w, h);
          ctx.restore();
        }

        // 4) SCULPTED FINAL REDESIGNED SAYRØ EMBLEM (Forges cleanly from the light & slash!)
        ctx.save();
        ctx.translate(cx, cy);
        ctx.scale(camScale, camScale);
        ctx.translate(-cx, -cy);

        // Precision outer rim hairline trace during flip phase -> solid metallic split-eclipse arcs
        const ringAlpha = clamp01(0.18 * lumRamp + 0.82 * solidMix);
        if (ringAlpha > 0.02) {
          const ringGrad = ctx.createLinearGradient(cx - ringR, cy - ringR, cx + ringR, cy + ringR);
          ringGrad.addColorStop(0, '#ffffff');
          ringGrad.addColorStop(0.5, '#e4e4e7');
          ringGrad.addColorStop(1, '#a1a1aa');
          ctx.save();
          ctx.globalAlpha = ringAlpha;
          ctx.strokeStyle = ringGrad;
          ctx.shadowColor = `rgba(255, 255, 255, ${(0.28 * lumRamp).toFixed(2)})`;
          ctx.shadowBlur = 16;
          traceSplitRingArcs(ctx, cx, cy, ringR, Math.max(7, ringR * 0.175), easeOutCubic(tSec / 1.1));
          ctx.restore();
        }

        // Precision inner orbital hairline accent (rotates slowly into lock)
        if (solidMix > 0.05) {
          ctx.save();
          ctx.globalAlpha = 0.34 * solidMix;
          ctx.strokeStyle = '#f4f4f5';
          ctx.lineWidth = 1.35;
          ctx.setLineDash([ringR * 1.1, ringR * 0.48]);
          ctx.translate(cx, cy);
          ctx.rotate(-0.45 + 0.45 * solidMix);
          ctx.beginPath();
          ctx.arc(0, 0, ringR * 0.68, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Razor-Sharp Tapered Crimson Katana Slash cutting diagonally through the ring!
        if (slashProg > 0.001) {
          const bladeGrad = ctx.createLinearGradient(cx - ringR, cy + ringR, cx + ringR, cy - ringR);
          bladeGrad.addColorStop(0, '#be123c');
          bladeGrad.addColorStop(0.45, '#f43f5e');
          bladeGrad.addColorStop(0.75, '#fb7185');
          bladeGrad.addColorStop(1, '#ffe4e6');

          ctx.save();
          ctx.shadowColor = 'rgba(244, 63, 94, 0.72)';
          ctx.shadowBlur = 22 * (1.2 - 0.5 * solidMix);
          traceTaperedBlade(ctx, cx, cy, ringR * 1.32, Math.max(4.5, ringR * 0.115), slashProg);
          ctx.fillStyle = bladeGrad;
          ctx.fill();

          // Fine crisp specular highlight along the blade's spine
          ctx.shadowBlur = 0;
          ctx.globalAlpha = 0.65 * slashProg;
          ctx.strokeStyle = 'rgba(255,255,255,0.75)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(cx - ringR * 0.75, cy + ringR * 0.75);
          ctx.lineTo(cx - ringR * 0.75 + ringR * 1.5 * slashProg, cy + ringR * 0.75 - ringR * 1.5 * slashProg);
          ctx.stroke();
          ctx.restore();

          // Brief anamorphic horizontal lens flash right when the slash locks (3.35s -> 4.05s)
          const flashWindow = 1 - Math.abs((tSec - 3.55) / 0.42);
          if (flashWindow > 0) {
            const fa = Math.pow(flashWindow, 2) * 0.75;
            const flare = ctx.createLinearGradient(cx - ringR * 3.2, cy, cx + ringR * 3.2, cy);
            flare.addColorStop(0, 'rgba(244, 63, 94, 0)');
            flare.addColorStop(0.35, `rgba(244, 63, 94, ${(fa * 0.45).toFixed(3)})`);
            flare.addColorStop(0.5, `rgba(255, 255, 255, ${fa.toFixed(3)})`);
            flare.addColorStop(0.65, `rgba(244, 63, 94, ${(fa * 0.45).toFixed(3)})`);
            flare.addColorStop(1, 'rgba(244, 63, 94, 0)');
            ctx.save();
            ctx.fillStyle = flare;
            ctx.fillRect(cx - ringR * 3.2, cy - 2.5, ringR * 6.4, 5);
            ctx.restore();
          }
        }

        // 5) FINAL EDITORIAL WORDMARK LOCKUP: SAYRØ | سايرو
        const wordY = cy + ringR + Math.max(44, ringR * 0.78);
        const enSize = Math.max(26, Math.min(44, w * 0.088));
        const arSize = Math.max(30, Math.min(50, w * 0.098));
        const lockupAlpha = easeOutCubic((tSec - 3.15) / 0.85);

        if (lockupAlpha > 0.01) {
          const settleY = (1 - lockupAlpha) * 14;
          const tracking = 0.34 - 0.14 * lockupAlpha;
          ctx.save();
          ctx.globalAlpha = lockupAlpha;
          ctx.textBaseline = 'middle';

          // Draw wide-tracked "SAYRØ" cleanly centered on top line, "سايرو" refined below
          const letters = ['S', 'A', 'Y', 'R', 'Ø'];
          ctx.font = `700 ${enSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
          ctx.textAlign = 'center';
          const step = enSize * (0.64 + tracking);
          const startX = cx - step * 2;
          letters.forEach((ch, idx) => {
            ctx.fillStyle = idx === 4 ? '#f43f5e' : '#f4f4f5';
            ctx.shadowColor = idx === 4 ? 'rgba(244, 63, 94, 0.5)' : 'rgba(255, 255, 255, 0.16)';
            ctx.shadowBlur = idx === 4 ? 14 : 6;
            ctx.fillText(ch, startX + idx * step, wordY + settleY);
          });

          // Fine hairline divider + Arabic "سايرو" underneath
          const arAlpha = easeOutCubic((tSec - 3.55) / 0.75);
          if (arAlpha > 0.01) {
            ctx.globalAlpha = arAlpha;
            const lineW = Math.min(120, enSize * 2.8) * arAlpha;
            const lineGrad = ctx.createLinearGradient(cx - lineW, 0, cx + lineW, 0);
            lineGrad.addColorStop(0, 'rgba(255,255,255,0)');
            lineGrad.addColorStop(0.5, 'rgba(244,63,94,0.55)');
            lineGrad.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = lineGrad;
            ctx.shadowBlur = 0;
            ctx.fillRect(cx - lineW * 0.5, wordY + enSize * 0.68 + settleY, lineW, 1.2);

            ctx.font = `400 ${arSize}px "Lalezar", "Cairo", system-ui, sans-serif`;
            ctx.fillStyle = '#ffffff';
            ctx.shadowColor = 'rgba(0,0,0,0.6)';
            ctx.shadowBlur = 12;
            ctx.fillText('سايرو', cx, wordY + enSize * 1.48 + settleY * 0.7);
          }
          ctx.restore();
        }

        // Seamless Metallic Sheen STRICTLY MASKED to the emblem & letters (ZERO rectangle box!)
        if (tSec >= 4.15 && tSec <= 5.1) {
          const sp = easeInOutQuart((tSec - 4.15) / 0.95);
          const sweepX = cx - ringR * 2.8 + ringR * 5.6 * sp;
          const sheenFade = Math.sin(clamp01((tSec - 4.15) / 0.95) * Math.PI);
          mCtx.save();
          mCtx.globalCompositeOperation = 'source-over';
          mCtx.clearRect(0, 0, w, h);

          // Trace ONLY the exact logo ring + blade + SAYRØ & سايرو shapes as the mask
          mCtx.strokeStyle = '#ffffff';
          mCtx.fillStyle = '#ffffff';
          traceSplitRingArcs(mCtx, cx, cy, ringR, Math.max(7, ringR * 0.175), 1);
          traceTaperedBlade(mCtx, cx, cy, ringR * 1.32, Math.max(4.5, ringR * 0.115), 1);
          mCtx.fill();

          const letters = ['S', 'A', 'Y', 'R', 'Ø'];
          const enStep = enSize * 0.84;
          const enStartX = cx - enStep * 2;
          mCtx.font = `700 ${enSize}px "Space Grotesk", "Inter", system-ui, sans-serif`;
          mCtx.textAlign = 'center';
          mCtx.textBaseline = 'middle';
          letters.forEach((ch, idx) => mCtx.fillText(ch, enStartX + idx * enStep, wordY));
          mCtx.font = `400 ${arSize}px "Lalezar", "Cairo", system-ui, sans-serif`;
          mCtx.fillText('سايرو', cx, wordY + enSize * 1.48);

          // Composite the diagonal metallic glint strictly INSIDE the traced shapes!
          mCtx.globalCompositeOperation = 'source-in';
          const sheen = mCtx.createLinearGradient(sweepX - 52, cy - ringR * 1.4, sweepX + 52, cy + ringR * 2.2);
          sheen.addColorStop(0, 'rgba(255,255,255,0)');
          sheen.addColorStop(0.42, `rgba(255,255,255,${(0.32 * sheenFade).toFixed(3)})`);
          sheen.addColorStop(0.5, `rgba(255,255,255,${(0.68 * sheenFade).toFixed(3)})`);
          sheen.addColorStop(0.58, `rgba(255,255,255,${(0.32 * sheenFade).toFixed(3)})`);
          sheen.addColorStop(1, 'rgba(255,255,255,0)');
          mCtx.fillStyle = sheen;
          mCtx.fillRect(0, 0, w, h);
          mCtx.restore();

          ctx.save();
          ctx.drawImage(maskCanvas, 0, 0, w, h);
          ctx.restore();
        }

        ctx.restore();

        // 6) Subtle authentic cinema grain overlay
        if (tSec < 4.4) {
          ctx.save();
          ctx.globalAlpha = 0.045 * (1 - solidMix * 0.6);
          ctx.fillStyle = '#ffffff';
          for (let g = 0; g < 45; g++) {
            const gx = (Math.sin(g * 91.7 + flipIdx * 13.3) * 0.5 + 0.5) * w;
            const gy = (Math.cos(g * 47.1 + flipIdx * 7.9) * 0.5 + 0.5) * h;
            ctx.fillRect(gx, gy, 1.5, 1.5);
          }
          ctx.restore();
        }

        if (elapsed >= TOTAL_MS) {
          window.removeEventListener('resize', resize);
          dismissSayroSplash();
          return;
        }
        sayroSplashRaf = requestAnimationFrame(renderFrame);
      };

      sayroSplashRaf = requestAnimationFrame(renderFrame);
      // Hard safety ceiling so splash NEVER stalls
      setTimeout(() => {
        window.removeEventListener('resize', resize);
        dismissSayroSplash();
      }, TOTAL_MS + 650);
    }

    const sayroTourState = {
      active: false,
      screen: '',
      steps: [],
      index: 0,
      pendingTimer: null
    };

    // Play the 5.5s silent Marvel-style intro ONCE per browser session (with instant Skip button)
    (() => {
      const skipBtn = document.getElementById('sayro-intro-skip');
      if (skipBtn) skipBtn.textContent = state.lang === 'ar' ? 'تخطي ✕' : 'Skip ✕';
      let seen = false;
      const isBridgeHash = /^#import(?:_clip|_manga|_manga_clip)?=/i.test(String(location.hash || ''));
      try { seen = isBridgeHash || sessionStorage.getItem('sayro_intro_seen_v99') === '1'; } catch {}
      if (seen) {
        sayroSplashDismissed = true;
        document.getElementById('sayro-splash')?.classList.add('is-gone');
      } else {
        try { sessionStorage.setItem('sayro_intro_seen_v99', '1'); } catch {}
        startSayroMarvelIntro();
      }
    })();

    // Synchronous immediate UI paint behind splash (Zero flicker when splash dissolves!)
    document.body.setAttribute('data-theme', state.theme || 'crimson');
    applyLanguage();
    initPwaAndDeepLinks();
    try {
      if (!handleDeepLinkHash(location.hash)) {
        const savedBridge = loadPendingBridgeFromSession();
        if (savedBridge) pendingBridgeImport = savedBridge;
        const savedMangaBridge = loadPendingMangaBridgeFromSession();
        if (savedMangaBridge) pendingMangaBridge = savedMangaBridge;
      }
    } catch (bootHashErr) {
      logSiteError('Boot Hash Route', (bootHashErr && bootHashErr.message) || 'Hash routing error');
    }

    // Async background hydration (completes seamlessly without flickering already-painted covers!)
    refreshPanelSnapsCount();
    Promise.all([
      idbGetAll('customWorks'),
      refreshChapterCounts(),
      hydrateOfficialCovers()
    ]).then(([cw]) => {
      let needsRepaint = false;
      if (!cloudCatalogLoaded && Array.isArray(cw) && cw.length && cw.length !== customWorks.length) {
        customWorks = cw;
        invalidateMangaCache();
        needsRepaint = true;
      }
      if (needsRepaint || !sayroSplashDismissed) renderCurrentView();
      tryResolvePendingDeepLink();
    }).catch(() => {});
    ensureAniSrcIndexLoaded().then((loaded) => {
      if (loaded && (currentView === 'anime' || currentView === 'browse')) renderCurrentView();
    }).catch(() => {});

    // -----------------------------------------------------------------------
    // 25. SMOOTH INTERACTIVE PER-SCREEN ONBOARDING TOUR ENGINE
    // -----------------------------------------------------------------------

    function getSayroTourSteps(screen) {
      const isAr = state.lang === 'ar';
      if (screen === 'home') {
        return [
          {
            selector: '.home-search-pill',
            icon: '🔍',
            title: isAr ? 'أهلاً بك في سايرو — بحث ذكي وفوري' : 'Welcome to SAYRØ — Smart Search',
            body: isAr
              ? 'ابحث هنا عن أي أنمي أو مانجا أو مانهوا بالعربي أو الإنجليزي أو حتى بالنطق، واضغط زر «@ الأشخاص» للبحث عن حسابات أصدقائك ومراسلتهم.'
              : 'Search any anime, manga, or manhwa in Arabic, English, or phonetically—or tap "@ People" to find friends.'
          },
          {
            selector: '.shelf-title-trigger',
            icon: '✨',
            title: isAr ? 'أقسام منظّمة بدون تكرار' : 'Curated Shelves & Full View',
            body: isAr
              ? 'الصفوف تتجدد بذكاء لعرض أعمال مختلفة كل يوم. اضغط على اسم أي صف لفتح شاشة القسم الكاملة مع البحث والفرز وفلترة الأعمال المترجمة للعربية.'
              : 'Tap any shelf title to smoothly open its dedicated screen with search, sorting, and Arabic-sub filters.'
          },
          {
            selector: '#ios-floating-dock',
            icon: '🧭',
            title: isAr ? 'شريط التنقل السريع' : 'Quick Floating Navigation',
            body: isAr
              ? 'تنقّل بنعومة بين الرئيسية، قسم الأنمي، القائمة المتقدمة، الشات والمشاهدة الجماعية، مكتبتك، وحسابك. كل شاشة لها دليلها السريع الخاص!'
              : 'Glide effortlessly between Home, Anime, Browse, Chat & Watch Parties, Library, and your Account.'
          }
        ];
      }
      if (screen === 'anime') {
        return [
          {
            selector: '#hero-viewport',
            icon: '🎬',
            title: isAr ? 'عالم الأنمي بانتظارك' : 'Your Anime Sanctuary',
            body: isAr
              ? 'مئات الأنميات بأجزائها ومواسمها المرتبطة تلقائياً. افتح أي عمل لتشغيله فوراً، مع حفظ تلقائي للثانية التي توقفت عندها.'
              : 'Hundreds of anime with linked seasons and automatic watch-progress resume.'
          },
          {
            selector: '.shelf-title-trigger',
            icon: '⚡',
            title: isAr ? 'استكشاف الأقسام وشعبية الأنمي' : 'Explore Sections & Popularity',
            body: isAr
              ? 'تظهر على كل بطاقة شارة التقييم وعدد المتابعين العالمي (👥) وشارة (عربي ✓) للأعمال المترجمة. اضغط اسم أي صف لفتح كل الأنميات بداخله!'
              : 'Every card shows score, global popularity (👥), and confirmed Arabic subs (AR ✓). Tap any section title to see all titles.'
          }
        ];
      }
      if (screen === 'browse') {
        return [
          {
            selector: '#browse-query',
            icon: '🔎',
            title: isAr ? 'التصفح والفرز المتقدم' : 'Advanced Browse & Sort',
            body: isAr
              ? 'بدّل بين الأنمي والمانجا والمانهوا ورتّب النتائج حسب الأكثر جماهيرية عالمياً أو الأعلى تقييماً في سايرو.'
              : 'Filter by Anime, Manga, or Manhwa and sort by Global Popularity, SAYRØ Rating, or Year.'
          },
          {
            selector: '.genre-pill',
            icon: '🎛️',
            title: isAr ? 'فلترة التصنيفات بثلاث حالات' : 'Tri-State Genre Filter',
            body: isAr
              ? 'ضغطة واحدة لتضمين التصنيف (✓)، ضغطتان لاستبعاده نهائياً (✕)، وضغطة ثالثة لإلغاء التحديد.'
              : 'Tap once to include (✓), twice to exclude (✕), and a third time to reset.'
          }
        ];
      }
      if (screen === 'library') {
        return [
          {
            selector: '#app-content h1',
            icon: '📚',
            title: isAr ? 'مكتبتك وحفظ الأوفلاين' : 'Your Library & Offline Vault',
            body: isAr
              ? 'رتّب أعمالك بين (أقرأها حالياً، أخطط، مكتملة، مفضلة) واحفظ فصول المانجا في قسم «أوفلاين» لقراءتها حتى بدون إنترنت.'
              : 'Organize your Reading, Plan, Completed, and Favorite lists—plus save chapters to read offline.'
          }
        ];
      }
      if (screen === 'profile') {
        return [
          {
            selector: '#app-content section',
            icon: '⚡',
            title: isAr ? 'ملفك الشخصي، نقاط XP وذوقك' : 'Your Profile, XP & Taste',
            body: isAr
              ? 'سجّل دخولك لمزامنة مكتبتك وربح نقاط XP وشارات إنجاز وتخصيص تصنيفاتك المفضلة حتى تتكيّف الرئيسية مع ذوقك تلقائياً.'
              : 'Sign in to sync your library, earn XP & badges, and tailor Home recommendations to your favorite genres.'
          },
          {
            selector: 'button[onclick*="openProfileSettingsMenu"]',
            icon: '☰',
            title: isAr ? 'الأدوات السريعة والإعدادات' : 'Quick Tools & Settings',
            body: isAr
              ? 'من زر الأدوات هنا تجد: تحدي سايرو اليومي، جدول الإصدارات الأسبوعي، مؤقّت النوم الذكي، ألوان الثيم، وتثبيت التطبيق على جوالك.'
              : 'Open Tools for Daily Guess, Airing Schedule, Smart Sleep Timer, Theme colors, and App Install.'
          }
        ];
      }
      if (screen === 'player') {
        return [
          {
            selector: '#ap-servers-bar',
            icon: '🖥️',
            title: isAr ? 'سيرفرات متعددة متزامنة (Vidora + AniSrc + 1337embed)' : 'Synced Multi-Servers',
            body: isAr
              ? 'جرّب Vidora لعشرات الترجمات العربية، أو بدّل بضغطة واحدة بين AniSrc و1337embed (بدون إعلانات) وVideasy وMegaPlay مع حفظ مكان توقفك تلقائياً.'
              : 'Try Vidora for tons of Arabic subtitles, or switch seamlessly between AniSrc, 1337embed (ad-free), Videasy, and MegaPlay.'
          },
          {
            selector: 'button[onclick*="enterAnimeCinemaMode"]',
            icon: '⛶',
            title: isAr ? 'ملء الشاشة السينمائي ودليل الترجمة' : 'Cinema Fullscreen & Sub Guide',
            body: isAr
              ? 'استخدم زر «ملء الشاشة» الخاص بسايرو (أو أدر الجوال أفقياً) لبقاء الترجمة العربية وإخفاء شريط الإشعارات، واضغط «دليل الترجمة» لتخصيص شكل الخط والخلفية.'
              : 'Use SAYRØ’s Fullscreen button (or rotate horizontally) to keep subtitles visible, and open Sub Guide for styling tips.'
          }
        ];
      }
      return [];
    }

    function isAnyBlockingModalOpenForTour(screen) {
      if (!sayroSplashDismissed) return true;
      const blockers = [
        'welcome-auth-modal', 'search-modal', 'owner-modal', 'account-modal',
        'quick-upload-modal', 'delete-account-modal', 'daily-guess-modal',
        'taste-card-modal', 'schedule-modal', 'leaderboard-modal', 'pwa-install-modal',
        'profile-settings-overlay', 'notifications-overlay', 'social-hub-overlay',
        'public-profile-overlay', 'detail-modal', 'shelf-explorer-overlay', 'reader-overlay'
      ];
      for (const id of blockers) {
        const el = document.getElementById(id);
        if (el && !el.classList.contains('hidden')) return true;
      }
      if (screen !== 'player') {
        const ap = document.getElementById('anime-player-overlay');
        if (ap && !ap.classList.contains('hidden')) return true;
      }
      return false;
    }

    function scheduleTourForScreen(screen, delayMs = 520) {
      clearTimeout(sayroTourState.pendingTimer);
      if (!screen) return;
      if (!state.seenTours || typeof state.seenTours !== 'object') state.seenTours = {};
      if (state.seenTours[screen]) return;
      sayroTourState.pendingTimer = setTimeout(() => {
        if (sayroTourState.active) return;
        if (state.seenTours && state.seenTours[screen]) return;
        if (screen !== 'player' && currentView !== screen) return;
        if (screen === 'player' && document.getElementById('anime-player-overlay')?.classList.contains('hidden')) return;
        if (isAnyBlockingModalOpenForTour(screen)) return;
        startSayroTour(screen, false);
      }, delayMs);
    }

    function startSayroTour(screen, force = false) {
      const steps = getSayroTourSteps(screen);
      if (!steps.length) return;
      if (!force && state.seenTours && state.seenTours[screen]) return;
      sayroTourState.active = true;
      sayroTourState.screen = screen;
      sayroTourState.steps = steps;
      sayroTourState.index = 0;

      const root = document.getElementById('sayro-tour-root');
      if (!root) return;
      root.classList.remove('hidden');
      renderSayroTourStep();
      requestAnimationFrame(() => {
        requestAnimationFrame(() => { root.classList.add('is-active'); });
      });
    }

    function findTourTargetEl(selector, screen) {
      if (!selector) return null;
      const scopeEl = screen === 'player'
        ? document.getElementById('anime-player-overlay')
        : document;
      if (!scopeEl) return null;
      const el = scopeEl.querySelector(selector);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      return el;
    }

    function positionSayroTourCard(targetEl) {
      const root = document.getElementById('sayro-tour-root');
      const spot = document.getElementById('sayro-tour-spotlight');
      const card = document.getElementById('sayro-tour-card');
      const arrow = document.getElementById('sayro-tour-arrow');
      if (!root || !spot || !card || !arrow) return;

      const vw = window.innerWidth || 390;
      const vh = window.innerHeight || 780;
      const cardW = Math.min(356, vw - 24);
      card.style.width = cardW + 'px';
      const cardH = Math.max(150, card.offsetHeight || 180);

      if (!targetEl) {
        root.classList.remove('has-target');
        arrow.className = 'is-hidden';
        card.style.left = Math.round((vw - cardW) / 2) + 'px';
        card.style.top = Math.round(Math.max(24, (vh - cardH) / 2)) + 'px';
        return;
      }

      const rect = targetEl.getBoundingClientRect();
      const pad = 6;
      const sTop = Math.max(8, rect.top - pad);
      const sLeft = Math.max(6, rect.left - pad);
      const sW = Math.min(vw - sLeft - 6, rect.width + pad * 2);
      const sH = Math.min(vh - sTop - 8, rect.height + pad * 2);

      root.classList.add('has-target');
      spot.style.top = Math.round(sTop) + 'px';
      spot.style.left = Math.round(sLeft) + 'px';
      spot.style.width = Math.round(Math.max(28, sW)) + 'px';
      spot.style.height = Math.round(Math.max(28, sH)) + 'px';

      const targetCenterX = sLeft + sW / 2;
      let cardLeft = Math.round(targetCenterX - cardW / 2);
      cardLeft = Math.max(12, Math.min(vw - cardW - 12, cardLeft));

      const spaceBelow = vh - (sTop + sH);
      const spaceAbove = sTop;
      let cardTop;
      let arrowClass;
      if (spaceBelow >= cardH + 22 || spaceBelow >= spaceAbove) {
        cardTop = Math.min(vh - cardH - 14, Math.round(sTop + sH + 14));
        arrowClass = 'is-top';
      } else {
        cardTop = Math.max(14, Math.round(sTop - cardH - 14));
        arrowClass = 'is-bottom';
      }

      card.style.left = cardLeft + 'px';
      card.style.top = cardTop + 'px';

      const arrowLeft = Math.max(22, Math.min(cardW - 36, Math.round(targetCenterX - cardLeft - 7)));
      arrow.className = arrowClass;
      arrow.style.left = arrowLeft + 'px';
    }

    function renderSayroTourStep() {
      if (!sayroTourState.active) return;
      const step = sayroTourState.steps[sayroTourState.index];
      if (!step) { finishSayroTour(); return; }
      const isAr = state.lang === 'ar';
      const total = sayroTourState.steps.length;
      const idx = sayroTourState.index;
      const isLast = idx >= total - 1;
      const content = document.getElementById('sayro-tour-card-content');
      if (content) {
        content.innerHTML = `
          <div class="space-y-3" dir="${isAr ? 'rtl' : 'ltr'}">
            <div class="flex items-start justify-between gap-2.5">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="w-9 h-9 rounded-xl accent-soft-bg border border-white/15 flex items-center justify-center text-lg shrink-0">${step.icon || '✨'}</span>
                <div class="min-w-0">
                  <span class="text-[10px] font-extrabold accent-text font-latin tracking-wider block">${isAr ? `دليل سايرو • ${idx + 1} / ${total}` : `SAYRØ GUIDE • ${idx + 1} / ${total}`}</span>
                  <h4 class="text-xs sm:text-sm font-extrabold text-white leading-snug">${escapeHTML(step.title)}</h4>
                </div>
              </div>
              <button type="button" onclick="skipSayroTour()" class="px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/15 text-[10px] font-bold text-zinc-400 hover:text-white shrink-0">${isAr ? 'تخطي' : 'Skip'}</button>
            </div>
            <p class="text-xs text-zinc-200/95 leading-relaxed">${escapeHTML(step.body)}</p>
            <div class="flex items-center justify-between gap-2 pt-1.5 border-t border-white/[0.08]">
              <div class="flex items-center gap-1.5">
                ${sayroTourState.steps.map((_, i) => `<span class="h-1.5 rounded-full transition-all duration-300 ${i === idx ? 'w-5 accent-bg' : 'w-1.5 bg-white/20'}"></span>`).join('')}
              </div>
              <div class="flex items-center gap-1.5">
                ${idx > 0 ? `<button type="button" onclick="prevSayroTourStep()" class="px-3 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/15 text-xs font-bold text-zinc-200 active:scale-95">${isAr ? 'السابق' : 'Back'}</button>` : ''}
                <button type="button" onclick="nextSayroTourStep()" class="px-4 py-1.5 rounded-xl accent-bg text-white text-xs font-extrabold shadow-lg active:scale-95">${isLast ? (isAr ? 'فهمت ✓' : 'Got it ✓') : (isAr ? 'التالي ←' : 'Next →')}</button>
              </div>
            </div>
          </div>`;
      }

      const targetEl = findTourTargetEl(step.selector, sayroTourState.screen);
      if (targetEl) {
        const r = targetEl.getBoundingClientRect();
        const vh = window.innerHeight || 780;
        const needsScroll = r.top < 76 || r.bottom > vh - 120;
        if (needsScroll && step.selector !== '#ios-floating-dock') {
          try { targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch {}
          setTimeout(() => { if (sayroTourState.active) positionSayroTourCard(findTourTargetEl(step.selector, sayroTourState.screen)); }, 320);
        }
      }
      requestAnimationFrame(() => positionSayroTourCard(targetEl));
    }

    function nextSayroTourStep() {
      if (!sayroTourState.active) return;
      if (sayroTourState.index + 1 >= sayroTourState.steps.length) {
        finishSayroTour();
      } else {
        sayroTourState.index++;
        renderSayroTourStep();
      }
    }

    function prevSayroTourStep() {
      if (!sayroTourState.active || sayroTourState.index <= 0) return;
      sayroTourState.index--;
      renderSayroTourStep();
    }

    function closeSayroTourUI(markScreenSeen = true) {
      clearTimeout(sayroTourState.pendingTimer);
      if (markScreenSeen && sayroTourState.screen) {
        if (!state.seenTours || typeof state.seenTours !== 'object') state.seenTours = {};
        state.seenTours[sayroTourState.screen] = true;
        saveState();
      }
      sayroTourState.active = false;
      const root = document.getElementById('sayro-tour-root');
      if (!root) return;
      root.classList.remove('is-active');
      setTimeout(() => {
        if (!sayroTourState.active) root.classList.add('hidden');
      }, 300);
    }

    function skipSayroTour() {
      closeSayroTourUI(true);
    }

    function finishSayroTour() {
      closeSayroTourUI(true);
    }

    function replayAllSayroTours() {
      state.seenTours = {};
      saveState();
      closeProfileSettingsMenu();
      switchView('home');
      showToast(state.lang === 'ar' ? '🎓 تم إعادة تفعيل الجولة الإرشادية لجميع الشاشات!' : '🎓 Interactive tour reset for all screens!');
      setTimeout(() => startSayroTour('home', true), 420);
    }

    window.addEventListener('resize', () => {
      if (sayroTourState.active) {
        const st = sayroTourState.steps[sayroTourState.index];
        if (st) positionSayroTourCard(findTourTargetEl(st.selector, sayroTourState.screen));
      }
    });

    window.addEventListener('scroll', () => {
      if (sayroTourState.active) {
        const st = sayroTourState.steps[sayroTourState.index];
        if (st) positionSayroTourCard(findTourTargetEl(st.selector, sayroTourState.screen));
      }
      const y = window.scrollY || 0;
      document.getElementById('main-header')?.classList.toggle('is-scrolled', y > 24);
      const btn = document.getElementById('sayro-scroll-top-btn');
      if (!btn) return;
      const show = y > 520 && !isBodyScrollLocked;
      btn.classList.toggle('is-visible', show);
    }, { passive: true });
    
/* === SAYRØ v102 SAFE WINDOW EXPORTS START === */
(function () {
  function __v102Export(k, getter) {
    try { const v = getter(); if (typeof v !== 'undefined') window[k] = v; } catch (e) {}
  }
  __v102Export("handleBrandTap", function () { return typeof handleBrandTap !== 'undefined' ? handleBrandTap : undefined; });
  __v102Export("switchView", function () { return typeof switchView !== 'undefined' ? switchView : undefined; });
  __v102Export("cycleTheme", function () { return typeof cycleTheme !== 'undefined' ? cycleTheme : undefined; });
  __v102Export("toggleSiteLang", function () { return typeof toggleSiteLang !== 'undefined' ? toggleSiteLang : undefined; });
  __v102Export("openSearchModal", function () { return typeof openSearchModal !== 'undefined' ? openSearchModal : undefined; });
  __v102Export("closeSearchModal", function () { return typeof closeSearchModal !== 'undefined' ? closeSearchModal : undefined; });
  __v102Export("renderInstantSearch", function () { return typeof renderInstantSearch !== 'undefined' ? renderInstantSearch : undefined; });
  __v102Export("openRandomManga", function () { return typeof openRandomManga !== 'undefined' ? openRandomManga : undefined; });
  __v102Export("openQuickUploadModal", function () { return typeof openQuickUploadModal !== 'undefined' ? openQuickUploadModal : undefined; });
  __v102Export("closeQuickUploadModal", function () { return typeof closeQuickUploadModal !== 'undefined' ? closeQuickUploadModal : undefined; });
  __v102Export("handleQuickFileChange", function () { return typeof handleQuickFileChange !== 'undefined' ? handleQuickFileChange : undefined; });
  __v102Export("launchQuickUpload", function () { return typeof launchQuickUpload !== 'undefined' ? launchQuickUpload : undefined; });
  __v102Export("openAccountModal", function () { return typeof openAccountModal !== 'undefined' ? openAccountModal : undefined; });
  __v102Export("closeAccountModal", function () { return typeof closeAccountModal !== 'undefined' ? closeAccountModal : undefined; });
  __v102Export("handleAuthSubmit", function () { return typeof handleAuthSubmit !== 'undefined' ? handleAuthSubmit : undefined; });
  __v102Export("handleSignOut", function () { return typeof handleSignOut !== 'undefined' ? handleSignOut : undefined; });
  __v102Export("setProfileTab", function () { return typeof setProfileTab !== 'undefined' ? setProfileTab : undefined; });
  __v102Export("toggleFavGenre", function () { return typeof toggleFavGenre !== 'undefined' ? toggleFavGenre : undefined; });
  __v102Export("setProfileAvatar", function () { return typeof setProfileAvatar !== 'undefined' ? setProfileAvatar : undefined; });
  __v102Export("saveProfileDetails", function () { return typeof saveProfileDetails !== 'undefined' ? saveProfileDetails : undefined; });
  __v102Export("renderProfileView", function () { return typeof renderProfileView !== 'undefined' ? renderProfileView : undefined; });
  __v102Export("scrollShelf", function () { return typeof scrollShelf !== 'undefined' ? scrollShelf : undefined; });
  __v102Export("setSmartShelfSeed", function () { return typeof setSmartShelfSeed !== 'undefined' ? setSmartShelfSeed : undefined; });
  __v102Export("nextHero", function () { return typeof nextHero !== 'undefined' ? nextHero : undefined; });
  __v102Export("prevHero", function () { return typeof prevHero !== 'undefined' ? prevHero : undefined; });
  __v102Export("goHero", function () { return typeof goHero !== 'undefined' ? goHero : undefined; });
  __v102Export("toggleLibraryQuick", function () { return typeof toggleLibraryQuick !== 'undefined' ? toggleLibraryQuick : undefined; });
  __v102Export("onBrowseQuery", function () { return typeof onBrowseQuery !== 'undefined' ? onBrowseQuery : undefined; });
  __v102Export("onBrowseFilter", function () { return typeof onBrowseFilter !== 'undefined' ? onBrowseFilter : undefined; });
  __v102Export("cycleGenre", function () { return typeof cycleGenre !== 'undefined' ? cycleGenre : undefined; });
  __v102Export("resetFilters", function () { return typeof resetFilters !== 'undefined' ? resetFilters : undefined; });
  __v102Export("setLibraryFilter", function () { return typeof setLibraryFilter !== 'undefined' ? setLibraryFilter : undefined; });
  __v102Export("clearHistory", function () { return typeof clearHistory !== 'undefined' ? clearHistory : undefined; });
  __v102Export("createCustomList", function () { return typeof createCustomList !== 'undefined' ? createCustomList : undefined; });
  __v102Export("deleteCustomList", function () { return typeof deleteCustomList !== 'undefined' ? deleteCustomList : undefined; });
  __v102Export("openDetailModal", function () { return typeof openDetailModal !== 'undefined' ? openDetailModal : undefined; });
  __v102Export("closeDetailModal", function () { return typeof closeDetailModal !== 'undefined' ? closeDetailModal : undefined; });
  __v102Export("toggleDetailDescLang", function () { return typeof toggleDetailDescLang !== 'undefined' ? toggleDetailDescLang : undefined; });
  __v102Export("setDetailChTab", function () { return typeof setDetailChTab !== 'undefined' ? setDetailChTab : undefined; });
  __v102Export("setLibraryStatus", function () { return typeof setLibraryStatus !== 'undefined' ? setLibraryStatus : undefined; });
  __v102Export("rateWorkSayro", function () { return typeof rateWorkSayro !== 'undefined' ? rateWorkSayro : undefined; });
  __v102Export("submitRecommendation", function () { return typeof submitRecommendation !== 'undefined' ? submitRecommendation : undefined; });
  __v102Export("onRecPickerSearchInput", function () { return typeof onRecPickerSearchInput !== 'undefined' ? onRecPickerSearchInput : undefined; });
  __v102Export("selectRecPickerWork", function () { return typeof selectRecPickerWork !== 'undefined' ? selectRecPickerWork : undefined; });
  __v102Export("clearRecPickerSelection", function () { return typeof clearRecPickerSelection !== 'undefined' ? clearRecPickerSelection : undefined; });
  __v102Export("runOwnerPullMangaForExistingAnime", function () { return typeof runOwnerPullMangaForExistingAnime !== 'undefined' ? runOwnerPullMangaForExistingAnime : undefined; });
  __v102Export("ownerToggleAllTitleFix", function () { return typeof ownerToggleAllTitleFix !== 'undefined' ? ownerToggleAllTitleFix : undefined; });
  __v102Export("upvoteRec", function () { return typeof upvoteRec !== 'undefined' ? upvoteRec : undefined; });
  __v102Export("postWorkComment", function () { return typeof postWorkComment !== 'undefined' ? postWorkComment : undefined; });
  __v102Export("likeWorkComment", function () { return typeof likeWorkComment !== 'undefined' ? likeWorkComment : undefined; });
  __v102Export("deleteWorkComment", function () { return typeof deleteWorkComment !== 'undefined' ? deleteWorkComment : undefined; });
  __v102Export("openListPicker", function () { return typeof openListPicker !== 'undefined' ? openListPicker : undefined; });
  __v102Export("closeListPicker", function () { return typeof closeListPicker !== 'undefined' ? closeListPicker : undefined; });
  __v102Export("toggleInCustomList", function () { return typeof toggleInCustomList !== 'undefined' ? toggleInCustomList : undefined; });
  __v102Export("openRealChapter", function () { return typeof openRealChapter !== 'undefined' ? openRealChapter : undefined; });
  __v102Export("closeReader", function () { return typeof closeReader !== 'undefined' ? closeReader : undefined; });
  __v102Export("toggleTranslatorMode", function () { return typeof toggleTranslatorMode !== 'undefined' ? toggleTranslatorMode : undefined; });
  __v102Export("toggleReaderMode", function () { return typeof toggleReaderMode !== 'undefined' ? toggleReaderMode : undefined; });
  __v102Export("toggleReaderSettings", function () { return typeof toggleReaderSettings !== 'undefined' ? toggleReaderSettings : undefined; });
  __v102Export("updateReaderWidth", function () { return typeof updateReaderWidth !== 'undefined' ? updateReaderWidth : undefined; });
  __v102Export("updateReaderBrightness", function () { return typeof updateReaderBrightness !== 'undefined' ? updateReaderBrightness : undefined; });
  __v102Export("updateBubbleFontScale", function () { return typeof updateBubbleFontScale !== 'undefined' ? updateBubbleFontScale : undefined; });
  __v102Export("stepBubbleFontScale", function () { return typeof stepBubbleFontScale !== 'undefined' ? stepBubbleFontScale : undefined; });
  __v102Export("updateBubbleFontFamily", function () { return typeof updateBubbleFontFamily !== 'undefined' ? updateBubbleFontFamily : undefined; });
  __v102Export("updateWhiteningPad", function () { return typeof updateWhiteningPad !== 'undefined' ? updateWhiteningPad : undefined; });
  __v102Export("toggleTranslateSfx", function () { return typeof toggleTranslateSfx !== 'undefined' ? toggleTranslateSfx : undefined; });
  __v102Export("toggleAutoTranslate", function () { return typeof toggleAutoTranslate !== 'undefined' ? toggleAutoTranslate : undefined; });
  __v102Export("toggleOriginalView", function () { return typeof toggleOriginalView !== 'undefined' ? toggleOriginalView : undefined; });
  __v102Export("handleReaderScroll", function () { return typeof handleReaderScroll !== 'undefined' ? handleReaderScroll : undefined; });
  __v102Export("translateActivePage", function () { return typeof translateActivePage !== 'undefined' ? translateActivePage : undefined; });
  __v102Export("translatePageByNumber", function () { return typeof translatePageByNumber !== 'undefined' ? translatePageByNumber : undefined; });
  __v102Export("drawOverlayCanvas", function () { return typeof drawOverlayCanvas !== 'undefined' ? drawOverlayCanvas : undefined; });
  __v102Export("onPagePointerDown", function () { return typeof onPagePointerDown !== 'undefined' ? onPagePointerDown : undefined; });
  __v102Export("onPagePointerUp", function () { return typeof onPagePointerUp !== 'undefined' ? onPagePointerUp : undefined; });
  __v102Export("onPagePointerCancel", function () { return typeof onPagePointerCancel !== 'undefined' ? onPagePointerCancel : undefined; });
  __v102Export("nextPage", function () { return typeof nextPage !== 'undefined' ? nextPage : undefined; });
  __v102Export("prevPage", function () { return typeof prevPage !== 'undefined' ? prevPage : undefined; });
  __v102Export("jumpToChapterById", function () { return typeof jumpToChapterById !== 'undefined' ? jumpToChapterById : undefined; });
  __v102Export("nextChapter", function () { return typeof nextChapter !== 'undefined' ? nextChapter : undefined; });
  __v102Export("prevChapter", function () { return typeof prevChapter !== 'undefined' ? prevChapter : undefined; });
  __v102Export("toggleChapterCommentsDrawer", function () { return typeof toggleChapterCommentsDrawer !== 'undefined' ? toggleChapterCommentsDrawer : undefined; });
  __v102Export("postChapterComment", function () { return typeof postChapterComment !== 'undefined' ? postChapterComment : undefined; });
  __v102Export("likeChapterComment", function () { return typeof likeChapterComment !== 'undefined' ? likeChapterComment : undefined; });
  __v102Export("openOwnerModal", function () { return typeof openOwnerModal !== 'undefined' ? openOwnerModal : undefined; });
  __v102Export("closeOwnerModal", function () { return typeof closeOwnerModal !== 'undefined' ? closeOwnerModal : undefined; });
  __v102Export("setOwnerTab", function () { return typeof setOwnerTab !== 'undefined' ? setOwnerTab : undefined; });
  __v102Export("verifyOwnerPin", function () { return typeof verifyOwnerPin !== 'undefined' ? verifyOwnerPin : undefined; });
  __v102Export("ownerQuickEditWork", function () { return typeof ownerQuickEditWork !== 'undefined' ? ownerQuickEditWork : undefined; });
  __v102Export("lockOwnerPanelNow", function () { return typeof lockOwnerPanelNow !== 'undefined' ? lockOwnerPanelNow : undefined; });
  __v102Export("ownerRefreshAnalytics", function () { return typeof ownerRefreshAnalytics !== 'undefined' ? ownerRefreshAnalytics : undefined; });
  __v102Export("openSayroPlusModal", function () { return typeof openSayroPlusModal !== 'undefined' ? openSayroPlusModal : undefined; });
  __v102Export("closeSayroPlusModal", function () { return typeof closeSayroPlusModal !== 'undefined' ? closeSayroPlusModal : undefined; });
  __v102Export("selectSayroPlusPlan", function () { return typeof selectSayroPlusPlan !== 'undefined' ? selectSayroPlusPlan : undefined; });
  __v102Export("submitRedeemSayroCode", function () { return typeof submitRedeemSayroCode !== 'undefined' ? submitRedeemSayroCode : undefined; });
  __v102Export("ownerToggleAllAnimeArabicSub", function () { return typeof ownerToggleAllAnimeArabicSub !== 'undefined' ? ownerToggleAllAnimeArabicSub : undefined; });
  __v102Export("ownerToggleSubscriptionsEnabled", function () { return typeof ownerToggleSubscriptionsEnabled !== 'undefined' ? ownerToggleSubscriptionsEnabled : undefined; });
  __v102Export("ownerToggleMangaTranslatorEnabled", function () { return typeof ownerToggleMangaTranslatorEnabled !== 'undefined' ? ownerToggleMangaTranslatorEnabled : undefined; });
  __v102Export("ownerSaveSubscriptionSettings", function () { return typeof ownerSaveSubscriptionSettings !== 'undefined' ? ownerSaveSubscriptionSettings : undefined; });
  __v102Export("ownerGenerateRedeemCodes", function () { return typeof ownerGenerateRedeemCodes !== 'undefined' ? ownerGenerateRedeemCodes : undefined; });
  __v102Export("ownerDeleteRedeemCode", function () { return typeof ownerDeleteRedeemCode !== 'undefined' ? ownerDeleteRedeemCode : undefined; });
  __v102Export("ownerSetCodesFilter", function () { return typeof ownerSetCodesFilter !== 'undefined' ? ownerSetCodesFilter : undefined; });
  __v102Export("ownerCopyCodeText", function () { return typeof ownerCopyCodeText !== 'undefined' ? ownerCopyCodeText : undefined; });
  __v102Export("ownerManualGrantPlus", function () { return typeof ownerManualGrantPlus !== 'undefined' ? ownerManualGrantPlus : undefined; });
  __v102Export("loadOwnerSubscriptionsAdmin", function () { return typeof loadOwnerSubscriptionsAdmin !== 'undefined' ? loadOwnerSubscriptionsAdmin : undefined; });
  __v102Export("ownerSetWorksQuery", function () { return typeof ownerSetWorksQuery !== 'undefined' ? ownerSetWorksQuery : undefined; });
  __v102Export("ownerSetWorksFilter", function () { return typeof ownerSetWorksFilter !== 'undefined' ? ownerSetWorksFilter : undefined; });
  __v102Export("ownerStartEditWork", function () { return typeof ownerStartEditWork !== 'undefined' ? ownerStartEditWork : undefined; });
  __v102Export("ownerQuickChangeStatus", function () { return typeof ownerQuickChangeStatus !== 'undefined' ? ownerQuickChangeStatus : undefined; });
  __v102Export("ownerToggleHideWork", function () { return typeof ownerToggleHideWork !== 'undefined' ? ownerToggleHideWork : undefined; });
  __v102Export("ownerDeleteWork", function () { return typeof ownerDeleteWork !== 'undefined' ? ownerDeleteWork : undefined; });
  __v102Export("ownerRestoreWork", function () { return typeof ownerRestoreWork !== 'undefined' ? ownerRestoreWork : undefined; });
  __v102Export("ownerRestoreAllDeleted", function () { return typeof ownerRestoreAllDeleted !== 'undefined' ? ownerRestoreAllDeleted : undefined; });
  __v102Export("ownerSaveWorkEdit", function () { return typeof ownerSaveWorkEdit !== 'undefined' ? ownerSaveWorkEdit : undefined; });
  __v102Export("ownerToggleHeroVisible", function () { return typeof ownerToggleHeroVisible !== 'undefined' ? ownerToggleHeroVisible : undefined; });
  __v102Export("ownerAddHeroWork", function () { return typeof ownerAddHeroWork !== 'undefined' ? ownerAddHeroWork : undefined; });
  __v102Export("ownerRemoveHeroWork", function () { return typeof ownerRemoveHeroWork !== 'undefined' ? ownerRemoveHeroWork : undefined; });
  __v102Export("ownerToggleSmartBecause", function () { return typeof ownerToggleSmartBecause !== 'undefined' ? ownerToggleSmartBecause : undefined; });
  __v102Export("ownerToggleShelfVisible", function () { return typeof ownerToggleShelfVisible !== 'undefined' ? ownerToggleShelfVisible : undefined; });
  __v102Export("ownerMoveShelf", function () { return typeof ownerMoveShelf !== 'undefined' ? ownerMoveShelf : undefined; });
  __v102Export("ownerSelectShelfToEdit", function () { return typeof ownerSelectShelfToEdit !== 'undefined' ? ownerSelectShelfToEdit : undefined; });
  __v102Export("ownerRenameShelf", function () { return typeof ownerRenameShelf !== 'undefined' ? ownerRenameShelf : undefined; });
  __v102Export("ownerAddWorkToShelf", function () { return typeof ownerAddWorkToShelf !== 'undefined' ? ownerAddWorkToShelf : undefined; });
  __v102Export("ownerRemoveWorkFromShelf", function () { return typeof ownerRemoveWorkFromShelf !== 'undefined' ? ownerRemoveWorkFromShelf : undefined; });
  __v102Export("ownerDeleteShelf", function () { return typeof ownerDeleteShelf !== 'undefined' ? ownerDeleteShelf : undefined; });
  __v102Export("ownerCreateCustomShelf", function () { return typeof ownerCreateCustomShelf !== 'undefined' ? ownerCreateCustomShelf : undefined; });
  __v102Export("ownerToggleRecsSection", function () { return typeof ownerToggleRecsSection !== 'undefined' ? ownerToggleRecsSection : undefined; });
  __v102Export("ownerToggleRecHidden", function () { return typeof ownerToggleRecHidden !== 'undefined' ? ownerToggleRecHidden : undefined; });
  __v102Export("ownerToggleRecPinned", function () { return typeof ownerToggleRecPinned !== 'undefined' ? ownerToggleRecPinned : undefined; });
  __v102Export("ownerDeleteRec", function () { return typeof ownerDeleteRec !== 'undefined' ? ownerDeleteRec : undefined; });
  __v102Export("ownerAddOfficialRec", function () { return typeof ownerAddOfficialRec !== 'undefined' ? ownerAddOfficialRec : undefined; });
  __v102Export("saveOwnerGeminiSettings", function () { return typeof saveOwnerGeminiSettings !== 'undefined' ? saveOwnerGeminiSettings : undefined; });
  __v102Export("saveOwnerAniSrcSettings", function () { return typeof saveOwnerAniSrcSettings !== 'undefined' ? saveOwnerAniSrcSettings : undefined; });
  __v102Export("ownerMoveAutoServer", function () { return typeof ownerMoveAutoServer !== 'undefined' ? ownerMoveAutoServer : undefined; });
  __v102Export("ownerResetAutoServerOrder", function () { return typeof ownerResetAutoServerOrder !== 'undefined' ? ownerResetAutoServerOrder : undefined; });
  __v102Export("ownerRefreshAniSrcIndex", function () { return typeof ownerRefreshAniSrcIndex !== 'undefined' ? ownerRefreshAniSrcIndex : undefined; });
  __v102Export("autoFetchManga", function () { return typeof autoFetchManga !== 'undefined' ? autoFetchManga : undefined; });
  __v102Export("saveOwnerWork", function () { return typeof saveOwnerWork !== 'undefined' ? saveOwnerWork : undefined; });
  __v102Export("handleOwnerChFiles", function () { return typeof handleOwnerChFiles !== 'undefined' ? handleOwnerChFiles : undefined; });
  __v102Export("saveOwnerChapter", function () { return typeof saveOwnerChapter !== 'undefined' ? saveOwnerChapter : undefined; });
  __v102Export("deleteOwnerChapter", function () { return typeof deleteOwnerChapter !== 'undefined' ? deleteOwnerChapter : undefined; });
  __v102Export("setupOwnerPin", function () { return typeof setupOwnerPin !== 'undefined' ? setupOwnerPin : undefined; });
  __v102Export("changeOwnerPin", function () { return typeof changeOwnerPin !== 'undefined' ? changeOwnerPin : undefined; });
  __v102Export("exportBackupJSON", function () { return typeof exportBackupJSON !== 'undefined' ? exportBackupJSON : undefined; });
  __v102Export("importBackupJSON", function () { return typeof importBackupJSON !== 'undefined' ? importBackupJSON : undefined; });
  __v102Export("renderAnimeView", function () { return typeof renderAnimeView !== 'undefined' ? renderAnimeView : undefined; });
  __v102Export("setCommentSort", function () { return typeof setCommentSort !== 'undefined' ? setCommentSort : undefined; });
  __v102Export("toggleCommentLike", function () { return typeof toggleCommentLike !== 'undefined' ? toggleCommentLike : undefined; });
  __v102Export("toggleReplyForm", function () { return typeof toggleReplyForm !== 'undefined' ? toggleReplyForm : undefined; });
  __v102Export("submitCommentReply", function () { return typeof submitCommentReply !== 'undefined' ? submitCommentReply : undefined; });
  __v102Export("deleteScopedComment", function () { return typeof deleteScopedComment !== 'undefined' ? deleteScopedComment : undefined; });
  __v102Export("togglePinComment", function () { return typeof togglePinComment !== 'undefined' ? togglePinComment : undefined; });
  __v102Export("setProfileBannerPreset", function () { return typeof setProfileBannerPreset !== 'undefined' ? setProfileBannerPreset : undefined; });
  __v102Export("handleProfilePhotoUpload", function () { return typeof handleProfilePhotoUpload !== 'undefined' ? handleProfilePhotoUpload : undefined; });
  __v102Export("clearProfilePhoto", function () { return typeof clearProfilePhoto !== 'undefined' ? clearProfilePhoto : undefined; });
  __v102Export("toggleTranslatorStyleDrawer", function () { return typeof toggleTranslatorStyleDrawer !== 'undefined' ? toggleTranslatorStyleDrawer : undefined; });
  __v102Export("dismissAiNotice", function () { return typeof dismissAiNotice !== 'undefined' ? dismissAiNotice : undefined; });
  __v102Export("openAnimePlayer", function () { return typeof openAnimePlayer !== 'undefined' ? openAnimePlayer : undefined; });
  __v102Export("closeAnimePlayer", function () { return typeof closeAnimePlayer !== 'undefined' ? closeAnimePlayer : undefined; });
  __v102Export("setAnimeSpeed", function () { return typeof setAnimeSpeed !== 'undefined' ? setAnimeSpeed : undefined; });
  __v102Export("toggleAnimeAutoNextPref", function () { return typeof toggleAnimeAutoNextPref !== 'undefined' ? toggleAnimeAutoNextPref : undefined; });
  __v102Export("toggleAnimePlayerSettings", function () { return typeof toggleAnimePlayerSettings !== 'undefined' ? toggleAnimePlayerSettings : undefined; });
  __v102Export("switchAnimeServer", function () { return typeof switchAnimeServer !== 'undefined' ? switchAnimeServer : undefined; });
  __v102Export("switchAnimeQuality", function () { return typeof switchAnimeQuality !== 'undefined' ? switchAnimeQuality : undefined; });
  __v102Export("prevAnimeEpisode", function () { return typeof prevAnimeEpisode !== 'undefined' ? prevAnimeEpisode : undefined; });
  __v102Export("nextAnimeEpisode", function () { return typeof nextAnimeEpisode !== 'undefined' ? nextAnimeEpisode : undefined; });
  __v102Export("reloadAnimeSource", function () { return typeof reloadAnimeSource !== 'undefined' ? reloadAnimeSource : undefined; });
  __v102Export("switchAnimeToFastStream", function () { return typeof switchAnimeToFastStream !== 'undefined' ? switchAnimeToFastStream : undefined; });
  __v102Export("switchAnimeToArchiveEmbed", function () { return typeof switchAnimeToArchiveEmbed !== 'undefined' ? switchAnimeToArchiveEmbed : undefined; });
  __v102Export("tryNextAnimeServerOrQuality", function () { return typeof tryNextAnimeServerOrQuality !== 'undefined' ? tryNextAnimeServerOrQuality : undefined; });
  __v102Export("openCurrentAnimeDirect", function () { return typeof openCurrentAnimeDirect !== 'undefined' ? openCurrentAnimeDirect : undefined; });
  __v102Export("enterAnimeCinemaMode", function () { return typeof enterAnimeCinemaMode !== 'undefined' ? enterAnimeCinemaMode : undefined; });
  __v102Export("exitAnimeCinemaMode", function () { return typeof exitAnimeCinemaMode !== 'undefined' ? exitAnimeCinemaMode : undefined; });
  __v102Export("toggleAnimeCinemaFit", function () { return typeof toggleAnimeCinemaFit !== 'undefined' ? toggleAnimeCinemaFit : undefined; });
  __v102Export("toggleAnimeCinemaRotate", function () { return typeof toggleAnimeCinemaRotate !== 'undefined' ? toggleAnimeCinemaRotate : undefined; });
  __v102Export("pulseCinemaExitButton", function () { return typeof pulseCinemaExitButton !== 'undefined' ? pulseCinemaExitButton : undefined; });
  __v102Export("requestCinemaTrueFullscreen", function () { return typeof requestCinemaTrueFullscreen !== 'undefined' ? requestCinemaTrueFullscreen : undefined; });
  __v102Export("enterWatchPartyCinemaMode", function () { return typeof enterWatchPartyCinemaMode !== 'undefined' ? enterWatchPartyCinemaMode : undefined; });
  __v102Export("exitWatchPartyCinemaMode", function () { return typeof exitWatchPartyCinemaMode !== 'undefined' ? exitWatchPartyCinemaMode : undefined; });
  __v102Export("toggleWatchPartyCinemaFit", function () { return typeof toggleWatchPartyCinemaFit !== 'undefined' ? toggleWatchPartyCinemaFit : undefined; });
  __v102Export("toggleWatchPartyCinemaRotate", function () { return typeof toggleWatchPartyCinemaRotate !== 'undefined' ? toggleWatchPartyCinemaRotate : undefined; });
  __v102Export("pulseWatchPartyCinemaBar", function () { return typeof pulseWatchPartyCinemaBar !== 'undefined' ? pulseWatchPartyCinemaBar : undefined; });
  __v102Export("toggleAnimeViewerGuide", function () { return typeof toggleAnimeViewerGuide !== 'undefined' ? toggleAnimeViewerGuide : undefined; });
  __v102Export("togglePlayerAdShield", function () { return typeof togglePlayerAdShield !== 'undefined' ? togglePlayerAdShield : undefined; });
  __v102Export("onWatchPartySearchInput", function () { return typeof onWatchPartySearchInput !== 'undefined' ? onWatchPartySearchInput : undefined; });
  __v102Export("onGroupPollSearchInput", function () { return typeof onGroupPollSearchInput !== 'undefined' ? onGroupPollSearchInput : undefined; });
  __v102Export("ownerCycleArabicSubFlag", function () { return typeof ownerCycleArabicSubFlag !== 'undefined' ? ownerCycleArabicSubFlag : undefined; });
  __v102Export("ownerRunDuplicateScan", function () { return typeof ownerRunDuplicateScan !== 'undefined' ? ownerRunDuplicateScan : undefined; });
  __v102Export("ownerDismissDuplicateScan", function () { return typeof ownerDismissDuplicateScan !== 'undefined' ? ownerDismissDuplicateScan : undefined; });
  __v102Export("ownerCleanAllDetectedDuplicates", function () { return typeof ownerCleanAllDetectedDuplicates !== 'undefined' ? ownerCleanAllDetectedDuplicates : undefined; });
  __v102Export("ownerRunTitleFixScan", function () { return typeof ownerRunTitleFixScan !== 'undefined' ? ownerRunTitleFixScan : undefined; });
  __v102Export("ownerToggleTitleFixItem", function () { return typeof ownerToggleTitleFixItem !== 'undefined' ? ownerToggleTitleFixItem : undefined; });
  __v102Export("ownerEditTitleFixValue", function () { return typeof ownerEditTitleFixValue !== 'undefined' ? ownerEditTitleFixValue : undefined; });
  __v102Export("ownerDismissTitleFixScan", function () { return typeof ownerDismissTitleFixScan !== 'undefined' ? ownerDismissTitleFixScan : undefined; });
  __v102Export("ownerApplyTitleFixes", function () { return typeof ownerApplyTitleFixes !== 'undefined' ? ownerApplyTitleFixes : undefined; });
  __v102Export("ownerToggleMangaBmGuide", function () { return typeof ownerToggleMangaBmGuide !== 'undefined' ? ownerToggleMangaBmGuide : undefined; });
  __v102Export("ownerCopyMangaBookmarklet", function () { return typeof ownerCopyMangaBookmarklet !== 'undefined' ? ownerCopyMangaBookmarklet : undefined; });
  __v102Export("ownerPasteMangaBridgeFromClipboard", function () { return typeof ownerPasteMangaBridgeFromClipboard !== 'undefined' ? ownerPasteMangaBridgeFromClipboard : undefined; });
  __v102Export("ownerLoadMangaBridgeFromText", function () { return typeof ownerLoadMangaBridgeFromText !== 'undefined' ? ownerLoadMangaBridgeFromText : undefined; });
  __v102Export("ownerSetMangaBridgeTarget", function () { return typeof ownerSetMangaBridgeTarget !== 'undefined' ? ownerSetMangaBridgeTarget : undefined; });
  __v102Export("ownerSetMangaBridgeLang", function () { return typeof ownerSetMangaBridgeLang !== 'undefined' ? ownerSetMangaBridgeLang : undefined; });
  __v102Export("ownerToggleMangaBridgeSkipExisting", function () { return typeof ownerToggleMangaBridgeSkipExisting !== 'undefined' ? ownerToggleMangaBridgeSkipExisting : undefined; });
  __v102Export("ownerToggleMangaBridgeChapter", function () { return typeof ownerToggleMangaBridgeChapter !== 'undefined' ? ownerToggleMangaBridgeChapter : undefined; });
  __v102Export("ownerSelectAllMangaBridgeChapters", function () { return typeof ownerSelectAllMangaBridgeChapters !== 'undefined' ? ownerSelectAllMangaBridgeChapters : undefined; });
  __v102Export("ownerDismissMangaBridge", function () { return typeof ownerDismissMangaBridge !== 'undefined' ? ownerDismissMangaBridge : undefined; });
  __v102Export("ownerSetChFilterManga", function () { return typeof ownerSetChFilterManga !== 'undefined' ? ownerSetChFilterManga : undefined; });
  __v102Export("ownerDeleteAllChaptersForManga", function () { return typeof ownerDeleteAllChaptersForManga !== 'undefined' ? ownerDeleteAllChaptersForManga : undefined; });
  __v102Export("ownerPublishMangaBridgeQueue", function () { return typeof ownerPublishMangaBridgeQueue !== 'undefined' ? ownerPublishMangaBridgeQueue : undefined; });
  __v102Export("toggleReaderAutoScroll", function () { return typeof toggleReaderAutoScroll !== 'undefined' ? toggleReaderAutoScroll : undefined; });
  __v102Export("setReaderAutoScrollSpeed", function () { return typeof setReaderAutoScrollSpeed !== 'undefined' ? setReaderAutoScrollSpeed : undefined; });
  __v102Export("toggleReaderPageGap", function () { return typeof toggleReaderPageGap !== 'undefined' ? toggleReaderPageGap : undefined; });
  __v102Export("setReaderModeExplicit", function () { return typeof setReaderModeExplicit !== 'undefined' ? setReaderModeExplicit : undefined; });
  __v102Export("onReaderScrubInput", function () { return typeof onReaderScrubInput !== 'undefined' ? onReaderScrubInput : undefined; });
  __v102Export("onReaderScrubCommit", function () { return typeof onReaderScrubCommit !== 'undefined' ? onReaderScrubCommit : undefined; });
  __v102Export("hideReaderScrubBubble", function () { return typeof hideReaderScrubBubble !== 'undefined' ? hideReaderScrubBubble : undefined; });
  __v102Export("toggleReaderChaptersSheet", function () { return typeof toggleReaderChaptersSheet !== 'undefined' ? toggleReaderChaptersSheet : undefined; });
  __v102Export("closeReaderChaptersSheet", function () { return typeof closeReaderChaptersSheet !== 'undefined' ? closeReaderChaptersSheet : undefined; });
  __v102Export("toggleReaderChaptersSort", function () { return typeof toggleReaderChaptersSort !== 'undefined' ? toggleReaderChaptersSort : undefined; });
  __v102Export("toggleDetailChSort", function () { return typeof toggleDetailChSort !== 'undefined' ? toggleDetailChSort : undefined; });
  __v102Export("toggleDetailChLayout", function () { return typeof toggleDetailChLayout !== 'undefined' ? toggleDetailChLayout : undefined; });
  __v102Export("setDetailChSearch", function () { return typeof setDetailChSearch !== 'undefined' ? setDetailChSearch : undefined; });
  __v102Export("loadMoreDetailChapters", function () { return typeof loadMoreDetailChapters !== 'undefined' ? loadMoreDetailChapters : undefined; });
  __v102Export("renderReaderChaptersSheetList", function () { return typeof renderReaderChaptersSheetList !== 'undefined' ? renderReaderChaptersSheetList : undefined; });
  __v102Export("jumpToBrowseGenre", function () { return typeof jumpToBrowseGenre !== 'undefined' ? jumpToBrowseGenre : undefined; });
  __v102Export("toggleApEpisodesSort", function () { return typeof toggleApEpisodesSort !== 'undefined' ? toggleApEpisodesSort : undefined; });
  __v102Export("onApEpisodesSearch", function () { return typeof onApEpisodesSearch !== 'undefined' ? onApEpisodesSearch : undefined; });
  __v102Export("setLibrarySearchQuery", function () { return typeof setLibrarySearchQuery !== 'undefined' ? setLibrarySearchQuery : undefined; });
  __v102Export("sayroHaptic", function () { return typeof sayroHaptic !== 'undefined' ? sayroHaptic : undefined; });
  __v102Export("openOfflineVaultNow", function () { return typeof openOfflineVaultNow !== 'undefined' ? openOfflineVaultNow : undefined; });
  __v102Export("toggleShRoomSearch", function () { return typeof toggleShRoomSearch !== 'undefined' ? toggleShRoomSearch : undefined; });
  __v102Export("onShRoomSearch", function () { return typeof onShRoomSearch !== 'undefined' ? onShRoomSearch : undefined; });
  __v102Export("toggleShComposerSpoiler", function () { return typeof toggleShComposerSpoiler !== 'undefined' ? toggleShComposerSpoiler : undefined; });
  __v102Export("toggleShEmojiTray", function () { return typeof toggleShEmojiTray !== 'undefined' ? toggleShEmojiTray : undefined; });
  __v102Export("insertShQuickChip", function () { return typeof insertShQuickChip !== 'undefined' ? insertShQuickChip : undefined; });
  __v102Export("setShDmFilter", function () { return typeof setShDmFilter !== 'undefined' ? setShDmFilter : undefined; });
  __v102Export("handleShMsgsScroll", function () { return typeof handleShMsgsScroll !== 'undefined' ? handleShMsgsScroll : undefined; });
  __v102Export("scrollShToBottom", function () { return typeof scrollShToBottom !== 'undefined' ? scrollShToBottom : undefined; });
  __v102Export("cancelOfflineBatchDownload", function () { return typeof cancelOfflineBatchDownload !== 'undefined' ? cancelOfflineBatchDownload : undefined; });
  __v102Export("toggleOfflineMangaExpand", function () { return typeof toggleOfflineMangaExpand !== 'undefined' ? toggleOfflineMangaExpand : undefined; });
  __v102Export("setOfflineClearAllConfirm", function () { return typeof setOfflineClearAllConfirm !== 'undefined' ? setOfflineClearAllConfirm : undefined; });
  __v102Export("requestRemoveOfflineManga", function () { return typeof requestRemoveOfflineManga !== 'undefined' ? requestRemoveOfflineManga : undefined; });
  __v102Export("cancelRemoveOfflineManga", function () { return typeof cancelRemoveOfflineManga !== 'undefined' ? cancelRemoveOfflineManga : undefined; });
  __v102Export("removeOfflineManga", function () { return typeof removeOfflineManga !== 'undefined' ? removeOfflineManga : undefined; });
  __v102Export("submitFullSearchPage", function () { return typeof submitFullSearchPage !== 'undefined' ? submitFullSearchPage : undefined; });
  __v102Export("openSearchResultsPage", function () { return typeof openSearchResultsPage !== 'undefined' ? openSearchResultsPage : undefined; });
  __v102Export("closeSearchResultsPage", function () { return typeof closeSearchResultsPage !== 'undefined' ? closeSearchResultsPage : undefined; });
  __v102Export("submitSearchResultsInline", function () { return typeof submitSearchResultsInline !== 'undefined' ? submitSearchResultsInline : undefined; });
  __v102Export("onSearchResultsInput", function () { return typeof onSearchResultsInput !== 'undefined' ? onSearchResultsInput : undefined; });
  __v102Export("setSearchResultsFormat", function () { return typeof setSearchResultsFormat !== 'undefined' ? setSearchResultsFormat : undefined; });
  __v102Export("openPanelSnapStudio", function () { return typeof openPanelSnapStudio !== 'undefined' ? openPanelSnapStudio : undefined; });
  __v102Export("closePanelSnapStudio", function () { return typeof closePanelSnapStudio !== 'undefined' ? closePanelSnapStudio : undefined; });
  __v102Export("setPanelSnapCrop", function () { return typeof setPanelSnapCrop !== 'undefined' ? setPanelSnapCrop : undefined; });
  __v102Export("setPanelSnapPan", function () { return typeof setPanelSnapPan !== 'undefined' ? setPanelSnapPan : undefined; });
  __v102Export("setPanelSnapStyle", function () { return typeof setPanelSnapStyle !== 'undefined' ? setPanelSnapStyle : undefined; });
  __v102Export("setPanelSnapQuote", function () { return typeof setPanelSnapQuote !== 'undefined' ? setPanelSnapQuote : undefined; });
  __v102Export("downloadPanelSnap", function () { return typeof downloadPanelSnap !== 'undefined' ? downloadPanelSnap : undefined; });
  __v102Export("sharePanelSnap", function () { return typeof sharePanelSnap !== 'undefined' ? sharePanelSnap : undefined; });
  __v102Export("savePanelSnapToWall", function () { return typeof savePanelSnapToWall !== 'undefined' ? savePanelSnapToWall : undefined; });
  __v102Export("downloadSavedPanelSnap", function () { return typeof downloadSavedPanelSnap !== 'undefined' ? downloadSavedPanelSnap : undefined; });
  __v102Export("deletePanelSnapFromWall", function () { return typeof deletePanelSnapFromWall !== 'undefined' ? deletePanelSnapFromWall : undefined; });
  __v102Export("jumpFromAnimeToMangaBridge", function () { return typeof jumpFromAnimeToMangaBridge !== 'undefined' ? jumpFromAnimeToMangaBridge : undefined; });
  __v102Export("toggleMangaBridgeEditor", function () { return typeof toggleMangaBridgeEditor !== 'undefined' ? toggleMangaBridgeEditor : undefined; });
  __v102Export("saveCustomMangaBridge", function () { return typeof saveCustomMangaBridge !== 'undefined' ? saveCustomMangaBridge : undefined; });
  __v102Export("openSeiyuuExplorer", function () { return typeof openSeiyuuExplorer !== 'undefined' ? openSeiyuuExplorer : undefined; });
  __v102Export("closeSeiyuuModal", function () { return typeof closeSeiyuuModal !== 'undefined' ? closeSeiyuuModal : undefined; });
  __v102Export("setReaderAmbientMode", function () { return typeof setReaderAmbientMode !== 'undefined' ? setReaderAmbientMode : undefined; });
  __v102Export("updateReaderAmbientVolume", function () { return typeof updateReaderAmbientVolume !== 'undefined' ? updateReaderAmbientVolume : undefined; });
  __v102Export("openArenaModal", function () { return typeof openArenaModal !== 'undefined' ? openArenaModal : undefined; });
  __v102Export("closeArenaModal", function () { return typeof closeArenaModal !== 'undefined' ? closeArenaModal : undefined; });
  __v102Export("setArenaConfig", function () { return typeof setArenaConfig !== 'undefined' ? setArenaConfig : undefined; });
  __v102Export("startArenaTournament", function () { return typeof startArenaTournament !== 'undefined' ? startArenaTournament : undefined; });
  __v102Export("pickArenaWinner", function () { return typeof pickArenaWinner !== 'undefined' ? pickArenaWinner : undefined; });
  __v102Export("downloadArenaCard", function () { return typeof downloadArenaCard !== 'undefined' ? downloadArenaCard : undefined; });
  __v102Export("shareArenaCard", function () { return typeof shareArenaCard !== 'undefined' ? shareArenaCard : undefined; });
  __v102Export("openTheoriesModal", function () { return typeof openTheoriesModal !== 'undefined' ? openTheoriesModal : undefined; });
  __v102Export("closeTheoriesModal", function () { return typeof closeTheoriesModal !== 'undefined' ? closeTheoriesModal : undefined; });
  __v102Export("showTheoriesListTab", function () { return typeof showTheoriesListTab !== 'undefined' ? showTheoriesListTab : undefined; });
  __v102Export("openTheoryComposeFromReader", function () { return typeof openTheoryComposeFromReader !== 'undefined' ? openTheoryComposeFromReader : undefined; });
  __v102Export("openTheoryComposeFromPlayer", function () { return typeof openTheoryComposeFromPlayer !== 'undefined' ? openTheoryComposeFromPlayer : undefined; });
  __v102Export("openTheoryComposeForWork", function () { return typeof openTheoryComposeForWork !== 'undefined' ? openTheoryComposeForWork : undefined; });
  __v102Export("submitNewTheory", function () { return typeof submitNewTheory !== 'undefined' ? submitNewTheory : undefined; });
  __v102Export("cycleTheoryStatus", function () { return typeof cycleTheoryStatus !== 'undefined' ? cycleTheoryStatus : undefined; });
  __v102Export("deleteTheoryItem", function () { return typeof deleteTheoryItem !== 'undefined' ? deleteTheoryItem : undefined; });
  __v102Export("jumpToTheoryMoment", function () { return typeof jumpToTheoryMoment !== 'undefined' ? jumpToTheoryMoment : undefined; });
  __v102Export("renderTheoriesModal", function () { return typeof renderTheoriesModal !== 'undefined' ? renderTheoriesModal : undefined; });
  __v102Export("openMoodModal", function () { return typeof openMoodModal !== 'undefined' ? openMoodModal : undefined; });
  __v102Export("closeMoodModal", function () { return typeof closeMoodModal !== 'undefined' ? closeMoodModal : undefined; });
  __v102Export("setMoodStepChoice", function () { return typeof setMoodStepChoice !== 'undefined' ? setMoodStepChoice : undefined; });
  __v102Export("toggleMoodExcludeCompleted", function () { return typeof toggleMoodExcludeCompleted !== 'undefined' ? toggleMoodExcludeCompleted : undefined; });
  __v102Export("shuffleMoodPicks", function () { return typeof shuffleMoodPicks !== 'undefined' ? shuffleMoodPicks : undefined; });
  __v102Export("openWrappedModal", function () { return typeof openWrappedModal !== 'undefined' ? openWrappedModal : undefined; });
  __v102Export("closeWrappedModal", function () { return typeof closeWrappedModal !== 'undefined' ? closeWrappedModal : undefined; });
  __v102Export("shareSayroApp", function () { return typeof shareSayroApp !== 'undefined' ? shareSayroApp : undefined; });
  __v102Export("copySayroAppUrl", function () { return typeof copySayroAppUrl !== 'undefined' ? copySayroAppUrl : undefined; });
  __v102Export("copyWorkTitle", function () { return typeof copyWorkTitle !== 'undefined' ? copyWorkTitle : undefined; });
  __v102Export("applyRecentSearch", function () { return typeof applyRecentSearch !== 'undefined' ? applyRecentSearch : undefined; });
  __v102Export("clearRecentSearches", function () { return typeof clearRecentSearches !== 'undefined' ? clearRecentSearches : undefined; });
  __v102Export("clearInstantSearchInput", function () { return typeof clearInstantSearchInput !== 'undefined' ? clearInstantSearchInput : undefined; });
  __v102Export("clearSearchResultsInput", function () { return typeof clearSearchResultsInput !== 'undefined' ? clearSearchResultsInput : undefined; });
  __v102Export("openReportIssueModal", function () { return typeof openReportIssueModal !== 'undefined' ? openReportIssueModal : undefined; });
  __v102Export("openReportIssueFromPlayer", function () { return typeof openReportIssueFromPlayer !== 'undefined' ? openReportIssueFromPlayer : undefined; });
  __v102Export("closeReportIssueModal", function () { return typeof closeReportIssueModal !== 'undefined' ? closeReportIssueModal : undefined; });
  __v102Export("setReportReason", function () { return typeof setReportReason !== 'undefined' ? setReportReason : undefined; });
  __v102Export("submitReportIssue", function () { return typeof submitReportIssue !== 'undefined' ? submitReportIssue : undefined; });
  __v102Export("openAboutSayroModal", function () { return typeof openAboutSayroModal !== 'undefined' ? openAboutSayroModal : undefined; });
  __v102Export("closeAboutSayroModal", function () { return typeof closeAboutSayroModal !== 'undefined' ? closeAboutSayroModal : undefined; });
  __v102Export("clearSayroCoversCache", function () { return typeof clearSayroCoversCache !== 'undefined' ? clearSayroCoversCache : undefined; });
  __v102Export("nextWrappedSlide", function () { return typeof nextWrappedSlide !== 'undefined' ? nextWrappedSlide : undefined; });
  __v102Export("prevWrappedSlide", function () { return typeof prevWrappedSlide !== 'undefined' ? prevWrappedSlide : undefined; });
  __v102Export("goWrappedSlide", function () { return typeof goWrappedSlide !== 'undefined' ? goWrappedSlide : undefined; });
  __v102Export("downloadWrappedCard", function () { return typeof downloadWrappedCard !== 'undefined' ? downloadWrappedCard : undefined; });
  __v102Export("shareWrappedCard", function () { return typeof shareWrappedCard !== 'undefined' ? shareWrappedCard : undefined; });
  __v102Export("openShelfExplorer", function () { return typeof openShelfExplorer !== 'undefined' ? openShelfExplorer : undefined; });
  __v102Export("closeShelfExplorer", function () { return typeof closeShelfExplorer !== 'undefined' ? closeShelfExplorer : undefined; });
  __v102Export("setShelfExplorerQuery", function () { return typeof setShelfExplorerQuery !== 'undefined' ? setShelfExplorerQuery : undefined; });
  __v102Export("setShelfExplorerSort", function () { return typeof setShelfExplorerSort !== 'undefined' ? setShelfExplorerSort : undefined; });
  __v102Export("toggleShelfExplorerArOnly", function () { return typeof toggleShelfExplorerArOnly !== 'undefined' ? toggleShelfExplorerArOnly : undefined; });
  __v102Export("loadMoreShelfExplorer", function () { return typeof loadMoreShelfExplorer !== 'undefined' ? loadMoreShelfExplorer : undefined; });
  __v102Export("ownerHandleSubFileUpload", function () { return typeof ownerHandleSubFileUpload !== 'undefined' ? ownerHandleSubFileUpload : undefined; });
  __v102Export("ownerParseSubTextArea", function () { return typeof ownerParseSubTextArea !== 'undefined' ? ownerParseSubTextArea : undefined; });
  __v102Export("ownerDownloadDirectVtt", function () { return typeof ownerDownloadDirectVtt !== 'undefined' ? ownerDownloadDirectVtt : undefined; });
  __v102Export("ownerCopySubPromptForAI", function () { return typeof ownerCopySubPromptForAI !== 'undefined' ? ownerCopySubPromptForAI : undefined; });
  __v102Export("ownerAssembleTranslatedVtt", function () { return typeof ownerAssembleTranslatedVtt !== 'undefined' ? ownerAssembleTranslatedVtt : undefined; });
  __v102Export("ownerApplyBulkSubtitlePattern", function () { return typeof ownerApplyBulkSubtitlePattern !== 'undefined' ? ownerApplyBulkSubtitlePattern : undefined; });
  __v102Export("ownerShiftSubTiming", function () { return typeof ownerShiftSubTiming !== 'undefined' ? ownerShiftSubTiming : undefined; });
  __v102Export("runOwnerScanMissingSeasons", function () { return typeof runOwnerScanMissingSeasons !== 'undefined' ? runOwnerScanMissingSeasons : undefined; });
  __v102Export("skipDailyGuessForHint", function () { return typeof skipDailyGuessForHint !== 'undefined' ? skipDailyGuessForHint : undefined; });
  __v102Export("startSayroTour", function () { return typeof startSayroTour !== 'undefined' ? startSayroTour : undefined; });
  __v102Export("nextSayroTourStep", function () { return typeof nextSayroTourStep !== 'undefined' ? nextSayroTourStep : undefined; });
  __v102Export("prevSayroTourStep", function () { return typeof prevSayroTourStep !== 'undefined' ? prevSayroTourStep : undefined; });
  __v102Export("skipSayroTour", function () { return typeof skipSayroTour !== 'undefined' ? skipSayroTour : undefined; });
  __v102Export("finishSayroTour", function () { return typeof finishSayroTour !== 'undefined' ? finishSayroTour : undefined; });
  __v102Export("replayAllSayroTours", function () { return typeof replayAllSayroTours !== 'undefined' ? replayAllSayroTours : undefined; });
  __v102Export("dismissSayroSplash", function () { return typeof dismissSayroSplash !== 'undefined' ? dismissSayroSplash : undefined; });
  __v102Export("toggleEpisodeCommentsDrawer", function () { return typeof toggleEpisodeCommentsDrawer !== 'undefined' ? toggleEpisodeCommentsDrawer : undefined; });
  __v102Export("postEpisodeComment", function () { return typeof postEpisodeComment !== 'undefined' ? postEpisodeComment : undefined; });
  __v102Export("ownerSelectAnimeForEps", function () { return typeof ownerSelectAnimeForEps !== 'undefined' ? ownerSelectAnimeForEps : undefined; });
  __v102Export("ownerAddAnimeServerRow", function () { return typeof ownerAddAnimeServerRow !== 'undefined' ? ownerAddAnimeServerRow : undefined; });
  __v102Export("ownerRemoveAnimeServerRow", function () { return typeof ownerRemoveAnimeServerRow !== 'undefined' ? ownerRemoveAnimeServerRow : undefined; });
  __v102Export("ownerAddAnimeQualityRow", function () { return typeof ownerAddAnimeQualityRow !== 'undefined' ? ownerAddAnimeQualityRow : undefined; });
  __v102Export("ownerRemoveAnimeQualityRow", function () { return typeof ownerRemoveAnimeQualityRow !== 'undefined' ? ownerRemoveAnimeQualityRow : undefined; });
  __v102Export("ownerAutoFetchEpisodeTitle", function () { return typeof ownerAutoFetchEpisodeTitle !== 'undefined' ? ownerAutoFetchEpisodeTitle : undefined; });
  __v102Export("ownerSaveAnimeEpisode", function () { return typeof ownerSaveAnimeEpisode !== 'undefined' ? ownerSaveAnimeEpisode : undefined; });
  __v102Export("ownerEditAnimeEpisode", function () { return typeof ownerEditAnimeEpisode !== 'undefined' ? ownerEditAnimeEpisode : undefined; });
  __v102Export("ownerDeleteAnimeEpisode", function () { return typeof ownerDeleteAnimeEpisode !== 'undefined' ? ownerDeleteAnimeEpisode : undefined; });
  __v102Export("ownerSetAnimePanelMode", function () { return typeof ownerSetAnimePanelMode !== 'undefined' ? ownerSetAnimePanelMode : undefined; });
  __v102Export("ownerSetBatchSubMode", function () { return typeof ownerSetBatchSubMode !== 'undefined' ? ownerSetBatchSubMode : undefined; });
  __v102Export("ownerFetchArchiveFolder", function () { return typeof ownerFetchArchiveFolder !== 'undefined' ? ownerFetchArchiveFolder : undefined; });
  __v102Export("ownerAutoConvertPatternFromUrl", function () { return typeof ownerAutoConvertPatternFromUrl !== 'undefined' ? ownerAutoConvertPatternFromUrl : undefined; });
  __v102Export("ownerGeneratePatternBatch", function () { return typeof ownerGeneratePatternBatch !== 'undefined' ? ownerGeneratePatternBatch : undefined; });
  __v102Export("ownerParseBulkPasteBatch", function () { return typeof ownerParseBulkPasteBatch !== 'undefined' ? ownerParseBulkPasteBatch : undefined; });
  __v102Export("ownerBatchUpdateItem", function () { return typeof ownerBatchUpdateItem !== 'undefined' ? ownerBatchUpdateItem : undefined; });
  __v102Export("ownerBatchRemoveItem", function () { return typeof ownerBatchRemoveItem !== 'undefined' ? ownerBatchRemoveItem : undefined; });
  __v102Export("ownerBatchClearQueue", function () { return typeof ownerBatchClearQueue !== 'undefined' ? ownerBatchClearQueue : undefined; });
  __v102Export("ownerBatchFetchMalTitles", function () { return typeof ownerBatchFetchMalTitles !== 'undefined' ? ownerBatchFetchMalTitles : undefined; });
  __v102Export("ownerCommitBatchEpisodes", function () { return typeof ownerCommitBatchEpisodes !== 'undefined' ? ownerCommitBatchEpisodes : undefined; });
  __v102Export("ownerRequestClearAllAnimeEps", function () { return typeof ownerRequestClearAllAnimeEps !== 'undefined' ? ownerRequestClearAllAnimeEps : undefined; });
  __v102Export("ownerConfirmClearAllAnimeEps", function () { return typeof ownerConfirmClearAllAnimeEps !== 'undefined' ? ownerConfirmClearAllAnimeEps : undefined; });
  __v102Export("showToast", function () { return typeof showToast !== 'undefined' ? showToast : undefined; });
  __v102Export("renderOwnerModal", function () { return typeof renderOwnerModal !== 'undefined' ? renderOwnerModal : undefined; });
  __v102Export("syncUserCloudProfile", function () { return typeof syncUserCloudProfile !== 'undefined' ? syncUserCloudProfile : undefined; });
  __v102Export("setHomeFormatFilter", function () { return typeof setHomeFormatFilter !== 'undefined' ? setHomeFormatFilter : undefined; });
  __v102Export("openFullCommentsPage", function () { return typeof openFullCommentsPage !== 'undefined' ? openFullCommentsPage : undefined; });
  __v102Export("closeFullCommentsPage", function () { return typeof closeFullCommentsPage !== 'undefined' ? closeFullCommentsPage : undefined; });
  __v102Export("startNextEpisodeCountdown", function () { return typeof startNextEpisodeCountdown !== 'undefined' ? startNextEpisodeCountdown : undefined; });
  __v102Export("cancelNextEpisodeCountdown", function () { return typeof cancelNextEpisodeCountdown !== 'undefined' ? cancelNextEpisodeCountdown : undefined; });
  __v102Export("playNextEpisodeNow", function () { return typeof playNextEpisodeNow !== 'undefined' ? playNextEpisodeNow : undefined; });
  __v102Export("setSearchTab", function () { return typeof setSearchTab !== 'undefined' ? setSearchTab : undefined; });
  __v102Export("openCreatorWorks", function () { return typeof openCreatorWorks !== 'undefined' ? openCreatorWorks : undefined; });
  __v102Export("closeCreatorWorks", function () { return typeof closeCreatorWorks !== 'undefined' ? closeCreatorWorks : undefined; });
  __v102Export("signInWithProvider", function () { return typeof signInWithProvider !== 'undefined' ? signInWithProvider : undefined; });
  __v102Export("checkUsernameLive", function () { return typeof checkUsernameLive !== 'undefined' ? checkUsernameLive : undefined; });
  __v102Export("pickSuggestedUsername", function () { return typeof pickSuggestedUsername !== 'undefined' ? pickSuggestedUsername : undefined; });
  __v102Export("claimProfileUsername", function () { return typeof claimProfileUsername !== 'undefined' ? claimProfileUsername : undefined; });
  __v102Export("openPublicProfile", function () { return typeof openPublicProfile !== 'undefined' ? openPublicProfile : undefined; });
  __v102Export("closePublicProfile", function () { return typeof closePublicProfile !== 'undefined' ? closePublicProfile : undefined; });
  __v102Export("toggleFollowUser", function () { return typeof toggleFollowUser !== 'undefined' ? toggleFollowUser : undefined; });
  __v102Export("openSocialHub", function () { return typeof openSocialHub !== 'undefined' ? openSocialHub : undefined; });
  __v102Export("closeSocialHub", function () { return typeof closeSocialHub !== 'undefined' ? closeSocialHub : undefined; });
  __v102Export("setSocialHubTab", function () { return typeof setSocialHubTab !== 'undefined' ? setSocialHubTab : undefined; });
  __v102Export("exitSocialChatRoom", function () { return typeof exitSocialChatRoom !== 'undefined' ? exitSocialChatRoom : undefined; });
  __v102Export("renderSocialHubBody", function () { return typeof renderSocialHubBody !== 'undefined' ? renderSocialHubBody : undefined; });
  __v102Export("startPrivateChatWith", function () { return typeof startPrivateChatWith !== 'undefined' ? startPrivateChatWith : undefined; });
  __v102Export("startDmByUsername", function () { return typeof startDmByUsername !== 'undefined' ? startDmByUsername : undefined; });
  __v102Export("createSocialGroup", function () { return typeof createSocialGroup !== 'undefined' ? createSocialGroup : undefined; });
  __v102Export("joinGroupById", function () { return typeof joinGroupById !== 'undefined' ? joinGroupById : undefined; });
  __v102Export("joinPrivateGroupByCode", function () { return typeof joinPrivateGroupByCode !== 'undefined' ? joinPrivateGroupByCode : undefined; });
  __v102Export("openChatRoom", function () { return typeof openChatRoom !== 'undefined' ? openChatRoom : undefined; });
  __v102Export("sendSocialMessage", function () { return typeof sendSocialMessage !== 'undefined' ? sendSocialMessage : undefined; });
  __v102Export("saveOwnerAlertWebhook", function () { return typeof saveOwnerAlertWebhook !== 'undefined' ? saveOwnerAlertWebhook : undefined; });
  __v102Export("clearOwnerErrorLogs", function () { return typeof clearOwnerErrorLogs !== 'undefined' ? clearOwnerErrorLogs : undefined; });
  __v102Export("emailOwnerErrorReport", function () { return typeof emailOwnerErrorReport !== 'undefined' ? emailOwnerErrorReport : undefined; });
  __v102Export("dismissHomeGreeting", function () { return typeof dismissHomeGreeting !== 'undefined' ? dismissHomeGreeting : undefined; });
  __v102Export("openProfileSettingsMenu", function () { return typeof openProfileSettingsMenu !== 'undefined' ? openProfileSettingsMenu : undefined; });
  __v102Export("closeProfileSettingsMenu", function () { return typeof closeProfileSettingsMenu !== 'undefined' ? closeProfileSettingsMenu : undefined; });
  __v102Export("renderProfileSettingsMenu", function () { return typeof renderProfileSettingsMenu !== 'undefined' ? renderProfileSettingsMenu : undefined; });
  __v102Export("openOwnerAnimeEpisodes", function () { return typeof openOwnerAnimeEpisodes !== 'undefined' ? openOwnerAnimeEpisodes : undefined; });
  __v102Export("ownerCancelAnimeEpEdit", function () { return typeof ownerCancelAnimeEpEdit !== 'undefined' ? ownerCancelAnimeEpEdit : undefined; });
  __v102Export("saveDisplayNameQuick", function () { return typeof saveDisplayNameQuick !== 'undefined' ? saveDisplayNameQuick : undefined; });
  __v102Export("togglePrivateAccount", function () { return typeof togglePrivateAccount !== 'undefined' ? togglePrivateAccount : undefined; });
  __v102Export("setDmPrivacy", function () { return typeof setDmPrivacy !== 'undefined' ? setDmPrivacy : undefined; });
  __v102Export("toggleBlockUser", function () { return typeof toggleBlockUser !== 'undefined' ? toggleBlockUser : undefined; });
  __v102Export("openFollowListModal", function () { return typeof openFollowListModal !== 'undefined' ? openFollowListModal : undefined; });
  __v102Export("closeFollowListModal", function () { return typeof closeFollowListModal !== 'undefined' ? closeFollowListModal : undefined; });
  __v102Export("toggleFollowFromList", function () { return typeof toggleFollowFromList !== 'undefined' ? toggleFollowFromList : undefined; });
  __v102Export("syncSocialHubViewport", function () { return typeof syncSocialHubViewport !== 'undefined' ? syncSocialHubViewport : undefined; });
  __v102Export("onShDmSearchInput", function () { return typeof onShDmSearchInput !== 'undefined' ? onShDmSearchInput : undefined; });
  __v102Export("toggleShCreateGroup", function () { return typeof toggleShCreateGroup !== 'undefined' ? toggleShCreateGroup : undefined; });
  __v102Export("toggleShJoinCode", function () { return typeof toggleShJoinCode !== 'undefined' ? toggleShJoinCode : undefined; });
  __v102Export("onShGroupSearch", function () { return typeof onShGroupSearch !== 'undefined' ? onShGroupSearch : undefined; });
  __v102Export("setSiteTheme", function () { return typeof setSiteTheme !== 'undefined' ? setSiteTheme : undefined; });
  __v102Export("clearAnimeHistory", function () { return typeof clearAnimeHistory !== 'undefined' ? clearAnimeHistory : undefined; });
  __v102Export("clearReadingHistory", function () { return typeof clearReadingHistory !== 'undefined' ? clearReadingHistory : undefined; });
  __v102Export("ownerForceSyncCloud", function () { return typeof ownerForceSyncCloud !== 'undefined' ? ownerForceSyncCloud : undefined; });
  __v102Export("openShareWorkPicker", function () { return typeof openShareWorkPicker !== 'undefined' ? openShareWorkPicker : undefined; });
  __v102Export("openQuickShareToChat", function () { return typeof openQuickShareToChat !== 'undefined' ? openQuickShareToChat : undefined; });
  __v102Export("closeShareWorkPicker", function () { return typeof closeShareWorkPicker !== 'undefined' ? closeShareWorkPicker : undefined; });
  __v102Export("setShareWorkFilter", function () { return typeof setShareWorkFilter !== 'undefined' ? setShareWorkFilter : undefined; });
  __v102Export("onShareWorkSearch", function () { return typeof onShareWorkSearch !== 'undefined' ? onShareWorkSearch : undefined; });
  __v102Export("selectWorkToShare", function () { return typeof selectWorkToShare !== 'undefined' ? selectWorkToShare : undefined; });
  __v102Export("clearSelectedShareWork", function () { return typeof clearSelectedShareWork !== 'undefined' ? clearSelectedShareWork : undefined; });
  __v102Export("confirmSendSharedWork", function () { return typeof confirmSendSharedWork !== 'undefined' ? confirmSendSharedWork : undefined; });
  __v102Export("openSharedWorkFromChat", function () { return typeof openSharedWorkFromChat !== 'undefined' ? openSharedWorkFromChat : undefined; });
  __v102Export("openPwaInstallModal", function () { return typeof openPwaInstallModal !== 'undefined' ? openPwaInstallModal : undefined; });
  __v102Export("closePwaInstallModal", function () { return typeof closePwaInstallModal !== 'undefined' ? closePwaInstallModal : undefined; });
  __v102Export("triggerNativePwaInstall", function () { return typeof triggerNativePwaInstall !== 'undefined' ? triggerNativePwaInstall : undefined; });
  __v102Export("applyPwaUpdate", function () { return typeof applyPwaUpdate !== 'undefined' ? applyPwaUpdate : undefined; });
  __v102Export("shareWorkDirectLink", function () { return typeof shareWorkDirectLink !== 'undefined' ? shareWorkDirectLink : undefined; });
  __v102Export("shareUserDirectLink", function () { return typeof shareUserDirectLink !== 'undefined' ? shareUserDirectLink : undefined; });
  __v102Export("shareMyProfileLink", function () { return typeof shareMyProfileLink !== 'undefined' ? shareMyProfileLink : undefined; });
  __v102Export("setReaderTint", function () { return typeof setReaderTint !== 'undefined' ? setReaderTint : undefined; });
  __v102Export("openTasteCardModal", function () { return typeof openTasteCardModal !== 'undefined' ? openTasteCardModal : undefined; });
  __v102Export("closeTasteCardModal", function () { return typeof closeTasteCardModal !== 'undefined' ? closeTasteCardModal : undefined; });
  __v102Export("setTasteCardFormat", function () { return typeof setTasteCardFormat !== 'undefined' ? setTasteCardFormat : undefined; });
  __v102Export("setTasteCardAccent", function () { return typeof setTasteCardAccent !== 'undefined' ? setTasteCardAccent : undefined; });
  __v102Export("downloadTasteCard", function () { return typeof downloadTasteCard !== 'undefined' ? downloadTasteCard : undefined; });
  __v102Export("shareTasteCard", function () { return typeof shareTasteCard !== 'undefined' ? shareTasteCard : undefined; });
  __v102Export("setChatReplyTarget", function () { return typeof setChatReplyTarget !== 'undefined' ? setChatReplyTarget : undefined; });
  __v102Export("cancelChatReply", function () { return typeof cancelChatReply !== 'undefined' ? cancelChatReply : undefined; });
  __v102Export("toggleReactionPicker", function () { return typeof toggleReactionPicker !== 'undefined' ? toggleReactionPicker : undefined; });
  __v102Export("toggleMessageReaction", function () { return typeof toggleMessageReaction !== 'undefined' ? toggleMessageReaction : undefined; });
  __v102Export("scrollToChatMessage", function () { return typeof scrollToChatMessage !== 'undefined' ? scrollToChatMessage : undefined; });
  __v102Export("onChatBubbleTouchStart", function () { return typeof onChatBubbleTouchStart !== 'undefined' ? onChatBubbleTouchStart : undefined; });
  __v102Export("onChatBubbleTouchMove", function () { return typeof onChatBubbleTouchMove !== 'undefined' ? onChatBubbleTouchMove : undefined; });
  __v102Export("onChatBubbleTouchEnd", function () { return typeof onChatBubbleTouchEnd !== 'undefined' ? onChatBubbleTouchEnd : undefined; });
  __v102Export("handleChatTypingInput", function () { return typeof handleChatTypingInput !== 'undefined' ? handleChatTypingInput : undefined; });
  __v102Export("openNotificationsCenter", function () { return typeof openNotificationsCenter !== 'undefined' ? openNotificationsCenter : undefined; });
  __v102Export("closeNotificationsCenter", function () { return typeof closeNotificationsCenter !== 'undefined' ? closeNotificationsCenter : undefined; });
  __v102Export("setNotificationFilter", function () { return typeof setNotificationFilter !== 'undefined' ? setNotificationFilter : undefined; });
  __v102Export("markAllNotificationsRead", function () { return typeof markAllNotificationsRead !== 'undefined' ? markAllNotificationsRead : undefined; });
  __v102Export("clearAllNotifications", function () { return typeof clearAllNotifications !== 'undefined' ? clearAllNotifications : undefined; });
  __v102Export("openNotificationTarget", function () { return typeof openNotificationTarget !== 'undefined' ? openNotificationTarget : undefined; });
  __v102Export("openWatchPartyPicker", function () { return typeof openWatchPartyPicker !== 'undefined' ? openWatchPartyPicker : undefined; });
  __v102Export("closeWatchPartyPicker", function () { return typeof closeWatchPartyPicker !== 'undefined' ? closeWatchPartyPicker : undefined; });
  __v102Export("selectWatchPartyAnime", function () { return typeof selectWatchPartyAnime !== 'undefined' ? selectWatchPartyAnime : undefined; });
  __v102Export("launchGroupWatchParty", function () { return typeof launchGroupWatchParty !== 'undefined' ? launchGroupWatchParty : undefined; });
  __v102Export("endGroupWatchParty", function () { return typeof endGroupWatchParty !== 'undefined' ? endGroupWatchParty : undefined; });
  __v102Export("toggleWatchPartyCollapse", function () { return typeof toggleWatchPartyCollapse !== 'undefined' ? toggleWatchPartyCollapse : undefined; });
  __v102Export("manualResyncWatchParty", function () { return typeof manualResyncWatchParty !== 'undefined' ? manualResyncWatchParty : undefined; });
  __v102Export("retryMountWatchParty", function () { return typeof retryMountWatchParty !== 'undefined' ? retryMountWatchParty : undefined; });
  __v102Export("sendWatchPartyReaction", function () { return typeof sendWatchPartyReaction !== 'undefined' ? sendWatchPartyReaction : undefined; });
  __v102Export("toggleWatchPartyHostOnly", function () { return typeof toggleWatchPartyHostOnly !== 'undefined' ? toggleWatchPartyHostOnly : undefined; });
  __v102Export("watchPartyNextEpisode", function () { return typeof watchPartyNextEpisode !== 'undefined' ? watchPartyNextEpisode : undefined; });
  __v102Export("watchPartyCycleServer", function () { return typeof watchPartyCycleServer !== 'undefined' ? watchPartyCycleServer : undefined; });
  __v102Export("wpStartIframeCountdown", function () { return typeof wpStartIframeCountdown !== 'undefined' ? wpStartIframeCountdown : undefined; });
  __v102Export("wpToggleIframeClock", function () { return typeof wpToggleIframeClock !== 'undefined' ? wpToggleIframeClock : undefined; });
  __v102Export("wpNudgeIframeClock", function () { return typeof wpNudgeIframeClock !== 'undefined' ? wpNudgeIframeClock : undefined; });
  __v102Export("wpResetIframeClock", function () { return typeof wpResetIframeClock !== 'undefined' ? wpResetIframeClock : undefined; });
  __v102Export("toggleChapterOffline", function () { return typeof toggleChapterOffline !== 'undefined' ? toggleChapterOffline : undefined; });
  __v102Export("saveAllChaptersOffline", function () { return typeof saveAllChaptersOffline !== 'undefined' ? saveAllChaptersOffline : undefined; });
  __v102Export("removeOfflineChapter", function () { return typeof removeOfflineChapter !== 'undefined' ? removeOfflineChapter : undefined; });
  __v102Export("clearAllOfflineChapters", function () { return typeof clearAllOfflineChapters !== 'undefined' ? clearAllOfflineChapters : undefined; });
  __v102Export("openDailyGuessModal", function () { return typeof openDailyGuessModal !== 'undefined' ? openDailyGuessModal : undefined; });
  __v102Export("closeDailyGuessModal", function () { return typeof closeDailyGuessModal !== 'undefined' ? closeDailyGuessModal : undefined; });
  __v102Export("startPracticeGuessRound", function () { return typeof startPracticeGuessRound !== 'undefined' ? startPracticeGuessRound : undefined; });
  __v102Export("onDailyGuessSearch", function () { return typeof onDailyGuessSearch !== 'undefined' ? onDailyGuessSearch : undefined; });
  __v102Export("submitDailyGuess", function () { return typeof submitDailyGuess !== 'undefined' ? submitDailyGuess : undefined; });
  __v102Export("shareDailyGuessResult", function () { return typeof shareDailyGuessResult !== 'undefined' ? shareDailyGuessResult : undefined; });
  __v102Export("openReadAlongPicker", function () { return typeof openReadAlongPicker !== 'undefined' ? openReadAlongPicker : undefined; });
  __v102Export("closeReadAlongPicker", function () { return typeof closeReadAlongPicker !== 'undefined' ? closeReadAlongPicker : undefined; });
  __v102Export("selectReadAlongManga", function () { return typeof selectReadAlongManga !== 'undefined' ? selectReadAlongManga : undefined; });
  __v102Export("launchGroupReadAlong", function () { return typeof launchGroupReadAlong !== 'undefined' ? launchGroupReadAlong : undefined; });
  __v102Export("endGroupReadAlong", function () { return typeof endGroupReadAlong !== 'undefined' ? endGroupReadAlong : undefined; });
  __v102Export("toggleReadAlongCollapse", function () { return typeof toggleReadAlongCollapse !== 'undefined' ? toggleReadAlongCollapse : undefined; });
  __v102Export("toggleReadAlongTall", function () { return typeof toggleReadAlongTall !== 'undefined' ? toggleReadAlongTall : undefined; });
  __v102Export("toggleReadAlongHostOnly", function () { return typeof toggleReadAlongHostOnly !== 'undefined' ? toggleReadAlongHostOnly : undefined; });
  __v102Export("stepReadAlongPage", function () { return typeof stepReadAlongPage !== 'undefined' ? stepReadAlongPage : undefined; });
  __v102Export("sendReadAlongReaction", function () { return typeof sendReadAlongReaction !== 'undefined' ? sendReadAlongReaction : undefined; });
  __v102Export("openGroupPollModal", function () { return typeof openGroupPollModal !== 'undefined' ? openGroupPollModal : undefined; });
  __v102Export("closeGroupPollModal", function () { return typeof closeGroupPollModal !== 'undefined' ? closeGroupPollModal : undefined; });
  __v102Export("togglePollCandidate", function () { return typeof togglePollCandidate !== 'undefined' ? togglePollCandidate : undefined; });
  __v102Export("launchGroupPoll", function () { return typeof launchGroupPoll !== 'undefined' ? launchGroupPoll : undefined; });
  __v102Export("voteGroupPoll", function () { return typeof voteGroupPoll !== 'undefined' ? voteGroupPoll : undefined; });
  __v102Export("closeGroupPoll", function () { return typeof closeGroupPoll !== 'undefined' ? closeGroupPoll : undefined; });
  __v102Export("toggleGroupPollCollapse", function () { return typeof toggleGroupPollCollapse !== 'undefined' ? toggleGroupPollCollapse : undefined; });
  __v102Export("launchWinningPollAnime", function () { return typeof launchWinningPollAnime !== 'undefined' ? launchWinningPollAnime : undefined; });
  __v102Export("setSleepTimer", function () { return typeof setSleepTimer !== 'undefined' ? setSleepTimer : undefined; });
  __v102Export("cycleQuickSleepTimer", function () { return typeof cycleQuickSleepTimer !== 'undefined' ? cycleQuickSleepTimer : undefined; });
  __v102Export("openScheduleModal", function () { return typeof openScheduleModal !== 'undefined' ? openScheduleModal : undefined; });
  __v102Export("closeScheduleModal", function () { return typeof closeScheduleModal !== 'undefined' ? closeScheduleModal : undefined; });
  __v102Export("setScheduleDayTab", function () { return typeof setScheduleDayTab !== 'undefined' ? setScheduleDayTab : undefined; });
  __v102Export("toggleAiringReminder", function () { return typeof toggleAiringReminder !== 'undefined' ? toggleAiringReminder : undefined; });
  __v102Export("ownerAddScheduleItem", function () { return typeof ownerAddScheduleItem !== 'undefined' ? ownerAddScheduleItem : undefined; });
  __v102Export("ownerRemoveScheduleItem", function () { return typeof ownerRemoveScheduleItem !== 'undefined' ? ownerRemoveScheduleItem : undefined; });
  __v102Export("openLeaderboardModal", function () { return typeof openLeaderboardModal !== 'undefined' ? openLeaderboardModal : undefined; });
  __v102Export("closeLeaderboardModal", function () { return typeof closeLeaderboardModal !== 'undefined' ? closeLeaderboardModal : undefined; });
  __v102Export("setLeaderboardTab", function () { return typeof setLeaderboardTab !== 'undefined' ? setLeaderboardTab : undefined; });
  __v102Export("openGroupTasteModal", function () { return typeof openGroupTasteModal !== 'undefined' ? openGroupTasteModal : undefined; });
  __v102Export("closeGroupTasteModal", function () { return typeof closeGroupTasteModal !== 'undefined' ? closeGroupTasteModal : undefined; });
  __v102Export("testOwnerProxyUrl", function () { return typeof testOwnerProxyUrl !== 'undefined' ? testOwnerProxyUrl : undefined; });
  __v102Export("copyGroupInviteCode", function () { return typeof copyGroupInviteCode !== 'undefined' ? copyGroupInviteCode : undefined; });
  __v102Export("handleForgotPassword", function () { return typeof handleForgotPassword !== 'undefined' ? handleForgotPassword : undefined; });
  __v102Export("sendAccountVerificationEmail", function () { return typeof sendAccountVerificationEmail !== 'undefined' ? sendAccountVerificationEmail : undefined; });
  __v102Export("refreshEmailVerificationStatus", function () { return typeof refreshEmailVerificationStatus !== 'undefined' ? refreshEmailVerificationStatus : undefined; });
  __v102Export("requestDeleteComment", function () { return typeof requestDeleteComment !== 'undefined' ? requestDeleteComment : undefined; });
  __v102Export("cancelDeleteComment", function () { return typeof cancelDeleteComment !== 'undefined' ? cancelDeleteComment : undefined; });
  __v102Export("scrollToCommentNode", function () { return typeof scrollToCommentNode !== 'undefined' ? scrollToCommentNode : undefined; });
  __v102Export("resyncOwnerChapter", function () { return typeof resyncOwnerChapter !== 'undefined' ? resyncOwnerChapter : undefined; });
  __v102Export("openDeleteAccountModal", function () { return typeof openDeleteAccountModal !== 'undefined' ? openDeleteAccountModal : undefined; });
  __v102Export("closeDeleteAccountModal", function () { return typeof closeDeleteAccountModal !== 'undefined' ? closeDeleteAccountModal : undefined; });
  __v102Export("onDeleteAccountInput", function () { return typeof onDeleteAccountInput !== 'undefined' ? onDeleteAccountInput : undefined; });
  __v102Export("confirmDeleteAccount", function () { return typeof confirmDeleteAccount !== 'undefined' ? confirmDeleteAccount : undefined; });
  __v102Export("openWelcomeAuthModal", function () { return typeof openWelcomeAuthModal !== 'undefined' ? openWelcomeAuthModal : undefined; });
  __v102Export("closeWelcomeAuthModal", function () { return typeof closeWelcomeAuthModal !== 'undefined' ? closeWelcomeAuthModal : undefined; });
  __v102Export("toggleModalEmailForm", function () { return typeof toggleModalEmailForm !== 'undefined' ? toggleModalEmailForm : undefined; });
  __v102Export("toggleProfileEmailForm", function () { return typeof toggleProfileEmailForm !== 'undefined' ? toggleProfileEmailForm : undefined; });
  __v102Export("loadMoreBrowseResults", function () { return typeof loadMoreBrowseResults !== 'undefined' ? loadMoreBrowseResults : undefined; });
  __v102Export("setBulkImpOption", function () { return typeof setBulkImpOption !== 'undefined' ? setBulkImpOption : undefined; });
  __v102Export("runOwnerBulkImport", function () { return typeof runOwnerBulkImport !== 'undefined' ? runOwnerBulkImport : undefined; });
  __v102Export("cancelBulkImport", function () { return typeof cancelBulkImport !== 'undefined' ? cancelBulkImport : undefined; });
  __v102Export("toggleBulkPreviewItem", function () { return typeof toggleBulkPreviewItem !== 'undefined' ? toggleBulkPreviewItem : undefined; });
  __v102Export("clearBulkPreviewQueue", function () { return typeof clearBulkPreviewQueue !== 'undefined' ? clearBulkPreviewQueue : undefined; });
  __v102Export("commitBulkImportQueue", function () { return typeof commitBulkImportQueue !== 'undefined' ? commitBulkImportQueue : undefined; });
  __v102Export("undoLastBulkImportBatch", function () { return typeof undoLastBulkImportBatch !== 'undefined' ? undoLastBulkImportBatch : undefined; });
  __v102Export("ownerToggleArchPreferArabic", function () { return typeof ownerToggleArchPreferArabic !== 'undefined' ? ownerToggleArchPreferArabic : undefined; });
  __v102Export("ownerAutoSearchArchiveForAnime", function () { return typeof ownerAutoSearchArchiveForAnime !== 'undefined' ? ownerAutoSearchArchiveForAnime : undefined; });
  __v102Export("cancelOwnerArchiveSearch", function () { return typeof cancelOwnerArchiveSearch !== 'undefined' ? cancelOwnerArchiveSearch : undefined; });
  __v102Export("ownerToggleArchivePreview", function () { return typeof ownerToggleArchivePreview !== 'undefined' ? ownerToggleArchivePreview : undefined; });
  __v102Export("ownerSeekArchivePreview", function () { return typeof ownerSeekArchivePreview !== 'undefined' ? ownerSeekArchivePreview : undefined; });
  __v102Export("ownerImportArchiveSearchResult", function () { return typeof ownerImportArchiveSearchResult !== 'undefined' ? ownerImportArchiveSearchResult : undefined; });
  __v102Export("ownerOnAnimeSearchInput", function () { return typeof ownerOnAnimeSearchInput !== 'undefined' ? ownerOnAnimeSearchInput : undefined; });
  __v102Export("ownerClearAnimeSearch", function () { return typeof ownerClearAnimeSearch !== 'undefined' ? ownerClearAnimeSearch : undefined; });
  __v102Export("ownerCloseAnimeSuggestions", function () { return typeof ownerCloseAnimeSuggestions !== 'undefined' ? ownerCloseAnimeSuggestions : undefined; });
  __v102Export("ownerCopySafariBookmarklet", function () { return typeof ownerCopySafariBookmarklet !== 'undefined' ? ownerCopySafariBookmarklet : undefined; });
  __v102Export("ownerToggleBookmarkletGuide", function () { return typeof ownerToggleBookmarkletGuide !== 'undefined' ? ownerToggleBookmarkletGuide : undefined; });
  __v102Export("ownerPasteClipboardIntoBulk", function () { return typeof ownerPasteClipboardIntoBulk !== 'undefined' ? ownerPasteClipboardIntoBulk : undefined; });
  __v102Export("ownerClearBatchPasteInput", function () { return typeof ownerClearBatchPasteInput !== 'undefined' ? ownerClearBatchPasteInput : undefined; });
  __v102Export("ownerSetShelvesTargetFilter", function () { return typeof ownerSetShelvesTargetFilter !== 'undefined' ? ownerSetShelvesTargetFilter : undefined; });
  __v102Export("ownerToggleBatchItemPreview", function () { return typeof ownerToggleBatchItemPreview !== 'undefined' ? ownerToggleBatchItemPreview : undefined; });
  __v102Export("ownerQuickTrustHost", function () { return typeof ownerQuickTrustHost !== 'undefined' ? ownerQuickTrustHost : undefined; });
  __v102Export("ownerAddCustomTrustedHostFromInput", function () { return typeof ownerAddCustomTrustedHostFromInput !== 'undefined' ? ownerAddCustomTrustedHostFromInput : undefined; });
  __v102Export("ownerRemoveTrustedHost", function () { return typeof ownerRemoveTrustedHost !== 'undefined' ? ownerRemoveTrustedHost : undefined; });
  __v102Export("ownerBridgeCommitAndSync", function () { return typeof ownerBridgeCommitAndSync !== 'undefined' ? ownerBridgeCommitAndSync : undefined; });
  __v102Export("ownerBridgeCreateAnimeFromAniList", function () { return typeof ownerBridgeCreateAnimeFromAniList !== 'undefined' ? ownerBridgeCreateAnimeFromAniList : undefined; });
  __v102Export("ownerBridgeSelectAnime", function () { return typeof ownerBridgeSelectAnime !== 'undefined' ? ownerBridgeSelectAnime : undefined; });
  __v102Export("ownerBridgeDismiss", function () { return typeof ownerBridgeDismiss !== 'undefined' ? ownerBridgeDismiss : undefined; });
  __v102Export("ownerBridgePasteClipboard", function () { return typeof ownerBridgePasteClipboard !== 'undefined' ? ownerBridgePasteClipboard : undefined; });
  __v102Export("ownerExploreArchiveUploader", function () { return typeof ownerExploreArchiveUploader !== 'undefined' ? ownerExploreArchiveUploader : undefined; });
  __v102Export("ownerImportFromUploaderItem", function () { return typeof ownerImportFromUploaderItem !== 'undefined' ? ownerImportFromUploaderItem : undefined; });
  __v102Export("ownerBridgeRemoveServer", function () { return typeof ownerBridgeRemoveServer !== 'undefined' ? ownerBridgeRemoveServer : undefined; });
  __v102Export("ownerMigrateEpisodesToSeparateDocs", function () { return typeof ownerMigrateEpisodesToSeparateDocs !== 'undefined' ? ownerMigrateEpisodesToSeparateDocs : undefined; });
  __v102Export("ownerRenumberBatchFromStart", function () { return typeof ownerRenumberBatchFromStart !== 'undefined' ? ownerRenumberBatchFromStart : undefined; });
})();
/* === SAYRØ v102 SAFE WINDOW EXPORTS END === */

    initFirebase();
  

/* ============================================================================
   SAYRØ v100 ENGINE (Live Config • Bans • Owner Hub • Cropper & Lightbox
                      Group Arcade • Daily Guess Pro • 8-Tier Ranks & Quests)
   ============================================================================ */
(function () {
  'use strict';

  const V100_IS_AR = () => !window.state || state.lang !== 'en';
  const V100_ESC = (s) => (typeof escapeHTML === 'function' ? escapeHTML(s) : String(s || '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])));

  // -------------------------------------------------------------------------
  // 1. 8-TIER XP RANKS + GLOWING FRAMES + DAILY QUESTS + EXPANDED BADGES
  // -------------------------------------------------------------------------
  const V100_RANKS = [
    { tier: 1, minXp: 0,    icon: '🌱', ar: 'مبتدئ سايرو',   en: 'SAYRØ Novice',     frame: 'sayro-rank-frame-1' },
    { tier: 2, minXp: 150,  icon: '⚡', ar: 'مستكشف',        en: 'Explorer',         frame: 'sayro-rank-frame-2' },
    { tier: 3, minXp: 400,  icon: '🛡️', ar: 'حارس الأرشيف',  en: 'Archive Guardian', frame: 'sayro-rank-frame-3' },
    { tier: 4, minXp: 800,  icon: '🔮', ar: 'سيد الفصول',    en: 'Chapter Master',   frame: 'sayro-rank-frame-4' },
    { tier: 5, minXp: 1400, icon: '🔥', ar: 'قائد الساحة',   en: 'Arena Commander',  frame: 'sayro-rank-frame-5' },
    { tier: 6, minXp: 2200, icon: '⚔️', ar: 'إمبراطور الأنمي', en: 'Anime Emperor',   frame: 'sayro-rank-frame-6' },
    { tier: 7, minXp: 3500, icon: '🌌', ar: 'أسطورة كونية',  en: 'Cosmic Legend',    frame: 'sayro-rank-frame-7' },
    { tier: 8, minXp: 5000, icon: '👑', ar: 'خالد سايرو',    en: 'SAYRØ Immortal',   frame: 'sayro-rank-frame-8' }
  ];

  window.getV100RankByXp = function (xp) {
    const val = Math.max(0, Number(xp || 0));
    let cur = V100_RANKS[0];
    let next = V100_RANKS[1];
    for (let i = 0; i < V100_RANKS.length; i++) {
      if (val >= V100_RANKS[i].minXp) {
        cur = V100_RANKS[i];
        next = V100_RANKS[i + 1] || null;
      }
    }
    return { cur, next };
  };

  window.getV100RankFrameClass = function (xp) {
    return window.getV100RankByXp(xp).cur.frame;
  };

  // Expand BADGE_CATALOG with v100 rarity tiers
  if (typeof BADGE_CATALOG !== 'undefined' && Array.isArray(BADGE_CATALOG)) {
    const extraBadges = [
      { id: 'arcade_champ', rarity: 'legendary', icon: '🏆', tone: 'from-amber-500/30 to-rose-500/20 border-amber-400/50 text-amber-200', ar: 'بطل الساحة', en: 'Arcade Champion', descAr: 'فز في جولة ألعاب المجموعة أونلاين', descEn: 'Win an online Group Arcade match' },
      { id: 'endless_pro', rarity: 'rare', icon: '♾️', tone: 'from-violet-500/30 to-sky-500/20 border-violet-400/45 text-violet-200', ar: 'سلسلة لا تتوقف', en: 'Endless Pro', descAr: 'حقق سلسلة 5+ في وضع خمّن اللانهائي', descEn: 'Reach a 5+ streak in Endless Guess' },
      { id: 'streak_7', rarity: 'rare', icon: '📅', tone: 'from-emerald-500/25 to-cyan-500/15 border-emerald-400/45 text-emerald-200', ar: 'وفيّ سايرو', en: '7-Day Loyalist', descAr: 'سجّل حضورك 7 أيام متتالية', descEn: 'Maintain a 7-day login streak' },
      { id: 'v100_pioneer', rarity: 'legendary', icon: '🚀', tone: 'from-rose-500/30 to-amber-500/20 border-rose-400/50 text-rose-200', ar: 'رائد v100', en: 'v100 Pioneer', descAr: 'من أوائل أعضاء عصر سايرو v100', descEn: 'Early member of the SAYRØ v100 era' }
    ];
    extraBadges.forEach(b => {
      if (!BADGE_CATALOG.some(x => x.id === b.id)) BADGE_CATALOG.push(b);
    });
  }

  // Daily Quests & Login Streak
  window.v100ClaimDailyLogin = function () {
    if (!window.state) return;
    const today = typeof getTodayKey === 'function' ? getTodayKey() : new Date().toISOString().slice(0, 10);
    if (!state.v100Quests) state.v100Quests = { loginStreak: 0, lastLogin: '', claimed: {} };
    if (state.v100Quests.lastLogin === today) return;
    const yest = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    state.v100Quests.loginStreak = (state.v100Quests.lastLogin === yest) ? (state.v100Quests.loginStreak + 1) : 1;
    state.v100Quests.lastLogin = today;
    state.v100BonusXp = Number(state.v100BonusXp || 0) + 15;
    if (typeof saveState === 'function') saveState();
    if (typeof showToast === 'function') {
      showToast(V100_IS_AR()
        ? '📅 حضور يومي! +15 XP (سلسلتك: ' + state.v100Quests.loginStreak + ' يوم)'
        : '📅 Daily Check-in! +15 XP (Streak: ' + state.v100Quests.loginStreak + 'd)');
    }
  };

  window.v100AddBonusXp = function (amount, reasonAr, reasonEn) {
    if (!window.state || !amount) return;
    state.v100BonusXp = Number(state.v100BonusXp || 0) + Number(amount);
    if (typeof saveState === 'function') saveState();
    if (typeof syncUserCloudProfile === 'function') syncUserCloudProfile();
    if (typeof showToast === 'function' && (reasonAr || reasonEn)) {
      showToast((V100_IS_AR() ? reasonAr : reasonEn) + ' (+' + amount + ' XP)');
    }
  };

  // -------------------------------------------------------------------------
  // 2. LIVE CONFIG UI (GLOBAL BANNER, MAINTENANCE MODE, FEATURE TOGGLES)
  // -------------------------------------------------------------------------
  window.sayroV100ApplyLiveConfig = function () {
    if (!window.state) return;
    const isAr = V100_IS_AR();
    const isOwnerNow = (typeof isCloudOwner === 'function' && isCloudOwner()) || Boolean(window.ownerUnlocked);

    // A) Global Announcement Banner
    let bannerEl = document.getElementById('v100-global-banner');
    const gb = state.globalBanner;
    const dismissedKey = gb && gb.textAr ? ('v100_gb_hide_' + (gb.updatedAt || gb.textAr.slice(0, 12))) : '';
    const isDismissed = dismissedKey && sessionStorage.getItem(dismissedKey) === '1';

    if (gb && gb.active && (gb.textAr || gb.textEn) && !isDismissed) {
      if (!bannerEl) {
        bannerEl = document.createElement('div');
        bannerEl.id = 'v100-global-banner';
        document.body.insertBefore(bannerEl, document.body.firstChild);
      }
      const toneMap = {
        crimson: 'bg-gradient-to-r from-rose-600/90 via-rose-500/85 to-pink-600/90 text-white',
        amber: 'bg-gradient-to-r from-amber-500/95 to-orange-500/95 text-zinc-950',
        emerald: 'bg-gradient-to-r from-emerald-500/95 to-teal-500/95 text-zinc-950',
        violet: 'bg-gradient-to-r from-violet-600/95 to-indigo-600/95 text-white'
      };
      const cls = toneMap[gb.tone || 'crimson'] || toneMap.crimson;
      const txt = isAr ? (gb.textAr || gb.textEn) : (gb.textEn || gb.textAr);
      const linkHtml = gb.linkUrl ? '<a href="' + V100_ESC(gb.linkUrl) + '" target="_blank" rel="noopener" class="underline font-black ms-2">' + (isAr ? 'فتح ↗' : 'Open ↗') + '</a>' : '';
      bannerEl.className = cls + ' px-3 py-2 text-xs font-extrabold flex items-center justify-between gap-2';
      bannerEl.innerHTML = '<div class="flex-1 text-center truncate">📢 ' + V100_ESC(txt) + linkHtml + '</div>' +
        '<button type="button" onclick="sessionStorage.setItem(\'' + V100_ESC(dismissedKey) + '\',\'1\');this.parentElement.remove();" class="px-2 py-0.5 rounded-lg bg-black/20 hover:bg-black/35 text-xs font-black shrink-0">✕</button>';
    } else if (bannerEl) {
      bannerEl.remove();
    }

    // B) Maintenance Mode Overlay (blocks non-owners only)
    let maintEl = document.getElementById('v100-maintenance-overlay');
    const mm = state.maintenanceMode;
    if (mm && mm.active && !isOwnerNow) {
      if (!maintEl) {
        maintEl = document.createElement('div');
        maintEl.id = 'v100-maintenance-overlay';
        document.body.appendChild(maintEl);
      }
      const msg = isAr ? (mm.msgAr || 'نقوم حالياً بتحديث وتحسين سيرفرات سايرو — نعود خلال دقائق!') : (mm.msgEn || 'SAYRØ is undergoing quick maintenance — back in a few minutes!');
      maintEl.innerHTML = '<div class="max-w-md w-full p-6 rounded-3xl bg-[#12141c] border border-rose-500/35 text-center space-y-4 shadow-2xl">' +
        '<div class="w-16 h-16 mx-auto rounded-2xl bg-rose-500/15 border border-rose-500/40 flex items-center justify-center text-3xl">🛠️</div>' +
        '<h2 class="text-lg font-black text-white">' + (isAr ? 'سايرو في وضع الصيانة السريعة' : 'SAYRØ Maintenance Mode') + '</h2>' +
        '<p class="text-xs sm:text-sm text-zinc-300 leading-relaxed">' + V100_ESC(msg) + '</p>' +
        '<button type="button" onclick="location.reload()" class="px-5 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-black">🔄 ' + (isAr ? 'إعادة المحاولة' : 'Retry') + '</button>' +
      '</div>';
    } else if (maintEl) {
      maintEl.remove();
    }
  };

  // -------------------------------------------------------------------------
  // 3. SERVER-BACKED BAN SYSTEM (bannedUsers/{uid})
  // -------------------------------------------------------------------------
  window.v100MyBan = null;

  window.v100CheckMyBanStatus = async function () {
    if (!window.fb || !fb.ready || !fb.db || !fb.fsMod || !fb.user || fb.user.isAnonymous) {
      window.v100MyBan = null;
      return null;
    }
    try {
      const snap = await fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'bannedUsers', fb.user.uid));
      if (!snap.exists()) { window.v100MyBan = null; return null; }
      const d = snap.data() || {};
      if (d.permanent || (Number(d.expiresAt || 0) > Date.now())) {
        window.v100MyBan = d;
        return d;
      }
      window.v100MyBan = null;
      return null;
    } catch {
      return null;
    }
  };

  window.v100AssertNotBanned = function () {
    const b = window.v100MyBan;
    if (!b) return true;
    if (!b.permanent && Number(b.expiresAt || 0) <= Date.now()) {
      window.v100MyBan = null;
      return true;
    }
    const isAr = V100_IS_AR();
    const until = b.permanent
      ? (isAr ? 'حظر دائم' : 'Permanent ban')
      : (isAr ? 'حتى ' : 'Until ') + new Date(b.expiresAt).toLocaleDateString(isAr ? 'ar-SA' : 'en-US');
    if (typeof showToast === 'function') {
      showToast((isAr ? '🚫 حسابك موقوف مؤقتاً: ' : '🚫 Account suspended: ') + (b.reason || '') + ' (' + until + ')', 'danger', 7000);
    }
    return false;
  };

  // Wrap interactive write functions to enforce ban + feature toggles
  ['postScopedComment', 'submitCommentReply', 'sendSocialMessage', 'createSocialGroup'].forEach((fnName) => {
    const orig = window[fnName];
    if (typeof orig === 'function' && !orig.__v100Wrapped) {
      const wrapped = function () {
        if (!window.v100AssertNotBanned()) return;
        const ft = (window.state && state.featureToggles) || {};
        if ((fnName === 'postScopedComment' || fnName === 'submitCommentReply') && ft.comments === false) {
          showToast(V100_IS_AR() ? 'التعليقات متوقفة مؤقتاً من الإدارة' : 'Comments are temporarily disabled', 'danger');
          return;
        }
        if (fnName === 'sendSocialMessage' && ft.chat === false) {
          showToast(V100_IS_AR() ? 'الشات متوقف مؤقتاً من الإدارة' : 'Chat is temporarily disabled', 'danger');
          return;
        }
        if (fnName === 'createSocialGroup' && ft.groups === false) {
          showToast(V100_IS_AR() ? 'المجموعات متوقفة مؤقتاً من الإدارة' : 'Groups are temporarily disabled', 'danger');
          return;
        }
        return orig.apply(this, arguments);
      };
      wrapped.__v100Wrapped = true;
      window[fnName] = wrapped;
    }
  });

  window.openOwnerBanModal = function (uid, displayName) {
    if (!uid) return;
    if (typeof requireOwnerAccess === 'function' && !requireOwnerAccess()) return;
    const isAr = V100_IS_AR();
    let modal = document.getElementById('v100-ban-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'v100-ban-modal';
      modal.className = 'fixed inset-0 z-[99985] bg-black/80 backdrop-blur-md flex items-center justify-center p-4';
      document.body.appendChild(modal);
    }
    modal.classList.remove('hidden');
    modal.innerHTML = '<div class="max-w-md w-full rounded-3xl bg-[#12141c] border border-rose-500/35 p-5 space-y-4 shadow-2xl">' +
      '<div class="flex items-center justify-between"><h3 class="text-sm font-black text-white">🚫 ' + (isAr ? 'حظر عضو: ' : 'Ban User: ') + V100_ESC(displayName || uid) + '</h3>' +
      '<button type="button" onclick="document.getElementById(\'v100-ban-modal\').classList.add(\'hidden\')" class="text-zinc-400 hover:text-white px-2">✕</button></div>' +
      '<div class="space-y-2 text-xs">' +
        '<label class="block text-zinc-400 font-bold">' + (isAr ? 'مدة الحظر:' : 'Duration:') + '</label>' +
        '<select id="v100-ban-dur" class="w-full bg-[#0a0b0f] border border-white/15 rounded-xl p-2.5 text-white font-bold">' +
          '<option value="1d">' + (isAr ? '24 ساعة (يوم واحد)' : '24 Hours (1 Day)') + '</option>' +
          '<option value="7d">' + (isAr ? '7 أيام (أسبوع)' : '7 Days') + '</option>' +
          '<option value="30d">' + (isAr ? '30 يوماً (شهر)' : '30 Days') + '</option>' +
          '<option value="perm">' + (isAr ? 'حظر دائم' : 'Permanent Ban') + '</option>' +
        '</select>' +
        '<label class="block text-zinc-400 font-bold pt-1">' + (isAr ? 'سبب الحظر:' : 'Reason:') + '</label>' +
        '<input id="v100-ban-reason" type="text" maxlength="160" placeholder="' + (isAr ? 'مثال: مخالفة قوانين المجتمع أو إساءة في التعليقات' : 'e.g. Community guideline violation') + '" class="w-full bg-[#0a0b0f] border border-white/15 rounded-xl p-2.5 text-white" />' +
      '</div>' +
      '<div class="grid grid-cols-2 gap-2">' +
        '<button type="button" data-uid="' + V100_ESC(uid) + '" onclick="ownerUnbanUser(this.dataset.uid);document.getElementById(\'v100-ban-modal\').classList.add(\'hidden\')" class="py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 text-xs font-black">🔓 ' + (isAr ? 'فك الحظر' : 'Unban') + '</button>' +
        '<button type="button" data-uid="' + V100_ESC(uid) + '" data-name="' + V100_ESC(displayName || '') + '" onclick="ownerBanUser(this.dataset.uid, document.getElementById(\'v100-ban-dur\').value, document.getElementById(\'v100-ban-reason\').value, this.dataset.name)" class="py-2.5 rounded-xl bg-rose-600 text-white text-xs font-black">🚫 ' + (isAr ? 'تأكيد الحظر' : 'Confirm Ban') + '</button>' +
      '</div>' +
    '</div>';
  };

  window.ownerBanUser = async function (uid, durationKey, reason, displayName) {
    if (!uid || !window.fb || !fb.ready || !fb.db || !fb.fsMod) return;
    const durMap = { '1d': 86400000, '7d': 7 * 86400000, '30d': 30 * 86400000 };
    const permanent = durationKey === 'perm';
    const expiresAt = permanent ? 0 : (Date.now() + (durMap[durationKey] || 86400000));
    try {
      await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'bannedUsers', String(uid)), {
        uid: String(uid),
        name: String(displayName || '').slice(0, 80),
        reason: String(reason || (V100_IS_AR() ? 'مخالفة قوانين سايرو' : 'Rule violation')).slice(0, 160),
        permanent,
        expiresAt,
        bannedAt: Date.now(),
        bannedBy: fb.user ? fb.user.uid : ''
      });
      document.getElementById('v100-ban-modal')?.classList.add('hidden');
      showToast(V100_IS_AR() ? '🚫 تم حظر العضو بنجاح في Firestore' : '🚫 User banned on server');
      if (window.v100OwnerHubOpen) renderV100OwnerHub();
    } catch (err) {
      showToast(V100_IS_AR() ? 'تعذر الحظر — تأكد من نشر firestore.rules v100' : 'Ban failed — publish v100 rules', 'danger');
    }
  };

  window.ownerUnbanUser = async function (uid) {
    if (!uid || !window.fb || !fb.ready || !fb.db || !fb.fsMod) return;
    try {
      await fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, 'bannedUsers', String(uid)));
      showToast(V100_IS_AR() ? '🔓 تم فك الحظر عن العضو بنجاح' : '🔓 User unbanned');
      if (window.v100OwnerHubOpen) renderV100OwnerHub();
    } catch {}
  };

  // -------------------------------------------------------------------------
  // 4. COMMENT REPORTING (🚩) & CHAT MESSAGE DELETE (🗑️)
  // -------------------------------------------------------------------------
  window.openCommentReportModal = function (scope, targetId, cid, replyId) {
    if (typeof requireVerifiedAccount === 'function' && !requireVerifiedAccount('سجّل الدخول بحساب موثّق للإبلاغ عن التعليقات.', 'Sign in with a verified account to report comments.')) return;
    if (!window.v100AssertNotBanned()) return;
    const isAr = V100_IS_AR();
    const bucket = typeof getCommentBucket === 'function' ? getCommentBucket(scope, targetId) : [];
    const c = bucket.find(x => x && x.id === cid);
    const item = replyId ? ((c && c.replies || []).find(r => r && r.id === replyId)) : c;
    if (!item) return;

    let modal = document.getElementById('v100-cmt-report-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'v100-cmt-report-modal';
      modal.className = 'fixed inset-0 z-[99985] bg-black/80 backdrop-blur-md flex items-center justify-center p-4';
      document.body.appendChild(modal);
    }
    modal.classList.remove('hidden');
    window.__v100ReportCtx = { scope, targetId, cid, replyId: replyId || '', item };
    modal.innerHTML = '<div class="max-w-md w-full rounded-3xl bg-[#12141c] border border-white/15 p-5 space-y-3.5 shadow-2xl">' +
      '<div class="flex items-center justify-between"><h3 class="text-sm font-black text-white">🚩 ' + (isAr ? 'الإبلاغ عن تعليق مخالف' : 'Report Comment') + '</h3>' +
      '<button type="button" onclick="document.getElementById(\'v100-cmt-report-modal\').classList.add(\'hidden\')" class="text-zinc-400 hover:text-white px-2">✕</button></div>' +
      '<div class="p-3 rounded-2xl bg-[#0a0b0f] border border-white/10 text-xs text-zinc-300 space-y-1">' +
        '<div class="font-extrabold text-white">' + V100_ESC(item.author || 'User') + '</div>' +
        '<p class="line-clamp-3 text-zinc-400">' + V100_ESC(item.text || '') + '</p>' +
      '</div>' +
      '<select id="v100-crep-reason" class="w-full bg-[#0a0b0f] border border-white/15 rounded-xl p-2.5 text-xs font-bold text-white">' +
        '<option value="abuse">' + (isAr ? 'إساءة أو سب وقذف' : 'Harassment / Abuse') + '</option>' +
        '<option value="spoiler">' + (isAr ? 'حرق للأحداث بدون تحذير' : 'Unmarked Spoiler') + '</option>' +
        '<option value="spam">' + (isAr ? 'سبام أو إعلانات مزعجة' : 'Spam / Ads') + '</option>' +
        '<option value="inappropriate">' + (isAr ? 'محتوى غير لائق' : 'Inappropriate Content') + '</option>' +
      '</select>' +
      '<button type="button" onclick="submitV100CommentReport()" class="w-full py-3 rounded-xl bg-rose-600 text-white text-xs font-black">🚩 ' + (isAr ? 'إرسال البلاغ للإدارة' : 'Send Report') + '</button>' +
    '</div>';
  };

  window.submitV100CommentReport = async function () {
    const ctx = window.__v100ReportCtx;
    if (!ctx || !window.fb || !fb.ready || !fb.db || !fb.fsMod || !fb.user) return;
    const reason = document.getElementById('v100-crep-reason')?.value || 'abuse';
    const me = typeof getActiveUser === 'function' ? getActiveUser() : { uid: fb.user.uid, name: 'Member' };
    const now = Date.now();
    const repId = 'crep_' + now + '_' + Math.random().toString(36).slice(2, 6);
    try {
      await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'errorLogs', repId), {
        id: repId,
        type: 'Comment Report',
        reason,
        message: '[' + reason + '] ' + String(ctx.item.text || '').slice(0, 260),
        scope: ctx.scope,
        targetId: String(ctx.targetId),
        commentId: String(ctx.cid),
        replyId: String(ctx.replyId || ''),
        reportedUid: String(ctx.item.uid || ''),
        reportedName: String(ctx.item.author || 'User').slice(0, 60),
        reporterUid: fb.user.uid,
        reporterName: String(me.name || 'Member').slice(0, 60),
        ts: now
      });
      document.getElementById('v100-cmt-report-modal')?.classList.add('hidden');
      showToast(V100_IS_AR() ? '✅ تم إرسال بلاغ التعليق لإدارة سايرو' : '✅ Comment report sent to admins');
    } catch {
      showToast(V100_IS_AR() ? 'تعذر إرسال البلاغ — حاول مجدداً' : 'Failed to send report', 'danger');
    }
  };

  window.deleteV100ChatMessage = async function (roomType, roomId, msgId) {
    if (!roomId || !msgId || !window.fb || !fb.ready || !fb.db || !fb.fsMod) return;
    const colName = roomType === 'group' ? 'groups' : 'chats';
    try {
      await fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, colName, roomId, 'messages', msgId));
      const room = roomType === 'group' ? state.groups[roomId] : state.chats[roomId];
      if (room && Array.isArray(room.messages)) {
        room.messages = room.messages.filter(m => m && m.id !== msgId);
      }
      if (typeof renderSocialHubBody === 'function') renderSocialHubBody();
      showToast(V100_IS_AR() ? '🗑️ تم حذف الرسالة' : '🗑️ Message deleted');
    } catch {
      showToast(V100_IS_AR() ? 'لا تملك صلاحية حذف هذه الرسالة' : 'Cannot delete this message', 'danger');
    }
  };

  // -------------------------------------------------------------------------
  // 5. FULL-SCREEN LIGHTBOX & INTERACTIVE AVATAR/BANNER CANVAS CROPPER
  // -------------------------------------------------------------------------
  window.openV100Lightbox = function (imgUrl, caption) {
    if (!imgUrl) return;
    let lb = document.getElementById('v100-lightbox');
    if (!lb) {
      lb = document.createElement('div');
      lb.id = 'v100-lightbox';
      lb.className = 'v100-lightbox';
      lb.addEventListener('click', (e) => {
        if (e.target === lb) lb.remove();
      });
      document.body.appendChild(lb);
    }
    lb.innerHTML = '<button type="button" onclick="this.parentElement.remove()" class="absolute top-4 end-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white text-lg font-black">✕</button>' +
      '<img src="' + V100_ESC(imgUrl) + '" alt="" onclick="this.classList.toggle(\'zoomed\')" />' +
      (caption ? '<p class="mt-3 text-xs font-extrabold text-zinc-200">' + V100_ESC(caption) + '</p>' : '') +
      '<p class="mt-1 text-[10.5px] text-zinc-400">' + (V100_IS_AR() ? 'اضغط على الصورة للتكبير/التصغير' : 'Tap image to zoom') + '</p>';
  };

  window.openV100ImageCropper = function (file, mode, onCropped) {
    if (!file) return;
    const isAr = V100_IS_AR();
    const isBanner = mode === 'banner';
    const outW = isBanner ? 1200 : 512;
    const outH = isBanner ? 450 : 512;
    const viewW = isBanner ? 320 : 260;
    const viewH = isBanner ? 120 : 260;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        let wrap = document.getElementById('v100-cropper-wrap');
        if (wrap) wrap.remove();
        wrap = document.createElement('div');
        wrap.id = 'v100-cropper-wrap';
        wrap.className = 'v100-cropper';
        wrap.innerHTML = '<div class="max-w-md w-full rounded-3xl bg-[#12141c] border border-white/15 p-5 space-y-4 shadow-2xl text-center">' +
          '<h3 class="text-sm font-black text-white">✂️ ' + (isBanner ? (isAr ? 'ضبط وقص الخلفية' : 'Crop Banner') : (isAr ? 'ضبط وقص الصورة الشخصية' : 'Crop Avatar')) + '</h3>' +
          '<p class="text-[11px] text-zinc-400">' + (isAr ? 'اسحب الصورة بإصبعك وحرّك شريط التكبير للمعاينة قبل الحفظ' : 'Drag to position and use slider to zoom') + '</p>' +
          '<div class="flex justify-center"><canvas id="v100-crop-cv" width="' + viewW + '" height="' + viewH + '" class="v100-cropper-canvas"></canvas></div>' +
          '<div class="flex items-center gap-3 px-2"><span class="text-xs text-zinc-400">🔍</span><input id="v100-crop-zoom" type="range" min="1" max="3" step="0.02" value="1" class="flex-1 accent-rose-600" /></div>' +
          '<div class="grid grid-cols-2 gap-2.5">' +
            '<button type="button" id="v100-crop-cancel" class="py-2.5 rounded-xl bg-white/10 text-zinc-200 text-xs font-extrabold">' + (isAr ? 'إلغاء' : 'Cancel') + '</button>' +
            '<button type="button" id="v100-crop-save" class="py-2.5 rounded-xl bg-rose-600 text-white text-xs font-black">✓ ' + (isAr ? 'اعتماد وحفظ' : 'Apply & Save') + '</button>' +
          '</div>' +
        '</div>';
        document.body.appendChild(wrap);

        const cv = document.getElementById('v100-crop-cv');
        const ctx = cv.getContext('2d');
        const zoomInp = document.getElementById('v100-crop-zoom');
        const baseScale = Math.max(viewW / img.width, viewH / img.height);
        let zoom = 1, offX = 0, offY = 0, dragging = false, sx = 0, sy = 0;

        const draw = () => {
          ctx.clearRect(0, 0, viewW, viewH);
          const sc = baseScale * zoom;
          const dw = img.width * sc, dh = img.height * sc;
          const dx = (viewW - dw) / 2 + offX;
          const dy = (viewH - dh) / 2 + offY;
          ctx.drawImage(img, dx, dy, dw, dh);
          if (!isBanner) {
            ctx.save();
            ctx.strokeStyle = 'rgba(255,255,255,0.6)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(viewW / 2, viewH / 2, viewW / 2 - 4, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        };
        draw();

        zoomInp.addEventListener('input', () => { zoom = parseFloat(zoomInp.value) || 1; draw(); });
        const startDrag = (x, y) => { dragging = true; sx = x - offX; sy = y - offY; };
        const moveDrag = (x, y) => { if (!dragging) return; offX = x - sx; offY = y - sy; draw(); };
        cv.addEventListener('mousedown', (e) => startDrag(e.clientX, e.clientY));
        window.addEventListener('mousemove', (e) => moveDrag(e.clientX, e.clientY));
        window.addEventListener('mouseup', () => { dragging = false; });
        cv.addEventListener('touchstart', (e) => { if (e.touches[0]) startDrag(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
        cv.addEventListener('touchmove', (e) => { if (e.touches[0]) moveDrag(e.touches[0].clientX, e.touches[0].clientY); }, { passive: true });
        cv.addEventListener('touchend', () => { dragging = false; });

        document.getElementById('v100-crop-cancel').onclick = () => wrap.remove();
        document.getElementById('v100-crop-save').onclick = () => {
          const out = document.createElement('canvas');
          out.width = outW; out.height = outH;
          const octx = out.getContext('2d');
          const ratio = outW / viewW;
          const sc = baseScale * zoom * ratio;
          const dw = img.width * sc, dh = img.height * sc;
          const dx = (outW - dw) / 2 + offX * ratio;
          const dy = (outH - dh) / 2 + offY * ratio;
          octx.drawImage(img, dx, dy, dw, dh);
          out.toBlob((blob) => {
            wrap.remove();
            if (blob && typeof onCropped === 'function') {
              onCropped(new File([blob], (isBanner ? 'banner' : 'avatar') + '.jpg', { type: 'image/jpeg' }), out.toDataURL('image/jpeg', 0.88));
            }
          }, 'image/jpeg', 0.88);
        };
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  // Intercept avatar/banner file inputs so user ALWAYS previews & crops
  document.addEventListener('change', (e) => {
    const inp = e.target;
    if (!inp || inp.tagName !== 'INPUT' || inp.type !== 'file' || inp.dataset.v100Cropped === '1') return;
    const id = (inp.id || '').toLowerCase();
    if (!id.includes('avatar') && !id.includes('banner')) return;
    const file = inp.files && inp.files[0];
    if (!file || !file.type.startsWith('image/')) return;
    e.stopImmediatePropagation();
    const mode = id.includes('banner') ? 'banner' : 'avatar';
    window.openV100ImageCropper(file, mode, (croppedFile) => {
      try {
        const dt = new DataTransfer();
        dt.items.add(croppedFile);
        inp.files = dt.files;
        inp.dataset.v100Cropped = '1';
        inp.dispatchEvent(new Event('change', { bubbles: true }));
        setTimeout(() => { delete inp.dataset.v100Cropped; }, 400);
      } catch {}
    });
  }, true);

  // -------------------------------------------------------------------------
  // 6. V100 OWNER CONTROL CENTER (4 FULL TABS + AUTO-INJECTED BUTTON)
  // -------------------------------------------------------------------------
  window.v100OwnerHubOpen = false;
  window.v100OwnerHubTab = 'servers';
  window.v100ReportsCache = [];
  window.v100BansCache = [];

  window.openV100OwnerHub = function (tab) {
    if (typeof requireOwnerAccess === 'function' && !requireOwnerAccess()) return;
    window.v100OwnerHubTab = tab || window.v100OwnerHubTab || 'servers';
    window.v100OwnerHubOpen = true;
    let modal = document.getElementById('v100-owner-hub-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'v100-owner-hub-modal';
      modal.className = 'fixed inset-0 z-[99970] bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4';
      document.body.appendChild(modal);
    }
    modal.classList.remove('hidden');
    if (window.v100OwnerHubTab === 'reports') loadV100ReportsAndBans();
    renderV100OwnerHub();
  };

  window.closeV100OwnerHub = function () {
    window.v100OwnerHubOpen = false;
    document.getElementById('v100-owner-hub-modal')?.classList.add('hidden');
  };

  window.loadV100ReportsAndBans = async function loadV100ReportsAndBans() {
    if (!window.fb || !fb.ready || !fb.db || !fb.fsMod) return;
    try {
      const [repSnap, banSnap] = await Promise.all([
        fb.fsMod.getDocs(fb.fsMod.collection(fb.db, 'errorLogs')),
        fb.fsMod.getDocs(fb.fsMod.collection(fb.db, 'bannedUsers'))
      ]);
      const reps = [];
      repSnap.forEach(d => {
        const x = Object.assign({ id: d.id }, d.data());
        if (x.type === 'Comment Report' || x.type === 'User Report') reps.push(x);
      });
      reps.sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0));
      const bans = [];
      banSnap.forEach(d => bans.push(Object.assign({ uid: d.id }, d.data())));
      window.v100ReportsCache = reps;
      window.v100BansCache = bans;
      if (window.v100OwnerHubOpen) renderV100OwnerHub();
    } catch {}
  }

  window.renderV100OwnerHub = function () {
    const modal = document.getElementById('v100-owner-hub-modal');
    if (!modal) return;
    const isAr = V100_IS_AR();
    const tab = window.v100OwnerHubTab;
    const tabs = [
      ['servers', isAr ? '🖥️ السيرفرات والنطاقات' : '🖥️ Servers'],
      ['plans', isAr ? '💎 الباقات والأسعار' : '💎 Plans'],
      ['reports', isAr ? '🚩 البلاغات والحظر' : '🚩 Reports & Bans'],
      ['live', isAr ? '📢 الإعلان والصيانة' : '📢 Live Config']
    ];

    let content = '';
    if (tab === 'servers') {
      const builtIns = [
        ['1337embed', 'embed1337Enabled', '1337embed.wtf', '1337embed 🎬'],
        ['vidlink', 'vidlinkEnabled', 'vidlink.pro', 'VidLink 💎'],
        ['vidplus', 'vidplusEnabled', 'player.vidplus.to', 'VidPlus ⚡'],
        ['playapi', 'playapiEnabled', 'anime.playapi.cyou', 'PlayAPI 🎯'],
        ['megaplay', 'megaplayEnabled', 'megaplay.buzz', 'MegaPlay 🚀'],
        ['vidora', 'vidoraEnabled', 'vidora.ac', 'Vidora 🔥'],
        ['anisrc', 'anisrcEnabled', 'anisrc.ru', 'AniSrc ⚡'],
        ['videasy', 'videasyEnabled', 'player.videasy.org', 'Videasy ✨']
      ];
      const ov = state.serverDomainOverrides || {};
      const sb = state.serverSandboxOverrides || {};
      const custom = Array.isArray(state.customAnimeServers) ? state.customAnimeServers : [];
      content = '<div class="space-y-4 text-xs">' +
        '<div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-white/10 space-y-2.5">' +
          '<h4 class="font-black text-white">🖥️ ' + (isAr ? 'السيرفرات المدمجة وتغيير النطاقات الفوري' : 'Built-in Servers & Domain Overrides') + '</h4>' +
          builtIns.map(([k, flag, defDom, lbl]) => {
            const on = state[flag] !== false;
            return '<div class="p-2.5 rounded-xl bg-[#12141c] border border-white/[0.07] space-y-2">' +
              '<div class="flex items-center justify-between gap-2">' +
                '<span class="font-extrabold text-white">' + lbl + '</span>' +
                '<div class="flex items-center gap-1.5">' +
                  '<button type="button" onclick="state.' + flag + '=!(state.' + flag + '!==false);saveState();scheduleOwnerCatalogSync();renderV100OwnerHub();" class="px-2.5 py-1 rounded-lg font-black ' + (on ? 'bg-emerald-500 text-zinc-950' : 'bg-zinc-800 text-zinc-400') + '">' + (on ? 'ON' : 'OFF') + '</button>' +
                  '<button type="button" onclick="state.serverSandboxOverrides=state.serverSandboxOverrides||{};state.serverSandboxOverrides[\'' + k + '\']=!state.serverSandboxOverrides[\'' + k + '\'];saveState();scheduleOwnerCatalogSync();renderV100OwnerHub();" class="px-2 py-1 rounded-lg border border-white/10 text-[10px] font-bold ' + (sb[k] ? 'bg-amber-500/20 text-amber-300' : 'text-zinc-400') + '">Sandbox: ' + (sb[k] ? 'ON' : 'Auto') + '</button>' +
                '</div>' +
              '</div>' +
              '<input type="text" dir="ltr" value="' + V100_ESC(ov[k] || '') + '" placeholder="' + defDom + '" onchange="state.serverDomainOverrides=state.serverDomainOverrides||{};state.serverDomainOverrides[\'' + k + '\']=this.value.trim();saveState();scheduleOwnerCatalogSync();" class="w-full bg-[#0a0b0f] border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] font-latin text-white" />' +
            '</div>';
          }).join('') +
        '</div>' +
        '<div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-rose-500/25 space-y-2.5">' +
          '<h4 class="font-black text-rose-300">➕ ' + (isAr ? 'إضافة سيرفر أنمي مخصص (بدون GitHub)' : 'Add Custom Anime Server') + '</h4>' +
          '<p class="text-[10.5px] text-zinc-400 font-latin">Variables: {malId} {anilistId} {ep} {mode} {dubBool} {accent} {subUrl}</p>' +
          '<input id="v100-cs-name" type="text" placeholder="' + (isAr ? 'اسم السيرفر (مثال: ArabEmbed 🇸🇦)' : 'Server name') + '" class="w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-white" />' +
          '<input id="v100-cs-tpl" type="text" dir="ltr" placeholder="https://example.com/embed/{anilistId}/{ep}/{mode}" class="w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-white font-latin" />' +
          '<button type="button" onclick="v100AddCustomServer()" class="w-full py-2.5 rounded-xl bg-rose-600 text-white font-black">➕ ' + (isAr ? 'إضافة ومزامنة فورية' : 'Add & Sync') + '</button>' +
          custom.map((cs, idx) => '<div class="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#12141c] border border-white/10"><div class="min-w-0"><div class="font-bold text-white truncate">' + V100_ESC(cs.name) + '</div><div class="text-[10px] text-zinc-400 font-latin truncate">' + V100_ESC(cs.template) + '</div></div><button type="button" onclick="state.customAnimeServers.splice(' + idx + ',1);saveState();scheduleOwnerCatalogSync();renderV100OwnerHub();" class="px-2 py-1 rounded-lg bg-rose-500/20 text-rose-300 font-bold">✕</button></div>').join('') +
        '</div>' +
      '</div>';
    } else if (tab === 'plans') {
      const plans = typeof getDynamicSubPlans === 'function' ? getDynamicSubPlans() : [];
      const freeLim = typeof getDynamicFreeEpisodesLimit === 'function' ? getDynamicFreeEpisodesLimit() : 10;
      content = '<div class="space-y-4 text-xs">' +
        '<div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-white/10 space-y-2">' +
          '<label class="font-black text-white block">🎟️ ' + (isAr ? 'عدد الحلقات المجانية قبل الاشتراك:' : 'Free Episodes Limit:') + '</label>' +
          '<input id="v100-free-lim" type="number" min="0" max="999" value="' + freeLim + '" class="w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-white font-latin" />' +
        '</div>' +
        plans.map((p, i) => '<div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-amber-400/25 space-y-2">' +
          '<div class="font-black text-amber-300">' + V100_ESC(p.ar) + ' (' + p.id + ') — خصم تلقائي: ' + p.discountPct + '%</div>' +
          '<div class="grid grid-cols-3 gap-2">' +
            '<input id="v100-p-days-' + i + '" type="number" value="' + p.days + '" placeholder="Days" class="bg-[#12141c] border border-white/15 rounded-xl px-2.5 py-2 text-white font-latin" />' +
            '<input id="v100-p-price-' + i + '" type="number" step="0.01" value="' + p.priceSar + '" placeholder="Price SAR" class="bg-[#12141c] border border-white/15 rounded-xl px-2.5 py-2 text-white font-latin" />' +
            '<input id="v100-p-orig-' + i + '" type="number" step="0.01" value="' + p.originalSar + '" placeholder="Original SAR" class="bg-[#12141c] border border-white/15 rounded-xl px-2.5 py-2 text-white font-latin" />' +
          '</div>' +
        '</div>').join('') +
        '<button type="button" onclick="v100SavePlansConfig()" class="w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 font-black">💾 ' + (isAr ? 'حفظ ومزامنة الباقات (للتطبيق وبوت تليجرام)' : 'Save & Sync Plans') + '</button>' +
      '</div>';
    } else if (tab === 'reports') {
      const reps = window.v100ReportsCache || [];
      const bans = window.v100BansCache || [];
      content = '<div class="space-y-4 text-xs">' +
        '<div class="flex items-center justify-between"><h4 class="font-black text-white">🚩 ' + (isAr ? 'بلاغات التعليقات والمستخدمين' : 'Reports') + ' (' + reps.length + ')</h4>' +
        '<button type="button" onclick="loadV100ReportsAndBans()" class="px-3 py-1 rounded-lg bg-white/10 text-white font-bold">🔄</button></div>' +
        (reps.length ? reps.slice(0, 40).map(r => '<div class="p-3 rounded-2xl bg-[#0a0b0f] border border-white/10 space-y-2">' +
          '<div class="flex flex-wrap items-center justify-between gap-1 text-[11px]">' +
            '<span class="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold">' + V100_ESC(r.type) + '</span>' +
            '<span class="text-zinc-400">' + (r.ts && typeof timeAgo === 'function' ? timeAgo(r.ts) : '') + '</span>' +
          '</div>' +
          '<p class="text-zinc-200 leading-relaxed">' + V100_ESC(r.message || '') + '</p>' +
          '<div class="flex flex-wrap gap-1.5 text-[10.5px]">' +
            (r.reporterUid ? '<button type="button" onclick="closeV100OwnerHub();openPublicProfile(\'' + V100_ESC(r.reporterUid) + '\')" class="px-2 py-1 rounded-lg bg-white/10 text-sky-300 font-bold">المُبلِّغ: ' + V100_ESC(r.reporterName || r.reporterUid.slice(0, 8)) + '</button>' : '') +
            (r.reportedUid ? '<button type="button" onclick="closeV100OwnerHub();openPublicProfile(\'' + V100_ESC(r.reportedUid) + '\')" class="px-2 py-1 rounded-lg bg-white/10 text-amber-300 font-bold">المُبلَّغ عنه: ' + V100_ESC(r.reportedName || r.reportedUid.slice(0, 8)) + '</button>' : '') +
          '</div>' +
          '<div class="flex flex-wrap gap-1.5 pt-1">' +
            (r.reportedUid ? '<button type="button" onclick="openOwnerBanModal(\'' + V100_ESC(r.reportedUid) + '\',\'' + V100_ESC(r.reportedName || '') + '\')" class="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-black">🚫 حظر</button>' : '') +
            '<button type="button" onclick="v100DismissReport(\'' + V100_ESC(r.id) + '\')" class="px-2.5 py-1 rounded-lg bg-white/10 text-zinc-300 font-bold">✓ أرشفة</button>' +
          '</div>' +
        '</div>').join('') : '<p class="text-center text-zinc-500 py-4">' + (isAr ? 'لا توجد بلاغات حالياً' : 'No reports') + '</p>') +
        '<div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-rose-500/25 space-y-2">' +
          '<h4 class="font-black text-rose-300">🚫 ' + (isAr ? 'الحسابات المحظورة حالياً' : 'Currently Banned Users') + ' (' + bans.length + ')</h4>' +
          (bans.length ? bans.map(b => '<div class="flex items-center justify-between gap-2 p-2 rounded-xl bg-[#12141c]"><div><div class="font-bold text-white">' + V100_ESC(b.name || b.uid) + '</div><div class="text-[10px] text-zinc-400">' + V100_ESC(b.reason || '') + '</div></div><button type="button" onclick="ownerUnbanUser(\'' + V100_ESC(b.uid) + '\')" class="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold">🔓 فك الحظر</button></div>').join('') : '<p class="text-zinc-500 text-center py-2">—</p>') +
        '</div>' +
      '</div>';
    } else {
      const gb = state.globalBanner || {};
      const mm = state.maintenanceMode || {};
      const ft = state.featureToggles || {};
      content = '<div class="space-y-4 text-xs">' +
        '<div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-white/10 space-y-2.5">' +
          '<div class="flex items-center justify-between"><h4 class="font-black text-white">📢 ' + (isAr ? 'شريط الإعلان العلوي العالمي' : 'Global Announcement Banner') + '</h4>' +
          '<label class="flex items-center gap-1.5 font-bold"><input id="v100-gb-on" type="checkbox" ' + (gb.active ? 'checked' : '') + ' class="accent-rose-600" />' + (isAr ? 'مفعّل' : 'Active') + '</label></div>' +
          '<input id="v100-gb-ar" type="text" value="' + V100_ESC(gb.textAr || '') + '" placeholder="' + (isAr ? 'نص الإعلان بالعربية...' : 'Arabic text') + '" class="w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-white" />' +
          '<input id="v100-gb-en" type="text" value="' + V100_ESC(gb.textEn || '') + '" placeholder="English banner text..." class="w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-white font-latin" />' +
          '<input id="v100-gb-url" type="url" dir="ltr" value="' + V100_ESC(gb.linkUrl || '') + '" placeholder="https://t.me/..." class="w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-white font-latin" />' +
        '</div>' +
        '<div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-amber-500/25 space-y-2.5">' +
          '<div class="flex items-center justify-between"><h4 class="font-black text-amber-300">🛠️ ' + (isAr ? 'وضع الصيانة السريع (يفتح للمالك فقط)' : 'Maintenance Mode') + '</h4>' +
          '<label class="flex items-center gap-1.5 font-bold"><input id="v100-mm-on" type="checkbox" ' + (mm.active ? 'checked' : '') + ' class="accent-amber-500" />' + (isAr ? 'مفعّل' : 'Active') + '</label></div>' +
          '<input id="v100-mm-ar" type="text" value="' + V100_ESC(mm.msgAr || '') + '" placeholder="' + (isAr ? 'رسالة الصيانة للزوار...' : 'Maintenance message') + '" class="w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-white" />' +
        '</div>' +
        '<div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-white/10 grid grid-cols-2 gap-2">' +
          [['comments','التعليقات'],['chat','الشات'],['groups','المجموعات'],['arcade','ألعاب المجموعات']].map(([k, lbl]) =>
            '<label class="flex items-center gap-2 p-2 rounded-xl bg-[#12141c] font-bold"><input id="v100-ft-' + k + '" type="checkbox" ' + (ft[k] !== false ? 'checked' : '') + ' class="accent-rose-600" />' + lbl + '</label>'
          ).join('') +
        '</div>' +
        '<button type="button" onclick="v100SaveLiveConfig()" class="w-full py-3 rounded-xl bg-rose-600 text-white font-black">💾 ' + (isAr ? 'حفظ ونشر الإعدادات الحية' : 'Save & Publish Live Config') + '</button>' +
      '</div>';
    }

    modal.innerHTML = '<div class="max-w-2xl w-full max-h-[88dvh] flex flex-col rounded-3xl bg-[#12141c] border border-white/15 shadow-2xl overflow-hidden">' +
      '<div class="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 bg-[#0e1017]">' +
        '<h3 class="text-sm font-black text-white">⚡ ' + (isAr ? 'لوحة تحكم سايرو v100 الشاملة' : 'SAYRØ v100 Control Hub') + '</h3>' +
        '<button type="button" onclick="closeV100OwnerHub()" class="w-8 h-8 rounded-full bg-white/10 text-white font-black">✕</button>' +
      '</div>' +
      '<div class="px-3 py-2 border-b border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar">' +
        tabs.map(([k, lbl]) => '<button type="button" onclick="openV100OwnerHub(\'' + k + '\')" class="px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 ' + (tab === k ? 'bg-rose-600 text-white' : 'bg-[#0a0b0f] text-zinc-400') + '">' + lbl + '</button>').join('') +
      '</div>' +
      '<div class="flex-1 overflow-y-auto p-4">' + content + '</div>' +
    '</div>';
  };

  window.v100AddCustomServer = function () {
    const name = (document.getElementById('v100-cs-name')?.value || '').trim();
    const tpl = (document.getElementById('v100-cs-tpl')?.value || '').trim();
    if (!name || !tpl.startsWith('https://')) {
      showToast(V100_IS_AR() ? 'أدخل اسماً وقالب رابط يبدأ بـ https://' : 'Enter a valid name and https:// template', 'danger');
      return;
    }
    if (!Array.isArray(state.customAnimeServers)) state.customAnimeServers = [];
    state.customAnimeServers.push({ id: 'cs_' + Date.now(), name, template: tpl, enabled: true, sandbox: false });
    saveState();
    scheduleOwnerCatalogSync();
    renderV100OwnerHub();
    showToast(V100_IS_AR() ? '✅ تمت إضافة السيرفر المخصص ومزامنته للجميع!' : '✅ Custom server added & synced!');
  };

  window.v100SavePlansConfig = function () {
    const freeLim = Math.max(0, Math.min(999, parseInt(document.getElementById('v100-free-lim')?.value || '10', 10) || 0));
    state.freeEpisodesLimit = freeLim;
    const base = typeof getDynamicSubPlans === 'function' ? getDynamicSubPlans() : [];
    state.subPlansConfig = base.map((p, i) => {
      const days = Math.max(1, parseInt(document.getElementById('v100-p-days-' + i)?.value || p.days, 10) || p.days);
      const priceSar = Math.max(1, parseFloat(document.getElementById('v100-p-price-' + i)?.value || p.priceSar) || p.priceSar);
      const originalSar = Math.max(priceSar, parseFloat(document.getElementById('v100-p-orig-' + i)?.value || p.originalSar) || priceSar);
      return Object.assign({}, p, { days, priceSar, originalSar });
    });
    saveState();
    scheduleOwnerCatalogSync();
    renderV100OwnerHub();
    showToast(V100_IS_AR() ? '✅ تم حفظ ومزامنة الباقات والأسعار للتطبيق وبوت تليجرام!' : '✅ Plans saved & synced!');
  };

  window.v100DismissReport = async function (id) {
    if (!id || !window.fb || !fb.ready || !fb.db || !fb.fsMod) return;
    try {
      await fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, 'errorLogs', id));
      window.v100ReportsCache = (window.v100ReportsCache || []).filter(r => r.id !== id);
      renderV100OwnerHub();
    } catch {}
  };

  window.v100SaveLiveConfig = function () {
    state.globalBanner = {
      active: Boolean(document.getElementById('v100-gb-on')?.checked),
      textAr: (document.getElementById('v100-gb-ar')?.value || '').trim(),
      textEn: (document.getElementById('v100-gb-en')?.value || '').trim(),
      linkUrl: (document.getElementById('v100-gb-url')?.value || '').trim(),
      tone: 'crimson',
      updatedAt: Date.now()
    };
    state.maintenanceMode = {
      active: Boolean(document.getElementById('v100-mm-on')?.checked),
      msgAr: (document.getElementById('v100-mm-ar')?.value || '').trim()
    };
    state.featureToggles = {
      comments: Boolean(document.getElementById('v100-ft-comments')?.checked),
      chat: Boolean(document.getElementById('v100-ft-chat')?.checked),
      groups: Boolean(document.getElementById('v100-ft-groups')?.checked),
      arcade: Boolean(document.getElementById('v100-ft-arcade')?.checked)
    };
    saveState();
    scheduleOwnerCatalogSync();
    window.sayroV100ApplyLiveConfig();
    showToast(V100_IS_AR() ? '✅ تم نشر الإعدادات الحية فوراً للجميع!' : '✅ Live config published!');
  };

  // Auto-inject v100 Control Hub launcher inside #owner-modal
  const ownerObs = new MutationObserver(() => {
    const om = document.getElementById('owner-modal');
    if (!om || om.classList.contains('hidden')) return;
    if (document.getElementById('v100-owner-hub-launcher')) return;
    const host = om.querySelector('.overflow-y-auto') || om;
    const btn = document.createElement('button');
    btn.id = 'v100-owner-hub-launcher';
    btn.type = 'button';
    btn.onclick = () => window.openV100OwnerHub('servers');
    btn.className = 'w-full mb-3 py-3 px-4 rounded-2xl bg-gradient-to-r from-rose-600 via-pink-600 to-violet-600 text-white text-xs sm:text-sm font-black shadow-lg active:scale-[0.99]';
    btn.textContent = V100_IS_AR()
      ? '⚡ لوحة تحكم v100 الشاملة (السيرفرات • الباقات • البلاغات والحظر • الإعلانات)'
      : '⚡ Open SAYRØ v100 Control Hub (Servers • Plans • Reports & Bans)';
    host.insertBefore(btn, host.firstChild);
  });
  ownerObs.observe(document.documentElement, { childList: true, subtree: true, attributes: true });

  // -------------------------------------------------------------------------
  // 7. ONLINE MULTIPLAYER GROUP ARCADE (4 BILINGUAL GAMES, 1v1 / TEAMS / FFA)
  // -------------------------------------------------------------------------
  const V100_TRIVIA_BANK = [
    { cat: 'anime', q: { ar: 'ما اسم السيف الأول لزورو في ون بيس؟', en: 'What is Zoro’s first iconic white sword in One Piece?' }, opts: [{ ar: 'وادو إيتشيمونجي', en: 'Wado Ichimonji' }, { ar: 'إنما', en: 'Enma' }, { ar: 'شوسوي', en: 'Shusui' }, { ar: 'ساندای كيتيتسو', en: 'Sandai Kitetsu' }], ans: 0 },
    { cat: 'anime', q: { ar: 'من هو مؤلف مانجا هجوم العمالقة؟', en: 'Who is the author of Attack on Titan?' }, opts: [{ ar: 'هاجيمي إيساياما', en: 'Hajime Isayama' }, { ar: 'إييتشيرو أودا', en: 'Eiichiro Oda' }, { ar: 'غيجي أكوتامي', en: 'Gege Akutami' }, { ar: 'تايت كوبو', en: 'Tite Kubo' }], ans: 0 },
    { cat: 'anime', q: { ar: 'كم عدد كرات التنين في دراغون بول؟', en: 'How many Dragon Balls exist in a set?' }, opts: [{ ar: '5', en: '5' }, { ar: '7', en: '7' }, { ar: '9', en: '9' }, { ar: '12', en: '12' }], ans: 1 },
    { cat: 'anime', q: { ar: 'ما اسم تقنية غوجو ساتورو اللانهائية؟', en: 'What is Gojo Satoru’s Domain Expansion?' }, opts: [{ ar: 'المعبد الخبيث', en: 'Malevolent Shrine' }, { ar: 'الفراغ اللامحدود', en: 'Unlimited Void' }, { ar: 'حديقة الظلال', en: 'Chimera Shadow Garden' }, { ar: 'التابوت الحديدي', en: 'Coffin of the Iron Mountain' }], ans: 1 },
    { cat: 'anime', q: { ar: 'في ديث نوت، ما اسم الشينيغامي المرافق للايت؟', en: 'In Death Note, who is Light’s Shinigami?' }, opts: [{ ar: 'ريم', en: 'Rem' }, { ar: 'ريوك', en: 'Ryuk' }, { ar: 'جيروس', en: 'Gelus' }, { ar: 'سيدو', en: 'Sidoh' }], ans: 1 },
    { cat: 'general', q: { ar: 'ما هو أكبر كوكب في المجموعة الشمسية؟', en: 'What is the largest planet in our solar system?' }, opts: [{ ar: 'زحل', en: 'Saturn' }, { ar: 'المشتري', en: 'Jupiter' }, { ar: 'المريخ', en: 'Mars' }, { ar: 'نبتون', en: 'Neptune' }], ans: 1 },
    { cat: 'general', q: { ar: 'كم عدد قارات العالم؟', en: 'How many continents are there on Earth?' }, opts: [{ ar: '5', en: '5' }, { ar: '6', en: '6' }, { ar: '7', en: '7' }, { ar: '8', en: '8' }], ans: 2 },
    { cat: 'general', q: { ar: 'ما هي عاصمة اليابان؟', en: 'What is the capital of Japan?' }, opts: [{ ar: 'كيوتو', en: 'Kyoto' }, { ar: 'أوساكا', en: 'Osaka' }, { ar: 'طوكيو', en: 'Tokyo' }, { ar: 'سابورو', en: 'Sapporo' }], ans: 2 },
    { cat: 'riddles', q: { ar: 'شيء كلما أخذت منه كبر، فما هو؟', en: 'The more you take from it, the bigger it gets. What is it?' }, opts: [{ ar: 'الحفرة', en: 'A hole' }, { ar: 'الظل', en: 'A shadow' }, { ar: 'العمر', en: 'Age' }, { ar: 'البحر', en: 'The sea' }], ans: 0 },
    { cat: 'riddles', q: { ar: 'له أسنان ولا يعض، فما هو؟', en: 'What has teeth but cannot bite?' }, opts: [{ ar: 'المشط', en: 'A comb' }, { ar: 'المقص', en: 'Scissors' }, { ar: 'الساعة', en: 'A clock' }, { ar: 'الباب', en: 'A door' }], ans: 0 },
    { cat: 'party', q: { ar: 'لو خيروك: تعيش في عالم ون بيس أم عالم ناروتو؟', en: 'Would you rather live in One Piece or Naruto?' }, opts: [{ ar: 'عالم ون بيس 🏴‍☠️', en: 'One Piece World 🏴‍☠️' }, { ar: 'عالم ناروتو 🍥', en: 'Naruto World 🍥' }], ans: -1 },
    { cat: 'party', q: { ar: 'مين أكثر شخص في المجموعة ممكن يسهر للفجر على أنمي؟', en: 'Who in this group is most likely to binge anime until dawn?' }, opts: [{ ar: 'أنا أكيد 😂', en: 'Definitely me 😂' }, { ar: 'مؤسس المجموعة 👑', en: 'Group Founder 👑' }, { ar: 'أول شخص يجاوب ⚡', en: 'First to answer ⚡' }, { ar: 'كلنا سوا 🔥', en: 'All of us 🔥' }], ans: -1 }
  ];

  window.openV100GroupArcade = function (groupId) {
    if (!groupId) return;
    if ((state.featureToggles || {}).arcade === false) {
      showToast(V100_IS_AR() ? 'ألعاب المجموعات متوقفة مؤقتاً' : 'Group Arcade is paused', 'danger');
      return;
    }
    const isAr = V100_IS_AR();
    let modal = document.getElementById('v100-arcade-picker');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'v100-arcade-picker';
      modal.className = 'fixed inset-0 z-[99960] bg-black/80 backdrop-blur-md flex items-center justify-center p-4';
      document.body.appendChild(modal);
    }
    modal.classList.remove('hidden');
    modal.innerHTML = '<div class="max-w-md w-full rounded-3xl bg-[#12141c] border border-white/15 p-5 space-y-4 shadow-2xl">' +
      '<div class="flex items-center justify-between"><h3 class="text-sm font-black text-white">🎮 ' + (isAr ? 'ساحة ألعاب المجموعة الأونلاين' : 'Online Group Arcade') + '</h3>' +
      '<button type="button" onclick="document.getElementById(\'v100-arcade-picker\').classList.add(\'hidden\')" class="text-zinc-400 hover:text-white px-2">✕</button></div>' +
      '<div class="space-y-2 text-xs">' +
        '<label class="font-bold text-zinc-400 block">' + (isAr ? 'نظام اللعب:' : 'Match Mode:') + '</label>' +
        '<select id="v100-arc-mode" class="w-full bg-[#0a0b0f] border border-white/15 rounded-xl p-2.5 text-white font-bold">' +
          '<option value="ffa">' + (isAr ? '🔥 الكل ضد الكل (FFA)' : '🔥 Free-For-All (FFA)') + '</option>' +
          '<option value="teams">' + (isAr ? '🔴 فريق أحمر ضد 🔵 فريق أزرق' : '🔴 Red vs 🔵 Blue Teams') + '</option>' +
          '<option value="1v1">' + (isAr ? '⚔️ تحدي 1 ضد 1' : '⚔️ 1v1 Duel') + '</option>' +
        '</select>' +
      '</div>' +
      '<div class="grid grid-cols-2 gap-2.5 text-xs">' +
        '<button type="button" onclick="startV100GroupGame(\'' + V100_ESC(groupId) + '\',\'blitz\')" class="p-3 rounded-2xl bg-rose-500/15 border border-rose-500/35 text-white font-black text-start space-y-1"><div>⚡</div><div>' + (isAr ? 'أسرع إجابة' : 'Speed Blitz') + '</div></button>' +
        '<button type="button" onclick="startV100GroupGame(\'' + V100_ESC(groupId) + '\',\'cover\')" class="p-3 rounded-2xl bg-violet-500/15 border border-violet-500/35 text-white font-black text-start space-y-1"><div>🖼️</div><div>' + (isAr ? 'سباق الغلاف' : 'Cover Race') + '</div></button>' +
        '<button type="button" onclick="startV100GroupGame(\'' + V100_ESC(groupId) + '\',\'duel\')" class="p-3 rounded-2xl bg-amber-500/15 border border-amber-500/35 text-white font-black text-start space-y-1"><div>⚖️</div><div>' + (isAr ? 'أعلى أم أقل' : 'Duel Challenge') + '</div></button>' +
        '<button type="button" onclick="startV100GroupGame(\'' + V100_ESC(groupId) + '\',\'party\')" class="p-3 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-white font-black text-start space-y-1"><div>🎭</div><div>' + (isAr ? 'سوالف وتصويت' : 'Party Social') + '</div></button>' +
      '</div>' +
    '</div>';
  };

  window.startV100GroupGame = async function (groupId, gameType) {
    if (!groupId || !window.fb || !fb.ready || !fb.db || !fb.fsMod || !fb.user) return;
    document.getElementById('v100-arcade-picker')?.classList.add('hidden');
    const mode = document.getElementById('v100-arc-mode')?.value || 'ffa';
    let item;
    if (gameType === 'cover' || gameType === 'duel') {
      const pool = typeof getAllManga === 'function' ? getAllManga().filter(w => w && w.title && w.coverUrl) : [];
      const picks = pool.sort(() => Math.random() - 0.5).slice(0, 4);
      if (picks.length >= 2 && gameType === 'duel') {
        const a = picks[0], b = picks[1];
        const aScore = Number(a.malScore || 7.5), bScore = Number(b.malScore || 7.5);
        item = {
          q: { ar: 'أيهما أعلى تقييماً؟', en: 'Which work has the higher rating?' },
          opts: [
            { ar: (a.title.ar || a.title.en), en: (a.title.en || a.title.ar) },
            { ar: (b.title.ar || b.title.en), en: (b.title.en || b.title.ar) }
          ],
          ans: aScore >= bScore ? 0 : 1
        };
      } else if (picks.length >= 4) {
        const tgt = picks[0];
        item = {
          coverUrl: tgt.coverUrl,
          q: { ar: 'خمّن اسم العمل من الغلاف المموّه!', en: 'Guess the title from the blurred cover!' },
          opts: picks.map(w => ({ ar: w.title.ar || w.title.en, en: w.title.en || w.title.ar })),
          ans: 0
        };
      }
    }
    if (!item) {
      const filtered = gameType === 'party'
        ? V100_TRIVIA_BANK.filter(x => x.cat === 'party')
        : V100_TRIVIA_BANK.filter(x => x.cat !== 'party');
      item = filtered[Math.floor(Math.random() * filtered.length)] || V100_TRIVIA_BANK[0];
    }
    const activeGame = {
      active: true,
      id: 'gm_' + Date.now(),
      type: gameType,
      mode,
      hostUid: fb.user.uid,
      startedAt: Date.now(),
      question: item.q,
      options: item.opts,
      correctIdx: item.ans,
      coverUrl: item.coverUrl || '',
      answers: {}
    };
    try {
      await fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'groups', groupId), { activeGame, updatedAt: Date.now() });
      showToast(V100_IS_AR() ? '🎮 بدأت الجولة! جاوب بسرعة!' : '🎮 Round started! Answer fast!');
    } catch {
      showToast(V100_IS_AR() ? 'تعذر بدء اللعبة — تحقق من قواعد Firestore' : 'Could not start game', 'danger');
    }
  };

  window.submitV100ArcadeAnswer = async function (groupId, optIdx) {
    if (!groupId || !window.fb || !fb.ready || !fb.db || !fb.fsMod || !fb.user) return;
    const me = typeof getActiveUser === 'function' ? getActiveUser() : { uid: fb.user.uid, name: 'Player' };
    const key = 'activeGame.answers.' + fb.user.uid;
    try {
      await fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'groups', groupId), {
        [key]: { uid: fb.user.uid, name: me.name || 'Player', optIdx: Number(optIdx), ts: Date.now() }
      });
      window.v100AddBonusXp(10, '🎮 مشاركة في ألعاب المجموعة', '🎮 Group Arcade Play');
    } catch {}
  };

  window.endV100GroupGame = async function (groupId) {
    if (!groupId || !window.fb || !fb.ready || !fb.db || !fb.fsMod) return;
    try {
      await fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'groups', groupId), { 'activeGame.active': false, updatedAt: Date.now() });
    } catch {}
  };

  window.renderV100GroupArcadeCardHTML = function (groupId, g) {
    if (!g || !g.activeGame || !g.activeGame.active) return '';
    const ag = g.activeGame;
    const isAr = V100_IS_AR();
    const myUid = (window.fb && fb.user) ? fb.user.uid : '';
    const answers = ag.answers || {};
    const myAns = answers[myUid];
    const totalAns = Object.keys(answers).length;
    const qText = isAr ? (ag.question?.ar || ag.question?.en || '') : (ag.question?.en || ag.question?.ar || '');
    return '<div class="v100-arcade-box p-3.5 space-y-2.5 text-xs">' +
      '<div class="flex items-center justify-between gap-2">' +
        '<span class="font-black text-white">🎮 ' + (isAr ? 'جولة أونلاين نشطة' : 'Live Arcade Round') + ' (' + totalAns + ')</span>' +
        '<div class="flex gap-1.5">' +
          '<button type="button" onclick="openV100GroupArcade(\'' + V100_ESC(groupId) + '\')" class="px-2.5 py-1 rounded-lg bg-white/10 text-white font-bold">↻ ' + (isAr ? 'جولة جديدة' : 'New') + '</button>' +
          '<button type="button" onclick="endV100GroupGame(\'' + V100_ESC(groupId) + '\')" class="px-2 py-1 rounded-lg bg-rose-500/20 text-rose-300 font-bold">✕</button>' +
        '</div>' +
      '</div>' +
      (ag.coverUrl ? '<div class="flex justify-center"><img src="' + V100_ESC(ag.coverUrl) + '" class="w-24 aspect-[5/7] rounded-xl object-cover border border-white/15" style="filter:blur(' + (myAns ? '0px' : '10px') + ')" /></div>' : '') +
      '<p class="font-extrabold text-sm text-white">' + V100_ESC(qText) + '</p>' +
      '<div class="grid grid-cols-2 gap-2">' +
        (ag.options || []).map((opt, idx) => {
          const lbl = isAr ? (opt.ar || opt.en) : (opt.en || opt.ar);
          const votes = Object.values(answers).filter(a => a && a.optIdx === idx).length;
          const isMine = myAns && myAns.optIdx === idx;
          const isCorrect = myAns && ag.correctIdx >= 0 && ag.correctIdx === idx;
          return '<button type="button" ' + (myAns ? 'disabled' : '') + ' onclick="submitV100ArcadeAnswer(\'' + V100_ESC(groupId) + '\',' + idx + ')" class="p-2.5 rounded-xl border text-start font-bold transition ' +
            (isCorrect ? 'bg-emerald-500/25 border-emerald-400 text-emerald-100' : (isMine ? 'bg-rose-500/25 border-rose-400 text-white' : 'bg-[#0a0b0f]/90 border-white/10 text-zinc-200 hover:border-white/30')) +
            '"><span>' + V100_ESC(lbl) + '</span>' + (myAns ? ' <span class="font-latin text-[10px] opacity-80">(' + votes + ')</span>' : '') + '</button>';
        }).join('') +
      '</div>' +
    '</div>';
  };

  // -------------------------------------------------------------------------
  // 8. BOOTSTRAP HOOKS
  // -------------------------------------------------------------------------
  window.addEventListener('load', () => {
    setTimeout(() => {
      window.sayroV100ApplyLiveConfig();
      window.v100ClaimDailyLogin();
      window.v100CheckMyBanStatus();
    }, 1400);
  });
})();


/* === SAYRØ v101 Direct Cropper & Delegated Lightbox Wrapper === */
(function () {
  'use strict';
  if (window.__sayroV101ArcadePatched) return;
  window.__sayroV101ArcadePatched = true;

  if (typeof window.handleProfilePhotoUpload === "function") {
    var origUpload = window.handleProfilePhotoUpload;
    window.handleProfilePhotoUpload = function (e, kind) {
      var file = e && e.target && e.target.files && e.target.files[0];
      if (file && file.type && file.type.indexOf("image/") === 0 && typeof window.openV100ImageCropper === "function") {
        var mode = kind === "banner" ? "banner" : "avatar";
        window.openV100ImageCropper(file, mode, function (_croppedFile, dataUrl) {
          if (!dataUrl || !window.state) return;
          if (!state.userProfile) state.userProfile = {};
          state.userProfile[mode === "banner" ? "bannerUrl" : "avatarUrl"] = dataUrl;
          if (typeof saveState === "function") saveState();
          if (typeof syncUserCloudProfile === "function") syncUserCloudProfile();
          if (typeof syncPublicUserRecord === "function") syncPublicUserRecord();
          if (typeof renderNavMenus === "function") renderNavMenus();
          if (typeof renderProfileView === "function") renderProfileView();
          if (typeof showToast === "function") showToast(!window.state || state.lang !== "en" ? "✅ تم قص وحفظ الصورة بنجاح!" : "✅ Photo cropped & saved!");
        });
        try { if (e && e.target) e.target.value = ""; } catch (err) {}
        return;
      }
      return origUpload.apply(this, arguments);
    };
  }

  document.addEventListener("click", function (e) {
    if (typeof window.openV100Lightbox !== "function") return;
    var target = e.target;
    if (!target || target.closest("button, a, label, input, select, textarea")) return;
    var inProfile = target.closest("#public-profile-body, #app-content");
    if (!inProfile) return;
    if (target.tagName === "IMG" && target.src && !target.closest(".manga-card, .shelf-track")) {
      var box = target.closest(".rounded-2xl, .rounded-full");
      if (box && (target.clientWidth >= 60 && target.clientWidth <= 140)) {
        window.openV100Lightbox(target.src, "");
        return;
      }
    }
    var bannerEl = target.closest("div[style*=\"background-image\"]");
    if (bannerEl && bannerEl.style && bannerEl.style.backgroundImage) {
      var m = bannerEl.style.backgroundImage.match(/url\(["']?(https?:\/\/[^"'\)]+|data:image\/[^"'\)]+)["']?\)/i);
      if (m && m[1]) window.openV100Lightbox(m[1], "");
    }
  });
})();


/* SAYRO_V104_MASTER_UPGRADE */
(function () {
  'use strict';
  if (typeof state !== "undefined" && !window.state) window.state = state;
  if (typeof fb !== "undefined" && !window.fb) window.fb = fb;
  const getSt = () => window.state || (typeof state !== "undefined" ? state : null);
  const getFb = () => window.fb || (typeof fb !== "undefined" ? fb : null);
  const isAr = () => { const s = getSt(); return !s || s.lang !== "en"; };
  const escH = (v) => (typeof escapeHTML === "function" ? escapeHTML(v) : String(v || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c])));
  const toast = (m, t, ms) => { if (typeof showToast === "function") showToast(m, t, ms); };

  // Ensure toast container sits above all v104 overlays
  function liftToastContainer() {
    const tc = document.getElementById("toast-container");
    if (tc) tc.style.zIndex = "999999";
  }

  // -------------------------------------------------------------------------
  // A. OWNER CONTROL HUB (4 FULL TABS + LAUNCHER INSIDE #owner-modal-body)
  // -------------------------------------------------------------------------
  window.v100OwnerHubOpen = false;
  window.v100OwnerHubTab = "servers";
  window.v100ReportsCache = [];
  window.v100BansCache = [];
  window.v104ReportsLoading = false;
  window.v104ReportsError = "";

  window.openV100OwnerHub = function (tab) {
    if (typeof requireOwnerAccess === "function" && !requireOwnerAccess()) return;
    window.v100OwnerHubTab = tab || window.v100OwnerHubTab || "servers";
    window.v100OwnerHubOpen = true;
    let modal = document.getElementById("v100-owner-hub-modal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "v100-owner-hub-modal";
      modal.style.zIndex = "95000";
      modal.className = "fixed inset-0 bg-black/85 backdrop-blur-md flex items-center justify-center p-2 sm:p-4";
      document.body.appendChild(modal);
    }
    modal.classList.remove("hidden");
    if (window.v100OwnerHubTab === "reports") window.loadV100ReportsAndBans();
    window.renderV100OwnerHub();
  };

  window.closeV100OwnerHub = function () {
    window.v100OwnerHubOpen = false;
    document.getElementById("v100-owner-hub-modal")?.classList.add("hidden");
  };

  window.loadV100ReportsAndBans = async function () {
    const f = getFb();
    if (!f || !f.ready || !f.db || !f.fsMod) {
      window.v104ReportsError = isAr() ? "Firebase غير متصل حالياً" : "Firebase not ready";
      if (window.v100OwnerHubOpen) window.renderV100OwnerHub();
      return;
    }
    window.v104ReportsLoading = true;
    window.v104ReportsError = "";
    if (window.v100OwnerHubOpen) window.renderV100OwnerHub();
    try {
      const [repSnap, banSnap] = await Promise.all([
        f.fsMod.getDocs(f.fsMod.collection(f.db, "errorLogs")),
        f.fsMod.getDocs(f.fsMod.collection(f.db, "bannedUsers"))
      ]);
      const reps = [];
      repSnap.forEach(d => {
        const x = Object.assign({ id: d.id }, d.data());
        if (x.type === "Comment Report" || x.type === "User Report") reps.push(x);
      });
      reps.sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0));
      const bans = [];
      banSnap.forEach(d => bans.push(Object.assign({ uid: d.id }, d.data())));
      window.v100ReportsCache = reps;
      window.v100BansCache = bans;
    } catch (err) {
      window.v104ReportsError = (err && (err.code || err.message)) || "Load error";
    } finally {
      window.v104ReportsLoading = false;
      if (window.v100OwnerHubOpen) window.renderV100OwnerHub();
    }
  };

  window.v104MoveServer = function (idx, delta) {
    const s = getSt(); if (!s) return;
    const ord = typeof normalizeAutoServerOrder === "function" ? normalizeAutoServerOrder(s.autoServerOrder) : ["1337embed","vidora","anisrc","megaplay","videasy","vidlink","vidplus","playapi"];
    const nxt = idx + delta;
    if (idx < 0 || nxt < 0 || nxt >= ord.length) return;
    const t = ord[idx]; ord[idx] = ord[nxt]; ord[nxt] = t;
    s.autoServerOrder = ord;
    if (typeof saveState === "function") saveState();
    window.renderV100OwnerHub();
  };

  window.v104SyncServersNow = async function () {
    if (typeof saveState === "function") saveState();
    if (typeof scheduleOwnerCatalogSync === "function") scheduleOwnerCatalogSync();
    const ok = typeof syncOwnerCatalogCloud === "function" ? await syncOwnerCatalogCloud() : false;
    toast(ok ? (isAr() ? "✅ تم حفظ ومزامنة السيرفرات الـ 8 والنطاقات للجميع!" : "✅ Servers synced!") : (isAr() ? "⚠️ تم الحفظ محلياً — تحقق من اتصال السحابة" : "⚠️ Saved locally"), ok ? undefined : "danger");
  };

  window.v104ManualBanSubmit = async function () {
    const raw = (document.getElementById("v104-ban-uid")?.value || "").trim();
    const dur = document.getElementById("v104-ban-dur")?.value || "7d";
    const reason = (document.getElementById("v104-ban-rsn")?.value || "").trim();
    if (!raw) { toast(isAr() ? "أدخل @اليوزر أو UID العضو" : "Enter @username or UID", "danger"); return; }
    let uid = raw;
    if (typeof resolveUserFromCloud === "function") {
      try { const r = await resolveUserFromCloud(raw); if (r && r.uid) uid = r.uid; } catch (e) {}
    }
    if (typeof window.ownerBanUser === "function") await window.ownerBanUser(uid, dur, reason, raw);
  };

  window.renderV100OwnerHub = function () {
    const modal = document.getElementById("v100-owner-hub-modal");
    const s = getSt(); if (!modal || !s) return;
    const ar = isAr();
    const tab = window.v100OwnerHubTab;
    const tabs = [
      ["servers", ar ? "🖥️ السيرفرات والترتيب" : "🖥️ Servers"],
      ["plans", ar ? "💎 الباقات والأسعار" : "💎 Plans"],
      ["reports", ar ? "🚩 البلاغات والحظر" : "🚩 Reports & Bans"],
      ["live", ar ? "📢 الإعلان والصيانة" : "📢 Live Config"]
    ];

    let bodyHtml = "";
    if (tab === "servers") {
      const meta = {
        "1337embed": ["embed1337Enabled", "1337embed.wtf", "1337embed 🎬"],
        "vidora":    ["vidoraEnabled",    "vidora.ac", "Vidora 🔥"],
        "anisrc":    ["anisrcEnabled",    "anisrc.ru", "AniSrc ⚡"],
        "megaplay":  ["megaplayEnabled",  "megaplay.buzz", "MegaPlay 🚀"],
        "videasy":   ["videasyEnabled",   "player.videasy.org", "Videasy ✨"],
        "vidlink":   ["vidlinkEnabled",   "vidlink.pro", "VidLink 💎"],
        "vidplus":   ["vidplusEnabled",   "player.vidplus.to", "VidPlus ⚡"],
        "playapi":   ["playapiEnabled",   "anime.playapi.cyou", "PlayAPI 🎯"]
      };
      const ord = typeof normalizeAutoServerOrder === "function" ? normalizeAutoServerOrder(s.autoServerOrder) : Object.keys(meta);
      const ov = s.serverDomainOverrides || {};
      const sb = s.serverSandboxOverrides || {};
      const custom = Array.isArray(s.customAnimeServers) ? s.customAnimeServers : [];
      bodyHtml = "<div class=\"space-y-4 text-xs\">"
        + "<div class=\"p-3.5 rounded-2xl bg-[#0a0b0f] border border-white/10 space-y-2.5\">"
        + "<h4 class=\"font-black text-white\">🖥️ " + (ar ? "السيرفرات الـ 8 المدمجة (الترتيب • التفعيل • النطاق • Sandbox)" : "8 Built-in Servers") + "</h4>"
        + ord.map((k, idx) => {
            const m = meta[k]; if (!m) return "";
            const flag = m[0], defDom = m[1], lbl = m[2];
            const on = s[flag] !== false;
            return "<div class=\"p-2.5 rounded-xl bg-[#12141c] border " + (idx === 0 ? "border-rose-500/45" : "border-white/[0.07]") + " space-y-2\">"
              + "<div class=\"flex items-center justify-between gap-2\">"
              + "<div class=\"flex items-center gap-1.5\"><span class=\"px-1.5 py-0.5 rounded bg-white/10 font-latin font-black\">#" + (idx + 1) + "</span><span class=\"font-extrabold text-white\">" + lbl + "</span></div>"
              + "<div class=\"flex items-center gap-1\">"
              + "<button type=\"button\" " + (idx === 0 ? "disabled" : "") + " onclick=\"v104MoveServer(" + idx + ",-1)\" class=\"w-7 h-7 rounded-lg bg-white/10 text-white font-black disabled:opacity-25\">↑</button>"
              + "<button type=\"button\" " + (idx === ord.length - 1 ? "disabled" : "") + " onclick=\"v104MoveServer(" + idx + ",1)\" class=\"w-7 h-7 rounded-lg bg-white/10 text-white font-black disabled:opacity-25\">↓</button>"
              + "<button type=\"button\" onclick=\"window.state." + flag + "=!(window.state." + flag + "!==false);saveState();renderV100OwnerHub();\" class=\"px-2.5 py-1 rounded-lg font-black " + (on ? "bg-emerald-500 text-zinc-950" : "bg-zinc-800 text-zinc-400") + "\">" + (on ? "ON" : "OFF") + "</button>"
              + "<button type=\"button\" onclick=\"window.state.serverSandboxOverrides=window.state.serverSandboxOverrides||{};window.state.serverSandboxOverrides['" + k + "']=!window.state.serverSandboxOverrides['" + k + "'];saveState();renderV100OwnerHub();\" class=\"px-2 py-1 rounded-lg border border-white/10 text-[10px] font-bold " + (sb[k] ? "bg-amber-500/20 text-amber-300" : "text-zinc-400") + "\">SB:" + (sb[k] ? "ON" : "Auto") + "</button>"
              + "</div></div>"
              + "<input type=\"text\" dir=\"ltr\" value=\"" + escH(ov[k] || "") + "\" placeholder=\"" + defDom + "\" onchange=\"window.state.serverDomainOverrides=window.state.serverDomainOverrides||{};window.state.serverDomainOverrides['" + k + "']=this.value.trim();saveState();\" class=\"w-full bg-[#0a0b0f] border border-white/10 rounded-lg px-2.5 py-1.5 text-[11px] font-latin text-white\" />"
              + "</div>";
          }).join("")
        + "<button type=\"button\" onclick=\"v104SyncServersNow()\" class=\"w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 font-black\">💾 " + (ar ? "حفظ ومزامنة السيرفرات فوراً" : "Save & Sync Servers") + "</button>"
        + "</div>"
        + "<div class=\"p-3.5 rounded-2xl bg-[#0a0b0f] border border-rose-500/25 space-y-2.5\">"
        + "<h4 class=\"font-black text-rose-300\">➕ " + (ar ? "إضافة سيرفر أنمي مخصص (بدون GitHub)" : "Add Custom Server") + "</h4>"
        + "<p class=\"text-[10.5px] text-zinc-400 font-latin\">{malId} {anilistId} {ep} {mode} {dubBool} {accent} {subUrl}</p>"
        + "<input id=\"v100-cs-name\" type=\"text\" placeholder=\"" + (ar ? "اسم السيرفر (مثال: ArabEmbed 🇸🇦)" : "Server name") + "\" class=\"w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-white\" />"
        + "<input id=\"v100-cs-tpl\" type=\"text\" dir=\"ltr\" placeholder=\"https://example.com/embed/{anilistId}/{ep}/{mode}\" class=\"w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-white font-latin\" />"
        + "<button type=\"button\" onclick=\"v100AddCustomServer()\" class=\"w-full py-2.5 rounded-xl bg-rose-600 text-white font-black\">➕ " + (ar ? "إضافة ومزامنة فورية" : "Add & Sync") + "</button>"
        + custom.map((cs, idx) => "<div class=\"flex items-center justify-between gap-2 p-2 rounded-xl bg-[#12141c] border border-white/10\"><div class=\"min-w-0\"><div class=\"font-bold text-white truncate\">" + escH(cs.name) + "</div><div class=\"text-[10px] text-zinc-400 font-latin truncate\">" + escH(cs.template) + "</div></div><button type=\"button\" onclick=\"window.state.customAnimeServers.splice(" + idx + ",1);v104SyncServersNow();renderV100OwnerHub();\" class=\"px-2 py-1 rounded-lg bg-rose-500/20 text-rose-300 font-bold\">✕</button></div>").join("")
        + "</div></div>";
    } else if (tab === "plans") {
      const plans = typeof getDynamicSubPlans === "function" ? getDynamicSubPlans() : [];
      const freeLim = typeof getDynamicFreeEpisodesLimit === "function" ? getDynamicFreeEpisodesLimit() : 10;
      bodyHtml = "<div class=\"space-y-4 text-xs\">"
        + "<div class=\"p-3.5 rounded-2xl bg-[#0a0b0f] border border-white/10 space-y-2\">"
        + "<label class=\"font-black text-white block\">🎟️ " + (ar ? "عدد الحلقات المجانية قبل الاشتراك:" : "Free Episodes Limit:") + "</label>"
        + "<input id=\"v100-free-lim\" type=\"number\" min=\"0\" max=\"999\" value=\"" + freeLim + "\" class=\"w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-white font-latin\" />"
        + "</div>"
        + plans.map((p, i) => "<div class=\"p-3.5 rounded-2xl bg-[#0a0b0f] border border-amber-400/25 space-y-2\">"
            + "<div class=\"flex items-center justify-between gap-2\"><span class=\"font-black text-amber-300\">" + escH(p.ar || p.id) + " • خصم " + p.discountPct + "% • " + p.perMonthSar + " ر.س/شهر</span>"
            + "<label class=\"flex items-center gap-1 text-[11px] font-bold text-white\"><input id=\"v100-p-pop-" + i + "\" type=\"checkbox\" " + (p.popular ? "checked" : "") + " class=\"accent-amber-500\" />مميز</label></div>"
            + "<div class=\"grid grid-cols-2 gap-2\">"
            + "<input id=\"v100-p-ar-" + i + "\" type=\"text\" value=\"" + escH(p.ar || "") + "\" placeholder=\"اسم الباقة\" class=\"bg-[#12141c] border border-white/15 rounded-xl px-2.5 py-2 text-white\" />"
            + "<input id=\"v100-p-badge-" + i + "\" type=\"text\" value=\"" + escH(p.badgeAr || "") + "\" placeholder=\"نص الشارة\" class=\"bg-[#12141c] border border-white/15 rounded-xl px-2.5 py-2 text-white\" />"
            + "</div><div class=\"grid grid-cols-3 gap-2\">"
            + "<input id=\"v100-p-days-" + i + "\" type=\"number\" value=\"" + p.days + "\" placeholder=\"الأيام\" class=\"bg-[#12141c] border border-white/15 rounded-xl px-2.5 py-2 text-white font-latin\" />"
            + "<input id=\"v100-p-price-" + i + "\" type=\"number\" step=\"0.01\" value=\"" + p.priceSar + "\" placeholder=\"السعر\" class=\"bg-[#12141c] border border-white/15 rounded-xl px-2.5 py-2 text-white font-latin\" />"
            + "<input id=\"v100-p-orig-" + i + "\" type=\"number\" step=\"0.01\" value=\"" + p.originalSar + "\" placeholder=\"الأصلي\" class=\"bg-[#12141c] border border-white/15 rounded-xl px-2.5 py-2 text-white font-latin\" />"
            + "</div></div>").join("")
        + "<button type=\"button\" onclick=\"v100SavePlansConfig()\" class=\"w-full py-3 rounded-xl bg-emerald-500 text-zinc-950 font-black\">💾 " + (ar ? "حفظ ومزامنة الباقات (للتطبيق وبوت تليجرام)" : "Save & Sync Plans") + "</button>"
        + "</div>";
    } else if (tab === "reports") {
      const reps = window.v100ReportsCache || [];
      const bans = window.v100BansCache || [];
      bodyHtml = "<div class=\"space-y-4 text-xs\">"
        + "<div class=\"flex items-center justify-between\"><h4 class=\"font-black text-white\">🚩 " + (ar ? "بلاغات التعليقات والمستخدمين" : "Reports") + " (" + reps.length + ")</h4>"
        + "<button type=\"button\" onclick=\"loadV100ReportsAndBans()\" class=\"px-3 py-1 rounded-lg bg-white/10 text-white font-bold\">🔄</button></div>"
        + (window.v104ReportsLoading ? "<p class=\"text-center text-amber-300 font-bold py-2\">⏳ جاري التحميل...</p>" : "")
        + (window.v104ReportsError ? "<p class=\"p-2.5 rounded-xl bg-rose-500/15 text-rose-200 font-bold\">⚠️ " + escH(window.v104ReportsError) + "</p>" : "")
        + (reps.length ? reps.slice(0, 40).map(r => "<div class=\"p-3 rounded-2xl bg-[#0a0b0f] border border-white/10 space-y-2\">"
            + "<div class=\"flex items-center justify-between gap-1 text-[11px]\"><span class=\"px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold\">" + escH(r.type) + "</span><span class=\"text-zinc-400\">" + (r.ts && typeof timeAgo === "function" ? timeAgo(r.ts) : "") + "</span></div>"
            + "<p class=\"text-zinc-200 leading-relaxed\">" + escH(r.message || "") + "</p>"
            + "<div class=\"flex flex-wrap gap-1.5 text-[10.5px]\">"
            + (r.reporterUid ? "<button type=\"button\" onclick=\"closeV100OwnerHub();openPublicProfile('" + escH(r.reporterUid) + "')\" class=\"px-2 py-1 rounded-lg bg-white/10 text-sky-300 font-bold\">المُبلِّغ: " + escH(r.reporterName || r.reporterUid.slice(0, 8)) + "</button>" : "")
            + (r.reportedUid ? "<button type=\"button\" onclick=\"closeV100OwnerHub();openPublicProfile('" + escH(r.reportedUid) + "')\" class=\"px-2 py-1 rounded-lg bg-white/10 text-amber-300 font-bold\">المُبلَّغ عنه: " + escH(r.reportedName || r.reportedUid.slice(0, 8)) + "</button>" : "")
            + "</div><div class=\"flex flex-wrap gap-1.5 pt-1\">"
            + (r.reportedUid ? "<button type=\"button\" onclick=\"openOwnerBanModal('" + escH(r.reportedUid) + "','" + escH(r.reportedName || "") + "')\" class=\"px-2.5 py-1 rounded-lg bg-rose-600 text-white font-black\">🚫 حظر</button>" : "")
            + "<button type=\"button\" onclick=\"v100DismissReport('" + escH(r.id) + "')\" class=\"px-2.5 py-1 rounded-lg bg-white/10 text-zinc-300 font-bold\">✓ أرشفة</button>"
            + "</div></div>").join("") : "<p class=\"text-center text-zinc-500 py-4\">" + (ar ? "لا توجد بلاغات حالياً" : "No reports") + "</p>")
        + "<div class=\"p-3.5 rounded-2xl bg-[#0a0b0f] border border-rose-500/25 space-y-2.5\">"
        + "<h4 class=\"font-black text-rose-300\">🚫 " + (ar ? "حظر يدوي بـ UID أو @يوزر + المحظورون" : "Manual Ban & Banned Users") + " (" + bans.length + ")</h4>"
        + "<div class=\"grid grid-cols-2 gap-2\">"
        + "<input id=\"v104-ban-uid\" type=\"text\" dir=\"ltr\" placeholder=\"@username أو UID\" class=\"bg-[#12141c] border border-white/15 rounded-xl px-2.5 py-2 text-white font-latin\" />"
        + "<select id=\"v104-ban-dur\" class=\"bg-[#12141c] border border-white/15 rounded-xl px-2.5 py-2 text-white font-bold\"><option value=\"1d\">24 ساعة</option><option value=\"7d\" selected>7 أيام</option><option value=\"30d\">30 يوماً</option><option value=\"perm\">دائم</option></select>"
        + "</div><div class=\"flex gap-2\"><input id=\"v104-ban-rsn\" type=\"text\" placeholder=\"سبب الحظر...\" class=\"flex-1 bg-[#12141c] border border-white/15 rounded-xl px-2.5 py-2 text-white\" /><button type=\"button\" onclick=\"v104ManualBanSubmit()\" class=\"px-3.5 py-2 rounded-xl bg-rose-600 text-white font-black shrink-0\">🚫 حظر</button></div>"
        + (bans.length ? bans.map(b => "<div class=\"flex items-center justify-between gap-2 p-2 rounded-xl bg-[#12141c]\"><div><div class=\"font-bold text-white\">" + escH(b.name || b.uid) + "</div><div class=\"text-[10px] text-zinc-400\">" + escH(b.reason || "") + "</div></div><button type=\"button\" onclick=\"ownerUnbanUser('" + escH(b.uid) + "')\" class=\"px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold\">🔓 فك الحظر</button></div>").join("") : "<p class=\"text-zinc-500 text-center py-2\">—</p>")
        + "</div></div>";
    } else {
      const gb = s.globalBanner || {};
      const mm = s.maintenanceMode || {};
      const ft = s.featureToggles || {};
      bodyHtml = "<div class=\"space-y-4 text-xs\">"
        + "<div class=\"p-3.5 rounded-2xl bg-[#0a0b0f] border border-white/10 space-y-2.5\">"
        + "<div class=\"flex items-center justify-between\"><h4 class=\"font-black text-white\">📢 " + (ar ? "شريط الإعلان العلوي العالمي" : "Global Banner") + "</h4>"
        + "<label class=\"flex items-center gap-1.5 font-bold\"><input id=\"v100-gb-on\" type=\"checkbox\" " + (gb.active ? "checked" : "") + " class=\"accent-rose-600\" />مفعّل</label></div>"
        + "<input id=\"v100-gb-ar\" type=\"text\" value=\"" + escH(gb.textAr || "") + "\" placeholder=\"نص الإعلان بالعربية...\" class=\"w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-white\" />"
        + "<input id=\"v100-gb-en\" type=\"text\" value=\"" + escH(gb.textEn || "") + "\" placeholder=\"English banner text...\" class=\"w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-white font-latin\" />"
        + "<div class=\"grid grid-cols-2 gap-2\">"
        + "<input id=\"v100-gb-url\" type=\"url\" dir=\"ltr\" value=\"" + escH(gb.linkUrl || "") + "\" placeholder=\"https://t.me/...\" class=\"bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-white font-latin\" />"
        + "<select id=\"v100-gb-tone\" class=\"bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-white font-bold\">"
        + [["crimson","قرمزي"],["amber","ذهبي"],["emerald","زمردي"],["violet","بنفسجي"]].map(([tk, tl]) => "<option value=\"" + tk + "\"" + ((gb.tone || "crimson") === tk ? " selected" : "") + ">" + tl + "</option>").join("")
        + "</select></div></div>"
        + "<div class=\"p-3.5 rounded-2xl bg-[#0a0b0f] border border-amber-500/25 space-y-2.5\">"
        + "<div class=\"flex items-center justify-between\"><h4 class=\"font-black text-amber-300\">🛠️ " + (ar ? "وضع الصيانة السريع (يغلق الموقع للزوار فقط)" : "Maintenance Mode") + "</h4>"
        + "<label class=\"flex items-center gap-1.5 font-bold\"><input id=\"v100-mm-on\" type=\"checkbox\" " + (mm.active ? "checked" : "") + " class=\"accent-amber-500\" />مفعّل</label></div>"
        + "<input id=\"v100-mm-ar\" type=\"text\" value=\"" + escH(mm.msgAr || "") + "\" placeholder=\"رسالة الصيانة بالعربية...\" class=\"w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-white\" />"
        + "<input id=\"v100-mm-en\" type=\"text\" value=\"" + escH(mm.msgEn || "") + "\" placeholder=\"English maintenance message...\" class=\"w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-white font-latin\" />"
        + "</div>"
        + "<div class=\"p-3.5 rounded-2xl bg-[#0a0b0f] border border-white/10 grid grid-cols-2 gap-2\">"
        + [["comments","التعليقات"],["chat","الشات"],["groups","المجموعات"],["arcade","ألعاب المجموعات"]].map(([k, lbl]) => "<label class=\"flex items-center gap-2 p-2 rounded-xl bg-[#12141c] font-bold\"><input id=\"v100-ft-" + k + "\" type=\"checkbox\" " + (ft[k] !== false ? "checked" : "") + " class=\"accent-rose-600\" />" + lbl + "</label>").join("")
        + "<label class=\"flex items-center gap-2 p-2 rounded-xl bg-[#12141c] font-bold\"><input id=\"v100-ft-subs\" type=\"checkbox\" " + (s.subscriptionsEnabled !== false ? "checked" : "") + " class=\"accent-rose-600\" />الاشتراكات</label>"
        + "</div>"
        + "<button type=\"button\" onclick=\"v100SaveLiveConfig()\" class=\"w-full py-3 rounded-xl bg-rose-600 text-white font-black\">💾 " + (ar ? "حفظ ونشر الإعدادات الحية للجميع" : "Save & Publish Live Config") + "</button>"
        + "</div>";
    }

    modal.innerHTML = "<div class=\"max-w-2xl w-full max-h-[88dvh] flex flex-col rounded-3xl bg-[#12141c] border border-white/15 shadow-2xl overflow-hidden\">"
      + "<div class=\"px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2 bg-[#0e1017]\">"
      + "<h3 class=\"text-sm font-black text-white\">⚡ " + (ar ? "لوحة تحكم v104 الشاملة" : "SAYRØ v104 Control Hub") + "</h3>"
      + "<button type=\"button\" onclick=\"closeV100OwnerHub()\" class=\"w-8 h-8 rounded-full bg-white/10 text-white font-black\">✕</button></div>"
      + "<div class=\"px-3 py-2 border-b border-white/10 flex items-center gap-1.5 overflow-x-auto no-scrollbar\">"
      + tabs.map(([k, lbl]) => "<button type=\"button\" onclick=\"openV100OwnerHub('" + k + "')\" class=\"px-3 py-1.5 rounded-xl text-xs font-extrabold shrink-0 " + (tab === k ? "bg-rose-600 text-white" : "bg-[#0a0b0f] text-zinc-400") + "\">" + lbl + "</button>").join("")
      + "</div><div class=\"flex-1 overflow-y-auto p-4\">" + bodyHtml + "</div></div>";
  };

  window.v100SavePlansConfig = async function () {
    const s = getSt(); if (!s) return;
    s.freeEpisodesLimit = Math.max(0, Math.min(999, parseInt(document.getElementById("v100-free-lim")?.value || "10", 10) || 0));
    const base = typeof getDynamicSubPlans === "function" ? getDynamicSubPlans() : [];
    s.subPlansConfig = base.map((p, i) => {
      const days = Math.max(1, parseInt(document.getElementById("v100-p-days-" + i)?.value || p.days, 10) || p.days);
      const priceSar = Math.max(1, parseFloat(document.getElementById("v100-p-price-" + i)?.value || p.priceSar) || p.priceSar);
      const originalSar = Math.max(priceSar, parseFloat(document.getElementById("v100-p-orig-" + i)?.value || p.originalSar) || priceSar);
      const ar = (document.getElementById("v100-p-ar-" + i)?.value || p.ar || "").trim();
      const badgeAr = (document.getElementById("v100-p-badge-" + i)?.value || p.badgeAr || "").trim();
      const popular = Boolean(document.getElementById("v100-p-pop-" + i)?.checked);
      return Object.assign({}, p, { ar, badgeAr, days, priceSar, originalSar, popular });
    });
    if (typeof saveState === "function") saveState();
    if (typeof scheduleOwnerCatalogSync === "function") scheduleOwnerCatalogSync();
    if (typeof syncOwnerCatalogCloud === "function") await syncOwnerCatalogCloud();
    window.renderV100OwnerHub();
    toast(isAr() ? "✅ تم حفظ ومزامنة الباقات والأسعار للتطبيق وبوت تليجرام!" : "✅ Plans saved & synced!");
  };

  window.v100SaveLiveConfig = async function () {
    const s = getSt(); if (!s) return;
    s.globalBanner = {
      active: Boolean(document.getElementById("v100-gb-on")?.checked),
      textAr: (document.getElementById("v100-gb-ar")?.value || "").trim(),
      textEn: (document.getElementById("v100-gb-en")?.value || "").trim(),
      linkUrl: (document.getElementById("v100-gb-url")?.value || "").trim(),
      tone: document.getElementById("v100-gb-tone")?.value || "crimson",
      updatedAt: Date.now()
    };
    s.maintenanceMode = {
      active: Boolean(document.getElementById("v100-mm-on")?.checked),
      msgAr: (document.getElementById("v100-mm-ar")?.value || "").trim(),
      msgEn: (document.getElementById("v100-mm-en")?.value || "").trim()
    };
    s.featureToggles = {
      comments: Boolean(document.getElementById("v100-ft-comments")?.checked),
      chat: Boolean(document.getElementById("v100-ft-chat")?.checked),
      groups: Boolean(document.getElementById("v100-ft-groups")?.checked),
      arcade: Boolean(document.getElementById("v100-ft-arcade")?.checked)
    };
    const subChk = document.getElementById("v100-ft-subs");
    if (subChk) s.subscriptionsEnabled = Boolean(subChk.checked);
    if (typeof saveState === "function") saveState();
    if (typeof scheduleOwnerCatalogSync === "function") scheduleOwnerCatalogSync();
    if (typeof syncOwnerCatalogCloud === "function") await syncOwnerCatalogCloud();
    if (typeof window.sayroV100ApplyLiveConfig === "function") window.sayroV100ApplyLiveConfig();
    toast(isAr() ? "✅ تم نشر الإعدادات الحية للجميع!" : "✅ Live config published!");
  };

  function injectV104OwnerLauncher() {
    const oldFloating = document.getElementById("v100-owner-hub-launcher");
    const om = document.getElementById("owner-modal");
    const body = document.getElementById("owner-modal-body");
    if (oldFloating && (!body || !body.contains(oldFloating))) oldFloating.remove();
    if (!om || om.classList.contains("hidden") || !body) return;
    const unlocked = Boolean(window.ownerUnlocked) || Boolean(body.querySelector("button[onclick*=\"setOwnerTab\"]"));
    if (!unlocked) return;
    if (document.getElementById("v104-owner-hub-launcher")) return;
    const inner = body.firstElementChild || body;
    const btn = document.createElement("button");
    btn.id = "v104-owner-hub-launcher";
    btn.type = "button";
    btn.onclick = () => window.openV100OwnerHub("servers");
    btn.className = "w-full mb-3 py-3 px-4 rounded-2xl bg-gradient-to-r from-rose-600 via-pink-600 to-violet-600 text-white text-xs sm:text-sm font-black shadow-lg active:scale-[0.99]";
    btn.textContent = isAr()
      ? "⚡ لوحة تحكم v104 الشاملة — السيرفرات الـ 8 • الأسعار والباقات • البلاغات والحظر • الإعلان والصيانة"
      : "⚡ SAYRØ v104 Control Hub — 8 Servers • Plans • Reports & Bans • Banner & Maintenance";
    inner.insertBefore(btn, inner.firstChild);
  }

  // -------------------------------------------------------------------------
  // B. FIXED COMMENT REPORTING (NEVER FAILS SILENTLY)
  // -------------------------------------------------------------------------
  window.submitV100CommentReport = async function () {
    const ctx = window.__v100ReportCtx;
    const f = getFb();
    const ar = isAr();
    if (!ctx) return;
    if (!f || !f.ready || !f.db || !f.fsMod || !f.user || f.user.isAnonymous) {
      toast(ar ? "⚠️ سجّل الدخول بحساب موثّق وتأكد من الاتصال بالإنترنت لإرسال البلاغ" : "⚠️ Sign in and check connection to report", "danger", 6000);
      return;
    }
    const modal = document.getElementById("v100-cmt-report-modal");
    const btn = modal ? modal.querySelector("button[onclick*=\"submitV100CommentReport\"]") : null;
    if (btn) { btn.disabled = true; btn.textContent = ar ? "⏳ جاري الإرسال..." : "⏳ Sending..."; }
    const reason = document.getElementById("v100-crep-reason")?.value || "abuse";
    const me = typeof getActiveUser === "function" ? getActiveUser() : { uid: f.user.uid, name: "Member" };
    const now = Date.now();
    const repId = "crep_" + now + "_" + Math.random().toString(36).slice(2, 6);
    try {
      await f.fsMod.setDoc(f.fsMod.doc(f.db, "errorLogs", repId), {
        id: repId, type: "Comment Report", reason,
        message: "[" + reason + "] " + String((ctx.item && ctx.item.text) || "").slice(0, 260),
        scope: String(ctx.scope || "work"), targetId: String(ctx.targetId || ""),
        commentId: String(ctx.cid || ""), replyId: String(ctx.replyId || ""),
        reportedUid: String((ctx.item && ctx.item.uid) || ""),
        reportedName: String((ctx.item && ctx.item.author) || "User").slice(0, 60),
        reporterUid: f.user.uid,
        reporterName: String((me && me.name) || "Member").slice(0, 60),
        ts: now
      });
      modal?.classList.add("hidden");
      toast(ar ? "✅ تم إرسال بلاغ التعليق لإدارة سايرو بنجاح!" : "✅ Comment report sent!");
    } catch (err) {
      toast((ar ? "❌ تعذر إرسال البلاغ: " : "❌ Report failed: ") + ((err && (err.code || err.message)) || "error"), "danger", 6500);
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = "🚩 " + (ar ? "إرسال البلاغ للإدارة" : "Send Report"); }
    }
  };

  // -------------------------------------------------------------------------
  // C. FIXED & UPGRADED ONLINE GROUP ARCADE (24+ QUESTIONS + INSTANT UI)
  // -------------------------------------------------------------------------
  const V104_ARCADE_BANK = [
    { cat: "anime", q: { ar: "ما اسم السيف الأول لزورو في ون بيس؟", en: "Zoro’s first white sword?" }, opts: [{ ar: "وادو إيتشيمونجي", en: "Wado Ichimonji" }, { ar: "إنما", en: "Enma" }, { ar: "شوسوي", en: "Shusui" }, { ar: "كيتيتسو", en: "Kitetsu" }], ans: 0 },
    { cat: "anime", q: { ar: "من مؤلف مانجا هجوم العمالقة؟", en: "Creator of Attack on Titan?" }, opts: [{ ar: "هاجيمي إيساياما", en: "Hajime Isayama" }, { ar: "إييتشيرو أودا", en: "Eiichiro Oda" }, { ar: "غيجي أكوتامي", en: "Gege Akutami" }, { ar: "تايت كوبو", en: "Tite Kubo" }], ans: 0 },
    { cat: "anime", q: { ar: "كم عدد كرات التنين في دراغون بول؟", en: "How many Dragon Balls?" }, opts: [{ ar: "5", en: "5" }, { ar: "7", en: "7" }, { ar: "9", en: "9" }, { ar: "12", en: "12" }], ans: 1 },
    { cat: "anime", q: { ar: "ما اسم توسيع مجال غوجو ساتورو؟", en: "Gojo Satoru’s Domain Expansion?" }, opts: [{ ar: "المعبد الخبيث", en: "Malevolent Shrine" }, { ar: "الفراغ اللامحدود", en: "Unlimited Void" }, { ar: "حديقة الظلال", en: "Chimera Shadow Garden" }, { ar: "التابوت الحديدي", en: "Coffin of Iron" }], ans: 1 },
    { cat: "anime", q: { ar: "ما اسم الشينيغامي المرافق للايت في ديث نوت؟", en: "Light’s Shinigami in Death Note?" }, opts: [{ ar: "ريم", en: "Rem" }, { ar: "ريوك", en: "Ryuk" }, { ar: "جيروس", en: "Gelus" }, { ar: "سيدو", en: "Sidoh" }], ans: 1 },
    { cat: "anime", q: { ar: "من بطل مانهوا سولو ليفلينغ؟", en: "Lead of Solo Leveling?" }, opts: [{ ar: "سونغ جين وو", en: "Sung Jinwoo" }, { ar: "كيم دوكجا", en: "Kim Dokja" }, { ar: "بام", en: "Bam" }, { ar: "آرثر ليوين", en: "Arthur Leywin" }], ans: 0 },
    { cat: "anime", q: { ar: "ما اسم سيف غاتس العملاق في بيرسيرك؟", en: "Name of Guts’ giant sword?" }, opts: [{ ar: "قاتل التنانين", en: "Dragonslayer" }, { ar: "زانغيتسو", en: "Zangetsu" }, { ar: "إكسكاليبر", en: "Excalibur" }, { ar: "موراساما", en: "Muramasa" }], ans: 0 },
    { cat: "anime", q: { ar: "من الشرير الرئيسي في أنمي مونستر؟", en: "Main villain of Monster?" }, opts: [{ ar: "يوهان ليبرت", en: "Johan Liebert" }, { ar: "تينما", en: "Tenma" }, { ar: "غريمر", en: "Grimmer" }, { ar: "رونج", en: "Lunge" }], ans: 0 },
    { cat: "anime", q: { ar: "من أفضل صديق لغون في القناص؟", en: "Gon’s best friend in HxH?" }, opts: [{ ar: "كورابيكا", en: "Kurapika" }, { ar: "كيلوا", en: "Killua" }, { ar: "هيسوكا", en: "Hisoka" }, { ar: "ليوريو", en: "Leorio" }], ans: 1 },
    { cat: "anime", q: { ar: "ما اسم الكلب الشيطاني لدينجي في رجل المنشار؟", en: "Denji’s chainsaw devil dog?" }, opts: [{ ar: "بوتشيتا", en: "Pochita" }, { ar: "ماكيما", en: "Makima" }, { ar: "باور", en: "Power" }, { ar: "آكي", en: "Aki" }], ans: 0 },
    { cat: "anime", q: { ar: "ما اسم الاستوديو المنتج لأنمي هجوم العمالقة الموسم الأخير؟", en: "Studio behind AoT Final Season?" }, opts: [{ ar: "MAPPA", en: "MAPPA" }, { ar: "Madhouse", en: "Madhouse" }, { ar: "Bones", en: "Bones" }, { ar: "Toei", en: "Toei" }], ans: 0 },
    { cat: "anime", q: { ar: "في الخيميائي الفولاذي، ما اسم شقيق إدوارد؟", en: "Edward’s brother in FMA?" }, opts: [{ ar: "ألفونس", en: "Alphonse" }, { ar: "روي", en: "Roy" }, { ar: "سكار", en: "Scar" }, { ar: "هوهنهايم", en: "Hohenheim" }], ans: 0 },
    { cat: "general", q: { ar: "ما هو أكبر كوكب في المجموعة الشمسية؟", en: "Largest planet in the solar system?" }, opts: [{ ar: "زحل", en: "Saturn" }, { ar: "المشتري", en: "Jupiter" }, { ar: "المريخ", en: "Mars" }, { ar: "نبتون", en: "Neptune" }], ans: 1 },
    { cat: "general", q: { ar: "كم عدد قارات العالم؟", en: "Number of continents on Earth?" }, opts: [{ ar: "5", en: "5" }, { ar: "6", en: "6" }, { ar: "7", en: "7" }, { ar: "8", en: "8" }], ans: 2 },
    { cat: "general", q: { ar: "ما عاصمة اليابان؟", en: "Capital of Japan?" }, opts: [{ ar: "كيوتو", en: "Kyoto" }, { ar: "أوساكا", en: "Osaka" }, { ar: "طوكيو", en: "Tokyo" }, { ar: "سابورو", en: "Sapporo" }], ans: 2 },
    { cat: "general", q: { ar: "ما أسرع حيوان بري في العالم؟", en: "Fastest land animal?" }, opts: [{ ar: "الأسد", en: "Lion" }, { ar: "الفهد", en: "Cheetah" }, { ar: "الغزال", en: "Gazelle" }, { ar: "الحصان", en: "Horse" }], ans: 1 },
    { cat: "general", q: { ar: "كم عدد ألوان قوس قزح؟", en: "How many colors in a rainbow?" }, opts: [{ ar: "5", en: "5" }, { ar: "6", en: "6" }, { ar: "7", en: "7" }, { ar: "9", en: "9" }], ans: 2 },
    { cat: "riddles", q: { ar: "شيء كلما أخذت منه كبر، فما هو؟", en: "Gets bigger the more you take?" }, opts: [{ ar: "الحفرة", en: "A hole" }, { ar: "الظل", en: "A shadow" }, { ar: "العمر", en: "Age" }, { ar: "البحر", en: "The sea" }], ans: 0 },
    { cat: "riddles", q: { ar: "له أسنان ولا يعض، فما هو؟", en: "Has teeth but cannot bite?" }, opts: [{ ar: "المشط", en: "A comb" }, { ar: "المقص", en: "Scissors" }, { ar: "الساعة", en: "A clock" }, { ar: "الباب", en: "A door" }], ans: 0 },
    { cat: "riddles", q: { ar: "يمشي بلا أرجل ويبكي بلا عيون؟", en: "Walks without legs, cries without eyes?" }, opts: [{ ar: "السحاب", en: "Cloud" }, { ar: "الريح", en: "Wind" }, { ar: "النهر", en: "River" }, { ar: "الظل", en: "Shadow" }], ans: 0 },
    { cat: "party", q: { ar: "لو خيروك: تعيش في عالم ون بيس أم عالم ناروتو؟", en: "Live in One Piece or Naruto?" }, opts: [{ ar: "عالم ون بيس 🏴‍☠️", en: "One Piece 🏴‍☠️" }, { ar: "عالم ناروتو 🍥", en: "Naruto 🍥" }], ans: -1 },
    { cat: "party", q: { ar: "مين أكثر شخص في المجموعة يسهر للفجر على أنمي؟", en: "Who binges anime until dawn?" }, opts: [{ ar: "أنا أكيد 😂", en: "Definitely me 😂" }, { ar: "مؤسس المجموعة 👑", en: "Group Founder 👑" }, { ar: "أول شخص يجاوب ⚡", en: "First to answer ⚡" }, { ar: "كلنا سوا 🔥", en: "All of us 🔥" }], ans: -1 },
    { cat: "party", q: { ar: "أفضل وقت لمشاهدة الأنمي بالنسبة لك؟", en: "Best time to watch anime?" }, opts: [{ ar: "آخر الليل 🌙", en: "Late night 🌙" }, { ar: "العصر ☀️", en: "Afternoon ☀️" }, { ar: "مع الأكل 🍜", en: "With food 🍜" }, { ar: "في أي وقت 🔥", en: "Anytime 🔥" }], ans: -1 },
    { cat: "party", q: { ar: "تفضل المانجا أم الأنمي أكثر؟", en: "Prefer Manga or Anime?" }, opts: [{ ar: "الأنمي 🎬", en: "Anime 🎬" }, { ar: "المانجا والمانهوا 📖", en: "Manga & Manhwa 📖" }, { ar: "الاثنين سوا 🔥", en: "Both 🔥" }], ans: -1 }
  ];

  function assignTeam(uid) {
    let h = 0; const s = String(uid || "");
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return Math.abs(h) % 2 === 0 ? "red" : "blue";
  }

  window.startV100GroupGame = async function (groupId, gameType) {
    const st = getSt(); const f = getFb(); const ar = isAr();
    if (!groupId || !st) return;
    const mode = document.getElementById("v100-arc-mode")?.value || "ffa";
    document.getElementById("v100-arcade-picker")?.classList.add("hidden");
    let item = null;
    if (gameType === "cover" || gameType === "duel") {
      const pool = typeof getAllManga === "function" ? getAllManga().filter(w => w && w.title && w.coverUrl) : [];
      const picks = pool.slice().sort(() => Math.random() - 0.5).slice(0, 4);
      if (picks.length >= 2 && gameType === "duel") {
        const a = picks[0], b = picks[1];
        const sa = Number(a.malScore || 7.5), sb = Number(b.malScore || 7.5);
        item = { q: { ar: "أيهما أعلى تقييماً في MAL؟", en: "Higher MAL rating?" }, opts: [{ ar: a.title.ar || a.title.en, en: a.title.en || a.title.ar }, { ar: b.title.ar || b.title.en, en: b.title.en || b.title.ar }], ans: sa >= sb ? 0 : 1 };
      } else if (picks.length >= 4) {
        const tgt = picks[0];
        item = { coverUrl: tgt.coverUrl, q: { ar: "خمّن اسم العمل من الغلاف المموّه!", en: "Guess the title from the blurred cover!" }, opts: picks.map(w => ({ ar: w.title.ar || w.title.en, en: w.title.en || w.title.ar })), ans: 0 };
      }
    }
    if (!item) {
      const filtered = gameType === "party" ? V104_ARCADE_BANK.filter(x => x.cat === "party") : V104_ARCADE_BANK.filter(x => x.cat !== "party");
      item = filtered[Math.floor(Math.random() * filtered.length)] || V104_ARCADE_BANK[0];
    }
    const myUid = (f && f.user && f.user.uid) || (typeof getCurrentUid === "function" ? getCurrentUid() : "local");
    const activeGame = {
      active: true, id: "gm_" + Date.now(), type: gameType, mode, hostUid: myUid,
      startedAt: Date.now(), question: item.q, options: item.opts, correctIdx: item.ans,
      coverUrl: item.coverUrl || "", answers: {}, teams: {}
    };
    if (st.groups && st.groups[groupId]) {
      st.groups[groupId].activeGame = activeGame;
      const slot = document.getElementById("v100-arcade-slot");
      if (slot) slot.innerHTML = window.renderV100GroupArcadeCardHTML(groupId, st.groups[groupId]);
    }
    if (f && f.ready && f.db && f.fsMod && f.user) {
      try {
        await f.fsMod.updateDoc(f.fsMod.doc(f.db, "groups", groupId), { activeGame, updatedAt: Date.now() });
        toast(ar ? "🎮 بدأت الجولة! جاوب بسرعة!" : "🎮 Round started! Answer fast!");
      } catch (err) {
        toast((ar ? "⚠️ تعذرت مزامنة اللعبة (" : "⚠️ Game sync error (") + ((err && (err.code || err.message)) || "error") + ")", "danger", 6000);
      }
    }
  };

  window.submitV100ArcadeAnswer = async function (groupId, optIdx, teamChoice) {
    const st = getSt(); const f = getFb();
    if (!groupId || !st || !st.groups || !st.groups[groupId] || !st.groups[groupId].activeGame) return;
    const ag = st.groups[groupId].activeGame;
    const me = typeof getActiveUser === "function" ? getActiveUser() : { uid: (f && f.user && f.user.uid) || "local", name: "Player" };
    const myUid = me.uid || "local";
    const team = teamChoice || assignTeam(myUid);
    const ansObj = { uid: myUid, name: me.name || "Player", optIdx: Number(optIdx), team, ts: Date.now() };
    if (!ag.answers) ag.answers = {};
    ag.answers[myUid] = ansObj;
    const slot = document.getElementById("v100-arcade-slot");
    if (slot) slot.innerHTML = window.renderV100GroupArcadeCardHTML(groupId, st.groups[groupId]);
    const isCorrect = ag.correctIdx >= 0 && Number(optIdx) === Number(ag.correctIdx);
    if (typeof window.v100AddBonusXp === "function") {
      window.v100AddBonusXp(isCorrect ? 25 : 10, isCorrect ? "🏆 إجابة صحيحة في ألعاب المجموعة!" : "🎮 مشاركة في ألعاب المجموعة", isCorrect ? "🏆 Correct Arcade Answer!" : "🎮 Group Arcade Play");
    }
    if (f && f.ready && f.db && f.fsMod && f.user) {
      try { await f.fsMod.updateDoc(f.fsMod.doc(f.db, "groups", groupId), { ["activeGame.answers." + myUid]: ansObj }); } catch (e) {}
    }
  };

  window.endV100GroupGame = async function (groupId) {
    const st = getSt(); const f = getFb();
    if (st && st.groups && st.groups[groupId] && st.groups[groupId].activeGame) {
      st.groups[groupId].activeGame.active = false;
      const slot = document.getElementById("v100-arcade-slot");
      if (slot) slot.innerHTML = "";
    }
    if (f && f.ready && f.db && f.fsMod) {
      try { await f.fsMod.updateDoc(f.fsMod.doc(f.db, "groups", groupId), { "activeGame.active": false, updatedAt: Date.now() }); } catch (e) {}
    }
  };

  window.renderV100GroupArcadeCardHTML = function (groupId, g) {
    if (!g || !g.activeGame || !g.activeGame.active) return "";
    const ag = g.activeGame; const f = getFb(); const ar = isAr();
    const myUid = (f && f.user && f.user.uid) || (typeof getCurrentUid === "function" ? getCurrentUid() : "local");
    const answers = ag.answers || {};
    const myAns = answers[myUid];
    const ansList = Object.values(answers).filter(Boolean).sort((a, b) => Number(a.ts || 0) - Number(b.ts || 0));
    const qText = ar ? (ag.question?.ar || ag.question?.en || "") : (ag.question?.en || ag.question?.ar || "");
    let teamHtml = "";
    if (ag.mode === "teams") {
      const red = ansList.filter(a => a.team === "red" && (ag.correctIdx < 0 || a.optIdx === ag.correctIdx)).length;
      const blue = ansList.filter(a => a.team === "blue" && (ag.correctIdx < 0 || a.optIdx === ag.correctIdx)).length;
      teamHtml = "<div class=\"flex items-center justify-center gap-3 text-[11px] font-black\"><span class=\"px-2 py-0.5 rounded bg-rose-500/20 text-rose-300\">🔴 الأحمر: " + red + "</span><span class=\"px-2 py-0.5 rounded bg-sky-500/20 text-sky-300\">🔵 الأزرق: " + blue + "</span></div>";
    }
    const winners = ag.correctIdx >= 0 ? ansList.filter(a => a.optIdx === ag.correctIdx) : [];
    const winnerHtml = (myAns && winners.length) ? "<div class=\"text-[11px] text-emerald-300 font-bold\">⚡ " + (ar ? "الأسرع صحيحاً: " : "Fastest correct: ") + escH(winners[0].name || "Player") + "</div>" : "";
    return "<div class=\"v100-arcade-box p-3.5 space-y-2.5 text-xs\">"
      + "<div class=\"flex items-center justify-between gap-2\"><span class=\"font-black text-white\">🎮 " + (ar ? "جولة أونلاين نشطة" : "Live Arcade") + " (" + ansList.length + ")</span>"
      + "<div class=\"flex gap-1.5\"><button type=\"button\" onclick=\"openV100GroupArcade('" + escH(groupId) + "')\" class=\"px-2.5 py-1 rounded-lg bg-white/10 text-white font-bold\">↻ " + (ar ? "سؤال / جولة جديدة" : "New") + "</button>"
      + "<button type=\"button\" onclick=\"endV100GroupGame('" + escH(groupId) + "')\" class=\"px-2 py-1 rounded-lg bg-rose-500/20 text-rose-300 font-bold\">✕</button></div></div>"
      + teamHtml + winnerHtml
      + (ag.coverUrl ? "<div class=\"flex justify-center\"><img src=\"" + escH(ag.coverUrl) + "\" class=\"w-24 aspect-[5/7] rounded-xl object-cover border border-white/15\" style=\"filter:blur(" + (myAns ? "0px" : "10px") + ")\" /></div>" : "")
      + "<p class=\"font-extrabold text-sm text-white\">" + escH(qText) + "</p>"
      + "<div class=\"grid grid-cols-2 gap-2\">"
      + (ag.options || []).map((opt, idx) => {
          const lbl = ar ? (opt.ar || opt.en) : (opt.en || opt.ar);
          const votes = ansList.filter(a => a.optIdx === idx).length;
          const isMine = myAns && myAns.optIdx === idx;
          const isRight = myAns && ag.correctIdx >= 0 && ag.correctIdx === idx;
          return "<button type=\"button\" " + (myAns ? "disabled" : "") + " onclick=\"submitV100ArcadeAnswer('" + escH(groupId) + "'," + idx + ")\" class=\"p-2.5 rounded-xl border text-start font-bold transition " + (isRight ? "bg-emerald-500/25 border-emerald-400 text-emerald-100" : (isMine ? "bg-rose-500/25 border-rose-400 text-white" : "bg-[#0a0b0f]/90 border-white/10 text-zinc-200 hover:border-white/30")) + "\"><span>" + escH(lbl) + "</span>" + (myAns ? " <span class=\"font-latin text-[10px] opacity-80\">(" + votes + ")</span>" : "") + "</button>";
        }).join("")
      + "</div></div>";
  };

  // -------------------------------------------------------------------------
  // D. DAILY GUESS ENDLESS MODE (♾️ الوضع اللانهائي)
  // -------------------------------------------------------------------------
  let v104EndlessSess = null;

  function modeBarHtml(active) {
    const ar = isAr();
    return "<div class=\"grid grid-cols-3 gap-1.5 p-1 rounded-2xl bg-[#0a0b0f] border border-white/10 mb-3 text-[11px]\">"
      + "<button type=\"button\" onclick=\"openDailyGuessModal('daily')\" class=\"py-1.5 rounded-xl font-extrabold " + (active === "daily" ? "bg-rose-600 text-white" : "text-zinc-400") + "\">🎯 " + (ar ? "التحدي اليومي" : "Daily") + "</button>"
      + "<button type=\"button\" onclick=\"startEndlessGuessRound()\" class=\"py-1.5 rounded-xl font-extrabold " + (active === "endless" ? "bg-violet-600 text-white" : "text-zinc-400") + "\">♾️ " + (ar ? "الوضع اللانهائي" : "Endless") + "</button>"
      + "<button type=\"button\" onclick=\"startPracticeGuessRound(false)\" class=\"py-1.5 rounded-xl font-extrabold " + (active === "practice" ? "bg-emerald-600 text-white" : "text-zinc-400") + "\">🎮 " + (ar ? "تدريبي" : "Practice") + "</button>"
      + "</div>";
  }

  window.startEndlessGuessRound = function () {
    const st = getSt();
    const pool = typeof getAllManga === "function" ? getAllManga().filter(w => w && w.id) : [];
    if (!pool.length) return;
    if (st && !st.dailyGuess) st.dailyGuess = { streak: 0, bestStreak: 0, wins: 0, history: {}, endlessStreak: 0, endlessBest: 0 };
    const pick = pool[Math.floor(Math.random() * pool.length)];
    v104EndlessSess = { targetId: pick.id, guesses: [], status: "playing" };
    renderEndlessUI();
  };

  window.v104EndlessPick = function (workId) {
    const st = getSt(); if (!v104EndlessSess || v104EndlessSess.status !== "playing") return;
    if (v104EndlessSess.guesses.includes(workId)) return;
    v104EndlessSess.guesses.push(workId);
    if (workId === v104EndlessSess.targetId) {
      v104EndlessSess.status = "won";
      st.dailyGuess.endlessStreak = Number(st.dailyGuess.endlessStreak || 0) + 1;
      st.dailyGuess.endlessBest = Math.max(Number(st.dailyGuess.endlessBest || 0), st.dailyGuess.endlessStreak);
      if (typeof window.v100AddBonusXp === "function") window.v100AddBonusXp(15, "♾️ فوز في الوضع اللانهائي!", "♾️ Endless Win!");
    } else if (v104EndlessSess.guesses.length >= 5) {
      v104EndlessSess.status = "lost";
      st.dailyGuess.endlessStreak = 0;
      if (typeof saveState === "function") saveState();
    }
    renderEndlessUI();
  };

  window.v104EndlessSearch = function (val) {
    const box = document.getElementById("v104-eg-ac"); if (!box) return;
    const q = String(val || "").trim(); if (!q) { box.classList.add("hidden"); box.innerHTML = ""; return; }
    const tried = new Set((v104EndlessSess && v104EndlessSess.guesses) || []);
    const matches = typeof getAllManga === "function" ? getAllManga().filter(w => !tried.has(w.id) && typeof smartMatches === "function" && smartMatches(w, q)).slice(0, 7) : [];
    box.classList.remove("hidden");
    box.innerHTML = matches.length ? matches.map(w => "<button type=\"button\" data-id=\"" + escH(w.id) + "\" onclick=\"v104EndlessPick(this.dataset.id)\" class=\"w-full px-3 py-2 hover:bg-white/10 text-start text-xs font-bold text-white block\">" + escH(typeof loc === "function" ? loc(w.title) : w.id) + "</button>").join("") : "<p class=\"p-2 text-xs text-zinc-500\">لا توجد نتائج</p>";
  };

  function renderEndlessUI() {
    const body = document.getElementById("daily-guess-body");
    const st = getSt(); if (!body || !v104EndlessSess) return;
    const ar = isAr();
    const all = typeof getAllManga === "function" ? getAllManga() : [];
    const tgt = all.find(w => w.id === v104EndlessSess.targetId) || all[0];
    if (!tgt) return;
    const tries = v104EndlessSess.guesses.length;
    const fin = v104EndlessSess.status !== "playing";
    const blur = fin ? 0 : [15, 10, 6, 2.5, 0.8][Math.min(4, tries)];
    const curS = Number((st && st.dailyGuess && st.dailyGuess.endlessStreak) || 0);
    const bestS = Number((st && st.dailyGuess && st.dailyGuess.endlessBest) || 0);
    body.innerHTML = modeBarHtml("endless")
      + "<div class=\"p-2.5 rounded-xl bg-violet-500/15 border border-violet-400/35 flex items-center justify-between text-xs font-extrabold text-violet-200 mb-3\"><span>♾️ " + (ar ? "السلسلة: " + curS + " 🔥" : "Streak: " + curS + " 🔥") + "</span><span>🏆 " + (ar ? "الأفضل: " + bestS : "Best: " + bestS) + "</span></div>"
      + "<div class=\"flex items-center gap-3.5 mb-3\"><div class=\"w-24 aspect-[5/7] rounded-2xl overflow-hidden border border-white/15 bg-[#12141c] shrink-0\"><img src=\"" + escH(tgt.coverUrl || "") + "\" class=\"w-full h-full object-cover\" style=\"filter:blur(" + blur + "px)\" /></div>"
      + "<div class=\"text-xs text-zinc-300 space-y-1\"><div>★ " + escH(tgt.malScore || "") + " • " + escH(tgt.year || "") + "</div><div>" + (ar ? "المحاولات: " + tries + " / 5" : "Tries: " + tries + "/5") + "</div></div></div>"
      + (fin ? ("<div class=\"p-4 rounded-2xl bg-[#0e1017] border border-white/15 text-center space-y-2.5\"><p class=\"font-black text-white text-sm\">" + (v104EndlessSess.status === "won" ? "🎉 إجابة صحيحة! " : "❌ الإجابة: ") + escH(typeof loc === "function" ? loc(tgt.title) : tgt.id) + "</p><button type=\"button\" onclick=\"startEndlessGuessRound()\" class=\"w-full py-2.5 rounded-xl bg-violet-600 text-white text-xs font-black\">➡️ " + (ar ? "الجولة التالية في اللانهائي" : "Next Endless Round") + "</button></div>")
             : ("<div class=\"space-y-1.5\"><input type=\"text\" oninput=\"v104EndlessSearch(this.value)\" placeholder=\"" + (ar ? "اكتب اسم العمل لتخمينه..." : "Type title to guess...") + "\" class=\"w-full bg-[#0a0b0f] border border-white/15 rounded-xl px-3.5 py-2.5 text-xs text-white\" /><div id=\"v104-eg-ac\" class=\"hidden rounded-xl bg-[#12141c] border border-white/15 max-h-48 overflow-y-auto\"></div></div>"));
  }

  if (typeof window.renderDailyGuessModal === "function" && !window.renderDailyGuessModal.__v104Wrapped) {
    const origDg = window.renderDailyGuessModal;
    window.renderDailyGuessModal = function () {
      const res = origDg.apply(this, arguments);
      const body = document.getElementById("daily-guess-body");
      if (body) body.insertAdjacentHTML("afterbegin", modeBarHtml(typeof dgMode !== "undefined" && dgMode === "practice" ? "practice" : "daily"));
      return res;
    };
    window.renderDailyGuessModal.__v104Wrapped = true;
  }

  // -------------------------------------------------------------------------
  // E. OBSERVER & SAFE BOOTSTRAP
  // -------------------------------------------------------------------------
  const omBodyEl = document.getElementById("owner-modal-body");
  if (omBodyEl && typeof MutationObserver !== "undefined") {
    new MutationObserver(() => injectV104OwnerLauncher()).observe(omBodyEl, { childList: true, subtree: true });
  }
  if (typeof MutationObserver !== "undefined") {
    const omEl = document.getElementById("owner-modal");
    if (omEl) new MutationObserver(() => injectV104OwnerLauncher()).observe(omEl, { attributes: true, attributeFilter: ["class"] });
  }

  window.addEventListener("load", () => {
    liftToastContainer();
    setTimeout(() => {
      liftToastContainer();
      try { if (typeof window.sayroV100ApplyLiveConfig === "function") window.sayroV100ApplyLiveConfig(); } catch (e) {}
      try { if (typeof window.v100ClaimDailyLogin === "function") window.v100ClaimDailyLogin(); } catch (e) {}
      try { if (typeof window.v100CheckMyBanStatus === "function") window.v100CheckMyBanStatus(); } catch (e) {}
      injectV104OwnerLauncher();
    }, 1000);
  });
})();
