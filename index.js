const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path'); // Required for the website

// Import Models
const User = require('./models/User');
const Hospital = require('./models/Hospital');
const Request = require('./models/Request');
const Driver = require('./models/Driver');

const app = express();
app.use(express.json());
app.use(cors());

// --- 1. SERVE WEBSITE (The Fix) ---
// This tells the server to share the files in the 'public' folder
app.use(express.static(path.join(__dirname, 'public')));

// --- 2. SETUP REAL-TIME SERVER ---
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: "*" } // Allow connections from any mobile app or website
});

io.on('connection', (socket) => {
  console.log('⚡ Connected:', socket.id);

  // Drivers join a special "room"
  socket.on('joinDriver', () => {
    socket.join('drivers');
    console.log('🚑 Driver joined Radio Channel');
  });

  // Hospitals join a room named after their ID
  socket.on('joinHospital', (hospitalId) => {
    socket.join(hospitalId);
    console.log(`🏥 Hospital ${hospitalId} joined network`);
  });

  // Live Tracking Relay
  socket.on('driver_location', (data) => {
    io.emit('track_driver', data);
  });

  socket.on('disconnect', () => {
    console.log('🔌 Disconnected:', socket.id);
  });
});

// --- 3. DATABASE CONNECTION ---
const username = "admin";
const password = encodeURIComponent("password@123");
const cluster = "ambusos.dbc6qjg.mongodb.net";
const dbname = "ambusos";
const dbLink = `mongodb+srv://${username}:${password}@${cluster}/${dbname}?retryWrites=true&w=majority&appName=AmbuSOS`;

mongoose.connect(dbLink)
  .then(() => console.log('✅ MongoDB Connected'))
  .catch(err => console.error('❌ DB Error:', err));

// --- 4. API ROUTES ---

// === HOMEPAGE ROUTE (Website Logic) ===
app.get('/', (req, res) => {
  // Try to send the website file
  const websitePath = path.join(__dirname, 'public', 'index.html');
  res.sendFile(websitePath, (err) => {
    if (err) {
      // If website file is missing, show text
      res.send("🚑 AmbuSOS Backend is Running! (Upload 'public/index.html' to see the website)");
    }
  });
});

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

// === DRIVER LOGIN / REGISTER ===
app.post('/api/driver/login', async (req, res) => {
  const { phone, name, dob, gender } = req.body;
  if (!phone) return res.status(400).json({ error: "Phone required" });
  try {
    let driver = await Driver.findOne({ phone });
    if (!driver) {
      driver = new Driver({ 
        phone, 
        name: name || "Unknown Driver",
        dob: dob || "N/A",
        gender: gender || "Other"
      });
      await driver.save();
    }
    res.json({ success: true, driver });
  } catch (err) {
    res.status(500).json({ error: "Server Error" });
  }
});

// === HOSPITAL REGISTRATION ===
app.post('/api/hospital/login', async (req, res) => {
  const { phone, name, address, lat, lng } = req.body;
  if (!phone) return res.status(400).json({ error: "Phone required" });
  try {
    let hospital = await Hospital.findOne({ phone });
    if (!hospital) {
      hospital = new Hospital({
        phone,
        name: name || "Unknown Hospital",
        address: address || "No Address",
        location: {
          type: 'Point',
          coordinates: [lng || 0, lat || 0]
        }
      });
      await hospital.save();
    }
    res.json({ success: true, hospital });
  } catch (err) {
    res.status(500).json({ error: "Server Error" });
  }
});

// === GET HOSPITALS ===
app.get('/api/hospitals', async (req, res) => {
  try {
    const hospitals = await Hospital.find();
    res.json(hospitals);
  } catch (err) {
    res.status(500).json({ error: "Error fetching hospitals" });
  }
});

// === CREATE REQUEST ===
app.post('/api/request', async (req, res) => {
  const { patientId, hospitalId, location } = req.body;
  try {
    const newRequest = new Request({ patientId, hospitalId, status: 'PENDING' });
    await newRequest.save();

    // Alert Drivers
    io.to('drivers').emit('new_request', {
      requestId: newRequest._id,
      hospitalId: hospitalId,
      location: location,
      message: "🚨 New SOS! Patient needs help."
    });

    // Alert Specific Hospital
    io.to(hospitalId).emit('hospital_alert', {
      requestId: newRequest._id,
      message: "🚨 INCOMING PATIENT ALERT!"
    });

    res.json({ success: true, request: newRequest });
  } catch (err) {
    res.status(500).json({ error: "Error" });
  }
});

// === ACCEPT REQUEST ===
app.post('/api/request/accept', async (req, res) => {
  const { requestId, driverId } = req.body;
  try {
    await Request.findByIdAndUpdate(requestId, { status: 'ACCEPTED' });
    const driver = await Driver.findById(driverId);
    
    io.emit('ride_accepted', {
      requestId: requestId,
      driverId: driverId,
      driverName: driver ? driver.name : "Driver",
      driverPhone: driver ? driver.phone : "",
      message: "🚑 A Driver has accepted your request!"
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Error" });
  }
});

// === COMPLETE REQUEST ===
app.post('/api/request/complete', async (req, res) => {
  const { requestId } = req.body;
  try {
    await Request.findByIdAndUpdate(requestId, { status: 'COMPLETED' });
    io.emit('ride_completed', { 
      requestId: requestId,
      message: "✅ Ride Completed. Patient arrived safely."
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: "Error" });
  }
});

// === RESET TOOL ===
app.get('/api/reset-hospitals', async (req, res) => {
  try {
    await Hospital.deleteMany({});
    res.send("✅ Database Wiped. Now use Hospital App to register new locations.");
  } catch (err) {
    res.send("Error deleting.");
  }
});

// --- START SERVER ---
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`🚀 AmbuSOS Server running on Port ${PORT}`);
});