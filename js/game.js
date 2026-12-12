import { t, setLang, getLang, applyStatic, LANGS } from "./i18n.js?v=1797100000";
import { music } from "./music.js?v=1797100000";
import { Q, TOPICS } from "./questions.js?v=1797100000";

const slug = s => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
{ const used = {}; Q.forEach(q => { const b = slug(q.c + "-" + q.o[q.a]); used[b] = (used[b] || 0) + 1; q.id = used[b] > 1 ? b + "-" + used[b] : b }) } // ids stay unique when two questions share an answer
const BASE = Q.length;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch]));
const BASE_T = 20, LET = ["A", "B", "C", "D"];
let T = BASE_T; // seconds to answer; clip questions get longer (see beginAnswers)
const SCREENS = ["setup", "lobby", "join", "phone", "play", "end"];
let mode = "host", cat = "all", per = 10, lvl = "mix";
const show = id => {
  music.want(id !== "join" && id !== "phone");
  SCREENS.forEach(s => $(s).classList.toggle("hide", s !== id));
  document.body.classList.toggle("ingame", id === "play" || id === "lobby");
  document.body.classList.toggle("onsetup", id === "setup");
  if (id !== "play") cancelStage();
  $("board").classList.toggle("hide", !(id === "play" || id === "end" || (id === "setup" && mode === "local")));
};
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a };
const vid = $("vid");
const SITE = location.host + location.pathname.replace(/index\.html$/, "");
function renderHowto() {
  $("howto").innerHTML = `<span class="howline">${esc(t("On your phone, go to"))}</span><b class="joinurl">${esc(SITE.replace(/\/$/, ""))}</b>` +
    `<span class="howline">${esc(t("Then tap {join} and enter this code.", { join: "\u0001" })).replace("\u0001", `<b>${esc(t("Join a game"))}</b>`)}</span>`;
}
// QR code that opens this site's join screen with the room code filled in.
function joinLink(code) {
  const u = new URL(location.href); u.hash = ""; u.pathname = u.pathname.replace(/index\.html$/, "");
  u.searchParams.set("join", code); return u.toString();
}
function renderQR(code) {
  const el = $("joinQR"); if (!el || typeof qrcode !== "function") return;
  const qr = qrcode(0, "M"); qr.addData(joinLink(code)); qr.make();
  el.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
}

/* ---------- clips + custom questions (files in the repo) ---------- */
let clips = {}, CUSTOM = [], clipsReady = false;
const ck = q => q.clip || q.id;
// A clip is a video file path, or "yt:VIDEOID", "yt:VIDEOID@START" or "yt:VIDEOID@START-END" (seconds).
function parseClip(v) {
  if (typeof v !== "string" || !v) return null;
  const m = v.match(/^yt:([\w-]{11})(?:@(\d+(?:\.\d+)?)(?:-(\d+(?:\.\d+)?))?)?$/);
  if (!m) return { u: v };
  // Every YouTube clip plays for at most MAXCLIP seconds from its start.
  const s = +(m[2] || 0), e = m[3] ? +m[3] : 0;
  return { yt: m[1], s, e: e > s && e - s <= MAXCLIP ? e : s + MAXCLIP };
}
const MAXCLIP = 60;
// Per-question clip windows (one clip can have several questions about different moments).
// data/trims.json holds the saved ones; windows set on this device with the Trim clips page (trim.html) override them.
const TRIMKEY = "reelgreek-trims";
let qTrims = {};
const tslug = x => String(x).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
const tid = q => (q.clip || q.id) + "|" + tslug(q.q);
function loadTrims(file) {
  for (const [k, v] of Object.entries(file || {})) { const c = parseClip(v); if (c && c.yt) qTrims[k] = c }
  let loc = {}; try { loc = JSON.parse(localStorage.getItem(TRIMKEY) || "{}") || {} } catch (e) { }
  for (const [k, v] of Object.entries(loc)) if (v && v.yt && k.includes("|")) qTrims[k] = parseClip(`yt:${v.yt}@${v.s}-${v.e}`);
}
// The clip to play for a question: its own window if one is set for this same video, otherwise the clip's default.
const withWin = (q, c) => { const w = c && c.yt && qTrims[tid(q)]; return w && w.yt === c.yt ? { ...c, s: w.s, e: w.e } : c };
// YouTube's player shows the video title, which gives away "What does this clip show?", so those need a file.
const hasClip = q => { const c = clips[ck(q)]; return !!c && !(c.yt && q.c === "Watch & name") };
// Clips YouTube refused to play here (removed, or the owner blocks playback on other sites) are skipped for a week.
const BADKEY = "reelgreek-badclips", BADDAYS = 7;
let badClips = {}; try { badClips = JSON.parse(localStorage.getItem(BADKEY) || "{}") || {} } catch (e) { }
// Remembered per video, so a replacement clip for the same question isn't skipped.
const badId = q => { const c = clips[ck(q)] || {}; return ck(q) + "|" + (c.yt || c.u || "") };
const isBad = q => { const at = badClips[badId(q)]; return !!at && Date.now() - at < BADDAYS * 864e5 };
const markBad = q => { badClips[badId(q)] = Date.now(); try { localStorage.setItem(BADKEY, JSON.stringify(badClips)) } catch (e) { } };
function updateCount() {
  const n = Object.keys(clips).length;
  $("clipCount").textContent = !clipsReady ? t("Loading clips…") : n ? (n > 1 ? t("{n} clips ready", { n }) : t("1 clip ready")) : t("No clips yet. See Admin for how to add them.");
}
// Difficulty of an admin-added question: "easy"/"medium"/"hard" or 1-3 on the question or its clip; medium if unset.
function lvOf(...xs) { for (const x of xs.reverse()) { const v = x && x.level; const n = { easy: 1, medium: 2, hard: 3 }[String(v).toLowerCase()] || +v; if (n >= 1 && n <= 3) return n } return 2 }
function rebuildQ() {
  Q.length = BASE;
  for (const d of CUSTOM) {
    if (!d || !d.key) continue;
    const kind = TOPICS[d.kind] ? d.kind : "food";
    if (d.clip) clips[d.key] = parseClip(d.clip);
    if (d.scene && Array.isArray(d.scene.o) && d.scene.o.length === 4)
      Q.push({ lv: lvOf(d), c: "Watch & name", t: kind, custom: 1, q: "What does this clip show?", o: d.scene.o.map(String), a: +d.scene.a || 0, id: d.key });
    (Array.isArray(d.hard) ? d.hard : []).forEach((h, i) => {
      if (h && h.q && Array.isArray(h.o) && h.o.length === 4)
        Q.push({ lv: lvOf(d, h), c: "Clip challenge", t: kind, hard: 1, custom: 1, clip: d.key, q: String(h.q), o: h.o.map(String), a: +h.a || 0, id: d.key + "-h" + i });
    });
  }
}
const getJSON = u => fetch(u, { cache: "no-cache" }).then(r => r.ok ? r.json() : null).catch(() => null);
(async () => {
  const [cm, cu, tr] = await Promise.all([getJSON("data/clips.json"), getJSON("data/custom.json"), getJSON("data/trims.json")]);
  if (cm && typeof cm === "object") for (const [k, v] of Object.entries(cm)) { const c = parseClip(v); if (c) clips[k] = c }
  if (Array.isArray(cu)) CUSTOM = cu;
  rebuildQ(); loadTrims(tr); clipsReady = true; updateCount();
})();

