(function () {
  function reply(promptText, contextData) {
    const query = promptText.trim().toLowerCase();
    const questions = (contextData && contextData.questions) || [];

    const matched = questions.filter(
      (q) =>
        q.question.toLowerCase().includes(query) ||
        q.options.some((opt) => opt.toLowerCase().includes(query))
    );

    if (matched.length > 0) {
      const top = matched.slice(0, 3);
      return top
        .map((item, i) => {
          const ansLetter = String.fromCharCode(65 + item.answerIndex);
          const ansText = item.options[item.answerIndex] || "";
          return `${i + 1}. ${item.question}\n-> Đáp án đúng: ${ansLetter}. ${ansText}`;
        })
        .join("\n\n");
    }

    if (query.includes("công thức") || query.includes("điểm")) {
      return "Hệ thống tính điểm theo thang 10: Điểm = (Số câu đúng / Tổng số câu) × 10.";
    }

    if (query.includes("định dạng") || query.includes("nhập file")) {
      return "Bạn có thể nhập câu hỏi từ tệp .txt, .csv, .json hoặc .html. Với tệp .txt, đặt dấu * trước đáp án đúng (ví dụ: *A. Nội dung).";
    }

    return "Chưa tìm thấy câu hỏi trùng khớp từ khóa này trong ngân hàng đề. Hãy thử nhập một cụm từ ngắn có trong đề bài.";
  }

  window.AIAssistantModule = {
    reply
  };
})();
