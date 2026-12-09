const {
  normalizeDigits,
  normalizeArabicText,
  normalizeArabicFuzzy,
  normalizeArabicToken,
  levenshteinDistance,
  isValidInputConstraint
} = require('../../utils/normalize.util');

const ARABIC_STOPWORDS = new Set([
  'في', 'من', 'علي', 'الي', 'عن', 'هو', 'هي', 'ان', 'كان', 'كانت',
  'لانه', 'لان', 'انه', 'انها', 'الدي', 'اللي', 'التي', 'هدا',
  'هده', 'مع', 'عند', 'بها', 'فيها', 'لما', 'وقت', 'اتنا', 'خلال',
  'بداخل', 'داخل', 'و', 'او', 'تم', 'قد', 'هنا', 'كانوا'
]);

const NEGATION_TOKENS = new Set(['لم', 'لا', 'غير', 'ليس', 'مش', 'بدون', 'ما']);

function extractDigitSignature(value) {
  const normalized = normalizeDigits(value);
  if (/[\p{L}]/u.test(normalized)) {
    return null;
  }
  const digits = normalized.replace(/\D/g, '');
  if (digits.length !== 10 || new Set(digits.split('')).size !== 10) {
    return null;
  }
  return digits.split('').sort().join('');
}

function tokenizeForFuzzyMatch(value) {
  const fuzzy = normalizeArabicFuzzy(value);
  if (!fuzzy) {
    return { tokens: [], hasNegation: false };
  }
  const rawParts = fuzzy.split(' ').filter(Boolean);
  let hasNegation = false;
  const tokens = [];
  for (const part of rawParts) {
    if (ARABIC_STOPWORDS.has(part)) {
      continue;
    }
    const normalized = normalizeArabicToken(part);
    if (!normalized) continue;
    if (NEGATION_TOKENS.has(part) || NEGATION_TOKENS.has(normalized)) {
      hasNegation = true;
      continue;
    }
    if (ARABIC_STOPWORDS.has(normalized)) {
      continue;
    }
    tokens.push(normalized);
  }
  return { tokens, hasNegation };
}

function tokensMatch(inputTok, acceptedTok) {
  if (inputTok === acceptedTok) return true;
  if (/^\d+$/.test(inputTok) || /^\d+$/.test(acceptedTok)) {
    return false;
  }
  const minLen = Math.min(inputTok.length, acceptedTok.length);
  if (
    minLen >= 3 &&
    (inputTok + 'ه' === acceptedTok ||
      acceptedTok + 'ه' === inputTok ||
      inputTok + 'ا' === acceptedTok ||
      acceptedTok + 'ا' === inputTok)
  ) {
    return true;
  }
  if (minLen >= 4 && levenshteinDistance(inputTok, acceptedTok) <= 1) {
    return true;
  }
  return false;
}

function matchesTokenPhrase(inputInfo, acceptedInfo) {
  if (acceptedInfo.tokens.length === 0 || inputInfo.tokens.length === 0) {
    return false;
  }
  if (inputInfo.hasNegation !== acceptedInfo.hasNegation) {
    return false;
  }
  const maxAllowed = acceptedInfo.tokens.length === 1 ? 3 : acceptedInfo.tokens.length + 5;
  if (inputInfo.tokens.length > maxAllowed) {
    return false;
  }
  return acceptedInfo.tokens.every((accTok) =>
    inputInfo.tokens.some((inTok) => tokensMatch(inTok, accTok))
  );
}

function matchesAcceptedText(rawAnswer, acceptedAnswer) {
  if (normalizeArabicText(acceptedAnswer) === normalizeArabicText(rawAnswer)) {
    return true;
  }
  const fuzzyInput = normalizeArabicFuzzy(rawAnswer);
  const fuzzyAccepted = normalizeArabicFuzzy(acceptedAnswer);
  if (fuzzyInput && fuzzyInput === fuzzyAccepted) {
    return true;
  }
  const inputSig = extractDigitSignature(rawAnswer);
  const acceptedSig = extractDigitSignature(acceptedAnswer);
  if (inputSig && acceptedSig && inputSig === acceptedSig) {
    return true;
  }
  const inputInfo = tokenizeForFuzzyMatch(rawAnswer);
  const acceptedInfo = tokenizeForFuzzyMatch(acceptedAnswer);
  return matchesTokenPhrase(inputInfo, acceptedInfo);
}

function gradeText(question, submission) {
  const rawAnswer = String(submission?.answer ?? '').trim();
  if (!rawAnswer || !isValidInputConstraint(rawAnswer, question.inputConstraint)) {
    return { isCorrect: false, earnedPoints: 0 };
  }
  const accepted = Array.isArray(question.acceptedAnswers) ? question.acceptedAnswers : [];
  if (question.inputConstraint === 'numbers_only') {
    const compactInput = normalizeDigits(rawAnswer).replace(/\s+/g, '');
    const isCorrect = accepted.some(
      (ans) => normalizeDigits(ans).replace(/\s+/g, '') === compactInput
    );
    return { isCorrect, earnedPoints: isCorrect ? Number(question.points) || 0 : 0 };
  }
  const isCorrect = accepted.some((ans) => matchesAcceptedText(rawAnswer, ans));
  const earnedPoints = isCorrect ? Number(question.points) || 0 : 0;
  return { isCorrect, earnedPoints };
}

module.exports = { grade: gradeText };
