const Worksheet = require('../models/worksheet.model');

const drivePreview = (id) => `https://drive.google.com/file/d/${id}/preview`;
const driveThumb = (id) => `https://drive.google.com/thumbnail?id=${id}&sz=w600`;

function makeSheet(item) {
  return {
    previewUrl: drivePreview(item.previewFileId),
    coverImageUrl: driveThumb(item.previewFileId),
    fullDownloadUrl: '',
    price: 0,
    pageCountLabel: 'نسخة معاينة (Scrap)',
    isActive: true,
    ...item
  };
}

const WORKSHEET_CATALOG = [
  makeSheet({
    order: 1,
    slug: 'all-skills-level-1',
    title: 'باقة كل المهارات — المستوى الأول',
    titleEn: 'All Skills Level 1 (3–6 Years)',
    description: 'الكتاب المجمّع لتنمية كل مهارات سن 3–6 سنوات بالإضافة إلى شيت تأسيس ما قبل الكتابة.',
    ageGroup: '3-6',
    difficulty: 'level_1',
    exerciseCategory: 'all_skills',
    bundleType: 'all_skills_bundle',
    skills: ['الإدراك البصري', 'المتاهات', 'الأشكال المخفية', 'البحث عن الكلمات', 'ما قبل الكتابة'],
    previewFileId: '1Imo3cdVNxphG4tvUn2dCGs8Jctf2iM3a',
    pageCountLabel: 'باقة مجمّعة • المستوى 1'
  }),
  makeSheet({
    order: 2,
    slug: 'all-skills-level-2',
    title: 'باقة كل المهارات — المستوى الثاني',
    titleEn: 'All Skills Level 2 (6–9 Years)',
    description: 'الكتاب المجمّع لتنمية كل المهارات المعرفية والأكاديمية للأطفال من 6 إلى 9 سنوات.',
    ageGroup: '6-9',
    difficulty: 'level_2',
    exerciseCategory: 'all_skills',
    bundleType: 'all_skills_bundle',
    skills: ['الإدراك البصري', 'المتاهات', 'البحث عن الكلمات', 'الأشكال المخفية', 'التفكير المكاني'],
    previewFileId: '1sldXg4tDSoyXq21JOL7uux2phYE4H8_U',
    pageCountLabel: 'باقة مجمّعة • المستوى 2'
  }),
  makeSheet({
    order: 3,
    slug: 'all-skills-level-3',
    title: 'باقة كل المهارات — المستوى الثالث',
    titleEn: 'All Skills Level 3 (9–12 Years)',
    description: 'الكتاب المجمّع المتقدم لسن 9–12 سنة بالإضافة إلى شيت تعليم التوقيع والكتابة المتقدمة.',
    ageGroup: '9-12',
    difficulty: 'level_3',
    exerciseCategory: 'all_skills',
    bundleType: 'all_skills_bundle',
    skills: ['الإدراك البصري المتقدم', 'المتاهات', 'البحث عن الكلمات', 'الإمضاءات'],
    previewFileId: '1uefisnYPLq_h58RFiyto9XA8fA5VECuj',
    pageCountLabel: 'باقة مجمّعة • المستوى 3'
  }),
  makeSheet({
    order: 4,
    slug: 'visual-perception',
    title: 'الإدراك البصري',
    titleEn: 'Visual Perception',
    description: 'تمارين المطابقة والظلال والأشكال البصرية المتدرجة عبر المستويات الثلاثة.',
    ageGroup: '3-12',
    difficulty: 'all_levels',
    exerciseCategory: 'visual_perception',
    bundleType: 'one_skill_all_levels',
    skills: ['الإدراك البصري', 'مطابقة الألوان والظلال'],
    previewFileId: '1OVHdyYPblRzb81mPEQRK7RNeYSemedds'
  }),
  makeSheet({
    order: 5,
    slug: 'spatial-visual-perception',
    title: 'الإدراك البصري المكاني',
    titleEn: 'Spatial Visual Perception',
    description: 'تنمية الإدراك المكاني والتناظر والعلاقات الهندسية عبر 3 مستويات.',
    ageGroup: '3-12',
    difficulty: 'all_levels',
    exerciseCategory: 'visual_perception',
    bundleType: 'one_skill_all_levels',
    skills: ['الإدراك المكاني', 'التفكير الهندسي'],
    previewFileId: '1WVeyuL-dqrs4bvfohctHYRJJtMYJdUg3'
  }),
  makeSheet({
    order: 6,
    slug: 'visual-scanning',
    title: 'المسح والانتباه البصري',
    titleEn: 'Visual Scanning',
    description: 'تطوير سرعة الملاحظة والمسح البصري المنظم وتتبع العناصر.',
    ageGroup: '3-12',
    difficulty: 'all_levels',
    exerciseCategory: 'visual_perception',
    bundleType: 'one_skill_all_levels',
    skills: ['المسح البصري', 'الانتباه الانتقائي'],
    previewFileId: '1E9wgDHsboHMnjYoDDoM0WlVp-y-NCiuV'
  }),
  makeSheet({
    order: 7,
    slug: 'find-difference',
    title: 'أوجد الاختلافات',
    titleEn: 'Find Difference',
    description: 'تحديات بصرية لاكتشاف الفروق الدقيقة بين الصور وتقوية التركيز.',
    ageGroup: '3-12',
    difficulty: 'all_levels',
    exerciseCategory: 'visual_perception',
    bundleType: 'one_skill_all_levels',
    skills: ['الانتباه للتفاصيل', 'المقارنة البصرية'],
    previewFileId: '1HrixQy6hpGGtG054rQyMEY6S3nOAKkrS'
  }),
  makeSheet({
    order: 8,
    slug: 'hidden-shapes',
    title: 'الأشكال المخفية',
    titleEn: 'Hidden Shapes',
    description: 'استخراج الأشكال المتداخلة والمخفية لتقوية التمييز البصري بين الشكل والأرضية.',
    ageGroup: '3-12',
    difficulty: 'all_levels',
    exerciseCategory: 'visual_perception',
    bundleType: 'one_skill_all_levels',
    skills: ['تمييز الشكل والأرضية', 'التركيز البصري'],
    previewFileId: '1WkwR1TV6T9zK4mQu8qrFDM3rx3l5UDGi'
  }),
  makeSheet({
    order: 9,
    slug: 'maze',
    title: 'المتاهات والتخطيط الحركي',
    titleEn: 'Maze',
    description: 'متاهات متدرجة الصعوبة لتنمية التخطيط البصري وحل المشكلات.',
    ageGroup: '3-12',
    difficulty: 'all_levels',
    exerciseCategory: 'visual_perception',
    bundleType: 'one_skill_all_levels',
    skills: ['المتاهات', 'التخطيط البصري'],
    previewFileId: '1u9MWJwJaWd3xozEjYag80La9iaBttgfu'
  }),
  makeSheet({
    order: 10,
    slug: 'brain-gym',
    title: 'تمارين تنشيط الدماغ',
    titleEn: 'Brain Gym',
    description: 'تمارين التآزر العصبي والحركي وتنشيط فصّي الدماغ.',
    ageGroup: '6-9',
    difficulty: 'level_2',
    exerciseCategory: 'visual_perception',
    bundleType: 'one_skill_one_level',
    skills: ['تمارين الدماغ', 'التآزر الثنائي'],
    previewFileId: '1JXYWFNq2c_4_gvtlBye-Tq0v0020dCT3'
  }),
  makeSheet({
    order: 11,
    slug: 'pre-writing-skills',
    title: 'مهارات ما قبل الكتابة',
    titleEn: 'Pre-Writing Skills',
    description: 'تأسيس مسكة القلم والتحكم الحركي الدقيق للأطفال من 3 إلى 6 سنوات.',
    ageGroup: '3-6',
    difficulty: 'level_1',
    exerciseCategory: 'pre_writing',
    bundleType: 'one_skill_one_level',
    skills: ['ما قبل الكتابة', 'التآزر البصري الحركي'],
    previewFileId: '1BfOXCuGWf09Gsl26olWeodEXM1wSEOIL'
  }),
  makeSheet({
    order: 12,
    slug: 'coloring',
    title: 'التلوين والتآزر البصري',
    titleEn: 'Coloring',
    description: 'أنشطة تلوين موجهة للالتزام بالحدود وتقوية عضلات اليد الدقيقة.',
    ageGroup: '3-6',
    difficulty: 'level_1',
    exerciseCategory: 'pre_writing',
    bundleType: 'one_skill_one_level',
    skills: ['التلوين', 'المهارات الحركية الدقيقة'],
    previewFileId: '1joBoP8sm72aknYQk0qdhSAhO2kS9uvhu'
  }),
  makeSheet({
    order: 13,
    slug: 'tracing-lines',
    title: 'تتبع الخطوط والمسارات',
    titleEn: 'Tracing Lines',
    description: 'تمارين السير على الخطوط المستقيمة والمنحنية والمتعرجة.',
    ageGroup: '3-6',
    difficulty: 'level_1',
    exerciseCategory: 'pre_writing',
    bundleType: 'one_skill_one_level',
    skills: ['تتبع الخطوط', 'التحكم الحركي'],
    previewFileId: '10hcUlgxAOWpIS4_0WC1l5ustaMNdM2mS'
  }),
  makeSheet({
    order: 14,
    slug: 'tracing-shapes',
    title: 'تتبع ورسم الأشكال الهندسية',
    titleEn: 'Tracing Shapes',
    description: 'تعلّم رسم الأشكال الهندسية الأساسية بالتدرج من التتبع إلى الرسم الحر.',
    ageGroup: '3-6',
    difficulty: 'level_1',
    exerciseCategory: 'pre_writing',
    bundleType: 'one_skill_one_level',
    skills: ['رسم الأشكال', 'التآزر البصري'],
    previewFileId: '1FbnMPZo2s5thFItLECYU0Ynl9RAGII8M'
  }),
  makeSheet({
    order: 15,
    slug: 'dot-2-dot',
    title: 'توصيل النقاط بالتسلسل',
    titleEn: 'Dot 2 Dot',
    description: 'توصيل النقاط المرتبة لبناء التسلسل الرقمي والأبجدي وتقوية التحكم بالقلم.',
    ageGroup: '3-6',
    difficulty: 'level_1',
    exerciseCategory: 'pre_writing',
    bundleType: 'one_skill_one_level',
    skills: ['توصيل النقاط', 'التسلسل'],
    previewFileId: '17TrdUgzUqMKMFjGHwdvA_69A25BmmM8m'
  }),
  makeSheet({
    order: 16,
    slug: 'signature',
    title: 'تعليم التوقيع والخط المتصل',
    titleEn: 'Signature',
    description: 'تدريبات متقدمة للتحكم في الانسيابية والخط الشخصي لسن 9–12 سنة.',
    ageGroup: '9-12',
    difficulty: 'level_3',
    exerciseCategory: 'pre_writing',
    bundleType: 'one_skill_one_level',
    skills: ['الإمضاءات', 'المرونة الحركية'],
    previewFileId: '1t5e-PsselOaV7gLbuY5Di2aBzb1z-D0I'
  }),
  makeSheet({
    order: 17,
    slug: 'arabic-skills',
    title: 'تنمية مهارات اللغة العربية',
    titleEn: 'Arabic Literacy (3–7 Years)',
    description: 'طريقة رسم الحروف، قراءة وكتابة الحروف الأبجدية، والتحليل والتوليف الصوتي والكتابي.',
    ageGroup: '3-7',
    difficulty: 'level_1',
    exerciseCategory: 'academic',
    bundleType: 'one_skill_one_level',
    skills: ['اللغة العربية', 'التحليل الصوتي', 'القراءة والكتابة'],
    previewFileId: '1BwKbp-gl9ob7WYxyP8O-4YpJ0R2NxzKO'
  }),
  makeSheet({
    order: 18,
    slug: 'english-skills',
    title: 'تأسيس اللغة الإنجليزية',
    titleEn: 'English Skills',
    description: 'تمارين متدرجة للحروف والكلمات والقراءة الأساسية باللغة الإنجليزية.',
    ageGroup: '3-12',
    difficulty: 'all_levels',
    exerciseCategory: 'academic',
    bundleType: 'one_skill_all_levels',
    skills: ['اللغة الإنجليزية', 'الحروف والكلمات'],
    previewFileId: '1pcZPBJb-k4Uoyz3Q9wUtnsTJIvEoP6Cx'
  }),
  makeSheet({
    order: 19,
    slug: 'math-skills',
    title: 'الحساب والمهارات الرياضية',
    titleEn: 'Math',
    description: 'تطوير العد والعمليات الحسابية والتفكير الرياضي عبر 3 مستويات.',
    ageGroup: '3-12',
    difficulty: 'all_levels',
    exerciseCategory: 'academic',
    bundleType: 'one_skill_all_levels',
    skills: ['الحساب', 'العمليات الذهنية'],
    previewFileId: '1knbykzsGuxxeyDpRvx0KnqaE1C5CfxeL'
  }),
  makeSheet({
    order: 20,
    slug: 'word-search',
    title: 'البحث عن الكلمات',
    titleEn: 'Word Search',
    description: 'ألغاز البحث عن الكلمات لرفع الحصيلة اللغوية والانتباه البصري.',
    ageGroup: '6-9',
    difficulty: 'all_levels',
    exerciseCategory: 'academic',
    bundleType: 'one_skill_all_levels',
    skills: ['البحث عن الكلمات', 'المسح اللغوي'],
    previewFileId: '1B8qr8qO3-kEpEgfBtqh3dCvlyeH-tXb4'
  }),
  makeSheet({
    order: 21,
    slug: 'find-letters-numbers',
    title: 'البحث عن الحروف والأرقام',
    titleEn: 'Find Letters & Numbers',
    description: 'تمارين استخراج الحروف والأرقام المستهدفة من بين الرموز المتشابهة.',
    ageGroup: '3-12',
    difficulty: 'all_levels',
    exerciseCategory: 'academic',
    bundleType: 'one_skill_all_levels',
    skills: ['الحروف والأرقام', 'التمييز البصري'],
    previewFileId: '13HarbhRYo0OQuu76SDbv2PxNUvk9blzc'
  })
];

async function seedWorksheets() {
  for (const item of WORKSHEET_CATALOG) {
    await Worksheet.findOneAndUpdate(
      { slug: item.slug },
      { $setOnInsert: item },
      { upsert: true, new: true }
    );
  }
  return WORKSHEET_CATALOG.length;
}

module.exports = { WORKSHEET_CATALOG, seedWorksheets };
