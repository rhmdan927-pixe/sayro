
    'use strict';

    // Clickjacking Defense: Prevent unauthorized third-party iframe embedding
    try {
      if (window.top && window.top !== window.self) {
        let sameOriginTop = false;
        try { sameOriginTop = window.top.location.origin === window.location.origin; } catch {}
        if (!sameOriginTop) {
          try { window.top.location.href = window.location.href; } catch {
            document.documentElement.innerHTML = '';
          }
        }
      }
    } catch {}

    // Configure PDF.js worker lazily (compatible with deferred pdf.min.js)
    function ensurePdfWorker() {
      if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
      }
      return Boolean(window.pdfjsLib);
    }
    ensurePdfWorker();

    // -----------------------------------------------------------------------
    // 1. SECURITY, HASHING & UTILITIES
    // -----------------------------------------------------------------------
    function escapeHTML(str) {
      return String(str === null || str === undefined ? '' : str)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function sanitizeURL(url) {
      if (!url || typeof url !== 'string') return '';
      const trimmed = url.trim();
      if (!trimmed || /[\x00-\x1f\x7f]/.test(trimmed)) return '';
      if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return trimmed;
      try {
        const parsed = new URL(trimmed);
        if (parsed.username || parsed.password) return '';
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          if (/["'<>`\s\\]/.test(parsed.href)) return '';
          return parsed.href;
        }
        if (parsed.protocol === 'blob:') {
          if (!/^blob:https?:\/\/[A-Za-z0-9._~:/?#\[\]@!$&()*+,;=%-]+$/i.test(trimmed)) return '';
          if (typeof location !== 'undefined' && location.origin && location.origin !== 'null' && !trimmed.startsWith('blob:' + location.origin + '/')) return '';
          return trimmed;
        }
      } catch (e) { return ''; }
      return '';
    }

    function sanitizeSubUrl(url) {
      const clean = sanitizeURL(url);
      if (!clean || !clean.startsWith('https://')) return '';
      return clean;
    }

    function sanitizeStrictHttpsUrl(url) {
      if (!url || typeof url !== 'string') return '';
      const clean = sanitizeURL(url);
      if (!clean || !clean.startsWith('https://')) return '';
      try {
        const u = new URL(clean);
        const h = (u.hostname || '').toLowerCase();
        if (!h || h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) return '';
        if (/^(?:127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(h)) return '';
        if (h === '::1' || h.startsWith('[') || h.includes(':')) return '';
        if (!h.includes('.')) return '';
        return u.href;
      } catch {
        return '';
      }
    }

    function safeTimingEqual(a, b) {
      const s1 = String(a || '');
      const s2 = String(b || '');
      let diff = s1.length ^ s2.length;
      const len = Math.max(s1.length, s2.length);
      for (let i = 0; i < len; i++) {
        diff |= (s1.charCodeAt(i) || 0) ^ (s2.charCodeAt(i) || 0);
      }
      return diff === 0 && s1.length > 0;
    }

    function safeDecodeURIComponent(val) {
      try { return decodeURIComponent(String(val || '')); }
      catch { return String(val || ''); }
    }

    function safeHexColor(val, fallback = '#e11d48') {
      const s = String(val || '').trim();
      return /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(s) ? s : fallback;
    }

    function stripUnsafeKeys(obj, depth = 0) {
      if (depth > 8 || obj === null || typeof obj !== 'object') return obj;
      if (Array.isArray(obj)) return obj.map(v => stripUnsafeKeys(v, depth + 1));
      const out = {};
      const blocked = new Set(['__proto__', 'constructor', 'prototype']);
      Object.keys(obj).forEach(k => {
        if (!blocked.has(k)) out[k] = stripUnsafeKeys(obj[k], depth + 1);
      });
      return out;
    }

    function formatCompactCount(num) {
      const n = Math.floor(Number(num || 0));
      if (!isFinite(n) || n <= 0) return '';
      if (n >= 1000000) return (n / 1000000).toFixed(n >= 10000000 ? 0 : 1).replace(/\.0$/, '') + 'M';
      if (n >= 1000) return (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'K';
      return String(n);
    }

    function safeAttrURL(url) {
      return escapeHTML(sanitizeURL(url));
    }
    function stripControlChars(str, maxLen = 1500) {
      return String(str === null || str === undefined ? '' : str)
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202E\u202D\u2066-\u2069]/g, '')
        .trim()
        .slice(0, maxLen);
    }

    const _sayroRateBuckets = {};
    function sayroCheckRateLimit(actionKey, maxHits = 6, windowMs = 10000) {
      const now = Date.now();
      const arr = (_sayroRateBuckets[actionKey] || []).filter(ts => now - ts < windowMs);
      if (arr.length >= maxHits) {
        _sayroRateBuckets[actionKey] = arr;
        showToast(state.lang === 'ar'
          ? '⏳ تمهل قليلاً — أرسلت عدة طلبات متتالية، حاول مجدداً بعد ثوانٍ.'
          : '⏳ Slow down — please wait a few seconds before trying again.', 'danger', 3500);
        return false;
      }
      arr.push(now);
      _sayroRateBuckets[actionKey] = arr;
      return true;
    }

    function sayroHaptic(ms = 8) {
      try { if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(ms); } catch {}
    }


    function fallbackHashHex(str) {
      let h1 = 0xdeadbeef ^ str.length, h2 = 0x41c6ce57 ^ str.length;
      for (let i = 0; i < str.length; i++) {
        const ch = str.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 2654435761);
        h2 = Math.imul(h2 ^ ch, 1597334677);
      }
      h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
      h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
      return 'fb_' + (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
    }

    function generatePinSaltHex() {
      const bytes = new Uint8Array(16);
      if (window.crypto && window.crypto.getRandomValues) {
        window.crypto.getRandomValues(bytes);
      } else {
        for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
      }
      return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
    }

    async function hashPinLegacySHA256(text) {
      if (window.crypto && window.crypto.subtle && window.TextEncoder) {
        try {
          const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
          return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
        } catch (e) { return fallbackHashHex(text); }
      }
      return fallbackHashHex(text);
    }

    async function hashPin(text, saltHex = '') {
      if (window.crypto && window.crypto.subtle && window.TextEncoder && saltHex) {
        try {
          const enc = new TextEncoder();
          const keyMat = await window.crypto.subtle.importKey('raw', enc.encode(text), 'PBKDF2', false, ['deriveBits']);
          const bits = await window.crypto.subtle.deriveBits(
            { name: 'PBKDF2', salt: enc.encode('sayro:' + saltHex), iterations: 100000, hash: 'SHA-256' },
            keyMat,
            256
          );
          return 'pbkdf2$' + Array.from(new Uint8Array(bits)).map(b => b.toString(16).padStart(2, '0')).join('');
        } catch {}
      }
      return hashPinLegacySHA256(saltHex ? (saltHex + ':' + text) : text);
    }


    function timeAgo(ts) {
      const diff = Math.max(1, Math.floor((Date.now() - (ts || Date.now())) / 1000));
      if (diff < 60) return state.lang === 'ar' ? 'الآن' : 'Just now';
      if (diff < 3600) return state.lang === 'ar' ? `منذ ${Math.floor(diff / 60)} د` : `${Math.floor(diff / 60)}m ago`;
      if (diff < 86400) return state.lang === 'ar' ? `منذ ${Math.floor(diff / 3600)} س` : `${Math.floor(diff / 3600)}h ago`;
      return state.lang === 'ar' ? `منذ ${Math.floor(diff / 86400)} ي` : `${Math.floor(diff / 86400)}d ago`;
    }

    function withCloudTimeout(promise, ms = 7000) {
      let timerId = null;
      const timeoutP = new Promise((_, reject) => {
        timerId = setTimeout(() => reject(new Error('CLOUD_TIMEOUT')), ms);
      });
      return Promise.race([promise, timeoutP]).finally(() => {
        if (timerId) clearTimeout(timerId);
      });
    }

    // -----------------------------------------------------------------------
    // 2. INDEXEDDB STORAGE (Real Chapters + Custom Works)
    // -----------------------------------------------------------------------
    const IDB_NAME = 'sayro_v12_db';
    let idbPromise = null;

    function openDB() {
      if (!window.indexedDB) return Promise.reject(new Error('No IndexedDB'));
      if (idbPromise) return idbPromise;
      idbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(IDB_NAME, 2);
        req.onupgradeneeded = (e) => {
          const db = e.target.result;
          if (!db.objectStoreNames.contains('chapters')) {
            const s = db.createObjectStore('chapters', { keyPath: 'id' });
            s.createIndex('mangaId', 'mangaId', { unique: false });
          }
          if (!db.objectStoreNames.contains('customWorks')) {
            db.createObjectStore('customWorks', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('panelSnaps')) {
            db.createObjectStore('panelSnaps', { keyPath: 'id' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      return idbPromise;
    }

    async function idbPut(store, obj) {
      try {
        const db = await openDB();
        return await new Promise((res, rej) => {
          const tx = db.transaction(store, 'readwrite');
          tx.objectStore(store).put(obj);
          tx.oncomplete = () => res(true);
          tx.onerror = () => rej(tx.error);
          tx.onabort = () => rej(tx.error || new Error('IDB_ABORTED'));
        });
      } catch (err) {
        if (typeof notifySaveFailure === 'function') notifySaveFailure('idb', err);
        throw err;
      }
    }

    async function idbDelete(store, key) {
      const db = await openDB();
      return new Promise((res, rej) => {
        const tx = db.transaction(store, 'readwrite');
        tx.objectStore(store).delete(key);
        tx.oncomplete = () => res(true);
        tx.onerror = () => rej(tx.error);
      });
    }

    async function idbGetAll(store) {
      try {
        const db = await openDB();
        return await new Promise((res, rej) => {
          const tx = db.transaction(store, 'readonly');
          const req = tx.objectStore(store).getAll();
          req.onsuccess = () => res(req.result || []);
          req.onerror = () => rej(req.error);
        });
      } catch { return []; }
    }

    async function idbGetChaptersByManga(mangaId) {
      try {
        const db = await openDB();
        return await new Promise((res, rej) => {
          const tx = db.transaction('chapters', 'readonly');
          const req = tx.objectStore('chapters').index('mangaId').getAll(mangaId);
          req.onsuccess = () => {
            const list = req.result || [];
            list.sort((a, b) => Number(a.number) - Number(b.number));
            res(list);
          };
          req.onerror = () => rej(req.error);
        });
      } catch { return []; }
    }

    // -----------------------------------------------------------------------
    // 3. FULL BILINGUAL DICTIONARY (AR / EN)
    // -----------------------------------------------------------------------
    const I18N = {
      ar: {
        home: 'الرئيسية', browse: 'تصفح متقدم', library: 'مكتبتي', history: 'السجل', lists: 'قوائمي',
        search: 'بحث', uploadPdf: 'رفع / PDF', randomTitle: 'اختيار عشوائي', signIn: 'دخول', signOut: 'خروج',
        footerDesc: 'مساحتك الهادئة لمتابعة الأنمي وقراءة المانجا والمانهوا بجودة عالية، مع مجتمع يجمعك بمن يشاركك نفس الشغف.',
        searchPlaceholder: 'ابحث بالعربي أو الإنجليزي أو النطق (مثل: ديث نوت، تشينسو مان، سولو ليفلينج)...',
        featured: 'مميز اليوم', startReading: 'التفاصيل والقراءة', continueReading: 'أكمل القراءة',
        savedShelf: 'قوائمك المحفوظة', becauseYouLiked: 'إذا أعجبك', youWillLike: 'سيعجبك أيضاً',
        mostPopular: 'الأكثر شعبية', topRatedSayro: 'الأعلى تقييماً في سايرو',
        japaneseManga: 'مانجا يابانية', koreanManhwa: 'مانهوا كورية',
        mysteryPsych: 'غموض وإثارة نفسية', actionDark: 'أكشن وفانتازيا مظلمة',
        communityRecsShelf: 'ترشيحات قراء سايرو',
        inLibrary: 'في مكتبتك', addLibrary: 'أضف للمكتبة', details: 'التفاصيل',
        chapters: 'فصل', chapter: 'الفصل', page: 'صفحة', read: 'اقرأ',
        arChaptersTab: 'الفصول العربية (مترجمة)', enChaptersTab: 'الفصول الإنجليزية (English Raw)',
        enRawNotice: 'النص الأصلي لهذه الفصول باللغة الإنجليزية — يمكنك تفعيل «أدوات الترجمة» داخل القارئ عند الرغبة.',
        noArChapters: 'لا توجد فصول عربية مترجمة مضافة لهذا العمل بعد.',
        noEnChapters: 'قريباً — سيتم رفع الفصول الإنجليزية مع أداة الترجمة الذكية داخل القارئ.',
        sayroRating: 'تقييم سايرو', malRef: 'مرجع MAL', voters: 'مقيّم', yourScore: 'تقييمك:', rateWork: 'قيّم العمل:',
        similarWorks: 'أعمال مشابهة', readerRecs: 'ترشيحات القراء',
        recIntro: 'إذا أعجبك هذا العمل، رشّح عملاً مشابهاً للآخرين:',
        chooseWork: 'اختر عملاً مشابهاً...', recReasonPh: 'لماذا ترشّحه؟ (مثال: نفس الأجواء النفسية وتصاعد الأحداث)...',
        submitRec: 'إضافة ترشيح', noRecsYet: 'لا توجد ترشيحات بعد، كن أول من يرشّح عملاً مشابهاً!',
        workComments: 'تعليقات العمل', chapterComments: 'تعليقات الفصل',
        writeCommentPh: 'اكتب تعليقك هنا...', spoilerLbl: 'إخفاء كحرق (Spoiler)', spoilerClick: 'حرق — اضغط للإظهار',
        postComment: 'نشر التعليق', noCommentsYet: 'لا توجد تعليقات بعد. شاركنا رأيك!',
        browseHint: 'ضغطة للتضمين ✓، ضغطتان للاستبعاد ✕، ثالثة للإلغاء.',
        resetFilters: 'إعادة ضبط', all: 'الكل', statusLbl: 'الحالة', typeLbl: 'النوع', hasChLbl: 'فصول متاحة فقط',
        sortPopular: 'الأكثر شعبية', sortSayro: 'تقييم سايرو', sortMal: 'تقييم MAL', sortYear: 'الأحدث', sortTitle: 'الاسم',
        resultsFound: 'النتائج:', works: 'عمل', noResults: 'لا توجد نتائج مطابقة',
        myLibrary: 'مكتبتي الشخصية', reading: 'أقرأها حالياً', plan: 'أخطط لقراءتها', completed: 'مكتملة', favorite: 'مفضلة',
        emptyLibrary: 'مكتبتك فارغة في هذا القسم', clearHistory: 'مسح السجل', emptyHistory: 'لم تقرأ أي فصل بعد.',
        customLists: 'قوائمي المخصصة', newListPlaceholder: 'اسم القائمة الجديدة...', create: 'إنشاء', delete: 'حذف',
        addToList: '+ قائمة', toggleDescEn: 'عرض القصة بالإنجليزية (EN)', toggleDescAr: 'عرض القصة بالعربية (AR)',
        back: 'رجوع', vertical: 'عمودي', singlePage: 'صفحة', prevCh: 'السابق', nextCh: 'التالي',
        zoom: 'عرض الصفحة', brightness: 'السطوع',
        translatorTools: 'أدوات الترجمة', hideTranslator: 'إخفاء الترجمة',
        translatePage: 'ترجمة الصفحة', retranslate: 'إعادة الترجمة', translating: 'جاري الترجمة...',
        autoTranslate: 'ترجمة تلقائية', showOriginal: 'الأصل', showTranslated: 'المترجم',
        holdToPeek: 'اضغط منتصف الصفحة لإخفاء القوائم • اضغط مطولاً لمعاينة الأصل الإنجليزي',
        translateSuccess: 'تمت ترجمة الصفحة بنجاح', translateNoBubbles: 'لم يُعثر على نصوص إنجليزية',
        translateFail: 'تعذرت الترجمة مؤقتاً، حاول مجدداً.', corsError: 'الصورة محمية (CORS). ارفع PDF أو صور من جهازك.',
        pageModeHint: 'المس حافة اليمين أو اليسار لتقليب الصفحات — المس المنتصف لإظهار أو إخفاء القوائم',
        whiteningPad: 'تبييض',
        quickUploadTitle: 'قراءة ملف محلي (PDF أو صور)', chLangLbl: 'لغة الملف الأصلي:',
        langArOpt: 'عربي مترجم (بدون أدوات ترجمة)', langEnOpt: 'إنجليزي أصلي (English Raw — يدعم الترجمة الذكية)',
        pickFilesLbl: 'اختر ملف PDF أو صور الفصل', pdfFrom: 'من صفحة', pdfTo: 'إلى صفحة', openReaderBtn: 'فتح في القارئ',
        accountTitle: 'حسابك في سايرو', displayNamePh: 'الاسم المستعار', emailPh: 'البريد الإلكتروني', passPh: 'كلمة المرور',
        createAccount: 'إنشاء حساب جديد', loginBtn: 'تسجيل الدخول', signedInAs: 'مسجل باسم:',
        ownerTitle: 'لوحة تحكم المالك — سايرو', unlock: 'دخول', pinWrong: 'رمز PIN غير صحيح',
        ownerTabAdd: 'إضافة عمل', ownerTabCh: 'رفع وإدارة الفصول', ownerTabSec: 'الأمان والنسخ',
        fetchLabel: 'جلب تلقائي من MyAnimeList (أنمي/مانجا) أو بالاسم عبر AniList', fetchBtn: 'جلب تلقائي', fetching: 'جاري الجلب...',
        fetchSuccess: 'تم جلب البيانات والغلاف!', fetchFail: 'تعذر الجلب — تأكد من الرابط أو عبّئ يدوياً',
        saveWorkBtn: 'حفظ وإضافة العمل', saveChapterBtn: 'حفظ الفصل في IndexedDB', chapterSaved: 'تم حفظ الفصل بنجاح!',
        exportJson: 'تصدير JSON', importJson: 'استيراد JSON', updatePin: 'تحديث الرمز', pinUpdated: 'تم تحديث رمز PIN',
        profile: 'حسابي', exitChapter: 'خروج', hiatus: 'متوقف', ongoing: 'مستمر', completedStatus: 'مكتمل',
        pickedForYou: 'مختارات ذكية لك', welcomeBack: 'أهلاً بعودتك', guestWelcome: 'خصّص تجربتك في سايرو',
        customizeTaste: 'عدّل اهتماماتك', editProfile: 'تعديل الملف', favoriteGenres: 'تصنيفاتك المفضلة',
        favGenresHint: 'اختر تصنيفاتك المفضلة لتتفاعل الصفحة الرئيسية وتقترح لك أعمالاً على ذوقك تلقائياً:',
        readerRank: 'رتبة القارئ', overviewTab: 'نظرة عامة وذوقك', accountTab: 'الحساب والمزامنة',
        ownerTabWorks: 'إدارة الأعمال', ownerTabShelves: 'الصفوف والبطاقة', ownerTabRecs: 'الترشيحات',
        ownerTabSecAI: 'الترجمة والأمان', editWork: 'تعديل', hideWork: 'إخفاء', showWork: 'إظهار',
        hiddenBadge: 'مخفي', restoreDeleted: 'استعادة المحذوفات', addShelf: 'إضافة صف أفقي جديد',
        missingApiKey: 'أضف مفتاح Gemini API المجاني (من زر 🔑 أو لوحة المالك) لتشغيل الترجمة',
        invalidApiKey: 'مفتاح Gemini غير صالح أو مقيّد — تحقق منه من لوحة المالك',
        quotaApiKey: 'انتهت الحصة المؤقتة للمفتاح، حاول بعد دقيقة',
        anime: 'الأنمي', watch: 'شاهد', episode: 'الحلقة', episodes: 'حلقة',
        allAnime: 'كل الأنميات', animeSpotlight: 'أنمي مميز اليوم', continueWatching: 'واصل المشاهدة',
        multiSeasonShelf: 'سلاسل متعددة الأجزاء', popularAnime: 'الأكثر شعبية في الأنمي',
        similarAnime: 'أنميات مشابهة', prevSeason: 'الجزء السابق', nextSeason: 'الجزء التالي',
        seasonsChain: 'أجزاء ومواسم السلسلة', noEpisodesYet: 'لم تُضف حلقات لهذا الأنمي بعد — يمكن للمالك إضافتها من لوحة التحكم.',
        serversLbl: 'السيرفرات', qualitiesLbl: 'الجودة', episodeComments: 'تعليقات الحلقة',
        sortMostLiked: 'الأكثر إعجاباً', sortMostReplied: 'الأكثر ردوداً', sortNewest: 'الأحدث',
        replyBtn: 'رد', repliesLbl: 'ردود', writeReplyPh: 'اكتب ردك هنا...', sendReply: 'إرسال الرد',
        aiTranslatorNotice: 'تنبيه: الترجمة من الإنجليزية آلية بالذكاء الاصطناعي وليست ترجمة بشرية. وبسبب حدود الخطة المجانية (عادةً بين 5 إلى 10 صفحات متتالية)، قد يطلب منك النظام الانتظار دقيقة واحدة قبل استكمال الترجمة.',
        ownerTabAnimeEps: 'حلقات الأنمي', fetchEpTitle: 'جلب اسم الحلقة',
        playerGesturesHint: 'اضغط مطولاً على الفيديو لسرعة 2x • اضغط مرتين يميناً أو يساراً للتقديم والترجيع',
        presetBanners: 'خلفيات جاهزة للحساب', uploadAvatar: 'رفع صورة من الألبوم', uploadBanner: 'رفع خلفية من الألبوم'
      },
      en: {
        home: 'Home', browse: 'Browse', library: 'Library', history: 'History', lists: 'Lists',
        search: 'Search', uploadPdf: 'Upload / PDF', randomTitle: 'Random', signIn: 'Sign In', signOut: 'Sign Out',
        footerDesc: 'Your dark sanctuary for watching anime and reading manga & manhwa — built for fans who care about every frame and panel.',
        searchPlaceholder: 'Search by English, Arabic, or phonetic (e.g. Death Note, ديث نوت, Solo Leveling)...',
        featured: 'Featured', startReading: 'Details & Read', continueReading: 'Continue Reading',
        savedShelf: 'Your Saved Library', becauseYouLiked: 'Because You Liked', youWillLike: 'You Might Like',
        mostPopular: 'Most Popular', topRatedSayro: 'Top Rated on SAYRØ',
        japaneseManga: 'Japanese Manga', koreanManhwa: 'Korean Manhwa',
        mysteryPsych: 'Mystery & Psychological', actionDark: 'Action & Dark Fantasy',
        communityRecsShelf: 'Community Recommendations',
        inLibrary: 'In Library', addLibrary: 'Add to Library', details: 'Details',
        chapters: 'Ch.', chapter: 'Chapter', page: 'Page', read: 'Read',
        arChaptersTab: 'Arabic Chapters (Translated)', enChaptersTab: 'English Raw Chapters',
        enRawNotice: 'Original text is in English — toggle "Translator" inside the reader whenever you want AI translation.',
        noArChapters: 'No translated Arabic chapters added for this title yet.',
        noEnChapters: 'Coming Soon — English Raw chapters & smart in-reader translator will be added soon.',
        sayroRating: 'SAYRØ Rating', malRef: 'MAL Ref', voters: 'votes', yourScore: 'Your score:', rateWork: 'Rate this work:',
        similarWorks: 'Similar Works', readerRecs: 'Reader Recommendations',
        recIntro: 'If you liked this title, recommend a similar one:',
        chooseWork: 'Choose a similar title...', recReasonPh: 'Why do you recommend it? (e.g. similar psychological tension)...',
        submitRec: 'Post Recommendation', noRecsYet: 'No recommendations yet. Be the first!',
        workComments: 'Work Comments', chapterComments: 'Chapter Comments',
        writeCommentPh: 'Write your comment...', spoilerLbl: 'Mark as Spoiler', spoilerClick: 'Spoiler — Click to reveal',
        postComment: 'Post Comment', noCommentsYet: 'No comments yet. Share your thoughts!',
        browseHint: 'Click 1x to include ✓, 2x to exclude ✕, 3x to clear.',
        resetFilters: 'Reset', all: 'All', statusLbl: 'Status', typeLbl: 'Type', hasChLbl: 'Has Chapters Only',
        sortPopular: 'Most Popular', sortSayro: 'SAYRØ Rating', sortMal: 'MAL Score', sortYear: 'Newest', sortTitle: 'Title',
        resultsFound: 'Results:', works: 'titles', noResults: 'No matching titles found',
        myLibrary: 'My Library', reading: 'Reading', plan: 'Plan to Read', completed: 'Completed', favorite: 'Favorite',
        emptyLibrary: 'Your library is empty here', clearHistory: 'Clear History', emptyHistory: 'No reading history yet.',
        customLists: 'Custom Lists', newListPlaceholder: 'New list name...', create: 'Create', delete: 'Delete',
        addToList: '+ List', toggleDescEn: 'Show English (EN)', toggleDescAr: 'Show Arabic (AR)',
        back: 'Back', vertical: 'Vertical', singlePage: 'Page', prevCh: 'Prev Ch', nextCh: 'Next Ch',
        zoom: 'Page Width', brightness: 'Brightness',
        translatorTools: 'Translator', hideTranslator: 'Hide Translator',
        translatePage: 'Translate Page', retranslate: 'Re-translate', translating: 'Translating...',
        autoTranslate: 'Auto-Translate', showOriginal: 'Original', showTranslated: 'Translated',
        holdToPeek: 'Tap center to toggle HUD • Press & hold to peek original English',
        translateSuccess: 'Page translated successfully', translateNoBubbles: 'No English text detected',
        translateFail: 'Translation failed temporarily, please try again.', corsError: 'Image blocked by CORS. Upload PDF/images directly.',
        pageModeHint: 'Tap left/right edges to flip pages — tap center to toggle HUD',
        whiteningPad: 'Mask',
        quickUploadTitle: 'Open Local File (PDF or Images)', chLangLbl: 'Original File Language:',
        langArOpt: 'Arabic Translated (No translator UI)', langEnOpt: 'English Raw (Smart Translator enabled)',
        pickFilesLbl: 'Select PDF or chapter images', pdfFrom: 'From page', pdfTo: 'To page', openReaderBtn: 'Open in Reader',
        accountTitle: 'SAYRØ Account', displayNamePh: 'Display Name', emailPh: 'Email Address', passPh: 'Password',
        createAccount: 'Create Account', loginBtn: 'Sign In', signedInAs: 'Signed in as:',
        ownerTitle: 'Owner Panel — SAYRØ', unlock: 'Unlock', pinWrong: 'Incorrect PIN',
        ownerTabAdd: 'Add Work', ownerTabCh: 'Upload & Manage Chapters', ownerTabSec: 'Security & Backup',
        fetchLabel: 'Auto-Fetch via MyAnimeList (Anime/Manga) or AniList search', fetchBtn: 'Auto-Fetch', fetching: 'Fetching...',
        fetchSuccess: 'Metadata & cover fetched!', fetchFail: 'Auto-fetch failed — check URL or enter manually',
        saveWorkBtn: 'Save & Add Work', saveChapterBtn: 'Save Chapter to IndexedDB', chapterSaved: 'Chapter saved!',
        exportJson: 'Export JSON', importJson: 'Import JSON', updatePin: 'Update PIN', pinUpdated: 'PIN updated',
        profile: 'Account', exitChapter: 'Exit', hiatus: 'Hiatus', ongoing: 'Ongoing', completedStatus: 'Completed',
        pickedForYou: 'Picked For You', welcomeBack: 'Welcome back', guestWelcome: 'Personalize SAYRØ',
        customizeTaste: 'Customize Taste', editProfile: 'Edit Profile', favoriteGenres: 'Your Favorite Genres',
        favGenresHint: 'Pick your favorite genres so the Home screen dynamically adapts to your taste:',
        readerRank: 'Reader Rank', overviewTab: 'Overview & Taste', accountTab: 'Account & Sync',
        ownerTabWorks: 'Manage Works', ownerTabShelves: 'Shelves & Hero', ownerTabRecs: 'Recommendations',
        ownerTabSecAI: 'AI & Security', editWork: 'Edit', hideWork: 'Hide', showWork: 'Show',
        hiddenBadge: 'Hidden', restoreDeleted: 'Restore Deleted', addShelf: 'Create Custom Shelf',
        missingApiKey: 'Add your free Gemini API key (via 🔑 or Owner Panel) to translate',
        invalidApiKey: 'Invalid Gemini API key — please check it in Owner Panel',
        quotaApiKey: 'API rate limit reached, please retry in a moment',
        anime: 'Anime', watch: 'Watch', episode: 'Episode', episodes: 'Ep.',
        allAnime: 'All Anime', animeSpotlight: 'Featured Anime', continueWatching: 'Continue Watching',
        multiSeasonShelf: 'Multi-Season Series', popularAnime: 'Most Popular Anime',
        similarAnime: 'Similar Anime', prevSeason: 'Previous Season', nextSeason: 'Next Season',
        seasonsChain: 'Series Seasons & Parts', noEpisodesYet: 'No episodes added yet — the owner can add episode links from Owner CMS.',
        serversLbl: 'Servers', qualitiesLbl: 'Quality', episodeComments: 'Episode Comments',
        sortMostLiked: 'Most Liked', sortMostReplied: 'Most Replied', sortNewest: 'Newest',
        replyBtn: 'Reply', repliesLbl: 'Replies', writeReplyPh: 'Write your reply...', sendReply: 'Reply',
        aiTranslatorNotice: 'Note: Arabic translation from English is AI-generated (not human-translated). Due to free-tier API limits (typically ~5–10 consecutive pages), you may need to wait 1 minute before continuing.',
        ownerTabAnimeEps: 'Anime Episodes', fetchEpTitle: 'Auto-Fetch Title',
        playerGesturesHint: 'Long-press video for 2x speed • Double-tap left/right to seek',
        presetBanners: 'Ready-Made Wallpapers', uploadAvatar: 'Upload Photo', uploadBanner: 'Upload Cover'
      }
    };

    const GENRES = [
      { key: 'action', ar: 'أكشن', en: 'Action' },
      { key: 'dark_fantasy', ar: 'فانتازيا مظلمة', en: 'Dark Fantasy' },
      { key: 'fantasy', ar: 'فانتازيا', en: 'Fantasy' },
      { key: 'mystery', ar: 'غموض', en: 'Mystery' },
      { key: 'psychological', ar: 'نفسي', en: 'Psychological' },
      { key: 'thriller', ar: 'إثارة', en: 'Thriller' },
      { key: 'drama', ar: 'دراما', en: 'Drama' },
      { key: 'seinen', ar: 'سينين', en: 'Seinen' },
      { key: 'shonen', ar: 'شونين', en: 'Shonen' },
      { key: 'adventure', ar: 'مغامرة', en: 'Adventure' },
      { key: 'horror', ar: 'رعب', en: 'Horror' },
      { key: 'historical', ar: 'تاريخي', en: 'Historical' },
      { key: 'supernatural', ar: 'خارق للطبيعة', en: 'Supernatural' },
      { key: 'scifi', ar: 'خيال علمي', en: 'Sci-Fi' },
      { key: 'sports', ar: 'رياضة', en: 'Sports' },
      { key: 'romance', ar: 'رومانسي', en: 'Romance' },
      { key: 'comedy', ar: 'كوميدي', en: 'Comedy' },
      { key: 'slice_of_life', ar: 'شريحة من الحياة', en: 'Slice of Life' },
      { key: 'mecha', ar: 'ميكا', en: 'Mecha' }
    ];

    // -----------------------------------------------------------------------
    // 4. 24 REAL FAMOUS MANGA & MANHWA CATALOG (Zero Dummy Chapters)
    // -----------------------------------------------------------------------
    const BASE_CATALOG = [
      { id: 'death-note', anilistId: 30021, format: 'manga', status: 'completed', year: 2003, malScore: 8.69, pop: 99,
        title: { ar: 'مذكرة الموت', en: 'Death Note' }, author: { ar: 'تسوغومي أوبا', en: 'Tsugumi Ohba' },
        aliases: ['ديث نوت', 'دث نوت', 'مذكره الموت', 'death note', 'light yagami', 'kira', 'كيرا'],
        genres: ['mystery', 'psychological', 'thriller', 'supernatural', 'shonen'],
        synopsis: { ar: 'يعثر الطالب العبقري لايت ياغامي على مذكرة تقتل كل من يُكتب اسمه فيها، ليدخل في معركة ذكاء أسطورية ضد المحقق الغامض «إل».', en: 'Genius student Light Yagami finds a notebook that kills anyone whose name is written inside, sparking an iconic battle of wits against detective L.' } },
      { id: 'chainsaw-man', anilistId: 105778, format: 'manga', status: 'ongoing', year: 2018, malScore: 8.71, pop: 98,
        title: { ar: 'رجل المنشار', en: 'Chainsaw Man' }, author: { ar: 'تاتسوكي فوجيموتو', en: 'Tatsuki Fujimoto' },
        aliases: ['رجل المنشار', 'تشينسو مان', 'شينسو مان', 'تشينسو', 'chainsaw man', 'denji', 'دينجي'],
        genres: ['action', 'dark_fantasy', 'horror', 'supernatural', 'shonen'],
        synopsis: { ar: 'يعيش دينجي حياة قاسية مثقلة بالديون برفقة شيطان المنشار الصغير بوتشيتا، قبل أن يندمج معه ليصبح صياد شياطين يُعرف برجل المنشار.', en: 'Burdened by crushing debt, Denji merges with his chainsaw-devil dog Pochita to be reborn as Chainsaw Man.' } },
      { id: 'vagabond', anilistId: 30656, format: 'manga', status: 'hiatus', year: 1998, malScore: 9.26, pop: 95,
        title: { ar: 'فاغابوند', en: 'Vagabond' }, author: { ar: 'تاكيهيكو إينوي', en: 'Takehiko Inoue' },
        aliases: ['فاغابوند', 'فاكابوند', 'فاجابوند', 'vagabond', 'musashi', 'موساشي'],
        genres: ['action', 'historical', 'drama', 'seinen', 'adventure'],
        synopsis: { ar: 'رحلة فلسفية وبصرية مذهلة تروي حياة المبارز الأسطوري مياموتو موساشي في اليابان الإقطاعية وسعيه لفهم معنى القوة الحقيقية.', en: 'A breathtaking philosophical retelling of legendary swordsman Miyamoto Musashi in feudal Japan.' } },
      { id: 'berserk', anilistId: 30002, format: 'manga', status: 'ongoing', year: 1989, malScore: 9.47, pop: 98,
        title: { ar: 'بيرسيرك', en: 'Berserk' }, author: { ar: 'كينتارو ميورا', en: 'Kentaro Miura' },
        aliases: ['بيرسيرك', 'برسرك', 'بيرزيرك', 'berserk', 'guts', 'غاتس'],
        genres: ['action', 'dark_fantasy', 'adventure', 'drama', 'seinen', 'horror'],
        synopsis: { ar: 'غتس، المبارز الأسود الذي يحمل سيفاً عملاقاً ووسم التضحية الملعون، يجوب عالماً مظلماً في رحلة انتقام وبقاء ضد القدر.', en: 'Guts, the Black Swordsman branded for sacrifice, wanders a brutal dark-fantasy realm wielding his colossal sword.' } },
      { id: 'one-piece', anilistId: 30013, format: 'manga', status: 'ongoing', year: 1997, malScore: 9.22, pop: 100,
        title: { ar: 'ون بيس', en: 'One Piece' }, author: { ar: 'إييتشيرو أودا', en: 'Eiichiro Oda' },
        aliases: ['ون بيس', 'القطعة الواحدة', 'one piece', 'luffy', 'لوفي'],
        genres: ['action', 'adventure', 'fantasy', 'shonen', 'drama'],
        synopsis: { ar: 'ينطلق مونكي دي لوفي برفقة طاقم قبعة القش عبر الجراند لاين للعثور على الكنز الأسطوري «ون بيس» ليصبح ملك القراصنة.', en: 'Monkey D. Luffy sails with the Straw Hat Pirates across the Grand Line to find One Piece and become King of the Pirates.' } },
      { id: 'monster', anilistId: 30001, format: 'manga', status: 'completed', year: 1994, malScore: 9.16, pop: 93,
        title: { ar: 'مونستر', en: 'Monster' }, author: { ar: 'ناوكي أوراساوا', en: 'Naoki Urasawa' },
        aliases: ['مونستر', 'الوحش', 'monster', 'tenma', 'johan', 'يوهان'],
        genres: ['mystery', 'psychological', 'thriller', 'drama', 'seinen'],
        synopsis: { ar: 'الدكتور كينزو تينما يختار إنقاذ طفل صغير بدلاً من عمدة المدينة، ليكتشف بعد تسع سنوات أن الطفل يوهان كبر ليصبح قاتلاً غامضاً.', en: 'Neurosurgeon Dr. Tenma saves a young boy over a politician, only to learn nine years later that the boy has become a chilling sociopath.' } },
      { id: 'vinland-saga', anilistId: 30642, format: 'manga', status: 'completed', year: 2005, malScore: 9.07, pop: 94,
        title: { ar: 'ملحمة فينلاند', en: 'Vinland Saga' }, author: { ar: 'ماكوتو يوكيمورا', en: 'Makoto Yukimura' },
        aliases: ['فينلاند', 'ملحمة فينلاند', 'فينلاند ساجا', 'vinland saga', 'thorfinn', 'ثورفين'],
        genres: ['action', 'historical', 'adventure', 'drama', 'seinen'],
        synopsis: { ar: 'ثورفين، شاب نشأ على قصص أرض السلام «فينلاند»، يغرق في حروب الفايكنغ سعياً للانتقام لوالده قبل رحلة الخلاص.', en: 'Raised on tales of peaceful Vinland, young Thorfinn is consumed by vengeance amid Viking raids before seeking redemption.' } },
      { id: 'attack-on-titan', anilistId: 53390, format: 'manga', status: 'completed', year: 2009, malScore: 8.55, pop: 99,
        title: { ar: 'هجوم العمالقة', en: 'Attack on Titan' }, author: { ar: 'هاجيمي إيساياما', en: 'Hajime Isayama' },
        aliases: ['هجوم العمالقة', 'اتاك اون تايتن', 'شينجيكي', 'attack on titan', 'shingeki no kyojin', 'aot', 'snk'],
        genres: ['action', 'dark_fantasy', 'mystery', 'drama', 'shonen'],
        synopsis: { ar: 'تعيش البشرية محاصرة خلف أسوار عملاقة هرباً من العمالقة آكلي البشر، حتى ينهار السور وتنكشف حقيقة العالم.', en: 'Humanity lives trapped inside colossal walls protecting them from giant Titans until the day the wall falls.' } },
      { id: 'jujutsu-kaisen', anilistId: 101517, format: 'manga', status: 'completed', year: 2018, malScore: 8.48, pop: 96,
        title: { ar: 'جوجوتسو كايسن', en: 'Jujutsu Kaisen' }, author: { ar: 'غيغي أكوتامي', en: 'Gege Akutami' },
        aliases: ['جوجوتسو', 'كايسن', 'جوجتسو', 'jujutsu kaisen', 'jjk', 'gojo', 'sukuna'],
        genres: ['action', 'dark_fantasy', 'supernatural', 'shonen'],
        synopsis: { ar: 'بعد ابتلاع إصبع ملعون لملك اللعنات سوكونا لإنقاذ أصدقائه، ينضم يوجي إيتادوري إلى مدرسة طوكيو للسحر لمحاربة اللعنات.', en: 'After swallowing a cursed finger of Ryomen Sukuna, Yuji Itadori joins Tokyo Jujutsu High to exorcise curses.' } },
      { id: 'tokyo-ghoul', anilistId: 63327, format: 'manga', status: 'completed', year: 2011, malScore: 8.54, pop: 92,
        title: { ar: 'طوكيو غول', en: 'Tokyo Ghoul' }, author: { ar: 'سوي إيشيدا', en: 'Sui Ishida' },
        aliases: ['طوكيو غول', 'توكيو غول', 'tokyo ghoul', 'kaneki', 'كانيكي'],
        genres: ['action', 'dark_fantasy', 'psychological', 'horror', 'seinen'],
        synopsis: { ar: 'يتحول الطالب الهادئ كانيكي كين إلى هجين بين البشر والغيلان بعد حادث غامض، فيجد نفسه عالقاً بين عالمين متصارعين.', en: 'After a deadly encounter, college student Ken Kaneki becomes a half-ghoul caught between humans and the ghoul underworld.' } },
      { id: 'fullmetal-alchemist', anilistId: 30025, format: 'manga', status: 'completed', year: 2001, malScore: 9.03, pop: 96,
        title: { ar: 'الخيميائي الفولاذي', en: 'Fullmetal Alchemist' }, author: { ar: 'هيرومو أراكاوا', en: 'Hiromu Arakawa' },
        aliases: ['الخيميائي الفولاذي', 'فول ميتال', 'fullmetal alchemist', 'fma'],
        genres: ['action', 'adventure', 'fantasy', 'drama', 'shonen'],
        synopsis: { ar: 'يبحث الشقيقان إدوارد وألفونس إلريك عن حجر الفلاسفة لاستعادة جسديهما بعد محاولة خيميائية محرّمة.', en: 'Two brothers search for the Philosopher’s Stone to restore their bodies after a forbidden alchemy ritual goes wrong.' } },
      { id: 'hunter-x-hunter', anilistId: 30026, format: 'manga', status: 'ongoing', year: 1998, malScore: 8.75, pop: 97,
        title: { ar: 'هنتر إكس هنتر', en: 'Hunter x Hunter' }, author: { ar: 'يوشيهيرو توغاشي', en: 'Yoshihiro Togashi' },
        aliases: ['هنتر', 'القناص', 'هنتر اكس هنتر', 'hunter x hunter', 'hxh', 'gon', 'killua'],
        genres: ['action', 'adventure', 'fantasy', 'shonen'],
        synopsis: { ar: 'يغادر غون قريته ليصبح صياداً محترفاً ويجد والده الأسطوري، ويخوض مع أصدقائه اختبارات ومعارك استراتيجية مذهلة.', en: 'Gon leaves home to become a licensed Hunter and track down his legendary father across perilous trials.' } },
      { id: 'kingdom', anilistId: 46765, format: 'manga', status: 'ongoing', year: 2006, malScore: 9.00, pop: 93,
        title: { ar: 'كينغدوم', en: 'Kingdom' }, author: { ar: 'ياسوهيسا هارا', en: 'Yasuhisa Hara' },
        aliases: ['كينغدوم', 'كنقدوم', 'المملكة', 'kingdom', 'shin'],
        genres: ['action', 'historical', 'drama', 'seinen'],
        synopsis: { ar: 'في حقبة الممالك المتحاربة بالصين القديمة، يحلم اليتيم شين بأن يصبح أعظم جنرال تحت السماء.', en: 'Set during China’s Warring States period, war orphan Shin dreams of becoming the greatest general under the heavens.' } },
      { id: 'oyasumi-punpun', anilistId: 34632, format: 'manga', status: 'completed', year: 2007, malScore: 9.02, pop: 91,
        title: { ar: 'ليلة سعيدة بونبون', en: 'Oyasumi Punpun' }, author: { ar: 'إينيو أسانو', en: 'Inio Asano' },
        aliases: ['بونبون', 'اوياسومي بونبون', 'ليلة سعيدة', 'oyasumi punpun', 'goodnight punpun'],
        genres: ['psychological', 'drama', 'seinen'],
        synopsis: { ar: 'رحلة نفسية مؤثرة وواقعية تتتبع نمو فتى عادي من الطفولة حتى البلوغ وسط صراعات الأسرة والحب والوحدة.', en: 'A raw psychological coming-of-age story following an ordinary boy from childhood through the weight of adulthood.' } },
      { id: '20th-century-boys', anilistId: 30003, format: 'manga', status: 'completed', year: 1999, malScore: 8.95, pop: 90,
        title: { ar: 'فتيان القرن العشرين', en: '20th Century Boys' }, author: { ar: 'ناوكي أوراساوا', en: 'Naoki Urasawa' },
        aliases: ['فتيان القرن العشرين', '20th century boys', 'friend'],
        genres: ['mystery', 'psychological', 'thriller', 'scifi', 'seinen'],
        synopsis: { ar: 'تتحول لعبة طفولة بريئة إلى مخطط غامض لتدمير العالم يقوده شخص مجهول يُدعى «الصديق».', en: 'A childhood prophecy scribbled in a notebook comes to life under a sinister cult leader known only as Friend.' } },
      { id: 'pluto', anilistId: 30745, format: 'manga', status: 'completed', year: 2003, malScore: 8.60, pop: 89,
        title: { ar: 'بلوتو', en: 'Pluto' }, author: { ar: 'ناوكي أوراساوا', en: 'Naoki Urasawa' },
        aliases: ['بلوتو', 'pluto', 'gesicht'],
        genres: ['mystery', 'scifi', 'thriller', 'psychological', 'seinen'],
        synopsis: { ar: 'يتولى المحقق الآلي غيزيخت التحقيق في سلسلة اغتيالات تستهدف أقوى الروبوتات والبشر في عالم مستقبلي متوتر.', en: 'Europol detective Gesicht investigates a chilling string of murders targeting the world’s most advanced robots.' } },
      { id: 'akame-ga-kill', anilistId: 55132, format: 'manga', status: 'completed', year: 2010, malScore: 7.75, pop: 91,
        title: { ar: 'أكامي غا كيل!', en: 'Akame ga KILL!' }, author: { ar: 'تاكاهيرو', en: 'Takahiro' },
        aliases: ['اكامي جا كيل', 'اكامي غا كيل', 'akame ga kill', 'night raid', 'tatsumi'],
        genres: ['action', 'dark_fantasy', 'drama', 'shonen'],
        synopsis: { ar: 'ينضم الشاب تاتسومي إلى فرقة الاغتيال السرية «نايت رايد» لإسقاط إمبراطورية فاسدة باستخدام أسلحة أثرية فتاكة.', en: 'Young fighter Tatsumi joins the covert assassin group Night Raid to overthrow a corrupt empire using ancient imperial arms.' } },
      { id: 'claymore', anilistId: 30583, format: 'manga', status: 'completed', year: 2001, malScore: 7.89, pop: 88,
        title: { ar: 'كلايمور', en: 'Claymore' }, author: { ar: 'نوريهيرو ياغي', en: 'Norihiro Yagi' },
        aliases: ['كلايمور', 'كليمور', 'claymore', 'clare', 'كلير'],
        genres: ['action', 'dark_fantasy', 'adventure', 'horror', 'shonen'],
        synopsis: { ar: 'في عالم تتربص فيه وحوش «اليوما» بالبشر، تقاتل المحاربات الهجينات المعروفات باسم «كلايمور» لحماية القرى بأسيافهن العملاقة.', en: 'In a world haunted by shapeshifting Yoma monsters, half-human warrior women known as Claymores hunt them with colossal swords.' } },
      { id: 'solo-leveling', anilistId: 105398, format: 'manhwa', status: 'completed', year: 2018, malScore: 8.66, pop: 100,
        title: { ar: 'سولو ليفلينغ', en: 'Solo Leveling' }, author: { ar: 'تشوغونغ', en: 'Chugong' },
        aliases: ['سولو ليفلينج', 'سولو ليفلنج', 'سولو لفلنق', 'رفع المستوى الفردي', 'solo leveling', 'jinwoo'],
        genres: ['action', 'fantasy', 'adventure', 'supernatural'],
        synopsis: { ar: 'أضعف صياد في البشرية يكتسب نظاماً سرياً يسمح له وحده برفع مستواه بلا حدود ليصبح ملك الظلال.', en: 'The world’s weakest hunter awakens a mysterious system allowing him alone to level up infinitely.' } },
      { id: 'omniscient-reader', anilistId: 119257, format: 'manhwa', status: 'ongoing', year: 2020, malScore: 8.76, pop: 96,
        title: { ar: 'وجهة نظر القارئ العليم', en: "Omniscient Reader's Viewpoint" }, author: { ar: 'سينغ شونغ', en: 'Sing Shong' },
        aliases: ['القارئ العليم', 'اومنيشنت ريدر', 'omniscient reader', 'orv', 'dokja'],
        genres: ['action', 'fantasy', 'adventure', 'psychological'],
        synopsis: { ar: 'كيم دوكجا هو القارئ الوحيد الذي أنهى رواية ويب استمرت عشر سنوات، وفجأة تتحول أحداثها إلى واقع مميت.', en: 'The sole reader of a decade-long web novel wakes up to find its apocalyptic scenarios becoming reality.' } },
      { id: 'tower-of-god', anilistId: 85143, format: 'manhwa', status: 'ongoing', year: 2010, malScore: 8.39, pop: 92,
        title: { ar: 'برج الإله', en: 'Tower of God' }, author: { ar: 'إس آي يو', en: 'SIU' },
        aliases: ['برج الاله', 'تاور اوف جود', 'tower of god', 'bam'],
        genres: ['action', 'fantasy', 'adventure', 'mystery'],
        synopsis: { ar: 'يدخل بام البرج الغامض الذي يحقق كل أمنية لمن يصل إلى قمته، بحثاً عن رفيقته الوحيدة راتشيل.', en: 'Twenty-Fifth Bam enters a towering enigma where any wish awaits at the summit.' } },
      { id: 'bastard', anilistId: 86964, format: 'manhwa', status: 'completed', year: 2014, malScore: 8.47, pop: 89,
        title: { ar: 'باستارد', en: 'Bastard' }, author: { ar: 'كارنبي كيم', en: 'Carnby Kim' },
        aliases: ['باستارد', 'الوغد', 'bastard'],
        genres: ['thriller', 'psychological', 'horror', 'mystery', 'drama'],
        synopsis: { ar: 'يعيش فتى ضعيف مع والده الذي يبدو مثالياً أمام الناس، لكنه في الحقيقة قاتل متسلسل يجر ابنه معه.', en: 'A timid teenager hides a terrifying secret: his seemingly perfect father is a cold-blooded serial killer.' } },
      { id: 'sweet-home', anilistId: 100954, format: 'manhwa', status: 'completed', year: 2017, malScore: 8.32, pop: 90,
        title: { ar: 'المنزل الجميل', en: 'Sweet Home' }, author: { ar: 'كارنبي كيم', en: 'Carnby Kim' },
        aliases: ['سويت هوم', 'المنزل الجميل', 'sweet home'],
        genres: ['horror', 'thriller', 'psychological', 'action'],
        synopsis: { ar: 'بعد انتقاله إلى شقة صغيرة، يتحول سكان المدينة فجأة إلى وحوش تجسد رغباتهم المظلمة.', en: 'An isolated teenager must fight to survive inside his apartment complex as humans transform into monsters.' } },
      { id: 'the-boxer', anilistId: 116879, format: 'manhwa', status: 'completed', year: 2019, malScore: 8.56, pop: 91,
        title: { ar: 'الملاكم', en: 'The Boxer' }, author: { ar: 'جيونغ جيهون', en: 'JH' },
        aliases: ['الملاكم', 'ذا بوكسر', 'the boxer', 'yu'],
        genres: ['sports', 'drama', 'psychological', 'action'],
        synopsis: { ar: 'ملاكم شاب فاقد للشعور يمتلك موهبة مرعبة، تتقاطع حياته مع مدرب أسطوري وخصوم يبحثون عن معنى النور.', en: 'An emotionless prodigy with terrifying reflexes steps into the ring under a legendary coach.' } },
      { id: 'eleceed', anilistId: 106929, format: 'manhwa', status: 'ongoing', year: 2018, malScore: 8.45, pop: 90,
        title: { ar: 'إليسيد', en: 'Eleceed' }, author: { ar: 'سون جيهو', en: 'Jeho Son' },
        aliases: ['اليسيد', 'eleceed', 'kayden', 'jiwoo'],
        genres: ['action', 'fantasy', 'supernatural'],
        synopsis: { ar: 'شاب طيب يمتلك سرعة خارقة يلتقي بأقوى مستيقظ في العالم محبوساً داخل جسد قط سمين.', en: 'A kindhearted speedster teams up with one of the world’s strongest awakeners trapped inside a fat cat.' } },
      { id: 'tbate', anilistId: 107068, format: 'manhwa', status: 'ongoing', year: 2018, malScore: 8.42, pop: 94,
        title: { ar: 'البداية بعد النهاية', en: 'The Beginning After the End' }, author: { ar: 'تيرتل مي', en: 'TurtleMe' },
        aliases: ['البداية بعد النهاية', 'tbate', 'the beginning after the end', 'arthur'],
        genres: ['action', 'fantasy', 'adventure'],
        synopsis: { ar: 'يُبعث الملك غراي في عالم السحر والوحوش باسم آرثر ليوين، محاولاً تصحيح أخطاء حياته السابقة.', en: 'Reincarnated into a world of magic and monsters, former King Grey begins anew as Arthur Leywin.' } }
    ];


    const BASE_ANIME_CATALOG = [
      { id: 'anime-aot-s1', anilistId: 16498, malId: 16498, format: 'anime', status: 'completed', year: 2013, malScore: 8.55, pop: 100,
        seasonLabel: { ar: 'الموسم الأول', en: 'Season 1' }, prevSeasonId: '', nextSeasonId: 'anime-aot-s2',
        title: { ar: 'هجوم العمالقة — الموسم 1', en: 'Attack on Titan S1' }, author: { ar: 'استوديو WIT', en: 'Wit Studio' },
        aliases: ['هجوم العمالقة', 'اتاك اون تايتن', 'attack on titan', 'shingeki no kyojin', 'aot'],
        genres: ['action', 'dark_fantasy', 'mystery', 'drama', 'shonen'],
        synopsis: { ar: 'بعد قرن من السلام خلف الأسوار العملاقة، يظهر العملاق الضخم ليحطم السور وتبدأ معركة إيرين ييغر للبقاء وكشف الحقيقة.', en: 'After a century of peace behind colossal walls, the Colossal Titan breaches the gate, launching Eren Yeager into a brutal battle for survival.' } },
      { id: 'anime-aot-s2', anilistId: 20958, malId: 25777, format: 'anime', status: 'completed', year: 2017, malScore: 8.52, pop: 97,
        seasonLabel: { ar: 'الموسم الثاني', en: 'Season 2' }, prevSeasonId: 'anime-aot-s1', nextSeasonId: 'anime-aot-s3',
        title: { ar: 'هجوم العمالقة — الموسم 2', en: 'Attack on Titan S2' }, author: { ar: 'استوديو WIT', en: 'Wit Studio' },
        aliases: ['هجوم العمالقة 2', 'attack on titan s2', 'aot s2'],
        genres: ['action', 'dark_fantasy', 'mystery', 'drama', 'shonen'],
        synopsis: { ar: 'تتكشف خيانات صادمة داخل فيلق الاستطلاع مع ظهور العملاق الوحش وأسرار الأسوار القديمة.', en: 'Shocking betrayals inside the Scout Regiment unfold alongside the mysterious Beast Titan and secrets hidden within the walls.' } },
      { id: 'anime-aot-s3', anilistId: 99147, malId: 35760, format: 'anime', status: 'completed', year: 2018, malScore: 8.63, pop: 98,
        seasonLabel: { ar: 'الموسم الثالث', en: 'Season 3' }, prevSeasonId: 'anime-aot-s2', nextSeasonId: 'anime-aot-final',
        title: { ar: 'هجوم العمالقة — الموسم 3', en: 'Attack on Titan S3' }, author: { ar: 'استوديو WIT', en: 'Wit Studio' },
        aliases: ['هجوم العمالقة 3', 'attack on titan s3', 'aot s3'],
        genres: ['action', 'dark_fantasy', 'mystery', 'drama', 'shonen'],
        synopsis: { ar: 'ينطلق الفيلق لاستعادة شيغانشينا والوصول إلى قبو منزل إيرين الذي يحمل سر البشرية بأكملها.', en: 'The Scouts embark on the mission to retake Shiganshina and uncover the truth locked inside Eren’s basement.' } },
      { id: 'anime-aot-final', anilistId: 110277, malId: 40028, format: 'anime', status: 'completed', year: 2020, malScore: 8.80, pop: 99,
        seasonLabel: { ar: 'الموسم الأخير', en: 'Final Season' }, prevSeasonId: 'anime-aot-s3', nextSeasonId: '',
        title: { ar: 'هجوم العمالقة — الموسم الأخير', en: 'Attack on Titan: Final Season' }, author: { ar: 'استوديو MAPPA', en: 'MAPPA' },
        aliases: ['هجوم العمالقة الاخير', 'attack on titan final', 'aot final'],
        genres: ['action', 'dark_fantasy', 'mystery', 'drama', 'psychological'],
        synopsis: { ar: 'الحرب الكبرى تتخطى الأسوار وتصل إلى مارلي، حيث تتصادم الحرية والانتقام في الخاتمة الملحمية.', en: 'The conflict crosses the sea to Marley as freedom and vengeance collide in the epic finale.' } },
      { id: 'anime-jjk-s1', anilistId: 113415, malId: 40748, format: 'anime', status: 'completed', year: 2020, malScore: 8.60, pop: 98,
        seasonLabel: { ar: 'الموسم الأول', en: 'Season 1' }, prevSeasonId: '', nextSeasonId: 'anime-jjk-s2',
        title: { ar: 'جوجوتسو كايسن — الموسم 1', en: 'Jujutsu Kaisen S1' }, author: { ar: 'استوديو MAPPA', en: 'MAPPA' },
        aliases: ['جوجوتسو', 'جوجتسو كايسن', 'jujutsu kaisen', 'jjk'],
        genres: ['action', 'dark_fantasy', 'supernatural', 'shonen'],
        synopsis: { ar: 'يبتلع يوجي إيتادوري إصبع سوكونا لإنقاذ أصدقائه ويدخل عالم السحرة واللعنات تحت إشراف ساتورو غوجو.', en: 'Yuji Itadori swallows Sukuna’s cursed finger and enters the jujutsu sorcery world under Satoru Gojo.' } },
      { id: 'anime-jjk-s2', anilistId: 145064, malId: 51009, format: 'anime', status: 'completed', year: 2023, malScore: 8.76, pop: 99,
        seasonLabel: { ar: 'الموسم الثاني (شيبويا)', en: 'Season 2 (Shibuya)' }, prevSeasonId: 'anime-jjk-s1', nextSeasonId: '',
        title: { ar: 'جوجوتسو كايسن — الموسم 2', en: 'Jujutsu Kaisen S2' }, author: { ar: 'استوديو MAPPA', en: 'MAPPA' },
        aliases: ['جوجوتسو 2', 'شيبويا', 'jujutsu kaisen s2', 'jjk s2'],
        genres: ['action', 'dark_fantasy', 'supernatural', 'shonen'],
        synopsis: { ar: 'من ماضي غوجو وغيتو إلى حادثة شيبويا الكارثية التي تقلب موازين عالم الجوجوتسو بالكامل.', en: 'From Gojo’s hidden past to the devastating Shibuya Incident that reshapes the jujutsu world.' } },
      { id: 'anime-solo-s1', anilistId: 151807, malId: 52299, format: 'anime', status: 'completed', year: 2024, malScore: 8.30, pop: 99,
        seasonLabel: { ar: 'الموسم الأول', en: 'Season 1' }, prevSeasonId: '', nextSeasonId: 'anime-solo-s2',
        title: { ar: 'سولو ليفلينغ — الموسم 1', en: 'Solo Leveling S1' }, author: { ar: 'A-1 Pictures', en: 'A-1 Pictures' },
        aliases: ['سولو ليفلينغ', 'سولو ليفلنج', 'solo leveling', 'jinwoo'],
        genres: ['action', 'fantasy', 'adventure', 'supernatural'],
        synopsis: { ar: 'أضعف صياد في العالم ينجو من الزنزانة المزدوجة ويحصل على نظام سري يتيح له رفع مستواه بلا حدود.', en: 'The weakest hunter survives a deadly double dungeon and awakens a secret leveling system.' } },
      { id: 'anime-solo-s2', anilistId: 176496, malId: 58567, format: 'anime', status: 'completed', year: 2025, malScore: 8.75, pop: 100,
        seasonLabel: { ar: 'الموسم الثاني', en: 'Season 2: Arise' }, prevSeasonId: 'anime-solo-s1', nextSeasonId: '',
        title: { ar: 'سولو ليفلينغ — الموسم 2', en: 'Solo Leveling S2' }, author: { ar: 'A-1 Pictures', en: 'A-1 Pictures' },
        aliases: ['سولو ليفلينغ 2', 'solo leveling s2', 'arise from the shadow'],
        genres: ['action', 'fantasy', 'adventure', 'supernatural'],
        synopsis: { ar: 'سونغ جين وو يوسع جيش الظلال ويواجه بوابات الرتبة S وجزيرة جيجو في معارك مذهلة.', en: 'Sung Jinwoo expands his Shadow Army and confronts S-rank gates and the Jeju Island raid.' } },
      { id: 'anime-vinland-s1', anilistId: 101348, malId: 37521, format: 'anime', status: 'completed', year: 2019, malScore: 8.75, pop: 94,
        seasonLabel: { ar: 'الموسم الأول', en: 'Season 1' }, prevSeasonId: '', nextSeasonId: 'anime-vinland-s2',
        title: { ar: 'ملحمة فينلاند — الموسم 1', en: 'Vinland Saga S1' }, author: { ar: 'استوديو WIT', en: 'Wit Studio' },
        aliases: ['فينلاند', 'vinland saga', 'thorfinn'],
        genres: ['action', 'historical', 'adventure', 'drama', 'seinen'],
        synopsis: { ar: 'ثورفين يرافق فرقة أسكيلاد في غزوات الفايكنغ سعياً لانتقامه وسط صراعات الملوك.', en: 'Young Thorfinn follows Askeladd’s Viking band seeking vengeance amid warring kingdoms.' } },
      { id: 'anime-vinland-s2', anilistId: 136430, malId: 49387, format: 'anime', status: 'completed', year: 2023, malScore: 8.82, pop: 95,
        seasonLabel: { ar: 'الموسم الثاني', en: 'Season 2' }, prevSeasonId: 'anime-vinland-s1', nextSeasonId: '',
        title: { ar: 'ملحمة فينلاند — الموسم 2', en: 'Vinland Saga S2' }, author: { ar: 'استوديو MAPPA', en: 'MAPPA' },
        aliases: ['فينلاند 2', 'vinland saga s2'],
        genres: ['historical', 'drama', 'seinen', 'adventure'],
        synopsis: { ar: 'رحلة ثورفين العميقة نحو السلام والبحث عن معنى أن يكون «محارباً حقيقياً» بلا أعداء.', en: 'Thorfinn’s moving journey toward redemption and discovering what it means to be a true warrior.' } },
      { id: 'anime-death-note', anilistId: 1535, malId: 1535, format: 'anime', status: 'completed', year: 2006, malScore: 8.62, pop: 99,
        seasonLabel: { ar: 'كامل (37 حلقة)', en: 'Complete (37 Eps)' }, prevSeasonId: '', nextSeasonId: '',
        title: { ar: 'أنمي مذكرة الموت', en: 'Death Note (Anime)' }, author: { ar: 'استوديو Madhouse', en: 'Madhouse' },
        aliases: ['ديث نوت انمي', 'مذكرة الموت انمي', 'death note anime'],
        genres: ['mystery', 'psychological', 'thriller', 'supernatural'],
        synopsis: { ar: 'الصراع الذهني الأعظم بين لايت ياغامي والمحقق «إل» في أنمي الغموض الأسطوري.', en: 'The ultimate cat-and-mouse psychological battle between Light Yagami and detective L.' } },
      { id: 'anime-chainsaw-man', anilistId: 127230, malId: 44511, format: 'anime', status: 'completed', year: 2022, malScore: 8.48, pop: 96,
        seasonLabel: { ar: 'الموسم الأول', en: 'Season 1' }, prevSeasonId: '', nextSeasonId: '',
        title: { ar: 'أنمي رجل المنشار', en: 'Chainsaw Man (Anime)' }, author: { ar: 'استوديو MAPPA', en: 'MAPPA' },
        aliases: ['تشينسو مان انمي', 'رجل المنشار انمي', 'chainsaw man anime'],
        genres: ['action', 'dark_fantasy', 'horror', 'supernatural', 'shonen'],
        synopsis: { ar: 'إخراج سينمائي مذهل لرحلة دينجي وبوتشيتا في قسم الأمن العام لصيد الشياطين.', en: 'A cinematic adaptation of Denji and Pochita’s wild devil-hunting chaos in Public Safety.' } },
      { id: 'anime-monster', anilistId: 19, malId: 19, format: 'anime', status: 'completed', year: 2004, malScore: 8.88, pop: 93,
        seasonLabel: { ar: 'كامل (74 حلقة)', en: 'Complete (74 Eps)' }, prevSeasonId: '', nextSeasonId: '',
        title: { ar: 'أنمي مونستر', en: 'Monster (Anime)' }, author: { ar: 'استوديو Madhouse', en: 'Madhouse' },
        aliases: ['مونستر انمي', 'monster anime', 'johan'],
        genres: ['mystery', 'psychological', 'thriller', 'drama', 'seinen'],
        synopsis: { ar: 'تحفة الإثارة النفسية في ألمانيا حول الطبيب تينما ومطاردته ليوهان ليبرت.', en: 'A masterwork psychological thriller following Dr. Tenma’s pursuit of Johan Liebert across Germany.' } },
      { id: 'anime-hxh', anilistId: 11061, malId: 11061, format: 'anime', status: 'completed', year: 2011, malScore: 9.04, pop: 98,
        seasonLabel: { ar: 'كامل (148 حلقة)', en: 'Complete (148 Eps)' }, prevSeasonId: '', nextSeasonId: '',
        title: { ar: 'القناص — Hunter x Hunter', en: 'Hunter x Hunter (2011)' }, author: { ar: 'استوديو Madhouse', en: 'Madhouse' },
        aliases: ['القناص', 'هنتر انمي', 'hunter x hunter anime', 'hxh'],
        genres: ['action', 'adventure', 'fantasy', 'shonen'],
        synopsis: { ar: 'رحلة غون وكيلوا عبر اختبار الصيادين وعصابة العناكب وآرك نمل الكيميرا الأسطوري.', en: 'Gon and Killua’s iconic adventure from the Hunter Exam to the Phantom Troupe and Chimera Ant arc.' } },
      { id: 'anime-steins-gate', anilistId: 9253, malId: 9253, format: 'anime', status: 'completed', year: 2011, malScore: 9.07, pop: 95,
        seasonLabel: { ar: 'كامل (24 حلقة)', en: 'Complete (24 Eps)' }, prevSeasonId: '', nextSeasonId: '',
        title: { ar: 'شتاينز؛غيت', en: 'Steins;Gate' }, author: { ar: 'White Fox', en: 'White Fox' },
        aliases: ['شتاينز جيت', 'ستاينز قيت', 'steins gate'],
        genres: ['scifi', 'thriller', 'psychological', 'mystery', 'drama'],
        synopsis: { ar: 'يكتشف العالم غريب الأطوار أوكابي طريقة لإرسال رسائل عبر الزمن، فتتوالى عواقب مرعبة تهدد أصدقاءه.', en: 'Eccentric scientist Okabe discovers how to send messages to the past, triggering dire temporal consequences.' } },
      { id: 'anime-fmab', anilistId: 5114, malId: 5114, format: 'anime', status: 'completed', year: 2009, malScore: 9.09, pop: 97,
        seasonLabel: { ar: 'كامل (64 حلقة)', en: 'Complete (64 Eps)' }, prevSeasonId: '', nextSeasonId: '',
        title: { ar: 'الخيميائي الفولاذي: الأخوّة', en: 'Fullmetal Alchemist: Brotherhood' }, author: { ar: 'استوديو Bones', en: 'Bones' },
        aliases: ['الخيميائي الفولاذي', 'فول ميتال انمي', 'fmab'],
        genres: ['action', 'adventure', 'fantasy', 'drama', 'shonen'],
        synopsis: { ar: 'رحلة الأخوين إلريك في البحث عن حجر الفلاسفة وسط مؤامرة تهز أركان الدولة.', en: 'The Elric brothers search for the Philosopher’s Stone while unraveling a nationwide conspiracy.' } }
    ];

    const PRESET_BANNERS = [
      { id: 'crimson-moon', ar: 'قمر الدم', en: 'Crimson Moon', css: 'radial-gradient(circle at 82% 28%, rgba(225,29,72,0.72) 0%, rgba(127,29,29,0.45) 26%, #0b0d14 72%), linear-gradient(135deg, #1a0b14 0%, #090b12 100%)' },
      { id: 'tokyo-neon', ar: 'نيون طوكيو', en: 'Tokyo Neon', css: 'radial-gradient(circle at 18% 25%, rgba(236,72,153,0.55) 0%, transparent 45%), radial-gradient(circle at 85% 70%, rgba(6,182,212,0.55) 0%, transparent 50%), linear-gradient(135deg, #0d1022 0%, #150d24 100%)' },
      { id: 'violet-nebula', ar: 'سديم البنفسج', en: 'Violet Nebula', css: 'radial-gradient(circle at 75% 20%, rgba(139,92,246,0.65) 0%, transparent 52%), radial-gradient(circle at 20% 80%, rgba(59,130,246,0.45) 0%, transparent 50%), linear-gradient(135deg, #100c20 0%, #0a0c16 100%)' },
      { id: 'emerald-forest', ar: 'غابة الزمرد', en: 'Emerald Dusk', css: 'radial-gradient(circle at 70% 30%, rgba(16,185,129,0.55) 0%, transparent 55%), linear-gradient(135deg, #061b18 0%, #0a0e14 100%)' },
      { id: 'golden-storm', ar: 'عاصفة الذهب', en: 'Golden Storm', css: 'radial-gradient(circle at 80% 25%, rgba(245,158,11,0.6) 0%, transparent 48%), linear-gradient(135deg, #1c1306 0%, #0b0c12 100%)' },
      { id: 'cyber-horizon', ar: 'أفق السايبر', en: 'Cyber Horizon', css: 'repeating-linear-gradient(90deg, rgba(6,182,212,0.06) 0 1px, transparent 1px 28px), radial-gradient(circle at 50% 0%, rgba(6,182,212,0.5) 0%, #090d16 70%)' },
      { id: 'obsidian-sakura', ar: 'ساكورا الليل', en: 'Night Sakura', css: 'radial-gradient(circle at 25% 30%, rgba(244,63,94,0.48) 0%, transparent 48%), radial-gradient(circle at 80% 35%, rgba(251,113,133,0.35) 0%, transparent 45%), linear-gradient(135deg, #1b0e18 0%, #0b0b12 100%)' },
      { id: 'midnight-wave', ar: 'موج منتصف الليل', en: 'Midnight Wave', css: 'radial-gradient(circle at 30% 20%, rgba(56,189,248,0.45) 0%, transparent 50%), linear-gradient(135deg, #071324 0%, #090a10 100%)' },
      { id: 'crimson-eclipse-vip', plusOnly: true, ar: '💎 كسوف قرمزي', en: '💎 Crimson Eclipse', css: 'radial-gradient(circle at 76% 24%, rgba(244,63,94,0.82) 0%, rgba(136,19,55,0.45) 30%, #090a10 74%), linear-gradient(135deg, #2a0814 0%, #090a12 100%)' },
      { id: 'aurora-diamond-vip', plusOnly: true, ar: '💎 شفق الألماس', en: '💎 Diamond Aurora', css: 'radial-gradient(circle at 20% 22%, rgba(56,189,248,0.68) 0%, transparent 48%), radial-gradient(circle at 82% 72%, rgba(168,85,247,0.68) 0%, transparent 52%), linear-gradient(135deg, #071929 0%, #150b29 100%)' },
      { id: 'obsidian-gold-vip', plusOnly: true, ar: '💎 ذهب الأوبسيديان', en: '💎 Obsidian Gold', css: 'radial-gradient(circle at 50% 0%, rgba(251,191,36,0.68) 0%, rgba(217,119,6,0.22) 38%, #07080d 78%), linear-gradient(160deg, #1b1407 0%, #06070b 100%)' },
      { id: 'royal-throne', ownerOnly: true, ar: '👑 العرش الذهبي', en: '👑 Royal Gold', css: 'radial-gradient(circle at 75% 22%, rgba(251,191,36,0.78) 0%, rgba(180,83,9,0.42) 32%, #0a0b10 76%), linear-gradient(135deg, #241705 0%, #08090d 100%)' }
    ];

    const STARTER_RECS = [
      { id: 'rec-1', sourceId: 'death-note', targetId: 'monster', author: 'عمر السالم', reason: 'نفس الصراع النفسي والذكاء الحاد بين البطل والخصم.', votes: 42, ts: Date.now() - 86400000 * 3 },
      { id: 'rec-2', sourceId: 'chainsaw-man', targetId: 'jujutsu-kaisen', author: 'سارة م.', reason: 'أكشن سريع وعالم شياطين ولعنات بأجواء مظلمة ومشوقة.', votes: 38, ts: Date.now() - 86400000 * 2 },
      { id: 'rec-3', sourceId: 'berserk', targetId: 'vagabond', author: 'خالد العتيبي', reason: 'عمق فلسفي وتطور شخصية أسطوري مع رسم فني مذهل.', votes: 54, ts: Date.now() - 86400000 * 5 },
      { id: 'rec-4', sourceId: 'solo-leveling', targetId: 'omniscient-reader', author: 'يوسف ح.', reason: 'نظام مستويات وتشويق متصاعد وبناء عالم مانهوا استثنائي.', votes: 61, ts: Date.now() - 86400000 },
      { id: 'rec-5', sourceId: 'monster', targetId: '20th-century-boys', author: 'نورة ع.', reason: 'نفس المؤلف ونفس العبقرية في حبك الغموض المتشابك.', votes: 29, ts: Date.now() - 86400000 * 4 }
    ];

    // -----------------------------------------------------------------------
    // 5. STATE & PERSISTENCE (LocalStorage + Firebase Sync)
    // -----------------------------------------------------------------------
    const STORAGE_KEY = 'sayro_v12_state';
    const COVER_CACHE_KEY = 'sayro_v12_covers';
    const THEMES = ['crimson', 'violet', 'amber', 'emerald', 'cyan'];

    const DEFAULT_ANIME_SHELVES = [
      { id: 'anime-pop', target: 'anime', type: 'anime_pop', title: { ar: 'الأكثر شعبية في الأنمي', en: 'Most Popular Anime' }, visible: true, pinnedIds: [], excludedIds: [] },
      { id: 'anime-top-rated', target: 'anime', type: 'anime_top', title: { ar: 'الأعلى تقييماً في الأنمي', en: 'Top Rated Anime' }, visible: true, pinnedIds: [], excludedIds: [] },
      { id: 'anime-seasons', target: 'anime', type: 'anime_seasons', title: { ar: 'سلاسل متعددة الأجزاء', en: 'Multi-Season Series' }, visible: true, pinnedIds: [], excludedIds: [] },
      { id: 'anime-action', target: 'anime', type: 'anime_action', title: { ar: 'أنمي أكشن وفانتازيا', en: 'Action & Fantasy Anime' }, visible: true, pinnedIds: [], excludedIds: [] },
      { id: 'anime-mystery', target: 'anime', type: 'anime_mystery', title: { ar: 'أنمي غموض وإثارة نفسية', en: 'Mystery & Psychological Anime' }, visible: true, pinnedIds: [], excludedIds: [] },
      { id: 'anime-adventure', target: 'anime', type: 'anime_adventure', title: { ar: 'أنمي مغامرة وشونين', en: 'Adventure & Shonen Anime' }, visible: true, pinnedIds: [], excludedIds: [] },
      { id: 'anime-drama', target: 'anime', type: 'anime_drama', title: { ar: 'أنمي دراما وتاريخي', en: 'Drama & Historical Anime' }, visible: true, pinnedIds: [], excludedIds: [] }
    ];

    const DEFAULT_SHELVES = [
      { id: 'for-you', target: 'home', type: 'for_you', title: { ar: 'مختارات ذكية لك', en: 'Picked For You' }, visible: true, pinnedIds: [], excludedIds: [] },
      { id: 'popular', target: 'home', type: 'popular', title: { ar: 'الأكثر شعبية', en: 'Most Popular' }, visible: true, pinnedIds: [], excludedIds: [] },
      { id: 'top-sayro', target: 'home', type: 'top_sayro', title: { ar: 'الأعلى تقييماً في سايرو', en: 'Top Rated on SAYRØ' }, visible: true, pinnedIds: [], excludedIds: [] },
      { id: 'manga', target: 'home', type: 'manga', title: { ar: 'مانجا يابانية', en: 'Japanese Manga' }, visible: true, pinnedIds: [], excludedIds: [] },
      { id: 'manhwa', target: 'home', type: 'manhwa', title: { ar: 'مانهوا كورية', en: 'Korean Manhwa' }, visible: true, pinnedIds: [], excludedIds: [] },
      { id: 'anime-top', target: 'home', type: 'anime', title: { ar: 'أبرز الأنميات للمشاهدة', en: 'Featured Anime' }, visible: true, pinnedIds: [], excludedIds: [] },
      { id: 'mystery', target: 'home', type: 'mystery', title: { ar: 'غموض وإثارة نفسية', en: 'Mystery & Psychological' }, visible: true, pinnedIds: [], excludedIds: [] },
      { id: 'action', target: 'home', type: 'action', title: { ar: 'أكشن وفانتازيا مظلمة', en: 'Action & Dark Fantasy' }, visible: true, pinnedIds: [], excludedIds: [] },
      ...DEFAULT_ANIME_SHELVES
    ];

    const defaultState = {
      lang: 'ar',
      theme: 'crimson',
      ownerPinHash: '',
      ownerPinSalt: '',
      ownerPinFallback: '',
      trustedOwnerUid: '',
      geminiProxyUrl: 'https://sayro-translator.rhmdan927.workers.dev',
      cfStreamProxyEnabled: false,
      anisrcEnabled: true,
      anisrcBase: 'https://anisrc.ru',
      vidoraEnabled: true,
      embed1337Enabled: true,
      videasyEnabled: true,
      megaplayEnabled: true,
      autoServerOrder: ['1337embed', 'playapi', 'vidnest', 'vidora', 'anisrc', 'megaplay', 'videasy', 'vidlink', 'vidplus'],
      serverIosHidden: {},
      allAnimeArabicSubDefault: false,
      subscriptionsEnabled: true,
      subscriptionWhatsappUrl: '',
      subscriptionTelegramUrl: '',
      subscriptionChannelUrl: '',
      subscriptionStoreUrl: '',
      subscriptionStoreNote: '',
      mangaTranslatorEnabled: false,
      seenTours: {},
      geminiModel: 'gemini-3.5-flash-lite',
      translateSfx: true,
      bubbleFontFamily: 'Tajawal',
      bubbleFontScale: 100,
      bubbleWhiteningPad: 6,
      readerTint: 'none',
      readerAmbient: 'off',
      readerAmbientVol: 0.28,
      theories: [],
      arenaWins: {},
      customMangaBridges: {},
      recentSearches: [],
      localUser: null,
      cachedAuthUser: null,
      userProfile: {
        displayName: '',
        bio: '',
        avatarEmoji: '⚡',
        avatarBg: '#e11d48',
        avatarUrl: '',
        bannerUrl: '',
        bannerPreset: 'crimson-moon',
        favoriteGenres: ['mystery', 'psychological', 'action'],
        defaultReaderMode: 'vertical',
        playerSeekSec: 10,
        playerSkipIntroSec: 85,
        playerDefaultSpeed: 1,
        playerAutoNext: true,
        iframeAdShield: true,
        username: '',
        usernameChangedAt: 0,
        isPrivate: false,
        dmPrivacy: 'everyone',
        blockedUsers: []
      },
      publicUsers: {},
      following: [],
      chats: {},
      groups: {},
      chatLastRead: {},
      chatLastReadMsgId: {},
      errorLogs: [],
      notifications: [],
      offlineChapters: {},
      watchPartiesHosted: 0,
      nightOwlUnlocked: false,
      dailyGuess: { streak: 0, bestStreak: 0, wins: 0, history: {} },
      airingSchedule: null,
      airingReminders: {},
      airingRemindedToday: {},
      ownerAlertWebhook: '',
      customTrustedHosts: [],
      catalogOverrides: {},
      deletedWorkIds: [],
      heroConfig: {
        visible: true,
        workIds: ['death-note', 'chainsaw-man', 'vagabond', 'berserk', 'solo-leveling']
      },
      homeShelves: DEFAULT_SHELVES,
      showCommunityRecs: true,
      showSmartBecauseShelf: true,
      library: {},
      history: [],
      customLists: [
        { id: 'list-top', name: 'مفضلتي / Top Picks', items: ['death-note', 'chainsaw-man', 'solo-leveling'] }
      ],
      sayroRatings: {
        'death-note': { sum: 94, count: 10, userScore: null },
        'berserk': { sum: 97, count: 10, userScore: null },
        'chainsaw-man': { sum: 91, count: 10, userScore: null },
        'solo-leveling': { sum: 92, count: 10, userScore: null },
        'vagabond': { sum: 95, count: 10, userScore: null }
      },
      workComments: {},
      chapterComments: {},
      episodeComments: {},
      likedComments: {},
      likedRecs: {},
      animeEpisodes: {},
      animeEpisodeCounts: {},
      episodesMigratedToDocs: false,
      animeHistory: [],
      aiNoticeDismissed: false,
      apGuideCollapsed: false,
      recommendations: STARTER_RECS
    };

    const DEFAULT_AUTO_SERVER_ORDER = ['1337embed', 'playapi', 'vidnest', 'vidora', 'anisrc', 'megaplay', 'videasy', 'vidlink', 'vidplus'];

    function normalizeAutoServerOrder(raw, customListOverride) {
      const valid = new Set(DEFAULT_AUTO_SERVER_ORDER);
      const customSrc = Array.isArray(customListOverride)
        ? customListOverride
        : ((typeof window !== 'undefined' && window.state && Array.isArray(window.state.customAnimeServers))
            ? window.state.customAnimeServers
            : []);
      const customIds = customSrc.map(cs => cs && String(cs.id || '').trim()).filter(Boolean);
      customIds.forEach(id => valid.add(id));
      const out = [];
      if (Array.isArray(raw)) {
        raw.forEach(k => {
          const rawStr = String(k || '').trim();
          if (!rawStr) return;
          const low = rawStr.toLowerCase();
          if (valid.has(low) && !out.includes(low)) out.push(low);
          else if ((valid.has(rawStr) || /^cs_[a-zA-Z0-9_-]+$/.test(rawStr)) && !out.includes(rawStr)) out.push(rawStr);
        });
      }
      DEFAULT_AUTO_SERVER_ORDER.forEach(k => { if (!out.includes(k)) out.push(k); });
      customIds.forEach(id => { if (!out.includes(id)) out.push(id); });
      return out;
    }

    const BLOCKED_PUBLIC_HOST_SUFFIXES = [
      'github.io', 'pages.dev', 'workers.dev', 'r2.dev', 'vercel.app', 'netlify.app',
      'web.app', 'firebaseapp.com', 'cloudfront.net', 'appspot.com', 'herokuapp.com',
      'dropbox.com', 'dropboxusercontent.com', 'googleapis.com', 's3.amazonaws.com',
      'azurewebsites.net', 'glitch.me', 'replit.dev', 'ngrok-free.app', 'trycloudflare.com',
      'blogspot.com', 'wordpress.com', 'tumblr.com', 'medium.com'
    ];

    function sanitizeTrustedHost(raw) {
      let clean = String(raw || '').trim().toLowerCase()
        .replace(/^https?:\/\//, '').split('/')[0].split('?')[0].split('#')[0].split(':')[0]
        .replace(/^\.+|\.+$/g, '');
      if (!clean || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(clean)) return '';
      if (BLOCKED_PUBLIC_HOST_SUFFIXES.some(sfx => clean === sfx || clean.endsWith('.' + sfx))) return '';
      return clean;
    }

    function loadState() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return structuredClone(defaultState);
        const parsed = stripUnsafeKeys(JSON.parse(raw));
        const merged = Object.assign(structuredClone(defaultState), parsed);
        merged.userProfile = Object.assign(structuredClone(defaultState.userProfile), parsed.userProfile || {});
        merged.heroConfig = Object.assign(structuredClone(defaultState.heroConfig), parsed.heroConfig || {});
        if (!Array.isArray(merged.homeShelves) || !merged.homeShelves.length) {
          merged.homeShelves = structuredClone(DEFAULT_SHELVES);
        }
        if (!merged.catalogOverrides || typeof merged.catalogOverrides !== 'object') merged.catalogOverrides = {};
        if (!Array.isArray(merged.deletedWorkIds)) merged.deletedWorkIds = [];
        if (!Array.isArray(merged.customTrustedHosts)) merged.customTrustedHosts = [];
        merged.customTrustedHosts = Array.from(new Set(merged.customTrustedHosts.map(sanitizeTrustedHost).filter(Boolean)));
        if (!merged.likedComments || typeof merged.likedComments !== 'object') merged.likedComments = {};
        if (!merged.likedRecs || typeof merged.likedRecs !== 'object') merged.likedRecs = {};
        if (!merged.episodeComments || typeof merged.episodeComments !== 'object') merged.episodeComments = {};
        if (!merged.animeEpisodes || typeof merged.animeEpisodes !== 'object') merged.animeEpisodes = {};
        if (!merged.animeEpisodeCounts || typeof merged.animeEpisodeCounts !== 'object') merged.animeEpisodeCounts = {};
        merged.episodesMigratedToDocs = Boolean(merged.episodesMigratedToDocs);
        if (!Array.isArray(merged.animeHistory)) merged.animeHistory = [];
        if (!merged.publicUsers || typeof merged.publicUsers !== 'object') merged.publicUsers = {};
        if (!Array.isArray(merged.following)) merged.following = [];
        if (!merged.chats || typeof merged.chats !== 'object') merged.chats = {};
        if (!merged.groups || typeof merged.groups !== 'object') merged.groups = {};
        Object.values(merged.groups).forEach(g => { if (g && typeof g === 'object') g.messages = []; });
        if (!merged.chatLastRead || typeof merged.chatLastRead !== 'object') merged.chatLastRead = {};
        if (!merged.chatLastReadMsgId || typeof merged.chatLastReadMsgId !== 'object') merged.chatLastReadMsgId = {};
        if (!Array.isArray(merged.userProfile.blockedUsers)) merged.userProfile.blockedUsers = [];
        if (!merged.userProfile.dmPrivacy) merged.userProfile.dmPrivacy = 'everyone';
        merged.userProfile.isPrivate = Boolean(merged.userProfile.isPrivate);
        if (typeof merged.userProfile.iframeAdShield !== 'boolean') merged.userProfile.iframeAdShield = true;
        if (!Array.isArray(merged.errorLogs)) merged.errorLogs = [];
        if (!Array.isArray(merged.notifications)) merged.notifications = [];
        if (!merged.offlineChapters || typeof merged.offlineChapters !== 'object') merged.offlineChapters = {};
        Object.values(merged.offlineChapters).forEach(oc => { if (oc && 'cachedUrls' in oc) delete oc.cachedUrls; });
        if (!merged.dailyGuess || typeof merged.dailyGuess !== 'object') merged.dailyGuess = { streak: 0, bestStreak: 0, wins: 0, history: {} };
        if (!merged.dailyGuess.history || typeof merged.dailyGuess.history !== 'object') merged.dailyGuess.history = {};
        if (!Array.isArray(merged.theories)) merged.theories = [];
        if (!Array.isArray(merged.recentSearches)) merged.recentSearches = [];
        if (!merged.arenaWins || typeof merged.arenaWins !== 'object') merged.arenaWins = {};
        if (!merged.customMangaBridges || typeof merged.customMangaBridges !== 'object') merged.customMangaBridges = {};
        if (typeof merged.readerAmbient !== 'string') merged.readerAmbient = 'off';
        if (typeof merged.readerAmbientVol !== 'number' || !isFinite(merged.readerAmbientVol)) merged.readerAmbientVol = 0.28;
        merged.watchPartiesHosted = Number(merged.watchPartiesHosted || 0);
        merged.nightOwlUnlocked = Boolean(merged.nightOwlUnlocked);
        if (!merged.airingReminders || typeof merged.airingReminders !== 'object') merged.airingReminders = {};
        if (!merged.airingRemindedToday || typeof merged.airingRemindedToday !== 'object') merged.airingRemindedToday = {};
        if (typeof merged.geminiProxyUrl !== 'string' || !merged.geminiProxyUrl.trim()) merged.geminiProxyUrl = 'https://sayro-translator.rhmdan927.workers.dev';
        if (typeof merged.anisrcEnabled !== 'boolean') merged.anisrcEnabled = true;
        if (typeof merged.anisrcBase !== 'string' || !merged.anisrcBase.trim()) merged.anisrcBase = 'https://anisrc.ru';
        if (typeof merged.vidoraEnabled !== 'boolean') merged.vidoraEnabled = true;
        if (typeof merged.embed1337Enabled !== 'boolean') merged.embed1337Enabled = true;
        if (typeof merged.videasyEnabled !== 'boolean') merged.videasyEnabled = true;
        if (typeof merged.megaplayEnabled !== 'boolean') merged.megaplayEnabled = true;
        if (typeof merged.vidlinkEnabled !== 'boolean') merged.vidlinkEnabled = true;
        if (typeof merged.vidplusEnabled !== 'boolean') merged.vidplusEnabled = true;
        if (typeof merged.playapiEnabled !== 'boolean') merged.playapiEnabled = true;
        if (typeof merged.vidnestEnabled !== 'boolean') merged.vidnestEnabled = true;
        if (!merged.homeWidgetsConfig || typeof merged.homeWidgetsConfig !== 'object') merged.homeWidgetsConfig = { showDailyGuess: true, showCommunityStrip: true };
        merged.v100BonusXp = Number(merged.v100BonusXp || 0);
        merged.autoServerOrder = normalizeAutoServerOrder(merged.autoServerOrder, merged.customAnimeServers);
        if (!merged.serverIosHidden || typeof merged.serverIosHidden !== 'object') merged.serverIosHidden = {};
        merged.allAnimeArabicSubDefault = Boolean(merged.allAnimeArabicSubDefault);
        if (typeof merged.subscriptionsEnabled !== 'boolean') merged.subscriptionsEnabled = true;
        if (typeof merged.subscriptionWhatsappUrl !== 'string') merged.subscriptionWhatsappUrl = '';
        if (typeof merged.subscriptionTelegramUrl !== 'string') merged.subscriptionTelegramUrl = '';
        if (typeof merged.subscriptionChannelUrl !== 'string') merged.subscriptionChannelUrl = '';
        if (typeof merged.subscriptionStoreUrl !== 'string') merged.subscriptionStoreUrl = '';
        if (typeof merged.subscriptionStoreNote !== 'string') merged.subscriptionStoreNote = '';
        merged.mangaTranslatorEnabled = Boolean(merged.mangaTranslatorEnabled);

        if (!merged.seenTours || typeof merged.seenTours !== 'object' || Array.isArray(merged.seenTours)) merged.seenTours = {};
        if ('geminiApiKey' in merged) delete merged.geminiApiKey;
        if (merged.localUser && String(merged.localUser.uid || '').startsWith('local-')) merged.localUser = null;
        if (merged.ownerPinHash === '03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4') { merged.ownerPinHash = ''; merged.ownerPinFallback = ''; }
        merged.homeShelves = merged.homeShelves.map(s => Object.assign({ target: 'home' }, s));
        if (!merged.homeShelves.some(s => s.id === 'anime-top')) {
          merged.homeShelves.splice(Math.min(5, merged.homeShelves.length), 0, { id: 'anime-top', target: 'home', type: 'anime', title: { ar: 'أبرز الأنميات للمشاهدة', en: 'Featured Anime' }, visible: true, pinnedIds: [], excludedIds: [] });
        }
        if (!merged.homeShelves.some(s => s.target === 'anime')) {
          merged.homeShelves = merged.homeShelves.concat(structuredClone(DEFAULT_ANIME_SHELVES));
        }
        return merged;
      } catch { return structuredClone(defaultState); }
    }

    function serializeStateForStorage() {
      const strippedGroups = {};
      Object.entries(state.groups || {}).forEach(([gid, g]) => {
        if (g && typeof g === 'object') {
          const { messages: _dropLocalMsgs, ...metaOnly } = g;
          strippedGroups[gid] = Object.assign({}, metaOnly, { messages: [] });
        }
      });
      // [v1083 Safari Quota Fix] Keep lightweight publicUsers metadata in localStorage,
      // strip heavy Base64 data:image blobs of other users so Safari 5MB quota never overflows.
      const myUidNow = (typeof getCurrentUid === 'function') ? getCurrentUid() : '';
      const strippedPublicUsers = {};
      const pubEntries = Object.entries(state.publicUsers || {});
      const keepEntries = pubEntries.length > 60
        ? pubEntries.sort((a, b) => Number(b[1]?.updatedAt || 0) - Number(a[1]?.updatedAt || 0)).slice(0, 60)
        : pubEntries;
      keepEntries.forEach(([uid, rec]) => {
        if (!rec || typeof rec !== 'object') return;
        const copy = Object.assign({}, rec);
        if (uid !== myUidNow) {
          if (typeof copy.avatarUrl === 'string' && copy.avatarUrl.startsWith('data:') && copy.avatarUrl.length > 2048) copy.avatarUrl = '';
          if (typeof copy.bannerUrl === 'string' && copy.bannerUrl.startsWith('data:') && copy.bannerUrl.length > 2048) copy.bannerUrl = '';
        }
        strippedPublicUsers[uid] = copy;
      });
      return JSON.stringify(Object.assign({}, state, { groups: strippedGroups, publicUsers: strippedPublicUsers }));
    }

    const lastSaveFailureToastAt = {};
    function notifySaveFailure(scope, err) {
      const now = Date.now();
      const key = String(scope || 'local');
      if (now - Number(lastSaveFailureToastAt[key] || 0) < 10000) return;
      lastSaveFailureToastAt[key] = now;
      const isAr = (typeof state !== 'undefined' && state && state.lang) ? state.lang === 'ar' : true;
      const isQuota = Boolean(err && (err.name === 'QuotaExceededError' || err.code === 22 || String(err.message || '').toLowerCase().includes('quota')));
      let msg = '';
      if (key === 'local') {
        msg = isQuota
          ? (isAr ? 'تعذّر حفظ التغييرات محلياً لأن مساحة المتصفح ممتلئة — جرّب حذف بعض الفصول الأوفلاين أو تفريغ السجل.' : 'Could not save locally — browser storage is full. Clear some offline chapters or history.')
          : (isAr ? 'تعذّر حفظ التغييرات على جهازك (تحقق من عدم تفعيل التصفح الخاص أو حظر التخزين).' : 'Could not save changes to this device (storage may be blocked).');
      } else if (key === 'idb') {
        msg = isQuota
          ? (isAr ? 'مساحة التخزين على الجهاز ممتلئة — تعذّر حفظ الفصل محلياً.' : 'Device storage full — failed to save chapter locally.')
          : (isAr ? 'تعذّر حفظ الملف في ذاكرة الجهاز الداخلية (IndexedDB).' : 'Failed to save data to device storage (IndexedDB).');
      } else if (key === 'owner_cloud') {
        msg = isAr ? 'تعذّر حفظ تعديلات الكتالوج في السحابة (Firestore) — تحقق من اتصالك أو حجم البيانات وحاول مجدداً.' : 'Failed to save catalog changes to Firestore — check connection or document size.';
      } else {
        msg = isAr ? 'تعذّر مزامنة وحفظ بيانات حسابك في السحابة — تحقق من اتصالك بالإنترنت.' : 'Could not sync your profile to the cloud — check your internet connection.';
      }
      if (typeof showToast === 'function' && document.getElementById('toast-container')) {
        showToast(msg, 'danger', 7000);
      }
    }

    let _saveStateTimer = null;
    let _saveStatePending = false;
    function saveState() {
      clearTimeout(_saveStateTimer);
      _saveStateTimer = null;
      _saveStatePending = false;
      invalidateMangaCache();
      try {
        localStorage.setItem(STORAGE_KEY, serializeStateForStorage());
        return true;
      } catch {
        try {
          Object.values(state.chats || {}).forEach(c => { if (Array.isArray(c.messages) && c.messages.length > 40) c.messages = c.messages.slice(-40); });
          if (Array.isArray(state.errorLogs) && state.errorLogs.length > 20) state.errorLogs = state.errorLogs.slice(0, 20);
          if (Array.isArray(state.notifications) && state.notifications.length > 35) state.notifications = state.notifications.slice(0, 35);
          localStorage.setItem(STORAGE_KEY, serializeStateForStorage());
          return true;
        } catch (err) {
          notifySaveFailure('local', err);
          return false;
        }
      }
    }
    function scheduleSaveState(delayMs = 280) {
      invalidateMangaCache();
      _saveStatePending = true;
      if (_saveStateTimer) return;
      _saveStateTimer = setTimeout(() => {
        _saveStateTimer = null;
        if (_saveStatePending) saveState();
      }, delayMs);
    }
    window.addEventListener('pagehide', () => { if (_saveStatePending) saveState(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && _saveStatePending) saveState(); });

    const state = loadState();
    window.state = state;
    let coverCache = (() => { try { return JSON.parse(localStorage.getItem(COVER_CACHE_KEY) || '{}'); } catch { return {}; } })();
    let customWorks = [];
    let chapterCounts = {};
    let currentView = 'home';
    let currentDetailId = null;
    let detailLangOverride = null;
    let detailChTab = 'ar';
    let libraryFilter = 'all';
    let smartShelfSeedId = null;
    let homeFormatFilter = 'all';
    let fullCommentsWorkId = null;
    let searchModalTab = 'works';
    let socialHubTab = 'dms';
    let activeChatId = null;
    let activeChatType = null;
    let activeChatUnsub = null;
    let activeChatCloudSynced = false;
    let activeChatLoadError = '';
    let lockedScrollY = 0;
    let isBodyScrollLocked = false;
    let dirtyMainViewRefresh = false;
    let homeGreetingDismissed = false;
    let homeGreetingTimer = null;
    let authCloudUnsubs = [];
    let workCommentSort = 'likes';
    let chapterCommentSort = 'likes';
    let episodeCommentSort = 'likes';
    let activeReplyTarget = null;
    let aiCooldownUntil = 0;
    let aiCooldownTimer = null;
    let ownerAnimeEditEp = null;
    let ownerAnimeDraftServers = [{ name: 'سيرفر 1', qualities: [{ label: '1080p', url: '' }, { label: '720p', url: '' }] }];
    let ownerSelectedAnimeId = 'anime-aot-s1';
    let ownerAnimePanelMode = 'batch';
    let ownerBatchSubMode = 'archive';
    let ownerBatchServerName = 'سيرفر 1';
    let ownerBatchQuality = '1080p';
    let ownerBatchMergeMode = 'merge';
    let ownerBatchArchiveInput = '';
    let ownerBatchPatternInput = '';
    let ownerBatchPatternFrom = 1;
    let ownerBatchPatternTo = 12;
    let ownerBatchPasteInput = '';
    let ownerBatchPasteStart = 1;
    let ownerBatchQueue = [];
    let ownerBatchBusy = false;
    let ownerBatchConfirmClearAll = false;

    // Hero state
    let heroIndex = 0;
    let heroTimer = null;
    let heroPaused = false;
    let heroDragStartX = null;
    let heroDragDeltaX = 0;

    // Browse filters
    const filterState = { query: '', format: 'all', status: 'all', hasChapters: false, onlyArSub: false, sort: 'popular', includeGenres: [], excludeGenres: [] };

    // Profile & Owner CMS state
    let profileTab = 'overview';
    let ownerUnlocked = false;
    let ownerTab = 'works';
    let ownerWorksQuery = '';
    let ownerWorksFilter = 'all';
    let ownerEditingWorkId = null;
    let ownerEditingShelfId = null;
    let ownerFailed = 0;
    let ownerLockUntil = 0;
    let ownerLastActivityAt = 0;
    const OWNER_IDLE_TIMEOUT_MS = 30 * 60 * 1000;

    function isOwnerSessionExpired() {
      return Boolean(ownerUnlocked && ownerLastActivityAt > 0 && (Date.now() - ownerLastActivityAt) > OWNER_IDLE_TIMEOUT_MS);
    }

    function requireOwnerAccess(silent = false) {
      if (!isCloudOwner()) {
        ownerUnlocked = false;
        ownerLastActivityAt = 0;
        if (!silent) showToast(state.lang === 'ar' ? '🛡️ وصول محصور بحساب المالك الموثّق فقط' : '🛡️ Verified Owner access required', 'danger');
        return false;
      }
      if (isOwnerSessionExpired()) {
        ownerUnlocked = false;
        ownerLastActivityAt = 0;
        if (!silent) showToast(state.lang === 'ar' ? '🔒 انتهت جلسة لوحة المالك تلقائياً للأمان — أعد إدخال رمز PIN' : '🔒 Owner session auto-locked for security — enter PIN again', 'danger');
        if (!document.getElementById('owner-modal')?.classList.contains('hidden')) renderOwnerModal();
        return false;
      }
      if (!ownerUnlocked) {
        if (!silent) showToast(state.lang === 'ar' ? '🔒 افتح لوحة المالك برمز PIN أولاً' : '🔒 Unlock Owner CMS with your PIN first', 'danger');
        return false;
      }
      ownerLastActivityAt = Date.now();
      return true;
    }

    function lockOwnerPanelNow() {
      ownerUnlocked = false;
      ownerLastActivityAt = 0;
      if (!document.getElementById('owner-modal')?.classList.contains('hidden')) renderOwnerModal();
      showToast(state.lang === 'ar' ? '🔒 تم قفل لوحة المالك بنجاح' : '🔒 Owner panel locked');
    }
    let brandTapCount = 0;
    let brandTapTimer = null;
    let ownerPdfDoc = null;
    let ownerImgFiles = [];

    // Quick upload state
    let quickPdfDoc = null;
    let quickPdfName = '';
    let quickImgFiles = [];

    // Reader & Translator state
    const translationCache = {};
    const inFlightPages = new Set();
    const pageCanvasCache = {};
    let pageObserver = null;
    let lastReaderScrollTop = 0;
    let peekTimer = null;
    let isPeeking = false;
    let pageSwipeStartX = null;
    let pageSwipeStartY = null;

    const readerState = {
      mangaId: null, chapterId: null, chapterNumber: 1, chapterLang: 'ar',
      chaptersList: [], pages: [], page: 1, totalPages: 0,
      mode: 'vertical', hudVisible: true, width: 94, zoom: 1, brightness: 100,
      translatorActive: false, autoTranslate: false, showOriginal: false,
      commentsDrawerOpen: false
    };

    // Firebase runtime container
    const fb = { ready: false, appId: 'sayro-default', auth: null, db: null, authMod: null, fsMod: null, user: null };
    window.fb = fb;

    function t(key) { return (I18N[state.lang] && I18N[state.lang][key]) || I18N.en[key] || key; }
    function loc(obj, forceLang) {
      const l = forceLang || state.lang;
      if (!obj) return '';
      if (typeof obj === 'string') return obj;
      return obj[l] || obj.ar || obj.en || '';
    }
    function genreLabel(key, forceLang) {
      const l = forceLang || state.lang;
      const g = GENRES.find(x => x.key === key);
      return g ? (g[l] || g.en || g.ar) : key;
    }
    function isOfflineCachedSession() {
      const cu = state && state.cachedAuthUser;
      if (!cu || !cu.uid || !cu.verified) return false;
      if (fb.user && !fb.user.isAnonymous) return false;
      return !fb.ready || !authStateResolved || (typeof navigator !== 'undefined' && navigator.onLine === false);
    }
    function getCurrentUid() {
      if (fb.user && !fb.user.isAnonymous && fb.user.uid) return fb.user.uid;
      if (isOfflineCachedSession() && state.cachedAuthUser && state.cachedAuthUser.uid) return state.cachedAuthUser.uid;
      return '';
    }
    function getActiveUser() {
      const customNick = (state.userProfile && state.userProfile.displayName || '').trim();
      if (fb.user && !fb.user.isAnonymous) {
        return { uid: fb.user.uid, name: customNick || fb.user.displayName || fb.user.email?.split('@')[0] || 'User', email: fb.user.email || '' };
      }
      if (isOfflineCachedSession()) {
        const cu = state.cachedAuthUser;
        return { uid: cu.uid, name: customNick || cu.name || (cu.email ? cu.email.split('@')[0] : 'SAYRØ User'), email: cu.email || '', offlineCached: true };
      }
      return null;
    }
    function statusLabel(st, forceLang) {
      const l = forceLang || state.lang;
      if (st === 'ongoing') return l === 'ar' ? 'مستمر' : 'Ongoing';
      if (st === 'hiatus') return l === 'ar' ? 'متوقف' : 'Hiatus';
      return l === 'ar' ? 'مكتمل' : 'Completed';
    }
    function statusColorClass(st) {
      if (st === 'ongoing') return 'text-emerald-400';
      if (st === 'hiatus') return 'text-amber-400';
      return 'text-sky-400';
    }
    const _mangaCache = { dirty: true, visible: null, withHidden: null, all: null, cwLen: -1, anisrcReady: false };
    function invalidateMangaCache() {
      _mangaCache.dirty = true;
      _mangaCache.visible = null;
      _mangaCache.withHidden = null;
      _mangaCache.all = null;
    }
    function getAllManga(opts = {}) {
      const includeHidden = Boolean(opts.includeHidden);
      const includeDeleted = Boolean(opts.includeDeleted);
      const anisrcNow = Boolean(typeof anisrcCache !== 'undefined' && anisrcCache && anisrcCache.subEps);
      if (_mangaCache.dirty || _mangaCache.cwLen !== customWorks.length || _mangaCache.anisrcReady !== anisrcNow) {
        const deletedSet = new Set(state.deletedWorkIds || []);
        const overrides = state.catalogOverrides || {};
        const ratingsMap = state.sayroRatings || {};
        const epsMap = state.animeEpisodes || {};
        const epCountsMap = state.animeEpisodeCounts || {};
        const hasAniSrcFn = typeof getAniSrcEpisodeCountForAnime === 'function';
        const combined = customWorks.map(w => Object.assign({}, w, { isCustom: true }))
          .concat(BASE_CATALOG.map(w => Object.assign({}, w, { isCustom: false })))
          .concat(BASE_ANIME_CATALOG.map(w => Object.assign({}, w, { isCustom: false })));

        const builtAll = combined.map(m => {
          const ov = overrides[m.id] || null;
          const isDel = deletedSet.has(m.id);
          const merged = ov ? Object.assign({}, m, ov, {
            title: Object.assign({}, m.title, ov.title || {}),
            author: Object.assign({}, m.author, ov.author || {}),
            synopsis: Object.assign({}, m.synopsis, ov.synopsis || {}),
            genres: Array.isArray(ov.genres) ? ov.genres : (m.genres || []),
            hidden: Boolean(ov.hidden),
            isDeleted: isDel
          }) : Object.assign({}, m, { hidden: false, isDeleted: isDel });
          const cached = merged.anilistId ? coverCache[merged.anilistId] : null;
          const r = ratingsMap[merged.id];
          const sayroAvg = r && r.count ? +(r.sum / r.count).toFixed(1) : 0;
          const globalPop = Math.max(Number(merged.globalPop || 0), Number((cached && cached.popularity) || 0));
          const resolvedMalId = Number(merged.malId || (cached && cached.malId) || 0) || undefined;
          merged.malId = resolvedMalId;
          merged.coverUrl = merged.coverUrl || (cached && cached.cover) || '';
          merged.bannerUrl = merged.bannerUrl || (cached && cached.banner) || '';
          merged.globalPop = globalPop;
          merged.realChaptersCount = merged.format === 'anime'
            ? Math.max(Array.isArray(epsMap[merged.id]) ? epsMap[merged.id].length : 0, Number(epCountsMap[merged.id] || 0), hasAniSrcFn ? getAniSrcEpisodeCountForAnime(merged) : 0)
            : (chapterCounts[merged.id] || 0);
          merged.sayroAvg = sayroAvg;
          merged.sayroCount = r ? r.count : 0;
          return merged;
        });

        _mangaCache.all = builtAll;
        _mangaCache.withHidden = builtAll.filter(m => !m.isDeleted);
        _mangaCache.visible = _mangaCache.withHidden.filter(m => !m.hidden);
        _mangaCache.cwLen = customWorks.length;
        _mangaCache.anisrcReady = anisrcNow;
        _mangaCache.dirty = false;
      }
      if (includeDeleted) return includeHidden ? _mangaCache.all : _mangaCache.all.filter(m => !m.hidden);
      return includeHidden ? _mangaCache.withHidden : _mangaCache.visible;
    }

    // -----------------------------------------------------------------------
    // 6. SMART PHONETIC & FUZZY SEARCH ENGINE
    // -----------------------------------------------------------------------
    function normalizeArabic(str) {
      return String(str || '')
        .toLowerCase()
        .replace(/[\u064B-\u065F\u0670]/g, '')
        .replace(/[أإآٱ]/g, 'ا')
        .replace(/ة/g, 'ه')
        .replace(/ى/g, 'ي')
        .replace(/[غجق]/g, 'ج')
        .replace(/[فپ]/g, 'ف')
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    }

    function arToLatinPhonetic(str) {
      const map = {
        'ا':'a','ب':'b','ت':'t','ث':'th','ج':'g','ح':'h','خ':'kh','د':'d','ذ':'th','ر':'r','ز':'z',
        'س':'s','ش':'sh','ص':'s','ض':'d','ط':'t','ظ':'z','ع':'a','غ':'g','ف':'f','ق':'k','ك':'k',
        'ل':'l','م':'m','ن':'n','ه':'h','و':'o','ي':'i','ى':'i','ة':'a','ئ':'i','ؤ':'o','ء':''
      };
      return String(str || '').split('').map(c => map[c] !== undefined ? map[c] : c).join('');
    }

    function phoneticFold(latinStr) {
      return String(latinStr || '')
        .toLowerCase()
        .replace(/ph/g, 'f')
        .replace(/ch|tch/g, 'sh')
        .replace(/ck|q|c(?=[aou]|$)/g, 'k')
        .replace(/c(?=[eiy])/g, 's')
        .replace(/j|gh|g/g, 'g')
        .replace(/p/g, 'b')
        .replace(/v/g, 'f')
        .replace(/z/g, 's')
        .replace(/([a-z])\1+/g, '$1')
        .replace(/[aeiouy]/g, '');
    }

    function extractWorkSeasonRank(work) {
      if (!work) return 50;
      const en = String(loc(work.title, 'en') || '').toLowerCase();
      const ar = String(loc(work.title, 'ar') || '');
      const lbl = String(loc(work.seasonLabel, 'en') || '') + ' ' + String(loc(work.seasonLabel, 'ar') || '');
      const hay = `${en} ${ar} ${lbl}`;

      if (!work.prevSeasonId && work.nextSeasonId) return 1;
      if (/\b(?:season\s*1|1st\s*season|s1)\b/i.test(hay) || /(?:الموسم|سيزون|سيسون|الجزء)\s*(?:1|الأول|الاول)\b/.test(hay)) return 1;

      if (/\b(?:movie|film|gekijouban)\b/i.test(hay) || /فيلم/.test(hay)) return 92;
      if (/\b(?:ova|ona|special|specials|recap|oad|picture drama|episode of)\b/i.test(hay) || /(?:أوفا|اوفا|خاصة|سبيسيال|سبيشل)/.test(hay)) return 95;
      if (/\b(?:final\s*season|the\s*final)\b/i.test(hay) || /(?:الموسم\s*الأخير|الموسم\s*الاخير|الجزء\s*الأخير)/.test(hay)) return 85;

      let m = hay.match(/(?:season|part|cour|الموسم|سيزون|سيسون|الجزء)\s*(\d{1,2})\b/i);
      if (m) return Math.max(1, Number(m[1]));
      m = en.match(/\b(\d{1,2})(?:nd|rd|th)\s+season\b/i);
      if (m) return Math.max(1, Number(m[1]));
      m = en.match(/\bs(\d{1,2})\b/i);
      if (m) return Math.max(1, Number(m[1]));

      if (/(?:الموسم|الجزء)\s*(?:الثاني)/.test(hay)) return 2;
      if (/(?:الموسم|الجزء)\s*(?:الثالث)/.test(hay)) return 3;
      if (/(?:الموسم|الجزء)\s*(?:الرابع)/.test(hay)) return 4;
      if (/(?:الموسم|الجزء)\s*(?:الخامس)/.test(hay)) return 5;
      if (/(?:الموسم|الجزء)\s*(?:السادس)/.test(hay)) return 6;

      const rom = en.replace(/[^\w\s]+$/g, '').match(/\s+(ii|iii|iv|v|vi|vii|viii)$/i);
      if (rom) {
        const rMap = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8 };
        if (rMap[rom[1].toLowerCase()]) return rMap[rom[1].toLowerCase()];
      }

      const trail = en.replace(/[^\w\s]+$/g, '').match(/\s+([2-9])$/);
      if (trail && !/\b(?:no|number|num|vol|volume)\s+[2-9]$/i.test(en)) return Number(trail[1]);

      if (work.prevSeasonId) return 2;
      return 1;
    }

    const RELATIONS_CACHE_KEY = 'sayro_v99_relations';
    let relationsCache = (() => { try { return JSON.parse(localStorage.getItem(RELATIONS_CACHE_KEY) || '{}'); } catch { return {}; } })();
    const _relationsInFlight = new Set();

    function extractWorkFranchiseKey(work) {
      if (!work) return '';
      let en = String(loc(work.title, 'en') || '').toLowerCase()
        .replace(/['’`´]/g, '')
        .replace(/\((?:anime|manga|manhwa|tv|ova|ona|movie|film|special|dub|sub|\d{4})\)/gi, ' ')
        .replace(/\b(?:the\s+final\s+season|final\s+season|the\s+final\s+chapters?|season\s*\d+|\d+(?:st|nd|rd|th)\s+season|part\s*\d+|cour\s*\d+|s\d+|the\s+movie|movie\s*\d*|film\s*\d*|gekijouban|ova\s*\d*|oad\s*\d*|ona\s*\d*|specials?|recap|episode\s+of\s+\w+)\b.*$/i, '')
        .replace(/\s+(?:ii|iii|iv|v|vi|vii|viii)\s*$/i, '')
        .trim();
      const sepMatch = en.match(/^([^:—–]+?)(?:\s*[:—–]|\s+-\s+)/);
      if (sepMatch && sepMatch[1].replace(/[^a-z0-9]/g, '').length >= 4) {
        en = sepMatch[1];
      }
      en = en
        .replace(/\b(?:the\s+final|final|zero|0)\s*$/i, (m, off, full) => (full.replace(/[^a-z0-9]/g, '').length > 8 ? '' : m))
        .replace(/\s+[2-9]\s*$/i, (m, off, full) => (full.replace(/[^a-z0-9]/g, '').length > 5 ? '' : m))
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (en.length >= 3) return en;
      let ar = normalizeArabic(loc(work.title, 'ar'))
        .replace(/(?:الموسم|سيزون|سيسون|الجزء|فيلم|فلم|اوفا|حلقه خاصه|انمي|مانجا).*$/i, '')
        .replace(/\s+[2-9]\s*$/, '')
        .trim();
      return ar || en;
    }

    function classifyFranchiseRole(work) {
      if (!work) return { kind: 'main', badgeAr: 'سلسلة', badgeEn: 'Series', tone: 'bg-white/[0.08] text-zinc-200 border-white/15' };
      const en = String(loc(work.title, 'en') || '').toLowerCase();
      const ar = String(loc(work.title, 'ar') || '');
      const lbl = String(loc(work.seasonLabel, 'en') || '') + ' ' + String(loc(work.seasonLabel, 'ar') || '');
      const hay = `${en} ${ar} ${lbl}`;
      const relMeta = work.anilistId ? relationsCache[work.anilistId] : null;
      const alFmt = String((relMeta && relMeta.format) || '').toUpperCase();

      if (alFmt === 'MOVIE' || /\b(?:movie|film|gekijouban)\b/i.test(hay) || /فيلم|فلم/.test(hay)) {
        return { kind: 'movie', badgeAr: '🎬 فيلم', badgeEn: '🎬 Movie', tone: 'bg-amber-500/20 text-amber-200 border-amber-400/35' };
      }
      if (alFmt === 'OVA' || /\b(?:ova|oad)\b/i.test(hay) || /أوفا|اوفا/.test(hay)) {
        return { kind: 'ova', badgeAr: '💿 أوفا (OVA)', badgeEn: '💿 OVA', tone: 'bg-violet-500/20 text-violet-200 border-violet-400/35' };
      }
      if (alFmt === 'SPECIAL' || /\b(?:specials?|recap|picture drama|episode of)\b/i.test(hay) || /خاصة|سبيشل|سبيسيال|ملخص/.test(hay)) {
        return { kind: 'special', badgeAr: '✨ حلقة خاصة', badgeEn: '✨ Special', tone: 'bg-sky-500/20 text-sky-200 border-sky-400/35' };
      }
      if (/\b(?:final\s*season|the\s*final)\b/i.test(hay) || /(?:الموسم\s*الأخير|الموسم\s*الاخير|الجزء\s*الأخير)/.test(hay)) {
        return { kind: 'main', badgeAr: 'الموسم الأخير', badgeEn: 'Final Season', tone: 'accent-soft-bg accent-text accent-border/40' };
      }
      const rank = extractWorkSeasonRank(work);
      if (rank >= 2 && rank <= 20) {
        return { kind: 'main', badgeAr: `الموسم ${rank}`, badgeEn: `Season ${rank}`, tone: 'bg-emerald-500/15 text-emerald-200 border-emerald-400/30' };
      }
      if (work.seasonLabel && (work.seasonLabel.ar || work.seasonLabel.en)) {
        return { kind: 'main', badgeAr: loc(work.seasonLabel, 'ar'), badgeEn: loc(work.seasonLabel, 'en'), tone: 'bg-white/[0.08] text-zinc-200 border-white/15' };
      }
      return { kind: 'main', badgeAr: 'الموسم 1', badgeEn: 'Season 1', tone: 'bg-white/[0.08] text-zinc-200 border-white/15' };
    }

    const _franchiseIndex = { dirty: true, byId: new Map(), groups: [], adaptById: new Map(), srcLen: -1, relCount: -1 };
    function invalidateFranchiseIndex() { _franchiseIndex.dirty = true; }

    function getFranchiseIndex() {
      const all = getAllManga();
      const relCount = Object.keys(relationsCache || {}).length;
      if (!_franchiseIndex.dirty && _franchiseIndex.srcLen === all.length && _franchiseIndex.relCount === relCount) {
        return _franchiseIndex;
      }
      const byId = new Map();
      const byAnilistId = new Map();
      all.forEach(w => {
        byId.set(w.id, w);
        if (w.anilistId) byAnilistId.set(Number(w.anilistId), w);
      });

      const parent = new Map();
      const find = (id) => {
        let cur = id;
        while (parent.get(cur) !== cur) {
          parent.set(cur, parent.get(parent.get(cur)));
          cur = parent.get(cur);
        }
        return cur;
      };
      const union = (a, b) => {
        if (!a || !b || a === b || !parent.has(a) || !parent.has(b)) return;
        const ra = find(a), rb = find(b);
        if (ra !== rb) parent.set(rb, ra);
      };
      all.forEach(w => parent.set(w.id, w.id));

      const sameMedium = (a, b) => (a.format === 'anime') === (b.format === 'anime');
      const SAME_FRANCHISE_REL_TYPES = new Set(['PREQUEL', 'SEQUEL', 'SIDE_STORY', 'PARENT', 'SUMMARY', 'ALTERNATIVE', 'SPIN_OFF', 'COMPILATION', 'CONTAINS']);

      // 1) Explicit manual prevSeasonId / nextSeasonId links
      all.forEach(w => {
        if (w.prevSeasonId && byId.has(w.prevSeasonId) && sameMedium(w, byId.get(w.prevSeasonId))) union(w.id, w.prevSeasonId);
        if (w.nextSeasonId && byId.has(w.nextSeasonId) && sameMedium(w, byId.get(w.nextSeasonId))) union(w.id, w.nextSeasonId);
      });

      // 2) Cached AniList official relations + Cross-medium adaptations
      const adaptById = new Map();
      const addAdapt = (idA, idB) => {
        if (!idA || !idB || idA === idB) return;
        if (!adaptById.has(idA)) adaptById.set(idA, new Set());
        adaptById.get(idA).add(idB);
      };
      all.forEach(w => {
        const meta = w.anilistId ? relationsCache[w.anilistId] : null;
        if (!meta || !Array.isArray(meta.edges)) return;
        meta.edges.forEach(edge => {
          const other = byAnilistId.get(Number(edge.id));
          if (!other || other.id === w.id) return;
          if (sameMedium(w, other) && SAME_FRANCHISE_REL_TYPES.has(edge.relationType)) {
            union(w.id, other.id);
          } else if (!sameMedium(w, other) && (edge.relationType === 'ADAPTATION' || edge.relationType === 'SOURCE')) {
            addAdapt(w.id, other.id);
            addAdapt(other.id, w.id);
          }
        });
      });

      // 3) Smart Franchise Key grouping (instant offline & online for all works!)
      const keyBuckets = new Map();
      all.forEach(w => {
        const fk = extractWorkFranchiseKey(w);
        if (!fk || fk.length < 4) return;
        const med = w.format === 'anime' ? 'anime' : 'print';
        const bk = `${med}::${fk}`;
        if (!keyBuckets.has(bk)) keyBuckets.set(bk, []);
        keyBuckets.get(bk).push(w);
      });
      keyBuckets.forEach(bucket => {
        if (bucket.length < 2) return;
        const head = bucket[0];
        for (let i = 1; i < bucket.length; i++) union(head.id, bucket[i].id);
      });

      // Detect cross-medium adaptations via identical franchise key (Anime <-> Manga/Manhwa)
      const printByKey = new Map();
      const animeByKey = new Map();
      all.forEach(w => {
        const fk = extractWorkFranchiseKey(w);
        if (!fk || fk.length < 4) return;
        const map = w.format === 'anime' ? animeByKey : printByKey;
        if (!map.has(fk)) map.set(fk, []);
        map.get(fk).push(w);
      });
      animeByKey.forEach((aList, fk) => {
        const pList = printByKey.get(fk);
        if (!pList || !pList.length) return;
        const mainPrint = pList[0];
        const firstAnime = aList.slice().sort((x, y) => (Number(x.year || 9999) - Number(y.year || 9999)) || (extractWorkSeasonRank(x) - extractWorkSeasonRank(y)))[0];
        aList.forEach(aw => addAdapt(aw.id, mainPrint.id));
        pList.forEach(pw => addAdapt(pw.id, firstAnime.id));
      });

      const compMap = new Map();
      all.forEach(w => {
        const root = find(w.id);
        if (!compMap.has(root)) compMap.set(root, []);
        compMap.get(root).push(w);
      });

      const workToChain = new Map();
      const groups = [];
      compMap.forEach(members => {
        if (members.length === 1) {
          workToChain.set(members[0].id, members);
          return;
        }
        const memberSet = new Set(members.map(m => m.id));
        const directNext = new Map();
        const directPrev = new Map();
        members.forEach(w => {
          if (w.nextSeasonId && memberSet.has(w.nextSeasonId)) {
            directNext.set(w.id, w.nextSeasonId);
            directPrev.set(w.nextSeasonId, w.id);
          }
          if (w.prevSeasonId && memberSet.has(w.prevSeasonId)) {
            directPrev.set(w.id, w.prevSeasonId);
            directNext.set(w.prevSeasonId, w.id);
          }
          const meta = w.anilistId ? relationsCache[w.anilistId] : null;
          if (meta && Array.isArray(meta.edges)) {
            meta.edges.forEach(e => {
              const other = byAnilistId.get(Number(e.id));
              if (!other || !memberSet.has(other.id) || other.id === w.id) return;
              if (e.relationType === 'SEQUEL' && !directNext.has(w.id)) {
                directNext.set(w.id, other.id);
                directPrev.set(other.id, w.id);
              } else if (e.relationType === 'PREQUEL' && !directPrev.has(w.id)) {
                directPrev.set(w.id, other.id);
                directNext.set(other.id, w.id);
              }
            });
          }
        });

        const getDateNum = (w) => {
          const meta = w.anilistId ? relationsCache[w.anilistId] : null;
          if (meta && Number(meta.startDateNum) > 19000000) return Number(meta.startDateNum);
          const y = Number(w.year || 0);
          return y > 1900 ? y * 10000 : 99999999;
        };
        const getKindPriority = (w) => {
          const role = classifyFranchiseRole(w);
          if (role.kind === 'main') return 0;
          if (role.kind === 'ova') return 1;
          if (role.kind === 'special') return 2;
          return 3;
        };

        const sorted = members.slice().sort((a, b) => {
          if (directNext.get(a.id) === b.id || directPrev.get(b.id) === a.id) return -1;
          if (directNext.get(b.id) === a.id || directPrev.get(a.id) === b.id) return 1;
          const da = getDateNum(a), db = getDateNum(b);
          const ya = Math.floor(da / 10000), yb = Math.floor(db / 10000);
          if (da !== db && (ya !== yb || (da % 10000 !== 0 && db % 10000 !== 0))) return da - db;
          const ka = getKindPriority(a), kb = getKindPriority(b);
          if (ka !== kb) return ka - kb;
          const ra = extractWorkSeasonRank(a), rb = extractWorkSeasonRank(b);
          if (ra !== rb) return ra - rb;
          return loc(a.title, 'en').localeCompare(loc(b.title, 'en'));
        });

        groups.push(sorted);
        sorted.forEach(w => workToChain.set(w.id, sorted));
      });

      _franchiseIndex.byId = workToChain;
      _franchiseIndex.groups = groups;
      _franchiseIndex.adaptById = adaptById;
      _franchiseIndex.srcLen = all.length;
      _franchiseIndex.relCount = relCount;
      _franchiseIndex.dirty = false;
      return _franchiseIndex;
    }

    function getFranchiseWatchOrder(work) {
      if (!work || !work.id) return [];
      const idx = getFranchiseIndex();
      return idx.byId.get(work.id) || [work];
    }

    function isSameFranchise(workA, workB) {
      if (!workA || !workB) return false;
      if (workA.id === workB.id) return true;
      const chainA = getFranchiseWatchOrder(workA);
      if (chainA.some(x => x.id === workB.id)) return true;
      const ka = extractWorkFranchiseKey(workA);
      const kb = extractWorkFranchiseKey(workB);
      return Boolean(ka && kb && ka.length >= 4 && ka === kb);
    }

    function getRelatedAdaptations(work) {
      if (!work || !work.id) return [];
      const idx = getFranchiseIndex();
      const idSet = idx.adaptById.get(work.id);
      if (!idSet || !idSet.size) return [];
      const all = getAllManga();
      return Array.from(idSet).map(id => all.find(x => x.id === id)).filter(Boolean);
    }

    async function hydrateAniListRelations(work) {
      if (!work || !work.anilistId) return false;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return false;
      const alId = Number(work.anilistId);
      if (!alId || relationsCache[alId] || _relationsInFlight.has(alId)) return false;
      _relationsInFlight.add(alId);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      try {
        const query = `query ($id: Int) { Media(id: $id) { id format startDate { year month day } relations { edges { relationType node { id type format startDate { year month day } } } } } }`;
        const res = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({ query, variables: { id: alId } }),
          signal: controller.signal
        });
        if (!res.ok) return false;
        const json = await res.json();
        const media = json?.data?.Media;
        if (!media) return false;
        const toDateNum = (sd) => {
          if (!sd || !sd.year) return 0;
          return Number(sd.year) * 10000 + Number(sd.month || 0) * 100 + Number(sd.day || 0);
        };
        const edges = (media.relations?.edges || [])
          .filter(e => e && e.node && e.node.id)
          .map(e => ({
            id: Number(e.node.id),
            relationType: String(e.relationType || ''),
            type: String(e.node.type || ''),
            format: String(e.node.format || ''),
            startDateNum: toDateNum(e.node.startDate)
          }));
        relationsCache[alId] = {
          format: String(media.format || ''),
          startDateNum: toDateNum(media.startDate),
          edges,
          ts: Date.now()
        };
        edges.forEach(e => {
          if (!relationsCache[e.id] && (e.startDateNum || e.format)) {
            relationsCache[e.id] = { format: e.format, startDateNum: e.startDateNum, edges: [], partial: true, ts: Date.now() };
          }
        });
        invalidateFranchiseIndex();
        try { localStorage.setItem(RELATIONS_CACHE_KEY, JSON.stringify(relationsCache)); } catch {}
        return true;
      } catch {
        return false;
      } finally {
        clearTimeout(timer);
        _relationsInFlight.delete(alId);
      }
    }

    function hasArabicChars(str) {
      return /[\u0600-\u06FF]/.test(String(str || ''));
    }

    function phoneticSkeletonPro(word, crossScript = true) {
      let s = arToLatinPhonetic(word).toLowerCase();
      s = s.replace(/^ps/, 's')
        .replace(/^kn/, 'n')
        .replace(/^wr/, 'r')
        .replace(/ph/g, 'f')
        .replace(/t?ch|tsh/g, 'sh')
        .replace(/kh/g, 'k')
        .replace(/th/g, 't')
        .replace(/gh(?=$|t)/g, '')
        .replace(/ie?c$/g, 'is')
        .replace(/c(?=[eiy])/g, 's')
        .replace(/ck|q|c/g, 'k');
      if (crossScript) {
        s = s.replace(/[jg]/g, 'k')
          .replace(/p/g, 'b')
          .replace(/v/g, 'f');
      }
      s = s.replace(/z/g, 's')
        .replace(/([a-z])\1+/g, '$1')
        .replace(/[aeiouyw]/g, '')
        .replace(/([a-z])\1+/g, '$1');
      return s;
    }

    function wordMatchesQueryToken(tok, titleWord, isArToLatin) {
      if (!tok || !titleWord) return 0;
      if (titleWord === tok) return 100;
      if (tok.length >= 2 && titleWord.startsWith(tok)) return 86;

      if (!isArToLatin) {
        if (tok.length >= 4 && titleWord.length >= 4) {
          const qSk = phoneticSkeletonPro(tok, false);
          const wSk = phoneticSkeletonPro(titleWord, false);
          if (qSk.length >= 3 && (wSk === qSk || (qSk.length >= 4 && wSk.startsWith(qSk))) && Math.abs(tok.length - titleWord.length) <= 3) {
            return 74;
          }
        }
        return 0;
      }

      // Cross-script: Arabic query word -> Latin/English/Japanese title word
      const tLat = arToLatinPhonetic(tok);
      const wLat = arToLatinPhonetic(titleWord);
      if (tLat === wLat) return 92;
      if (tLat.length >= 3 && wLat.startsWith(tLat)) return 80;
      if (tLat.length === 2 && wLat.length <= 4) {
        const qSk = phoneticSkeletonPro(tok, true);
        const wSk = phoneticSkeletonPro(titleWord, true);
        const isV = (ch) => 'aeiouyow'.includes(ch);
        if (wLat.startsWith(tLat) || (qSk && qSk === wSk && ((isV(tLat[0]) && isV(wLat[0])) || wLat.length <= 3))) {
          return 72;
        }
      }
      const qSk = phoneticSkeletonPro(tok, true);
      const wSk = phoneticSkeletonPro(titleWord, true);
      if (qSk.length >= 2 && qSk === wSk && Math.abs(tLat.length - wLat.length) <= 3) return 78;
      if (qSk.length >= 4 && wSk.startsWith(qSk)) return 70;
      return 0;
    }

    function scoreTitlePhraseMatch(phrase, q, qTokens, qIsAr) {
      if (!phrase) return 0;
      if (phrase === q) return 1000;
      if (phrase.startsWith(q)) return 910;
      if ((' ' + phrase).includes(' ' + q)) return 830;

      const pWords = phrase.split(' ').filter(Boolean);
      if (!pWords.length) return 0;
      const pIsAr = hasArabicChars(phrase);
      const isArToLatin = qIsAr && !pIsAr;

      // Joined-string match (handles "ونبيس" -> "one piece" & "sololeveling" -> "solo leveling")
      if (isArToLatin) {
        const qJoinedLat = arToLatinPhonetic(q).replace(/\s+/g, '');
        const pJoinedLat = arToLatinPhonetic(phrase).replace(/\s+/g, '');
        if (qJoinedLat.length >= 4 && (pJoinedLat === qJoinedLat || pJoinedLat.startsWith(qJoinedLat))) return 850;
        const qJoinedSk = phoneticSkeletonPro(qJoinedLat, true);
        const pJoinedSk = phoneticSkeletonPro(pJoinedLat, true);
        if (qJoinedSk.length >= 3 && pJoinedSk === qJoinedSk) return 820;
        if (qJoinedSk.length >= 5 && pJoinedSk.startsWith(qJoinedSk)) return 770;
      } else if (!qIsAr && !pIsAr) {
        const qCompact = q.replace(/\s+/g, '');
        const pCompact = phrase.replace(/\s+/g, '');
        if (qCompact.length >= 5 && (pCompact === qCompact || pCompact.startsWith(qCompact))) return 840;
      }

      // Token-by-token match strictly inside THIS SAME title phrase
      const used = new Set();
      let total = 0;
      const matchedIdx = [];
      for (let ti = 0; ti < qTokens.length; ti++) {
        const tok = qTokens[ti];
        let bestS = 0;
        let bestI = -1;
        for (let pi = 0; pi < pWords.length; pi++) {
          if (used.has(pi)) continue;
          const sc = wordMatchesQueryToken(tok, pWords[pi], isArToLatin);
          if (sc > bestS) { bestS = sc; bestI = pi; }
        }
        if (bestS === 0) return 0;
        used.add(bestI);
        matchedIdx.push(bestI);
        total += bestS;
      }

      const avg = total / qTokens.length;
      let inOrder = true;
      for (let i = 0; i < matchedIdx.length - 1; i++) {
        if (matchedIdx[i] >= matchedIdx[i + 1]) { inOrder = false; break; }
      }
      const span = matchedIdx.length ? (Math.max(...matchedIdx) - Math.min(...matchedIdx) + 1) : 0;
      if (qTokens.length >= 2 && avg < 85 && span > qTokens.length + 2) return 0;
      return Math.round(520 + avg * 2.5 + (inOrder ? 65 : 0));
    }

    function scoreWorkSearchMatch(manga, rawQuery) {
      const q = normalizeArabic(rawQuery);
      if (!q) return 1;
      const qTokens = q.split(' ').filter(Boolean);
      if (!qTokens.length) return 1;
      const qIsAr = hasArabicChars(rawQuery);

      const primaryPhrases = [
        loc(manga.title, 'ar'),
        loc(manga.title, 'en'),
        ...(Array.isArray(manga.aliases) ? manga.aliases : [])
      ];
      let best = 0;
      for (let i = 0; i < primaryPhrases.length; i++) {
        const pn = normalizeArabic(primaryPhrases[i]);
        if (!pn) continue;
        const sc = scoreTitlePhraseMatch(pn, q, qTokens, qIsAr);
        if (sc > best) best = sc;
        if (best >= 1000) break;
      }
      if (best > 0) return best;

      // Secondary metadata (Author / Studio / Genres): ONLY clean word-boundary phrase match (min 3 chars)
      if (q.length >= 3) {
        const secondary = [
          loc(manga.author, 'ar'),
          loc(manga.author, 'en'),
          ...(manga.genres || []).map(g => genreLabel(g, 'ar')),
          ...(manga.genres || []).map(g => genreLabel(g, 'en'))
        ];
        for (let i = 0; i < secondary.length; i++) {
          const sn = normalizeArabic(secondary[i]);
          if (!sn) continue;
          if (sn === q || sn.startsWith(q) || (' ' + sn).includes(' ' + q)) return 360;
        }
      }
      return 0;
    }

    function smartMatches(manga, rawQuery) {
      return scoreWorkSearchMatch(manga, rawQuery) > 0;
    }

    function sortSearchMatchesSmart(list, rawQuery) {
      const arr = (list || []).slice();
      const q = normalizeArabic(rawQuery);
      if (!q || arr.length <= 1) return arr;

      const explicitNumM = q.match(/(?:الموسم|سيزون|سيسون|الجزء|season|part|s)\s*(\d{1,2})\b|\b([2-9])\b/i);
      const queryTargetSeason = explicitNumM ? Number(explicitNumM[1] || explicitNumM[2]) : 0;
      const queryWantsFinal = /(?:الاخير|الاخيره|final)/i.test(q);
      const queryWantsMovie = /(?:فيلم|فلم|movie|film)/i.test(q);

      const franchiseBest = new Map();
      const meta = arr.map(m => {
        const matchScore = scoreWorkSearchMatch(m, rawQuery);
        const fKey = extractWorkFranchiseKey(m) || m.id;
        const sRank = extractWorkSeasonRank(m);
        const popVal = Number(m.globalPop || 0) > 0 ? Math.log10(m.globalPop) * 18 : Number(m.pop || 70);

        let explicitBoost = 0;
        if (queryTargetSeason && sRank === queryTargetSeason) explicitBoost = 300;
        else if (queryWantsFinal && sRank === 85) explicitBoost = 300;
        else if (queryWantsMovie && sRank === 92) explicitBoost = 300;

        const totalRank = matchScore + popVal * 0.35 + (sRank === 1 ? 10 : 0);
        const prevBest = franchiseBest.get(fKey) || -1;
        if (totalRank > prevBest) franchiseBest.set(fKey, totalRank);

        return { m, fKey, sRank, matchScore, explicitBoost, popVal, year: Number(m.year || 9999) };
      });

      meta.sort((a, b) => {
        if (b.explicitBoost !== a.explicitBoost) return b.explicitBoost - a.explicitBoost;
        if (a.fKey && a.fKey === b.fKey) {
          if (a.m.format !== b.m.format) return b.matchScore - a.matchScore;
          if (a.sRank !== b.sRank) return a.sRank - b.sRank;
          if (a.year !== b.year) return a.year - b.year;
          return b.popVal - a.popVal;
        }
        const fa = franchiseBest.get(a.fKey) || 0;
        const fb = franchiseBest.get(b.fKey) || 0;
        if (Math.abs(fb - fa) > 1) return fb - fa;
        if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
        if (a.sRank !== b.sRank) return a.sRank - b.sRank;
        return b.popVal - a.popVal;
      });
      return meta.map(x => x.m);
    }

    // -----------------------------------------------------------------------
    // 7. SIMILARITY ENGINE & EDITORIAL COVERS
    // -----------------------------------------------------------------------
    function getSimilarWorks(target, limit = 10) {
      if (!target) return [];
      const setA = new Set(target.genres || []);
      const isAnime = target.format === 'anime';
      const scored = getAllManga()
        .filter(m => m.id !== target.id && (isAnime ? m.format === 'anime' : m.format !== 'anime') && !isSameFranchise(target, m))
        .map(m => {
          const setB = new Set(m.genres || []);
          let inter = 0;
          setB.forEach(g => { if (setA.has(g)) inter++; });
          const union = new Set([...setA, ...setB]).size || 1;
          const bonus = m.format === target.format ? 0.14 : 0;
          const firstSeasonBonus = extractWorkSeasonRank(m) === 1 ? 0.08 : 0;
          return { m, score: inter / union + bonus + firstSeasonBonus };
        })
        .sort((a, b) => b.score - a.score || (b.m.globalPop || b.m.pop || 0) - (a.m.globalPop || a.m.pop || 0));

      const seenFranchise = new Set();
      const uniqueList = [];
      for (const item of scored) {
        const chain = getFranchiseWatchOrder(item.m);
        const rep = chain[0] || item.m;
        const fk = (chain.length > 1 ? `chain:${rep.id}` : '') || extractWorkFranchiseKey(item.m) || item.m.id;
        if (seenFranchise.has(fk)) continue;
        seenFranchise.add(fk);
        uniqueList.push(rep);
        if (uniqueList.length >= limit) break;
      }
      return uniqueList;
    }

    function renderCoverMedia(manga) {
      const safeUrl = sanitizeURL(manga.coverUrl);
      const titleText = escapeHTML(loc(manga.title));
      const enText = escapeHTML(loc(manga.title, 'en'));
      const fallbackHTML =
        `<div class="fallback-cover absolute inset-0 w-full h-full bg-[#151722] p-3.5 flex flex-col justify-between border-t-2 border-white/10" style="background-image:linear-gradient(155deg,#1d2130 0%,#0e1017 100%)">
          <div class="flex items-center justify-between text-[10px] font-latin tracking-[0.18em] text-zinc-500"><span>SAYRØ</span><span>${escapeHTML(manga.year || '')}</span></div>
          <div class="space-y-1"><div class="w-6 h-0.5 accent-bg rounded-full"></div><p class="text-xs sm:text-sm font-extrabold text-white leading-snug line-clamp-3">${titleText}</p><p class="text-[10px] text-zinc-400 font-latin truncate">${enText}</p></div>
          <p class="text-[10px] text-zinc-500 truncate pt-1.5 border-t border-white/[0.06]">${escapeHTML(loc(manga.author))}</p>
        </div>`;
      if (safeUrl) {
        return `<div class="relative w-full h-full">${fallbackHTML}<img data-cover-id="${escapeHTML(manga.id)}" src="${escapeHTML(safeUrl)}" alt="${titleText}" loading="lazy" decoding="async" referrerpolicy="no-referrer" class="relative z-[1] w-full h-full object-cover transition-opacity duration-300" onload="this.style.opacity='1';if(this.previousElementSibling)this.previousElementSibling.style.opacity='0';" onerror="this.style.display='none';if(this.previousElementSibling)this.previousElementSibling.style.opacity='1';" /></div>`;
      }
      return `<div class="relative w-full h-full">${fallbackHTML}<img data-cover-id="${escapeHTML(manga.id)}" src="" alt="${titleText}" loading="lazy" decoding="async" referrerpolicy="no-referrer" style="display:none" class="relative z-[1] w-full h-full object-cover transition-opacity duration-300" onload="this.style.display='block';this.style.opacity='1';if(this.previousElementSibling)this.previousElementSibling.style.opacity='0';" /></div>`;
    }

    async function hydrateCoversBatch(catalogList, mediaType) {
      const missingIds = Array.from(new Set(
        (catalogList || [])
          .map(m => Number(m && m.anilistId))
          .filter(id => id > 0 && !(coverCache[id] && coverCache[id].cover && coverCache[id].popularity && (mediaType !== 'ANIME' || coverCache[id].malId)))
      ));
      if (!missingIds.length) return;
      const chunks = [];
      for (let i = 0; i < missingIds.length; i += 45) chunks.push(missingIds.slice(i, i + 45));
      let updated = false;
      for (let ci = 0; ci < chunks.length; ci++) {
        const chunk = chunks[ci];
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 9000);
        try {
          const query = `query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids, type: ${mediaType}) { id idMal popularity coverImage { extraLarge large } bannerImage } } }`;
          const res = await fetch('https://graphql.anilist.co', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({ query, variables: { ids: chunk } }),
            signal: controller.signal
          });
          if (!res.ok) continue;
          const json = await res.json();
          const items = json?.data?.Page?.media || [];
          items.forEach(item => {
            const cover = sanitizeURL(item.coverImage?.extraLarge || item.coverImage?.large || '');
            const banner = sanitizeURL(item.bannerImage || '');
            const popularity = Number(item.popularity || 0);
            const malId = Number(item.idMal || 0) || 0;
            if (cover || popularity || malId) {
              const prev = coverCache[item.id] || {};
              coverCache[item.id] = {
                cover: cover || prev.cover || '',
                banner: banner || prev.banner || '',
                popularity: popularity || prev.popularity || 0,
                malId: malId || prev.malId || 0
              };
              updated = true;
              const matchedWorks = catalogList.filter(w => Number(w.anilistId) === Number(item.id));
              matchedWorks.forEach(matchedWork => {
                if (cover) {
                  document.querySelectorAll(`img[data-cover-id="${matchedWork.id}"]`).forEach(img => {
                    if (img.src !== cover) img.src = cover;
                  });
                }
                const bg = banner || cover;
                if (bg) {
                  document.querySelectorAll(`img[data-banner-id="${matchedWork.id}"]`).forEach(img => {
                    if (img.src !== bg) { img.src = bg; img.style.display = 'block'; }
                  });
                }
                if (popularity > 0) {
                  const fmtPop = formatCompactCount(popularity);
                  document.querySelectorAll(`[data-pop-id="${matchedWork.id}"]`).forEach(el => {
                    el.textContent = '👥 ' + fmtPop;
                    el.classList.remove('hidden');
                  });
                }
              });
            }
          });
        } catch {} finally { clearTimeout(timer); }
        if (ci < chunks.length - 1) await new Promise(r => setTimeout(r, 420));
      }
      if (updated) {
        try { localStorage.setItem(COVER_CACHE_KEY, JSON.stringify(coverCache)); } catch {}
      }
    }

    async function hydrateOfficialCovers() {
      const allMangaList = BASE_CATALOG.concat((customWorks || []).filter(w => w && w.format !== 'anime'));
      const allAnimeList = BASE_ANIME_CATALOG.concat((customWorks || []).filter(w => w && w.format === 'anime'));
      await Promise.all([
        hydrateCoversBatch(allMangaList, 'MANGA'),
        hydrateCoversBatch(allAnimeList, 'ANIME')
      ]);
    }

    // -----------------------------------------------------------------------
    // 8. FIREBASE v11 OPTIONAL CLOUD SYNC (Strict Rules + Local Fallback)
    // -----------------------------------------------------------------------
    const OWNER_EMAIL = 'rhmdan927@gmail.com';
    const SAYRO_FIREBASE_CONFIG = {
      apiKey: "AIzaSyBjNG7X1GXWNoN76Bd2gBGBTj8kS93L_uU",
      authDomain: "sayro-3b2ec.firebaseapp.com",
      projectId: "sayro-3b2ec",
      storageBucket: "sayro-3b2ec.firebasestorage.app",
      messagingSenderId: "73714254117",
      appId: "1:73714254117:web:c7813a0d2549c641275acc"
    };

    let cloudUnsubscribe = null;
    let cloudCatalogLoaded = false;
    let isApplyingCloudSnapshot = false;
    let ownerCloudSyncTimer = null;

    function isCloudOwner() {
      const em = (fb.user && fb.user.email ? fb.user.email : '').toLowerCase();
      return Boolean(em && em === OWNER_EMAIL.toLowerCase() && fb.user && fb.user.emailVerified === true);
    }

    let authStateResolved = false;
    let oauthRedirectPendingResolve = false;
    let welcomeAuthContext = null;
    let welcomeModalEmailExpanded = false;
    let profileGuestEmailExpanded = false;

    function isAuthenticatedMember() {
      if (fb.ready && fb.user && !fb.user.isAnonymous) return true;
      return isOfflineCachedSession();
    }

    function isVerifiedMember() {
      if (fb.ready && fb.user && !fb.user.isAnonymous) {
        if (fb.user.emailVerified === true) return true;
        const providers = Array.isArray(fb.user.providerData) ? fb.user.providerData : [];
        return providers.some(p => p && (p.providerId === 'google.com' || p.providerId === 'apple.com'));
      }
      return isOfflineCachedSession();
    }

    function requireVerifiedAccount(reasonAr, reasonEn) {
      if (isVerifiedMember()) return true;
      openWelcomeAuthModal({
        isOnboarding: false,
        reasonAr: reasonAr || 'سجّل الدخول بحساب موثّق للاستفادة من هذه الميزة ومزامنة بياناتك.',
        reasonEn: reasonEn || 'Sign in with a verified account to use this feature and sync your data.'
      });
      return false;
    }

    function openWelcomeAuthModal(opts = {}) {
      welcomeAuthContext = opts && typeof opts === 'object' ? opts : {};
      welcomeModalEmailExpanded = false;
      const modal = document.getElementById('welcome-auth-modal');
      if (!modal) return;
      modal.classList.remove('hidden');
      lockBodyScroll();
      renderWelcomeAuthModal();
    }

    function closeWelcomeAuthModal(markDismissed = false) {
      if (markDismissed) {
        try { sessionStorage.setItem('sayro_welcome_auth_seen', '1'); } catch {}
      }
      const modal = document.getElementById('welcome-auth-modal');
      if (modal && !modal.classList.contains('hidden')) {
        modal.classList.add('hidden');
        unlockBodyScrollIfNoneOpen();
        scheduleTourForScreen(currentView || 'home', 480);
      }
    }

    function toggleModalEmailForm() {
      welcomeModalEmailExpanded = !welcomeModalEmailExpanded;
      renderWelcomeAuthModal();
      if (welcomeModalEmailExpanded) {
        setTimeout(() => document.getElementById('wm-auth-email-input')?.focus(), 60);
      }
    }

    function toggleProfileEmailForm() {
      profileGuestEmailExpanded = !profileGuestEmailExpanded;
      if (currentView === 'profile') renderProfileView();
      if (profileGuestEmailExpanded) {
        setTimeout(() => document.getElementById('prof-auth-email-input')?.focus(), 60);
      }
    }

    function isEmbeddedWebView() {
      try {
        const ua = navigator.userAgent || '';
        return /(?:FBAN|FBAV|Instagram|Snapchat|TikTok|BytedanceWebview|Musical_ly|WhatsApp|Twitter|Line\/|MicroMessenger|wv\))/i.test(ua);
      } catch { return false; }
    }

    function renderOAuthButtonsHTML() {
      const isAr = state.lang === 'ar';
      const inWebView = isEmbeddedWebView();
      return `
        <div class="space-y-2.5">
          <button type="button" onclick="signInWithProvider('google')" class="sayro-google-auth-btn w-full py-3 px-4 rounded-2xl bg-white hover:bg-zinc-100 text-zinc-900 text-sm font-extrabold flex items-center justify-center gap-2.5 active:scale-[0.98] shadow-lg transition disabled:opacity-65">
            <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.9-2.1-6.8-5H1.2v3.1C3.2 21.3 7.3 24 12 24z"/><path fill="#FBBC05" d="M5.2 14.2c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V6.7H1.2C.4 8.3 0 10.1 0 12s.4 3.7 1.2 5.3l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.7l4 3.1c.9-2.9 3.6-5 6.8-5z"/></svg>
            <span class="sayro-google-auth-lbl">${isAr ? 'المتابعة عبر Google' : 'Continue with Google'}</span>
          </button>
          ${inWebView ? `
            <div class="p-2.5 rounded-xl bg-amber-500/12 border border-amber-400/35 text-[11px] text-amber-100 leading-relaxed space-y-1.5">
              <p>⚠️ ${isAr ? 'أنت تفتح سايرو من داخل متصفح تطبيق (مثل واتساب أو سناب أو إنستغرام) — جوجل تمنع تسجيل الدخول داخل هذه المتصفحات. افتح الرابط في Safari أو Chrome مباشرة.' : 'You are inside an in-app browser — Google blocks sign-in here. Open SAYRØ directly in Safari or Chrome.'}</p>
              <button type="button" onclick="copySayroAppUrl()" class="px-3 py-1 rounded-lg bg-amber-500 text-zinc-950 text-[11px] font-black active:scale-95">📋 ${isAr ? 'نسخ رابط سايرو لفتحه في المتصفح' : 'Copy SAYRØ Link'}</button>
            </div>` : ''}
        </div>`;
    }

    function renderEmailAuthFormHTML(prefix) {
      const isAr = state.lang === 'ar';
      return `
        <form onsubmit="handleAuthSubmit(event, 'signin', '${prefix}')" class="space-y-2.5 pt-2 animate-modal-in">
          <input id="${prefix}-name-input" type="text" placeholder="${escapeHTML(t('displayNamePh'))} (${isAr ? 'للتسجيل الجديد' : 'for new account'})" class="w-full bg-[#0a0b0f] border border-white/12 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-white/30" />
          <input id="${prefix}-email-input" type="email" required autocomplete="email" placeholder="${escapeHTML(t('emailPh'))}" class="w-full bg-[#0a0b0f] border border-white/12 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 font-latin focus:outline-none focus:border-white/30" />
          <input id="${prefix}-pass-input" type="password" required minlength="6" autocomplete="current-password" placeholder="${escapeHTML(t('passPh'))}" class="w-full bg-[#0a0b0f] border border-white/12 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 font-latin focus:outline-none focus:border-white/30" />
          <div class="flex justify-end">
            <button type="button" onclick="handleForgotPassword(false, '${prefix}')" class="text-[11px] font-bold accent-text hover:underline">${isAr ? 'نسيت كلمة المرور؟' : 'Forgot password?'}</button>
          </div>
          <div class="grid grid-cols-2 gap-2 pt-0.5">
            <button type="submit" class="py-2.5 rounded-xl accent-bg text-white text-xs sm:text-sm font-extrabold active:scale-95">${t('loginBtn')}</button>
            <button type="button" onclick="handleAuthSubmit(event, 'signup', '${prefix}')" class="py-2.5 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/15 text-white text-xs sm:text-sm font-extrabold active:scale-95">${t('createAccount')}</button>
          </div>
        </form>`;
    }

    function renderWelcomeAuthModal() {
      const body = document.getElementById('welcome-auth-modal-body');
      if (!body) return;
      const isAr = state.lang === 'ar';
      const ctx = welcomeAuthContext || {};
      const isSignedInUnverified = isAuthenticatedMember() && !isVerifiedMember();

      if (isSignedInUnverified) {
        const u = getActiveUser();
        body.innerHTML = `
          <div class="flex items-center justify-between gap-2">
            <span class="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[11px] font-extrabold">✉️ ${isAr ? 'تأكيد البريد مطلوب' : 'Email Verification Required'}</span>
            <button type="button" onclick="closeWelcomeAuthModal(true)" aria-label="${isAr ? 'إغلاق' : 'Close'}" class="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/15 text-zinc-300 hover:text-white flex items-center justify-center text-xs">✕</button>
          </div>
          <div class="text-center space-y-2 py-1">
            <div class="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-2xl">✉️</div>
            <h3 class="text-base sm:text-lg font-extrabold text-white">${isAr ? 'أكّد بريدك الإلكتروني لتفعيل حسابك' : 'Verify Your Email to Unlock SAYRØ'}</h3>
            ${(ctx.reasonAr || ctx.reasonEn) ? `<p class="text-xs text-amber-200/90 font-semibold leading-relaxed">${escapeHTML(isAr ? ctx.reasonAr : ctx.reasonEn)}</p>` : ''}
            ${u && u.email ? `<p class="text-xs text-zinc-400 font-latin">${escapeHTML(u.email)}</p>` : ''}
          </div>
          <div class="p-3.5 rounded-2xl bg-amber-500/[0.08] border border-amber-500/25 text-[11px] text-amber-100/85 leading-relaxed">
            ${isAr
              ? 'افتح رسالة التأكيد المرسلة لبريدك واضغط الرابط (إذا وجدتها في Spam اضغط «ليست رسالة غير مرغوب فيها» أولاً)، ثم ارجع هنا واضغط «تحقّق الآن».'
              : 'Open the verification email we sent and tap the link (if in Spam, mark "Not Spam" first), then tap Check Now below.'}
          </div>
          <div class="grid grid-cols-2 gap-2.5">
            <button type="button" onclick="sendAccountVerificationEmail()" class="py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs sm:text-sm font-extrabold active:scale-95">✉️ ${isAr ? 'إرسال الرابط' : 'Send Link'}</button>
            <button type="button" onclick="refreshEmailVerificationStatus()" class="py-2.5 px-3 rounded-xl accent-bg text-white text-xs sm:text-sm font-extrabold active:scale-95">🔄 ${isAr ? 'تحقّق الآن' : 'Check Now'}</button>
          </div>
          <div class="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.08] text-xs">
            <button type="button" onclick="closeWelcomeAuthModal(true)" class="text-zinc-400 hover:text-white font-bold">${isAr ? 'متابعة التصفح فقط' : 'Browse only'}</button>
            <button type="button" onclick="closeWelcomeAuthModal(true);handleSignOut()" class="text-rose-400 hover:text-rose-300 font-bold">${t('signOut')}</button>
          </div>`;
        return;
      }

      const headline = ctx.isOnboarding
        ? (isAr ? 'مرحباً بك في سايرو' : 'Welcome to SAYRØ')
        : (isAr ? 'سجّل دخولك بحساب موثّق' : 'Sign In to Continue');
      const subtitle = (ctx.reasonAr || ctx.reasonEn)
        ? (isAr ? ctx.reasonAr : ctx.reasonEn)
        : (isAr
          ? 'أنشئ حسابك في ثوانٍ لحفظ مكتبتك ومفضلتك، تقييم الأعمال، والانضمام للشات والمشاهدة الجماعية.'
          : 'Sign in in seconds to save your library & favorites, rate titles, and join chats & Watch Parties.');

      body.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <div class="brand-isolated">
            <span class="font-latin font-bold text-sm tracking-[0.16em] text-zinc-200">SAYR<span class="accent-text">Ø</span></span>
            <span class="w-px h-3.5 bg-white/15"></span>
            <span dir="rtl" class="font-display text-xl text-white">سايرو</span>
          </div>
          <button type="button" onclick="closeWelcomeAuthModal(true)" aria-label="${isAr ? 'إغلاق' : 'Close'}" class="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/15 text-zinc-300 hover:text-white flex items-center justify-center text-xs">✕</button>
        </div>

        <div class="text-center space-y-2 pt-1">
          <div class="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-[#1b1f2d] to-[#08090e] border border-white/15 flex items-center justify-center shadow-2xl">
            <svg viewBox="0 0 40 40" class="w-9 h-9" fill="none">
              <path d="M 10.6 25.4 A 11.2 11.2 0 0 1 25.4 10.6" stroke="#f4f4f5" stroke-width="2.6" stroke-linecap="butt" />
              <path d="M 29.4 14.6 A 11.2 11.2 0 0 1 14.6 29.4" stroke="#f4f4f5" stroke-width="2.6" stroke-linecap="butt" />
              <circle cx="20" cy="20" r="7.2" stroke="rgba(255,255,255,0.22)" stroke-width="0.9" stroke-dasharray="22 8" />
              <path d="M 5.5 34.5 L 18.2 18.6 L 34.5 5.5 L 21.8 21.4 Z" fill="var(--accent-hover)" />
            </svg>
          </div>
          <h3 class="text-lg sm:text-xl font-extrabold text-white">${escapeHTML(headline)}</h3>
          <p class="text-xs text-zinc-300 leading-relaxed max-w-sm mx-auto">${escapeHTML(subtitle)}</p>
        </div>

        <div class="grid grid-cols-2 gap-2 text-[11px]">
          <div class="p-2.5 rounded-xl bg-[#0a0b0f]/80 border border-white/[0.07] flex items-center gap-2 text-zinc-200 font-bold"><span>📚</span><span class="truncate">${isAr ? 'مكتبة ومفضلة متزامنة' : 'Synced Library'}</span></div>
          <div class="p-2.5 rounded-xl bg-[#0a0b0f]/80 border border-white/[0.07] flex items-center gap-2 text-zinc-200 font-bold"><span>🎬</span><span class="truncate">${isAr ? 'مشاهدة وقراءة جماعية' : 'Watch Parties'}</span></div>
          <div class="p-2.5 rounded-xl bg-[#0a0b0f]/80 border border-white/[0.07] flex items-center gap-2 text-zinc-200 font-bold"><span>💬</span><span class="truncate">${isAr ? 'شات ومجموعات وتعليقات' : 'Chat & Comments'}</span></div>
          <div class="p-2.5 rounded-xl bg-[#0a0b0f]/80 border border-white/[0.07] flex items-center gap-2 text-zinc-200 font-bold"><span>🏆</span><span class="truncate">${isAr ? 'تقييمات ورتب XP' : 'Ratings & XP'}</span></div>
        </div>

        ${renderOAuthButtonsHTML()}

        <div class="space-y-2">
          <button type="button" onclick="toggleModalEmailForm()" class="w-full py-2.5 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.10] border border-white/10 text-xs font-bold text-zinc-300 hover:text-white flex items-center justify-center gap-1.5 transition">
            <span>✉️</span>
            <span>${welcomeModalEmailExpanded ? (isAr ? 'إخفاء خيار البريد الإلكتروني' : 'Hide email sign-in') : (isAr ? 'أو الدخول / التسجيل بالبريد الإلكتروني' : 'Or sign in / up with Email')}</span>
          </button>
          ${welcomeModalEmailExpanded ? renderEmailAuthFormHTML('wm-auth') : ''}
        </div>

        <div class="pt-1 text-center">
          <button type="button" onclick="closeWelcomeAuthModal(true)" class="w-full py-2.5 rounded-xl text-xs font-bold text-zinc-400 hover:text-white hover:bg-white/[0.05] transition">
            ${isAr ? 'المتابعة كزائر (للمشاهدة والقراءة فقط)' : 'Continue as Guest (Watch & Read only)'}
          </button>
        </div>`;
    }

    function maybeShowWelcomeAuthPrompt() {
      if (!authStateResolved || !sayroSplashDismissed || oauthRedirectPendingResolve) return;
      if (isAuthenticatedMember()) return;
      try {
        if (sessionStorage.getItem('sayro_welcome_auth_seen') === '1') return;
      } catch {}
      // Don't interrupt if user already opened a deep link or another modal
      const anyBlockingOpen = ALL_OVERLAY_IDS.some(id => {
        const el = document.getElementById(id);
        return el && !el.classList.contains('hidden');
      });
      if (anyBlockingOpen) return;
      try { sessionStorage.setItem('sayro_welcome_auth_seen', '1'); } catch {}
      openWelcomeAuthModal({ isOnboarding: true });
    }

    function applyCloudCatalogDoc(data) {
      if (!data || typeof data !== 'object') return;
      cloudCatalogLoaded = true;
      isApplyingCloudSnapshot = true;
      try {
        if (data.catalogOverrides && typeof data.catalogOverrides === 'object') {
          state.catalogOverrides = Object.assign({}, data.catalogOverrides);
        }
        if (Array.isArray(data.deletedWorkIds)) {
          state.deletedWorkIds = data.deletedWorkIds.slice();
        }
        if (Array.isArray(data.customTrustedHosts)) {
          state.customTrustedHosts = Array.from(new Set(data.customTrustedHosts.map(sanitizeTrustedHost).filter(Boolean)));
        }
        if (data.heroConfig && typeof data.heroConfig === 'object') {
          state.heroConfig = Object.assign({}, state.heroConfig, data.heroConfig);
        }
        if (Array.isArray(data.homeShelves) && data.homeShelves.length) {
          state.homeShelves = data.homeShelves.map(s => Object.assign({ target: 'home' }, s));
          if (!state.homeShelves.some(s => s.target === 'anime')) {
            state.homeShelves = state.homeShelves.concat(structuredClone(DEFAULT_ANIME_SHELVES));
          }
        }
        if (typeof data.showCommunityRecs === 'boolean') {
          state.showCommunityRecs = data.showCommunityRecs;
        }
        if (typeof data.showSmartBecauseShelf === 'boolean') {
          state.showSmartBecauseShelf = data.showSmartBecauseShelf;
        }
        if (typeof data.geminiProxyUrl === 'string' && data.geminiProxyUrl.trim()) {
          state.geminiProxyUrl = sanitizeURL(data.geminiProxyUrl);
        }
        if (typeof data.geminiModel === 'string' && data.geminiModel.trim()) {
          state.geminiModel = data.geminiModel.trim();
        }
        if (typeof data.episodesMigratedToDocs === 'boolean') {
          state.episodesMigratedToDocs = data.episodesMigratedToDocs;
        }
        if (data.animeEpisodeCounts && typeof data.animeEpisodeCounts === 'object') {
          state.animeEpisodeCounts = Object.assign({}, data.animeEpisodeCounts);
        }
        if (typeof data.cfStreamProxyEnabled === 'boolean') {
          state.cfStreamProxyEnabled = data.cfStreamProxyEnabled;
        }
        if (typeof data.anisrcEnabled === 'boolean') {
          state.anisrcEnabled = data.anisrcEnabled;
        }
        if (typeof data.anisrcBase === 'string' && data.anisrcBase.trim()) {
          state.anisrcBase = sanitizeURL(data.anisrcBase) || 'https://anisrc.ru';
        }
        if (typeof data.vidoraEnabled === 'boolean') state.vidoraEnabled = data.vidoraEnabled;
        if (typeof data.embed1337Enabled === 'boolean') state.embed1337Enabled = data.embed1337Enabled;
        if (typeof data.videasyEnabled === 'boolean') state.videasyEnabled = data.videasyEnabled;
        if (typeof data.megaplayEnabled === 'boolean') state.megaplayEnabled = data.megaplayEnabled;
        if (typeof data.vidlinkEnabled === 'boolean') state.vidlinkEnabled = data.vidlinkEnabled;
        if (typeof data.vidplusEnabled === 'boolean') state.vidplusEnabled = data.vidplusEnabled;
        if (typeof data.playapiEnabled === 'boolean') state.playapiEnabled = data.playapiEnabled;
        if (typeof data.vidnestEnabled === 'boolean') state.vidnestEnabled = data.vidnestEnabled;
        if (data.popupAnnouncement && typeof data.popupAnnouncement === 'object') state.popupAnnouncement = Object.assign({}, data.popupAnnouncement);
        if (data.homeWidgetsConfig && typeof data.homeWidgetsConfig === 'object') state.homeWidgetsConfig = Object.assign({}, state.homeWidgetsConfig || {}, data.homeWidgetsConfig);
        if (typeof data.customFooterDesc === 'string') state.customFooterDesc = data.customFooterDesc;
        if (data.serverDomainOverrides && typeof data.serverDomainOverrides === 'object') state.serverDomainOverrides = Object.assign({}, data.serverDomainOverrides);
        if (data.serverSandboxOverrides && typeof data.serverSandboxOverrides === 'object') state.serverSandboxOverrides = Object.assign({}, data.serverSandboxOverrides);
        if (data.serverIosHidden && typeof data.serverIosHidden === 'object') state.serverIosHidden = Object.assign({}, data.serverIosHidden);
        if (Array.isArray(data.customAnimeServers)) state.customAnimeServers = data.customAnimeServers.slice();
        if (typeof data.freeEpisodesLimit === 'number') state.freeEpisodesLimit = Math.max(0, Math.min(999, Math.floor(data.freeEpisodesLimit)));
        if (Array.isArray(data.subPlansConfig) && data.subPlansConfig.length) state.subPlansConfig = data.subPlansConfig.slice();
        if (data.globalBanner && typeof data.globalBanner === 'object') state.globalBanner = Object.assign({}, data.globalBanner);
        if (data.maintenanceMode && typeof data.maintenanceMode === 'object') state.maintenanceMode = Object.assign({}, data.maintenanceMode);
        if (data.featureToggles && typeof data.featureToggles === 'object') state.featureToggles = Object.assign({}, data.featureToggles);
        if (typeof window.applyCloudLiveConfigDoc === 'function') window.applyCloudLiveConfigDoc(data);
        if (typeof window.sayroV100ApplyLiveConfig === 'function') window.sayroV100ApplyLiveConfig();
        if (Array.isArray(data.autoServerOrder) && data.autoServerOrder.length) {
          state.autoServerOrder = normalizeAutoServerOrder(data.autoServerOrder);
        }
        if (typeof data.allAnimeArabicSubDefault === 'boolean') state.allAnimeArabicSubDefault = data.allAnimeArabicSubDefault;
        if (typeof data.subscriptionsEnabled === 'boolean') state.subscriptionsEnabled = data.subscriptionsEnabled;
        if (typeof data.subscriptionWhatsappUrl === 'string') state.subscriptionWhatsappUrl = sanitizeStrictHttpsUrl(data.subscriptionWhatsappUrl);
        if (typeof data.subscriptionTelegramUrl === 'string') state.subscriptionTelegramUrl = sanitizeStrictHttpsUrl(data.subscriptionTelegramUrl);
        if (typeof data.subscriptionChannelUrl === 'string') state.subscriptionChannelUrl = sanitizeStrictHttpsUrl(data.subscriptionChannelUrl);
        if (typeof data.subscriptionStoreUrl === 'string') state.subscriptionStoreUrl = sanitizeStrictHttpsUrl(data.subscriptionStoreUrl);
        if (typeof data.subscriptionStoreNote === 'string') state.subscriptionStoreNote = stripControlChars(data.subscriptionStoreNote, 240);
        if (typeof data.mangaTranslatorEnabled === 'boolean') state.mangaTranslatorEnabled = data.mangaTranslatorEnabled;
        if (typeof data.ownerUid === 'string' && data.ownerUid.trim()) {
          state.trustedOwnerUid = data.ownerUid.trim();
        }
        if (Array.isArray(data.airingSchedule)) {
          state.airingSchedule = data.airingSchedule.slice();
        }
        const shardCount = Math.max(0, Number(data.catalogChunkCount || 0));
        if (shardCount > 0 && fb.ready && fb.db && fb.fsMod) {
          const inlineWorks = Array.isArray(data.customWorks) ? data.customWorks.slice() : [];
          loadCatalogShardsFromCloud(shardCount, inlineWorks);
        } else if (Array.isArray(data.customWorks)) {
          customWorks = data.customWorks.slice();
          invalidateMangaCache();
          setTimeout(() => { hydrateOfficialCovers().catch(() => {}); }, 600);
        }
        if (data.animeEpisodes && typeof data.animeEpisodes === 'object') {
          const prevEpsMap = state.animeEpisodes || {};
          const hadPrevData = Object.keys(prevEpsMap).length > 0;
          if (hadPrevData) {
            Object.entries(data.animeEpisodes).forEach(([aId, epArr]) => {
              if (!Array.isArray(epArr) || !state.library || !state.library[aId]) return;
              const prevIds = new Set((prevEpsMap[aId] || []).map(e => e && e.id));
              epArr.forEach(ep => {
                if (ep && ep.id && !prevIds.has(ep.id)) {
                  const work = getAllManga().find(w => w.id === aId);
                  if (work) {
                    pushNotification({
                      id: 'notif_ep_' + ep.id,
                      kind: 'release',
                      icon: '🎬',
                      titleAr: `حلقة جديدة من ${loc(work.title, 'ar')}`,
                      titleEn: `New episode of ${loc(work.title, 'en')}`,
                      bodyAr: `الحلقة ${ep.number}${ep.title ? ' — ' + ep.title : ''} جاهزة للمشاهدة الآن`,
                      bodyEn: `Episode ${ep.number}${ep.title ? ' — ' + ep.title : ''} is ready to watch`,
                      workId: aId
                    });
                  }
                }
              });
            });
          }
          if (!state.animeEpisodes || typeof state.animeEpisodes !== 'object') state.animeEpisodes = {};
          Object.entries(data.animeEpisodes).forEach(([aId, epArr]) => {
            if (!Array.isArray(epArr)) return;
            if (!loadedCloudEpisodeIds.has(aId)) state.animeEpisodes[aId] = epArr;
            if (!state.animeEpisodeCounts) state.animeEpisodeCounts = {};
            if (!state.animeEpisodeCounts[aId]) state.animeEpisodeCounts[aId] = epArr.length;
          });
        }
        saveState();
        renderCurrentView();
        tryResolvePendingDeepLink();
        if (pendingBridgeImport && isCloudOwner()) {
          refreshBridgeAutoMatch(Boolean(pendingBridgeImport.appliedToQueue && pendingBridgeImport.matchedAnimeId));
        }
        if (ownerUnlocked && !document.getElementById('owner-modal')?.classList.contains('hidden')) {
          renderOwnerModal();
        }
      } finally {
        isApplyingCloudSnapshot = false;
      }
    }

    const loadedCloudEpisodeIds = new Set();
    const inFlightEpisodeLoads = new Map();
    let episodesSplitRuleMissing = false;

    function rebuildAnimeEpisodeCountsLocal() {
      if (!state.animeEpisodeCounts || typeof state.animeEpisodeCounts !== 'object') state.animeEpisodeCounts = {};
      Object.entries(state.animeEpisodes || {}).forEach(([aId, arr]) => {
        if (Array.isArray(arr)) state.animeEpisodeCounts[aId] = arr.length;
      });
      return state.animeEpisodeCounts;
    }

    async function loadAnimeEpisodesFromCloud(animeId, force = false) {
      if (!animeId || !fb.ready || !fb.db || !fb.fsMod) return (state.animeEpisodes && state.animeEpisodes[animeId]) || [];
      if (!force && loadedCloudEpisodeIds.has(animeId)) return (state.animeEpisodes && state.animeEpisodes[animeId]) || [];
      if (inFlightEpisodeLoads.has(animeId)) return inFlightEpisodeLoads.get(animeId);
      const p = (async () => {
        try {
          const snap = await withCloudTimeout(fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'animeEpisodes', String(animeId))), 7500);
          if (snap.exists()) {
            const d = snap.data() || {};
            const eps = Array.isArray(d.episodes) ? d.episodes : [];
            if (!state.animeEpisodes) state.animeEpisodes = {};
            state.animeEpisodes[animeId] = eps;
            if (!state.animeEpisodeCounts) state.animeEpisodeCounts = {};
            state.animeEpisodeCounts[animeId] = eps.length;
            loadedCloudEpisodeIds.add(animeId);
            saveState();
            return eps;
          }
          loadedCloudEpisodeIds.add(animeId);
        } catch (err) {
          if (err && err.code === 'permission-denied') episodesSplitRuleMissing = true;
        } finally {
          inFlightEpisodeLoads.delete(animeId);
        }
        return (state.animeEpisodes && state.animeEpisodes[animeId]) || [];
      })();
      inFlightEpisodeLoads.set(animeId, p);
      return p;
    }

    let _allEpsLoadedAt = 0;
    let _allEpsLoadPromise = null;
    async function ensureAllAnimeEpisodesLoaded(force = false) {
      if (!fb.ready || !fb.db || !fb.fsMod || typeof fb.fsMod.getDocs !== 'function') return;
      if (!force && _allEpsLoadedAt && (Date.now() - _allEpsLoadedAt) < 180000) return;
      if (_allEpsLoadPromise) return _allEpsLoadPromise;
      _allEpsLoadPromise = (async () => {
        try {
          const snap = await withCloudTimeout(fb.fsMod.getDocs(fb.fsMod.collection(fb.db, 'animeEpisodes')), 9000);
          let changed = false;
          snap.forEach(d => {
            const data = d.data() || {};
            if (Array.isArray(data.episodes)) {
              if (!state.animeEpisodes) state.animeEpisodes = {};
              if (!state.animeEpisodeCounts) state.animeEpisodeCounts = {};
              state.animeEpisodes[d.id] = data.episodes;
              state.animeEpisodeCounts[d.id] = data.episodes.length;
              loadedCloudEpisodeIds.add(d.id);
              changed = true;
            }
          });
          _allEpsLoadedAt = Date.now();
          if (changed) scheduleSaveState(350);
        } catch (err) {
          if (err && err.code === 'permission-denied') episodesSplitRuleMissing = true;
        } finally {
          _allEpsLoadPromise = null;
        }
      })();
      return _allEpsLoadPromise;
    }

    async function syncAnimeEpisodesCloud(animeId) {
      if (!animeId) return false;
      const eps = Array.isArray(state.animeEpisodes && state.animeEpisodes[animeId]) ? state.animeEpisodes[animeId] : [];
      if (!state.animeEpisodeCounts) state.animeEpisodeCounts = {};
      state.animeEpisodeCounts[animeId] = eps.length;
      saveState();
      if (isApplyingCloudSnapshot || !fb.ready || !fb.db || !fb.fsMod || !isCloudOwner()) return true;

      try {
        const epDocPayload = {
          animeId: String(animeId),
          episodes: eps,
          count: eps.length,
          ownerUid: (fb.user && fb.user.uid) ? fb.user.uid : (state.trustedOwnerUid || ''),
          updatedAt: Date.now()
        };
        const epBytes = typeof Blob !== 'undefined' ? new Blob([JSON.stringify(epDocPayload)]).size : JSON.stringify(epDocPayload).length * 2;
        if (epBytes > 980000) {
          showToast(state.lang === 'ar'
            ? `تنبيه: حلقات هذا الأنمي تجاوزت 980 KB (${Math.round(epBytes / 1024)} KB) — قسّمها إلى موسمين.`
            : `Episodes for this anime exceed 980 KB — split into seasons.`, 'danger', 8000);
          return false;
        }
        await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'animeEpisodes', String(animeId)), epDocPayload);
        loadedCloudEpisodeIds.add(animeId);
        episodesSplitRuleMissing = false;
        scheduleOwnerCatalogSync();
        return true;
      } catch (err) {
        const isPerm = Boolean(err && err.code === 'permission-denied');
        logSiteError('Split Episode Sync', (err && (err.code || err.message)) || 'Failed to save animeEpisodes doc');
        if (isPerm) {
          episodesSplitRuleMissing = true;
          showToast(state.lang === 'ar'
            ? '⚠️ أضف قاعدة animeEpisodes في Firestore Rules لتفعيل الفصل الكامل — تم الحفظ مؤقتاً في الكتالوج العام لحماية حلقاتك.'
            : '⚠️ Add animeEpisodes Firestore rule to enable split docs — saved to main catalog as fallback.', 'danger', 8500);
          return await syncOwnerCatalogCloud();
        }
        notifySaveFailure('owner_cloud', err);
        return false;
      }
    }

    async function ownerMigrateEpisodesToSeparateDocs() {
      const isAr = state.lang === 'ar';
      if (!isCloudOwner() || !fb.ready || !fb.db || !fb.fsMod) {
        showToast(isAr ? 'سجّل الدخول بحساب المالك الموثّق أولاً' : 'Sign in as verified owner first', 'danger');
        return;
      }
      const entries = Object.entries(state.animeEpisodes || {}).filter(([, arr]) => Array.isArray(arr) && arr.length > 0);
      if (!entries.length) {
        showToast(isAr ? 'لا توجد حلقات محلية لترحيلها حالياً' : 'No episodes to migrate');
        return;
      }
      showToast(isAr ? `⏳ جاري ترحيل ${entries.length} أنمي إلى مستندات animeEpisodes منفصلة...` : `⏳ Migrating ${entries.length} anime to split docs...`);
      let okCnt = 0;
      for (const [animeId, eps] of entries) {
        try {
          await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'animeEpisodes', String(animeId)), {
            animeId: String(animeId),
            episodes: eps,
            count: eps.length,
            ownerUid: fb.user.uid,
            updatedAt: Date.now()
          });
          loadedCloudEpisodeIds.add(animeId);
          if (!state.animeEpisodeCounts) state.animeEpisodeCounts = {};
          state.animeEpisodeCounts[animeId] = eps.length;
          okCnt++;
        } catch (err) {
          const isPerm = Boolean(err && err.code === 'permission-denied');
          showToast(isPerm
            ? (isAr ? '🛡️ رفض Firestore الكتابة في animeEpisodes — أضف القاعدة الجديدة في Firebase Console أولاً ثم أعد المحاولة!' : '🛡️ Permission denied — add the animeEpisodes rule in Firebase Console first!')
            : (isAr ? 'فشل ترحيل أحد الأنميات — حاول مجدداً' : 'Migration failed — please retry'), 'danger', 9000);
          return;
        }
      }
      episodesSplitRuleMissing = false;
      state.episodesMigratedToDocs = true;
      saveState();
      try {
        const payload = buildOwnerCatalogPayload();
        if (typeof fb.fsMod.deleteField === 'function') {
          payload.animeEpisodes = fb.fsMod.deleteField();
        }
        await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'catalog', 'main'), payload, { merge: true });
      } catch (err) {
        logSiteError('Catalog Cleanup After Migration', (err && (err.code || err.message)) || 'Cleanup warning');
      }
      renderOwnerModal();
      showToast(isAr
        ? `✅ تم ترحيل ${okCnt} أنمي بنجاح إلى مستندات مستقلة وتفريغ مساحة catalog/main! 🎉`
        : `✅ Migrated ${okCnt} anime to separate docs & freed catalog/main space! 🎉`, undefined, 7500);
    }

    function buildOwnerCatalogPayload(overrideCustomWorks = null) {
      const counts = rebuildAnimeEpisodeCountsLocal();
      const payload = {
        catalogOverrides: state.catalogOverrides || {},
        deletedWorkIds: state.deletedWorkIds || [],
        customTrustedHosts: Array.isArray(state.customTrustedHosts) ? state.customTrustedHosts.map(sanitizeTrustedHost).filter(Boolean) : [],
        heroConfig: state.heroConfig || { visible: true, workIds: [] },
        homeShelves: state.homeShelves || [],
        showCommunityRecs: state.showCommunityRecs !== false,
        showSmartBecauseShelf: state.showSmartBecauseShelf !== false,
        customWorks: Array.isArray(overrideCustomWorks) ? overrideCustomWorks : (Array.isArray(customWorks) ? customWorks : []),
        animeEpisodeCounts: counts,
        episodesMigratedToDocs: Boolean(state.episodesMigratedToDocs && !episodesSplitRuleMissing),
        ownerUid: (fb.user && fb.user.uid) ? fb.user.uid : (state.trustedOwnerUid || ''),
        geminiProxyUrl: sanitizeURL(state.geminiProxyUrl || ''),
        geminiModel: (state.geminiModel || 'gemini-3.5-flash-lite').trim(),
        cfStreamProxyEnabled: Boolean(state.cfStreamProxyEnabled),
        anisrcEnabled: state.anisrcEnabled !== false,
        anisrcBase: sanitizeURL(state.anisrcBase || 'https://anisrc.ru') || 'https://anisrc.ru',
        vidoraEnabled: state.vidoraEnabled !== false,
        embed1337Enabled: state.embed1337Enabled !== false,
        videasyEnabled: state.videasyEnabled !== false,
        megaplayEnabled: state.megaplayEnabled !== false,
        vidlinkEnabled: state.vidlinkEnabled !== false,
        vidplusEnabled: state.vidplusEnabled !== false,
        playapiEnabled: state.playapiEnabled !== false,
        vidnestEnabled: state.vidnestEnabled !== false,
        popupAnnouncement: state.popupAnnouncement || null,
        homeWidgetsConfig: state.homeWidgetsConfig || { showDailyGuess: true, showCommunityStrip: true },
        customFooterDesc: state.customFooterDesc || '',
        serverDomainOverrides: state.serverDomainOverrides || {},
        serverSandboxOverrides: state.serverSandboxOverrides || {},
        serverIosHidden: state.serverIosHidden || {},
        customAnimeServers: Array.isArray(state.customAnimeServers) ? state.customAnimeServers : [],
        freeEpisodesLimit: Math.max(0, Math.min(999, Number(state.freeEpisodesLimit != null ? state.freeEpisodesLimit : 10))),
        subPlansConfig: Array.isArray(state.subPlansConfig) && state.subPlansConfig.length ? state.subPlansConfig : null,
        globalBanner: state.globalBanner || null,
        maintenanceMode: state.maintenanceMode || null,
        featureToggles: state.featureToggles || null,
        popupBanner: state.popupBanner || null,
        defaultSiteTheme: state.defaultSiteTheme || 'crimson',
        autoServerOrder: normalizeAutoServerOrder(state.autoServerOrder),
        allAnimeArabicSubDefault: Boolean(state.allAnimeArabicSubDefault),
        subscriptionsEnabled: state.subscriptionsEnabled !== false,
        subscriptionWhatsappUrl: sanitizeStrictHttpsUrl(state.subscriptionWhatsappUrl || ''),
        subscriptionTelegramUrl: sanitizeStrictHttpsUrl(state.subscriptionTelegramUrl || ''),
        subscriptionChannelUrl: sanitizeStrictHttpsUrl(state.subscriptionChannelUrl || ''),
        subscriptionStoreUrl: sanitizeStrictHttpsUrl(state.subscriptionStoreUrl || ''),
        subscriptionStoreNote: stripControlChars(state.subscriptionStoreNote || '', 240),
        mangaTranslatorEnabled: Boolean(state.mangaTranslatorEnabled),
        airingSchedule: Array.isArray(state.airingSchedule) ? state.airingSchedule : null,
        updatedAt: Date.now()
      };
      if (episodesSplitRuleMissing || !state.episodesMigratedToDocs) {
        payload.animeEpisodes = state.animeEpisodes || {};
      }
      return payload;
    }

    function estimateCatalogCloudBytes(overrideCustomWorks = null) {
      try {
        const json = JSON.stringify(buildOwnerCatalogPayload(overrideCustomWorks));
        return typeof Blob !== 'undefined' ? new Blob([json]).size : json.length * 2;
      } catch { return 0; }
    }

    const CLOUD_CATALOG_SAFE_LIMIT = 920000;
    const CATALOG_SHARD_SIZE = 180;
    const CATALOG_MAX_SHARDS = 28;
    let catalogShardRuleMissing = false;
    let activeCatalogShardCount = 0;
    let _shardLoadGen = 0;

    function isCatalogShardingAvailable() {
      return Boolean(!catalogShardRuleMissing);
    }

    function compactWorkForCloud(w) {
      if (!w || typeof w !== 'object') return w;
      const out = Object.assign({}, w);
      delete out.isCustom;
      delete out.isDeleted;
      delete out.realChaptersCount;
      delete out.sayroAvg;
      delete out.sayroCount;
      if (Array.isArray(out.aliases) && out.aliases.length > 10) {
        out.aliases = Array.from(new Set(out.aliases.filter(Boolean))).slice(0, 10);
      }
      if (out.synopsis) {
        if (out.synopsis.en && out.synopsis.en.length > 360) out.synopsis = Object.assign({}, out.synopsis, { en: out.synopsis.en.slice(0, 357) + '...' });
        if (out.synopsis.ar && out.synopsis.ar.length > 420) out.synopsis = Object.assign({}, out.synopsis, { ar: out.synopsis.ar.slice(0, 417) + '...' });
      }
      return out;
    }

    async function loadCatalogShardsFromCloud(shardCount, inlineWorks = []) {
      const gen = ++_shardLoadGen;
      try {
        const docs = await Promise.all(
          Array.from({ length: shardCount }, (_, i) =>
            withCloudTimeout(fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'catalog', `works_${i}`)), 9000).catch(() => null)
          )
        );
        if (gen !== _shardLoadGen) return;
        const merged = [];
        const seenIds = new Set();
        const pushWork = (w) => {
          if (!w || !w.id || seenIds.has(w.id)) return;
          seenIds.add(w.id);
          merged.push(w);
        };
        docs.forEach(snap => {
          if (snap && snap.exists()) {
            const arr = snap.data()?.works;
            if (Array.isArray(arr)) arr.forEach(pushWork);
          }
        });
        inlineWorks.forEach(pushWork);
        if (merged.length || shardCount === 0) {
          activeCatalogShardCount = shardCount;
          customWorks = merged;
          invalidateMangaCache();
          try {
            const db = await openDB();
            const tx = db.transaction('customWorks', 'readwrite');
            const st = tx.objectStore('customWorks');
            st.clear();
            merged.forEach(w => st.put(w));
          } catch {}
          renderCurrentView();
          tryResolvePendingDeepLink();
          setTimeout(() => { hydrateOfficialCovers().catch(() => {}); }, 700);
          if (ownerUnlocked && !document.getElementById('owner-modal')?.classList.contains('hidden')) {
            renderOwnerModal();
          }
        }
      } catch (err) {
        logSiteError('Catalog Shards Load', (err && (err.code || err.message)) || 'Failed loading catalog shards');
      }
    }

    async function syncOwnerCatalogCloud(onProgress = null) {
      if (isApplyingCloudSnapshot || !fb.ready || !fb.db || !fb.fsMod || !isCloudOwner()) return false;
      const report = (pct, msgAr, msgEn) => {
        if (typeof onProgress === 'function') onProgress(pct, state.lang === 'ar' ? msgAr : msgEn);
      };
      try {
        report(5, 'جاري تجهيز وضغط بيانات الكتالوج...', 'Preparing catalog payload...');
        const cleanWorks = (Array.isArray(customWorks) ? customWorks : []).map(compactWorkForCloud);
        customWorks = cleanWorks;
        invalidateMangaCache();

        const inlinePayload = buildOwnerCatalogPayload(cleanWorks);
        const inlineBytes = typeof Blob !== 'undefined' ? new Blob([JSON.stringify(inlinePayload)]).size : JSON.stringify(inlinePayload).length * 2;
        const shouldShard = Boolean(!catalogShardRuleMissing && (inlineBytes > 560000 || activeCatalogShardCount > 0 || cleanWorks.length > 260));

        if (shouldShard) {
          const chunks = [];
          for (let i = 0; i < cleanWorks.length; i += CATALOG_SHARD_SIZE) {
            chunks.push(cleanWorks.slice(i, i + CATALOG_SHARD_SIZE));
          }
          try {
            const totalSteps = chunks.length + 1;
            for (let ci = 0; ci < chunks.length; ci++) {
              report(
                Math.round(10 + ((ci) / totalSteps) * 80),
                `جاري رفع الشريحة السحابية ${ci + 1} من ${chunks.length}...`,
                `Uploading cloud shard ${ci + 1} of ${chunks.length}...`
              );
              await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'catalog', `works_${ci}`), {
                chunkIndex: ci,
                works: chunks[ci],
                count: chunks[ci].length,
                ownerUid: (fb.user && fb.user.uid) ? fb.user.uid : (state.trustedOwnerUid || ''),
                updatedAt: Date.now()
              });
            }
            const prevShards = Math.max(activeCatalogShardCount, chunks.length);
            for (let oldIdx = chunks.length; oldIdx < prevShards; oldIdx++) {
              try { await fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, 'catalog', `works_${oldIdx}`)); } catch {}
            }
            report(92, 'جاري اعتماد الفهرس الرئيسي في السحابة...', 'Finalizing main cloud index...');
            const mainPayload = buildOwnerCatalogPayload([]);
            mainPayload.customWorks = [];
            mainPayload.catalogChunkCount = chunks.length;
            await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'catalog', 'main'), mainPayload, { merge: true });
            activeCatalogShardCount = chunks.length;
            catalogShardRuleMissing = false;
            report(100, 'تم الحفظ والمزامنة بنجاح!', 'Saved & synced!');
            return true;
          } catch (shardErr) {
            if (shardErr && shardErr.code === 'permission-denied') {
              catalogShardRuleMissing = true;
              logSiteError('Catalog Shard Rule', 'permission-denied on catalog/works_0 — falling back to catalog/main');
            } else {
              throw shardErr;
            }
          }
        }

        if (inlineBytes > 1000000) {
          showToast(state.lang === 'ar'
            ? `تنبيه: حجم الكتالوج (${Math.round(inlineBytes / 1024)} KB) تجاوز حد المستند الواحد في Firestore — عدّل قاعدة catalog في Firebase Console إلى match /catalog/{docId} لتفعيل السعة غير المحدودة!`
            : `Catalog (${Math.round(inlineBytes / 1024)} KB) exceeded 1 MB single-doc limit — update Firestore rule to match /catalog/{docId} for unlimited shards!`, 'danger', 9000);
          return false;
        }
        inlinePayload.catalogChunkCount = 0;
        await fb.fsMod.setDoc(
          fb.fsMod.doc(fb.db, 'catalog', 'main'),
          inlinePayload,
          { merge: true }
        );
        activeCatalogShardCount = 0;
        return true;
      } catch (err) {
        logSiteError('Owner Catalog Sync', (err && (err.code || err.message)) || 'Failed to sync catalog');
        notifySaveFailure('owner_cloud', err);
        return false;
      }
    }

    function scheduleOwnerCatalogSync() {
      if (isApplyingCloudSnapshot) return;
      clearTimeout(ownerCloudSyncTimer);
      ownerCloudSyncTimer = setTimeout(() => { syncOwnerCatalogCloud(); }, 350);
    }

    async function syncRecommendationCloud(rec) {
      if (isApplyingCloudSnapshot || !fb.ready || !fb.db || !fb.fsMod || !rec || !rec.id) return false;
      if (!fb.user || fb.user.isAnonymous) return false;
      const ref = fb.fsMod.doc(fb.db, 'recommendations', String(rec.id));
      const now = Date.now();
      try {
        if (isCloudOwner()) {
          const snap = await fb.fsMod.getDoc(ref);
          if (!snap.exists()) {
            const initVoted = Array.isArray(rec.votedBy) && rec.votedBy.includes(fb.user.uid) ? [fb.user.uid] : [];
            await fb.fsMod.setDoc(ref, {
              id: String(rec.id),
              sourceId: rec.sourceId,
              targetId: rec.targetId,
              uid: fb.user.uid,
              author: rec.author || 'Owner Pick 👑',
              reason: rec.reason || '',
              baseVotes: 0,
              votedBy: initVoted,
              votes: initVoted.length,
              pinned: false,
              hidden: false,
              ts: Number(rec.ts || now),
              updatedAt: now
            });
            const targetBase = Math.max(0, Number(rec.baseVotes || 0));
            const needsOwnerPatch = Boolean(rec.pinned || rec.hidden || targetBase > 0 || Number(rec.votes || 0) !== initVoted.length);
            if (needsOwnerPatch) {
              await fb.fsMod.updateDoc(ref, {
                pinned: Boolean(rec.pinned),
                hidden: Boolean(rec.hidden),
                baseVotes: targetBase,
                votes: Math.max(0, targetBase + initVoted.length),
                updatedAt: Date.now()
              });
            }
            return true;
          }
          await fb.fsMod.updateDoc(ref, {
            pinned: Boolean(rec.pinned),
            hidden: Boolean(rec.hidden),
            baseVotes: Math.max(0, Number(rec.baseVotes || 0)),
            votes: Math.max(0, Number(rec.votes || 0)),
            updatedAt: now
          });
          return true;
        }
        await fb.fsMod.setDoc(ref, Object.assign({}, rec, { updatedAt: now }), { merge: true });
        return true;
      } catch (err) {
        logSiteError('Rec Cloud Sync', (err && (err.code || err.message)) || 'Failed to sync recommendation');
        return false;
      }
    }

    async function deleteRecommendationCloud(recId) {
      if (!fb.ready || !fb.db || !fb.fsMod || !isCloudOwner()) return;
      try {
        await fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, 'recommendations', String(recId)));
      } catch {}
    }

    function subscribePublicCloud() {
      if (!fb.ready || !fb.db || !fb.fsMod || cloudUnsubscribe) return;
      const unsubs = [];
      try {
        unsubs.push(fb.fsMod.onSnapshot(fb.fsMod.doc(fb.db, 'catalog', 'main'), (snap) => {
          if (snap.exists()) applyCloudCatalogDoc(snap.data());
        }));
      } catch {}
      try {
        unsubs.push(fb.fsMod.onSnapshot(fb.fsMod.doc(fb.db, 'config', 'live'), (snap) => {
          if (snap.exists() && typeof window.applyCloudLiveConfigDoc === 'function') window.applyCloudLiveConfigDoc(snap.data());
        }, () => {}));
      } catch {}
      loadRecentRecommendationsFromCloud();
      subscribeExtendedCloud();
      sendAnalyticsHeartbeat(false);
      cloudUnsubscribe = () => unsubs.forEach(fn => { try { fn(); } catch {} });
    }

    async function initFirebase() {
      try {
        let cfg = SAYRO_FIREBASE_CONFIG;
        let appId = 'sayro-3b2ec';
        if (typeof __firebase_config !== 'undefined' && __firebase_config) {
          cfg = typeof __firebase_config === 'string' ? JSON.parse(__firebase_config) : __firebase_config;
        }
        if (typeof __app_id !== 'undefined' && __app_id) appId = __app_id;
        if (!cfg || !cfg.apiKey || !cfg.projectId) return;

        const [{ initializeApp }, authMod, fsMod] = await Promise.all([
          import('https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js'),
          import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js'),
          import('https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js')
        ]);
        const app = initializeApp(cfg);
        fb.auth = authMod.getAuth(app);
        // Ensure persistent local auth session across mobile Safari / Chrome / PWA restarts
        if (authMod.setPersistence && authMod.browserLocalPersistence) {
          try { await authMod.setPersistence(fb.auth, authMod.browserLocalPersistence); } catch {}
        }
        // Official iOS Safari / PWA fix: prevent Firestore WebChannel internal assertion (ID: ca9)
        try {
          fb.db = fsMod.initializeFirestore(app, {
            experimentalAutoDetectLongPolling: true,
            useFetchStreams: false
          });
        } catch {
          fb.db = fsMod.getFirestore(app);
        }
        fb.authMod = authMod;
        fb.fsMod = fsMod;
        fb.appId = appId;
        fb.ready = true;

        subscribePublicCloud();

        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          try { await authMod.signInWithCustomToken(fb.auth, __initial_auth_token); } catch {}
        }

        // Check if returning from Google OAuth redirect & resolve cleanly
        let hadPendingRedirect = false;
        try {
          const ts = Number(sessionStorage.getItem('sayro_oauth_pending_ts') || localStorage.getItem('sayro_oauth_pending_ts') || 0);
          if (ts && (Date.now() - ts) < 3 * 60 * 1000) hadPendingRedirect = true;
        } catch {}

        const clearPendingRedirectMarker = () => {
          try { sessionStorage.removeItem('sayro_oauth_pending_ts'); } catch {}
          try { localStorage.removeItem('sayro_oauth_pending_ts'); } catch {}
        };

        if (authMod.getRedirectResult) {
          if (hadPendingRedirect) oauthRedirectPendingResolve = true;
          authMod.getRedirectResult(fb.auth).then(async (res) => {
            oauthRedirectPendingResolve = false;
            if (res && res.user) {
              clearPendingRedirectMarker();
              fb.user = res.user;
              closeWelcomeAuthModal(false);
              updateAccountHeaderUI();
              renderCurrentView();
              showToast(state.lang === 'ar' ? 'تم تسجيل الدخول بحساب Google بنجاح ✨' : 'Signed in with Google ✨');
            } else if (hadPendingRedirect) {
              clearPendingRedirectMarker();
              // Give onAuthStateChanged a brief moment to confirm whether user was restored
              setTimeout(() => {
                if (!fb.user || fb.user.isAnonymous) {
                  showToast(state.lang === 'ar'
                    ? '⚠️ المتصفح حجب استعادة جلسة Google بعد التحويل — أعد الضغط على «المتابعة عبر Google» واسمح بالنافذة المنبثقة، أو افتح سايرو في Safari/Chrome مباشرة.'
                    : '⚠️ Your browser blocked third-party redirect storage — tap "Continue with Google" again and allow popups, or open SAYRØ in Safari/Chrome.', 'danger', 9500);
                }
              }, 900);
            }
          }).catch((err) => {
            oauthRedirectPendingResolve = false;
            clearPendingRedirectMarker();
            if (err && err.code && err.code !== 'auth/no-auth-event') {
              logSiteError('Google Redirect Auth', `${err.code || ''}: ${err.message || ''}`);
              showToast(formatAuthError(err), 'danger', 8000);
            }
          });
        }

        authMod.onAuthStateChanged(fb.auth, async (user) => {
          fb.user = user;
          authStateResolved = true;
          if (user && !user.isAnonymous) {
            const provs = Array.isArray(user.providerData) ? user.providerData : [];
            const verifiedNow = user.emailVerified === true || provs.some(p => p && (p.providerId === 'google.com' || p.providerId === 'apple.com'));
            state.cachedAuthUser = {
              uid: user.uid,
              name: (state.userProfile && state.userProfile.displayName) || user.displayName || (user.email ? user.email.split('@')[0] : 'User'),
              email: user.email || '',
              verified: verifiedNow,
              savedAt: Date.now()
            };
            scheduleSaveState(200);
          } else if (typeof navigator === 'undefined' || navigator.onLine !== false) {
            if (state.cachedAuthUser) {
              state.cachedAuthUser = null;
              scheduleSaveState(200);
            }
          }
          if (isVerifiedMember()) closeWelcomeAuthModal(false);
          updateAccountHeaderUI();
          updateNotificationBadge();
          if (user && !user.isAnonymous) {
            if (isCloudOwner()) {
              if (user && user.uid && state.trustedOwnerUid !== user.uid) {
                state.trustedOwnerUid = user.uid;
                saveState();
              }
              updateOwnerQuickBadge();
              try {
                const catSnap = await fb.fsMod.getDoc(fb.fsMod.doc(fb.db, 'catalog', 'main'));
                if (catSnap.exists()) {
                  const catData = catSnap.data();
                  applyCloudCatalogDoc(catData);
                  if (!catData || catData.ownerUid !== user.uid) await syncOwnerCatalogCloud();
                } else {
                  await syncOwnerCatalogCloud();
                }
              } catch {}
            } else {
              ownerUnlocked = false;
              updateOwnerQuickBadge();
            }
            try {
              const snap = await fsMod.getDoc(fsMod.doc(fb.db, 'users', user.uid, 'profile', 'data'));
              if (snap.exists()) {
                const d = snap.data();
                state.library = (d.library && typeof d.library === 'object') ? Object.assign({}, d.library) : {};
                if (Array.isArray(d.customLists)) state.customLists = d.customLists;
                if (d.userProfile && typeof d.userProfile === 'object') state.userProfile = Object.assign(structuredClone(defaultState.userProfile), d.userProfile);
                state.history = Array.isArray(d.history) ? d.history : [];
                state.animeHistory = Array.isArray(d.animeHistory) ? d.animeHistory : [];
                state.likedRecs = (d.likedRecs && typeof d.likedRecs === 'object') ? Object.assign({}, d.likedRecs) : {};
                state.likedComments = (d.likedComments && typeof d.likedComments === 'object') ? Object.assign({}, d.likedComments) : {};
                state.following = Array.isArray(d.following) ? Array.from(new Set(d.following)) : [];
                if (d.dailyGuess && typeof d.dailyGuess === 'object') {
                  state.dailyGuess = Object.assign({ streak: 0, bestStreak: 0, wins: 0, history: {} }, state.dailyGuess, d.dailyGuess);
                  state.dailyGuess.history = Object.assign({}, state.dailyGuess.history, d.dailyGuess.history || {});
                }
                if (d.watchPartiesHosted) state.watchPartiesHosted = Math.max(Number(state.watchPartiesHosted || 0), Number(d.watchPartiesHosted || 0));
                if (d.nightOwlUnlocked) state.nightOwlUnlocked = true;
                if (d.airingReminders && typeof d.airingReminders === 'object') state.airingReminders = Object.assign({}, state.airingReminders, d.airingReminders);
                if (Array.isArray(d.theories)) {
                  const tMap = new Map((state.theories || []).map(x => [x.id, x]));
                  d.theories.forEach(x => { if (x && x.id) tMap.set(x.id, x); });
                  state.theories = Array.from(tMap.values()).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 120);
                }
                if (d.arenaWins && typeof d.arenaWins === 'object') state.arenaWins = Object.assign({}, state.arenaWins, d.arenaWins);
                if (d.customMangaBridges && typeof d.customMangaBridges === 'object') state.customMangaBridges = Object.assign({}, state.customMangaBridges, d.customMangaBridges);
                if (Array.isArray(d.notifications) && d.notifications.length) {
                  const nMap = new Map((state.notifications || []).map(n => [n.id, n]));
                  d.notifications.forEach(n => { if (n && n.id) nMap.set(n.id, n); });
                  state.notifications = Array.from(nMap.values()).sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 60);
                  updateNotificationBadge();
                }
                if (d.chatLastRead && typeof d.chatLastRead === 'object') {
                  Object.entries(d.chatLastRead).forEach(([rid, ts]) => {
                    state.chatLastRead[rid] = Math.max(Number(state.chatLastRead[rid] || 0), Number(ts || 0));
                  });
                }
                if (d.chatLastReadMsgId && typeof d.chatLastReadMsgId === 'object') {
                  state.chatLastReadMsgId = Object.assign({}, d.chatLastReadMsgId, state.chatLastReadMsgId || {});
                }
                saveState();
                renderCurrentView();
              }
              cloudProfileUid = user.uid;
              if (!snap.exists()) {
                syncUserCloudProfile();
                try {
                  const pubRef = fsMod.doc(fb.db, 'publicUsers', user.uid);
                  const pubSnap = await fsMod.getDoc(pubRef);
                  if (!pubSnap.exists()) {
                    await fsMod.setDoc(pubRef, {
                      uid: user.uid,
                      name: (state.userProfile && state.userProfile.displayName) || user.displayName || 'SAYRØ Reader',
                      xp: 0,
                      dailyGuessWins: 0,
                      dailyGuessStreak: 0,
                      dailyGuessBest: 0,
                      updatedAt: Date.now()
                    });
                  }
                } catch {}
              }
            } catch (err) {
              logSiteError('Cloud Profile Load', (err && (err.code || err.message)) || 'Failed to load profile');
              showToast(state.lang === 'ar' ? 'تعذر تحميل بياناتك من السحابة — حدّث الصفحة' : 'Could not load your cloud data — reload the page', 'danger');
            }
            Object.entries(state.sayroRatings || {}).forEach(([mid, r]) => {
              if (r && r.votes) recomputeRatingFromVotes(mid, r.votes);
            });
            if (cloudProfileUid === user.uid) {
              backfillMyFollowEdgesCloud();
              syncPublicUserRecord();
            }
            subscribeAuthenticatedCloud(user);
            if (isCloudOwner()) {
              ensureOwnerScriptLoaded().then((loaded) => {
                if (!loaded) return;
                if (pendingRawBridgeHash) {
                  const rawH = pendingRawBridgeHash;
                  pendingRawBridgeHash = '';
                  setTimeout(() => {
                    if (rawH.startsWith('#import_manga')) receiveMangaBridgeHash(rawH);
                    else receiveBridgeImportHash(rawH);
                  }, 120);
                } else if (pendingBridgeImport) {
                  setTimeout(() => routePendingBridgeImport(), 180);
                } else if (pendingMangaBridge) {
                  setTimeout(() => routePendingMangaBridge(), 180);
                }
              });
            } else {
              pendingRawBridgeHash = '';
              pendingBridgeImport = null;
              savePendingBridgeToSession(null);
              pendingMangaBridge = null;
              savePendingMangaBridgeToSession(null);
            }
          } else {
            cloudProfileUid = '';
            ownerUnlocked = false;
            if (pendingRawBridgeHash) {
              showToast(state.lang === 'ar' ? '🔒 سجّل الدخول بحساب المالك الموثّق لفتح الحزمة الواردة (أو افتح التطبيق المثبت والصقها مباشرة من الحافظة).' : '🔒 Sign in with the verified Owner account to open the batch (or paste in the installed app).', undefined, 8000);
              switchView('profile');
            }
            clearAuthenticatedCloudSubs();
            updateOwnerQuickBadge();
            if (currentView === 'profile' || currentView === 'library' || currentView === 'lists') renderCurrentView();
            if (typeof navigator === 'undefined' || navigator.onLine !== false) setTimeout(maybeShowWelcomeAuthPrompt, 260);
          }
        });
      } catch {
        authStateResolved = true;
        updateAccountHeaderUI();
        updateNotificationBadge();
        updateOfflineModeUI();
      }
    }

    function openOfflineVaultNow() {
      closeAllStandaloneOverlaysForNav();
      libraryFilter = 'offline';
      switchView('library');
    }

    function updateOfflineModeUI() {
      const isOff = typeof navigator !== 'undefined' && navigator.onLine === false;
      const bar = document.getElementById('sayro-offline-bar');
      if (!bar) return;
      const isAr = state.lang === 'ar';
      const offCount = Object.keys(state.offlineChapters || {}).length;
      const txt = document.getElementById('sayro-offline-bar-txt');
      const btn = document.getElementById('sayro-offline-bar-btn');
      if (txt) {
        txt.textContent = isAr
          ? (offCount > 0 ? `وضع أوفلاين — لديك ${offCount} فصل محفوظ جاهز للقراءة الآن` : 'أنت غير متصل بالإنترنت حالياً (وضع أوفلاين)')
          : (offCount > 0 ? `Offline Mode — ${offCount} saved chapter(s) ready to read` : 'You are currently offline');
      }
      if (btn) {
        btn.textContent = isAr ? `فصولي (${offCount})` : `Offline (${offCount})`;
        btn.classList.toggle('hidden', offCount === 0);
      }
      bar.classList.toggle('hidden', !isOff);
    }

    window.addEventListener('offline', () => {
      updateOfflineModeUI();
      updateAccountHeaderUI();
      updateNotificationBadge();
    });
    window.addEventListener('online', () => {
      updateOfflineModeUI();
      if (!fb.ready) initFirebase();
      showToast(state.lang === 'ar' ? '🌐 عاد الاتصال بالإنترنت' : '🌐 Back online');
    });

    let cloudProfileUid = ''; // يُضبط بعد قراءة ملف المستخدم من السحابة

    async function syncUserCloudProfile() {
      if (!fb.ready || !fb.user || fb.user.isAnonymous) return false;
      if (cloudProfileUid !== fb.user.uid) return false; // لا نكتب فوق السحابة قبل قراءتها
      try {
        await fb.fsMod.setDoc(
          fb.fsMod.doc(fb.db, 'users', fb.user.uid, 'profile', 'data'),
          { library: state.library, customLists: state.customLists, notifications: (state.notifications || []).slice(0, 50), dailyGuess: state.dailyGuess || { streak: 0, bestStreak: 0, wins: 0, history: {} }, watchPartiesHosted: Number(state.watchPartiesHosted || 0), nightOwlUnlocked: Boolean(state.nightOwlUnlocked), airingReminders: state.airingReminders || {}, theories: (state.theories || []).slice(0, 100), arenaWins: state.arenaWins || {}, customMangaBridges: state.customMangaBridges || {}, userProfile: state.userProfile || {}, following: state.following || [], chatLastRead: state.chatLastRead || {}, chatLastReadMsgId: state.chatLastReadMsgId || {}, history: (state.history || []).slice(0, 25), animeHistory: (state.animeHistory || []).slice(0, 25), likedRecs: state.likedRecs || {}, likedComments: state.likedComments || {}, updatedAt: Date.now() },
          { merge: true }
        );
        return true;
      } catch (err) {
        logSiteError('Cloud Profile Sync', (err && (err.code || err.message)) || 'Failed to sync user profile');
        notifySaveFailure('user_cloud', err);
        return false;
      }
    }



    // -----------------------------------------------------------------------
    // 9. TOASTS, THEME, LANGUAGE & NAVIGATION
    // -----------------------------------------------------------------------
    function showToast(msg, type, customMs) {
      const c = document.getElementById('toast-container');
      if (!c) return;
      if (c.children.length >= 3) c.firstElementChild?.remove();
      const text = String(msg === null || msg === undefined ? '' : msg);
      const isLong = text.length > 44;
      const isAr = state.lang === 'ar';
      const duration = Number(customMs) || (isLong || type === 'danger' ? 6800 : 4200);

      const el = document.createElement('div');
      const border = type === 'danger' ? 'border-rose-500/50' : 'border-white/20';
      const dot = type === 'danger' ? 'bg-rose-500' : 'accent-bg';
      el.setAttribute('role', 'status');
      el.className = `pointer-events-auto glass-sheet ${border} rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm font-bold text-white shadow-2xl flex items-start gap-2.5 animate-toast-in w-auto max-w-full cursor-pointer select-none transition-all`;
      el.innerHTML = `
        <span class="w-2 h-2 rounded-full shrink-0 mt-1.5 ${dot}"></span>
        <div class="min-w-0 flex-1 text-start">
          <p class="toast-msg-text leading-relaxed break-words ${isLong ? 'line-clamp-2' : ''}">${escapeHTML(text)}</p>
          ${isLong ? `<span class="toast-expand-hint block text-[10px] font-semibold text-zinc-400 mt-0.5">${isAr ? 'اضغط لعرض النص بالكامل' : 'Tap to read full message'}</span>` : ''}
        </div>
        <button type="button" class="toast-close-btn w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-zinc-300 hover:text-white flex items-center justify-center text-[11px] shrink-0 active:scale-90 transition" aria-label="${isAr ? 'إغلاق' : 'Close'}">✕</button>`;

      let dismissed = false;
      let expanded = false;
      let hideTimer = null;

      const dismiss = () => {
        if (dismissed) return;
        dismissed = true;
        clearTimeout(hideTimer);
        el.style.opacity = '0';
        el.style.transform = 'translateY(-10px) scale(0.97)';
        el.style.transition = 'all 0.22s ease';
        setTimeout(() => el.remove(), 230);
      };

      const startTimer = (ms) => {
        clearTimeout(hideTimer);
        hideTimer = setTimeout(dismiss, ms);
      };

      const closeBtn = el.querySelector('.toast-close-btn');
      if (closeBtn) {
        closeBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          dismiss();
        });
      }

      el.addEventListener('click', () => {
        const msgEl = el.querySelector('.toast-msg-text');
        const hintEl = el.querySelector('.toast-expand-hint');
        if (!expanded) {
          expanded = true;
          clearTimeout(hideTimer);
          if (msgEl) msgEl.classList.remove('line-clamp-2');
          if (hintEl) hintEl.textContent = isAr ? 'مثبّت للقراءة — اضغط ✕ للإغلاق' : 'Pinned — tap ✕ to close';
          el.classList.add('ring-1', 'ring-white/25', 'w-full');
        } else {
          dismiss();
        }
      });

      c.appendChild(el);
      startTimer(duration);
    }

    function setSiteTheme(th) {
      if (!THEMES.includes(th)) return;
      state.theme = th;
      document.body.setAttribute('data-theme', state.theme);
      saveState();
      if (currentView === 'profile') renderProfileView();
      if (!document.getElementById('profile-settings-overlay')?.classList.contains('hidden')) renderProfileSettingsMenu();
    }

    function clearAnimeHistory() {
      state.animeHistory = [];
      saveState(); syncUserCloudProfile();
      if (currentView === 'profile') renderProfileView();
    }

    function clearReadingHistory() {
      state.history = [];
      saveState(); syncUserCloudProfile();
      if (currentView === 'profile') renderProfileView();
    }

    function ownerForceSyncCloud() {
      if (!isCloudOwner()) return;
      syncOwnerCatalogCloud().then((ok) => {
        if (ok) showToast(state.lang === 'ar' ? 'تمت مزامنة الكتالوج مع السحابة بنجاح' : 'Catalog synced to cloud');
      });
    }

    function cycleTheme() {
      const idx = (THEMES.indexOf(state.theme) + 1) % THEMES.length;
      setSiteTheme(THEMES[idx]);
    }

    function updateOwnerQuickBadge() {
      const btn = document.getElementById('hdr-owner-quick-btn');
      const lbl = document.getElementById('hdr-owner-quick-lbl');
      if (!btn) return;
      if (isCloudOwner()) {
        btn.classList.remove('hidden');
        btn.classList.add('flex');
      } else {
        btn.classList.add('hidden');
        btn.classList.remove('flex');
      }
      if (lbl) lbl.textContent = state.lang === 'ar' ? 'المالك' : 'Owner';
      updateOwnerErrorBadge();
    }

    function updateAccountHeaderUI() {
      renderNavMenus();
      updateOwnerQuickBadge();
    }


    function syncAllStaticLabelsLang() {
      const isAr = state.lang === 'ar';
      const setTxt = (id, ar, en) => { const el = document.getElementById(id); if (el) el.textContent = isAr ? ar : en; };
      const setPh = (id, ar, en) => { const el = document.getElementById(id); if (el) el.placeholder = isAr ? ar : en; };
      setTxt('sayro-intro-skip', 'تخطي ✕', 'Skip ✕');
      setTxt('hdr-pwa-install-lbl', 'تثبيت التطبيق', 'Install App');
      setTxt('search-tab-works', 'الأعمال', 'Works');
      setTxt('search-tab-people', 'الأشخاص (@)', 'People (@)');
      setTxt('rdr-chs-sheet-title', 'قائمة الفصول', 'Chapters');
      setPh('rdr-chs-search', 'ابحث برقم أو اسم الفصل...', 'Search chapter number or title...');
      setTxt('rdr-settings-sheet-title', 'إعدادات استوديو القراءة', 'Reading Studio Settings');
      setTxt('rdr-card-vert-lbl', 'ويبتون عمودي', 'Vertical Webtoon');
      setTxt('rdr-card-vert-sub', 'تمرير مستمر ناعم', 'Smooth continuous scroll');
      setTxt('rdr-card-page-lbl', 'صفحة بصفحة', 'Single Page');
      setTxt('rdr-card-page-sub', 'تقليب باللمس أو السحب', 'Tap edges or swipe');
      setTxt('rdr-gap-lbl', 'فواصل الصفحات', 'Page Spacing');
      setTxt('rdr-gap-sub', 'في الوضع العمودي', 'In vertical mode');
      setTxt('rdr-autoscroll-spd-lbl', 'سرعة التمرير التلقائي', 'Auto-Scroll Speed');
      setTxt('rdr-tint-lbl', 'راحة العين (فلتر الورق)', 'Eye Comfort (Paper Tint)');
      setTxt('rdr-sfx-lbl', 'المؤثرات SFX', 'Translate SFX');
      setTxt('ap-cinema-truefs-lbl', 'إخفاء الشريط', 'True Fullscreen');
      setTxt('ap-cinema-rot-lbl', 'تدوير', 'Rotate');
      setTxt('ap-cinema-fit-lbl', 'تمديد', 'Fill');
      setTxt('ap-cinema-exit-lbl', 'خروج', 'Exit');
      setTxt('global-edge-exit-lbl', 'رجوع', 'Back');
      setTxt('notif-title', 'مركز الإشعارات', 'Notifications');
      setTxt('wp-picker-title', '🎬 مشاهدة جماعية (Watch Party)', '🎬 Watch Party');
      setTxt('wp-picker-sub', 'اختر الأنمي والحلقة لمشاهدتها مع أعضاء المجموعة لحظياً', 'Pick an anime & episode to watch live together');
      setTxt('ra-picker-title', '📖 قراءة جماعية (Read-Along)', '📖 Manga Read-Along');
      setTxt('ra-picker-sub', 'اختر المانجا والفصل لتصفح الصفحات لحظياً مع المجموعة', 'Pick a manga & chapter to read in sync');
      setTxt('gp-modal-title', '📊 تصويت السهرة الجماعي', '📊 Group Watch Poll');
      setTxt('gp-modal-sub', 'اختر 2 إلى 4 أنميات للتصويت وتشغيل الفائز بضغطة واحدة', 'Pick 2–4 anime to vote on and launch the winner');
      setTxt('gt-modal-title', '🤝 توافق ذوق المجموعة', '🤝 Group Taste Match');
      setTxt('gt-modal-sub', 'أكثر التصنيفات والأعمال المشتركة بين أعضاء المجموعة', 'Shared genres & favorite works across members');
      setTxt('sch-modal-title', '📅 جدول الإصدارات الأسبوعي', '📅 Weekly Airing Schedule');
      setTxt('sch-modal-sub', 'تابع مواعيد الحلقات والفصول وفعّل التذكير التلقائي', 'Track upcoming releases & set reminders');
      setTxt('lb-modal-title', '🏆 لوحة متصدري سايرو', '🏆 SAYRØ Leaderboard');
      setTxt('lb-modal-sub', 'أعلى نقاط XP • ملوك التحدي اليومي • الأعلى تقييماً', 'Top XP • Daily Guess Streaks • Top Rated');
      setTxt('dg-modal-title', '🎯 تحدي سايرو اليومي — خمّن العمل', '🎯 SAYRØ Daily Guess');
      setTxt('dg-modal-sub', 'خمس محاولات • كل محاولة تكشف الغلاف وتلميحاً جديداً', '5 tries • Each guess reveals cover & a new clue');
      setTxt('tc-modal-title', '✨ بطاقة ذوقي في سايرو', '✨ My SAYRØ Taste Card');
      setTxt('tc-modal-sub', 'جاهزة للحفظ والمشاركة في الستوري وتيك توك', 'Ready to save & share on Stories and TikTok');
      setTxt('tc-ratio-post', 'بوست (4:5)', 'Post (4:5)');
      setTxt('tc-ratio-story', 'ستوري (9:16)', 'Story (9:16)');
      setTxt('tc-loading-lbl', 'جاري تصميم بطاقتك...', 'Designing your card...');
      setTxt('tc-download-lbl', 'حفظ الصورة', 'Save Image');
      setTxt('tc-share-lbl', 'مشاركة الآن', 'Share Now');
      setTxt('pwa-update-lbl', 'تحديث جديد متوفر لسايرو', 'New SAYRØ update available');
      setTxt('pwa-update-btn', 'تحديث الآن', 'Update Now');
      updateOfflineModeUI();
    }

    function applyLanguage() {
      const isAr = state.lang === 'ar';
      document.documentElement.lang = isAr ? 'ar' : 'en';
      document.documentElement.dir = isAr ? 'rtl' : 'ltr';
      const langBtn = document.getElementById('lang-toggle-btn');
      if (langBtn) langBtn.textContent = isAr ? 'EN' : 'عربي';
      const uploadLbl = document.getElementById('hdr-upload-lbl');
      if (uploadLbl) uploadLbl.textContent = t('uploadPdf');
      const rndBtn = document.getElementById('hdr-random-btn');
      if (rndBtn) rndBtn.title = t('randomTitle');
      const searchInp = document.getElementById('instant-search-input');
      if (searchInp) searchInp.placeholder = t('searchPlaceholder');
      if (!document.getElementById('profile-settings-overlay')?.classList.contains('hidden')) renderProfileSettingsMenu();

      syncAllStaticLabelsLang();
      updateOwnerQuickBadge();
      updatePwaInstallUI();
      updateNotificationBadge();
      renderNavMenus();
      renderFooter();
      renderCurrentView();
      updateReaderLabels();
      if (currentDetailId && !document.getElementById('detail-modal').classList.contains('hidden')) {
        const m = getAllManga().find(x => x.id === currentDetailId);
        if (m) renderDetailModal(m);
      }
    }

    function toggleSiteLang() {
      state.lang = state.lang === 'ar' ? 'en' : 'ar';
      detailLangOverride = null;
      saveState();
      applyLanguage();
    }

    function renderAvatarBadge(sizeCls, textCls, customUrl, emoji, bg, fallbackChar) {
      const safeImg = sanitizeURL(customUrl);
      if (safeImg) {
        return `<img src="${escapeHTML(safeImg)}" alt="" class="${sizeCls} rounded-full object-cover ring-1 ring-white/25 shrink-0" />`;
      }
      return `<span class="${sizeCls} rounded-full flex items-center justify-center ${textCls} text-white font-extrabold ring-1 ring-white/25 shrink-0" style="background:${safeHexColor(bg, '#e11d48')}">${escapeHTML(emoji || fallbackChar || '⚡')}</span>`;
    }

    function getBannerStyleCSS(prof) {
      const safeImg = sanitizeURL(prof && prof.bannerUrl);
      if (safeImg) {
        const cssSafe = escapeHTML(safeImg).replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/'/g, '%27').replace(/"/g, '%22').replace(/\\/g, '');
        return `background-image:url('${cssSafe}');background-size:cover;background-position:center;`;
      }
      const preset = PRESET_BANNERS.find(b => b.id === (prof && prof.bannerPreset)) || PRESET_BANNERS[0];
      return `background:${preset.css};`;
    }

    function renderNavMenus() {
      const dock = document.getElementById('ios-floating-dock');
      if (!dock) return;
      const libCount = isVerifiedMember() ? Object.keys(state.library || {}).length : 0;
      const unreadChatCount = getTotalUnreadMessagesCount();
      const u = getActiveUser();
      const prof = state.userProfile || {};
      const avBg = prof.avatarBg || '#e11d48';
      const avText = prof.avatarEmoji || (u ? (u.name || 'U').charAt(0).toUpperCase() : '✨');
      const isProfileActive = currentView === 'profile' || currentView === 'history' || currentView === 'lists';
      const isChatOpen = !document.getElementById('social-hub-overlay')?.classList.contains('hidden');

      dock.innerHTML = `
        <button type="button" onclick="switchView('home')" class="dock-item ${!isChatOpen && currentView === 'home' ? 'active' : ''}" aria-label="${escapeHTML(t('home'))}">
          <svg class="w-[19px] h-[19px]" fill="${!isChatOpen && currentView === 'home' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M3 10.5L12 3l9 7.5V20a1 1 0 01-1 1h-5.5v-6.5h-5V21H4a1 1 0 01-1-1v-9.5z"/></svg>
          <span>${t('home')}</span>
        </button>
        <button type="button" onclick="switchView('anime')" class="dock-item ${!isChatOpen && currentView === 'anime' ? 'active' : ''}" aria-label="${escapeHTML(t('anime'))}">
          <svg class="w-[19px] h-[19px]" fill="${!isChatOpen && currentView === 'anime' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><rect x="2.5" y="4.5" width="19" height="14" rx="2.5"/><path stroke-linecap="round" stroke-linejoin="round" d="M10 9l5 2.5-5 2.5V9zM8 21h8"/></svg>
          <span>${t('anime')}</span>
        </button>
        <button type="button" onclick="switchView('browse')" class="dock-item ${!isChatOpen && currentView === 'browse' ? 'active' : ''}" aria-label="${escapeHTML(t('browse'))}">
          <svg class="w-[19px] h-[19px]" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.8"/><rect x="14" y="3" width="7" height="7" rx="1.8"/><rect x="3" y="14" width="7" height="7" rx="1.8"/><rect x="14" y="14" width="7" height="7" rx="1.8"/></svg>
          <span>${state.lang === 'ar' ? 'القائمة' : 'Browse'}</span>
        </button>
        <button type="button" onclick="openSocialHub('dms')" class="dock-item ${isChatOpen ? 'active' : ''}" aria-label="${state.lang === 'ar' ? 'الشات' : 'Chat'}">
          <span class="relative">
            <svg class="w-[19px] h-[19px]" fill="${isChatOpen ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/></svg>
            ${unreadChatCount > 0 ? `<span class="absolute -top-1.5 -end-2.5 min-w-[16px] h-[16px] px-1 rounded-full accent-bg text-white text-[9px] font-extrabold font-latin flex items-center justify-center shadow-lg ring-2 ring-[#0e1017]">${unreadChatCount > 99 ? '99+' : unreadChatCount}</span>` : ''}
          </span>
          <span>${state.lang === 'ar' ? 'الشات' : 'Chat'}</span>
        </button>
        <button type="button" onclick="switchView('library')" class="dock-item ${!isChatOpen && currentView === 'library' ? 'active' : ''}" aria-label="${escapeHTML(t('library'))}">
          <span class="relative">
            <svg class="w-[19px] h-[19px]" fill="${!isChatOpen && currentView === 'library' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M5 5a2 2 0 012-2h10a2 2 0 012 2v16l-7-3.5L5 21V5z"/></svg>
            ${libCount > 0 ? `<span class="absolute -top-1.5 -end-2.5 min-w-[15px] h-[15px] px-1 rounded-full accent-bg text-white text-[9px] font-extrabold font-latin flex items-center justify-center">${libCount}</span>` : ''}
          </span>
          <span>${t('library')}</span>
        </button>
        <button type="button" onclick="switchView('profile')" class="dock-item ${!isChatOpen && isProfileActive ? 'active' : ''}" aria-label="${escapeHTML(t('profile'))}">
          ${(u || prof.avatarUrl) ? renderAvatarBadge('w-[19px] h-[19px]', 'text-[10px]', prof.avatarUrl, avText, avBg, 'U') : `<svg class="w-[19px] h-[19px]" fill="none" stroke="currentColor" stroke-width="1.9" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`}
          <span class="max-w-[48px] truncate">${u ? escapeHTML(u.name.split(' ')[0]) : t('profile')}</span>
        </button>`;
    }

    function renderFooter() {
      document.getElementById('main-footer').innerHTML =
        `<div class="max-w-7xl mx-auto px-4 sm:px-6 py-10 flex flex-col md:flex-row items-center justify-between gap-6">
          <div class="flex flex-col items-center md:items-start gap-2">
            <div class="brand-isolated">
              <span class="font-latin font-bold text-base tracking-[0.16em] text-zinc-200">SAYR<span class="accent-text">Ø</span></span>
              <span class="w-px h-4 bg-white/15"></span>
              <span dir="rtl" class="font-display text-2xl text-white">سايرو</span>
            </div>
            <p class="text-xs text-zinc-500 text-center md:text-start max-w-md leading-relaxed">${escapeHTML(state.customFooterDesc || t('footerDesc'))}</p>
          </div>
          <div class="flex flex-wrap items-center justify-center gap-4 text-xs text-zinc-400 font-medium">
            <button type="button" onclick="switchView('home')" class="hover:text-white">${t('home')}</button>
            <button type="button" onclick="switchView('browse')" class="hover:text-white">${t('browse')}</button>
            <button type="button" onclick="switchView('library')" class="hover:text-white">${t('library')}</button>
            <button type="button" onclick="shareSayroApp()" class="accent-text hover:underline font-bold">📤 ${state.lang === 'ar' ? 'مشاركة سايرو' : 'Share SAYRØ'}</button>
            <button type="button" onclick="openAboutSayroModal()" class="hover:text-white">✨ ${state.lang === 'ar' ? 'حول التطبيق' : 'About'}</button>
            <button type="button" onclick="openReportIssueModal()" class="hover:text-white">🚩 ${state.lang === 'ar' ? 'إبلاغ عن مشكلة' : 'Report'}</button>
          </div>
          <p class="text-[11px] text-zinc-600 font-latin">© 2026 SAYRØ • v108</p>
        </div>`;
    }

    function switchView(view) {
      if (sayroTourState && sayroTourState.active) closeSayroTourUI(false);
      currentView = view;
      renderNavMenus();
      stopHeroTimer();
      window.scrollTo({ top: 0, behavior: 'smooth' });
      renderCurrentView();
      syncTopLevelHash(view);
      if (['home', 'anime', 'browse', 'library', 'profile'].includes(view)) {
        scheduleTourForScreen(view, 560);
      }
    }

    let deferredRenderAfterSplash = false;
    let _renderViewRaf = null;
    function renderCurrentView(forceImmediate = false) {
      if (!forceImmediate && typeof sayroSplashDismissed !== 'undefined' && !sayroSplashDismissed) {
        deferredRenderAfterSplash = true;
        return;
      }
      const doRender = () => {
        _renderViewRaf = null;
        try {
          const appEl = document.getElementById('app-content');
          if (appEl) {
            appEl.classList.remove('view-enter');
            void appEl.offsetWidth;
            appEl.classList.add('view-enter');
          }
          if (currentView === 'home') renderHomeView();
          else if (currentView === 'anime') renderAnimeView();
          else if (currentView === 'browse') renderBrowseView();
          else if (currentView === 'library') renderLibraryView();
          else if (currentView === 'history') renderHistoryView();
          else if (currentView === 'lists') renderListsView();
          else if (currentView === 'profile') renderProfileView();
        } catch (renderErr) {
          logSiteError('Render View', (renderErr && renderErr.message) || 'View render error');
        }
      };
      if (forceImmediate) {
        if (_renderViewRaf) { cancelAnimationFrame(_renderViewRaf); _renderViewRaf = null; }
        doRender();
        return;
      }
      if (_renderViewRaf) return;
      _renderViewRaf = requestAnimationFrame(doRender);
    }

    // -----------------------------------------------------------------------
    // 10. HOME VIEW — HERO CAROUSEL + NETFLIX-STYLE HORIZONTAL SHELVES
    // -----------------------------------------------------------------------
    function getAnimeArabicSubState(work) {
      if (!work || work.format !== 'anime') return 'unknown';
      if (work.hasArabicSub === false) return 'none';
      if (work.hasArabicSub === true) return 'verified';
      if (state.allAnimeArabicSubDefault === true) return 'verified';
      const eps = (state.animeEpisodes && state.animeEpisodes[work.id]) || [];
      if (eps.some(e => e && (e.subUrl || (Array.isArray(e.servers) && e.servers.some(s => s && !s.isAniSrc && Array.isArray(s.qualities) && s.qualities.some(q => q && q.url)))))) {
        return 'verified';
      }
      return 'unknown';
    }

    function ownerToggleAllAnimeArabicSub() {
      if (!requireOwnerAccess()) return;
      state.allAnimeArabicSubDefault = !state.allAnimeArabicSubDefault;
      saveState();
      scheduleOwnerCatalogSync();
      renderCurrentView();
      if (!document.getElementById('owner-modal')?.classList.contains('hidden')) renderOwnerModal();
      showToast(state.allAnimeArabicSubDefault
        ? (state.lang === 'ar' ? '✅ تم وسم جميع الأنميات بشارة «عربي ✓» للجميع (مع إمكانية استثناء أي عمل يدوياً)' : '✅ Marked all anime as Arabic Subtitled (manual EN exceptions still work)')
        : (state.lang === 'ar' ? '↺ تم إيقاف الوسم التلقائي العام للأنميات' : '↺ Disabled global Arabic Sub tag for anime'));
    }

    function ownerCycleArabicSubFlag(workId) {
      if (!isCloudOwner() || !workId) return;
      const ov = (state.catalogOverrides && state.catalogOverrides[workId]) ? Object.assign({}, state.catalogOverrides[workId]) : {};
      const cur = ov.hasArabicSub;
      if (cur === true) ov.hasArabicSub = false;
      else if (cur === false) delete ov.hasArabicSub;
      else ov.hasArabicSub = true;
      if (!state.catalogOverrides) state.catalogOverrides = {};
      state.catalogOverrides[workId] = ov;
      saveState();
      scheduleOwnerCatalogSync();
      const isAr = state.lang === 'ar';
      const label = ov.hasArabicSub === true
        ? (isAr ? '✅ تم وسم العمل بـ: ترجمة عربية متوفرة للجميع' : '✅ Marked: Arabic Sub Available')
        : (ov.hasArabicSub === false
          ? (isAr ? '🌐 تم وسم العمل بـ: إنجليزية فقط' : '🌐 Marked: English Sub Only')
          : (isAr ? '↺ تم إزالة وسم اللغة' : '↺ Language badge cleared'));
      showToast(label);
      if (currentDetailId === workId && !document.getElementById('detail-modal')?.classList.contains('hidden')) {
        const m = getAllManga().find(x => x.id === workId);
        if (m) renderDetailModal(m);
      }
      if (animePlayer.animeId === workId && !document.getElementById('anime-player-overlay')?.classList.contains('hidden')) {
        renderAnimePlayerChrome();
      }
      if (!document.getElementById('shelf-explorer-overlay')?.classList.contains('hidden')) renderShelfExplorerBody();
      renderCurrentView();
    }

    function mangaCardHTML(manga, isShelf) {
      const inLib = isVerifiedMember() && Boolean(state.library[manga.id]);
      const chCount = manga.realChaptersCount || 0;
      const ratingBadge = manga.sayroCount ? `★ ${manga.sayroAvg}` : `MAL ${manga.malScore}`;
      const popStr = formatCompactCount(manga.globalPop);
      const arSubState = manga.format === 'anime' ? getAnimeArabicSubState(manga) : 'unknown';
      return `
        <div data-arg="${escapeHTML(manga.id)}" onclick="openDetailModal(this.dataset.arg)" class="manga-card ${isShelf ? 'shelf-card' : ''} rounded-xl overflow-hidden cursor-pointer group flex flex-col">
          <div class="cover-wrap relative aspect-[5/7] overflow-hidden bg-[#151722]">
            ${renderCoverMedia(manga)}
            <div class="absolute top-2 start-2 px-2 py-0.5 rounded-md bg-[#0a0b0f]/85 backdrop-blur-sm border border-white/10 text-[10px] font-bold text-amber-400 font-latin">${escapeHTML(ratingBadge)}</div>
            ${arSubState === 'verified' ? `<div class="absolute top-2 end-2 px-1.5 py-0.5 rounded-md bg-emerald-600/90 backdrop-blur-sm border border-emerald-300/35 text-[9.5px] font-extrabold text-white shadow">${state.lang === 'ar' ? 'عربي ✓' : 'AR ✓'}</div>` : (arSubState === 'none' ? `<div class="absolute top-2 end-2 px-1.5 py-0.5 rounded-md bg-zinc-900/85 backdrop-blur-sm border border-white/15 text-[9.5px] font-bold text-zinc-300 font-latin">EN</div>` : '')}
            ${inLib ? '<div class="absolute bottom-2 start-2 w-6 h-6 rounded-md accent-bg flex items-center justify-center text-white shadow"><svg class="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 20 20"><path d="M5 4a2 2 0 012-2h6a2 2 0 012 2v14l-5-2.5L5 18V4z"/></svg></div>' : ''}
            <div data-pop-id="${escapeHTML(manga.id)}" class="${popStr ? '' : 'hidden '}absolute bottom-2 end-2 px-1.5 py-0.5 rounded-md bg-[#0a0b0f]/82 backdrop-blur-sm border border-white/12 text-[9.5px] font-bold text-zinc-200 font-latin">👥 ${escapeHTML(popStr)}</div>
          </div>
          <div class="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-1.5 text-start">
            <div>
              <div class="flex items-center justify-between gap-1 mb-1">
                <span class="text-[10px] font-semibold px-1.5 py-0.5 rounded ${manga.format === 'anime' ? 'bg-violet-500/20 text-violet-300' : 'bg-white/[0.06] text-zinc-300'}">${manga.format === 'anime' ? (state.lang === 'ar' ? 'أنمي' : 'Anime') : (manga.format === 'manhwa' ? (state.lang === 'ar' ? 'مانهوا' : 'Manhwa') : (state.lang === 'ar' ? 'مانجا' : 'Manga'))}</span>
                <span class="text-[10px] font-semibold ${statusColorClass(manga.status)}">${escapeHTML(statusLabel(manga.status))}</span>
              </div>
              <h3 class="text-xs sm:text-sm font-bold text-white truncate">${escapeHTML(loc(manga.title))}</h3>
            </div>
            <div class="flex items-center justify-between text-[10px] text-zinc-500 pt-1.5 border-t border-white/[0.06] font-latin">
              <span class="${chCount > 0 ? 'text-emerald-400 font-semibold' : ''}">${chCount} ${manga.format === 'anime' ? t('episodes') : t('chapters')}</span>
              <span>${escapeHTML(manga.year)}</span>
            </div>
          </div>
        </div>`;
    }

    function renderNetflixShelf(id, title, items, extraHeaderHTML = '', shelfMeta = null) {
      if (!items || !items.length) return '';
      const isAr = state.lang === 'ar';
      const totalCount = (shelfMeta && Number(shelfMeta.totalCount)) || items.length;
      const canExplore = Boolean(id && id !== 'smart');
      const chevPath = isAr ? 'M15 19l-7-7 7-7' : 'M9 5l7 7-7 7';
      return `
        <section class="reveal-section space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex flex-wrap items-center gap-2">
              ${canExplore ? `
                <button type="button" data-shelf-id="${escapeHTML(id)}" onclick="openShelfExplorer(this.dataset.shelfId)" class="shelf-title-trigger group text-start" aria-label="${escapeHTML(isAr ? 'عرض جميع أعمال ' + title : 'View all in ' + title)}">
                  <span class="w-1 h-5 rounded-full accent-bg shrink-0"></span>
                  <span class="text-base sm:text-lg font-extrabold text-white group-hover:text-white transition">${title}</span>
                  <span class="px-2 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[10px] font-extrabold text-zinc-400 group-hover:text-zinc-200 font-latin">${totalCount}</span>
                  <span class="shelf-open-cue inline-flex items-center gap-0.5 text-[11px] font-bold accent-text opacity-85 group-hover:opacity-100">
                    <span class="hidden sm:inline">${isAr ? 'الكل' : 'All'}</span>
                    <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" stroke-width="2.6" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${chevPath}"/></svg>
                  </span>
                </button>
              ` : `
                <h2 class="text-base sm:text-lg font-extrabold text-white flex items-center gap-2.5">
                  <span class="w-1 h-5 rounded-full accent-bg"></span>${title}
                </h2>`}
              ${extraHeaderHTML}
            </div>
            <div class="flex items-center gap-1.5">
              <button type="button" onclick="scrollShelf('${id}', -1)" aria-label="${isAr ? 'تمرير لليمين' : 'Scroll backward'}" class="w-8 h-8 rounded-lg bg-[#12141c] hover:bg-[#181b25] border border-white/10 flex items-center justify-center text-zinc-300 active:scale-90">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
              </button>
              <button type="button" onclick="scrollShelf('${id}', 1)" aria-label="${isAr ? 'تمرير لليسار' : 'Scroll forward'}" class="w-8 h-8 rounded-lg bg-[#12141c] hover:bg-[#181b25] border border-white/10 flex items-center justify-center text-zinc-300 active:scale-90">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg>
              </button>
            </div>
          </div>
          <div id="shelf-${id}" class="shelf-track no-scrollbar">
            ${items.map(m => mangaCardHTML(m, true)).join('')}
          </div>
        </section>`;
    }

    function scrollShelf(id, dir) {
      const el = document.getElementById('shelf-' + id);
      if (!el) return;
      const isRtl = document.documentElement.dir === 'rtl';
      const delta = (isRtl ? -dir : dir) * 420;
      el.scrollBy({ left: delta, behavior: 'smooth' });
    }

    function bindDragShelves() {
      document.querySelectorAll('.shelf-track').forEach(track => {
        let isDown = false, startX = 0, scrollLeft = 0, moved = false;
        track.addEventListener('mousedown', (e) => {
          isDown = true; moved = false;
          track.classList.add('is-dragging');
          startX = e.pageX - track.offsetLeft;
          scrollLeft = track.scrollLeft;
        });
        track.addEventListener('mousemove', (e) => {
          if (!isDown) return;
          const x = e.pageX - track.offsetLeft;
          if (Math.abs(x - startX) > 6) moved = true;
          track.scrollLeft = scrollLeft - (x - startX) * 1.25;
        });
        const stop = () => { isDown = false; track.classList.remove('is-dragging'); };
        track.addEventListener('mouseup', stop);
        track.addEventListener('mouseleave', stop);
        track.addEventListener('click', (e) => { if (moved) { e.preventDefault(); e.stopPropagation(); } }, true);
      });

      if (window.IntersectionObserver) {
        const obs = new IntersectionObserver((entries) => {
          entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('visible'); obs.unobserve(en.target); } });
        }, { threshold: 0.08 });
        document.querySelectorAll('.reveal-section').forEach(s => obs.observe(s));
      } else {
        document.querySelectorAll('.reveal-section').forEach(s => s.classList.add('visible'));
      }
    }

    function setSmartShelfSeed(id) {
      smartShelfSeedId = id;
      // Targeted partial DOM update ONLY for "Because You Liked" shelf (ZERO full re-render!)
      const all = getAllManga();
      const savedWorks = Object.keys(state.library || {}).map(x => all.find(m => m.id === x)).filter(Boolean);
      const seedCandidates = savedWorks.length ? savedWorks.slice(0, 4) : all.slice(0, 4);
      const activeSeed = all.find(m => m.id === smartShelfSeedId) || seedCandidates[0] || all[0];
      const smartSimilar = getSimilarWorks(activeSeed, 10);

      const titleEl = document.getElementById('because-shelf-title');
      if (titleEl) {
        titleEl.innerHTML = `<span class="w-1 h-5 rounded-full accent-bg"></span>${t('becauseYouLiked')} «${escapeHTML(loc(activeSeed.title))}» ${t('youWillLike')}`;
      }
      const pillsEl = document.getElementById('because-seed-pills');
      if (pillsEl) {
        pillsEl.innerHTML = seedCandidates.map(s =>
          `<button type="button" data-arg="${escapeHTML(s.id)}" onclick="setSmartShelfSeed(this.dataset.arg)" class="px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${s.id === activeSeed.id ? 'accent-bg border-transparent text-white' : 'bg-[#12141c] border-white/10 text-zinc-400 hover:text-white'}">${escapeHTML(loc(s.title))}</button>`
        ).join('');
      }
      const trackEl = document.getElementById('shelf-smart');
      if (trackEl) {
        trackEl.innerHTML = smartSimilar.map(m => mangaCardHTML(m, true)).join('');
        trackEl.scrollTo({ left: 0, behavior: 'smooth' });
      }
    }

    function getUserStats() {
      const libVals = Object.values(state.library || {});
      const totalLib = libVals.length;
      const readingCnt = libVals.filter(x => x.status === 'reading').length;
      const completedCnt = libVals.filter(x => x.status === 'completed').length;
      const favCnt = libVals.filter(x => x.status === 'favorite').length;
      const histCnt = (state.history || []).length;
      const ratedCnt = Object.values(state.sayroRatings || {}).filter(r => r && r.userScore).length;
      const wCom = Object.values(state.workComments || {}).reduce((acc, arr) => acc + (arr?.length || 0), 0);
      const cCom = Object.values(state.chapterComments || {}).reduce((acc, arr) => acc + (arr?.length || 0), 0);
      const eCom = Object.values(state.episodeComments || {}).reduce((acc, arr) => acc + (arr?.length || 0), 0);
      const animeWatchCnt = (state.animeHistory || []).length;
      const likesCnt = Object.keys(state.likedComments || {}).length + Object.keys(state.likedRecs || {}).length;
      const guessWins = Number((state.dailyGuess && state.dailyGuess.wins) || 0);
      const xp = totalLib * 12 + completedCnt * 25 + (histCnt + animeWatchCnt) * 18 + ratedCnt * 15 + (wCom + cCom + eCom) * 10 + likesCnt * 3 + guessWins * 30 + Number(state.v100BonusXp || 0);
      let rank = null;
      if (typeof window.getV100RankByXp === "function") {
        const r = window.getV100RankByXp(xp);
        rank = { ar: r.cur.ar, en: r.cur.en, icon: r.cur.icon, minXp: r.cur.minXp, nextXp: r.next ? r.next.minXp : Math.max(5000, xp), isMax: !r.next, tier: r.cur.tier, maxTier: 8, frame: r.cur.frame };
      } else {
        const fbRanks = [
          { tier: 1, minXp: 0, icon: "🌱", ar: "مبتدئ سايرو", en: "SAYRØ Novice", frame: "sayro-rank-frame-1" },
          { tier: 2, minXp: 150, icon: "⚡", ar: "مستكشف", en: "Explorer", frame: "sayro-rank-frame-2" },
          { tier: 3, minXp: 400, icon: "🛡️", ar: "حارس الأرشيف", en: "Archive Guardian", frame: "sayro-rank-frame-3" },
          { tier: 4, minXp: 800, icon: "🔮", ar: "سيد الفصول", en: "Chapter Master", frame: "sayro-rank-frame-4" },
          { tier: 5, minXp: 1400, icon: "🔥", ar: "قائد الساحة", en: "Arena Commander", frame: "sayro-rank-frame-5" },
          { tier: 6, minXp: 2200, icon: "⚔️", ar: "إمبراطور الأنمي", en: "Anime Emperor", frame: "sayro-rank-frame-6" },
          { tier: 7, minXp: 3500, icon: "🌌", ar: "أسطورة كونية", en: "Cosmic Legend", frame: "sayro-rank-frame-7" },
          { tier: 8, minXp: 5000, icon: "👑", ar: "خالد سايرو", en: "SAYRØ Immortal", frame: "sayro-rank-frame-8" }
        ];
        let cur = fbRanks[0], nxt = fbRanks[1];
        for (let i = 0; i < fbRanks.length; i++) { if (xp >= fbRanks[i].minXp) { cur = fbRanks[i]; nxt = fbRanks[i + 1] || null; } }
        rank = { ar: cur.ar, en: cur.en, icon: cur.icon, minXp: cur.minXp, nextXp: nxt ? nxt.minXp : Math.max(5000, xp), isMax: !nxt, tier: cur.tier, maxTier: 8, frame: cur.frame };
      }
      return { totalLib, readingCnt, completedCnt, favCnt, histCnt, ratedCnt, commentsCnt: wCom + cCom, xp, rank };
    }

    function getPersonalizedForYouWorks(all, limit = 14) {
      const weights = {};
      const favGenres = (state.userProfile && state.userProfile.favoriteGenres) || [];
      favGenres.forEach(g => { weights[g] = (weights[g] || 0) + 3.5; });
      Object.entries(state.library || {}).forEach(([id, entry]) => {
        const w = all.find(x => x.id === id);
        if (!w) return;
        const boost = entry.status === 'favorite' ? 3 : 1.8;
        (w.genres || []).forEach(g => { weights[g] = (weights[g] || 0) + boost; });
      });
      Object.entries(state.sayroRatings || {}).forEach(([id, r]) => {
        if (!r || !r.userScore) return;
        const w = all.find(x => x.id === id);
        if (!w) return;
        const delta = r.userScore >= 7 ? (r.userScore - 5) * 0.7 : (r.userScore <= 4 ? -1.5 : 0);
        (w.genres || []).forEach(g => { weights[g] = (weights[g] || 0) + delta; });
      });
      (state.history || []).slice(0, 8).forEach(h => {
        const w = all.find(x => x.id === h.mangaId);
        if (!w) return;
        (w.genres || []).forEach(g => { weights[g] = (weights[g] || 0) + 2; });
      });
      const readOrCompleted = new Set(Object.entries(state.library || {}).filter(([, e]) => e.status === 'completed').map(([id]) => id));
      return all.slice().map(m => {
        let score = (m.pop || 80) * 0.04 + (m.sayroAvg || m.malScore || 8) * 0.3;
        (m.genres || []).forEach(g => { score += (weights[g] || 0); });
        if (readOrCompleted.has(m.id)) score -= 6;
        return { m, score };
      }).sort((a, b) => b.score - a.score).slice(0, limit).map(x => x.m);
    }

    function dailyHashUnit(seedStr) {
      let h = 2166136261;
      for (let i = 0; i < seedStr.length; i++) {
        h ^= seedStr.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return ((h >>> 0) % 10000) / 10000;
    }

    function resolveShelfWorks(shelf, all, opts = {}) {
      const fullList = Boolean(opts && opts.fullList);
      const shownCounts = (opts && opts.shownCounts instanceof Map) ? opts.shownCounts : null;
      const excluded = new Set(shelf.excludedIds || []);
      const pinned = (shelf.pinnedIds || []).map(id => all.find(m => m.id === id)).filter(m => m && !excluded.has(m.id));
      const pinnedSet = new Set(pinned.map(m => m.id));
      const popMetric = (m) => (Number(m.globalPop || 0) > 0 ? Math.log10(m.globalPop) * 16 : Number(m.pop || 75)) + Number(m.sayroAvg || m.malScore || 7.5) * 2.2;
      const scoreMetric = (m) => Number(m.sayroAvg || m.malScore || 0) * 10 + (Number(m.globalPop || 0) > 0 ? Math.log10(m.globalPop) * 1.4 : Number(m.pop || 0) * 0.05);

      let base = [];
      if (shelf.type === 'custom') base = [];
      else if (shelf.type === 'for_you') base = getPersonalizedForYouWorks(all, fullList ? all.length : 48);
      else if (shelf.type === 'popular') base = all.slice().sort((a, b) => popMetric(b) - popMetric(a));
      else if (shelf.type === 'top_sayro') base = all.slice().sort((a, b) => scoreMetric(b) - scoreMetric(a));
      else if (shelf.type === 'manga') base = all.filter(m => m.format === 'manga').sort((a, b) => popMetric(b) - popMetric(a));
      else if (shelf.type === 'manhwa') base = all.filter(m => m.format === 'manhwa').sort((a, b) => popMetric(b) - popMetric(a));
      else if (shelf.type === 'anime') base = all.filter(m => m.format === 'anime').sort((a, b) => popMetric(b) - popMetric(a));
      else if (shelf.type === 'mystery') base = all.filter(m => (m.genres || []).includes('mystery') || (m.genres || []).includes('psychological')).sort((a, b) => popMetric(b) - popMetric(a));
      else if (shelf.type === 'action') base = all.filter(m => (m.genres || []).includes('action') || (m.genres || []).includes('dark_fantasy')).sort((a, b) => popMetric(b) - popMetric(a));
      else if (shelf.type === 'anime_pop') base = all.filter(m => m.format === 'anime').sort((a, b) => popMetric(b) - popMetric(a));
      else if (shelf.type === 'anime_top') base = all.filter(m => m.format === 'anime').sort((a, b) => scoreMetric(b) - scoreMetric(a));
      else if (shelf.type === 'anime_seasons') {
        const fIdx = getFranchiseIndex();
        const multiHeads = [];
        const seenHead = new Set();
        fIdx.groups.forEach(chain => {
          const animeChain = chain.filter(x => x.format === 'anime');
          if (animeChain.length >= 2 && !seenHead.has(animeChain[0].id)) {
            seenHead.add(animeChain[0].id);
            multiHeads.push(animeChain[0]);
          }
        });
        base = multiHeads.sort((a, b) => popMetric(b) - popMetric(a));
      }
      else if (shelf.type === 'anime_action') base = all.filter(m => m.format === 'anime' && ((m.genres || []).includes('action') || (m.genres || []).includes('dark_fantasy') || (m.genres || []).includes('fantasy'))).sort((a, b) => popMetric(b) - popMetric(a));
      else if (shelf.type === 'anime_mystery') base = all.filter(m => m.format === 'anime' && ((m.genres || []).includes('mystery') || (m.genres || []).includes('psychological') || (m.genres || []).includes('scifi') || (m.genres || []).includes('thriller'))).sort((a, b) => popMetric(b) - popMetric(a));
      else if (shelf.type === 'anime_adventure') base = all.filter(m => m.format === 'anime' && ((m.genres || []).includes('adventure') || (m.genres || []).includes('shonen') || (m.genres || []).includes('supernatural'))).sort((a, b) => popMetric(b) - popMetric(a));
      else if (shelf.type === 'anime_drama') base = all.filter(m => m.format === 'anime' && ((m.genres || []).includes('drama') || (m.genres || []).includes('historical') || (m.genres || []).includes('seinen') || (m.genres || []).includes('romance'))).sort((a, b) => popMetric(b) - popMetric(a));
      else base = all.slice();

      const cleaned = base.filter(m => !excluded.has(m.id) && !pinnedSet.has(m.id));
      if (fullList) return pinned.concat(cleaned);

      let ranked = cleaned;
      if (shownCounts && cleaned.length > 6) {
        const dayKey = new Date().toISOString().slice(0, 10);
        const isTopRankingShelf = shelf.type === 'popular' || shelf.type === 'top_sayro' || shelf.type === 'anime_pop' || shelf.type === 'anime_top';
        const jitterWeight = isTopRankingShelf ? 2.4 : 8.5;
        ranked = cleaned.map((m, idx) => {
          const seen = Number(shownCounts.get(m.id) || 0);
          const baseRankScore = Math.max(0, 100 - idx * 0.45);
          const dailyJitter = dailyHashUnit(`${dayKey}|${shelf.id}|${m.id}`) * jitterWeight;
          const dupPenalty = seen * (isTopRankingShelf ? 28 : 52);
          return { m, s: baseRankScore + dailyJitter - dupPenalty };
        }).sort((a, b) => b.s - a.s).map(x => x.m);
      }

      const finalItems = pinned.concat(ranked).slice(0, 26);
      if (shownCounts) {
        finalItems.slice(0, 14).forEach(m => {
          shownCounts.set(m.id, Number(shownCounts.get(m.id) || 0) + 1);
        });
      }
      return finalItems;
    }

    // ---- DEDICATED SMOOTH SHELF EXPLORER CONTROLLER ----
    const shelfExplorerState = {
      shelfId: '',
      title: '',
      items: [],
      query: '',
      sort: 'default',
      onlyArSub: false,
      limit: 48
    };
    let shelfExplorerCloseTimer = null;

    function openShelfExplorer(shelfId) {
      const overlay = document.getElementById('shelf-explorer-overlay');
      if (!overlay || !shelfId) return;
      clearTimeout(shelfExplorerCloseTimer);

      const allRaw = getAllManga();
      let title = '';
      let items = [];
      let isAnimeShelf = false;

      if (shelfId === 'saved') {
        title = t('savedShelf');
        const savedIds = isVerifiedMember() ? Object.keys(state.library || {}) : [];
        items = savedIds.map(id => allRaw.find(m => m.id === id)).filter(Boolean);
      } else {
        const sh = (state.homeShelves || []).find(s => s.id === shelfId);
        if (!sh) return;
        title = loc(sh.title);
        const pool = sh.target === 'anime'
          ? allRaw.filter(m => m.format === 'anime')
          : (homeFormatFilter === 'all' ? allRaw : allRaw.filter(m => m.format === homeFormatFilter));
        items = resolveShelfWorks(sh, pool, { fullList: true });
        isAnimeShelf = sh.target === 'anime' || sh.type === 'anime';
      }

      shelfExplorerState.shelfId = shelfId;
      shelfExplorerState.title = title;
      shelfExplorerState.items = items;
      shelfExplorerState.query = '';
      shelfExplorerState.sort = 'default';
      shelfExplorerState.onlyArSub = false;
      shelfExplorerState.limit = 48;

      const isAr = state.lang === 'ar';
      const isRtlDir = document.documentElement.dir === 'rtl';
      const arrow = isRtlDir ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7';
      const backBtn = document.getElementById('se-back-btn');
      if (backBtn) backBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${arrow}"/></svg><span>${t('back')}</span>`;
      const tEl = document.getElementById('se-title');
      if (tEl) tEl.textContent = title;
      const subEl = document.getElementById('se-subtitle');
      if (subEl) subEl.textContent = isAr
        ? (isAnimeShelf ? 'جميع الأنميات المصنّفة ضمن هذا القسم' : 'جميع الأعمال المصنّفة ضمن هذا القسم')
        : 'All titles curated in this section';

      renderShelfExplorerBody();
      overlay.classList.remove('hidden');
      overlay.scrollTop = 0;
      lockBodyScroll();
      requestAnimationFrame(() => {
        requestAnimationFrame(() => { overlay.classList.add('is-open'); });
      });
    }

    function closeShelfExplorer() {
      const overlay = document.getElementById('shelf-explorer-overlay');
      if (!overlay || overlay.classList.contains('hidden')) return;
      overlay.classList.remove('is-open');
      clearTimeout(shelfExplorerCloseTimer);
      shelfExplorerCloseTimer = setTimeout(() => {
        overlay.classList.add('hidden');
        unlockBodyScrollIfNoneOpen();
      }, 320);
    }

    function setShelfExplorerQuery(v) {
      shelfExplorerState.query = v || '';
      shelfExplorerState.limit = 48;
      renderShelfExplorerGridOnly();
    }

    function setShelfExplorerSort(mode) {
      shelfExplorerState.sort = mode || 'default';
      shelfExplorerState.limit = 48;
      renderShelfExplorerBody();
    }

    function toggleShelfExplorerArOnly() {
      shelfExplorerState.onlyArSub = !shelfExplorerState.onlyArSub;
      shelfExplorerState.limit = 48;
      renderShelfExplorerBody();
    }

    function loadMoreShelfExplorer() {
      shelfExplorerState.limit += 48;
      renderShelfExplorerGridOnly();
    }

    function getFilteredShelfExplorerItems() {
      let list = (shelfExplorerState.items || []).slice();
      if (shelfExplorerState.query.trim()) {
        list = list.filter(m => smartMatches(m, shelfExplorerState.query));
        if (shelfExplorerState.sort === 'default') list = sortSearchMatchesSmart(list, shelfExplorerState.query);
      }
      if (shelfExplorerState.onlyArSub) {
        list = list.filter(m => getAnimeArabicSubState(m) === 'verified');
      }
      if (shelfExplorerState.sort === 'globalPop') {
        list.sort((a, b) => (b.globalPop || 0) - (a.globalPop || 0) || (b.pop || 0) - (a.pop || 0));
      } else if (shelfExplorerState.sort === 'score') {
        list.sort((a, b) => (b.sayroAvg || b.malScore || 0) - (a.sayroAvg || a.malScore || 0));
      } else if (shelfExplorerState.sort === 'year') {
        list.sort((a, b) => (b.year || 0) - (a.year || 0));
      } else if (shelfExplorerState.sort === 'title') {
        list.sort((a, b) => loc(a.title).localeCompare(loc(b.title)));
      }
      return list;
    }

    function renderShelfExplorerGridOnly() {
      const list = getFilteredShelfExplorerItems();
      const cntEl = document.getElementById('se-count');
      if (cntEl) cntEl.textContent = String(list.length);
      const grid = document.getElementById('se-results-grid');
      if (!grid) return;
      const visible = list.slice(0, shelfExplorerState.limit);
      const rem = list.length - visible.length;
      grid.innerHTML = visible.length
        ? visible.map(m => mangaCardHTML(m, false)).join('') + (rem > 0 ? `<div class="col-span-full pt-4 flex justify-center"><button type="button" onclick="loadMoreShelfExplorer()" class="px-6 py-2.5 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-extrabold text-white active:scale-95 transition">${state.lang === 'ar' ? `عرض المزيد (+${Math.min(48, rem)} من أصل ${rem} متبقّي)` : `Load More (+${Math.min(48, rem)} of ${rem} left)`}</button></div>` : '')
        : `<div class="col-span-full surface-panel rounded-2xl p-10 text-center text-xs text-zinc-400">${t('noResults')}</div>`;
    }

    function renderShelfExplorerBody() {
      const body = document.getElementById('shelf-explorer-body');
      if (!body) return;
      const isAr = state.lang === 'ar';
      const hasAnime = (shelfExplorerState.items || []).some(m => m.format === 'anime');
      const sorts = [
        ['default', isAr ? 'الترتيب الافتراضي' : 'Default'],
        ['globalPop', isAr ? '👥 الأكثر جماهيرية' : '👥 Most Popular'],
        ['score', isAr ? '★ الأعلى تقييماً' : '★ Top Rated'],
        ['year', isAr ? '📅 الأحدث' : '📅 Newest'],
        ['title', isAr ? 'أ-ي الاسم' : 'A-Z Title']
      ];
      body.innerHTML = `
        <div class="surface-panel rounded-2xl p-3.5 space-y-3">
          <div class="flex flex-col sm:flex-row gap-2">
            <input id="se-search-inp" type="text" value="${escapeHTML(shelfExplorerState.query)}" oninput="setShelfExplorerQuery(this.value)" placeholder="${escapeHTML(isAr ? 'ابحث داخل هذا القسم...' : 'Search inside this section...')}" class="flex-1 bg-[#0a0b0f] border border-white/10 focus:border-white/25 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none" />
            ${hasAnime ? `<button type="button" onclick="toggleShelfExplorerArOnly()" class="px-3.5 py-2 rounded-xl text-xs font-extrabold border shrink-0 active:scale-95 transition ${shelfExplorerState.onlyArSub ? 'bg-emerald-600 border-transparent text-white shadow' : 'bg-[#0a0b0f] border-white/12 text-emerald-300 hover:border-emerald-400/40'}">🇸🇦 ${isAr ? 'ترجمة عربية مؤكدة ✓' : 'Confirmed AR Sub ✓'}</button>` : ''}
          </div>
          <div class="flex flex-wrap gap-1.5">
            ${sorts.map(([k, lbl]) => `<button type="button" onclick="setShelfExplorerSort('${k}')" class="px-3 py-1.5 rounded-xl text-[11px] font-bold border transition active:scale-95 ${shelfExplorerState.sort === k ? 'accent-bg border-transparent text-white shadow' : 'bg-[#0a0b0f] border-white/10 text-zinc-300 hover:text-white'}">${lbl}</button>`).join('')}
          </div>
        </div>
        <div id="se-results-grid" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-4"></div>`;
      renderShelfExplorerGridOnly();
    }

    function setHomeFormatFilter(fmt) {
      homeFormatFilter = fmt;
      heroIndex = 0;
      renderHomeView();
    }

    function renderHomeView() {
      const allRaw = getAllManga();
      const all = homeFormatFilter === 'all'
        ? allRaw
        : allRaw.filter(m => m.format === homeFormatFilter);
      const heroCfg = state.heroConfig || { visible: true, workIds: [] };
      let heroWorks = (heroCfg.workIds || []).map(id => all.find(m => m.id === id)).filter(Boolean);
      if (!heroWorks.length) heroWorks = all.slice(0, 5);
      if (heroIndex >= heroWorks.length) heroIndex = 0;

      const savedIds = isVerifiedMember() ? Object.keys(state.library || {}) : [];
      const savedWorks = savedIds.map(id => all.find(m => m.id === id)).filter(Boolean);
      const histItems = (state.history || []).slice(0, 10).map(h => ({ h, m: all.find(x => x.id === h.mangaId) })).filter(x => x.m);
      const u = getActiveUser();
      const prof = state.userProfile || {};
      const stats = getUserStats();

      const lastHist = histItems[0];
      const greetingHTML = `
        <div id="home-top-stack">
          <div id="home-greeting-wrap" class="greeting-collapse-wrap ${homeGreetingDismissed ? 'is-collapsed' : ''}">
            <div class="greeting-collapse-inner">
              <section class="surface-panel relative rounded-2xl px-4 py-3.5 pe-11 flex flex-wrap items-center justify-between gap-3">
                <button type="button" onclick="dismissHomeGreeting()" aria-label="Close" class="absolute top-2.5 end-2.5 w-7 h-7 rounded-full bg-white/[0.06] hover:bg-white/[0.15] border border-white/10 text-zinc-400 hover:text-white flex items-center justify-center text-xs active:scale-90 transition">✕</button>
                <div class="flex items-center gap-3 min-w-0">
                  <button type="button" onclick="switchView('profile')" class="w-11 h-11 rounded-2xl shrink-0 overflow-hidden flex items-center justify-center text-lg font-extrabold text-white ring-2 ring-white/15 shadow-lg active:scale-95 ${isOwnerUser() ? 'owner-avatar-ring' : ''}" style="background:${safeHexColor(prof.avatarBg, '#e11d48')}">
                    ${sanitizeURL(prof.avatarUrl) ? `<img src="${safeAttrURL(prof.avatarUrl)}" alt="" class="w-full h-full object-cover" />` : escapeHTML(u ? (prof.avatarEmoji || (u.name || 'U').charAt(0).toUpperCase()) : '✨')}
                  </button>
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <h2 class="text-sm sm:text-base font-extrabold text-white truncate">${u ? `${t('welcomeBack')}، ${escapeHTML(u.name)}` : (state.lang === 'ar' ? 'أهلاً بك في سايرو' : 'Welcome to SAYRØ')}</h2>
                      ${isOwnerUser() ? ownerBadgeHTML() : ''}
                      ${isVerifiedMember() ? `<span class="px-2 py-0.5 rounded-md accent-soft-bg accent-text text-[10px] font-bold">${escapeHTML(stats.rank.icon)} ${escapeHTML(stats.rank[state.lang])}</span>` : ''}
                    </div>
                    <p class="text-[11px] text-zinc-400 truncate mt-0.5">
                      ${isVerifiedMember()
                        ? ((prof.favoriteGenres || []).length
                          ? `${state.lang === 'ar' ? 'ذوقك:' : 'Your taste:'} ${prof.favoriteGenres.slice(0, 4).map(genreLabel).join(' • ')}`
                          : t('favGenresHint'))
                        : (state.lang === 'ar' ? 'سجّل الدخول لحفظ مكتبتك ومفضلتك والانضمام للشات والمشاهدة الجماعية' : 'Sign in to save your library, favorites, and join chats & Watch Parties')}
                    </p>
                  </div>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  ${!isVerifiedMember()
                    ? `<button type="button" onclick="openWelcomeAuthModal({isOnboarding:false})" class="px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-extrabold active:scale-95 shadow">${isAuthenticatedMember() ? (state.lang === 'ar' ? '✉️ تأكيد الحساب' : '✉️ Verify') : (state.lang === 'ar' ? 'تسجيل الدخول' : 'Sign In')}</button>`
                    : (lastHist ? `<button type="button" data-a="${escapeHTML(lastHist.m.id)}" data-b="${escapeHTML(lastHist.h.chapterId)}" onclick="openRealChapter(this.dataset.a, this.dataset.b)" class="px-3 py-1.5 rounded-xl accent-bg text-white text-xs font-bold active:scale-95 truncate max-w-[175px]">▶ ${escapeHTML(loc(lastHist.m.title))} (${lastHist.h.chapterNumber})</button>` : '')}
                </div>
              </section>
            </div>
          </div>

          <!-- Clean Sleek Search Bar (Glides up smoothly when Welcome Banner collapses) -->
          <div class="home-search-pill rounded-2xl p-1.5 flex items-center gap-2">
            <button type="button" onclick="openSearchModal('works')" class="flex-1 flex items-center gap-2.5 px-3 py-2 text-start min-w-0 group">
              <svg class="w-4 h-4 text-zinc-400 group-hover:text-white shrink-0 transition" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path stroke-linecap="round" d="M20 20l-3.5-3.5" /></svg>
              <span class="text-xs sm:text-sm text-zinc-400 group-hover:text-zinc-200 truncate transition">${state.lang === 'ar' ? 'ابحث عن مانجا، مانهوا، أنمي، أو حساب @...' : 'Search manga, manhwa, anime, or @users...'}</span>
            </button>
            <button type="button" onclick="openSearchModal('people')" class="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[11px] font-extrabold text-zinc-200 active:scale-95 shrink-0 flex items-center gap-1 transition">
              <span class="accent-text font-latin">@</span>
              <span>${state.lang === 'ar' ? 'الأشخاص' : 'People'}</span>
            </button>
          </div>
        </div>`;

      const seedCandidates = savedWorks.length ? savedWorks.slice(0, 4) : all.slice(0, 4);
      const activeSeed = all.find(m => m.id === smartShelfSeedId) || seedCandidates[0] || all[0];
      const smartSimilar = activeSeed ? getSimilarWorks(activeSeed, 10) : [];
      const seedPillsHTML = `<div id="because-seed-pills" class="flex flex-wrap items-center gap-1.5">${seedCandidates.map(s =>
        `<button type="button" data-arg="${escapeHTML(s.id)}" onclick="setSmartShelfSeed(this.dataset.arg)" class="px-2.5 py-1 rounded-lg text-[11px] font-bold border transition ${activeSeed && s.id === activeSeed.id ? 'accent-bg border-transparent text-white' : 'bg-[#12141c] border-white/10 text-zinc-400 hover:text-white'}">${escapeHTML(loc(s.title))}</button>`
      ).join('')}</div>`;

      const visibleRecs = (state.recommendations || []).filter(r => !r.hidden)
        .slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.votes || 0) - (a.votes || 0));
      const recsHTML = (state.showCommunityRecs !== false && visibleRecs.length) ? `
        <section class="reveal-section space-y-3">
          <h2 class="text-base sm:text-lg font-extrabold text-white flex items-center gap-2.5"><span class="w-1 h-5 rounded-full accent-bg"></span>${t('communityRecsShelf')}</h2>
          <div class="shelf-track no-scrollbar">
            ${visibleRecs.slice(0, 10).map(rec => {
              const srcM = all.find(m => m.id === rec.sourceId);
              const tgtM = all.find(m => m.id === rec.targetId);
              if (!srcM || !tgtM) return '';
              return `
                <div data-arg="${escapeHTML(tgtM.id)}" onclick="openDetailModal(this.dataset.arg)" class="flex-none w-[285px] sm:w-[320px] surface-panel hover:border-white/20 rounded-xl p-3.5 cursor-pointer space-y-2.5 transition">
                  <div class="flex items-center gap-2.5">
                    <div class="w-10 h-14 rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(srcM)}</div>
                    <span class="accent-text font-bold text-sm">→</span>
                    <div class="w-10 h-14 rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(tgtM)}</div>
                    <div class="min-w-0 flex-1">
                      <p class="text-[10px] text-zinc-400 truncate">${t('becauseYouLiked')} ${escapeHTML(loc(srcM.title))}</p>
                      <h4 class="text-xs font-extrabold text-white truncate">${escapeHTML(loc(tgtM.title))}</h4>
                      <div class="flex items-center gap-2">
                        <button type="button" data-arg="${escapeHTML(rec.id)}" onclick="event.stopPropagation();upvoteRec(this.dataset.arg)" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold border transition active:scale-90 ${isRecLikedByMe(rec) ? 'accent-bg border-transparent text-white' : 'bg-[#0a0b0f] border-white/10 text-amber-400 hover:border-amber-400/40'}">♥ ${rec.votes || 0}</button>
                        ${rec.pinned ? `<span class="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 font-bold">★ ${state.lang === 'ar' ? 'مثبّت' : 'Pinned'}</span>` : ''}
                      </div>
                    </div>
                  </div>
                  <p class="text-[11px] text-zinc-300 line-clamp-2 leading-relaxed">"${escapeHTML(rec.reason)}"</p>
                  <p class="text-[10px] text-zinc-500">— ${escapeHTML(rec.author)}</p>
                </div>`;
            }).join('')}
          </div>
        </section>` : '';

      const continueHTML = histItems.length ? `
        <section class="reveal-section space-y-3">
          <h2 class="text-base sm:text-lg font-extrabold text-white flex items-center gap-2.5"><span class="w-1 h-5 rounded-full accent-bg"></span>${t('continueReading')}</h2>
          <div class="shelf-track no-scrollbar">
            ${histItems.map(({ h, m }) => `
              <div data-a="${escapeHTML(m.id)}" data-b="${escapeHTML(h.chapterId)}" onclick="openRealChapter(this.dataset.a, this.dataset.b)" class="flex-none w-[240px] manga-card rounded-xl p-3 flex items-center gap-3 cursor-pointer">
                <div class="w-12 h-16 rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(m)}</div>
                <div class="min-w-0 flex-1">
                  <h4 class="text-xs font-bold text-white truncate">${escapeHTML(loc(m.title))}</h4>
                  <p class="text-[11px] accent-text font-semibold mt-0.5">${t('chapter')} ${escapeHTML(h.chapterNumber)}</p>
                  <p class="text-[10px] text-zinc-500 font-latin mt-0.5">${t('page')} ${h.page || 1} / ${h.totalPages || 1}</p>
                </div>
              </div>`).join('')}
          </div>
        </section>` : '';

      const isRtl = document.documentElement.dir === 'rtl';
      const heroTransform = isRtl ? heroIndex * 100 : -heroIndex * 100;

      const heroHTML = (heroCfg.visible !== false && heroWorks.length) ? `
          <section id="hero-viewport" class="hero-viewport relative rounded-2xl border border-white/[0.08] bg-[#12141c]">
            <div id="hero-track" class="hero-track" style="transform: translateX(${heroTransform}%);">
              ${heroWorks.map(m => {
                const bgUrl = sanitizeURL(m.bannerUrl || m.coverUrl);
                const inLib = isVerifiedMember() && Boolean(state.library[m.id]);
                return `
                  <div class="hero-slide py-6 px-4 sm:py-9 sm:px-14 pb-12 sm:pb-12 flex items-center">
                    <img data-banner-id="${escapeHTML(m.id)}" src="${escapeHTML(bgUrl)}" alt="" style="${bgUrl ? '' : 'display:none'}" class="absolute inset-0 w-full h-full object-cover opacity-30 scale-105 blur-[10px] brightness-50 pointer-events-none" />
                    <div class="absolute inset-0 bg-gradient-to-t from-[#0a0b0f] via-[#0a0b0f]/75 to-[#0a0b0f]/40 pointer-events-none"></div>
                    <div class="relative z-10 w-full max-w-full flex flex-col md:flex-row items-center md:items-center justify-between gap-5 sm:gap-8">
                      <div data-arg="${escapeHTML(m.id)}" onclick="openDetailModal(this.dataset.arg)" class="w-[128px] sm:w-[152px] md:w-[196px] aspect-[2/3] shrink-0 rounded-xl overflow-hidden border border-white/15 shadow-2xl cursor-pointer md:order-2">
                        ${renderCoverMedia(m)}
                      </div>
                      <div class="hero-text-col flex-1 space-y-2.5 sm:space-y-3 text-center md:text-start px-1 sm:px-0 md:order-1">
                        <div class="flex flex-wrap items-center justify-center md:justify-start gap-1.5 sm:gap-2">
                          <span class="px-2.5 py-0.5 rounded-md accent-soft-bg accent-text border border-white/10 text-[11px] font-bold">${t('featured')}</span>
                          <span class="px-2.5 py-0.5 rounded-md bg-white/[0.08] text-amber-400 text-[11px] font-bold font-latin">★ ${m.sayroCount ? m.sayroAvg : m.malScore}</span>
                          <span class="px-2.5 py-0.5 rounded-md bg-white/[0.08] ${statusColorClass(m.status)} text-[11px] font-semibold">${escapeHTML(statusLabel(m.status))}</span>
                          <span class="px-2.5 py-0.5 rounded-md bg-white/[0.08] text-zinc-200 text-[11px] font-semibold">${m.year}</span>
                        </div>
                        <h1 class="font-display text-2xl sm:text-4xl md:text-5xl text-white tracking-wide leading-tight">${escapeHTML(loc(m.title))}</h1>
                        <p class="text-xs sm:text-sm text-zinc-200 leading-relaxed max-w-xl mx-auto md:mx-0 line-clamp-3">${escapeHTML(loc(m.synopsis))}</p>
                        <div class="flex flex-wrap items-center justify-center md:justify-start gap-2.5 pt-1.5">
                          <button type="button" data-arg="${escapeHTML(m.id)}" onclick="openDetailModal(this.dataset.arg)" class="px-4 sm:px-5 py-2.5 rounded-xl accent-bg text-white text-xs sm:text-sm font-bold active:scale-95">${t('startReading')}</button>
                          <button type="button" data-hero-lib-btn="${escapeHTML(m.id)}" data-arg="${escapeHTML(m.id)}" onclick="toggleLibraryQuick(this.dataset.arg)" class="px-4 py-2.5 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/10 text-white text-xs sm:text-sm font-semibold active:scale-95">${inLib ? t('inLibrary') : t('addLibrary')}</button>
                        </div>
                      </div>
                    </div>
                  </div>`;
              }).join('')}
            </div>
            <button type="button" onclick="prevHero()" aria-label="الشريحة السابقة / Previous slide" class="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-xl bg-[#0a0b0f]/75 hover:bg-[#181b25] border border-white/10 items-center justify-center text-white"><svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg></button>
            <button type="button" onclick="nextHero()" aria-label="الشريحة التالية / Next slide" class="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-xl bg-[#0a0b0f]/75 hover:bg-[#181b25] border border-white/10 items-center justify-center text-white"><svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg></button>
            <div class="absolute bottom-3 left-0 right-0 z-20 flex items-center justify-center gap-1.5">
              ${heroWorks.map((_, i) => `<button type="button" data-hero-dot="${i}" onclick="goHero(${i})" class="h-1.5 rounded-full transition-all ${i === heroIndex ? 'w-8 accent-bg' : 'w-2 bg-white/25 hover:bg-white/50'}"></button>`).join('')}
            </div>
          </section>` : '';

      const smartBecauseHTML = (state.showSmartBecauseShelf !== false && activeSeed && smartSimilar.length) ? `
          <section class="reveal-section space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2.5">
                <h2 id="because-shelf-title" class="text-base sm:text-lg font-extrabold text-white flex items-center gap-2.5">
                  <span class="w-1 h-5 rounded-full accent-bg"></span>${t('becauseYouLiked')} «${escapeHTML(loc(activeSeed.title))}» ${t('youWillLike')}
                </h2>
                ${seedPillsHTML}
              </div>
              <div class="flex items-center gap-1.5">
                <button type="button" onclick="scrollShelf('smart', -1)" class="w-8 h-8 rounded-lg bg-[#12141c] hover:bg-[#181b25] border border-white/10 flex items-center justify-center text-zinc-300 active:scale-90"><svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg></button>
                <button type="button" onclick="scrollShelf('smart', 1)" class="w-8 h-8 rounded-lg bg-[#12141c] hover:bg-[#181b25] border border-white/10 flex items-center justify-center text-zinc-300 active:scale-90"><svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg></button>
              </div>
            </div>
            <div id="shelf-smart" class="shelf-track no-scrollbar">${smartSimilar.map(m => mangaCardHTML(m, true)).join('')}</div>
          </section>` : '';

      const homeShownCounts = new Map();
      const dynamicShelvesHTML = (state.homeShelves || [])
        .filter(sh => sh.visible !== false && (sh.target || 'home') === 'home')
        .map(sh => {
          const fullCnt = resolveShelfWorks(sh, all, { fullList: true }).length;
          const items = resolveShelfWorks(sh, all, { shownCounts: homeShownCounts });
          return renderNetflixShelf(sh.id, escapeHTML(loc(sh.title)), items, '', { totalCount: fullCnt });
        }).join('');

      const formatSwitcherHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="inline-flex items-center p-1 rounded-2xl bg-[#12141c] border border-white/[0.08] gap-1">
            ${[
              ['all', state.lang === 'ar' ? 'الكل' : 'All'],
              ['manga', state.lang === 'ar' ? 'مانجا' : 'Manga'],
              ['manhwa', state.lang === 'ar' ? 'مانهوا' : 'Manhwa']
            ].map(([k, lbl]) => `
              <button type="button" onclick="setHomeFormatFilter('${k}')" class="px-4 py-1.5 rounded-xl text-xs font-extrabold transition active:scale-95 ${homeFormatFilter === k ? 'accent-bg text-white shadow' : 'text-zinc-400 hover:text-white'}">${lbl}</button>
            `).join('')}
          </div>
          <span class="text-[11px] text-zinc-500 font-semibold">${homeFormatFilter === 'all' ? (state.lang === 'ar' ? 'عرض جميع الأعمال' : 'Showing all works') : `${all.length} ${t('works')}`}</span>
        </div>`;

      document.getElementById('app-content').innerHTML = `
        <div class="space-y-7">
          ${greetingHTML}
          ${formatSwitcherHTML}
          ${heroHTML}
          ${(!state.homeWidgetsConfig || state.homeWidgetsConfig.showDailyGuess !== false) ? renderDailyGuessHomeCardHTML() : ''}
          ${(!state.homeWidgetsConfig || state.homeWidgetsConfig.showCommunityStrip !== false) ? renderHomeQuickCommunityStripHTML() : ''}
          ${continueHTML}
          ${savedWorks.length ? renderNetflixShelf('saved', t('savedShelf'), savedWorks) : ''}
          ${smartBecauseHTML}
          ${dynamicShelvesHTML}
          ${recsHTML}
        </div>`;

      bindHeroSwipe();
      bindDragShelves();
      startHeroTimer();
      scheduleHomeGreetingAutoHide();
    }

    function dismissHomeGreeting() {
      homeGreetingDismissed = true;
      clearTimeout(homeGreetingTimer);
      const wrap = document.getElementById('home-greeting-wrap');
      if (wrap) wrap.classList.add('is-collapsed');
    }

    function scheduleHomeGreetingAutoHide() {
      clearTimeout(homeGreetingTimer);
      if (homeGreetingDismissed) return;
      homeGreetingTimer = setTimeout(() => {
        if (currentView === 'home' && !homeGreetingDismissed) {
          dismissHomeGreeting();
        }
      }, 6500);
    }

    function renderAnimeView() {
      const allAnime = getAllManga().filter(m => m.format === 'anime');
      const spotlight = allAnime.slice().sort((a, b) => (b.pop || 0) - (a.pop || 0)).slice(0, 5);
      if (heroIndex >= spotlight.length) heroIndex = 0;

      const animeHist = (state.animeHistory || []).slice(0, 10)
        .map(h => ({ h, a: allAnime.find(x => x.id === h.animeId) })).filter(x => x.a);
      const multiSeason = allAnime.filter(a => a.prevSeasonId || a.nextSeasonId).slice(0, 24);
      const actionAnime = allAnime.filter(a => (a.genres || []).includes('action') || (a.genres || []).includes('dark_fantasy')).sort((a, b) => (b.pop || 0) - (a.pop || 0)).slice(0, 24);
      const mysteryAnime = allAnime.filter(a => (a.genres || []).includes('mystery') || (a.genres || []).includes('psychological') || (a.genres || []).includes('scifi')).sort((a, b) => (b.pop || 0) - (a.pop || 0)).slice(0, 24);
      const popularAnime = allAnime.slice().sort((a, b) => (b.pop || 0) - (a.pop || 0)).slice(0, 24);

      const isRtl = document.documentElement.dir === 'rtl';
      const heroTransform = isRtl ? heroIndex * 100 : -heroIndex * 100;

      const heroHTML = spotlight.length ? `
        <section id="hero-viewport" class="hero-viewport relative rounded-2xl border border-white/[0.08] bg-[#12141c]">
          <div id="hero-track" class="hero-track" style="transform: translateX(${heroTransform}%);">
            ${spotlight.map(a => {
              const bgUrl = sanitizeURL(a.bannerUrl || a.coverUrl);
              const inLib = isVerifiedMember() && Boolean(state.library[a.id]);
              const eps = getEffectiveAnimeEpisodes(a);
              return `
                <div class="hero-slide py-6 px-4 sm:py-9 sm:px-14 pb-12 sm:pb-12 flex items-center">
                  <img data-banner-id="${escapeHTML(a.id)}" src="${escapeHTML(bgUrl)}" alt="" style="${bgUrl ? '' : 'display:none'}" class="absolute inset-0 w-full h-full object-cover opacity-30 scale-105 blur-[10px] brightness-50 pointer-events-none" />
                  <div class="absolute inset-0 bg-gradient-to-t from-[#0a0b0f] via-[#0a0b0f]/75 to-[#0a0b0f]/40 pointer-events-none"></div>
                  <div class="relative z-10 w-full max-w-full flex flex-col md:flex-row items-center justify-between gap-5 sm:gap-8">
                    <div data-arg="${escapeHTML(a.id)}" onclick="openDetailModal(this.dataset.arg)" class="w-[128px] sm:w-[152px] md:w-[196px] aspect-[2/3] shrink-0 rounded-xl overflow-hidden border border-white/15 shadow-2xl cursor-pointer md:order-2">
                      ${renderCoverMedia(a)}
                    </div>
                    <div class="hero-text-col flex-1 space-y-2.5 sm:space-y-3 text-center md:text-start px-1 sm:px-0 md:order-1">
                      <div class="flex flex-wrap items-center justify-center md:justify-start gap-1.5 sm:gap-2">
                        <span class="px-2.5 py-0.5 rounded-md bg-violet-500/20 text-violet-300 border border-violet-500/30 text-[11px] font-bold">🎬 ${t('animeSpotlight')}</span>
                        ${a.seasonLabel ? `<span class="px-2.5 py-0.5 rounded-md bg-white/[0.08] text-zinc-200 text-[11px] font-bold">${escapeHTML(loc(a.seasonLabel))}</span>` : ''}
                        <span class="px-2.5 py-0.5 rounded-md bg-white/[0.08] text-amber-400 text-[11px] font-bold font-latin">★ ${a.sayroCount ? a.sayroAvg : a.malScore}</span>
                        <span class="px-2.5 py-0.5 rounded-md bg-white/[0.08] text-zinc-200 text-[11px] font-semibold">${a.year}</span>
                      </div>
                      <h1 class="font-display text-2xl sm:text-4xl md:text-5xl text-white tracking-wide leading-tight">${escapeHTML(loc(a.title))}</h1>
                      <p class="text-xs sm:text-sm text-zinc-200 leading-relaxed max-w-xl mx-auto md:mx-0 line-clamp-3">${escapeHTML(loc(a.synopsis))}</p>
                      <div class="flex flex-wrap items-center justify-center md:justify-start gap-2.5 pt-1.5">
                        ${eps.length ? `<button type="button" data-a="${escapeHTML(a.id)}" data-b="${escapeHTML(eps[0].id)}" onclick="openAnimePlayer(this.dataset.a, this.dataset.b)" class="px-5 py-2.5 rounded-xl accent-bg text-white text-xs sm:text-sm font-bold active:scale-95">▶ ${t('watch')} (${t('episode')} ${eps[0].number})</button>` : `<button type="button" data-arg="${escapeHTML(a.id)}" onclick="openDetailModal(this.dataset.arg)" class="px-5 py-2.5 rounded-xl accent-bg text-white text-xs sm:text-sm font-bold active:scale-95">${t('details')}</button>`}
                        <button type="button" data-hero-lib-btn="${escapeHTML(a.id)}" data-arg="${escapeHTML(a.id)}" onclick="toggleLibraryQuick(this.dataset.arg)" class="px-4 py-2.5 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/10 text-white text-xs sm:text-sm font-semibold active:scale-95">${inLib ? t('inLibrary') : t('addLibrary')}</button>
                      </div>
                    </div>
                  </div>
                </div>`;
            }).join('')}
          </div>
          <button type="button" onclick="prevHero()" aria-label="الشريحة السابقة / Previous slide" class="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-xl bg-[#0a0b0f]/75 hover:bg-[#181b25] border border-white/10 items-center justify-center text-white"><svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg></button>
          <button type="button" onclick="nextHero()" aria-label="الشريحة التالية / Next slide" class="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-9 h-9 rounded-xl bg-[#0a0b0f]/75 hover:bg-[#181b25] border border-white/10 items-center justify-center text-white"><svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg></button>
          <div class="absolute bottom-3 left-0 right-0 z-20 flex items-center justify-center gap-1.5">
            ${spotlight.map((_, i) => `<button type="button" data-hero-dot="${i}" onclick="goHero(${i})" class="h-1.5 rounded-full transition-all ${i === heroIndex ? 'w-8 accent-bg' : 'w-2 bg-white/25 hover:bg-white/50'}"></button>`).join('')}
          </div>
        </section>` : '';

      const continueWatchHTML = animeHist.length ? `
        <section class="reveal-section space-y-3">
          <h2 class="text-base sm:text-lg font-extrabold text-white flex items-center gap-2.5"><span class="w-1 h-5 rounded-full accent-bg"></span>${t('continueWatching')}</h2>
          <div class="shelf-track no-scrollbar">
            ${animeHist.map(({ h, a }) => {
              const pct = h.duration ? Math.min(100, Math.round(((h.currentTime || 0) / h.duration) * 100)) : 0;
              return `
                <div data-a="${escapeHTML(a.id)}" data-b="${escapeHTML(h.episodeId)}" onclick="openAnimePlayer(this.dataset.a, this.dataset.b)" class="flex-none w-[255px] manga-card rounded-xl p-3 flex items-center gap-3 cursor-pointer">
                  <div class="w-12 h-16 rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(a)}</div>
                  <div class="min-w-0 flex-1 space-y-1">
                    <h4 class="text-xs font-bold text-white truncate">${escapeHTML(loc(a.title))}</h4>
                    <p class="text-[11px] accent-text font-semibold truncate">${t('episode')} ${escapeHTML(h.episodeNumber)}${h.episodeTitle ? ' — ' + escapeHTML(h.episodeTitle) : ''}</p>
                    <div class="h-1.5 rounded-full bg-white/10 overflow-hidden"><div class="h-full accent-bg" style="width:${pct}%"></div></div>
                  </div>
                </div>`;
            }).join('')}
          </div>
        </section>` : '';

      const animeShownCounts = new Map();
      const animeDynamicShelvesHTML = (state.homeShelves || [])
        .filter(sh => sh.visible !== false && sh.target === 'anime')
        .map(sh => {
          const fullCnt = resolveShelfWorks(sh, allAnime, { fullList: true }).length;
          const items = resolveShelfWorks(sh, allAnime, { shownCounts: animeShownCounts });
          return renderNetflixShelf(sh.id, escapeHTML(loc(sh.title)), items, '', { totalCount: fullCnt });
        }).join('');

      document.getElementById('app-content').innerHTML = `
        <div class="space-y-7">
          <div class="home-search-pill rounded-2xl p-1.5 flex items-center gap-2">
            <button type="button" onclick="openSearchModal('works')" class="flex-1 flex items-center gap-2.5 px-3 py-2 text-start min-w-0 group">
              <svg class="w-4 h-4 text-zinc-400 group-hover:text-white shrink-0 transition" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path stroke-linecap="round" d="M20 20l-3.5-3.5" /></svg>
              <span class="text-xs sm:text-sm text-zinc-400 group-hover:text-zinc-200 truncate transition">${state.lang === 'ar' ? 'ابحث عن أنمي، مانجا، مانهوا، أو حساب @...' : 'Search anime, manga, manhwa, or @users...'}</span>
            </button>
            <button type="button" onclick="openSearchModal('people')" class="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-[11px] font-extrabold text-zinc-200 active:scale-95 shrink-0 flex items-center gap-1 transition">
              <span class="accent-text font-latin">@</span>
              <span>${state.lang === 'ar' ? 'الأشخاص' : 'People'}</span>
            </button>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 class="text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2.5"><span class="w-1.5 h-6 rounded-full accent-bg"></span>🎬 ${t('anime')} — SAYRØ</h1>
              <p class="text-xs text-zinc-400 mt-0.5">${state.lang === 'ar' ? 'مشغل داخلي متطور، تعدد السيرفرات والجودات، وربط تلقائي بين المواسم والأجزاء.' : 'Pro internal player, multi-server & quality support, and linked seasons.'}</p>
            </div>
            ${(ownerUnlocked || isCloudOwner()) ? `<button type="button" onclick="openOwnerAnimeEpisodes();" class="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 text-amber-300 text-xs font-extrabold">👑 + ${t('ownerTabAnimeEps')}</button>` : ''}
          </div>
          ${heroHTML}
          ${continueWatchHTML}
          ${animeDynamicShelvesHTML}
        </div>`;

      bindHeroSwipe();
      bindDragShelves();
      startHeroTimer();
    }

    function updateHeroTrackPosition() {
      const track = document.getElementById('hero-track');
      if (!track) return;
      const isRtl = document.documentElement.dir === 'rtl';
      track.style.transform = `translateX(${isRtl ? heroIndex * 100 : -heroIndex * 100}%)`;
      document.querySelectorAll('[data-hero-dot]').forEach(dot => {
        const active = Number(dot.dataset.heroDot) === heroIndex;
        dot.className = `h-1.5 rounded-full transition-all ${active ? 'w-8 accent-bg' : 'w-2 bg-white/25 hover:bg-white/50'}`;
      });
    }
    // ZERO page re-render: only transform #hero-track and update dots!
    function nextHero() {
      const count = document.querySelectorAll('#hero-track .hero-slide').length || 5;
      heroIndex = (heroIndex + 1) % count;
      updateHeroTrackPosition();
    }
    function prevHero() {
      const count = document.querySelectorAll('#hero-track .hero-slide').length || 5;
      heroIndex = (heroIndex - 1 + count) % count;
      updateHeroTrackPosition();
    }
    function goHero(i) { heroIndex = i; updateHeroTrackPosition(); }
    function stopHeroTimer() { if (heroTimer) { clearInterval(heroTimer); heroTimer = null; } }
    function startHeroTimer() {
      stopHeroTimer();
      heroTimer = setInterval(() => { if (!heroPaused && (currentView === 'home' || currentView === 'anime')) nextHero(); }, 6500);
    }

    function bindHeroSwipe() {
      const vp = document.getElementById('hero-viewport');
      const track = document.getElementById('hero-track');
      if (!vp || !track) return;
      vp.addEventListener('mouseenter', () => { heroPaused = true; });
      vp.addEventListener('mouseleave', () => { heroPaused = false; heroDragStartX = null; track.classList.remove('dragging'); });

      const start = (x) => { heroPaused = true; heroDragStartX = x; heroDragDeltaX = 0; track.classList.add('dragging'); };
      const move = (x) => {
        if (heroDragStartX === null) return;
        heroDragDeltaX = x - heroDragStartX;
        const isRtl = document.documentElement.dir === 'rtl';
        const base = isRtl ? heroIndex * 100 : -heroIndex * 100;
        const pct = (heroDragDeltaX / Math.max(1, vp.clientWidth)) * 100;
        track.style.transform = `translateX(${base + pct}%)`;
      };
      const end = () => {
        if (heroDragStartX === null) return;
        track.classList.remove('dragging');
        const isRtl = document.documentElement.dir === 'rtl';
        if (heroDragDeltaX > 55) isRtl ? nextHero() : prevHero();
        else if (heroDragDeltaX < -55) isRtl ? prevHero() : nextHero();
        else updateHeroTrackPosition();
        heroDragStartX = null; heroPaused = false;
      };

      vp.addEventListener('touchstart', e => start(e.touches[0].clientX), { passive: true });
      vp.addEventListener('touchmove', e => move(e.touches[0].clientX), { passive: true });
      vp.addEventListener('touchend', end);
      vp.addEventListener('mousedown', e => { if (!e.target.closest('button')) start(e.clientX); });
      vp.addEventListener('mousemove', e => move(e.clientX));
      vp.addEventListener('mouseup', end);
    }

    function toggleLibraryQuick(id) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لإضافة الأعمال إلى مكتبتك ومفضلتك.', 'Sign in with a verified account to add works to your library and favorites.')) return;
      if (state.library[id]) delete state.library[id];
      else state.library[id] = { status: 'reading', addedAt: Date.now() };
      saveState(); syncUserCloudProfile(); syncPublicUserRecord(); renderNavMenus();
      // Targeted in-place button text update (ZERO full page re-render!)
      document.querySelectorAll(`[data-hero-lib-btn="${id}"]`).forEach(btn => {
        btn.textContent = state.library[id] ? t('inLibrary') : t('addLibrary');
      });
      showToast(state.library[id] ? t('inLibrary') : t('delete'));
    }

    // -----------------------------------------------------------------------
    // 11. ADVANCED BROWSE, LIBRARY, HISTORY, LISTS & INSTANT SEARCH
    // -----------------------------------------------------------------------
    function renderBrowseView() {
      const isAr = state.lang === 'ar';
      const allWorks = getAllManga();
      const cntAnime = allWorks.filter(w => w.format === 'anime').length;
      const cntManga = allWorks.filter(w => w.format === 'manga').length;
      const cntManhwa = allWorks.filter(w => w.format === 'manhwa').length;
      const activeCount = (filterState.query.trim() ? 1 : 0)
        + (filterState.format !== 'all' ? 1 : 0)
        + (filterState.status !== 'all' ? 1 : 0)
        + (filterState.hasChapters ? 1 : 0)
        + (filterState.onlyArSub ? 1 : 0)
        + filterState.includeGenres.length
        + filterState.excludeGenres.length;
      const availLabel = filterState.format === 'anime'
        ? (isAr ? 'متاح بحلقات للمشاهدة فقط' : 'Watchable Episodes Only')
        : (filterState.format === 'manga' || filterState.format === 'manhwa'
          ? (isAr ? 'متاح بفصول للقراءة فقط' : 'Readable Chapters Only')
          : (isAr ? 'متاح للمشاهدة أو القراءة فقط (بحلقات/فصول)' : 'Available to Watch or Read Only'));

      document.getElementById('app-content').innerHTML = `
        <div class="space-y-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 class="text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2.5"><span class="w-1.5 h-6 rounded-full accent-bg"></span>${t('browse')}</h1>
              <p class="text-xs text-zinc-400 mt-1">${t('browseHint')}</p>
            </div>
            ${activeCount > 0 ? `<button type="button" onclick="resetFilters()" class="px-3.5 py-2 rounded-full bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-xs font-extrabold text-rose-200 active:scale-95 transition">✕ ${t('resetFilters')} (${activeCount})</button>` : ''}
          </div>
          <div class="obsidian-capsule rounded-3xl p-4 space-y-3.5">
            <!-- Instant One-Tap Format Pills (All / Anime Only / Manga Only / Manhwa Only) -->
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
              ${[
                ['all', isAr ? `🌐 الكل (${allWorks.length})` : `🌐 All (${allWorks.length})`],
                ['anime', isAr ? `🎬 أنمي فقط (${cntAnime})` : `🎬 Anime Only (${cntAnime})`],
                ['manga', isAr ? `🇯🇵 مانجا فقط (${cntManga})` : `🇯🇵 Manga Only (${cntManga})`],
                ['manhwa', isAr ? `🇰🇷 مانهوا فقط (${cntManhwa})` : `🇰🇷 Manhwa Only (${cntManhwa})`]
              ].map(([fk, lbl]) => `
                <button type="button" onclick="sayroHaptic(6);onBrowseFilter('format', '${fk}')" class="py-2.5 px-3 rounded-2xl text-xs font-extrabold border transition active:scale-[0.97] ${filterState.format === fk ? 'accent-bg border-transparent text-white shadow-lg' : 'bg-[#0a0b0f] border-white/10 text-zinc-300 hover:border-white/25 hover:text-white'}">${lbl}</button>`).join('')}
            </div>

            <!-- Search + Status + Sort -->
            <div class="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <div class="md:col-span-6 relative flex items-center">
                <input id="browse-query" type="text" value="${escapeHTML(filterState.query)}" oninput="onBrowseQuery(this.value)" placeholder="${escapeHTML(t('searchPlaceholder'))}" class="w-full bg-[#0a0b0f] border border-white/10 rounded-2xl ps-3.5 pe-9 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-white/25" />
                ${filterState.query ? `<button type="button" onclick="onBrowseQuery('');document.getElementById('browse-query').value='';" aria-label="Clear" class="absolute end-2.5 w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-zinc-300 text-[11px] flex items-center justify-center">✕</button>` : ''}
              </div>
              <select onchange="onBrowseFilter('status', this.value)" class="md:col-span-3 bg-[#0a0b0f] border border-white/10 rounded-2xl px-3 py-2.5 text-xs font-bold text-white">
                <option value="all"${filterState.status === 'all' ? ' selected' : ''}>${t('statusLbl')}: ${t('all')}</option>
                <option value="ongoing"${filterState.status === 'ongoing' ? ' selected' : ''}>${isAr ? 'مستمر' : 'Ongoing'}</option>
                <option value="completed"${filterState.status === 'completed' ? ' selected' : ''}>${isAr ? 'مكتمل' : 'Completed'}</option>
                <option value="hiatus"${filterState.status === 'hiatus' ? ' selected' : ''}>${isAr ? 'متوقف' : 'Hiatus'}</option>
              </select>
              <select onchange="onBrowseFilter('sort', this.value)" class="md:col-span-3 bg-[#0a0b0f] border border-white/10 rounded-2xl px-3 py-2.5 text-xs font-bold text-white">
                <option value="popular"${filterState.sort === 'popular' ? ' selected' : ''}>${t('sortPopular')}</option>
                <option value="globalPop"${filterState.sort === 'globalPop' ? ' selected' : ''}>${isAr ? '👥 الأكثر جماهيرية عالمياً' : '👥 Global Members'}</option>
                <option value="sayro"${filterState.sort === 'sayro' ? ' selected' : ''}>${t('sortSayro')}</option>
                <option value="mal"${filterState.sort === 'mal' ? ' selected' : ''}>${t('sortMal')}</option>
                <option value="year"${filterState.sort === 'year' ? ' selected' : ''}>${t('sortYear')}</option>
                <option value="title"${filterState.sort === 'title' ? ' selected' : ''}>${t('sortTitle')}</option>
              </select>
            </div>

            <!-- Clear Descriptive Availability Toggles (Replaces cryptic "فصل" button!) -->
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" onclick="sayroHaptic(6);onBrowseFilter('hasChapters', ${!filterState.hasChapters})" class="px-3.5 py-2 rounded-2xl border text-xs font-extrabold flex items-center gap-2 active:scale-95 transition ${filterState.hasChapters ? 'accent-bg border-transparent text-white shadow' : 'bg-[#0a0b0f] border-white/10 text-zinc-300 hover:border-white/25'}">
                <span>${filterState.hasChapters ? '✓' : '○'}</span>
                <span>${escapeHTML(availLabel)}</span>
              </button>
              ${(filterState.format === 'all' || filterState.format === 'anime') ? `
                <button type="button" onclick="sayroHaptic(6);onBrowseFilter('onlyArSub', ${!filterState.onlyArSub})" class="px-3.5 py-2 rounded-2xl border text-xs font-extrabold flex items-center gap-2 active:scale-95 transition ${filterState.onlyArSub ? 'bg-emerald-600 border-transparent text-white shadow' : 'bg-[#0a0b0f] border-white/10 text-emerald-300 hover:border-emerald-400/40'}">
                  <span>🇸🇦</span>
                  <span>${isAr ? 'ترجمة عربية مؤكدة ✓' : 'Arabic Sub Verified ✓'}</span>
                </button>` : ''}
            </div>

            <div class="flex flex-wrap gap-1.5 pt-2.5 border-t border-white/[0.06]">
              ${GENRES.map(g => {
                const cls = filterState.includeGenres.includes(g.key) ? 'include shadow' : (filterState.excludeGenres.includes(g.key) ? 'exclude' : 'bg-[#0a0b0f] text-zinc-300 border-white/10 hover:bg-[#181b25] hover:text-white');
                const sym = filterState.includeGenres.includes(g.key) ? '✓ ' : (filterState.excludeGenres.includes(g.key) ? '✕ ' : '');
                return `<button type="button" onclick="sayroHaptic(6);cycleGenre('${g.key}')" class="genre-pill px-3 py-1.5 rounded-full border text-[11px] font-bold active:scale-95 ${cls}">${sym}${escapeHTML(g[state.lang])}</button>`;
              }).join('')}
            </div>
          </div>
          <div id="browse-results-meta" class="text-xs text-zinc-400 font-bold px-1"></div>
          <div id="browse-results-grid" class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-4"></div>
        </div>`;
      renderBrowseResults();
    }

    let browseRenderLimit = 40;
    function loadMoreBrowseResults() { browseRenderLimit += 40; renderBrowseResults(); }
    function onBrowseQuery(v) { filterState.query = v; browseRenderLimit = 40; renderBrowseResults(); }
    function onBrowseFilter(k, v) {
      filterState[k] = v;
      if (k === 'format' && v !== 'all' && v !== 'anime') filterState.onlyArSub = false;
      browseRenderLimit = 40;
      renderBrowseView();
    }
    function cycleGenre(key) {
      if (filterState.includeGenres.includes(key)) {
        filterState.includeGenres = filterState.includeGenres.filter(x => x !== key);
        filterState.excludeGenres.push(key);
      } else if (filterState.excludeGenres.includes(key)) {
        filterState.excludeGenres = filterState.excludeGenres.filter(x => x !== key);
      } else {
        filterState.includeGenres.push(key);
      }
      renderBrowseView();
    }
    function resetFilters() {
      Object.assign(filterState, { query: '', format: 'all', status: 'all', hasChapters: false, onlyArSub: false, sort: 'popular', includeGenres: [], excludeGenres: [] });
      renderBrowseView();
    }

    function renderBrowseResults() {
      let list = getAllManga().filter(m => {
        if (!smartMatches(m, filterState.query)) return false;
        if (filterState.format !== 'all' && m.format !== filterState.format) return false;
        if (filterState.status !== 'all' && m.status !== filterState.status) return false;
        if (filterState.hasChapters && !m.realChaptersCount) return false;
        if (filterState.onlyArSub && getAnimeArabicSubState(m) !== 'verified') return false;
        if (filterState.includeGenres.length && !filterState.includeGenres.every(g => m.genres.includes(g))) return false;
        if (filterState.excludeGenres.length && !filterState.excludeGenres.every(g => !m.genres.includes(g))) return false;
        return true;
      });
      if (filterState.sort === 'popular') {
        if (filterState.query && filterState.query.trim()) list = sortSearchMatchesSmart(list, filterState.query);
        else list.sort((a, b) => b.pop - a.pop);
      }
      else if (filterState.sort === 'globalPop') list.sort((a, b) => (b.globalPop || 0) - (a.globalPop || 0) || (b.pop || 0) - (a.pop || 0));
      else if (filterState.sort === 'sayro') list.sort((a, b) => (b.sayroAvg || 0) - (a.sayroAvg || 0));
      else if (filterState.sort === 'mal') list.sort((a, b) => (b.malScore || 0) - (a.malScore || 0));
      else if (filterState.sort === 'year') list.sort((a, b) => (b.year || 0) - (a.year || 0));
      else if (filterState.sort === 'title') list.sort((a, b) => loc(a.title).localeCompare(loc(b.title)));

      const meta = document.getElementById('browse-results-meta');
      const grid = document.getElementById('browse-results-grid');
      if (meta) meta.textContent = `${t('resultsFound')} ${list.length} ${t('works')}`;
      if (!grid) return;
      const visibleList = list.slice(0, browseRenderLimit);
      const remaining = list.length - visibleList.length;
      grid.innerHTML = list.length
        ? visibleList.map(m => mangaCardHTML(m, false)).join('') + (remaining > 0 ? `<div class="col-span-full pt-3 flex justify-center"><button type="button" onclick="loadMoreBrowseResults()" class="px-6 py-2.5 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/15 text-xs sm:text-sm font-extrabold text-white active:scale-95 transition">${state.lang === 'ar' ? `عرض المزيد (+${Math.min(40, remaining)} من أصل ${remaining} متبقّي)` : `Load More (+${Math.min(40, remaining)} of ${remaining} left)`}</button></div>` : '')
        : `<div class="col-span-full surface-panel rounded-2xl p-10 text-center space-y-3"><p class="text-sm font-bold text-white">${t('noResults')}</p><button type="button" onclick="resetFilters()" class="px-4 py-2 rounded-xl accent-bg text-white text-xs font-bold">${t('resetFilters')}</button></div>`;
    }

    function renderLibraryView() {
      const isAr = state.lang === 'ar';
      if (!isVerifiedMember()) {
        const isUnverified = isAuthenticatedMember();
        document.getElementById('app-content').innerHTML = `
          <div class="max-w-lg mx-auto py-8 sm:py-14">
            <div class="surface-panel rounded-3xl p-6 sm:p-8 text-center space-y-5 shadow-2xl">
              <div class="w-16 h-16 mx-auto rounded-2xl accent-soft-bg border border-white/15 flex items-center justify-center text-3xl">📚</div>
              <div class="space-y-2">
                <h1 class="text-xl sm:text-2xl font-extrabold text-white">${t('myLibrary')}</h1>
                <p class="text-xs sm:text-sm text-zinc-300 leading-relaxed">${isUnverified
                  ? (isAr ? 'أكّد بريدك الإلكتروني أولاً لفتح مكتبتك ومفضلتك وحفظ الفصول أوفلاين ومزامنتها سحابياً.' : 'Verify your email first to unlock your library, favorites, and offline chapters.')
                  : (isAr ? 'سجّل الدخول بحساب موثّق لإضافة أعمالك المفضلة، تتبّع قراءتك ومشاهدتك، وحفظ الفصول أوفلاين عبر جميع أجهزتك.' : 'Sign in with a verified account to save favorites, track reading & watching, and sync across all your devices.')}</p>
              </div>
              ${isUnverified ? `
                <div class="grid grid-cols-2 gap-2.5">
                  <button type="button" onclick="sendAccountVerificationEmail()" class="py-3 px-4 rounded-2xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs sm:text-sm font-extrabold active:scale-95">✉️ ${isAr ? 'إرسال رابط التأكيد' : 'Send Verification'}</button>
                  <button type="button" onclick="refreshEmailVerificationStatus()" class="py-3 px-4 rounded-2xl accent-bg text-white text-xs sm:text-sm font-extrabold active:scale-95">🔄 ${isAr ? 'تحقّق الآن' : 'Check Now'}</button>
                </div>` : `
                ${renderOAuthButtonsHTML()}
                <button type="button" onclick="openWelcomeAuthModal({isOnboarding:false,reasonAr:'سجّل الدخول لحفظ مكتبتك ومفضلتك ومزامنتها.',reasonEn:'Sign in to save and sync your library.'})" class="w-full py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-bold text-zinc-300 hover:text-white transition">✉️ ${isAr ? 'أو الدخول بالبريد الإلكتروني' : 'Or sign in with Email'}</button>`}
            </div>
          </div>`;
        return;
      }
      const all = getAllManga();
      const offList = Object.values(state.offlineChapters || {}).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
      const offCount = offList.length;
      const libMap = state.library || {};
      const libIdsAll = Object.keys(libMap).filter(id => all.some(m => m.id === id));
      const cntBySt = (st) => libIdsAll.filter(id => libMap[id] && libMap[id].status === st).length;
      const map = {
        all: `${t('all')} (${libIdsAll.length})`,
        reading: `${getLibraryStatusLabel('reading', 'mixed', false)} (${cntBySt('reading')})`,
        plan: `${getLibraryStatusLabel('plan', 'mixed', false)} (${cntBySt('plan')})`,
        completed: `${t('completed')} (${cntBySt('completed')})`,
        favorite: `${t('favorite')} (${cntBySt('favorite')})`,
        offline: `${isAr ? '⬇️ أوفلاين' : '⬇️ Offline'} (${offCount})`
      };
      const libQ = (librarySearchQuery || '').trim();
      const entries = libIdsAll
        .filter(id => libraryFilter === 'all' || libMap[id].status === libraryFilter)
        .map(id => all.find(m => m.id === id)).filter(Boolean)
        .filter(m => !libQ || smartMatches(m, libQ));

      let contentHTML = '';
      if (libraryFilter === 'offline') {
        const totalKB = offList.reduce((s, x) => s + Number(x.sizeKB || 0), 0);
        const fmtSize = (kb) => kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.round(kb)} KB`;
        const totalLbl = fmtSize(totalKB);
        const byManga = new Map();
        offList.forEach(oc => {
          if (!byManga.has(oc.mangaId)) byManga.set(oc.mangaId, []);
          byManga.get(oc.mangaId).push(oc);
        });
        const groupedWorks = Array.from(byManga.entries()).map(([mId, chs]) => {
          chs.sort((a, b) => Number(a.number) - Number(b.number));
          const kb = chs.reduce((s, x) => s + Number(x.sizeKB || 0), 0);
          return { mangaId: mId, work: all.find(x => x.id === mId) || null, chapters: chs, totalKB: kb };
        }).sort((a, b) => b.totalKB - a.totalKB);

        contentHTML = groupedWorks.length ? `
          <div class="obsidian-capsule rounded-3xl p-4 space-y-3 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex items-center gap-2.5 min-w-0">
                <span class="w-9 h-9 rounded-2xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-base shrink-0">✈️</span>
                <div class="min-w-0">
                  <p class="text-sm font-extrabold text-white truncate">${isAr ? 'مدير التخزين أوفلاين' : 'Offline Storage Manager'}</p>
                  <p class="text-[11px] text-emerald-300 font-bold mt-0.5">${isAr ? `${groupedWorks.length} عمل • ${offCount} فصل محفوظ • الإجمالي ${totalLbl}` : `${groupedWorks.length} titles • ${offCount} chapters • Total ${totalLbl}`}</p>
                </div>
              </div>
              ${pendingOfflineClearAll ? `
                <div class="inline-flex items-center gap-1.5 bg-rose-500/15 border border-rose-500/40 rounded-full px-2.5 py-1 animate-modal-in">
                  <span class="text-rose-200 font-bold text-[11px]">${isAr ? 'حذف الكل؟' : 'Clear all?'}</span>
                  <button type="button" onclick="clearAllOfflineChapters()" class="px-2.5 py-0.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-extrabold text-[11px]">${isAr ? 'نعم' : 'Yes'}</button>
                  <button type="button" onclick="setOfflineClearAllConfirm(false)" class="px-2 py-0.5 rounded-full bg-white/10 text-zinc-200 font-bold text-[11px]">${isAr ? 'إلغاء' : 'No'}</button>
                </div>` : `
                <button type="button" onclick="setOfflineClearAllConfirm(true)" class="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-extrabold active:scale-95">🗑️ ${isAr ? 'تفريغ الكل' : 'Clear All'}</button>`}
            </div>
            <div class="h-2 rounded-full bg-white/[0.07] overflow-hidden flex gap-0.5">
              ${groupedWorks.map((g, gi) => {
                const pct = Math.max(4, Math.round((g.totalKB / Math.max(1, totalKB)) * 100));
                const colors = ['bg-emerald-400', 'bg-sky-400', 'bg-violet-400', 'bg-amber-400', 'bg-rose-400'];
                return `<div class="${colors[gi % colors.length]} h-full" style="width:${pct}%" title="${escapeHTML(g.work ? loc(g.work.title) : g.mangaId)} (${fmtSize(g.totalKB)})"></div>`;
              }).join('')}
            </div>
          </div>

          <div class="space-y-3">
            ${groupedWorks.map(g => {
              const w = g.work;
              const isExpanded = Boolean(expandedOfflineMangaIds[g.mangaId]);
              const isConfirmDel = pendingOfflineDelMangaId === g.mangaId;
              const histM = (state.history || []).find(h => h.mangaId === g.mangaId);
              const resumeCh = (histM && g.chapters.find(c => c.chapterId === histM.chapterId)) || g.chapters[0];
              const pctShare = Math.min(100, Math.round((g.totalKB / Math.max(1, totalKB)) * 100));
              return `
                <div class="surface-panel rounded-2xl overflow-hidden border-white/[0.09]">
                  <div class="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div data-a="${escapeHTML(g.mangaId)}" data-b="${escapeHTML(resumeCh.chapterId)}" onclick="openRealChapter(this.dataset.a, this.dataset.b)" class="flex items-center gap-3 min-w-0 flex-1 cursor-pointer">
                      ${w ? `<div class="w-12 h-16 rounded-xl overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(w)}</div>` : '<div class="w-12 h-16 rounded-xl bg-[#181b25] flex items-center justify-center shrink-0">📖</div>'}
                      <div class="min-w-0 flex-1 space-y-1">
                        <h4 class="text-sm font-extrabold text-white truncate">${escapeHTML(w ? loc(w.title) : g.mangaId)}</h4>
                        <div class="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                          <span class="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 font-extrabold font-latin">✓ ${g.chapters.length} ${t('chapters')}</span>
                          <span class="px-2 py-0.5 rounded-full bg-white/[0.06] text-zinc-300 font-bold font-latin">${fmtSize(g.totalKB)} (${pctShare}%)</span>
                        </div>
                      </div>
                    </div>
                    <div class="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button type="button" data-a="${escapeHTML(g.mangaId)}" data-b="${escapeHTML(resumeCh.chapterId)}" onclick="openRealChapter(this.dataset.a, this.dataset.b)" class="px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-extrabold active:scale-95">▶ ${histM && resumeCh.chapterId === histM.chapterId ? (isAr ? `أكمل (${resumeCh.number})` : `Resume (${resumeCh.number})`) : (isAr ? `اقرأ (${resumeCh.number})` : `Read (${resumeCh.number})`)}</button>
                      <button type="button" data-arg="${escapeHTML(g.mangaId)}" onclick="toggleOfflineMangaExpand(this.dataset.arg)" class="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 text-xs font-bold active:scale-95">${isExpanded ? (isAr ? 'إخفاء الفصول ▴' : 'Hide ▴') : (isAr ? `الفصول (${g.chapters.length}) ▾` : `Chapters (${g.chapters.length}) ▾`)}</button>
                      ${isConfirmDel ? `
                        <div class="inline-flex items-center gap-1 bg-rose-500/15 border border-rose-500/40 rounded-xl px-2 py-1 text-[11px] animate-modal-in">
                          <span class="text-rose-200 font-bold">${isAr ? 'حذف الكل؟' : 'Delete?'}</span>
                          <button type="button" data-arg="${escapeHTML(g.mangaId)}" onclick="removeOfflineManga(this.dataset.arg)" class="px-2 py-0.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-extrabold">${isAr ? 'نعم' : 'Yes'}</button>
                          <button type="button" onclick="cancelRemoveOfflineManga()" class="px-1.5 py-0.5 rounded-lg bg-white/10 text-zinc-200 font-bold">${isAr ? 'لا' : 'No'}</button>
                        </div>` : `
                        <button type="button" data-arg="${escapeHTML(g.mangaId)}" onclick="requestRemoveOfflineManga(this.dataset.arg)" title="${isAr ? 'حذف جميع فصول هذا العمل من الأوفلاين' : 'Delete all offline chapters for this manga'}" class="px-2.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-extrabold active:scale-95">🗑️</button>`}
                    </div>
                  </div>
                  ${isExpanded ? `
                    <div class="border-t border-white/[0.07] bg-[#0a0b0f]/75 p-3 grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto">
                      ${g.chapters.map(oc => `
                        <div class="p-2.5 rounded-xl bg-[#12151f] border border-white/[0.07] flex items-center justify-between gap-2">
                          <button type="button" data-a="${escapeHTML(oc.mangaId)}" data-b="${escapeHTML(oc.chapterId)}" onclick="openRealChapter(this.dataset.a, this.dataset.b)" class="flex-1 min-w-0 text-start">
                            <p class="text-xs font-extrabold text-white truncate">${t('chapter')} ${escapeHTML(oc.number)}${oc.title ? ' — ' + escapeHTML(oc.title) : ''}</p>
                            <p class="text-[10px] text-emerald-400 font-latin">${oc.pagesCount || 0} ${t('page')} • ${fmtSize(oc.sizeKB || 0)}</p>
                          </button>
                          <button type="button" data-arg="${escapeHTML(oc.chapterId)}" onclick="removeOfflineChapter(this.dataset.arg)" class="w-7 h-7 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-bold flex items-center justify-center shrink-0">✕</button>
                        </div>`).join('')}
                    </div>` : ''}
                </div>`;
            }).join('')}
          </div>` : `
          <div class="surface-panel rounded-2xl p-12 text-center space-y-3">
            <div class="w-14 h-14 mx-auto rounded-3xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-2xl">✈️</div>
            <p class="text-sm font-extrabold text-white">${isAr ? 'لا توجد فصول محفوظة أوفلاين بعد' : 'No offline chapters saved yet'}</p>
            <p class="text-xs text-zinc-400 max-w-xs mx-auto">${isAr ? 'افتح أي مانجا أو مانهوا واضغط زر ⬇️ بجانب أي فصل لحفظه وقراءته لاحقاً حتى بدون إنترنت.' : 'Open any manga or manhwa and tap ⬇️ next to any chapter to save it for offline reading.'}</p>
          </div>`;
      } else {
        contentHTML = entries.length
          ? `<div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">${entries.map(m => mangaCardHTML(m, false)).join('')}</div>`
          : `<div class="surface-panel rounded-2xl p-12 text-center space-y-3"><p class="text-sm font-bold text-white">${t('emptyLibrary')}</p><button type="button" onclick="switchView('browse')" class="px-5 py-2.5 rounded-xl accent-bg text-white text-xs font-bold">${t('browse')}</button></div>`;
      }

      document.getElementById('app-content').innerHTML = `
        <div class="space-y-5">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h1 class="text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2.5"><span class="w-1.5 h-6 rounded-full accent-bg"></span>${t('myLibrary')}</h1>
            <div class="flex flex-wrap gap-1.5">${Object.keys(map).map(k => `<button type="button" onclick="sayroHaptic(6);setLibraryFilter('${k}')" class="px-3 py-1.5 rounded-full text-[11px] font-extrabold border transition active:scale-95 ${libraryFilter === k ? 'accent-bg border-transparent text-white shadow' : 'bg-[#12141c] border-white/10 text-zinc-300 hover:text-white'}">${map[k]}</button>`).join('')}</div>
          </div>
          ${libraryFilter !== 'offline' && libIdsAll.length > 4 ? `
            <div class="relative flex items-center">
              <input id="lib-search-inp" type="text" value="${escapeHTML(librarySearchQuery)}" oninput="setLibrarySearchQuery(this.value)" placeholder="${escapeHTML(isAr ? 'ابحث داخل مكتبتك...' : 'Search inside your library...')}" class="w-full bg-[#12141c] border border-white/10 focus:border-white/25 rounded-2xl ps-4 pe-9 py-2.5 text-xs sm:text-sm text-white placeholder-zinc-500 focus:outline-none" />
              ${librarySearchQuery ? `<button type="button" onclick="setLibrarySearchQuery('')" aria-label="Clear" class="absolute end-2.5 w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-zinc-300 text-[11px] flex items-center justify-center">✕</button>` : ''}
            </div>` : ''}
          ${contentHTML}
        </div>`;
    }
    let librarySearchQuery = '';
    function setLibrarySearchQuery(v) {
      librarySearchQuery = v || '';
      renderLibraryView();
      const inp = document.getElementById('lib-search-inp');
      if (inp) { inp.focus(); try { inp.setSelectionRange(inp.value.length, inp.value.length); } catch {} }
    }
    function setLibraryFilter(f) { libraryFilter = f; renderLibraryView(); }

    function renderHistoryView() {
      const all = getAllManga();
      document.getElementById('app-content').innerHTML = `
        <div class="space-y-6">
          <div class="flex items-center justify-between">
            <h1 class="text-xl sm:text-2xl font-extrabold text-white">${t('history')}</h1>
            ${(state.history || []).length ? `<button type="button" onclick="clearHistory()" class="px-3.5 py-2 rounded-xl bg-rose-500/15 text-rose-300 text-xs font-bold">${t('clearHistory')}</button>` : ''}
          </div>
          ${(state.history || []).length ? `<div class="space-y-2.5">${state.history.map(h => {
            const m = all.find(x => x.id === h.mangaId);
            if (!m) return '';
            return `<div data-a="${escapeHTML(m.id)}" data-b="${escapeHTML(h.chapterId)}" onclick="openRealChapter(this.dataset.a, this.dataset.b)" class="manga-card rounded-xl p-3 flex items-center justify-between gap-4 cursor-pointer">
              <div class="flex items-center gap-3 min-w-0"><div class="w-11 h-16 rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(m)}</div><div class="min-w-0"><h3 class="text-sm font-bold text-white truncate">${escapeHTML(loc(m.title))}</h3><p class="text-xs accent-text font-semibold">${t('chapter')} ${escapeHTML(h.chapterNumber)} • ${t('page')} ${h.page || 1}/${h.totalPages || 1}</p></div></div>
              <span class="px-3 py-1.5 rounded-lg bg-[#181b25] text-xs font-bold text-white shrink-0">${t('read')}</span></div>`;
          }).join('')}</div>` : `<div class="surface-panel rounded-2xl p-12 text-center text-sm text-zinc-400">${t('emptyHistory')}</div>`}
        </div>`;
    }
    function clearHistory() { state.history = []; saveState(); renderHistoryView(); }

    function renderListsView() {
      if (!isVerifiedMember()) {
        renderLibraryView();
        return;
      }
      const all = getAllManga();
      document.getElementById('app-content').innerHTML = `
        <div class="space-y-6">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h1 class="text-xl sm:text-2xl font-extrabold text-white">${t('customLists')}</h1>
            <div class="flex gap-2">
              <input id="new-list-name" type="text" placeholder="${escapeHTML(t('newListPlaceholder'))}" class="bg-[#12141c] border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white focus:outline-none" />
              <button type="button" onclick="createCustomList()" class="px-4 py-2 rounded-xl accent-bg text-white text-xs font-bold shrink-0">+ ${t('create')}</button>
            </div>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            ${(state.customLists || []).map(list => `
              <div class="surface-panel rounded-2xl p-5 space-y-4">
                <div class="flex items-center justify-between"><div><h3 class="text-base font-extrabold text-white">${escapeHTML(list.name)}</h3><span class="text-xs text-zinc-400">${list.items.length} ${t('works')}</span></div><button type="button" data-arg="${escapeHTML(list.id)}" onclick="deleteCustomList(this.dataset.arg)" class="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 text-xs font-bold">${t('delete')}</button></div>
                <div class="grid grid-cols-3 gap-2.5">${list.items.length ? list.items.map(id => {
                  const m = all.find(x => x.id === id);
                  if (!m) return '';
                  return `<div data-arg="${escapeHTML(m.id)}" onclick="openDetailModal(this.dataset.arg)" class="cursor-pointer"><div class="aspect-[5/7] rounded-lg overflow-hidden border border-white/10">${renderCoverMedia(m)}</div><p class="text-[11px] font-bold text-zinc-200 truncate mt-1 text-center">${escapeHTML(loc(m.title))}</p></div>`;
                }).join('') : '<p class="col-span-3 text-xs text-zinc-500 py-4 text-center">—</p>'}</div>
              </div>`).join('')}
          </div>
        </div>`;
    }
    function createCustomList() {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لإنشاء قوائمك المخصصة.', 'Sign in with a verified account to create custom lists.')) return;
      const el = document.getElementById('new-list-name');
      const name = el ? el.value.trim() : '';
      if (!name) return;
      state.customLists.unshift({ id: 'list-' + Date.now(), name, items: [] });
      saveState(); syncUserCloudProfile(); renderListsView();
    }
    function deleteCustomList(id) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لإدارة قوائمك.', 'Sign in with a verified account to manage lists.')) return;
      state.customLists = state.customLists.filter(l => l.id !== id);
      saveState(); syncUserCloudProfile(); renderListsView();
    }

    function setSearchTab(tab) {
      searchModalTab = tab;
      const tw = document.getElementById('search-tab-works');
      const tp = document.getElementById('search-tab-people');
      if (tw) tw.className = `px-3 py-1 rounded-lg text-xs font-extrabold ${tab === 'works' ? 'accent-bg text-white' : 'text-zinc-400 hover:text-white'}`;
      if (tp) tp.className = `px-3 py-1 rounded-lg text-xs font-extrabold ${tab === 'people' ? 'accent-bg text-white' : 'text-zinc-400 hover:text-white'}`;
      const inp = document.getElementById('instant-search-input');
      if (inp) {
        inp.placeholder = tab === 'people'
          ? (state.lang === 'ar' ? 'ابحث باليوزر نيم (مثال: @rayan) أو الاسم...' : 'Search by @username or display name...')
          : t('searchPlaceholder');
      }
      renderInstantSearch();
    }
    function openSearchModal(initialTab = 'works') {
      document.getElementById('search-modal').classList.remove('hidden');
      const inp = document.getElementById('instant-search-input');
      inp.value = '';
      const tw = document.getElementById('search-tab-works');
      const tp = document.getElementById('search-tab-people');
      if (tw) tw.textContent = state.lang === 'ar' ? 'الأعمال' : 'Works';
      if (tp) tp.textContent = state.lang === 'ar' ? 'الأشخاص (@)' : 'People (@)';
      setSearchTab(initialTab === 'people' ? 'people' : 'works');
      setTimeout(() => inp.focus(), 40);
    }
    function closeSearchModal() { document.getElementById('search-modal').classList.add('hidden'); }
    function renderInstantSearch(fromCloudResult = false) {
      const q = (document.getElementById('instant-search-input').value || '').trim();
      const box = document.getElementById('instant-search-results');
      if (searchModalTab === 'people') {
        const rawQ = q.replace(/^@+/, '').trim();
        const cleanQ = rawQ.toLowerCase();
        const qAr = normalizeArabic(rawQ);
        const qHandle = normalizeUsername(q);
        if (rawQ.length < 2) {
          box.innerHTML = `<p class="text-center text-xs text-zinc-400 py-8">${state.lang === 'ar' ? 'اكتب اسم الشخص أو اليوزر نيم (@) للبحث (حرفين على الأقل)...' : 'Type a name or @username to search (at least 2 characters)...'}</p>`;
          return;
        }
        if (!fromCloudResult && qHandle.length >= 2) {
          clearTimeout(peopleSearchDebounceTimer);
          peopleSearchDebounceTimer = setTimeout(() => { searchPublicUsersInCloud(qHandle); }, 280);
        }
        const users = Object.values(state.publicUsers || {}).filter(u => {
          if (!u || !u.uid || isUserBlocked(u.uid)) return false;
          const handleMatch = qHandle && (u.username || '').toLowerCase().includes(qHandle);
          const nameArMatch = qAr && normalizeArabic(u.name || '').includes(qAr);
          const nameRawMatch = cleanQ && (u.name || '').toLowerCase().includes(cleanQ);
          return Boolean(handleMatch || nameArMatch || nameRawMatch);
        }).slice(0, 20);
        if (!users.length) {
          box.innerHTML = `<p class="text-center text-xs text-zinc-400 py-8">${state.lang === 'ar' ? 'لم يُعثر على حساب مطابق.' : 'No matching user found.'}</p>`;
          return;
        }
        box.innerHTML = users.map(u => `
          <div data-arg="${escapeHTML(u.uid)}" onclick="closeSearchModal();openPublicProfile(this.dataset.arg)" class="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-white/[0.06] cursor-pointer">
            <div class="flex items-center gap-3 min-w-0">
              ${renderAvatarBadge('w-10 h-10', 'text-sm', u.avatarUrl, u.avatarEmoji, u.avatarBg, (u.name || 'U').charAt(0))}
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <h4 class="text-sm font-bold text-white truncate">${escapeHTML(u.name || 'SAYRØ User')}</h4>
                  ${isVerifiedFounderUid(u.uid) ? ownerBadgeHTML() : ''}
                </div>
                <p class="text-xs accent-text font-latin font-bold">${u.username ? '@' + escapeHTML(u.username) : ''}</p>
              </div>
            </div>
            <span class="px-2.5 py-1 rounded-lg bg-[#181b25] text-[11px] font-bold text-zinc-300 shrink-0">${state.lang === 'ar' ? 'عرض الحساب' : 'Profile'}</span>
          </div>`).join('');
        return;
      }
      const goBtn = document.getElementById('instant-search-go-btn');
      if (goBtn) goBtn.textContent = state.lang === 'ar' ? 'بحث' : 'Search';
      const clrBtn = document.getElementById('instant-search-clear-btn');
      if (clrBtn) clrBtn.classList.toggle('hidden', !q);
      const hintBtn = document.getElementById('instant-search-full-hint');
      const allMatches = q ? sortSearchMatchesSmart(getAllManga().filter(m => smartMatches(m, q)), q) : getAllManga().slice(0, 8);
      if (hintBtn) {
        if (q && allMatches.length) {
          hintBtn.textContent = state.lang === 'ar' ? `عرض كل النتائج (${allMatches.length}) ↗` : `View all (${allMatches.length}) ↗`;
          hintBtn.classList.remove('hidden');
        } else {
          hintBtn.classList.add('hidden');
        }
      }
      const recentList = !q ? (state.recentSearches || []).slice(0, 8) : [];
      const recentHTML = recentList.length ? `
        <div class="px-2 pt-1 pb-2.5 mb-1.5 border-b border-white/[0.06] space-y-2">
          <div class="flex items-center justify-between text-[11px]">
            <span class="font-bold text-zinc-400">🕘 ${state.lang === 'ar' ? 'عمليات البحث الأخيرة' : 'Recent Searches'}</span>
            <button type="button" onclick="clearRecentSearches()" class="text-rose-300/80 hover:text-rose-200 font-bold">${state.lang === 'ar' ? 'مسح الكل' : 'Clear'}</button>
          </div>
          <div class="flex flex-wrap gap-1.5">
            ${recentList.map(rq => `<button type="button" data-q="${escapeHTML(rq)}" onclick="applyRecentSearch(this.dataset.q)" class="px-2.5 py-1 rounded-full bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-[11px] font-bold text-zinc-200 active:scale-95 transition">${escapeHTML(rq)}</button>`).join('')}
          </div>
        </div>` : '';
      if (!allMatches.length) { box.innerHTML = recentHTML + `<p class="text-center text-xs text-zinc-400 py-8">${t('noResults')}</p>`; return; }
      const matches = allMatches.slice(0, 24);
      const viewAllCard = q ? `
        <button type="button" onclick="submitFullSearchPage()" class="w-full mb-1.5 px-3.5 py-2.5 rounded-xl accent-soft-bg hover:bg-white/15 border accent-border/40 text-xs font-extrabold text-white flex items-center justify-between gap-2 active:scale-[0.99] transition">
          <span>🔍 ${state.lang === 'ar' ? `عرض جميع نتائج «${escapeHTML(q)}» مرتّبة حسب السلاسل` : `See all "${escapeHTML(q)}" results organized by series`}</span>
          <span class="px-2 py-0.5 rounded-full accent-bg text-white text-[10px] font-black font-latin shrink-0">${allMatches.length}</span>
        </button>` : '';
      box.innerHTML = recentHTML + viewAllCard + matches.map(m => `
        <div data-arg="${escapeHTML(m.id)}" onclick="closeSearchModal();openDetailModal(this.dataset.arg)" class="flex items-center gap-3 p-2.5 rounded-xl hover:bg-white/[0.06] cursor-pointer">
          <div class="w-10 h-14 rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(m)}</div>
          <div class="min-w-0 flex-1">
            <div class="flex items-center justify-between gap-2"><h4 class="text-sm font-bold text-white truncate">${escapeHTML(loc(m.title))}</h4><span class="text-[11px] font-bold text-amber-400 font-latin">★ ${m.sayroCount ? m.sayroAvg : m.malScore}</span></div>
            <p class="text-[11px] text-zinc-400 truncate">${escapeHTML(loc(m.title, state.lang === 'ar' ? 'en' : 'ar'))} • ${escapeHTML(loc(m.author))}</p>
          </div>
        </div>`).join('');
    }
    function openRandomManga() {
      const all = getAllManga();
      openDetailModal(all[Math.floor(Math.random() * all.length)].id);
    }

    // -----------------------------------------------------------------------
    // 12. WORK DETAIL MODAL (Separate SAYRØ Rating, Strict AR/EN Chapters, Similar, Recs, Comments)
    // -----------------------------------------------------------------------
    const STANDALONE_SCREEN_IDS = [
      'detail-modal', 'shelf-explorer-overlay', 'search-results-overlay', 'reader-overlay', 'anime-player-overlay',
      'full-comments-overlay', 'creator-works-overlay', 'public-profile-overlay',
      'social-hub-overlay', 'profile-settings-overlay', 'notifications-overlay'
    ];
    const ALL_OVERLAY_IDS = STANDALONE_SCREEN_IDS.concat([
      'follow-list-modal', 'share-work-modal', 'taste-card-modal',
      'panel-snap-modal', 'seiyuu-modal', 'arena-modal', 'theories-modal', 'mood-modal', 'wrapped-modal', 'report-issue-modal', 'about-sayro-modal', 'sayro-plus-modal',
      'pwa-install-modal', 'owner-modal', 'quick-upload-modal', 'watch-party-picker-modal', 'daily-guess-modal', 'read-along-picker-modal', 'group-poll-modal', 'group-taste-modal', 'schedule-modal', 'leaderboard-modal', 'welcome-auth-modal', 'delete-account-modal'
    ]);

    function syncFloatingDockVisibility() {
      const hasStandalone = STANDALONE_SCREEN_IDS.some(id => {
        const el = document.getElementById(id);
        return el && !el.classList.contains('hidden');
      });
      document.getElementById('ios-floating-dock')?.classList.toggle('dock-hidden', hasStandalone);
    }

    function syncBaseShellVisibility() {
      const hasStandalone = STANDALONE_SCREEN_IDS.some(id => {
        const el = document.getElementById(id);
        return el && !el.classList.contains('hidden');
      });
      ['main-header', 'app-content', 'main-footer'].forEach(id => {
        document.getElementById(id)?.classList.toggle('sayro-shell-hidden', hasStandalone);
      });
      syncFloatingDockVisibility();
    }

    function closeAllStandaloneOverlaysForNav() {
      const isVis = (id) => { const el = document.getElementById(id); return Boolean(el && !el.classList.contains('hidden')); };
      detailReturnToChat = null;
      if (isVis('reader-overlay')) closeReader(true);
      if (isVis('anime-player-overlay')) closeAnimePlayer(true);
      if (isVis('full-comments-overlay')) closeFullCommentsPage();
      if (isVis('creator-works-overlay')) closeCreatorWorks();
      if (isVis('public-profile-overlay')) closePublicProfile();
      if (isVis('social-hub-overlay')) closeSocialHub();
      if (isVis('profile-settings-overlay')) closeProfileSettingsMenu();
      if (isVis('notifications-overlay')) closeNotificationsCenter();
      if (isVis('detail-modal')) closeDetailModal();
      if (isVis('shelf-explorer-overlay')) closeShelfExplorer();
      unlockBodyScrollIfNoneOpen();
    }

    function lockBodyScroll() {
      if (!isBodyScrollLocked) {
        lockedScrollY = window.scrollY || document.documentElement.scrollTop || 0;
        document.documentElement.classList.add('sayro-locked');
        document.body.classList.add('sayro-locked');
        isBodyScrollLocked = true;
      }
      syncBaseShellVisibility();
    }

    function unlockBodyScrollIfNoneOpen() {
      syncBaseShellVisibility();
      const anyOpen = ALL_OVERLAY_IDS.some(id => {
        const el = document.getElementById(id);
        return el && !el.classList.contains('hidden');
      });
      if (anyOpen) return;
      if (isBodyScrollLocked) {
        document.documentElement.classList.remove('sayro-locked');
        document.body.classList.remove('sayro-locked');
        document.body.style.position = '';
        document.body.style.top = '';
        document.body.style.left = '';
        document.body.style.right = '';
        document.body.style.width = '';
        document.body.style.overflow = '';
        isBodyScrollLocked = false;
        if (dirtyMainViewRefresh) {
          dirtyMainViewRefresh = false;
          renderCurrentView();
        }
        requestAnimationFrame(() => window.scrollTo(0, lockedScrollY));
      } else {
        document.body.style.overflow = '';
        if (dirtyMainViewRefresh) {
          dirtyMainViewRefresh = false;
          renderCurrentView();
        }
      }
    }

    function openDetailModal(mangaId) {
      const m = getAllManga().find(x => x.id === mangaId);
      if (!m) return;
      if (!document.getElementById('anime-player-overlay')?.classList.contains('hidden')) {
        closeAnimePlayer(true);
      }
      currentDetailId = mangaId;
      detailLangOverride = null;
      detailChTab = 'ar';
      detailChSearchQuery = '';
      detailChRenderLimit = 40;
      // Close creator-works-overlay (z-77) if open so detail-modal (z-50) is never hidden behind it
      document.getElementById('creator-works-overlay')?.classList.add('hidden');
      const dm = document.getElementById('detail-modal');
      dm.classList.remove('hidden');
      dm.scrollTop = 0;
      lockBodyScroll();
      setAppHash(`#work/${encodeURIComponent(m.id)}`);
      setDocTitle(loc(m.title));
      renderDetailModal(m);
      loadWorkRatingFromCloud(m.id);
      loadWorkRecommendationsFromCloud(m.id);
      watchScopedCommentsCloud('work', m.id);
      if (m.format === 'anime') {
        Promise.all([
          loadAnimeEpisodesFromCloud(m.id),
          ensureAniSrcIndexLoaded(),
          ensureAnimeMalId(m),
          hydrateAniListRelations(m)
        ]).then(([, , , relChanged]) => {
          if (currentDetailId === m.id && !document.getElementById('detail-modal')?.classList.contains('hidden')) {
            updateDetailChaptersBox(m.id);
            if (relChanged) {
              const simTrack = document.getElementById('detail-similar-track');
              if (simTrack) {
                const updatedM = getAllManga().find(x => x.id === m.id) || m;
                simTrack.innerHTML = getSimilarWorks(updatedM, 8).map(s => mangaCardHTML(s, true)).join('');
              }
            }
          }
          if (typeof prefetchArchiveMirrorsForAnime === 'function') prefetchArchiveMirrorsForAnime(m.id);
        });
      } else {
        loadMangaChaptersFromCloud(m.id);
        if (m.anilistId) hydrateAniListRelations(m).then((relChanged) => {
          if (relChanged && currentDetailId === m.id && !document.getElementById('detail-modal')?.classList.contains('hidden')) {
            updateDetailChaptersBox(m.id);
            const simTrack = document.getElementById('detail-similar-track');
            if (simTrack) {
              const updatedM = getAllManga().find(x => x.id === m.id) || m;
              simTrack.innerHTML = getSimilarWorks(updatedM, 8).map(s => mangaCardHTML(s, true)).join('');
            }
          }
        });
      }
    }
    let detailReturnToChat = null;
    function closeDetailModal() {
      if (!fullCommentsWorkId) stopScopedCommentsWatch('work');
      document.getElementById('detail-modal').classList.add('hidden');
      if (detailReturnToChat) {
        const ret = detailReturnToChat;
        detailReturnToChat = null;
        document.getElementById('social-hub-overlay')?.classList.remove('hidden');
        document.getElementById('ios-floating-dock')?.classList.add('dock-hidden');
        syncSocialHubViewport();
        if (ret.id && activeChatId !== ret.id) openChatRoom(ret.type, ret.id);
        return;
      }
      unlockBodyScrollIfNoneOpen();
      syncTopLevelHash(currentView);
    }
    function toggleDetailDescLang() {
      detailLangOverride = (detailLangOverride || state.lang) === 'ar' ? 'en' : 'ar';
      const m = getAllManga().find(x => x.id === currentDetailId);
      if (m) renderDetailModal(m);
    }
    let detailChSortDesc = false;
    let detailChLayout = 'list';
    let detailChSearchQuery = '';
    let detailChRenderLimit = 40;

    function setDetailChTab(tab) {
      detailChTab = tab;
      detailChRenderLimit = 40;
      updateDetailChaptersBox(currentDetailId);
    }
    function toggleDetailChSort() {
      detailChSortDesc = !detailChSortDesc;
      detailChRenderLimit = 40;
      updateDetailChaptersBox(currentDetailId);
    }
    function toggleDetailChLayout() {
      detailChLayout = detailChLayout === 'list' ? 'grid' : 'list';
      updateDetailChaptersBox(currentDetailId);
    }
    function setDetailChSearch(v) {
      detailChSearchQuery = v || '';
      detailChRenderLimit = 40;
      updateDetailChaptersBox(currentDetailId);
    }
    function loadMoreDetailChapters() {
      detailChRenderLimit += 40;
      updateDetailChaptersBox(currentDetailId);
    }
    function getLibraryStatusLabel(status, format = 'manga', withIcon = true) {
      const isAr = state.lang === 'ar';
      const isAnime = format === 'anime';
      const isMixed = format === 'mixed';
      if (status === 'reading') {
        const icon = isAnime ? '🎬 ' : (isMixed ? '▶ ' : '📖 ');
        const txt = isAnime
          ? (isAr ? 'أشاهدها حالياً' : 'Watching')
          : (isMixed ? (isAr ? 'أتابعها حالياً' : 'In Progress') : (isAr ? 'أقرأها حالياً' : 'Reading'));
        return (withIcon ? icon : '') + txt;
      }
      if (status === 'plan') {
        const txt = isAnime
          ? (isAr ? 'أخطط لمشاهدتها' : 'Plan to Watch')
          : (isMixed ? (isAr ? 'أخطط لمتابعتها' : 'Planned') : (isAr ? 'أخطط لقراءتها' : 'Plan to Read'));
        return (withIcon ? '📌 ' : '') + txt;
      }
      if (status === 'completed') {
        const txt = isAnime ? (isAr ? 'مكتمل' : 'Completed') : (isAr ? 'مكتملة' : 'Completed');
        return (withIcon ? '✓ ' : '') + txt;
      }
      if (status === 'favorite') {
        return (withIcon ? '♥ ' : '') + (isAr ? 'مفضلة' : 'Favorite');
      }
      return '';
    }
    function setLibraryStatus(mangaId, status, selectEl = null) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لحفظ الأعمال في المكتبة والمفضلة.', 'Sign in with a verified account to save works to your library and favorites.')) {
        if (selectEl) selectEl.value = '';
        return;
      }
      const work = getAllManga().find(x => x.id === mangaId);
      const fmt = work ? work.format : 'manga';
      if (!status) delete state.library[mangaId];
      else state.library[mangaId] = { status, addedAt: Date.now() };
      dirtyMainViewRefresh = true;
      saveState(); syncUserCloudProfile(); syncPublicUserRecord(); renderNavMenus();
      showToast(status ? `${getLibraryStatusLabel(status, fmt, true)} — ${t('inLibrary')}` : t('delete'));
    }
    const SEED_SAYRO_RATINGS = {
      'death-note': { sum: 94, count: 10 },
      'berserk': { sum: 97, count: 10 },
      'chainsaw-man': { sum: 91, count: 10 },
      'solo-leveling': { sum: 92, count: 10 },
      'vagabond': { sum: 95, count: 10 }
    };

    function recomputeRatingFromVotes(mangaId, votesMap) {
      const seed = SEED_SAYRO_RATINGS[mangaId] || { sum: 0, count: 0 };
      let sum = seed.sum;
      let count = seed.count;
      const me = getActiveUser();
      let userScore = null;
      if (votesMap && typeof votesMap === 'object') {
        Object.entries(votesMap).forEach(([uid, val]) => {
          const n = Math.round(Number(val));
          if (n >= 1 && n <= 10) {
            sum += n;
            count += 1;
            if (me && uid === me.uid) userScore = n;
          }
        });
      }
      state.sayroRatings[mangaId] = { sum, count, userScore, votes: votesMap || {} };
    }

    async function rateWorkSayro(mangaId, score) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لتقييم الأعمال وحفظ تقييمك للمجتمع.', 'Sign in with a verified account to rate works.')) return;
      const uid = getCurrentUid();
      if (!uid) return;
      const prev = state.sayroRatings[mangaId] ? Object.assign({}, state.sayroRatings[mangaId], { votes: Object.assign({}, (state.sayroRatings[mangaId].votes || {})) }) : { sum: 0, count: 0, userScore: null, votes: {} };
      const rawNum = Math.round(Number(score) || 0);
      const isRemove = rawNum <= 0 || (prev.userScore !== null && Number(prev.userScore) === rawNum);
      const cleanScore = isRemove ? 0 : Math.max(1, Math.min(10, rawNum));
      if (isRemove && prev.userScore === null && !(prev.votes && prev.votes[uid])) return;

      const nextVotes = Object.assign({}, prev.votes || {});
      if (isRemove) delete nextVotes[uid];
      else nextVotes[uid] = cleanScore;

      recomputeRatingFromVotes(mangaId, nextVotes);
      saveState();
      updateDetailRatingBox(mangaId);
      showToast(isRemove
        ? (state.lang === 'ar' ? 'تمت إزالة تقييمك بنجاح' : 'Your rating was removed')
        : `${t('sayroRating')}: ${cleanScore}/10`);

      if (fb.ready && fb.db && fb.fsMod && fb.user && !fb.user.isAnonymous) {
        try {
          const ref = fb.fsMod.doc(fb.db, 'ratings', String(mangaId));
          let remoteVotes = null;
          if (typeof fb.fsMod.runTransaction === 'function') {
            await fb.fsMod.runTransaction(fb.db, async (tx) => {
              const snap = await tx.get(ref);
              const now = Date.now();
              if (snap.exists()) {
                const curVotes = Object.assign({}, (snap.data() && snap.data().votes) || {});
                if (isRemove) {
                  delete curVotes[uid];
                  remoteVotes = curVotes;
                  tx.update(ref, { [`votes.${uid}`]: fb.fsMod.deleteField(), updatedAt: now });
                } else {
                  curVotes[uid] = cleanScore;
                  remoteVotes = curVotes;
                  tx.update(ref, { [`votes.${uid}`]: cleanScore, updatedAt: now });
                }
              } else if (!isRemove) {
                remoteVotes = { [uid]: cleanScore };
                tx.set(ref, { votes: remoteVotes, updatedAt: now });
              } else {
                remoteVotes = {};
              }
            });
          } else if (isRemove) {
            await fb.fsMod.updateDoc(ref, { [`votes.${uid}`]: fb.fsMod.deleteField(), updatedAt: Date.now() });
          } else {
            await fb.fsMod.setDoc(ref, { votes: { [uid]: cleanScore }, updatedAt: Date.now() }, { merge: true });
          }
          if (remoteVotes) {
            recomputeRatingFromVotes(mangaId, remoteVotes);
            saveState();
            updateDetailRatingBox(mangaId);
          }
          syncPublicUserRecord();
        } catch (err) {
          state.sayroRatings[mangaId] = prev;
          saveState();
          updateDetailRatingBox(mangaId);
          logSiteError('Rating Sync', (err && (err.code || err.message)) || 'Failed to save rating');
          showToast(state.lang === 'ar'
            ? (isRemove ? 'تعذر إزالة التقييم من السحابة' : 'تعذر حفظ التقييم في السحابة (تحقق من قواعد Firestore)')
            : (isRemove ? 'Failed to remove rating from cloud' : 'Failed to save rating to cloud'), 'danger');
        }
      }
    }

    const inFlightRecVotes = new Set();

    function isRecLikedByMe(rec) {
      if (!rec || !rec.id || !isAuthenticatedMember()) return false;
      const uid = getCurrentUid();
      if (!uid) return false;
      if (Array.isArray(rec.votedBy)) return rec.votedBy.includes(uid);
      return Boolean(state.likedRecs && state.likedRecs[rec.id]);
    }

    function submitRecommendation(mangaId) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لإضافة ترشيح للمجتمع.', 'Sign in with a verified account to post recommendations.')) return;
      const targetId = document.getElementById('rec-target-select')?.value || recPickerSelectedId;
      const reason = document.getElementById('rec-reason-input')?.value.trim();
      if (!targetId) {
        showToast(state.lang === 'ar' ? 'ابحث واختر العمل المشابه أولاً قبل الإرسال' : 'Search and pick a work first', 'danger');
        document.getElementById('rec-search-input')?.focus();
        return;
      }
      if (!reason) {
        showToast(state.lang === 'ar' ? 'اكتب سبباً قصيراً لترشيحك أولاً' : 'Please write a short reason for your recommendation', 'danger');
        document.getElementById('rec-reason-input')?.focus();
        return;
      }
      const u = getActiveUser();
      const uid = getCurrentUid();
      if (!uid) return;
      const newRec = {
        id: 'rec-' + Date.now(), sourceId: mangaId, targetId,
        uid,
        author: u ? u.name : (state.lang === 'ar' ? 'قارئ سايرو' : 'SAYRØ Reader'),
        reason,
        baseVotes: 0,
        votedBy: [uid],
        votes: 1,
        pinned: false,
        hidden: false,
        ts: Date.now()
      };
      state.recommendations.unshift(newRec);
      if (!state.likedRecs) state.likedRecs = {};
      state.likedRecs[newRec.id] = true;
      sortRecommendationsInPlace();
      saveState(); syncUserCloudProfile();
      syncRecommendationCloud(newRec);
      recPickerSelectedId = '';
      updateDetailRecsBox(mangaId);
      showToast(t('submitRec'));
    }

    function sortRecommendationsInPlace() {
      if (!Array.isArray(state.recommendations)) return;
      state.recommendations.sort((a, b) =>
        (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) ||
        (b.votes || 0) - (a.votes || 0) ||
        (b.ts || 0) - (a.ts || 0)
      );
    }

    function refreshRecsUI() {
      if (currentDetailId && !document.getElementById('detail-modal')?.classList.contains('hidden')) {
        updateDetailRecsBox(currentDetailId);
      } else if (currentView === 'home') {
        renderHomeView();
      }
    }

    async function upvoteRec(recId) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق للتفاعل مع الترشيحات.', 'Sign in with a verified account to like recommendations.')) return;
      if (inFlightRecVotes.has(recId)) return;
      const r = (state.recommendations || []).find(x => x.id === recId);
      if (!r) return;
      const uid = getCurrentUid();
      if (!uid) return;
      if (!state.likedRecs) state.likedRecs = {};

      const prevVotes = Number(r.votes || 0);
      const prevBaseVotes = typeof r.baseVotes === 'number' ? r.baseVotes : null;
      const prevVotedBy = Array.isArray(r.votedBy) ? r.votedBy.slice() : null;
      const prevLiked = Boolean(state.likedRecs[recId]);

      const curVotedBy = Array.isArray(r.votedBy) ? r.votedBy.slice() : (prevLiked ? [uid] : []);
      const curBaseVotes = typeof r.baseVotes === 'number'
        ? r.baseVotes
        : Math.max(0, prevVotes - curVotedBy.length);
      const alreadyLiked = curVotedBy.includes(uid);
      const nextVotedBy = alreadyLiked
        ? curVotedBy.filter(x => x !== uid)
        : curVotedBy.concat([uid]);
      const nextVotes = Math.max(0, curBaseVotes + nextVotedBy.length);

      r.baseVotes = curBaseVotes;
      r.votedBy = nextVotedBy;
      r.votes = nextVotes;
      if (alreadyLiked) delete state.likedRecs[recId];
      else state.likedRecs[recId] = true;
      sortRecommendationsInPlace();
      saveState();
      refreshRecsUI();

      if (fb.ready && fb.db && fb.fsMod) {
        inFlightRecVotes.add(recId);
        try {
          let syncedDoc = null;
          await fb.fsMod.runTransaction(fb.db, async (tx) => {
            const ref = fb.fsMod.doc(fb.db, 'recommendations', String(recId));
            const snap = await tx.get(ref);
            if (snap.exists()) {
              const d = snap.data() || {};
              const remoteVotedBy = Array.isArray(d.votedBy) ? d.votedBy.slice() : [];
              const remoteBase = typeof d.baseVotes === 'number'
                ? d.baseVotes
                : Math.max(0, Number(d.votes || 0) - remoteVotedBy.length);
              const remoteHasMe = remoteVotedBy.includes(uid);
              const finalVotedBy = remoteHasMe
                ? remoteVotedBy.filter(x => x !== uid)
                : remoteVotedBy.concat([uid]);
              const finalVotes = Math.max(0, remoteBase + finalVotedBy.length);
              tx.update(ref, {
                votedBy: finalVotedBy,
                baseVotes: remoteBase,
                votes: finalVotes,
                updatedAt: Date.now()
              });
              syncedDoc = { votedBy: finalVotedBy, baseVotes: remoteBase, votes: finalVotes };
            } else {
              const finalVotedBy = alreadyLiked ? [] : [uid];
              const finalVotes = finalVotedBy.length;
              const payload = {
                id: String(r.id),
                sourceId: r.sourceId,
                targetId: r.targetId,
                uid: uid,
                author: r.author || 'SAYRØ Reader',
                reason: r.reason || '',
                baseVotes: 0,
                votedBy: finalVotedBy,
                votes: finalVotes,
                pinned: false,
                hidden: false,
                ts: Number(r.ts || Date.now()),
                updatedAt: Date.now()
              };
              tx.set(ref, payload);
              syncedDoc = { votedBy: finalVotedBy, baseVotes: 0, votes: finalVotes };
            }
          });
          if (syncedDoc) {
            r.votedBy = syncedDoc.votedBy;
            r.baseVotes = syncedDoc.baseVotes;
            r.votes = syncedDoc.votes;
            if (syncedDoc.votedBy.includes(uid)) state.likedRecs[recId] = true;
            else delete state.likedRecs[recId];
            sortRecommendationsInPlace();
            saveState();
            syncUserCloudProfile();
            refreshRecsUI();
          }
        } catch (err) {
          r.votes = prevVotes;
          if (prevBaseVotes === null) delete r.baseVotes;
          else r.baseVotes = prevBaseVotes;
          if (prevVotedBy === null) delete r.votedBy;
          else r.votedBy = prevVotedBy;
          if (prevLiked) state.likedRecs[recId] = true;
          else delete state.likedRecs[recId];
          sortRecommendationsInPlace();
          saveState();
          refreshRecsUI();
          logSiteError('Rec Vote', (err && (err.code || err.message)) || 'Failed to save recommendation vote');
          showToast(state.lang === 'ar' ? 'تعذر حفظ تصويتك في السحابة — تأكد من تحديث قواعد Firestore' : 'Failed to save vote to cloud', 'danger');
        } finally {
          inFlightRecVotes.delete(recId);
        }
      }
    }

    // ---- UNIFIED COMMENT ENGINE (Works, Chapters, & Anime Episodes) ----



    // =========================================================================
    // [v1084] SHARED PUBLIC CLOUD ENGINE & LAZY OWNER CMS LOADER
    // (04-owner.js ~555KB is NEVER downloaded for regular visitors or guests!)
    // =========================================================================
    const cloudSyncedChapterIds = new Set();
    const SAYRO_MANGA_BRIDGE_KEY = 'sayro_pending_manga_bridge_v1';
    const SAYRO_BRIDGE_STORAGE_KEY = 'sayro_pending_bridge_v1';
    let pendingMangaBridge = null;
    let pendingRawBridgeHash = '';
    let pendingBridgeImport = null;
    let ownerScriptLoaded = false;
    let ownerScriptPromise = null;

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

    function ensureOwnerScriptLoaded() {
      if (!isCloudOwner()) return Promise.resolve(false);
      if (ownerScriptLoaded) return Promise.resolve(true);
      if (ownerScriptPromise) return ownerScriptPromise;
      ownerScriptPromise = new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = './js/04-owner.js?v=1086';
        s.async = false;
        s.onload = () => {
          ownerScriptLoaded = true;
          resolve(true);
        };
        s.onerror = () => {
          ownerScriptPromise = null;
          if (typeof showToast === 'function') {
            showToast(state.lang === 'ar' ? 'تعذّر تحميل لوحة المالك — تحقق من الاتصال وحاول مجدداً' : 'Failed to load Owner CMS — check connection and retry', 'danger');
          }
          resolve(false);
        };
        (document.body || document.head || document.documentElement).appendChild(s);
      });
      return ownerScriptPromise;
    }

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
      if (typeof showToast === 'function' && !ownerScriptLoaded) {
        showToast(state.lang === 'ar' ? '⏳ جاري تحميل لوحة المالك...' : '⏳ Loading Owner CMS...');
      }
      ensureOwnerScriptLoaded().then((ok) => {
        if (ok && typeof window.openOwnerModal === 'function' && !window.openOwnerModal.__sayroLazyStub) {
          window.openOwnerModal();
        }
      });
    }
    openOwnerModal.__sayroLazyStub = true;

    function closeOwnerModal() {
      document.getElementById('owner-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }
    closeOwnerModal.__sayroLazyStub = true;

    function renderOwnerModal() {
      if (!isCloudOwner()) return;
      ensureOwnerScriptLoaded().then((ok) => {
        if (ok && typeof window.renderOwnerModal === 'function' && !window.renderOwnerModal.__sayroLazyStub) {
          window.renderOwnerModal();
        }
      });
    }
    renderOwnerModal.__sayroLazyStub = true;

    function openOwnerAnimeEpisodes(animeId) {
      if (!isCloudOwner()) return;
      ensureOwnerScriptLoaded().then((ok) => {
        if (ok && typeof window.openOwnerAnimeEpisodes === 'function' && !window.openOwnerAnimeEpisodes.__sayroLazyStub) {
          window.openOwnerAnimeEpisodes(animeId);
        }
      });
    }
    openOwnerAnimeEpisodes.__sayroLazyStub = true;

    function ownerQuickEditWork(mangaId) {
      if (!isCloudOwner()) return;
      ensureOwnerScriptLoaded().then((ok) => {
        if (ok && typeof window.ownerQuickEditWork === 'function' && !window.ownerQuickEditWork.__sayroLazyStub) {
          window.ownerQuickEditWork(mangaId);
        }
      });
    }
    ownerQuickEditWork.__sayroLazyStub = true;

    function ownerQuickTrustHost(rawHost, reloadPlayer = false) {
      if (!isCloudOwner()) return;
      ensureOwnerScriptLoaded().then((ok) => {
        if (ok && typeof window.ownerQuickTrustHost === 'function' && !window.ownerQuickTrustHost.__sayroLazyStub) {
          window.ownerQuickTrustHost(rawHost, reloadPlayer);
        }
      });
    }
    ownerQuickTrustHost.__sayroLazyStub = true;

    function receiveBridgeImportHash(rawHash) {
      const h = String(rawHash || '').trim();
      if (!h.startsWith('#import=') && !h.startsWith('#import_clip=')) return false;
      if (typeof dismissSayroSplash === 'function') dismissSayroSplash();
      try { if (window.history && window.history.replaceState) window.history.replaceState(null, '', '#owner'); } catch {}
      if (!isCloudOwner()) {
        if (!authStateResolved) { pendingRawBridgeHash = h; return true; }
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
      ensureOwnerScriptLoaded().then((ok) => {
        if (ok && typeof window.receiveBridgeImportHash === 'function' && !window.receiveBridgeImportHash.__sayroLazyStub) {
          window.receiveBridgeImportHash(h);
        }
      });
      return true;
    }
    receiveBridgeImportHash.__sayroLazyStub = true;

    function receiveMangaBridgeHash(rawHash) {
      const h = String(rawHash || '').trim();
      if (!h.startsWith('#import_manga=') && !h.startsWith('#import_manga_clip=')) return false;
      if (typeof dismissSayroSplash === 'function') dismissSayroSplash();
      try { if (window.history && window.history.replaceState) window.history.replaceState(null, '', '#owner'); } catch {}
      if (!isCloudOwner()) {
        if (!authStateResolved) { pendingRawBridgeHash = h; return true; }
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
      ensureOwnerScriptLoaded().then((ok) => {
        if (ok && typeof window.receiveMangaBridgeHash === 'function' && !window.receiveMangaBridgeHash.__sayroLazyStub) {
          window.receiveMangaBridgeHash(h);
        }
      });
      return true;
    }
    receiveMangaBridgeHash.__sayroLazyStub = true;

    function routePendingBridgeImport() {
      if (!isCloudOwner()) return;
      ensureOwnerScriptLoaded().then((ok) => {
        if (ok && typeof window.routePendingBridgeImport === 'function' && !window.routePendingBridgeImport.__sayroLazyStub) {
          window.routePendingBridgeImport();
        }
      });
    }
    routePendingBridgeImport.__sayroLazyStub = true;

    function routePendingMangaBridge() {
      if (!isCloudOwner()) return;
      ensureOwnerScriptLoaded().then((ok) => {
        if (ok && typeof window.routePendingMangaBridge === 'function' && !window.routePendingMangaBridge.__sayroLazyStub) {
          window.routePendingMangaBridge();
        }
      });
    }
    routePendingMangaBridge.__sayroLazyStub = true;

    function refreshBridgeAutoMatch(keepManualSelection = false) {
      if (!ownerScriptLoaded || !isCloudOwner()) return;
      if (typeof window.refreshBridgeAutoMatch === 'function' && !window.refreshBridgeAutoMatch.__sayroLazyStub) {
        window.refreshBridgeAutoMatch(keepManualSelection);
      }
    }
    refreshBridgeAutoMatch.__sayroLazyStub = true;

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
    const SAYRO_APP_VERSION = 'v1086';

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
      if (isStandalonePWA()) markPwaInstalledLocally();
      if (!fb.user || fb.user.isAnonymous || !fb.user.uid) return;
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


/* === SAYRØ v106 CORE PATCH START === */
(() => {
  'use strict';

  const V106_RANKS_CORE = [
    { tier: 1, minXp: 0,    nextXp: 150,  ar: 'مبتدئ سايرو',    en: 'SAYRØ Novice',   icon: '🌱', frame: 'ring-2 ring-emerald-500/40' },
    { tier: 2, minXp: 150,  nextXp: 400,  ar: 'مستكشف',         en: 'Explorer',       icon: '⚡', frame: 'ring-2 ring-sky-400/55 shadow-[0_0_14px_rgba(56,189,248,0.28)]' },
    { tier: 3, minXp: 400,  nextXp: 800,  ar: 'حارس الأرشيف',   en: 'Archive Keeper', icon: '🛡️', frame: 'ring-2 ring-indigo-400/60 shadow-[0_0_16px_rgba(129,140,248,0.32)]' },
    { tier: 4, minXp: 800,  nextXp: 1400, ar: 'سيد الفصول',     en: 'Chapter Master', icon: '🔮', frame: 'ring-2 ring-violet-400/70 shadow-[0_0_18px_rgba(167,139,250,0.38)]' },
    { tier: 5, minXp: 1400, nextXp: 2200, ar: 'قائد الساحة',    en: 'Arena Captain',  icon: '🔥', frame: 'ring-2 ring-orange-400/75 shadow-[0_0_20px_rgba(251,146,60,0.42)]' },
    { tier: 6, minXp: 2200, nextXp: 3500, ar: 'إمبراطور الأنمي', en: 'Anime Emperor',  icon: '⚔️', frame: 'ring-2 ring-rose-500/80 shadow-[0_0_22px_rgba(244,63,94,0.45)]' },
    { tier: 7, minXp: 3500, nextXp: 5000, ar: 'أسطورة كونية',   en: 'Cosmic Legend',  icon: '🌌', frame: 'ring-2 ring-fuchsia-400/85 shadow-[0_0_26px_rgba(232,121,249,0.5)]' },
    { tier: 8, minXp: 5000, nextXp: 5000, ar: 'خالد سايرو',     en: 'SAYRØ Immortal', icon: '👑', frame: 'ring-2 ring-amber-400 shadow-[0_0_28px_rgba(251,191,36,0.6)]' }
  ];

  window.applyCloudLiveConfigDoc = function(data) {
    if (!data || typeof data !== 'object' || typeof state === 'undefined') return;
    const liveTs = Number(data.liveUpdatedAt || data.updatedAt || 0);
    if (liveTs > 0 && Number(state._liveConfigTs || 0) > liveTs) return;
    if (liveTs > 0) state._liveConfigTs = liveTs;

    const keys = [
      'globalBanner', 'popupBanner', 'maintenanceMode', 'featureToggles',
      'subPlansConfig', 'freeEpisodesLimit', 'autoServerOrder',
      'embed1337Enabled', 'vidoraEnabled', 'anisrcEnabled', 'anisrcBase',
      'megaplayEnabled', 'videasyEnabled', 'vidlinkEnabled', 'vidplusEnabled',
      'playapiEnabled', 'vidnestEnabled', 'serverDomainOverrides',
      'serverSandboxOverrides', 'serverIosHidden', 'customAnimeServers', 'homeWidgetsConfig',
      'customFooterDesc', 'defaultSiteTheme', 'subscriptionsEnabled'
    ];
    keys.forEach(k => { if (data[k] !== undefined) state[k] = data[k]; });
    if (!state.anisrcBase || /anisrc\.org/i.test(String(state.anisrcBase))) {
      state.anisrcBase = 'https://anisrc.ru';
    }
    if (data.defaultSiteTheme && typeof THEMES !== 'undefined' && THEMES.includes(data.defaultSiteTheme)) {
      try {
        if (!localStorage.getItem('sayro_user_picked_theme')) {
          state.theme = data.defaultSiteTheme;
          document.body.setAttribute('data-theme', state.theme);
        }
      } catch {}
    }
    if (typeof saveState === 'function') saveState();
    if (typeof window.sayroV100ApplyLiveConfig === 'function') {
      try { window.sayroV100ApplyLiveConfig(); } catch {}
    }
    if (typeof renderFooter === 'function') try { renderFooter(); } catch {}
    if (typeof currentView !== 'undefined' && currentView === 'home' && typeof renderHomeView === 'function') {
      try { renderHomeView(); } catch {}
    }
  };

  window.sayroV106BuildLiveConfigPayload = function() {
    const now = Date.now();
    const st = typeof state !== 'undefined' ? state : {};
    return {
      globalBanner: st.globalBanner || null,
      popupBanner: st.popupBanner || null,
      maintenanceMode: st.maintenanceMode || null,
      featureToggles: st.featureToggles || null,
      subPlansConfig: st.subPlansConfig || null,
      freeEpisodesLimit: typeof st.freeEpisodesLimit === 'number' ? st.freeEpisodesLimit : 10,
      autoServerOrder: Array.isArray(st.autoServerOrder) ? st.autoServerOrder : ['1337embed', 'playapi', 'vidnest', 'vidora', 'anisrc', 'megaplay', 'videasy', 'vidlink', 'vidplus'],
      embed1337Enabled: st.embed1337Enabled !== false,
      vidoraEnabled: st.vidoraEnabled !== false,
      anisrcEnabled: st.anisrcEnabled !== false,
      anisrcBase: st.anisrcBase || 'https://anisrc.ru',
      megaplayEnabled: st.megaplayEnabled !== false,
      videasyEnabled: st.videasyEnabled !== false,
      vidlinkEnabled: st.vidlinkEnabled !== false,
      vidplusEnabled: st.vidplusEnabled !== false,
      playapiEnabled: st.playapiEnabled !== false,
      vidnestEnabled: st.vidnestEnabled !== false,
      serverDomainOverrides: st.serverDomainOverrides || {},
      serverSandboxOverrides: st.serverSandboxOverrides || {},
      serverIosHidden: st.serverIosHidden || {},
      customAnimeServers: Array.isArray(st.customAnimeServers) ? st.customAnimeServers : [],
      homeWidgetsConfig: st.homeWidgetsConfig || { showDailyGuess: true, showCommunityStrip: true },
      customFooterDesc: st.customFooterDesc || '',
      defaultSiteTheme: st.defaultSiteTheme || 'crimson',
      subscriptionsEnabled: st.subscriptionsEnabled !== false,
      liveUpdatedAt: now,
      updatedAt: now
    };
  };

  window.sayroV106PublishLiveConfig = async function(patch) {
    if (patch && typeof patch === 'object' && typeof state !== 'undefined') {
      Object.assign(state, patch);
    }
    const payload = window.sayroV106BuildLiveConfigPayload();
    window.applyCloudLiveConfigDoc(payload);

    let liveOk = false, catalogOk = false, err = '';
    if (typeof fb !== 'undefined' && fb.ready && fb.db && fb.fsMod) {
      const [r1, r2] = await Promise.allSettled([
        fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'config', 'live'), payload, { merge: true }),
        fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'catalog', 'main'), payload, { merge: true })
      ]);
      if (r1.status === 'fulfilled') liveOk = true;
      else err = (r1.reason && (r1.reason.code || r1.reason.message)) || 'config/live error';
      if (r2.status === 'fulfilled') catalogOk = true;
      else if (!err) err = (r2.reason && (r2.reason.code || r2.reason.message)) || 'catalog/main error';
    } else {
      err = 'Firebase not ready';
    }
    return { ok: liveOk || catalogOk, liveOk, catalogOk, err };
  };

  if (typeof window.getUserStats === 'function') {
    const _origGetUserStats = window.getUserStats;
    window.getUserStats = function() {
      const res = _origGetUserStats.apply(this, arguments) || { xp: 0, rank: {} };
      const xp = Math.max(0, Number(res.xp || 0));
      let idx = 0;
      for (let i = 0; i < V106_RANKS_CORE.length; i++) {
        if (xp >= V106_RANKS_CORE[i].minXp) idx = i;
      }
      const cur = V106_RANKS_CORE[idx];
      const nxt = V106_RANKS_CORE[idx + 1] || null;
      res.rank = {
        ar: cur.ar, en: cur.en, icon: cur.icon,
        minXp: cur.minXp,
        nextXp: nxt ? nxt.minXp : Math.max(5000, xp),
        tier: cur.tier,
        frame: cur.frame,
        isMax: !nxt
      };
      return res;
    };
  }
})();
/* === SAYRØ v106 CORE PATCH END === */
