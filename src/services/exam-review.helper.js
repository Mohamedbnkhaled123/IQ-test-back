function formatUserAnswer(entry, question) {
  const raw = entry?.answer;
  if (entry?.questionType === 'mcq') {
    if (!raw) return 'لم يتم الاختيار';
    const opt = (question?.options || []).find((o) => String(o.key) === String(raw));
    return opt ? opt.label : String(raw);
  }
  if (entry?.questionType === 'memory_grid') {
    return raw === null || raw === undefined || raw === ''
      ? 'لم يتم الاختيار'
      : `المربع رقم ${Number(raw) + 1}`;
  }
  if (entry?.questionType === 'canvas_connect') {
    return raw === true || raw === 'true' || raw === 'solved'
      ? 'تم التوصيل بنجاح'
      : 'لم يكتمل التوصيل';
  }
  const text = String(raw ?? '').trim();
  return text || 'لم يُجب (انتهى الوقت)';
}

function formatExpectedAnswer(question) {
  if (!question) return '—';
  if (question.questionType === 'mcq') {
    const correct = (question.options || []).find((o) => Boolean(o.isCorrect));
    return correct ? correct.label : '—';
  }
  if (question.questionType === 'memory_grid') {
    const idx = question.gridConfig?.correctCellIndex;
    return idx === null || idx === undefined ? '—' : `المربع رقم ${Number(idx) + 1}`;
  }
  if (question.questionType === 'canvas_connect') {
    return 'توصيل جميع الألوان بدون تقاطع';
  }
  const accepted = Array.isArray(question.acceptedAnswers) ? question.acceptedAnswers.filter(Boolean) : [];
  return accepted.length ? accepted.slice(0, 4).join(' / ') : '—';
}

function buildTemporaryAnswerBreakdown(gradedAnswers, questions) {
  if (process.env.HIDE_RESULT_REVIEW === 'true') {
    return [];
  }
  const questionMap = new Map((questions || []).map((q) => [String(q._id), q]));
  const items = [];
  for (const entry of gradedAnswers || []) {
    if (entry.section < 1 || entry.section > 3 || entry.questionType === 'memory_preview') {
      continue;
    }
    const q = questionMap.get(String(entry.questionId));
    items.push({
      questionId: String(entry.questionId),
      section: entry.section,
      sectionTitle: q?.sectionTitle || `القسم ${entry.section}`,
      order: q?.order || items.length + 1,
      prompt: q?.prompt || 'سؤال الاختبار',
      questionType: entry.questionType,
      userAnswer: formatUserAnswer(entry, q),
      expectedAnswer: formatExpectedAnswer(q),
      isCorrect: Boolean(entry.isCorrect),
      earnedPoints: Number(entry.earnedPoints) || 0,
      maxPoints: Number(q?.points) || 0
    });
  }
  return items.sort((a, b) => a.section - b.section || a.order - b.order);
}

module.exports = { buildTemporaryAnswerBreakdown };
