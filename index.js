import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";

const app = express();
app.use(express.json());

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const filepath = path.join(__dirname, "data.json");
let data = JSON.parse(fs.readFileSync(filepath, "utf-8"));

const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

// Helper function to add CRUD routes for an entity
function addCrudRoutes(entity) {
  // GET all
  app.get(`/api/${entity}`, (req, res) => {
    res.json(data[entity]);
  });

  // GET by ID
  app.get(`/api/${entity}/:id`, (req, res) => {
    const item = data[entity].find(i => i.id == req.params.id);
    if (!item) return res.status(404).json({ error: 'Not found' });
    res.json(item);
  });

  // POST create
  app.post(`/api/${entity}`, (req, res) => {
    const newItem = req.body;
    newItem.id = Date.now(); // Simple ID generation
    data[entity].push(newItem);
    fs.writeFileSync(filepath, JSON.stringify(data, null, 2));
    res.status(201).json(newItem);
  });

  // PUT update
  app.put(`/api/${entity}/:id`, (req, res) => {
    const index = data[entity].findIndex(i => i.id == req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Not found' });
    data[entity][index] = { ...data[entity][index], ...req.body };
    fs.writeFileSync(filepath, JSON.stringify(data, null, 2));
    res.json(data[entity][index]);
  });

  // DELETE
  app.delete(`/api/${entity}/:id`, (req, res) => {
    const index = data[entity].findIndex(i => i.id == req.params.id);
    if (index === -1) return res.status(404).json({ error: 'Not found' });
    data[entity].splice(index, 1);
    fs.writeFileSync(filepath, JSON.stringify(data, null, 2));
    res.status(204).send();
  });
}

// Add routes for each entity
const entities = ['students', 'instructors', 'courses', 'enrollments', 'assignments', 'grades'];
entities.forEach(entity => addCrudRoutes(entity));

// Level 2: Nested Resources & Relationships

// GET /api/students/:id/enrollments - Get student's enrollments
app.get('/api/students/:id/enrollments', (req, res) => {
  const enrollments = data.enrollments.filter(e => e.studentId == req.params.id);
  res.json(enrollments);
});

// GET /api/students/:id/courses - Get student's courses
app.get('/api/students/:id/courses', (req, res) => {
  const enrollments = data.enrollments.filter(e => e.studentId == req.params.id);
  const courses = enrollments.map(e => data.courses.find(c => c.id == e.courseId)).filter(Boolean);
  res.json(courses);
});

// GET /api/courses/:id/students - Get students in a course
app.get('/api/courses/:id/students', (req, res) => {
  const enrollments = data.enrollments.filter(e => e.courseId == req.params.id);
  const students = enrollments.map(e => data.students.find(s => s.id == e.studentId)).filter(Boolean);
  res.json(students);
});

// GET /api/instructors/:id/courses - Get instructor's courses
app.get('/api/instructors/:id/courses', (req, res) => {
  const courses = data.courses.filter(c => c.instructorId == req.params.id);
  res.json(courses);
});

// GET /api/courses/:id/assignments - Get course assignments
app.get('/api/courses/:id/assignments', (req, res) => {
  const assignments = data.assignments.filter(a => a.courseId == req.params.id);
  res.json(assignments);
});

// GET /api/enrollments/:id/grades - Get grades for enrollment
app.get('/api/enrollments/:id/grades', (req, res) => {
  const grades = data.grades.filter(g => g.enrollmentId == req.params.id);
  res.json(grades);
});

// Level 3: Advanced Queries

// Helper function to convert letter grade to GPA points
function letterToGPA(letter) {
  const grades = { 'A': 4, 'A-': 3.7, 'B+': 3.3, 'B': 3, 'B-': 2.7, 'C+': 2.3, 'C': 2, 'C-': 1.7, 'D+': 1.3, 'D': 1, 'F': 0 };
  return grades[letter] || 0;
}

// GET /api/students/:id/gpa - Calculate and return student's GPA
app.get('/api/students/:id/gpa', (req, res) => {
  const enrollments = data.enrollments.filter(e => e.studentId == req.params.id);
  let totalPoints = 0;
  let totalCredits = 0;
  enrollments.forEach(e => {
    const course = data.courses.find(c => c.id == e.courseId);
    if (course && e.grade) {
      const points = letterToGPA(e.grade) * course.credits;
      totalPoints += points;
      totalCredits += course.credits;
    }
  });
  const gpa = totalCredits > 0 ? (totalPoints / totalCredits).toFixed(2) : 0;
  res.json({ gpa: parseFloat(gpa) });
});

// GET /api/courses/:id/average - Calculate course average grade
app.get('/api/courses/:id/average', (req, res) => {
  const enrollments = data.enrollments.filter(e => e.courseId == req.params.id);
  const enrollmentIds = enrollments.map(e => e.id);
  const grades = data.grades.filter(g => enrollmentIds.includes(g.enrollmentId));
  if (grades.length === 0) return res.json({ average: 0 });
  const totalScore = grades.reduce((sum, g) => sum + g.score, 0);
  const average = (totalScore / grades.length).toFixed(2);
  res.json({ average: parseFloat(average) });
});

// GET /api/instructors/:id/students - Get all students taught by instructor
app.get('/api/instructors/:id/students', (req, res) => {
  const courses = data.courses.filter(c => c.instructorId == req.params.id);
  const courseIds = courses.map(c => c.id);
  const enrollments = data.enrollments.filter(e => courseIds.includes(e.courseId));
  const studentIds = [...new Set(enrollments.map(e => e.studentId))];
  const students = studentIds.map(id => data.students.find(s => s.id == id)).filter(Boolean);
  res.json(students);
});

// GET /api/students/:id/schedule - Get student's current schedule
app.get('/api/students/:id/schedule', (req, res) => {
  const enrollments = data.enrollments.filter(e => e.studentId == req.params.id);
  const courses = enrollments.map(e => data.courses.find(c => c.id == e.courseId)).filter(Boolean);
  const schedule = courses.map(c => ({ id: c.id, code: c.code, name: c.name, schedule: c.schedule }));
  res.json(schedule);
});
