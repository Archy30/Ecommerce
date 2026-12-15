import { Router } from "express";
import { createOrder } from "../controllers/order.controller.js";
import { authMiddleware } from "../middleware/authmiddleware.js";

const router = Router();

router.post("/", authMiddleware, createOrder); // create

export default router;
