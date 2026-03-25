// config/passport.js
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import { Strategy as FacebookStrategy } from "passport-facebook";
import db from "../config/db.js";

const findOrCreateUser = async ({ email, fullName, provider }) => {
  const [rows] = await db.query(
    "SELECT * FROM Users WHERE Email = ?",
    [email]
  );

  if (rows.length > 0) return rows[0];

  // tạo user mới với Role = 'Customer'
  const [result] = await db.query(
    `INSERT INTO Users (FullName, Email, PasswordHash, Role)
     VALUES (?, ?, ?, ?)`,
    [fullName || "", email, "", "Customer"]
  );

  const [createdRows] = await db.query(
    "SELECT * FROM Users WHERE Id = ?",
    [result.insertId]
  );
  return createdRows[0];
};

export const initPassport = () => {
  // GOOGLE
  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET,
        callbackURL: `${process.env.API_BASE_URL || "http://localhost:5000"}/api/auth/google/callback`,
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value;
          const fullName = profile.displayName;
          const user = await findOrCreateUser({ email, fullName, provider: "google" });
          return done(null, user);
        } catch (err) {
          return done(err);
        }
      }
    )
  );

  // FACEBOOK
  passport.use(
    new FacebookStrategy(
      {
        clientID: process.env.FB_CLIENT_ID,
        clientSecret: process.env.FB_CLIENT_SECRET,
        callbackURL: `${process.env.API_BASE_URL || "http://localhost:5000"}/api/auth/facebook/callback`,
        profileFields: ["id", "displayName", "emails"],
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const email = profile.emails?.[0]?.value; // cần bật email trong app FB
          const fullName = profile.displayName;
          const user = await findOrCreateUser({ email, fullName, provider: "facebook" });
          return done(null, user);
        } catch (err) {
          return done(err);
        }
      }
    )
  );

  passport.serializeUser((user, done) => {
    done(null, user.Id);
  });

  passport.deserializeUser(async (id, done) => {
    try {
      const [rows] = await db.query("SELECT * FROM Users WHERE Id = ?", [id]);
      done(null, rows[0]);
    } catch (err) {
      done(err);
    }
  });
};
