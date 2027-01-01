
    function getCommentBucket(scope, targetId) {
      if (scope === 'chapter') {
        if (!state.chapterComments[targetId]) state.chapterComments[targetId] = [];
        return state.chapterComments[targetId];
      }
      if (scope === 'episode') {
        if (!state.episodeComments[targetId]) state.episodeComments[targetId] = [];
        return state.episodeComments[targetId];
      }
      if (!state.workComments[targetId]) state.workComments[targetId] = [];
      return state.workComments[targetId];
    }

    function getCommentSortMode(scope) {
      if (scope === 'chapter') return chapterCommentSort;
      if (scope === 'episode') return episodeCommentSort;
      return workCommentSort;
    }

    let lastCommentPostedAt = 0;
    function setCommentSort(scope, mode) {
      if (scope === 'chapter') { chapterCommentSort = mode; renderChapterComments(); }
      else if (scope === 'episode') { episodeCommentSort = mode; renderEpisodeComments(); }
      else {
        workCommentSort = mode;
        const wid = fullCommentsWorkId || currentDetailId;
        if (wid) refreshCommentScope('work', wid);
      }
    }

    function sortCommentsList(list, mode) {
      const arr = (list || []).slice();
      if (mode === 'replies') {
        arr.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || ((b.replies?.length || 0) - (a.replies?.length || 0)) || ((b.likes || 0) - (a.likes || 0)) || ((b.ts || 0) - (a.ts || 0)));
      } else if (mode === 'newest') {
        arr.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || ((b.ts || 0) - (a.ts || 0)));
      } else {
        arr.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || ((b.likes || 0) - (a.likes || 0)) || ((b.replies?.length || 0) - (a.replies?.length || 0)) || ((b.ts || 0) - (a.ts || 0)));
      }
      return arr;
    }

    function refreshCommentScope(scope, targetId) {
      if (scope === 'chapter') { updateReaderLabels(); renderChapterComments(); }
      else if (scope === 'episode') { updateAnimePlayerLabels(); renderEpisodeComments(); }
      else {
        updateDetailCommentsBox(targetId);
        if (fullCommentsWorkId === targetId && !document.getElementById('full-comments-overlay')?.classList.contains('hidden')) {
          renderFullCommentsPage(targetId);
        }
      }
    }

    async function syncCommentCloudUpdate(c, fields) {
      if (!fb.ready || !fb.db || !fb.fsMod || !fb.user || fb.user.isAnonymous || !c || !c.id) {
        return { ok: false, notFound: false, err: new Error('OFFLINE_OR_UNAUTH') };
      }
      try {
        await fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'comments', String(c.id)), Object.assign({}, fields, { updatedAt: Date.now() }));
        return { ok: true, notFound: false, err: null };
      } catch (err) {
        const notFound = Boolean(err && err.code === 'not-found');
        if (!notFound) {
          logSiteError('Comment Sync', (err && (err.code || err.message)) || 'Failed to sync comment');
        }
        return { ok: false, notFound, err };
      }
    }

    async function postScopedComment(scope, targetId, inputId, spoilerId) {
      const inp = document.getElementById(inputId);
      const sp = document.getElementById(spoilerId);
      const text = stripControlChars(inp ? inp.value : '', 1000);
      if (!text) return;
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لنشر تعليقاتك مع المجتمع.', 'Sign in with a verified account to post comments.')) return;
      if (Date.now() - lastCommentPostedAt < 400) return;
      if (!sayroCheckRateLimit('comment', 5, 15000)) return;
      sayroHaptic(10);
      lastCommentPostedAt = Date.now();
      const u = getActiveUser();
      const prof = state.userProfile || {};
      const bucket = getCommentBucket(scope, targetId);
      const now = Date.now();
      const myUid = getCurrentUid();
      if (!myUid) return;
      const newComment = {
        id: scope.charAt(0) + 'c-' + now + '-' + Math.random().toString(36).slice(2, 6),
        scope,
        targetId: String(targetId),
        author: u ? u.name : 'SAYRØ Reader',
        uid: myUid,
        avatarUrl: sanitizeURL(prof.avatarUrl || ''),
        avatarEmoji: prof.avatarEmoji || '⚡',
        avatarBg: prof.avatarBg || '#e11d48',
        text,
        spoiler: Boolean(sp && sp.checked),
        likes: 0,
        likedBy: [],
        replies: [],
        pinned: false,
        ts: now,
        updatedAt: now
      };
      bucket.unshift(newComment);
      if (inp) inp.value = '';
      if (sp) sp.checked = false;
      saveState();
      refreshCommentScope(scope, targetId);

      if (fb.ready && fb.db && fb.fsMod && fb.user && !fb.user.isAnonymous) {
        try {
          await fb.fsMod.setDoc(fb.fsMod.doc(fb.db, 'comments', newComment.id), newComment);
        } catch (err) {
          const idx = bucket.findIndex(x => x.id === newComment.id);
          if (idx >= 0) bucket.splice(idx, 1);
          saveState();
          refreshCommentScope(scope, targetId);
          logSiteError('Post Comment', (err && (err.code || err.message)) || 'Failed to publish comment');
          showToast(state.lang === 'ar' ? 'تعذر نشر التعليق في السحابة (تحقق من قواعد Firestore)' : 'Failed to publish comment', 'danger');
        }
      }
    }

    let pendingDeleteCommentKey = null;

    function canDeleteCommentItem(item) {
      if (!item || item.deleted) return false;
      const uid = getCurrentUid();
      if (!uid) return false;
      if (ownerUnlocked && isCloudOwner()) return true;
      return Boolean(item.uid && item.uid !== 'guest' && uid === item.uid);
    }

    function requestDeleteComment(scope, targetId, cid, replyId) {
      const bucket = getCommentBucket(scope, targetId);
      const c = bucket.find(x => x.id === cid);
      const targetItem = replyId ? (c && Array.isArray(c.replies) ? c.replies.find(r => r && r.id === replyId) : null) : c;
      if (!canDeleteCommentItem(targetItem)) {
        showToast(state.lang === 'ar' ? 'لا تملك صلاحية حذف هذا التعليق' : 'You do not have permission to delete this comment', 'danger');
        return;
      }
      const key = `${scope}:${targetId}:${cid}:${replyId || ''}`;
      pendingDeleteCommentKey = (pendingDeleteCommentKey === key) ? null : key;
      refreshCommentScope(scope, targetId);
    }

    function cancelDeleteComment(scope, targetId) {
      pendingDeleteCommentKey = null;
      refreshCommentScope(scope, targetId);
    }

    function scrollToCommentNode(nodeDomId) {
      if (!nodeDomId) return;
      const el = document.getElementById(nodeDomId);
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.remove('sh-msg-highlight');
      void el.offsetWidth;
      el.classList.add('sh-msg-highlight');
    }

    function buildReplyTree(replies) {
      const list = pruneDeadDeletedReplies(Array.isArray(replies) ? replies.filter(r => r && r.id) : []);
      const byId = new Map();
      list.forEach(r => byId.set(r.id, { reply: r, children: [] }));
      const roots = [];

      const hasCycle = (childId, parentId) => {
        let cur = parentId;
        const seen = new Set([childId]);
        while (cur) {
          if (seen.has(cur)) return true;
          seen.add(cur);
          const pNode = byId.get(cur);
          cur = pNode && pNode.reply ? pNode.reply.parentId : null;
        }
        return false;
      };

      list.forEach(r => {
        const node = byId.get(r.id);
        const pid = r.parentId || null;
        if (pid && byId.has(pid) && !hasCycle(r.id, pid)) {
          byId.get(pid).children.push(node);
        } else {
          roots.push(node);
        }
      });

      const sortTree = (arr) => {
        arr.sort((a, b) => Number(a.reply.ts || 0) - Number(b.reply.ts || 0));
        arr.forEach(n => sortTree(n.children));
      };
      sortTree(roots);
      return { roots, byId };
    }

    function pruneDeadDeletedReplies(replies) {
      const arr = Array.isArray(replies) ? replies.slice() : [];
      let changed = true;
      while (changed) {
        changed = false;
        const referencedParents = new Set(arr.map(r => r && r.parentId).filter(Boolean));
        for (let i = arr.length - 1; i >= 0; i--) {
          if (arr[i] && arr[i].deleted && !referencedParents.has(arr[i].id)) {
            arr.splice(i, 1);
            changed = true;
          }
        }
      }
      return arr;
    }

    const inFlightCommentLikes = new Set();

    async function toggleCommentLike(scope, targetId, cid, replyId) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق للتفاعل مع التعليقات.', 'Sign in with a verified account to like comments.')) return;
      const likeKey = replyId ? `${cid}__${replyId}` : cid;
      if (inFlightCommentLikes.has(likeKey)) return;
      const bucket = getCommentBucket(scope, targetId);
      const c = bucket.find(x => x.id === cid);
      if (!c) return;
      const uid = getCurrentUid();
      if (!uid) return;
      const targetObj = replyId ? ((c.replies || []).find(r => r.id === replyId)) : c;
      if (!targetObj || targetObj.deleted) return;
      if (!state.likedComments) state.likedComments = {};
      if (!Array.isArray(targetObj.likedBy)) targetObj.likedBy = [];

      const prevLikedBy = targetObj.likedBy.slice();
      const prevLikes = Number(targetObj.likes || 0);
      const prevLocalFlag = Boolean(state.likedComments[likeKey]);
      const already = prevLikedBy.includes(uid) || prevLocalFlag;

      if (already) {
        delete state.likedComments[likeKey];
        targetObj.likedBy = prevLikedBy.filter(x => x !== uid);
        targetObj.likes = Math.max(0, targetObj.likedBy.length);
      } else {
        state.likedComments[likeKey] = true;
        targetObj.likedBy = Array.from(new Set(prevLikedBy.concat([uid])));
        targetObj.likes = targetObj.likedBy.length;
      }
      saveState();
      refreshCommentScope(scope, targetId);

      if (fb.ready && fb.db && fb.fsMod && fb.user && !fb.user.isAnonymous && typeof fb.fsMod.runTransaction === 'function') {
        inFlightCommentLikes.add(likeKey);
        try {
          const ref = fb.fsMod.doc(fb.db, 'comments', String(c.id));
          let syncedLikedBy = null;
          await fb.fsMod.runTransaction(fb.db, async (tx) => {
            const snap = await tx.get(ref);
            const now = Date.now();
            if (!snap.exists()) {
              throw new Error('COMMENT_DELETED');
            }
            const data = snap.data() || {};
            if (replyId) {
              const remoteReplies = Array.isArray(data.replies) ? data.replies.map(r => Object.assign({}, r)) : [];
              const rTarget = remoteReplies.find(r => r && r.id === replyId);
              if (!rTarget || rTarget.deleted) return;
              const curList = Array.isArray(rTarget.likedBy) ? rTarget.likedBy.slice() : [];
              const nextList = curList.includes(uid) ? curList.filter(x => x !== uid) : curList.concat([uid]);
              rTarget.likedBy = nextList;
              rTarget.likes = nextList.length;
              syncedLikedBy = nextList;
              tx.update(ref, { replies: remoteReplies, updatedAt: now });
            } else {
              const curList = Array.isArray(data.likedBy) ? data.likedBy.slice() : [];
              const nextList = curList.includes(uid) ? curList.filter(x => x !== uid) : curList.concat([uid]);
              syncedLikedBy = nextList;
              tx.update(ref, { likedBy: nextList, likes: nextList.length, updatedAt: now });
            }
          });
          if (Array.isArray(syncedLikedBy)) {
            targetObj.likedBy = syncedLikedBy;
            targetObj.likes = syncedLikedBy.length;
            if (syncedLikedBy.includes(uid)) state.likedComments[likeKey] = true;
            else delete state.likedComments[likeKey];
            saveState();
            syncUserCloudProfile();
            refreshCommentScope(scope, targetId);
          }
        } catch (err) {
          targetObj.likedBy = prevLikedBy;
          targetObj.likes = prevLikes;
          if (prevLocalFlag) state.likedComments[likeKey] = true;
          else delete state.likedComments[likeKey];
          saveState();
          refreshCommentScope(scope, targetId);
          logSiteError('Comment Like', (err && (err.code || err.message)) || 'Failed to sync comment like');
          showToast(state.lang === 'ar' ? 'تعذر حفظ الإعجاب في السحابة — حاول مجدداً' : 'Failed to save like to cloud', 'danger');
        } finally {
          inFlightCommentLikes.delete(likeKey);
        }
      } else {
        syncUserCloudProfile();
      }
    }

    function toggleReplyForm(scope, targetId, cid, parentReplyId = '') {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق للرد على التعليقات.', 'Sign in with a verified account to reply.')) return;
      const pid = parentReplyId ? String(parentReplyId) : '';
      const key = `${scope}:${targetId}:${cid}:${pid}`;
      activeReplyTarget = (activeReplyTarget === key) ? null : key;
      pendingDeleteCommentKey = null;
      refreshCommentScope(scope, targetId);
      if (activeReplyTarget === key) {
        const inpId = `rep-inp-${scope}-${cid}${pid ? '-' + pid : ''}`;
        setTimeout(() => document.getElementById(inpId)?.focus(), 40);
      }
    }

    const inFlightReplyOps = new Set();

    async function submitCommentReply(scope, targetId, cid, inputId, spoilerId, parentReplyId = '') {
      const inp = document.getElementById(inputId);
      const sp = document.getElementById(spoilerId);
      const text = (inp ? inp.value.trim() : '').slice(0, 800);
      if (!text) return;
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق للرد على التعليقات.', 'Sign in with a verified account to reply.')) return;
      if (inFlightReplyOps.has(cid)) return;
      const bucket = getCommentBucket(scope, targetId);
      const c = bucket.find(x => x.id === cid);
      if (!c) return;
      if (!Array.isArray(c.replies)) c.replies = [];
      const u = getActiveUser();
      const prof = state.userProfile || {};
      const pid = parentReplyId ? String(parentReplyId) : null;
      const parentReply = pid ? c.replies.find(x => x && x.id === pid) : null;
      const replyToUid = parentReply ? (parentReply.uid || '') : (c.uid || '');
      const replyToAuthor = parentReply ? (parentReply.author || '') : (c.author || '');

      const prevReplies = c.replies.map(r => Object.assign({}, r));
      const replyObj = {
        id: 'rep-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
        parentId: parentReply ? parentReply.id : null,
        replyToUid,
        replyToAuthor,
        author: u ? u.name : 'SAYRØ Reader',
        uid: getCurrentUid(),
        avatarUrl: sanitizeURL(prof.avatarUrl || ''),
        avatarEmoji: prof.avatarEmoji || '⚡',
        avatarBg: prof.avatarBg || '#e11d48',
        text,
        spoiler: Boolean(sp && sp.checked),
        likes: 0,
        likedBy: [],
        deleted: false,
        ts: Date.now()
      };
      c.replies.push(replyObj);
      activeReplyTarget = null;
      saveState();
      refreshCommentScope(scope, targetId);

      if (fb.ready && fb.db && fb.fsMod && typeof fb.fsMod.runTransaction === 'function') {
        inFlightReplyOps.add(cid);
        try {
          const ref = fb.fsMod.doc(fb.db, 'comments', String(c.id));
          let syncedReplies = null;
          await fb.fsMod.runTransaction(fb.db, async (tx) => {
            const snap = await tx.get(ref);
            if (!snap.exists()) throw new Error('COMMENT_DELETED');
            const data = snap.data() || {};
            const remoteReplies = Array.isArray(data.replies) ? data.replies.slice() : [];
            remoteReplies.push(replyObj);
            syncedReplies = remoteReplies;
            tx.update(ref, { replies: remoteReplies, updatedAt: Date.now() });
          });
          if (Array.isArray(syncedReplies)) {
            c.replies = syncedReplies;
            saveState();
            refreshCommentScope(scope, targetId);
          }
        } catch (err) {
          const isDeleted = Boolean(err && (err.message === 'COMMENT_DELETED' || err.code === 'not-found'));
          if (isDeleted) {
            const idx = bucket.findIndex(x => x.id === cid);
            if (idx >= 0) bucket.splice(idx, 1);
            saveState();
            refreshCommentScope(scope, targetId);
            showToast(state.lang === 'ar' ? 'تم حذف التعليق الأصلي بالفعل' : 'The original comment was already deleted', 'danger');
          } else {
            c.replies = prevReplies;
            saveState();
            refreshCommentScope(scope, targetId);
            logSiteError('Comment Reply', (err && (err.code || err.message)) || 'Failed to sync reply');
            showToast(state.lang === 'ar' ? 'تعذر إرسال الرد إلى السحابة — حاول مجدداً' : 'Failed to post reply to cloud — please retry', 'danger');
          }
        } finally {
          inFlightReplyOps.delete(cid);
        }
      }
    }

    async function deleteScopedComment(scope, targetId, cid, replyId) {
      pendingDeleteCommentKey = null;
      const bucket = getCommentBucket(scope, targetId);
      if (replyId) {
        if (inFlightReplyOps.has(cid)) return;
        const c = bucket.find(x => x.id === cid);
        const targetRep = (c && Array.isArray(c.replies)) ? c.replies.find(r => r && r.id === replyId) : null;
        if (!canDeleteCommentItem(targetRep)) {
          showToast(state.lang === 'ar' ? 'لا تملك صلاحية حذف هذا الرد' : 'You do not have permission to delete this reply', 'danger');
          return;
        }
        if (c && Array.isArray(c.replies)) {
          const prevReplies = c.replies.map(r => Object.assign({}, r));
          const hasChildren = c.replies.some(r => r && r.parentId === replyId && !r.deleted);
          if (hasChildren) {
            targetRep.deleted = true;
            targetRep.text = '';
            targetRep.spoiler = false;
            targetRep.likes = 0;
            targetRep.likedBy = [];
          } else {
            c.replies = c.replies.filter(r => r && r.id !== replyId);
          }
          saveState();
          refreshCommentScope(scope, targetId);

          if (fb.ready && fb.db && fb.fsMod && typeof fb.fsMod.runTransaction === 'function') {
            inFlightReplyOps.add(cid);
            try {
              const ref = fb.fsMod.doc(fb.db, 'comments', String(c.id));
              let syncedReplies = null;
              await fb.fsMod.runTransaction(fb.db, async (tx) => {
                const snap = await tx.get(ref);
                if (!snap.exists()) throw new Error('COMMENT_DELETED');
                const data = snap.data() || {};
                let remoteReplies = Array.isArray(data.replies) ? data.replies.map(r => Object.assign({}, r)) : [];
                const rTarget = remoteReplies.find(r => r && r.id === replyId);
                if (!rTarget) {
                  syncedReplies = remoteReplies;
                  return;
                }
                if (!canDeleteCommentItem(rTarget)) throw new Error('FORBIDDEN_DELETE');
                const remoteHasChildren = remoteReplies.some(r => r && r.parentId === replyId && !r.deleted);
                if (remoteHasChildren) {
                  rTarget.deleted = true;
                  rTarget.text = '';
                  rTarget.spoiler = false;
                  rTarget.likes = 0;
                  rTarget.likedBy = [];
                } else {
                  remoteReplies = remoteReplies.filter(r => r && r.id !== replyId);
                }
                syncedReplies = remoteReplies;
                tx.update(ref, { replies: remoteReplies, updatedAt: Date.now() });
              });
              if (Array.isArray(syncedReplies)) {
                c.replies = syncedReplies;
                saveState();
                refreshCommentScope(scope, targetId);
              }
            } catch (err) {
              const isDeleted = Boolean(err && (err.message === 'COMMENT_DELETED' || err.code === 'not-found'));
              if (isDeleted) {
                const idx = bucket.findIndex(x => x.id === cid);
                if (idx >= 0) bucket.splice(idx, 1);
                saveState();
                refreshCommentScope(scope, targetId);
              } else {
                c.replies = prevReplies;
                saveState();
                refreshCommentScope(scope, targetId);
                logSiteError('Delete Reply', (err && (err.code || err.message)) || 'Failed to delete reply');
                showToast(state.lang === 'ar' ? 'تعذر حذف الرد من السحابة — حاول مجدداً' : 'Failed to delete reply from cloud', 'danger');
              }
            } finally {
              inFlightReplyOps.delete(cid);
            }
          }
        }
      } else {
        const idx = bucket.findIndex(x => x.id === cid);
        const targetComment = idx >= 0 ? bucket[idx] : null;
        if (!canDeleteCommentItem(targetComment)) {
          showToast(state.lang === 'ar' ? 'لا تملك صلاحية حذف هذا التعليق' : 'You do not have permission to delete this comment', 'danger');
          return;
        }
        const hasActiveReplies = Boolean(targetComment && Array.isArray(targetComment.replies) && targetComment.replies.some(r => r && !r.deleted));
        if (hasActiveReplies) {
          targetComment.deleted = true;
          targetComment.text = '';
          targetComment.spoiler = false;
          targetComment.likes = 0;
          targetComment.likedBy = [];
          saveState();
          refreshCommentScope(scope, targetId);
          await syncCommentCloudUpdate(targetComment, { deleted: true, text: '', spoiler: false, likes: 0, likedBy: [] });
          return;
        }
        bucket.splice(idx, 1);
        saveState();
        refreshCommentScope(scope, targetId);
        if (fb.ready && fb.db && fb.fsMod && fb.user && !fb.user.isAnonymous) {
          try {
            await fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, 'comments', String(cid)));
          } catch (err) {
            if (!err || err.code !== 'not-found') {
              bucket.splice(Math.min(idx, bucket.length), 0, targetComment);
              saveState();
              refreshCommentScope(scope, targetId);
              logSiteError('Delete Comment', (err && (err.code || err.message)) || 'Failed to delete comment');
              showToast(state.lang === 'ar' ? 'تعذر حذف التعليق من السحابة — حاول مجدداً' : 'Failed to delete comment from cloud', 'danger');
            }
          }
        }
      }
    }

    async function togglePinComment(scope, targetId, cid) {
      if (!ownerUnlocked || !isCloudOwner()) return;
      const bucket = getCommentBucket(scope, targetId);
      const c = bucket.find(x => x.id === cid);
      if (!c) return;
      const prevPinned = Boolean(c.pinned);
      c.pinned = !prevPinned;
      saveState();
      refreshCommentScope(scope, targetId);
      const res = await syncCommentCloudUpdate(c, { pinned: Boolean(c.pinned) });
      if (!res.ok) {
        if (res.notFound) {
          const idx = bucket.findIndex(x => x.id === cid);
          if (idx >= 0) bucket.splice(idx, 1);
        } else {
          c.pinned = prevPinned;
        }
        saveState();
        refreshCommentScope(scope, targetId);
        showToast(state.lang === 'ar' ? 'تعذر تحديث تثبيت التعليق في السحابة' : 'Failed to update pinned state in cloud', 'danger');
      }
    }

    function renderCommentThreadHTML(scope, targetId, compact = false) {
      const sortMode = getCommentSortMode(scope);
      const list = sortCommentsList(getCommentBucket(scope, targetId), sortMode);
      const u = getActiveUser();
      const isAr = state.lang === 'ar';
      const MAX_VISUAL_DEPTH = 3;

      const sortTabsHTML = `
        <div class="flex flex-wrap items-center gap-1.5">
          ${[['likes', '🔥 ' + t('sortMostLiked')], ['replies', '💬 ' + t('sortMostReplied')], ['newest', '🕒 ' + t('sortNewest')]].map(([m, lbl]) =>
            `<button type="button" onclick="setCommentSort('${scope}', '${m}')" class="px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${sortMode === m ? 'accent-bg border-transparent text-white shadow' : 'bg-[#0a0b0f] border-white/10 text-zinc-400 hover:text-white'}">${lbl}</button>`
          ).join('')}
        </div>`;

      if (!list.length) {
        return `${sortTabsHTML}<p class="text-xs text-zinc-500 text-center py-5">${t('noCommentsYet')}</p>`;
      }

      const renderReplyFormBox = (cid, pid, replyingToName) => {
        const repInpId = `rep-inp-${scope}-${cid}${pid ? '-' + pid : ''}`;
        const repSpId = `rep-sp-${scope}-${cid}${pid ? '-' + pid : ''}`;
        return `
          <div class="mt-2 p-2.5 rounded-xl bg-[#090b10] border border-white/15 space-y-2 animate-modal-in">
            <div class="flex items-center justify-between gap-2 text-[10px]">
              <span class="text-zinc-400 font-bold truncate">↩ ${isAr ? 'الرد على' : 'Replying to'} <strong class="text-zinc-200">${escapeHTML(replyingToName || '')}</strong></span>
              <button type="button" data-scope="${escapeHTML(scope)}" data-target-id="${escapeHTML(targetId)}" data-cid="${escapeHTML(cid)}" data-pid="${escapeHTML(pid || '')}" onclick="toggleReplyForm(this.dataset.scope, this.dataset.targetId, this.dataset.cid, this.dataset.pid)" class="text-zinc-400 hover:text-white px-1">✕</button>
            </div>
            <textarea id="${escapeHTML(repInpId)}" rows="2" placeholder="${escapeHTML(t('writeReplyPh'))}" class="w-full bg-[#12141c] border border-white/12 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-white/30"></textarea>
            <div class="flex items-center justify-between gap-2">
              <label class="flex items-center gap-1.5 text-[11px] text-zinc-400 cursor-pointer"><input id="${escapeHTML(repSpId)}" type="checkbox" class="accent-rose-600" /><span>${t('spoilerLbl')}</span></label>
              <button type="button" data-scope="${escapeHTML(scope)}" data-target-id="${escapeHTML(targetId)}" data-cid="${escapeHTML(cid)}" data-pid="${escapeHTML(pid || '')}" data-inp-id="${escapeHTML(repInpId)}" data-sp-id="${escapeHTML(repSpId)}" onclick="submitCommentReply(this.dataset.scope, this.dataset.targetId, this.dataset.cid, this.dataset.inpId, this.dataset.spId, this.dataset.pid)" class="px-3.5 py-1.5 rounded-lg accent-bg text-white text-xs font-bold active:scale-95">${t('sendReply')}</button>
            </div>
          </div>`;
      };

      const renderReplyNode = (c, node, depth) => {
        const r = node.reply;
        const rDomId = `cmt-${scope}-${c.id}-${r.id}`;
        const parentDomId = r.parentId ? `cmt-${scope}-${c.id}-${r.parentId}` : `cmt-${scope}-${c.id}`;
        const replyToLabel = r.replyToAuthor || (r.parentId ? '' : c.author) || '';
        const authUid = getCurrentUid();
        const rLiked = Boolean(authUid && ((Array.isArray(r.likedBy) && r.likedBy.includes(authUid)) || (state.likedComments && state.likedComments[`${c.id}__${r.id}`])));
        const canDelR = canDeleteCommentItem(r);
        const replyKey = `${scope}:${targetId}:${c.id}:${r.id}`;
        const isReplyingHere = activeReplyTarget === replyKey;
        const delKey = `${scope}:${targetId}:${c.id}:${r.id}`;
        const isConfirmDel = pendingDeleteCommentKey === delKey;

        const childrenHTML = node.children.length
          ? (depth < MAX_VISUAL_DEPTH
              ? `<div class="comment-thread-branch mt-2 space-y-2">${node.children.map(ch => renderReplyNode(c, ch, depth + 1)).join('')}</div>`
              : `<div class="mt-2 space-y-2">${node.children.map(ch => renderReplyNode(c, ch, depth + 1)).join('')}</div>`)
          : '';

        if (r.deleted) {
          return `
            <div id="${escapeHTML(rDomId)}" class="comment-thread-node">
              <div class="px-3 py-2 rounded-xl bg-[#0a0b0f]/55 border border-white/[0.05] text-[11px] text-zinc-500 italic">
                ${isAr ? 'تم حذف هذا الرد' : 'This reply was deleted'}
              </div>
              ${childrenHTML}
            </div>`;
        }

        return `
          <div id="${escapeHTML(rDomId)}" class="comment-thread-node">
            <div class="p-2.5 sm:p-3 rounded-xl bg-[#0b0d14]/90 border border-white/[0.07] space-y-1.5 transition">
              <div class="flex items-center justify-between gap-2 text-[10px]">
                <div class="flex flex-wrap items-center gap-1.5 min-w-0">
                  ${renderAvatarBadge('w-5 h-5', 'text-[9px]', r.avatarUrl, r.avatarEmoji || (r.author || 'U').charAt(0), r.avatarBg, (r.author || 'U').charAt(0))}
                  <button type="button" data-arg="${escapeHTML(r.uid || '')}" onclick="openPublicProfile(this.dataset.arg)" class="font-bold text-white hover:underline truncate max-w-[130px]">${escapeHTML(r.author)}</button>
                  ${isVerifiedFounderUid(r.uid) ? ownerBadgeHTML() : ''}
                  ${replyToLabel ? `
                    <button type="button" data-arg="${escapeHTML(parentDomId)}" onclick="scrollToCommentNode(this.dataset.arg)" class="inline-flex items-center gap-0.5 text-[10px] font-semibold text-zinc-500 hover:text-zinc-300 transition truncate max-w-[135px]" title="${isAr ? 'الانتقال للرسالة الأصلية' : 'Jump to parent'}">
                      <span>↩</span><span class="truncate">${escapeHTML(replyToLabel)}</span>
                    </button>` : ''}
                </div>
                <span class="text-zinc-500 shrink-0">${timeAgo(r.ts)}</span>
              </div>
              <p onclick="this.classList.add('revealed')" class="text-[11px] sm:text-xs text-zinc-200 leading-relaxed break-words whitespace-pre-wrap ${r.spoiler ? 'spoiler-blur' : ''}" title="${r.spoiler ? escapeHTML(t('spoilerClick')) : ''}">${escapeHTML(r.text)}</p>
              <div class="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[10px]">
                <div class="flex items-center gap-2">
                  <button type="button" data-scope="${escapeHTML(scope)}" data-target-id="${escapeHTML(targetId)}" data-cid="${escapeHTML(c.id)}" data-rid="${escapeHTML(r.id)}" onclick="toggleCommentLike(this.dataset.scope, this.dataset.targetId, this.dataset.cid, this.dataset.rid)" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-bold active:scale-90 transition ${rLiked ? 'accent-bg border-transparent text-white' : 'bg-[#12141c] border-white/10 text-zinc-400 hover:text-white'}">♥ <span class="font-latin">${r.likes || 0}</span></button>
                  <button type="button" data-scope="${escapeHTML(scope)}" data-target-id="${escapeHTML(targetId)}" data-cid="${escapeHTML(c.id)}" data-rid="${escapeHTML(r.id)}" onclick="openCommentReportModal(this.dataset.scope, this.dataset.targetId, this.dataset.cid, this.dataset.rid)" class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border bg-[#12141c] border-white/10 text-zinc-400 hover:text-rose-300 text-[9.5px] font-bold transition" title="Report">🚩</button>
                  <button type="button" data-scope="${escapeHTML(scope)}" data-target-id="${escapeHTML(targetId)}" data-cid="${escapeHTML(c.id)}" data-pid="${escapeHTML(r.id)}" onclick="toggleReplyForm(this.dataset.scope, this.dataset.targetId, this.dataset.cid, this.dataset.pid)" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border font-bold transition ${isReplyingHere ? 'accent-soft-bg accent-border text-white' : 'bg-[#12141c] border-white/10 text-zinc-400 hover:text-white'}">💬 ${t('replyBtn')}</button>
                </div>
                ${canDelR ? (isConfirmDel ? `
                  <div class="inline-flex items-center gap-1.5 bg-rose-500/10 border border-rose-500/35 rounded-full px-2 py-0.5 animate-modal-in">
                    <span class="text-rose-200 font-bold">${isAr ? 'حذف الرد؟' : 'Delete?'}</span>
                    <button type="button" data-scope="${escapeHTML(scope)}" data-target-id="${escapeHTML(targetId)}" data-cid="${escapeHTML(c.id)}" data-rid="${escapeHTML(r.id)}" onclick="deleteScopedComment(this.dataset.scope, this.dataset.targetId, this.dataset.cid, this.dataset.rid)" class="px-2 py-0.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-extrabold">${isAr ? 'نعم' : 'Yes'}</button>
                    <button type="button" data-scope="${escapeHTML(scope)}" data-target-id="${escapeHTML(targetId)}" onclick="cancelDeleteComment(this.dataset.scope, this.dataset.targetId)" class="px-1.5 py-0.5 rounded-full bg-white/10 text-zinc-300 font-bold">${isAr ? 'إلغاء' : 'No'}</button>
                  </div>` : `
                  <button type="button" data-scope="${escapeHTML(scope)}" data-target-id="${escapeHTML(targetId)}" data-cid="${escapeHTML(c.id)}" data-rid="${escapeHTML(r.id)}" onclick="requestDeleteComment(this.dataset.scope, this.dataset.targetId, this.dataset.cid, this.dataset.rid)" class="px-2 py-0.5 rounded-full bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 font-bold transition">🗑️ ${t('delete')}</button>`) : ''}
              </div>
              ${isReplyingHere ? renderReplyFormBox(c.id, r.id, r.author) : ''}
            </div>
            ${childrenHTML}
          </div>`;
      };

      return `
        ${sortTabsHTML}
        <div class="space-y-3">
          ${list.map(c => {
            const rootDomId = `cmt-${scope}-${c.id}`;
            const authUid = getCurrentUid();
            const liked = Boolean(authUid && ((Array.isArray(c.likedBy) && c.likedBy.includes(authUid)) || (state.likedComments && state.likedComments[c.id])));
            const replies = Array.isArray(c.replies) ? c.replies : [];
            const activeRepliesCount = replies.filter(r => r && !r.deleted).length;
            const { roots: replyRoots } = buildReplyTree(replies);
            const replyKey = `${scope}:${targetId}:${c.id}:`;
            const isReplying = activeReplyTarget === replyKey;
            const canDel = canDeleteCommentItem(c);
            const delKey = `${scope}:${targetId}:${c.id}:`;
            const isConfirmDel = pendingDeleteCommentKey === delKey;
            return `
              <div id="${escapeHTML(rootDomId)}" class="p-3.5 rounded-2xl ${compact ? 'bg-[#0a0b0f]' : 'bg-[#181b25]'} border ${c.pinned ? 'border-amber-500/40' : 'border-white/[0.08]'} space-y-2 transition">
                <div class="flex items-center justify-between gap-2 text-[11px]">
                  <div class="flex items-center gap-2 min-w-0">
                    ${renderAvatarBadge('w-6 h-6', 'text-[10px]', c.avatarUrl, c.avatarEmoji || (c.author || 'U').charAt(0), c.avatarBg, (c.author || 'U').charAt(0))}
                    <button type="button" data-arg="${escapeHTML(c.uid || '')}" onclick="openPublicProfile(this.dataset.arg)" class="font-bold text-white hover:underline truncate">${escapeHTML(c.author)}</button>
                    ${isVerifiedFounderUid(c.uid) ? ownerBadgeHTML() : ''}
                    ${c.pinned ? `<span class="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold">📌 ${isAr ? 'مثبّت' : 'Pinned'}</span>` : ''}
                  </div>
                  <span class="text-zinc-500 shrink-0">${timeAgo(c.ts)}</span>
                </div>
                ${c.deleted ? `<p class="text-xs text-zinc-500 italic">${isAr ? 'تم حذف هذا التعليق' : 'This comment was deleted'}</p>` : `${c.deleted ? `<p class="text-xs text-zinc-500 italic">${isAr ? 'تم حذف هذا التعليق' : 'This comment was deleted'}</p>` : `<p onclick="this.classList.add('revealed')" class="text-xs sm:text-[13px] text-zinc-200 leading-relaxed break-words whitespace-pre-wrap ${c.spoiler ? 'spoiler-blur' : ''}" title="${c.spoiler ? escapeHTML(t('spoilerClick')) : ''}">${escapeHTML(c.text)}</p>`}`}
                <div class="flex flex-wrap items-center justify-between gap-2 pt-1.5 text-[11px]">
                  <div class="flex items-center gap-2">
                    <button type="button" data-scope="${escapeHTML(scope)}" data-target-id="${escapeHTML(targetId)}" data-cid="${escapeHTML(c.id)}" onclick="toggleCommentLike(this.dataset.scope, this.dataset.targetId, this.dataset.cid, null)" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-bold transition active:scale-90 ${liked ? 'accent-bg border-transparent text-white' : 'bg-[#0a0b0f]/80 border-white/10 text-zinc-300 hover:text-white'}">♥ <span class="font-latin">${c.likes || 0}</span></button>
                    <button type="button" data-scope="${escapeHTML(scope)}" data-target-id="${escapeHTML(targetId)}" data-cid="${escapeHTML(c.id)}" onclick="openCommentReportModal(this.dataset.scope, this.dataset.targetId, this.dataset.cid, '')" class="inline-flex items-center gap-1 px-2 py-1 rounded-full border bg-[#0a0b0f]/80 border-white/10 text-zinc-400 hover:text-rose-300 text-[10px] font-bold transition" title="Report">🚩</button>
                    <button type="button" data-scope="${escapeHTML(scope)}" data-target-id="${escapeHTML(targetId)}" data-cid="${escapeHTML(c.id)}" onclick="toggleReplyForm(this.dataset.scope, this.dataset.targetId, this.dataset.cid, '')" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border font-bold transition ${isReplying ? 'accent-soft-bg accent-border text-white' : 'bg-[#0a0b0f]/80 border-white/10 text-zinc-300 hover:text-white'}">💬 ${t('replyBtn')}${activeRepliesCount ? ` (${activeRepliesCount})` : ''}</button>
                  </div>
                  <div class="flex items-center gap-3 ms-auto">
                    ${ownerUnlocked ? `<button type="button" data-scope="${escapeHTML(scope)}" data-target-id="${escapeHTML(targetId)}" data-cid="${escapeHTML(c.id)}" onclick="togglePinComment(this.dataset.scope, this.dataset.targetId, this.dataset.cid)" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10px] font-bold transition ${c.pinned ? 'bg-amber-500/20 border-amber-500/40 text-amber-200' : 'bg-[#0a0b0f]/80 border-white/10 text-amber-300 hover:bg-amber-500/15'}">📌 ${c.pinned ? (isAr ? 'إلغاء التثبيت' : 'Unpin') : (isAr ? 'تثبيت' : 'Pin')}</button>` : ''}
                    ${canDel ? (isConfirmDel ? `
                      <div class="inline-flex items-center gap-1.5 bg-rose-500/15 border border-rose-500/40 rounded-full px-2.5 py-0.5 text-[10px] animate-modal-in">
                        <span class="text-rose-200 font-bold">${isAr ? 'تأكيد الحذف؟' : 'Delete?'}</span>
                        <button type="button" data-scope="${escapeHTML(scope)}" data-target-id="${escapeHTML(targetId)}" data-cid="${escapeHTML(c.id)}" onclick="deleteScopedComment(this.dataset.scope, this.dataset.targetId, this.dataset.cid, null)" class="px-2 py-0.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white font-extrabold">${isAr ? 'نعم' : 'Yes'}</button>
                        <button type="button" data-scope="${escapeHTML(scope)}" data-target-id="${escapeHTML(targetId)}" onclick="cancelDeleteComment(this.dataset.scope, this.dataset.targetId)" class="px-2 py-0.5 rounded-full bg-white/10 text-zinc-200 font-bold">${isAr ? 'إلغاء' : 'Cancel'}</button>
                      </div>` : `
                      <button type="button" data-scope="${escapeHTML(scope)}" data-target-id="${escapeHTML(targetId)}" data-cid="${escapeHTML(c.id)}" onclick="requestDeleteComment(this.dataset.scope, this.dataset.targetId, this.dataset.cid, '')" class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/25 text-rose-300 text-[10px] font-bold transition">🗑️ ${t('delete')}</button>`) : ''}
                  </div>
                </div>
                ${isReplying ? renderReplyFormBox(c.id, '', c.author) : ''}
                ${replyRoots.length ? `
                  <div class="comment-thread-branch mt-2.5 space-y-2">
                    ${replyRoots.map(node => renderReplyNode(c, node, 1)).join('')}
                  </div>` : ''}
              </div>`;
          }).join('')}
        </div>`;
    }

    function postWorkComment(mangaId) { postScopedComment('work', mangaId, 'work-comment-input', 'work-comment-spoiler'); }
    function likeWorkComment(mangaId, cid) { toggleCommentLike('work', mangaId, cid, null); }
    function deleteWorkComment(mangaId, cid) { deleteScopedComment('work', mangaId, cid, null); }

    function getRatingVerdictLabel(score) {
      const s = Number(score || 0);
      if (!s) return '';
      const isAr = state.lang === 'ar';
      if (s === 10) return isAr ? 'أسطوري 🏆' : 'Masterpiece 🏆';
      if (s === 9) return isAr ? 'تحفة فنية ✨' : 'Exceptional ✨';
      if (s === 8) return isAr ? 'ممتاز 🔥' : 'Great 🔥';
      if (s === 7) return isAr ? 'جيد جداً 👍' : 'Very Good 👍';
      if (s >= 5) return isAr ? 'مقبول' : 'Decent';
      return isAr ? 'دون التوقع' : 'Below Avg';
    }

    function jumpToBrowseGenre(genreKey) {
      if (!genreKey) return;
      sayroHaptic(8);
      closeDetailModal();
      Object.assign(filterState, {
        query: '', format: 'all', status: 'all', hasChapters: false,
        sort: 'popular', includeGenres: [genreKey], excludeGenres: []
      });
      switchView('browse');
      showToast(state.lang === 'ar' ? `✨ عرض أعمال تصنيف: ${genreLabel(genreKey)}` : `✨ Browsing genre: ${genreLabel(genreKey)}`);
    }

    function updateDetailRatingBox(mangaId) {
      const box = document.getElementById('detail-rating-box');
      if (!box) return;
      const rObj = state.sayroRatings[mangaId] || { sum: 0, count: 0, userScore: null };
      const sayroAvg = rObj.count ? (rObj.sum / rObj.count).toFixed(1) : '—';
      const verdict = getRatingVerdictLabel(rObj.userScore);
      box.innerHTML = `
        <div class="flex items-center gap-3.5">
          <div class="min-w-[60px] px-3 py-2 rounded-2xl accent-soft-bg border accent-border/35 text-center shadow-inner">
            <div class="text-xl font-black accent-text font-latin leading-none">${sayroAvg}</div>
            <div class="text-[9.5px] font-bold text-zinc-400 mt-1">${rObj.count} ${t('voters')}</div>
          </div>
          <div>
            <div class="flex flex-wrap items-center gap-2">
              <h3 class="text-xs sm:text-sm font-extrabold text-white flex items-center gap-1.5"><span>★</span><span>${t('sayroRating')}</span></h3>
              ${rObj.userScore ? `<button type="button" data-work-id="${escapeHTML(mangaId)}" onclick="sayroHaptic(6);rateWorkSayro(this.dataset.workId, 0)" class="px-2 py-0.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-[10px] font-extrabold text-rose-300 active:scale-95 transition">✕ ${state.lang === 'ar' ? 'إزالة التقييم' : 'Remove'}</button>` : ''}
            </div>
            <p class="text-[11px] font-semibold mt-0.5 ${rObj.userScore ? 'text-amber-300' : 'text-zinc-400'}">${rObj.userScore ? `${t('yourScore')} ${rObj.userScore}/10 • ${verdict}` : t('rateWork')}</p>
          </div>
        </div>
        <div class="flex flex-wrap gap-1.5">
          ${[1,2,3,4,5,6,7,8,9,10].map(n => `<button type="button" data-work-id="${escapeHTML(mangaId)}" data-score="${n}" title="${rObj.userScore === n ? (state.lang === 'ar' ? 'اضغط مجدداً لإزالة تقييمك' : 'Tap again to remove rating') : ''}" onclick="sayroHaptic(8);rateWorkSayro(this.dataset.workId, Number(this.dataset.score))" class="score-chip w-8 h-8 rounded-xl text-xs font-extrabold font-latin border ${rObj.userScore === n ? 'accent-bg border-transparent text-white shadow-lg scale-105' : 'bg-[#12141c] border-white/10 text-zinc-300'}">${n}</button>`).join('')}
        </div>`;
    }

    function renderSeasonNavCards(work) {
      if (!work) return '';
      const isAr = state.lang === 'ar';
      const chain = getFranchiseWatchOrder(work);
      const adaptations = getRelatedAdaptations(work);
      const hasChain = chain.length >= 2;
      if (!hasChain && !adaptations.length) return '';

      const curIdx = chain.findIndex(x => x.id === work.id);
      const prevM = (curIdx > 0) ? chain[curIdx - 1] : null;
      const nextM = (curIdx >= 0 && curIdx < chain.length - 1) ? chain[curIdx + 1] : null;
      const years = chain.map(x => Number(x.year || 0)).filter(y => y > 1900);
      const yearRange = years.length >= 2 && Math.min(...years) !== Math.max(...years)
        ? `${Math.min(...years)} – ${Math.max(...years)}`
        : (years[0] ? String(years[0]) : '');

      const getStepLabel = (item, direction) => {
        const role = classifyFranchiseRole(item);
        const dirLbl = direction === 'prev' ? (isAr ? 'السابق' : 'Previous') : (isAr ? 'التالي' : 'Up Next');
        const roleTxt = isAr ? role.badgeAr : role.badgeEn;
        if (role.kind === 'ova' || role.kind === 'movie' || role.kind === 'special') {
          return `${dirLbl} (${roleTxt})`;
        }
        return `${dirLbl} • ${roleTxt}`;
      };

      const chainHTML = hasChain ? `
        <div class="obsidian-capsule p-4 sm:p-5 rounded-2xl space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-8 h-8 rounded-xl accent-soft-bg border accent-border/35 flex items-center justify-center text-sm shrink-0">🎞️</span>
              <div class="min-w-0">
                <h4 class="text-xs sm:text-sm font-extrabold text-white truncate">${isAr ? 'ترتيب المشاهدة وأجزاء السلسلة' : 'Watch Order & Series Timeline'}</h4>
                <p class="text-[10.5px] text-zinc-400 font-semibold">${isAr ? `مرتّبة زمنياً لتعرف بالضبط ماذا تتابع بعد ذلك${yearRange ? ` • ${yearRange}` : ''}` : `Chronological watch order${yearRange ? ` • ${yearRange}` : ''}`}</p>
              </div>
            </div>
            <span class="px-2.5 py-1 rounded-full accent-soft-bg border accent-border/35 text-[10.5px] font-black accent-text font-latin shrink-0">${isAr ? `الجزء ${curIdx + 1} من ${chain.length}` : `#${curIdx + 1} of ${chain.length}`}</span>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            ${prevM ? `
              <button type="button" data-arg="${escapeHTML(prevM.id)}" onclick="sayroHaptic(8);closeAnimePlayer(true);openDetailModal(this.dataset.arg)" class="p-3 rounded-2xl bg-[#141722] hover:bg-[#1c2030] border border-white/10 hover:border-white/25 flex items-center gap-3 text-start active:scale-[0.98] transition group">
                <div class="w-11 h-16 rounded-xl overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(prevM)}</div>
                <div class="min-w-0 flex-1 space-y-0.5">
                  <span class="text-[10.5px] font-extrabold text-zinc-400 block truncate">← ${escapeHTML(getStepLabel(prevM, 'prev'))}</span>
                  <h5 class="text-xs sm:text-sm font-extrabold text-white truncate group-hover:text-white">${escapeHTML(loc(prevM.title))}</h5>
                  <span class="text-[10px] text-zinc-400 font-latin block">${prevM.year || ''}${prevM.realChaptersCount ? ` • ${prevM.realChaptersCount} ${prevM.format === 'anime' ? t('episodes') : t('chapters')}` : ''}</span>
                </div>
              </button>` : `
              <div class="p-3 rounded-2xl bg-[#0a0b0f]/70 border border-white/[0.06] flex items-center gap-2.5 text-zinc-400 text-xs font-bold">
                <span class="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center text-sm shrink-0">🏁</span>
                <span class="leading-snug">${isAr ? 'أنت في نقطة البداية الرسمية لهذه السلسلة' : 'Official starting point of this series'}</span>
              </div>`}

            ${nextM ? `
              <button type="button" data-arg="${escapeHTML(nextM.id)}" onclick="sayroHaptic(8);closeAnimePlayer(true);openDetailModal(this.dataset.arg)" class="p-3 rounded-2xl bg-gradient-to-br from-[#1b1522] to-[#121520] hover:brightness-110 border accent-border/60 flex items-center gap-3 text-start active:scale-[0.98] transition shadow-lg group">
                <div class="w-11 h-16 rounded-xl overflow-hidden shrink-0 border border-white/15 shadow">${renderCoverMedia(nextM)}</div>
                <div class="min-w-0 flex-1 space-y-0.5">
                  <span class="text-[10.5px] font-black accent-text block truncate">${escapeHTML(getStepLabel(nextM, 'next'))} →</span>
                  <h5 class="text-xs sm:text-sm font-extrabold text-white truncate">${escapeHTML(loc(nextM.title))}</h5>
                  <span class="text-[10px] text-zinc-300 font-latin block">${nextM.year || ''}${nextM.realChaptersCount ? ` • ${nextM.realChaptersCount} ${nextM.format === 'anime' ? t('episodes') : t('chapters')}` : ''}</span>
                </div>
              </button>` : `
              <div class="p-3 rounded-2xl bg-[#0a0b0f]/70 border border-white/[0.06] flex items-center gap-2.5 text-zinc-400 text-xs font-bold">
                <span class="w-8 h-8 rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-300 flex items-center justify-center text-sm shrink-0">✓</span>
                <span class="leading-snug">${isAr ? 'هذا أحدث جزء متوفر في السلسلة حالياً' : 'Latest available installment in this series'}</span>
              </div>`}
          </div>

          <div class="space-y-2 pt-2 border-t border-white/[0.07]">
            <p class="text-[11px] font-bold text-zinc-400">${isAr ? 'خط السلسلة الكامل بالترتيب:' : 'Full Watch Order Timeline:'}</p>
            <div class="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
              ${chain.map((item, idx) => {
                const isCur = item.id === work.id;
                const role = classifyFranchiseRole(item);
                const roleTxt = isAr ? role.badgeAr : role.badgeEn;
                const isNextStep = idx === curIdx + 1;
                return `
                  <button type="button" data-arg="${escapeHTML(item.id)}" onclick="${isCur ? '' : 'sayroHaptic(6);closeAnimePlayer(true);openDetailModal(this.dataset.arg)'}" class="flex-none w-[205px] sm:w-[225px] p-2.5 rounded-2xl border text-start flex items-center gap-2.5 transition ${isCur ? 'bg-white/[0.09] accent-border shadow-lg cursor-default' : (isNextStep ? 'bg-[#171522] hover:bg-[#1f1c2d] border-rose-400/40 active:scale-[0.98]' : 'bg-[#0b0d14] hover:bg-[#151824] border-white/[0.08] hover:border-white/20 active:scale-[0.98]')}">
                    <div class="relative w-11 h-16 rounded-xl overflow-hidden shrink-0 border border-white/10">
                      ${renderCoverMedia(item)}
                      <span class="absolute top-1 start-1 z-[2] min-w-[20px] h-5 px-1 rounded-md ${isCur ? 'accent-bg text-white' : 'bg-black/80 text-zinc-100'} text-[10px] font-black font-latin flex items-center justify-center shadow">${idx + 1}</span>
                    </div>
                    <div class="min-w-0 flex-1 space-y-1">
                      <div class="flex items-center gap-1 flex-wrap">
                        <span class="px-1.5 py-0.5 rounded-md border text-[9.5px] font-extrabold ${role.tone}">${escapeHTML(roleTxt)}</span>
                        ${item.year ? `<span class="text-[10px] font-bold text-zinc-400 font-latin">${item.year}</span>` : ''}
                      </div>
                      <h5 class="text-[11.5px] font-extrabold text-white line-clamp-2 leading-snug">${escapeHTML(loc(item.title))}</h5>
                      ${isCur
                        ? `<span class="inline-flex items-center gap-1 text-[9.5px] font-black accent-text">● ${isAr ? 'تشاهده الآن' : 'Viewing Now'}</span>`
                        : (isNextStep ? `<span class="inline-flex items-center gap-1 text-[9.5px] font-black text-emerald-300">→ ${isAr ? 'التالي في الترتيب' : 'Next in Order'}</span>` : (item.realChaptersCount ? `<span class="text-[9.5px] text-zinc-500 font-latin">${item.realChaptersCount} ${item.format === 'anime' ? t('episodes') : t('chapters')}</span>` : ''))}
                    </div>
                  </button>`;
              }).join('')}
            </div>
          </div>
        </div>` : '';

      const adaptHTML = adaptations.length ? `
        <div class="p-3.5 sm:p-4 rounded-2xl bg-[#0e1017] border border-white/[0.08] space-y-2.5 mt-3">
          <h4 class="text-xs font-extrabold text-zinc-300 flex items-center gap-2">
            <span>${work.format === 'anime' ? '📖' : '🎬'}</span>
            <span>${work.format === 'anime' ? (isAr ? 'المانجا / المانهوا المرتبطة بهذا الأنمي' : 'Related Manga / Manhwa') : (isAr ? 'الأنمي المقتبس من هذا العمل' : 'Related Anime Adaptation')}</span>
          </h4>
          <div class="flex flex-wrap gap-2.5">
            ${adaptations.slice(0, 3).map(ad => `
              <button type="button" data-arg="${escapeHTML(ad.id)}" onclick="sayroHaptic(6);closeAnimePlayer(true);openDetailModal(this.dataset.arg)" class="flex-1 min-w-[210px] p-2.5 rounded-xl bg-[#161925] hover:bg-[#1f2436] border border-white/10 flex items-center gap-3 text-start active:scale-[0.98] transition">
                <div class="w-10 h-14 rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(ad)}</div>
                <div class="min-w-0 flex-1">
                  <span class="text-[10px] font-extrabold ${ad.format === 'anime' ? 'text-violet-300' : 'text-emerald-300'} block">${ad.format === 'anime' ? (isAr ? '🎬 أنمي' : '🎬 Anime') : (ad.format === 'manhwa' ? (isAr ? '📖 مانهوا' : '📖 Manhwa') : (isAr ? '📖 مانجا' : '📖 Manga'))} • ${ad.year || ''}</span>
                  <h5 class="text-xs font-extrabold text-white truncate mt-0.5">${escapeHTML(loc(ad.title))}</h5>
                </div>
              </button>`).join('')}
          </div>
        </div>` : '';

      return chainHTML + adaptHTML;
    }

    async function updateDetailChaptersBox(mangaId) {
      const box = document.getElementById('detail-chapters-box');
      if (!box) return;
      const work = getAllManga().find(x => x.id === mangaId);
      if (work && work.format === 'anime') {
        const isAr = state.lang === 'ar';
        const eps = getEffectiveAnimeEpisodes(work);
        const hasAniSrcEps = eps.some(ep => (ep.servers || []).some(s => s && s.isAniSrc));
        const aHist = (state.animeHistory || []).find(h => h.animeId === mangaId);
        const resumeEp = aHist ? eps.find(e => e.id === aHist.episodeId || Number(e.number) === Number(aHist.episodeNumber)) : null;
        const startEp = resumeEp || eps[0] || null;
        const resumePct = (aHist && aHist.duration) ? Math.min(100, Math.round(((aHist.currentTime || 0) / aHist.duration) * 100)) : 0;
        const arrowGo = document.documentElement.dir === 'rtl' ? 'M15 19l-7-7 7-7' : 'M9 5l7 7-7 7';

        let filteredEps = eps.slice();
        if (detailChSortDesc) filteredEps.reverse();
        const qEp = normalizeArabic((detailChSearchQuery || '').trim());
        if (qEp) {
          filteredEps = filteredEps.filter(e => normalizeArabic(`${e.number} ${e.title || ''}`).includes(qEp));
        }
        const visibleEps = filteredEps.slice(0, detailChRenderLimit);
        const remEps = filteredEps.length - visibleEps.length;

        box.innerHTML = `
          <div class="space-y-3.5">
            ${startEp ? `
              <button type="button" data-a="${escapeHTML(mangaId)}" data-b="${escapeHTML(startEp.id)}" onclick="sayroHaptic(10);openAnimePlayer(this.dataset.a, this.dataset.b)" class="w-full p-3.5 rounded-2xl accent-bg text-white flex flex-col gap-2 shadow-lg active:scale-[0.99] transition group text-start">
                <div class="w-full flex items-center justify-between gap-3">
                  <div class="flex items-center gap-3 min-w-0">
                    <span class="w-10 h-10 rounded-xl bg-black/20 flex items-center justify-center text-base shrink-0">▶</span>
                    <div class="min-w-0">
                      <span class="text-[10.5px] font-bold text-white/80 block">${resumeEp ? (isAr ? 'أكمل المشاهدة من حيث توقفت' : 'Continue Watching') : (isAr ? 'ابدأ المشاهدة الآن' : 'Start Watching Now')}</span>
                      <span class="text-sm font-black block truncate">${t('episode')} ${escapeHTML(startEp.number)}${startEp.title ? ` — ${escapeHTML(startEp.title)}` : ''}${resumeEp && resumePct > 0 ? ` (${resumePct}%)` : ''}</span>
                    </div>
                  </div>
                  <span class="w-9 h-9 rounded-full bg-black/20 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                    <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.6" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${arrowGo}"/></svg>
                  </span>
                </div>
                ${resumeEp && resumePct > 0 ? `<div class="w-full h-1.5 rounded-full bg-black/25 overflow-hidden"><div class="h-full bg-white/90 rounded-full" style="width:${resumePct}%"></div></div>` : ''}
              </button>` : ''}

            <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
              <div class="flex flex-wrap items-center gap-2">
                <h3 class="text-sm sm:text-base font-extrabold text-white">🎬 ${t('episodes')} <span class="text-zinc-400 font-latin">(${eps.length})</span></h3>
                ${hasAniSrcEps ? `<span class="px-2 py-0.5 rounded-full bg-violet-500/15 border border-violet-400/30 text-violet-300 text-[10px] font-extrabold font-latin">⚡ Multi-Server</span>` : ''}
              </div>
              <div class="flex items-center gap-1.5">
                ${eps.length > 1 ? `
                  <button type="button" onclick="toggleDetailChSort()" class="px-2.5 py-1.5 rounded-xl bg-[#0a0b0f] hover:bg-white/[0.08] border border-white/10 text-[11px] font-bold text-zinc-200 active:scale-95">${detailChSortDesc ? (isAr ? '↓ الأحدث' : '↓ Newest') : (isAr ? '↑ البداية' : '↑ First')}</button>
                  <button type="button" onclick="toggleDetailChLayout()" class="px-2.5 py-1.5 rounded-xl bg-[#0a0b0f] hover:bg-white/[0.08] border border-white/10 text-[11px] font-bold text-zinc-200 active:scale-95">${detailChLayout === 'list' ? '☰' : '⊞'}</button>
                ` : ''}
                ${(ownerUnlocked || isCloudOwner()) ? `<button type="button" data-arg="${escapeHTML(mangaId)}" onclick="closeDetailModal();openOwnerAnimeEpisodes(this.dataset.arg);" class="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/35 text-amber-300 text-[11px] font-extrabold">👑 + ${isAr ? 'حلقة' : 'Add Ep'}</button>` : ''}
              </div>
            </div>

            ${eps.length > 8 ? `
              <input type="text" value="${escapeHTML(detailChSearchQuery)}" oninput="setDetailChSearch(this.value)" placeholder="${escapeHTML(isAr ? 'ابحث برقم أو اسم الحلقة...' : 'Search episode number or title...')}" class="w-full bg-[#0a0b0f] border border-white/10 focus:border-white/25 rounded-xl px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none" />
            ` : ''}

            ${visibleEps.length ? (detailChLayout === 'list' ? `
              <div class="space-y-1.5 max-h-[380px] overflow-y-auto pe-1">
                ${visibleEps.map(ep => {
                  const srvCount = (ep.servers || []).length;
                  const isLast = Boolean(resumeEp && resumeEp.id === ep.id);
                  const subTag = ep.subUrl ? ' • AR SUB' : '';
                  return `
                    <button type="button" data-a="${escapeHTML(mangaId)}" data-b="${escapeHTML(ep.id)}" onclick="openAnimePlayer(this.dataset.a, this.dataset.b)" class="w-full p-2 rounded-2xl border text-start flex items-center gap-3 active:scale-[0.99] transition ${isLast ? 'bg-white/[0.07] accent-border' : 'bg-[#0e1017] hover:bg-[#161925] border-white/[0.07] hover:border-white/15'}">
                      <span class="min-w-[42px] h-10 px-2 rounded-xl flex items-center justify-center text-xs font-black font-latin shrink-0 ${isLast ? 'accent-bg text-white shadow' : 'bg-white/[0.06] text-zinc-100'}">${escapeHTML(ep.number)}</span>
                      <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5">
                          <span class="text-xs sm:text-[13px] font-extrabold text-white truncate">${ep.title ? escapeHTML(ep.title) : `${t('episode')} ${escapeHTML(ep.number)}`}</span>
                          ${isLast ? `<span class="px-1.5 py-0.5 rounded-full accent-soft-bg accent-text text-[9px] font-extrabold shrink-0">${isAr ? 'آخر مشاهدة' : 'Last Watched'}</span>` : ''}
                        </div>
                        <p class="text-[10.5px] text-zinc-400 mt-0.5 font-latin">${ep.title ? `${t('episode')} ${escapeHTML(ep.number)} • ` : ''}${srvCount} ${t('serversLbl')}${subTag}</p>
                      </div>
                      <span class="px-2.5 py-1 rounded-xl accent-soft-bg accent-text text-[10px] font-extrabold shrink-0">▶ ${t('watch')}</span>
                    </button>`;
                }).join('')}
              </div>` : `
              <div class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 max-h-[360px] overflow-y-auto pe-1">
                ${visibleEps.map(ep => {
                  const isLast = Boolean(resumeEp && resumeEp.id === ep.id);
                  return `
                    <button type="button" data-a="${escapeHTML(mangaId)}" data-b="${escapeHTML(ep.id)}" onclick="openAnimePlayer(this.dataset.a, this.dataset.b)" class="p-2.5 rounded-xl border text-center transition active:scale-95 ${isLast ? 'accent-bg border-transparent text-white shadow' : 'bg-[#0e1017] hover:bg-[#181b25] border-white/[0.08] text-zinc-100'}">
                      <span class="text-xs font-black font-latin block">${escapeHTML(ep.number)}</span>
                      ${ep.title ? `<span class="text-[9.5px] text-zinc-400 block truncate mt-0.5">${escapeHTML(ep.title)}</span>` : ''}
                    </button>`;
                }).join('')}
              </div>`) : `<div class="p-6 rounded-2xl bg-[#0a0b0f] border border-white/[0.06] text-center text-xs text-zinc-400">${qEp ? t('noResults') : t('noEpisodesYet')}</div>`}

            ${remEps > 0 ? `<button type="button" onclick="loadMoreDetailChapters()" class="w-full py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-extrabold text-zinc-200 active:scale-[0.99] transition">${isAr ? `عرض المزيد (+${Math.min(40, remEps)} من أصل ${remEps} حلقة متبقّية)` : `Show More (+${Math.min(40, remEps)} of ${remEps} left)`}</button>` : ''}
          </div>
          ${renderSeasonNavCards(work)}`;
        return;
      }

      const isAr = state.lang === 'ar';
      const allCh = await idbGetChaptersByManga(mangaId);
      const arCh = allCh.filter(c => (c.lang || 'ar') === 'ar');
      const enCh = allCh.filter(c => c.lang === 'en');
      const activeChList = detailChTab === 'ar' ? arCh : enCh;

      const histMatch = (state.history || []).find(h => h.mangaId === mangaId);
      const resumeCh = histMatch ? allCh.find(c => c.id === histMatch.chapterId) : null;
      const startCh = resumeCh || activeChList[0] || allCh[0] || null;
      const arrowGo = document.documentElement.dir === 'rtl' ? 'M15 19l-7-7 7-7' : 'M9 5l7 7-7 7';

      let filteredChs = activeChList.slice();
      if (detailChSortDesc) filteredChs.reverse();
      const qCh = normalizeArabic((detailChSearchQuery || '').trim());
      if (qCh) {
        filteredChs = filteredChs.filter(c => normalizeArabic(`${c.number} ${c.title || ''}`).includes(qCh));
      }
      const visibleChs = filteredChs.slice(0, detailChRenderLimit);
      const remChs = filteredChs.length - visibleChs.length;

      box.innerHTML = `
        <div class="space-y-3.5">
          ${startCh ? `
            <button type="button" data-a="${escapeHTML(mangaId)}" data-b="${escapeHTML(startCh.id)}" onclick="openRealChapter(this.dataset.a, this.dataset.b)" class="w-full p-3.5 rounded-2xl accent-bg text-white flex items-center justify-between gap-3 shadow-lg active:scale-[0.99] transition group text-start">
              <div class="flex items-center gap-3 min-w-0">
                <span class="w-10 h-10 rounded-xl bg-black/20 flex items-center justify-center text-base shrink-0">📖</span>
                <div class="min-w-0">
                  <span class="text-[10.5px] font-bold text-white/80 block">${resumeCh ? (isAr ? 'أكمل القراءة من حيث توقفت' : 'Continue Reading') : (isAr ? 'ابدأ القراءة الآن' : 'Start Reading Now')}</span>
                  <span class="text-sm font-black block truncate">${t('chapter')} ${escapeHTML(startCh.number)}${startCh.title ? ` — ${escapeHTML(startCh.title)}` : ''}${resumeCh && histMatch.page ? ` (${t('page')} ${histMatch.page})` : ''}</span>
                </div>
              </div>
              <span class="w-9 h-9 rounded-full bg-black/20 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.6" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${arrowGo}"/></svg>
              </span>
            </button>` : ''}

          <!-- Segmented Glass Language Switcher & Controls -->
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
            <div class="inline-flex items-center p-1 rounded-2xl bg-[#0a0b0f] border border-white/[0.08] gap-1">
              <button type="button" onclick="setDetailChTab('ar')" class="px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition active:scale-95 ${detailChTab === 'ar' ? 'accent-bg text-white shadow' : 'text-zinc-400 hover:text-white'}">${isAr ? 'العربية' : 'Arabic'} <span class="opacity-80 font-latin">(${arCh.length})</span></button>
              <button type="button" onclick="setDetailChTab('en')" class="px-3.5 py-1.5 rounded-xl text-xs font-extrabold transition active:scale-95 ${detailChTab === 'en' ? 'accent-bg text-white shadow' : 'text-zinc-400 hover:text-white'}">${isAr ? 'English Raw' : 'English'} <span class="opacity-80 font-latin">(${enCh.length})</span></button>
            </div>
            ${activeChList.length ? `
              <div class="flex items-center gap-1.5">
                <button type="button" onclick="toggleDetailChSort()" class="px-2.5 py-1.5 rounded-xl bg-[#0a0b0f] hover:bg-white/[0.08] border border-white/10 text-[11px] font-bold text-zinc-200 active:scale-95">${detailChSortDesc ? (isAr ? '↓ الأحدث' : '↓ Newest') : (isAr ? '↑ البداية' : '↑ First')}</button>
                <button type="button" onclick="toggleDetailChLayout()" class="px-2.5 py-1.5 rounded-xl bg-[#0a0b0f] hover:bg-white/[0.08] border border-white/10 text-[11px] font-bold text-zinc-200 active:scale-95">${detailChLayout === 'list' ? '☰' : '⊞'}</button>
                <button type="button" data-work-id="${escapeHTML(mangaId)}" data-tab="${escapeHTML(detailChTab)}" onclick="saveAllChaptersOffline(this.dataset.workId, this.dataset.tab)" class="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[11px] font-extrabold active:scale-95">⬇️ ${isAr ? 'أوفلاين' : 'Offline'}</button>
              </div>` : ''}
          </div>

          <!-- Live Circular SVG Offline Download Progress Card (Updates in-place with ZERO scroll reset!) -->
          <div id="detail-offline-progress-slot">${renderOfflineProgressBannerHTML(mangaId)}</div>

          ${activeChList.length > 8 ? `
            <input type="text" value="${escapeHTML(detailChSearchQuery)}" oninput="setDetailChSearch(this.value)" placeholder="${escapeHTML(isAr ? 'ابحث برقم أو اسم الفصل...' : 'Search chapter number or title...')}" class="w-full bg-[#0a0b0f] border border-white/10 focus:border-white/25 rounded-xl px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none" />
          ` : ''}

          ${detailChTab === 'en' ? `<div class="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-100 text-xs leading-relaxed space-y-1"><p class="font-bold">ℹ️ ${t('enRawNotice')}</p><p class="text-[11px] text-amber-200/85">${t('aiTranslatorNotice')}</p></div>` : ''}

          ${visibleChs.length ? (detailChLayout === 'list' ? `
            <div class="space-y-1.5 max-h-[380px] overflow-y-auto pe-1">
              ${visibleChs.map(ch => {
                const isOff = Boolean(state.offlineChapters && state.offlineChapters[ch.id]);
                const isLast = Boolean(resumeCh && resumeCh.id === ch.id);
                const pCnt = ch.pageCount || (Array.isArray(ch.pages) ? ch.pages.length : 0);
                return `
                  <div data-off-row="${escapeHTML(ch.id)}" class="flex items-center gap-2 rounded-2xl p-2 border transition ${isLast ? 'bg-white/[0.07] accent-border' : (isOff ? 'bg-[#12151f] border-emerald-500/30 hover:border-emerald-400/50' : 'bg-[#0e1017] hover:bg-[#161925] border-white/[0.07] hover:border-white/15')}">
                    <button type="button" data-a="${escapeHTML(mangaId)}" data-b="${escapeHTML(ch.id)}" onclick="openRealChapter(this.dataset.a, this.dataset.b)" class="flex-1 min-w-0 flex items-center gap-3 text-start active:scale-[0.99]">
                      <span class="min-w-[42px] h-10 px-2 rounded-xl flex items-center justify-center text-xs font-black font-latin shrink-0 ${isLast ? 'accent-bg text-white shadow' : 'bg-white/[0.06] text-zinc-100'}">${escapeHTML(ch.number)}</span>
                      <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-1.5">
                          <span class="text-xs sm:text-[13px] font-extrabold text-white truncate">${ch.title ? escapeHTML(ch.title) : `${t('chapter')} ${escapeHTML(ch.number)}`}</span>
                          ${isLast ? `<span class="px-1.5 py-0.5 rounded-full accent-soft-bg accent-text text-[9px] font-extrabold shrink-0">${isAr ? 'آخر قراءة' : 'Last Read'}</span>` : ''}
                        </div>
                        <p class="text-[10.5px] text-zinc-400 mt-0.5 font-latin">${ch.title ? `${t('chapter')} ${escapeHTML(ch.number)} • ` : ''}${pCnt ? `${pCnt} ${t('page')}` : ''}</p>
                      </div>
                    </button>
                    <button type="button" data-off-btn="${escapeHTML(ch.id)}" data-a="${escapeHTML(mangaId)}" data-b="${escapeHTML(ch.id)}" onclick="toggleChapterOffline(this.dataset.a, this.dataset.b)" title="${isOff ? (isAr ? 'محفوظ أوفلاين (اضغط للإزالة)' : 'Saved offline') : (isAr ? 'حفظ أوفلاين' : 'Save offline')}" class="w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold shrink-0 active:scale-90 transition ${isOff ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/35' : 'bg-white/[0.05] hover:bg-white/15 text-zinc-400 hover:text-white'}">${isOff ? '✓' : '⬇️'}</button>
                  </div>`;
              }).join('')}
            </div>` : `
            <div class="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 max-h-[360px] overflow-y-auto pe-1">
              ${visibleChs.map(ch => {
                const isLast = Boolean(resumeCh && resumeCh.id === ch.id);
                return `
                  <button type="button" data-a="${escapeHTML(mangaId)}" data-b="${escapeHTML(ch.id)}" onclick="openRealChapter(this.dataset.a, this.dataset.b)" class="p-2.5 rounded-xl border text-center transition active:scale-95 ${isLast ? 'accent-bg border-transparent text-white shadow' : 'bg-[#0e1017] hover:bg-[#181b25] border-white/[0.08] text-zinc-100'}">
                    <span class="text-xs font-black font-latin block">${escapeHTML(ch.number)}</span>
                    ${ch.title ? `<span class="text-[9.5px] text-zinc-400 block truncate mt-0.5">${escapeHTML(ch.title)}</span>` : ''}
                  </button>`;
              }).join('')}
            </div>`) : (qCh ? `<div class="p-6 rounded-2xl bg-[#0a0b0f] border border-white/[0.06] text-center text-xs text-zinc-400">${t('noResults')}</div>` : (detailChTab === 'en' ? `<div class="p-6 rounded-2xl bg-gradient-to-br from-violet-500/[0.08] via-[#0a0b0f] to-sky-500/[0.06] border border-violet-500/20 text-center space-y-2"><span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-violet-500/15 border border-violet-400/30 text-[11px] font-extrabold text-violet-200">✨ ${isAr ? 'قريباً في سايرو' : 'Coming Soon'}</span><p class="text-xs font-bold text-zinc-200">${t('noEnChapters')}</p></div>` : `<div class="p-6 rounded-2xl bg-[#0a0b0f] border border-white/[0.06] text-center text-xs text-zinc-400">${t('noArChapters')}</div>`))}

          ${remChs > 0 ? `<button type="button" onclick="loadMoreDetailChapters()" class="w-full py-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-xs font-extrabold text-zinc-200 active:scale-[0.99] transition">${isAr ? `عرض المزيد (+${Math.min(40, remChs)} من أصل ${remChs} فصل متبقّي)` : `Show More (+${Math.min(40, remChs)} of ${remChs} left)`}</button>` : ''}
        </div>
        ${work ? renderSeasonNavCards(work) : ''}`;
    }

    let recPickerSelectedId = '';
    let recPickerSourceId = '';

    function onRecPickerSearchInput(sourceId, val) {
      const box = document.getElementById('rec-picker-results');
      const clrBtn = document.getElementById('rec-search-clear');
      const q = String(val || '').trim();
      if (clrBtn) clrBtn.classList.toggle('hidden', !q);
      if (!box) return;
      const curWork = getAllManga().find(x => x.id === sourceId);
      const candidates = getAllManga().filter(x => x.id !== sourceId && (!curWork || ((curWork.format === 'anime' ? x.format === 'anime' : x.format !== 'anime') && !isSameFranchise(curWork, x))));
      const matches = q
        ? sortSearchMatchesSmart(candidates.filter(x => smartMatches(x, q)), q).slice(0, 12)
        : candidates.slice().sort((a, b) => (b.globalPop || b.pop || 0) - (a.globalPop || a.pop || 0)).slice(0, 8);

      if (!matches.length) {
        box.innerHTML = `<p class="text-[11px] text-zinc-400 text-center py-3">${t('noResults')}</p>`;
        box.classList.remove('hidden');
        return;
      }
      box.innerHTML = matches.map(x => `
        <button type="button" data-src="${escapeHTML(sourceId)}" data-tgt="${escapeHTML(x.id)}" onclick="selectRecPickerWork(this.dataset.src, this.dataset.tgt)" class="w-full p-2 rounded-xl hover:bg-white/[0.08] flex items-center gap-2.5 text-start transition active:scale-[0.99]">
          <div class="w-8 h-11 rounded-lg overflow-hidden shrink-0 border border-white/10 bg-[#181b25]">${renderCoverMedia(x)}</div>
          <div class="min-w-0 flex-1">
            <p class="text-xs font-extrabold text-white truncate">${escapeHTML(loc(x.title))}</p>
            <p class="text-[10px] text-zinc-400 font-latin truncate">${escapeHTML(loc(x.title, state.lang === 'ar' ? 'en' : 'ar'))} • ${escapeHTML(x.year || '')}</p>
          </div>
          <span class="px-2 py-0.5 rounded-md bg-white/[0.06] text-[10px] font-bold text-amber-400 font-latin shrink-0">★ ${x.sayroCount ? x.sayroAvg : x.malScore}</span>
        </button>`).join('');
      box.classList.remove('hidden');
    }

    function selectRecPickerWork(sourceId, targetId) {
      recPickerSourceId = sourceId;
      recPickerSelectedId = targetId;
      const hiddenInp = document.getElementById('rec-target-select');
      if (hiddenInp) hiddenInp.value = targetId;
      const box = document.getElementById('rec-picker-results');
      if (box) box.classList.add('hidden');
      const searchWrap = document.getElementById('rec-search-wrap');
      const selSlot = document.getElementById('rec-selected-chip');
      const w = getAllManga().find(x => x.id === targetId);
      if (w && selSlot) {
        if (searchWrap) searchWrap.classList.add('hidden');
        selSlot.classList.remove('hidden');
        selSlot.innerHTML = `
          <div class="p-2 rounded-xl bg-[#141824] border accent-border/60 flex items-center justify-between gap-2.5">
            <div class="flex items-center gap-2.5 min-w-0">
              <div class="w-8 h-11 rounded-lg overflow-hidden shrink-0 border border-white/15">${renderCoverMedia(w)}</div>
              <div class="min-w-0">
                <p class="text-xs font-extrabold text-white truncate">${escapeHTML(loc(w.title))}</p>
                <p class="text-[10px] text-emerald-400 font-bold truncate">✓ ${state.lang === 'ar' ? 'تم اختيار العمل للترشيح' : 'Selected for recommendation'}</p>
              </div>
            </div>
            <button type="button" onclick="clearRecPickerSelection()" class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-bold text-zinc-200 shrink-0 active:scale-95">✕ ${state.lang === 'ar' ? 'تغيير' : 'Change'}</button>
          </div>`;
        document.getElementById('rec-reason-input')?.focus();
      }
    }

    function clearRecPickerSelection() {
      recPickerSelectedId = '';
      const hiddenInp = document.getElementById('rec-target-select');
      if (hiddenInp) hiddenInp.value = '';
      const searchWrap = document.getElementById('rec-search-wrap');
      const selSlot = document.getElementById('rec-selected-chip');
      if (selSlot) { selSlot.innerHTML = ''; selSlot.classList.add('hidden'); }
      if (searchWrap) searchWrap.classList.remove('hidden');
      const inp = document.getElementById('rec-search-input');
      if (inp) { inp.value = ''; inp.focus(); }
    }

    function updateDetailRecsBox(mangaId) {
      const box = document.getElementById('detail-recs-box');
      if (!box) return;
      if (state.showCommunityRecs === false) { box.innerHTML = ''; return; }
      if (recPickerSourceId !== mangaId) {
        recPickerSourceId = mangaId;
        recPickerSelectedId = '';
      }
      const isAr = state.lang === 'ar';
      const recs = (state.recommendations || [])
        .filter(r => r.sourceId === mangaId && !r.hidden)
        .slice()
        .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.votes || 0) - (a.votes || 0) || (b.ts || 0) - (a.ts || 0));
      const curWork = getAllManga().find(x => x.id === mangaId);
      const isAnime = curWork && curWork.format === 'anime';
      const searchPh = isAnime
        ? (isAr ? '🔍 اكتب اسم الأنمي الذي تريد ترشيحه (عربي أو إنجليزي)...' : '🔍 Type anime name to recommend...')
        : (isAr ? '🔍 اكتب اسم المانجا أو المانهوا للترشيح (عربي أو إنجليزي)...' : '🔍 Type manga/manhwa name to recommend...');

      box.innerHTML = `
        <h3 class="text-sm sm:text-base font-extrabold text-white">${t('readerRecs')} (${recs.length})</h3>
        <div class="p-4 rounded-xl bg-[#0a0b0f] border border-white/[0.08] space-y-2.5">
          <p class="text-xs text-zinc-400">${t('recIntro')}</p>
          <input id="rec-target-select" type="hidden" value="${escapeHTML(recPickerSelectedId)}" />
          <div id="rec-selected-chip" class="${recPickerSelectedId ? '' : 'hidden'}"></div>
          <div id="rec-search-wrap" class="relative ${recPickerSelectedId ? 'hidden' : ''}">
            <div class="relative flex items-center">
              <input id="rec-search-input" type="text" autocomplete="off" data-src="${escapeHTML(mangaId)}" onfocus="onRecPickerSearchInput(this.dataset.src, this.value)" oninput="onRecPickerSearchInput(this.dataset.src, this.value)" placeholder="${escapeHTML(searchPh)}" class="w-full bg-[#12141c] border border-white/15 focus:border-white/35 rounded-xl ps-3.5 pe-9 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none" />
              <button type="button" id="rec-search-clear" onclick="const i=document.getElementById('rec-search-input');if(i){i.value='';onRecPickerSearchInput(i.dataset.src,'');i.focus();}" class="hidden absolute end-2 w-6 h-6 rounded-full bg-white/10 hover:bg-white/20 text-zinc-300 text-[11px] flex items-center justify-center">✕</button>
            </div>
            <div id="rec-picker-results" class="hidden mt-1.5 max-h-56 overflow-y-auto rounded-xl bg-[#12141c] border border-white/15 p-1.5 space-y-1 shadow-2xl"></div>
          </div>
          <div class="flex flex-col sm:flex-row gap-2">
            <input id="rec-reason-input" type="text" placeholder="${escapeHTML(t('recReasonPh'))}" class="flex-1 bg-[#12141c] border border-white/10 focus:border-white/30 rounded-xl px-3 py-2.5 text-xs text-white placeholder-zinc-500 focus:outline-none" />
            <button type="button" data-arg="${escapeHTML(mangaId)}" onclick="submitRecommendation(this.dataset.arg)" class="px-4 py-2.5 rounded-xl accent-bg text-white text-xs font-extrabold shrink-0 active:scale-95 shadow">${t('submitRec')}</button>
          </div>
        </div>
        <div class="space-y-2.5">
          ${recs.length ? recs.map(r => {
            const tgt = getAllManga().find(x => x.id === r.targetId);
            if (!tgt) return '';
            const isLiked = isRecLikedByMe(r);
            return `<div class="p-3.5 rounded-xl bg-[#181b25] border ${r.pinned ? 'border-amber-500/35' : 'border-white/[0.08]'} flex items-center justify-between gap-3">
              <div data-arg="${escapeHTML(tgt.id)}" onclick="openDetailModal(this.dataset.arg)" class="flex items-center gap-3 min-w-0 cursor-pointer">
                <div class="w-10 h-14 rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(tgt)}</div>
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <h4 class="text-xs font-bold text-white truncate">${escapeHTML(loc(tgt.title))}</h4>
                    ${r.pinned ? `<span class="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold">★</span>` : ''}
                  </div>
                  <p class="text-xs text-zinc-300 mt-0.5">${escapeHTML(r.reason)}</p>
                  <p class="text-[10px] text-zinc-500 mt-0.5">— ${escapeHTML(r.author)}</p>
                </div>
              </div>
              <button type="button" data-arg="${escapeHTML(r.id)}" onclick="upvoteRec(this.dataset.arg)" class="px-3.5 py-1.5 rounded-full border text-xs font-extrabold shrink-0 transition active:scale-90 ${isLiked ? 'accent-bg border-transparent text-white shadow' : 'bg-[#0a0b0f] hover:bg-white/10 border-white/10 text-amber-400'}">♥ ${r.votes || 0}</button>
            </div>`;
          }).join('') : `<p class="text-xs text-zinc-500 text-center py-3">${t('noRecsYet')}</p>`}
        </div>`;
    }

    function updateDetailCommentsBox(mangaId) {
      const total = getCommentBucket('work', mangaId).length;
      const badge = document.getElementById('detail-top-comments-count');
      if (badge) badge.textContent = String(total);
    }

    function openFullCommentsPage(mangaId) {
      const work = getAllManga().find(x => x.id === mangaId);
      if (!work) return;
      fullCommentsWorkId = mangaId;
      document.getElementById('full-comments-overlay')?.classList.remove('hidden');
      lockBodyScroll();
      watchScopedCommentsCloud('work', mangaId);
      renderFullCommentsPage(mangaId);
    }

    function closeFullCommentsPage() {
      fullCommentsWorkId = null;
      if (!currentDetailId || document.getElementById('detail-modal')?.classList.contains('hidden')) {
        stopScopedCommentsWatch('work');
      }
      document.getElementById('full-comments-overlay')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    function renderFullCommentsPage(mangaId) {
      const work = getAllManga().find(x => x.id === mangaId);
      if (!work) return;
      const total = getCommentBucket('work', mangaId).length;
      const isRtlDir = document.documentElement.dir === 'rtl';
      const arrow = isRtlDir ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7';
      const backBtn = document.getElementById('fc-back-btn');
      if (backBtn) backBtn.innerHTML = `<svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${arrow}"/></svg><span>${t('back')}</span>`;
      const tEl = document.getElementById('fc-title');
      if (tEl) tEl.textContent = `${t('workComments')} — ${loc(work.title)}`;
      const sEl = document.getElementById('fc-subtitle');
      if (sEl) sEl.textContent = state.lang === 'ar' ? 'شارك رأيك وتفاعل مع آراء القراء' : 'Share your thoughts and join the discussion';
      const bEl = document.getElementById('fc-count-badge');
      if (bEl) bEl.textContent = String(total);

      const body = document.getElementById('full-comments-body');
      if (!body) return;
      body.innerHTML = `
        <div class="surface-panel rounded-2xl p-4 sm:p-5 space-y-3">
          <textarea id="work-comment-input" rows="3" placeholder="${escapeHTML(t('writeCommentPh'))}" class="w-full bg-[#0a0b0f] border border-white/15 rounded-xl p-3.5 text-xs sm:text-sm text-white focus:outline-none focus:border-white/30"></textarea>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <label class="flex items-center gap-2 text-xs text-zinc-400 cursor-pointer"><input id="work-comment-spoiler" type="checkbox" class="accent-rose-600" /><span>${t('spoilerLbl')}</span></label>
            <button type="button" data-arg="${escapeHTML(mangaId)}" onclick="postWorkComment(this.dataset.arg)" class="px-5 py-2.5 rounded-xl accent-bg text-white text-xs sm:text-sm font-bold active:scale-95">${t('postComment')}</button>
          </div>
        </div>
        <div class="space-y-3">${renderCommentThreadHTML('work', mangaId, false)}</div>`;
    }

    async function renderDetailModal(m) {
      const dLang = detailLangOverride || state.lang;
      const libEntry = isVerifiedMember() ? state.library[m.id] : null;
      const isAnime = m.format === 'anime';
      const allCh = isAnime ? [] : await idbGetChaptersByManga(m.id);
      const animeEps = isAnime ? ((state.animeEpisodes && state.animeEpisodes[m.id]) || []).slice().sort((a, b) => Number(a.number) - Number(b.number)) : [];
      const similar = getSimilarWorks(m, 8);
      const backdropUrl = sanitizeURL(m.bannerUrl || m.coverUrl);

      const backArrowPath = document.documentElement.dir === 'rtl' ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7';
      const commentCnt = getCommentBucket('work', m.id).length;
      document.getElementById('detail-modal-body').innerHTML = `
        <div class="relative p-4 sm:p-8 overflow-hidden">
          ${backdropUrl ? `<img src="${escapeHTML(backdropUrl)}" alt="" class="absolute inset-0 w-full h-full object-cover opacity-22 scale-105 blur-[14px] brightness-50 pointer-events-none" />` : ''}
          <div class="absolute inset-0 bg-gradient-to-t from-[#12141c] via-[#12141c]/82 to-[#0a0b0f]/60 pointer-events-none"></div>
          <div class="relative z-10">
            <!-- Floating Obsidian Editorial Action Bar -->
            <div class="obsidian-capsule rounded-full px-2 py-1.5 flex items-center justify-between gap-2 mb-6">
              <div class="flex items-center gap-1.5">
                <button type="button" onclick="closeDetailModal()" aria-label="${state.lang === 'ar' ? 'رجوع' : 'Back'}" class="rdr-icon-btn">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${backArrowPath}"/></svg>
                </button>
                <button type="button" onclick="toggleDetailDescLang()" title="${escapeHTML(dLang === 'ar' ? t('toggleDescEn') : t('toggleDescAr'))}" class="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.06] hover:bg-white/[0.13] border border-white/10 text-[11px] font-extrabold text-zinc-100 active:scale-95 transition">
                  <span class="w-2 h-2 rounded-full accent-bg"></span><span>${dLang === 'ar' ? (state.lang === 'ar' ? 'الوصف: EN' : 'Synopsis: EN') : (state.lang === 'ar' ? 'الوصف: عربي' : 'Synopsis: AR')}</span>
                </button>
              </div>
              <div class="flex items-center gap-1.5">
                <button type="button" data-arg="${escapeHTML(m.id)}" onclick="openFullCommentsPage(this.dataset.arg)" class="px-3 py-1.5 rounded-full accent-soft-bg hover:bg-white/15 border accent-border/40 text-white text-[11px] font-extrabold flex items-center gap-1.5 active:scale-95 transition">
                  <svg class="w-3.5 h-3.5 accent-text" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/></svg>
                  <span class="hidden sm:inline">${t('workComments')}</span>
                  <span id="detail-top-comments-count" class="px-1.5 py-0.5 rounded-full accent-bg text-[10px] font-latin text-white">${commentCnt}</span>
                </button>
                <button type="button" data-arg="${escapeHTML(m.id)}" onclick="openQuickShareToChat(this.dataset.arg)" aria-label="${state.lang === 'ar' ? 'مشاركة في الشات' : 'Share in Chat'}" title="${state.lang === 'ar' ? 'مشاركة في الشات' : 'Share in Chat'}" class="rdr-icon-btn">
                  <svg class="w-4 h-4 accent-text" fill="none" stroke="currentColor" stroke-width="2.1" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/></svg>
                </button>
                <button type="button" data-arg="${escapeHTML(m.id)}" onclick="shareWorkDirectLink(this.dataset.arg)" aria-label="${state.lang === 'ar' ? 'نسخ الرابط' : 'Copy link'}" title="${state.lang === 'ar' ? 'نسخ الرابط' : 'Copy link'}" class="rdr-icon-btn">
                  <svg class="w-4 h-4 text-sky-400" fill="none" stroke="currentColor" stroke-width="2.1" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"/></svg>
                </button>
                ${ownerUnlocked ? `<button type="button" data-arg="${escapeHTML(m.id)}" onclick="ownerQuickEditWork(this.dataset.arg)" class="px-2.5 py-1.5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-[11px] font-extrabold active:scale-95">👑 ${t('editWork')}</button>` : ''}
              </div>
            </div>

            <div class="flex flex-col md:flex-row gap-6">
              <div class="w-36 sm:w-44 aspect-[5/7] mx-auto md:mx-0 shrink-0 rounded-2xl overflow-hidden border border-white/15 shadow-[0_24px_60px_rgba(0,0,0,0.72)] ring-1 ring-white/10">${renderCoverMedia(m)}</div>
              <div class="flex-1 space-y-3.5 text-start" dir="${dLang === 'ar' ? 'rtl' : 'ltr'}">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="px-2.5 py-0.5 rounded-full ${isAnime ? 'bg-violet-500/20 border border-violet-400/35 text-violet-200' : 'bg-white/[0.08] border border-white/10 text-zinc-200'} text-[11px] font-extrabold">${isAnime ? (dLang === 'ar' ? 'أنمي' : 'Anime') : (m.format === 'manhwa' ? 'Manhwa' : 'Manga')}</span>
                  ${m.seasonLabel ? `<span class="px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/10 text-[11px] font-bold text-zinc-200">${escapeHTML(loc(m.seasonLabel, dLang))}</span>` : ''}
                  <span class="px-2.5 py-0.5 rounded-full bg-white/[0.08] border border-white/10 text-[11px] font-bold ${statusColorClass(m.status)}">${escapeHTML(statusLabel(m.status, dLang))}</span>
                  <span class="px-2.5 py-0.5 rounded-full bg-amber-500/12 border border-amber-400/25 text-[11px] font-extrabold text-amber-300 font-latin">★ ${m.malScore} MAL</span>
                  ${m.globalPop ? `<span class="px-2.5 py-0.5 rounded-full bg-sky-500/12 border border-sky-400/25 text-[11px] font-bold text-sky-300 font-latin">👥 ${escapeHTML(formatCompactCount(m.globalPop))}</span>` : ''}
                  ${isAnime && getAnimeArabicSubState(m) === 'verified' ? `<span class="px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/35 text-[11px] font-extrabold text-emerald-200">🇸🇦 ${dLang === 'ar' ? 'ترجمة عربية ✓' : 'Arabic Sub ✓'}</span>` : ''}
                  ${isAnime && (ownerUnlocked || isCloudOwner()) ? `<button type="button" data-arg="${escapeHTML(m.id)}" onclick="ownerCycleArabicSubFlag(this.dataset.arg)" class="px-2.5 py-0.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-[10.5px] font-extrabold text-amber-200 active:scale-95">👑 ${getAnimeArabicSubState(m) === 'verified' ? (dLang === 'ar' ? 'تغيير وسم العربي' : 'Edit AR Tag') : (dLang === 'ar' ? '+ وسم عربي' : '+ Tag AR')}</button>` : ''}
                </div>
                <div>
                  <h2 class="font-display text-3xl sm:text-4xl text-white leading-tight">${escapeHTML(loc(m.title, dLang))}</h2>
                  <div class="flex flex-wrap items-center gap-2 mt-1.5">
                    <button type="button" data-author-en="${escapeHTML(loc(m.author, 'en'))}" data-author-ar="${escapeHTML(loc(m.author, 'ar'))}" onclick="openCreatorWorks(this.dataset.authorEn, this.dataset.authorAr)" class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.07] hover:bg-white/[0.15] border border-white/10 text-xs font-bold text-zinc-200 hover:text-white active:scale-95 transition">
                      <span>${isAnime ? '🏢' : '✍️'}</span>
                      <span>${escapeHTML(loc(m.author, dLang))}</span>
                      <span class="text-[10px] accent-text">↗</span>
                    </button>
                    <span class="px-2.5 py-1 rounded-full bg-white/[0.05] text-xs font-bold text-zinc-400 font-latin">${m.year}</span>
                  </div>
                </div>
                <p class="text-xs sm:text-sm text-zinc-200/95 leading-relaxed">${escapeHTML(loc(m.synopsis, dLang))}</p>
                <div class="flex flex-wrap gap-1.5">${(m.genres || []).map(g => `<button type="button" data-genre="${escapeHTML(g)}" onclick="jumpToBrowseGenre(this.dataset.genre)" title="${dLang === 'ar' ? 'استكشاف أعمال هذا التصنيف' : 'Browse this genre'}" class="genre-chip-btn text-[11px] font-bold px-3 py-1 rounded-full bg-[#0a0b0f]/85 border border-white/[0.1] text-zinc-300">${escapeHTML(genreLabel(g, dLang))}</button>`).join('')}</div>
                <div class="flex flex-wrap items-center gap-2 pt-1.5" dir="${state.lang === 'ar' ? 'rtl' : 'ltr'}">
                  <select data-work-id="${escapeHTML(m.id)}" onchange="setLibraryStatus(this.dataset.workId, this.value, this)" class="bg-[#0a0b0f] hover:bg-[#151822] border ${libEntry ? 'accent-border' : 'border-white/15'} rounded-2xl px-3.5 py-2.5 text-xs font-extrabold text-white transition cursor-pointer">
                    <option value=""${!libEntry ? ' selected' : ''}>+ ${t('addLibrary')}</option>
                    <option value="reading"${libEntry?.status === 'reading' ? ' selected' : ''}>${escapeHTML(getLibraryStatusLabel('reading', m.format, true))}</option>
                    <option value="plan"${libEntry?.status === 'plan' ? ' selected' : ''}>${escapeHTML(getLibraryStatusLabel('plan', m.format, true))}</option>
                    <option value="completed"${libEntry?.status === 'completed' ? ' selected' : ''}>${escapeHTML(getLibraryStatusLabel('completed', m.format, true))}</option>
                    <option value="favorite"${libEntry?.status === 'favorite' ? ' selected' : ''}>${escapeHTML(getLibraryStatusLabel('favorite', m.format, true))}</option>
                  </select>
                  <button type="button" data-arg="${escapeHTML(m.id)}" onclick="openListPicker(this.dataset.arg)" class="px-4 py-2.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.13] border border-white/12 text-xs font-extrabold text-white active:scale-95 transition">${t('addToList')}</button>
                  <button type="button" data-arg="${escapeHTML(m.id)}" onclick="copyWorkTitle(this.dataset.arg)" title="${state.lang === 'ar' ? 'نسخ اسم العمل' : 'Copy title'}" class="px-3 py-2.5 rounded-2xl bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-xs font-bold text-zinc-200 active:scale-95 transition">📋 ${state.lang === 'ar' ? 'نسخ الاسم' : 'Copy'}</button>
                  <button type="button" data-arg="${escapeHTML(m.id)}" onclick="openReportIssueModal(this.dataset.arg)" title="${state.lang === 'ar' ? 'إبلاغ عن مشكلة في هذا العمل' : 'Report an issue'}" class="px-3 py-2.5 rounded-2xl bg-white/[0.05] hover:bg-rose-500/15 border border-white/10 hover:border-rose-400/35 text-xs font-bold text-zinc-300 hover:text-rose-200 active:scale-95 transition">🚩 ${state.lang === 'ar' ? 'إبلاغ' : 'Report'}</button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <!-- Separate SAYRØ Rating Bar -->
        <div id="detail-rating-box" class="px-5 sm:px-8 py-4 border-t border-white/[0.08] bg-[#0e1017] flex flex-col sm:flex-row sm:items-center justify-between gap-3"></div>

        <!-- Chapters OR Anime Episodes + Linked Seasons -->
        <div id="detail-chapters-box" class="p-5 sm:p-8 border-t border-white/[0.08] space-y-4"></div>

        <!-- Anime -> Manga Continuation Bridge Card -->
        <div id="detail-manga-bridge-slot"></div>

        <!-- Cast & Seiyuu Explorer Strip (Auto-hydrated from AniList) -->
        <div id="detail-cast-box"></div>

        <!-- Work Theories & Bookmarked Moments -->
        <div id="detail-theories-slot"></div>

        <!-- Similar Works / Similar Anime Carousel (Strictly Excludes Same-Franchise Seasons/OVAs) -->
        <div id="detail-similar-box" class="p-5 sm:p-8 border-t border-white/[0.08] space-y-3">
          <h3 class="text-sm sm:text-base font-extrabold text-white">${isAnime ? t('similarAnime') : t('similarWorks')}</h3>
          <div id="detail-similar-track" class="shelf-track no-scrollbar">${similar.map(s => mangaCardHTML(s, true)).join('')}</div>
        </div>

        <!-- Reader Recommendations (Sorted by Likes) -->
        <div id="detail-recs-box" class="p-5 sm:p-8 border-t border-white/[0.08] space-y-4"></div>

`;

      updateDetailRatingBox(m.id);
      updateDetailChaptersBox(m.id);
      updateDetailMangaBridgeBox(m.id);
      updateDetailCastBox(m.id);
      updateDetailTheoriesBox(m.id);
      updateDetailRecsBox(m.id);
      updateDetailCommentsBox(m.id);
    }

    function openListPicker(mangaId) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لإضافة الأعمال إلى قوائمك المخصصة.', 'Sign in with a verified account to manage custom lists.')) return;
      document.getElementById('list-picker-modal').classList.remove('hidden');
      document.getElementById('list-picker-body').innerHTML = `
        <div class="flex items-center justify-between mb-4"><h3 class="text-sm font-bold text-white">${t('customLists')}</h3><button type="button" aria-label="إغلاق / Close" onclick="closeListPicker()" class="text-zinc-400 hover:text-white">✕</button></div>
        <div class="space-y-2">${state.customLists.map(l => {
          const ex = l.items.includes(mangaId);
          return `<button type="button" data-list-id="${escapeHTML(l.id)}" data-work-id="${escapeHTML(mangaId)}" onclick="toggleInCustomList(this.dataset.listId, this.dataset.workId)" class="w-full flex items-center justify-between px-4 py-2.5 rounded-xl border ${ex ? 'accent-soft-bg accent-border text-white' : 'bg-[#0a0b0f] border-white/10 text-zinc-200'}"><span class="text-sm font-semibold">${escapeHTML(l.name)}</span><span class="text-xs font-bold">${ex ? '✓' : '+'}</span></button>`;
        }).join('')}</div>`;
    }
    function closeListPicker() { document.getElementById('list-picker-modal').classList.add('hidden'); }
    function toggleInCustomList(listId, mangaId) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لتعديل قوائمك المخصصة.', 'Sign in with a verified account to edit custom lists.')) return;
      const l = state.customLists.find(x => x.id === listId);
      if (!l) return;
      if (l.items.includes(mangaId)) l.items = l.items.filter(id => id !== mangaId);
      else l.items.push(mangaId);
      saveState(); syncUserCloudProfile(); openListPicker(mangaId);
    }

    // -----------------------------------------------------------------------
    // 13. QUICK LOCAL UPLOAD MODAL (PDF / IMAGES DIRECT READER)
    // -----------------------------------------------------------------------
    function openQuickUploadModal() {
      quickPdfDoc = null;
      quickPdfName = '';
      quickImgFiles = [];
      const modal = document.getElementById('quick-upload-modal');
      const body = document.getElementById('quick-upload-body');
      modal.classList.remove('hidden');
      lockBodyScroll();
      body.innerHTML = `
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-sm sm:text-base font-extrabold text-white">${t('quickUploadTitle')}</h3>
          <button type="button" aria-label="إغلاق / Close" onclick="closeQuickUploadModal()" class="w-8 h-8 rounded-lg bg-[#181b25] hover:bg-white/15 text-zinc-300 text-xs">✕</button>
        </div>
        <div class="space-y-3.5 text-xs">
          <div>
            <label class="block text-zinc-400 font-semibold mb-1.5">${t('chLangLbl')}</label>
            <select id="quick-ch-lang" class="w-full bg-[#0a0b0f] border border-white/10 rounded-xl px-3 py-2.5 text-xs font-bold text-white">
              <option value="en">${t('langEnOpt')}</option>
              <option value="ar">${t('langArOpt')}</option>
            </select>
          </div>
          <div>
            <label class="block text-zinc-400 font-semibold mb-1.5">${t('pickFilesLbl')}</label>
            <input id="quick-file-input" type="file" accept="application/pdf,.pdf,image/*" multiple onchange="handleQuickFileChange(event)" class="w-full text-xs text-zinc-300 bg-[#0a0b0f] border border-white/10 rounded-xl p-2 file:me-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#181b25] file:text-white" />
          </div>
          <div id="quick-pdf-range" class="hidden grid-cols-2 gap-2">
            <div>
              <label class="block text-[11px] text-zinc-400 mb-1">${t('pdfFrom')}</label>
              <input id="quick-pdf-from" type="number" min="1" value="1" class="w-full bg-[#0a0b0f] border border-white/10 rounded-lg px-2.5 py-2 text-xs text-white font-latin" />
            </div>
            <div>
              <label class="block text-[11px] text-zinc-400 mb-1">${t('pdfTo')}</label>
              <input id="quick-pdf-to" type="number" min="1" value="25" class="w-full bg-[#0a0b0f] border border-white/10 rounded-lg px-2.5 py-2 text-xs text-white font-latin" />
            </div>
          </div>
          <p id="quick-upload-status" class="text-[11px] text-emerald-400 font-semibold"></p>
          <button type="button" id="quick-launch-btn" onclick="launchQuickUpload()" class="w-full py-2.5 rounded-xl accent-bg text-white text-xs sm:text-sm font-bold active:scale-95">${t('openReaderBtn')}</button>
        </div>`;
    }

    function closeQuickUploadModal() {
      document.getElementById('quick-upload-modal').classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    async function handleQuickFileChange(e) {
      const files = Array.from(e.target.files || []);
      const statusEl = document.getElementById('quick-upload-status');
      const rangeEl = document.getElementById('quick-pdf-range');
      const pdf = files.find(f => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'));
      if (pdf && ensurePdfWorker()) {
        if (statusEl) statusEl.textContent = '...';
        try {
          quickPdfDoc = await window.pdfjsLib.getDocument({ data: await pdf.arrayBuffer() }).promise;
          quickPdfName = pdf.name.replace(/\.pdf$/i, '');
          quickImgFiles = [];
          if (rangeEl) { rangeEl.classList.remove('hidden'); rangeEl.classList.add('grid'); }
          const toInp = document.getElementById('quick-pdf-to');
          if (toInp) toInp.value = Math.min(quickPdfDoc.numPages, 30);
          if (statusEl) statusEl.textContent = `PDF: ${quickPdfDoc.numPages} ${t('page')}`;
        } catch {
          quickPdfDoc = null;
          if (statusEl) statusEl.textContent = '';
          showToast(t('translateFail'), 'danger');
        }
      } else {
        quickPdfDoc = null;
        quickImgFiles = files.filter(f => f.type.startsWith('image/')).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
        if (rangeEl) { rangeEl.classList.add('hidden'); rangeEl.classList.remove('grid'); }
        if (statusEl) statusEl.textContent = `${quickImgFiles.length} ${t('page')}`;
      }
    }

    async function launchQuickUpload() {
      const btn = document.getElementById('quick-launch-btn');
      const lang = document.getElementById('quick-ch-lang')?.value || 'en';
      if (btn) btn.disabled = true;
      try {
        let pages = [];
        let title = quickPdfName || (state.lang === 'ar' ? 'فصل محلي' : 'Local Chapter');
        if (quickPdfDoc) {
          const s = Math.max(1, Number(document.getElementById('quick-pdf-from')?.value) || 1);
          const e = Math.min(quickPdfDoc.numPages, Math.max(s, Number(document.getElementById('quick-pdf-to')?.value) || s), s + 60);
          for (let p = s; p <= e; p++) {
            const pg = await quickPdfDoc.getPage(p);
            const vp0 = pg.getViewport({ scale: 1 });
            const vp = pg.getViewport({ scale: Math.min(1.75, 1320 / vp0.width) });
            const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
            await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
            pages.push(c.toDataURL('image/jpeg', 0.88));
          }
        } else if (quickImgFiles.length) {
          title = quickImgFiles[0].name.replace(/\.[^.]+$/, '') || title;
          for (const f of quickImgFiles) {
            pages.push(await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(f); }));
          }
        }
        if (!pages.length) {
          showToast(t('pickFilesLbl'), 'danger');
          if (btn) btn.disabled = false;
          return;
        }
        closeQuickUploadModal();
        launchReader('local', 'local_' + Date.now(), 1, lang, title, pages, []);
      } catch {
        showToast(t('translateFail'), 'danger');
      } finally {
        if (btn) btn.disabled = false;
      }
    }

    // -----------------------------------------------------------------------
    // 14. DEEP ACCOUNT & PERSONALIZATION HUB (Profile View + Stats + Taste + Sync)
    // -----------------------------------------------------------------------
    const AVATAR_EMOJIS = ['⚡', '🔥', '🦊', '🐉', '⚔️', '🌙', '👁️', '🎭', '💀', '👑', '🌸', '🐺'];
    const AVATAR_COLORS = ['#e11d48', '#8b5cf6', '#f59e0b', '#10b981', '#06b6d4', '#3b82f6', '#ec4899', '#64748b'];

    function setProfileTab(tab) {
      profileTab = tab;
      if (currentView === 'profile') renderProfileView();
    }

    function toggleFavGenre(key) {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لتخصيص تصنيفاتك المفضلة.', 'Sign in with a verified account to customize favorite genres.')) return;
      if (!state.userProfile) state.userProfile = structuredClone(defaultState.userProfile);
      const list = state.userProfile.favoriteGenres || [];
      if (list.includes(key)) state.userProfile.favoriteGenres = list.filter(x => x !== key);
      else state.userProfile.favoriteGenres = list.concat([key]);
      saveState(); syncUserCloudProfile();
      renderProfileView();
      showToast(state.lang === 'ar' ? 'تم تحديث ذوقك — ستتكيف الصفحة الرئيسية تلقائياً' : 'Taste updated — Home will adapt automatically');
    }

    function setProfileAvatar(emoji, color) {
      if (!state.userProfile) state.userProfile = structuredClone(defaultState.userProfile);
      if (emoji) { state.userProfile.avatarEmoji = emoji; state.userProfile.avatarUrl = ''; }
      if (color) state.userProfile.avatarBg = color;
      saveState(); syncUserCloudProfile(); syncPublicUserRecord();
      renderNavMenus();
      renderProfileView();
    }

    function setProfileBannerPreset(presetId) {
      const targetPreset = PRESET_BANNERS.find(b => b.id === presetId);
      if (targetPreset && targetPreset.plusOnly && isSubscriptionPaywallActive() && !isPlusSubscriber()) {
        openSayroPlusModal('vip_banner');
        return;
      }
      if (!state.userProfile) state.userProfile = structuredClone(defaultState.userProfile);
      state.userProfile.bannerPreset = presetId;
      state.userProfile.bannerUrl = '';
      saveState(); syncUserCloudProfile(); syncPublicUserRecord();
      renderProfileView();
      showToast(state.lang === 'ar' ? 'تم تغيير خلفية الحساب بنجاح' : 'Profile wallpaper updated');
    }

    function compressImageFile(file, maxW, maxH, cropSquare, quality) {
      return new Promise((resolve, reject) => {
        if (!file || !file.type.startsWith('image/')) { reject(new Error('NOT_IMAGE')); return; }
        const reader = new FileReader();
        reader.onload = () => {
          const img = new Image();
          img.onload = () => {
            const c = document.createElement('canvas');
            const ctx = c.getContext('2d');
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            if (cropSquare) {
              const side = Math.min(img.width, img.height);
              const sx = (img.width - side) / 2;
              const sy = (img.height - side) / 2;
              c.width = maxW; c.height = maxH;
              ctx.drawImage(img, sx, sy, side, side, 0, 0, maxW, maxH);
            } else {
              const ratio = Math.min(1, maxW / img.width, maxH / img.height);
              c.width = Math.max(1, Math.round(img.width * ratio));
              c.height = Math.max(1, Math.round(img.height * ratio));
              ctx.drawImage(img, 0, 0, c.width, c.height);
            }
            resolve(c.toDataURL('image/jpeg', quality));
          };
          img.onerror = () => reject(new Error('LOAD_ERR'));
          img.src = reader.result;
        };
        reader.onerror = () => reject(new Error('READ_ERR'));
        reader.readAsDataURL(file);
      });
    }

    function openSayroImageCropper(source, kind) {
      return new Promise((resolve, reject) => {
        const launchWithImg = (img) => {
          try {
            const isAvatar = kind === 'avatar';
            const isAr = state.lang === 'ar';
            const outW = isAvatar ? 640 : 1440;
            const outH = isAvatar ? 640 : 540;
            const aspect = outW / outH;

            document.getElementById('sayro-cropper-modal')?.remove();
            const modal = document.createElement('div');
            modal.id = 'sayro-cropper-modal';
            modal.style.cssText = 'position:fixed;inset:0;z-index:99985;background:rgba(4,5,10,0.92);backdrop-filter:blur(10px);display:flex;align-items:center;justify-content:center;padding:16px;';

            const frameW = Math.min(isAvatar ? 280 : 340, Math.max(220, window.innerWidth - 56));
            const frameH = Math.round(frameW / aspect);

            modal.innerHTML = `
              <div class="v106-pop" style="max-width:410px;width:100%;background:#12141c;border:1px solid rgba(255,255,255,0.16);border-radius:24px;padding:18px;box-shadow:0 28px 70px rgba(0,0,0,0.85);">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
                  <strong style="color:#fff;font-size:14px;font-weight:900;">✂️ ${isAvatar ? (isAr ? 'قص وضبط الصورة الشخصية' : 'Crop Profile Photo') : (isAr ? 'قص وضبط خلفية الحساب' : 'Crop Profile Cover')}</strong>
                  <button type="button" id="scrop-close" style="background:#27272a;color:#fff;border:none;border-radius:8px;width:28px;height:28px;cursor:pointer;font-weight:800;">✕</button>
                </div>
                <p style="margin:0 0 10px;font-size:11px;color:#a1a1aa;text-align:center;">${isAr ? 'اسحب الصورة للتحريك واستخدم شريط التكبير أو إصبعين للضبط الدقيق' : 'Drag to pan and use zoom slider or pinch to fit'}</p>
                <div id="scrop-stage" style="width:${frameW}px;height:${frameH}px;margin:0 auto;position:relative;overflow:hidden;border-radius:${isAvatar ? '22px' : '16px'};border:2px solid rgba(255,255,255,0.28);background:#07080c;touch-action:none;cursor:grab;box-shadow:inset 0 0 0 1px rgba(0,0,0,0.5);">
                  <canvas id="scrop-canvas" width="${frameW}" height="${frameH}" style="width:100%;height:100%;display:block;"></canvas>
                </div>
                <div style="margin:14px 0;display:flex;align-items:center;gap:10px;">
                  <span style="font-size:11px;color:#a1a1aa;font-weight:800;">🔍</span>
                  <input id="scrop-zoom" type="range" min="1" max="3" step="0.02" value="1" style="flex:1;accent-color:var(--accent);" />
                  <span id="scrop-zoom-val" class="font-latin" style="font-size:11px;color:#e4e4e7;font-weight:800;min-width:38px;text-align:center;">1.0x</span>
                  <button type="button" id="scrop-reset" style="padding:4px 9px;border-radius:8px;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.12);color:#e4e4e7;font-size:10.5px;font-weight:800;cursor:pointer;">↺</button>
                </div>
                <div style="display:flex;gap:8px;">
                  <button type="button" id="scrop-cancel" style="flex:1;padding:10px;border-radius:12px;background:#1f2332;border:1px solid rgba(255,255,255,0.12);color:#e4e4e7;font-size:12.5px;font-weight:800;cursor:pointer;">${isAr ? 'إلغاء' : 'Cancel'}</button>
                  <button type="button" id="scrop-save" class="accent-bg" style="flex:1.3;padding:10px;border-radius:12px;border:none;color:#fff;font-size:12.5px;font-weight:900;cursor:pointer;">✓ ${isAr ? 'حفظ الصورة' : 'Save Photo'}</button>
                </div>
              </div>`;
            document.body.appendChild(modal);

            const stage = modal.querySelector('#scrop-stage');
            const canvas = modal.querySelector('#scrop-canvas');
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            canvas.width = Math.round(frameW * dpr);
            canvas.height = Math.round(frameH * dpr);
            const ctx = canvas.getContext('2d');
            ctx.scale(dpr, dpr);
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            const zoomInp = modal.querySelector('#scrop-zoom');
            const zoomLbl = modal.querySelector('#scrop-zoom-val');

            const baseScale = Math.max(frameW / img.width, frameH / img.height);
            let zoom = 1;
            let panX = 0;
            let panY = 0;

            const clampPan = () => {
              const drawW = img.width * baseScale * zoom;
              const drawH = img.height * baseScale * zoom;
              const maxX = Math.max(0, (drawW - frameW) / 2);
              const maxY = Math.max(0, (drawH - frameH) / 2);
              panX = Math.max(-maxX, Math.min(maxX, panX));
              panY = Math.max(-maxY, Math.min(maxY, panY));
            };

            const draw = () => {
              clampPan();
              ctx.clearRect(0, 0, frameW, frameH);
              ctx.fillStyle = '#07080c';
              ctx.fillRect(0, 0, frameW, frameH);
              const drawW = img.width * baseScale * zoom;
              const drawH = img.height * baseScale * zoom;
              const dx = (frameW - drawW) / 2 + panX;
              const dy = (frameH - drawH) / 2 + panY;
              ctx.drawImage(img, dx, dy, drawW, drawH);
              // Subtle rule-of-thirds guide
              ctx.strokeStyle = 'rgba(255,255,255,0.14)';
              ctx.lineWidth = 1;
              ctx.beginPath();
              ctx.moveTo(frameW / 3, 0); ctx.lineTo(frameW / 3, frameH);
              ctx.moveTo((frameW * 2) / 3, 0); ctx.lineTo((frameW * 2) / 3, frameH);
              ctx.moveTo(0, frameH / 3); ctx.lineTo(frameW, frameH / 3);
              ctx.moveTo(0, (frameH * 2) / 3); ctx.lineTo(frameW, (frameH * 2) / 3);
              ctx.stroke();
              if (zoomLbl) zoomLbl.textContent = zoom.toFixed(1) + 'x';
            };
            draw();

            let dragging = false, lastX = 0, lastY = 0, pinchDist = 0, pinchZoom = 1;
            const onMove = (x, y) => {
              if (!dragging) return;
              panX += (x - lastX);
              panY += (y - lastY);
              lastX = x; lastY = y;
              draw();
            };

            stage.addEventListener('mousedown', (ev) => { dragging = true; lastX = ev.clientX; lastY = ev.clientY; stage.style.cursor = 'grabbing'; });
            const onWinMouseMove = (ev) => onMove(ev.clientX, ev.clientY);
            const onWinMouseUp = () => { dragging = false; stage.style.cursor = 'grab'; };
            window.addEventListener('mousemove', onWinMouseMove);
            window.addEventListener('mouseup', onWinMouseUp);

            stage.addEventListener('touchstart', (ev) => {
              if (ev.touches.length === 2) {
                dragging = false;
                pinchDist = Math.hypot(ev.touches[0].clientX - ev.touches[1].clientX, ev.touches[0].clientY - ev.touches[1].clientY);
                pinchZoom = zoom;
              } else if (ev.touches.length === 1) {
                dragging = true;
                lastX = ev.touches[0].clientX;
                lastY = ev.touches[0].clientY;
              }
            }, { passive: true });
            stage.addEventListener('touchmove', (ev) => {
              if (ev.touches.length === 2 && pinchDist > 0) {
                ev.preventDefault();
                const d = Math.hypot(ev.touches[0].clientX - ev.touches[1].clientX, ev.touches[0].clientY - ev.touches[1].clientY);
                zoom = Math.max(1, Math.min(3, pinchZoom * (d / pinchDist)));
                zoomInp.value = String(zoom);
                draw();
              } else if (ev.touches.length === 1 && dragging) {
                ev.preventDefault();
                onMove(ev.touches[0].clientX, ev.touches[0].clientY);
              }
            }, { passive: false });
            stage.addEventListener('touchend', () => { dragging = false; pinchDist = 0; });

            zoomInp.addEventListener('input', () => { zoom = Math.max(1, Math.min(3, Number(zoomInp.value) || 1)); draw(); });
            modal.querySelector('#scrop-reset').onclick = () => { zoom = 1; panX = 0; panY = 0; zoomInp.value = '1'; draw(); };

            const cleanup = () => {
              window.removeEventListener('mousemove', onWinMouseMove);
              window.removeEventListener('mouseup', onWinMouseUp);
              modal.remove();
            };

            const cancelFn = () => { cleanup(); resolve(null); };
            modal.querySelector('#scrop-close').onclick = cancelFn;
            modal.querySelector('#scrop-cancel').onclick = cancelFn;

            modal.querySelector('#scrop-save').onclick = () => {
              clampPan();
              const outC = document.createElement('canvas');
              outC.width = outW;
              outC.height = outH;
              const octx = outC.getContext('2d');
              octx.imageSmoothingEnabled = true;
              octx.imageSmoothingQuality = 'high';
              const ratio = outW / frameW;
              const drawW = img.width * baseScale * zoom * ratio;
              const drawH = img.height * baseScale * zoom * ratio;
              const dx = (outW - drawW) / 2 + panX * ratio;
              const dy = (outH - drawH) / 2 + panY * ratio;
              octx.fillStyle = '#0a0b0f';
              octx.fillRect(0, 0, outW, outH);
              octx.drawImage(img, dx, dy, drawW, drawH);
              const maxLen = isAvatar ? 280000 : 380000;
              const encodeSmart = () => {
                try {
                  const wp = outC.toDataURL('image/webp', isAvatar ? 0.93 : 0.91);
                  if (wp && wp.startsWith('data:image/webp')) {
                    if (wp.length <= maxLen) return wp;
                    const wp2 = outC.toDataURL('image/webp', 0.84);
                    if (wp2.length <= maxLen) return wp2;
                    return outC.toDataURL('image/webp', 0.76);
                  }
                } catch {}
                let jpg = outC.toDataURL('image/jpeg', isAvatar ? 0.93 : 0.90);
                if (jpg.length > maxLen) jpg = outC.toDataURL('image/jpeg', 0.82);
                if (jpg.length > maxLen) jpg = outC.toDataURL('image/jpeg', 0.74);
                return jpg;
              };
              const dataUrl = encodeSmart();
              cleanup();
              resolve(dataUrl);
            };
          } catch (err) {
            reject(err);
          }
        };

        if (typeof source === 'string' && source.trim()) {
          const srcStr = source.trim();
          if (srcStr.startsWith('data:')) {
            const img = new Image();
            img.onerror = () => reject(new Error('LOAD_ERR'));
            img.onload = () => launchWithImg(img);
            img.src = srcStr;
            return;
          }
          if (typeof loadCanvasImageSafe === 'function') {
            loadCanvasImageSafe(srcStr, 6500).then((loadedImg) => {
              if (loadedImg) launchWithImg(loadedImg);
              else reject(new Error('LOAD_ERR'));
            }).catch(() => reject(new Error('LOAD_ERR')));
            return;
          }
          const img = new Image();
          img.crossOrigin = 'anonymous';
          img.onerror = () => reject(new Error('LOAD_ERR'));
          img.onload = () => launchWithImg(img);
          img.src = srcStr;
          return;
        }

        const file = source;
        if (!file || (file.type && !file.type.startsWith('image/'))) { reject(new Error('NOT_IMAGE')); return; }
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('READ_ERR'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error('LOAD_ERR'));
          img.onload = () => launchWithImg(img);
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    }
    window.openSayroImageCropper = openSayroImageCropper;

    async function editExistingProfilePhoto(kind) {
      const prof = state.userProfile || {};
      const src = kind === 'avatar' ? sanitizeURL(prof.avatarUrl || '') : sanitizeURL(prof.bannerUrl || '');
      if (!src) {
        triggerProfilePhotoPicker(kind);
        return;
      }
      try {
        const croppedUrl = await openSayroImageCropper(src, kind);
        if (!croppedUrl) return;
        if (!state.userProfile) state.userProfile = structuredClone(defaultState.userProfile);
        if (kind === 'avatar') state.userProfile.avatarUrl = croppedUrl;
        else state.userProfile.bannerUrl = croppedUrl;
        saveState(); syncUserCloudProfile(); syncPublicUserRecord();
        renderNavMenus();
        renderProfileView();
        showToast(state.lang === 'ar' ? 'تم قص وتحديث الصورة بنجاح ✨' : 'Photo cropped & updated ✨');
      } catch {
        showToast(state.lang === 'ar' ? 'تعذر قص الصورة الحالية — جرّب اختيار صورة جديدة من جهازك' : 'Could not crop current image — try uploading a new one', 'danger');
      }
    }
    window.editExistingProfilePhoto = editExistingProfilePhoto;

    function triggerProfilePhotoPicker(kind) {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*';
      inp.style.cssText = 'position:fixed;top:-9999px;opacity:0;';
      inp.onchange = (ev) => {
        handleProfilePhotoUpload(ev, kind).finally(() => inp.remove());
      };
      document.body.appendChild(inp);
      inp.click();
    }
    window.triggerProfilePhotoPicker = triggerProfilePhotoPicker;

    async function handleProfilePhotoUpload(e, kind) {
      const inputEl = e && e.target;
      const file = inputEl && inputEl.files && inputEl.files[0];
      if (!file) return;
      try {
        const croppedUrl = await openSayroImageCropper(file, kind);
        if (inputEl) inputEl.value = '';
        if (!croppedUrl) return;
        if (!state.userProfile) state.userProfile = structuredClone(defaultState.userProfile);
        if (kind === 'avatar') state.userProfile.avatarUrl = croppedUrl;
        else state.userProfile.bannerUrl = croppedUrl;
        saveState(); syncUserCloudProfile(); syncPublicUserRecord();
        renderNavMenus();
        renderProfileView();
        showToast(state.lang === 'ar' ? 'تم قص وتحديث الصورة بنجاح ✨' : 'Photo cropped & updated ✨');
      } catch {
        if (inputEl) inputEl.value = '';
        showToast(state.lang === 'ar' ? 'تعذر قراءة الصورة — اختر صورة صالحة' : 'Failed to load image', 'danger');
      }
    }

    function clearProfilePhoto(kind) {
      if (!state.userProfile) return;
      if (kind === 'avatar') state.userProfile.avatarUrl = '';
      else state.userProfile.bannerUrl = '';
      saveState(); syncUserCloudProfile(); syncPublicUserRecord();
      renderNavMenus();
      renderProfileView();
    }

    async function saveDisplayNameQuick() {
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لتعديل اسمك المستعار.', 'Sign in with a verified account to update your display name.')) return;
      const inp = document.getElementById('prof-name-inp');
      const nameVal = (inp ? inp.value : '').trim();
      if (!nameVal || nameVal.length < 2 || nameVal.length > 32) {
        showToast(state.lang === 'ar' ? 'الاسم المستعار يجب أن يكون بين حرفين و32 حرفاً' : 'Display name must be 2-32 characters', 'danger');
        return;
      }
      if (!state.userProfile) state.userProfile = structuredClone(defaultState.userProfile);
      state.userProfile.displayName = nameVal;
      if (fb.ready && fb.user && !fb.user.isAnonymous && fb.authMod && fb.authMod.updateProfile) {
        try { await fb.authMod.updateProfile(fb.user, { displayName: nameVal }); } catch {}
      }
      saveState();
      await syncPublicUserRecord();
      await syncUserCloudProfile();
      renderNavMenus();
      renderProfileView();
      showToast(state.lang === 'ar' ? `تم تأكيد الاسم المستعار «${nameVal}» بنجاح ✨` : `Display name updated to "${nameVal}" ✨`);
    }

    async function togglePrivateAccount(forceVal) {
      if (!state.userProfile) state.userProfile = structuredClone(defaultState.userProfile);
      const next = typeof forceVal === 'boolean' ? forceVal : !state.userProfile.isPrivate;
      state.userProfile.isPrivate = next;
      saveState();
      if (next) await backfillMyFollowEdgesCloud(true);
      await syncPublicUserRecord();
      await syncUserCloudProfile();
      if (currentView === 'profile') renderProfileView();
      if (!document.getElementById('profile-settings-overlay')?.classList.contains('hidden')) renderProfileSettingsMenu();
      showToast(next
        ? (state.lang === 'ar' ? '🔒 تم تفعيل الحساب الخاص — قوائمك ومتابعوك مخفيون عن الجميع' : '🔒 Private Account enabled')
        : (state.lang === 'ar' ? '🌐 أصبح حسابك عاماً الآن' : '🌐 Account is now Public'));
    }

    async function setDmPrivacy(mode) {
      if (!['everyone', 'following', 'mutual'].includes(mode)) return;
      if (!state.userProfile) state.userProfile = structuredClone(defaultState.userProfile);
      state.userProfile.dmPrivacy = mode;
      saveState();
      await syncPublicUserRecord();
      await syncUserCloudProfile();
      if (currentView === 'profile') renderProfileView();
      if (!document.getElementById('profile-settings-overlay')?.classList.contains('hidden')) renderProfileSettingsMenu();
      showToast(state.lang === 'ar' ? 'تم تحديث خصوصية الرسائل الخاصة ✨' : 'DM privacy updated ✨');
    }

    async function saveProfileDetails(e) {
      if (e && e.preventDefault) e.preventDefault();
      if (!requireVerifiedAccount('سجّل الدخول بحساب موثّق لحفظ تعديلات ملفك الشخصي.', 'Sign in with a verified account to save profile settings.')) return;
      const nameVal = (document.getElementById('prof-name-inp')?.value || '').trim();
      const bioVal = (document.getElementById('prof-bio-inp')?.value || '').trim().slice(0, 200);
      const modeVal = document.getElementById('prof-reader-mode')?.value || 'vertical';
      const seekEl = document.getElementById('prof-seek-sec');
      const seekSec = seekEl ? (Number(seekEl.value) || 10) : Number((state.userProfile && state.userProfile.playerSeekSec) || 10);
      const defSpeed = Number(document.getElementById('prof-def-speed')?.value) || 1;
      const autoNext = Boolean(document.getElementById('prof-auto-next')?.checked);
      if (!state.userProfile) state.userProfile = structuredClone(defaultState.userProfile);
      state.userProfile.bio = bioVal;
      state.userProfile.defaultReaderMode = modeVal;
      state.userProfile.playerSeekSec = seekSec;
      state.userProfile.playerDefaultSpeed = defSpeed;
      state.userProfile.playerAutoNext = autoNext;
      if (nameVal && nameVal.length >= 2 && nameVal.length <= 32) {
        state.userProfile.displayName = nameVal;
        if (fb.ready && fb.user && !fb.user.isAnonymous && fb.authMod && fb.authMod.updateProfile) {
          try { await fb.authMod.updateProfile(fb.user, { displayName: nameVal }); } catch {}
        }
      }
      saveState();
      await syncUserCloudProfile();
      await syncPublicUserRecord();
      renderNavMenus();
      renderProfileView();
      showToast(state.lang === 'ar' ? 'تم حفظ إعدادات حسابك بنجاح' : 'Profile & preferences saved');
    }

    function renderProfileView() {
      const isAr = state.lang === 'ar';
      if (!isAuthenticatedMember()) {
        const themeMeta = [
          { k: 'crimson', hex: '#e11d48', ar: 'قرمزي', en: 'Crimson' },
          { k: 'violet', hex: '#8b5cf6', ar: 'بنفسجي', en: 'Violet' },
          { k: 'amber', hex: '#f59e0b', ar: 'ذهبي', en: 'Amber' },
          { k: 'emerald', hex: '#10b981', ar: 'زمردي', en: 'Emerald' },
          { k: 'cyan', hex: '#06b6d4', ar: 'سماوي', en: 'Cyan' }
        ];
        document.getElementById('app-content').innerHTML = `
          <div class="max-w-xl mx-auto space-y-5 pb-6">
            <!-- Top Clean Bar -->
            <div class="flex items-center justify-between gap-2">
              <h1 class="text-lg sm:text-xl font-extrabold text-white">${t('accountTitle')}</h1>
              <button type="button" onclick="openProfileSettingsMenu()" aria-label="${isAr ? 'الإعدادات والأدوات' : 'Settings & Tools'}" class="px-3 py-2 rounded-xl surface-panel hover:border-white/25 text-xs font-bold text-zinc-200 flex items-center gap-1.5 active:scale-95 transition">
                <svg class="w-4 h-4" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" d="M4 7h16M4 12h16M4 17h16"/></svg>
                <span>${isAr ? 'الأدوات' : 'Tools'}</span>
              </button>
            </div>

            <!-- Hero Auth Card (Above the Fold — Zero Clutter!) -->
            <section class="surface-panel rounded-3xl p-5 sm:p-7 space-y-5 shadow-2xl border-white/12">
              <div class="text-center space-y-2.5">
                <div class="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-[#1b1f2d] to-[#08090e] border border-white/15 flex items-center justify-center shadow-2xl">
                  <svg viewBox="0 0 40 40" class="w-10 h-10" fill="none">
                    <path d="M 10.6 25.4 A 11.2 11.2 0 0 1 25.4 10.6" stroke="#f4f4f5" stroke-width="2.6" stroke-linecap="butt" />
                    <path d="M 29.4 14.6 A 11.2 11.2 0 0 1 14.6 29.4" stroke="#f4f4f5" stroke-width="2.6" stroke-linecap="butt" />
                    <circle cx="20" cy="20" r="7.2" stroke="rgba(255,255,255,0.22)" stroke-width="0.9" stroke-dasharray="22 8" />
                    <path d="M 5.5 34.5 L 18.2 18.6 L 34.5 5.5 L 21.8 21.4 Z" fill="var(--accent-hover)" />
                  </svg>
                </div>
                <div class="space-y-1">
                  <h2 class="text-xl sm:text-2xl font-extrabold text-white">${isAr ? 'انضم إلى عالم سايرو' : 'Join the SAYRØ Community'}</h2>
                  <p class="text-xs sm:text-sm text-zinc-400 leading-relaxed max-w-md mx-auto">${isAr ? 'سجّل الدخول بحساب موثّق عبر Google أو البريد الإلكتروني في ثوانٍ لفتح جميع مميزات التطبيق ومزامنة بياناتك سحابياً.' : 'Sign in with Google or Email in seconds to unlock all features and sync across your devices.'}</p>
                </div>
              </div>

              ${renderOAuthButtonsHTML()}

              <div class="space-y-2 pt-1">
                <button type="button" onclick="toggleProfileEmailForm()" class="w-full py-2.5 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.10] border border-white/10 text-xs font-bold text-zinc-300 hover:text-white flex items-center justify-center gap-1.5 transition">
                  <span>✉️</span>
                  <span>${profileGuestEmailExpanded ? (isAr ? 'إخفاء الدخول بالبريد الإلكتروني' : 'Hide Email Sign-In') : (isAr ? 'أو الدخول / إنشاء حساب بالبريد الإلكتروني' : 'Or Sign In / Up with Email')}</span>
                </button>
                ${profileGuestEmailExpanded ? renderEmailAuthFormHTML('prof-auth') : ''}
              </div>
            </section>

            <!-- 4 Clear Account Benefits -->
            <section class="grid grid-cols-2 gap-2.5">
              <div class="surface-panel rounded-2xl p-3.5 space-y-1">
                <span class="text-lg">📚</span>
                <h3 class="text-xs font-extrabold text-white">${isAr ? 'مكتبة ومفضلة سحابية' : 'Cloud Library'}</h3>
                <p class="text-[11px] text-zinc-400 leading-snug">${isAr ? 'احفظ أعمالك وقوائمك وفصولك أوفلاين بدون ضياع' : 'Save favorites, custom lists & offline chapters'}</p>
              </div>
              <div class="surface-panel rounded-2xl p-3.5 space-y-1">
                <span class="text-lg">🎬</span>
                <h3 class="text-xs font-extrabold text-white">${isAr ? 'مشاهدة وقراءة جماعية' : 'Watch & Read Parties'}</h3>
                <p class="text-[11px] text-zinc-400 leading-snug">${isAr ? 'أنشئ مجموعات وشاهد الأنمي والمانجا مع أصدقائك لحظياً' : 'Create groups and watch or read live with friends'}</p>
              </div>
              <div class="surface-panel rounded-2xl p-3.5 space-y-1">
                <span class="text-lg">💬</span>
                <h3 class="text-xs font-extrabold text-white">${isAr ? 'شات وتعليقات وتقييمات' : 'Chat & Community'}</h3>
                <p class="text-[11px] text-zinc-400 leading-snug">${isAr ? 'راسل الأعضاء، شارك رأيك، وقيّم أعمالك المفضلة' : 'Message members, comment, and rate your favorites'}</p>
              </div>
              <div class="surface-panel rounded-2xl p-3.5 space-y-1">
                <span class="text-lg">🏆</span>
                <h3 class="text-xs font-extrabold text-white">${isAr ? 'ملف شخصي ورتب XP' : 'Custom Profile & XP'}</h3>
                <p class="text-[11px] text-zinc-400 leading-snug">${isAr ? 'احجز يوزر @ فريد، خصّص خلفيتك، وشارك بطاقة ذوقك' : 'Claim your @username, customize themes & Taste Card'}</p>
              </div>
            </section>

            <!-- Compact Guest Appearance Strip (Language & Theme) -->
            <section class="surface-panel rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-2">
                <span class="text-xs font-bold text-zinc-400">${isAr ? 'اللون:' : 'Theme:'}</span>
                ${themeMeta.map(tm => `<button type="button" onclick="setSiteTheme('${tm.k}')" title="${escapeHTML(isAr ? tm.ar : tm.en)}" class="w-6 h-6 rounded-full ring-2 transition active:scale-90 ${state.theme === tm.k ? 'ring-white scale-110' : 'ring-transparent opacity-75 hover:opacity-100'}" style="background:${tm.hex}"></button>`).join('')}
              </div>
              <button type="button" onclick="toggleSiteLang()" class="px-3.5 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/15 border border-white/10 text-xs font-extrabold text-white active:scale-95">🌐 ${isAr ? 'English' : 'العربية'}</button>
            </section>
          </div>`;
        return;
      }

      if (!isVerifiedMember()) {
        const uUnv = getActiveUser();
        document.getElementById('app-content').innerHTML = `
          <div class="max-w-lg mx-auto space-y-4 py-6">
            <section class="surface-panel rounded-3xl p-6 space-y-4 border-amber-500/30 shadow-2xl">
              <div class="flex items-center justify-between gap-2">
                <span class="px-2.5 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-amber-300 text-[11px] font-extrabold">⚠️ ${isAr ? 'بريد غير موثّق' : 'Email Unverified'}</span>
                <button type="button" onclick="openProfileSettingsMenu()" class="px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-white/10 text-xs font-bold text-zinc-200">${isAr ? 'الأدوات' : 'Tools'}</button>
              </div>
              <div class="text-center space-y-2 py-2">
                <div class="w-16 h-16 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/35 flex items-center justify-center text-3xl">✉️</div>
                <h2 class="text-xl font-extrabold text-white">${escapeHTML((uUnv && uUnv.name) || 'SAYRØ')}</h2>
                ${uUnv && uUnv.email ? `<p class="text-xs text-zinc-400 font-latin">${escapeHTML(uUnv.email)}</p>` : ''}
                <p class="text-xs sm:text-sm text-amber-100/90 leading-relaxed pt-1">${isAr
                  ? 'أكّد بريدك الإلكتروني لتفعيل حسابك وفتح المكتبة والمفضلة والشات والمجموعات وتخصيص ملفك الشخصي بالكامل.'
                  : 'Verify your email address to activate your account and unlock your library, favorites, chats, groups, and full profile customization.'}</p>
              </div>
              <div class="p-3.5 rounded-2xl bg-[#0a0b0f] border border-white/[0.08] text-[11px] text-zinc-300 leading-relaxed">
                ${isAr
                  ? 'اضغط «إرسال رابط التأكيد» ثم افتح بريدك واضغط الرابط (إذا وصل في Spam اضغط «ليست رسالة غير مرغوب فيها» ليصبح الرابط قابلاً للضغط)، ثم عد هنا واضغط «تحقّق الآن».'
                  : 'Tap Send Verification Link, open the email (if in Spam, mark "Not Spam" first), click the link, then return and tap Check Now.'}
              </div>
              <div class="grid grid-cols-2 gap-2.5">
                <button type="button" onclick="sendAccountVerificationEmail()" class="py-3 px-3 rounded-2xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs sm:text-sm font-extrabold active:scale-95">✉️ ${isAr ? 'إرسال رابط التأكيد' : 'Send Link'}</button>
                <button type="button" onclick="refreshEmailVerificationStatus()" class="py-3 px-3 rounded-2xl accent-bg text-white text-xs sm:text-sm font-extrabold active:scale-95">🔄 ${isAr ? 'تحقّق الآن' : 'Check Now'}</button>
              </div>
              <div class="pt-3 border-t border-white/[0.08] flex items-center justify-between gap-2">
                <button type="button" onclick="handleSignOut()" class="px-4 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-bold">${t('signOut')}</button>
                <button type="button" onclick="openDeleteAccountModal()" class="px-3 py-2 rounded-xl text-rose-400/85 hover:text-rose-300 text-[11px] font-bold">🗑️ ${isAr ? 'حذف الحساب' : 'Delete Account'}</button>
              </div>
            </section>
          </div>`;
        return;
      }

      const u = getActiveUser();
      const prof = state.userProfile || {};
      const stats = getUserStats();
      const all = getAllManga();
      const xpMin = Number(stats.rank.minXp || 0); const xpMax = Math.max(xpMin + 1, Number(stats.rank.nextXp || 150)); const xpPct = stats.rank.isMax ? 100 : Math.max(4, Math.min(100, Math.round(((stats.xp - xpMin) / (xpMax - xpMin)) * 100)));
      const animeWatchCnt = (state.animeHistory || []).length;
      const likesGivenCnt = Object.keys(state.likedComments || {}).length + Object.keys(state.likedRecs || {}).length;

      let subHTML = '';
      if (profileTab === 'overview') {
        const recentRated = Object.entries(state.sayroRatings || {})
          .filter(([, r]) => r && r.userScore)
          .map(([id, r]) => ({ m: all.find(x => x.id === id), score: r.userScore }))
          .filter(x => x.m);
        subHTML = `
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div class="lg:col-span-7 surface-panel rounded-2xl p-5 space-y-4">
              <div>
                <h3 class="text-sm sm:text-base font-extrabold text-white">${t('favoriteGenres')}</h3>
                <p class="text-xs text-zinc-400 mt-1">${t('favGenresHint')}</p>
              </div>
              <div class="flex flex-wrap gap-2">
                ${GENRES.map(g => {
                  const active = (prof.favoriteGenres || []).includes(g.key);
                  return `<button type="button" onclick="toggleFavGenre('${g.key}')" class="px-3 py-1.5 rounded-xl text-xs font-bold border transition active:scale-95 ${active ? 'accent-bg border-transparent text-white shadow' : 'bg-[#0a0b0f] border-white/10 text-zinc-300 hover:border-white/25'}">${active ? '✓ ' : ''}${escapeHTML(g[state.lang])}</button>`;
                }).join('')}
              </div>
              <div class="pt-3 border-t border-white/[0.08] space-y-2.5">
                <h4 class="text-xs font-extrabold text-zinc-300">${state.lang === 'ar' ? 'لون المنصة المفضل' : 'Platform Accent Theme'}</h4>
                <div class="flex flex-wrap items-center gap-2">
                  ${THEMES.map(th => `<button type="button" onclick="setSiteTheme('${th}')" class="px-3 py-1.5 rounded-lg text-xs font-bold border capitalize ${state.theme === th ? 'accent-border accent-soft-bg text-white' : 'bg-[#0a0b0f] border-white/10 text-zinc-400'}">${th}</button>`).join('')}
                </div>
              </div>
            </div>

            <div class="lg:col-span-5 surface-panel rounded-2xl p-5 space-y-4">
              <h3 class="text-sm sm:text-base font-extrabold text-white">${state.lang === 'ar' ? 'ملخص نشاطك في سايرو' : 'Your SAYRØ Activity'}</h3>
              <div class="grid grid-cols-2 gap-2.5 text-xs">
                <div class="p-3 rounded-xl bg-[#0a0b0f] border border-white/[0.07]"><span class="text-zinc-400 block">${escapeHTML(getLibraryStatusLabel('reading', 'mixed', false))}</span><strong class="text-lg text-emerald-400 font-latin">${stats.readingCnt}</strong></div>
                <div class="p-3 rounded-xl bg-[#0a0b0f] border border-white/[0.07]"><span class="text-zinc-400 block">${t('completed')}</span><strong class="text-lg text-sky-400 font-latin">${stats.completedCnt}</strong></div>
                <div class="p-3 rounded-xl bg-[#0a0b0f] border border-white/[0.07]"><span class="text-zinc-400 block">${state.lang === 'ar' ? 'حلقات شوهدت' : 'Episodes Watched'}</span><strong class="text-lg text-violet-400 font-latin">${animeWatchCnt}</strong></div>
                <div class="p-3 rounded-xl bg-[#0a0b0f] border border-white/[0.07]"><span class="text-zinc-400 block">${state.lang === 'ar' ? 'إعجاباتك' : 'Likes Given'}</span><strong class="text-lg accent-text font-latin">${likesGivenCnt}</strong></div>
              </div>
              <div class="space-y-2 pt-2 border-t border-white/[0.08]">
                <h4 class="text-xs font-bold text-zinc-400">${state.lang === 'ar' ? 'آخر تقييماتك في سايرو' : 'Recent SAYRØ Ratings'}</h4>
                ${recentRated.length ? recentRated.slice(0, 5).map(({ m, score }) => `
                  <div data-arg="${escapeHTML(m.id)}" onclick="openDetailModal(this.dataset.arg)" class="flex items-center justify-between p-2 rounded-xl bg-[#0a0b0f] hover:bg-white/[0.05] cursor-pointer">
                    <span class="text-xs font-bold text-white truncate">${escapeHTML(loc(m.title))}</span>
                    <span class="text-xs font-extrabold text-amber-400 font-latin">★ ${score}/10</span>
                  </div>`).join('') : `<p class="text-xs text-zinc-500">${state.lang === 'ar' ? 'قيّم أي مانجا أو أنمي ليظهر هنا ويحسّن اقتراحاتك.' : 'Rate any work to personalize your recommendations.'}</p>`}
              </div>
            </div>
          </div>
          ${renderProfileBadgesShowcaseHTML()}`;
      } else if (profileTab === 'panels') {
        subHTML = `<div id="profile-panel-wall-host" class="surface-panel rounded-2xl p-5"><p class="text-xs text-zinc-400 text-center py-6">${isAr ? 'جاري تحميل جدار اللقطات...' : 'Loading Panel Wall...'}</p></div>`;
        setTimeout(() => renderProfilePanelWall(), 10);
      } else if (profileTab === 'history') {
        const aHist = state.animeHistory || [];
        const mHist = state.history || [];
        subHTML = `
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div class="surface-panel rounded-2xl p-5 space-y-3.5">
              <div class="flex items-center justify-between">
                <h3 class="text-sm font-extrabold text-white">🎬 ${t('continueWatching')} (${aHist.length})</h3>
                ${aHist.length ? `<button type="button" onclick="clearAnimeHistory()" class="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 text-[11px] font-bold">${t('clearHistory')}</button>` : ''}
              </div>
              ${aHist.length ? `<div class="space-y-2">${aHist.map(h => {
                const a = all.find(x => x.id === h.animeId);
                if (!a) return '';
                return `<div data-a="${escapeHTML(a.id)}" data-b="${escapeHTML(h.episodeId)}" onclick="openAnimePlayer(this.dataset.a, this.dataset.b)" class="manga-card rounded-xl p-2.5 flex items-center justify-between gap-3 cursor-pointer">
                  <div class="flex items-center gap-3 min-w-0">
                    <div class="w-10 h-14 rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(a)}</div>
                    <div class="min-w-0"><h4 class="text-xs font-bold text-white truncate">${escapeHTML(loc(a.title))}</h4><p class="text-[11px] accent-text font-semibold truncate">${t('episode')} ${escapeHTML(h.episodeNumber)}</p></div>
                  </div>
                  <span class="px-3 py-1 rounded-lg accent-bg text-[11px] font-bold text-white shrink-0">▶</span>
                </div>`;
              }).join('')}</div>` : `<p class="text-xs text-zinc-500 text-center py-6">${state.lang === 'ar' ? 'لم تشاهد أي حلقة بعد.' : 'No watched episodes yet.'}</p>`}
            </div>

            <div class="surface-panel rounded-2xl p-5 space-y-3.5">
              <div class="flex items-center justify-between">
                <h3 class="text-sm font-extrabold text-white">📖 ${t('continueReading')} (${mHist.length})</h3>
                ${mHist.length ? `<button type="button" onclick="clearReadingHistory()" class="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 text-[11px] font-bold">${t('clearHistory')}</button>` : ''}
              </div>
              ${mHist.length ? `<div class="space-y-2">${mHist.map(h => {
                const m = all.find(x => x.id === h.mangaId);
                if (!m) return '';
                return `<div data-a="${escapeHTML(m.id)}" data-b="${escapeHTML(h.chapterId)}" onclick="openRealChapter(this.dataset.a, this.dataset.b)" class="manga-card rounded-xl p-2.5 flex items-center justify-between gap-3 cursor-pointer">
                  <div class="flex items-center gap-3 min-w-0">
                    <div class="w-10 h-14 rounded-lg overflow-hidden shrink-0 border border-white/10">${renderCoverMedia(m)}</div>
                    <div class="min-w-0"><h4 class="text-xs font-bold text-white truncate">${escapeHTML(loc(m.title))}</h4><p class="text-[11px] accent-text font-semibold">${t('chapter')} ${escapeHTML(h.chapterNumber)} • ${h.page || 1}/${h.totalPages || 1}</p></div>
                  </div>
                  <span class="px-3 py-1 rounded-lg accent-bg text-[11px] font-bold text-white shrink-0">${t('read')}</span>
                </div>`;
              }).join('')}</div>` : `<p class="text-xs text-zinc-500 text-center py-6">${t('emptyHistory')}</p>`}
            </div>
          </div>`;
      } else if (profileTab === 'lists') {
        subHTML = `
          <div class="surface-panel rounded-2xl p-5 space-y-4">
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 class="text-sm sm:text-base font-extrabold text-white">${t('customLists')}</h3>
              <div class="flex gap-2">
                <input id="new-list-name" type="text" placeholder="${escapeHTML(t('newListPlaceholder'))}" class="bg-[#0a0b0f] border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none" />
                <button type="button" onclick="createCustomList();renderProfileView();" class="px-4 py-2 rounded-xl accent-bg text-white text-xs font-bold shrink-0">+ ${t('create')}</button>
              </div>
            </div>
            <div class="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              ${(state.customLists || []).map(list => `
                <div class="p-4 rounded-xl bg-[#0a0b0f] border border-white/[0.08] space-y-3">
                  <div class="flex items-center justify-between">
                    <div><h4 class="text-sm font-extrabold text-white">${escapeHTML(list.name)}</h4><span class="text-[11px] text-zinc-400">${list.items.length} ${t('works')}</span></div>
                    <button type="button" data-list-id="${escapeHTML(list.id)}" onclick="deleteCustomList(this.dataset.listId);renderProfileView();" class="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 text-xs font-bold">${t('delete')}</button>
                  </div>
                  <div class="grid grid-cols-3 gap-2">${list.items.length ? list.items.map(id => {
                    const m = all.find(x => x.id === id);
                    if (!m) return '';
                    return `<div data-arg="${escapeHTML(m.id)}" onclick="openDetailModal(this.dataset.arg)" class="cursor-pointer"><div class="aspect-[5/7] rounded-lg overflow-hidden border border-white/10">${renderCoverMedia(m)}</div><p class="text-[10px] font-bold text-zinc-200 truncate mt-1 text-center">${escapeHTML(loc(m.title))}</p></div>`;
                  }).join('') : '<p class="col-span-3 text-xs text-zinc-500 py-3 text-center">—</p>'}</div>
                </div>`).join('')}
            </div>
          </div>`;
      } else {
        subHTML = `
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <form onsubmit="saveProfileDetails(event)" class="surface-panel rounded-2xl p-5 space-y-4">
              <h3 class="text-sm sm:text-base font-extrabold text-white">✨ ${t('editProfile')}</h3>

              <!-- Photo Album Uploads (Avatar & Banner) -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label class="p-3 rounded-xl bg-[#0a0b0f] hover:bg-[#181b25] border border-dashed border-white/20 cursor-pointer flex items-center justify-center gap-2 text-xs font-bold text-zinc-200 transition">
                  <span>📷 ${t('uploadAvatar')}</span>
                  <input type="file" accept="image/*" onchange="handleProfilePhotoUpload(event, 'avatar')" class="hidden" />
                </label>
                <label class="p-3 rounded-xl bg-[#0a0b0f] hover:bg-[#181b25] border border-dashed border-white/20 cursor-pointer flex items-center justify-center gap-2 text-xs font-bold text-zinc-200 transition">
                  <span>🖼️ ${t('uploadBanner')}</span>
                  <input type="file" accept="image/*" onchange="handleProfilePhotoUpload(event, 'banner')" class="hidden" />
                </label>
              </div>
              ${(prof.avatarUrl || prof.bannerUrl) ? `
                <div class="flex flex-wrap gap-2 text-[11px]">
                  ${prof.avatarUrl ? `<button type="button" onclick="clearProfilePhoto('avatar')" class="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 font-bold">✕ ${state.lang === 'ar' ? 'إزالة الصورة الشخصية' : 'Remove Avatar'}</button>` : ''}
                  ${prof.bannerUrl ? `<button type="button" onclick="clearProfilePhoto('banner')" class="px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-300 font-bold">✕ ${state.lang === 'ar' ? 'إزالة الخلفية المرفوعة' : 'Remove Banner'}</button>` : ''}
                </div>` : ''}

              <!-- Ready-Made Wallpapers Gallery -->
              <div class="space-y-2">
                <label class="text-[11px] text-zinc-400 font-bold block">${t('presetBanners')}</label>
                <div class="grid grid-cols-4 gap-2">
                  ${PRESET_BANNERS.filter(b => !b.ownerOnly || isOwnerUser()).map(b => {
                    const active = !prof.bannerUrl && (prof.bannerPreset || 'crimson-moon') === b.id;
                    const lockedVip = Boolean(b.plusOnly && isSubscriptionPaywallActive() && !isPlusSubscriber());
                    return `<button type="button" onclick="setProfileBannerPreset('${b.id}')" class="h-11 rounded-xl border-2 relative overflow-hidden active:scale-95 ${active ? 'border-white shadow-lg scale-[1.03]' : (b.plusOnly ? 'border-amber-400/45 opacity-90 hover:opacity-100' : 'border-white/10 opacity-80 hover:opacity-100')}" style="background:${b.css}" title="${escapeHTML(b[state.lang])}">${lockedVip ? '<span class="absolute top-0.5 end-1 text-[9px] drop-shadow">🔒</span>' : ''}<span class="absolute bottom-0.5 inset-x-0 text-[9px] font-bold text-white/95 text-center truncate px-1 drop-shadow">${escapeHTML(b[state.lang])}</span></button>`;
                  }).join('')}
                </div>
              </div>

              <!-- Ready-Made Avatar Icons & Colors -->
              <div class="space-y-2">
                <label class="text-[11px] text-zinc-400 font-bold block">${state.lang === 'ar' ? 'أو اختر رمزاً ولوناً جاهزاً' : 'Or pick a ready-made badge & color'}</label>
                <div class="flex flex-wrap gap-1.5">
                  ${AVATAR_EMOJIS.map(em => `<button type="button" onclick="setProfileAvatar('${em}', null)" class="w-8 h-8 rounded-xl border text-sm flex items-center justify-center ${!prof.avatarUrl && prof.avatarEmoji === em ? 'accent-border accent-soft-bg' : 'bg-[#0a0b0f] border-white/10'}">${em}</button>`).join('')}
                </div>
                <div class="flex flex-wrap gap-2 pt-1">
                  ${AVATAR_COLORS.map(col => `<button type="button" onclick="setProfileAvatar(null, '${col}')" class="w-6 h-6 rounded-full ring-2 ${prof.avatarBg === col ? 'ring-white scale-110' : 'ring-transparent'}" style="background:${col}"></button>`).join('')}
                </div>
              </div>

              <div class="space-y-2.5 pt-2 border-t border-white/[0.08]">
                <div class="p-3 rounded-xl bg-[#0a0b0f] border border-white/10 space-y-2">
                  <div class="flex items-center justify-between text-[11px]">
                    <span class="font-bold text-zinc-300">✏️ ${state.lang === 'ar' ? 'الاسم المستعار (يظهر في ملفك والشات والتعليقات)' : 'Display Name'}</span>
                    <span class="text-[10px] text-zinc-500">${state.lang === 'ar' ? '2 - 32 حرف' : '2 - 32 chars'}</span>
                  </div>
                  <div class="flex gap-2">
                    <input id="prof-name-inp" type="text" maxlength="32" value="${escapeHTML(u ? u.name : '')}" placeholder="${escapeHTML(t('displayNamePh'))}" class="flex-1 bg-[#12141c] border border-white/15 rounded-xl px-3.5 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-white/35" />
                    <button type="button" onclick="saveDisplayNameQuick()" class="px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-extrabold shrink-0 active:scale-95">${state.lang === 'ar' ? 'تأكيد الاسم' : 'Save Name'}</button>
                  </div>
                </div>
                <div class="p-3 rounded-xl bg-[#0a0b0f] border border-white/10 space-y-2">
                  <div class="flex items-center justify-between text-[11px]">
                    <span class="font-bold text-zinc-300">@ ${state.lang === 'ar' ? 'اسم المستخدم الفريد (Username)' : 'Unique @Username'}</span>
                    <span class="text-[10px] text-zinc-500">${isOwnerUser() ? (state.lang === 'ar' ? '👑 المالك: حتى حرف أو رقم واحد' : '👑 Owner: 1+ char') : (state.lang === 'ar' ? '3 أحرف فأكثر • يتغيّر كل 30 يوم' : '3+ chars • 30-day cooldown')}</span>
                  </div>
                  <div class="flex gap-2" dir="ltr">
                    <div class="relative flex-1">
                      <span class="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500 font-bold text-xs">@</span>
                      <input id="prof-username-inp" type="text" value="${escapeHTML(prof.username || '')}" oninput="checkUsernameLive(this.value)" placeholder="${isOwnerUser() ? 'r' : 'username'}" class="w-full bg-[#12141c] border border-white/15 rounded-xl pl-7 pr-3 py-2 text-xs text-white font-latin focus:outline-none" />
                    </div>
                    <button type="button" onclick="claimProfileUsername()" class="px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-extrabold shrink-0">${state.lang === 'ar' ? 'حفظ اليوزر' : 'Claim'}</button>
                  </div>
                  <div id="prof-username-feedback" class="text-[11px] min-h-[16px]"></div>
                </div>
                <textarea id="prof-bio-inp" rows="2" placeholder="${state.lang === 'ar' ? 'نبذة قصيرة عنك (مثال: عاشق مانجا وأنمي الغموض)...' : 'Short bio...'}" class="w-full bg-[#0a0b0f] border border-white/10 rounded-xl p-3 text-xs sm:text-sm text-white">${escapeHTML(prof.bio || '')}</textarea>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <select id="prof-reader-mode" class="bg-[#0a0b0f] border border-white/10 rounded-xl px-3 py-2 text-xs font-bold text-white">
                    <option value="vertical"${(prof.defaultReaderMode || 'vertical') === 'vertical' ? ' selected' : ''}>${state.lang === 'ar' ? 'قارئ المانجا: عمودي' : 'Reader: Vertical'}</option>
                    <option value="page"${prof.defaultReaderMode === 'page' ? ' selected' : ''}>${state.lang === 'ar' ? 'قارئ المانجا: صفحة بصفحة' : 'Reader: Single Page'}</option>
                  </select>

                </div>
                <div class="flex flex-wrap items-center justify-between gap-2 bg-[#0a0b0f] border border-white/10 rounded-xl px-3 py-2 text-xs">
                  <select id="prof-def-speed" class="bg-transparent text-white font-bold font-latin focus:outline-none">
                    ${[0.75, 1, 1.25, 1.5, 2].map(sp => `<option value="${sp}"${(prof.playerDefaultSpeed || 1) === sp ? ' selected' : ''}>${state.lang === 'ar' ? 'سرعة الفيديو:' : 'Speed:'} ${sp}x</option>`).join('')}
                  </select>
                  <label class="flex items-center gap-2 text-zinc-300 cursor-pointer font-semibold">
                    <input id="prof-auto-next" type="checkbox" ${prof.playerAutoNext !== false ? 'checked' : ''} class="accent-rose-600" />
                    <span>${state.lang === 'ar' ? 'تشغيل الحلقة التالية تلقائياً' : 'Auto-next episode'}</span>
                  </label>
                </div>
              </div>
              <!-- Privacy & Reciprocal Lock Controls -->
              <div class="p-3.5 rounded-xl bg-[#0a0b0f] border border-white/10 space-y-3">
                <div class="flex items-start justify-between gap-3">
                  <div class="space-y-1 min-w-0">
                    <div class="flex items-center gap-1.5">
                      <span class="text-xs font-extrabold text-white">🔒 ${state.lang === 'ar' ? 'جعل الحساب خاصاً (Private Account)' : 'Private Account'}</span>
                    </div>
                    <p class="text-[11px] text-zinc-400 leading-relaxed">${state.lang === 'ar'
                      ? 'يخفي قائمة متابعيك، ومن تتابعهم، والأعمال التي تشاهدها وتقرأها عن الآخرين. بالمقابل لن تتمكن أنت أيضاً من رؤية متابِعي ومتابَعي الآخرين طوال فترة التفعيل.'
                      : 'Hides your followers, following, and watched/read works from others. Reciprocally, you also cannot view other users’ followers or following lists while enabled.'}</p>
                  </div>
                  <button type="button" role="switch" aria-checked="${prof.isPrivate ? 'true' : 'false'}" onclick="togglePrivateAccount()" class="sayro-switch shrink-0 mt-0.5 ${prof.isPrivate ? 'is-on' : ''}"></button>
                </div>
                <div class="pt-2.5 border-t border-white/[0.07] space-y-1.5">
                  <label class="text-[11px] font-bold text-zinc-300 block">💬 ${state.lang === 'ar' ? 'من يستطيع بدء محادثة خاصة معك؟' : 'Who can start a private DM with you?'}</label>
                  <select onchange="setDmPrivacy(this.value)" class="w-full bg-[#12141c] border border-white/15 rounded-xl px-3 py-2 text-xs font-bold text-white">
                    <option value="everyone"${(prof.dmPrivacy || 'everyone') === 'everyone' ? ' selected' : ''}>🌐 ${state.lang === 'ar' ? 'الجميع' : 'Everyone'}</option>
                    <option value="following"${prof.dmPrivacy === 'following' ? ' selected' : ''}>👤 ${state.lang === 'ar' ? 'الأشخاص الذين أتابعهم فقط' : 'People I follow only'}</option>
                    <option value="mutual"${prof.dmPrivacy === 'mutual' ? ' selected' : ''}>🤝 ${state.lang === 'ar' ? 'المتابعة المتبادلة فقط (أتابعه ويتابعني)' : 'Mutual followers only'}</option>
                  </select>
                </div>
              </div>
              <button type="submit" class="w-full py-2.5 rounded-xl accent-bg text-white text-xs sm:text-sm font-bold">${state.lang === 'ar' ? 'حفظ التعديلات' : 'Save Profile'}</button>
            </form>

            <div class="surface-panel rounded-2xl p-5 space-y-4">
              <div class="flex items-center justify-between">
                <h3 class="text-sm sm:text-base font-extrabold text-white">${t('accountTitle')}</h3>
                <span class="text-[10px] px-2 py-0.5 rounded-full ${fb.ready ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'} font-bold">${fb.ready ? '☁️ Sync Ready' : (state.lang === 'ar' ? 'غير متصل' : 'Offline')}</span>
              </div>
              ${u ? `
                <div class="p-4 rounded-xl bg-[#0a0b0f] border border-white/[0.08] space-y-2">
                  <div class="flex items-center justify-between gap-2">
                    <p class="text-[11px] text-zinc-400">${t('signedInAs')}</p>
                    ${fb.user && !fb.user.isAnonymous ? (fb.user.emailVerified
                      ? `<span class="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[10px] font-extrabold">✓ ${state.lang === 'ar' ? 'بريد موثّق' : 'Verified'}</span>`
                      : `<span class="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-extrabold">⚠️ ${state.lang === 'ar' ? 'بريد غير موثّق' : 'Unverified'}</span>`) : ''}
                  </div>
                  <p class="text-base font-extrabold text-white">${escapeHTML(u.name)}</p>
                  ${u.email ? `<p class="text-xs text-zinc-400 font-latin">${escapeHTML(u.email)}</p>` : ''}
                </div>
                ${fb.user && !fb.user.isAnonymous && !fb.user.emailVerified ? `
                  <div class="p-3.5 rounded-xl bg-amber-500/[0.09] border border-amber-500/30 space-y-2.5">
                    <div class="space-y-1">
                      <p class="text-xs font-extrabold text-amber-200">✉️ ${state.lang === 'ar' ? 'أكّد بريدك الإلكتروني لحماية حسابك' : 'Verify your email to secure your account'}</p>
                      <p class="text-[11px] text-amber-100/80 leading-relaxed">${state.lang === 'ar' ? 'اضغط «إرسال رابط التأكيد» ثم افتح البريد (إذا وصل في الرسائل غير المرغوب فيها Spam اضغط «ليست رسالة غير مرغوب فيها» ليصبح الرابط قابلاً للضغط مباشرة)، وبعدها اضغط «تحقّق الآن».' : 'Tap Send Verification Link, open the email (if in Spam, mark "Not Spam" so the link becomes clickable), then tap Check Now.'}</p>
                    </div>
                    <div class="grid grid-cols-2 gap-2">
                      <button type="button" onclick="sendAccountVerificationEmail()" class="py-2 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-extrabold active:scale-95">${state.lang === 'ar' ? '✉️ إرسال رابط التأكيد' : '✉️ Send Link'}</button>
                      <button type="button" onclick="refreshEmailVerificationStatus()" class="py-2 px-3 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/15 text-white text-xs font-extrabold active:scale-95">${state.lang === 'ar' ? '🔄 تحقّق الآن' : '🔄 Check Now'}</button>
                    </div>
                  </div>` : ''}
                ${fb.user && !fb.user.isAnonymous && fb.user.email ? `
                  <button type="button" onclick="handleForgotPassword(true)" class="w-full py-2 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/10 text-zinc-200 text-xs font-bold active:scale-95">🔑 ${state.lang === 'ar' ? 'إرسال رابط تغيير كلمة المرور إلى بريدي' : 'Send password reset link to my email'}</button>` : ''}
                <button type="button" onclick="handleSignOut()" class="w-full py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs sm:text-sm font-bold">${t('signOut')}</button>
                ${fb.user && !fb.user.isAnonymous ? `
                  <div class="pt-3 mt-1 border-t border-white/[0.08]">
                    <button type="button" onclick="openDeleteAccountModal()" class="w-full py-2 rounded-xl bg-transparent hover:bg-rose-500/10 border border-rose-500/20 text-rose-400/90 hover:text-rose-300 text-[11px] font-bold active:scale-95 transition">🗑️ ${state.lang === 'ar' ? 'حذف الحساب نهائياً' : 'Delete Account Permanently'}</button>
                  </div>` : ''}
              ` : `
                <form onsubmit="handleAuthSubmit(event, 'signin')" class="space-y-3">
                  <input id="auth-name-input" type="text" placeholder="${escapeHTML(t('displayNamePh'))}" class="w-full bg-[#0a0b0f] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white" />
                  <input id="auth-email-input" type="email" required placeholder="${escapeHTML(t('emailPh'))}" class="w-full bg-[#0a0b0f] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white font-latin" />
                  <input id="auth-pass-input" type="password" required minlength="6" placeholder="${escapeHTML(t('passPh'))}" class="w-full bg-[#0a0b0f] border border-white/10 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white font-latin" />
                  <div class="flex justify-end">
                    <button type="button" onclick="handleForgotPassword(false)" class="text-[11px] font-bold accent-text hover:underline">${state.lang === 'ar' ? 'نسيت كلمة المرور؟' : 'Forgot password?'}</button>
                  </div>
                  <div class="grid grid-cols-2 gap-2 pt-0.5">
                    <button type="submit" class="py-2.5 rounded-xl accent-bg text-white text-xs sm:text-sm font-bold active:scale-95">${t('loginBtn')}</button>
                    <button type="button" onclick="handleAuthSubmit(event, 'signup')" class="py-2.5 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/10 text-white text-xs sm:text-sm font-bold active:scale-95">${t('createAccount')}</button>
                  </div>
                  <div class="relative flex items-center py-2">
                    <div class="flex-grow border-t border-white/10"></div>
                    <span class="mx-3 text-[10px] font-bold text-zinc-500">${state.lang === 'ar' ? 'أو الدخول السريع عبر' : 'Or continue with'}</span>
                    <div class="flex-grow border-t border-white/10"></div>
                  </div>
                  <div>
                    <button type="button" onclick="signInWithProvider('google')" class="w-full py-2.5 px-3 rounded-xl bg-white hover:bg-zinc-100 text-zinc-900 text-xs font-extrabold flex items-center justify-center gap-2 active:scale-95 shadow">
                      <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.7-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.9-2.1-6.8-5H1.2v3.1C3.2 21.3 7.3 24 12 24z"/><path fill="#FBBC05" d="M5.2 14.2c-.2-.7-.4-1.4-.4-2.2s.1-1.5.4-2.2V6.7H1.2C.4 8.3 0 10.1 0 12s.4 3.7 1.2 5.3l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.7l4 3.1c.9-2.9 3.6-5 6.8-5z"/></svg>
                      <span>${state.lang === 'ar' ? 'المتابعة عبر Google' : 'Continue with Google'}</span>
                    </button>
                  </div>
                </form>`}
            </div>
          </div>`;
      }

      document.getElementById('app-content').innerHTML = `
        <div class="space-y-6">
          <section class="surface-panel rounded-2xl overflow-hidden shadow-2xl">
            <div class="h-32 sm:h-40 relative ${sanitizeURL(prof.bannerUrl) ? 'cursor-zoom-in' : ''}" style="${getBannerStyleCSS(prof)}" ${sanitizeURL(prof.bannerUrl) ? `data-banner-src="${safeAttrURL(prof.bannerUrl)}" onclick="if(!event.target.closest('button,label,input,a') && typeof openV100Lightbox==='function')openV100Lightbox(this.dataset.bannerSrc, {kind:'banner', editable:true})"` : ''}>
              <div class="absolute inset-0 bg-gradient-to-t from-[#12141c] via-[#12141c]/35 to-transparent pointer-events-none"></div>
              <div class="absolute top-2.5 inset-x-2.5 flex flex-wrap items-center justify-end gap-1.5 z-10">
                ${isSubscriptionPaywallActive() ? `<button type="button" onclick="openSayroPlusModal()" class="px-3 py-1.5 rounded-full bg-gradient-to-r from-amber-500 to-rose-500 hover:brightness-110 border border-amber-200/40 text-[11px] font-black text-zinc-950 flex items-center gap-1 shadow-lg active:scale-95"><span>💎</span><span>${isPlusSubscriber() ? 'SAYRØ+' : (state.lang === 'ar' ? 'اشتراك' : 'Plus')}</span></button>` : ''}
                <button type="button" onclick="openWrappedModal()" class="px-3 py-1.5 rounded-full bg-gradient-to-r from-violet-600 to-rose-600 hover:brightness-110 border border-white/25 text-[11px] font-extrabold text-white flex items-center gap-1.5 shadow-lg active:scale-95" title="${state.lang === 'ar' ? 'ملخصك التفاعلي في سايرو' : 'Your Interactive SAYRØ Wrapped'}"><span>🎁</span><span>Wrapped</span></button>
                <button type="button" onclick="openTasteCardModal()" class="px-3 py-1.5 rounded-full accent-bg hover:brightness-110 border border-white/20 text-[11px] font-extrabold text-white flex items-center gap-1.5 shadow-lg active:scale-95" title="${state.lang === 'ar' ? 'توليد بطاقة ذوقي القابلة للمشاركة' : 'Generate shareable SAYRØ Taste Card'}"><span>✨</span><span>${state.lang === 'ar' ? 'بطاقة ذوقي' : 'Taste Card'}</span></button>
                ${u ? `<button type="button" onclick="shareMyProfileLink()" class="px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/15 text-[11px] font-bold text-white flex items-center gap-1.5 active:scale-95" title="${state.lang === 'ar' ? 'مشاركة رابط حسابي المباشر' : 'Share my profile link'}"><svg class="w-3.5 h-3.5 text-sky-400" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"/></svg><span class="hidden sm:inline">${state.lang === 'ar' ? 'رابط حسابي' : 'Share Profile'}</span></button>` : ''}
                <label class="px-3 py-1.5 rounded-full bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/15 text-[11px] font-bold text-white cursor-pointer flex items-center gap-1.5 active:scale-95">
                  <span>🖼️</span><span class="hidden sm:inline">${state.lang === 'ar' ? 'تغيير الخلفية' : 'Change Cover'}</span>
                  <input type="file" accept="image/*" onchange="handleProfilePhotoUpload(event, 'banner')" class="hidden" />
                </label>
                <button type="button" onclick="openProfileSettingsMenu()" aria-label="${state.lang === 'ar' ? 'الإعدادات والأدوات' : 'Settings & Tools'}" class="w-9 h-9 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-md border border-white/20 text-white flex items-center justify-center shadow-lg active:scale-90 transition">
                  <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24"><path stroke-linecap="round" d="M4 7h16M4 12h16M4 17h16"/></svg>
                </button>
              </div>
            </div>
            <div class="px-5 sm:px-7 pb-6 -mt-14 relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div class="flex items-end gap-4 min-w-0">
                <div class="relative shrink-0">
                  <div class="w-22 h-22 sm:w-24 sm:h-24 rounded-2xl overflow-hidden flex items-center justify-center text-3xl font-extrabold text-white border-4 border-[#12141c] shadow-2xl ${stats.rank.frame || ''} ${isOwnerUser() ? 'owner-avatar-ring' : ''}" style="width:88px;height:88px;background:${escapeHTML(prof.avatarBg || '#e11d48')}">
                    ${sanitizeURL(prof.avatarUrl) ? `<img src="${safeAttrURL(prof.avatarUrl)}" alt="" onclick="if(typeof openV100Lightbox==='function')openV100Lightbox(this.src, {kind:'avatar', editable:true})" class="w-full h-full object-cover cursor-zoom-in" />` : escapeHTML(prof.avatarEmoji || (u ? (u.name || 'U').charAt(0).toUpperCase() : '✨'))}
                  </div>
                  <label class="absolute -bottom-1.5 -end-1.5 w-8 h-8 rounded-full accent-bg border-2 border-[#12141c] text-white flex items-center justify-center text-xs cursor-pointer shadow-lg active:scale-90" title="${escapeHTML(t('uploadAvatar'))}">
                    📷
                    <input type="file" accept="image/*" onchange="handleProfilePhotoUpload(event, 'avatar')" class="hidden" />
                  </label>
                </div>
                <div class="min-w-0 pb-1">
                  <div class="flex flex-wrap items-center gap-2">
                    <h1 class="text-xl sm:text-2xl font-extrabold text-white truncate">${escapeHTML(u ? u.name : (state.lang === 'ar' ? 'زائر سايرو' : 'SAYRØ Guest'))}</h1>
                    ${isOwnerUser() ? ownerBadgeHTML() : ''}
                    ${isPlusSubscriber() && !isOwnerUser() ? plusBadgeHTML() : ''}
                    <span class="px-2.5 py-0.5 rounded-lg accent-soft-bg accent-text text-xs font-extrabold">${escapeHTML(stats.rank.icon)} ${escapeHTML(stats.rank[state.lang])}</span>
                  </div>
                  <div class="flex flex-wrap items-center gap-2 mt-1.5 text-xs">
                    ${prof.username ? `<span class="font-latin font-bold accent-text">@${escapeHTML(prof.username)}</span>` : ''}
                    ${prof.isPrivate ? `<span class="px-2 py-0.5 rounded-full bg-zinc-800 border border-white/10 text-[10px] font-bold text-zinc-300">🔒 ${state.lang === 'ar' ? 'خاص' : 'Private'}</span>` : ''}
                    <button type="button" data-uid="${escapeHTML(u ? u.uid : '')}" onclick="openFollowListModal(this.dataset.uid, 'followers')" class="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-zinc-200 font-bold active:scale-95 transition"><strong class="text-white font-latin">${getMyFollowersCount()}</strong> ${state.lang === 'ar' ? 'متابِع' : 'Followers'}</button>
                    <button type="button" data-uid="${escapeHTML(u ? u.uid : '')}" onclick="openFollowListModal(this.dataset.uid, 'following')" class="px-2.5 py-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] text-zinc-200 font-bold active:scale-95 transition"><strong class="text-white font-latin">${(state.following || []).length}</strong> ${state.lang === 'ar' ? 'يتابع' : 'Following'}</button>
                  </div>
                  <p class="text-xs text-zinc-400 mt-1">${escapeHTML(prof.bio || (state.lang === 'ar' ? 'خصّص صورتك وخلفيتك واهتماماتك من تبويب الحساب' : 'Customize your avatar, cover, and preferences'))}</p>
                </div>
              </div>
              <div class="w-full sm:w-64 space-y-1.5">
                <div class="flex items-center justify-between text-[11px] font-bold">
                  <button type="button" onclick="document.getElementById('xp-guide-box')?.classList.toggle('hidden')" class="inline-flex items-center gap-1 text-zinc-300 hover:text-white underline decoration-dotted">
                    <span>${t('readerRank')}</span>
                    <span class="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-amber-300 font-bold">? ${state.lang === 'ar' ? 'كيف أزيد XP' : 'How XP works'}</span>
                  </button>
                  <span class="accent-text font-latin">${stats.xp} / ${stats.rank.nextXp} XP</span>
                </div>
                <div class="h-2 rounded-full bg-[#0a0b0f] overflow-hidden border border-white/10">
                  <div class="h-full v106-xp-fill rounded-full transition-all duration-500" style="width:${xpPct}%;min-width:6px;background:linear-gradient(90deg,var(--accent),var(--accent-hover));"></div>
                </div>
              </div>
            </div>
            <div class="grid grid-cols-2 sm:grid-cols-4 border-t border-white/[0.08] bg-[#0e1017]">
              <div class="p-3.5 text-center border-e border-white/[0.06]"><div class="text-lg font-extrabold text-white font-latin">${stats.totalLib}</div><div class="text-[11px] text-zinc-400">${t('library')}</div></div>
              <div class="p-3.5 text-center sm:border-e border-white/[0.06]"><div class="text-lg font-extrabold accent-text font-latin">${stats.histCnt + animeWatchCnt}</div><div class="text-[11px] text-zinc-400">${state.lang === 'ar' ? 'فصول وحلقات' : 'Read & Watched'}</div></div>
              <div class="p-3.5 text-center border-t sm:border-t-0 border-e border-white/[0.06]"><div class="text-lg font-extrabold text-amber-400 font-latin">${stats.ratedCnt}</div><div class="text-[11px] text-zinc-400">${state.lang === 'ar' ? 'تقييماتك' : 'Ratings'}</div></div>
              <div class="p-3.5 text-center border-t sm:border-t-0 border-white/[0.06]"><div class="text-lg font-extrabold text-emerald-400 font-latin">${stats.commentsCnt + likesGivenCnt}</div><div class="text-[11px] text-zinc-400">${state.lang === 'ar' ? 'تفاعلاتك' : 'Interactions'}</div></div>
            </div>
            <!-- Motivating XP System & Ranks Guide -->
            <div id="xp-guide-box" class="hidden p-4 sm:p-5 border-t border-white/[0.08] bg-[#0a0b0f]/90 space-y-3 animate-modal-in text-xs">
              <div class="flex items-center justify-between">
                <h4 class="font-extrabold text-white">🏆 ${state.lang === 'ar' ? 'كيف تجمع نقاط الخبرة (XP) وترفع رتبتك في سايرو؟' : 'How to earn XP & level up your SAYRØ Rank'}</h4>
                <button type="button" onclick="document.getElementById('xp-guide-box')?.classList.add('hidden')" class="text-zinc-400 hover:text-white text-xs px-1.5">✕</button>
              </div>
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <div class="p-2.5 rounded-xl bg-[#12141c] border border-white/[0.07] flex items-center justify-between"><span class="text-zinc-300">${state.lang === 'ar' ? 'إكمال عمل' : 'Complete a work'}</span><strong class="text-emerald-400 font-latin">+25 XP</strong></div>
                <div class="p-2.5 rounded-xl bg-[#12141c] border border-white/[0.07] flex items-center justify-between"><span class="text-zinc-300">${state.lang === 'ar' ? 'قراءة فصل / مشاهدة حلقة' : 'Read Ch / Watch Ep'}</span><strong class="text-sky-400 font-latin">+18 XP</strong></div>
                <div class="p-2.5 rounded-xl bg-[#12141c] border border-white/[0.07] flex items-center justify-between"><span class="text-zinc-300">${state.lang === 'ar' ? 'تقييم عمل' : 'Rate a work'}</span><strong class="text-amber-400 font-latin">+15 XP</strong></div>
                <div class="p-2.5 rounded-xl bg-[#12141c] border border-white/[0.07] flex items-center justify-between"><span class="text-zinc-300">${state.lang === 'ar' ? 'إضافة للمكتبة' : 'Add to library'}</span><strong class="text-violet-400 font-latin">+12 XP</strong></div>
                <div class="p-2.5 rounded-xl bg-[#12141c] border border-white/[0.07] flex items-center justify-between"><span class="text-zinc-300">${state.lang === 'ar' ? 'تعليق أو رد' : 'Comment / Reply'}</span><strong class="accent-text font-latin">+10 XP</strong></div>
                <div class="p-2.5 rounded-xl bg-[#12141c] border border-white/[0.07] flex items-center justify-between"><span class="text-zinc-300">${state.lang === 'ar' ? 'إعجاب أو ترشيح' : 'Like / Upvote'}</span><strong class="text-pink-400 font-latin">+3 XP</strong></div>
              </div>
              <div class="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-zinc-400">
                <span class="font-bold text-zinc-300">${state.lang === 'ar' ? 'الرتب:' : 'Ranks:'}</span>
                <span class="px-2 py-0.5 rounded-md bg-white/[0.05]">🌱 ${state.lang === 'ar' ? 'مبتدئ' : 'Novice'} (0)</span>
                <span class="px-2 py-0.5 rounded-md bg-white/[0.05]">⚡ ${state.lang === 'ar' ? 'مستكشف' : 'Explorer'} (150)</span>
                <span class="px-2 py-0.5 rounded-md bg-white/[0.05]">🛡️ ${state.lang === 'ar' ? 'حارس' : 'Keeper'} (400)</span>
                <span class="px-2 py-0.5 rounded-md bg-white/[0.05]">🔮 ${state.lang === 'ar' ? 'سيد الفصول' : 'Master'} (800)</span>
                <span class="px-2 py-0.5 rounded-md bg-white/[0.05]">🔥 ${state.lang === 'ar' ? 'قائد الساحة' : 'Captain'} (1400)</span>
                <span class="px-2 py-0.5 rounded-md bg-white/[0.05]">⚔️ ${state.lang === 'ar' ? 'إمبراطور' : 'Emperor'} (2200)</span>
                <span class="px-2 py-0.5 rounded-md bg-white/[0.05]">🌌 ${state.lang === 'ar' ? 'أسطورة' : 'Legend'} (3500)</span>
                <span class="px-2 py-0.5 rounded-md accent-soft-bg accent-text font-bold">👑 ${state.lang === 'ar' ? 'خالد سايرو' : 'Immortal'} (5000+)</span>
              </div>
            </div>
          </section>

          ${(() => {
            const offCnt = Object.keys(state.offlineChapters || {}).length;
            return offCnt > 0 ? `
              <button type="button" onclick="openOfflineVaultNow()" class="w-full p-3.5 rounded-2xl obsidian-capsule border-emerald-500/30 hover:border-emerald-400/50 flex items-center justify-between gap-3 text-start active:scale-[0.99] transition">
                <div class="flex items-center gap-3 min-w-0">
                  <span class="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 flex items-center justify-center text-lg shrink-0">✈️</span>
                  <div class="min-w-0">
                    <span class="text-xs sm:text-sm font-extrabold text-white block truncate">${isAr ? 'خزنة القراءة بدون إنترنت (أوفلاين)' : 'Offline Reading Vault'}</span>
                    <span class="text-[11px] text-emerald-300 font-bold block truncate">${isAr ? `${offCnt} فصل محفوظ وجاهز للقراءة في أي وقت` : `${offCnt} downloaded chapter(s) ready anytime`}</span>
                  </div>
                </div>
                <span class="px-3 py-1.5 rounded-full bg-emerald-500 text-zinc-950 text-[11px] font-black shrink-0">${isAr ? 'فتح' : 'Open'}</span>
              </button>` : '';
          })()}

          <!-- Quick Signature Tools Row in Profile -->
          <div class="grid grid-cols-3 gap-2">
            <button type="button" onclick="openTheoriesModal()" class="surface-panel hover:border-white/25 rounded-2xl p-3 text-start active:scale-[0.98] transition space-y-1">
              <div class="flex items-center justify-between"><span class="text-base">📌</span><span class="text-[10px] font-black accent-text font-latin">${(state.theories || []).length}</span></div>
              <p class="text-[11px] font-extrabold text-white truncate">${isAr ? 'دفتر النظريات' : 'Theories'}</p>
            </button>
            <button type="button" onclick="sayroHaptic(6);setProfileTab('panels')" class="surface-panel hover:border-white/25 rounded-2xl p-3 text-start active:scale-[0.98] transition space-y-1 ${profileTab === 'panels' ? 'accent-border' : ''}">
              <div class="flex items-center justify-between"><span class="text-base">📸</span><span id="prof-panels-cnt" class="text-[10px] font-black text-emerald-300 font-latin">${cachedPanelSnapsCount}</span></div>
              <p class="text-[11px] font-extrabold text-white truncate">${isAr ? 'جدار اللقطات' : 'Panel Wall'}</p>
            </button>
            <button type="button" onclick="openArenaModal()" class="surface-panel hover:border-white/25 rounded-2xl p-3 text-start active:scale-[0.98] transition space-y-1">
              <div class="flex items-center justify-between"><span class="text-base">⚔️</span><span class="text-[10px] font-black text-amber-300 font-latin">${Object.values(state.arenaWins || {}).reduce((s, n) => s + Number(n || 0), 0)}</span></div>
              <p class="text-[11px] font-extrabold text-white truncate">${isAr ? 'حلبة 1v1' : 'Arena 1v1'}</p>
            </button>
          </div>

          <div class="obsidian-capsule rounded-2xl p-1.5 flex flex-wrap gap-1">
            <button type="button" onclick="sayroHaptic(6);setProfileTab('overview')" class="flex-1 min-w-[82px] px-2.5 py-2 rounded-xl text-xs font-extrabold transition active:scale-95 ${profileTab === 'overview' ? 'accent-bg text-white shadow' : 'text-zinc-400 hover:text-white'}">${t('overviewTab')}</button>
            <button type="button" onclick="sayroHaptic(6);setProfileTab('panels')" class="flex-1 min-w-[74px] px-2.5 py-2 rounded-xl text-xs font-extrabold transition active:scale-95 ${profileTab === 'panels' ? 'accent-bg text-white shadow' : 'text-zinc-400 hover:text-white'}">${isAr ? 'اللقطات' : 'Panels'}</button>
            <button type="button" onclick="sayroHaptic(6);setProfileTab('history')" class="flex-1 min-w-[68px] px-2.5 py-2 rounded-xl text-xs font-extrabold transition active:scale-95 ${profileTab === 'history' ? 'accent-bg text-white shadow' : 'text-zinc-400 hover:text-white'}">${t('history')}</button>
            <button type="button" onclick="sayroHaptic(6);setProfileTab('lists')" class="flex-1 min-w-[68px] px-2.5 py-2 rounded-xl text-xs font-extrabold transition active:scale-95 ${profileTab === 'lists' ? 'accent-bg text-white shadow' : 'text-zinc-400 hover:text-white'}">${t('customLists')}</button>
            <button type="button" onclick="sayroHaptic(6);setProfileTab('account')" class="flex-1 min-w-[82px] px-2.5 py-2 rounded-xl text-xs font-extrabold transition active:scale-95 ${profileTab === 'account' ? 'accent-bg text-white shadow' : 'text-zinc-400 hover:text-white'}">${t('accountTab')}</button>
          </div>

          ${subHTML}
        </div>`;
    }

    function openAccountModal() {
      if (!isVerifiedMember()) {
        openWelcomeAuthModal({ isOnboarding: false });
        return;
      }
      switchView('profile');
      setProfileTab('account');
    }

    function closeAccountModal() {
      document.getElementById('account-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    function formatAuthError(err) {
      const code = (err && err.code) || '';
      const isAr = state.lang === 'ar';
      if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        return isAr ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة' : 'Invalid email or password';
      }
      if (code === 'auth/email-already-in-use') {
        return isAr ? 'هذا البريد مسجّل مسبقاً — جرّب تسجيل الدخول أو استعادة كلمة المرور' : 'Email already in use — sign in or reset password';
      }
      if (code === 'auth/weak-password') {
        return isAr ? 'كلمة المرور ضعيفة — استخدم 6 أحرف على الأقل' : 'Password is too weak (6+ characters required)';
      }
      if (code === 'auth/invalid-email') {
        return isAr ? 'صيغة البريد الإلكتروني غير صحيحة' : 'Invalid email format';
      }
      if (code === 'auth/too-many-requests') {
        return isAr ? 'محاولات كثيرة متتالية — انتظر دقيقة ثم حاول مجدداً' : 'Too many attempts — please wait a minute and retry';
      }
      if (code === 'auth/network-request-failed') {
        return isAr ? 'تعذر الاتصال بالإنترنت — تحقق من الشبكة وحاول مجدداً' : 'Network error — check your connection';
      }
      if (code === 'auth/unauthorized-domain') {
        return isAr ? 'هذا النطاق غير مضاف في Authorized Domains داخل Firebase Authentication' : 'This domain is not authorized in Firebase Authentication settings';
      }
      if (code === 'auth/popup-blocked') {
        return isAr ? 'المتصفح منع النافذة المنبثقة لتسجيل الدخول — اسمح بها وحاول مجدداً' : 'Sign-in popup was blocked by your browser — please allow popups';
      }
      if (code === 'auth/account-exists-with-different-credential') {
        return isAr ? 'هذا البريد مسجّل بطريقة دخول أخرى — سجّل الدخول بالبريد وكلمة المرور' : 'Account already exists with a different sign-in method';
      }
      if (code === 'auth/web-storage-unsupported' || code === 'auth/missing-initial-state') {
        return isAr ? 'المتصفح يحجب حفظ الجلسة (وضع التصفح الخاص أو قيود الكوكيز) — افتح سايرو في متصفح عادي' : 'Browser storage is restricted (Private mode or cookie blocking) — open in a standard browser tab';
      }
      if (code === 'auth/internal-error') {
        return isAr ? 'تعذر إتمام الربط مع Google — حدّث الصفحة وحاول مجدداً أو استخدم البريد الإلكتروني' : 'Internal auth error — refresh the page and retry or use Email sign-in';
      }
      return (err && err.message) || (isAr ? 'حدث خطأ أثناء المصادقة' : 'Authentication error');
    }

    let lastVerifyEmailSentAt = 0;

    async function sendAccountVerificationEmail() {
      const isAr = state.lang === 'ar';
      if (!fb.ready || !fb.auth || !fb.authMod || !fb.user || fb.user.isAnonymous) {
        showToast(isAr ? 'سجّل الدخول بحسابك أولاً' : 'Sign in to your account first', 'danger');
        return;
      }
      if (fb.user.emailVerified) {
        showToast(isAr ? 'بريدك الإلكتروني موثّق بالفعل ✓' : 'Your email is already verified ✓');
        if (currentView === 'profile') renderProfileView();
        return;
      }
      const now = Date.now();
      const waitSec = Math.ceil((60000 - (now - lastVerifyEmailSentAt)) / 1000);
      if (waitSec > 0) {
        showToast(isAr ? `انتظر ${waitSec} ثانية قبل إعادة الإرسال` : `Wait ${waitSec}s before resending`, 'danger');
        return;
      }
      try {
        fb.auth.languageCode = isAr ? 'ar' : 'en';
        const actionCfg = { url: 'https://rhmdan927-pixe.github.io/sayro/', handleCodeInApp: false };
        try {
          await fb.authMod.sendEmailVerification(fb.user, actionCfg);
        } catch (cfgErr) {
          if (cfgErr && (cfgErr.code === 'auth/unauthorized-continue-uri' || cfgErr.code === 'auth/invalid-continue-uri')) {
            await fb.authMod.sendEmailVerification(fb.user);
          } else { throw cfgErr; }
        }
        lastVerifyEmailSentAt = Date.now();
        showToast(isAr
          ? 'تم إرسال رابط التأكيد إلى بريدك ✉️ إذا وصلت الرسالة في Spam اضغط «ليست رسالة غير مرغوب فيها» ليصبح الرابط قابلاً للضغط مباشرة.'
          : 'Verification link sent ✉️ If it lands in Spam, mark "Not Spam" so the link becomes clickable.', undefined, 8000);
      } catch (err) {
        showToast(formatAuthError(err), 'danger');
      }
    }

    async function refreshEmailVerificationStatus() {
      const isAr = state.lang === 'ar';
      if (!fb.ready || !fb.auth || !fb.user || fb.user.isAnonymous) return;
      try {
        await fb.user.reload();
        if (fb.auth.currentUser) fb.user = fb.auth.currentUser;
        await fb.user.getIdToken(true);
        updateAccountHeaderUI();
        if (isVerifiedMember()) closeWelcomeAuthModal(false);
        renderCurrentView();
        if (currentDetailId && !document.getElementById('detail-modal')?.classList.contains('hidden')) {
          const curM = getAllManga().find(x => x.id === currentDetailId);
          if (curM) renderDetailModal(curM);
        }
        if (fb.user.emailVerified) {
          showToast(isAr ? 'تم توثيق بريدك الإلكتروني بنجاح! جميع المميزات مفتوحة الآن ✓' : 'Email verified! All features are now unlocked ✓');
        } else {
          showToast(isAr ? 'لم يتم التأكيد بعد — افتح الرابط المرسل لبريدك ثم اضغط تحقّق الآن' : 'Not verified yet — click the link in your email first', 'danger');
        }
      } catch (err) {
        showToast(formatAuthError(err), 'danger');
      }
    }

    async function handleForgotPassword(useCurrentUserEmail = false, prefix = 'auth') {
      const isAr = state.lang === 'ar';
      if (!fb.ready || !fb.auth || !fb.authMod) {
        showToast(isAr ? 'خدمة الحسابات غير متاحة حالياً — تحقق من الإنترنت وحاول مجدداً' : 'Account service is currently unavailable — check your connection', 'danger');
        return;
      }
      let email = '';
      if (useCurrentUserEmail && fb.user && fb.user.email) {
        email = fb.user.email.trim();
      } else {
        const inp = document.getElementById(`${prefix}-email-input`) || document.getElementById('auth-email-input');
        email = (inp ? inp.value : '').trim();
        if (!email) {
          if (inp) inp.focus();
          showToast(isAr ? 'اكتب بريدك الإلكتروني في خانة البريد بالأعلى أولاً ثم اضغط نسيت كلمة المرور' : 'Enter your email address above first, then tap Forgot password', 'danger');
          return;
        }
      }
      try {
        fb.auth.languageCode = isAr ? 'ar' : 'en';
        const actionCfg = { url: 'https://rhmdan927-pixe.github.io/sayro/', handleCodeInApp: false };
        try {
          await fb.authMod.sendPasswordResetEmail(fb.auth, email, actionCfg);
        } catch (cfgErr) {
          if (cfgErr && (cfgErr.code === 'auth/unauthorized-continue-uri' || cfgErr.code === 'auth/invalid-continue-uri')) {
            await fb.authMod.sendPasswordResetEmail(fb.auth, email);
          } else { throw cfgErr; }
        }
        showToast(isAr
          ? 'تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك ✉️ إذا وصلت في Spam اضغط «ليست رسالة غير مرغوب فيها» ليصبح الرابط قابلاً للضغط مباشرة.'
          : 'Password reset link sent ✉️ If it lands in Spam, mark "Not Spam" so the link becomes clickable.', undefined, 8000);
      } catch (err) {
        showToast(formatAuthError(err), 'danger');
      }
    }

    async function handleAuthSubmit(e, mode, prefix = 'auth') {
      if (e && e.preventDefault) e.preventDefault();
      const name = (document.getElementById(`${prefix}-name-input`)?.value || document.getElementById('auth-name-input')?.value || '').trim();
      const email = (document.getElementById(`${prefix}-email-input`)?.value || document.getElementById('auth-email-input')?.value || '').trim();
      const pass = document.getElementById(`${prefix}-pass-input`)?.value || document.getElementById('auth-pass-input')?.value || '';
      if (!email || pass.length < 6) {
        showToast(state.lang === 'ar' ? 'أدخل بريداً صحيحاً وكلمة مرور (6 أحرف على الأقل)' : 'Enter a valid email and 6+ char password', 'danger');
        return;
      }
      if (!fb.ready || !fb.auth || !fb.authMod) {
        showToast(state.lang === 'ar'
          ? 'تعذر الاتصال بخدمة الحسابات حالياً — تحقق من الإنترنت وحاول مجدداً'
          : 'Account service unavailable — check your internet connection and retry', 'danger');
        return;
      }
      try {
        if (mode === 'signup') {
          const cred = await fb.authMod.createUserWithEmailAndPassword(fb.auth, email, pass);
          if (name && fb.authMod.updateProfile) { try { await fb.authMod.updateProfile(cred.user, { displayName: name }); } catch {} }
          try {
            if (fb.authMod.sendEmailVerification) {
              fb.auth.languageCode = state.lang === 'ar' ? 'ar' : 'en';
              const actionCfg = { url: 'https://rhmdan927-pixe.github.io/sayro/', handleCodeInApp: false };
              await fb.authMod.sendEmailVerification(cred.user, actionCfg).catch(() => fb.authMod.sendEmailVerification(cred.user));
              lastVerifyEmailSentAt = Date.now();
            }
          } catch {}
          await syncUserCloudProfile();
          updateAccountHeaderUI();
          if (!document.getElementById('welcome-auth-modal')?.classList.contains('hidden')) renderWelcomeAuthModal();
          renderCurrentView();
          showToast(state.lang === 'ar' ? 'تم إنشاء حسابك وإرسال رابط تأكيد البريد ✉️' : 'Account created! Verification email sent ✉️');
          return;
        } else {
          await fb.authMod.signInWithEmailAndPassword(fb.auth, email, pass);
          await syncUserCloudProfile();
          updateAccountHeaderUI();
          if (isVerifiedMember()) closeWelcomeAuthModal(false);
          else if (!document.getElementById('welcome-auth-modal')?.classList.contains('hidden')) renderWelcomeAuthModal();
          renderCurrentView();
          showToast(isVerifiedMember()
            ? (state.lang === 'ar' ? 'تم تسجيل الدخول بنجاح ✨' : 'Signed in successfully ✨')
            : (state.lang === 'ar' ? 'تم الدخول — أكّد بريدك الإلكتروني لتفعيل جميع المميزات ✉️' : 'Signed in — verify your email to unlock all features ✉️'));
          return;
        }
      } catch (err) {
        showToast(formatAuthError(err), 'danger');
        return;
      }
    }

    function clearPrivateLocalUserData() {
      // Stop any active chat stream and private UI overlays
      if (activeChatUnsub) { try { activeChatUnsub(); } catch {} activeChatUnsub = null; }
      activeChatId = null;
      activeChatType = null;
      activeChatCloudSynced = false;
      activeChatLoadError = '';
      activeReplyTarget = null;
      pendingDeleteCommentKey = null;
      dmCloudInitialized = false;
      grpCloudInitialized = false;
      myFollowerUids = [];
      myFollowersCloudInitialized = false;
      publicFollowersCache = {};
      followEdgesBackfilledUid = '';
      notifiedIncomingMsgIds.clear();
      const bannerWrap = document.getElementById('live-msg-banner-wrap');
      if (bannerWrap) bannerWrap.innerHTML = '';

      // Wipe all private user state while keeping public catalog/display preferences
      state.localUser = null;
      state.cachedAuthUser = null;
      state.userProfile = structuredClone(defaultState.userProfile);
      state.library = {};
      state.history = [];
      state.animeHistory = [];
      state.customLists = structuredClone(defaultState.customLists);
      state.following = [];
      state.chats = {};
      const openGroupsOnly = {};
      Object.entries(state.groups || {}).forEach(([gid, g]) => {
        if (g && g.privacy === 'open') {
          openGroupsOnly[gid] = Object.assign({}, g, { messages: [] });
        }
      });
      state.groups = openGroupsOnly;
      clearGroupMsgsSessionCache();
      state.chatLastRead = {};
      state.chatLastReadMsgId = {};
      state.notifications = [];
      state.likedComments = {};
      state.likedRecs = {};
      resetMySubState();
      state.dailyGuess = structuredClone(defaultState.dailyGuess);
      state.watchPartiesHosted = 0;
      state.nightOwlUnlocked = false;
      state.airingReminders = {};
      state.airingRemindedToday = {};
      state.errorLogs = [];
      state.ownerAlertWebhook = '';
      Object.values(state.sayroRatings || {}).forEach(r => {
        if (r && typeof r === 'object') r.userScore = null;
      });
      saveState();
      updateNotificationBadge();
      updateOwnerQuickBadge();
    }

    async function handleSignOut() {
      const isAr = state.lang === 'ar';
      let syncedOk = true;
      // 1. Sync user's latest private data (and owner catalog if owner) to cloud BEFORE clearing local device
      if (fb.ready && fb.user && !fb.user.isAnonymous) {
        if (isCloudOwner()) {
          clearTimeout(ownerCloudSyncTimer);
          try { await syncOwnerCatalogCloud(); } catch {}
        }
        syncedOk = await syncUserCloudProfile();
      }
      if (!syncedOk && !window.confirm(isAr ? 'تعذّرت المزامنة. تسجيل الخروج الآن قد يحذف تغييرات لم تُحفظ. هل تريد المتابعة؟' : 'Sync failed. Signing out now may lose unsaved changes. Continue?')) return;
      // 2. Unsubscribe private listeners & close private overlays
      clearAuthenticatedCloudSubs();
      ownerUnlocked = false;
      if (!document.getElementById('social-hub-overlay')?.classList.contains('hidden')) closeSocialHub();
      if (!document.getElementById('notifications-overlay')?.classList.contains('hidden')) closeNotificationsCenter();
      if (!document.getElementById('owner-modal')?.classList.contains('hidden')) closeOwnerModal();
      if (!document.getElementById('profile-settings-overlay')?.classList.contains('hidden')) closeProfileSettingsMenu();

      // 3. Sign out from Firebase Auth
      if (fb.ready && fb.auth && fb.authMod) {
        try { await fb.authMod.signOut(fb.auth); } catch {}
      }
      cloudProfileUid = '';
      fb.user = null;

      // 4. Wipe all private account data from this device
      clearPrivateLocalUserData();
      updateAccountHeaderUI();
      renderCurrentView();
      if (currentDetailId && !document.getElementById('detail-modal')?.classList.contains('hidden')) {
        updateDetailRatingBox(currentDetailId);
        updateDetailRecsBox(currentDetailId);
        updateDetailCommentsBox(currentDetailId);
      }
      showToast(syncedOk
        ? (isAr ? 'تمت المزامنة وتسجيل الخروج ومسح بياناتك الخاصة من هذا الجهاز بأمان 🔒' : 'Synced, signed out, and cleared private data from this device 🔒')
        : (isAr ? 'تم تسجيل الخروج ومسح بياناتك الخاصة من الجهاز (تعذرت المزامنة قبل الخروج)' : 'Signed out and cleared local private data (cloud sync could not complete)'));
    }

    function hasPasswordProvider(user) {
      return Boolean(user && Array.isArray(user.providerData) && user.providerData.some(p => p && p.providerId === 'password'));
    }

    function openDeleteAccountModal() {
      if (!fb.ready || !fb.user || fb.user.isAnonymous) {
        showToast(state.lang === 'ar' ? 'سجّل الدخول بحسابك أولاً' : 'Sign in first', 'danger');
        return;
      }
      const isAr = state.lang === 'ar';
      const isOwnerAcct = isCloudOwner();
      const needsPwd = hasPasswordProvider(fb.user);
      const expectedPhrase = isOwnerAcct ? OWNER_EMAIL : (isAr ? 'حذف' : 'DELETE');
      const modal = document.getElementById('delete-account-modal');
      const body = document.getElementById('delete-account-modal-body');
      if (!modal || !body) return;
      modal.classList.remove('hidden');
      lockBodyScroll();
      body.innerHTML = `
        <div class="flex items-center justify-between gap-2">
          <h3 class="text-sm sm:text-base font-extrabold text-rose-300">⚠️ ${isAr ? 'حذف الحساب نهائياً' : 'Delete Account Permanently'}</h3>
          <button type="button" aria-label="إغلاق / Close" onclick="closeDeleteAccountModal()" class="w-8 h-8 rounded-full bg-white/[0.07] hover:bg-white/15 text-zinc-300 flex items-center justify-center text-xs">✕</button>
        </div>
        <div class="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-100 leading-relaxed space-y-1.5">
          <p class="font-extrabold">${isAr ? 'هذا الإجراء نهائي ولا يمكن التراجع عنه:' : 'This action is permanent and cannot be undone:'}</p>
          <p class="text-[11px] text-rose-200/90">${isAr ? 'سيُطلب التحقق من هويتك أولاً قبل مسح أي بيانات، ثم يُحذف ملفك الشخصي ومكتبتك واسم المستخدم (@) وتعليقاتك وتقييماتك وترشيحاتك وحساب Firebase نهائياً.' : 'You will re-authenticate first before any data is erased, then your profile, library, @username, comments, ratings, recommendations, and Firebase account will be permanently deleted.'}</p>
          ${isOwnerAcct ? `<p class="text-[11px] text-amber-300 font-extrabold pt-1">👑 ${isAr ? 'تنبيه هام: هذا هو حساب مالك المنصة! حذف الحساب سيفقدك صلاحية لوحة المالك.' : 'Warning: This is the site owner account!'}</p>` : ''}
        </div>
        ${needsPwd ? `
        <div class="space-y-1.5">
          <label class="block text-xs text-zinc-300 font-bold">${isAr ? 'كلمة المرور الحالية (للتحقق قبل الحذف):' : 'Current password (required to re-authenticate):'}</label>
          <input id="del-acct-pwd-inp" type="password" autocomplete="current-password" placeholder="••••••••" oninput="onDeleteAccountInput()" class="w-full bg-[#0a0b0f] border border-white/15 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white focus:outline-none focus:border-rose-400" />
        </div>` : ''}
        <div class="space-y-2">
          <label class="block text-xs text-zinc-300 font-bold">${isAr ? `اكتب «${escapeHTML(expectedPhrase)}» للتأكيد:` : `Type "${escapeHTML(expectedPhrase)}" to confirm:`}</label>
          <input id="del-acct-confirm-inp" type="text" autocomplete="off" placeholder="${escapeHTML(expectedPhrase)}" oninput="onDeleteAccountInput()" class="w-full bg-[#0a0b0f] border border-rose-500/35 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-white focus:outline-none focus:border-rose-400" />
        </div>
        <div class="grid grid-cols-2 gap-2.5 pt-1">
          <button type="button" onclick="closeDeleteAccountModal()" class="py-2.5 rounded-xl bg-[#181b25] hover:bg-white/15 border border-white/10 text-white text-xs font-bold">${isAr ? 'إلغاء' : 'Cancel'}</button>
          <button type="button" id="del-acct-confirm-btn" disabled onclick="confirmDeleteAccount()" class="py-2.5 rounded-xl bg-rose-600/40 text-white/50 text-xs font-extrabold cursor-not-allowed transition">${isAr ? 'تأكيد الحذف النهائي' : 'Confirm Delete'}</button>
        </div>`;
    }

    function closeDeleteAccountModal() {
      document.getElementById('delete-account-modal')?.classList.add('hidden');
      unlockBodyScrollIfNoneOpen();
    }

    function onDeleteAccountInput() {
      const isAr = state.lang === 'ar';
      const expected = isCloudOwner() ? OWNER_EMAIL : (isAr ? 'حذف' : 'DELETE');
      const val = document.getElementById('del-acct-confirm-inp')?.value || '';
      const pwdInp = document.getElementById('del-acct-pwd-inp');
      const pwdOk = !pwdInp || String(pwdInp.value || '').length >= 6;
      const ok = pwdOk && String(val || '').trim().toLowerCase() === expected.toLowerCase();
      const btn = document.getElementById('del-acct-confirm-btn');
      if (!btn) return;
      btn.disabled = !ok;
      btn.className = ok
        ? 'py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold active:scale-95 transition'
        : 'py-2.5 rounded-xl bg-rose-600/40 text-white/50 text-xs font-extrabold cursor-not-allowed transition';
    }

    async function confirmDeleteAccount() {
      const isAr = state.lang === 'ar';
      if (!fb.ready || !fb.auth || !fb.authMod || !fb.user || fb.user.isAnonymous) return;
      const btn = document.getElementById('del-acct-confirm-btn');
      const restoreBtn = () => {
        if (btn) {
          btn.disabled = false;
          btn.textContent = isAr ? 'تأكيد الحذف النهائي' : 'Confirm Delete';
        }
      };
      if (btn) { btn.disabled = true; btn.textContent = isAr ? '⏳ جاري التحقق...' : '⏳ Verifying...'; }
      const user = fb.user;
      const uid = user.uid;
      const handle = (state.userProfile && state.userProfile.username || '').trim().toLowerCase();

      // STEP 1: Re-authenticate FIRST before deleting ANY cloud document!
      // Guarantees deleteUser(user) will NOT fail with auth/requires-recent-login after data wipe.
      try {
        const isPwd = hasPasswordProvider(user);
        const isGoogle = Array.isArray(user.providerData) && user.providerData.some(p => p && p.providerId === 'google.com');
        if (isPwd && fb.authMod.EmailAuthProvider && fb.authMod.reauthenticateWithCredential) {
          const pwd = document.getElementById('del-acct-pwd-inp')?.value || '';
          if (pwd.length < 6) {
            showToast(isAr ? 'أدخل كلمة المرور الحالية أولاً' : 'Enter your current password first', 'danger');
            restoreBtn();
            return;
          }
          const cred = fb.authMod.EmailAuthProvider.credential(user.email || '', pwd);
          await fb.authMod.reauthenticateWithCredential(user, cred);
        } else if (isGoogle && fb.authMod.GoogleAuthProvider && fb.authMod.reauthenticateWithPopup) {
          const provider = new fb.authMod.GoogleAuthProvider();
          await fb.authMod.reauthenticateWithPopup(user, provider);
        } else {
          const lastSignInMs = Date.parse((user.metadata && user.metadata.lastSignInTime) || '') || 0;
          if (!lastSignInMs || (Date.now() - lastSignInMs) > 4 * 60 * 1000) {
            showToast(isAr
              ? 'لأمانك: سجّل الخروج ثم سجّل الدخول مرة أخرى، وبعدها اضغط حذف الحساب فوراً.'
              : 'For security: please sign out, sign back in, then delete your account immediately.', 'danger', 8500);
            closeDeleteAccountModal();
            return;
          }
        }
      } catch (reauthErr) {
        showToast(formatAuthError(reauthErr), 'danger', 7000);
        restoreBtn();
        return;
      }

      if (btn) btn.textContent = isAr ? '⏳ جاري مسح البيانات...' : '⏳ Erasing data...';

      // STEP 2: Strict, complete cloud cleanup BEFORE deleting Firebase Auth!
      const cleanupFailures = [];
      const trackTask = (label, promise) => promise.catch(err => {
        if (err && err.code === 'not-found') return;
        cleanupFailures.push(`${label}: ${(err && (err.code || err.message)) || 'error'}`);
      });

      const myFollowingSnap = Array.isArray(state.following) ? state.following.slice() : [];
      const cleanupTasks = [];

      myFollowingSnap.forEach(tid => {
        if (tid) cleanupTasks.push(trackTask('followers', fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, 'publicUsers', tid, 'followers', uid))));
      });

      if (typeof fb.fsMod.query === 'function' && typeof fb.fsMod.where === 'function' && typeof fb.fsMod.getDocs === 'function') {
        cleanupTasks.push(trackTask('comments', (async () => {
          const snap = await fb.fsMod.getDocs(fb.fsMod.query(fb.fsMod.collection(fb.db, 'comments'), fb.fsMod.where('uid', '==', uid)));
          await Promise.all(snap.docs.map(d => fb.fsMod.deleteDoc(d.ref)));
        })()));

        cleanupTasks.push(trackTask('recommendations', (async () => {
          const snap = await fb.fsMod.getDocs(fb.fsMod.query(fb.fsMod.collection(fb.db, 'recommendations'), fb.fsMod.where('uid', '==', uid)));
          await Promise.all(snap.docs.map(d => fb.fsMod.deleteDoc(d.ref)));
        })()));

        cleanupTasks.push(trackTask('dm_messages', (async () => {
          const chatsSnap = await fb.fsMod.getDocs(fb.fsMod.query(fb.fsMod.collection(fb.db, 'chats'), fb.fsMod.where('participants', 'array-contains', uid)));
          for (const chatDoc of chatsSnap.docs) {
            const mSnap = await fb.fsMod.getDocs(fb.fsMod.query(fb.fsMod.collection(fb.db, 'chats', chatDoc.id, 'messages'), fb.fsMod.where('uid', '==', uid)));
            await Promise.all(mSnap.docs.map(md => fb.fsMod.deleteDoc(md.ref)));
          }
        })()));

        cleanupTasks.push(trackTask('group_messages', (async () => {
          const grpSnap = await fb.fsMod.getDocs(fb.fsMod.query(fb.fsMod.collection(fb.db, 'groups'), fb.fsMod.where('members', 'array-contains', uid)));
          for (const gDoc of grpSnap.docs) {
            const mSnap = await fb.fsMod.getDocs(fb.fsMod.query(fb.fsMod.collection(fb.db, 'groups', gDoc.id, 'messages'), fb.fsMod.where('uid', '==', uid)));
            await Promise.all(mSnap.docs.map(md => fb.fsMod.deleteDoc(md.ref)));
          }
        })()));
      }

      if (typeof fb.fsMod.deleteField === 'function') {
        Object.entries(state.sayroRatings || {}).forEach(([workId, r]) => {
          if (r && (r.userScore || (r.votes && r.votes[uid]))) {
            cleanupTasks.push(trackTask('ratings', fb.fsMod.updateDoc(fb.fsMod.doc(fb.db, 'ratings', String(workId)), {
              [`votes.${uid}`]: fb.fsMod.deleteField(),
              updatedAt: Date.now()
            })));
          }
        });
      }

      await Promise.all(cleanupTasks);

      if (handle) await trackTask('username', fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, 'usernames', handle)));
      await trackTask('publicProfile', fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, 'publicUsers', uid)));
      await trackTask('privateProfile', fb.fsMod.deleteDoc(fb.fsMod.doc(fb.db, 'users', uid, 'profile', 'data')));

      if (cleanupFailures.length > 0) {
        logSiteError('Account Delete Cleanup', cleanupFailures.slice(0, 4).join(' | '));
        showToast(isAr
          ? `⚠️ تعذّر مسح بعض بياناتك من السحابة (${cleanupFailures.length})، لذلك تم إيقاف حذف الحساب لحمايتك من بقاء بيانات معلّقة. أعد المحاولة الآن.`
          : `⚠️ Failed to erase some cloud data (${cleanupFailures.length}). Account deletion was halted so no orphan data remains. Please retry.`, 'danger', 9500);
        restoreBtn();
        return;
      }

      // STEP 3: Delete Firebase Auth account
      try {
        await fb.authMod.deleteUser(user);
      } catch (err) {
        if (err && err.code === 'auth/requires-recent-login') {
          showToast(isAr
            ? 'لأمانك: سجّل الخروج ثم سجّل الدخول مرة أخرى، وبعدها اضغط حذف الحساب فوراً.'
            : 'For security: please sign out, sign back in, then delete your account immediately.', 'danger', 8500);
        } else {
          showToast(formatAuthError(err), 'danger', 7000);
        }
        closeDeleteAccountModal();
        return;
      }
      cloudProfileUid = '';
      clearAuthenticatedCloudSubs();
      ownerUnlocked = false;
      fb.user = null;
      clearPrivateLocalUserData();
      closeDeleteAccountModal();
      updateAccountHeaderUI();
      renderCurrentView();
      showToast(isAr ? 'تم حذف حسابك وبياناتك نهائياً.' : 'Your account and data have been permanently deleted.', undefined, 6000);
    }

    // -----------------------------------------------------------------------
    // 15. NEXT-GEN CANVAS AI TRANSLATOR (32-Pixel Border-Aware Median Sampling + Zero Glow)
    // -----------------------------------------------------------------------
    function getPageKey(pageNum) { return readerState.chapterId + '_p' + pageNum; }

    function preparePageCanvas(imgSrc, key) {
      if (pageCanvasCache[key] && pageCanvasCache[key].src === imgSrc) {
        return Promise.resolve(pageCanvasCache[key]);
      }
      return new Promise((resolve, reject) => {
        const img = new Image();
        const isLocalData = /^data:|^blob:/i.test(imgSrc || '');
        if (!isLocalData) img.crossOrigin = 'anonymous';
        img.onload = () => {
          const maxDim = 1600;
          const nw = img.naturalWidth || img.width || 800;
          const nh = img.naturalHeight || img.height || 1200;
          const ratio = Math.min(1, maxDim / Math.max(nw, nh));
          const w = Math.max(1, Math.round(nw * ratio));
          const h = Math.max(1, Math.round(nh * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, w, h);
          try {
            ctx.getImageData(0, 0, 1, 1);
          } catch {
            reject(new Error('CORS_BLOCKED'));
            return;
          }
          const entry = { canvas, ctx, width: w, height: h, src: imgSrc };
          pageCanvasCache[key] = entry;
          resolve(entry);
        };
        img.onerror = () => reject(new Error('CORS_BLOCKED'));
        img.src = sanitizeURL(imgSrc);
      });
    }
    // 32-Perimeter-Pixel Median-Cluster RGB Sampling + Exact WCAG Luminance
    function samplePerimeterBg(entry, box) {
      const { ctx, width: w, height: h } = entry;
      const x1 = Math.max(0, Math.min(w - 1, Math.round((box[1] / 1000) * w)));
      const y1 = Math.max(0, Math.min(h - 1, Math.round((box[0] / 1000) * h)));
      const x2 = Math.max(x1 + 1, Math.min(w - 1, Math.round((box[3] / 1000) * w)));
      const y2 = Math.max(y1 + 1, Math.min(h - 1, Math.round((box[2] / 1000) * h)));
      const samples = [];
      const bw = x2 - x1, bh = y2 - y1;
      const push = (px, py) => {
        const d = ctx.getImageData(Math.max(0, Math.min(w - 1, px)), Math.max(0, Math.min(h - 1, py)), 1, 1).data;
        const l = 0.2126 * d[0] + 0.7152 * d[1] + 0.0722 * d[2];
        samples.push({ r: d[0], g: d[1], b: d[2], l });
      };
      for (let i = 0; i < 8; i++) {
        const fx = x1 + Math.round((bw * (i + 0.5)) / 8);
        const fy = y1 + Math.round((bh * (i + 0.5)) / 8);
        push(fx, y1 + 1); push(fx, y2 - 1); push(x1 + 1, fy); push(x2 - 1, fy);
      }
      const lightSamples = samples.filter(s => s.l > 160);
      const pool = lightSamples.length >= 12 ? lightSamples : samples;
      const med = key => {
        const arr = pool.map(s => s[key]).sort((a, b) => a - b);
        return arr[Math.floor(arr.length / 2)] || 255;
      };
      let r = med('r'), g = med('g'), b = med('b');
      const relLum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      if (relLum > 0.55) {
        if (r > 225 && g > 225 && b > 225) { r = 255; g = 255; b = 255; }
        return { fill: `rgb(${r},${g},${b})`, contrast: '#111111', isLight: true };
      } else {
        if (r < 35 && g < 35 && b < 35) { r = 14; g = 14; b = 17; }
        return { fill: `rgb(${r},${g},${b})`, contrast: '#ffffff', isLight: false };
      }
    }

    function hexContrastRatio(hex1, hex2) {
      const parse = h => {
        const c = h.replace('#', '');
        const full = c.length === 3 ? c.split('').map(x => x + x).join('') : c;
        const n = parseInt(full, 16);
        const toLin = v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); };
        return 0.2126 * toLin((n >> 16) & 255) + 0.7152 * toLin((n >> 8) & 255) + 0.0722 * toLin(n & 255);
      };
      try {
        const l1 = parse(hex1), l2 = parse(hex2);
        return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
      } catch { return 1; }
    }

    // Border-Aware Clamping: stops whitening expansion 2px before thick black bubble outlines
    function clampToBubbleBorder(entry, cx, cy, halfW, halfH, padX, padY) {
      const { ctx, width: w, height: h } = entry;
      const scanDir = (dx, dy, baseDist, extraDist) => {
        for (let step = Math.round(baseDist); step <= Math.round(baseDist + extraDist); step += 2) {
          const px = Math.max(0, Math.min(w - 1, Math.round(cx + dx * step)));
          const py = Math.max(0, Math.min(h - 1, Math.round(cy + dy * step)));
          const d = ctx.getImageData(px, py, 1, 1).data;
          const lum = 0.2126 * d[0] + 0.7152 * d[1] + 0.0722 * d[2];
          if (lum < 55) return Math.max(baseDist, step - 2);
        }
        return baseDist + extraDist;
      };
      return {
        rx: Math.min(scanDir(1, 0, halfW, padX), scanDir(-1, 0, halfW, padX)),
        ry: Math.min(scanDir(0, 1, halfH, padY), scanDir(0, -1, halfH, padY))
      };
    }

    async function callGeminiTranslate(base64Jpeg) {
      const proxyUrl = sanitizeURL((state.geminiProxyUrl || 'https://sayro-translator.rhmdan927.workers.dev').trim());
      if (!proxyUrl) throw new Error('WORKER_ERR:Missing proxy URL');
      if (!fb.ready || !fb.user || fb.user.isAnonymous) {
        throw new Error('AUTH_REQUIRED');
      }
      let idToken = '';
      try {
        idToken = await fb.user.getIdToken();
      } catch {
        throw new Error('AUTH_REQUIRED');
      }
      const primaryModel = (state.geminiModel || 'gemini-2.5-flash-lite').trim();
      const modelsToTry = primaryModel === 'gemini-2.5-flash-lite'
        ? ['gemini-2.5-flash-lite']
        : [primaryModel, 'gemini-2.5-flash-lite'];
      try {
        let lastErr = '';
        for (let mi = 0; mi < modelsToTry.length; mi++) {
          const mName = modelsToTry[mi];
          const pRes = await fetch(proxyUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': 'Bearer ' + idToken
            },
            body: JSON.stringify({
              base64Jpeg,
              model: mName,
              translateSfx: state.translateSfx !== false
            })
          });
          if (pRes.ok) {
            const pj = await pRes.json();
            if (Array.isArray(pj)) return pj;
            if (pj && Array.isArray(pj.items)) return pj.items;
            throw new Error('WORKER_ERR:Unexpected response');
          }
          if (pRes.status === 401) throw new Error('AUTH_REQUIRED');
          if (pRes.status === 429) throw new Error('QUOTA_EXCEEDED');
          let detail = '';
          try {
            const ej = await pRes.json();
            detail = (ej && ej.error) ? String(ej.error) : '';
          } catch {}
          lastErr = detail || ('HTTP ' + pRes.status);
          if ((pRes.status === 404 || /not found|unsupported model/i.test(detail)) && mi < modelsToTry.length - 1) {
            continue;
          }
          throw new Error('WORKER_ERR:' + lastErr);
        }
        throw new Error('WORKER_ERR:' + (lastErr || 'Translation failed'));
      } catch (pErr) {
        if (pErr && (pErr.message === 'AUTH_REQUIRED' || pErr.message === 'QUOTA_EXCEEDED' || String(pErr.message).startsWith('WORKER_ERR:'))) throw pErr;
        throw new Error('WORKER_ERR:' + (pErr && pErr.message ? pErr.message : 'Network error'));
      }
    }

    function wrapArabicLines(ctx, text, maxWidth) {
      const words = String(text || '').split(/\s+/).filter(Boolean);
      if (!words.length) return [];
      const lines = [];
      let cur = words[0];
      for (let i = 1; i < words.length; i++) {
        const test = cur + ' ' + words[i];
        if (ctx.measureText(test).width <= maxWidth) cur = test;
        else { lines.push(cur); cur = words[i]; }
      }
      lines.push(cur);
      return lines;
    }

    function drawOverlayCanvas(pageNum) {
      const canvas = document.getElementById('overlay-canvas-' + pageNum);
      const key = getPageKey(pageNum);
      const entry = pageCanvasCache[key];
      const items = translationCache[key] || [];
      if (!canvas || !entry) return;

      canvas.width = entry.width;
      canvas.height = entry.height;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.classList.toggle('peeking', readerState.showOriginal);
      if (!items.length) return;

      const scaleFactor = (state.bubbleFontScale || 100) / 100;
      const uiFont = state.bubbleFontFamily || 'Tajawal';
      const padRatio = (state.bubbleWhiteningPad !== undefined ? state.bubbleWhiteningPad : 6) / 100;
      const { ctx: srcCtx, width: imgW, height: imgH } = entry;

      const sampleBubbleRing = (box) => {
        const x1 = Math.max(0, Math.min(imgW - 1, Math.round((box[1] / 1000) * imgW)));
        const y1 = Math.max(0, Math.min(imgH - 1, Math.round((box[0] / 1000) * imgH)));
        const x2 = Math.max(x1 + 1, Math.min(imgW - 1, Math.round((box[3] / 1000) * imgW)));
        const y2 = Math.max(y1 + 1, Math.min(imgH - 1, Math.round((box[2] / 1000) * imgH)));
        const pts = [];
        const addPt = (px, py) => {
          const cx = Math.max(0, Math.min(imgW - 1, Math.round(px)));
          const cy = Math.max(0, Math.min(imgH - 1, Math.round(py)));
          const d = srcCtx.getImageData(cx, cy, 1, 1).data;
          const lum = 0.2126 * d[0] + 0.7152 * d[1] + 0.0722 * d[2];
          pts.push({ r: d[0], g: d[1], b: d[2], lum });
        };
        const inset = 2;
        for (let i = 0; i < 10; i++) {
          const frac = (i + 0.5) / 10;
          const fx = x1 + (x2 - x1) * frac;
          const fy = y1 + (y2 - y1) * frac;
          addPt(fx, y1 - inset); addPt(fx, y2 + inset);
          addPt(x1 - inset, fy); addPt(x2 + inset, fy);
        }
        const light = pts.filter(p => p.lum > 155);
        const dark = pts.filter(p => p.lum < 90);
        const pool = light.length >= pts.length * 0.45 ? light : (dark.length >= pts.length * 0.45 ? dark : pts);
        const med = k => {
          const a = pool.map(p => p[k]).sort((u, v) => u - v);
          return a[Math.floor(a.length / 2)] ?? 255;
        };
        let r = med('r'), g = med('g'), b = med('b');
        const isLight = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 > 0.55;
        if (isLight && r > 228 && g > 228 && b > 228) { r = 255; g = 255; b = 255; }
        if (!isLight && r < 32 && g < 32 && b < 32) { r = 16; g = 16; b = 18; }
        return { r, g, b, fill: `rgb(${r},${g},${b})`, contrast: isLight ? '#111111' : '#ffffff', isLight };
      };

      const clampEdges = (cx, cy, halfW, halfH, padX, padY, bg) => {
        const scan = (dx, dy, base, extra) => {
          for (let s = Math.round(base); s <= Math.round(base + extra); s += 2) {
            const px = Math.max(0, Math.min(imgW - 1, Math.round(cx + dx * s)));
            const py = Math.max(0, Math.min(imgH - 1, Math.round(cy + dy * s)));
            const d = srcCtx.getImageData(px, py, 1, 1).data;
            const diff = Math.abs(d[0] - bg.r) + Math.abs(d[1] - bg.g) + Math.abs(d[2] - bg.b);
            if (diff > 95) return Math.max(base, s - 2);
          }
          return base + extra;
        };
        return {
          left: scan(-1, 0, halfW, padX),
          right: scan(1, 0, halfW, padX),
          top: scan(0, -1, halfH, padY),
          bottom: scan(0, 1, halfH, padY)
        };
      };

      items.forEach(item => {
        if ((item.kind === 'sfx' || item.kind === 'headline') && !state.translateSfx) return;
        const box = item.box_2d;
        if (!Array.isArray(box) || box.length !== 4) return;
        const [ymin, xmin, ymax, xmax] = box;
        const bw = Math.max(14, ((xmax - xmin) / 1000) * canvas.width);
        const bh = Math.max(14, ((ymax - ymin) / 1000) * canvas.height);
        const bx = (xmin / 1000) * canvas.width;
        const by = (ymin / 1000) * canvas.height;
        const cx = bx + bw / 2, cy = by + bh / 2;
        const kind = item.kind || 'bubble';
        const isVert = Boolean(item.vertical) || bh > bw * 2.2;
        const bg = sampleBubbleRing(box);
        const text = String(item.arabic || '').trim();
        if (!text) return;

        ctx.save();
        ctx.direction = 'rtl';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        ctx.shadowColor = 'transparent';

        if (kind === 'bubble' || kind === 'box' || kind === 'narration') {
          const e = clampEdges(cx, cy, bw / 2, bh / 2, bw * padRatio, bh * padRatio, bg);
          const xL = cx - e.left, xR = cx + e.right, yT = cy - e.top, yB = cy + e.bottom;
          const drawCx = (xL + xR) / 2, drawCy = (yT + yB) / 2;
          const rx = Math.max(8, (xR - xL) / 2), ry = Math.max(8, (yB - yT) / 2);

          ctx.fillStyle = bg.fill;
          ctx.beginPath();
          if (kind === 'bubble') {
            ctx.ellipse(drawCx, drawCy, rx, ry, 0, 0, Math.PI * 2);
          } else if (ctx.roundRect) {
            ctx.roundRect(xL, yT, xR - xL, yB - yT, 4);
          } else {
            ctx.rect(xL, yT, xR - xL, yB - yT);
          }
          ctx.fill();

          const maxW = bw * 0.94, maxH = bh * 0.92;
          let lo = 9, hi = Math.min(44, Math.max(12, Math.round(maxH * 0.48 * scaleFactor))), best = lo, bestLines = [text];
          while (lo <= hi) {
            const mid = Math.floor((lo + hi) / 2);
            ctx.font = `800 ${mid}px "${uiFont}", sans-serif`;
            const lines = wrapArabicLines(ctx, text, maxW);
            const widest = Math.max(...lines.map(l => ctx.measureText(l).width));
            if (lines.length * mid * 1.28 <= maxH && widest <= maxW * 1.04) {
              best = mid; bestLines = lines; lo = mid + 1;
            } else { hi = mid - 1; }
          }
          ctx.font = `800 ${best}px "${uiFont}", sans-serif`;
          ctx.fillStyle = bg.contrast;
          const lh = best * 1.28;
          const startY = drawCy - ((bestLines.length - 1) * lh) / 2;
          bestLines.forEach((ln, idx) => ctx.fillText(ln, drawCx, startY + idx * lh));
        } else if (kind === 'free') {
          const tColor = bg.contrast;
          const sColor = bg.isLight ? '#ffffff' : '#111111';
          let fSize = Math.min(36, Math.max(12, Math.round(bh * 0.42 * scaleFactor)));
          let lines = [text];
          while (fSize >= 10) {
            ctx.font = `800 ${fSize}px "${uiFont}", sans-serif`;
            lines = wrapArabicLines(ctx, text, bw * 0.98);
            if (lines.length * fSize * 1.24 <= bh) break;
            fSize--;
          }
          ctx.font = `800 ${fSize}px "${uiFont}", sans-serif`;
          ctx.lineJoin = 'round';
          ctx.miterLimit = 2;
          ctx.strokeStyle = sColor;
          ctx.lineWidth = Math.max(3, fSize * 0.22);
          ctx.fillStyle = tColor;
          const lh = fSize * 1.24;
          const startY = cy - ((lines.length - 1) * lh) / 2;
          lines.forEach((ln, idx) => { ctx.strokeText(ln, cx, startY + idx * lh); ctx.fillText(ln, cx, startY + idx * lh); });
        } else {
          let tColor = /^#[0-9a-f]{3,6}$/i.test(item.fg_hex || '') ? item.fg_hex : '#dc2626';
          let sColor = bg.isLight ? '#ffffff' : '#111111';
          if (hexContrastRatio(tColor, sColor) < 4.5) {
            sColor = hexContrastRatio(tColor, '#ffffff') >= 4.5 ? '#ffffff' : '#111111';
            if (hexContrastRatio(tColor, sColor) < 4.5) { tColor = bg.contrast; sColor = bg.isLight ? '#ffffff' : '#111111'; }
          }
          ctx.translate(cx, cy);
          if (isVert) ctx.rotate(-Math.PI / 2);
          else if (item.angle) ctx.rotate((item.angle * Math.PI) / 180);
          const availW = isVert ? bh * 0.96 : bw * 0.96;
          const availH = isVert ? bw * 0.92 : bh * 0.92;
          let fSize = Math.min(60, Math.max(14, Math.round(availH * 0.72 * scaleFactor)));
          ctx.font = `400 ${fSize}px "Lalezar", "${uiFont}", sans-serif`;
          while (fSize > 12 && ctx.measureText(text).width > availW) {
            fSize -= 2; ctx.font = `400 ${fSize}px "Lalezar", "${uiFont}", sans-serif`;
          }
          ctx.lineJoin = 'round';
          ctx.miterLimit = 2;
          ctx.strokeStyle = sColor;
          ctx.lineWidth = Math.max(3.5, fSize * 0.2);
          ctx.fillStyle = tColor;
          ctx.strokeText(text, 0, 0);
          ctx.fillText(text, 0, 0);
        }
        ctx.restore();
      });
    }

    async function translatePageByNumber(pageNum) {
      if (readerState.chapterLang !== 'en') return;
      const imgSrc = readerState.pages[pageNum - 1];
      if (!imgSrc) return;
      const key = getPageKey(pageNum);
      if (inFlightPages.has(key)) return;
      inFlightPages.add(key);

      const scanEl = document.getElementById('page-scan-' + pageNum);
      if (scanEl) scanEl.classList.remove('hidden');
      if (pageNum === readerState.page) document.getElementById('rdr-translate-lbl').textContent = t('translating');

      try {
        const entry = await preparePageCanvas(imgSrc, key);
        let base64 = entry.canvas.toDataURL('image/jpeg', 0.86).split(',')[1];
        if (base64.length > 3500000) base64 = entry.canvas.toDataURL('image/jpeg', 0.72).split(',')[1];
        const items = await callGeminiTranslate(base64);
        items.forEach(it => { if (Array.isArray(it.box_2d) && it.box_2d.length === 4) it.sampled = samplePerimeterBg(entry, it.box_2d); });
        translationCache[key] = items;
        drawOverlayCanvas(pageNum);
        const divBtn = document.getElementById('div-tr-btn-' + pageNum);
        if (divBtn) divBtn.textContent = t('retranslate');
        showToast(items.length ? t('translateSuccess') : t('translateNoBubbles'));
      } catch (err) {
        const code = err && err.message ? err.message : '';
        if (code === 'AUTH_REQUIRED') { showToast(state.lang === 'ar' ? 'سجّل دخولك في سايرو أولاً لاستخدام الترجمة الذكية' : 'Please sign in to SAYRØ to use AI Translation', 'danger'); }
        else if (code === 'INVALID_API_KEY') showToast(t('invalidApiKey'), 'danger');
        else if (code === 'QUOTA_EXCEEDED') { startAiCooldown(60); showToast(t('quotaApiKey'), 'danger'); }
        else if (code === 'CORS_BLOCKED') showToast(t('corsError'), 'danger');
        else if (code.startsWith('WORKER_ERR:')) showToast((state.lang === 'ar' ? 'خطأ الوسيط: ' : 'Worker error: ') + code.slice(11), 'danger');
        else showToast(t('translateFail'), 'danger');
      } finally {
        inFlightPages.delete(key);
        if (scanEl) scanEl.classList.add('hidden');
        if (pageNum === readerState.page) document.getElementById('rdr-translate-lbl').textContent = t('translatePage');
      }
    }

    function translateActivePage() { translatePageByNumber(readerState.page); }
    function redrawAllTranslatedCanvases() {
      for (let p = 1; p <= readerState.totalPages; p++) { if (translationCache[getPageKey(p)]) drawOverlayCanvas(p); }
    }

    // -----------------------------------------------------------------------
    // 16. DISTRACTION-FREE READER + SEPARATE CHAPTER COMMENTS
    // -----------------------------------------------------------------------
    async function openRealChapter(mangaId, chapterId) {
      let chapters = await idbGetChaptersByManga(mangaId);
      if (!chapters.length || (chapterId && !chapters.some(c => c.id === chapterId))) {
        await loadMangaChaptersFromCloud(mangaId, true);
        chapters = await idbGetChaptersByManga(mangaId);
      }
      let ch = chapters.find(c => c.id === chapterId) || chapters[0];
      if (!ch) { showToast(t('noArChapters'), 'danger'); return; }
      if (ch.chunked && (!ch.pages || !ch.pages.length)) {
        showToast(state.lang === 'ar' ? 'جاري تحميل صفحات الفصل من السحابة...' : 'Loading chapter pages from cloud...');
        const loadedPages = await fetchCloudChapterPages(ch.id);
        if (loadedPages.length) {
          ch = Object.assign({}, ch, { pages: loadedPages });
          await idbPut('chapters', ch);
        }
      }
      if (!ch.pages || !ch.pages.length) { showToast(t('noArChapters'), 'danger'); return; }
      const m = getAllManga().find(x => x.id === mangaId);
      const wasReaderClosed = document.getElementById('reader-overlay')?.classList.contains('hidden');
      if (wasReaderClosed || !readerState.returnToDetailId) {
        readerState.returnToDetailId = mangaId;
      }
      detailReturnToChat = null;
      document.getElementById('detail-modal')?.classList.add('hidden');

      state.history = [{ mangaId, chapterId: ch.id, chapterNumber: ch.number, chapterLang: ch.lang || 'ar', page: 1, totalPages: ch.pages.length, ts: Date.now() }]
        .concat((state.history || []).filter(h => h.mangaId !== mangaId)).slice(0, 25);
      dirtyMainViewRefresh = true;
      saveState();

      checkAndAwardNightOwl();
      watchScopedCommentsCloud('chapter', ch.id);
      launchReader(mangaId, ch.id, ch.number, ch.lang || 'ar', m ? loc(m.title) : '', ch.pages, chapters, ch.title || '');
    }

    let readerAutoScrollRaf = null;
    let readerAutoScrollActive = false;
    let readerAutoScrollLastTs = 0;
    let readerChaptersSortDesc = false;

    function stopReaderAutoScroll() {
      readerAutoScrollActive = false;
      if (readerAutoScrollRaf) { cancelAnimationFrame(readerAutoScrollRaf); readerAutoScrollRaf = null; }
      const btn = document.getElementById('rdr-autoscroll-btn');
      if (btn) btn.classList.remove('is-active');
      const lbl = document.getElementById('rdr-autoscroll-lbl');
      if (lbl) lbl.textContent = state.lang === 'ar' ? 'تلقائي' : 'Auto';
    }

    function toggleReaderAutoScroll() {
      const isAr = state.lang === 'ar';
      if (readerState.mode !== 'vertical') {
        showToast(isAr ? 'التمرير التلقائي يعمل في الوضع العمودي فقط' : 'Auto-Scroll works in Vertical mode');
        return;
      }
      if (readerAutoScrollActive) {
        stopReaderAutoScroll();
        return;
      }
      readerAutoScrollActive = true;
      readerAutoScrollLastTs = performance.now();
      setReaderHudVisible(false);
      const btn = document.getElementById('rdr-autoscroll-btn');
      if (btn) btn.classList.add('is-active');
      const lbl = document.getElementById('rdr-autoscroll-lbl');
      if (lbl) lbl.textContent = isAr ? 'إيقاف ⏸' : 'Pause ⏸';
      const speeds = [0, 38, 72, 120];
      const step = (now) => {
        if (!readerAutoScrollActive) return;
        const dt = Math.min(0.08, Math.max(0.004, (now - readerAutoScrollLastTs) / 1000));
        readerAutoScrollLastTs = now;
        const scroller = document.getElementById('reader-scroll-area');
        if (!scroller) { stopReaderAutoScroll(); return; }
        const spdIdx = Number(state.readerAutoScrollSpeed) || 2;
        const pxPerSec = speeds[spdIdx] || 72;
        scroller.scrollTop += pxPerSec * dt;
        if (scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4) {
          stopReaderAutoScroll();
          setReaderHudVisible(true);
          return;
        }
        readerAutoScrollRaf = requestAnimationFrame(step);
      };
      readerAutoScrollRaf = requestAnimationFrame(step);
    }

    function setReaderAutoScrollSpeed(spd) {
      state.readerAutoScrollSpeed = Math.max(1, Math.min(3, Number(spd) || 2));
      saveState();
      renderReaderStudioSettingsUI();
    }

    function toggleReaderPageGap() {
      state.readerPageGap = !state.readerPageGap;
      saveState();
      const box = document.getElementById('reader-pages-container');
      if (box) box.classList.toggle('rdr-page-gap-on', Boolean(state.readerPageGap));
      renderReaderStudioSettingsUI();
    }

    function setReaderModeExplicit(mode) {
      if (mode !== 'vertical' && mode !== 'page') return;
      if (readerState.mode === mode) return;
      stopReaderAutoScroll();
      readerState.mode = mode;
      if (state.userProfile) state.userProfile.defaultReaderMode = mode;
      saveState();
      updateReaderLabels();
      renderReaderPages();
      renderReaderStudioSettingsUI();
      if (mode === 'page') showToast(t('pageModeHint'));
    }

    function updateReaderPageTrackUI(pageNum) {
      const tot = Math.max(1, Number(readerState.totalPages) || 1);
      const p = Math.max(1, Math.min(tot, Number(pageNum) || 1));
      const pct = Math.round((p / tot) * 100);
      const ind = document.getElementById('reader-page-indicator');
      if (ind) ind.textContent = `${p} / ${tot}`;
      const wh = document.getElementById('reader-whisper-pill');
      if (wh) wh.textContent = `${p} / ${tot}`;
      const pctEl = document.getElementById('reader-pct-indicator');
      if (pctEl) pctEl.textContent = `${pct}%`;
      const scr = document.getElementById('reader-page-scrubber');
      if (scr) {
        scr.max = String(tot);
        scr.value = String(p);
        const fillPct = tot > 1 ? ((p - 1) / (tot - 1)) * 100 : 100;
        scr.style.background = `linear-gradient(to right, var(--accent-hover) ${fillPct}%, rgba(255,255,255,0.14) ${fillPct}%)`;
      }
    }

    function onReaderScrubInput(val) {
      stopReaderAutoScroll();
      const tot = Math.max(1, Number(readerState.totalPages) || 1);
      const p = Math.max(1, Math.min(tot, Number(val) || 1));
      const pct = Math.round((p / tot) * 100);
      updateReaderPageTrackUI(p);
      const bub = document.getElementById('reader-scrub-bubble');
      if (bub) {
        bub.textContent = state.lang === 'ar' ? `صفحة ${p} من ${tot} • ${pct}%` : `Page ${p} of ${tot} • ${pct}%`;
        bub.classList.add('is-visible');
      }
      if (readerState.mode === 'page') {
        readerState.page = p;
        renderReaderPages();
      } else {
        const target = document.querySelector(`#reader-pages-container .manga-page-stage[data-page-num="${p}"]`);
        const scroller = document.getElementById('reader-scroll-area');
        if (target && scroller) {
          _suppressReaderScrollHud = true;
          scroller.scrollTop = Math.max(0, target.offsetTop - 72);
          lastReaderScrollTop = scroller.scrollTop;
          requestAnimationFrame(() => { _suppressReaderScrollHud = false; });
        }
      }
    }

    function onReaderScrubCommit(val) {
      onReaderScrubInput(val);
      hideReaderScrubBubble();
    }

    function hideReaderScrubBubble() {
      setTimeout(() => {
        document.getElementById('reader-scrub-bubble')?.classList.remove('is-visible');
      }, 220);
    }

    function toggleReaderChaptersSheet() {
      const sheet = document.getElementById('reader-chapters-sheet');
      if (!sheet) return;
      const willOpen = sheet.classList.contains('hidden');
      if (willOpen) {
        stopReaderAutoScroll();
        document.getElementById('reader-settings-panel')?.classList.add('hidden');
        const inp = document.getElementById('rdr-chs-search');
        if (inp) inp.value = '';
        sheet.classList.remove('hidden');
        renderReaderChaptersSheetList(true);
      } else {
        sheet.classList.add('hidden');
      }
    }

    function closeReaderChaptersSheet() {
      document.getElementById('reader-chapters-sheet')?.classList.add('hidden');
    }

    function toggleReaderChaptersSort() {
      readerChaptersSortDesc = !readerChaptersSortDesc;
      renderReaderChaptersSheetList(false);
    }

    function renderReaderChaptersSheetList(scrollToActive = false) {
      const isAr = state.lang === 'ar';
      const listEl = document.getElementById('rdr-chs-list');
      if (!listEl) return;
      const titleEl = document.getElementById('rdr-chs-sheet-title');
      if (titleEl) titleEl.textContent = isAr ? 'قائمة الفصول' : 'Chapters';
      const subEl = document.getElementById('rdr-chs-sheet-sub');
      const allChs = (readerState.chaptersList || []).filter(c => (c.lang || 'ar') === readerState.chapterLang);
      const listSrc = allChs.length ? allChs : (readerState.chaptersList || []);
      if (subEl) subEl.textContent = isAr ? `${listSrc.length} فصل متاح` : `${listSrc.length} chapters available`;
      const sortBtn = document.getElementById('rdr-chs-sort-btn');
      if (sortBtn) sortBtn.textContent = readerChaptersSortDesc ? (isAr ? '↓ الأحدث أولاً' : '↓ Newest') : (isAr ? '↑ من البداية' : '↑ Oldest');
      const q = normalizeArabic((document.getElementById('rdr-chs-search')?.value || '').trim());
      let items = listSrc.slice();
      if (readerChaptersSortDesc) items.reverse();
      if (q) {
        items = items.filter(c => {
          const hay = normalizeArabic(`${c.number} ${c.title || ''}`);
          return hay.includes(q);
        });
      }
      if (!items.length) {
        listEl.innerHTML = `<p class="py-10 text-center text-xs text-zinc-500">${isAr ? 'لا توجد فصول مطابقة' : 'No matching chapters'}</p>`;
        return;
      }
      listEl.innerHTML = items.map(c => {
        const isCur = c.id === readerState.chapterId;
        const pCnt = c.pageCount || (Array.isArray(c.pages) ? c.pages.length : 0);
        return `
          <button type="button" data-ch-id="${escapeHTML(c.id)}" onclick="closeReaderChaptersSheet();jumpToChapterById(this.dataset.chId)" class="w-full p-2.5 rounded-2xl border text-start flex items-center gap-3 transition active:scale-[0.985] ${isCur ? 'bg-white/[0.08] accent-border' : 'bg-[#0c0e15] hover:bg-white/[0.05] border-white/[0.06]'}">
            <span class="min-w-[44px] h-10 px-2 rounded-xl flex items-center justify-center text-xs font-black font-latin shrink-0 ${isCur ? 'accent-bg text-white shadow' : 'bg-white/[0.06] text-zinc-200'}">${escapeHTML(c.number)}</span>
            <div class="min-w-0 flex-1">
              <div class="flex items-center gap-1.5">
                <span class="text-xs font-extrabold ${isCur ? 'text-white' : 'text-zinc-100'} truncate">${c.title ? escapeHTML(c.title) : `${t('chapter')} ${escapeHTML(c.number)}`}</span>
                ${isCur ? `<span class="px-1.5 py-0.5 rounded-full accent-soft-bg accent-text text-[9px] font-extrabold shrink-0">${isAr ? 'الآن' : 'Now'}</span>` : ''}
              </div>
              <p class="text-[10.5px] text-zinc-400 mt-0.5 font-latin">${c.title ? `${t('chapter')} ${escapeHTML(c.number)} • ` : ''}${pCnt ? `${pCnt} ${t('page')}` : ''}</p>
            </div>
            <svg class="w-4 h-4 text-zinc-500 shrink-0" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${document.documentElement.dir === 'rtl' ? 'M15 19l-7-7 7-7' : 'M9 5l7 7-7 7'}"/></svg>
          </button>`;
      }).join('');
      if (scrollToActive) {
        setTimeout(() => {
          const activeEl = listEl.querySelector(`[data-ch-id="${CSS.escape(String(readerState.chapterId || ''))}"]`);
          if (activeEl) {
            const topPos = Math.max(0, activeEl.offsetTop - listEl.offsetTop - Math.floor(listEl.clientHeight / 2) + Math.floor(activeEl.offsetHeight / 2));
            listEl.scrollTop = topPos;
          }
        }, 30);
      }
    }

    function renderReaderStudioSettingsUI() {
      const isAr = state.lang === 'ar';
      const titleEl = document.getElementById('rdr-settings-sheet-title');
      if (titleEl) titleEl.textContent = isAr ? 'إعدادات استوديو القراءة' : 'Reading Studio Settings';
      const isVert = readerState.mode === 'vertical';
      const vCard = document.getElementById('rdr-card-mode-vert');
      const pCard = document.getElementById('rdr-card-mode-page');
      if (vCard) vCard.className = `p-3 rounded-2xl border text-start transition active:scale-[0.98] ${isVert ? 'accent-soft-bg accent-border shadow-lg' : 'bg-[#0a0b0f]/80 border-white/[0.08] hover:border-white/20'}`;
      if (pCard) pCard.className = `p-3 rounded-2xl border text-start transition active:scale-[0.98] ${!isVert ? 'accent-soft-bg accent-border shadow-lg' : 'bg-[#0a0b0f]/80 border-white/[0.08] hover:border-white/20'}`;
      const gapBtn = document.getElementById('rdr-gap-toggle');
      if (gapBtn) {
        const on = Boolean(state.readerPageGap);
        gapBtn.textContent = on ? (isAr ? 'بفواصل' : 'Spaced') : (isAr ? 'متصل' : 'Seamless');
        gapBtn.className = `px-3 py-1.5 rounded-xl text-[11px] font-extrabold border transition active:scale-95 ${on ? 'accent-bg border-transparent text-white' : 'bg-[#181b25] border-white/10 text-zinc-300'}`;
      }
      const spdWrap = document.getElementById('rdr-autoscroll-spd-pills');
      if (spdWrap) {
        const curSpd = Number(state.readerAutoScrollSpeed) || 2;
        spdWrap.innerHTML = [1, 2, 3].map(n => `
          <button type="button" onclick="setReaderAutoScrollSpeed(${n})" class="px-2.5 py-1 rounded-lg text-[11px] font-extrabold font-latin transition active:scale-95 ${curSpd === n ? 'accent-bg text-white' : 'bg-[#181b25] text-zinc-400 hover:text-white'}">${n}x</button>`).join('');
      }
      renderReaderAmbientUI();
    }

    function renderReaderEndCardHTML() {
      const isAr = state.lang === 'ar';
      const list = readerState.chaptersList || [];
      const curIdx = list.findIndex(c => c.id === readerState.chapterId);
      const nextCh = (curIdx >= 0 && curIdx < list.length - 1) ? list[curIdx + 1] : null;
      const prevCh = (curIdx > 0) ? list[curIdx - 1] : null;
      const arrowNext = document.documentElement.dir === 'rtl' ? 'M15 19l-7-7 7-7' : 'M9 5l7 7-7 7';
      const showEnPeekTip = readerState.chapterLang === 'en' && readerState.translatorActive;

      return `
        <div class="rdr-end-card rounded-3xl p-5 sm:p-6 space-y-4 text-center">
          ${showEnPeekTip ? `<p class="text-[11px] text-amber-200/80 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">${t('holdToPeek')}</p>` : ''}
          <div class="space-y-1">
            <span class="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[10px] font-extrabold text-zinc-400 tracking-wider uppercase">${isAr ? 'نهاية الفصل' : 'End of Chapter'}</span>
            <h4 class="text-base sm:text-lg font-extrabold text-white">${t('chapter')} ${escapeHTML(readerState.chapterNumber)}${readerState.chapterTitle ? ` — ${escapeHTML(readerState.chapterTitle)}` : ''}</h4>
          </div>
          ${nextCh ? `
            <button type="button" onclick="nextChapter()" class="w-full p-4 rounded-2xl accent-bg text-white flex items-center justify-between gap-3 shadow-xl active:scale-[0.98] transition group text-start">
              <div class="min-w-0">
                <span class="text-[10.5px] font-bold text-white/80 block">${isAr ? 'الانتقال إلى الفصل التالي' : 'Continue to Next Chapter'}</span>
                <span class="text-sm sm:text-base font-black block truncate mt-0.5">${t('chapter')} ${escapeHTML(nextCh.number)}${nextCh.title ? ` — ${escapeHTML(nextCh.title)}` : ''}</span>
              </div>
              <span class="w-10 h-10 rounded-full bg-black/20 flex items-center justify-center shrink-0 transition-transform group-hover:scale-105">
                <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.6" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${arrowNext}"/></svg>
              </span>
            </button>
          ` : `
            <div class="py-3 px-4 rounded-2xl bg-white/[0.04] border border-white/[0.07] text-xs font-bold text-zinc-400">
              ${isAr ? '✨ وصلت إلى أحدث فصل متاح حالياً في سايرو' : '✨ You have reached the latest available chapter'}
            </div>`}
          <div class="flex items-center justify-center gap-2 pt-1">
            ${prevCh ? `<button type="button" onclick="prevChapter()" class="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-bold text-zinc-200 active:scale-95">${isAr ? `الفصل السابق (${prevCh.number})` : `Prev (Ch. ${prevCh.number})`}</button>` : ''}
            <button type="button" onclick="closeReader()" class="px-4 py-2 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-bold text-zinc-200 active:scale-95">${isAr ? 'العودة لصفحة العمل' : 'Back to Work'}</button>
          </div>
        </div>`;
    }

    function launchReader(mangaId, chapterId, chapterNumber, chapterLang, titleText, pages, chaptersList, chapterTitle = '') {
      stopReaderAutoScroll();
      const prefMode = (state.userProfile && state.userProfile.defaultReaderMode) || 'vertical';
      Object.assign(readerState, {
        mangaId, chapterId, chapterNumber, chapterTitle: String(chapterTitle || '').trim(),
        chapterLang: chapterLang || 'ar',
        chaptersList: chaptersList || [], pages: pages || [], page: 1, totalPages: (pages || []).length,
        mode: prefMode, hudVisible: true, zoom: 1,
        translatorActive: false, autoTranslate: false, showOriginal: false, commentsDrawerOpen: false
      });
      document.getElementById('ios-floating-dock')?.classList.add('dock-hidden');
      setReaderHudVisible(true);

      document.getElementById('reader-manga-title').textContent = titleText;
      const chLbl = readerState.chapterTitle
        ? `${t('chapter')} ${chapterNumber} — ${readerState.chapterTitle}`
        : `${t('chapter')} ${chapterNumber} • ${readerState.totalPages} ${t('page')}`;
      document.getElementById('reader-chapter-label').textContent = chLbl;

      // STRICT LANGUAGE SEPARATION: Hide Translator button completely on Arabic chapters
      const trToggleBtn = document.getElementById('rdr-translator-toggle-btn');
      const trBar = document.getElementById('reader-translator-bar');
      if (readerState.chapterLang === 'en') {
        trToggleBtn.classList.remove('hidden'); trToggleBtn.classList.add('inline-flex');
      } else {
        trToggleBtn.classList.add('hidden'); trToggleBtn.classList.remove('inline-flex');
      }
      trToggleBtn.classList.remove('is-active');
      trBar.classList.add('hidden');
      document.getElementById('reader-chapters-sheet')?.classList.add('hidden');
      document.getElementById('reader-settings-panel')?.classList.add('hidden');

      updateReaderLabels();
      document.getElementById('reader-overlay').classList.remove('hidden');
      const scroller = document.getElementById('reader-scroll-area');
      if (scroller) scroller.scrollTop = 0;
      lockBodyScroll();
      renderReaderPages();
      renderChapterComments();
    }

    function toggleTranslatorMode() {
      if (readerState.chapterLang !== 'en') return;
      if (!state.mangaTranslatorEnabled && !isCloudOwner()) {
        showToast(state.lang === 'ar'
          ? '✨ قريباً — أداة الترجمة الذكية لمانجا الإنجليزية قيد التطوير بنموذج احترافي فائق الدقة!'
          : '✨ Coming Soon — Pro AI Manga Translator is launching soon!', undefined, 5000);
        return;
      }
      readerState.translatorActive = !readerState.translatorActive;
      document.getElementById('reader-translator-bar').classList.toggle('hidden', !readerState.translatorActive);
      document.getElementById('rdr-translator-toggle-lbl').textContent = readerState.translatorActive ? t('hideTranslator') : t('translatorTools');
      document.getElementById('rdr-translator-toggle-btn').classList.toggle('is-active', readerState.translatorActive);
      renderReaderPages();
    }

    function updateReaderLabels() {
      const isAr = state.lang === 'ar';
      const isRtlDir = document.documentElement.dir === 'rtl';
      const backArrowPath = isRtlDir ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7';
      const prevChArrow = isRtlDir ? 'M9 5l7 7-7 7' : 'M15 19l-7-7 7-7';
      const nextChArrow = isRtlDir ? 'M15 19l-7-7 7-7' : 'M9 5l7 7-7 7';
      const backBtn = document.getElementById('reader-back-btn');
      if (backBtn) {
        backBtn.innerHTML = `<svg class="w-4 h-4 shrink-0" fill="none" stroke="currentColor" stroke-width="2.5" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${backArrowPath}"/></svg>`;
      }
      const floatIcon = document.getElementById('reader-floating-back-icon');
      if (floatIcon) floatIcon.innerHTML = `<path stroke-linecap="round" stroke-linejoin="round" d="${backArrowPath}"/>`;
      const edgeLbl = document.getElementById('reader-edge-exit-lbl');
      if (edgeLbl) edgeLbl.textContent = t('exitChapter');

      const modeBtn = document.getElementById('reader-mode-btn');
      if (modeBtn) {
        const isVert = readerState.mode === 'vertical';
        modeBtn.innerHTML = isVert
          ? `<svg class="w-[17px] h-[17px]" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7l4-4 4 4m0 10l-4 4-4-4M12 3v18"/></svg><span>${t('vertical')}</span>`
          : `<svg class="w-[17px] h-[17px]" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253"/></svg><span>${t('singlePage')}</span>`;
      }

      const list = readerState.chaptersList || [];
      const curIdx = list.findIndex(c => c.id === readerState.chapterId);
      const hasPrev = curIdx > 0;
      const hasNext = curIdx >= 0 && curIdx < list.length - 1;
      const prevBtn = document.getElementById('rdr-prev-ch');
      if (prevBtn) {
        prevBtn.disabled = !hasPrev;
        prevBtn.innerHTML = `<svg class="w-[17px] h-[17px]" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${prevChArrow}"/></svg><span>${t('prevCh')}</span>`;
      }
      const nextBtn = document.getElementById('rdr-next-ch');
      if (nextBtn) {
        nextBtn.disabled = !hasNext;
        nextBtn.innerHTML = `<svg class="w-[17px] h-[17px]" fill="none" stroke="currentColor" stroke-width="2.4" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="${nextChArrow}"/></svg><span>${t('nextCh')}</span>`;
      }
      const chsLbl = document.getElementById('rdr-chapters-btn-lbl');
      if (chsLbl) chsLbl.textContent = isAr ? 'الفصول' : 'Chapters';
      const asLbl = document.getElementById('rdr-autoscroll-lbl');
      if (asLbl) asLbl.textContent = readerAutoScrollActive ? (isAr ? 'إيقاف ⏸' : 'Pause ⏸') : (isAr ? 'تلقائي' : 'Auto');

      document.getElementById('rdr-translator-toggle-lbl').textContent = readerState.translatorActive ? t('hideTranslator') : t('translatorTools');
      document.getElementById('rdr-translate-lbl').textContent = t('translatePage');
      document.getElementById('rdr-auto-lbl').textContent = t('autoTranslate');
      document.getElementById('rdr-orig-lbl').textContent = readerState.showOriginal ? t('showOriginal') : t('showTranslated');
      document.getElementById('rdr-orig-btn')?.classList.toggle('is-on', readerState.showOriginal);
      document.getElementById('rdr-zoom-lbl').textContent = t('zoom');
      document.getElementById('rdr-bright-lbl').textContent = t('brightness');
      renderReaderTintPills();
      renderReaderStudioSettingsUI();
      document.getElementById('rdr-sfx-checkbox').checked = state.translateSfx !== false;
      document.getElementById('reader-fontscale-val').textContent = (state.bubbleFontScale || 100) + '%';
      document.getElementById('reader-fontfamily-select').value = state.bubbleFontFamily || 'Tajawal';
      const padVal = state.bubbleWhiteningPad !== undefined ? state.bubbleWhiteningPad : 6;
      const padSlider = document.getElementById('reader-pad-slider');
      if (padSlider) padSlider.value = padVal;
      const padLbl = document.getElementById('rdr-pad-lbl');
      if (padLbl) padLbl.textContent = t('whiteningPad');
      const padValEl = document.getElementById('reader-pad-val');
      if (padValEl) padValEl.textContent = padVal + '%';
      const chCount = (state.chapterComments[readerState.chapterId] || []).length;
      const cBadge = document.getElementById('rdr-comments-lbl');
      if (cBadge) {
        cBadge.textContent = chCount > 99 ? '99+' : String(chCount);
        cBadge.classList.toggle('hidden', chCount === 0);
      }
      const aiNoticeTxt = document.getElementById('rdr-ai-notice-text');
      if (aiNoticeTxt) aiNoticeTxt.textContent = t('aiTranslatorNotice');
      const aiNoticeBox = document.getElementById('rdr-ai-notice');
      if (aiNoticeBox) aiNoticeBox.classList.toggle('hidden', Boolean(state.aiNoticeDismissed) && Date.now() >= aiCooldownUntil);
      const styleLbl = document.getElementById('rdr-style-lbl');
      if (styleLbl) styleLbl.textContent = isAr ? 'الخط والتنسيق' : 'Style';
      const fontTitle = document.getElementById('rdr-font-title-lbl');
      if (fontTitle) fontTitle.textContent = isAr ? 'نوع وحجم الخط' : 'Font & Size';
      document.getElementById('rdr-auto-btn')?.classList.toggle('is-on', Boolean(readerState.autoTranslate));
      document.getElementById('rdr-orig-btn')?.classList.toggle('is-on', Boolean(readerState.showOriginal));
      updateReaderPageTrackUI(readerState.page);
    }

    function setReaderHudVisible(vis) {
      readerState.hudVisible = vis;
      document.getElementById('reader-top-hud').classList.toggle('hud-hidden', !vis);
      document.getElementById('reader-bottom-hud').classList.toggle('hud-hidden', !vis);
      document.getElementById('reader-floating-back')?.classList.toggle('hud-is-open', vis);
      document.getElementById('reader-whisper-pill')?.classList.toggle('is-shown', !vis);
      if (!vis) {
        document.getElementById('reader-translator-bar').classList.add('hidden');
      } else if (readerState.translatorActive && readerState.chapterLang === 'en') {
        document.getElementById('reader-translator-bar').classList.remove('hidden');
      }
    }

    let lastTouchEventTs = 0;
    let _readerSwipeStartY = null;
    let _readerPinching = false;
    let _readerPinchStartDist = 0;
    let _readerPinchStartZoom = 1;
    let _readerLastTapTs = 0;
    let _readerLastTapX = 0;
    let _readerLastTapY = 0;
    let _readerSingleTapTimer = null;

    function isInteractiveReaderTarget(target) {
      return Boolean(target && target.closest('button, input, select, textarea, a, .page-divider-strip, #reader-end-comments'));
    }

    function onPagePointerDown(p, e) {
      if (isInteractiveReaderTarget(e && e.target)) return;
      if (readerAutoScrollActive) stopReaderAutoScroll();
      const isTouch = e && e.type && e.type.startsWith('touch');
      if (isTouch && e.touches && e.touches.length >= 2) {
        clearTimeout(peekTimer);
        clearTimeout(_readerSingleTapTimer);
        _readerPinching = true;
        return;
      }
      if (!isTouch && Date.now() - lastTouchEventTs < 500) return;
      if (isTouch) lastTouchEventTs = Date.now();

      isPeeking = false;
      clearTimeout(peekTimer);
      const pt = isTouch ? e.touches[0] : e;
      pageSwipeStartX = pt ? pt.clientX : null;
      _readerSwipeStartY = pt ? pt.clientY : null;

      if (readerState.chapterLang === 'en' && readerState.translatorActive) {
        peekTimer = setTimeout(() => {
          if (_readerPinching) return;
          isPeeking = true;
          const c = document.getElementById('overlay-canvas-' + p);
          if (c && !readerState.showOriginal) c.classList.add('peeking');
        }, 320);
      }
    }

    function onPagePointerUp(p, e) {
      if (isInteractiveReaderTarget(e && e.target)) return;
      const isTouch = e && e.type && e.type.startsWith('touch');
      if (_readerPinching) {
        if (!isTouch || !e.touches || e.touches.length === 0) {
          setTimeout(() => { _readerPinching = false; }, 140);
        }
        clearTimeout(peekTimer);
        pageSwipeStartX = null;
        _readerSwipeStartY = null;
        return;
      }
      if (!isTouch && Date.now() - lastTouchEventTs < 500) return;
      if (isTouch) lastTouchEventTs = Date.now();

      clearTimeout(peekTimer);
      if (isPeeking) {
        const c = document.getElementById('overlay-canvas-' + p);
        if (c && !readerState.showOriginal) c.classList.remove('peeking');
        isPeeking = false;
        pageSwipeStartX = null;
        _readerSwipeStartY = null;
        return;
      }

      const pt = isTouch ? e.changedTouches[0] : e;
      const dx = (pt && pageSwipeStartX !== null) ? (pt.clientX - pageSwipeStartX) : 0;
      const dy = (pt && _readerSwipeStartY !== null) ? (pt.clientY - _readerSwipeStartY) : 0;
      const moved = Math.abs(dx) > 12 || Math.abs(dy) > 12;

      // Double-tap anywhere on a manga page toggles 2.1x Zoom <-> 1.0x Normal!
      if (!moved && pt) {
        const now = Date.now();
        if (now - _readerLastTapTs < 300 && Math.hypot(pt.clientX - _readerLastTapX, pt.clientY - _readerLastTapY) < 42) {
          clearTimeout(_readerSingleTapTimer);
          _readerLastTapTs = 0;
          pageSwipeStartX = null;
          _readerSwipeStartY = null;
          const targetZ = (readerState.zoom || 1) > 1.15 ? 1 : 2.15;
          animateReaderZoomTo(targetZ, pt.clientX, pt.clientY);
          return;
        }
        _readerLastTapTs = now;
        _readerLastTapX = pt.clientX;
        _readerLastTapY = pt.clientY;
      }

      if (readerState.mode === 'page' && (readerState.zoom || 1) <= 1.05 && pt) {
        const isRtl = document.documentElement.dir === 'rtl';
        if (pageSwipeStartX !== null && Math.abs(dx) > 40 && Math.abs(dy) < 90) {
          pageSwipeStartX = null;
          _readerSwipeStartY = null;
          if (dx > 0) isRtl ? nextPage() : prevPage();
          else isRtl ? prevPage() : nextPage();
          return;
        }
        if (!moved) {
          const rx = pt.clientX / Math.max(1, window.innerWidth);
          if (rx <= 0.28 || rx >= 0.72) {
            pageSwipeStartX = null;
            _readerSwipeStartY = null;
            clearTimeout(_readerSingleTapTimer);
            _readerSingleTapTimer = setTimeout(() => {
              if (rx <= 0.28) isRtl ? nextPage() : prevPage();
              else isRtl ? prevPage() : nextPage();
            }, 220);
            return;
          }
        }
      }
      pageSwipeStartX = null;
      _readerSwipeStartY = null;
      if (!moved) {
        clearTimeout(_readerSingleTapTimer);
        _readerSingleTapTimer = setTimeout(() => {
          setReaderHudVisible(!readerState.hudVisible);
        }, 230);
      }
    }

    function onPagePointerCancel(p) {
      clearTimeout(peekTimer);
      const c = document.getElementById('overlay-canvas-' + p);
      if (c && !readerState.showOriginal) c.classList.remove('peeking');
      isPeeking = false;
      pageSwipeStartX = null;
      _readerSwipeStartY = null;
    }

    let edgeExitSide = null;
    let edgeExitStartX = 0;
    let edgeExitStartY = 0;
    let edgeExitTriggered = false;

    function resetEdgeExitPill() {
      const pill = document.getElementById('reader-edge-exit-pill');
      if (pill) {
        pill.style.opacity = '0';
        pill.style.transform = 'translateY(-50%) scale(0.85)';
        pill.classList.remove('ready');
      }
      edgeExitSide = null;
      edgeExitTriggered = false;
    }

    (() => {
      const overlay = document.getElementById('reader-overlay');
      const area = document.getElementById('reader-scroll-area');
      if (!area || area.dataset.edgeBound) return;
      area.dataset.edgeBound = '1';

      if (overlay) {
        overlay.addEventListener('touchstart', (e) => {
          if ((e.touches && e.touches.length >= 2) || (readerState.zoom || 1) > 1.05) {
            edgeExitSide = null;
            return;
          }
          const tPt = e.touches && e.touches[0];
          if (!tPt) return;
          const vw = window.innerWidth || 375;
          if (tPt.clientX <= 28) {
            edgeExitSide = 'left'; edgeExitStartX = tPt.clientX; edgeExitStartY = tPt.clientY; edgeExitTriggered = false;
          } else if (tPt.clientX >= vw - 28) {
            edgeExitSide = 'right'; edgeExitStartX = tPt.clientX; edgeExitStartY = tPt.clientY; edgeExitTriggered = false;
          } else {
            edgeExitSide = null;
          }
        }, { passive: true });

        overlay.addEventListener('touchmove', (e) => {
          if (!edgeExitSide) return;
          const tPt = e.touches && e.touches[0];
          if (!tPt) return;
          const dx = tPt.clientX - edgeExitStartX;
          const dy = Math.abs(tPt.clientY - edgeExitStartY);
          if (dy > 95) { resetEdgeExitPill(); return; }
          const pull = edgeExitSide === 'left' ? dx : -dx;
          if (pull > 14) {
            clearTimeout(peekTimer);
            const pill = document.getElementById('reader-edge-exit-pill');
            const icon = document.getElementById('reader-edge-exit-icon');
            if (pill) {
              const progress = Math.min(1, pull / 90);
              pill.style.left = edgeExitSide === 'left' ? `${Math.min(28, pull * 0.35)}px` : 'auto';
              pill.style.right = edgeExitSide === 'right' ? `${Math.min(28, pull * 0.35)}px` : 'auto';
              pill.style.opacity = String(0.35 + progress * 0.65);
              pill.style.transform = `translateY(-50%) scale(${0.88 + progress * 0.14})`;
              pill.classList.toggle('ready', pull >= 85);
            }
            if (icon) {
              icon.innerHTML = edgeExitSide === 'right'
                ? '<path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/>'
                : '<path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/>';
            }
            edgeExitTriggered = pull >= 85;
          }
        }, { passive: true });

        overlay.addEventListener('touchend', () => {
          if (edgeExitTriggered) {
            resetEdgeExitPill();
            pageSwipeStartX = null;
            _readerSwipeStartY = null;
            closeReader();
            return;
          }
          resetEdgeExitPill();
        }, { passive: true });

        overlay.addEventListener('touchcancel', resetEdgeExitPill, { passive: true });
      }

      area.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches.length === 2) {
          cancelReaderZoomAnim();
          _readerPinching = true;
          clearTimeout(peekTimer);
          clearTimeout(_readerSingleTapTimer);
          const t1 = e.touches[0], t2 = e.touches[1];
          _readerPinchStartDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY) || 1;
          _readerPinchStartZoom = readerState.zoom || 1;
        }
      }, { passive: true });

      area.addEventListener('touchmove', (e) => {
        if (e.touches && e.touches.length === 2) {
          if (e.cancelable) e.preventDefault();
          _readerPinching = true;
          const t1 = e.touches[0], t2 = e.touches[1];
          const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
          const midX = (t1.clientX + t2.clientX) / 2;
          const midY = (t1.clientY + t2.clientY) / 2;
          if (_readerPinchStartDist > 0) {
            const nextZ = Math.max(1, Math.min(3.5, _readerPinchStartZoom * (dist / _readerPinchStartDist)));
            readerState.zoom = Math.round(nextZ * 100) / 100;
            applyReaderZoomLayout(midX, midY);
          }
          return;
        }
        const tPt = e.touches && e.touches[0];
        if (!tPt) return;
        const moveX = pageSwipeStartX !== null && Math.abs(tPt.clientX - pageSwipeStartX) > 12;
        const moveY = _readerSwipeStartY !== null && Math.abs(tPt.clientY - _readerSwipeStartY) > 12;
        if (moveX || moveY) clearTimeout(peekTimer);
      }, { passive: false });
      area.addEventListener('touchstart', (e) => {
        if (!e.target.closest('.manga-page-stage')) onPagePointerDown(readerState.page, e);
      }, { passive: true });
      area.addEventListener('touchend', (e) => {
        if (edgeExitTriggered) return;
        if (!e.target.closest('.manga-page-stage')) onPagePointerUp(readerState.page, e);
      }, { passive: true });
      area.addEventListener('mousedown', (e) => {
        if (!e.target.closest('.manga-page-stage')) onPagePointerDown(readerState.page, e);
      });
      area.addEventListener('mouseup', (e) => {
        if (!e.target.closest('.manga-page-stage')) onPagePointerUp(readerState.page, e);
      });
    })();

    function buildPageHTML(src, pageNum) {
      const showDivider = readerState.chapterLang === 'en' && readerState.translatorActive;
      const hasTrans = Boolean(translationCache[getPageKey(pageNum)]?.length);
      return `
        <div class="w-full flex flex-col">
          <div class="manga-page-stage" data-page-num="${pageNum}"
            onmousedown="onPagePointerDown(${pageNum}, event)" onmouseup="onPagePointerUp(${pageNum}, event)" onmouseleave="onPagePointerCancel(${pageNum})"
            ontouchstart="onPagePointerDown(${pageNum}, event)" ontouchend="onPagePointerUp(${pageNum}, event)" ontouchcancel="onPagePointerCancel(${pageNum})">
            <img src="${safeAttrURL(src)}" alt="Page ${pageNum}" referrerpolicy="no-referrer" loading="lazy" decoding="async" onload="drawOverlayCanvas(${pageNum})" onerror="if(!this.dataset.retried){this.dataset.retried='1';this.referrerPolicy='origin';this.src=this.src;}" class="w-full h-auto block" />
            ${readerState.chapterLang === 'en' ? `<canvas id="overlay-canvas-${pageNum}" class="overlay-canvas"></canvas>` : ''}
            <div id="page-scan-${pageNum}" class="hidden absolute inset-0 bg-black/40 flex items-center justify-center z-20">
              <div class="scan-line"></div>
              <div class="px-4 py-2 rounded-xl surface-panel text-xs font-bold text-white shadow-2xl">${t('translating')}</div>
            </div>
          </div>
          ${showDivider ? `
            <div class="page-divider-strip">
              <span class="font-latin text-[10px]">${t('page')} ${pageNum} / ${readerState.totalPages}</span>
              <div class="flex items-center gap-3">
                <button type="button" onclick="toggleOriginalView()" class="text-[10px] hover:text-white">${t('showOriginal')}</button>
                <button type="button" id="div-tr-btn-${pageNum}" onclick="translatePageByNumber(${pageNum})" class="text-[10px] font-bold accent-text hover:underline">${hasTrans ? t('retranslate') : t('translatePage')}</button>
              </div>
            </div>` : ''}
        </div>`;
    }

    function renderReaderPages() {
      const box = document.getElementById('reader-pages-container');
      const scroller = document.getElementById('reader-scroll-area');
      const isVert = readerState.mode === 'vertical';
      document.getElementById('rdr-prev-pg-btn').classList.toggle('hidden', isVert);
      document.getElementById('rdr-next-pg-btn').classList.toggle('hidden', isVert);

      if (pageObserver) { pageObserver.disconnect(); pageObserver = null; }

      box.classList.toggle('rdr-page-gap-on', isVert && Boolean(state.readerPageGap));
      const endCardBox = document.getElementById('reader-end-card');
      if (isVert) {
        box.innerHTML = readerState.pages.map((src, i) => buildPageHTML(src, i + 1)).join('');
        if (endCardBox) endCardBox.innerHTML = renderReaderEndCardHTML();
        updateReaderPageTrackUI(readerState.page);

        if (window.IntersectionObserver) {
          pageObserver = new IntersectionObserver(entries => {
            entries.forEach(en => {
              if (en.isIntersecting) {
                const pNum = Number(en.target.dataset.pageNum);
                if (pNum) {
                  readerState.page = pNum;
                  updateReaderPageTrackUI(pNum);
                  const h = state.history.find(x => x.chapterId === readerState.chapterId);
                  if (h) { h.page = pNum; scheduleSaveState(600); }
                  if (readerState.chapterLang === 'en' && readerState.translatorActive && readerState.autoTranslate && !translationCache[getPageKey(pNum)] && !inFlightPages.has(getPageKey(pNum))) {
                    translatePageByNumber(pNum);
                  }
                }
              }
            });
          }, { root: scroller, threshold: 0.35 });
          document.querySelectorAll('#reader-pages-container .manga-page-stage').forEach(el => pageObserver.observe(el));
        }
      } else {
        const p = readerState.page;
        box.innerHTML = buildPageHTML(readerState.pages[p - 1], p);
        if (endCardBox) endCardBox.innerHTML = (p >= readerState.totalPages) ? renderReaderEndCardHTML() : '';
        updateReaderPageTrackUI(p);
        document.getElementById('reader-progress-bar').style.width = Math.round((p / Math.max(1, readerState.totalPages)) * 100) + '%';
      }
      applyReaderZoomLayout();
      applyReaderVisualFilter();
    }

    function toggleTranslatorStyleDrawer() {
      const dr = document.getElementById('rdr-style-drawer');
      const btn = document.getElementById('rdr-style-toggle-btn');
      if (!dr) return;
      const hidden = dr.classList.toggle('hidden');
      if (btn) btn.classList.toggle('is-on', !hidden);
    }

    function dismissAiNotice() {
      state.aiNoticeDismissed = true;
      saveState();
      document.getElementById('rdr-ai-notice')?.classList.add('hidden');
    }

    function startAiCooldown(seconds = 60) {
      aiCooldownUntil = Date.now() + seconds * 1000;
      const notice = document.getElementById('rdr-ai-notice');
      const banner = document.getElementById('rdr-cooldown-banner');
      if (notice) notice.classList.remove('hidden');
      clearInterval(aiCooldownTimer);
      const tick = () => {
        const left = Math.max(0, Math.ceil((aiCooldownUntil - Date.now()) / 1000));
        if (!banner) return;
        if (left > 0) {
          banner.classList.remove('hidden');
          banner.textContent = state.lang === 'ar'
            ? `⏳ تم الوصول للحد المجاني المؤقت — يمكنك الترجمة مجدداً بعد ${left} ثانية`
            : `⏳ Free rate limit reached — retry in ${left}s`;
        } else {
          banner.classList.add('hidden');
          clearInterval(aiCooldownTimer);
        }
      };
      tick();
      aiCooldownTimer = setInterval(tick, 1000);
    }

    // Dedicated Chapter Comments (Unified Likes, Replies & Sorting in Drawer + End of Chapter)