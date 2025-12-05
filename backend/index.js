const express = require("express");
const { v4: uuid4 } = require("uuid");
const { CORS_ORIGIN } = require("./config");

const ID = uuid4();
const PORT = 8080;

const app = express();
app.use(express.json());

// CORS middleware
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", CORS_ORIGIN);
  res.setHeader("Access-Control-Allow-Methods", "GET");
  res.setHeader("Access-Control-Allow-Headers", "*");
  next();
});

// *** API endpoint on /api ***
app.get("/api", (req, res) => {
  console.log(`${new Date().toISOString()} GET /api`);
  // you can send { id: ID } or { message: `SUCCESS ${ID}` }
  // I'll keep the original bootcamp shape:
  res.json({ id: ID });
});

app.listen(PORT, () => {
  console.log(`Backend started on ${PORT}. ctrl+c to exit`);
});
