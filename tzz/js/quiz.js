(function () {
  let activeSession = null;
  let timerInterval = null;

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function startQuiz(questions, options) {
    stopTimer();
    let pool = options.shuffleQuestions ? shuffleArray(questions) : questions.slice();
    if (options.limit > 0 && options.limit < pool.length) {
      pool = pool.slice(0, options.limit);
    }

    const prepared = pool.map((q) => {
      const indexed = q.options.map((text, idx) => ({
        text,
        isCorrect: idx === q.answerIndex
      }));
      const finalOpts = options.shuffleOptions ? shuffleArray(indexed) : indexed;
      return {
        id: q.id,
        question: q.question,
        options: finalOpts.map((o) => o.text),
        correctIndex: finalOpts.findIndex((o) => o.isCorrect),
        selectedIndex: null
      };
    });

    activeSession = {
      subject: options.subject,
      questions: prepared,
      remainingSeconds: options.durationMinutes > 0 ? options.durationMinutes * 60 : null,
      startedAt: Date.now()
    };

    if (activeSession.remainingSeconds !== null && typeof options.onTick === "function") {
      options.onTick(activeSession.remainingSeconds);
      timerInterval = setInterval(() => {
        if (!activeSession) return;
        activeSession.remainingSeconds -= 1;
        options.onTick(activeSession.remainingSeconds);
        if (activeSession.remainingSeconds <= 0) {
          stopTimer();
          if (typeof options.onTimeUp === "function") options.onTimeUp();
        }
      }, 1000);
    }

    return activeSession;
  }

  function selectAnswer(questionIndex, optionIndex) {
    if (!activeSession || !activeSession.questions[questionIndex]) return;
    activeSession.questions[questionIndex].selectedIndex = optionIndex;
  }

  function submitQuiz() {
    stopTimer();
    if (!activeSession) return null;

    let correctCount = 0;
    activeSession.questions.forEach((q) => {
      if (q.selectedIndex === q.correctIndex) correctCount += 1;
    });

    const total = activeSession.questions.length;
    const score10 = total > 0 ? Number(((correctCount / total) * 10).toFixed(2)) : 0;

    const result = {
      subject: activeSession.subject,
      correctCount,
      total,
      score10,
      questions: activeSession.questions,
      finishedAt: new Date().toISOString()
    };

    activeSession = null;
    return result;
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function getSession() {
    return activeSession;
  }

  window.QuizModule = {
    startQuiz,
    selectAnswer,
    submitQuiz,
    stopTimer,
    getSession
  };
})();
