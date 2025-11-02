<<<<<<< HEAD
// --- USER AND ROLE MANAGEMENT ---

const userCredentials = {
  admin: {
    username: "admin",
    password: "admin",
  },
  principal: {
    username: "principal",
    password: "password",
  },
  hod: {
    CSE: {
      username: "hodcse",
      password: "password",
    },
    Mathematics: {
      username: "hodmath",
      password: "password",
    },
    ME: {
      username: "hodme",
      password: "password",
    },
    EE: {
      username: "hodee",
      password: "password",
    },
    CE: {
      username: "hodce",
      password: "password",
    },
  },
  // Teacher credentials will be populated from the unique faculty data below.
  teacher: {},
};

// Defines the access level for each role.
const roleAccessLevels = {
  admin: "full",
  principal: "full",
  hod: "full",
  teacher: "view-only",
  student: "view-only",
};

let currentAccessLevel = "none";
let currentUser = null; // This will now hold the specific teacher object upon login.
let currentUserRole = null; // Store the string name of the current role
let currentHodBranch = null; //  Store the HOD's branch on login

// Global Data Storage
let appData = {
  classrooms: [],
  subjects: [],
  faculty: [],
  batches: [],
  // --- Time slots are now part of the core, persistent data ---
  timeSlots: [],
  breakSlot: "",
  generatedTimetables: [],
  savedTimetables: [],
  aiInsights: [],
  substitutionRequests: [],
  leaveRequests: [], // For leave management
  activityLog: [], //  For admin notifications
  students: [], // For attendance
  attendance: [], // For attendance records
};

// Global state for what is being displayed in the 'View' tab
let currentView = {
  source: "live",
  timetables: [],
};
let currentGeneratedSemesterType = null;

// Voice Recognition Setup
let recognition = null;
let voiceActive = false;

// Fixed the typo from webkistSpeechRecognition to webkitSpeechRecognition
if ("webkitSpeechRecognition" in window) {
  recognition = new webkitSpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.lang = "en-US";
}

// Initialize App
document.addEventListener("DOMContentLoaded", function () {
  const loginContainer = document.getElementById("login-container");
  const mainContainer = document.getElementById("mainContainer");
  const loginButton = document.getElementById("loginButton");
  const logoutButton = document.getElementById("logoutButton");
  const usernameInput = document.getElementById("username");
  const passwordInput = document.getElementById("password");
  const roleSelector = document.getElementById("roleSelector");
  const hodBranchContainer = document.getElementById("hodBranchContainer");
  const hodBranchSelector = document.getElementById("hodBranchSelector");
  const credentialsContainer = document.getElementById("credentials-container");
  const togglePassword = document.getElementById("togglePassword");

  // API base URL
  const isLocal =
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname === "localhost";
  window.API_BASE_URL = "https://acadify-ai-server.onrender.com";

  loginContainer.style.display = "flex";
  mainContainer.style.display = "none";

  // Handle role selection
  roleSelector.addEventListener("change", () => {
    const role = roleSelector.value;
    if (role === "hod") {
      hodBranchContainer.style.display = "block";
      credentialsContainer.classList.remove("show");
    } else {
      hodBranchContainer.style.display = "none";
      if (role) {
        credentialsContainer.classList.add("show");
      } else {
        credentialsContainer.classList.remove("show");
      }
    }
  });

  hodBranchSelector.addEventListener("change", () => {
    if (hodBranchSelector.value) {
      credentialsContainer.classList.add("show");
    } else {
      credentialsContainer.classList.remove("show");
    }
  });

  // Login handler
  const handleLogin = () => {
    const role = roleSelector.value;
    const username = usernameInput.value.trim();
    const password = passwordInput.value;
    currentUser = null; // Reset current user
    currentHodBranch = null; // Reset HOD branch

    if (!role) {
      showNotification("Please select your role first.", "warning");
      return;
    }

    let isValid = false;
    let welcomeName = role;

    switch (role) {
      case "admin":
      case "principal":
        const simpleCredentials = userCredentials[role];
        if (
          simpleCredentials &&
          simpleCredentials.username === username &&
          simpleCredentials.password === password
        ) {
          isValid = true;
        }
        break;

      case "student":
        const loggedInStudent = appData.students.find(
          (s) => s.username === username && s.password === password
        );
        if (loggedInStudent) {
          isValid = true;
          currentUser = loggedInStudent;
          welcomeName = loggedInStudent.name;
        }
        break;

      case "hod":
        const branch = hodBranchSelector.value;
        if (!branch) {
          showNotification("Please select your HOD branch.", "warning");
          return;
        }
        const hodCredentials = userCredentials.hod[branch];
        if (
          hodCredentials &&
          hodCredentials.username === username &&
          hodCredentials.password === password
        ) {
          isValid = true;
          welcomeName = `HOD (${branch})`;
          currentHodBranch = branch; // Store HOD's branch
        }
        break;

      // Teacher login logic made more robust to prevent errors.
      case "teacher":
        const teacherCredentials = userCredentials.teacher[username];
        if (teacherCredentials && teacherCredentials.password === password) {
          // Credentials match, now find the full teacher object to ensure data consistency.
          const loggedInTeacher = appData.faculty.find(
            (f) => f.username === username
          );

          if (loggedInTeacher) {
            // Only if the full object is found, the login is truly valid.
            isValid = true;
            currentUser = loggedInTeacher; // Set the specific logged-in teacher object
            welcomeName = loggedInTeacher.name;
          } else {
            // This handles a potential data inconsistency, where credentials exist but the faculty object doesn't.
            showNotification(
              "A data inconsistency was found. Please contact admin.",
              "warning"
            );
            return; // Exit the function to prevent the generic "Invalid credentials" message.
          }
        }
        break;
    }

    if (isValid) {
      // --- NEW: Check if a logged-in teacher is on approved leave ---
      if (role === "teacher" && currentUser) {
        const today = new Date();
        today.setHours(0, 0, 0, 0); // Normalize to the start of the day

        const onLeaveToday = appData.leaveRequests.find(
          (req) =>
            req.teacherUsername === currentUser.username &&
            req.status === "approved" &&
            today >= new Date(req.startDate) &&
            today <= new Date(req.endDate)
        );

        if (onLeaveToday) {
          const leaveMessage = `You are on approved leave today (${today.toLocaleDateString()}).`;
          showNotification(leaveMessage, "warning");

          // Log activity for admin to see
          const adminLogMessage = `Teacher <strong>${currentUser.name}</strong>, who is on approved leave, has logged in. Please check for required substitutions.`;
          logActivity(adminLogMessage);
        }
      }
      // --- END OF NEW FEATURE ---

      currentUserRole = role; // Set the current user's role
      currentAccessLevel = roleAccessLevels[role];
      document.body.setAttribute("data-role", role);
      loginContainer.style.display = "none";
      mainContainer.style.display = "block";
      showNotification(`Login Successful! Welcome, ${welcomeName}.`, "success");

      // Show welcome badge in header
      const badge = document.getElementById("roleBadge");
      badge.textContent = welcomeName;
      badge.style.display = "inline-block";

      renderUIForAccessLevel(currentAccessLevel, role);
    } else {
      showNotification("Invalid credentials. Please try again.", "warning");
    }
  };

  // Logout handler
  const handleLogout = () => {
    mainContainer.style.display = "none";
    loginContainer.style.display = "flex";
    usernameInput.value = "";
    passwordInput.value = "";
    roleSelector.value = "";
    hodBranchContainer.style.display = "none";
    credentialsContainer.classList.remove("show");
    document.body.setAttribute("data-access", "none");
    document.body.removeAttribute("data-role");
    document.getElementById("roleBadge").style.display = "none"; // Hide welcome badge
    currentAccessLevel = "none";
    currentUser = null;
    currentUserRole = null; // Reset the current user's role
    currentHodBranch = null; // Reset HOD branch

    // --- FIX: Reset all tabs to a default state on logout ---
    // Reloading the page is the cleanest way to reset state on logout.
    location.reload();
    // --- FIX: Reload core data to reset any role-specific filtering (like teacher's batches) ---
    if (loadCoreData()) {
      // Data was loaded from storage, update the UI lists immediately.
      updateAllLists();
    } else {
      // Fallback to sample data if no stored data is found.
      loadSampleData();
    }
    showNotification("You have been logged out.", "success");
  };

  // Password visibility toggle
  if (togglePassword) {
    togglePassword.addEventListener("click", function () {
      const type =
        passwordInput.getAttribute("type") === "password" ? "text" : "password";
      passwordInput.setAttribute("type", type);

      if (type === "text") {
        this.classList.remove("fa-eye-slash");
        this.classList.add("fa-eye");
      } else {
        this.classList.remove("fa-eye");
        this.classList.add("fa-eye-slash");
      }
    });
  }

  // Add event listeners
  loginButton.addEventListener("click", handleLogin);
  logoutButton.addEventListener("click", handleLogout);
  passwordInput.addEventListener("keypress", function (event) {
    if (event.key === "Enter") {
      event.preventDefault();
      handleLogin();
    }
  });

  // Close modal if user clicks outside of it
  window.onclick = function (event) {
    const editModal = document.getElementById("editSlotModal");
    const subModal = document.getElementById("substitutionRequestModal");
    if (event.target == editModal) closeEditModal();
    if (event.target == subModal) closeSubstitutionModal();
  };

  //  Listen for storage changes to update admin log in near real-time
  window.addEventListener("storage", (event) => {
    if (event.key === "acadifyActivityLog" && currentUserRole === "admin") {
      const newLogData = JSON.parse(event.newValue);
      appData.activityLog = newLogData;
      renderActivityLog();
      const latestEntry = newLogData[0];
      if (latestEntry) {
        showNotification(
          `New activity logged by ${latestEntry.user}. Check the dashboard.`,
          "success"
        );
      }
    }
  });

  // On initial load, fetch all data from the server.
  loadCoreDataFromServer();
  loadLeaveData(); // NEW: Load leave requests on startup

  // --- EmailJS Initialization Fix ---
  // The support form requires configuration from your EmailJS account to work.
  (function () {
    const publicKey = "KaKEe_IaU5gVDMe24";

    if (publicKey.includes("YOUR_")) {
      console.error(
        "EmailJS is not configured. Please get your Public Key from emailjs.com and add it to script.js"
      );
    } else {
      emailjs.init({
        publicKey: publicKey,
      });
    }
  })();

  // Initialize and update the clock
  updateClock();
  setInterval(updateClock, 1000);
});

// --- Activity Logging Functions ---
function logActivity(message) {
  // Don't log actions made by the admin
  if (currentUserRole === "admin") {
    return;
  }
  const userBadge = document.getElementById("roleBadge");
  const logEntry = {
    id: Date.now(),
    timestamp: new Date().toLocaleString(),
    user: userBadge.textContent,
    message: message,
  };
  appData.activityLog.unshift(logEntry);
  if (appData.activityLog.length > 50) {
    appData.activityLog.pop();
  }
  localStorage.setItem(
    "acadifyActivityLog",
    JSON.stringify(appData.activityLog)
  );
}

function renderActivityLog() {
  const container = document.getElementById("activityLogContainer");
  if (!container) return; // Only admins have this view

  // Load from storage if empty
  if (appData.activityLog.length === 0) {
    const storedLog = localStorage.getItem("acadifyActivityLog");
    if (storedLog) {
      appData.activityLog = JSON.parse(storedLog);
    }
  }

  if (appData.activityLog.length === 0) {
    container.innerHTML =
      "<p style='text-align: center; opacity: 0.7;'>No recent activity to display.</p>";
    return;
  }

  container.innerHTML = "";
  appData.activityLog.forEach((log) => {
    const div = document.createElement("div");
    div.className = "item-entry";
    div.style.flexDirection = "column";
    div.style.alignItems = "flex-start";
    div.style.borderLeft = "4px solid #04155eff";
    div.innerHTML = `
            <div>${log.message}</div>
            <div style="font-size: 0.8rem; opacity: 0.8; margin-top: 5px;">
                <i class="fa-solid fa-user" style="margin-right: 5px;"></i>By: <strong>${log.user}</strong>
                <span style="margin: 0 10px;">|</span>
                <i class="fa-solid fa-clock" style="margin-right: 5px;"></i>At: ${log.timestamp}
            </div>
        `;
    container.appendChild(div);
  });
}
// --- Activity Logging Functions ---

/**
 * Updates the clock in the header with the current Indian Standard Time (IST).
 */
function updateClock() {
  const clockElement = document.getElementById("clock");
  if (!clockElement) return;

  const now = new Date();
  const options = {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  };
  const istString = new Intl.DateTimeFormat("en-IN", options).format(now);
  clockElement.innerHTML = `🇮🇳 ${istString}`;
}

function renderUIForAccessLevel(accessLevel, role) {
  document.body.setAttribute("data-access", accessLevel);

  if (accessLevel === "full") {
    initializeAppForAdmin();
  } else {
    // Special class for teacher role is restored to show teacher-only UI elements
    document.body.classList.toggle("teacher-role", role === "teacher");
    document.body.classList.toggle("student-role", role === "student");
    initializeAppForViewer();
  }
}

function initializeAppForAdmin() {
  appData.substitutionRequests = [];
  currentView = {
    source: "live",
    timetables: [],
  };
  currentGeneratedSemesterType = null; // Reset on login

  // Data is now loaded once on page load. Here, we just ensure the UI is up to date.
  updateAllLists();
  loadSavedTimetables(); // This is for saved timetable *sessions*, separate from core data.
  updateLeaveNotificationBadge();

  renderOvertimeReport();
  generateAIInsights();
  updateDashboardMetrics();
  updateTimetableHeaders(); // Update table headers on login
  switchToFirstVisibleTab();
}

function initializeAppForViewer() {
  loadPublishedTimetable();
  // Render substitution requests if a specific teacher is logged in
  if (currentUser) {
    // Filter timetables to only show the current teacher's batches
    const teacherBatches = new Set();
    appData.generatedTimetables.forEach((tt) => {
      for (const day in tt.schedule) {
        for (const slot in tt.schedule[day]) {
          const classInfo = tt.schedule[day][slot];
          if (classInfo && classInfo.faculty === currentUser.name) {
            teacherBatches.add(tt.batch);
          }
        }
      }
    });
    appData.batches = appData.batches.filter((b) => teacherBatches.has(b.name));

    renderSubstitutionRequests();
    renderLeaveRequestsForTeacher(); // NEW
  }
  updateTimetableHeaders(); // Update table headers on login
  switchToFirstVisibleTab();
}

function addClassroom() {
  const name = document.getElementById("classroomName").value;
  const capacity = document.getElementById("classroomCapacity").value;
  const type = document.getElementById("classroomType").value;

  if (!name || !capacity || !type) {
    showNotification("Please fill all classroom fields", "warning");
    return;
  }

  const classroom = {
    id: Date.now(),
    name: name,
    capacity: parseInt(capacity),
    type: type,
    utilization: Math.random() * 100,
  };

  appData.classrooms.push(classroom);
  logActivity(
    `Added Classroom: "<strong>${name}</strong>" (${type}, ${capacity} seats)`
  ); // NEW: Log activity
  updateClassroomsList();
  updateDashboardMetrics();
  saveCoreData(); // <-- SAVE CHANGES TO SERVER

  document.getElementById("classroomName").value = "";
  document.getElementById("classroomCapacity").value = "";
  document.getElementById("classroomType").value = "";

  showNotification("Classroom added successfully! 🏫", "success");
  triggerAIAnalysis();
}

function updateClassroomsList() {
  const container = document.getElementById("classroomsList");
  container.innerHTML = "";

  appData.classrooms.forEach((classroom) => {
    const div = document.createElement("div");
    div.className = "item-entry";
    div.innerHTML = `
            <div>
                <strong>${classroom.name}</strong> - ${classroom.type} 
                <span style="color: #013916ff;">(${classroom.capacity} seats)</span>
            </div>
            <button class="delete-btn" onclick="deleteClassroom(${classroom.id})"><i class="fa-solid fa-trash" style="color: #000000;"></i></button>
        `;
    container.appendChild(div);
  });
}

function deleteClassroom(id) {
  appData.classrooms = appData.classrooms.filter((c) => c.id !== id);
  updateClassroomsList();
  updateDashboardMetrics();
  saveCoreData(); // <-- SAVE CHANGES TO SERVER
  showNotification("Classroom removed", "warning");
}

function addSubject() {
  const name = document.getElementById("subjectName").value;
  const code = document.getElementById("subjectCode").value;
  const credits = document.getElementById("subjectCredits").value;
  const hours = document.getElementById("subjectHours").value;
  const type = document.getElementById("subjectType").value;
  const duration = parseInt(document.getElementById("subjectDuration").value);

  if (!name || !code || !credits || !hours || !type) {
    showNotification("Please fill all subject fields", "warning");
    return;
  }

  const subject = {
    id: Date.now(),
    name: name,
    code: code,
    credits: parseInt(credits),
    hoursPerWeek: parseInt(hours),
    type: type,
    sessionDuration: duration,
    difficulty: Math.random() * 10 + 1,
    popularity: Math.random() * 100,
  };

  appData.subjects.push(subject);
  logActivity(`Added Subject: "<strong>${name}</strong>" (Code: ${code})`); // NEW: Log activity
  updateSubjectsList();
  updateDashboardMetrics();
  saveCoreData(); // <-- SAVE CHANGES TO SERVER

  [
    "subjectName",
    "subjectCode",
    "subjectCredits",
    "subjectHours",
    "subjectType",
    "subjectDuration",
  ].forEach((id) => {
    document.getElementById(id).value = "";
  });

  showNotification("Subject added with AI analysis! 📚", "success");
  triggerAIAnalysis();
}

function updateSubjectsList() {
  const container = document.getElementById("subjectsList");
  container.innerHTML = "";

  appData.subjects.forEach((subject) => {
    const div = document.createElement("div");
    div.className = "item-entry";
    div.innerHTML = `
            <div>
                <strong>${subject.name}</strong> (${subject.code}) - ${subject.type}
                <span style="color: #140746;">${subject.hoursPerWeek}h/week (${subject.sessionDuration}h sessions)</span>
            </div>
            <button class="delete-btn" onclick="deleteSubject(${subject.id})"><i class="fa-solid fa-trash" style="color: #000000;"></i></button>
        `;
    container.appendChild(div);
  });
}

function deleteSubject(id) {
  appData.subjects = appData.subjects.filter((s) => s.id !== id);
  updateSubjectsList();
  updateDashboardMetrics();
  saveCoreData(); // <-- SAVE CHANGES TO SERVER
  showNotification("Subject removed", "warning");
}

function addFaculty() {
  const name = document.getElementById("facultyName").value;
  const department = document.getElementById("facultyDepartment").value;
  const subjects = document.getElementById("facultySubjects").value;
  const maxHours = document.getElementById("facultyMaxHours").value;
  const leaves = document.getElementById("facultyLeaves").value;
  const username = document.getElementById("facultyUsername").value.trim();
  const password = document.getElementById("facultyPassword").value;

  if (
    !name ||
    !department ||
    !subjects ||
    !maxHours ||
    !username ||
    !password ||
    !leaves
  ) {
    showNotification(
      "Please fill all faculty fields, including username, password, and leaves.",
      "warning"
    );
    return;
  }

  if (appData.faculty.some((f) => f.username === username)) {
    showNotification(
      "This username is already taken. Please choose another.",
      "warning"
    );
    return;
  }

  const faculty = {
    id: Date.now(),
    name: name,
    username: username,
    password: password,
    department: department,
    subjects: subjects.split(",").map((s) => s.trim()),
    maxHoursPerWeek: parseInt(maxHours),
    leavesPerYear: parseInt(leaves),
    currentLoad: 0,
    satisfaction: Math.random() * 40 + 60,
    expertise: Math.random() * 5 + 3,
  };

  appData.faculty.push(faculty);

  // Detailed logging for faculty addition
  const detailedLogMessage = `
      <strong>Added Faculty: ${name}</strong>
      <div style="padding-left: 10px; margin-top: 5px; font-size: 0.9rem; opacity: 0.85; line-height: 1.4;">
          <strong>Department:</strong> ${department}<br>
          <strong>Subjects:</strong> ${subjects}<br>
          <strong>Max Hours:</strong> ${maxHours}<br>
          <strong>Avg. Leaves:</strong> ${leaves}<br>
          <strong>Username:</strong> ${username}<br>
          <strong>Password:</strong> ${password}
      </div>
  `;
  logActivity(detailedLogMessage);

  updateFacultyList();
  updateDashboardMetrics();
  updateTeacherCredentials();
  saveCoreData(); // <-- SAVE CHANGES TO SERVER

  [
    "facultyName",
    "facultyDepartment",
    "facultySubjects",
    "facultyMaxHours",
    "facultyLeaves",
    "facultyUsername",
    "facultyPassword",
  ].forEach((id) => {
    document.getElementById(id).value =
      id === "facultyPassword" ? "password" : "";
  });

  showNotification("Faculty added with skill mapping! 👨‍🏫", "success");
  triggerAIAnalysis();
}

function updateFacultyList() {
  const container = document.getElementById("facultyList");
  container.innerHTML = "";

  appData.faculty.forEach((faculty) => {
    const div = document.createElement("div");
    div.className = "item-entry";
    div.innerHTML = `
            <div>
                <strong>${faculty.name}</strong> - ${faculty.department}
                <span style="color: #013916ff;">(${
                  faculty.maxHoursPerWeek
                }h max | ${faculty.leavesPerYear || 0} leaves/yr)</span>
                <div style="font-size: 0.8rem; opacity: 0.8;">Subjects: ${faculty.subjects.join(
                  ", "
                )}</div>
            </div>
            <button class="delete-btn" onclick="deleteFaculty(${
              faculty.id
            })"><i class="fa-solid fa-trash" style="color: #000000;"></i></button>
        `;
    container.appendChild(div);
  });
}

function deleteFaculty(id) {
  appData.faculty = appData.faculty.filter((f) => f.id !== id);
  updateFacultyList();
  updateDashboardMetrics();
  updateTeacherCredentials();
  saveCoreData(); // <-- SAVE CHANGES TO SERVER
  showNotification("Faculty removed", "warning");
}

function addBatch() {
  const name = document.getElementById("batchName").value;
  const program = document.getElementById("batchProgram").value;
  const semester = document.getElementById("batchSemester").value;
  const strength = document.getElementById("batchStrength").value;

  if (!name || !program || !semester || !strength) {
    showNotification("Please fill all batch fields", "warning");
    return;
  }

  const batch = {
    id: Date.now(),
    name: name,
    program: program,
    semester: parseInt(semester),
    strength: parseInt(strength),
    subjects: appData.subjects.map((s) => s.name).slice(0, 6),
    performance: Math.random() * 40 + 60,
    engagement: Math.random() * 50 + 50,
    studentIds: [], // Will be populated later
  };

  appData.batches.push(batch);
  logActivity(
    `Added Batch: "<strong>${name}</strong>" (Program: ${program}, Sem: ${semester})`
  ); // Log activity
  updateBatchesList();
  updateDashboardMetrics();
  saveCoreData(); // <-- SAVE CHANGES TO SERVER

  ["batchName", "batchProgram", "batchSemester", "batchStrength"].forEach(
    (id) => {
      document.getElementById(id).value = "";
    }
  );

  showNotification("Batch added with performance tracking! 🎯", "success");
  triggerAIAnalysis();
}

function updateBatchesList() {
  const container = document.getElementById("batchesList");
  container.innerHTML = "";

  appData.batches.forEach((batch) => {
    const div = document.createElement("div");
    div.className = "item-entry";
    div.innerHTML = `
            <div>
                <strong>${batch.name}</strong> - ${batch.program} (Sem ${batch.semester})
                <span style="color: #04155eff;">${batch.strength} students</span>
            </div>
            <button class="delete-btn" onclick="deleteBatch(${batch.id})"><i class="fa-solid fa-trash" style="color: #000000;"></i></button>
        `;
    container.appendChild(div);
  });
}

function deleteBatch(id) {
  appData.batches = appData.batches.filter((b) => b.id !== id);
  updateBatchesList();
  updateDashboardMetrics();
  saveCoreData(); // <-- SAVE CHANGES TO SERVER
  showNotification("Batch removed", "warning");
}

function updateDashboardMetrics() {
  document.getElementById("classroomsCount").textContent =
    appData.classrooms.length;
  document.getElementById("subjectsCount").textContent =
    appData.subjects.length;
  document.getElementById("facultyCount").textContent = appData.faculty.length;
  document.getElementById("batchesCount").textContent = appData.batches.length;
  document.getElementById("studentsCount").textContent =
    appData.students.length;
}

function runDeepOptimization() {
  if (!validateData()) return;

  const selectedSemesterType = document.querySelector(
    'input[name="semesterType"]:checked'
  ).value;
  if (!selectedSemesterType) {
    showNotification(
      "Please select a semester type (Odd/Even) to generate.",
      "warning"
    );
    return;
  }

  const analysisBox = document.getElementById("generationAnalysis");
  analysisBox.style.display = "block";
  analysisBox.scrollIntoView({ behavior: "smooth", block: "center" }); // Scroll the animation into view

  const progressFill = document.getElementById("progressFill");
  const statusText = document.getElementById("analysisStatus");
  const metricsBox = document.getElementById("analysisMetrics");

  // Reset UI before starting
  progressFill.style.width = "0%";
  statusText.textContent = "Initializing AI algorithms...";
  metricsBox.style.display = "none";
  document.getElementById("optimizationScore").textContent = "0%";
  document.getElementById("conflictCount").textContent = "0";
  document.getElementById("utilizationRate").textContent = "0%";
  document.getElementById("aiConfidence").textContent = "0%";

  // Simulate a multi-step analysis process
  const steps = [
    {
      percent: 20,
      text: "Analyzing constraints...",
    },
    {
      percent: 50,
      text: "Running genetic algorithms...",
    },
    {
      percent: 80,
      text: "Resolving minor conflicts...",
    },
    {
      percent: 100,
      text: "Finalizing schedule...",
    },
  ];
  let currentStep = 0;

  const progressInterval = setInterval(() => {
    if (currentStep < steps.length) {
      progressFill.style.width = steps[currentStep].percent + "%";
      statusText.textContent = steps[currentStep].text;
      currentStep++;
    } else {
      clearInterval(progressInterval);
      statusText.textContent = "AI Analysis Complete!";

      // Display final metrics after progress is complete
      document.getElementById("optimizationScore").textContent = "92%";
      document.getElementById("conflictCount").textContent = "0";
      document.getElementById("utilizationRate").textContent = "95%";
      document.getElementById("aiConfidence").textContent = "98%";
      metricsBox.style.display = "grid"; // Make metrics visible

      // Generate the timetable data in the background
      generateOptimizedTimetable("deep", selectedSemesterType);

      // After a short delay to let the user see the result, switch tabs
      setTimeout(() => {
        showNotification("Deep AI analysis completed! 🧠", "success");
        updateInsights();
        switchTab("view");
      }, 1500);
    }
  }, 800); // Time per step
}

function validateData() {
  if (
    appData.classrooms.length === 0 ||
    appData.subjects.length === 0 ||
    appData.faculty.length === 0 ||
    appData.batches.length === 0
  ) {
    showNotification(
      "Please add all required data before optimization",
      "warning"
    );
    return false;
  }
  return true;
}

/**
 * Calculates the current scheduled hours for every faculty member.
 * @param {object} allSchedules The master schedule object being built.
 * @returns {object} An object mapping faculty names to their current hour load.
 */
function calculateCurrentLoads(allSchedules) {
  const facultyLoads = {};
  appData.faculty.forEach((f) => (facultyLoads[f.name] = 0));

  for (const batchName in allSchedules) {
    const schedule = allSchedules[batchName].schedule;
    for (const day in schedule) {
      const classInfo = schedule[day];
      Object.values(classInfo).forEach((slot) => {
        if (slot && slot.isStart && slot.faculty) {
          facultyLoads[slot.faculty] += slot.duration || 1;
        }
      });
    }
  }
  return facultyLoads;
}

function generateOptimizedTimetable(type, semesterTypeFilter) {
  if (!appData.timeSlots || appData.timeSlots.length === 0) {
    showNotification(
      "Please configure time slots before generating timetable",
      "warning"
    );
    return;
  }

  const days = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];

  // Filter batches based on semester type
  const batchesToProcess = appData.batches.filter((batch) => {
    const isCorrectSemester =
      semesterTypeFilter === "odd"
        ? batch.semester % 2 !== 0
        : batch.semester % 2 === 0;
    return isCorrectSemester;
  });

  if (batchesToProcess.length === 0) {
    showNotification(
      "No batches found for the selected semester type.",
      "warning"
    );
    return;
  }

  let allSchedules = {};
  appData.generatedTimetables = []; // Clear previous generation

  // Initialize schedules for all batches first
  batchesToProcess.forEach((batch) => {
    allSchedules[batch.name] = {
      batch: batch.name,
      schedule: {},
    };
    days.forEach((day) => {
      allSchedules[batch.name].schedule[day] = {};
      appData.timeSlots.forEach((slot) => {
        allSchedules[batch.name].schedule[day][slot] = null;
      });
    });
  });

  // Process each batch individually to ensure fair subject distribution
  batchesToProcess.forEach((batch) => {
    // Create a fresh subject pool for EACH batch
    let subjectPool = [];
    batch.subjects.forEach((subjectName) => {
      const subject = appData.subjects.find((s) => s.name === subjectName);
      if (subject) {
        const hours = subject.hoursPerWeek || 1;
        for (let i = 0; i < hours; i++) {
          subjectPool.push({ ...subject });
        }
      }
    });

    // Shuffle the subject pool to randomize placement
    subjectPool.sort(() => Math.random() - 0.5);

    days.forEach((day) => {
      appData.timeSlots.forEach((slot) => {
        // Check if slot is already filled (e.g., by a multi-hour class)
        if (allSchedules[batch.name].schedule[day][slot] !== null) {
          return;
        }

        // Handle break slot
        if (slot === appData.breakSlot) {
          allSchedules[batch.name].schedule[day][slot] = {
            isBreak: true,
            subject: "BREAK",
          };
          return;
        }

        if (subjectPool.length === 0) return;

        // Try to find a subject that can be placed here
        for (let i = 0; i < subjectPool.length; i++) {
          const subject = subjectPool[i];
          const duration = subject.sessionDuration || 1;

          // Check if the duration fits without crossing a break or the end of the day
          const slotIndex = appData.timeSlots.indexOf(slot);
          let canFit = true;
          for (let j = 0; j < duration; j++) {
            const nextSlot = appData.timeSlots[slotIndex + j];
            if (!nextSlot || nextSlot === appData.breakSlot) {
              canFit = false;
              break;
            }
          }
          if (!canFit) continue;

          // Find available faculty who can teach this subject
          const availableFaculty = appData.faculty.filter(
            (f) =>
              f.subjects.includes(subject.name) &&
              isFacultyAvailableForDuration(
                f.name,
                day,
                slot,
                duration,
                allSchedules
              )
          );
          if (availableFaculty.length === 0) continue;

          // --- NEW: Sort available faculty by workload to reduce overtime ---
          const currentLoads = calculateCurrentLoads(allSchedules);
          availableFaculty.sort((a, b) => {
            const loadA = currentLoads[a.name] || 0;
            const loadB = currentLoads[b.name] || 0;
            return loadA - loadB; // Prioritize teacher with fewer hours
          });
          // The teacher with the least workload is now at availableFaculty[0]
          const selectedFaculty = availableFaculty[0];
          // --- END NEW LOGIC ---

          // Find available classroom of the correct type
          const availableClassrooms = appData.classrooms.filter(
            (c) =>
              (c.type === subject.roomType || !subject.roomType) &&
              isClassroomAvailableForDuration(
                c.name,
                day,
                slot,
                duration,
                allSchedules
              )
          );
          if (availableClassrooms.length === 0) continue;

          // --- Assignment successful ---
          const classSession = {
            subject: subject.name,
            faculty: selectedFaculty.name, // Use the least-loaded teacher
            classroom: availableClassrooms[0].name,
            duration: duration,
            type: subject.type,
            isStart: true, // Mark this as the starting slot
          };

          // Assign the class to all slots it occupies
          for (let j = 0; j < duration; j++) {
            const currentSlot = appData.timeSlots[slotIndex + j];
            allSchedules[batch.name].schedule[day][currentSlot] = {
              ...classSession,
              isStart: j === 0, // Only the first slot is the start
            };
          }

          // Remove the assigned subject from the pool
          subjectPool.splice(i, 1);
          break; // Move to the next slot
        }
      });
    });
  });

  // Update global state
  appData.generatedTimetables = Object.values(allSchedules);
  currentGeneratedSemesterType = semesterTypeFilter;
  currentView.source = "live";
  currentView.timetables = appData.generatedTimetables;

  // Update UI
  updateTimetableHeaders();
  updateBatchSelector();

  // After generation, prompt the user to select a batch instead of auto-selecting one.
  if (appData.generatedTimetables.length > 0) {
    const colCount = appData.timeSlots.length + 1;
    document.getElementById(
      "timetableBody"
    ).innerHTML = `<tr><td colspan="${colCount}">Timetable generated. Please select a batch to view.</td></tr>`;
  }

  showNotification("Timetable generated successfully! 🎉", "success");
}

function updateBatchSelector() {
  const selector = document.getElementById("batchSelector");
  const infoLine = document.getElementById("timetable-view-info");
  let batchesToShow = [];

  if (currentUserRole !== "teacher") {
    if (currentGeneratedSemesterType) {
      batchesToShow = appData.batches.filter((batch) => {
        if (currentGeneratedSemesterType === "odd") {
          return batch.semester % 2 !== 0;
        } else {
          return batch.semester % 2 === 0;
        }
      });
      infoLine.textContent = `Showing Timetables for: ${
        currentGeneratedSemesterType.charAt(0).toUpperCase() +
        currentGeneratedSemesterType.slice(1)
      } Semesters`;
      infoLine.style.display = "block";
    } else {
      // If no specific semester type is set (e.g., after loading a saved session),
      // show all batches currently loaded in memory.
      batchesToShow = appData.batches;
      infoLine.style.display = "none"; // No specific context to show
    }
  } else {
    // For teachers, appData.batches is already filtered, so just use it.
    batchesToShow = appData.batches;
  }

  selector.innerHTML = '<option value="">Select Batch to View</option>';
  batchesToShow.forEach((batch) => {
    const option = document.createElement("option");
    option.value = batch.name;
    option.textContent = batch.name;
    selector.appendChild(option);
  });
}

function displayTimetable() {
  const selectedBatch = document.getElementById("batchSelector").value;
  const timetableBody = document.getElementById("timetableBody");
  const colCount = appData.timeSlots.length + 1;

  if (!selectedBatch) {
    timetableBody.innerHTML = `<tr><td colspan="${colCount}">Please select a batch to view.</td></tr>`;
    return;
  }

  const activeTimetables =
    currentAccessLevel === "full"
      ? currentView.timetables
      : appData.generatedTimetables;
  const timetableData = activeTimetables.find((t) => t.batch === selectedBatch);

  if (!timetableData) {
    timetableBody.innerHTML = `<tr><td colspan="${colCount}">No timetable data available for this selection.</td></tr>`;
    return;
  }

  const days = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  timetableBody.innerHTML = "";

  days.forEach((day) => {
    const row = document.createElement("tr");
    row.innerHTML = `<td style="font-weight: bold; background: var(--dark-gradient);">${day}</td>`;

    let slotsToSkip = 0;
    appData.timeSlots.forEach((slot, slotIndex) => {
      if (slotsToSkip > 0) {
        slotsToSkip--;
        return;
      }

      const classInfo = timetableData.schedule[day]?.[slot];

      if (slot === appData.breakSlot) {
        const breakCell = document.createElement("td");
        breakCell.innerHTML = `<div style="writing-mode: vertical-rl; text-orientation: mixed; margin: auto; font-weight: bold;">BREAK</div>`;
        breakCell.style.background = "var(--dark-gradient)";
        row.appendChild(breakCell);
        return;
      }

      const cell = document.createElement("td");
      if (classInfo && classInfo.isStart) {
        const duration = classInfo.duration || 1;
        cell.setAttribute("colspan", duration);
        slotsToSkip = duration - 1;

        const isTeacherViewingOthersClass =
          currentUser &&
          currentAccessLevel === "view-only" &&
          classInfo.faculty !== currentUser.name;

        if (isTeacherViewingOthersClass) {
          cell.innerHTML = `<span>-</span>`;
        } else {
          let bgGradient = "var(--primary-gradient)";
          if (classInfo.type === "Practical")
            bgGradient = "var(--success-gradient)";
          else if (classInfo.type === "Tutorial")
            bgGradient = "var(--warning-gradient)";

          const editAttributes =
            currentAccessLevel === "full"
              ? `data-action="edit" data-day="${day}" data-slot="${slot}" data-batch="${selectedBatch}"`
              : "";

          const substituteButton =
            currentUser && classInfo.faculty === currentUser.name
              ? `
              <button class="btn-slot-action" data-action="substitute" data-day="${day}" data-slot="${slot}" data-batch="${selectedBatch}">Substitute</button>
            `
              : "";

          cell.innerHTML = `
                        <div class="class-slot class-slot-merged" style="background: ${bgGradient};" ${editAttributes}>
                            <div class="class-duration-badge">${duration} Hr ${
            duration > 1 ? classInfo.type || "" : ""
          }</div>
                            <div class="class-subject">${
                              classInfo.subject
                            }</div>
                            <div class="class-details">${
                              classInfo.classroom
                            }</div>
                            <div class="class-details">${
                              classInfo.faculty
                            }</div>
                            <div class="slot-actions">
                                ${substituteButton}
                            </div>
                        </div>`;
        }
      } else if (!classInfo) {
        const clickHandler =
          currentAccessLevel === "full"
            ? `data-action="edit" data-day="${day}" data-slot="${slot}" data-batch="${selectedBatch}"`
            : "";
        cell.innerHTML = `<span ${clickHandler} style="cursor: pointer; display: block; width: 100%; height: 100%;">-</span>`;
      }

      row.appendChild(cell);
    });
    timetableBody.appendChild(row);
  });
}

