// Minimal faculty sample data (cleaned)
const sampleFaculty = [
  { id: 'F1', name: 'Dr. Smith', username: 'smith', password: 'password', department: 'CSE' },
  { id: 'F2', name: 'Dr. Jones', username: 'jones', password: 'password', department: 'EE' }
];

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { sampleFaculty };
}
