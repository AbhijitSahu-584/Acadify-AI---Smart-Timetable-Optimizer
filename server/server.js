// Load environment variables from .env file in development
if (process.env.NODE_ENV === "development") {
  require("dotenv").config();
}

const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

const path = require("path");

// --- 1. INITIALIZE EXPRESS APP ---
const app = express();

// --- 2. MIDDLEWARE ---
// Configure CORS - allow Vercel deployment URL and development origins
const corsOptions = {
  origin: [
    "https://acadify-ai.vercel.app",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
  ],
  optionsSuccessStatus: 200,
  credentials: true,
};
app.use(cors(corsOptions));

// Enable Express to parse JSON bodies from incoming requests
app.use(express.json({ limit: "50mb" })); // Increased limit for large data imports

// Serve static files from the public directory (contains app.html and other static assets)
app.use(express.static(path.join(__dirname, "../public")));

// Also serve from client directory for compatibility
app.use(express.static(path.join(__dirname, "../client")));

// Add specific route for app.html since it's in public/
app.get("/app.html", (req, res) => {
  res.sendFile(path.join(__dirname, "../public/app.html"));
});

// --- 3. DATABASE CONNECTION ---
// Connect to MongoDB
const connectDB = async () => {
  try {
    console.log("Attempting MongoDB connection...");
    if (mongoose.connection.readyState !== 1) {
      await mongoose.connect(process.env.MONGODB_URI, {
        // useNewUrlParser and useUnifiedTopology are defaults in mongoose v6+
      });
      console.log("✅ Successfully connected to MongoDB.");
    } else {
      console.log("MongoDB already connected (cached connection).");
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

const PublishedTimetableSchema = new mongoose.Schema({
  timetables: [
    {
      batch: String,
      schedule: mongoose.Schema.Types.Mixed,
    },
  ],
  batches: [mongoose.Schema.Types.Mixed],
  semesterType: String,
  publishedAt: { type: Date, default: Date.now },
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

const SubstitutionRequestSchema = new mongoose.Schema({
  fromTeacher: String,
  toTeacher: String,
  day: String,
  slot: String,
  batch: String,
  subject: String,
  status: String,
  createdAt: { type: Date, default: Date.now },
});

const LeaveRequestSchema = new mongoose.Schema({
  teacherName: String,
  teacherUsername: String,
  department: String,
  startDate: String,
  endDate: String,
  reason: String,
  requestTo: String,
  status: String,
  createdAt: { type: Date, default: Date.now },
});

const ActivityLogSchema = new mongoose.Schema({
  user: String,
  message: String,
  timestamp: String,
  createdAt: { type: Date, default: Date.now },
});

const SavedTimetableSchema = new mongoose.Schema({
  name: String,
  timestamp: String,
  data: mongoose.Schema.Types.Mixed,
  createdAt: { type: Date, default: Date.now },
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
const PublishedTimetable =
  mongoose.models.PublishedTimetable ||
  mongoose.model("PublishedTimetable", PublishedTimetableSchema);
const SubstitutionRequest =
  mongoose.models.SubstitutionRequest ||
  mongoose.model("SubstitutionRequest", SubstitutionRequestSchema);
const LeaveRequest =
  mongoose.models.LeaveRequest ||
  mongoose.model("LeaveRequest", LeaveRequestSchema);
const ActivityLog =
  mongoose.models.ActivityLog ||
  mongoose.model("ActivityLog", ActivityLogSchema);
const SavedTimetable =
  mongoose.models.SavedTimetable ||
  mongoose.model("SavedTimetable", SavedTimetableSchema);

// --- 5. API ROUTES (ENDPOINTS) ---

// Published Timetable routes
app.post("/api/timetable/publish", async (req, res) => {
  try {
    await connectDB();
    // Remove any existing published timetable
    await PublishedTimetable.deleteMany({});
    // Create new published timetable
    const newTimetable = new PublishedTimetable(req.body);
    await newTimetable.save();
    res.status(201).json({ message: "Timetable published successfully" });
  } catch (error) {
    console.error("Error publishing timetable:", error);
    res
      .status(500)
      .json({ message: "Server error while publishing timetable." });
  }
});

app.get("/api/timetable/published", async (req, res) => {
  try {
    await connectDB();
    const publishedTimetable = await PublishedTimetable.findOne().sort({
      publishedAt: -1,
    });
    res.json(publishedTimetable || null);
  } catch (error) {
    console.error("Error fetching published timetable:", error);
    res
      .status(500)
      .json({ message: "Server error while fetching published timetable." });
  }
});

// Substitution Request routes
app.post("/api/substitutions", async (req, res) => {
  try {
    await connectDB();
    const newRequest = new SubstitutionRequest(req.body);
    await newRequest.save();
    res.status(201).json(newRequest);
  } catch (error) {
    console.error("Error creating substitution request:", error);
    res.status(500).json({ message: "Server error while creating request." });
  }
});

app.get("/api/substitutions", async (req, res) => {
  try {
    await connectDB();
    const requests = await SubstitutionRequest.find().sort({ createdAt: -1 });
    res.json(requests);
  } catch (error) {
    console.error("Error fetching substitution requests:", error);
    res.status(500).json({ message: "Server error while fetching requests." });
  }
});

app.put("/api/substitutions/:id", async (req, res) => {
  try {
    await connectDB();
    const request = await SubstitutionRequest.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );
    res.json(request);
  } catch (error) {
    console.error("Error updating substitution request:", error);
    res.status(500).json({ message: "Server error while updating request." });
  }
});

// Leave Request routes
app.post("/api/leaves", async (req, res) => {
  try {
    await connectDB();
    const newRequest = new LeaveRequest(req.body);
    await newRequest.save();
    res.status(201).json(newRequest);
  } catch (error) {
    console.error("Error creating leave request:", error);
    res.status(500).json({ message: "Server error while creating request." });
  }
});

app.get("/api/leaves", async (req, res) => {
  try {
    await connectDB();
    const requests = await LeaveRequest.find().sort({ createdAt: -1 });
    res.json(requests);
  } catch (error) {
    console.error("Error fetching leave requests:", error);
    res.status(500).json({ message: "Server error while fetching requests." });
  }
});

app.put("/api/leaves/:id", async (req, res) => {
  try {
    await connectDB();
    const request = await LeaveRequest.findByIdAndUpdate(
      req.params.id,
      req.body,
      { new: true }
    );
    res.json(request);
  } catch (error) {
    console.error("Error updating leave request:", error);
    res.status(500).json({ message: "Server error while updating request." });
  }
});

// Activity Log routes
app.post("/api/logs", async (req, res) => {
  try {
    await connectDB();
    const newLog = new ActivityLog(req.body);
    await newLog.save();
    res.status(201).json(newLog);
  } catch (error) {
    console.error("Error creating activity log:", error);
    res.status(500).json({ message: "Server error while creating log." });
  }
});

app.get("/api/logs", async (req, res) => {
  try {
    await connectDB();
    const logs = await ActivityLog.find().sort({ createdAt: -1 }).limit(50); // Only get the last 50 logs
    res.json(logs);
  } catch (error) {
    console.error("Error fetching activity logs:", error);
    res.status(500).json({ message: "Server error while fetching logs." });
  }
});

// Health check route
app.get("/api/health", async (req, res) => {
  res.json({ status: "healthy" });
});

// DB health check route - attempts to connect to MongoDB and reports status
app.get("/api/health-db", async (req, res) => {
  try {
    await connectDB();
    res.json({ status: "healthy", db: "connected" });
  } catch (error) {
    console.error("DB health check failed:", error);
    // Return a safe error message but include the error.message for debugging in Vercel logs
    res
      .status(500)
      .json({ status: "unhealthy", db: "error", error: error.message });
  }
});

// Core Data routes
app.get("/api/data/core", async (req, res) => {
  try {
    await connectDB();
    // Get data from the database
    const [classroomsDb, subjectsDb, facultyDb, studentsDb] = await Promise.all(
      [Classroom.find({}), Subject.find({}), Faculty.find({}), Student.find({})]
    );
    // Load sample data from the data files (safe require with fallbacks)
    const sampleData = {
      classrooms: [],
      subjects: [],
      faculty: [],
      students: [],
    };
    try {
      const c = require("../public/Data/classroom-data.js");
      sampleData.classrooms = c.sampleClassrooms || [];
    } catch (e) {
      console.error("Failed to load sample classrooms:", e && e.message);
    }
    try {
      const s = require("../public/Data/subject-data.js");
      sampleData.subjects = s.sampleSubjects || [];
    } catch (e) {
      console.error("Failed to load sample subjects:", e && e.message);
    }
    try {
      const f = require("../public/Data/faculty-data.js");
      sampleData.faculty = f.sampleFaculty || [];
    } catch (e) {
      console.error("Failed to load sample faculty:", e && e.message);
    }
    try {
      const st = require("../public/Data/student-data.js");
      sampleData.students = st.sampleStudents || [];
    } catch (e) {
      console.error("Failed to load sample students:", e && e.message);
    }

    // Merge database data with sample data
    const mergedData = {
      classrooms: Array.from(
        new Set(
          [
            ...sampleData.classrooms.map((c) => JSON.stringify(c)),
            ...classroomsDb.map((c) => JSON.stringify(c)),
          ].map((str) => JSON.parse(str))
        )
      ),
      subjects: Array.from(
        new Set(
          [
            ...sampleData.subjects.map((s) => JSON.stringify(s)),
            ...subjectsDb.map((s) => JSON.stringify(s)),
          ].map((str) => JSON.parse(str))
        )
      ),
      faculty: Array.from(
        new Set(
          [
            ...sampleData.faculty.map((f) => JSON.stringify(f)),
            ...facultyDb.map((f) => JSON.stringify(f)),
          ].map((str) => JSON.parse(str))
        )
      ),
      students: Array.from(
        new Set(
          [
            ...sampleData.students.map((s) => JSON.stringify(s)),
            ...studentsDb.map((s) => JSON.stringify(s)),
          ].map((str) => JSON.parse(str))
        )
      ),
      timeSlots: [
        "08:00AM-09:00AM",
        "09:00AM-10:00AM",
        "10:00AM-10:15AM",
        "10:15AM-11:15AM",
        "11:15AM-12:15PM",
        "12:15PM-01:15PM",
        "01:15PM-02:15PM",
      ],
      breakSlot: "10:00AM-10:15AM",
    };

    // Send the merged data
    res.json(mergedData);
  } catch (error) {
    console.error("Error fetching core data:", error);
    res.status(500).json({ message: "Server error while fetching core data." });
  }
});

app.post("/api/data/core", async (req, res) => {
  try {
    await connectDB();
    const { classrooms, subjects, faculty, students } = req.body;

    // Clear existing data
    await Promise.all([
      Classroom.deleteMany({}),
      Subject.deleteMany({}),
      Faculty.deleteMany({}),
      Student.deleteMany({}),
    ]);

    // Insert new data
    await Promise.all([
      Classroom.insertMany(classrooms),
      Subject.insertMany(subjects),
      Faculty.insertMany(faculty),
      Student.insertMany(students),
    ]);

    res.status(201).json({ message: "Core data updated successfully" });
  } catch (error) {
    console.error("Error updating core data:", error);
    res.status(500).json({ message: "Server error while updating core data." });
  }
});

// Delete endpoints for reset functionality
app.delete("/api/logs", async (req, res) => {
  try {
    await connectDB();
    await ActivityLog.deleteMany({});
    res.json({ message: "All logs cleared successfully" });
  } catch (error) {
    console.error("Error clearing logs:", error);
    res.status(500).json({ message: "Server error while clearing logs." });
  }
});

app.delete("/api/timetables/saved", async (req, res) => {
  try {
    await connectDB();
    await SavedTimetable.deleteMany({});
    res.json({ message: "All saved timetables cleared successfully" });
  } catch (error) {
    console.error("Error clearing saved timetables:", error);
    res
      .status(500)
      .json({ message: "Server error while clearing saved timetables." });
  }
});

app.delete("/api/substitutions", async (req, res) => {
  try {
    await connectDB();
    await SubstitutionRequest.deleteMany({});
    res.json({ message: "All substitution requests cleared successfully" });
  } catch (error) {
    console.error("Error clearing substitution requests:", error);
    res
      .status(500)
      .json({ message: "Server error while clearing substitution requests." });
  }
});

app.delete("/api/leaves", async (req, res) => {
  try {
    await connectDB();
    await LeaveRequest.deleteMany({});
    res.json({ message: "All leave requests cleared successfully" });
  } catch (error) {
    console.error("Error clearing leave requests:", error);
    res
      .status(500)
      .json({ message: "Server error while clearing leave requests." });
  }
});

app.delete("/api/attendance", async (req, res) => {
  try {
    await connectDB();
    await Attendance.deleteMany({});
    res.json({ message: "All attendance records cleared successfully" });
  } catch (error) {
    console.error("Error clearing attendance records:", error);
    res
      .status(500)
      .json({ message: "Server error while clearing attendance records." });
  }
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

// Saved Timetables routes
app.post("/api/timetables/save", async (req, res) => {
  try {
    await connectDB();
    const newSavedTimetable = new SavedTimetable(req.body);
    await newSavedTimetable.save();
    res.status(201).json(newSavedTimetable);
  } catch (error) {
    console.error("Error saving timetable:", error);
    res.status(500).json({ message: "Server error while saving timetable." });
  }
});

app.get("/api/timetables/saved", async (req, res) => {
  try {
    await connectDB();
    const savedTimetables = await SavedTimetable.find().sort({ createdAt: -1 });
    res.json(savedTimetables);
  } catch (error) {
    console.error("Error fetching saved timetables:", error);
    res
      .status(500)
      .json({ message: "Server error while fetching saved timetables." });
  }
});

app.delete("/api/timetables/saved/:id", async (req, res) => {
  try {
    await connectDB();
    await SavedTimetable.findByIdAndDelete(req.params.id);
    res.json({ message: "Saved timetable deleted successfully" });
  } catch (error) {
    console.error("Error deleting saved timetable:", error);
    res
      .status(500)
      .json({ message: "Server error while deleting saved timetable." });
  }
});

// Attendance routes
app.get("/api/attendance/all", async (req, res) => {
  try {
    await connectDB();
    const attendance = await Attendance.find({}).sort({ date: -1 });
    res.json(attendance);
  } catch (error) {
    console.error("Error fetching attendance records:", error);
    res
      .status(500)
      .json({ message: "Server error while fetching attendance records." });
  }
});

app.post("/api/attendance/sync", async (req, res) => {
  try {
    await connectDB();
    const attendanceRecords = req.body;

    // Clear existing records and insert new ones
    await Attendance.deleteMany({});
    await Attendance.insertMany(attendanceRecords);

    res.status(201).json({ message: "Attendance records synced successfully" });
  } catch (error) {
    console.error("Error syncing attendance records:", error);
    res
      .status(500)
      .json({ message: "Server error while syncing attendance records." });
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
