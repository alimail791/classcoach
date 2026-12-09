// Printable A4 PDFs of question papers, for selling on TestMandi as teaching
// resources (routes/network.js: one teacher paper; routes/library.js: subject
// bundles from the free library). English (Latin script) only: the bundled
// DejaVu Sans font covers maths symbols, subscripts and Greek, but pdfkit
// can't lay out Indian scripts properly, so those papers are not offered.
const path = require('path');
const PDFDocument = require('pdfkit');

const FONT = path.join(__dirname, '..', 'assets', 'fonts', 'DejaVuSans.ttf');
const BOLD = path.join(__dirname, '..', 'assets', 'fonts', 'DejaVuSans-Bold.ttf');
const INK = '#111111';
const MUTED = '#555555';

// True when the text is (almost) all Latin script, i.e. safe to print.
function printable(text) {
  const letters = String(text).match(/\p{L}/gu) || [];
  if (!letters.length) return true;
  const latin = String(text).match(/[\p{Script=Latin}\p{Script=Greek}]/gu) || [];
  return latin.length / letters.length >= 0.97;
}
const sectionsText = (sections) => sections.flatMap((s) => s.questions.map((q) => `${q.text} ${(q.options || []).join(' ')} ${q.answer || ''}`)).join(' ');

function newDoc(meta) {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 50, bottom: 60, left: 50, right: 50 }, bufferPages: true, info: { Title: meta.title, Author: meta.author || 'ClassCoach' } });
  doc.registerFont('body', FONT);
  doc.registerFont('bold', BOLD);
  doc.font('body').fillColor(INK);
  return doc;
}

const W = (doc) => doc.page.width - doc.page.margins.left - doc.page.margins.right;

// One question paper (header + sections), then optionally its answer key on a new page.
function writePaper(doc, { heading, header, sections }, { answerKey = true } = {}) {
  const left = doc.page.margins.left;
  doc.font('bold').fontSize(15).text(heading, { align: 'center' });
  doc.font('body').fontSize(11).fillColor(MUTED).text([header.className && `Class ${header.className}`, header.subject].filter(Boolean).join(' · '), { align: 'center' });
  doc.fillColor(INK);
  const total = sections.reduce((a, s) => a + s.marks * s.questions.length, 0);
  const dur = Number(header.duration) || 60;
  const time = dur >= 60 && dur % 30 === 0 ? `${dur / 60} hour${dur === 60 ? '' : 's'}` : `${dur} minutes`;
  doc.moveDown(0.5);
  const y = doc.y;
  doc.font('bold').fontSize(10.5).text(`Time: ${time}`, left, y);
  doc.text(`Max. marks: ${total}`, left, y, { width: W(doc), align: 'right' });
  doc.moveTo(left, doc.y + 4).lineTo(left + W(doc), doc.y + 4).lineWidth(1).stroke();
  doc.moveDown(0.8);
  const ins = String(header.instructions || '').split('\n').map((s) => s.trim()).filter(Boolean);
  if (ins.length) {
    doc.font('bold').fontSize(10).text('General instructions:');
    doc.font('body').fontSize(10);
    ins.forEach((l, i) => doc.text(`${i + 1}. ${l}`, { indent: 10 }));
    doc.moveDown(0.6);
  }
  let n = 0;
  sections.forEach((sec) => {
    if (doc.y > doc.page.height - 180) doc.addPage();
    doc.moveDown(0.4);
    doc.font('bold').fontSize(11.5).text(`Section ${sec.key}: ${sec.title} (${sec.questions.length} × ${sec.marks} = ${sec.questions.length * sec.marks} marks)`, left, doc.y, { width: W(doc), align: 'center' });
    doc.moveDown(0.4);
    sec.questions.forEach((q) => {
      n += 1;
      if (doc.y > doc.page.height - 140) doc.addPage();
      const qy = doc.y;
      doc.font('bold').fontSize(11).text(`${n}.`, left, qy, { width: 24 });
      doc.font('body').fontSize(11).text(q.text, left + 26, qy, { width: W(doc) - 26 - 34 });
      const afterText = doc.y;
      doc.fontSize(9.5).fillColor(MUTED).text(`[${sec.marks}]`, left + W(doc) - 30, qy, { width: 30, align: 'right' });
      doc.y = afterText;
      doc.fillColor(INK).fontSize(10.5);
      if (sec.type === 'mcq') {
        const colW = (W(doc) - 26) / 2;
        for (let i = 0; i < q.options.length; i += 2) {
          const oy = doc.y + 2;
          doc.text(`(${'abcd'[i]}) ${q.options[i]}`, left + 26, oy, { width: colW - 10 });
          const h1 = doc.y;
          if (q.options[i + 1] !== undefined) doc.text(`(${'abcd'[i + 1]}) ${q.options[i + 1]}`, left + 26 + colW, oy, { width: colW - 10 });
          doc.y = Math.max(h1, doc.y);
        }
      }
      doc.x = left;
      doc.moveDown(0.5);
    });
  });
  doc.moveDown(0.5).font('bold').fontSize(10).text('— End of question paper —', left, doc.y, { width: W(doc), align: 'center' });

  if (!answerKey) return;
  doc.addPage();
  doc.font('bold').fontSize(14).text(`Answer key: ${heading}`, { align: 'center' });
  doc.moveDown(0.6);
  n = 0;
  sections.forEach((sec) => {
    doc.font('bold').fontSize(11.5).text(`Section ${sec.key}`, left);
    doc.font('body').fontSize(10.5);
    sec.questions.forEach((q) => {
      n += 1;
      if (doc.y > doc.page.height - 100) doc.addPage();
      const text = sec.type === 'mcq' ? `(${'abcd'[q.correct]}) ${q.options[q.correct]}` : `Marking points: ${q.answer || 'As per the textbook.'}`;
      doc.text(`${n}. ${text}`, left, doc.y, { width: W(doc), indent: 0 });
      doc.moveDown(0.25);
    });
    doc.moveDown(0.4);
  });
}

