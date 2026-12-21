import pool from "../config/database.js";

export const expiryWorker = async () => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const updateStatusQuery =
      "SELECT id FROM orders WHERE status='payment_pending' AND payment_expiry < NOW() FOR UPDATE SKIP LOCKED";
    const result = await client.query(updateStatusQuery);

    const pendingOrders = result.rows.map((row) => row.id);
    // update stock of those orders
    for (const orderId of pendingOrders) {
      const orderItemsQuery =
        "SELECT product_id, quantity FROM order_items WHERE order_id=$1";
      const result = await client.query(orderItemsQuery, [orderId]);

      const sortedResult = [...result.rows].sort(
        (a, b) => a.product_id - b.product_id,
      );
      for (const item of sortedResult) {
        const updateStockQuery =
          "UPDATE products SET stock=stock+$1 WHERE id=$2";
        await client.query(updateStockQuery, [item.quantity, item.product_id]);
      }

      const updateOrderStatusQuery =
        "UPDATE orders SET status='Cancelled' WHERE status='payment_pending' AND payment_expiry < NOW() AND id=$1";
      await client.query(updateOrderStatusQuery, [orderId]);
    }

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Error in expiry worker:", error);
  } finally {
    client.release();
  }
};