/* ---------- peer-to-peer link (PeerJS) ---------- */
// The free PeerJS service only introduces phones to the TV; after that they talk directly.
// For testing or a self-hosted broker: ?peerhost=HOST&peerport=PORT&peerpath=/&peersecure=0
function peerOpts() {
  const u = new URLSearchParams(location.search), o = { debug: 0 };
  if (u.get("peerhost")) { o.host = u.get("peerhost"); o.port = +(u.get("peerport") || 443); o.path = u.get("peerpath") || "/"; o.secure = u.get("peersecure") !== "0" }
  return o;
}
const PEERPFX = "reelgreek-tv-";
const peerOK = () => typeof window.Peer === "function";
const myKey = (() => { try { let k = localStorage.getItem("reelgreek-k"); if (!k) { k = Math.random().toString(36).slice(2, 12); localStorage.setItem("reelgreek-k", k) } return k } catch (e) { return Math.random().toString(36).slice(2, 12) } })();

/* ---------- marquee bulbs ---------- */
const bulbs = $("bulbs");
const drawBulbs = () => {
  const w = bulbs.clientWidth, h = bulbs.clientHeight, step = 26; let html = "", k = 0;
  for (let x = 8; x < w - 8; x += step) { const d = (k++ % 3) * .4; html += `<i style="left:${x - 5}px;top:4px;animation-delay:${d}s"></i><i style="left:${x - 5}px;bottom:4px;animation-delay:${d}s"></i>` }
  for (let y = step; y < h - step / 2; y += step) { const d = (k++ % 3) * .4; html += `<i style="left:4px;top:${y - 5}px;animation-delay:${d}s"></i><i style="right:4px;top:${y - 5}px;animation-delay:${d}s"></i>` }
  bulbs.innerHTML = html;
};
const bulbObs = new ResizeObserver(drawBulbs); bulbObs.observe(bulbs);

/* ---------- setup ---------- */
let players = [];
try { const s = JSON.parse(localStorage.getItem("reelgreek-players") || "[]"); if (Array.isArray(s)) players = s.slice(0, 12).map(n => ({ n: String(n), s: 0 })) } catch (e) { }
if (!players.length) players = [{ n: "Team Yiayia", s: 0 }, { n: "Team Pappou", s: 0 }];
const savePlayers = () => { try { localStorage.setItem("reelgreek-players", JSON.stringify(players.map(p => p.n))) } catch (e) { } };
const renderChips = () => { $("chips").innerHTML = players.map((p, i) => `<span class="chip">${esc(p.n)}<button type="button" data-i="${i}" aria-label="Remove ${esc(p.n)}">×</button></span>`).join("") || '<span class="note">Add at least one player.</span>' };
const renderBoard = on => { $("board").innerHTML = players.map((p, i) => `<div class="score${i === on ? " on" : ""}"><span>${esc(p.n)}</span><span>${p.s}</span></div>`).join("") };
$("addForm").addEventListener("submit", e => { e.preventDefault(); const v = $("pname").value.trim(); if (v && players.length < 12) { players.push({ n: v, s: 0 }); $("pname").value = ""; savePlayers(); renderChips(); renderBoard(-1) } });
$("chips").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; players.splice(+b.dataset.i, 1); savePlayers(); renderChips(); renderBoard(-1) });
const pick = (id, fn) => $(id).addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; $(id).querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); fn(b.dataset.v) });
pick("catPick", v => cat = v); pick("lvlPick", v => lvl = v); pick("lenPick", v => per = +v); pick("modePick", v => { mode = v; applyMode() });
function applyMode() {
  $("localPlayers").classList.toggle("hide", mode !== "local");
  $("lenLabel").textContent = mode === "local" ? t("Questions per player") : t("Questions");
  $("startBtn").textContent = mode === "local" ? t("Let's begin") : t("Open the lobby");
  $("setupWarn").classList.add("hide");
  $("modeNote").textContent = mode === "host"
    ? t("TV + phones: put this page on the TV. Players open the same site on their phones and tap Join a game. Everyone answers every question; faster right answers score more.")
    : t("One screen: players take turns on this device. 20 seconds per question, 100 points for a right answer plus up to 100 for speed. Keys 1–4 answer.");
  show("setup"); renderBoard(-1);
}
function buildDeck(n) {
  const needsClip = q => q.hard || q.c === "Watch & name";
  const ok = q => !needsClip(q) || (hasClip(q) && !isBad(q));
  const pool = Q.filter(q => ok(q) && (cat === "all" || q.t === cat));
  if (lvl === "mix") return mixDeck(pool, n);
  // Chosen level first; if it runs short, top up from the next level over, then the far one.
  const L = +lvl, lv = q => q.lv || 2;
  let deck = mixDeck(pool.filter(q => lv(q) === L), n);
  for (const d of [1, 2]) {
    if (deck.length >= n) break;
    deck = deck.concat(mixDeck(pool.filter(q => Math.abs(lv(q) - L) === d), n - deck.length));
  }
  return deck;
}
// A stand-in for a clip question whose clip won't play: same category filter, no clip needed, not already in the game.
function standIn(old) {
  const used = new Set(deck.map(q => q.id));
  const fits = q => !(q.hard || q.c === "Watch & name") && !used.has(q.id) && (cat === "all" || q.t === cat);
  const near = Q.filter(q => fits(q) && (q.lv || 2) === (old.lv || 2));
  const list = near.length ? near : Q.filter(fits);
  return list.length ? mixDeck(list, 1)[0] : null;
}
function mixDeck(list, n) {
  if (n <= 0) return [];
  const pool0 = shuffle(list.slice());
  const seen = new Set(), first = [], rest = [];
  for (const q of pool0) { const k = q.clip || q.e || q.id; (seen.has(k) ? rest : first).push(q); seen.add(k) }
  // Mix it up evenly: each pick comes from whichever category has been used least so far (ties broken at random),
  // never the same category twice in a row, and avoiding the same franchise back to back. So "Everything" covers
  // every category before any repeats, however many questions each category has.
  const groups = new Map(); for (const q of first) { if (!groups.has(q.c)) groups.set(q.c, []); groups.get(q.c).push(q) }
  const fr = q => q.f || q.c, out = [], used = new Map(); let lastC = null, lastF = null;
  while (out.length < n && groups.size) {
    let cands = [...groups.entries()].filter(([c]) => c !== lastC); if (!cands.length) cands = [...groups.entries()];
    const least = Math.min(...cands.map(([c]) => used.get(c) || 0));
    cands = cands.filter(([c]) => (used.get(c) || 0) === least);
    const [c, arr] = cands[Math.floor(Math.random() * cands.length)]; used.set(c, (used.get(c) || 0) + 1); let j = arr.findIndex(q => fr(q) !== lastF); if (j < 0) j = 0;
    const q = arr.splice(j, 1)[0]; if (!arr.length) groups.delete(c);
    out.push(q); lastC = q.c; lastF = fr(q);
  }
  return [...out, ...rest].slice(0, n).map(q => { if (q.o.length < 3 || q.keep) return q; const idx = shuffle(q.o.map((_, i) => i)); return { ...q, o: idx.map(i => q.o[i]), a: idx.indexOf(q.a) } });
}
function warn(t) { const w = $("setupWarn"); w.textContent = t; w.classList.remove("hide") }

