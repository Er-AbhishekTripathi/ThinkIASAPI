const TestSeries = require('../models/TestSeries');
const { shouldCompleteTestSeries } = require('../utils/testSeriesSchedule');

async function closeExpiredTestSeries(kind) {
  const filter = { status: 'live', isActive: true };
  if (kind) filter.kind = kind;

  const activeSeries = await TestSeries.find(filter).select('_id status isActive testDates');
  const now = new Date();
  const expiredIds = activeSeries
    .filter(item => shouldCompleteTestSeries(item, now))
    .map(item => item._id);
  if (!expiredIds.length) return 0;

  const result = await TestSeries.updateMany(
    { _id: { $in: expiredIds }, status: 'live', isActive: true },
    { $set: { status: 'completed', isActive: false } }
  );
  return result.modifiedCount;
}

module.exports = { closeExpiredTestSeries };
