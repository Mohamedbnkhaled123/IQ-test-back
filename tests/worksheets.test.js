process.env.NODE_ENV = 'test';

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { toPublicWorksheetDTO } = require('../src/utils/sanitizer.util');
const { WORKSHEET_CATALOG } = require('../src/seed/seed-worksheets');
const { getWorksheetDownload } = require('../src/services/worksheet.service');

describe('Worksheets Library & Security', () => {
  it('seeds all 21 worksheets/bundles covering all age groups and categories', () => {
    assert.equal(WORKSHEET_CATALOG.length, 21);
    const categories = new Set(WORKSHEET_CATALOG.map((w) => w.exerciseCategory));
    assert.equal(categories.has('visual_perception'), true);
    assert.equal(categories.has('pre_writing'), true);
    assert.equal(categories.has('academic'), true);
    assert.equal(categories.has('all_skills'), true);
  });

  it('strips fullDownloadUrl from public worksheet DTOs', () => {
    const dto = toPublicWorksheetDTO({
      _id: 'w1',
      slug: 'maze',
      title: 'المتاهات',
      titleEn: 'Maze',
      description: 'desc',
      ageGroup: '3-12',
      difficulty: 'all_levels',
      exerciseCategory: 'visual_perception',
      bundleType: 'one_skill_all_levels',
      skills: ['المتاهات'],
      previewFileId: 'fid',
      previewUrl: 'https://drive.google.com/file/d/fid/preview',
      coverImageUrl: 'https://drive.google.com/thumbnail?id=fid&sz=w600',
      fullDownloadUrl: 'https://private-bucket.example/secret-full-maze.pdf',
      price: 100,
      pageCountLabel: 'معاينة',
      order: 1
    });
    assert.equal('fullDownloadUrl' in dto, false);
    assert.equal(dto.hasFullFile, true);
    assert.equal(dto.price, 100);
  });

  it('rejects worksheet download with 402 when no WorksheetGrant exists and returns URL when granted', async () => {
    const user = { _id: 'u1' };
    const sheet = { _id: 'w1', title: 'Maze', fullDownloadUrl: 'https://private/maze-full.pdf' };
    const MockWorksheet = { findById: async () => sheet };
    const NoGrant = { findOne: async () => null };
    const WithGrant = { findOne: async () => ({ _id: 'g1', status: 'available' }) };

    await assert.rejects(
      () => getWorksheetDownload(user, 'w1', { Worksheet: MockWorksheet, WorksheetGrant: NoGrant }),
      (err) => err.statusCode === 402 && err.code === 'PAYMENT_REQUIRED'
    );

    const allowed = await getWorksheetDownload(user, 'w1', { Worksheet: MockWorksheet, WorksheetGrant: WithGrant });
    assert.equal(allowed.downloadUrl, 'https://private/maze-full.pdf');
  });
});
