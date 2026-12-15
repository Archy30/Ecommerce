import "dotenv/config";
import app from "./app.js";
import pool from "./config/database.js";
import { expiryWorker } from "./workers/expiryWorker.js";

const PORT = process.env.PORT || 5000;

pool.query("SELECT NOW()")
  .then((result) => {
    console.log("Database connected:", result.rows[0]);
  })
  .catch((error) => {
    console.error("Database connection failed:", error);
  });
  
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});



// Run every 30 seconds
// setInterval(() => {
//   expiryWorker().catch(console.error);
// }, 60_000);