// Add a single event listener to the timetable body to handle clicks
document.addEventListener("DOMContentLoaded", () => {
  const timetableBody = document.getElementById("timetableBody");
  if (timetableBody) {
    timetableBody.addEventListener("click", (event) => {
      const target = event.target.closest("[data-action]");
      if (!target) return;

      const { action, day, slot, batch } = target.dataset;

      if (action === "edit") {
        openEditModal(day, slot, batch);
      } else if (action === "substitute") {
        openSubstitutionModal(day, slot, batch);
      }
    });
  }
});

const substitutionModal = document.getElementById("substitutionRequestModal");

// Function to check faculty availability for a specific duration
function isFacultyAvailableForDuration(
  facultyName,
  day,
  startSlot,
  duration,
  allSchedules
) {
  const startIndex = appData.timeSlots.indexOf(startSlot);
  if (startIndex === -1) return false;

  for (let i = 0; i < duration; i++) {
    const currentSlot = appData.timeSlots[startIndex + i];
    if (!currentSlot || currentSlot === appData.breakSlot) return false; // Slot is invalid or a break

    // Check against all other batches in the generation process
    for (const batchName in allSchedules) {
      const schedule = allSchedules[batchName].schedule;
      const slotInfo = schedule[day]?.[currentSlot];
      if (slotInfo && slotInfo.faculty === facultyName) {
        return false; // Conflict found
      }
    }
  }
  return true; // No conflicts
}

// Function to check classroom availability for a specific duration
function isClassroomAvailableForDuration(
  classroomName,
  day,
  startSlot,
  duration,
  allSchedules
) {
  const startIndex = appData.timeSlots.indexOf(startSlot);
  if (startIndex === -1) return false;

  for (let i = 0; i < duration; i++) {
    const currentSlot = appData.timeSlots[startIndex + i];
    if (!currentSlot || currentSlot === appData.breakSlot) return false; // Slot is invalid or a break

    // Check against all other batches
    for (const batchName in allSchedules) {
      const schedule = allSchedules[batchName].schedule;
      const slotInfo = schedule[day]?.[currentSlot];
      if (slotInfo && slotInfo.classroom === classroomName) {
        return false; // Conflict found
      }
    }
  }
  return true; // No conflicts
}

function openSubstitutionModal(day, slot, batchName) {
  const timetable = appData.generatedTimetables.find(
    (t) => t.batch === batchName
  );
  const classInfo = timetable?.schedule[day]?.[slot];

  if (!classInfo || !currentUser || classInfo.faculty !== currentUser.name) {
    showNotification(
      "You can only request substitutions for your own classes.",
      "warning"
    );
    return;
  }

  substitutionModal.dataset.day = day;
  substitutionModal.dataset.slot = slot;
  substitutionModal.dataset.batch = batchName;
  substitutionModal.dataset.subject = classInfo.subject;

  document.getElementById(
    "substitutionSlotInfo"
  ).textContent = `Requesting cover for: ${classInfo.subject} on ${day}, ${slot}`;

  const substituteSelector = document.getElementById(
    "substituteTeacherSelector"
  );
  substituteSelector.innerHTML =
    '<option value="">-- Select a Teacher --</option>';

  const duration = classInfo.duration || 1;
  const availableSubstitutes = appData.faculty.filter(
    (f) =>
      f.name !== currentUser.name &&
      f.subjects.includes(classInfo.subject) &&
      isFacultyAvailableForDuration(f.name, day, slot, duration)
  );

  if (availableSubstitutes.length > 0) {
    availableSubstitutes.forEach((sub) => {
      const option = document.createElement("option");
      option.value = sub.name;
      option.textContent = sub.name;
      substituteSelector.appendChild(option);
    });
  } else {
    substituteSelector.innerHTML =
      '<option value="">-- No available teachers found --</option>';
  }

  substitutionModal.style.display = "block";
}

function closeSubstitutionModal() {
  substitutionModal.style.display = "none";
}

function sendSubstitutionRequest() {
  const toTeacherName = document.getElementById(
    "substituteTeacherSelector"
  ).value;
  if (!toTeacherName) {
    showNotification(
      "Please select a teacher to send the request to.",
      "warning"
    );
    return;
  }

  const newRequest = {
    id: Date.now(),
    fromTeacher: currentUser.name,
    toTeacher: toTeacherName,
    day: substitutionModal.dataset.day,
    slot: substitutionModal.dataset.slot,
    batch: substitutionModal.dataset.batch,
    subject: substitutionModal.dataset.subject,
    status: "pending",
  };

  appData.substitutionRequests.push(newRequest);
  showNotification(`Substitution request sent to ${toTeacherName}.`, "success");
  closeSubstitutionModal();
}

function renderSubstitutionRequests() {
  if (!currentUser) return;

  const container = document.getElementById("requestsListContainer");
  const pendingRequests = appData.substitutionRequests.filter(
    (req) => req.toTeacher === currentUser.name && req.status === "pending"
  );

  const badge = document.getElementById("requestNotificationBadge");
  if (pendingRequests.length > 0) {
    badge.textContent = pendingRequests.length;
    badge.style.display = "inline-block";
  } else {
    badge.style.display = "none";
  }

  if (pendingRequests.length === 0) {
    container.innerHTML = "<p>You have no pending substitution requests.</p>";
    return;
  }

  container.innerHTML = "";
  pendingRequests.forEach((req) => {
    const card = document.createElement("div");
    card.className = "request-card glass";
    card.innerHTML = `
            <div class="request-info">
                <p><strong>From:</strong> ${req.fromTeacher}</p>
                <p><strong>Class:</strong> ${req.subject} (${req.batch})</p>
                <p><strong>When:</strong> ${req.day}, ${req.slot}</p>
            </div>
            <div class="request-actions">
                <button class="btn btn-success" onclick="handleRequest(${req.id}, true)">Accept</button>
                <button class="btn btn-warning" onclick="handleRequest(${req.id}, false)">Reject</button>
            </div>
        `;
    container.appendChild(card);
  });
}

// *** This entire function has been rewritten for clarity and correctness. ***
function handleRequest(requestId, isAccepted) {
  const request = appData.substitutionRequests.find((r) => r.id === requestId);
  if (!request) return;

  if (isAccepted) {
    const timetable = appData.generatedTimetables.find(
      (t) => t.batch === request.batch
    );
    const classInfo = timetable?.schedule[request.day]?.[request.slot];

    if (!timetable || !classInfo) {
      showNotification("Error: Could not find the class to update.", "warning");
      return;
    }

    const acceptingTeacher = request.toTeacher;
    const duration = classInfo.duration || 1;
    const startIndex = appData.timeSlots.indexOf(request.slot);

    if (startIndex === -1) {
      showNotification(
        "An internal error occurred (invalid time slot).",
        "warning"
      );
      return;
    }

    // Perform a direct, self-contained conflict check that is logically identical
    // to the check used when the request was created. This guarantees consistency.
    for (let i = 0; i < duration; i++) {
      const currentSlotIndex = startIndex + i;
      if (currentSlotIndex >= appData.timeSlots.length) break;
      const currentSlot = appData.timeSlots[currentSlotIndex];
      if (currentSlot === appData.breakSlot) continue;

      for (const tt of appData.generatedTimetables) {
        const slotInfo = tt.schedule[request.day]?.[currentSlot];

        // A conflict exists if the accepting teacher is found in any class at the same time.
        // The slot being substituted is occupied by the requesting teacher (`fromTeacher`),
        // so this check will correctly ignore that slot and only find true conflicts.
        if (slotInfo && slotInfo.faculty === acceptingTeacher) {
          showNotification(
            `Cannot accept: You have a conflicting class (${slotInfo.subject}) in batch ${tt.batch} at ${currentSlot}.`,
            "warning"
          );
          return; // Exit on the first conflict found.
        }
      }
    }

    // --- Success Path ---
    // If the loops complete, no conflicts were found.
    classInfo.faculty = acceptingTeacher;
    request.status = "accepted";

    const logMessage = `<strong>${acceptingTeacher}</strong> accepted a substitution request from <strong>${request.fromTeacher}</strong> for the class "<strong>${request.subject}</strong>" on ${request.day} at ${request.slot}.`;
    logActivity(logMessage);

    showNotification(
      `Request accepted! You are now scheduled for ${request.subject}.`,
      "success"
    );

    // *** Auto-update the published timetable after a change ***
    updatePublishedTimetable();
    // *** END OF ADDED FEATURE ***

    // Refresh the timetable view if the user is looking at the affected batch
    if (document.getElementById("batchSelector").value === request.batch) {
      displayTimetable();
    }
  } else {
    request.status = "rejected";
    showNotification("Request has been rejected.", "warning");
  }

  renderSubstitutionRequests();
}

/**
 * This function silently updates the timetable stored in localStorage.
 * It's called after a substitution is accepted to make the change permanent
 * for all users without requiring an admin to manually re-publish.
 */
function updatePublishedTimetable() {
  // Ensure there are timetables in memory to save.
  if (appData.generatedTimetables.length === 0) {
    console.error(
      "Attempted to update published timetable, but no generated timetables exist in memory."
    );
    return;
  }

  // 1. Load the current published data to get the full batch list and semester type.
  const existingDataString = localStorage.getItem("publishedTimetableData");
  if (!existingDataString) {
    console.error(
      "Cannot update published timetable: No existing published data found to reference."
    );
    return;
  }
  const existingData = JSON.parse(existingDataString);

  // 2. Creating the new data object, using the existing full batch list and semester type.
  //    Only the 'timetables' key is updated from the current app memory.
  const dataToStore = {
    timetables: appData.generatedTimetables, // Use the MODIFIED timetables from memory
    batches: existingData.batches, // Use the UNMODIFIED full list of batches from storage
    semesterType: existingData.semesterType, // Use the UNMODIFIED semester type from storage
  };

  // 3. Save the updated object back to localStorage.
  localStorage.setItem("publishedTimetableData", JSON.stringify(dataToStore));
  console.log(
    "Published timetable was automatically updated with substitution changes."
  );
}

function publishTimetable() {
  if (appData.generatedTimetables.length === 0) {
    showNotification(
      "Please generate timetables before publishing.",
      "warning"
    );
    return;
  }

  if (!currentGeneratedSemesterType) {
    showNotification(
      "Cannot publish. Please generate a timetable for a specific semester type first.",
      "warning"
    );
    return;
  }

  // The full appData.batches is now saved, not a simplified version.
  const dataToStore = {
    timetables: appData.generatedTimetables,
    batches: appData.batches, // Save the complete batch data
    semesterType: currentGeneratedSemesterType,
  };

  localStorage.setItem("publishedTimetableData", JSON.stringify(dataToStore));
  showNotification(
    `Timetables for ${currentGeneratedSemesterType} semesters have been published successfully!`,
    "success"
  );
}

function loadPublishedTimetable() {
  const dataString = localStorage.getItem("publishedTimetableData");
  const timetableBody = document.getElementById("timetableBody");
  const selector = document.getElementById("batchSelector");
  const infoLine = document.getElementById("timetable-view-info");
  const colCount = appData.timeSlots.length + 1;

  if (dataString) {
    const storedData = JSON.parse(dataString);
    appData.generatedTimetables = storedData.timetables;

    const publishedSemesterType = storedData.semesterType;
    currentGeneratedSemesterType = publishedSemesterType;

    // 1. Load the complete batch data from the 'batches' key.
    const allPublishedBatches = storedData.batches || [];

    // 2. Filter batches based on role and semester type.
    if (currentUserRole === "teacher") {
      // For teachers, first find which batches they teach in.
      const teacherBatches = new Set();
      appData.generatedTimetables.forEach((tt) => {
        for (const day in tt.schedule) {
          for (const slot in tt.schedule[day]) {
            const classInfo = tt.schedule[day][slot];
            if (classInfo && classInfo.faculty === currentUser.name) {
              teacherBatches.add(tt.batch);
            }
          }
        }
      });
      // Then, filter the main batch list to only include those batches.
      appData.batches = allPublishedBatches.filter((b) =>
        teacherBatches.has(b.name)
      );
    } else {
      // For other viewers (like students), just filter by semester.
      appData.batches = allPublishedBatches.filter((batch) => {
        if (publishedSemesterType === "odd") {
          return batch.semester % 2 !== 0;
        } else if (publishedSemesterType === "even") {
          return batch.semester % 2 === 0;
        }
        return false;
      });
    }

    if (publishedSemesterType) {
      infoLine.textContent = `Published Timetables for: ${
        publishedSemesterType.charAt(0).toUpperCase() +
        publishedSemesterType.slice(1)
      } Semesters`;
      infoLine.style.display = "block";
    } else {
      infoLine.style.display = "none";
    }

    updateBatchSelector();
    timetableBody.innerHTML = `<tr><td colspan="${colCount}">Please select a batch to view the timetable.</td></tr>`;
  } else {
    selector.innerHTML = '<option value="">Not Available</option>';
    timetableBody.innerHTML = `<tr><td colspan="${colCount}" style="text-align: center; padding: 40px;">No timetable has been published by the administration yet.</td></tr>`;
    infoLine.style.display = "none";
  }
}

function switchTab(tabId) {
  document
    .querySelectorAll(".tab-content")
    .forEach((tab) => tab.classList.remove("active"));
  document
    .querySelectorAll(".nav-tab")
    .forEach((nav) => nav.classList.remove("active"));
  document.getElementById(tabId)?.classList.add("active");
  document
    .querySelector(`.nav-tab[data-tab="${tabId}"]`)
    ?.classList.add("active");

  // Special handling for teacher's view tab to ensure their timetable is shown
  if (tabId === "view" && currentUserRole === "teacher") {
    // The batch selector is already filtered, so we just need to trigger the display.
    // If there's only one batch, auto-select it.
    // FIX: Do not auto-select or auto-display. Let the user choose.
    const colCount = (appData.timeSlots?.length || 7) + 1;
    document.getElementById(
      "timetableBody"
    ).innerHTML = `<tr><td colspan="${colCount}">Please select a batch to view your timetable.</td></tr>`;
  }
  // For roles other than teacher, reset the view tab to its default state
  if (tabId === "view" && currentUserRole !== "teacher") {
    document.getElementById("batchSelector").value = "";
    const colCount = (appData.timeSlots?.length || 7) + 1;
    // Clear the publish button text when switching to a non-admin view
    const publishButton = document.getElementById("publishButton");
    if (publishButton) publishButton.textContent = "Publish this Timetable";

    document.getElementById(
      "timetableBody"
    ).innerHTML = `<tr><td colspan="${colCount}">Please select a batch to view.</td></tr>`;
  }

  if (tabId === "requests") {
    renderSubstitutionRequests();
  }
  if (tabId === "activity") {
    renderActivityLog();
  }
  // Handle leave tabs
  if (tabId === "leave") {
    renderLeaveBalanceForTeacher();
    renderLeaveRequestsForTeacher();
  }
  if (tabId === "leave-management") {
    renderLeaveRequestsForManager();
  }
  if (tabId === "overtime") {
    renderOvertimeReport();
  }
  if (tabId === "attendance-admin") {
    renderAttendanceForAdmin();
  }
  if (tabId === "attendance-student") {
    // When student clicks their tab, generate the report
    // Also ensure event listeners are attached if not already
    initializeStudentAttendanceView();
    generateStudentAttendanceReport();
  }
  // NEW: Populate selectors when switching to the new attendance tab
  if (tabId === "mark-attendance") {
    populateMarkAttendanceSelectors();
  }
}

/**
 * Finds the first visible navigation tab and switches to it.
 * This ensures the user always lands on a relevant screen after login.
 */
function switchToFirstVisibleTab() {
  const navTabs = document.querySelectorAll(".nav-tab");
  for (const tab of navTabs) {
    // An element is visible if its offsetParent is not null.
    if (tab.offsetParent !== null && tab.dataset.tab) {
      switchTab(tab.dataset.tab);
      return; // Exit after switching to the first one found
    }
  }
  switchTab("dashboard"); // Fallback just in case
}

function showInputForm() {
  const selectedValue = document.getElementById("smartInputSelector").value;
  document
    .querySelectorAll(".input-form")
    .forEach((form) => (form.style.display = "none"));
  if (selectedValue) {
    document.getElementById(`${selectedValue}-form`).style.display = "block";
  }
}

function viewLiveTimetable() {
  switchTab("view");
  currentView.source = "live";
  currentView.timetables = appData.generatedTimetables;
  updateBatchSelector();
  const colCount = appData.timeSlots.length + 1;
  if (appData.generatedTimetables.length === 0) {
    document.getElementById(
      "timetableBody"
    ).innerHTML = `<tr><td colspan="${colCount}" style="text-align: center; padding: 40px;">🤖 Generate a timetable first to view results</td></tr>`;
  } else {
    document.getElementById(
      "timetableBody"
    ).innerHTML = `<tr><td colspan="${colCount}">Now viewing the live generated version.<br>Please select a batch.</td></tr>`;
  }
  showNotification("Switched to live timetable view.", "success");
}

function saveCurrentTimetable() {
  if (appData.generatedTimetables.length === 0) {
    showNotification("Generate a timetable first before saving.", "warning");
    return;
  }
  const sessionName = prompt(
    "Enter a name for this timetable session:",
    `Session - ${new Date().toLocaleDateString()}`
  );
  if (!sessionName) {
    showNotification("Save operation cancelled.", "warning");
    return;
  }
  const sessionData = {
    classrooms: JSON.parse(JSON.stringify(appData.classrooms)),
    subjects: JSON.parse(JSON.stringify(appData.subjects)),
    faculty: JSON.parse(JSON.stringify(appData.faculty)),
    batches: JSON.parse(JSON.stringify(appData.batches)),
    generatedTimetables: JSON.parse(
      JSON.stringify(appData.generatedTimetables)
    ),
    semesterType: currentGeneratedSemesterType,
  };
  const saveObject = {
    id: Date.now(),
    name: sessionName,
    timestamp: new Date().toLocaleString(),
    data: sessionData,
  };
  appData.savedTimetables.unshift(saveObject);
  localStorage.setItem(
    "savedTimetableSessions",
    JSON.stringify(appData.savedTimetables)
  );
  updateSavedTimetablesList();
  showNotification(
    `Timetable session '${sessionName}' has been saved!`,
    "success"
  );
}

function loadSavedTimetables() {
  const storedSaves = localStorage.getItem("savedTimetableSessions");
  if (storedSaves) {
    appData.savedTimetables = JSON.parse(storedSaves);
  }
  updateSavedTimetablesList();
}

function updateSavedTimetablesList() {
  const container = document.getElementById("savedTimetablesListNav");
  if (!container) return;
  container.innerHTML = "";
  const header = document.createElement("div");
  header.textContent = "Saved Sessions";
  header.className = "dropdown-item-header";
  container.appendChild(header);
  if (appData.savedTimetables.length === 0) {
    const noSavesMsg = document.createElement("span");
    noSavesMsg.textContent = "No saved sessions yet.";
    noSavesMsg.style.padding = "12px 16px";
    noSavesMsg.style.opacity = "0.7";
    noSavesMsg.style.display = "block";
    container.appendChild(noSavesMsg);
    return;
  }
  appData.savedTimetables.forEach((saved) => {
    const button = document.createElement("div");
    button.className = "dropdown-item";
    button.style.display = "flex";
    button.style.justifyContent = "space-between";
    button.style.alignItems = "center";
    const infoDiv = document.createElement("div");
    infoDiv.style.cursor = "pointer";
    infoDiv.onclick = () => loadSavedSession(saved.id);
    const nameSpan = document.createElement("span");
    nameSpan.textContent = saved.name;
    nameSpan.style.fontWeight = "bold";
    infoDiv.appendChild(nameSpan);
    button.appendChild(infoDiv);
    const deleteBtn = document.createElement("i");
    deleteBtn.className = "fa-solid fa-trash";
    deleteBtn.style.cursor = "pointer";
    deleteBtn.style.color = "#ffb3b3";
    deleteBtn.title = `Delete '${saved.name}'`;
    deleteBtn.onclick = (e) => {
      e.stopPropagation();
      if (
        confirm(
          `Are you sure you want to delete the saved session "${saved.name}"?`
        )
      ) {
        deleteSavedSession(saved.id);
      }
    };
    button.appendChild(deleteBtn);
    container.appendChild(button);
  });
}

function loadSavedSession(id) {
  const session = appData.savedTimetables.find((s) => s.id === id);
  if (!session) {
    showNotification("Could not find the selected saved session.", "warning");
    return;
  }
  appData.classrooms = session.data.classrooms;
  appData.subjects = session.data.subjects;
  appData.faculty = session.data.faculty;
  appData.batches = session.data.batches;
  appData.generatedTimetables = session.data.generatedTimetables;

  // Restore the semester type from the saved session
  currentGeneratedSemesterType = session.data.semesterType || null;

  updateClassroomsList();
  updateSubjectsList();
  updateFacultyList();
  updateBatchesList();
  updateDashboardMetrics();

  currentView.source = "live"; // Treat loaded data as the new "live" data to edit
  currentView.timetables = appData.generatedTimetables;

  updateBatchSelector();
  switchTab("view");
  const colCount = appData.timeSlots.length + 1;
  document.getElementById(
    "timetableBody"
  ).innerHTML = `<tr><td colspan="${colCount}">Loaded session '${session.name}'.<br>Please select a batch to view and modify.</td></tr>`;
  showNotification(`Successfully loaded session: ${session.name}`, "success");
}

function deleteSavedSession(id) {
  appData.savedTimetables = appData.savedTimetables.filter((s) => s.id !== id);
  localStorage.setItem(
    "savedTimetableSessions",
    JSON.stringify(appData.savedTimetables)
  );
  updateSavedTimetablesList();
  showNotification("Saved session deleted successfully.", "warning");
}

const editModal = document.getElementById("editSlotModal");

function isFacultyAvailable(facultyName, day, slot) {
  for (const tt of appData.generatedTimetables) {
    const slotInfo = tt.schedule[day]?.[slot];
    if (slotInfo && slotInfo.faculty === facultyName) {
      return false;
    }
  }
  return true;
}

function isClassroomAvailable(classroomName, day, slot, subjectType) {
  // First check if room type matches subject type if provided
  if (subjectType) {
    const classroom = appData.classrooms.find((c) => c.name === classroomName);
    if (!classroom || classroom.type !== subjectType) {
      return false; // Room type doesn't match subject requirements
    }
  }

  // Then check if room is already scheduled
  for (const tt of appData.generatedTimetables) {
    const slotInfo = tt.schedule[day]?.[slot];
    if (slotInfo && slotInfo.classroom === classroomName) {
      return false; // Classroom is busy
    }
  }
  return true; // Classroom is free
}

function displayAvailableFaculty(day, slot) {
  const listContainer = document.getElementById("availableFacultyList");
  listContainer.innerHTML = "";
  const startIndex = appData.timeSlots.indexOf(slot);
  if (startIndex === -1) {
    listContainer.innerHTML =
      '<div class="item-entry">Invalid time slot selected.</div>';
    return;
  }
  const busyFaculty = new Set();
  appData.generatedTimetables.forEach((tt) => {
    const classInfo = tt.schedule[day]?.[slot];
    if (classInfo && classInfo.faculty) {
      busyFaculty.add(classInfo.faculty);
    }
  });
  const availableFaculty = appData.faculty.filter(
    (f) => !busyFaculty.has(f.name)
  );
  if (availableFaculty.length === 0) {
    listContainer.innerHTML =
      '<div class="item-entry" style="justify-content: center;">No faculty are available at this time.</div>';
    return;
  }
  availableFaculty.forEach((faculty) => {
    let consecutiveFreeSlots = 0;
    for (let i = startIndex; i < appData.timeSlots.length; i++) {
      const currentSlot = appData.timeSlots[i];
      if (currentSlot === appData.breakSlot) continue;
      if (isFacultyAvailable(faculty.name, day, currentSlot)) {
        consecutiveFreeSlots++;
      } else {
        break;
      }
    }
    const div = document.createElement("div");
    div.className = "item-entry";
    div.innerHTML = `
            <span><strong>${faculty.name}</strong></span>
            <span style="color: #a7ffa7;">Free for ${consecutiveFreeSlots} hour${
      consecutiveFreeSlots > 1 ? "s" : ""
    }</span>
        `;
    listContainer.appendChild(div);
  });
}

function displayAvailableClassrooms(day, slot) {
  const listContainer = document.getElementById("availableClassroomsList");
  listContainer.innerHTML = ""; // Clear previous list

  const startIndex = appData.timeSlots.indexOf(slot);
  if (startIndex === -1) {
    listContainer.innerHTML =
      '<div class="item-entry">Invalid time slot selected.</div>';
    return;
  }

  // Get the selected subject to filter rooms by type
  const selectedSubject = document.getElementById("editSubject").value;
  const subjectData = appData.subjects.find((s) => s.name === selectedSubject);
  const requiredRoomType = subjectData ? subjectData.roomType : null;

  // Find all classrooms that are busy in the current slot
  const busyClassrooms = new Set();
  appData.generatedTimetables.forEach((tt) => {
    const classInfo = tt.schedule[day]?.[slot];
    if (classInfo && classInfo.classroom) {
      busyClassrooms.add(classInfo.classroom);
    }
  });

  // Filter for classrooms that are not busy and match the required type
  const availableClassrooms = appData.classrooms.filter(
    (c) =>
      !busyClassrooms.has(c.name) &&
      (!requiredRoomType || c.type === requiredRoomType) // roomType must match exactly
  );

  if (availableClassrooms.length === 0) {
    listContainer.innerHTML =
      '<div class="item-entry" style="justify-content: center;">No classrooms are available at this time.</div>';
    return;
  }

  // For each available classroom, calculate how long it remains free
  availableClassrooms.forEach((classroom) => {
    let consecutiveFreeSlots = 0;
    for (let i = startIndex; i < appData.timeSlots.length; i++) {
      const currentSlot = appData.timeSlots[i];
      if (currentSlot === appData.breakSlot) continue;

      if (isClassroomAvailable(classroom.name, day, currentSlot)) {
        consecutiveFreeSlots++;
      } else {
        break; // Stop counting once a busy slot is found
      }
    }

    const div = document.createElement("div");
    div.className = "item-entry";
    div.innerHTML = `
      <span><strong>${classroom.name}</strong> (${classroom.type})</span>
      <span style="color: #a7ffa7;">Free for ${consecutiveFreeSlots} hour${
      consecutiveFreeSlots > 1 ? "s" : ""
    }</span>`;
    listContainer.appendChild(div);
  });
}

function calculateAllFacultyLoads() {
  const facultyLoads = {};
  appData.faculty.forEach((f) => (facultyLoads[f.name] = 0));
  appData.generatedTimetables.forEach((timetable) => {
    Object.values(timetable.schedule).forEach((daySchedule) => {
      Object.values(daySchedule).forEach((slotInfo) => {
        if (
          slotInfo &&
          slotInfo.isStart &&
          slotInfo.faculty &&
          facultyLoads.hasOwnProperty(slotInfo.faculty)
        ) {
          facultyLoads[slotInfo.faculty] += slotInfo.duration || 1;
        }
      });
    });
  });
  return facultyLoads;
}

function openEditModal(day, slot, batchName) {
  if (!batchName) return;
  const conflictBox = document.getElementById("conflictMessage");
  conflictBox.style.display = "none";
  conflictBox.innerHTML = "";
  const timetable = appData.generatedTimetables.find(
    (t) => t.batch === batchName
  );
  const classInfo = timetable?.schedule[day]?.[slot];
  editModal.dataset.day = day;
  editModal.dataset.slot = slot;
  editModal.dataset.batch = batchName;
  editModal.dataset.isExistingClass = !!classInfo;
  document.getElementById(
    "editingSlotInfo"
  ).textContent = `Editing: ${day}, ${slot} for ${batchName}`;
  populateDropdown(
    "editSubject",
    appData.subjects.map((s) => s.name),
    classInfo?.subject
  );
  populateDropdown(
    "editFaculty",
    appData.faculty.map((f) => f.name),
    classInfo?.faculty
  );
  populateDropdown(
    "editClassroom",
    appData.classrooms.map((c) => c.name),
    classInfo?.classroom
  );
  document.getElementById("editDuration").value = classInfo?.duration || 1;
  updateModalSuggestions();
  updateFacultyLoadDisplay();
  displayAvailableFaculty(day, slot);
  updateClassroomSuggestion();
  displayAvailableClassrooms(day, slot);
  editModal.style.display = "block";
}

function updateFacultyLoadDisplay() {
  const facultyName = document.getElementById("editFaculty").value;
  const loadInfoContainer = document.getElementById("facultyLoadInfo");
  if (!facultyName) {
    loadInfoContainer.innerHTML = "";
    return;
  }
  const allLoads = calculateAllFacultyLoads();
  const facultyData = appData.faculty.find((f) => f.name === facultyName);
  if (!facultyData) {
    loadInfoContainer.innerHTML = "";
    return;
  }
  const currentLoad = allLoads[facultyName] || 0;
  const maxHours = facultyData.maxHoursPerWeek;
  const remainingHours = maxHours - currentLoad;
  let statusHTML;
  if (remainingHours >= 0) {
    statusHTML = `<span class="load-metric healthy"><strong>${remainingHours}</strong> hours available</span>`;
  } else {
    statusHTML = `<span class="load-metric overtime"><strong>${Math.abs(
      remainingHours
    )}</strong> hours overtime</span>`;
  }
  loadInfoContainer.innerHTML = `
        <span class="load-metric">Current Load: <strong>${currentLoad}h</strong></span>
        <span class="load-metric">Max Load: <strong>${maxHours}h</strong></span>
        ${statusHTML}
    `;
}

function updateModalSuggestions() {
  const isExisting = editModal.dataset.isExistingClass === "true";
  if (isExisting) {
    getTeacherSubstitutionSuggestion();
  } else {
    getEmptySlotSuggestions();
  }
}

function getEmptySlotSuggestions() {
  const day = editModal.dataset.day;
  const slot = editModal.dataset.slot;
  const suggestionContainer = document.getElementById("smartSuggestion");
  const neededSubject =
    appData.subjects[Math.floor(Math.random() * appData.subjects.length)];
  const qualifiedAndAvailableFaculty = appData.faculty.filter(
    (f) =>
      f.subjects.includes(neededSubject.name) &&
      isFacultyAvailable(f.name, day, slot)
  );
  if (qualifiedAndAvailableFaculty.length > 0) {
    suggestionContainer.innerHTML = `
            <svg class="suggestion-icon" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path></svg>
            <span><strong>Suggestion:</strong> Schedule <strong>${neededSubject.name}</strong> with <strong>${qualifiedAndAvailableFaculty[0].name}</strong>, who is qualified and available.</span>`;
    suggestionContainer.style.display = "flex";
  } else {
    suggestionContainer.innerHTML = `
            <svg class="suggestion-icon" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path></svg>
            <span>No available teachers found for suggested subjects at this time.</span>`;
    suggestionContainer.style.display = "flex";
  }
}

function getTeacherSubstitutionSuggestion() {
  const subjectName = document.getElementById("editSubject").value;
  const currentFaculty = document.getElementById("editFaculty").value;
  const day = editModal.dataset.day;
  const slot = editModal.dataset.slot;
  const suggestionContainer = document.getElementById("smartSuggestion");
  if (!subjectName || !currentFaculty) {
    suggestionContainer.style.display = "none";
    return;
  }
  const availableSubstitutes = appData.faculty.filter(
    (f) =>
      f.name !== currentFaculty &&
      f.subjects.includes(subjectName) &&
      isFacultyAvailable(f.name, day, slot)
  );
  if (availableSubstitutes.length > 0) {
    suggestionContainer.innerHTML = `
             <svg class="suggestion-icon" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path></svg>
            <span><strong>Substitution Idea:</strong> <strong>${availableSubstitutes[0].name}</strong> is qualified and available to teach this class.</span>`;
    suggestionContainer.style.display = "flex";
  } else {
    suggestionContainer.innerHTML = `
             <svg class="suggestion-icon" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path></svg>
            <span>No other qualified and available teachers for this slot.</span>`;
    suggestionContainer.style.display = "flex";
  }
}

function updateClassroomSuggestion() {
  const day = editModal.dataset.day;
  const slot = editModal.dataset.slot;
  const suggestionContainer = document.getElementById("classroomSuggestion");

  const busyClassrooms = new Set();
  appData.generatedTimetables.forEach((tt) => {
    const classInfo = tt.schedule[day]?.[slot];
    if (classInfo && classInfo.classroom) {
      busyClassrooms.add(classInfo.classroom);
    }
  });

  const availableClassroom = appData.classrooms.find(
    (c) => !busyClassrooms.has(c.name)
  );

  if (availableClassroom) {
    suggestionContainer.innerHTML = `
            <svg class="suggestion-icon" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path></svg>
            <span><strong>Suggestion:</strong> Classroom <strong>${availableClassroom.name}</strong> is available for this slot.</span>`;
    suggestionContainer.style.display = "flex";
  } else {
    suggestionContainer.style.display = "none";
  }
}

function populateDropdown(selectId, options, selectedValue) {
  const select = document.getElementById(selectId);
  select.innerHTML = '<option value="">-- None --</option>';
  options.forEach((optionText) => {
    const option = document.createElement("option");
    option.value = optionText;
    option.textContent = optionText;
    if (optionText === selectedValue) {
      option.selected = true;
    }
    select.appendChild(option);
  });
}

function closeEditModal() {
  editModal.style.display = "none";
  const conflictBox = document.getElementById("conflictMessage");
  conflictBox.style.display = "none";
  conflictBox.innerHTML = "";
  document.getElementById("classroomSuggestion").style.display = "none";
}

// This function is for the admin "Edit Slot" modal. It has been restored to a stable version.
function checkForConflicts(details) {
  const { day, slot, faculty, classroom, batch, subject } = details;
  const conflictMessages = [];

  // Check if classroom type matches subject requirements
  const subjectData = appData.subjects.find((s) => s.name === subject);
  const classroomData = appData.classrooms.find((c) => c.name === classroom);
  if (subjectData && classroomData && subjectData.type !== classroomData.type) {
    conflictMessages.push(
      `Room type mismatch: ${subject} requires a ${subjectData.type} room, but ${classroom} is a ${classroomData.type} room.`
    );
  }
  for (const tt of appData.generatedTimetables) {
    if (tt.batch === batch) continue;

    const slotInfo = tt.schedule[day]?.[slot];
    if (slotInfo) {
      if (slotInfo.faculty === faculty) {
        conflictMessages.push(
          `Conflict: <strong>${faculty}</strong> is already assigned to batch <strong>${tt.batch}</strong> at this time.`
        );
      }
      if (slotInfo.classroom === classroom) {
        conflictMessages.push(
          `Conflict: Classroom <strong>${classroom}</strong> is already occupied by batch <strong>${tt.batch}</strong> at this time.`
        );
      }
    }
  }
  return {
    hasConflict: conflictMessages.length > 0,
    messages: conflictMessages,
  };
}

