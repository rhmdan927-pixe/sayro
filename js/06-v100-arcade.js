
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


/* === SAYRØ v106 MASTER ENGINE START === */
(() => {
  'use strict';

  /* --- 1. 8-Tier Ranks & Fixed Once-Per-Day Login Reward --- */
  const V100_RANKS = [
    { tier: 1, minXp: 0,    nextXp: 150,  ar: 'مبتدئ سايرو',    en: 'SAYRØ Novice',   icon: '🌱', frame: 'ring-2 ring-emerald-500/40' },
    { tier: 2, minXp: 150,  nextXp: 400,  ar: 'مستكشف',         en: 'Explorer',       icon: '⚡', frame: 'ring-2 ring-sky-400/55 shadow-[0_0_14px_rgba(56,189,248,0.28)]' },
    { tier: 3, minXp: 400,  nextXp: 800,  ar: 'حارس الأرشيف',   en: 'Archive Keeper', icon: '🛡️', frame: 'ring-2 ring-indigo-400/60 shadow-[0_0_16px_rgba(129,140,248,0.32)]' },
    { tier: 4, minXp: 800,  nextXp: 1400, ar: 'سيد الفصول',     en: 'Chapter Master', icon: '🔮', frame: 'ring-2 ring-violet-400/70 shadow-[0_0_18px_rgba(167,139,250,0.38)]' },
    { tier: 5, minXp: 1400, nextXp: 2200, ar: 'قائد الساحة',    en: 'Arena Captain',  icon: '🔥', frame: 'ring-2 ring-orange-400/75 shadow-[0_0_20px_rgba(251,146,60,0.42)]' },
    { tier: 6, minXp: 2200, nextXp: 3500, ar: 'إمبراطور الأنمي', en: 'Anime Emperor',  icon: '⚔️', frame: 'ring-2 ring-rose-500/80 shadow-[0_0_22px_rgba(244,63,94,0.45)]' },
    { tier: 7, minXp: 3500, nextXp: 5000, ar: 'أسطورة كونية',   en: 'Cosmic Legend',  icon: '🌌', frame: 'ring-2 ring-fuchsia-400/85 shadow-[0_0_26px_rgba(232,121,249,0.5)]' },
    { tier: 8, minXp: 5000, nextXp: 5000, ar: 'خالد سايرو',     en: 'SAYRØ Immortal', icon: '👑', frame: 'ring-2 ring-amber-400 shadow-[0_0_28px_rgba(251,191,36,0.6)]' }
  ];

  function getV100RankByXp(xp) {
    const val = Math.max(0, Number(xp) || 0);
    let idx = 0;
    for (let i = 0; i < V100_RANKS.length; i++) if (val >= V100_RANKS[i].minXp) idx = i;
    return { cur: V100_RANKS[idx], next: V100_RANKS[idx + 1] || null };
  }

  function v100AddBonusXp(amount, reasonAr, reasonEn) {
    const pts = Number(amount || 0);
    if (!pts || typeof state === 'undefined') return;
    if (!state.userProfile) state.userProfile = {};
    state.userProfile.bonusXp = Math.max(0, Number(state.userProfile.bonusXp || 0) + pts);
    if (typeof saveState === 'function') saveState();
    if (typeof syncUserCloudProfile === 'function') syncUserCloudProfile();
    if (typeof showToast === 'function' && (reasonAr || reasonEn)) {
      showToast('✨ +' + pts + ' XP — ' + (state.lang === 'ar' ? reasonAr : (reasonEn || reasonAr)));
    }
  }

  function v100ClaimDailyLogin() {
    if (typeof isVerifiedMember === 'function' && !isVerifiedMember()) return false;
    const d = new Date();
    const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    try {
      if (localStorage.getItem('sayro_v106_daily_login_date') === today) return false;
      localStorage.setItem('sayro_v106_daily_login_date', today);
      if (typeof state !== 'undefined') {
        if (!state.v100Quests || typeof state.v100Quests !== 'object') state.v100Quests = {};
        state.v100Quests.lastLoginDate = today;
        state.v100Quests.loginStreak = Number(state.v100Quests.loginStreak || 0) + 1;
        if (typeof saveState === 'function') saveState();
      }
      v100AddBonusXp(15, 'مكافأة الدخول اليومي', 'Daily Check-in Reward');
      return true;
    } catch {
      return false;
    }
  }

  function getDynamicFreeEpisodesLimit() {
    if (typeof state !== 'undefined' && typeof state.freeEpisodesLimit === 'number' && state.freeEpisodesLimit >= 0 && state.freeEpisodesLimit <= 200) {
      return state.freeEpisodesLimit;
    }
    return 10;
  }

  /* --- 2. Live Config UI (Top Banner after #main-header, Popup Modal, Opaque Maintenance) --- */
  function sayroV100ApplyLiveConfig() {
    if (typeof state === 'undefined') return;
    const isAr = state.lang === 'ar';

    // Global Top Banner immediately AFTER #main-header
    let bEl = document.getElementById('v100-global-banner');
    const gb = state.globalBanner || {};
    const gbTxt = (isAr ? (gb.ar || gb.en) : (gb.en || gb.ar)) || '';
    if (gb.enabled && gbTxt.trim()) {
      if (!bEl) {
        bEl = document.createElement('div');
        bEl.id = 'v100-global-banner';
        const mainHeader = document.getElementById('main-header');
        if (mainHeader) mainHeader.insertAdjacentElement('afterend', bEl);
        else document.body.prepend(bEl);
      }
      const tone = gb.tone === 'amber' ? 'background:linear-gradient(90deg,#78350f,#b45309);color:#fef3c7;'
        : (gb.tone === 'emerald' ? 'background:linear-gradient(90deg,#064e3b,#047857);color:#d1fae5;'
        : 'background:linear-gradient(90deg,#881337,#e11d48);color:#fff;');
      const lnk = gb.link ? '<a href="' + escapeHTML(sanitizeURL(gb.link)) + '" target="_blank" rel="noopener" style="margin-inline-start:10px;padding:3px 10px;border-radius:999px;background:rgba(0,0,0,0.3);color:#fff;font-size:11px;font-weight:800;text-decoration:none;">' + (isAr ? 'فتح ↗' : 'Open ↗') + '</a>' : '';
      bEl.setAttribute('style', tone + 'padding:8px 14px;text-align:center;font-size:12.5px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px;');
      bEl.innerHTML = '<span>📢 ' + escapeHTML(gbTxt) + '</span>' + lnk;
    } else if (bEl) {
      bEl.remove();
    }

    // Popup Announcement Modal (#v100-popup-modal)
    const pb = state.popupBanner || {};
    const pTitle = (isAr ? (pb.titleAr || pb.titleEn) : (pb.titleEn || pb.titleAr)) || '';
    const pBody = (isAr ? (pb.bodyAr || pb.bodyEn) : (pb.bodyEn || pb.bodyAr)) || '';
    const pKey = 'sayro_v106_popup_dismissed_' + String(pb.updatedAt || pTitle || pBody || '');
    let pEl = document.getElementById('v100-popup-modal');
    if (pb.enabled && (pTitle || pBody) && !sessionStorage.getItem(pKey)) {
      if (!pEl) {
        pEl = document.createElement('div');
        pEl.id = 'v100-popup-modal';
        document.body.appendChild(pEl);
      }
      const img = pb.imageUrl ? sanitizeURL(pb.imageUrl) : '';
      const cta = pb.ctaUrl ? sanitizeURL(pb.ctaUrl) : '';
      const ctaLbl = (pb.ctaText || '').trim() || (isAr ? 'فتح الرابط ↗' : 'Open ↗');
      pEl.innerHTML = '<div class="v106-pop" style="max-width:420px;width:100%;background:#12141c;border:1px solid rgba(255,255,255,0.16);border-radius:24px;overflow:hidden;box-shadow:0 28px 70px rgba(0,0,0,0.85);">'
        + (img ? '<img src="' + escapeHTML(img) + '" alt="" style="width:100%;max-height:190px;object-fit:cover;display:block;" />' : '')
        + '<div style="padding:20px;text-align:center;"><h3 style="margin:0 0 8px;font-size:17px;font-weight:900;color:#fff;">' + escapeHTML(pTitle || 'إعلان سايرو') + '</h3>'
        + '<p style="margin:0 0 16px;font-size:13px;color:#d4d4d8;line-height:1.65;white-space:pre-wrap;">' + escapeHTML(pBody) + '</p>'
        + '<div style="display:flex;gap:8px;">'
        + (cta ? '<a href="' + escapeHTML(cta) + '" target="_blank" rel="noopener" style="flex:1;padding:10px;border-radius:12px;background:#e11d48;color:#fff;font-size:12.5px;font-weight:800;text-decoration:none;">' + escapeHTML(ctaLbl) + '</a>' : '')
        + '<button type="button" onclick="sessionStorage.setItem(\'' + escapeHTML(pKey) + '\',\'1\');document.getElementById(\'v100-popup-modal\').remove();" style="flex:1;padding:10px;border-radius:12px;background:#1f2332;border:1px solid rgba(255,255,255,0.14);color:#e4e4e7;font-size:12.5px;font-weight:800;cursor:pointer;">' + (isAr ? 'حسناً' : 'OK') + '</button>'
        + '</div></div></div>';
    } else if (pEl) {
      pEl.remove();
    }

    // Maintenance Mode Overlay (#v100-maintenance-overlay)
    const mm = state.maintenanceMode || {};
    const isOwn = (typeof isCloudOwner === 'function' && isCloudOwner()) || (typeof ownerUnlocked !== 'undefined' && ownerUnlocked);
    let mEl = document.getElementById('v100-maintenance-overlay');
    if (mm.enabled && !isOwn) {
      if (!mEl) {
        mEl = document.createElement('div');
        mEl.id = 'v100-maintenance-overlay';
        document.body.appendChild(mEl);
      }
      const msg = isAr ? (mm.ar || 'المنصة في وضع الصيانة المجدولة، نعود قريباً!') : (mm.en || 'Scheduled maintenance in progress. Back soon!');
      mEl.innerHTML = '<div class="v106-pop" style="max-width:420px;width:100%;background:#12141c;border:1px solid rgba(255,255,255,0.14);border-radius:26px;padding:28px 22px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,0.85);">'
        + '<div style="font-size:44px;margin-bottom:10px;">🛠️</div>'
        + '<h2 style="margin:0 0 8px;font-size:20px;font-weight:900;color:#fff;">' + (isAr ? 'صيانة مجدولة — SAYRØ' : 'Maintenance — SAYRØ') + '</h2>'
        + '<p style="margin:0 0 18px;font-size:13px;color:#a1a1aa;line-height:1.7;">' + escapeHTML(msg) + '</p>'
        + '<button type="button" onclick="window.v106RetryMaintenanceCheck(this)" style="width:100%;padding:12px 16px;border-radius:14px;background:#e11d48;color:#fff;border:none;font-size:13px;font-weight:900;cursor:pointer;">🔄 ' + (isAr ? 'إعادة المحاولة' : 'Retry') + '</button></div>';
    } else if (mEl) {
      mEl.remove();
    }
  }

  async function v106RetryMaintenanceCheck(btn) {
    const isAr = typeof state !== 'undefined' && state.lang === 'ar';
    const orig = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = isAr ? '⏳ جاري الفحص...' : '⏳ Checking...'; }
    try {
      if (typeof fb !== 'undefined' && fb.ready && fb.db && fb.fsMod) {
        const res = await Promise.allSettled([
          fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'config', 'live')),
          fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'catalog', 'main'))
        ]);
        res.forEach(r => { if (r.status === 'fulfilled' && r.value.exists() && typeof window.applyCloudLiveConfigDoc === 'function') window.applyCloudLiveConfigDoc(r.value.data()); });
        if (!state.maintenanceMode || !state.maintenanceMode.enabled) {
          if (typeof showToast === 'function') showToast(isAr ? '✅ انتهت الصيانة! أهلاً بعودتك' : '✅ Maintenance ended!');
          return;
        }
      }
      if (typeof showToast === 'function') showToast(isAr ? '🛠️ الصيانة لا تزال جارية' : '🛠️ Still under maintenance', 'danger');
    } catch {
      if (typeof showToast === 'function') showToast(isAr ? 'تعذر الاتصال بالسحابة' : 'Connection error', 'danger');
    } finally {
      if (btn) { btn.disabled = false; btn.innerHTML = orig; }
    }
  }

  /* --- 3. 5-Tab Mobile-Safe Owner Control Hub (v106) --- */
  const V106_HUB_SERVERS = [
    { key: '1337embed', flag: 'embed1337Enabled', label: '1337embed 🎬', defDomain: '1337embed.wtf',      sample: (d) => 'https://' + d + '/embed/anime/16498/1/sub' },
    { key: 'playapi',   flag: 'playapiEnabled',   label: 'PlayAPI 🎯',   defDomain: 'anime.playapi.cyou', sample: (d) => 'https://' + d + '/embed?id=16498&ep=1&audio=sub' },
    { key: 'vidnest',   flag: 'vidnestEnabled',   label: 'VidNest 🪺',   defDomain: 'vidnest.fun',        sample: (d) => 'https://' + d + '/anime/16498/1/sub' },
    { key: 'vidora',    flag: 'vidoraEnabled',    label: 'Vidora 🔥',    defDomain: 'vidora.ac',          sample: (d) => 'https://' + d + '/embed/anime/16498/1' },
    { key: 'anisrc',    flag: 'anisrcEnabled',    label: 'AniSrc ⚡',    defDomain: 'anisrc.ru',          sample: (d) => 'https://' + d + '/embed/16498/1' },
    { key: 'megaplay',  flag: 'megaplayEnabled',  label: 'MegaPlay 🚀',  defDomain: 'megaplay.buzz',      sample: (d) => 'https://' + d + '/stream/s-2/16498/1/sub' },
    { key: 'videasy',   flag: 'videasyEnabled',   label: 'Videasy ✨',   defDomain: 'player.videasy.org', sample: (d) => 'https://' + d + '/anime/16498/1' },
    { key: 'vidlink',   flag: 'vidlinkEnabled',   label: 'VidLink 💎',   defDomain: 'vidlink.pro',        sample: (d) => 'https://' + d + '/anime/16498/1/sub' },
    { key: 'vidplus',   flag: 'vidplusEnabled',   label: 'VidPlus ⚡',   defDomain: 'player.vidplus.to',  sample: (d) => 'https://' + d + '/embed/anime/16498/1' }
  ];

  let v106HubTab = 'servers';
  let v106Reports = [];
  let v106Bans = [];

  function injectSingleHubLauncher() {
    const body = document.getElementById('owner-modal-body');
    if (!body || (typeof ownerUnlocked !== 'undefined' && !ownerUnlocked)) return;
    ['v100-owner-hub-launcher', 'v104-owner-hub-launcher', 'v105-owner-hub-launcher'].forEach(id => document.getElementById(id)?.remove());
    if (document.getElementById('v106-owner-hub-launcher')) return;
    const btn = document.createElement('button');
    btn.id = 'v106-owner-hub-launcher';
    btn.type = 'button';
    btn.className = 'w-full mb-3 py-3 px-4 rounded-2xl bg-gradient-to-r from-rose-600 via-amber-500 to-violet-600 text-white text-xs sm:text-sm font-black shadow-xl active:scale-[0.98] transition flex items-center justify-center gap-2';
    btn.innerHTML = '<span>👑</span><span>لوحة التحكم الشاملة — SAYRØ Control Hub v108</span>';
    btn.onclick = () => openV100OwnerHub('servers');
    body.prepend(btn);
  }

  const _hubObs = new MutationObserver(() => {
    const om = document.getElementById('owner-modal');
    if (om && !om.classList.contains('hidden')) injectSingleHubLauncher();
  });
  if (document.body) _hubObs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

  function openV100OwnerHub(tab) {
    if (typeof isCloudOwner === 'function' && !isCloudOwner()) {
      if (typeof showToast === 'function') showToast('🔒 صلاحية المالك مطلوبة', 'danger');
      return;
    }
    if (tab) v106HubTab = tab;
    let modal = document.getElementById('v100-owner-hub-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'v100-owner-hub-modal';
      modal.style.cssText = 'position:fixed;inset:0;background:rgba(5,6,10,0.92);backdrop-filter:blur(12px);display:flex;justify-content:center;overflow-y:auto;';
      modal.addEventListener('click', (e) => { if (e.target === modal) closeV100OwnerHub(); });
      let sx = 0;
      modal.addEventListener('touchstart', (e) => { sx = e.touches && e.touches[0] ? e.touches[0].clientX : 0; }, { passive: true });
      modal.addEventListener('touchend', (e) => {
        const ex = e.changedTouches && e.changedTouches[0] ? e.changedTouches[0].clientX : 0;
        if (Math.abs(ex - sx) > 75 && (sx < 40 || sx > window.innerWidth - 40)) closeV100OwnerHub();
      }, { passive: true });
      document.body.appendChild(modal);
    }
    renderV100OwnerHub();
    if (v106HubTab === 'reports') loadV106Reports();
  }

  function closeV100OwnerHub() { document.getElementById('v100-owner-hub-modal')?.remove(); }

  async function publishFromBtn(patch, btn) {
    const isAr = typeof state !== 'undefined' && state.lang === 'ar';
    const orig = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = isAr ? '⏳ جاري النشر...' : '⏳ Publishing...'; }
    const res = typeof window.sayroV106PublishLiveConfig === 'function'
      ? await window.sayroV106PublishLiveConfig(patch)
      : { ok: false, err: 'Publish helper missing' };
    if (res.ok) {
      if (btn) {
        btn.innerHTML = isAr ? '✅ تم النشر للجميع!' : '✅ Published!';
        setTimeout(() => { btn.innerHTML = orig; btn.disabled = false; }, 1400);
      }
      if (typeof showToast === 'function') showToast(isAr ? '✅ تم النشر والمزامنة الفورية للجميع!' : '✅ Published live!');
    } else {
      if (btn) { btn.innerHTML = orig; btn.disabled = false; }
      if (typeof showToast === 'function') showToast((isAr ? '❌ فشل النشر: ' : '❌ Failed: ') + (res.err || ''), 'danger');
    }
  }

  function v106TestServer(url, name, useSb) {
    document.getElementById('v106-srv-preview')?.remove();
    const m = document.createElement('div');
    m.id = 'v106-srv-preview';
    m.style.cssText = 'position:fixed;inset:0;z-index:99000;background:rgba(4,5,10,0.88);display:flex;align-items:center;justify-content:center;padding:16px;';
    const sb = useSb ? 'sandbox="allow-scripts allow-same-origin allow-forms allow-presentation"' : '';
    m.innerHTML = '<div style="max-width:740px;width:100%;background:#12141c;border:1px solid rgba(255,255,255,0.16);border-radius:20px;overflow:hidden;"><div style="padding:12px 16px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid rgba(255,255,255,0.1);"><strong style="color:#fff;font-size:13px;">▶ تجربة: ' + escapeHTML(name) + ' (AoT Ep 1)</strong><button type="button" onclick="document.getElementById(\'v106-srv-preview\').remove()" style="background:#27272a;color:#fff;border:none;border-radius:8px;padding:4px 10px;cursor:pointer;font-weight:800;">✕</button></div><div style="position:relative;padding-top:56.25%;background:#000;"><iframe src="' + escapeHTML(url) + '" ' + sb + ' referrerpolicy="origin" allowfullscreen allow="autoplay; fullscreen; encrypted-media" style="position:absolute;inset:0;width:100%;height:100%;border:0;"></iframe></div></div>';
    document.body.appendChild(m);
  }

  function v106GetUnifiedServerOrder() {
    const builtKeys = V106_HUB_SERVERS.map(x => x.key);
    const customIds = (Array.isArray(state.customAnimeServers) ? state.customAnimeServers : []).map(c => c && c.id).filter(Boolean);
    const valid = new Set(builtKeys.concat(customIds));
    const cur = [];
    (Array.isArray(state.autoServerOrder) ? state.autoServerOrder : builtKeys).forEach(k => {
      if (valid.has(k) && !cur.includes(k)) cur.push(k);
    });
    builtKeys.forEach(k => { if (!cur.includes(k)) cur.push(k); });
    customIds.forEach(id => { if (!cur.includes(id)) cur.push(id); });
    return cur;
  }

  function v106MoveSrv(key, dir) {
    const cur = v106GetUnifiedServerOrder();
    const i = cur.indexOf(key), j = i + dir;
    if (i < 0 || j < 0 || j >= cur.length) return;
    const t = cur[i]; cur[i] = cur[j]; cur[j] = t;
    state.autoServerOrder = cur;
    renderV100OwnerHub();
  }

  function v106CycleSb(key) {
    if (!state.serverSandboxOverrides) state.serverSandboxOverrides = {};
    const c = state.serverSandboxOverrides[key];
    state.serverSandboxOverrides[key] = c === undefined ? false : (c === false ? true : undefined);
    if (state.serverSandboxOverrides[key] === undefined) delete state.serverSandboxOverrides[key];
    renderV100OwnerHub();
  }

  function v106ToggleIosHide(key) {
    if (!state.serverIosHidden || typeof state.serverIosHidden !== 'object') state.serverIosHidden = {};
    if (state.serverIosHidden[key]) delete state.serverIosHidden[key];
    else state.serverIosHidden[key] = true;
    renderV100OwnerHub();
  }

  function v106ToggleCustomEnabled(id, checked) {
    const cs = (state.customAnimeServers || []).find(x => x && x.id === id);
    if (cs) cs.enabled = Boolean(checked);
  }

  function v106AddCustomSrv() {
    const name = (document.getElementById('v106-cs-name')?.value || '').trim();
    const tpl = (document.getElementById('v106-cs-tpl')?.value || '').trim();
    const sb = Boolean(document.getElementById('v106-cs-sb')?.checked);
    const hideIos = Boolean(document.getElementById('v106-cs-ios')?.checked);
    if (!name || !tpl) { if (typeof showToast === 'function') showToast('أدخل الاسم والقالب', 'danger'); return; }
    if (!Array.isArray(state.customAnimeServers)) state.customAnimeServers = [];
    const newId = 'cs_' + Date.now();
    state.customAnimeServers.push({ id: newId, name, template: tpl, enabled: true, sandbox: sb });
    const order = v106GetUnifiedServerOrder();
    if (!order.includes(newId)) order.push(newId);
    state.autoServerOrder = order;
    if (hideIos) {
      if (!state.serverIosHidden || typeof state.serverIosHidden !== 'object') state.serverIosHidden = {};
      state.serverIosHidden[newId] = true;
    }
    renderV100OwnerHub();
  }

  function v106DelCustomSrv(id) {
    state.customAnimeServers = (state.customAnimeServers || []).filter(x => x && x.id !== id);
    if (Array.isArray(state.autoServerOrder)) state.autoServerOrder = state.autoServerOrder.filter(k => k !== id);
    if (state.serverSandboxOverrides) delete state.serverSandboxOverrides[id];
    if (state.serverIosHidden) delete state.serverIosHidden[id];
    renderV100OwnerHub();
  }

  async function v106SaveServers(btn) {
    const customList = (Array.isArray(state.customAnimeServers) ? state.customAnimeServers : []).map(cs => {
      if (!cs || !cs.id) return cs;
      const cb = document.getElementById('v106-se-' + cs.id);
      const tplInp = document.getElementById('v106-st-' + cs.id);
      return Object.assign({}, cs, {
        enabled: cb ? Boolean(cb.checked) : cs.enabled !== false,
        template: tplInp && tplInp.value.trim() ? tplInp.value.trim() : cs.template
      });
    });
    state.customAnimeServers = customList;
    const patch = {
      autoServerOrder: v106GetUnifiedServerOrder(),
      serverDomainOverrides: Object.assign({}, state.serverDomainOverrides || {}),
      serverSandboxOverrides: Object.assign({}, state.serverSandboxOverrides || {}),
      serverIosHidden: Object.assign({}, state.serverIosHidden || {}),
      customAnimeServers: customList
    };
    V106_HUB_SERVERS.forEach(s => {
      const cb = document.getElementById('v106-se-' + s.key);
      const dm = document.getElementById('v106-sd-' + s.key);
      if (cb) patch[s.flag] = Boolean(cb.checked);
      if (dm) {
        const v = dm.value.trim();
        if (v) patch.serverDomainOverrides[s.key] = v;
        else delete patch.serverDomainOverrides[s.key];
      }
    });
    await publishFromBtn(patch, btn);
  }

  async function v106SavePlans(btn) {
    const lim = Math.max(0, Math.min(200, Number(document.getElementById('v106-pl-lim')?.value || 10)));
    const plans = (state.subPlansConfig || []).map((p, i) => ({
      id: p.id || ('plan_' + i),
      titleAr: document.getElementById('v106-pa-' + i)?.value.trim() || p.titleAr || '',
      titleEn: document.getElementById('v106-pe-' + i)?.value.trim() || p.titleEn || '',
      badge: document.getElementById('v106-pb-' + i)?.value.trim() || '',
      days: Math.max(1, Number(document.getElementById('v106-pd-' + i)?.value || p.days || 30)),
      priceSar: Math.max(0, Number(document.getElementById('v106-pp-' + i)?.value || p.priceSar || 0)),
      originalPriceSar: Math.max(0, Number(document.getElementById('v106-po-' + i)?.value || 0)),
      popular: Boolean(document.getElementById('v106-pk-' + i)?.checked)
    }));
    await publishFromBtn({ freeEpisodesLimit: lim, subPlansConfig: plans }, btn);
  }

  async function loadV106Reports() {
    if (typeof fb === 'undefined' || !fb.ready || !fb.db || !fb.fsMod) return;
    try {
      const [rs, bs] = await Promise.all([
        fb.fsMod.getDocs(fb.fsMod.collection(fb.db, 'errorLogs')),
        fb.fsMod.getDocs(fb.fsMod.collection(fb.db, 'bannedUsers'))
      ]);
      v106Reports = rs.docs.map(d => Object.assign({ _id: d.id }, d.data()))
        .filter(x => x.type === 'Comment Report' || x.type === 'User Report')
        .sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0));
      v106Bans = bs.docs.map(d => Object.assign({ uid: d.id }, d.data()));
      if (v106HubTab === 'reports') renderV100OwnerHub();
    } catch {}
  }

  async function v106ArchiveRep(id) {
    if (!id || !fb.db || !fb.fsMod) return;
    try {
      await fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, 'errorLogs', String(id)));
      v106Reports = v106Reports.filter(r => r._id !== id);
      renderV100OwnerHub();
      if (typeof showToast === 'function') showToast('✓ تمت أرشفة البلاغ');
    } catch {}
  }

  async function v106DeleteRepComment(id) {
    const r = v106Reports.find(x => x._id === id);
    if (!r || !r.commentId || !fb.db || !fb.fsMod) return;
    try {
      const ref = fb.fsMod.doc(fb.db, 'comments', String(r.commentId));
      const snap = await fb.fsMod.getDoc(ref);
      if (snap.exists()) {
        if (r.replyId) {
          const reps = (snap.data().replies || []).filter(x => x && x.id !== r.replyId);
          await fb.fsMod.updateDoc(ref, { replies: reps, updatedAt: Date.now() });
        } else {
          await fb.fsMod.deleteDoc(ref);
        }
      }
      await v106ArchiveRep(id);
      if (typeof showToast === 'function') showToast('🗑️ تم حذف التعليق من السحابة');
    } catch { if (typeof showToast === 'function') showToast('تعذر الحذف', 'danger'); }
  }

  async function v106BanUser(uidOrHandle, hrs, reason) {
    let uid = String(uidOrHandle || '').trim();
    if (!uid || !fb.db || !fb.fsMod) return;
    try {
      if (uid.startsWith('@')) {
        const s = await fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'usernames', uid.slice(1).toLowerCase()));
        if (!s.exists()) { if (typeof showToast === 'function') showToast('لم يتم العثور على اليوزر', 'danger'); return; }
        uid = s.data().uid;
      }
      const perm = Number(hrs) <= 0;
      await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'bannedUsers', uid), {
        uid, permanent: perm, expiresAt: perm ? 0 : (Date.now() + Number(hrs) * 3600000),
        reason: String(reason || 'مخالفة قوانين سايرو').slice(0, 200), bannedAt: Date.now()
      });
      await loadV106Reports();
      if (typeof showToast === 'function') showToast('🚫 تم الحظر بنجاح');
    } catch { if (typeof showToast === 'function') showToast('تعذر الحظر', 'danger'); }
  }

  async function v106Unban(uid) {
    if (!uid || !fb.db || !fb.fsMod) return;
    try {
      await fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, 'bannedUsers', String(uid)));
      v106Bans = v106Bans.filter(b => b.uid !== uid);
      renderV100OwnerHub();
      if (typeof showToast === 'function') showToast('🔓 تم فك الحظر');
    } catch {}
  }

  async function v106SaveLive(btn) {
    await publishFromBtn({
      globalBanner: {
        enabled: Boolean(document.getElementById('v106-gb-en')?.checked),
        ar: (document.getElementById('v106-gb-ar')?.value || '').trim(),
        en: (document.getElementById('v106-gb-txt-en')?.value || '').trim(),
        link: (document.getElementById('v106-gb-lnk')?.value || '').trim(),
        tone: document.getElementById('v106-gb-tone')?.value || 'rose'
      },
      popupBanner: {
        enabled: Boolean(document.getElementById('v106-pb-en')?.checked),
        titleAr: (document.getElementById('v106-pb-ta')?.value || '').trim(),
        titleEn: (document.getElementById('v106-pb-te')?.value || '').trim(),
        bodyAr: (document.getElementById('v106-pb-ba')?.value || '').trim(),
        bodyEn: (document.getElementById('v106-pb-be')?.value || '').trim(),
        imageUrl: (document.getElementById('v106-pb-img')?.value || '').trim(),
        ctaText: (document.getElementById('v106-pb-ct')?.value || '').trim(),
        ctaUrl: (document.getElementById('v106-pb-cta')?.value || '').trim(),
        updatedAt: Date.now()
      },
      maintenanceMode: {
        enabled: Boolean(document.getElementById('v106-mm-en')?.checked),
        ar: (document.getElementById('v106-mm-ar')?.value || '').trim(),
        en: (document.getElementById('v106-mm-txt-en')?.value || '').trim()
      },
      featureToggles: {
        comments: Boolean(document.getElementById('v106-ft-comments')?.checked),
        chat: Boolean(document.getElementById('v106-ft-chat')?.checked),
        groups: Boolean(document.getElementById('v106-ft-groups')?.checked),
        arcade: Boolean(document.getElementById('v106-ft-arcade')?.checked),
        subscriptions: Boolean(document.getElementById('v106-ft-subscriptions')?.checked)
      },
      subscriptionsEnabled: Boolean(document.getElementById('v106-ft-subscriptions')?.checked)
    }, btn);
  }

  async function v106SaveAppearance(btn) {
    await publishFromBtn({
      defaultSiteTheme: document.getElementById('v106-ap-theme')?.value || 'crimson',
      homeWidgetsConfig: {
        showDailyGuess: Boolean(document.getElementById('v106-hw-dg')?.checked),
        showCommunityStrip: Boolean(document.getElementById('v106-hw-cs')?.checked)
      },
      customFooterDesc: (document.getElementById('v106-ap-foot')?.value || '').trim()
    }, btn);
  }

  function renderV100OwnerHub() {
    const modal = document.getElementById('v100-owner-hub-modal');
    if (!modal) return;
    const tabs = [['servers','🖥️ السيرفرات'],['plans','💎 الباقات'],['reports','🚩 البلاغات والحظر'],['live','📢 الإعلان والصيانة'],['appearance','🎨 الواجهة']];
    let body = '';

    if (v106HubTab === 'servers') {
      const order = v106GetUnifiedServerOrder();
      const customMap = new Map((Array.isArray(state.customAnimeServers) ? state.customAnimeServers : []).filter(c => c && c.id).map(c => [c.id, c]));
      body = '<div class="space-y-2">' + order.map((k, posIdx) => {
        const s = V106_HUB_SERVERS.find(x => x.key === k);
        const cs = !s ? customMap.get(k) : null;
        if (!s && !cs) return '';
        const iosOff = Boolean(state.serverIosHidden && state.serverIosHidden[k]);
        const sbRaw = state.serverSandboxOverrides ? state.serverSandboxOverrides[k] : undefined;
        const sbLbl = sbRaw === true ? 'ON' : (sbRaw === false ? 'OFF' : 'AUTO');
        const iosBtn = '<button type="button" onclick="window.v106ToggleIosHide(\'' + escapeHTML(k) + '\')" title="إخفاء أو إظهار هذا السيرفر على أجهزة iPhone/iPad" class="px-2 py-1 rounded-lg text-[10px] font-bold ' + (iosOff ? 'bg-rose-500/25 border border-rose-400/45 text-rose-200' : 'bg-white/10 text-zinc-300') + '">' + (iosOff ? '🚫 مخفي iOS' : '🍎 iOS') + '</button>';

        if (s) {
          const en = state[s.flag] !== false;
          const dom = (state.serverDomainOverrides && state.serverDomainOverrides[k]) || '';
          return '<div class="p-3 rounded-2xl bg-[#0b0d14] border border-white/10 space-y-2">'
            + '<div class="flex flex-wrap items-center justify-between gap-2">'
            + '<label class="flex items-center gap-2 text-xs font-extrabold text-white"><span class="text-[10px] text-zinc-500 font-latin">#' + (posIdx + 1) + '</span><input id="v106-se-' + k + '" type="checkbox" ' + (en ? 'checked' : '') + ' class="accent-rose-600" /><span>' + s.label + '</span></label>'
            + '<div class="flex flex-wrap items-center gap-1">'
            + '<button type="button" onclick="window.v106MoveSrv(\'' + k + '\',-1)" class="px-2 py-1 rounded-lg bg-white/10 text-white text-[10px]">↑</button>'
            + '<button type="button" onclick="window.v106MoveSrv(\'' + k + '\',1)" class="px-2 py-1 rounded-lg bg-white/10 text-white text-[10px]">↓</button>'
            + '<button type="button" onclick="window.v106CycleSb(\'' + k + '\')" class="px-2 py-1 rounded-lg bg-violet-500/20 text-violet-200 text-[10px] font-bold">SB:' + sbLbl + '</button>'
            + iosBtn
            + '<button type="button" onclick="window.v106TestServer(\'' + escapeHTML(s.sample(dom || s.defDomain)) + '\',\'' + escapeHTML(s.label) + '\',' + (sbRaw === true) + ')" class="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 text-[10px] font-extrabold">▶ تجربة</button>'
            + '</div></div>'
            + '<input id="v106-sd-' + k + '" value="' + escapeHTML(dom) + '" placeholder="الدومين البديل (الافتراضي: ' + s.defDomain + ')" dir="ltr" class="w-full bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-[11px] text-white font-latin" />'
            + '</div>';
        }

        const sampleCustomUrl = String(cs.template || '')
          .replace(/\{anilistId\}/g, '16498')
          .replace(/\{malId\}/g, '16498')
          .replace(/\{ep\}/g, '1')
          .replace(/\{mode\}/g, 'sub')
          .replace(/\{dubBool\}/g, 'false')
          .replace(/\{accent\}/g, 'E11D48')
          .replace(/\{subUrl\}/g, '');
        const useCustomSb = sbRaw === true || (sbRaw === undefined && cs.sandbox === true);
        return '<div class="p-3 rounded-2xl bg-[#0b0d14] border border-amber-400/30 space-y-2">'
          + '<div class="flex flex-wrap items-center justify-between gap-2">'
          + '<label class="flex items-center gap-2 text-xs font-extrabold text-amber-200"><span class="text-[10px] text-zinc-500 font-latin">#' + (posIdx + 1) + '</span><input id="v106-se-' + escapeHTML(cs.id) + '" type="checkbox" ' + (cs.enabled !== false ? 'checked' : '') + ' onchange="window.v106ToggleCustomEnabled(\'' + escapeHTML(cs.id) + '\',this.checked)" class="accent-rose-600" /><span>⚡ ' + escapeHTML(cs.name) + '</span><span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px]">مخصص</span></label>'
          + '<div class="flex flex-wrap items-center gap-1">'
          + '<button type="button" onclick="window.v106MoveSrv(\'' + escapeHTML(cs.id) + '\',-1)" class="px-2 py-1 rounded-lg bg-white/10 text-white text-[10px]">↑</button>'
          + '<button type="button" onclick="window.v106MoveSrv(\'' + escapeHTML(cs.id) + '\',1)" class="px-2 py-1 rounded-lg bg-white/10 text-white text-[10px]">↓</button>'
          + '<button type="button" onclick="window.v106CycleSb(\'' + escapeHTML(cs.id) + '\')" class="px-2 py-1 rounded-lg bg-violet-500/20 text-violet-200 text-[10px] font-bold">SB:' + sbLbl + '</button>'
          + iosBtn
          + '<button type="button" onclick="window.v106TestServer(\'' + escapeHTML(sampleCustomUrl) + '\',\'' + escapeHTML(cs.name) + '\',' + useCustomSb + ')" class="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-200 text-[10px] font-extrabold">▶ تجربة</button>'
          + '<button type="button" onclick="window.v106DelCustomSrv(\'' + escapeHTML(cs.id) + '\')" class="px-2 py-1 rounded-lg bg-rose-500/20 text-rose-300 text-[10px]">🗑️</button>'
          + '</div></div>'
          + '<input id="v106-st-' + escapeHTML(cs.id) + '" value="' + escapeHTML(cs.template || '') + '" dir="ltr" class="w-full bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-[11px] text-white font-latin" />'
          + '</div>';
      }).join('')
      + '<div class="p-3 rounded-2xl bg-[#0b0d14] border border-white/10 space-y-2 mt-3"><strong class="text-xs text-amber-300 block">+ إضافة سيرفر مخصص جديد (يدخل مباشرة في قائمة الترتيب أعلاه)</strong><input id="v106-cs-name" placeholder="اسم السيرفر (مثال: VidSrc.cc)" class="w-full bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white" /><input id="v106-cs-tpl" placeholder="https://domain.com/embed/{anilistId}/{ep}/{mode}" dir="ltr" class="w-full bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white font-latin" /><div class="flex flex-wrap items-center gap-4 text-[11px] text-zinc-300"><label class="flex items-center gap-2"><input id="v106-cs-sb" type="checkbox" class="accent-rose-600" /><span>تفعيل Sandbox</span></label><label class="flex items-center gap-2"><input id="v106-cs-ios" type="checkbox" class="accent-rose-600" /><span>🚫 إخفاء عن iOS</span></label></div><button type="button" onclick="window.v106AddCustomSrv()" class="w-full py-2 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-extrabold">+ إضافة للقائمة الموحّدة</button>'
      + '</div><button type="button" onclick="window.v106SaveServers(this)" class="w-full mt-2 py-3 rounded-2xl accent-bg text-white text-xs sm:text-sm font-black">💾 حفظ ومزامنة فورية للجميع</button></div>';
    } else if (v106HubTab === 'plans') {
      const plans = Array.isArray(state.subPlansConfig) && state.subPlansConfig.length ? state.subPlansConfig : [
        { id: 'monthly', titleAr: 'شهري', titleEn: 'Monthly', badge: '', days: 30, priceSar: 19, originalPriceSar: 29, popular: false },
        { id: 'quarterly', titleAr: '3 أشهر', titleEn: '3 Months', badge: 'الأكثر طلباً', days: 90, priceSar: 49, originalPriceSar: 87, popular: true },
        { id: 'yearly', titleAr: 'سنوي', titleEn: 'Yearly', badge: 'أفضل توفير', days: 365, priceSar: 149, originalPriceSar: 348, popular: false }
      ];
      state.subPlansConfig = plans;
      body = '<div class="space-y-3"><div class="p-3 rounded-2xl bg-[#0b0d14] border border-white/10 flex items-center justify-between"><span class="text-xs font-bold text-white">حد الحلقات المجانية:</span><input id="v106-pl-lim" type="number" min="0" max="200" value="' + getDynamicFreeEpisodesLimit() + '" class="w-24 bg-[#12141c] border border-white/15 rounded-xl px-3 py-1.5 text-xs text-white text-center font-latin" /></div>'
        + plans.map((p, i) => '<div class="p-3 rounded-2xl bg-[#0b0d14] border border-white/10 space-y-2"><div class="grid grid-cols-2 gap-2"><input id="v106-pa-' + i + '" value="' + escapeHTML(p.titleAr || '') + '" class="bg-[#12141c] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white" /><input id="v106-pe-' + i + '" value="' + escapeHTML(p.titleEn || '') + '" class="bg-[#12141c] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white font-latin" /></div><div class="grid grid-cols-3 gap-2"><input id="v106-pd-' + i + '" type="number" value="' + Number(p.days || 30) + '" class="bg-[#12141c] border border-white/10 rounded-xl px-2 py-1.5 text-xs text-white font-latin" /><input id="v106-pp-' + i + '" type="number" value="' + Number(p.priceSar || 0) + '" class="bg-[#12141c] border border-white/10 rounded-xl px-2 py-1.5 text-xs text-white font-latin" /><input id="v106-po-' + i + '" type="number" value="' + Number(p.originalPriceSar || 0) + '" class="bg-[#12141c] border border-white/10 rounded-xl px-2 py-1.5 text-xs text-white font-latin" /></div><div class="flex items-center justify-between gap-2"><input id="v106-pb-' + i + '" value="' + escapeHTML(p.badge || '') + '" placeholder="شارة" class="flex-1 bg-[#12141c] border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white" /><label class="flex items-center gap-1 text-[11px] text-amber-300"><input id="v106-pk-' + i + '" type="checkbox" ' + (p.popular ? 'checked' : '') + ' /><span>مميزة</span></label></div></div>').join('')
        + '<button type="button" onclick="window.v106SavePlans(this)" class="w-full py-3 rounded-2xl accent-bg text-white text-xs sm:text-sm font-black">💾 حفظ ومزامنة الباقات فوراً</button></div>';
    } else if (v106HubTab === 'reports') {
      body = '<div class="space-y-3"><div class="p-3 rounded-2xl bg-[#0b0d14] border border-white/10 flex gap-2"><input id="v106-mb-uid" placeholder="@username أو UID" class="flex-1 bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white" /><select id="v106-mb-hrs" class="bg-[#12141c] border border-white/10 rounded-xl px-2 text-xs text-white"><option value="24">24س</option><option value="168">7أ</option><option value="720">30ي</option><option value="0">دائم</option></select><button type="button" onclick="window.v106BanUser(document.getElementById(\'v106-mb-uid\').value, document.getElementById(\'v106-mb-hrs\').value, \'حظر إداري\')" class="px-3 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-extrabold">حظر</button></div>'
        + (v106Reports.length ? v106Reports.map(r => '<div class="p-3 rounded-2xl bg-[#0b0d14] border border-white/10 space-y-2 text-xs"><div class="flex justify-between"><span class="text-rose-300 font-bold">' + escapeHTML(r.type) + '</span><span class="text-zinc-500">' + (typeof timeAgo === 'function' ? timeAgo(r.ts) : '') + '</span></div><p class="text-zinc-200 whitespace-pre-wrap">' + escapeHTML(r.message || '') + '</p><div class="flex flex-wrap gap-1.5">'
            + (r.reporterUid ? '<button type="button" onclick="window.closeV100OwnerHub();openPublicProfile(\'' + escapeHTML(r.reporterUid) + '\')" class="px-2 py-1 rounded bg-white/10 text-[10px]">👤 المُبلِّغ</button>' : '')
            + (r.targetUid ? '<button type="button" onclick="window.closeV100OwnerHub();openPublicProfile(\'' + escapeHTML(r.targetUid) + '\')" class="px-2 py-1 rounded bg-white/10 text-[10px]">👤 المُبلَّغ عنه</button>' : '')
            + (r.commentId ? '<button type="button" onclick="window.v106DeleteRepComment(\'' + escapeHTML(r._id) + '\')" class="px-2 py-1 rounded bg-rose-600 text-white text-[10px] font-bold">🗑️ حذف التعليق نهائياً</button>' : '')
            + (r.targetUid ? '<button type="button" onclick="window.v106BanUser(\'' + escapeHTML(r.targetUid) + '\',168,\'مخالفة\')" class="px-2 py-1 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">🚫 حظر 7أ</button>' : '')
            + '<button type="button" onclick="window.v106ArchiveRep(\'' + escapeHTML(r._id) + '\')" class="px-2 py-1 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">✓ أرشفة</button></div></div>').join('') : '<p class="text-xs text-zinc-500 text-center py-3">لا توجد بلاغات معلّقة ✨</p>')
        + '<h4 class="text-xs font-extrabold text-rose-300">🚫 المحظورون (' + v106Bans.length + ')</h4>'
        + (v106Bans.length ? v106Bans.map(b => '<div class="p-2.5 rounded-xl bg-[#0b0d14] border border-rose-500/25 flex items-center justify-between text-xs"><span class="text-white font-latin truncate">' + escapeHTML(b.uid) + '</span><button type="button" onclick="window.v106Unban(\'' + escapeHTML(b.uid) + '\')" class="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">🔓 فك الحظر</button></div>').join('') : '<p class="text-xs text-zinc-500 text-center">لا يوجد محظورون</p>')
        + '</div>';
    } else if (v106HubTab === 'live') {
      const gb = state.globalBanner || {}, pb = state.popupBanner || {}, mm = state.maintenanceMode || {};
      const ft = Object.assign({ comments: true, chat: true, groups: true, arcade: true, subscriptions: state.subscriptionsEnabled !== false }, state.featureToggles || {});
      body = '<div class="space-y-3">'
        + '<div class="p-3 rounded-2xl bg-[#0b0d14] border border-white/10 space-y-2"><label class="flex justify-between text-xs font-extrabold text-white"><span>📢 شريط الإعلان العلوي</span><input id="v106-gb-en" type="checkbox" ' + (gb.enabled ? 'checked' : '') + ' class="accent-rose-600" /></label><input id="v106-gb-ar" value="' + escapeHTML(gb.ar || '') + '" placeholder="نص عربي" class="w-full bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white" /><input id="v106-gb-txt-en" value="' + escapeHTML(gb.en || '') + '" placeholder="English text" class="w-full bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white font-latin" /><div class="grid grid-cols-2 gap-2"><input id="v106-gb-lnk" value="' + escapeHTML(gb.link || '') + '" placeholder="رابط" dir="ltr" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white font-latin" /><select id="v106-gb-tone" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white"><option value="rose"' + (gb.tone === 'rose' ? ' selected' : '') + '>قرمزي</option><option value="amber"' + (gb.tone === 'amber' ? ' selected' : '') + '>ذهبي</option><option value="emerald"' + (gb.tone === 'emerald' ? ' selected' : '') + '>زمردي</option></select></div></div>'
        + '<div class="p-3 rounded-2xl bg-[#0b0d14] border border-white/10 space-y-2"><label class="flex justify-between text-xs font-extrabold text-white"><span>✨ إعلان منبثق (Popup)</span><input id="v106-pb-en" type="checkbox" ' + (pb.enabled ? 'checked' : '') + ' class="accent-rose-600" /></label><div class="grid grid-cols-2 gap-2"><input id="v106-pb-ta" value="' + escapeHTML(pb.titleAr || '') + '" placeholder="العنوان (عربي)" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white" /><input id="v106-pb-te" value="' + escapeHTML(pb.titleEn || '') + '" placeholder="Title (EN)" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white font-latin" /></div><textarea id="v106-pb-ba" rows="2" placeholder="النص (عربي)..." class="w-full bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white">' + escapeHTML(pb.bodyAr || '') + '</textarea><textarea id="v106-pb-be" rows="2" placeholder="Body (EN)..." class="w-full bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white font-latin">' + escapeHTML(pb.bodyEn || '') + '</textarea><input id="v106-pb-img" value="' + escapeHTML(pb.imageUrl || '') + '" placeholder="رابط صورة (اختياري)" dir="ltr" class="w-full bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white font-latin" /><div class="grid grid-cols-2 gap-2"><input id="v106-pb-ct" value="' + escapeHTML(pb.ctaText || '') + '" placeholder="نص الزر" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white" /><input id="v106-pb-cta" value="' + escapeHTML(pb.ctaUrl || '') + '" placeholder="رابط الزر" dir="ltr" class="bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white font-latin" /></div></div>'
        + '<div class="p-3 rounded-2xl bg-[#0b0d14] border border-amber-500/30 space-y-2"><label class="flex justify-between text-xs font-extrabold text-amber-300"><span>🛠️ وضع الصيانة الشامل</span><input id="v106-mm-en" type="checkbox" ' + (mm.enabled ? 'checked' : '') + ' class="accent-amber-500" /></label><input id="v106-mm-ar" value="' + escapeHTML(mm.ar || '') + '" placeholder="رسالة الصيانة بالعربية" class="w-full bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white" /><input id="v106-mm-txt-en" value="' + escapeHTML(mm.en || '') + '" placeholder="Maintenance EN" class="w-full bg-[#12141c] border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white font-latin" /></div>'
        + '<div class="p-3 rounded-2xl bg-[#0b0d14] border border-white/10 grid grid-cols-2 gap-2 text-xs">' + [['comments','التعليقات'],['chat','الشات'],['groups','المجموعات'],['arcade','الأركيد'],['subscriptions','الاشتراكات']].map(([k,l]) => '<label class="flex items-center gap-2 text-zinc-200"><input id="v106-ft-' + k + '" type="checkbox" ' + (ft[k] !== false ? 'checked' : '') + ' class="accent-rose-600" /><span>' + l + '</span></label>').join('') + '</div>'
        + '<button type="button" onclick="window.v106SaveLive(this)" class="w-full py-3 rounded-2xl accent-bg text-white text-xs sm:text-sm font-black">⚡ نشر الإعلان والصيانة فوراً</button></div>';
    } else {
      const hw = state.homeWidgetsConfig || { showDailyGuess: true, showCommunityStrip: true };
      body = '<div class="space-y-3"><div class="p-3 rounded-2xl bg-[#0b0d14] border border-white/10 space-y-2"><label class="text-xs font-extrabold text-white block">🎨 الثيم الافتراضي للزوار الجدد</label><select id="v106-ap-theme" class="w-full bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white">' + ['crimson','violet','amber','emerald','cyan'].map(th => '<option value="' + th + '"' + ((state.defaultSiteTheme || 'crimson') === th ? ' selected' : '') + '>' + th + '</option>').join('') + '</select></div>'
        + '<div class="p-3 rounded-2xl bg-[#0b0d14] border border-white/10 space-y-2 text-xs"><label class="flex items-center gap-2 text-zinc-200"><input id="v106-hw-dg" type="checkbox" ' + (hw.showDailyGuess !== false ? 'checked' : '') + ' class="accent-rose-600" /><span>إظهار بطاقة التحدي اليومي</span></label><label class="flex items-center gap-2 text-zinc-200"><input id="v106-hw-cs" type="checkbox" ' + (hw.showCommunityStrip !== false ? 'checked' : '') + ' class="accent-rose-600" /><span>إظهار شريط المجتمع السريع</span></label></div>'
        + '<div class="p-3 rounded-2xl bg-[#0b0d14] border border-white/10 space-y-2"><label class="text-xs font-extrabold text-white block">📝 وصف الفوتر المخصص</label><textarea id="v106-ap-foot" rows="2" class="w-full bg-[#12141c] border border-white/10 rounded-xl px-3 py-2 text-xs text-white">' + escapeHTML(state.customFooterDesc || '') + '</textarea></div>'
        + '<button type="button" onclick="window.v106SaveAppearance(this)" class="w-full py-3 rounded-2xl accent-bg text-white text-xs sm:text-sm font-black">⚡ نشر الواجهة فوراً</button></div>';
    }

    modal.innerHTML = '<div id="v100-owner-hub-card" style="max-width:680px;width:100%;background:#12141c;border:1px solid rgba(255,255,255,0.16);border-radius:24px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 24px 60px rgba(0,0,0,0.85);">'
      + '<div style="padding:14px 16px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid rgba(255,255,255,0.1);flex-shrink:0;"><h2 style="margin:0;color:#fff;font-size:15px;font-weight:900;">👑 SAYRØ Control Hub v108</h2><button type="button" onclick="window.closeV100OwnerHub()" style="padding:6px 12px;border-radius:10px;background:#e11d48;color:#fff;border:none;font-size:12px;font-weight:900;cursor:pointer;">✕ إغلاق</button></div>'
      + '<div style="padding:10px 14px;display:flex;flex-wrap:wrap;gap:6px;border-bottom:1px solid rgba(255,255,255,0.08);flex-shrink:0;">' + tabs.map(([k,l]) => '<button type="button" onclick="window.openV100OwnerHub(\'' + k + '\')" class="px-3 py-1.5 rounded-xl text-xs font-extrabold ' + (v106HubTab === k ? 'accent-bg text-white shadow' : 'bg-[#0b0d14] text-zinc-400') + '">' + l + '</button>').join('') + '</div>'
      + '<div style="padding:14px;overflow-y:auto;flex:1;">' + body + '</div>'
      + '<div style="padding:10px 14px;border-top:1px solid rgba(255,255,255,0.1);background:#0d0f16;flex-shrink:0;"><button type="button" onclick="window.closeV100OwnerHub()" style="width:100%;padding:10px;border-radius:12px;background:#1f2332;border:1px solid rgba(255,255,255,0.14);color:#e4e4e7;font-size:12.5px;font-weight:800;cursor:pointer;">✕ إغلاق اللوحة</button></div>'
      + '</div>';
  }

  /* --- 4. Comment Reporting, Chat Delete, Ban Helpers & Lightbox --- */
  function openCommentReportModal(scope, targetId, cid, rid) {
    if (typeof requireVerifiedAccount === 'function' && !requireVerifiedAccount('سجّل الدخول للإبلاغ.', 'Sign in to report.')) return;
    document.getElementById('v106-cmt-rep')?.remove();
    const m = document.createElement('div');
    m.id = 'v106-cmt-rep';
    m.style.cssText = 'position:fixed;inset:0;z-index:99975;background:rgba(4,5,10,0.84);display:flex;align-items:center;justify-content:center;padding:16px;';
    m.innerHTML = '<div class="v106-pop" style="max-width:380px;width:100%;background:#12141c;border:1px solid rgba(255,255,255,0.16);border-radius:20px;padding:18px;"><h3 style="margin:0 0 10px;color:#fff;font-size:15px;font-weight:900;">🚩 الإبلاغ عن تعليق مخالف</h3><select id="v106-cr-reason" style="width:100%;margin-bottom:8px;padding:9px 12px;border-radius:10px;background:#0a0b0f;border:1px solid rgba(255,255,255,0.14);color:#fff;font-size:12px;"><option value="حرق بدون تنبيه">حرق للأحداث بدون تنبيه</option><option value="ألفاظ مسيئة">ألفاظ مسيئة أو سب</option><option value="سبام وإعلانات">سبام أو روابط مزعجة</option><option value="محتوى غير لائق">محتوى غير لائق</option></select><textarea id="v106-cr-note" rows="2" placeholder="تفاصيل إضافية..." style="width:100%;margin-bottom:12px;padding:9px 12px;border-radius:10px;background:#0a0b0f;border:1px solid rgba(255,255,255,0.14);color:#fff;font-size:12px;"></textarea><div style="display:flex;gap:8px;"><button type="button" onclick="window.submitV100CommentReport(\'' + escapeHTML(scope) + '\',\'' + escapeHTML(targetId) + '\',\'' + escapeHTML(cid) + '\',\'' + escapeHTML(rid || '') + '\',this)" style="flex:1;padding:10px;border-radius:10px;background:#e11d48;color:#fff;border:none;font-weight:800;font-size:12px;cursor:pointer;">إرسال البلاغ</button><button type="button" onclick="document.getElementById(\'v106-cmt-rep\').remove()" style="flex:1;padding:10px;border-radius:10px;background:#27272a;color:#fff;border:none;font-weight:800;font-size:12px;cursor:pointer;">إلغاء</button></div></div>';
    document.body.appendChild(m);
  }

  async function submitV100CommentReport(scope, targetId, cid, rid, btn) {
    if (btn) { btn.disabled = true; btn.textContent = '⏳ جاري الإرسال...'; }
    try {
      const reason = document.getElementById('v106-cr-reason')?.value || 'مخالفة';
      const note = (document.getElementById('v106-cr-note')?.value || '').trim();
      const bucket = typeof getCommentBucket === 'function' ? getCommentBucket(scope, targetId) : [];
      const parent = bucket.find(x => x && x.id === cid);
      const item = rid && parent && Array.isArray(parent.replies) ? parent.replies.find(r => r && r.id === rid) : parent;
      if (typeof fb !== 'undefined' && fb.ready && fb.db && fb.fsMod) {
        await fb.fsMod.addDoc(fb.fsMod.collection(fb.db, 'errorLogs'), {
          type: 'Comment Report', scope, targetId, commentId: cid, replyId: rid || '',
          targetUid: item ? String(item.uid || '') : '',
          reporterUid: typeof getCurrentUid === 'function' ? getCurrentUid() : '',
          reason, message: 'السبب: ' + reason + (note ? ' — ' + note : '') + (item && item.text ? '\nالنص: ' + String(item.text).slice(0, 220) : ''),
          ts: Date.now()
        });
      }
      document.getElementById('v106-cmt-rep')?.remove();
      if (typeof showToast === 'function') showToast('✅ تم إرسال البلاغ للإدارة بنجاح');
    } catch {
      if (btn) { btn.disabled = false; btn.textContent = 'إرسال البلاغ'; }
      if (typeof showToast === 'function') showToast('تعذر إرسال البلاغ', 'danger');
    }
  }

  async function deleteV100ChatMessage(chatType, chatId, msgId) {
    if (!chatId || !msgId || typeof fb === 'undefined' || !fb.db || !fb.fsMod) return;
    try {
      await fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, chatType === 'group' ? 'groups' : 'chats', String(chatId), 'messages', String(msgId)));
      if (typeof showToast === 'function') showToast('🗑️ تم حذف الرسالة');
    } catch { if (typeof showToast === 'function') showToast('تعذر حذف الرسالة', 'danger'); }
  }

  function openV100Lightbox(src, opts) {
    if (!src) return;
    const cfg = (opts && typeof opts === 'object') ? opts : {};
    const kind = cfg.kind === 'banner' ? 'banner' : (cfg.kind === 'avatar' ? 'avatar' : 'image');
    const editable = Boolean(cfg.editable);
    const isAr = (typeof state === 'undefined') || state.lang !== 'en';

    document.getElementById('v106-lb')?.remove();
    const lb = document.createElement('div');
    lb.id = 'v106-lb';
    lb.style.cssText = 'position:fixed;inset:0;z-index:99985;background:rgba(4,5,10,0.94);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:max(56px,env(safe-area-inset-top)) 16px max(24px,env(safe-area-inset-bottom));overflow:hidden;';

    let zoomed = false;
    const closeLb = () => {
      document.removeEventListener('keydown', onKey);
      lb.remove();
    };
    const onKey = (ev) => { if (ev.key === 'Escape') closeLb(); };
    document.addEventListener('keydown', onKey);
    lb.addEventListener('click', (ev) => { if (ev.target === lb) closeLb(); });

    const imgStyle = kind === 'avatar'
      ? 'width:min(88vw,430px);height:min(88vw,430px);max-height:70vh;object-fit:cover;border-radius:26px;box-shadow:0 28px 80px rgba(0,0,0,0.88);border:2px solid rgba(255,255,255,0.18);transition:transform 0.25s cubic-bezier(0.22,1,0.36,1);cursor:zoom-in;'
      : 'width:min(94vw,860px);max-height:74vh;object-fit:contain;border-radius:18px;box-shadow:0 28px 80px rgba(0,0,0,0.88);border:1.5px solid rgba(255,255,255,0.16);transition:transform 0.25s cubic-bezier(0.22,1,0.36,1);cursor:zoom-in;';

    const actionsHtml = editable
      ? '<div id="v106-lb-bar" style="display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px;z-index:3;">'
          + '<button type="button" id="v106-lb-zoom" style="padding:10px 15px;border-radius:14px;background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.18);color:#fff;font-size:12px;font-weight:800;cursor:pointer;">🔍 ' + (isAr ? 'تكبير' : 'Zoom') + '</button>'
          + '<button type="button" id="v106-lb-crop" style="padding:10px 16px;border-radius:14px;background:linear-gradient(135deg,#e11d48,#be123c);border:none;color:#fff;font-size:12px;font-weight:900;cursor:pointer;box-shadow:0 8px 24px rgba(225,29,72,0.35);">✂️ ' + (isAr ? 'قص وتعديل' : 'Crop & Edit') + '</button>'
          + '<button type="button" id="v106-lb-change" style="padding:10px 15px;border-radius:14px;background:rgba(255,255,255,0.12);border:1px solid rgba(255,255,255,0.2);color:#fff;font-size:12px;font-weight:800;cursor:pointer;">📷 ' + (isAr ? 'تغيير الصورة' : 'Change Photo') + '</button>'
          + '</div>'
      : '<div id="v106-lb-bar" style="display:flex;align-items:center;justify-content:center;gap:8px;z-index:3;">'
          + '<button type="button" id="v106-lb-zoom" style="padding:9px 16px;border-radius:14px;background:rgba(255,255,255,0.1);border:1px solid rgba(255,255,255,0.18);color:#fff;font-size:12px;font-weight:800;cursor:pointer;">🔍 ' + (isAr ? 'تكبير / تصغير' : 'Toggle Zoom') + '</button>'
          + '</div>';

    lb.innerHTML = '<button type="button" id="v106-lb-close" aria-label="إغلاق" style="position:fixed;top:max(16px,env(safe-area-inset-top));inset-inline-end:16px;width:42px;height:42px;border-radius:999px;background:rgba(255,255,255,0.14);border:1px solid rgba(255,255,255,0.24);color:#fff;font-size:16px;font-weight:900;cursor:pointer;display:flex;align-items:center;justify-content:center;z-index:4;">✕</button>'
      + '<div id="v106-lb-stage" style="display:flex;align-items:center;justify-content:center;max-width:100%;max-height:76vh;overflow:auto;border-radius:26px;">'
      + '<img id="v106-lb-img" class="v106-pop" src="' + escapeHTML(src) + '" alt="" style="' + imgStyle + '" />'
      + '</div>'
      + actionsHtml;

    const imgEl = lb.querySelector('#v106-lb-img');
    const zoomBtn = lb.querySelector('#v106-lb-zoom');
    const toggleZoom = () => {
      zoomed = !zoomed;
      imgEl.style.transform = zoomed ? 'scale(1.55)' : 'scale(1)';
      imgEl.style.cursor = zoomed ? 'zoom-out' : 'zoom-in';
      if (zoomBtn) zoomBtn.textContent = zoomed ? (isAr ? '🔎 تصغير' : '🔎 Fit') : (isAr ? '🔍 تكبير' : '🔍 Zoom');
    };
    imgEl.onclick = toggleZoom;
    if (zoomBtn) zoomBtn.onclick = toggleZoom;
    lb.querySelector('#v106-lb-close').onclick = closeLb;

    const cropBtn = lb.querySelector('#v106-lb-crop');
    if (cropBtn) {
      cropBtn.onclick = () => {
        closeLb();
        if (typeof window.editExistingProfilePhoto === 'function') window.editExistingProfilePhoto(kind);
      };
    }
    const changeBtn = lb.querySelector('#v106-lb-change');
    if (changeBtn) {
      changeBtn.onclick = () => {
        closeLb();
        if (typeof window.triggerProfilePhotoPicker === 'function') window.triggerProfilePhotoPicker(kind);
      };
    }
    document.body.appendChild(lb);
  }

  /* --- 5. Group Arcade Pro (Web Audio SFX, 45+ Qs, Fisher-Yates Cover Race, 5/10 Rounds, Teams) --- */
  let v106Audio = null;
  let v106Muted = localStorage.getItem('sayro_v106_muted') === '1';
  let v106AdvKey = '';

  function playArcadeSfx(kind) {
    if (v106Muted) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!v106Audio) v106Audio = new AC();
      if (v106Audio.state === 'suspended') v106Audio.resume();
      const t = v106Audio.currentTime;
      const beep = (f, s, d, tp, v) => {
        const o = v106Audio.createOscillator(), g = v106Audio.createGain();
        o.type = tp || 'sine'; o.frequency.setValueAtTime(f, s);
        g.gain.setValueAtTime(v || 0.08, s); g.gain.exponentialRampToValueAtTime(0.001, s + d);
        o.connect(g); g.connect(v106Audio.destination); o.start(s); o.stop(s + d);
      };
      if (kind === 'tick') beep(880, t, 0.05, 'triangle', 0.04);
      else if (kind === 'start') { beep(523, t, 0.09, 'triangle', 0.08); beep(659, t + 0.09, 0.12, 'triangle', 0.08); }
      else if (kind === 'correct') { beep(587, t, 0.09, 'sine', 0.09); beep(880, t + 0.09, 0.16, 'sine', 0.09); }
      else if (kind === 'wrong') { beep(230, t, 0.15, 'sawtooth', 0.06); beep(170, t + 0.13, 0.16, 'sawtooth', 0.05); }
      else if (kind === 'victory') [523, 659, 784, 1046].forEach((f, i) => beep(f, t + i * 0.1, 0.22, 'triangle', 0.09));
    } catch {}
  }

  const V106_QS = [
    { cat: 'trivia', q: 'من مؤلف مانجا ون بيس؟', opts: ['إييتشيرو أودا', 'ماساشي كيشيموتو', 'تيتي كوبو', 'أكيرا تورياما'], ans: 0 },
    { cat: 'trivia', q: 'ما الاستوديو الذي أنتج الموسم الأول من هجوم العمالقة؟', opts: ['WIT Studio', 'MAPPA', 'Madhouse', 'Bones'], ans: 0 },
    { cat: 'trivia', q: 'ما اسم سيف زورو الأسطوري في وانو؟', opts: ['إنما', 'وادو إيتشيمونجي', 'شوسوي', 'يوباشيري'], ans: 0 },
    { cat: 'trivia', q: 'من مؤسس منظمة الأكاتسكي الأصلي؟', opts: ['ياهيكو', 'أوبيتو', 'مادارا', 'إيتاتشي'], ans: 0 },
    { cat: 'trivia', q: 'ما رقم اختبار الصيادين الخاص بغون؟', opts: ['405', '99', '403', '44'], ans: 0 },
    { cat: 'trivia', q: 'ما اسم الشينيغامي صاحب مذكرة الموت الخاصة بلايت؟', opts: ['ريوك', 'ريم', 'شيدو', 'جيلوس'], ans: 0 },
    { cat: 'trivia', q: 'ما اسم تقنية غوجو ساتورو؟', opts: ['اللانهاية', 'الضريح الخبيث', 'الظلال العشرة', 'اللهب الأسود'], ans: 0 },
    { cat: 'trivia', q: 'ما اسم قرية ناروتو؟', opts: ['كونوها', 'سونا', 'كيري', 'كومو'], ans: 0 },
    { cat: 'trivia', q: 'ما اسم أخت تانجيرو في قاتل الشياطين؟', opts: ['نيزوكو', 'كاناو', 'شينوبو', 'ميتسوري'], ans: 0 },
    { cat: 'trivia', q: 'من مؤلف مانجا بيرسيرك؟', opts: ['كينتارو ميورا', 'تاكيهيكو إينوي', 'ناوكي أوراساوا', 'ماكوتو يوكيمورا'], ans: 0 },
    { cat: 'trivia', q: 'ما اسم بطل مانهوا Solo Leveling؟', opts: ['سونغ جين وو', 'بام', 'كيم دوكجا', 'آرثر ليوين'], ans: 0 },
    { cat: 'trivia', q: 'ما اسم زانباكتو إيتشيغو؟', opts: ['زانغيتسو', 'سينبونزاكورا', 'هيورينمارو', 'كيوكا سويغيتسو'], ans: 0 },
    { cat: 'trivia', q: 'ما اسم القوة في Code Geass؟', opts: ['الغياس', 'النين', 'الهاكي', 'الشاكرا'], ans: 0 },
    { cat: 'trivia', q: 'من بطل Chainsaw Man؟', opts: ['دينجي', 'أكي', 'باور', 'ماكيما'], ans: 0 },
    { cat: 'trivia', q: 'ما اسم أخ إدوارد في Fullmetal Alchemist؟', opts: ['ألفونس', 'روي', 'سكار', 'لينغ'], ans: 0 },
    { cat: 'trivia', q: 'ما اسم كوكب السايانز الأصلي؟', opts: ['فيجيتا', 'ناميك', 'الأرض', 'ياردرات'], ans: 0 },
    { cat: 'trivia', q: 'من بطل Vinland Saga؟', opts: ['ثورفين', 'أسكيلاد', 'كانوت', 'ثوركيل'], ans: 0 },
    { cat: 'trivia', q: 'من بطل Steins;Gate؟', opts: ['أوكابي رينتارو', 'دارو', 'كوريستينا', 'مويكا'], ans: 0 },
    { cat: 'trivia', q: 'من بطل Tokyo Ghoul؟', opts: ['كين كانيكي', 'توكا', 'جوزو', 'أريما'], ans: 0 },
    { cat: 'trivia', q: 'ما نوع النين الخاص بكيلوا؟', opts: ['التحويل', 'التعزيز', 'التجسيد', 'التلاعب'], ans: 0 },
    { cat: 'trivia', q: 'ما اسم سفينة لوفي الثانية؟', opts: ['ثاوزند ساني', 'غوينغ ميري', 'موبي ديك', 'أورو جاكسون'], ans: 0 },
    { cat: 'trivia', q: 'من مؤلف مانجا Monster؟', opts: ['ناوكي أوراساوا', 'إييتشيرو أودا', 'توغاشي', 'تسوجومي أوبا'], ans: 0 },
    { cat: 'trivia', q: 'ما أكبر كوكب في المجموعة الشمسية؟', opts: ['المشتري', 'زحل', 'نبتون', 'المريخ'], ans: 0 },
    { cat: 'trivia', q: 'ما عاصمة اليابان؟', opts: ['طوكيو', 'كيوتو', 'أوساكا', 'سابورو'], ans: 0 },
    { cat: 'trivia', q: 'كم عدد القارات في العالم؟', opts: ['7 قارات', '5 قارات', '6 قارات', '8 قارات'], ans: 0 },
    { cat: 'trivia', q: 'ما أسرع حيوان بري في العالم؟', opts: ['الفهد', 'الأسد', 'الغزال', 'الحصان'], ans: 0 },
    { cat: 'trivia', q: 'ما العنصر الكيميائي الذي رمزه Au؟', opts: ['الذهب', 'الفضة', 'النحاس', 'الحديد'], ans: 0 },
    { cat: 'trivia', q: 'ما أطول نهر في العالم؟', opts: ['النيل', 'الأمازون', 'اليانغتسي', 'المسيسيبي'], ans: 0 },
    { cat: 'trivia', q: 'ما أعلى جبل في العالم؟', opts: ['إيفرست', 'كليمنجارو', 'فوجي', 'مون بلان'], ans: 0 },
    { cat: 'trivia', q: 'لغز: شيء كلما أخذت منه كبر؟', opts: ['الحفرة', 'العمر', 'الظل', 'البحر'], ans: 0 },
    { cat: 'trivia', q: 'لغز: يكتب ولا يقرأ؟', opts: ['القلم', 'الكتاب', 'الورقة', 'السبورة'], ans: 0 },
    { cat: 'trivia', q: 'لغز: له أسنان ولا يعض؟', opts: ['المشط', 'المنشار', 'المفتاح', 'الساعة'], ans: 0 },
    { cat: 'trivia', q: 'لغز: يمشي بلا رجلين ويبكي بلا عينين؟', opts: ['السحاب', 'النهر', 'الريح', 'الوقت'], ans: 0 },
    { cat: 'trivia', q: 'لغز: بيت بلا أبواب ولا نوافذ؟', opts: ['بيت الشعر', 'البيضة', 'الكهف', 'القوقعة'], ans: 0 },
    { cat: 'trivia', q: 'لغز: تذبحه وتبكي عليه؟', opts: ['البصل', 'الثوم', 'الفلفل', 'الليمون'], ans: 0 },
    { cat: 'social', q: '🎭 تصويت: أفضل أنمي شونين في التاريخ؟', opts: ['ون بيس 🏴‍☠️', 'هجوم العمالقة ⚔️', 'هنتر x هنتر 🎯', 'ناروتو 🍥'], ans: -1 },
    { cat: 'social', q: '🎭 تصويت: المانجا أم الأنمي؟', opts: ['الأنمي دائماً 🎬', 'المانجا أسرع 📖', 'الاثنين معاً ⚡', 'المانهوا 🎨'], ans: -1 },
    { cat: 'social', q: '🎭 تصويت: من أذكى شخصية أنمي؟', opts: ['لولوش ♟️', 'إل (L) 🍰', 'لايت 📓', 'أيانوكوجي 🧠'], ans: -1 },
    { cat: 'social', q: '🎭 لو عشت في عالم أنمي، أي عالم تختار؟', opts: ['ون بيس 🌊', 'هنتر 🎯', 'بوكيمون ⚡', 'سلايم 🐉'], ans: -1 },
    { cat: 'social', q: '🎭 أفضل وقت للمتابعة؟', opts: ['بعد منتصف الليل 🌙', 'المساء 🌆', 'الإجازة 🍿', 'أي وقت ⚡'], ans: -1 },
    { cat: 'social', q: '🎭 رأيك في الحرق (Spoilers)؟', opts: ['ممنوع تماماً 🚫', 'عادي أحياناً 😅', 'أبحث عنه 👀', 'يحمسني 🔥'], ans: -1 },
    { cat: 'social', q: '🎭 أفضل استوديو أنمي حالياً؟', opts: ['MAPPA 🔥', 'ufotable ✨', 'Madhouse 👑', 'WIT 🎬'], ans: -1 },
    { cat: 'social', q: '🎭 لو خيروك: قوة خارقة واحدة؟', opts: ['الانتقال الآني ⚡', 'إيقاف الزمن ⏳', 'قراءة الأفكار 🧠', 'الطيران 🦅'], ans: -1 },
    { cat: 'social', q: '🎭 أفضل شارة بداية (Opening) لا تتخطاها؟', opts: ['Unravel', 'Gurenge', 'Blue Bird', 'We Are!'], ans: -1 },
    { cat: 'social', q: '🎭 أي دور تفضل لو دخلت أنمي؟', opts: ['البطل ⚔️', 'الشرير العبقري ♟️', 'المعلم الغامض 🕶️', 'الكوميدي 😂'], ans: -1 }
  ];

  function shuffleFY(opts, ansIdx) {
    const arr = opts.map((t, i) => ({ t, ok: i === ansIdx }));
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return { opts: arr.map(x => x.t), correctIdx: ansIdx < 0 ? -1 : arr.findIndex(x => x.ok) };
  }

  function genRound(gameType, usedIds) {
    const used = new Set(Array.isArray(usedIds) ? usedIds : []);
    const catalog = (typeof getAllManga === 'function' ? getAllManga() : []).filter(w => w && w.coverUrl && w.title);
    if (gameType === 'cover' && catalog.length >= 4) {
      const pool = catalog.filter(w => !used.has('cov_' + w.id));
      const src = pool.length ? pool : catalog;
      const tgt = src[Math.floor(Math.random() * src.length)];
      const dist = catalog.filter(w => w.id !== tgt.id).sort(() => Math.random() - 0.5).slice(0, 3);
      const names = [tgt].concat(dist).map(w => typeof loc === 'function' ? loc(w.title) : (w.title.ar || w.title.en));
      const sh = shuffleFY(names, 0);
      return { key: 'cov_' + tgt.id, q: '🖼️ سباق الغلاف: ما اسم هذا العمل؟', coverUrl: tgt.coverUrl, opts: sh.opts, correctIdx: sh.correctIdx };
    }
    if (gameType === 'higher' && catalog.length >= 2) {
      const scored = catalog.filter(w => Number(w.malScore) > 0).sort(() => Math.random() - 0.5);
      const a = scored[0], b = scored.find(x => x.id !== a.id && Number(x.malScore) !== Number(a.malScore)) || scored[1];
      const na = typeof loc === 'function' ? loc(a.title) : a.title.en;
      const nb = typeof loc === 'function' ? loc(b.title) : b.title.en;
      return { key: 'hi_' + a.id + '_' + b.id, q: '⚖️ أيهما أعلى تقييماً في MAL؟', opts: [na, nb], covers: [a.coverUrl, b.coverUrl], correctIdx: Number(a.malScore) >= Number(b.malScore) ? 0 : 1, note: na + ': ★' + a.malScore + ' | ' + nb + ': ★' + b.malScore };
    }
    const cat = gameType === 'social' ? 'social' : 'trivia';
    const pool = V106_QS.filter((q, i) => q.cat === cat && !used.has('q_' + i));
    const fbPool = V106_QS.filter(q => q.cat === cat);
    const chosen = (pool.length ? pool : fbPool)[Math.floor(Math.random() * (pool.length || fbPool.length))];
    const idx = V106_QS.indexOf(chosen);
    const sh = shuffleFY(chosen.opts, chosen.ans);
    return { key: 'q_' + idx, q: chosen.q, opts: sh.opts, correctIdx: sh.correctIdx };
  }

  function openV100GroupArcade(groupId) {
    if (!groupId) return;
    document.getElementById('v106-arc-setup')?.remove();
    const m = document.createElement('div');
    m.id = 'v106-arc-setup';
    m.style.cssText = 'position:fixed;inset:0;z-index:99975;background:rgba(4,5,10,0.84);display:flex;align-items:center;justify-content:center;padding:16px;';
    m.innerHTML = '<div class="v106-pop" style="max-width:420px;width:100%;background:#12141c;border:1px solid rgba(255,255,255,0.16);border-radius:24px;padding:20px;"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;"><h3 style="margin:0;color:#fff;font-size:16px;font-weight:900;">🎮 ساحة ألعاب المجموعة Pro</h3><button type="button" onclick="document.getElementById(\'v106-arc-setup\').remove()" style="background:#27272a;color:#fff;border:none;border-radius:8px;width:28px;height:28px;cursor:pointer;">✕</button></div><div style="display:flex;flex-direction:column;gap:10px;font-size:12px;"><select id="v106-at" style="padding:10px;border-radius:12px;background:#0a0b0f;border:1px solid rgba(255,255,255,0.14);color:#fff;font-weight:700;"><option value="trivia">⚡ أسرع إجابة (45+ سؤال)</option><option value="cover">🖼️ سباق الغلاف المموّه</option><option value="higher">⚖️ أعلى أم أقل (MAL)</option><option value="social">🎭 سوالف وتصويت</option></select><select id="v106-am" style="padding:10px;border-radius:12px;background:#0a0b0f;border:1px solid rgba(255,255,255,0.14);color:#fff;font-weight:700;"><option value="ffa">🔥 الكل ضد الكل (FFA)</option><option value="teams">🔴 فريق أحمر ضد 🔵 فريق أزرق</option><option value="1v1">⚔️ تحدي 1 ضد 1</option></select><select id="v106-ar" style="padding:10px;border-radius:12px;background:#0a0b0f;border:1px solid rgba(255,255,255,0.14);color:#fff;font-weight:700;"><option value="5" selected>5 جولات (15ث/جولة)</option><option value="10">10 جولات (15ث/جولة)</option></select><button type="button" onclick="window.startV100GroupGame(\'' + escapeHTML(groupId) + '\')" style="padding:12px;border-radius:14px;background:linear-gradient(135deg,#e11d48,#be123c);color:#fff;border:none;font-size:13.5px;font-weight:900;cursor:pointer;">🚀 ابدأ المباراة!</button></div></div>';
    document.body.appendChild(m);
  }

  async function startV100GroupGame(groupId) {
    if (!groupId || typeof fb === 'undefined' || !fb.db || !fb.fsMod) return;
    const gameType = document.getElementById('v106-at')?.value || 'trivia';
    const mode = document.getElementById('v106-am')?.value || 'ffa';
    const totalRounds = Number(document.getElementById('v106-ar')?.value || 5);
    document.getElementById('v106-arc-setup')?.remove();
    const uid = typeof getCurrentUid === 'function' ? getCurrentUid() : '';
    const u = typeof getActiveUser === 'function' ? getActiveUser() : { name: 'Player' };
    const q = genRound(gameType, []);
    const now = Date.now();
    const gameObj = { id: 'arc_' + now, active: true, phase: 'question', gameType, mode, totalRounds, roundIdx: 0, hostUid: uid, roundEndsAt: now + 15000, usedIds: [q.key], currentQ: q, answers: {}, scores: {}, teams: {}, names: {} };
    if (uid) { gameObj.scores[uid] = 0; gameObj.names[uid] = u ? u.name : 'Player'; if (mode === 'teams') gameObj.teams[uid] = 'red'; }
    try { await fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'groups', String(groupId)), { activeGame: gameObj, updatedAt: now }); playArcadeSfx('start'); } catch {}
  }

  async function answerV100GroupGame(groupId, optIdx) {
    const g = state.groups && state.groups[groupId] && state.groups[groupId].activeGame;
    const uid = typeof getCurrentUid === 'function' ? getCurrentUid() : '';
    const u = typeof getActiveUser === 'function' ? getActiveUser() : { name: 'Player' };
    if (!g || !g.active || g.phase !== 'question' || !uid || (g.answers && g.answers[uid])) return;
    const now = Date.now();
    const ok = g.currentQ && (g.currentQ.correctIdx === -1 || Number(optIdx) === Number(g.currentQ.correctIdx));
    const rem = Math.max(0, Number(g.roundEndsAt || 0) - now);
    const earned = ok ? (100 + Math.round((rem / 15000) * 50)) : 0;
    playArcadeSfx('tick');
    const answers = Object.assign({}, g.answers || {}, { [uid]: { opt: Number(optIdx), ts: now, earned } });
    const scores = Object.assign({}, g.scores || {}, { [uid]: Number((g.scores && g.scores[uid]) || 0) + earned });
    const names = Object.assign({}, g.names || {}, { [uid]: u ? u.name : 'Player' });
    const teams = Object.assign({}, g.teams || {});
    if (g.mode === 'teams' && !teams[uid]) {
      const r = Object.values(teams).filter(x => x === 'red').length, b = Object.values(teams).filter(x => x === 'blue').length;
      teams[uid] = r <= b ? 'red' : 'blue';
    }
    try { await fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'groups', String(groupId)), { 'activeGame.answers': answers, 'activeGame.scores': scores, 'activeGame.names': names, 'activeGame.teams': teams, updatedAt: now }); } catch {}
  }

  async function v106NextArcStep(groupId, g) {
    if (!groupId || !g || !fb.db || !fb.fsMod) return;
    const key = g.id + '_' + g.roundIdx + '_' + g.phase;
    if (v106AdvKey === key) return;
    v106AdvKey = key;
    const now = Date.now();
    try {
      if (g.phase === 'question') {
        await fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'groups', String(groupId)), { 'activeGame.phase': 'reveal', 'activeGame.revealEndsAt': now + 3000, updatedAt: now });
      } else if (g.phase === 'reveal') {
        const nextIdx = Number(g.roundIdx || 0) + 1;
        if (nextIdx >= Number(g.totalRounds || 5)) {
          await fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'groups', String(groupId)), { 'activeGame.phase': 'finished', updatedAt: now });
          playArcadeSfx('victory');
        } else {
          const nq = genRound(g.gameType || 'trivia', g.usedIds || []);
          await fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'groups', String(groupId)), {
            'activeGame.phase': 'question', 'activeGame.roundIdx': nextIdx, 'activeGame.roundEndsAt': now + 15000,
            'activeGame.usedIds': (g.usedIds || []).concat([nq.key]), 'activeGame.currentQ': nq, 'activeGame.answers': {}, updatedAt: now
          });
        }
      }
    } catch {}
  }

  async function closeV100GroupGame(groupId) {
    if (!groupId || !fb.db || !fb.fsMod) return;
    try { await fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'groups', String(groupId)), { activeGame: null, updatedAt: Date.now() }); } catch {}
  }

  function renderV100ActiveGameCardHTML(room) {
    if (!room || !room.activeGame || !room.activeGame.active) return '';
    const g = room.activeGame;
    const uid = typeof getCurrentUid === 'function' ? getCurrentUid() : '';
    const myAns = g.answers && g.answers[uid];
    const red = Object.entries(g.scores || {}).reduce((s, [id, p]) => s + ((g.teams && g.teams[id] === 'red') ? Number(p || 0) : 0), 0);
    const blue = Object.entries(g.scores || {}).reduce((s, [id, p]) => s + ((g.teams && g.teams[id] === 'blue') ? Number(p || 0) : 0), 0);

    if (g.phase === 'finished') {
      const sorted = Object.entries(g.scores || {}).map(([id, pts]) => ({ uid: id, name: (g.names && g.names[id]) || 'Player', pts: Number(pts || 0) })).sort((a, b) => b.pts - a.pts);
      const ck = 'sayro_v106_axp_' + g.id;
      if (uid && !localStorage.getItem(ck) && sorted.some(x => x.uid === uid)) {
        localStorage.setItem(ck, '1');
        v100AddBonusXp(sorted[0] && sorted[0].uid === uid ? 30 : 10, 'مكافأة ساحة الألعاب', 'Group Arcade Reward');
      }
      return '<div class="p-4 rounded-2xl bg-[#10131d] border border-amber-400/35 space-y-2.5 v106-pop"><strong class="text-sm font-black text-amber-300 block">🏆 منصة التتويج النهائية</strong>'
        + (g.mode === 'teams' ? '<div class="p-2 rounded-xl bg-white/5 text-center text-xs font-black text-white">' + (red >= blue ? '🏆 الفريق الأحمر 🔴 (' + red + ' - ' + blue + ')' : '🏆 الفريق الأزرق 🔵 (' + blue + ' - ' + red + ')') + '</div>' : '')
        + sorted.slice(0, 3).map((p, i) => '<div class="p-2 rounded-xl bg-white/5 flex justify-between text-xs font-bold text-white"><span>' + ['🥇','🥈','🥉'][i] + ' ' + escapeHTML(p.name) + '</span><span class="text-amber-300 font-latin">' + p.pts + '</span></div>').join('')
        + '<div class="flex gap-2"><button type="button" onclick="window.openV100GroupArcade(\'' + escapeHTML(room.id) + '\')" class="flex-1 py-2 rounded-xl accent-bg text-white text-xs font-extrabold">🔄 مباراة جديدة</button><button type="button" onclick="window.closeV100GroupGame(\'' + escapeHTML(room.id) + '\')" class="px-3 py-2 rounded-xl bg-white/10 text-zinc-200 text-xs font-bold">✕</button></div></div>';
    }

    const q = g.currentQ || { q: '', opts: [], correctIdx: 0 };
    const remMs = Math.max(0, Number(g.roundEndsAt || 0) - Date.now());
    const pct = Math.max(0, Math.min(100, Math.round((remMs / 15000) * 100)));
    const blur = g.phase === 'reveal' ? 0 : Math.max(2, Math.round(2 + (pct / 100) * 14));
    return '<div id="v106-arc-card" data-gid="' + escapeHTML(room.id) + '" class="p-3.5 rounded-2xl bg-[#10131d] border border-white/15 space-y-2.5 v106-pop">'
      + '<div class="flex items-center justify-between text-[11px]"><span class="font-black text-rose-300">🎮 الجولة ' + (Number(g.roundIdx || 0) + 1) + '/' + Number(g.totalRounds || 5) + '</span><div class="flex items-center gap-1.5"><span id="v106-arc-sec" class="px-2 py-0.5 rounded-full bg-white/10 text-white font-latin font-black">' + (g.phase === 'reveal' ? '✨' : (Math.ceil(remMs / 1000) + 's')) + '</span><button type="button" onclick="window.v106ToggleMute()" class="px-1.5 py-0.5 rounded bg-white/10">' + (v106Muted ? '🔇' : '🔊') + '</button><button type="button" onclick="window.v106NextArcStep(\'' + escapeHTML(room.id) + '\',state.groups[\'' + escapeHTML(room.id) + '\'].activeGame)" class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">التالي ⏭️</button><button type="button" onclick="window.closeV100GroupGame(\'' + escapeHTML(room.id) + '\')" class="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px]">✕</button></div></div>'
      + '<div class="v106-arcade-timer-bar"><div id="v106-arc-bar" class="v106-arcade-timer-fill" style="width:' + (g.phase === 'reveal' ? 0 : pct) + '%"></div></div>'
      + '<p class="text-xs sm:text-sm font-extrabold text-white">' + escapeHTML(q.q) + '</p>'
      + (q.coverUrl ? '<div class="w-28 h-40 mx-auto rounded-xl overflow-hidden border border-white/15"><img id="v106-arc-cov" src="' + escapeHTML(sanitizeURL(q.coverUrl)) + '" alt="" style="width:100%;height:100%;object-fit:cover;filter:blur(' + blur + 'px);" /></div>' : '')
      + '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">' + (q.opts || []).map((o, i) => {
          let cls = 'bg-[#0a0b0f] border-white/12 text-zinc-100';
          if (g.phase === 'reveal') {
            if (q.correctIdx === i) cls = 'bg-emerald-500/25 border-emerald-400 text-emerald-200';
            else if (myAns && myAns.opt === i) cls = 'bg-rose-500/25 border-rose-400 text-rose-200';
          } else if (myAns && myAns.opt === i) cls = 'accent-soft-bg accent-border text-white';
          return '<button type="button" ' + (myAns || g.phase === 'reveal' ? 'disabled' : '') + ' onclick="window.answerV100GroupGame(\'' + escapeHTML(room.id) + '\',' + i + ')" class="w-full p-2.5 rounded-xl border text-xs font-bold text-start ' + cls + '">' + escapeHTML(o) + '</button>';
        }).join('') + '</div></div>';
  }

  setInterval(() => {
    const card = document.getElementById('v106-arc-card');
    if (!card) return;
    const gid = card.getAttribute('data-gid');
    const g = state.groups && state.groups[gid] && state.groups[gid].activeGame;
    if (!g || !g.active || g.phase === 'finished') return;
    const now = Date.now(), uid = typeof getCurrentUid === 'function' ? getCurrentUid() : '', isHost = uid && g.hostUid === uid;
    if (g.phase === 'question') {
      const rem = Math.max(0, Number(g.roundEndsAt || 0) - now);
      const pct = Math.max(0, Math.min(100, Math.round((rem / 15000) * 100)));
      const b = document.getElementById('v106-arc-bar'); if (b) b.style.width = pct + '%';
      const l = document.getElementById('v106-arc-sec'); if (l) l.textContent = Math.ceil(rem / 1000) + 's';
      if (rem <= 0 && isHost) v106NextArcStep(gid, g);
    } else if (g.phase === 'reveal' && now >= Number(g.revealEndsAt || 0) && isHost) {
      v106NextArcStep(gid, g);
    }
  }, 300);

  function v106ToggleMute() {
    v106Muted = !v106Muted;
    localStorage.setItem('sayro_v106_muted', v106Muted ? '1' : '0');
    if (typeof renderSocialHubBody === 'function') renderSocialHubBody();
  }

  Object.assign(window, {
    V100_RANKS, getV100RankByXp, v100AddBonusXp, v100ClaimDailyLogin, getDynamicFreeEpisodesLimit,
    sayroV100ApplyLiveConfig, v106RetryMaintenanceCheck, openV100OwnerHub, closeV100OwnerHub,
    v106TestServer, v106MoveSrv, v106CycleSb, v106ToggleIosHide, v106ToggleCustomEnabled, v106AddCustomSrv, v106DelCustomSrv, v106SaveServers,
    v106SavePlans, v106ArchiveRep, v106DeleteRepComment, v106BanUser, v106Unban, v106SaveLive,
    v106SaveAppearance, openCommentReportModal, submitV100CommentReport, deleteV100ChatMessage,
    openV100Lightbox, playArcadeSfx, openV100GroupArcade, startV100GroupGame, answerV100GroupGame,
    v106NextArcStep, closeV100GroupGame, renderV100ActiveGameCardHTML, v106ToggleMute
  });

  setTimeout(() => { try { sayroV100ApplyLiveConfig(); } catch {} }, 600);
  const waitSplash = setInterval(() => {
    const sp = document.getElementById('splash-screen');
    if (!sp || sp.classList.contains('hidden') || sp.style.display === 'none' || sp.style.opacity === '0') {
      clearInterval(waitSplash);
      try { v100ClaimDailyLogin(); } catch {}
    }
  }, 800);
})();
/* === SAYRØ v106 MASTER ENGINE END === */