/* ---------- shared question view ---------- */
let autoQ = null, clipQ = null;
let deck = [], idx = 0, timer = null, left = 0, locked = false, answering = false;
function paintQuestion(q, label, turnText, tiles) {
  T = BASE_T;
  const cn = $("clipNote"); if (cn && cn._q !== q) cn.classList.add("hide");
  $("qnum").textContent = label; $("pts").textContent = "";
  $("turn").textContent = turnText; $("cat").textContent = t(q.c); $("qtext").textContent = t(q.q);
  $("opts").innerHTML = q.o.map((o, i) => `<button class="opt${tiles ? " tile L" + i : ""}" data-i="${i}" ${tiles ? 'tabindex="-1"' : ""}><b>${tiles ? LET[i] : i + 1}</b><span>${esc(t(o))}</span></button>`).join("");
  $("result").textContent = ""; $("nextBtn").classList.add("hide");
  const c = hasClip(q) ? clips[ck(q)] : null;
  if (c) {
    $("emoji").classList.add("hide"); $("pic").classList.add("hide"); $("screen").classList.remove("hide"); $("answerArea").classList.add("hide"); $("revealBtn").classList.remove("hide");
    media.load(withWin(q, c));
    $("qtext").textContent = t("Watch the clip…");
    // The question and answers stay hidden until the clip has finished playing.
    clearTimeout(autoQ); clipQ = q;
    return true;
  }
  stopVideo(); $("screen").classList.add("hide"); $("revealBtn").classList.add("hide");
  showPic(q);
  $("emoji").textContent = q.e || ""; $("emoji").classList.toggle("hide", !q.e); return false;
}
// Question pictures: icons and photos from Wikimedia Commons, loaded straight from Commons with their credit shown underneath.
// If a picture can't load, the question simply shows without it.
const COMMONS = f => "https://commons.wikimedia.org/wiki/Special:FilePath/" + encodeURIComponent(f.replace(/ /g, "_")) + "?width=900";
function showPic(q) {
  const fig = $("pic"), img = $("picImg");
  if (!q.img) { fig.classList.add("hide"); img.removeAttribute("src"); return }
  img.onerror = () => fig.classList.add("hide");
  // Pictures in this repo (img/...) load directly; anything else is a Wikimedia Commons file name.
  img.src = /^(img\/|https?:)/.test(q.img) ? q.img : COMMONS(q.img); $("picCap").textContent = q.cr || "";
  // Picture-round questions start blurred and zoomed in, and sharpen while the clock runs (see startTimer).
  fig.classList.toggle("reveal", !!q.reveal); fig.classList.remove("go", "clear");
  fig.classList.remove("hide");
}
function stopVideo() { media.stop() }
function startTimer(onTick, onEnd) {
  $("qtext").textContent = t(deck[idx].q); $("revealBtn").classList.add("hide"); $("answerArea").classList.remove("hide");
  left = T; $("bar").style.width = "100%"; clearInterval(timer);

  timer = setInterval(() => { left -= .1; $("bar").style.width = Math.max(0, left / T * 100) + "%"; onTick && onTick(); if (left <= 0) onEnd() }, 100);
}
/* ---------- clip player: a video file, or a clip embedded from YouTube ---------- */
const media = (() => {
  let kind = null, yt = null, ytReady = null, cur = null, poll = null;
  const box = document.createElement("div"); box.className = "ytwrap hide"; box.innerHTML = '<div id="ytPlayer"></div>'; vid.after(box);
  // Shown when a clip is waiting: YouTube often holds an ad (or the clip) until someone taps the video.
  const hint = document.createElement("aside"); hint.className = "cliphint hide"; hint.setAttribute("role", "status"); box.appendChild(hint);
  const loadApi = () => ytReady || (ytReady = new Promise((res, rej) => {
    if (window.YT && window.YT.Player) return res();
    const prev = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = () => { if (prev) prev(); res() };
    const s = document.createElement("script"); s.src = "https://www.youtube.com/iframe_api";
    s.onerror = () => { ytReady = null; rej(new Error("YouTube player unavailable")) }; document.head.appendChild(s);
    setTimeout(() => rej(new Error("YouTube player timed out")), 15000);
  }));
  const stopPoll = () => { clearInterval(poll); poll = null };
  let started = false, wd = null;
  const stale = e => { if (!cur || kind !== "yt") return true; try { const v = e.target.getVideoData().video_id; return !!v && v !== cur.yt } catch (er) { return false } };
  function ytState(e) {
    if (stale(e)) return;
    const S = window.YT.PlayerState;
    if (e.data === S.PLAYING) { started = true; clearTimeout(wd); hint.classList.add("hide"); try { if (yt.isMuted()) yt.unMute(); yt.setVolume(100) } catch (er) { } } // clips always play with sound
    if (e.data === S.PLAYING) { m.onPlaying(); if (!poll) poll = setInterval(() => m.onTime(), 250) }
    else if (e.data === S.PAUSED) { stopPoll(); m.onPause() }
    else if (e.data === S.ENDED) {
      // An ad finishing can look like the clip ending; only count it when the clip itself has played.
      let t = 0; try { t = e.target.getCurrentTime() } catch (er) { }
      if (t < (cur.s || 0) + 3) return;
      stopPoll(); m.onPause(); if (kind === "yt") m.onEnded()
    }
  }
  const m = {
    onPlaying() { }, onPause() { }, onEnded() { }, onError() { }, onTime() { },
    async load(c) {
      this.stop(); cur = c;
      try { if (yt && yt.unMute) yt.unMute() } catch (e) { }
      if (c.yt) {
        kind = "yt"; vid.classList.add("hide"); box.classList.remove("hide");
        try { await loadApi() } catch (e) { if (cur === c) this.onError("api"); return }
        if (cur !== c) return;
        // If the clip hasn't started after 4 s, ask for a tap on the video: YouTube often holds an ad (or the clip)
        // until someone taps it. Clips are never muted. Only give up after about 80 s with nothing playing.
        started = false; clearTimeout(wd);
        wd = setTimeout(() => {
          if (cur !== c || started) return;
          let st = -1; try { st = yt.getPlayerState() } catch (e) { }
          if (st !== 3) { try { yt.playVideo() } catch (e) { } } // 3 = buffering (often an ad loading); never muted
          hint.innerHTML = `<button type="button" class="clipplay">▶ ${esc(t("Play the clip"))}</button><span>${esc(t("YouTube may play an ad first. Tap Skip when it appears."))}</span>`;
          // A click on our own button counts as the go-ahead browsers need to play with sound.
          hint.querySelector("button").onclick = () => {
            try { yt.unMute(); yt.setVolume(100); yt.playVideo() } catch (e) { }
            hint.innerHTML = `<span>${esc(t("Starting… If nothing happens, click the video itself."))}</span>`;
          };
          hint.classList.remove("hide");
          wd = setTimeout(() => { if (cur === c && !started) m.onError("timeout") }, 75000);
        }, 4000);
        const o = { videoId: c.yt, startSeconds: c.s || 0 }; if (c.e) o.endSeconds = c.e;
        if (yt && yt.loadVideoById) yt.loadVideoById(o);
        else yt = new window.YT.Player("ytPlayer", {
          width: "100%", height: "100%", videoId: c.yt,
          playerVars: Object.assign({ start: Math.floor(c.s || 0), autoplay: 1, playsinline: 1, rel: 0 }, c.e ? { end: Math.ceil(c.e) } : {}),
          events: { onReady: e => { if (cur) e.target.playVideo() }, onStateChange: ytState, onError: e => { if (kind === "yt" && cur) m.onError(e.data) } }
        });
      } else {
        kind = "file"; box.classList.add("hide"); vid.classList.remove("hide");
        vid.src = c.u; vid.currentTime = 0; const pr = vid.play(); if (pr && pr.catch) pr.catch(() => { });
      }
    },
    pause() { if (kind === "yt") { try { yt.pauseVideo() } catch (e) { } } else vid.pause() },
    stop() {
      stopPoll(); clearTimeout(wd); started = false; hint.classList.add("hide");
      if (kind === "yt") { try { yt.stopVideo() } catch (e) { } m.onPause() }
      else if (kind === "file" || vid.getAttribute("src")) { vid.pause(); if (vid.getAttribute("src")) { vid.removeAttribute("src"); vid.load() } }
      kind = null; cur = null;
    },
    time() { if (kind === "yt") { try { return Math.max(0, yt.getCurrentTime() - (cur.s || 0)) } catch (e) { return 0 } } return vid.currentTime },
    dur() {
      // For YouTube, only trust a set end time: while an ad plays, the player reports the ad's length, not the clip's.
      if (kind === "yt") { if (!cur || !cur.e) return NaN; const d = cur.e - (cur.s || 0); return d > 0 ? d : NaN }
      return vid.duration
    }
  };
  return m;
})();
media.onTime = () => {
  if (!clipQ || answering || deck[idx] !== clipQ || $("play").classList.contains("hide")) return;
  // Backup for when the player doesn't report "ended": go to the question at the very end of the clip.
  const d = media.dur();
  if (isFinite(d) && d > 0 && media.time() >= d - 0.3) beginAnswers();
};
// Background music pauses while a clip plays.
media.onPlaying = () => music.duck(true);
media.onPause = () => music.duck(false);
media.onEnded = () => { if (!$("play").classList.contains("hide")) beginAnswers() };
media.onError = code => {
  if ($("play").classList.contains("hide") || !clipQ || deck[idx] !== clipQ || answering) return;
  const q = clipQ; clipQ = null; media.stop();
  // 100 = removed, 101/150 = the owner doesn't allow playback on other websites: remember and skip it next time.
  if (code === 100 || code === 101 || code === 150) markBad(q);
  const why = typeof code === "number" ? t("YouTube error {n}", { n: code }) : code === "timeout" ? t("it didn't start") : t("YouTube didn't load");
  const sub = standIn(q);
  if (sub) { deck[idx] = sub; clipNote(sub, t("That clip wouldn't play ({why}), so here's a different question.", { why })); if (mode === "host") hostAsk(); else ask(); return }
  $("result").textContent = t("That clip wouldn't play ({why}), so here's the question without it.", { why }); $("screen").classList.add("hide"); beginAnswers();
};
function clipNote(q, msg) {
  let n = $("clipNote"); if (!n) { n = document.createElement("p"); n.id = "clipNote"; n.className = "note clipnote"; $("play").prepend(n) }
  n._q = q; n.textContent = msg; n.classList.remove("hide"); clearTimeout(n._t); n._t = setTimeout(() => n.classList.add("hide"), 7000);
}
vid.addEventListener("timeupdate", () => media.onTime());
vid.addEventListener("playing", () => media.onPlaying());
["pause", "ended", "emptied"].forEach(e => vid.addEventListener(e, () => media.onPause()));
vid.addEventListener("ended", () => media.onEnded());
vid.addEventListener("error", () => { if (vid.getAttribute("src")) media.onError() });
$("revealBtn").addEventListener("click", () => { media.pause(); beginAnswers() });
// Answers come in one at a time: first the question alone, with time to read it (about 2.5–7 s depending on its
// length), then the four answers slide in one after another, and only then does the clock start.
// Speed scoring counts from the moment all four answers are showing.
const OPT_GAP = 0.75; let staging = false, stageTok = 0, stageTimers = [];
function readSecs(q) { const w = String(t(q.q)).trim().split(/\s+/).length; return Math.min(7, Math.max(2.5, 1.2 + w * 0.27)) }
function cancelStage() { stageTok++; staging = false; stageTimers.forEach(clearTimeout); stageTimers = [] }
function beginAnswers() {
  if (answering || staging) return;
  // Clip questions come after the clip, so give a little longer to think back (BASE_T + 5 s).
  if (!$("screen").classList.contains("hide")) { T = BASE_T + 5; media.pause() }
  const q = deck[idx], opts = [...$("opts").children], tok = ++stageTok;
  staging = true; stageTimers.forEach(clearTimeout); stageTimers = [];
  $("qtext").textContent = t(q.q); $("revealBtn").classList.add("hide"); $("answerArea").classList.remove("hide");
  $("bar").style.width = "100%"; $("play").classList.add("reading");
  opts.forEach(b => b.classList.add("pending"));
  $("result").textContent = t("Read the question… the answers are coming.");
  if (mode === "host") { H.phase = "read"; $("turn").textContent = t("Read the question"); hostWrite() }
  const read = readSecs(q) * 1000, gap = OPT_GAP * 1000;
  // Picture-round questions start sharpening the moment the question appears, and finish at about 80% of the
  // answer time: reading time + answers arriving + most of the clock.
  const fig = $("pic");
  if (fig.classList.contains("reveal")) {
    const total = (read + (opts.length - 1) * gap + 450) / 1000 + T * .8;
    fig.style.setProperty("--rt", total + "s"); fig.classList.remove("go", "clear"); void fig.offsetWidth; fig.classList.add("go");
  }
  opts.forEach((b, i) => stageTimers.push(setTimeout(() => { if (tok === stageTok) b.classList.remove("pending") }, read + i * gap)));
  stageTimers.push(setTimeout(() => {
    if (tok !== stageTok) return;
    staging = false; answering = true; $("play").classList.remove("reading"); $("result").textContent = "";
    if (mode === "host") hostBeginAnswer(); else startTimer(null, () => answer(-1));
  }, read + (opts.length - 1) * gap + 450));
}