function writeMcqBank(doc, heading, questions) {
  const left = doc.page.margins.left;
  doc.font('bold').fontSize(15).text(heading, { align: 'center' });
  doc.moveDown(0.6);
  questions.forEach((q, i) => {
    if (doc.y > doc.page.height - 140) doc.addPage();
    const qy = doc.y;
    doc.font('bold').fontSize(11).text(`${i + 1}.`, left, qy, { width: 24 });
    doc.font('body').fontSize(11).text(q.text, left + 26, qy, { width: W(doc) - 26 });
    doc.fontSize(10.5);
    q.options.forEach((o, k) => doc.text(`(${'abcd'[k]}) ${o}`, left + 26, doc.y + 1, { width: W(doc) - 26 }));
    doc.x = left;
    doc.moveDown(0.5);
  });
  doc.addPage();
  doc.font('bold').fontSize(14).text(`Answers: ${heading}`, { align: 'center' });
  doc.moveDown(0.6).font('body').fontSize(10.5);
  questions.forEach((q, i) => {
    if (doc.y > doc.page.height - 100) doc.addPage();
    doc.text(`${i + 1}. (${'abcd'[q.correct]}) ${q.options[q.correct]}${q.explanation ? ` — ${q.explanation}` : ''}`, left, doc.y, { width: W(doc) });
    doc.moveDown(0.25);
  });
}

