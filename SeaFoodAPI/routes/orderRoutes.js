import express from "express";
import {
  checkout,
  getMyOrders,
  getOrderById,
  getAllOrders,
  updateOrderStatus,
  getRevenueStats,
  getOrderByIdAdmin,
} from "../controllers/orderController.js";
import { protect, admin } from "../middleware/auth.js";

const router = express.Router();

// customer
router.post("/checkout", protect, checkout);
router.get("/my", protect, getMyOrders);
router.get("/:id", protect, getOrderById);

// admin
router.get("/admin/all", protect, admin, getAllOrders);
router.get("/admin/:id", getOrderByIdAdmin);
router.put("/admin/:id/status", protect, admin, updateOrderStatus);
router.get("/admin/stats/revenue", protect, admin, getRevenueStats);

export default router;