/* ---------- one-screen mode ---------- */
function startLocal() {
  if (!players.length) { $("pname").focus(); return }
  deck = buildDeck(per * players.length);
  if (!deck.length) { warn(t("No questions available for that category yet. Add clips in Admin or pick another category.")); return }
  players.forEach(p => p.s = 0); idx = 0; show("play"); ask();
}
function ask() {
  const q = deck[idx], p = idx % players.length; locked = false; answering = false; clearInterval(timer); cancelStage();
  renderBoard(p);
  if (!paintQuestion(q, t("Question {i} of {n}", { i: idx + 1, n: deck.length }), t("{name}, you're up", { name: players[p].n }), false)) beginAnswers();
}
function answer(i) {
  if (mode !== "local" || locked || !answering) return; locked = true; clearInterval(timer);
  const q = deck[idx], p = players[idx % players.length];
  [...$("opts").children].forEach((b, k) => { b.disabled = true; if (k === q.a) b.classList.add("right"); else if (k === i) b.classList.add("wrong") });
  if (i === q.a) { const pts = 100 + Math.round(Math.max(0, left) / T * 100); p.s += pts; $("result").textContent = t("Correct! +{n} points", { n: pts }); $("pts").textContent = `+${pts}` }
  else $("result").textContent = (i < 0 ? t("Time's up.") : t("Not quite.")) + " " + t("It was {a}.", { a: bare(t(q.o[q.a])) });
  showFact(q); $("pic").classList.add("clear");
  renderBoard(idx % players.length);
  autoAdvance();
}
// After the right answer is shown, move on by itself after a few seconds (the button skips the wait).
const NEXT_WAIT = 4;
// An answer inside a sentence: drop its own end mark so "Hit the road!." reads "Hit the road."
function bare(s) { return String(s).replace(/[.!?]+$/, "") }
// The fun fact under the answer, from the question bank.
function showFact(q) {
  const r = $("result"); if (!q.fact) return;
  const f = document.createElement("span"); f.className = "fact"; f.textContent = t(q.fact); r.appendChild(f);
}
function autoAdvance() {
  const q = deck[idx], nb = $("nextBtn"); let n = NEXT_WAIT + (q && q.fact ? Math.min(6, Math.ceil(q.fact.length / 25)) : 0);
  const lab = () => nb.textContent = (idx + 1 < deck.length ? t("Next question") : t("See the results")) + ` (${n})`;
  lab(); nb.classList.remove("hide"); if (mode === "local") nb.focus();
  clearTimeout(autoNext); const tick = () => { n--; if (n <= 0) { next(); return } lab(); autoNext = setTimeout(tick, 1000) }; autoNext = setTimeout(tick, 1000);
}
function next() { clearTimeout(autoNext); stopVideo(); if (mode === "host") { hostNext(); return } idx++; if (idx < deck.length) ask(); else finish() }
function finish() {
  stopVideo(); show("end"); const r = [...players].sort((a, b) => b.s - a.s);
  const tie = r.length > 1 && r[0].s === r[1].s;
  $("winner").textContent = r.length === 1 ? t("{name} scored {n}", { name: r[0].n, n: r[0].s }) : tie ? t("It's a tie at the top!") : t("{name} takes the Oscar", { name: r[0].n });
  $("podium").innerHTML = r.map((p, i) => `<li><span>${i + 1}. ${esc(p.n)}</span><span class="n">${t("{n} pts", { n: p.s })}</span></li>`).join("");
  renderBoard(-1);
}
$("opts").addEventListener("click", e => { const b = e.target.closest(".opt"); if (b) answer(+b.dataset.i) });
$("nextBtn").addEventListener("click", next);
$("startBtn").addEventListener("click", () => mode === "local" ? startLocal() : openLobby());
$("againBtn").addEventListener("click", () => mode === "local" ? startLocal() : hostStart());
$("newBtn").addEventListener("click", goHome);
$("exitBtn").addEventListener("click", goHome);
function goHome() {
  clearTimeout(autoQ); clearInterval(timer); clearTimeout(autoNext); locked = true; answering = false; stopVideo();
  if (H) closeRoom();
  players.forEach(p => p.s = 0); show("setup"); renderBoard(-1); window.scrollTo(0, 0);
}
document.addEventListener("keydown", e => {
  if ($("play").classList.contains("hide") || e.target.tagName === "INPUT") return;
  const n = +e.key;
  if (mode === "local" && !locked && answering && n >= 1 && n <= deck[idx].o.length) answer(n - 1);
  else if ((e.key === "Enter" || e.key === " ") && !$("nextBtn").classList.contains("hide") && document.activeElement !== $("nextBtn")) { e.preventDefault(); next() }
});

