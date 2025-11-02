<<<<<<< HEAD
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
=======
// Load environment variables from .env file
require("dotenv").config();

// Import necessary packages
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

// --- 1. INITIALIZE EXPRESS APP ---
const app = express();
const PORT = process.env.PORT || 8000;

// --- 2. MIDDLEWARE ---
// Enable Cross-Origin Resource Sharing (CORS) so your frontend can talk to this backend
app.use(cors());
// Enable Express to parse JSON bodies from incoming requests
app.use(express.json({ limit: "50mb" })); // Increased limit for large data imports

// --- 3. DATABASE CONNECTION ---
mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => console.log("✅ Successfully connected to MongoDB."))
  .catch((err) => {
    console.error("❌ MongoDB connection error:", err);
    process.exit(1); // Exit if we can't connect to the database
  });

// --- 4. DATABASE SCHEMA AND MODEL ---
// This defines the structure of the data we will store in MongoDB.
// We'll store all the core application data in a single document for simplicity.

// --- 4. DATABASE SCHEMAS AND MODELS (REFACTORED) ---
// Using separate collections is more scalable than a single document.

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
  subjects: [String],
  maxHoursPerWeek: Number,
  leavesPerYear: Number,
});
const BatchSchema = new mongoose.Schema({
  name: String,
  program: String,
  semester: Number,
  strength: Number,
  subjects: [String],
  studentIds: [String],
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
const TimingsSchema = new mongoose.Schema({
  timeSlots: { type: Array, default: [] },
  breakSlot: { type: String, default: "" },
});
const AttendanceSchema = new mongoose.Schema({
  date: String,
  batchName: String,
  subjectName: String,
  slot: String,
  studentId: String,
  status: String,
});

// A single document to hold all non-collection based data for simplicity.
const AppDataSchema = new mongoose.Schema(
  {
    singletonId: { type: String, default: "main", unique: true },
    classrooms: [ClassroomSchema],
    subjects: [SubjectSchema],
    faculty: [FacultySchema],
    batches: [BatchSchema],
    students: [StudentSchema],
    attendance: [AttendanceSchema],
    timeSlots: { type: Array, default: [] },
    breakSlot: { type: String, default: "" },
    // You can add other top-level data keys here as needed
  },
  {
    timestamps: true, // Automatically adds createdAt and updatedAt fields
    minimize: false, // Ensures empty arrays are saved
  }
);

const AppData = mongoose.model("AppData", AppDataSchema);

// --- 5. API ROUTES (ENDPOINTS) ---

/**
 * @route   GET /api/data/core
 * @desc    Get all core application data from the single document
 */
app.get("/api/data/core", async (req, res) => {
  try {
    let data = await AppData.findOne({ singletonId: "main" });
    if (!data) {
      // If no data exists, create an initial empty document
      data = await AppData.create({ singletonId: "main" });
    }
    res.json(data);
  } catch (error) {
    console.error("Error fetching core data:", error);
    res.status(500).json({ message: "Server error while fetching data." });
  }
});

/**
 * @route   POST /api/data/core
 * @desc    Save or update all core application data in the single document
 */
app.post("/api/data/core", async (req, res) => {
  try {
    const dataToSave = req.body;

    // Use findOneAndUpdate with 'upsert: true' to either update the existing
    // document or create a new one if it doesn't exist.
    const updatedData = await AppData.findOneAndUpdate(
      { singletonId: "main" },
      dataToSave,
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    res
      .status(200)
      .json({ message: "Data saved successfully!", data: updatedData });
  } catch (error) {
    console.error("Error saving core data:", error);
    res.status(500).json({ message: "Server error while saving data." });
  }
});

// A simple root route to confirm the server is running
app.get("/", (req, res) => {
  res.send("<h1>Acadify AI Backend is running!</h1>");
});

// --- 6. START THE SERVER ---
app.listen(PORT, () => {
  console.log(`🚀 Server is listening on http://localhost:${PORT}`);
});
>>>>>>> 02b52527ace2a1ba721fed9a5609b90a729c592a
