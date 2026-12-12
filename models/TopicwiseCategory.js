const mongoose = require('mongoose');

const topicwiseCategorySchema = new mongoose.Schema({
  key: {
    type: String,
    required: true,
    unique: true,
    trim: true,
    lowercase: true
  },
  name: {
    type: String,
    required: [true, 'Section name is required'],
    trim: true,
    maxlength: 80
  },
  nameHi: {
    type: String,
    trim: true,
    maxlength: 80,
    default: ''
  },
  group: {
    type: String,
    enum: ['prelims', 'mains'],
    required: true,
    default: 'prelims'
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  }
}, {
  timestamps: true
});

topicwiseCategorySchema.index({ group: 1, name: 1 });

module.exports = mongoose.model('TopicwiseCategory', topicwiseCategorySchema);