/* ---------- TV host mode ----------
   Nothing about a game is kept anywhere: scores live only in the TV's memory. */
let H = null, autoNext = null;
const CODECH = "ABCDEFGHJKMNPQRSTUVWXYZ";
const newCode = () => Array.from({ length: 4 }, () => CODECH[Math.floor(Math.random() * CODECH.length)]).join("");
function closeRoom() {
  const h = H; H = null; if (!h) return;
  for (const c of h.conns.values()) { try { c.send({ t: "state", st: { phase: "closed", code: h.code } }) } catch (e) { } }
  setTimeout(() => { try { h.peer.destroy() } catch (e) { } }, 400);
}
addEventListener("pagehide", () => { if (H) closeRoom() });
function openLobby() {
  if (!peerOK()) { warn(t("Couldn't load the phone connection. Check your internet connection and reload.")); return }
  const btn = $("startBtn"); btn.disabled = true; btn.textContent = t("Opening the lobby…");
  let tries = 0;
  const attempt = () => {
    const code = newCode();
    const peer = new window.Peer(PEERPFX + code.toLowerCase(), peerOpts());
    let opened = false;
    peer.on("open", () => {
      opened = true; btn.disabled = false; btn.textContent = t("Open the lobby");
      H = { code, peer, conns: new Map(), phase: "lobby", rid: "", i: 0, players: new Map(), answers: {}, deadline: 0, gains: {} };
      $("roomCode").textContent = code; renderQR(code); show("lobby"); renderLobby();
    });
    peer.on("connection", conn => {
      conn.on("data", d => onPhoneMsg(conn, d));
      conn.on("close", () => { if (!H || H.peer !== peer) return; for (const [k, c] of H.conns) if (c === conn) { H.conns.delete(k); syncPlayers() } });
    });
    peer.on("disconnected", () => { if (H && H.peer === peer) { try { peer.reconnect() } catch (e) { } } });
    peer.on("error", err => {
      if (!opened && err && err.type === "unavailable-id" && tries++ < 5) { peer.destroy(); attempt(); return }
      if (!opened) { btn.disabled = false; btn.textContent = t("Open the lobby"); peer.destroy(); warn(t("Couldn't open a lobby. Check your internet connection and try again.")) }
    });
  };
  attempt();
}
function onPhoneMsg(conn, d) {
  if (!H || !d || typeof d !== "object") return;
  const k = String(d.k || "").slice(0, 20); if (!k) return;
  if (d.t === "hello") {
    const n = String(d.name || "Player").trim().slice(0, 18) || "Player";
    const old = H.conns.get(k); if (old && old !== conn) { try { old.close() } catch (e) { } }
    H.conns.set(k, conn);
    const pl = H.players.get(k); if (pl) pl.n = n; else H.players.set(k, { k, n, s: 0, on: true });
    syncPlayers(); sendState(conn); return;
  }
  if (d.t === "ans" && H.phase === "answer" && d.rid === H.rid && d.i === H.i && !(k in H.answers) && H.players.has(k) && Number.isInteger(d.c) && d.c >= 0 && d.c < deck[H.i].o.length) {
    H.answers[k] = { c: d.c, left: Math.max(0, (H.deadline - Date.now()) / 1000) };
    hostWrite(); renderHostBoard(); hostAnsweredNote();
    const on = [...H.players.values()].filter(p => p.on); if (on.length && on.every(p => p.k in H.answers)) hostReveal();
  }
}
function syncPlayers() {
  if (!H) return;
  for (const pl of H.players.values()) pl.on = H.conns.has(pl.k) && H.conns.get(pl.k).open !== false;
  hostWrite();
  if (H.phase === "lobby") renderLobby();
  else { renderHostBoard(); if (H.phase === "answer") { hostAnsweredNote(); const on = [...H.players.values()].filter(p => p.on); if (on.length && on.every(p => p.k in H.answers)) hostReveal() } }
}
function renderLobby() {
  const ps = [...H.players.values()];
  $("lobbyList").innerHTML = ps.map(p => `<span class="chip${p.on ? "" : " off"}">${esc(p.n)}</span>`).join("");
  const on = ps.filter(p => p.on).length;
  $("lobbyNote").textContent = on ? (on > 1 ? t("{n} players in. Start when everyone's here.", { n: on }) : t("1 player in. Start when everyone's here.")) : t("Waiting for players…");
  $("hostGo").disabled = !on;
}
$("hostGo").addEventListener("click", hostStart);
$("lobbyExit").addEventListener("click", goHome);
function hostStart() {
  if (!H) { openLobby(); return }
  deck = buildDeck(per);
  if (!deck.length) { show("lobby"); $("lobbyNote").textContent = t("No questions available for that category yet. Exit and pick another category."); return }
  for (const p of H.players.values()) p.s = 0;
  H.rid = Math.random().toString(36).slice(2, 8); idx = 0; hostAsk();
}
function hostAsk() {
  clearTimeout(autoNext); clearInterval(timer);
  H.i = idx; H.answers = {}; H.gains = {}; locked = false; answering = false; cancelStage();
  show("play");
  const hasC = paintQuestion(deck[idx], t("Question {i} of {n}", { i: idx + 1, n: deck.length }), hasClip(deck[idx]) ? t("Eyes on the screen") : t("Answer on your phone"), true);
  renderHostBoard();
  if (hasC) { H.phase = "watch"; hostWrite() } else beginAnswers();
}
function hostBeginAnswer() {
  H.phase = "answer"; H.deadline = Date.now() + T * 1000;
  $("turn").textContent = t("Answer on your phone"); hostAnsweredNote();
  startTimer(null, hostReveal); hostWrite();
}
function hostAnsweredNote() { const on = [...H.players.values()].filter(p => p.on).length; $("result").textContent = t("{a} of {n} answered", { a: Object.keys(H.answers).length, n: on }) }
function hostReveal() {
  if (!H || H.phase !== "answer") return;
  clearInterval(timer); H.phase = "reveal"; answering = false;
  const q = deck[idx];
  for (const p of H.players.values()) { const a = H.answers[p.k]; let g = 0; if (a && a.c === q.a) { g = 100 + Math.round(a.left / T * 100); p.s += g } H.gains[p.k] = { g, r: !!(a && a.c === q.a) } }
  [...$("opts").children].forEach((b, k) => b.classList.add(k === q.a ? "right" : "dim"));
  const right = Object.values(H.gains).filter(x => x.r).length;
  $("result").textContent = t("It's {l}: {a}. {n} got it right.", { l: LET[q.a], a: bare(t(q.o[q.a])), n: right });
  showFact(q); $("pic").classList.add("clear");
  renderHostBoard(true); hostWrite();
  autoAdvance();
}
function hostNext() { clearTimeout(autoNext); idx++; if (idx < deck.length) hostAsk(); else hostEnd() }
function hostEnd() {
  H.phase = "end"; stopVideo(); show("end");
  const r = [...H.players.values()].sort((a, b) => b.s - a.s);
  const tie = r.length > 1 && r[0].s === r[1].s;
  $("winner").textContent = !r.length ? t("Game over") : r.length === 1 ? t("{name} scored {n}", { name: r[0].n, n: r[0].s }) : tie ? t("It's a tie at the top!") : t("{name} takes the Oscar", { name: r[0].n });
  $("podium").innerHTML = r.map((p, i) => `<li><span>${i + 1}. ${esc(p.n)}</span><span class="n">${t("{n} pts", { n: p.s })}</span></li>`).join("");
  renderHostBoard(); hostWrite();
}
function renderHostBoard(rev) {
  if (!H) return; const r = [...H.players.values()].sort((a, b) => b.s - a.s);
  $("board").innerHTML = r.map(p => {
    const g = H.gains[p.k];
    const tag = H.phase === "answer" ? (p.k in H.answers ? '<span class="tick">✓</span> ' : "") : (rev && g ? (g.r ? `<span class="gain">+${g.g}</span> ` : "✗ ") : "");
    return `<div class="score${p.on ? "" : " off"}"><span>${esc(p.n)}</span><span>${tag}${p.s}</span></div>`;
  }).join("") || '<div class="score"><span>No players yet</span><span></span></div>';
}
function buildState() {
  const q = deck[H.i];
  const st = { code: H.code, rid: H.rid, phase: H.phase, i: H.i, total: deck.length, lang: getLang(),
    players: [...H.players.values()].map(p => ({ k: p.k, n: p.n, s: p.s, a: p.k in H.answers, g: (H.gains[p.k] || {}).g || 0, r: !!(H.gains[p.k] || {}).r })) };
  if (q && st.phase === "watch") st.q = { c: q.c }; // nothing to give away while the clip plays
  if (q && st.phase === "read") st.q = { c: q.c, q: q.q, pic: q.img ? 1 : 0 }; // the question, but no answers yet
  if (q && (st.phase === "answer" || st.phase === "reveal")) { st.q = { c: q.c, q: q.q, o: q.o, pic: q.img ? 1 : 0 }; if (st.phase === "reveal") { st.correct = q.a; if (q.fact) st.q.fact = q.fact } }
  return st;
}
function sendState(conn) { if (!H) return; try { conn.send({ t: "state", st: buildState() }) } catch (e) { } }
function hostWrite() { if (!H) return; const st = buildState(); for (const c of H.conns.values()) { try { c.send({ t: "state", st }) } catch (e) { } } }

