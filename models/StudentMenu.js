const mongoose = require('mongoose');

const studentMenuSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true, trim: true, maxlength: 80 },
  name: { type: String, required: true, trim: true, maxlength: 80 },
  nameHi: { type: String, trim: true, default: '', maxlength: 80 },
  path: { type: String, trim: true, default: '', maxlength: 200 },
  icon: { type: String, trim: true, default: 'chevron_right', maxlength: 60 },
  parentKey: { type: String, trim: true, default: '', maxlength: 80 },
  sortOrder: { type: Number, default: 0 },
  visible: { type: Boolean, default: true },
  studentTypes: {
    type: [{ type: String, enum: ['fresh', 'pre', 'mains', 'combo'] }],
    default: () => ['fresh', 'pre', 'mains', 'combo']
  },
  queryParams: { type: Object, default: {} },
  expandKind: {
    type: String,
    trim: true,
    default: '',
    enum: ['', 'optional_mentorship', 'optional_series', 'essay', 'qualifying']
  }
}, { timestamps: true });

studentMenuSchema.index({ parentKey: 1, sortOrder: 1 });

module.exports = mongoose.model('StudentMenu', studentMenuSchema);
