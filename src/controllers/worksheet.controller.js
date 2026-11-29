const worksheetService = require('../services/worksheet.service');
const { asyncHandler } = require('../utils/async-handler');

const listPublic = asyncHandler(async (req, res) => {
  const data = await worksheetService.listPublicWorksheets(req.query);
  res.json({ success: true, data });
});

const listMyGrants = asyncHandler(async (req, res) => {
  const data = await worksheetService.listMyWorksheetGrants(req.user);
  res.json({ success: true, data });
});

const purchase = asyncHandler(async (req, res) => {
  const data = await worksheetService.purchaseWorksheet(req.user, req.params.id, req.file);
  res.status(201).json({ success: true, data });
});

const download = asyncHandler(async (req, res) => {
  const data = await worksheetService.getWorksheetDownload(req.user, req.params.id);
  res.json({ success: true, data });
});

module.exports = { listPublic, listMyGrants, purchase, download };
