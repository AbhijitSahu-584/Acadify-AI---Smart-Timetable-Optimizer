// Minimal classroom sample data (cleaned)
const sampleClassrooms = [
  { id: 'R1', name: 'Room 101', capacity: 40, type: 'Lecture' },
  { id: 'R2', name: 'Lab 201', capacity: 30, type: 'Lab' }
];

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { sampleClassrooms };
}
