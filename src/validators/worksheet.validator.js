const { z } = require('zod');

const worksheetQuerySchema = z.object({
  ageGroup: z.enum(['3-6', '6-9', '9-12', '3-7', '3-12']).optional(),
  difficulty: z.enum(['level_1', 'level_2', 'level_3', 'all_levels']).optional(),
  exerciseCategory: z.enum(['visual_perception', 'pre_writing', 'academic', 'all_skills']).optional(),
  bundleType: z.enum(['one_skill_one_level', 'one_skill_all_levels', 'all_skills_bundle']).optional()
});

const safeOptionalUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => !val || /^https?:\/\//i.test(val) || /^\/(?!\/)/.test(val),
    'الرابط يجب أن يبدأ بـ https:// أو http:// أو /'
  );

const safeRequiredUrlSchema = z
  .string()
  .trim()
  .min(1, 'الرابط مطلوب')
  .refine(
    (val) => /^https?:\/\//i.test(val) || /^\/(?!\/)/.test(val),
    'الرابط يجب أن يبدأ بـ https:// أو http:// أو /'
  );

const adminWorksheetSchema = z.object({
  slug: z.string().trim().min(2),
  title: z.string().trim().min(2),
  titleEn: z.string().trim().default(''),
  description: z.string().trim().default(''),
  ageGroup: z.enum(['3-6', '6-9', '9-12', '3-7', '3-12']),
  difficulty: z.enum(['level_1', 'level_2', 'level_3', 'all_levels']),
  exerciseCategory: z.enum(['visual_perception', 'pre_writing', 'academic', 'all_skills']),
  bundleType: z.enum(['one_skill_one_level', 'one_skill_all_levels', 'all_skills_bundle']),
  skills: z.array(z.string().trim()).default([]),
  previewFileId: z.string().trim().default(''),
  previewUrl: safeRequiredUrlSchema,
  coverImageUrl: safeOptionalUrlSchema.default(''),
  fullDownloadUrl: safeOptionalUrlSchema.default(''),
  price: z.coerce.number().min(0).default(0),
  pageCountLabel: z.string().trim().default('نسخة معاينة'),
  order: z.coerce.number().int().min(1).default(1),
  isActive: z.boolean().default(true)
});

const updateWorksheetSchema = adminWorksheetSchema.partial();

const grantWorksheetSchema = z.object({
  userId: z.string().trim().min(1),
  worksheetId: z.string().trim().min(1),
  amountPaid: z.coerce.number().min(0).default(0)
});

module.exports = {
  worksheetQuerySchema,
  adminWorksheetSchema,
  updateWorksheetSchema,
  grantWorksheetSchema
};
