import { Router } from "express";
import { makePayment } from "../controllers/payment.controller.js";
import { authMiddleware } from "../middleware/authmiddleware.js";

const router = Router();

router.post("/", authMiddleware, makePayment);

export default router;
