const { slotDateTime } = require('./istTime');

const getTestSeriesEndTime = series => {
  const slots = Array.isArray(series?.testDates) ? series.testDates : [];
  if (!slots.length) return null;

  const endTimes = slots.map(slot =>
    slotDateTime(slot).getTime() + Number(slot.duration) * 60_000
  );
  const endTime = Math.max(...endTimes);
  return Number.isFinite(endTime) ? new Date(endTime) : null;
};

const shouldCompleteTestSeries = (series, now = new Date()) => {
  if (series?.status !== 'live' || !series.isActive) return false;
  const endTime = getTestSeriesEndTime(series);
  return endTime !== null && endTime <= now;
};

module.exports = { getTestSeriesEndTime, shouldCompleteTestSeries };
