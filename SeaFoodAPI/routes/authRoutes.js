import express from "express";
import { register, login, getMe, facebookCallback, googleCallback } from "../controllers/authController.js";
import { protect } from "../middleware/auth.js";
import { forgotPassword, resetPassword } from "../controllers/userController.js";
import passport from "passport";

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", protect, getMe);

router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);
// ======================
// GOOGLE AUTH
// ======================
router.get(
  "/google",
  passport.authenticate("google", { scope: ["profile", "email"] })
);

router.get(
  "/google/callback",
  passport.authenticate("google", {
    session: false,
    failureRedirect: `${process.env.CLIENT_URL || "http://localhost:3000"}/login?error=google`
  }),
  googleCallback
);

// ======================
// FACEBOOK AUTH
// ======================
router.get(
  "/facebook",
  passport.authenticate("facebook", { scope: ["email"] })
);

router.get(
  "/facebook/callback",
  passport.authenticate("facebook", {
    session: false,
    failureRedirect: `${process.env.CLIENT_URL || "http://localhost:3000"}/login?error=facebook`
  }),
  facebookCallback
);


export default router;
