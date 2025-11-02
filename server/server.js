// Load environment variables from .env file
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const dbConnect = require("./lib/dbConnect"); // Import the database connection utility

// --- 1. INITIALIZE EXPRESS APP ---
const app = express();

// --- 2. MIDDLEWARE ---
// Configure CORS to only allow requests from your Netlify client
const corsOptions = {
  origin: process.env.NETLIFY_CLIENT_URL, // Set this in your .env and Vercel environment variables
  optionsSuccessStatus: 200,
};
app.use(cors(corsOptions));

// Enable Express to parse JSON bodies from incoming requests
app.use(express.json({ limit: "50mb" })); // Increased limit for large data imports

// --- 3. DATABASE CONNECTION ---
// We will connect to the database on-demand inside our API routes using dbConnect.

// --- 4. DATABASE SCHEMAS AND MODELS ---
// Each schema now corresponds to its own collection in MongoDB.

const ClassroomSchema = new mongoose.Schema({
  name: String,
  capacity: Number,
  type: String,
});
const Classroom = mongoose.model("Classroom", ClassroomSchema);

const SubjectSchema = new mongoose.Schema({
  name: String,
  code: String,
  credits: Number,
  hoursPerWeek: Number,
  type: String,
  sessionDuration: Number,
});
const Subject = mongoose.model("Subject", SubjectSchema);

const FacultySchema = new mongoose.Schema({
  name: String,
  username: { type: String, unique: true },
  password: String,
  department: String,
  subjects: [{ type: mongoose.Schema.Types.ObjectId, ref: "Subject" }],
  maxHoursPerWeek: Number,
  leavesPerYear: Number,
});
const Faculty = mongoose.model("Faculty", FacultySchema);

const BatchSchema = new mongoose.Schema({
  name: String,
  program: String,
  semester: Number,
  strength: Number,
  subjects: [{ type: mongoose.Schema.Types.ObjectId, ref: "Subject" }],
  studentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "Student" }],
});
const Batch = mongoose.model("Batch", BatchSchema);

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
const Student = mongoose.model("Student", StudentSchema);

const AttendanceSchema = new mongoose.Schema({
  date: String,
  batchName: String,
  subjectName: String,
  slot: String,
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: "Student" },
  status: String,
});
const Attendance = mongoose.model("Attendance", AttendanceSchema);

// --- 5. API ROUTES (ENDPOINTS) ---

/**
 * @route   GET /api/classrooms
 * @desc    Get all classrooms
 */
app.get("/api/classrooms", async (req, res) => {
  try {
    await dbConnect(); // Ensure DB connection
    const classrooms = await Classroom.find({});
    res.json(classrooms);
  } catch (error) {
    console.error("Error fetching classrooms:", error);
    res
      .status(500)
      .json({ message: "Server error while fetching classrooms." });
  }
});

/**
 * @route   POST /api/classrooms
 * @desc    Create a new classroom
 */
app.post("/api/classrooms", async (req, res) => {
  try {
    await dbConnect(); // Ensure DB connection
    const newClassroom = new Classroom(req.body);
    await newClassroom.save();
    res.status(201).json(newClassroom);
  } catch (error) {
    console.error("Error creating classroom:", error);
    res.status(500).json({ message: "Server error while creating classroom." });
  }
});

// You should create similar GET, POST, PUT, DELETE endpoints for other models:
// - /api/subjects
// - /api/faculty
// - /api/batches
// - /api/students
// - /api/attendance

// A simple root route to confirm the server is running
app.get("/", (req, res) => {
  res.send("<h1>Acadify AI Backend is running!</h1>");
});

// --- 6. EXPORT THE APP FOR VERCEL ---
// This allows Vercel to handle the server logic.
module.exports = app;