function saveManualChanges() {
  const day = editModal.dataset.day;
  const slot = editModal.dataset.slot;
  const batchName = editModal.dataset.batch;
  const newSubjectName = document.getElementById("editSubject").value;
  const newFaculty = document.getElementById("editFaculty").value;
  const newClassroom = document.getElementById("editClassroom").value;
  const newDuration = parseInt(document.getElementById("editDuration").value);

  // Get subject and classroom data to check room type compatibility
  const subjectData = appData.subjects.find((s) => s.name === newSubjectName);
  const classroomData = appData.classrooms.find((c) => c.name === newClassroom);
  if (subjectData && classroomData && subjectData.type !== classroomData.type) {
    showNotification(
      `Error: ${newSubjectName} requires a ${subjectData.type} room, but ${newClassroom} is a ${classroomData.type} room.`,
      "warning"
    );
    return;
  }
  const conflictBox = document.getElementById("conflictMessage");
  if (!newSubjectName || !newFaculty || !newClassroom) {
    showNotification("To save a slot, all fields must be selected.", "warning");
    return;
  }
  const startIndex = appData.timeSlots.indexOf(slot);
  const timetable = appData.generatedTimetables.find(
    (t) => t.batch === batchName
  );
  const originalClassInfo = { ...timetable.schedule[day]?.[slot] };
  if (originalClassInfo && Object.keys(originalClassInfo).length > 0) {
    const originalDuration = originalClassInfo.duration || 1;
    for (let i = 0; i < originalDuration; i++) {
      if (startIndex + i < appData.timeSlots.length) {
        delete timetable.schedule[day][appData.timeSlots[startIndex + i]];
      }
    }
  }
  for (let i = 0; i < newDuration; i++) {
    const currentSlot = appData.timeSlots[startIndex + i];
    if (!currentSlot) {
      showNotification(
        `Error: Duration of ${newDuration} hours exceeds timetable limits.`,
        "warning"
      );
      if (originalClassInfo) timetable.schedule[day][slot] = originalClassInfo;
      return;
    }
    if (currentSlot === appData.breakSlot) {
      showNotification(
        "Error: Cannot schedule a class over a break.",
        "warning"
      );
      if (originalClassInfo) timetable.schedule[day][slot] = originalClassInfo; // Restore
      return;
    }

    const conflictResult = checkForConflicts({
      batch: batchName,
      day: day,
      slot: currentSlot,
      faculty: newFaculty,
      classroom: newClassroom,
      subject: newSubjectName,
    });
    if (conflictResult.hasConflict) {
      conflictBox.innerHTML = conflictResult.messages.join("<br>");
      conflictBox.style.display = "block";
      if (originalClassInfo && Object.keys(originalClassInfo).length > 0)
        timetable.schedule[day][slot] = originalClassInfo;
      return;
    }
  }
  conflictBox.style.display = "none";
  conflictBox.innerHTML = "";
  const subjectDetails = appData.subjects.find(
    (s) => s.name === newSubjectName
  );
  for (let i = 0; i < newDuration; i++) {
    const classInfo = {
      subject: newSubjectName,
      faculty: newFaculty,
      classroom: newClassroom,
      type: subjectDetails?.type || "Theory",
      duration: newDuration,
      isStart: i === 0,
    };
    timetable.schedule[day][appData.timeSlots[startIndex + i]] = classInfo;
  }
  showNotification(`Slot updated for ${batchName}!`, "success");
  closeEditModal();
  displayTimetable();
  renderOvertimeReport();
}

function clearSlot() {
  const day = editModal.dataset.day;
  const slot = editModal.dataset.slot;
  const batchName = editModal.dataset.batch;
  const timetable = appData.generatedTimetables.find(
    (t) => t.batch === batchName
  );
  if (timetable?.schedule[day]?.[slot]) {
    const classInfo = timetable.schedule[day][slot];
    const duration = classInfo.duration || 1;
    const startIndex = appData.timeSlots.indexOf(slot);
    if (startIndex !== -1) {
      for (let i = 0; i < duration; i++) {
        if (startIndex + i < appData.timeSlots.length) {
          delete timetable.schedule[day][appData.timeSlots[startIndex + i]];
        }
      }
    }
    showNotification(`Slot cleared for ${batchName}.`, "success");
  }
  closeEditModal();
  displayTimetable();
  renderOvertimeReport();
}

function updateInsights() {
  document.getElementById("efficiencyScore").textContent =
    Math.floor(Math.random() * 20 + 80) + "%";
  document.getElementById("satisfactionIndex").textContent =
    Math.floor(Math.random() * 15 + 85) + "%";
  document.getElementById("predictiveAccuracy").textContent =
    Math.floor(Math.random() * 10 + 90) + "%";
  document.getElementById("resourceOptimization").textContent =
    Math.floor(Math.random() * 25 + 75) + "%";
}

function generateAIInsights() {
  const insights = [
    "AI optimized class distribution for maximum learning efficiency",
    "Smart room allocation reduces transition time by 40%",
    "Balanced faculty workload ensures 95% satisfaction rate",
    "Tutorial sessions strategically placed after theory classes",
  ];

  if (appData.faculty.length > 0) {
    const facultyWithHighLeaves = [...appData.faculty].sort(
      (a, b) => (b.leavesPerYear || 0) - (a.leavesPerYear || 0)
    )[0];
    if (
      facultyWithHighLeaves &&
      (facultyWithHighLeaves.leavesPerYear || 0) > 12
    ) {
      insights.push(
        `Consider backup teachers for subjects taught by <strong>${facultyWithHighLeaves.name}</strong> due to a higher average leave count.`
      );
    }
  }

  const container = document.getElementById("aiInsights");
  if (!container) return;
  container.innerHTML = "";
  insights.forEach((insight) => {
    const div = document.createElement("div");
    div.className = "suggestion-item";
    div.innerHTML = `<svg class="suggestion-icon" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg><span>${insight}</span>`;
    container.appendChild(div);
  });
}

function triggerAIAnalysis() {
  setTimeout(() => {
    generateAIInsights();
    updateInsights();
  }, 500);
}

function startVoiceInput(fieldId) {
  if (!recognition) {
    showNotification("Voice recognition not supported", "warning");
    return;
  }
  recognition.onresult = (event) => {
    document.getElementById(fieldId).value = event.results[0][0].transcript;
    showNotification("Voice input captured!", "success");
  };
  recognition.onerror = (event) =>
    showNotification(`Voice recognition error: ${event.error}`, "warning");
  recognition.start();
  showNotification("Listening... Speak now", "success");
}

function toggleVoiceAssistant() {
  voiceActive = !voiceActive;
  const button = document.querySelector(".floating-action");
  if (voiceActive) {
    button.style.background = "var(--warning-gradient)";
    button.style.animation = "voicePulse 1s infinite";
    showNotification("Voice assistant activated!", "success");
    if (recognition) {
      recognition.continuous = true;
      recognition.onresult = (event) =>
        processVoiceCommand(
          event.results[event.results.length - 1][0].transcript.toLowerCase()
        );
      recognition.start();
    }
  } else {
    button.style.background = "var(--success-gradient)";
    button.style.animation = "none";
    showNotification("Voice assistant deactivated", "warning");
    if (recognition) recognition.stop();
  }
}

function processVoiceCommand(command) {
  if (command.includes("dashboard")) switchTab("dashboard");
  else if (command.includes("input")) switchTab("input");
  else if (command.includes("generate")) switchTab("generate");
  else if (command.includes("quick")) runQuickOptimization();
  else if (command.includes("deep")) runDeepOptimization();
}

function exportTimetable() {
  const selectedBatch = document.getElementById("batchSelector").value;
  if (!selectedBatch) {
    showNotification("Please select a batch to export.", "warning");
    return;
  }
  showNotification("Preparing PDF... Please wait.", "success");
  const timetableTable = document.getElementById("timetableDisplay");
  const { jsPDF } = window.jspdf;

  // Pass an options object to html2canvas
  html2canvas(timetableTable, {
    backgroundColor: "#A598DF", // <<< The key change is here
  })
    .then((canvas) => {
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({
        orientation: "landscape",
      });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      pdf.addImage(imgData, "PNG", 10, 10, pdfWidth - 20, pdfHeight - 20);
      pdf.save(`Timetable-${selectedBatch}.pdf`);
    })
    .catch((err) => {
      showNotification("Error generating PDF. Please try again.", "warning");
      console.error("PDF Generation Error: ", err);
    });
}

function shareOptimization() {
  const selectedBatch = document.getElementById("batchSelector").value;
  if (!selectedBatch) {
    showNotification("Please select a batch to share.", "warning");
    return;
  }
  const timetableData = appData.generatedTimetables.find(
    (t) => t.batch === selectedBatch
  );
  if (!timetableData) {
    showNotification("No timetable data available to share.", "warning");
    return;
  }
  let shareText = `Timetable for ${selectedBatch}:\n\n`;
  const days = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  days.forEach((day) => {
    shareText += `--- ${day} ---\n`;
    appData.timeSlots.forEach((slot) => {
      if (slot === appData.breakSlot) {
        shareText += `${slot}: --- BREAK --- \n`;
        return;
      }
      const classInfo = timetableData.schedule[day]?.[slot];
      if (classInfo && classInfo.isStart) {
        // Only log the start of a class
        shareText += `${slot}: ${classInfo.subject} with ${classInfo.faculty} in ${classInfo.classroom}\n`;
      }
    });
    shareText += "\n";
  });
  if (navigator.share) {
    navigator
      .share({
        title: `Timetable for ${selectedBatch}`,
        text: shareText,
      })
      .then(() => showNotification("Shared successfully!", "success"))
      .catch((error) => console.log("Error sharing", error));
  } else {
    navigator.clipboard
      .writeText(shareText)
      .then(() => {
        showNotification("Timetable copied to clipboard!", "success");
      })
      .catch((err) => {
        showNotification(
          "Could not copy timetable. Please try again.",
          "warning"
        );
      });
  }
}

function showLoading(title, steps) {
  const overlay = document.getElementById("loadingOverlay");
  overlay.style.display = "flex";
  document.querySelector("#loadingOverlay h2").textContent = title;
  let step = 0;
  const interval = setInterval(() => {
    if (step < steps.length) {
      document.getElementById("loadingText").textContent = steps[step++];
    } else {
      clearInterval(interval);
    }
  }, 1000);
}

function hideLoading() {
  document.getElementById("loadingOverlay").style.display = "none";
}

function showNotification(message, type) {
  const notification = document.getElementById("notification");
  notification.textContent = message;
  notification.className = `notification ${type} show`;
  setTimeout(() => notification.classList.remove("show"), 3000);
}

// --- DATA PERSISTENCE ---

function saveCoreData() {
  try {
    const coreData = {
      classrooms: appData.classrooms,
      subjects: appData.subjects,
      faculty: appData.faculty,
      batches: appData.batches,
      timeSlots: appData.timeSlots,
      breakSlot: appData.breakSlot,
      students: appData.students,
      attendance: appData.attendance,
    };

    // Use fetch to send the data to your new backend endpoint
    fetch(`${window.API_BASE_URL}/api/data/core`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(coreData),
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Server responded with status: ${response.status}`);
        }
        return response.json();
      })
      .then((data) => {
        console.log("Data successfully synced with the server:", data.message);
      })
      .catch((error) => {
        console.error("Error saving core data to server:", error);
        showNotification("Could not sync data with the server.", "warning");
      });
  } catch (error) {
    console.error("Error preparing data for saving:", error);
  }
}

function loadCoreData() {
  // This function is now a legacy placeholder.
  // The main data loading is handled by loadCoreDataFromServer().
  return false;
}

function loadCoreDataFromServer() {
  showLoading("Connecting to Server...", ["Fetching latest data..."]);
  try {
    fetch(`${window.API_BASE_URL}/api/data/core`)
      .then((response) => {
        if (!response.ok) {
          throw new Error("Could not fetch data from server.");
        }
        return response.json();
      })
      .then((data) => {
        const isDataEmpty =
          !data.faculty ||
          (data.faculty.length === 0 && data.subjects.length === 0);

        if (isDataEmpty) {
          // In production, we should not load sample data. The database is the source of truth.
          // We can show a message indicating the system is ready for setup.
          showNotification(
            "Welcome! The system is ready. Please add data via the 'Input' tab.",
            "success"
          );
        } else {
          Object.assign(appData, data);
          showNotification(
            "Successfully loaded data from the server.",
            "success"
          );
        }

        updateAllLists();
        updateDashboardMetrics();
        updateTeacherCredentials();
        updateTimetableHeaders();
        hideLoading();
      })
      .catch((error) => {
        console.error("Failed to load data from server:", error);
        showNotification(
          "Could not connect to server. Using local sample data as fallback.",
          "warning"
        );
        loadSampleData();
        updateAllLists();
        updateDashboardMetrics();
        updateTeacherCredentials();
        updateTimetableHeaders();
        hideLoading();
      });
  } catch (error) {
    console.error("Error in loadCoreDataFromServer:", error);
    hideLoading();
  }
}

function updateTeacherCredentials() {
  userCredentials.teacher = {};
  appData.faculty.forEach((f) => {
    if (f.username && f.password) {
      userCredentials.teacher[f.username] = {
        password: f.password,
      };
    }
  });
}

function resetApplicationData() {
  if (
    confirm(
      "Are you sure you want to reset all data to the original sample data? All your changes will be lost."
    )
  ) {
    // Instead of deleting from localStorage, we now load sample data
    // and overwrite the server's data with it.
    loadSampleData();
    saveCoreData(); // This sends the fresh sample data to the server.

    // Also clear other non-core data if needed (though it's better to handle this on the server)

    showNotification(
      "Server data has been reset to sample data. Reloading...",
      "success"
    );
    setTimeout(() => location.reload(), 1500);
  }
}

function updateAllLists() {
  updateClassroomsList();
  updateSubjectsList();
  updateFacultyList();
  updateBatchesList();
  updateStudentsList();
  updateTimeSlotsList(); // Update the timings list
}

function addStudent() {
  const id = document.getElementById("studentId").value.trim();
  const name = document.getElementById("studentName").value.trim();
  const branch = document.getElementById("studentBranch").value;
  const section = document.getElementById("studentSection").value;
  const phone = document.getElementById("studentPhone").value.trim();
  const email = document.getElementById("studentEmail").value.trim();

  if (!id || !name || !branch || !section || !phone || !email) {
    showNotification("Please fill all student fields.", "warning");
    return;
  }

  if (appData.students.some((student) => student.id === id)) {
    showNotification(`Student with ID ${id} already exists.`, "warning");
    return;
  }

  const newStudent = { id, name, branch, section, phone, email };
  appData.students.push(newStudent);

  logActivity(
    `Added Student: <strong>${name}</strong> (ID: ${id}, Branch: ${branch})`
  );
  updateStudentsList();
  saveCoreData();

  // Clear input fields
  document.getElementById("studentId").value = "";
  document.getElementById("studentName").value = "";
  document.getElementById("studentBranch").value = "";
  document.getElementById("studentSection").value = "";
  document.getElementById("studentPhone").value = "";
  document.getElementById("studentEmail").value = "";

  showNotification("Student added successfully! 🧑‍🎓", "success");
}

function updateStudentsList() {
  const container = document.getElementById("studentsList");
  container.innerHTML = "";

  appData.students.forEach((student) => {
    const div = document.createElement("div");
    div.className = "item-entry";
    div.innerHTML = `
      <div>
        <strong>${student.name}</strong> (${student.id}) - ${student.branch} / ${student.section}
        <div style="font-size: 0.8rem; opacity: 0.8;">
          <i class="fa-solid fa-phone" style="margin-right: 5px;"></i>${student.phone} | 
          <i class="fa-solid fa-envelope" style="margin-left: 10px; margin-right: 5px;"></i>${student.email}
        </div>
      </div>
      <button class="delete-btn" onclick="deleteStudent('${student.id}')"><i class="fa-solid fa-trash" style="color: #000000;"></i></button>
    `;
    container.appendChild(div);
  });
}

function deleteStudent(id) {
  appData.students = appData.students.filter((s) => s.id !== id);
  updateStudentsList();
  saveCoreData();
  showNotification("Student removed.", "warning");
}

// --- DYNAMIC DATA GENERATION FUNCTION ---
function loadSampleData() {
  // --- Set default timings when loading sample data ---
  appData.timeSlots = [
    "08:00AM-09:00AM",
    "09:00AM-10:00AM",
    "10:00AM-10:15AM",
    "10:15AM-11:15AM",
    "11:15AM-12:15PM",
    "12:15PM-01:15PM",
    "01:15PM-02:15PM",
  ];
  appData.breakSlot = "10:00AM-10:15AM";

  appData.classrooms =
    typeof sampleClassrooms !== "undefined" ? sampleClassrooms : [];

  const fullSubjectList =
    typeof sampleSubjects !== "undefined" ? sampleSubjects : [];

  appData.subjects = fullSubjectList.map((sub, index) => ({
    id: Date.now() + index,
    name: sub.name,
    code: `${sub.branch}${sub.sem}0${index + 1}`,
    credits: sub.hrs,
    hoursPerWeek: sub.hrs,
    type: sub.type,
    sessionDuration: sub.dur,
  }));

  //---------------- Faculty Data----------------
  // Use the pre-defined list of faculty from faculty-data.js
  appData.faculty = typeof sampleFaculty !== "undefined" ? sampleFaculty : [];

  // This part dynamically creates the login credentials from all faculty data.
  updateTeacherCredentials();

  // Use the pre-defined list of students from student-data.js
  appData.students =
    typeof sampleStudents !== "undefined" ? sampleStudents : [];

  appData.batches = [];
  const branches = ["CSE", "ME", "EE", "CE"];
  const sections = ["A", "B"];
  let batchIdCounter = 1;

  for (let year = 1; year <= 4; year++) {
    const sem1 = year * 2 - 1;
    const sem2 = year * 2;

    branches.forEach((branch) => {
      sections.forEach((section) => {
        // Batches for the odd semester of the year
        const batchName1 = `${branch}-${sem1}${section}`;
        const subjectsForSem1 = fullSubjectList
          .filter(
            (s) =>
              (s.branch === branch || s.branch === "Common") && s.sem === sem1
          )
          .map((s) => s.name);
        if (subjectsForSem1.length > 0) {
          appData.batches.push({
            id: batchIdCounter++,
            name: batchName1,
            program: `B.Tech ${branch}`,
            semester: sem1,
            strength: 50 + Math.floor(Math.random() * 10),
            subjects: subjectsForSem1,
          });
        }

        // Batches for the even semester of the year
        const batchName2 = `${branch}-${sem2}${section}`;
        const subjectsForSem2 = fullSubjectList
          .filter(
            (s) =>
              (s.branch === branch || s.branch === "Common") && s.sem === sem2
          )
          .map((s) => s.name);
        if (subjectsForSem2.length > 0) {
          appData.batches.push({
            id: batchIdCounter++,
            name: batchName2,
            program: `B.Tech ${branch}`,
            semester: sem2,
            strength: 50 + Math.floor(Math.random() * 10),
            subjects: subjectsForSem2,
          });
        }
      });
    });
  }

  // --- UPDATED: Assign students to batches based on their branch AND semester ---
  // Create a pool of unassigned students, keyed by "branch-semester"
  const studentPool = {};
  appData.students.forEach((student) => {
    const poolKey = `${student.branch}-${student.semester}`;
    if (!studentPool[poolKey]) {
      studentPool[poolKey] = [];
    }
    studentPool[poolKey].push(student.id);
  });

  // Assign students from the pool to the corresponding batches.
  // Use .map to create a new array with the updated batch objects.
  const allBatchesWithStudents = appData.batches.map((batch) => {
    const newBatch = { ...batch, studentIds: [] }; // Create a fresh copy
    const batchBranch = batch.name.split("-")[0]; // Extracts "CSE" from "CSE-1A"
    const batchSemester = batch.semester;
    const poolKey = `${batchBranch}-${batchSemester}`;

    if (studentPool[poolKey] && studentPool[poolKey].length > 0) {
      const studentsToAssign = Math.min(
        newBatch.strength,
        studentPool[poolKey].length
      );
      // Assign student IDs to the new batch object
      newBatch.studentIds = studentPool[poolKey].splice(0, studentsToAssign);
    }
    return newBatch;
  });
  appData.batches = allBatchesWithStudents;

  // Initial UI update after loading sample data
  updateAllLists();
  updateDashboardMetrics();
}

function importFromCSV(dataType, event) {
  const file = event.target.files[0];
  if (!file) {
    showNotification("No file selected.", "warning");
    return;
  }

  const reader = new FileReader();
  reader.onload = function (e) {
    const text = e.target.result;
    const rows = text.split(/\r?\n/).filter((row) => row.trim() !== "");
    if (rows.length < 2) {
      showNotification("CSV file is empty or has no data rows.", "warning");
      return;
    }

    const headers = rows[0].split(",").map((h) => h.trim());
    const data = [];
    for (let i = 1; i < rows.length; i++) {
      const values = rows[i].split(",").map((v) => v.trim());
      const obj = {};
      headers.forEach((header, index) => {
        obj[header] = values[index];
      });
      data.push(obj);
    }

    try {
      switch (dataType) {
        case "student":
          data.forEach((item) => {
            if (!item.id || !item.name || !item.branch || !item.semester)
              throw new Error(
                "Missing required student fields (id, name, branch, semester)."
              );
            if (!appData.students.some((s) => s.id === item.id)) {
              appData.students.push({
                id: item.id,
                username: item.username || item.id,
                password: item.password || "password",
                name: item.name,
                branch: item.branch,
                semester: parseInt(item.semester),
                section: item.section,
                phone: item.phone,
                email: item.email,
              });
            }
          });
          updateStudentsList();
          break;
        case "faculty":
          data.forEach((item) => {
            if (
              !item.name ||
              !item.username ||
              !item.department ||
              !item.subjects
            )
              throw new Error(
                "Missing required faculty fields (name, username, department, subjects)."
              );
            if (!appData.faculty.some((f) => f.username === item.username)) {
              appData.faculty.push({
                id: Date.now() + Math.random(),
                name: item.name,
                username: item.username,
                password: item.password || "password",
                department: item.department,
                subjects: item.subjects.split(";").map((s) => s.trim()), // Assuming subjects are semi-colon separated in CSV
                maxHoursPerWeek: parseInt(item.maxHoursPerWeek) || 20,
                leavesPerYear: parseInt(item.leavesPerYear) || 10,
              });
            }
          });
          updateFacultyList();
          updateTeacherCredentials();
          break;
        case "classroom":
          data.forEach((item) => {
            if (!item.name || !item.capacity || !item.type)
              throw new Error(
                "Missing required classroom fields (name, capacity, type)."
              );
            if (!appData.classrooms.some((c) => c.name === item.name)) {
              appData.classrooms.push({
                id: Date.now() + Math.random(),
                name: item.name,
                capacity: parseInt(item.capacity),
                type: item.type,
              });
            }
          });
          updateClassroomsList();
          break;
        case "subject":
          data.forEach((item) => {
            if (!item.name || !item.code || !item.hoursPerWeek)
              throw new Error(
                "Missing required subject fields (name, code, hoursPerWeek)."
              );
            if (!appData.subjects.some((s) => s.code === item.code)) {
              appData.subjects.push({
                id: Date.now() + Math.random(),
                name: item.name,
                code: item.code,
                credits: parseInt(item.credits) || 3,
                hoursPerWeek: parseInt(item.hoursPerWeek),
                type: item.type || "Theory",
                sessionDuration: parseInt(item.sessionDuration) || 1,
              });
            }
          });
          updateSubjectsList();
          break;
        default:
          showNotification("Unknown data type for CSV import.", "warning");
          return;
      }
      saveCoreData();
      updateDashboardMetrics();
      showNotification(
        `${data.length} ${dataType} records imported successfully!`,
        "success"
      );
    } catch (error) {
      showNotification(`Import failed: ${error.message}`, "warning");
    } finally {
      // Reset file input
      event.target.value = "";
    }
  };
  reader.readAsText(file);
}

function sendSupportEmail() {
  const category = document.getElementById("contactCategory").value;
  const priority = document.getElementById("contactPriority").value;
  const subject = document.getElementById("contactSubject").value.trim();
  const message = document.getElementById("contactMessage").value.trim();
  const userBadge = document.getElementById("roleBadge");
  const userInfo = userBadge ? userBadge.textContent : "User";

  if (!subject || !message) {
    showNotification(
      "Please fill out both the subject and message fields.",
      "warning"
    );
    return;
  }

  const serviceID = "service_80vu7pq";
  const templateID = "template_e8dms2q";

  // This check prevents the form from trying to send an email without proper configuration.
  if (serviceID.includes("YOUR_") || templateID.includes("YOUR_")) {
    showNotification(
      "EmailJS is not configured. Please add your Service ID and Template ID in the script.js file.",
      "warning"
    );
    console.error(
      "EmailJS credentials are set to placeholders. Update them in the sendSupportEmail function in script.js to enable the contact form."
    );
    return; // Stop the function from proceeding.
  }

  // Show loading overlay
  showLoading("Sending Your Message...", [
    "Contacting support...",
    "Finalizing...",
  ]);

  const fullMessage = `
    Category: ${category}
    Priority: ${priority}
    --------------------------
    
    ${message}
  `;

  const templateParams = {
    from_name: userInfo,
    subject: `[${category}] - ${subject}`,
    message: fullMessage,
  };

  emailjs.send(serviceID, templateID, templateParams).then(
    function (response) {
      console.log("SUCCESS!", response.status, response.text);
      hideLoading();
      showNotification(
        "Your support request has been sent successfully!",
        "success"
      );
      document.getElementById("contactSubject").value = "";
      document.getElementById("contactMessage").value = "";
      document.getElementById("contactCategory").value = "General Question";
      document.getElementById("contactPriority").value = "Medium";
    },
    function (error) {
      console.log("FAILED...", error);
      hideLoading();
      showNotification(
        "Failed to send message. Please try again or contact us directly.",
        "warning"
      );
    }
  );
}

// --- Institute Timing Management ---

function updateTimeSlotsList() {
  const container = document.getElementById("timeSlotsList");
  const breakSelector = document.getElementById("breakSlotSelector");

  container.innerHTML = "";
  breakSelector.innerHTML = '<option value="">-- No Break --</option>';

  // Populate list and dropdown
  appData.timeSlots.forEach((slot) => {
    // Add to the visual list
    const div = document.createElement("div");
    div.className = "item-entry";
    div.innerHTML = `
        <div><strong>${slot}</strong></div>
        <button class="delete-btn" onclick="deleteTimeSlot('${slot}')"><i class="fa-solid fa-trash" style="color: #000000;"></i></button>
    `;
    container.appendChild(div);

    // Add to the break selector dropdown
    const option = document.createElement("option");
    option.value = slot;
    option.textContent = slot;
    breakSelector.appendChild(option);
  });

  // Set the selected break time
  breakSelector.value = appData.breakSlot;
}

function addTimeSlot() {
  const startTime = document.getElementById("newSlotStart").value;
  const endTime = document.getElementById("newSlotEnd").value;

  if (!startTime || !endTime) {
    showNotification("Please select both a start and end time.", "warning");
    return;
  }

  const formatTime = (time) => {
    let [hours, minutes] = time.split(":");
    let ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    hours = hours ? hours : 12; // the hour '0' should be '12'
    return `${hours.toString().padStart(2, "0")}:${minutes}${ampm}`;
  };

  const newSlot = `${formatTime(startTime)}-${formatTime(endTime)}`;

  if (appData.timeSlots.includes(newSlot)) {
    showNotification("This time slot already exists.", "warning");
    return;
  }

  appData.timeSlots.push(newSlot);
  // A simple sort to keep slots in order
  appData.timeSlots.sort((a, b) => {
    const timeA = a.split("-")[0];
    const timeB = b.split("-")[0];
    return new Date("2025/01/01 " + timeA) - new Date("2025/01/01 " + timeB);
  });

  updateTimeSlotsList();
  showNotification("Time slot added. Remember to save changes.", "success");
}

function deleteTimeSlot(slotToDelete) {
  appData.timeSlots = appData.timeSlots.filter((slot) => slot !== slotToDelete);
  // If the deleted slot was the break slot, reset it
  if (appData.breakSlot === slotToDelete) {
    appData.breakSlot = "";
  }
  updateTimeSlotsList();
  showNotification("Time slot removed. Remember to save changes.", "warning");
}

function saveTimings() {
  appData.breakSlot = document.getElementById("breakSlotSelector").value;
  saveCoreData();
  updateTimetableHeaders(); // IMPORTANT: Refresh table headers after saving
  showNotification(
    "Institute timings have been saved successfully!",
    "success"
  );
  logActivity("Updated the institute's daily schedule and timings.");
}

// --- Dynamically Update Timetable Headers ---
function updateTimetableHeaders() {
  const header = document.getElementById("timetableHeader");
  if (!header) return;

  header.innerHTML = ""; // Clear existing headers
  const row = document.createElement("tr");

  // Day column
  const dayTh = document.createElement("th");
  dayTh.textContent = "Day";
  row.appendChild(dayTh);

  // Time slot columns
  appData.timeSlots.forEach((slot) => {
    const th = document.createElement("th");
    th.textContent = slot;
    row.appendChild(th);
  });

  header.appendChild(row);

  // Update colspan for empty messages
  const colCount = appData.timeSlots.length + 1;
  document.querySelectorAll(".timetable-table [colspan]").forEach((td) => {
    td.setAttribute("colspan", colCount);
  });
}

// --- Leave Management System ---

function saveLeaveData() {
  localStorage.setItem(
    "acadifyLeaveData",
    JSON.stringify(appData.leaveRequests)
  );
}

function loadLeaveData() {
  const storedData = localStorage.getItem("acadifyLeaveData");
  if (storedData) {
    appData.leaveRequests = JSON.parse(storedData);
  }
}

function getLeaveDays(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffTime = Math.abs(end - start);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1; // Include both start and end dates
  return diffDays;
}

function submitLeaveRequest() {
  const startDate = document.getElementById("leaveStartDate").value;
  const endDate = document.getElementById("leaveEndDate").value;
  const authority = document.getElementById("leaveAuthority").value;
  const reason = document.getElementById("leaveReason").value.trim();

  if (!startDate || !endDate || !reason) {
    showNotification(
      "Please fill all fields for the leave request.",
      "warning"
    );
    return;
  }

  if (new Date(startDate) > new Date(endDate)) {
    showNotification("Start date cannot be after the end date.", "warning");
    return;
  }

  const teacher = appData.faculty.find(
    (f) => f.username === currentUser.username
  );
  if (!teacher) {
    showNotification(
      "Could not find teacher data. Please contact admin.",
      "warning"
    );
    return;
  }

  const leaveLimit = teacher.leavesPerYear || 0;
  const approvedLeaves = appData.leaveRequests.filter(
    (req) =>
      req.teacherUsername === currentUser.username && req.status === "approved"
  );

  const approvedLeaveDays = approvedLeaves.reduce(
    (total, req) => total + getLeaveDays(req.startDate, req.endDate),
    0
  );

  const newLeaveDays = getLeaveDays(startDate, endDate);

  if (approvedLeaveDays + newLeaveDays > leaveLimit) {
    const message = `Leave limit exceeded for ${teacher.name}. Limit: ${leaveLimit}, Approved: ${approvedLeaveDays}, Requested: ${newLeaveDays}.`;
    showNotification(message, "warning");
    logActivity(`Leave Limit Alert: ${message}`);
    // Also notify admin and principal
    showNotification(`ALERT: ${message}`, "warning"); // This will show to the current user (teacher)
    // A more robust system would push a notification to a dedicated admin/principal notification center.
    // For now, we'll use the activity log which is visible to the admin.
  }

  const newRequest = {
    id: Date.now(),
    teacherName: currentUser.name,
    teacherUsername: currentUser.username,
    department: currentUser.department,
    startDate,
    endDate,
    reason,
    requestTo: authority,
    status: "pending",
  };

  appData.leaveRequests.push(newRequest);
  saveLeaveData();
  renderLeaveRequestsForTeacher();

  document.getElementById("leaveStartDate").value = "";
  document.getElementById("leaveEndDate").value = "";
  document.getElementById("leaveReason").value = "";

  showNotification("Leave request submitted successfully.", "success");
}

/**
 * Calculates and displays the leave balance for the currently logged-in teacher.
 */
function renderLeaveBalanceForTeacher() {
  if (!currentUser || currentUserRole !== "teacher") return;

  const totalLeavesEl = document.getElementById("leaveBalanceTotal");
  const takenLeavesEl = document.getElementById("leaveBalanceTaken");
  const remainingLeavesEl = document.getElementById("leaveBalanceRemaining");

  const teacher = appData.faculty.find(
    (f) => f.username === currentUser.username
  );

  if (!teacher) {
    totalLeavesEl.textContent = "-";
    takenLeavesEl.textContent = "-";
    remainingLeavesEl.textContent = "-";
    return;
  }

  const totalAnnualLeaves = teacher.leavesPerYear || 0;

  // Calculate the number of days for all approved leaves
  const approvedLeaveDays = appData.leaveRequests
    .filter(
      (req) =>
        req.teacherUsername === currentUser.username &&
        req.status === "approved"
    )
    .reduce(
      (total, req) => total + getLeaveDays(req.startDate, req.endDate),
      0
    );

  totalLeavesEl.textContent = totalAnnualLeaves;
  takenLeavesEl.textContent = approvedLeaveDays;
  remainingLeavesEl.textContent = totalAnnualLeaves - approvedLeaveDays;
}

function renderLeaveRequestsForTeacher() {
  if (!currentUser) return;
  const container = document.getElementById("leaveHistoryContainer");
  const myRequests = appData.leaveRequests
    .filter((req) => req.teacherUsername === currentUser.username)
    .reverse();

  if (myRequests.length === 0) {
    container.innerHTML =
      "<p>You have not submitted any leave requests yet.</p>";
    return;
  }

  container.innerHTML = "";
  myRequests.forEach((req) => {
    let statusColor = "#f9a825"; // Pending
    if (req.status === "approved") statusColor = "#2e7d32"; // Approved
    if (req.status === "rejected") statusColor = "#c62828"; // Rejected

    const div = document.createElement("div");
    div.className = "item-entry";
    div.style.borderLeftColor = statusColor;
    div.innerHTML = `
      <div style="flex-grow: 1;">
        <strong>${req.startDate} to ${req.endDate}</strong>
        <div style="font-size: 0.8rem; opacity: 0.8;">To: ${req.requestTo.toUpperCase()} | Status: <span style="font-weight: bold; text-transform: capitalize;">${
      req.status
    }</span></div>
        <div style="font-size: 0.9rem; margin-top: 5px;"><em>Reason: ${
          req.reason
        }</em></div>
      </div>
    `;
    container.appendChild(div);
  });
}

function updateLeaveNotificationBadge() {
  const badge = document.getElementById("leaveNotificationBadge");
  if (!badge) return;

  const pendingRequests = appData.leaveRequests.filter((req) => {
    if (req.status !== "pending") return false;

    if (currentUserRole === "admin" && req.requestTo === "admin") return true;
    if (currentUserRole === "principal" && req.requestTo === "principal")
      return true;
    if (currentUserRole === "hod" && req.requestTo === "hod") {
      const teacher = appData.faculty.find(
        (f) => f.username === req.teacherUsername
      );
      return teacher && teacher.department === currentHodBranch;
    }
    return false;
  });

  if (pendingRequests.length > 0) {
    badge.textContent = pendingRequests.length;
    badge.style.display = "inline-block";
  } else {
    badge.style.display = "none";
  }
}

function renderLeaveRequestsForManager() {
  const container = document.getElementById("incomingLeaveRequestsContainer");
  const allRequests = appData.leaveRequests
    .filter((req) => {
      if (currentUserRole === "admin") return true; // Admin sees all
      if (currentUserRole === "principal") return true; // Principal sees all
      if (currentUserRole === "hod" && req.requestTo === "hod") {
        const teacher = appData.faculty.find(
          (f) => f.username === req.teacherUsername
        );
        return teacher && teacher.department === currentHodBranch;
      }
      return false;
    })
    .reverse();

  if (allRequests.length === 0) {
    container.innerHTML = "<p>There are no leave requests at this time.</p>";
    return;
  }

  container.innerHTML = "";
  allRequests.forEach((req) => {
    const card = document.createElement("div");
    card.className = "request-card glass";
    let actions = "";
    if (req.status === "pending") {
      actions = `
            <button class="btn btn-success" onclick="handleLeaveRequest(${req.id}, true)">Approve</button>
            <button class="btn btn-danger" onclick="handleLeaveRequest(${req.id}, false)">Reject</button>
        `;
    } else if (
      req.status === "approved" &&
      (currentUserRole === "admin" || currentUserRole === "principal")
    ) {
      actions = `<button class="btn btn-warning" onclick="cancelLeaveRequest(${req.id})">Cancel Leave</button>`;
    }

    let statusColor = "#f9a825"; // Pending
    if (req.status === "approved") statusColor = "#2e7d32"; // Approved
    if (req.status === "rejected") statusColor = "#c62828"; // Rejected
    if (req.status === "cancelled") statusColor = "#808080"; // Cancelled

    card.style.borderLeftColor = statusColor;

    card.innerHTML = `
      <div class="request-info">
        <p><strong>From:</strong> ${req.teacherName} (${req.department})</p>
        <p><strong>Dates:</strong> ${req.startDate} to ${req.endDate}</p>
        <p><strong>Reason:</strong> ${req.reason}</p>
        <p><strong>Status:</strong> <span style="font-weight: bold; text-transform: capitalize;">${req.status}</span></p>
      </div>
      <div class="request-actions">
        ${actions}
      </div>
    `;
    container.appendChild(card);
  });
}

function handleLeaveRequest(requestId, isApproved) {
  const request = appData.leaveRequests.find((r) => r.id === requestId);
  if (!request) return;

  request.status = isApproved ? "approved" : "rejected";

  if (isApproved) {
    const teacher = appData.faculty.find(
      (f) => f.username === request.teacherUsername
    );
    if (teacher) {
      const leaveLimit = teacher.leavesPerYear || 0;
      const approvedLeaves = appData.leaveRequests.filter(
        (req) =>
          req.teacherUsername === request.teacherUsername &&
          req.status === "approved"
      );

      const approvedLeaveDays = approvedLeaves.reduce(
        (total, req) => total + getLeaveDays(req.startDate, req.endDate),
        0
      );

      if (approvedLeaveDays > leaveLimit) {
        const message = `Leave limit exceeded for ${teacher.name}. Limit: ${leaveLimit}, Approved: ${approvedLeaveDays}.`;
        showNotification(`ALERT: ${message}`, "warning");
        logActivity(`Leave Limit Alert (on approval): ${message}`);
      }
    }
  }

  saveLeaveData();
  renderLeaveRequestsForManager();
  updateLeaveNotificationBadge();

  const action = isApproved ? "approved" : "rejected";
  showNotification(`Leave request has been ${action}.`, "success");

  logActivity(
    `<strong>${
      action.charAt(0).toUpperCase() + action.slice(1)
    }</strong> a leave request for <strong>${
      request.teacherName
    }</strong> from ${request.startDate} to ${request.endDate}.`
  );
}

function cancelLeaveRequest(requestId) {
  const request = appData.leaveRequests.find((r) => r.id === requestId);
  if (!request) return;

  request.status = "cancelled";
  saveLeaveData();
  renderLeaveRequestsForManager();
  updateLeaveNotificationBadge();

  showNotification(`Leave request has been cancelled.`, "warning");

  logActivity(
    `<strong>Cancelled</strong> a leave request for <strong>${request.teacherName}</strong> from ${request.startDate} to ${request.endDate}.`
  );
}

// --- NEW: Attendance Management System ---

function populateMarkAttendanceSelectors() {
  const batchSelector = document.getElementById("markAttendanceBatch");
  const dateInput = document.getElementById("markAttendanceDate");
  const dayInput = document.getElementById("markAttendanceDay");

  // Function to update the day input based on the selected date
  const updateDay = () => {
    const selectedDate = new Date(dateInput.value);
    // Adjust for timezone offset to prevent day-of-the-week errors
    const timezoneOffset = selectedDate.getTimezoneOffset() * 60000;
    const utcDate = new Date(selectedDate.getTime() + timezoneOffset);
    const dayName = utcDate.toLocaleDateString("en-US", { weekday: "long" });
    dayInput.value = dayName;
    loadClassesForAttendance(); // Reload classes whenever the day changes
  };

  if (!dateInput.value) {
    dateInput.valueAsDate = new Date(); // Default to today if not set
  }
  updateDay(); // Set initial day and load classes

  // Add event listener to batch selector
  batchSelector.removeEventListener("change", loadClassesForAttendance);
  batchSelector.addEventListener("change", loadClassesForAttendance);

  // Add event listener to date input to update the day
  dateInput.removeEventListener("change", updateDay); // Prevent multiple listeners
  dateInput.addEventListener("change", updateDay);

  let batchesToShow = [];
  if (currentUserRole === "teacher" && currentUser) {
    // Find batches the teacher teaches in
    const teacherBatches = new Set();
    appData.generatedTimetables.forEach((tt) => {
      for (const day in tt.schedule) {
        for (const slot in tt.schedule[day]) {
          const classInfo = tt.schedule[day][slot];
          if (classInfo && classInfo.faculty === currentUser.name) {
            teacherBatches.add(tt.batch);
          }
        }
      }
    });
    batchesToShow = appData.batches.filter((b) => teacherBatches.has(b.name));
  } else if (currentUserRole === "hod") {
    // HOD sees all batches in their department
    batchesToShow = appData.batches.filter((b) =>
      b.program.includes(currentHodBranch)
    );
  }

  batchSelector.innerHTML = '<option value="">Select Batch</option>';
  batchesToShow.forEach((b) => {
    batchSelector.innerHTML += `<option value="${b.name}">${b.name}</option>`;
  });
}

function loadClassesForAttendance() {
  const day = document.getElementById("markAttendanceDay").value;
  const batchName = document.getElementById("markAttendanceBatch").value;
  const date = document.getElementById("markAttendanceDate").value;
  const classListContainer = document.getElementById(
    "markAttendanceClassListContainer"
  );
  const studentListContainer = document.getElementById(
    "markAttendanceStudentListContainer"
  );

  if (!day || !batchName) {
    // When no batch is selected, hide both containers.
    classListContainer.style.display = "none";
    studentListContainer.style.display = "none";
    classListContainer.innerHTML = "";
    studentListContainer.innerHTML = "";
    return;
  }

  const timetable = appData.generatedTimetables.find(
    (t) => t.batch === batchName
  );
  if (!timetable) {
    // If no timetable, show a message but ensure student list is hidden.
    classListContainer.innerHTML =
      "<p style='text-align: center; opacity: 0.7;'>No timetable found for this batch.</p>";
    classListContainer.style.display = "block";
    studentListContainer.style.display = "none";
    return;
  }

  const daySchedule = timetable.schedule[day] || {};
  const scheduledClasses = [];

  appData.timeSlots.forEach((slot) => {
    const classInfo = daySchedule[slot];
    if (
      classInfo &&
      classInfo.isStart &&
      classInfo.faculty === currentUser.name
    ) {
      scheduledClasses.push({ slot, ...classInfo });
    }
  });

  if (scheduledClasses.length === 0) {
    // If no classes, show a message but ensure student list is hidden.
    classListContainer.innerHTML = `<p style='text-align: center; opacity: 0.7;'>You have no classes scheduled for ${batchName} on this day.</p>`;
    classListContainer.style.display = "block";
    studentListContainer.style.display = "none";
    return;
  }

  let classCardsHTML = `<h3 class="section-title" style="font-size: 1.2rem; margin-bottom: 15px;">Your Classes for ${day}</h3>`;
  classCardsHTML += scheduledClasses
    .map((classInfo) => {
      // Check if attendance has already been taken
      const isTaken = appData.attendance.some(
        (rec) =>
          rec.date === date &&
          rec.batchName === batchName &&
          rec.slot === classInfo.slot
      );
      const buttonClass = isTaken ? "btn-success" : "btn-primary";
      const buttonText = isTaken
        ? '<i class="fa-solid fa-edit"></i> Edit Attendance'
        : "Mark Attendance";
      const onclickAction = isTaken
        ? "editAttendance"
        : "loadStudentsForAttendance";

      return `
      <div class="request-card glass">
        <div class="request-info">
            <p><strong>Time:</strong> ${classInfo.slot}</p>
            <p><strong>Subject:</strong> ${classInfo.subject}</p>
            <p><strong>Classroom:</strong> ${classInfo.classroom}</p>
        </div>
        <div class="request-actions">
            <button class="btn ${buttonClass}" onclick="${onclickAction}('${day}', '${classInfo.slot}', '${batchName}')">
              ${buttonText}
            </button>
        </div>
      </div>
    `;
    })
    .join("");

  classListContainer.innerHTML = classCardsHTML;
  classListContainer.style.display = "block";
  // Explicitly hide the student list until a class is clicked.
  studentListContainer.style.display = "none";
  studentListContainer.innerHTML = "";
}

function loadStudentsForAttendance(day, slot, batchName, existingRecords = {}) {
  const studentContainer = document.getElementById(
    "markAttendanceStudentListContainer"
  );
  studentContainer.dataset.day = day;
  studentContainer.dataset.slot = slot;
  studentContainer.dataset.batch = batchName;

  const timetable = appData.generatedTimetables.find(
    (t) => t.batch === batchName
  );
  const classInfo = timetable?.schedule?.[day]?.[slot];

  const batch = appData.batches.find((b) => b.name === batchName);
  if (!batch || !batch.studentIds || batch.studentIds.length === 0) {
    showNotification("No students found for this batch.", "warning");
    return;
  }

  let studentListHTML = `
    <h3 class="section-title" style="font-size: 1.2rem; margin-bottom: 10px;">Students for ${classInfo.subject}</h3>
    <div class="optimization-controls" style="margin-bottom: 20px; justify-content: flex-start; gap: 10px;">
        <button class="btn btn-success" style="padding: 8px 15px;" onclick="markAllStudents('Present')">Mark All Present</button>
        <button class="btn btn-warning" style="padding: 8px 15px;" onclick="markAllStudents('Absent')">Mark All Absent</button>
    </div>
    <div class="item-list" style="max-height: 40vh;">
        <table class="attendance-report-table">
            <thead>
                <tr><th>Student Name (ID)</th><th style="text-align:center;">Status</th></tr>
            </thead>
            <tbody>
    `;
  batch.studentIds.forEach((studentId) => {
    const student = appData.students.find((s) => s.id === studentId);
    if (student) {
      const currentStatus = existingRecords[studentId] || "Present";
      const isPresent = currentStatus === "Present" ? "checked" : "";
      const isAbsent = currentStatus === "Absent" ? "checked" : "";
      const isLate = currentStatus === "Late" ? "checked" : "";
      const isLeave = currentStatus === "Leave" ? "checked" : "";
      studentListHTML += `
        <tr class="attendance-student-row" data-student-id="${student.id}">
          <td>${student.name} (${student.id})</td>
          <td style="text-align:center;">
            <div class="attendance-status-group">
              <label><input type="radio" name="status-${student.id}" value="Present" ${isPresent}><span>Present</span></label>
              <label><input type="radio" name="status-${student.id}" value="Absent" ${isAbsent}><span>Absent</span></label>
              <label><input type="radio" name="status-${student.id}" value="Late" ${isLate}><span>Late</span></label>
              <label><input type="radio" name="status-${student.id}" value="Leave" ${isLeave}><span>Leave</span></label>
            </div>
          </td>
        </tr>`;
    }
  });
  studentListHTML += `</tbody></table></div><div class="optimization-controls" style="margin-top: 20px;"><button class="btn btn-success" onclick="saveAttendance()">Save Attendance</button></div>`;

  studentContainer.innerHTML = studentListHTML;
  studentContainer.style.display = "block";
}

function saveAttendance() {
  const date = document.getElementById("markAttendanceDate").value;
  const studentContainer = document.getElementById(
    "markAttendanceStudentListContainer"
  );
  const { day, batch: batchName, slot } = studentContainer.dataset;

  // Remove any existing records for this specific class session before saving new ones
  appData.attendance = appData.attendance.filter(
    (rec) =>
      !(rec.date === date && rec.batchName === batchName && rec.slot === slot)
  );

  const timetable = appData.generatedTimetables.find(
    (t) => t.batch === batchName
  );
  const subjectName = timetable?.schedule?.[day]?.[slot]?.subject;

  const studentRows = document.querySelectorAll(".attendance-student-row");
  studentRows.forEach((row) => {
    const studentId = row.dataset.studentId;
    const status = row.querySelector(
      `input[name="status-${studentId}"]:checked`
    ).value;

    const record = {
      id: Date.now() + Math.random(),
      date,
      batchName,
      subjectName,
      slot,
      studentId,
      status,
    };
    appData.attendance.push(record);
  });

  saveCoreData(); // Use the main data saving function
  showNotification("Attendance saved successfully!", "success");
  studentContainer.style.display = "none"; // Hide after saving
  loadClassesForAttendance(); // Refresh the class list to show "Attendance Taken"
  logActivity(
    `Recorded attendance for <strong>${subjectName}</strong> in batch <strong>${batchName}</strong> on ${date}.`
  );
}

function editAttendance(day, slot, batchName) {
  const date = document.getElementById("markAttendanceDate").value;

  // Find all existing records for this class session
  const existingRecordsForClass = appData.attendance.filter(
    (rec) =>
      rec.date === date && rec.batchName === batchName && rec.slot === slot
  );

  // Create a map of studentId -> status for easy lookup
  const studentStatusMap = existingRecordsForClass.reduce((acc, rec) => {
    acc[rec.studentId] = rec.status;
    return acc;
  }, {});

  // Load the student list with the existing data pre-filled
  loadStudentsForAttendance(day, slot, batchName, studentStatusMap);
}

function markAllStudents(status) {
  const studentRows = document.querySelectorAll(".attendance-student-row");
  studentRows.forEach((row) => {
    const studentId = row.dataset.studentId;
    const radioToCheck = row.querySelector(
      `input[name="status-${studentId}"][value="${status}"]`
    );
    if (radioToCheck) {
      radioToCheck.checked = true;
    }
  });
  showNotification(`All students marked as ${status}.`, "success");
}

function renderAttendanceForAdmin() {
  // Populate filters
  const batchSelector = document.getElementById("attendanceFilterBatch");
  batchSelector.innerHTML = `<option value="">All Batches</option>`; // Clear and add default
  appData.batches.forEach((b) => {
    batchSelector.innerHTML += `<option value="${b.name}">${b.name}</option>`;
  });

  const studentSelector = document.getElementById("attendanceFilterStudent");
  studentSelector.innerHTML = `<option value="">All Students</option>`; // Clear and add default
  appData.students.forEach((s) => {
    studentSelector.innerHTML += `<option value="${s.id}">${s.name} (${s.id})</option>`;
  });

  // Set default dates for the last 7 days
  const endDateInput = document.getElementById("attendanceFilterEndDate");
  const startDateInput = document.getElementById("attendanceFilterStartDate");
  const today = new Date();
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(today.getDate() - 7);
  endDateInput.valueAsDate = today;
  startDateInput.valueAsDate = sevenDaysAgo;
}

function generateAttendanceReport() {
  const startDate = document.getElementById("attendanceFilterStartDate").value;
  const endDate = document.getElementById("attendanceFilterEndDate").value;
  const batchFilter = document.getElementById("attendanceFilterBatch").value;
  const studentFilter = document.getElementById(
    "attendanceFilterStudent"
  ).value;
  const reportResult = document.getElementById("attendanceReportResult");

  if (!startDate || !endDate) {
    showNotification("Please select both a start and end date.", "warning");
    return;
  }

  // Filter records based on date range and other filters
  const filteredRecords = appData.attendance.filter((rec) => {
    const recDate = new Date(rec.date);
    return (
      recDate >= new Date(startDate) &&
      recDate <= new Date(endDate) &&
      (!batchFilter || rec.batchName === batchFilter) &&
      (!studentFilter || rec.studentId === studentFilter)
    );
  });

  const studentAttendance = {}; // { studentId: { present: 0, total: 0 } }

  filteredRecords.forEach((rec) => {
    if (!studentAttendance[rec.studentId]) {
      studentAttendance[rec.studentId] = { present: 0, total: 0 };
    }
    studentAttendance[rec.studentId].total++;
    if (rec.status === "Present" || rec.status === "Late") {
      studentAttendance[rec.studentId].present++;
    }
  });

  const reportData = Object.entries(studentAttendance)
    .map(([studentId, data]) => {
      const percentage = data.total > 0 ? (data.present / data.total) * 100 : 0;
      const studentInfo = appData.students.find((s) => s.id === studentId);
      return {
        studentId,
        studentName: studentInfo?.name || "N/A",
        attended: data.present,
        total: data.total,
        percentage,
      };
    })
    .sort((a, b) => a.percentage - b.percentage); // Sort by lowest attendance first

  if (reportData.length === 0) {
    reportResult.innerHTML = `<p>No attendance data found for the selected criteria.</p>`;
    document.getElementById("exportReportBtn").style.display = "none";
    return;
  }

  // --- DETAILED LOG ---
  let detailedLogHTML = `
    <h3 class="section-title" style="font-size: 1.2rem; margin-top: 30px; margin-bottom: 15px;">Detailed Log</h3>
    <div class="item-list" style="max-height: 40vh;">
  `;
  filteredRecords
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .forEach((rec) => {
      const student = appData.students.find((s) => s.id === rec.studentId);
      detailedLogHTML += `
      <div class="item-entry">
        <div>
          <strong>${rec.date}</strong> - ${student?.name || rec.studentId}
          <div style="font-size: 0.9rem; opacity: 0.8;">${rec.subjectName} (${
        rec.slot
      }) - <strong>${rec.status}</strong></div>
        </div>
        <div class="request-actions">
            <button class="btn btn-primary" style="padding: 5px 10px;" onclick="openAdminEditAttendanceModal('${
              rec.id
            }')">Edit</button>
            <button class="btn btn-danger" style="padding: 5px 10px;" onclick="deleteAttendanceRecord('${
              rec.id
            }')">Delete</button>
        </div>
      </div>
    `;
    });
  detailedLogHTML += `</div>`;
  // --- END DETAILED LOG ---

  let tableHTML = `
    <h3 class="section-title" style="font-size: 1.2rem; margin-bottom: 15px;">Attendance Report (${startDate} to ${endDate})</h3>
    <table class="attendance-report-table">
        <thead>
            <tr>
                <th>Student Name</th>
                <th>Student ID</th>
                <th>Attended / Total</th>
                <th style="width: 30%;">Percentage</th>
            </tr>
        </thead>
        <tbody>
  `;

  reportData.forEach((s) => {
    let barClass = "good";
    if (s.percentage < 75) barClass = "warning";
    if (s.percentage < 50) barClass = "danger";

    tableHTML += `
      <tr>
        <td>${s.studentName}</td>
        <td>${s.studentId}</td>
        <td>${s.attended} / ${s.total}</td>
        <td>
          <div class="attendance-bar-container">
            <div class="attendance-bar ${barClass}" style="width: ${
      s.percentage
    }%;">
              ${s.percentage.toFixed(1)}%
            </div>
          </div>
        </td>
      </tr>
    `;
  });

  tableHTML += `</tbody></table>`;
  reportResult.innerHTML = tableHTML + detailedLogHTML; // Append detailed log to summary
  document.getElementById("exportReportBtn").style.display = "inline-block";
}

function exportAttendanceReport() {
  const reportTable = document.querySelector(".attendance-report-table");
  if (!reportTable) {
    showNotification("No report to export.", "warning");
    return;
  }

  let csvContent = "data:text/csv;charset=utf-8,";
  const rows = reportTable.querySelectorAll("tr");

  rows.forEach((row) => {
    const rowData = [];
    // Get both th and td elements
    row.querySelectorAll("th, td").forEach((cell, index) => {
      // For the percentage column, extract the text content of the bar
      if (index === 3 && cell.querySelector(".attendance-bar")) {
        rowData.push(
          `"${cell.querySelector(".attendance-bar").textContent.trim()}"`
        );
      } else {
        rowData.push(`"${cell.textContent.trim()}"`);
      }
    });
    csvContent += rowData.join(",") + "\r\n";
  });

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", "attendance_report.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// --- Student Attendance View ---
function initializeStudentAttendanceView() {
  if (currentUserRole !== "student") return;

  const endDateInput = document.getElementById("studentAttendanceEndDate");
  const startDateInput = document.getElementById("studentAttendanceStartDate");

  // Set default dates and add event listeners
  const today = new Date();
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(today.getDate() - 30);
  endDateInput.valueAsDate = today;
  startDateInput.valueAsDate = thirtyDaysAgo;

  startDateInput.addEventListener("change", generateStudentAttendanceReport);
  endDateInput.addEventListener("change", generateStudentAttendanceReport);

  // Initial report generation
  generateStudentAttendanceReport();
}

function generateStudentAttendanceReport() {
  if (!currentUser || currentUserRole !== "student") return;

  const startDate = document.getElementById("studentAttendanceStartDate").value;
  const endDate = document.getElementById("studentAttendanceEndDate").value;
  const resultContainer = document.getElementById("studentAttendanceResult");
  const summaryContainer = document.getElementById("studentAttendanceSummary");
  const alertsContainer = document.getElementById("studentAttendanceAlerts");

  if (!startDate || !endDate) {
    resultContainer.innerHTML = "<p>Please select a date range.</p>";
    return;
  }

  const studentRecords = appData.attendance.filter((rec) => {
    const recDate = new Date(rec.date);
    return (
      rec.studentId === currentUser.username && // Assuming student username is their ID
      recDate >= new Date(startDate) &&
      recDate <= new Date(endDate)
    );
  });

  if (studentRecords.length === 0) {
    resultContainer.innerHTML =
      "<p>No attendance records found for you in this period.</p>";
    summaryContainer.innerHTML = "";
    alertsContainer.innerHTML = "";
    return;
  }

  // --- NEW: Advanced Summary Calculation ---
  const subjectStats = {};
  let overallTotal = 0;
  let overallAttended = 0;

  studentRecords.forEach((rec) => {
    if (!subjectStats[rec.subjectName]) {
      subjectStats[rec.subjectName] = { total: 0, attended: 0 };
    }
    subjectStats[rec.subjectName].total++;
    overallTotal++;
    if (rec.status === "Present" || rec.status === "Late") {
      subjectStats[rec.subjectName].attended++;
      overallAttended++;
    }
  });

  const overallPercentage =
    overallTotal > 0 ? (overallAttended / overallTotal) * 100 : 0;

  // --- Render Summary UI ---
  const circumference = 2 * Math.PI * 52; // For a radius of 52
  const offset = circumference - (overallPercentage / 100) * circumference;

  let summaryHTML = `
    <div class="attendance-summary-container glass">
      <div class="attendance-progress-ring">
        <svg width="150" height="150" viewBox="0 0 120 120">
          <circle stroke="rgba(255, 255, 255, 0.2)" stroke-width="12" fill="transparent" r="52" cx="60" cy="60"/>
          <circle class="progress-ring-circle" stroke="#fff" stroke-width="12" fill="transparent" r="52" cx="60" cy="60"
            stroke-dasharray="${circumference}"
            stroke-dashoffset="${offset}"
          />
        </svg>
        <div class="progress-ring-text">
          <div class="progress-ring-percentage">${overallPercentage.toFixed(
            1
          )}%</div>
          <div class="progress-ring-label">Overall</div>
        </div>
      </div>
      <div>
        <h3 class="section-title" style="text-align: left; margin-bottom: 15px;">Subject-wise Breakdown</h3>
        <table class="attendance-report-table">
          <thead>
            <tr>
              <th>Subject</th>
              <th>Attended / Total</th>
              <th style="width: 30%;">Percentage</th>
            </tr>
          </thead>
          <tbody>
  `;

  let lowAttendanceAlertsHTML = "";

  Object.entries(subjectStats).forEach(([subject, stats]) => {
    const percentage =
      stats.total > 0 ? (stats.attended / stats.total) * 100 : 0;
    let barClass = "good";
    if (percentage < 75) barClass = "warning";
    if (percentage < 50) barClass = "danger";

    if (percentage < 75) {
      lowAttendanceAlertsHTML += `
            <div class="attendance-alert">
                <i class="fa-solid fa-triangle-exclamation"></i>
                <div>Your attendance in <strong>${subject}</strong> is low (${percentage.toFixed(
        1
      )}%). Please attend classes regularly.</div>
            </div>
        `;
    }

    summaryHTML += `
      <tr>
        <td>${subject}</td>
        <td>${stats.attended} / ${stats.total}</td>
        <td>
          <div class="attendance-bar-container">
            <div class="attendance-bar ${barClass}" style="width: ${percentage}%;">${percentage.toFixed()}%</div>
          </div>
        </td>
      </tr>
    `;
  });

  summaryHTML += `
        </tbody>
      </table>
      </div>
    </div>
  `;

  summaryContainer.innerHTML = summaryHTML;
  alertsContainer.innerHTML = lowAttendanceAlertsHTML;

  // --- Render Detailed Log ---
  let tableHTML = `
    <table class="attendance-report-table">
      <thead>
        <tr><th>Date</th><th>Subject</th><th>Time Slot</th><th>Status</th></tr>
      </thead>
      <tbody>
  `;
  studentRecords
    .sort((a, b) => new Date(b.date) - new Date(a.date)) // Show most recent first
    .forEach((rec) => {
      tableHTML += `
        <tr>
          <td>${rec.date}</td>
          <td>${rec.subjectName}</td>
          <td>${rec.slot}</td>
          <td><strong>${rec.status}</strong></td>
        </tr>
      `;
    })
    .join("");

  tableHTML += `</tbody></table>`;
  resultContainer.innerHTML = tableHTML;
}

/**
 * Imports attendance data from a user-selected JSON file.
 * @param {Event} event The file input change event.
 */

const exportAttendanceBtn = document.getElementById("exportAttendanceButton");
const importAttendanceBtn = document.getElementById("importAttendanceButton");

function importAttendanceData(event) {
  const file = event.target.files[0];
  if (!file) return;

  if (
    !confirm(
      "Are you sure you want to import this file? This will REPLACE all existing attendance records."
    )
  ) {
    event.target.value = ""; // Reset file input
    return;
  }

  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const importedRecords = JSON.parse(e.target.result);
      // Basic validation: check if it's an array
      if (!Array.isArray(importedRecords)) {
        throw new Error("Invalid format: Not an array.");
      }

      appData.attendance = importedRecords;
      saveCoreData(); // Persist to localStorage
      generateAttendanceReport(); // Refresh the view
      showNotification("Attendance data imported successfully!", "success");
    } catch (error) {
      showNotification(
        "Failed to parse file. It may be corrupted or in the wrong format.",
        "warning"
      );
    } finally {
      event.target.value = ""; // Reset file input
    }
  };
  reader.readAsText(file);
}

/**
 * Exports the current raw attendance data to a JSON file.
 */
function exportAttendanceData() {
  if (appData.attendance.length === 0) {
    showNotification("No attendance data to export.", "warning");
    return;
  }

  const jsonString = JSON.stringify(appData.attendance, null, 2);
  const blob = new Blob([jsonString], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  const dateStamp = new Date().toISOString().split("T")[0];
  a.download = `attendance_records_backup_${dateStamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showNotification("Attendance records have been exported.", "success");
}
// --- Event listeners for Import/Export buttons ---
const exportDataButton = document.getElementById("exportDataButton");
const importDataButton = document.getElementById("importDataButton");
const importFileInput = document.getElementById("importFileInput");

