const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path'); // NEW: For file paths

// Import Models
const User = require('./models/User');
const Hospital = require('./models/Hospital');
const Request = require('./models/Request');
const Driver = require('./models/Driver');

const app = express();
app.use(express.json());
app.use(cors());

// --- NEW: SERVE WEBSITE ---
// This tells the server to look in the 'public' folder for the website
app.use(express.static(path.join(__dirname, 'public')));

// --- 1. SETUP REAL-TIME SERVER ---
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" } 
});

io.on('connection', (socket) => {
  console.log('⚡ Connected:', socket.id);

  socket.on('joinDriver', () => {
    socket.join('drivers');
    console.log('🚑 Driver joined Radio Channel');
  });

  socket.on('joinHospital', (hospitalId) => {
    socket.join(hospitalId);
    console.log(`🏥 Hospital ${hospitalId} joined network`);
  });

  socket.on('driver_location', (data) => {
    io.emit('track_driver', data);
  });

  socket.on('disconnect', () => {
    console.log('🔌 Disconnected:', socket.id);
  });
});

// --- 2. DATABASE CONNECTION ---
const username = "admin";
const password = encodeURIComponent("password@123");
const cluster = "ambusos.dbc6qjg.mongodb.net";
const dbname = "ambusos";
const dbLink = `mongodb+srv://${username}:${password}@${cluster}/${dbname}?retryWrites=true&w=majority&appName=AmbuSOS`;

mongoose.connect(dbLink)
  .then(() => console.log('✅ MongoDB Connected'))
  .catch(err => console.error('❌ DB Error:', err));

// --- 3. API ROUTES ---

// Change Home Route to just check status (Optional, since website takes over '/')
app.get('/api/status', (req, res) => res.send('AmbuSOS Server is Live!'));

// ... (KEEP ALL YOUR EXISTING ROUTES BELOW - LOGIN, REQUEST, ETC.) ...
// PASTE THE REST OF YOUR ROUTES HERE (User Login, Driver Login, etc.)
// I am keeping the logic short here, but ensure you keep the routes 
// I gave you in the previous complete index.js. 
// Just ensure you add the app.use(express.static) part at the top.

// === USER LOGIN ===
app.post('/api/login', async (req, res) => {
  const { phone } = req.body;
  if (!phone) return res.status(400).json({ error: "Phone required" });
  try {
    let user = await User.findOne({ phone });
    if (!user) {
      user = new User({ phone });
      await user.save();
    }
    res.json({ success: true, user });
  } catch (err) {
    res.status(500).json({ error: "Server Error" });
  }
});

app.post('/api/driver/login', async (req, res) => {
  const { phone, name, dob, gender } = req.body;
  if (!phone) return res.status(400).json({ error: "Phone required" });
  try {
    let driver = await Driver.findOne({ phone });
    if (!driver) {
      driver = new Driver({ phone, name: name || "Unknown", dob: dob || "N/A", gender: gender || "Other" });
      await driver.save();
    }
    res.json({ success: true, driver });
  } catch (err) {
    res.status(500).json({ error: "Server Error" });
  }
});

app.post('/api/hospital/login', async (req, res) => {
  const { phone, name, address, lat, lng } = req.body;
  if (!phone) return res.status(400).json({ error: "Phone required" });
  try {
    let hospital = await Hospital.findOne({ phone });
    if (!hospital) {
      hospital = new Hospital({ phone, name: name || "Hospital", address: address || "", location: { type: 'Point', coordinates: [lng || 0, lat || 0] } });
      await hospital.save();
    }
    res.json({ success: true, hospital });
  } catch (err) {
    res.status(500).json({ error: "Server Error" });
  }
});

app.get('/api/hospitals', async (req, res) => {
  try {
    const hospitals = await Hospital.find();
    res.json(hospitals);
  } catch (err) {
    res.status(500).json({ error: "Error" });
  }
});

app.post('/api/request', async (req, res) => {
  const { patientId, hospitalId, location } = req.body;
  try {
    const newRequest = new Request({ patientId, hospitalId, status: 'PENDING' });
    await newRequest.save();
    io.to('drivers').emit('new_request', { requestId: newRequest._id, hospitalId, location, message: "🚨 New SOS!" });
    io.to(hospitalId).emit('hospital_alert', { requestId: newRequest._id, message: "🚨 INCOMING PATIENT!" });
    res.json({ success: true, request: newRequest });
  } catch (err) {
    res.status(500).json({ error: "Error" });
  }
});

app.post('/api/request/accept', async (req, res) => {
  const { requestId, driverId } = req.body;
  try {
    await Request.findByIdAndUpdate(requestId, { status: 'ACCEPTED' });
    const driver = await Driver.findById(driverId);
    io.emit('ride_accepted', { requestId, driverId, driverName: driver ? driver.name : "Driver", driverPhone: driver ? driver.phone : "", message: "🚑 Driver Accepted!" });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Error" });
  }
});

app.post('/api/request/complete', async (req, res) => {
  const { requestId } = req.body;
  try {
    await Request.findByIdAndUpdate(requestId, { status: 'COMPLETED' });
    io.emit('ride_completed', { requestId, message: "✅ Ride Completed" });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Error" });
  }
});

app.get('/api/reset-hospitals', async (req, res) => {
  try { await Hospital.deleteMany({}); res.send("✅ Wiped."); } catch (err) { res.send("Error."); }
});

// --- START SERVER (CLOUD READY) ---
// Render gives us a PORT in process.env.PORT. We must use it.
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 AmbuSOS Server running on Port ${PORT}`);
});