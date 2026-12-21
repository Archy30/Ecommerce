import { Request, Response } from "express";
import pool from "../config/database.js";

class OrderError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public errorCode: string,
  ) {
    super(message);
    this.name = "OrderError";
  }
}

const orderInfoValidation = (orderInfo: any, res: Response) => {
  const isValidOrderInfo =
    Array.isArray(orderInfo) &&
    orderInfo.length > 0 &&
    orderInfo.every(
      (item) =>
        item !== null &&
        typeof item === "object" &&
        item.hasOwnProperty("productId") &&
        item.hasOwnProperty("quantity") &&
        Number.isInteger(item.productId) &&
        Number.isInteger(item.quantity) &&
        item.quantity > 0 &&
        item.productId > 0,
    );
  return isValidOrderInfo;
};

export const createOrder = async (req: Request, res: Response) => {
  const userId = req.userId;
  const { orderInfo } = req.body;

  const validOrderInfo = orderInfoValidation(orderInfo, res);
  if (!validOrderInfo) {
    return res.status(400).json({
      statusCode: 400,
      errorCode: "INVALID_ORDER_INFO",
      message: "Invalid order information",
    });
  }
  let totalPrice = 0;

  const sortedOrderInfo = [...orderInfo].sort(
    (a, b) => a.productId - b.productId,
  );

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // create an order for user
    const createOrderQuery =
      "INSERT INTO orders (user_id, total_amount, status) VALUES ($1, $2, $3) RETURNING id";
    const createOrderResult = await client.query(createOrderQuery, [
      userId,
      totalPrice,
      "payment_pending",
    ]);
    const orderId = createOrderResult.rows[0].id;

    for (const item of sortedOrderInfo) {
      const { productId, quantity } = item;

      // find product in db
      const query = "SELECT * FROM products WHERE id = $1 FOR UPDATE";
      const findProduct = await client.query(query, [productId]);
      if (!findProduct.rows.length) {
        throw new OrderError("Product not found", 404, "PRODUCT_NOT_FOUND");
      }
      let productFound = findProduct.rows[0];

      const updateStockQuery =
        "UPDATE products SET stock = stock - $1 WHERE id = $2 AND stock >= $1 RETURNING id";
      const updateStockResult = await client.query(updateStockQuery, [
        quantity,
        productId,
      ]);
      if (updateStockResult.rows.length === 0) {
        throw new OrderError(
          "Insufficient stock for product id " + productId,
          409,
          "INSUFFICIENT_STOCK",
        );
      }

      // find unit price of product
      let unitPrice = productFound.price;

      // calculate total price for this item
      totalPrice += unitPrice * quantity;

      // insert order into order.items table
      const insertOrderItemQuery =
        "INSERT INTO order_items (order_id, product_id, quantity, unit_price) VALUES ($1, $2, $3, $4)";
      await client.query(insertOrderItemQuery, [
        orderId,
        productId,
        quantity,
        unitPrice,
      ]);
    }

    // update total price of order in orders table
    const expiry = new Date(Date.now() + 4 * 60 * 1000); // 4 minutes from now
    const updateOrderQuery =
      "UPDATE orders SET total_amount = $1, payment_expiry = $2 WHERE id = $3";
    await client.query(updateOrderQuery, [totalPrice, expiry, orderId]);

    await client.query("COMMIT");

    // call payment api

    res.status(201).json({
      message: "Order created successfully",
      orderId,
      totalPrice,
      paymentExpiry: expiry,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    const statusCode = error instanceof OrderError ? error.statusCode : 500;
    const errorCode =
      error instanceof OrderError
        ? error.errorCode
        : error instanceof Error &&
            "code" in error &&
            typeof error.code === "string"
          ? error.code
          : "UNKNOWN_ERROR";

    res.status(statusCode).json({
      statusCode,
      errorCode,
      message:
        error instanceof OrderError ? error.message : "Failed to create order",
    });
  } finally {
    client.release();
  }
};


