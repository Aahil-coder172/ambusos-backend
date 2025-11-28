const mongoose = require('mongoose');

const driverSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true },
  
  // New Fields
  name: { type: String, required: true },
  dob: { type: String, required: true }, // Format: DD/MM/YYYY
  gender: { type: String, enum: ['Male', 'Female', 'Other'], required: true },
  
  isAvailable: { type: Boolean, default: false },
  location: {
    type: { type: String, default: 'Point' },
    coordinates: { type: [Number], default: [0, 0] }
  }
});

driverSchema.index({ location: '2dsphere' });
module.exports = mongoose.model('Driver', driverSchema);