/* ---------- phone controller ---------- */
let P = null;
$("toJoin").addEventListener("click", () => { show("join"); try { $("jname").value = localStorage.getItem("reelgreek-name") || "" } catch (e) { } $("jname").focus() });
$("joinBack").addEventListener("click", () => show("setup"));
$("jcode").addEventListener("input", e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, "") });
$("joinForm").addEventListener("submit", e => {
  e.preventDefault(); const w = $("joinWarn"); w.classList.add("hide");
  const fail = t => { w.textContent = t; w.classList.remove("hide") };
  const name = $("jname").value.trim().slice(0, 18), code = $("jcode").value.trim().toUpperCase();
  if (!name || code.length !== 4) { fail(t("Enter your name and the 4-letter code on the TV.")); return }
  if (!peerOK()) { fail(t("Couldn't load the connection. Check your internet and reload.")); return }
  try { localStorage.setItem("reelgreek-name", name) } catch (e) { }
  const btn = $("joinBtn"); btn.disabled = true; btn.textContent = t("Joining…");
  phoneConnect(name, code, ok => {
    btn.disabled = false; btn.textContent = t("Join");
    if (!ok) { fail(t("Can't find room {code}. Check the code on the TV, and that the TV is on the lobby screen.", { code })); return }
    $("phCode").textContent = t("Room {code}", { code }); $("phName").textContent = name; show("phone"); renderPhone();
  });
});
function phoneConnect(name, code, done) {
  if (P && P.peer) { try { P.peer.destroy() } catch (e) { } }
  const peer = new window.Peer(peerOpts());
  const keep = P && P.code === code ? P : null;
  P = { name, code, peer, conn: null, st: keep ? keep.st : null, mine: keep ? keep.mine : {}, sig: "", lost: false };
  let settled = false; const settle = ok => { if (!settled) { settled = true; clearTimeout(to); done && done(ok) } };
  const to = setTimeout(() => { settle(false); try { peer.destroy() } catch (e) { } }, 12000);
  peer.on("open", () => {
    const conn = peer.connect(PEERPFX + code.toLowerCase(), { reliable: true });
    P.conn = conn;
    conn.on("open", () => { conn.send({ t: "hello", k: myKey, name }); settle(true) });
    conn.on("data", d => { if (!P || P.conn !== conn || !d || d.t !== "state" || !d.st) return; P.st = d.st; P.lost = false; if (d.st.lang && d.st.lang !== getLang()) { setLang(d.st.lang); P.sig = ""; $("phCode").textContent = t("Room {code}", { code: P.code }) } renderPhone() });
    conn.on("close", () => { if (P && P.conn === conn && (!P.st || P.st.phase !== "closed")) { P.lost = true; P.sig = ""; renderPhone() } });
  });
  peer.on("error", err => { if (err && err.type === "peer-unavailable") { settle(false); try { peer.destroy() } catch (e) { } } else if (!settled) { settle(false) } else if (P) { P.lost = true; P.sig = ""; renderPhone() } });
}
$("phLeave").addEventListener("click", () => {
  if (P) { try { P.conn && P.conn.close() } catch (e) { } try { P.peer.destroy() } catch (e) { } }
  P = null; show("setup");
});
function renderPhone() {
  if (!P) return; const st = P.st, b = $("phBody"), k = myKey;
  const me = st && Array.isArray(st.players) ? st.players.find(p => p.k === k) : null;
  $("phScore").textContent = t("{n} pts", { n: me ? me.s : 0 });
  const msg = (t, s) => `<div class="pmsg">${esc(t)}${s ? `<small>${esc(s)}</small>` : ""}</div>`;
  if (P.lost) { b.innerHTML = msg(t("Lost connection to the TV."), t("Tap Reconnect. Your score is kept.")) + `<button class="start" id="reconn">${esc(t("Reconnect"))}</button>`; P.sig = ""; return }
  if (!st) { b.innerHTML = msg(t("Connecting…"), t("Looking for the game on the TV.")); return }
  if (st.phase === "closed") { b.innerHTML = msg(t("The host closed the game."), t("Tap Leave to join another.")); return }
  if (st.phase === "lobby") { const n = (st.players || []).length; b.innerHTML = msg(t("You're in!"), (n === 1 ? t("Watch the TV. 1 player so far.") : t("Watch the TV. {n} players so far.", { n }))); return }
  if (st.phase === "end") {
    const r = [...st.players].sort((a, c) => c.s - a.s); const pos = r.findIndex(p => p.k === k) + 1;
    b.innerHTML = msg(pos === 1 ? t("You win!") : pos ? t("You finished #{n}", { n: pos }) : t("Game over"), me ? t("{n} points", { n: me.s }) : ""); return;
  }
  const head = `<div class="note" style="margin:10px 0 0">${esc(t("Question {i} of {n}", { i: st.i + 1, n: st.total }))} · ${esc(st.q ? t(st.q.c) : "")}</div>`;
  if (st.phase === "watch") { b.innerHTML = head + msg(t("Watch the clip on the TV…"), t("Your answers will appear here.")); return }
  if (st.phase === "read") { b.innerHTML = head + `<div class="q" style="margin-top:8px">${esc(t(st.q.q))}</div>${st.q.pic ? `<div class="note" style="margin:4px 0 0">${esc(t("Look at the picture on the TV."))}</div>` : ""}` + msg(t("Get ready…"), t("Your answer buttons will appear in a moment.")); P.sig = ""; return }
  const key = st.rid + ":" + st.i, mine = P.mine[key];
  const sig = st.phase + "|" + key + "|" + mine + "|" + (me && me.a);
  if (st.phase === "answer" && P.sig === sig && b.children.length) return;
  P.sig = sig;
  if (st.phase === "answer") {
    if (mine != null) { b.innerHTML = head + `<div class="pgrid2">${st.q.o.map((o, i) => `<button class="pb L${i} ${i === mine ? "pick" : "faded"}" disabled><i>${LET[i]}</i>${esc(t(o))}</button>`).join("")}</div>` + msg(t("Locked in!"), t("Waiting for everyone else.")); return }
    b.innerHTML = head + `<div class="q" style="margin-top:8px">${esc(t(st.q.q))}</div>${st.q.pic ? `<div class="note" style="margin:4px 0 0">${esc(t("Look at the picture on the TV."))}</div>` : ""}<div class="pgrid2">${st.q.o.map((o, i) => `<button class="pb L${i}" data-c="${i}"><i>${LET[i]}</i>${esc(t(o))}</button>`).join("")}</div>`;
    return;
  }
  if (st.phase === "reveal") {
    const c = st.correct, right = me && me.r;
    b.innerHTML = head + `<div class="big">${esc(right ? t("Correct!") : t("Not quite"))}</div>` + msg(right ? t("+{n} points", { n: me.g }) : t("It was {l}: {a}.", { l: LET[c], a: bare(t(st.q.o[c])) }), st.q.fact ? t(st.q.fact) : t("Next question coming up on the TV."));
  }
}
$("phBody").addEventListener("click", e => {
  if (e.target.id === "reconn" && P) { const { name, code } = P; e.target.disabled = true; e.target.textContent = t("Reconnecting…"); phoneConnect(name, code, ok => { if (!ok && P) { P.lost = true; renderPhone() } }); return }
  const btn = e.target.closest(".pb[data-c]"); if (!btn || !P || !P.st || P.st.phase !== "answer" || !P.conn) return;
  const c = +btn.dataset.c, st = P.st; P.mine[st.rid + ":" + st.i] = c;
  try { P.conn.send({ t: "ans", k: myKey, rid: st.rid, i: st.i, c }) } catch (err) { delete P.mine[st.rid + ":" + st.i] }
  renderPhone();
});