if (exportDataButton) {
  exportDataButton.addEventListener("click", exportAllData);
}
if (importDataButton && importFileInput) {
  importDataButton.addEventListener("click", () => importFileInput.click());
  importFileInput.addEventListener("change", importData);
}

// ... near the end of the file, before other functions like resetApplicationData() ...

// ---  DATA IMPORT/EXPORT ---

/**
 * Gathers all application data, converts it to a JSON string,
 * and triggers a download for the user to save as a local file.
 */
function exportAllData() {
  showNotification("Preparing your data file...", "success");

  // Consolidate all data into a single object
  const dataToExport = {
    classrooms: appData.classrooms,
    subjects: appData.subjects,
    faculty: appData.faculty,
    batches: appData.batches,
    timeSlots: appData.timeSlots,
    breakSlot: appData.breakSlot,
    generatedTimetables: appData.generatedTimetables,
    savedTimetables: appData.savedTimetables,
    aiInsights: appData.aiInsights,
    substitutionRequests: appData.substitutionRequests,
    leaveRequests: appData.leaveRequests,
    activityLog: appData.activityLog,
    students: appData.students,
    attendance: appData.attendance,
  };

  const jsonString = JSON.stringify(dataToExport, null, 2); // Pretty-print JSON
  const blob = new Blob([jsonString], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  // Create a descriptive filename with the current date
  const dateStamp = new Date().toISOString().split("T")[0];
  a.download = `acadify_backup_${dateStamp}.json`;

  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  // Clean up the created URL
  URL.revokeObjectURL(url);

  showNotification("Data export file has been downloaded!", "success");
}

/**
 * Handles the file selection from the import input, reads the JSON file,
 * and loads its content into the application's state.
 * @param {Event} event The file input change event.
 */
function importData(event) {
  const file = event.target.files[0];
  if (!file) {
    showNotification("No file selected for import.", "warning");
    return;
  }

  const reader = new FileReader();

  reader.onload = function (e) {
    try {
      const importedData = JSON.parse(e.target.result);

      // Basic validation to check if it's a valid Acadify file
      if (
        !importedData.classrooms ||
        !importedData.faculty ||
        !importedData.subjects
      ) {
        showNotification(
          "Invalid file format. Please import a valid Acadify-AI backup file.",
          "warning"
        );
        return;
      }

      // Overwrite the entire appData object with the imported data
      // Use Object.assign to ensure all keys are copied over
      Object.assign(appData, importedData);

      showLoading("Importing Data...", [
        "Applying new data...",
        "Refreshing UI...",
        "Finalizing...",
      ]);

      // Refresh the entire application state and UI
      updateAllLists();
      updateDashboardMetrics();
      updateTeacherCredentials();
      loadSavedTimetables();
      renderActivityLog();
      updateLeaveNotificationBadge();
      updateTimetableHeaders();

      // Save the newly imported data to the browser's local storage for persistence
      saveCoreData();
      saveLeaveData();
      localStorage.setItem(
        "savedTimetableSessions",
        JSON.stringify(appData.savedTimetables)
      );
      localStorage.setItem(
        "acadifyActivityLog",
        JSON.stringify(appData.activityLog)
      );
      localStorage.setItem(
        "acadifyAttendanceData",
        JSON.stringify(appData.attendance)
      );

      hideLoading();
      showNotification(
        "Data imported successfully! The application has been updated.",
        "success"
      );

      // Reload the current tab to ensure all data is displayed correctly
      const activeTab = document.querySelector(".tab-content.active").id;
      switchTab(activeTab);
    } catch (error) {
      console.error("Error parsing imported file:", error);
      showNotification(
        "Failed to read or parse the file. It may be corrupted.",
        "warning"
      );
      hideLoading();
    } finally {
      // Reset the file input so the user can import the same file again if needed
      event.target.value = "";
    }
  };

  reader.onerror = function () {
    showNotification("An error occurred while reading the file.", "warning");
  };

  reader.readAsText(file);
}

// --- NEW: Admin Manual Attendance Edit/Add ---
//     Saves all data in browsers local data.

const adminAttendanceModal = document.getElementById(
  "adminEditAttendanceModal"
);

function openAdminEditAttendanceModal(recordId = null) {
  const title = document.getElementById("adminAttendanceModalTitle");
  const studentSelect = document.getElementById("adminAttendanceStudent");
  const dateInput = document.getElementById("adminAttendanceDate");
  const batchSelect = document.getElementById("adminAttendanceBatch");
  const subjectSlotSelect = document.getElementById(
    "adminAttendanceSubjectSlot"
  );
  const statusSelect = document.getElementById("adminAttendanceStatus");

  // Populate student and batch dropdowns
  studentSelect.innerHTML = "";
  appData.students
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach((s) => {
      studentSelect.innerHTML += `<option value="${s.id}">${s.name} (${s.id})</option>`;
    });

  batchSelect.innerHTML = '<option value="">-- Select Batch --</option>';
  appData.batches
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach((b) => {
      batchSelect.innerHTML += `<option value="${b.name}">${b.name}</option>`;
    });

  if (recordId) {
    // --- EDIT MODE ---
    title.textContent = "Edit Attendance Record";
    const record = appData.attendance.find((rec) => rec.id == recordId);
    if (!record) {
      showNotification("Record not found.", "warning");
      return;
    }

    adminAttendanceModal.dataset.recordId = recordId;
    studentSelect.value = record.studentId;
    dateInput.value = record.date;
    batchSelect.value = record.batchName;

    // Populate subjects for the selected batch and then select the correct one
    populateAdminAttendanceSubjects();
    subjectSlotSelect.value = `${record.subjectName}|${record.slot}`;

    statusSelect.value = record.status;
  } else {
    // --- ADD MODE ---
    title.textContent = "Add Manual Attendance Entry";
    delete adminAttendanceModal.dataset.recordId;
    studentSelect.value = "";
    dateInput.valueAsDate = new Date();
    batchSelect.value = "";
    subjectSlotSelect.innerHTML =
      '<option value="">-- Select Batch First --</option>';
    statusSelect.value = "Present";
  }

  adminAttendanceModal.style.display = "block";
}

function populateAdminAttendanceSubjects() {
  const batchName = document.getElementById("adminAttendanceBatch").value;
  const subjectSlotSelect = document.getElementById(
    "adminAttendanceSubjectSlot"
  );

  if (!batchName) {
    subjectSlotSelect.innerHTML =
      '<option value="">-- Select Batch First --</option>';
    return;
  }

  const timetable = appData.generatedTimetables.find(
    (t) => t.batch === batchName
  );
  if (!timetable) {
    subjectSlotSelect.innerHTML =
      '<option value="">-- No Timetable --</option>';
    return;
  }

  const subjectsInTimetable = new Set();
  for (const day in timetable.schedule) {
    for (const slot in timetable.schedule[day]) {
      const classInfo = timetable.schedule[day][slot];
      if (classInfo && !classInfo.isBreak) {
        subjectsInTimetable.add(`${classInfo.subject}|${slot}`);
      }
    }
  }

  subjectSlotSelect.innerHTML =
    '<option value="">-- Select Subject & Slot --</option>';
  [...subjectsInTimetable].sort().forEach((subjectSlot) => {
    const [subject, slot] = subjectSlot.split("|");
    subjectSlotSelect.innerHTML += `<option value="${subjectSlot}">${subject} (${slot})</option>`;
  });
}

function closeAdminEditAttendanceModal() {
  adminAttendanceModal.style.display = "none";
}

function saveAdminAttendanceChange() {
  const recordId = adminAttendanceModal.dataset.recordId;
  const studentId = document.getElementById("adminAttendanceStudent").value;
  const date = document.getElementById("adminAttendanceDate").value;
  const batchName = document.getElementById("adminAttendanceBatch").value;
  const subjectSlot = document.getElementById(
    "adminAttendanceSubjectSlot"
  ).value;
  const status = document.getElementById("adminAttendanceStatus").value;

  if (!studentId || !date || !batchName || !subjectSlot || !status) {
    showNotification("Please fill all fields.", "warning");
    return;
  }

  const [subjectName, slot] = subjectSlot.split("|");

  if (recordId) {
    // Edit existing record of students
    const record = appData.attendance.find((rec) => rec.id == recordId);
    Object.assign(record, {
      studentId,
      date,
      batchName,
      subjectName,
      slot,
      status,
    });
  } else {
    // Add new record of student
    const newRecord = {
      id: Date.now(),
      studentId,
      date,
      batchName,
      subjectName,
      slot,
      status,
    };
    appData.attendance.push(newRecord);
  }

  saveCoreData();
  showNotification("Attendance record saved successfully!", "success");
  closeAdminEditAttendanceModal();
  generateAttendanceReport(); // Refresh the report view
}

function deleteAttendanceRecord(recordId) {
  if (
    !confirm(
      "Are you sure you want to permanently delete this attendance record?"
    )
  ) {
    return;
  }
  appData.attendance = appData.attendance.filter((rec) => rec.id != recordId);
  saveCoreData();
  showNotification("Attendance record deleted.", "success");
  generateAttendanceReport(); // Refresh the report view
}

// --- NEW: Overtime Report Feature ---

/**
 * Calculates faculty loads and renders a report of all teachers in overtime.
 * Maximum time for a teacher is showen as 30h but 36h is the maximum limit.
 * Mostly this logic will not break but if it breaks ckeck(Assigned batches, no of classes, no of teachers).
 */
function renderOvertimeReport() {
  const container = document.getElementById("overtimeReportContainer");
  if (!container) return;

  const facultyLoads = calculateAllFacultyLoads();
  const overtimeFaculty = appData.faculty.filter(
    (f) => (facultyLoads[f.name] || 0) > f.maxHoursPerWeek
  );

  if (overtimeFaculty.length === 0) {
    container.innerHTML =
      "<p style='text-align: center; opacity: 0.7;'>No faculty members are currently in overtime. Great job! 👍</p>";
    return;
  }

  container.innerHTML = ""; // Clear previous content load to default
  overtimeFaculty
    .sort(
      (a, b) =>
        facultyLoads[b.name] -
        b.maxHoursPerWeek -
        (facultyLoads[a.name] - a.maxHoursPerWeek)
    ) // Sort by most overtime first
    .forEach((faculty) => {
      const currentLoad = facultyLoads[faculty.name];
      const maxHours = faculty.maxHoursPerWeek;
      const overtime = currentLoad - maxHours;

      const div = document.createElement("div");
      div.className = "item-entry overtime-entry";
      div.innerHTML = `
        <span><strong>${faculty.name}</strong> (${faculty.department})</span>
        <span>Load: <strong>${currentLoad}h</strong></span>
        <span>Max: <strong>${maxHours}h</strong></span>
        <span class="overtime-hours">+${overtime}h Overtime</span>
      `;
      container.appendChild(div);
    });
}
=======
// --- USER AND ROLE MANAGEMENT ---

const userCredentials = {
  admin: {
    username: "a",
    password: "a",
  },
  principal: {
    username: "principal",
    password: "password",
  },
  hod: {
    CSE: {
      username: "hodcse",
      password: "password",
    },
    Mathematics: {
      username: "hodmath",
      password: "password",
    },
    ME: {
      username: "hodme",
      password: "password",
    },
    EE: {
      username: "hodee",
      password: "password",
    },
    CE: {
      username: "hodce",
      password: "password",
    },
  },
  // Teacher credentials will be populated from the unique faculty data below.
  teacher: {},
};

// Defines the access level for each role.
const roleAccessLevels = {
  admin: "full",
  principal: "full",
  hod: "full",
  teacher: "view-only",
  student: "view-only",
};

let currentAccessLevel = "none";
let currentUser = null; // This will now hold the specific teacher object upon login.
let currentUserRole = null; // Store the string name of the current role
let currentHodBranch = null; //  Store the HOD's branch on login

// Global Data Storage
let appData = {
  classrooms: [],
  subjects: [],
  faculty: [],
  batches: [],
  // --- Time slots are now part of the core, persistent data ---
  timeSlots: [],
  breakSlot: "",
  generatedTimetables: [],
  savedTimetables: [],
  aiInsights: [],
  substitutionRequests: [],
  leaveRequests: [], // For leave management
  activityLog: [], //  For admin notifications
  students: [], // For attendance
  attendance: [], // For attendance records
};

// Global state for what is being displayed in the 'View' tab
let currentView = {
  source: "live",
  timetables: [],
};
let currentGeneratedSemesterType = null;

// Voice Recognition Setup
let recognition = null;
let voiceActive = false;

// Fixed the typo from webkistSpeechRecognition to webkitSpeechRecognition
if ("webkitSpeechRecognition" in window) {
  recognition = new webkitSpeechRecognition();
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.lang = "en-US";
}

// Initialize App
document.addEventListener("DOMContentLoaded", function () {
  const loginContainer = document.getElementById("login-container");
  const mainContainer = document.getElementById("mainContainer");
  const loginButton = document.getElementById("loginButton");
  const logoutButton = document.getElementById("logoutButton");
  const usernameInput = document.getElementById("username");
  const passwordInput = document.getElementById("password");
  const roleSelector = document.getElementById("roleSelector");
  const hodBranchContainer = document.getElementById("hodBranchContainer");
  const hodBranchSelector = document.getElementById("hodBranchSelector");
  const credentialsContainer = document.getElementById("credentials-container");
  const togglePassword = document.getElementById("togglePassword");

  // API base URL
  const isLocal =
    window.location.hostname === "127.0.0.1" ||
    window.location.hostname === "localhost";
  window.API_BASE_URL = isLocal
    ? "http://127.0.0.1:8000"
    : "https://acadify-ai-server.onrender.com";

  loginContainer.style.display = "flex";
  mainContainer.style.display = "none";

  // Handle role selection
  roleSelector.addEventListener("change", () => {
    const role = roleSelector.value;
    if (role === "hod") {
      hodBranchContainer.style.display = "block";
      credentialsContainer.classList.remove("show");
    } else {
      hodBranchContainer.style.display = "none";
      if (role) {
        credentialsContainer.classList.add("show");
      } else {
        credentialsContainer.classList.remove("show");
      }
    }
  });

  hodBranchSelector.addEventListener("change", () => {
    if (hodBranchSelector.value) {
      credentialsContainer.classList.add("show");
    } else {
      credentialsContainer.classList.remove("show");
    }
  });

  // Login handler
  const handleLogin = () => {
    const role = roleSelector.value;
    const username = usernameInput.value.trim();
    const password = passwordInput.value;
    currentUser = null; // Reset current user
    currentHodBranch = null; // Reset HOD branch

    if (!role) {
      showNotification("Please select your role first.", "warning");
      return;
    }

    let isValid = false;
    let welcomeName = role;

    switch (role) {
      case "admin":
      case "principal":
        const simpleCredentials = userCredentials[role];
        if (
          simpleCredentials &&
          simpleCredentials.username === username &&
          simpleCredentials.password === password
        ) {
          isValid = true;
        }
        break;

      case "student":
        const loggedInStudent = appData.students.find(
          (s) => s.username === username && s.password === password
        );
        if (loggedInStudent) {
          isValid = true;
          currentUser = loggedInStudent;
          welcomeName = loggedInStudent.name;
        }
        break;

      case "hod":
        const branch = hodBranchSelector.value;
        if (!branch) {
          showNotification("Please select your HOD branch.", "warning");
          return;
        }
        const hodCredentials = userCredentials.hod[branch];
        if (
          hodCredentials &&
          hodCredentials.username === username &&
          hodCredentials.password === password
        ) {
          isValid = true;
          welcomeName = `HOD (${branch})`;
          currentHodBranch = branch; // Store HOD's branch
        }
        break;

      // Teacher login logic made more robust to prevent errors.
      case "teacher":
        const teacherCredentials = userCredentials.teacher[username];
        if (teacherCredentials && teacherCredentials.password === password) {
          // Credentials match, now find the full teacher object to ensure data consistency.
          const loggedInTeacher = appData.faculty.find(
            (f) => f.username === username
          );

          if (loggedInTeacher) {
            // Only if the full object is found, the login is truly valid.
            isValid = true;
            currentUser = loggedInTeacher; // Set the specific logged-in teacher object
            welcomeName = loggedInTeacher.name;
          } else {
            // This handles a potential data inconsistency, where credentials exist but the faculty object doesn't.
            showNotification(
              "A data inconsistency was found. Please contact admin.",
              "warning"
            );
            return; // Exit the function to prevent the generic "Invalid credentials" message.
          }
        }
        break;
    }

    if (isValid) {
      // --- NEW: Check if a logged-in teacher is on approved leave ---
      if (role === "teacher" && currentUser) {
        const today = new Date();
        today.setHours(0, 0, 0, 0); // Normalize to the start of the day

        const onLeaveToday = appData.leaveRequests.find(
          (req) =>
            req.teacherUsername === currentUser.username &&
            req.status === "approved" &&
            today >= new Date(req.startDate) &&
            today <= new Date(req.endDate)
        );

        if (onLeaveToday) {
          const leaveMessage = `You are on approved leave today (${today.toLocaleDateString()}).`;
          showNotification(leaveMessage, "warning");

          // Log activity for admin to see
          const adminLogMessage = `Teacher <strong>${currentUser.name}</strong>, who is on approved leave, has logged in. Please check for required substitutions.`;
          logActivity(adminLogMessage);
        }
      }
      // --- END OF NEW FEATURE ---

      currentUserRole = role; // Set the current user's role
      currentAccessLevel = roleAccessLevels[role];
      document.body.setAttribute("data-role", role);
      loginContainer.style.display = "none";
      mainContainer.style.display = "block";
      showNotification(`Login Successful! Welcome, ${welcomeName}.`, "success");

      // Show welcome badge in header
      const badge = document.getElementById("roleBadge");
      badge.textContent = welcomeName;
      badge.style.display = "inline-block";

      renderUIForAccessLevel(currentAccessLevel, role);
    } else {
      showNotification("Invalid credentials. Please try again.", "warning");
    }
  };

  // Logout handler
  const handleLogout = () => {
    mainContainer.style.display = "none";
    loginContainer.style.display = "flex";
    usernameInput.value = "";
    passwordInput.value = "";
    roleSelector.value = "";
    hodBranchContainer.style.display = "none";
    credentialsContainer.classList.remove("show");
    document.body.setAttribute("data-access", "none");
    document.body.removeAttribute("data-role");
    document.getElementById("roleBadge").style.display = "none"; // Hide welcome badge
    currentAccessLevel = "none";
    currentUser = null;
    currentUserRole = null; // Reset the current user's role
    currentHodBranch = null; // Reset HOD branch

    // --- FIX: Reset all tabs to a default state on logout ---
    // Reloading the page is the cleanest way to reset state on logout.
    location.reload();
    // --- FIX: Reload core data to reset any role-specific filtering (like teacher's batches) ---
    if (loadCoreData()) {
      // Data was loaded from storage, update the UI lists immediately.
      updateAllLists();
    } else {
      // Fallback to sample data if no stored data is found.
      loadSampleData();
    }
    showNotification("You have been logged out.", "success");
  };

  // Password visibility toggle
  if (togglePassword) {
    togglePassword.addEventListener("click", function () {
      const type =
        passwordInput.getAttribute("type") === "password" ? "text" : "password";
      passwordInput.setAttribute("type", type);

      if (type === "text") {
        this.classList.remove("fa-eye-slash");
        this.classList.add("fa-eye");
      } else {
        this.classList.remove("fa-eye");
        this.classList.add("fa-eye-slash");
      }
    });
  }

  // Add event listeners
  loginButton.addEventListener("click", handleLogin);
  logoutButton.addEventListener("click", handleLogout);
  passwordInput.addEventListener("keypress", function (event) {
    if (event.key === "Enter") {
      event.preventDefault();
      handleLogin();
    }
  });

  // Close modal if user clicks outside of it
  window.onclick = function (event) {
    const editModal = document.getElementById("editSlotModal");
    const subModal = document.getElementById("substitutionRequestModal");
    if (event.target == editModal) closeEditModal();
    if (event.target == subModal) closeSubstitutionModal();
  };

  //  Listen for storage changes to update admin log in near real-time
  window.addEventListener("storage", (event) => {
    if (event.key === "acadifyActivityLog" && currentUserRole === "admin") {
      const newLogData = JSON.parse(event.newValue);
      appData.activityLog = newLogData;
      renderActivityLog();
      const latestEntry = newLogData[0];
      if (latestEntry) {
        showNotification(
          `New activity logged by ${latestEntry.user}. Check the dashboard.`,
          "success"
        );
      }
    }
  });

  // On initial load, fetch all data from the server.
  loadCoreDataFromServer();
  loadLeaveData(); // NEW: Load leave requests on startup

  // --- EmailJS Initialization Fix ---
  // The support form requires configuration from your EmailJS account to work.
  (function () {
    const publicKey = "KaKEe_IaU5gVDMe24";

    if (publicKey.includes("YOUR_")) {
      console.error(
        "EmailJS is not configured. Please get your Public Key from emailjs.com and add it to script.js"
      );
    } else {
      emailjs.init({
        publicKey: publicKey,
      });
    }
  })();

  // Initialize and update the clock
  updateClock();
  setInterval(updateClock, 1000);
});

// --- Activity Logging Functions ---
function logActivity(message) {
  // Don't log actions made by the admin
  if (currentUserRole === "admin") {
    return;
  }
  const userBadge = document.getElementById("roleBadge");
  const logEntry = {
    id: Date.now(),
    timestamp: new Date().toLocaleString(),
    user: userBadge.textContent,
    message: message,
  };
  appData.activityLog.unshift(logEntry);
  if (appData.activityLog.length > 50) {
    appData.activityLog.pop();
  }
  localStorage.setItem(
    "acadifyActivityLog",
    JSON.stringify(appData.activityLog)
  );
}

function renderActivityLog() {
  const container = document.getElementById("activityLogContainer");
  if (!container) return; // Only admins have this view

  // Load from storage if empty
  if (appData.activityLog.length === 0) {
    const storedLog = localStorage.getItem("acadifyActivityLog");
    if (storedLog) {
      appData.activityLog = JSON.parse(storedLog);
    }
  }

  if (appData.activityLog.length === 0) {
    container.innerHTML =
      "<p style='text-align: center; opacity: 0.7;'>No recent activity to display.</p>";
    return;
  }

  container.innerHTML = "";
  appData.activityLog.forEach((log) => {
    const div = document.createElement("div");
    div.className = "item-entry";
    div.style.flexDirection = "column";
    div.style.alignItems = "flex-start";
    div.style.borderLeft = "4px solid #04155eff";
    div.innerHTML = `
            <div>${log.message}</div>
            <div style="font-size: 0.8rem; opacity: 0.8; margin-top: 5px;">
                <i class="fa-solid fa-user" style="margin-right: 5px;"></i>By: <strong>${log.user}</strong>
                <span style="margin: 0 10px;">|</span>
                <i class="fa-solid fa-clock" style="margin-right: 5px;"></i>At: ${log.timestamp}
            </div>
        `;
    container.appendChild(div);
  });
}
// --- Activity Logging Functions ---

/**
 * Updates the clock in the header with the current Indian Standard Time (IST).
 */
function updateClock() {
  const clockElement = document.getElementById("clock");
  if (!clockElement) return;

  const now = new Date();
  const options = {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  };
  const istString = new Intl.DateTimeFormat("en-IN", options).format(now);
  clockElement.innerHTML = `🇮🇳 ${istString}`;
}

function renderUIForAccessLevel(accessLevel, role) {
  document.body.setAttribute("data-access", accessLevel);

  if (accessLevel === "full") {
    initializeAppForAdmin();
  } else {
    // Special class for teacher role is restored to show teacher-only UI elements
    document.body.classList.toggle("teacher-role", role === "teacher");
    document.body.classList.toggle("student-role", role === "student");
    initializeAppForViewer();
  }
}

function initializeAppForAdmin() {
  appData.substitutionRequests = [];
  currentView = {
    source: "live",
    timetables: [],
  };
  currentGeneratedSemesterType = null; // Reset on login

  // Data is now loaded once on page load. Here, we just ensure the UI is up to date.
  updateAllLists();
  loadSavedTimetables(); // This is for saved timetable *sessions*, separate from core data.
  updateLeaveNotificationBadge();

  renderOvertimeReport();
  generateAIInsights();
  updateDashboardMetrics();
  updateTimetableHeaders(); // Update table headers on login
  switchToFirstVisibleTab();
}

function initializeAppForViewer() {
  loadPublishedTimetable();
  // Render substitution requests if a specific teacher is logged in
  if (currentUser) {
    // Filter timetables to only show the current teacher's batches
    const teacherBatches = new Set();
    appData.generatedTimetables.forEach((tt) => {
      for (const day in tt.schedule) {
        for (const slot in tt.schedule[day]) {
          const classInfo = tt.schedule[day][slot];
          if (classInfo && classInfo.faculty === currentUser.name) {
            teacherBatches.add(tt.batch);
          }
        }
      }
    });
    appData.batches = appData.batches.filter((b) => teacherBatches.has(b.name));

    renderSubstitutionRequests();
    renderLeaveRequestsForTeacher(); // NEW
  }
  updateTimetableHeaders(); // Update table headers on login
  switchToFirstVisibleTab();
}

function addClassroom() {
  const name = document.getElementById("classroomName").value;
  const capacity = document.getElementById("classroomCapacity").value;
  const type = document.getElementById("classroomType").value;

  if (!name || !capacity || !type) {
    showNotification("Please fill all classroom fields", "warning");
    return;
  }

  const classroom = {
    id: Date.now(),
    name: name,
    capacity: parseInt(capacity),
    type: type,
    utilization: Math.random() * 100,
  };

  appData.classrooms.push(classroom);
  logActivity(
    `Added Classroom: "<strong>${name}</strong>" (${type}, ${capacity} seats)`
  ); // NEW: Log activity
  updateClassroomsList();
  updateDashboardMetrics();
  saveCoreData(); // <-- SAVE CHANGES TO SERVER

  document.getElementById("classroomName").value = "";
  document.getElementById("classroomCapacity").value = "";
  document.getElementById("classroomType").value = "";

  showNotification("Classroom added successfully! 🏫", "success");
  triggerAIAnalysis();
}

function updateClassroomsList() {
  const container = document.getElementById("classroomsList");
  container.innerHTML = "";

  appData.classrooms.forEach((classroom) => {
    const div = document.createElement("div");
    div.className = "item-entry";
    div.innerHTML = `
            <div>
                <strong>${classroom.name}</strong> - ${classroom.type} 
                <span style="color: #013916ff;">(${classroom.capacity} seats)</span>
            </div>
            <button class="delete-btn" onclick="deleteClassroom(${classroom.id})"><i class="fa-solid fa-trash" style="color: #000000;"></i></button>
        `;
    container.appendChild(div);
  });
}

function deleteClassroom(id) {
  appData.classrooms = appData.classrooms.filter((c) => c.id !== id);
  updateClassroomsList();
  updateDashboardMetrics();
  saveCoreData(); // <-- SAVE CHANGES TO SERVER
  showNotification("Classroom removed", "warning");
}

function addSubject() {
  const name = document.getElementById("subjectName").value;
  const code = document.getElementById("subjectCode").value;
  const credits = document.getElementById("subjectCredits").value;
  const hours = document.getElementById("subjectHours").value;
  const type = document.getElementById("subjectType").value;
  const duration = parseInt(document.getElementById("subjectDuration").value);

  if (!name || !code || !credits || !hours || !type) {
    showNotification("Please fill all subject fields", "warning");
    return;
  }

  const subject = {
    id: Date.now(),
    name: name,
    code: code,
    credits: parseInt(credits),
    hoursPerWeek: parseInt(hours),
    type: type,
    sessionDuration: duration,
    difficulty: Math.random() * 10 + 1,
    popularity: Math.random() * 100,
  };

  appData.subjects.push(subject);
  logActivity(`Added Subject: "<strong>${name}</strong>" (Code: ${code})`); // NEW: Log activity
  updateSubjectsList();
  updateDashboardMetrics();
  saveCoreData(); // <-- SAVE CHANGES TO SERVER

  [
    "subjectName",
    "subjectCode",
    "subjectCredits",
    "subjectHours",
    "subjectType",
    "subjectDuration",
  ].forEach((id) => {
    document.getElementById(id).value = "";
  });

  showNotification("Subject added with AI analysis! 📚", "success");
  triggerAIAnalysis();
}

function updateSubjectsList() {
  const container = document.getElementById("subjectsList");
  container.innerHTML = "";

  appData.subjects.forEach((subject) => {
    const div = document.createElement("div");
    div.className = "item-entry";
    div.innerHTML = `
            <div>
                <strong>${subject.name}</strong> (${subject.code}) - ${subject.type}
                <span style="color: #140746;">${subject.hoursPerWeek}h/week (${subject.sessionDuration}h sessions)</span>
            </div>
            <button class="delete-btn" onclick="deleteSubject(${subject.id})"><i class="fa-solid fa-trash" style="color: #000000;"></i></button>
        `;
    container.appendChild(div);
  });
}

function deleteSubject(id) {
  appData.subjects = appData.subjects.filter((s) => s.id !== id);
  updateSubjectsList();
  updateDashboardMetrics();
  saveCoreData(); // <-- SAVE CHANGES TO SERVER
  showNotification("Subject removed", "warning");
}

function addFaculty() {
  const name = document.getElementById("facultyName").value;
  const department = document.getElementById("facultyDepartment").value;
  const subjects = document.getElementById("facultySubjects").value;
  const maxHours = document.getElementById("facultyMaxHours").value;
  const leaves = document.getElementById("facultyLeaves").value;
  const username = document.getElementById("facultyUsername").value.trim();
  const password = document.getElementById("facultyPassword").value;

  if (
    !name ||
    !department ||
    !subjects ||
    !maxHours ||
    !username ||
    !password ||
    !leaves
  ) {
    showNotification(
      "Please fill all faculty fields, including username, password, and leaves.",
      "warning"
    );
    return;
  }

  if (appData.faculty.some((f) => f.username === username)) {
    showNotification(
      "This username is already taken. Please choose another.",
      "warning"
    );
    return;
  }

  const faculty = {
    id: Date.now(),
    name: name,
    username: username,
    password: password,
    department: department,
    subjects: subjects.split(",").map((s) => s.trim()),
    maxHoursPerWeek: parseInt(maxHours),
    leavesPerYear: parseInt(leaves),
    currentLoad: 0,
    satisfaction: Math.random() * 40 + 60,
    expertise: Math.random() * 5 + 3,
  };

  appData.faculty.push(faculty);

  // Detailed logging for faculty addition
  const detailedLogMessage = `
      <strong>Added Faculty: ${name}</strong>
      <div style="padding-left: 10px; margin-top: 5px; font-size: 0.9rem; opacity: 0.85; line-height: 1.4;">
          <strong>Department:</strong> ${department}<br>
          <strong>Subjects:</strong> ${subjects}<br>
          <strong>Max Hours:</strong> ${maxHours}<br>
          <strong>Avg. Leaves:</strong> ${leaves}<br>
          <strong>Username:</strong> ${username}<br>
          <strong>Password:</strong> ${password}
      </div>
  `;
  logActivity(detailedLogMessage);

  updateFacultyList();
  updateDashboardMetrics();
  updateTeacherCredentials();
  saveCoreData(); // <-- SAVE CHANGES TO SERVER

  [
    "facultyName",
    "facultyDepartment",
    "facultySubjects",
    "facultyMaxHours",
    "facultyLeaves",
    "facultyUsername",
    "facultyPassword",
  ].forEach((id) => {
    document.getElementById(id).value =
      id === "facultyPassword" ? "password" : "";
  });

  showNotification("Faculty added with skill mapping! 👨‍🏫", "success");
  triggerAIAnalysis();
}

function updateFacultyList() {
  const container = document.getElementById("facultyList");
  container.innerHTML = "";

  appData.faculty.forEach((faculty) => {
    const div = document.createElement("div");
    div.className = "item-entry";
    div.innerHTML = `
            <div>
                <strong>${faculty.name}</strong> - ${faculty.department}
                <span style="color: #013916ff;">(${
                  faculty.maxHoursPerWeek
                }h max | ${faculty.leavesPerYear || 0} leaves/yr)</span>
                <div style="font-size: 0.8rem; opacity: 0.8;">Subjects: ${faculty.subjects.join(
                  ", "
                )}</div>
            </div>
            <button class="delete-btn" onclick="deleteFaculty(${
              faculty.id
            })"><i class="fa-solid fa-trash" style="color: #000000;"></i></button>
        `;
    container.appendChild(div);
  });
}

function deleteFaculty(id) {
  appData.faculty = appData.faculty.filter((f) => f.id !== id);
  updateFacultyList();
  updateDashboardMetrics();
  updateTeacherCredentials();
  saveCoreData(); // <-- SAVE CHANGES TO SERVER
  showNotification("Faculty removed", "warning");
}

function addBatch() {
  const name = document.getElementById("batchName").value;
  const program = document.getElementById("batchProgram").value;
  const semester = document.getElementById("batchSemester").value;
  const strength = document.getElementById("batchStrength").value;

  if (!name || !program || !semester || !strength) {
    showNotification("Please fill all batch fields", "warning");
    return;
  }

  const batch = {
    id: Date.now(),
    name: name,
    program: program,
    semester: parseInt(semester),
    strength: parseInt(strength),
    subjects: appData.subjects.map((s) => s.name).slice(0, 6),
    performance: Math.random() * 40 + 60,
    engagement: Math.random() * 50 + 50,
    studentIds: [], // Will be populated later
  };

  appData.batches.push(batch);
  logActivity(
    `Added Batch: "<strong>${name}</strong>" (Program: ${program}, Sem: ${semester})`
  ); // Log activity
  updateBatchesList();
  updateDashboardMetrics();
  saveCoreData(); // <-- SAVE CHANGES TO SERVER

  ["batchName", "batchProgram", "batchSemester", "batchStrength"].forEach(
    (id) => {
      document.getElementById(id).value = "";
    }
  );

  showNotification("Batch added with performance tracking! 🎯", "success");
  triggerAIAnalysis();
}

function updateBatchesList() {
  const container = document.getElementById("batchesList");
  container.innerHTML = "";

  appData.batches.forEach((batch) => {
    const div = document.createElement("div");
    div.className = "item-entry";
    div.innerHTML = `
            <div>
                <strong>${batch.name}</strong> - ${batch.program} (Sem ${batch.semester})
                <span style="color: #04155eff;">${batch.strength} students</span>
            </div>
            <button class="delete-btn" onclick="deleteBatch(${batch.id})"><i class="fa-solid fa-trash" style="color: #000000;"></i></button>
        `;
    container.appendChild(div);
  });
}

function deleteBatch(id) {
  appData.batches = appData.batches.filter((b) => b.id !== id);
  updateBatchesList();
  updateDashboardMetrics();
  saveCoreData(); // <-- SAVE CHANGES TO SERVER
  showNotification("Batch removed", "warning");
}

function updateDashboardMetrics() {
  document.getElementById("classroomsCount").textContent =
    appData.classrooms.length;
  document.getElementById("subjectsCount").textContent =
    appData.subjects.length;
  document.getElementById("facultyCount").textContent = appData.faculty.length;
  document.getElementById("batchesCount").textContent = appData.batches.length;
  document.getElementById("studentsCount").textContent =
    appData.students.length;
}

function runDeepOptimization() {
  if (!validateData()) return;

  const selectedSemesterType = document.querySelector(
    'input[name="semesterType"]:checked'
  ).value;
  if (!selectedSemesterType) {
    showNotification(
      "Please select a semester type (Odd/Even) to generate.",
      "warning"
    );
    return;
  }

  const analysisBox = document.getElementById("generationAnalysis");
  analysisBox.style.display = "block";
  analysisBox.scrollIntoView({ behavior: "smooth", block: "center" }); // Scroll the animation into view

  const progressFill = document.getElementById("progressFill");
  const statusText = document.getElementById("analysisStatus");
  const metricsBox = document.getElementById("analysisMetrics");

  // Reset UI before starting
  progressFill.style.width = "0%";
  statusText.textContent = "Initializing AI algorithms...";
  metricsBox.style.display = "none";
  document.getElementById("optimizationScore").textContent = "0%";
  document.getElementById("conflictCount").textContent = "0";
  document.getElementById("utilizationRate").textContent = "0%";
  document.getElementById("aiConfidence").textContent = "0%";

  // Simulate a multi-step analysis process
  const steps = [
    {
      percent: 20,
      text: "Analyzing constraints...",
    },
    {
      percent: 50,
      text: "Running genetic algorithms...",
    },
    {
      percent: 80,
      text: "Resolving minor conflicts...",
    },
    {
      percent: 100,
      text: "Finalizing schedule...",
    },
  ];
  let currentStep = 0;

  const progressInterval = setInterval(() => {
    if (currentStep < steps.length) {
      progressFill.style.width = steps[currentStep].percent + "%";
      statusText.textContent = steps[currentStep].text;
      currentStep++;
    } else {
      clearInterval(progressInterval);
      statusText.textContent = "AI Analysis Complete!";

      // Display final metrics after progress is complete
      document.getElementById("optimizationScore").textContent = "92%";
      document.getElementById("conflictCount").textContent = "0";
      document.getElementById("utilizationRate").textContent = "95%";
      document.getElementById("aiConfidence").textContent = "98%";
      metricsBox.style.display = "grid"; // Make metrics visible

      // Generate the timetable data in the background
      generateOptimizedTimetable("deep", selectedSemesterType);

      // After a short delay to let the user see the result, switch tabs
      setTimeout(() => {
        showNotification("Deep AI analysis completed! 🧠", "success");
        updateInsights();
        switchTab("view");
      }, 1500);
    }
  }, 800); // Time per step
}

function validateData() {
  if (
    appData.classrooms.length === 0 ||
    appData.subjects.length === 0 ||
    appData.faculty.length === 0 ||
    appData.batches.length === 0
  ) {
    showNotification(
      "Please add all required data before optimization",
      "warning"
    );
    return false;
  }
  return true;
}

/**
 * Calculates the current scheduled hours for every faculty member.
 * @param {object} allSchedules The master schedule object being built.
 * @returns {object} An object mapping faculty names to their current hour load.
 */
function calculateCurrentLoads(allSchedules) {
  const facultyLoads = {};
  appData.faculty.forEach((f) => (facultyLoads[f.name] = 0));

  for (const batchName in allSchedules) {
    const schedule = allSchedules[batchName].schedule;
    for (const day in schedule) {
      const classInfo = schedule[day];
      Object.values(classInfo).forEach((slot) => {
        if (slot && slot.isStart && slot.faculty) {
          facultyLoads[slot.faculty] += slot.duration || 1;
        }
      });
    }
  }
  return facultyLoads;
}

function generateOptimizedTimetable(type, semesterTypeFilter) {
  if (!appData.timeSlots || appData.timeSlots.length === 0) {
    showNotification(
      "Please configure time slots before generating timetable",
      "warning"
    );
    return;
  }

  const days = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];

  // Filter batches based on semester type
  const batchesToProcess = appData.batches.filter((batch) => {
    const isCorrectSemester =
      semesterTypeFilter === "odd"
        ? batch.semester % 2 !== 0
        : batch.semester % 2 === 0;
    return isCorrectSemester;
  });

  if (batchesToProcess.length === 0) {
    showNotification(
      "No batches found for the selected semester type.",
      "warning"
    );
    return;
  }

  let allSchedules = {};
  appData.generatedTimetables = []; // Clear previous generation

  // Initialize schedules for all batches first
  batchesToProcess.forEach((batch) => {
    allSchedules[batch.name] = {
      batch: batch.name,
      schedule: {},
    };
    days.forEach((day) => {
      allSchedules[batch.name].schedule[day] = {};
      appData.timeSlots.forEach((slot) => {
        allSchedules[batch.name].schedule[day][slot] = null;
      });
    });
  });

  // Process each batch individually to ensure fair subject distribution
  batchesToProcess.forEach((batch) => {
    // Create a fresh subject pool for EACH batch
    let subjectPool = [];
    batch.subjects.forEach((subjectName) => {
      const subject = appData.subjects.find((s) => s.name === subjectName);
      if (subject) {
        const hours = subject.hoursPerWeek || 1;
        for (let i = 0; i < hours; i++) {
          subjectPool.push({ ...subject });
        }
      }
    });

    // Shuffle the subject pool to randomize placement
    subjectPool.sort(() => Math.random() - 0.5);

    days.forEach((day) => {
      appData.timeSlots.forEach((slot) => {
        // Check if slot is already filled (e.g., by a multi-hour class)
        if (allSchedules[batch.name].schedule[day][slot] !== null) {
          return;
        }

        // Handle break slot
        if (slot === appData.breakSlot) {
          allSchedules[batch.name].schedule[day][slot] = {
            isBreak: true,
            subject: "BREAK",
          };
          return;
        }

        if (subjectPool.length === 0) return;

        // Try to find a subject that can be placed here
        for (let i = 0; i < subjectPool.length; i++) {
          const subject = subjectPool[i];
          const duration = subject.sessionDuration || 1;

          // Check if the duration fits without crossing a break or the end of the day
          const slotIndex = appData.timeSlots.indexOf(slot);
          let canFit = true;
          for (let j = 0; j < duration; j++) {
            const nextSlot = appData.timeSlots[slotIndex + j];
            if (!nextSlot || nextSlot === appData.breakSlot) {
              canFit = false;
              break;
            }
          }
          if (!canFit) continue;

          // Find available faculty who can teach this subject
          const availableFaculty = appData.faculty.filter(
            (f) =>
              f.subjects.includes(subject.name) &&
              isFacultyAvailableForDuration(
                f.name,
                day,
                slot,
                duration,
                allSchedules
              )
          );
          if (availableFaculty.length === 0) continue;

          // --- NEW: Sort available faculty by workload to reduce overtime ---
          const currentLoads = calculateCurrentLoads(allSchedules);
          availableFaculty.sort((a, b) => {
            const loadA = currentLoads[a.name] || 0;
            const loadB = currentLoads[b.name] || 0;
            return loadA - loadB; // Prioritize teacher with fewer hours
          });
          // The teacher with the least workload is now at availableFaculty[0]
          const selectedFaculty = availableFaculty[0];
          // --- END NEW LOGIC ---

          // Find available classroom of the correct type
          const availableClassrooms = appData.classrooms.filter(
            (c) =>
              (c.type === subject.roomType || !subject.roomType) &&
              isClassroomAvailableForDuration(
                c.name,
                day,
                slot,
                duration,
                allSchedules
              )
          );
          if (availableClassrooms.length === 0) continue;

          // --- Assignment successful ---
          const classSession = {
            subject: subject.name,
            faculty: selectedFaculty.name, // Use the least-loaded teacher
            classroom: availableClassrooms[0].name,
            duration: duration,
            type: subject.type,
            isStart: true, // Mark this as the starting slot
          };

          // Assign the class to all slots it occupies
          for (let j = 0; j < duration; j++) {
            const currentSlot = appData.timeSlots[slotIndex + j];
            allSchedules[batch.name].schedule[day][currentSlot] = {
              ...classSession,
              isStart: j === 0, // Only the first slot is the start
            };
          }

          // Remove the assigned subject from the pool
          subjectPool.splice(i, 1);
          break; // Move to the next slot
        }
      });
    });
  });

  // Update global state
  appData.generatedTimetables = Object.values(allSchedules);
  currentGeneratedSemesterType = semesterTypeFilter;
  currentView.source = "live";
  currentView.timetables = appData.generatedTimetables;

  // Update UI
  updateTimetableHeaders();
  updateBatchSelector();

  // After generation, prompt the user to select a batch instead of auto-selecting one.
  if (appData.generatedTimetables.length > 0) {
    const colCount = appData.timeSlots.length + 1;
    document.getElementById(
      "timetableBody"
    ).innerHTML = `<tr><td colspan="${colCount}">Timetable generated. Please select a batch to view.</td></tr>`;
  }

  showNotification("Timetable generated successfully! 🎉", "success");
}

