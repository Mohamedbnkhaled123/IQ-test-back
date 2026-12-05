const { z } = require('zod');

const safeCoverUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => !val || /^https?:\/\//i.test(val) || /^\/(?!\/)/.test(val),
    'رابط صورة الغلاف يجب أن يبدأ بـ https:// أو http:// أو /'
  );

const adminCourseSchema = z.object({
  slug: z.string().trim().optional().default(''),
  title: z.string().trim().min(2, 'عنوان الكورس مطلوب'),
  description: z.string().trim().optional().default(''),
  coverImageUrl: safeCoverUrlSchema.optional().default(''),
  price: z.coerce.number().min(0, 'السعر يجب أن يكون صفر أو أكبر').default(0),
  order: z.coerce.number().int().min(1).default(1),
  isActive: z.boolean().default(true)
});

const updateCourseSchema = adminCourseSchema.partial();

const adminLectureSchema = z.object({
  title: z.string().trim().min(2, 'عنوان المحاضرة مطلوب'),
  description: z.string().trim().optional().default(''),
  youtubeUrl: z.string().trim().min(5, 'رابط فيديو يوتيوب مطلوب'),
  durationLabel: z.string().trim().optional().default(''),
  order: z.coerce.number().int().min(1).default(1),
  isFree: z.boolean().default(false),
  isActive: z.boolean().default(true)
});

const updateLectureSchema = adminLectureSchema.partial();

const grantCourseSchema = z.object({
  courseId: z.string().trim().min(1, 'يرجى اختيار الكورس'),
  nomineeName: z.string().trim().optional().default(''),
  nomineePhone: z.string().trim().min(8, 'رقم التليفون غير صالح'),
  amountPaid: z.coerce.number().min(0).default(0)
});

const toggleCoursesVisibilitySchema = z.object({
  visible: z.boolean()
});

module.exports = {
  adminCourseSchema,
  updateCourseSchema,
  adminLectureSchema,
  updateLectureSchema,
  grantCourseSchema,
  toggleCoursesVisibilitySchema
};
