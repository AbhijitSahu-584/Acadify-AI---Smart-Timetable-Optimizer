const mongoose = require("mongoose");
require("dotenv").config();

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error(
    "MONGODB_URI not set in environment. Set it in a .env file or environment variables."
  );
  process.exit(1);
}

(async () => {
  try {
    console.log("Attempting to connect to MongoDB...");
    await mongoose.connect(uri);
    console.log("Connected to MongoDB successfully");
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    console.error("Failed to connect to MongoDB:", err.message);
    process.exit(2);
  }
})();
