import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import pool from "../config/database.js";

declare global {
  namespace Express {
    interface Request {
      userId?: number;
    }
  }
}

export const adminMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const query = "SELECT role FROM users WHERE id = $1";
    const result = await pool.query(query, [req.userId]);
    if (result.rows.length === 0 || result.rows[0].role !== "admin") {
      return res.status(403).json({ message: "Access denied. Admins only." });
    }
  } catch (error) {
    return res.status(500).json({ message: "Internal server error" });
  }
  next();
};
