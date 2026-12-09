const ARABIC_INDIC_MAP = {
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4',
  '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4',
  '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9'
};

function normalizeDigits(value) {
  return String(value ?? '').replace(/[٠-٩۰-۹]/g, (ch) => ARABIC_INDIC_MAP[ch] || ch);
}

function normalizeArabicText(value) {
  return normalizeDigits(value)
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function normalizeArabicFuzzy(value) {
  return normalizeDigits(value)
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ذ/g, 'د')
    .replace(/ظ/g, 'ض')
    .replace(/ث/g, 'ت')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function normalizeArabicToken(token) {
  let t = String(token || '').trim();
  if (!t || /^\d+$/.test(t)) {
    return t;
  }
  if (/^(وب|و|ب|ف|ل)ال/.test(t) && t.length > 5) {
    t = t.replace(/^(وب|و|ب|ف|ل)ال/, '');
  } else if (t.startsWith('ال') && t.length >= 4) {
    t = t.slice(2);
  }
  if (t.endsWith('ء') && t.length >= 4) {
    t = t.slice(0, -1);
  }
  return t;
}

function levenshteinDistance(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  if (s1 === s2) return 0;
  if (!s1.length) return s2.length;
  if (!s2.length) return s1.length;

  let prev = Array.from({ length: s2.length + 1 }, (_, i) => i);
  for (let i = 1; i <= s1.length; i += 1) {
    const curr = [i];
    for (let j = 1; j <= s2.length; j += 1) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[s2.length];
}

function normalizePhone(phone) {
  let digits = normalizeDigits(phone).replace(/\D/g, '');
  if (digits.startsWith('00200') && digits.length === 15) {
    digits = digits.slice(4);
  } else if (digits.startsWith('0020') && digits.length === 14) {
    digits = `0${digits.slice(4)}`;
  } else if (digits.startsWith('200') && digits.length === 13) {
    digits = digits.slice(2);
  } else if (digits.startsWith('20') && digits.length === 12) {
    digits = `0${digits.slice(2)}`;
  } else if (digits.startsWith('1') && digits.length === 10) {
    digits = `0${digits}`;
  }
  return digits;
}

function calculateAge(dateOfBirth, referenceDate = new Date()) {
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) {
    return 0;
  }
  let age = referenceDate.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = referenceDate.getUTCMonth() - dob.getUTCMonth();
  const dayDiff = referenceDate.getUTCDate() - dob.getUTCDate();
  if (monthDiff < 0 || (monthDiff === 0 && dayDiff < 0)) {
    age -= 1;
  }
  return Math.max(0, age);
}

function calculateNextAttemptPrice(completedAttemptsCount, baseExamPrice, retakeMultiplier) {
  const parsedBase = Number(baseExamPrice);
  const parsedMult = Number(retakeMultiplier);
  if (!Number.isFinite(parsedBase) || parsedBase < 0) {
    throw new Error('Invalid baseExamPrice configuration');
  }
  if (!Number.isFinite(parsedMult) || parsedMult < 1) {
    throw new Error('Invalid retakeMultiplier configuration');
  }
  return Number(completedAttemptsCount) >= 1 ? parsedBase * parsedMult : parsedBase;
}

function isValidInputConstraint(value, constraint = 'any') {
  const raw = String(value ?? '').trim();
  if (!raw || constraint === 'any') {
    return true;
  }
  const normalized = normalizeDigits(raw);
  if (constraint === 'numbers_only') {
    return /^\d+$/.test(normalized.replace(/\s+/g, ''));
  }
  if (constraint === 'letters_only') {
    return !/\d/.test(normalized);
  }
  return true;
}

module.exports = {
  normalizeDigits,
  normalizeArabicText,
  normalizeArabicFuzzy,
  normalizeArabicToken,
  levenshteinDistance,
  normalizePhone,
  calculateAge,
  calculateNextAttemptPrice,
  isValidInputConstraint
};
