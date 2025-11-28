const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  phone: { 
    type: String, 
    required: true, 
    unique: true 
  },
  name: { 
    type: String, 
    default: "New User" 
  },
  location: {
    type: { 
      type: String, 
      enum: ['Point'], // It MUST be a Point
      default: 'Point' 
    },
    coordinates: {
      type: [Number],
      default: [0, 0] // <--- THE FIX: Default to [0, 0] so MongoDB doesn't crash
    }
  },
  createdAt: { 
    type: Date, 
    default: Date.now 
  }
});

// Create a geospatial index
userSchema.index({ location: '2dsphere' });

module.exports = mongoose.model('User', userSchema);