function updateBatchSelector() {
  const selector = document.getElementById("batchSelector");
  const infoLine = document.getElementById("timetable-view-info");
  let batchesToShow = [];

  if (currentUserRole !== "teacher") {
    if (currentGeneratedSemesterType) {
      batchesToShow = appData.batches.filter((batch) => {
        if (currentGeneratedSemesterType === "odd") {
          return batch.semester % 2 !== 0;
        } else {
          return batch.semester % 2 === 0;
        }
      });
      infoLine.textContent = `Showing Timetables for: ${
        currentGeneratedSemesterType.charAt(0).toUpperCase() +
        currentGeneratedSemesterType.slice(1)
      } Semesters`;
      infoLine.style.display = "block";
    } else {
      // If no specific semester type is set (e.g., after loading a saved session),
      // show all batches currently loaded in memory.
      batchesToShow = appData.batches;
      infoLine.style.display = "none"; // No specific context to show
    }
  } else {
    // For teachers, appData.batches is already filtered, so just use it.
    batchesToShow = appData.batches;
  }

  selector.innerHTML = '<option value="">Select Batch to View</option>';
  batchesToShow.forEach((batch) => {
    const option = document.createElement("option");
    option.value = batch.name;
    option.textContent = batch.name;
    selector.appendChild(option);
  });
}

function displayTimetable() {
  const selectedBatch = document.getElementById("batchSelector").value;
  const timetableBody = document.getElementById("timetableBody");
  const colCount = appData.timeSlots.length + 1;

  if (!selectedBatch) {
    timetableBody.innerHTML = `<tr><td colspan="${colCount}">Please select a batch to view.</td></tr>`;
    return;
  }

  const activeTimetables =
    currentAccessLevel === "full"
      ? currentView.timetables
      : appData.generatedTimetables;
  const timetableData = activeTimetables.find((t) => t.batch === selectedBatch);

  if (!timetableData) {
    timetableBody.innerHTML = `<tr><td colspan="${colCount}">No timetable data available for this selection.</td></tr>`;
    return;
  }

  const days = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  timetableBody.innerHTML = "";

  days.forEach((day) => {
    const row = document.createElement("tr");
    row.innerHTML = `<td style="font-weight: bold; background: var(--dark-gradient);">${day}</td>`;

    let slotsToSkip = 0;
    appData.timeSlots.forEach((slot, slotIndex) => {
      if (slotsToSkip > 0) {
        slotsToSkip--;
        return;
      }

      const classInfo = timetableData.schedule[day]?.[slot];

      if (slot === appData.breakSlot) {
        const breakCell = document.createElement("td");
        breakCell.innerHTML = `<div style="writing-mode: vertical-rl; text-orientation: mixed; margin: auto; font-weight: bold;">BREAK</div>`;
        breakCell.style.background = "var(--dark-gradient)";
        row.appendChild(breakCell);
        return;
      }

      const cell = document.createElement("td");
      if (classInfo && classInfo.isStart) {
        const duration = classInfo.duration || 1;
        cell.setAttribute("colspan", duration);
        slotsToSkip = duration - 1;

        const isTeacherViewingOthersClass =
          currentUser &&
          currentAccessLevel === "view-only" &&
          classInfo.faculty !== currentUser.name;

        if (isTeacherViewingOthersClass) {
          cell.innerHTML = `<span>-</span>`;
        } else {
          let bgGradient = "var(--primary-gradient)";
          if (classInfo.type === "Practical")
            bgGradient = "var(--success-gradient)";
          else if (classInfo.type === "Tutorial")
            bgGradient = "var(--warning-gradient)";

          const editAttributes =
            currentAccessLevel === "full"
              ? `data-action="edit" data-day="${day}" data-slot="${slot}" data-batch="${selectedBatch}"`
              : "";

          const substituteButton =
            currentUser && classInfo.faculty === currentUser.name
              ? `
              <button class="btn-slot-action" data-action="substitute" data-day="${day}" data-slot="${slot}" data-batch="${selectedBatch}">Substitute</button>
            `
              : "";

          cell.innerHTML = `
                        <div class="class-slot class-slot-merged" style="background: ${bgGradient};" ${editAttributes}>
                            <div class="class-duration-badge">${duration} Hr ${
            duration > 1 ? classInfo.type || "" : ""
          }</div>
                            <div class="class-subject">${
                              classInfo.subject
                            }</div>
                            <div class="class-details">${
                              classInfo.classroom
                            }</div>
                            <div class="class-details">${
                              classInfo.faculty
                            }</div>
                            <div class="slot-actions">
                                ${substituteButton}
                            </div>
                        </div>`;
        }
      } else if (!classInfo) {
        const clickHandler =
          currentAccessLevel === "full"
            ? `data-action="edit" data-day="${day}" data-slot="${slot}" data-batch="${selectedBatch}"`
            : "";
        cell.innerHTML = `<span ${clickHandler} style="cursor: pointer; display: block; width: 100%; height: 100%;">-</span>`;
      }

      row.appendChild(cell);
    });
    timetableBody.appendChild(row);
  });
}

