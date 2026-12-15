import { Router } from "express";
import {
  createProduct,
  getProducts,
  getProduct,
  updateProduct,
  deleteProduct,
} from "../controllers/product.controller.js";
import { adminMiddleware } from "../middleware/adminmiddleware.js";
import { authMiddleware } from "../middleware/authmiddleware.js";

const router = Router();

router.post("/", authMiddleware, adminMiddleware, createProduct); // create
router.get("/:id", getProduct);
router.get("/", getProducts);
router.put("/:id", authMiddleware, adminMiddleware, updateProduct); // update
router.delete("/:id", authMiddleware, adminMiddleware, deleteProduct);

export default router;
