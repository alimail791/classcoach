// Daily library quiz Short (1080x1920): three MCQs from a chapter of the free
// question paper library on classcoach.in, each with a 5-second countdown and
// the answer reveal, then "full paper + answer key free". Aimed at teachers
// ("can your class get 3/3?") and shareable with students.
// Data comes from GET /api/library/short on classcoach.in (routes/library.js).
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { writeMusic } from "./music.mjs";

const FPS = 30;
const INTRO = 3.5, Q = 8, THINK = 5.5, CTA = 4.5;

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

export function quizTimes(n) {
  const qStart = Array.from({ length: n }, (_, i) => INTRO + i * Q);
  return { qStart, reveal: qStart.map((t) => t + THINK), cta: INTRO + n * Q, duration: INTRO + n * Q + CTA };
}

function pageHtml(it) {
  const T = quizTimes(it.questions.length);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Karla:wght@500;600;700;800&family=Newsreader:opsz,wght@6..72,500;6..72,600&display=block" rel="stylesheet">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 1080px; height: 1920px; overflow: hidden; }
  body { font-family: Karla, "Noto Sans", "DejaVu Sans", sans-serif; color: #211C15; background: #F6F2EA; }
  .serif { font-family: Newsreader, Georgia, "DejaVu Serif", serif; }
  .scene { position: absolute; inset: 0; padding: 230px 140px 420px 80px; display: none; flex-direction: column; justify-content: center; }
  .top { position: absolute; top: 90px; left: 80px; right: 140px; display: flex; align-items: center; gap: 22px; z-index: 5; }
  .mark { flex: 0 0 auto; width: 78px; height: 78px; border-radius: 50%; background: #B4501C; color: #FBF6EE; display: grid; place-items: center; font-size: 44px; font-weight: 600; }
  .brand { font-size: 50px; font-weight: 600; }
  .pill { margin-left: auto; background: #F5E6D3; color: #8C3C13; font-weight: 700; font-size: 30px; padding: 12px 24px; border-radius: 999px; white-space: nowrap; }
  .progress { position: absolute; top: 0; left: 0; height: 12px; background: #B4501C; z-index: 6; }
  #intro .k { font-size: 46px; font-weight: 700; color: #8C3C13; text-transform: uppercase; letter-spacing: 2px; }
  #intro h1 { margin-top: 24px; font-size: 96px; line-height: 1.06; font-weight: 600; letter-spacing: -1px; text-wrap: balance; }
  #intro .sub { margin-top: 40px; font-size: 56px; font-weight: 600; color: #B4501C; }
  .qn { font-size: 40px; font-weight: 800; color: #8C3C13; letter-spacing: 2px; text-transform: uppercase; display: flex; justify-content: space-between; align-items: center; }
  .timer { width: 110px; height: 110px; border-radius: 50%; background: #211C15; color: #FBF6EE; display: grid; place-items: center; font-size: 60px; font-weight: 800; }
  .qt { margin-top: 26px; font-size: 62px; line-height: 1.2; font-weight: 600; }
  .opts { margin-top: 40px; display: flex; flex-direction: column; gap: 22px; }
  .opt { display: flex; align-items: center; gap: 26px; background: #fff; border: 4px solid #E5DBC9; border-radius: 28px; padding: 26px 30px; font-size: 48px; font-weight: 600; line-height: 1.15; }
  .opt .l { flex: 0 0 76px; height: 76px; border-radius: 50%; background: #F5E6D3; color: #8C3C13; display: grid; place-items: center; font-weight: 800; }
  .opt.right { background: #15803D; border-color: #15803D; color: #fff; }
  .opt.right .l { background: #fff; color: #15803D; }
  .opt.dim { opacity: .35; }
  #cta { background: #211C15; color: #FBF6EE; align-items: center; text-align: center; padding-left: 100px; padding-right: 100px; }
  #cta .big { font-size: 88px; font-weight: 600; line-height: 1.1; text-wrap: balance; }
  #cta .url { margin-top: 44px; font-size: 64px; font-weight: 700; color: #E07A3F; }
  #cta .sub { margin-top: 30px; font-size: 44px; line-height: 1.35; opacity: .9; }
</style></head><body>
<div class="progress" id="bar"></div>
<div class="top" id="top"><div class="mark serif">C</div><div class="brand serif">ClassCoach</div><div class="pill">Class ${esc(it.cls)} ${esc(it.subject)}</div></div>
<section class="scene" id="intro">
  <div class="k">Chapter quiz</div>
  <h1 class="serif" id="introT">${esc(it.chLabel)}</h1>
  <div class="sub">Can your class get ${it.questions.length}/${it.questions.length}?</div>
</section>
${it.questions.map((q, i) => `<section class="scene" id="q${i}">
  <div class="qn"><span>Question ${i + 1} of ${it.questions.length}</span><span class="timer" id="t${i}">5</span></div>
  <div class="qt serif" id="qt${i}">${esc(q.text)}</div>
  <div class="opts">${q.options.map((o, k) => `<div class="opt" id="o${i}_${k}"><span class="l">${"ABCD"[k]}</span><span class="ot">${esc(o)}</span></div>`).join("")}</div>
</section>`).join("")}
<section class="scene" id="cta">
  <div class="mark serif" style="width:140px;height:140px;font-size:80px;margin-bottom:40px">C</div>
  <div class="big serif">Full ${esc(it.chapter)} paper + answer key, free</div>
  <div class="url">classcoach.in</div>
  <div class="sub">Free chapter-wise question papers,<br>MCQs &amp; worksheets · Class 6–12</div>
</section>
<script>
  const T = ${JSON.stringify(T)}, Q = ${JSON.stringify(it.questions.map((q) => q.correct))};
  const $ = (id) => document.getElementById(id);
  const ease = (x) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 3);
  const enter = (el, t, s, d = 0.45, dy = 60) => { const k = ease((t - s) / d); el.style.opacity = k; el.style.transform = "translateY(" + (1 - k) * dy + "px)"; };
  const ids = ["intro", ...Q.map((_, i) => "q" + i), "cta"];
  function fitQ(i) {
    const sc = $("q" + i); sc.style.display = "flex";
    let f = 62, o = 48;
    const set = () => { $("qt" + i).style.fontSize = f + "px"; sc.querySelectorAll(".opt").forEach((e) => e.style.fontSize = o + "px"); };
    set();
    while (sc.scrollHeight > sc.clientHeight + 1 && f > 38) { f -= 3; o = Math.max(32, o - 2); set(); }
    sc.style.display = "none";
  }
  window.layout = () => {
    Q.forEach((_, i) => fitQ(i));
    const sc = $("intro"); sc.style.display = "flex"; let f = 96;
    while (sc.scrollHeight > sc.clientHeight + 1 && f > 56) { f -= 3; $("introT").style.fontSize = f + "px"; }
    sc.style.display = "none";
  };
  window.renderAt = (t) => {
    let cur = "intro";
    T.qStart.forEach((s, i) => { if (t >= s) cur = "q" + i; });
    if (t >= T.cta) cur = "cta";
    ids.forEach((id) => ($(id).style.display = id === cur ? "flex" : "none"));
    $("bar").style.width = (100 * t / T.duration) + "%";
    $("top").style.display = cur === "cta" ? "none" : "flex";
    if (cur === "intro") enter($("introT"), t, 0.05, 0.5, 80);
    if (cur[0] === "q") {
      const i = Number(cur.slice(1)), s = T.qStart[i], r = T.reveal[i];
      enter($("qt" + i), t, s + 0.05, 0.4, 50);
      for (let k = 0; k < 4; k++) {
        const el = $("o" + i + "_" + k); if (!el) continue;
        enter(el, t, s + 0.35 + k * 0.15, 0.35, 50);
        el.classList.toggle("right", t >= r && k === Q[i]);
        el.classList.toggle("dim", t >= r && k !== Q[i]);
        if (t >= r && k !== Q[i]) el.style.opacity = "0.35";
      }
      const left = Math.ceil(r - t - 0.5);
      $("t" + i).textContent = t >= r ? "✓" : String(Math.max(1, Math.min(5, left)));
      $("t" + i).style.background = t >= r ? "#15803D" : "#211C15";
    }
  };
</script></body></html>`;
}

export async function renderQuiz(browser, item, outFile, variant = 0) {
  const T = quizTimes(item.questions.length);
  const dir = await mkdtemp(path.join(tmpdir(), "quiz-"));
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    await page.setContent(pageHtml(item), { waitUntil: "networkidle", timeout: 30000 }).catch(() => {});
    await page.evaluate(() => document.fonts && document.fonts.ready);
    await page.evaluate(() => window.layout());
    const frames = Math.round(T.duration * FPS);
    for (let i = 0; i < frames; i++) {
      await page.evaluate((x) => window.renderAt(x), i / FPS);
      await page.screenshot({ path: path.join(dir, `f${String(i).padStart(5, "0")}.jpg`), type: "jpeg", quality: 88 });
    }
    await page.close();
    const musicFile = path.join(dir, "music.wav");
    await writeMusic(musicFile, { duration: T.duration, beatFrom: INTRO, variant, pops: [...T.qStart, T.cta], chimeAt: T.reveal[T.reveal.length - 1] });
    execFileSync("ffmpeg", [
      "-y", "-loglevel", "error",
      "-framerate", String(FPS), "-i", path.join(dir, "f%05d.jpg"), "-i", musicFile,
      "-vf", "format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
      "-c:a", "aac", "-b:a", "128k", "-t", String(T.duration), "-movflags", "+faststart", outFile,
    ]);
    return outFile;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export function quizYoutubeMeta(it, utm) {
  const title = `Class ${it.cls} ${it.subject} Quiz: ${it.chapter} | Can you get ${it.questions.length}/${it.questions.length}? #shorts`.slice(0, 100);
  const description = [
    `${it.questions.length} quick MCQs from Class ${it.cls} ${it.subject}, ${it.chLabel}. Answer before the timer ends!`,
    "",
    ...it.questions.map((q, i) => `Q${i + 1}. ${q.text}\nAnswer: (${"abcd"[q.correct]}) ${q.options[q.correct]}${q.explanation ? ` — ${q.explanation}` : ""}`),
    "",
    `Teachers: the full ${it.chapter} question paper with answer key is free to print or give as an online test:`,
    `${it.paperUrl}?${utm}`,
    `More MCQs on this chapter: ${it.mcqUrl}?${utm}`,
    "",
    "Free chapter-wise question papers, MCQs and worksheets for Class 6–12 on ClassCoach.",
    "",
    `#Class${it.cls} #${it.subject.replace(/\s+/g, "")} #MCQ #Quiz #CBSE #Teachers #ClassCoach`,
  ].join("\n").replace(/</g, "＜").replace(/>/g, "＞").slice(0, 5000);
  const tags = [`class ${it.cls} ${it.subject.toLowerCase()}`, `${it.chapter.toLowerCase()} mcq`, "mcq quiz", "cbse", "question paper", "class " + it.cls, "ClassCoach"]
    .filter((t, i, a) => t.length <= 30 && a.indexOf(t) === i);
  return { title, description, tags };
}