// Add a single event listener to the timetable body to handle clicks
document.addEventListener("DOMContentLoaded", () => {
  const timetableBody = document.getElementById("timetableBody");
  if (timetableBody) {
    timetableBody.addEventListener("click", (event) => {
      const target = event.target.closest("[data-action]");
      if (!target) return;

      const { action, day, slot, batch } = target.dataset;

      if (action === "edit") {
        openEditModal(day, slot, batch);
      } else if (action === "substitute") {
        openSubstitutionModal(day, slot, batch);
      }
    });
  }
});

const substitutionModal = document.getElementById("substitutionRequestModal");

// Function to check faculty availability for a specific duration
function isFacultyAvailableForDuration(
  facultyName,
  day,
  startSlot,
  duration,
  allSchedules
) {
  const startIndex = appData.timeSlots.indexOf(startSlot);
  if (startIndex === -1) return false;

  for (let i = 0; i < duration; i++) {
    const currentSlot = appData.timeSlots[startIndex + i];
    if (!currentSlot || currentSlot === appData.breakSlot) return false; // Slot is invalid or a break

    // Check against all other batches in the generation process
    for (const batchName in allSchedules) {
      const schedule = allSchedules[batchName].schedule;
      const slotInfo = schedule[day]?.[currentSlot];
      if (slotInfo && slotInfo.faculty === facultyName) {
        return false; // Conflict found
      }
    }
  }
  return true; // No conflicts
}

// Function to check classroom availability for a specific duration
function isClassroomAvailableForDuration(
  classroomName,
  day,
  startSlot,
  duration,
  allSchedules
) {
  const startIndex = appData.timeSlots.indexOf(startSlot);
  if (startIndex === -1) return false;

  for (let i = 0; i < duration; i++) {
    const currentSlot = appData.timeSlots[startIndex + i];
    if (!currentSlot || currentSlot === appData.breakSlot) return false; // Slot is invalid or a break

    // Check against all other batches
    for (const batchName in allSchedules) {
      const schedule = allSchedules[batchName].schedule;
      const slotInfo = schedule[day]?.[currentSlot];
      if (slotInfo && slotInfo.classroom === classroomName) {
        return false; // Conflict found
      }
    }
  }
  return true; // No conflicts
}

function openSubstitutionModal(day, slot, batchName) {
  const timetable = appData.generatedTimetables.find(
    (t) => t.batch === batchName
  );
  const classInfo = timetable?.schedule[day]?.[slot];

  if (!classInfo || !currentUser || classInfo.faculty !== currentUser.name) {
    showNotification(
      "You can only request substitutions for your own classes.",
      "warning"
    );
    return;
  }

  substitutionModal.dataset.day = day;
  substitutionModal.dataset.slot = slot;
  substitutionModal.dataset.batch = batchName;
  substitutionModal.dataset.subject = classInfo.subject;

  document.getElementById(
    "substitutionSlotInfo"
  ).textContent = `Requesting cover for: ${classInfo.subject} on ${day}, ${slot}`;

  const substituteSelector = document.getElementById(
    "substituteTeacherSelector"
  );
  substituteSelector.innerHTML =
    '<option value="">-- Select a Teacher --</option>';

  const duration = classInfo.duration || 1;
  const availableSubstitutes = appData.faculty.filter(
    (f) =>
      f.name !== currentUser.name &&
      f.subjects.includes(classInfo.subject) &&
      isFacultyAvailableForDuration(f.name, day, slot, duration)
  );

  if (availableSubstitutes.length > 0) {
    availableSubstitutes.forEach((sub) => {
      const option = document.createElement("option");
      option.value = sub.name;
      option.textContent = sub.name;
      substituteSelector.appendChild(option);
    });
  } else {
    substituteSelector.innerHTML =
      '<option value="">-- No available teachers found --</option>';
  }

  substitutionModal.style.display = "block";
}

function closeSubstitutionModal() {
  substitutionModal.style.display = "none";
}

function sendSubstitutionRequest() {
  const toTeacherName = document.getElementById(
    "substituteTeacherSelector"
  ).value;
  if (!toTeacherName) {
    showNotification(
      "Please select a teacher to send the request to.",
      "warning"
    );
    return;
  }

  const newRequest = {
    id: Date.now(),
    fromTeacher: currentUser.name,
    toTeacher: toTeacherName,
    day: substitutionModal.dataset.day,
    slot: substitutionModal.dataset.slot,
    batch: substitutionModal.dataset.batch,
    subject: substitutionModal.dataset.subject,
    status: "pending",
  };

  appData.substitutionRequests.push(newRequest);
  showNotification(`Substitution request sent to ${toTeacherName}.`, "success");
  closeSubstitutionModal();
}

function renderSubstitutionRequests() {
  if (!currentUser) return;

  const container = document.getElementById("requestsListContainer");
  const pendingRequests = appData.substitutionRequests.filter(
    (req) => req.toTeacher === currentUser.name && req.status === "pending"
  );

  const badge = document.getElementById("requestNotificationBadge");
  if (pendingRequests.length > 0) {
    badge.textContent = pendingRequests.length;
    badge.style.display = "inline-block";
  } else {
    badge.style.display = "none";
  }

  if (pendingRequests.length === 0) {
    container.innerHTML = "<p>You have no pending substitution requests.</p>";
    return;
  }

  container.innerHTML = "";
  pendingRequests.forEach((req) => {
    const card = document.createElement("div");
    card.className = "request-card glass";
    card.innerHTML = `
            <div class="request-info">
                <p><strong>From:</strong> ${req.fromTeacher}</p>
                <p><strong>Class:</strong> ${req.subject} (${req.batch})</p>
                <p><strong>When:</strong> ${req.day}, ${req.slot}</p>
            </div>
            <div class="request-actions">
                <button class="btn btn-success" onclick="handleRequest(${req.id}, true)">Accept</button>
                <button class="btn btn-warning" onclick="handleRequest(${req.id}, false)">Reject</button>
            </div>
        `;
    container.appendChild(card);
  });
}

// *** This entire function has been rewritten for clarity and correctness. ***
function handleRequest(requestId, isAccepted) {
  const request = appData.substitutionRequests.find((r) => r.id === requestId);
  if (!request) return;

  if (isAccepted) {
    const timetable = appData.generatedTimetables.find(
      (t) => t.batch === request.batch
    );
    const classInfo = timetable?.schedule[request.day]?.[request.slot];

    if (!timetable || !classInfo) {
      showNotification("Error: Could not find the class to update.", "warning");
      return;
    }

    const acceptingTeacher = request.toTeacher;
    const duration = classInfo.duration || 1;
    const startIndex = appData.timeSlots.indexOf(request.slot);

    if (startIndex === -1) {
      showNotification(
        "An internal error occurred (invalid time slot).",
        "warning"
      );
      return;
    }

    // Perform a direct, self-contained conflict check that is logically identical
    // to the check used when the request was created. This guarantees consistency.
    for (let i = 0; i < duration; i++) {
      const currentSlotIndex = startIndex + i;
      if (currentSlotIndex >= appData.timeSlots.length) break;
      const currentSlot = appData.timeSlots[currentSlotIndex];
      if (currentSlot === appData.breakSlot) continue;

      for (const tt of appData.generatedTimetables) {
        const slotInfo = tt.schedule[request.day]?.[currentSlot];

        // A conflict exists if the accepting teacher is found in any class at the same time.
        // The slot being substituted is occupied by the requesting teacher (`fromTeacher`),
        // so this check will correctly ignore that slot and only find true conflicts.
        if (slotInfo && slotInfo.faculty === acceptingTeacher) {
          showNotification(
            `Cannot accept: You have a conflicting class (${slotInfo.subject}) in batch ${tt.batch} at ${currentSlot}.`,
            "warning"
          );
          return; // Exit on the first conflict found.
        }
      }
    }

    // --- Success Path ---
    // If the loops complete, no conflicts were found.
    classInfo.faculty = acceptingTeacher;
    request.status = "accepted";

    const logMessage = `<strong>${acceptingTeacher}</strong> accepted a substitution request from <strong>${request.fromTeacher}</strong> for the class "<strong>${request.subject}</strong>" on ${request.day} at ${request.slot}.`;
    logActivity(logMessage);

    showNotification(
      `Request accepted! You are now scheduled for ${request.subject}.`,
      "success"
    );

    // *** Auto-update the published timetable after a change ***
    updatePublishedTimetable();
    // *** END OF ADDED FEATURE ***

    // Refresh the timetable view if the user is looking at the affected batch
    if (document.getElementById("batchSelector").value === request.batch) {
      displayTimetable();
    }
  } else {
    request.status = "rejected";
    showNotification("Request has been rejected.", "warning");
  }

  renderSubstitutionRequests();
}

/**
 * This function silently updates the timetable stored in localStorage.
 * It's called after a substitution is accepted to make the change permanent
 * for all users without requiring an admin to manually re-publish.
 */
function updatePublishedTimetable() {
  // Ensure there are timetables in memory to save.
  if (appData.generatedTimetables.length === 0) {
    console.error(
      "Attempted to update published timetable, but no generated timetables exist in memory."
    );
    return;
  }

  // 1. Load the current published data to get the full batch list and semester type.
  const existingDataString = localStorage.getItem("publishedTimetableData");
  if (!existingDataString) {
    console.error(
      "Cannot update published timetable: No existing published data found to reference."
    );
    return;
  }
  const existingData = JSON.parse(existingDataString);

  // 2. Creating the new data object, using the existing full batch list and semester type.
  //    Only the 'timetables' key is updated from the current app memory.
  const dataToStore = {
    timetables: appData.generatedTimetables, // Use the MODIFIED timetables from memory
    batches: existingData.batches, // Use the UNMODIFIED full list of batches from storage
    semesterType: existingData.semesterType, // Use the UNMODIFIED semester type from storage
  };

  // 3. Save the updated object back to localStorage.
  localStorage.setItem("publishedTimetableData", JSON.stringify(dataToStore));
  console.log(
    "Published timetable was automatically updated with substitution changes."
  );
}

function publishTimetable() {
  if (appData.generatedTimetables.length === 0) {
    showNotification(
      "Please generate timetables before publishing.",
      "warning"
    );
    return;
  }

  if (!currentGeneratedSemesterType) {
    showNotification(
      "Cannot publish. Please generate a timetable for a specific semester type first.",
      "warning"
    );
    return;
  }

  // The full appData.batches is now saved, not a simplified version.
  const dataToStore = {
    timetables: appData.generatedTimetables,
    batches: appData.batches, // Save the complete batch data
    semesterType: currentGeneratedSemesterType,
  };

  localStorage.setItem("publishedTimetableData", JSON.stringify(dataToStore));
  showNotification(
    `Timetables for ${currentGeneratedSemesterType} semesters have been published successfully!`,
    "success"
  );
}

function loadPublishedTimetable() {
  const dataString = localStorage.getItem("publishedTimetableData");
  const timetableBody = document.getElementById("timetableBody");
  const selector = document.getElementById("batchSelector");
  const infoLine = document.getElementById("timetable-view-info");
  const colCount = appData.timeSlots.length + 1;

  if (dataString) {
    const storedData = JSON.parse(dataString);
    appData.generatedTimetables = storedData.timetables;

    const publishedSemesterType = storedData.semesterType;
    currentGeneratedSemesterType = publishedSemesterType;

    // 1. Load the complete batch data from the 'batches' key.
    const allPublishedBatches = storedData.batches || [];

    // 2. Filter batches based on role and semester type.
    if (currentUserRole === "teacher") {
      // For teachers, first find which batches they teach in.
      const teacherBatches = new Set();
      appData.generatedTimetables.forEach((tt) => {
        for (const day in tt.schedule) {
          for (const slot in tt.schedule[day]) {
            const classInfo = tt.schedule[day][slot];
            if (classInfo && classInfo.faculty === currentUser.name) {
              teacherBatches.add(tt.batch);
            }
          }
        }
      });
      // Then, filter the main batch list to only include those batches.
      appData.batches = allPublishedBatches.filter((b) =>
        teacherBatches.has(b.name)
      );
    } else {
      // For other viewers (like students), just filter by semester.
      appData.batches = allPublishedBatches.filter((batch) => {
        if (publishedSemesterType === "odd") {
          return batch.semester % 2 !== 0;
        } else if (publishedSemesterType === "even") {
          return batch.semester % 2 === 0;
        }
        return false;
      });
    }

    if (publishedSemesterType) {
      infoLine.textContent = `Published Timetables for: ${
        publishedSemesterType.charAt(0).toUpperCase() +
        publishedSemesterType.slice(1)
      } Semesters`;
      infoLine.style.display = "block";
    } else {
      infoLine.style.display = "none";
    }

    updateBatchSelector();
    timetableBody.innerHTML = `<tr><td colspan="${colCount}">Please select a batch to view the timetable.</td></tr>`;
  } else {
    selector.innerHTML = '<option value="">Not Available</option>';
    timetableBody.innerHTML = `<tr><td colspan="${colCount}" style="text-align: center; padding: 40px;">No timetable has been published by the administration yet.</td></tr>`;
    infoLine.style.display = "none";
  }
}

function switchTab(tabId) {
  document
    .querySelectorAll(".tab-content")
    .forEach((tab) => tab.classList.remove("active"));
  document
    .querySelectorAll(".nav-tab")
    .forEach((nav) => nav.classList.remove("active"));
  document.getElementById(tabId)?.classList.add("active");
  document
    .querySelector(`.nav-tab[data-tab="${tabId}"]`)
    ?.classList.add("active");

  // Special handling for teacher's view tab to ensure their timetable is shown
  if (tabId === "view" && currentUserRole === "teacher") {
    // The batch selector is already filtered, so we just need to trigger the display.
    // If there's only one batch, auto-select it.
    // FIX: Do not auto-select or auto-display. Let the user choose.
    const colCount = (appData.timeSlots?.length || 7) + 1;
    document.getElementById(
      "timetableBody"
    ).innerHTML = `<tr><td colspan="${colCount}">Please select a batch to view your timetable.</td></tr>`;
  }
  // For roles other than teacher, reset the view tab to its default state
  if (tabId === "view" && currentUserRole !== "teacher") {
    document.getElementById("batchSelector").value = "";
    const colCount = (appData.timeSlots?.length || 7) + 1;
    // Clear the publish button text when switching to a non-admin view
    const publishButton = document.getElementById("publishButton");
    if (publishButton) publishButton.textContent = "Publish this Timetable";

    document.getElementById(
      "timetableBody"
    ).innerHTML = `<tr><td colspan="${colCount}">Please select a batch to view.</td></tr>`;
  }

  if (tabId === "requests") {
    renderSubstitutionRequests();
  }
  if (tabId === "activity") {
    renderActivityLog();
  }
  // Handle leave tabs
  if (tabId === "leave") {
    renderLeaveBalanceForTeacher();
    renderLeaveRequestsForTeacher();
  }
  if (tabId === "leave-management") {
    renderLeaveRequestsForManager();
  }
  if (tabId === "overtime") {
    renderOvertimeReport();
  }
  if (tabId === "attendance-admin") {
    renderAttendanceForAdmin();
  }
  if (tabId === "attendance-student") {
    // When student clicks their tab, generate the report
    // Also ensure event listeners are attached if not already
    initializeStudentAttendanceView();
    generateStudentAttendanceReport();
  }
  // NEW: Populate selectors when switching to the new attendance tab
  if (tabId === "mark-attendance") {
    populateMarkAttendanceSelectors();
  }
}

/**
 * Finds the first visible navigation tab and switches to it.
 * This ensures the user always lands on a relevant screen after login.
 */
function switchToFirstVisibleTab() {
  const navTabs = document.querySelectorAll(".nav-tab");
  for (const tab of navTabs) {
    // An element is visible if its offsetParent is not null.
    if (tab.offsetParent !== null && tab.dataset.tab) {
      switchTab(tab.dataset.tab);
      return; // Exit after switching to the first one found
    }
  }
  switchTab("dashboard"); // Fallback just in case
}

function showInputForm() {
  const selectedValue = document.getElementById("smartInputSelector").value;
  document
    .querySelectorAll(".input-form")
    .forEach((form) => (form.style.display = "none"));
  if (selectedValue) {
    document.getElementById(`${selectedValue}-form`).style.display = "block";
  }
}

function viewLiveTimetable() {
  switchTab("view");
  currentView.source = "live";
  currentView.timetables = appData.generatedTimetables;
  updateBatchSelector();
  const colCount = appData.timeSlots.length + 1;
  if (appData.generatedTimetables.length === 0) {
    document.getElementById(
      "timetableBody"
    ).innerHTML = `<tr><td colspan="${colCount}" style="text-align: center; padding: 40px;">🤖 Generate a timetable first to view results</td></tr>`;
  } else {
    document.getElementById(
      "timetableBody"
    ).innerHTML = `<tr><td colspan="${colCount}">Now viewing the live generated version.<br>Please select a batch.</td></tr>`;
  }
  showNotification("Switched to live timetable view.", "success");
}

function saveCurrentTimetable() {
  if (appData.generatedTimetables.length === 0) {
    showNotification("Generate a timetable first before saving.", "warning");
    return;
  }
  const sessionName = prompt(
    "Enter a name for this timetable session:",
    `Session - ${new Date().toLocaleDateString()}`
  );
  if (!sessionName) {
    showNotification("Save operation cancelled.", "warning");
    return;
  }
  const sessionData = {
    classrooms: JSON.parse(JSON.stringify(appData.classrooms)),
    subjects: JSON.parse(JSON.stringify(appData.subjects)),
    faculty: JSON.parse(JSON.stringify(appData.faculty)),
    batches: JSON.parse(JSON.stringify(appData.batches)),
    generatedTimetables: JSON.parse(
      JSON.stringify(appData.generatedTimetables)
    ),
    semesterType: currentGeneratedSemesterType,
  };
  const saveObject = {
    id: Date.now(),
    name: sessionName,
    timestamp: new Date().toLocaleString(),
    data: sessionData,
  };
  appData.savedTimetables.unshift(saveObject);
  localStorage.setItem(
    "savedTimetableSessions",
    JSON.stringify(appData.savedTimetables)
  );
  updateSavedTimetablesList();
  showNotification(
    `Timetable session '${sessionName}' has been saved!`,
    "success"
  );
}

function loadSavedTimetables() {
  const storedSaves = localStorage.getItem("savedTimetableSessions");
  if (storedSaves) {
    appData.savedTimetables = JSON.parse(storedSaves);
  }
  updateSavedTimetablesList();
}

function updateSavedTimetablesList() {
  const container = document.getElementById("savedTimetablesListNav");
  if (!container) return;
  container.innerHTML = "";
  const header = document.createElement("div");
  header.textContent = "Saved Sessions";
  header.className = "dropdown-item-header";
  container.appendChild(header);
  if (appData.savedTimetables.length === 0) {
    const noSavesMsg = document.createElement("span");
    noSavesMsg.textContent = "No saved sessions yet.";
    noSavesMsg.style.padding = "12px 16px";
    noSavesMsg.style.opacity = "0.7";
    noSavesMsg.style.display = "block";
    container.appendChild(noSavesMsg);
    return;
  }
  appData.savedTimetables.forEach((saved) => {
    const button = document.createElement("div");
    button.className = "dropdown-item";
    button.style.display = "flex";
    button.style.justifyContent = "space-between";
    button.style.alignItems = "center";
    const infoDiv = document.createElement("div");
    infoDiv.style.cursor = "pointer";
    infoDiv.onclick = () => loadSavedSession(saved.id);
    const nameSpan = document.createElement("span");
    nameSpan.textContent = saved.name;
    nameSpan.style.fontWeight = "bold";
    infoDiv.appendChild(nameSpan);
    button.appendChild(infoDiv);
    const deleteBtn = document.createElement("i");
    deleteBtn.className = "fa-solid fa-trash";
    deleteBtn.style.cursor = "pointer";
    deleteBtn.style.color = "#ffb3b3";
    deleteBtn.title = `Delete '${saved.name}'`;
    deleteBtn.onclick = (e) => {
      e.stopPropagation();
      if (
        confirm(
          `Are you sure you want to delete the saved session "${saved.name}"?`
        )
      ) {
        deleteSavedSession(saved.id);
      }
    };
    button.appendChild(deleteBtn);
    container.appendChild(button);
  });
}

function loadSavedSession(id) {
  const session = appData.savedTimetables.find((s) => s.id === id);
  if (!session) {
    showNotification("Could not find the selected saved session.", "warning");
    return;
  }
  appData.classrooms = session.data.classrooms;
  appData.subjects = session.data.subjects;
  appData.faculty = session.data.faculty;
  appData.batches = session.data.batches;
  appData.generatedTimetables = session.data.generatedTimetables;

  // Restore the semester type from the saved session
  currentGeneratedSemesterType = session.data.semesterType || null;

  updateClassroomsList();
  updateSubjectsList();
  updateFacultyList();
  updateBatchesList();
  updateDashboardMetrics();

  currentView.source = "live"; // Treat loaded data as the new "live" data to edit
  currentView.timetables = appData.generatedTimetables;

  updateBatchSelector();
  switchTab("view");
  const colCount = appData.timeSlots.length + 1;
  document.getElementById(
    "timetableBody"
  ).innerHTML = `<tr><td colspan="${colCount}">Loaded session '${session.name}'.<br>Please select a batch to view and modify.</td></tr>`;
  showNotification(`Successfully loaded session: ${session.name}`, "success");
}

function deleteSavedSession(id) {
  appData.savedTimetables = appData.savedTimetables.filter((s) => s.id !== id);
  localStorage.setItem(
    "savedTimetableSessions",
    JSON.stringify(appData.savedTimetables)
  );
  updateSavedTimetablesList();
  showNotification("Saved session deleted successfully.", "warning");
}

const editModal = document.getElementById("editSlotModal");

function isFacultyAvailable(facultyName, day, slot) {
  for (const tt of appData.generatedTimetables) {
    const slotInfo = tt.schedule[day]?.[slot];
    if (slotInfo && slotInfo.faculty === facultyName) {
      return false;
    }
  }
  return true;
}

function isClassroomAvailable(classroomName, day, slot, subjectType) {
  // First check if room type matches subject type if provided
  if (subjectType) {
    const classroom = appData.classrooms.find((c) => c.name === classroomName);
    if (!classroom || classroom.type !== subjectType) {
      return false; // Room type doesn't match subject requirements
    }
  }

  // Then check if room is already scheduled
  for (const tt of appData.generatedTimetables) {
    const slotInfo = tt.schedule[day]?.[slot];
    if (slotInfo && slotInfo.classroom === classroomName) {
      return false; // Classroom is busy
    }
  }
  return true; // Classroom is free
}

function displayAvailableFaculty(day, slot) {
  const listContainer = document.getElementById("availableFacultyList");
  listContainer.innerHTML = "";
  const startIndex = appData.timeSlots.indexOf(slot);
  if (startIndex === -1) {
    listContainer.innerHTML =
      '<div class="item-entry">Invalid time slot selected.</div>';
    return;
  }
  const busyFaculty = new Set();
  appData.generatedTimetables.forEach((tt) => {
    const classInfo = tt.schedule[day]?.[slot];
    if (classInfo && classInfo.faculty) {
      busyFaculty.add(classInfo.faculty);
    }
  });
  const availableFaculty = appData.faculty.filter(
    (f) => !busyFaculty.has(f.name)
  );
  if (availableFaculty.length === 0) {
    listContainer.innerHTML =
      '<div class="item-entry" style="justify-content: center;">No faculty are available at this time.</div>';
    return;
  }
  availableFaculty.forEach((faculty) => {
    let consecutiveFreeSlots = 0;
    for (let i = startIndex; i < appData.timeSlots.length; i++) {
      const currentSlot = appData.timeSlots[i];
      if (currentSlot === appData.breakSlot) continue;
      if (isFacultyAvailable(faculty.name, day, currentSlot)) {
        consecutiveFreeSlots++;
      } else {
        break;
      }
    }
    const div = document.createElement("div");
    div.className = "item-entry";
    div.innerHTML = `
            <span><strong>${faculty.name}</strong></span>
            <span style="color: #a7ffa7;">Free for ${consecutiveFreeSlots} hour${
      consecutiveFreeSlots > 1 ? "s" : ""
    }</span>
        `;
    listContainer.appendChild(div);
  });
}

function displayAvailableClassrooms(day, slot) {
  const listContainer = document.getElementById("availableClassroomsList");
  listContainer.innerHTML = ""; // Clear previous list

  const startIndex = appData.timeSlots.indexOf(slot);
  if (startIndex === -1) {
    listContainer.innerHTML =
      '<div class="item-entry">Invalid time slot selected.</div>';
    return;
  }

  // Get the selected subject to filter rooms by type
  const selectedSubject = document.getElementById("editSubject").value;
  const subjectData = appData.subjects.find((s) => s.name === selectedSubject);
  const requiredRoomType = subjectData ? subjectData.roomType : null;

  // Find all classrooms that are busy in the current slot
  const busyClassrooms = new Set();
  appData.generatedTimetables.forEach((tt) => {
    const classInfo = tt.schedule[day]?.[slot];
    if (classInfo && classInfo.classroom) {
      busyClassrooms.add(classInfo.classroom);
    }
  });

  // Filter for classrooms that are not busy and match the required type
  const availableClassrooms = appData.classrooms.filter(
    (c) =>
      !busyClassrooms.has(c.name) &&
      (!requiredRoomType || c.type === requiredRoomType) // roomType must match exactly
  );

  if (availableClassrooms.length === 0) {
    listContainer.innerHTML =
      '<div class="item-entry" style="justify-content: center;">No classrooms are available at this time.</div>';
    return;
  }

  // For each available classroom, calculate how long it remains free
  availableClassrooms.forEach((classroom) => {
    let consecutiveFreeSlots = 0;
    for (let i = startIndex; i < appData.timeSlots.length; i++) {
      const currentSlot = appData.timeSlots[i];
      if (currentSlot === appData.breakSlot) continue;

      if (isClassroomAvailable(classroom.name, day, currentSlot)) {
        consecutiveFreeSlots++;
      } else {
        break; // Stop counting once a busy slot is found
      }
    }

    const div = document.createElement("div");
    div.className = "item-entry";
    div.innerHTML = `
      <span><strong>${classroom.name}</strong> (${classroom.type})</span>
      <span style="color: #a7ffa7;">Free for ${consecutiveFreeSlots} hour${
      consecutiveFreeSlots > 1 ? "s" : ""
    }</span>`;
    listContainer.appendChild(div);
  });
}

function calculateAllFacultyLoads() {
  const facultyLoads = {};
  appData.faculty.forEach((f) => (facultyLoads[f.name] = 0));
  appData.generatedTimetables.forEach((timetable) => {
    Object.values(timetable.schedule).forEach((daySchedule) => {
      Object.values(daySchedule).forEach((slotInfo) => {
        if (
          slotInfo &&
          slotInfo.isStart &&
          slotInfo.faculty &&
          facultyLoads.hasOwnProperty(slotInfo.faculty)
        ) {
          facultyLoads[slotInfo.faculty] += slotInfo.duration || 1;
        }
      });
    });
  });
  return facultyLoads;
}

function openEditModal(day, slot, batchName) {
  if (!batchName) return;
  const conflictBox = document.getElementById("conflictMessage");
  conflictBox.style.display = "none";
  conflictBox.innerHTML = "";
  const timetable = appData.generatedTimetables.find(
    (t) => t.batch === batchName
  );
  const classInfo = timetable?.schedule[day]?.[slot];
  editModal.dataset.day = day;
  editModal.dataset.slot = slot;
  editModal.dataset.batch = batchName;
  editModal.dataset.isExistingClass = !!classInfo;
  document.getElementById(
    "editingSlotInfo"
  ).textContent = `Editing: ${day}, ${slot} for ${batchName}`;
  populateDropdown(
    "editSubject",
    appData.subjects.map((s) => s.name),
    classInfo?.subject
  );
  populateDropdown(
    "editFaculty",
    appData.faculty.map((f) => f.name),
    classInfo?.faculty
  );
  populateDropdown(
    "editClassroom",
    appData.classrooms.map((c) => c.name),
    classInfo?.classroom
  );
  document.getElementById("editDuration").value = classInfo?.duration || 1;
  updateModalSuggestions();
  updateFacultyLoadDisplay();
  displayAvailableFaculty(day, slot);
  updateClassroomSuggestion();
  displayAvailableClassrooms(day, slot);
  editModal.style.display = "block";
}

function updateFacultyLoadDisplay() {
  const facultyName = document.getElementById("editFaculty").value;
  const loadInfoContainer = document.getElementById("facultyLoadInfo");
  if (!facultyName) {
    loadInfoContainer.innerHTML = "";
    return;
  }
  const allLoads = calculateAllFacultyLoads();
  const facultyData = appData.faculty.find((f) => f.name === facultyName);
  if (!facultyData) {
    loadInfoContainer.innerHTML = "";
    return;
  }
  const currentLoad = allLoads[facultyName] || 0;
  const maxHours = facultyData.maxHoursPerWeek;
  const remainingHours = maxHours - currentLoad;
  let statusHTML;
  if (remainingHours >= 0) {
    statusHTML = `<span class="load-metric healthy"><strong>${remainingHours}</strong> hours available</span>`;
  } else {
    statusHTML = `<span class="load-metric overtime"><strong>${Math.abs(
      remainingHours
    )}</strong> hours overtime</span>`;
  }
  loadInfoContainer.innerHTML = `
        <span class="load-metric">Current Load: <strong>${currentLoad}h</strong></span>
        <span class="load-metric">Max Load: <strong>${maxHours}h</strong></span>
        ${statusHTML}
    `;
}

function updateModalSuggestions() {
  const isExisting = editModal.dataset.isExistingClass === "true";
  if (isExisting) {
    getTeacherSubstitutionSuggestion();
  } else {
    getEmptySlotSuggestions();
  }
}

function getEmptySlotSuggestions() {
  const day = editModal.dataset.day;
  const slot = editModal.dataset.slot;
  const suggestionContainer = document.getElementById("smartSuggestion");
  const neededSubject =
    appData.subjects[Math.floor(Math.random() * appData.subjects.length)];
  const qualifiedAndAvailableFaculty = appData.faculty.filter(
    (f) =>
      f.subjects.includes(neededSubject.name) &&
      isFacultyAvailable(f.name, day, slot)
  );
  if (qualifiedAndAvailableFaculty.length > 0) {
    suggestionContainer.innerHTML = `
            <svg class="suggestion-icon" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path></svg>
            <span><strong>Suggestion:</strong> Schedule <strong>${neededSubject.name}</strong> with <strong>${qualifiedAndAvailableFaculty[0].name}</strong>, who is qualified and available.</span>`;
    suggestionContainer.style.display = "flex";
  } else {
    suggestionContainer.innerHTML = `
            <svg class="suggestion-icon" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path></svg>
            <span>No available teachers found for suggested subjects at this time.</span>`;
    suggestionContainer.style.display = "flex";
  }
}

function getTeacherSubstitutionSuggestion() {
  const subjectName = document.getElementById("editSubject").value;
  const currentFaculty = document.getElementById("editFaculty").value;
  const day = editModal.dataset.day;
  const slot = editModal.dataset.slot;
  const suggestionContainer = document.getElementById("smartSuggestion");
  if (!subjectName || !currentFaculty) {
    suggestionContainer.style.display = "none";
    return;
  }
  const availableSubstitutes = appData.faculty.filter(
    (f) =>
      f.name !== currentFaculty &&
      f.subjects.includes(subjectName) &&
      isFacultyAvailable(f.name, day, slot)
  );
  if (availableSubstitutes.length > 0) {
    suggestionContainer.innerHTML = `
             <svg class="suggestion-icon" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path></svg>
            <span><strong>Substitution Idea:</strong> <strong>${availableSubstitutes[0].name}</strong> is qualified and available to teach this class.</span>`;
    suggestionContainer.style.display = "flex";
  } else {
    suggestionContainer.innerHTML = `
             <svg class="suggestion-icon" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path></svg>
            <span>No other qualified and available teachers for this slot.</span>`;
    suggestionContainer.style.display = "flex";
  }
}

function updateClassroomSuggestion() {
  const day = editModal.dataset.day;
  const slot = editModal.dataset.slot;
  const suggestionContainer = document.getElementById("classroomSuggestion");

  const busyClassrooms = new Set();
  appData.generatedTimetables.forEach((tt) => {
    const classInfo = tt.schedule[day]?.[slot];
    if (classInfo && classInfo.classroom) {
      busyClassrooms.add(classInfo.classroom);
    }
  });

  const availableClassroom = appData.classrooms.find(
    (c) => !busyClassrooms.has(c.name)
  );

  if (availableClassroom) {
    suggestionContainer.innerHTML = `
            <svg class="suggestion-icon" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"></path></svg>
            <span><strong>Suggestion:</strong> Classroom <strong>${availableClassroom.name}</strong> is available for this slot.</span>`;
    suggestionContainer.style.display = "flex";
  } else {
    suggestionContainer.style.display = "none";
  }
}

function populateDropdown(selectId, options, selectedValue) {
  const select = document.getElementById(selectId);
  select.innerHTML = '<option value="">-- None --</option>';
  options.forEach((optionText) => {
    const option = document.createElement("option");
    option.value = optionText;
    option.textContent = optionText;
    if (optionText === selectedValue) {
      option.selected = true;
    }
    select.appendChild(option);
  });
}

function closeEditModal() {
  editModal.style.display = "none";
  const conflictBox = document.getElementById("conflictMessage");
  conflictBox.style.display = "none";
  conflictBox.innerHTML = "";
  document.getElementById("classroomSuggestion").style.display = "none";
}

// This function is for the admin "Edit Slot" modal. It has been restored to a stable version.
function checkForConflicts(details) {
  const { day, slot, faculty, classroom, batch, subject } = details;
  const conflictMessages = [];

  // Check if classroom type matches subject requirements
  const subjectData = appData.subjects.find((s) => s.name === subject);
  const classroomData = appData.classrooms.find((c) => c.name === classroom);
  if (subjectData && classroomData && subjectData.type !== classroomData.type) {
    conflictMessages.push(
      `Room type mismatch: ${subject} requires a ${subjectData.type} room, but ${classroom} is a ${classroomData.type} room.`
    );
  }
  for (const tt of appData.generatedTimetables) {
    if (tt.batch === batch) continue;

    const slotInfo = tt.schedule[day]?.[slot];
    if (slotInfo) {
      if (slotInfo.faculty === faculty) {
        conflictMessages.push(
          `Conflict: <strong>${faculty}</strong> is already assigned to batch <strong>${tt.batch}</strong> at this time.`
        );
      }
      if (slotInfo.classroom === classroom) {
        conflictMessages.push(
          `Conflict: Classroom <strong>${classroom}</strong> is already occupied by batch <strong>${tt.batch}</strong> at this time.`
        );
      }
    }
  }
  return {
    hasConflict: conflictMessages.length > 0,
    messages: conflictMessages,
  };
}

