import { Request, Response } from "express";
import pool from "../config/database.js";

const dataValidation = (
  name: string,
  description: string,
  price: number,
  stock: number,
  sku: string,
  res: Response,
) => {
  if (!name || price === undefined || stock === undefined || !sku) {
    return res.status(400).json({ message: "All fields are required" });
  }
  if (
    !Number.isInteger(price) ||
    price <= 0 ||
    !Number.isInteger(stock) ||
    stock < 0
  ) {
    return res
      .status(400)
      .json({ message: "Price and stock must be positive numbers" });
  }

  if (typeof name !== "string" || !name.trim()) {
    return res.status(400).json({ message: "Product name is required" });
  }

  if (typeof sku !== "string" || !sku.trim() || sku.trim().length > 50) {
    return res.status(400).json({
      message: "Product sku is required and must be less than 50 characters",
    });
  }
};

export const createProduct = async (req: Request, res: Response) => {
  const { name, description, price, stock, sku } = req.body;
  dataValidation(name, description, price, stock, sku, res);
  const query =
    "INSERT INTO products (name, description, price, stock, sku) VALUES ($1, $2, $3, $4, $5)";
  const values = [name, description, price, stock, sku];

  try {
    await pool.query(query, values);
    res.status(201).json({ message: "Product created successfully" });
  } catch (error) {
    if (error?.code === "23505") {
      return res
        .status(400)
        .json({ message: "Product with this SKU already exists" });
    }
    res.status(500).json({ message: "Failed to create product" });
  }
};

export const getProducts = async (req: Request, res: Response) => {
  const query = "SELECT * FROM products";
  try {
    const result = await pool.query(query);
    res.status(200).json(result.rows);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch products" });
  }
};

export const getProduct = async (req: Request, res: Response) => {
  const { id } = req.params;
  const query = "SELECT * FROM products WHERE id = $1";
  try {
    const result = await pool.query(query, [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Product not found" });
    }
    res.status(200).json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ message: "Failed to fetch product" });
  }
};

export const updateProduct = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, description, price, stock, sku } = req.body;
  dataValidation(name, description, price, stock, sku, res);
  const query =
    "UPDATE products SET name = $1, description = $2, price = $3, stock = $4, sku=$5 WHERE id = $6";
  const values = [name, description, price, stock, sku, id];
  try {
    const result = await pool.query(query, values);
    if (result.rowCount === 0) {
      return res.status(404).json({ message: "Product not found" });
    }
    res.status(200).json({ message: "Product updated successfully" });
  } catch (error) {
    res.status(500).json({ message: "Failed to update product" });
  }
};

export const deleteProduct = async (req: Request, res: Response) => {
  const { id } = req.params;
  const query = "DELETE FROM products WHERE id = $1";
  try {
    await pool.query(query, [id]);
    res.status(200).json({ message: "Product deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete product" });
  }
};
