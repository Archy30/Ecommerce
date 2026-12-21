import { Request, Response } from "express";
import pool from "../config/database.js";
import { mockPaymentGateway } from "../services/mockPayementGateway.js";
import { PoolClient } from "pg";

class PaymentError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public errorCode: string,
  ) {
    super(message);
    this.name = "PaymentError";
  }
}

const findOrder = async (
  client: PoolClient,
  orderId: number,
  userId: number,
) => {
  const findOrderQuery =
    "SELECT total_amount, payment_expiry FROM orders WHERE id=$1 AND user_id=$2 AND status=$3 FOR UPDATE";
  const result = await client.query(findOrderQuery, [
    orderId,
    userId,
    "payment_pending",
  ]);
  return result;
};

const insertPayment = async (
  client: PoolClient,
  orderId: number,
  amount: number,
) => {
  const insertPaymentQuery =
    "INSERT INTO payments (order_id, amount, status, gateway) VALUES ($1, $2, $3, $4) RETURNING id";
  const paymentResult = await client.query(insertPaymentQuery, [
    orderId,
    amount,
    "pending",
    "razorpay",
  ]);
  return paymentResult;
};

const updatePaymentStatusToSuccess = async (
  client2: PoolClient,
  gatewayPaymentId: string,
  paymentID: number,
  orderId: number,
) => {
  const updatePaymentQuery =
    "UPDATE payments SET status=$1, gateway_payment_id=$2 WHERE id=$3 AND order_id=$4";
  return await client2.query(updatePaymentQuery, [
    "success",
    gatewayPaymentId,
    paymentID,
    orderId,
  ]);
};

const updateOrderStatusToPaid = async (
  client2: PoolClient,
  orderId: number,
) => {
  const updateorderStatusQuery = "UPDATE orders SET status=$1 WHERE id=$2 ";
  await client2.query(updateorderStatusQuery, ["paid", orderId]);
};

export const makePayment = async (req: Request, res: Response) => {
  // get order id from req.body & user id from req.userid
  const { orderId } = req.body;
  const userId = req.userId;
  if (!userId) {
    throw new PaymentError("User not found", 404, "INVALID_USER");
  }

  const client = await pool.connect();
  let paymentID;

  // Insert payment row
  try {
    await client.query("BEGIN");

    // find order for same user, payment_pending status, fetch total price
    const result = await findOrder(client, orderId, userId);
    if (!result.rows.length) {
      throw new PaymentError(
        "Order not found or not eligible for payment ",
        404,
        "ORDER_INVALID",
      );
    }

    // if found, check if payment_expiry is not expired, if expired return 400 with message "Payment window has expired"
    if (new Date(result.rows[0].payment_expiry).getTime() <= Date.now()) {
      throw new PaymentError(
        "Payment window has expired",
        400,
        "SESSION_EXPIRED",
      );
    }

    // if valid continue payment,insert row create paymentid
    const itemOrder = result.rows[0];

    const paymentResult = await insertPayment(
      client,
      orderId,
      itemOrder.total_amount,
    );
    paymentID = paymentResult.rows[0].id;
    if (!paymentID) {
      throw new PaymentError("Payment id not found", 404, "INVALID_PAYMENTID");
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    const statusCode = error instanceof PaymentError ? error.statusCode : 500;
    const errorCode =
      error instanceof PaymentError
        ? error.errorCode
        : error instanceof Error &&
            "code" in error &&
            typeof error.code === "string"
          ? error.code
          : "UNKNOWN_ERROR";

    return res.status(statusCode).json({
      statusCode,
      errorCode,
      message:
        error instanceof PaymentError
          ? error.message
          : "Failed to create order",
    });
  } finally {
    client.release();
  }

  // GATEWAY payment - it should return a payment id + status
  const razorpay_result = await mockPaymentGateway();

  const client2 = await pool.connect();

  // Update payment status after itd done
  try {
    await client2.query("BEGIN");

    if (razorpay_result.status == "failed") {
      // payment failed
      const failedPaymentQuery = "UPDATE PAYMENTS SET status=$1 WHERE id=$2 ";
      await client2.query(failedPaymentQuery, ["failed", paymentID]);
      await client2.query("COMMIT");
      return res.status(400).json("Payment failed");
    } else if (razorpay_result.status == "success") {
      // lock order
      const valOrderQuery =
        "SELECT status, payment_expiry FROM orders WHERE id=$1 AND user_id=$2 FOR UPDATE";
      const results = await client2.query(valOrderQuery, [orderId, userId]);
      if (!results.rows.length) {
        throw new PaymentError("Order not found", 404, "ORDER_NOT_FOUND");
      }

      const order = results.rows[0];
      const payInfo = await updatePaymentStatusToSuccess(
        client2,
        razorpay_result.gatewayPaymentId,
        paymentID,
        orderId,
      );
      if (payInfo.rowCount !== 1) {
        throw new PaymentError(
          "Payment record not found",
          404,
          "PAYMENT_NOT_FOUND",
        );
      }

      if (
        order.status == "payment_pending" &&
        new Date(order.payment_expiry).getTime() > Date.now()
      ) {
        // if its success update order status to paid
        await updateOrderStatusToPaid(client2, orderId);
        await client2.query("COMMIT");
        return res.status(201).json("Order placed successfully");
      } else {
        // if payment cancelled by expiry worker
        await client2.query("COMMIT");
        return res
          .status(409)
          .json("Payment received, but order expired. Refund required.");
      }
    }
    // if pending payment do nothing
    else if (razorpay_result.status === "pending") {
      await client2.query("COMMIT");

      return res.status(202).json({
        message: "Payment is pending confirmation",
      });
    }
  } catch (error) {
    try {
      await client2.query("ROLLBACK");
    } catch (rollbackError) {
      console.error("Rollback failed:", rollbackError);
    }
    const statusCode = error instanceof PaymentError ? error.statusCode : 500;
    const errorCode =
      error instanceof PaymentError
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
        error instanceof PaymentError
          ? error.message
          : "Failed to create order",
    });
  } finally {
    client2.release();
  }
};