function saveManualChanges() {
  const day = editModal.dataset.day;
  const slot = editModal.dataset.slot;
  const batchName = editModal.dataset.batch;
  const newSubjectName = document.getElementById("editSubject").value;
  const newFaculty = document.getElementById("editFaculty").value;
  const newClassroom = document.getElementById("editClassroom").value;
  const newDuration = parseInt(document.getElementById("editDuration").value);

  // Get subject and classroom data to check room type compatibility
  const subjectData = appData.subjects.find((s) => s.name === newSubjectName);
  const classroomData = appData.classrooms.find((c) => c.name === newClassroom);
  if (subjectData && classroomData && subjectData.type !== classroomData.type) {
    showNotification(
      `Error: ${newSubjectName} requires a ${subjectData.type} room, but ${newClassroom} is a ${classroomData.type} room.`,
      "warning"
    );
    return;
  }
  const conflictBox = document.getElementById("conflictMessage");
  if (!newSubjectName || !newFaculty || !newClassroom) {
    showNotification("To save a slot, all fields must be selected.", "warning");
    return;
  }
  const startIndex = appData.timeSlots.indexOf(slot);
  const timetable = appData.generatedTimetables.find(
    (t) => t.batch === batchName
  );
  const originalClassInfo = { ...timetable.schedule[day]?.[slot] };
  if (originalClassInfo && Object.keys(originalClassInfo).length > 0) {
    const originalDuration = originalClassInfo.duration || 1;
    for (let i = 0; i < originalDuration; i++) {
      if (startIndex + i < appData.timeSlots.length) {
        delete timetable.schedule[day][appData.timeSlots[startIndex + i]];
      }
    }
  }
  for (let i = 0; i < newDuration; i++) {
    const currentSlot = appData.timeSlots[startIndex + i];
    if (!currentSlot) {
      showNotification(
        `Error: Duration of ${newDuration} hours exceeds timetable limits.`,
        "warning"
      );
      if (originalClassInfo) timetable.schedule[day][slot] = originalClassInfo;
      return;
    }
    if (currentSlot === appData.breakSlot) {
      showNotification(
        "Error: Cannot schedule a class over a break.",
        "warning"
      );
      if (originalClassInfo) timetable.schedule[day][slot] = originalClassInfo; // Restore
      return;
    }

    const conflictResult = checkForConflicts({
      batch: batchName,
      day: day,
      slot: currentSlot,
      faculty: newFaculty,
      classroom: newClassroom,
      subject: newSubjectName,
    });
    if (conflictResult.hasConflict) {
      conflictBox.innerHTML = conflictResult.messages.join("<br>");
      conflictBox.style.display = "block";
      if (originalClassInfo && Object.keys(originalClassInfo).length > 0)
        timetable.schedule[day][slot] = originalClassInfo;
      return;
    }
  }
  conflictBox.style.display = "none";
  conflictBox.innerHTML = "";
  const subjectDetails = appData.subjects.find(
    (s) => s.name === newSubjectName
  );
  for (let i = 0; i < newDuration; i++) {
    const classInfo = {
      subject: newSubjectName,
      faculty: newFaculty,
      classroom: newClassroom,
      type: subjectDetails?.type || "Theory",
      duration: newDuration,
      isStart: i === 0,
    };
    timetable.schedule[day][appData.timeSlots[startIndex + i]] = classInfo;
  }
  showNotification(`Slot updated for ${batchName}!`, "success");
  closeEditModal();
  displayTimetable();
  renderOvertimeReport();
}

function clearSlot() {
  const day = editModal.dataset.day;
  const slot = editModal.dataset.slot;
  const batchName = editModal.dataset.batch;
  const timetable = appData.generatedTimetables.find(
    (t) => t.batch === batchName
  );
  if (timetable?.schedule[day]?.[slot]) {
    const classInfo = timetable.schedule[day][slot];
    const duration = classInfo.duration || 1;
    const startIndex = appData.timeSlots.indexOf(slot);
    if (startIndex !== -1) {
      for (let i = 0; i < duration; i++) {
        if (startIndex + i < appData.timeSlots.length) {
          delete timetable.schedule[day][appData.timeSlots[startIndex + i]];
        }
      }
    }
    showNotification(`Slot cleared for ${batchName}.`, "success");
  }
  closeEditModal();
  displayTimetable();
  renderOvertimeReport();
}

function updateInsights() {
  document.getElementById("efficiencyScore").textContent =
    Math.floor(Math.random() * 20 + 80) + "%";
  document.getElementById("satisfactionIndex").textContent =
    Math.floor(Math.random() * 15 + 85) + "%";
  document.getElementById("predictiveAccuracy").textContent =
    Math.floor(Math.random() * 10 + 90) + "%";
  document.getElementById("resourceOptimization").textContent =
    Math.floor(Math.random() * 25 + 75) + "%";
}

function generateAIInsights() {
  const insights = [
    "AI optimized class distribution for maximum learning efficiency",
    "Smart room allocation reduces transition time by 40%",
    "Balanced faculty workload ensures 95% satisfaction rate",
    "Tutorial sessions strategically placed after theory classes",
  ];

  if (appData.faculty.length > 0) {
    const facultyWithHighLeaves = [...appData.faculty].sort(
      (a, b) => (b.leavesPerYear || 0) - (a.leavesPerYear || 0)
    )[0];
    if (
      facultyWithHighLeaves &&
      (facultyWithHighLeaves.leavesPerYear || 0) > 12
    ) {
      insights.push(
        `Consider backup teachers for subjects taught by <strong>${facultyWithHighLeaves.name}</strong> due to a higher average leave count.`
      );
    }
  }

  const container = document.getElementById("aiInsights");
  if (!container) return;
  container.innerHTML = "";
  insights.forEach((insight) => {
    const div = document.createElement("div");
    div.className = "suggestion-item";
    div.innerHTML = `<svg class="suggestion-icon" viewBox="0 0 24 24"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg><span>${insight}</span>`;
    container.appendChild(div);
  });
}

function triggerAIAnalysis() {
  setTimeout(() => {
    generateAIInsights();
    updateInsights();
  }, 500);
}

function startVoiceInput(fieldId) {
  if (!recognition) {
    showNotification("Voice recognition not supported", "warning");
    return;
  }
  recognition.onresult = (event) => {
    document.getElementById(fieldId).value = event.results[0][0].transcript;
    showNotification("Voice input captured!", "success");
  };
  recognition.onerror = (event) =>
    showNotification(`Voice recognition error: ${event.error}`, "warning");
  recognition.start();
  showNotification("Listening... Speak now", "success");
}

function toggleVoiceAssistant() {
  voiceActive = !voiceActive;
  const button = document.querySelector(".floating-action");
  if (voiceActive) {
    button.style.background = "var(--warning-gradient)";
    button.style.animation = "voicePulse 1s infinite";
    showNotification("Voice assistant activated!", "success");
    if (recognition) {
      recognition.continuous = true;
      recognition.onresult = (event) =>
        processVoiceCommand(
          event.results[event.results.length - 1][0].transcript.toLowerCase()
        );
      recognition.start();
    }
  } else {
    button.style.background = "var(--success-gradient)";
    button.style.animation = "none";
    showNotification("Voice assistant deactivated", "warning");
    if (recognition) recognition.stop();
  }
}

function processVoiceCommand(command) {
  if (command.includes("dashboard")) switchTab("dashboard");
  else if (command.includes("input")) switchTab("input");
  else if (command.includes("generate")) switchTab("generate");
  else if (command.includes("quick")) runQuickOptimization();
  else if (command.includes("deep")) runDeepOptimization();
}

function exportTimetable() {
  const selectedBatch = document.getElementById("batchSelector").value;
  if (!selectedBatch) {
    showNotification("Please select a batch to export.", "warning");
    return;
  }
  showNotification("Preparing PDF... Please wait.", "success");
  const timetableTable = document.getElementById("timetableDisplay");
  const { jsPDF } = window.jspdf;

  // Pass an options object to html2canvas
  html2canvas(timetableTable, {
    backgroundColor: "#A598DF", // <<< The key change is here
  })
    .then((canvas) => {
      const imgData = canvas.toDataURL("image/png");
      const pdf = new jsPDF({
        orientation: "landscape",
      });
      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();
      pdf.addImage(imgData, "PNG", 10, 10, pdfWidth - 20, pdfHeight - 20);
      pdf.save(`Timetable-${selectedBatch}.pdf`);
    })
    .catch((err) => {
      showNotification("Error generating PDF. Please try again.", "warning");
      console.error("PDF Generation Error: ", err);
    });
}

function shareOptimization() {
  const selectedBatch = document.getElementById("batchSelector").value;
  if (!selectedBatch) {
    showNotification("Please select a batch to share.", "warning");
    return;
  }
  const timetableData = appData.generatedTimetables.find(
    (t) => t.batch === selectedBatch
  );
  if (!timetableData) {
    showNotification("No timetable data available to share.", "warning");
    return;
  }
  let shareText = `Timetable for ${selectedBatch}:\n\n`;
  const days = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];
  days.forEach((day) => {
    shareText += `--- ${day} ---\n`;
    appData.timeSlots.forEach((slot) => {
      if (slot === appData.breakSlot) {
        shareText += `${slot}: --- BREAK --- \n`;
        return;
      }
      const classInfo = timetableData.schedule[day]?.[slot];
      if (classInfo && classInfo.isStart) {
        // Only log the start of a class
        shareText += `${slot}: ${classInfo.subject} with ${classInfo.faculty} in ${classInfo.classroom}\n`;
      }
    });
    shareText += "\n";
  });
  if (navigator.share) {
    navigator
      .share({
        title: `Timetable for ${selectedBatch}`,
        text: shareText,
      })
      .then(() => showNotification("Shared successfully!", "success"))
      .catch((error) => console.log("Error sharing", error));
  } else {
    navigator.clipboard
      .writeText(shareText)
      .then(() => {
        showNotification("Timetable copied to clipboard!", "success");
      })
      .catch((err) => {
        showNotification(
          "Could not copy timetable. Please try again.",
          "warning"
        );
      });
  }
}

function showLoading(title, steps) {
  const overlay = document.getElementById("loadingOverlay");
  overlay.style.display = "flex";
  document.querySelector("#loadingOverlay h2").textContent = title;
  let step = 0;
  const interval = setInterval(() => {
    if (step < steps.length) {
      document.getElementById("loadingText").textContent = steps[step++];
    } else {
      clearInterval(interval);
    }
  }, 1000);
}

function hideLoading() {
  document.getElementById("loadingOverlay").style.display = "none";
}

function showNotification(message, type) {
  const notification = document.getElementById("notification");
  notification.textContent = message;
  notification.className = `notification ${type} show`;
  setTimeout(() => notification.classList.remove("show"), 3000);
}

// --- DATA PERSISTENCE ---

function saveCoreData() {
  try {
    const coreData = {
      classrooms: appData.classrooms,
      subjects: appData.subjects,
      faculty: appData.faculty,
      batches: appData.batches,
      timeSlots: appData.timeSlots,
      breakSlot: appData.breakSlot,
      students: appData.students,
      attendance: appData.attendance,
    };

    // Use fetch to send the data to your new backend endpoint
    fetch(`${window.API_BASE_URL}/api/data/core`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(coreData),
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Server responded with status: ${response.status}`);
        }
        return response.json();
      })
      .then((data) => {
        console.log("Data successfully synced with the server:", data.message);
      })
      .catch((error) => {
        console.error("Error saving core data to server:", error);
        showNotification("Could not sync data with the server.", "warning");
      });
  } catch (error) {
    console.error("Error preparing data for saving:", error);
  }
}

function loadCoreData() {
  // This function is now a legacy placeholder.
  // The main data loading is handled by loadCoreDataFromServer().
  return false;
}

function loadCoreDataFromServer() {
  showLoading("Connecting to Server...", ["Fetching latest data..."]);
  try {
    fetch(`${window.API_BASE_URL}/api/data/core`)
      .then((response) => {
        if (!response.ok) {
          throw new Error("Could not fetch data from server.");
        }
        return response.json();
      })
      .then((data) => {
        const isDataEmpty =
          !data.faculty ||
          (data.faculty.length === 0 && data.subjects.length === 0);

        if (isDataEmpty) {
          // In production, we should not load sample data. The database is the source of truth.
          // We can show a message indicating the system is ready for setup.
          showNotification(
            "Welcome! The system is ready. Please add data via the 'Input' tab.",
            "success"
          );
        } else {
          Object.assign(appData, data);
          showNotification(
            "Successfully loaded data from the server.",
            "success"
          );
        }

        updateAllLists();
        updateDashboardMetrics();
        updateTeacherCredentials();
        updateTimetableHeaders();
        hideLoading();
      })
      .catch((error) => {
        console.error("Failed to load data from server:", error);
        showNotification(
          "Could not connect to server. Using local sample data as fallback.",
          "warning"
        );
        loadSampleData();
        updateAllLists();
        updateDashboardMetrics();
        updateTeacherCredentials();
        updateTimetableHeaders();
        hideLoading();
      });
  } catch (error) {
    console.error("Error in loadCoreDataFromServer:", error);
    hideLoading();
  }
}

function updateTeacherCredentials() {
  userCredentials.teacher = {};
  appData.faculty.forEach((f) => {
    if (f.username && f.password) {
      userCredentials.teacher[f.username] = {
        password: f.password,
      };
    }
  });
}

function resetApplicationData() {
  if (
    confirm(
      "Are you sure you want to reset all data to the original sample data? All your changes will be lost."
    )
  ) {
    // Instead of deleting from localStorage, we now load sample data
    // and overwrite the server's data with it.
    loadSampleData();
    saveCoreData(); // This sends the fresh sample data to the server.

    // Also clear other non-core data if needed (though it's better to handle this on the server)

    showNotification(
      "Server data has been reset to sample data. Reloading...",
      "success"
    );
    setTimeout(() => location.reload(), 1500);
  }
}

function updateAllLists() {
  updateClassroomsList();
  updateSubjectsList();
  updateFacultyList();
  updateBatchesList();
  updateStudentsList();
  updateTimeSlotsList(); // Update the timings list
}

function addStudent() {
  const id = document.getElementById("studentId").value.trim();
  const name = document.getElementById("studentName").value.trim();
  const branch = document.getElementById("studentBranch").value;
  const section = document.getElementById("studentSection").value;
  const phone = document.getElementById("studentPhone").value.trim();
  const email = document.getElementById("studentEmail").value.trim();

  if (!id || !name || !branch || !section || !phone || !email) {
    showNotification("Please fill all student fields.", "warning");
    return;
  }

  if (appData.students.some((student) => student.id === id)) {
    showNotification(`Student with ID ${id} already exists.`, "warning");
    return;
  }

  const newStudent = { id, name, branch, section, phone, email };
  appData.students.push(newStudent);

  logActivity(
    `Added Student: <strong>${name}</strong> (ID: ${id}, Branch: ${branch})`
  );
  updateStudentsList();
  saveCoreData();

  // Clear input fields
  document.getElementById("studentId").value = "";
  document.getElementById("studentName").value = "";
  document.getElementById("studentBranch").value = "";
  document.getElementById("studentSection").value = "";
  document.getElementById("studentPhone").value = "";
  document.getElementById("studentEmail").value = "";

  showNotification("Student added successfully! 🧑‍🎓", "success");
}

function updateStudentsList() {
  const container = document.getElementById("studentsList");
  container.innerHTML = "";

  appData.students.forEach((student) => {
    const div = document.createElement("div");
    div.className = "item-entry";
    div.innerHTML = `
      <div>
        <strong>${student.name}</strong> (${student.id}) - ${student.branch} / ${student.section}
        <div style="font-size: 0.8rem; opacity: 0.8;">
          <i class="fa-solid fa-phone" style="margin-right: 5px;"></i>${student.phone} | 
          <i class="fa-solid fa-envelope" style="margin-left: 10px; margin-right: 5px;"></i>${student.email}
        </div>
      </div>
      <button class="delete-btn" onclick="deleteStudent('${student.id}')"><i class="fa-solid fa-trash" style="color: #000000;"></i></button>
    `;
    container.appendChild(div);
  });
}

function deleteStudent(id) {
  appData.students = appData.students.filter((s) => s.id !== id);
  updateStudentsList();
  saveCoreData();
  showNotification("Student removed.", "warning");
}

// --- DYNAMIC DATA GENERATION FUNCTION ---
function loadSampleData() {
  // --- Set default timings when loading sample data ---
  appData.timeSlots = [
    "08:00AM-09:00AM",
    "09:00AM-10:00AM",
    "10:00AM-10:15AM",
    "10:15AM-11:15AM",
    "11:15AM-12:15PM",
    "12:15PM-01:15PM",
    "01:15PM-02:15PM",
  ];
  appData.breakSlot = "10:00AM-10:15AM";

  appData.classrooms =
    typeof sampleClassrooms !== "undefined" ? sampleClassrooms : [];

  const fullSubjectList =
    typeof sampleSubjects !== "undefined" ? sampleSubjects : [];

  appData.subjects = fullSubjectList.map((sub, index) => ({
    id: Date.now() + index,
    name: sub.name,
    code: `${sub.branch}${sub.sem}0${index + 1}`,
    credits: sub.hrs,
    hoursPerWeek: sub.hrs,
    type: sub.type,
    sessionDuration: sub.dur,
  }));

  //---------------- Faculty Data----------------
  // Use the pre-defined list of faculty from faculty-data.js
  appData.faculty = typeof sampleFaculty !== "undefined" ? sampleFaculty : [];

  // This part dynamically creates the login credentials from all faculty data.
  updateTeacherCredentials();

  // Use the pre-defined list of students from student-data.js
  appData.students =
    typeof sampleStudents !== "undefined" ? sampleStudents : [];

  appData.batches = [];
  const branches = ["CSE", "ME", "EE", "CE"];
  const sections = ["A", "B"];
  let batchIdCounter = 1;

  for (let year = 1; year <= 4; year++) {
    const sem1 = year * 2 - 1;
    const sem2 = year * 2;

    branches.forEach((branch) => {
      sections.forEach((section) => {
        // Batches for the odd semester of the year
        const batchName1 = `${branch}-${sem1}${section}`;
        const subjectsForSem1 = fullSubjectList
          .filter(
            (s) =>
              (s.branch === branch || s.branch === "Common") && s.sem === sem1
          )
          .map((s) => s.name);
        if (subjectsForSem1.length > 0) {
          appData.batches.push({
            id: batchIdCounter++,
            name: batchName1,
            program: `B.Tech ${branch}`,
            semester: sem1,
            strength: 50 + Math.floor(Math.random() * 10),
            subjects: subjectsForSem1,
          });
        }

        // Batches for the even semester of the year
        const batchName2 = `${branch}-${sem2}${section}`;
        const subjectsForSem2 = fullSubjectList
          .filter(
            (s) =>
              (s.branch === branch || s.branch === "Common") && s.sem === sem2
          )
          .map((s) => s.name);
        if (subjectsForSem2.length > 0) {
          appData.batches.push({
            id: batchIdCounter++,
            name: batchName2,
            program: `B.Tech ${branch}`,
            semester: sem2,
            strength: 50 + Math.floor(Math.random() * 10),
            subjects: subjectsForSem2,
          });
        }
      });
    });
  }

  // --- UPDATED: Assign students to batches based on their branch AND semester ---
  // Create a pool of unassigned students, keyed by "branch-semester"
  const studentPool = {};
  appData.students.forEach((student) => {
    const poolKey = `${student.branch}-${student.semester}`;
    if (!studentPool[poolKey]) {
      studentPool[poolKey] = [];
    }
    studentPool[poolKey].push(student.id);
  });

  // Assign students from the pool to the corresponding batches.
  // Use .map to create a new array with the updated batch objects.
  const allBatchesWithStudents = appData.batches.map((batch) => {
    const newBatch = { ...batch, studentIds: [] }; // Create a fresh copy
    const batchBranch = batch.name.split("-")[0]; // Extracts "CSE" from "CSE-1A"
    const batchSemester = batch.semester;
    const poolKey = `${batchBranch}-${batchSemester}`;

    if (studentPool[poolKey] && studentPool[poolKey].length > 0) {
      const studentsToAssign = Math.min(
        newBatch.strength,
        studentPool[poolKey].length
      );
      // Assign student IDs to the new batch object
      newBatch.studentIds = studentPool[poolKey].splice(0, studentsToAssign);
    }
    return newBatch;
  });
  appData.batches = allBatchesWithStudents;

  // Initial UI update after loading sample data
  updateAllLists();
  updateDashboardMetrics();
}

function importFromCSV(dataType, event) {
  const file = event.target.files[0];
  if (!file) {
    showNotification("No file selected.", "warning");
    return;
  }

  const reader = new FileReader();
  reader.onload = function (e) {
    const text = e.target.result;
    const rows = text.split(/\r?\n/).filter((row) => row.trim() !== "");
    if (rows.length < 2) {
      showNotification("CSV file is empty or has no data rows.", "warning");
      return;
    }

    const headers = rows[0].split(",").map((h) => h.trim());
    const data = [];
    for (let i = 1; i < rows.length; i++) {
      const values = rows[i].split(",").map((v) => v.trim());
      const obj = {};
      headers.forEach((header, index) => {
        obj[header] = values[index];
      });
      data.push(obj);
    }

    try {
      switch (dataType) {
        case "student":
          data.forEach((item) => {
            if (!item.id || !item.name || !item.branch || !item.semester)
              throw new Error(
                "Missing required student fields (id, name, branch, semester)."
              );
            if (!appData.students.some((s) => s.id === item.id)) {
              appData.students.push({
                id: item.id,
                username: item.username || item.id,
                password: item.password || "password",
                name: item.name,
                branch: item.branch,
                semester: parseInt(item.semester),
                section: item.section,
                phone: item.phone,
                email: item.email,
              });
            }
          });
          updateStudentsList();
          break;
        case "faculty":
          data.forEach((item) => {
            if (
              !item.name ||
              !item.username ||
              !item.department ||
              !item.subjects
            )
              throw new Error(
                "Missing required faculty fields (name, username, department, subjects)."
              );
            if (!appData.faculty.some((f) => f.username === item.username)) {
              appData.faculty.push({
                id: Date.now() + Math.random(),
                name: item.name,
                username: item.username,
                password: item.password || "password",
                department: item.department,
                subjects: item.subjects.split(";").map((s) => s.trim()), // Assuming subjects are semi-colon separated in CSV
                maxHoursPerWeek: parseInt(item.maxHoursPerWeek) || 20,
                leavesPerYear: parseInt(item.leavesPerYear) || 10,
              });
            }
          });
          updateFacultyList();
          updateTeacherCredentials();
          break;
        case "classroom":
          data.forEach((item) => {
            if (!item.name || !item.capacity || !item.type)
              throw new Error(
                "Missing required classroom fields (name, capacity, type)."
              );
            if (!appData.classrooms.some((c) => c.name === item.name)) {
              appData.classrooms.push({
                id: Date.now() + Math.random(),
                name: item.name,
                capacity: parseInt(item.capacity),
                type: item.type,
              });
            }
          });
          updateClassroomsList();
          break;
        case "subject":
          data.forEach((item) => {
            if (!item.name || !item.code || !item.hoursPerWeek)
              throw new Error(
                "Missing required subject fields (name, code, hoursPerWeek)."
              );
            if (!appData.subjects.some((s) => s.code === item.code)) {
              appData.subjects.push({
                id: Date.now() + Math.random(),
                name: item.name,
                code: item.code,
                credits: parseInt(item.credits) || 3,
                hoursPerWeek: parseInt(item.hoursPerWeek),
                type: item.type || "Theory",
                sessionDuration: parseInt(item.sessionDuration) || 1,
              });
            }
          });
          updateSubjectsList();
          break;
        default:
          showNotification("Unknown data type for CSV import.", "warning");
          return;
      }
      saveCoreData();
      updateDashboardMetrics();
      showNotification(
        `${data.length} ${dataType} records imported successfully!`,
        "success"
      );
    } catch (error) {
      showNotification(`Import failed: ${error.message}`, "warning");
    } finally {
      // Reset file input
      event.target.value = "";
    }
  };
  reader.readAsText(file);
}

function sendSupportEmail() {
  const category = document.getElementById("contactCategory").value;
  const priority = document.getElementById("contactPriority").value;
  const subject = document.getElementById("contactSubject").value.trim();
  const message = document.getElementById("contactMessage").value.trim();
  const userBadge = document.getElementById("roleBadge");
  const userInfo = userBadge ? userBadge.textContent : "User";

  if (!subject || !message) {
    showNotification(
      "Please fill out both the subject and message fields.",
      "warning"
    );
    return;
  }

  const serviceID = "service_80vu7pq";
  const templateID = "template_e8dms2q";

  // This check prevents the form from trying to send an email without proper configuration.
  if (serviceID.includes("YOUR_") || templateID.includes("YOUR_")) {
    showNotification(
      "EmailJS is not configured. Please add your Service ID and Template ID in the script.js file.",
      "warning"
    );
    console.error(
      "EmailJS credentials are set to placeholders. Update them in the sendSupportEmail function in script.js to enable the contact form."
    );
    return; // Stop the function from proceeding.
  }

  // Show loading overlay
  showLoading("Sending Your Message...", [
    "Contacting support...",
    "Finalizing...",
  ]);

  const fullMessage = `
    Category: ${category}
    Priority: ${priority}
    --------------------------
    
    ${message}
  `;

  const templateParams = {
    from_name: userInfo,
    subject: `[${category}] - ${subject}`,
    message: fullMessage,
  };

  emailjs.send(serviceID, templateID, templateParams).then(
    function (response) {
      console.log("SUCCESS!", response.status, response.text);
      hideLoading();
      showNotification(
        "Your support request has been sent successfully!",
        "success"
      );
      document.getElementById("contactSubject").value = "";
      document.getElementById("contactMessage").value = "";
      document.getElementById("contactCategory").value = "General Question";
      document.getElementById("contactPriority").value = "Medium";
    },
    function (error) {
      console.log("FAILED...", error);
      hideLoading();
      showNotification(
        "Failed to send message. Please try again or contact us directly.",
        "warning"
      );
    }
  );
}

// --- Institute Timing Management ---

function updateTimeSlotsList() {
  const container = document.getElementById("timeSlotsList");
  const breakSelector = document.getElementById("breakSlotSelector");

  container.innerHTML = "";
  breakSelector.innerHTML = '<option value="">-- No Break --</option>';

  // Populate list and dropdown
  appData.timeSlots.forEach((slot) => {
    // Add to the visual list
    const div = document.createElement("div");
    div.className = "item-entry";
    div.innerHTML = `
        <div><strong>${slot}</strong></div>
        <button class="delete-btn" onclick="deleteTimeSlot('${slot}')"><i class="fa-solid fa-trash" style="color: #000000;"></i></button>
    `;
    container.appendChild(div);

    // Add to the break selector dropdown
    const option = document.createElement("option");
    option.value = slot;
    option.textContent = slot;
    breakSelector.appendChild(option);
  });

  // Set the selected break time
  breakSelector.value = appData.breakSlot;
}

function addTimeSlot() {
  const startTime = document.getElementById("newSlotStart").value;
  const endTime = document.getElementById("newSlotEnd").value;

  if (!startTime || !endTime) {
    showNotification("Please select both a start and end time.", "warning");
    return;
  }

  const formatTime = (time) => {
    let [hours, minutes] = time.split(":");
    let ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    hours = hours ? hours : 12; // the hour '0' should be '12'
    return `${hours.toString().padStart(2, "0")}:${minutes}${ampm}`;
  };

  const newSlot = `${formatTime(startTime)}-${formatTime(endTime)}`;

  if (appData.timeSlots.includes(newSlot)) {
    showNotification("This time slot already exists.", "warning");
    return;
  }

  appData.timeSlots.push(newSlot);
  // A simple sort to keep slots in order
  appData.timeSlots.sort((a, b) => {
    const timeA = a.split("-")[0];
    const timeB = b.split("-")[0];
    return new Date("2025/01/01 " + timeA) - new Date("2025/01/01 " + timeB);
  });

  updateTimeSlotsList();
  showNotification("Time slot added. Remember to save changes.", "success");
}

function deleteTimeSlot(slotToDelete) {
  appData.timeSlots = appData.timeSlots.filter((slot) => slot !== slotToDelete);
  // If the deleted slot was the break slot, reset it
  if (appData.breakSlot === slotToDelete) {
    appData.breakSlot = "";
  }
  updateTimeSlotsList();
  showNotification("Time slot removed. Remember to save changes.", "warning");
}

function saveTimings() {
  appData.breakSlot = document.getElementById("breakSlotSelector").value;
  saveCoreData();
  updateTimetableHeaders(); // IMPORTANT: Refresh table headers after saving
  showNotification(
    "Institute timings have been saved successfully!",
    "success"
  );
  logActivity("Updated the institute's daily schedule and timings.");
}

// --- Dynamically Update Timetable Headers ---
function updateTimetableHeaders() {
  const header = document.getElementById("timetableHeader");
  if (!header) return;

  header.innerHTML = ""; // Clear existing headers
  const row = document.createElement("tr");

  // Day column
  const dayTh = document.createElement("th");
  dayTh.textContent = "Day";
  row.appendChild(dayTh);

  // Time slot columns
  appData.timeSlots.forEach((slot) => {
    const th = document.createElement("th");
    th.textContent = slot;
    row.appendChild(th);
  });

  header.appendChild(row);

  // Update colspan for empty messages
  const colCount = appData.timeSlots.length + 1;
  document.querySelectorAll(".timetable-table [colspan]").forEach((td) => {
    td.setAttribute("colspan", colCount);
  });
}

// --- Leave Management System ---

function saveLeaveData() {
  localStorage.setItem(
    "acadifyLeaveData",
    JSON.stringify(appData.leaveRequests)
  );
}

function loadLeaveData() {
  const storedData = localStorage.getItem("acadifyLeaveData");
  if (storedData) {
    appData.leaveRequests = JSON.parse(storedData);
  }
}

function getLeaveDays(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  const diffTime = Math.abs(end - start);
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1; // Include both start and end dates
  return diffDays;
}

function submitLeaveRequest() {
  const startDate = document.getElementById("leaveStartDate").value;
  const endDate = document.getElementById("leaveEndDate").value;
  const authority = document.getElementById("leaveAuthority").value;
  const reason = document.getElementById("leaveReason").value.trim();

  if (!startDate || !endDate || !reason) {
    showNotification(
      "Please fill all fields for the leave request.",
      "warning"
    );
    return;
  }

  if (new Date(startDate) > new Date(endDate)) {
    showNotification("Start date cannot be after the end date.", "warning");
    return;
  }

  const teacher = appData.faculty.find(
    (f) => f.username === currentUser.username
  );
  if (!teacher) {
    showNotification(
      "Could not find teacher data. Please contact admin.",
      "warning"
    );
    return;
  }

  const leaveLimit = teacher.leavesPerYear || 0;
  const approvedLeaves = appData.leaveRequests.filter(
    (req) =>
      req.teacherUsername === currentUser.username && req.status === "approved"
  );

  const approvedLeaveDays = approvedLeaves.reduce(
    (total, req) => total + getLeaveDays(req.startDate, req.endDate),
    0
  );

  const newLeaveDays = getLeaveDays(startDate, endDate);

  if (approvedLeaveDays + newLeaveDays > leaveLimit) {
    const message = `Leave limit exceeded for ${teacher.name}. Limit: ${leaveLimit}, Approved: ${approvedLeaveDays}, Requested: ${newLeaveDays}.`;
    showNotification(message, "warning");
    logActivity(`Leave Limit Alert: ${message}`);
    // Also notify admin and principal
    showNotification(`ALERT: ${message}`, "warning"); // This will show to the current user (teacher)
    // A more robust system would push a notification to a dedicated admin/principal notification center.
    // For now, we'll use the activity log which is visible to the admin.
  }

  const newRequest = {
    id: Date.now(),
    teacherName: currentUser.name,
    teacherUsername: currentUser.username,
    department: currentUser.department,
    startDate,
    endDate,
    reason,
    requestTo: authority,
    status: "pending",
  };

  appData.leaveRequests.push(newRequest);
  saveLeaveData();
  renderLeaveRequestsForTeacher();

  document.getElementById("leaveStartDate").value = "";
  document.getElementById("leaveEndDate").value = "";
  document.getElementById("leaveReason").value = "";

  showNotification("Leave request submitted successfully.", "success");
}

/**
 * Calculates and displays the leave balance for the currently logged-in teacher.
 */
function renderLeaveBalanceForTeacher() {
  if (!currentUser || currentUserRole !== "teacher") return;

  const totalLeavesEl = document.getElementById("leaveBalanceTotal");
  const takenLeavesEl = document.getElementById("leaveBalanceTaken");
  const remainingLeavesEl = document.getElementById("leaveBalanceRemaining");

  const teacher = appData.faculty.find(
    (f) => f.username === currentUser.username
  );

  if (!teacher) {
    totalLeavesEl.textContent = "-";
    takenLeavesEl.textContent = "-";
    remainingLeavesEl.textContent = "-";
    return;
  }

  const totalAnnualLeaves = teacher.leavesPerYear || 0;

  // Calculate the number of days for all approved leaves
  const approvedLeaveDays = appData.leaveRequests
    .filter(
      (req) =>
        req.teacherUsername === currentUser.username &&
        req.status === "approved"
    )
    .reduce(
      (total, req) => total + getLeaveDays(req.startDate, req.endDate),
      0
    );

  totalLeavesEl.textContent = totalAnnualLeaves;
  takenLeavesEl.textContent = approvedLeaveDays;
  remainingLeavesEl.textContent = totalAnnualLeaves - approvedLeaveDays;
}

function renderLeaveRequestsForTeacher() {
  if (!currentUser) return;
  const container = document.getElementById("leaveHistoryContainer");
  const myRequests = appData.leaveRequests
    .filter((req) => req.teacherUsername === currentUser.username)
    .reverse();

  if (myRequests.length === 0) {
    container.innerHTML =
      "<p>You have not submitted any leave requests yet.</p>";
    return;
  }

  container.innerHTML = "";
  myRequests.forEach((req) => {
    let statusColor = "#f9a825"; // Pending
    if (req.status === "approved") statusColor = "#2e7d32"; // Approved
    if (req.status === "rejected") statusColor = "#c62828"; // Rejected

    const div = document.createElement("div");
    div.className = "item-entry";
    div.style.borderLeftColor = statusColor;
    div.innerHTML = `
      <div style="flex-grow: 1;">
        <strong>${req.startDate} to ${req.endDate}</strong>
        <div style="font-size: 0.8rem; opacity: 0.8;">To: ${req.requestTo.toUpperCase()} | Status: <span style="font-weight: bold; text-transform: capitalize;">${
      req.status
    }</span></div>
        <div style="font-size: 0.9rem; margin-top: 5px;"><em>Reason: ${
          req.reason
        }</em></div>
      </div>
    `;
    container.appendChild(div);
  });
}

function updateLeaveNotificationBadge() {
  const badge = document.getElementById("leaveNotificationBadge");
  if (!badge) return;

  const pendingRequests = appData.leaveRequests.filter((req) => {
    if (req.status !== "pending") return false;

    if (currentUserRole === "admin" && req.requestTo === "admin") return true;
    if (currentUserRole === "principal" && req.requestTo === "principal")
      return true;
    if (currentUserRole === "hod" && req.requestTo === "hod") {
      const teacher = appData.faculty.find(
        (f) => f.username === req.teacherUsername
      );
      return teacher && teacher.department === currentHodBranch;
    }
    return false;
  });

  if (pendingRequests.length > 0) {
    badge.textContent = pendingRequests.length;
    badge.style.display = "inline-block";
  } else {
    badge.style.display = "none";
  }
}

function renderLeaveRequestsForManager() {
  const container = document.getElementById("incomingLeaveRequestsContainer");
  const allRequests = appData.leaveRequests
    .filter((req) => {
      if (currentUserRole === "admin") return true; // Admin sees all
      if (currentUserRole === "principal") return true; // Principal sees all
      if (currentUserRole === "hod" && req.requestTo === "hod") {
        const teacher = appData.faculty.find(
          (f) => f.username === req.teacherUsername
        );
        return teacher && teacher.department === currentHodBranch;
      }
      return false;
    })
    .reverse();

  if (allRequests.length === 0) {
    container.innerHTML = "<p>There are no leave requests at this time.</p>";
    return;
  }

  container.innerHTML = "";
  allRequests.forEach((req) => {
    const card = document.createElement("div");
    card.className = "request-card glass";
    let actions = "";
    if (req.status === "pending") {
      actions = `
            <button class="btn btn-success" onclick="handleLeaveRequest(${req.id}, true)">Approve</button>
            <button class="btn btn-danger" onclick="handleLeaveRequest(${req.id}, false)">Reject</button>
        `;
    } else if (
      req.status === "approved" &&
      (currentUserRole === "admin" || currentUserRole === "principal")
    ) {
      actions = `<button class="btn btn-warning" onclick="cancelLeaveRequest(${req.id})">Cancel Leave</button>`;
    }

    let statusColor = "#f9a825"; // Pending
    if (req.status === "approved") statusColor = "#2e7d32"; // Approved
    if (req.status === "rejected") statusColor = "#c62828"; // Rejected
    if (req.status === "cancelled") statusColor = "#808080"; // Cancelled

    card.style.borderLeftColor = statusColor;

    card.innerHTML = `
      <div class="request-info">
        <p><strong>From:</strong> ${req.teacherName} (${req.department})</p>
        <p><strong>Dates:</strong> ${req.startDate} to ${req.endDate}</p>
        <p><strong>Reason:</strong> ${req.reason}</p>
        <p><strong>Status:</strong> <span style="font-weight: bold; text-transform: capitalize;">${req.status}</span></p>
      </div>
      <div class="request-actions">
        ${actions}
      </div>
    `;
    container.appendChild(card);
  });
}

function handleLeaveRequest(requestId, isApproved) {
  const request = appData.leaveRequests.find((r) => r.id === requestId);
  if (!request) return;

  request.status = isApproved ? "approved" : "rejected";

  if (isApproved) {
    const teacher = appData.faculty.find(
      (f) => f.username === request.teacherUsername
    );
    if (teacher) {
      const leaveLimit = teacher.leavesPerYear || 0;
      const approvedLeaves = appData.leaveRequests.filter(
        (req) =>
          req.teacherUsername === request.teacherUsername &&
          req.status === "approved"
      );

      const approvedLeaveDays = approvedLeaves.reduce(
        (total, req) => total + getLeaveDays(req.startDate, req.endDate),
        0
      );

      if (approvedLeaveDays > leaveLimit) {
        const message = `Leave limit exceeded for ${teacher.name}. Limit: ${leaveLimit}, Approved: ${approvedLeaveDays}.`;
        showNotification(`ALERT: ${message}`, "warning");
        logActivity(`Leave Limit Alert (on approval): ${message}`);
      }
    }
  }

  saveLeaveData();
  renderLeaveRequestsForManager();
  updateLeaveNotificationBadge();

  const action = isApproved ? "approved" : "rejected";
  showNotification(`Leave request has been ${action}.`, "success");

  logActivity(
    `<strong>${
      action.charAt(0).toUpperCase() + action.slice(1)
    }</strong> a leave request for <strong>${
      request.teacherName
    }</strong> from ${request.startDate} to ${request.endDate}.`
  );
}

function cancelLeaveRequest(requestId) {
  const request = appData.leaveRequests.find((r) => r.id === requestId);
  if (!request) return;

  request.status = "cancelled";
  saveLeaveData();
  renderLeaveRequestsForManager();
  updateLeaveNotificationBadge();

  showNotification(`Leave request has been cancelled.`, "warning");

  logActivity(
    `<strong>Cancelled</strong> a leave request for <strong>${request.teacherName}</strong> from ${request.startDate} to ${request.endDate}.`
  );
}

// --- NEW: Attendance Management System ---

function populateMarkAttendanceSelectors() {
  const batchSelector = document.getElementById("markAttendanceBatch");
  const dateInput = document.getElementById("markAttendanceDate");
  const dayInput = document.getElementById("markAttendanceDay");

  // Function to update the day input based on the selected date
  const updateDay = () => {
    const selectedDate = new Date(dateInput.value);
    // Adjust for timezone offset to prevent day-of-the-week errors
    const timezoneOffset = selectedDate.getTimezoneOffset() * 60000;
    const utcDate = new Date(selectedDate.getTime() + timezoneOffset);
    const dayName = utcDate.toLocaleDateString("en-US", { weekday: "long" });
    dayInput.value = dayName;
    loadClassesForAttendance(); // Reload classes whenever the day changes
  };

  if (!dateInput.value) {
    dateInput.valueAsDate = new Date(); // Default to today if not set
  }
  updateDay(); // Set initial day and load classes

  // Add event listener to batch selector
  batchSelector.removeEventListener("change", loadClassesForAttendance);
  batchSelector.addEventListener("change", loadClassesForAttendance);

  // Add event listener to date input to update the day
  dateInput.removeEventListener("change", updateDay); // Prevent multiple listeners
  dateInput.addEventListener("change", updateDay);

  let batchesToShow = [];
  if (currentUserRole === "teacher" && currentUser) {
    // Find batches the teacher teaches in
    const teacherBatches = new Set();
    appData.generatedTimetables.forEach((tt) => {
      for (const day in tt.schedule) {
        for (const slot in tt.schedule[day]) {
          const classInfo = tt.schedule[day][slot];
          if (classInfo && classInfo.faculty === currentUser.name) {
            teacherBatches.add(tt.batch);
          }
        }
      }
    });
    batchesToShow = appData.batches.filter((b) => teacherBatches.has(b.name));
  } else if (currentUserRole === "hod") {
    // HOD sees all batches in their department
    batchesToShow = appData.batches.filter((b) =>
      b.program.includes(currentHodBranch)
    );
  }

  batchSelector.innerHTML = '<option value="">Select Batch</option>';
  batchesToShow.forEach((b) => {
    batchSelector.innerHTML += `<option value="${b.name}">${b.name}</option>`;
  });
}

function loadClassesForAttendance() {
  const day = document.getElementById("markAttendanceDay").value;
  const batchName = document.getElementById("markAttendanceBatch").value;
  const date = document.getElementById("markAttendanceDate").value;
  const classListContainer = document.getElementById(
    "markAttendanceClassListContainer"
  );
  const studentListContainer = document.getElementById(
    "markAttendanceStudentListContainer"
  );

  if (!day || !batchName) {
    // --- FIX: Hide student list and show message in class list ---
    classListContainer.innerHTML =
      "<p style='text-align: center; opacity: 0.7;'>Please select a date and batch to see scheduled classes.</p>";
    classListContainer.style.display = "block";
    studentListContainer.style.display = "none";
    return;
  }

  const timetable = appData.generatedTimetables.find(
    (t) => t.batch === batchName
  );
  if (!timetable) {
    // --- FIX: Hide student list and show message in class list ---
    classListContainer.innerHTML =
      "<p style='text-align: center; opacity: 0.7;'>No timetable found for this batch.</p>";
    classListContainer.style.display = "block";
    studentListContainer.style.display = "none";
    return;
  }

  const daySchedule = timetable.schedule[day] || {};
  const scheduledClasses = [];

  appData.timeSlots.forEach((slot) => {
    const classInfo = daySchedule[slot];
    if (
      classInfo &&
      classInfo.isStart &&
      classInfo.faculty === currentUser.name
    ) {
      scheduledClasses.push({ slot, ...classInfo });
    }
  });

  if (scheduledClasses.length === 0) {
    // --- FIX: Hide student list and show message in class list ---
    classListContainer.innerHTML = `<p style='text-align: center; opacity: 0.7;'>You have no classes scheduled for ${batchName} on this day.</p>`;
    classListContainer.style.display = "block";
    studentListContainer.style.display = "none";
    return;
  }

  let classCardsHTML = `<h3 class="section-title" style="font-size: 1.2rem; margin-bottom: 15px;">Your Classes for ${day}</h3>`;
  classCardsHTML += scheduledClasses
    .map((classInfo) => {
      // Check if attendance has already been taken
      const isTaken = appData.attendance.some(
        (rec) =>
          rec.date === date &&
          rec.batchName === batchName &&
          rec.slot === classInfo.slot
      );
      const buttonClass = isTaken ? "btn-success" : "btn-primary";
      const buttonText = isTaken
        ? '<i class="fa-solid fa-edit"></i> Edit Attendance'
        : "Mark Attendance";
      const onclickAction = isTaken
        ? "editAttendance"
        : "loadStudentsForAttendance";

      return `
      <div class="request-card glass">
        <div class="request-info">
            <p><strong>Time:</strong> ${classInfo.slot}</p>
            <p><strong>Subject:</strong> ${classInfo.subject}</p>
            <p><strong>Classroom:</strong> ${classInfo.classroom}</p>
        </div>
        <div class="request-actions">
            <button class="btn ${buttonClass}" onclick="${onclickAction}('${day}', '${classInfo.slot}', '${batchName}')">
              ${buttonText}
            </button>
        </div>
      </div>
    `;
    })
    .join("");

  classListContainer.innerHTML = classCardsHTML;
  classListContainer.style.display = "block";
  // --- FIX: Explicitly hide the student list until a class is clicked ---
  studentListContainer.style.display = "none";
  studentListContainer.innerHTML = "";
}

function loadStudentsForAttendance(day, slot, batchName, existingRecords = {}) {
  const studentContainer = document.getElementById(
    "markAttendanceStudentListContainer"
  );
  studentContainer.dataset.day = day;
  studentContainer.dataset.slot = slot;
  studentContainer.dataset.batch = batchName;

  const timetable = appData.generatedTimetables.find(
    (t) => t.batch === batchName
  );
  const classInfo = timetable?.schedule?.[day]?.[slot];

  const batch = appData.batches.find((b) => b.name === batchName);
  if (!batch || !batch.studentIds || batch.studentIds.length === 0) {
    showNotification("No students found for this batch.", "warning");
    return;
  }

  let studentListHTML = `
    <h3 class="section-title" style="font-size: 1.2rem; margin-bottom: 10px;">Students for ${classInfo.subject}</h3>
    <div class="optimization-controls" style="margin-bottom: 20px; justify-content: flex-start; gap: 10px;">
        <button class="btn btn-success" style="padding: 8px 15px;" onclick="markAllStudents('Present')">Mark All Present</button>
        <button class="btn btn-warning" style="padding: 8px 15px;" onclick="markAllStudents('Absent')">Mark All Absent</button>
    </div>
    <div class="item-list" style="max-height: 40vh;">
        <table class="attendance-report-table">
            <thead>
                <tr><th>Student Name (ID)</th><th style="text-align:center;">Status</th></tr>
            </thead>
            <tbody>
    `;
  batch.studentIds.forEach((studentId) => {
    const student = appData.students.find((s) => s.id === studentId);
    if (student) {
      const currentStatus = existingRecords[studentId] || "Present";
      const isPresent = currentStatus === "Present" ? "checked" : "";
      const isAbsent = currentStatus === "Absent" ? "checked" : "";
      const isLate = currentStatus === "Late" ? "checked" : "";
      const isLeave = currentStatus === "Leave" ? "checked" : "";
      studentListHTML += `
        <tr class="attendance-student-row" data-student-id="${student.id}">
          <td>${student.name} (${student.id})</td>
          <td style="text-align:center;">
            <div class="attendance-status-group">
              <label><input type="radio" name="status-${student.id}" value="Present" ${isPresent}><span>Present</span></label>
              <label><input type="radio" name="status-${student.id}" value="Absent" ${isAbsent}><span>Absent</span></label>
              <label><input type="radio" name="status-${student.id}" value="Late" ${isLate}><span>Late</span></label>
              <label><input type="radio" name="status-${student.id}" value="Leave" ${isLeave}><span>Leave</span></label>
            </div>
          </td>
        </tr>`;
    }
  });
  studentListHTML += `</tbody></table></div><div class="optimization-controls" style="margin-top: 20px;"><button class="btn btn-success" onclick="saveAttendance()">Save Attendance</button></div>`;

  studentContainer.innerHTML = studentListHTML;
  studentContainer.style.display = "block";
}

function saveAttendance() {
  const date = document.getElementById("markAttendanceDate").value;
  const studentContainer = document.getElementById(
    "markAttendanceStudentListContainer"
  );
  const { day, batch: batchName, slot } = studentContainer.dataset;

  // Remove any existing records for this specific class session before saving new ones
  appData.attendance = appData.attendance.filter(
    (rec) =>
      !(rec.date === date && rec.batchName === batchName && rec.slot === slot)
  );

  const timetable = appData.generatedTimetables.find(
    (t) => t.batch === batchName
  );
  const subjectName = timetable?.schedule?.[day]?.[slot]?.subject;

  const studentRows = document.querySelectorAll(".attendance-student-row");
  studentRows.forEach((row) => {
    const studentId = row.dataset.studentId;
    const status = row.querySelector(
      `input[name="status-${studentId}"]:checked`
    ).value;

    const record = {
      id: Date.now() + Math.random(),
      date,
      batchName,
      subjectName,
      slot,
      studentId,
      status,
    };
    appData.attendance.push(record);
  });

  saveCoreData(); // Use the main data saving function
  showNotification("Attendance saved successfully!", "success");
  studentContainer.style.display = "none"; // Hide after saving
  loadClassesForAttendance(); // Refresh the class list to show "Attendance Taken"
  logActivity(
    `Recorded attendance for <strong>${subjectName}</strong> in batch <strong>${batchName}</strong> on ${date}.`
  );
}

function editAttendance(day, slot, batchName) {
  const date = document.getElementById("markAttendanceDate").value;

  // Find all existing records for this class session
  const existingRecordsForClass = appData.attendance.filter(
    (rec) =>
      rec.date === date && rec.batchName === batchName && rec.slot === slot
  );

  // Create a map of studentId -> status for easy lookup
  const studentStatusMap = existingRecordsForClass.reduce((acc, rec) => {
    acc[rec.studentId] = rec.status;
    return acc;
  }, {});

  // Load the student list with the existing data pre-filled
  loadStudentsForAttendance(day, slot, batchName, studentStatusMap);
}

function markAllStudents(status) {
  const studentRows = document.querySelectorAll(".attendance-student-row");
  studentRows.forEach((row) => {
    const studentId = row.dataset.studentId;
    const radioToCheck = row.querySelector(
      `input[name="status-${studentId}"][value="${status}"]`
    );
    if (radioToCheck) {
      radioToCheck.checked = true;
    }
  });
  showNotification(`All students marked as ${status}.`, "success");
}

function renderAttendanceForAdmin() {
  // Populate filters
  const batchSelector = document.getElementById("attendanceFilterBatch");
  batchSelector.innerHTML = `<option value="">All Batches</option>`; // Clear and add default
  appData.batches.forEach((b) => {
    batchSelector.innerHTML += `<option value="${b.name}">${b.name}</option>`;
  });

  const studentSelector = document.getElementById("attendanceFilterStudent");
  studentSelector.innerHTML = `<option value="">All Students</option>`; // Clear and add default
  appData.students.forEach((s) => {
    studentSelector.innerHTML += `<option value="${s.id}">${s.name} (${s.id})</option>`;
  });

  // Set default dates for the last 7 days
  const endDateInput = document.getElementById("attendanceFilterEndDate");
  const startDateInput = document.getElementById("attendanceFilterStartDate");
  const today = new Date();
  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(today.getDate() - 7);
  endDateInput.valueAsDate = today;
  startDateInput.valueAsDate = sevenDaysAgo;
}

function generateAttendanceReport() {
  const startDate = document.getElementById("attendanceFilterStartDate").value;
  const endDate = document.getElementById("attendanceFilterEndDate").value;
  const batchFilter = document.getElementById("attendanceFilterBatch").value;
  const studentFilter = document.getElementById(
    "attendanceFilterStudent"
  ).value;
  const reportResult = document.getElementById("attendanceReportResult");

  if (!startDate || !endDate) {
    showNotification("Please select both a start and end date.", "warning");
    return;
  }

  // Filter records based on date range and other filters
  const filteredRecords = appData.attendance.filter((rec) => {
    const recDate = new Date(rec.date);
    return (
      recDate >= new Date(startDate) &&
      recDate <= new Date(endDate) &&
      (!batchFilter || rec.batchName === batchFilter) &&
      (!studentFilter || rec.studentId === studentFilter)
    );
  });

  const studentAttendance = {}; // { studentId: { present: 0, total: 0 } }

  filteredRecords.forEach((rec) => {
    if (!studentAttendance[rec.studentId]) {
      studentAttendance[rec.studentId] = { present: 0, total: 0 };
    }
    studentAttendance[rec.studentId].total++;
    if (rec.status === "Present" || rec.status === "Late") {
      studentAttendance[rec.studentId].present++;
    }
  });

  const reportData = Object.entries(studentAttendance)
    .map(([studentId, data]) => {
      const percentage = data.total > 0 ? (data.present / data.total) * 100 : 0;
      const studentInfo = appData.students.find((s) => s.id === studentId);
      return {
        studentId,
        studentName: studentInfo?.name || "N/A",
        attended: data.present,
        total: data.total,
        percentage,
      };
    })
    .sort((a, b) => a.percentage - b.percentage); // Sort by lowest attendance first

  if (reportData.length === 0) {
    reportResult.innerHTML = `<p>No attendance data found for the selected criteria.</p>`;
    document.getElementById("exportReportBtn").style.display = "none";
    return;
  }

  // --- DETAILED LOG ---
  let detailedLogHTML = `
    <h3 class="section-title" style="font-size: 1.2rem; margin-top: 30px; margin-bottom: 15px;">Detailed Log</h3>
    <div class="item-list" style="max-height: 40vh;">
  `;
  filteredRecords
    .sort((a, b) => new Date(b.date) - new Date(a.date))
    .forEach((rec) => {
      const student = appData.students.find((s) => s.id === rec.studentId);
      detailedLogHTML += `
      <div class="item-entry">
        <div>
          <strong>${rec.date}</strong> - ${student?.name || rec.studentId}
          <div style="font-size: 0.9rem; opacity: 0.8;">${rec.subjectName} (${
        rec.slot
      }) - <strong>${rec.status}</strong></div>
        </div>
        <div class="request-actions">
            <button class="btn btn-primary" style="padding: 5px 10px;" onclick="openAdminEditAttendanceModal('${
              rec.id
            }')">Edit</button>
            <button class="btn btn-danger" style="padding: 5px 10px;" onclick="deleteAttendanceRecord('${
              rec.id
            }')">Delete</button>
        </div>
      </div>
    `;
    });
  detailedLogHTML += `</div>`;
  // --- END DETAILED LOG ---

  let tableHTML = `
    <h3 class="section-title" style="font-size: 1.2rem; margin-bottom: 15px;">Attendance Report (${startDate} to ${endDate})</h3>
    <table class="attendance-report-table">
        <thead>
            <tr>
                <th>Student Name</th>
                <th>Student ID</th>
                <th>Attended / Total</th>
                <th style="width: 30%;">Percentage</th>
            </tr>
        </thead>
        <tbody>
  `;

  reportData.forEach((s) => {
    let barClass = "good";
    if (s.percentage < 75) barClass = "warning";
    if (s.percentage < 50) barClass = "danger";

    tableHTML += `
      <tr>
        <td>${s.studentName}</td>
        <td>${s.studentId}</td>
        <td>${s.attended} / ${s.total}</td>
        <td>
          <div class="attendance-bar-container">
            <div class="attendance-bar ${barClass}" style="width: ${
      s.percentage
    }%;">
              ${s.percentage.toFixed(1)}%
            </div>
          </div>
        </td>
      </tr>
    `;
  });

  tableHTML += `</tbody></table>`;
  reportResult.innerHTML = tableHTML + detailedLogHTML; // Append detailed log to summary
  document.getElementById("exportReportBtn").style.display = "inline-block";
}

function exportAttendanceReport() {
  const reportTable = document.querySelector(".attendance-report-table");
  if (!reportTable) {
    showNotification("No report to export.", "warning");
    return;
  }

  let csvContent = "data:text/csv;charset=utf-8,";
  const rows = reportTable.querySelectorAll("tr");

  rows.forEach((row) => {
    const rowData = [];
    // Get both th and td elements
    row.querySelectorAll("th, td").forEach((cell, index) => {
      // For the percentage column, extract the text content of the bar
      if (index === 3 && cell.querySelector(".attendance-bar")) {
        rowData.push(
          `"${cell.querySelector(".attendance-bar").textContent.trim()}"`
        );
      } else {
        rowData.push(`"${cell.textContent.trim()}"`);
      }
    });
    csvContent += rowData.join(",") + "\r\n";
  });

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", "attendance_report.csv");
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// --- Student Attendance View ---
function initializeStudentAttendanceView() {
  if (currentUserRole !== "student") return;

  const endDateInput = document.getElementById("studentAttendanceEndDate");
  const startDateInput = document.getElementById("studentAttendanceStartDate");

  // Set default dates and add event listeners
  const today = new Date();
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(today.getDate() - 30);
  endDateInput.valueAsDate = today;
  startDateInput.valueAsDate = thirtyDaysAgo;

  startDateInput.addEventListener("change", generateStudentAttendanceReport);
  endDateInput.addEventListener("change", generateStudentAttendanceReport);

  // Initial report generation
  generateStudentAttendanceReport();
}

function generateStudentAttendanceReport() {
  if (!currentUser || currentUserRole !== "student") return;

  const startDate = document.getElementById("studentAttendanceStartDate").value;
  const endDate = document.getElementById("studentAttendanceEndDate").value;
  const resultContainer = document.getElementById("studentAttendanceResult");
  const summaryContainer = document.getElementById("studentAttendanceSummary");
  const alertsContainer = document.getElementById("studentAttendanceAlerts");

  if (!startDate || !endDate) {
    resultContainer.innerHTML = "<p>Please select a date range.</p>";
    return;
  }

  const studentRecords = appData.attendance.filter((rec) => {
    const recDate = new Date(rec.date);
    return (
      rec.studentId === currentUser.username && // Assuming student username is their ID
      recDate >= new Date(startDate) &&
      recDate <= new Date(endDate)
    );
  });

  if (studentRecords.length === 0) {
    resultContainer.innerHTML =
      "<p>No attendance records found for you in this period.</p>";
    summaryContainer.innerHTML = "";
    alertsContainer.innerHTML = "";
    return;
  }

  // --- NEW: Advanced Summary Calculation ---
  const subjectStats = {};
  let overallTotal = 0;
  let overallAttended = 0;

  studentRecords.forEach((rec) => {
    if (!subjectStats[rec.subjectName]) {
      subjectStats[rec.subjectName] = { total: 0, attended: 0 };
    }
    subjectStats[rec.subjectName].total++;
    overallTotal++;
    if (rec.status === "Present" || rec.status === "Late") {
      subjectStats[rec.subjectName].attended++;
      overallAttended++;
    }
  });

  const overallPercentage =
    overallTotal > 0 ? (overallAttended / overallTotal) * 100 : 0;

  // --- Render Summary UI ---
  const circumference = 2 * Math.PI * 52; // For a radius of 52
  const offset = circumference - (overallPercentage / 100) * circumference;

  let summaryHTML = `
    <div class="attendance-summary-container glass">
      <div class="attendance-progress-ring">
        <svg width="150" height="150" viewBox="0 0 120 120">
          <circle stroke="rgba(255, 255, 255, 0.2)" stroke-width="12" fill="transparent" r="52" cx="60" cy="60"/>
          <circle class="progress-ring-circle" stroke="#fff" stroke-width="12" fill="transparent" r="52" cx="60" cy="60"
            stroke-dasharray="${circumference}"
            stroke-dashoffset="${offset}"
          />
        </svg>
        <div class="progress-ring-text">
          <div class="progress-ring-percentage">${overallPercentage.toFixed(
            1
          )}%</div>
          <div class="progress-ring-label">Overall</div>
        </div>
      </div>
      <div>
        <h3 class="section-title" style="text-align: left; margin-bottom: 15px;">Subject-wise Breakdown</h3>
        <table class="attendance-report-table">
          <thead>
            <tr>
              <th>Subject</th>
              <th>Attended / Total</th>
              <th style="width: 30%;">Percentage</th>
            </tr>
          </thead>
          <tbody>
  `;

  let lowAttendanceAlertsHTML = "";

  Object.entries(subjectStats).forEach(([subject, stats]) => {
    const percentage =
      stats.total > 0 ? (stats.attended / stats.total) * 100 : 0;
    let barClass = "good";
    if (percentage < 75) barClass = "warning";
    if (percentage < 50) barClass = "danger";

    if (percentage < 75) {
      lowAttendanceAlertsHTML += `
            <div class="attendance-alert">
                <i class="fa-solid fa-triangle-exclamation"></i>
                <div>Your attendance in <strong>${subject}</strong> is low (${percentage.toFixed(
        1
      )}%). Please attend classes regularly.</div>
            </div>
        `;
    }

    summaryHTML += `
      <tr>
        <td>${subject}</td>
        <td>${stats.attended} / ${stats.total}</td>
        <td>
          <div class="attendance-bar-container">
            <div class="attendance-bar ${barClass}" style="width: ${percentage}%;">${percentage.toFixed()}%</div>
          </div>
        </td>
      </tr>
    `;
  });

  summaryHTML += `
        </tbody>
      </table>
      </div>
    </div>
  `;

  summaryContainer.innerHTML = summaryHTML;
  alertsContainer.innerHTML = lowAttendanceAlertsHTML;

  // --- Render Detailed Log ---
  let tableHTML = `
    <table class="attendance-report-table">
      <thead>
        <tr><th>Date</th><th>Subject</th><th>Time Slot</th><th>Status</th></tr>
      </thead>
      <tbody>
  `;
  studentRecords
    .sort((a, b) => new Date(b.date) - new Date(a.date)) // Show most recent first
    .forEach((rec) => {
      tableHTML += `
        <tr>
          <td>${rec.date}</td>
          <td>${rec.subjectName}</td>
          <td>${rec.slot}</td>
          <td><strong>${rec.status}</strong></td>
        </tr>
      `;
    })
    .join("");

  tableHTML += `</tbody></table>`;
  resultContainer.innerHTML = tableHTML;
}

/**
 * Imports attendance data from a user-selected JSON file.
 * @param {Event} event The file input change event.
 */

const exportAttendanceBtn = document.getElementById("exportAttendanceButton");
const importAttendanceBtn = document.getElementById("importAttendanceButton");

function importAttendanceData(event) {
  const file = event.target.files[0];
  if (!file) return;

  if (
    !confirm(
      "Are you sure you want to import this file? This will REPLACE all existing attendance records."
    )
  ) {
    event.target.value = ""; // Reset file input
    return;
  }

  const reader = new FileReader();
  reader.onload = function (e) {
    try {
      const importedRecords = JSON.parse(e.target.result);
      // Basic validation: check if it's an array
      if (!Array.isArray(importedRecords)) {
        throw new Error("Invalid format: Not an array.");
      }

      appData.attendance = importedRecords;
      saveCoreData(); // Persist to localStorage
      generateAttendanceReport(); // Refresh the view
      showNotification("Attendance data imported successfully!", "success");
    } catch (error) {
      showNotification(
        "Failed to parse file. It may be corrupted or in the wrong format.",
        "warning"
      );
    } finally {
      event.target.value = ""; // Reset file input
    }
  };
  reader.readAsText(file);
}

/**
 * Exports the current raw attendance data to a JSON file.
 */
function exportAttendanceData() {
  if (appData.attendance.length === 0) {
    showNotification("No attendance data to export.", "warning");
    return;
  }

  const jsonString = JSON.stringify(appData.attendance, null, 2);
  const blob = new Blob([jsonString], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  const dateStamp = new Date().toISOString().split("T")[0];
  a.download = `attendance_records_backup_${dateStamp}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showNotification("Attendance records have been exported.", "success");
}
// --- Event listeners for Import/Export buttons ---
const exportDataButton = document.getElementById("exportDataButton");
const importDataButton = document.getElementById("importDataButton");
const importFileInput = document.getElementById("importFileInput");

