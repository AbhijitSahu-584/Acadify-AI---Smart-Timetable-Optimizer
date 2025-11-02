// Minimal student sample data (cleaned)
const sampleStudents = [
  {
    id: "S1",
    name: "Alice",
    username: "alice",
    password: "password",
    branch: "CSE",
    section: "A",
  },
  {
    id: "S2",
    name: "Bob",
    username: "bob",
    password: "password",
    branch: "CSE",
    section: "A",
  },
];

if (typeof module !== "undefined" && module.exports) {
  module.exports = { sampleStudents };
}
