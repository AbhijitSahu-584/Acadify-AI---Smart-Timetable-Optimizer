// Load environment variables from .env file
require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

const path = require("path");

// --- 1. INITIALIZE EXPRESS APP ---
const app = express();

// --- 2. MIDDLEWARE ---
// Configure CORS
const corsOptions = {
  origin: process.env.CLIENT_URL || "*", // Fall back to all origins if not specified
  optionsSuccessStatus: 200,
};
app.use(cors(corsOptions));

// Enable Express to parse JSON bodies from incoming requests
app.use(express.json({ limit: "50mb" })); // Increased limit for large data imports

// Serve static files from the client directory
app.use(express.static(path.join(__dirname, "../client")));

// --- 3. DATABASE CONNECTION ---
// Connect to MongoDB
const connectDB = async () => {
  try {
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(process.env.MONGODB_URI);
      console.log("✅ Successfully connected to MongoDB.");
    }
  } catch (error) {
    console.error("❌ MongoDB connection error:", error);
    throw error;
  }
};

// --- 4. DATABASE SCHEMAS AND MODELS ---
const ClassroomSchema = new mongoose.Schema({
  name: String,
  capacity: Number,
  type: String,
});

const SubjectSchema = new mongoose.Schema({
  name: String,
  code: String,
  credits: Number,
  hoursPerWeek: Number,
  type: String,
  sessionDuration: Number,
});

const FacultySchema = new mongoose.Schema({
  name: String,
  username: { type: String, unique: true },
  password: String,
  department: String,
  subjects: [{ type: mongoose.Schema.Types.ObjectId, ref: "Subject" }],
  maxHoursPerWeek: Number,
  leavesPerYear: Number,
});

const BatchSchema = new mongoose.Schema({
  name: String,
  program: String,
  semester: Number,
  strength: Number,
  subjects: [{ type: mongoose.Schema.Types.ObjectId, ref: "Subject" }],
  studentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Student" }],
});

const StudentSchema = new mongoose.Schema({
  id: { type: String, unique: true },
  name: String,
  username: { type: String, unique: true },
  password: String,
  branch: String,
  section: String,
  phone: String,
  email: String,
});

const AttendanceSchema = new mongoose.Schema({
  date: String,
  batchName: String,
  subjectName: String,
  slot: String,
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: "Student" },
  status: String,
});

// Initialize models
const Classroom =
  mongoose.models.Classroom || mongoose.model("Classroom", ClassroomSchema);
const Subject =
  mongoose.models.Subject || mongoose.model("Subject", SubjectSchema);
const Faculty =
  mongoose.models.Faculty || mongoose.model("Faculty", FacultySchema);
const Batch = mongoose.models.Batch || mongoose.model("Batch", BatchSchema);
const Student =
  mongoose.models.Student || mongoose.model("Student", StudentSchema);
const Attendance =
  mongoose.models.Attendance || mongoose.model("Attendance", AttendanceSchema);

// --- 5. API ROUTES (ENDPOINTS) ---

// Health check route
app.get("/api/health", async (req, res) => {
  res.json({ status: "healthy" });
});

// Classroom routes
app.get("/api/classrooms", async (req, res) => {
  try {
    await connectDB();
    const classrooms = await Classroom.find({});
    res.json(classrooms);
  } catch (error) {
    console.error("Error fetching classrooms:", error);
    res
      .status(500)
      .json({ message: "Server error while fetching classrooms." });
  }
});

app.post("/api/classrooms", async (req, res) => {
  try {
    await connectDB();
    const newClassroom = new Classroom(req.body);
    await newClassroom.save();
    res.status(201).json(newClassroom);
  } catch (error) {
    console.error("Error creating classroom:", error);
    res.status(500).json({ message: "Server error while creating classroom." });
  }
});

// Subject routes
app.get("/api/subjects", async (req, res) => {
  try {
    await connectDB();
    const subjects = await Subject.find({});
    res.json(subjects);
  } catch (error) {
    console.error("Error fetching subjects:", error);
    res.status(500).json({ message: "Server error while fetching subjects." });
  }
});

app.post("/api/subjects", async (req, res) => {
  try {
    await connectDB();
    const newSubject = new Subject(req.body);
    await newSubject.save();
    res.status(201).json(newSubject);
  } catch (error) {
    console.error("Error creating subject:", error);
    res.status(500).json({ message: "Server error while creating subject." });
  }
});

// A simple root route to confirm the server is running

// Serve index.html for the root route
app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "../client/index.html"));
});

// --- 6. ERROR HANDLING MIDDLEWARE ---
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: "Something went wrong!" });
});

// --- 7. EXPORT THE APP FOR VERCEL ---
module.exports = app;