/* ---------- language ---------- */
const lp = $("langPick");
lp.innerHTML = LANGS.map(([c, n]) => `<option value="${c}">${n}</option>`).join("");
lp.value = getLang();
lp.addEventListener("change", () => { setLang(lp.value); renderHowto(); applyMode(); updateCount(); if (H) hostWrite() });
applyStatic(); renderHowto();
renderChips(); applyMode(); updateCount();
// Arrived from the lobby QR code: open the join screen with the room code filled in.
{
  const jc = (new URLSearchParams(location.search).get("join") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
  if (jc) { $("toJoin").click(); $("jcode").value = jc; if ($("jname").value) $("joinBtn").focus(); else $("jname").focus() }
}
/* ---------- music on/off ---------- */
const SPK = '<svg viewBox="0 0 24 24" width="1.2em" height="1.2em" aria-hidden="true"><path fill="currentColor" d="M3 9v6h4l5 4V5L7 9H3z"/>';
function paintMute(m) {
  document.querySelectorAll(".mutebtn").forEach(b => {
    b.querySelector(".mi").innerHTML = SPK + (m ? '<path d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' : '<path d="M15.5 8.5a5 5 0 010 7M18.5 5.5a9 9 0 010 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>') + "</svg>";
    b.setAttribute("aria-pressed", m ? "true" : "false"); b.setAttribute("aria-label", m ? t("Turn music on") : t("Mute music"));
  });
}
document.querySelectorAll(".mutebtn").forEach(b => b.addEventListener("click", () => music.toggle()));
music.onChange(paintMute); paintMute(music.isMuted());
window.addEventListener("keydown", e => { if ((e.key === "m" || e.key === "M") && !e.target.closest("input,textarea,select")) music.toggle() });

/* ---------- splash: "Ela mesa!" opens the game (the tap also lets the music start) ---------- */
{
  const sp = document.getElementById("splash"), go = document.getElementById("elaMesa");
  if (sp && go) {
    const enter = () => { sp.classList.add("out"); document.documentElement.classList.remove("splashing"); setTimeout(() => sp.remove(), 500); const f = document.getElementById("toJoin"); if (f) f.focus({ preventScroll: true }) };
    go.addEventListener("click", enter);
    document.addEventListener("keydown", function k(e) { if (!document.getElementById("splash")) { document.removeEventListener("keydown", k); return } if (e.key === "Enter" || e.key === " ") { e.preventDefault(); enter() } });
    go.focus({ preventScroll: true });
  }
}
