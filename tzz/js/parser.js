(function () {
  function generateId() {
    return "q_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function normalizeQuestion(raw) {
    if (!raw || !raw.question || !Array.isArray(raw.options) || raw.options.length < 2) {
      return null;
    }
    const options = raw.options.map((o) => String(o).trim()).filter(Boolean);
    if (options.length < 2) return null;
    let answerIndex = Number.isInteger(raw.answerIndex) ? raw.answerIndex : 0;
    if (answerIndex < 0 || answerIndex >= options.length) answerIndex = 0;

    return {
      id: raw.id || generateId(),
      subject: raw.subject || "Chung",
      question: String(raw.question).trim(),
      options,
      answerIndex
    };
  }

  function parseTextQuiz(text, subject) {
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    const results = [];
    let currentQ = null;
    let options = [];
    let answerIndex = 0;

    const flush = () => {
      if (currentQ && options.length >= 2) {
        results.push(
          normalizeQuestion({
            subject,
            question: currentQ,
            options,
            answerIndex
          })
        );
      }
      currentQ = null;
      options = [];
      answerIndex = 0;
    };

    const optRegex = /^(\*?)\s*([A-Da-d])[\.\)\:]\s*(.+)$/;
    const ansLineRegex = /^(?:Đáp án|Answer|ĐA)\s*[:\-]\s*([A-Da-d])/i;

    for (const line of lines) {
      const ansMatch = line.match(ansLineRegex);
      if (ansMatch && currentQ) {
        const idx = ansMatch[1].toUpperCase().charCodeAt(0) - 65;
        if (idx >= 0 && idx < options.length) answerIndex = idx;
        continue;
      }

      const optMatch = line.match(optRegex);
      if (optMatch && currentQ) {
        const isCorrect = optMatch[1] === "*";
        const optText = optMatch[3].trim();
        if (isCorrect) {
          answerIndex = options.length;
        }
        options.push(optText);
      } else {
        if (currentQ && options.length >= 2) {
          flush();
        }
        const cleanedQ = line.replace(/^(?:Câu\s*\d+|\d+)[\.\)\:]\s*/i, "");
        if (!currentQ) {
          currentQ = cleanedQ;
        } else {
          currentQ += " " + cleanedQ;
        }
      }
    }
    flush();
    return results.filter(Boolean);
  }

  function parseCSVQuiz(text, subject) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim());
    const results = [];
    for (let i = 0; i < lines.length; i++) {
      const cols = lines[i].split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
      if (cols.length < 6) continue;
      if (i === 0 && /question|câu hỏi/i.test(cols[0])) continue;
      const ansLetter = cols[5].toUpperCase();
      const answerIndex = Math.max(0, Math.min(3, ansLetter.charCodeAt(0) - 65));
      const item = normalizeQuestion({
        subject,
        question: cols[0],
        options: [cols[1], cols[2], cols[3], cols[4]],
        answerIndex
      });
      if (item) results.push(item);
    }
    return results;
  }

  function parseJSONQuiz(text, subject) {
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed) ? parsed : parsed.questions || [];
    return list
      .map((item) =>
        normalizeQuestion({
          subject: item.subject || subject,
          question: item.question,
          options: item.options,
          answerIndex: item.answerIndex
        })
      )
      .filter(Boolean);
  }

  function parseHTMLQuiz(htmlString, subject) {
    const doc = new DOMParser().parseFromString(htmlString, "text/html");
    const blocks = doc.querySelectorAll(".question-item, .quiz-question, article, li");
    const results = [];

    if (blocks.length > 0) {
      blocks.forEach((block) => {
        const titleEl = block.querySelector("h3, h4, p, .q-title");
        const optEls = block.querySelectorAll("label, .option, li");
        if (titleEl && optEls.length >= 2) {
          const options = [];
          let answerIndex = 0;
          optEls.forEach((el, idx) => {
            const raw = el.textContent.trim();
            const isCorrect =
              el.hasAttribute("data-correct") ||
              el.classList.contains("correct") ||
              raw.startsWith("*");
            if (isCorrect) answerIndex = idx;
            options.push(raw.replace(/^\*\s*/, "").replace(/^[A-Da-d][\.\)]\s*/, ""));
          });
          const q = normalizeQuestion({
            subject,
            question: titleEl.textContent.replace(/^(?:Câu\s*\d+|\d+)[\.\)\:]\s*/i, ""),
            options,
            answerIndex
          });
          if (q) results.push(q);
        }
      });
    }

    if (results.length > 0) return results;
    return parseTextQuiz(doc.body ? doc.body.innerText : htmlString, subject);
  }

  function parseAny(rawContent, fileName, subject) {
    const lower = (fileName || "").toLowerCase();
    const trimmed = rawContent.trim();
    if (!trimmed) return [];

    if (lower.endsWith(".json") || trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try {
        return parseJSONQuiz(trimmed, subject);
      } catch (e) {
        return [];
      }
    }
    if (lower.endsWith(".csv")) {
      return parseCSVQuiz(trimmed, subject);
    }
    if (lower.endsWith(".html") || lower.endsWith(".htm") || /<html|<body|<div|<p/i.test(trimmed)) {
      return parseHTMLQuiz(trimmed, subject);
    }
    return parseTextQuiz(trimmed, subject);
  }

  function exportToHTML(questions) {
    const itemsHtml = questions
      .map((q, idx) => {
        const opts = q.options
          .map((o, i) => {
            const prefix = i === q.answerIndex ? "*" : "";
            const letter = String.fromCharCode(65 + i);
            return `      <div class="option${i === q.answerIndex ? " correct" : ""}">${prefix}${letter}. ${o}</div>`;
          })
          .join("\n");
        return `  <div class="question-item">\n    <p class="q-title">Câu ${idx + 1}: ${q.question}</p>\n${opts}\n  </div>`;
      })
      .join("\n");

    return `<!DOCTYPE html>
<html lang="vi">
<head><meta charset="UTF-8"><title>Ngân hàng câu hỏi QuizMaster VN</title></head>
<body>
${itemsHtml}
</body>
</html>`;
  }

  window.ParserModule = {
    parseAny,
    parseTextQuiz,
    parseCSVQuiz,
    parseJSONQuiz,
    parseHTMLQuiz,
    exportToHTML
  };
})();
