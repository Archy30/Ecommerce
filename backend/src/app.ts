import express from "express";
import cors from "cors";
import pool from "./config/database.js";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { authMiddleware } from "./middleware/authmiddleware.js";
import productRoutes from "./routes/product.routes.js";
import orderRoutes from "./routes/order.routes.js";
import paymentRoutes from "./routes/payment.routes.js";

const app = express();

app.use(
  cors({
    origin: "http://localhost:5173",
  }),
);

app.use(express.json());

app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    message: "Ecommerce API is running",
  });
});

app.get("/api/users", async (req, res) => {
  try {
    const result = await pool.query("SELECT id, name, email FROM users");

    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch users" });
  }
});

app.post("/api/createuser", async (req, res) => {
  try {
    const { username, email, password } = req.body;

    if (!username || !email || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        message: "Invalid email format",
      });
    }

    // check if email already exists
    const emailCheck = await pool.query(
      "SELECT id FROM users WHERE email = $1",
      [email],
    );
    if (emailCheck.rows.length > 0) {
      return res.status(400).json({ message: "Email already exists" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const query =
      "INSERT INTO users (name, email, password_hash) VALUES ($1, $2, $3)";
    await pool.query(query, [username, email, hashedPassword]);

    res.status(201).json({ message: "User created successfully" });
  } catch (error) {
    res.status(500).json({ message: "Failed to create user" });
  }
});

app.post("/api/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({
        message: "Invalid email format",
      });
    }

    // check if email already exists
    const emailCheck = await pool.query(
      "SELECT id, password_hash FROM users WHERE email = $1",
      [email],
    );
    if (emailCheck.rows.length > 0) {
      const user = emailCheck.rows[0];
      const isMatch = await bcrypt.compare(password, user.password_hash);
      if (isMatch) {
        const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET!, {
          expiresIn: "60m",
          algorithm: "HS256",
        });

        return res.status(200).json({ message: "Login successful", token });
      }
    }

    res.status(401).json({ message: "Invalid email or password" });
  } catch (error) {
    res.status(500).json({ message: "Failed to create user" });
  }
});

app.get("/api/orders", authMiddleware, async (req, res) => {
  // Fetch orders here
  try {
    const userId = req.userId;

    const orders = await pool.query("SELECT * FROM orders WHERE user_id = $1", [
      userId,
    ]);

    res.status(200).json({ orders: orders.rows });
  } catch (error) {
    const details = error instanceof Error ? error.message : String(error);
    res.status(500).json({ message: "Failed to get orders - " + details });
  }
});



app.use("/api/products", productRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/payments", paymentRoutes);

export default app;