if (exportDataButton) {
  exportDataButton.addEventListener("click", exportAllData);
}
if (importDataButton && importFileInput) {
  importDataButton.addEventListener("click", () => importFileInput.click());
  importFileInput.addEventListener("change", importData);
}

// ... near the end of the file, before other functions like resetApplicationData() ...

// ---  DATA IMPORT/EXPORT ---

/**
 * Gathers all application data, converts it to a JSON string,
 * and triggers a download for the user to save as a local file.
 */
function exportAllData() {
  showNotification("Preparing your data file...", "success");

  // Consolidate all data into a single object
  const dataToExport = {
    classrooms: appData.classrooms,
    subjects: appData.subjects,
    faculty: appData.faculty,
    batches: appData.batches,
    timeSlots: appData.timeSlots,
    breakSlot: appData.breakSlot,
    generatedTimetables: appData.generatedTimetables,
    savedTimetables: appData.savedTimetables,
    aiInsights: appData.aiInsights,
    substitutionRequests: appData.substitutionRequests,
    leaveRequests: appData.leaveRequests,
    activityLog: appData.activityLog,
    students: appData.students,
    attendance: appData.attendance,
  };

  const jsonString = JSON.stringify(dataToExport, null, 2); // Pretty-print JSON
  const blob = new Blob([jsonString], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  // Create a descriptive filename with the current date
  const dateStamp = new Date().toISOString().split("T")[0];
  a.download = `acadify_backup_${dateStamp}.json`;

  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  // Clean up the created URL
  URL.revokeObjectURL(url);

  showNotification("Data export file has been downloaded!", "success");
}

/**
 * Handles the file selection from the import input, reads the JSON file,
 * and loads its content into the application's state.
 * @param {Event} event The file input change event.
 */
function importData(event) {
  const file = event.target.files[0];
  if (!file) {
    showNotification("No file selected for import.", "warning");
    return;
  }

  const reader = new FileReader();

  reader.onload = function (e) {
    try {
      const importedData = JSON.parse(e.target.result);

      // Basic validation to check if it's a valid Acadify file
      if (
        !importedData.classrooms ||
        !importedData.faculty ||
        !importedData.subjects
      ) {
        showNotification(
          "Invalid file format. Please import a valid Acadify-AI backup file.",
          "warning"
        );
        return;
      }

      // Overwrite the entire appData object with the imported data
      // Use Object.assign to ensure all keys are copied over
      Object.assign(appData, importedData);

      showLoading("Importing Data...", [
        "Applying new data...",
        "Refreshing UI...",
        "Finalizing...",
      ]);

      // Refresh the entire application state and UI
      updateAllLists();
      updateDashboardMetrics();
      updateTeacherCredentials();
      loadSavedTimetables();
      renderActivityLog();
      updateLeaveNotificationBadge();
      updateTimetableHeaders();

      // Save the newly imported data to the browser's local storage for persistence
      saveCoreData();
      saveLeaveData();
      localStorage.setItem(
        "savedTimetableSessions",
        JSON.stringify(appData.savedTimetables)
      );
      localStorage.setItem(
        "acadifyActivityLog",
        JSON.stringify(appData.activityLog)
      );
      localStorage.setItem(
        "acadifyAttendanceData",
        JSON.stringify(appData.attendance)
      );

      hideLoading();
      showNotification(
        "Data imported successfully! The application has been updated.",
        "success"
      );

      // Reload the current tab to ensure all data is displayed correctly
      const activeTab = document.querySelector(".tab-content.active").id;
      switchTab(activeTab);
    } catch (error) {
      console.error("Error parsing imported file:", error);
      showNotification(
        "Failed to read or parse the file. It may be corrupted.",
        "warning"
      );
      hideLoading();
    } finally {
      // Reset the file input so the user can import the same file again if needed
      event.target.value = "";
    }
  };

  reader.onerror = function () {
    showNotification("An error occurred while reading the file.", "warning");
  };

  reader.readAsText(file);
}

// --- NEW: Admin Manual Attendance Edit/Add ---
//     Saves all data in browsers local data.

const adminAttendanceModal = document.getElementById(
  "adminEditAttendanceModal"
);

function openAdminEditAttendanceModal(recordId = null) {
  const title = document.getElementById("adminAttendanceModalTitle");
  const studentSelect = document.getElementById("adminAttendanceStudent");
  const dateInput = document.getElementById("adminAttendanceDate");
  const batchSelect = document.getElementById("adminAttendanceBatch");
  const subjectSlotSelect = document.getElementById(
    "adminAttendanceSubjectSlot"
  );
  const statusSelect = document.getElementById("adminAttendanceStatus");

  // Populate student and batch dropdowns
  studentSelect.innerHTML = "";
  appData.students
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach((s) => {
      studentSelect.innerHTML += `<option value="${s.id}">${s.name} (${s.id})</option>`;
    });

  batchSelect.innerHTML = '<option value="">-- Select Batch --</option>';
  appData.batches
    .sort((a, b) => a.name.localeCompare(b.name))
    .forEach((b) => {
      batchSelect.innerHTML += `<option value="${b.name}">${b.name}</option>`;
    });

  if (recordId) {
    // --- EDIT MODE ---
    title.textContent = "Edit Attendance Record";
    const record = appData.attendance.find((rec) => rec.id == recordId);
    if (!record) {
      showNotification("Record not found.", "warning");
      return;
    }

    adminAttendanceModal.dataset.recordId = recordId;
    studentSelect.value = record.studentId;
    dateInput.value = record.date;
    batchSelect.value = record.batchName;

    // Populate subjects for the selected batch and then select the correct one
    populateAdminAttendanceSubjects();
    subjectSlotSelect.value = `${record.subjectName}|${record.slot}`;

    statusSelect.value = record.status;
  } else {
    // --- ADD MODE ---
    title.textContent = "Add Manual Attendance Entry";
    delete adminAttendanceModal.dataset.recordId;
    studentSelect.value = "";
    dateInput.valueAsDate = new Date();
    batchSelect.value = "";
    subjectSlotSelect.innerHTML =
      '<option value="">-- Select Batch First --</option>';
    statusSelect.value = "Present";
  }

  adminAttendanceModal.style.display = "block";
}

function populateAdminAttendanceSubjects() {
  const batchName = document.getElementById("adminAttendanceBatch").value;
  const subjectSlotSelect = document.getElementById(
    "adminAttendanceSubjectSlot"
  );

  if (!batchName) {
    subjectSlotSelect.innerHTML =
      '<option value="">-- Select Batch First --</option>';
    return;
  }

  const timetable = appData.generatedTimetables.find(
    (t) => t.batch === batchName
  );
  if (!timetable) {
    subjectSlotSelect.innerHTML =
      '<option value="">-- No Timetable --</option>';
    return;
  }

  const subjectsInTimetable = new Set();
  for (const day in timetable.schedule) {
    for (const slot in timetable.schedule[day]) {
      const classInfo = timetable.schedule[day][slot];
      if (classInfo && !classInfo.isBreak) {
        subjectsInTimetable.add(`${classInfo.subject}|${slot}`);
      }
    }
  }

  subjectSlotSelect.innerHTML =
    '<option value="">-- Select Subject & Slot --</option>';
  [...subjectsInTimetable].sort().forEach((subjectSlot) => {
    const [subject, slot] = subjectSlot.split("|");
    subjectSlotSelect.innerHTML += `<option value="${subjectSlot}">${subject} (${slot})</option>`;
  });
}

function closeAdminEditAttendanceModal() {
  adminAttendanceModal.style.display = "none";
}

function saveAdminAttendanceChange() {
  const recordId = adminAttendanceModal.dataset.recordId;
  const studentId = document.getElementById("adminAttendanceStudent").value;
  const date = document.getElementById("adminAttendanceDate").value;
  const batchName = document.getElementById("adminAttendanceBatch").value;
  const subjectSlot = document.getElementById(
    "adminAttendanceSubjectSlot"
  ).value;
  const status = document.getElementById("adminAttendanceStatus").value;

  if (!studentId || !date || !batchName || !subjectSlot || !status) {
    showNotification("Please fill all fields.", "warning");
    return;
  }

  const [subjectName, slot] = subjectSlot.split("|");

  if (recordId) {
    // Edit existing record of students
    const record = appData.attendance.find((rec) => rec.id == recordId);
    Object.assign(record, {
      studentId,
      date,
      batchName,
      subjectName,
      slot,
      status,
    });
  } else {
    // Add new record of student
    const newRecord = {
      id: Date.now(),
      studentId,
      date,
      batchName,
      subjectName,
      slot,
      status,
    };
    appData.attendance.push(newRecord);
  }

  saveCoreData();
  showNotification("Attendance record saved successfully!", "success");
  closeAdminEditAttendanceModal();
  generateAttendanceReport(); // Refresh the report view
}

function deleteAttendanceRecord(recordId) {
  if (
    !confirm(
      "Are you sure you want to permanently delete this attendance record?"
    )
  ) {
    return;
  }
  appData.attendance = appData.attendance.filter((rec) => rec.id != recordId);
  saveCoreData();
  showNotification("Attendance record deleted.", "success");
  generateAttendanceReport(); // Refresh the report view
}

// --- NEW: Overtime Report Feature ---

/**
 * Calculates faculty loads and renders a report of all teachers in overtime.
 * Maximum time for a teacher is showen as 30h but 36h is the maximum limit.
 * Mostly this logic will not break but if it breaks ckeck(Assigned batches, no of classes, no of teachers).
 */
function renderOvertimeReport() {
  const container = document.getElementById("overtimeReportContainer");
  if (!container) return;

  const facultyLoads = calculateAllFacultyLoads();
  const overtimeFaculty = appData.faculty.filter(
    (f) => (facultyLoads[f.name] || 0) > f.maxHoursPerWeek
  );

  if (overtimeFaculty.length === 0) {
    container.innerHTML =
      "<p style='text-align: center; opacity: 0.7;'>No faculty members are currently in overtime. Great job! 👍</p>";
    return;
  }

  container.innerHTML = ""; // Clear previous content load to default
  overtimeFaculty
    .sort(
      (a, b) =>
        facultyLoads[b.name] -
        b.maxHoursPerWeek -
        (facultyLoads[a.name] - a.maxHoursPerWeek)
    ) // Sort by most overtime first
    .forEach((faculty) => {
      const currentLoad = facultyLoads[faculty.name];
      const maxHours = faculty.maxHoursPerWeek;
      const overtime = currentLoad - maxHours;

      const div = document.createElement("div");
      div.className = "item-entry overtime-entry";
      div.innerHTML = `
        <span><strong>${faculty.name}</strong> (${faculty.department})</span>
        <span>Load: <strong>${currentLoad}h</strong></span>
        <span>Max: <strong>${maxHours}h</strong></span>
        <span class="overtime-hours">+${overtime}h Overtime</span>
      `;
      container.appendChild(div);
    });
}
>>>>>>> 02b52527ace2a1ba721fed9a5609b90a729c592a