function writeWorksheet(doc, heading, w) {
  const left = doc.page.margins.left;
  const order = w.matchOrder || w.match.map((_, i) => i);
  doc.font('bold').fontSize(15).text(heading, { align: 'center' });
  doc.moveDown(0.3).font('body').fontSize(10.5).text('Name: ______________________   Class: ______   Date: __________', { align: 'center' });
  let n = 0;
  const part = (title, items, line) => {
    doc.moveDown(0.6).font('bold').fontSize(11.5).text(title, left);
    doc.font('body').fontSize(10.5);
    items.forEach((x) => {
      n += 1;
      if (doc.y > doc.page.height - 100) doc.addPage();
      doc.text(`${n}. ${line(x)}`, left, doc.y, { width: W(doc) });
      doc.moveDown(0.3);
    });
  };
  part('A. Fill in the blanks', w.fill, (x) => x.q);
  part('B. Write True or False', w.tf, (x) => `${x.q}   ________`);
  doc.moveDown(0.6).font('bold').fontSize(11.5).text('C. Match the following', left);
  doc.font('body').fontSize(10.5);
  w.match.forEach((x, i) => {
    const y = doc.y;
    doc.text(`${i + 1}. ${x.left}`, left, y, { width: W(doc) / 2 - 10 });
    const h = doc.y;
    doc.text(`(${'abcdefgh'[i]}) ${w.match[order[i]].right}`, left + W(doc) / 2, y, { width: W(doc) / 2 });
    doc.y = Math.max(h, doc.y) + 3;
  });
  part('D. Answer in one word or one line', w.oneword, (x) => x.q);
  part('E. Short answer questions', w.short, (x) => x.q);
  doc.addPage();
  doc.font('bold').fontSize(14).text(`Answers: ${heading}`, { align: 'center' });
  doc.moveDown(0.6).font('body').fontSize(10.5);
  let k = 0;
  w.fill.forEach((x) => doc.text(`${++k}. ${x.a}`));
  w.tf.forEach((x) => doc.text(`${++k}. ${x.a ? 'True' : 'False'}${!x.a && x.fix ? ` (${x.fix})` : ''}`));
  doc.text(`Match: ${w.match.map((x, i) => `${i + 1} → (${'abcdefgh'[order.indexOf(i)]})`).join(', ')}`);
  w.oneword.forEach((x) => doc.text(`${++k}. ${x.a}`));
  w.short.forEach((x) => doc.text(`${++k}. ${x.a}`, { width: W(doc) }));
}

function coverPage(doc, { title, subtitle, contents, note }) {
  doc.moveDown(6);
  doc.font('bold').fontSize(24).text(title, { align: 'center' });
  if (subtitle) doc.moveDown(0.5).font('body').fontSize(13).fillColor(MUTED).text(subtitle, { align: 'center' });
  doc.fillColor(INK);
  if (contents && contents.length) {
    doc.moveDown(2).font('bold').fontSize(13).text('Contents');
    doc.font('body').fontSize(11);
    contents.forEach((c) => doc.text(`•  ${c}`, { indent: 10 }));
  }
  if (note) doc.moveDown(1.5).fontSize(10).fillColor(MUTED).text(note);
  doc.fillColor(INK);
}

async function finish(doc, footer) {
  const chunks = [];
  doc.on('data', (c) => chunks.push(c));
  const done = new Promise((resolve, reject) => {
    doc.on('end', resolve);
    doc.on('error', reject);
  });
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const bottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;
    doc.font('body').fontSize(8.5).fillColor('#888888').text(`${footer}   ·   Page ${i + 1} of ${range.count}`, doc.page.margins.left, doc.page.height - 35, { width: W(doc), align: 'center', lineBreak: false });
    doc.page.margins.bottom = bottom;
  }
  const pages = range.count;
  doc.end();
  await done;
  return { pdf: Buffer.concat(chunks), pages };
}

// A single teacher paper: question paper + answer key.
async function paperPdf({ title, header, sections, footer }) {
  const doc = newDoc({ title });
  writePaper(doc, { heading: title, header, sections });
  return finish(doc, footer || 'Made with ClassCoach · classcoach.in');
}

// A subject bundle from the library: cover, then per chapter its paper (+ key),
// MCQ bank (+ answers) and worksheet (+ answers), each starting on a new page.
async function bundlePdf({ title, subtitle, chapters, footer, note }) {
  const doc = newDoc({ title });
  const contents = chapters.map((c) => `${c.label}: ${[c.paper && 'question paper', c.mcq && `${c.mcq.questions.length} MCQs`, c.worksheet && 'worksheet'].filter(Boolean).join(', ')} (with answers)`);
  coverPage(doc, { title, subtitle, contents, note });
  chapters.forEach((c) => {
    if (c.paper) {
      doc.addPage();
      writePaper(doc, { heading: c.label, header: c.paper.header, sections: c.paper.sections });
    }
    if (c.mcq) {
      doc.addPage();
      writeMcqBank(doc, `${c.label}: MCQs`, c.mcq.questions);
    }
    if (c.worksheet) {
      doc.addPage();
      writeWorksheet(doc, `${c.label}: Worksheet`, c.worksheet);
    }
  });
  return finish(doc, footer || 'ClassCoach · classcoach.in');
}

module.exports = { printable, sectionsText, paperPdf, bundlePdf };