/* === SAYRØ v107 ARCADE ARENA ENGINE START === */
(() => {
  'use strict';

  /* -------------------------------------------------------------------------
     1. WEB AUDIO SYNTH DJ & INTERACTIVE SFX (ZERO EXTERNAL MP3s, iOS SAFE)
     ------------------------------------------------------------------------- */
  const MUSIC_MODES = [
    { id: 'auto',  lbl: '🎵 تلقائي' },
    { id: 'lofi',  lbl: '🌙 Lo-Fi' },
    { id: 'synth', lbl: '⚡ Synth' },
    { id: 'sfx',   lbl: '🔔 مؤثرات' },
    { id: 'mute',  lbl: '🔇 صامت' }
  ];

  const SayroArcadeAudio = {
    ctx: null,
    mode: localStorage.getItem('sayro_v107_audio_mode') || 'auto',
    seqTimer: null,
    step: 0,
    activeTrack: 'none',
    ensureCtx() {
      if (this.mode === 'mute') return null;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        if (!this.ctx) this.ctx = new AC();
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return this.ctx;
      } catch { return null; }
    },
    tone(freq, startOffset, dur, type, vol) {
      const ctx = this.ensureCtx();
      if (!ctx) return;
      try {
        const now = ctx.currentTime + (startOffset || 0);
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.type = type || 'sine';
        o.frequency.setValueAtTime(freq, now);
        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(vol || 0.06, now + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
        o.connect(g);
        g.connect(ctx.destination);
        o.start(now);
        o.stop(now + dur + 0.02);
      } catch {}
    },
    playSfx(kind, streak) {
      if (this.mode === 'mute') return;
      const st = Math.min(8, Math.max(0, Number(streak) || 0));
      if (kind === 'click') this.tone(620, 0, 0.045, 'triangle', 0.045);
      else if (kind === 'lock') { this.tone(520, 0, 0.065, 'sine', 0.065); this.tone(660, 0.055, 0.085, 'sine', 0.055); }
      else if (kind === 'join') { this.tone(523, 0, 0.08, 'sine', 0.07); this.tone(784, 0.07, 0.12, 'sine', 0.07); }
      else if (kind === 'tick') this.tone(980, 0, 0.055, 'square', 0.035);
      else if (kind === 'go') { this.tone(880, 0, 0.09, 'triangle', 0.09); this.tone(1320, 0.08, 0.16, 'triangle', 0.09); }
      else if (kind === 'trap') { this.tone(190, 0, 0.18, 'sawtooth', 0.08); this.tone(135, 0.12, 0.22, 'sawtooth', 0.07); }
      else if (kind === 'react') this.tone(740 + Math.random() * 180, 0, 0.06, 'sine', 0.04);
      else if (kind === 'correct') {
        const base = 523 * Math.pow(1.06, st);
        this.tone(base, 0, 0.09, 'triangle', 0.08);
        this.tone(base * 1.25, 0.08, 0.16, 'triangle', 0.09);
      } else if (kind === 'wrong') {
        this.tone(240, 0, 0.13, 'sawtooth', 0.06);
        this.tone(185, 0.11, 0.18, 'sawtooth', 0.055);
      } else if (kind === 'victory') {
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, i * 0.09, 0.24, 'triangle', 0.085));
      }
    },
    startMusic(track) {
      if (this.mode === 'mute' || this.mode === 'sfx') { this.stopMusic(); return; }
      const effective = this.mode === 'auto' ? track : this.mode;
      if (this.activeTrack === effective && this.seqTimer) return;
      this.stopMusic();
      if (!effective || effective === 'none') return;
      this.activeTrack = effective;
      this.step = 0;

      const lofiChords = [[220, 261.6, 329.6], [174.6, 220, 261.6], [196, 246.9, 293.6], [164.8, 196, 246.9]];
      const synthBass = [110, 110, 130.8, 146.8, 110, 110, 164.8, 146.8];
      const suspense = [82.4, 87.3, 82.4, 98.0];

      const intervalMs = effective === 'lofi' ? 1650 : (effective === 'suspense' ? 920 : 340);
      const tickFn = () => {
        if (document.visibilityState === 'hidden') { this.stopMusic(); return; }
        const ctx = this.ensureCtx();
        if (!ctx) return;
        const s = this.step++;
        if (effective === 'lofi') {
          const ch = lofiChords[s % lofiChords.length];
          ch.forEach(f => this.tone(f, 0, 1.4, 'sine', 0.022));
        } else if (effective === 'suspense') {
          const f = suspense[s % suspense.length];
          this.tone(f, 0, 0.45, 'triangle', 0.032);
          if (s % 2 === 1) this.tone(f * 3, 0.15, 0.12, 'sine', 0.015);
        } else {
          const b = synthBass[s % synthBass.length];
          this.tone(b, 0, 0.18, 'sawtooth', 0.018);
          if (s % 2 === 0) this.tone(b * 4, 0.02, 0.11, 'triangle', 0.016);
        }
      };
      tickFn();
      this.seqTimer = setInterval(tickFn, intervalMs);
    },
    stopMusic() {
      if (this.seqTimer) { clearInterval(this.seqTimer); this.seqTimer = null; }
      this.activeTrack = 'none';
    },
    cycleMode() {
      const idx = MUSIC_MODES.findIndex(m => m.id === this.mode);
      this.mode = MUSIC_MODES[(idx + 1) % MUSIC_MODES.length].id;
      try { localStorage.setItem('sayro_v107_audio_mode', this.mode); } catch {}
      if (this.mode === 'mute' || this.mode === 'sfx') this.stopMusic();
      this.playSfx('click');
      return this.mode;
    },
    label() {
      return (MUSIC_MODES.find(m => m.id === this.mode) || MUSIC_MODES[0]).lbl;
    }
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') SayroArcadeAudio.stopMusic();
  });

  /* -------------------------------------------------------------------------
     2. 85+ HANDCRAFTED BILINGUAL QUESTIONS + DYNAMIC CATALOG GENERATOR + SPOTLIGHT
     ------------------------------------------------------------------------- */
  const V107_BLITZ_BANK = [
    { q: 'من مؤلف مانجا ون بيس (One Piece)؟', opts: ['إييتشيرو أودا', 'ماساشي كيشيموتو', 'تيتي كوبو', 'أكيرا تورياما'], ans: 0 },
    { q: 'ما الاستوديو الذي أنتج الموسم الأول من هجوم العمالقة؟', opts: ['WIT Studio', 'MAPPA', 'Madhouse', 'Bones'], ans: 0 },
    { q: 'ما اسم سيف زورو الأسطوري في آرك وانو؟', opts: ['إنما', 'وادو إيتشيمونجي', 'شوسوي', 'يوباشيري'], ans: 0 },
    { q: 'من المؤسس الأصلي لمنظمة الأكاتسكي؟', opts: ['ياهيكو', 'أوبيتو', 'مادارا', 'إيتاتشي'], ans: 0 },
    { q: 'ما رقم شارة غون في اختبار الصيادين؟', opts: ['405', '99', '403', '44'], ans: 0 },
    { q: 'ما اسم الشينيغامي صاحب مذكرة الموت الخاصة بلايت؟', opts: ['ريوك', 'ريم', 'شيدو', 'جيلوس'], ans: 0 },
    { q: 'ما اسم تقنية غوجو ساتورو الدفاعية؟', opts: ['اللانهاية', 'الضريح الخبيث', 'الظلال العشرة', 'اللهب الأسود'], ans: 0 },
    { q: 'ما اسم قرية ناروتو أوزوماكي؟', opts: ['كونوها', 'سونا', 'كيري', 'كومو'], ans: 0 },
    { q: 'ما اسم أخت تانجيرو في قاتل الشياطين؟', opts: ['نيزوكو', 'كاناو', 'شينوبو', 'ميتسوري'], ans: 0 },
    { q: 'من مؤلف مانجا بيرسيرك (Berserk)؟', opts: ['كينتارو ميورا', 'تاكيهيكو إينوي', 'ناوكي أوراساوا', 'ماكوتو يوكيمورا'], ans: 0 },
    { q: 'ما اسم بطل مانهوا Solo Leveling؟', opts: ['سونغ جين وو', 'بام', 'كيم دوكجا', 'آرثر ليوين'], ans: 0 },
    { q: 'ما اسم زانباكتو إيتشيغو كوروساكي في بليتش؟', opts: ['زانغيتسو', 'سينبونزاكورا', 'هيورينمارو', 'كيوكا سويغيتسو'], ans: 0 },
    { q: 'ما اسم القوة التي حصل عليها لولوش في Code Geass؟', opts: ['الغياس', 'النين', 'الهاكي', 'الشاكرا'], ans: 0 },
    { q: 'من بطل أنمي Chainsaw Man؟', opts: ['دينجي', 'أكي', 'باور', 'ماكيما'], ans: 0 },
    { q: 'ما اسم أخ إدوارد في Fullmetal Alchemist؟', opts: ['ألفونس', 'روي', 'سكار', 'لينغ'], ans: 0 },
    { q: 'ما اسم الكوكب الأصلي للسايانز في دراغون بول؟', opts: ['فيجيتا', 'ناميك', 'الأرض', 'ياردرات'], ans: 0 },
    { q: 'من بطل أنمي Vinland Saga؟', opts: ['ثورفين', 'أسكيلاد', 'كانوت', 'ثوركيل'], ans: 0 },
    { q: 'من بطل أنمي Steins;Gate؟', opts: ['أوكابي رينتارو', 'دارو', 'كوريستينا', 'مويكا'], ans: 0 },
    { q: 'من بطل أنمي Tokyo Ghoul؟', opts: ['كين كانيكي', 'توكا', 'جوزو', 'أريما'], ans: 0 },
    { q: 'ما نوع النين الخاص بكيلوا زولديك؟', opts: ['التحويل', 'التعزيز', 'التجسيد', 'التلاعب'], ans: 0 },
    { q: 'ما اسم سفينة قراصنة قبعة القش الثانية؟', opts: ['ثاوزند ساني', 'غوينغ ميري', 'موبي ديك', 'أورو جاكسون'], ans: 0 },
    { q: 'من مؤلف مانجا Monster و 20th Century Boys؟', opts: ['ناوكي أوراساوا', 'إييتشيرو أودا', 'يوشيهيرو توغاشي', 'تسوجومي أوبا'], ans: 0 },
    { q: 'ما اسم بطل مانهوا Omniscient Reader؟', opts: ['كيم دوكجا', 'يو جونغ هيوك', 'سونغ جين وو', 'كايودين'], ans: 0 },
    { q: 'ما اسم بطل مانهوا Tower of God؟', opts: ['بام الخامس والعشرون', 'خون', 'راك', 'جاهارد'], ans: 0 },
    { q: 'ما اسم العملاق الذي يمتلكه إيرين ييغر؟', opts: ['العملاق المهاجم', 'العملاق المدرع', 'العملاق الضخم', 'العملاق الوحش'], ans: 0 },
    { q: 'ما اسم تقنية لوفي في الطور الخامس (Gear 5)؟', opts: ['نيكا إله الشمس', 'الرجل المطاطي', 'رجل الثعبان', 'رجل الدبابة'], ans: 0 },
    { q: 'ما اسم بطل أنمي Frieren؟', opts: ['فريرين', 'فيرن', 'ستارك', 'هيميل'], ans: 0 },
    { q: 'ما اسم بطل أنمي Blue Lock؟', opts: ['إيساغي يويتشي', 'باشيرا', 'رين إيتوشي', 'ناغي'], ans: 0 },
    { q: 'ما اسم بطل أنمي Black Clover؟', opts: ['أستا', 'يونو', 'يامي', 'نويل'], ans: 0 },
    { q: 'ما اسم بطل أنمي My Hero Academia؟', opts: ['إيزوكو ميدوريا', 'باكوغو', 'تودوروكي', 'أول مايت'], ans: 0 },
    { q: 'ما اسم بطل أنمي Mob Psycho 100؟', opts: ['شيغيو كاغياما (موب)', 'ريغين', 'تيروكي', 'ديمبل'], ans: 0 },
    { q: 'ما اسم بطل أنمي One Punch Man؟', opts: ['سايتاما', 'جينوس', 'غارو', 'كينغ'], ans: 0 },
    { q: 'ما اسم بطل أنمي Haikyuu؟', opts: ['هيناتا شويو', 'كاغياما', 'أويكاوا', 'كورو'], ans: 0 },
    { q: 'ما اسم بطل أنمي Slam Dunk؟', opts: ['هاناميتشي ساكوراغي', 'روكاوا', 'ميتسوي', 'أكاغي'], ans: 0 },
    { q: 'ما اسم بطل أنمي Vagabond؟', opts: ['مياموتو موساشي', 'ساساكي كوجيرو', 'ماتاهاتشي', 'تاكوان'], ans: 0 },
    { q: 'ما اسم بطل أنمي Kingdom؟', opts: ['شين (لي شين)', 'إي سي', 'أوكي', 'كانكي'], ans: 0 },
    { q: 'ما اسم بطل أنمي Spy x Family؟', opts: ['لويد فورجر (توايلايت)', 'يور', 'آنيا', 'بوند'], ans: 0 },
    { q: 'ما اسم بطل أنمي Jujutsu Kaisen؟', opts: ['يوجي إيتادوري', 'ميغومي', 'نوبارا', 'يوتا'], ans: 0 },
    { q: 'ما اسم بطل أنمي Bleach؟', opts: ['إيتشيغو كوروساكي', 'آيزن', 'بياكويا', 'كينباتشي'], ans: 0 },
    { q: 'ما اسم بطل أنمي Naruto؟', opts: ['ناروتو أوزوماكي', 'ساسكي', 'كاكاشي', 'ميناتو'], ans: 0 },
    { q: 'ما اسم بطل أنمي Death Note؟', opts: ['لايت ياغامي', 'إل (L)', 'نير', 'ميلو'], ans: 0 },
    { q: 'ما اسم بطل أنمي Cowboy Bebop؟', opts: ['سبايك سبيغل', 'جيت بلاك', 'فاي فالنتاين', 'فيشوس'], ans: 0 },
    { q: 'ما اسم بطل أنمي Gintama؟', opts: ['غينتوكي ساكاتا', 'شينباتشي', 'كاغورا', 'هيجيكاتا'], ans: 0 },
    { q: 'ما اسم بطل أنمي JoJo Part 3؟', opts: ['جوتارو كوجو', 'جوزيف جوستار', 'جورنو', 'جوسكي'], ans: 0 },
    { q: 'ما اسم بطل أنمي Re:Zero؟', opts: ['سوبارو ناتسوكي', 'إيميليا', 'ريم', 'راينهارد'], ans: 0 },
    { q: 'ما اسم بطل أنمي Mushoku Tensei؟', opts: ['روديوس غريرات', 'إيريس', 'روكسي', 'سيلفي'], ans: 0 },
    { q: 'ما اسم بطل أنمي That Time I Got Reincarnated as a Slime؟', opts: ['ريمورو تيمبست', 'فيلدورا', 'بيني مارو', 'ميليم'], ans: 0 },
    { q: 'ما اسم بطل أنمي Overlord؟', opts: ['آينز أوال غون', 'ألبيدو', 'ديميورغ', 'شالتير'], ans: 0 },
    { q: 'ما اسم بطل أنمي Classroom of the Elite؟', opts: ['كيوتاكا أيانوكوجي', 'هوريكيتا', 'ريوين', 'ساكاياناغي'], ans: 0 },
    { q: 'ما اسم بطل أنمي Oshi no Ko؟', opts: ['أكوا هوشينو', 'روبي', 'آي هوشينو', 'كانا'], ans: 0 },
    { q: 'ما اسم بطل أنمي Dandadan؟', opts: ['أوكارون (كين تاكاكورا)', 'مومو أياسي', 'جيجي', 'تيربو غراني'], ans: 0 },
    { q: 'ما اسم بطل أنمي Kaiju No. 8؟', opts: ['كافكا هيبينو', 'مينا أشيرو', 'رينو', 'كيكورو'], ans: 0 },
    { q: 'ما هو أكبر كوكب في المجموعة الشمسية؟', opts: ['المشتري', 'زحل', 'نبتون', 'المريخ'], ans: 0 },
    { q: 'ما هي عاصمة اليابان؟', opts: ['طوكيو', 'كيوتو', 'أوساكا', 'سابورو'], ans: 0 },
    { q: 'كم عدد القارات في العالم؟', opts: ['7 قارات', '5 قارات', '6 قارات', '8 قارات'], ans: 0 },
    { q: 'ما أسرع حيوان بري في العالم؟', opts: ['الفهد', 'الأسد', 'الغزال', 'الحصان'], ans: 0 },
    { q: 'ما العنصر الكيميائي الذي رمزه Au؟', opts: ['الذهب', 'الفضة', 'النحاس', 'الحديد'], ans: 0 },
    { q: 'ما أطول نهر في العالم؟', opts: ['النيل', 'الأمازون', 'اليانغتسي', 'المسيسيبي'], ans: 0 },
    { q: 'ما أعلى جبل في العالم؟', opts: ['إيفرست', 'كليمنجارو', 'فوجي', 'مون بلان'], ans: 0 },
    { q: 'في أي عام هبط الإنسان على القمر لأول مرة؟', opts: ['1969', '1965', '1972', '1959'], ans: 0 },
    { q: 'ما أكبر محيط على وجه الأرض؟', opts: ['المحيط الهادئ', 'الأطلسي', 'الهندي', 'المتجمد الشمالي'], ans: 0 },
    { q: 'كم عدد ألوان قوس قزح؟', opts: ['7 ألوان', '6 ألوان', '8 ألوان', '5 ألوان'], ans: 0 },
    { q: 'ما الغاز الأكثر وفرة في الغلاف الجوي للأرض؟', opts: ['النيتروجين', 'الأكسجين', 'ثاني أكسيد الكربون', 'الهيدروجين'], ans: 0 },
    { q: 'ما هي لغة البرازيل الرسمية؟', opts: ['البرتغالية', 'الإسبانية', 'الفرنسية', 'الإنجليزية'], ans: 0 },
    { q: 'كم عدد الكواكب في المجموعة الشمسية؟', opts: ['8 كواكب', '9 كواكب', '7 كواكب', '10 كواكب'], ans: 0 },
    { q: 'ما اسم أسرع طائر في العالم عند الانقضاض؟', opts: ['صقر الشاهين', 'النسر الذهبي', 'النعامة', 'السنونو'], ans: 0 },
    { q: 'كم عدد أسنان الإنسان البالغ عادة؟', opts: ['32 سناً', '28 سناً', '30 سناً', '36 سناً'], ans: 0 },
    { q: 'ما هو الكوكب الأحمر؟', opts: ['المريخ', 'الزهرة', 'عطارد', 'زحل'], ans: 0 },
    { q: 'ما هي أصغر دولة في العالم من حيث المساحة؟', opts: ['الفاتيكان', 'موناكو', 'سان مارينو', 'مالطا'], ans: 0 },
    { q: 'كم عدد قلوب الأخطبوط؟', opts: ['3 قلوب', 'قلب واحد', 'قلبان', '4 قلوب'], ans: 0 },
    { q: 'ما اسم العملية التي تصنع بها النباتات غذاءها؟', opts: ['البناء الضوئي', 'التنفس الخلوي', 'التبخر', 'التخمر'], ans: 0 },
    { q: 'في أي قارة تقع اليابان؟', opts: ['آسيا', 'أوروبا', 'أوقيانوسيا', 'أمريكا'], ans: 0 },
    { q: 'لغز: شيء كلما أخذت منه كبر، فما هو؟', opts: ['الحفرة', 'العمر', 'الظل', 'البحر'], ans: 0 },
    { q: 'لغز: ما الشيء الذي يكتب ولا يقرأ؟', opts: ['القلم', 'الكتاب', 'الورقة', 'السبورة'], ans: 0 },
    { q: 'لغز: له أسنان ولا يعض، ما هو؟', opts: ['المشط', 'المنشار', 'المفتاح', 'الساعة'], ans: 0 },
    { q: 'لغز: يمشي بلا رجلين ويبكي بلا عينين؟', opts: ['السحاب', 'النهر', 'الريح', 'الوقت'], ans: 0 },
    { q: 'لغز: بيت بلا أبواب ولا نوافذ، ما هو؟', opts: ['بيت الشعر', 'البيضة', 'الكهف', 'القوقعة'], ans: 0 },
    { q: 'لغز: ما الشيء الذي تذبحه وتبكي عليه؟', opts: ['البصل', 'الثوم', 'الفلفل', 'الليمون'], ans: 0 },
    { q: 'لغز: شيء موجود في القرن مرة وفي الدقيقة مرتين؟', opts: ['حرف القاف', 'الوقت', 'الثانية', 'الساعة'], ans: 0 },
    { q: 'لغز: ما الشيء الذي كلما زاد نقص؟', opts: ['العمر', 'المال', 'العلم', 'الليل'], ans: 0 },
    { q: 'لغز: له عين واحدة ولا يرى بها؟', opts: ['الإبرة', 'الكاميرا', 'الساعة', 'العاصفة'], ans: 0 },
    { q: 'لغز: يدخل الماء ولا يبتل؟', opts: ['الضوء', 'السمك', 'السفينة', 'الحجر'], ans: 0 },
    { q: 'لغز: يجري ولا يمشي، له فم ولا يتكلم؟', opts: ['النهر', 'الريح', 'القطار', 'البرق'], ans: 0 },
    { q: 'لغز: ينبض بلا قلب ويقف إذا توقف؟', opts: ['الساعة', 'البوصلة', 'الجرس', 'القطار'], ans: 0 },
    { q: 'لغز: أخضر في الأرض وأسود في السوق وأحمر في البيت؟', opts: ['الشاي', 'القهوة', 'التفاح', 'النعناع'], ans: 0 }
  ];

  const V107_SPOTLIGHT_PROMPTS = [
    'مين أكثر شخص يسهر للفجر يتابع أنمي؟ 🌙',
    'مين أول شخص يحرق الأحداث في المجموعة بالغلط؟ 🙊',
    'لو دخلنا عالم ون بيس، مين بيكون قائد الطاقم؟ 🏴‍☠️',
    'مين أذكى واحد لو انحبسنا في لعبة بقاء؟ 🧠',
    'مين أكثر شخص يبكي على المشاهد الحزينة؟ 😭',
    'مين أكثر واحد يقول «حلقة واحدة وأنام» ويكمل 12 حلقة؟ 🍿',
    'مين اللي ذوقه في الأنمي والمانجا لا يُعلى عليه؟ 👑',
    'مين أكثر شخص يغيّر صورته الشخصية كل أسبوع؟ 🖼️',
    'لو تحولنا لشخصيات أنمي، مين بيكون الشرير العبقري؟ 😈',
    'مين أكثر شخص ينسى يرد على الرسائل؟ 📱',
    'مين أكثر واحد يتحمس للقتالات ويصارخ؟ 🔥',
    'مين اللي مستحيل يتخطى شارة البداية (Opening)؟ 🎵',
    'مين أكثر شخص يعشق المانهوا الملونة أكثر من المانجا؟ 🎨',
    'مين أكثر واحد يتابع أنميات قديمة وكلاسيكية؟ 📼',
    'مين الشخص اللي دايم ينقذ جو المجموعة بنكته؟ 😂',
    'لو صارت نهاية العالم، مين أول واحد بينجو؟ ⚔️',
    'مين أكثر شخص يقيّم الأعمال بصرامة (ما يعطي 10 بسهولة)؟ ⭐',
    'مين اللي لو فتحنا مشاهدة جماعية بيتأخر 10 دقائق؟ ⏰',
    'مين أكثر شخص يحب شخصيات الأشرار أكثر من الأبطال؟ 🖤',
    'مين أسرع واحد في الكتابة بالشات؟ ⚡',
    'مين أكثر شخص عنده أعمال في قائمة «أخطط لمشاهدتها» وما بدأها؟ 📚',
    'مين اللي يقرأ المانجا عشان ما ينتظر الموسم الجاي؟ 📖',
    'مين أكثر شخص هادئ وفجأة يرمي قنبلة في النقاش؟ 💣',
    'لو سوينا بطولة 1v1، مين بيكون أصعب خصم؟ 🏆',
    'مين أكثر شخص يحب تصنيف الغموض والتحقيق؟ 🕵️',
    'مين أكثر واحد يعيد مشاهدة نفس الأنمي أكثر من 3 مرات؟ 🔁',
    'مين اللي دايم يكتشف أنميات رهيبة قبل ما تنشهر؟ 💎',
    'مين أكثر شخص يتفاعل بالإيموجي في الشات؟ 😎',
    'لو كنا في عالم هنتر x هنتر، مين بيعدّي اختبار الصيادين بسهولة؟ 🎯',
    'مين أكثر شخص تحس إنه بطل أنمي في الحقيقة؟ ✨',
    'مين اللي لو مسك المايك في السهرة ما يسكت؟ 🎤',
    'مين أكثر شخص يضحك على نفسه في الألعاب؟ 🤣'
  ];

  function shuffleFY(items, correctIdx) {
    const arr = items.map((t, i) => ({ t, ok: i === correctIdx }));
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return { opts: arr.map(x => x.t), correctIdx: correctIdx < 0 ? -1 : arr.findIndex(x => x.ok) };
  }

  function safeLoc(obj) {
    if (!obj) return '';
    if (typeof loc === 'function') return loc(obj);
    if (typeof obj === 'string') return obj;
    return obj.ar || obj.en || '';
  }

  function getCatalogPool() {
    const raw = typeof getAllManga === 'function' ? getAllManga() : [];
    return (Array.isArray(raw) ? raw : []).filter(w => w && w.id && w.title);
  }

  function getTop100CatalogPool() {
    const all = getCatalogPool();
    const scorePop = (w) => (Number(w.globalPop) > 0 ? Number(w.globalPop) : (Number(w.pop) || 0) * 1000) + (Number(w.malScore) || 0) * 10;
    return all.slice().sort((a, b) => scorePop(b) - scorePop(a)).slice(0, 100);
  }

  function buildDynamicCatalogQuestion(usedSet) {
    const pool = getTop100CatalogPool().filter(w => w.author || w.year);
    if (pool.length < 6) return null;
    const candidates = pool.filter(w => !usedSet.has('dyn_' + w.id));
    const src = candidates.length ? candidates : pool;
    const tgt = src[Math.floor(Math.random() * src.length)];
    const title = safeLoc(tgt.title);
    const kindRoll = Math.random();

    if (kindRoll < 0.55 && tgt.author) {
      const trueAuthor = safeLoc(tgt.author);
      if (trueAuthor && trueAuthor.length > 1) {
        const otherAuthors = Array.from(new Set(
          pool.map(w => safeLoc(w.author)).filter(a => a && a !== trueAuthor)
        )).sort(() => Math.random() - 0.5).slice(0, 3);
        if (otherAuthors.length === 3) {
          const sh = shuffleFY([trueAuthor].concat(otherAuthors), 0);
          return {
            key: 'dyn_' + tgt.id,
            q: (tgt.format === 'anime' ? '🏢 أي استوديو أنتج أنمي «' : '✍️ من مؤلف عمل «') + title + '»؟',
            opts: sh.opts,
            correctIdx: sh.correctIdx,
            coverUrl: tgt.coverUrl || '',
            source: 'catalog'
          };
        }
      }
    }
    if (tgt.year && Number(tgt.year) > 1970) {
      const y = Number(tgt.year);
      const fakeYears = new Set();
      [y - 3, y - 2, y - 1, y + 1, y + 2, y + 3, y - 4, y + 4]
        .filter(v => v >= 1980 && v <= 2026 && v !== y)
        .sort(() => Math.random() - 0.5)
        .slice(0, 3)
        .forEach(v => fakeYears.add(String(v)));
      if (fakeYears.size === 3) {
        const sh = shuffleFY([String(y)].concat(Array.from(fakeYears)), 0);
        return {
          key: 'dyn_' + tgt.id,
          q: '📅 في أي سنة صدر عمل «' + title + '»؟',
          opts: sh.opts,
          correctIdx: sh.correctIdx,
          coverUrl: tgt.coverUrl || '',
          source: 'catalog'
        };
      }
    }
    return null;
  }

  function genV107Question(gameType, usedIds, playersMap, roundIdx) {
    const used = new Set(Array.isArray(usedIds) ? usedIds : []);
    let effective = gameType;
    if (gameType === 'mix') {
      effective = ['blitz', 'cover', 'higher'][Number(roundIdx || 0) % 3];
    }

    if (effective === 'cover') {
      const pool = getTop100CatalogPool().filter(w => w.coverUrl);
      if (pool.length >= 4) {
        const fresh = pool.filter(w => !used.has('cov_' + w.id));
        const src = fresh.length ? fresh : pool;
        const tgt = src[Math.floor(Math.random() * src.length)];
        const sameFmt = pool.filter(w => w.id !== tgt.id && w.format === tgt.format);
        const distPool = sameFmt.length >= 3 ? sameFmt : pool.filter(w => w.id !== tgt.id);
        const dist = distPool.sort(() => Math.random() - 0.5).slice(0, 3);
        const names = [tgt].concat(dist).map(w => safeLoc(w.title));
        const sh = shuffleFY(names, 0);
        return { key: 'cov_' + tgt.id, kind: 'cover', q: '🖼️ سباق الغلاف المموّه: ما اسم هذا العمل؟', coverUrl: tgt.coverUrl, opts: sh.opts, correctIdx: sh.correctIdx };
      }
    }

    if (effective === 'higher') {
      const scored = getTop100CatalogPool().filter(w => w.coverUrl && Number(w.malScore) > 0).sort(() => Math.random() - 0.5);
      if (scored.length >= 2) {
        const a = scored[0];
        const b = scored.find(x => x.id !== a.id && Number(x.malScore) !== Number(a.malScore)) || scored[1];
        const na = safeLoc(a.title), nb = safeLoc(b.title);
        return {
          key: 'hi_' + a.id + '_' + b.id,
          kind: 'higher',
          q: '⚖️ أيهما أعلى تقييماً في MAL؟',
          opts: [na, nb],
          covers: [a.coverUrl, b.coverUrl],
          correctIdx: Number(a.malScore) >= Number(b.malScore) ? 0 : 1,
          note: na + ' (★' + a.malScore + ')  vs  ' + nb + ' (★' + b.malScore + ')'
        };
      }
    }

    if (effective === 'spotlight') {
      const pList = Object.values(playersMap || {}).slice(0, 6);
      const freshP = V107_SPOTLIGHT_PROMPTS.filter((_, i) => !used.has('sp_' + i));
      const srcP = freshP.length ? freshP : V107_SPOTLIGHT_PROMPTS;
      const promptTxt = srcP[Math.floor(Math.random() * srcP.length)];
      const pIdx = V107_SPOTLIGHT_PROMPTS.indexOf(promptTxt);
      const opts = pList.length >= 2
        ? pList.map(p => p.name || 'Player')
        : ['أنا بالتأكيد 😎', 'مدير المجموعة 👑', 'أهدأ عضو 🤫', 'الكل بلا استثناء 😂'];
      return { key: 'sp_' + pIdx, kind: 'spotlight', q: '🎭 ' + promptTxt, opts, correctIdx: -1 };
    }

    // Blitz: 40% dynamic catalog question, 60% handcrafted 85+ bank
    if (Math.random() < 0.4) {
      const dyn = buildDynamicCatalogQuestion(used);
      if (dyn) return Object.assign({ kind: 'blitz' }, dyn);
    }
    const freshB = V107_BLITZ_BANK.filter((_, i) => !used.has('bz_' + i));
    const srcB = freshB.length ? freshB : V107_BLITZ_BANK;
    const picked = srcB[Math.floor(Math.random() * srcB.length)];
    const bIdx = V107_BLITZ_BANK.indexOf(picked);
    const sh = shuffleFY(picked.opts, picked.ans);
    return { key: 'bz_' + bIdx, kind: 'blitz', q: picked.q, opts: sh.opts, correctIdx: sh.correctIdx, source: 'bank' };
  }

  function buildImpostorRound(playersMap) {
    const uids = Object.keys(playersMap || {});
    const impostorUid = uids.length ? uids[Math.floor(Math.random() * uids.length)] : '';
    const pool = getTop100CatalogPool().filter(w => w.coverUrl);
    const src = pool.length ? pool : [{ id: 'one-piece', title: { ar: 'ون بيس', en: 'One Piece' }, coverUrl: '', genres: ['action'] }];
    const secret = src[Math.floor(Math.random() * src.length)];
    const secretTitle = safeLoc(secret.title);
    const distractors = src.filter(w => w.id !== secret.id).sort(() => Math.random() - 0.5).slice(0, 5).map(w => safeLoc(w.title));
    const sh = shuffleFY([secretTitle].concat(distractors), 0);
    return {
      impostorUid,
      secretId: secret.id,
      secretTitle,
      secretCover: secret.coverUrl || '',
      secretGenre: (Array.isArray(secret.genres) && secret.genres[0]) ? secret.genres[0] : 'anime',
      guessOpts: sh.opts,
      guessCorrectIdx: sh.correctIdx,
      clues: {},
      votes: {},
      impostorGuess: -1,
      winner: ''
    };
  }

  /* -------------------------------------------------------------------------
     3. DUEL 1v1 TACTICAL X-O BOT & WIN CHECKER
     ------------------------------------------------------------------------- */
  const XO_LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];

  function checkXoWinner(board) {
    for (const ln of XO_LINES) {
      const [a, b, c] = ln;
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return { winner: board[a], line: ln };
      }
    }
    if (board.every(c => c)) return { winner: 'draw', line: [] };
    return null;
  }

  function v107ComputeXoBotMove(board, botMark) {
    const b = Array.isArray(board) ? board.slice(0, 9) : Array(9).fill('');
    const opp = botMark === 'X' ? 'O' : 'X';
    const empty = [];
    for (let i = 0; i < 9; i++) if (!b[i]) empty.push(i);
    if (!empty.length) return -1;
    // 1. Play winning move
    for (const i of empty) {
      b[i] = botMark;
      if (checkXoWinner(b)?.winner === botMark) return i;
      b[i] = '';
    }
    // 2. Block opponent winning move
    for (const i of empty) {
      b[i] = opp;
      if (checkXoWinner(b)?.winner === opp) return i;
      b[i] = '';
    }
    // 3. Center, then corners, then random
    if (!b[4]) return 4;
    const corners = [0, 2, 6, 8].filter(i => !b[i]);
    if (corners.length) return corners[Math.floor(Math.random() * corners.length)];
    return empty[Math.floor(Math.random() * empty.length)];
  }

  /* -------------------------------------------------------------------------
     4. ARENA STATE, FIRESTORE ATOMIC TRANSACTIONS & REAL-TIME SYNC
     ------------------------------------------------------------------------- */
  const BOT_UID = '__sayro_bot__';
  let arenaGroupId = '';
  let arenaUnsub = null;
  let arenaSetupState = { gameType: 'blitz', mode: 'ffa', totalRounds: 5, roundSec: 15, duelSub: 'xo', duelSeatMode: 'open', inviteUid: '' };
  let localElimOpts = {}; // { roundKey: [idx1, idx2] }
  let localDoubleRound = '';
  let localImpRevealed = false;
  let lastReactionId = '';
  let lastRevealSfxKey = '';
  let advLockKey = '';

  function ensureV107ArenaRoot() {
    let root = document.getElementById('sayro-arcade-arena-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'sayro-arcade-arena-root';
      root.className = 'hidden';
      document.body.appendChild(root);
    }
    return root;
  }

  function ensureV108ArcadeNeutralStyles() {
    if (document.getElementById('sayro-v108-arcade-styles')) return;
    const st = document.createElement('style');
    st.id = 'sayro-v108-arcade-styles';
    st.textContent = [
      '#sayro-arcade-arena-root { position: fixed; inset: 0; z-index: 99960; background: radial-gradient(circle at 50% 0%, rgba(225,29,72,0.16), #08090f 52%); display: flex; flex-direction: column; height: 100dvh; max-height: 100dvh; overflow: hidden; color: #f4f4f5; }',
      '#sayro-arcade-arena-root.hidden { display: none !important; }',
      '.v107-arena-header { padding: max(12px, env(safe-area-inset-top)) 14px 12px; background: rgba(14,16,24,0.92); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); border-bottom: 1px solid rgba(255,255,255,0.1); display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-shrink: 0; }',
      '.v107-arena-stage { flex: 1; min-height: 0; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 16px 14px 20px; }',
      '.v107-arena-footer { padding: 10px 12px max(12px, env(safe-area-inset-bottom)); background: rgba(12,14,21,0.96); border-top: 1px solid rgba(255,255,255,0.1); flex-shrink: 0; }',
      '.v107-game-card { width: 100%; text-align: center; padding: 14px 10px; border-radius: 18px; background: #121520; border: 1.5px solid rgba(255,255,255,0.1); transition: transform 0.16s ease, border-color 0.16s ease, background 0.16s ease; cursor: pointer; }',
      '.v107-game-card:active { transform: scale(0.97); }',
      '.v107-game-card.is-picked { background: linear-gradient(145deg, rgba(225,29,72,0.22), rgba(139,92,246,0.18)); border-color: var(--accent, #e11d48); box-shadow: 0 10px 26px rgba(225,29,72,0.22); }',
      '.v107-opt-btn { width: 100%; padding: 13px 14px; border-radius: 16px; background: #121520; border: 1.5px solid rgba(255,255,255,0.12); color: #f4f4f5; font-size: 13px; font-weight: 800; text-align: start; transition: transform 0.15s ease, border-color 0.15s ease, background 0.15s ease; cursor: pointer; }',
      '.v107-opt-btn:active:not(:disabled) { transform: scale(0.98); }',
      '.v107-opt-btn:disabled { cursor: default; }',
      '.v107-opt-btn.is-elim { opacity: 0.28; text-decoration: line-through; pointer-events: none; }',
      '.v107-opt-btn.is-selected { background: linear-gradient(135deg, rgba(59,130,246,0.28), rgba(139,92,246,0.3)) !important; border-color: #818cf8 !important; color: #eef2ff !important; box-shadow: 0 0 0 1px rgba(129,140,248,0.45), 0 8px 20px rgba(99,102,241,0.22) !important; }',
      '.v107-opt-btn.is-correct { background: rgba(16,185,129,0.26) !important; border-color: #34d399 !important; color: #d1fae5 !important; }',
      '.v107-opt-btn.is-wrong { background: rgba(244,63,94,0.24) !important; border-color: #fb7185 !important; color: #ffe4e6 !important; }',
      '.v107-xo-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; max-width: 290px; margin: 0 auto; }',
      '.v107-xo-cell { aspect-ratio: 1; border-radius: 18px; background: #121520; border: 1.5px solid rgba(255,255,255,0.14); font-size: 36px; font-weight: 900; color: #fff; display: flex; align-items: center; justify-content: center; transition: transform 0.14s ease, border-color 0.14s ease; }',
      '.v107-xo-cell.is-x { color: #fb7185; border-color: rgba(251,113,133,0.45); background: rgba(225,29,72,0.12); }',
      '.v107-xo-cell.is-o { color: #38bdf8; border-color: rgba(56,189,248,0.45); background: rgba(56,189,248,0.12); }',
      '.v107-xo-cell.is-win { box-shadow: 0 0 0 2px #fbbf24, 0 0 24px rgba(251,191,36,0.4); border-color: #fbbf24; }',
      '.v107-reflex-pad { width: 100%; min-height: 220px; border-radius: 26px; border: 2px solid rgba(255,255,255,0.16); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; font-weight: 900; color: #fff; transition: background 0.12s ease, transform 0.1s ease; }',
      '.v107-reflex-pad.is-wait { background: #141824; border-color: rgba(255,255,255,0.14); color: #cbd5e1; }',
      '.v107-reflex-pad.is-go { background: linear-gradient(135deg, #059669, #10b981); border-color: #6ee7b7; box-shadow: 0 18px 44px rgba(16,185,129,0.4); }',
      '.v107-reflex-pad.is-trap { background: linear-gradient(135deg, #9f1239, #e11d48); border-color: #fda4af; box-shadow: 0 18px 44px rgba(225,29,72,0.4); }',
      '.v107-imp-card { padding: 28px 18px; border-radius: 24px; background: linear-gradient(145deg, #141826, #0d1018); border: 1.5px solid rgba(255,255,255,0.16); cursor: pointer; box-shadow: 0 18px 44px rgba(0,0,0,0.45); }',
      '.v107-imp-card.is-impostor { background: linear-gradient(145deg, rgba(159,18,57,0.38), #120912); border-color: rgba(251,113,133,0.55); }',
      '.v107-podium-col { border-radius: 18px; padding-left: 8px; padding-right: 8px; background: #131622; border: 1px solid rgba(255,255,255,0.12); }',
      '.v107-podium-1 { background: linear-gradient(180deg, rgba(251,191,36,0.22), #151824); border-color: rgba(251,191,36,0.5); }',
      '.v107-podium-2 { background: linear-gradient(180deg, rgba(148,163,184,0.2), #131622); border-color: rgba(148,163,184,0.4); }',
      '.v107-podium-3 { background: linear-gradient(180deg, rgba(217,119,6,0.18), #131622); border-color: rgba(217,119,6,0.38); }',
      '#v107-float-layer { position: fixed; inset: 0; pointer-events: none; z-index: 99965; overflow: hidden; }',
      '.v107-float-pill { position: absolute; bottom: 110px; padding: 6px 12px; border-radius: 999px; background: rgba(15,18,28,0.88); border: 1px solid rgba(255,255,255,0.18); color: #fff; font-size: 13px; font-weight: 800; display: inline-flex; align-items: center; gap: 6px; animation: v107FloatUp 2.3s cubic-bezier(0.22,1,0.36,1) forwards; }',
      '@keyframes v107FloatUp { 0% { opacity: 0; transform: translateY(16px) scale(0.85); } 18% { opacity: 1; transform: translateY(0) scale(1); } 100% { opacity: 0; transform: translateY(-240px) scale(1.1); } }',
      '#v107-confetti-canvas { position: fixed; inset: 0; pointer-events: none; z-index: 99964; }'
    ].join('\n');
    (document.head || document.documentElement).appendChild(st);
  }
  let confettiActive = false;

  function myUid() { return typeof getCurrentUid === 'function' ? getCurrentUid() : ''; }
  function myProfileObj() {
    const u = typeof getActiveUser === 'function' ? getActiveUser() : { name: 'Player' };
    const p = (typeof state !== 'undefined' && state.userProfile) || {};
    return {
      uid: myUid(),
      name: (u && u.name) || 'Player',
      avatarUrl: p.avatarUrl || '',
      avatarEmoji: p.avatarEmoji || '⚡',
      avatarBg: p.avatarBg || '#e11d48'
    };
  }

  function getGroupObj(gid) {
    return (typeof state !== 'undefined' && state.groups && state.groups[gid]) || null;
  }

  async function mutateActiveGameTx(gid, mutatorFn) {
    if (!gid || typeof fb === 'undefined' || !fb.db || !fb.fsMod) return false;
    const ref = fb.fsMod.doc(fb.db, 'groups', String(gid));
    try {
      await fb.fsMod.runTransaction(fb.db, async (tx) => {
        const snap = await tx.get(ref);
        if (!snap.exists()) return;
        const cur = snap.data().activeGame || null;
        const next = mutatorFn(cur ? JSON.parse(JSON.stringify(cur)) : null);
        if (next === undefined) return;
        tx.update(ref, { activeGame: next, updatedAt: Date.now() });
      });
      return true;
    } catch { return false; }
  }

  function spawnV107FloatReaction(emoji, senderName) {
    const layer = document.getElementById('v107-float-layer');
    if (!layer || !emoji) return;
    SayroArcadeAudio.playSfx('react');
    for (let i = 0; i < 2; i++) {
      const p = document.createElement('div');
      p.className = 'v107-float-pill';
      p.style.left = (10 + Math.floor(Math.random() * 72)) + '%';
      p.style.animationDelay = (i * 0.14) + 's';
      p.innerHTML = '<span style="font-size:17px;line-height:1;">' + escapeHTML(emoji) + '</span>' + (i === 0 && senderName ? '<span>' + escapeHTML(senderName) + '</span>' : '');
      layer.appendChild(p);
      setTimeout(() => p.remove(), 2500);
    }
  }

  async function sendV107ArenaReaction(gid, emoji) {
    if (!gid || !emoji || typeof fb === 'undefined' || !fb.db || !fb.fsMod) return;
    const me = myProfileObj();
    const rObj = { id: 'ar_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5), emoji, sender: me.name, ts: Date.now() };
    lastReactionId = rObj.id;
    spawnV107FloatReaction(emoji, me.name);
    try {
      await fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'groups', String(gid)), { 'activeGame.lastReaction': rObj, updatedAt: Date.now() });
    } catch {}
  }

  function startV107Confetti() {
    if (confettiActive) return;
    const c = document.getElementById('v107-confetti-canvas');
    if (!c) return;
    confettiActive = true;
    c.width = window.innerWidth;
    c.height = window.innerHeight;
    const ctx = c.getContext('2d');
    const colors = ['#e11d48', '#fbbf24', '#10b981', '#38bdf8', '#a78bfa', '#ffffff'];
    const parts = Array.from({ length: 75 }, () => ({
      x: Math.random() * c.width,
      y: -20 - Math.random() * 140,
      vx: (Math.random() - 0.5) * 4,
      vy: 2.5 + Math.random() * 4.5,
      sz: 5 + Math.random() * 6,
      rot: Math.random() * 6.28,
      col: colors[Math.floor(Math.random() * colors.length)]
    }));
    let frames = 0;
    const step = () => {
      if (!confettiActive || frames++ > 160) {
        confettiActive = false;
        ctx.clearRect(0, 0, c.width, c.height);
        return;
      }
      ctx.clearRect(0, 0, c.width, c.height);
      parts.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.rot += 0.1;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        ctx.fillStyle = p.col; ctx.fillRect(-p.sz / 2, -p.sz / 2, p.sz, p.sz * 0.6);
        ctx.restore();
      });
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  /* -------------------------------------------------------------------------
     5. LOBBY, SEATS, GAME ACTIONS & PHASE ADVANCEMENT
     ------------------------------------------------------------------------- */
  async function v107CreateLobby(gid) {
    const me = myProfileObj();
    if (!gid || !me.uid) return;
    SayroArcadeAudio.playSfx('join');
    const now = Date.now();
    const s = arenaSetupState;
    const isDuel = s.gameType === 'duel1v1';
    const players = {};
    if (!isDuel || s.duelSeatMode !== 'referee') {
      players[me.uid] = Object.assign({}, me, { ready: true, team: 'red', streak: 0, used5050: false, usedDouble: false });
    }
    const duelSeats = isDuel ? {
      p1: s.duelSeatMode === 'referee' ? null : me.uid,
      p2: null,
      invitedUid: (s.duelSeatMode === 'invite' && s.inviteUid) ? s.inviteUid : '',
      seatMode: s.duelSeatMode,
      subGame: s.duelSub || 'xo',
      crownStreak: 0
    } : null;

    const gameObj = {
      v: 107,
      id: 'arc107_' + now,
      active: true,
      phase: 'lobby',
      gameType: s.gameType,
      mode: isDuel ? '1v1' : s.mode,
      totalRounds: isDuel && s.duelSub === 'xo' ? 1 : (isDuel && s.duelSub === 'reflex' ? 5 : Number(s.totalRounds || 5)),
      roundSec: Number(s.roundSec || 15),
      roundIdx: 0,
      hostUid: me.uid,
      hostName: me.name,
      players,
      scores: isDuel ? {} : { [me.uid]: 0 },
      predictions: {},
      usedIds: [],
      duel: duelSeats,
      createdAt: now,
      updatedAt: now
    };
    await mutateActiveGameTx(gid, () => gameObj);
    renderV107Arena();
  }

  async function v107ToggleJoinLobby(gid, team) {
    const me = myProfileObj();
    if (!gid || !me.uid) return;
    SayroArcadeAudio.playSfx('join');
    await mutateActiveGameTx(gid, (g) => {
      if (!g || !g.active || g.phase !== 'lobby') return undefined;
      if (!g.players) g.players = {};
      if (!g.scores) g.scores = {};
      if (g.players[me.uid] && !team) {
        delete g.players[me.uid];
      } else {
        const redCnt = Object.values(g.players).filter(p => p.team === 'red').length;
        const blueCnt = Object.values(g.players).filter(p => p.team === 'blue').length;
        const assignedTeam = team || (redCnt <= blueCnt ? 'red' : 'blue');
        g.players[me.uid] = Object.assign({}, me, { ready: true, team: assignedTeam, streak: 0, used5050: false, usedDouble: false });
        if (g.scores[me.uid] === undefined) g.scores[me.uid] = 0;
      }
      return g;
    });
  }

  async function v107ClaimDuelSeat(gid, slot, useBot) {
    const me = myProfileObj();
    if (!gid) return;
    SayroArcadeAudio.playSfx('join');
    await mutateActiveGameTx(gid, (g) => {
      if (!g || !g.active || !g.duel) return undefined;
      if (!g.players) g.players = {};
      if (!g.scores) g.scores = {};
      if (useBot) {
        g.duel.p2 = BOT_UID;
        g.duel.invitedUid = '';
        g.players[BOT_UID] = { uid: BOT_UID, name: '🤖 بوت سايرو', avatarEmoji: '🤖', avatarBg: '#8b5cf6', ready: true, team: 'blue' };
        g.scores[BOT_UID] = 0;
        return g;
      }
      if (!me.uid) return undefined;
      if (slot === 'decline') {
        if (g.duel.invitedUid === me.uid) g.duel.invitedUid = '';
        return g;
      }
      if (slot === 'p1' && (!g.duel.p1 || g.duel.p1 === me.uid)) {
        g.duel.p1 = me.uid;
        g.players[me.uid] = Object.assign({}, me, { ready: true, team: 'red' });
        g.scores[me.uid] = 0;
      } else if (slot === 'p2' && (!g.duel.p2 || g.duel.p2 === BOT_UID) && g.duel.p1 !== me.uid) {
        g.duel.p2 = me.uid;
        g.duel.invitedUid = '';
        g.players[me.uid] = Object.assign({}, me, { ready: true, team: 'blue' });
        g.scores[me.uid] = 0;
      }
      return g;
    });
  }

  async function v107SpectatorPredict(gid, targetUid) {
    const uid = myUid();
    if (!gid || !uid || !targetUid) return;
    SayroArcadeAudio.playSfx('click');
    await mutateActiveGameTx(gid, (g) => {
      if (!g || !g.active) return undefined;
      if (!g.predictions) g.predictions = {};
      g.predictions[uid] = targetUid;
      return g;
    });
  }

  async function v107StartMatch(gid) {
    const now = Date.now();
    SayroArcadeAudio.playSfx('go');
    localElimOpts = {};
    localDoubleRound = '';
    localImpRevealed = false;
    await mutateActiveGameTx(gid, (g) => {
      if (!g || !g.active || g.phase !== 'lobby') return undefined;
      const pCount = Object.keys(g.players || {}).length;
      if (g.gameType === 'impostor' && pCount < 3) return undefined;
      if (g.gameType === 'duel1v1') {
        if (!g.duel || !g.duel.p1 || !g.duel.p2) return undefined;
        g.scores = { [g.duel.p1]: 0, [g.duel.p2]: 0 };
        if (g.duel.subGame === 'xo') {
          g.phase = 'xo_play';
          g.xo = { board: Array(9).fill(''), turnUid: g.duel.p1, marks: { [g.duel.p1]: 'X', [g.duel.p2]: 'O' }, winLine: [], winnerUid: '' };
          g.phaseEndsAt = now + 10000;
        } else if (g.duel.subGame === 'reflex') {
          g.phase = 'reflex_play';
          const delay = 1800 + Math.floor(Math.random() * 2400);
          g.reflex = { signalAt: now + delay, isTrap: Math.random() < 0.25, tappedBy: '', reactionMs: 0, note: '' };
          g.phaseEndsAt = now + delay + 3500;
        } else {
          const q = genV107Question('higher', [], g.players, 0);
          g.phase = 'question';
          g.currentQ = q;
          g.usedIds = [q.key];
          g.answers = {};
          g.phaseEndsAt = now + 12000;
        }
        return g;
      }
      if (g.gameType === 'impostor') {
        g.phase = 'imp_role';
        g.impostor = buildImpostorRound(g.players);
        g.phaseEndsAt = now + 6000;
        return g;
      }
      const q = genV107Question(g.gameType, [], g.players, 0);
      g.phase = 'question';
      g.roundIdx = 0;
      g.currentQ = q;
      g.usedIds = [q.key];
      g.answers = {};
      g.phaseEndsAt = now + (Number(g.roundSec) || 15) * 1000;
      return g;
    });
  }

  function v107UsePowerUp(gid, kind) {
    const g = getGroupObj(gid)?.activeGame;
    const uid = myUid();
    if (!g || g.phase !== 'question' || !uid || !g.players || !g.players[uid]) return;
    const rk = g.id + '_' + g.roundIdx;
    if (kind === '5050' && !g.players[uid].used5050 && g.currentQ && g.currentQ.opts.length >= 4) {
      const wrong = g.currentQ.opts.map((_, i) => i).filter(i => i !== g.currentQ.correctIdx).sort(() => Math.random() - 0.5).slice(0, 2);
      localElimOpts[rk] = wrong;
      SayroArcadeAudio.playSfx('click');
      mutateActiveGameTx(gid, (cur) => { if (cur?.players?.[uid]) cur.players[uid].used5050 = true; return cur; });
      renderV107Arena();
    } else if (kind === 'double' && !g.players[uid].usedDouble) {
      localDoubleRound = rk;
      SayroArcadeAudio.playSfx('go');
      mutateActiveGameTx(gid, (cur) => { if (cur?.players?.[uid]) cur.players[uid].usedDouble = true; return cur; });
      renderV107Arena();
    }
  }

  async function v107SubmitAnswer(gid, optIdx) {
    const uid = myUid();
    const now = Date.now();
    if (!gid || !uid) return;
    const gLocal = getGroupObj(gid)?.activeGame;
    if (!gLocal || gLocal.phase !== 'question' || (gLocal.answers && gLocal.answers[uid])) return;
    const rk = gLocal.id + '_' + gLocal.roundIdx;
    const isDouble = localDoubleRound === rk;
    SayroArcadeAudio.playSfx('lock');

    await mutateActiveGameTx(gid, (g) => {
      if (!g || g.phase !== 'question' || (g.answers && g.answers[uid])) return undefined;
      if (!g.players || !g.players[uid]) return undefined;
      if (!g.answers) g.answers = {};
      if (!g.scores) g.scores = {};
      const totalMs = Math.max(5000, (Number(g.roundSec) || 15) * 1000);
      const rem = Math.max(0, Number(g.phaseEndsAt || 0) - now);
      let earned = 0;
      if (g.currentQ.correctIdx === -1) {
        earned = 50;
      } else if (Number(optIdx) === Number(g.currentQ.correctIdx)) {
        const base = g.currentQ.kind === 'cover' ? (60 + Math.round((rem / totalMs) * 140)) : (100 + Math.round((rem / totalMs) * 60));
        const nextSt = Number(g.players[uid].streak || 0) + 1;
        g.players[uid].streak = nextSt;
        earned = (base + Math.min(80, (nextSt - 1) * 20)) * (isDouble ? 2 : 1);
      } else {
        g.players[uid].streak = 0;
      }
      g.answers[uid] = { opt: Number(optIdx), ts: now, earned };
      g.scores[uid] = Number(g.scores[uid] || 0) + earned;
      const activeIds = Object.keys(g.players).filter(id => id !== BOT_UID);
      if (activeIds.length > 0 && activeIds.every(id => g.answers[id])) {
        g.phaseEndsAt = Math.min(Number(g.phaseEndsAt || now), now + 650);
      }
      return g;
    });
  }

  async function v107SubmitImpostorClue(gid) {
    const uid = myUid();
    const inp = document.getElementById('v107-imp-clue-inp');
    const txt = (inp ? inp.value : '').trim().slice(0, 70);
    if (!gid || !uid || !txt) return;
    SayroArcadeAudio.playSfx('click');
    await mutateActiveGameTx(gid, (g) => {
      if (!g || g.phase !== 'imp_clue' || !g.impostor) return undefined;
      if (!g.impostor.clues) g.impostor.clues = {};
      g.impostor.clues[uid] = txt;
      const pIds = Object.keys(g.players || {});
      if (pIds.length && pIds.every(id => g.impostor.clues[id])) {
        g.phaseEndsAt = Math.min(Number(g.phaseEndsAt || Date.now()), Date.now() + 500);
      }
      return g;
    });
  }

  async function v107SubmitImpostorVote(gid, targetUid) {
    const uid = myUid();
    if (!gid || !uid || !targetUid || targetUid === uid) return;
    SayroArcadeAudio.playSfx('click');
    await mutateActiveGameTx(gid, (g) => {
      if (!g || g.phase !== 'imp_vote' || !g.impostor) return undefined;
      if (!g.impostor.votes) g.impostor.votes = {};
      g.impostor.votes[uid] = targetUid;
      const pIds = Object.keys(g.players || {});
      if (pIds.length && pIds.every(id => g.impostor.votes[id])) {
        g.phaseEndsAt = Math.min(Number(g.phaseEndsAt || Date.now()), Date.now() + 500);
      }
      return g;
    });
  }

  async function v107SubmitImpostorGuess(gid, optIdx) {
    const uid = myUid();
    if (!gid || !uid) return;
    await mutateActiveGameTx(gid, (g) => {
      if (!g || g.phase !== 'imp_guess' || !g.impostor || g.impostor.impostorUid !== uid) return undefined;
      g.impostor.impostorGuess = Number(optIdx);
      const stole = Number(optIdx) === Number(g.impostor.guessCorrectIdx);
      g.impostor.winner = stole ? 'impostor' : 'crew';
      if (!g.scores) g.scores = {};
      if (stole) {
        g.scores[uid] = Number(g.scores[uid] || 0) + 300;
      } else {
        Object.keys(g.players || {}).forEach(id => { if (id !== uid) g.scores[id] = Number(g.scores[id] || 0) + 150; });
      }
      g.phase = 'finished';
      return g;
    });
    SayroArcadeAudio.playSfx('victory');
  }

  async function v107PlayXoCell(gid, cellIdx, forcedUid) {
    const uid = forcedUid || myUid();
    if (!gid || !uid || cellIdx < 0 || cellIdx > 8) return;
    SayroArcadeAudio.playSfx('click');
    const now = Date.now();
    await mutateActiveGameTx(gid, (g) => {
      if (!g || g.phase !== 'xo_play' || !g.xo || g.xo.turnUid !== uid || g.xo.board[cellIdx]) return undefined;
      const mark = g.xo.marks[uid] || 'X';
      g.xo.board[cellIdx] = mark;
      const res = checkXoWinner(g.xo.board);
      if (res) {
        g.xo.winLine = res.line || [];
        if (res.winner === 'draw') {
          g.xo.winnerUid = 'draw';
        } else {
          g.xo.winnerUid = uid;
          g.scores[uid] = Number(g.scores[uid] || 0) + 100;
          g.duel.crownStreak = (g.duel.crownUid === uid ? Number(g.duel.crownStreak || 0) : 0) + 1;
          g.duel.crownUid = uid;
        }
        g.phase = 'finished';
      } else {
        const nextUid = uid === g.duel.p1 ? g.duel.p2 : g.duel.p1;
        g.xo.turnUid = nextUid;
        g.phaseEndsAt = now + 10000;
      }
      return g;
    });
  }

  async function v107TapReflex(gid, forcedUid) {
    const uid = forcedUid || myUid();
    const now = Date.now();
    if (!gid || !uid) return;
    await mutateActiveGameTx(gid, (g) => {
      if (!g || g.phase !== 'reflex_play' || !g.reflex || g.reflex.tappedBy) return undefined;
      if (uid !== g.duel.p1 && uid !== g.duel.p2) return undefined;
      const opp = uid === g.duel.p1 ? g.duel.p2 : g.duel.p1;
      g.reflex.tappedBy = uid;
      if (now < Number(g.reflex.signalAt || 0)) {
        g.scores[uid] = Math.max(0, Number(g.scores[uid] || 0) - 1);
        g.reflex.note = '⚠️ ' + (g.players[uid]?.name || '') + ' ضغط مبكراً! (-1)';
        SayroArcadeAudio.playSfx('trap');
      } else if (g.reflex.isTrap) {
        g.scores[uid] = Math.max(0, Number(g.scores[uid] || 0) - 1);
        g.reflex.note = '🔴 ' + (g.players[uid]?.name || '') + ' وقع في الفخ! (-1)';
        SayroArcadeAudio.playSfx('trap');
      } else {
        g.reflex.reactionMs = Math.max(40, now - Number(g.reflex.signalAt));
        g.scores[uid] = Number(g.scores[uid] || 0) + 1;
        g.reflex.note = '⚡ ' + (g.players[uid]?.name || '') + ' الأسرع بـ ' + g.reflex.reactionMs + 'ms (+1)';
        SayroArcadeAudio.playSfx('correct', 3);
      }
      if (Number(g.scores[uid] || 0) >= 3) {
        g.duel.crownStreak = (g.duel.crownUid === uid ? Number(g.duel.crownStreak || 0) : 0) + 1;
        g.duel.crownUid = uid;
        g.phase = 'finished';
      } else {
        g.phase = 'reflex_reveal';
        g.phaseEndsAt = now + 2200;
      }
      return g;
    });
  }

  async function v107AdvancePhase(gid, g) {
    if (!gid || !g) return;
    const lock = g.id + '_' + g.roundIdx + '_' + g.phase;
    if (advLockKey === lock) return;
    advLockKey = lock;
    const now = Date.now();
    await mutateActiveGameTx(gid, (cur) => {
      if (!cur || !cur.active || cur.phase !== g.phase || cur.roundIdx !== g.roundIdx) return undefined;
      if (cur.phase === 'question') {
        cur.phase = 'reveal';
        cur.phaseEndsAt = now + 3200;
      } else if (cur.phase === 'reveal') {
        const nextIdx = Number(cur.roundIdx || 0) + 1;
        if (nextIdx >= Number(cur.totalRounds || 5)) {
          cur.phase = 'finished';
        } else {
          const nq = genV107Question(cur.gameType, cur.usedIds || [], cur.players, nextIdx);
          cur.phase = 'question';
          cur.roundIdx = nextIdx;
          cur.currentQ = nq;
          cur.usedIds = (cur.usedIds || []).concat([nq.key]);
          cur.answers = {};
          cur.phaseEndsAt = now + (Number(cur.roundSec) || 15) * 1000;
        }
      } else if (cur.phase === 'imp_role') {
        cur.phase = 'imp_clue';
        cur.phaseEndsAt = now + 35000;
      } else if (cur.phase === 'imp_clue') {
        cur.phase = 'imp_vote';
        cur.phaseEndsAt = now + 25000;
      } else if (cur.phase === 'imp_vote') {
        const tally = {};
        Object.values(cur.impostor.votes || {}).forEach(v => { tally[v] = (tally[v] || 0) + 1; });
        const sorted = Object.entries(tally).sort((a, b) => b[1] - a[1]);
        const accused = sorted[0] ? sorted[0][0] : '';
        if (accused && accused === cur.impostor.impostorUid) {
          cur.phase = 'imp_guess';
          cur.phaseEndsAt = now + 15000;
        } else {
          cur.impostor.winner = 'impostor';
          if (!cur.scores) cur.scores = {};
          cur.scores[cur.impostor.impostorUid] = Number(cur.scores[cur.impostor.impostorUid] || 0) + 250;
          cur.phase = 'finished';
        }
      } else if (cur.phase === 'imp_guess') {
        cur.impostor.winner = 'crew';
        if (!cur.scores) cur.scores = {};
        Object.keys(cur.players || {}).forEach(id => { if (id !== cur.impostor.impostorUid) cur.scores[id] = Number(cur.scores[id] || 0) + 150; });
        cur.phase = 'finished';
      } else if (cur.phase === 'xo_play') {
        const move = v107ComputeXoBotMove(cur.xo.board, cur.xo.marks[cur.xo.turnUid]);
        if (move >= 0) {
          cur.xo.board[move] = cur.xo.marks[cur.xo.turnUid];
          const res = checkXoWinner(cur.xo.board);
          if (res) {
            cur.xo.winLine = res.line || [];
            cur.xo.winnerUid = res.winner === 'draw' ? 'draw' : cur.xo.turnUid;
            cur.phase = 'finished';
          } else {
            cur.xo.turnUid = cur.xo.turnUid === cur.duel.p1 ? cur.duel.p2 : cur.duel.p1;
            cur.phaseEndsAt = now + 10000;
          }
        }
      } else if (cur.phase === 'reflex_play' || cur.phase === 'reflex_reveal') {
        const delay = 1800 + Math.floor(Math.random() * 2400);
        cur.phase = 'reflex_play';
        cur.reflex = { signalAt: now + delay, isTrap: Math.random() < 0.25, tappedBy: '', reactionMs: 0, note: '' };
        cur.phaseEndsAt = now + delay + 3500;
      }
      return cur;
    });
  }

  async function v107KingOfTheHillChallenge(gid) {
    const me = myProfileObj();
    if (!gid || !me.uid) return;
    SayroArcadeAudio.playSfx('go');
    const now = Date.now();
    await mutateActiveGameTx(gid, (g) => {
      if (!g || !g.duel) return undefined;
      const champUid = g.duel.crownUid || g.duel.p1;
      if (me.uid === champUid) return undefined;
      g.phase = 'lobby';
      g.id = 'arc107_' + now;
      g.duel.p1 = champUid;
      g.duel.p2 = me.uid;
      g.duel.invitedUid = '';
      if (!g.players) g.players = {};
      g.players[me.uid] = Object.assign({}, me, { ready: true, team: 'blue' });
      g.scores = { [champUid]: 0, [me.uid]: 0 };
      g.predictions = {};
      return g;
    });
  }

  async function v107EndGame(gid) {
    if (!gid) return;
    SayroArcadeAudio.stopMusic();
    await mutateActiveGameTx(gid, () => null);
    closeV107ArcadeArena(true);
  }

  /* -------------------------------------------------------------------------
     6. LIVE CHAT CARD + FULL-SCREEN ARENA RENDERER (DOM-PRESERVING)
     ------------------------------------------------------------------------- */
  const GAME_META = {
    blitz:     { icon: '⚡', title: 'بليتز الأوتاكو', sub: 'أسئلة أنمي وكتالوج + قدرات' },
    cover:     { icon: '🖼️', title: 'سباق الغلاف', sub: 'اكشف الغلاف المموّه أسرع' },
    impostor:  { icon: '🕵️‍♂️', title: 'الدخيل (Impostor)', sub: '3+ لاعبين • اكتشف الجاسوس' },
    duel1v1:   { icon: '⚔️', title: 'مواجهة 1 ضد 1', sub: 'X-O / سرعة بديهة / أعلى أم أقل' },
    spotlight: { icon: '🎭', title: 'كرسي الصراحة', sub: 'تصويت مرح بأسماء الأعضاء' },
    mix:       { icon: '🎲', title: 'كوكتيل سايرو', sub: 'تبديل تلقائي كل جولة' }
  };

  function renderV100GroupArcadeCardHTML(groupId, room) {
    if (!room || !room.activeGame || !room.activeGame.active) return '';
    const g = room.activeGame;
    const uid = myUid();
    const meta = GAME_META[g.gameType] || GAME_META.blitz;
    const pCnt = Object.keys(g.players || {}).length;
    const isInvited = Boolean(g.duel && g.duel.invitedUid === uid && !g.duel.p2);
    const phaseTxt = g.phase === 'lobby' ? 'بانتظار اللاعبين (' + pCnt + ')'
      : (g.phase === 'finished' ? '🏆 انتهت المباراة!' : '🔴 جارية الآن • ' + pCnt + ' لاعبين');
    return '<div class="px-3 py-2.5 bg-gradient-to-r from-rose-600/20 via-[#12141e] to-violet-600/20 border-b border-white/15 flex items-center justify-between gap-2.5">'
      + '<div class="flex items-center gap-2.5 min-w-0">'
      + '<span class="w-10 h-10 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-lg shrink-0">' + meta.icon + '</span>'
      + '<div class="min-w-0"><p class="text-xs font-black text-white truncate">' + meta.title + '</p><p class="text-[10.5px] text-zinc-300 truncate">' + phaseTxt + '</p></div></div>'
      + '<button type="button" onclick="window.openV100GroupArcade(\'' + escapeHTML(groupId) + '\')" class="px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-black shadow-lg active:scale-95 shrink-0">'
      + (isInvited ? '⚔️ لديك دعوة نزال!' : '🎮 دخول الساحة') + '</button></div>';
  }

  function openV100GroupArcade(groupId) {
    if (!groupId) return;
    if (typeof state !== 'undefined' && state.featureToggles && state.featureToggles.arcade === false) {
      if (typeof showToast === 'function') showToast('🎮 ألعاب المجموعات متوقفة مؤقتاً', 'danger');
      return;
    }
    ensureV108ArcadeNeutralStyles();
    arenaGroupId = groupId;
    const root = ensureV107ArenaRoot();
    root.classList.remove('hidden');
    SayroArcadeAudio.playSfx('click');

    if (arenaUnsub) { try { arenaUnsub(); } catch {} arenaUnsub = null; }
    if (typeof fb !== 'undefined' && fb.ready && fb.db && fb.fsMod) {
      arenaUnsub = fb.fsMod.onSnapshot(fb.fsMod.doc(fb.db, 'groups', String(groupId)), (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        if (state.groups && state.groups[groupId]) {
          state.groups[groupId].activeGame = d.activeGame || null;
        }
        const g = d.activeGame;
        if (g && g.lastReaction && g.lastReaction.id && g.lastReaction.id !== lastReactionId && (Date.now() - Number(g.lastReaction.ts || 0)) < 6000) {
          lastReactionId = g.lastReaction.id;
          spawnV107FloatReaction(g.lastReaction.emoji, g.lastReaction.sender);
        }
        renderV107Arena();
      }, () => {});
    }
    renderV107Arena();
  }

  function closeV107ArcadeArena(stopMusicFlag) {
    if (stopMusicFlag) SayroArcadeAudio.stopMusic();
    if (arenaUnsub) { try { arenaUnsub(); } catch {} arenaUnsub = null; }
    arenaGroupId = '';
    document.getElementById('sayro-arcade-arena-root')?.classList.add('hidden');
  }

  function sayroV107OnGroupDocUpdate(gid) {
    if (arenaGroupId && arenaGroupId === gid) renderV107Arena();
  }

  async function v107SendMiniChat(e) {
    if (e && e.preventDefault) e.preventDefault();
    const inp = document.getElementById('v107-mini-inp');
    const txt = (inp ? inp.value : '').trim();
    if (!txt || !arenaGroupId) return;
    inp.value = '';
    if (typeof sendSocialMessage === 'function') {
      await sendSocialMessage(null, { roomType: 'group', roomId: arenaGroupId, text: txt });
    }
  }

  function renderV107Arena() {
    ensureV108ArcadeNeutralStyles();
    const root = document.getElementById('sayro-arcade-arena-root');
    if (!root || root.classList.contains('hidden') || !arenaGroupId) return;
    const room = getGroupObj(arenaGroupId);
    const g = room && room.activeGame && room.activeGame.active ? room.activeGame : null;
    const uid = myUid();

    // Preserve active inputs across live snapshots
    const prevMini = document.getElementById('v107-mini-inp');
    const miniVal = prevMini ? prevMini.value : '';
    const miniFocus = prevMini && document.activeElement === prevMini;
    const prevClue = document.getElementById('v107-imp-clue-inp');
    const clueVal = prevClue ? prevClue.value : '';
    const clueFocus = prevClue && document.activeElement === prevClue;

    // Sync background music track
    if (!g || g.phase === 'lobby') SayroArcadeAudio.startMusic('lofi');
    else if (g.phase === 'finished') SayroArcadeAudio.stopMusic();
    else if (g.gameType === 'impostor') SayroArcadeAudio.startMusic('suspense');
    else SayroArcadeAudio.startMusic('synth');

    const isHostOrAdmin = !g || g.hostUid === uid || (room && room.ownerUid === uid) || (typeof isCloudOwner === 'function' && isCloudOwner());
    const meta = g ? (GAME_META[g.gameType] || GAME_META.blitz) : { icon: '🎮', title: 'ساحة ألعاب سايرو' };

    let stageHtml = '';

    /* --- VIEW A: SETUP SCREEN (NO ACTIVE GAME) --- */
    if (!g) {
      const s = arenaSetupState;
      const members = (room && Array.isArray(room.members) ? room.members : []).filter(id => id && id !== uid);
      stageHtml = '<div class="max-w-xl mx-auto space-y-4">'
        + '<div class="text-center space-y-1"><h2 class="text-lg font-black text-white">اختر لعبتك وابدأ السهرة 🎮</h2><p class="text-xs text-zinc-400">ساحة كاملة مع موسيقى تفاعلية ومكافآت XP حقيقية</p></div>'
        + '<div class="grid grid-cols-2 gap-2.5">'
        + Object.entries(GAME_META).map(([k, m]) => '<button type="button" onclick="window.v107SetSetup(\'gameType\',\'' + k + '\')" class="v107-game-card ' + (s.gameType === k ? 'is-picked' : '') + '"><div class="text-2xl mb-1">' + m.icon + '</div><div class="text-xs sm:text-sm font-black text-white">' + m.title + '</div><div class="text-[10.5px] text-zinc-400 mt-0.5">' + m.sub + '</div></button>').join('')
        + '</div>'
        + (s.gameType === 'duel1v1' ? (
            '<div class="p-3.5 rounded-2xl bg-[#12141e] border border-white/10 space-y-2.5 text-xs">'
            + '<strong class="text-amber-300 block">⚔️ إعدادات مواجهة 1 ضد 1:</strong>'
            + '<div class="grid grid-cols-3 gap-1.5">'
            + [['xo','⭕❌ X-O'],['reflex','⚡ سرعة بديهة'],['higher','⚖️ أعلى/أقل']].map(([k,l]) => '<button type="button" onclick="window.v107SetSetup(\'duelSub\',\'' + k + '\')" class="py-2 rounded-xl font-extrabold border ' + (s.duelSub === k ? 'accent-bg border-transparent text-white' : 'bg-[#0a0b0f] border-white/10 text-zinc-300') + '">' + l + '</button>').join('')
            + '</div><div class="grid grid-cols-3 gap-1.5">'
            + [['open','🪑 مقعد مفتوح'],['invite','🎯 تحدي عضو'],['referee','🧑‍⚖️ أنا حكم']].map(([k,l]) => '<button type="button" onclick="window.v107SetSetup(\'duelSeatMode\',\'' + k + '\')" class="py-2 rounded-xl font-extrabold border ' + (s.duelSeatMode === k ? 'bg-violet-600 border-transparent text-white' : 'bg-[#0a0b0f] border-white/10 text-zinc-300') + '">' + l + '</button>').join('')
            + '</div>'
            + (s.duelSeatMode === 'invite' ? '<select onchange="window.v107SetSetup(\'inviteUid\',this.value)" class="w-full p-2.5 rounded-xl bg-[#0a0b0f] border border-white/15 text-white font-bold"><option value="">— اختر الخصم من المجموعة —</option>' + members.map(id => { const pu = state.publicUsers && state.publicUsers[id]; return '<option value="' + escapeHTML(id) + '"' + (s.inviteUid === id ? ' selected' : '') + '>' + escapeHTML((pu && pu.name) || id.slice(0, 8)) + '</option>'; }).join('') + '</select>' : '')
            + '</div>'
          ) : (
            '<div class="p-3.5 rounded-2xl bg-[#12141e] border border-white/10 grid grid-cols-2 gap-2 text-xs">'
            + (s.gameType !== 'impostor' ? '<select onchange="window.v107SetSetup(\'mode\',this.value)" class="p-2.5 rounded-xl bg-[#0a0b0f] border border-white/15 text-white font-bold"><option value="ffa"' + (s.mode === 'ffa' ? ' selected' : '') + '>🔥 الكل ضد الكل</option><option value="teams"' + (s.mode === 'teams' ? ' selected' : '') + '>🔴 أحمر ضد 🔵 أزرق</option></select>'
            + '<select onchange="window.v107SetSetup(\'totalRounds\',Number(this.value))" class="p-2.5 rounded-xl bg-[#0a0b0f] border border-white/15 text-white font-bold"><option value="5"' + (s.totalRounds === 5 ? ' selected' : '') + '>5 جولات</option><option value="10"' + (s.totalRounds === 10 ? ' selected' : '') + '>10 جولات</option><option value="15"' + (s.totalRounds === 15 ? ' selected' : '') + '>15 جولة</option></select>' : '<p class="col-span-2 text-amber-200 font-bold">🕵️‍♂️ لعبة الدخيل تتطلب 3 لاعبين على الأقل في اللوبي.</p>')
            + '</div>'
          ))
        + '<button type="button" onclick="window.v107CreateLobby(\'' + escapeHTML(arenaGroupId) + '\')" class="w-full py-3.5 rounded-2xl accent-bg text-white text-sm font-black shadow-xl active:scale-95">🚀 فتح لوبي اللعبة</button></div>';

    /* --- VIEW B: LOBBY --- */
    } else if (g.phase === 'lobby') {
      const pArr = Object.values(g.players || {});
      const inLobby = Boolean(g.players && g.players[uid]);
      if (g.gameType === 'duel1v1' && g.duel) {
        const p1 = g.duel.p1 ? g.players[g.duel.p1] : null;
        const p2 = g.duel.p2 ? g.players[g.duel.p2] : null;
        const isInv = g.duel.invitedUid === uid && !p2;
        stageHtml = '<div class="max-w-lg mx-auto space-y-4 text-center">'
          + '<h2 class="text-lg font-black text-white">⚔️ لوبي المواجهة 1 ضد 1</h2>'
          + '<div class="grid grid-cols-2 gap-3">'
          + '<div class="p-4 rounded-2xl bg-[#12141e] border border-rose-500/40 space-y-2"><span class="text-xs font-black text-rose-300">المتحدّي #1</span>'
          + (p1 ? '<div class="text-sm font-black text-white">' + escapeHTML(p1.name) + '</div>' : '<button type="button" onclick="window.v107ClaimDuelSeat(\'' + escapeHTML(arenaGroupId) + '\',\'p1\',false)" class="w-full py-2 rounded-xl accent-bg text-white text-xs font-black">🪑 اجلس هنا</button>') + '</div>'
          + '<div class="p-4 rounded-2xl bg-[#12141e] border border-sky-500/40 space-y-2"><span class="text-xs font-black text-sky-300">المتحدّي #2</span>'
          + (p2 ? '<div class="text-sm font-black text-white">' + escapeHTML(p2.name) + '</div>'
              : (isInv ? '<div class="flex gap-1.5"><button type="button" onclick="window.v107ClaimDuelSeat(\'' + escapeHTML(arenaGroupId) + '\',\'p2\',false)" class="flex-1 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black">✅ قبول</button><button type="button" onclick="window.v107ClaimDuelSeat(\'' + escapeHTML(arenaGroupId) + '\',\'decline\',false)" class="px-3 py-2 rounded-xl bg-rose-600 text-white text-xs font-black">✕</button></div>'
                : '<button type="button" onclick="window.v107ClaimDuelSeat(\'' + escapeHTML(arenaGroupId) + '\',\'p2\',false)" class="w-full py-2 rounded-xl bg-sky-600 text-white text-xs font-black">🪑 اجلس كمنافس</button>'))
          + (!p2 && isHostOrAdmin ? '<button type="button" onclick="window.v107ClaimDuelSeat(\'' + escapeHTML(arenaGroupId) + '\',\'p2\',true)" class="w-full py-1.5 rounded-xl bg-violet-600/30 border border-violet-400/40 text-violet-200 text-[11px] font-extrabold">🤖 العب ضد بوت سايرو</button>' : '')
          + '</div></div>'
          + (p1 && p2 && uid !== p1.uid && uid !== p2.uid ? '<div class="p-3 rounded-2xl bg-[#12141e] border border-amber-400/30 space-y-2"><p class="text-xs font-bold text-amber-200">🔮 أنت في مدرج المشاهدين — توقّع الفائز (+10 XP):</p><div class="grid grid-cols-2 gap-2"><button type="button" onclick="window.v107SpectatorPredict(\'' + escapeHTML(arenaGroupId) + '\',\'' + escapeHTML(p1.uid) + '\')" class="py-2 rounded-xl text-xs font-black border ' + (g.predictions?.[uid] === p1.uid ? 'accent-bg border-transparent text-white' : 'bg-white/5 border-white/10 text-zinc-200') + '">' + escapeHTML(p1.name) + '</button><button type="button" onclick="window.v107SpectatorPredict(\'' + escapeHTML(arenaGroupId) + '\',\'' + escapeHTML(p2.uid) + '\')" class="py-2 rounded-xl text-xs font-black border ' + (g.predictions?.[uid] === p2.uid ? 'bg-sky-600 border-transparent text-white' : 'bg-white/5 border-white/10 text-zinc-200') + '">' + escapeHTML(p2.name) + '</button></div></div>' : '')
          + (isHostOrAdmin ? '<button type="button" ' + (!(p1 && p2) ? 'disabled' : '') + ' onclick="window.v107StartMatch(\'' + escapeHTML(arenaGroupId) + '\')" class="w-full py-3.5 rounded-2xl accent-bg text-white text-sm font-black disabled:opacity-40">⚔️ ابدأ النزال الآن!</button>' : '<p class="text-xs text-zinc-400">بانتظار المضيف لبدء النزال...</p>')
          + '</div>';
      } else {
        const canStart = g.gameType === 'impostor' ? pArr.length >= 3 : pArr.length >= 1;
        stageHtml = '<div class="max-w-lg mx-auto space-y-4">'
          + '<div class="text-center"><h2 class="text-lg font-black text-white">' + meta.icon + ' لوبي ' + meta.title + '</h2><p class="text-xs text-zinc-400">اللاعبون الجاهزون (' + pArr.length + ') — من لا ينضم يشاهد ويشجّع</p></div>'
          + '<div class="flex flex-wrap gap-2 justify-center">' + pArr.map(p => '<span class="px-3 py-1.5 rounded-full text-xs font-extrabold border ' + (g.mode === 'teams' ? (p.team === 'red' ? 'bg-rose-500/20 border-rose-400/50 text-rose-200' : 'bg-sky-500/20 border-sky-400/50 text-sky-200') : 'bg-white/10 border-white/15 text-white') + '">' + escapeHTML(p.name) + ' ✓</span>').join('') + '</div>'
          + (g.mode === 'teams'
              ? '<div class="grid grid-cols-2 gap-2"><button type="button" onclick="window.v107ToggleJoinLobby(\'' + escapeHTML(arenaGroupId) + '\',\'red\')" class="py-2.5 rounded-xl bg-rose-600/30 border border-rose-400/50 text-rose-200 text-xs font-black">🔴 انضم للأحمر</button><button type="button" onclick="window.v107ToggleJoinLobby(\'' + escapeHTML(arenaGroupId) + '\',\'blue\')" class="py-2.5 rounded-xl bg-sky-600/30 border border-sky-400/50 text-sky-200 text-xs font-black">🔵 انضم للأزرق</button></div>'
              : '<button type="button" onclick="window.v107ToggleJoinLobby(\'' + escapeHTML(arenaGroupId) + '\',\'\')" class="w-full py-2.5 rounded-xl border text-xs font-black ' + (inLobby ? 'bg-white/10 border-white/15 text-zinc-200' : 'bg-emerald-600 border-transparent text-white') + '">' + (inLobby ? '🚪 مغادرة اللوبي (مشاهد)' : '✋ انضمام للعب') + '</button>')
          + (isHostOrAdmin ? '<button type="button" ' + (!canStart ? 'disabled' : '') + ' onclick="window.v107StartMatch(\'' + escapeHTML(arenaGroupId) + '\')" class="w-full py-3.5 rounded-2xl accent-bg text-white text-sm font-black disabled:opacity-40">🚀 ابدأ المباراة!' + (g.gameType === 'impostor' && pArr.length < 3 ? ' (يلزم 3 لاعبين)' : '') + '</button>' : '<p class="text-center text-xs text-zinc-400">بانتظار المضيف لبدء المباراة...</p>')
          + '</div>';
      }

    /* --- VIEW C: FINISHED / PODIUM --- */
    } else if (g.phase === 'finished') {
      const sorted = Object.entries(g.scores || {}).map(([id, pts]) => ({ uid: id, name: (g.players && g.players[id] && g.players[id].name) || 'Player', pts: Number(pts || 0) })).sort((a, b) => b.pts - a.pts);
      const winner = sorted[0];
      const xpKey = 'sayro_v107_xp_' + g.id;
      if (uid && !localStorage.getItem(xpKey)) {
        localStorage.setItem(xpKey, '1');
        if (winner && winner.uid === uid && typeof v100AddBonusXp === 'function') v100AddBonusXp(35, 'بطل ساحة ألعاب سايرو 🏆', 'Arcade Arena Champion 🏆');
        else if (g.players && g.players[uid] && typeof v100AddBonusXp === 'function') v100AddBonusXp(15, 'مشاركة في ساحة الألعاب 🎮', 'Arcade Participation 🎮');
        else if (g.predictions && winner && g.predictions[uid] === winner.uid && typeof v100AddBonusXp === 'function') v100AddBonusXp(10, 'توقّع صحيح في المدرج 🔮', 'Correct Spectator Prediction 🔮');
      }
      setTimeout(startV107Confetti, 80);
      const isDuelSpectator = Boolean(g.gameType === 'duel1v1' && g.duel && uid && uid !== (g.duel.crownUid || g.duel.p1));
      stageHtml = '<div class="max-w-lg mx-auto space-y-4 text-center">'
        + '<div class="text-4xl">🏆</div><h2 class="text-xl font-black text-amber-300">منصة التتويج النهائية</h2>'
        + (g.impostor ? '<div class="p-3 rounded-2xl bg-white/5 border border-white/10 text-xs font-bold text-zinc-200">' + (g.impostor.winner === 'impostor' ? '😈 فاز الدخيل!' : '🎉 فاز الطاقم وكشفوا الدخيل!') + ' • العمل السري: <strong class="text-amber-300">' + escapeHTML(g.impostor.secretTitle) + '</strong></div>' : '')
        + '<div class="grid grid-cols-3 gap-2 items-end pt-2">'
        + [sorted[1], sorted[0], sorted[2]].map((p, idx) => {
            if (!p) return '<div></div>';
            const cls = idx === 1 ? 'v107-podium-1 py-5' : (idx === 0 ? 'v107-podium-2 py-3.5' : 'v107-podium-3 py-3');
            const med = idx === 1 ? '🥇' : (idx === 0 ? '🥈' : '🥉');
            return '<div class="v107-podium-col ' + cls + '"><div class="text-2xl">' + med + '</div><div class="text-xs font-black text-white truncate mt-1">' + escapeHTML(p.name) + '</div><div class="text-xs font-black text-amber-300 font-latin mt-0.5">' + p.pts + '</div></div>';
          }).join('')
        + '</div>'
        + (isDuelSpectator ? '<button type="button" onclick="window.v107KingOfTheHillChallenge(\'' + escapeHTML(arenaGroupId) + '\')" class="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-rose-600 text-zinc-950 text-sm font-black shadow-xl">👑 تحدَّ البطل! (الملك على الكرسي)</button>' : '')
        + '<div class="flex gap-2">'
        + (isHostOrAdmin ? '<button type="button" onclick="window.v107EndGame(\'' + escapeHTML(arenaGroupId) + '\')" class="flex-1 py-2.5 rounded-xl bg-white/10 text-white text-xs font-black">إنهاء والعودة للشات</button>' : '<button type="button" onclick="window.closeV107ArcadeArena(true)" class="flex-1 py-2.5 rounded-xl bg-white/10 text-white text-xs font-black">إغلاق الساحة</button>')
        + '</div></div>';

    /* --- VIEW D: X-O DUEL --- */
    } else if (g.phase === 'xo_play' && g.xo) {
      const myTurn = g.xo.turnUid === uid;
      const turnName = g.players?.[g.xo.turnUid]?.name || 'Player';
      const remSec = Math.max(0, Math.ceil((Number(g.phaseEndsAt || 0) - Date.now()) / 1000));
      stageHtml = '<div class="max-w-md mx-auto space-y-4 text-center">'
        + '<div class="flex items-center justify-between text-xs font-black"><span class="text-rose-300">❌ ' + escapeHTML(g.players?.[g.duel.p1]?.name || '') + '</span><span id="v107-sec" class="px-2.5 py-1 rounded-full bg-white/10 text-white font-latin">' + remSec + 's</span><span class="text-sky-300">⭕ ' + escapeHTML(g.players?.[g.duel.p2]?.name || '') + '</span></div>'
        + '<p class="text-xs font-extrabold ' + (myTurn ? 'text-emerald-300' : 'text-zinc-400') + '">' + (myTurn ? '⚡ دورك الآن! اختر مربعاً' : '⏳ دور: ' + escapeHTML(turnName)) + '</p>'
        + '<div class="v107-xo-grid">'
        + g.xo.board.map((cell, i) => {
            const cls = cell === 'X' ? 'is-x' : (cell === 'O' ? 'is-o' : '');
            const win = (g.xo.winLine || []).includes(i) ? 'is-win' : '';
            return '<button type="button" ' + (cell || !myTurn ? 'disabled' : '') + ' onclick="window.v107PlayXoCell(\'' + escapeHTML(arenaGroupId) + '\',' + i + ')" class="v107-xo-cell ' + cls + ' ' + win + '">' + (cell || '') + '</button>';
          }).join('')
        + '</div></div>';

    /* --- VIEW E: REFLEX & TRAP DUEL --- */
    } else if ((g.phase === 'reflex_play' || g.phase === 'reflex_reveal') && g.reflex) {
      const now = Date.now();
      const isPlayer = uid === g.duel.p1 || uid === g.duel.p2;
      const ready = now >= Number(g.reflex.signalAt || 0);
      const padCls = g.phase === 'reflex_reveal' ? 'is-wait' : (!ready ? 'is-wait' : (g.reflex.isTrap ? 'is-trap' : 'is-go'));
      const padTxt = g.phase === 'reflex_reveal' ? (g.reflex.note || 'الجولة التالية...') : (!ready ? '⏳ استعد... لا تضغط بعد!' : (g.reflex.isTrap ? '🔴 فخ! لا تضغط!' : '🟢 اضغط الآن!!'));
      stageHtml = '<div class="max-w-md mx-auto space-y-4 text-center">'
        + '<div class="flex justify-between text-xs font-black"><span class="text-rose-300">' + escapeHTML(g.players?.[g.duel.p1]?.name || '') + ': ' + Number(g.scores?.[g.duel.p1] || 0) + '/3</span><span class="text-sky-300">' + escapeHTML(g.players?.[g.duel.p2]?.name || '') + ': ' + Number(g.scores?.[g.duel.p2] || 0) + '/3</span></div>'
        + '<button id="v107-reflex-pad" type="button" ' + (!isPlayer || g.phase === 'reflex_reveal' ? 'disabled' : '') + ' onclick="window.v107TapReflex(\'' + escapeHTML(arenaGroupId) + '\')" class="v107-reflex-pad ' + padCls + '"><span style="font-size:24px;">' + escapeHTML(padTxt) + '</span>' + (!isPlayer ? '<span class="text-xs opacity-75">أنت تشاهد النزال 👁️</span>' : '') + '</button></div>';

    /* --- VIEW F: IMPOSTOR PHASES --- */
    } else if (g.phase.startsWith('imp_') && g.impostor) {
      const imp = g.impostor;
      const isImp = imp.impostorUid === uid;
      const isPlayer = Boolean(g.players && g.players[uid]);
      const remSec = Math.max(0, Math.ceil((Number(g.phaseEndsAt || 0) - Date.now()) / 1000));
      if (g.phase === 'imp_role') {
        stageHtml = '<div class="max-w-md mx-auto space-y-4 text-center">'
          + '<span id="v107-sec" class="px-3 py-1 rounded-full bg-white/10 text-xs font-black font-latin">' + remSec + 's</span>'
          + '<div onclick="window.v107ToggleImpReveal()" class="v107-imp-card ' + (localImpRevealed && isImp ? 'is-impostor' : '') + '">'
          + (!isPlayer ? '<p class="text-sm font-black">👁️ أنت مشاهد في هذه الجولة</p>'
            : (!localImpRevealed ? '<div class="text-4xl mb-2">🃏</div><p class="text-sm font-black">اضغط لكشف بطاقتك السرية</p>'
              : (isImp ? '<div class="text-4xl mb-2">😈</div><h3 class="text-lg font-black text-rose-300">أنت الدخيل!</h3><p class="text-xs text-zinc-300 mt-1">لا تعرف اسم العمل! اقرأ تلميحاتهم وتظاهر أنك تعرفه.</p>'
                : '<div class="text-xs text-emerald-300 font-black mb-2">🛡️ أنت من الطاقم — العمل السري:</div>' + (imp.secretCover ? '<img src="' + escapeHTML(sanitizeURL(imp.secretCover)) + '" class="w-24 h-36 mx-auto rounded-xl object-cover mb-2 border border-white/15" />' : '') + '<h3 class="text-lg font-black text-white">' + escapeHTML(imp.secretTitle) + '</h3>')))
          + '</div></div>';
      } else if (g.phase === 'imp_clue') {
        const myClue = imp.clues && imp.clues[uid];
        stageHtml = '<div class="max-w-md mx-auto space-y-3">'
          + '<div class="flex justify-between text-xs font-black"><span class="text-amber-300">✍️ اكتب تلميحاً قصيراً بدون ذكر الاسم</span><span id="v107-sec" class="font-latin">' + remSec + 's</span></div>'
          + (isPlayer && !myClue ? '<div class="flex gap-2"><input id="v107-imp-clue-inp" maxlength="70" placeholder="تلميحك..." class="flex-1 p-2.5 rounded-xl bg-[#0a0b0f] border border-white/15 text-xs text-white" /><button type="button" onclick="window.v107SubmitImpostorClue(\'' + escapeHTML(arenaGroupId) + '\')" class="px-4 rounded-xl accent-bg text-white text-xs font-black">إرسال</button></div>' : '<p class="text-xs text-emerald-300 font-bold text-center">✓ تم إرسال تلميحك — بانتظار البقية...</p>')
          + '<div class="space-y-1.5">' + Object.entries(imp.clues || {}).map(([id, c]) => '<div class="p-2.5 rounded-xl bg-white/5 text-xs"><strong class="text-rose-300">' + escapeHTML(g.players?.[id]?.name || '') + ':</strong> ' + escapeHTML(c) + '</div>').join('') + '</div></div>';
      } else if (g.phase === 'imp_vote') {
        const myVote = imp.votes && imp.votes[uid];
        stageHtml = '<div class="max-w-md mx-auto space-y-3">'
          + '<div class="flex justify-between text-xs font-black"><span class="text-rose-300">🗳️ صوّت لكشف الدخيل!</span><span id="v107-sec" class="font-latin">' + remSec + 's</span></div>'
          + '<div class="space-y-2">' + Object.values(g.players || {}).map(p => '<button type="button" ' + (!isPlayer || myVote || p.uid === uid ? 'disabled' : '') + ' onclick="window.v107SubmitImpostorVote(\'' + escapeHTML(arenaGroupId) + '\',\'' + escapeHTML(p.uid) + '\')" class="w-full v107-opt-btn ' + (myVote === p.uid ? 'is-selected' : '') + '"><div class="flex justify-between"><span>' + escapeHTML(p.name) + '</span><span class="text-[11px] text-zinc-400">"' + escapeHTML((imp.clues && imp.clues[p.uid]) || '—') + '"</span></div></button>').join('') + '</div></div>';
      } else {
        stageHtml = '<div class="max-w-md mx-auto space-y-3 text-center">'
          + '<div class="flex justify-between text-xs font-black"><span class="text-amber-300">😈 انكشف الدخيل! فرصة أخيرة لسرقة الفوز</span><span id="v107-sec" class="font-latin">' + remSec + 's</span></div>'
          + (isImp ? '<div class="grid grid-cols-2 gap-2">' + (imp.guessOpts || []).map((o, i) => '<button type="button" onclick="window.v107SubmitImpostorGuess(\'' + escapeHTML(arenaGroupId) + '\',' + i + ')" class="v107-opt-btn">' + escapeHTML(o) + '</button>').join('') + '</div>' : '<p class="text-xs text-zinc-300 py-6">⏳ الدخيل يحاول تخمين اسم العمل السري الآن...</p>')
          + '</div>';
      }

    /* --- VIEW G: QUESTION / REVEAL (BLITZ, COVER, HIGHER, SPOTLIGHT, MIX) --- */
    } else {
      const q = g.currentQ || { q: '', opts: [], correctIdx: 0 };
      const remMs = Math.max(0, Number(g.phaseEndsAt || 0) - Date.now());
      const totMs = Math.max(5000, (Number(g.roundSec) || 15) * 1000);
      const pct = g.phase === 'reveal' ? 0 : Math.max(0, Math.min(100, Math.round((remMs / totMs) * 100)));
      const blurPx = g.phase === 'reveal' ? 0 : Math.max(1, Math.round(1 + (pct / 100) * 17));
      const myAns = g.answers && g.answers[uid];
      const isPlayer = Boolean(g.players && g.players[uid]);
      const rk = g.id + '_' + g.roundIdx;
      const elim = localElimOpts[rk] || [];
      if (g.phase === 'reveal' && myAns && q.correctIdx !== -1 && lastRevealSfxKey !== rk) {
        lastRevealSfxKey = rk;
        const wasRight = Number(myAns.opt) === Number(q.correctIdx);
        const myStreak = Number((g.players && g.players[uid] && g.players[uid].streak) || 0);
        SayroArcadeAudio.playSfx(wasRight ? 'correct' : 'wrong', myStreak);
      }

      stageHtml = '<div class="max-w-xl mx-auto space-y-3">'
        + '<div class="flex items-center justify-between text-xs font-black"><span class="text-rose-300">' + meta.icon + ' الجولة ' + (Number(g.roundIdx || 0) + 1) + ' / ' + Number(g.totalRounds || 5) + '</span><span id="v107-sec" class="px-2.5 py-0.5 rounded-full bg-white/10 text-white font-latin">' + (g.phase === 'reveal' ? '✨ النتيجة' : (Math.ceil(remMs / 1000) + 's')) + '</span></div>'
        + '<div class="v106-arcade-timer-bar"><div id="v107-bar" class="v106-arcade-timer-fill" style="width:' + pct + '%"></div></div>'
        + '<p class="text-sm sm:text-base font-black text-white text-center">' + escapeHTML(q.q) + '</p>'
        + (q.kind === 'cover' && q.coverUrl ? '<div class="w-32 h-48 mx-auto rounded-2xl overflow-hidden border border-white/15 shadow-2xl"><img id="v107-cov" src="' + escapeHTML(sanitizeURL(q.coverUrl)) + '" alt="" style="width:100%;height:100%;object-fit:cover;filter:blur(' + blurPx + 'px);" /></div>' : '')
        + (Array.isArray(q.covers) && q.covers.length === 2 ? '<div class="grid grid-cols-2 gap-3 max-w-[260px] mx-auto">' + q.covers.map(c => '<img src="' + escapeHTML(sanitizeURL(c)) + '" class="w-full h-36 object-cover rounded-2xl border border-white/15" />').join('') + '</div>' : '')
        + (isPlayer && g.phase === 'question' && q.kind === 'blitz' && !myAns ? '<div class="flex justify-center gap-2">'
            + (!g.players[uid].used5050 ? '<button type="button" onclick="window.v107UsePowerUp(\'' + escapeHTML(arenaGroupId) + '\',\'5050\')" class="px-3 py-1 rounded-full bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[11px] font-black">✂️ 50/50</button>' : '')
            + (!g.players[uid].usedDouble ? '<button type="button" onclick="window.v107UsePowerUp(\'' + escapeHTML(arenaGroupId) + '\',\'double\')" class="px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-black">⚡ تدبيل ×2</button>' : '')
            + '</div>' : '')
        + '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">'
        + (q.opts || []).map((o, i) => {
            let cls = '';
            if (g.phase === 'reveal') {
              if (q.correctIdx === i) cls = 'is-correct';
              else if (myAns && myAns.opt === i) cls = 'is-wrong';
            } else {
              if (myAns && myAns.opt === i) cls = 'is-selected';
              else if (elim.includes(i)) cls = 'is-elim';
            }
            const vCnt = g.phase === 'reveal' && q.correctIdx === -1 ? Object.values(g.answers || {}).filter(a => a.opt === i).length : 0;
            return '<button type="button" ' + (!isPlayer || myAns || g.phase === 'reveal' ? 'disabled' : '') + ' onclick="window.v107SubmitAnswer(\'' + escapeHTML(arenaGroupId) + '\',' + i + ')" class="v107-opt-btn ' + cls + ' flex items-center justify-between gap-2"><span>' + escapeHTML(o) + '</span>' + (vCnt ? '<span class="text-xs text-amber-300 font-latin">' + vCnt + ' 🗳️</span>' : '') + '</button>';
          }).join('')
        + '</div>'
        + (g.phase === 'reveal' && q.note ? '<p class="text-xs text-amber-300 text-center font-bold">' + escapeHTML(q.note) + '</p>' : '')
        + '</div>';
    }

    const recentMsgs = (room && Array.isArray(room.messages) ? room.messages : []).slice(-2);

    root.innerHTML = ''
      + '<div class="v107-arena-header">'
      + '<div class="flex items-center gap-2 min-w-0"><span class="text-lg">' + meta.icon + '</span><strong class="text-xs sm:text-sm font-black text-white truncate">' + meta.title + '</strong></div>'
      + '<div class="flex items-center gap-1.5 shrink-0">'
      + '<button type="button" onclick="window.v107CycleAudio()" class="px-2.5 py-1.5 rounded-xl bg-white/10 text-[11px] font-extrabold text-zinc-100">' + SayroArcadeAudio.label() + '</button>'
      + '<button type="button" onclick="window.closeV107ArcadeArena(true)" class="px-2.5 py-1.5 rounded-xl bg-white/10 text-[11px] font-extrabold text-zinc-100">⬇ الشات</button>'
      + (g && isHostOrAdmin ? '<button type="button" onclick="window.v107EndGame(\'' + escapeHTML(arenaGroupId) + '\')" class="px-2.5 py-1.5 rounded-xl bg-rose-600 text-[11px] font-black text-white">✕</button>' : '')
      + '</div></div>'
      + '<div class="v107-arena-stage">' + stageHtml + '</div>'
      + '<div id="v107-float-layer"></div><canvas id="v107-confetti-canvas"></canvas>'
      + '<div class="v107-arena-footer space-y-2">'
      + '<div class="flex items-center justify-center gap-1.5">'
      + ['🔥','😂','😱','👏','💀','👑'].map(em => '<button type="button" onclick="window.sendV107ArenaReaction(\'' + escapeHTML(arenaGroupId) + '\',\'' + em + '\')" class="w-9 h-8 rounded-full bg-white/10 active:scale-125 text-base flex items-center justify-center">' + em + '</button>').join('')
      + '</div>'
      + (recentMsgs.length ? '<div class="text-[11px] text-zinc-400 space-y-0.5 max-w-xl mx-auto">' + recentMsgs.map(m => '<p class="truncate"><strong class="text-zinc-200">' + escapeHTML(m.author || '') + ':</strong> ' + escapeHTML(m.text || '') + '</p>').join('') + '</div>' : '')
      + '<form onsubmit="window.v107SendMiniChat(event)" class="flex gap-1.5 max-w-xl mx-auto"><input id="v107-mini-inp" type="text" maxlength="200" placeholder="رسالة سريعة للمجموعة..." class="flex-1 bg-[#161926] border border-white/15 rounded-full px-3.5 py-2 text-xs text-white focus:outline-none" /><button type="submit" class="px-4 py-2 rounded-full accent-bg text-white text-xs font-black">إرسال</button></form>'
      + '</div>';

    // Restore preserved inputs
    const nextMini = document.getElementById('v107-mini-inp');
    if (nextMini && miniVal) { nextMini.value = miniVal; if (miniFocus) nextMini.focus(); }
    const nextClue = document.getElementById('v107-imp-clue-inp');
    if (nextClue && clueVal) { nextClue.value = clueVal; if (clueFocus) nextClue.focus(); }
  }

  /* -------------------------------------------------------------------------
     7. 250ms MASTER TICKER (TIMERS, UNBLUR, BOT AI, HOST FAILOVER)
     ------------------------------------------------------------------------- */
  let _lastUrgentSec = -1;
  setInterval(() => {
    if (!arenaGroupId) return;
    const room = getGroupObj(arenaGroupId);
    const g = room && room.activeGame;
    if (!g || !g.active || g.phase === 'lobby' || g.phase === 'finished') return;
    const now = Date.now();
    const uid = myUid();
    const isHost = uid && g.hostUid === uid;
    const isPlayer = Boolean(uid && g.players && g.players[uid]);

    // Bot AI for X-O
    if (g.phase === 'xo_play' && g.xo && g.xo.turnUid === BOT_UID && isHost) {
      const mv = v107ComputeXoBotMove(g.xo.board, g.xo.marks[BOT_UID] || 'O');
      if (mv >= 0) v107PlayXoCell(arenaGroupId, mv, BOT_UID);
      return;
    }

    // Reflex signal flip & Bot reaction
    if (g.phase === 'reflex_play' && g.reflex) {
      const pad = document.getElementById('v107-reflex-pad');
      if (pad && now >= Number(g.reflex.signalAt || 0) && pad.classList.contains('is-wait')) {
        pad.classList.remove('is-wait');
        pad.classList.add(g.reflex.isTrap ? 'is-trap' : 'is-go');
        pad.firstChild.textContent = g.reflex.isTrap ? '🔴 فخ! لا تضغط!' : '🟢 اضغط الآن!!';
        SayroArcadeAudio.playSfx(g.reflex.isTrap ? 'trap' : 'go');
      }
      if (isHost && g.duel && g.duel.p2 === BOT_UID && !g.reflex.tappedBy && !g.reflex.isTrap && now >= Number(g.reflex.signalAt || 0) + 420) {
        v107TapReflex(arenaGroupId, BOT_UID);
        return;
      }
    }

    const rem = Math.max(0, Number(g.phaseEndsAt || 0) - now);
    const sec = Math.ceil(rem / 1000);
    const secEl = document.getElementById('v107-sec');
    if (secEl && g.phase !== 'reveal') secEl.textContent = sec + 's';
    if (g.phase === 'question') {
      const tot = Math.max(5000, (Number(g.roundSec) || 15) * 1000);
      const pct = Math.max(0, Math.min(100, Math.round((rem / tot) * 100)));
      const bar = document.getElementById('v107-bar'); if (bar) bar.style.width = pct + '%';
      const cov = document.getElementById('v107-cov'); if (cov) cov.style.filter = 'blur(' + Math.max(1, Math.round(1 + (pct / 100) * 17)) + 'px)';
      if (sec <= 5 && sec > 0 && sec !== _lastUrgentSec) { _lastUrgentSec = sec; SayroArcadeAudio.playSfx('tick'); }
    }

    // Host advances at 0ms; Failover player advances at +3200ms
    if ((isHost && rem <= 0) || (isPlayer && now > Number(g.phaseEndsAt || 0) + 3200)) {
      v107AdvancePhase(arenaGroupId, g);
    }
  }, 250);

  Object.assign(window, {
    SayroArcadeAudio,
    V107_BLITZ_BANK,
    V107_SPOTLIGHT_PROMPTS,
    v107ComputeXoBotMove,
    genV107Question,
    buildImpostorRound,
    renderV100GroupArcadeCardHTML,
    renderV100ActiveGameCardHTML: (room) => renderV100GroupArcadeCardHTML(room && room.id, room),
    openV100GroupArcade,
    closeV107ArcadeArena,
    sayroV107OnGroupDocUpdate,
    sendV107ArenaReaction,
    v107SetSetup: (k, v) => { arenaSetupState[k] = v; SayroArcadeAudio.playSfx('click'); renderV107Arena(); },
    v107CycleAudio: () => { SayroArcadeAudio.cycleMode(); renderV107Arena(); },
    v107ToggleImpReveal: () => { localImpRevealed = !localImpRevealed; SayroArcadeAudio.playSfx('click'); renderV107Arena(); },
    v107CreateLobby,
    v107ToggleJoinLobby,
    v107ClaimDuelSeat,
    v107SpectatorPredict,
    v107StartMatch,
    v107UsePowerUp,
    v107SubmitAnswer,
    v107SubmitImpostorClue,
    v107SubmitImpostorVote,
    v107SubmitImpostorGuess,
    v107PlayXoCell,
    v107TapReflex,
    v107KingOfTheHillChallenge,
    v107EndGame,
    v107SendMiniChat
  });
})();
/* === SAYRØ v107 ARCADE ARENA ENGINE END === */
